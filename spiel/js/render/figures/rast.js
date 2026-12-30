// Rast: Haltungen der Soldaten, die lange stehen und keinen Feind haben. Schild abgesetzt, auf die Waffe gestützt, hingesetzt, gekniet, an der Zinne. Wann wer was tut, entscheidet js/render/lagerleben.js.
// Jede Waffe hat ihre eigene Rast (RIG): Der Schaft steht auf dem Boden und bleibt dort, der Schild lehnt am linken Bein oder hängt auf dem Rücken, das Schwert steht mit der Spitze im Gras.
// Vier Grundhaltungen: St (steht gerührt), Si (sitzt am Boden), Kn (kniet auf einem Bein), Le (lehnt an der Brüstung). Handlungen beginnen und enden in ihrer Grundhaltung. Die Wege dazwischen (rAb, rSetz, rKnie) laufen vorwärts hinein und rückwärts wieder heraus.
// Eigene Handlung: ein Eintrag in TUT. Eigene Waffe: ein Eintrag in RIG. Einhängen: RAST in MEHR und rastClip() in figures.js. Rein: ohne DOM. Maße im Körper: gelenke.js
import { B, J, S, pose, solve, eul, app, inv, add, sub, mul, mixR } from './rig.js';
import { LEN } from './gelenke.js';
import { CLIPS } from './clips.js';
import { PROPS } from './props.js';
import { becken, knoechel } from './bewegung.js';
import { le, me, wo } from './body.js';
import { LEDER, METALL, HOLZ } from './farben.js';

const { sin, cos, min, max, PI, asin, atan2 } = Math, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (x, a = 0, b = 1) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const huegel = (u, a, b, c, d) => sm(u, a, b) * (1 - sm(u, c, d)), mix = (a, b, t) => a.map((v, i) => v + ((b[i] ?? v) - v) * t), lage = m => [asin(cl(-m[5], -1, 1)), atan2(m[2], m[8]), atan2(m[3], m[4])];

// ---------- Dinge in der Hand (Knochen X3: X1 und X2 gehören Sehne und Pfeil) ----------
PROPS.rastFlasche = m => m.on(B.X3, m => { m.loft([[-0.056, 0.020, 0.012], [-0.040, 0.044, 0.022], [-0.005, 0.047, 0.024], [0.024, 0.024, 0.017], [0.040, 0.011, 0.011], [0.062, 0.013, 0.013]], { ...le(LEDER.mittel), n: 8, cap: 'tb' }); m.loft([[0.040, 0.0135], [0.046, 0.0135]], { ...me(METALL.messing), n: 6 }); });
PROPS.rastStein = m => m.on(B.X3, m => m.box(0, -0.012, 0, 0.018, 0.024, 0.085, { c: [0.30, 0.31, 0.31], lay: wo(HOLZ.dunkel).lay }));

