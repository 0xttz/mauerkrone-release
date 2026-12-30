// Eigene Bauwerke der Parteien im Ordensland. Steinofen: Remter des Ordens mit Luftheizung. Hain: heilige Eichen der Prussen.
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin, alsBau } from '../kit.js';
import { LAY_SCALE } from '../textures.js';
import { P } from '../palette.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, round } = Math, dim = (c, k) => c.map(v => v * k);
const ZIEGEL = { c: P.brick, lay: LAY.BRICK }, FORM = { c: P.brickDark, lay: LAY.BRICK }, FELD = { c: P.rubble, lay: LAY.RUBBLE }, KALK = { c: P.plaster, lay: LAY.PLASTER, noAO: true }, STEIN = { c: P.stoneCap, lay: LAY.PLAIN }, HOLZ = { c: P.oak, lay: LAY.TIMBER };

// Spitzbogen in der Wandebene (+z aussen): Umriss von rechts unten gegen den Uhrzeigersinn
function spitz(x, y, w, h, n = 4) {
  const r = w / 2, R = w * 1.05, hb = Math.sqrt(R * R - (R - r) ** 2), ya = y + h - hb, am = Math.acos((R - r) / R), L = [[x - r, y], [x + r, y]];
  for (let i = 0; i <= n; i++) { const a = am * i / n; L.push([x + r - R + cos(a) * R, ya + sin(a) * R]); } for (let i = n - 1; i >= 0; i--) { const a = am * i / n; L.push([x - r + R - cos(a) * R, ya + sin(a) * R]); } return L;
}
function flaeche(m, L, z, o) { const s = 1 / LAY_SCALE[o.lay || 0], p = a => V(a[0], a[1], z), u = a => [a[0] * s, a[1] * s]; for (let i = 1; i + 1 < L.length; i++) m.tri(p(L[0]), p(L[i]), p(L[i + 1]), u(L[0]), u(L[i]), u(L[i + 1]), o); }
// Gewaende aus dunklem Formstein um einen Umriss, unten offen
function gewaende(m, L, z, t, o = FORM) { for (let i = 1; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; m.beam(a[0], a[1], z, b[0], b[1], z, t, { ...o, open: true, wand: true }); } }
const fenster = (m, x, y, z, w, h) => { const L = spitz(x, y, w, h); flaeche(m, L, z + 0.008, { c: lin('#1b1a1e'), lay: LAY.GLOW, noAO: true, ao: m.rnd() }); gewaende(m, L, z + 0.02, 0.075); m.beam(x, y, z + 0.02, x, y + h * 0.86, z + 0.02, 0.035, { ...STEIN, open: true, wand: true }); m.beam(x - w / 2, y + h * 0.52, z + 0.018, x + w / 2, y + h * 0.52, z + 0.018, 0.025, { ...STEIN, open: true, wand: true }); m.box(x, y - 0.07, z + 0.035, w + 0.2, 0.07, 0.11, { ...STEIN, skip: 'bn' }); };
// Blendnische mit altem Putz: jede anders vergraut, unten feucht, Regenlaeufer, abgeplatzte Stellen mit durchscheinendem Ziegel
function blende(m, x, y, z, w, h) {
  const L = spitz(x, y, w, h, 3), g = m.rnd(), c = P.plaster.map((v, i) => (v + (P.plasterGrey[i] - v) * g) * (0.56 + 0.2 * m.rnd())), r = w / 2, o = { lay: LAY.PLASTER, noAO: true }; flaeche(m, L, z + 0.006, { ...o, c });
  flaeche(m, [[x - r, y], [x + r, y], [x + r, y + 0.07 + 0.1 * m.rnd()], [x + r * 0.1, y + 0.1 + 0.12 * m.rnd()], [x - r, y + 0.06 + 0.12 * m.rnd()]], z + 0.0085, { ...o, c: dim(c, 0.74) });
  for (let i = 0; i < 3; i++) { const a = x + r * (1.5 * m.rnd() - 0.75), t = y + h * (0.45 + 0.27 * m.rnd()), l = h * (0.18 + 0.27 * m.rnd()), b = 0.012 + 0.022 * m.rnd(); flaeche(m, [[a - b * 0.4, t - l], [a + b * 0.4, t - l], [a + b, t], [a - b, t]], z + 0.0085, { ...o, c: dim(c, 0.76) }); }
  for (let i = 0, n = 1 + round(2 * m.rnd()); i < n; i++) { const s = m.rnd() > 0.5 ? 1 : -1, e = r * (0.24 + 0.24 * m.rnd()), a = x + s * (r - e * 0.7), t = y + h * (i ? 0.2 + 0.4 * m.rnd() : 0.05 + 0.1 * m.rnd()), F = []; for (let k = 0; k < 7; k++) { const q = k / 7 * 2 * PI, f = e * (0.6 + 0.6 * m.rnd()); F.push([min(x + r, max(x - r, a + cos(q) * f)), max(y, t + sin(q) * f * 1.2)]); } flaeche(m, F, z + 0.0105, { c: dim(P.brick, 0.86), lay: LAY.BRICK }); }
  gewaende(m, L, z + 0.014, 0.05);
}
// Obere Kante eines Feldsteinsockels: einzelne Steine greifen verschieden hoch in den Backstein
function zacken(m, w, y, z) {
  const stein = (a, b, u, o) => { const k = 0.8 + 0.2 * m.rnd(), e = () => 0.03 + 0.04 * m.rnd(), c = P.rubble.map((v, i) => (v + (P.stoneWarm[i] - v) * 0.3 * m.rnd()) * k); flaeche(m, [[a, u], [b, u], [b, o - e()], [b - e(), o], [a + e(), o], [a, o - e()]], z + 0.014, { c, lay: LAY.RUBBLE }); };
  for (let x = -w; x < w - 0.02;) { let b = min(w, x + 0.15 + 0.2 * m.rnd()); if (w - b < 0.12) b = w; const h = m.rnd() > 0.3 ? 0.05 + 0.15 * m.rnd() : 0.02; stein(x + 0.008, b - 0.008, y - 0.09, y + h); if (h > 0.12 && m.rnd() > 0.45) stein(x + 0.03, x + 0.03 + (b - x) * 0.62, y + h + 0.015, y + h + 0.1 + 0.06 * m.rnd()); x = b; }
}

