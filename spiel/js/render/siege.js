// Belagerungsgeraet (Vertrag 4.6): Mange, Blide, Widder, Ebenhoch, Schirmwand, Feuerspringolf, Brandkarren, die beiden Turmgeschuetze, Sturmleiter und rollende Staemme.
// Jedes Teil (Gestell, Arm, Rad, Seil …) ist eine Instanzgruppe, alle teilen sich einen Shader. Die Lage der beweglichen Teile entsteht je Bild aus Schussphase, Fahrweg und Baufortschritt.
// Geraetekoordinaten: +z = Fahrt- und Schussrichtung, Ursprung am Boden (Turmgeschuetze: Oberkante des Drehkranzes, siehe FUSS in models/burg.js).
// Aufbau: 1. Werkstoffe und Kleinteile  2. Modelle  3. Instanzgruppen  4. Bewegung  5. SiegeView
import * as THREE from '../../lib/three.webgpu.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U } from './atmos.js';
import { hash2 } from '../core/rng.js';
import { ANKER, ss, balken, windung } from './geraet-takt.js';
import { wurfstein } from './geraet-stein.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), { sin, cos, PI, min, max, abs, hypot, sqrt, atan2, exp, floor } = Math;

// ---------- 1. Werkstoffe und Kleinteile ----------
// Farben nach docs/KUNST.md: verwitterte Eiche, geschwaerztes Eisen, gegerbtes Leder. Frisches Holz gibt es nur an Bruchstellen
const C = { holz: lin('#8d765a'), hell: lin('#a38a66'), alt: lin('#7d7466'), dunkel: lin('#5a4736'), brett: lin('#89724f'), brettAlt: lin('#7a705e'), seil: lin('#94815a'), eisen: lin('#3a3937'), leder: lin('#583c2a'), fell: lin('#8e7f68'), saum: lin('#5a3f2b'), braun: lin('#46321f'), rot: lin('#5f3e2a'), fleck: lin('#5d4a37'), stroh: lin('#b39a55'), pech: lin('#211b19'), stein: lin('#8f887b') };
const EISEN = { c: C.eisen, lay: LAY.METAL }, SEIL = { c: C.seil, lay: LAY.CLOTH }, TUCH = { c: [0.86, 0.84, 0.8], lay: LAY.CLOTH, team: 1 }, LACK = { c: [0.8, 0.78, 0.75], lay: LAY.PLANKS, team: 1 }, WEISS = { c: lin('#cabfa8'), lay: LAY.CLOTH }, GOLD = { c: P.gold, lay: LAY.METAL }, GLUT = { c: [0.2, 0.031, 0.001], lay: LAY.EMBER };
const ton = (m, c, lo = 0.8, sp = 0.38) => { const f = lo + sp * m.rnd(), g = (hash2(m.seed, 3, 19) - 0.45) * 0.16; return [c[0] * f * (1 - g), c[1] * f, c[2] * f * (1 + 1.6 * g)]; }; // jedes Stueck altert fuer sich: heller, dunkler, mal warm, mal grau
// Fugen zwischen zwei Bauteilen merken: beim Aufbau erscheint das Geraet Stueck fuer Stueck
const marke = m => { (m.marken ||= []).push(m.pos.length / 3); return m; };
// Zerschossene Fassung eines Modells (m.schad 1 oder 2): Jedes Teil wuerfelt mit eigenem Samen, ob es gebrochen ist. Was in Stufe 1 bricht, fehlt auch in Stufe 2
// Gebeilter Balken mit gebrochenen Kanten: Die Fasen sind hell abgestossen, die Unterseite ist dunkel, die Oberseite ausgeblichen. So wirkt er auch von weitem rund und schwer statt wie ein Lineal
const VA = V(0, 0, 0), VB = V(0, 0, 0), VR = V(0, 0, 0), VQ = V(0, 0, 0), HOCH = V(0, 1, 0), QUER = V(1, 0, 0), OKT = [[-1, -0.62], [-0.62, -1], [0.62, -1], [1, -0.62], [1, 0.62], [0.62, 1], [-0.62, 1], [-1, 0.62]];
function gebeilt(m, ax, ay, az, bx, by, bz, t, o) {
  const a = V(ax, ay, az), b = V(bx, by, bz), l = VA.subVectors(b, a).length(), k = 1 / l, tw = o.tw || t; VA.multiplyScalar(k); VR.crossVectors(VA, abs(VA.y) > 0.95 ? QUER : HOCH).normalize(); VQ.crossVectors(VR, VA).normalize(); const R = [a, b].map(c => OKT.map(([x, y]) => c.clone().addScaledVector(VR, x * tw / 2).addScaledVector(VQ, y * t / 2))), v0 = m.rnd() * 3;
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, fase = !(i & 1) , ny = VR.y * (OKT[i][0] + OKT[j][0]) + VQ.y * (OKT[i][1] + OKT[j][1]), f = (fase ? 1.34 : 1) * (ny < -0.5 ? 0.62 : ny > 1 ? 1.12 : 1), c = o.c.map(v => min(1, v * f)); m.quad(R[0][j], R[0][i], R[1][i], R[1][j], { ...o, c, v0 }); }
  if (!o.open) { const e = { ...o, c: o.c.map(v => v * 0.72) }; for (const [L, u] of [[R[0], 0], [R[1], 1]]) for (const [p, q, w, z] of [[0, 1, 2, 3], [0, 3, 4, 7], [7, 4, 5, 6]]) u ? m.quad(L[z], L[w], L[q], L[p], e) : m.quad(L[p], L[q], L[w], L[z], e); }
  return m;
}
const stab = (m, ax, ay, az, bx, by, bz, t, o) => (t >= 0.09 && o.lay === LAY.TIMBER ? gebeilt(m, ax, ay, az, bx, by, bz, t, o) : m.beam(ax, ay, az, bx, by, bz, t, o));
const hin = (m, p1, p2) => !!m.schad && (m.wurf = hash2(++m.zahl, 31, 77)) < (m.schad > 1 ? p2 : p1);
const ROH = lin('#e2c08a'), roh = (m, ax, ay, az, bx, by, bz, t) => m.beam(ax, ay, az, bx, by, bz, t, { lay: LAY.TIMBER, c: ton(m, ROH, 0.9, 0.2), tw: t * 0.35 }); // frisches Holz an der Bruchstelle leuchtet hell
// Gebrochener Balken: zwei Stuempfe, der zweite haengt durch, dazwischen helle Splitter
function geborsten(m, a, b, t, o) {
  const f = 0.34 + 0.32 * hash2(m.zahl, 5, 3), l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), g = min(0.1, 0.12 * l), e = f - g / l, d = f + g / l, q = (k, y = 0) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - y, a[2] + (b[2] - a[2]) * k], tief = 0.05 + 0.1 * hash2(m.zahl, 9, 3), O = { lay: LAY.TIMBER, ...o, c: ton(m, o.c || C.holz) };
  stab(m, ...a, ...q(e), t, O); stab(m, ...q(d, tief), ...b, t, O); roh(m, ...q(e), ...q(e + 0.16 / l, -0.02), t * 0.62); roh(m, ...q(e), ...q(e + 0.1 / l, 0.05), t * 0.5); roh(m, ...q(d, tief), ...q(d - 0.14 / l, tief + 0.03), t * 0.6);
}
// Schwerer Balken mit einer Schusswunde: aufgerissene Fasern stehen hell heraus, der Balken haelt noch
function wunde(m, a, b, t) {
  const l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = l > 1.6 ? 2 : 1; for (let k = 0; k < n; k++) { const f = 0.2 + 0.6 * hash2(m.zahl, k, 41), w = 6.28 * hash2(m.zahl, k, 42); for (let i = 0; i < 4; i++) { const q = w + (i - 1.5) * 0.5, x = cos(q) * t * 0.5, z = sin(q) * t * 0.5, r = (0.1 + 0.16 * hash2(m.zahl, i, 43)) / l * (i & 1 ? 1 : -1), aus = 1.7 + hash2(m.zahl, i, 44); roh(m, a[0] + (b[0] - a[0]) * f + x, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f + z, a[0] + (b[0] - a[0]) * (f + r) + x * aus, a[1] + (b[1] - a[1]) * (f + r), a[2] + (b[2] - a[2]) * (f + r) + z * aus, t * 0.42); } }
}
const bal = (m, ax, ay, az, bx, by, bz, t = 0.12, o = {}) => { if (t >= 0.05 && t <= 0.125 && o !== EISEN && hypot(bx - ax, by - ay, bz - az) > 0.42 && hin(m, 0.13, 0.32)) geborsten(m, [ax, ay, az], [bx, by, bz], t, o); else { if (t > 0.125 && o !== EISEN && hin(m, 0.25, 0.6)) wunde(m, [ax, ay, az], [bx, by, bz], t); stab(m, ax, ay, az, bx, by, bz, t, { lay: LAY.TIMBER, ...o, c: ton(m, o.c || C.holz) }); } return marke(m); };
// Quader nach Grenzen; skip '.' zeichnet alle sechs Seiten
const kis = (m, x0, x1, y0, y1, z0, z1, o, skip = 'b') => o.lay === LAY.PLANKS && hin(m, 0.16, 0.42) ? marke(m) : marke(m.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, { ...o, c: o.team || o.lay === LAY.METAL ? o.c : ton(m, o.c), skip }));
// Beschlag aus Eisen, oder mit SEIL eine Wicklung: Schlag neben Schlag entlang der kuerzesten Seite, jeder etwas anders stramm
const band = (m, x, y, z, w, h, d, o = EISEN) => {
  if (o !== SEIL) return marke(m.box(x, y - h / 2, z, w, h, d, { ...o, skip: '.' })); const k = w <= h && w <= d ? 0 : h <= d ? 1 : 2, l = [w, h, d], n = max(3, Math.round(l[k] / 0.026)), s = l[k] / n;
  for (let i = 0; i < n; i++) { const e = (i + 0.5 - n / 2) * s, g = 0.93 + 0.12 * hash2(m.seed, i, 5), f = 0.72 + 0.5 * hash2(m.seed, i, 6), c = C.seil.map(v => v * f), D = l.map((v, q) => (q === k ? s * 0.9 : v * g)); m.box(x + (k ? 0 : e), y - D[1] / 2 + (k === 1 ? e : 0), z + (k === 2 ? e : 0), ...D, { c, lay: LAY.CLOTH, noAO: true, skip: '.' }); } m.rnd(); return marke(m);
};
// liegende Walze entlang x
const walze = (m, x0, x1, y, z, r, o, seg = 9) => { m.push(); m.move(x0, y, z); m.rotZ(-PI / 2); m.cyl(0, 0, 0, r, r, x1 - x0, seg, { bottom: true, ...o }); m.pop(); return marke(m); };
// sich verjuengender Balken vom Ursprung aus nach −z (Wurfarme)
const arm = (m, z0, z1, t0, t1, o) => { m.push(); m.move(0, 0, z0); m.rotX(-PI / 2); const n = 3, dy = (z0 - z1) / n, b = i => (t0 + (t1 - t0) * i / n) / 2, c = o.c || C.holz; // in drei Laengen, achtkantig: Fasen hell, unten dunkel, zum Ende hin nachgedunkelt
  for (let k = 0; k < n; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, p = (q, h) => V(OKT[q][0] * b(h), h * dy, OKT[q][1] * b(h)), nz = OKT[i][1] + OKT[j][1], f = (i & 1 ? 1 : 1.3) * (nz > 1 ? 1.12 : nz < -1 ? 0.62 : 1) * (0.9 + 0.2 * hash2(k, 4, m.seed)); m.quad(p(j, k), p(i, k), p(i, k + 1), p(j, k + 1), { lay: LAY.TIMBER, ...o, c: c.map(v => min(1, v * f)), v0: k * dy }); }
  m.box(0, 0, 0, t0 * 0.97, 0.004, t0 * 0.97, { lay: LAY.TIMBER, c: c.map(v => v * 0.7), skip: '.' }); m.box(0, n * dy - 0.004, 0, t1 * 0.97, 0.004, t1 * 0.97, { lay: LAY.TIMBER, c: c.map(v => v * 0.7), skip: '.' }); m.pop(); return marke(m); };