// ---------- Waffen ----------
// st, si, kn: Lage der Waffe je Grundhaltung { at, r, gR, gL }, r mit y-Achse = Schaft. hL, hR = freie Hand im Körperraum (Modell). schild: 'bein' lehnt am linken Bein (h = Höhe der Mitte über dem Fuß des Schilds), 'ruecken' hängt hinten
const steht = (x, z, h, gR, o) => ({ at: [x, h, z], r: [0, 0, 0], gR: gR - h, ...o });
const kopf = (h, z, o) => ({ at: [0.002, h, z], r: [PI - 0.03, 0, 0], ...o }); // Spitze oder Kopf nach unten, Hände oben auf dem Ende
const HUEFTE = [0.158, 0.535, 0.030], KNIE_L = [0.085, 0.265, 0.045], KNIE_R = [-0.088, 0.262, 0.035];
const RIG = {
  Sp: { von: 'Sp', schild: 'bein', h: 0.25, st: steht(-0.200, 0.085, 0.60, 0.70), si: steht(-0.185, 0.075, 0.60, 0.40), kn: steht(-0.190, 0.095, 0.60, 0.545) },
  Sh: { von: 'Sh', schild: 'bein', h: 0.20, st: kopf(0.478, 0.165, { gR: -0.052, gL: -0.070 }), si: { at: [-0.055, 0.318, 0.010], r: [PI / 2 - 0.07, 0.10, 0, PI / 2], gR: 0 }, kn: kopf(0.478, 0.180, { gR: -0.052, gL: -0.070 }) },
  Ko: { von: 'Sh', schild: 'ruecken', st: { at: [-0.176, 0.470, 0.055], r: [2.62, -0.1, 0], gR: 0 }, si: kopf(0.300, 0.075, { gR: 0.01, gL: -0.045 }), kn: { at: [-0.120, 0.300, 0.175], r: [2.9, -0.1, -0.1], gR: -0.03 } },
  Pk: { von: 'Pk', st: steht(-0.165, 0.130, 0.67, 0.725, { gL: -0.075 }), si: steht(-0.170, 0.075, 0.67, 0.42), kn: steht(-0.175, 0.105, 0.67, 0.56) },
  Sf: { von: 'Sf', st: steht(-0.030, 0.200, 0.56, 0.735, { gL: 0.130 }), si: steht(-0.170, 0.075, 0.56, 0.42), kn: steht(-0.175, 0.105, 0.56, 0.56) },
  Th: { von: 'Th', st: { at: [-0.168, 0.560, 0.085], r: [-0.30, 0.1, 0.05], gR: -0.04 }, si: { at: [-0.062, 0.382, 0.070], r: [-0.26, 0, 0.16], gR: 0.03, gL: -0.08 }, kn: { at: [-0.140, 0.420, 0.150], r: [-0.12, 0, 0.02], gR: 0.02 } },
  Bw: { von: 'Bw', links: 1, st: { at: [0.185, 0.450, 0.085], r: [0.04, 0.35, -0.03], gL: 0 }, si: { at: [0.170, 0.325, 0.110], r: [1.05, 0.55, -0.25], gL: 0 }, kn: { at: [0.170, 0.440, 0.150], r: [0.10, 0.35, -0.08], gL: 0 } },
  Xb: { von: 'Xb', st: kopf(0.312, 0.180, { gR: -0.165, gL: -0.180 }), si: { at: [-0.055, 0.268, 0.060], r: [0.25, 0.25, -1.20], gR: -0.03, gL: 0.12 }, kn: kopf(0.312, 0.190, { gR: -0.165, gL: -0.180 }) },
};
const TRAEGER = { spearman: 'Sp', swordsman: 'Sh', maceman: 'Ko', pikeman: 'Pk', militia: 'Sf', monk: 'Sf', axeman: 'Th', halberdier: 'Th', archer: 'Bw', ranger: 'Bw', xbowman: 'Xb', pavisier: 'Xb' };
export const rastet = kind => TRAEGER[kind]; // Kennung der Rast dieser Truppe oder undefined: Dann bleibt sie, wie sie ist

// ---------- Körper ----------
// Brustraum → Modell, mit der Haltung, die p gerade hat
const welt = (p, v) => { const Rp = eul(p.pelR), Rt = mul(Rp, eul(p.tor)), Rb = p.bru ? mul(Rt, eul(p.bru)) : Rt, tb = add(add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL]))), app(Rt, sub(J[B.BRU], J[B.TOR]))); return [...add(tb, app(Rb, sub(v, J[B.BRU]))), 1]; };
const blick = (p, neig, dreh, roll = 0) => { p.head = [neig - 0.85 * (p.pelR[0] + p.tor[0] + (p.bru?.[0] || 0)), dreh - 0.85 * (p.pelR[1] + p.tor[1]), roll]; };
const schild = (p, r, art) => { if (!r.schild) return; if (r.schild === 'ruecken') { p.tl = { b: B.BRU, p: [0.004, 0.625, -0.118], r: [0.06, PI, 0.30] }; return; }
  // lehnt außen am linken Bein, oben am Knie, unten im Gras
  const R = [-0.20, 1.18, 0], y = app(eul(R), [0, r.h, 0]), f = art === 'st' ? [0.175, 0, 0.040] : art === 'si' ? [0.232, 0, 0.030] : [0.172, 0, 0.075]; p.tl = { at: [f[0] + y[0], y[1] + 0.006, f[2] + y[2], 1], r: R, m: 1 }; };
