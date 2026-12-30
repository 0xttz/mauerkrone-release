// Handwerk fuer Bewegungen: Gang mit festem Aufstandspunkt, Hiebe aus Schluesselhaltungen, Nachschwingen, Heften, Messen.
// Rein: ohne three.js und ohne DOM, laeuft in Node. Eine FOLGE ist { P: [Haltung …], n, loop, gait, dur }, egal ob aus einer Formel oder aus einer Aufnahme.
// Haltungen stehen in rig.js bei pose(). Alle Zahlen im neuen Koerpermass (gelenke.js).
import { pose, solve, J, B, NB, eul, mul, app, inv, add, sub, sc, len, norm, cross, cols, mixR, Rx } from './rig.js';
import { LEN } from './gelenke.js';

const min = Math.min, max = Math.max, sin = Math.sin, cos = Math.cos, PI = Math.PI, BEIN = LEN.THIGH + LEN.SHANK;
const cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = u => u - Math.floor(u);
// Sohle im Knoechelraum: Fersenkante, Ballen, Zehenspitze (z) und Hoehe des Knoechels ueber der Sohle
export const FUSS = { ferse: -0.040, ballen: 0.065, zehe: 0.100, hoch: 0.045, tip: 0.106 };
// The rigid toe extends beyond the reference point used to detect contact.
export const ankleFloor = pitch => FUSS.hoch * cos(pitch) + (pitch > 0 ? FUSS.tip : FUSS.ferse) * sin(pitch);

// Like arm = 1, keep weapons in hand. Allow a personal lead foot on these marches.
export const ARMED_MARCH = 2, ARMED_BACKSTEP = 3;

// ---------- Kurven durch Stuetzpunkte ----------
// Glatt ohne Ueberschwingen (monotone kubische Kurve): zwischen zwei Haltungen fliesst die Bewegung durch, an Umkehrpunkten steht sie von selbst still.
// Art je Punkt: '' durchfliessen, 'h' halten, 'x' Aufprall (beschleunigt ankommen, dann stehen), 'w' wuchtig (beschleunigt ankommen und durchziehen)
function kurve(T, W, A) {
  const n = T.length, s = [], a = new Array(n).fill(0), e = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) s.push((W[i + 1] - W[i]) / max(1e-6, T[i + 1] - T[i]));
  for (let i = 1; i < n - 1; i++) { const p = s[i - 1], q = s[i], k = A[i]; let m = p * q <= 0 ? 0 : 2 * p * q / (p + q); if (k === 'h') m = 0; a[i] = e[i] = m; if (k === 'x') { e[i] = 2.0 * p; a[i] = 0; } if (k === 'w') { e[i] = 1.8 * p; a[i] = p * q > 0 ? min(2.4, abs(p / q)) * q : 0; } }
  return u => { if (u <= T[0]) return W[0]; if (u >= T[n - 1]) return W[n - 1]; let i = 1; while (u > T[i]) i++; const d = T[i] - T[i - 1], t = (u - T[i - 1]) / d, t2 = t * t, t3 = t2 * t; return W[i - 1] * (2 * t3 - 3 * t2 + 1) + W[i] * (3 * t2 - 2 * t3) + a[i - 1] * d * (t3 - 2 * t2 + t) + e[i] * d * (t3 - t2); };
}
const abs = Math.abs, da = v => v !== null && v !== undefined;
const spur = (T, W, A) => { // Werte beliebiger Form: Zahl, Liste, Werkzeug. Was in einer Haltung fehlt, gilt aus der naechsten, die es hat
  const erst = W.find(da); if (!da(erst)) return () => null; let l = erst; W = W.map(w => (l = da(w) ? w : l)); if (typeof erst === 'number') return W.every(w => w === erst) ? () => erst : kurve(T, W, A);
  if (Array.isArray(erst)) { const n = max(...W.map(w => w.length)), K = []; for (let i = 0; i < n; i++) K.push(spur(T, W.map(w => w[i] ?? (i < 3 ? 0 : undefined)), A)); return u => K.map(k => k(u)); }
  if (typeof erst === 'object') { const N = [...new Set(W.flatMap(w => Object.keys(w)))], K = N.map(k => k === 'm' || k === 'on' || k === 'b' || k === 'of' || k === 'h' ? null : spur(T, W.map(w => w[k]), A)); return u => Object.fromEntries(N.map((k, i) => [k, K[i] ? K[i](u) : erst[k]])); } return () => erst;
};
export const FELD = ['pel', 'pelR', 'tor', 'bru', 'nek', 'head', 'aL', 'aR', 'hL', 'hR', 'eL', 'eR', 'cL', 'cR', 'wL', 'wR', 'fL', 'fR', 'kL', 'kR', 'tr', 'tl', 'x1', 'x2', 'x3', 'cape', 'skirt', 'robe', 'haengt', 'falte', 'lie'];
export const kopie = v => (v === null || typeof v !== 'object' ? v : Array.isArray(v) ? v.map(kopie) : Object.fromEntries(Object.entries(v).map(([k, q]) => [k, kopie(q)])));