// Senkrechte Bretter, Aussenseite +z. zinne: jedes zweite Paar kuerzer
function bretterwand(m, x0, x1, y0, y1, z, n, o = {}) {
  const w = (x1 - x0) / n, t = o.t || 0.045; for (let i = 0; i < n; i++) { const r = m.rnd(), a = x0 + i * w, cut = o.zinne && floor(i / 2) % 2 ? o.zinne : 0;
    if (hin(m, 0.17, 0.42)) { const h = m.wurf * 97 % 1; if (h > 0.3) { const H = (y1 - y0) * (0.22 + 0.55 * h), b = w - 0.012, c = ton(m, o.c || C.brett); m.box(a + w / 2, y0, z - t / 2, b, H, t, { lay: LAY.PLANKS, c, skip: '.' }); roh(m, a + w * 0.3, y0 + H - 0.01, z - t / 2, a + w * 0.24, y0 + H + 0.16, z - t / 2, t); roh(m, a + w * 0.7, y0 + H - 0.01, z - t / 2, a + w * 0.78, y0 + H + 0.09, z - t / 2, t * 0.9); } marke(m); continue; } // zerschlagenes Brett: weg oder ein Stumpf mit Splittern
    m.box(a + w / 2, y0 - (o.unten || 0) * r, z - t / 2 + 0.012 * (r - 0.5), w - 0.012, y1 - y0 - cut + 0.05 * (r - 0.5) + (o.unten || 0) * r, t, { lay: LAY.PLANKS, c: ton(m, r > 0.72 ? C.brettAlt : o.c || C.brett), skip: '.' }); marke(m); }
}
// Tierhaut gegen Brandpfeile: Umriss mit vier Beinen, manche gefleckt
const FELL = [[-0.5, -0.32], [-0.6, -0.5], [-0.42, -0.55], [-0.2, -0.47], [0.05, -0.52], [0.4, -0.56], [0.58, -0.5], [0.5, -0.28], [0.53, 0], [0.49, 0.27], [0.6, 0.48], [0.42, 0.56], [0.14, 0.6], [-0.12, 0.55], [-0.38, 0.57], [-0.58, 0.5], [-0.5, 0.24], [-0.54, -0.04]];
function haut(m, o, u, w, s, art) {
  if (hin(m, 0.25, 0.6)) return marke(m);
  const n = u.clone().cross(w).normalize(), p = (a, b, e = 0) => o.clone().addScaledVector(u, a * s).addScaledVector(w, b * s).addScaledVector(n, e), fan = (L, e, st) => { const mx = L.reduce((q, l) => q + l[0], 0) / L.length, my = L.reduce((q, l) => q + l[1], 0) / L.length; for (let i = 0; i < L.length; i++) { const a = L[i], b = L[(i + 1) % L.length]; m.tri(p(mx, my, e), p(a[0], a[1], e), p(b[0], b[1], e), [mx, my], a, b, st); } };
  const krumm = 0.84 + 0.3 * m.rnd(), HAUT = FELL.map(([x, y], i) => [(x + 0.1 * (hash2(m.seed, i, 21) - 0.5)) * 1.12, (y + 0.12 * (hash2(m.seed, i, 22) - 0.5)) * 1.12 * krumm]); fan(HAUT.map(([x, y]) => [x * 1.05, y * 1.05]), -0.006, { c: ton(m, C.saum, 0.6, 0.2), lay: LAY.PLAIN }); fan(HAUT, 0, { c: ton(m, art === 0 ? C.fell : art === 1 ? C.braun : C.rot, 0.8, 0.35), lay: LAY.PLAIN }); if (art === 0) for (const [x, y, r] of [[-0.2, 0.2, 0.26], [0.22, -0.2, 0.24], [0.14, 0.34, 0.13], [-0.24, -0.3, 0.12]]) fan([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [x + cos(i * 0.698) * r * (0.5 + 0.9 * m.rnd()), y + sin(i * 0.698) * r * (0.5 + 0.9 * m.rnd())]), 0.006, { c: C.fleck, lay: LAY.PLAIN }); return marke(m);
}
// runder Schild in Herrschaftsfarbe, blickt nach +z
function schild(m, x, y, z, r) { if (hin(m, 0.3, 1)) return marke(m); m.push(); m.move(x, y, z); m.rotX(PI / 2); m.cyl(0, -0.02, 0, r, r * 0.97, 0.05, 12, { ...LACK, bottom: true }); m.cyl(0, 0.03, 0, r * 0.62, r * 0.6, 0.012, 12, { c: P.white, lay: LAY.PLANKS }); m.cyl(0, 0.04, 0, r * 0.36, r * 0.34, 0.012, 10, { ...LACK }); m.cyl(0, 0.05, 0, r * 0.17, r * 0.08, 0.05, 7, GOLD); m.pop(); return marke(m); }
// offene Schale: Aussenwand, Rand, Innenwand, dunkler Boden
function schale(m, x, y, z, r0, r1, h, o, inn = 0.03, n = 10) {
  m.cyl(x, y, z, r0, r1, h, n, { ...o, skip: 't', bottom: true }); const q = (r, a, yy) => V(x + cos(a) * r, yy, z + sin(a) * r), d = { ...o, c: o.c.map(v => v * 0.62), ao: 0.6 };
  for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n, R = r1 - inn, r = r0 - inn * 0.6, t = y + h, f = y + h * 0.3; m.quad(q(r1, b, t), q(r1, a, t), q(R, a, t), q(R, b, t), o); m.quad(q(r, a, f), q(r, b, f), q(R, b, t), q(R, a, t), d); m.tri(V(x, f, z), q(r, b, f), q(r, a, f), [0, 0], [cos(b), sin(b)], [cos(a), sin(a)], d); } return marke(m);
}
// kleine Flamme aus drei Zungen: unten hellgelb, zur Spitze hin rot. Flackert ueber die Auslenkung im Material
const LOHE = [[0, 0.62, [0.42, 0.2, 0.02]], [0.2, 1, [0.32, 0.105, 0.004]], [0.52, 0.66, [0.2, 0.034, 0.001]], [0.8, 0.27, [0.11, 0.013, 0]], [1, 0, [0.07, 0.007, 0]]];
function flamme(m, x, y, z, h) {
  for (const [dx, dz, k, n] of [[0, 0, 1, 6], [0.2, 0.12, 0.66, 5], [-0.18, 0.14, 0.52, 5]]) {
    const H = h * k, R = h * 0.21 * (0.6 + 0.4 * k), X = x + dx * h * 0.8, Z = z + dz * h * 0.8, q = (j, i) => { const a = 2 * PI * i / n + j * 0.35; return V(X + sin(a) * R * LOHE[j][1] + dx * H * LOHE[j][0] * 0.5, y + H * LOHE[j][0], Z + cos(a) * R * LOHE[j][1]); };
    for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) { const v0 = m.pos.length / 3, o = { c: LOHE[j][2], lay: LAY.EMBER, noAO: true }, t = (...J) => { J.forEach((g, k) => { const f = v0 + (m.pos.length / 3 - v0) - J.length + k; m.col.splice(f * 3, 3, ...LOHE[g][2]); m.aux[f * 4 + 2] = 0.1 + 0.8 * LOHE[g][0]; }); }; m.tri(q(j, i), q(j, i + 1), q(j + 1, i + 1), [0, 0], [0.1, 0], [0.1, 0.1], o); t(j, j, j + 1); if (j < 3) { m.tri(q(j, i), q(j + 1, i + 1), q(j + 1, i), [0, 0], [0.1, 0.1], [0, 0.1], o); t(j, j + 1, j + 1); } }
  } return m;
}
// Vorrat an Steinen: derselbe behauene Brocken wie im Flug
const fels = (m, x, y, z, r, sd) => { m.push(); m.move(x, y, z); m.rotY(sd * 1.7); m.scale(r); wurfstein(m, { c: ton(m, C.stein), lay: LAY.ROCK }, sd); m.pop(); return marke(m); };
const sprosse = (m, x0, x1, y, z, t = 0.04) => bal(m, x0, y, z, x1, y, z, t, { c: C.hell, open: true });
// Leiter in der Ebene x, von (y0,z0) nach (y1,z1)
function leiter(m, x, y0, z0, y1, z1, w, n) { for (const s of [-1, 1]) bal(m, x + s * w / 2, y0, z0, x + s * w / 2, y1, z1, 0.055, { c: C.hell }); for (let i = 0; i < n; i++) { const t = (i + 0.6) / n; sprosse(m, x - w / 2, x + w / 2, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t); } }

// ---------- 2. Modelle ----------
// Gemeinsame Teile in Einheitsgroesse (Halbmesser oder Laenge 1), werden beim Setzen skaliert
function speichenrad(m, kaputt) { // Achse x, Halbmesser 1. kaputt: ein Stueck Felge und zwei Speichen fehlen
  const n = 14, w = 0.12, R = 1, r = 0.8, q = (x, k, a) => V(x, sin(a) * k, cos(a) * k), H = { c: C.holz, lay: LAY.TIMBER };
  for (let i = kaputt ? 4 : 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n, h = { ...H, c: ton(m, C.holz) }; m.quad(q(-w, R, a), q(w, R, a), q(w, R, b), q(-w, R, b), EISEN); m.quad(q(w, r, a), q(-w, r, a), q(-w, r, b), q(w, r, b), { ...h, ao: 0.7 }); m.quad(q(w, R, a), q(w, r, a), q(w, r, b), q(w, R, b), h); m.quad(q(-w, r, a), q(-w, R, a), q(-w, R, b), q(-w, r, b), h); }
  for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2; if (kaputt && i < 2) { roh(m, 0, sin(a) * 0.14, cos(a) * 0.14, 0, sin(a) * (0.42 + 0.2 * i), cos(a) * (0.42 + 0.2 * i), 0.11); continue; } m.beam(0, sin(a) * 0.14, cos(a) * 0.14, 0, sin(a) * 0.83, cos(a) * 0.83, 0.115, { lay: LAY.TIMBER, c: ton(m, C.hell), open: true, tw: 0.13 }); }
  walze(m, -0.27, 0.27, 0, 0, 0.21, { c: C.dunkel, lay: LAY.TIMBER }); walze(m, -0.31, 0.31, 0, 0, 0.09, EISEN, 7);
}
function scheibenrad(m) { // volles Bohlenrad fuer schwere Geraete
  const n = 14, w = 0.17; walze(m, -w, w, 0, 0, 1, { c: C.brett, lay: LAY.PLANKS }, n); m.push(); m.move(-w * 0.55, 0, 0); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 1.025, 1.025, w * 1.1, n, { ...EISEN, skip: 't' }); m.pop();
  for (const s of [-1, 1]) { for (const z of [-0.42, 0.42]) m.box(s * (w + 0.03), -0.82, z, 0.07, 1.64, 0.2, { c: C.dunkel, lay: LAY.TIMBER, skip: '.' }); walze(m, s > 0 ? w : -w - 0.16, s > 0 ? w + 0.16 : -w, 0, 0, 0.24, { c: C.holz, lay: LAY.TIMBER }); walze(m, s > 0 ? w + 0.15 : -w - 0.2, s > 0 ? w + 0.2 : -w - 0.15, 0, 0, 0.12, EISEN, 7); }
}
const seil = m => { m.push(); m.rotX(PI / 2); m.cyl(0, 0, 0, 1, 1, 1, 5, { ...SEIL, noAO: true, uvR: 1 }); m.pop(); };
function kette(m) { const n = 9; for (let i = 0; i < n; i++) { const z = (i + 0.5) / n, a = i % 2; m.box(0, a ? -0.5 : -1.5, z, a ? 3 : 1, a ? 1 : 3, 1.25 / n, { ...EISEN, noAO: true, skip: '.' }); } }
const brocken = m => wurfstein(m, { c: C.stein, lay: LAY.ROCK });
// Geschosse fuer Springolf und Feuerspringolf, Spitze bei z = 0
function speer(m) { m.push(); m.rotX(PI / 2); m.cyl(0, -1.12, 0, 0.026, 0.024, 1.0, 6, { c: C.hell, lay: LAY.TIMBER, noAO: true, bottom: true }); m.cone(0, -0.17, 0, 0.055, 0.2, 5, { ...EISEN, bottom: true }); m.pop(); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 1.57; for (const s of [1, -1]) m.quad(V(0, 0, s > 0 ? -1.12 : -0.86), V(0, 0, s > 0 ? -0.86 : -1.12), V(cos(a) * 0.085, sin(a) * 0.085, s > 0 ? -0.92 : -1.1), V(cos(a) * 0.085, sin(a) * 0.085, s > 0 ? -1.1 : -0.92), { ...TUCH, noAO: true }); } }
function brandspeer(m) { speer(m); m.push(); m.rotX(PI / 2); m.cyl(0, -0.4, 0, 0.05, 0.075, 0.1, 7, { c: C.pech, lay: LAY.CLOTH, bottom: true }); m.cyl(0, -0.3, 0, 0.075, 0.045, 0.12, 7, GLUT); m.pop(); flamme(m, 0, 0.02, -0.29, 0.21); }

