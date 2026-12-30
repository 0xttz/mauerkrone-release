// Bauweise der Stadt Danzig: Rathaus statt Burg, dazu Tuerme und Tore der Rechtstadt. Belege in docs/research/ordensland.md, Abschnitt 8.
// Backstein wie im Ordensland, aber buergerlich: Pfeilergiebel, hohe Blenden, Zahnfries mit dunkel glasierten Baendern, am Rathaus Fachwerk.
// Grundflaechen, Plattformhoehen, Zinnenluecken, Tueren und Ankerpunkte wie in orden-burg.js.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { FEUER_ORDEN } from '../../data/spots/burg.js';
import { spitz, flaeche, gewaende, fenster, blende, zacken, FORM, FELD, KALK } from './ordensland.js';
import { fuss, krone, lisenen, kranz, ring, schlitz, pforte, zinne, gate1, gate2, WAND, KAPPE } from './orden-burg.js';
import { fluegel, kamin, tuermchen, hofmauer, tor, reihe, brunnen, hofboden } from './orden-haus.js';
import { towerFlag, q4, kiste, seiten, gatter, fackel, deckel, steinhaufen, lagerfeuer } from './burg.js';

const PI = Math.PI, { cos, tan, max, abs, round } = Math, dim = (c, k) => c.map(v => v * k), BR = 0.3, ZD = 0.24;
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, BRETT = { c: P.oakLight, lay: LAY.PLANKS }, EISEN = { c: P.iron, lay: LAY.METAL }, DUNKEL = { c: lin('#17161a'), noAO: true }, SEIL = { c: P.rope || P.oakLight, lay: LAY.PLAIN };
const GLASUR = { c: dim(P.brickDark, 0.42), lay: LAY.BRICK }, HELL = { c: P.brickPale, lay: LAY.BRICK }, ROT = { c: lin('#7e2620'), lay: LAY.PLASTER, noAO: true }, WEISS = { c: P.plaster, lay: LAY.PLASTER, noAO: true }, BODEN = { c: dim(P.brickDark, 0.92), lay: LAY.BRICK };

