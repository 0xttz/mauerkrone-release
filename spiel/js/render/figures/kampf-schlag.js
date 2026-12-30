// Hiebe und Stoesse zu Fuss ohne Kampfschule, fuer die Spielkamera gebaut: Der ganze Mann geht zurueck und wirft sich hinein, die Waffe zieht einen weiten Bogen.
// Vier Phasen, ungleich schnell: Ausholen auf den hinteren Fuss, ein Augenblick Halt, Ausfallschritt und Schlag, Aufprall mit kurzem Halt, Nachschwung, langsam zurueck in die Hut.
// Anfang und Ende stehen genau in der Kampfhaltung der Truppe (FECHT.guard), auch wenn die sich aendert. Der Aufprall liegt auf IMPACT aus js/data/drill.js.
// Fassungen heissen im Spiel slash, slash2, slash3, smash, smash2 (stage.js wechselt sie je Hieb). Beim Stoss sind es stab, slash2, slash3, weil der Stoss keine eigenen Namen hat.
import { CLIPS } from './clips.js';
import './stile.js'; // die Kampfhaltungen stehen dort
import { pose, solve, J, HAND, NB, B, eul, mul, inv, app, add, sub, dot } from './rig.js';
import { schluessel, becken, nach, kopie } from './bewegung.js';
import { mass, zieh } from './altmass.js';
import { winkel } from './kampf-mass.js';

const M = mass(J, HAND), PI = Math.PI, A = { arm: 1, neu: 1, loop: false };

// ---------- Hut als Anfang und Ende ----------
// Beidhaendige Waffe vom Raum an den Rumpf haengen: So schwingt sie mit Huefte und Schulter. Die Griffstellen folgen aus den Faeusten der Hut
function anRumpf(p) {
  const o = solve(p), t = p.tr, Rb = mul(mul(eul(p.pelR), eul(p.tor)), p.bru ? eul(p.bru) : eul([0, 0, 0])), k = b => { const i = b * 12; return v => [0, 1, 2].map(q => o[i + q * 4] * v[0] + o[i + q * 4 + 1] * v[1] + o[i + q * 4 + 2] * v[2] + o[i + q * 4 + 3]); };
  const R = t.m ? eul(t.r) : mul(Rb, eul(t.r)), y = [R[1], R[4], R[7]], at = k(B.TR)([0, 0, 0]), faust = (H, s) => k(H)(add(J[H], [0, -0.045, 0])), g = v => dot(sub(v, at), y), zu = v => add(J[B.BRU], app(inv(Rb), sub(v, k(B.BRU)(J[B.BRU]))));
  p.tr = { at: zu(at), r: winkel(mul(inv(Rb), R)), gR: t.gR ?? g(faust(B.HAR)), gL: t.gL ?? g(faust(B.HAL)) }; p.hL = p.hR = null;
}
export const hutVon = (id, rumpf) => { let H = null; return p => {
  if (!H) { const c = CLIPS[id]; H = pose(); H.arm = 1; c.f(H, 0); if (!c.neu) zieh(H, M); H.bru ||= [0, 0, 0]; H.nek ||= [0, 0, 0]; if (H.tr?.h) { H.tr = { ...H.tr }; delete H.tr.h; delete H.tr.links; } if (rumpf) anRumpf(H); }
  const arm = p.arm; Object.assign(p, kopie(H)); p.arm = arm; }; };

// ---------- Koerper als Ganzes ----------
// z vor und zurueck, y Tiefe, x zur Seite, Y Drehung nach links, L Neigung nach vorn, R Neigung nach rechts. Der Blick bleibt beim Gegner, b hebt (+) oder senkt ihn
export const leib = ({ x = 0, y = -0.05, z = 0, Y = 0, L = 0, R = 0, b = 0, d = 0 }) => ({ pel: [x, y, z], pelR: [0.34 * L, 0.52 * Y, 0.4 * R], tor: [0.44 * L, 0.34 * Y, 0.4 * R], bru: [0.22 * L, 0.14 * Y, 0.2 * R], head: [-0.78 * L - b, -0.96 * Y + d, -0.5 * R] });
// Umhang weht der Bewegung nach
const weht = (v, s = 0) => ({ cape: [v, s, v * 0.55] });

// Der Schild bleibt dem Gegner zugewandt, auch wenn sich der Rumpf weit in den Hieb dreht und beugt: Man sieht nie seine Rueckseite von vorn
const zugewandt = p => { const t = p.tl; if (!t?.r) return; const y = p.pelR[1] + p.tor[1] + (p.bru?.[1] || 0), l = p.pelR[0] + p.tor[0] + (p.bru?.[0] || 0), g = y + t.r[1], w = Math.abs(g) < 0.45 ? g : Math.sign(g) * (0.45 + 0.25 * Math.tanh((Math.abs(g) - 0.45) / 0.25)); p.tl = { ...t, r: [t.r[0] - 0.6 * Math.max(0, l - 0.15), w - y, t.r[2]] }; };
export function schlag(id, dur, hit, hut, keys, o = {}) {
  const f = schluessel(hut, keys, { vor: { pelR: 0.034, pel: 0.028, tor: 0.018, bru: 0.008, head: 0.004 }, ...o, nach: (p, u) => { o.nach?.(p, u); zugewandt(p); becken(p, p.pel[1], 0.995, 0.002); } });
  CLIPS[id] = { id, dur, hit, n: o.n || 28, ...A, f }; return id;
}
// Schritte: v = Ausfall des linken Fusses, r = wie weit sich die hintere Ferse hebt, a bis b Ausfall, c bis d zurueck. Vor dem Ausfall loest sich der Fuss sichtbar vom Boden
const schritte = (H, v, r, [a, b, c, d], hoch = 0.050) => { return { get fL() { const h = pose(); H(h); return [[a, b, { z: h.fL[2] + v }, hoch], [c, d, { z: h.fL[2] }, 0.034]]; }, get fR() { return [[a + 0.05, b + 0.03, { roll: r }, 0], [c - 0.03, d - 0.06, { roll: 0 }, 0]]; } }; };

