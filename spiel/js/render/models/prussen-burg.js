// Bauweise der Prussen: Tuerme und Tore als Holzburg, Blockbau aus Rundholz auf einem Fuss aus Erde und Feldsteinen.
// Grundflaechen, Plattformhoehen, Luecken fuer die Schuetzen, Tueren und Ankerpunkte wie in burg.js (data/spots/burg.js gilt fuer beide).
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { q4, kiste, seiten, gatter, fahne, fackel, banner, steinhaufen, staender } from './burg.js';

const PI = Math.PI, { sin, cos, round } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const HELL = lin('#a08a66'), END = { c: HELL, lay: LAY.TIMBER }, ERDE = { c: lin('#5a5238'), lay: LAY.SOIL }, BOHLE = { c: lin('#857762'), lay: LAY.PLANKS }, BALKEN = { c: P.oak, lay: LAY.TIMBER }, DUNKEL = { c: lin('#1a1815'), noAO: true }, EISEN = { c: P.iron, lay: LAY.METAL };
// Rundholz: jeder Stamm anders, manche vergraut, manche noch braun
const rinde = m => ({ c: dim(mix(P.woodGrey, P.wood, 0.75 * m.rnd()), 0.84 + 0.26 * m.rnd()), lay: LAY.BARK });
const liegend = (m, x0, x1, y, z, r) => { m.push(); m.move(x0, y, z); m.rotZ(-PI / 2); m.cyl(0, 0, 0, r, r * (0.9 + 0.1 * m.rnd()), x1 - x0, 6, { ...rinde(m), bottom: true, topO: END }); m.pop(); };
const pfahl = (m, x, z, y0, h, r) => { const c = rinde(m), k = h + 0.07 * (m.rnd() - 0.5); m.cyl(x, y0, z, r, r * 0.94, k, 6, { ...c, skip: 't' }); m.cone(x, y0 + k, z, r * 0.94, 0.17, 6, END); };

