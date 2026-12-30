// Bauweise des Koenigreichs Polen zur Zeit Kasimirs des Grossen: Feldstein mit Ecken, Baendern und Boegen aus Backstein, Schindeln, Wehrkronen aus Bohlen.
// Vorbilder: Kruszwica (freistehender Achteckturm, Haus mit doppeltem Satteldach, vieleckige Ringmauer) und Bedzin (runder Bergfried). Belege in docs/research/ordensland.md, Abschnitt 11.
// Grundflaechen, Plattformhoehen, Luecken der Schuetzen, Tueren und Ankerpunkte wie in burg.js, die Hauptburg nutzt dessen Hof mit Feuer.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { Vector3 } from '../../../lib/three.webgpu.js';
import { FELDWAND } from '../mauer-orden.js';
import { spitz, flaeche, gewaende, fenster, zacken, FORM } from './ordensland.js';
import { schlitz, WAND } from './orden-burg.js';
import { tor, reihe, brunnen, hofboden, kamin, treppe } from './orden-haus.js';
import { towerFlag, q4, kiste, seiten, torwand, durchfahrt, gateApron, bogensteine, gatter, fahne, fackel, banner, deckel, steinhaufen, staender, lagerfeuer } from './burg.js';

const PI = Math.PI, { cos, sin, tan, max, min, round, hypot, atan2 } = Math, dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const STEIN = { c: FELDWAND, lay: LAY.RUBBLE }, FUSS = { c: dim(P.rubble, 0.86), lay: LAY.RUBBLE }, SCHINDEL = { c: mix(P.shingle, P.oak, 0.35), lay: LAY.SHINGLE }, ZIEGEL = { c: P.brickDark, lay: LAY.BRICK };
const HOLZ = { c: P.oak, lay: LAY.TIMBER }, GRAU = { c: P.woodGrey, lay: LAY.PLANKS }, BRAUN = { c: mix(P.woodGrey, P.oakLight, 0.6), lay: LAY.PLANKS }, TOR = { c: P.oak, lay: LAY.PLANKS }, EISEN = { c: P.iron, lay: LAY.METAL }, DUNKEL = { c: lin('#17161a'), noAO: true };
const BOGEN = { c1: P.brickDark, c2: P.brickPale || P.brick }, W8 = cos(PI / 8), S8 = tan(PI / 8), acht = (m, x, y, z, r0, r1, h, o) => m.at(x, 0, z, PI / 8, m => m.cyl(0, y, 0, r0 / W8, r1 / W8, h, 8, { flat: true, ...o }));

