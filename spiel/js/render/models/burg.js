// Paket C "Burg": Hauptburg in drei Ausbaustufen, Tore, Tuerme, Treppe, Fallen und Geraete der Verteidigung.
// Aufbau: 1. Farben und Grundformen  2. Mauerwerk, Zinnen, Oeffnungen  3. Schmuck und Hofleben  4. Tuerme  5. Tore, Bruecke, Treppe  6. Fallen und Geraete  7. Hauptburg  8. MODELS
// Bewegliche Teile: when 'gate' (g = 0 offen … 1 geschlossen): Lage = Anker + move·g, Drehung = turn·g (Bogenmass um x, y, z); oder pose(g) -> [dx, dy, dz, rx, ry, rz]. when 'aim': dreht sich mit b.yaw zum Ziel.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { LAY_SCALE } from '../textures.js';
import { hash2 } from '../../core/rng.js';
import { vnoise } from '../../core/noise.js';
import { FEUER } from '../../data/spots/burg.js';
import { Vector3 } from '../../../lib/three.webgpu.js';

// ---------- 1. Farben und Grundformen ----------
// Gemeinsame Steinfarben fuer Tuerme, Tore und Ringmauern (walls.js nutzt dieselbe Tabelle)
export const STEIN = { stone: P.stone, warm: P.stoneWarm, plinth: P.base, cap: P.stoneCap, deck: lin('#857c6b'), core: lin('#786c5a'), moss: P.moss, board: lin('#7d6b52'), boardGrey: P.woodGrey, beam: P.oak };
const S = STEIN, V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, round } = Math, LS = LAY_SCALE[LAY.ASHLAR];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), dim = (c, f) => c.map(v => v * f);
const GLUT = { c: [0.2, 0.031, 0.001], lay: LAY.EMBER }, TEAM = { c: [1, 1, 1], team: 1, herr: 1 }, LADEN = { c: lin('#74695a'), lay: LAY.PLANKS }, HOLZ = { c: S.board, lay: LAY.PLANKS }, BALKEN = { c: S.beam, lay: LAY.TIMBER }, KAPPE = { c: S.cap, lay: LAY.PLAIN }, EISEN = { c: P.iron, lay: LAY.METAL }, GOLD = { c: P.gold, lay: LAY.METAL };
const q4 = (m, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, o) => m.quad(V(ax, ay, az), V(bx, by, bz), V(cx, cy, cz), V(dx, dy, dz), o);
// Quader nach Grenzen
const kiste = (m, x0, x1, y0, y1, z0, z1, o, skip = 'b') => m.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, { ...o, skip: skip || '.' }); // skip '': alle sechs Seiten
const seiten = (m, fn, list = [0, 1, 2, 3]) => { for (const r of list) m.at(0, 0, 0, r * PI / 2, m => fn(m, r)); };
// ebenes konvexes Vieleck nach +z, Textur in Weltmass
function vieleck(m, pts, z, o) { const s = 1 / LAY_SCALE[o.lay || 0], uv = p => [p[0] * s, p[1] * s]; for (let i = 1; i + 1 < pts.length; i++) m.tri(V(pts[0][0], pts[0][1], z), V(pts[i][0], pts[i][1], z), V(pts[i + 1][0], pts[i + 1][1], z), uv(pts[0]), uv(pts[i]), uv(pts[i + 1]), o); }
// Balken ohne Kopfenden (8 Dreiecke)
const stab = (m, ax, ay, az, bx, by, bz, t = 0.06, o = BALKEN) => m.beam(ax, ay, az, bx, by, bz, t, { open: true, ...o });
const balken = (m, ax, ay, az, bx, by, bz, t = 0.1, o = BALKEN) => m.beam(ax, ay, az, bx, by, bz, t, o);
// abschliessende Verwitterung: Helligkeit und Moos folgen einem Rauschen im Gebaeuderaum, damit grosse Mauern leben
function verwittern(m, moos = 1) {
  const n = m.pos.length / 3; for (let i = 0; i < n; i++) {
    const lay = m.aux[i * 4]; if (lay !== LAY.ASHLAR && lay !== LAY.RUBBLE && lay !== LAY.PLAIN && lay !== LAY.PLASTER) continue; const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], k = 0.88 + 0.24 * vnoise(x * 0.62 + y * 0.31 + 40, z * 0.62 - y * 0.27 + 40, 17), g = y < 1.5 && lay !== LAY.PLASTER ? max(0, vnoise(x * 0.8 + 90, z * 0.8 + 90, 19) - 0.42) * 1.35 * (1 - y / 1.5) * moos : 0;
    for (let q = 0; q < 3; q++) m.col[i * 3 + q] = (m.col[i * 3 + q] * (1 - g) + S.moss[q] * g) * k; }
}

// ---------- 2. Mauerwerk ----------
// Umriss des Quaders in der Fugentextur (siehe textures.js, Ebene ASHLAR) an der Stelle u, y
const REIHEN = [0, 0.115, 0.245, 0.365, 0.5, 0.61, 0.745, 0.87, 1];
export function quaderAn(u, y) {
  const iy = Math.floor(y / LS), v = y / LS - iy; let r = 0; while (v >= REIHEN[r + 1]) r++; const off = (r % 2) * 0.1 + hash2(r, 3) * 0.06, uu = u / LS + off, iu = Math.floor(uu), q = (uu - iu) * 5, k = Math.floor(q), f = q - k; let a = 0, b = 1; if (hash2(k, r, 9) > 0.72) { const s = 0.38 + 0.24 * hash2(k, r, 10); if (f < s) b = s; else a = s; }
  return [(iu + (k + a) / 5 - off) * LS, (iu + (k + b) / 5 - off) * LS, (iy + REIHEN[r]) * LS, (iy + REIHEN[r + 1]) * LS];
}
// Mauerflaeche nach +z in Baendern. Einzelne Quader treten passgenau zur Textur hervor (hoechstens BO).
// o: c, lay, n (Zahl der Bossen), rand (Abstand zur Kante), hoch (oberhalb keine Bossen)
const ton = (c, g) => (g < 0.4 ? mix(c, GRAU, 0.85 - g) : mix(c, S.warm, 0.9 * (g - 0.4))), GRAU = lin('#928d80'); // einzelne Quader grau oder warm wie in der Ringmauer
const BO = 0.046; // Ebene knapp vor den Bossen: dort liegen Fenster, Spalte und Tueren
function wand(m, x0, x1, y0, y1, z, o = {}) {
  const c = o.c || S.stone, lay = o.lay ?? LAY.ASHLAR, w = x1 - x0, h = y1 - y0, nb = max(1, round(h / 1.5)), s = 1 / LAY_SCALE[lay], rand = o.rand ?? 0.03;
  for (let i = 0; i < nb; i++) { const a = h * i / nb, b = h * (i + 1) / nb; q4(m, x0, y0 + a, z, x1, y0 + a, z, x1, y0 + b, z, x0, y0 + b, z, { c, lay, u0: 0, v0: a * s, ao: o.ao }); }
  if (lay !== LAY.ASHLAR) return; const belegt = new Set();
  for (let i = 0, n = o.n ?? round(w * h * 0.75); i < n; i++) {
    const [a, b, e, f] = quaderAn(w * m.rnd(), h * m.rnd()), k = 0.92 + 0.2 * m.rnd(), t = 0.031 + 0.012 * m.rnd(), g = m.rnd(); if (a < rand || b > w - rand || e < 0.01 || y0 + f > (o.hoch ?? y1) - 0.02 || b - a < 0.12) continue; const key = Math.round(a * 50) * 1000 + Math.round(e * 50); if (belegt.has(key)) continue; belegt.add(key);
    const X0 = x0 + a + 0.01, X1 = x0 + b - 0.01, Y0 = y0 + e + 0.01, Y1 = y0 + f - 0.01, zz = z + t, q = { c: dim(ton(c, g), k), lay, ao: o.ao, u0: (a + 0.01) * s, v0: (e + 0.01) * s }, p = { ...q, lay: LAY.PLAIN };
    q4(m, X0, Y0, zz, X1, Y0, zz, X1, Y1, zz, X0, Y1, zz, q); q4(m, X0, Y1, zz, X1, Y1, zz, X1, Y1, z, X0, Y1, z, p); q4(m, X0, Y0, z, X0, Y0, zz, X0, Y1, zz, X0, Y1, z, p); q4(m, X1, Y0, zz, X1, Y0, z, X1, Y1, z, X1, Y1, zz, p);
  }
}
const mauer4 = (m, hx, hz, y0, y1, o = {}) => seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; if (!(o.ohne || []).includes(r)) wand(m, -w, w, y0, y1, d, o); });
// Sockel mit Anlauf aus Bruchstein und hellem Absatz
function sockel(m, hx, hz, h, a = 0.13, o = {}) {
  const y0 = o.y ?? 0; seiten(m, (m, r) => { const w = r & 1 ? hz : hx, d = r & 1 ? hx : hz; if ((o.ohne || []).includes(r)) return; q4(m, -w - a, y0, d + a, w + a, y0, d + a, w + 0.045, y0 + h, d + 0.045, -w - 0.045, y0 + h, d + 0.045, { c: o.c || S.plinth, lay: o.lay ?? LAY.RUBBLE }); q4(m, -w - 0.045, y0 + h, d + 0.045, w + 0.045, y0 + h, d + 0.045, w, y0 + h + 0.05, d, -w, y0 + h + 0.05, d, { c: dim(S.cap, 1.1), lay: LAY.PLAIN }); });
}
// Eckquader im Wechsel lang und kurz
function eckquader(m, hx, hz, y0, y1, o = {}) {
  const e = 0.026, rows = max(1, round((y1 - y0) / 0.3)), h = (y1 - y0) / rows; for (const [sx, sz] of o.ecken || [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let i = 0; i < rows; i++) { const l = (i & 1) === (sx * sz > 0 ? 0 : 1), a = l ? 0.42 : 0.26, b = l ? 0.26 : 0.42, k = 0.95 + 0.17 * m.rnd(); m.box(sx * (hx + e - a / 2), y0 + i * h + 0.008, sz * (hz + e - b / 2), a, h - 0.016, b, { c: dim(o.c || S.cap, k), lay: LAY.PLAIN, skip: o.sparsam ? 'bt' + (sz > 0 ? 'n' : 's') + (sx > 0 ? 'w' : 'e') : 'b' }); }
}
const gurt = (m, hx, hz, y, h = 0.1, e = 0.05, c = S.cap) => m.box(0, y, 0, (hx + e) * 2, h, (hz + e) * 2, { c, lay: LAY.PLAIN, skip: '.' });
// Kragsteine: unten in der Wand, oben um k vorstehend
function kragsteine(m, hx, hz, y0, y1, k, step = 0.44, o = {}) {
  const c = o.c || S.cap, w = 0.075; seiten(m, (m, r) => { if ((o.ohne || []).includes(r)) return; const L = o.L ?? (r & 1 ? hz : hx), d = r & 1 ? hx : hz, n = max(1, round(L * 2 / step)), t = 0.13; for (let i = 0; i <= n; i++) { const x = -L + 0.09 + (2 * L - 0.18) * i / n, q = { c: dim(c, 0.9 + 0.16 * m.rnd()), lay: LAY.PLAIN }; q4(m, x - w, y0, d, x + w, y0, d, x + w, y1 - t, d + k, x - w, y1 - t, d + k, { ...q, ao: 0.75 }); q4(m, x - w, y1 - t, d + k, x + w, y1 - t, d + k, x + w, y1, d + k, x - w, y1, d + k, q); q4(m, x - w, y0, d, x - w, y1 - t, d + k, x - w, y1, d + k, x - w, y1, d, { ...q, ao: 0.8 }); q4(m, x + w, y0, d, x + w, y1, d, x + w, y1, d + k, x + w, y1 - t, d + k, { ...q, ao: 0.8 }); } }, o.nur);
}
// eine Zinne im lokalen Rahmen: Aussenflaeche bei z, Mitte x. Platte faellt nach aussen ab. o.spalt: Schiessspalt, o.c
const ZD = 0.2;
function zinne(m, x, z, w, y, h, o = {}) {
  const c = dim(o.c || S.stone, 0.95 + 0.12 * m.rnd()), t = o.t || ZD, hh = h + 0.05 * (m.rnd() - 0.5), v = 0.034, a = x - w / 2 - v, b = x + w / 2 + v, y1 = y + hh, zo = z + v, zi = z - t - v, k = { c: dim(o.cap || S.cap, 1.02 + 0.1 * m.rnd()), lay: LAY.PLAIN }, j = 0.014 * (m.rnd() - 0.5), yo = y1 + 0.042, yi = y1 + 0.092;
  m.box(x, y, z - t / 2, w, hh, t, { c, lay: LAY.ASHLAR, skip: 'bt' });
  q4(m, a, y1, zo, b, y1, zo, b, yo - j, zo, a, yo + j, zo, k); q4(m, b, y1, zi, a, y1, zi, a, yi + j, zi, b, yi - j, zi, k); q4(m, a, yo + j, zo, b, yo - j, zo, b, yi - j, zi, a, yi + j, zi, k); q4(m, a, y1, zi, a, y1, zo, a, yo + j, zo, a, yi + j, zi, k); q4(m, b, y1, zo, b, y1, zi, b, yi - j, zi, b, yo - j, zo, k);
  if (o.spalt) q4(m, x - 0.03, y + 0.03, z + 0.005, x + 0.03, y + 0.03, z + 0.005, x + 0.024, y + hh * 0.74, z + 0.005, x - 0.024, y + hh * 0.74, z + 0.005, { c: P.dark, noAO: true });
}
// Zinnenkranz um eine rechteckige Plattform. Luecken liegen in Kachelmitte (nx, nz = Kacheln je Seite), dort stehen Schuetzen und muenden Mauertreppen
const BR = 0.22, ZH = 0.46;
function zinnenkranz(m, hx, hz, nx, nz, y, o = {}) {
  const c = o.c || S.stone, st = { c, lay: LAY.ASHLAR }; seiten(m, (m, r) => {
    if ((o.ohne || []).includes(r)) return; const n = r & 1 ? nz : nx, L = r & 1 ? hz : hx, d = r & 1 ? hx : hz, i0 = r & 1 ? L - ZD : L; // Seiten 1 und 3 lassen die Ecken aus
    kiste(m, -i0, i0, y, y + BR, d - ZD, d, st, r & 1 ? 'bew' : 'b');
    for (let k = 0; k <= n; k++) { const x = k - n / 2, e = k === 0 || k === n; if (!e) zinne(m, x, d, 0.56, y + BR, ZH, { ...o, spalt: o.spalt !== false }); else { const s = k ? 1 : -1, a = n / 2 - 0.5 + 0.23, b = r & 1 ? i0 : L; zinne(m, s * (a + b) / 2, d, b - a, y + BR, ZH + 0.07, o); } }
    if (o.laden) for (let k = 0; k < n; k++) if (o.laden(r, k)) laden(m, k - n / 2 + 0.5, y + BR, d);
  }, o.nur);
}
// Klappladen in der Zinnenluecke, vergrautes Holz
function laden(m, x, y, z) { const a = 0.35, w = 0.4, h = 0.4; stab(m, x - 0.23, y + h + 0.02, z - 0.06, x + 0.23, y + h + 0.02, z - 0.06, 0.035); const o = { ...LADEN }; q4(m, x - w / 2, y + 0.04, z + a * 0.55, x + w / 2, y + 0.04, z + a * 0.55, x + w / 2, y + h, z - 0.05, x - w / 2, y + h, z - 0.05, o); q4(m, x + w / 2, y + 0.04, z + a * 0.55, x - w / 2, y + 0.04, z + a * 0.55, x - w / 2, y + h, z - 0.05, x + w / 2, y + h, z - 0.05, { ...o, ao: 0.7 }); }
// Zinnen auf einem Kreisbogen a0..a1 (Winkel ab +z Richtung +x), n Zinnen
function zinnenbogen(m, cx, cz, r, a0, a1, n, y, o = {}) {
  const seg = o.seg || n * 2, st = { c: o.c || S.stone, lay: LAY.ASHLAR }, da = (a1 - a0) / seg; for (let i = 0; i < seg; i++) m.at(cx, 0, cz, a0 + da * (i + 0.5), m => { const w = 2 * r * Math.tan(da / 2) + 0.004; m.box(0, y, r - ZD / 2, w, BR, ZD, { ...st, skip: 'bew' }); });
  const dn = (a1 - a0) / n; for (let i = 0; i < n; i++) m.at(cx, 0, cz, a0 + dn * (i + (o.ph ?? 0.5)), m => zinne(m, 0, r + 0.004, o.w || 0.5, y + BR, ZH, { spalt: true, ...o }));
}
// ---------- Oeffnungen ----------
const DUNKEL = m => ({ c: P.dark, noAO: true, lay: LAY.GLOW, ao: m.rnd() });
const bogenpunkte = (x, y, r, n, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const a = PI * i / n; return [x + cos(a) * r, y + sin(a) * r * k]; });
// Rundbogenfenster mit Gewaende (~45 Dreiecke). o: rahmen (Farbe), laden (Fensterlaeden aus vergrautem Holz), bank, spitz (Ueberhoehung), glas (Farbe)
function bogenfenster(m, x, y, z, w = 0.26, h = 0.6, o = {}) {
  const r = w / 2, n = o.n || 5, k = o.spitz || 1, yb = y + h - r * k, B = bogenpunkte(x, yb, r, n, k), f = 0.06, R = bogenpunkte(x, yb, r + f, n, (r * k + f) / (r + f)), rc = { c: o.rahmen || S.cap, lay: LAY.PLAIN }, e = 0.085, zz = z + BO;
  vieleck(m, [[x - r, y], [x + r, y], ...B], zz, o.glas ? { c: o.glas, noAO: true, lay: LAY.GLOW, ao: m.rnd() * 0.6 } : DUNKEL(m));
  if (o.rahmen !== false) { for (let i = 0; i < n; i++) { const a = B[i], b = B[i + 1], c = R[i + 1], d = R[i]; q4(m, a[0], a[1], z + e, d[0], d[1], z + e, c[0], c[1], z + e, b[0], b[1], z + e, rc); q4(m, d[0], d[1], z + e, d[0], d[1], z, c[0], c[1], z, c[0], c[1], z + e, rc); } // Bogen: Stirn und Oberseite
    for (const s of [-1, 1]) { const a = x + s * r, b = x + s * (r + f); s > 0 ? (q4(m, a, y, z + e, b, y, z + e, b, yb, z + e, a, yb, z + e, rc), q4(m, b, y, z + e, b, y, z, b, yb, z, b, yb, z + e, rc)) : (q4(m, b, y, z + e, a, y, z + e, a, yb, z + e, b, yb, z + e, rc), q4(m, b, y, z, b, y, z + e, b, yb, z + e, b, yb, z, rc)); }
    for (const s of [-1, 1]) q4(m, x + s * r, y, s > 0 ? zz : z + e, x + s * r, y, s > 0 ? z + e : zz, x + s * r, yb, s > 0 ? z + e : zz, x + s * r, yb, s > 0 ? zz : z + e, { ...rc, ao: 0.8 }); // Laibung
    kiste(m, x - r - f - 0.03, x + r + f + 0.03, y - 0.07, y, z, z + 0.12, rc, 'bn'); }
  if (o.sprossen) { stab(m, x, y, zz + 0.012, x, y + h - 0.02, zz + 0.012, 0.022, { c: P.oak }); stab(m, x - r, y + h * 0.42, zz + 0.012, x + r, y + h * 0.42, zz + 0.012, 0.022, { c: P.oak }); }
  if (o.laden) for (const s of [-1, 1]) kiste(m, x + s * (r + f + w * 0.27) - w * 0.24, x + s * (r + f + w * 0.27) + w * 0.24, y, yb, z, z + 0.075, LADEN, 'bn');
}
// gekuppeltes Fenster (zwei Boegen, Mittelsaeule, gemeinsamer Blendbogen)
function biforium(m, x, y, z, w = 0.62, h = 0.78, o = {}) {
  const b = w * 0.42; for (const s of [-1, 1]) bogenfenster(m, x + s * w * 0.25, y, z, b, h * 0.8, { ...o, rahmen: false, laden: false }); const rc = { c: o.rahmen || S.cap, lay: LAY.PLAIN }, r = w / 2 + 0.03, yb = y + h - r * 0.7, R0 = bogenpunkte(x, yb, r, 6, 0.8), R1 = bogenpunkte(x, yb, r + 0.075, 6, 0.86);
  for (let i = 0; i < 6; i++) { const a = R0[i], c = R0[i + 1], d = R1[i + 1], e = R1[i]; q4(m, a[0], a[1], z + 0.09, e[0], e[1], z + 0.09, d[0], d[1], z + 0.09, c[0], c[1], z + 0.09, rc); q4(m, e[0], e[1], z + 0.09, e[0], e[1], z, d[0], d[1], z, d[0], d[1], z + 0.09, rc); }
  for (const s of [-1, 1]) kiste(m, x + s * (r + 0.037) - 0.037, x + s * (r + 0.037) + 0.037, y, yb, z, z + 0.09, rc, 'bnt'); m.cyl(x, y, z + 0.075, 0.026, 0.024, h * 0.62, 6, { ...rc, skip: 't' }); kiste(m, x - 0.05, x + 0.05, y + h * 0.6, y + h * 0.66, z, z + 0.11, rc, 'bn'); kiste(m, x - r - 0.09, x + r + 0.09, y - 0.075, y, z, z + 0.14, rc, 'bn');
  if (o.laden) for (const s of [-1, 1]) kiste(m, x + s * (r + 0.075 + w * 0.19) - w * 0.17, x + s * (r + 0.075 + w * 0.19) + w * 0.17, y, yb, z, z + 0.075, LADEN, 'bn');
}
const spalt = (m, x, y, z, h = 0.5) => { const e = z + BO; q4(m, x - 0.035, y, e, x + 0.035, y, e, x + 0.035, y + h, e, x - 0.035, y + h, e, { c: P.dark, noAO: true }); kiste(m, x - 0.11, x + 0.11, y - 0.07, y, z, z + 0.065, KAPPE, 'bn'); kiste(m, x - 0.11, x + 0.11, y + h, y + h + 0.08, z, z + 0.065, KAPPE, 'bn'); for (const q of [-1, 1]) kiste(m, x + q * 0.055 - 0.02, x + q * 0.055 + 0.02, y, y + h, z, z + 0.065, KAPPE, 'btn'); };
// Bogentuer mit Beschlaegen
function bogentuer(m, x, y, z, w = 0.5, h = 0.98, o = {}) {
  const r = w / 2, yb = y + h - r, B = bogenpunkte(x, yb, r, 6), R = bogenpunkte(x, yb, r + 0.11, 6), rc = { c: o.stein || S.cap, lay: LAY.PLAIN }, e = 0.06; vieleck(m, [[x - r, y], [x + r, y], ...B], z + 0.012, { c: o.c || lin('#6a5640'), lay: LAY.PLANKS });
  for (let i = 0; i < 6; i++) { const a = B[i], b = B[i + 1], c = R[i + 1], d = R[i], q = { ...rc, c: dim(rc.c, i & 1 ? 1.1 : 0.96) }; q4(m, a[0], a[1], z + e, d[0], d[1], z + e, c[0], c[1], z + e, b[0], b[1], z + e, q); q4(m, d[0], d[1], z + e, d[0], d[1], z, c[0], c[1], z, c[0], c[1], z + e, q); q4(m, b[0], b[1], z + e, b[0], b[1], z, a[0], a[1], z, a[0], a[1], z + e, { ...q, ao: 0.7 }); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const a = r + (i & 1 ? 0.09 : 0.14); kiste(m, s > 0 ? x + r : x - a, s > 0 ? x + a : x - r, y + (yb - y) * i / 3, y + (yb - y) * (i + 1) / 3, z, z + e, { ...rc, c: dim(rc.c, 0.94 + 0.05 * i) }, 'bn'); }
  for (const k of [0.2, 0.62]) kiste(m, x - r + 0.03, x + r * 0.55, y + h * k, y + h * k + 0.04, z + 0.012, z + 0.026, EISEN, 'bn'); m.blob(x + r * 0.6, y + h * 0.42, z + 0.03, 0.028, { ...EISEN, nu: 5, nv: 3, noise: 0 });
}
// Mauer mit Tordurchfahrt (Mitte x = 0) nach +z: Pfeiler, Bogenzwickel, Sturz bis y1
function torwand(m, x0, x1, y0, y1, z, r, yk, o = {}) {
  const n = o.segments ?? 8, B = bogenpunkte(0, yk, r, n, o.spitz || 1), st = { c: o.c || S.stone, lay: o.lay ?? LAY.ASHLAR }, top = yk + r * (o.spitz || 1) + 0.12; if (x0 < -r) wand(m, x0, -r, y0, yk, z, { ...st, n: o.n }); if (x1 > r) wand(m, r, x1, y0, yk, z, { ...st, n: o.n });
  vieleck(m, [[r, yk], [x1, yk], [x1, top], [r, top]], z, st); vieleck(m, [[x0, yk], [-r, yk], [-r, top], [x0, top]], z, st); for (let i = 0; i < n; i++) vieleck(m, [B[i + 1], B[i], [B[i][0], top], [B[i + 1][0], top]], z, st); if (y1 > top) wand(m, x0, x1, top, y1, z, { ...st, n: o.n });
}
// Bogensteine im Farbwechsel, leicht vorstehend
function bogensteine(m, r, yk, z, n = 9, t = 0.2, o = {}) {
  const k = o.spitz || 1, B = bogenpunkte(0, yk, r, n, k), R = bogenpunkte(0, yk, r + t, n, (r * k + t) / (r + t)), e = o.e ?? 0.05; for (let i = 0; i < n; i++) { const a = B[i], b = B[i + 1], c = R[i + 1], d = R[i], q = { c: dim(i & 1 ? o.c1 || S.cap : o.c2 || S.warm, 0.96 + 0.1 * m.rnd()), lay: LAY.PLAIN }; q4(m, a[0], a[1], z + e, d[0], d[1], z + e, c[0], c[1], z + e, b[0], b[1], z + e, q); q4(m, d[0], d[1], z + e, d[0], d[1], z, c[0], c[1], z, c[0], c[1], z + e, q); q4(m, b[0], b[1], z + e, b[0], b[1], z, a[0], a[1], z, a[0], a[1], z + e, { ...q, ao: 0.7 }); }
}
// The last tile can slope down or up to the bridge. Its paving comes from the terrain.
export function gateApron(m, z, color) {
  const end = 1.5;
  q4(m, -1, 0.025, end, 1, 0.025, end, 1, 0.025, z, -1, 0.025, z, { c: color, lay: LAY.COBBLE, noAO: true, ao: 0.85 });
}

