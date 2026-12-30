// Hauptburgen der Burgherren, Teil 2: Richenza, Meinloh und Ortlieb. Jeder ist schon am schwarzen Umriss zu erkennen, in allen drei Ausbaustufen.
//   richenza  links hohes Giebelhaus mit Staffelgiebeln, hinten in der Mitte ein schlanker Glockenturm, rechts der Salzkasten mit Aufzug, davor ein Laubengang
//   meinloh   langer, schmaler, frisch geweisster Palas an der Rueckseite, an seinem linken Ende ein duenner hoher Turm mit viel zu grossem Banner. Vorn Pracht, hinten Pfahl
//   ortlieb   ein Speicher ueber die ganze Breite mit riesigem Walmdach und zwei Aufzugshaeusern, vorn links ein niedriger dicker Schatzturm, Schlagbaum und Zollbude am Tor
// Regeln fuer Grundflaeche, Hof und Eingang: kern.js. Pruefen und ansehen: node tools/kernriss.mjs richenza meinloh ortlieb --ton --bild=/pfad/blatt.png
// Vorbilder um 1250: Overstolzenhaus in Koeln (Staffelgiebel), Baumburger Turm in Regensburg, Palas der Wartburg, Kornkaesten und Wohntuerme am Rhein.
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';
import { q4, kiste, seiten, vieleck, bogenpunkte, bogensteine, fahne, fackel, banner, lagerfeuer, dim, mix, eckquader, gurt, strebe, zinne, bogenfenster, biforium, spalt, bogentuer, saeule, pflaster, leiter, bohlen, bank, busch, verwittern } from './burg.js';
import { windenbalken, luke } from './danzig-burg.js';

const PI = Math.PI, { min, max, abs, round, hypot, atan2 } = Math;

// ---------- Stoffe ----------
const QUADER = { c: P.stone, lay: LAY.ASHLAR }, BRUCH = { c: P.rubble, lay: LAY.RUBBLE }, FUSS = { c: P.base, lay: LAY.RUBBLE }, KAPPE = { c: P.stoneCap, lay: LAY.PLAIN }, WEISS = { c: lin('#d8d2c3'), lay: LAY.PLASTER }, HAUSTEIN = { c: mix(P.stone, P.white, 0.3), lay: LAY.ASHLAR };
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, HELL = { c: P.oakLight, lay: LAY.TIMBER }, GRAU = { c: P.woodGrey, lay: LAY.PLANKS }, BRAUN = { c: mix(P.woodGrey, P.oakLight, 0.6), lay: LAY.PLANKS }, TORHOLZ = { c: lin('#6a5640'), lay: LAY.PLANKS }, EISEN = { c: P.iron, lay: LAY.METAL }, DUNKEL = { c: P.dark, noAO: true };
const SCHIEFER = { c: P.slate, lay: LAY.SLATE }, SCHINDEL = { c: P.shingle, lay: LAY.SHINGLE }, ZIEGEL = { c: P.tileOld, lay: LAY.TILE }, ROH = { c: mix(P.rubble, P.plaster, 0.4), lay: LAY.RUBBLE }, ALTDACH = { c: mix(P.shingle, P.oak, 0.45), lay: LAY.SHINGLE }, SALZ = { c: P.white, lay: LAY.PLASTER, noAO: true }, SEIL = { c: P.linen, lay: LAY.PLAIN };

// ---------- Bauteile ----------
// Baukoerper mit geboeschtem Fuss, w x d Aussenmass, Mauer in Baendern bis y1
function korpus(m, w, d, y1, W = QUADER, o = {}) {
  const hs = o.hs ?? 0.6, a = o.a ?? 0.1, y0 = hs - 0.02, n = max(1, round((y1 - y0) / 1.5)); m.box(0, -0.35, 0, w + 2 * a, hs + 0.35, d + 2 * a, { ...FUSS, ...o.fuss, taper: a - 0.012 });
  for (let i = 0; i < n; i++) m.box(0, y0 + (y1 - y0) * i / n, 0, w, (y1 - y0) / n, d, { ...W, skip: 'bt' });
}
// Bogenreihe nach +z zwischen x0 und x1: n Boegen, Kaempfer yk, Oberkante y1, Mauer t dick nach hinten. innen: auch die Rueckseite. fuss: Unterkante der Pfeiler, sonst keine. saeule: Halbmesser, Saeulen statt Pfeiler
function bogenreihe(m, x0, x1, n, yk, y1, z, t, W, o = {}) {
  const b = (x1 - x0) / n, p = o.p ?? 0.2, r = (b - p) / 2, k = o.k ?? 1, S = o.seg ?? 6, zi = z - t, feld = L => { vieleck(m, L, z, W); if (o.innen) m.at(0, 0, zi, PI, m => vieleck(m, L.map(([a, c]) => [-a, c]).reverse(), 0, W)); };
  for (let i = 0; i < n; i++) {
    const x = x0 + b * (i + 0.5), B = bogenpunkte(x, yk, r, S, k); feld([[x + r, yk], [x + b / 2, yk], [x + b / 2, y1], [x + r, y1]]); feld([[x - b / 2, yk], [x - r, yk], [x - r, y1], [x - b / 2, y1]]);
    for (let j = 0; j < S; j++) { const a = B[j], c = B[j + 1]; feld([c, a, [a[0], y1], [c[0], y1]]); q4(m, a[0], a[1], zi, a[0], a[1], z, c[0], c[1], z, c[0], c[1], zi, { ...W, ao: 0.72 }); }
  }
  if (o.fuss !== undefined) for (let i = 0; i <= n; i++) { const x = x0 + b * i; if (o.saeule) saeule(m, x, o.fuss, z - t / 2, o.saeule, yk - o.fuss, P.stoneCap); else { kiste(m, x - p / 2, x + p / 2, o.fuss, yk, zi, z, W, 'bt'); kiste(m, x - p / 2 - 0.03, x + p / 2 + 0.03, yk - 0.09, yk, zi - 0.03, z + 0.03, KAPPE, ''); } }
}
// Mauerzug von a nach b mit Abdeckplatten, Zinnen (zinnen: 1) oder kleinem Dach (dach)
function mauerzug(m, ax, az, bx, bz, h, o = {}) {
  const L = hypot(bx - ax, bz - az), t = o.t ?? 0.3, W = o.W || BRUCH; m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(az - bz, bx - ax), m => {
    m.box(0, -0.35, 0, L, 0.8, t + 0.16, { ...FUSS, taper: 0.07 }); kiste(m, -L / 2, L / 2, 0.42, h, -t / 2, t / 2, W, 'bt'); if (o.dach) { m.gable(0, h, 0, L, t, 0.2, { ...o.dach, ov: 0.1, og: 0.02, th: 0.05, gable: W }); return; }
    kiste(m, -L / 2, L / 2, h, h + 0.06, -t / 2 - 0.035, t / 2 + 0.035, KAPPE); if (o.zinnen) { const n = max(1, round(L / 0.72)); for (let i = 0; i < n; i++) { const x = -L / 2 + L * (i + 0.5) / n; kiste(m, x - 0.21, x + 0.21, h + 0.06, h + 0.42, -t / 2 + 0.02, t / 2 - 0.02, W, 'bt'); kiste(m, x - 0.24, x + 0.24, h + 0.42, h + 0.47, -t / 2 - 0.015, t / 2 + 0.015, KAPPE); } }
  });
}
// Staffelgiebel aus Quadern, Ursprung unten mittig auf Traufhoehe, +z aussen
const staffel = (m, w, h, stufen, W = QUADER, t = 0.3) => m.staffelgiebel(w, h, { stufen, lay: W.lay, c: W.c, t, ueber: 0.2, blenden: 0, kappe: { lay: LAY.PLAIN, c: P.stoneCap } });
function schlot(m, x, y, z, h, o = {}) { const t = o.t ?? 0.36, W = o.W || BRUCH; m.box(x, y, z, t, h, t, W); m.box(x, y + h, z, t + 0.1, 0.08, t + 0.1, { ...KAPPE, skip: '' }); m.box(x, y + h + 0.08, z, t * 0.62, 0.05, t * 0.62, { c: P.soot }); if (o.rauch !== 0) m.anchor('smoke', x, y + h + 0.24, z, { s: 0.85 }); }
// Glocke mit Joch
function glocke(m, y, s = 1) { m.beam(-0.42 * s, y + 0.44 * s, 0, 0.42 * s, y + 0.44 * s, 0, 0.09, HOLZ); m.cyl(0, y, 0, 0.23 * s, 0.13 * s, 0.24 * s, 9, { c: P.gold, lay: LAY.METAL, skip: 't', bottom: true }); m.cyl(0, y + 0.24 * s, 0, 0.13 * s, 0.05 * s, 0.14 * s, 9, { c: P.gold, lay: LAY.METAL }); }
const fass = (m, L) => { for (const [x, z, s = 1, y = 0.02] of L) m.barrel(x, y, z, 0.15 * s, 0.37 * s); };
// Gelaender aus Holz auf y zwischen a und b
function gelaender(m, ax, az, bx, bz, y, h = 0.5, n = 0) { const L = hypot(bx - ax, bz - az), k = n || max(1, round(L / 0.62)); for (let i = 0; i <= k; i++) { const t = i / k; m.beam(ax + (bx - ax) * t, y, az + (bz - az) * t, ax + (bx - ax) * t, y + h, az + (bz - az) * t, 0.07, HOLZ); } for (const q of [0.55, 1]) m.beam(ax, y + h * q, az, bx, y + h * q, bz, 0.06, HOLZ); }

