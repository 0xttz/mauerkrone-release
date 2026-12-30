// Hauptburg des Deutschen Ordens: das Konventshaus in drei Ausbaustufen, jede mit eigenem Umriss.
// 0 Festes Haus auf Feldstein mit ummauertem Hof, daneben der angefangene Turm   1 zwei Fluegel, Torhaus, Turm mit hoelzernem Wehrgang   2 geschlossenes Viereck mit Ecktuermchen und Hauptturm
// Grundflaeche 9x9, Tuer vorn in der Mitte, Burgfeuer vor der Tuer (data/spots/burg.js, 'orden:keep'). Der Palast des Hochmeisters steht in marienburg.js.
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';
import { LAY_SCALE } from '../textures.js';
import { FEUER_ORDEN } from '../../data/spots/burg.js';
import { spitz, flaeche, gewaende, fenster, blende, staffelgiebel, zacken, FORM, FELD, KALK } from './ordensland.js';
import { fuss, fries, krone, lisenen, kranz, ring, schlitz, schild, WAND, KAPPE, FRIES } from './orden-burg.js';
import { kiste, fackel, lagerfeuer, steinhaufen } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, round, hypot, atan2 } = Math, dim = (c, k) => c.map(v => v * k);
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, BRETT = { c: P.oakLight, lay: LAY.PLANKS }, EISEN = { c: P.iron, lay: LAY.METAL }, DUNKEL = { c: lin('#1b1a1e'), lay: LAY.GLOW, noAO: true }, PFLASTER = { c: P.rubble, lay: LAY.COBBLE, noAO: true, ao: 0.85 };

