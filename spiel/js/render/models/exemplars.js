// Referenzmodelle: legen Qualitaet und Stil fest.
import { LAY } from '../kit.js';
import { P } from '../palette.js';
import { Vector3 } from '../../../lib/three.webgpu.js';
const vec = (x, y, z) => new Vector3(x, y, z);

// Fachwerkhaus, Grundflaeche 4x4, Tuer nach +z
export function house2(m, v = 0) {
  const roofs = [P.tile, P.tileOld, P.tileDark], walls = [P.plaster, P.plasterWarm, P.plasterRose, P.plasterGrey], w = 2.6, d = 2.3;
  m.at(-0.35, 0, -0.35, 0, m => {
    m.box(0, 0, 0, w, 0.16, d, { c: P.rubble, lay: LAY.RUBBLE });
    m.box(0, 0.16, 0, w - 0.08, 0.98, d - 0.08, { c: v % 2 ? P.rubble : walls[(v + 1) % 4], lay: v % 2 ? LAY.RUBBLE : LAY.PLASTER, skip: 'bt' });
    m.beam(-w / 2 - 0.06, 1.16, d / 2 + 0.05, w / 2 + 0.06, 1.16, d / 2 + 0.05, 0.13, { c: P.oak }); m.beam(-w / 2 - 0.06, 1.16, -d / 2 - 0.05, w / 2 + 0.06, 1.16, -d / 2 - 0.05, 0.13, { c: P.oak });
    for (let i = 0; i < 7; i++) m.beam(-w / 2 + 0.1 + i * (w - 0.2) / 6, 1.1, d / 2 - 0.05, -w / 2 + 0.1 + i * (w - 0.2) / 6, 1.1, d / 2 + 0.16, 0.08, { c: P.oakLight });
    m.timberFrame(0, 1.2, 0, w + 0.16, 1.02, d + 0.22, { c: walls[v % 4], tc: P.oak, sd: v * 7 });
    m.gable(0, 2.22, 0, w + 0.16, d + 0.22, 1.62, { c: roofs[v % 3], lay: LAY.TILE, gable: false, sag: 0.05 });
    for (const s of [-1, 1]) m.at(s * (w / 2 + 0.08), 2.22, 0, s * Math.PI / 2, m => { // Giebel mit Fachwerk
      const hd = (d + 0.22) / 2, T = { c: P.oak };
      m.tri3(vec(-hd, 0, 0), vec(hd, 0, 0), vec(0, 1.62, 0), { c: walls[v % 4], lay: LAY.PLASTER });
      m.beam(-hd + 0.05, 0.05, 0.025, hd - 0.05, 0.05, 0.025, 0.1, T); m.beam(-hd * 0.55, 0.72, 0.025, hd * 0.55, 0.72, 0.025, 0.09, T); m.beam(0, 0, 0.025, 0, 1.5, 0.025, 0.1, T);
      m.beam(-hd * 0.5, 0.05, 0.025, -hd * 0.18, 0.72, 0.025, 0.08, T); m.beam(hd * 0.5, 0.05, 0.025, hd * 0.18, 0.72, 0.025, 0.08, T); m.window(-0.27, 0.2, 0.01, 0.2, 0.3); m.window(0.27, 0.2, 0.01, 0.2, 0.3);
    });
    m.door(-0.5, 0.05, d / 2, 0.5, 0.94); m.box(-0.5, 0, d / 2 + 0.14, 0.74, 0.07, 0.3, { c: P.stoneDark, lay: LAY.PLAIN });
    m.window(0.55, 0.46, d / 2 - 0.03, 0.4, 0.4, { shut: true, sc: P.white, team: 0.85, sill: true });
    m.window(-0.68, 1.52, d / 2 + 0.115, 0.3, 0.4, { shut: true, sc: P.white, team: 0.85 }); m.window(0.68, 1.52, d / 2 + 0.115, 0.3, 0.4, { shut: true, sc: P.white, team: 0.85, sill: v % 2 === 0 });
    m.at(w / 2 + 0.08, 0, 0, Math.PI / 2, m => { m.window(-0.45, 1.55, 0.005, 0.26, 0.36); m.window(0.5, 1.55, 0.005, 0.26, 0.36); m.window(0.2, 0.5, -0.11, 0.28, 0.34); });
    m.at(-w / 2 - 0.08, 0, 0, -Math.PI / 2, m => { m.window(0.4, 1.55, 0.005, 0.26, 0.36); }); m.at(0, 0, -d / 2, Math.PI, m => { m.window(-0.6, 1.52, 0.115, 0.28, 0.36); m.window(0.6, 1.52, 0.115, 0.28, 0.36); m.window(0, 0.5, -0.03, 0.3, 0.34); });
    m.chimney(0.62, 2.6, -0.42, 1.5, { c: P.rubble });
    // Anbau mit Pultdach und Brennholz
    m.at(w / 2 + 0.42, 0, -0.35, Math.PI / 2, m => { m.box(0, 0, 0, 1.3, 0.92, 0.72, { c: P.wood, lay: LAY.PLANKS, rotUV: true, skip: 'bt' }); m.lean(0, 0.92, 0, 1.3, 0.76, 0.42, { c: P.shingle, sides: { c: P.wood, lay: LAY.PLANKS } }); m.door(-0.25, 0, 0.36, 0.4, 0.74); });
  });
  // Hof
  m.logs(1.35, 0, 0.95, 0.62, 4, { r: 0.075 }); m.barrel(-1.45, 0, 1.05); m.barrel(-1.62, 0, 0.72, 0.13, 0.32);
  m.box(0.35, 0.2, 1.12, 0.7, 0.05, 0.2, { c: P.woodPale, lay: LAY.PLANKS, skip: '' }); m.box(0.1, 0, 1.12, 0.07, 0.2, 0.16, { c: P.wood }); m.box(0.6, 0, 1.12, 0.07, 0.2, 0.16, { c: P.wood });
  m.fence(-1.9, 1.88, -0.9, 1.88, { h: 0.42 }); m.fence(-1.9, 1.88, -1.9, -1.7, { h: 0.42 }); m.fence(0.1, 1.88, 1.9, 1.88, { h: 0.42 }); m.fence(1.9, 1.88, 1.9, 0.4, { h: 0.42 });
  for (let i = 0; i < 6; i++) m.blob(-1.62, 0.06, -1.3 + i * 0.32, 0.13, { c: i % 2 ? P.leaf : P.leafDark, lay: LAY.LEAF, sq: 0.8, nu: 6, nv: 4 });
}

