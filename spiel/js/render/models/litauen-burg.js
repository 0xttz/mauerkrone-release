// Bauweise des Grossfuerstentums Litauen: dunkle Kiefernstaemme auf hohem Feldsteinfuss, vorkragende Blockgeschosse, steile Schindeldaecher.
// Vorbilder: Holzburgen mit dicht gereihten Blockhaeusern auf dem Wall und einem Tor als Holztunnel (Kuncevicius), Wohntuerme von Medininkai und Trakai. Belege in docs/research/ordensland.md, Abschnitte 8 und 12.
// Grundflaechen, Plattformhoehen, Luecken der Schuetzen, Tueren und Ankerpunkte wie in burg.js, die Hauptburg nutzt dessen Hof mit Feuer.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { towerFlag, q4, kiste, seiten, gatter, fahne, fackel, banner, steinhaufen, staender, lagerfeuer } from './burg.js';
import { fenster } from './ordensland.js';
import { schlitz, WAND } from './orden-burg.js';
import { brunnen, hofboden } from './orden-haus.js';
import { boden, klappe, treppe, BALKEN, BOHLE, EISEN, DUNKEL } from './prussen-burg.js';

const PI = Math.PI, { cos, tan, max, min, round, abs } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const KIEFER = mix(P.oak, P.oakLight, 0.5), HELL = { c: lin('#8d7655'), lay: LAY.TIMBER }, STEIN = { c: mix(P.rock, P.rubble, 0.45), lay: LAY.RUBBLE }, SCHINDEL = { c: mix(P.shingle, P.oak, 0.5), lay: LAY.SHINGLE }, LEHM = { c: mix(P.plasterWarm, P.dirt, 0.48), lay: LAY.PLASTER }, WALL = { c: lin('#64553c'), lay: LAY.SOIL }, BRETT = { c: mix(P.woodGrey, P.oakLight, 0.55), lay: LAY.PLANKS };
const holz = m => ({ c: dim(KIEFER, 0.8 + 0.4 * m.rnd()), lay: LAY.TIMBER });
const stamm = (m, x0, x1, y, z, r) => { m.push(); m.move(x0, y, z); m.rotZ(-PI / 2); m.cyl(0, 0, 0, r, r * 0.95, x1 - x0, 6, { ...holz(m), bottom: true, topO: HELL }); m.pop(); };
const blockwerk = (m, x, z, hx, hz, y0, y1, o = {}) => m.blockbau(x, z, hx * 2 - 0.2, hz * 2 - 0.2, y1 - y0, { y: y0, r: 0.13, ueber: 0.13, seg: 6, c: KIEFER, ...o });
const fuss = (m, x, z, hx, hz, h, a = 0.14) => { m.box(x, -0.35, z, (hx + a) * 2, h + 0.35, (hz + a) * 2, { ...STEIN, taper: a }); m.box(x, h, z, hx * 2 + 0.06, 0.07, hz * 2 + 0.06, { ...BALKEN, skip: 'b' }); };
// Vorkragendes Geschoss auf Balkenkoepfen
const kragen = (m, hx, hz, y, k) => seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz, n = max(2, round(w * 2 / 0.7)); for (let i = 0; i <= n; i++) { const x = -w + 0.14 + (2 * w - 0.28) * i / n; m.beam(x, y - 0.09, d - 0.3, x, y - 0.09, d + k + 0.08, 0.16, BALKEN); m.beam(x, y - 0.55, d - 0.02, x, y - 0.14, d + k - 0.04, 0.1, BALKEN); } });
const luke = (m, x, y, z, w = 0.34) => { m.box(x, y, z - 0.03, w + 0.12, 0.3, 0.08, BALKEN); q4(m, x - w / 2, y + 0.07, z + 0.055, x + w / 2, y + 0.07, z + 0.055, x + w / 2, y + 0.22, z + 0.055, x - w / 2, y + 0.22, z + 0.055, DUNKEL); };
// Tuer mit geschnitzten Pfosten und kleinem Schindeldach
function tuer(m, x, z, h = 1.0, dach = true) { for (const s of [-1, 1]) { m.box(x + s * 0.36, -0.1, z + 0.02, 0.16, h + 0.26, 0.2, BALKEN); m.box(x + s * 0.36, h * 0.55, z + 0.02, 0.2, 0.08, 0.24, { ...HELL, skip: '' }); } m.box(x, h + 0.08, z + 0.02, 0.96, 0.17, 0.22, { ...BALKEN, skip: '' }); m.box(x, 0, z + 0.03, 0.58, h + 0.1, 0.06, { c: P.woodPale, lay: LAY.PLANKS }); for (const y of [0.3, 0.76]) m.box(x, y, z + 0.06, 0.48, 0.05, 0.03, EISEN); m.box(x, -0.1, z + 0.22, 0.86, 0.17, 0.26, { c: P.rubble, lay: LAY.ROCK }); if (dach) m.lean(x, h + 0.25, z + 0.02, 1.0, 0.46, 0.26, { ...SCHINDEL, ov: 0.1, sides: BALKEN }); }

