// Tiere: Masse, Gelenke und Koerperbau je Art. Fellfarben und Flecken wechseln je Tier (Paletten in skin.js).
import { LAY, lin, CLS, TAU } from './mesh.js';
import { CZ, RW, SPUR } from './karrenrad.js';
import { NB } from './rig.js';
import { Q, bakeBeast } from './fauna.js';
import { RIDE } from './clips.js';
import { J as ROSSJ, STAND, GANG, leer, loese } from './pferd.js';
import { rossnetz } from './pferd-netz.js';
import { KUH, OCHSE, rind } from './rind.js';
import { HIRSCHKUH, HIRSCH } from './hirsch.js';
import { SCHAF, SCHWEIN } from './kleinvieh.js';
import { WOLF, HUND, DACKEL, KATZE, RATTE } from './hunde.js';
import { tiernetz, gespann, vogelnetz } from './tier-netz.js';
import { gefiedert } from './tier-eigen.js';
import { cl, le, me, wo, shade, vec } from './body.js';
import { IRON, ASH, DARK, ROPE, barrel } from './props.js';
export { bakeBeast };

const PI = Math.PI, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min;
const flat = (hex, o) => ({ c: lin(hex), lay: LAY.PLAIN, us: 0.4, ...o }), hide = (cls, pat = 0, o) => ({ c: [1, 1, 1], cls, pat, lay: LAY.CLOTH, us: 0.5, ...o }), dark = flat('#1c1512');
// Roehre entlang z: Ringe [z, y, rx, ry, Gewicht fuer b2, Kontaktschatten, x]. Winkel 90 Grad = unten, 270 = oben
const tube = (m, R, o) => { m.push(); m.rotX(PI / 2); m.loft(R.map(([z, y, rx, ry = rx, w = 0, ao = 1, x = 0]) => [z, rx, ry, x, -y, w, ao]), { n: 8, crease: 1.3, ...o }); m.pop(); };
const zoom = (R, k) => R.map(r => [r[0] * k, r[1] * k, r[2] * k, (r[3] ?? r[2]) * k, r[4] || 0, r[5] ?? 1]);

// Vogelauge: kleine dunkle Kugel ohne Weiss
const eyes = (m, x, y, z, r) => { for (const e of [-1, 1]) m.ball(e * (x + r * 0.30), y, z, r * 0.42, r * 0.66, r * 0.66, { ...dark, n: 7, nv: 4 }); };

// ---------- Rind und Ochse ----------
// Gelenke, Loeser und Gangarten in rind.js, Netze mit vier Detailstufen in tier-netz.js. Fell und Hoerner je Tier in tier-fell.js
const rindvieh = (A, id, o) => ({ beast: 1, k: A.k, len: 0.36 * A.k, joints: A.J, feet: A.STAND, leer: A.leer, loese: A.loese, gang: A.GANG, wide: 0.160 * A.k, level: 0.45, tail: [0.02, 0], make: tiernetz(id, A.J), ...o });
// ---------- Schaf und Schwein ----------
// Gelenke und Gangarten in kleinvieh.js. Fell je Tier in tier-fell.js
const kleinvieh = (A, id, o) => ({ beast: 1, k: A.k, len: 0.24, joints: A.J, feet: A.STAND, leer: A.leer, loese: A.loese, gang: A.GANG, wide: 0.105, level: 0.6, tail: [0.05, 0], make: tiernetz(id, A.J), ...o });
// ---------- Pferd, Streitross ----------
// Gelenke, Loeser und Gangarten in pferd.js, Netz mit vier Detailstufen in pferd-netz.js. Freie Pferde haben nur ein Netz: 'horse#0'
const horse = war => ({ beast: 1, k: 1.12, len: 0.43, joints: ROSSJ, feet: STAND, leer, loese, gang: GANG, wide: 0.150, v: [1.2, 2.6, 3.4], level: 0.45, tail: [0.10, 0], vars: war ? 3 : 1, over: war ? { slash: { dur: RIDE.hit.dur, n: RIDE.hit.n }, fall: { dur: 1.15, n: RIDE.hit.n } } : null, make: (m, d) => rossnetz(war ? 'destrier#' + (m.vr || 0) : 'horse#0')(m) });

