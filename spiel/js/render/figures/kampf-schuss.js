// Schuetzen ohne Schule: Bogen und Armbrust mit Gewicht im Ruecken.
// Bogen, drei Schuetzen: flach und gerade, mit gekipptem Bogen, hoch im Bogen ueber die eigenen Leute. Dieselbe Figur zielt und schiesst immer auf ihre Art (gleiche Zahl von Fassungen fuer aim und shoot).
// Zielen (0,7 s): Bogen gesenkt, Pfeil auf der Sehne → heben, Gewicht nach hinten → ziehen: Schulterblaetter zusammen, Brust auf, Ellbogen hoch → stehen.
// Schuss (1,9 s): los nach 0,1 s, die Zughand schnellt am Ohr vorbei, der Bogen nickt, der Koerper federt nach, Griff in den Koecher, auflegen. Ab 1,2 s zieht er wieder, genau dann wechselt die Rechnung auf aim (js/sim/army.js).
// Armbrust: Der Ruecken faengt den Schlag, der Schaft springt hoch, dann senkt er sich wieder ins Ziel. Das Spannen selbst steht in clips.js (xload).
import { CLIPS } from './clips.js';
import { eul, app, add, sub, K } from './rig.js';
import { becken, mische, kopie } from './bewegung.js';
import { pose } from './rig.js';
import { neuMass } from './kampf-wucht.js';