// ---------- Zier ----------
// Zahnfries zwischen zwei glasierten Baendern, gleiche Hoehe wie der Putzfries des Ordens
function zahnfries(m, w, d, y) {
  for (const h of [0, 0.215]) kiste(m, -w, w, y + h, y + h + 0.045, d - 0.02, d + 0.02 + h * 0.12, GLASUR, 'n');
  const n = max(2, round(2 * w / (w > 2.4 ? 0.3 : 0.2))); for (let i = 0; i < n; i++) m.at(-w + 2 * w * (i + 0.5) / n, 0, d - 0.012, PI / 4, m => m.box(0, y + 0.045, 0, 0.105, 0.17, 0.105, { ...FORM, skip: 'bt' }));
}
// Raute aus dunkel gebrannten Bindern
function raute(m, x, y, z, R = 7) {
  const b = 0.0867, l = 1.3 / 24; for (let j = -R; j <= R; j++) { const v = R - abs(j); for (const q of v ? [-v, v] : [0]) { const a = x + q * b * 0.5, u = y + j * l; q4(m, a - b * 0.46, u, z + 0.006, a + b * 0.46, u, z + 0.006, a + b * 0.46, u + l * 0.86, z + 0.006, a - b * 0.46, u + l * 0.86, z + 0.006, GLASUR); } }
}
// Danziger Schild: zwei weisse Kreuze uebereinander auf Rot
function schild(m, x, y, z, s) {
  const L = [[-0.42, 0.5], [-0.42, -0.1], [-0.3, -0.38], [0, -0.6], [0.3, -0.38], [0.42, -0.1], [0.42, 0.5]].map(([a, b]) => [x + a * s, y + b * s]); flaeche(m, L, z + 0.03, ROT); gewaende(m, L, z + 0.03, 0.06); m.beam(L[6][0], L[6][1], z + 0.03, L[0][0], L[0][1], z + 0.03, 0.06, { ...FORM, open: true });
  const f = (a, b, c, d) => q4(m, x + a * s, y + c * s, z + 0.036, x + b * s, y + c * s, z + 0.036, x + b * s, y + d * s, z + 0.036, x + a * s, y + d * s, z + 0.036, WEISS); for (const v of [0.22, -0.2]) { f(-0.05, 0.05, v - 0.16, v + 0.16); f(-0.16, 0.16, v - 0.05, v + 0.05); }
}
// Einfache Blendnische fuer hohe Giebel: Putzfeld auf dunklem Rand, ein Zehntel der Dreiecke von blende()
function nische(m, x, y, z, w, h) {
  const g = m.rnd(), c = P.plaster.map((v, i) => (v + (P.plasterGrey[i] - v) * g) * (0.58 + 0.18 * m.rnd())); flaeche(m, spitz(x, y - 0.04, w + 0.1, h + 0.09, 2), z + 0.014, FORM); flaeche(m, spitz(x, y, w, h, 2), z + 0.03, { c, lay: LAY.PLASTER, noAO: true });
  const f = y + h * (0.12 + 0.1 * m.rnd()), r = w / 2; flaeche(m, [[x - r, y], [x + r, y], [x + r, f], [x - r, f + 0.05]], z + 0.034, { c: dim(c, 0.88), lay: LAY.PLASTER, noAO: true });
}
// Pfeilergiebel in der xy-Ebene, Ursprung unten mittig auf Traufhoehe, +z aussen: Stufen, dazwischen Pfeiler, die mit spitzen Helmen darueber hinauswachsen
function pfeilergiebel(m, w, h, t, o = {}) {
  const n = o.n || 7, b = w / n, k = h / (w / 2), top = i => i < 0 || i >= n ? 0 : (w / 2 - max(0, abs(-w / 2 + b * (i + 0.5)) - b / 2)) * k + 0.2;
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + b * (i + 0.5), T = top(i); m.box(x, 0, 0, b, T, t, { ...WAND, u0: x / 1.3, skip: 'b' }); m.box(x, T, 0, b, 0.07, t + 0.09, { ...KAPPE, skip: '' });
    if (T > 0.95) { const H = T - 0.5; if (H > 1.7) { nische(m, x, 0.2, t / 2, b * 0.52, H * 0.46); nische(m, x, 0.32 + H * 0.46, t / 2, b * 0.52, H * 0.5); } else nische(m, x, 0.2, t / 2, b * 0.52, H); if (o.luken && abs(i - (n - 1) / 2) < 1.5) kiste(m, x - 0.07, x + 0.07, 0.42, 0.72, t / 2, t / 2 + 0.045, DUNKEL, 'n'); }
  }
  for (let i = 0; i <= n; i++) { const x = -w / 2 + b * i + (i ? i === n ? -0.08 : 0 : 0.08), T = max(top(i - 1), top(i)) + 0.26, e = 0.17; m.box(x, 0, 0.03, e, T, t + 0.08, { ...WAND, skip: 'b' }); m.box(x, T, 0.03, e + 0.06, 0.06, t + 0.14, { ...GLASUR, skip: '' }); m.at(x, 0, 0.03, PI / 4, m => m.cone(0, T + 0.06, 0, e * 0.76, 0.3, 4, { c: P.tileDark, lay: LAY.PLAIN, flat: true })); }
}
// Haus mit dem Giebel zur Strasse (+z), Laengsachse z. links, rechts: Zier der Langseiten
function giebelhaus(m, x, z0, z1, B, o) {
  fluegel(m, x, (z0 + z1) / 2, -PI / 2, z1 - z0, B, { ...o, giebel: [], dl: -0.5, fr: false, vorn: o.links, hinten: o.rechts });
  for (const [z, r] of [[z1 - 0.15, 0], [z0 + 0.15, PI]]) m.at(x, 0, z, r, m => { zacken(m, B / 2, o.hs ?? 0.8, 0.15); if (!r) zahnfries(m, B / 2, 0.15, o.y1 - 0.3); m.at(0, o.y1, 0, 0, m => pfeilergiebel(m, B + 0.06, o.h, 0.32, r ? { n: 5 } : { luken: true })); });
}
// Fachwerkturm fuer Uhr und Feuerwache: vorkragende Geschosse, offene Wachstube, spitzer Helm
function fachwerkturm(m, x, y, z, w, n, helm, uhr) {
  m.at(x, 0, z, 0, m => {
    let e = w, Y = y; for (let i = 0; i < n; i++) { m.timberFrame(0, Y, 0, e, 1.15, e, { c: P.plaster, tc: P.oak, bay: 0.62, sd: i }); if (!i || !uhr) for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => m.window(0, Y + 0.5, e / 2 + 0.02, 0.24, 0.36)); Y += 1.15; if (i < n - 1) { e += 0.16; m.box(0, Y - 0.06, 0, e + 0.06, 0.12, e + 0.06, { ...HOLZ, skip: '' }); } }
    if (uhr) for (const r of [0, -PI / 2]) m.at(0, 0, 0, r, m => { const R = 0.4, v = Y - 0.58, d = e / 2 + 0.06, K = k => Array.from({ length: 12 }, (_, i) => [Math.sin(-i * PI / 6) * k, v - Math.cos(i * PI / 6) * k].map((q, j) => j ? q : -q)); m.box(0, v - 0.48, e / 2 + 0.02, 0.96, 0.96, 0.07, { ...BRETT, c: P.oak, skip: 'n' }); flaeche(m, K(R), d + 0.004, WEISS); for (let i = 0; i < 12; i++) { const a = i * PI / 6; m.beam(Math.sin(a) * R * 0.8, v + Math.cos(a) * R * 0.8, d + 0.012, Math.sin(a) * R * 0.95, v + Math.cos(a) * R * 0.95, d + 0.012, 0.035, EISEN); } m.beam(-0.06, v - 0.1, d + 0.025, 0.16, v + 0.24, d + 0.025, 0.045, { c: P.gold, lay: LAY.METAL }); });
    // Wachstube: Pfosten, Bruestung, Glocke
    const g = e + 0.12; m.box(0, Y - 0.05, 0, g + 0.1, 0.1, g + 0.1, { ...BRETT, skip: '' }); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) if (a || b) m.beam(a * (g / 2 - 0.05), Y, b * (g / 2 - 0.05), a * (g / 2 - 0.05), Y + 0.95, b * (g / 2 - 0.05), 0.09, HOLZ); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => m.box(0, Y + 0.04, g / 2 - 0.05, g - 0.12, 0.36, 0.05, { ...BRETT, skip: '' }));
    m.cone(0, Y + 0.42, 0, 0.2, 0.36, 9, { c: P.gold, lay: LAY.METAL, bottom: true }); m.beam(0, Y + 0.7, 0, 0, Y + 0.95, 0, 0.06, HOLZ);
    Y += 0.93; m.hip(0, Y, 0, g, g, 0.7, { c: P.tile, lay: LAY.TILE, ov: 0.2 }); m.cyl(0, Y + 0.22, 0, g * 0.44, 0.02, helm, 8, { c: P.tileDark, lay: LAY.TILE, flat: true }); m.blob(0, Y + 0.2 + helm, 0, 0.08, { c: P.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); m.flag(0, Y + helm + 0.15, 0, 1.1, 0.62, { pole: 1.1, herr: 1 });
  });
}
// Stadtwaage: Galgen mit Balken, zwei Schalen an Seilen
function waage(m, x, z) {
  m.at(x, 0, z, 0.2, m => { for (const s of [-0.1, 0.1]) m.beam(s * 5, -0.05, 0, s, 1.55, 0, 0.09, HOLZ); m.beam(-0.72, 1.36, 0, 0.72, 1.46, 0, 0.075, HOLZ); m.beam(0, 1.4, 0, 0, 1.62, 0, 0.05, EISEN); for (const [s, y] of [[-0.68, 0.36], [0.68, 0.46]]) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam(s, y + 0.94, 0, s + a * 0.2, y, b * 0.2, 0.018, SEIL); m.box(s, y - 0.05, 0, 0.46, 0.05, 0.46, { ...BRETT, skip: '' }); } m.sack(-0.7, 0.36, 0, 0.14); for (const a of [-0.08, 0.09]) m.box(0.68 + a, 0.46, 0, 0.13, 0.16, 0.15, { c: P.stone, lay: LAY.PLAIN }); });
}
// Backsteinvorlage vor dem Feldsteinsockel, damit Tueren und Boegen bis zum Boden reichen
function vorlage(m, w, h, e) { m.box(0, -0.1, e / 2, w, h + 0.1, e, { ...WAND, skip: 'bn' }); m.box(0, h, e / 2, w + 0.08, 0.07, e + 0.06, { ...KAPPE, skip: 'n' }); }
const haustuer = (m, x, z, w, h, e = 0.15) => m.at(x, 0, z, 0, m => { vorlage(m, w + 0.56, h + 0.4, e); m.at(0, 0, e, 0, m => tor(m, w, h, 1)); });
const fass = (m, L) => { for (const [x, z, s = 1] of L) m.barrel(x, 0, z, 0.15 * s, 0.36 * s); };
function windenbalken(m, x, y, z, l, tief) { m.beam(x, y, z - 0.2, x, y, z + l, 0.12, HOLZ); m.beam(x, y - 0.42, z, x, y - 0.04, z + l * 0.7, 0.07, HOLZ); m.suspended(y, () => { m.beam(x, y - 0.05, z + l - 0.08, x, y - tief, z + l - 0.08, 0.022, SEIL); m.sack(x, y - tief - 0.34, z + l - 0.08, 0.16); }); }
function luke(m, x, y, z, w = 0.5, h = 0.72) { q4(m, x - w / 2, y, z + 0.012, x + w / 2, y, z + 0.012, x + w / 2, y + h, z + 0.012, x - w / 2, y + h, z + 0.012, DUNKEL); for (const s of [-1, 1]) m.at(x + s * w / 2, 0, z + 0.02, s * -0.5, m => m.box(s * w * 0.25, y, 0, w * 0.5, h, 0.04, { ...BRETT, skip: '' })); m.beam(x - w / 2 - 0.06, y, z + 0.04, x + w / 2 + 0.06, y, z + 0.04, 0.07, HOLZ); m.beam(x - w / 2 - 0.06, y + h, z + 0.04, x + w / 2 + 0.06, y + h, z + 0.04, 0.07, HOLZ); }

