// Alte Ruhelage -> neues Koerpermass (gelenke.js). Kleidung, Helme, Taschen, Werkzeuge und Lasten in troops.js, people.js und props.js sind am alten Koerper
// modelliert (J_ALT: Huefte 0,43, Schulter 0,68, Kopf ein Viertel der Hoehe). Der FigMesher schickt jede fertige Ecke hier durch, je nach Knochen:
//   laengs   stueckweise gerade zwischen Koerpermarken (Knoechel, Knie, Huefte, Guertel, Brust, Schulter, Halsansatz)
//   quer     bis zur alten Koerperflaeche wird gestaucht, was davor liegt (Guertel, Koecher, Tasche), behaelt seine Dicke
//   Kopf     Haar, Bart und Hut schrumpfen mit dem Schaedel; unter dem Kinn geht es weich in den Rumpf ueber
// Waffen und Werkzeuge haben ein eigenes Koordinatensystem (Ursprung = Griff) und bleiben, wie sie sind.
// Neue Teile gleich im neuen Mass bauen: m.neu(m => m.on(B.TOR, …)) umgeht die Umrechnung. Ist alles neu gebaut, faellt diese Datei weg.
import { B, J } from './gelenke.js';

const O = [0, 0, 0];
export const J_ALT = [
  [0, 0.46, 0], [0, 0.50, 0], [0, 0.735, 0.004], [0.127, 0.680, 0], [0.127, 0.530, 0], [-0.127, 0.680, 0], [-0.127, 0.530, 0],
  [0.063, 0.43, 0], [0.063, 0.24, 0], [0.063, 0.052, 0], [-0.063, 0.43, 0], [-0.063, 0.24, 0], [-0.063, 0.052, 0], [0, 0.48, 0], [0, 0.48, 0], [0, 0.48, 0], [0, 0.48, 0],
  [0.063, 0.24, 0], [-0.063, 0.24, 0], [0, 0.70, -0.085], [0, 0.44, -0.13], O, O, O, O, O, O, O, O, O, O, O, O,
];
const hypot = Math.hypot, R = new Float64Array(12);
// Tabelle nach Hoehe: Zeile = [Hoehe alt, Hoehe neu, …]. Ausserhalb geht es mit Steigung 1 weiter
const zeile = (T, y) => { let i = 1; while (i < T.length - 1 && y > T[i][0]) i++; const a = T[i - 1], b = T[i], t = (y - a[0]) / (b[0] - a[0]), k = t < 0 ? 0 : t > 1 ? 1 : t; for (let q = 1; q < a.length; q++) R[q] = a[q] + (b[q] - a[q]) * k; if (t < 0) R[1] += y - a[0]; else if (t > 1) R[1] += (y - b[0]) * (T.oben ?? 1); return R; };