// Mange: vierraedriges Wurfgeschuetz mit Seilbuendel, Prallpolster und Loeffelarm
const M_ = { x: 0.42, y: 0.52, z: 0.16, l: 1.28, r: 0.31, w0: 0.41, w1: 1.55, winde: [0.47, -0.56], haken: 0.86 };
function mange(m) {
  const X = M_.x, pz = M_.z; for (const z of [0.76, -0.4]) bal(m, -0.6, 0.31, z, 0.6, 0.31, z, 0.1, { c: C.dunkel });
  for (const s of [-1, 1]) { bal(m, s * X, 0.45, -0.72, s * X, 0.45, 1.1, 0.16); band(m, s * X, 0.45, 1.0, 0.18, 0.18, 0.06); band(m, s * X, 0.45, -0.62, 0.18, 0.18, 0.06); }
  bal(m, -X - 0.14, 0.48, 0.92, X + 0.14, 0.48, 0.92, 0.12, { c: C.dunkel }); bal(m, -X, 0.42, -0.3, X, 0.42, -0.3, 0.1, { c: C.dunkel }); for (let i = 0; i < 4; i++) kis(m, -X + 0.09, X - 0.09, 0.5, 0.535, 0.47 + i * 0.095, 0.555 + i * 0.095, { c: C.brett, lay: LAY.PLANKS });
  for (const s of [-1, 1]) { bal(m, s * X, 0.5, 0.44, s * X, 1.5, 0.44, 0.14, { c: C.hell }); bal(m, s * X, 0.52, 1.02, s * X, 1.24, 0.49, 0.1); bal(m, s * X, 0.52, -0.3, s * X, 1.12, 0.39, 0.09); band(m, s * X, 1.14, 0.44, 0.16, 0.05, 0.16); }
  bal(m, -X - 0.17, 1.42, 0.44, X + 0.17, 1.42, 0.44, 0.16, { c: C.hell }); walze(m, -0.3, 0.3, 1.42, 0.31, 0.11, { c: C.leder, lay: LAY.CLOTH }); for (const x of [-0.24, 0, 0.24]) walze(m, x - 0.025, x + 0.025, 1.42, 0.31, 0.118, SEIL);
  walze(m, -X + 0.09, X - 0.09, M_.y, pz, 0.085, SEIL, 8); for (const s of [-1, 1]) { const a = s * (X + 0.08), b = s * (X + 0.14); walze(m, min(a, b), max(a, b), M_.y, pz, 0.15, EISEN, 10); bal(m, s * (X + 0.16), M_.y - 0.16, pz, s * (X + 0.16), M_.y + 0.16, pz, 0.04, EISEN); }
  for (const s of [-1, 1]) bal(m, s * X, 0.5, -0.56, s * X, 0.66, -0.56, 0.12, { c: C.dunkel });
  for (const [x, z, r] of [[-0.18, 0.56, 0.12], [0.08, 0.6, 0.13], [0.22, 0.74, 0.1], [-0.06, 0.76, 0.11]]) fels(m, x, 0.53 + r * 0.8, z, r, r * 99);
  // Hier fassen die Leute beim Schieben an: hinten ein Querholz vor der Winde, seitlich je ein Ausleger zwischen den Rädern
  bal(m, -0.46, 0.565, -0.705, 0.46, 0.565, -0.705, 0.075, { c: C.hell }); for (const s of [-1, 1]) { bal(m, s * 0.5, 0.565, 0.34, s * 0.96, 0.565, 0.34, 0.07, { c: C.hell }); bal(m, s * 0.49, 0.47, 0.34, s * 0.72, 0.555, 0.34, 0.05, { c: C.alt }); }
  schild(m, 0, 0.66, 1.02, 0.2); m.flag(-X, 1.5, 0.44, 0.52, 0.3, { pole: 0.62, cut: 0.8 }); marke(m);
}
function loeffelarm(m, L, korb) { arm(m, 0.14, -L + 0.06, 0.15, 0.085, { c: C.hell }); for (const z of [0.3, 0.42, 0.54, 0.86]) band(m, 0, 0, -L * z, 0.15 - 0.045 * z, 0.15 - 0.045 * z, 0.05, z > 0.8 ? EISEN : SEIL); m.push(); m.move(0, -0.02, -L); korb ? schale(m, 0, 0, 0, 0.15, 0.23, 0.17, { c: lin('#a98350'), lay: LAY.WICKER }, 0.03) : schale(m, 0, 0, 0, 0.12, 0.2, 0.12, { c: C.dunkel, lay: LAY.TIMBER }, 0.035); m.pop(); }
// Haspel mit gekreuzten Hebeln, Achse x
function haspel(m) { walze(m, -0.325, 0.325, 0, 0, 0.07, { c: C.hell, lay: LAY.TIMBER }); walze(m, -0.1, 0.1, 0, 0, 0.092, SEIL); for (const s of [-1, 1]) for (const a of [0.4, 0.4 + PI / 2]) bal(m, s * 0.5, -sin(a) * 0.22, -cos(a) * 0.22, s * 0.5, sin(a) * 0.22, cos(a) * 0.22, 0.045, { c: C.hell }); for (const s of [-1, 1]) walze(m, s > 0 ? 0.325 : -0.53, s > 0 ? 0.53 : -0.325, 0, 0, 0.042, EISEN, 7); }

// Blide: grosses Hebelgeschuetz mit Gegengewicht und Schleuder
const B_ = { y: 2.74, l: 3.0, k: 0.82, w0: -0.935, tip: 0.3, s: 1.2, winde: [0.52, -1.42], haken: 2.42, gx: 0.36 };
function blide(m) {
  const X = 0.54, Y = B_.y; for (const s of [-1, 1]) { bal(m, s * X, 0.12, -1.78, s * X, 0.12, 1.36, 0.2, { c: C.dunkel }); band(m, s * X, 0.12, 1.26, 0.22, 0.22, 0.06); band(m, s * X, 0.12, -1.68, 0.22, 0.22, 0.06); }
  for (const [z, x] of [[1.12, 0.74], [0.5, 1.06], [-0.62, 0.72], [-1.6, 0.74]]) bal(m, -x, 0.27, z, x, 0.27, z, 0.13, { c: C.dunkel });
  for (const s of [-1, 1]) {
    bal(m, s * X, 0.2, 1.02, s * X, Y + 0.06, 0.08, 0.15); bal(m, s * X, 0.2, -1.06, s * X, Y + 0.06, -0.08, 0.15); bal(m, s * X, 0.3, 0, s * X, Y - 0.1, 0, 0.12, { c: C.hell }); bal(m, s * X, 1.22, 0.66, s * X, 1.22, -0.68, 0.1); bal(m, s * X, 2.02, 0.36, s * X, 2.02, -0.38, 0.1); bal(m, s * (X + 0.03), 0.3, 0.1, s * (X + 0.03), 1.2, 0.58, 0.075, { c: C.alt }); bal(m, s * (X + 0.03), 0.3, -0.1, s * (X + 0.03), 1.2, -0.6, 0.075, { c: C.alt });
    bal(m, s * 1.0, 0.3, 0.5, s * (X + 0.05), 1.72, 0.2, 0.1); band(m, s * X, Y - 0.02, 0, 0.2, 0.3, 0.3); walze(m, s > 0 ? X + 0.08 : -X - 0.16, s > 0 ? X + 0.16 : -X - 0.08, Y, 0, 0.1, EISEN, 8); for (const [y, z] of [[1.22, 0.62], [1.22, -0.64], [2.02, 0.32], [2.02, -0.34]]) band(m, s * X, y, z, 0.18, 0.15, 0.15, SEIL);
  }
  bal(m, -X, 0.61, 0.88, X, 0.61, 0.88, 0.1); bal(m, -X, 0.61, -0.91, X, 0.61, -0.91, 0.1, { c: C.alt });
  for (const x of [-0.13, 0, 0.13]) kis(m, x - 0.06, x + 0.06, 0.05, 0.1, -1.5, 0.42, { c: C.brett, lay: LAY.PLANKS, rotUV: true }); for (const s of [-1, 1]) bal(m, s * 0.23, 0.13, -1.5, s * 0.23, 0.13, 0.42, 0.06, { c: C.alt });
  for (const s of [-1, 1]) { bal(m, s * X, 0.2, B_.winde[1], s * X, 0.72, B_.winde[1], 0.13, { c: C.dunkel }); bal(m, s * X, 0.24, B_.winde[1] + 0.3, s * X, 0.6, B_.winde[1] + 0.03, 0.07, { c: C.alt }); }
  for (let i = 0; i < 9; i++) { const y = 0.45 + i * 0.25, z = 0.02 - 1.13 * (1 - y / Y); bal(m, X + 0.02, y, z, X + 0.26, y, z, 0.045, { c: C.hell }); } // Steigbaum am hinteren Bein
  for (const [x, y, z, r] of [[0.94, 0, 1.06, 0.17], [1.2, 0, 0.94, 0.16], [0.98, 0, 0.78, 0.155], [1.05, 0.2, 0.93, 0.15]]) fels(m, x, y + r * 0.8, z, r, r * 99);
  schild(m, 0, 0.65, 0.94, 0.22); m.flag(-X, Y + 0.12, 0, 0.75, 0.42, { pole: 0.95, cut: 0.8 }); marke(m);
}
function blidenarm(m) { arm(m, B_.k + 0.08, 0, 0.27, 0.25, { c: C.holz }); arm(m, 0, -B_.l, 0.25, 0.1, { c: C.hell }); for (const z of [0.55, 0.2]) band(m, 0, 0, z, 0.29, 0.29, 0.06); for (const z of [0.42, 0.95, 1.5, 2.05]) band(m, 0, 0, -z, 0.27 - z * 0.046, 0.27 - z * 0.046, 0.07, SEIL); band(m, 0, 0, -B_.haken, 0.18, 0.18, 0.07); walze(m, -0.48, 0.48, 0, 0, 0.075, EISEN, 8); walze(m, -0.3, 0.3, 0, B_.k, 0.05, EISEN, 7); m.beam(0, 0, -B_.l + 0.02, 0, 0.05, -B_.l - 0.12, 0.045, EISEN); }
function gegengewicht(m) { // haengt am Bolzen (Ursprung), Kasten voller Steine
  const X = B_.gx, Z = 0.36, y0 = -1.12, y1 = -0.3; for (const s of [-1, 1]) { bal(m, s * 0.27, 0.05, 0, s * 0.27, y1 - 0.07, 0, 0.08, { c: C.dunkel }); band(m, s * 0.27, 0, 0, 0.1, 0.12, 0.12); }
  for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { const a = r & 1 ? Z : X, b = r & 1 ? X : Z; for (let i = 0; i < 4; i++) m.box(0, y0 + i * 0.205, b - 0.02, 2 * a, 0.195, 0.05, { lay: LAY.PLANKS, c: ton(m, i % 3 ? C.brett : C.brettAlt), rotUV: true, skip: '.' }); for (const s of [-0.62, 0.62]) band(m, s * a, (y0 + y1) / 2, b + 0.01, 0.07, y1 - y0 + 0.04, 0.03); });
  m.box(0, y0 - 0.04, 0, 2 * X + 0.06, 0.06, 2 * Z + 0.06, { c: C.dunkel, lay: LAY.TIMBER, skip: '.' }); for (const [x, z, r] of [[-0.18, -0.14, 0.17], [0.16, -0.16, 0.16], [-0.12, 0.17, 0.16], [0.18, 0.14, 0.17], [0, 0, 0.18]]) m.blob(x, y1 - 0.02 + (x ? 0 : 0.07), z, r, { c: ton(m, C.stein), lay: LAY.PLAIN, flat: true, nu: 7, nv: 5, noise: 0.12 }); for (const r of [0, 2]) m.at(0, 0, 0, r * PI / 2, m => schild(m, 0, -0.72, Z + 0.04, 0.22));
}
function grosswinde(m) { walze(m, -0.46, 0.46, 0, 0, 0.09, { c: C.hell, lay: LAY.TIMBER }); walze(m, -0.12, 0.12, 0, 0, 0.12, SEIL); for (const s of [-1, 1]) { walze(m, s > 0 ? 0.46 : -0.72, s > 0 ? 0.72 : -0.46, 0, 0, 0.05, EISEN, 7); for (let i = 0; i < 3; i++) { const a = i * PI / 3 + 0.3; bal(m, s * 0.68, -sin(a) * 0.36, -cos(a) * 0.36, s * 0.68, sin(a) * 0.36, cos(a) * 0.36, 0.05, { c: C.hell }); } } }
const tasche = m => { m.blob(0, 0, 0, 0.17, { c: C.leder, lay: LAY.CLOTH, nu: 8, nv: 5, noise: 0.05, sq: 0.55 }); };

