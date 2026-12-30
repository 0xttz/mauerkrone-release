// Danziger Speicher mit Kran: schmales, hohes Lagerhaus (unten Backstein, oben Fachwerk), daneben ein Kran mit Tretrad zwischen zwei Rundtuermen.
// Vorbild fuer den Kran ist das Krantor von 1442 bis 1444, stark verkleinert, das Tretrad liegt hier offen, damit man es sieht. Belege in docs/research/ordensland.md, Abschnitt 8.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { q4, kiste, seiten, bogensteine, torwand } from './burg.js';
import { ding } from './dinge.js';
import { schlitz, WAND } from './orden-burg.js';
import { schild, zahnfries, windenbalken, luke } from './danzig-burg.js';

const PI = Math.PI, { cos, sin, round } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, BRETT = { c: mix(P.oakLight, P.woodGrey, 0.35), lay: LAY.PLANKS }, BOHLE = { c: P.woodGrey, lay: LAY.PLANKS }, FUSS = { c: P.rubble, lay: LAY.RUBBLE }, DACH = { c: P.tileDark, lay: LAY.TILE }, SEIL = { c: P.linen, lay: LAY.PLAIN }, DUNKEL = { c: lin('#17161a'), noAO: true }, EISEN = { c: P.iron, lay: LAY.METAL }, FORM = { c: P.brickDark, lay: LAY.BRICK };
const KX = 1.5, RAD = [KX, 5.2, -0.1]; // Mitte des Krans, Achse des Tretrads