// ---------- Bauteile ----------
// Fluegel: Laengsachse x, +z zeigt vom Hof weg oder zum Hof. hs Sockelhoehe, y1 Traufe, h First darueber, dl Dach laenger als die Mauer (Kehle), giebel [-1, 1] = Enden mit Staffelgiebel
function fluegel(m, x, z, ry, L, B, o) {
  const { hs = 0.8, y1, h, dl = 0, giebel = [], ton = 1, dach = P.tile, vorn, hinten, fr = true } = o, W = { ...WAND, c: dim(P.brick, ton) };
  m.at(x, 0, z, ry, m => {
    m.box(0, -0.35, 0, L + 0.28, hs + 0.35, B + 0.28, { ...FELD, taper: 0.128 }); const n = max(1, round((y1 - hs) / 1.5)); for (let i = 0; i < n; i++) m.box(0, hs - 0.02 + (y1 - hs + 0.02) * i / n, 0, L, (y1 - hs + 0.02) / n, B, { ...W, skip: 'bt' });
    for (const r of [0, PI]) m.at(0, 0, 0, r, m => { zacken(m, L / 2, hs, B / 2); if (fr) fries(m, L / 2, B / 2, y1 - 0.4, 0.42); kiste(m, -L / 2, L / 2, y1 - 0.32, y1 - 0.16, B / 2 - 0.02, B / 2 + 0.09, FORM, 'n'); });
    const kurz = giebel.length * 0.26, mitte = giebel.length === 1 ? -giebel[0] * 0.13 : 0; m.gable(mitte, y1, 0, L + dl - kurz, B, h, { c: dach, lay: LAY.TILE, gable: false, ov: 0.17, og: 0.0, sag: 0.05, ridgeC: P.tileDark });
    for (const s of giebel) { m.at(s * L / 2, 0, 0, s * PI / 2, m => zacken(m, B / 2, hs, 0)); m.at(s * (L / 2 - 0.15), y1, 0, s * PI / 2, m => staffelgiebel(m, B + 0.06, h, 0.34, true)); }
    if (vorn) m.at(0, 0, B / 2, 0, vorn); if (hinten) m.at(0, 0, -B / 2, PI, hinten);
  });
}
function kamin(m, x, y, z, h, rauch = 1) { m.box(x, y, z, 0.46, h, 0.46, WAND); m.box(x, y + h, z, 0.58, 0.1, 0.58, { ...FORM, skip: '' }); m.box(x, y + h + 0.1, z, 0.44, 0.14, 0.44, { ...WAND, topO: { c: P.soot, lay: LAY.PLAIN } }); if (rauch) m.anchor('smoke', x, y + h + 0.34, z, { s: 0.8 }); }
// schlankes achteckiges Ecktuermchen auf Kragsteinen, y0 Fuss der Auskragung, T Traufe
function tuermchen(m, x, z, y0, T, r, h = 1.7) {
  const n = 8, f = { ...WAND, flat: true }; m.cyl(x, y0, z, 0.08, r, 0.75, n, { ...f, c: P.brickDark, skip: 't' }); m.cyl(x, y0 + 0.75, z, r, r, T - y0 - 0.75, n, { ...f, skip: 't' }); for (const [y, e] of [[y0 + 0.75, 0.04], [T - 0.78, 0.03], [T - 0.1, 0.08]]) m.cyl(x, y, z, r + e, r + e, 0.1, n, { ...FORM, flat: true, bottom: true });
  for (let i = 0; i < n; i++) m.at(x, 0, z, (i + 0.5) * PI / 4, m => { const d = r * cos(PI / 8), L = spitz(0, T - 0.62, r * 0.4, 0.46, 2); flaeche(m, L, d + 0.008, i & 1 ? { ...FRIES } : DUNKEL); });
  m.cyl(x, T, z, r + 0.13, 0.02, h, n, { c: P.tile, lay: LAY.TILE, flat: true, bottom: true }); m.beam(x, T + h - 0.06, z, x, T + h + 0.34, z, 0.035, EISEN); m.blob(x, T + h + 0.06, z, 0.06, { ...EISEN, nu: 6, nv: 4, noise: 0 });
}
function dachreiter(m, x, y, z) {
  m.box(x, y - 0.4, z, 0.52, 0.62, 0.52, { c: P.woodGrey, lay: LAY.PLANKS }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(x + a * 0.2, y + 0.2, z + b * 0.2, x + a * 0.2, y + 0.74, z + b * 0.2, 0.07, HOLZ); m.blob(x, y + 0.48, z, 0.13, { c: P.gold, lay: LAY.METAL, nu: 7, nv: 4, noise: 0 });
  m.cyl(x, y + 0.72, z, 0.46, 0.02, 1.35, 8, { c: P.slate, lay: LAY.SLATE, flat: true, bottom: true }); m.beam(x, y + 2.0, z, x, y + 2.42, z, 0.035, EISEN); m.beam(x - 0.12, y + 2.26, z, x + 0.12, y + 2.26, z, 0.03, EISEN);
}
// Hauptturm im Nordwesten. holz: hoelzerner Wehrgang, sonst Zinnenkranz mit steilem Helm
function hauptturm(m, x, z, h, T, holz) {
  m.at(x, 0, z, 0, m => {
    fuss(m, h, h, 1.0, 0.14); const n = round((T - 1.4) / 1.6); for (let i = 0; i < n; i++) m.box(0, 0.98 + (T - 1.4) * i / n, 0, h * 2, (T - 1.4) / n, h * 2, { ...WAND, c: dim(P.brick, 0.95 + 0.05 * i / n), skip: 'bt' }); lisenen(m, h, h, 1.25, T - 0.94, 0.28);
    const stufen = holz ? [[2.3, 1.9], [6.2, 2.0]] : [[2.3, 1.9], [5.0, 1.9], [T - 4.4, 3.2]]; for (const [y] of stufen.slice(1)) ring(m, h, h, y - 0.34, 0.1, 0.05, FORM);
    for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { for (const [i, [y, k]] of stufen.entries()) { if (i < stufen.length - 1 && r < 2) continue; /* dort stehen die Fluegel davor */ if (i === stufen.length - 1) { for (const q of [-0.56, 0, 0.56]) blende(m, q, y, h, 0.4, k - (q ? 0.35 : 0)); schlitz(m, 0, y + 0.5, h + 0.008, 0.7); } else for (const q of [-0.45, 0.45]) blende(m, q, y, h, 0.5, k); } });
    if (holz) { // vorkragender Wehrgang aus Bohlen mit Pyramidendach
      const e = h + 0.42, Y = T - 0.42; m.box(0, Y - 0.02, 0, h * 2, 0.5, h * 2, { ...WAND, skip: 'bt' }); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { for (const q of [-0.95, -0.32, 0.32, 0.95]) { m.beam(q, Y - 0.5, h, q, Y - 0.02, e, 0.09, HOLZ); m.beam(q, Y, h - 0.1, q, Y, e + 0.08, 0.1, HOLZ); } for (const q of [-1.05, -0.35, 0.35, 1.05]) kiste(m, q - 0.13, q + 0.13, Y + 0.62, Y + 0.84, e + 0.004, e + 0.012, { c: lin('#17161a'), noAO: true }, 'nbtew'); });
      m.box(0, Y + 0.04, 0, e * 2, 1.2, e * 2, { ...BRETT, c: P.woodGrey, skip: '' }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(a * e, Y, b * e, a * e, Y + 1.3, b * e, 0.14, HOLZ); m.hip(0, Y + 1.24, 0, e * 2, e * 2, 2.2, { c: P.tile, lay: LAY.TILE, ov: 0.2 }); m.flag(0, Y + 3.3, 0, 1.5, 0.85, { pole: 1.7, herr: 1, kreuz: 1 });
    } else { krone(m, h, h, T, 0.3); kranz(m, h + 0.3, h + 0.3, 2, 2, T); const k = h - 0.2; m.box(0, T, 0, k * 2, 0.75, k * 2, { ...WAND, skip: 'bt' }); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => flaeche(m, spitz(0, T + 0.16, 0.36, 0.5, 2), k + 0.008, DUNKEL)); m.hip(0, T + 0.75, 0, k * 2, k * 2, 3.1, { c: P.tile, lay: LAY.TILE, ov: 0.16 }); m.flag(0, T + 3.75, 0, 1.6, 0.9, { pole: 1.9, herr: 1, kreuz: 1 }); }
  });
}
// Hofmauer von a nach b, aussen liegt links: Feldstein, Backstein, Abdeckung aus Dachziegeln oder Zinnen
function hofmauer(m, ax, az, bx, bz, h, zinnen) {
  const L = hypot(bx - ax, bz - az), t = 0.36, hs = min(0.75, h * 0.5); m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(-(bz - az), bx - ax), m => {
    m.box(0, -0.35, 0, L, hs + 0.35, t + 0.2, { ...FELD, taper: 0.088 }); m.box(0, hs - 0.02, 0, L, h - hs + 0.02, t, WAND); for (const r of [0, PI]) m.at(0, 0, 0, r, m => zacken(m, L / 2, hs, t / 2));
    if (zinnen) { fries(m, L / 2, t / 2, h - 0.42, 0.42); kiste(m, -L / 2, L / 2, h - 0.14, h - 0.02, -t / 2 - 0.05, t / 2 + 0.07, FORM, ''); const n = max(1, round(L / 0.82)); for (let i = 0; i < n; i++) { const x = -L / 2 + L * (i + 0.5) / n; m.box(x, h - 0.02, t / 2 - 0.11, 0.46, 0.56, 0.24, WAND); m.box(x, h + 0.54, t / 2 - 0.11, 0.53, 0.07, 0.32, { ...KAPPE, skip: '' }); } } else m.gable(0, h, 0, L, t, 0.24, { c: P.tileOld, lay: LAY.TILE, ov: 0.09, og: 0.0, th: 0.05, gable: WAND });
  });
}
function tor(m, w, h, tief = 0) { // Spitzbogentor in der Wandebene
  const L = spitz(0, 0.04, w, h, 5); flaeche(m, L, 0.014, { ...BRETT, c: P.oak }); gewaende(m, L, 0.04, 0.13); if (tief) gewaende(m, spitz(0, 0.04, w + 0.34, h + 0.2, 5), 0.02, 0.1, { c: P.brickPale, lay: LAY.BRICK }); m.beam(0, 0.05, 0.022, 0, h * 0.96, 0.022, 0.035, { c: P.soot, lay: LAY.PLAIN }); for (const y of [0.42, h * 0.55]) for (const s of [-1, 1]) m.beam(s * 0.06, y, 0.024, s * (w / 2 - 0.06), y, 0.024, 0.05, EISEN);
}
const reihe = (n, L, fn) => { for (let i = 0; i < n; i++) fn(-L / 2 + L * (i + 0.5) / n, i); };
const brunnen = (m, x, z) => { m.cyl(x, 0, z, 0.38, 0.36, 0.46, 10, { ...FELD, topO: { c: lin('#20333c'), lay: LAY.PLAIN } }); for (const s of [-1, 1]) m.beam(x + s * 0.36, 0.3, z, x + s * 0.36, 1.25, z, 0.09, HOLZ); m.beam(x - 0.42, 1.08, z, x + 0.42, 1.08, z, 0.09, HOLZ); m.gable(x, 1.25, z, 0.95, 0.7, 0.36, { c: P.tileOld, lay: LAY.TILE, ov: 0.08, og: 0.05, th: 0.05, gable: BRETT }); };
const hofboden = (m, x0, x1, z0, z1) => m.quad(V(x0, 0.03, z1), V(x1, 0.03, z1), V(x1, 0.03, z0), V(x0, 0.03, z0), PFLASTER);
const ziegelstapel = (m, x, z, n) => { for (let i = 0; i < n; i++) m.box(x + (i % 2) * 0.44, 0.03 + (i >> 1) * 0.3, z, 0.4, 0.29, 0.6, { c: dim(P.brick, 0.9 + 0.2 * m.rnd()), lay: LAY.BRICK }); };