// ---------- Rumpf: alte Flaeche [x, z] -> neue, dazu die Lage weiter aussen (Kragen und Gugel gehen ueber die Oberarme) ----------
const RUMPF = [
  [0.000, 0.000, 0.098, 0.080, 0.095, 0.070, 0.110, 0.092, 0.106, 0.081], [0.052, 0.045, 0.098, 0.080, 0.095, 0.070, 0.110, 0.092, 0.106, 0.081], [0.240, 0.275, 0.098, 0.080, 0.097, 0.071, 0.110, 0.092, 0.108, 0.082],
  [0.430, 0.500, 0.098, 0.080, 0.099, 0.071, 0.110, 0.092, 0.110, 0.082], [0.445, 0.5125, 0.098, 0.080, 0.099, 0.071, 0.110, 0.092, 0.110, 0.082], [0.500, 0.575, 0.090, 0.073, 0.087, 0.065, 0.102, 0.085, 0.098, 0.076],
  [0.565, 0.630, 0.100, 0.081, 0.086, 0.064, 0.112, 0.093, 0.097, 0.075], [0.600, 0.661, 0.1105, 0.0845, 0.091, 0.067, 0.1225, 0.0965, 0.103, 0.079], [0.640, 0.697, 0.122, 0.087, 0.097, 0.070, 0.158, 0.112, 0.150, 0.088],
  [0.692, 0.752, 0.132, 0.077, 0.116, 0.058, 0.142, 0.096, 0.149, 0.075], [0.720, 0.780, 0.080, 0.054, 0.098, 0.047, 0.084, 0.064, 0.114, 0.058], [0.744, 0.799, 0.046, 0.042, 0.041, 0.040, 0.056, 0.052, 0.054, 0.050], [0.765, 0.817, 0.132, 0.077, 0.114, 0.058, 0.142, 0.087, 0.124, 0.068],
];
function rumpf(x, y, z, o) {
  const t = zeile(RUMPF, y), [, h, X0, Z0, X1, Z1, XC, ZC, XN, ZN] = t, r = hypot(x, z); o[1] = h; if (r < 1e-6) { o[0] = o[2] = 0; return; }
  const u = x / r, v = z / r, r0 = 1 / hypot(u / X0, v / Z0), rc = 1 / hypot(u / XC, v / ZC); if (r <= r0) { o[0] = x * X1 / X0; o[2] = z * Z1 / Z0; return; }
  const ax = u * r0 * X1 / X0, az = v * r0 * Z1 / Z0, cx = u * rc * XN / XC, cz = v * rc * ZN / ZC, k = Math.min(1, (r - r0) / (rc - r0)), e = Math.max(0, r - rc) * 0.9; o[0] = ax + (cx - ax) * k + u * e; o[2] = az + (cz - az) * k + v * e;
}
// ---------- Glieder: Zeile = [Hoehe alt, neu, Achse alt, neu, Radius alt x, z, neu x, z] ----------
const ARM = [
  [0.340, 0.386, 0.127, 0.112, 0.024, 0.027, 0.0145, 0.0200], [0.378, 0.409, 0.127, 0.112, 0.030, 0.038, 0.0185, 0.0260], [0.408, 0.444, 0.127, 0.112, 0.021, 0.023, 0.0150, 0.0175], [0.462, 0.515, 0.127, 0.112, 0.0325, 0.0335, 0.0265, 0.0290],
  [0.530, 0.590, 0.127, 0.112, 0.0318, 0.0333, 0.0255, 0.0270], [0.630, 0.695, 0.127, 0.111, 0.0420, 0.0440, 0.0290, 0.0330], [0.676, 0.718, 0.127, 0.110, 0.0580, 0.0620, 0.0320, 0.0365], [0.716, 0.758, 0.122, 0.105, 0.0520, 0.0570, 0.0275, 0.0320],
];
const BEIN = [
  [0.000, 0.000, 0.063, 0.050, 0.027, 0.029, 0.0225, 0.0255], [0.052, 0.045, 0.063, 0.050, 0.027, 0.029, 0.0225, 0.0255], [0.130, 0.140, 0.063, 0.050, 0.039, 0.043, 0.0290, 0.0325], [0.185, 0.208, 0.063, 0.050, 0.040, 0.044, 0.0335, 0.0365],
  [0.240, 0.275, 0.063, 0.050, 0.040, 0.041, 0.0335, 0.0355], [0.320, 0.375, 0.061, 0.050, 0.047, 0.052, 0.0430, 0.0460], [0.435, 0.505, 0.049, 0.046, 0.047, 0.060, 0.0470, 0.0540],
];
ARM.oben = 0.6; // Schulterstuecke liegen flach auf
const glied = (T, s, kA) => (x, y, z, o) => {
  const t = zeile(T, y), [, h, A0, A1, X0, Z0, X1, Z1] = t, d = x - s * A0, r = hypot(d, z); o[1] = h; if (r < 1e-6) { o[0] = s * A1; o[2] = 0; return; }
  const u = d / r, v = z / r, r0 = 1 / hypot(u / X0, v / Z0), q = Math.min(r, r0), e = Math.max(0, r - r0) * kA; o[0] = s * A1 + u * (q * X1 / X0 + e); o[2] = v * (q * Z1 / Z0 + e);
};
const fuss = s => (x, y, z, o) => { o[0] = s * 0.050 + (x - s * 0.063) * 0.92; o[1] = y * 0.045 / 0.052; o[2] = z * (z > 0 ? 1.15 : 0.95); };
// ---------- Kopf: Kinn 0,752 -> 0,814, Scheitel bleibt, Breite und Tiefe auf 10 zu 12 Hundertstel ----------
const T1 = new Float64Array(3), KX = 0.58, KZ = 0.66, KY = 0.136 / 0.198;
function kopf(x, y, z, o) {
  o[0] = x * KX; o[1] = 0.950 + (y - 0.950) * KY; o[2] = z * KZ + 0.002; if (y >= 0.752) return;
  const t = Math.min(1, (0.752 - y) / 0.030); rumpf(x * 1.08, y, z > 0 ? z * 1.35 : z, T1); for (let i = 0; i < 3; i++) o[i] += (T1[i] - o[i]) * t;
}
// ---------- Rock und Umhang: Laenge wie der Koerper, Weite mit eigenem Faktor. Zeile = [Hoehe alt, neu, Faktor x, z] ----------
const ROCK = [[0, 0, 0.90, 0.90], [0.052, 0.045, 0.90, 0.90], [0.240, 0.275, 0.90, 0.88], [0.430, 0.500, 0.95, 0.89], [0.505, 0.579, 0.967, 0.893]];
const CAPE = [[0, 0, 0.93, 0.89], [0.052, 0.045, 0.93, 0.89], [0.180, 0.202, 0.93, 0.885], [0.240, 0.275, 0.94, 0.88], [0.430, 0.500, 0.967, 0.85], [0.580, 0.643, 1.03, 0.84], [0.692, 0.755, 1.12, 0.857], [0.720, 0.783, 1.13, 0.92]];
const weit = T => (x, y, z, o) => { const t = zeile(T, y); o[0] = x * t[2]; o[1] = t[1]; o[2] = z * t[3]; };

