// Der Rock in Arbeitshaltungen (p.haengt = 1): Wer sich bückt oder in die Hocke geht, dem liegt er vorn auf den Schenkeln und endet am Knie, hinten fällt er über das Gesäß senkrecht herab und staucht sich am Boden.
// Eine Ecke des Rocks hängt an zwei von vier Knochen: links und rechts, vorn und hinten (haltung.mjs, rockgewicht). Drehen allein reicht nicht, denn gedreht um die Taille klappt er in der Hocke wie ein Brett vor die Brust.
// Deshalb bekommt jeder dieser Knochen hier eine freie Abbildung (Drehung, Streckung, Scherung, Versatz), die zwei Stellen festhält: den Bund am Leib und den Saum dort, wo er hingehört.
//   vorn(...), hinten(...), saum(...) → { R: 3x3 zeilenweise, t: wohin der Drehpunkt des Knochens kommt }
// Übergänge zwischen Bewegungen übernehmen Form und Versatz (uebergang.js, rock).
import { J, B, LEN } from './gelenke.js';

const { min, max, hypot, sqrt } = Math, weich = (x, a, b) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], spalten = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], spalte = (R, i) => [R[i], R[i + 3], R[i + 6]];
export const LANG = 0.25;                                  // so weit reicht der Rock unter den Bund, bis zum Knie. Was tiefer hängt, führen die Saumknochen
const ECK = 0.090, WAIST = 0.070, KNIE = 0.058, BODEN = 0.012;                // Ort der Rockecke am Saum und am Bund, Abstand des Stoffs von der Beinachse
// ein = Stelle des ungebeugten Rocks (vom Drehpunkt aus), die zwei festen Stellen und die Richtungen quer und nach aussen
function lege(piv, oben, unten, X, Z, s, zs) {
  // oben = Bild von (s·WAIST, 0, zs·WAIST), unten = Bild von (s·ECK, -LANG, zs·ECK)
  const t = add(add(oben, X, -s * WAIST), Z, -zs * WAIST), Y = [0, 1, 2].map(i => (t[i] + s * ECK * X[i] + zs * ECK * Z[i] - unten[i]) / LANG); return { R: spalten(X, Y, Z), t };
}
// Vorn: vom Bund über den Schenkel bis ans Knie. bein = { R1 (Schenkel), k (Knie) }, Rp = Becken
export function vorn(s, Rp, piv, bein) {
  // Steht das Knie höher als die Hüfte, ist vor dem Bauch kein Platz: Der Stoff rutscht den Schenkel hinauf in die Beuge, statt durch die Brust zu stechen
  const X = spalte(Rp, 0), n = spalte(bein.R1, 2), h = spalte(bein.R1, 0), y = spalte(bein.R1, 1), hoch = 0.5 * LEN.THIGH * weich(-y[1], 0.25, 0.8), oben = add(add(add(piv, X, s * WAIST), spalte(Rp, 2), WAIST), n, 0.020), unten = add(add(add(bein.k, y, hoch), n, KNIE), h, s * 0.056);
  return lege(piv, oben, unten, X, n.map(v => v * 0.55), s, 1);
}
// Hinten: über das Gesäß, dann senkrecht. dreh = Blick des Beckens als Drehmatrix um y
export function hinten(s, Rp, piv, Y, beine, bein) {
  const X = spalte(Y, 0), Z = spalte(Y, 2), oben = add(add(piv, spalte(Rp, 0), s * WAIST), spalte(Rp, 2), -WAIST), z = p => (p[0] - piv[0]) * Z[0] + (p[2] - piv[2]) * Z[2];
  let zo = z(oben); for (const b of beine) { const h = [0, 1, 2].map(i => b.h[i] - 0.065 * b.R1[i * 3 + 1]); zo = min(zo, z(h) - 0.052); } const o = add(oben, Z, zo - z(oben)); // Gesaess und Hosenboden liegen innen
  const quer = s * ((bein.k[0] - piv[0]) * X[0] + (bein.k[2] - piv[2]) * X[2]) + 0.050, breit = min(0.125, max(ECK, quer)) - s * ((o[0] - piv[0]) * X[0] + (o[2] - piv[2]) * X[2]); // steht das Knie nach aussen, geht der Rock mit
  const tief = min(LANG, max(0.05, o[1] - BODEN)), u = [o[0] + X[0] * s * breit, o[1] - tief, o[2] + X[2] * s * breit]; let zu = zo - (ECK - WAIST);
  for (const b of beine) for (const [p, r] of [[b.k, 0.045], [add(b.k, b.e).map(v => v / 2), 0.042], [add(b.h, b.k).map(v => v / 2), 0.052]]) if (p[1] < o[1] - 0.03 && p[1] > u[1] - 0.03) zu = min(zu, zo + (z(p) - r - zo) * min(1.6, tief / max(0.05, o[1] - p[1])));
  const q = add(u, Z, zu - z(u)); return lege(piv, o, q, X, Z, s, -1);
}
// Seite: Zwischen vorn und hinten hängt der Stoff halb am einen, halb am anderen Knochen. Wo dort der Schenkel herauskäme, gehen beide zum Saum hin so weit nach aussen, bis er innen liegt
const PROBE = []; for (const g of [-45, -27, -9, 9, 27, 45]) for (const y of [-0.06, -0.11, -0.16, -0.205, -LANG]) { const a = g * Math.PI / 180, r = 0.096 - 0.10 * y; PROBE.push([r * Math.cos(a), y, r * Math.sin(a), 0.5 + a / (Math.PI / 2)]); } // Stellen des Rocks an der Seite: Ort, Anteil des vorderen Knochens
const N = PROBE.length, HOCH = new Float64Array(N), TIEF = new Float64Array(N), QUER = new Float64Array(N);
export function seite(s, V, H, Y, bein) {
  const Xx = Y[0], Xz = Y[6], Zx = Y[2], Zz = Y[8], v = V.R, h = H.R, a = V.t, b = H.t;
  for (let i = 0; i < N; i++) { const [px, y, z, w] = PROBE[i], x = s * px, o = 1 - w, X = w * (a[0] + v[0] * x + v[1] * y + v[2] * z) + o * (b[0] + h[0] * x + h[1] * y + h[2] * z), Q = w * (a[2] + v[6] * x + v[7] * y + v[8] * z) + o * (b[2] + h[6] * x + h[7] * y + h[8] * z); HOCH[i] = w * (a[1] + v[3] * x + v[4] * y + v[5] * z) + o * (b[1] + h[3] * x + h[4] * y + h[5] * z); TIEF[i] = X * Zx + Q * Zz; QUER[i] = s * (X * Xx + Q * Xz); }
  const fehlt = (von, bis, weg) => { let m = 0; for (let i = 1; i <= 8; i++) { const t = i / 8, x = bein.h[0] * (1 - t) + bein.k[0] * t, y = bein.h[1] * (1 - t) + bein.k[1] * t, q = bein.h[2] * (1 - t) + bein.k[2] * t, z = x * Zx + q * Zz, rand = s * (x * Xx + q * Xz) + 0.062 - 0.012 * t; for (let j = 0; j < N; j++) { const d = -PROBE[j][1] / LANG; if (d < von || d > bis || HOCH[j] - y >= 0.032 || y - HOCH[j] >= 0.032 || TIEF[j] - z >= 0.034 || z - TIEF[j] >= 0.034) continue; m = max(m, (rand - QUER[j] - weg) / (von ? d : 1)); } } return m; };
  const oben = min(0.03, fehlt(0, 0.5, 0)), unten = min(0.05, fehlt(0.4, 1, oben)); // oben gibt der Bund ein wenig nach, unten geht der Rock auf
  if (oben + unten > 0) for (const [M, k] of [[V, 0.5], [H, 1.5]]) for (const [i, X] of [[0, Xx], [2, Xz]]) { M.t[i] += s * X * oben; M.R[i * 3 + 1] -= s * X * k * unten / LANG; }
}
// Saum langer Kleider: steht rings um Knie und Fersen am Boden
export function saum(s, piv, Y, bein, beine, back, knie0, V, H) {
  const X = spalte(Y, 0), Z = spalte(Y, 2), z = p => (p[0] - piv[0]) * Z[0] + (p[2] - piv[2]) * Z[2], v = max(z(bein.k) + 0.055, z(bein.e) + 0.080), h = min(z(back) - 0.02, ...beine.map(b => z(b.e) - 0.065)), sz = (v - h) / 0.28, sy = min(1, max(0.12, (bein.k[1] - 0.02) / (knie0 - 0.02)));
  // y: Saum (0,06) am Boden, die Reihe darüber (0,15) in halber Höhe bis zum Knie. Mitte zwischen vorn und hinten
  const m = (v + h) / 2, k = (bein.k[0] - piv[0]) * X[0] + (bein.k[2] - piv[2]) * X[2], quer = [0, 1, 2].map(i => 0.5 * (V.t[i] + H.t[i] + (V.R[i * 3] + H.R[i * 3]) * s * 0.125 - (V.R[i * 3 + 1] + H.R[i * 3 + 1]) * LANG)), sx = min(2, max(1, (s * ((quer[0] - piv[0]) * X[0] + (quer[2] - piv[2]) * X[2] - k) + 0.005) / 0.09)), t = [piv[0] + X[0] * k + Z[0] * m, 0.004 + (knie0 - 0.055) * sy, piv[2] + X[2] * k + Z[2] * m]; return { R: spalten(X.map(q => q * sx), [0, sy, 0], Z.map(q => q * sz)), t };
}
// Mischen: k = 0 alte Lage, 1 neue
export const mischt = (a, b, k) => (k <= 0 ? a : k >= 1 ? b : { R: a.R.map((v, i) => v + (b.R[i] - v) * k), t: a.t.map((v, i) => v + (b.t[i] - v) * k) });
export { weich };