const waffe = (p, r, art, o = {}) => {
  const w = r[art], q = { at: [...add(w.at, o.d || [0, 0, 0]), 1], r: add(w.r, o.r || [0, 0, 0]).concat(w.r[3] === undefined ? [] : [w.r[3]]), m: 1 };
  if (r.links) { q.gL = w.gL; p.tl = q; p.x1 = { of: 'L', p: [0, 0.03, -0.075] }; } else { q.gR = o.frei === 'R' ? null : w.gR; if (w.gL !== undefined && o.frei !== 'L') q.gL = w.gL; p.tr = q; if (r.von === 'Xb') p.x1 = { of: 'R', p: [0, 0.155, 0] }; }
  p.eR = [-0.8, -0.9, -0.35]; p.eL = [0.8, -0.9, -0.35];
};
// a = Atem und Wiegen (Winkel in Umläufen), leer = welche Hand nichts hält
const haelt = (r, art) => { const w = r[art]; return { L: !r.links && w.gL === undefined, R: !!r.links }; };
const GRUND = {
  st(p, r, a = 0) {
    const b = S(2 * a), w = S(a), re = r.von === 'Bw' ? -1 : 1; // Gewicht auf dem Bein bei der Waffe
    p.fL = knoechel(0.082, 0.070 + 0.010 * re, 0.34, re > 0 ? 0.12 : 0); p.fR = knoechel(-0.066, -0.012, -0.30, re > 0 ? 0 : 0.12); p.kL = [0.28, 0, 1]; p.kR = [-0.22, 0, 1];
    p.pel = [(-0.030 + 0.006 * w) * re, 0, -0.002]; p.pelR = [0.02, 0.06 * re, (-0.100 + 0.015 * w) * re]; p.tor = [0.045 + 0.008 * b, 0.03 * w, (0.150 - 0.020 * w) * re]; p.bru = [0.035 - 0.012 * b, 0, 0]; if (r === RIG.Sf || r === RIG.Pk) { p.tor[0] += 0.10; p.pel[2] = -0.030; }
    becken(p, -0.004, 0.992, 0.003); p.cL = [0.02 * b, 0]; p.cR = [0.02 * b, 0]; p.cape = [0.10, 0, 0.06]; blick(p, 0.06, 0.18 * S(a + 0.1), -0.06 * re);
    waffe(p, r, 'st'); schild(p, r, 'st'); const h = haelt(r, 'st'); if (h.L) p.hL = [HUEFTE[0] + p.pel[0], HUEFTE[1], HUEFTE[2], 1], p.eL = [1, 0.05, -0.65]; if (h.R) p.hR = [-HUEFTE[0] + p.pel[0], HUEFTE[1], HUEFTE[2], 1], p.eR = [-1, 0.05, -0.65];
  },
  si(p, r, a = 0) {
    const b = S(2 * a), w = S(a);
    p.pel = [0.004 * w, -0.424, -0.135]; p.pelR = [-0.14, 0, 0.02 * w]; p.tor = [0.40 + 0.012 * b, 0.05 * w, -0.02 * w]; p.bru = [0.16 - 0.014 * b, 0, 0]; p.fL = knoechel(0.088, 0.120, 0.22); p.fR = knoechel(-0.080, 0.075, -0.16); p.kL = [0.22, 0.9, 1]; p.kR = [-0.20, 0.9, 1]; p.skirt = 0.66; p.robe = 0.98; p.cape = [0.06, 0, 0.02];
    p.cL = [0.02 * b, 0.02]; p.cR = [0.02 * b, 0.02]; blick(p, 0.10, 0.30 * S(a + 0.15)); waffe(p, r, 'si'); schild(p, r, 'si'); const h = haelt(r, 'si'); if (h.L) p.hL = [...KNIE_L, 1], p.eL = [1, -0.4, -0.1]; if (h.R) p.hR = [...KNIE_R, 1], p.eR = [-1, -0.4, -0.1];
  },
  kn(p, r, a = 0) {
    const b = S(2 * a), w = S(a);
    p.fL = knoechel(0.078, 0.128, 0.16); p.fR = [-0.062, 0.101, -0.205, 1.02, -0.12]; p.kL = [0.16, 0.2, 1]; p.kR = [-0.12, -0.9, 1]; p.pel = [0.004 * w, -0.255, -0.050]; p.pelR = [0.02, -0.05, 0.01 * w]; p.tor = [0.13 + 0.010 * b, 0.04 * w, 0.02 * w]; p.bru = [0.07 - 0.012 * b, 0, 0]; p.skirt = 0.92; p.robe = 0.60; p.cape = [0.08, 0, 0.04];
    p.cL = [0.02 * b, 0]; p.cR = [0.02 * b, 0]; blick(p, 0.04, 0.34 * S(a + 0.12)); waffe(p, r, 'kn'); schild(p, r, 'kn'); const h = haelt(r, 'kn'); if (h.L) p.hL = [0.072, 0.326, 0.105, 1], p.eL = [1, -0.2, -0.2]; if (h.R) p.hR = [-0.105, 0.330, 0.060, 1], p.eR = [-1, -0.2, -0.3];
  },
};
const AM_LEIB = [0.22, -1, -0.25]; // Wer sitzt oder kniet und den Schild am Bein hat, hält den linken Ellbogen vor dem Leib, sonst ginge der Arm durch den Schild
for (const k of ['si', 'kn']) { const f = GRUND[k]; GRUND[k] = (p, r, a) => { f(p, r, a); if (r.schild === 'bein') p.eL = [...AM_LEIB]; }; }