// ---------- Hirschkuh und Hirsch ----------
// Gelenke und Gangarten in hirsch.js, Netze in tier-netz.js
const rotwild = (A, id) => ({ beast: 1, k: A.k, len: 0.30 * A.k, joints: A.J, feet: A.STAND, leer: A.leer, loese: A.loese, gang: A.GANG, wide: 0.100 * A.k, v: [0.8, 2.4, 4.0], level: 0.45, tail: [0.05, 0], make: tiernetz(id, A.J) });

// ---------- Wolf, Hund, Dackel, Katze, Ratte ----------
// Gelenke und Gangarten in hunde.js
const raubtier = (A, id, v) => ({ beast: 1, k: A.k, len: 0.24 * A.k, joints: A.J, feet: A.STAND, leer: A.leer, loese: A.loese, gang: A.GANG, wide: 0.080 * A.k, v, level: 0.6, tail: [0.05, 0], dash: 1, make: tiernetz(id, A.J) });

// ---------- Voegel ----------
function rigB(k, bod, nek, hed, leg, wing, wing2, tail) { const J = Array.from({ length: NB }, () => [0, 0, 0]), s = v => v.map(q => q * k); J[Q.BOD] = J[Q.CHE] = s(bod); J[Q.NEK] = s(nek); J[Q.HED] = s(hed); J[Q.F1L] = s([leg[0], leg[1], leg[2]]); J[Q.F2L] = s([leg[0], 0.012, leg[2]]); J[Q.F1R] = s([-leg[0], leg[1], leg[2]]); J[Q.F2R] = s([-leg[0], 0.012, leg[2]]); J[Q.WL1] = s(wing); J[Q.WL2] = s(wing2); J[Q.WR1] = s([-wing[0], wing[1], wing[2]]); J[Q.WR2] = s([-wing2[0], wing2[1], wing2[2]]); J[Q.TA1] = s(tail); J[Q.TA2] = null; return J; }
// Fluegel ausgebreitet modelliert (Spannweite entlang x): innen Oberfluegel, aussen Schwungfedern
// Umriss des Oberfluegels: c Tiefe hinten, l vorn; am Bug gerundet
const arch = (c, l, tip) => [[[0, l * 0.35], [0, -c * 0.22], [0.05, -c * 0.55], [0.15, -c * 0.84], [0.45, -c], [0.45, l], [0.13, l * 1.15], [0.04, l * 0.9]], tip];
function wings(m, d, W, col, tip, th = 0.010) {
  const J = d.joints; for (const [s, a, b] of [[1, Q.WL1, Q.WL2], [-1, Q.WR1, Q.WR2]]) for (const [bn, P, o] of [[a, W[0], col], [b, W[1], tip]]) m.on(bn, m => { // die Handschwinge greift duenner in den Oberfluegel hinein, so flimmert die Naht nicht
    const hand = bn === b, x0 = hand ? min(...P.map(q => q[0])) + 1e-4 : -1, X = x => s * (x < x0 ? x - 0.016 : x) * d.k, up = th * d.k * (hand ? 0.72 : 1), dn = th * d.k * (hand ? 0.10 : 0.3), A = P.map(([x, z]) => vec(X(x), J[a][1] + up, z * d.k)), Bt = P.map(([x, z]) => vec(X(x), J[a][1] - dn, z * d.k)), n = P.length; // Reihenfolge gegen den Uhrzeigersinn von oben fuer links
    for (let i = 1; i < n - 1; i++) { if (s > 0) { m.tri3(A[0], A[i + 1], A[i], o); m.tri3(Bt[0], Bt[i], Bt[i + 1], shade(o, 0.85)); } else { m.tri3(A[0], A[i], A[i + 1], o); m.tri3(Bt[0], Bt[i + 1], Bt[i], shade(o, 0.85)); } }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (s > 0) m.quad(Bt[i], A[i], A[j], Bt[j], o); else m.quad(Bt[j], A[j], A[i], Bt[i], o); }
  }, true);
}
// Zwischenringe auf einer weichen Kurve durch die gegebenen Ringe, damit Rumpf und Hals rund laufen
const rund = R => R.flatMap((r, i) => { const n = R[i + 1]; if (!n) return [r]; const a = R[i - 1] || r, b = R[i + 2] || n; return [r, Array.from({ length: Math.max(r.length, n.length) }, (_, q) => { const v = x => x[q] ?? 0; return q === 0 || q > 2 ? (v(r) + v(n)) / 2 : max(0, (9 * (v(r) + v(n)) - v(a) - v(b)) / 16); })]; });
function bird(t) {
  const k = t.k, J = rigB(k, t.bod, t.nek, t.hed, t.leg, [t.r * 0.80, t.bod[1] + t.r * 0.28, t.bod[2] + t.wz], [t.r * 0.80 + t.span * 0.45, t.bod[1] + t.r * 0.28, t.bod[2] + t.wz], t.tail);
  return { beast: 1, bird: 1, k, len: 0.08, joints: J, feet: [[J[Q.F2L][0], 0.012 * k, J[Q.F2L][2], 0], [J[Q.F2R][0], 0.012 * k, J[Q.F2R][2], 0]], low: t.low * k, wide: t.r * 0.9 * k, s: t.s.map(v => v * k), v: t.v, muz: [0, t.bill * k], peck: t.peck, rest: t.rest, waddle: t.waddle, nod: t.nod, rage: t.rage, fly: t.fly, flap: t.flap, flyNeck: t.flyNeck, trail: t.trail || [-0.05 * k, -0.20 * k], level: t.level ?? 0.55, make: (m, d) => {
    const f = t.f, [_, by, bz] = t.bod; m.on(Q.BOD, m => { tube(m, zoom(rund(t.shell), k), { ...f, n: 14, crease: 1.5, paint: t.bodyPaint }); }, true);
    m.on(Q.NEK, m => m.loft(rund(t.neck).map(([y, r, z, w = 0]) => [y * k, r * k, r * k * (t.nq || 1.05), 0, z * k, w]), { ...(t.neckO || f), n: 11, b2: Q.HED, root: Q.BOD, cap: t.web ? 'tb' : 't', crease: 1.4, paint: t.neckPaint }), true);
    m.on(Q.HED, m => { m.scale(k); t.face(m); }); wings(m, d, t.wing.map(W => W.map(([x, z]) => [t.r * 0.80 + x * t.span, t.bod[2] + t.wz + z])), t.wf || f, t.wt || t.wf || f);
    m.on(Q.TA1, m => { m.scale(k); t.tailF(m); });
    for (const [a, b, s] of [[Q.F1L, Q.F2L, 1], [Q.F1R, Q.F2R, -1]]) { const x = s * t.leg[0], z = t.leg[2]; m.on(a, m => m.loft([[0.012, t.lt], [t.leg[1] * 0.55, t.lt], [t.leg[1] * 0.70, t.lt * (t.thigh || 2.4)], [t.leg[1] * 1.12, t.lt * (t.thigh || 2.4) * 1.5]].map(([y, r]) => [y * k, r * k, r * k, x * k, z * k]), { ...t.lo, n: 5, paint: i => i > 1 ? f : null }), true);
      m.on(b, m => { m.move(0, -0.012 * k, 0); m.scale(k); if (t.web) { const o = t.lo; m.tri3(vec(0, 0.012, -0.012), vec(-0.036, 0.003, 0.062), vec(0.036, 0.003, 0.062), o); m.tri3(vec(0, 0.012, -0.012), vec(0.036, 0.003, 0.062), vec(0.036, 0, 0.062), o); m.tri3(vec(0, 0.012, -0.012), vec(-0.036, 0, 0.062), vec(-0.036, 0.003, 0.062), o); } else for (const [dx, dz] of [[-0.55, 0.9], [0, 1], [0.55, 0.9], [0, -0.7]]) m.rod(0, 0.008, 0, dx * t.toe, 0.003, dz * t.toe, t.lt * 0.85, { ...t.lo, r1: t.lt * 0.4, n: 3 }); }); }
  } };
}
const beak = (m, y, z, L, r, o, drop = 0) => { m.push(); m.move(0, y, z); m.rotX(PI / 2); m.loft([[0, r, r * 0.8], [L * 0.5, r * 0.6, r * 0.5, 0, drop * 0.4], [L, 0, 0, 0, drop]], { ...o, n: 6 }); m.pop(); };
const HENF = hide(CLS.HEN), ORNG = flat('#9c6a34');
const chicken = () => bird({ k: 0.92, bod: [0, 0.140, 0], nek: [0, 0.165, 0.055], hed: [0, 0.245, 0.085], leg: [0.030, 0.090, 0.0], r: 0.068, span: 0.15, wz: 0.03, tail: [0, 0.165, -0.075], s: [0.045, 0.06, 0], v: [0.5, 1.4], low: 0.068, bill: 0.052, peck: [1.15, 0.42, 0.01], rest: [0.10, 0.6, 0.1], waddle: 0.4, nod: 0.45, f: HENF, lo: flat('#93793f'), lt: 0.0055, toe: 0.032,
  shell: [[-0.112, 0.165, 0, 0], [-0.095, 0.162, 0.034, 0.034], [-0.045, 0.145, 0.062, 0.060], [0.010, 0.136, 0.070, 0.068], [0.055, 0.142, 0.056, 0.058], [0.085, 0.155, 0.026, 0.028], [0.092, 0.158, 0, 0]], neck: [[0.140, 0.046, 0.048], [0.180, 0.036, 0.062], [0.220, 0.026, 0.078, 0.4], [0.246, 0.024, 0.084, 1]],
  face: m => { const red = flat('#7d261c'); m.ball(0, 0.012, 0.002, 0.028, 0.029, 0.031, { ...HENF, n: 12, nv: 8 }); beak(m, 0.010, 0.026, 0.026, 0.0095, ORNG, 0.004); eyes(m, 0.0205, 0.018, 0.013, 0.0075); for (const [z, r] of [[0.018, 0.010], [0.002, 0.0135], [-0.015, 0.011]]) m.ball(0, 0.041 + r * 0.3, z, 0.0055, r, r, { ...red, n: 5, nv: 3 }); m.ball(0, -0.014, 0.024, 0.007, 0.013, 0.007, { ...red, n: 5, nv: 3 }); },
  wing: arch(0.075, 0.018, [[0.45, 0.018], [0.45, -0.075], [0.85, -0.065], [1, -0.03], [0.85, 0.005]]), wt: hide(CLS.HEN, 0, { c: [0.72, 0.70, 0.68] }), tailF: m => { for (const [a, L] of [[0.75, 0.085], [1.05, 0.095], [0.42, 0.070]]) { m.push(); m.rotX(-(PI / 2 - a)); m.loft([[-0.02, 0.018, 0.010], [L * 0.6, 0.022, 0.008], [L, 0, 0]], { ...hide(CLS.HEN, 0, { c: [0.55, 0.52, 0.50] }), n: 5 }); m.pop(); } } });