// ---------- Brustwehr aus liegenden Staemmen ----------
// Zwei Lagen laufen durch, zwei weitere stehen auf den Kachelgrenzen. In Kachelmitte bleibt die Luecke
function brust(m, HX, HZ, nx, nz, T, ohne = []) {
  seiten(m, (m, r) => { const n = r & 1 ? nz : nx, w = r & 1 ? HZ : HX, d = (r & 1 ? HX : HZ) - 0.04; if (ohne.includes(r)) { stamm(m, -w, w, T + 0.5, d, 0.06); for (let k = 0; k <= n; k++) { const x = -w + 0.08 + (2 * w - 0.16) * k / n; m.beam(x, T, d, x, T + 0.52, d, 0.09, BALKEN); } return; }
    for (const y of [0.11, 0.31]) stamm(m, -w - 0.12, w + 0.12, T + y, d, 0.115); for (let k = 0; k <= n; k++) { const x = k - n / 2, a = k ? x - 0.26 : -w - 0.12, b = k < n ? x + 0.26 : w + 0.12; for (const y of [0.51, 0.71]) stamm(m, a, b, T + y, d, 0.11); if (k && k < n) m.beam(x, T, d - 0.14, x, T + 0.9, d - 0.14, 0.1, BALKEN); m.box((a + b) / 2, T + 0.81, d, b - a + 0.06, 0.06, 0.3, { ...SCHINDEL, skip: '' }); } });
  for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(a * (HX - 0.16), T, b * (HZ - 0.16), a * (HX - 0.16), T + 0.95, b * (HZ - 0.16), 0.12, BALKEN);
}
// Rahmen eines Schutzdachs rundum, z. B. zwischen Steinfuss und Blockwerk
const schuerze = (m, hx, hz, y, h, a) => seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; q4(m, -w - a, y, d + a, w + a, y, d + a, w, y + h, d, -w, y + h, d, SCHINDEL); q4(m, w + a, y - 0.03, d + a, -w - a, y - 0.03, d + a, -w, y + h - 0.05, d, w, y + h - 0.05, d, { ...BRETT, ao: 0.6 }); m.beam(-w - a, y - 0.02, d + a - 0.02, w + a, y - 0.02, d + a - 0.02, 0.07, BALKEN); });