// Tunnelwaende und Tonnengewoelbe von z0 bis z1, Blick nach innen
function durchfahrt(m, r, yk, z0, z1, o = {}) {
  const st = { c: dim(o.c || S.stone, 0.92), lay: o.lay ?? LAY.ASHLAR, ao: 0.62 };
  // Match the opening and carry the masonry courses across the vault.
  const n = o.segments ?? 8, B = bogenpunkte(0, yk, r, n, o.spitz || 1);
  q4(m, -r, 0, z1, -r, 0, z0, -r, yk, z0, -r, yk, z1, st);
  q4(m, r, 0, z0, r, 0, z1, r, yk, z1, r, yk, z0, st);
  let length = 0;
  for (let i = 0; i < n; i++) {
    const a = B[i], b = B[i + 1];
    q4(m, a[0], a[1], z0, a[0], a[1], z1, b[0], b[1], z1, b[0], b[1], z0,
      { ...st, ao: 0.45, u0: 0, v0: length / LAY_SCALE[st.lay] });
    length += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  q4(m, -r, 0.025, z1, r, 0.025, z1, r, 0.025, z0, -r, 0.025, z0, { c: S.deck, lay: LAY.COBBLE, ao: 0.75, noAO: true });
}
// Fallgatter: Eichenstaebe mit Eisenspitzen, Unterkante im Ursprung, Mitte x = 0
function gatter(k, w, h) {
  const nx = max(3, round(w / 0.19)), ny = max(3, round(h / 0.27)), o = { c: P.oakLight, lay: LAY.TIMBER }; for (let i = 0; i <= nx; i++) { const x = -w / 2 + w * i / nx; stab(k, x, 0.1, 0, x, h, 0, 0.055, o); k.cyl(x, 0, 0, 0.001, 0.036, 0.12, 4, { ...EISEN, skip: 't' }); } for (let i = 0; i <= ny; i++) { const y = 0.2 + (h - 0.24) * i / ny; stab(k, -w / 2 - 0.02, y, 0.025, w / 2 + 0.02, y, 0.025, 0.05, { ...o, c: P.oak }); }
  for (const y of [0.2 + (h - 0.24) / ny, h * 0.62]) stab(k, -w / 2 - 0.02, y, 0.056, w / 2 + 0.02, y, 0.056, 0.03, EISEN);
}

// ---------- 3. Schmuck und Hofleben ----------
// Mauerkrone als Wappenbild: Balken mit drei Zinnen, ungefaerbtes Leinen auf Tuch, Relief auf Stein
function krone(m, x, y, z, s, o) { const f = (a, b, c, d) => q4(m, x + a * s, y + c * s, z, x + b * s, y + c * s, z, x + b * s, y + d * s, z, x + a * s, y + d * s, z, { noAO: true, ...o }); f(-0.5, 0.5, 0, 0.42); for (const q of [-0.375, 0, 0.375]) f(q - 0.13, q + 0.13, 0.42, 0.78); }
// Schild, Banner und Fahne melden, wo ihr Tuch hängt (Oberkante): Dort malt js/render/heraldik.js das Wappen des Bauherrn darauf
const tuch = (m, x, y, z, o, dir = 0) => {
  const e = m.m.elements, c = cos(dir), d = sin(dir); // Fahnen folgen ihrer Laufrichtung: Im Spiegel gebaut (Gerwig, Irmhild) weht das Tuch zur anderen Seite, das Wappen aber bleibt lesbar
  return m.anchor('tuch', x, y, z, { ...o, ry: o.k === 'fahne' ? Math.atan2(e[10] * d - e[2] * c, e[0] * c - e[8] * d) : Math.atan2(e[8], e[10]) + dir });
};
// Wappenschild als Steinrelief
function wappen(m, x, y, z, s, frei) {
  tuch(m, x, y + 0.7 * s, z + 0.062, { k: 'schild', w: 1.47 * s, h: 1.635 * s });
  const F = (k, dy) => [[-0.5 * k, 0.5 * k], [-0.5 * k, -0.08], [-0.36 * k, -0.4 * k], [0, -0.66 * k], [0.36 * k, -0.4 * k], [0.5 * k, -0.08], [0.5 * k, 0.5 * k]].map(([a, b]) => [x + a * s, y + (b + dy) * s]); const A = F(1.16, 0), B = F(1, 0); vieleck(m, A, z + 0.045, { c: S.cap, lay: LAY.PLAIN, noAO: true }); for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length]; q4(m, a[0], a[1], z, b[0], b[1], z, b[0], b[1], z + 0.045, a[0], a[1], z + 0.045, KAPPE); }
  vieleck(m, B, z + 0.052, { c: dim(S.plinth, 1.05), lay: LAY.PLAIN, noAO: true }); krone(m, x, y - 0.18 * s, z + 0.058, 0.62 * s, { c: dim(S.stone, 1.04), lay: LAY.PLAIN });
  if (frei) m.at(x, 0, z, PI, m => vieleck(m, A.map(([a, b]) => [a - x, b]), 0.0, { c: P.wood, lay: LAY.PLANKS }));
}
// haengendes Banner mit Saum, Schwalbenschwanz und Mauerkrone; weht leicht
function banner(m, x, y, z, w = 0.5, h = 1.4, o = {}) {
  if (h > w * 0.8 && h < w * 3.2) tuch(m, x, y, z + (o.ab ?? 0.1) + 0.034, { k: 'banner', w, h }); // auf Meinlohs endlosem Tuch wäre das Wappen in die Länge gezogen
  const top = V(x, y, z).applyMatrix4(m.m).y, n = 5, zz = z + (o.ab ?? 0.1), sway = p => 0.24 * max(0, top - p.y) / h, c = { ...TEAM, lay: LAY.CLOTH, noAO: true, sway }, hell = { c: P.cloth, lay: LAY.CLOTH, noAO: true, sway }; balken(m, x - w / 2 - 0.07, y, zz - 0.005, x + w / 2 + 0.07, y, zz - 0.005, 0.045); for (const s of [-1, 1]) stab(m, x + s * w * 0.42, y, z, x + s * w * 0.42, y, zz, 0.03);
  const st = (a, b, ya, yb, q, dz) => q4(m, a, ya, zz + dz, b, ya, zz + dz, b, yb, zz + dz, a, yb, zz + dz, q); for (let i = 0; i < n; i++) { const a = y - h * (i + 1) / n, b = y - h * i / n; st(x - w / 2, x, a, b, c, 0); st(x, x + w / 2, a, b, c, 0); for (const s of [-1, 1]) { const p = x + s * (w / 2 - 0.055), q = x + s * (w / 2 - 0.02); st(min(p, q), max(p, q), a, b, hell, 0.006); } if (o.frei) q4(m, x + w / 2, a, zz, x - w / 2, a, zz, x - w / 2, b, zz, x + w / 2, b, zz, c); }
  for (const s of [-1, 1]) { const a = V(x, y - h, zz), b = V(x + s * w / 2, y - h - w * 0.4, zz), d = V(x + s * w / 2, y - h, zz); s > 0 ? m.tri3(a, b, d, c) : m.tri3(d, b, a, c); } krone(m, x, y - h * 0.55, zz + 0.03, w * 0.62, { c: P.cloth, lay: LAY.CLOTH, sway: p => sway(p) });
}
// Fahne am Mast; Tuch in Herrschaftsfarbe mit schmalem Streifen aus ungefaerbtem Leinen. o.kreuz: durchgehendes schwarzes Kreuz, das Zeichen des Ordens
export const towerFlag = options => [{ name: 'fahne', when: 'fahne', make: m => fahne(m, 0, 0, 0, 2.4, 1.25, 0.68, options) }];
const KREUZ = { c: lin('#1d1916') };
function fahne(m, x, y, z, mast = 1.8, l = 1.0, h = 0.56, o = {}) {
  l *= 1.4; h *= 1.35; mast += h * 0.3; tuch(m, x, y + mast - 0.05, z, { k: 'fahne', l, h }, o.dir || 0);
  m.cyl(x, y, z, 0.035, 0.022, mast, 6, { c: S.beam, lay: LAY.TIMBER, skip: 't' }); m.blob(x, y + mast + 0.02, z, 0.042, { c: S.beam, lay: LAY.TIMBER, nu: 6, nv: 4, noise: 0 }); const top = y + mast - 0.05, n = 6, O = V(x, 0, z).applyMatrix4(m.m), sway = p => min(1, Math.hypot(p.x - O.x, p.z - O.z) / l), dir = o.dir || 0;
  const clothStart = m.pos.length / 3;
  m.at(x, 0, z, dir, m => { for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, f = t => h * (1 - 0.32 * t), bands = [[0, 0.41, TEAM], [0.41, 0.59, { c: P.cloth }], [0.59, 1, TEAM]]; for (const [u, v, c] of o.kreuz ? (i === 2 ? [[0, 1, KREUZ]] : [[0, 0.41, TEAM], [0.41, 0.59, KREUZ], [0.59, 1, TEAM]]) : o.einfach ? [[0, 1, TEAM]] : bands) { const q = { ...c, lay: LAY.CLOTH, noAO: true, sway }, Y = (t, k) => top - h / 2 + f(t) * (k - 0.5), A = [a * l, Y(a, u)], B = [b * l, Y(b, u)], C = [b * l, Y(b, v)], D = [a * l, Y(a, v)]; q4(m, ...A, 0, ...B, 0, ...C, 0, ...D, 0, q); q4(m, ...B, 0, ...A, 0, ...D, 0, ...C, 0, q); } } });
  const anchors = m._flagAnchors ||= new Map();
  for (let i = clothStart; i < m.pos.length / 3; i += 3) anchors.set(i, m.anchors.tuch.at(-1));
}
// Wandfackel mit Glut und Ankerpunkt
function fackel(m, x, y, z) { stab(m, x, y, z, x, y - 0.02, z + 0.12, 0.03, EISEN); m.push(); m.move(x, y - 0.1, z + 0.12); m.rotX(0.22); m.cyl(0, 0, 0, 0.022, 0.034, 0.3, 6, { c: P.oakLight, lay: LAY.TIMBER, skip: 't' }); m.cyl(0, 0.26, 0, 0.034, 0.055, 0.09, 6, { ...EISEN, skip: 't' }); m.blob(0, 0.36, 0, 0.05, { ...GLUT, c: [0.075, 0.011, 0.001], nu: 5, nv: 3, noise: 0.3, sq: 1.3 }); m.pop(); m.anchor('torch', x, y + 0.32, z + 0.2, { s: 0.24 }); }
// Efeu an einer Wand nach +z: Ranken klettern vom Boden hoch, die Blaetter haengen mit der Spitze nach unten
// hs, a: Hoehe und Anlauf des Sockels, dem die Ranken folgen
function efeu(m, x0, x1, y0, h, z, n = 40, hs = 0, a0 = 0) {
  const w = x1 - x0, fz = y => (y < hs ? (a0 - 0.03) * (1 - y / hs) : 0), k = max(2, round(max(w / 0.42, n / 26))), je = round(n * 1.25 / k); for (let j = 0; j < k; j++) {
    const xs = x0 + w * (j + 0.2 + 0.6 * m.rnd()) / k, H = h * (0.42 + 0.58 * m.rnd()) * sin(PI * min(0.9, max(0.12, (xs - x0) / w))) ** 0.6, f = m.rnd() * 6.3, A = 0.05 + 0.09 * m.rnd(), X = t => min(x1, max(x0, xs + A * sin(f + t * H * 2.4) + 0.12 * (t - 0.5) * sin(f))), e = y => z + 0.012 + fz(y);
    for (let q = 0; q < 5; q++) { const a = q / 5, b = (q + 1) / 5, l = 0.016 * (1.1 - a), u = 0.016 * (1.1 - b); const ya = y0 + H * a, yb = y0 + H * b; q4(m, X(a) - l, ya, e(ya), X(a) + l, ya, e(ya), X(b) + u, yb, e(yb), X(b) - u, yb, e(yb), { c: lin('#4f4334'), lay: LAY.BARK, noAO: true }); }
    for (let i = 0; i < je; i++) { const t = min(1, ((i + m.rnd()) / je) ** 1.12), s = i & 1 ? 1 : -1, x = X(t) + s * (0.02 + 0.11 * m.rnd()) * (1.2 - 0.6 * t), y = y0 + 0.04 + H * t, r = (0.085 + 0.055 * m.rnd()) * (1.1 - 0.35 * t), g = -1.57 + s * 0.5 + 1.1 * (m.rnd() - 0.5), c = cos(g) * r, v = sin(g) * r, o = z + 0.02 + 0.045 * m.rnd() + fz(max(0, y - r * 0.6)), l = m.rnd();
      q4(m, x - c * 0.7, y - v * 0.7, o + 0.03, x + v * 0.8 + c * 0.1, y - c * 0.8 + v * 0.1, o + 0.012, x + c * 1.25, y + v * 1.25, o + 0.05, x - v * 0.8 + c * 0.1, y + c * 0.8 + v * 0.1, o, { c: dim(l > 0.45 ? P.leaf : P.leafDark, (0.78 + 0.45 * l) * (0.88 + 0.25 * t)), lay: LAY.LEAF, noAO: true }); }
  }
}
const steinhaufen = (m, x, y, z, r = 0.075, n = 10) => { let i = 0; for (let k = 3; k > 0 && i < n; k--) for (let a = 0; a < k; a++) for (let b = 0; b < k && i < n; b++, i++) m.blob(x + (a - (k - 1) / 2) * r * 1.95, y + r * 0.92 + (3 - k) * r * 1.5, z + (b - (k - 1) / 2) * r * 1.95, r, { c: dim(S.cap, 0.85 + 0.25 * m.rnd()), lay: LAY.PLAIN, nu: 6, nv: 4, noise: 0.1 }); };
const bank = (m, x, z, w, ry = 0, y = 0) => m.at(x, y, z, ry, m => { m.box(0, 0.2, 0, w, 0.05, 0.2, { c: P.woodPale, lay: LAY.PLANKS, skip: '.' }); for (const s of [-1, 1]) m.box(s * w * 0.36, 0, 0, 0.06, 0.2, 0.16, { c: P.wood }); });
// Speere und Schilde an der Wand
const staender = (m, x, y, z, ry = 0) => m.at(x, y, z, ry, m => { balken(m, -0.34, 0.5, 0, 0.34, 0.5, 0, 0.05); for (const s of [-1, 1]) stab(m, s * 0.32, 0, 0, s * 0.32, 0.55, 0, 0.05); for (let i = 0; i < 4; i++) { const u = -0.24 + i * 0.16; stab(m, u, -0.02, 0.12, u + 0.02, 1.02, -0.06, 0.022, { c: P.woodPale }); m.cone(u + 0.02, 1.0, -0.06, 0.026, 0.14, 4, EISEN); } });
const rundschild = (m, x, y, z, r = 0.17) => { m.push(); m.move(x, y, z); m.rotX(PI / 2 - 0.12); m.cyl(0, 0, 0, r, r * 0.92, 0.03, 10, { c: P.leather, lay: LAY.PLANKS, topO: { c: P.tool, lay: LAY.PLANKS } }); m.cyl(0, 0.028, 0, r * 0.3, r * 0.12, 0.05, 7, { ...EISEN }); m.pop(); };
// flacher Bohlenbelag aus einzelnen Brettern quer zu x
function bohlen(m, x0, x1, y, z0, z1, th = 0.06, br = 0.24, o = {}) { const n = max(1, round((x1 - x0) / br)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const a = x0 + i * w, r = m.rnd(), c = dim(r > 0.68 ? S.boardGrey : S.board, 0.84 + 0.3 * m.rnd()), e = 0.03 * m.rnd() * (o.ruhig ? 0 : 1); kiste(m, a + 0.008, a + w - 0.008, y - th, y + 0.008 * r, z0 + e, z1 - e, { c, lay: LAY.PLANKS, rotUV: true, topO: { c } }, o.skip ?? 'b'); } }

// Leiter mit Holmen und Sprossen; w = Breite, quer zur Richtung in der xz-Ebene
function leiter(m, ax, ay, az, bx, by, bz, w = 0.36, o = {}) {
  const c = { c: o.c || P.woodPale, lay: LAY.TIMBER }, L = Math.hypot(bx - ax, by - ay, bz - az), q = Math.hypot(bx - ax, bz - az), nx = q > 1e-3 ? (bz - az) / q * w / 2 : w / 2, nz = q > 1e-3 ? -(bx - ax) / q * w / 2 : 0; for (const s of [-1, 1]) balken(m, ax + nx * s, ay, az + nz * s, bx + nx * s, by, bz + nz * s, 0.055, c);
  for (let i = 1, n = round(L / 0.27); i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; stab(m, x - nx, y, z - nz, x + nx, y, z + nz, 0.036, c); }
}

