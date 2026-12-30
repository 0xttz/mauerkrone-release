// Hauptburgen der Burgherren, Teil 3. Format und Regeln stehen in kern.js
// irmhild   Fels in vier Stufen, der Bau wächst ihn hinauf: niedrige Kammern, Palas, zuoberst der Turm mit steilem Schindeldach
// eberwin   breite Trommel über dem Schacht, darauf das Fördergerüst, daneben Göpelhaus und Halde
// adelheid  drei niedrige Flügel um einen offenen Hof, in der Mitte statt eines Turms die große Küche: steinerne Rauchhaube mit vier Schloten
// hiltrud   lange verkohlte Halle, darüber auf hohen Pfählen ein Blockturm, unter dem man hindurchsieht
// Die Stufen bauen immer denselben Umriss weiter. Alles, was höher ist als ein Mensch, liegt hinter z = 1,2.
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';
import { LAY_SCALE } from '../textures.js';
import { hash2 } from '../../core/rng.js';
import { vnoise } from '../../core/noise.js';
import { q4, kiste, vieleck, seiten, bogenpunkte, fahne, banner, fackel, staender, lagerfeuer } from './burg.js';
import { block } from './prussen-burg.js';
import { brunnen } from './orden-haus.js';
import { ding } from './dinge.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, sign, round, hypot, atan2 } = Math;
const dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, HELL = { c: P.woodPale, lay: LAY.TIMBER }, BRETT = { c: P.woodGrey, lay: LAY.PLANKS }, BRAUN = { c: mix(P.woodGrey, P.oakLight, 0.6), lay: LAY.PLANKS }, EISEN = { c: P.iron, lay: LAY.METAL }, KAPPE = { c: P.stoneCap, lay: LAY.PLAIN }, DUNKEL = { c: lin('#17161a'), noAO: true };
const SCHINDEL = { c: mix(P.shingle, P.oak, 0.3), lay: LAY.SHINGLE }, ZIEGEL = { c: P.tile, lay: LAY.TILE }, BRUCH = { c: P.rubble, lay: LAY.RUBBLE }, PUTZ = { c: P.plaster, lay: LAY.PLASTER };

// ---------- Gemeinsames ----------
// Mauerkörper nach Grenzen, in Bändern, damit sich das Muster des Bruchsteins nicht wiederholt. o.ohne: Seiten s e n w, die niemand sieht
function mauer(m, x0, x1, y0, y1, z0, z1, o = BRUCH) { const n = max(1, round((y1 - y0) / 1.5)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) m.box((x0 + x1) / 2, y0 + h * i, (z0 + z1) / 2, x1 - x0, h, z1 - z0, { ...o, skip: 'bt' + (o.ohne || '') }); }
// Eckquader, abwechselnd lang und kurz. an: Ecken [Seite x, Seite z]
function ecken(m, x0, x1, y0, y1, z0, z1, an = [[1, 1], [-1, 1], [-1, -1], [1, -1]], c = P.stoneCap) {
  const n = max(1, round((y1 - y0) / 0.38)), h = (y1 - y0) / n, e = 0.028; for (const [a, b] of an) for (let i = 0; i < n; i++) { const l = (i & 1) === (a * b > 0 ? 0 : 1), w = l ? 0.46 : 0.28, d = l ? 0.28 : 0.46; m.box(a > 0 ? x1 + e - w / 2 : x0 - e + w / 2, y0 + h * i + 0.009, b > 0 ? z1 + e - d / 2 : z0 - e + d / 2, w, h - 0.018, d, { c: dim(c, 0.9 + 0.22 * m.rnd()), lay: LAY.PLAIN, skip: 'bt' + (b > 0 ? 'n' : 's') + (a > 0 ? 'w' : 'e') }); }
}
const nacht = m => ({ c: P.dark, noAO: true, lay: LAY.GLOW, ao: m.rnd() });
// Rundbogenfenster in einer Wand nach +z: dunkle Öffnung, vorstehendes Gewände, Sohlbank
function fenster(m, x, y, z, w = 0.28, h = 0.62, o = {}) {
  const r = w / 2, n = o.n || 4, yb = y + h - r, f = o.f ?? 0.08, e = 0.07, B = bogenpunkte(x, yb, r, n), R = bogenpunkte(x, yb, r + f, n), s = { c: o.c || P.stoneCap, lay: LAY.PLAIN }; vieleck(m, [[x - r, y], [x + r, y], ...B], z + 0.014, o.tuer ? { c: P.oakLight, lay: LAY.PLANKS } : nacht(m));
  for (let i = 0; i < n; i++) { const a = B[i], b = B[i + 1], c = R[i + 1], d = R[i]; q4(m, a[0], a[1], z + e, d[0], d[1], z + e, c[0], c[1], z + e, b[0], b[1], z + e, s); q4(m, d[0], d[1], z + e, d[0], d[1], z, c[0], c[1], z, c[0], c[1], z + e, s); }
  for (const q of [-1, 1]) kiste(m, q > 0 ? x + r : x - r - f, q > 0 ? x + r + f : x - r, y, yb, z, z + e, s, 'bnt'); if (!o.tuer) kiste(m, x - r - f - 0.03, x + r + f + 0.03, y - 0.08, y, z, z + 0.12, s, 'bn'); else for (const k of [0.24, 0.62]) kiste(m, x - r + 0.02, x + r * 0.5, y + h * k, y + h * k + 0.045, z + 0.014, z + 0.03, EISEN, 'bn');
  if (o.laden) for (const q of [-1, 1]) kiste(m, x + q * (r + f + w * 0.27) - w * 0.25, x + q * (r + f + w * 0.27) + w * 0.25, y, yb, z, z + 0.06, BRETT, 'bn');
}
const tuer = (m, x, y, z, w = 0.52, h = 1.02, o = {}) => fenster(m, x, y, z, w, h, { n: 5, f: 0.11, ...o, tuer: 1 });
// Spalt mit Gewände, Luke in Holzwänden
const spalt = (m, x, y, z, h = 0.5) => { kiste(m, x - 0.1, x + 0.1, y - 0.07, y + h + 0.08, z, z + 0.045, KAPPE, 'bn'); q4(m, x - 0.035, y, z + 0.05, x + 0.035, y, z + 0.05, x + 0.035, y + h, z + 0.05, x - 0.035, y + h, z + 0.05, DUNKEL); };
function luke(m, x, y, z, w = 0.28, h = 0.34, o = {}) { kiste(m, x - w / 2 - 0.055, x + w / 2 + 0.055, y - 0.055, y + h + 0.055, z, z + 0.035, { ...HOLZ, c: o.c || P.oak }, 'bn'); q4(m, x - w / 2, y, z + 0.04, x + w / 2, y, z + 0.04, x + w / 2, y + h, z + 0.04, x - w / 2, y + h, z + 0.04, nacht(m)); if (o.laden) for (const q of [-1, 1]) kiste(m, x + q * w * 0.79 - w * 0.25, x + q * w * 0.79 + w * 0.25, y, y + h, z, z + 0.065, { ...BRETT, c: o.lc || P.woodGrey }, 'bn'); }
// Freitreppe aus Holz von a (unten) nach b (oben), Stufen mit Wangen. gel: Geländer
function stiege(m, ax, ay, az, bx, by, bz, w, o = {}) {
  const L = hypot(bx - ax, bz - az), H = by - ay, n = max(3, round(H / 0.24)), B = o.brett || BRETT, T = o.holz || HOLZ; m.at(ax, ay, az, atan2(az - bz, bx - ax), m => {
    for (let i = 0; i < n; i++) m.box(L * (i + 0.5) / n, H * (i + 1) / n - 0.07, 0, L / n + 0.05, 0.07, w, { ...B, c: dim(B.c, 0.84 + 0.3 * m.rnd()), skip: 'b' });
    for (const s of [-1, 1]) { const z = s * (w / 2 - 0.05); m.beam(-0.05, -0.1, z, L, H - 0.12, z, 0.15, T); if (o.gel !== false) { m.beam(0.05, 0.62, z, L, H + 0.58, z, 0.06, T); for (let i = 0, k = max(2, round(L / 1.1)); i <= k; i++) m.beam(0.06 + (L - 0.1) * i / k, H * i / k - 0.12, z, 0.06 + (L - 0.1) * i / k, H * i / k + 0.66, z, 0.075, T); } }
  });
}
// Gedeckter Treppenlauf: Bretterwangen, Schindeldach mit der Steigung, Pfosten bis tief in den Fels. fuss: Länge der Pfosten nach unten
function gang(m, ax, ay, az, bx, by, bz, w, hh, dach, fuss = 1.2) {
  const L = hypot(bx - ax, bz - az), H = by - ay, a = atan2(H, L), S = hypot(L, H); m.at(ax, ay, az, atan2(az - bz, bx - ax), m => {
    const n = max(2, round(L / 0.95)); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const x = 0.06 + (L - 0.12) * i / n, y = H * x / L; m.beam(x, y - fuss * (0.55 + 0.45 * i / n), s * w / 2, x, y + hh - 0.1, s * w / 2, 0.13, HOLZ); }
    m.push(); m.rotZ(a); m.box(S / 2, -0.12, 0, S, 0.12, w, { ...BRETT, skip: '' }); for (const s of [-1, 1]) { m.box(S / 2, 0, s * w / 2, S, 0.52, 0.05, { ...BRAUN, skip: 'b' }); m.beam(0, 0.55, s * w / 2, S, 0.55, s * w / 2, 0.09, { ...HOLZ, open: true }); }
    m.gable(S / 2, hh * cos(a), 0, S, w, w * 0.72, { ...dach, ov: 0.18, og: 0.16, th: 0.07, hang: 0.03, gable: { ...BRETT } }); m.pop();
  });
}
// gemauerter Schornstein mit Abdeckplatte und Rauch
function schlot(m, x, y, z, w, d, h, o = {}) { mauer(m, x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2, o.st || BRUCH); m.box(x, y + h - 0.16, z, w + 0.12, 0.12, d + 0.12, { ...KAPPE, skip: '' }); m.box(x, y + h, z, w + 0.04, 0.09, d + 0.04, { ...KAPPE, skip: 'b' }); q4(m, x - w / 2 + 0.08, y + h + 0.095, z + d / 2 - 0.08, x + w / 2 - 0.08, y + h + 0.095, z + d / 2 - 0.08, x + w / 2 - 0.08, y + h + 0.095, z - d / 2 + 0.08, x - w / 2 + 0.08, y + h + 0.095, z - d / 2 + 0.08, { ...DUNKEL, c: P.soot }); if (o.rauch !== 0) m.anchor('smoke', x, y + h + 0.25, z, { s: o.rauch ?? 0.8 }); }
// Findlinge: x, z, Radius, Höhe des Mittelpunkts
const findlinge = (m, L, c = P.rock) => { for (const [x, z, r, y = 0.05] of L) m.blob(x, y, z, r, { c: dim(c, 0.78 + 0.3 * m.rnd()), lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.72, noise: 0.26, flat: true }); };
// Trockenmauer mit unruhiger Krone
function trockenmauer(m, ax, az, bx, bz, h, t = 0.3) {
  const L = hypot(bx - ax, bz - az), n = max(1, round(L / 0.62)); m.at(ax, 0, az, atan2(az - bz, bx - ax), m => { for (let i = 0; i < n; i++) { const x0 = L * i / n, x1 = L * (i + 1) / n, k = h * (0.86 + 0.28 * m.rnd()), q = t * (0.92 + 0.16 * m.rnd()); m.box((x0 + x1) / 2, -0.25, 0, x1 - x0 + 0.01, k + 0.25, q, { ...BRUCH, c: dim(P.rubble, 0.82 + 0.2 * m.rnd()), taper: 0.03, skip: 'b', topO: { lay: LAY.PLAIN, c: dim(P.stoneCap, 0.85 + 0.25 * m.rnd()) } }); } });
}
// Linienzug: ruft fn je Abschnitt mit ax, az, bx, bz und seiner Nummer
const zug = (L, fn) => { for (let i = 0; i + 1 < L.length; i++) fn(...L[i], ...L[i + 1], i); };
// Dachgaube nach +z: Vorderseite bei z, der Rest steckt im Dach
const gaube = (m, x, y, z, w, h, d, dach, wand = BRAUN) => { m.box(x, y, z - d / 2, w, h, d, { ...wand, rotUV: true, skip: 'bnt' }); luke(m, x, y + h * 0.2, z, w * 0.42, h * 0.62); m.gable(x, y + h, z - d / 2, w, d, w * 0.62, { ...dach, axis: 'z', ov: 0.1, og: 0.08, th: 0.06, ridge: false, hang: 0, gable: wand }); };
// Absatz: Bohlenboden auf zwei Unterzügen und vier Stützen, gelaender: Seiten s e n w
function absatz(m, x0, x1, y, z0, z1, tief, gel = '') { m.box((x0 + x1) / 2, y - 0.08, (z0 + z1) / 2, x1 - x0, 0.09, z1 - z0, { ...BRETT, skip: '' }); for (const x of [x0 + 0.08, x1 - 0.08]) { m.beam(x, y - 0.14, z0, x, y - 0.14, z1, 0.12, HOLZ); for (const z of [z0 + 0.1, z1 - 0.08]) m.beam(x, y - tief, z, x, y - 0.1, z, 0.12, HOLZ); } for (const [k, a, b, c, d] of [['s', x0, z1 - 0.05, x1, z1 - 0.05], ['n', x0, z0 + 0.05, x1, z0 + 0.05], ['e', x1 - 0.05, z0, x1 - 0.05, z1], ['w', x0 + 0.05, z0, x0 + 0.05, z1]]) if (gel.includes(k)) { m.beam(a, y + 0.6, b, c, y + 0.6, d, 0.07, HOLZ); for (const [u, v] of [[a, b], [c, d], [(a + c) / 2, (b + d) / 2]]) m.beam(u, y - 0.05, v, u, y + 0.62, v, 0.07, HOLZ); } }
// Alter: Stein, Putz und Holz fleckig, damit große Flächen leben. Glas, Glut und Tuch bleiben
const FEST = new Set([LAY.PLAIN, LAY.ASHLAR, LAY.RUBBLE, LAY.PLASTER, LAY.ROCK, LAY.SOIL, LAY.PLANKS, LAY.TIMBER, LAY.SHINGLE, LAY.TILE, LAY.THATCH]), DACH = new Set([LAY.SHINGLE, LAY.TILE, LAY.THATCH]);
function altern(m) { for (let i = 0, n = m.pos.length / 3; i < n; i++) { const lay = m.aux[i * 4]; if (!FEST.has(lay)) continue; const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], w = DACH.has(lay) ? 0.16 : 0.26, k = 1 - w / 2 + w * vnoise(x * 0.62 + y * 0.31 + 40, z * 0.62 - y * 0.27 + 40, 17); for (let q = 0; q < 3; q++) m.col[i * 3 + q] *= k; } }
// Tor im Hofzaun: zwei Pfosten und ein Sturz, der Weg bleibt 1,6 breit und mindestens 1,9 hoch
const torholz = (m, h, t, o = HOLZ, x = 0.95) => { for (const s of [-1, 1]) m.beam(s * x, -0.3, 4.15, s * x, h, 4.15, t, o); m.beam(-x - 0.3, h - 0.12, 4.15, x + 0.3, h - 0.12, 4.15, t * 0.9, o); };

