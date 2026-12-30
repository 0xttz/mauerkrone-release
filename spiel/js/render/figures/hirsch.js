// Rotwild: Masse und Gangarten von Hirschkuh und Hirsch, gerechnet wird in huftier.js. Reine Rechnung ohne three.js. Das Netz backt tools/tierbau.mjs, geladen wird es in tier-netz.js.
// Masse der Hirschkuh: Widerrist 0,59 (108 cm), Rumpf 0,64, Kopf 0,20. Lange trockene Laeufe, hohes Sprunggelenk, aufgerichteter Hals. Der Hirsch ist dasselbe Geruest, groesser, mit Maehne und Geweih.
import { P, BEIN, huftier } from './huftier.js';
import { S, C, K } from './rig.js';
export { P, BEIN };

const VORN = [[0.555, 0.148], [0.425, 0.246], [0.358, 0.162], [0.208, 0.172], [0.074, 0.166], [0.034, 0.187]], HINTEN = [[0.500, -0.205], [0.382, -0.118], [0.262, -0.262], [0.078, -0.258], [0.034, -0.236]];
const T = k => k / 24, { max, sin, PI } = Math;
// Schritt leicht und hoch, Trab federnd, Galopp in weiten Spruengen mit langer Schwebe
const folge = k => ({
  walk: { gait: 0.66 * k, st: T(15), auf: [T(6), T(18), 0, T(12)], v: { h: 0.055 * k, vor: 0.012 * k, kipp: 0.80, beug: 0.42, roll: 0.45, auf: 1 / 15, ab: 12 / 15 }, h: { h: 0.044 * k, vor: 0.016 * k, kipp: 0.62, roll: 0.42, auf: 1 / 15, ab: 12 / 15 } },
  run: { gait: 1.22 * k, st: T(9), auf: [T(12), 0, 0, T(12)], v: { h: 0.095 * k, vor: 0.024 * k, kipp: 1.05, beug: 0.60, roll: 0.50, auf: 1 / 9, ab: 7 / 9 }, h: { h: 0.085 * k, vor: 0.018 * k, kipp: 0.85, roll: 0.46, auf: 1 / 9, ab: 7 / 9 } },
  gallop: { gait: 2.15 * k, st: T(5), auf: [T(13), T(10), T(2), 0], v: { h: 0.130 * k, vor: 0.018 * k, kipp: 1.25, beug: 0.75, roll: 0.52, zug: 0.34, auf: 1 / 5, ab: 4 / 5 }, h: { h: 0.120 * k, vor: 0.036 * k, kipp: 1.05, roll: 0.52, zug: 0.32, auf: 1 / 5, ab: 4 / 5 } },
});
// Flucht: weite, hohe Saetze. Alle vier Laeufe stossen kurz ab, dazwischen fliegt das Tier
const SATZ = k => ({ gait: 3.05 * k, st: T(4), auf: [T(14), T(11), T(2), 0], v: { h: 0.170 * k, vor: 0.020 * k, kipp: 1.30, beug: 0.95, roll: 0.55, zug: 0.30, auf: 1 / 4, ab: 3 / 4 }, h: { h: 0.150 * k, vor: 0.040 * k, kipp: 1.15, roll: 0.55, zug: 0.28, auf: 1 / 4, ab: 3 / 4 } });
const eigen = (k, hirsch) => ({ rk, ruecken, gang, FOLGE }) => ({
  charge: d => ({ gait: FOLGE.charge.gait, v: d.v[2], n: 24, f: (p, u) => { gang(p, u, d, FOLGE.charge); ruecken(p, rk.run(u)); const w = u < 0.05 ? u + 1 : u, bogen = (a, b) => (w > a && w < b ? sin(PI * (w - a) / (b - a)) ** 1.3 : 0), flug = bogen(0.25, 0.46) + 0.35 * bogen(0.75, 1.0); p.y += 0.165 * k * flug; p.rot[0] = 0.13 * S(u - 0.36); p.lende = 0.26 * C(u - 0.98) - 0.02; p.flex = -0.09 * S(u - 0.30); p.neck = [0.12 - 0.16 * S(u - 0.30), 0.01 * S(u), 0]; p.head = [0.10 + 0.08 * S(u - 0.36), 0, 0]; p.tail = [0.95 + 0.12 * C(u - 0.1), 0.06 * S(u), 0.18 * S(u - 0.1)]; for (const f of p.legs) f[1] += 0.13 * k * flug; } }),
  // steht still, wirft den Kopf herum und lauscht, der Wedel zuckt
  idle: () => ({ dur: 5.5, n: 28, f: (p, u) => { const b = S(u * 2), w = K(u, 0, 0, 0.10, 0, 0.15, 0.55, 0.38, 0.55, 0.44, -0.35, 0.70, -0.35, 0.78, 0, 1, 0), z = K(u, 0, 0, 0.42, 0, 0.45, 1, 0.48, -0.6, 0.51, 0.8, 0.55, 0, 1, 0); ruecken(p, rk.idle(u)); p.neck = [0.02 + 0.015 * b, w, 0]; p.head = [0.02 + 0.02 * S(u * 2 + 0.2), w * 0.35, 0.05 * S(u)]; p.tail = [0.05 + 0.15 * max(0, z), 0.7 * z, 0]; p.legs[0][2] += 0.022 * k; p.legs[1][2] -= 0.016 * k; p.legs[2][2] -= 0.020 * k; p.legs[3][2] += 0.018 * k; } }),
  sleep: () => ({ dur: 6, n: 20, f: (p, u) => { const b = S(u); p.y = (-0.322 + 0.003 * b) * k; p.rot = [-0.01, 0, 0.12]; p.flex = 0.02; p.lende = 0.10; p.neck = [0.06 + 0.02 * b, 0.25 + 0.10 * S(u - 0.2), -0.06]; p.head = [0.04, 0.08, 0]; p.kiefer = 0.10 * max(0, S(u * 6)); p.tail = [0.10, 0.1, 0];
    p.legs[0] = [0.080 * k, 0.040 * k, 0.190 * k, 2.75, 1.2, 0, 0.2, 0, 1]; p.legs[1] = [-0.062 * k, 0.040 * k, 0.178 * k, 2.75, 1.2, 0, 0.2, 0, 1]; p.pole[0] = [0.30, 0, 1]; p.pole[1] = [-0.22, 0, 1]; p.legs[2] = [0.140 * k, 0.026 * k, 0.050 * k, -1.50]; p.legs[3] = [0.030 * k, 0.022 * k, 0.040 * k, -1.50]; p.pole[2] = [-0.10, 1, 0.3]; p.pole[3] = [-0.1, 1, 0.6]; } }),
  // roehrt mit vorgestrecktem Hals (Hirschkuh: kurzer Schrecklaut)
  talk: () => ({ dur: hirsch ? 2.4 : 1.0, n: 20, f: (p, u) => { const b = sin(PI * u) ** 0.7, h = hirsch ? 1 : 0.35; p.rot = [0.02 * b * h, 0, 0]; p.neck = [(0.62 * b + 0.03 * S(u * 5) * b) * h, 0.05 * S(u), 0]; p.head = [-0.62 * b * h, 0, 0]; p.kiefer = 0.32 * b; p.tail = [0.10 * b, 0, 0]; } }),
  // stoesst mit gesenktem Haupt zu
  slash: () => ({ dur: 0.8, n: 16, once: 1, hit: 0.45, f: (p, u) => { const a = K(u, 0, 0, 0.26, 1, 0.70, 0.9, 1, 0), s = K(u, 0, 0, 0.26, -0.4, [0.45, 'i'], 1, 0.60, 0.8, 1, 0); p.z = 0.050 * s * k; p.y = -0.030 * a * k; p.rot = [0.10 * a, 0, 0]; p.neck = [1.05 * a - 0.22 * max(0, s), 0, 0.06 * S(u * 2)]; p.head = [0.62 * a - 0.30 * max(0, s), 0, 0]; p.tail = [0.25 * a, 0, 0]; } }),
});
export function hirsch(k = 1, geweih = false) {
  const z = L => L.map(v => v * k), HUF = { v: 0.198 * k, h: -0.226 * k, zehe: 0.026 * k, tracht: -0.021 * k }, punkte = Object.fromEntries(Object.entries({ [P.BOD]: [0, 0.480, 0], [P.CHE]: [0, 0.485, 0.075], [P.LEN]: [0, 0.555, -0.110], [P.NEK]: [0, 0.515, 0.190], [P.NK2]: [0, 0.645, 0.258], [P.HED]: [0, 0.775, 0.320], [P.KIE]: [0, 0.735, 0.312], [P.TA1]: [0, 0.556, -0.322], [P.TA2]: [0, 0.522, -0.342], [P.TA3]: [0, 0.500, -0.346] }).map(([b, v]) => [b, z(v)]));
  const V = VORN.map(z), H = HINTEN.map(z), LIEGT = [[0.250, 0.060, 0.150, 0.35, 0.30, 1, 0.30], [0.245, 0.030, 0.270, 0.55, 0.45, 1, 0.45], [0.255, 0.056, -0.180, 0.25, 0, 1, 0.30], [0.250, 0.028, -0.270, 0.40, 0, 1, 0.40]].map(L => L.map((v, i) => (i < 3 ? v * k : v)));
  const A = huftier({ VORN: V, HINTEN: H, XV: 0.050 * k, XH: 0.056 * k, HUF, FOLGE: { ...folge(k), charge: SATZ(k) }, LIEGT, BUECK: [0.14, 0.065, 0.24, 0.40], TRITT: [0.42, 0.50], MAUL: z([0, 0.655, 0.462]), FLANKE: z([0.100, 0.045]), g: 0.76 * k, wiegen: 0.72, schweif: 0.9, punkte, eigen: eigen(k, geweih) });
  return { ...A, k, VORN: V, HINTEN: H, XV: 0.050 * k, XH: 0.056 * k, HUF };
}
export const HIRSCHKUH = hirsch(1), HIRSCH = hirsch(1.14, true);
