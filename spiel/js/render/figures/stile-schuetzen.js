// Kampfstile der Schuetzen: Bogenschuetze (Schnellschuss, Weitschuss), Waldschuetze (Pirsch, Laufschuss), Armbrustschuetze (Setzschild, Guertelhaken), dazu der Wilderer.
// Der Pfeil fliegt sofort (0,1 s), danach wird nachgeladen: shoot endet in aim und dauert genau eine Schussfolge der Schule (trained(t, s).rcd). Die letzten 0,8 s von shoot
// SIND aim, denn die Simulation wechselt genau dann auf aim: so sieht man keinen Schnitt. Bei der Armbrust liegt das Spannen in xload.
// Alle Zeiten der Schuss- und Ladebewegungen stehen hier in Sekunden.
import { hut, folge, stand, misch, S, C, K, PI } from './stil-kit.js';
import { CLIPS } from './clips.js';
import { B, J as joints, HAND, eul, mul, app, add, sub, inv, pose } from './rig.js';
import { mass, zieh, ALT } from './altmass.js';
import { PROPS, STEEL, IRON, beltGrip, drawTime } from './props.js';
import { cl, le, me, wo, TEAM, vec } from './body.js';
const J = ALT.J; // gerechnet wird im alten Koerpermass, altmass.js zieht die fertige Haltung auf den heutigen Koerper

// ---------- Handwerkszeug ----------
const rumpf = p => { const Rp = eul(p.pelR), R = mul(Rp, eul(p.tor)), t = add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL]))); return { R, m: v => add(t, app(R, sub(v, J[B.TOR]))), t: v => add(J[B.TOR], app(inv(R), sub(v, t))) }; }; // m: Rumpfraum → Modellraum, t: zurueck
const richt = d => { const l = Math.hypot(d[0], d[1], d[2]) || 1; return [Math.acos(Math.max(-1, Math.min(1, d[1] / l))), Math.atan2(d[0], d[2]), 0]; }; // Ausrichtung eines Stabs, der nach d zeigt
const mische = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), klemm = t => Math.max(0, Math.min(1, t));
const wann = (L, u) => { let r = L[0][1]; for (const [t, v] of L) if (u >= t) r = v; return r; };
const takt = (L, T) => Array.isArray(L) ? L.map((v, i) => i % 2 ? v : Array.isArray(v) ? [v[0] / T, v[1]] : v / T) : L; // Verlauf in Sekunden → Anteile
const reich = (T, U, v) => { const a = T.m(J[U]), d = sub(v, a), l = Math.hypot(...d); return l > 0.2975 ? add(a, d.map(q => q * 0.2975 / l)) : v; }; // nie weiter greifen, als der Arm reicht
const umgeh = (p, T, v) => { const k = T.t(v), r = Math.hypot(k[0] / 0.140, k[2] / 0.120), w = 1 - glatt((k[1] - 0.69) / 0.08), e = 1 + (1 / r - 1) * w; if (r < 1 && r > 0.05 && w > 0 && k[1] > 0.44) v = T.m([k[0] * e, k[1], k[2] * e]); const R = mul(T.R, eul(p.head)), o = T.m(J[B.HEAD]), q = app(inv(R), sub(v, o)), c = [0, 0.112, -0.004], a = [0.124, 0.132, 0.134], d = q.map((k, i) => (k - c[i]) / a[i]), l = Math.hypot(...d); return l >= 1 || l < 0.05 ? v : add(o, app(R, d.map((k, i) => c[i] + k / l * a[i]))); }; // die freie Hand streicht an Brust und Kopf vorbei, nie hindurch
// Sehne, Pfeil und rechte Hand folgen dem Bogen: z Auszug in Kacheln, an = 1 Hand auf der Sehne, 0 = frei bei f. pf: 's' Pfeil auf der Sehne, 'f' fliegt gerade los, 'h' in der Hand (Richtung d), 0 keiner. f und d im Modellraum
function sehne(p, z = 0, an = 1, f = null, pf = 's', d = null, zwei = 0) {
  const R = eul(p.tl.r), v = [R[2], R[5], R[8]], o = [R[1], R[4], R[7]], T = rumpf(p); let h = reich(T, B.UAL, p.hL.slice(0, 3)); const kn = h => [0, 1, 2].map(i => h[i] + o[i] * 0.026 - v[i] * (0.062 + z)), gr = n => n.map((q, i) => q - v[i] * 0.013); if (an > 0.5) { const g = gr(kn(h)), zu = sub(reich(T, B.UAR, g), g), w = glatt((an - 0.5) * 2); h = h.map((q, i) => q + zu[i] * w); } // kommt die Zughand nicht an die Sehne, rueckt der Bogen heran
  p.hL = [...h, 1]; const n = kn(h), g = gr(n);
  p.x1 = { at: [...n, 1], r: p.tl.r, m: 1 }; p.hR = [...(f && an < 1 ? mische(mische(f = reich(T, B.UAR, f), umgeh(p, T, f), klemm(Math.hypot(...sub(f, g)) / 0.06)), g, klemm(an)) : g), 1];
  // Unsichtbares bekommt Groesse 0 an seinem Ort: fehlte es ganz, zoege die Mischung der Einzelbilder es zu den Fuessen
  const auf = (k, w) => ({ at: [...n.map((q, i) => q + o[i] * k + (pf === 'f' ? v[i] * 0.45 : 0)), 1], r: richt(v.map((q, i) => q + o[i] * w)), m: 1, s: pf === 'f' ? 0 : 1 });
  p.x2 = pf === 's' || pf === 'f' ? auf(0.010 * zwei, 0.045 * zwei) : { h: 'R', r: richt(d ? mische(d, v, klemm(an)) : v), m: 1, s: pf === 'h' ? 1 : 0 }; p.tr = zwei && (pf === 's' || pf === 'f') ? { ...auf(-0.010, -0.045), gR: null } : null;
}
// Einmalige Bogenbewegung, T Sekunden. zug, an, frei, weg = Verlaeufe wie bei K(), frei und weg im Rumpfraum oder als Funktion (p, u, T) im Modellraum. pf = [[ab, Zustand], …]
const lauf = (u, L) => L && K(u, ...L);
function bogen(id, T, hit, G, keys, o = {}) {
  const zug = takt(o.zug, T), an = takt(o.an, T), frei = takt(o.frei, T), weg = takt(o.weg, T), pf = (o.pf || [[0, 's']]).map(([t, v]) => [t / T, v]);
  return folge(id, T, hit / T, G, keys.map(([t, e, d]) => [t / T, e, d]), { ...o, n: o.n || Math.max(16, Math.round(T * 24)), nach: (p, u) => { o.vor?.(p, u * T); const q = rumpf(p), w = wann(pf, u); sehne(p, lauf(u, zug) ?? 0, lauf(u, an) ?? 1, typeof frei === 'function' ? frei(p, u * T, q) : frei && q.m(lauf(u, frei)), w, typeof weg === 'function' ? weg(p, u * T, q) : weg && app(q.R, lauf(u, weg)), o.zwei && u * T < 0.5 ? 1 : 0); o.nach?.(p, u * T); } });
}
// ganze Figur samt Zielpunkten um die Hochachse drehen; l und r = eigene Drehung der Fuesse, hl und hr = Fusshub
function dreh(p, a, l = a, r = a, hl = 0, hr = 0) {
  const q = (v, w) => { const s = Math.sin(w), c = Math.cos(w); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; }; p.pel = q(p.pel, a); p.pelR = [p.pelR[0], p.pelR[1] + a, p.pelR[2]];
  for (const [f, k, w, h] of [['fL', 'kL', l, hl], ['fR', 'kR', r, hr]]) { const g = q(p[f], w); p[k] = q(p[k], (a + w) / 2); p[f] = [g[0], g[1] + h, g[2], (p[f][3] || 0) + h * 4, (p[f][4] || 0) + w]; }
  for (const h of ['hL', 'hR']) if (p[h] && p[h][3]) p[h] = [...q(p[h], a), 1]; for (const k of ['tr', 'tl', 'x1', 'x2', 'x3']) { const t = p[k]; if (t) p[k] = { ...t, ...(t.at && t.at[3] ? { at: [...q(t.at, a), 1] } : null), ...(t.r && t.m ? { r: [t.r[0], (t.r[1] || 0) + a, t.r[2] || 0] } : null) }; }
}
const leg = (p, ...L) => Object.assign(p, ...L), glatt = t => { t = klemm(t); return t * t * (3 - 2 * t); };
// Trippelschritte einer Drehung a(t): Fuesse setzen abwechselnd um, k Schritte je Fuss, h Hub
const trippel = (t, a, k, h) => { const f = o => { const n = klemm(t) * k, i = Math.floor(n), r = (n - i - o) / 0.46; return [a * (i + glatt(r)) / k, r > 0 && r < 1 ? h * Math.sin(r * PI) : 0]; }, l = f(0.02), r = f(0.50); return [l[0], r[0], l[1], r[1]]; };

// ---------- Pfeil aus dem Koecher ----------
const KOECHER = [-0.005, 0.795, -0.146], STECKT = [-0.31, -0.95, 0.02]; // Griff an die Pfeile auf dem Ruecken und ihre Richtung (Rumpfraum)
const anker = (Z, z) => { const p = { ...pose(), ...Z }; sehne(p, z); return rumpf(p).t(p.hR); }; // wo die Zughand im vollen Auszug steht (Rumpfraum)
// Loslassen bei los, Hand im Koecher von a bis b, vor der Schulter bei c, Pfeil auf der Sehne bei e
const nachlegen = (Z, z0, z1, los, a, b, c, e) => { const A = anker(Z, z1), R = add(A, [-0.035, 0.012, -0.030]); return {
  zug: [0, z1, los - 0.03, z1, [los, 'l'], -0.012, los + 0.05, 0.004, los + 0.10, 0, c, 0, e, z0], an: [0, 0, c, 0, e, 1], pf: [[0, 's'], [los - 0.012, 'f'], [los + 0.12, 0], [b, 'h'], [e, 's']],
  frei: [0, A, los - 0.03, A, [los + 0.09, 'o'], R, los + (a - los) * 0.62, [-0.215, 0.775, -0.050], a, KOECHER, b, KOECHER, b + (c - b) * 0.45, [-0.105, 0.930, -0.115], c, [-0.205, 0.830, 0.070]], weg: [0, STECKT, b, STECKT, b + (c - b) * 0.45, [-0.42, -0.90, 0.05], c, [-0.60, -0.55, 0.60]] }; };

// ---------- Bogenschuetze A: Schnellschuss. Vorgebeugt, federnd, Bogen gekippt, die naechsten Pfeile stecken schon in der Bogenhand ----------
const BUND = [0.30, -0.80, 0.52], bund = p => { p.x3 = { h: 'L', r: richt(app(eul(p.tl.r), BUND)), m: 1 }; };
const Z1 = { ...stand(0.105, 0.130, -0.110, -0.105, 0.15, -0.65), pel: [0.004, -0.052, 0.014], pelR: [0.03, -0.45, 0], tor: [0.12, -0.35, -0.03], head: [-0.08, 0.77, 0.04], hL: [-0.085, 0.665, 0.316, 1], eL: [0.5, -1, -0.2], tl: { r: [-0.05, 0, 0.44], m: 1 }, eR: [-0.8, 0.1, -0.9], cape: [0.12, 0, 0.06] };
const schnell = (p, u) => { const b = Math.abs(S(u / 2)), c = S(u); leg(p, stand(0.110, 0.120, -0.115, -0.100, 0.20, -0.65), { pel: [0.008 * c, -0.066 + 0.022 * b, 0.006], pelR: [0.06, -0.36, 0.02 * c], tor: [0.20 - 0.03 * b, -0.18, -0.02 * c], head: [-0.16, 0.50, 0], hL: [0.030, 0.560 + 0.020 * b, 0.270, 1], eL: [0.8, -0.8, -0.2], tl: { r: [0.28, -0.10, 0.80], m: 1 }, eR: [-0.9, -0.3, -0.7], cape: [0.12, 0, 0.06] }); p.fR[1] += 0.012 * b; p.fR[3] = 0.10 * b; sehne(p, 0.030 + 0.01 * b); bund(p); };
// ---------- Bogenschuetze B: Weitschuss. Breiter, tiefer Stand, Oberkoerper weit zurueck, Bogen steil in den Himmel, Zug bis hinter das Ohr ----------
const Z2 = { ...stand(0.075, 0.175, -0.095, -0.170, 0.05, -1.15), pel: [0, -0.075, -0.020], pelR: [0, -0.75, 0.06], tor: [-0.06, -0.55, 0.40], head: [-0.05, 1.24, 0.05], hL: [-0.118, 0.905, 0.150, 1], eL: [0.5, -1, 0], tl: { r: [-0.64, 0.13, 0.05], m: 1 }, eR: [-0.6, 0.3, -1], cape: [0.12, 0, 0.06] };
const weit = (p, u) => { const b = S(u); leg(p, stand(0.080, 0.130, -0.100, -0.125, 0.08, -0.95), { pel: [0, -0.034 + 0.003 * b, -0.006], pelR: [0, -0.62, 0.02], tor: [-0.02 + 0.010 * b, -0.10, 0.05], head: [-0.02, 0.68 + 0.06 * C(u), 0], hL: [0.010, 0.515 + 0.003 * b, 0.225, 1], eL: [0.8, -0.8, -0.3], tl: { r: [0.62, 0, 0.14], m: 1 }, eR: [-0.9, -0.3, -0.7], cape: [0.12, 0, 0.06] }); sehne(p, 0.012); };
// ---------- Waldschuetze A: Pirsch. Kniet auf dem rechten Bein, Bogen fast waagerecht ueber dem Farn ----------
const KNIE = { fL: [0.085, 0.052, 0.135, 0, 0.18], kL: [0.35, 0.25, 1], fR: [-0.085, 0.050, -0.215, 1.35, -0.30], kR: [-0.45, -0.9, 0.55] };
const Z3 = { ...KNIE, pel: [0, -0.205, -0.020], pelR: [0.02, -0.55, 0], tor: [0.06, -0.50, 0.02], head: [-0.02, 1.02, 0.10], hL: [-0.090, 0.525, 0.350, 1], eL: [0.5, -1, 0], tl: { r: [-0.03, 0, 1.12], m: 1 }, eR: [-0.7, 0.2, -1], cape: [0.10, 0, 0.04] };
const pirsch = (p, u) => { const b = S(u * 2), w = K(u, 0, 0, 0.18, 0.30, 0.42, 0.30, 0.60, -0.34, 0.84, -0.34, 1, 0); leg(p, { fL: [...KNIE.fL], fR: [...KNIE.fR], kL: [...KNIE.kL], kR: [...KNIE.kR] }, { pel: [0, -0.208, -0.024], pelR: [0.05, -0.36, 0], tor: [0.16 + 0.010 * b, -0.22, 0], head: [-0.10, 0.56 + w, 0], hL: [0.015, 0.390 + 0.003 * b, 0.270, 1], eL: [0.8, -0.8, -0.2], tl: { r: [0.05, -0.05, 1.30], m: 1 }, eR: [-1, -0.3, -0.5], cape: [0.10, 0, 0.04] }); sehne(p, 0.020); };
// ---------- Waldschuetze B: Laufschuss. Auf den Ballen, hinteres Bein schon im naechsten Schritt, nie zweimal am selben Fleck ----------
const Z4 = { fL: [0.045, 0.056, 0.075, 0.08, 0.05], fR: [-0.060, 0.120, -0.200, 0.95, -0.60], kL: [0.2, 0, 1], kR: [-0.3, 0, 1], pel: [0.006, -0.026, 0.040], pelR: [0.06, -0.68, 0], tor: [0.03, -0.45, -0.20], head: [-0.05, 1.10, 0.14], hL: [-0.112, 0.735, 0.375, 1], eL: [0.5, -1, 0], tl: { r: [-0.02, 0, -0.20], m: 1 }, eR: [-0.6, 0.5, -1], cape: [0.26, 0, 0.16] };
const laufend = (p, u) => { const s = S(u), l = Math.max(0, s), r = Math.max(0, -s), b = Math.abs(C(u)); leg(p, { fL: [0.062, 0.062 + 0.050 * l, 0.070, 0.18 + 0.40 * l, 0.12], fR: [-0.062, 0.062 + 0.050 * r, -0.055, 0.18 + 0.40 * r, -0.45], kL: [0.2, 0, 1], kR: [-0.3, 0, 1], pel: [-0.022 * s, -0.030 + 0.016 * b, 0.010], pelR: [0.04, -0.42 + 0.10 * s, 0.05 * s], tor: [0.06, -0.20 - 0.10 * s, -0.07 * s], head: [-0.04, 0.58, 0], hL: [0.030 - 0.012 * s, 0.640 + 0.010 * b, 0.285, 1], eL: [0.8, -0.8, -0.2], tl: { r: [0.10, -0.04, -0.28 + 0.05 * s], m: 1 }, eR: [-0.9, -0.1, -0.8], cape: [0.20, 0.05 * s, 0.12] }); sehne(p, 0.030); };