// ---------- Mauerwerk ----------
const schaft = (m, hx, hz, y0, y1, o = STEIN) => { const n = max(1, round((y1 - y0) / 1.5)); for (let i = 0; i < n; i++) m.box(0, y0 + (y1 - y0) * i / n, 0, hx * 2, (y1 - y0) / n, hz * 2, { ...o, skip: 'bt' }); };
const sockel = (m, hx, hz, h, a) => m.box(0, -0.35, 0, (hx + a) * 2, h + 0.35, (hz + a) * 2, { ...FUSS, taper: a + 0.002 });
// Ecken aus Backstein, abwechselnd lang und kurz in den Feldstein verzahnt
function ecken(m, hx, hz, y0, y1, L = [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
  const n = max(1, round((y1 - y0) / 0.4)), h = (y1 - y0) / n, e = 0.022; for (const [a, b] of L) for (let i = 0; i < n; i++) { const l = (i & 1) === (a * b > 0 ? 0 : 1), w = l ? 0.44 : 0.27, d = l ? 0.27 : 0.44; m.box(a * (hx + e - w / 2), y0 + h * i, b * (hz + e - d / 2), w, h, d, { ...WAND, c: dim(P.brick, 0.92 + 0.14 * m.rnd()), skip: 'bt' + (a > 0 ? 'w' : 'e') + (b > 0 ? 'n' : 's') }); }
}
const band = (m, hx, hz, y, h = 0.16, e = 0.03) => m.box(0, y, 0, (hx + e) * 2, h, (hz + e) * 2, { ...WAND, skip: '' });
// Spitzbogentuer mit Backsteingewaende vor der Wand
function tuer(m, x, z, w = 0.5, h = 1.02, e = 0.16) { const L = spitz(x, 0.08, w, h); m.box(x, -0.1, z + e / 2, w + 0.42, h + 0.42, e, { ...STEIN, skip: 'bn' }); m.box(x, h + 0.32, z + e / 2, w + 0.5, 0.07, e + 0.06, { ...ZIEGEL, skip: 'n' }); flaeche(m, L, z + e + 0.01, TOR); gewaende(m, L, z + e + 0.025, 0.11, WAND); for (const y of [0.34, 0.7]) m.beam(x - w * 0.42, y, z + e + 0.022, x + w * 0.3, y, z + e + 0.022, 0.035, EISEN); m.box(x, -0.1, z + e + 0.1, w + 0.3, 0.19, 0.22, { c: P.stoneCap, lay: LAY.PLAIN }); }

// ---------- Wehrkrone aus Bohlen ----------
// Bohlenwand nach +z zwischen x0 und x1: hoch auf den Kachelgrenzen, niedrig in Kachelmitte, dort steht der Schuetze
function bohlenwand(m, n, L, d, T) {
  const brett = (a, b, h) => { const g = m.rnd(); m.box((a + b) / 2, T - 0.22, d, b - a - 0.012, h + 0.22 + 0.05 * g, 0.055, { ...(g > 0.55 ? GRAU : BRAUN), c: dim(g > 0.55 ? GRAU.c : BRAUN.c, 0.84 + 0.3 * m.rnd()), skip: 'b' }); };
  for (let k = 0; k <= n; k++) { const x = k - n / 2, a = k ? x - 0.27 : -L, b = k < n ? x + 0.27 : L; brett(a, k && k < n ? x : (a + b) / 2, 0.92); brett(k && k < n ? x : (a + b) / 2, b, 0.92); if (k < n) brett(b, x + 0.73 > L ? L : x + 0.73, 0.42); }
  m.beam(-L, T + 0.32, d + 0.045, L, T + 0.32, d + 0.045, 0.07, HOLZ); for (let k = 0; k <= n; k++) { const x = max(-L + 0.06, min(L - 0.06, k - n / 2)); m.beam(x, T, d - 0.07, x, T + 0.98, d - 0.07, 0.085, HOLZ); }
}
function holzkrone(m, hx, hz, HX, HZ, nx, nz, T, ohne = []) {
  m.box(0, T - 0.07, 0, HX * 2, 0.07, HZ * 2, { ...GRAU, skip: '' });
  seiten(m, (m, r) => {
    const w = r & 1 ? hz : hx, W = r & 1 ? HZ : HX, d = r & 1 ? hx : hz, D = r & 1 ? HX : HZ, n = max(2, round(w * 2 / 0.62)); for (let i = 0; i <= n; i++) { const x = -w + 0.1 + (2 * w - 0.2) * i / n; m.beam(x, T - 0.15, d - 0.2, x, T - 0.15, D + 0.09, 0.13, HOLZ); if (i % 2 === 0 || n < 5) m.beam(x, T - 0.72, d - 0.02, x, T - 0.2, D - 0.03, 0.095, HOLZ); }
    if (ohne.includes(r)) { m.beam(-W, T + 0.5, D - 0.06, W, T + 0.5, D - 0.06, 0.07, HOLZ); for (let i = 0; i <= 3; i++) m.beam(-W + 0.06 + (2 * W - 0.12) * i / 3, T, D - 0.06, -W + 0.06 + (2 * W - 0.12) * i / 3, T + 0.52, D - 0.06, 0.08, HOLZ); } else bohlenwand(m, r & 1 ? nz : nx, W, D, T);
  });
}
// Achteckige Wehrkrone mit zwoelf Luecken wie beim Rundturm
function achtkrone(m, r, R, T) {
  acht(m, 0, T - 0.07, 0, R, R, 0.07, { ...GRAU, bottom: true }); const H = 2 * R * S8; for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => { for (const x of [-0.5, 0, 0.5]) { m.beam(x, T - 0.15, r - 0.2, x, T - 0.15, R + 0.08, 0.13, HOLZ); m.beam(x, T - 0.72, r - 0.02, x, T - 0.2, R - 0.03, 0.095, HOLZ); }
    // Schuetzen stehen bei 15 Grad plus Vielfachen von 30: gerade Seiten haben zwei Luecken, schraege eine
    const g = i & 1 ? [0] : [-1, 1].map(s => s * R * tan(PI / 12)), K = [-H / 2]; for (const x of g) K.push(x - 0.22, x + 0.22); K.push(H / 2); for (let k = 0; k + 1 < K.length; k++) { const a = K[k], b = K[k + 1], n = max(1, round((b - a) / 0.3)); for (let q = 0; q < n; q++) { const u = a + (b - a) * q / n, v = a + (b - a) * (q + 1) / n, z = m.rnd(); m.box((u + v) / 2, T - 0.22, R, v - u - 0.01, (k & 1 ? 0.42 : 0.92) + 0.22 + 0.05 * z, 0.055, { ...GRAU, c: dim(z > 0.55 ? GRAU.c : BRAUN.c, 0.84 + 0.3 * m.rnd()), skip: 'b' }); } }
    m.beam(-H / 2, T + 0.32, R + 0.045, H / 2, T + 0.32, R + 0.045, 0.07, HOLZ); }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, (i + 0.5) * PI / 4, m => m.beam(0, T - 0.2, R / W8 - 0.05, 0, T + 1.0, R / W8 - 0.05, 0.1, HOLZ));
}