// ---------- Tuerme ----------
function turret(m, v) {
  const h = 1.2, T = 4.6; fuss(m, 0, 0, h, h, 2.2); blockwerk(m, 0, 0, h, h, 2.27, T - 0.3); kragen(m, h, h, T - 0.24, 0.24); boden(m, 1.46, 1.46, T); brust(m, 1.46, 1.46, 3, 3, T);
  seiten(m, (m, r) => { if (r) schlitz(m, 0, 1.0, h + 0.05, 0.55); luke(m, r & 1 ? -0.4 : 0.4, 3.2, h); }); tuer(m, 0.28, h + 0.12); klappe(m, -0.55, T, -0.55); m.barrel(v ? -0.9 : 0.9, T, -0.9, 0.12, 0.3); steinhaufen(m, v ? 0.9 : -0.9, T, 0.9, 0.065, 6);
}
function towerSq(m) {
  const h = 1.62, T = 5.8; fuss(m, 0, 0, h, h, 3.45, 0.18); schuerze(m, h - 0.04, h - 0.04, 3.5, 0.42, 0.36); blockwerk(m, 0, 0, h - 0.04, h - 0.04, 3.55, T - 0.3); kragen(m, h, h, T - 0.24, 0.3); boden(m, 1.97, 1.97, T); brust(m, 1.97, 1.97, 4, 4, T);
  seiten(m, (m, r) => { for (const x of [-0.75, 0.75]) { luke(m, x, 4.45, h - 0.04); schlitz(m, x, r ? 1.5 : 2.2, h + 0.06, 0.6); } }); tuer(m, 0, h + 0.15); for (const s of [-1, 1]) fackel(m, s * 0.76, 1.4, h + 0.12);
  m.anchor('fahne', -1.66, T, -1.66); m.anchor('mount', 0, T, 0); klappe(m, -1.0, T, 1.0); m.barrel(1.4, T, -1.4, 0.12, 0.31); steinhaufen(m, -1.4, T, 1.4, 0.07, 9);
}
// Rundturm aus Feldstein mit Backsteinkranz, oben eine zwoelfeckige Brustwehr aus Staemmen
function towerRd(m) {
  const r = 1.62, T = 6.0, R = 2.0, k = tan(PI / 12), L = R * k; m.cyl(0, -0.35, 0, r + 0.24, r + 0.02, 1.3, 20, { ...STEIN, skip: 't' }); for (let y = 0.93, i = 0; i < 2; i++, y += 1.5) m.cyl(0, y, 0, r + 0.02 - 0.02 * i, r - 0.02 * i, 1.5, 20, { ...STEIN, skip: 't' }); m.cyl(0, 3.93, 0, r, r, T - 0.15 - 3.93, 20, { ...WAND, skip: 't' }); for (const y of [2.4, 3.86, 5.0]) m.cyl(0, y, 0, r + 0.035, r + 0.035, 0.14, 20, { ...WAND, c: P.brickDark, bottom: true });
  m.at(0, 0, 0, PI / 12, m => m.cyl(0, T - 0.12, 0, R / cos(PI / 12), R / cos(PI / 12), 0.12, 12, { ...BOHLE, flat: true, bottom: true }));
  for (let i = 0; i < 12; i++) { m.at(0, 0, 0, i * PI / 6, m => { m.beam(0, T - 0.21, r - 0.3, 0, T - 0.21, R + 0.1, 0.15, BALKEN); m.beam(0, T - 0.85, r, 0, T - 0.24, R - 0.04, 0.11, BALKEN); m.beam(0, T - 0.1, R - 0.08, 0, T + 0.98, R - 0.08, 0.13, BALKEN); });
    m.at(0, 0, 0, (i + 0.5) * PI / 6, m => { for (const y of [0.11, 0.31]) stamm(m, -L - 0.05, L + 0.05, T + y, R - 0.06, 0.11); for (const s of [-1, 1]) for (const y of [0.51, 0.71]) stamm(m, s > 0 ? 0.25 : -L - 0.04, s > 0 ? L + 0.04 : -0.25, T + y, R - 0.06, 0.105); }); }
  for (let i = 1; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => schlitz(m, 0, i & 1 ? 1.5 : 4.2, r, 0.6)); m.at(0, 0, 0, 0, m => schlitz(m, 0, 4.2, r, 0.6)); tuer(m, 0, r + 0.12); for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.48, m => fackel(m, 0, 1.4, r + 0.05));
  m.anchor('fahne', 0, T, -1.66); m.anchor('mount', 0, T, 0); klappe(m, 1.1, T, -0.1); m.barrel(-1.25, T, 1.05, 0.12, 0.3); steinhaufen(m, -1.45, T, -0.7, 0.07, 6);
}