hut('gSchnellSz', 0.9, schnell); hut('gWeitSz', 3.2, weit); hut('gPirschSz', 5.0, pirsch, { n: 24 }); hut('gLaufSz', 0.8, laufend);
// Zielen: Bogen heben, dabei ziehen, im Auszug stehen bleiben. d Sekunden
const ZIEL = { Schnell: [0.6, schnell, Z1, 0.030, 0.185], Weit: [0.8, weit, Z2, 0.012, 0.300], Pirsch: [0.8, pirsch, Z3, 0.020, 0.240], Lauf: [0.6, laufend, Z4, 0.030, 0.235] };
for (const [k, [d, G, Z, z0, z1]] of Object.entries(ZIEL)) bogen('a' + k + 'Sz', d, d, G, [[d * 0.5, 's', Z], [d, 's', Z]], { bis: Z, zug: [0, z0, d * 0.25, z0, [d, 'o'], z1], nach: k === 'Schnell' ? bund : null });
// Schuss: Auszug → los → keys → Hut bei t0 = Ende − 0,8 s → aim
function schuss(id, k, T, keys, o) {
  const [d, G, Z, z0, z1] = ZIEL[k], t0 = T - 0.8, L = o.lade; return bogen(id, T, 0.1, G, [...keys, [t0, 's', {}], [t0 + d * 0.5, 's', Z], [t0 + d, 's', Z]], { n: Math.round(T * 26), ...o, ...L, von: Z, bis: Z, zug: [...L.zug, t0, z0, t0 + d * 0.25, z0, [t0 + d, 'o'], z1] });
}
// Schnellschuss: Hand schnellt zur Bogenhand, zupft den naechsten Pfeil heraus, sofort wieder auf die Sehne
const zupfen = (los, a, b, e) => { const A = anker(Z1, 0.185), R = add(A, [-0.03, 0.02, -0.05]), ort = p => sub(p.hL, app(eul(p.tl.r), BUND.map(v => v * 0.135))); return {
  zug: [0, 0.185, los - 0.03, 0.185, [los, 'l'], -0.012, los + 0.05, 0.004, los + 0.10, 0, b, 0, e, 0.030], an: [0, 0, b, 0, e, 1], pf: [[0, 's'], [los - 0.012, 'f'], [los + 0.12, 0], [b, 'h'], [e, 's']],
  frei: (p, t, q) => mische(q.m(t < los - 0.03 ? A : mische(A, R, glatt((t - los + 0.03) / 0.10))), ort(p), K(t, 0, 0, los + 0.05, 0, a, 1, b, 1, 9, 1)), weg: p => app(eul(p.tl.r), BUND) }; };
schuss('sSchnellSz', 'Schnell', 1.5, [
  [0.05, 'l', Z1],
  [0.13, 'o', { ...Z1, hL: [-0.080, 0.700, 0.330, 1], tl: { r: [0.20, 0, 0.60], m: 1 }, pel: [0.004, -0.040, 0.026], tor: [0.06, -0.52, -0.06], head: [-0.04, 0.94, 0.04] }],
  [0.32, 's', { hL: [-0.030, 0.600, 0.265, 1], tl: { r: [0.05, -0.20, 1.15], m: 1 }, pel: [0.004, -0.078, 0.006], tor: [0.26, -0.10, 0], head: [-0.10, 0.44, 0] }],
  [0.52, 's', { hL: [0.010, 0.590, 0.275, 1], tl: { r: [0.15, -0.10, 0.90], m: 1 }, pel: [0, -0.050, 0.010] }],
], { lade: zupfen(0.09, 0.29, 0.34, 0.52), nach: bund });
schuss('sWeitSz', 'Weit', 2.4, [
  [0.06, 'l', Z2],
  [0.18, 'o', { ...Z2, tl: { r: [-0.15, 0.02, 0.10], m: 1 }, hL: [-0.095, 0.910, 0.160, 1], tor: [-0.08, -0.62, 0.42], pel: [0, -0.070, -0.026] }],
  [0.44, 's', { ...Z2, tl: { r: [0.15, 0.02, 0.14], m: 1 }, hL: [-0.080, 0.860, 0.200, 1], tor: [-0.05, -0.55, 0.32], pel: [0, -0.068, -0.020] }],
  [0.76, 's', { hL: [0.000, 0.600, 0.270, 1], tor: [0.02, -0.34, 0.12], head: [0.04, 0.90, 0], tl: { r: [0.50, 0, 0.20], m: 1 }, fL: [0.080, 0.070, 0.150, 0.1, 0.08] }],
  [1.10, 's', { tor: [0.04, -0.12, 0.04], head: [0.12, 0.70, 0], pel: [0, -0.030, -0.004] }],
], { lade: nachlegen(Z2, 0.012, 0.300, 0.09, 0.52, 0.60, 0.82, 1.06) });
schuss('sPirschSz', 'Pirsch', 2.1, [
  [0.06, 'l', Z3],
  [0.16, 'o', { ...Z3, tl: { r: [0.14, 0, 1.24], m: 1 }, hL: [-0.075, 0.535, 0.355, 1], tor: [0.03, -0.60, 0.02], head: [0.0, 1.12, 0.06] }],
  [0.46, 's', { tor: [0.36, -0.30, 0], pel: [0, -0.216, -0.034], head: [-0.24, 0.66, 0], hL: [-0.010, 0.420, 0.290, 1], tl: { r: [0.08, -0.02, 1.38], m: 1 } }],
  [0.90, 's', { tor: [0.24, -0.24, 0], head: [-0.12, 0.60, 0] }],
], { lade: nachlegen(Z3, 0.020, 0.240, 0.09, 0.46, 0.56, 0.82, 1.06) });
// Laufschuss: eine ganze Drehung nach jedem Schuss, der neue Pfeil kommt im Schwung aus dem Koecher
const wirbel = (t0, t1, dir, k = 3, h = 0.055) => (p, t) => { const q = (t - t0) / (t1 - t0); if (q <= 0 || q >= 1) return; const a = dir * 2 * PI * glatt(q) * 0.5 + dir * PI * q, [l, r, hl, hr] = trippel(q, dir * 2 * PI, k, h); dreh(p, a, a * 0.6 + l * 0.4, a * 0.6 + r * 0.4, hl, hr); };
const ENG = { fL: [0.052, 0.066, 0.040, 0.25, 0.10], fR: [-0.052, 0.066, -0.040, 0.25, -0.20] };
schuss('sLaufSz', 'Lauf', 1.5, [
  [0.05, 'l', Z4],
  [0.13, 'o', { ...Z4, tl: { r: [0.35, 0, -0.10], m: 1 }, hL: [-0.090, 0.745, 0.380, 1], fR: [-0.060, 0.080, -0.120, 0.6, -0.5], pel: [0.004, -0.045, 0.020] }],
  [0.34, 's', { ...ENG, pel: [0, -0.014, 0], tor: [0.02, -0.12, 0.10], head: [-0.02, 0.30, -0.06], hL: [0.110, 0.620, 0.230, 1], tl: { r: [0.55, 0.20, -0.30], m: 1 }, cape: [0.55, 0, 0.30] }],
  [0.54, 's', { ...ENG, pel: [0, -0.030, 0], tor: [0.04, -0.16, 0.04], head: [-0.02, 0.44, 0], hL: [0.070, 0.630, 0.255, 1], tl: { r: [0.35, 0.05, -0.28], m: 1 }, cape: [0.55, 0, 0.30] }],
], { lade: nachlegen(Z4, 0.030, 0.235, 0.09, 0.24, 0.29, 0.44, 0.60), n: 48, nach: wirbel(0.12, 0.68, 1) });

// ---------- Bogen: entspanntes Stehen ----------
// Schnellschuss: wippt mit der Fussspitze und zupft auf der Sehne herum. Stillstehen liegt ihm nicht
hut('iSchnellSz', 4.0, (p, u) => {
  const t = Math.abs(S(u * 2)), w = C(u), z = (a, b) => K(u, a, 0, a + 0.05, 1, [a + 0.065, 'l'], 0, b, 0), d = Math.max(z(0.12, 0.2), z(0.24, 0.3), z(0.62, 0.7), z(0.72, 0.8), z(0.80, 0.9));
  leg(p, { fL: [0.080, 0.052, 0.030, 0, 0.30], fR: [-0.085, 0.056 + 0.006 * t, 0.010, -0.36 * t, -0.35], pel: [0.020 + 0.004 * w, -0.016, 0], pelR: [0, -0.06, -0.06], tor: [0.05, -0.10, 0.07], head: [-0.02 + 0.05 * t, K(u, 0, 0.30, 0.10, -0.10, 0.36, -0.10, 0.48, 0.55, 0.58, 0.55, 0.66, 0.05, 0.9, 0.05, 1, 0.30), 0.04], hL: [0.105, 0.555, 0.195, 1], eL: [1, -0.6, -0.4], tl: { r: [0.10, -0.25, 0.98], m: 1 }, eR: [-1, -0.4, -0.3] });
  sehne(p, 0.004 + 0.045 * d, 1, null, 0); bund(p);
}, { n: 48 });
// Weitschuss: Bogen steht auf dem Boden, Hand ueber den Augen, Blick zum Horizont
hut('iWeitSz', 7.0, (p, u) => {
  const b = S(u * 2), w = K(u, 0, 0, 0.20, 0, 0.29, 1, 0.74, 1, 0.84, 0, 1, 0), y = K(u, 0, -0.25, 0.20, -0.15, 0.32, 0.35, 0.48, 0.40, 0.62, -0.35, 0.74, -0.35, 0.88, -0.25, 1, -0.25);
  leg(p, { fL: [0.085, 0.052, 0.045, 0, 0.25], fR: [-0.085, 0.052, -0.030, 0, -0.40], pel: [-0.006, -0.010 - 0.002 * b, 0], pelR: [0, -0.10, 0.02], tor: [0.00 + 0.012 * b - 0.03 * w, -0.04 + 0.12 * y * w, 0], head: [0.02 - 0.06 * w, y, 0], eL: [1, -0.5, -0.2], tl: { at: [0.170, 0.404, 0.165, 1], r: [0.02, -0.10, 0.03], m: 1, gL: 0.165 }, x1: { of: 'L', p: [0, 0.026, -0.062] }, x2: { h: 'R', r: [2.4, 0, 0], m: 1, s: 0 }, hR: K(w, 0, [-0.178, 0.425, 0.045], 0.5, [-0.195, 0.690, 0.165], 1, [-0.078, 0.905, 0.128]), eR: K(w, 0, [-0.6, -0.4, -1], 1, [-1, 0.15, 0.2]) });
}, { n: 40 });
// Pirsch: hockt auf den Fersen, der Bogen liegt ueber den Knien, mit einem Pfeil zeichnet er Faehrten in den Staub
hut('iPirschSz', 6.0, (p, u) => {
  const b = S(u * 2), m = K(u, 0, 1, 0.55, 1, 0.62, 0, 0.90, 0, 1, 1), y = K(u, 0, -0.10, 0.55, -0.16, 0.64, 0.42, 0.74, 0.42, 0.82, -0.45, 0.90, -0.45, 1, -0.10);
  leg(p, { fL: [0.095, 0.052, 0.085, 0, 0.35], fR: [-0.095, 0.066, 0.040, 0.30, -0.40], kL: [0.45, 0.4, 1], kR: [-0.5, 0.4, 1], pel: [0, -0.228, -0.055], pelR: [0.10, 0, 0], tor: [0.34 + 0.012 * b, -0.05, 0], head: [-0.06 + 0.24 * m - 0.22 * (1 - m), y, 0], hL: [0.070, 0.332, 0.175, 1], eL: [1, -0.3, 0], tl: { r: [0.15, 0.10, 1.42], m: 1 }, eR: [-1, -0.2, 0.1], cape: [0.12, 0, 0.02] });
  sehne(p, 0, 0, [-0.120 + 0.022 * m * S(u * 6), 0.345 + 0.05 * (1 - m), 0.165 + 0.020 * m * C(u * 6)], 'h', [0.10, -0.68, 0.66]);
}, { n: 48 });
// Laufschuss: Bogen ueber der Schulter, Hand in der Huefte, tritt von einem Bein aufs andere
hut('iLaufSz', 3.2, (p, u) => {
  const s = K(u, 0, 1, 0.34, 1, 0.50, -1, 0.84, -1, 1, 1), h = K(u, 0.32, 0, 0.42, 1, 0.52, 0, 1, 0), g = K(u, 0, 0, 0.82, 0, 0.92, 1, 1, 0), b = S(u * 2);
  leg(p, { fL: [0.072, 0.052 + 0.045 * h, 0.030, 0.30 * h + 0.22 * Math.max(0, -s), 0.25], fR: [-0.072, 0.052 + 0.045 * g, 0.010, 0.30 * g + 0.22 * Math.max(0, s), -0.30], pel: [0.026 * s, -0.012 + 0.010 * (h + g), 0], pelR: [0, -0.08, -0.07 * s], tor: [0.00 + 0.010 * b, 0.02, 0.08 * s], head: [-0.03, K(u, 0, 0.45, 0.30, 0.45, 0.46, -0.45, 0.80, -0.45, 1, 0.45), -0.03 * s], hL: [0.172, 0.650, 0.150], eL: [0.9, -1, -0.1], tl: { r: [-0.92, 0.10, -0.16] }, x1: { of: 'L', p: [0, 0.026, -0.062] }, x2: { h: 'R', r: [2.4, 0, 0], m: 1, s: 0 }, hR: [-0.150, 0.480, 0.045], eR: [-1, 0.05, -0.55], cape: [0.12, 0.03 * s, 0.06] });
}, { n: 32 });
// Marschieren mit den Pfeilen in der Faust (nur Schnellschuss)
for (const [n, a] of [['wSchnellSz', 'jogBw'], ['rSchnellSz', 'runBw']]) CLIPS[n] = { ...CLIPS[a], id: n, f: (p, u) => { CLIPS[a].f(p, u); p.x3 = { h: 'L', r: [2.0, 0.25, 0.1], m: 1 }; } };