const GW = flat('#c9c2b2', { lay: LAY.CLOTH }), GG = flat('#8d8676', { lay: LAY.CLOTH });
const goose = () => bird({ k: 1, bod: [0, 0.180, 0], nek: [0, 0.205, 0.095], hed: [0, 0.395, 0.125], leg: [0.036, 0.105, -0.005], r: 0.085, span: 0.32, wz: 0.045, tail: [0, 0.215, -0.135], s: [0.055, 0.075, 0.1], v: [0.55, 1.7, 3.2], low: 0.085, bill: 0.084, peck: [1.05, 0.25, 0.02], rest: [-1.20, 0.12, 0.35, 2.85, 0.035], waddle: 1.2, nod: 0.16, rage: 1, fly: 1.35, flap: 0.95, flyNeck: [1.05, 0, 0], trail: [0.092, -0.19], f: GW, lo: ORNG, lt: 0.0085, web: 1, thigh: 2.0,
  shell: [[-0.170, 0.215, 0, 0], [-0.150, 0.212, 0.038, 0.032], [-0.080, 0.190, 0.076, 0.070], [0.0, 0.172, 0.088, 0.084], [0.075, 0.178, 0.074, 0.076], [0.125, 0.192, 0.040, 0.044], [0.140, 0.196, 0, 0]], neck: [[0.140, 0.026, 0.062], [0.165, 0.056, 0.080], [0.225, 0.038, 0.105], [0.290, 0.025, 0.116], [0.360, 0.022, 0.120, 0.4], [0.400, 0.021, 0.124, 1]],
  face: m => { m.ball(0, 0.010, 0.010, 0.026, 0.028, 0.036, { ...GW, n: 12, nv: 8 }); beak(m, 0.004, 0.038, 0.046, 0.014, ORNG, 0.004); m.ball(0, 0.021, 0.042, 0.009, 0.008, 0.009, { ...ORNG, n: 5, nv: 3 }); eyes(m, 0.0195, 0.018, 0.022, 0.0075); for (const e of [-1, 1]) m.box(e * 0.018, 0.0265, 0.021, 0.010, 0.0035, 0.018, flat('#b4ac9b')); },
  wing: arch(0.115, 0.022, [[0.45, 0.022], [0.45, -0.115], [0.80, -0.105], [1, -0.055], [0.82, 0.0]]), wf: GW, wt: GG, tailF: m => { m.push(); m.rotX(-PI / 2 + 0.35); m.loft([[-0.03, 0.040, 0.020], [0.03, 0.036, 0.012], [0.075, 0.018, 0.005], [0.080, 0, 0]], { ...GW, n: 6 }); m.pop(); } });