// ---------- Wege von einer Haltung in die andere ----------
// Beide Enden werden gelöst und als Orte im Raum gemischt: So bleibt jede Hand am Schaft und der Schaft auf dem Boden, gleich wie die Haltung beschrieben war
const faust = (M, b) => { const j = J[b], y = j[1] - LEN.FAUST, o = b * 12; return [0, 1, 2].map(c => M[o + c * 4] * j[0] + M[o + c * 4 + 1] * y + M[o + c * 4 + 2] * j[2] + M[o + c * 4 + 3]); };
const ding = (M, b) => { const o = b * 12; return { R: [M[o], M[o + 1], M[o + 2], M[o + 4], M[o + 5], M[o + 6], M[o + 8], M[o + 9], M[o + 10]], at: [M[o + 3], M[o + 7], M[o + 11]] }; };
function fest(f) { const p = pose(); p.arm = 1; f(p); const M = solve(p), r = { p, hL: faust(M, B.HAL), hR: faust(M, B.HAR), tr: p.tr && ding(M, B.TR), tl: p.tl && ding(M, B.TL) }; const an = (q, h) => { if (!q) return null; const v = app(inv(q.R), sub(h, q.at)); return Math.hypot(v[0], v[2]) < 0.02 && v[1] > -0.4 && v[1] < 0.6 ? v[1] : null; }; r.gR = an(r.tr, r.hR); r.gL = an(r.tr, r.hL); r.bL = an(r.tl, r.hL); r.bR = null; return r; }
// zeit: [Körper, Hände und Waffe rechts, Schild links] je [von, bis] als Anteil. tief = so weit geht er unterwegs in die Knie, schild = bis hierhin hält die linke Hand den Schild
export function weg(A, E, o = {}) {
  let a, e; return (p, u) => {
    a ||= fest(A); e ||= fest(E); const Z = o.zeit || { leib: [0.05, 0.90], waffe: [0.10, 0.80], schild: [0.15, 0.70] }, t = sm(u, ...Z.leib), w = sm(u, ...Z.waffe), s = sm(u, ...Z.schild), P = a.p, Q = e.p, N = [0, 0, 0], tief = (o.tief || 0) * sin(PI * cl((u - 0.05) / 0.9));
    for (const k of ['pelR', 'tor', 'bru', 'nek', 'head', 'cape', 'eL', 'eR', 'kL', 'kR', 'cL', 'cR']) if (P[k] || Q[k]) p[k] = mix((P[k] || N).slice(0, 3), Q[k] || N, t); p.pel = mix(P.pel, Q.pel, t); p.pel[1] -= tief; p.pel[2] -= tief * 0.35; p.tor[0] += tief * 2.0; p.head[0] -= tief * 0.6; for (const k of ['skirt', 'robe']) p[k] = P[k] + (Q[k] - P[k]) * t;
    for (const [k, v, b] of [['fL', 0.08, 0.55], ['fR', 0.40, 0.92]]) { const q = sm(u, v, b), d = Math.hypot(P[k][0] - Q[k][0], P[k][2] - Q[k][2]); p[k] = mix(P[k].slice(0, 5), Q[k], q); p[k][1] += min(0.035, d * 0.5) * sin(PI * q); }
    const hand = (k, g0, g1, W, b, q) => { const v = b(a[k], e[k], q); if (g0 !== null && g1 !== null && W) return [...add(W.at, app(W.R, [0, g0 + (g1 - g0) * q, 0])), 1]; return [...v, 1]; }, bogen = o.bogen ?? 0.03, frei = (x, y, q) => { const v = mix(x, y, q), h = sin(PI * q); v[2] += bogen * h; return v; };
    const W = a.tr && e.tr ? { R: mixR(a.tr.R, e.tr.R, w), at: frei(a.tr.at, e.tr.at, w) } : null, X = a.tl && e.tl ? { R: mixR(a.tl.R, e.tl.R, s), at: frei(a.tl.at, e.tl.at, s) } : null;
    if (W) p.tr = { at: [...W.at, 1], r: lage(W.R), m: 1, gR: null }; if (X) p.tl = { at: [...X.at, 1], r: lage(X.R), m: 1 }; p.x1 = P.x1 || null; p.x2 = P.x2 || null;
    p.hR = hand('hR', a.gR, e.gR, W, frei, w); p.hL = hand('hL', a.gL, e.gL, W, frei, w); if (a.gR !== null && e.gR !== null && W) p.tr.gR = a.gR + (e.gR - a.gR) * w;
    if (X && a.bL !== null) { if (e.bL !== null) { p.hL = [...add(X.at, app(X.R, [0, a.bL + (e.bL - a.bL) * s, 0])), 1]; p.tl.gL = a.bL + (e.bL - a.bL) * s; } else { const los = sm(u, o.los ?? 0.62, 0.98), g = add(X.at, app(X.R, [0, a.bL, 0])); p.hL = [...mix(g, e.hL, los), 1]; } }
  };
}