// ---------- Bogen: Abwehr und Treffer ----------
// zurueck in die Hut, der Pfeil bleibt auf der Sehne; wo die Hand loslaesst, haelt ihn der Zeigefinger der Bogenhand
bogen('pSchnellSz', 0.45, 0.11, schnell, [ // duckt sich weg und schlaegt mit dem Bogen zur Seite
  [0.11, 'o', { pel: [-0.050, -0.125, -0.020], pelR: [0.10, -0.10, 0.10], tor: [0.34, 0.10, 0.14], head: [-0.30, 0.02, -0.10], hL: [0.120, 0.640, 0.250, 1], tl: { r: [-0.10, 0.30, -0.35], m: 1 }, fR: [-0.150, 0.052, -0.080, 0, -0.65] }],
  [0.24, 's', { pel: [-0.036, -0.105, -0.010], pelR: [0.08, -0.16, 0.06], tor: [0.28, 0.04, 0.08], hL: [0.110, 0.600, 0.250, 1], tl: { r: [0.05, 0.20, 0.10], m: 1 }, fR: [-0.150, 0.052, -0.080, 0, -0.65] }],
  [0.36, 's', { fR: [-0.130, 0.080, -0.095, 0.2, -0.65], pel: [0, -0.050, 0] }],
], { zug: [0, 0.03, 0.45, 0.03], nach: bund });
bogen('pWeitSz', 0.60, 0.16, weit, [ // stellt den langen Bogen wie einen Stab quer vor den Hieb
  [0.16, 'o', { pel: [0, -0.060, -0.040], pelR: [0, -0.30, 0], tor: [-0.12, -0.06, 0.04], head: [0.02, 0.36, 0], hL: [-0.010, 0.830, 0.235, 1], tl: { r: [0.05, 0, 1.36], m: 1 }, eL: [1, 0, 0.2], fR: [-0.110, 0.052, -0.190, 0.1, -0.95] }],
  [0.30, 'o', { pel: [0, -0.092, -0.056], pelR: [0, -0.28, 0], tor: [-0.04, -0.06, 0.04], head: [0.10, 0.34, 0], hL: [-0.010, 0.765, 0.200, 1], tl: { r: [0.05, 0, 1.44], m: 1 }, eL: [1, 0, 0.2], fR: [-0.110, 0.052, -0.190, 0.1, -0.95] }],
  [0.48, 's', { fR: [-0.105, 0.085, -0.150, 0.25, -0.95] }],
], { an: [0, 1, 0.10, 0, 0.36, 0, 0.56, 1], frei: [0, [-0.02, 0.56, 0.20], 0.14, [-0.170, 0.810, 0.205], 0.32, [-0.170, 0.760, 0.180], 0.56, [-0.02, 0.58, 0.18]], pf: [[0, 's'], [0.09, 'h'], [0.55, 's']], weg: [0, [0.35, -0.55, 0.75]], zug: [0, 0.012, 0.6, 0.012] });
bogen('pPirschSz', 0.60, 0.14, pirsch, [ // macht sich platt, der Bogen liegt schuetzend ueber dem Kopf
  [0.14, 'o', { pel: [0.010, -0.238, -0.055], pelR: [0.30, -0.20, 0.05], tor: [0.62, 0.05, 0.06], head: [-0.20, 0.20, 0], hL: [0.030, 0.560, 0.255, 1], tl: { r: [-0.25, 0.10, 1.48], m: 1 }, eL: [1, 0.1, 0.3] }],
  [0.32, 's', { pel: [0.008, -0.232, -0.048], pelR: [0.26, -0.22, 0.05], tor: [0.56, 0.02, 0.05], head: [-0.24, 0.24, 0], hL: [0.030, 0.520, 0.255, 1], tl: { r: [-0.18, 0.08, 1.44], m: 1 }, eL: [1, 0.1, 0.3] }],
], { zug: [0, 0.02, 0.6, 0.02] });
bogen('pLaufSz', 0.55, 0.16, laufend, [ // springt zurueck und laesst den Hieb an sich vorbeigehen
  [0.05, 's', { pel: [0, -0.070, 0.010] }],
  [0.18, 'o', { pel: [0.030, 0.020, -0.110], pelR: [0.10, 0.62, -0.10], tor: [0.20, 0.40, -0.12], head: [-0.05, -0.80, 0.05], hL: [0.210, 0.690, 0.050, 1], tl: { r: [0.60, 0.70, -0.50], m: 1 }, eL: [1, -0.4, 0], fL: [0.090, 0.120, -0.060, 0.50, 0.60], fR: [-0.040, 0.140, -0.170, 0.60, 0.20], cape: [0.45, -0.1, 0.25] }],
  [0.30, 'i', { pel: [0.020, -0.075, -0.090], pelR: [0.12, 0.30, 0], tor: [0.18, 0.20, 0], head: [-0.06, -0.20, 0], hL: [0.160, 0.640, 0.140, 1], tl: { r: [0.40, 0.30, -0.35], m: 1 }, fL: [0.085, 0.056, -0.020, 0.10, 0.40], fR: [-0.055, 0.060, -0.150, 0.20, -0.10], cape: [0.05, 0, 0.0] }],
  [0.44, 's', { pel: [0, -0.020, -0.020], fL: [0.070, 0.095, 0.030, 0.40, 0.20] }],
], { n: 24, zug: [0, 0.03, 0.55, 0.03], an: [0, 1, 0.12, 0, 0.32, 0, 0.50, 1], frei: [0, [-0.05, 0.62, 0.17], 0.14, [-0.215, 0.640, 0.060], 0.30, [-0.200, 0.600, 0.090], 0.50, [-0.05, 0.62, 0.17]], pf: [[0, 's'], [0.10, 'h'], [0.49, 's']], weg: [0, [0.30, -0.45, 0.80]] });
const mehr = (G, d, k) => { const p = pose(); G(p, 0); return Object.fromEntries(Object.entries(d).map(([f, v]) => [f, f === 'tr' || f === 'tl' ? { ...v, ...(v.at ? { at: misch(p[f].at, v.at, k) } : null), r: misch(p[f].r, v.r, k) } : misch(p[f], v, k)])); }; // Abweichung von der Hut verstaerken
const zuck = (id, T, G, a, b, o) => bogen(id, T, 0.06, G, [[0.07, 'o', mehr(G, a, 1.7)], [0.20, 's', mehr(G, b, 1.3)]], { n: 16, ...o });
zuck('fSchnellSz', 0.36, schnell, { pel: [-0.014, -0.075, -0.045], tor: [-0.12, -0.52, 0.14], head: [0.18, 0.62, 0.16], hL: [0.090, 0.600, 0.235, 1], tl: { r: [-0.10, 0.15, 0.40], m: 1 }, fR: [-0.115, 0.052, -0.130, 0, -0.65] }, { pel: [-0.006, -0.090, -0.024], tor: [0.30, -0.20, 0.04], head: [-0.06, 0.40, 0], fR: [-0.115, 0.070, -0.120, 0.15, -0.65] }, { zug: [0, 0.03, 0.36, 0.03], nach: bund });
zuck('fWeitSz', 0.50, weit, { pel: [-0.010, -0.050, -0.045], tor: [-0.20, -0.32, 0.18], head: [0.22, 0.70, 0.12], hL: [0.060, 0.580, 0.215, 1], tl: { r: [0.30, 0, -0.05], m: 1 } }, { pel: [-0.004, -0.062, -0.020], tor: [0.14, -0.14, 0.06], head: [0.04, 0.56, 0], hL: [0.030, 0.520, 0.220, 1] }, { zug: [0, 0.012, 0.5, 0.012] });
zuck('fPirschSz', 0.45, pirsch, { pel: [-0.012, -0.214, -0.055], tor: [-0.12, -0.45, 0.16], head: [0.16, 0.66, 0.14], hL: [0.060, 0.450, 0.245, 1], tl: { r: [-0.10, 0, 1.00], m: 1 } }, { pel: [-0.004, -0.216, -0.040], tor: [0.32, -0.26, 0.04], head: [-0.10, 0.52, 0] }, { zug: [0, 0.02, 0.45, 0.02] });
zuck('fLaufSz', 0.38, laufend, { pel: [0.030, -0.050, -0.050], pelR: [0.02, -0.10, -0.08], tor: [-0.10, 0.10, -0.16], head: [0.10, 0.10, -0.16], hL: [0.140, 0.660, 0.220, 1], tl: { r: [0.0, 0.30, -0.60], m: 1 }, fR: [-0.070, 0.110, -0.120, 0.7, -0.4], cape: [0.4, 0, 0.2] }, { pel: [0.012, -0.055, -0.020], tor: [0.14, -0.10, -0.04], fR: [-0.066, 0.056, -0.090, 0.1, -0.45] }, { zug: [0, 0.03, 0.38, 0.03] });

// ---------- Bogen: Meisterstuecke ----------
// Pfeilregen: zwei Pfeile auf einen Zug, der Rueckstoss traegt ihn in einen Hopser nach hinten
schuss('mSchnellSz', 'Schnell', 1.5, [
  [0.06, 'l', { ...Z1, tor: [0.10, -0.42, 0.02] }],
  [0.20, 'o', { ...Z1, pel: [0.004, 0.030, -0.070], pelR: [-0.04, -0.55, 0], tor: [-0.12, -0.55, 0.10], head: [0.0, 1.04, 0], hL: [-0.040, 0.910, 0.230, 1], tl: { r: [-0.55, 0, 0.30], m: 1 }, fL: [0.090, 0.150, 0.060, 0.60, 0.15], fR: [-0.100, 0.140, -0.150, 0.70, -0.65] }],
  [0.33, 'i', { pel: [0.004, -0.115, -0.055], pelR: [0.06, -0.40, 0], tor: [0.30, -0.20, 0], head: [-0.22, 0.52, 0], hL: [0.010, 0.560, 0.240, 1], tl: { r: [0.15, -0.20, 1.15], m: 1 }, fL: [0.115, 0.052, 0.060, 0, 0.20], fR: [-0.120, 0.052, -0.175, 0, -0.65] }],
  [0.50, 's', { pel: [0, -0.060, -0.020], tor: [0.22, -0.10, 0], hL: [0.010, 0.590, 0.270, 1], tl: { r: [0.15, -0.10, 0.90], m: 1 }, fL: [0.115, 0.075, 0.085, 0.15, 0.20], fR: [-0.120, 0.052, -0.160, 0, -0.65] }],
  [0.60, 's', { fR: [-0.118, 0.080, -0.120, 0.2, -0.65] }],
], { lade: zupfen(0.09, 0.36, 0.41, 0.58), zwei: 1, nach: bund });
// Kernschuss: bleibt nach dem Schuss wie gemeisselt stehen, laesst den Bogen in einem weiten Halbkreis sinken und sieht unter der flachen Hand nach, ob es gesessen hat
schuss('mWeitSz', 'Weit', 2.4, [
  [0.05, 'l', { ...Z2, tor: [-0.07, -0.57, 0.43] }],
  [0.14, 'o', { ...Z2, tl: { r: [-0.25, 0.06, 0.05], m: 1 }, hL: [-0.110, 0.910, 0.170, 1], tor: [-0.09, -0.64, 0.42], pel: [0, -0.080, -0.030] }],
  [0.40, 's', { ...Z2, tl: { r: [-0.05, 0.06, 0.05], m: 1 }, hL: [-0.110, 0.900, 0.170, 1], tor: [-0.09, -0.64, 0.42], pel: [0, -0.080, -0.030] }],
  [0.72, 's', { pel: [0.004, -0.034, 0.012], pelR: [0, -0.20, 0], tor: [-0.04, 0.05, 0], head: [-0.02, 0.15, 0], hL: [0.290, 0.660, 0.060, 1], tl: { r: [0.35, 0.60, -0.45], m: 1 }, eL: [1, -0.6, -0.3], eR: [-1, 0.15, 0.2] }],
  [1.02, 's', { pel: [0.004, -0.032, 0.016], pelR: [0, -0.20, 0], tor: [-0.02, 0.06, 0], head: [0.02, 0.18, 0], hL: [0.255, 0.480, 0.090, 1], tl: { r: [0.60, 0.40, -0.20], m: 1 }, eL: [1, -0.6, -0.3], eR: [-1, 0.15, 0.2] }],
  [1.34, 's', { tor: [0.02, -0.14, 0.05], head: [0.08, 0.66, 0], hL: [0.060, 0.530, 0.240, 1] }],
], { lade: (() => { const L = nachlegen(Z2, 0.012, 0.300, 0.09, 1.16, 1.22, 1.40, 1.56), A = anker(Z2, 0.300); return { ...L, frei: [0, A, 0.06, A, [0.18, 'o'], add(A, [-0.045, 0.010, -0.050]), 0.42, add(A, [-0.055, 0.0, -0.050]), 0.70, [-0.080, 0.905, 0.130], 0.98, [-0.080, 0.905, 0.130], 1.08, [-0.200, 0.880, 0.000], 1.16, KOECHER, 1.22, KOECHER, 1.30, [-0.105, 0.930, -0.115], 1.40, [-0.205, 0.830, 0.070]], weg: [0, STECKT, 1.22, STECKT, 1.30, [-0.42, -0.90, 0.05], 1.40, [-0.60, -0.55, 0.60]] }; })() });
// Blattschuss: waechst mit dem Schuss aus dem Knien empor, bleibt stehen, bis der Pfeil da ist, und verschwindet wieder im Laub
schuss('mPirschSz', 'Pirsch', 2.1, [
  [0.05, 'l', { ...Z3, pel: [0, -0.200, -0.016] }],
  [0.24, 'o', { ...Z3, pel: [0, -0.070, 0.030], pelR: [0.02, -0.70, 0], tor: [-0.02, -0.62, 0.04], head: [0.02, 1.26, 0], hL: [-0.085, 0.700, 0.390, 1], tl: { r: [0.05, 0, 0.55], m: 1 }, fR: [-0.085, 0.066, -0.215, 0.55, -0.60], kR: [-0.3, -0.2, 1] }],
  [0.56, 's', { ...Z3, pel: [0, -0.066, 0.026], pelR: [0.02, -0.70, 0], tor: [-0.02, -0.64, 0.04], head: [0.04, 1.28, 0], hL: [-0.085, 0.690, 0.385, 1], tl: { r: [0.30, 0, 0.50], m: 1 }, fR: [-0.085, 0.066, -0.215, 0.55, -0.60], kR: [-0.3, -0.2, 1] }],
  [0.86, 's', { pel: [0.004, -0.226, -0.040], pelR: [0.20, -0.30, 0], tor: [0.44, -0.16, 0], head: [-0.36, 0.50, 0], hL: [0.010, 0.390, 0.285, 1], tl: { r: [0.05, 0, 1.44], m: 1 } }],
  [1.08, 's', { tor: [0.24, -0.24, 0], head: [-0.12, 0.60, 0] }],
], { lade: nachlegen(Z3, 0.020, 0.240, 0.09, 0.78, 0.86, 1.04, 1.24) });
// Doppelsehne: zwei Pfeile, dann eine Drehung in der Luft, beide Fuesse vom Boden
schuss('mLaufSz', 'Lauf', 1.5, [
  [0.05, 'l', { ...Z4, pel: [0.006, -0.050, 0.030] }],
  [0.13, 'o', { ...Z4, tl: { r: [0.20, 0, 0.30], m: 1 }, hL: [-0.090, 0.760, 0.375, 1], fR: [-0.060, 0.056, -0.090, 0.1, -0.5], pel: [0.004, -0.085, 0.010], tor: [0.10, -0.50, -0.05] }],
  [0.34, 'o', { fL: [0.045, 0.200, -0.015, 0.85, 0.10], fR: [-0.045, 0.215, -0.060, 0.95, -0.10], kL: [0.2, 0.1, 1], kR: [-0.2, 0.1, 1], pel: [0, 0.105, 0], pelR: [0, -0.10, 0], tor: [-0.02, -0.08, 0], head: [0.02, 0.20, 0], hL: [0.150, 0.850, 0.190, 1], tl: { r: [0.0, 0.20, -0.70], m: 1 }, cape: [0.85, 0, 0.45] }],
  [0.52, 'i', { fL: [0.070, 0.058, 0.055, 0.12, 0.15], fR: [-0.070, 0.058, -0.060, 0.12, -0.40], pel: [0, -0.095, 0], tor: [0.20, -0.16, 0], head: [-0.16, 0.40, 0], hL: [0.050, 0.590, 0.260, 1], tl: { r: [0.30, 0, -0.10], m: 1 }, cape: [0.20, 0, -0.10] }],
], { lade: nachlegen(Z4, 0.030, 0.235, 0.09, 0.27, 0.32, 0.48, 0.64), zwei: 1, n: 52, nach: (p, t) => { const q = klemm((t - 0.10) / 0.44); if (q <= 0 || q >= 1) return; dreh(p, -2 * PI * (0.45 * glatt(q) + 0.55 * q)); } });