// ---------- Hauptburg ----------
const HX = -1.5, HB = 4.9; // Mitte und Breite des Haupthauses, die Tuer liegt in seiner rechten Achse bei x = 0
// 0 Kaufhaus: unten Backstein, oben Fachwerk, Speicher aus Holz mit Winde, Bohlentor zum Hof
function stadt0(m) {
  const z0 = -4.0, z1 = 3.5, L = z1 - z0, z = (z0 + z1) / 2; m.box(HX, -0.35, z, HB + 0.24, 0.95, L + 0.24, { ...FELD, taper: 0.11 }); m.box(HX, 0.58, z, HB, 1.72, L, WAND); for (const [x, d, r, w] of [[0, z1, 0, HB], [0, z0, PI, HB], [HB / 2, z, PI / 2, L], [-HB / 2, z, -PI / 2, L]]) m.at(HX + x, 0, d, r, m => zacken(m, w / 2, 0.6, 0));
  m.timberFrame(HX, 2.28, z, HB + 0.24, 1.3, L + 0.24, { c: P.plaster, tc: P.oak, bay: 0.85 }); m.gable(HX, 3.58, z, HB + 0.24, L + 0.34, 3.5, { axis: 'z', c: P.tileOld, lay: LAY.TILE, ov: 0.2, og: 0.14, sag: 0.05, gable: BRETT, ridgeC: P.tileDark });
  m.at(HX, 0, z1, 0, m => { haustuer(m, 1.5, 0, 0.95, 1.6); for (const x of [-1.6, -0.45]) { fenster(m, x, 1.0, 0, 0.56, 0.95); } for (const x of [-1.9, -0.95, 0, 0.95, 1.9]) m.window(x, 2.72, 0.14, 0.36, 0.5); for (const x of [-0.8, 0.8]) m.window(x, 4.1, 0.19, 0.3, 0.42); luke(m, 0, 4.95, 0.19); windenbalken(m, 0, 6.0, 0.15, 0.95, 1.6); for (const y of [3.62, 4.78]) m.beam(-HB / 2 * (y < 4 ? 1 : 0.62), y, 0.2, HB / 2 * (y < 4 ? 1 : 0.62), y, 0.2, 0.11, HOLZ); for (const x of [0.6, 2.32]) fackel(m, x, 1.3, 0.02); });
  for (const s of [-1, 1]) m.at(HX + s * HB / 2, 0, z, s * PI / 2, m => { reihe(4, 6.6, x => { m.window(x, 2.72, 0.14, 0.34, 0.5); if (s < 0) schlitz(m, x, 1.1, 0, 0.55); }); });
  kamin(m, HX - 1.0, 4.9, -1.7, 2.4);
  // Speicher: Fachwerk mit Bohlen, Giebel zum Hof
  m.box(2.65, -0.35, -2.1, 2.9, 0.65, 3.8, { ...FELD, taper: 0.06 }); m.timberFrame(2.65, 0.28, -2.1, 2.76, 1.2, 3.66, { c: P.plasterWarm || P.plaster, tc: P.woodGrey, bay: 0.9 }); m.box(2.65, 1.46, -2.1, 2.9, 1.15, 3.8, { ...BRETT, c: P.woodGrey, skip: 'b' }); m.gable(2.65, 2.6, -2.1, 2.9, 3.9, 1.9, { axis: 'z', c: P.shingle, lay: LAY.SHINGLE, ov: 0.2, og: 0.14, sag: 0.05, gable: { ...BRETT, c: P.woodGrey } });
  m.at(2.65, 0, -0.27, 0, m => { luke(m, 0, 0.32, 0.03, 0.95, 1.08); luke(m, 0, 1.75, 0.09); windenbalken(m, 0, 3.55, 0.1, 0.9, 1.4); });
  hofmauer(m, 0.95, 3.35, 1.62, 3.35, 1.25); hofmauer(m, 2.95, 3.35, 4.1, 3.35, 1.25); hofmauer(m, 4.1, 3.5, 4.1, -0.3, 1.25); for (const x of [1.72, 2.86]) m.box(x, -0.3, 3.35, 0.32, 1.95, 0.36, WAND); for (const s of [-1, 1]) m.at(2.29 + s * 0.42, 0, 3.4, s * 1.1, m => m.box(-s * 0.25, 0.06, 0, 0.5, 1.25, 0.06, { ...BRETT, c: P.oak, skip: '' }));
  hofboden(m, 1.0, 4.0, -0.2, 3.2); m.crate(3.6, 0.03, 0.5, 0.4); m.crate(3.55, 0.35, 0.5, 0.3); m.crate(3.65, 0.03, 0.98, 0.32); fass(m, [[1.35, 0.5], [1.7, 0.42], [1.42, 0.86, 0.9]]); waage(m, 2.4, 1.75); m.flag(HX, 6.95, z1, 1.1, 0.62, { pole: 1.5, herr: 1 });
}
// Langseiten des Haupthauses: hohe Fenster im Saalgeschoss, darunter kleine
const langseite = (y, h) => m => { zahnfries(m, 3.7, 0, y + h + 0.24); reihe(4, 6.8, x => { fenster(m, x, y, 0, 0.5, h); schlitz(m, x, 1.05, 0, 0.5); }); };
// 1 Rathaus: zwei Backsteingeschosse mit Pfeilergiebel, daneben das Haus der Waage, Dachturm aus Fachwerk
function stadt1(m) {
  giebelhaus(m, HX, -4.1, 3.8, HB, { y1: 4.3, h: 3.6, links: langseite(2.45, 1.35), rechts: langseite(2.45, 1.35) });
  m.at(HX, 0, 3.8, 0, m => { haustuer(m, 1.5, 0, 0.94, 1.6); for (const x of [-1.5, 0]) fenster(m, x, 1.0, 0, 0.7, 1.05); for (const x of [-1.75, -0.6, 0.6, 1.75]) fenster(m, x, 2.45, 0, 0.62, 1.35); schild(m, 0, 4.35, 0.02, 0.6); for (const x of [0.62, 2.32]) fackel(m, x, 1.35, 0.02); kiste(m, -HB / 2, HB / 2, 2.2, 2.26, 0, 0.03, GLASUR, 'n'); });
  // Waagehaus: unten Backstein mit Bogen, oben Fachwerk
  const w = 2.75, z0 = -4.05, z1 = 1.3, z = (z0 + z1) / 2, L = z1 - z0; m.box(2.45, -0.35, z, w + 0.2, 0.95, L + 0.2, { ...FELD, taper: 0.09 }); m.box(2.45, 0.58, z, w, 1.5, L, WAND); m.timberFrame(2.45, 2.06, z, w + 0.2, 1.25, L + 0.2, { c: P.plaster, tc: P.oak, bay: 0.8 }); m.gable(2.45, 3.31, z, w + 0.2, L + 0.3, 2.15, { axis: 'z', c: P.tile, lay: LAY.TILE, ov: 0.2, og: 0.14, sag: 0.05, gable: BRETT, ridgeC: P.tileDark });
  m.at(2.45, 0, z1, 0, m => { zacken(m, w / 2, 0.6, 0); vorlage(m, 2.42, 1.9, 0.13); for (const x of [-0.58, 0.58]) { const B = spitz(x, 0.04, 0.9, 1.66, 4); flaeche(m, B, 0.142, DUNKEL); gewaende(m, B, 0.16, 0.1); } for (const x of [-0.85, 0, 0.85]) m.window(x, 2.5, 0.12, 0.34, 0.5); luke(m, 0, 3.75, 0.16); windenbalken(m, 0, 4.75, 0.1, 0.85, 1.5); }); m.at(2.45 + w / 2, 0, z, PI / 2, m => { zacken(m, L / 2, 0.6, 0); reihe(4, 4.6, x => { m.window(x, 2.5, 0.12, 0.34, 0.5); schlitz(m, x, 1.0, 0, 0.5); }); });
  fachwerkturm(m, HX, 6.6, -0.6, 1.3, 2, 2.5, false); kamin(m, HX - 1.5, 5.2, -2.6, 2.6); kamin(m, 3.2, 3.9, -2.8, 1.8, 0);
  hofboden(m, 1.0, 4.1, 1.4, 4.1); waage(m, 2.1, 2.7); m.crate(3.7, 0.03, 1.85, 0.42); m.crate(3.72, 0.37, 1.85, 0.3); m.crate(3.7, 0.03, 2.35, 0.32); fass(m, [[3.35, 3.5], [3.7, 3.45], [3.5, 3.16, 0.9], [1.3, 3.75, 0.9]]);
}
// 2 Rathaus der Rechtstadt: Schauwand mit drei hohen Bogennischen zwischen Achtecktuermchen, Fluegel mit eigenem Pfeilergiebel, Uhrturm aus Fachwerk
function stadt2(m) {
  const y1 = 5.7, h = 3.7; giebelhaus(m, HX, -4.1, 3.55, HB, { y1, h, links: langseite(2.75, 2.1), rechts: langseite(2.75, 2.1) });
  // Schauwand
  m.at(HX, 0, 3.8, 0, m => {
    m.box(0, -0.35, 0, HB + 0.36, 1.15, 0.5, { ...FELD, taper: 0.04 }); m.box(0, 0.78, 0, HB + 0.24, 5.75, 0.36, { ...WAND, skip: 'b' }); zacken(m, HB / 2, 0.8, 0.18);
    for (const x of [-1.5, 0, 1.5]) { const N = spitz(x, 0.95 * (x !== 1.5) + 0.04, 1.2, 5.3 - 0.95 * (x !== 1.5), 5); flaeche(m, N, 0.19, { ...KALK, c: dim(P.plaster, 0.62) }); gewaende(m, N, 0.21, 0.11); gewaende(m, spitz(x, 0.95 * (x !== 1.5) + 0.04, 1.4, 5.45 - 0.95 * (x !== 1.5), 5), 0.19, 0.08, HELL); for (const q of [-0.27, 0.27]) fenster(m, x + q, 2.75, 0.19, 0.42, 1.5); if (x < 1) for (const q of [-0.27, 0.27]) fenster(m, x + q, 1.15, 0.19, 0.4, 0.95); kiste(m, x - 0.58, x + 0.58, 2.36, 2.48, 0.19, 0.24, GLASUR, 'n'); }
    m.at(1.5, 0, 0.19, 0, m => { m.box(0, -0.1, 0.05, 1.14, 2.02, 0.1, { ...WAND, skip: 'bn' }); m.box(0, 1.92, 0.06, 1.18, 0.07, 0.14, { ...KAPPE, skip: 'n' }); m.at(0, 0, 0.1, 0, m => tor(m, 0.9, 1.68)); }); schild(m, 0, 5.0, 0.2, 0.52); for (const x of [0.76, 2.24]) fackel(m, x, 1.4, 0.2); zahnfries(m, HB / 2, 0.18, 6.0);
    m.box(0, 6.53, 0, HB + 0.34, 0.09, 0.46, { ...KAPPE, skip: '' }); m.at(0, 6.62, 0, 0, m => pfeilergiebel(m, 3.7, 3.35, 0.32, { luken: true }));
  });
  for (const s of [-1, 1]) tuermchen(m, HX + s * (HB / 2 + 0.02), 3.84, 4.0, 8.0, 0.42, 2.1);
  // Ostfluegel mit Bogenlaube
  giebelhaus(m, 2.62, -4.1, 1.5, 2.95, { y1: 4.2, h: 2.5, hs: 0.7, rechts: m => { zahnfries(m, 2.6, 0, 3.88); reihe(4, 4.8, x => { fenster(m, x, 2.3, 0, 0.44, 1.25); schlitz(m, x, 1.0, 0, 0.5); }); } });
  m.at(2.62, 0, 1.5, 0, m => { vorlage(m, 2.6, 1.98, 0.16); for (const x of [-0.63, 0.63]) { const B = spitz(x, 0.04, 0.98, 1.72, 4); flaeche(m, B, 0.172, DUNKEL); gewaende(m, B, 0.19, 0.1); fenster(m, x, 2.35, 0, 0.6, 1.25); } });
  // Uhrturm: Backsteinschaft in der Kehle beider Daecher, darueber Fachwerk
  m.box(1.02, 3.2, -1.3, 1.9, 4.5, 1.9, { ...WAND, skip: 'b' }); m.at(1.02, 0, -1.3, 0, m => { seiten(m, m => { zahnfries(m, 0.95, 0.95, 7.36); for (const x of [-0.42, 0.42]) blende(m, x, 5.9, 0.95, 0.44, 1.3); }); }); m.box(1.02, 7.68, -1.3, 2.08, 0.1, 2.08, { ...HOLZ, skip: '' }); fachwerkturm(m, 1.02, 7.78, -1.3, 1.92, 2, 3.5, true);
  kamin(m, HX - 1.4, 6.8, -2.6, 2.7); kamin(m, 3.4, 4.9, -3.0, 2.0);
  hofboden(m, 1.1, 4.1, 1.6, 4.1); waage(m, 2.2, 2.9); m.crate(3.75, 0.03, 2.0, 0.42); m.crate(3.77, 0.37, 2.0, 0.3); m.crate(3.72, 0.03, 2.5, 0.32); fass(m, [[3.4, 3.65], [3.75, 3.6], [3.55, 3.3, 0.9]]); brunnen(m, 3.0, 4.15);
}
const rathaus = (m, l = 0) => { [stadt0, stadt1, stadt2][Math.min(2, max(0, l))](m); lagerfeuer(m, FEUER_ORDEN); };