// Widder: Schutzdach auf Raedern, darunter der aufgehaengte Rammbock
const GRIFF = -0.12, W_ = { x: 0.6, z0: -1.62, z1: 0.52, first: 1.84, h: 0.72, l: 1.02 };
function widder(m) {
  const X = W_.x, a = W_.z0, b = W_.z1, F = W_.first, zs = [a + 0.12, (a + b) / 2, b - 0.12]; for (const z of [a + 0.42, b - 0.36]) bal(m, -0.72, 0.31, z, 0.72, 0.31, z, 0.1, { c: C.dunkel });
  for (const s of [-1, 1]) { bal(m, s * X, 0.44, a, s * X, 0.44, b, 0.15); for (const z of zs) { bal(m, s * X, 0.5, z, s * X, 1.14, z, 0.11, { c: C.hell }); bal(m, s * X, 1.08, z, 0, F - 0.06, z, 0.09); } bal(m, s * X, 1.12, a - 0.04, s * X, 1.12, b + 0.04, 0.11); bal(m, s * X, 0.5, zs[0], s * X, 1.06, zs[1], 0.07, { c: C.alt }); }
  for (const z of [a, b]) bal(m, -X - 0.1, 0.52, z, X + 0.1, 0.52, z, 0.11, { c: C.dunkel }); bal(m, 0, F - 0.02, a - 0.16, 0, F - 0.02, b + 0.16, 0.13, { c: C.dunkel });
  for (const z of [zs[1], zs[2]]) for (const s of [-1, 1]) { bal(m, s * 0.55, 0.565, z, s * 0.2, 0.565, z, 0.065, { c: C.hell }); bal(m, s * 0.56, 0.47, z, s * 0.36, 0.55, z, 0.045, { c: C.alt }); } // Schiebehölzer an den Ständern
  // Dach aus Bohlen, am Bug ein Streifen in Herrschaftsfarbe, darueber nasse Haeute
  const xe = 0.88, ye = 0.93, dx = xe, dy = F + 0.07 - ye, L = hypot(dx, dy), n = 9, zl = b - a + 0.28; for (const s of [-1, 1]) {
    m.push(); if (s < 0) m.rotY(PI); const Z0 = s > 0 ? a - 0.14 : -b - 0.14; m.push(); m.move(xe, ye, 0); m.rotZ(atan2(dx, dy)); // Dachebene: Bretter laufen von der Traufe zum First
    for (let i = 0; i < n; i++) { const w = zl / n, r = m.rnd(), bug = s > 0 ? i > n - 3 : i < 2; if (hin(m, 0.16, 0.4)) { if (m.wurf * 97 % 1 > 0.4) m.box(-0.025, -0.04 * r, Z0 + (i + 0.5) * w, 0.05, L * 0.45, w - 0.014, { lay: LAY.PLANKS, c: ton(m, C.brettAlt), skip: '.' }); marke(m); continue; } m.box(-0.025, -0.04 * r, Z0 + (i + 0.5) * w, 0.05, L + 0.03, w - 0.014, { lay: bug ? LAY.CLOTH : LAY.PLANKS, c: bug ? [0.95, 0.94, 0.9] : ton(m, r > 0.6 ? C.brettAlt : C.brett), team: bug && i !== (s > 0 ? n - 2 : 1) ? 1 : 0, skip: '.' }); marke(m); } m.pop();
    const u = V(0, 0, -1), w = V(-dx / L, dy / L, 0), N = V(dy / L, dx / L, 0); let lage = 0; for (const [z, t, sz, art] of [[-1.34, 0.3, 0.52, 2], [-1.2, 0.72, 0.44, 0], [-0.78, 0.36, 0.54, 1], [-0.5, 0.76, 0.42, 2], [-0.12, 0.34, 0.5, 0]]) { const zz = s > 0 ? z : -z - 0.06; haut(m, V(xe - dx * t, ye + dy * t, zz).addScaledVector(N, 0.03 + 0.012 * lage++), u, w, sz, (art + (s > 0 ? 0 : 1)) % 3); } m.pop();
  }
  for (const [z, ry] of [[b + 0.02, 0], [a - 0.02, PI]]) m.at(0, 0, z, ry, m => { const g = { lay: LAY.PLANKS, c: ton(m, C.brett) }; m.tri3(V(-0.52, 1.2, 0), V(0.52, 1.2, 0), V(0, F - 0.06, 0), g); m.tri3(V(0.52, 1.2, -0.02), V(-0.52, 1.2, -0.02), V(0, F - 0.06, -0.02), g); marke(m); }); schild(m, 0, 1.4, b + 0.05, 0.15);
  m.flag(0, F, a + 0.1, 0.6, 0.34, { pole: 0.55, cut: 0.8 }); marke(m);
}
function rammbock(m) { // Ursprung: Balkenmitte im Ruhestand, Kopf nach +z
  m.push(); m.move(0, 0, -1.02); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.115, 0.125, 2.0, 9, { c: lin('#9a7750'), lay: LAY.TIMBER, bottom: true }); m.pop(); for (const z of [-0.8, -0.45, 0.35, 0.62, 0.86]) { m.push(); m.move(0, 0, z - 0.035); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.138, 0.138, 0.07, 9, { ...(abs(z) > 0.7 ? EISEN : SEIL), bottom: true }); m.pop(); }
  for (const z of [-0.75, 0.5]) { bal(m, -0.46, GRIFF, z, 0.46, GRIFF, z, 0.052, { c: C.hell }); for (const s of [-1, 1]) band(m, s * 0.02, GRIFF / 2, z + s * 0.045, 0.27, 0.30, 0.035, SEIL); } // Griffhölzer unter dem Balken, mit Seil festgebunden: daran ziehen die Leute
  // Widderkopf aus Bronze: Schaedel, gesenkte Schnauze, Stirnlocken, Ohren und zwei eingerollte Hoerner
  const Z = { c: lin('#b98a45'), lay: LAY.METAL }, W = { c: lin('#ead9ae'), lay: LAY.PLAIN }; m.push(); m.move(0, 0.03, 1.04); m.blob(0, 0, 0, 0.16, { ...Z, nu: 9, nv: 7, noise: 0, sq: 1.06 }); m.push(); m.move(0, 0.03, 0.05); m.rotX(PI / 2 + 0.5); m.cyl(0, 0, 0, 0.122, 0.07, 0.24, 9, { ...Z, skip: 't' }); m.blob(0, 0.235, 0, 0.072, { ...Z, nu: 9, nv: 5, noise: 0, sq: 0.8 }); m.pop(); m.box(0, -0.143, 0.245, 0.09, 0.014, 0.09, { c: P.dark, skip: '.' }); for (const [x, y, z] of [[-0.05, 0.16, 0.05], [0.05, 0.165, 0.04], [0, 0.18, 0], [0, 0.13, 0.11]]) m.blob(x, y, z, 0.052, { c: lin('#a3773a'), lay: LAY.METAL, nu: 6, nv: 4, noise: 0.1 });
  for (const s of [-1, 1]) {
    m.box(s * 0.034, -0.085, 0.292, 0.02, 0.022, 0.02, { c: P.dark, skip: '.' }); m.blob(s * 0.098, 0.065, 0.118, 0.026, { c: P.dark, nu: 6, nv: 4, noise: 0 }); m.beam(s * 0.13, 0.0, 0.03, s * 0.29, -0.06, 0.07, 0.05, { ...Z, tw: 0.022 });
    m.blob(s * 0.085, 0.035 + sin(1.05) * 0.2, -0.05 + cos(1.05) * 0.2, 0.062, { ...Z, nu: 7, nv: 5, noise: 0, sq: 0.8 }); const n = 13, k = 6, ring = i => { const t = i / n, a = 1.05 + t * 6.3, R = 0.2 - t * 0.13, r = 0.064 * (1 - t * 0.7) * (i % 2 ? 1 : 0.84), cx = s * (0.085 + t * 0.19); return Array.from({ length: k }, (_, j) => { const f = 2 * PI * j / k, u = cos(f), v = sin(f); return [V(cx + s * u * r, 0.035 + sin(a) * (R + v * r), -0.05 + cos(a) * (R + v * r)), V(s * u, sin(a) * v, cos(a) * v)]; }); };
    let q = ring(0); for (let i = 1; i <= n; i++) { const p = ring(i), o = { ...W, c: W.c.map(c => c * (i % 2 ? 0.78 : 1)) }; for (let j = 0; j < k; j++) { const A = q[j], Bq = q[(j + 1) % k], D = p[j], E = p[(j + 1) % k], f = (a, b, c) => m.tri(a[0], b[0], c[0], [0, 0], [0.1, 0], [0.1, 0.1], o, a[1], b[1], c[1]); if (s > 0) { f(A, D, E); f(A, E, Bq); } else { f(A, Bq, E); f(A, E, D); } } q = p; }
  } m.pop();
}

// Ebenhoch: rollender Belagerungsturm. Vorderkante bei z = 0,42, damit er buendig vor der Mauer steht
const E_ = { x: 0.7, z0: -0.98, z1: 0.42, d: 3.86, top: 4.72, r: 0.35, l: 1.24, hw: 0.5 };
function ebenhoch(m) {
  const X = E_.x, a = E_.z0, b = E_.z1, D = E_.d, T = E_.top, mz = (a + b) / 2; for (const z of [-0.62, 0.08]) bal(m, -0.84, 0.35, z, 0.84, 0.35, z, 0.12, { c: C.dunkel });
  for (const s of [-1, 1]) bal(m, s * (X - 0.06), 0.5, a, s * (X - 0.06), 0.5, b, 0.17, { c: C.dunkel }); for (const z of [a + 0.06, b - 0.08]) bal(m, -X, 0.53, z, X, 0.53, z, 0.15, { c: C.dunkel });
  for (const s of [-1, 1]) { bal(m, s * (X - 0.06), 0.5, a + 0.07, s * (X - 0.06), T, a + 0.07, 0.13); bal(m, s * (X - 0.06), 0.5, b - 0.09, s * (X - 0.06), T, b - 0.09, 0.13); }
  // Geschosse mit Leitern, hinten offen
  for (const [y, k] of [[1.42, 1], [2.62, -1], [D, 0]]) { for (const s of [-1, 1]) bal(m, s * (X - 0.06), y - 0.1, a, s * (X - 0.06), y - 0.1, b, 0.11); for (const z of [a + 0.07, b - 0.09]) bal(m, -X, y - 0.1, z, X, y - 0.1, z, 0.11); const nb = 6; for (let i = 0; i < nb; i++) { const z = a + 0.02 + (b - a - 0.04) * i / nb, z1 = z + (b - a - 0.04) / nb - 0.012, hole = i > 0 && i < 4 && k !== 0; for (const [p, q] of hole ? (k > 0 ? [[-X, 0.02]] : [[-0.02, X]]) : [[-X, X]]) kis(m, p, q, y - 0.045, y, z, z1, { c: C.brettAlt, lay: LAY.PLANKS }, '.'); } }
  leiter(m, 0.3, 0.55, a + 0.1, 1.58, a + 0.52, 0.36, 5); leiter(m, -0.3, 1.42, a + 0.08, 2.78, a + 0.54, 0.36, 6); leiter(m, 0.3, 2.62, a + 0.06, D + 0.16, a + 0.3, 0.36, 6);
  for (const [y0, y1] of [[0.6, 1.3], [1.45, 2.5]]) { bal(m, -X + 0.06, y0, a + 0.03, X - 0.06, y1, a + 0.03, 0.07, { c: C.alt }); }
  // Verkleidung: Bohlen vorn und seitlich, darueber Haeute
  bretterwand(m, -X, X, 0.3, D - 0.02, b + 0.03, 8, { unten: 0.1 }); for (const s of [-1, 1]) m.at(s * X, 0, mz, s * PI / 2, m => { const w = (b - a) / 2; bretterwand(m, -w, w, 0.34, D - 0.02, 0.03, 8, { unten: 0.1 }); for (const y of [1.0, 2.2, 3.3]) bal(m, -w, y, 0.055, w, y, 0.055, 0.075, { c: C.dunkel }); m.slit(s * 0.3, 2.75, 0.036, 0.3); m.slit(-s * 0.3, 1.5, 0.036, 0.3); });
  for (const y of [0.95, 2.15, 3.3]) bal(m, -X, y, b + 0.055, X, y, b + 0.055, 0.075, { c: C.dunkel });
  haut(m, V(-0.3, 1.5, b + 0.1), V(1, 0, 0), V(0, 1, 0), 0.62, 0); haut(m, V(0.34, 2.62, b + 0.1), V(1, 0, 0), V(0, 1, 0), 0.58, 1); haut(m, V(-0.32, 2.72, b + 0.1), V(1, 0, 0), V(0, 1, 0), 0.5, 2); haut(m, V(0.36, 1.42, b + 0.1), V(1, 0, 0), V(0, 1, 0), 0.5, 1);
  for (const s of [-1, 1]) { const u = V(0, 0, -s), w = V(0, 1, 0), x = s * (X + 0.1); haut(m, V(x, 1.62, mz + 0.24), u, w, 0.58, s > 0 ? 1 : 0); haut(m, V(x, 2.78, mz - 0.26), u, w, 0.6, s > 0 ? 0 : 2); haut(m, V(x, 1.7, mz - 0.42), u, w, 0.46, 2); }
  // Kampfplattform: Brustwehr mit Tuch in Herrschaftsfarbe, vorn die Zugbruecke
  for (const s of [-1, 1]) m.at(s * X, 0, mz, s * PI / 2, m => { const w = (b - a) / 2; bretterwand(m, -w, w, D - 0.05, T, 0.03, 8, { zinne: 0.26 }); m.quad(V(-w + 0.04, D - 0.02, 0.05), V(w - 0.04, D - 0.02, 0.05), V(w - 0.04, D + 0.42, 0.05), V(-w + 0.04, D + 0.42, 0.05), TUCH); m.quad(V(-w + 0.04, D + 0.14, 0.056), V(w - 0.04, D + 0.14, 0.056), V(w - 0.04, D + 0.26, 0.056), V(-w + 0.04, D + 0.26, 0.056), WEISS); marke(m); });
  for (const s of [-1, 1]) m.at(0, 0, a, PI, m => bretterwand(m, s > 0 ? 0.52 : -X, s > 0 ? X : -0.52, D - 0.05, T - 0.1, 0.02, 1)); bal(m, -X, D + 0.5, a + 0.04, X, D + 0.5, a + 0.04, 0.06, { c: C.alt });
  for (const s of [-1, 1]) { bal(m, s * (X - 0.06), T, b - 0.09, s * (X - 0.06), T + 0.42, b - 0.09, 0.12, { c: C.hell }); walze(m, s > 0 ? E_.hw - 0.02 : -X, s > 0 ? X : -E_.hw + 0.02, T + 0.32, b - 0.09, 0.05, EISEN, 7); } bal(m, -X - 0.05, T + 0.42, b - 0.09, X + 0.05, T + 0.42, b - 0.09, 0.12, { c: C.hell });
  m.flag(-X + 0.08, T, a + 0.09, 0.85, 0.46, { pole: 0.95, cut: 0.8 }); marke(m);
}
function fallbruecke(m) { // Drehpunkt im Ursprung, zeigt geoeffnet nach +z
  const w = E_.hw, L = E_.l; for (let i = 0; i < 6; i++) { const x = -w + (2 * w) * i / 6; m.box(x + w / 6, -0.02, L / 2, w / 3 - 0.012, 0.05, L, { lay: LAY.PLANKS, c: ton(m, i % 2 ? C.brett : C.hell), skip: '.' }); } for (const z of [0.12, 0.62, 1.08]) m.beam(-w - 0.03, -0.05, z, w + 0.03, -0.05, z, 0.07, { c: C.dunkel, lay: LAY.TIMBER }); for (const s of [-1, 1]) { m.beam(s * w, 0.05, 0.05, s * w, 0.05, L, 0.06, { c: C.alt, lay: LAY.TIMBER }); m.beam(s * w * 0.6, 0, L - 0.05, s * w * 0.6, -0.02, L + 0.12, 0.05, EISEN); m.beam(s * w * 0.6, -0.01, L + 0.11, s * w * 0.6, -0.14, L + 0.13, 0.045, EISEN); }
  const tuch = (y, z0, z1, o) => m.quad(V(-w + 0.06, y, z0), V(w - 0.06, y, z0), V(w - 0.06, y, z1), V(-w + 0.06, y, z1), o); tuch(-0.03, 0.2, L - 0.1, TUCH); tuch(-0.036, 0.55, 0.8, WEISS); // zeigt nach unten: hochgezogen sieht der Verteidiger die Herrschaftsfarbe
}