// ---------- 4. Tuerme ----------
// Portal vor dem schraegen Sockel: Gewaendeblock mit Bogentuer, Stufe und kleinem Vordach
function turmtuer(m, z, a, o = {}) {
  const x = o.x || 0, v = z + a + 0.03, h = o.h || 1.2; kiste(m, x - 0.44, x + 0.44, 0, h, z - 0.02, v, { c: dim(S.stone, 1.04), lay: LAY.ASHLAR }, 'bnt'); bogentuer(m, x, 0.09, v, 0.52, h - 0.21); kiste(m, x - 0.44, x + 0.44, 0, 0.09, v, v + 0.15, KAPPE, 'bn');
  m.lean(x, h - 0.02, (z + v) / 2 + 0.02, 0.9, v - z + 0.04, 0.2, { c: o.dach || P.slate, lay: o.dl ?? LAY.SLATE, ov: 0.09, sides: { c: S.stone, lay: LAY.ASHLAR } });
}
const deckel = (m, x, y, z) => { kiste(m, x - 0.31, x + 0.31, y, y + 0.035, z - 0.31, z + 0.31, HOLZ); for (const s of [-1, 1]) kiste(m, x + s * 0.18 - 0.025, x + s * 0.18 + 0.025, y + 0.035, y + 0.05, z - 0.29, z + 0.29, EISEN); kiste(m, x - 0.05, x + 0.05, y + 0.035, y + 0.065, z + 0.17, z + 0.22, EISEN); };
// Schaft mit Kragsteinen und Wehrplatte. h halbe Breite, hs Sockelhoehe, a Anlauf, ue Ueberstand, n Zinnenluecken je Seite
function schaft(m, h, T, hs, a, ue, n, o = {}) {
  const yk = T - 0.94, yp = T - 0.42, H = h + ue; sockel(m, h, h, hs, a); mauer4(m, h, h, hs + 0.05, yp, { rand: 0.36, hoch: yk - 0.05, ...o.wand }); eckquader(m, h, h, hs + 0.08, yk); kragsteine(m, h, h, yk, yp, ue - 0.02, 0.41);
  m.box(0, yp, 0, H * 2, 0.42, H * 2, { c: S.stone, lay: LAY.ASHLAR, skip: '.', topO: { c: S.deck } }); gurt(m, H - 0.01, H - 0.01, yp + 0.24, 0.085, 0.045); zinnenkranz(m, H, H, n, n, T, o);
}
function turret(m, v) {
  const h = 1.2, T = 4.6; schaft(m, h, T, 0.62, 0.14, 0.32, 3, { laden: v ? (r, k) => k === 1 : (r, k) => !(r & 1) && k !== 1 }); gurt(m, h, h, 2.32, 0.1, 0.05);
  seiten(m, (m, r) => { if (r) { spalt(m, 0, 1.25, h); if (!v || !(r & 1)) spalt(m, 0, 2.75, h, 0.45); } else { spalt(m, -0.66, 1.3, h, 0.46); bogenfenster(m, 0.1, 2.68, h, 0.32, 0.66, { laden: true }); } }); turmtuer(m, h, 0.14, { x: 0.28, dach: P.shingle, dl: LAY.SHINGLE }); deckel(m, -0.52, T, -0.52);
  m.at(0, 0, 0, v ? PI : PI / 2, m => efeu(m, -1.12, 0.7, 0.02, 2.6, h + BO, 48, 0.62, 0.14)); m.barrel(1.05, T, -1.16, 0.12, 0.3); verwittern(m);
}
function towerSq(m, v) {
  const h = 1.66, T = 5.8; schaft(m, h, T, 0.85, 0.2, 0.39, 4, { laden: (r, k) => (k + r) % 3 === 1 }); gurt(m, h, h, 2.95, 0.12, 0.055);
  seiten(m, (m, r) => { spalt(m, -0.85, 1.65, h); spalt(m, 0.85, 1.65, h); for (const s of [-1, 1]) bogenfenster(m, s * 0.78, 3.4, h, 0.32, 0.74, { laden: r === 0 }); if (!r) bogenfenster(m, 0, 3.55, h, 0.26, 0.6); }); turmtuer(m, h, 0.2);
  wappen(m, 0, 2.2, h, 0.66); m.anchor('fahne', -1.74, T, -1.74); m.anchor('mount', 0, T, 0);
  // Aborterker: jemand muss ja
  m.at(0, 0, 0, PI, m => m.at(0.98, 0, h, 0, m => { kiste(m, -0.27, 0.27, 2.02, 2.8, 0, 0.36, { c: S.board, lay: LAY.PLANKS }, 'n'); for (const s of [-1, 1]) stab(m, s * 0.21, 1.68, 0, s * 0.21, 2.03, 0.3, 0.06); m.lean(0, 2.8, 0.18, 0.54, 0.36, 0.2, { c: P.shingle, lay: LAY.SHINGLE, ov: 0.06, sides: HOLZ }); q4(m, -0.05, 2.32, 0.366, 0.05, 2.32, 0.366, 0.05, 2.5, 0.366, -0.05, 2.5, 0.366, { c: P.dark, noAO: true }); }));
  deckel(m, -1.05, T, 1.05); m.barrel(1.6, T, -1.66, 0.12, 0.31); steinhaufen(m, -1.62, T, 1.66, 0.07, 9); for (const s of [-1, 1]) fackel(m, s * 0.62, 1.2, h + 0.02); m.at(0, 0, 0, PI / 2, m => efeu(m, -1.6, 0.9, 0.02, 3.3, h + BO, 72, 0.85, 0.2)); verwittern(m);
}
// umlaufende Kragsteine unter einer runden Platte
const kragkranz = (m, cx, cz, r, y0, y1, k, a0, a1, n) => { for (let i = 0; i < n; i++) m.at(cx, 0, cz, a0 + (a1 - a0) * (i + 0.5) / n, m => { const w = 0.08, d = r - 0.02, t = 0.13, q = { c: dim(S.cap, 0.9 + 0.16 * m.rnd()), lay: LAY.PLAIN }, s = { ...q, ao: 0.8 }; q4(m, -w, y0, d, w, y0, d, w, y1 - t, d + k, -w, y1 - t, d + k, { ...q, ao: 0.75 }); q4(m, -w, y1 - t, d + k, w, y1 - t, d + k, w, y1, d + k, -w, y1, d + k, q); q4(m, -w, y0, d, -w, y1 - t, d + k, -w, y1, d + k, -w, y1, d, s); q4(m, w, y0, d, w, y1, d, w, y1, d + k, w, y1 - t, d + k, s); }); };
// vorstehende Quader auf einer Rundung
// aus: [[Winkel, y0, y1], …] Fenster, denen die Quader ausweichen
const rundbossen = (m, cx, cz, r, a0, a1, y0, y1, n, c = S.stone, aus = []) => { for (let i = 0; i < n; i++) { const t = a0 + (a1 - a0) * m.rnd(); m.at(cx, 0, cz, t, m => { const y = y0 + (y1 - y0) * m.rnd(), w = 0.26 + 0.14 * m.rnd(); if (aus.some(([a, u, v]) => abs(((t - a + 9 * PI) % (2 * PI)) - PI) * r < 0.42 && y + 0.3 > u && y < v)) return; kiste(m, -w / 2, w / 2, y, y + 0.25, r - 0.05, r + 0.022, { c: dim(ton(c, m.rnd()), 0.92 + 0.2 * m.rnd()), lay: LAY.PLAIN }, 'bn'); }); } };
function towerRd(m, v) {
  const r = 1.66, T = 6.0, n = 24, A = { lay: LAY.ASHLAR, c: S.stone, skip: 't' }, R = 2.1; m.cyl(0, 0, 0, r + 0.24, r + 0.06, 0.95, n, { c: S.plinth, lay: LAY.RUBBLE, skip: 't' }); m.cyl(0, 0.95, 0, r + 0.06, r, 0.07, n, { c: dim(S.cap, 1.1), lay: LAY.PLAIN, skip: 't' });
  m.cyl(0, 1.02, 0, r, r, 2.0, n, A); m.cyl(0, 3.02, 0, r + 0.055, r + 0.055, 0.13, n, { ...KAPPE, bottom: true }); m.cyl(0, 3.15, 0, r, r, 2.4, n, A); rundbossen(m, 0, 0, r, 0, 6.283, 1.15, 2.7, 18); rundbossen(m, 0, 0, r, 0, 6.283, 3.25, 4.22, 20, S.stone, [0, 1, 2, 3].map(i => [i * PI / 2, 3.2, 4.25]));
  kragkranz(m, 0, 0, r, 5.0, 5.54, 0.42, 0, 2 * PI, 22); m.cyl(0, 5.54, 0, R, R, 0.46, n, { c: S.stone, lay: LAY.ASHLAR, bottom: true, topO: { c: S.deck } }); m.cyl(0, 5.79, 0, R + 0.045, R + 0.045, 0.085, n, { ...KAPPE, bottom: true });
  zinnenbogen(m, 0, 0, R + 0.02, 0, 2 * PI, 12, T, { seg: 24, ph: 0, w: 0.56 });
  for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => { if (i) spalt(m, 0, 1.7, r - 0.01); bogenfenster(m, 0, 3.36, r - 0.03, 0.32, 0.78, { laden: true }); }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i + 0.5) * PI / 2, m => { spalt(m, 0, 1.4 + 0.4 * (i & 1), r - 0.01); if (i & 1) spalt(m, 0, 3.5, r - 0.01); });
  turmtuer(m, r - 0.04, 0.26); wappen(m, 0, 2.2, r, 0.6); m.anchor('fahne', 0, T, -1.76); m.anchor('mount', 0, T, 0); deckel(m, 1.2, T, -0.1);
  for (let k = 0; k < 6; k++) m.at(0, 0, 0, 1.9 + k * 0.22, m => efeu(m, -0.2, 0.2, 0.02, 1.7 + 1.7 * sin((k + 0.5) / 6 * PI), r + 0.05, 16, 0.95, 0.24)); for (const s of [-1, 1]) m.at(0, 0, 0, s * 0.42, m => fackel(m, 0, 1.25, r - 0.02)); m.barrel(-1.36, T, 1.15, 0.12, 0.3); steinhaufen(m, -1.6, T, -0.7, 0.07, 6); verwittern(m);
}
// Grosse Bastion: Mauerblock mit vier runden Eckbastionen
function towerGr(m) {
  const h = 2.5, T = 7.2, R = 0.94, D = 2.05, H = 1.15, HP = 3.12, yp = 6.7; sockel(m, h, h, H, 0.26); mauer4(m, h, h, H + 0.05, yp, { rand: 1.05, hoch: 5.4, n: 13 });
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
    const w = Math.atan2(sz, sx), O = { a0: w - 2.3, a1: w + 2.3 }, cx = sx * D, cz = sz * D, ry = Math.atan2(sx, sz); m.cyl(cx, 0, cz, R + 0.26, R + 0.06, H, 11, { c: S.plinth, lay: LAY.RUBBLE, skip: 't', ...O }); m.cyl(cx, H, cz, R + 0.06, R, 0.07, 11, { c: dim(S.cap, 1.1), lay: LAY.PLAIN, skip: 't', ...O }); m.cyl(cx, H + 0.07, cz, R, R, 5.0, 11, { c: S.stone, lay: LAY.ASHLAR, skip: 't', ...O });
    m.cyl(cx, 3.35, cz, R + 0.055, R + 0.055, 0.13, 11, { ...KAPPE, bottom: true, ...O }); m.cyl(cx, 6.2, cz, R, 1.12, 0.5, 11, { ...KAPPE, skip: 't', ...O }); rundbossen(m, cx, cz, R, ry - 1.7, ry + 1.7, 1.4, 5.0, 10);
    m.at(cx, 0, cz, ry, m => { spalt(m, 0, 1.75, R - 0.01, 0.6); spalt(m, 0, 4.1, R - 0.01, 0.6); });
  }
  kragsteine(m, h, h, 6.12, yp, HP - h - 0.03, 0.44, { L: 1.24 }); m.box(0, yp, 0, HP * 2, T - yp, HP * 2, { c: S.stone, lay: LAY.ASHLAR, skip: '.', topO: { c: S.deck } }); gurt(m, HP - 0.01, HP - 0.01, yp + 0.29, 0.09, 0.045); zinnenkranz(m, HP, HP, 6, 6, T, { laden: (r, k) => k === 1 || k === 4 });
  seiten(m, (m, r) => {
    kiste(m, -1.22, 1.22, 3.35, 3.48, h - 0.02, h + 0.055, KAPPE, 'n'); // Blendbogen zwischen den Rundungen
    m.at(0, 0, h - 0.01, 0, m => bogensteine(m, 0.86, 4.42, 0, 11, 0.17, { spitz: 0.95, e: 0.09 })); for (const s of [-1, 1]) kiste(m, s * 0.945 - 0.085, s * 0.945 + 0.085, 3.48, 4.42, h - 0.02, h + 0.08, KAPPE, 'btn');
    if (r & 1) { for (const s of [-1, 1]) spalt(m, s * 0.62, 1.75, h, 0.6); spalt(m, 0, 3.8, h, 0.66); } else { biforium(m, 0, 3.74, h, 0.78, 1.0, { laden: true }); if (r) for (const s of [-1, 1]) spalt(m, s * 0.6, 1.75, h, 0.6); }
  }); turmtuer(m, h, 0.26, { h: 1.32 }); wappen(m, 0, 2.55, h, 0.86); for (const s of [-1, 1]) fackel(m, s * 0.68, 1.5, h + 0.02); m.anchor('fahne', -2.76, T, -2.76);
  m.anchor('mount', 0, T, 0); deckel(m, -1.5, T, 1.5); m.barrel(2.02, T, -2.74, 0.13, 0.33); m.barrel(1.72, T, -2.78, 0.11, 0.28); steinhaufen(m, -2.0, T, -2.72, 0.08, 10); steinhaufen(m, 2.74, T, 0.02, 0.08, 9); m.at(0, 0, 0, PI, m => efeu(m, -1.2, 1.2, 0.02, 3.6, h + BO, 80, 1.15, 0.26)); m.at(-D, 0, -D, -2.0, m => efeu(m, -0.25, 0.25, 0.02, 2.9, R + 0.05, 28, 1.15, 0.26)); verwittern(m);
}
// Holzausguck auf gespreizten Beinen, oben offen. art 'dach': ohne Fahne, tuerme.js setzt ein Zeltdach darauf
function lookout(m, v, l, bw, art) {
  const T = 5.2, H = { c: P.oakLight, lay: LAY.TIMBER }, p = y => 0.92 - 0.2 * y / T, Y = [0.3, 2.02, 3.55, 5.0]; for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { m.blob(a * 0.92, 0, b * 0.92, 0.2, { c: P.rubble, lay: LAY.ROCK, half: true, nu: 7, nv: 3, sq: 0.8 }); balken(m, a * p(0), 0, b * p(0), a * p(5.08), 5.08, b * p(5.08), 0.15, H); }
  seiten(m, (m, r) => { for (let i = 0; i < 3; i++) { const a = p(Y[i]), b = p(Y[i + 1]); stab(m, -b, Y[i + 1] - 0.06, b, b, Y[i + 1] - 0.06, b, 0.1, H); if (i !== 1 || r & 1) stab(m, -a, Y[i], a + 0.03, b, Y[i + 1] - 0.1, b + 0.03, 0.075, BALKEN); if (i !== 1 || !(r & 1)) stab(m, a, Y[i], a - 0.03, -b, Y[i + 1] - 0.1, b - 0.03, 0.075, BALKEN); } });
  bohlen(m, -0.8, 0.8, 2.06, -0.8, 0.8, 0.05, 0.27); for (const s of [-1, 1]) balken(m, -1.06, 5.03, s * 0.62, 1.06, 5.03, s * 0.62, 0.12, H); bohlen(m, -1.06, 1.06, T, -1.06, 1.06, 0.07, 0.24); leiter(m, 0.42, 0, 1.12, 0.42, 2.35, 0.86); leiter(m, -0.35, 2.06, 0.42, -0.35, 5.16, 0.24, 0.32);
  // Brustwehr aus einzelnen, nach aussen geneigten Brettern; Luecken in Kachelmitte
  seiten(m, (m, r) => { const n = 9, w = 2.12 / n; for (let i = 0; i < n; i++) { const x = -1.06 + (i + 0.5) * w, hoch = i < 2 || i > 6 || (i > 2 && i < 6), k = m.rnd(); m.push(); m.move(x, T - 0.2, 1.03); m.rotX(0.16); m.box(0, 0, 0, w - 0.012, (hoch ? 0.98 : 0.6) + 0.05 * k, 0.045, { c: dim(k > 0.7 ? S.boardGrey : S.board, 0.85 + 0.3 * m.rnd()), lay: LAY.PLANKS, skip: 'b' }); m.pop(); } stab(m, -1.1, T + 0.2, 1.04, 1.1, T + 0.2, 1.04, 0.06, H); m.push(); m.move(0, T + 0.3, 1.13); m.rotX(0.16); rundschild(m, 0, 0, 0.02, 0.2); m.pop(); });
  if (art !== 'dach') fahne(m, -0.86, T, -0.86, 2.2, 1.1, 0.6); // Loescheimer (vorsorglich), Brennholz, Fass
  for (const [x, y, z] of [[-0.72, 0, 1.05], [0.72, 1.15, 0.98]]) { m.cyl(x, y, z, 0.075, 0.1, 0.19, 8, { c: P.wood, lay: LAY.PLANKS, topO: { c: lin('#3b5866') } }); m.cyl(x, y + 0.1, z, 0.096, 0.1, 0.025, 8, { ...EISEN, skip: 't' }); } stab(m, 0.72, 1.36, 0.98, 0.72, 1.5, 0.86, 0.02, { c: P.linen }); m.logs(-0.1, 0, -0.35, 0.8, 3, { r: 0.075 }); m.barrel(-0.55, 0, -0.5); m.sack(-0.5, 0, 0.1, 0.14);
}