// ---------- Handlungen ----------
const TUT = {};
export const RAST = [], RAST_DING = {}, RAST_DAUER = {}, BAUT = new Map();
const neu = (id, n, dur, loop, f, ding) => { RAST.push(id); RAST_DAUER[id] = dur; if (ding) RAST_DING[id] = ding; BAUT.set(id, { n, dur, loop, f }); };
export function tut(id, n, dur, loop, f, ding) { neu(id, n, dur, loop, f, ding); }
tut('rSt', 10, 6.4, true, (p, u, r) => GRUND.st(p, r, u)); tut('rSi', 10, 7.2, true, (p, u, r) => GRUND.si(p, r, u)); tut('rKn', 10, 6.8, true, (p, u, r) => GRUND.kn(p, r, u));
tut('rAb', 10, 1.3, false, r => weg(p => { const c = CLIPS['idle' + r.von]; c.f(p, 0.43); }, p => GRUND.st(p, r), { tief: r.schild === 'bein' ? 0.14 : 0.02, bogen: r.von === 'Sp' || r.von === 'Pk' ? 0 : 0.03 }));
tut('rSetz', 12, 1.7, false, r => weg(p => GRUND.st(p, r), p => GRUND.si(p, r), { bogen: r.von === 'Sp' || r.von === 'Pk' ? 0 : 0.05, zeit: { leib: [0.10, 0.92], waffe: [0.12, 0.88], schild: [0.1, 0.8] } }));
tut('rKnie', 10, 1.2, false, r => weg(p => GRUND.st(p, r), p => GRUND.kn(p, r), { bogen: 0, zeit: { leib: [0.08, 0.92], waffe: [0.12, 0.88], schild: [0.1, 0.8] } }));