// ---------- Stufe 0: Festes Haus ----------
function haus0(m) {
  fluegel(m, 0.75, -2.75, 0, 6.9, 2.9, { hs: 1.5, y1: 3.7, h: 2.9, giebel: [-1, 1], dach: P.tileOld,
    vorn: m => { reihe(4, 6.2, (x, i) => { if (i !== 1) fenster(m, x, 2.05, 0, 0.44, 1.0); }); reihe(5, 6.4, (x, i) => { if (i > 1) schlitz(m, x, 0.75, 0.05, 0.45); });
      // Freitreppe aus Holz zum Hochparterre
      m.at(-0.8, 1.5, 0, 0, m => tor(m, 0.62, 1.25)); m.box(-0.8, 1.36, 0.36, 1.1, 0.1, 0.72, { ...BRETT, skip: '' }); for (const s of [-0.48, 0.48]) m.beam(-0.8 + s, -0.1, 0.66, -0.8 + s, 2.2, 0.66, 0.1, HOLZ); for (let i = 0; i < 6; i++) m.box(-1.5 - i * 0.24, 1.2 - i * 0.23, 0.36, 0.27, 0.07, 0.66, { ...BRETT, skip: '' }); for (const z of [0.06, 0.68]) m.beam(-1.34, 1.32, z, -2.86, -0.08, z, 0.1, HOLZ); m.beam(-1.28, 2.1, 0.68, -2.78, 0.72, 0.68, 0.06, HOLZ); m.beam(-2.78, -0.1, 0.68, -2.78, 0.76, 0.68, 0.08, HOLZ); },
    hinten: m => reihe(5, 6.4, x => { fenster(m, x, 2.05, 0, 0.4, 0.95); schlitz(m, x, 0.75, 0.05, 0.45); }) });
  dachreiter(m, 2.2, 6.65, -2.75); kamin(m, -0.6, 5.2, -3.35, 2.1);
  // Hofmauer mit Bohlentor
  hofmauer(m, 0.95, 4.2, 4.2, 4.2, 1.45); hofmauer(m, -4.2, 4.2, -0.95, 4.2, 1.45); hofmauer(m, 4.2, 4.38, 4.2, -1.3, 1.45); hofmauer(m, -4.2, -1.55, -4.2, 4.38, 1.45);
  for (const s of [-1, 1]) { m.box(s * 0.98, -0.3, 4.2, 0.5, 2.35, 0.56, WAND); m.box(s * 0.98, 2.05, 4.2, 0.6, 0.09, 0.66, { ...FORM, skip: '' }); m.at(s * 0.72, 0, 4.24, s * 1.15, m => { m.box(-s * 0.36, 0.06, 0, 0.72, 1.5, 0.07, { ...BRETT, c: P.oak, skip: '' }); for (const y of [0.4, 1.2]) m.beam(-s * 0.02, y, 0.05, -s * 0.68, y, 0.05, 0.05, EISEN); }); fackel(m, s * 0.98, 1.25, 4.5); }
  m.gable(0, 2.14, 4.2, 2.5, 0.62, 0.62, { c: P.tileOld, lay: LAY.TILE, ov: 0.16, og: 0.06, gable: BRETT });
  // der Hauptturm waechst: Fundament, Geruest, Kran, Ziegel
  m.at(-3.05, 0, -3.05, 0, m => { fuss(m, 1.24, 1.24, 1.0, 0.14); for (let i = 0; i < 4; i++) { const k = 1.24 - 0.2; m.at(0, 0, 0, i * PI / 2, m => { const t = [1.9, 1.62, 1.35, 1.72][i]; m.box(0, 0.98, k, 2.48, t - 0.98, 0.4, WAND); m.box((i & 1 ? -1 : 1) * 0.6, t, k, 1.2, 0.27, 0.4, WAND); }); }
    for (const [x, z] of [[-1.38, 1.4], [1.42, 1.4], [-1.38, -1.4], [1.42, -1.4]]) m.beam(x, -0.1, z, x + 0.04, 3.5, z, 0.1, HOLZ); for (const y of [1.55, 2.85]) { m.beam(-1.5, y, 1.42, 1.52, y, 1.42, 0.08, HOLZ); m.beam(-1.5, y, -1.42, 1.52, y, -1.42, 0.08, HOLZ); m.beam(-1.4, y, -1.52, -1.4, y, 1.52, 0.08, HOLZ); m.beam(1.44, y, -1.52, 1.44, y, 1.52, 0.08, HOLZ); } m.box(0, 2.9, 1.12, 2.9, 0.06, 0.6, { ...BRETT, skip: '' }); m.beam(-1.38, 0.2, 1.46, 1.42, 1.5, 1.46, 0.06, HOLZ);
    m.beam(0.1, 0.9, -0.2, 0.1, 4.9, -0.2, 0.15, HOLZ); m.beam(-0.5, 4.55, -0.35, 1.7, 5.2, 0.35, 0.12, HOLZ); m.beam(0.1, 3.9, -0.2, 1.0, 4.95, 0.12, 0.08, HOLZ); m.beam(1.62, 5.12, 0.32, 1.62, 3.55, 0.32, 0.025, { c: P.rope || P.straw || P.oakLight, lay: LAY.PLAIN }); m.box(1.62, 3.3, 0.32, 0.34, 0.26, 0.28, { ...FELD, skip: '' }); });
  hofboden(m, -1.2, 1.4, -1.2, 4.1); brunnen(m, 2.6, 1.1); ziegelstapel(m, -3.6, 0.3, 6); ziegelstapel(m, -3.55, 1.15, 4); steinhaufen(m, -2.2, 0, 0.6, 0.14, 9); m.logs(3.3, 0, 3.4, 1.2, 3, { r: 0.09 }); m.barrel(3.75, 0, -0.75); m.barrel(3.4, 0, -0.9, 0.13, 0.32);
  m.flag(-0.62, 6.55, -2.75, 1.2, 0.7, { pole: 1.5, herr: 1, kreuz: 1 });
}