// ---------- Tuerme ----------
// Die Tuerseite (+z) liegt je nach Mauer mal zur Stadt, mal zur Mauer: deshalb ringsum Backstein
const schaft = (m, hx, hz, y0, y1) => { const n = max(1, round((y1 - y0) / 1.3)); for (let i = 0; i < n; i++) m.box(0, y0 + (y1 - y0) * i / n, 0, hx * 2, (y1 - y0) / n, hz * 2, { ...WAND, skip: 'bt' }); };
function turret(m, v) {
  const h = 1.2, T = 4.6; fuss(m, h, h, 0.5, 0.12); schaft(m, h, h, 0.48, T - 0.42); lisenen(m, h, h, 0.7, T - 0.94, 0.3); krone(m, h, h, T, 0.32, [], zahnfries); kranz(m, 1.52, 1.52, 3, 3, T);
  seiten(m, (m, r) => { for (const x of [-0.45, 0.45]) blende(m, x, r ? 1.35 : 1.85, h, 0.46, r ? 2.15 : 1.65); schlitz(m, r & 1 ? 0.45 : -0.45, r ? 1.9 : 2.2, h + 0.008, 0.6); });
  pforte(m, 0.28, h, 0.12); deckel(m, -0.62, T, -0.62); m.barrel(v ? -0.95 : 0.95, T, -0.95, 0.12, 0.3); steinhaufen(m, v ? 0.95 : -0.95, T, 0.95, 0.065, 6);
}
function towerSq(m) {
  const h = 1.66, T = 5.8; fuss(m, h, h, 0.6, 0.15); schaft(m, h, h, 0.58, T - 0.42); lisenen(m, h, h, 0.85, T - 0.94, 0.36); krone(m, h, h, T, 0.39, [], zahnfries); kranz(m, 2.05, 2.05, 4, 4, T);
  seiten(m, (m, r) => { for (const x of [-0.92, 0.92]) { blende(m, x, r ? 1.4 : 2.3, h, 0.54, r ? 3.2 : 2.3); schlitz(m, x, 2.9, h + 0.008, 0.65); } raute(m, 0, 3.75, h, 9); if (r) { raute(m, 0, 2.45, h, 9); schlitz(m, 0, 1.15, h, 0.6); } });
  pforte(m, 0, h, 0.15); schild(m, 0, 2.4, h, 0.6); for (const s of [-1, 1]) fackel(m, s * 0.68, 1.3, h + 0.02);
  m.anchor('fahne', -1.72, T, -1.72); m.anchor('mount', 0, T, 0); deckel(m, -1.05, T, 1.05); m.barrel(1.45, T, -1.45, 0.12, 0.31); steinhaufen(m, -1.45, T, 1.45, 0.07, 9);
}
// Achteck mit Flaeche nach vorn: r = Abstand der Seiten von der Mitte
const W8 = cos(PI / 8), S8 = tan(PI / 8), acht = (m, x, y, z, r0, r1, h, o) => m.at(x, 0, z, PI / 8, m => m.cyl(0, y, 0, r0 / W8, r1 / W8, h, 8, { flat: true, ...o }));
function achtkrone(m, x, z, r, R, T) {
  const y = T - 0.42; for (let i = 0; i < 8; i++) m.at(x, 0, z, i * PI / 4, m => zahnfries(m, r * S8, r, y - 0.52)); acht(m, x, y - 0.26, z, r + (R - r) * 0.36, r + (R - r) * 0.36, 0.13, { ...FORM, bottom: true }); acht(m, x, y - 0.13, z, r + (R - r) * 0.7, r + (R - r) * 0.7, 0.13, { ...WAND, bottom: true });
  acht(m, x, y, z, R, R, 0.42, { ...WAND, bottom: true, topO: BODEN }); acht(m, x, T - 0.12, z, R + 0.035, R + 0.035, 0.07, { ...FORM, bottom: true, skip: 't' });
}
const bruestung8 = (m, x, z, R, T, seiten8) => { for (const i of seiten8) m.at(x, 0, z, i * PI / 4, m => m.box(0, T, R - ZD / 2, 2 * R * S8 + 0.004, BR, ZD, { ...WAND, skip: 'bew' })); };
const zinnen8 = (m, x, z, R, T, W, w) => { for (const a of W) { const f = round(a / (PI / 4)) * PI / 4; m.at(x, 0, z, f, m => zinne(m, R * tan(a - f), R + 0.004, w, T + BR, { spalt: true })); } };
function towerRd(m) {
  const r = 1.62, T = 6.0, R = 2.05; acht(m, 0, -0.35, 0, r + 0.2, r + 0.012, 1.05, { ...FELD, skip: 't' }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => zacken(m, r * S8, 0.7, r)); for (let i = 0; i < 4; i++) acht(m, 0, 0.68 + i * 1.23, 0, r, r, 1.23, { ...WAND, skip: 't' });
  for (const y of [2.7, 2.98]) acht(m, 0, y, 0, r + 0.02, r + 0.02, 0.07, { ...GLASUR, bottom: true, skip: '' });
  for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => { for (const x of [-0.32, 0.32]) blende(m, x, 3.2, r, 0.42, 1.55); if (i & 1) schlitz(m, i & 2 ? 0.32 : -0.32, 3.5, r + 0.008, 0.6); if (i & 1) { raute(m, 0, 1.75, r, 8); } else if (i) { blende(m, 0, 1.15, r, 0.5, 1.35); schlitz(m, 0, 1.35, r + 0.008, 0.6); } });
  achtkrone(m, 0, 0, r, R, T); bruestung8(m, 0, 0, R, T, [0, 1, 2, 3, 4, 5, 6, 7]); zinnen8(m, 0, 0, R, T, Array.from({ length: 12 }, (_, i) => i * PI / 6), 0.56);
  pforte(m, 0, r, 0.2); schild(m, 0, 2.05, r + 0.01, 0.56); for (const s of [-1, 1]) m.at(0, 0, 0, s * PI / 4, m => fackel(m, 0, 1.0, r));
  m.anchor('fahne', 0, T, -1.72); m.anchor('mount', 0, T, 0); deckel(m, 1.2, T, -0.1); m.barrel(-1.3, T, 1.1, 0.12, 0.3); steinhaufen(m, -1.5, T, -0.7, 0.07, 6);
}