// ---------- Bewegung aus Schluesselhaltungen ----------
// hut(p): Grundhaltung. keys: [[Zeit, Art, Abweichungen von der Hut], …], Anfang und Ende stehen in der Hut (o.ende: andere Schlusshaltung).
// o.vor = { feld: Vorlauf }: so viel frueher (Anteil der Dauer) laeuft dieses Feld. So geht die Kraft durch die Kette: Becken, Rumpf, Schulter, Hand.
// o.tritte = { fL: [[von, bis, { x, z, dreh, roll }, Hub], …] }: zwischen den Tritten steht der Fuss weltfest. o.nach(p, u): letzte Handgriffe
export const KETTE = { pelR: 0.055, pel: 0.045, tor: 0.030, bru: 0.015, cL: 0.015, cR: 0.015, head: 0.010 };
export function schluessel(hut, keys, o = {}) {
  let K = null; const bau = () => {
    const g = pose(); hut(g, 0); const T = [0, ...keys.map(k => k[0]), 1], A = ['h', ...keys.map(k => k[1]), 'h'], P = [{}, ...keys.map(k => k[2]), o.ende || {}], wert = (d, k) => (k in d ? ((k === 'tr' || k === 'tl') && d[k] ? { ...(g[k] || {}), ...d[k] } : d[k]) : g[k] ?? (k === 'bru' || k === 'nek' || k === 'cL' || k === 'cR' ? [0, 0, 0] : null));
    K = FELD.map(k => [k, P.some(d => k in d) ? spur(T, P.map(d => wert(d, k)), A) : null, (o.vor || KETTE)[k] || 0]); K.fuss = {}; for (const f in o.tritte || {}) K.fuss[f] = setzen(g[f], o.tritte[f]);
  };
  return (p, u) => { if (!K) bau(); hut(p, 0); for (const [k, f, v] of K) if (f) p[k] = f(u <= 0 ? 0 : u >= 1 ? 1 : min(1, u + v * min(1, u / 0.15) * min(1, (1 - u) / 0.15))); for (const f in K.fuss) p[f] = K.fuss[f](u); o.nach?.(p, u); };
}
// Knoechel aus Aufstand: Fuss flach bei x, z, nach aussen gedreht um dreh. roll > 0 hebt die Ferse ueber dem Ballen (ab 0,15 wandert der Stand zur Zehe), roll < 0 die Zehen ueber der Ferse
const stelle = r => r < 0 ? FUSS.ferse : FUSS.ballen + (FUSS.zehe - FUSS.ballen) * sm(r, 0.02, 0.50);
export function knoechel(x, z, dreh, roll = 0, hoch = 0, pivot = stelle(roll)) { const c = cos(roll), q = sin(roll), d = pivot + q * FUSS.hoch - c * pivot; return [x + sin(dreh) * d, hoch + c * FUSS.hoch + q * pivot, z + cos(dreh) * d, roll, dreh]; }
// Fuss, der zwischen den Tritten weltfest steht: abrollen, heben, mit der Ferse zuerst setzen
function setzen(f, tritte) {
  const L = [{ x: f[0], z: f[2], dreh: f[4] || 0, roll: 0 }]; for (const t of tritte) L.push({ ...L[L.length - 1], ...t[2] });
  return u => { let i = 0; while (i < tritte.length && u >= tritte[i][1]) i++; const a = L[i], t = tritte[i]; if (!t || u <= t[0]) return knoechel(a.x, a.z, a.dreh, a.roll); const b = L[i + 1], q = (u - t[0]) / (t[1] - t[0]), w = abs(b.x - a.x) + abs(b.z - a.z), hub = t[3] ?? 0.02;
    if (w < 1e-4) return knoechel(a.x, a.z, a.dreh + (b.dreh - a.dreh) * sm(q, 0, 1), a.roll + (b.roll - a.roll) * sm(q, 0, 1), hub * sin(PI * q)); // nur heben oder drehen
    const k = sm(q, 0.12, 0.94), vorn = b.z - a.z > 0.02 ? 1 : 0, r = a.roll + (0.45 * sin(PI * min(1, q * 1.7)) + (vorn ? -0.16 * sin(PI * cl((q - 0.6) / 0.4, 0, 1)) : 0)) + (b.roll - a.roll) * sm(q, 0.4, 1); return knoechel(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, a.dreh + (b.dreh - a.dreh) * k, r, hub * (4 * q * (1 - q)) ** 0.7); };
}
// abklingende Schwingung nach dem Zeitpunkt h: Gegenruck, Zittern, Ausfedern
export const nach = (u, h, hz = 6, d = 9) => u <= h ? 0 : Math.exp(-d * (u - h)) * sin(2 * PI * hz * (u - h));

