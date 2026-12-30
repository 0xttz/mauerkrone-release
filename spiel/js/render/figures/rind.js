// Rind: Masse und Gangarten von Kuh und Zugochse, gerechnet wird in huftier.js. Reine Rechnung ohne three.js. Das Netz backt tools/tierbau.mjs, geladen wird es in tier-netz.js.
// Masse der Kuh: Widerrist 0,68 (125 cm, kleines Landvieh), Rumpf 0,79, Kopf 0,265. Tiefer Rumpf auf kurzen Beinen, der Kopf haengt kaum hoeher als der Ruecken. Der Ochse ist dasselbe Geruest, groesser und schwerer.
import { P, BEIN, huftier } from './huftier.js';
import { S, C, K } from './rig.js';
export { P, BEIN };

// Kette je Bein von oben nach unten [y, z], siehe pferd.js
const VORN = [[0.625, 0.205], [0.470, 0.335], [0.375, 0.235], [0.215, 0.246], [0.082, 0.236], [0.038, 0.262]], HINTEN = [[0.545, -0.275], [0.400, -0.195], [0.262, -0.338], [0.088, -0.342], [0.038, -0.314]];
const T = k => k / 24, { max, sin, PI } = Math;
// Schritt mit langem Stand, drei Hufe am Boden. Trab diagonal, Galopp schwerfaellig und flach
const folge = k => ({
  walk: { gait: 0.72 * k, st: T(16), auf: [T(6), T(18), 0, T(12)], v: { h: 0.038 * k, vor: 0.010 * k, kipp: 0.62, beug: 0.20, roll: 0.42, auf: 1 / 16, ab: 13 / 16 }, h: { h: 0.030 * k, vor: 0.014 * k, kipp: 0.50, roll: 0.38, auf: 1 / 16, ab: 13 / 16 } },
  run: { gait: 1.14 * k, st: T(10), auf: [T(12), 0, 0, T(12)], v: { h: 0.058 * k, vor: 0.020 * k, kipp: 0.90, beug: 0.36, roll: 0.45, auf: 1 / 10, ab: 8 / 10 }, h: { h: 0.055 * k, vor: 0.016 * k, kipp: 0.70, roll: 0.42, auf: 1 / 10, ab: 8 / 10 } },
  gallop: { gait: 1.72 * k, st: T(7), auf: [T(13), T(10), T(2), 0], v: { h: 0.080 * k, vor: 0.014 * k, kipp: 1.05, beug: 0.50, roll: 0.48, zug: 0.32, auf: 1 / 7, ab: 6 / 7 }, h: { h: 0.085 * k, vor: 0.030 * k, kipp: 0.90, roll: 0.48, zug: 0.30, auf: 1 / 7, ab: 6 / 7 } },
});
// Eigenes: im Stehen wird wiedergekaeut, im Liegen auch. Der Kopf schwingt langsam, der Schwanz schlaegt nach Fliegen
const eigen = k => ({ J, rk, ruecken }) => {
  const kau = u => max(0, S(u * 6)) ** 0.8, schlag = u => K(u, 0, 0, 0.30, 0, 0.38, 1, 0.46, -0.7, 0.54, 0.3, 0.62, 0, 1, 0);
  return {
    idle: () => ({ dur: 6, n: 26, f: (p, u) => { const b = S(u * 2), w = K(u, 0, 0, 0.16, 0, 0.30, 0.34, 0.50, 0.30, 0.66, -0.12, 0.84, -0.16, 0.96, 0, 1, 0); ruecken(p, rk.idle(u)); p.neck = [0.06 + 0.02 * b + 0.05 * S(u), w, 0]; p.head = [0.04 + 0.02 * S(u * 2 + 0.2), w * 0.30, 0.03 * S(u * 6)]; p.kiefer = 0.10 * kau(u); p.tail = [0.02, 0.55 * schlag(u), 0.18 * schlag(u + 0.04)]; p.legs[0][2] += 0.030 * k; p.legs[1][2] -= 0.022 * k; p.legs[2][2] -= 0.020 * k; p.legs[3][2] += 0.026 * k; } }),
    sleep: () => ({ dur: 6, n: 24, f: (p, u) => { // Brustlage: Vorderbeine untergeschlagen, Gewicht auf der rechten Keule, beide Hinterbeine nach links vorn, der Bauch flach am Boden, der Kopf bleibt oben und kaut
      const b = S(u); p.y = (-0.298 + 0.004 * b) * k; p.rot = [-0.01, 0, 0.16]; p.flex = 0.02; p.lende = 0.08; p.neck = [0.12 + 0.02 * b, 0.12 + 0.05 * S(u - 0.2), -0.10]; p.head = [0.06 + 0.02 * S(u - 0.1), 0.05, 0.03 * S(u * 6)]; p.kiefer = 0.10 * kau(u); p.tail = [0.42, 0.45, 0.70];
      p.legs[0] = [0.120 * k, 0.046 * k, 0.215 * k, 2.75, 1.2, 0, 0.2, 0, 1]; p.legs[1] = [-0.092 * k, 0.046 * k, 0.200 * k, 2.75, 1.2, 0, 0.2, 0, 1]; p.pole[0] = [0.35, 0, 1]; p.pole[1] = [-0.25, 0, 1];
      p.legs[2] = [0.210 * k, 0.030 * k, 0.080 * k, -1.50]; p.legs[3] = [0.050 * k, 0.026 * k, 0.060 * k, -1.50]; p.pole[2] = [-0.15, 1, 0.3]; p.pole[3] = [-0.1, 1, 0.6]; } }),
    talk: () => ({ dur: 1.8, n: 18, f: (p, u) => { const b = sin(PI * u) ** 0.8; p.rot = [-0.012 * b, 0, 0]; p.neck = [-0.02 - 0.14 * b, 0.05 * S(u), 0]; p.head = [-0.36 * b, 0, 0]; p.kiefer = 0.26 * b; p.tail = [0.08, 0.3 * S(u * 2), 0]; } }), // muht mit gestrecktem Hals
  };
};
// k Groesse gegen die Kuh, karren: Achse des Wagens [y, z], der an den Knochen 18 und 19 haengt
export function rind(k = 1, karren = null) {
  const z = L => L.map(v => v * k), HUF = { v: 0.274 * k, h: -0.302 * k, zehe: 0.034 * k, tracht: -0.030 * k }, FOLGE = folge(k), punkte = Object.fromEntries(Object.entries({ [P.BOD]: [0, 0.520, 0], [P.CHE]: [0, 0.530, 0.090], [P.LEN]: [0, 0.620, -0.150], [P.NEK]: [0, 0.545, 0.250], [P.NK2]: [0, 0.628, 0.382], [P.HED]: [0, 0.708, 0.500], [P.KIE]: [0, 0.633, 0.500], [P.TA1]: [0, 0.645, -0.402], [P.TA2]: [0, 0.480, -0.428], [P.TA3]: [0, 0.300, -0.428] }).map(([b, v]) => [b, z(v)]));
  if (karren) punkte[P.CRT] = punkte[P.RAD] = punkte[P.RAD2] = [0, ...karren];
  const V = VORN.map(z), H = HINTEN.map(z), LIEGT = [[0.405, 0.070, 0.190, 0.35, 0.30, 1, 0.30], [0.395, 0.036, 0.320, 0.55, 0.45, 1, 0.45], [0.405, 0.066, -0.245, 0.25, 0, 1, 0.30], [0.400, 0.034, -0.345, 0.40, 0, 1, 0.40]].map(L => L.map((v, i) => (i < 3 ? v * k : v)));
  const A = huftier({ VORN: V, HINTEN: H, XV: 0.082 * k, XH: 0.090 * k, HUF, FOLGE, LIEGT, BUECK: [0.075, 0.034, 0.10, 0.75], MAUL: z([0, 0.513, 0.675]), FLANKE: z([0.160, 0.080]), g: 0.87 * k, wiegen: 0.62, schweif: 0.45, punkte, eigen: eigen(k) });
  return { ...A, k, VORN: V, HINTEN: H, XV: 0.082 * k, XH: 0.090 * k, HUF };
}
export const KUH = rind(1), OCHSE = rind(1.06);
