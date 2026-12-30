// Hauptburg der Prussen: grosse Holzhalle auf einem Erdwerk, drei Ausbaustufen mit eigenem Umriss.
// 0 Langhaus auf flachem Huegel, Flechtzaun   1 groessere Halle auf hohem Wall, offener Wachturm, Palisade   2 Holz-Erde-Werk mit Blockwand, Quergiebel, Blockturm und Torhaus
// Grundflaeche 9x9, Hof vorn mit dem Burgfeuer an derselben Stelle wie in burg.js (data/spots/burg.js, 'keep').
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';
import { vnoise } from '../../core/noise.js';
import { liegend, pfahl, block, streben, luke, tuer, BALKEN, BOHLE, DUNKEL, ERDE, HELL } from './prussen-burg.js';
import { q4, fackel, lagerfeuer } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, sign, round, hypot } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const STROH = { c: P.thatchOld, lay: LAY.THATCH }, SCHINDEL = { c: P.woodGrey, lay: LAY.SHINGLE }, GRAS = lin('#566034'), LEHM = lin('#5e4f38');

// Erdwerk aus abgerundeten Rechtecken [halbe Breite, halbe Tiefe, Hoehe], Boeschung mit Gras, oben getretener Lehm
function erdwerk(m, z0, R) {
  const n = 40, G = R.map(([a, b, y], j) => Array.from({ length: n }, (_, i) => { const t = -2 * PI * i / n, c = cos(t), s = sin(t), e = 0.42, x = a * sign(c) * abs(c) ** e, z = b * sign(s) * abs(s) ** e, q = j && j < R.length - 2 ? 0.2 * (vnoise(x * 0.9 + 9, z * 0.9 + y + 9, 77) - 0.5) : 0; return V(x * (1 + q * 0.2), y + q, z0 + z * (1 + q * 0.2)); })), g = (j, i) => G[max(0, min(R.length - 1, j))][(i + n) % n], N = (j, i) => g(j, i + 1).clone().sub(g(j, i - 1)).cross(g(j + 1, i).clone().sub(g(j - 1, i))).normalize();
  for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) { const a = g(j, i), b = g(j, i + 1), c = g(j + 1, i + 1), d = g(j + 1, i), oben = j >= R.length - 3, w = vnoise(a.x * 1.1 + 40, a.z * 1.1 + a.y + 40, 79), o = { lay: LAY.SOIL, noAO: true, c: dim(mix(GRAS, LEHM, oben ? 0.85 : max(0, w - 0.45) * 1.7), 0.86 + 0.24 * w) }, u = p => [(p.x + p.z * 0.3) * 0.5, (p.z * 0.9 - p.y * 0.8) * 0.5]; m.tri(a, b, c, u(a), u(b), u(c), o, N(j, i), N(j, i + 1), N(j + 1, i + 1)); m.tri(a, c, d, u(a), u(c), u(d), o, N(j, i), N(j + 1, i + 1), N(j + 1, i)); }
}
const steine = (m, x0, x1, z, y, n) => { for (let i = 0; i < n; i++) m.blob(x0 + (x1 - x0) * (i + 0.2 + 0.6 * m.rnd()) / n, y + 0.12 * m.rnd(), z + 0.14 * (m.rnd() - 0.5), 0.13 + 0.09 * m.rnd(), { c: dim(P.rock, 0.7 + 0.35 * m.rnd()), lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.62, noise: 0.22 }); };
// gekreuzte Giebelbretter mit Pferdekoepfen
function giebelkreuz(m, x, y, z, k, s = 1) { // Ebene yz, k Dachneigung
  for (const q of [-1, 1]) { const dz = 0.62 * s, dy = dz * k; m.beam(x, y - dy * 1.4, z + q * dz * 1.4, x, y + dy * 0.75, z - q * dz * 0.75, 0.12 * s, { c: P.woodPale, lay: LAY.TIMBER, tw: 0.07 }); m.box(x, y + dy * 0.75 - 0.05, z - q * (dz * 0.75 + 0.1 * s), 0.08, 0.15 * s, 0.32 * s, { c: P.woodPale, lay: LAY.TIMBER, skip: '' }); }
}
// Halle in Blockbau, First entlang x: niedrige Waende, tief gezogenes Dach, Rauchhaube auf dem First
function halle(m, x, y, z, L, B, hw, hr, o = {}) {
  const ov = o.ov ?? 0.5, dach = o.dach || STROH, k = hr / (B / 2); m.at(x, y, z, 0, m => {
    block(m, L / 2, B / 2, 0, hw - 0.24, 0.135); m.box(0, hw - 0.26, 0, L - 0.1, 0.28, B - 0.1, { ...BOHLE, c: P.wood }); m.gable(0, hw, 0, L, B, hr, { ...dach, ov, og: 0.42, sag: 0.14, th: 0.2, gable: { ...BOHLE, c: P.wood } });
    for (const s of [-1, 1]) { giebelkreuz(m, s * (L / 2 + 0.44), hw + hr + 0.24, 0, k); m.at(s * L / 2, hw, 0, s * PI / 2, m => { for (const q of [-0.5, 0, 0.5]) m.beam(q * B * 0.6, 0.02, 0.03, q * B * 0.6, hr * (1 - abs(q) * 1.2) - 0.1, 0.03, 0.1, BALKEN); m.beam(-B * 0.34, hr * 0.32, 0.05, B * 0.34, hr * 0.32, 0.05, 0.11, BALKEN); q4(m, -0.17, hr * 0.42, 0.02, 0.17, hr * 0.42, 0.02, 0.17, hr * 0.42 + 0.34, 0.02, -0.17, hr * 0.42 + 0.34, 0.02, DUNKEL); }); }
    // Firststangen halten das Stroh
    if (dach === STROH) for (let i = 0, n = round(L / 0.8); i <= n; i++) { const px = -L / 2 + L * i / n; for (const q of [-1, 1]) m.beam(px + 0.1 * q, hw + hr + 0.36, -q * 0.12, px - 0.06 * q, hw + hr - 0.42, q * 0.45 / k * 1.0 + q * 0.14, 0.065, { ...BALKEN, open: true }); }
    const rx = o.rauch ?? 0, rl = o.rl || 1.3; m.box(rx, hw + hr - 0.15, 0, rl, 0.52, 0.62, { c: P.soot, lay: LAY.PLANKS }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(rx + a * rl / 2, hw + hr - 0.3, b * 0.32, rx + a * rl / 2, hw + hr + 0.4, b * 0.32, 0.09, BALKEN); m.gable(rx, hw + hr + 0.36, 0, rl, 0.66, 0.46, { ...dach, ov: 0.24, og: 0.2, th: 0.12, gable: BOHLE }); m.anchor('smoke', rx, hw + hr + 0.95, 0, { s: 1.0 });
    // Vorderseite: geschnitzte Pfosten tragen die Traufe
    const n = o.pf || 5; for (let i = 0; i < n; i++) { const px = -L / 2 + L * i / (n - 1), ty = hw - (ov - 0.08) * k; if (o.frei && abs(px - o.frei) < 0.6) continue; m.beam(px, -0.05, B / 2 + ov - 0.1, px, max(0.4, ty), B / 2 + ov - 0.1, 0.13, BALKEN); m.box(px, max(0.4, ty) * 0.5, B / 2 + ov - 0.1, 0.19, 0.1, 0.19, { c: HELL, lay: LAY.TIMBER, skip: '' }); }
  });
}
// Bohlenweg vom Hof hinauf
function aufgang(m, x, z0, z1, h, w = 1.05) {
  const L = hypot(z0 - z1, h), n = round(L / 0.24); for (const s of [-1, 1]) { m.beam(x + s * (w / 2 - 0.06), -0.06, z0, x + s * (w / 2 - 0.06), h - 0.03, z1, 0.14, BALKEN); m.beam(x + s * w / 2, 0.72, z0 - 0.1, x + s * w / 2, h + 0.66, z1, 0.075, BALKEN); for (const t of [0.05, 0.5, 0.97]) m.beam(x + s * w / 2, h * t - 0.35, z0 + (z1 - z0) * t, x + s * w / 2, h * t + 0.74, z0 + (z1 - z0) * t, 0.1, BALKEN); }
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; m.box(x + 0.03 * (m.rnd() - 0.5), h * t + 0.02, z0 + (z1 - z0) * t, w, 0.06, 0.2, { ...BOHLE, c: dim(BOHLE.c, 0.85 + 0.3 * m.rnd()), skip: '' }); }
}
function palisade(m, ax, az, bx, bz, h, r = 0.1) { const L = hypot(bx - ax, bz - az), n = round(L / (r * 1.92)); for (let i = 0; i <= n; i++) pfahl(m, ax + (bx - ax) * i / n, az + (bz - az) * i / n, -0.2, h + 0.2 + 0.1 * m.rnd(), r); for (const y of [h * 0.45, h * 0.82]) m.beam(ax, y, az, bx, y, bz, 0.07, { c: P.woodPale, lay: LAY.WICKER, tw: r * 2.3 }); }
// geschnitzte Goetterpfaehle
function goetter(m, x, z, n) { for (let i = 0; i < n; i++) { const h = 1.5 + 0.35 * ((i * 2) % 3), px = x - 0.14 * (i & 1), pz = z + i * 0.42; m.cyl(px, -0.1, pz, 0.12, 0.11, h, 7, { ...BALKEN, c: dim(P.oak, 0.9 + 0.2 * m.rnd()) }); m.cyl(px, h - 0.5, pz, 0.145, 0.145, 0.07, 7, { c: HELL, lay: LAY.TIMBER, bottom: true }); m.blob(px, h + 0.02, pz, 0.15, { c: HELL, lay: LAY.TIMBER, nu: 7, nv: 5, sq: 1.25, noise: 0.05 }); m.cone(px, h + 0.12, pz, 0.17, 0.2, 7, { ...BALKEN }); } }
const torpfosten = (m, h) => { for (const s of [-1, 1]) { m.cyl(s * 0.82, -0.2, 4.2, 0.16, 0.14, h + 0.2, 8, BALKEN); fackel(m, s * 0.82, 1.35, 4.36); } };