// Freie Hand von ihrem Ruheplatz zum Ziel führen (k = 0 bis 1). Ziele im Brustraum für die linke Hand, beim Bogner spiegelt er sie nach rechts. Wer beide Hände an der Waffe hat, löst dafür die linke
const seite = r => (r.links ? -1 : 1), hand = (p, r, ziel, k, eb) => {
  const s = seite(r), h = s > 0 ? 'hL' : 'hR', g = 'gL', q = p.tr; if (k <= 0 && !ziel.fest) return; let v = p[h]; if (s > 0 && q && q[g] !== undefined) { v = [...add(q.at, app(eul(q.r), [0, q[g], 0])), 1]; if (k > 0) delete q[g]; else return; }
  const z = ziel[3] ? ziel : welt(p, [ziel[0] * s, ziel[1], ziel[2]]); p[h] = [...mix(v.slice(0, 3), z, k), 1]; if (eb) p[s > 0 ? 'eL' : 'eR'] = mix(p[s > 0 ? 'eL' : 'eR'], [eb[0] * s, eb[1], eb[2]], k);
};
const inHand = (r, d, dreh = 0) => ({ h: seite(r) > 0 ? 'L' : 'R', r: [d, dreh * seite(r), 0], m: 1 }), zu = (p, i, v) => { p.head[i] += v; };
// ---------- im Stehen ----------
const trink = grund => (p, u, r) => { const g = huegel(u, 0.02, 0.16, 0.22, 0.34), k = huegel(u, 0.20, 0.38, 0.72, 0.90), an = max(g, sm(u, 0.02, 0.16) * (1 - sm(u, 0.84, 0.98))), z = mix([0.135, 0.585, 0.075], [0.026, 0.838, 0.150], k); GRUND[grund](p, r, 0); p.tor[0] -= 0.10 * k; zu(p, 0, -0.34 * k + 0.10 * g); hand(p, r, z, an, [1, -0.5 + 0.3 * k, 0.1]); p.x3 = inHand(r, -0.35 - 1.62 * k - 0.05 * S(u * 6) * k, 0.2); }; // Schluck aus der Feldflasche
tut('rTrink', 12, 3.6, false, trink('st'), ['rastFlasche']);
tut('rStirn', 12, 2.8, false, (p, u, r) => { const k = huegel(u, 0.04, 0.26, 0.66, 0.92), w = S(sm(u, 0.28, 0.64) * 1.25); GRUND.st(p, r, 0); zu(p, 0, 0.12 * k); zu(p, 1, 0.10 * k * w); hand(p, r, [0.030 + 0.050 * w, 0.882, 0.128], k, [1, 0.1, 0.35]); p.tor[1] -= 0.06 * k * seite(r); }); // Stirn wischen
tut('rRiemen', 12, 3.0, false, (p, u, r) => { const k = huegel(u, 0.04, 0.22, 0.74, 0.94), z = sin(2 * PI * u * 5) * k * huegel(u, 0.2, 0.3, 0.66, 0.76); GRUND.st(p, r, 0); zu(p, 0, 0.34 * k); zu(p, 1, 0.12 * k * seite(r)); p.tor[0] += 0.05 * k; p.tor[2] -= 0.03 * z * seite(r); hand(p, r, [0.066, 0.592 + 0.014 * z, 0.110], k, [1, -0.3, -0.2]); }); // Gürtel nachziehen, Blick nach unten
tut('rGaehn', 12, 3.6, false, (p, u, r) => { const k = huegel(u, 0.06, 0.34, 0.62, 0.90), q = huegel(u, 0.10, 0.40, 0.50, 0.75); GRUND.st(p, r, 0); p.tor[0] -= 0.12 * q; p.bru[0] -= 0.12 * q; zu(p, 0, -0.20 * q + 0.14 * huegel(u, 0.66, 0.80, 0.84, 0.98)); p.cL = [0.16 * q, 0]; p.cR = [0.16 * q, 0]; hand(p, r, [0.020, 0.845, 0.135], k, [1, -0.1, 0.2]); }); // gähnt hinter der Hand
tut('rWarm', 8, 3.4, true, (p, u, r) => { const b = S(u), s = seite(r); GRUND.st(p, r, 0); p.tor[0] += 0.10; zu(p, 0, 0.12); zu(p, 1, 0.10 * S(u + 0.2)); hand(p, r, [0.052 + 0.018 * b, 0.640 + 0.010 * S(2 * u), 0.265], 1, [1, -0.8, -0.2]); p.tor[1] -= 0.10 * s; if (r === RIG.Sh || r === RIG.Xb) hand(p, r, [0.020, 0.640, 0.250], 0); }); // Hand zum Feuer
tut('rRede', 14, 3.8, false, (p, u, r) => { const k = huegel(u, 0.04, 0.18, 0.78, 0.96), n = [0.24, 0.42, 0.60].reduce((v, t) => v + huegel(u, t - 0.07, t, t + 0.02, t + 0.09), 0), s = seite(r); GRUND.st(p, r, 0); zu(p, 0, 0.12 * n * k); zu(p, 2, 0.08 * S(u * 2) * k); p.tor[0] += 0.05 * k; p.tor[1] += 0.10 * S(u * 1.5) * k; hand(p, r, [0.105 + 0.03 * n, 0.655 + 0.055 * n, 0.205], k, [1, -0.8, -0.3]); }); // redet mit der Hand
tut('rHorch', 12, 3.8, false, (p, u, r) => { const n = huegel(u, 0.16, 0.22, 0.24, 0.32) + huegel(u, 0.30, 0.36, 0.38, 0.46), l = huegel(u, 0.52, 0.62, 0.80, 0.94), z = l * sin(2 * PI * u * 9); GRUND.st(p, r, 0); zu(p, 2, 0.10 * huegel(u, 0.02, 0.14, 0.86, 1)); zu(p, 0, 0.16 * n - 0.22 * l); p.tor[0] += -0.10 * l + 0.022 * z; p.bru[0] += 0.02 * z; p.cL = [0.05 * l + 0.02 * z, 0]; p.cR = [0.05 * l + 0.02 * z, 0]; }); // hört zu, nickt, lacht
tut('rSpaeh', 12, 4.2, false, (p, u, r) => { const k = huegel(u, 0.04, 0.18, 0.80, 0.96), d = S(sm(u, 0.16, 0.84)) * k; GRUND.st(p, r, 0); p.tor[1] += 0.22 * d; p.tor[0] += 0.05 * k; zu(p, 1, 0.45 * d); zu(p, 0, -0.10 * k); hand(p, r, [0.052, 0.905, 0.140], k, [1, 0.1, 0.4]); }); // Hand über den Augen
// Waffe prüfen: Schwert hochnehmen und an der Klinge entlangsehen, Sehne zupfen. Wer einen Schaft hat, streckt den Rücken
tut('rPruef', 14, 3.8, false, (p, u, r) => {
  const k = huegel(u, 0.06, 0.28, 0.72, 0.94); GRUND.st(p, r, 0);
  if (r === RIG.Sh) { const q = p.tr, R = mixR(eul(q.r), eul([1.22 - 0.10 * S(u * 2), 0.42, 0]), k), at = mix(q.at.slice(0, 3), welt(p, [-0.110, 0.700, 0.170]), k); at[2] += 0.10 * sin(PI * k); p.tr = { at: [...at, 1], r: lage(R), m: 1, gR: -0.052 * (1 - k) }; p.hL = [...mix(add(q.at, app(eul(q.r), [0, q.gL, 0])), add(at, app(R, [0, 0.30, 0.004])), sm(k, 0.15, 1)), 1]; zu(p, 0, 0.12 * k); zu(p, 1, 0.24 * k); return; }
  if (r === RIG.Bw) { const q = p.tl, z = huegel(u, 0.34, 0.44, 0.45, 0.48) + huegel(u, 0.52, 0.62, 0.63, 0.66), at = mix(q.at.slice(0, 3), welt(p, [0.075, 0.665, 0.235]), k), R = mixR(eul(q.r), eul([0.05, -0.35, 0.22]), k); p.tl = { at: [...at, 1], r: lage(R), m: 1, gL: 0 }; p.x1.p = [0, 0.03, -0.075 - 0.075 * z]; const n = add(at, app(R, p.x1.p)); p.hR = [...mix(p.hR.slice(0, 3), n, sm(k, 0.3, 1)), 1]; p.eR = [-1, -0.1, -0.2]; zu(p, 0, 0.18 * k); zu(p, 1, 0.10 * k); return; }
  p.tor[0] -= 0.16 * k; p.bru[0] -= 0.10 * k; p.tor[1] += 0.16 * S(u * 1.5) * k; zu(p, 0, -0.10 * k); zu(p, 2, 0.12 * S(u * 2) * k); p.cL = [0.10 * k, -0.05 * k]; p.cR = [0.10 * k, -0.05 * k]; hand(p, r, [0.090, 0.575, -0.085], k, [0.9, -0.2, -1]);
});
// ---------- im Sitzen ----------
tut('rSiTrink', 12, 3.8, false, trink('si'), ['rastFlasche']);
tut('rSiTut', 12, 2.6, true, (p, u, r) => { // Klinge wetzen, Sehne wachsen, sonst am Schuh nesteln
  GRUND.si(p, r, 0); const s = 0.5 - 0.5 * Math.cos(2 * PI * u * 2), z = u < 0.5 ? 1 : -1; zu(p, 0, 0.16);
  if (r === RIG.Sh) { const q = p.tr, y = 0.09 + 0.19 * s; p.hL = [...add(q.at, app(eul(q.r), [0, y, 0.004])), 1]; p.hL[1] += 0.014 + 0.010 * (1 - s); p.eL = [1, -0.3, 0]; p.x3 = { h: 'L', r: [0, 0.2, 0], m: 1 }; p.tor[0] += 0.05 * s; return; }
  if (r === RIG.Bw) { const q = p.tl, n = add(q.at, app(eul(q.r), [0, -0.22 + 0.26 * s, -0.066])); p.hR = [...n, 1]; p.eR = [-1, -0.2, 0]; return; }
  p.tor[0] += 0.10; hand(p, r, [0.108 + 0.014 * z * sin(4 * PI * u), 0.135 + 0.020 * s, 0.150, 1], 1, [1, -0.1, 0.2]); }, ['rastStein']);