// ---------- 5. Tore, Bruecke, Treppe ----------
// angespitzter Stamm (15 Dreiecke), Farben wie die Palisade in walls.js
function stamm(m, x, z, y0, y1, r = 0.095, o = {}) { const k = m.rnd(), c = dim(k > 0.55 ? lin('#7b7264') : lin('#74644e'), 0.84 + 0.3 * m.rnd()), sp = o.sp ?? 0.22; m.cyl(x, y0, z, r, r * 0.94, y1 - y0 - sp, o.seg || 6, { c, lay: LAY.TIMBER, skip: 't' }); if (sp) m.cone(x, y1 - sp, z, r * 0.95, sp, o.seg || 6, { c: lin('#a08f70'), lay: LAY.TIMBER }); else m.cyl(x, y1 - 0.002, z, r * 0.94, r * 0.94, 0.002, 6, { c: lin('#a08f70'), lay: LAY.TIMBER }); }
function torfluegel(k, w, h, s) { // Scharnier im Ursprung, geschlossen nach s·x; Bohlen, Querriegel, Strebe, Baender
  const o = { c: P.wood, lay: LAY.PLANKS }, n = 3; for (let i = 0; i < n; i++) { const a = s * w * i / n, b = s * w * (i + 1) / n, r = k.rnd(); kiste(k, min(a, b) + 0.005, max(a, b) - 0.005, 0.05, h - 0.07 * r, -0.035, 0.035, { ...o, c: dim(o.c, 0.88 + 0.26 * r) }, ''); } for (const y of [0.32, h * 0.76]) { balken(k, 0, y, -0.055, s * w, y, -0.055, 0.09, { c: P.oak, tw: 0.05 }); kiste(k, min(0, s * w * 0.86), max(0, s * w * 0.86), y - 0.03, y + 0.03, 0.035, 0.052, EISEN, 'n'); } stab(k, s * 0.03, 0.36, -0.05, s * (w - 0.04), h * 0.74, -0.05, 0.075, { c: P.oak });
}
function gateWood(m, v) {
  const T = 2.6, H = { c: P.oakLight, lay: LAY.TIMBER }; for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) stamm(m, s * (0.76 + i * 0.176), 0, 0, T - 0.05, 0.092, { sp: 0 }); for (const [x, z] of [[0.61, 0.36], [0.61, -0.36], [1.42, 0.36], [1.42, -0.36]]) balken(m, s * x, 0, z, s * x, T - 0.07, z, x < 1 ? 0.18 : 0.13, H); for (const y of [0.75, 1.75]) balken(m, s * 0.62, y, -0.13, s * 1.5, y, -0.13, 0.08, BALKEN); stab(m, s * 0.66, 1.75, 0.4, s * 0.2, 2.28, 0.4, 0.09, H); m.anchor(s < 0 ? 'fluegelL' : 'fluegelR', s * 0.51, 0, 0); for (const z of [0.33, -0.33]) m.blob(s * 0.61, 0, z, 0.17, { c: P.rubble, lay: LAY.ROCK, half: true, nu: 6, nv: 3, sq: 0.8 }); }
  for (const z of [0.36, -0.36]) balken(m, -1.52, T - 0.14, z, 1.52, T - 0.14, z, 0.14, H); balken(m, -0.72, 2.24, 0.38, 0.72, 2.24, 0.38, 0.16, H); bohlen(m, -1.52, 1.52, T, -0.5, 0.5, 0.07, 0.23);
  { const n = 15, w = 3.04 / n; for (let i = 0; i < n; i++) { const x = -1.52 + (i + 0.5) * w, hoch = abs(((x + 1.5) % 1 + 1) % 1 - 0.5) > 0.24, k = m.rnd(); m.push(); m.move(x, T - 0.24, 0.47); m.rotX(0.13); m.box(0, 0, 0, w - 0.012, (hoch ? 1.0 : 0.6) + 0.06 * k, 0.05, { c: dim(k > 0.7 ? S.boardGrey : S.board, 0.85 + 0.3 * m.rnd()), lay: LAY.PLANKS, skip: 'b' }); m.pop(); } } stab(m, -1.54, T + 0.18, 0.5, 1.54, T + 0.18, 0.5, 0.06, H); // Brustwehr
  for (const s of [-1, 1]) { m.push(); m.move(s * 0.5, T + 0.3, 0.6); m.rotX(0.13); rundschild(m, 0, 0, 0, 0.2); m.pop(); stab(m, s * 1.5, T + 0.42, -0.46, s * 1.5, T + 0.42, 0.46, 0.055, H); balken(m, s * 1.5, T, -0.46, s * 1.5, T + 0.5, -0.46, 0.08, H); } balken(m, -0.6, T, -0.46, -0.6, T + 0.5, -0.46, 0.08, H); stab(m, -0.6, T + 0.42, -0.46, 1.5, T + 0.42, -0.46, 0.055, H); leiter(m, -1.05, 0, -0.86, -1.05, T + 0.35, -0.5, 0.4);
  fahne(m, -1.44, T, 0.36, 1.9, 0.85, 0.48); wappen(m, 0, 2.27, 0.46, 0.36, 1); m.logs(1.05, 0, -0.38, 0.6, 2, { r: 0.07 });
}
// Sockelstueck neben einer Durchfahrt; l/r: Ecke mit Gehrung, sonst glatter Schnitt
function sockelstueck(m, x0, x1, h, a, z, l, r, o = {}) { const c = { c: o.c || S.plinth, lay: LAY.RUBBLE }, e = 0.045, la = l ? a : 0, ra = r ? a : 0, le = l ? e : 0, re = r ? e : 0; q4(m, x0 - la, 0, z + a, x1 + ra, 0, z + a, x1 + re, h, z + e, x0 - le, h, z + e, c); q4(m, x0 - le, h, z + e, x1 + re, h, z + e, x1, h + 0.05, z, x0, h + 0.05, z, { c: dim(S.cap, 1.1), lay: LAY.PLAIN }); if (!r) q4(m, x1, 0, z + a, x1, 0, z, x1, h, z, x1, h, z + e, c); if (!l) q4(m, x0, 0, z, x0, 0, z + a, x0, h, z + e, x0, h, z, c); }
function gate1(m, v) {
  const segments = 9, hx = 1.38, hz = 1.28, T = 4.4, r = 0.5, yk = 1.62, sp = 1.12, hs = 0.6, a = 0.12, yp = 4.0, HX = 1.53, HZ = 1.5; sockel(m, hx, hz, hs, a, { ohne: [0, 2] }); mauer4(m, hx, hz, hs + 0.05, yp, { rand: 0.34, hoch: 3.3, ohne: [0, 2], n: 7 });
  for (const q of [0, 2]) m.at(0, 0, 0, q * PI / 2, m => { sockelstueck(m, -hx, -r, hs, a, hz, true, false); sockelstueck(m, r, hx, hs, a, hz, false, true); torwand(m, -hx, hx, 0, yp, hz, r, yk, { segments, spitz: sp, n: 2 }); m.at(0, 0, hz, 0, m => bogensteine(m, r, yk, 0, segments, 0.21, { spitz: sp, e: 0.06 })); for (const s of [-1, 1]) kiste(m, s * 0.6 - 0.12, s * 0.6 + 0.12, yk - 0.1, yk, hz, hz + 0.1, KAPPE, 'n'); });
  durchfahrt(m, r, yk, -hz, hz, { segments, spitz: sp }); eckquader(m, hx, hz, hs + 0.08, 3.38); kragsteine(m, hx, hz, 3.44, yp, 0.18, 0.4); m.box(0, yp, 0, HX * 2, T - yp, HZ * 2, { c: S.stone, lay: LAY.ASHLAR, skip: '.', topO: { c: S.deck } }); gurt(m, HX - 0.01, HZ - 0.01, yp + 0.2, 0.085, 0.045); zinnenkranz(m, HX, HZ, 3, 3, T, { ohne: [2], laden: (r, k) => !r && k === 1 });
  kiste(m, -HX, HX, T, T + BR, -HZ, -HZ + ZD, { c: S.stone, lay: LAY.ASHLAR }); kiste(m, -HX - 0.02, HX + 0.02, T + BR, T + BR + 0.06, -HZ - 0.03, -HZ + ZD + 0.03, KAPPE, ''); // hinten niedrige Bruestung
  banner(m, 0, 3.4, hz, 0.62, 0.74, { ab: 0.13 }); for (const s of [-1, 1]) fackel(m, s * 0.9, 1.05, hz + 0.02); seiten(m, m => { bogenfenster(m, -0.5, 2.3, hx, 0.28, 0.62, { laden: true }); bogenfenster(m, 0.5, 2.3, hx, 0.28, 0.62, { laden: true }); spalt(m, 0, 1.15, hx); bogentuer(m, 0, 3.22, hx + 0.015, 0.54, 1.02); }, [1, 3]);
  // Waechterstube aus Fachwerk ueber der Hofseite
  m.at(0, 0, 0, PI, m => m.at(0, 0, hz, 0, m => { for (const s of [-0.62, 0, 0.62]) stab(m, s, 2.42, -0.02, s, 2.74, 0.22, 0.09); kiste(m, -0.78, 0.78, 2.7, 3.42, 0, 0.27, { c: P.plaster, lay: LAY.PLASTER }, 'nt'); for (const y of [2.74, 3.06, 3.4]) stab(m, -0.8, y, 0.28, 0.8, y, 0.28, 0.07); for (const x of [-0.78, -0.3, 0.3, 0.78]) stab(m, x, 2.7, 0.285, x, 3.42, 0.285, 0.07); m.window(0, 2.88, 0.27, 0.34, 0.36, { shut: true, sc: LADEN.c }); for (const s of [-1, 1]) stab(m, s * 0.74, 2.76, 0.28, s * 0.34, 3.06, 0.28, 0.055); m.lean(0, 3.42, 0.14, 1.56, 0.3, 0.3, { c: P.tile, lay: LAY.TILE, ov: 0.1, sides: { c: P.plaster, lay: LAY.PLASTER } }); }));
  m.anchor('gatter', 0, 1.78, hz - 0.26); fahne(m, -1.22, T, 1.12, 2.1, 1.1, 0.6); deckel(m, 0.95, T, -0.75); m.barrel(-1.3, T, -1.1, 0.12, 0.3); steinhaufen(m, -0.98, T, 1.2, 0.065, 6); m.at(0, 0, 0, PI / 2, m => efeu(m, -1.25, 0.4, 0.02, 1.9, hx + BO, 34, 0.6, 0.12)); verwittern(m);
}
// Grosses Torhaus: zwei Rundtuerme vorn, Tordurchfahrt x -1..1, Wehrplatte ueber allem. Der linke Turm ist sichtlich aelter
function gate2(m) {
  const segments = 13, hx = 2.84, zb = -2.28, zt = 1.35, zf = 1.02, T = 5.6, yp = 5.14, cx = 1.93, R = 0.93, r = 0.95, yk = 1.62, sp = 0.98, hs = 0.75, a = 0.14, alt = P.rubble, RP = 1.13, tief = (zt - zb) / 2, zm = (zt + zb) / 2;
  // Rueckseite mit Durchfahrt, Seitenwaende
  m.at(0, 0, 0, PI, m => { sockelstueck(m, -hx, -r, hs, a, -zb, true, false); sockelstueck(m, r, hx, hs, a, -zb, false, true); torwand(m, -hx, hx, 0, yp, -zb, r, yk, { segments, spitz: sp, n: 6 }); m.at(0, 0, -zb, 0, m => bogensteine(m, r, yk, 0, segments, 0.24, { spitz: sp, e: 0.07 })); kiste(m, -hx, hx, 3.18, 3.3, -zb - 0.02, -zb + 0.055, KAPPE, 'n'); for (const x of [-1.95, 0, 1.95]) biforium(m, x, 3.62, -zb, 0.66, 0.88, { laden: true }); for (const s of [-1, 1]) { fackel(m, s * 1.42, 1.35, -zb + 0.02); } bogentuer(m, 2.05, 0.02, -zb + a - 0.02, 0.5, 0.96); });
  for (const s of [-1, 1]) m.at(0, 0, zm, s * PI / 2, m => { const c = s < 0 ? alt : S.stone; wand(m, -tief, tief, hs, yp, hx, { c, n: 12, hoch: 4.5, rand: 0.3, lay: s < 0 ? LAY.RUBBLE : LAY.ASHLAR }); sockelstueck(m, -tief, tief, hs, a, hx, s < 0, s > 0); kiste(m, -tief, tief, 3.0, 3.12, hx - 0.02, hx + 0.05, KAPPE, 'n'); for (const x of [-0.95, 0.75]) { if (s > 0) bogenfenster(m, x, 3.6, hx, 0.3, 0.72, { laden: true }); else spalt(m, x, 3.62, hx, 0.62); spalt(m, x + 0.4, 1.4, hx, 0.55); } bogentuer(m, s > 0 ? -0.18 : 0.18, 3.12, hx + 0.02, 0.64, 1.18); });
  eckquader(m, hx, -zb, hs + 0.05, 4.5, { ecken: [[1, -1], [-1, -1]] }); durchfahrt(m, r, yk, zb, zf, { segments, spitz: sp });
  // Torwand zwischen den Tuermen
  torwand(m, -1.02, 1.02, 0, yp, zf, r, yk, { segments, spitz: sp, n: 0 }); m.at(0, 0, zf, 0, m => bogensteine(m, r, yk, 0, segments, 0.24, { spitz: sp, e: 0.07 })); for (const s of [-1, 1]) q4(m, s * 1.0, 0, s > 0 ? zf : zt + 0.1, s * 1.0, 0, s > 0 ? zt + 0.1 : zf, s * 1.0, yp, s > 0 ? zt + 0.1 : zf, s * 1.0, yp, s > 0 ? zf : zt + 0.1, { c: dim(S.stone, 0.9), lay: LAY.ASHLAR, ao: 0.8 });
  gateApron(m, zf, S.deck);
  // Rundtuerme
  for (const s of [-1, 1]) {
    const O = { a0: 0, a1: PI }, W = { a0: s < 0 ? 0 : -0.36, a1: s < 0 ? PI + 0.36 : PI }, L = s < 0, c = L ? alt : S.stone, lay = L ? LAY.RUBBLE : LAY.ASHLAR, x = s * cx; m.cyl(x, 0, zt, R + 0.17, R + 0.05, hs, 12, { c: L ? dim(S.plinth, 0.88) : S.plinth, lay: LAY.RUBBLE, skip: 't', ...W }); m.cyl(x, hs, zt, R + 0.05, R, 0.06, 12, { c: dim(S.cap, 1.1), lay: LAY.PLAIN, skip: 't', ...W }); m.cyl(x, hs + 0.06, zt, R, R, 4.6 - hs, 12, { c, lay, skip: 't', ...W }); m.cyl(x, 3.0, zt, R + 0.05, R + 0.05, 0.12, 12, { ...KAPPE, bottom: true, ...O }); m.cyl(x, 4.6, zt, R, RP - 0.02, 0.56, 12, { ...KAPPE, c: dim(S.cap, 0.96), skip: 't', ...W });
    if (!L) rundbossen(m, x, zt, R, -1.4, 1.4, 1.0, 3.9, 17, S.stone, [[s * 0.95, 3.1, 4.0]]); else { for (let i = 0; i < 9; i++) m.at(x, 0, zt, -1.4 + 2.8 * m.rnd(), m => { const y = 0.9 + 2.9 * m.rnd(), w = 0.13 + 0.12 * m.rnd(); kiste(m, -w, w, y, y + 0.2 + 0.25 * m.rnd(), R - 0.06, R + 0.012, { c: dim(lin('#8b5a45'), 0.9 + 0.25 * m.rnd()), lay: LAY.BRICK }, 'bn'); }); m.at(x, 0, zt, -0.75, m => efeu(m, -0.26, 0.26, 0.02, 3.5, R + 0.03, 46, 0.75, 0.17)); m.at(x, 0, zt, -0.1, m => efeu(m, -0.24, 0.24, 0.02, 2.0, R + 0.04, 22, 0.75, 0.17)); }
    m.at(x, 0, zt, 0, m => { spalt(m, 0, 1.3, R - 0.01, 0.6); }); m.at(x, 0, zt, s * 0.95, m => { if (L) spalt(m, 0, 3.3, R - 0.01, 0.55); else bogenfenster(m, 0, 3.24, R - 0.03, 0.26, 0.66, { laden: true }); spalt(m, 0, 1.7, R - 0.01, 0.55); });
    m.cyl(x, yp, zt, RP, RP, T - yp, 12, { c: S.stone, lay: LAY.ASHLAR, bottom: true, topO: { c: S.deck }, ...O }); m.cyl(x, yp + 0.24, zt, RP + 0.04, RP + 0.04, 0.085, 12, { ...KAPPE, bottom: true, ...O }); s < 0 ? zinnenbogen(m, x, zt, RP + 0.01, -PI / 2, 0.44, 4, T, { seg: 7, w: 0.42 }) : zinnenbogen(m, x, zt, RP + 0.01, -0.44, PI / 2, 4, T, { seg: 7, w: 0.42 });
  }
  // Wehrbogen zwischen den Tuermen: setzt auf den Rundungen auf, traegt auf Kragsteinen die Bruestung und verdeckt das Fallgatter von oben
  { const z = zt + 0.6, bw = 1.2, y0 = 4.0, n = 9, B = bogenpunkte(0, y0, bw, n, 0.42), st = { c: S.stone, lay: LAY.ASHLAR }, yo = yp + 0.01; for (let i = 0; i < n; i++) { const p = B[i], q = B[i + 1]; vieleck(m, [q, p, [p[0], yo], [q[0], yo]], z, st); q4(m, p[0], p[1], z - 0.4, p[0], p[1], z, q[0], q[1], z, q[0], q[1], z - 0.4, { ...st, ao: 0.5 }); }
    m.at(0, 0, z, 0, m => { bogensteine(m, bw, y0, 0, 13, 0.17, { spitz: 0.42, e: 0.05 }); }); for (const s of [-1, 1]) kiste(m, s * 1.27 - 0.1, s * 1.27 + 0.1, y0 - 0.11, y0, z - 0.3, z + 0.08, KAPPE, ''); // Kaempfer
    for (let i = 0; i < 6; i++) { const x = -0.95 + i * 0.38, w = 0.075, q = { c: dim(S.cap, 0.9 + 0.16 * m.rnd()), lay: LAY.PLAIN }, k = 0.42, u = 4.74, t = 0.13; q4(m, x - w, u, z, x + w, u, z, x + w, yp - t, z + k, x - w, yp - t, z + k, { ...q, ao: 0.75 }); q4(m, x - w, yp - t, z + k, x + w, yp - t, z + k, x + w, yp, z + k, x - w, yp, z + k, q); q4(m, x - w, u, z, x - w, yp - t, z + k, x - w, yp, z + k, x - w, yp, z, { ...q, ao: 0.8 }); q4(m, x + w, u, z, x + w, yp, z, x + w, yp, z + k, x + w, yp - t, z + k, { ...q, ao: 0.8 }); }
    kiste(m, -1.44, 1.44, yp, T - 0.012, zt - 0.05, zt + 1.04, { ...st, topO: { c: S.deck } }, ''); kiste(m, -1.42, 1.42, yp + 0.24, yp + 0.325, zt + 0.97, zt + 1.085, KAPPE, ''); }
  { const z = zt + 1.04; kiste(m, -1.42, 1.42, T, T + BR, z - ZD, z, { c: S.stone, lay: LAY.ASHLAR }); for (const x of [-1, 0, 1]) zinne(m, x, z, 0.5, T + BR, ZH, { spalt: true }); laden(m, -0.5, T + BR, z); laden(m, 0.5, T + BR, z); }
  // Wehrplatte, Bruestungen
  m.at(0, 0, zm, 0, m => { kragsteine(m, hx, tief, 4.56, yp, 0.15, 0.44, { nur: [1, 2, 3] }); m.box(0, yp, -0.09, 5.98, T - yp, tief * 2 + 0.18, { c: S.stone, lay: LAY.ASHLAR, skip: 's', topO: { c: S.deck } }); }); const X = 2.99, Z = zb - 0.18; gurt(m, X - 0.01, 0.01, yp + 0.24, 0.001, 0); for (const s of [-1, 1]) { kiste(m, s > 0 ? X : -X - 0.045, s > 0 ? X + 0.045 : -X, yp + 0.24, yp + 0.325, Z, zt, KAPPE, s > 0 ? 'w' : 'e'); m.at(0, 0, 0, s * PI / 2, m => { const z0 = s > 0 ? -zt : Z, z1 = s > 0 ? -Z : zt; kiste(m, z0, z1, T, T + BR, X - ZD, X, { c: S.stone, lay: LAY.ASHLAR }); for (const q of [-1.5, -0.5, 0.5]) zinne(m, -s * q, X, 0.56, T + BR, ZH, { spalt: true }); zinne(m, -s * (Z + 0.11), X, 0.22, T + BR, ZH + 0.07, {}); }); }
  kiste(m, -X, X, yp + 0.24, yp + 0.325, Z - 0.045, Z, KAPPE, 's'); kiste(m, -X + ZD, X - ZD, T, T + BR + 0.02, Z, Z + ZD, { c: S.stone, lay: LAY.ASHLAR }, 'bew'); kiste(m, -X + ZD - 0.02, X - ZD + 0.02, T + BR + 0.02, T + BR + 0.08, Z - 0.03, Z + ZD + 0.03, KAPPE, 'ew');
  // Wappen im Torbogen, Fahnen, Gerät
  wappen(m, 0, 3.55, zf, 0.86); banner(m, 0, 5.02, zt + 1.085, 0.86, 1.35, { frei: true }); fahne(m, 2.0, T, zt + 0.86, 2.7, 1.35, 0.74); for (const s of [-1, 1]) { m.anchor('gatter', 0, 1.86, s > 0 ? zf - 0.3 : zb + 0.3); } deckel(m, -1.95, T, -0.4); deckel(m, 1.95, T, -0.4); m.barrel(-0.2, T, Z + 0.4, 0.13, 0.33); m.barrel(0.12, T, Z + 0.36, 0.11, 0.28); steinhaufen(m, 0.98, T, zt + 0.72, 0.07, 9); staender(m, 1.0, T, Z + 0.34, 0); verwittern(m);
}
// Zugbruecke: Lager auf der Torseite (-z), Klappe ueber dem Graben, Schwungruten mit Ketten. g dreht Klappe und Ruten gemeinsam
const KL = 3.14, KZ = -1.16, KW = 1.36, RY = 3.42; // Laenge der Klappe, Drehachse z, Hubwinkel, Hoehe der Rutenlager
function bridge(m) {
  const St = { c: S.stone, lay: LAY.ASHLAR }, H = { c: P.oakLight, lay: LAY.TIMBER }; kiste(m, -1.02, 1.02, -1.3, 0.05, -2.02, KZ + 0.02, { ...St, topO: { c: S.deck, lay: LAY.COBBLE } }); // Pfeiler am Tor
  for (const s of [-1, 1]) { kiste(m, s * 1.05 - 0.13, s * 1.05 + 0.13, -1.3, 0.32, KZ - 0.32, KZ + 0.1, St); kiste(m, s * 1.05 - 0.16, s * 1.05 + 0.16, 0.32, 0.4, KZ - 0.35, KZ + 0.13, KAPPE, ''); balken(m, s * 1.03, 0.36, KZ - 0.08, s * 1.03, RY + 0.18, KZ - 0.08, 0.17, H); stab(m, s * 1.03, 1.5, KZ - 0.1, s * 1.03, 0.4, KZ - 0.72, 0.1, H); stab(m, s * 0.98, RY - 0.62, KZ - 0.08, s * 0.42, RY - 0.06, KZ - 0.08, 0.1, H); m.anchor('rute', s * 0.9, RY, KZ); m.anchor('kette', s * 0.9, 0, 0); m.cone(s * 1.03, RY + 0.18, KZ - 0.08, 0.13, 0.2, 4, { c: P.copper, lay: LAY.PLAIN }); m.at(s * 1.03, 0, KZ + 0.02, 0, m => fackel(m, 0, 1.35, 0)); }
  balken(m, -1.28, RY - 0.04, KZ - 0.1, 1.28, RY - 0.04, KZ - 0.1, 0.2, H); wappen(m, 0, RY - 0.04, KZ + 0.02, 0.5, 1); balken(m, -1.0, 0.0, KZ, 1.0, 0.0, KZ, 0.13, { ...EISEN }); m.anchor('klappe', 0, 0.0, KZ);
  // Auflager am Feld: Schwelle, Prellsteine
  kiste(m, -1.06, 1.06, -1.0, -0.03, 1.8, 2.02, { c: S.plinth, lay: LAY.RUBBLE }); for (const s of [-1, 1]) { m.cyl(s * 1.1, -0.1, 1.86, 0.12, 0.1, 0.5, 8, { c: S.cap, lay: LAY.PLAIN }); m.blob(s * 1.1, 0.42, 1.86, 0.105, { c: S.cap, lay: LAY.PLAIN, nu: 7, nv: 4, noise: 0 }); }
}
function klappe(k) { for (const s of [-1, -0.33, 0.33, 1]) balken(k, s * 0.82, -0.02, 0.02, s * 0.82, -0.02, KL, 0.13, { c: S.beam, lay: LAY.TIMBER }); k.at(0, 0, 0, PI / 2, k => bohlen(k, -KL, 0, 0.1, -0.97, 0.97, 0.055, 0.215, { skip: '.' })); for (const s of [-1, 1]) { kiste(k, s * 0.9 - 0.05, s * 0.9 + 0.05, 0.1, 0.19, 0.06, KL - 0.02, { c: P.oak, lay: LAY.PLANKS }); for (const z of [0.5, 1.6, 2.7]) kiste(k, s * 0.9 - 0.062, s * 0.9 + 0.062, 0.09, 0.2, z, z + 0.05, EISEN); k.blob(s * 0.9, 0.22, KL - 0.12, 0.05, { ...EISEN, nu: 6, nv: 4, noise: 0 }); } balken(k, -0.98, 0.02, KL, 0.98, 0.02, KL, 0.1, EISEN); }
function rute(k) { balken(k, 0, 0, -0.78, 0, 0, KL, 0.13, { c: P.oakLight }); kiste(k, -0.17, 0.17, -0.2, 0.16, -0.86, -0.46, { c: P.oakLight, lay: LAY.PLANKS }, ''); for (const z of [-0.8, -0.52]) kiste(k, -0.18, 0.18, -0.21, 0.17, z - 0.02, z + 0.02, EISEN, ''); for (const z of [0.7, 1.9]) kiste(k, -0.073, 0.073, -0.073, 0.073, z, z + 0.05, EISEN, ''); k.push(); k.move(-0.1, 0, 0); k.rotZ(-PI / 2); k.cyl(0, 0, 0, 0.07, 0.07, 0.2, 7, { ...EISEN, bottom: true }); k.pop(); }
// Kettenstrang aus Gliedern, haengt am Rutenende und am Klappenende
function kette(k) { const n = 15, y0 = 0.22, y1 = RY - 0.06, z = KZ + KL - 0.12; for (let i = 0; i < n; i++) { const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n + 0.03, w = 0.038; if (i & 1) { stab(k, -w, a, z, -w, b, z, 0.02, EISEN); stab(k, w, a, z, w, b, z, 0.02, EISEN); } else { stab(k, 0, a, z - w, 0, b, z - w, 0.02, EISEN); stab(k, 0, a, z + w, 0, b, z + w, 0.02, EISEN); } } }