// ---------- Stufen ----------
function halle0(m) {
  erdwerk(m, -1.9, [[4.45, 2.6, -0.12], [4.2, 2.45, 0.3], [3.95, 2.3, 0.72], [3.75, 2.15, 0.92], [3.4, 1.8, 0.95], [0.02, 0.02, 0.97]]); halle(m, 0, 0.9, -2.0, 5.9, 2.7, 1.2, 2.3, { rauch: 0.9, pf: 5, frei: 0.7, ov: 0.42 }); m.at(0.7, 0.92, -0.66, 0, m => tuer(m, 0, 0.12, 1.0, false)); aufgang(m, 0.7, 1.35, 0.2, 0.92, 0.95);
  // Flechtzaun mit Torpfosten
  for (const [a, b, c, d] of [[-4.2, 0.9, -4.2, 4.2], [-4.2, 4.2, -0.9, 4.2], [0.9, 4.2, 4.2, 4.2], [4.2, 4.2, 4.2, 0.9]]) m.fence(a, b, c, d, { h: 0.95, wicker: true }); torpfosten(m, 1.95); m.beam(-1.1, 1.85, 4.2, 1.1, 1.85, 4.2, 0.15, BALKEN); m.at(0, 0, 0, 0, m => giebelkreuz(m, 1.02, 1.95, 4.2, 0.9, 0.5));
  goetter(m, 3.72, 2.5, 1); steine(m, -3.6, 3.6, 0.62, 0.05, 9); m.logs(3.5, 0, 1.5, 0.9, 3, { r: 0.09 }); m.barrel(3.75, 0, 3.6); m.blob(3.3, 0, 3.3, 0.34, { c: P.hay, lay: LAY.STRAW, half: true, nu: 9, nv: 4, sq: 0.95, noise: 0.12 }); m.flag(-2.9, 4.3, -2.0, 1.2, 0.7, { pole: 1.9, herr: 1 });
}
function halle1(m) {
  erdwerk(m, -1.9, [[4.5, 2.62, -0.12], [4.3, 2.5, 0.6], [4.1, 2.32, 1.3], [3.95, 2.2, 1.66], [3.6, 1.9, 1.7], [0.02, 0.02, 1.72]]); halle(m, -0.9, 1.64, -2.0, 5.5, 3.0, 1.4, 2.9, { rauch: -0.6, rl: 1.7, pf: 5, frei: 1.4, ov: 0.42 }); m.at(0.5, 1.66, -0.5, 0, m => tuer(m, 0, 0.04, 1.0, false)); aufgang(m, 0.5, 2.2, 0.3, 1.68);
  // offener Wachturm: vier Staemme, Plattform, Strohhaube
  m.at(3.05, 1.6, -2.5, 0, m => { const T = 5.3, h = 0.74; for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(a * (h + 0.1), -0.4, b * (h + 0.1), a * h, T + 1.25, b * h, 0.2, BALKEN); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { for (const y of [0.2, 2.5]) { m.beam(-h, y, h + 0.04, h, y + 2.1, h + 0.04, 0.1, BALKEN); m.beam(h, y, h + 0.02, -h, y + 2.1, h + 0.02, 0.1, BALKEN); } for (const y of [2.4, 4.75]) m.beam(-h - 0.1, y, h, h + 0.1, y, h, 0.14, BALKEN); for (let i = 0; i < 9; i++) pfahl(m, -0.92 + i * 0.23, 1.02, T - 0.22, 0.72, 0.085); }); m.box(0, T - 0.12, 0, 2.1, 0.12, 2.1, { ...BOHLE, skip: '' }); m.hip(0, T + 1.3, 0, 1.75, 1.75, 1.7, { ...STROH, ov: 0.36 }); m.beam(0.35, 0, 1.0, 0.35, T, 1.0, 0.07, BALKEN); m.beam(0.0, 0, 1.0, 0.0, T, 1.0, 0.07, BALKEN); for (let i = 1; i < 14; i++) m.beam(0, i * 0.37, 1.02, 0.35, i * 0.37, 1.02, 0.05, { ...BALKEN, open: true }); m.flag(0, T + 2.9, 0, 1.3, 0.75, { pole: 1.6, herr: 1 }); });
  palisade(m, -4.2, 0.9, -4.2, 4.2, 1.75); palisade(m, -4.2, 4.2, -1.02, 4.2, 1.75); palisade(m, 1.02, 4.2, 4.2, 4.2, 1.75); palisade(m, 4.2, 4.2, 4.2, 0.9, 1.75); torpfosten(m, 2.55); m.beam(-1.15, 2.4, 4.2, 1.15, 2.4, 4.2, 0.2, BALKEN); m.gable(0, 2.52, 4.2, 2.3, 0.6, 0.55, { ...STROH, ov: 0.24, og: 0.1, th: 0.12, gable: BOHLE });
  goetter(m, 3.75, 2.3, 2); steine(m, -3.8, -0.6, 0.72, 0.08, 9); steine(m, 1.4, 3.9, 0.72, 0.08, 7); m.logs(3.55, 0, 1.6, 0.86, 4, { r: 0.085 }); m.barrel(3.8, 0, 3.7); m.barrel(3.45, 0, 3.8, 0.13, 0.32); m.crate(-3.8, 0, 1.3, 0.36);
}
function halle2(m) {
  // Holz-Erde-Werk: Blockwand vorn und an den Seiten, dahinter Erde
  const H = 2.25, zc = -1.95, hx = 4.3, hz = 2.35; m.at(0, 0, zc, 0, m => { block(m, hx, hz, -0.1, H - 0.05, 0.15); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; q4(m, -w - 0.12, -0.3, d + 0.2, w + 0.12, -0.3, d + 0.2, w, 0.55, d - 0.02, -w, 0.55, d - 0.02, ERDE); for (let i = 0, n = round(w * 1.4); i <= n; i++) { const x = -w + 0.3 + (2 * w - 0.6) * i / n; m.beam(x, -0.1, d + 0.12, x, H + 0.05, d + 0.05, 0.17, BALKEN); } }); m.box(0, H - 0.1, 0, hx * 2, 0.1, hz * 2, { c: LEHM, lay: LAY.SOIL, noAO: true }); });
  halle(m, -1.05, H - 0.02, -2.15, 5.7, 3.1, 1.5, 3.3, { rauch: -1.5, rl: 1.5, pf: 6, frei: 1.65, ov: 0.42 });
  // Quergiebel ueber der Hallentuer
  m.at(0.6, H - 0.02, -0.55, 0, m => { for (const s of [-1, 1]) m.beam(s * 0.82, 0, 0.62, s * 0.82, 1.75, 0.62, 0.2, { ...BALKEN, c: HELL }); m.gable(0, 1.6, -0.35, 1.75, 1.95, 1.75, { ...STROH, axis: 'z', ov: 0.34, og: 0.1, th: 0.18, gable: { ...BOHLE, c: P.wood } }); m.at(0, 1.6, 0.7, -PI / 2, m => giebelkreuz(m, 0.02, 1.95, 0, 2.0, 0.72)); m.beam(-0.95, 1.62, 0.66, 0.95, 1.62, 0.66, 0.17, BALKEN); tuer(m, 0, 0.12, 1.15, false); }); aufgang(m, 0.6, 2.85, 0.45, H, 1.15);
  // Blockturm mit vorkragendem Obergeschoss
  m.at(3.1, H - 0.1, -3.05, 0, m => { const h = 0.98, T = 5.4; block(m, h, h, 0, T, 0.145); streben(m, h, h, T - 0.62, T - 0.02, 0.3); block(m, h + 0.3, h + 0.3, T, T + 1.25, 0.125); for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { for (const x of [-0.55, 0.55]) luke(m, x, T + 0.5, h + 0.33); if (r !== 3) luke(m, 0, 3.3, h + 0.02); }); m.hip(0, T + 1.3, 0, 2.56, 2.56, 3.2, { ...SCHINDEL, ov: 0.34 }); m.flag(0, T + 4.35, 0, 1.6, 0.9, { pole: 1.9, herr: 1 }); });
  // Palisade und Torhaus
  palisade(m, -4.25, 0.8, -4.25, 4.2, 2.1, 0.115); palisade(m, -4.25, 4.2, -1.25, 4.2, 2.1, 0.115); palisade(m, 1.25, 4.2, 4.25, 4.2, 2.1, 0.115); palisade(m, 4.25, 4.2, 4.25, 0.8, 2.1, 0.115);
  for (const s of [-1, 1]) { m.at(s * 1.0, 0, 3.85, 0, m => block(m, 0.24, 0.52, 0, 2.2, 0.12)); fackel(m, s * 1.0, 1.35, 4.42); } for (const z of [3.42, 3.85, 4.28]) liegend(m, -1.45, 1.45, 2.3, z, 0.13); m.gable(0, 2.42, 3.85, 2.5, 1.25, 1.15, { ...STROH, ov: 0.3, og: 0.14, th: 0.16, gable: { ...BOHLE, c: P.wood } }); for (const s of [-1, 1]) giebelkreuz(m, s * 1.4, 3.74, 3.85, 1.84, 0.62);
  goetter(m, 3.75, 2.15, 3); m.logs(3.6, 0, 1.5, 0.86, 4, { r: 0.085 }); m.barrel(3.8, 0, 3.6); m.barrel(3.45, 0, 3.72, 0.13, 0.32); m.crate(-3.8, 0, 1.2, 0.36); m.sack(-3.4, 0, 1.05, 0.15);
}

export const holzhalle = (m, l = 0) => { [halle0, halle1, halle2][min(2, max(0, l))](m); lagerfeuer(m); };