const F = []; F[B.PEL] = F[B.TOR] = rumpf; F[B.HEAD] = kopf; F[B.UAL] = F[B.FAL] = glied(ARM, 1, 0.65); F[B.UAR] = F[B.FAR] = glied(ARM, -1, 0.65); F[B.THL] = F[B.SHL] = glied(BEIN, 1, 0.8); F[B.THR] = F[B.SHR] = glied(BEIN, -1, 0.8);
F[B.FTL] = fuss(1); F[B.FTR] = fuss(-1); for (const b of [B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR]) F[b] = weit(ROCK); F[B.CP1] = F[B.CP2] = weit(CAPE);

const P = new Float64Array(3), U = new Float64Array(3), W = new Float64Array(3);
// Ecke am Knochen b umrechnen: p Ort, n Normale (beide mit x, y, z), werden ueberschrieben. Die Normale entsteht aus zwei mitgerechneten Tangenten
export function ecke(b, p, n) {
  const f = F[b]; if (!f) return; const { x, y, z } = p, h = 2e-4; let ax = 0, ay = 0, az = 0; if (Math.abs(n.y) < 0.7) ay = 1; else ax = 1;
  let tx = ay * n.z - az * n.y, ty = az * n.x - ax * n.z, tz = ax * n.y - ay * n.x; const l = h / (hypot(tx, ty, tz) || 1); tx *= l; ty *= l; tz *= l; const bx = n.y * tz - n.z * ty, by = n.z * tx - n.x * tz, bz = n.x * ty - n.y * tx;
  f(x, y, z, P); f(x + tx, y + ty, z + tz, U); f(x + bx, y + by, z + bz, W); for (let i = 0; i < 3; i++) { U[i] -= P[i]; W[i] -= P[i]; }
  const nx = U[1] * W[2] - U[2] * W[1], ny = U[2] * W[0] - U[0] * W[2], nz = U[0] * W[1] - U[1] * W[0], q = hypot(nx, ny, nz); p.x = P[0]; p.y = P[1]; p.z = P[2]; if (q > 1e-14) { n.x = nx / q; n.y = ny / q; n.z = nz / q; }
}
// Einzelner Punkt am Knochen b (weggesteckte Waffen in rig.js)
export const punkt = (b, v) => { const f = F[b]; if (!f) return v; f(v[0], v[1], v[2], P); return [P[0], P[1], P[2]]; };
// Hoehe am Koerper (Stiefelschaft, Saum) umrechnen
export const hoch = y => zeile(RUMPF, y)[1];
export { J as J_NEU };