// ---------- Armbrust ----------
const SPANN = 0.035, LOSE = 0.155; // Lage der Sehne auf dem Schaft
// y Sehne auf dem Schaft, bolzen 0 keiner | 'l' eingelegt | 'f' fliegt los | 'h' in der linken Hand
const ladung = (p, y = SPANN, bolzen = 'l') => { p.x1 = { of: 'R', p: [0, y, 0] }; p.x2 = bolzen === 'l' ? { of: 'R', p: [0, SPANN, 0.022] } : bolzen === 'f' ? { of: 'R', p: [0, SPANN + 0.3, 0.022], s: 0 } : { h: 'L', r: [2.6, 0.2, 0], m: 0, s: bolzen === 'h' ? 1 : 0 }; };
const armbrust = (id, T, hit, G, keys, o = {}) => { const y = takt(o.y, T), bz = (o.bz || [[0, 'l']]).map(([t, v]) => [t / T, v]); return folge(id, T, hit / T, G, keys.map(([t, e, d]) => [t / T, e, d]), { ...o, n: o.n || Math.max(16, Math.round(T * 22)), nach: (p, u) => { o.vor?.(p, u * T); ladung(p, lauf(u, y) ?? SPANN, wann(bz, u)); o.nach?.(p, u * T); } }); };
// Guertelhaken: haengt vorn am Guertel, w = 1 greift er in die Sehne
const haken = (p, w = 0, s = 0) => {
  const Rp = eul(p.pelR), o = add(add(J[B.PEL], p.pel), app(Rp, sub([0, 0.454, 0.132], J[B.PEL]))), frei = [0.02 + s * 0.08, -0.90, 0.50 + 6.5 * klemm(-p.pel[1])]; let d = app(Rp, frei), l = 0.66;
  if (w > 0 && p.tr?.at) { const R = p.tr.m ? eul(p.tr.r) : mul(rumpf(p).R, eul(p.tr.r)), t = p.tr.at[3] ? p.tr.at.slice(0, 3) : rumpf(p).m(p.tr.at), z = sub(add(t, app(R, [0, p.x1.p[1], -0.020])), o), L = Math.hypot(...z); d = mische(d, z.map(v => v / L), w); l = 0.66 + (Math.max(0.66, Math.min(1.35, L / 0.150)) - 0.66) * w; }
  p.x3 = { at: [...o, 1], r: richt(d.map(v => -v)), m: 1, s: l };
};
const ANSCHLAG = { eR: [-1, -0.7, -0.2], eL: [0.6, -1, 0] };
// Setzschild: breit und aufrecht, der Kolben sitzt an der Schulter
const ZA = { ...ANSCHLAG, ...stand(0.100, 0.105, -0.110, -0.105, 0.10, -0.60), pel: [0, -0.045, -0.004], pelR: [0, -0.42, 0], tor: [0.02, -0.08, 0.03], head: [0.06, 0.42, -0.12], tr: { at: [-0.075, 0.738, 0.115, 1], r: [PI / 2, 0.02, 0], m: 1, gR: 0, gL: 0.135 } };
const setz = (p, u) => { const b = S(u); leg(p, stand(0.105, 0.085, -0.110, -0.075, 0.18, -0.50), ANSCHLAG, { pel: [0, -0.050 + 0.003 * b, -0.010], pelR: [0.02, -0.26, 0], tor: [0.06 + 0.010 * b, -0.10, 0], head: [-0.02, 0.34, 0], tr: { at: [-0.070, 0.545 + 0.004 * b, 0.150, 1], r: [0.52, 0.25, -0.42], m: 1, gR: 0, gL: 0.140 } }); ladung(p); };
// Guertelhaken: weiter Ausfallschritt, die Armbrust unter dem Arm, alles draengt nach vorn
const ZB = { ...ANSCHLAG, ...stand(0.085, 0.190, -0.105, -0.155, 0.08, -0.75), pel: [0, -0.088, 0.034], pelR: [0.10, -0.36, 0], tor: [0.26, -0.12, 0.05], head: [-0.24, 0.42, -0.08], tr: { at: [-0.105, 0.600, 0.185, 1], r: [PI / 2 - 0.02, 0.03, 0], m: 1, gR: 0, gL: 0.150 } };
const guertel = (p, u) => { const s = S(u), b = Math.abs(C(u)); leg(p, stand(0.105, 0.145, -0.110, -0.115, 0.18, -0.65), ANSCHLAG, { pel: [0.014 * s, -0.070 + 0.014 * b, 0.016 + 0.014 * s], pelR: [0.10, -0.30, 0.03 * s], tor: [0.22, -0.10 + 0.08 * s, -0.03 * s], head: [-0.24, 0.38 - 0.08 * s, 0], tr: { at: [-0.130, 0.490 + 0.010 * b, 0.110, 1], r: [1.30, 0.10 + 0.22 * s, -0.10], m: 1, gR: 0, gL: 0.145 } }); p.fR[1] += 0.010 * Math.max(0, s); p.fR[3] = 0.12 * Math.max(0, s); ladung(p); haken(p, 0, s); };
hut('gSetzSz', 3.0, setz); hut('gGuertelSz', 1.1, guertel);
armbrust('aSetzSz', 0.6, 0.6, setz, [[0.45, 's', ZA], [0.6, 's', ZA]], { bis: ZA }); armbrust('aGuertelSz', 0.45, 0.45, guertel, [[0.36, 'o', ZB], [0.45, 's', ZB]], { bis: ZB, nach: haken });
const LOS = [0, SPANN, 0.07, SPANN, [0.09, 'l'], LOSE], mitTr = (Z, t) => ({ ...Z, tr: { ...Z.tr, ...t } });
armbrust('sSetzSz', 0.9, 0.1, setz, [
  [0.06, 'l', ZA], [0.13, 'o', { ...mitTr(ZA, { at: [-0.075, 0.750, 0.088, 1], r: [PI / 2 - 0.05, 0.02, 0] }), pel: [0, -0.045, -0.014], tor: [-0.02, -0.12, 0.03] }],
  [0.36, 's', ZA], [0.62, 's', { ...mitTr(ZA, { at: [-0.070, 0.690, 0.125, 1], r: [PI / 2 + 0.10, 0.02, 0] }), head: [-0.02, 0.44, -0.02] }], [0.9, 's', mitTr(ZA, { at: [-0.060, 0.660, 0.130, 1], r: [PI / 2 + 0.25, 0.02, 0] })],
], { von: ZA, bis: mitTr(ZA, { at: [-0.060, 0.660, 0.130, 1], r: [PI / 2 + 0.25, 0.02, 0] }), y: LOS, bz: [[0, 'l'], [0.06, 'f'], [0.3, 0]] });
armbrust('sGuertelSz', 0.8, 0.1, guertel, [
  [0.05, 'l', ZB], [0.15, 'o', { ...mitTr(ZB, { at: [-0.110, 0.700, 0.095, 1], r: [0.78, 0.02, 0.12] }), pel: [-0.004, -0.058, -0.030], pelR: [-0.02, -0.46, 0], tor: [-0.02, -0.26, 0.08], head: [-0.02, 0.62, -0.06], fR: [-0.110, 0.060, -0.200, 0.15, -0.75] }],
  [0.40, 's', { ...mitTr(ZB, { at: [-0.110, 0.600, 0.165, 1], r: [1.42, 0.03, 0] }), pel: [0, -0.078, 0.010], tor: [0.18, -0.12, 0.05], fR: [-0.110, 0.052, -0.195, 0, -0.75] }], [0.8, 's', mitTr(ZB, { at: [-0.090, 0.560, 0.180, 1], r: [PI / 2 + 0.20, 0.03, 0] })],
], { von: ZB, bis: mitTr(ZB, { at: [-0.090, 0.560, 0.180, 1], r: [PI / 2 + 0.20, 0.03, 0] }), y: LOS, bz: [[0, 'l'], [0.05, 'f'], [0.3, 0]], nach: p => haken(p) });

// Spannen A: ganz herum, in die Hocke, das Brett auf dem Ruecken deckt alles. Mit beiden Haenden in zwei Rucken spannen, Bolzen aus der Tasche, wieder herum
const HOCKE = { fL: [0.115, 0.052, 0.020, 0, 0.45], fR: [-0.018, 0.062, 0.120, 0, 0], kL: [0.75, 0.3, 1], kR: [-0.95, 0.4, 0.8], pel: [0.004, -0.236, -0.034], pelR: [0.10, 0, 0], tor: [0.50, 0, 0], head: [0.20, 0, 0], eR: [-1, 0.2, -0.3], eL: [1, 0.2, -0.3], tr: { at: [0, 0.300, 0.140, 1], r: [PI - 0.05, 0, 0], m: 1, gR: null, gL: null } };
const TASCHE = [0.150, 0.445, 0.050]; // Bolzentasche an der linken Huefte (Ruhelage)
const SCHAFTR = -0.075, SCHAFTL = -0.010; // Haende am Kolben, waehrend die Armbrust auf dem Buegel steht
const ort = (p, v) => add(p.tr.at.slice(0, 3), app(eul(p.tr.r), v));
const hueft = (p, v) => add(add(J[B.PEL], p.pel), app(eul(p.pelR), sub(v, J[B.PEL])));
const ladeA = (p, t) => { // Haende waehrend des Spannens; ausserhalb halten gR und gL die Waffe
  const y = K(t, 0, LOSE, 0.98, LOSE, [1.18, 'o'], 0.105, 1.34, 0.110, [1.58, 'o'], SPANN - 0.004, 1.66, SPANN, 9, SPANN); p.x1.p = [0, y, 0];
  if (t < 0.42 || t > 2.42) return; const an = K(t, 0.42, 0, 0.72, 1, 1.70, 1, 1.86, 0, 9, 0), bo = K(t, 1.70, 0, 1.94, 1, 2.02, 1, 2.22, 2, 2.30, 2, 2.42, 0, 9, 0);
  const R0 = ort(p, [-0.012, SCHAFTR, 0.012]), L0 = ort(p, [0.012, SCHAFTL, 0.012]), s = v => ort(p, [v, y, -0.026]); p.tr.gR = null; p.tr.gL = null; const c = t < 0.72 ? glatt((t - 0.42) / 0.12) : 1, e = t > 2.30 ? 1 - glatt((t - 2.30) / 0.12) : 1, gR = ort(p, [0, 0, 0]), gL = ort(p, [0, 0.135, 0]);
  p.hR = [...mische(gR, mische(R0, s(-0.042), an), Math.min(c, e)), 1]; const T = hueft(p, TASCHE), E = ort(p, [0.020, 0.06, -0.030]); p.hL = [...mische(gL, bo <= 1 ? mische(mische(L0, s(0.042), an), T, bo) : mische(T, E, bo - 1), t > 2.22 ? e : c), 1];
};
const dreheA = (p, t, a, b, c, d) => { const x = klemm((t - a) / (b - a)), y = klemm((t - c) / (d - c)); if (x <= 0 || y >= 1) return; if (y <= 0) { const [l, r, hl, hr] = trippel(x, -PI, 2, 0.045); dreh(p, -PI * glatt(x), l, r, hl, hr); } else { const [l, r, hl, hr] = trippel(1 - y, -PI, 2, 0.045); dreh(p, -PI * glatt(1 - y), l, r, hl, hr); } };
const TIEF = mitTr(ZA, { at: [-0.060, 0.660, 0.130, 1], r: [PI / 2 + 0.25, 0.02, 0] });
armbrust('lSetzSz', 3.4, 1.58, setz, [
  [0.26, 's', { pel: [0, -0.090, -0.010], pelR: [0.10, -0.12, 0], tor: [0.24, 0, 0], head: [0.0, -0.55, 0], tr: { at: [-0.030, 0.480, 0.170, 1], r: [2.35, 0.02, 0], m: 1, gR: 0, gL: 0.135 } }],
  [0.60, 's', HOCKE], [0.98, 's', HOCKE],
  [1.18, 'o', { ...HOCKE, pel: [0.004, -0.205, -0.055], tor: [0.36, 0, 0], head: [0.12, 0, 0] }], [1.34, 's', { ...HOCKE, pel: [0.004, -0.226, -0.045], tor: [0.42, 0, 0] }],
  [1.58, 'o', { ...HOCKE, pel: [0.004, -0.190, -0.062], tor: [0.28, 0, 0.02], head: [0.02, 0, 0] }], [1.90, 's', { ...HOCKE, tor: [0.38, 0.12, 0], head: [0.16, 0.30, 0] }], [2.24, 's', { ...HOCKE, tor: [0.42, 0, 0], head: [0.22, 0, 0] }],
  [2.42, 's', { ...HOCKE, tr: { ...HOCKE.tr, gR: 0, gL: 0.135 } }], [2.74, 's', { pel: [0, -0.085, -0.010], pelR: [0.06, -0.20, 0], tor: [0.12, 0, 0], head: [-0.04, 0.30, 0], tr: { at: [-0.050, 0.560, 0.160, 1], r: [2.0, 0.02, 0], m: 1, gR: 0, gL: 0.135 } }], [3.08, 's', ZA],
], { von: TIEF, bis: ZA, y: [0, LOSE, 9, LOSE], bz: [[0, 0], [1.98, 'h'], [2.22, 'l']], n: 84, nach: (p, t) => { ladeA(p, t); dreheA(p, t, 0.06, 0.60, 2.46, 2.96); } });