// ---------- Gang ----------
// Ein Fuss, Phase 0 = Aufsetzen. Der Stuetzpunkt liegt im Koerperraum bei Z − gait·u und steht damit in der Welt still; der Knoechel dreht erst um die Ferse, steht dann und rollt ueber Ballen und Zehe ab.
//   o = { gait, anteil Standanteil, heb Zehenhoehe im Schwung, auf Neigung beim Aufsetzen, ab beim Abstossen, sohle Anteil des Standes bis die Ferse steigt, kick Anwinkeln im Schwung, x halbe Spurweite, dreh Fuss nach aussen, weit Vorlage des Tritts }
// gait · anteil = Weg des Knoechels unter der Huefte + rund 0,09 Abrollen. Laenger als 0,53 reicht kein Bein.
export function fussbahn(o) {
  o = { gait: 0.96, anteil: 0.56, heb: 0.030, auf: -0.28, ab: 0.95, sohle: 0.56, kick: 1.0, x: 0.034, dreh: 0.10, weit: 0, ...o }; const { gait, anteil: a, auf, ab } = o, D = 1 - a;
  const T = [0, 0.13 * a, o.sohle * a, (o.sohle + (1 - o.sohle) * 0.6) * a, a, a + D * 0.22, a + D * 0.62, a + D * 0.88, 1], W = [auf, 0, 0, ab * 0.42, ab, ab * o.kick, ab * 0.10 + auf * 0.2, auf, auf]; const neig = kurve(T, W, ['', 'h', 'h', '', '', 'h', '', 'h', 'h']);
  const stand = (u, Z) => { const f = knoechel(0, 0, 0, neig(u)); return [Z - gait * u + f[2], f[1], f[3]]; };
  // Tritt so legen, dass beide Enden das Becken gleich hoch lassen
  let lo = 0, hi = 0.5; const hoch = q => q[1] + Math.sqrt(max(1e-4, (BEIN * 0.985) ** 2 - q[0] ** 2)); for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (hoch(stand(0, m)) > hoch(stand(a, m))) lo = m; else hi = m; } const Z = lo + o.weit, p1 = stand(a, Z), p0 = stand(0, Z);
  const zug = kurve([a, a + D * 0.10, a + D * 0.5, a + D * 0.90, 1], [p1[0], p1[0] + (p0[0] - p1[0]) * (o.kick > 1 ? -0.03 : 0.0), p1[0] + (p0[0] - p1[0]) * 0.55, p0[0] + 0.018, p0[0]], ['', '', '', 'h', '']);
  return u => { // [x, y, z, Neigung, Drehung] fuer den linken Fuss, dazu [5] Stand 1 oder 0
    u = wrap(u); const r = neig(u); let z, y; if (u <= a) [z, y] = stand(u, Z); else { const q = (u - a) / D; z = zug(u); const s = r < 0 ? FUSS.ferse : max(stelle(r), FUSS.ballen + (FUSS.zehe - FUSS.ballen) * sm(q, 0, 0.15)); y = cos(r) * FUSS.hoch + sin(r) * s + o.heb * (4 * q * (1 - q)) ** 0.4; }
    const d = z - (Z - gait * min(u, a)); return [o.x + sin(o.dreh) * (u <= a ? d : 0.02), y, z, r, o.dreh, u <= a ? 1 : 0]; };
}
export const beide = (p, bahn, u) => { const l = bahn(u), r = bahn(u + 0.5); p.fL = l.slice(0, 5); p.fR = [-r[0], r[1], r[2], r[3], -r[4]]; };
// Beckenhoehe: hoechstens soll, aber nie so hoch, dass ein Bein ueber streck gezogen wuerde. Pendelt dadurch von selbst ueber dem Standbein
export function becken(p, soll, streck = 0.985, k = 0.005) {
  const Rp = eul(p.pelR), R = BEIN * streck; let s = Math.exp(-soll / k); for (const [T, f] of [[B.THL, p.fL], [B.THR, p.fR]]) { const h = app(Rp, sub(J[T], J[B.PEL])), dx = h[0] + p.pel[0] - f[0], dz = h[2] + p.pel[2] - f[2], y = f[1] + Math.sqrt(max(0, R * R - dx * dx - dz * dz)) - h[1] - J[B.PEL][1]; s += Math.exp(-cl(y, -0.5, 0.5) / k); } return p.pel[1] = -k * Math.log(s);
}