function stairs(m, v) { // 3,2 hoch, die Gebaeudeansicht passt die Hoehe an die Mauer an. Oben buendig an der Mauerflucht (z = -1,1). v 1: offener Bogen mit Brennholz statt Kammer
  const H = 3.2, n = 13, zv = 0.95, d = 2 / n, W = 0.47, s = 1 / LS, yb = 0.42; for (let i = 0; i < n; i++) {
    const z1 = zv - i * d, z0 = i === n - 1 ? -1.1 : z1 - d, y = H * (i + 1) / n, yp = H * i / n, k = 0.93 + 0.17 * m.rnd(), j = 0.012 * (m.rnd() - 0.5), h = y - 0.075; kiste(m, -W - 0.03 + j, W + 0.03 + j, y - 0.075, y, z0, z1 + 0.025, { c: dim(S.cap, k), lay: LAY.PLAIN, topO: { c: dim(S.deck, k * 1.06), lay: LAY.PLAIN } }, ''); q4(m, -W, yp, z1, W, yp, z1, W, h, z1, -W, h, z1, { c: dim(S.stone, 0.96), lay: LAY.ASHLAR, ao: 0.8 });
    for (const q of [1, -1]) { const f = (a, b, o) => q > 0 ? q4(m, W, a, z1, W, a, z0, W, b, z0, W, b, z1, { ...o, u0: -z1 * s }) : q4(m, -W, a, z0, -W, a, z1, -W, b, z1, -W, b, z0, { ...o, u0: z0 * s }); f(0, min(h, yb), { c: S.plinth, lay: LAY.RUBBLE, v0: 0 }); if (h > yb) f(yb, h, { c: S.stone, lay: LAY.ASHLAR, v0: yb * s }); } }
  q4(m, W, 0, -1.1, -W, 0, -1.1, -W, H - 0.075, -1.1, W, H - 0.075, -1.1, { c: S.stone, lay: LAY.ASHLAR }); // Rueckseite, falls die Mauer faellt
  m.at(0, 0, -0.5, PI / 2, m => { if (!v) { bogentuer(m, 0, 0.02, W, 0.44, 0.98); spalt(m, -0.02, 1.62, W - 0.02, 0.4); return; } const B = bogenpunkte(0, 0.72, 0.3, 6); vieleck(m, [[-0.3, 0.02], [0.3, 0.02], ...B], W + 0.008, { c: P.dark, noAO: true }); m.at(0, 0, W, 0, m => bogensteine(m, 0.3, 0.72, 0, 7, 0.11, { e: 0.06 })); for (const q of [-1, 1]) kiste(m, q * 0.36 - 0.06, q * 0.36 + 0.06, 0, 0.72, W, W + 0.06, KAPPE, 'bnt'); m.at(0, 0, W - 0.1, PI / 2, m => m.logs(0, 0, 0, 0.3, 3, { r: 0.085 })); });
  m.at(0, 0, -0.5, -PI / 2, m => { bogenfenster(m, 0.04, 1.2, W - 0.02, 0.24, 0.55); efeu(m, -0.45, 0.5, 0.03, v ? 2.1 : 1.4, W + 0.01, v ? 30 : 20); });
  balken(m, -0.36, 0, 0.97, -0.4, 0.98, 0.67, 0.03, { c: P.woodPale }); m.cyl(-0.36, 0, 0.97, 0.09, 0.03, 0.2, 6, { c: P.hay, lay: LAY.STRAW }); verwittern(m, 1.3);
}

// ---------- 6. Fallen und Geraete ----------
function pit(m) { // dunkler Schlund mit Spitzen, halb verrutschte Tarnung
  const E = lin('#6b5238'), k = [[0.44, 0.03, 0.62], [0.35, 0.026, 0.3], [0.26, 0.022, 0.1]]; for (let i = 0; i < 3; i++) { const [a, y, f] = k[i], b = i < 2 ? k[i + 1][0] : 0; seiten(m, m => { const o = { c: dim(E, f), lay: LAY.SOIL, noAO: true }; if (b) q4(m, -a, y, a, a, y, a, b, k[i + 1][1], b, -b, k[i + 1][1], b, o); else m.tri3(V(-a, y, a), V(a, y, a), V(0, y, 0), { ...o, c: dim(P.dark, 0.5) }); }); }
  for (const [x, z, h] of [[0.02, 0.04, 0.32], [-0.2, 0.14, 0.24], [0.22, 0.12, 0.26], [0.12, -0.2, 0.28], [-0.16, -0.16, 0.22], [0.3, -0.1, 0.18]]) { m.cyl(x, 0.02, z, 0.036, 0.026, h * 0.55, 6, { c: P.wood, lay: LAY.TIMBER, skip: 't', ao: 0.7 }); m.cone(x, 0.02 + h * 0.55, z, 0.027, h * 0.45, 6, { c: lin('#a08f70'), lay: LAY.TIMBER }); }
  seiten(m, (m, r) => { for (let i = 0; i < 3; i++) m.blob(-0.36 + i * 0.36, 0.0, 0.44 + 0.03 * m.rnd(), 0.085 + 0.04 * m.rnd(), { c: dim(E, 1.0 + 0.3 * m.rnd()), lay: LAY.SOIL, half: true, nu: 8, nv: 3, sq: 0.6, noise: 0.07 }); });
  for (let i = 0; i < 9; i++) { const x = -0.46 + i * 0.075, t = 0.24 * m.rnd(); balken(m, x, 0.075, -0.5 + 0.1 * m.rnd(), x + 0.12 * (m.rnd() - 0.3), 0.085 + 0.02 * m.rnd(), 0.5 - t, 0.026, { c: dim(P.wood, 0.8 + 0.4 * m.rnd()) }); } for (const z of [-0.3, 0.05, 0.32]) balken(m, -0.5, 0.1, z, 0.18, 0.1, z + 0.05, 0.024, { c: P.oakLight });
  for (let i = 0; i < 52; i++) { const x = -0.44 + 0.62 * m.rnd() ** 1.25, z = -0.45 + 0.9 * m.rnd(), r = 0.055 + 0.04 * m.rnd(), a = 6.28 * m.rnd(), c = cos(a) * r, v = sin(a) * r, y = 0.105 + 0.045 * m.rnd(), l = m.rnd(); q4(m, x - c, y, z + v, x + v, y + 0.03, z + c, x + c, y, z - v, x - v, y + 0.015, z - c, { c: dim(l > 0.7 ? P.leafGold : l > 0.35 ? P.leaf : P.leafDark, 0.85 + 0.4 * m.rnd()), lay: LAY.LEAF, noAO: true }); }
}
function rollen(m) { // Rollstaemme auf schraeger Bahn, vorn gehalten von Pfloecken und Seil
  const r = 0.165, H = { c: P.oakLight, lay: LAY.TIMBER }, S0 = 0.12, T = P.linen; for (const x of [-1.0, 1.0]) { balken(m, x, 0.13, -0.48, x, 0.05, 0.56, 0.1, H); for (const z of [-0.42, 0.0]) kiste(m, x - 0.09, x + 0.09, 0, 0.1, z - 0.07, z + 0.07, { c: P.oak, lay: LAY.TIMBER }); balken(m, x, 0, 0.44, x + 0.02, 0.62, 0.52, 0.09, H); balken(m, x, 0, -0.5, x, 0.72, -0.46, 0.09, H); balken(m, x - 0.05, 0.42, 0.5, x + 0.05, 0.46, 0.5, 0.1, { c: T, lay: LAY.WICKER }); }
  for (const [z, y] of [[0.24, S0 + 0.16], [-0.09, S0 + 0.185], [-0.33 + 0.02, S0 + 0.21], [0.07, S0 + 0.46], [-0.24, S0 + 0.485], [-0.08, S0 + 0.76]]) m.log(0.05 * (m.rnd() - 0.5), y, z, 2.62 + 0.12 * (m.rnd() - 0.5), r * (0.94 + 0.08 * m.rnd()), { c: dim(mix(lin('#8a6846'), lin('#8a7b67'), 0.6 * m.rnd()), 0.95 + 0.25 * m.rnd()), lay: LAY.BARK });
  balken(m, -1.0, 0.5, 0.56, 1.0, 0.52, 0.56, 0.035, { c: T, lay: LAY.WICKER }); balken(m, 1.02, 0.52, 0.54, 1.42, 0.1, 0.36, 0.03, { c: T, lay: LAY.WICKER }); balken(m, 1.42, 0, 0.36, 1.4, 0.26, 0.34, 0.07, { c: P.oak }); for (let i = 0; i < 5; i++) m.blob(-1.25 + i * 0.6, 0, 0.46 - (i & 1) * 0.92, 0.07, { c: P.leaf, lay: LAY.LEAF, half: true, nu: 5, nv: 3 });
}
function brazier(m) { // Eisenkorb auf drei Beinen; steht auch auf dem Wehrgang, daher schlank
  const x = 0.1, z = 0.1, n = 9; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; stab(m, x + sin(a) * 0.2, 0, z + cos(a) * 0.2, x + sin(a) * 0.08, 0.46, z + cos(a) * 0.08, 0.035, EISEN); } m.cyl(x, 0.17, z, 0.155, 0.155, 0.02, n, { ...EISEN, bottom: true, topO: { c: P.soot, lay: LAY.SOIL } }); m.cyl(x, 0.4, z, 0.1, 0.13, 0.05, n, { ...EISEN, bottom: true });
  for (let i = 0; i < n; i++) { const a = 2 * PI * i / n; balken(m, x + sin(a) * 0.12, 0.43, z + cos(a) * 0.12, x + sin(a) * 0.19, 0.74, z + cos(a) * 0.19, 0.022, EISEN); } for (const [y, r] of [[0.56, 0.152], [0.71, 0.19]]) for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n, A = [x + sin(a) * r, z + cos(a) * r], C = [x + sin(b) * r, z + cos(b) * r]; q4(m, A[0], y, A[1], C[0], y, C[1], C[0], y + 0.034, C[1], A[0], y + 0.034, A[1], EISEN); q4(m, C[0], y, C[1], A[0], y, A[1], A[0], y + 0.034, A[1], C[0], y + 0.034, C[1], EISEN); } m.cyl(x, 0.46, z, 0.1, 0.13, 0.12, 8, { c: P.soot, lay: LAY.BARK, topO: { ...GLUT } });
  for (let i = 0; i < 5; i++) { const a = i * 1.257; balken(m, x + sin(a) * 0.13, 0.52, z + cos(a) * 0.13, x - sin(a) * 0.05, 0.8 + 0.05 * (i & 1), z - cos(a) * 0.05, 0.045, { c: i & 1 ? P.soot : P.oakLight, lay: LAY.BARK }); } m.blob(x, 0.62, z, 0.1, { ...GLUT, nu: 6, nv: 4, noise: 0.3 }); m.anchor('fire', x, 0.68, z, { s: 0.46, smoke: 0.4 }); for (let i = 0; i < 3; i++) m.log(-0.18, 0.045 + (i === 2 ? 0.075 : 0), -0.24 + (i === 2 ? 0.045 : i * 0.09), 0.4, 0.045);
}
// Pechkessel im Kippgestell ueber einem Glutbecken. Alles sitzt auf einem Teil, das sich zum Feind dreht (Ausguss +z); fest bleiben Eisenplatte und Dampf
function oilFuss(m) { m.cyl(0, 0, 0, 0.42, 0.42, 0.025, 14, { c: dim(S.deck, 0.72), lay: LAY.PLAIN, noAO: true }); m.anchor('kessel', 0, 0.02, 0); m.anchor('steam', 0, 0.72, 0.04, { s: 0.5 }); }
// kleines Fass mit geschlossenen Reifen, damit man von oben nicht durch den Spalt sieht
const pechfass = (m, x, y, z, r, h, c) => { m.cyl(x, y, z, r * 0.84, r, h / 2, 9, { c, lay: LAY.PLANKS, skip: 't', bottom: true }); m.cyl(x, y + h / 2, z, r, r * 0.84, h / 2, 9, { c, lay: LAY.PLANKS }); for (const k of [0.2, 0.75]) m.cyl(x, y + h * k, z, r * 0.99, r * 0.99, 0.03, 9, EISEN); };
function oil(m) {
  const z = 0.06, r = 0.19, H = { c: P.oakLight, lay: LAY.TIMBER }, K = { c: lin('#3f4148'), lay: LAY.METAL }; kiste(m, -0.24, 0.24, 0, 0.1, z - 0.2, z + 0.18, { c: P.rubble, lay: LAY.RUBBLE }); m.blob(0, 0.1, z, 0.14, { ...GLUT, nu: 7, nv: 3, half: true, sq: 0.45, noise: 0.3 }); for (let i = 0; i < 3; i++) balken(m, -0.15 + i * 0.15, 0.13, z - 0.16, 0.1 - i * 0.1, 0.16, z + 0.14, 0.045, { c: P.soot, lay: LAY.BARK });
  for (const s of [-1, 1]) { balken(m, s * 0.31, 0, z - 0.17, s * 0.29, 0.66, z, 0.055, H); balken(m, s * 0.31, 0, z + 0.17, s * 0.29, 0.66, z, 0.055, H); stab(m, s * 0.31, 0.2, z - 0.12, s * 0.31, 0.2, z + 0.12, 0.04, H); } m.push(); m.move(-0.33, 0.55, z); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 0.022, 0.022, 0.66, 6, { ...EISEN, bottom: true }); m.pop();
  m.cyl(0, 0.24, z, 0.08, r * 0.86, 0.09, 12, { ...K, bottom: true, skip: 't' }); m.cyl(0, 0.33, z, r * 0.86, r, 0.12, 12, { ...K, skip: 't' }); m.cyl(0, 0.45, z, r, r * 0.95, 0.12, 12, { ...K, skip: 't' }); m.cyl(0, 0.57, z, r * 1.08, r * 1.08, 0.03, 12, { ...K, bottom: true, topO: { c: lin('#15100d'), lay: LAY.METAL } }); m.blob(0.05, 0.6, z + 0.03, 0.035, { c: lin('#1d1613'), lay: LAY.METAL, nu: 6, nv: 3, half: true }); m.blob(-0.07, 0.6, z - 0.04, 0.025, { c: lin('#1d1613'), lay: LAY.METAL, nu: 6, nv: 3, half: true });
  balken(m, 0.31, 0.55, z, 0.4, 0.8, z - 0.3, 0.035, { c: P.woodPale }); pechfass(m, -0.3, 0, -0.3, 0.085, 0.22, lin('#4a3a2c')); balken(m, 0.12, 0.6, z - 0.1, 0.2, 0.86, z - 0.24, 0.025, { c: P.woodPale });
}
function kennel(m) { // Zwinger: vier Hundehuetten unter einem Dach, eingezaeunter Auslauf
  const H = { c: P.oakLight, lay: LAY.TIMBER }, F = [P.woodGrey, P.woodPale, P.woodGrey, P.tool]; kiste(m, -1.34, 1.34, 0, 0.14, -1.36, -0.52, { c: P.rubble, lay: LAY.RUBBLE }); { const B = { c: S.board, lay: LAY.PLANKS }; kiste(m, -1.28, 1.28, 0.14, 0.72, -1.3, -0.58, B, 'bts'); kiste(m, -1.28, 1.28, 0.14, 1.1, -0.62, -0.58, B, 'btn'); m.at(0, 0, -0.94, PI, m => m.lean(0, 0.72, 0, 2.6, 0.76, 0.38, { c: P.shingle, lay: LAY.SHINGLE, ov: 0.12, sides: B })); }
  for (const x of [-1.29, -0.645, 0, 0.645, 1.29]) balken(m, x, 0.12, -0.56, x, 1.12, -0.56, 0.09, H); balken(m, -1.36, 1.1, -0.56, 1.36, 1.1, -0.56, 0.09, H);
  for (let i = 0; i < 4; i++) { const x = -0.968 + i * 0.645; vieleck(m, [[x - 0.17, 0.14], [x + 0.17, 0.14], ...bogenpunkte(x, 0.44, 0.17, 6)], -0.566, { c: P.dark, noAO: true }); for (const s of [-1, 1]) kiste(m, x + s * 0.19 - 0.02, x + s * 0.19 + 0.02, 0.14, 0.46, -0.58, -0.54, { c: P.oak }, 'bn'); m.blob(x, 0.13, -0.5, 0.15, { c: P.hay, lay: LAY.STRAW, half: true, nu: 7, nv: 3, sq: 0.35 }); kiste(m, x - 0.15, x + 0.15, 0.74, 0.9, -0.58, -0.53, { c: F[i], lay: LAY.PLAIN }, 'n'); }
  // Auslauf: Flechtzaun, Pforte, Napf, Knochen, Pfahl mit Ring
  const z1 = 1.36, x1 = 1.36, zaun = (a, b, c, d) => m.fence(a, b, c, d, { h: 0.56, wicker: true, wc: P.tool }); zaun(-x1, -0.5, -x1, z1); zaun(x1, z1, x1, -0.5); zaun(-x1, z1, 0.2, z1); zaun(0.86, z1, x1, z1); for (const x of [0.2, 0.86]) balken(m, x, 0, z1, x, 0.92, z1, 0.1, H); balken(m, 0.12, 0.92, z1, 0.94, 0.92, z1, 0.08, H); m.push(); m.move(0.26, 0, z1); m.rotY(0.75); for (let i = 0; i < 4; i++) balken(m, 0.06 + i * 0.15, 0.06, 0, 0.06 + i * 0.15, 0.56, 0, 0.05, { c: P.woodPale }); for (const y of [0.16, 0.44]) balken(m, 0, y, 0.03, 0.56, y, 0.03, 0.05, { c: P.wood }); m.pop();
  kiste(m, 0.36, 0.7, 0.82, 1.04, z1 - 0.02, z1 + 0.05, HOLZ, ''); { const zz = z1 + 0.056, w = { c: P.white, noAO: true }, pf = (x, y, r) => vieleck(m, bogenpunkte(x, y, r, 6).concat(bogenpunkte(x, y, -r, 6)), zz, w); pf(0.53, 0.895, 0.032); for (const [a, b] of [[-0.05, 0.05], [-0.018, 0.075], [0.018, 0.075], [0.05, 0.05]]) pf(0.53 + a, 0.895 + b, 0.014); } // Pfotenschild
  kiste(m, -1.02, -0.3, 0, 0.12, 0.98, 1.16, { c: P.wood, lay: LAY.PLANKS, topO: { c: lin('#3c4f55'), lay: LAY.PLAIN } }); m.cyl(1.02, 0, 0.72, 0.13, 0.15, 0.08, 9, { c: S.cap, lay: LAY.PLAIN, topO: { c: P.leather } }); for (const [x, z, a] of [[0.62, 0.62, 0.4], [-0.5, 0.46, 2.0], [0.1, 0.98, 1.2]]) m.at(x, 0.025, z, a, m => { stab(m, -0.08, 0, 0, 0.08, 0, 0, 0.026, { c: P.white, lay: LAY.PLAIN }); for (const s of [-1, 1]) for (const q of [-1, 1]) m.blob(s * 0.085, 0, q * 0.02, 0.022, { c: P.white, nu: 5, nv: 3, noise: 0 }); });
  balken(m, -0.95, 0, 0.12, -0.95, 0.62, 0.12, 0.09, H); m.cyl(-0.95, 0.5, 0.12, 0.062, 0.062, 0.04, 7, EISEN); stab(m, -0.9, 0.5, 0.16, -0.62, 0.02, 0.42, 0.018, EISEN); m.sack(1.12, 0, -0.32, 0.14); m.barrel(-1.16, 0, -0.32, 0.12, 0.3);
}
// Drehfuesse der Turmgeschuetze; das Geschuetz zeichnet SiegeView (Ursprung ebenfalls Gebaeudemitte)
export const FUSS = { ballista: 0.42, mangonel: 0.2 }; // Hoehe der Drehscheibe
function fussBallista(m) { const y = FUSS.ballista, H = { c: P.oakLight, lay: LAY.TIMBER }; for (const a of [PI / 4, -PI / 4]) m.at(0, 0, 0, a, m => { kiste(m, -0.88, 0.88, 0, 0.13, -0.08, 0.08, { ...BALKEN, rotUV: true }, 'b'); for (const s of [-1, 1]) { stab(m, s * 0.72, 0.13, 0, s * 0.13, y - 0.06, 0, 0.09, H); kiste(m, s * 0.8 - 0.06, s * 0.8 + 0.06, 0.13, 0.145, -0.09, 0.09, EISEN); } }); m.cyl(0, 0.1, 0, 0.13, 0.12, y - 0.14, 8, { ...H, skip: 't' }); m.cyl(0, y - 0.05, 0, 0.36, 0.36, 0.05, 14, { c: S.board, lay: LAY.PLANKS, bottom: true }); m.cyl(0, y - 0.045, 0, 0.375, 0.375, 0.03, 14, EISEN); m.anchor('mount', 0, y, 0); m.cyl(0.62, 0, 0.62, 0.1, 0.11, 0.3, 8, { c: P.leather, lay: LAY.WICKER, topO: { c: P.dark } }); for (let i = 0; i < 4; i++) balken(m, 0.6 + 0.03 * (i & 1), 0.1, 0.6 + 0.02 * i, 0.56 + 0.05 * i, 0.72, 0.58 + 0.03 * i, 0.03, { c: P.woodPale }); }
function fussMange(m) { const y = FUSS.mangonel, H = { c: P.oakLight, lay: LAY.TIMBER }; for (const s of [-1, 1]) { balken(m, s * 0.5, 0.07, -0.86, s * 0.5, 0.07, 0.86, 0.13, BALKEN); balken(m, -0.86, 0.075, s * 0.5, 0.86, 0.075, s * 0.5, 0.12, BALKEN); } m.cyl(0, 0.12, 0, 0.72, 0.72, y - 0.12, 16, { c: S.board, lay: LAY.PLANKS, bottom: true }); m.cyl(0, 0.13, 0, 0.735, 0.735, 0.05, 16, EISEN); m.anchor('mount', 0, y, 0); steinhaufen(m, 0.76, 0, 0.76, 0.075, 5); steinhaufen(m, -0.76, 0, 0.76, 0.075, 4); }

