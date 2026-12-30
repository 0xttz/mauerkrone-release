// Die Bauleute auf der Baustelle: Wer in der Rechnung am Bau steht (u.siteJob), arbeitet im Bild dort, wo gerade das nächste Teil sitzt. Er hebt die Grube aus, richtet Pfosten auf, mauert, verputzt, steigt aufs Gerüst,
// lehnt eine Leiter an die Traufe und deckt von dort das Dach. Reine Darstellung: Die Rechnung lässt ihn an seinem Platz neben dem Bau stehen und weiß davon nichts, an Dauer und Spielstand ändert sich nichts.
// Meister: Zu zweit teilen sie sich die Arbeit. Wer zuerst abgeladen hat, bleibt im Bild auf der Baustelle und baut, der andere trägt für beide. Die Rechnung schickt weiterhin beide, die Fuhren des Meisters wandern ungesehen in den Bau (C.still).
//   trupp(view, b, r)          eine Baustelle: Werkliste (construction-geruest.js), Leiter, Zeitpunkte der nächsten Schläge
//   bauleute(view, u, m, T)    je Mensch und Bild nach laufe(): führt m.x, m.y, m.z, m.yaw und m.bau.pose. m.bau fehlt, solange er dort zu sehen ist, wo ihn die Rechnung hat
//   leitern(view, zeit)        zeichnet die angelegten Leitern
// Wege: am Boden über ein Raster, in dem steht, was bis zu diesem Baustand schon im Weg ist, sonst über Leiter und Laufbrett. Muss er fort (nächste Fuhre, fertig), steigt er ab und holt auf seiner eigenen Spur auf, statt zu springen.
// Nachlauf: Ist die Rechnung fertig, das Bild aber noch nicht (nachzug in buildings.js), arbeiten im Bild dieselben zwei Leute weiter, bis das letzte Teil sitzt. Das sind keine zusätzlichen Menschen: Die Rechnung hat sie längst entlassen, hier sieht man sie nur später gehen (haelt).
// Braucht die Rechnung sie woanders, geht der Geselle sofort, der Meister nach dem letzten Handgriff. Er holt seine Spur danach ein.
// Orte in Programmen sind Modellorte des Baus (Ursprung Bauplatzmitte, y ab b.y), erst ganz am Ende werden daraus Weltorte.
import { Matrix4 } from '../../lib/three.webgpu.js';
import { ANIM } from '../data/kinds.js';
import { TPS } from '../data/balance.js';
import { constructionTicks } from '../sim/construction.js';
import { EXTRA } from './figures.js';
import { CLIPS } from './figures/clips.js';
import { HOLM, HUB, MAUER, NEIGUNG, SPROSSE, STEIL, WAND } from './figures/arbeit-bau.js';
import { ART, TEIL } from './construction-geruest.js';
import { VOR as VORARBEIT, anteil, tempo } from './construction-bild.js';
import { Mesher, LAY, lin } from './kit.js';

const { abs, atan2, ceil, cos, floor, hypot, max, min, PI, round, sin, sqrt, tan } = Math;
const steigen = L => (L.n === STEIL ? HURTIG : STEIGEN); // am hohen Gerüst sind es viele Sprossen, da geht es flotter
const klemm = (v, a = 0, b = 1) => min(b, max(a, v)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); }, winkel = a => atan2(sin(a), cos(a));
const GEHEN = 1.95, BRETT = 1.3, STEIGEN = 1.08, HURTIG = 1.4, KOERPER = 0.17, NACHLAUF = 2.3, EILEND = 3; // Tempo in Kacheln je Sekunde, halbe Körperbreite
export const VORLAUF = 0.4; // so lange vor dem Schlag löst sich das Teil, damit es im Schlag sitzt
// Bewegung → Dauer eines Durchgangs in Sekunden und Augenblicke, in denen etwas sitzt
const HAMMER = CLIPS.hammer.dur; // der Schlag sitzt, wo ihn die Bewegung hat, auch wenn sie einmal neu gebaut wird
export const TAT = {
  dig: [1.7, [0.22, 1.05], ANIM.dig, 2.0], saw: [1.7, [0.4, 1.25], ANIM.saw, 1.7], hammer: [HAMMER, [HAMMER * CLIPS.hammer.hit], ANIM.hammer, HAMMER], warte: [1.1, [], ANIM.idle, 1.1], sweep: [1.5, [], ANIM.sweep, 1.5],
  nagel: [1.4, [0.41, 0.87]], nagelH: [1.4, [0.41, 0.87]], putz: [1.7, [0.68, 1.15]], richten: [1.0, [0.62]], setzen0: [2.1, [1.2, 1.47, 1.74]], setzen1: [2.1, [1.2, 1.47, 1.74]], setzen2: [2.1, [1.2, 1.47, 1.74]], leiter0: [1.6, [0.42, 0.86]], leiter1: [1.6, [0.42, 0.86]], leiter2: [1.6, [0.42, 0.86]], leiter3: [1.6, [0.42, 0.86]],
};
// Ein Träger hat nur einen Augenblick, dann muss er zurück zum Lager: So lange dauert sein Handgriff
const KURZ = { dig: 1.15, hammer: 0.85, nagel: 1.1, nagelH: 1.1, putz: 0.95, richten: 0.9, setzen0: 1.45, setzen1: 1.45, setzen2: 1.45 };
export const nummer = k => TAT[k]?.[2] ?? EXTRA[k];
// Was er tut, für die Anzeige beim Anklicken
const WORT = { warte: 'wartet auf Material', dig: 'hebt den Grund aus', saw: 'sägt Balken zu', hammer: 'richtet das Werkstück zu', sweep: 'räumt auf', nagel: 'schlägt Hölzer fest', nagelH: 'schlägt Hölzer fest', putz: 'verputzt die Wand', richten: 'richtet einen Pfosten auf', setzen: 'setzt Stein auf Stein', leiter: 'arbeitet von der Leiter', dach: 'deckt das Dach' };

// ---------- Baustelle ----------
export function trupp(view, b, r) {
  const L = view.trupps ||= new Map(); let C = L.get(b.id); if (C) return C.werk ? C : (C.werk = view.rohbauten.get(r.bauKey)?.werk) ? C : null;
  L.set(b.id, C = { b, r, werk: view.rohbauten.get(r.bauKey)?.werk, schlaege: [], meister: null, still: new Set(), werker: new Set(), baenke: [], leiter: null, alt: [], gesehen: -9, abgeladen: -9, kacheln: null, version: -1, w: b.rot % 2 ? b.d : b.w, d: b.rot % 2 ? b.w : b.d }); return C.werk ? C : null;
}
const welt = (C, x, z) => [C.b.cx + x * C.r.c + z * C.r.s, C.b.cz - x * C.r.s + z * C.r.c], modell = (C, x, z) => { x -= C.b.cx; z -= C.b.cz; return [x * C.r.c - z * C.r.s, x * C.r.s + z * C.r.c]; };
const boden = (view, C, x, z) => view.world.hAt(...welt(C, x, z)) - C.b.y;
const stand = C => C.r.stand?.p ?? 1;
// So hoch steht der Turm beim Baustand p. 0 bei allem, was kein hohes Gerüst hat
const krone = (view, C, p) => { C.gipfelhoehe ??= max(0, ...C.werk.decks.map(q => q.y)); if (C.gipfelhoehe <= 2.4) return 0; const H = C.werk.krone; return H ? min(C.gipfelhoehe + 0.8, H[min(32, floor(p * 32))]) : 0; };
// Kommt am Bau noch Material an, oder wächst er von hier an bis zum Schluss?
const beliefert = b => { const s = b.site; return !s?.required || b.prog > 0 || s.delivered.wood >= s.required.wood && s.delivered.stone >= s.required.stone; };
// Was gerade unterwegs ist und in wie vielen Sekunden die nächste und die letzte dieser Fuhren am Bau ankommt
export function fuhren(w, b) {
  let unterwegs = 0, naechste = 99, letzte = 0; for (const id of b.site?.workers || []) { const u = w.unit(id), j = u?.siteJob; if (!j?.amount) continue; unterwegs += j.amount; const t = (j.phase === 'fetch' ? hypot(j.x - u.x, j.z - u.z) + hypot(j.x - j.tx, j.z - j.tz) + 0.6 : hypot(j.tx - u.x, j.tz - u.z)) / GEHEN + 0.4; naechste = min(naechste, t); letzte = max(letzte, t); }
  return { unterwegs, naechste, letzte };
}
// Wie weit ist die Vorarbeit, wenn niemand zusieht? In den letzten Sekunden vor der ersten Fuhre entsteht sie, auch nach dem Laden
export function vorarbeit(w, b) { const { unterwegs, naechste } = fuhren(w, b); return unterwegs ? klemm(1 - (naechste - 0.4) / 5) : 0; }
// zu(t): Baustand in t Sekunden, rest: Sekunden bis zur Übergabe, luecke: Sekunden, in denen vor der nächsten Fuhre nichts wächst
function takt(view, C) {
  const b = C.b, w = view.world, soll0 = C.r.stand?.soll, D = constructionTicks(b) / TPS, a = anteil(b), p = stand(C), eben = soll0 ? tempo(b, soll0) : 0.95 / D, ende = (von, t) => min(1, von + eben * max(0, t)); if (beliefert(b)) { const v = soll0 ? max(eben, b.prog > 0 ? C.r.stand.v : 0) : (1 - p) / max(0.3, (0.95 - b.prog) * D); return { v, zu: t => min(1, p + v * t), rest: soll0 ? (1 - p) / v : (1 - b.prog) * D, luecke: 0 }; } // das Bild läuft der Rechnung nach, also zählt sein Tempo
  const s = b.site, soll = s.required.wood + s.required.stone, da = s.delivered.wood + s.delivered.stone, grenze = VORARBEIT + (a - VORARBEIT) * da / soll, v = C.r.stand?.v || (da ? 0.08 : 0.02); const { unterwegs, naechste, letzte } = fuhren(w, b);
  const alles = da + unterwegs >= soll - 0.01, fertig = (grenze - p) / max(0.02, v); return { v, zu: C.meister && !alles ? t => min(grenze, p + v * (min(t, 1.2) + max(0, t - 4.2))) /* solange der Meister unterwegs ist, ruht der Bau */ : t => alles && t > letzte ? ende(min(grenze, p + v * letzte), t - letzte) : min(grenze, p + v * t), rest: alles ? letzte + (1 - min(grenze, p + v * letzte)) / eben : 99, luecke: da && naechste > fertig + 0.6 ? naechste : 0, alles };
}