// Blockwand rundum, Staemme an den Ecken ueberkreuz. Dahinter ein dunkler Kern gegen Durchblick
function block(m, hx, hz, y0, y1, r = 0.125, ohne = []) {
  const n = round((y1 - y0) / (2 * r * 0.94)), s = (y1 - y0) / n; kiste(m, -hx + r * 0.6, hx - r * 0.6, y0, y1, -hz + r * 0.6, hz - r * 0.6, { c: P.soot, lay: LAY.TIMBER }, 'bt');
  seiten(m, (m, q) => { if (ohne.includes(q)) return; const w = q & 1 ? hz : hx, d = q & 1 ? hx : hz; for (let i = 0; i < n; i++) liegend(m, -w - 0.12 - 0.07 * m.rnd(), w + 0.12 + 0.07 * m.rnd(), y0 + s * (i + (q & 1 ? 1 : 0.5)), d - r, r); });
}
// Fuss: flach geboeschte Erde mit eingelegten Feldsteinen
function erdfuss(m, hx, hz, h, a, ohne = []) {
  seiten(m, (m, r) => { if (ohne.includes(r)) return; const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; q4(m, -w - a, -0.3, d + a, w + a, -0.3, d + a, w, h, d - 0.02, -w, h, d - 0.02, ERDE); for (let i = 0, n = round(w * 3.2); i < n; i++) { const t = 0.1 + 0.55 * m.rnd(), x = -w + 2 * w * (i + 0.2 + 0.6 * m.rnd()) / n; m.blob(x, h * t, d + a * (1 - t) - 0.05, 0.11 + 0.07 * m.rnd(), { c: dim(P.rock, 0.7 + 0.35 * m.rnd()), lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.6, noise: 0.22 }); } });
}
// Plattform auf vorstehenden Balkenkoepfen
function boden(m, HX, HZ, T) {
  m.box(0, T - 0.12, 0, HX * 2, 0.12, HZ * 2, { ...BOHLE, skip: '' }); seiten(m, (m, r) => { const w = r & 1 ? HZ : HX, d = r & 1 ? HX : HZ, n = round(w * 2 / 0.52); for (let i = 0; i <= n; i++) { const x = -w + 0.12 + (2 * w - 0.24) * i / n; m.beam(x, T - 0.21, d - 0.62, x, T - 0.21, d + 0.09, 0.15, { ...BALKEN, endLay: LAY.TIMBER }); } });
}
// Brustwehr: ein liegender Stamm, davor Buendel gespitzter Pfaehle an den Kachelgrenzen. In Kachelmitte bleibt die Luecke
function brustwehr(m, HX, HZ, nx, nz, T, ohne = []) {
  seiten(m, (m, r) => {
    const n = r & 1 ? nz : nx, w = r & 1 ? HZ : HX, d = r & 1 ? HX : HZ; liegend(m, -w, w, T + 0.12, d - 0.14, 0.13); if (ohne.includes(r)) return; liegend(m, -w, w, T + 0.3, d - 0.14, 0.085);
    for (let k = 0; k < n; k++) { const x = k - n / 2; for (let i = k ? -1 : 0; i < 2; i++) { const px = k ? x + i * 0.17 : -w + 0.06 + i * 0.17; pfahl(m, px, d + 0.02, T - 0.3, 1.0, 0.088); } if (!k) pfahl(m, w - 0.23, d + 0.02, T - 0.3, 1.0, 0.088); }
  });
}
const tuer = (m, x, z, h = 1.0, dach = true) => { m.box(x, 0, z - 0.1, 0.78, h + 0.2, 0.3, { ...BALKEN }); m.box(x, 0.06, z + 0.045, 0.52, h, 0.04, { c: P.woodPale, lay: LAY.PLANKS }); for (const y of [0.32, 0.78]) m.box(x, y, z + 0.075, 0.46, 0.05, 0.03, EISEN); m.box(x, -0.1, z + 0.2, 0.8, 0.17, 0.26, { c: P.rubble, lay: LAY.ROCK }); if (dach) m.lean(x, h + 0.2, z + 0.02, 1.0, 0.4, 0.22, { c: P.thatchOld, lay: LAY.THATCH, ov: 0.1, sides: BALKEN }); };
const luke = (m, x, y, z) => { m.box(x, y, z - 0.03, 0.4, 0.3, 0.06, BALKEN); q4(m, x - 0.13, y + 0.07, z + 0.006, x + 0.13, y + 0.07, z + 0.006, x + 0.13, y + 0.22, z + 0.006, x - 0.13, y + 0.22, z + 0.006, DUNKEL); };
const klappe = (m, x, y, z) => { m.box(x, y, z, 0.6, 0.045, 0.6, { c: P.woodPale, lay: LAY.PLANKS }); m.box(x, y + 0.045, z + 0.18, 0.12, 0.03, 0.05, EISEN); };
const streben = (m, hx, hz, y0, y1, k) => seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; for (const s of [-1, 1]) m.beam(s * (w - 0.3), y0, d - 0.02, s * (w - 0.3), y1, d + k, 0.12, BALKEN); });

// Mauertreppe: 3,2 hoch wie stairs in burg.js, oben buendig an der Mauerflucht. Blockwangen aus liegenden Staemmen, Stufen aus halben Staemmen, Variante 1 mit Brennholz
export function treppe(m, v) {
  const H = 3.2, n = 13, zv = 0.95, d = 2 / n, r = 0.105, W = 0.4; for (let i = 0; i < n; i++) { const y = H * (i + 1) / n, z1 = zv - i * d, z0 = i === n - 1 ? -1.1 : z1 - d, k = 0.9 + 0.2 * m.rnd(); kiste(m, -W - 0.05, W + 0.05, y - 0.11, y, z0, z1 + 0.04, { c: P.woodPale.map(q => q * k), lay: LAY.TIMBER }, ''); q4(m, -W, y - H / n - 0.02, z1 - 0.03, W, y - H / n - 0.02, z1 - 0.03, W, y - 0.1, z1 - 0.03, -W, y - 0.1, z1 - 0.03, { ...DUNKEL }); }
  for (const s of [-1, 1]) { for (let y = r, q = 0; y < H - 0.2; y += r * 1.86, q++) { const z = zv - (y + r + 0.06) / H * 2; if (z < -0.95) break; m.push(); m.rotY(-PI / 2); liegend(m, -1.12, z, y, -s * W, r); m.pop(); } m.beam(s * (W + 0.1), -0.1, -0.2, s * (W + 0.1), H * 0.6, -0.2, 0.1, BALKEN); m.beam(s * (W + 0.1), -0.1, -0.86, s * (W + 0.1), H * 0.94, -0.86, 0.1, BALKEN); }
  for (let y = r; y < H - 0.15; y += r * 1.86) liegend(m, -W - 0.06, W + 0.06, y, -1.1 + r * 0.4, r); erdfuss(m, W + 0.02, 1.06, 0.26, 0.12); if (v) m.at(W + 0.24, 0, -0.5, PI / 2, m => m.logs(0, 0, 0, 0.6, 3, { r: 0.08 }));
}