const CB = flat('#0b0c12', { lay: LAY.CLOTH }), crow = () => bird({ k: 0.78, bod: [0, 0.105, 0], nek: [0, 0.125, 0.060], hed: [0, 0.170, 0.090], leg: [0.024, 0.070, 0.0], r: 0.054, span: 0.34, wz: 0.030, tail: [0, 0.115, -0.085], s: [0.036, 0.05, 0.1], v: [0.5, 1.2, 3.4], low: 0.056, bill: 0.078, peck: [1.05, 0.40, 0.01], rest: [0.35, 1.0, 0.2], waddle: 0.7, nod: 0.35, fly: 2.2, flap: 1.0, trail: [0.036, -0.085], f: CB, lo: dark, lt: 0.0055, toe: 0.028,
  shell: [[-0.105, 0.112, 0, 0], [-0.090, 0.112, 0.026, 0.022], [-0.040, 0.106, 0.050, 0.046], [0.010, 0.104, 0.056, 0.054], [0.055, 0.112, 0.044, 0.046], [0.085, 0.122, 0.018, 0.020], [0.090, 0.124, 0, 0]], neck: [[0.108, 0.038, 0.052], [0.140, 0.031, 0.072], [0.172, 0.026, 0.088, 1]],
  face: m => { m.ball(0, 0.008, 0.006, 0.027, 0.026, 0.031, { ...CB, n: 12, nv: 8 }); beak(m, 0.004, 0.030, 0.048, 0.0115, flat('#1d1b1c'), 0.006); for (const e of [-1, 1]) { m.ball(e * 0.0205, 0.014, 0.016, 0.005, 0.007, 0.007, { ...flat('#18171b'), n: 5, nv: 3 }); m.ball(e * 0.0235, 0.014, 0.018, 0.0035, 0.0045, 0.0045, { ...dark, n: 5, nv: 2 }); } },
  wing: arch(0.095, 0.025, [[0.45, 0.025], [0.45, -0.095], [0.75, -0.100], [0.98, -0.065], [1, -0.035], [0.8, 0.005]]), wt: flat('#08090e', { lay: LAY.CLOTH }), tailF: m => { m.push(); m.rotX(-PI / 2 - 0.05); m.loft([[-0.03, 0.024, 0.012], [0.05, 0.030, 0.007], [0.095, 0.038, 0.004], [0.098, 0, 0]], { ...CB, n: 6 }); m.pop(); } });