// ---------- Stufe 1: zwei Fluegel, Torhaus, Turm ----------
function nordfluegel(m, y1, giebel) {
  fluegel(m, 0, -2.95, 0, 8.4, 2.5, { y1, h: 2.7, giebel, ton: 0.98,
    vorn: m => { for (const x of [-0.9, 0.3, 1.5]) { const L = spitz(x, 0.12, 0.72, 1.35, 3); flaeche(m, L, 0.03, DUNKEL); gewaende(m, L, 0.045, 0.09); } for (const x of [-0.9, 0.3, 1.5]) fenster(m, x, 2.75, 0, 0.42, 1.25); },
    hinten: m => { reihe(5, 6.2, x => fenster(m, x - 0.9, 2.5, 0, 0.46, 1.5)); reihe(4, 6.0, x => schlitz(m, x - 0.9, 1.1, 0, 0.5)); } });
}
function haus1(m) {
  nordfluegel(m, 4.9, [1]); hauptturm(m, -3.05, -3.05, 1.24, 9.4, true);
  // Westfluegel: unten Backstein, oben Fachwerk
  const W = 4.7; m.box(-2.95, -0.35, 0.35, 2.78, 1.15, W + 0.28, { ...FELD, taper: 0.128 }); m.box(-2.95, 0.78, 0.35, 2.5, 1.7, W, WAND); m.at(-1.7, 0, 0.35, PI / 2, m => { zacken(m, W / 2, 0.8, 0); reihe(3, 3.6, (x, i) => { const L = spitz(x, 0.1, 0.7, 1.4, 3); flaeche(m, L, 0.012, i === 1 ? { ...BRETT, c: P.oak } : DUNKEL); gewaende(m, L, 0.03, 0.09); }); }); m.at(-4.2, 0, 0.35, -PI / 2, m => { zacken(m, W / 2, 0.8, 0); reihe(4, 4.2, x => schlitz(m, x, 1.35, 0, 0.55)); });
  m.timberFrame(-2.95, 2.46, 0.35, 2.64, 1.3, W + 0.1, { c: P.plaster, tc: P.oak, bay: 0.95 }); for (const [x, r] of [[-1.63, PI / 2], [-4.27, -PI / 2]]) m.at(x, 0, 0.35, r, m => reihe(3, 4.0, x => m.window(x, 2.9, 0.02, 0.34, 0.46)));
  m.gable(-2.95, 3.76, 0.1, 2.64, W + 0.6, 2.25, { axis: 'z', c: P.tile, lay: LAY.TILE, ov: 0.2, og: 0.12, sag: 0.05, gable: BRETT, ridgeC: P.tileDark });
  // Mauern, runder Eckturm, Torhaus mit Staffelgiebel
  hofmauer(m, 0.9, 4.1, 3.7, 4.1, 2.9, true); hofmauer(m, -4.25, 4.1, -0.9, 4.1, 2.9, true); hofmauer(m, 4.1, 3.7, 4.1, -1.7, 2.9, true);
  m.at(3.72, 0, 3.72, 0, m => { const r = 0.72; m.cyl(0, -0.35, 0, r + 0.13, r + 0.01, 1.3, 14, { ...FELD, skip: 't' }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => zacken(m, 0.27, 0.95, r + 0.004)); for (const [y, h] of [[0.93, 1.6], [2.53, 1.67]]) m.cyl(0, y, 0, r, r, h, 14, { ...WAND, skip: 't' }); for (const [y, e] of [[2.5, 0.03], [4.1, 0.08]]) m.cyl(0, y, 0, r + e, r + e, 0.1, 14, { ...FORM, bottom: true }); for (const a of [0.1, 0.8, 1.5]) m.at(0, 0, 0, a, m => { schlitz(m, 0, 3.0, r, 0.6); }); m.cyl(0, 4.2, 0, r + 0.17, 0.02, 1.8, 14, { c: P.tile, lay: LAY.TILE, bottom: true }); m.beam(0, 5.9, 0, 0, 6.35, 0, 0.035, EISEN); });
  m.box(0, -0.3, 3.6, 2.14, 1.0, 1.64, { ...FELD, taper: 0.06 }); m.box(0, 0.68, 3.6, 2.0, 3.0, 1.5, WAND); m.gable(0, 3.68, 3.42, 2.0, 1.2, 1.7, { axis: 'z', c: P.tile, lay: LAY.TILE, ov: 0.12, og: 0.05, gable: WAND }); m.at(0, 3.68, 4.2, 0, m => staffelgiebel(m, 2.06, 1.7, 0.32, true));
  m.at(0, 0, 4.37, 0, m => { tor(m, 1.02, 1.75, 1); schild(m, 0, 2.8, 0, 0.62); for (const s of [-1, 1]) blende(m, s * 0.7, 2.25, -0.005, 0.3, 1.15); for (const s of [-1, 1]) fackel(m, s * 0.76, 1.2, 0.02); });
  hofboden(m, -1.6, 3.9, -1.6, 3.0); brunnen(m, 2.5, 0.6); kamin(m, 1.9, 6.0, -3.5, 1.9); kamin(m, -3.4, 4.8, 1.3, 1.5, 0); dachreiter(m, 0.6, 7.6, -2.95);
  m.logs(3.4, 0, -1.1, 0.8, 3, { r: 0.09 }); m.barrel(-1.35, 0, 2.4); m.barrel(-1.32, 0, 2.05, 0.13, 0.32); m.crate(1.6, 0.03, 2.7, 0.36);
}