// Spannen B: Fuss in den Buegel, tief in die Knie, Haken in die Sehne, mit einem Ruck hoch. Danach meldet sich kurz der Ruecken
const KNIEB = { fL: [0.105, 0.052, -0.020, 0, 0.35], fR: [-0.018, 0.062, 0.136, 0, 0], kL: [0.6, 0.2, 1], kR: [-0.7, 0.3, 0.9], pel: [0.004, -0.175, -0.020], pelR: [0.14, 0, 0], tor: [0.38, 0, 0], head: [0.16, 0, 0], eR: [-1, 0.1, -0.2], eL: [1, 0.1, -0.2], tr: { at: [0, 0.300, 0.166, 1], r: [PI - 0.05, 0, 0], m: 1, gR: SCHAFTR - 0.030, gL: SCHAFTL - 0.035 } };
const HOCH = { ...KNIEB, fL: [0.100, 0.052, -0.030, 0, 0.35], kL: [0.25, 0, 1], kR: [-0.3, 0, 1], pel: [0.004, -0.046, -0.012], pelR: [-0.06, 0, 0], tor: [-0.02, 0, 0], head: [0.14, 0, 0] };
const LOSB = mitTr(ZB, { at: [-0.090, 0.560, 0.180, 1], r: [PI / 2 + 0.20, 0.03, 0] });
const ladeB = (p, t) => {
  const y = K(t, 0, LOSE, 0.62, LOSE, [0.80, 'i'], SPANN - 0.004, 0.88, SPANN, 9, SPANN); p.x1.p = [0, y, 0]; haken(p, K(t, 0.30, 0, 0.52, 1, 0.90, 1, 1.00, 0, 9, 0), K(t, 0.90, 0, 1.0, 1, 1.15, -0.8, 1.3, 0.5, 1.5, 0, 9, 0));
  if (t < 0.96 || t > 1.86) return; const T = hueft(p, TASCHE), H = hueft(p, [0.080, 0.500, -0.125]), W = hueft(p, [0.190, 0.500, -0.040]), L0 = ort(p, [0, p.tr.gL, 0]), E = ort(p, [0.020, 0.06, -0.030]); p.tr.gL = null; p.hL = [...K(t, 0.96, L0, 1.04, W, 1.12, H, 1.30, H, 1.38, W, 1.46, T, 1.52, T, 1.70, E, 1.76, E, 1.86, ort(p, [0, 0.145, 0])), 1];
};
armbrust('lGuertelSz', 2.4, 0.80, guertel, [
  [0.26, 's', { ...KNIEB, pel: [0, -0.090, -0.010], tor: [0.30, -0.05, 0], tr: { at: [-0.020, 0.400, 0.165, 1], r: [2.75, 0.02, 0], m: 1, gR: 0, gL: 0.10 }, fR: [-0.050, 0.130, 0.090, 0.15, -0.1] }],
  [0.46, 's', KNIEB], [0.62, 's', { ...KNIEB, pel: [0.004, -0.182, -0.018], tor: [0.42, 0, 0] }],
  [0.80, 'i', HOCH], [0.90, 'o', { ...HOCH, pel: [0.004, -0.036, -0.022], tor: [-0.14, 0, 0], head: [-0.04, 0, 0] }],
  [1.14, 's', { ...HOCH, pel: [0.004, -0.040, 0.010], pelR: [-0.10, 0, 0], tor: [-0.12, 0.10, 0.06], head: [-0.16, 0.10, 0.10] }], [1.30, 's', { ...HOCH, pel: [0.004, -0.040, 0.012], pelR: [-0.12, 0, 0], tor: [-0.14, 0.12, 0.06], head: [-0.18, 0.14, 0.12] }],
  [1.50, 's', { ...HOCH, pel: [0.004, -0.060, -0.020], tor: [0.20, 0.10, 0], head: [0.16, 0.25, 0] }], [1.70, 's', { ...HOCH, pel: [0.004, -0.110, -0.030], pelR: [0.10, 0, 0], tor: [0.50, 0, 0.06], head: [0.10, 0, 0] }],
  [1.90, 's', { pel: [0, -0.050, 0], tor: [0.20, -0.05, 0], tr: { at: [-0.060, 0.460, 0.170, 1], r: [2.3, 0.02, 0], m: 1, gR: 0, gL: 0.145 }, fR: [-0.080, 0.110, -0.020, 0.2, -0.4] }], [2.12, 'o', ZB],
], { von: LOSB, bis: ZB, bz: [[0, 0], [1.50, 'h'], [1.70, 'l']], n: 64, nach: ladeB });

// ---------- Armbrust: Stehen, Abwehr, Treffer, Meisterstuecke ----------
hut('iSetzSz', 6.0, (p, u) => { // steht breit wie ein Tor, Armbrust senkrecht vor der Brust
  const b = S(u * 2), y = K(u, 0, 0, 0.12, 0, 0.24, 0.50, 0.40, 0.50, 0.56, -0.55, 0.76, -0.55, 0.88, 0, 1, 0); leg(p, { fL: [0.105, 0.052, 0.020, 0, 0.35], fR: [-0.105, 0.052, 0.000, 0, -0.35], pel: [0, -0.020 - 0.002 * b, 0], tor: [-0.03 + 0.012 * b, 0.10 * y, 0], head: [0.04, y, 0], tr: { at: [0.005, 0.520, 0.158], r: [0.05, 0, 0.10], gR: -0.040, gL: 0.085 }, eR: [-1, -0.5, 0], eL: [1, -0.6, 0] }); ladung(p, LOSE, 0);
}, { n: 36 });
hut('iGuertelSz', 4.4, (p, u) => { // Armbrust geschultert, Daumen im Guertel, der Haken schlenkert
  const s = S(u), b = S(u * 2), k = K(u, 0, 0, 0.55, 0, 0.64, 1, 0.78, 1, 0.88, 0, 1, 0); leg(p, { fL: [0.080, 0.052, 0.050, 0, 0.40], fR: [-0.075, 0.052, -0.010, 0, -0.25], pel: [-0.024 + 0.006 * s, -0.014, 0], pelR: [0, 0.10, 0.07], tor: [0.00 + 0.010 * b, -0.12 + 0.10 * k, -0.08], head: [-0.02 - 0.05 * k, K(u, 0, 0.30, 0.20, 0.35, 0.34, -0.30, 0.54, -0.30, 0.66, 0.45, 0.80, 0.45, 1, 0.30), 0.05], hR: [-0.150, 0.590, 0.128], eR: [-0.8, -1, -0.1], tr: { r: [-0.72 + 0.05 * k, 0, 0.16], gR: 0 }, hL: [0.112, 0.498, 0.092], eL: [1, 0.05, -0.35] }); ladung(p, LOSE, 0); haken(p, 0, 1.6 * S(u * 3));
}, { n: 32 });
// Setzschild wehrt mit dem Ruecken ab: herumwirbeln, das Brett faengt den Hieb
armbrust('pSetzSz', 0.60, 0.18, setz, [
  [0.17, 'o', { pel: [0, -0.150, 0.010], pelR: [0.16, -0.10, 0], tor: [0.34, 0, 0], head: [0.10, 0.10, 0], tr: { at: [-0.040, 0.420, 0.160, 1], r: [0.60, 0.20, -0.45], m: 1, gR: 0, gL: 0.140 } }],
  [0.24, 'l', { pel: [0, -0.168, 0.034], pelR: [0.22, -0.10, 0], tor: [0.42, 0, 0], head: [0.16, 0.10, 0], tr: { at: [-0.040, 0.390, 0.175, 1], r: [0.60, 0.20, -0.45], m: 1, gR: 0, gL: 0.140 } }],
  [0.36, 's', { pel: [0, -0.145, 0.010], pelR: [0.16, -0.10, 0], tor: [0.34, 0, 0], head: [0.10, 0.20, 0], tr: { at: [-0.040, 0.420, 0.160, 1], r: [0.60, 0.20, -0.45], m: 1, gR: 0, gL: 0.140 } }],
], { n: 30, nach: (p, t) => { const a = -2.55 * (glatt(t / 0.17) - glatt((t - 0.32) / 0.24)); if (Math.abs(a) > 1e-4) dreh(p, a, a * 0.92, a * 0.92, 0.040 * Math.sin(PI * klemm(t / 0.14)), 0.040 * Math.sin(PI * klemm((t - 0.33) / 0.2))); } });
armbrust('pGuertelSz', 0.50, 0.12, guertel, [ // Kolben hoch und zur Seite geschlagen
  [0.12, 'i', { pel: [0.006, -0.060, 0.020], pelR: [0.02, -0.05, 0], tor: [0.02, 0.10, -0.06], head: [0.04, 0.05, 0], tr: { at: [-0.055, 0.770, 0.205, 1], r: [0.10, 0, -1.10], m: 1, gR: -0.030, gL: 0.150 }, eR: [-1, -0.2, 0.2], eL: [1, -0.4, 0.2] }],
  [0.26, 'o', { pel: [0.010, -0.080, -0.010], pelR: [0.04, 0.10, 0], tor: [0.08, 0.26, -0.04], head: [0.04, -0.20, 0], tr: { at: [0.010, 0.730, 0.200, 1], r: [0.15, 0.30, -1.30], m: 1, gR: -0.030, gL: 0.140 }, eR: [-1, -0.2, 0.2], eL: [1, -0.4, 0.2] }],
], { nach: p => haken(p, 0, 1) });
const stoss = (id, T, G, a, b, o) => armbrust(id, T, 0.06, G, [[0.08, 'o', mehr(G, a, 1.6)], [0.22, 's', mehr(G, b, 1.25)]], { n: 16, ...o });
stoss('fSetzSz', 0.50, setz, { pel: [0, -0.095, -0.050], tor: [-0.04, -0.20, 0.08], head: [0.14, 0.34, 0.08], tr: { at: [-0.070, 0.540, 0.130, 1], r: [0.70, 0.30, -0.30], m: 1, gR: 0, gL: 0.140 } }, { pel: [0, -0.110, -0.030], tor: [0.28, -0.10, 0.02], head: [-0.04, 0.28, 0], tr: { at: [-0.070, 0.470, 0.150, 1], r: [1.05, 0.30, -0.30], m: 1, gR: 0, gL: 0.140 } });
stoss('fGuertelSz', 0.38, guertel, { pel: [-0.014, -0.080, -0.030], pelR: [0, -0.46, 0.06], tor: [-0.16, -0.40, 0.14], head: [0.16, 0.70, 0.12], tr: { at: [-0.150, 0.560, 0.070, 1], r: [0.75, -0.20, 0.10], m: 1, gR: 0, gL: 0.145 }, fR: [-0.115, 0.060, -0.140, 0.2, -0.6] }, { pel: [-0.006, -0.085, -0.020], tor: [0.24, -0.12, 0], head: [-0.10, 0.36, 0], fR: [-0.115, 0.052, -0.130, 0, -0.6] }, { nach: p => haken(p, 0, 1.2) });
// Ruhige Hand: kein Zucken beim Schuss, ein Blick ueber den Schaft, ein Nicken. Dann in aller Ruhe spannen
const kette = (id, T, hit, n, L) => { CLIPS[id] = { id, dur: T, hit: hit / T, loop: false, n, arm: 1, f: (p, u) => { const t = u * T; let k = L[0]; for (const q of L) if (t >= q[0]) k = q; const c = CLIPS[k[1]]; c.f(p, klemm((t - k[0]) / c.dur)); } }; };
armbrust('rSetzSz', 0.95, 0.1, setz, [
  [0.12, 'o', { ...mitTr(ZA, { at: [-0.075, 0.741, 0.109, 1] }) }], [0.36, 's', ZA],
  [0.58, 's', { ...mitTr(ZA, { at: [-0.060, 0.600, 0.140, 1], r: [1.35, 0.02, 0] }), pel: [0, -0.024, 0], tor: [-0.03, -0.02, 0], head: [-0.06, 0.42, 0] }], [0.70, 's', { ...mitTr(ZA, { at: [-0.060, 0.595, 0.140, 1], r: [1.37, 0.02, 0] }), pel: [0, -0.026, 0], tor: [-0.01, -0.02, 0], head: [0.22, 0.42, 0] }],
], { von: ZA, bis: TIEF, y: LOS, bz: [[0, 'l'], [0.06, 'f'], [0.3, 0]] });
kette('mSetzSz', 4.35, 0.1, 104, [[0, 'rSetzSz'], [0.95, 'lSetzSz']]);
// Durchschuss: der Kolben reisst ihn einen Schritt zurueck, Armbrust steil in der Luft, dann sofort in den Buegel
armbrust('rGuertelSz', 0.86, 0.1, guertel, [
  [0.05, 'l', { ...ZB, pel: [0, -0.092, 0.050] }],
  [0.17, 'o', { ...mitTr(ZB, { at: [-0.110, 0.760, 0.060, 1], r: [0.42, 0.02, 0.16] }), pel: [-0.004, -0.020, -0.100], pelR: [-0.10, -0.60, 0.03], tor: [-0.18, -0.40, 0.12], head: [0.10, 0.90, -0.04], fL: [0.085, 0.130, 0.110, -0.35, 0.08], fR: [-0.110, 0.054, -0.215, 0.1, -0.85] }],
  [0.34, 'i', { ...mitTr(ZB, { at: [-0.110, 0.640, 0.120, 1], r: [0.95, 0.02, 0.06] }), pel: [-0.004, -0.110, -0.080], pelR: [0.06, -0.46, 0], tor: [0.16, -0.20, 0.06], head: [-0.10, 0.60, -0.04], fL: [0.090, 0.052, 0.080, 0, 0.08], fR: [-0.110, 0.052, -0.225, 0, -0.85] }],
  [0.56, 's', { ...mitTr(ZB, { at: [-0.100, 0.580, 0.170, 1], r: [1.55, 0.02, 0] }), pel: [0, -0.080, -0.020], tor: [0.20, -0.14, 0.05], fL: [0.090, 0.080, 0.130, 0.1, 0.08], fR: [-0.108, 0.052, -0.200, 0, -0.8] }], [0.70, 's', { ...LOSB, fR: [-0.106, 0.080, -0.175, 0.2, -0.75] }],
], { von: ZB, bis: LOSB, y: LOS, bz: [[0, 'l'], [0.05, 'f'], [0.3, 0]], n: 24, nach: p => haken(p, 0, 1.5) });
kette('mGuertelSz', 3.26, 0.1, 84, [[0, 'rGuertelSz'], [0.86, 'lGuertelSz']]);