// ---------- Irmhild: der Bau wächst den Fels hinauf ----------
const STEIN = lin('#666a6b'), GRAS = lin('#59623a'), GERUELL = lin('#6d6759');
// Felsklotz mit senkrechten Klüften und Schichtbänken. a, b: halbe Achsen der Krone, y0 bis y1, aus: Ausladung am Fuß
function fels(m, cx, cz, a, b, y0, y1, sd, n = 24, aus = 0.42) {
  const h = (i, j) => hash2(((i % n) + n) % n, j, sd), H = y1 - y0, S = max(1, round(H / 1.0)), PR = []; for (let s = 0; s < S; s++) { const t0 = s / S, t1 = (s + 1) / S, f = 1 - t0; PR.push([aus * (0.25 + 0.75 * f * f), t0 + (s ? 0.05 : 0)], [aus * (0.12 + 0.6 * f * f), t1 - 0.05]); } PR.push([-0.12, 1]);
  const G = PR.map(([e, t], j) => Array.from({ length: n }, (_, i) => { const w = -2 * PI * i / n + 0.14 * (h(i, 1) - 0.5), c = cos(w), s = sin(w), q = 0.72, u = sign(c) * abs(c) ** q, v = sign(s) * abs(s) ** q, k = e + (i & 1 ? 0.09 : -0.12) * (0.4 + 1.2 * h(i, 2)) + 0.26 * (h(i, 3) - 0.5) + 0.12 * (h(i, 10 + j) - 0.5), l = hypot(c * b, s * a) || 1; return V(cx + u * a + c * b / l * k, y0 + H * min(1, t) + (j && j < PR.length - 1 ? min(0.34, 0.1 * H) * (h(i, 30 + (j >> 1)) - 0.5) + 0.05 * (h(i, 40 + j) - 0.5) : j ? -0.22 * h(i, 4) ** 2 : 0), cz + v * b + s * a / l * k); }));
  const s3 = 1 / LAY_SCALE[LAY.ROCK], ao = p => 0.5 + 0.5 * min(1, max(0, (p.y - y0) / min(1.1, H))); let l = 0; for (let j = 0; j + 1 < G.length; j++) { for (let i = 0; i < n; i++) {
    const A = G[j][i], B = G[j][(i + 1) % n], C = G[j + 1][(i + 1) % n], D = G[j + 1][i], flach = j & 1, ton = dim(mix(STEIN, P.stoneWarm, 0.04 + 0.16 * h(i >> 1, 5 + (j >> 1))), 0.76 + 0.34 * h(i, 60 + j)), gr = flach && h(i, 70 + j) > 0.45, o = { lay: gr ? LAY.SOIL : LAY.ROCK, c: gr ? dim(mix(GRAS, GERUELL, h(i, 71)), 0.85 + 0.25 * h(i, 72)) : flach ? dim(ton, 1.16) : ton, ao, frei: 1 }, u0 = i / n * (a + b) * 3.4 * s3, u1 = (i + 1) / n * (a + b) * 3.4 * s3, uv = (p, u) => (flach ? [p.x * s3 * 2, p.z * s3 * 2] : [u, p.y * s3 + l]);
    m.tri(A, B, C, uv(A, u0), uv(B, u1), uv(C, u1), o); m.tri(A, C, D, uv(A, u0), uv(C, u1), uv(D, u0), o); } l += 0.13; }
  const K = G[G.length - 1], M = V(cx, y1 + 0.02, cz); for (let i = 0; i < n; i++) { const A = K[i], B = K[(i + 1) % n], w = vnoise(A.x * 0.9 + 20, A.z * 0.9 + 20, 7), o = { lay: LAY.SOIL, c: dim(mix(GERUELL, GRAS, max(0, w - 0.35) * 1.4), 0.9 + 0.2 * h(i, 80)), frei: 1, noAO: true }, uv = p => [p.x * 0.5, p.z * 0.5]; m.tri(M, A, B, uv(M), uv(A), uv(B), o); }
}
const LAERCHE = { c: mix(P.shingle, P.slateDark, 0.55), lay: LAY.SHINGLE }; // Lärchenschindeln, vom Schnee grau gebeizt
const KALKSTEIN = lin('#bbb5a6'); // heller Bruchstein, damit sich der Bau vom Fels trennt
const STUFEN = [1.2, 2.2, 3.3, 4.35]; // Höhen der Felsstufen
function berg(m) {
  fels(m, -0.1, -1.74, 3.78, 2.16, -0.35, STUFEN[0], 3, 34, 0.42); fels(m, 0.52, -2.02, 3.1, 1.92, 0.9, STUFEN[1], 11, 28, 0.3); fels(m, 1.28, -2.2, 2.2, 1.72, 1.9, STUFEN[2], 5, 24, 0.32); fels(m, 1.98, -2.38, 1.62, 1.5, 2.9, STUFEN[3], 8, 20, 0.34);
  fels(m, 3.72, -3.45, 0.34, 0.46, 0.9, 3.35, 21, 9, 0.3); fels(m, 3.62, -0.62, 0.36, 0.3, 0.6, 2.45, 27, 9, 0.28); fels(m, -3.75, -3.9, 0.3, 0.22, 0.5, 1.95, 31, 8, 0.24); // Zacken an den Flanken
  findlinge(m, [[3.98, 0.62, 0.4], [3.3, 0.98, 0.3], [-4.12, 0.72, 0.34], [2.4, 0.95, 0.2], [0.5, 0.98, 0.26], [3.92, -4.0, 0.3], [-3.92, -4.0, 0.32], [-0.5, 0.92, 0.17], [2.0, 0.3, 0.3, 1.1]], STEIN);
}
// Steinhaus auf einer Felsstufe, First entlang x: Fuß greift in den Fels, steiles Schindeldach
function kammer(m, x0, x1, z0, z1, y0, y1, h, o = {}) {
  const w = x1 - x0, d = z1 - z0, x = (x0 + x1) / 2, z = (z0 + z1) / 2, yo = o.holz ? y1 - o.holz : y1; mauer(m, x0 - 0.05, x1 + 0.05, y0 - 0.7, y0 + 0.18, z0 - 0.05, z1 + 0.05, { ...BRUCH, c: P.base }); m.box(x, y0 + 0.18, z, w + 0.1, 0.05, d + 0.1, { ...KAPPE, taper: 0.045, skip: 'b' }); mauer(m, x0, x1, y0 + 0.16, yo, z0, z1, { ...BRUCH, c: o.c || dim(KALKSTEIN, 0.94) }); ecken(m, x0, x1, y0 + 0.2, yo, z0, z1, o.ecken);
  if (o.holz) { m.box(x, yo, z, w + 0.22, o.holz, d + 0.22, { ...BRAUN, rotUV: true, skip: 't' }); for (const s of [-1, 1]) { for (const y of [yo + 0.06, y1 - 0.05]) m.beam(x0 - 0.13, y, z + s * (d / 2 + 0.12), x1 + 0.13, y, z + s * (d / 2 + 0.12), 0.12, HOLZ); for (const q of [-1, 1]) m.beam(x + q * (w / 2 + 0.06), yo, z + s * (d / 2 + 0.06), x + q * (w / 2 + 0.06), y1, z + s * (d / 2 + 0.06), 0.16, HOLZ); } }
  const g = o.holz ? 0.22 : 0; m.gable(x, y1, z, w + g, d + g, h, { ...LAERCHE, ov: 0.24, og: 0.15, th: 0.1, hang: 0.06, gable: { ...BRAUN, rotUV: true } }); m.at(x0 - g / 2, 0, z, -PI / 2, m => luke(m, 0, y1 + h * 0.26, 0.0, 0.26, 0.36));
}
// Turm auf der Spitze: Bruchstein, darüber ein vorkragendes Geschoss aus Holz und das steile Dach
function firnturm(m, x, z, b, y0, y1, hk, hd) {
  m.at(x, 0, z, 0, m => {
    mauer(m, -b - 0.12, b + 0.12, y0 - 0.9, y0 + 0.35, -b - 0.12, b + 0.12, { ...BRUCH, c: P.base }); m.box(0, y0 + 0.35, 0, b * 2 + 0.24, 0.1, b * 2 + 0.24, { ...KAPPE, taper: 0.11, skip: 'b' }); mauer(m, -b, b, y0 + 0.4, y1, -b, b, { ...BRUCH, c: KALKSTEIN }); ecken(m, -b, b, y0 + 0.45, y1 - 0.1, -b, b, undefined, dim(P.stoneCap, 1.12));
    const B = b + 0.26; seiten(m, (m, r) => { for (const q of [-0.8, 0, 0.8]) m.beam(q * b, y1 - 0.5, b - 0.02, q * b, y1 + 0.02, B - 0.04, 0.12, { ...HOLZ, open: true }); m.beam(-B, y1 + 0.07, B - 0.02, B, y1 + 0.07, B - 0.02, 0.15, HOLZ); m.beam(-B, y1 + hk - 0.05, B - 0.02, B, y1 + hk - 0.05, B - 0.02, 0.13, HOLZ); m.beam(-B + 0.06, y1, B - 0.04, -B + 0.06, y1 + hk, B - 0.04, 0.16, HOLZ); for (const q of [-0.5, 0.5]) luke(m, q * B, y1 + hk * 0.42, B, 0.26, 0.38, { laden: hk > 1.2 }); const yf = y0 + (y1 - y0) * 0.56; const hoch = y1 - y0 > 3; if (hoch) { fenster(m, 0.1, y0 + (y1 - y0) * 0.68, b, 0.32, 0.78); if (r !== 1) spalt(m, -0.42, y0 + (y1 - y0) * 0.46, b, 0.5); } else if (r !== 3) fenster(m, 0, yf, b, 0.32, 0.78); if (r !== 1) spalt(m, r & 1 ? 0.4 : -0.45, y0 + (y1 - y0) * 0.24, b, 0.5); if (r !== 3) gaube(m, 0, y1 + hk + hd * 0.2, (B + 0.26) * 0.8 + 0.06, 0.52, 0.5, 0.7, LAERCHE); });
    if (y1 - y0 > 3) { m.box(0, y0 + (y1 - y0) * 0.6, 0, b * 2 + 0.1, 0.11, b * 2 + 0.1, { ...KAPPE, skip: '' }); m.at(b, 0, 0, PI / 2, m => { const y = y0 + (y1 - y0) * 0.3; for (const s of [-1, 1]) m.beam(s * 0.24, y - 0.42, 0, s * 0.24, y + 0.02, 0.46, 0.13, HOLZ); m.box(0, y, 0.26, 0.7, 1.05, 0.52, { ...BRAUN, rotUV: true, skip: 'nt' }); luke(m, 0, y + 0.55, 0.52, 0.18, 0.24); m.lean(0, y + 1.05, 0.26, 0.74, 0.52, 0.34, { ...LAERCHE, ov: 0.1, sides: BRAUN }); }); }
    m.box(0, y1, 0, B * 2, hk, B * 2, { ...BRAUN, rotUV: true, skip: 't' }); m.hip(0, y1 + hk, 0, B * 2, B * 2, hd, { ...LAERCHE, ov: 0.26 }); if (y1 - y0 > 3) banner(m, 0.1, y0 + (y1 - y0) * 0.56, b, 0.62, 1.35, { ab: 0.12 }); fahne(m, 0, y1 + hk + hd - 0.1, 0, 0.95, 0.95, 0.5);
  });
}
function irmhild(m, l) {
  m.push(); m.scale(-1, 1, 1); berg(m); const [A, B, C, D] = STUFEN; // gespiegelt gebaut: Der Gipfel liegt links hinten, der Weg beginnt rechts, wo niemand am Feuer sitzt
  if (l === 0) { kammer(m, -4.0, -2.0, -3.15, -0.95, A, A + 1.35, 1.75, { holz: 0.75 }); firnturm(m, 1.95, -2.42, 1.0, D, D + 2.8, 1.1, 3.0); schlot(m, -3.35, A + 1.6, -2.5, 0.42, 0.42, 2.0);
    m.at(-3.0, 0, -0.95, 0, m => { tuer(m, 0.45, A + 0.02, 0.05, 0.5, 0.92); });
    stiege(m, -0.4, 0, 1.0, -2.3, A, 0.24, 0.76); stiege(m, -1.7, A, -0.3, -0.35, B, -0.35, 0.8); stiege(m, -0.2, B, -0.5, 1.15, D, -0.72, 0.75);
  } else { kammer(m, -4.05, -2.3, -3.2, -0.85, A, A + 1.6, 1.85, { holz: 0.8 }); kammer(m, -2.45, -0.7, -3.25, -0.95, B, B + 2.05, 1.95, { c: P.stoneWarm }); if (l > 1) kammer(m, -0.85, 1.0, -3.3, -1.05, C, C + 2.5, 2.05, { holz: 1.0 });
    firnturm(m, 1.98, -2.42, 1.04, D, l > 1 ? D + 5.3 : D + 3.8, l > 1 ? 1.35 : 1.2, l > 1 ? 4.1 : 3.5); schlot(m, -3.5, A + 1.9, -2.6, 0.42, 0.42, 2.1); schlot(m, -1.2, B + 2.6, -2.7, 0.46, 0.46, 2.0); if (l > 1) schlot(m, 0.2, C + 3.0, -2.8, 0.46, 0.46, 2.1, { rauch: 0 });
    m.at(0, 0, -0.95, 0, m => { fenster(m, -1.95, B + 1.0, 0, 0.3, 0.62, { laden: true }); fenster(m, -1.2, B + 1.0, 0, 0.3, 0.62, { laden: true }); }); if (l > 1) m.at(0, 0, -1.05, 0, m => { for (const x of [-0.45, 0.35]) luke(m, x, C + 1.8, 0.11, 0.3, 0.4, { laden: true }); tuer(m, 0.1, C + 0.05, 0.0); }); m.at(-3.2, 0, -0.85, 0, m => { tuer(m, 0.35, A + 0.02, 0.05, 0.5, 0.9); luke(m, -0.4, A + 1.05, 0.11, 0.28, 0.34); });
    stiege(m, -0.4, 0, 1.0, -2.3, A, 0.24, 0.76); gang(m, -2.75, A + 0.05, -0.12, l > 1 ? 0.35 : -0.55, l > 1 ? C + 0.05 : B + 0.05, -0.32, 0.86, 1.25, LAERCHE); if (l < 2) { absatz(m, -0.62, 0.0, B + 0.06, -0.96, 0.1, 0.9, 's'); stiege(m, -0.08, B + 0.06, -0.55, 1.12, D, -0.85, 0.78); } else { absatz(m, 0.26, 0.98, C + 0.06, -1.06, 0.1, 1.1, 'se'); stiege(m, 0.62, C + 0.06, -0.82, 1.36, D, -0.95, 0.62); } }
  // Holz für den Winter liegt unter einem Pultdach auf der untersten Stufe
  m.at(2.75, A - 0.05, 0.12, 0, m => { m.logs(0, 0, 0, 1.5, 4, { r: 0.09 }); if (l) { for (const s of [-1, 1]) { m.beam(s * 0.95, -0.4, 0.34, s * 0.95, 0.95, 0.34, 0.11, HOLZ); m.beam(s * 0.95, -0.4, -0.3, s * 0.95, 1.2, -0.3, 0.11, HOLZ); } m.lean(0, 0.95, 0, 2.0, 0.8, 0.3, { ...LAERCHE, ov: 0.12 }); } }); m.pop();
  // Hof: Trockenmauer im gebrochenen Zug von Fels zu Fels
  zug([[-4.2, 1.0], [-4.22, 3.15], [-3.2, 4.2], [-1.2, 4.2]], (a, b, c, d) => trockenmauer(m, a, b, c, d, l ? 0.8 : 0.5)); zug([[1.2, 4.2], [2.95, 4.18], [4.18, 3.5], [4.2, 1.2]], (a, b, c, d) => trockenmauer(m, a, b, c, d, l ? 0.8 : 0.5)); findlinge(m, [[4.08, 3.5, 0.29, 0.12], [-4.08, 3.14, 0.29, 0.14], [-3.2, 4.14, 0.24, 0.1], [4.08, 1.15, 0.29, 0.1], [2.95, 4.16, 0.21, 0.1]], STEIN);
  if (l) { for (const s of [-1, 1]) { mauer(m, s * 1.05 - 0.22, s * 1.05 + 0.22, -0.3, 2.1, 3.98, 4.42, { ...BRUCH, c: P.stone }); m.at(s * 1.05, 0, 4.42, 0, m => fackel(m, 0, 1.25, 0.0)); } m.beam(-1.4, 2.18, 4.2, 1.4, 2.18, 4.2, 0.2, HOLZ); m.gable(0, 2.26, 4.2, 2.5, 0.62, 0.8, { ...LAERCHE, ov: 0.16, og: 0.1, gable: BRAUN }); } else for (const s of [-1, 1]) { m.at(s * 1.08, 0, 4.2, s * 0.3, m => { m.box(0, -0.3, 0, 0.44, s > 0 ? 1.75 : 1.5, 0.36, { c: STEIN, lay: LAY.ROCK, taper: 0.07 }); fackel(m, 0, 1.0, 0.12); }); }
  lagerfeuer(m); ding(m, 'schlitten', 3.45, 1.55, 0.5, 5); ding(m, 'hackklotz', 3.62, 2.9, 0.3, 3); ding(m, 'holzstoss', 3.92, 2.2, -PI / 2, 7); m.barrel(-3.92, 0, 1.45); if (l) staender(m, 2.35, 0, 1.2, 0.1); altern(m);
}