const HG = flat('#6f7a80', { lay: LAY.CLOTH }), HD = flat('#262b31'), heron = () => bird({ k: 1, bod: [0, 0.335, 0], nek: [0, 0.355, 0.075], hed: [0, 0.545, 0.110], leg: [0.026, 0.285, 0.005], r: 0.062, span: 0.48, wz: 0.035, tail: [0, 0.325, -0.125], s: [0.085, 0.12, 0.1], v: [0.35, 1.3, 2.8], low: 0.075, bill: 0.143, peck: [1.20, 0.62, 0.03], rest: [0.75, 0.0, -0.5], waddle: 0.15, nod: 0.22, fly: 2.0, flap: 1.5, flyNeck: [0.62, 0, 0], trail: [0.255, -0.31], f: HG, lo: flat('#857548'), lt: 0.0068, toe: 0.050, thigh: 1.7,
  shell: [[-0.150, 0.318, 0, 0], [-0.135, 0.320, 0.024, 0.022], [-0.070, 0.330, 0.055, 0.052], [0.0, 0.336, 0.064, 0.064], [0.060, 0.348, 0.050, 0.056], [0.100, 0.362, 0.022, 0.026], [0.108, 0.364, 0, 0]], neckO: flat('#b9bab2', { lay: LAY.CLOTH }), neckPaint: (i, j, a) => sin(a) > 0.7 ? HD : null, neck: [[0.335, 0.034, 0.066], [0.385, 0.024, 0.098], [0.435, 0.018, 0.098], [0.490, 0.016, 0.086], [0.540, 0.016, 0.100, 0.6], [0.560, 0.016, 0.110, 1]],
  face: m => { const w = flat('#c2c2b8'); m.ball(0, 0.006, 0.012, 0.0195, 0.020, 0.034, { ...w, n: 12, nv: 8 }); beak(m, 0.002, 0.038, 0.105, 0.0105, flat('#94803f'), 0.0); eyes(m, 0.0155, 0.011, 0.022, 0.0062); for (const e of [-1, 1]) m.rod(e * 0.012, 0.018, 0.020, e * 0.010, 0.012, -0.095, 0.0055, { ...HD, r1: 0.0015, n: 4 }); },
  wing: arch(0.130, 0.030, [[0.45, 0.030], [0.45, -0.130], [0.78, -0.120], [1, -0.060], [0.82, 0.012]]), wt: HD, tailF: m => { m.push(); m.rotX(-PI / 2 - 0.12); m.loft([[-0.02, 0.024, 0.012], [0.06, 0.026, 0.006], [0.063, 0, 0]], { ...HG, n: 6 }); m.pop(); } });