// ---------- 7. Hauptburg ----------
// Alle drei Stufen teilen sich Hof und Lagerfeuer (Spots gelten fuer jede Stufe): Baumasse bei z < 1, Feuer links vorn, Aufgang bei x 0,3..1,5, Tor in der Mitte vorn
// Dachspitze aus Blei und Eisen
const knauf = (m, x, y, z, s = 1, o = EISEN) => { m.blob(x, y + 0.05 * s, z, 0.06 * s, { ...o, nu: 7, nv: 5, noise: 0 }); m.cone(x, y + 0.1 * s, z, 0.024 * s, 0.42 * s, 5, o); };
// Zeltdach ueber Quadrat (r = halbe Breite samt Ueberstand) und Kegeldach, beide mit ausgestelltem Fuss
const DACH = { schiefer: { c: P.slate, lay: LAY.SLATE }, ziegel: { c: P.tile, lay: LAY.TILE }, schindel: { c: P.shingle, lay: LAY.SHINGLE }, stroh: { c: P.thatch, lay: LAY.THATCH }, kupfer: { c: P.copper, lay: LAY.PLANKS } }, TRAUF = { c: P.oak, lay: LAY.TIMBER };
function zelt(m, x, y, z, r, h, d = DACH.schiefer, o = {}) { const k = (o.k ?? 0.62) * r, yk = y + h * (o.f ?? 0.22), t = 0.07; m.at(x, 0, z, 0, m => { seiten(m, m => { q4(m, -r, y + t, r, r, y + t, r, k, yk, k, -k, yk, k, d); m.tri3(V(-k, yk, k), V(k, yk, k), V(0, y + h, 0), d); q4(m, -r, y, r, r, y, r, r, y + t, r, -r, y + t, r, TRAUF); }); q4(m, -r, y, -r, r, y, -r, r, y, r, -r, y, r, { ...TRAUF, ao: 0.5 }); }); if (o.knauf !== 0) knauf(m, x, y + h - 0.04, z, o.knauf || 1); }
function kegel(m, x, y, z, r, h, seg = 14, d = DACH.schiefer, o = {}) { const k = o.k ?? 0.64, f = o.f ?? 0.2; m.cyl(x, y, z, r, r * k, h * f, seg, { ...d, skip: 't' }); m.cone(x, y + h * f, z, r * k, h * (1 - f), seg, d); m.cyl(x, y - 0.06, z, r * 0.97, r, 0.06, seg, { ...TRAUF, skip: 't', bottom: true }); if (o.knauf !== 0) knauf(m, x, y + h - 0.04, z, o.knauf || 0.8); }
// Dachgaube: Vorderseite bei z = 0, laeuft nach -z ins Dach
function gaube(m, x, y, z, ry, w, h, d, dach, o = {}) { m.at(x, y, z, ry, m => { const p = { c: o.c || P.plaster, lay: LAY.PLASTER }; kiste(m, -w / 2, w / 2, 0, h, -d, 0, p, 'btn'); m.gable(0, h, -d / 2, w, d, o.hd || w * 0.72, { axis: 'z', ...dach, ov: 0.08, og: 0.07, th: 0.06, ridge: false, gable: p }); bogenfenster(m, 0, h * 0.12, -0.03, w * 0.42, h * 0.86, { n: 4, rahmen: o.rahmen || P.oakLight, laden: o.laden !== false }); if (o.spitze) knauf(m, 0, h + (o.hd || w * 0.72) + 0.04, 0, 0.5); }); }
const strebe = (m, x, z, w, y0, h, d, c = S.cap) => { kiste(m, x - w / 2, x + w / 2, y0, h, z, z + d, { c, lay: LAY.ASHLAR }, 'btn'); q4(m, x - w / 2 - 0.02, h, z + d + 0.03, x + w / 2 + 0.02, h, z + d + 0.03, x + w / 2 + 0.02, h + d * 1.1, z, x - w / 2 - 0.02, h + d * 1.1, z, { c: dim(S.cap, 1.05), lay: LAY.PLAIN }); for (const s of [-1, 1]) { const u = x + s * (w / 2), a = V(u, h, z + d), b = V(u, h, z), e = V(u, h + d * 1.02, z); s > 0 ? m.tri3(a, b, e, { c, lay: LAY.PLAIN }) : m.tri3(b, a, e, { c, lay: LAY.PLAIN }); } };
// niedrige Hofmauer mit kleinen Zinnen und Abdeckplatten
function hofmauer(m, ax, az, bx, bz, h = 0.5, o = {}) { const L = Math.hypot(bx - ax, bz - az), t = 0.25, st = { c: o.c || S.stone, lay: LAY.ASHLAR }; m.at((ax + bx) / 2, 0, (az + bz) / 2, Math.atan2(az - bz, bx - ax), m => { kiste(m, -L / 2, L / 2, 0, h, -t / 2, t / 2, st, 'bt'); kiste(m, -L / 2, L / 2, h, h + 0.055, -t / 2 - 0.035, t / 2 + 0.035, KAPPE, 'b'); if (o.zinnen === false) return; const n = round(L / 0.62); for (let i = 0; i < n; i++) { const x = -L / 2 + L * (i + 0.5) / n; kiste(m, x - 0.16, x + 0.16, h + 0.055, h + 0.3, -t / 2 + 0.02, t / 2 - 0.02, st, 'bt'); kiste(m, x - 0.185, x + 0.185, h + 0.3, h + 0.35, -t / 2 - 0.01, t / 2 + 0.01, { c: dim(S.cap, 1.05), lay: LAY.PLAIN }, 'b'); } }); }
// Eckwarte: kleines Rundtuermchen mit flachem Dach. o.steil: Dachhoehe im Mass des Halbmessers
function eckwarte(m, x, z, r, h, dach, o = {}) { const n = 10; m.cyl(x, 0, z, r + 0.1, r + 0.02, 0.3, n, { c: S.plinth, lay: LAY.RUBBLE, skip: 't' }); m.cyl(x, 0.3, z, r, r, h - 0.3, n, { c: o.c || S.stone, lay: o.lay ?? LAY.ASHLAR, skip: 't' }); m.cyl(x, h - 0.12, z, r, r + 0.09, 0.12, n, { ...KAPPE, bottom: true }); for (let i = 0; i < 4; i++) m.at(x, 0, z, i * PI / 2 + 0.78, m => { const e = r + 0.012; q4(m, -0.045, h * 0.52, e, 0.045, h * 0.52, e, 0.045, h * 0.78, e, -0.045, h * 0.78, e, { c: P.dark, noAO: true }); }); kegel(m, x, h, z, r + 0.18, (r + 0.18) * (o.steil ?? 0.95), n, dach, { knauf: 0, f: 0.3, k: 0.6 }); }
// Lagerfeuer mit Steinring; im Winter der Mittelpunkt der Welt
export function lagerfeuer(m, [x, z] = FEUER) { m.cyl(x, 0, z, 0.5, 0.42, 0.035, 12, { c: lin('#4f4438'), lay: LAY.SOIL, noAO: true }); for (let i = 0; i < 10; i++) { const a = i * 0.628; m.blob(x + sin(a) * 0.38, 0.02, z + cos(a) * 0.38, 0.09 + 0.03 * m.rnd(), { c: dim(S.plinth, 0.85 + 0.35 * m.rnd()), lay: LAY.ROCK, half: true, nu: 6, nv: 3, noise: 0.1 }); } for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.2; balken(m, x + sin(a) * 0.3, 0.04, z + cos(a) * 0.3, x + sin(a) * 0.03, 0.4 + 0.05 * (i & 1), z + cos(a) * 0.03, 0.075, { c: i & 1 ? P.soot : P.oakLight, lay: LAY.BARK }); } m.blob(x, 0.05, z, 0.19, { ...GLUT, nu: 8, nv: 3, half: true, sq: 0.6, noise: 0.25 }); m.anchor('fire', x, 0.24, z, { s: 0.8, kind: 'campfire' }); }
const pflaster = (m, x0, x1, z0, z1, y, c = S.deck) => q4(m, x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, { c, lay: LAY.COBBLE, noAO: true, ao: 0.95 });
const busch = (m, x, y, z, r, c = P.leaf) => m.blob(x, y, z, r, { c, lay: LAY.LEAF, nu: 7, nv: 4, sq: 0.85, noise: 0.16 });

// Grasbueschel: schmale Halme im Kranz, auf Wunsch mit Bluete
function halme(m, x, y, z, h, n = 6, blume) {
  const gr = lin('#66713a'), f = m.rnd() * 6.3; for (let i = 0; i < n; i++) { const a = f + i * 6.283 / n + 0.5 * m.rnd(), r = h * (0.25 + 0.35 * m.rnd()), H = h * (0.7 + 0.45 * m.rnd()), c = cos(a) * 0.022, e = sin(a) * 0.022, A = V(x - c + sin(a) * 0.02, y, z + e + cos(a) * 0.02), B = V(x + c + sin(a) * 0.02, y, z - e + cos(a) * 0.02), T = V(x + sin(a) * r, y + H, z + cos(a) * r), o = { c: dim(gr, 0.8 + 0.5 * m.rnd()), lay: LAY.STRAW, noAO: true, sway: 0.03 }; m.tri3(A, B, T, o); m.tri3(B, A, T, o); }
  if (blume) for (let i = 0; i < 3; i++) m.cone(x + (m.rnd() - 0.5) * h * 0.9, y + h * (0.7 + 0.4 * m.rnd()), z + (m.rnd() - 0.5) * h * 0.9, 0.032, 0.03, 5, { c: blume, lay: LAY.PLAIN, noAO: true });
}

// --- Stufe 1: Holzburg auf der Motte ---
const eirund = (t, a, b) => { const c = cos(t), s = sin(t), k = (abs(c) ** 3 + abs(s) ** 3) ** (-1 / 3); return [c * k * a, s * k * b]; };
function keep0(m) {
  const MZ = -1.5, H = 1.36, RG = [[4.24, 2.88, -0.1], [4.02, 2.68, 0.2], [3.72, 2.42, 0.66], [3.46, 2.2, 1.1], [3.26, 2.03, 1.34], [2.9, 1.7, 1.37], [1.5, 0.9, 1.39], [0.02, 0.02, 1.4]], nu = 44, G = [], g = (i, j) => G[max(0, min(RG.length - 1, j)) * nu + (i + nu) % nu], t0 = m.pos.length / 3, su = 0.5;
  RG.forEach(([a, b, y], j) => { for (let i = 0; i < nu; i++) { const t = -2 * PI * i / nu, [x, z] = eirund(t, a, b), q = j < 5 ? 0.16 * (vnoise(x * 0.9 + 30, z * 0.9 + 30, 71) - 0.5) : 0; G.push(V(x * (1 + q * 0.35), y + (j && j < 4 ? q * 0.6 : 0), MZ + z * (1 + q * 0.35))); } });
  const N = (i, j) => g(i + 1, j).clone().sub(g(i - 1, j)).cross(g(i, j + 1).clone().sub(g(i, j - 1))).normalize(), U = p => [(p.x + p.z * 0.25) * su, (p.z * 0.9 - p.y * 0.7) * su], o = { lay: LAY.SOIL, noAO: true }; for (let j = 0; j + 1 < RG.length; j++) for (let i = 0; i < nu; i++) { const a = g(i, j), b = g(i + 1, j), c = g(i + 1, j + 1), d = g(i, j + 1), W = (p, ii, jj) => j < 4 ? [ii / nu * 11, jj * 0.24] : U(p), ua = W(a, i, j), uc = W(c, i + 1, j + 1); m.tri(a, b, c, ua, W(b, i + 1, j), uc, o, N(i, j), N(i + 1, j), N(i + 1, j + 1)); m.tri(a, c, d, ua, uc, W(d, i, j + 1), o, N(i, j), N(i + 1, j + 1), N(i, j + 1)); }
  { const gras = lin('#5f6b36'), saft = lin('#4b5a2c'), erde = P.dirt; for (let i = t0; i < m.pos.length / 3; i++) { const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], n = vnoise(x * 1.1 + 50, z * 1.1 + y + 50, 73), w = y > 1.25 ? min(1, max(0, 1.15 - (Math.hypot((x - 0.7) / 1.9, (z + 0.35) / 0.9)) * 0.5)) : max(0, n - 0.6) * 1.6 + (abs(x - 0.9) < 1.0 && z > 0 ? 0.35 : 0), c = mix(mix(saft, gras, n), erde, min(1, w)); m.col[i * 3] = c[0]; m.col[i * 3 + 1] = c[1]; m.col[i * 3 + 2] = c[2]; } }
  for (let i = 0; i < 30; i++) { const t = m.rnd() * 6.283, k = m.rnd(), [x, z] = eirund(t, 3.4 + 0.72 * k, 2.15 + 0.66 * k); if (abs(x - 0.9) < 0.85 && z > 0) continue; halme(m, x, max(0, 1.2 - 1.2 * k) - 0.03, MZ + z, 0.17 + 0.12 * m.rnd(), 6, null); }
  for (const [x, z, r] of [[-3.9, 1.05, 0.3], [-3.45, 1.22, 0.2], [3.95, 1.0, 0.28], [-4.1, -3.6, 0.3], [4.0, -3.9, 0.34], [2.3, 1.22, 0.2]]) busch(m, x, r * 0.55, z, r, m.rnd() > 0.5 ? P.leaf : P.leafDark);
  // Palisade auf der Hochflaeche, vorn offen fuer den Aufgang
  { const n = 400, L = [0], Q = []; for (let i = 0; i <= n; i++) { const [x, z] = eirund(i / n * 2 * PI + PI / 2 - 0.0, 3.1, 1.9); Q.push([x, z]); if (i) L.push(L[i - 1] + Math.hypot(x - Q[i - 1][0], z - Q[i - 1][1])); } const st = round(L[n] / 0.192); let j = 0; for (let i = 0; i < st; i++) { const s = L[n] * i / st; while (L[j + 1] < s) j++; const f = (s - L[j]) / (L[j + 1] - L[j]), x = Q[j][0] + (Q[j + 1][0] - Q[j][0]) * f, z = Q[j][1] + (Q[j + 1][1] - Q[j][1]) * f; if (z > 0 && x > 0.2 && x < 1.6) continue; stamm(m, x, MZ + z, H - 0.12, H + 0.92 + 0.12 * m.rnd() + (z < 0 ? 0.12 : 0), 0.094, { seg: 5 }); } }
  for (const x of [0.24, 1.56]) { balken(m, x, H - 0.3, 0.4, x, H + 1.75, 0.4, 0.2); m.cone(x, H + 1.75, 0.4, 0.13, 0.22, 4, { c: P.woodPale, lay: LAY.TIMBER }); } balken(m, 0.05, H + 1.5, 0.4, 1.75, H + 1.5, 0.4, 0.15); wappen(m, 0.9, H + 1.52, 0.47, 0.46, 1);
  // Aufgang: Bohlensteg auf Stuetzen
  m.push(); m.move(0.9, 0.02, 3.08); m.rotX(0.473); m.at(0, 0, 0, PI / 2, m => bohlen(m, 0, 2.98, 0.07, -0.56, 0.56, 0.06, 0.2, { skip: '.' })); for (const s of [-1, 1]) { balken(m, s * 0.42, -0.05, 0, s * 0.42, -0.05, -2.95, 0.12); stab(m, s * 0.56, 0.58, -0.08, s * 0.56, 0.58, -2.8, 0.055); for (let i = 0; i < 4; i++) stab(m, s * 0.56, 0, -0.12 - i * 0.88, s * 0.56, 0.6, -0.12 - i * 0.88, 0.075); } m.pop(); for (const [z, y] of [[2.1, 0.42], [1.35, 0.8]]) for (const s of [-1, 1]) balken(m, 0.9 + s * 0.5, 0, z, 0.9 + s * 0.42, y, z, 0.12);
  // Halle: Staenderbau mit Strohdach
  m.at(-0.95, H, -2.0, 0, m => {
    const w = 3.2, d = 1.86, hw = 1.42, hd = 1.62, wand0 = { c: P.wood, lay: LAY.PLANKS }; kiste(m, -w / 2 - 0.07, w / 2 + 0.07, -0.2, 0.2, -d / 2 - 0.07, d / 2 + 0.07, { c: P.rubble, lay: LAY.RUBBLE }); kiste(m, -w / 2, w / 2, 0.2, hw, -d / 2, d / 2, wand0, 'bt');
    for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { const x = -w / 2 + w * i / 4; stab(m, x, 0.18, s * (d / 2 + 0.01), x, hw, s * (d / 2 + 0.01), 0.13); } stab(m, -w / 2, 0.25, s * d / 2, w / 2, 0.25, s * d / 2, 0.12); stab(m, -w / 2 - 0.1, hw - 0.04, s * d / 2, w / 2 + 0.1, hw - 0.04, s * d / 2, 0.13); }
    m.gable(0, hw, 0, w, d, hd, { ...DACH.stroh, ov: 0.2, og: 0.26, th: 0.17, sag: 0.06, gable: { c: P.tool, lay: LAY.PLANKS } }); for (let i = 0; i < 7; i++) m.at(-w / 2 + 0.1 + i * 0.5, hw + hd + 0.1, 0, 0, m => { for (const s of [-1, 1]) stab(m, 0, 0.12, s * 0.06, 0.02, -0.26, s * 0.3, 0.045, { c: P.wood }); });
    for (const s of [-1, 1]) m.at(s * (w / 2 + 0.27), 0, 0, 0, m => { for (const q of [-1, 1]) balken(m, 0, hw - 0.32, q * (d / 2 + 0.22), 0, hw + hd + 0.52, -q * 0.2, 0.085, { c: P.oakLight }); }); for (const s of [-1, 1]) m.at(s * w / 2, 0, 0, s * PI / 2, m => { m.window(0, hw + 0.42, 0.01, 0.3, 0.34, { shut: true, sc: LADEN.c }); m.window(-0.5, 0.66, 0.01, 0.26, 0.34); m.window(0.5, 0.66, 0.01, 0.26, 0.34); balken(m, -d / 2, hw + 0.02, 0.03, d / 2, hw + 0.02, 0.03, 0.12); });
    m.at(0, 0, d / 2, 0, m => { bogentuer(m, 0.42, 0.2, 0.02, 0.52, 0.92, { stein: P.oakLight }); for (const s of [-1, 1]) balken(m, 0.42 + s * 0.44, 0, 0.5, 0.42 + s * 0.44, 1.12, 0.5, 0.1); m.gable(0.42, 1.12, 0.26, 0.92, 0.62, 0.52, { axis: 'z', ...DACH.schindel, ov: 0.12, og: 0.08, gable: { c: P.tool, lay: LAY.PLANKS } }); kiste(m, 0.0, 0.84, 0, 0.12, 0.05, 0.42, { c: S.plinth, lay: LAY.PLAIN }); for (const [x, z] of [[-1.2, 0.024], [-0.8, 0.1], [-0.4, 0.024]]) rundschild(m, x, 0.86, z, 0.17); m.window(1.22, 0.62, 0.01, 0.3, 0.36, { shut: true, sc: LADEN.c }); fackel(m, -0.12, 0.72, 0.03); });
    kiste(m, -0.62, -0.18, hw + hd - 0.12, hw + hd + 0.34, -0.2, 0.2, wand0, 'bt'); m.gable(-0.4, hw + hd + 0.34, 0, 0.44, 0.4, 0.26, { ...DACH.schindel, ov: 0.1, og: 0.08, ridge: false, gable: wand0 }); m.anchor('smoke', -0.4, hw + hd + 0.7, 0, { s: 0.8 });
  });
  // Wachturm in Blockbauweise mit ueberkragendem Wehrgeschoss
  m.at(1.95, H, -1.9, 0, m => {
    const b = 0.78, y1 = 2.86, B = { c: P.wood, lay: LAY.PLANKS, rotUV: true }; kiste(m, -b - 0.08, b + 0.08, -0.2, 0.26, -b - 0.08, b + 0.08, { c: P.rubble, lay: LAY.RUBBLE }); m.box(0, 0.26, 0, b * 2, y1 - 0.2, b * 2, { ...B, taper: 0.05, skip: 'bt' }); for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { stab(m, x * b, 0.2, z * b, x * (b - 0.05), y1, z * (b - 0.05), 0.17); balken(m, x * 0.98, y1 + 0.02, z * 0.98, x * 0.98, y1 + 1.42, z * 0.98, 0.13); }
    seiten(m, (m, r) => { for (const s of [-1, 1]) balken(m, s * 0.62, y1 - 0.02, 0, s * 0.62, y1 - 0.02, 1.1, 0.12); for (const s of [-1, 1]) stab(m, s * 0.62, y1 - 0.5, b - 0.04, s * 0.62, y1 - 0.08, 1.0, 0.09); kiste(m, -1.05, 1.05, y1 + 0.04, y1 + 0.6, 0.98, 1.05, HOLZ, 'ew'); stab(m, -1.09, y1 + 0.62, 1.015, 1.09, y1 + 0.62, 1.015, 0.09); stab(m, -1.05, y1 + 1.4, 0.98, 1.05, y1 + 1.4, 0.98, 0.12); for (const s of [-1, 1]) { stab(m, s * 0.95, y1 + 1.02, 0.99, s * 0.58, y1 + 1.36, 0.99, 0.07); rundschild(m, s * 0.5, y1 + 0.34, 1.074, 0.17); } if (r) m.window(0, 1.5, b - 0.02, 0.28, 0.42, { shut: true, sc: LADEN.c, cross: false }); if (r === 0) { bogentuer(m, 0, 0.26, b, 0.46, 0.88, { stein: P.oakLight }); } });
    kiste(m, -1.0, 1.0, y1 - 0.02, y1 + 0.05, -1.0, 1.0, HOLZ, ''); zelt(m, 0, y1 + 1.44, 0, 1.36, 1.75, DACH.schindel, { knauf: 0 }); fahne(m, 0, y1 + 3.1, 0, 1.25, 1.2, 0.66); m.barrel(0.55, y1 + 0.05, -0.55, 0.12, 0.3);
  });
  // Vorhof: niedrige Palisade, Torpfosten
  for (const s of [-1, 1]) { for (let i = 0; i < 17; i++) stamm(m, s * (1.02 + i * 0.194), 4.24, 0, 0.66 + 0.09 * m.rnd() + (i > 14 ? 0.12 * (i - 14) : 0), 0.092, { seg: 5, sp: 0.17 }); for (let i = 0; i < 15; i++) stamm(m, s * 4.24, 4.05 - i * 0.194, 0, 0.98 + 0.1 * m.rnd(), 0.092, { seg: 5, sp: 0.17 }); balken(m, s * 0.82, 0, 4.24, s * 0.82, 1.95, 4.24, 0.21); m.cone(s * 0.82, 1.95, 4.24, 0.14, 0.24, 4, { c: P.woodPale, lay: LAY.TIMBER }); stab(m, s * 0.8, 1.32, 4.24, s * 0.36, 1.68, 4.24, 0.1); stab(m, s * 0.95, 0.42, 4.12, s * 4.2, 0.42, 4.12, 0.07); m.at(s * 0.82, 0, 4.36, 0, m => fackel(m, 0, 1.1, 0)); } balken(m, -1.05, 1.74, 4.24, 1.05, 1.74, 4.24, 0.17); wappen(m, 0, 1.76, 4.32, 0.52, 1); m.push(); m.move(-0.72, 0, 4.2); m.rotY(1.9); torfluegel(m, 0.68, 1.3, 1); m.pop();
  lagerfeuer(m); m.logs(3.62, 0, 1.72, 0.86, 4, { r: 0.085 }); m.barrel(3.92, 0, 2.5); m.barrel(3.9, 0, 2.86, 0.13, 0.32); m.crate(3.86, 0, 3.3, 0.36); m.blob(3.72, 0, 3.86, 0.42, { c: P.hay, lay: LAY.STRAW, half: true, nu: 9, nv: 4, sq: 0.95, noise: 0.12 }); m.at(-3.86, 0, 3.86, 0.8, m => { m.box(0, 0.26, 0, 0.8, 0.1, 0.2, { c: P.woodPale, lay: LAY.PLANKS }); for (const q of [-1, 1]) m.box(q * 0.3, 0, 0, 0.07, 0.26, 0.16, { c: P.wood }); }); staender(m, 2.0, 0, 1.45, 0.1); m.sack(3.0, 0, 1.5, 0.16); m.sack(3.26, 0, 1.36, 0.15);
}

