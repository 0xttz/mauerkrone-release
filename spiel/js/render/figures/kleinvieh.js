// Schaf und Schwein: Masse und Gangarten, gerechnet wird in huftier.js. Reine Rechnung ohne three.js. Netze backt tools/tierbau.mjs, geladen werden sie in tier-netz.js.
// Schaf: kleines Landschaf (Skudde), 0,42 mit Wolle (78 cm). Schwein: hochbeiniges Weideschwein mit langem Ruessel und Borstenkamm, 0,41 (75 cm).
import { P, BEIN, huftier } from './huftier.js';
import { S, K } from './rig.js';
export { P, BEIN };

const T = k => k / 24, { max, sin, PI } = Math;
const folge = (w, r, g, h) => ({
  walk: { gait: w, st: T(16), auf: [T(6), T(18), 0, T(12)], v: { h: 0.030 * h, vor: 0.006 * h, kipp: 0.75, beug: 0.35, roll: 0.42, auf: 1 / 16, ab: 13 / 16 }, h: { h: 0.026 * h, vor: 0.010 * h, kipp: 0.60, roll: 0.40, auf: 1 / 16, ab: 13 / 16 } },
  run: { gait: r, st: T(10), auf: [T(12), 0, 0, T(12)], v: { h: 0.050 * h, vor: 0.012 * h, kipp: 0.95, beug: 0.50, roll: 0.46, auf: 1 / 10, ab: 8 / 10 }, h: { h: 0.046 * h, vor: 0.010 * h, kipp: 0.78, roll: 0.43, auf: 1 / 10, ab: 8 / 10 } },
  gallop: { gait: g, st: T(7), auf: [T(13), T(10), T(2), 0], v: { h: 0.068 * h, vor: 0.010 * h, kipp: 1.10, beug: 0.60, roll: 0.48, zug: 0.32, auf: 1 / 7, ab: 6 / 7 }, h: { h: 0.066 * h, vor: 0.020 * h, kipp: 0.95, roll: 0.48, zug: 0.30, auf: 1 / 7, ab: 6 / 7 } },
});
// Liegen: Beine untergeschlagen, der Bauch traegt. o: y so tief sinkt der Rumpf, v und h Hufe [Seite, Hoehe, z]
const liegen = (o, kopf) => () => ({ dur: 6, n: 20, f: (p, u) => { const b = S(u); p.y = o.y + 0.002 * b; p.rot = [-0.01, 0, o.neig]; p.flex = 0.02; p.lende = 0.08; kopf(p, u, b);
  p.legs[0] = [o.v[0], o.v[1], o.v[2], 2.75, 1.2, 0, 0.2, 0, 1]; p.legs[1] = [-o.v[0] * 0.8, o.v[1], o.v[2] * 0.93, 2.75, 1.2, 0, 0.2, 0, 1]; p.pole[0] = [0.30, 0, 1]; p.pole[1] = [-0.22, 0, 1]; p.legs[2] = [o.h[0], o.h[1], o.h[2], -1.50]; p.legs[3] = [o.h[0] * 0.25, o.h[1], o.h[2] * 0.85, -1.50]; p.pole[2] = [-0.10, 1, 0.3]; p.pole[3] = [-0.1, 1, 0.6]; } });
const kau = u => max(0, S(u * 6)) ** 0.8;
const punkte = o => Object.fromEntries(Object.entries(o).map(([b, [y, z]]) => [P[b], [0, y, z]]));

const SV = [[0.360, 0.105], [0.272, 0.166], [0.226, 0.108], [0.130, 0.114], [0.048, 0.110], [0.024, 0.124]], SH = [[0.330, -0.135], [0.258, -0.084], [0.172, -0.168], [0.052, -0.166], [0.024, -0.152]], SHUF = { v: 0.131, h: -0.145, zehe: 0.018, tracht: -0.015 };
export const SCHAF = { VORN: SV, HINTEN: SH, XV: 0.040, XH: 0.044, HUF: SHUF, k: 1, ...huftier({
  VORN: SV, HINTEN: SH, XV: 0.040, XH: 0.044, HUF: SHUF, FOLGE: folge(0.40, 0.70, 1.08, 1), LIEGT: [[0.190, 0.044, 0.110, 0.35, 0.30, 1, 0.30], [0.185, 0.020, 0.175, 0.55, 0.45, 1, 0.45], [0.190, 0.042, -0.110, 0.25, 0, 1, 0.30], [0.186, 0.019, -0.165, 0.40, 0, 1, 0.40]],
  BUECK: [0.18, 0.060, 0.40, 0.30], TRITT: [0.40, 0.48], MAUL: [0, 0.377, 0.325], FLANKE: [0.108, 0.030], g: 0.53, wiegen: 0.7, schweif: 0.15, punkte: punkte({ BOD: [0.315, 0], CHE: [0.320, 0.050], LEN: [0.365, -0.075], NEK: [0.340, 0.130], NK2: [0.402, 0.180], HED: [0.462, 0.224], KIE: [0.428, 0.226], TA1: [0.352, -0.205], TA2: [0.300, -0.226], TA3: [0.250, -0.230] }),
  eigen: ({ rk, ruecken }) => ({
    idle: () => ({ dur: 5, n: 24, f: (p, u) => { const w = K(u, 0, 0, 0.20, 0, 0.27, 0.40, 0.46, 0.36, 0.55, -0.20, 0.78, -0.22, 0.88, 0, 1, 0); ruecken(p, rk.idle(u)); p.neck = [0.10 + 0.03 * S(u * 2), w, 0]; p.head = [0.04, w * 0.3, 0.03 * S(u * 5)]; p.kiefer = 0.12 * max(0, S(u * 5)); p.tail = [0, 0.5 * max(0, S(u)) * S(u * 7), 0]; p.legs[0][2] += 0.014; p.legs[1][2] -= 0.010; p.legs[3][2] += 0.012; } }),
    sleep: liegen({ y: -0.176, neig: 0.08, v: [0.064, 0.026, 0.118], h: [0.115, 0.018, 0.020] }, (p, u, b) => { p.neck = [0.16 + 0.03 * b, 0.10 + 0.05 * S(u - 0.2), 0]; p.head = [0.10, 0.03, 0.03 * S(u * 6)]; p.kiefer = 0.12 * kau(u); }),
    talk: () => ({ dur: 1.1, n: 16, f: (p, u) => { const b = sin(PI * u) ** 0.7; p.neck = [-0.06 * b, 0.04 * S(u), 0]; p.head = [-0.30 * b + 0.03 * S(u * 6) * b, 0, 0]; p.kiefer = 0.32 * b; } }),
  }) }) };