// ---------- Eberwin: die Trommel über dem Schacht ----------
const SCHIEFER = lin('#7d776b'), ABRAUM = lin('#827766'), SEIL = { c: P.soot, lay: LAY.PLAIN, gerade: 1 };
// Liegendes Rundholz zwischen zwei Punkten
const rundholz = (m, ax, ay, az, bx, by, bz, r) => { const L = hypot(bx - ax, bz - az); m.at(ax, ay, az, atan2(az - bz, bx - ax), m => { m.push(); m.rotZ(-PI / 2); m.cyl(0, 0, 0, r, r * 0.94, L, 6, { c: dim(mix(P.woodGrey, P.oak, m.rnd()), 0.78 + 0.3 * m.rnd()), lay: LAY.BARK, bottom: true, topO: HELL }); m.pop(); }); };
// Ring zwischen zwei Halbmessern, von oben gesehen, und Wand eines Schachts, von innen gesehen
const ring = (m, x, z, r0, r1, y, n, o) => { for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n; q4(m, x + sin(a) * r1, y, z + cos(a) * r1, x + sin(b) * r1, y, z + cos(b) * r1, x + sin(b) * r0, y, z + cos(b) * r0, x + sin(a) * r0, y, z + cos(a) * r0, o); } };
const innenwand = (m, x, z, r, y0, y1, n, o) => { for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n; q4(m, x + sin(b) * r, y0, z + cos(b) * r, x + sin(a) * r, y0, z + cos(a) * r, x + sin(a) * r, y1, z + cos(a) * r, x + sin(b) * r, y1, z + cos(b) * r, o); } };
// Trommel: Anlauf, Schaft, auskragende Krone mit breiten Zinnen, innen offen bis auf den Boden der Hängebank
function trommel(m, R, T, l) {
  const n = 28, st = { ...BRUCH, c: SCHIEFER }, ri = R - 0.98, K = l ? 0.16 : 0; m.cyl(0, -0.35, 0, R + 0.24, R + 0.03, 1.35, n, { ...BRUCH, c: dim(P.base, 0.95), skip: 't' }); m.cyl(0, 0.98, 0, R + 0.06, R + 0.01, 0.1, n, { ...KAPPE, skip: 't' }); for (let y = 1.05; y < T - 0.32;) { const h = min(1.5, T - 0.3 - y); m.cyl(0, y, 0, R, R, h, n, { ...st, skip: 't' }); y += h; }
  if (l) { for (let i = 0; i < 26; i++) m.at(0, 0, 0, i * 2 * PI / 26, m => { q4(m, -0.09, T - 0.72, R - 0.01, 0.09, T - 0.72, R - 0.01, 0.09, T - 0.36, R + K, -0.09, T - 0.36, R + K, KAPPE); for (const s of [-1, 1]) { const A = V(s * 0.09, T - 0.72, R - 0.01), B = V(s * 0.09, T - 0.36, R + K), C = V(s * 0.09, T - 0.36, R - 0.02); s > 0 ? m.tri3(A, C, B, KAPPE) : m.tri3(A, B, C, KAPPE); } }); }
  m.cyl(0, T - 0.36, 0, R + K, R + K, 0.36, n, { ...st, skip: 't' }); ring(m, 0, 0, ri, R + K, T, n, { c: P.stoneCap, lay: LAY.COBBLE }); innenwand(m, 0, 0, ri, T - 1.5, T, n, { ...st, c: dim(SCHIEFER, 0.8), ao: p => 0.4 + 0.6 * max(0, min(1, (p.y - T + 1.5) / 1.5)) });
  if (l) { const k = 11; m.cyl(0, T, 0, R + K, R + K, 0.34, n, { ...st, skip: 't' }); innenwand(m, 0, 0, R + K - 0.36, T, T + 0.34, n, st); ring(m, 0, 0, R + K - 0.36, R + K, T + 0.34, n, KAPPE); for (let i = 0; i < k; i++) m.at(0, 0, 0, (i + 0.5) * 2 * PI / k, m => { m.box(0, T + 0.3, R + K - 0.2, 0.92, 0.5, 0.36, { ...st, skip: 'b' }); m.box(0, T + 0.8, R + K - 0.2, 1.0, 0.08, 0.46, { ...KAPPE, skip: '' }); }); } else { const k = 44; for (let i = 0; i < k; i++) m.at(0, 0, 0, i * 2 * PI / k, m => { const h = 0.72 + 0.14 * m.rnd(); m.cyl(0, T - 0.25, R - 0.1, 0.17, 0.16, h, 5, { c: dim(P.woodGrey, 0.75 + 0.35 * m.rnd()), lay: LAY.BARK, skip: 't' }); m.cone(0, T - 0.25 + h, R - 0.1, 0.16, 0.17, 5, HELL); }); }
  // Hängebank: Bohlen um das Schachtloch
  const y = T - 1.05; ring(m, 0, 0, 0, ri, y, 16, { ...BRETT, ao: 0.6 }); kiste(m, -0.52, 0.52, y, y + 0.02, -0.52, 0.52, DUNKEL); for (const s of [-1, 1]) { m.beam(-0.7, y + 0.09, s * 0.58, 0.7, y + 0.09, s * 0.58, 0.18, HOLZ); m.beam(s * 0.58, y + 0.09, -0.6, s * 0.58, y + 0.09, 0.6, 0.18, HOLZ); }
  for (let i = 0; i < 8; i++) if (i !== 2) m.at(0, 0, 0, i * PI / 4 + 0.35, m => { if (i & 1 && T > 3) fenster(m, 0, T * 0.56, R - 0.02, 0.3, 0.64); else spalt(m, 0, T * 0.45, R - 0.015, 0.5); });
}
// Fördergerüst: vier schräge Stiele, Kreuzstreben, oben offen die große Seilscheibe. Das Seil läuft links in den Schacht und rechts zum Göpel
function geruest(m, y0, y1, b0, b1, r) {
  const t = 0.25, E = (s, q, y) => { const b = b0 + (b1 - b0) * (y - y0) / (y1 - y0); return [s * b, y, q * b]; }; for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(...E(s, q, y0), ...E(s, q, y1), t, HOLZ);
  const Y = y1 - y0 > 4.6 ? [y0 + 1.15, y0 + (y1 - y0) * 0.6, y1 - 0.35] : [y0 + 1.15, y1 - 0.35], K = [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]; for (const y of Y) for (const [a, b] of K) m.beam(...E(...a, y), ...E(...b, y), 0.17, HOLZ); for (let i = 0; i + 1 < Y.length; i++) for (const [a, b] of K) { m.beam(...E(...a, Y[i]), ...E(...b, Y[i + 1]), 0.12, { ...HOLZ, open: true }); m.beam(...E(...b, Y[i]), ...E(...a, Y[i + 1]), 0.12, { ...HOLZ, open: true }); }
  const yr = y1 + 0.3 + r * 0.3; for (const s of [-1, 1]) { m.box(0.05, y1 - 0.02, s * (b1 + 0.02), b1 * 2 + 0.95, 0.2, 0.24, { ...HOLZ, skip: '' }); for (const x of [-0.34, 0.44]) m.beam(x, y1 + 0.16, s * 0.27, 0.05, yr + 0.08, s * 0.27, 0.13, HOLZ); m.box(0.05, yr - 0.09, s * 0.27, 0.34, 0.2, 0.2, { ...HOLZ, skip: '' }); m.beam(-b1 - 0.35, y1 + 0.14, s * (b1 + 0.3), b1 + 0.45, y1 + 0.14, s * (b1 + 0.3), 0.09, HOLZ); }
  m.box(0.05, y1 + 0.15, -b1 - 0.24, b1 * 2 + 0.8, 0.06, 0.36, { ...BRETT, skip: '' }); m.box(0.05, y1 + 0.15, b1 + 0.24, b1 * 2 + 0.8, 0.06, 0.36, { ...BRETT, skip: '' }); m.anchor('seilscheibe', 0.05, yr, 0); m.beam(0.05, yr, -0.42, 0.05, yr, 0.42, 0.12, EISEN);
  m.beam(0.05 - r, yr, 0, 0.05 - r, y0 + 0.4, 0, 0.055, { ...SEIL, open: true }); m.cyl(0.05 - r, y0 + 0.12, 0, 0.18, 0.23, 0.42, 8, { c: P.wood, lay: LAY.PLANKS, bottom: true, topO: { c: lin('#55504a'), lay: LAY.ROCK } }); return yr;
}
// Halde aus taubem Gestein. kast: Höhe der Blockwand, die sie rechts und hinten hält. Nach vorn und links rutscht sie frei aus
function halde(m, cx, cz, a, b, h, sd, kast) {
  const n = 26, PR = [[1.0, -0.12], [0.93, 0.13], [0.7, 0.47], [0.46, 0.8], [0.29, 0.98]], G = PR.map(([k, t], j) => Array.from({ length: n }, (_, i) => { const w = -2 * PI * i / n, c = cos(w), s = sin(w), q = 0.62, u = sign(c) * abs(c) ** q, v = sign(s) * abs(s) ** q, hinten = min(1, max(0, (max(u, -v) - 0.55) / 0.3)), r = k * (1 + (j ? 0.12 : 0.04) * (hash2(i, 3, sd) - 0.5) + 0.05 * (hash2(i, j + 9, sd) - 0.5)); return V(cx + u * a * min(1, r) + 0.2 * t, max(h * t, j ? kast * hinten * (1 + 0.12 * j) : -9), cz + v * b * min(1, r) - 0.2 * t); })), K = V(cx + 0.2, h * 0.985, cz - 0.2), g = (j, i) => G[max(0, min(4, j))][(i + n) % n], N = (j, i) => (j > 4 ? V(0, 1, 0) : g(j, i + 1).clone().sub(g(j, i - 1)).cross((j < 4 ? g(j + 1, i) : K).clone().sub(g(max(0, j - 1), i))).normalize());
  for (let j = 0; j < 5; j++) for (let i = 0; i < n; i++) { const o = { lay: LAY.SOIL, noAO: true, c: dim(mix(ABRAUM, i % 4 ? STEIN : lin('#7a5f45'), 0.5 * hash2(i, 5, sd)), 0.8 + 0.36 * hash2(i, j + 20, sd)) }, u = p => [(p.x + p.z * 0.4) * 0.9, (p.y * 1.3 + p.z * 0.5) * 0.9], A = g(j, i), B = g(j, i + 1); if (j === 4) { m.tri(A, B, K, u(A), u(B), u(K), o, N(4, i), N(4, i + 1), V(0, 1, 0)); continue; } const C = g(j + 1, i + 1), D = g(j + 1, i); m.tri(A, B, C, u(A), u(B), u(C), o, N(j, i), N(j, i + 1), N(j + 1, i + 1)); m.tri(A, C, D, u(A), u(C), u(D), o, N(j, i), N(j + 1, i + 1), N(j + 1, i)); }
  for (let i = 0; i < 16; i++) { const w = i * 0.55 + 2.2, k = 0.86 + 0.16 * m.rnd(), x = cx + cos(w) * a * k, z = cz + sin(w) * b * k; if (x < cx + 0.7 && z > cz - 0.7) findlinge(m, [[x, z, 0.1 + 0.13 * m.rnd(), 0.08]], ABRAUM); }
  const hoch = k => { for (let j = 1; j < PR.length; j++) if (k >= PR[j][0]) return PR[j][1] + (PR[j - 1][1] - PR[j][1]) * (k - PR[j][0]) / (PR[j - 1][0] - PR[j][0]); return 0.98; }; for (let i = 0; i < 20; i++) { const w = 1.2 + 3.4 * m.rnd(), k = 0.34 + 0.52 * m.rnd(), t = hoch(k), r = 0.07 + 0.1 * m.rnd() * k; findlinge(m, [[cx + cos(w) * a * k + 0.2 * t, cz + sin(w) * b * k - 0.2 * t, r, h * t - r * 0.7]], i % 3 ? ABRAUM : STEIN); }
  if (kast) { const X = cx + a + 0.02, Z = cz - b - 0.02, k = round(kast / 0.24), r = kast / k * 0.54; for (let i = 0; i < k; i++) { const y = (i + 0.5) * kast / k; rundholz(m, X, y, cz + b * 0.62, X, y, Z - 0.16, r); rundholz(m, cx - a * 0.62, y + r * 0.5, Z, X + 0.16, y + r * 0.5, Z, r); } for (let i = 0; i < 4; i++) { m.beam(X + 0.08, -0.3, cz + b * 0.55 - i * 0.84, X + 0.06, kast + 0.18, cz + b * 0.55 - i * 0.84, 0.16, HOLZ); m.beam(cx - a * 0.55 + i * 0.84, -0.3, Z - 0.08, cx - a * 0.55 + i * 0.84, kast + 0.18, Z - 0.06, 0.16, HOLZ); } }
}
// Göpelhaus: achteckiges, breites Zeltdach über dem Rundgang der Pferde, vorn offen
function goepel(m, R, hw, hd, l) {
  const k = 1 / cos(PI / 8); m.cyl(0, -0.05, 0, R + 0.1, R + 0.02, 0.1, 16, { c: P.mud, lay: LAY.SOIL, noAO: true }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4 + PI / 8, m => { m.beam(0, -0.2, R, 0, hw, R, 0.17, HOLZ); }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => { const w = 2 * R * Math.tan(PI / 8) * 0.96, z = R * cos(PI / 8) - 0.02; m.beam(-w / 2, hw - 0.06, z, w / 2, hw - 0.06, z, 0.15, HOLZ); if (i > 1 && i < 7) m.box(0, 0, z, w, l ? hw : hw * 0.6, 0.06, { ...BRETT, c: dim(P.woodGrey, 0.8 + 0.2 * m.rnd()), rotUV: true, skip: 'b' }); else m.beam(-w / 2, 0.55, z, w / 2, 0.55, z, 0.09, { ...HOLZ, open: true }); });
  m.cyl(0, 0, 0, 0.17, 0.15, hw + hd * 0.6, 8, { ...HOLZ, skip: 't' }); m.beam(-R * 0.75, 0.72, -0.25, R * 0.75, 0.72, 0.25, 0.13, HOLZ); m.beam(0.2, 0.72, R * 0.7, -0.2, 0.72, -R * 0.7, 0.13, HOLZ); m.cyl(0, 1.02, 0, 0.42, 0.42, 0.36, 10, { ...BRAUN, bottom: true });
  const e = 0.24, D = SCHINDEL; m.at(0, 0, 0, PI / 8, m => { m.cyl(0, hw - 0.1, 0, (R + e) * k * 0.985, 0.34, hd, 8, { ...D, flat: true }); m.cyl(0, hw - 0.17, 0, (R + e) * k * 0.97, (R + e) * k * 0.985, 0.07, 8, { ...HOLZ, flat: true, skip: 't', bottom: true }); m.cyl(0, hw + hd - 0.18, 0, 0.3, 0.3, 0.36, 8, { ...DUNKEL, skip: 't' }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => m.beam(0, hw + hd - 0.2, 0.3, 0, hw + hd + 0.2, 0.3, 0.07, HOLZ)); m.cyl(0, hw + hd + 0.16, 0, 0.52, 0.02, 0.46, 8, { ...D, flat: true, bottom: true }); });
}
// Laufsteg auf Böcken
function steg(m, ax, ay, az, bx, by, bz, w, boden) {
  const L = hypot(bx - ax, bz - az), n = max(2, round(L / 1.05)); m.at(ax, 0, az, atan2(az - bz, bx - ax), m => { for (const s of [-1, 1]) m.beam(-0.1, ay - 0.1, s * w * 0.36, L, by - 0.1, s * w * 0.36, 0.13, HOLZ); for (let i = 0, k = round(L / 0.24); i < k; i++) { const t = (i + 0.5) / k; m.box(L * t, ay + (by - ay) * t - 0.03, 0, L / k - 0.02, 0.05, w * (0.94 + 0.1 * m.rnd()), { ...BRETT, c: dim(P.woodGrey, 0.8 + 0.35 * m.rnd()), skip: 'b' }); } for (let i = 1; i < n; i++) { const t = i / n, y = ay + (by - ay) * t - 0.12; for (const s of [-1, 1]) m.beam(L * t, boden, s * w * 0.62, L * t, y, s * w * 0.3, 0.12, HOLZ); m.beam(L * t, y * 0.45, -w * 0.5, L * t, y * 0.45, w * 0.5, 0.08, { ...HOLZ, open: true }); } });
}
// Flacher Wall aus Abraum entlang eines Zugs, an den Enden läuft er aus
function wall(m, L, b, h) {
  const Q = []; for (let i = 0; i + 1 < L.length; i++) { const [ax, az] = L[i], [bx, bz] = L[i + 1], n = max(1, round(hypot(bx - ax, bz - az) / 0.42)); for (let k = i ? 1 : 0; k <= n; k++) Q.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
  const N = Q.length, PR = [[-1, 0], [-0.55, 0.62], [0, 1], [0.6, 0.55], [1, 0]], G = Q.map(([x, z], i) => { const a = Q[max(0, i - 1)], c = Q[min(N - 1, i + 1)], l = hypot(c[0] - a[0], c[1] - a[1]), nx = (c[1] - a[1]) / l, nz = -(c[0] - a[0]) / l, e = i && i < N - 1 ? 1 : 0.35, f = (0.72 + 0.55 * hash2(i, 4, 33)) * e, g = (0.8 + 0.4 * hash2(i, 5, 33)) * (e < 1 ? 0.6 : 1); return PR.map(([q, t]) => V(x + nx * q * b * g, t * h * f - (t ? 0 : 0.08), z + nz * q * b * g)); });
  for (let i = 0; i + 1 < N; i++) for (let k = 0; k < 4; k++) { const o = { lay: LAY.SOIL, c: dim(ABRAUM, 0.78 + 0.34 * hash2(i, k, 35)), noAO: true }; m.quad(G[i][k], G[i + 1][k], G[i + 1][k + 1], G[i][k + 1], o); } for (let i = 0; i < N; i++) { const e = i && i < N - 1 ? 1 : 0.6; for (const q of i & 1 ? [-0.3, 0.45] : [0.1]) { const r = (0.12 + 0.12 * m.rnd()) * e * (Q[i][0] > -3.4 ? 0.75 : 1); findlinge(m, [[Q[i][0] + 0.16 * (m.rnd() - 0.5) - 0.1 * q * sign(Q[i][0]), Q[i][1] + 0.3 * q * (abs(Q[i][0]) > 4 ? 1 : 0.4), r, e < 1 ? 0.06 : h * (0.45 + 0.35 * m.rnd())]], m.rnd() > 0.4 ? ABRAUM : STEIN); } }
}
const SCHEIBE = [0.72, 0.8, 0.88]; // Halbmesser der Seilscheibe je Stufe
function eberwin(m, l) {
  const R = [2.34, 2.44, 2.5][l], T = [2.2, 2.7, 3.2][l], X = -1.72, Z = -1.74, GX = 2.66, GZ = -0.5, GR = [1.25, 1.4, 1.46][l], top = [6.9, 8.2, 9.7][l], hw = [1.05, 1.15, 1.25][l], hd = [1.35, 1.55, 1.75][l], rad = SCHEIBE[l], yT = l ? 1.35 : 0.85, w0 = 0.86; let yr;
  m.at(X, 0, Z, 0, m => { trommel(m, R, T, l); yr = geruest(m, T - 1.05, top, l ? 1.02 : 0.92, 0.3, rad); for (const s of [-1, 1]) { m.beam(0.3, top - 0.1, s * 0.24, R - 0.5, T + 0.02, s * 0.9, 0.23, HOLZ); m.beam(0.3 + (R - 0.8) * 0.45, top - 0.1 + (T - top) * 0.45, s * 0.53, 0.62, T + (top - T) * 0.3, s * 0.62, 0.12, { ...HOLZ, open: true }); } schlot(m, -R + 0.66, T - 0.1, -0.7, 0.5, 0.5, l ? 1.75 : 1.3);
    // Stollenmund am Fuß, daneben der hohe Eingang mit Holztreppe
    m.at(0, 0, 0, -0.1, m => { const z = R + 0.18; kiste(m, -0.66, 0.66, -0.1, 1.24, R - 0.1, z, { ...BRUCH, c: P.base }, 'bn'); q4(m, -0.42, 0, z + 0.02, 0.42, 0, z + 0.02, 0.36, 1.04, z + 0.02, -0.36, 1.04, z + 0.02, DUNKEL); for (const s of [-1, 1]) m.beam(s * 0.5, -0.1, z + 0.07, s * 0.42, 1.08, z + 0.07, 0.19, HOLZ); m.beam(-0.72, 1.15, z + 0.07, 0.72, 1.15, z + 0.07, 0.22, HOLZ); for (const s of [-0.17, 0.17]) m.beam(s, 0.03, z, s, 0.03, z + 0.5, 0.07, { ...HOLZ, open: true }); });
    m.at(0, 0, 0, w0, m => { tuer(m, 0, yT, R - 0.01, 0.56, 1.02); m.box(0, yT - 0.1, R + 0.4, 1.1, 0.1, 0.84, { ...BRETT, skip: '' }); for (const s of [-0.48, 0.48]) { m.beam(s, -0.2, R + 0.74, s, yT + 0.66, R + 0.74, 0.1, HOLZ); m.beam(s, yT + 0.6, R, s, yT + 0.6, R + 0.74, 0.07, HOLZ); } });
  });
  { const d = R + 0.87, px = X + sin(w0) * d, pz = Z + cos(w0) * d, L = yT * 0.88; stiege(m, px + sin(w0) * L, 0, pz + cos(w0) * L, px, yT, pz, 0.8); }
  m.at(GX, 0, GZ, 0, m => goepel(m, GR, hw, hd, l)); const gy = hw + hd + 0.05, dx = GX - X, dz = GZ - Z; for (const [s, y] of [[1, yr + rad], [-1, yr - rad * 0.7]]) m.beam(X + 0.1 + (s > 0 ? 0 : rad * 0.72), y, Z, X + dx, gy, Z + dz + s * 0.06, 0.055, { ...SEIL, open: true });
  // Halde hinter dem Göpel, der Laufsteg bringt den Abraum von der Trommel herüber
  const H = [1.95, 2.8, 3.5][l]; halde(m, 2.62, -2.64, 1.62, 1.6, H, 5, [0, 0.95, 1.7][l]); if (l) { steg(m, X + R * 0.96, T + 0.02, Z - R * 0.22, 2.62, H + 0.04, -2.85, 0.74, 0); m.at(0, H + 0.08, 0, 0, m => ding(m, 'schubkarre', 2.5, -2.86, -1.3, 4)); }
  // Hof: niedriger Wall aus Abraum, rechts Bohlen und Grubenholz, am Tor Schlägel und Eisen gekreuzt
  const hz = l ? 0.95 : 0.7; wall(m, [[-4.12, 1.1], [-4.14, 3.16], [-3.2, 4.14], [-1.35, 4.2]], 0.24, l ? 0.42 : 0.34); zug([[1.2, 4.2], [3.0, 4.2], [4.2, 3.3], [4.2, 1.3]], (ax, az, bx, bz) => { const L = hypot(bx - ax, bz - az), n = max(1, round(L / 1.0)); m.at(ax, 0, az, atan2(az - bz, bx - ax), m => { for (let i = 0; i <= n; i++) m.beam(L * i / n, -0.25, 0, L * i / n, hz + 0.12, 0, 0.14, HOLZ); for (const y of [0.1, 0.38, 0.66]) if (y < hz - 0.1) for (let i = 0; i < n; i++) m.box(L * (i + 0.5) / n, y + 0.04 * m.rnd(), 0.06 + (i & 1) * 0.02, L / n + 0.05, 0.25, 0.05, { ...BRETT, c: dim(P.woodGrey, 0.72 + 0.35 * m.rnd()), skip: '' }); }); });
  const ht = l ? 2.3 : 2.05; torholz(m, ht, 0.24); for (const s of [-1, 1]) { m.beam(-s * 0.4, ht - 0.14, 4.24, s * 0.42, ht + 0.82, 4.24, 0.075, HELL); m.box(s * 0.42, ht + 0.74, 4.24, 0.36, 0.16, 0.15, { ...EISEN, skip: '' }); fackel(m, s * 0.95, 1.2, 4.28); }
  lagerfeuer(m); m.logs(3.62, 0, 1.72, 1.0, 4, { r: 0.085 }); m.crate(3.9, 0, 2.3, 0.36); ding(m, 'schubkarre', 3.82, 3.0, PI / 2, 6); fahne(m, X - R * 0.62, T, Z + R * 0.62, 2.0, 1.0, 0.54); if (l) m.at(X, 0, Z, 0.34, m => banner(m, 0, T - 0.42, R + 0.14, 0.66, 1.3, { ab: 0.12 })); altern(m);
}

// ---------- Adelheid: drei Flügel um den offenen Hof ----------
// Flügel, First entlang x im eigenen Rahmen, Hofseite nach +z. L, B: Länge und Breite, y1 Traufe, h Firsthöhe
function fluegel(m, x, z, ry, L, B, y1, h, dach, o = {}) {
  m.at(x, 0, z, ry, m => { const w = o.wand || PUTZ, hs = o.hs ?? 0.5; mauer(m, -L / 2 - 0.07, L / 2 + 0.07, -0.35, hs, -B / 2 - 0.07, B / 2 + 0.07, { ...BRUCH, c: P.base }); m.box(0, hs, 0, L + 0.14, 0.06, B + 0.14, { ...KAPPE, taper: 0.06, skip: 'b' }); if (o.fach) m.timberFrame(0, hs + 0.05, 0, L, y1 - hs - 0.05, B, { c: w.c, tc: P.oak, bay: 1.0, mid: false, sd: o.sd || 0 }); else mauer(m, -L / 2, L / 2, hs + 0.05, y1, -B / 2, B / 2, w);
    m.gable(0, y1, 0, L, B, h, { ...dach, ov: o.ov ?? 0.26, og: 0.16, th: 0.1, hang: 0.1, gable: o.giebel || w }); if (o.hof) m.at(0, 0, B / 2, 0, o.hof); if (o.aussen) m.at(0, 0, -B / 2, PI, o.aussen); if (o.kopf) m.at(L / 2, 0, 0, PI / 2, o.kopf); if (o.ende) m.at(-L / 2, 0, 0, -PI / 2, o.ende); });
}
// Die große Küche: gedrungener Block, darüber eine steinerne Rauchhaube so breit wie ein Haus, an den Ecken vier Schlote, zuoberst die offene Laterne. Vorbild: die Klosterküche von Fontevraud, um 1160
function kueche(m, x, z, b, y1, yh, bl, hl, ys, l) {
  m.at(x, 0, z, 0, m => { const W = { ...BRUCH, c: P.stoneWarm }, H = l ? { c: P.stone, lay: LAY.SHINGLE } : { ...BRUCH, c: mix(P.stoneWarm, P.stone, 0.4) }; mauer(m, -b - 0.1, b + 0.1, -0.35, 0.6, -b - 0.1, b + 0.1, { ...BRUCH, c: P.base }); m.box(0, 0.6, 0, b * 2 + 0.2, 0.08, b * 2 + 0.2, { ...KAPPE, taper: 0.09, skip: 'b' }); mauer(m, -b, b, 0.62, y1, -b, b, W); ecken(m, -b, b, 0.62, y1, -b, b); m.box(0, y1, 0, b * 2 + 0.24, 0.14, b * 2 + 0.24, { ...KAPPE, skip: '' });
    const n = 4, a = i => b - 0.06 + (bl - b + 0.06) * i / n; for (let i = 0; i < n; i++) { const u = y1 + 0.14 + (yh - y1 - 0.14) * i / n, k = (yh - y1 - 0.14) / n; m.box(0, u, 0, a(i) * 2, k, a(i) * 2, { ...H, taper: a(i) - a(i + 1), skip: 'bt' }); if (i) { const g = a(i) + 0.035; m.box(0, u - 0.05, 0, g * 2, 0.09, g * 2, { ...KAPPE, taper: 0.03, skip: 'b' }); } }
    for (const [s, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) schlot(m, s * (b - 0.2), y1, q * (b - 0.2), 0.46, 0.46, ys - y1, { st: W, rauch: s * q > 0 ? 0.75 : 0 });
    m.box(0, yh, 0, bl * 2 + 0.16, 0.12, bl * 2 + 0.16, { ...KAPPE, skip: '' }); m.box(0, yh + 0.1, 0, bl * 2 - 0.16, hl, bl * 2 - 0.16, { c: P.soot, lay: LAY.PLAIN, skip: 'bt' }); for (const [s, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) m.box(s * (bl - 0.1), yh + 0.1, q * (bl - 0.1), 0.2, hl, 0.2, { c: P.stone, lay: LAY.PLAIN }); m.hip(0, yh + 0.1 + hl, 0, bl * 2 + 0.06, bl * 2 + 0.06, bl * 1.1, { c: P.stoneDark, lay: LAY.SHINGLE, ov: 0.14 }); m.anchor('smoke', 0, yh + hl + 0.2, 0, { s: 1.2 });
    // offener Herdbogen zum Hof: drinnen brennt es Tag und Nacht
    m.at(0, 0, b, 0, m => { const w = 0.92, yk = l ? 1.0 : 0.88, B = bogenpunkte(0, yk, w, 7), R = bogenpunkte(0, yk, w + 0.2, 7), st = { c: P.stoneCap, lay: LAY.PLAIN }, e = 0.1; vieleck(m, [[-w, 0.02], [w, 0.02], ...B], 0.115, DUNKEL); vieleck(m, [[-w * 0.62, 0.03], [w * 0.62, 0.03], [w * 0.5, 0.3], [w * 0.12, 0.44], [-w * 0.42, 0.34]], 0.125, { c: [0.3, 0.05, 0.004], lay: LAY.EMBER }); for (let i = 0; i < 7; i++) { const p = B[i], q = B[i + 1], u = R[i + 1], v = R[i]; q4(m, p[0], p[1], 0.1 + e, v[0], v[1], 0.1 + e, u[0], u[1], 0.1 + e, q[0], q[1], 0.1 + e, { ...st, c: dim(P.stoneCap, i & 1 ? 0.9 : 1.08) }); q4(m, v[0], v[1], 0.1 + e, v[0], v[1], 0, u[0], u[1], 0, u[0], u[1], 0.1 + e, st); q4(m, q[0], q[1], 0.1 + e, q[0], q[1], 0.1, p[0], p[1], 0.1, p[0], p[1], 0.1 + e, st); } for (const s of [-1, 1]) kiste(m, s > 0 ? w : -w - 0.2, s > 0 ? w + 0.2 : -w, 0, yk, 0, 0.1 + e, st, 'bn'); });
  });
}
// Hoflaube: Pultdach auf Pfosten vor einer Flügelwand, w lang
const laube = (m, w, y, dach, t = 0.72) => { m.lean(0, y, t / 2, w, t, 0.42, { ...dach, ov: 0.12 }); const n = max(2, round(w / 0.95)); for (let i = 0; i <= n; i++) { const x = -w / 2 + 0.08 + (w - 0.16) * i / n; m.beam(x, -0.1, t - 0.04, x, y + 0.02, t - 0.04, 0.11, HOLZ); if (i < n) for (const s of [0, 1]) m.beam(x + (s ? (w - 0.16) / n : 0), y - 0.34, t - 0.04, x + (w - 0.16) / n * (s ? 0.72 : 0.28), y - 0.04, t - 0.04, 0.07, { ...HOLZ, open: true }); } m.beam(-w / 2, y - 0.02, t - 0.04, w / 2, y - 0.02, t - 0.04, 0.12, HOLZ); };
// Backofen: Lehmkuppel mit Feuerloch, eigener Schlot
function backofen(m, x, z, r) { m.at(x, 0, z, 0, m => { m.cyl(0, -0.1, 0, r + 0.08, r + 0.03, 0.42, 12, { ...BRUCH, c: P.base }); m.blob(0, 0.3, 0, r, { c: P.plasterOchre, lay: LAY.PLASTER, half: true, nu: 12, nv: 4, sq: 0.92, noise: 0.04 }); vieleck(m, [[-0.2, 0.4], [0.2, 0.4], ...bogenpunkte(0, 0.55, 0.2, 5)], r * 0.93, { ...DUNKEL }); vieleck(m, [[-0.13, 0.4], [0.13, 0.4], [0.1, 0.48], [-0.1, 0.48]], r * 0.93 + 0.01, { c: [0.2, 0.031, 0.001], lay: LAY.EMBER }); kiste(m, -0.3, 0.3, 0.3, 0.38, r * 0.85, r + 0.12, KAPPE, 'n'); }); }
// Runder Chor am Kopf eines Flügels, Halbkreis nach +z, mit halbem Kegeldach
function chor(m, x, z, r, y1, h, w, dach) {
  const n = 10, a = { a0: 0, a1: PI }; m.cyl(x, -0.35, z, r + 0.08, r + 0.06, 0.9, n, { ...BRUCH, c: P.base, ...a, skip: 't' }); m.cyl(x, 0.55, z, r + 0.06, r, 0.06, n, { ...KAPPE, ...a, skip: 't' }); m.cyl(x, 0.6, z, r, r, y1 - 0.6, n, { ...w, ...a, skip: 't' }); m.cyl(x, y1 - 0.12, z, r + 0.04, r + 0.07, 0.12, n, { ...KAPPE, ...a, skip: 't' }); m.cyl(x, y1 - 0.04, z, r + 0.2, 0.03, h, n, { ...dach, ...a, bottom: true });
  for (const t of [-0.95, 0, 0.95]) m.at(x, 0, z, t, m => fenster(m, 0, 0.85, r - 0.005, 0.2, 0.62, { f: 0.06 }));
}
// Tafel mit Bänken, Brot und Schüsseln
function tafel(m, x, z, ry, L) { m.at(x, 0, z, ry, m => { m.box(0, 0.38, 0, L, 0.06, 0.46, { c: P.woodPale, lay: LAY.PLANKS, skip: '' }); for (const s of [-1, 1]) { m.box(s * L * 0.38, 0, 0, 0.08, 0.38, 0.36, { ...HOLZ }); m.box(0, 0.2, s * 0.46, L, 0.05, 0.2, { ...BRETT, skip: '' }); for (const q of [-1, 1]) m.box(q * L * 0.4, 0, s * 0.46, 0.06, 0.2, 0.16, HOLZ); } for (let i = 0; i < 7; i++) m.blob(-L * 0.42 + L * 0.14 * i, 0.44, 0.12 * (i & 1 ? 1 : -1), 0.075, { c: i % 3 ? lin('#9a6f3e') : P.linen, lay: LAY.PLAIN, half: true, nu: 6, nv: 3, noise: 0.1, sq: 0.8 }); }); }
// Kessel am Dreibein über dem Hoffeuer
function kessel(m, x, z) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.beam(x + sin(a) * 0.62, -0.05, z + cos(a) * 0.62, x - sin(a) * 0.05, 1.78, z - cos(a) * 0.05, 0.075, HOLZ); } m.beam(x, 0.95, z, x, 1.72, z, 0.025, { ...EISEN, open: true }); m.cyl(x, 0.62, z, 0.2, 0.3, 0.12, 10, { ...EISEN, bottom: true, skip: 't' }); m.cyl(x, 0.74, z, 0.3, 0.27, 0.24, 10, { ...EISEN, topO: { c: lin('#5d4a30'), lay: LAY.PLAIN } }); }
// Beet mit Kräutern hinter niedrigem Flechtrand
function beet(m, x0, x1, z0, z1) { kiste(m, x0, x1, 0, 0.12, z0, z1, { c: P.mud, lay: LAY.SOIL }, 'b'); for (const [a, b, c, d] of [[x0, z1, x1, z1], [x1, z1, x1, z0], [x1, z0, x0, z0], [x0, z0, x0, z1]]) m.beam(a, 0.12, b, c, 0.12, d, 0.09, { c: P.woodPale, lay: LAY.WICKER, open: true }); const nx = max(1, round((x1 - x0) / 0.3)), nz = max(1, round((z1 - z0) / 0.3)); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) m.blob(x0 + (x1 - x0) * (i + 0.5) / nx, 0.17, z0 + (z1 - z0) * (k + 0.5) / nz, 0.115, { c: (i + k) % 3 ? P.leaf : P.moss, lay: LAY.LEAF, nu: 6, nv: 3, half: true, noise: 0.25 }); }
function adelheid(m, l) {
  const D = l ? ZIEGEL : { c: mix(P.shingle, P.tileOld, 0.35), lay: LAY.SHINGLE }, WARM = { ...BRUCH, c: P.stoneWarm }, y1 = [1.35, 1.72, 1.85][l], h = [1.6, 1.6, 1.65][l], W = { c: l ? P.plasterWarm : P.plaster, lay: LAY.PLASTER }, yb = [1.45, 1.95, 2.45][l], hb = [1.7, 1.75, 1.8][l], fach = l < 1, hs = l ? 0.55 : 0.4, O = { wand: W, hs, fach };
  const F = (m, L, y, g = 0.6) => { for (const x of L) l ? fenster(m, x, y, 0, 0.3, g, { laden: true }) : luke(m, x, y, 0.03, 0.3, 0.36, { laden: true }); };
  // Hauptflügel hinten mit dem Saal, in seiner Mitte die Küche, links das Backhaus, rechts das Spital
  const bk = [1.58, 1.66, 1.74][l], KY = [[2.3, 6.2, 4.7], [2.75, 7.35, 5.7], [3.3, 8.6, 6.8]][l], kz = -2.68; fluegel(m, 0, -3.1, 0, 8.6, 2.2, yb, hb, D, { ...O, kopf: m => F(m, [-0.5, 0.5], [0.7, 0.9, 1.25][l]), ende: m => F(m, [-0.5, 0.5], [0.7, 0.9, 1.25][l]), aussen: m => F(m, [-3.4, -2.2, 2.2, 3.4], [0.7, 0.9, 1.25][l]) });
  fluegel(m, -3.14, -0.9, -PI / 2, 2.9, 2.1, y1, h, D, { ...O, sd: 4, aussen: m => { F(m, [-0.7], 0.8); tuer(m, 0.35, 0.05, 0.08, 0.5, 1.0); }, hof: m => { F(m, [-0.95, 0.75], 0.8); tuer(m, -0.1, 0.05, 0.08, 0.5, 1.0); } });
  fluegel(m, 3.16, -0.94, PI / 2, 2.72, 2.1, y1, h, D, { ...O, sd: 9, aussen: m => F(m, [-0.8, 0.35], 0.8), hof: m => { F(m, [-0.85, 0.85], 0.8); tuer(m, 0, 0.05, 0.08, 0.5, 1.0); } });
  kueche(m, 0, kz, bk, KY[0], KY[1], [0.46, 0.5, 0.55][l], l ? 0.72 : 0.58, KY[2], l);
  if (l) chor(m, 3.2, 0.36, 0.76, y1 - 0.25, 1.05, W, D); else m.at(3.2, 0, 0.42, 0, m => { tuer(m, 0, 0.05, 0.09, 0.56, 1.02); m.lean(0, 1.2, 0.3, 1.3, 0.55, 0.28, { ...D, ov: 0.12 }); for (const s of [-1, 1]) m.beam(s * 0.62, -0.1, 0.52, s * 0.62, 1.22, 0.52, 0.11, HOLZ); });
  // schwere Kamine auf den Firsten
  for (const s of [-1, 1]) schlot(m, s * 3.35, yb + hb * 0.4, -3.42, [0.62, 0.74, 0.86][l], 0.5, hb * 0.6 + [0.7, 0.85, 1.0][l], { st: WARM, rauch: s > 0 ? 0.7 : 0 });
  backofen(m, -3.45, 0.72, 0.42); schlot(m, -2.72, -0.2, 0.76, 0.46, 0.4, y1 + h + 0.75, { rauch: 0.6, st: WARM });
  // Dachreiter mit der Spitalglocke
  m.at(3.2, 0, -0.1, 0, m => { const y = y1 + h, b = 0.25; m.box(0, y - 0.4, 0, b * 2 + 0.12, 0.5, b * 2 + 0.12, { ...BRAUN, skip: 'b' }); for (const [s, q] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) m.beam(s * b, y, q * b, s * b, y + 0.86, q * b, 0.1, HOLZ); m.cone(0, y + 0.32, 0, 0.15, 0.32, 8, { c: P.gold, lay: LAY.METAL, bottom: true }); m.hip(0, y + 0.86, 0, b * 2 + 0.12, b * 2 + 0.12, 0.8, { ...SCHINDEL, ov: 0.1 }); m.beam(0, y + 1.59, 0, 0, y + 2.06, 0, 0.055, EISEN); m.beam(-0.14, y + 1.88, 0, 0.14, y + 1.88, 0, 0.055, EISEN); });
  if (l) { m.at(-2.13, 0, -0.6, PI / 2, m => laube(m, 2.3, 1.34, D)); m.at(2.15, 0, -0.6, -PI / 2, m => laube(m, 2.0, 1.34, D)); }
  // offener Hof: Tafel, Brunnen, Kessel über dem Feuer, Kräuterbeete statt einer Mauer
  if (l) q4(m, -2.1, 0.028, 1.15, 2.1, 0.028, 1.15, 2.1, 0.028, -1.95, -2.1, 0.028, -1.95, { c: P.stoneCap, lay: LAY.COBBLE, noAO: true, ao: 0.95 }); tafel(m, l ? -0.35 : -0.5, -0.08, 0.06, l ? 1.7 : 1.5); if (l) brunnen(m, 0.75, 0.62); else m.barrel(1.0, 0, 0.4); lagerfeuer(m); Object.assign(m.anchors.fire.at(-1), { s: 0.62, kind: 'kesselfeuer', y: 0.08, h: 0.34, r: 0.34 }); kessel(m, -2.2, 2.6); // Kochfeuer, kleiner als anderswo
  for (const s of [-1, 1]) { beet(m, s > 0 ? 1.35 : -2.75, s > 0 ? 2.75 : -1.35, 4.06, 4.4); if (l) beet(m, s > 0 ? 3.85 : -4.38, s > 0 ? 4.38 : -3.85, 1.7, 3.1); m.beam(s * 0.95, -0.25, 4.18, s * 0.95, 2.05, 4.18, 0.16, HOLZ); m.at(s * 0.95, 0, 4.18, 0, m => fackel(m, 0, 1.15, 0.08)); zug(s > 0 ? [[2.95, 4.2], [4.2, 4.2], [4.2, 3.3]] : [[-4.2, 3.3], [-4.2, 4.2], [-2.95, 4.2]], (a, b, c, d) => m.fence(a, b, c, d, { h: 0.5, wicker: true })); }
  { const n = 6, B = bogenpunkte(0, 2.0, 0.95, n, 0.55); for (let i = 0; i < n; i++) { m.beam(B[i][0], B[i][1], 4.18, B[i + 1][0], B[i + 1][1], 4.18, 0.13, HOLZ); } banner(m, 0, 2.44, 4.2, 0.42, 0.44, { ab: 0.06, frei: true }); }
  ding(m, 'saecke', -3.9, 1.55, 0.6, 3); ding(m, 'korb', -3.55, 1.35, 0.2, 5); if (!l) { m.at(-4.05, 0, 2.4, PI / 2, m => m.logs(0, 0, 0, 1.1, 3, { r: 0.085 })); ding(m, 'waescheleine', 3.7, 2.2, PI / 2 + 0.2, 4); } fahne(m, 0, KY[1] + (l ? 1.34 : 1.14), kz, 0.85, 1.0, 0.52); if (l) banner(m, 0, KY[0] - 0.08, kz + 0.02 + bk, 0.52, [0, 0.6, 1.1][l], { ab: 0.1 }); altern(m);
}