// ---------- Tore: Holztunnel zwischen Steinpfeilern, darueber ein Blockgeschoss ----------
function tunnel(m, r, z0, z1, ys) { // Rahmen aus Balken, Decke und Bohlenweg
  const n = max(2, round((z1 - z0) / 0.8)); for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; for (const s of [-1, 1]) { m.beam(s * (r - 0.03), 0, z, s * (r - 0.03), ys, z, 0.18, BALKEN); m.beam(s * r, ys - 0.45, z, s * (r - 0.36), ys - 0.04, z, 0.1, BALKEN); } m.beam(-r, ys, z, r, ys, z, 0.2, BALKEN); }
  for (const s of [-1, 1]) kiste(m, s > 0 ? r - 0.03 : -r - 0.03, s > 0 ? r + 0.03 : -r + 0.03, 0, ys, z0, z1, BRETT, ''); q4(m, -r, 0.02, z1 + 0.15, r, 0.02, z1 + 0.15, r, 0.02, z0 - 0.15, -r, 0.02, z0 - 0.15, { ...BOHLE, noAO: true, ao: 0.8, rotUV: true });
}
function gate1(m) {
  const T = 4.4, r = 0.56, hx = 1.36, hz = 1.24, ys = 2.3; for (const s of [-1, 1]) fuss(m, s * (r + hx) / 2, 0, (hx - r) / 2, hz, ys - 0.05, 0.05); tunnel(m, r, -hz + 0.08, hz - 0.08, ys - 0.05); blockwerk(m, 0, 0, hx + 0.04, hz + 0.04, ys + 0.05, T - 0.3); kragen(m, hx, hz, T - 0.24, 0.16); boden(m, 1.48, 1.46, T); brust(m, 1.48, 1.46, 3, 3, T, [2]);
  seiten(m, m => { luke(m, 0, 3.05, hx + 0.04); schlitz(m, 0, 1.1, hx + 0.03, 0.55); }, [1, 3]); for (const s of [-0.75, 0.75]) luke(m, s, 3.05, hz + 0.04); schild(m, 0, 3.2, hz + 0.1, 0.62); for (const s of [-1, 1]) fackel(m, s * 0.95, 1.4, hz + 0.05);
  m.anchor('gatter', 0, 1.78, hz - 0.26); fahne(m, -1.2, T, 1.05, 2.1, 1.1, 0.6); klappe(m, 0.8, T, -0.7); m.barrel(-1.1, T, -1.0, 0.12, 0.3); steinhaufen(m, -0.9, T, 0.95, 0.065, 6);
}
// Rundschild in Rot mit weissem Doppelkreuz
function schild(m, x, y, z, s) { m.push(); m.move(x, y, z); m.rotX(PI / 2); m.cyl(0, 0, 0, s * 0.5, s * 0.46, 0.05, 14, { c: lin('#7a2b24'), lay: LAY.PLASTER, topO: { c: lin('#7a2b24'), lay: LAY.PLASTER } }); m.pop(); const W = { c: P.plaster, lay: LAY.PLASTER, noAO: true }; kiste(m, x - 0.035, x + 0.035, y - s * 0.34, y + s * 0.36, z + 0.05, z + 0.062, W, 'n'); for (const [b, h] of [[0.15, 0.18], [0.23, 0]]) kiste(m, x - s * b, x + s * b, y + s * h - 0.03, y + s * h + 0.035, z + 0.05, z + 0.062, W, 'n'); }
function gate2(m) {
  const T = 5.6, r = 1.02, hx = 2.74, zb = -2.24, zf = 1.02, zv = 2.16, ys = 2.7, c = (r + hx) / 2, w = (hx - r) / 2, zm = (zb + zf) / 2, t = (zf - zb) / 2;
  for (const s of [-1, 1]) { fuss(m, s * c, (zb + zv) / 2, w, (zv - zb) / 2, ys, 0.06); blockwerk(m, s * c, (zf + zv) / 2, w + 0.05, (zv - zf) / 2 + 0.06, ys + 0.06, T - 0.3); for (const y of [3.3, 4.35]) luke(m, s * c, y, zv + 0.06); schlitz(m, s * c, 1.4, zv + 0.03, 0.6); fackel(m, s * (r + 0.24), 1.6, zv + 0.06); }
  tunnel(m, r, zb + 0.08, zf - 0.05, ys); blockwerk(m, 0, zm, hx + 0.02, t + 0.03, ys + 0.06, T - 0.3); for (const s of [-0.5, 0.5]) luke(m, s, 4.4, zf + 0.03); schild(m, 0, 3.7, zf + 0.12, 0.95);
  const vm = (zb - 0.18 + 2.4) / 2, Z = (2.4 - zb + 0.18) / 2; m.at(0, 0, vm, 0, m => { boden(m, 2.96, Z, T); brust(m, 2.96, Z, 6, 5, T, [2]); }); m.beam(-r - 0.2, T - 0.32, zv - 0.1, r + 0.2, T - 0.32, zv - 0.1, 0.24, BALKEN); for (const s of [-1, 1]) m.beam(s * r, T - 1.4, zv - 0.1, s * 0.4, T - 0.4, zv - 0.1, 0.15, BALKEN);
  seiten(m, m => { for (const z of [-1.3, 0.1]) { luke(m, z, 3.9, hx + 0.02); schlitz(m, z, 1.4, hx + 0.03, 0.6); } }, [1, 3]); m.at(0, 0, 0, PI, m => { tuer(m, 2.0, -zb + 0.08); for (const x of [-1.9, 0, 1.9]) luke(m, x, 3.9, -zb + 0.03); for (const s of [-1, 1]) fackel(m, s * 1.28, 1.6, -zb + 0.06); });
  banner(m, 0, 4.9, zv + 0.02, 0.8, 1.1, { frei: true }); fahne(m, 2.0, T, 2.0, 2.7, 1.35, 0.74); for (const s of [-1, 1]) m.anchor('gatter', 0, 1.86, s > 0 ? zf - 0.3 : zb + 0.3);
  klappe(m, -1.95, T, -0.4); klappe(m, 1.95, T, -0.4); m.barrel(-0.2, T, zb + 0.35, 0.13, 0.33); m.barrel(0.12, T, zb + 0.31, 0.11, 0.28); steinhaufen(m, 0.98, T, 1.8, 0.07, 9); staender(m, 1.0, T, zb + 0.3, 0);
}