// Staffelgiebel in der xy-Ebene, Ursprung unten mittig auf Traufhoehe, +z aussen. Die Stufen verdecken die Dachkante
function staffelgiebel(m, w, h, t, blenden) {
  const n = 7, b = w / n, k = h / (w / 2); for (let i = 0; i < n; i++) {
    const x = -w / 2 + b * (i + 0.5), innen = max(0, abs(x) - b / 2), top = (w / 2 - innen) * k + 0.24;
    m.box(x, 0, 0, b, top, t, { ...ZIEGEL, u0: x / 1.3, skip: 'b' }); m.box(x, top, 0, b + 0.07, 0.07, t + 0.09, { c: P.tileDark, lay: LAY.PLAIN, skip: '' });
    if (blenden && top > 0.9) blende(m, x, 0.28, t / 2, b * 0.5, top - 0.55);
  }
}

function steinofen(m) {
  const w = 4.5, d = 6.5, y0 = 0.62, e = 3.55, h = 2.75, zv = d / 2;
  // Feldsteinsockel bis in den Boden, darueber Backstein mit vorstehendem Gesims
  m.box(0, -0.35, 0, w + 0.3, y0 + 0.35, d + 0.3, { ...FELD, taper: 0.06 }); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => zacken(m, (r & 1 ? d : w) / 2, y0, (r & 1 ? w : d) / 2)); m.box(0, y0 - 0.02, 0, w, e - y0 + 0.02, d, { ...ZIEGEL, skip: 'bt' });
  m.box(0, e - 0.2, 0, w + 0.05, 0.09, d - 0.7, { ...KALK, skip: 'bns' }); m.box(0, e - 0.11, 0, w + 0.14, 0.13, d - 0.7, { ...FORM, skip: '' });
  m.gable(0, e, 0, w, d - 0.56, h, { axis: 'z', c: P.tile, lay: LAY.TILE, gable: false, ov: 0.2, og: 0.02, sag: 0.1 });
  for (const s of [1, -1]) m.at(0, 0, s * (zv - 0.16), s > 0 ? 0 : PI, m => m.at(0, e, 0, 0, m => staffelgiebel(m, w + 0.08, h, 0.34, true)));
  // Langseiten: vier hohe Fenster zwischen Strebepfeilern
  for (const s of [1, -1]) m.at(s * w / 2, 0, 0, s * PI / 2, m => {
    for (let i = 0; i < 4; i++) fenster(m, (i - 1.5) * 1.5, 1.2, 0, 0.56, 1.85);
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.5; m.box(x, -0.2, 0.16, 0.38, 0.95, 0.38, { ...FELD, taper: 0.02 }); m.box(x, 0.75, 0.12, 0.3, 1.55, 0.26, { ...ZIEGEL, skip: 'bnt' }); m.quad(V(x - 0.17, 2.28, 0.28), V(x + 0.17, 2.28, 0.28), V(x + 0.17, 2.66, 0), V(x - 0.17, 2.66, 0), { c: P.tileDark, lay: LAY.TILE }); for (const q of [1, -1]) { const a = V(x + q * 0.15, 2.28, 0), b = V(x + q * 0.15, 2.28, 0.25), c = V(x + q * 0.15, 2.64, 0); q > 0 ? m.tri3(b, a, c, ZIEGEL) : m.tri3(a, b, c, ZIEGEL); } }
  });
  m.at(0, 0, -zv, PI, m => { for (const x of [-1.2, 0, 1.2]) fenster(m, x, 1.3, 0, 0.5, 1.7); });
  // Front: links das Ofenmaul mit Glut im Sockel, rechts die Treppe zum Saal
  m.at(0, 0, zv, 0, m => {
    fenster(m, -1.3, 1.75, 0, 0.5, 1.35); fenster(m, -0.25, 1.75, 0, 0.5, 1.35);
    const T = spitz(1.3, y0 + 0.08, 0.72, 1.45); flaeche(m, T, 0.012, { c: P.oakLight, lay: LAY.PLANKS }); gewaende(m, T, 0.035, 0.12); for (const y of [1.0, 1.55]) m.beam(0.98, y, 0.03, 1.55, y, 0.03, 0.04, { c: P.iron, lay: LAY.METAL });
    for (let i = 0; i < 3; i++) m.box(1.3, -0.1, 0.24 + i * 0.13, 1.1, 0.1 + (y0 + 0.06) * (3 - i) / 3, 0.2 + i * 0.02, { c: dim(P.stoneCap, 0.96 + i * 0.03), lay: LAY.PLAIN });
    // Ofenvorbau
    m.box(-0.95, -0.2, 0.26, 1.7, 1.3, 0.62, { ...ZIEGEL, skip: 'bnt' }); m.quad(V(-1.84, 1.06, 0.62), V(-0.06, 1.06, 0.62), V(-0.06, 1.42, 0), V(-1.84, 1.42, 0), { c: P.tileDark, lay: LAY.TILE }); for (const q of [1, -1]) { const x = -0.95 + q * 0.85, a = V(x, 1.1, 0), b = V(x, 1.1, 0.57), c = V(x, 1.4, 0); q > 0 ? m.tri3(b, a, c, ZIEGEL) : m.tri3(a, b, c, ZIEGEL); }
    m.beam(-1.84, 1.05, 0.61, -0.06, 1.05, 0.61, 0.06, { c: P.tileDark, lay: LAY.PLAIN });
    const O = spitz(-0.95, 0.06, 0.74, 0.76), zo = 0.57; flaeche(m, O, zo + 0.006, { c: [0.012, 0.009, 0.008], lay: LAY.PLAIN, noAO: true }); gewaende(m, O, zo + 0.03, 0.13); flaeche(m, spitz(-0.95, 0.08, 0.56, 0.34), zo + 0.012, { c: [0.30, 0.045, 0.004], lay: LAY.EMBER });
    for (let i = 0; i < 7; i++) m.blob(-1.2 + i * 0.083, 0.09, zo + 0.05 + 0.05 * m.rnd(), 0.05 + 0.02 * m.rnd(), { c: i % 3 ? P.soot : [0.5, 0.08, 0.008], lay: i % 3 ? LAY.ROCK : LAY.EMBER, nu: 5, nv: 3 });
    m.box(-0.95, -0.05, 0.78, 1.0, 0.08, 0.42, { c: P.base, lay: LAY.PLAIN }); m.anchor('fire', -0.95, 0.2, zo + 0.12, { s: 0.3, kind: 'torch' });
  });
  // dicker Ofenkamin auf der Westseite
  m.box(-1.05, e + 0.4, 1.75, 0.82, 3.0, 0.82, ZIEGEL); m.box(-1.05, e + 3.2, 1.75, 0.96, 0.12, 0.96, { ...FORM, skip: '' }); m.box(-1.05, e + 3.4, 1.75, 0.9, 0.12, 0.9, STEIN); m.box(-1.05, e + 3.52, 1.75, 0.56, 0.03, 0.56, { c: P.soot }); m.anchor('smoke', -1.05, e + 3.65, 1.75, { s: 1.2 });
  // Vorrat fuer den Ofen
  m.at(-2.62, 0, 2.2, PI / 2, m => m.logs(0, 0, 0, 0.9, 3, { r: 0.1 })); m.logs(-2.2, 0, 3.72, 0.7, 2, { r: 0.09 }); m.at(-0.1, 0, 3.86, 0.4, m => { m.blob(0, -0.02, 0, 0.2, { c: P.soot, lay: LAY.SOIL, half: true, nu: 8, nv: 3, sq: 0.6 }); }); m.barrel(2.5, 0, 3.4, 0.17, 0.42);
}