// Turmwindmuehle, Grundflaeche 4x4. Fluegel sind ein bewegliches Teil.
export function mill(m) {
  m.cyl(0, 0, 0, 1.42, 1.3, 0.5, 14, { c: P.rubble, lay: LAY.RUBBLE }); m.cyl(0, 0.5, 0, 1.26, 0.92, 3.0, 14, { c: P.plaster, lay: LAY.PLASTER, skip: 't' });
  m.cyl(0, 1.5, 0, 1.2, 1.19, 0.1, 14, { c: P.oak, lay: LAY.TIMBER }); m.cyl(0, 3.42, 0, 1.06, 1.12, 0.14, 14, { c: P.oak, lay: LAY.TIMBER, bottom: true });
  m.cyl(0, 3.56, 0, 1.12, 0.62, 0.72, 14, { c: P.shingle, lay: LAY.SHINGLE, skip: 't' }); m.cone(0, 4.28, 0, 0.64, 0.5, 14, { c: P.shingle, lay: LAY.SHINGLE }); m.blob(0, 4.82, 0, 0.07, { c: P.gold, lay: LAY.METAL, noise: 0 });
  for (const a of [0.7, 2.3, 3.9, 5.3]) m.at(Math.sin(a) * 1.1, 0, Math.cos(a) * 1.1, a, m => { m.window(0, 1.95, -0.02, 0.28, 0.4); });
  m.at(0, 0, 1.24, 0, m => { m.door(0, 0.12, 0.06, 0.56, 1.0, { arch: true }); m.stairs(0, 0, 0.32, 0.8, 0.12, 0.34, 2, { c: P.stoneDark }); });
  // Kragen fuer die Fluegelwelle, Fluegel zeigen nach +z
  m.box(0, 3.62, 0.86, 0.5, 0.5, 0.6, { c: P.wood, lay: LAY.PLANKS, skip: '' }); m.anchor('sails', 0, 3.86, 1.24);
  m.sack(1.2, 0, 1.2); m.sack(1.42, 0, 0.98, 0.15); m.sack(1.32, 0.26, 1.12, 0.14); m.at(-1.35, 0, 1.1, 0.5, m => { m.wheel(0, 0.3, 0.05, 0.3, { t: 0.08 }); });
  m.cyl(-1.15, 0, 1.42, 0.34, 0.34, 0.16, 12, { c: P.stoneDark, lay: LAY.PLAIN });
}
export function millSails(m) {
  m.push(); m.rotX(Math.PI / 2); m.cyl(0, -0.3, 0, 0.09, 0.09, 0.42, 8, { c: P.oak, lay: LAY.TIMBER, bottom: true }); m.pop();
  for (let i = 0; i < 4; i++) { m.push(); m.rotZ(i * Math.PI / 2 + 0.3);
    m.beam(0, 0, 0.06, 0, 2.05, 0.06, 0.08, { c: P.oak }); m.beam(0.42, 0.42, 0.05, 0.42, 2.02, 0.05, 0.04, { c: P.oakLight });
    for (let k = 0; k < 8; k++) m.beam(-0.06, 0.42 + k * 0.225, 0.05, 0.42, 0.42 + k * 0.225, 0.05, 0.03, { c: P.oakLight });
    const a = vec(0.02, 0.44, 0.035), b = vec(0.41, 0.44, 0.0), c = vec(0.41, 2.0, 0.0), d = vec(0.02, 2.0, 0.035), o = { c: P.cloth, lay: LAY.CLOTH, noAO: true }; m.quad(a, b, c, d, o); m.quad(b, a, d, c, o); m.pop(); }
}