// Schirmwand: Bohlenwand auf zwei Raedern
function schirmwand(m) {
  bal(m, -0.66, 0.27, -0.06, 0.66, 0.27, -0.06, 0.09, { c: C.dunkel }); for (const s of [-1, 1]) { bal(m, s * 0.46, 0.27, 0.12, s * 0.46, 0.2, -0.78, 0.085); bal(m, s * 0.46, 0.24, -0.66, s * 0.46, 1.16, 0.0, 0.075); bal(m, s * 0.46, 0.0, -0.74, s * 0.46, 0.24, -0.74, 0.06, { c: C.alt }); } bal(m, -0.56, 0.565, -0.45, 0.56, 0.565, -0.45, 0.06, { c: C.hell });
  m.push(); m.move(0, 0.1, 0.16); m.rotX(-0.13); bretterwand(m, -0.76, 0.76, 0, 1.42, 0.03, 9, { t: 0.06 }); for (const y of [0.24, 0.78, 1.2]) { bal(m, -0.78, y, 0.055, 0.78, y, 0.055, 0.07, { c: C.dunkel }); bal(m, -0.72, y, -0.055, 0.72, y, -0.055, 0.07, { c: C.dunkel }); } for (const x of [-0.7, 0.7]) for (const y of [0.24, 0.78, 1.2]) band(m, x, y, 0.09, 0.07, 0.07, 0.03);
  m.slit(-0.46, 0.86, 0.036, 0.26); m.slit(0.46, 0.86, 0.036, 0.26); schild(m, 0, 0.98, 0.1, 0.24); for (const [p, q] of [[-0.42, -0.2], [0.2, 0.42]]) { m.quad(V(p, 0.3, 0.075), V(q, 0.3, 0.075), V(q, 0.74, 0.075), V(p, 0.74, 0.075), TUCH); marke(m); }
  for (const [x, y, a, b] of [[-0.24, 1.3, 0.3, 0.2], [0.56, 0.6, -0.2, 0.34], [0.3, 1.32, 0.1, 0.5], [-0.6, 0.62, 0.15, 0.28]]) { m.beam(x, y, 0.02, x + a * 0.34, y + b * 0.34, 0.36, 0.018, { c: C.hell, lay: LAY.TIMBER, open: true }); m.beam(x + a * 0.27, y + b * 0.27, 0.29, x + a * 0.34, y + b * 0.34, 0.36, 0.05, { ...WEISS, tw: 0.012 }); marke(m); } m.pop();
}

// Feuerspringolf: Kastengeschuetz auf hohen Raedern, daneben der Glutkorb
const F_ = { y: 0.86, z: 0.26, x: 0.36, a: 0.5, r: 0.43, s0: 0.12, s1: -0.62 };
function springolf(m) {
  const X = 0.46; bal(m, -0.6, F_.r, -0.02, 0.6, F_.r, -0.02, 0.1, { c: C.dunkel }); for (const s of [-1, 1]) { bal(m, s * X, 0.5, -0.3, s * X, 0.5, 0.42, 0.12); for (const z of [-0.22, 0.34]) bal(m, s * X, 0.5, z, s * X, 1.24, z, 0.1, { c: C.hell }); bal(m, s * X, 1.24, -0.3, s * X, 1.24, 0.42, 0.11); bal(m, s * X, 0.56, 0.3, s * X, 1.18, -0.18, 0.06, { c: C.alt }); }
  for (const y of [0.5, 1.24]) for (const z of [-0.22, 0.34]) bal(m, -X - 0.1, y + 0.01, z, X + 0.1, y + 0.01, z, 0.1); for (const s of [-1, 1]) { m.cyl(s * F_.x, 0.56, F_.z, 0.072, 0.072, 0.62, 8, SEIL); marke(m); for (const y of [0.55, 1.19]) { m.cyl(s * F_.x, y, F_.z, 0.12, 0.12, 0.045, 9, { ...EISEN, bottom: true }); marke(m); } m.cyl(s * F_.x, 1.3, F_.z, 0.085, 0.085, 0.05, 8, EISEN); }
  // Laufschiene nach hinten, Lafettenschwanz
  bal(m, 0, F_.y - 0.09, 0.82, 0, F_.y - 0.09, -1.0, 0.11, { tw: 0.17, c: C.hell }); for (const s of [-1, 1]) bal(m, s * 0.07, F_.y - 0.015, 0.8, s * 0.07, F_.y - 0.015, -0.96, 0.035, { c: C.alt }); band(m, 0, F_.y - 0.09, 0.76, 0.19, 0.13, 0.05); band(m, 0, F_.y - 0.09, -0.92, 0.19, 0.13, 0.05); bal(m, 0, 0.5, -0.2, 0, 0.06, -0.98, 0.11); bal(m, 0, 0.14, -0.86, 0, F_.y - 0.14, -0.74, 0.075, { c: C.alt }); kis(m, -0.12, 0.12, 0, 0.07, -1.1, -0.9, { c: C.dunkel, lay: LAY.TIMBER });
  bal(m, -0.32, 0.565, -0.80, 0.32, 0.565, -0.80, 0.065, { c: C.hell }); for (const s of [-1, 1]) bal(m, s * 0.10, F_.y - 0.1, -0.70, s * 0.10, F_.y - 0.1, -0.94, 0.05, { c: C.dunkel }); // Holz zum Schieben, Lager der Winde
  // Glutkorb an einem Ausleger, Ersatzspeere, Wappen
  bal(m, X, 0.72, 0.3, X + 0.2, 0.78, 0.52, 0.045, EISEN); m.at(X + 0.22, 0.72, 0.56, 0, m => { for (let i = 0; i < 6; i++) { const a = i * 1.047; m.beam(cos(a) * 0.07, 0, sin(a) * 0.07, cos(a) * 0.14, 0.2, sin(a) * 0.14, 0.022, EISEN); } m.cyl(0, 0, 0, 0.075, 0.075, 0.02, 7, { ...EISEN, bottom: true }); m.cyl(0, 0.14, 0, 0.133, 0.137, 0.022, 9, { ...EISEN, topO: GLUT }); m.blob(0, 0.13, 0, 0.115, { ...GLUT, nu: 7, nv: 5, noise: 0.25, sq: 0.8 }); flamme(m, 0, 0.16, 0, 0.26); marke(m); });
  for (let i = 0; i < 3; i++) m.at(-X + 0.02 + i * 0.075, 1.328, 0.62 - 0.05 * i, 0.03 * (i - 1), m => { speer(m); m.push(); m.rotX(PI / 2); m.cyl(0, -0.36, 0, 0.034, 0.045, 0.13, 6, { c: C.pech, lay: LAY.CLOTH, bottom: true }); m.pop(); marke(m); }); for (const z of [0.34, -0.22]) band(m, -X + 0.095, 1.335, z, 0.25, 0.085, 0.035, SEIL); bal(m, 0, 1.26, 0.38, 0, 1.5, 0.38, 0.05); schild(m, 0, 1.44, 0.42, 0.16); m.flag(-X, 1.3, -0.22, 0.5, 0.28, { pole: 0.5, cut: 0.8 }); marke(m);
}
// Bogenarm: Drehpunkt im Ursprung, zeigt nach +x
const bogenarm = m => { m.push(); m.rotZ(-PI / 2); m.box(0, -0.08, 0, 0.105, 0.6, 0.085, { c: C.hell, lay: LAY.TIMBER, taper: 0.02, skip: '.' }); m.pop(); band(m, 0.18, 0, 0, 0.05, 0.1, 0.105, SEIL); band(m, 0.48, 0, 0, 0.05, 0.075, 0.08); };
const schlitten = m => { m.box(0, -0.035, -0.09, 0.085, 0.07, 0.2, { c: C.dunkel, lay: LAY.TIMBER, skip: '.' }); m.box(0, 0.03, -0.03, 0.05, 0.05, 0.05, { ...EISEN, skip: '.' }); m.beam(0, 0.02, -0.16, 0, 0.12, -0.22, 0.03, EISEN); };

// Fass mit geschlossenen Reifen, damit man von oben nicht durch den Spalt sieht
const fass = (m, x, y, z, r, h, c, liegt = false) => { const o = { c, lay: LAY.PLANKS }; m.cyl(x, y, z, r * 0.84, r, h / 2, 9, { ...o, skip: 't', bottom: true }); m.cyl(x, y + h / 2, z, r, r * 0.84, h / 2, 9, o); for (const k of [0.2, 0.75]) m.cyl(x, y + h * k, z, r * 0.99, r * 0.99, 0.03, 9, { ...EISEN, bottom: liegt }); };
// Brandkarren: Faesser voll Pech, Stroh und eine Lunte
function brandkarren(m) {
  bal(m, -0.5, 0.34, -0.02, 0.5, 0.34, -0.02, 0.09, { c: C.dunkel }); for (const s of [-1, 1]) { bal(m, s * 0.33, 0.42, 0.62, s * 0.33, 0.5, -0.92, 0.085); } bal(m, -0.5, 0.52, -0.88, 0.5, 0.52, -0.88, 0.06, { c: C.hell }); for (let i = 0; i < 6; i++) kis(m, -0.4, 0.4, 0.46, 0.5, -0.56 + i * 0.195, -0.375 + i * 0.195, { c: C.brettAlt, lay: LAY.PLANKS });
  bal(m, 0, 0, 0.5, 0, 0.42, 0.42, 0.06, { c: C.alt }); for (const s of [-1, 1]) { kis(m, s * 0.41 - 0.022, s * 0.41 + 0.022, 0.5, 0.68, -0.54, 0.6, { ...LACK }, '.'); for (const z of [-0.5, 0.05, 0.56]) bal(m, s * 0.42, 0.46, z, s * 0.44, 0.74, z, 0.05, { c: C.dunkel }); } kis(m, -0.4, 0.4, 0.5, 0.7, 0.585, 0.625, LACK, '.');
  for (const [x, z] of [[-0.2, 0.36], [0.2, 0.36], [-0.2, -0.02], [0.2, -0.02], [0, -0.36]]) { fass(m, x, 0.5, z, 0.175, 0.42, ton(m, C.dunkel)); m.cyl(x, 0.92, z, 0.13, 0.11, 0.02, 9, { c: C.pech, lay: LAY.METAL }); m.box(x + 0.09, 0.55, z + 0.15, 0.045, 0.3, 0.02, { c: C.pech, lay: LAY.METAL, skip: '.' }); marke(m); }
  m.push(); m.move(0.02, 1.05, 0.17); m.rotX(PI / 2); m.move(0, -0.2, 0); fass(m, 0, 0, 0, 0.16, 0.4, ton(m, C.dunkel), true); m.pop(); marke(m);
  for (const [x, z, s] of [[-0.24, -0.42, 0.2], [0.25, -0.4, 0.19], [-0.02, 0.56, 0.17]]) { m.blob(x, 0.6, z, s, { c: ton(m, C.stroh), lay: LAY.STRAW, nu: 7, nv: 5, noise: 0.3, sq: 0.7 }); for (let i = 0; i < 5; i++) { const a = m.rnd() * 6.3; m.beam(x, 0.62, z, x + cos(a) * s * 1.5, 0.62 + 0.12 * m.rnd(), z + sin(a) * s * 1.5, 0.018, { c: C.stroh, lay: LAY.STRAW, open: true }); } marke(m); }
  // vorn drei Pechfackeln auf Spiessen, in der Mitte die glimmende Lunte
  for (const [x, l] of [[-0.3, 0.42], [0, 0.52], [0.3, 0.42]]) { m.beam(x, 0.52, 0.58, x * 1.2, 0.7, 0.58 + l, 0.04, { c: C.hell, lay: LAY.TIMBER }); m.push(); m.move(x * 1.2, 0.7, 0.58 + l); m.blob(0, 0, 0, 0.075, { c: C.pech, lay: LAY.CLOTH, nu: 6, nv: 4, noise: 0.2 }); m.blob(0, 0.035, 0, 0.066, { ...GLUT, nu: 6, nv: 4, noise: 0.3 }); flamme(m, 0, 0.03, 0, 0.22); m.pop(); marke(m); }
  m.beam(0, 1.18, 0.17, 0.03, 1.3, 0.1, 0.022, { ...SEIL }); m.blob(0.035, 1.32, 0.09, 0.035, { ...GLUT, nu: 6, nv: 4 }); m.flag(-0.42, 0.7, -0.5, 0.42, 0.25, { pole: 0.62, cut: 0.8 }); marke(m);
}

