// Kapellenzelt des polnischen Heeres: rechteckiges Leinenzelt mit rundem Chorende, vorn offen, darin ein Tragaltar.
// Vorbild: das Feldzelt, in dem Jagiello vor der Schlacht am 15.07.1410 zwei Messen hoerte (Dlugosz). Die Form ist frei gewaehlt, siehe docs/research/ordensland.md, Abschnitt 11.
import { LAY, lin, alsBau } from '../kit.js';
import { Vector3 } from '../../../lib/three.webgpu.js';
import { P } from '../palette.js';
import { rauchschale } from './rauchschale.js';
import { kiste } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { cos, sin, sqrt } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const LEINEN = mix(P.cloth, P.white, 0.45), INNEN = dim(P.linen, 0.62), ROT = lin('#7e2f28'), HOLZ = { c: P.oakLight, lay: LAY.TIMBER }, SEIL = { c: P.linen, lay: LAY.PLAIN }, TEAM = { c: [1, 1, 1], team: 1 };
// Stoffbahn mit Innenseite. Die Aussenseite zeigt gegen den Uhrzeigersinn
const bahn = (m, a, b, c, d, k = 1, o = {}) => { const q = { lay: LAY.CLOTH, noAO: true, ...o }; m.quad(V(...a), V(...b), V(...c), V(...d), { c: dim(LEINEN, k), ...q }); if (!o.einseitig) m.quad(V(...b), V(...a), V(...d), V(...c), { c: INNEN, ...q, team: 0 }); };