// ---------- Hiltrud: der Blockturm auf Pfählen über der langen Halle ----------
const RUSSIG = { c: lin('#2a2624'), lay: LAY.SHINGLE }, PFAHL = { c: lin('#594c3e'), lay: LAY.TIMBER }, KOHLHOLZ = { c: lin('#211e1c'), lay: LAY.TIMBER }, DUNKELBRETT = { c: lin('#5d5143'), lay: LAY.PLANKS }, ERDE = { c: lin('#4a4032'), lay: LAY.SOIL };
// Farbe aller Ecken ab n0 dämpfen: geteertes und angekohltes Holz aus denselben Bausteinen
const toenen = (m, n0, f) => { for (let i = n0; i < m.col.length; i++) m.col[i] *= f[i % 3]; };
// Pfahlreihe, die Spitzen im Feuer gehärtet
function palisade(m, h, ax, az, bx, bz, ab) { const L = hypot(bx - ax, bz - az), n = round(L / 0.2); for (let i = ab ? 1 : 0; i <= n; i++) { const k = h * (0.84 + 0.34 * m.rnd()), x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, r = 0.088 + 0.018 * m.rnd(); m.cyl(x, -0.2, z, r, r * 0.94, k + 0.02, 5, { c: dim(mix(P.woodGrey, P.oak, m.rnd()), 0.72 + 0.3 * m.rnd()), lay: LAY.BARK, skip: 't' }); m.cyl(x, k - 0.18, z, r * 0.95, r * 0.8, 0.16, 5, { ...KOHLHOLZ, skip: 't' }); m.cone(x, k - 0.02, z, r * 0.8, 0.2, 5, KOHLHOLZ); } for (const y of [h * 0.5]) m.beam(ax, y, az, bx, y, bz, 0.09, { ...PFAHL, open: true }); }
// Rauchluke: erhöhtes Dach auf dem First, darunter ist es offen
function rauchluke(m, x, y, L, s = 0.9) { m.box(x, y - 0.25, 0, L, 0.62, 0.62, { c: P.soot, lay: LAY.PLANKS, skip: 'b' }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(x + a * L / 2, y - 0.4, b * 0.32, x + a * L / 2, y + 0.52, b * 0.32, 0.09, PFAHL); m.gable(x, y + 0.48, 0, L, 0.7, 0.46, { ...RUSSIG, ov: 0.22, og: 0.18, th: 0.08, gable: false, hang: 0.03 }); m.anchor('smoke', x, y + 0.95, 0, { s, dark: 1 }); }
// Halle, First entlang x: niedrige Bohlenwände zwischen Ständern, tief gezogenes verkohltes Dach, gekreuzte Windbretter
function langhalle(m, x0, x1, z, B, y0, hw, hr, l) {
  const L = x1 - x0, x = (x0 + x1) / 2, k = hr / (B / 2), y1 = y0 + hw; m.at(x, 0, z, 0, m => {
    m.box(0, -0.35, 0, L + 0.7, y0 + 0.35, B + 0.7, { ...ERDE, taper: 0.22, skip: 'b' }); mauer(m, -L / 2 - 0.05, L / 2 + 0.05, y0 - 0.1, y0 + (l ? 0.55 : 0.2), -B / 2 - 0.05, B / 2 + 0.05, { ...BRUCH, c: P.base }); m.box(0, y0 + 0.2, 0, L, hw - 0.2, B, { ...DUNKELBRETT, rotUV: true, skip: 'bt' });
    for (const s of [-1, 1]) { const n = round(L / 1.15); for (let i = 0; i <= n; i++) m.beam(-L / 2 + L * i / n, y0, s * (B / 2 + 0.03), -L / 2 + L * i / n, y1 - 0.12, s * (B / 2 + 0.03), 0.16, PFAHL); m.beam(-L / 2 - 0.2, y1 - 0.2, s * (B / 2 + 0.02), L / 2 + 0.2, y1 - 0.2, s * (B / 2 + 0.02), 0.16, PFAHL); }
    m.gable(0, y1, 0, L, B, hr, { ...RUSSIG, ov: 0.42, og: 0.36, th: 0.14, sag: 0.12, gable: { ...DUNKELBRETT, rotUV: true } });
    for (const s of [-1, 1]) { for (const q of [-1, 1]) m.beam(s * (L / 2 + 0.38), y1 - 0.42 * k + 0.02, q * (B / 2 + 0.42), s * (L / 2 + 0.38), y1 + hr + 0.6, -q * 0.28, 0.13, PFAHL); m.at(s * L / 2, 0, 0, s * PI / 2, m => { m.beam(-B / 2, y1 + 0.04, 0.05, B / 2, y1 + 0.04, 0.05, 0.16, PFAHL); m.beam(0, y1, 0.05, 0, y1 + hr - 0.1, 0.05, 0.13, PFAHL); luke(m, -0.45, y1 + hr * 0.22, 0.02, 0.26, 0.32); luke(m, 0.45, y1 + hr * 0.22, 0.02, 0.26, 0.32); }); }
  });
}
// Das Hochhaus: ein breites Blockhaus auf sechs schweren Pfählen, die neben der Halle im Boden stehen. yp: Höhe des Bodens, darunter ist Luft.
// Mit Absicht lang und schwer statt schmal: Ihre hölzernen Mauertürme stehen auch auf Beinen, tragen aber nur eine offene Plattform. a, b: halbe Länge und Tiefe
function pfahlturm(m, x, z, ys, yp, bz, l) {
  const a = [1.62, 1.78, 1.92][l], b = [1.08, 1.14, 1.2][l], h = [1.75, 1.45, 1.5][l], ho = [0, 0.95, 1.12][l], hr = [1.7, 1.9, 2.1][l], tz = b + 0.02, X = [-a * 0.84, 0, a * 0.84], E = (i, q, y) => { const k = (y + 0.35) / (yp + 0.35); return [X[i] * (1.1 - 0.1 * k), y, q * (bz + (tz - bz) * k)]; }; m.at(x, 0, z, 0, m => {
    for (const i of [0, 1, 2]) for (const q of [-1, 1]) { m.beam(...E(i, q, -0.35), ...E(i, q, yp), 0.34, PFAHL); findlinge(m, [[X[i] * 1.1 + 0.05, q * (bz + 0.04), 0.26, 0.02]]); }
    // Riegel dicht über dem First, darüber Kopfbänder nach beiden Seiten: Zwischen Halle und Haus bleibt Luft
    for (const q of [-1, 1]) { m.beam(...E(0, q, ys + 0.08), ...E(2, q, ys + 0.08), 0.2, PFAHL); for (const i of [0, 1, 2]) for (const s of [-1, 1]) if (X[i] + s * 0.1 > X[0] - 0.05 && X[i] + s * 0.1 < X[2] + 0.05) { const A = E(i, q, yp - 1.0), B = E(i, q, yp - 0.12); m.beam(...A, B[0] + s * 0.72, yp - 0.12, B[2], 0.15, { ...PFAHL, open: true }); } }
    for (const i of [0, 1, 2]) { m.beam(...E(i, -1, ys + 0.08), ...E(i, 1, ys + 0.08), 0.17, PFAHL); for (const q of [-1, 1]) { const A = E(i, q, yp - 1.0); m.beam(...A, A[0], yp - 0.12, A[2] - q * 0.66, 0.14, { ...PFAHL, open: true }); } }
    m.beam(...E(0, -1, 0.9), ...E(1, -1, ys * 0.8), 0.13, { ...PFAHL, open: true }); m.beam(...E(2, -1, 0.9), ...E(1, -1, ys * 0.8), 0.13, { ...PFAHL, open: true }); 
    // Boden, unteres Geschoss aus Rundholz, vorn und hinten ein Umgang
    const g = b + 0.55, A = a + 0.5; for (let i = -3; i <= 3; i++) m.beam(i * A / 3.15, yp - 0.02, -g - 0.1, i * A / 3.15, yp - 0.02, g + 0.1, 0.17, PFAHL); m.box(0, yp + 0.05, 0, A * 2, 0.1, g * 2, { ...DUNKELBRETT, skip: '' });
    const n0 = m.col.length; block(m, a, b, yp + 0.14, yp + 0.14 + h, 0.125); toenen(m, n0, [0.62, 0.57, 0.53]); let y = yp + 0.14 + h, L = a + 0.2, D = b + 0.2; if (!ho) y += 0.1; // das Dach liegt über den Köpfen der Balken
    for (const q of [-1, 1]) m.at(0, 0, 0, q > 0 ? 0 : PI, m => { for (const u of [-0.62, 0.62]) luke(m, u * a, yp + 0.6, b + 0.02, 0.34, 0.42, { c: P.oakLight }); m.box(0, yp + 0.15, g - 0.05, A * 2 - (q > 0 ? 0.9 : 0), 0.5, 0.05, { ...DUNKELBRETT, rotUV: true, skip: '' }); m.beam(-A, yp + 0.7, g - 0.05, A - (q > 0 ? 0.0 : 0), yp + 0.7, g - 0.05, 0.1, PFAHL); });
    m.at(-a, 0, 0, -PI / 2, m => { fenster(m, 0.15, yp + 0.15, 0.02, 0.52, 1.0, { tuer: 1, c: P.oakLight, f: 0.09 }); }); m.at(a, 0, 0, PI / 2, m => luke(m, 0, yp + 0.6, 0.02, 0.34, 0.42, { c: P.oakLight }));
    // ab Stufe 1 ein vorkragendes Obergeschoss aus Bohlen
    if (ho) { const V = 0.28; L = a + V; D = b + V; for (const q of [-1, 1]) for (const u of [-0.85, -0.3, 0.3, 0.85]) m.beam(u * a, y - 0.45, q * b, u * a, y + 0.02, q * (D - 0.04), 0.12, { ...PFAHL, open: true }); m.box(0, y, 0, L * 2, ho, D * 2, { ...DUNKELBRETT, rotUV: true, skip: '' }); for (const q of [-1, 1]) { for (const u of [0.07, ho - 0.05]) { m.beam(-L - 0.04, y + u, q * D, L + 0.04, y + u, q * D, 0.14, PFAHL); m.beam(q * L, y + u, -D - 0.04, q * L, y + u, D + 0.04, 0.14, PFAHL); } for (const i of [-1, -0.33, 0.33, 1]) m.beam(i * L, y, q * D, i * L, y + ho, q * D, 0.16, PFAHL); m.at(0, 0, 0, q > 0 ? 0 : PI, m => { for (const u of [-0.66, 0, 0.66]) luke(m, u * L, y + 0.32, D + 0.01, 0.32, 0.36, { laden: true, lc: P.oak }); }); } y += ho; }
    // Dach wie auf der Halle: steil, verkohlt, gekreuzte Windbretter, auf dem First die Rauchluke
    const k = hr / D; m.gable(0, y, 0, L * 2, D * 2, hr, { ...RUSSIG, ov: 0.3, og: 0.42, th: 0.14, sag: 0.05, gable: { ...DUNKELBRETT, rotUV: true } }); for (const s of [-1, 1]) { for (const q of [-1, 1]) m.beam(s * (L + 0.44), y - 0.3 * k + 0.02, q * (D + 0.3), s * (L + 0.44), y + hr + 0.62, -q * 0.3, 0.14, PFAHL); m.at(s * L, 0, 0, s * PI / 2, m => { m.beam(-D, y + 0.04, 0.05, D, y + 0.04, 0.05, 0.16, PFAHL); luke(m, 0, y + hr * 0.3, 0.02, 0.36, 0.42); }); }
    rauchluke(m, -a * 0.36, y + hr, 1.25, 0.8); fahne(m, a * 0.72, y + hr - 0.1, 0, 1.25, 1.05, 0.54);
  });
}
// Kohlenmeiler: mit Erde und Rasen gedeckter Haufen, raucht aus der Kappe
function meiler(m, x, z, r) { m.blob(x, -0.05, z, r, { c: lin('#38312a'), lay: LAY.SOIL, half: true, nu: 12, nv: 5, sq: 1.12, noise: 0.07 }); m.cyl(x, r * 1.02, z, 0.13, 0.1, 0.1, 7, { c: P.soot, lay: LAY.PLAIN }); for (let i = 0; i < 9; i++) m.at(x, 0, z, i * 0.7 + 0.2, m => m.beam(0, 0.05, r * 1.02, 0.02, 0.34, r * 0.94, 0.1, { c: dim(P.woodGrey, 0.7 + 0.4 * m.rnd()), lay: LAY.BARK })); m.anchor('smoke', x, r * 1.15, z, { s: 0.55 }); }
function hiltrud(m, l) {
  const x0 = [-3.95, -4.0, -4.0][l], x1 = [2.9, 3.85, 3.95][l], B = [2.6, 2.8, 2.9][l], hw = [1.0, 1.2, 1.35][l], hr = [2.0, 2.2, 2.35][l], y0 = 0.3, Z = -2.12, TX = [1.35, 1.55, 1.6][l], first = y0 + hw + hr, yp = first + [2.1, 2.4, 2.7][l], bz = B / 2 + 0.62;
  langhalle(m, x0, x1, Z, B, y0, hw, hr, l); m.at(0, 0, Z, 0, m => { rauchluke(m, l ? -2.75 : -2.2, first, 1.15); if (l) rauchluke(m, -0.7, first, 1.0, 0.7); }); pfahlturm(m, TX, Z, first + 0.18, yp, bz, l);
  // Tür der Halle zwischen den vorderen Pfählen, in der letzten Stufe unter einem Quergiebel
  m.at(TX, 0, Z + B / 2, 0, m => { tuer(m, 0, y0 + 0.02, 0.06, 0.62, 1.05, { c: P.oakLight }); m.box(0, 0, 0.55, 1.1, y0, 0.5, { ...BRUCH, c: P.base }); if (l > 1) { m.gable(0, y0 + hw + 0.1, -0.35, 1.7, 2.1, 1.45, { ...RUSSIG, axis: 'z', ov: 0.26, og: 0.12, th: 0.12, gable: { ...DUNKELBRETT, rotUV: true }, hang: 0.03 }); for (const s of [-1, 1]) m.beam(s * 0.78, 0, 0.66, s * 0.78, y0 + hw + 0.05, 0.66, 0.17, PFAHL); } else { m.lean(0, y0 + 1.12, 0.32, 1.2, 0.62, 0.25, { ...RUSSIG, ov: 0.1 }); for (const s of [-1, 1]) { m.beam(s * 0.52, 0, 0.6, s * 0.52, y0 + 1.16, 0.6, 0.12, PFAHL); m.beam(s * 0.52, y0 + 1.1, 0, s * 0.52, y0 + 1.1, 0.64, 0.09, PFAHL); } } }); for (const x of l ? [-3.2, -1.6, -0.2, 3.3] : [-3.0, -1.2]) m.at(0, 0, Z + B / 2, 0, m => luke(m, x, y0 + hw * 0.5, 0.05, 0.34, 0.3, { laden: true, lc: P.oak }));
  // lange Stiege zum Turm in zwei Läufen, dazwischen ein Absatz auf Pfählen
  const zs = Z + bz + 0.32, ym = yp * 0.5, xe = TX - [2.2, 2.36, 2.5][l], xm = (xe - 3.95) / 2; stiege(m, -3.95, 0, zs, xm - 0.28, ym, zs, 0.62, { holz: PFAHL, brett: DUNKELBRETT }); m.box(xm, ym - 0.08, zs, 0.7, 0.09, 0.74, { ...DUNKELBRETT, skip: '' }); for (const s of [-0.3, 0.3]) for (const q of [-0.3, 0.3]) m.beam(xm + s, -0.3, zs + q, xm + s, ym, zs + q, 0.13, { ...PFAHL, open: true });
  stiege(m, xm + 0.28, ym, zs, xe, yp + 0.1, Z + 1.2, 0.62, { holz: PFAHL, brett: DUNKELBRETT });
  meiler(m, 3.62, 0.72, 0.62); if (l > 1) meiler(m, -4.0 + 0.1, 1.0, 0.42);
  // Hof: angekohlte Palisade, Torstämme
  const hp = [0.95, 1.2, 1.45][l]; for (const s of [-1, 1]) zug([[1.14, 4.28], [2.45, 4.2], [3.6, 3.72], [4.18, 2.75], [4.26, 1.3]].map(([x, z]) => [s * x, z]), (...p) => palisade(m, hp, ...p)); { const h = 2.15 + 0.15 * l; for (const s of [-1, 1]) { m.cyl(s * 0.98, -0.3, 4.2, 0.17, 0.14, h + (s > 0 ? 1.0 : 0.75), 7, { ...PFAHL, lay: LAY.BARK, skip: 't' }); m.cyl(s * 0.98, h + (s > 0 ? 0.52 : 0.27), 4.2, 0.152, 0.125, 0.2, 7, { ...KOHLHOLZ, skip: 't' }); m.cone(s * 0.98, h + (s > 0 ? 0.7 : 0.45), 4.2, 0.128, 0.26, 7, KOHLHOLZ); fackel(m, s * 0.98, 1.25, 4.35); } m.beam(-1.3, h - 0.1, 4.2, 1.3, h, 4.2, 0.2, PFAHL); if (l) banner(m, 0, h - 0.04, 4.26, 0.42, 0.24, { ab: 0.06, frei: true }); }
  lagerfeuer(m); m.logs(3.62, 0, 1.78, 1.0, 4, { r: 0.085 }); ding(m, 'hackklotz', 3.62, 2.75, 0.4, 2); ding(m, 'reisig', 4.0, 2.35, -PI / 2, 5); ding(m, 'korb', -3.85, 1.7, 0.4, 3); if (l) m.at(TX, 0, Z, 0, m => banner(m, 0, yp + 0.7, [0, 1.72, 1.78][l], 0.72, 1.25, { ab: 0.1 })); altern(m);
}

// Die Seilscheibe dreht sich beim Fördern gemächlich hin und her: ein Kübel hinauf, einer hinab
eberwin.teile = [{ name: 'seilscheibe', when: 'immer', axis: 'z', swing: 6, speed: 0.16, make: (k, l) => k.wheel(0, 0, 0, SCHEIBE[l], { t: 0.16, c: P.woodPale }) }];

export const K3 = { irmhild, eberwin, adelheid, hiltrud };