// ---------- Folgen ----------
export const folge = (f, n, o = {}) => ({ P: Array.from({ length: n }, (_, i) => { const p = pose(); p.arm = o.arm || 0; f(p, o.loop ? i / n : i / (n - 1)); return p; }), n, loop: !!o.loop, gait: o.gait || 0, dur: o.dur || 1 });
export const ausClip = c => folge(c.f, c.n, c);
const winkel = m => [Math.asin(cl(-m[5], -1, 1)), Math.atan2(m[2], m[8]), Math.atan2(m[3], m[4])]; // Umkehrung von eul
const dreh3 = (a, b, t) => { if (!a) a = [0, 0, 0]; if (!b) b = [0, 0, 0]; const r = winkel(mixR(eul(a.slice(0, 3)), eul(b.slice(0, 3)), t)); if ((a[3] || 0) + (b[3] || 0)) r.push((a[3] || 0) + ((b[3] || 0) - (a[3] || 0)) * t); return r; };
const RUND = new Set(['pelR', 'tor', 'bru', 'nek', 'head', 'cape']), glatt = (a, b, t) => { if (!da(a)) return kopie(b); if (!da(b)) return kopie(a); if (typeof a === 'number') return a + (b - a) * t; if (Array.isArray(a)) return a.map((v, i) => i === 3 && (v || 0) !== (b[i] || 0) && a.length === 4 ? (t < 0.5 ? v : b[i]) : v + ((b[i] ?? 0) - v) * t); const r = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) r[k] = k === 'r' && a.r && b.r ? dreh3(a.r, b.r, t) : typeof (a[k] ?? b[k]) === 'object' || k === 'gR' || k === 'gL' || k === 's' ? glatt(a[k], b[k], t) : t < 0.5 ? a[k] : b[k]; return r; };
// Zwei Haltungen mischen: Drehungen ueber Drehmatrizen, Orte gerade, Werkzeuge feldweise
export function mische(a, b, t) { if (t <= 0) return kopie(a); if (t >= 1) return kopie(b); const p = kopie(a); for (const k of FELD) p[k] = RUND.has(k) && (a[k] || b[k]) && k !== 'cape' ? dreh3(a[k], b[k], t) : glatt(a[k], b[k], t); return p; }
// Folge → f(p, u), damit figures.js sie wie eine Formel backt
export const clip = F => (p, u) => { const x = F.loop ? wrap(u) * F.n : cl(u, 0, 1) * (F.n - 1), i = Math.floor(x) % F.n, j = F.loop ? (i + 1) % F.n : min(F.n - 1, i + 1); Object.assign(p, mische(F.P[i], F.P[j], x - Math.floor(x)), { arm: p.arm }); };
// Zahlenfelder einer Folge bearbeiten: fn(Werte ueber der Zeit) → neue Werte
const jeZahl = (F, felder, fn) => { for (const k of felder) { const n = max(0, ...F.P.map(p => p[k]?.length || 0)); for (let i = 0; i < n; i++) { const w = fn(F.P.map(p => p[k]?.[i] ?? 0), k); F.P.forEach((p, j) => { if (!p[k]) p[k] = new Array(n).fill(0); p[k][i] = w[j]; }); } } return F; };
// Felder zeitlich gegeneinander schieben: verzug = { feld: Anteil der Dauer, > 0 spaeter }
export function kette(F, verzug) { for (const k in verzug) jeZahl(F, [k], W => W.map((_, i) => { let x = i - verzug[k] * (F.loop ? F.n : F.n - 1); if (F.loop) { x = (x % F.n + F.n) % F.n; } else x = cl(x, 0, F.n - 1); const a = Math.floor(x) % F.n, b = F.loop ? (a + 1) % F.n : min(F.n - 1, a + 1); return W[a] + (W[b] - W[a]) * (x - Math.floor(x)); })); return F; }
// Nachschwingen: das Feld haengt an einer gedaempften Feder. hz Eigenfrequenz, daempf 1 = gerade kein Ueberschwingen. Schleifen laufen vor, bis Anfang und Ende passen
export function schwinge(F, felder, { hz = 3, daempf = 0.45 } = {}) {
  const w = 2 * PI * hz, dt = F.dur / (F.loop ? F.n : F.n - 1), Z = 8, h = dt / Z; return jeZahl(F, felder, W => { let x = W[0], v = 0; const aus = W.slice(), n = F.n; for (let r = 0; r < (F.loop ? 4 : 1); r++) for (let i = F.loop && r === 0 ? 0 : F.loop ? 0 : 1; i < n; i++) { const a = W[(i - 1 + n) % n], b = W[i]; for (let s = 1; s <= Z; s++) { const g = a + (b - a) * s / Z; v += (w * w * (g - x) - 2 * daempf * w * v) * h; x += v * h; } aus[i] = x; } return aus; });
}