// --- Stufe 2: steinerne Hauptburg ---
// Brunnen mit Schindeldach
function ziehbrunnen(m, x, z) {
  m.at(x, 0, z, 0, m => {
    const n = 10, water = { c: lin('#20333c'), lay: LAY.PLAIN };
    m.cyl(0, 0, 0, 0.4, 0.38, 0.4, n, { c: P.rubble, lay: LAY.RUBBLE, topO: water });
    m.cyl(0, 0.39, 0, 0.42, 0.42, 0.09, n, { ...KAPPE, skip: 't' });
    // Share the cap vertices with the drum and line the inside down to the water.
    const point = (i, radius, y) => V(radius * cos(i * PI * 2 / n), y, radius * sin(i * PI * 2 / n));
    for (let i = 0; i < n; i++) {
      const a = point(i, 0.28, 0.48), b = point(i + 1, 0.28, 0.48);
      m.quad(a, b, point(i + 1, 0.42, 0.48), point(i, 0.42, 0.48), KAPPE);
      m.quad(a, point(i, 0.28, 0.4), point(i + 1, 0.28, 0.4), b, { ...KAPPE, ao: 0.55 });
    }
    for (const s of [-1, 1]) balken(m, s * 0.41, 0, 0, s * 0.41, 1.58, 0, 0.08);
    balken(m, -0.52, 0.98, 0, 0.52, 0.98, 0, 0.08, { c: P.oakLight });
    stab(m, 0.06, 0.39, 0, 0.06, 0.98, 0, 0.02, { c: P.linen });
    m.gable(0, 1.2, 0, 0.92, 0.72, 0.4, { ...DACH.schindel, gable: false, ov: 0.08, og: 0.12, ridge: false });
    m.cyl(-0.12, 0.48, 0.31, 0.06, 0.09, 0.15, 8, { c: P.wood, lay: LAY.PLANKS, topO: water });
  });
}
function keep1(m) {
  pflaster(m, -4.1, 4.1, 0.6, 4.1, 0.028);
  // Bergfried hinten links
  m.at(-2.22, 0, -2.36, 0, m => {
    const h = 1.62, T = 7.5; schaft(m, h, T, 0.8, 0.2, 0.32, 3, { wand: { n: 9 }, laden: (r, k) => k === 1 }); for (const y of [2.7, 4.75]) gurt(m, h, h, y, 0.11, 0.05); kiste(m, -1.16, 1.16, T, T + 0.62, -1.16, 1.16, { c: S.stone, lay: LAY.ASHLAR }, 'bt'); zelt(m, 0, T + 0.6, 0, 1.44, 2.35, DACH.schiefer, { knauf: 0 }); fahne(m, 0, T + 2.86, 0, 1.35, 1.35, 0.74);
    seiten(m, (m, r) => { if (r) biforium(m, 0, 5.2, h, 0.66, 0.92, { laden: true }); else spalt(m, 0, 4.0, h, 0.6); for (const s of [-1, 1]) { spalt(m, s * 0.8, 3.45, h, 0.6); spalt(m, s * 0.8, 5.3, h, 0.55); } spalt(m, 0, 1.4, h, 0.55); for (const s of [-1, 1]) q4(m, s * 0.5 - 0.12, T + 0.14, 1.168, s * 0.5 + 0.12, T + 0.14, 1.168, s * 0.5 + 0.12, T + 0.44, 1.168, s * 0.5 - 0.12, T + 0.44, 1.168, { c: P.dark, lay: LAY.GLOW, ao: m.rnd(), noAO: true }); }, [0, 1, 2, 3]);
    m.at(0, 0, 0, -PI / 2, m => efeu(m, -1.5, 1.0, 0.02, 3.8, h + BO, 74, 0.8, 0.2));
  });
  // Palas mit Treppengiebeln und Ziegeldach
  m.at(1.86, 0, -1.6, 0, m => {
    const hx = 2.1, hz = 2.34, hw = 3.55, rh = 2.45; sockel(m, hx, hz, 0.7, 0.14); mauer4(m, hx, hz, 0.75, hw, { n: 13, hoch: 3.3, rand: 0.36 }); eckquader(m, hx, hz, 0.8, 3.4); gurt(m, hx, hz, 1.8, 0.1, 0.05); m.gable(0, hw, 0, hx * 2, hz * 2, rh, { axis: 'z', ...DACH.ziegel, gable: { c: S.stone, lay: LAY.ASHLAR }, ov: 0.17, og: -0.14, sag: 0.03 });
    for (const q of [0, 2]) m.at(0, 0, 0, q * PI / 2, m => { // Giebel
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = s * (hx - 0.16 - i * 0.355), y = hw - 0.12 + i * 0.415; kiste(m, x - 0.2, x + 0.2, y, y + 0.62, hz - 0.24, hz + 0.05 + 0.007 * (i & 1), { c: S.stone, lay: LAY.ASHLAR }, 'bt'); kiste(m, x - 0.23, x + 0.23, y + 0.62, y + 0.68, hz - 0.28, hz + 0.09, KAPPE, 'b'); } kiste(m, -0.2, 0.2, 5.6, 6.36, hz - 0.24, hz + 0.05, { c: S.stone, lay: LAY.ASHLAR }, 'bt'); kiste(m, -0.23, 0.23, 6.36, 6.42, hz - 0.28, hz + 0.09, KAPPE, 'b'); knauf(m, 0, 6.42, hz - 0.1, 0.7);
      biforium(m, 0, 4.15, hz, 0.7, 0.86, {}); for (const s of [-1, 1]) bogenfenster(m, s * 0.95, 3.82, hz, 0.22, 0.5, {}); if (q) for (const x of [-1.2, 0, 1.2]) bogenfenster(m, x, 2.15, hz, 0.32, 0.92, { laden: true }); else for (const x of [0.62, 1.42]) bogenfenster(m, x, 2.2, hz, 0.32, 0.94, { laden: true }); });
    m.at(0, 0, 0, PI / 2, m => { for (const x of [-1.6, -0.55, 0.5, 1.55]) { bogenfenster(m, x, 2.12, hx, 0.32, 0.94, { laden: true }); spalt(m, x, 1.0, hx, 0.42); } for (const x of [-1.08, -0.02, 1.04]) strebe(m, x, hx, 0.3, 0, 2.35, 0.3); });
    for (const s of [-1, 1]) for (const z of [-1.0, 0.85]) gaube(m, s * 1.72, hw + 0.42, z, s * PI / 2, 0.72, 0.62, 1.0, { ...DACH.ziegel, c: P.tileDark }); m.chimney(-0.9, 4.3, -1.75, 1.9, { c: P.rubble, t: 0.34 }); m.chimney(1.0, 4.4, 0.0, 1.55, { c: P.rubble, t: 0.3 });
    // Hocheingang mit Freitreppe
    m.at(-0.62, 0, hz, 0, m => { kiste(m, -0.72, 0.72, 0, 1.0, 0, 0.92, { c: S.stone, lay: LAY.ASHLAR, topO: { c: S.deck, lay: LAY.COBBLE } }); kiste(m, -0.76, 0.76, 0.93, 1.012, 0.86, 0.97, KAPPE, ''); bogentuer(m, 0, 1.0, BO, 0.64, 1.18); wappen(m, 0, 2.72, 0, 0.56); for (const s of [-1, 1]) { stab(m, s * 0.56, 2.05, 0, s * 0.56, 2.3, 0.42, 0.08); fackel(m, s * 0.56, 1.55, 0.02); } m.lean(0, 2.3, 0.24, 1.3, 0.48, 0.3, { ...DACH.schiefer, ov: 0.08 }); // Treppe nach rechts hinab
      const n = 7; for (let i = 0; i < n; i++) { const x = 0.72 + i * 0.235, y = 1.0 * (1 - (i + 1) / (n + 1)); kiste(m, x, x + 0.245, 0, y, 0.06, 0.92, { c: S.stone, lay: LAY.ASHLAR, topO: { c: dim(S.cap, 0.95 + 0.15 * m.rnd()), lay: LAY.PLAIN } }, 'bw'); } for (const x of [-0.68, 0.0, 0.66]) balken(m, x, 1.0, 0.86, x, 1.5, 0.86, 0.07); balken(m, -0.7, 1.48, 0.86, 0.7, 1.48, 0.86, 0.06); });
  });
  // Treppenturm mit Fachwerkkranz und flachem Schieferdach
  m.at(-0.62, 0, 0.0, 0, m => {
    const r = 0.8, y1 = 5.55, n = 14; m.cyl(0, 0, 0, r + 0.16, r + 0.04, 0.7, n, { c: S.plinth, lay: LAY.RUBBLE, skip: 't' }); m.cyl(0, 0.7, 0, r, r - 0.03, y1 - 0.7, n, { c: S.stone, lay: LAY.ASHLAR, skip: 't' }); m.cyl(0, 2.9, 0, r + 0.04, r + 0.04, 0.1, n, { ...KAPPE, bottom: true }); rundbossen(m, 0, 0, r - 0.01, -1.6, 1.6, 0.8, 5.0, 12); kragkranz(m, 0, 0, r - 0.03, y1 - 0.34, y1, 0.2, 0, 2 * PI, 12);
    m.cyl(0, y1, 0, 1.0, 1.0, 0.92, n, { c: P.plaster, lay: LAY.PLASTER, bottom: true, skip: 't' }); for (const y of [y1 + 0.05, y1 + 0.88]) m.cyl(0, y - 0.05, 0, 1.025, 1.025, 0.1, n, { ...BALKEN, skip: '.', bottom: true }); for (let i = 0; i < n; i += 1) m.at(0, 0, 0, i / n * 2 * PI + 0.22, m => { stab(m, 0, y1, 0.99, 0, y1 + 0.88, 0.99, 0.085); if (i % 2) { const e = 1.0; q4(m, 0.1, y1 + 0.3, e, 0.34, y1 + 0.3, e - 0.05, 0.34, y1 + 0.68, e - 0.05, 0.1, y1 + 0.68, e, { c: P.dark, lay: LAY.GLOW, ao: m.rnd(), noAO: true }); } });
    kegel(m, 0, y1 + 0.95, 0, 1.24, 1.45, n, DACH.schiefer, { knauf: 0, f: 0.26 }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, -0.7 + i * 0.5, m => spalt(m, 0, 1.15 + i * 1.02, r - 0.03, 0.46));
  });
  // Zeughaus vor dem Bergfried
  m.at(-2.74, 0, 0.02, 0, m => {
    const w = 2.5, d = 1.44, h1 = 1.12, h2 = 1.86; kiste(m, -w / 2, w / 2, 0, h1, -d / 2, d / 2, { c: P.rubble, lay: LAY.RUBBLE }, 'bt'); kiste(m, -w / 2 - 0.04, w / 2 + 0.04, h1, h2, -d / 2, d / 2 + 0.05, { c: P.plaster, lay: LAY.PLASTER }, 't'); m.lean(0, h2, 0.02, w + 0.08, d + 0.06, 0.92, { ...DACH.ziegel, c: P.tileOld, ov: 0.17, sides: { c: P.plaster, lay: LAY.PLASTER } }); q4(m, w / 2 + 0.04, h2, -d / 2 - 0.01, -w / 2 - 0.04, h2, -d / 2 - 0.01, -w / 2 - 0.04, h2 + 0.92, -d / 2 - 0.01, w / 2 + 0.04, h2 + 0.92, -d / 2 - 0.01, { c: P.plaster, lay: LAY.PLASTER });
    m.at(0, 0, d / 2 + 0.05, 0, m => { for (const y of [h1 + 0.03, h2 - 0.04]) balken(m, -w / 2 - 0.06, y, 0.02, w / 2 + 0.06, y, 0.02, 0.1); for (let i = 0; i < 6; i++) { const x = -w / 2 + w * i / 5; stab(m, x, h1, 0.02, x, h2, 0.02, 0.085); } stab(m, -w / 2, h1 + 0.05, 0.02, -w / 2 + w / 5, h2 - 0.08, 0.02, 0.07); stab(m, w / 2, h1 + 0.05, 0.02, w / 2 - w / 5, h2 - 0.08, 0.02, 0.07); for (const x of [-0.5, 0.5]) m.window(x, h1 + 0.16, 0.012, 0.28, 0.36, { shut: true, sc: LADEN.c, cross: false }); });
    m.at(0, 0, d / 2, 0, m => { for (const x of [-0.62, 0.62]) { vieleck(m, [[x - 0.36, 0.02], [x + 0.36, 0.02], ...bogenpunkte(x, 0.58, 0.36, 7, 0.9)], 0.012, { c: lin('#6a5640'), lay: LAY.PLANKS }); m.at(x, 0, 0, 0, m => bogensteine(m, 0.36, 0.58, 0, 7, 0.12, { spitz: 0.9, e: 0.05 })); for (const y of [0.24, 0.62]) kiste(m, x - 0.34, x + 0.34, y, y + 0.045, 0.012, 0.03, EISEN, 'n'); } });
    m.at(-w / 2, 0, 0, -PI / 2, m => { m.window(0, h1 + 0.2, 0.05, 0.3, 0.36, { shut: true, sc: LADEN.c }); spalt(m, 0, 0.4, 0, 0.36); });
  });
  // Ringmauer des Hofs, Eckwarten, Tor
  for (const s of [-1, 1]) { hofmauer(m, s > 0 ? 1.12 : -3.86, 4.2, s > 0 ? 3.86 : -1.12, 4.2, 0.5); hofmauer(m, s * 4.2, 3.86, s * 4.2, s > 0 ? 1.0 : 0.95, 0.72); eckwarte(m, s * 4.05, 4.05, 0.35, 1.35, DACH.schiefer); kiste(m, s * 0.95 - 0.21, s * 0.95 + 0.21, 0, 1.72, 4.0, 4.42, { c: S.stone, lay: LAY.ASHLAR }, 'bt'); kiste(m, s * 0.95 - 0.26, s * 0.95 + 0.26, 1.72, 1.82, 3.95, 4.47, KAPPE, ''); m.blob(s * 0.95, 1.96, 4.21, 0.17, { c: S.cap, lay: LAY.PLAIN, nu: 9, nv: 6, noise: 0 }); wappen(m, s * 0.95, 1.2, 4.42, 0.4); m.at(s * 0.95, 0, 4.0, PI, m => fackel(m, 0, 1.1, 0.02)); }
  for (const s of [-1, 1]) {
    const x = s * 4.07;
    kiste(m, x - 0.24, x + 0.24, -0.1, 0.76, 0.5, 1.05, { c: S.stone, lay: LAY.ASHLAR }, 'bt');
    kiste(m, x - 0.26, x + 0.26, 0.76, 0.82, 0.48, 1.07, KAPPE);
  }
  kiste(m, -0.74, 0.74, 0, 0.034, 3.98, 4.46, KAPPE); lagerfeuer(m); ziehbrunnen(m, 3.58, 2.3); staender(m, 3.99, 0.02, 3.16, -PI / 2); m.barrel(3.62, 0.02, 3.86, 0.13, 0.32); m.crate(-3.84, 0.02, 1.2, 0.34); m.crate(-3.82, 0.29, 1.22, 0.25); m.sack(-3.4, 0.02, 1.02, 0.15); m.logs(-3.62, 0.02, 3.82, 0.6, 3, { r: 0.07 }); for (const [x, z] of [[0.02, 0.92], [3.95, 1.05]]) busch(m, x, 0.16, z, 0.22); verwittern(m);
}