// ---------- Ochsenkarren: Zugtier, Joch, zweiraedriger Karren (Raeder drehen mit), Fuhrmann als Zweitfigur ----------
const SPOKES = 10;
function oxcart() {
  const A = rind(OCHSE.k, [RW, CZ]), d = rindvieh(A, 'ox', { v: [1.35, 1.9, 2.6] }), mk = d.make; d.len = 0.85; d.oz = 0; d.more = ['cartman']; d.cargo = CARGO; d.only = ['idle', 'walk', 'fall', 'dead'];
  d.after = (_, put) => { for (const b of [Q.CRT, Q.RAD, Q.RAD2]) put(b, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, RW, CZ]); };
  d.make = (m, q) => { mk(m, q); cartMesh(m); }; gespann('oxcart', 'ox', A.J, cartMesh); return d;
}
// Derselbe Karren abgestellt, ohne Ochse, die Deichsel auf einer Stütze (js/render/fuhrmann.js)
function karren() { const d = oxcart(); d.more = d.cargo = undefined; d.only = ['idle']; d.make = m => { cartMesh(m); m.on(Q.CRT, m => { const o = wo('#6d4e33'); m.rod(0, 0.735, CZ + 1.40, 0, 0, CZ + 1.50, 0.017, { ...o, n: 5 }); }, true); }; return d; }
function cartMesh(m) {
  const w = wo('#9a7446'), dk = wo('#6d4e33'), P = { ...w, lay: LAY.PLANKS, us: 0.6 }, X = 0.215; m.on(Q.CRT, m => {
    m.rod(-0.36, RW, CZ, 0.36, RW, CZ, 0.026, { ...dk, n: 6 }); m.box(0, RW + 0.025, CZ + 0.02, 0.50, 0.030, 0.92, P);
    for (const s of [-1, 1]) { m.box(s * 0.255, RW + 0.05, CZ + 0.02, 0.022, 0.155, 0.92, P); for (const z of [-0.40, 0, 0.40]) m.box(s * 0.272, RW + 0.02, CZ + 0.02 + z, 0.022, 0.215, 0.035, dk); m.rod(s * X, RW + 0.01, CZ + 0.42, s * X, 0.600, CZ + 1.44, 0.019, { ...dk, n: 5 }); } // Bordwaende und Deichseln
    m.box(0, RW + 0.05, CZ - 0.43, 0.49, 0.125, 0.022, P); m.box(0, RW + 0.05, CZ + 0.47, 0.49, 0.075, 0.022, P); m.box(0, RW + 0.105, CZ + 0.50, 0.46, 0.028, 0.15, w); for (const s of [-1, 1]) m.box(s * 0.20, RW + 0.02, CZ + 0.52, 0.03, 0.085, 0.10, dk);
    m.rod(-X - 0.03, 0.735, CZ + 1.42, X + 0.03, 0.735, CZ + 1.42, 0.028, { ...dk, n: 6 }); for (const s of [-1, 1]) m.rod(s * X, 0.585, CZ + 1.42, s * X, 0.765, CZ + 1.42, 0.014, { ...dk, n: 5 }); }, true);
  for (const s of [-1, 1]) m.on(s > 0 ? Q.RAD : Q.RAD2, m => {
    const x = s * SPUR, n = SPOKES * 2, ro = RW, ri = 0.252, P3 = (r, t, e) => vec(x + e * 0.022, RW + sin(t) * r, CZ + cos(t) * r);
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU; m.quad(P3(ro, a, -1), P3(ro, a, 1), P3(ro, b, 1), P3(ro, b, -1), IRON); m.quad(P3(ri, b, -1), P3(ri, b, 1), P3(ri, a, 1), P3(ri, a, -1), dk); m.quad(P3(ri, a, 1), P3(ri, b, 1), P3(ro, b, 1), P3(ro, a, 1), dk); m.quad(P3(ri, b, -1), P3(ri, a, -1), P3(ro, a, -1), P3(ro, b, -1), dk); }
    for (let i = 0; i < SPOKES; i++) { const a = (i + 0.5) / SPOKES * TAU; m.rod(x, RW + sin(a) * 0.03, CZ + cos(a) * 0.03, x, RW + sin(a) * 0.26, CZ + cos(a) * 0.26, 0.0145, { ...w, n: 4, cap: '' }); }
    m.push(); m.move(x - s * 0.03, RW, CZ); m.rotZ(-s * PI / 2); m.loft([[0, 0.044], [0.065, 0.038], [0.07, 0]], { ...dk, n: 7 }); m.pop(); }, true);
}
const onCart = (m, fn) => m.on(Q.CRT, m => { m.move(0, RW + 0.055, CZ - 0.03); fn(m); }, true);
const pileOf = (m, n, fn) => { for (let i = 0; i < n; i++) fn(m, i); };
const CARGO = {
  stone: m => onCart(m, m => { const o = { c: lin('#b7ac98'), lay: LAY.ASHLAR, us: 0.6 }; [[-0.12, 0, -0.24, 0.20, 0.14, 0.22], [0.12, 0, -0.22, 0.21, 0.13, 0.24], [-0.12, 0, 0.04, 0.21, 0.13, 0.25], [0.12, 0, 0.06, 0.20, 0.14, 0.24], [-0.03, 0.135, -0.12, 0.25, 0.12, 0.24], [0.02, 0.135, 0.14, 0.22, 0.11, 0.20]].forEach(([x, y, z, a, b, c], i) => m.box(x, y, z, a, b, c, shade(o, 0.88 + (i * 7 % 5) * 0.06))); }),
  iron: m => onCart(m, m => { pileOf(m, 12, (m, i) => m.box((i % 3 - 1) * 0.145, (i / 6 | 0) * 0.062, ((i / 3 | 0) % 2 - 0.5) * 0.26, 0.125, 0.055, 0.22, shade(me('#7d828c'), 0.82 + (i * 5 % 4) * 0.11))); m.blob(0.02, 0.165, 0, 0.085, { c: lin('#8a4a30'), lay: LAY.ROCK, us: 0.5, nu: 7, nv: 4 }); m.blob(-0.13, 0.155, 0.08, 0.060, { c: lin('#9a5a3a'), lay: LAY.ROCK, us: 0.5, nu: 6, nv: 4 }); }),
  wood: m => onCart(m, m => { for (const [x, y, r] of [[-0.15, 0.062, 0.062], [-0.02, 0.066, 0.066], [0.115, 0.060, 0.060], [-0.085, 0.172, 0.060], [0.05, 0.172, 0.062]]) { m.push(); m.move(x, y, 0.02); m.rotX(PI / 2); m.loft([[-0.40, r], [0.40, r * 0.94]], { c: lin('#7a5b3c'), lay: LAY.BARK, us: 0.8, n: 7, cap: 'tb', capO: { c: lin('#d8b27a'), lay: LAY.TIMBER } }); m.pop(); } }),
  '*': m => onCart(m, m => { for (const [x, y, z, s, c] of [[-0.12, 0.085, -0.22, 0.115, '#d9c7a0'], [0.12, 0.085, -0.20, 0.120, '#c9b48a'], [-0.12, 0.085, 0.06, 0.118, '#cdb78a'], [0.0, 0.215, -0.08, 0.110, '#dccba6']]) m.blob(x, y, z, s, { ...cl(c), nu: 8, nv: 5, noise: 0.10, sq: 0.85 }); m.push(); m.move(0.125, 0.10, 0.10); m.rotX(PI / 2); barrel(m, 0.095, 0.24); m.pop(); }),
};