// ---------- Tuerme ----------
function turret(m, v) {
  const h = 1.2, T = 4.6; sockel(m, h, h, 0.55, 0.14); schaft(m, h, h, 0.53, T - 0.12); ecken(m, h, h, 0.55, T - 0.75); band(m, h, h, 2.55); holzkrone(m, h, h, 1.52, 1.52, 3, 3, T);
  seiten(m, (m, r) => { if (r) schlitz(m, 0, 1.3, h, 0.6); schlitz(m, r & 1 ? 0.35 : -0.35, 2.95, h, 0.6); }); tuer(m, 0.28, h); deckel(m, -0.62, T, -0.62); m.barrel(v ? -0.95 : 0.95, T, -0.95, 0.12, 0.3); steinhaufen(m, v ? 0.95 : -0.95, T, 0.95, 0.065, 6);
}
function towerSq(m) {
  const h = 1.64, T = 5.8; sockel(m, h, h, 0.75, 0.18); schaft(m, h, h, 0.73, T - 0.12); ecken(m, h, h, 0.75, T - 0.75); for (const y of [2.5, 4.05]) band(m, h, h, y); holzkrone(m, h, h, 2.04, 2.04, 4, 4, T);
  seiten(m, (m, r) => { for (const x of [-0.8, 0.8]) schlitz(m, x, 4.4, h, 0.6); if (r) { fenster(m, 0, 2.95, h, 0.36, 0.8); schlitz(m, 0, 1.4, h, 0.65); } else for (const x of [-0.8, 0.8]) schlitz(m, x, 2.95, h, 0.6); }); tuer(m, 0, h, 0.52, 1.05, 0.2); schildAdler(m, 0, 3.4, h, 0.78); for (const s of [-1, 1]) fackel(m, s * 0.74, 1.3, h + 0.02);
  m.anchor('fahne', -1.7, T, -1.7); m.anchor('mount', 0, T, 0); deckel(m, -1.05, T, 1.05); m.barrel(1.45, T, -1.45, 0.12, 0.31); steinhaufen(m, -1.45, T, 1.45, 0.07, 9);
}
// Rotes Schild mit weissem Vogel, aus wenigen Flaechen
function schildAdler(m, x, y, z, s) {
  const L = [[-0.42, 0.5], [-0.42, -0.1], [-0.3, -0.38], [0, -0.6], [0.3, -0.38], [0.42, -0.1], [0.42, 0.5]].map(([a, b]) => [x + a * s, y + b * s]), W = { c: P.plaster, lay: LAY.PLASTER, noAO: true }, f = K => { flaeche(m, K.map(([a, b]) => [x + a * s, y + b * s]), z + 0.038, W); }; flaeche(m, L, z + 0.03, { c: lin('#7e2620'), lay: LAY.PLASTER, noAO: true }); gewaende(m, L, z + 0.03, 0.06); m.beam(L[6][0], L[6][1], z + 0.03, L[0][0], L[0][1], z + 0.03, 0.06, { ...FORM, open: true });
  f([[0, -0.3], [0.09, -0.02], [0.06, 0.22], [-0.06, 0.22], [-0.09, -0.02]]); f([[-0.05, 0.22], [0.05, 0.22], [0.05, 0.33], [-0.02, 0.36], [-0.12, 0.3]]); f([[-0.1, -0.44], [0.1, -0.44], [0, -0.24]]); for (const q of [-1, 1]) { const K = [[0.06, 0.02], [0.3, -0.24], [0.33, 0.1], [0.24, 0.32], [0.15, 0.2], [0.06, 0.18]].map(([a, b]) => [a * q, b]); f(q > 0 ? K : K.reverse()); }
}
// Viereckiger Fuss aus Feldstein, darueber ein Achteck aus Backstein
function towerRd(m) {
  const r = 1.62, T = 6.0, y0 = 2.5, y1 = 3.15; sockel(m, r, r, 0.75, 0.2); schaft(m, r, r, 0.73, y0); ecken(m, r, r, 0.75, y0); band(m, r, r, y0 - 0.1, 0.14, 0.04);
  acht(m, 0, y0, 0, r, r, 1.15, { ...WAND, skip: 't' }); acht(m, 0, y0 + 1.15, 0, r, r, T - 0.1 - y0 - 1.15, { ...WAND, skip: 't' }); const k = r * S8; for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const A = [a * r, y0 + 0.04, b * r], B = [a * r, y1 + 0.35, b * k], C = [a * k, y1 + 0.35, b * r]; dreieck(m, a * b > 0 ? [A, B, C] : [A, C, B], ZIEGEL); }
  for (const y of [4.1]) acht(m, 0, y, 0, r + 0.03, r + 0.03, 0.12, { ...FORM, bottom: true }); for (let i = 0; i < 8; i++) m.at(0, 0, 0, i * PI / 4, m => { schlitz(m, 0, i & 1 ? 4.4 : 3.2, r, 0.6); if (i && !(i & 1)) schlitz(m, 0, 1.3, r, 0.6); });
  achtkrone(m, r, 2.05, T); tuer(m, 0, r, 0.52, 1.05, 0.22); schildAdler(m, 0, 2.0, r + 0.01, 0.56); for (const s of [-1, 1]) fackel(m, s * 0.74, 1.3, r + 0.02);
  m.anchor('fahne', 0, T, -1.72); m.anchor('mount', 0, T, 0); deckel(m, 1.2, T, -0.1); m.barrel(-1.3, T, 1.1, 0.12, 0.3); steinhaufen(m, -1.5, T, -0.7, 0.07, 6);
}
const V = (x, y, z) => new Vector3(x, y, z), dreieck = (m, [a, b, c], o) => m.tri3(V(...a), V(...b), V(...c), o);