// ---------- Bodenberuehrung ----------
const SOHLE = [FUSS.ferse, FUSS.ballen, FUSS.zehe], sohle = f => { const R = eul([f[3] || 0, f[4] || 0, 0]); return SOHLE.map(s => add([f[0], f[1], f[2]], app(R, [0, -FUSS.hoch, s]))); };
// Abschnitte, in denen ein Fuss steht: [{ fuss, von, bis, teil (0 Ferse, 1 Ballen, 2 Zehe) }] in Bildnummern (bis kann bei Schleifen ueber n hinausgehen)
export function kontakte(F, { hoehe = 0.006, tempo = 0.35 } = {}) {
  const K = [], n = F.n, ende = F.loop ? n : n - 1; for (const f of ['fL', 'fR']) {
    const S = F.P.map(p => sohle(p[f])), teil = []; for (let i = 0; i < ende; i++) { const a = S[i], b = S[(i + 1) % n]; let best = -1, w = tempo * max(F.gait, 0.3) / n + 0.002; for (let s = 0; s < 3; s++) { if (a[s][1] > hoehe || b[s][1] > hoehe) continue; const d = Math.hypot(b[s][0] - a[s][0], b[s][2] - a[s][2] + F.gait / n); if (d < w) { w = d; best = s; } } teil.push(best); }
    let von = -1; const st = F.loop ? max(0, teil.findIndex((t, i) => t < 0 || t !== teil[(i - 1 + ende) % ende])) : 0; for (let k = 0; k <= ende; k++) { const i = (st + k) % ende, t = k < ende ? teil[i] : -2, alt = von >= 0 ? teil[von % ende] : -1; if (von >= 0 && t !== alt) { K.push({ fuss: f, von, bis: st + k, teil: alt }); von = -1; } if (von < 0 && t >= 0) von = st + k; }
  } return K;
}
// Stuetzpunkte weltfest machen: im Abschnitt bleibt der Punkt liegen, wo er aufgesetzt hat, davor und danach wird zwei Bilder lang uebergeblendet. Danach sinkt das Becken, wo ein Bein zu lang wuerde
export function heften(F, K = kontakte(F)) {
  const n = F.n, D = { fL: F.P.map(() => [0, 0, 0]), fR: F.P.map(() => [0, 0, 0]) }, G = { fL: F.P.map(() => 0), fR: F.P.map(() => 0) }; let vor = null; for (const k of K) {
    const p = i => sohle(F.P[i % n][k.fuss])[k.teil], anschluss = vor && vor.fuss === k.fuss && vor.bis === k.von ? D[k.fuss][k.von % n] : [0, 0, 0], o = add(p(k.von), anschluss); // geht der Stand von der Ferse auf den Ballen ueber, bleibt der Versatz erhalten
    for (let i = k.von; i <= k.bis; i++) { const q = p(i), d = [o[0] - q[0], (F.gait || abs(q[1]) > 0.0005) ? -q[1] : 0, o[2] - F.gait * (i - k.von) / n - q[2]]; D[k.fuss][i % n] = d; G[k.fuss][i % n] = 1; } vor = k; }
  for (const f of ['fL', 'fR']) { const roh = D[f].map(d => d.slice()); F.P.forEach((p, i) => { let d = roh[i]; if (!G[f][i]) { d = [0, 0, 0]; for (const r of [-2, -1, 1, 2]) { const j = F.loop ? (i + r + n) % n : i + r; if (j >= 0 && j < n && G[f][j]) { const w = abs(r) === 1 ? 0.67 : 0.33; if (w > (d.w || 0)) { d = sc(roh[j], w); d.w = w; } } } } for (let k = 0; k < 3; k++) p[f][k] += d[k]; }); }
  F.P.forEach(p => { if (!p.fL[5] && !p.fR[5]) p.pel[1] = min(p.pel[1], becken({ ...p, pel: [...p.pel] }, 0.4, 0.998, 0.0005)); }); return F;
}