// --- Stufe 3: Hofburg um 1250 ---
// Klarer Bergfried mit offener Wehrplatte, breiter Palas mit Saalarkaden und Kapellenapsis, achteckiger Treppenturm in der Kehle, Torbau mit Wurferker, rechts ein gedeckter Wehrgang
const PUTZ = { c: mix(P.white, P.plaster, 0.45), lay: LAY.PLASTER }, SAND = lin('#b9a984'), SANDSTEIN = { c: mix(S.stone, SAND, 0.45), lay: LAY.ASHLAR };
const putzwand = (m, x0, x1, y0, y1, z) => { const n = max(1, round((y1 - y0) / 1.6)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) q4(m, x0, y0 + i * h, z, x1, y0 + i * h, z, x1, y0 + (i + 1) * h, z, x0, y0 + (i + 1) * h, z, { ...PUTZ, u0: x0 / 3, v0: (y0 + i * h) / 3 }); };
// Saeule mit Basis und Kapitell
const saeule = (m, x, y, z, r, h, c = SAND) => { const o = { c, lay: LAY.PLAIN }; kiste(m, x - r * 1.5, x + r * 1.5, y, y + r * 0.9, z - r * 1.5, z + r * 1.5, o); m.cyl(x, y + r * 0.9, z, r, r * 0.88, h - r * 2.2, 8, { ...o, skip: 't' }); m.cyl(x, y + h - r * 1.5, z, r * 0.9, r * 1.5, r * 0.8, 8, { ...o, skip: 't' }); kiste(m, x - r * 1.6, x + r * 1.6, y + h - r * 0.75, y + h, z - r * 1.6, z + r * 1.6, o, ''); };
// Saalfenster: n Boegen auf Saeulchen ueber einer gemeinsamen Bank
function arkadenfenster(m, x, y, z, w, h, n = 3) {
  const b = w / n, r = b * 0.38, yb = y + h - r, st = { c: SAND, lay: LAY.PLAIN }; for (let i = 0; i < n; i++) { const u = x - w / 2 + b * (i + 0.5); bogenfenster(m, u, y, z, r * 2, h, { rahmen: false }); m.at(u, 0, z, 0, m => bogensteine(m, r, yb, 0, 5, 0.1, { e: 0.09, c1: SAND, c2: S.cap })); }
  for (let i = 0; i <= n; i++) { const u = x - w / 2 + b * i, rand = !i || i === n; if (rand) kiste(m, u - 0.05, u + 0.05, y, yb, z, z + 0.09, st, 'bnt'); else m.cyl(u, y, z + 0.08, 0.045, 0.04, yb - y, 6, { ...st, skip: 't' }); kiste(m, u - 0.085, u + 0.085, yb - 0.06, yb + 0.03, z, z + 0.13, st, 'n'); } kiste(m, x - w / 2 - 0.13, x + w / 2 + 0.13, y - 0.1, y, z, z + 0.15, st, 'n');
}
// Bohlenwand nach +z aus einzelnen Brettern
const bretter = (m, x0, x1, y0, y1, z, br = 0.3) => { const n = max(1, round((x1 - x0) / br)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const r = m.rnd(); kiste(m, x0 + i * w + 0.006, x0 + (i + 1) * w - 0.006, y0 - 0.1 * m.rnd(), y1, z - 0.03, z + 0.03, { c: dim(r > 0.6 ? S.boardGrey : S.board, 0.84 + 0.3 * m.rnd()), lay: LAY.PLANKS }, 'b'); } };
const luecke = (m, x, y, z, w = 0.32, h = 0.24) => q4(m, x - w / 2, y, z, x + w / 2, y, z, x + w / 2, y + h, z, x - w / 2, y + h, z, { c: P.dark, noAO: true });
// Gedeckter Wehrgang auf einer Mauer: Laengsachse x, Feindseite +z. y = Mauerkrone, t = Breite, h = lichte Hoehe
function hurdengang(m, x0, x1, y, t = 1.0, h = 1.05) {
  const H = { c: P.oakLight, lay: LAY.TIMBER }, L = x1 - x0, n = max(2, round(L / 0.95)), v = t / 2; for (let i = 0; i <= n; i++) { const x = x0 + 0.07 + (L - 0.14) * i / n; stab(m, x, y + 0.04, -v - 0.08, x, y + 0.04, v + 0.1, 0.12, H); for (const s of [-1, 1]) stab(m, x, y - 0.5, s * 0.15, x, y - 0.02, s * (v - 0.05), 0.09, H); stab(m, x, y + 0.1, -v + 0.05, x, y + h, -v + 0.05, 0.1, H); }
  kiste(m, x0, x1, y + 0.08, y + 0.13, -v, v, HOLZ, ''); bretter(m, x0, x1, y + 0.02, y + h, v); stab(m, x0, y + 0.62, -v + 0.05, x1, y + 0.62, -v + 0.05, 0.07, H); for (let i = 0; i < n; i++) luecke(m, x0 + L * (i + 0.5) / n, y + 0.52, v + 0.034); for (const x of [x0 + 0.02, x1 - 0.02]) kiste(m, x - 0.03, x + 0.03, y + 0.1, y + h, -v, v, HOLZ, ''); m.gable((x0 + x1) / 2, y + h, 0, L, t, 0.5, { ...DACH.schindel, ov: 0.2, og: 0.12, sag: 0.05, gable: HOLZ });
}
// Abdeckplatten auf einem Giebel nach +z, w = halbe Breite
const giebelkappe = (m, w, y, h) => { const a = w + 0.07; for (const s of [-1, 1]) { m.push(); m.move(s * a / 2, y + h / 2 + 0.05, -0.07); m.rotZ(-s * Math.atan2(h, a)); kiste(m, -Math.hypot(h, a) / 2 - 0.05, Math.hypot(h, a) / 2 + 0.05, 0, 0.13, -0.17, 0.14, KAPPE, ''); m.pop(); } kiste(m, -0.16, 0.16, y + h, y + h + 0.3, -0.24, 0.07, KAPPE, 'b'); };
function keep2(m) {
  pflaster(m, -4.1, 4.1, -0.9, 4.1, 0.028, lin('#8f8777'));
  // Bergfried: Quader, wenige Oeffnungen, offene Wehrplatte, darauf nur die Stube des Tuermers
  m.at(-2.36, 0, -2.42, 0, m => {
    const h = 1.62, T = 10.9; schaft(m, h, T, 1.15, 0.24, 0.4, 4, { wand: { n: 13 } }); for (const y of [3.35, 6.6]) gurt(m, h, h, y, 0.12, 0.055); seiten(m, (m, r) => { spalt(m, 0, 2.05, h, 0.6); spalt(m, r & 1 ? 0.5 : -0.5, 4.9, h, 0.62); biforium(m, 0, 7.7, h, 0.66, 0.96); });
    kiste(m, -0.86, 0.86, T, T + 0.95, -0.86, 0.86, { c: S.stone, lay: LAY.ASHLAR }, 'bt'); seiten(m, m => { for (const s of [-1, 1]) luecke(m, s * 0.4, T + 0.42, 0.87, 0.24, 0.34); }); m.hip(0, T + 0.95, 0, 1.72, 1.72, 0.95, { ...DACH.schiefer, ov: 0.2 }); fahne(m, 0, T + 1.8, 0, 1.7, 1.45, 0.78); deckel(m, 1.3, T, 1.3); steinhaufen(m, -1.5, T, 1.5, 0.07, 9);
    m.at(0, 0, 0, -PI / 2, m => efeu(m, -1.5, 0.9, 0.02, 4.2, h + BO, 64, 1.15, 0.24));
  });
  // Palas: unten dunkler Stein, darueber der Saal, Giebel mit Abdeckplatten
  const y1 = 1.72; m.at(1.9, 0, -2.0, 0, m => {
    const hx = 2.3, hz = 2.1, hw = 5.2, rh = 2.75; sockel(m, hx, hz, 0.7, 0.16); mauer4(m, hx, hz, 0.75, y1, { n: 4, rand: 0.36 }); mauer4(m, hx, hz, y1, hw, { n: 9, rand: 0.36, hoch: hw - 0.4, c: SANDSTEIN.c }); eckquader(m, hx, hz, 0.75, hw - 0.12, { sparsam: true, ecken: [[1, 1], [1, -1], [-1, -1]] }); gurt(m, hx, hz, y1, 0.13, 0.07, SAND); gurt(m, hx, hz, hw - 0.14, 0.14, 0.09, SAND);
    m.gable(0, hw, 0, hx * 2, hz * 2, rh, { ...DACH.ziegel, c: P.tileOld, ov: 0.2, og: -0.16, sag: 0.05, gable: SANDSTEIN }); for (const s of [-1, 1]) m.at(s * hx, 0, 0, s * PI / 2, m => { giebelkappe(m, hz, hw, rh); biforium(m, 0, hw + 0.42, 0, 0.7, 0.92); });
    m.at(0, 0, hz, 0, m => { arkadenfenster(m, 1.36, 4.0, 0, 1.2, 0.86); arkadenfenster(m, -0.9, 3.35, 0, 1.75, 1.4, 4); bogenfenster(m, -1.75, 0.85, 0, 0.24, 0.5); });
    m.at(0, 0, -hz, PI, m => { for (const x of [-1.35, 0.7]) arkadenfenster(m, x, 2.75, 0, 1.35, 1.5); for (const x of [-1.6, -0.35, 0.9]) spalt(m, x, 0.95, 0, 0.45); for (const x of [-0.38, 1.72, -2.1]) strebe(m, x, 0, 0.34, 0, 2.7, 0.34); });
    m.at(hx, 0, 0, PI / 2, m => { arkadenfenster(m, 0.85, 2.75, 0, 1.4, 1.5); bogenfenster(m, -1.0, 2.85, 0, 0.36, 1.2, { rahmen: SAND }); for (const x of [-1.2, 0, 1.2]) spalt(m, x, 0.95, 0, 0.45); });
    m.chimney(-0.95, hw + 1.1, -0.95, 2.35, { c: P.rubble, t: 0.4 }); m.chimney(1.35, hw + 1.2, -0.75, 2.05, { c: P.rubble, t: 0.36 });
    // Kapelle: halbrunde Apsis zum Hof, Schieferdach an die Wand gelehnt
    m.at(1.36, 0, hz, 0, m => { const r = 0.86, n = 9, A = { a0: 0, a1: PI }, y = 3.5; m.cyl(0, 0, 0, r + 0.16, r + 0.04, 0.75, n, { c: S.plinth, lay: LAY.RUBBLE, skip: 't', ...A }); m.cyl(0, 0.75, 0, r, r, y - 0.75, n, { ...SANDSTEIN, skip: 't', ...A }); for (const [u, e] of [[y1, 0.06], [y - 0.12, 0.1]]) m.cyl(0, u, 0, r + e, r + e, 0.13, n, { c: SAND, lay: LAY.PLAIN, bottom: true, ...A }); m.cyl(0, y, 0, r + 0.18, 0.05, 0.42, n, { ...DACH.schiefer, skip: 't', ...A }); for (const a of [-0.95, 0, 0.95]) m.at(0, 0, 0, a, m => bogenfenster(m, 0, 2.05, r - 0.045, 0.26, 1.05, { rahmen: SAND })); for (const a of [-1.45, -0.48, 0.48, 1.45]) m.at(0, 0, 0, a, m => kiste(m, -0.055, 0.055, 0.75, y - 0.1, r - 0.03, r + 0.05, { c: SAND, lay: LAY.PLAIN }, 'bnt')); });
  });
  // Freitreppe zum Saalportal unter einem Vordach auf zwei Saeulen
  m.at(1.0, 0, 0.1, 0, m => {
    const y = y1 + 0.02, st = { c: S.stone, lay: LAY.ASHLAR }, n = 7, d = 0.235, z0 = 0.86; bogentuer(m, 0, y, 0, 0.62, 1.16, { stein: SAND }); kiste(m, -0.62, 0.62, 0, y, 0, z0, { ...st, topO: { c: S.deck, lay: LAY.COBBLE } }, 'bn'); for (let i = 0; i < n; i++) kiste(m, -0.56, 0.56, 0, y * (1 - (i + 1) / (n + 1)), z0 + i * d - 0.01, z0 + (i + 1) * d, { ...st, topO: { c: dim(S.cap, 0.95 + 0.15 * m.rnd()), lay: LAY.PLAIN } }, 'bn');
    for (const s of [-1, 1]) { const a = s > 0 ? 0.56 : -0.72, b = a + 0.16, L = n * d, zb = z0 + L; kiste(m, a, b, 0, 0.3, z0, zb, st, 'bnt'); q4(m, a - 0.02, 0.34, zb + 0.02, b + 0.02, 0.34, zb + 0.02, b + 0.02, y + 0.2, z0, a - 0.02, y + 0.2, z0, KAPPE); for (const [x, q] of [[b, 1], [a, -1]]) { const A = V(x, 0.3, z0), B = V(x, 0.3, zb), C = V(x, y + 0.18, z0); q > 0 ? m.tri3(B, A, C, st) : m.tri3(A, B, C, st); } saeule(m, s * 0.54, y, z0 - 0.12, 0.07, 1.42); kiste(m, s * 0.54 - 0.07, s * 0.54 + 0.07, y + 1.42, y + 1.54, 0, z0 - 0.02, BALKEN, ''); }
    m.gable(0, y + 1.52, z0 / 2 - 0.02, 1.26, z0, 0.62, { axis: 'z', ...DACH.schindel, ov: 0.13, og: 0.1, th: 0.06, gable: HOLZ });
  });
  // Treppenturm: Achteck, ein Geschoss hoeher als der Saal, flaches Dach
  m.at(-0.66, 0, 0.02, PI / 8, m => {
    const r = 0.84, T = 6.9, n = 8, f = { flat: true }; m.cyl(0, 0, 0, r + 0.17, r + 0.04, 0.8, n, { c: S.plinth, lay: LAY.RUBBLE, skip: 't', ...f }); for (let i = 0; i < 4; i++) m.cyl(0, 0.8 + (T - 0.8) * i / 4, 0, r, r, (T - 0.8) / 4, n, { c: S.stone, lay: LAY.ASHLAR, skip: 't', ...f }); for (const [y, e] of [[y1, 0.06], [4.2, 0.05], [T - 0.12, 0.1]]) m.cyl(0, y, 0, r + e, r + e, 0.13, n, { ...KAPPE, bottom: true, ...f }); m.cyl(0, T, 0, r + 0.2, 0.02, 1.2, n, { ...DACH.schiefer, bottom: true, ...f });
    for (let i = -1; i < 3; i++) m.at(0, 0, 0, (i + 0.5) * PI / 4 - PI / 4, m => { const w = r * cos(PI / 8); if (i === 1) bogentuer(m, 0, 0.08, w + 0.1, 0.44, 0.98); else spalt(m, 0, 1.0 + 0.5 * (i + 1), w - 0.01, 0.46); spalt(m, 0, 2.5 + 0.45 * (i + 1), w - 0.01, 0.5); bogenfenster(m, 0, T - 1.05, w - 0.02, 0.24, 0.62); });
  });
  // Kueche am Fuss des Bergfrieds
  m.at(-2.86, 0, -0.02, 0, m => {
    const w = 2.35, d = 1.5, h = 1.62; kiste(m, -w / 2, w / 2, -0.2, h, -d / 2, d / 2, { c: P.rubble, lay: LAY.RUBBLE }, 'bt'); m.lean(0, h, 0.02, w + 0.08, d + 0.06, 0.95, { ...DACH.schindel, ov: 0.2, sides: { c: P.rubble, lay: LAY.RUBBLE } }); m.at(0, 0, d / 2, 0, m => { bogentuer(m, 0.5, 0.04, 0, 0.54, 1.08); bogenfenster(m, -0.55, 0.62, 0, 0.3, 0.52, { laden: true }); fackel(m, 0.02, 1.0, 0.02); }); m.at(-w / 2, 0, 0, -PI / 2, m => { spalt(m, 0.1, 0.75, 0, 0.42); }); m.chimney(-0.72, h + 0.1, -0.3, 1.9, { c: P.rubble, t: 0.46 });
  });
  // Hofmauern, rechts mit gedecktem Wehrgang: dort verdeckt er weder Feuer noch Tor
  const hm = 2.1; m.at(4.2, 0, 0, PI / 2, m => { kiste(m, -4.38, -0.08, -0.3, hm, -0.17, 0.17, { c: S.stone, lay: LAY.ASHLAR }, 'bt'); kiste(m, -4.42, -0.2, -0.3, 0.55, 0.15, 0.25, { c: S.plinth, lay: LAY.RUBBLE }, 'bn'); hurdengang(m, -4.44, -1.0, hm - 0.04, 0.84, 1.0); }); hofmauer(m, 1.26, 4.2, 4.08, 4.2, 1.15); hofmauer(m, -4.34, 4.2, -1.26, 4.2, 1.15); hofmauer(m, -4.2, 0.7, -4.2, 4.1, 1.15);
  // Torbau mit Wurferker
  // Leave room for the lateral path behind the gate, including projecting stones.
  m.at(0, 0, 4.15, 0, m => {
    const segments = 9, hx = 1.28, hz = 0.31, T = 3.2, r = 0.72, yk = 1.36, st = { c: S.stone, lay: LAY.ASHLAR };
    for (const q of [0, PI]) m.at(0, 0, 0, q, m => {
      torwand(m, -hx, hx, 0, T, hz, r, yk, { segments, n: 2 });
      m.at(0, 0, hz, 0, m => bogensteine(m, r, yk, 0, segments, 0.2, { e: 0.06 }));
    });
    for (const s of [-1, 1]) m.at(s * hx, 0, 0, s * PI / 2, m => kiste(m, -hz, hz, -0.2, T, -0.02, 0, st, 'nbtew'));
    durchfahrt(m, r, yk, -hz, hz, { segments });
    kiste(m, -hx - 0.07, hx + 0.07, T, T + 0.12, -hz - 0.07, hz + 0.07, KAPPE, ''); for (const x of [-1.08, 0, 1.08]) zinne(m, x, hz + 0.02, 0.46, T + 0.12, 0.5, { spalt: true });
    { const y = 2.28, k = 0.42, w = 0.72, H = { c: P.oakLight, lay: LAY.TIMBER }; for (const x of [-0.64, 0.64]) { balken(m, x, y - 0.05, hz - 0.1, x, y - 0.05, hz + k + 0.06, 0.1, H); stab(m, x, y - 0.48, hz - 0.025, x, y - 0.08, hz + k * 0.8, 0.08, H); } bretter(m, -w, w, y, y + 0.72, hz + k, 0.24); for (const s of [-1, 1]) kiste(m, s * w - 0.025, s * w + 0.025, y, y + 0.72, hz, hz + k, HOLZ, ''); for (const x of [-0.36, 0.36]) luecke(m, x, y + 0.32, hz + k + 0.034, 0.26, 0.2); m.lean(0, y + 0.72, hz + k / 2, w * 2, k, 0.3, { ...DACH.schindel, ov: 0.1, sides: HOLZ }); }
    for (const s of [-1, 1]) fackel(m, s * 1.02, 1.2, hz + 0.02);
  });
  lagerfeuer(m); ziehbrunnen(m, 3.42, 1.6); m.barrel(3.84, 0.02, 2.5); m.barrel(3.82, 0.02, 2.86, 0.13, 0.32); m.crate(-3.8, 0.02, 1.02, 0.34); m.crate(-3.78, 0.29, 1.04, 0.25); m.logs(-3.55, 0.03, 3.86, 0.6, 3, { r: 0.07 }); staender(m, 3.62, 0.02, 3.92, PI); verwittern(m, 0.8);
}

// ---------- 8. MODELS ----------
const pose = f => ({ when: 'gate', pose: f });
// Bauhilfen fuer andere Bauweisen (orden-burg.js)
export { q4, kiste, vieleck, seiten, wand, torwand, durchfahrt, bogenpunkte, bogensteine, sockelstueck, sockel, gatter, fahne, fackel, banner, deckel, steinhaufen, staender };
// Bauhilfen fuer die Formen in tuerme.js
export { S, DACH, KAPPE, EISEN, BALKEN, HOLZ, LADEN, BO, mix, dim, stab, balken, zinne, spalt, bogenfenster, turmtuer, eckquader, mauer4, rundbossen, knauf, leiter, efeu, verwittern, lookout };

export const MODELS = alsBau({ keep: { make: (m, v, l = 0) => [keep0, keep1, keep2][min(2, max(0, l))](m) },
  turret: { variants: 2, make: turret }, towerSq: { variants: 2, make: towerSq, parts: towerFlag() }, towerRd: { make: towerRd, parts: towerFlag() }, towerGr: { make: towerGr, parts: [{ name: 'fahne', when: 'fahne', make: k => fahne(k, 0, 0, 0, 2.6, 1.4, 0.78) }] }, lookout: { make: lookout },
  gateWood: { make: gateWood, parts: [{ name: 'fluegelL', when: 'gate', turn: [0, -PI / 2, 0], make: k => { k.rotY(PI / 2); torfluegel(k, 0.5, 2.05, 1); } }, { name: 'fluegelR', when: 'gate', turn: [0, PI / 2, 0], make: k => { k.rotY(-PI / 2); torfluegel(k, 0.5, 2.05, -1); } }] },
  gate1: { make: gate1, parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] },
  gate2: { make: gate2, parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
  bridge: { make: bridge, parts: [{ name: 'klappe', when: 'gate', turn: [-KW, 0, 0], make: klappe }, { name: 'rute', when: 'gate', turn: [-KW, 0, 0], make: rute }, { name: 'kette', ...pose(g => [0, KL * sin(KW * g), KL * (cos(KW * g) - 1), 0, 0, 0]), make: kette }] },
  stairs: { variants: 2, make: stairs }, pit: { make: pit }, logs: { make: rollen }, brazier: { make: brazier }, oil: { make: oilFuss, parts: [{ name: 'kessel', when: 'aim', make: oil }] }, kennel: { make: kennel }, ballista: { make: fussBallista }, mangonel: { make: fussMange } });
// Bauhilfen fuer die Hauptburgen der Burgherren (kern-1.js bis kern-3.js)
export { gurt, kragsteine, kragkranz, zinnenkranz, zinnenbogen, biforium, bogentuer, bohlen, hofmauer, eckwarte, zelt, kegel, gaube, strebe, pflaster, ziehbrunnen, busch, halme, wappen, bank, rundschild, stamm, torfluegel, saeule, putzwand, GLUT, GOLD, TRAUF, ZD, BR, ZH };