export { boden, klappe, erdfuss, liegend, pfahl, block, streben, luke, tuer, BALKEN, BOHLE, DUNKEL, ERDE, EISEN, HELL };

function turret(m, v) {
  const h = 1.2, T = 4.6; erdfuss(m, h, h, 0.55, 0.34); block(m, h, h, 0.1, T - 0.3); streben(m, h, h, T - 0.95, T - 0.24, 0.26); boden(m, 1.46, 1.46, T); brustwehr(m, 1.46, 1.46, 3, 3, T);
  seiten(m, (m, r) => { if (r) luke(m, 0, 1.6, h + 0.02); luke(m, r & 1 ? -0.4 : 0.4, 3.0, h + 0.02); }); tuer(m, 0.28, h + 0.12); klappe(m, -0.55, T, -0.55); m.barrel(v ? -0.9 : 0.9, T, -0.9, 0.12, 0.3); steinhaufen(m, v ? 0.9 : -0.9, T, 0.9, 0.065, 6);
}
function towerSq(m) {
  const h = 1.62, T = 5.8; erdfuss(m, h, h, 0.75, 0.36); block(m, h, h, 0.1, T - 0.3, 0.145); streben(m, h, h, T - 1.15, T - 0.24, 0.34); boden(m, 1.97, 1.97, T); brustwehr(m, 1.97, 1.97, 4, 4, T);
  seiten(m, (m, r) => { for (const x of [-0.8, 0.8]) { luke(m, x, 3.9, h + 0.02); if (r) luke(m, x, 2.0, h + 0.02); } }); tuer(m, 0, h + 0.14); for (const s of [-1, 1]) fackel(m, s * 0.72, 1.4, h + 0.04);
  m.anchor('fahne', -1.66, T, -1.66); m.anchor('mount', 0, T, 0); klappe(m, -1.0, T, 1.0); m.barrel(1.4, T, -1.4, 0.12, 0.31); steinhaufen(m, -1.4, T, 1.4, 0.07, 9);
}
// Rundturm: Ring aus stehenden Staemmen, mit Weidenseilen gebunden
function towerRd(m) {
  const r = 1.62, T = 6.0, n = 38, R = 2.0; m.cyl(0, -0.3, 0, r + 0.5, r, 1.1, 20, { ...ERDE, skip: 't' }); for (let i = 0; i < 16; i++) { const a = i * 0.41, t = 0.1 + 0.5 * m.rnd(); m.blob(cos(a) * (r + 0.4 * (1 - t)), 0.75 * t, sin(a) * (r + 0.4 * (1 - t)), 0.13 + 0.07 * m.rnd(), { c: dim(P.rock, 0.7 + 0.35 * m.rnd()), lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.6, noise: 0.22 }); }
  m.cyl(0, 0, 0, r - 0.14, r - 0.14, T - 0.2, 16, { c: P.soot, lay: LAY.TIMBER, skip: 't' }); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * PI; m.cyl(cos(a) * (r - 0.12), 0.05, sin(a) * (r - 0.12), 0.145, 0.13, T - 0.25, 6, { ...rinde(m), skip: 't' }); }
  for (const y of [1.55, 3.2, 4.75]) for (const k of [0, 0.09]) m.cyl(0, y + k, 0, r + 0.045, r + 0.045, 0.07, 24, { c: P.woodPale, lay: LAY.WICKER, bottom: true });
  for (let i = 0; i < 16; i++) m.at(0, 0, 0, (i + 0.5) / 8 * PI, m => { m.beam(0, T - 0.21, r - 0.3, 0, T - 0.21, R + 0.09, 0.15, BALKEN); m.beam(0, T - 0.95, r, 0, T - 0.24, R - 0.06, 0.11, BALKEN); }); m.cyl(0, T - 0.12, 0, R, R, 0.12, 24, { ...BOHLE, bottom: true });
  for (let i = 0; i < 12; i++) m.at(0, 0, 0, i * PI / 6, m => { for (const k of [-1, 0, 1]) pfahl(m, k * 0.17, R + 0.02 - 0.012 * k * k, T - 0.3, 1.0, 0.088); }); for (let i = 0; i < 12; i++) m.at(0, 0, 0, (i + 0.5) * PI / 6, m => { liegend(m, -0.52, 0.52, T + 0.12, R - 0.12, 0.13); liegend(m, -0.5, 0.5, T + 0.3, R - 0.12, 0.085); });
  for (let i = 1; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => luke(m, 0, i & 1 ? 2.1 : 3.8, r + 0.05)); m.at(0, 0, 0, 0, m => luke(m, 0, 3.8, r + 0.05)); tuer(m, 0, r + 0.12); for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.46, m => fackel(m, 0, 1.4, r + 0.04));
  m.anchor('fahne', 0, T, -1.66); m.anchor('mount', 0, T, 0); klappe(m, 1.1, T, -0.1); m.barrel(-1.25, T, 1.05, 0.12, 0.3); steinhaufen(m, -1.45, T, -0.7, 0.07, 6);
}