// Turmspringolf: Riesenarmbrust auf dem Drehkranz. Ursprung = Oberkante des Kranzes
const T_ = { y: 0.66, z: 0.3, x: 0.27, s0: 0.14, s1: -0.6, n: 0.05 };
function turmspringolf(m) {
  m.cyl(0, 0, 0, 0.2, 0.15, 0.1, 10, { c: C.dunkel, lay: LAY.TIMBER }); m.cyl(0, 0.08, 0, 0.09, 0.08, 0.3, 8, EISEN); for (const s of [-1, 1]) { bal(m, s * 0.3, 0.04, 0.26, s * 0.09, 0.4, 0.03, 0.075); bal(m, s * 0.3, 0.04, -0.34, s * 0.09, 0.4, -0.05, 0.075); bal(m, s * 0.3, 0.04, 0.32, s * 0.3, 0.04, -0.42, 0.08, { c: C.dunkel }); bal(m, s * 0.125, 0.3, 0, s * 0.125, 0.7, 0, 0.075, { c: C.hell }); } walze(m, -0.2, 0.2, T_.y - 0.1, 0, 0.035, EISEN, 7);
  m.push(); m.move(0, T_.y, 0); m.rotX(T_.n); // Rohr leicht geneigt
  bal(m, 0, -0.09, 0.98, 0, -0.09, -0.92, 0.11, { tw: 0.15, c: C.hell }); for (const s of [-1, 1]) bal(m, s * 0.062, -0.015, 0.94, s * 0.062, -0.015, -0.88, 0.03, { c: C.alt }); band(m, 0, -0.09, 0.9, 0.17, 0.13, 0.05); band(m, 0, -0.09, -0.3, 0.17, 0.13, 0.05);
  for (const y of [-0.24, 0.2]) { bal(m, -0.42, y, T_.z, 0.42, y, T_.z, 0.1, { tw: 0.16 }); band(m, -0.4, y, T_.z, 0.05, 0.12, 0.18); band(m, 0.4, y, T_.z, 0.05, 0.12, 0.18); } for (const s of [-1, 1]) { bal(m, s * 0.13, -0.2, T_.z, s * 0.13, 0.16, T_.z, 0.07); bal(m, s * 0.4, -0.2, T_.z, s * 0.4, 0.16, T_.z, 0.06); m.cyl(s * T_.x, -0.19, T_.z, 0.06, 0.06, 0.35, 8, SEIL); m.cyl(s * T_.x, 0.25, T_.z, 0.085, 0.085, 0.045, 9, EISEN); m.cyl(s * T_.x, -0.33, T_.z, 0.085, 0.085, 0.045, 9, { ...EISEN, bottom: true }); marke(m); }
  schild(m, 0, 0.42, T_.z + 0.03, 0.15); bal(m, 0, 0.22, T_.z, 0, 0.34, T_.z, 0.05); m.pop();
}
// Winde der Armbrüste, Achse x: je Seite zwei gekreuzte Hebel, r = halbe Länge. Am Turm sind sie lang, weil die Achse über den Köpfen liegt
const spanner = r => m => { walze(m, -0.17, 0.17, 0, 0, 0.05, { c: C.dunkel, lay: LAY.TIMBER }); walze(m, -0.05, 0.05, 0, 0, 0.062, SEIL); for (const s of [-1, 1]) { walze(m, s > 0 ? 0.17 : -0.22, s > 0 ? 0.22 : -0.17, 0, 0, 0.03, EISEN, 7); for (const a of [0.5, 0.5 + PI / 2]) bal(m, s * 0.2, -sin(a) * r, -cos(a) * r, s * 0.2, sin(a) * r, cos(a) * r, 0.036, { c: C.hell }); } };
const X_ = { firebolt: [F_.y - 0.09, -0.865], ballista: [T_.y - 0.1 * cos(T_.n) + 0.84 * sin(T_.n), -0.1 * sin(T_.n) - 0.84 * cos(T_.n)] }; // Achse der Winde: Höhe, längs
// Turmmange: kurzes, schweres Wurfgeschuetz mit Weidenkorb
const G_ = { x: 0.36, y: 0.3, z: 0.02, l: 1.0, w0: 0.51, w1: 1.5, winde: [0.3, -0.52], haken: 0.6 };
function turmmange(m) {
  const X = G_.x; for (const s of [-1, 1]) { bal(m, s * X, 0.1, -0.7, s * X, 0.1, 0.66, 0.17, { c: C.dunkel }); band(m, s * X, 0.1, 0.56, 0.19, 0.19, 0.06); band(m, s * X, 0.1, -0.6, 0.19, 0.19, 0.06); } for (const z of [0.52, -0.38]) bal(m, -X - 0.12, 0.13, z, X + 0.12, 0.13, z, 0.12, { c: C.dunkel });
  for (const s of [-1, 1]) { bal(m, s * X, 0.16, 0.26, s * X, 1.16, 0.26, 0.13, { c: C.hell }); bal(m, s * X, 0.18, 0.62, s * X, 0.9, 0.31, 0.085); bal(m, s * X, 0.18, -0.3, s * X, 0.8, 0.21, 0.08); band(m, s * X, 0.84, 0.26, 0.15, 0.05, 0.15); bal(m, s * X, 0.16, G_.winde[1], s * X, 0.42, G_.winde[1], 0.11, { c: C.dunkel }); }
  bal(m, -X - 0.15, 0.92, 0.26, X + 0.15, 0.92, 0.26, 0.15, { c: C.hell }); walze(m, -0.25, 0.25, 0.92, 0.14, 0.1, { c: C.leder, lay: LAY.CLOTH }); for (const x of [-0.18, 0, 0.18]) walze(m, x - 0.022, x + 0.022, 0.92, 0.14, 0.107, SEIL);
  walze(m, -X + 0.09, X - 0.09, G_.y, G_.z, 0.08, SEIL, 8); for (const s of [-1, 1]) { const a = s * (X + 0.08), b = s * (X + 0.13); walze(m, min(a, b), max(a, b), G_.y, G_.z, 0.13, EISEN, 10); } schild(m, 0, 0.62, 0.44, 0.18); bal(m, -X, 0.6, 0.38, X, 0.6, 0.38, 0.07, { c: C.alt });
}
const korbsteine = m => { for (const [x, y, z, r] of [[-0.09, 0.02, -0.06, 0.09], [0.09, 0.02, -0.05, 0.085], [0, 0.03, 0.1, 0.09], [0.01, 0.1, 0, 0.09]]) fels(m, x, y, z, r, r * 99 + x * 7); };

// Sturmleiter: Fuss im Ursprung, Laenge LEITER entlang +y, wird beim Setzen auf die Mauerhoehe gestreckt
const LEITER = 3.62;
function sturmleiter(m) { const w = 0.19, L = LEITER; for (const s of [-1, 1]) { bal(m, s * w, 0, 0, s * w * 0.92, L, 0, 0.07, { c: C.hell }); m.beam(s * w, 0.02, 0, s * w, -0.1, 0.01, 0.045, EISEN); m.beam(s * w * 0.92, L - 0.04, 0, s * w * 0.92, L + 0.05, 0.17, 0.045, EISEN); m.beam(s * w * 0.92, L + 0.06, 0.16, s * w * 0.92, L - 0.12, 0.2, 0.04, EISEN); } for (let i = 0; i < 13; i++) { const y = 0.2 + i * 0.27; bal(m, -w - 0.03, y, 0, w + 0.03, y, 0, 0.045, { c: C.hell }); if (i % 4 === 1) for (const s of [-1, 1]) band(m, s * w, y, 0, 0.09, 0.07, 0.09, SEIL); } m.box(0, L - 0.42, 0.0, 0.33, 0.16, 0.05, { ...TUCH, skip: '.' }); }
// gefaellter Stamm der Falle, Laenge entlang x, Halbmesser 1 wird skaliert
function stamm(m) { m.push(); m.move(-1, 0, 0); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 1, 0.94, 2, 10, { c: lin('#8a6a49'), lay: LAY.BARK, bottom: true, uvR: 1 }); m.pop(); for (const s of [-1, 1]) { m.push(); m.move(s * 1.001, 0, 0); m.rotZ(-s * PI / 2); m.cyl(0, 0, 0, s > 0 ? 0.93 : 0.97, 0.9, 0.006, 10, { c: lin('#d9b680'), lay: LAY.TIMBER }); m.pop(); } for (const [x, a] of [[-0.5, 0.6], [0.2, 2.4], [0.62, 4.2]]) m.beam(x, sin(a) * 0.8, cos(a) * 0.8, x + 0.03, sin(a) * 1.35, cos(a) * 1.35, 0.32, { c: lin('#8a6a49'), lay: LAY.BARK, tw: 0.05 }); }

// ---------- 3. Instanzgruppen ----------
const STRIDE = 20; // Matrixzeilen iR0..iR2, Herrschaftsfarbe, Zustand (Bau, Schaden, Glut, Zufall)
function pack(m) { // sparsame Puffer: Normalen in Bytes, Farbe und Zusatzwerte in halber Genauigkeit
  const n = m.pos.length / 3, nor = new Int8Array(n * 4), col = new Float32Array(n * 4), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { nor[i * 4 + k] = max(-127, min(127, Math.round(m.nor[i * 3 + k] * 127))); col[i * 4 + k] = m.col[i * 3 + k]; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2)); g.setAttribute('color', new THREE.Float16BufferAttribute(col, 4)); g.setAttribute('aux', new THREE.Float16BufferAttribute(m.aux, 4)); g.userData = { tris: n / 3, marken: m.marken || [n] }; return g;
}
const NO_SHADOW = new Set(['seil', 'seilende', 'kette', 'speer', 'korbsteine']);
const NOOP = () => {};
class Gruppe {
  constructor(root, name, geo, mat, cap = 4) { this.src = geo; this.n = 0; this.prevN = -1; this.dirty = true; this.cap = 0; this.d = null; this._range = { start: 0, count: 0 }; const g = this.geo = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.instanceCount = 0; this.grow(cap); const e = this.mesh = new THREE.Mesh(g, mat); e.name = name; e.frustumCulled = false; e.matrixAutoUpdate = false; e.renderOrder = -2; e.castShadow = !NO_SHADOW.has(name); e.receiveShadow = true; root.add(e); }
  grow(cap) { const d = new Float32Array(cap * STRIDE); if (this.d) d.set(this.d); this.d = d; this.cap = cap; this.prevN = -1; this.dirty = true; const b = this.buf = new THREE.InstancedInterleavedBuffer(d, STRIDE, 1); b.setUsage(THREE.DynamicDrawUsage); b.updateRanges = [this._range]; b.clearUpdateRanges = NOOP; for (const [k, s, o] of [['iR0', 4, 0], ['iR1', 4, 4], ['iR2', 4, 8], ['iTeam', 3, 12], ['iState', 4, 16]]) this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o)); }
  // B = Lage des Geraets, L = Lage des Teils darin (beide 3x4, zeilenweise)
  put(B, L, S) {
    if (this.n >= this.cap) this.grow(this.cap * 2);
    const n = this.n++, o = n * STRIDE, d = this.d;
    let dirty = this.dirty || n >= this.prevN, prev;
    for (let i = 0; i < 3; i++) {
      const r = i * 4, a = B[r], b = B[r + 1], c = B[r + 2];
      for (let j = 0; j < 4; j++) {
        const v = a * L[j] + b * L[4 + j] + c * L[8 + j] + (j === 3 ? B[r + 3] : 0);
        prev = d[o + r + j]; d[o + r + j] = v;
        if (!dirty && d[o + r + j] !== prev) dirty = true;
      }
    }
    const t = S.team, t0 = t[0], t1 = t[1], t2 = t[2], dmg = S.dmg, rnd = S.rnd;
    prev = d[o + 12]; d[o + 12] = t0; if (!dirty && d[o + 12] !== prev) dirty = true;
    prev = d[o + 13]; d[o + 13] = t1; if (!dirty && d[o + 13] !== prev) dirty = true;
    prev = d[o + 14]; d[o + 14] = t2; if (!dirty && d[o + 14] !== prev) dirty = true;
    prev = d[o + 16]; d[o + 16] = 1; if (!dirty && d[o + 16] !== prev) dirty = true;
    prev = d[o + 17]; d[o + 17] = dmg; if (!dirty && d[o + 17] !== prev) dirty = true;
    prev = d[o + 18]; d[o + 18] = 0; if (!dirty && d[o + 18] !== prev) dirty = true;
    prev = d[o + 19]; d[o + 19] = rnd; if (!dirty && d[o + 19] !== prev) dirty = true;
    this.dirty = dirty;
  }
  flush(keep) { const n = this.n; this.geo.instanceCount = n; this.mesh.visible = n > 0 || keep; if (n && (this.dirty || n !== this.prevN)) { this._range.start = 0; this._range.count = n * STRIDE; this.buf.needsUpdate = true; } this.prevN = n; this.dirty = false; }
  dispose() { this.geo.dispose(); }
}

// ---------- 4. Bewegung ----------
const L = new Float64Array(12), B = new Float64Array(12), ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
// Lage eines Teils: Verschiebung, Drehung um x, gleichmaessige Groesse
const um = (x, y, z, a = 0, s = 1) => { const c = cos(a) * s, e = sin(a) * s; L[0] = s; L[1] = L[2] = 0; L[3] = x; L[4] = 0; L[5] = c; L[6] = -e; L[7] = y; L[8] = 0; L[9] = e; L[10] = c; L[11] = z; return L; };
// Drehung um die Hochachse, danach Neigung n um x (Bogenarme auf geneigtem Rohr)
const quer = (x, y, z, a, n = 0) => { const c = cos(a), e = sin(a), k = cos(n), q = sin(n); L[0] = c; L[1] = 0; L[2] = e; L[3] = x; L[4] = q * e; L[5] = k; L[6] = -q * c; L[7] = y; L[8] = -k * e; L[9] = q; L[10] = k * c; L[11] = z; return L; };
// Seil oder Kette von a nach b, Halbmesser r
export const spann = (ax, ay, az, bx, by, bz, r) => { let x = bx - ax, y = by - ay, z = bz - az; const l = hypot(x, y, z) || 1e-4, k = 1 / l; let ux = abs(x * k) > 0.9 ? 0 : 1, uy = ux ? 0 : 1; const t = (ux * x + uy * y) * k * k; let vx = ux - t * x, vy = uy - t * y, vz = -t * z; const q = r / (hypot(vx, vy, vz) || 1); vx *= q; vy *= q; vz *= q; const wx = (y * vz - z * vy) * k, wy = (z * vx - x * vz) * k, wz = (x * vy - y * vx) * k; L[0] = vx; L[1] = wx; L[2] = x; L[3] = ax; L[4] = vy; L[5] = wy; L[6] = y; L[7] = ay; L[8] = vz; L[9] = wz; L[10] = z; L[11] = az; return L; };
// Wurfarm: [Ausschlag 0 gespannt … 1 am Polster, Windenweg 0…1, Geschoss liegt bereit, Zugseil sichtbar]
const wurf = p => { if (p <= 0) return [0, 0, true, true]; if (p < 0.013) return [(p / 0.013) ** 2, 1, false, false]; const t = (p - 0.013) / 0.045; if (p < 0.3) return [1 - 0.17 * exp(-t * 0.95) * abs(sin(t * 2.7)), 1, false, p > 0.24]; const k = ss(0.3, 0.84, p); return [1 - k, 1 - k, p > 0.9, true]; };