const ARTNAMEN = B => { for (const id in B) B[id].art = id; return B; }; // Name der Art fuer ihre Gesten (tier-gesten.js)
export const BEASTS = ARTNAMEN({
  cow: rindvieh(KUH, 'cow#0', { v: [0.45, 1.4, 2.4], vars: 2 }), ox: rindvieh(OCHSE, 'ox', { v: [1.35, 1.9, 2.6] }), pig: kleinvieh(SCHWEIN, 'pig#0', { v: [0.4, 1.1, 1.8], vars: 2 }), sheep: kleinvieh(SCHAF, 'sheep#0', { v: [0.4, 1.3, 2.2], vars: 3, wahl: 1 }) /* 0 in der Wolle, 1 halb nachgewachsen, 2 frisch geschoren: o.fassung */, horse: horse(false), deer: rotwild(HIRSCHKUH, 'deer'), stag: { ...rotwild(HIRSCH, 'stag#0'), vars: 4, make: m => tiernetz('stag#' + (m.vr || 0), HIRSCH.J)(m) },
  wolf: raubtier(WOLF, 'wolf', [0.9, 2.2, 3.4]),
  dog: raubtier(HUND, 'dog', [0.9, 2.2, 4.0]),
  dachshund: raubtier(DACKEL, 'dachshund', [0.9, 1.9, 2.4]),
  chicken: vogelnetz('chicken', gefiedert(chicken(), 'huhn')), goose: vogelnetz('goose', gefiedert(goose(), 'gans')), cat: raubtier(KATZE, 'cat', [0.8, 1.8, 3.0]), rat: raubtier(RATTE, 'rat', [0.9, 1.6, 2.2]), crow: vogelnetz('crow', gefiedert(crow(), 'kraehe')), heron: vogelnetz('heron', gefiedert(heron(), 'reiher')), karren: karren(), oxcart: oxcart(),
  // nur als Zweitfigur gebraucht: Ross des Ritters
  destrier: { ...horse(true), hidden: 1, trot: 1, war: RIDE.hit.n, only: ['idle', 'run', 'gallop', 'slash', 'fall', 'dead', 'guard', 'parry', 'flinch', 'hew', 'hew2', 'feat', 'salute'] },
});