// Torblock: zwei Blockkaesten links und rechts der Durchfahrt, darueber Sturzstaemme bis unter die Plattform
function torblock(m, r, hx, z0, z1, ys, T, R) {
  const c = (r + hx) / 2, w = (hx - r) / 2, zm = (z0 + z1) / 2, t = (z1 - z0) / 2; for (const s of [-1, 1]) m.at(s * c, 0, zm, 0, m => { block(m, w - 0.12, t, 0.05, T - 0.3, R); }); const n = round((T - 0.3 - ys) / (R * 1.88)), h = (T - 0.3 - ys) / n;
  for (const z of [z0 + R, z1 - R]) for (let i = 0; i < n; i++) liegend(m, -r - 0.1, r + 0.1, ys + h * (i + 0.5), z, R); kiste(m, -r, r, ys + 0.02, ys + 0.08, z0 + 0.1, z1 - 0.1, BOHLE, ''); for (const s of [-1, 1]) for (const z of [z0 + 0.02, z1 - 0.02]) m.beam(s * (r - 0.02), 0, z, s * (r - 0.02), ys, z, 0.2, BALKEN);
  q4(m, -r, 0.02, z1 + 0.1, r, 0.02, z1 + 0.1, r, 0.02, z0 - 0.1, -r, 0.02, z0 - 0.1, { ...BOHLE, noAO: true, ao: 0.8, rotUV: true });
}
function gate1(m) {
  const T = 4.4, hx = 1.36, hz = 1.24; torblock(m, 0.56, hx, -hz, hz, 2.25, T, 0.142); erdfuss(m, hx, hz, 0.5, 0.2, [0, 2]); boden(m, 1.48, 1.46, T); brustwehr(m, 1.48, 1.46, 3, 3, T, [2]);
  seiten(m, m => { luke(m, 0, 1.5, hx + 0.02); luke(m, 0, 3.0, hx + 0.02); }, [1, 3]); for (const s of [-1, 1]) fackel(m, s * 0.88, 1.4, hz + 0.03);
  m.anchor('gatter', 0, 1.78, hz - 0.26); fahne(m, -1.2, T, 1.05, 2.1, 1.1, 0.6); klappe(m, 0.8, T, -0.7); m.barrel(-1.1, T, -1.0, 0.12, 0.3); steinhaufen(m, -0.9, T, 0.95, 0.065, 6);
}
// Grosses Tor: zwei Blocktuerme, die vorn vorspringen, dazwischen die Bruecke der Schuetzen
function gate2(m) {
  const T = 5.6, hx = 2.76, zb = -2.24, zf = 1.02, zv = 2.2, r = 1.02; torblock(m, r, hx, zb, zf, 2.7, T, 0.135); for (const s of [-1, 1]) m.at(s * (r + hx) / 2, 0, (zf + zv) / 2 - 0.1, 0, m => { block(m, (hx - r) / 2 - 0.02, (zv - zf) / 2 + 0.1, 0.05, T - 0.3, 0.135, [2]); luke(m, 0, 3.6, (zv - zf) / 2 + 0.12); luke(m, 0, 1.8, (zv - zf) / 2 + 0.12); });
  m.at(0, 0, (zb + zv) / 2, 0, m => erdfuss(m, hx, (zv - zb) / 2, 0.65, 0.24, [0, 2])); for (const s of [-1, 1]) m.at(s * (r + hx) / 2, 0, zv, 0, m => { q4(m, -0.92, -0.3, 0.26, 0.92, -0.3, 0.26, 0.86, 0.6, 0, -0.86, 0.6, 0, ERDE); for (let i = 0; i < 4; i++) m.blob(-0.66 + i * 0.44, 0.1 + 0.2 * m.rnd(), 0.13, 0.13 + 0.05 * m.rnd(), { c: dim(P.rock, 0.7 + 0.35 * m.rnd()), lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.6, noise: 0.22 }); });
  const zm = (zb - 0.18 + 2.4) / 2, Z = (2.4 - zb + 0.18) / 2; m.at(0, 0, zm, 0, m => { boden(m, 2.96, Z, T); brustwehr(m, 2.96, Z, 6, 5, T, [2]); }); for (let i = 0; i < 4; i++) liegend(m, -r - 0.2, r + 0.2, T - 0.42 - i * 0.25, zv - 0.14, 0.13); for (const s of [-1, 1]) m.beam(s * (r + 0.02), 3.3, zv - 0.14, s * 0.35, T - 1.2, zv - 0.14, 0.15, BALKEN);
  seiten(m, m => { for (const z of [-1.2, 0.2, 1.4]) luke(m, z, 3.4, hx + 0.02); }, [1, 3]); m.at(0, 0, 0, PI, m => { tuer(m, 2.05, -zb + 0.12); for (const s of [-1, 1]) { luke(m, s * 1.9, 3.4, -zb + 0.02); fackel(m, s * 1.3, 1.6, -zb + 0.03); } });
  banner(m, 0, 4.72, zv + 0.02, 0.8, 1.1, { frei: true }); fahne(m, 2.0, T, 2.0, 2.7, 1.35, 0.74); for (const s of [-1, 1]) m.anchor('gatter', 0, 1.86, s > 0 ? zf - 0.3 : zb + 0.3);
  klappe(m, -1.95, T, -0.4); klappe(m, 1.95, T, -0.4); m.barrel(-0.2, T, zb + 0.35, 0.13, 0.33); m.barrel(0.12, T, zb + 0.31, 0.11, 0.28); steinhaufen(m, 0.98, T, 1.8, 0.07, 9); staender(m, 1.0, T, zb + 0.3, 0);
}

const FAHNE = () => [{ name: 'fahne', when: 'fahne', make: k => fahne(k, 0, 0, 0, 2.4, 1.25, 0.68) }];
export const MODELS = alsBau({
  'prussen:turret': { variants: 2, make: turret }, 'prussen:towerSq': { make: towerSq, parts: FAHNE() }, 'prussen:towerRd': { make: towerRd, parts: FAHNE() },
  'prussen:gate1': { make: gate1, parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] }, 'prussen:gate2': { make: gate2, parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
});