// Halbmesser des Steins in Schale, Schleuder und Händen
export const STEIN = { catapult: 0.145, trebuchet: 0.19, mangonel: 0.12 }, TASCHE = 0.14;
const BAU = {
  mange(v, o, S) {
    const [a, w, da, zug] = wurf(o.phase), M = M_, t = M.w0 + (M.w1 - M.w0) * a, c = cos(t), e = sin(t), H = M.haken; v.fest('mange', S); v.raeder('rad', S, o, [[0.62, 0.76], [0.62, -0.4]], M.r);
    if (S.b < 0.86) return; v.teil('mangenarm', um(0, M.y, M.z, t), S); v.teil('haspel', um(0, M.winde[0] + 0.12, M.winde[1], windung('catapult', o.phase)), S); if (zug) v.teil('seil', spann(0, M.winde[0] + 0.19, M.winde[1], 0, M.y + e * H - c * 0.05, M.z - c * H - e * 0.05, 0.018), S); else v.lose(S, 0, M.winde[0] + 0.19, M.winde[1], o.phase, 0.013, M.y + e * H, M.z - c * H, -1.22); if (da && !o.leer && S.b >= 1) v.teil('brocken', um(0, M.y + e * M.l + c * 0.13, M.z - c * M.l + e * 0.13, t + S.rnd * 5, STEIN.catapult), S);
  },
  blide(v, o, S) {
    const p = o.phase, M = B_; v.fest('blide', S); if (S.b < 0.84) return;
    // Balken: Fall des Gegengewichts, Ausschwingen, Niederwinden
    let a = M.w0, sw = 0, al; const T = (p - 0.022) / 0.05; if (p > 0 && p < 0.022) a = M.w0 + (PI * 0.5 + 0.42 - M.w0) * (p / 0.022) ** 1.8; else if (p >= 0.022 && p < 0.36) { a = PI / 2 + 0.42 * exp(-T * 0.55) * cos(T * 2.5); sw = 0.5 * exp(-T * 0.5) * sin(T * 3.1); } else if (p >= 0.36) a = PI / 2 + (M.w0 - PI / 2) * ss(0.36, 0.88, p);
    const c = cos(a), e = sin(a), tx = 0, ty = M.y + e * M.l, tz = -c * M.l; v.teil('blidenarm', um(0, M.y, 0, a), S); v.teil('gegengewicht', um(0, M.y - e * M.k, c * M.k, sw), S);
    v.teil('grosswinde', um(0, M.winde[0], M.winde[1], windung('trebuchet', p)), S); if (p <= 0 || p > 0.33) v.teil('seil', spann(0, M.winde[0] + 0.1, M.winde[1], 0, M.y + e * M.haken - c * 0.09, -c * M.haken - e * 0.09, 0.022), S); else v.lose(S, 0, M.winde[0] + 0.1, M.winde[1], p, 0.022, ty, tz, -2.15);
    // Schleuder: liegt in der Rinne, peitscht herum, haengt danach vom Balkenende
    let px, py; const s = M.s; if (p > 0 && p < 0.36) { al = p < 0.022 ? -1.5 * PI * (p / 0.022) ** 1.5 : -PI * 2.5 + PI * exp(-T * 0.9) * cos(T * 2.1); px = cos(al) * s; py = sin(al) * s; } else { px = 0; py = -s; } let y = ty + py, z = tz + px; if (y < 0.16 || (p > 0 && p < 0.005)) { y = 0.16; z = tz + sqrt(max(0, s * s - (ty - y) ** 2)); } const X = p > 0.8 ? TASCHE * ss(0.8, 0.87, p) * (1 - ss(0.95, 1, p)) : 0; /* zum Laden liegt die Tasche am Rand der Rinne, dort reicht der Mann hin */ for (const q of [-1, 1]) v.teil('seil', spann(tx, ty, tz, X + q * 0.13, y + 0.03, z, 0.014), S); v.teil('tasche', um(X, y, z, 0), S); if (S.b >= 1 && !o.leer && (p <= 0 || p > ANKER.trebuchet[2])) v.teil('brocken', um(X, y + 0.12, z, S.rnd * 5, STEIN.trebuchet), S);
  },
  widder(v, o, S) {
    const p = o.phase; v.fest('widder', S); v.raeder('rad', S, o, [[0.72, W_.z0 + 0.42], [0.72, W_.z1 - 0.36]], 0.31); if (S.b < 0.86) return;
    const st = v.steuer.get(o.id), s = (st?.s ?? balken(p)) - (o.ruck || 0), l = W_.l, h = W_.h + l - sqrt(l * l - s * s), zz = p > 0.05 && p < 0.12 ? sin(p * 900) * 0.006 : 0; v.teil('rammbock', um(0, h + zz, -0.42 + s), S);
    for (const z of [-0.93, 0.1]) for (const q of [-1, 1]) v.teil('kette', spann(q * 0.05, W_.first - 0.06, z, q * 0.10, h + zz + 0.04, z + s, 0.011), S);
  },
  ebenhoch(v, o, S) {
    v.fest('ebenhoch', S); v.raeder('bohlenrad', S, o, [[0.8, -0.62], [0.8, 0.08]], E_.r); if (S.b < 0.88) return; const st = v.steuer.get(o.id), k = st ? 0 : v.dock(o), low = o.h === undefined ? 0.07 : min(0.75, max(-0.2, atan2(E_.d - o.h - 0.82, 0.9))), f = st ? st.f : -PI / 2 * (1 - k) + low * k, y0 = E_.d + 0.06, z0 = E_.z1 + 0.05;
    v.teil('fallbruecke', um(0, y0, z0, f), S); const z1 = 0.95, c = cos(f), e = sin(f), up = E_.top + 0.32; for (const q of [-1, 1]) v.teil('kette', spann(q * 0.53, up, E_.z1 - 0.03, q * 0.5, y0 - e * z1 + c * 0.06, z0 + c * z1 + e * 0.06, 0.013), S);
  },
  schirmwand(v, o, S) { v.fest('schirmwand', S); v.raeder('rad', S, o, [[0.64, -0.06]], 0.27); },
  feuerspringolf(v, o, S) { v.fest('springolf', S); v.raeder('rad', S, o, [[0.6, -0.02]], F_.r); if (S.b >= 0.86) v.armbrust(S, o.phase, F_.x, F_.y, F_.z, F_.s0, F_.s1, 0, 'brandspeer', 0, 'firebolt'); },
  brandkarren(v, o, S) { v.fest('brandkarren', S); v.raeder('rad', S, o, [[0.5, -0.02]], 0.36); },
  turmspringolf(v, o, S) { v.fest('turmspringolf', S); if (S.b >= 0.8) v.armbrust(S, o.phase, T_.x, 0, T_.z, T_.s0, T_.s1, T_.n, 'speer', T_.y, 'ballista'); },
  turmmange(v, o, S) { const [a, w, da, zug] = wurf(o.phase), M = G_, t = M.w0 + (M.w1 - M.w0) * a, c = cos(t), e = sin(t), H = M.haken; v.fest('turmmange', S); if (S.b < 0.86) return; v.teil('korbarm', um(0, M.y, M.z, t), S); v.teil('haspel', um(0, M.winde[0] + 0.12, M.winde[1], windung('mangonel', o.phase), 0.86), S); if (zug) v.teil('seil', spann(0, M.winde[0] + 0.18, M.winde[1], 0, M.y + e * H - c * 0.05, M.z - c * H - e * 0.05, 0.017), S); if (da && S.b >= 1) v.teil('korbsteine', um(0, M.y + e * M.l + c * 0.1, M.z - c * M.l + e * 0.1, t), S); },
  // Fuss knapp vor dem Mauersockel, Kopf an der Bruestung. up (oder build) 0…1 richtet sie auf, h = Hoehe des Wehrgangs ueber dem Boden
  sturmleiter(v, o, S) { const up = ss(0, 1, o.up ?? o.build ?? 1), H = o.h === undefined ? 3.4 : max(1.2, o.h + 0.26), dz = min(0.86, H * 0.3), k = hypot(H, dz) / LEITER, a = -1.42 + (1.42 + atan2(dz, H)) * up; um(0, 0.03, -0.38, a); L[5] *= k; L[9] *= k; L[1] *= k; v.teil('sturmleiter', L, S); },
  // drei Staemme rollen hintereinander: w = -1, 0, 1
  stamm(v, o, S) { const r = 0.2, z = (o.w || 0) * 0.52, y = r + (v.hoch ? v.dh(0, z) : 0); um(0, y, z, (o.roll || 0) / r + (o.w || 0)); L[0] = 1.32; for (const i of [5, 6, 9, 10]) L[i] *= r; v.teil('stamm', L, S); },
};
const KIND = { catapult: 'mange', trebuchet: 'blide', ram: 'widder', belfry: 'ebenhoch', mantlet: 'schirmwand', firebolt: 'feuerspringolf', firecart: 'brandkarren', ballista: 'turmspringolf', mangonel: 'turmmange', ladderUp: 'sturmleiter', log: 'stamm' };
const TEILE = { rad: m => speichenrad(m), radbruch: m => speichenrad(m, true), bohlenrad: scheibenrad, seil, seilende: seil, kette, brocken, speer, brandspeer, mange, mangenarm: m => loeffelarm(m, M_.l), haspel, blide, blidenarm, gegengewicht, grosswinde, tasche, widder, rammbock, ebenhoch, fallbruecke, schirmwand, springolf, bogenarm, schlitten, spanner: spanner(0.18), turmspanner: spanner(0.3), brandkarren, turmspringolf, turmmange, korbarm: m => loeffelarm(m, G_.l, true), korbsteine, sturmleiter, stamm };
const BODEN = new Set(['mange', 'blide', 'widder', 'ebenhoch', 'schirmwand', 'springolf', 'brandkarren']); // stehen auf dem Boden: Kontaktschatten
const TURM = new Set(['ballista', 'mangonel', 'ladderUp', 'log']), NEUTRAL = [0.42, 0.36, 0.27]; // folgen nicht der Gelaendeneigung
const GEO = new Map(); // Geometrien sind weltunabhaengig und entstehen nur einmal je Seite
// „mange:1“ und „mange:2“ sind dieselben Modelle mit gebrochenen Balken, fehlenden Brettern und zerfetzter Fahne. Sie entstehen erst, wenn ein Geraet so weit ist
const geo = k => { let g = GEO.get(k); if (!g) { const [n, st] = k.split(':'), m = new Mesher(); m.seed = 11; m.groundAO = BODEN.has(n); m.schad = +st || 0; m.zahl = 0; if (m.schad > 1) m.flag = (x, y, z, l, h, o) => Mesher.prototype.flag.call(m, x, y, z, l * 0.55, h * 0.8, { ...o, cut: 1.4 }); TEILE[n](m); GEO.set(k, g = pack(m)); } return g; };
const SCHLINGE = [0, 0.04, 0.2, 0.26, 0.02, -0.2]; // Bogen, in dem das lose Zugseil liegt
const STUFE1 = 0.34, STUFE2 = 0.66, WANKT = new Set(['catapult', 'ram', 'belfry', 'mantlet', 'firebolt', 'firecart']); // Anteil verlorener Haltbarkeit; Geraet, das beim Rollen schaukelt
const huepf = (t, T, h) => (t > 0 && t < T ? 4 * h * (t / T) * (1 - t / T) : 0);
// Rueckstoss des Gestells: [Versatz laengs, Neigung nach vorn, Drehpunkt der Neigung laengs]. Zeiten in Sekunden, aus der Phase und der Ladezeit in js/data/units.js
const K_ = [0, 0, 0], stoss = (z, n, um) => { K_[0] = z; K_[1] = n; K_[2] = um; return K_; };
const RUECK = {
  catapult: p => { if (p <= 0) return null; if (p < 0.013) return stoss(0.02 * sin(PI * p / 0.013), -0.03 * sin(PI * p / 0.013), 0.76); const t = (p - 0.013) * 7.8; if (p > 0.37) return null; return stoss(-0.17 * (1 - exp(-t * 7)) * (1 - ss(0.25, 0.36, p)), (huepf(t, 0.36, 0.17) + huepf(t - 0.36, 0.2, 0.05) + huepf(t - 0.56, 0.12, 0.014)) / 1.16, 0.76); }, // der Arm schlaegt ans Polster: Die Hinterraeder heben ab, das Gestell rollt zurueck, die Leute schieben es wieder hin
  trebuchet: p => { if (p <= 0 || p > 0.36) return null; if (p < 0.022) return stoss(0, -0.024 * ss(0, 0.022, p), 0); const T = (p - 0.022) / 0.05; return stoss(0.05 * exp(-T * 0.6) * sin(T * 2.5), -0.024 * exp(-T * 0.5) * cos(T * 2.5), 0); }, // das Gegengewicht wiegt den ganzen Bock
  firebolt: p => { if (p <= 0 || p > 0.6) return null; const t = p * 5.5, a = min(1, p / 0.01); return stoss(-0.15 * a * exp(-t * 2.2), -0.05 * a * exp(-t * 5) * cos(t * 15), -0.02); },
  mangonel: p => { if (p <= 0.013 || p > 0.2) return null; const t = (p - 0.013) * 9.5; return stoss(0, (huepf(t, 0.26, 0.05) + huepf(t - 0.26, 0.14, 0.012)) / 0.9, 0.6); },
};