const WV = [[0.345, 0.135], [0.250, 0.200], [0.202, 0.135], [0.112, 0.142], [0.045, 0.138], [0.022, 0.151]], WH = [[0.325, -0.160], [0.238, -0.108], [0.155, -0.196], [0.048, -0.194], [0.022, -0.181]], WHUF = { v: 0.157, h: -0.175, zehe: 0.017, tracht: -0.015 };
export const SCHWEIN = { VORN: WV, HINTEN: WH, XV: 0.050, XH: 0.054, HUF: WHUF, k: 1, ...huftier({
  VORN: WV, HINTEN: WH, XV: 0.050, XH: 0.054, HUF: WHUF, FOLGE: folge(0.40, 0.66, 0.96, 0.85), LIEGT: [[0.175, 0.046, 0.140, 0.35, 0.30, 1, 0.30], [0.170, 0.019, 0.210, 0.55, 0.45, 1, 0.45], [0.175, 0.044, -0.130, 0.25, 0, 1, 0.30], [0.172, 0.019, -0.190, 0.40, 0, 1, 0.40]],
  BUECK: [0.14, 0.050, 0.24, 0.50], TRITT: [0.36, 0.44], MAUL: [0, 0.262, 0.400], FLANKE: [0.106, 0.040], g: 0.50, wiegen: 0.6, schweif: 0.5, punkte: punkte({ BOD: [0.290, 0], CHE: [0.295, 0.065], LEN: [0.350, -0.090], NEK: [0.315, 0.170], NK2: [0.336, 0.222], HED: [0.350, 0.262], KIE: [0.300, 0.290], TA1: [0.342, -0.244], TA2: [0.298, -0.262], TA3: [0.256, -0.265] }),
  eigen: ({ rk, ruecken }) => ({
    // schnuppert, hebt den Ruessel, der Schwanz pendelt
    idle: () => ({ dur: 4.5, n: 24, f: (p, u) => { const w = K(u, 0, 0, 0.16, 0, 0.26, 0.24, 0.46, 0.22, 0.58, -0.16, 0.80, -0.18, 0.92, 0, 1, 0), s = max(0, S(u * 2 + 0.1)); ruecken(p, rk.idle(u)); p.neck = [0.10 + 0.04 * S(u), w, 0]; p.head = [0.06 - 0.12 * s + 0.02 * S(u * 11) * s, w * 0.4, 0]; p.kiefer = 0.08 * max(0, S(u * 7)); p.tail = [0.05, 0.6 * S(u * 3) * max(0, S(u * 1 + 0.2)), 0]; p.legs[0][2] += 0.012; p.legs[1][2] -= 0.010; p.legs[2][2] -= 0.012; } }),
    sleep: liegen({ y: -0.150, neig: 0.10, v: [0.078, 0.024, 0.160], h: [0.130, 0.018, -0.010] }, (p, u, b) => { p.neck = [0.34 + 0.02 * b, 0.10, 0]; p.head = [0.02 + 0.02 * b, 0, 0.05]; p.tail = [0.10, 0.1 * S(u), 0]; }),
    talk: () => ({ dur: 0.9, n: 16, f: (p, u) => { const b = max(0, S(u * 2)) ** 0.7; p.neck = [-0.06 * b, 0.05 * S(u), 0]; p.head = [-0.16 * b, 0, 0]; p.kiefer = 0.26 * b; p.tail = [0.1, 0.4 * S(u * 2), 0]; } }),
  }) }) };