// ---------- Messen ----------
// Rutschen wie im Spiel: n gebackene Bilder, dazwischen gerade gemischt. Aufsummierter Weg des ruhigsten Stuetzpunkts je Standphase, groesster Wert beider Fuesse.
// machen(p, u) setzt die fertige Haltung (samt zieh() fuer alte Bewegungen), gait im Koerpermass, weg = Richtung [links, vorn]. Rueckgabe { weg, anteil, tief (Sohle unter dem Boden), flach }
export function rutsch(machen, { n = 24, loop = true, gait = 0, arm = 0, weg: rt = [0, 1] }, teil = 4) {
  const M = Array.from({ length: n }, (_, i) => { const p = pose(); p.arm = arm; machen(p, loop ? i / n : i / (n - 1)); return solve(p); }), Z = (loop ? n : n - 1) * teil, H = 0.004; let weg = 0, tief = 0, anteil = 0, flach = 0, zehe = 1;
  for (const [f, x] of [[B.FTL, 0.05], [B.FTR, -0.05]]) {
    const ort = k => { const u = (loop ? k % Z : k) / teil, i = Math.floor(u) % n, j = loop ? (i + 1) % n : min(n - 1, i + 1), t = u - Math.floor(u), o = f * 12; return SOHLE.map(s => { const r = [0, 1, 2].map(q => { const m = c => M[i][o + q * 4 + c] * (1 - t) + M[j][o + q * 4 + c] * t; return m(0) * x + m(2) * s + m(3); }); r[0] += rt[0] * gait * k / Z; r[2] += rt[1] * gait * k / Z; return r; }); };
    const P = Array.from({ length: Z * (loop ? 2 : 1) + 1 }, (_, k) => ort(k)); let s = 0; for (let k = 0; k < P.length - 1; k++) { let d = 1e9; for (let i = 0; i < 3; i++) if (P[k][i][1] < H && P[k + 1][i][1] < H) d = min(d, Math.hypot(P[k][i][0] - P[k + 1][i][0], P[k][i][2] - P[k + 1][i][2])); const steht = d < 1e8; if (steht) { s += d; weg = max(weg, s); } else s = 0; if (k < Z) { if (steht) anteil += 0.5 / Z; if (P[k].every(q => q[1] < H)) flach += 0.5 / Z; } tief = min(tief, ...P[k].map(q => q[1])); }
  } return { weg, anteil, flach, tief };
}
// Lot des Beckens zwischen den Fuessen: 0 = ueber dem linken, 1 = ueber dem rechten Fuss, dazu der Abstand vom naeheren Knoechel
export function schwerpunkt(p) { const x = J[0][0] + p.pel[0], z = p.pel[2], d = [p.fR[0] - p.fL[0], p.fR[2] - p.fL[2]], l = d[0] * d[0] + d[1] * d[1] || 1; return { teil: ((x - p.fL[0]) * d[0] + (z - p.fL[2]) * d[1]) / l, ab: min(Math.hypot(x - p.fL[0], z - p.fL[2]), Math.hypot(x - p.fR[0], z - p.fR[2])) }; }