// ---------- Boden: Raster und Wege ----------
const deckAn = (k, p) => p > k.von - 0.03 && p < k.bis + 0.015;
function kachelFrei(view, C, wx, wz) {
  const w = view.world, i = w.idx(wx, wz); if (C.version !== w.nav.ver) { C.version = w.nav.ver; C.kacheln = new Map(); } let f = C.kacheln.get(i);
  if (f === undefined) { f = w.inside(wx, wz) && !w.nav.solid[i] && !w.wk[i] && !w.moat[i] && (!w.occ[i] || w.occ[i] === C.b.id) && abs(w.hAt(wx, wz) - C.b.y) < 0.7; C.kacheln.set(i, f); } return f;
}
// bald: Baustand in ein paar Sekunden. Wo bis dahin ein Laufbrett liegt, fängt niemand mehr eine Arbeit an
function gelaende(view, C, p, bald = p) {
  const R = C.werk.raster, { x0, z0, n, k, zelle } = R, F = new Uint8Array(n * k), hw = C.w / 2 - 0.05, hd = C.d / 2 - 0.05, D = C.werk.decks.filter(q => q.k === 0 && (deckAn(q, p) || deckAn(q, bald)));
  for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * zelle, z = z0 + (j + 0.5) * zelle; let f = R.t[j * n + i] > max(p + 0.05, min(bald, p + 0.4)); /* auch wo gleich Zaun und Hausrat hinkommen, stellt sich niemand mehr hin */ if (f && (abs(x) > hw || abs(z) > hd)) f = kachelFrei(view, C, ...welt(C, x, z));
    if (f) for (const q of D) { const a = q.gx ? z - q.z : x - q.x, t = q.gx ? (x - q.x) * q.gx : (z - q.z) * q.gz; if (a > q.d0 - 0.12 && a < q.d1 + 0.12 && t > q.innen - 0.1 && t < q.aussen + 0.1) { f = false; break; } } F[j * n + i] = f ? 1 : 0;
  }
  for (const [bx, bz, c, s] of C.baenke || []) for (let a = -0.42; a <= 0.43; a += 0.12) for (const t of [-0.09, 0.05]) { const [x, z] = modell(C, bx + a * c + t * s, bz - a * s + t * c), i = floor((x - x0) / zelle), j = floor((z - z0) / zelle); if (i >= 0 && j >= 0 && i < n && j < k) F[j * n + i] = 0; } // Böcke mit dem Material
  // Körperbreite: Zellen dicht an einem Hindernis fallen weg
  const G = new Uint8Array(F.length); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { if (!F[j * n + i]) continue; let f = 1; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + c; if (u >= 0 && v >= 0 && u < n && v < k && !F[v * n + u]) f = 0; } G[j * n + i] = f; }
  return { x0, z0, n, k, zelle, frei: G, roh: F };
}
// Steht hier im Umkreis r ein Bock mit Material?
const amBock = (C, x, z, r) => { const [wx, wz] = welt(C, x, z); return (C.baenke || []).some(([bx, bz, c, s]) => hypot(max(0, abs((wx - bx) * c - (wz - bz) * s) - 0.36), max(0, abs((wx - bx) * s + (wz - bz) * c) - 0.16)) < r); };
// Passt hier eine Leiter hin, samt dem, der sie hinaufsteigt? Kein Bock am Fuß, keine Gerüststange in Schulterbreite. k = Laufbrett, zu dem sie führt, q = Stelle daran
const stange = (C, k) => (k.platte ? C.werk.decks.find(d => d.seite === k.seite && !d.platte) || k : k);
function leiterPasst(C, A, k, q) {
  for (const t of [-0.34, -0.2, 0, 0.1]) if (amBock(C, A.x + A.dx * t, A.z + A.dz * t, 0.18)) return false; if (!k) return true;
  const g = stange(C, k); for (let i = 0; i <= g.felder; i++) if (abs(q - (g.d0 + (g.d1 - g.d0) * i / max(1, g.felder))) < 0.21) return false; return true;
}
const zelle = (G, x, z) => { const i = floor((x - G.x0) / G.zelle), j = floor((z - G.z0) / G.zelle); return i < 0 || j < 0 || i >= G.n || j >= G.k ? -1 : j * G.n + i; };
const UM = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
// Entfernung von (x, z) zu jeder Zelle. Wer selbst in einer engen Zelle steht, kommt heraus
const WEIT = 48; // Zellen, weiter läuft hier niemand
function fluten(G, x, z) {
  const N = G.n * G.k, D = new Float32Array(N).fill(1e9), V = new Int32Array(N).fill(-1), s = zelle(G, x, z), E = []; if (s < 0) return null; D[s] = 0; E[0] = [s]; let offen = 1;
  for (let e = 0; offen > 0 && e < WEIT * 2; e++) { const L = E[e]; if (!L) continue; for (let q = 0; q < L.length; q++) {
    offen--; const i = L[q], Di = D[i]; if (floor(Di * 2) !== e) continue; const cx = i % G.n, cz = (i - cx) / G.n, eng = !G.frei[i] && Di < (G.roh[s] ? 3.5 : 14); for (let r = 0; r < 8; r++) {
      const [a, c, l] = UM[r], u = cx + a, v = cz + c; if (u < 0 || v < 0 || u >= G.n || v >= G.k) continue; const o = v * G.n + u, d = Di + l; if (d >= D[o] - 1e-4 || !G.frei[o] && !(eng && (G.roh[o] || !G.roh[i])) || r > 3 && !(G.roh[cz * G.n + u] && G.roh[v * G.n + cx])) continue; D[o] = d; V[o] = i; (E[floor(d * 2)] ||= []).push(o); offen++;
    } } }
  return { G, D, V };
}
const entfernt = (Q, x, z) => { const i = Q ? zelle(Q.G, x, z) : -1; return i < 0 ? 1e9 : Q.D[i] * Q.G.zelle; };
function sicht(G, a, b) { const l = hypot(b[0] - a[0], b[1] - a[1]), n = ceil(l / 0.1); for (let i = 1; i < n; i++) { const o = zelle(G, a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (o < 0 || !G.frei[o]) return false; } return true; }
function weg(Q, von, x, z) {
  let i = zelle(Q.G, x, z); if (i < 0 || Q.D[i] > 1e8) return null; const G = Q.G, L = [[x, z]]; i = Q.V[i]; while (i >= 0 && Q.V[i] >= 0) { L.push([G.x0 + (i % G.n + 0.5) * G.zelle, G.z0 + (floor(i / G.n) + 0.5) * G.zelle]); i = Q.V[i]; } L.push(von); L.reverse();
  const P = [L[0]]; for (let a = 0; a < L.length - 1;) { let b = L.length - 1; while (b > a + 1 && !sicht(G, L[a], L[b])) b--; P.push(L[b]); a = b; } return P;
}

// ---------- Leiter ----------
// fuss: Fußpunkt, (dx, dz) Blick beim Steigen, y0 Boden, oben Höhe des Anlegepunkts. dach: { wahl, l } Leiter, die vom Anlegepunkt an auf dem Dach weiterläuft. n = STEIL: steht fest am hohen Gerüst, von jeder Etage aus zu erreichen
function leiterAn(view, C, tx, tz, oben, dx, dz, n = 0) {
  const t = tan(NEIGUNG[n]); let y0 = 0; for (let i = 0; i < 2; i++) y0 = boden(view, C, tx - dx * t * (oben - y0), tz - dz * t * (oben - y0));
  return { x: tx - dx * t * (oben - y0), z: tz - dz * t * (oben - y0), dx, dz, y0, oben, n, l: (oben - y0) / cos(NEIGUNG[n]), dach: null };
}
// Körper auf der Leiter, wenn er s weit gestiegen ist (arbeit-bau.js kippt seine Haltung um denselben Winkel)
function aufLeiter(L, s) {
  const wo = (x, z, y, a, l) => ({ x: x + L.dx * (sin(a) * l - HOLM * cos(a)), z: z + L.dz * (sin(a) * l - HOLM * cos(a)), y: y + cos(a) * l + HOLM * sin(a) }), a = NEIGUNG[L.n], q = wo(L.x, L.z, L.y0, a, min(s, L.l)); if (!L.dach || s <= L.l) return { ...q, n: L.n };
  const A = NEIGUNG[L.dach.wahl], o = wo(L.x + L.dx * sin(a) * L.l, L.z + L.dz * sin(a) * L.l, L.oben, A, s - L.l), k = weich((s - L.l) / 0.3); return { x: q.x + (o.x - q.x) * k + (1 - k) * L.dx * sin(a) * (s - L.l), z: q.z + (o.z - q.z) * k + (1 - k) * L.dz * sin(a) * (s - L.l), y: q.y + (o.y - q.y) * k + (1 - k) * cos(a) * (s - L.l), n: k > 0.5 ? L.dach.wahl : 0 };
}
const HOLZ = { c: lin('#8a6840'), lay: LAY.TIMBER };
function leiterNetz(name) {
  const n = +name.split('-')[1], m = new Mesher(), H = n * SPROSSE; m.groundAO = false; for (const s of [-1, 1]) m.beam(s * 0.115, -0.06, 0, s * 0.105, H + 0.10, 0, 0.034, HOLZ); for (let i = 1; i <= n; i++) m.beam(-0.118, i * SPROSSE, 0, 0.118, i * SPROSSE, 0, 0.026, HOLZ); return m;
}
const _m = new Matrix4(), _q = new Matrix4(), HELL = [1, 1, 1];
// roll: seitlich gekippt, die Leiter richtet sich neben der Wand auf und schwingt nie durch den, der davorsteht
function stelle(view, C, L, x, y, z, l, a, roll = 0) {
  const n = max(2, ceil(l / SPROSSE)), [wx, wz] = welt(C, x, z), gier = atan2(L.dx, L.dz) + C.r.yaw; _m.makeRotationY(gier).multiply(_q.makeRotationX(a)); if (roll) _m.multiply(_q.makeRotationZ(roll)); const e = _m.elements; e[12] = wx; e[13] = C.b.y + y; e[14] = wz; view.siteProp('bauleiter-' + n, leiterNetz).putM(e, HELL, 1, 0, 0.4);
}
const benutzt = (S, L) => S.auf?.L === L || S.E[0]?.k === 'leiter' && S.E[0].L === L;
// Aufrichten und Umlegen dauern je eine halbe Sekunde
export function leitern(view, zeit) {
  if (view.trupps) for (const [id, C] of view.trupps) sicher('Leitern', () => leiternVon(view, zeit, id, C), () => view.trupps.delete(id));
}
function leiternVon(view, zeit, id, C) {
  for (const S of C.werker) if (zeit - S.T > 2 || zeit < S.T) { C.werker.delete(S); if (view.gehalten?.get(S.id) === S) view.gehalten.delete(S.id); } const lebt = view.world.bld(id) === C.b && !C.b.gone && (C.b.prog < 1 || !!C.r.nach), da = lebt || !!C.leiter && [...C.werker].some(S => benutzt(S, C.leiter)); if (!da && C.leiter) { C.alt.push([C.leiter, zeit]); C.leiter = null; }
  for (const [L, ab] of [...(C.leiter ? [[C.leiter, null]] : []), ...C.alt]) {
    const auf = weich((zeit - L.seit) / 0.5) * (ab === null ? 1 : 1 - weich((zeit - ab) / 0.5)); if (auf <= 0.001) continue; const a = NEIGUNG[L.n]; L.lz = L.lz === undefined || zeit < L.gemalt ? L.l : min(L.l, L.lz + 3 * (zeit - L.gemalt)); L.gemalt = zeit; stelle(view, C, L, L.x, L.y0, L.z, L.lz + 0.25, a, (1 - auf) * 1.42 * (L.roll || 1));
    if (L.dach && auf > 0.6) { const A = NEIGUNG[L.dach.wahl], x = L.x + L.dx * sin(NEIGUNG[0]) * L.l, z = L.z + L.dz * sin(NEIGUNG[0]) * L.l; stelle(view, C, L, x, L.oben, z, L.dach.l * klemm((auf - 0.6) / 0.4), A); }
  }
  C.alt = C.alt.filter(q => zeit - q[1] < 0.5 && zeit >= q[1]); if (!da && !C.alt.length && !C.werker.size) view.trupps.delete(id);
}

// ---------- Arbeit suchen ----------
const T0 = 0, TD = 1, CX = 2, CY = 3, CZ = 4, X0 = 5, X1 = 6, Y0 = 7, Y1 = 8, Z0 = 9, Z1 = 10, AR = 11, NX = 12, NZ = 14, FL = 15;
// Welcher Handgriff passt zu diesem Teil, wenn die Füße auf Höhe y stehen? hoch = Oberkante der wachsenden Wand
function handgriff(P, o, y, hoch) {
  const art = P[o + AR], m = P[o + CY] - y, unten = P[o + Y0] - y, oben = P[o + Y1] - y;
  if (art === ART.GRUND) return y < 0.3 ? 'dig' : null;
  if (art === ART.STEIN) { const h = P[o + TD] > 0.006 ? hoch - y : unten; if (h > 0.10 && h < 0.85) { let k = 0; for (let i = 1; i < MAUER.length; i++) if (abs(MAUER[i] - h) < abs(MAUER[k] - h)) k = i; return 'setzen' + k; } return h <= 0.10 && y < 0.3 && P[o + Y0] < 0.2 ? 'setzen0' : P[o + TD] <= 0.006 && h < 1.1 && h > 0 ? 'nagelH' : null; }
  if (art === ART.PUTZ) return P[o + TD] > 0.006 ? (hoch - y > 0.30 && unten < 0.8 && hoch - y < 1.35 ? 'putz' : null) : m > 0.35 && m < 0.95 ? 'putz' : null;
  if (art === ART.PFOSTEN && unten < 0.25 && oben > 0.6) return 'richten';
  if (art === ART.REST) return null; const k = P[o + TD] > 0.006 ? klemm(hoch - y - 0.1, 0.4, 1) : oben > 0.75 && unten < 0.65 ? 0.7 : m; return k > 0.45 && k < 0.88 ? 'nagel' : k >= 0.88 && k < 1.22 ? 'nagelH' : k > 0.05 && k <= 0.45 && y < 0.3 ? 'hammer' : null;
}
const VOR = 0.42; // so weit vor dem Leiterfuß endet der Weg über den Platz, den letzten Tritt macht er an die Sprossen
export const ABSTAND = { dig: 0.34, hammer: 0.27, sweep: 0.4, setzen0: WAND.setzen, setzen1: WAND.setzen, setzen2: WAND.setzen, ...WAND };
// zeit: Sekunden, die er höchstens fort sein darf. Rückgabe: Programm oder null
// weit: Er hätte sonst nichts zu tun. Dann geht er auch quer über den Platz und ist lieber ein paar Sekunden zu früh da
function suche(view, C, S, u, zeit, weit = false) {
  const P = C.werk.teile, p = stand(C), { v, zu, rest, luecke } = takt(view, C), G = gelaende(view, C, p, zu(2.5)), am = S.auf ? [S.auf.fx, S.auf.fz] : [S.x, S.z], Q = fluten(G, ...am); if (!Q) return null;
  const auge = modell(C, view.auge.x, view.auge.z), al = hypot(...auge) || 1, frist = min(zeit, rest), andere = [...C.werker].filter(q => q !== S && q.T > S.T - 5), leiterFrei = !S.fuhre && !andere.some(q => q.auf || q.willHoch), L = [], ab = S.auf ? (S.auf.y || 0) / steigen(S.auf.L) + 0.5 : 0;
  const bereit = ab => { for (let t = 0; t < 5; t += 0.25) if (zu(t) >= ab) return t; return 99; }; // Sekunden, bis steht, woran die Leiter lehnt
  const gipfel = C.gipfelhoehe ??= max(0, ...C.werk.decks.map(q => q.y)), dann = hin => krone(view, C, min(1, max(zu(min(6, hin)), p + 0.03 * min(6, hin)))); // so hoch steht der Turm, wenn er ankommt: Kleinkram weit darunter lockt den Meister nicht hinab
  // warten: so viel früher als das Teil ist er oben
  const rein = (k, hin, x, z, f, warten = 0) => { if (hin + warten < luecke - 1.2 || S.auf?.L?.n === STEIL && dann(hin) - (k.y || 0) > 2.1) return; /* zu weit unten: lieber gleich hinauf (bank) */ hin += 0.6 * warten; const e = { ...k, hin }; for (const q of andere) if (q.ziel && hypot(q.ziel[0] - x, q.ziel[1] - z) < 0.55 && abs(q.ziel[2] - (k.y || 0)) < 0.8) return; const sicht = klemm((x * auge[0] + z * auge[1]) / (al * max(1, C.w / 2)), -1, 1); /* was der Spieler sieht, zählt mehr als die Rückseite */ e.wert = hin * 1.3 - (k.deck && hoechste(C, k.deck).y > 2.4 && S.auf?.deck?.gx !== k.deck.gx ? 3 : 0.8) * sicht /* am hohen Gerüst bleibt er lange auf seiner Seite */ - min(0.5, sqrt(f) * 0.25) + (k.deck ? 0.7 * (gipfel - hoechste(C, k.deck).y) : 0) + 7 * max(0, dann(hin) - (k.y || 0) - 1.1) - (k.hoch ? (S.auf ? 1.5 : sicht < -0.2 ? 1.8 : 3.6) : 0) + (u.id * 7.3 + round(x * 9) * 1.7) % 1 * 0.15; e.ziel = [x, z, k.y || 0]; L.push(e); };
  const bis = zu(min(weit ? 9 : 6, frist)) + 0.06, F = new Map(), fuesse = k => { // Leiterplätze vor einem Laufbrett, alle 0,4
    let L = F.get(k); if (L) return L; F.set(k, L = []); const gipfel = hoechste(C, k); if (gipfel.y > 2.4) { for (const A of steilleitern(view, C, gipfel)) { const d = entfernt(Q, A.x - A.dx * VOR, A.z - A.dz * VOR); if (d < 7) L.push([A.q, A, d]); } return L; } for (let q = k.s0 + 0.2; q <= k.s1 - 0.15; q += 0.2) { const A = leiterAn(view, C, k.x + (k.gx ? k.gx * (k.aussen + 0.05) : q), k.z + (k.gx ? q : k.gz * (k.aussen + 0.05)), k.y, -k.gx, -k.gz); if (!leiterPasst(C, A, k, q)) continue; const d = entfernt(Q, A.x - A.dx * VOR, A.z - A.dz * VOR); A.ab = k.von + 0.01; if (d < 7) L.push([q, A, d]); } return L; };
  for (let o = 0; o < P.length; o += TEIL) {
    const t = P[o + T0], d = P[o + TD], art = P[o + AR]; if (t > bis || t + d < p || art === ART.REST) continue; const breit = [P[o + X1] - P[o + X0], P[o + Z1] - P[o + Z0]], gross = max(...breit) > 1.1;
    const offen = hin => { const q = zu(hin); return t < max(q + 0.045, zu(hin + 1.1)) && t + d > q - 0.004; }, frueh = (hin, bis = weit ? 5 : art === ART.DACH || art === ART.SPARREN ? 3 : 2) => { for (let w = 0; w <= bis; w++) if (offen(hin + w)) return w; return -1; }, hoehe = q => P[o + Y0] + (P[o + Y1] - P[o + Y0]) * klemm((q - t) / max(d, 1e-4));
    // vom Boden aus: vor jede Seite des Teils
    if (P[o + Y0] < 1.1) for (const [gx, gz] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const lang = gx ? breit[1] : breit[0], n = gross && lang > 1.1 ? min(7, ceil(lang / 0.7)) : 1; for (let i = 0; i < n; i++) {
        const s = n > 1 ? (i + 0.5) / n : 0.5, fx = gx ? (gx > 0 ? P[o + X1] : P[o + X0]) : P[o + X0] + breit[0] * s, fz = gz ? (gz > 0 ? P[o + Z1] : P[o + Z0]) : P[o + Z0] + breit[1] * s; let e = entfernt(Q, fx + gx * 0.34, fz + gz * 0.34); if (e > (weit ? 9 : 3.6)) continue; const hin = ab + e / GEHEN, w = weit ? frueh(hin) : offen(hin) ? 0 : -1; if (w < 0 || hin + 0.7 > frist || S.fuhre && hin * 1.6 + 0.85 > frist) continue;
        const y = boden(view, C, fx + gx * 0.34, fz + gz * 0.34), k = handgriff(P, o, y, hoehe(zu(hin + w + 0.6))); if (!k || S.fuhre && hin * 1.6 + KURZ[k] + 0.2 > frist) continue; const D = ABSTAND[k], x = fx + gx * D, z = fz + gz * D; if (entfernt(Q, x, z) > 1e8 && entfernt(Q, fx + gx * 0.42, fz + gz * 0.42) > 1e8) continue; const nah = entfernt(Q, x, z) < 1e8; if (amBock(C, nah ? x : fx + gx * 0.42, nah ? z : fz + gz * 0.42, 0.12)) continue; rein({ typ: 'boden', was: k, x: nah ? x : fx + gx * 0.42, z: nah ? z : fz + gz * 0.42, y: 0, yaw: atan2(-gx, -gz), art }, hin, x, z, P[o + FL], w);
      }
    }
    if (P[o + Y1] < 1.0 || !leiterFrei) continue; let gedeckt = false;
    // vom Laufbrett aus
    for (let i = 0; i < C.werk.decks.length; i++) {
      const k = C.werk.decks[i], gx = k.gx, gz = k.gz, laengs = gx ? P[o + CZ] - k.z : P[o + CX] - k.x, fl = gx ? (gx > 0 ? P[o + X1] - k.x : k.x - P[o + X0]) : gz > 0 ? P[o + Z1] - k.z : k.z - P[o + Z0], fi = fl - (gx ? breit[0] : breit[1]), brust = k.platte && fi > (k.innen + k.aussen) / 2 - 0.05; if (k.platte ? P[o + Y1] < k.y + 0.05 || (brust ? fi > k.aussen + 0.5 : fl < k.innen - 0.6 || fl > k.aussen + 0.1) : fl < k.innen - 0.4 || fl > k.aussen + 0.2) continue; /* brust: Auf der Wehrplatte steht er innen und mauert die Brüstung vor sich */ const halb = (gx ? breit[1] : breit[0]) / 2, sitzt = S.auf?.deck === k, neben = !sitzt && S.auf?.deck && S.auf.L.n === STEIL && S.auf.deck.gx === gx && S.auf.deck.gz === gz && hoechste(C, k) === hoechste(C, S.auf.deck); if (laengs - halb > k.s1 - 0.15 || laengs + halb < k.s0 + 0.15) continue; gedeckt = true;
      const wo = sitzt ? S.auf.s : (auge[0] * (gx ? 0 : 1) + auge[1] * (gx ? 1 : 0)) > 0 ? 0.6 : -0.6, s = klemm(gross ? klemm(wo, laengs - halb + 0.2, laengs + halb - 0.2) : laengs, k.s0 + 0.2, k.s1 - 0.2); let hin, fuss = null;
      if (sitzt) hin = abs(s - S.auf.s) / BRETT; else if (neben) { fuss = S.auf.L; hin = (abs(fuss.q - S.auf.s) + abs(fuss.q - s)) / BRETT + abs(k.y - S.auf.deck.y) / HURTIG + 0.5; } else { let best = 1e9; for (const [q, A, weit] of fuesse(k)) { const d = weit + 1.2 * abs(q - s); if (d < best) { best = d; fuss = A; } } if (best > 7) continue; hin = max(ab + best / GEHEN + 0.2, bereit(k.von + 0.01) + 0.3) + k.y / steigen(fuss) + 0.3; }
      const w = frueh(hin), da = hin + w, c = w < 0 ? null : handgriff(P, o, k.y + 0.02, hoehe(zu(da + 0.6))) || (k.platte && !brust && P[o + Y0] - k.y > 0.5 && P[o + Y0] - k.y < 5 ? 'richten' : null) /* zu hoch für ihn: er reicht es hinauf */; if (!c || c === 'dig' || zu(max(hin + 1.3, da + 0.6)) > k.bis || zu(hin) < k.von + 0.02 || da + 1.4 + k.y / steigen(fuss || S.auf.L) > rest + 3.4) continue; const D = klemm(brust ? fi - (ABSTAND[c] ?? 0.3) : fl + (ABSTAND[c] ?? 0.3), k.innen + 0.08, k.aussen - 0.05), x = gx ? k.x + gx * D : k.x + s, z = gx ? k.z + s : k.z + gz * D; rein({ typ: 'deck', neben, was: c, deck: k, s, D, fuss, x, z, y: k.y + 0.025, yaw: brust ? atan2(gx, gz) : atan2(-gx, -gz), hoch: 1, art }, hin, x, z, P[o + FL], w);
    }
    if (gedeckt && p < 0.45 || S.auf && !S.auf.L || art === ART.STEIN || art === ART.HAUSRAT || art === ART.ZAUN) continue;
    // von der Leiter aus: an die Traufe oder an die Wand gelehnt
    let nx = P[o + NX], nz = P[o + NZ]; const l = hypot(nx, nz); if (l < 0.35) continue; nx /= l; nz /= l; if (max(abs(nx), abs(nz)) < 0.97) continue; nx = round(nx); nz = round(nz);
    const flach = art === ART.DACH || art === ART.SPARREN, lang = nx ? breit[1] : breit[0], reihe = min(P[o + CY], P[o + Y0] + 0.4), spalten = flach && lang > 1.4 ? min(6, floor(lang / 0.8)) : 1; // große Dachfelder: mehrere Plätze entlang der Traufe
    for (let sp0 = 0; sp0 < spalten; sp0++) {
    const quer = (nx ? P[o + Z0] : P[o + X0]) + lang * (sp0 + 0.5) / spalten, tr = traufe(C, P, nx, nz, quer, flach ? reihe : 1e9); let wand = flach ? tr : { y: reihe + 0.35, a: (nx ? (nx > 0 ? P[o + X1] : -P[o + X0]) : nz > 0 ? P[o + Z1] : -P[o + Z0]) + 0.05 }; if (!wand || !flach && tr && tr.a > wand.a + 0.12 && tr.y < reihe + 0.5) continue; if (wand.y < 0.9 || C.werk.decks.some(k => !k.platte && k.gx === nx && k.gz === nz && deckAn(k, p) && quer - (nx ? k.z : k.x) > k.d0 - 0.4 && quer - (nx ? k.z : k.x) < k.d1 + 0.4 && nx * k.x + nz * k.z + k.aussen + 0.07 > wand.a + tan(NEIGUNG[0]) * (wand.y - k.y - 0.36))) continue; // da ginge die Leiter durchs Gerüst
    const sp = quer + 0.21 * (nx ? -nx : nz); if (flach && schornstein(C, P, nx, nz, sp, wand.a, wand.y)) continue; const tx = nx ? nx * wand.a : sp, tz = nx ? sp : nz * wand.a, A = leiterAn(view, C, tx, tz, wand.y, -nx, -nz), e = entfernt(Q, A.x - A.dx * VOR, A.z - A.dz * VOR); if (!S.auf && !leiterPasst(C, A)) continue; if (S.auf ? !(S.auf.L && !S.auf.deck && hypot(S.auf.L.x - A.x, S.auf.L.z - A.z) < 0.25) : e > 9) continue;
    let s = (reihe - 0.86 - A.y0) / cos(NEIGUNG[0]), was = 'leiter0'; if (flach && s > A.l - 0.55) { const steil = atan2(l, P[o + 13]); let w = 1; for (let i = 2; i < STEIL; i++) if (abs(PI / 2 - steil - NEIGUNG[i]) < abs(PI / 2 - steil - NEIGUNG[w])) w = i; if (abs(PI / 2 - steil - NEIGUNG[w]) > 0.16) continue; const auf = (reihe - wand.y) / sin(steil) - 0.60; if (auf < 0.05) s = A.l - 0.55; else { if (auf > 1.5) continue; s = A.l + max(0.32, auf); was = 'leiter' + w; A.dach = { wahl: w, l: min(auf + 1.15, (tr.first - wand.y) / sin(steil) - 0.05) }; } } if (s < 0.3 || s > A.l + 1.5 || !A.dach && s > A.l - 0.4) continue;
    A.ab = halt(C, P, nx, nz, quer, wand.a, wand.y) ?? P[o + T0] - 0.03; s = round(s / SPROSSE) * SPROSSE; const hin = S.auf ? abs(s - S.auf.s) / STEIGEN : max(e / GEHEN + 0.3, bereit(A.ab) + 0.3) + 0.2 + s / STEIGEN; const f = frueh(hin); if (f < 0 || hin + f + 1.0 > frist || hin + f + 1.0 + s / STEIGEN > rest + 2.6) continue; const w = aufLeiter(A, s); rein({ typ: 'leiter', was, L: A, s, x: w.x, z: w.z, y: w.y, yaw: atan2(A.dx, A.dz), hoch: 1, art }, hin, w.x, w.z, P[o + FL], f);
    }
  }
  const bleibt = S.auf?.deck && !beliefert(C.b) && !(S.leerlauf > 1.5); L.sort((a, b) => a.wert - b.wert); const hoch = S.auf?.deck && hoechste(C, S.auf.deck).y > 2.4 && p > 0.45, dach = S.auf && dachOffen(C, S, v), hier = k => k.typ === 'leiter' ? !S.auf.deck : k.typ === 'deck' && (k.deck === S.auf.deck || k.neben); for (const k of L.filter(k => (!dach || hier(k)) && (!bleibt && !hoch || k.hin < (k.neben ? 7 : 3.5))).slice(0, 5)) /* oben wartet er lieber auf die nächste Etage, als ums Haus zu laufen */ { const E = programm(view, C, S, u, k, Q); if (E) return E; }
  if (dach && TAT[S.was] && S.was !== 'warte') return { E: [{ k: 'tat', was: S.was, yaw: S.yaw, x: S.x, z: S.z, y: S.y, n: 1, art: S.art, auf: S.auf }], ziel: S.ziel, hoch: 1 }; return null;
}
// Wächst über ihm oder neben ihm in den nächsten Sekunden noch das Dach? Dann bleibt er oben und deckt weiter, statt mittendrin hinunterzusteigen
function dachOffen(C, S, v) {
  const P = C.werk.teile, p = stand(C), bis = p + 3.5 * v; for (let o = 0; o < P.length; o += TEIL) { const t = P[o + T0], art = P[o + AR]; if (t > p && t < bis && (art === ART.DACH || art === ART.SPARREN || art === ART.GIEBEL) && P[o + FL] > 0.04 && S.x > P[o + X0] - 2.6 && S.x < P[o + X1] + 2.6 && S.z > P[o + Z0] - 2.6 && S.z < P[o + Z1] + 2.6 && P[o + Y0] < S.y + 3 && P[o + Y1] > S.y) return true; } return false;
}
// Oberstes Laufbrett derselben Gerüstseite
const hoechste = (C, k) => { const T = C.gipfel ||= new Map(); let e = T.get(k); if (!e) { e = k; for (const q of C.werk.decks) if (q.seite === k.seite && q.y > e.y) e = q; T.set(k, e); } return e; };
// An hohen Gerüsten stehen die Leitern fest an der Außenkante und reichen durch alle Etagen. l wächst mit der Etage, die jemand erreichen will
function steilleitern(view, C, k) {
  const T = C.steil ||= new Map(); let L = T.get(k); if (!L) { T.set(k, L = []); const P = C.werk.teile, a = (k.leiter ?? k.aussen) + 0.05, zinne = q => { for (let o = 0; k.platte && o < P.length; o += TEIL) { if (P[o + Y1] < k.y + 0.5 || P[o + Y0] > k.y + 0.9) continue; const r = k.gx ? (k.gx > 0 ? P[o + X1] - k.x : k.x - P[o + X0]) : k.gz > 0 ? P[o + Z1] - k.z : k.z - P[o + Z0], u = k.gx ? P[o + Z0] - k.z : P[o + X0] - k.x, v = k.gx ? P[o + Z1] - k.z : P[o + X1] - k.x; if (r > k.aussen && u < q + 0.17 && v > q - 0.17 && v - u < 1.2) return true; } return false; }, alle = [], unten = max(...C.werk.decks.filter(d => d.seite === k.seite).map(d => d.s0)), oben = min(...C.werk.decks.filter(d => d.seite === k.seite).map(d => d.s1));
    for (let q = unten + 0.25; q <= oben - 0.2; q += 0.1) { const A = leiterAn(view, C, k.x + (k.gx ? k.gx * a : q), k.z + (k.gx ? q : k.gz * a), k.y, -k.gx, -k.gz, STEIL); A.q = q; A.l = 0; alle.push(A); } const gut = alle.filter(A => leiterPasst(C, A, k, A.q)), luecke = gut.filter(A => !zinne(A.q)); for (const A of luecke.length ? luecke : gut.length ? gut : alle) if (!L.length || abs(A.q - L.at(-1).q) > 0.35) L.push(A); } return L;
}
const aufHoehe = (L, y) => (y - L.y0) / cos(NEIGUNG[L.n]); // so weit ist er dann gestiegen
// Wächst in dieser Spalte ein Schornstein oder Türmchen aus dem Dach? Dort legt niemand die Leiter hin
function schornstein(C, P, nx, nz, quer, a, y) {
  const k = 's' + nx + ',' + nz + ':' + round(quer * 10) + ':' + round(y * 10), T = C.traufen ||= new Map(); if (T.has(k)) return T.get(k); let da = false; for (let o = 0; o < P.length && !da; o += TEIL) {
    const art = P[o + AR], bx = P[o + X1] - P[o + X0], bz = P[o + Z1] - P[o + Z0]; if (art !== ART.STEIN && art !== ART.PUTZ && art !== ART.BRETT || max(bx, bz) > 1.5 || P[o + Y1] < y + 0.5) continue; const r = nx ? P[o + CX] * nx : P[o + CZ] * nz; da = abs((nx ? P[o + CZ] : P[o + CX]) - quer) < (nx ? bz : bx) / 2 + 0.3 && r < a + 0.2 && r > a - 1.15;
  } T.set(k, da); return da;
}
// Ab welchem Baustand hält hier eine Leiter? Sobald die Wand darunter drei Viertel der Höhe hat oder ein Sparren liegt
function halt(C, P, nx, nz, quer, a, y) {
  const k = 'h' + nx + ',' + nz + ':' + round(quer * 10) + ':' + round(a * 10) + ':' + round(y * 10), T = C.traufen ||= new Map(); if (T.has(k)) return T.get(k); let ab = null; for (let o = 0; o < P.length; o += TEIL) {
    const art = P[o + AR]; if (art === ART.REST || art === ART.GRUND || art === ART.HAUSRAT || art === ART.ZAUN || art === ART.DACH || P[o + Y1] < 0.75 * y) continue; const q0 = nx ? P[o + Z0] : P[o + X0], q1 = nx ? P[o + Z1] : P[o + X1], r = nx ? (nx > 0 ? P[o + X1] : -P[o + X0]) : nz > 0 ? P[o + Z1] : -P[o + Z0]; if (quer < q0 - 0.35 || quer > q1 + 0.35 || r < a - 0.75 || r > a + 0.15) continue;
    const t = P[o + T0] + P[o + TD] * klemm((0.75 * y - P[o + Y0]) / max(0.05, P[o + Y1] - P[o + Y0])); if (ab === null || t < ab) ab = t;
  } T.set(k, ab); return ab;
}
// Traufe einer Dachseite an dieser Stelle: tiefste Ziegelreihe unter y, a = Abstand der Kante von der Mitte, first = Höhe des Firsts
function traufe(C, P, nx, nz, quer, y) {
  const k = nx * 2 + nz + ':' + round(quer * 20) + ':' + round(min(y, 99) * 20), T = C.traufen ||= new Map(); if (!T.has(k)) T.set(k, sucheTraufe(P, nx, nz, quer, y)); const e = T.get(k); return e && { ...e };
}
function sucheTraufe(P, nx, nz, quer, y) {
  let e = null; for (let o = 0; o < P.length; o += TEIL) { if (P[o + AR] !== ART.DACH || P[o + NX] * nx + P[o + NZ] * nz < 0.45 * hypot(P[o + NX], P[o + NZ], P[o + 13])) continue; const a = nx ? P[o + Z0] : P[o + X0], b = nx ? P[o + Z1] : P[o + X1]; if (quer < a - 0.05 || quer > b + 0.05 || P[o + CY] > y + 0.05) continue; const r = nx ? (nx > 0 ? P[o + X1] : -P[o + X0]) : nz > 0 ? P[o + Z1] : -P[o + Z0]; if (!e || P[o + Y0] < e.y) e = { y: P[o + Y0], a: r, first: e?.first || 0 }; }
  if (!e) return null; for (let o = 0; o < P.length; o += TEIL) if (P[o + AR] === ART.DACH && P[o + NX] * nx + P[o + NZ] * nz > 0.3) { const a = nx ? P[o + Z0] : P[o + X0], b = nx ? P[o + Z1] : P[o + X1]; if (quer >= a - 0.05 && quer <= b + 0.05) e.first = max(e.first, P[o + Y1]); } e.a += 0.03; return e;
}

// ---------- Programm: Abschnitte, die nacheinander ablaufen ----------
const kopf = (L, s = L.l) => { const l = sin(NEIGUNG[L.n]) * s - HOLM * cos(NEIGUNG[L.n]) + 0.12; return [L.x + L.dx * l, L.z + L.dz * l]; }; // wo er steht, wenn er oben vom Leiterkopf tritt
// Über die Brüstung der Wehrplatte: Er steigt darüber, sobald sie steht. Rückgabe für einen Abschnitt „brett“
function brustwehr(C, k, L) {
  if (!k?.platte) return null; const P = C.werk.teile, p = stand(C), q = k.gx ? L.z - k.z : L.x - k.x; let h = 0; for (let o = 0; o < P.length; o += TEIL) { if (P[o + T0] > p + 0.01 || P[o + Y0] > k.y + 0.3 || P[o + Y1] < k.y + 0.12 || P[o + Y1] > k.y + 0.95) continue; const r = k.gx ? (k.gx > 0 ? P[o + X1] - k.x : k.x - P[o + X0]) : k.gz > 0 ? P[o + Z1] - k.z : k.z - P[o + Z0], u = k.gx ? P[o + Z0] - k.z : P[o + X0] - k.x, v = k.gx ? P[o + Z1] - k.z : P[o + X1] - k.x; if (r > k.aussen && u < q + 0.1 && v > q - 0.1) h = max(h, P[o + Y1] - k.y); } return h > 0.05 ? { k, h: min(h, 0.6) } : null;
}
const strecke = P => { let l = 0; for (let i = 1; i < P.length; i++) l += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return l; };
const steg = (k, L) => { const m = (k.innen + k.aussen) / 2; return k.gx ? [k.x + k.gx * m, L.z] : [L.x, k.z + k.gz * m]; }; // Mitte des Laufbretts vor der Leiter
function absteigen(S) {
  const A = S.auf, E = []; if (!A) return E; if (A.deck) { const L = A.L, s = A.sl ?? L.l, m = steg(A.deck, L), o = kopf(L, s), schon = abs(A.deck.gx ? S.z - o[1] : S.x - o[0]) < 0.06; /* steht schon vor der Leiter: nicht erst zurück zur Mitte */ E.push({ k: 'brett', P: schon ? [[S.x, S.z], o] : [[S.x, S.z], m, o], y: A.y ?? S.y, ueber: brustwehr(S.C, A.deck, L) }); E.push({ k: 'leiter', L, von: s, bis: 0, ein: 1 }); } else E.push({ k: 'leiter', L: A.L, von: A.s, bis: 0 }); return E;
}
function programm(view, C, S, u, k, Q) {
  const E = [], tat = { k: 'tat', was: k.was, yaw: k.yaw, x: k.x, z: k.z, y: k.typ === 'boden' ? undefined : k.y, n: 1, art: k.art, kurz: S.fuhre ? KURZ[k.was] : 0 };
  if (k.typ === 'boden') { E.push(...absteigen(S)); const P = weg(Q, S.auf ? [S.auf.fx, S.auf.fz] : [S.x, S.z], k.x, k.z); if (!P) return null; E.push({ k: 'geh', P }, tat); }
  else if (k.typ === 'deck' && S.auf?.deck === k.deck) E.push({ k: 'brett', P: [[S.x, S.z], [k.x, k.z]], y: k.y }, { ...tat, auf: { ...S.auf, s: k.s } });
  else if (k.typ === 'deck' && S.auf?.deck && k.fuss === S.auf.L) { // am hohen Gerüst eine Etage weiter, ohne ganz abzusteigen
    const L = k.fuss, s0 = S.auf.sl, s1 = aufHoehe(L, k.y); L.l = max(L.l, s1); E.push({ k: 'brett', P: [[S.x, S.z], steg(S.auf.deck, L), kopf(L, s0)], y: S.auf.y ?? S.y, ueber: brustwehr(C, S.auf.deck, L) }, { k: 'leiter', L, von: s0, bis: s1, ein: 1, aus: 1 }, { k: 'brett', P: [kopf(L, s1), steg(k.deck, L), [k.x, k.z]], y: k.y, ueber: brustwehr(C, k.deck, L) }, { ...tat, auf: { ...S.auf, deck: k.deck, s: k.s, y: k.y, sl: s1 } });
  } else {
    const L = k.typ === 'deck' ? k.fuss : k.L; if (L.n === STEIL) { L.ab = k.deck.von + 0.01; L.l = max(C.leiter === L ? L.l : 0, aufHoehe(L, k.y)); } if (k.typ === 'leiter' && S.auf) { L.seit = S.auf.L.seit; Object.assign(S.auf.L, { dach: L.dach, l: L.l, oben: L.oben }); const q = aufLeiter(S.auf.L, k.s); E.push({ k: 'leiter', L: S.auf.L, von: S.auf.s, bis: k.s }, { ...tat, x: q.x, z: q.z, y: q.y, auf: { ...S.auf, s: k.s, y: q.y } }); return { E, ziel: k.ziel }; }
    E.push(...absteigen(S)); const fx = L.x - L.dx * 0.2, fz = L.z - L.dz * 0.2, P = weg(Q, S.auf ? [S.auf.fx, S.auf.fz] : [S.x, S.z], L.x - L.dx * VOR, L.z - L.dz * VOR); if (!P) return null; P.push([fx, fz]); const last = C.b.site && !S.auf && stand(C) < 0.8 && L.n !== STEIL ? (k.art === ART.STEIN ? 'stone' : 'wood') : null;
    E.push({ k: 'geh', P, last, leiter: L }); if (k.typ === 'deck') { const s = L.n === STEIL ? aufHoehe(L, k.y) : L.l; E.push({ k: 'leiter', L, von: 0, bis: s, last, aus: 1 }, { k: 'brett', P: [kopf(L, s), steg(k.deck, L), [k.x, k.z]], y: k.y, last, ueber: brustwehr(C, k.deck, L) }, { ...tat, auf: { deck: k.deck, L, s: k.s, y: k.y, sl: s, fx, fz } }); }
    else E.push({ k: 'leiter', L, von: 0, bis: k.s, last }, { ...tat, auf: { L, s: k.s, y: k.y, fx, fz } });
  }
  return { E, ziel: k.ziel, hoch: k.hoch };
}
// Ein reservierter Abladeplatz kann leer, überbaut oder schon abgeräumt sein.
function werkbank(C, S) {
  const [x, z] = S.bock;
  return C.baenke.find(q => q[4]?.x === x && q[4].z === z)?.[4];
}
// Nichts zu tun, bis Material kommt: am Bock vor dem Stapel sägen oder Stein zurichten
function bank(view, S, u, C) {
  if (S.auf?.deck && S.auf.L.n !== STEIL && S.leerlauf > 3 && stand(C) < 0.82) return { E: absteigen(S), ziel: null }; // hier oben gibt es nichts mehr: hinunter, vielleicht wartet das Dach
  if (S.auf?.deck && S.auf.L.n === STEIL) { // die Mauer ist ihm davongewachsen: Er steigt schon einmal nach, bis dorthin, wo sie gerade steht
    const p = stand(C), jetzt = krone(view, C, p); let k = S.auf.deck; for (const q of C.werk.decks) if (q.seite === k.seite && q.y > k.y && q.von + 0.02 < p && q.bis > p && q.y < jetzt + 0.1) k = q;
    if (k !== S.auf.deck) { const s = klemm(S.auf.L.q, k.s0 + 0.2, k.s1 - 0.2), D = klemm(0.3, k.innen + 0.08, k.aussen - 0.05); return programm(view, C, S, u, { typ: 'deck', neben: 1, was: 'warte', deck: k, s, D, fuss: S.auf.L, x: k.gx ? k.x + k.gx * D : k.x + s, z: k.gx ? k.z + s : k.z + k.gz * D, y: k.y + 0.025, yaw: atan2(-k.gx, -k.gz), hoch: 1, art: ART.REST, ziel: null }, null); }
  }
  if (S.auf?.deck && !(beliefert(C.b) && stand(C) > 0.82)) return { E: [{ k: 'tat', was: 'warte', yaw: S.yaw, x: S.x, z: S.z, y: S.y, n: 1, art: ART.REST, auf: S.auf }], ziel: null, hoch: 1 }; // oben bleibt er oben und wartet auf den nächsten Stein
  const von = S.auf ? [S.auf.fx, S.auf.fz] : [S.x, S.z], bock = modell(C, ...S.bock), E = [...absteigen(S)];
  const d = hypot(bock[0] - von[0], bock[1] - von[1]), fertig = beliefert(C.b);
  const bank = werkbank(C, S);
  if (bank?.material && !(fertig && (stand(C) > 0.82 || d > 2.5))) {
    const Q = d > 0.05 && fluten(gelaende(view, C, stand(C)), ...von), P = Q && weg(Q, von, ...bock);
    if (d <= 0.05 || P) {
      if (P) E.push({ k: 'geh', P });
      E.push({ k: 'tat', was: bank.material === 'wood' ? 'saw' : 'hammer', material: bank.material,
        yaw: winkel(bank.yaw - C.r.yaw), x: bock[0], z: bock[1], n: 1, art: ART.REST });
      return { E, ziel: null };
    }
  }
  E.push({ k: 'tat', was: fertig ? 'sweep' : 'warte', yaw: S.yaw, x: von[0], z: von[1], n: 1, art: ART.REST });
  return { E, ziel: null };
}

// ---------- Ablauf je Bild ----------
const seite = (S, yaw, dt, v = 9) => { const d = winkel(yaw - S.yaw); S.yaw = winkel(S.yaw + (abs(d) < v * dt ? d : v * dt * (d > 0 ? 1 : -1))); return abs(d) < 0.35; };
// Leiter aufstellen, sobald Laufbrett oder Wand dafür da sind. true = sie steht oder kommt gerade hoch
function anlegen(C, L, zeit) { if (C.leiter === L) return true; if (stand(C) < L.ab) return false; if (C.leiter) C.alt.push([C.leiter, zeit]);
  const frei = r => { let n = 0; for (let t = 0.35; t < min(L.l || 2, 2.4); t += 0.3) { const x = L.x - L.dz * t * r, z = L.z + L.dx * t * r; if (amBock(C, x, z, 0.12)) n++; for (const q of C.werker) if (hypot(q.x - x, q.z - z) < 0.3) n += 2; } return n; }; L.roll = frei(1) <= frei(-1) ? 1 : -1; L.seit = zeit; C.leiter = L; return true; }
// Führt ein Stück des laufenden Abschnitts aus. Rückgabe: nicht verbrauchte Zeit, -1 = Abschnitt läuft noch
function schritt(view, C, S, dt, zeit) {
  const e = S.E[0]; if (e.k === 'geh' || e.k === 'brett') {
    if (e.P.length < 2) return dt;
    e.l ??= strecke(e.P); e.weg ??= 0; if (e.leiter && e.l - e.weg < 1.4) anlegen(C, e.leiter, zeit);
    let i = 1, a = e.weg; while (i < e.P.length - 1 && a >= hypot(e.P[i][0] - e.P[i - 1][0], e.P[i][1] - e.P[i - 1][1])) { a -= hypot(e.P[i][0] - e.P[i - 1][0], e.P[i][1] - e.P[i - 1][1]); i++; } const p = e.P[i - 1], q = e.P[i], l = hypot(q[0] - p[0], q[1] - p[1]); if (l > 0.03) S.richtung = atan2(q[0] - p[0], q[1] - p[1]);
    const gerade = seite(S, S.richtung ?? S.yaw, dt, 8), v = (e.k === 'brett' ? BRETT : GEHEN) * (gerade ? 1 : 0.35), f = klemm(l > 0 ? a / l : 1); S.x = p[0] + (q[0] - p[0]) * f; S.z = p[1] + (q[1] - p[1]) * f; S.y = e.k === 'brett' ? e.y : null; if (e.ueber) { const { k, h } = e.ueber, r = (k.gx ? (S.x - k.x) * k.gx : (S.z - k.z) * k.gz) - k.kante + 0.12; S.y += h * (1 - weich((abs(r) - 0.05) / 0.32)); if (abs(r) < 0.42) e.weg -= 0.5 * v * dt; } /* hinüber geht es langsamer */ S.zeigt(e.l < 0.04 ? 'idle' : 'walk', zeit, e.last); if (e.weg >= e.l) return dt; e.weg = min(e.l, e.weg + v * dt); return e.weg >= e.l && e.l < 0.04 ? dt : -1;
  }
  if (e.k === 'leiter') {
    const L = e.L, r = e.bis > e.von ? 1 : -1; if (e.s === undefined) e.s = e.von; S.wartet = false; if (e.von === 0 && e.s === 0 && !anlegen(C, L, zeit)) S.wartet = true; // erst muss stehen, woran sie lehnt
    e.warte = e.s > 0 ? 0 : S.wartet ? 1 : 0.5 - (zeit - L.seit); const da = seite(S, atan2(L.dx, L.dz), dt, 8), w = aufLeiter(L, e.s), k = weich((e.s) / 0.25), fx = L.x - L.dx * 0.2, fz = L.z - L.dz * 0.2; S.x = fx + (w.x - fx) * k; S.z = fz + (w.z - fz) * k; S.y = L.y0 + (w.y - L.y0) * k; if (e.aus || e.ein) { const o = max(e.aus ? weich((e.s * r - e.bis * r + 0.3) / 0.3) : 0, e.ein ? weich((e.von * r - e.s * r + 0.3) / 0.3) : 0) * 0.12; S.x += L.dx * o; S.z += L.dz * o; }
    if (e.warte > 0) { S.zeigt('idle', zeit, e.last); return -1; } L.sieht = zeit; S.pose = [EXTRA[e.last === 'wood' && !w.n ? 'sprosseS' : e.last === 'stone' && !w.n ? 'sprosseB' : 'sprosse' + w.n], 100 + e.s / (HUB * S.skala)]; S.last = e.last || null; if (!da) return -1; if (e.s === e.bis) { S.auf = e.bis > 0 ? S.E.find(q => q.auf)?.auf || S.auf : null; if (S.auf && !S.auf.deck) S.auf = { ...S.auf, s: e.s }; return dt; } const v = L.n === STEIL ? STEIGEN + (HURTIG - STEIGEN) * klemm((min(e.s, abs(e.s - (r > 0 ? e.bis : e.von)) + (r > 0 ? 0 : 0.3)) - 0.3) / 0.4) : STEIGEN; e.s = r > 0 ? min(e.bis, e.s + v * dt) : max(e.bis, e.s - v * 1.15 * dt); return -1;
  }
  // tat
  if (e.material && (werkbank(C, S)?.material !== e.material || hypot(e.x - S.x, e.z - S.z) > 0.22)) {
    S.ton = []; S.zeigt('idle', zeit); return dt;
  }
  const [dauer, hit, , ganz] = TAT[e.was]; if (e.t === undefined) {
    if (e.auf?.L?.n === STEIL && e.was !== 'warte' && krone(view, C, stand(C)) - e.auf.y > 2.1 && C.werk.decks.some(q => q.seite === e.auf.deck.seite && q.y > e.auf.y + 0.5 && q.von + 0.02 < stand(C))) { S.auf = e.auf; S.zeigt('idle', zeit); return dt; } /* während er heraufkam, ist die Mauer weitergewachsen: gleich noch ein Stück */
    if (!seite(S, e.yaw, dt, 9)) { S.zeigt('idle', zeit); return -1; } e.t = 0; e.seit = zeit; e.von = S.alt?.was === e.was && zeit - S.alt.zeit < 0.1 ? S.alt.t : 0; S.was = e.was; S.art = e.art; S.auf = e.auf || null; for (let i = 0; i < e.n; i++) for (const h of hit) C.schlaege.push(zeit + i * dauer + h); C.schlaege.sort((a, b) => a - b); const ton = TON[e.was] || TON[e.was.replace(/\d$/, '')]; S.ton = ton ? hit.filter(h => !e.kurz || h < e.kurz).map(h => [zeit + h, ton]) : []; }
  seite(S, e.yaw, dt, 6); const f = klemm((zeit - e.seit) / 0.3); S.x += (e.x - S.x) * f; S.z += (e.z - S.z) * f; if (e.y !== undefined) { const y = S.auf?.L && !S.auf.deck ? aufLeiter(S.auf.L, S.auf.s).y : e.y; S.y = S.y === null ? y : S.y + klemm(y - S.y, -1.5 * dt, 1.5 * dt); } else S.y = null; S.pose = [nummer(e.was), e.von + e.t * (ganz ? ganz / dauer : 1)]; S.alt = { was: e.was, zeit, t: S.pose[1] }; S.last = null; e.t += dt; const ende = e.kurz || dauer * e.n; if (S.auf?.deck && beliefert(C.b) && stand(C) + (C.r.stand?.v || 0) * (0.65 + 0.5 * max(0, S.auf.deck.y - 1.5)) > S.auf.deck.bis) return 0; // das Gerüst wird abgebaut: herunter
  return e.t >= ende ? e.t - ende : -1;
}
// Zu zweit geht einer im Bild gleich auf den Bauplatz, steckt ab und hebt den Graben aus, während der andere das erste Material holt. So liegt der Platz nicht leer
const kannVoraus = (w, b, u, job) => job.phase === 'fetch' && job.arrived == null && !u.carry && !b.prog && b.site.workers.length > 1 && !(b.site.delivered.wood + b.site.delivered.stone);
function voraus(view, C, u, m) {
  if (C.meister || C.ohne?.has(u.id)) return null; (C.ohne ||= new Set()).add(u.id); // einmal gefragt genügt, der Weg wird nicht kürzer
  const w = view.world, b = C.b, N = w.N, nav = w.nav, drin = (x, z) => x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d, frei = i => nav.pass(i, b.pl) && !drin(i % N, floor(i / N)), start = w.idx(m.x, m.z), her = new Map([[start, -1]]), am = i => { const x = i % N, z = floor(i / N); return x >= b.x - 1 && x <= b.x + b.w && z >= b.z - 1 && z <= b.z + b.d; }; let L = [start], ziel = am(start) ? start : -1;
  for (let e = 0; e < 90 && L.length && ziel < 0; e++) { const M = []; for (const i of L) { for (const [a, c, , ] of UM) { const x = i % N + a, z = floor(i / N) + c, j = z * N + x; if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1 || her.has(j) || !frei(j) || a && c && (!frei(i + a) || !frei(i + c * N))) continue; her.set(j, i); if (am(j)) { ziel = j; break; } M.push(j); } if (ziel >= 0) break; } L = M; }
  if (ziel < 0) return null; const W = []; for (let i = ziel; i >= 0; i = her.get(i)) W.push([i % N + 0.5, floor(i / N) + 0.5]); W.reverse(); W[0] = [m.x, m.z]; if (W.length < 2) W.push([m.x, m.z]); /* er steht schon am Bauplatz: ein Weg ohne Länge, kein Weg ohne Ende */ const seh = (a, c) => { const l = hypot(c[0] - a[0], c[1] - a[1]), n = ceil(l / 0.2), qx = (c[1] - a[1]) / (l || 1) * 0.2, qz = -(c[0] - a[0]) / (l || 1) * 0.2; for (let i = 1; i < n; i++) for (const s of [-1, 1]) if (!frei(w.idx(a[0] + (c[0] - a[0]) * i / n + qx * s, a[1] + (c[1] - a[1]) * i / n + qz * s))) return false; return true; };
  const P = [W[0]]; for (let a = 0; a < W.length - 1;) { let c = W.length - 1; while (c > a + 1 && !seh(W[a], W[c])) c--; P.push(W[c]); a = c; } if (strecke(P) / GEHEN + 1.5 > fuhren(w, b).naechste) return null; return P.map(q => modell(C, ...q));
}
// Reine Darstellung hält nie das Bild an: Wirft hier etwas, steht es einmal in der Konsole, und das Bild geht ohne diesen Handgriff weiter. PANNEN zählt mit, die Prüfungen verlangen 0
export const PANNEN = { n: 0, melde: null };
export function sicher(was, fn, sonst) { try { return fn(); } catch (e) { if (!PANNEN.n++) console.warn('Baustelle, ' + was + ':', e); PANNEN.melde?.(e, was); return sonst?.(); } }
const fertig = (S, m) => { S.C.werker.delete(S); S.gehalten?.delete(S.id); if (S.C.meister === S) S.C.meister = null; m.bau = null; };
// Hält das Bild diesen Menschen noch am fertigen Bau? Wer kämpfen soll, flieht, krank ist oder in ein anderes Haus geht, wird sofort frei. Wer nur schon die nächste Arbeit hat: der Geselle sofort, der Meister nach dem letzten Handgriff
function haelt(view, C, S, u) {
  if (!C.r.nach || view.rec?.get(C.b.id) !== C.r || C.b.gone || u.mil || u.rm || u.leave || u.crim || u.sick || u.up || u.under || u.hp <= 0 || u.pause === 'alarm' || u.inside && u.inside !== C.b.id || hypot(u.x - C.b.cx, u.z - C.b.cz) > WEITWEG) return false;
  return !(u.siteJob || u.job && u.job !== C.b.id) || !C.meister || C.meister === S;
}
const WEITWEG = 34;
// Ist im Bild noch jemand da, der den Bau zu Ende bringt?
export const besetzt = (C, zeit) => !!C && [...C.werker].some(S => !S.heim && zeit - S.T < 0.5);
export const baut = (C, id) => !!C && [...C.werker].some(S => S.id === id && !S.heim);
// Ist noch jemand auf Leiter, Gerüst oder Dach? Solange bleibt stehen, worauf er steht (nachbau in buildings.js)
export const nochOben = C => !!C && [...C.werker].some(S => S.auf || S.E.some(e => e.k === 'leiter' || e.k === 'brett'));
// Die Fuhre des Meisters hat im Bild niemand gebracht. Bevor die Böcke gezeichnet werden (construction-crew.js), steht deshalb fest, welche das ist, sonst läge sie ein Bild lang da
export function stillen(view, b) {
  const C = view.trupps?.get(b.id), S = C?.meister; if (C) for (const G of view.gehalten?.values() || []) { const j = view.world.unit(G.id)?.siteJob; if (j?.id !== b.id) continue; if (G.trug === 'carry' && j.phase !== 'carry') { const q = b.site?.loads?.at(-1); if (q && q.tx === j.tx && q.tz === j.tz) C.still.add(q); } G.trug = j.phase; } // Er steht im Bild noch am vorigen Bau
  if (!S || S.heim) return; const j = view.world.unit(S.id)?.siteJob; if (S.trug === 'carry' && j?.phase !== 'carry') { const q = b.site?.loads?.at(-1); if (q && q.tx === j?.tx && q.tz === j.tz) C.still.add(q); } S.trug = j?.phase;
}
// Steht dieser Mensch im Bild als Meister am Bau, während ihn die Rechnung zum Lager schickt?
export const istMeister = (view, u) => { if (view.gehalten?.has(u.id)) return true; const C = u.siteJob && view.trupps?.get(u.siteJob.id); return !!C?.meister && C.meister.id === u.id && !C.meister.heim; };
// Der Mensch, bei dem es schiefging, ist wieder dort zu sehen, wo ihn die Rechnung hat, und bleibt an dieser Baustelle, was er vor dem Umbau war: jemand, der daneben steht
export function bauleute(view, u, m, T) {
  if (m.bauAus !== undefined) { if (u.siteJob?.id === m.bauAus) return; m.bauAus = undefined; }
  sicher('Bauleute', () => fuehren(view, u, m, T), () => { const S = m.bau; m.bauAus = S?.C.b.id ?? u.siteJob?.id; if (S) fertig(S, m); });
}
function fuehren(view, u, m, T) {
  const w = view.world, job = u.siteJob, zeit = T / TPS, vorher = m.bauPhase; let S = m.bau; m.bauPhase = job?.phase;
  if (S && (zeit < S.T || zeit - S.T > 1.2 || u.hp <= 0 || m.sicht <= 0)) { fertig(S, m); S = null; }
  if (!S) {
    if (!job || u.up || u.inb || u.inside || u.under || u.hp <= 0) return; const b = w.bld(job.id), r = b && view.rec?.get(b.id); if (!b?.site || b.att || b.gone || b.prog >= 1 || !r?.stand || b.t === 'stairs') return; const bleibt = job.phase === 'work' && job.arrived != null, fuhre = vorher === 'carry' && job.phase === 'fetch' && hypot(job.tx - u.x, job.tz - u.z) < 0.6; const frueh = !bleibt && !fuhre && kannVoraus(w, b, u, job); if (!bleibt && !fuhre && !frueh) return; const C = trupp(view, b, r); if (!C) return; const P = frueh && voraus(view, C, u, m); if (frueh && !P) return; const meister = !!P || fuhre && !C.meister && b.site.workers.length > 1 && !beliefert(b); if (fuhre) { C.abgeladen = zeit; if (!meister && hypot(job.x - u.x, job.z - u.z) < 5) return; } // liegt das Lager gleich nebenan, reicht die Zeit nur zum Abladen
    const [x, z] = modell(C, m.x, m.z); S = m.bau = { id: u.id, C, T: zeit, x, z, y: null, yaw: winkel(m.yaw - C.r.yaw), vorn: 0, E: [], auf: null, pose: null, last: null, bis: fuhre && !meister ? zeit + 0.3 + 0.21 * max(0, hypot(job.x - u.x, job.z - u.z) - 1) : Infinity, fuhre: fuhre && !meister, meister, heim: false, gebaut: false, bock: [job.tx, job.tz], skala: 1, spur: [], ziel: null };
    if (P) S.E = [{ k: 'geh', P }]; if (meister) C.meister = S; S.vorn = winkel(m.yaw - C.r.yaw); S.zeigt = (a, t, last) => { if (S.an !== a) { S.an = a; S.ab = t; } S.pose = [last ? EXTRA[(a === 'walk' ? 'trag' : 'halt') + (last === 'wood' ? 'S' : 'B')] : ANIM[a], t - S.ab]; S.last = last || null; }; /* dieselbe Last wie auf der Leiter, sonst löste sie sich beim Wechsel kurz auf */ C.werker.add(S);
  }
  const C = S.C, b = C.b; let dt = zeit - S.T; S.T = zeit; C.gesehen = zeit; let sn = 0; for (let i = 0; i < C.schlaege.length; i++) if (C.schlaege[i] > zeit - 1) C.schlaege[sn++] = C.schlaege[i]; C.schlaege.length = sn;
  const nach = !S.heim && haelt(view, C, S, u), baut = !nach && job?.id === b.id && b.site && b.prog < 1 && !b.gone; if (nach) { (S.gehalten = view.gehalten ||= new Map()).set(u.id, S); if (S.fuhre) { S.fuhre = S.gebaut = false; S.bis = Infinity; } if (!C.meister) { C.meister = S; S.meister = true; } } else S.gehalten?.delete(u.id);
  if (S.meister && !nach) {
    if (vorher === 'carry' && job?.phase !== 'carry' && b.site?.loads?.length) { const q = b.site.loads.at(-1); if (q.tx === job?.tx && q.tz === job.tz) C.still.add(q); } // seine eigene Fuhre hat niemand gebracht: Sie taucht auch nicht am Bock auf
    if (!baut || job.phase !== 'work' && b.site.workers.length < 2) { S.meister = false; if (C.meister === S) C.meister = null; } // allein muss er wieder selbst tragen
    else if (job.phase === 'work' || hypot(job.tx - m.x, job.tz - m.z) < 0.4) S.spur.length = 0; // die Rechnung ist wieder hier: Der Rückweg beginnt von vorn
  }
  const dabei = nach || !S.fuhre && baut && (S.meister || job.phase === 'work');
  // Spur der Rechnung ab dem Augenblick, in dem sie weitergeht. Auf ihr holt er auf
  if (!dabei || S.meister || nach) { const L = S.spur, n = L.length; if (!n || hypot(L[n - 2] - m.x, L[n - 1] - m.z) > 0.12) L.push(m.x, m.z); }
  if (!S.heim && !dabei && (!S.fuhre || S.gebaut && !S.E.length || zeit > S.bis + 1.5)) { S.heim = true; S.ziel = null; S.willHoch = false; const E = absteigen(S), von = S.auf ? [S.auf.fx, S.auf.fz] : [S.x, S.z]; if (S.E[0]?.k === 'leiter') { const e = S.E[0]; E.length = 0; E.push({ k: 'leiter', L: e.L, von: e.s ?? e.von, bis: 0, ein: (e.s ?? e.von) > 0.5 && (e.ein && e.s === undefined || e.aus && e.s > e.bis - 0.31) ? 1 : 0 }); von[0] = e.L.x - e.L.dx * 0.2; von[1] = e.L.z - e.L.dz * 0.2; }
    // Er trifft seine Spur dort, wo er am weitesten vorn herauskommt, nicht unbedingt an ihrem Anfang
    const Q = fluten(gelaende(view, C, C.r.nach ? stand(C) : b.prog >= 1 || !b.site ? 1 : stand(C)), ...von), L = S.spur; let i = 0, best = -Infinity, bogen = 0; for (let k = 0; k < L.length; k += 2) { if (k) bogen += hypot(L[k] - L[k - 2], L[k + 1] - L[k - 1]); const g = bogen - 1.2 * entfernt(Q, ...modell(C, L[k], L[k + 1])); if (g > best) { best = g; i = k; } } L.splice(0, i);
    const [zx, zz] = modell(C, L[0], L[1]), P = Q && weg(Q, von, zx, zz); E.push({ k: 'geh', P: P || [von, [zx, zz]] }); S.E = E; }
  // Programm abarbeiten, danach neue Arbeit
  for (let i = 0; i < 6 && dt >= 0; i++) {
    if (!S.E.length) { if (S.heim || S.gebaut) break; const frist = S.fuhre ? S.bis - zeit : Infinity; let N = suche(view, C, S, u, frist); if (!N && !S.fuhre && (S.meister || beliefert(b))) N = suche(view, C, S, u, frist, true); if (!N && S.fuhre) { N = { E: [{ k: 'tat', was: 'hammer', yaw: S.vorn, x: S.x, z: S.z, n: 1, art: ART.REST, kurz: KURZ.hammer }], ziel: null }; } S.leerlauf = N ? 0 : (S.leerlauf || 0) + 1.7; N ||= bank(view, S, u, C); S.E = N.E; S.ziel = N.ziel; S.willHoch = !!N.hoch; S.gebaut = !!S.fuhre; }
    const rest = schritt(view, C, S, dt, zeit); if (rest < 0) break; S.E.shift(); dt = rest;
  }
  let [x, z] = welt(C, S.x, S.z), y = S.y === null ? w.hAt(x, z) : b.y + S.y;
  if (S.heim && !S.E.length) { // auf der Spur nach, bis er sich eingeholt hat
    S.p ||= [x, z]; const L = S.spur; for (let i = L.length - 2; i > 1; i -= 2) if (hypot(L[i] - S.p[0], L[i + 1] - S.p[1]) < 0.35) { L.splice(0, i); break; } // Schleifen in der Spur läuft er nicht nach
    let lang = hypot(m.x - (L.at(-2) ?? m.x), m.z - (L.at(-1) ?? m.z)), a = S.p; for (let i = 0; i < L.length; i += 2) { lang += hypot(L[i] - a[0], L[i + 1] - a[1]); a = [L[i], L[i + 1]]; } let gemach = !u.job && !u.siteJob && lang < 7 /* niemand wartet auf ihn */, s = (lang > 0.35 && !gemach ? EILEND : NACHLAUF) * max(0, zeit - (S.zuletzt ?? zeit)); S.zuletzt = zeit;
    while (s > 0 && L.length) { const d = hypot(L[0] - S.p[0], L[1] - S.p[1]); if (d > 1e-4) S.zug = atan2(L[0] - S.p[0], L[1] - S.p[1]); if (d <= s) { S.p = [L[0], L[1]]; L.splice(0, 2); s -= d; } else { S.p = [S.p[0] + (L[0] - S.p[0]) * s / d, S.p[1] + (L[1] - S.p[1]) * s / d]; s = 0; } }
    const d = hypot(m.x - S.p[0], m.z - S.p[1]); if (!L.length && s > 0 && d > 1e-4) { const f = min(1, s / d); S.p = [S.p[0] + (m.x - S.p[0]) * f, S.p[1] + (m.z - S.p[1]) * f]; } if (d < 0.05 && L.length < 3) { fertig(S, m); return; }
    [x, z] = S.p; y = w.hAt(x, z); seite(S, (S.zug ?? m.yaw) - C.r.yaw, zeit - (S.gedreht ?? zeit)); S.gedreht = zeit; S.zeigt(lang > 1 && !gemach ? 'run' : lang > 0.06 ? 'walk' : m.an === 'walk' ? 'walk' : 'idle', zeit);
  }
  m.x = x; m.y = y; m.z = z; m.yaw = S.yaw + C.r.yaw;
}
// Haltung für die Bühne: [Bewegung, Zeit] oder null. Last auf der Schulter nur unterwegs auf der Baustelle
export function bauhaltung(m, o) { const S = m.bau; if (!S?.pose) return null; S.skala = o.scale; o.carry = null; o.rx = o.rz = 0; return S.pose; }
export function bautaetigkeit(m) { const S = m?.bau; if (!S || S.heim) return null; const e = S.E[0], k = e?.was; if (!k) return S.last ? 'trägt Baustoff hinauf' : null; return e.art === ART.DACH && k !== 'saw' ? WORT.dach : e.art === ART.STEIN && k !== 'dig' ? WORT.setzen : WORT[k] || WORT[k.replace(/\d$/, '')] || null; }
// Geräusche seiner Schläge, die bis T (Takte) fällig sind, oder null, wenn er nicht am Bau arbeitet: Der Ton folgt dem, was zu sehen ist (js/audio/bildklang.js)
const TON = { dig: 'dig', saw: 'saw', hammer: 'hammer', nagel: 'hammer', nagelH: 'hammer', leiter: 'hammer', setzen: 'pick' }, STILL = [];
export function bauton(m, T) { const S = m?.bau; if (!S) return null; if (!S.ton?.length || S.ton[0][0] > T / TPS) return STILL; const L = S.ton.filter(q => q[0] <= T / TPS), spaet = T / TPS - 0.3; S.ton = S.ton.filter(q => q[0] > T / TPS); return L.filter(q => q[0] > spaet).map(q => ({ id: q[1], x: m.x, z: m.z })); }
// Arbeitet gerade jemand dort, wo das nächste Teil entsteht? undefined = nicht im Bild, dann wächst er gleichmäßig wie immer. Am Dach reicht ein Mann für die Dachseite, an der Wand für das, was vor ihm liegt
export const amWerk = (C, zeit) => {
  if (!C?.werk || zeit - C.gesehen > 0.4 || zeit < C.gesehen) return undefined; if (!C.meister && zeit - C.abgeladen < 1.3) return true;
  for (const S of C.werker) if (!S.heim && (S.wartet || S.E[0]?.k === 'tat' && S.E[0].was !== 'warte' && amTeil(C, S, zeit))) return true; return false;
};
function amTeil(C, S, zeit) {
  if (S.geprueft !== undefined && zeit - S.geprueft < 0.12 && zeit >= S.geprueft) return S.amTeil; S.geprueft = zeit; const was = S.E[0]?.was; if (was === 'saw' || was === 'sweep') return S.amTeil = false; // Zuschnitt am Bock und Aufräumen setzen kein Teil
  const P = C.werk.teile, p = stand(C), v = C.r.stand?.v || 0.05, bis = p + 1.3 * v + 0.004, y = S.y ?? 0; let offen = false; S.amTeil = false;
  for (let o = 0; o < P.length; o += TEIL) {
    const t = P[o + T0], art = P[o + AR]; if (t > bis || t + max(P[o + TD], 0.006) < p - 0.2 * v || art === ART.REST) continue; offen = true; const dach = art === ART.DACH || art === ART.SPARREN || art === ART.GIEBEL, r = dach && y > 0.5 ? 2.8 : art === ART.GRUND ? 2.4 : 1.15;
    if (S.x > P[o + X0] - r && S.x < P[o + X1] + r && S.z > P[o + Z0] - r && S.z < P[o + Z1] + r && P[o + Y0] < y + (dach && y > 0.5 ? 3 : 1.9) && P[o + Y1] > y - 0.7) return S.amTeil = true;
  }
  return S.amTeil = !offen; // hier entsteht gerade nichts Eigenes, nur Kleinkram ohne Handgriff
}