// ---------- Stufe 2: Konventshaus ----------
function haus2(m) {
  const y1 = 5.3, h = 2.7, o = { y1, h }, hof = m => { reihe(3, 3.3, x => { flaeche(m, spitz(x, 0.12, 0.76, 1.55, 3), 0.03, DUNKEL); flaeche(m, spitz(x, 2.3, 0.76, 1.3, 3), 0.012, DUNKEL); }); kiste(m, -1.7, 1.7, 1.98, 2.1, 0, 0.1, FORM, 'n'); };
  fluegel(m, 0, -2.95, 0, 8.4, 2.5, { ...o, giebel: [1], vorn: hof, hinten: m => { reihe(5, 6.2, x => fenster(m, x - 0.9, 2.7, 0, 0.46, 1.6)); reihe(4, 6.0, x => schlitz(m, x - 0.9, 1.15, 0, 0.55)); } });
  for (const s of [-1, 1]) fluegel(m, s * 2.95, 0, s * PI / 2, 3.4, 2.5, { ...o, h: h - 0.12, dl: 2.5, hinten: hof, vorn: m => { reihe(3, 3.4, x => fenster(m, x, 2.7, 0, 0.46, 1.6)); reihe(2, 3.0, x => schlitz(m, x, 1.15, 0, 0.55)); } });
  // Suedfluegel, die Schauseite: links Remter, rechts Kapelle mit hohen Fenstern, in der Mitte die tiefe Portalnische
  fluegel(m, 0, 2.95, 0, 8.4, 2.5, { ...o, giebel: [-1, 1], ton: 1.03, hinten: hof, vorn: m => {
    for (const x of [1.75, 2.55, 3.35]) fenster(m, x, 1.65, 0, 0.5, 2.85); for (const x of [-3.35, -2.55, -1.75]) { fenster(m, x, 3.05, 0, 0.46, 1.4); schlitz(m, x, 1.35, 0, 0.6); } } });
  m.box(0, -0.3, 4.2, 2.3, 1.05, 0.34, { ...FELD, taper: 0.03 }); m.box(0, 0.74, 4.2, 2.2, 4.75, 0.26, { ...WAND, skip: 'bn' }); m.at(0, 5.49, 4.2, 0, m => staffelgiebel(m, 2.24, 1.5, 0.3, true));
  m.at(0, 0, 4.335, 0, m => { const N = spitz(0, 0.04, 1.62, 4.7, 5); flaeche(m, N, 0.036, { ...KALK, c: dim(P.plasterGrey, 0.66) }); gewaende(m, N, 0.06, 0.12); gewaende(m, spitz(0, 0.04, 1.88, 4.9, 5), 0.03, 0.09, { c: P.brickPale, lay: LAY.BRICK }); m.at(0, 0, 0.04, 0, m => tor(m, 1.0, 1.85)); schild(m, 0, 2.95, 0.05, 0.85); for (const s of [-1, 1]) fackel(m, s * 0.96, 1.35, 0.04); });
  hauptturm(m, -3.05, -3.05, 1.26, 12.6, false); for (const [x, z] of [[-4.1, 4.1], [4.1, 4.1], [4.1, -4.1]]) tuermchen(m, x, z, 3.3, 7.7, 0.44);
  hofboden(m, -1.75, 1.75, -1.75, 1.75); brunnen(m, 0, 0); dachreiter(m, 1.9, 7.9, 2.95); kamin(m, 1.2, 6.6, -3.5, 1.9); kamin(m, 3.45, 6.6, 0.2, 1.8);
}

