// Bauweise des Deutschen Ordens: Tuerme und Tore in Backstein auf Feldsteinsockel.
// Grundflaechen, Plattformhoehen, Zinnenluecken, Tueren und Ankerpunkte sind dieselben wie in burg.js (data/spots/burg.js gilt fuer beide).
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { spitz, flaeche, gewaende, fenster, blende, zacken, ZIEGEL, FORM, FELD, KALK } from './ordensland.js';
import { q4, kiste, vieleck, seiten, wand, torwand, durchfahrt, gateApron, bogenpunkte, bogensteine, sockelstueck, gatter, towerFlag, fahne, fackel, banner, deckel, steinhaufen, staender } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, tan, round } = Math, dim = (c, k) => c.map(v => v * k);
const KAPPE = { c: P.tileDark, lay: LAY.PLAIN }, DUNKEL = { c: lin('#17161a'), noAO: true }, BODEN = { c: dim(P.brickDark, 0.92), lay: LAY.BRICK }, EISEN = { c: P.iron, lay: LAY.METAL }, SCHWARZ = { c: lin('#1f1c1b'), lay: LAY.PLAIN, noAO: true };
const FRIES = { ...KALK, c: dim(P.plasterGrey, 0.72) }, WAND = { c: P.brick, lay: LAY.BRICK }, ZD = 0.24, BR = 0.3, ZH = 0.6; // Bruestung und Zinne zusammen 0,9
const ring = (m, hx, hz, y, h, e, o) => m.box(0, y, 0, (hx + e) * 2, h, (hz + e) * 2, { ...o, skip: '' });
const schlitz = (m, x, y, z, h = 0.55) => { const R = b => [[x - b, y], [x + b, y], [x + b, y + h], [x - b, y + h]]; flaeche(m, R(0.045), z + 0.01, DUNKEL); gewaende(m, R(0.07), z + 0.012, 0.05); m.box(x, y - 0.05, z + 0.02, 0.2, 0.05, 0.06, FORM); };

// ---------- Zinnen ----------
function zinne(m, x, z, w, y, o = {}) {
  const h = ZH + 0.03 * (m.rnd() - 0.5), c = { c: dim(P.brick, 0.93 + 0.13 * m.rnd()), lay: LAY.BRICK }; m.box(x, y, z - ZD / 2, w, h, ZD, { ...c, skip: 'bt' }); m.box(x, y + h, z - ZD / 2, w + 0.06, 0.065, ZD + 0.08, { ...KAPPE, skip: '' });
  if (o.spalt) q4(m, x - 0.028, y + 0.08, z + 0.006, x + 0.028, y + 0.08, z + 0.006, x + 0.028, y + h * 0.78, z + 0.006, x - 0.028, y + h * 0.78, z + 0.006, DUNKEL);
}
// Luecken in Kachelmitte wie in burg.js: dort stehen die Schuetzen
function kranz(m, hx, hz, nx, nz, y, ohne = []) {
  seiten(m, (m, r) => {
    if (ohne.includes(r)) return; const n = r & 1 ? nz : nx, L = r & 1 ? hz : hx, d = r & 1 ? hx : hz, i = r & 1 ? L - ZD : L; kiste(m, -i, i, y, y + BR, d - ZD, d, WAND, r & 1 ? 'bew' : 'b');
    for (let k = 0; k <= n; k++) if (k && k < n) zinne(m, k - n / 2, d, 0.54, y + BR, { spalt: true }); else { const a = n / 2 - 0.27, b = i; zinne(m, (k ? 1 : -1) * (a + b) / 2, d, b - a, y + BR); }
  });
}
function bogenkranz(m, cx, cz, r, a0, a1, n, y, seg, w = 0.52, ph = 0.5) {
  const da = (a1 - a0) / seg, dn = (a1 - a0) / n; for (let i = 0; i < seg; i++) m.at(cx, 0, cz, a0 + da * (i + 0.5), m => m.box(0, y, r - ZD / 2, 2 * r * tan(da / 2) + 0.004, BR, ZD, { ...WAND, skip: 'bew' }));
  for (let i = 0; i < n; i++) m.at(cx, 0, cz, a0 + dn * (i + ph), m => zinne(m, 0, r + 0.004, w, y + BR, { spalt: true }));
}