// ---------- ohne Schule: Bogenschuetze, Waldschuetze, Wilderer ----------
const offen = (p, u) => { const b = S(u); leg(p, stand(0.085, 0.085, -0.095, -0.075, 0.10, -0.55), { pel: [0.003 * b, -0.024 + 0.003 * b, 0], pelR: [0, -0.46, 0], tor: [0.04 + 0.010 * b, -0.10, 0], head: [-0.02, 0.54, 0], hL: [0.030, 0.545 + 0.003 * b, 0.245, 1], eL: [0.8, -0.8, -0.3], tl: { r: [0.42, 0, 0.40], m: 1 }, eR: [-0.9, -0.3, -0.7] }); sehne(p, 0.015); };
const wald = (p, u) => { const b = S(u); leg(p, stand(0.095, 0.110, -0.105, -0.095, 0.12, -0.65), { pel: [0, -0.078 + 0.003 * b, 0.004], pelR: [0.06, -0.40, 0], tor: [0.24 + 0.010 * b, -0.14, 0], head: [-0.22, 0.54 + 0.10 * C(u), 0], hL: [0.020, 0.500 + 0.003 * b, 0.265, 1], eL: [0.8, -0.8, -0.3], tl: { r: [0.22, 0, 0.86], m: 1 }, eR: [-0.9, -0.3, -0.7], cape: [0.12, 0, 0.06] }); sehne(p, 0.018); };
const wild = (p, u) => { const b = S(u * 2), y = K(u, 0, 0, 0.16, 0, 0.22, 0.60, 0.40, 0.60, 0.47, -0.65, 0.68, -0.65, 0.76, 0, 1, 0); leg(p, stand(0.075, 0.060, -0.085, -0.070, 0.20, -0.45), { pel: [-0.006, -0.052 + 0.003 * b, -0.010], pelR: [0.08, -0.30, 0.02], tor: [0.30 + 0.012 * b, -0.10 + 0.10 * y, 0.04], head: [-0.26, 0.38 + y, -0.04], hL: [0.050, 0.475, 0.225, 1], eL: [1, -0.6, -0.3], tl: { r: [0.62, 0.10, 0.25], m: 1 }, eR: [-1, -0.4, -0.5] }); sehne(p, 0.010); };
hut('gBogenSz', 2.8, offen); hut('gWaldSz', 3.0, wald); hut('gWildSz', 4.0, wild, { n: 32 });
bogen('pBogenSz', 0.52, 0.13, offen, [
  [0.13, 'o', { pel: [0, -0.050, -0.020], pelR: [0, -0.24, 0], tor: [-0.04, 0, 0], head: [0.04, 0.26, 0], hL: [0.020, 0.750, 0.255, 1], tl: { r: [0.10, 0, -0.80], m: 1 }, eL: [1, -0.3, 0.1] }],
  [0.28, 'o', { pel: [0, -0.066, -0.034], pelR: [0, -0.18, 0], tor: [0.06, 0.12, 0], head: [0.06, 0.08, 0], hL: [0.090, 0.700, 0.225, 1], tl: { r: [0.10, 0.20, -1.05], m: 1 }, eL: [1, -0.3, 0.1] }],
], { zug: [0, 0.015, 0.52, 0.015], an: [0, 1, 0.08, 0, 0.32, 0, 0.50, 1], frei: [0, [-0.04, 0.58, 0.18], 0.12, [-0.150, 0.560, 0.140], 0.32, [-0.150, 0.570, 0.140], 0.52, [-0.04, 0.58, 0.18]], pf: [[0, 's'], [0.07, 'h'], [0.49, 's']], weg: [0, [0.35, -0.55, 0.75]] });
bogen('pWaldSz', 0.55, 0.14, wald, [
  [0.14, 'o', { pel: [-0.040, -0.130, -0.030], pelR: [0.10, -0.30, 0.08], tor: [0.36, -0.10, 0.14], head: [-0.26, 0.40, -0.12], hL: [0.090, 0.660, 0.230, 1], tl: { r: [0.0, 0.15, 1.20], m: 1 }, eL: [1, -0.2, 0.1], fR: [-0.140, 0.052, -0.110, 0, -0.65] }],
  [0.30, 's', { pel: [-0.034, -0.122, -0.020], pelR: [0.10, -0.32, 0.06], tor: [0.32, -0.10, 0.10], head: [-0.26, 0.44, -0.06], hL: [0.080, 0.600, 0.235, 1], tl: { r: [0.08, 0.10, 1.10], m: 1 }, eL: [1, -0.2, 0.1], fR: [-0.140, 0.052, -0.110, 0, -0.65] }],
  [0.44, 's', { fR: [-0.120, 0.080, -0.100, 0.2, -0.65] }],
], { zug: [0, 0.018, 0.55, 0.018] });
bogen('pWildSz', 0.52, 0.12, wild, [ // Bogen vors Gesicht, Augen zu, hoffen
  [0.12, 'o', { pel: [0, -0.110, -0.070], pelR: [0.10, -0.10, 0], tor: [0.30, 0.10, -0.04], head: [0.16, -0.10, 0.10], hL: [0.050, 0.690, 0.165, 1], tl: { r: [0.10, 0, 0.75], m: 1 }, eL: [1, -0.4, 0.2], fR: [-0.090, 0.052, -0.130, 0.1, -0.45] }],
  [0.30, 's', { pel: [0, -0.120, -0.076], pelR: [0.10, -0.10, 0], tor: [0.36, 0.10, -0.04], head: [0.20, -0.10, 0.10], hL: [0.050, 0.660, 0.160, 1], tl: { r: [0.10, 0, 0.80], m: 1 }, eL: [1, -0.4, 0.2], fR: [-0.090, 0.052, -0.130, 0.1, -0.45] }],
], { zug: [0, 0.01, 0.52, 0.01], an: [0, 1, 0.08, 0, 0.32, 0, 0.50, 1], frei: [0, [-0.04, 0.56, 0.17], 0.12, [-0.080, 0.790, 0.160], 0.32, [-0.080, 0.780, 0.160], 0.52, [-0.04, 0.56, 0.17]], pf: [[0, 's'], [0.07, 'h'], [0.49, 's']], weg: [0, [0.45, -0.85, 0.35]] });
zuck('fBogenSz', 0.42, offen, { pel: [-0.012, -0.045, -0.040], tor: [-0.16, -0.38, 0.14], head: [0.18, 0.62, 0.14], hL: [0.080, 0.600, 0.220, 1], tl: { r: [0.10, 0.10, 0.10], m: 1 } }, { pel: [-0.004, -0.052, -0.018], tor: [0.16, -0.14, 0.04], head: [0.0, 0.48, 0] }, { zug: [0, 0.015, 0.42, 0.015] });
zuck('fWaldSz', 0.42, wald, { pel: [-0.016, -0.084, -0.040], tor: [-0.02, -0.46, 0.16], head: [0.06, 0.72, 0.14], hL: [0.080, 0.560, 0.230, 1], tl: { r: [-0.05, 0.10, 0.50], m: 1 } }, { pel: [-0.006, -0.104, -0.018], tor: [0.34, -0.18, 0.04], head: [-0.16, 0.50, 0] }, { zug: [0, 0.018, 0.42, 0.018] });
zuck('fWildSz', 0.45, wild, { pel: [-0.020, -0.070, -0.055], tor: [-0.06, -0.44, 0.18], head: [0.14, 0.60, 0.18], hL: [0.110, 0.560, 0.180, 1], tl: { r: [0.20, 0.30, -0.30], m: 1 }, fR: [-0.095, 0.070, -0.120, 0.3, -0.5] }, { pel: [-0.008, -0.092, -0.030], tor: [0.44, -0.12, 0.04], head: [-0.10, 0.40, 0], fR: [-0.090, 0.052, -0.100, 0, -0.5] }, { zug: [0, 0.01, 0.45, 0.01] });
// Gruss: Bogen senkrecht erhoben, die Faust mit dem Pfeil aufs Herz, ein Nicken
bogen('sBogenSz', 1.8, 0.9, offen, [
  [0.42, 's', { fL: [0.065, 0.052, 0.030, 0, 0.25], fR: [-0.065, 0.052, 0.000, 0, -0.25], pel: [0, -0.006, 0], pelR: [0, -0.10, 0], tor: [-0.04, -0.06, 0], head: [-0.08, 0.10, 0], hL: [0.115, 0.830, 0.230, 1], tl: { r: [0.02, 0, 0.02], m: 1 }, eL: [1, -0.8, 0], eR: [-1, -0.7, 0] }],
  [0.90, 's', { fL: [0.065, 0.052, 0.030, 0, 0.25], fR: [-0.065, 0.052, 0.000, 0, -0.25], pel: [0, -0.004, 0], pelR: [0, -0.10, 0], tor: [-0.05, -0.06, 0], head: [-0.08, 0.10, 0], hL: [0.115, 0.845, 0.225, 1], tl: { r: [0, 0, 0.02], m: 1 }, eL: [1, -0.8, 0], eR: [-1, -0.7, 0] }],
  [1.22, 's', { fL: [0.065, 0.052, 0.030, 0, 0.25], fR: [-0.065, 0.052, 0.000, 0, -0.25], pel: [0, -0.008, -0.012], pelR: [0.04, -0.10, 0], tor: [0.20, -0.06, 0], head: [0.22, 0.10, 0], hL: [0.120, 0.640, 0.255, 1], tl: { r: [0.04, 0, 0.02], m: 1 }, eL: [1, -0.8, 0], eR: [-1, -0.7, 0] }],
  [1.55, 's', { fR: [-0.085, 0.075, -0.045, 0.15, -0.45], fL: [0.075, 0.052, 0.055, 0, 0.15] }],
], { zug: [0, 0.015, 0.2, 0, 1.5, 0, 1.8, 0.015], an: [0, 1, 0.10, 1, 0.34, 0, 1.36, 0, 1.66, 1], frei: [0, [0.03, 0.63, 0.155], 1.8, [0.03, 0.63, 0.155]], pf: [[0, 's'], [0.10, 'h'], [1.66, 's']], weg: [0, [0.55, -0.75, 0.40], 0.36, [0.42, -0.95, 0.20], 1.36, [0.42, -0.95, 0.20], 1.7, [0.55, -0.75, 0.40]] });
// Gruss des Waldschuetzen: weit ausgebreitet, ein Fuss zurueck, tiefe Verbeugung
bogen('sWaldSz', 1.9, 0.95, wald, [
  [0.40, 's', { fL: [0.070, 0.052, 0.060, 0, 0.20], fR: [-0.075, 0.052, -0.030, 0, -0.40], pel: [0, -0.008, 0], pelR: [0, -0.10, 0], tor: [-0.06, 0.05, 0], head: [-0.06, 0.05, 0], hL: [0.330, 0.720, 0.110, 1], tl: { r: [0.20, 0.50, -0.55], m: 1 }, eL: [1, -0.6, -0.2], eR: [-1, -0.6, 0] }],
  [0.90, 's', { fL: [0.070, 0.052, 0.085, 0, 0.20], fR: [-0.080, 0.062, -0.150, 0.25, -0.50], pel: [0, -0.070, -0.050], pelR: [0.26, -0.06, 0], tor: [0.58, 0.05, 0], head: [0.16, 0.0, 0], hL: [0.315, 0.470, 0.060, 1], tl: { r: [0.55, 0.60, -0.70], m: 1 }, eL: [1, -0.4, -0.4], eR: [-1, -0.4, 0], cape: [0.05, 0, 0] }],
  [1.18, 's', { fL: [0.070, 0.052, 0.085, 0, 0.20], fR: [-0.080, 0.062, -0.150, 0.25, -0.50], pel: [0, -0.072, -0.052], pelR: [0.26, -0.06, 0], tor: [0.60, 0.05, 0], head: [0.10, 0.0, 0], hL: [0.315, 0.465, 0.060, 1], tl: { r: [0.55, 0.60, -0.70], m: 1 }, eL: [1, -0.4, -0.4], eR: [-1, -0.4, 0], cape: [0.05, 0, 0] }],
  [1.60, 's', { fR: [-0.095, 0.075, -0.120, 0.2, -0.60], fL: [0.085, 0.052, 0.105, 0, 0.14], pel: [0, -0.040, 0], tor: [0.12, -0.08, 0], hL: [0.130, 0.600, 0.250, 1], tl: { r: [0.25, 0.10, 0.30], m: 1 } }],
], { zug: [0, 0.018, 0.2, 0, 1.6, 0, 1.9, 0.018], an: [0, 1, 0.08, 1, 0.34, 0, 1.50, 0, 1.78, 1], frei: [0, [0.03, 0.62, 0.150], 1.9, [0.03, 0.62, 0.150]], pf: [[0, 's'], [0.08, 'h'], [1.77, 's']], weg: [0, [0.55, -0.75, 0.40], 0.36, [0.42, -0.95, 0.25], 1.5, [0.42, -0.95, 0.25], 1.8, [0.55, -0.75, 0.40]] });
// Der Wilderer laesst den Bogen hinter dem Ruecken verschwinden und tippt an den Hut: Welcher Bogen?
bogen('sWildSz', 1.9, 0.9, wild, [
  [0.24, 's', { pel: [0, -0.020, 0], pelR: [0, -0.10, 0], tor: [0.04, 0.05, 0], head: [-0.10, 0.10, 0], hL: [0.270, 0.470, 0.050, 1], tl: { r: [0.55, 0.90, -0.10], m: 1 }, eL: [1, -0.3, -0.5], eR: [-1, -0.2, 0.2] }],
  [0.50, 's', { fL: [0.065, 0.052, 0.030, 0, 0.30], fR: [-0.070, 0.052, -0.020, 0, -0.30], pel: [0, -0.006, 0.006], pelR: [0, 0.05, 0], tor: [-0.05, 0.02, 0.02], head: [-0.08, 0.0, 0.08], hL: [0.085, 0.470, -0.185, 1], tl: { r: [0.15, 2.20, 0.30], m: 1 }, eL: [1, -0.1, -0.9], eR: [-1, -0.1, 0.2] }],
  [0.92, 's', { fL: [0.065, 0.052, 0.030, 0, 0.30], fR: [-0.070, 0.052, -0.020, 0, -0.30], pel: [0.010, -0.008, 0.006], pelR: [0, 0.05, -0.03], tor: [-0.02, 0.02, 0.05], head: [0.12, -0.05, 0.14], hL: [0.085, 0.470, -0.185, 1], tl: { r: [0.15, 2.20, 0.30], m: 1 }, eL: [1, -0.1, -0.9], eR: [-1, -0.1, 0.2] }],
  [1.28, 's', { fL: [0.065, 0.052, 0.030, 0, 0.30], fR: [-0.070, 0.052, -0.020, 0, -0.30], pel: [-0.008, -0.006, 0.006], pelR: [0, 0.05, 0.03], tor: [-0.05, 0.02, -0.02], head: [-0.06, 0.30, 0.04], hL: [0.085, 0.470, -0.185, 1], tl: { r: [0.15, 2.20, 0.30], m: 1 }, eL: [1, -0.1, -0.9], eR: [-1, -0.2, 0.1] }],
  [1.58, 's', { pel: [0, -0.024, 0], pelR: [0, -0.10, 0], tor: [0.08, 0.05, 0], head: [-0.12, 0.20, 0], hL: [0.270, 0.470, 0.050, 1], tl: { r: [0.55, 0.90, -0.10], m: 1 }, eL: [1, -0.3, -0.5], eR: [-1, -0.4, 0] }],
], { zug: [0, 0.01, 0.2, 0, 1.7, 0, 1.9, 0.01], an: [0, 1, 0.06, 1, 0.20, 0, 1.64, 0, 1.86, 1], frei: [0, [-0.05, 0.56, 0.17], 0.26, [-0.180, 0.600, 0.160], 0.56, [-0.138, 0.925, 0.070], 1.02, [-0.138, 0.925, 0.070], 1.36, [-0.190, 0.560, 0.120], 1.62, [-0.10, 0.56, 0.18], 1.9, [-0.05, 0.56, 0.17]] });
// Nahkampf ohne Schule: der Bogenstab als Knueppel, danach der Pfeil als Dolch (Aufprall 0,3 s)
const nahkampf = (k, G, dy = 0, z = 0.015) => {
  bogen('h' + k + 'Sz', 0.95, 0.30, G, [
    [0.17, 's', { pel: [0.010, -0.040 + dy, -0.030], pelR: [0, 0.10, 0], tor: [-0.02, 0.42, -0.06], head: [0, -0.46, 0], hL: [0.235, 0.840 + dy, 0.040, 1], tl: { r: [-0.55, 0.10, -0.55], m: 1 }, eL: [1, -0.2, -0.4] }],
    [0.31, 'i', { pel: [-0.004, -0.070 + dy, 0.050], pelR: [0.10, -0.40, 0], tor: [0.20, -0.30, 0], head: [-0.14, 0.64, 0], hL: [0.000, 0.650 + dy, 0.330, 1], tl: { r: [1.05, 0, 0.45], m: 1 }, eL: [1, -0.6, 0], fL: [0.085, 0.052, 0.160, 0, 0.1] }],
    [0.46, 'o', { pel: [-0.008, -0.076 + dy, 0.045], pelR: [0.10, -0.58, 0], tor: [0.24, -0.44, 0], head: [-0.14, 0.92, 0], hL: [-0.120, 0.540 + dy, 0.270, 1], tl: { r: [1.45, -0.40, 0.65], m: 1 }, eL: [1, -0.6, 0], fL: [0.085, 0.052, 0.160, 0, 0.1] }],
    [0.72, 's', { hL: [0.000, 0.560 + dy, 0.260, 1], fL: [0.085, 0.080, 0.120, 0.15, 0.1] }],
  ], { zug: [0, z, 0.95, z], an: [0, 1, 0.10, 0, 0.62, 0, 0.86, 1], frei: [0, [-0.05, 0.58, 0.17], 0.18, [-0.160, 0.560, 0.120], 0.34, [-0.200, 0.540, -0.020], 0.62, [-0.170, 0.550, 0.100], 0.9, [-0.05, 0.58, 0.17]], pf: [[0, 's'], [0.09, 'h'], [0.85, 's']], weg: [0, [0.5, -0.4, 0.8], 0.20, [0.10, -0.70, 0.70], 0.36, [-0.35, -0.75, 0.35], 0.62, [0.10, -0.60, 0.75], 0.9, [0.5, -0.4, 0.8]] });
  bogen('j' + k + 'Sz', 0.95, 0.30, G, [
    [0.17, 's', { pel: [-0.006, -0.040 + dy, -0.040], pelR: [0, -0.60, 0], tor: [0.0, -0.45, 0.04], head: [0, 0.98, 0], hL: [0.060, 0.600 + dy, 0.260, 1], tl: { r: [0.30, 0, -0.40], m: 1 }, eR: [-1, 0.2, -0.5] }],
    [0.31, 'i', { pel: [0.004, -0.076 + dy, 0.050], pelR: [0.10, 0.10, 0], tor: [0.22, 0.30, 0], head: [-0.14, -0.36, 0], hL: [0.220, 0.520 + dy, 0.060, 1], tl: { r: [0.40, 0.50, -0.70], m: 1 }, eR: [-1, -0.3, 0], fL: [0.085, 0.052, 0.155, 0, 0.1] }],
    [0.44, 'o', { pel: [0.004, -0.074 + dy, 0.044], pelR: [0.10, 0.08, 0], tor: [0.20, 0.26, 0], head: [-0.12, -0.30, 0], hL: [0.220, 0.520 + dy, 0.060, 1], tl: { r: [0.40, 0.50, -0.70], m: 1 }, eR: [-1, -0.3, 0], fL: [0.085, 0.052, 0.155, 0, 0.1] }],
    [0.72, 's', { hL: [0.110, 0.560 + dy, 0.220, 1], fL: [0.085, 0.080, 0.120, 0.15, 0.1] }],
  ], { zug: [0, z, 0.95, z], an: [0, 1, 0.08, 0, 0.60, 0, 0.86, 1], pf: [[0, 's'], [0.05, 'h'], [0.86, 's']], frei: [0, [-0.05, 0.58, 0.17], 0.17, [-0.205, 0.770, -0.040], [0.31, 'i'], [-0.070, 0.660, 0.290], 0.42, [-0.070, 0.650, 0.280], 0.62, [-0.140, 0.590, 0.180], 0.9, [-0.05, 0.58, 0.17]], weg: [0, [0.5, -0.4, 0.8], 0.17, [0.40, -0.30, 0.85], 0.31, [0.02, -0.25, 0.97], 0.62, [0.2, -0.3, 0.9], 0.95, [0.5, -0.4, 0.8]] });
};
nahkampf('Bogen', offen); nahkampf('Wald', wald, -0.030, 0.018); nahkampf('Wild', wild, -0.020, 0.010);