// Alte Eiche: Stamm mit Wurzelanlauf traegt die Baender, den Baum darueber setzt der Wald (flora.js, Anker 'baum')
function eiche(m, x, z, s, sd) {
  const R = { c: dim(lin('#5f564b'), 0.88 + 0.2 * m.rnd()), lay: LAY.BARK }; m.cyl(x, -0.2, z, 0.40 * s, 0.25 * s, 0.62, 9, { ...R, skip: 't' }); m.cyl(x, 0.4, z, 0.255 * s, 0.235 * s, 1.0, 9, { ...R, skip: 't' });
  for (let i = 0; i < 5; i++) { const a = sd + i * 1.26 + (m.rnd() - 0.5) * 0.5; m.beam(x + cos(a) * 0.16 * s, 0.2, z + sin(a) * 0.16 * s, x + cos(a) * 0.56 * s, -0.07, z + sin(a) * 0.56 * s, 0.13 * s, R); }
  m.anchor('baum', x, 0, z, { art: 'oak', h: 5.6 * s });
}
const BAENDER = [lin('#8a4032'), lin('#a1904f'), lin('#b8ad92'), lin('#56687a')];
function hain(m) {
  const n = 6, R = 2.2; for (let i = 0; i < n; i++) {
    const a = PI / 2 + PI / n + i * 2 * PI / n, x = cos(a) * R, z = sin(a) * R, s = 0.94 + 0.24 * m.rnd(); eiche(m, x, z, s, i * 1.7 + 0.4);
    // Baender am Stamm und an der Innenseite
    for (let k = 0; k < 2; k++) m.cyl(x, 0.60 + k * 0.17, z, 0.272 * s, 0.268 * s, 0.07, 9, { c: BAENDER[(i + k) % 4], lay: LAY.CLOTH, skip: 't' });
    for (let k = 0; k < 3; k++) { const b = a + PI + (k - 1) * 0.55, px = x + cos(b) * 0.275 * s, pz = z + sin(b) * 0.275 * s, y = 0.8, l = 0.34 + 0.2 * m.rnd(), q = { c: BAENDER[(i + k + 1) % 4], lay: LAY.CLOTH, noAO: true, sway: p => 0.25 * max(0, y - p.y) }; m.at(px, 0, pz, PI / 2 - b, m => { m.quad(V(-0.035, y - l, 0), V(0.035, y - l, 0), V(0.035, y, 0), V(-0.035, y, 0), q); m.quad(V(0.035, y - l, 0), V(-0.035, y - l, 0), V(-0.035, y, 0), V(0.035, y, 0), q); }); }
  }
  // niedriger Flechtzaun, nach vorn offen
  const Z = 15, rz = 3.2; for (let i = 0; i < Z; i++) { const a = PI / 2 + 0.24 + (2 * PI - 0.48) * i / Z, b = PI / 2 + 0.24 + (2 * PI - 0.48) * (i + 1) / Z; m.fence(cos(a) * rz, sin(a) * rz, cos(b) * rz, sin(b) * rz, { h: 0.42 + 0.06 * m.rnd(), wicker: true }); }
  for (const s of [-1, 1]) m.beam(s * 0.78, -0.1, 3.12, s * 0.8, 1.15, 3.12, 0.13, HOLZ);
  // Opferstelle: flacher Findling, Asche, Steinkreis, dazu Farn und Moos
  m.blob(0, 0.02, -0.35, 0.52, { c: P.rock, lay: LAY.ROCK, sq: 0.5, nu: 9, nv: 5, noise: 0.14 }); m.cyl(0, 0.0, 0.62, 0.34, 0.3, 0.035, 10, { c: P.soot, lay: LAY.SOIL }); for (let i = 0; i < 9; i++) { const a = i * 0.698; m.blob(cos(a) * 0.4, 0.03, 0.62 + sin(a) * 0.4, 0.09 + 0.03 * m.rnd(), { c: dim(P.rock, 0.9 + 0.25 * m.rnd()), lay: LAY.ROCK, nu: 5, nv: 3, sq: 0.7 }); }
  for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 1.35 + 1.5 * m.rnd(), x = cos(a) * r, z = sin(a) * r; if (z > 1.6 && abs(x) < 0.7) continue; m.blob(x, 0.02, z, 0.13 + 0.09 * m.rnd(), { c: i % 3 ? P.moss : P.leaf, lay: LAY.LEAF, nu: 6, nv: 3, half: true, sq: 0.7, noise: 0.3 }); }
}

export { spitz, flaeche, gewaende, fenster, blende, staffelgiebel, zacken, ZIEGEL, FORM, FELD, KALK };
export const MODELS = alsBau({ steinofen: { make: steinofen }, hain: { make: hain } });