function zelt(m) {
  const B = 1.55, W = 1.5, F = 3.15, z0 = -1.05, z1 = 1.35, n = 6, U = 0.16, prof = t => [t * (B + U), F - (F - W + 0.1) * (t * 0.8 + 0.2 * sqrt(t))]; // Dach haengt leicht durch
  const first = z => F - 0.09 * sin(PI * (z - z0) / (z1 - z0)), K = [0, 0.33, 0.68, 1].map(prof);
  // Boden aus Bohlen und rotem Laeufer
  for (let i = 0; i < 9; i++) kiste(m, -1.45 + i * 0.322, -1.45 + (i + 1) * 0.322 - 0.012, -0.1, 0.05 + 0.008 * m.rnd(), -1.75, 1.42, { c: dim(P.woodGrey, 0.85 + 0.3 * m.rnd()), lay: LAY.PLANKS }, ''); kiste(m, -0.36, 0.36, 0.05, 0.068, -0.9, 1.85, { c: ROT, lay: LAY.CLOTH }, '');
  for (let i = 0; i < n; i++) {
    const a = z0 + (z1 - z0) * i / n, b = z0 + (z1 - z0) * (i + 1) / n, fa = first(a) - F, fb = first(b) - F, k = 0.93 + 0.1 * m.rnd();
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) { const [x, y] = K[j], [X, Y] = K[j + 1], p = [s * x, y + fa * (1 - j / 3), a], q = [s * x, y + fb * (1 - j / 3), b], u = [s * X, Y + fb * (1 - (j + 1) / 3), b], v = [s * X, Y + fa * (1 - (j + 1) / 3), a]; s > 0 ? bahn(m, v, u, q, p, k) : bahn(m, u, v, p, q, k); }
      const X = s * (B + U), Y = K[3][1]; for (let j = 0; j < 2; j++) { const c = a + (b - a) * j / 2, d = a + (b - a) * (j + 1) / 2, e = (c + d) / 2, o = { ...(j ? { c: ROT } : TEAM), sway: q => 0.1 * (Y - q.y) }, L = [[X, Y, c], [X, Y, d], [X, Y - 0.15, d], [X, Y - 0.25, e]], q = [X, Y - 0.15, c]; s > 0 ? (bahn(m, q, L[3], L[1], L[0], 1, o), bahn(m, L[3], L[2], L[1], L[1], 1, o)) : (bahn(m, L[3], q, L[0], L[1], 1, o), bahn(m, L[2], L[3], L[1], L[1], 1, o)); }
      const w0 = s * B, falt = 0.05, zm = (a + b) / 2; for (const [c, d, e, f] of [[a, zm, 0, falt], [zm, b, falt, 0]]) { const A = [w0 + s * e + s * 0.08, 0, c], C = [w0 + s * f + s * 0.08, 0, d], D = [w0 + s * f * 0.4, W + 0.05, d], E = [w0 + s * e * 0.4, W + 0.05, c]; s > 0 ? bahn(m, C, A, E, D, k * (e ? 0.94 : 1)) : bahn(m, A, C, D, E, k * (e ? 0.94 : 1)); }
    }
  }
  // rundes Chorende: halber Kegel und halbe Wand
  const N = 8; for (let i = 0; i < N; i++) {
    const a = PI * i / N, b = PI * (i + 1) / N, k = 0.93 + 0.1 * m.rnd(), R = (w, r, y) => [cos(w) * r, y, z0 - sin(w) * r * 0.82], Y = K[3][1]; for (let j = 0; j < 3; j++) { const [r, y] = K[j], [q, t] = K[j + 1]; bahn(m, R(b, q, t), R(a, q, t), R(a, r, y), R(b, r, y), k); }
    bahn(m, R(b, B + 0.08, 0), R(a, B + 0.08, 0), R(a, B, W + 0.05), R(b, B, W + 0.05), k); const c = (a + b) / 2, o = { ...(i & 1 ? { c: ROT } : TEAM), sway: q => 0.1 * (Y - q.y) }, r = B + U; bahn(m, R(c, r, Y - 0.25), R(a, r, Y - 0.15), R(a, r, Y), R(b, r, Y), 1, o); bahn(m, R(b, r, Y - 0.15), R(c, r, Y - 0.25), R(b, r, Y), R(b, r, Y), 1, o);
  }
  // offene Front: Giebeldreieck mit rotem Kreuz, zwei gerafften Bahnen, Vordach auf Stangen
  for (const s of [-1, 1]) {
    const T = [0, F, z1], M = [s * K[2][0], K[2][1], z1], A = [s * B, W + 0.05, z1], I = [0, W + 0.62, z1]; s > 0 ? (bahn(m, I, A, M, T, 0.98)) : bahn(m, A, I, T, M, 0.98);
    const G = [[0.02, W + 0.6], [0.72, W + 0.34], [1.06, 0.95], [1.2, 0.05]], H = [[1.0, W + 0.24], [1.5, W + 0.08], [1.28, 0.95], [1.62, 0]]; for (let j = 0; j < 3; j++) { const g = G[j], h = G[j + 1], u = H[j], v = H[j + 1], z = z1 + 0.03 + 0.05 * j; s > 0 ? bahn(m, [h[0], h[1], z], [v[0], v[1], z + 0.05], [u[0], u[1], z], [g[0], g[1], z], 0.95 + 0.04 * j) : bahn(m, [-v[0], v[1], z + 0.05], [-h[0], h[1], z], [-g[0], g[1], z], [-u[0], u[1], z], 0.95 + 0.04 * j); }
    m.box(s * 1.17, 0.9, z1 + 0.14, 0.26, 0.09, 0.12, { c: ROT, lay: LAY.CLOTH }); m.cyl(s * 1.5, -0.1, 2.25, 0.045, 0.04, 1.86, 6, HOLZ); for (const [x, z] of [[s * 1.5, z0], [s * 1.5, z1 - 0.06]]) m.cyl(x, 0, z, 0.045, 0.04, W + 0.05, 6, HOLZ);
    const q = [[0, W + 0.5, z1 + 0.02], [s * (B + 0.02), W + 0.08, z1 + 0.02], [s * 1.58, 1.74, 2.3], [0, 1.9, 2.3]]; s > 0 ? bahn(m, q[2], q[1], q[0], q[3], 1.0) : bahn(m, q[1], q[2], q[3], q[0], 1.0);
    for (let i = 0; i < 5; i++) { const x = i * 0.316, X = x + 0.316, y = 1.9 - 0.16 * i / 5, Y = 1.9 - 0.16 * (i + 1) / 5, o = { ...(i & 1 ? { c: ROT } : TEAM), sway: p => 0.1 * (y - p.y) }; s > 0 ? bahn(m, [x, y - 0.18, 2.3], [X, Y - 0.18, 2.3], [X, Y, 2.3], [x, y, 2.3], 1, o) : bahn(m, [-X, Y - 0.18, 2.3], [-x, y - 0.18, 2.3], [-x, y, 2.3], [-X, Y, 2.3], 1, o); }
    // Spannseile mit Heringen
    for (const z of [-1.0, 0.15, 1.25]) { m.beam(s * (B + U), K[3][1], z, s * 2.36, 0.05, z, 0.018, SEIL); m.beam(s * 2.33, -0.05, z, s * 2.43, 0.17, z, 0.05, HOLZ); }
  }
  m.beam(-0.13, W + 1.12, z1 + 0.02, 0.13, W + 1.12, z1 + 0.02, 0.055, { c: ROT, lay: LAY.CLOTH }); m.beam(0, W + 0.78, z1 + 0.02, 0, W + 1.28, z1 + 0.02, 0.055, { c: ROT, lay: LAY.CLOTH });
  for (const z of [z0, z1 - 0.05]) { m.cyl(0, 0.03, z, 0.05, 0.045, F + 0.1, 6, HOLZ); m.blob(0, F + 0.15, z, 0.07, { c: P.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); } m.beam(0, F + 0.2, z1 - 0.05, 0, F + 0.72, z1 - 0.05, 0.045, { c: P.gold, lay: LAY.METAL }); m.beam(-0.15, F + 0.54, z1 - 0.05, 0.15, F + 0.54, z1 - 0.05, 0.045, { c: P.gold, lay: LAY.METAL }); m.flag(0, F + 0.1, z0, 1.0, 0.55, { pole: 1.0 });
  // Tragaltar: Tisch mit weissem Tuch, bemalter Aufsatz, zwei Kerzen
  const az = z0 + 0.49; // Die hintere Firststütze bleibt hinter dem Tragaltar.
  m.box(0, 0.05, az, 1.1, 0.1, 0.75, { c: P.oak, lay: LAY.PLANKS }); m.box(0, 0.15, az - 0.06, 0.94, 0.56, 0.4, { c: P.white, lay: LAY.CLOTH }); kiste(m, -0.5, 0.5, 0.7, 0.74, az - 0.3, az + 0.17, { c: P.white, lay: LAY.CLOTH }, ''); kiste(m, -0.14, 0.14, 0.42, 0.715, az + 0.14, az + 0.155, { c: ROT, lay: LAY.CLOTH }, 'n');
  for (const [x, w, c] of [[0, 0.34, '#8a6a2c'], [-0.29, 0.2, '#3f5468'], [0.29, 0.2, '#6e3a30']]) { kiste(m, x - w / 2, x + w / 2, 0.74, x ? 1.12 : 1.24, az - 0.26, az - 0.21, { c: P.gold, lay: LAY.METAL }, ''); kiste(m, x - w / 2 + 0.03, x + w / 2 - 0.03, 0.78, x ? 1.08 : 1.2, az - 0.21, az - 0.2, { c: lin(c), lay: LAY.PLASTER }, 'n'); }
  const gold = { c: P.gold, lay: LAY.METAL };
  kiste(m, -0.015, 0.015, 0.825, 1.165, az - 0.2, az - 0.19, gold, 'n');
  for (const s of [-1, 1]) {
    m.box(s * 0.05, 1.056, az - 0.195, 0.07, 0.03, 0.01, gold);
    m.cyl(s * 0.4, 0.74, az, 0.035, 0.025, 0.1, 6, gold);
    m.cyl(s * 0.4, 0.84, az, 0.018, 0.018, 0.17, 5, { c: P.white, lay: LAY.PLAIN });
    // Bei GLOW bestimmt ao die Lichtschwelle. Beide Kerzen bleiben nachts an.
    m.blob(s * 0.4, 1.045, az, 0.02, { c: lin('#ffb347'), lay: LAY.GLOW, ao: 0, nu: 5, nv: 4, sq: 1.8, noise: 0, noAO: true });
  }
  // Reisetruhe, Schemel, Glocke am Dreibein
  m.at(1.12, 0.05, 0.3, -PI / 2, m => { m.box(0, 0, 0, 0.62, 0.3, 0.36, { c: P.oak, lay: LAY.PLANKS }); kiste(m, -0.33, 0.33, 0.3, 0.38, -0.2, 0.2, { c: P.woodPale, lay: LAY.PLANKS }, ''); for (const x of [-0.2, 0.2]) kiste(m, x - 0.025, x + 0.025, 0, 0.39, 0.18, 0.21, { c: P.iron, lay: LAY.METAL }, ''); });
  m.at(-2.05, 0, 2.05, 0, m => { for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.4; m.beam(cos(a) * 0.36, -0.05, sin(a) * 0.36, -cos(a) * 0.05, 1.42, -sin(a) * 0.05, 0.05, HOLZ); } m.cyl(0, 0.86, 0, 0.15, 0.08, 0.2, 8, { c: P.copper, lay: LAY.METAL, bottom: true }); m.cyl(0, 1.06, 0, 0.012, 0.012, 0.26, 4, SEIL); });
  rauchschale(m, -0.87, 0, 1.79);
}
export const MODELS = alsBau({ kapellenzelt: { make: zelt } });