// ---------- Mauerwerk ----------
// Schaft in Baendern, damit der Fuss dunkler wird als die Mitte
const mauer = (m, hx, hz, y0, y1) => { const n = max(1, round((y1 - y0) / 1.3)); for (let i = 0; i < n; i++) m.box(0, y0 + (y1 - y0) * i / n, 0, hx * 2, (y1 - y0) / n, hz * 2, { ...WAND, skip: 'bt' }); };
const fuss = (m, hx, hz, h, a) => { m.box(0, -0.35, 0, (hx + a) * 2, h + 0.35, (hz + a) * 2, { ...FELD, taper: a - 0.012 }); seiten(m, (m, r) => zacken(m, r & 1 ? hz : hx, h, r & 1 ? hx : hz)); };
// Fries: helles Putzband mit Backsteinkonsolen, darueber treppt der Ziegel in drei Schichten vor
function fries(m, w, d, y, step = 0.27) { kiste(m, -w, w, y, y + 0.26, d, d + 0.014, FRIES, 'bnt'); const n = round(2 * w / step); for (let i = 0; i <= n; i++) kiste(m, -w + 0.05 + (2 * w - 0.1) * i / n - 0.05, -w + 0.05 + (2 * w - 0.1) * i / n + 0.05, y + 0.06, y + 0.26, d, d + 0.075, FORM, 'nt'); }
function krone(m, hx, hz, T, ue, ohne = [], band = fries) {
  const y = T - 0.42; seiten(m, (m, r) => { if (!ohne.includes(r)) band(m, r & 1 ? hz : hx, r & 1 ? hx : hz, y - 0.52); }); ring(m, hx, hz, y - 0.26, 0.13, ue * 0.36, FORM); ring(m, hx, hz, y - 0.13, 0.13, ue * 0.7, WAND);
  m.box(0, y, 0, (hx + ue) * 2, 0.42, (hz + ue) * 2, { ...WAND, skip: '', topO: BODEN }); ring(m, hx + ue, hz + ue, T - 0.12, 0.07, 0.035, FORM);
}
const lisenen = (m, hx, hz, y0, y1, w = 0.3) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.box(sx * (hx + 0.035 - w / 2), y0, sz * (hz + 0.035 - w / 2), w, y1 - y0, w, { ...WAND, skip: 'bt' }); };
// Pforte: Backsteinvorlage mit Spitzbogen vor dem schraegen Sockel
function pforte(m, x, z, a) {
  const v = z + a + 0.05; m.box(x, -0.1, (z + v) / 2, 0.92, 1.42, v - z, { ...WAND, skip: 'bn' }); const L = spitz(x, 0.1, 0.52, 1.05); flaeche(m, L, v + 0.01, { c: P.oakLight, lay: LAY.PLANKS }); gewaende(m, L, v + 0.025, 0.1);
  for (const y of [0.36, 0.72]) m.beam(x - 0.22, y, v + 0.022, x + 0.14, y, v + 0.022, 0.035, EISEN); m.box(x, -0.1, v + 0.1, 0.8, 0.2, 0.22, { c: P.stoneCap, lay: LAY.PLAIN }); m.lean(x, 1.32, (z + v) / 2 + 0.03, 1.0, v - z + 0.06, 0.2, { c: P.tile, lay: LAY.TILE, ov: 0.09, sides: WAND });
}
// Ordensschild: schwarzes Kreuz auf weissem Putz, schlichte Balken
function schild(m, x, y, z, s) {
  const L = [[-0.42, 0.5], [-0.42, -0.1], [-0.3, -0.38], [0, -0.6], [0.3, -0.38], [0.42, -0.1], [0.42, 0.5]].map(([a, b]) => [x + a * s, y + b * s]); flaeche(m, L, z + 0.03, { c: P.plasterHi || P.plaster, lay: LAY.PLASTER, noAO: true }); gewaende(m, L, z + 0.03, 0.06);
  m.beam(L[6][0], L[6][1], z + 0.03, L[0][0], L[0][1], z + 0.03, 0.06, { ...FORM, open: true }); const f = (a, b, c, d) => q4(m, x + a * s, y + c * s, z + 0.036, x + b * s, y + c * s, z + 0.036, x + b * s, y + d * s, z + 0.036, x + a * s, y + d * s, z + 0.036, SCHWARZ); f(-0.07, 0.07, -0.5, 0.47); f(-0.38, 0.38, 0.09, 0.23);
}