const PI = Math.PI, { max, min, sin, cos } = Math, cl = t => max(0, min(1, t)), sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const richt = d => { const l = Math.hypot(...d) || 1; return [Math.acos(max(-1, min(1, d[1] / l))), Math.atan2(d[0], d[2]), 0]; };
const FUESSE = (b, t) => ({ fL: [0.070 + b * 0.012, 0.045, 0.110 + b * 0.05, 0, 0.12], fR: [-0.080 - b * 0.012, 0.045, -0.090 - b * 0.06, 0, -0.70], kL: [0.25, 0, 1], kR: [-0.55, 0, 1], skirt: 0.92, cape: [0.12 + 0.05 * t, 0, 0.06] });
// Sehne, Pfeil und Zughand folgen dem Bogen: z Auszug hinter der Ruhelage der Sehne
function sehne(p, z) { const R = eul(p.tl.r), n = add(p.hL, app(R, [0, 0.037, -0.062 - z])); p.x1 = { at: [...n, 1], r: p.tl.r, m: 1 }; p.nock = n; p.pfeil = richt(sub(add(p.hL, app(R, [0, 0.037, 0])), n)); return n; }
// z = Auszug 0..1, e = Schusswinkel, kant = Bogen gekippt, breit = Stand
function hoch(p, z, { e, kant, breit }) {
  Object.assign(p, FUESSE(breit, z)); const q = z * z; // die letzte Handbreit kostet am meisten: dort arbeitet der Ruecken
  p.pel = [0, -0.018 - 0.020 * z - 0.02 * breit, -0.012 - 0.030 * q]; p.pelR = [0, -0.58, 0.05 * z + 0.34 * e]; p.tor = [-0.02 - 0.05 * q, -0.46 - 0.10 * q, 0.03 * z + 0.42 * e]; p.bru = [-0.02 - 0.07 * q, -0.05, 0.03 * z + 0.14 * e]; p.nek = [0, 0.05, -0.12 * e]; p.head = [0.04, 1.06 + 0.10 * q, -0.10 * z - 0.62 * e];
  p.cL = [0.02 * z, 0.10 * z]; p.cR = [0.06 * z, -0.30 * q]; p.hL = [0.005, 0.778 + 0.385 * sin(e), 0.045 + 0.385 * cos(e), 1]; p.eL = [1, -0.72, -0.09]; p.tl = { r: [0.05 - e, 0, kant], m: 1, gR: 0 };
  sehne(p, 0.150 + 0.176 * z); p.hR = [p.nock[0] - 0.012, p.nock[1], p.nock[2] - 0.012, 1]; p.eR = [-1, -0.10 + 0.30 * z, 0.25 - 0.55 * q]; p.x2 = { at: [...p.nock, 1], r: p.pfeil, m: 1 };
}
// Bogen gesenkt vor dem Leib, Pfeil liegt auf, der Blick sucht schon das Ziel
function tief(p, { breit, kant }) {
  Object.assign(p, FUESSE(breit, 0)); p.pel = [0.006, -0.034 - 0.02 * breit, 0.010]; p.pelR = [0.06, -0.42, 0]; p.tor = [0.16, -0.22, -0.02]; p.bru = [0.08, -0.02, 0]; p.nek = [0, 0, 0]; p.head = [-0.10, 0.60, 0.02]; p.cL = p.cR = [0, 0]; p.hL = [0.060, 0.600, 0.300, 1]; p.eL = [1, -0.8, -0.2]; p.tl = { r: [0.42, -0.05, 0.62 + kant], m: 1, gR: 0 };
  sehne(p, 0.012); p.hR = [p.nock[0] - 0.012, p.nock[1], p.nock[2] - 0.012, 1]; p.eR = [-1, -0.5, -0.4]; p.x2 = { at: [...p.nock, 1], r: p.pfeil, m: 1 };
}
const fertig = p => { delete p.nock; delete p.pfeil; becken(p, p.pel[1], 0.995, 0.002); };
function zielen(p, u, V) { // heben mit leichtem Zug, dann ziehen, dann stehen: ungleiches Tempo
  const h = sm(u, 0.04, 0.46), z = sm(u, 0.30, 0.86) * 0.96 + 0.04 * sm(u, 0.86, 1), arm = p.arm; if (h <= 0) tief(p, V); else if (h >= 1) hoch(p, z, V); else { const a = pose(), b = pose(); tief(a, V); hoch(b, z, V); const auszug = 0.012 * (1 - h) + (0.150 + 0.176 * z) * h; for (const q of [a, b]) for (const k of ['x1', 'x2', 'hR']) q[k] = null; Object.assign(p, mische(a, b, h)); p.arm = arm; sehne(p, auszug); p.hR = [p.nock[0] - 0.012, p.nock[1], p.nock[2] - 0.012, 1]; p.x2 = { at: [...p.nock, 1], r: p.pfeil, m: 1 }; }
  fertig(p);
}
const LOS = 0.1045, WIEDER = 1.2; // Sekunden
function schuss(p, s, V) {
  if (s >= WIEDER) return zielen(p, (s - WIEDER) / 0.7, V); if (s < LOS - 0.02) { hoch(p, 1, V); return fertig(p); }
  const arm = p.arm, auf = pose(), ab = pose(), r = sm(s, LOS - 0.01, LOS + 0.05), senk = sm(s, 0.40, 0.92), nick = sm(s, LOS, LOS + 0.10) * (1 - sm(s, 0.30, 0.62)); hoch(auf, 1, V); tief(ab, V); for (const q of [auf, ab]) for (const k of ['x1', 'x2', 'hR']) q[k] = null; Object.assign(p, mische(auf, ab, senk)); p.arm = arm;
  // Nachfedern: die Bogenhand schiebt nach vorn, der Rumpf geht auf, der obere Wurfarm nickt zum Ziel
  p.tl.r = [p.tl.r[0] + 0.34 * nick, p.tl.r[1], p.tl.r[2] + 0.10 * nick]; p.hL[2] += 0.018 * nick; p.hL[1] -= 0.012 * nick; p.pel[2] += 0.034 * nick; p.tor[1] -= 0.12 * nick; p.bru[0] -= 0.05 * nick; p.head[1] += 0.10 * nick;
  const griff = sm(s, 0.34, 0.54) * (1 - sm(s, 0.66, 0.84)); p.tor[0] += 0.12 * griff; p.tor[2] += 0.10 * griff; p.head[0] += 0.06 * griff; p.pel[1] -= 0.016 * griff; // Griff in den Koecher: die Schulter kommt der Hand entgegen
  const zuck = Math.exp(-9 * (s - LOS)) * sin((s - LOS) * 75) * 0.010; sehne(p, max(-0.02, 0.326 * (1 - r) + zuck * (1 - senk))); const ruhe = p.nock, A = [-0.028, 0.815, 0.030], REL = [-0.150, 0.830, -0.135], KOE = [-0.140, 0.900, -0.165], VOR = [-0.175, 0.850, 0.090], auflegen = [ruhe[0] - 0.012, ruhe[1], ruhe[2] - 0.012];
  p.hR = [...K(s, LOS - 0.02, A, [LOS + 0.07, 'o'], REL, 0.34, [-0.165, 0.850, -0.110], 0.50, KOE, 0.60, KOE, 0.76, VOR, 0.98, auflegen, 1.2, auflegen), 1]; p.eR = K(s, LOS, [-1, 0.20, -0.30], 0.20, [-1, 0.25, -0.5], 0.52, [-0.7, 0.9, 0.5], 0.62, [-0.7, 0.9, 0.5], 0.80, [-1, 0, 0], 1.0, [-1, -0.5, -0.4]);
  if (s > 0.56) p.x2 = s > 0.97 ? { at: [...ruhe, 1], r: p.pfeil, m: 1 } : { h: 'R', r: K(s, 0.56, [2.9, 0, 0.3], 0.76, [1.9, 0, 0], 0.97, p.pfeil), m: 1 };
  fertig(p);
}
export const SCHUETZEN = { A: { e: 0.04, kant: 0.12, breit: 0 }, B: { e: 0.16, kant: 0.34, breit: 0.7 }, C: { e: 0.34, kant: 0.02, breit: 0.4 } };
for (const [k, V] of Object.entries(SCHUETZEN)) {
  CLIPS['kZiel' + k] = { id: 'kZiel' + k, dur: 0.7, hit: 1, loop: false, neu: 1, arm: 1, n: 16, f: (p, u) => zielen(p, u, V) };
  CLIPS['kSchuss' + k] = { id: 'kSchuss' + k, dur: 1.9, hit: 0.055, loop: false, neu: 1, arm: 1, n: 34, f: (p, u) => schuss(p, u * 1.9, V) };
}
// ---------- Armbrust ----------
const ruck = (id, hart, seite) => { const zielt = CLIPS.xaim; let H = null; CLIPS[id] = { ...CLIPS.xshoot, id, neu: 1, n: 20, f: (p, u) => {
  if (!H) { H = [pose(), pose()]; H.forEach((h, i) => { h.arm = 1; neuMass(i ? CLIPS.xshoot : zielt, h, i ? 0.5 : 1); }); } const s = u * 0.9, los = s >= LOS - 0.05, arm = p.arm; Object.assign(p, kopie(H[los ? 1 : 0]));
  p.arm = arm; for (const k of ['pel', 'pelR', 'tor', 'head', 'tr']) p[k] = kopie(H[0][k]);
  const k = s < 0.054 ? 0 : sm(s, 0.050, 0.095) * (1 - sm(s, 0.13, 0.46)) * hart, n = s < 0.13 ? 0 : sin(PI * cl((s - 0.13) / 0.62)) * 0.28 * hart * (1 - cl((s - 0.13) / 0.62)); // k Schlag, n Nachsacken nach vorn
  p.pel[2] -= 0.050 * k - 0.030 * n; p.pel[1] -= 0.014 * k + 0.030 * n; p.pelR[0] -= 0.07 * k; p.tor[0] -= 0.17 * k - 0.16 * n; p.tor[1] -= 0.16 * k; p.tor[2] += 0.05 * seite * k; p.head[0] += 0.12 * k; p.head[1] += 0.12 * k; p.cR = [0.05 * k - 0.14, -0.24 * k];
  p.tr.at = [p.tr.at[0] - 0.010 * k, p.tr.at[1] + 0.034 * k - 0.024 * n, p.tr.at[2] - 0.082 * k + 0.02 * n, 1]; p.tr.r = [p.tr.r[0] - 0.24 * k + 0.12 * n, p.tr.r[1] - 0.05 * seite * k, (p.tr.r[2] || 0) + 0.06 * seite * k]; becken(p, p.pel[1], 0.997, 0.002);
} }; };
ruck('kBolzenA', 1, 1); ruck('kBolzenB', 0.72, -1); ruck('kBolzenC', 1.3, 0.4);
for (const k of ['A', 'B', 'C']) { const c = CLIPS['kBolzen' + k]; CLIPS['kBolzenPv' + k] = { ...c, id: 'kBolzenPv' + k, f: (p, u) => { c.f(p, u); p.x3 = { at: [0, 0, 0.34, 1], r: [0, 0, 0], m: 1 }; } }; }
export const SCHUSS = { archer: { aim: ['kZielA', 'kZielB', 'kZielC'], shoot: ['kSchussA', 'kSchussB', 'kSchussC'] }, xbowman: { shoot: ['kBolzenA', 'kBolzenB', 'kBolzenC'], xshoot: 'kBolzenA' }, pavisier: { aim: 'aimPv', shoot: ['kBolzenPvA', 'kBolzenPvB', 'kBolzenPvC'], xshoot: 'kBolzenPvA' } };