// ---------- Hof ----------
const ZV = 4.13; // Achse der vorderen Hofmauer
// Bretterzaun: Pfosten, zwei Riegel, ungleiche Bohlen
function bretterzaun(m, ax, az, bx, bz, h) { const L = hypot(bx - ax, bz - az), n = max(2, round(L / 0.27)); m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(az - bz, bx - ax), m => { for (let i = 0; i < n; i++) { const g = m.rnd(); m.box(-L / 2 + L * (i + 0.5) / n, -0.05, 0, L / n - 0.025, h * (0.86 + 0.2 * m.rnd()), 0.05, { ...(g > 0.5 ? GRAU : BRAUN), c: dim(g > 0.5 ? GRAU.c : BRAUN.c, 0.8 + 0.35 * m.rnd()) }); } for (let i = 0; i <= 3; i++) m.beam(-L / 2 + L * i / 3, -0.1, -0.07, -L / 2 + L * i / 3, h + 0.05, -0.07, 0.12, HOLZ); for (const y of [0.3, 0.8]) m.beam(-L / 2, h * y, -0.05, L / 2, h * y, -0.05, 0.08, HOLZ); }); }
// Torbogen in der Hofmauer, T = Oberkante, dach: Satteldaechlein statt Zinnen
function torbogen(m, T, W, dach) {
  const yk = 1.56, t = 0.44, zf = ZV + t / 2; for (const s of [-1, 1]) { m.box(s * 1.04, -0.3, ZV, 0.52, 0.8, t + 0.12, { ...FUSS, taper: 0.05 }); m.box(s * 1.04, 0.48, ZV, 0.48, yk - 0.48, t, { ...W, skip: 'bt' }); m.at(s * 1.28, 0, ZV, s * PI / 2, m => kiste(m, -t / 2, t / 2, yk, T, -0.02, 0, W, 'nbtew')); fackel(m, s * 1.04, 1.2, zf); }
  bogenreihe(m, -1.28, 1.28, 1, yk, T, zf, t, W, { p: 0.96, innen: true, seg: 8 }); m.at(0, 0, zf, 0, m => bogensteine(m, 0.8, yk, 0, 9, 0.15, { e: 0.04 })); kiste(m, -1.35, 1.35, T, T + 0.09, ZV - t / 2 - 0.05, zf + 0.05, KAPPE, ''); if (dach) m.gable(0, T + 0.09, ZV, 2.62, t + 0.1, 0.46, { ...dach, ov: 0.1, og: 0.05, gable: W });
}
const eckpfeiler = (m, x, z, h, W = BRUCH) => { m.box(x, -0.35, z, 0.5, 0.82, 0.5, { ...FUSS, taper: 0.04 }); m.box(x, 0.46, z, 0.42, h - 0.34, 0.42, { ...W, skip: 'bt' }); m.box(x, h + 0.12, z, 0.5, 0.09, 0.5, { ...KAPPE, skip: '' }); };
function torpfosten(m, h, W) { for (const s of [-1, 1]) { m.box(s * 1.0, -0.3, ZV, 0.44, h + 0.3, 0.44, W); m.box(s * 1.0, h, ZV, 0.54, 0.1, 0.54, { ...KAPPE, skip: '' }); fackel(m, s * 1.0, 1.15, ZV + 0.22); } }