tut('rSiDoes', 10, 8.5, true, (p, u, r) => { const k = K8(u); GRUND.si(p, r, u); zu(p, 1, -p.head[1]); zu(p, 0, 0.14 + 0.36 * k); zu(p, 2, 0.12 * k); p.bru[0] += 0.10 * k; p.tor[0] += 0.05 * k; }); // nickt ein und fährt hoch
// ---------- an der Brüstung (Wehrgang) ----------
// Schulter an der Zinne: Die Wand ist links. Rücken an der Zinne: Die Wand ist hinten, der Blick geht in den Hof
export const LEHN = { rLehn: 0.235, rRueck: 0.115 }; // Abstand der Körpermitte von der Wand, Kacheln
tut('rLehn', 10, 7.0, true, (p, u, r) => { GRUND.st(p, r, u); const w = S(u); p.fL = knoechel(0.030, 0.050, 0.25, 0.14); p.fR = knoechel(-0.105, -0.015, -0.30); p.pel = [-0.004, 0, 0]; p.pelR = [0.02, -0.06, 0.05]; p.tor = [0.07, -0.05 + 0.02 * w, -0.17]; becken(p, -0.006, 0.992, 0.003); blick(p, 0.06, 0.45 * w, 0.05); if (r.schild === 'bein') { p.tl = null; p.tl = { b: B.BRU, p: [0.004, 0.600, -0.122], r: [0.06, PI, 0.12] }; } if (haelt(r, 'st').L) { p.hL = [0.080, 0.625, 0.125]; p.eL = [0.9, -0.9, 0.1]; } if (r.links) p.hR = [-0.150, 0.545, 0.060], p.eR = [-1, 0, -0.6]; });
tut('rRueck', 10, 7.6, true, (p, u, r) => { const h0 = r.schild; GRUND.st(p, r, u); const w = S(u); p.fL = knoechel(0.070, 0.130, 0.20); p.fR = knoechel(-0.062, 0.060, -0.22); p.pel = [0, 0, -0.010]; p.pelR = [-0.05, 0, 0]; p.tor = [-0.045, 0.04 * w, 0]; p.bru = [0.02, 0, 0]; becken(p, -0.020, 0.992, 0.003); blick(p, 0.10, 0.40 * S(u + 0.1)); if (h0) schild(p, r, 'st'); if (haelt(r, 'st').L) { p.hL = [0.060, 0.560, 0.112]; p.eL = [1, -0.7, 0]; } });
function K8(u) { return u < 0.72 ? sm(u, 0.06, 0.66) : 1 - sm(u, 0.72, 0.80); }

// Kennung der Bewegung für diese Figur. Wer keine Rast hat, bekommt sein gewöhnliches Stehen
export function rastClip(a, kind, idle) {
  const b = BAUT.get(a); if (!b) return a; const k = TRAEGER[kind]; if (!k) return [].concat(idle)[0]; const id = a + k; if (!CLIPS[id]) { const r = RIG[k], eng = r.schild === 'bein' && /^r(Si|Kn$)/.test(a), f = b.f.length === 1 ? b.f(r) : (p, u) => { b.f(p, u, r); if (eng) p.eL = [...AM_LEIB]; }; CLIPS[id] = { id, n: b.n, dur: b.dur, loop: b.loop, neu: 1, arm: 1, f }; } return id;
}