// ---------- Tore ----------
const archSegments = 11;
const torseite = (m, x0, x1, y1, z, r, yk, sp) => { torwand(m, x0, x1, 0, y1, z, r, yk, { ...STEIN, spitz: sp, segments: archSegments }); m.at(0, 0, z, 0, m => { bogensteine(m, r, yk, 0, archSegments, 0.16, { ...BOGEN, spitz: sp, e: 0.05 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const w = i & 1 ? 0.16 : 0.26; kiste(m, s > 0 ? r : -r - w, s > 0 ? r + w : -r, yk * i / 5, yk * (i + 1) / 5, 0, 0.05, { ...WAND, c: dim(P.brick, 0.9 + 0.16 * m.rnd()) }, 'bn'); } }); };
function gate1(m) {
  const hx = 1.38, hz = 1.28, T = 4.4, r = 0.5, yk = 1.55, sp = 1.3; seiten(m, m => { q4(m, -hz - 0.14, -0.35, hx + 0.14, hz + 0.14, -0.35, hx + 0.14, hz, 0.6, hx + 0.01, -hz, 0.6, hx + 0.01, FUSS); kiste(m, -hz, hz, 0.55, T - 0.1, hx - 0.02, hx, STEIN, 'nbtew'); schlitz(m, 0, 1.4, hx, 0.6); fenster(m, 0, 2.75, hx, 0.36, 0.8); }, [1, 3]);
  for (const q of [0, 2]) m.at(0, 0, 0, q * PI / 2, m => torseite(m, -hx, hx, T - 0.1, hz, r, yk, sp)); durchfahrt(m, r, yk, -hz, hz, { ...STEIN, spitz: sp, segments: archSegments }); ecken(m, hx, hz, 0, T - 0.75); band(m, hx, hz, 2.5, 0.14, 0.03); holzkrone(m, hx, hz, 1.53, 1.5, 3, 3, T, [2]);
  schildAdler(m, 0, 3.15, hz, 0.7); for (const s of [-1, 1]) { schlitz(m, s * 0.8, 2.85, hz, 0.55); fackel(m, s * 0.86, 1.3, hz + 0.02); } m.anchor('gatter', 0, 1.78, hz - 0.26); fahne(m, -1.2, T, 1.1, 2.1, 1.1, 0.6); deckel(m, 0.9, T, -0.75); m.barrel(-1.15, T, -1.05, 0.12, 0.3); steinhaufen(m, -0.98, T, 1.05, 0.065, 6);
}
// Grosses Tor: rechteckiger Block, vorn zwei schwere Pfeilertuerme, darueber eine durchgehende Wehrplatte aus Holz
function gate2(m) {
  const hx = 2.8, zb = -2.26, zf = 1.02, zv = 2.14, T = 5.6, r = 0.95, yk = 1.55, sp = 1.15, yp = T - 0.1, zm = (zb + zv) / 2, Z = (zv - zb) / 2; torseite(m, -1.06, 1.06, yp, zf, r, yk, sp); m.at(0, 0, 0, PI, m => torseite(m, -hx, hx, yp, -zb, r, yk, sp)); durchfahrt(m, r, yk, zb, zf, { ...STEIN, spitz: sp, segments: archSegments });
  for (const s of [-1, 1]) {
    const c = s * (hx + 1.04) / 2, w = (hx - 1.04) / 2; m.at(c, 0, (zf + zv) / 2, 0, m => { m.box(0, -0.35, 0.06, w * 2 + 0.24, 1.1, zv - zf + 0.12, { ...FUSS, taper: 0.1 }); m.box(0, 0.7, 0, w * 2, yp - 0.7, zv - zf, { ...STEIN, skip: 'bt' }); m.at(0, 0, 0, 0, m => ecken(m, w, (zv - zf) / 2, 0.75, T - 0.75, [[1, 1], [-1, 1]])); schlitz(m, 0, 1.5, (zv - zf) / 2, 0.65); fenster(m, 0, 3.1, (zv - zf) / 2, 0.4, 0.95); });
    m.at(0, 0, 0, s * PI / 2, m => { const a = s > 0 ? -zf : zb, b = s > 0 ? -zb : zf; kiste(m, min(a, b), max(a, b), 0.7, yp, hx - 0.02, hx, STEIN, 'nbtew'); q4(m, min(a, b), -0.35, hx + 0.14, max(a, b), -0.35, hx + 0.14, max(a, b), 0.75, hx + 0.01, min(a, b), 0.75, hx + 0.01, FUSS); for (const q of [-1.5, 0.1]) { schlitz(m, -s * q, 1.5, hx, 0.6); fenster(m, -s * q, 3.1, hx, 0.4, 0.95); } });
  }
  ecken(m, hx, -zb, 0, T - 0.75, [[1, -1], [-1, -1]]); m.at(0, 0, zm, 0, m => { for (const s of [-1, 1]) kiste(m, s > 0 ? 1.04 : -hx - 0.03, s > 0 ? hx + 0.03 : -1.04, 2.55, 2.71, Z - (zv - zf), Z + 0.03, WAND, ''); for (const s of [-1, 1]) kiste(m, s > 0 ? hx - 0.1 : -hx - 0.03, s > 0 ? hx + 0.03 : -hx + 0.1, 2.55, 2.71, -Z - 0.03, Z, WAND, ''); kiste(m, -hx, hx, 2.95, 3.09, -Z - 0.03, -Z + 0.1, WAND, ''); });
  m.at(0, 0, (zb - 0.18 + 2.4) / 2, 0, m => holzkrone(m, hx, Z, 2.98, (2.4 - zb + 0.18) / 2, 6, 5, T, [2])); m.beam(-1.1, T - 0.3, zv - 0.12, 1.1, T - 0.3, zv - 0.12, 0.24, HOLZ); for (const s of [-1, 1]) m.beam(s * 1.02, T - 1.4, zv - 0.12, s * 0.4, T - 0.38, zv - 0.12, 0.15, HOLZ);
  m.at(0, 0, 0, PI, m => { tuer(m, 2.05, -zb, 0.5, 1.02, 0.14); for (const x of [-1.9, 0, 1.9]) fenster(m, x, 3.5, -zb, 0.42, 0.95); for (const s of [-1, 1]) fackel(m, s * 1.36, 1.4, -zb + 0.02); }); schildAdler(m, 0, 3.6, zf, 0.95);
  banner(m, 0, 5.0, zv + 0.02, 0.8, 1.1, { frei: true }); fahne(m, 2.0, T, 2.0, 2.7, 1.35, 0.74); for (const s of [-1, 1]) m.anchor('gatter', 0, 1.86, s > 0 ? zf - 0.3 : zb + 0.3);
  gateApron(m, zf, P.cobble || P.rubble);
  deckel(m, -1.95, T, -0.4); deckel(m, 1.95, T, -0.4); m.barrel(-0.2, T, zb + 0.35, 0.13, 0.33); m.barrel(0.12, T, zb + 0.31, 0.11, 0.28); steinhaufen(m, 0.98, T, 1.8, 0.07, 9); staender(m, 1.0, T, zb + 0.3, 0);
}

// ---------- Hauptburg ----------
// Bergfried mit gedeckter Hurde. n = 16 rund aus Feldstein, 8 = Achteck aus Backstein auf Feldstein
function bergfried(m, x, z, r, T, n, dach) {
  m.at(x, 0, z, n === 8 ? PI / 8 : 0, m => {
    const k = n === 8 ? 1 / W8 : 1, F = n === 8, f = { flat: F }, y1 = F ? 3.6 : T - 0.3; m.cyl(0, -0.35, 0, (r + 0.2) * k, (r + 0.01) * k, 1.35, n, { ...FUSS, ...f, skip: 't' }); for (let y = 0.98; y < y1 - 0.01;) { const h = min(1.6, y1 - y); m.cyl(0, y, 0, r * k, r * k, h, n, { ...STEIN, ...f, skip: 't' }); y += h; } for (let y = y1; y < T - 0.31;) { const h = min(1.6, T - 0.3 - y); m.cyl(0, y, 0, r * k, r * k, h, n, { ...WAND, ...f, skip: 't' }); y += h; }
    for (let y = F ? y1 - 0.08 : 2.9; y < T - 1.2; y += F ? 2.7 : 2.4) m.cyl(0, y, 0, (r + 0.035) * k, (r + 0.035) * k, 0.15, n, { ...(F ? FORM : WAND), ...f, bottom: true });
    const N = F ? 8 : 12, R = r + 0.46; for (let i = 0; i < N * (F ? 2 : 1); i++) m.at(0, 0, 0, F ? ((i >> 1) + 0.5) * PI / 4 : i * 2 * PI / N, m => { const x = F ? (i & 1 ? 0.4 : -0.4) : 0; m.beam(x, T - 0.1, r - 0.1, x, T - 0.1, R + 0.1, 0.13, HOLZ); m.beam(x, T - 0.75, r - 0.02, x, T - 0.14, R - 0.04, 0.1, HOLZ); });
    const KR = F ? k : 1 / cos(PI / 12), NR = F ? 8 : 12; m.at(0, 0, 0, F ? 0 : PI / 12, m => { m.cyl(0, T - 0.04, 0, R * KR, R * KR, 1.24, NR, { ...BRAUN, flat: true, bottom: true }); for (const y of [T, T + 1.12]) m.cyl(0, y, 0, (R + 0.04) * KR, (R + 0.04) * KR, 0.1, NR, { ...HOLZ, flat: true, bottom: true }); m.cyl(0, T + 1.18, 0, (R + 0.3) * KR, 0.02, dach, NR, { ...SCHINDEL, flat: true, bottom: true }); });
    for (let i = 0; i < NR; i++) m.at(0, 0, 0, (i + (F ? 0.5 : 0)) * 2 * PI / NR, m => { for (const x of F ? [-0.36, 0.36] : [0]) kiste(m, x - 0.15, x + 0.15, T + 0.56, T + 0.84, R + 0.004, R + 0.014, DUNKEL, 'nbtew'); m.beam(-R * tan(PI / NR), T, R + 0.03, -R * tan(PI / NR), T + 1.2, R + 0.03, 0.09, HOLZ); });
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, (F ? 0.5 * PI / 4 : 0) + i * PI / 2 + PI / 4, m => { schlitz(m, 0, T * 0.62, r * (F ? 1 : 0.995), 0.6); schlitz(m, 0, 1.7, r, 0.6); }); m.blob(0, T + 1.2 + dach, 0, 0.08, { c: P.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); m.flag(0, T + 1.15 + dach, 0, 1.4, 0.8, { pole: 1.5, herr: 1 });
  });
}
// hoch gelegener Eingang mit Holztreppe
function hocheingang(m, x, z, r, y) {
  // Local -x leads into the courtyard. The opposite flight would pierce the rear wall.
  m.at(x, 0, z, PI / 2, m => {
    const n = round(y / 0.24), rise = y / (n + 1), run = 0.21, end = 0.4 + (n + 1) * run;
    m.at(0, y, r + 0.005, 0, m => tor(m, 0.5, 0.98));
    m.box(0, y - 0.08, r + 0.24, 0.95, 0.08, 0.58, { ...GRAU, skip: '' });
    for (const s of [-0.4, 0.4]) m.beam(s, -0.1, r + 0.48, s, y + 0.72, r + 0.48, 0.09, HOLZ);
    m.beam(-0.4, y + 0.66, r + 0.48, 0.4, y + 0.66, r + 0.48, 0.06, HOLZ);
    for (let i = 1; i <= n; i++) m.box(-0.4 - i * run, y - i * rise - 0.06, r + 0.27, run, 0.06, 0.46, { ...GRAU, skip: '' });
    for (const offset of [0.08, 0.46]) m.beam(-0.4, y - 0.09, r + offset, -end, -0.09, r + offset, 0.09, HOLZ);
    m.beam(-0.4, y + 0.66, r + 0.48, -end, 0.66, r + 0.48, 0.06, HOLZ);
    m.beam(-end, 0, r + 0.48, -end, 0.7, r + 0.48, 0.07, HOLZ);
  });
}
// Steinhaus, Laengsachse z, Giebel aus Backstein. x-Seiten und Front ueber Rueckrufe
function steinhaus(m, x, z0, z1, B, y1, h, o = {}) {
  const L = z1 - z0; m.at(x, 0, (z0 + z1) / 2, 0, m => {
    if (!o.nurDach) { sockel(m, B / 2, L / 2, 0.7, 0.13); schaft(m, B / 2, L / 2, 0.68, y1); ecken(m, B / 2, L / 2, 0.7, y1); band(m, B / 2, L / 2, y1 - 0.14, 0.15, 0.05); }
    for (const q of o.dach || [[0, B]]) { m.gable(q[0], y1, 0, q[1], L + 0.02, h, { axis: 'z', ...SCHINDEL, ov: 0.2, og: 0.1, sag: 0.05, gable: WAND, ridgeC: P.oak }); for (const s of [1, -1]) m.at(q[0], y1, s * (L / 2 + 0.01), s > 0 ? 0 : PI, m => { fenster(m, 0, h * 0.22, 0.01, 0.34, 0.75); for (const e of [-1, 1]) schlitz(m, e * q[1] * 0.24, h * 0.14, 0.01, 0.45); }); }
    if (o.vorn) m.at(0, 0, L / 2, 0, o.vorn); if (o.rechts) m.at(B / 2, 0, 0, PI / 2, o.rechts); if (o.links) m.at(-B / 2, 0, 0, -PI / 2, o.links); if (o.hinten) m.at(0, 0, -L / 2, PI, o.hinten);
  });
}
// Ringmauer als Vieleck: Feldstein, Backsteinband, Zinnen mit Backsteinplatten
function ring(m, K, h, zinnen) {
  for (let i = 0; i + 1 < K.length; i++) { const [ax, az] = K[i], [bx, bz] = K[i + 1], L = hypot(bx - ax, bz - az), t = 0.38; if (K[i][2]) continue; m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(-(bz - az), bx - ax), m => {
    m.box(0, -0.35, 0, L + 0.1, 0.85, t + 0.2, { ...FUSS, taper: 0.088 }); m.box(0, 0.48, 0, L + 0.06, h - 0.48, t, STEIN); if (zinnen) { kiste(m, -L / 2, L / 2, h - 0.2, h - 0.06, -t / 2 - 0.04, t / 2 + 0.04, WAND, ''); const n = max(1, round(L / 0.82)); for (let k = 0; k < n; k++) { const x = -L / 2 + L * (k + 0.5) / n; m.box(x, h, t / 2 - 0.12, 0.46, 0.5, 0.24, STEIN); m.box(x, h + 0.5, t / 2 - 0.12, 0.54, 0.08, 0.32, { ...ZIEGEL, skip: '' }); } } else m.gable(0, h, 0, L + 0.06, t, 0.22, { ...SCHINDEL, ov: 0.1, og: 0, th: 0.05, gable: STEIN }); }); }
  for (const [x, z] of K) { m.box(x, -0.35, z, 0.56, h + 0.38, 0.56, STEIN); m.box(x, h + 0.02, z, 0.64, 0.1, 0.64, { ...ZIEGEL, skip: '' }); }
}
function blockhaus(m, x, z, w, d, h, dach, vorn) { m.box(x, -0.3, z, w + 0.1, 0.55, d + 0.1, { ...FUSS, taper: 0.03 }); m.blockbau(x, z, w, d, h, { y: 0.24, r: 0.13, c: mix(P.oak, P.oakLight, 0.5) }); m.gable(x, h + 0.24, z, w + 0.1, d + 0.1, dach, { ...SCHINDEL, ov: 0.28, og: 0.22, sag: 0.05, gable: BRAUN }); m.at(x, 0, z + d / 2, 0, vorn); }
const bank = (m, x, z, ry) => m.at(x, 0, z, ry, m => { m.box(0, 0.24, 0, 1.0, 0.06, 0.24, { ...BRAUN, skip: '' }); for (const s of [-0.38, 0.38]) m.box(s, -0.02, 0, 0.09, 0.27, 0.2, HOLZ); });