// ---------- Tuerme ----------
function turret(m, v) {
  const h = 1.2, T = 4.6; fuss(m, h, h, 0.62, 0.16); mauer(m, h, h, 0.6, T - 0.42); lisenen(m, h, h, 0.86, T - 0.94, 0.26); krone(m, h, h, T, 0.32); kranz(m, 1.52, 1.52, 3, 3, T);
  seiten(m, (m, r) => { for (const x of [-0.46, 0.46]) blende(m, x, 1.75, h, 0.5, 1.6); if (r) schlitz(m, 0, 0.95, h, 0.5); schlitz(m, r & 1 ? 0.46 : -0.46, 2.1, h + 0.008, 0.55); });
  pforte(m, 0.28, h, 0.16); deckel(m, -0.62, T, -0.62); m.barrel(v ? -0.95 : 0.95, T, -0.95, 0.12, 0.3); steinhaufen(m, v ? 0.95 : -0.95, T, 0.95, 0.065, 6);
}
function towerSq(m) {
  const h = 1.66, T = 5.8; fuss(m, h, h, 0.85, 0.2); mauer(m, h, h, 0.83, T - 0.42); lisenen(m, h, h, 1.1, T - 0.94, 0.34); ring(m, h, h, 2.72, 0.09, 0.05, FORM); krone(m, h, h, T, 0.39); kranz(m, 2.05, 2.05, 4, 4, T);
  seiten(m, (m, r) => { for (const x of [-0.92, 0, 0.92]) blende(m, x, 3.0, h, 0.58, 1.75); for (const x of [-0.92, 0.92]) schlitz(m, x, 3.35, h + 0.008, 0.6); if (r) { schlitz(m, -0.7, 1.45, h); schlitz(m, 0.7, 1.45, h); } });
  fenster(m, 0, 3.3, h + 0.01, 0.34, 0.95); pforte(m, 0, h, 0.2); schild(m, 0, 2.1, h, 0.72); for (const s of [-1, 1]) fackel(m, s * 0.74, 1.3, h + 0.02);
  m.anchor('fahne', -1.72, T, -1.72); m.anchor('mount', 0, T, 0); deckel(m, -1.05, T, 1.05); m.barrel(1.45, T, -1.45, 0.12, 0.31); steinhaufen(m, -1.45, T, 1.45, 0.07, 9);
}
// Rundturm nach dem Buttermilchturm: glatt, massig, kaum Oeffnungen
function towerRd(m) {
  const r = 1.66, T = 6.0, R = 2.1, n = 24; m.cyl(0, -0.35, 0, r + 0.28, r + 0.012, 1.35, n, { ...FELD, skip: 't' }); for (let i = 0; i < 12; i++) m.at(0, 0, 0, i * PI / 6, m => zacken(m, 0.43, 1.0, r + 0.004)); for (let i = 0; i < 3; i++) m.cyl(0, 0.98 + i * 1.3, 0, r, r, 1.3 + (i === 2 ? 0.7 : 0), n, { ...WAND, skip: 't' });
  for (const y of [2.55, 4.05]) m.cyl(0, y, 0, r + 0.03, r + 0.03, 0.11, n, { ...FORM, bottom: true }); const y = 5.06; m.cyl(0, y, 0, r + 0.016, r + 0.016, 0.26, n, { ...FRIES, skip: 't' }); for (let i = 0; i < 40; i++) m.at(0, 0, 0, i / 40 * 2 * PI, m => kiste(m, -0.05, 0.05, y + 0.06, y + 0.26, r - 0.02, r + 0.08, FORM, 'nt'));
  m.cyl(0, 5.32, 0, r + 0.15, r + 0.15, 0.13, n, { ...FORM, bottom: true }); m.cyl(0, 5.45, 0, r + 0.3, r + 0.3, 0.13, n, { ...WAND, bottom: true }); m.cyl(0, 5.58, 0, R, R, 0.42, n, { ...WAND, bottom: true, topO: BODEN }); m.cyl(0, T - 0.12, 0, R + 0.035, R + 0.035, 0.07, n, { ...FORM, bottom: true }); bogenkranz(m, 0, 0, R + 0.02, 0, 2 * PI, 12, T, 24, 0.56, 0);
  for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => { if (i) schlitz(m, 0, 1.5 + 0.3 * (i & 1), r); if (!(i & 1)) { blende(m, 0, 2.95, r + 0.004, 0.42, 0.95); schlitz(m, 0, 3.1, r + 0.012, 0.5); } });
  pforte(m, 0, r - 0.05, 0.28); schild(m, 0, 2.05, r + 0.01, 0.62); for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.46, m => fackel(m, 0, 1.4, r));
  m.anchor('fahne', 0, T, -1.72); m.anchor('mount', 0, T, 0); deckel(m, 1.2, T, -0.1); m.barrel(-1.3, T, 1.1, 0.12, 0.3); steinhaufen(m, -1.5, T, -0.7, 0.07, 6);
}