// ---------- Aufnahmen ----------
// Gelenkorte einer Aufnahme auf unser Geruest uebertragen. A = { n, loop, gait, dur, bilder: [{ hueL, hueR, knieL, knieR, knoL, knoR, zehL, zehR, schL, schR, ellL, ellR, hanL, hanR, nacken, kopf }] }, y oben, Blick nach +z, Orte je Bild im Koerperraum.
// Skaliert wird mit der Beinlaenge der Aufnahme. Rueckgabe: Folge aus Haltungen; danach kontakte → heften → schwinge
export function uebertrage(A) {
  const b0 = A.bilder[0], ab = (p, q) => len(sub(p, q)), bein = ab(b0.hueL, b0.knieL) + ab(b0.knieL, b0.knoL), arm = ab(b0.schL, b0.ellL) + ab(b0.ellL, b0.hanL), kb = BEIN / bein, ka = (LEN.UPPER + LEN.FORE + LEN.FAUST) / arm, mitte = (a, b) => sc(add(a, b), 0.5), rahmen = (links, hoch) => { const x = norm(links), z = norm(cross(x, hoch)); return cols(x, cross(z, x), z); };
  return { n: A.n, loop: !!A.loop, gait: (A.gait || 0) * kb, dur: A.dur || 1, P: A.bilder.map(q => {
    const p = pose(), hm = mitte(q.hueL, q.hueR), Rp = rahmen(sub(q.hueL, q.hueR), sub(q.nacken, hm)), Rt = rahmen(sub(q.schL, q.schR), sub(q.nacken, hm)), sm_ = mitte(q.schL, q.schR), h = sc(hm, kb); p.pelR = winkel(Rp); p.tor = winkel(mul(inv(Rp), Rt)); p.pel = sub(sub(h, app(Rp, [0, J[B.THL][1] - J[B.PEL][1], 0])), J[B.PEL]);
    if (q.blick) p.head = winkel(mul(inv(Rt), q.blick)); const tt = add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL])));
    for (const [s, S] of [['L', 1], ['R', -1]]) {
      const f = sub(q['zeh' + s], q['kno' + s]), a = sc(q['kno' + s], kb), dr = Math.atan2(f[0], f[2]); p['f' + s] = [...a, Math.asin(cl(-f[1] / (len(f) || 1), -1, 1)) - Math.atan2(FUSS.hoch, FUSS.zehe), dr]; p['k' + s] = norm(sub(q['knie' + s], mitte(q['hue' + s], q['kno' + s])));
      const d = app(inv(Rt), sc(sub(q['han' + s], q['sch' + s]), ka)); p['h' + s] = add(J[s === 'L' ? B.UAL : B.UAR], d); p['e' + s] = norm(app(inv(Rt), sub(q['ell' + s], mitte(q['sch' + s], q['han' + s]))));
    } return p; }) };
}