// ---------- Hauptburg ----------
// steiles Zeltdach mit Knauf
function zeltdach(m, x, y, z, w, d, h) { m.hip(x, y, z, w, d, h, { ...SCHINDEL, ov: 0.34 }); m.beam(x, y + h - 0.1, z, x, y + h + 0.55, z, 0.1, BALKEN); m.blob(x, y + h + 0.55, z, 0.1, { c: P.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); }
// gekreuzte Giebelbretter, wie sie das Dach am Ortgang schliessen
function giebel(m, w, h, y) { const k = h / (w / 2); for (const s of [-1, 1]) m.beam(s * (w / 2 + 0.3), y - 0.3 * k, 0.05, -s * 0.24, y + h + 0.24 * k, 0.05, 0.1, { c: P.woodPale, lay: LAY.TIMBER, tw: 0.16 }); }
// Blockhaus mit Laengsachse z und Schindeldach
function haus(m, x, z, w, d, h, dach, o = {}) {
  const y0 = o.y ?? 0.35; m.at(x, 0, z, o.ry || 0, m => { m.box(0, -0.35, 0, w + 0.16, y0 + 0.35, d + 0.16, { ...STEIN, taper: 0.06 }); blockwerk(m, 0, 0, w / 2, d / 2, y0, y0 + h); m.gable(0, y0 + h, 0, w, d, dach, { axis: 'z', ...(o.dach || SCHINDEL), ov: o.ov ?? 0.36, og: 0.32, sag: 0.08, gable: BRETT }); for (const s of [1, -1]) m.at(0, 0, s * (d / 2 + 0.32), s > 0 ? 0 : PI, m => giebel(m, w, dach, y0 + h)); for (const s of [1, -1]) m.at(0, y0 + h, s * (d / 2 + 0.02), s > 0 ? 0 : PI, m => { luke(m, 0, dach * 0.36, 0); for (const q of [-0.26, 0, 0.26]) m.beam(q * w, 0, 0.02, q * w, dach * (1 - abs(q) * 2) - 0.05, 0.02, 0.09, BALKEN); }); if (o.vorn) m.at(0, y0, d / 2, 0, o.vorn); if (o.seite) for (const s of [1, -1]) m.at(s * w / 2, y0, 0, s * PI / 2, m => o.seite(m, s)); });
}
// Wehrhaeuser: Blockhaeuser dicht an dicht auf einer Lehmboeschung, Pultdach nach aussen. Laeuft von a nach b, Aussenseite rechts
function wehr(m, ax, az, bx, bz, n, h, o = {}) {
  const L = Math.hypot(bx - ax, bz - az), t = 0.92, l = L / n; m.at((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(-(bz - az), bx - ax), m => {
    q4(m, -L / 2 - 0.1, -0.35, 0.34, L / 2 + 0.1, -0.35, 0.34, L / 2 + 0.05, o.fuss ?? 0.6, 0.02, -L / 2 - 0.05, o.fuss ?? 0.6, 0.02, o.stein ? STEIN : WALL); m.box(0, -0.35, -t / 2, L, 0.35 + (o.fuss ?? 0.6), t - 0.02, o.stein ? STEIN : WALL);
    if (!o.stein) for (let i = 0, k = round(L * 2); i < k; i++) m.blob(-L / 2 + L * (i + 0.2 + 0.6 * m.rnd()) / k, 0.03 + 0.1 * m.rnd(), 0.24, 0.12 + 0.08 * m.rnd(), { c: dim(P.rock, 0.7 + 0.35 * m.rnd()), lay: LAY.ROCK, nu: 6, nv: 4, sq: 0.62, noise: 0.22 });
    for (let i = 0; i < n; i++) { const x = -L / 2 + l * (i + 0.5), y = o.fuss ?? 0.6, H = h + 0.12 * ((i * 7 + round(ax)) % 3 - 1), putz = !o.stein && (i + round(az)) % 2 === 0; blockwerk(m, x, -t / 2, l / 2 - 0.02, t / 2, y, y + H, { ueber: 0.06, seg: 5, ohne: (putz ? 's' : '') + (i ? 'w' : '') + (i < n - 1 ? 'e' : '') }); if (putz) m.box(x, y, -0.02, l - 0.1, H, 0.12, { ...LEHM, skip: 'b' }); luke(m, x, y + H * 0.52, putz ? 0.05 : 0.02);
      const Y = y + H, a = x - l / 2 + 0.01, b = x + l / 2 - 0.01; q4(m, a, Y - 0.04, 0.32, b, Y - 0.04, 0.32, b, Y + 0.6, -t - 0.16, a, Y + 0.6, -t - 0.16, SCHINDEL); q4(m, b, Y - 0.1, 0.32, a, Y - 0.1, 0.32, a, Y + 0.54, -t - 0.16, b, Y + 0.54, -t - 0.16, { ...BRETT, ao: 0.6 }); m.beam(a, Y - 0.07, 0.31, b, Y - 0.07, 0.31, 0.08, BALKEN); m.beam(a, Y + 0.56, -t - 0.15, b, Y + 0.56, -t - 0.15, 0.09, BALKEN);
      kiste(m, a + 0.06, b - 0.06, Y, Y + 0.5, -t - 0.02, -t + 0.04, BRETT, ''); for (const e of [a + 0.03, b - 0.03]) { q4(m, e, Y, 0, e, Y, -t, e, Y + 0.5, -t, e, Y + 0.05, 0, BRETT); q4(m, e, Y, -t, e, Y, 0, e, Y + 0.05, 0, e, Y + 0.5, -t, BRETT); } }
  });
}
// Tortunnel der Hauptburg mit Satteldach, y1 Traufhoehe
function tortunnel(m, y1, oben) {
  const r = 0.62, hx = 1.12, z0 = 2.7, z1 = 4.34, zm = (z0 + z1) / 2, hz = (z1 - z0) / 2; for (const s of [-1, 1]) fuss(m, s * (r + hx) / 2, zm, (hx - r) / 2, hz, 1.8, 0.06); m.at(0, 0, zm, 0, m => { tunnel(m, r, -hz + 0.08, hz - 0.08, 1.82); for (const s of [-1, 1]) m.at(s * (r - 0.05), 0, hz - 0.12, s * 1.2, m => { m.box(-s * 0.28, 0.06, 0, 0.56, 1.5, 0.07, { c: P.woodPale, lay: LAY.PLANKS, skip: '' }); for (const y of [0.4, 1.15]) m.beam(-s * 0.02, y, 0.05, -s * 0.52, y, 0.05, 0.05, EISEN); });
    blockwerk(m, 0, 0, hx + 0.08, hz + 0.05, 1.88, y1); m.gable(0, y1, 0, hx * 2 + 0.16, hz * 2 + 0.1, oben, { axis: 'z', ...SCHINDEL, ov: 0.3, og: 0.24, sag: 0.03, gable: BRETT }); for (const q of [1, -1]) m.at(0, 0, q * (hz + 0.28), q > 0 ? 0 : PI, m => giebel(m, hx * 2 + 0.16, oben, y1)); for (const s of [-0.7, 0.7]) luke(m, s, (y1 + 1.9) / 2 - 0.12, hz + 0.05); schild(m, 0, (y1 + 1.9) / 2 + 0.05, hz + 0.12, 0.56); for (const s of [-1, 1]) fackel(m, s * 0.9, 1.3, hz + 0.05); });
}
// Blockturm auf Steinfuss mit vorkragendem Obergeschoss
function blockturm(m, x, z, h, yf, y1, y2, dach) {
  m.at(x, 0, z, 0, m => { fuss(m, 0, 0, h, h, yf, 0.16); blockwerk(m, 0, 0, h, h, yf + 0.07, y1, { r: 0.145 }); kragen(m, h, h, y1 + 0.02, 0.3); m.box(0, y1, 0, h * 2 + 0.66, 0.1, h * 2 + 0.66, { ...BOHLE, skip: '' }); blockwerk(m, 0, 0, h + 0.28, h + 0.28, y1 + 0.1, y2, { r: 0.12 }); zeltdach(m, 0, y2, 0, h * 2 + 0.56, h * 2 + 0.56, dach);
    seiten(m, (m, r) => { for (const q of [-0.7, 0.7]) luke(m, q, (y1 + y2) / 2 - 0.05, h + 0.28, 0.42); luke(m, r & 1 ? 0.3 : -0.3, yf + (y1 - yf) * 0.55, h); }); m.flag(0, y2 + dach + 0.4, 0, 1.4, 0.8, { pole: 1.4, herr: 1 }); });
}
const treppchen = (m, x, z, y, ry, b = 0.7) => m.at(x, 0, z, ry, m => { const n = max(2, round(y / 0.24)); for (let i = 0; i < n; i++) m.box(0, y - 0.2 - i * 0.24, 0.12 + i * 0.22, b, 0.07, 0.25, { ...BOHLE, skip: '' }); for (const s of [-1, 1]) m.beam(s * (b / 2 - 0.05), y - 0.1, 0, s * (b / 2 - 0.05), -0.05, n * 0.22 + 0.05, 0.1, BALKEN); });
// Laubengang vor einer Hauswand (Blick +z), y Hoehe des Bodens
function laube(m, L, y, t, h = 1.15) { m.box(0, y - 0.08, t / 2, L, 0.08, t, { ...BOHLE, skip: '' }); const n = max(2, round(L / 1.05)); for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.07 + (L - 0.14) * i / n; m.beam(x, -0.05, t - 0.07, x, y + h, t - 0.07, 0.12, BALKEN); m.box(x, y + h * 0.62, t - 0.07, 0.17, 0.09, 0.17, { ...HELL, skip: '' }); } for (const q of [0.24, 0.5]) stamm(m, -L / 2, L / 2, y + q, t - 0.07, 0.05); m.lean(0, y + h, t / 2, L, t, 0.42, { ...SCHINDEL, ov: 0.14, sides: BRETT }); }

// 0 Blockturm, langes Haus und Wehrhaeuser auf dem Wall
function burg0(m) {
  blockturm(m, -2.35, -2.4, 1.5, 0.75, 4.1, 5.5, 2.5); m.at(-2.35, 0.7, -0.88, 0, m => tuer(m, 0, 0.02)); treppchen(m, -2.35, -0.78, 0.75, 0);
  haus(m, 2.2, -1.75, 3.0, 4.5, 1.35, 2.3, { vorn: m => { tuer(m, 0, 0.12, 0.98, false); for (const s of [-1, 1]) luke(m, s * 0.95, 0.7, 0.02); } }); m.anchor('smoke', 2.2, 4.2, -2.4, { s: 1 });
  wehr(m, -4.0, -0.7, -4.0, 4.0, 3, 1.15); wehr(m, -4.0, 4.0, -1.15, 4.0, 2, 1.15); wehr(m, 1.15, 4.0, 4.0, 4.0, 2, 1.15); wehr(m, 4.0, 4.0, 4.0, 0.9, 2, 1.15); tortunnel(m, 2.6, 1.3); brunnen(m, 0.1, -0.4); m.logs(-0.2, 0, -2.6, 1.0, 3, { r: 0.09 }); m.barrel(0.3, 0, -3.4);
}
// 1 hoeherer Turm auf hohem Steinfuss, zweigeschossiges Haus mit Laubengang
function burg1(m) {
  blockturm(m, -2.35, -2.4, 1.6, 2.4, 6.3, 7.9, 3.0); m.at(-2.35, 2.35, -0.78, 0, m => tuer(m, 0, 0.02)); m.box(-2.35, 2.27, -0.45, 1.3, 0.08, 0.66, { ...BOHLE, skip: '' }); for (const s of [-1, 1]) m.beam(-2.35 + s * 0.58, -0.1, -0.18, -2.35 + s * 0.58, 2.95, -0.18, 0.1, BALKEN); m.beam(-1.77, 2.9, -0.18, -2.93, 2.9, -0.18, 0.07, BALKEN); treppchen(m, -1.72, -0.45, 2.3, PI / 2, 0.6);
  haus(m, 2.55, -1.75, 2.9, 4.7, 2.75, 2.5, { y: 0.6, vorn: m => { tuer(m, 0, 0.12, 0.98); for (const s of [-0.75, 0.75]) luke(m, s, 1.85, 0.02, 0.4); }, seite: (m, s) => { for (const x of [-1.5, 0, 1.5]) luke(m, x, 1.85, 0.02, 0.4); if (s < 0) m.at(0, -0.6, 0.02, 0, m => laube(m, 4.4, 2.1, 0.62)); } }); m.anchor('smoke', 2.5, 6.0, -2.4, { s: 1 });
  wehr(m, -4.0, -0.6, -4.0, 4.0, 3, 1.65, { fuss: 0.9 }); wehr(m, -4.0, 4.0, -1.15, 4.0, 2, 1.65, { fuss: 0.9 }); wehr(m, 1.15, 4.0, 4.0, 4.0, 2, 1.65, { fuss: 0.9 }); wehr(m, 4.0, 4.0, 4.0, 0.9, 2, 1.65, { fuss: 0.9 }); tortunnel(m, 3.3, 1.5); brunnen(m, 0.0, 0.9); hofboden(m, -0.6, 0.9, -3.8, 0.4); m.logs(-0.1, 0, -3.8, 1.0, 3, { r: 0.09 }); m.barrel(0.4, 0, -3.0);
}
// 2 steinerner Wohnturm mit Backstein ueber Feldstein, Saalhaus mit Laubengang, Eckturm und Wehrgeschoss auf Steinmauer
function burg2(m) {
  const x = -2.3, z = -2.35, h = 1.72, y1 = 5.2, y2 = 10.4; m.at(x, 0, z, 0, m => {
    m.box(0, -0.35, 0, h * 2 + 0.5, 1.6, h * 2 + 0.5, { ...STEIN, taper: 0.24 }); for (let y = 1.25; y < y1 - 0.1; y += 1.32) m.box(0, y, 0, h * 2, 1.32, h * 2, { ...STEIN, skip: 'bt' }); for (let y = y1; y < y2 - 0.1; y += 1.3) m.box(0, y, 0, h * 2 - 0.04, 1.3, h * 2 - 0.04, { ...WAND, skip: 'bt' }); for (const y of [y1 - 0.08, 7.7]) m.box(0, y, 0, h * 2 + 0.1, 0.16, h * 2 + 0.1, { c: P.brickDark, lay: LAY.BRICK, skip: '' });
    kragen(m, h, h, y2 + 0.02, 0.3); m.box(0, y2, 0, h * 2 + 0.66, 0.1, h * 2 + 0.66, { ...BOHLE, skip: '' }); blockwerk(m, 0, 0, h + 0.28, h + 0.28, y2 + 0.1, y2 + 1.35, { r: 0.12 }); zeltdach(m, 0, y2 + 1.35, 0, h * 2 + 0.56, h * 2 + 0.56, 3.3);
    seiten(m, (m, r) => { for (const q of [-0.75, 0.75]) { luke(m, q, y2 + 0.6, h + 0.28, 0.42); fenster(m, q, 8.3, h - 0.02, 0.42, 1.15); fenster(m, q, 5.85, h - 0.02, 0.42, 1.15); } schlitz(m, 0, 3.4, h, 0.6); if (r) schlitz(m, 0, 1.7, h, 0.6); }); m.flag(0, y2 + 5.05, 0, 1.5, 0.85, { pole: 1.5, herr: 1 }); });
  m.at(x, 2.35, z + h, 0, m => tuer(m, 0, 0.02)); m.box(x, 2.27, z + h + 0.34, 1.3, 0.08, 0.66, { ...BOHLE, skip: '' }); for (const s of [-1, 1]) m.beam(x + s * 0.58, -0.1, z + h + 0.6, x + s * 0.58, 2.95, z + h + 0.6, 0.1, BALKEN); m.beam(x - 0.58, 2.9, z + h + 0.6, x + 0.58, 2.9, z + h + 0.6, 0.07, BALKEN); treppchen(m, x + 0.63, z + h + 0.34, 2.3, PI / 2, 0.6);
  haus(m, 2.55, -1.75, 2.9, 4.7, 2.0, 2.7, { y: 2.3, vorn: m => { for (const s of [-0.75, 0, 0.75]) luke(m, s, 0.95, 0.02, 0.42); m.at(0, -2.3, 0.08, 0, m => tuer(m, 0, 0.02, 1.1)); }, seite: (m, s) => { for (const q of [-1.5, 0, 1.5]) luke(m, q, 0.95, 0.02, 0.42); if (s < 0) m.at(0, -2.3, 0.08, 0, m => laube(m, 4.4, 2.35, 0.62)); else for (const q of [-1.4, 0, 1.4]) schlitz(m, q, 1.0, 0.03, 0.55); } }); m.anchor('smoke', 2.5, 7.1, -2.4, { s: 1 });
  const W = { fuss: 1.9, stein: true }; wehr(m, -4.0, -0.5, -4.0, 3.1, 2, 1.1, W); wehr(m, -3.1, 4.0, -1.15, 4.0, 1, 1.1, W); wehr(m, 1.15, 4.0, 4.0, 4.0, 2, 1.1, W); wehr(m, 4.0, 4.0, 4.0, 0.9, 2, 1.1, W); tortunnel(m, 3.7, 1.6);
  m.at(-3.62, 0, 3.62, 0, m => { const r = 0.82; m.cyl(0, -0.35, 0, r + 0.12, r, 1.2, 16, { ...STEIN, skip: 't' }); m.cyl(0, 0.85, 0, r, r, 1.6, 16, { ...STEIN, skip: 't' }); m.cyl(0, 2.45, 0, r, r, 1.8, 16, { ...WAND, skip: 't' }); for (const y of [2.4, 4.12]) m.cyl(0, y, 0, r + 0.05, r + 0.05, 0.14, 16, { c: P.brickDark, lay: LAY.BRICK, bottom: true }); m.cone(0, 4.26, 0, r + 0.26, 1.9, 16, { ...SCHINDEL, bottom: true }); for (const a of [0.2, -0.8, -1.8]) m.at(0, 0, 0, a, m => { schlitz(m, 0, 3.0, r - 0.01, 0.55); schlitz(m, 0, 1.3, r - 0.01, 0.55); }); m.blob(0, 6.16, 0, 0.07, { c: P.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); });
  brunnen(m, 0.0, 0.9); hofboden(m, -0.55, 0.9, -4.0, 0.4); m.barrel(0.3, 0, -3.4); m.crate(-0.1, 0.03, -3.6, 0.36);
}
const burg = (m, l = 0) => { [burg0, burg1, burg2][min(2, max(0, l))](m); lagerfeuer(m); };

export { haus, luke, stamm, BRETT, SCHINDEL, STEIN, HELL };
export const MODELS = alsBau({
  'litauen:keep': { make: (m, v, l) => burg(m, l) }, 'litauen:turret': { variants: 2, make: turret }, 'litauen:towerSq': { make: towerSq, parts: towerFlag() }, 'litauen:towerRd': { make: towerRd, parts: towerFlag() }, 'litauen:stairs': { variants: 2, make: (m, v) => treppe(m, v) },
  'litauen:gate1': { make: m => gate1(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] }, 'litauen:gate2': { make: m => gate2(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
});