// Hauptburg Stufe 2, Grundflaeche 9x9, Eingang nach +z
export function keep2(m) {
  const S = { c: P.stone, lay: LAY.ASHLAR }, S2 = { c: P.stoneDark, lay: LAY.ASHLAR }, slate = { c: P.slate, lay: LAY.SLATE };
  // Sockel
  m.box(0, 0, 0, 8.6, 0.34, 8.4, { c: P.rubble, lay: LAY.RUBBLE, taper: 0.12, topO: { lay: LAY.COBBLE, c: P.stoneDark } });
  // Bergfried (hinten links)
  m.at(-2.05, 0.3, -2.0, 0, m => {
    m.box(0, 0, 0, 3.5, 0.7, 3.5, { ...S2, taper: 0.12 }); m.box(0, 0.7, 0, 3.24, 6.3, 3.24, { ...S, taper: 0.05 }); m.box(0, 3.3, 0, 3.3, 0.1, 3.3, { c: P.stoneCap });
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(x * 1.56, 0, z * 1.56, 0.42, 6.6, 0.42, { ...S2, taper: 0.05 }); // Eckquader
    m.corbels(0, 0, 3.14, 3.14, 6.78, { k: 0.24 }); m.box(0, 6.98, 0, 3.66, 0.22, 3.66, { ...S, skip: '' }); m.crenelRing(0, 0, 3.66, 3.66, 7.2, { c: P.stone, cap: P.stoneCap });
    m.box(0, 7.2, 0, 2.3, 0.55, 2.3, S2); m.hip(0, 7.75, 0, 2.3, 2.3, 1.9, { ...slate, ov: 0.22 }); m.flag(0, 9.5, 0, 1.25, 0.72, { pole: 1.5 });
    for (const r of [0, 1, 2, 3]) m.at(0, 0, 0, r * Math.PI / 2, m => { m.archWindow(-0.6, 4.4, 1.6, 0.28, 0.72, { fc: P.stoneCap }); m.archWindow(0.6, 4.4, 1.6, 0.28, 0.72, { fc: P.stoneCap }); m.slit(0, 2.2, 1.62); m.slit(0.85, 5.75, 1.58); m.slit(-0.85, 5.75, 1.58); });
    m.at(0, 0, 0, 0, m => m.banner(0, 3.9, 1.6, 0.62, 1.5));
  });
  // Palas (rechts) mit Ziegeldach
  m.at(1.9, 0.3, -1.35, 0, m => {
    const w = 4.0, d = 4.6; m.box(0, 0, 0, w, 0.4, d, { ...S2, taper: 0.06 }); m.box(0, 0.4, 0, w - 0.1, 3.0, d - 0.1, S); m.box(0, 1.85, 0, w, 0.1, d, { c: P.stoneCap });
    m.gable(0, 3.4, 0, w - 0.1, d - 0.1, 2.35, { axis: 'z', c: P.tile, lay: LAY.TILE, gable: { c: P.stone, lay: LAY.ASHLAR }, ov: 0.24, og: -0.14, sag: 0.03 });
    for (const s of [-1, 1]) m.at(0, 0, 0, s > 0 ? 0 : Math.PI, m => { // Treppengiebel
      for (let i = 0; i < 6; i++) for (const q of [-1, 1]) m.box(q * (1.95 - i * 0.36), 3.3 + i * 0.42, d / 2 - 0.12, 0.38, 0.62, 0.3, { ...S, skip: 'b' }); m.box(0, 5.62, d / 2 - 0.12, 0.42, 0.66, 0.3, S);
      m.archWindow(-1.1, 2.1, d / 2 - 0.05, 0.3, 0.8, { fc: P.stoneCap }); m.archWindow(0, 2.1, d / 2 - 0.05, 0.3, 0.8, { fc: P.stoneCap }); m.archWindow(1.1, 2.1, d / 2 - 0.05, 0.3, 0.8, { fc: P.stoneCap }); m.archWindow(0, 4.1, d / 2 - 0.05, 0.36, 0.7, { fc: P.stoneCap });
    });
    m.at(w / 2 - 0.05, 0, 0, Math.PI / 2, m => { for (const x of [-1.5, -0.5, 0.5, 1.5]) { m.archWindow(x, 2.05, 0, 0.3, 0.85, { fc: P.stoneCap }); m.slit(x, 0.8, 0); } for (const x of [-2.1, 0, 2.1]) m.box(x, 0, 0.16, 0.34, 2.6, 0.34, { ...S2, taper: 0.06 }); });
    // Gauben
    for (const z of [-1.1, 0.9]) m.at(1.5, 4.15, z, Math.PI / 2, m => { m.timberFrame(0, 0, 0, 0.7, 0.5, 0.9, { bay: 0.4, mid: false, c: P.plaster }); m.gable(0, 0.5, 0, 0.7, 0.9, 0.45, { axis: 'z', c: P.tileDark, ov: 0.1, og: 0.08, ridge: false }); m.window(0, 0.12, 0.45, 0.28, 0.28); });
    m.chimney(-1.0, 4.6, 0.9, 1.6, { c: P.rubble });
  });
  // runder Treppenturm mit Kegeldach
  m.at(-0.12, 0.3, 0.35, 0, m => { m.cyl(0, 0, 0, 0.95, 0.88, 0.5, 14, S2); m.cyl(0, 0.5, 0, 0.84, 0.8, 5.1, 14, S); m.cyl(0, 5.6, 0, 0.98, 0.98, 0.18, 14, { c: P.stoneCap, bottom: true }); m.cyl(0, 5.78, 0, 0.88, 0.88, 0.5, 14, S); m.cone(0, 6.26, 0, 1.14, 2.2, 14, slate); m.blob(0, 8.5, 0, 0.09, { c: P.gold, lay: LAY.METAL, noise: 0 }); m.beam(0, 8.5, 0, 0, 8.95, 0, 0.035, { c: P.iron }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, -0.5 + i * 0.55, m => m.slit(0, 1.4 + i * 1.05, 0.83)); for (const a of [-0.8, 0, 0.8]) m.at(0, 0, 0, a, m => m.archWindow(0, 5.82, 0.87, 0.18, 0.38, { frame: false })); });
  // Freitreppe zum Hocheingang
  m.at(1.9, 0.3, 1.85, 0, m => { m.box(-0.2, 0, 0.0, 1.7, 1.0, 1.1, { ...S2, topO: { lay: LAY.COBBLE } }); m.at(1.35, 0, 0, Math.PI / 2, m => m.stairs(0, 0, 0.0, 1.05, 1.0, 1.45, 7, { c: P.stoneCap })); m.door(-0.2, 1.0, -0.84, 0.8, 1.35, { arch: true, sc: P.stoneCap }); m.beam(-1.0, 1.0, 0.5, -1.0, 1.55, 0.5, 0.08, { c: P.oak }); m.beam(0.6, 1.0, 0.5, 0.6, 1.55, 0.5, 0.08, { c: P.oak }); m.beam(-1.0, 1.5, 0.5, 0.6, 1.5, 0.5, 0.06, { c: P.oak }); m.at(-0.2, 2.62, -0.6, 0, m => m.lean(0, 0, 0, 1.5, 0.8, 0.5, { c: P.slate, lay: LAY.SLATE })); });
  // Ringmauer des Vorhofs
  const wall = (ax, az, bx, bz) => { const len = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax); m.at((ax + bx) / 2, 0.3, (az + bz) / 2, a, m => { m.box(0, 0, 0, len, 1.25, 0.46, S); m.crenels(-len / 2, 0.13, len / 2, 0.13, 1.25, { base: 0.14, h: 0.34, c: P.stone, cap: P.stoneCap }); }); };
  wall(-4.0, 3.9, -0.95, 3.9); wall(0.95, 3.9, 4.0, 3.9); wall(4.0, 3.9, 4.0, 0.95); wall(-4.0, -0.2, -4.0, 3.9);
  for (const x of [-0.95, 0.95]) { m.box(x, 0.3, 3.9, 0.62, 1.9, 0.62, S2); m.box(x, 2.2, 3.9, 0.74, 0.12, 0.74, { c: P.stoneCap, skip: '' }); m.at(x, 0, 3.9, 0, m => { m.blob(0, 2.5, 0, 0.2, { c: P.stoneCap, noise: 0 }); }); }
  m.stairs(0, 0, 4.35, 1.3, 0.32, 0.5, 3, { c: P.stoneCap });
  // Hofleben
  m.at(-2.9, 0.34, 1.7, 0, m => { m.cyl(0, 0, 0, 0.42, 0.42, 0.42, 12, { c: P.rubble, lay: LAY.RUBBLE, topO: { c: P.dark } }); for (const s of [-1, 1]) m.beam(s * 0.42, 0.3, 0, s * 0.42, 1.2, 0, 0.08, { c: P.oak }); m.beam(-0.5, 1.02, 0, 0.5, 1.02, 0, 0.09, { c: P.oakLight }); m.gable(0, 1.15, 0, 0.9, 0.8, 0.4, { c: P.shingle, lay: LAY.SHINGLE, gable: false, ov: 0.08, og: 0.12, ridge: false }); });
  m.barrel(-3.5, 0.34, 0.5); m.barrel(-3.45, 0.34, 0.85, 0.13); m.crate(-3.1, 0.34, 0.4); m.crate(3.4, 0.34, 3.2, 0.36); m.crate(3.42, 0.63, 3.22, 0.26); m.sack(2.9, 0.34, 3.35); m.logs(-2.2, 0.34, 3.35, 0.7, 3, { r: 0.08 });
}