// 0 Wehrturm mit Blockhaus und niedriger Feldsteinmauer
function burg0(m) {
  bergfried(m, -2.55, -2.5, 1.45, 5.6, 16, 2.5); hocheingang(m, -2.55, -2.5, 1.45, 2.2);
  blockhaus(m, 1.95, -2.75, 4.1, 2.5, 1.75, 2.0, m => { tuerHolz(m, -0.9, 0.12); for (const x of [0.3, 1.4]) m.window(x, 0.95, 0.12, 0.4, 0.42, { shut: true }); }); kamin(m, 3.1, 2.6, -3.0, 1.6);
  ring(m, [[-0.95, 4.2, 0], [-3.2, 4.2, 0], [-4.2, 3.2, 0], [-3.85, -2.0, 0]], 1.35); ring(m, [[-2.0, -3.75, 0], [0.1, -3.75, 0]], 1.35); ring(m, [[4.2, -1.3, 0], [4.2, 3.2, 0], [3.2, 4.2, 0], [0.95, 4.2, 0]], 1.35); torpfosten(m, 1.35);
  brunnen(m, 3.3, 0.6); m.logs(2.4, 0, -1.0, 1.0, 3, { r: 0.09 }); m.barrel(3.75, 0, -1.0); m.barrel(3.45, 0, -1.05, 0.13, 0.32); bank(m, 2.15, 0.1, 0);
}
const tuerHolz = (m, x, z) => { m.box(x, 0, z, 0.72, 1.28, 0.12, HOLZ); m.box(x, 0.1, z + 0.05, 0.5, 1.02, 0.05, TOR); m.box(x, -0.05, z + 0.22, 0.8, 0.17, 0.28, { c: P.stoneCap, lay: LAY.PLAIN }); };
// Bohlentor zwischen zwei Steinpfeilern unter einem Schindeldach
function torpfosten(m, h) { for (const s of [-1, 1]) { m.box(s * 0.98, -0.3, 4.2, 0.5, 2.4, 0.56, STEIN); m.at(s * 0.98, 0, 4.2, 0, m => ecken(m, 0.25, 0.28, 0.1, 2.1, [[1, 1], [-1, 1]])); m.at(s * 0.72, 0, 4.24, s * 1.15, m => { m.box(-s * 0.36, 0.06, 0, 0.72, 1.55, 0.07, { ...TOR, skip: '' }); for (const y of [0.4, 1.2]) m.beam(-s * 0.02, y, 0.05, -s * 0.68, y, 0.05, 0.05, EISEN); }); fackel(m, s * 0.98, 1.3, 4.5); } m.gable(0, 2.12, 4.2, 2.6, 0.68, 0.66, { ...SCHINDEL, ov: 0.18, og: 0.08, gable: BRAUN }); void h; }
// Torhaus mit Satteldach quer, Gauben und Fallgatternische
function torhaus(m, y1, gauben) {
  m.at(0, 0, 3.6, 0, m => {
    const hx = 1.1, hz = 0.8, radius = 0.59, spring = 1.36, rise = 1.28;
    // The keep entrance is always traversable, including the return path from the fire.
    for (const side of [-1, 1]) {
      m.at(side * (hx + radius) / 2, 0, 0, 0, m => {
        const half = (hx - radius) / 2, inner = side < 0 ? 'e' : 'w';
        kiste(m, -half, half, -0.3, 0.55, -hz - 0.04, hz + 0.04, FUSS, 'b' + inner);
        kiste(m, -half, half, 0.55, y1, -hz, hz, STEIN, 'btns' + inner);
      });
      // Open oak leaves with two iron straps sit against the reveals.
      m.box(side * (radius - 0.045), 0.045, 0.43, 0.065, 1.31, 0.57, TOR);
      for (const y of [0.34, 1.13]) m.box(side * (radius - 0.085), y, 0.43, 0.025, 0.05, 0.53, EISEN);
    }
    durchfahrt(m, radius, spring, -hz, hz, { ...STEIN, spitz: rise, segments: archSegments });
    ecken(m, hx, hz, 0.6, y1);
    band(m, hx, hz, y1 - 0.14, 0.15, 0.05);
    m.gable(0, y1, 0, hx * 2, hz * 2, 1.6, { ...SCHINDEL, ov: 0.2, og: 0.08, sag: 0.04, gable: WAND, ridgeC: P.oak });
    for (const r of [0, PI]) m.at(0, 0, 0, r, m => {
      torseite(m, -hx, hx, y1, hz, radius, spring, rise);
      if (gauben) for (const s of [-0.5, 0.5]) { m.box(s, y1 + 0.28, hz * 0.52, 0.42, 0.5, 0.5, { ...BRAUN, skip: 'b' }); m.gable(s, y1 + 0.76, hz * 0.42, 0.46, 0.8, 0.3, { axis: 'z', ...SCHINDEL, ov: 0.08, og: 0.06, th: 0.05, gable: BRAUN }); m.window(s, y1 + 0.38, hz * 0.52 + 0.25, 0.22, 0.26); } });
    schildAdler(m, 0, gauben ? 2.72 : 2.61, hz, gauben ? 0.62 : 0.48); for (const s of [-1, 1]) { fackel(m, s * 0.92, 1.3, hz + 0.02); if (y1 > 3.2) schlitz(m, s * 0.54, 2.5, hz, 0.5); } });
}
// 1 hoeherer Turm, Steinhaus mit Backsteingiebeln, Ringmauer mit Zinnen und Torhaus
function burg1(m) {
  bergfried(m, -2.5, -2.45, 1.5, 8.4, 16, 2.9); hocheingang(m, -2.5, -2.45, 1.5, 2.9);
  steinhaus(m, 2.55, -4.1, 0.9, 3.0, 4.2, 2.5, { vorn: m => { tuer(m, 0, 0, 0.56, 1.15, 0.18); for (const x of [-0.85, 0.85]) schlitz(m, x, 1.2, 0, 0.55); for (const x of [-0.75, 0.75]) fenster(m, x, 2.4, 0, 0.5, 1.15); }, links: m => reihe(4, 4.4, x => { fenster(m, x, 2.4, 0, 0.44, 1.1); schlitz(m, x, 1.2, 0, 0.5); }), rechts: m => reihe(4, 4.4, x => { fenster(m, x, 2.4, 0, 0.44, 1.1); schlitz(m, x, 1.2, 0, 0.5); }), hinten: m => reihe(2, 1.8, x => fenster(m, x, 2.4, 0, 0.44, 1.1)) }); kamin(m, 3.3, 4.8, -2.4, 2.4);
  ring(m, [[-1.15, 3.95, 0], [-3.2, 4.15, 0], [-4.2, 3.2, 0], [-3.8, -1.95, 0]], 2.5, true); ring(m, [[4.2, 0.9, 0], [4.2, 3.2, 0], [3.2, 4.15, 0], [1.15, 3.95, 0]], 2.5, true); ring(m, [[1.0, -4.0, 0], [-1.98, -3.75, 0]], 2.5, true); torhaus(m, 3.1, false);
  brunnen(m, 0.2, -1.6); m.barrel(0.7, 0, 0.3); m.barrel(0.68, 0, -0.05, 0.13, 0.32); m.crate(0.72, 0, -0.5, 0.36); bank(m, -3.75, 0.2, PI / 2); hofboden(m, -0.8, 0.9, -3.6, -0.6);
}
// 2 Koenigsburg: Achteckturm aus Backstein, Haus mit zwei Satteldaechern, Ostfluegel und Torhaus mit Gauben
function burg2(m) {
  bergfried(m, -2.5, -2.45, 1.56, 11.4, 8, 3.6); hocheingang(m, -2.5, -2.45, 1.56, 2.9);
  const F = n => m => reihe(n, 4.4, x => { fenster(m, x, 2.75, 0, 0.46, 1.5); schlitz(m, x, 1.3, 0, 0.55); }); steinhaus(m, 1.95, -4.2, 0.7, 4.4, 5.0, 1.95, { dach: [[-1.1, 2.2], [1.1, 2.2]], links: F(4), rechts: F(4), hinten: m => reihe(4, 4.0, x => fenster(m, x, 2.75, 0, 0.46, 1.5)), vorn: m => { m.at(-1.1, 0, 0, 0, m => tuer(m, 0, 0, 0.62, 1.25, 0.2)); for (const x of [-1.65, -0.55, 0.55, 1.65]) fenster(m, x, 2.75, 0, 0.54, 1.6); for (const x of [0.4, 1.1, 1.8]) schlitz(m, x, 1.3, 0, 0.55); schildAdler(m, 0, 4.35, 0.01, 0.5); m.box(0, -0.3, 0.12, 0.34, 4.0, 0.34, { ...STEIN }); m.box(0, 3.7, 0.12, 0.42, 0.08, 0.42, { ...ZIEGEL, skip: '' }); for (const x of [-1.62, -0.58]) fackel(m, x, 1.35, 0.02); } });
  kamin(m, 3.55, 5.7, -1.6, 2.6); kamin(m, 0.6, 5.7, -3.0, 2.6);
  // Holzgang vom Haus zum Turm
  m.box(-0.62, 4.0, -2.5, 0.9, 0.08, 0.7, { ...GRAU, skip: '' }); for (const s of [-0.33, 0.33]) { m.beam(-1.05, 4.75, -2.5 + s, -0.2, 4.75, -2.5 + s, 0.07, HOLZ); m.box(-0.62, 4.06, -2.5 + s, 0.88, 0.5, 0.05, { ...BRAUN, skip: '' }); m.beam(-0.62, 4.0, -2.5 + s, -0.62, 5.2, -2.5 + s, 0.08, HOLZ); } m.gable(-0.62, 5.15, -2.5, 0.9, 0.8, 0.4, { ...SCHINDEL, ov: 0.12, og: 0.02, gable: false });
  ring(m, [[-1.15, 3.95, 0], [-3.2, 4.15, 0], [-4.2, 3.2, 0], [-3.8, -1.95, 0]], 3.0, true); ring(m, [[4.2, 0.7, 0], [4.2, 3.2, 0], [3.2, 4.15, 0], [1.15, 3.95, 0]], 3.0, true); ring(m, [[-0.3, -4.1, 0], [-1.98, -3.75, 0]], 3.0, true); torhaus(m, 3.9, true);
  brunnen(m, -3.0, 0.0); hofboden(m, -0.9, 3.9, 0.7, 2.8); m.barrel(3.75, 0, 1.2); m.barrel(3.7, 0, 1.55, 0.13, 0.32); m.crate(3.3, 0.03, 1.15, 0.36); bank(m, -3.75, 0.2, PI / 2);
}
const burg = (m, l = 0) => { [burg0, burg1, burg2][min(2, max(0, l))](m); lagerfeuer(m); };

export const MODELS = alsBau({
  'polen:keep': { make: (m, v, l) => burg(m, l) }, 'polen:turret': { variants: 2, make: turret }, 'polen:towerSq': { make: towerSq, parts: towerFlag() }, 'polen:towerRd': { make: towerRd, parts: towerFlag() }, 'polen:stairs': { variants: 2, make: (m, v) => treppe(m, v, STEIN, P.brickDark) },
  'polen:gate1': { make: m => gate1(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) }] }, 'polen:gate2': { make: m => gate2(m), parts: [{ name: 'gatter', when: 'gate', move: [0, -1.84, 0], make: k => gatter(k, 1.92, 2.62) }] },
});