// ---------- Tore ----------
const BOGEN = { c1: P.brickDark, c2: P.brickPale || P.brick };
// Zier je Bauherr: Fries, Wappen, stadtseitige Bruestung (hinten) und Tortuerme. Durchfahrt, Wehrplatte und Ankerpunkte bleiben fuer alle gleich
const ORDEN = { fries, schild, flag: { kreuz: 1 } };
function gate1(m, S = ORDEN) {
  const hx = 1.38, hz = 1.28, T = 4.4, r = 0.5, yk = 1.55, sp = 1.3, hs = 0.6, a = 0.14, HX = 1.53, HZ = 1.5, yp = T - 0.42;
  seiten(m, m => { q4(m, -hz - a, -0.35, hx + a, hz + a, -0.35, hx + a, hz + 0.04, hs, hx + 0.04, -hz - 0.04, hs, hx + 0.04, FELD); zacken(m, hz, hs + 0.04, hx + 0.004); wand(m, -hz, hz, hs, yp, hx, WAND); for (const x of [-0.7, 0, 0.7]) blende(m, x, 1.75, hx, 0.46, 1.5); schlitz(m, 0, 2.05, hx + 0.008); S.fries(m, hz, hx, yp - 0.52); }, [1, 3]);
  for (const q of [0, 2]) m.at(0, 0, 0, q * PI / 2, m => {
    sockelstueck(m, -hx, -r, hs, a, hz, true, false, { c: P.rubble }); sockelstueck(m, r, hx, hs, a, hz, false, true, { c: P.rubble }); torwand(m, -hx, hx, 0, yp, hz, r, yk, { ...WAND, spitz: sp }); for (const s of [-1, 1]) m.at(s * (r + hx) / 2, 0, 0, 0, m => zacken(m, (hx - r) / 2 - 0.13, hs + 0.04, hz + 0.004)); m.at(0, 0, hz, 0, m => { bogensteine(m, r, yk, 0, 11, 0.12, { ...BOGEN, spitz: sp, e: 0.03 }); bogensteine(m, r + 0.12, yk, 0, 13, 0.12, { c1: P.brickDark, c2: P.brickDark, spitz: sp, e: 0.07 }); });
    for (const s of [-1, 1]) blende(m, s * 0.96, 1.5, hz, 0.4, 1.7); S.fries(m, hx, hz, yp - 0.52);
  });
  durchfahrt(m, r, yk, -hz, hz, { ...WAND, spitz: sp }); ring(m, hx, hz, yp - 0.26, 0.13, 0.06, FORM); ring(m, hx, hz, yp - 0.13, 0.13, 0.11, WAND); m.box(0, yp, 0, HX * 2, 0.42, HZ * 2, { ...WAND, skip: '', topO: BODEN }); ring(m, HX, HZ, T - 0.12, 0.07, 0.035, FORM);
  kranz(m, HX, HZ, 3, 3, T, [2]); if (S.hinten) S.hinten(m, HX, -HZ, T); else { kiste(m, -HX, HX, T, T + BR, -HZ, -HZ + ZD, WAND); kiste(m, -HX - 0.02, HX + 0.02, T + BR, T + BR + 0.06, -HZ - 0.03, -HZ + ZD + 0.03, KAPPE, ''); }
  S.schild(m, 0, 2.95, hz, 0.62); for (const s of [-1, 1]) fackel(m, s * 0.7, 1.2, hz + 0.02); m.anchor('gatter', 0, 1.78, hz - 0.26); fahne(m, -1.2, T, 1.1, 2.1, 1.1, 0.6, S.flag); deckel(m, 0.9, T, -0.75); m.barrel(-1.15, T, -1.05, 0.12, 0.3); steinhaufen(m, -0.98, T, 1.05, 0.065, 6);
}
function gate2(m, S = ORDEN) {
  const hx = 2.84, zb = -2.28, zt = 1.35, zf = 1.02, T = 5.6, yp = 5.18, cx = 1.93, R = 0.93, r = 0.95, yk = 1.55, sp = 1.15, hs = 0.75, a = 0.16, RP = 1.13, tief = (zt - zb) / 2, zm = (zt + zb) / 2, F = { c: P.rubble };
  // Hofseite: Spitzbogen, darueber hohe Blenden mit Fenstern
  m.at(0, 0, 0, PI, m => { sockelstueck(m, -hx, -r, hs, a, -zb, true, false, F); sockelstueck(m, r, hx, hs, a, -zb, false, true, F); torwand(m, -hx, hx, 0, yp, -zb, r, yk, { ...WAND, spitz: sp }); for (const s of [-1, 1]) m.at(s * (r + hx) / 2, 0, 0, 0, m => zacken(m, (hx - r) / 2 - 0.16, hs + 0.04, -zb + 0.004)); m.at(0, 0, -zb, 0, m => { bogensteine(m, r, yk, 0, 17, 0.14, { ...BOGEN, spitz: sp, e: 0.03 }); bogensteine(m, r + 0.14, yk, 0, 19, 0.13, { c1: P.brickDark, c2: P.brickDark, spitz: sp, e: 0.08 }); });
    for (const x of [-2.3, -1.5, 1.5, 2.3]) blende(m, x, 2.95, -zb, 0.54, 1.6); for (const x of [-0.5, 0.5]) { blende(m, x, 3.1, -zb, 0.54, 1.45); } for (const x of [-1.5, 1.5]) schlitz(m, x, 3.3, -zb + 0.008, 0.6); S.fries(m, hx, -zb, yp - 0.52); pforte(m, 2.05, -zb, a - 0.04); for (const s of [-1, 1]) fackel(m, s * 1.36, 1.4, -zb + 0.02); });
  for (const s of [-1, 1]) m.at(0, 0, zm, s * PI / 2, m => { wand(m, -tief, tief, hs, yp, hx, WAND); sockelstueck(m, -tief, tief, hs, a, hx, s < 0, s > 0, F); zacken(m, tief, hs + 0.04, hx + 0.004); for (const x of [-1.2, -0.4, 0.4]) blende(m, -s * x, 2.7, hx, 0.52, 1.85); schlitz(m, s * 1.2, 1.4, hx); schlitz(m, s * 0.4, 3.0, hx + 0.008, 0.6); S.fries(m, tief, hx, yp - 0.52); });
  durchfahrt(m, r, yk, zb, zf, { ...WAND, spitz: sp }); torwand(m, -1.02, 1.02, 0, yp, zf, r, yk, { ...WAND, spitz: sp }); m.at(0, 0, zf, 0, m => bogensteine(m, r - 0.05, yk, 0, 17, 0.16, { ...BOGEN, spitz: sp, e: 0.06 }));
  for (const s of [-1, 1]) q4(m, s, 0, s > 0 ? zf : zt + 0.1, s, 0, s > 0 ? zt + 0.1 : zf, s, yp, s > 0 ? zt + 0.1 : zf, s, yp, s > 0 ? zf : zt + 0.1, { ...WAND, ao: 0.8 });
  gateApron(m, zf, P.cobble || P.rubble);
  // Rundtuerme: Feldstein bis zur Brust, dann Backstein mit hohen Blenden
  for (const s of [-1, 1]) {
    const x = s * cx, n = 16; if (S.turm) { S.turm(m, s, x, zt, hs, yp, T, RP); continue; } m.cyl(x, -0.35, zt, R + 0.22, R + 0.012, hs + 0.35, n, { ...FELD, skip: 't' }); for (let i = 0; i < 9; i++) m.at(x, 0, zt, (i - 4) * PI / 8 + s * 0.2, m => zacken(m, 0.18, hs, R + 0.004)); for (let i = 0; i < 3; i++) m.cyl(x, hs - 0.02 + i * 1.3, zt, R, R, 1.32, n, { ...WAND, skip: 't' }); m.cyl(x, 2.5, zt, R + 0.03, R + 0.03, 0.1, n, { ...FORM, bottom: true });
    m.cyl(x, yp - 0.52, zt, R + 0.016, R + 0.016, 0.26, n, { ...FRIES, skip: 't' }); for (let i = 0; i < 15; i++) m.at(x, 0, zt, -PI / 2 + (i + 0.5) / 15 * PI, m => kiste(m, -0.045, 0.045, yp - 0.46, yp - 0.26, R - 0.02, R + 0.075, FORM, 'nt')); m.cyl(x, yp - 0.26, zt, R + 0.07, R + 0.07, 0.13, n, { ...FORM, bottom: true }); m.cyl(x, yp - 0.13, zt, R + 0.14, R + 0.14, 0.13, n, { ...WAND, bottom: true });
    for (const t of [-0.6, 0.6]) m.at(x, 0, zt, t + s * 0.35, m => { blende(m, 0, 2.85, R, 0.4, 1.6); schlitz(m, 0, 3.15, R + 0.008, 0.55); }); m.at(x, 0, zt, s * 0.35, m => schlitz(m, 0, 1.4, R, 0.6));
    m.cyl(x, yp, zt, RP, RP, T - yp, n, { ...WAND, bottom: true, topO: BODEN }); m.cyl(x, T - 0.12, zt, RP + 0.035, RP + 0.035, 0.07, n, { ...FORM, bottom: true, skip: 't' }); s < 0 ? bogenkranz(m, x, zt, RP + 0.01, -PI / 2, 0.44, 4, T, 7, 0.42) : bogenkranz(m, x, zt, RP + 0.01, -0.44, PI / 2, 4, T, 7, 0.42);
  }
  // Wehrbogen zwischen den Tuermen traegt die vordere Bruestung und verdeckt das Fallgatter von oben
  const z = zt + 0.6, bw = 1.2, y0 = 3.75, n = 10, B = bogenpunkte(0, y0, bw, n, 0.62); for (let i = 0; i < n; i++) { const p = B[i], q = B[i + 1]; vieleck(m, [q, p, [p[0], yp], [q[0], yp]], z, WAND); q4(m, p[0], p[1], z - 0.4, p[0], p[1], z, q[0], q[1], z, q[0], q[1], z - 0.4, { ...WAND, ao: 0.5 }); }
  m.at(0, 0, z, 0, m => bogensteine(m, bw, y0, 0, 17, 0.13, { ...BOGEN, spitz: 0.62, e: 0.04 })); kiste(m, -1.3, 1.3, yp - 0.26, yp - 0.13, z - 0.05, z + 0.16, FORM, ''); kiste(m, -1.36, 1.36, yp - 0.13, yp, z - 0.05, z + 0.3, WAND, ''); kiste(m, -1.44, 1.44, yp, T - 0.012, zt - 0.05, zt + 1.04, { ...WAND, topO: BODEN }, '');
  { const v = zt + 1.04; kiste(m, -1.42, 1.42, T, T + BR, v - ZD, v, WAND); for (const x of [-1, 0, 1]) zinne(m, x, v, 0.5, T + BR, { spalt: true }); }
  // Wehrplatte und Bruestungen
  const X = 2.99, Z = zb - 0.18; m.box(0, yp, zm - 0.09, X * 2, T - yp, tief * 2 + 0.18, { ...WAND, skip: 's', topO: BODEN }); for (const [y, e] of [[yp - 0.26, 0.05], [yp - 0.13, 0.1]]) { kiste(m, -hx - e, hx + e, y, y + 0.13, zb - e, zt, e > 0.06 ? WAND : FORM, ''); }
  for (const s of [-1, 1]) m.at(0, 0, 0, s * PI / 2, m => { kiste(m, s > 0 ? -zt : Z, s > 0 ? -Z : zt, T, T + BR, X - ZD, X, WAND); for (const q of [-1.5, -0.5, 0.5]) zinne(m, -s * q, X, 0.54, T + BR, { spalt: true }); zinne(m, -s * (Z + 0.12), X, 0.24, T + BR); });
  if (S.hinten) S.hinten(m, X, Z, T); else { kiste(m, -X + ZD, X - ZD, T, T + BR, Z, Z + ZD, WAND, 'bew'); kiste(m, -X + ZD, X - ZD, T + BR, T + BR + 0.06, Z - 0.03, Z + ZD + 0.03, KAPPE, 'ew'); }
  S.schild(m, 0, 3.35, zf, 0.8); banner(m, 0, 5.02, zt + 1.05, 0.8, 1.15, { frei: true }); fahne(m, 2.0, T, zt + 0.8, 2.7, 1.35, 0.74, S.flag); for (const s of [-1, 1]) m.anchor('gatter', 0, 1.86, s > 0 ? zf - 0.3 : zb + 0.3);
  deckel(m, -1.95, T, -0.4); deckel(m, 1.95, T, -0.4); m.barrel(-0.2, T, Z + 0.46, 0.13, 0.33); m.barrel(0.12, T, Z + 0.42, 0.11, 0.28); steinhaufen(m, 0.98, T, zt + 0.55, 0.07, 9); staender(m, 1.0, T, Z + 0.4, 0);
}

export { fuss, fries, krone, lisenen, kranz, ring, schlitz, schild, pforte, zinne, gate1, gate2, WAND, KAPPE, FRIES };
export const MODELS = alsBau({
  'orden:turret': { variants: 2, make: turret }, 'orden:towerSq': { make: towerSq, parts: towerFlag(ORDEN.flag) }, 'orden:towerRd': { make: towerRd, parts: towerFlag(ORDEN.flag) },
  'orden:gate1': { make: m => gate1(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] }, 'orden:gate2': { make: m => gate2(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
});