// Only the first camp strike starts with the knife at the belt. The left arm,
// string and recovery follow the same clock as the ordinary archer thrust.
const thrust = CLIPS.jBogenSz, dimensions = mass(joints, HAND);
const contact = pose();
thrust.f(contact, thrust.hit);
zieh(contact, dimensions);
CLIPS.hewDraw = {
  ...thrust, id: 'hewDraw', neu: 1, n: Math.round(thrust.dur * 100) + 1,
  f(p, u) {
    const t = Math.round(u * thrust.dur * 100) / 100;
    thrust.f(p, t < 0.3 ? (0.1 + t * 2 / 3) / thrust.dur : u);
    zieh(p, dimensions);
    if (t >= 0.3) return;
    const hip = add(add(joints[B.PEL], p.pel), app(eul(p.pelR), sub(beltGrip, joints[B.PEL])));
    const lift = K(t, drawTime, 0, 0.246, 1);
    const drive = K(t, 0.235, 0, [0.30, 'l'], 1);
    const hand = add(hip, [-0.007 * lift, 0.176 * lift, 0]);
    p.hR = [...mische(hand, contact.hR, drive), 1];
    p.eR = mische([-1, -0.25, -0.7], p.eR, drive);
    const turn = K(t, 0.234, 0, 0.295, 1);
    p.x2 = t < drawTime ? null
      : { h: 'R', r: mische([PI + 0.22, p.pelR[1], 0], p.x2.r, turn), m: 1 };
  },
};

// ---------- ohne Schule: Armbrustschuetze ----------
const wacht = (p, u) => { const b = S(u); leg(p, stand(0.090, 0.085, -0.100, -0.075, 0.12, -0.55), ANSCHLAG, { pel: [0, -0.036 + 0.003 * b, -0.004], pelR: [0.02, -0.30, 0], tor: [0.08 + 0.010 * b, -0.08, 0], head: [-0.06, 0.36, 0], tr: { at: [-0.085, 0.555 + 0.004 * b, 0.145, 1], r: [1.12, 0.22, -0.20], m: 1, gR: 0, gL: 0.140 } }); ladung(p); };
hut('gArmbrustSz', 2.8, wacht);
armbrust('pArmbrustSz', 0.55, 0.14, wacht, [
  [0.14, 'o', { pel: [0, -0.070, -0.020], pelR: [0.02, -0.12, 0], tor: [-0.02, 0, 0], head: [0.08, 0.12, 0], tr: { at: [-0.060, 0.800, 0.200, 1], r: [0.10, 0, -1.45], m: 1, gR: -0.040, gL: 0.140 }, eR: [-1, -0.2, 0.2], eL: [1, -0.4, 0.2] }],
  [0.30, 'o', { pel: [0, -0.096, -0.034], pelR: [0.02, -0.12, 0], tor: [0.06, 0, 0], head: [0.14, 0.12, 0], tr: { at: [-0.060, 0.750, 0.180, 1], r: [0.10, 0, -1.40], m: 1, gR: -0.040, gL: 0.140 }, eR: [-1, -0.2, 0.2], eL: [1, -0.4, 0.2] }],
]);
stoss('fArmbrustSz', 0.45, wacht, { pel: [-0.008, -0.055, -0.045], tor: [-0.12, -0.28, 0.12], head: [0.18, 0.44, 0.10], tr: { at: [-0.090, 0.600, 0.115, 1], r: [0.80, 0.10, -0.10], m: 1, gR: 0, gL: 0.140 } }, { pel: [-0.004, -0.068, -0.020], tor: [0.20, -0.10, 0.02], head: [-0.02, 0.32, 0] });
armbrust('sArmbrustSz', 1.9, 0.9, wacht, [ // praesentiert die Armbrust, dann die Hand an die Hutkrempe
  [0.36, 's', { fL: [0.065, 0.052, 0.020, 0, 0.30], fR: [-0.065, 0.052, 0.000, 0, -0.30], pel: [0, -0.006, 0], pelR: [0, 0, 0], tor: [-0.04, 0, 0], head: [-0.02, 0, 0], tr: { at: [0.010, 0.580, 0.175, 1], r: [0, 0, 0], m: 1, gR: -0.040, gL: 0.080 }, eR: [-1, -0.6, 0], eL: [1, -0.6, 0] }],
  [0.60, 's', { fL: [0.065, 0.052, 0.020, 0, 0.30], fR: [-0.065, 0.052, 0.000, 0, -0.30], pel: [0, -0.004, 0], pelR: [0, 0, 0], tor: [-0.05, 0, 0], head: [-0.04, 0, 0], tr: { at: [0.030, 0.580, 0.170, 1], r: [0, 0, 0.02], m: 1, gR: -0.040, gL: 0.040 }, eR: [-1, -0.3, 0], eL: [1, -0.6, 0] }],
  [1.24, 's', { fL: [0.065, 0.052, 0.020, 0, 0.30], fR: [-0.065, 0.052, 0.000, 0, -0.30], pel: [0, -0.006, -0.004], pelR: [0, 0, 0], tor: [0.02, 0, 0], head: [0.12, 0, 0], tr: { at: [0.030, 0.575, 0.172, 1], r: [0, 0, 0.02], m: 1, gR: -0.040, gL: 0.040 }, eR: [-1, -0.3, 0], eL: [1, -0.6, 0] }],
  [1.56, 's', { fR: [-0.085, 0.075, -0.045, 0.15, -0.45], fL: [0.080, 0.052, 0.055, 0, 0.18], tr: { at: [-0.040, 0.570, 0.165, 1], r: [0.5, 0.1, -0.1], m: 1, gR: -0.02, gL: 0.12 } }],
], { nach: (p, t) => { const w = K(t, 0.44, 0, 0.74, 1, 1.06, 1, 1.34, 0, 9, 0); if (w > 0) { const T = rumpf(p), g = ort(p, [0, p.tr.gR, 0]); p.tr.gR = null; p.hR = [...K(w, 0, g, 0.5, T.m([-0.225, 0.740, 0.130]), 1, T.m([-0.150, 0.910, 0.095])), 1]; p.eR = [-1, 0.1, 0.1]; } } });
armbrust('hArmbrustSz', 0.95, 0.30, wacht, [ // quer vor die Brust gestossen, beide Haende am Schaft
  [0.17, 's', { pel: [0, -0.066, -0.040], pelR: [-0.02, -0.16, 0], tor: [-0.04, -0.04, 0], head: [0.04, 0.18, 0], tr: { at: [-0.055, 0.610, 0.135, 1], r: [0.20, 0, -1.30], m: 1, gR: -0.050, gL: 0.140 }, eR: [-1, -0.5, -0.3], eL: [1, -0.5, -0.3] }],
  [0.31, 'i', { pel: [0, -0.070, 0.060], pelR: [0.10, -0.10, 0], tor: [0.24, 0, 0], head: [-0.22, 0.10, 0], tr: { at: [-0.055, 0.660, 0.330, 1], r: [0.10, 0, -1.48], m: 1, gR: -0.050, gL: 0.140 }, eR: [-1, -0.3, 0], eL: [1, -0.3, 0], fL: [0.090, 0.052, 0.165, 0, 0.12] }],
  [0.45, 'o', { pel: [0, -0.066, 0.050], pelR: [0.08, -0.12, 0], tor: [0.20, 0, 0], head: [-0.18, 0.12, 0], tr: { at: [-0.055, 0.650, 0.300, 1], r: [0.14, 0, -1.44], m: 1, gR: -0.050, gL: 0.140 }, eR: [-1, -0.3, 0], eL: [1, -0.3, 0], fL: [0.090, 0.052, 0.165, 0, 0.12] }],
  [0.72, 's', { fL: [0.090, 0.080, 0.120, 0.15, 0.12] }],
]);
armbrust('jArmbrustSz', 0.95, 0.30, wacht, [ // quer durchgezogen, der Eisenbogen voran
  [0.17, 's', { pel: [0.006, -0.050, -0.020], pelR: [0, 0.20, 0], tor: [0.02, 0.46, 0], head: [0, -0.60, 0], tr: { at: [0.060, 0.660, 0.160, 1], r: [0.60, 0.95, -0.30], m: 1, gR: -0.030, gL: 0.130 } }],
  [0.31, 'i', { pel: [-0.004, -0.070, 0.040], pelR: [0.08, -0.28, 0], tor: [0.18, -0.16, 0], head: [-0.10, 0.40, 0], tr: { at: [-0.050, 0.620, 0.230, 1], r: [1.52, 0.10, 0], m: 1, gR: -0.030, gL: 0.130 }, fL: [0.090, 0.052, 0.150, 0, 0.12] }],
  [0.46, 'o', { pel: [-0.010, -0.072, 0.034], pelR: [0.08, -0.55, 0], tor: [0.18, -0.42, 0], head: [-0.10, 0.88, 0], tr: { at: [-0.170, 0.560, 0.130, 1], r: [1.62, -0.80, 0], m: 1, gR: -0.030, gL: 0.130 }, fL: [0.090, 0.052, 0.150, 0, 0.12] }],
  [0.72, 's', { fL: [0.090, 0.080, 0.120, 0.15, 0.12] }],
]);