export function hiebe() {
  // ==================== Schwertknecht, 0,95 s, Aufprall 0,30 s ====================
  { const H = hutVon('gSchwert'), T = 0.95, h = 0.33, tr = (v, r = 0.75) => ({ tritte: schritte(H, v, r, [0.12, 0.30, 0.64, 0.90]) });
    // Zornhau: von der rechten Schulter durch bis zur linken Huefte
    const zorn = (v, e = 0) => [ // e = 1: der Arm wird lang, fuer den Schritt in den Gegner hinein
      [0.14, 'h', { ...leib({ x: -0.016, y: -0.064, z: -0.085, Y: -1.00, L: -0.10, R: 0.08 }), hR: [-0.215, 0.895, -0.045], eR: [-1, 0.05, -0.35], tr: { r: [-0.92, 0.24, 0.40] }, hL: [0.085, 0.715, 0.235], tl: { r: [0.02, 0.72, 0] }, ...weht(0.06, 0.10) }],
      [0.205, 'h', { ...leib({ x: -0.016, y: -0.070, z: -0.092, Y: -1.10, L: -0.14, R: 0.09 }), hR: [-0.212, 0.908, -0.068], eR: [-1, 0.05, -0.35], tr: { r: [-1.12, 0.24, 0.44] }, hL: [0.080, 0.720, 0.238], tl: { r: [0.02, 0.76, 0] }, ...weht(0.06, 0.10) }],
      [0.31, 'x', { ...leib({ x: 0.004, y: -0.115, z: 0.10 + v, Y: 0.16, L: 0.38, R: -0.03 }), hR: [-0.112 + 0.052 * e, 0.742 + 0.050 * e, 0.150 + 0.175 * e], eR: [-1, -0.35, -0.1], tr: { r: [1.24 - 0.26 * e, 0.12 - 0.30 * e, 0] }, hL: [0.150, 0.660, 0.130], tl: { r: [0.02, 0.62, 0] }, ...weht(0.40, -0.05) }],
      [0.385, 'h', { ...leib({ x: 0.006, y: -0.124, z: 0.112 + v, Y: 0.22, L: 0.43, R: -0.04 }), hR: [-0.112 + 0.052 * e, 0.728 + 0.050 * e, 0.148 + 0.174 * e], eR: [-1, -0.4, -0.1], tr: { r: [1.32 - 0.22 * e, 0.10 - 0.30 * e, 0] }, hL: [0.155, 0.655, 0.118], tl: { r: [0.02, 0.66, 0] }, ...weht(0.30, -0.08) }],
      [0.54, 'h', { ...leib({ x: 0.018, y: -0.140, z: 0.105 + v, Y: 0.86, L: 0.56, R: -0.10, d: 0.12 }), hR: [-0.030, 0.590, 0.215], eR: [-1, -0.55, 0.1], tr: { r: [2.05, 0.92, 0] }, hL: [0.170, 0.640, 0.060], tl: { r: [0.04, 0.80, 0] }, ...weht(0.20, -0.16) }],
      [0.74, '', { ...leib({ y: -0.074, z: 0.030, Y: -0.06, L: 0.24 }), hR: [-0.140, 0.620, 0.215], tr: { r: [1.10, 0.34, 0] }, hL: [0.110, 0.655, 0.165], tl: { r: [0.04, 0.44, 0] } }],
    ];
    schlag('kSchwertZorn', T, h, H, zorn(0.035), tr(0.170)); schlag('kSchwertSchritt', T, h, H, zorn(0.255, 1), { ...tr(0.365, 0.98), n: 34 });
    // Mittelhau: waagerecht von rechts um den Koerper, der weiteste Bogen
    schlag('kSchwertQuer', T, h, H, [
      [0.14, 'h', { ...leib({ x: -0.020, y: -0.082, z: -0.075, Y: -1.18, L: 0.06, R: 0.10 }), hR: [-0.315, 0.765, 0.010], eR: [-1, -0.1, -0.5], tr: { r: [1.28, -2.05, 0] }, hL: [0.075, 0.700, 0.235], tl: { r: [0.02, 0.80, 0] }, ...weht(0.08, 0.14) }],
      [0.205, 'h', { ...leib({ x: -0.022, y: -0.090, z: -0.082, Y: -1.30, L: 0.06, R: 0.11 }), hR: [-0.312, 0.770, -0.010], eR: [-1, -0.1, -0.5], tr: { r: [1.28, -2.30, 0] }, hL: [0.070, 0.700, 0.235], tl: { r: [0.02, 0.86, 0] }, ...weht(0.08, 0.14) }],
      [0.32, 'x', { ...leib({ y: -0.112, z: 0.120, Y: 0.12, L: 0.28 }), hR: [-0.110, 0.750, 0.260], eR: [-1, -0.25, -0.1], tr: { r: [1.40, -0.12, 0] }, hL: [0.175, 0.640, 0.095], tl: { r: [0.02, 0.86, 0] }, ...weht(0.34, -0.10) }],
      [0.380, 'h', { ...leib({ y: -0.118, z: 0.130, Y: 0.24, L: 0.30 }), hR: [-0.095, 0.745, 0.262], eR: [-1, -0.25, -0.1], tr: { r: [1.40, -0.02, 0] }, hL: [0.178, 0.638, 0.085], tl: { r: [0.02, 0.90, 0] }, ...weht(0.28, -0.12) }],
      [0.54, 'h', { ...leib({ x: 0.020, y: -0.112, z: 0.105, Y: 1.04, L: 0.26, R: -0.10, d: 0.20 }), hR: [0.040, 0.720, 0.215], eR: [-0.9, -0.3, 0.6], tr: { r: [1.42, 1.60, 0] }, hL: [0.190, 0.640, 0.020], tl: { r: [0.02, 1.00, 0] }, ...weht(0.16, -0.20) }],
      [0.75, '', { ...leib({ y: -0.070, z: 0.030, Y: 0.06, L: 0.18 }), hR: [-0.120, 0.670, 0.205], tr: { r: [1.05, 0.55, 0] }, hL: [0.120, 0.650, 0.160], tl: { r: [0.04, 0.50, 0] } }],
    ], tr(0.170));
    // Rueckhand: ueber der linken Schulter gesammelt, der Schild weicht, die Brust reisst auf
    schlag('kSchwertRueck', T, h, H, [
      [0.14, 'h', { ...leib({ x: 0.010, y: -0.078, z: -0.070, Y: 0.74, L: 0.10, R: -0.10 }), hR: [0.060, 0.820, 0.170], eR: [-0.7, -0.15, 0.7], tr: { r: [0.62, 2.40, 0] }, hL: [0.165, 0.625, 0.110], tl: { r: [0.04, 0.95, 0] }, cR: [0.02, 0.22], ...weht(0.08, -0.12) }],
      [0.205, 'h', { ...leib({ x: 0.012, y: -0.086, z: -0.078, Y: 0.84, L: 0.12, R: -0.11 }), hR: [0.075, 0.830, 0.155], eR: [-0.7, -0.1, 0.7], tr: { r: [0.72, 2.66, 0] }, hL: [0.168, 0.620, 0.100], tl: { r: [0.04, 1.00, 0] }, cR: [0.02, 0.24], ...weht(0.08, -0.12) }],
      [0.315, 'x', { ...leib({ x: 0.004, y: -0.116, z: 0.125, Y: -0.10, L: 0.34 }), hR: [-0.030, 0.745, 0.325], eR: [-1, -0.3, 0.1], tr: { r: [1.24, 0.14, 0] }, hL: [0.175, 0.610, 0.075], tl: { r: [0.04, 1.05, 0] }, ...weht(0.36, 0.06) }],
      [0.380, 'h', { ...leib({ x: 0.002, y: -0.122, z: 0.134, Y: -0.22, L: 0.35 }), hR: [-0.070, 0.735, 0.320], eR: [-1, -0.3, 0.1], tr: { r: [1.28, 0.06, 0] }, hL: [0.175, 0.608, 0.068], tl: { r: [0.04, 1.08, 0] }, ...weht(0.28, 0.10) }],
      [0.53, 'h', { ...leib({ x: -0.014, y: -0.112, z: 0.110, Y: -1.05, L: 0.24, R: 0.10, d: -0.12 }), hR: [-0.330, 0.700, 0.095], eR: [-1, -0.3, -0.5], tr: { r: [1.62, -1.35, 0] }, hL: [0.140, 0.640, 0.130], tl: { r: [0.04, 0.86, 0] }, ...weht(0.16, 0.18) }],
      [0.75, '', { ...leib({ y: -0.072, z: 0.030, Y: -0.60, L: 0.18 }), hR: [-0.235, 0.660, 0.130], tr: { r: [0.98, -0.40, 0] }, hL: [0.090, 0.655, 0.180], tl: { r: [0.04, 0.48, 0] } }],
    ], tr(0.170));
    // Stich ueber den Schildrand: tief in den Ausfall, der Arm wird lang, dann wird die Klinge herausgerissen
    schlag('kSchwertStich', T, h, H, [
      [0.14, 'h', { ...leib({ x: -0.020, y: -0.080, z: -0.095, Y: -1.06, L: 0.08, R: 0.06 }), hR: [-0.215, 0.690, -0.095], eR: [-1, 0.15, -0.7], tr: { r: [1.46, 1.02, 0] }, hL: [0.055, 0.720, 0.240], tl: { r: [0.0, 0.56, 0] }, ...weht(0.06, 0.08) }],
      [0.205, 'h', { ...leib({ x: -0.022, y: -0.088, z: -0.102, Y: -1.14, L: 0.08, R: 0.07 }), hR: [-0.215, 0.690, -0.112], eR: [-1, 0.15, -0.7], tr: { r: [1.46, 1.10, 0] }, hL: [0.055, 0.722, 0.240], tl: { r: [0.0, 0.60, 0] }, ...weht(0.06, 0.08) }],
      [0.32, 'x', { ...leib({ x: 0.006, y: -0.142, z: 0.180, Y: 0.36, L: 0.34 }), hR: [-0.050, 0.745, 0.330], eR: [-1, -0.2, -0.3], tr: { r: [1.24, -0.38, 0] }, hL: [0.165, 0.635, 0.085], tl: { r: [0.02, 0.92, 0] }, ...weht(0.42, 0) }],
      [0.42, 'h', { ...leib({ x: 0.006, y: -0.150, z: 0.194, Y: 0.42, L: 0.37 }), hR: [-0.052, 0.742, 0.326], eR: [-1, -0.2, -0.3], tr: { r: [1.21, -0.44, 0] }, hL: [0.168, 0.632, 0.075], tl: { r: [0.02, 0.96, 0] }, ...weht(0.24, 0) }],
      [0.60, '', { ...leib({ x: -0.006, y: -0.092, z: 0.030, Y: -0.66, L: 0.14 }), hR: [-0.205, 0.690, 0.020], eR: [-1, 0, -0.6], tr: { r: [1.36, 0.60, 0] }, hL: [0.080, 0.700, 0.215], tl: { r: [0.02, 0.50, 0] }, ...weht(0.05, 0) }],
      [0.78, '', { ...leib({ y: -0.060, z: 0.000, Y: -0.46, L: 0.14 }), hR: [-0.170, 0.690, 0.105], tr: { r: [0.86, 0.24, 0] } }],
    ], { tritte: schritte(H, 0.250, 0.92, [0.12, 0.30, 0.50, 0.80]) });
    // Klinge auf Klinge: Die Schneiden treffen sich ueber den Schilden, federn hoch und gleiten auseinander
    { const c = CLIPS.kSchwertZorn, sm = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; CLIPS.kSchwertBindung = { ...c, id: 'kSchwertBindung', f: (p, u) => { c.f(p, u); const r = sm(u, 0.17, 0.32) * (1 - sm(u, 0.32, 0.46)), l = sm(u, 0.32, 0.365) * (1 - sm(u, 0.42, 0.64)); p.hR[0] -= 0.02 * r + 0.03 * l; p.hR[1] += 0.115 * r + 0.080 * l; p.hR[2] += 0.095 * r - 0.04 * l; p.tr.r[0] -= 0.16 * r + 1.00 * l; p.tr.r[1] -= 0.25 * r + 0.45 * l; } }; }
    CLIPS.slashStep = { ...CLIPS.kSchwertSchritt, id: 'slashStep' }; CLIPS.slashBind = { ...CLIPS.kSchwertBindung, id: 'slashBind' };
  }
  // ==================== Kolbentraeger, 1,1 s, Aufprall 0,50 s ====================
  { const H = hutVon('gKolben'), T = 1.1, h = 0.45, tr = v => ({ tritte: schritte(H, v, 0.80, [0.24, 0.42, 0.68, 0.92], 0.060) });
    // Von oben: aufgerichtet auf die Ballen, der Kolben haengt im Nacken, dann faellt der ganze Mann hinterher und prallt ab
    schlag('kKolbenOben', T, h, H, [
      [0.20, 'h', { ...leib({ x: -0.014, y: -0.030, z: -0.070, Y: -0.72, L: -0.34, R: 0.06, b: 0.05 }), hR: [-0.165, 0.985, -0.060], eR: [-1, 0.15, 0.10], tr: { r: [-1.02, 0, 0.18] }, hL: [0.070, 0.755, 0.245], tl: { r: [-0.10, 0.44, 0] }, ...weht(0.04) }],
      [0.31, 'h', { ...leib({ x: -0.014, y: -0.022, z: -0.082, Y: -0.80, L: -0.44, R: 0.07, b: 0.05 }), hR: [-0.160, 0.995, -0.092], eR: [-1, 0.15, 0.10], tr: { r: [-1.36, 0, 0.18] }, hL: [0.065, 0.765, 0.245], tl: { r: [-0.14, 0.46, 0] }, ...weht(0.04) }],
      [0.445, 'x', { ...leib({ x: 0.008, y: -0.160, z: 0.140, Y: 0.14, L: 0.66 }), hR: [-0.060, 0.700, 0.300], eR: [-1, -0.3, -0.1], tr: { r: [1.12, 0.02, 0] }, hL: [0.150, 0.640, 0.105], tl: { r: [0.04, 0.80, 0] }, ...weht(0.55) }],
      [0.50, 'h', { ...leib({ x: 0.008, y: -0.172, z: 0.150, Y: 0.16, L: 0.70 }), hR: [-0.064, 0.720, 0.285], eR: [-1, -0.3, -0.1], tr: { r: [0.82, 0.02, 0] }, hL: [0.152, 0.636, 0.098], tl: { r: [0.04, 0.82, 0] }, ...weht(0.36) }],
      [0.58, 'h', { ...leib({ x: 0.008, y: -0.170, z: 0.146, Y: 0.18, L: 0.72 }), hR: [-0.070, 0.680, 0.285], eR: [-1, -0.35, -0.1], tr: { r: [1.20, 0.06, 0] }, hL: [0.152, 0.636, 0.100], tl: { r: [0.04, 0.82, 0] }, ...weht(0.20) }],
      [0.78, '', { ...leib({ y: -0.080, z: 0.040, Y: -0.18, L: 0.32 }), hR: [-0.145, 0.650, 0.190], tr: { r: [0.92, 0.10, 0] }, hL: [0.095, 0.650, 0.175], tl: { r: [0.04, 0.44, 0] } }],
    ], tr(0.180));
    // Quer: weit hinten geholt, waagerecht um den Koerper, der Schwung dreht den Mann mit
    schlag('kKolbenQuer', T, h, H, [
      [0.20, 'h', { ...leib({ x: -0.024, y: -0.088, z: -0.080, Y: -1.24, L: 0.06, R: 0.12 }), hR: [-0.330, 0.740, 0.000], eR: [-1, -0.1, -0.5], tr: { r: [1.30, -2.10, 0] }, hL: [0.070, 0.705, 0.240], tl: { r: [0.02, 0.84, 0] }, ...weht(0.08, 0.14) }],
      [0.31, 'h', { ...leib({ x: -0.026, y: -0.100, z: -0.090, Y: -1.42, L: 0.07, R: 0.14 }), hR: [-0.325, 0.745, -0.028], eR: [-1, -0.1, -0.5], tr: { r: [1.30, -2.46, 0] }, hL: [0.065, 0.705, 0.240], tl: { r: [0.02, 0.92, 0] }, ...weht(0.08, 0.14) }],
      [0.445, 'x', { ...leib({ y: -0.128, z: 0.135, Y: 0.14, L: 0.36 }), hR: [-0.105, 0.740, 0.270], eR: [-1, -0.25, -0.1], tr: { r: [1.30, -0.12, 0] }, hL: [0.178, 0.636, 0.080], tl: { r: [0.02, 0.92, 0] }, ...weht(0.40, -0.10) }],
      [0.505, 'h', { ...leib({ y: -0.132, z: 0.142, Y: 0.22, L: 0.38 }), hR: [-0.100, 0.738, 0.268], eR: [-1, -0.25, -0.1], tr: { r: [1.30, -0.10, 0] }, hL: [0.180, 0.634, 0.075], tl: { r: [0.02, 0.94, 0] }, ...weht(0.30, -0.12) }],
      [0.645, 'h', { ...leib({ x: 0.022, y: -0.124, z: 0.110, Y: 1.12, L: 0.32, R: -0.12, d: 0.24 }), hR: [0.050, 0.700, 0.205], eR: [-0.9, -0.3, 0.6], tr: { r: [1.50, 1.62, 0] }, hL: [0.190, 0.640, 0.010], tl: { r: [0.02, 1.04, 0] }, ...weht(0.16, -0.22) }],
      [0.82, '', { ...leib({ y: -0.076, z: 0.036, Y: 0.10, L: 0.24 }), hR: [-0.125, 0.670, 0.200], tr: { r: [1.00, 0.52, 0] }, hL: [0.120, 0.648, 0.160], tl: { r: [0.04, 0.50, 0] } }],
    ], tr(0.180));
  }
  // ==================== Spiessknecht, 0,95 s, Aufprall 0,30 s ====================
  { const H = hutVon('gSpiess'), T = 0.95, h = 0.33, tr = (v, r = 0.85) => ({ tritte: schritte(H, v, r, [0.11, 0.30, 0.54, 0.84], 0.052) });
    // Unterhand aus der Huefte: der Schaft laeuft gerade nach hinten und schiesst vor, der Mann folgt bis in den tiefen Ausfall
    schlag('kSpiessMitte', T, h, H, [
      [0.13, 'h', { ...leib({ x: -0.014, y: -0.084, z: -0.105, Y: -0.98, L: 0.06, R: 0.04 }), hR: [-0.250, 0.640, -0.085], eR: [-1, 0, -0.8], tr: { r: [1.50, 0.05, 0] }, hL: [0.060, 0.715, 0.235], tl: { r: [0.0, 0.62, 0] }, ...weht(0.04) }],
      [0.200, 'h', { ...leib({ x: -0.014, y: -0.092, z: -0.112, Y: -1.06, L: 0.06, R: 0.05 }), hR: [-0.250, 0.640, -0.110], eR: [-1, 0, -0.8], tr: { r: [1.50, 0.05, 0] }, hL: [0.060, 0.716, 0.235], tl: { r: [0.0, 0.68, 0] }, ...weht(0.04) }],
      [0.32, 'x', { ...leib({ x: 0.004, y: -0.140, z: 0.170, Y: 0.30, L: 0.36 }), hR: [-0.130, 0.700, 0.290], eR: [-1, -0.3, -0.4], tr: { r: [1.52, 0.05, 0] }, hL: [0.160, 0.650, 0.090], tl: { r: [-0.04, 0.70, 0] }, ...weht(0.40) }],
      [0.41, 'h', { ...leib({ x: 0.004, y: -0.150, z: 0.184, Y: 0.34, L: 0.39 }), hR: [-0.132, 0.696, 0.286], eR: [-1, -0.3, -0.4], tr: { r: [1.55, 0.05, 0] }, hL: [0.162, 0.648, 0.082], tl: { r: [-0.04, 0.74, 0] }, ...weht(0.22) }],
      [0.58, '', { ...leib({ x: -0.008, y: -0.094, z: 0.020, Y: -0.76, L: 0.12 }), hR: [-0.248, 0.630, -0.030], tr: { r: [1.48, 0.06, 0] }, hL: [0.072, 0.690, 0.220], tl: { r: [0.02, 0.52, 0] }, ...weht(0.05) }],
      [0.78, '', { ...leib({ x: 0.002, y: -0.062, z: -0.010, Y: -0.58, L: 0.15 }), hR: [-0.240, 0.616, 0.006], tr: { r: [1.47, 0.07, 0] } }],
    ], tr(0.225));
    // Ueberhand: der Spiess steigt ueber den Helm und faellt von oben ueber den fremden Schild
    schlag('kSpiessHoch', T, h, H, [
      [0.14, 'h', { ...leib({ x: -0.012, y: -0.040, z: -0.080, Y: -0.84, L: -0.16, R: 0.05 }), hR: [-0.215, 0.955, -0.040], eR: [-1, 0.25, -0.4], tr: { r: [1.46, 0.05, 0] }, hL: [0.060, 0.715, 0.235], tl: { r: [0.0, 0.54, 0] }, ...weht(0.04) }],
      [0.205, 'h', { ...leib({ x: -0.012, y: -0.040, z: -0.090, Y: -0.92, L: -0.20, R: 0.05 }), hR: [-0.215, 0.965, -0.070], eR: [-1, 0.25, -0.4], tr: { r: [1.50, 0.05, 0] }, hL: [0.060, 0.718, 0.235], tl: { r: [0.0, 0.60, 0] }, ...weht(0.04) }],
      [0.32, 'x', { ...leib({ x: 0.006, y: -0.128, z: 0.150, Y: 0.30, L: 0.44 }), hR: [-0.085, 0.850, 0.265], eR: [-1, 0.1, -0.1], tr: { r: [1.94, 0.02, 0] }, hL: [0.165, 0.645, 0.085], tl: { r: [-0.04, 0.76, 0] }, ...weht(0.44) }],
      [0.41, 'h', { ...leib({ x: 0.006, y: -0.138, z: 0.162, Y: 0.34, L: 0.49 }), hR: [-0.088, 0.835, 0.262], eR: [-1, 0.1, -0.1], tr: { r: [2.00, 0.02, 0] }, hL: [0.166, 0.643, 0.078], tl: { r: [-0.04, 0.80, 0] }, ...weht(0.24) }],
      [0.58, '', { ...leib({ x: -0.006, y: -0.066, z: 0.010, Y: -0.60, L: 0.06 }), hR: [-0.235, 0.860, 0.010], eR: [-1, 0.1, -0.5], tr: { r: [1.62, 0.05, 0] }, hL: [0.078, 0.690, 0.215], tl: { r: [0.02, 0.50, 0] }, ...weht(0.06) }],
      [0.80, '', { ...leib({ x: 0.003, y: -0.056, z: -0.004, Y: -0.54, L: 0.15 }), hR: [-0.240, 0.665, 0.014], tr: { r: [1.48, 0.07, 0] } }],
    ], tr(0.205));
    // Tief: hinter dem Schild in die Knie, die Spitze sucht unter dem Schildrand die Beine
    schlag('kSpiessTief', T, h, H, [
      [0.13, 'h', { ...leib({ x: -0.014, y: -0.120, z: -0.095, Y: -0.90, L: 0.22, R: 0.05 }), hR: [-0.255, 0.660, -0.080], eR: [-1, 0.1, -0.8], tr: { r: [1.56, 0.05, 0] }, hL: [0.050, 0.760, 0.225], tl: { r: [-0.12, 0.54, 0] }, ...weht(0.06) }],
      [0.200, 'h', { ...leib({ x: -0.014, y: -0.134, z: -0.102, Y: -0.98, L: 0.24, R: 0.06 }), hR: [-0.255, 0.660, -0.104], eR: [-1, 0.1, -0.8], tr: { r: [1.58, 0.05, 0] }, hL: [0.050, 0.765, 0.225], tl: { r: [-0.14, 0.58, 0] }, ...weht(0.06) }],
      [0.32, 'x', { ...leib({ x: 0.004, y: -0.188, z: 0.165, Y: 0.26, L: 0.56 }), hR: [-0.140, 0.660, 0.285], eR: [-1, -0.2, -0.4], tr: { r: [1.72, 0.05, 0] }, hL: [0.110, 0.735, 0.185], tl: { r: [-0.35, 0.50, 0] }, ...weht(0.40) }],
      [0.41, 'h', { ...leib({ x: 0.004, y: -0.198, z: 0.178, Y: 0.30, L: 0.60 }), hR: [-0.142, 0.655, 0.282], eR: [-1, -0.2, -0.4], tr: { r: [1.76, 0.05, 0] }, hL: [0.110, 0.735, 0.180], tl: { r: [-0.38, 0.52, 0] }, ...weht(0.22) }],
      [0.60, '', { ...leib({ x: -0.008, y: -0.124, z: 0.015, Y: -0.70, L: 0.26 }), hR: [-0.250, 0.640, -0.030], tr: { r: [1.54, 0.06, 0] }, hL: [0.060, 0.725, 0.215], tl: { r: [-0.08, 0.50, 0] } }],
      [0.80, '', { ...leib({ x: 0.002, y: -0.072, z: -0.006, Y: -0.56, L: 0.17 }), hR: [-0.240, 0.618, 0.008], tr: { r: [1.48, 0.07, 0] } }],
    ], tr(0.225, 0.95));
  }
  // ==================== Langspiesser, 1,2 s, Aufprall 0,42 s ====================
  { const H = hutVon('gPike'), T = 1.2, h = 0.35, tr = v => ({ tritte: schritte(H, v, 0.85, [0.15, 0.32, 0.56, 0.86], 0.050) }), schaft = (x, y, z, neig, gier = 0.10, e = 0) => ({ tr: { at: [x, y, z, 1], r: [PI / 2 + neig, gier, 0, 0], gR: -0.42 + e, gL: -0.115 + e } });
    schlag('kPikeMitte', T, h, H, [
      [0.15, 'h', { ...leib({ x: -0.010, y: -0.098, z: -0.110, Y: -1.16, L: 0.04, R: 0.04 }), ...schaft(-0.110, 0.628, 0.150, -0.12), ...weht(0.05) }],
      [0.235, 'h', { ...leib({ x: -0.010, y: -0.106, z: -0.120, Y: -1.22, L: 0.04, R: 0.05 }), ...schaft(-0.112, 0.630, 0.125, -0.11), ...weht(0.05) }],
      [0.35, 'x', { ...leib({ x: 0.004, y: -0.140, z: 0.150, Y: -0.42, L: 0.38 }), ...schaft(-0.090, 0.625, 0.545, -0.02), ...weht(0.38) }],
      [0.44, 'h', { ...leib({ x: 0.004, y: -0.150, z: 0.162, Y: -0.38, L: 0.41 }), ...schaft(-0.090, 0.616, 0.555, 0.00), ...weht(0.22) }],
      [0.62, '', { ...leib({ x: -0.006, y: -0.104, z: 0.000, Y: -1.02, L: 0.10 }), ...schaft(-0.106, 0.624, 0.225, -0.14), ...weht(0.05) }],
      [0.82, '', { ...leib({ x: 0.000, y: -0.076, z: -0.014, Y: -0.94, L: 0.16 }), ...schaft(-0.095, 0.627, 0.280, -0.19, 0.15) }],
    ], tr(0.200));
    // Von oben: Schaftende ueber die Schulter, die Spitze faellt ein
    schlag('kPikeHoch', T, h, H, [
      [0.15, 'h', { ...leib({ x: -0.008, y: -0.062, z: -0.080, Y: -0.92, L: -0.10, R: 0.04 }), ...schaft(-0.125, 0.840, 0.200, 0.02), eR: [-1, 0.4, -0.5], eL: [0.7, -0.8, 0.3], ...weht(0.05) }],
      [0.235, 'h', { ...leib({ x: -0.008, y: -0.062, z: -0.090, Y: -0.98, L: -0.12, R: 0.05 }), ...schaft(-0.126, 0.850, 0.175, 0.05), eR: [-1, 0.4, -0.5], eL: [0.7, -0.8, 0.3], ...weht(0.05) }],
      [0.35, 'x', { ...leib({ x: 0.004, y: -0.128, z: 0.135, Y: -0.30, L: 0.44 }), ...schaft(-0.085, 0.715, 0.530, 0.20), eR: [-1, 0.2, -0.3], ...weht(0.40) }],
      [0.44, 'h', { ...leib({ x: 0.004, y: -0.138, z: 0.146, Y: -0.26, L: 0.48 }), ...schaft(-0.085, 0.700, 0.535, 0.23), eR: [-1, 0.2, -0.3], ...weht(0.24) }],
      [0.62, '', { ...leib({ x: -0.004, y: -0.080, z: 0.000, Y: -0.84, L: 0.06 }), ...schaft(-0.110, 0.735, 0.250, -0.02), eR: [-1, 0.2, -0.6], ...weht(0.06) }],
      [0.82, '', { ...leib({ x: 0.000, y: -0.074, z: -0.012, Y: -0.92, L: 0.15 }), ...schaft(-0.096, 0.640, 0.280, -0.17, 0.15) }],
    ], tr(0.180));
  }
  // ==================== Axtkaempfer, 1,2 s, Aufprall 0,50 s ====================
  { const H = hutVon('gAxt', 1), T = 1.2, h = 0.42, tr = v => ({ tritte: schritte(H, v, 0.85, [0.22, 0.39, 0.70, 0.93], 0.060), n: 32 });
    // Scheitelhieb: beide Faeuste ueber dem Kopf, der Ruecken biegt sich durch, dann kommt alles auf einmal herunter
    schlag('kAxtOben', T, h, H, [
      [0.20, 'h', { ...leib({ x: -0.010, y: -0.030, z: -0.070, Y: -0.44, L: -0.40, R: 0.04, b: 0.05 }), tr: { at: [-0.030, 0.960, 0.040], r: [-0.85, 0, 0.16], gR: 0.12, gL: -0.13 }, eR: [-1, 0.2, 0.2], eL: [1, 0, 0.3], ...weht(0.04) }],
      [0.30, 'h', { ...leib({ x: -0.010, y: -0.024, z: -0.082, Y: -0.48, L: -0.50, R: 0.05, b: 0.05 }), tr: { at: [-0.030, 0.978, 0.008], r: [-1.22, 0, 0.16], gR: 0.13, gL: -0.13 }, eR: [-1, 0.2, 0.2], eL: [1, 0, 0.3], ...weht(0.04) }],
      [0.415, 'x', { ...leib({ x: 0.006, y: -0.168, z: 0.140, Y: 0.04, L: 0.78 }), tr: { at: [0.004, 0.650, 0.275], r: [0.98, 0, 0], gR: 0.03, gL: -0.13 }, eR: [-1, -0.5, -0.1], eL: [1, -0.5, -0.1], ...weht(0.55) }],
      [0.49, 'h', { ...leib({ x: 0.006, y: -0.182, z: 0.152, Y: 0.05, L: 0.86 }), tr: { at: [0.004, 0.640, 0.270], r: [1.04, 0, 0], gR: 0.03, gL: -0.13 }, eR: [-1, -0.5, -0.1], eL: [1, -0.5, -0.1], ...weht(0.30) }],
      [0.62, 'h', { ...leib({ x: 0.004, y: -0.150, z: 0.120, Y: 0.02, L: 0.70 }), tr: { at: [0.006, 0.640, 0.262], r: [0.78, 0, -0.06], gR: 0.03, gL: -0.13 }, ...weht(0.12) }],
      [0.82, '', { ...leib({ y: -0.078, z: 0.036, Y: -0.24, L: 0.32 }), tr: { at: [-0.030, 0.640, 0.225], r: [0.40, -0.02, 0.10], gR: 0.05, gL: -0.12 } }],
    ], { ...tr(0.170), nach: (p, u) => { p.tr.r[0] += 0.12 * nach(u, 0.49, 5, 10); } });
    // Rundhieb: von weit hinten rechts waagerecht herum, das Blatt zieht den Mann nach links
    schlag('kAxtRund', T, h, H, [
      [0.20, 'h', { ...leib({ x: -0.024, y: -0.082, z: -0.075, Y: -1.24, L: 0.02, R: 0.12 }), tr: { at: [-0.150, 0.745, 0.105], r: [0.30, -0.6, 1.30], gR: 0.10, gL: -0.13 }, eR: [-1, 0, -0.3], eL: [0.6, -0.8, 0.3], ...weht(0.08, 0.14) }],
      [0.30, 'h', { ...leib({ x: -0.026, y: -0.094, z: -0.085, Y: -1.42, L: 0.03, R: 0.14 }), tr: { at: [-0.155, 0.752, 0.092], r: [0.30, -0.9, 1.44], gR: 0.11, gL: -0.13 }, eR: [-1, 0, -0.3], eL: [0.6, -0.8, 0.3], ...weht(0.08, 0.14) }],
      [0.415, 'x', { ...leib({ y: -0.126, z: 0.135, Y: 0.06, L: 0.38 }), tr: { at: [0.004, 0.690, 0.285], r: [1.22, 0.04, 0.20], gR: 0.05, gL: -0.13 }, eR: [-1, -0.4, -0.1], eL: [1, -0.6, -0.1], ...weht(0.40, -0.08) }],
      [0.475, 'h', { ...leib({ y: -0.132, z: 0.142, Y: 0.16, L: 0.40 }), tr: { at: [0.012, 0.684, 0.284], r: [1.28, 0.12, 0.10], gR: 0.05, gL: -0.13 }, eR: [-1, -0.4, -0.1], eL: [1, -0.6, -0.1], ...weht(0.30, -0.10) }],
      [0.63, 'h', { ...leib({ x: 0.024, y: -0.128, z: 0.108, Y: 1.06, L: 0.40, R: -0.14, d: 0.26 }), tr: { at: [0.115, 0.640, 0.200], r: [1.70, 1.35, 0], gR: 0.03, gL: -0.13 }, eR: [-0.9, -0.4, 0.4], eL: [1, -0.6, -0.5], ...weht(0.16, -0.22) }],
      [0.83, '', { ...leib({ y: -0.080, z: 0.036, Y: 0.04, L: 0.26 }), tr: { at: [0.030, 0.640, 0.215], r: [0.80, 0.40, 0.06], gR: 0.05, gL: -0.12 } }],
    ], tr(0.170));
  }
  // ==================== Bauernaufgebot, 1,1 s, Aufprall 0,50 s ====================
  { const H = hutVon('gGabel', 1), T = 1.1, h = 0.45, tr = v => ({ tritte: schritte(H, v, 0.80, [0.24, 0.42, 0.66, 0.92], 0.060) });
    // Wie auf der Tenne: die Gabel ueber den Kopf und mit dem ganzen Leib hinunter
    schlag('kGabelOben', T, h, H, [
      [0.20, 'h', { ...leib({ x: -0.010, y: -0.036, z: -0.070, Y: -0.50, L: -0.36, R: 0.04, b: 0.05 }), tr: { at: [-0.040, 0.980, 0.060], r: [-0.60, 0.05, 0.10], gR: -0.20, gL: 0.04 }, eR: [-1, 0.2, 0.3], eL: [1, 0.1, 0.2], ...weht(0.04) }],
      [0.32, 'h', { ...leib({ x: -0.010, y: -0.030, z: -0.082, Y: -0.54, L: -0.46, R: 0.05, b: 0.05 }), tr: { at: [-0.040, 0.995, 0.030], r: [-0.94, 0.05, 0.10], gR: -0.20, gL: 0.04 }, eR: [-1, 0.2, 0.3], eL: [1, 0.1, 0.2], ...weht(0.04) }],
      [0.445, 'x', { ...leib({ x: 0.006, y: -0.158, z: 0.130, Y: -0.10, L: 0.70 }), tr: { at: [-0.030, 0.690, 0.300], r: [0.88, 0.05, 0], gR: -0.28, gL: -0.02 }, eR: [-1, -0.3, -0.4], eL: [1, -0.6, 0], ...weht(0.5) }],
      [0.53, 'h', { ...leib({ x: 0.006, y: -0.170, z: 0.140, Y: -0.08, L: 0.76 }), tr: { at: [-0.030, 0.680, 0.296], r: [0.94, 0.05, 0], gR: -0.28, gL: -0.02 }, eR: [-1, -0.3, -0.4], eL: [1, -0.6, 0], ...weht(0.24) }],
      [0.80, '', { ...leib({ x: 0, y: -0.082, z: 0.036, Y: -0.48, L: 0.30 }), tr: { at: [-0.062, 0.655, 0.255], r: [1.10, 0.30, 0], gR: -0.31, gL: -0.04 } }],
    ], tr(0.170));
    // Zustechen: die Gabel weit zurueck, dann mit einem langen Schritt hinein
    schlag('kGabelStich', T, h, hutVon('gGabel'), [
      [0.20, 'h', { ...leib({ x: -0.014, y: -0.092, z: -0.110, Y: -1.04, L: 0.06, R: 0.04 }), tr: { at: [-0.110, 0.640, 0.075, 1], r: [1.50, 0.12, 0, 0], gR: -0.32, gL: -0.046 }, ...weht(0.05) }],
      [0.32, 'h', { ...leib({ x: -0.014, y: -0.102, z: -0.120, Y: -1.12, L: 0.06, R: 0.05 }), tr: { at: [-0.112, 0.640, 0.045, 1], r: [1.51, 0.12, 0, 0], gR: -0.32, gL: -0.046 }, ...weht(0.05) }],
      [0.445, 'x', { ...leib({ x: 0.004, y: -0.146, z: 0.165, Y: -0.20, L: 0.40 }), tr: { at: [-0.080, 0.610, 0.500, 1], r: [1.52, 0.06, 0, 0], gR: -0.32, gL: -0.046 }, ...weht(0.40) }],
      [0.54, 'h', { ...leib({ x: 0.004, y: -0.156, z: 0.178, Y: -0.16, L: 0.43 }), tr: { at: [-0.080, 0.602, 0.508, 1], r: [1.55, 0.06, 0, 0], gR: -0.32, gL: -0.046 }, ...weht(0.22) }],
      [0.76, '', { ...leib({ x: -0.004, y: -0.088, z: 0.010, Y: -0.86, L: 0.14 }), tr: { at: [-0.098, 0.620, 0.180, 1], r: [1.44, 0.20, 0, 0], gR: -0.32, gL: -0.046 } }],
    ], tr(0.210));
  }
}
// Zuordnung je Truppe. Eine Liste = Fassungen, zwischen denen die Figur nach ihrem Zufallswert waehlt
const alle = (a, b, c) => ({ slash: a, stab: a, smash: a, hew: a, hew2: b, feat: a, slash2: b, slash3: c || b, smash2: b });
export const SCHLAG = {
  swordsman: { ...alle(['kSchwertZorn', 'kSchwertQuer'], 'kSchwertRueck', 'kSchwertStich'), stab: 'kSchwertStich' },
  maceman: alle('kKolbenOben', 'kKolbenQuer'), spearman: alle('kSpiessMitte', 'kSpiessHoch', 'kSpiessTief'), pikeman: alle('kPikeMitte', 'kPikeHoch', 'kPikeMitte'),
  halberdier: alle(['kAxtOben', 'kAxtRund'], 'kPikeMitte', 'kAxtRund'),
  lightcav: { slash: 'slashKn', slash2: 'iRitter', slash3: 'hRitter', smash: 'hRitter', smash2: 'slashKn', stab: 'stabKn', hew: 'hRitter', hew2: 'iRitter', feat: 'hRitter', throw: 'stabKn' },
  axeman: alle('kAxtOben', 'kAxtRund'), militia: alle('kGabelOben', 'kGabelStich'),
};
hiebe();