// ---------- 5. Ansicht ----------
const GESTELLE = ['mange', 'blide', 'widder', 'ebenhoch', 'schirmwand', 'springolf', 'brandkarren', 'turmspringolf', 'turmmange'];
export class SiegeView {
  // opts.heightAt(x, z): wenn vorhanden, neigen sich fahrbare Geraete mit dem Hang
  constructor(scene, opts = {}) {
    this.opts = opts; this.hoch = opts.heightAt || null; this.root = new THREE.Group(); this.root.name = 'belagerung'; this.root.matrixAutoUpdate = false; scene.add(this.root); this._wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0; this._mats = [false, true].map(w => makeBuildMaterial({ rows: true, mask: false, bump: 0.05, wetter: w })); this.mat = this._mats[this._wet]; this.G = new Map(); for (const k in TEILE) this.G.set(k, new Gruppe(this.root, k, geo(k), this.mat, k === 'rad' || k === 'seil' ? 32 : 6));
    for (const k of GESTELLE) for (const st of [1, 2]) this.G.set(k + ':' + st, new Gruppe(this.root, k + ':' + st, geo(k + ':' + st), this.mat, 3)); // beschädigte Gestelle beim Laden bauen, nicht beim ersten Treffer im Gefecht
    // Haken der Belagerung (js/render/sturm-leiter.js): fremd = Arten, die ein Baustein selbst zeichnet; steuer = Lage eines Ebenhochs { x, y, z Versatz, nick Neigung nach vorn, roll Radweg, f Winkel der Fallbruecke }
    this.fremd = new Set(); this.steuer = new Map();
    // Haken der Mannschaft (js/render/geraet-mannschaft.js): takt(id) liefert die Bildphase aus der wirklichen Ladezeit, leer(id) = kein Stein mehr da. lagen = fertige Lage je Gerät (3x4, zeilenweise), dort greifen die Hände hin
    this.takt = null; this.leer = null; this.lagen = new Map();
    this.docks = new Map(); this.regung = new Map(); this.welt = null; this.sites = []; this.ns = 0; this.S = { team: NEUTRAL, dmg: 0, st: 0, rnd: 0.5, b: 1 }; this.frames = 0; this.now = performance.now(); this.stats = { engines: 0, draws: 0, tris: 0 };
    // regung = Schaukeln und Rueckstoss je Geraet { z Versatz laengs }, welt = Welt der Simulation fuer die Schadensstufen, beides nur fuers Bild
  }
  begin(steht = false) {
    const wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0;
    if (wet !== this._wet) {
      this._wet = wet; this.mat = this._mats[wet];
      for (const g of this.G.values()) g.mesh.material = this.mat;
      for (const q of this.sites) q.g.mesh.material = this.mat;
    }
    for (const g of this.G.values()) g.n = 0; this.ns = 0; this.stats.engines = 0; const t = performance.now(); this.dt = steht ? 0 : min(0.1, (t - this.now) / 1000); /* in der Pause klingt auch kein Schaukeln aus */ this.now = t; this.frames++;
  }
  // o: phase, roll, team [r,g,b], build, seed; dazu id und dock (Ebenhoch), up und h (Leiter), w (Stamm), dmg (Schaden 0…1)
  add(kind, x, y, z, yaw, o = {}) {
    const f = BAU[KIND[kind]]; if (!f || this.fremd.has(kind)) return; const st = this.steuer.get(o.id); if (st) { x += st.x; y += st.y; z += st.z; } const S = this.S; S.team = o.team || NEUTRAL; S.dmg = o.dmg ?? this.schaden(o.id); S.st = S.dmg > STUFE2 ? 2 : S.dmg > STUFE1 ? 1 : 0; S.rnd = o.seed ?? 0.5; S.b = kind === 'ladderUp' ? 1 : o.build ?? 1; this.x = x; this.y = y; this.z = z; const s = sin(yaw), c = cos(yaw); this.s = s; this.c = c; this.stats.engines++;
    B[0] = c; B[1] = 0; B[2] = s; B[3] = x; B[4] = 0; B[5] = 1; B[6] = 0; B[7] = y; B[8] = -s; B[9] = 0; B[10] = c; B[11] = z; if (this.hoch && !TURM.has(kind)) this.neigen(kind === 'trebuchet' ? 1.2 : 0.7, kind === 'belfry' ? 0.35 : 1); if (st?.nick) { const e = sin(st.nick), k = cos(st.nick); for (let i = 0; i < 12; i += 4) { const u = B[i + 1], v = B[i + 2]; B[i + 1] = u * k + v * e; B[i + 2] = v * k - u * e; } } const Q = this.O ||= {}; Object.assign(Q, { phase: 0, roll: 0, up: undefined, build: undefined, h: undefined, dock: undefined, id: undefined, w: 0 }, o); if (st) Q.roll += st.roll; if (this.takt && Q.id !== undefined) { const p = this.takt(Q.id); if (p >= 0) Q.phase = p; Q.leer = this.leer(Q.id); } if (!(Q.phase > 0 && Q.phase < 1)) Q.phase = 0; this.regt(kind, Q, S, st);
    if (Q.id !== undefined) { let q = this.lagen.get(Q.id); if (!q) this.lagen.set(Q.id, q = { B: new Float64Array(12), t: 0 }); q.B.set(B); q.t = this.now; } f(this, Q, S);
  }
  // Verlorene Haltbarkeit 0…1 aus der Welt. Ohne Welt oder Kennung heil
  schaden(id) { const u = id > 0 && this.welt ? this.welt.unit(id) : null; return u && u.mhp > 0 ? min(1, max(0, 1 - u.hp / u.mhp)) : 0; }
  // Rueckstoss beim Schuss, Schaukeln beim Rollen: verschiebt und neigt das ganze Geraet samt Raedern und Seilen. Der Widder rueckt gegen seinen Balken
  regt(kind, Q, S, st) {
    const K = Q.build === undefined || Q.build >= 1 ? RUECK[kind]?.(Q.phase) : null; let z = 0, n = 0, m = 0, l = 0; if (K) { z = K[0]; n = K[1]; m = K[2]; } if (kind === 'ram') z = -0.11 * (st?.s ?? balken(Q.phase));
    if (Q.id !== undefined && WANKT.has(kind)) { let r = this.regung.get(Q.id); if (!r) this.regung.set(Q.id, r = { roll: Q.roll, a: 0, z: 0, t: 0 }); r.t = this.now; r.a += ((abs(Q.roll - r.roll) > 2e-4 ? 1 : 0) - r.a) * min(1, this.dt * 4); r.roll = Q.roll; r.z = z; if (r.a > 0.01) { const h = kind === 'belfry' ? 0.6 : 1; n += r.a * h * 0.016 * sin(Q.roll * 4.1 + S.rnd * 6); l = r.a * h * 0.018 * sin(Q.roll * 2.7 + S.rnd * 11); } } // jeder Stein auf dem Weg geht durchs ganze Gestell
    Q.ruck = z; if (S.st > 1 && WANKT.has(kind) && kind !== 'belfry') { l -= 0.055; n -= 0.02; } /* ein Rad ist zerschossen: Das Gestell haengt auf dieser Seite */ if (z) { B[3] += B[2] * z; B[7] += B[6] * z; B[11] += B[10] * z; Q.roll += z; } if (!n && !l) return; const e = sin(n), k = cos(n), q = sin(l), c = cos(l);
    for (let i = 0; i < 12; i += 4) { const a = B[i], u = B[i + 1], v = B[i + 2]; B[i + 3] += m * (u * e + v * (1 - k)); const U = u * k + v * e; B[i + 2] = v * k - u * e; B[i] = a * c + U * q; B[i + 1] = U * c - a * q; }
  }
  // weiteres Teil aus einem anderen Baustein: make(mesher) baut es, stueck() setzt es mit einer fertigen Lage in der Welt (3x4, zeilenweise)
  neu(k, make, cap = 6) { TEILE[k] ||= make; if (!this.G.has(k)) this.G.set(k, new Gruppe(this.root, k, geo(k), this.mat, cap)); }
  stueck(k, M, team = NEUTRAL, rnd = 0.5) { const S = this.S; S.team = team; S.dmg = 0; S.st = 0; S.rnd = rnd; this.G.get(k).put(M, ID, S); }
  end() {
    let d = 0, t = 0; const keep = this.frames < 4; for (const g of this.G.values()) { g.flush(keep); if (g.n) { d++; t += g.n * g.src.userData.tris; } } for (let i = 0; i < this.sites.length; i++) { const q = this.sites[i]; q.g.n = i < this.ns ? 1 : 0; q.g.flush(); if (q.g.n) d++; } // in den ersten Bildern bleibt alles sichtbar, damit der Shader vorab uebersetzt wird
    this.stats.draws = d; this.stats.tris = t; for (const D of [this.docks, this.regung, this.lagen]) if (D.size > 24) for (const [id, q] of D) if (this.now - q.t > 5000) D.delete(id);
  }
  // Hoehenunterschied zum Geraetemittelpunkt an der Stelle (lx, lz) im Geraeterahmen
  dh(lx, lz) { return this.hoch(this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c) - this.y; }
  neigen(r, k) { let a = (this.dh(0, r) - this.dh(0, -r)) / (2 * r) * k, b = (this.dh(r * 0.7, 0) - this.dh(-r * 0.7, 0)) / (1.4 * r) * k; if (!(abs(a) + abs(b) > 0.004)) return; a = max(-0.6, min(0.6, a)); b = max(-0.6, min(0.6, b)); const { s, c } = this, lz = 1 / sqrt(1 + a * a), F = [s * lz, a * lz, c * lz]; let R = [c, b, -s]; const t = R[0] * F[0] + R[1] * F[1] + R[2] * F[2]; R = R.map((v, i) => v - t * F[i]); const lr = 1 / hypot(...R); R = R.map(v => v * lr); const Uy = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]]; for (let i = 0; i < 3; i++) { B[i * 4] = R[i]; B[i * 4 + 1] = Uy[i]; B[i * 4 + 2] = F[i]; } }
  teil(k, M, S) { this.G.get(k).put(B, M, S); }
  // Gestell: fertig als Instanz, im Bau Stueck fuer Stueck als eigener Zeichenaufruf mit begrenztem Umfang
  fest(k, S) {
    if (S.b >= 1) { if (S.st) k += ':' + S.st; return this.teil(k, ID, S); } if (S.b <= 0) return; let q = this.sites[this.ns]; if (!q || q.k !== k) { q?.g.mesh.removeFromParent(); q?.g.dispose(); q = this.sites[this.ns] = { k, g: new Gruppe(this.root, 'bau:' + k, geo(k), this.mat, 1) }; } this.ns++; q.g.n = 0; q.g.put(B, ID, S);
    const M = q.g.src.userData.marken, n = Math.round(M.length * min(1, S.b / 0.86)); q.g.geo.setDrawRange(0, n > 0 ? M[n - 1] : 0);
  }
  // Raeder: L = [[Abstand x, z], …] je Achse links und rechts
  raeder(k, S, o, L_, r) { let i = 0; const w = (o.roll || 0) / r; for (const [x, z] of L_) for (const s of [-1, 1]) if (S.b >= 1 || S.b > 0.05 + 0.03 * i++) this.teil(S.st > 1 && k === 'rad' && s > 0 && z === L_[L_.length - 1][1] ? 'radbruch' : k, um(s * x, r, z, w + i * 0.7, r), S); }
  // Das ausgeklinkte Zugseil peitscht vom Arm zurueck und liegt danach in Schlaufen hinter der Winde. los = Phase des Loslassens, (hy, hz) = wo es eben noch hing, z1 = wo es landet
  lose(S, x, y, z, p, los, hy, hz, z1) { const f = min(1, (p - los) / 0.03), u = f * f, r = S.rnd < 0.5 ? -1 : 1; let ax = x, ay = y, az = z; for (let i = 1; i < 6; i++) { const k = i / 5, bx = x + (k * 0.1 + SCHLINGE[i] * r) * f, by = max(0.035, y + (hy - y) * k + (0.035 - y - (hy - y) * k) * min(1, u * (0.7 + k))), bz = z + (hz - z) * k * (1 - f) + (z1 - z) * (0.25 + 0.75 * k) * f; this.teil('seilende', spann(ax, ay, az, bx, by, bz, 0.014), S); ax = bx; ay = by; az = bz; } }
  // Bogenarme, Sehne, Schlitten und Geschoss einer Riesenarmbrust. n = Neigung des Rohrs um den Drehpunkt (0, Y, 0)
  armbrust(S, p, ax, y, az, s0, s1, n, was, Y, art) {
    this.teil(art === 'ballista' ? 'turmspanner' : 'spanner', um(0, X_[art][0], X_[art][1], windung(art, p)), S);
    let k = 1, da = true; if (p > 0) { k = p < 0.012 ? 1 - p / 0.012 : p < 0.2 ? 0 : ss(0.2, 0.74, p); da = p > 0.86; } const zit = p > 0.012 && p < 0.12 ? sin(p * 700) * 0.05 * (1 - p / 0.12) : 0, zs = s0 + (s1 - s0) * k, Lb = 0.52, w = 0.3 - 0.62 * k + zit, c = cos(n), e = sin(n), P3 = (x, yy, z) => [x, Y + yy * c - z * e, yy * e + z * c], A = [];
    for (const s of [1, -1]) { const q = P3(s * ax, y, az), a = s > 0 ? -w : PI + w; this.teil('bogenarm', quer(q[0], q[1], q[2], a, n), S); A.push(P3(s * (ax + cos(w) * Lb), y, az + sin(w) * Lb)); }
    const N = P3(0, y + 0.01, zs); for (const q of A) this.teil('seil', spann(q[0], q[1], q[2], N[0], N[1], N[2], 0.011), S); const G = P3(0, y - 0.01, zs); this.teil('schlitten', um(G[0], G[1], G[2], n), S); if (da && S.b >= 1) { const g = was === 'brandspeer' ? 1.16 : 1, q = P3(0, y + 0.035, zs + 1.14 * g); this.teil(was, um(q[0], q[1], q[2], n, g), S); }
  }
  // Zugbruecke des Ebenhochs: mit id gleitend, sonst unmittelbar
  dock(o) { const z = max(0, min(1, +(o.dock ?? 0))); if (o.id === undefined) return z; let q = this.docks.get(o.id); if (!q) this.docks.set(o.id, q = { v: z, t: 0 }); q.t = this.now; const d = z - q.v; q.v += d > 0 ? min(d, this.dt * (0.35 + 1.5 * q.v)) : max(d, -this.dt * 0.6); return q.v; }
  dispose() { for (const g of this.G.values()) g.dispose(); for (const q of this.sites) q.g.dispose(); this.root.removeFromParent(); for (const m of this._mats) m.dispose(); }
}