export { fluegel, kamin, tuermchen, hofmauer, tor, reihe, brunnen, hofboden };
export const haus = (m, l = 0) => { [haus0, haus1, haus2][min(2, max(0, l))](m); lagerfeuer(m, FEUER_ORDEN); };

// ---------- Mauertreppe ----------
// Maße wie stairs in burg.js: 3,2 hoch (die Gebaeudeansicht passt sie an die Mauer an), oben buendig an der Mauerflucht. Variante 0 mit Kammertuer, 1 mit offenem Bogen
export function treppe(m, v, W0 = WAND, TRITT = P.brickDark) {
  const WAND = W0;
  const H = 3.2, n = 13, zv = 0.95, d = 2 / n, W = 0.47, yb = 0.42, s = 1 / LAY_SCALE[LAY.BRICK], sr = 1 / LAY_SCALE[LAY.RUBBLE], q4 = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, o) => m.quad(V(ax, ay, az), V(bx, by, bz), V(cx, cy, cz), V(dx, dy, dz), o);
  for (let i = 0; i < n; i++) {
    const z1 = zv - i * d, z0 = i === n - 1 ? -1.1 : z1 - d, y = H * (i + 1) / n, yp = H * i / n, k = 0.92 + 0.16 * m.rnd(), h = y - 0.07; kiste(m, -W - 0.025, W + 0.025, y - 0.07, y, z0, z1 + 0.02, { c: dim(TRITT, k), lay: LAY.BRICK }, ''); q4(-W, yp, z1, W, yp, z1, W, h, z1, -W, h, z1, { ...WAND, ao: 0.86 });
    for (const q of [1, -1]) { const f = (a, b, o, t) => q > 0 ? q4(W, a, z1, W, a, z0, W, b, z0, W, b, z1, { ...o, u0: -z1 * t }) : q4(-W, a, z0, -W, a, z1, -W, b, z1, -W, b, z0, { ...o, u0: z0 * t }); f(0, min(h, yb), { ...FELD, v0: 0 }, sr); if (h > yb) f(yb, h, { ...WAND, v0: yb * s }, s); }
  }
  q4(W, 0, -1.1, -W, 0, -1.1, -W, H - 0.07, -1.1, W, H - 0.07, -1.1, WAND);
  for (const q of [1, -1]) m.at(0, 0, -0.5, q * PI / 2, m => { m.at(q * 0.1, 0, 0, 0, m => zacken(m, 0.45, yb, W)); if (q < 0) { blende(m, 0.02, 1.15, W, 0.36, 0.95); return; } const L = spitz(0, 0.03, 0.46, 1.02, 3); flaeche(m, L, W + 0.012, v ? DUNKEL : BRETT); gewaende(m, L, W + 0.03, 0.08); if (!v) for (const y of [0.3, 0.62]) m.beam(-0.2, y, W + 0.02, 0.16, y, W + 0.02, 0.04, EISEN); schlitz(m, -0.02, 1.62, W, 0.45); });
  m.box(0.3, -0.05, 1.02, 0.34, 0.12, 0.16, { ...FELD, skip: '' });
}