function speicher(m) {
  const B = 2.6, z0 = -3.3, z1 = 1.45, L = z1 - z0, y1 = 2.5; m.at(-1.5, 0, (z0 + z1) / 2, 0, m => {
    m.box(0, -0.35, 0, B + 0.2, 0.75, L + 0.2, { ...FUSS, taper: 0.09 }); m.box(0, 0.4, 0, B, y1 - 0.4, L, { ...WAND, skip: 'bt' }); for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, m => zahnfries(m, B / 2, L / 2, y1 - 0.28));
    let y = y1; for (let i = 0; i < 3; i++) { const e = 0.08 * (i + 1); m.box(0, y, 0, B + e * 2 + 0.06, 0.1, L + e * 2 + 0.06, { ...HOLZ, skip: '' }); m.timberFrame(0, y + 0.1, 0, B + e * 2, 0.95, L + e * 2, { c: i === 1 ? P.plasterWarm : P.plaster, tc: P.oak, bay: 0.85, sd: 5 + i }); y += 1.05; }
    const BG = B + 0.5, LG = L + 0.5, h = 2.7; m.gable(0, y, 0, BG, LG, h, { axis: 'z', ...DACH, ov: 0.18, og: 0.12, sag: 0.05, gable: { c: P.plaster, lay: LAY.PLASTER } });
    for (const s of [1, -1]) m.at(0, y, s * (LG / 2 + 0.01), s > 0 ? 0 : PI, m => { m.beam(-BG / 2, 0.05, 0.02, BG / 2, 0.05, 0.02, 0.12, HOLZ); for (const q of [0.42, 0.72]) m.beam(-BG / 2 * (1 - q), h * q, 0.02, BG / 2 * (1 - q), h * q, 0.02, 0.1, HOLZ); for (const x of [-0.8, -0.4, 0.4, 0.8]) m.beam(x, 0.05, 0.02, x, h * (1 - Math.abs(x) / (BG / 2)) - 0.06, 0.02, 0.09, HOLZ); luke(m, 0, 0.22, 0.03, 0.56, 0.72); luke(m, 0, h * 0.5, 0.03, 0.42, 0.5); });
    m.at(0, 0, L / 2, 0, m => { for (let i = 0; i < 3; i++) luke(m, 0, y1 + 0.2 + 1.05 * i, 0.08 * (i + 1) + 0.085, 0.56, 0.74); torbogen(m, 0, 0.62, 1.55); for (const x of [-0.86, 0.86]) schlitz(m, x, 1.0, 0, 0.6); schild(m, 0, 2.02, 0.02, 0.32); windenbalken(m, 0, y + h * 0.86, 0.3, 0.85, 4.4); });
    for (const s of [1, -1]) m.at(s * B / 2, 0, 0, s * PI / 2, m => { for (const x of [-1.6, 0, 1.6]) schlitz(m, x, 1.1, 0, 0.6); });
  });
}
// Rundbogentor aus Bohlen mit Backsteingewaende vor der Wand
function torbogen(m, x, r, h) { const n = 8, yk = h - r, B = Array.from({ length: n + 1 }, (_, i) => [x + cos(PI * i / n) * r, yk + sin(PI * i / n) * r]), z = 0.02, o = { c: P.woodPale, lay: LAY.PLANKS }; q4(m, x - r, 0, z, x + r, 0, z, x + r, yk, z, x - r, yk, z, o); for (let i = 0; i < n; i++) q4(m, x, yk, z, ...B[i], z, ...B[i + 1], z, ...B[i + 1], z, o); m.at(x, 0, 0, 0, m => { bogensteine(m, r, yk, 0, 9, 0.15, { c1: P.brickDark, c2: P.brickPale, e: 0.07 }); for (const s of [-1, 1]) kiste(m, s > 0 ? r : -r - 0.15, s > 0 ? r + 0.15 : -r, 0, yk, 0, 0.07, FORM, 'bn'); }); m.beam(x, 0, z + 0.03, x, h, z + 0.03, 0.05, HOLZ); for (const y of [0.35, 0.85]) for (const s of [-1, 1]) m.beam(x + s * r * 0.92, y, z + 0.03, x + s * 0.12, y, z + 0.03, 0.05, EISEN); }
// Tretrad um die Achse x: zwei Kraenze, Speichen, Trittbohlen
function tretrad(k) {
  const R = 0.88, b = 0.42, n = 14, p = i => [cos(i * 2 * PI / n) * R, sin(i * 2 * PI / n) * R]; for (const s of [-1, 1]) { for (let i = 0; i < n; i++) { const [a, c] = p(i), [d, e] = p(i + 1); k.beam(s * b, a, c, s * b, d, e, 0.1, HOLZ); } for (let i = 0; i < 4; i++) { const [a, c] = p(i * n / 8); k.beam(s * b, a, c, s * b, -a, -c, 0.075, HOLZ); } }
  for (let i = 0; i < n; i++) { const [a, c] = p(i + 0.5); k.push(); k.move(0, a * 0.95, c * 0.95); k.rotX((i + 0.5) * 2 * PI / n); k.box(0, -0.02, 0, b * 2, 0.04, 0.34, { ...BRETT, c: dim(BRETT.c, 0.85 + 0.3 * k.rnd()), skip: '' }); k.pop(); } k.push(); k.move(-0.78, 0, 0); k.rotZ(-PI / 2); k.cyl(0, 0, 0, 0.09, 0.09, 1.56, 8, { ...HOLZ, bottom: true }); k.pop(); k.push(); k.move(0.5, 0, 0); k.rotZ(-PI / 2); k.cyl(0, 0, 0, 0.13, 0.13, 0.18, 8, { ...SEIL, bottom: true }); k.pop();
}
function kran(m) {
  const hx = 0.92, zv = 0.35, zh = -1.7, y1 = 4.05, y2 = 6.3, y3 = 7.55; m.at(KX, 0, 0, 0, m => {
    // Unterbau aus Backstein mit Durchfahrt, seitlich zwei Rundtuerme
    m.box(0, -0.35, (zv + zh) / 2, hx * 2 + 0.16, 0.75, zv - zh + 0.16, { ...FUSS, taper: 0.07 }); m.box(0, 0.4, (zv + zh) / 2 - 0.02, hx * 2, y1 - 0.4, zv - zh - 0.04, { ...WAND, skip: 'b' }); torwand(m, -0.7, 0.7, 0, y1, zv, 0.42, 1.2, { ...WAND, spitz: 1.2 }); m.at(0, 0, zv - 0.03, 0, m => torbogen(m, 0, 0.42, 1.62)); schild(m, 0, 2.7, zv, 0.62);
    for (const s of [-1, 1]) m.at(s * 0.98, 0, -0.1, 0, m => { const r = 0.52; m.cyl(0, -0.35, 0, r + 0.1, r + 0.02, 0.85, 14, { ...FUSS, skip: 't' }); for (let y = 0.5, i = 0; i < 2; i++, y += 1.7) m.cyl(0, y, 0, r, r, 1.7, 14, { ...WAND, skip: 't' }); for (const y of [2.05, 3.78]) m.cyl(0, y, 0, r + 0.05, r + 0.05, 0.12, 14, { ...FORM, bottom: true }); m.cone(0, 3.9, 0, r + 0.12, 0.5, 14, { ...DACH, bottom: true }); for (const a of [s * 0.3, s * 1.3]) m.at(0, 0, 0, a, m => { schlitz(m, 0, 1.0, r - 0.01, 0.55); schlitz(m, 0, 2.7, r - 0.01, 0.55); }); });
    // offenes Radgeschoss
    const Z0 = -1.35, Z1 = 1.05, w = 0.86; m.box(0, y1, (Z0 + Z1) / 2, w * 2 + 0.24, 0.12, Z1 - Z0 + 0.2, { ...BOHLE, skip: '' }); for (const s of [-1, 1]) { for (const z of [Z0, Z1]) { m.beam(s * w, y1, z, s * w, y2, z, 0.17, HOLZ); m.beam(s * w, y2 - 0.62, z, s * w, y2 - 0.06, z + (z < 0 ? 0.55 : -0.55), 0.1, HOLZ); m.beam(s * w, y1 + 0.7, z, s * w, y1 + 0.1, z + (z < 0 ? 0.5 : -0.5), 0.1, HOLZ); m.beam(s * w, y2 - 0.55, z, s * (w - 0.5), y2 - 0.05, z, 0.1, HOLZ); } m.beam(s * w, y1, RAD[2], s * w, RAD[1] + 0.12, RAD[2], 0.18, HOLZ); m.beam(s * w, y1 + 0.55, Z0, s * w, y1 + 0.55, -0.85, 0.07, HOLZ); m.beam(s * (w - 0.05), y1 - 0.5, 0.36, s * (w - 0.05), y1, Z1, 0.13, HOLZ); }
    // verbrettertes Obergeschoss, kragt nach vorn aus
    const V0 = -1.5, V1 = 1.6; m.box(0, y2, (V0 + V1) / 2, w * 2 + 0.34, 0.14, V1 - V0 + 0.1, { ...HOLZ, skip: '' }); for (const s of [-1, 1]) m.beam(s * w, y2 - 0.55, Z1 + 0.04, s * w, y2, V1 - 0.05, 0.13, HOLZ);
    seitenBretter(m, w + 0.1, V0, V1, y2 + 0.14, y3); m.gable(0, y3, (V0 + V1 + 0.5) / 2, w * 2 + 0.2, V1 - V0 + 0.5, 1.35, { axis: 'z', ...DACH, ov: 0.2, og: 0.1, sag: 0.03, gable: BRETT }); for (const s of [-1, 1]) m.beam(s * (w - 0.05), y3 - 0.55, V1, s * (w - 0.05), y3, V1 + 0.45, 0.1, HOLZ); m.at(0, y2 + 0.14, V1, 0, m => { kiste(m, -0.42, 0.42, 0.05, 1.0, 0.02, 0.045, DUNKEL, 'n'); for (const s of [-1, 1]) m.beam(s * 0.45, 0, 0.04, s * 0.45, 1.08, 0.04, 0.09, HOLZ); m.beam(-0.5, 1.05, 0.04, 0.5, 1.05, 0.04, 0.1, HOLZ); }); for (const s of [-1, 1]) m.at(s * (w + 0.1), y2 + 0.14, 0, s * PI / 2, m => { for (const x of [-0.8, 0.5]) kiste(m, x - 0.14, x + 0.14, 0.5, 0.78, 0.02, 0.045, DUNKEL, 'n'); });
    // Ausleger mit Rolle, Seil und haengendem Fass
    const ly = y3 - 0.12, lz = 2.72; m.beam(0, ly, 0.6, 0, ly + 0.12, lz, 0.2, HOLZ); m.beam(0, y2 + 0.35, V1 + 0.03, 0, ly - 0.02, lz - 0.45, 0.13, HOLZ); m.push(); m.move(-0.05, ly - 0.02, lz - 0.06); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 0.13, 0.13, 0.1, 10, { ...EISEN, bottom: true }); m.pop();
    m.anchor('kranlast', 0, 2.02, lz + 0.06);
    m.anchor('lastseil', 0, ly - 0.02, lz + 0.06);
    m.suspended(ly + 0.12, () => {
      m.beam(0.59, RAD[1] + 0.09, RAD[2], 0.59, y2 + 0.2, 0.3, 0.035, SEIL);
      m.beam(0, ly, 2.44, -0.46, ly, 2.44, 0.08, HOLZ);
      m.beam(-0.46, ly, 2.44, -0.46, 0.24, 2.44, 0.023, SEIL);
    });
    m.flag(0, y3 + 1.35, V0 + 0.5, 1.0, 0.55, { pole: 1.1 });
  });
}
// Bretterwaende rundum mit Eckpfosten
function seitenBretter(m, w, z0, z1, y0, y1) { const L = z1 - z0; m.at(0, 0, (z0 + z1) / 2, 0, m => { m.box(0, y0, 0, w * 2, y1 - y0, L, { ...BRETT, skip: 'bt' }); seiten(m, (m, r) => { const a = r & 1 ? L / 2 : w, d = r & 1 ? w : L / 2, n = Math.max(1, round(a * 2 / 0.95)); for (let i = 0; i <= n; i++) { const x = -a + 0.06 + (2 * a - 0.12) * i / n; m.beam(x, y0, d, x, y1, d, 0.1, HOLZ); } m.beam(-a, y1 - 0.05, d, a, y1 - 0.05, d, 0.11, HOLZ); }); }); }
function kai(m, v) {
  const n = 18; for (let i = 0; i < n; i++) { const w = 5.8 / n, k = m.rnd(); m.box(-2.9 + w * (i + 0.5), -0.12, 2.5, w - 0.014, 0.18 + 0.012 * k, 1.86, { ...BOHLE, c: dim(BOHLE.c, 0.84 + 0.3 * m.rnd()), skip: 'b' }); } m.beam(-2.95, 0.02, 3.42, 2.95, 0.02, 3.42, 0.2, HOLZ); for (const x of [-2.8, -0.95, 2.8]) { m.cyl(x, -0.3, 3.36, 0.13, 0.12, 0.82, 8, HOLZ); m.cyl(x, 0.2, 3.36, 0.15, 0.15, 0.14, 8, SEIL); }
  m.at(0, 0.07, 0, 0, m => { m.barrel(-2.6, 0, 1.95, 0.18, 0.44); m.barrel(-2.2, 0, 1.85, 0.18, 0.44); m.barrel(-2.42, 0, 2.3, 0.18, 0.44); m.barrel(-2.4, 0.44, 2.02, 0.17, 0.42); m.crate(2.6, 0, 1.75, 0.46); m.crate(2.62, 0, 2.25, 0.4); m.crate(2.6, 0.46, 1.8, 0.34); for (const [x, z] of [[0.25, 1.75], [0.55, 1.68], [0.4, 1.98]]) m.sack(x, 0, z, 0.17); m.sack(0.4, 0.26, 1.8, 0.16); });
  m.at(0, 0.06, 0, 0, m => ding(m, v ? 'netz' : 'stockfisch', -1.75, 3.0, 0, 7));
}
function kranlast(m) {
  for (const s of [-1, 1]) m.beam(0, 0.02, 0, s * 0.17, -0.3, 0, 0.028, SEIL);
  m.barrel(0, -0.74, 0, 0.19, 0.48);
}
const LAENGE = 7.55 - 0.14 - 2.02;
export const MODELS = alsBau({ speicherkran: { variants: 2, make: (m, v) => { speicher(m); kran(m); m.anchor('rad', ...RAD); kai(m, v); }, parts: [
  { name: 'rad', make: tretrad, axis: 'x', speed: 1.1, when: 'work' },
  { name: 'kranlast', make: kranlast, when: 'work', pose: h => [0, h, 0, 0, 0, 0] },
  { name: 'lastseil', make: k => k.beam(0, 0, 0, 0, -LAENGE, 0, 0.035, SEIL), when: 'work', pose: h => [0, 0, 0, 0, 0, 0, 1 - h / LAENGE] },
] } });