// ---------- Beiwerk: Pfeile in der Bogenhand, zweiter Pfeil auf der Sehne, Guertelhaken ----------
const SCHAFT = wo('#c9a873'), FEDER = [cl('#e9e2d0'), cl('#b8392b'), cl('#e9e2d0')];
const pfeil = (m, f) => { m.rod(0, 0, 0, 0, 0.42, 0, 0.0048, { ...SCHAFT, n: 3, cap: '' }); m.loft([[0.415, 0.010], [0.455, 0]], { ...STEEL, n: 4 }); for (const a of [0, 1]) m.poly([[0.01, 0.020], [0.080, 0.013], [0.080, -0.013], [0.01, -0.020]].map(([y, z]) => a ? [z, y, 0] : [0, y, z]), f); };
PROPS.pfeilbund = m => m.on(B.X3, m => { [-0.13, 0.02, 0.16].forEach((a, i) => { m.push(); m.rotZ(a); m.rotX((i - 1) * 0.07); m.move((i - 1) * 0.010, -0.135 - (i % 2) * 0.012, 0.018); pfeil(m, FEDER[i]); m.pop(); }); });
PROPS.zweitpfeil = m => m.on(B.TR, m => pfeil(m, FEDER[1]));
PROPS.guertelhaken = m => m.on(B.X3, m => { m.box(0, -0.006, 0.002, 0.082, 0.022, 0.012, le('#4a2f1e')); m.box(0, -0.006, 0.009, 0.020, 0.016, 0.006, IRON); for (const s of [-1, 1]) { const x = s * 0.031; m.box(x, -0.062, 0, 0.015, 0.108, 0.007, le('#6b4528')); m.box(x, -0.112, 0.001, 0.019, 0.013, 0.011, STEEL); m.rod(x, -0.112, 0, x, -0.150, 0.002, 0.0062, { ...STEEL, n: 4 }); m.rod(x, -0.150, 0.002, x, -0.156, 0.026, 0.0060, { ...STEEL, n: 4 }); m.rod(x, -0.156, 0.026, x, -0.132, 0.036, 0.0052, { ...STEEL, r1: 0.003, n: 4 }); } });

// ---------- Pavese / großer gotischer Setzschild (vorn im Boden verankert oder auf dem Rücken getragen) ----------
function paveseMesh(m, planted) {
  const s = planted ? 1 : 0.84, H = 0.64 * s, rim = le('#432a18'), back = wo('#6b4d32'), stripe = cl('#f0e7d0');
  const rows = [[0, 0.145 * s], [0.16 * H, 0.156 * s], [0.50 * H, 0.172 * s], [0.84 * H, 0.184 * s], [H, 0.174 * s]];
  const X = [-1, -0.36, 0, 0.36, 1];
  // ausgeprägte gotische Mittelrippe (Grat) nach vorn (+z)
  const at = (x, y, w, d = 0) => { const t = Math.abs(x) / (w || 1), ridge = 0.044 * s * (1 - t * t) + 0.014 * s * Math.max(0, 1 - t * 2.8); return vec(x, y, ridge + d); };
  for (let i = 0; i < rows.length - 1; i++) {
    const [y0, w0] = rows[i], [y1, w1] = rows[i + 1];
    for (let j = 0; j < 4; j++) {
      const a = at(X[j] * w0, y0, w0), b = at(X[j + 1] * w0, y0, w0), c = at(X[j + 1] * w1, y1, w1), d = at(X[j] * w1, y1, w1);
      // markanter heller senkrechter Mittelstreifen im Team-Feld
      const col = (j === 1 || j === 2) && i > 0 && i < 3 ? stripe : TEAM();
      m.quad(a, b, c, d, col);
    }
    // Holzrückseite
    m.quad(at(w1, y1, w1, -0.018 * s), at(w0, y0, w0, -0.018 * s), at(-w0, y0, w0, -0.018 * s), at(-w1, y1, w1, -0.018 * s), back);
    // seitliche Lederkante
    for (const side of [-1, 1]) {
      const p0 = at(side * w0, y0, w0, 0), p1 = at(side * w1, y1, w1, 0), q0 = at(side * w0, y0, w0, -0.018 * s), q1 = at(side * w1, y1, w1, -0.018 * s);
      if (side > 0) m.quad(p0, q0, q1, p1, rim); else m.quad(q0, p0, p1, q1, rim);
    }
  }
  // obere & untere Eisen-/Lederkante + Stahlspitzen & Stützstrebe im Stand
  const [yb, wb] = rows[0], [yt, wt] = rows[rows.length - 1];
  m.rod(-wt, yt, -0.004 * s, wt, yt, -0.004 * s, 0.009 * s, { ...IRON, n: 4 });
  m.rod(-wb, yb + 0.010, -0.004 * s, wb, yb + 0.010, -0.004 * s, 0.009 * s, { ...IRON, n: 4 });
  if (planted) {
    // eiserne Erdspitzen unten
    for (const ex of [-0.10, 0.10]) m.rod(ex, 0.04, 0.008, ex, -0.018, 0.008, 0.007, { ...STEEL, r1: 0.002, n: 4 });
    // rückwärtige Holzstütze (schräg zum Boden)
    m.rod(0, 0.36, -0.018, 0, 0.0, -0.175, 0.011, { ...wo('#5b3f28'), n: 4 });
    m.rod(-0.08, 0.34, -0.016, 0.08, 0.34, -0.016, 0.008, { ...IRON, n: 4 });
  }
}
PROPS.paveseStand = m => m.on(B.X3, m => paveseMesh(m, true));
PROPS.paveseRuecken = m => m.on(B.TOR, m => { m.move(0, 0.255, -0.148); m.rotY(PI); paveseMesh(m, false); }, true);

// Pavesenschützen-Clips: pflanzen den hohen Setzschild über B.X3 fest im Boden vor dem Schützen auf
const paveseClip = (id, src, at = [0, 0, 0.34], r = [0, 0, 0], dur) => {
  const c = CLIPS[src]; if (!c) return;
  CLIPS[id] = { ...c, id, ...(dur ? { dur } : null), f: (p, u) => { c.f(p, u); p.x3 = { at: [at[0], at[1], at[2], 1], r, m: 1 }; } };
};
paveseClip('idlePv', 'idleXb', [0, 0, 0.34]);
paveseClip('guardPv', 'gArmbrustSz', [0, 0, 0.34]);
paveseClip('aimPv', 'xaim', [0, 0, 0.34]);
paveseClip('xshootPv', 'xshoot', [0, 0, 0.34]);
paveseClip('xloadPv', 'xload', [0, 0, 0.34]);
paveseClip('parryPv', 'pArmbrustSz', [0, 0, 0.34]);
paveseClip('flinchPv', 'fArmbrustSz', [0, 0, 0.34]);
// Stil A: Schildmauer — tief geduckt dicht hinter der leicht angewinkelten Pavese
paveseClip('gSchildmauer', 'gSetzSz', [0, 0, 0.30], [-0.08, 0, 0]);
paveseClip('iSchildmauer', 'iSetzSz', [0, 0, 0.30], [-0.08, 0, 0]);
paveseClip('aSchildmauer', 'aSetzSz', [0, 0, 0.30], [-0.08, 0, 0]);
paveseClip('sSchildmauer', 'sSetzSz', [0, 0, 0.30], [-0.08, 0, 0]);
paveseClip('lSchildmauer', 'xload', [0, 0, 0.30], [-0.08, 0, 0], 2.5);
paveseClip('mSchildmauer', 'mSetzSz', [0, 0, 0.30], [-0.08, 0, 0]);
// Stil B: Wechselspanner — aufrechter, schnelleres Spannen hinter seitlich versetztem Schild
paveseClip('gWechselspanner', 'gGuertelSz', [0.04, 0, 0.36], [0, 0, 0]);
paveseClip('iWechselspanner', 'iGuertelSz', [0.04, 0, 0.36], [0, 0, 0]);
paveseClip('aWechselspanner', 'aGuertelSz', [0.04, 0, 0.36], [0, 0, 0]);
paveseClip('sWechselspanner', 'sGuertelSz', [0.04, 0, 0.36], [0, 0, 0]);
paveseClip('lWechselspanner', 'xload', [0.04, 0, 0.36], [0, 0, 0], 1.9);
paveseClip('mWechselspanner', 'mGuertelSz', [0.04, 0, 0.36], [0, 0, 0]);

export const FECHT = {
  archer: { guard: 'gBogenSz', parry: 'pBogenSz', flinch: 'fBogenSz', salute: 'sBogenSz', slash: 'hBogenSz', hew: 'hBogenSz', hew2: 'jBogenSz' },
  ranger: { guard: 'gWaldSz', parry: 'pWaldSz', flinch: 'fWaldSz', salute: 'sWaldSz', slash: 'hWaldSz', hew: 'hWaldSz', hew2: 'jWaldSz' },
  poacher: { guard: 'gWildSz', parry: 'pWildSz', flinch: 'fWildSz', salute: 'sWildSz', slash: 'hWildSz', hew: 'hWildSz', hew2: 'jWildSz' },
  xbowman: { guard: 'gArmbrustSz', parry: 'pArmbrustSz', flinch: 'fArmbrustSz', salute: 'sArmbrustSz', slash: 'hArmbrustSz', hew: 'hArmbrustSz', hew2: 'jArmbrustSz' },
  pavisier: { guard: 'guardPv', parry: 'parryPv', flinch: 'flinchPv', salute: 'sArmbrustSz', slash: 'hArmbrustSz', hew: 'hArmbrustSz', hew2: 'jArmbrustSz' },
};
export const STILE = {
  archer: [
    { guard: 'gSchnellSz', idle: 'iSchnellSz', walk: 'wSchnellSz', run: 'rSchnellSz', aim: 'aSchnellSz', shoot: 'sSchnellSz', parry: 'pSchnellSz', flinch: 'fSchnellSz', feat: 'mSchnellSz', props: { alle: ['pfeilbund'], feat: ['pfeilbund', 'zweitpfeil'] } },
    { guard: 'gWeitSz', idle: 'iWeitSz', aim: 'aWeitSz', shoot: 'sWeitSz', parry: 'pWeitSz', flinch: 'fWeitSz', feat: 'mWeitSz' },
  ],
  ranger: [
    { guard: 'gPirschSz', idle: 'iPirschSz', aim: 'aPirschSz', shoot: 'sPirschSz', parry: 'pPirschSz', flinch: 'fPirschSz', feat: 'mPirschSz' },
    { guard: 'gLaufSz', idle: 'iLaufSz', aim: 'aLaufSz', shoot: 'sLaufSz', parry: 'pLaufSz', flinch: 'fLaufSz', feat: 'mLaufSz', props: { feat: ['zweitpfeil'] } },
  ],
  xbowman: [
    { guard: 'gSetzSz', idle: 'iSetzSz', aim: 'aSetzSz', shoot: 'sSetzSz', xshoot: 'sSetzSz', xload: 'lSetzSz', parry: 'pSetzSz', flinch: 'fSetzSz', feat: 'mSetzSz' },
    { guard: 'gGuertelSz', idle: 'iGuertelSz', aim: 'aGuertelSz', shoot: 'sGuertelSz', xshoot: 'sGuertelSz', xload: 'lGuertelSz', parry: 'pGuertelSz', flinch: 'fGuertelSz', feat: 'mGuertelSz', props: { alle: ['guertelhaken'] } },
  ],
  pavisier: [
    { guard: 'gSchildmauer', idle: 'iSchildmauer', aim: 'aSchildmauer', shoot: 'sSchildmauer', xshoot: 'sSchildmauer', xload: 'lSchildmauer', parry: 'parryPv', flinch: 'flinchPv', feat: 'mSchildmauer' },
    { guard: 'gWechselspanner', idle: 'iWechselspanner', aim: 'aWechselspanner', shoot: 'sWechselspanner', xshoot: 'sWechselspanner', xload: 'lWechselspanner', parry: 'parryPv', flinch: 'flinchPv', feat: 'mWechselspanner' },
  ],
};