// ---------- Tore ----------
// Stadtseite: Stufengiebel hinter der Wehrplatte statt der niedrigen Bruestung. Feldseite und Luecken bleiben frei
const giebelwand = (m, X, Z, T) => { const w = X * 2 - 0.5, n = w > 4 ? 9 : 5, b = w / n, H = w > 4 ? 1.75 : 1.4; kiste(m, -X + ZD, X - ZD, T, T + BR, Z, Z + ZD, WAND, 'b'); for (let i = 0; i < n; i++) { const x = -w / 2 + b * (i + 0.5), h = BR + 0.35 + (H - 0.35) * (1 - abs(i - (n - 1) / 2) / ((n - 1) / 2 + 0.6)); m.box(x, T + 0.01, Z + ZD / 2, b, h, ZD, { ...WAND, skip: 'b' }); m.box(x, T + h, Z + ZD / 2, b + 0.06, 0.07, ZD + 0.08, { ...KAPPE, skip: '' }); if (h > 0.9) { const B = spitz(x, T + 0.38, b * 0.5, h - 0.55, 3); flaeche(m, B, Z + ZD + 0.01, DUNKEL); m.at(0, 0, Z, PI, m => { const B = spitz(-x, T + 0.38, b * 0.5, h - 0.55, 3); flaeche(m, B, 0.01, DUNKEL); gewaende(m, B, 0.02, 0.05); }); } } };
function torturm(m, s, x, z, hs, yp, T, RP) {
  const r = 0.9; acht(m, x, -0.35, z, r + 0.18, r + 0.012, hs + 0.35, { ...FELD, skip: 't' }); for (let i = 0; i < 3; i++) acht(m, x, hs - 0.02 + i * 1.5, z, r, r, 1.52, { ...WAND, skip: 't' }); acht(m, x, 2.45, z, r + 0.02, r + 0.02, 0.07, { ...GLASUR, bottom: true });
  for (let i = -2; i <= 2; i++) m.at(x, 0, z, i * PI / 4, m => { zacken(m, r * S8, hs, r); if (i * s < -1) return; blende(m, 0, 2.7, r, 0.42, 1.75); if (!(i & 1)) schlitz(m, 0, 3.1, r + 0.008, 0.6); if (!i) schlitz(m, 0, 1.4, r, 0.6); else if (i & 1) raute(m, 0, 1.75, r, 6); });
  achtkrone(m, x, z, r, RP, T); bruestung8(m, x, z, RP + 0.01, T, s < 0 ? [-2, -1, 0] : [0, 1, 2]); zinnen8(m, x, z, RP + 0.01, T, (s < 0 ? [-1.3, -0.785, -0.27, 0.2] : [-0.2, 0.27, 0.785, 1.3]), 0.38);
}
const STIL = { fries: zahnfries, schild, hinten: giebelwand, turm: torturm };

export { schild, zahnfries, pfeilergiebel, giebelhaus, windenbalken, luke, waage };
export const MODELS = alsBau({
  'danzig:keep': { make: (m, v, l) => rathaus(m, l) }, 'danzig:turret': { variants: 2, make: turret }, 'danzig:towerSq': { make: towerSq, parts: towerFlag() }, 'danzig:towerRd': { make: towerRd, parts: towerFlag() },
  'danzig:gate1': { make: m => gate1(m, STIL), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] }, 'danzig:gate2': { make: m => gate2(m, STIL), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
});