// ---------- Richenza Siederin ----------
// Alles ist Haustein und Schiefer, sauber und teuer. Zwischen Haus und Kasten bleibt ein Innenhof, durch den die Saecke laufen
function richenza(m, l) {
  const y1 = [3.5, 4.9, 6.7][l], h = [2.6, 2.8, 3.1][l], B = 3.7, z0 = -4.2, z1 = [0.0, 0.15, 0.25][l], D = z1 - z0, stufen = [5, 7, 7][l], ye = [1.8, 2.05, 2.2][l]; pflaster(m, -4.05, 4.05, -2.6, 4.0, 0.028, dim(P.stoneCap, 0.95));
  m.at(-2.3, 0, (z0 + z1) / 2, 0, m => {
    const hx = B / 2, hz = D / 2, W = l ? HAUSTEIN : BRUCH; korpus(m, B, D, l ? y1 : ye, W, { hs: 0.7, a: 0.12 });
    if (l) { eckquader(m, hx, hz, 0.72, y1, { sparsam: true }); for (const y of l > 1 ? [ye, 4.3] : [ye]) gurt(m, hx, hz, y, 0.11, 0.06); gurt(m, hx, hz, y1 - 0.12, 0.12, 0.07); }
    else { m.timberFrame(0, ye - 0.02, -0.12, B + 0.1, y1 - ye + 0.02, D - 0.24, { c: P.plaster, tc: P.oak, bay: 0.9 }); kiste(m, -hx - 0.04, hx + 0.04, ye - 0.04, y1, hz - 0.32, hz, HAUSTEIN, 'b'); }
    m.gable(0, y1, l ? 0 : -0.14, B + (l ? 0 : 0.1), l ? D - 0.62 : D - 0.3, h, { axis: 'z', ...(l ? SCHIEFER : SCHINDEL), ov: 0.2, og: l ? 0.02 : 0.12, sag: 0.05, gable: BRAUN });
    for (const q of l ? [0, PI] : [0]) m.at(0, 0, 0, q, m => { m.at(0, y1, hz + 0.02, 0, m => staffel(m, B + 0.1, h, stufen, HAUSTEIN, 0.32));
      if (l > 1) { for (const x of [-1.1, 0, 1.1]) { biforium(m, x, 2.72, hz, 0.7, 1.12); biforium(m, x, 4.86, hz, 0.62, 0.98); } for (const x of [-0.62, 0.62]) bogenfenster(m, x, 7.0, hz + 0.02, 0.34, 0.8); bogenfenster(m, 0, 8.25, hz + 0.02, 0.3, 0.66); }
      else if (l) { for (const x of [-1.1, 0, 1.1]) biforium(m, x, 2.8, hz, 0.7, 1.12); for (const x of [-0.6, 0.6]) bogenfenster(m, x, 5.15, hz + 0.02, 0.32, 0.74); bogenfenster(m, 0, 6.3, hz + 0.02, 0.28, 0.56); }
      else { for (const x of [-0.95, 0.95]) biforium(m, x, 2.3, hz, 0.62, 0.86); bogenfenster(m, 0, 3.95, hz + 0.02, 0.34, 0.76); } });
    for (const s of [-1, 1]) m.at(s * hx, 0, 0, s * PI / 2, m => { for (const x of s < 0 ? [-1.55, -0.5, 0.55, 1.6] : [-1.3, -0.3, 0.7]) { if (l) bogenfenster(m, x, 2.72, 0, 0.36, 0.98); else m.window(x, 2.35, 0.06, 0.32, 0.46, { shut: true }); if (l > 1) bogenfenster(m, x, 4.9, 0, 0.34, 0.86); spalt(m, x, 1.05, 0, 0.46); } });
    bogentuer(m, 0.6, 0.02, hz, 0.66, 1.24); for (const x of [-1.25, -0.4]) spalt(m, x, 0.7, hz, 0.5);
  });
  schlot(m, -3.45, y1 + 0.6, -2.9, h + 0.45, { W: l ? HAUSTEIN : BRUCH }); if (l) schlot(m, -1.05, y1 + 0.5, -1.5, h + 0.1, { W: HAUSTEIN, rauch: 0 });
  // Laubengang vor Haus und Innenhof: erst ein Holzdach auf Staendern, dann steinerne Boegen, zuletzt mit Austritt darueber
  const zl = z1 + [0.72, 0.8, 0.85][l], xr = 1.5, zm = (z1 + zl) / 2, G = { ...QUADER, c: mix(P.stone, P.stoneWarm, 0.55) };
  if (l) { bogenreihe(m, -4.15, xr, 5, 1.32, 2.0, zl, 0.26, G, { p: 0.26, fuss: -0.1, seg: 6 }); m.at(-4.15, 0, 0, -PI / 2, m => bogenreihe(m, z1, zl, 1, 1.5, 2.0, 0, 0.2, G, { p: 0.24, seg: 5 })); kiste(m, -4.2, xr + 0.04, 2.0, 2.12, z1 - 0.05, zl + 0.06, KAPPE, ''); if (l > 1) gelaender(m, -4.12, zl - 0.06, xr - 0.04, zl - 0.06, 2.12, 0.5); else m.lean((xr - 4.15) / 2, 2.1, zm, xr + 4.15, zl - z1, 0.42, { ...SCHIEFER, ov: 0.12, sides: G }); if (l > 1) { kiste(m, -0.43, xr, 2.1, 2.52, z1 - 0.16, z1, G, 'b'); kiste(m, -0.45, xr + 0.03, 2.52, 2.59, z1 - 0.2, z1 + 0.04, KAPPE, ''); } else m.at(-0.45, 0, z1 - 0.05, PI, m => q4(m, -1.95, 2.0, 0, 0, 2.0, 0, 0, 2.5, 0, -1.95, 2.5, 0, G)); }
  else { for (let i = 0; i <= 5; i++) { const x = -4.05 + (xr + 3.95) * i / 5; m.beam(x, -0.05, zl - 0.06, x, 1.52, zl - 0.06, 0.13, HOLZ); for (const s of [-1, 1]) if (x + s * 0.4 > -4.2 && x + s * 0.4 < xr + 0.1) m.beam(x, 1.08, zl - 0.06, x + s * 0.36, 1.46, zl - 0.06, 0.08, HOLZ); } m.beam(-4.15, 1.5, zl - 0.06, xr, 1.5, zl - 0.06, 0.12, HOLZ); for (const x of [0.5, 1.45]) m.beam(x, -0.05, z1, x, 1.95, z1, 0.12, HOLZ); m.lean((xr - 4.15) / 2, 1.54, zm, xr + 4.15, zl - z1, 0.44, { ...SCHINDEL, ov: 0.18 }); }
  // Glockenturm, frei zwischen Haus und Kasten
  m.at(0.54, 0, -3.3, 0, m => {
    if (!l) { // Glockenstuhl aus Balken
      const T = 6.6, p = y => 0.68 - 0.2 * y / T, Y = [0.35, 2.3, 4.2, 6.1]; m.box(0, -0.3, 0, 1.7, 0.55, 1.7, { ...FUSS, taper: 0.08 }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.beam(a * p(0), 0.2, b * p(0), a * p(T), T + 0.9, b * p(T), 0.17, HOLZ); seiten(m, (m, r) => { for (let i = 0; i < 4; i++) { const a = p(Y[i]); m.beam(-a - 0.08, Y[i], a, a + 0.08, Y[i], a, 0.11, HELL); if (i < 3) { const c = p(Y[i + 1]); if ((i + r) & 1) m.beam(-a, Y[i], a, c, Y[i + 1], c, 0.09, HELL); else m.beam(a, Y[i], a, -c, Y[i + 1], c, 0.09, HELL); } } });
      bohlen(m, -0.62, 0.62, T - 0.22, -0.62, 0.62, 0.06, 0.25); glocke(m, T + 0.08, 1.15); m.hip(0, T + 0.86, 0, 1.12, 1.12, 1.35, { ...SCHINDEL, ov: 0.22 }); fahne(m, 0, T + 2.0, 0, 1.15, 0.95, 0.52); leiter(m, 0.2, 0.1, 0.95, 0.2, T - 0.15, 0.5, 0.34); return;
    }
    const b = [0, 0.72, 0.76][l], T = [0, 8.2, 11.6][l], W = { c: mix(P.stone, P.stoneWarm, 0.4), lay: LAY.ASHLAR }, S = l > 1 ? 1.75 : 1.5, yk = T + S - 0.62, dh = l > 1 ? 1.7 : 1.35; korpus(m, b * 2, b * 2, T, W, { hs: 0.8, a: 0.12 }); for (const y of l > 1 ? [3.3, 6.0, 8.8] : [3.3, 5.8]) gurt(m, b, b, y, 0.1, 0.05); eckquader(m, b, b, 0.82, T - 0.05, { sparsam: true });
    seiten(m, m => { spalt(m, 0, T - 1.7, b, 0.6); spalt(m, 0, 4.2, b, 0.55); if (l > 1) spalt(m, 0, 6.9, b, 0.55); }); bogentuer(m, 0, 0.05, b + 0.1, 0.5, 1.05); gurt(m, b, b, T - 0.06, 0.14, 0.1); m.box(0, T, 0, b * 2 - 0.1, 0.09, b * 2 - 0.1, { c: P.stoneDark, lay: LAY.PLAIN });
    seiten(m, m => { bogenreihe(m, -b, b, 2, yk, T + S, b, 0.2, W, { p: 0.2, innen: true, seg: 5 }); m.cyl(0, T + 0.08, b - 0.1, 0.06, 0.055, yk - T - 0.08, 7, { ...KAPPE, skip: 't' }); kiste(m, b - 0.24, b, T + 0.08, yk, b - 0.24, b, W, 'bt'); kiste(m, -b + 0.24, b - 0.24, T + 0.08, T + 0.42, b - 0.16, b, W, 'b'); });
    glocke(m, T + 0.72, l > 1 ? 1.3 : 1.15); gurt(m, b, b, T + S, 0.13, 0.1); m.hip(0, T + S + 0.1, 0, b * 2 + 0.1, b * 2 + 0.1, dh, { ...SCHIEFER, ov: 0.14 }); fahne(m, 0, T + S + dh - 0.05, 0, 1.3, 1.15, 0.62);
  });
  // Salzkasten: Stein unten, Bohlen darueber, der Aufzug unter eigenem Dach im Giebel
  { const w = 2.62, a0 = -3.1, a1 = [0.62, 0.75, 0.85][l], L = a1 - a0, ys = [0.55, 0.9, 1.1][l], yt = [1.75, 2.05, 2.35][l], hd = [1.35, 1.45, 1.5][l]; m.at(2.86, 0, (a0 + a1) / 2, 0, m => {
    korpus(m, w, L, ys, BRUCH, { hs: min(0.5, ys - 0.02), a: 0.1 }); m.box(0, ys - 0.02, 0, w + 0.12, yt - ys + 0.02, L + 0.12, { ...BRAUN, skip: '' }); const n = 5; for (const s of [-1, 1]) { for (let i = 0; i <= n; i++) { const z = -L / 2 + L * i / n; m.beam(s * (w / 2 + 0.08), ys, z, s * (w / 2 + 0.08), yt, z, 0.12, HOLZ); } for (const y of [ys + 0.05, yt - 0.04]) m.beam(s * (w / 2 + 0.08), y, -L / 2, s * (w / 2 + 0.08), y, L / 2, 0.12, HOLZ); }
    m.gable(0, yt, 0, w + 0.12, L + 0.12, hd, { axis: 'z', ...SCHINDEL, ov: 0.26, og: 0.2, sag: 0.08, gable: BRAUN });
    m.at(0, 0, L / 2 + 0.06, 0, m => { luke(m, -0.05, 0.08, 0.05, 1.0, 1.3); if (l) { luke(m, 0, ys + 0.32, 0.03, 0.8, 0.85); luke(m, 0, yt + 0.25, 0.03, 0.62, 0.72); } else luke(m, 0, yt - 0.02, 0.03, 0.62, 0.72);
      const ya = yt + hd * 0.62; for (const s of [-1, 1]) { m.beam(s * 0.42, ya, -0.5, s * 0.42, ya, 1.0, 0.1, HOLZ); m.beam(s * 0.42, ya - 0.62, 0, s * 0.42, ya - 0.04, 0.62, 0.08, HOLZ); } m.gable(0, ya + 0.05, 0.25, 0.86, 1.5, 0.56, { axis: 'z', ...SCHINDEL, ov: 0.14, og: 0.08, th: 0.06, gable: BRAUN }); m.beam(-0.42, ya - 0.02, 0.78, 0.42, ya - 0.02, 0.78, 0.09, HOLZ); { const yl = max(1.8, yt - 0.66); m.beam(0, ya - 0.04, 0.78, 0, yl + 0.36, 0.78, 0.024, SEIL); m.sack(0, yl, 0.78, 0.18, { c: P.white }); }
    }); m.at(0, 0, -L / 2 - 0.06, PI, m => luke(m, 0, l ? ys + 0.3 : yt - 0.02, 0.03, 0.72, 0.8)); if (l) m.at(w / 2, 0, 0, PI / 2, m => { for (const x of [-1.6, 0, 1.6]) spalt(m, x, 0.8, 0, 0.4); });
  }); }
  // Salzkegel und Faesser an der Mauer
  for (const [x, z, r] of [[3.82, 1.36, 0.32], [3.86, 1.95, 0.24]]) m.cone(x, 0.02, z, r, r * 1.25, 9, SALZ); fass(m, [[3.88, 2.36, 0.95], [3.88, 2.72, 0.9], [-0.15, z1 - 0.7], [0.2, z1 - 0.75, 0.92], [0.02, z1 - 0.72, 0.85, 0.4]]); m.sack(0.75, 0.02, z1 - 0.6, 0.17, { c: P.white }); m.sack(1.05, 0.02, z1 - 0.75, 0.17, { c: P.white });
  { const mh = [0.85, 1.1, 1.3][l], W = l ? HAUSTEIN : BRUCH, o = { W, dach: l ? SCHIEFER : 0 }, X = 4.16; for (const s of [-1, 1]) { mauerzug(m, s > 0 ? 1.1 : -X, ZV, s > 0 ? X : -1.1, ZV, mh, o); mauerzug(m, s * X, s > 0 ? ZV : zl, s * X, s > 0 ? 0.95 : ZV, mh, o); eckpfeiler(m, s * X, ZV, mh + (l ? 0.12 : 0), W); } if (l) torbogen(m, 2.6, W, SCHIEFER); else torpfosten(m, 1.75, W); }
  lagerfeuer(m); verwittern(m, 0.6);
}

// ---------- Meinloh von Lautenbruck ----------
// Gekalkt ist nur, was man vom Tor aus sieht: dahinter Bretter, Bruchstein und Stuetzbalken
function meinloh(m, l) {
  const y1 = [2.7, 4.0, 5.4][l], h = [1.75, 1.75, 1.85][l], x0 = -2.9, x1 = 4.25, L = x1 - x0, xm = (x0 + x1) / 2, D = [2.0, 2.1, 2.2][l], zc = -4.25 + D / 2, zv = zc + D / 2, R = l ? BRUCH : GRAU, y2 = [0.9, 2.0, 2.3][l], xa = 0.55; pflaster(m, -0.78, 0.78, 1.0, 4.0, 0.028, dim(P.stoneCap, 1.05)); pflaster(m, x0, x1, zv, zv + 1.35, 0.028, dim(P.stoneCap, 1.05)); pflaster(m, -0.78, 1.5, zv + 1.35, 1.0, 0.028, dim(P.stoneCap, 1.05));
  m.at(xm, 0, zc, 0, m => {
    const hx = L / 2, hz = D / 2, n = max(1, round(y1 / 1.6)); korpus(m, L, D, y1, l ? BRUCH : BRAUN, { hs: 0.55, a: 0.1 }); for (let i = 0; i < n; i++) { const a = 0.5 + (y1 - 0.5) * i / n, b = 0.5 + (y1 - 0.5) * (i + 1) / n; q4(m, -hx - 0.02, a, hz + 0.03, hx + 0.02, a, hz + 0.03, hx + 0.02, b, hz + 0.03, -hx - 0.02, b, hz + 0.03, { ...WEISS, u0: 0 }); }
    m.at(hx, 0, 0, PI / 2, m => { kiste(m, -hz, hz, 0.5, y1, -0.02, 0.03, WEISS, 'n'); m.tri3(...[[-hz - 0.02, y1], [hz + 0.02, y1], [0, y1 + h]].map(([a, b]) => new Vector3(a, b, 0.05)), WEISS); if (l) biforium(m, 0, y1 - 1.35, 0.03, 0.7, 0.98); else m.window(0, 1.35, 0.03, 0.34, 0.5); bogenfenster(m, 0, y1 + 0.35, 0.05, 0.28, 0.6); });
    m.gable(0, y1, 0, L, D, h, { ...(l ? ZIEGEL : SCHINDEL), ov: 0.2, og: 0.14, sag: 0.08, gable: R });
  });
  schlot(m, 3.35, y1 + 0.5, -3.75, h + 0.75, { W: BRUCH });
  // Schauseite zum Hof
  m.at(0, 0, zv + 0.03, 0, m => {
    if (!l) { for (const x of [-2.4, -1.7, -1.0, 2.2, 2.9, 3.6]) bogenfenster(m, x, 1.15, 0, 0.42, 1.0); return; }
    // Bogengang wie an einem grossen Saal: dunkle Tiefe, davor Saeulen und Boegen
    const n = l > 1 ? 11 : 9, a = x0 + 0.15, b = x1 - 0.15, y = y2 + 0.42, yk = y1 - 0.95; for (const v of [y2 - 0.12, y1 - 0.12]) kiste(m, x0 - 0.02, x1 + 0.02, v, v + 0.12, 0, 0.08, KAPPE, 'n'); for (let i = 0; i < n; i++) kiste(m, a + (b - a) * i / n, a + (b - a) * (i + 1) / n, y, y1 - 0.42, 0, 0.012, { ...DUNKEL, lay: LAY.GLOW, ao: 0.8 * m.rnd() }, 'nbtew'); /* nachts wird im Saal vorgetragen: die meisten Boegen leuchten */ bogenreihe(m, a, b, n, yk, y1 - 0.35, 0.16, 0.16, WEISS, { p: 0.16, fuss: y, saeule: 0.055, seg: 5 }); for (const v of [y - 0.1, y1 - 0.36]) kiste(m, a - 0.1, b + 0.1, v, v + 0.1, 0, 0.21, KAPPE, 'n'); for (const x of [-2.4, -1.5, -0.6, 3.75]) bogenfenster(m, x, 0.85, 0, 0.3, 0.72);
  });
  m.at(0, 0, zc - D / 2, PI, m => { for (const x of [-3.7, -1.9, 0.1, 2.2]) m.beam(x, -0.1, 0.22, x + 0.05, y1 * 0.72, 0.02, 0.15, HELL); for (const x of [-2.8, -0.8, 1.2]) if (l) spalt(m, x, y1 - 1.5, 0, 0.6); else m.window(x, 1.3, 0.02, 0.3, 0.4, { shut: true }); });
  // Altan mit Freitreppe: hier traegt er vor
  { const y = y2 - (l ? 0 : 0.1), t = 1.05, za = zv + 0.03, n = max(3, round(y / 0.23)), b = 0.24, xs = xa + 0.8; if (l) { for (const s of [-1, 1]) saeule(m, xa + s * 0.62, 0, za + t - 0.14, 0.09, y - 0.12, P.stoneCap); kiste(m, xa - 0.8, xs, y - 0.14, y, za, za + t, KAPPE, ''); } else { bohlen(m, xa - 0.8, xs, y, za, za + t, 0.08, 0.27); for (const s of [-1, 1]) m.beam(xa + s * 0.7, -0.05, za + t - 0.1, xa + s * 0.7, y - 0.06, za + t - 0.1, 0.13, HOLZ); }
    for (const s of [-1, 1]) m.beam(xa + s * 0.72, y, za + t - 0.08, xa + s * 0.72, y + 1.5, za + t - 0.08, 0.1, HOLZ); m.gable(xa, y + 1.5, za + t / 2 - 0.05, 1.62, t + 0.1, 0.66, { axis: 'z', ...(l ? ZIEGEL : SCHINDEL), ov: 0.12, og: 0.08, th: 0.06, gable: WEISS }); gelaender(m, xa - 0.72, za + t - 0.08, xa + 0.72, za + t - 0.08, y, 0.5, 4); gelaender(m, xa - 0.76, za + 0.1, xa - 0.76, za + t - 0.1, y, 0.5, 1); bogentuer(m, xa, y, za, 0.6, 1.2);
    for (let i = 0; i < n; i++) { const Y = y - y * (i + 1) / (n + 1); kiste(m, xs + b * i, xs + 0.01 + b * (i + 1), l ? 0 : Y - 0.08, Y, za + 0.1, za + 0.86, l ? { ...QUADER, topO: KAPPE } : GRAU, l ? 'bn' : ''); } if (!l) for (const z of [0.16, 0.8]) m.beam(xs, y - 0.1, za + z, xs + b * n, -0.05, za + z, 0.09, HOLZ); m.beam(xs, y + 0.5, za + 0.88, xs + 0.1 + b * n, 0.5, za + 0.88, 0.06, HOLZ); m.beam(xs + 0.1 + b * n, 0, za + 0.88, xs + 0.1 + b * n, 0.54, za + 0.88, 0.07, HOLZ); }
  // Die Nadel am linken Ende
  const T = [8.8, 11.4, 14.4][l], b = [0.56, 0.6, 0.64][l]; m.at(-3.55, 0, zv - b - 0.05, 0, m => {
    if (!l) { const g = (T - 0.4) / 4; m.box(0, -0.3, 0, 1.4, 0.6, 1.4, { ...FUSS, taper: 0.08 }); for (let i = 0; i < 4; i++) m.timberFrame(0, 0.28 + g * i, 0, b * 2, g, b * 2, { c: WEISS.c, tc: P.oak, bay: 1.3, t: 0.13, mid: false, sd: 2 * i }); seiten(m, m => { q4(m, -0.1, T - 1.15, b + 0.02, 0.1, T - 1.15, b + 0.02, 0.1, T - 0.7, b + 0.02, -0.1, T - 0.7, b + 0.02, DUNKEL); for (const s of [-0.4, 0.4]) m.beam(s, T - 0.62, b, s, T - 0.08, b + 0.3, 0.08, HOLZ); });
      m.box(0, T - 0.1, 0, 1.84, 0.1, 1.84, { ...GRAU, skip: '' }); seiten(m, m => { for (let i = 0; i < 7; i++) m.box(-0.78 + i * 0.26, T, 0.89, 0.245, i & 1 ? 0.45 : 0.78, 0.05, { ...BRAUN, c: dim(BRAUN.c, 0.85 + 0.3 * m.rnd()) }); m.beam(-0.92, T + 0.3, 0.84, 0.92, T + 0.3, 0.84, 0.07, HOLZ); }); }
    else { const H = b + 0.05; korpus(m, b * 2, b * 2, T, WEISS, { hs: 0.7, a: 0.13 }); eckquader(m, b, b, 0.72, T - 0.2, { sparsam: true }); for (const y of l > 1 ? [3.4, 6.6, 9.6, 12.0] : [3.4, 6.4, 9.2]) gurt(m, b, b, y, 0.09, 0.045); gurt(m, b, b, T - 0.16, 0.14, 0.09); m.box(0, T - 0.03, 0, b * 2 - 0.05, 0.04, b * 2 - 0.05, KAPPE); seiten(m, m => { kiste(m, -H, H, T - 0.02, T + 0.26, H - 0.17, H, WEISS, 'bew'); for (const x of [-H + 0.14, 0, H - 0.14]) zinne(m, x, H, 0.27, T + 0.26, 0.42, { t: 0.16, c: WEISS.c }); });
      seiten(m, (m, r) => { for (const y of l > 1 ? [4.6, 7.6] : [4.4, 7.4]) if (r) spalt(m, 0, y, b, 0.6); biforium(m, 0, T - 1.85, b, 0.62, 0.98); }); }
    for (const s of [-1, 1]) m.beam(s * 0.34, -0.05, -1.3, s * 0.24, 2.9, -b, 0.13, HELL); bogentuer(m, 0, 0.06, b + 0.14, 0.5, 1.02); for (const s of [-1, 1]) fackel(m, s * 0.42, 1.25, b + 0.02);
    fahne(m, 0, T, 0, [2.6, 2.9, 3.3][l], [2.3, 2.5, 2.8][l], [1.35, 1.45, 1.6][l]); banner(m, 0, [6.4, 8.9, 11.6][l], b + 0.03, [0.72, 0.82, 0.88][l], [3.2, 4.6, 6.2][l], { ab: 0.12 });
  });
  // Vorn eine gekalkte Schauwand mit Zinnen, an den Seiten reicht Flechtwerk. Rechts die Rosenlaube
  const hw = [1.3, 1.5, 1.7][l]; for (const s of [-1, 1]) { mauerzug(m, s > 0 ? 1.1 : -4.32, ZV, s > 0 ? 4.32 : -1.1, ZV, hw, { W: WEISS, t: 0.24, zinnen: 1 }); eckpfeiler(m, s * 4.16, ZV, hw + 0.3, WEISS); for (const q of [2.0, 3.5]) m.beam(s * q, 0, 3.88, s * q, hw * 0.8, ZV - 0.08, 0.1, HELL); m.fence(s * 4.2, 4.0, s * 4.2, zv + 0.15, { h: 0.72, wicker: true }); }
  if (l) torbogen(m, 2.75, WEISS); else { torpfosten(m, 2.45, WEISS); m.beam(-1.2, 2.3, ZV, 1.2, 2.3, ZV, 0.18, HOLZ); }
  { const X = 3.85, za = -0.55, ze = 1.05; for (const z of [za, (za + ze) / 2, ze]) { for (const s of [-1, 1]) m.beam(X + s * 0.3, -0.05, z, X + s * 0.3, 1.45, z, 0.07, HELL); m.beam(X - 0.42, 1.48, z, X + 0.42, 1.48, z, 0.07, HELL); } for (const s of [-0.3, 0, 0.3]) m.beam(X + s, 1.53, za - 0.15, X + s, 1.53, ze + 0.15, 0.05, HELL); for (let i = 0; i < 7; i++) busch(m, X + 0.5 * (m.rnd() - 0.5), 1.6, za + (ze - za) * i / 6, 0.2 + 0.08 * m.rnd(), i & 1 ? P.leaf : P.leafDark); for (const z of [za, ze]) busch(m, X + 0.3, 0.35, z, 0.26, P.leafDark); bank(m, X, (za + ze) / 2, 1.1, PI / 2, 0.02); }
  for (const z of [0.35, 0.85]) bank(m, xa + 0.05, z, 1.4, 0, 0.02); fass(m, [[-3.95, 0.3], [-3.92, -0.08, 0.9]]); lagerfeuer(m); verwittern(m, 0.4);
}

// ---------- Ortlieb von Kargenstein ----------
// Ein Speicher, in dem auch gewohnt wird: das breiteste Dach im Tal, darunter Boden ueber Boden, vorn zwei Aufzuege nebeneinander, die den First ueberragen.
// Kein Stein zu viel, jeder Riss geflickt, der Hof ist nackte Erde. Teuer ist nur die Tuer zur Schatzkammer
function ortlieb(m, l) {
  const B = 8.46, z0 = -4.26, z1 = [-0.75, -0.62, -0.5][l], D = z1 - z0, y1 = [2.55, 3.7, 4.95][l], h = [2.7, 2.8, 3.0][l], ys = [1.25, 3.7, 4.95][l], zm = (z0 + z1) / 2, hx = B / 2, hz = D / 2, v = l ? 0 : 0.08, AX = [-0.3, 2.25], bw = 1.5;
  m.at(0, 0, zm, 0, m => {
    korpus(m, B, D, ys, ROH, { hs: 0.75, a: 0.13 });
    if (!l) { m.box(0, ys - 0.02, 0, B + 0.16, y1 - ys + 0.02, D + 0.16, { ...GRAU, skip: '' }); seiten(m, (m, r) => { const w = (r & 1 ? hz : hx) + 0.1, d = (r & 1 ? hx : hz) + 0.1, n = r & 1 ? 4 : 8; for (const y of [ys + 0.04, y1 - 0.06]) m.beam(-w, y, d, w, y, d, 0.13, HOLZ); for (let i = 0; i <= n; i++) m.beam(-w + 2 * w * i / n, ys, d, -w + 2 * w * i / n, y1, d, 0.12, HOLZ); }); }
    else { eckquader(m, hx, hz, 0.78, y1, { sparsam: true, c: P.stoneDark }); kiste(m, -hx - 0.05, hx + 0.05, y1 - 0.12, y1, -hz - 0.05, hz + 0.05, KAPPE, ''); if (l > 1) gurt(m, hx, hz, 2.72, 0.1, 0.05); }
    m.hip(0, y1, 0, B + 0.1, D + 0.1, h, { ...ALTDACH, ov: 0.26, steep: 0.62 }); flicken(m, hx, hz, 0.9, ys, [10, 14, 18][l]); dachflicken(m, hx + 0.05, hz + 0.05, y1, h, 0.26, 0.62);
    const Y = [[1.85], [1.9, 3.2], [1.75, 3.3, 4.55]][l]; seiten(m, (m, r) => { const d = (r & 1 ? hx : hz) + v; for (const y of Y) for (const x of r & 1 ? [-1.15, 1.15] : r ? [-3.3, -1.1, 1.1, 3.3] : [0.92, 3.62]) gitter(m, x, y, d); if (r === 2) for (const x of [-2.2, 2.2]) for (const y of Y.slice(-2)) luke(m, x, y - 0.24, d + 0.02, 0.8, 0.82); }); // wenige kleine Fenster, streng in Reihen
    // Zwei Aufzuege: Luke ueber Luke, darueber das Aufzugshaus mit Balken und Last
    AX.forEach((x, i) => m.at(x, 0, hz + v, 0, m => { torblatt(m, 0, -v); for (const y of [[1.62], [1.8, 3.02], [1.8, 3.16, 4.42]][l]) luke(m, 0, y, 0.02, 0.92, 0.84);
      const ya = y1 - 0.1, hh = h + 0.55, t = hz + 0.45; m.box(0, ya, 0.03 - t / 2, bw, hh, t, { ...BRAUN, skip: 'b' }); for (const s of [-1, 1]) { m.beam(s * bw / 2, ya, 0.04, s * bw / 2, ya + hh, 0.04, 0.12, HOLZ); m.beam(s * bw / 2, ya + hh * 0.72, 0.03 - t, s * bw / 2, ya + hh, 0.03 - t, 0.12, HOLZ); } for (const q of [0.03, 0.5]) m.beam(-bw / 2, ya + hh * q, 0.05, bw / 2, ya + hh * q, 0.05, 0.11, HOLZ); m.gable(0, ya + hh, 0.18 - t / 2, bw, t + 0.3, 1.15, { axis: 'z', ...ALTDACH, ov: 0.2, og: 0.18, sag: 0.02, gable: BRAUN }); luke(m, 0, ya + 0.34, 0.05, 0.78, 0.86); luke(m, 0, ya + hh * 0.58, 0.05, 0.7, 0.8); windenbalken(m, 0, ya + hh + 0.14, 0.05, 1.05, [[3.2, 4.5], [4.4, 5.8], [5.4, 7.2]][l][i]); }));
    // Speicherluken im Dach: hinten zwei Reihen, vorn zwischen den Aufzuegen, an den Walmen je eine
    const gauben = (r, L) => m.at(0, 0, 0, r * PI / 2, m => { const d = r & 1 ? hx : hz, k = r & 1 ? hz * 0.62 : hz; for (const [x, t] of L) schleppe(m, x, y1 + h * t, d - k * t); }); gauben(0, l ? [[0.92, 0.2], [0.92, 0.5], [3.2, 0.2]] : [[0.92, 0.24]]); gauben(2, l > 1 ? [[-2.6, 0.18], [0, 0.18], [2.6, 0.18], [-1.4, 0.48], [1.4, 0.48]] : [[-2.2, 0.2], [0, 0.2], [2.2, 0.2]]); gauben(1, [[0, 0.26]]); gauben(3, [[-0.4, 0.26]]);
    schlot(m, -2.2, y1 + h * 0.62, -0.55, h * 0.38 + 0.75, { t: 0.42 });
  });
  // Schatzturm: vorn an der Ecke, so breit wie hoch, geboeschter Fuss, Pfeiler, Steinplatten auf dem Dach
  { const b = [1.2, 1.26, 1.32][l], T = [3.2, 4.5, 5.9][l], cx = -4.12 + b, cz = [-0.86, -0.92, -0.98][l], dh = [1.1, 1.15, 1.25][l]; m.at(cx, 0, cz, 0, m => {
    korpus(m, b * 2, b * 2, T, QUADER, { hs: 1.1, a: 0.3, fuss: { c: P.stoneDark } }); eckquader(m, b, b, 1.12, T - 0.1, { c: P.stoneCap }); m.box(0, T - 0.02, 0, b * 2 + 0.16, 0.16, b * 2 + 0.16, { ...KAPPE, skip: '' }); m.box(0, T + 0.13, 0, b * 2 + 0.34, 0.14, b * 2 + 0.34, { ...KAPPE, c: P.stoneDark, skip: '' }); m.hip(0, T + 0.26, 0, b * 2 + 0.3, b * 2 + 0.3, dh, { c: mix(P.slateDark, P.stoneDark, 0.45), lay: LAY.SLATE, ov: 0.04 });
    seiten(m, (m, r) => { if (r) { spalt(m, 0, T * 0.62, b, 0.4); if (l > 1) spalt(m, 0, T * 0.36, b, 0.4); } for (const s of [-1, 1]) if (r > 1) strebe(m, s * (b - 0.22), b - 0.02, 0.4, 0, T * 0.62, 0.34, P.stoneDark); });
    m.at(0, 0, b, 0, m => { const y = 0.72; kiste(m, -0.48, 0.48, 0, y, 0, 0.56, { ...QUADER, topO: KAPPE }, 'bn'); kiste(m, -0.42, 0.42, 0, y * 0.5, 0.54, 0.8, { ...QUADER, topO: KAPPE }, 'bn'); kiste(m, -0.4, 0.4, y, y + 1.18, 0, 0.1, { c: P.stoneDark, lay: LAY.PLAIN }, 'n'); kiste(m, -0.29, 0.29, y, y + 1.05, 0.1, 0.13, { c: dim(P.iron, 1.15), lay: LAY.METAL }, 'n'); for (const q of [0.16, 0.5, 0.84]) kiste(m, -0.31, 0.31, y + q, y + q + 0.07, 0.13, 0.16, EISEN, 'n'); kiste(m, 0.08, 0.23, y + 0.58, y + 0.78, 0.16, 0.21, { c: P.gold, lay: LAY.METAL }, 'n'); for (const s of [-1, 1]) gitter(m, s * 0.78, T * 0.66, 0, 0.2, 0.3); if (l > 1) gitter(m, 0, T * 0.66, 0, 0.2, 0.3); });
    fahne(m, 0, T + dh + 0.2, 0, [1.1, 1.2, 1.3][l], 0.7, 0.42);
  }); mauerzug(m, -4.14, cz + b - 0.12, -4.14, 4.05, [0.75, 0.95, 1.15][l], {}); }
  // Vorn Bruchstein, rechts nur Bretter. Zollbude und Schlagbaum: achtzehn Pfennig, zwei fuer den Staub
  { const mh = [0.75, 0.95, 1.15][l]; mauerzug(m, -4.3, ZV, -1.24, ZV, mh, {}); mauerzug(m, 2.05, ZV, 4.3, ZV, mh, {}); eckpfeiler(m, -4.14, ZV, mh); eckpfeiler(m, 4.16, ZV, mh); bretterzaun(m, 4.18, 4.02, 4.18, z1 + 0.1, mh + 0.35);
    m.at(1.56, 0, ZV + 0.02, 0, m => { m.box(0, -0.2, 0, 1.0, 2.47, 0.54, { ...BRAUN, skip: 'b' }); for (const a of [-1, 1]) for (const c of [-1, 1]) m.beam(a * 0.5, -0.1, c * 0.25, a * 0.5, 2.3, c * 0.25, 0.1, HOLZ); m.hip(0, 2.27, 0, 1.06, 0.66, 0.72, { ...ALTDACH, ov: 0.18 }); for (const [r, d] of [[0, 0.27], [-PI / 2, 0.5]]) m.at(0, 0, 0, r, m => { q4(m, -0.24, 0.86, d + 0.012, 0.24, 0.86, d + 0.012, 0.24, 1.36, d + 0.012, -0.24, 1.36, d + 0.012, DUNKEL); m.box(0, 0.78, d + 0.05, 0.44, 0.06, 0.12, { ...GRAU, skip: '' }); }); }); fackel(m, 1.88, 1.25, ZV + 0.3);
    m.push(); m.move(-1.12, 1.66, ZV); m.rotZ(0.95); for (let i = 0; i < 9; i++) m.beam(-0.85 + i * 0.45, 0, 0, -0.4 + i * 0.45, 0, 0, 0.13, { c: P.woodPale, lay: LAY.TIMBER, open: i > 0 && i < 8, u0: 0.2 }); for (let i = 0; i < 5; i++) m.box(0.55 + i * 0.54, -0.075, 0, 0.22, 0.15, 0.15, { c: P.white, lay: LAY.PLAIN, skip: '' }); m.box(-0.7, -0.22, 0, 0.38, 0.44, 0.34, { c: P.stoneDark, lay: LAY.PLAIN, skip: '' }); m.pop(); for (const s of [-1, 1]) m.beam(-1.12, -0.1, ZV + s * 0.13, -1.12, 1.86, ZV + s * 0.13, 0.12, HOLZ); fackel(m, -1.32, 1.0, ZV + 0.13); }
  // Ware, gezaehlt und gestapelt
  fass(m, [[3.8, 1.4], [3.8, 1.78, 0.95], [3.8, 2.16], [3.8, 1.59, 0.9, 0.4], [3.8, 1.97, 0.9, 0.39], [3.8, 2.56, 0.9]]); for (const [x, z, s, y = 0.03] of [[3.4, z1 + 0.42, 0.42], [3.86, z1 + 0.4, 0.38], [3.6, z1 + 0.42, 0.34, 0.38], [1.0, z1 + 0.4, 0.4], [0.9, z1 + 0.42, 0.3, 0.38]]) m.crate(x, y, z, s); for (const [x, z] of [[1.42, 0.38], [1.36, 0.7]]) m.sack(x, 0.03, z1 + z, 0.17);
  lagerfeuer(m); verwittern(m, 1);
}
// Gitterfenster: Loch, Gewaende, zwei Eisenstaebe. Kerzen kosten Geld, deshalb brennt nachts nur hinter jedem vierten Licht
function gitter(m, x, y, z, w = 0.26, h = 0.34) { q4(m, x - w / 2, y, z + 0.03, x + w / 2, y, z + 0.03, x + w / 2, y + h, z + 0.03, x - w / 2, y + h, z + 0.03, { ...DUNKEL, lay: LAY.GLOW, ao: 0.48 + 0.5 * m.rnd() }); for (const s of [-1, 1]) kiste(m, x + s * (w / 2 + 0.035) - 0.04, x + s * (w / 2 + 0.035) + 0.04, y - 0.05, y + h + 0.05, z, z + 0.06, KAPPE, 'n'); for (const q of [y - 0.07, y + h]) kiste(m, x - w / 2, x + w / 2, q, q + 0.07, z, z + 0.06, KAPPE, 'new'); for (const s of [-0.06, 0.06]) m.beam(x + s, y, z + 0.045, x + s, y + h, z + 0.045, 0.024, EISEN); }
// Flicken im Mauerwerk: Ziegelbrocken, andere Steine, ein Brett
function flicken(m, hx, hz, y0, y1, n) { for (let i = 0; i < n; i++) { const r = i % 4, w = r & 1 ? hz : hx, d = r & 1 ? hx : hz, a = 0.2 + 0.24 * m.rnd(), b = 0.14 + 0.18 * m.rnd(), x = (2 * m.rnd() - 1) * (w - 0.7), y = y0 + (y1 - y0 - 0.5) * m.rnd(), g = m.rnd(); if (!r && abs(x) < 0.95) continue; m.at(0, 0, 0, r * PI / 2, m => vieleck(m, [[x - a, y], [x + a * 0.8, y - 0.04], [x + a, y + b], [x + a * 0.5, y + b * 1.9], [x - a * 0.7, y + b * 1.7]], d + 0.012, g < 0.45 ? { c: dim(P.brick, 0.8 + 0.2 * m.rnd()), lay: LAY.BRICK } : { c: dim(g < 0.75 ? P.stoneWarm : P.stoneDark, 0.95), lay: LAY.ASHLAR })); } }
// Ausgebesserte Stellen im Walmdach: frische helle Schindeln oder ein paar Bretter. f = Steilheit der Walme wie bei hip()
function dachflicken(m, hx, hz, y, h, ov, f) {
  const yt = y - ov * (h / hz) * 0.6; for (const [r, u, t, w, l] of [[0, -0.62, 0.14, 0.7, 0.5], [0, 0.66, 0.5, 0.55, 0.42], [3, 0.3, 0.2, 0.8, 0.5], [3, -0.5, 0.52, 0.5, 0.4], [1, -0.4, 0.3, 0.75, 0.55], [2, 0.3, 0.25, 0.9, 0.5]]) m.at(0, 0, 0, r * PI / 2, m => {
    const d = (r & 1 ? hx : hz) + ov, g = r & 1 ? hz * f + ov : d, hb = r & 1 ? hz : hx, L = hypot(g, y + h - yt), p = q => [yt + (y + h - yt) * q + 0.045, d - g * q + 0.03], [ya, za] = p(t), [yb, zb] = p(t + l / L), x = u * hb * (1 - t), o = m.rnd() > 0.4 ? { c: mix(P.shingle, P.woodPale, 0.55), lay: LAY.SHINGLE } : { ...GRAU, c: P.woodPale }; q4(m, x - w / 2, ya, za, x + w / 2, ya, za, x + w / 2 - 0.05, yb, zb, x - w / 2 + 0.04, yb, zb, o);
  });
}
// zweifluegeliges Tor des Kastens
function torblatt(m, x, z) { kiste(m, x - 0.72, x + 0.72, -0.1, 1.55, z, z + 0.2, { c: P.stoneDark, lay: LAY.ASHLAR }, 'bn'); q4(m, x - 0.55, 0.02, z + 0.21, x + 0.55, 0.02, z + 0.21, x + 0.55, 1.36, z + 0.21, x - 0.55, 1.36, z + 0.21, TORHOLZ); m.beam(x, 0.02, z + 0.22, x, 1.36, z + 0.22, 0.05, HOLZ); for (const y of [0.3, 0.98]) m.beam(x - 0.52, y, z + 0.225, x + 0.52, y, z + 0.225, 0.06, EISEN); m.beam(x - 0.7, 1.4, z + 0.22, x + 0.7, 1.4, z + 0.22, 0.13, HOLZ); }
// Schleppgaube als Speicherluke
function schleppe(m, x, y, z) { m.at(x, y - 0.12, z, 0, m => { m.box(0, 0, -0.3, 0.64, 0.74, 0.6, { ...BRAUN, skip: 'bt' }); q4(m, -0.21, 0.32, 0.012, 0.21, 0.32, 0.012, 0.21, 0.62, 0.012, -0.21, 0.62, 0.012, DUNKEL); m.beam(-0.3, 0.29, 0.02, 0.3, 0.29, 0.02, 0.07, HOLZ); m.lean(0, 0.74, -0.32, 0.68, 0.66, 0.16, { ...ALTDACH, ov: 0.14, sides: BRAUN }); }); }


const stufe = l => min(2, max(0, l || 0));
export const K2 = { richenza: (m, l) => richenza(m, stufe(l)), meinloh: (m, l) => meinloh(m, stufe(l)), ortlieb: (m, l) => ortlieb(m, stufe(l)) };
