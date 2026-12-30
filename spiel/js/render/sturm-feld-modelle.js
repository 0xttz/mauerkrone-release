// Modelle und Stoffe des Schlachtfelds (Logik: js/render/sturm-feld.js): Fundstücke, Gerätewracks, Feldlager, Matsch und Banner.
// Viele verschiedene Dinge, aber kaum Zeichenaufrufe: Die Ecken aller Modelle eines Topfs liegen in einer Fließkomma-Textur. Gezeichnet wird ein einziges Netz ohne eigene Form, jede Instanz nennt nur die Stelle, an der ihr Modell beginnt.
// Aufbau: 1. Werkstoffe und Grundformen  2. Fundstücke  3. Wracks und Kleinkram  4. Zelte  5. Topf  6. Matsch  7. Tücher
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, attribute, varyingProperty, texture, textureLoad, positionGeometry, positionLocal, positionWorld, positionView, normalLocal, ivec2, vec2, vec3, vec4, float, mix, smoothstep, step, max, min, abs, dot, cross, normalize, length, sin, cos, exp, floor, fract, select, uv, dFdx, dFdy,
} from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from './kit.js';
import { LAY_SCALE } from './textures.js';
import { P } from './palette.js';
import { buildTex, bumpFrom, snowMask } from './material.js';
import { U, noiseTex, shadowWithClouds } from './atmos.js';
import { pull, SDF } from './fx.js';
import { fbm } from '../core/noise.js';
import { hash2 } from '../core/rng.js';
import { clamp as cl, smooth, TAU } from '../core/math.js';

// ---------- 1. Werkstoffe und Grundformen ----------
const { PI, hypot, floor: ab } = Math, S = Math.sin, K = Math.cos, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const C = { mud: lin('#4a3826'), leinen: lin('#d8ccb0'), leinenD: lin('#bfb08f'), creme: lin('#efe6cf'), stange: lin('#7d6345'), esche: lin('#9a8259'), logPale: lin('#cfb286'), seil: lin('#ab966b'), stahl: lin('#a9b1bd'), eisen: lin('#4c4e54'), leder: lin('#7a5232'), dunkel: lin('#2a2018'), innen: lin('#3b2c1e'), gold: P.gold };
const TUCH = { c: [0.96, 0.95, 0.92], lay: LAY.CLOTH, team: 1 }, CREME = { c: C.creme, lay: LAY.CLOTH }, LACK = { c: [0.95, 0.94, 0.91], lay: LAY.PLAIN, team: 1 }, KREIDE = { c: C.creme, lay: LAY.PLAIN }, STAHL = { c: C.stahl, lay: LAY.METAL }, EISEN = { c: C.eisen, lay: LAY.METAL }, ESCHE = { c: C.esche, lay: LAY.TIMBER }, BRETT = { c: P.wood, lay: LAY.PLANKS }, FRISCH = { c: C.logPale, lay: LAY.TIMBER }, LEDER = { c: C.leder, lay: LAY.CLOTH }, SEIL = { c: C.seil, lay: LAY.CLOTH };
const mal = (o, k) => ({ ...o, c: o.c.map(v => v * k) });
// Drehkörper um y. Profil [[Halbmesser, Höhe], …] aufwärts = Außenhaut, einwärts = Oberseite; col(Feld, Zeile) färbt einzelne Felder
function dreh(m, prof, seg, o = {}) {
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], l = hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l, s = 1 / LAY_SCALE[o.lay || 0], Q = (t, r, y) => V(K(t) * r, y, S(t) * r), N = t => V(K(t) * nr, ny, S(t) * nr);
    for (let i = 0; i < seg; i++) { const a = TAU * i / seg + (o.a0 || 0), b = TAU * (i + 1) / seg + (o.a0 || 0), q = o.col ? { ...o, ...o.col(i, k) } : o, u = t => t * max0(r0, r1) * s, h = l * s, na = o.kant ? N((a + b) / 2) : N(a), nb = o.kant ? na : N(b); if (r0 > 1e-4) m.tri(Q(b, r0, y0), Q(a, r0, y0), Q(a, r1, y1), [u(b), 0], [u(a), 0], [u(a), h], q, nb, na, na); if (r1 > 1e-4) m.tri(Q(b, r0, y0), Q(a, r1, y1), Q(b, r1, y1), [u(b), 0], [u(a), h], [u(b), h], q, nb, na, nb); }
  } return m;
}
const max0 = Math.max;
// Stange entlang x, Mitte auf Höhe y
function stange(m, x0, x1, y, z, r0, r1, o, seg = 5) { m.push(); m.move(x0, y, z); m.rotZ(-PI / 2); m.cyl(0, 0, 0, r0, r1, x1 - x0, seg, { bottom: true, ...o }); return m.pop(); }
// Splitter am Bruch: helle Spieße, wo das Holz gerissen ist
function bruch(m, x, y, z, r, dir = 1, n = 3) { for (let i = 0; i < n; i++) { const a = i * 2.3 + 0.4, q = r * 0.5; m.beam(x - dir * r, y + S(a) * q, z + K(a) * q, x + dir * r * (1.6 + 1.7 * hash2(i, n, 7)), y + S(a) * q * 1.5, z + K(a) * q * 1.7, r * 0.62, { ...FRISCH, open: true }); } }
// Schildtafel in der xz-Ebene, Vorderseite +y, leicht gewölbt. Q = [[z, halbe Breite], …] von der Spitze zum oberen Rand
function tafel(m, Q, feld, o = {}) {
  const X = [-1, -0.36, 0.36, 1], b = o.bogen ?? 1.1, at = (x, z, d = 0) => V(x, 0.052 - x * x * b - z * z * 0.16 + d, z);
  for (let i = 0; i + 1 < Q.length; i++) {
    const [z0, a] = Q[i], [z1, e] = Q[i + 1]; for (let j = 0; j < 3; j++) m.quad(at(X[j] * e, z1), at(X[j + 1] * e, z1), at(X[j + 1] * a, z0), at(X[j] * a, z0), feld(i, j)); m.quad(at(-a, z0, -0.022), at(a, z0, -0.022), at(e, z1, -0.022), at(-e, z1, -0.022), BRETT);
    for (const s of [1, -1]) { const p = at(s * a, z0, 0.004), q = at(s * e, z1, 0.004), p2 = at(s * max0(0, a - 0.026), z0, 0.009), q2 = at(s * max0(0, e - 0.026), z1, 0.009), p3 = at(s * a, z0, -0.022), q3 = at(s * e, z1, -0.022); if (s > 0) { m.quad(q2, q, p, p2, EISEN); m.quad(q, q3, p3, p, EISEN); } else { m.quad(q, q2, p2, p, EISEN); m.quad(p, p3, q3, q, EISEN); } }
  } const [z, e] = Q[Q.length - 1]; m.quad(at(-e, z, -0.022), at(e, z, -0.022), at(e, z, 0.006), at(-e, z, 0.006), EISEN);
}
const buckel = (m, y, r) => dreh(m, [[r, y], [r * 0.8, y + r * 0.42], [0, y + r * 0.62]], 6, STAHL);
// zweiseitiges Dreieck (Wimpel): dieser Topf zeichnet nur Vorderseiten
const zipfel = (m, a, b, c, o) => { m.tri3(a, b, c, o); m.tri3(b, a, c, o); };

// ---------- 2. Fundstücke: alles liegt um den Ursprung, längs x, Unterseite bei y = 0 ----------
const ROH = {
  // Rundschild mit acht Feldern, Durchmesser 0,5
  rund(m) { dreh(m, [[0.246, 0.0], [0.25, 0.026], [0.222, 0.036]], 12, EISEN); dreh(m, [[0.224, 0.033], [0.075, 0.066]], 16, { col: i => ((i >> 1) % 2 ? KREIDE : LACK) }); buckel(m, 0.062, 0.078); dreh(m, [[0, 0.004], [0.238, 0.002]], 10, BRETT); m.beam(-0.17, -0.004, 0, 0.17, -0.004, 0, 0.03, { ...LEDER, open: true }); },
  // Rundschild, geviert
  viertel(m) { dreh(m, [[0.246, 0.0], [0.25, 0.026], [0.222, 0.036]], 12, EISEN); dreh(m, [[0.224, 0.033], [0.075, 0.066]], 16, { col: i => ((i >> 2) % 2 ? KREIDE : LACK) }); buckel(m, 0.062, 0.078); dreh(m, [[0, 0.004], [0.238, 0.002]], 10, BRETT); m.beam(0, -0.004, -0.17, 0, -0.004, 0.17, 0.03, { ...LEDER, open: true }); },
  // Tropfenschild der Spießknechte
  tropfen(m) { tafel(m, [[-0.36, 0.004], [-0.18, 0.098], [0.02, 0.158], [0.15, 0.152], [0.215, 0.092]], (i, j) => (j === 1 ? KREIDE : LACK)); buckel(m, 0.05, 0.05); },
  // Dreieckschild der Schwertknechte, geschacht
  dreieck(m) { tafel(m, [[-0.27, 0.004], [-0.15, 0.104], [0.0, 0.168], [0.155, 0.176]], (i, j) => ((i + j) % 2 ? KREIDE : LACK), { bogen: 1.5 }); },
  // Setztartsche der Armbruster
  tartsche(m) { tafel(m, [[-0.4, 0.17], [-0.12, 0.185], [0.2, 0.185], [0.38, 0.15]], (i, j) => (j === 1 ? (i === 1 ? KREIDE : LACK) : LACK), { bogen: 0.7 }); m.beam(0, 0.056, -0.36, 0, 0.056, 0.34, 0.045, { ...KREIDE, open: true }); },
  // Speer 1,8 lang, Bändchen in Herrschaftsfarbe unter der Spitze
  speer(m) { stange(m, -0.9, 0.68, 0.026, 0, 0.024, 0.022, ESCHE); stange(m, 0.6, 0.7, 0.026, 0, 0.034, 0.034, LACK, 6); m.push(); m.move(0.68, 0.028, 0); m.rotZ(-PI / 2); m.scale(0.42, 1, 1); dreh(m, [[0.03, 0], [0.066, 0.06], [0, 0.24]], 4, { ...STAHL, kant: true }); m.pop(); zipfel(m, V(0.58, 0.02, 0.02), V(0.36, 0.012, 0.17), V(0.5, 0.05, 0.02), TUCH); },
  // langer Spieß der Pikeniere, gebrochen: Zwei Stücke, helle Bruchstellen
  schaft(m) { stange(m, -0.86, 0.0, 0.026, 0, 0.025, 0.024, ESCHE); bruch(m, 0.02, 0.03, 0, 0.03); m.at(0.24, 0, 0.1, -0.55, m => { bruch(m, -0.02, 0.03, 0, 0.03, -1); stange(m, 0, 0.42, 0.026, 0, 0.024, 0.022, ESCHE); m.push(); m.move(0.42, 0.028, 0); m.rotZ(-PI / 2); m.scale(0.42, 1, 1); dreh(m, [[0.03, 0], [0.062, 0.05], [0, 0.22]], 4, { ...STAHL, kant: true }); m.pop(); }); },
  // Bogen mit Sehne, 1,1 lang
  bogen(m) { const q = i => { const t = i / 4 - 1, e = Math.abs(t); return [t * 0.56, 0.026, 0.17 * (1 - t * t) - (e > 0.8 ? (e - 0.8) * 0.28 : 0)]; }; for (let i = 0; i < 8; i++) { const a = q(i), b = q(i + 1), t = 0.044 - 0.018 * Math.abs(i + 0.5 - 4) / 4; m.beam(...a, ...b, t, { c: C.stange, lay: LAY.TIMBER, open: i > 0 && i < 7, tw: t * 1.15 }); } m.beam(-0.55, 0.026, -0.055, 0.55, 0.026, -0.055, 0.013, { ...KREIDE, open: true }); m.beam(-0.06, 0.028, 0.168, 0.06, 0.028, 0.168, 0.056, { ...LEDER, open: true }); },
  armbrust(m) { m.beam(-0.36, 0.04, 0, 0.32, 0.04, 0, 0.07, { c: P.oakLight, tw: 0.058 }); const q = i => { const t = i / 3 - 1; return [0.27 - t * t * 0.13, 0.066, t * 0.36]; }; for (let i = 0; i < 6; i++) m.beam(...q(i), ...q(i + 1), 0.034, { ...EISEN, open: i > 0 && i < 5 }); m.beam(0.14, 0.07, -0.35, 0.14, 0.07, 0.35, 0.012, { ...KREIDE, open: true }); m.beam(0.3, 0.035, -0.07, 0.42, 0.035, 0, 0.02, { ...EISEN, open: true }); m.beam(0.42, 0.035, 0, 0.3, 0.035, 0.07, 0.02, { ...EISEN, open: true }); },
  schwert(m) { m.beam(-0.2, 0.02, 0, 0.4, 0.02, 0, 0.016, { ...STAHL, tw: 0.066 }); m.tri3(V(0.4, 0.028, 0.033), V(0.54, 0.02, 0), V(0.4, 0.028, -0.033), STAHL); m.beam(-0.21, 0.024, -0.12, -0.21, 0.024, 0.12, 0.032, { c: C.gold, lay: LAY.METAL }); m.beam(-0.36, 0.024, 0, -0.21, 0.024, 0, 0.034, { ...LEDER, open: true }); m.blob(-0.385, 0.03, 0, 0.032, { c: C.gold, lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); },
  kolben(m) { stange(m, -0.38, 0.2, 0.028, 0, 0.023, 0.022, { c: P.oakLight, lay: LAY.TIMBER }); m.push(); m.move(0.18, 0.055, 0); m.rotZ(-PI / 2); dreh(m, [[0.03, 0], [0.05, 0.05], [0.045, 0.13], [0, 0.19]], 6, { ...EISEN, kant: true }); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; m.beam(K(a) * 0.05, 0.09, S(a) * 0.05, K(a) * 0.088, 0.09, S(a) * 0.088, 0.05, { ...STAHL, tw: 0.014, open: true }); } m.pop(); },
  axt(m) { stange(m, -0.42, 0.34, 0.026, 0, 0.023, 0.022, ESCHE); const A = V(0.2, 0.04, 0.02), B = V(0.3, 0.04, 0.02), D = V(0.36, 0.03, 0.2), E = V(0.12, 0.03, 0.2); m.quad(E, D, B, A, STAHL); m.quad(A, B, D, E, STAHL); m.beam(0.25, 0.03, -0.045, 0.25, 0.03, 0.03, 0.05, EISEN); },
  gabel(m) { stange(m, -0.8, 0.5, 0.026, 0, 0.022, 0.021, ESCHE); m.beam(0.5, 0.03, -0.09, 0.5, 0.03, 0.09, 0.026, EISEN); for (const z of [-0.085, 0, 0.085]) m.beam(0.5, 0.03, z, 0.78, 0.022, z * 1.15, 0.018, { ...EISEN, open: true }); },
  // Helme: Eisenhut, Spitzhelm mit Nasensteg, Topfhelm
  eisenhut(m) { dreh(m, [[0.17, 0.014], [0.113, 0.05], [0.104, 0.1], [0.066, 0.15], [0, 0.168]], 9, STAHL); dreh(m, [[0, 0.03], [0.17, 0.01]], 9, { c: C.dunkel, noAO: true }); dreh(m, [[0.117, 0.05], [0.112, 0.07]], 9, LEDER); },
  spitzhelm(m) { dreh(m, [[0.118, 0.0], [0.122, 0.03], [0.108, 0.09], [0.06, 0.165], [0, 0.205]], 9, STAHL); dreh(m, [[0.127, 0.004], [0.126, 0.034]], 9, EISEN); dreh(m, [[0, 0.02], [0.112, 0.004]], 9, { c: C.dunkel, noAO: true }); m.beam(0.124, 0.03, 0, 0.142, -0.06, 0, 0.03, { ...EISEN, tw: 0.034 }); },
  topfhelm(m) { dreh(m, [[0.112, 0.0], [0.12, 0.09], [0.112, 0.17], [0.092, 0.2], [0, 0.208]], 10, STAHL); dreh(m, [[0, 0.03], [0.108, 0.002]], 10, { c: C.dunkel, noAO: true }); m.beam(0.1, 0.125, -0.07, 0.1, 0.125, 0.07, 0.022, { c: C.dunkel, noAO: true, tw: 0.05 }); m.beam(0.122, 0.02, 0, 0.12, 0.19, 0, 0.024, { c: C.gold, lay: LAY.METAL, tw: 0.012, open: true }); },
  // Köcher, aus dem die Pfeile gerutscht sind
  koecher(m) { stange(m, -0.2, 0.18, 0.055, 0, 0.045, 0.056, LEDER, 7); stange(m, 0.1, 0.13, 0.055, 0, 0.06, 0.06, LACK, 7); for (const [z, a, l] of [[-0.02, 0.05, 0.5], [0.03, -0.12, 0.56], [0.0, 0.3, 0.6]]) m.at(0.12, 0.05, z, a, m => { m.beam(0, 0, 0, l, -0.035, 0, 0.014, { ...ESCHE, open: true }); const q = V(l, -0.03, 0), p = V(l - 0.12, -0.02, 0.035), r = V(l - 0.1, -0.025, 0); zipfel(m, r, p, q, KREIDE); }); },
};

// Die Formen oben haben runde Maße. Hier kommen sie auf das Maß der Figuren: [längs, hoch, quer], gemessen an den Waffen, Helmen und Schilden aus tools/figurbau/tracht
const MASS = {
  rund: [0.51, 0.55, 0.51], viertel: [0.51, 0.55, 0.51], tropfen: [0.8, 0.65, 0.75], dreieck: [0.68, 0.65, 0.94], tartsche: [0.69, 0.65, 0.72],
  speer: [0.83, 0.46, 0.5], schaft: [0.92, 0.44, 0.46], gabel: [0.73, 0.48, 0.52], bogen: [0.77, 0.48, 0.5], armbrust: [0.58, 0.52, 0.5],
  schwert: [0.56, 0.5, 0.5], kolben: [0.54, 0.48, 0.48], axt: [0.87, 0.5, 0.58], koecher: [0.64, 0.58, 0.58],
  eisenhut: [0.58, 0.6, 0.51], spitzhelm: [0.55, 0.55, 0.49], topfhelm: [0.63, 0.86, 0.54],
};
export const FUND = Object.fromEntries(Object.entries(ROH).map(([k, f]) => [k, m => { m.push(); m.scale(...MASS[k]); f(m); m.pop(); return m; }]));

// ---------- 3. Wracks, Lagergerät, Banner im Dreck ----------
const rad = (m, r = 0.42) => { dreh(m, [[r - 0.075, 0.0], [r, 0.0], [r, 0.09], [r - 0.075, 0.09], [r - 0.075, 0.0]], 12, { c: P.oakLight, lay: LAY.TIMBER }); dreh(m, [[r + 0.006, 0.012], [r + 0.006, 0.078]], 12, EISEN); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.2; if (i === 2) { m.beam(K(a) * 0.05, 0.045, S(a) * 0.05, K(a) * r * 0.5, 0.045, S(a) * r * 0.5, 0.05, { c: P.wood }); continue; } m.beam(K(a) * 0.05, 0.045, S(a) * 0.05, K(a) * (r - 0.07), 0.045, S(a) * (r - 0.07), 0.05, { c: P.wood, open: true }); } dreh(m, [[0.085, -0.02], [0.095, 0.045], [0.08, 0.12], [0, 0.125]], 7, { c: P.oak, lay: LAY.TIMBER }); }; // eine Speiche ist gebrochen
const fass = (m, r = 0.2, h = 0.48) => { dreh(m, [[r * 0.84, 0], [r, h * 0.36], [r, h * 0.64], [r * 0.84, h], [r * 0.78, h - 0.03], [0, h - 0.03]], 10, { ...BRETT, col: (i, k) => ({ c: P.wood.map(v => v * (0.9 + 0.2 * hash2(i, 3, 5))), ...(k > 3 ? { c: P.woodPale } : {}) }) }); for (const k of [0.16, 0.8]) dreh(m, [[r * (0.9 + 0.02), h * k - 0.02], [r * 0.935, h * k + 0.025]], 10, EISEN); };
const sack = (m, x, z, s) => { m.blob(x, s * 0.78, z, s, { c: P.linen, lay: LAY.CLOTH, sq: 0.95, nu: 7, nv: 4, noise: 0.1 }); m.cyl(x, s * 1.55, z, s * 0.22, s * 0.4, s * 0.34, 5, { c: P.linen, lay: LAY.CLOTH }); };
const RAUM = {
  balkenA(m) { const o = { c: lin('#a98256'), lay: LAY.TIMBER, team: 1, endLay: LAY.PLAIN }; m.beam(-0.8, 0.075, 0, 0.62, 0.075, 0, 0.15, { ...o, tw: 0.16 }); bruch(m, 0.64, 0.08, 0, 0.085, 1, 4); m.beam(-0.42, 0.075, 0, -0.34, 0.075, 0, 0.17, { ...EISEN, tw: 0.18 }); },
  balkenB(m) { const o = { c: lin('#b48f60'), lay: LAY.TIMBER, team: 1 }; m.beam(-0.42, 0.06, 0, 0.4, 0.06, 0, 0.12, { ...o, tw: 0.13 }); bruch(m, 0.42, 0.065, 0, 0.07, 1, 3); bruch(m, -0.42, 0.065, 0, 0.06, -1, 2); },
  // Zapfenbalken: Querholz steckt noch dran
  balkenC(m) { const o = { c: lin('#93714a'), lay: LAY.TIMBER, team: 1 }; m.beam(-0.62, 0.07, 0, 0.62, 0.07, 0, 0.13, o); m.beam(0.3, 0.08, -0.34, 0.3, 0.08, 0.2, 0.11, { ...o, c: lin('#b08a5c') }); m.beam(0.2, 0.15, 0, 0.42, 0.15, 0, 0.03, SEIL); for (const x of [0.22, 0.38]) m.beam(x, 0.16, -0.09, x, 0.0, 0.1, 0.03, { ...SEIL, open: true }); bruch(m, -0.64, 0.075, 0, 0.075, -1, 3); },
  // Wurfarm mit Löffel und abgerissenem Seil
  arm(m) { stange(m, -1.05, 0.62, 0.1, 0, 0.1, 0.06, { c: lin('#a07a4e'), lay: LAY.TIMBER, team: 1 }, 6); for (const x of [-0.7, -0.1]) stange(m, x, x + 0.08, 0.1, 0, 0.115, 0.108, EISEN, 6); m.push(); m.move(0.8, 0.02, 0); dreh(m, [[0.1, 0], [0.2, 0.09], [0.21, 0.13], [0.17, 0.125], [0, 0.06]], 9, { c: P.oakLight, lay: LAY.TIMBER }); m.pop(); m.beam(-1.0, 0.06, 0.02, -1.34, 0.02, 0.26, 0.035, { ...SEIL, open: true }); m.beam(-1.34, 0.02, 0.26, -1.2, 0.02, 0.52, 0.035, { ...SEIL, open: true }); bruch(m, -1.05, 0.1, 0, 0.09, -1, 3); },
  rad: m => rad(m),
  // Bohlentafel vom Schutzdach, bemalt
  tafel(m) { for (let i = 0; i < 4; i++) { const z = -0.33 + i * 0.22, a = -0.6 + 0.1 * hash2(i, 1, 9), b = 0.6 - 0.22 * hash2(i, 2, 9); m.box((a + b) / 2, 0.03, z, b - a, 0.05, 0.2, { ...(i % 2 ? LACK : KREIDE), lay: LAY.PLANKS, rotUV: true, skip: '-' }); } for (const x of [-0.34, 0.3]) m.beam(x, 0.02, -0.42, x, 0.02, 0.42, 0.06, { c: P.oakLight }); },
  fass(m) { fass(m); },
  fassliegt(m) { m.push(); m.move(-0.24, 0.2, 0); m.rotZ(-PI / 2); fass(m); m.pop(); for (const x of [-0.12, 0.14]) m.box(x, 0, 0.17, 0.07, 0.07, 0.09, { c: P.oakLight }); },
  kiste(m) { m.box(-0.12, 0, 0, 0.44, 0.34, 0.36, BRETT); for (const [x, z] of [[-0.34, -0.18], [0.1, -0.18], [-0.34, 0.18], [0.1, 0.18]]) m.beam(x, 0, z, x, 0.35, z, 0.05, { c: P.oakLight }); m.at(0.02, 0, 0, 0, m => { sack(m, 0.36, 0.06, 0.17); sack(m, 0.26, -0.24, 0.14); }); },
  holz(m) { for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) { const z = (i - (3 - r) / 2) * 0.17; stange(m, -0.36 - 0.03 * hash2(i, r, 3), 0.36, 0.085 + r * 0.145, z, 0.083, 0.08, { c: r % 2 ? P.oakLight : P.wood, lay: LAY.BARK, topO: { c: P.woodPale, lay: LAY.TIMBER } }, 6); } },
  // Schanzpfahl: 1,2 lang, steckt schräg im Boden, Spitze frisch geschnitzt. Zeigt nach +z
  pfahl(m) { m.push(); m.move(0, -0.08, -0.08); m.rotX(PI / 4); dreh(m, [[0.076, 0], [0.07, 0.94]], 6, { c: lin('#a88458'), lay: LAY.BARK, noAO: true }); dreh(m, [[0.07, 0.94], [0, 1.3]], 6, { ...FRISCH, kant: true, noAO: true }); m.pop(); m.beam(-0.2, 0.0, 0.32, 0.05, 0.34, 0.3, 0.06, { c: C.stange, open: true }); m.blob(0, -0.02, -0.02, 0.15, { c: P.dirt, lay: LAY.SOIL, sq: 0.4, nu: 7, nv: 3, half: true, noise: 0.25, noAO: true }); }, // eine kurze Strebe hält ihn
  // Banner im Dreck: Mast 2,2, das Tuch halb darüber, halb im Matsch
  banner(m) {
    stange(m, -1.1, 0.96, 0.034, 0, 0.034, 0.03, { c: P.oakLight, lay: LAY.TIMBER }, 6); m.push(); m.move(0.95, 0.036, 0); m.rotZ(-PI / 2); dreh(m, [[0.045, 0], [0.056, 0.05], [0, 0.17]], 5, { c: C.gold, lay: LAY.METAL, kant: true }); m.pop();
    const nx = 7, nz = 5, h = (i, j) => { const a = i / nx, b = j / nz; return max0(0.012, 0.07 * Math.exp(-(((b - 0.14) / 0.16) ** 2)) + 0.05 * (0.5 + 0.5 * S(a * 9 + b * 5)) * (0.35 + b) + 0.028 * S(b * 11 - a * 4)); }, q = (i, j) => { const a = i / nx, b = j / nz; return V(0.88 - a * 0.94 + 0.05 * S(b * 7), h(i, j), -0.12 + b * 1.0 + 0.06 * S(a * 6) - (i === nx ? 0 : 0)); };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const o = j === 2 ? CREME : TUCH; if (j === nz - 1 && (i === 2 || i === 3)) continue; m.quad(q(i + 1, j + 1), q(i, j + 1), q(i, j), q(i + 1, j), o); }
  },
  // zusammengefallene Zeltbahn: Falten, in der Mitte die farbige Bahn, eine Stange ragt noch heraus
  plane(m) {
    const n = 8, h = (x, z) => { const r = Math.min(1, hypot(x * 0.92, z)); return max0(0.014, (1 - r ** 2.4) * (0.12 + 0.22 * Math.abs(S(x * 4.1 + z * 1.7)) * (0.6 + 0.4 * K(z * 3.3)) + 0.08 * S(x * 9 - z * 6)) + 0.42 * Math.exp(-((x - 0.3) ** 2 + (z - 0.3) ** 2) / 0.075)); }, q = (i, j) => { const x = i / n * 2 - 1, z = j / n * 2 - 1, k = 1 + 0.10 * S(Math.atan2(z, x) * 5) - 0.12 * max0(0, hypot(x, z) - 1); return V(x * 1.02 * k, h(x, z), z * 1.18 * k); };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1) > 1.18) continue; m.quad(q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j), i > 2 && i < 5 ? TUCH : { c: i % 2 ? C.leinen : C.leinenD, lay: LAY.CLOTH }); } m.beam(-0.24, 0.04, -1.05, 0.37, 0.74, 0.44, 0.055, { c: C.stange }); m.beam(0.55, 0.03, 1.05, -0.62, 0.3, 0.34, 0.05, { c: C.stange });
  },
};

// ---------- 4. Zelte, Feuerstelle, Waffenständer. T(Teil, Licht, fn): 1 Tuch, 2 Stangen, 3 Seile, 0 starr; Licht = Laternenschein bei Nacht ----------
const heringe = (m, L) => { for (const [ax, ay, az, bx, bz] of L) { m.beam(ax, ay, az, bx, 0.03, bz, 0.02, { ...SEIL, open: true }); m.beam(bx, -0.02, bz, bx + (bx - ax) * 0.06, 0.12, bz + (bz - az) * 0.06, 0.035, { c: P.oakLight, open: true }); } };
// Firstzelt 1,6 breit, 2,2 lang, 1,5 hoch, Eingang nach +z. v: 0 offen, 1 zugeschnürt, 2 offen mit geflickter Bahn
function zelt(m, T, v) {
  const L = 1.1, W = 0.8, H = 1.5, R = [0, 0.345, 0.68, 1], Z = [-L, -0.36, 0.4, L], first = z => H - 0.03 * (1 - (z / L) ** 2), q = (s, t, z, d = 0) => { const f = first(z), inn = S(t * PI) * (0.075 + 0.05 * (1 - (z / L) ** 2)); return V(s * (W * (t - inn) + (t === 1 ? 0.05 : 0) + d), f * (1 - t) + (t === 1 ? 0.015 : 0) + d * 0.5, z); };
  const LN = k => ({ c: C.leinen.map(c => c * k), lay: LAY.CLOTH });
  T(1, 0.55, () => {
    for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) { const o = r === 0 ? TUCH : LN(r === 2 ? 0.86 + 0.06 * (i % 2) : 0.98 + 0.05 * (i % 2)), a = q(s, R[r + 1], Z[i]), b = q(s, R[r + 1], Z[i + 1]), c = q(s, R[r], Z[i + 1]), d = q(s, R[r], Z[i]); if (s > 0) m.quad(b, a, d, c, o); else m.quad(a, b, c, d, o); }
    for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const a = -L + 2 * L * i / 7, b = -L + 2 * L * (i + 1) / 7, A = q(s, 0.34, a, 0.012), B = q(s, 0.34, b, 0.012), D = q(s, 0.45, (a + b) / 2, 0.014); if (s > 0) m.tri3(D, B, A, TUCH); else m.tri3(D, A, B, TUCH); } // gezaddelter Saum
    const F = V(0, first(L), L), G = V(0, first(-L), -L); m.tri3(V(W, 0.01, -L), V(-W, 0.01, -L), G, LN(0.9)); if (v === 2) { const p = (t, z) => q(1, t, z, 0.014); m.quad(p(0.88, 0.62), p(0.9, 0.18), p(0.6, 0.22), p(0.62, 0.58), { c: C.leder, lay: LAY.CLOTH }); }
    if (v === 1) { m.tri3(V(-W, 0.01, L), V(0.03, 0.01, L + 0.05), F, LN(0.98)); m.tri3(V(-0.05, 0.01, L + 0.03), V(W, 0.01, L), F, LN(1.03)); for (let i = 0; i < 4; i++) m.beam(-0.07, 0.24 + i * 0.26, L + 0.035, 0.07, 0.3 + i * 0.26, L + 0.035, 0.022, { ...LEDER, open: true }); }
    else for (const s of [1, -1]) { const A = V(s * W, 0.01, L), B = V(s * 0.5, 0.02, L + 0.42); s > 0 ? m.tri3(B, A, F, LN(1.04)) : m.tri3(A, B, F, LN(1.0)); }
  });
  if (v !== 1) T(1, 1, () => m.tri3(V(-0.62, 0.02, L - 0.2), V(0.62, 0.02, L - 0.2), V(0, first(L) - 0.16, L - 0.2), { c: C.innen, lay: LAY.CLOTH, noAO: true })); // Blick ins Dunkel, nachts brennt drinnen Licht
  T(2, 0, () => { const o = { c: C.stange, lay: LAY.TIMBER }; for (const z of [L - 0.02, -L + 0.02]) for (const s of [1, -1]) m.beam(s * W * 0.99, 0, z, -s * 0.15, H + 0.29, z + s * 0.02, 0.055, o); m.beam(0, H - 0.035, -L - 0.14, 0, H - 0.035, L + 0.16, 0.05, o); });
  T(3, 0, () => heringe(m, [[0, H, L, 0.62, L + 0.86], [0, H, L, -0.62, L + 0.86], [0, H, -L, 0.5, -L - 0.8], [0, H, -L, -0.5, -L - 0.8]]));
}
// Rundzelt des Feldherrn, 3 im Durchmesser, Dach in Bahnen
function pavillon(m, T) {
  const n = 12, R = 1.5, h = 1.18, A = i => (i + 0.5) / n * TAU + PI / 2, D = [[1.07, h - 0.03], [0.66, 1.56], [0.31, 2.02], [0.0, 2.72]], q = (i, r, y) => V(K(A(i)) * r * R, y, S(A(i)) * r * R), LN = k => ({ c: C.leinen.map(c => c * k), lay: LAY.CLOTH });
  T(1, 0.6, () => {
    for (let i = 0; i < n; i++) {
      const o = i % 2 ? TUCH : CREME, u = i % 2 ? CREME : TUCH; for (let k = 0; k < 3; k++) { const [r0, y0] = D[k], [r1, y1] = D[k + 1]; if (k < 2) m.quad(q(i + 1, r0, y0), q(i, r0, y0), q(i, r1, y1), q(i + 1, r1, y1), o); else m.tri3(q(i + 1, r0, y0), q(i, r0, y0), q(i, 0, y1), o); }
      const a = q(i, 1.075, h - 0.03), b = q(i + 1, 1.075, h - 0.03); m.quad(b.clone().setY(h - 0.15), a.clone().setY(h - 0.15), a, b, u); for (const f of [0.25, 0.75]) { const p = a.clone().lerp(b, f), g = 0.25; m.tri3(a.clone().lerp(b, f + g).setY(h - 0.15), a.clone().lerp(b, f - g).setY(h - 0.15), p.setY(h - 0.29), u); } // Borte
      if (i === n - 1) continue; m.quad(q(i + 1, 1.0, 0.01), q(i, 1.0, 0.01), q(i, 0.97, 0.34), q(i + 1, 0.97, 0.34), LN(0.84)); m.quad(q(i + 1, 0.97, 0.34), q(i, 0.97, 0.34), q(i, 0.985, h), q(i + 1, 0.985, h), LN(i % 2 ? 1.03 : 0.95));
    }
    for (const [i, s] of [[n - 1, 1], [n, -1]]) { const p = q(i, 0.985, h), g = q(i, 1.0, 0.01), f = g.clone().add(V(0, 0, 0.32)); s > 0 ? m.tri3(g, f, p, CREME) : m.tri3(f, g, p, CREME); } // zurückgeschlagener Eingang
  });
  T(1, 1, () => m.quad(V(-0.42, 0.02, R * 0.86), V(0.42, 0.02, R * 0.86), V(0.4, h - 0.04, R * 0.84), V(-0.4, h - 0.04, R * 0.84), { c: C.innen, lay: LAY.CLOTH, noAO: true }));
  T(2, 0, () => { m.cyl(0, 2.6, 0, 0.035, 0.028, 0.62, 6, { c: P.oakLight, lay: LAY.TIMBER }); m.blob(0, 3.26, 0, 0.075, { c: C.gold, lay: LAY.METAL, nu: 7, nv: 5, noise: 0 }); m.blob(0, 2.7, 0, 0.09, { c: C.gold, lay: LAY.METAL, nu: 7, nv: 4, noise: 0, sq: 0.7 }); });
  T(1, 0, () => { const w = p => cl(p.x / 0.6, 0, 1) * 0.7; for (let i = 0; i < 3; i++) { const a = i * 0.2, b = a + 0.2, y = x => 0.15 * (1 - x / 0.62); m.quad(V(a, 3.0 - y(a), 0), V(b, 3.0 - y(b), 0), V(b, 3.0 + y(b), 0), V(a, 3.0 + y(a), 0), { ...TUCH, noAO: true, sway: w }); } });
  T(3, 0, () => heringe(m, Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) / 8 * TAU; return [K(a) * R * 1.05, h - 0.03, S(a) * R * 1.05, K(a) * R * 1.52, S(a) * R * 1.52]; })));
}
// Kochfeuer: Steinring, Glut, Dreibein mit Kessel, zwei Sitzstämme. Die Flamme kommt aus fx.js
function feuerstelle(m) {
  dreh(m, [[0.46, 0.008], [0, 0.03]], 10, { c: P.soot, noAO: true }); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + 0.2; m.blob(K(a) * 0.4, 0.05, S(a) * 0.4, 0.1 + 0.03 * hash2(i, 1, 4), { c: [P.rock, P.stoneDark, P.rubble][i % 3], lay: LAY.ROCK, nu: 6, nv: 3, sq: 0.82, noise: 0.2 }); }
  for (let i = 0; i < 5; i++) { const a = i * TAU / 5 + 0.5; m.beam(K(a) * 0.3, 0.05, S(a) * 0.3, -K(a) * 0.04, 0.24, -S(a) * 0.04, 0.075, { c: i % 2 ? P.oak : P.soot, lay: LAY.BARK }); } for (let i = 0; i < 4; i++) { const a = i * 1.7; m.blob(K(a) * 0.13, 0.05, S(a) * 0.13, 0.06, { c: lin('#8c3204'), lay: LAY.EMBER, nu: 5, nv: 3 }); }
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.9; m.beam(K(a) * 0.56, 0, S(a) * 0.56, -K(a) * 0.06, 1.18, -S(a) * 0.06, 0.05, { c: C.stange }); } m.beam(0, 0.72, 0, 0, 1.08, 0, 0.02, { ...EISEN, open: true });
  m.push(); m.move(0, 0.44, 0); dreh(m, [[0, 0], [0.13, 0.02], [0.2, 0.13], [0.185, 0.23], [0.21, 0.26]], 10, { ...EISEN, noAO: true }); dreh(m, [[0.19, 0.225], [0, 0.23]], 10, { c: lin('#96642f'), noAO: true }); m.pop();
  for (const [a, l] of [[2.7, 0.9], [4.5, 0.74]]) m.at(K(a) * 1.02, 0, S(a) * 1.02, -a + PI / 2, m => stange(m, -l / 2, l / 2, 0.12, 0, 0.125, 0.12, { c: P.oakLight, lay: LAY.BARK, topO: { c: P.woodPale, lay: LAY.TIMBER } }, 7));
}
// Waffenständer: zwei Böcke, Spieße im Rechen, Schilde davor
function staender(m) {
  const o = { c: C.stange, lay: LAY.TIMBER }; for (const x of [-0.7, 0.7]) { m.beam(x, 0, -0.32, x, 0.98, 0.04, 0.065, o); m.beam(x, 0, 0.32, x, 0.98, -0.04, 0.065, o); } m.beam(-0.84, 0.92, 0, 0.84, 0.92, 0, 0.07, o); m.beam(-0.76, 0.3, 0.2, 0.76, 0.3, 0.2, 0.05, o);
  for (let i = 0; i < 6; i++) { const x = -0.56 + i * 0.225, t = (hash2(i, 2, 8) - 0.5) * 0.12; m.beam(x, 0.02, 0.3, x + t, 1.62, -0.14, 0.036, { ...ESCHE, open: true }); m.push(); m.move(x + t, 1.6, -0.135); m.rotX(-0.27); m.scale(1, 1, 0.45); dreh(m, [[0.026, 0], [0.06, 0.07], [0, 0.26]], 4, { ...STAHL, kant: true }); m.pop(); m.beam(x + t * 0.92, 1.46, -0.098, x + t * 0.98, 1.56, -0.124, 0.05, { ...LACK, open: true }); }
  for (const [x, s] of [[-0.38, 0], [0.4, 1]]) { m.push(); m.move(x, 0.34, 0.36); m.rotX(PI / 2 - 0.3); (s ? FUND.tropfen : FUND.rund)(m); m.pop(); } m.at(0.84, 0.92, 0, 0, m => { m.move(0, 0.02, 0); FUND.eisenhut(m); });
}

// Baulisten der drei Töpfe
const starr = f => (m, T) => T(0, 0, () => f(m));
export const KLEIN = Object.fromEntries(Object.entries(FUND).map(([k, f]) => [k, starr(f)]));
export const MITTEL = Object.fromEntries(Object.entries(RAUM).map(([k, f]) => [k, starr(f)]));
export const GROSS = { zelt0: (m, T) => zelt(m, T, 0), zelt1: (m, T) => zelt(m, T, 1), zelt2: (m, T) => zelt(m, T, 2), pavillon, feuer: starr(feuerstelle), staender: starr(staender) };

// ---------- 5. Topf: ein Zeichenaufruf für viele Modelle ----------
const SPALTEN = 256, SCHRITT = 20, SNOW = vec3(0.80, 0.86, 0.95), MUD = vec3(...C.mud);
const VORRAT = new Map(); // Geometrien sind weltunabhängig und werden je Seite einmal gebaut
function backen(name, liste) {
  let q = VORRAT.get(name); if (q) return q; const M = Object.entries(liste).map(([id, make], j) => { const m = new Mesher(); m.seed = 7 + j; const teil = []; make(m, (t, l, fn) => { const a = m.pos.length / 3; fn(); for (let i = a; i < m.pos.length / 3; i++) teil[i] = [t, l]; }); return { id, m, teil, n: m.pos.length / 3 }; }), max = Math.max(...M.map(q => q.n)), H = Math.ceil(max * M.length / SPALTEN), d = new Float32Array(SPALTEN * 4 * H * 4), start = {}, r = {}, h = {};
  M.forEach(({ id, m, teil, n }, j) => { start[id] = j * max; let R = 0, Y = 0; for (let i = 0; i < n; i++) { const o = (j * max + i) * 16, a = i * 3, b = i * 4, x = m.pos[a], y = m.pos[a + 1], z = m.pos[a + 2]; R = Math.max(R, hypot(x, z)); Y = Math.max(Y, y); d.set([x, y, z, m.uv[i * 2], m.nor[a], m.nor[a + 1], m.nor[a + 2], m.uv[i * 2 + 1], m.col[a], m.col[a + 1], m.col[a + 2], m.aux[b] + cl(m.aux[b + 1], 0, 1) * 0.96, m.aux[b + 2], m.aux[b + 3], teil[i][0], teil[i][1]], o); } r[id] = R; h[id] = Y; });
  q = { max, start, r, h, daten: d, zeilen: H, tris: Object.fromEntries(M.map(q => [q.id, q.n / 3])) }; VORRAT.set(name, q); return q;
}
export const dreiecke = () => Object.fromEntries([...VORRAT].map(([k, q]) => [k, { je: q.max / 3, ...q.tris }]));

function stoff(tex, o) {
  const m = new THREE.MeshStandardNodeMaterial({ side: o.tuch ? THREE.DoubleSide : THREE.FrontSide }), r0 = attribute('iR0', 'vec4'), r1 = attribute('iR1', 'vec4'), r2 = attribute('iR2', 'vec4'), iT = attribute('iT', 'vec4'), iS = attribute('iS', 'vec4'); // iS: Beginn des Modells, Aufbau 0..1, Schmutz, Licht
  const vF = varyingProperty('vec3', 'feldF'), vU = varyingProperty('vec4', 'feldU'), vS = varyingProperty('vec4', 'feldS');
  m.positionNode = Fn(() => {
    const e = positionGeometry.x.add(iS.x).add(0.5).toInt().toVar(), at = k => textureLoad(tex, ivec2(e.bitAnd(SPALTEN - 1).mul(4).add(k), e.shiftRight(Math.log2(SPALTEN)))), a = at(0).toVar(), b = at(1).toVar(), c = at(2).toVar(), d = at(3).toVar(), p = a.xyz.toVar(), k = iS.y;
    if (o.tuch) { // Zelt aufrichten: erst stehen die Stangen, dann wird das Tuch hochgezogen und federt nach, zuletzt spannen sich die Seile
      const t = d.z, kt = smoothstep(0.22, 1, k).toVar(), hoch = kt.add(sin(kt.mul(PI)).mul(kt).mul(0.13)), ks = smoothstep(0, 0.42, k), kr = smoothstep(0.72, 1, k), breit = kt.oneMinus().mul(0.2).add(1), ist = q => step(abs(t.sub(q)), 0.5);
      p.assign(vec3(p.x.mul(breit), p.y.mul(hoch).add(kt.oneMinus().mul(sin(p.x.mul(7)).mul(sin(p.z.mul(6))).mul(0.05).add(0.05)).mul(step(0.004, k))), p.z.mul(breit)).mul(ist(1)).add(vec3(p.x, p.y.mul(ks), p.z).mul(ist(2))).add(p.mul(kr).mul(ist(3))).add(p.mul(smoothstep(0, 0.6, k)).mul(ist(0))));
    }
    const g = vec4(p, 1), n = b.xyz, q = vec3(dot(r0, g), dot(r1, g), dot(r2, g)).toVar(); normalLocal.assign(normalize(vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)).add(vec3(0, 1e-5, 0))));
    const ph = a.x.add(a.z).mul(5).sub(U.time.mul(U.wind.z.mul(2.2).add(2))).add(iT.w.mul(9)), weht = o.tuch ? d.x.add(step(abs(d.z.sub(1)), 0.5).mul(smoothstep(0.25, 0.9, a.y)).mul(smoothstep(1.5, 0.9, a.y)).mul(0.1)) : d.x; q.addAssign(vec3(sin(ph.mul(0.9)).mul(0.03), sin(ph.add(1.3)).mul(0.05), sin(ph).mul(0.16)).mul(weht)); // Bahnen atmen ganz leicht im Wind
    vF.assign(c.rgb.mul(mix(vec3(1), iT.rgb, d.y))); vU.assign(vec4(a.w, b.w, floor(c.w), fract(c.w).div(0.96))); vS.assign(vec4(iS.z, d.w.mul(iS.w), iT.w, a.y)); return q;
  })();
  const lay = vU.z.add(0.5).floor(), glut = step(20.5, lay), li = lay.mul(glut.oneMinus()).toInt(), U0 = vU.xy, tx = texture(buildTex(), U0).depth(li), hx = texture(buildTex(), U0.add(dFdx(U0))).depth(li).a.sub(tx.a), hy = texture(buildTex(), U0.add(dFdy(U0))).depth(li).a.sub(tx.a), ao = mix(vU.w, float(1), glut), fl = sin(U.time.mul(7).add(vS.z.mul(40))).mul(0.10).add(sin(U.time.mul(17).add(vS.z.mul(90))).mul(0.06)).add(1);
  m.colorNode = Fn(() => {
    const c = vF.mul(tx.rgb.mul(2)).mul(mix(float(1), ao, 0.45)).toVar(), w = texture(noiseTex, positionWorld.xz.add(positionWorld.yy.mul(vec2(0.7, 0.4))).mul(0.09)), n = texture(noiseTex, positionWorld.xz.mul(0.83).add(vS.z.mul(7))).g; c.mulAssign(w.r.mul(0.34).add(0.83));
    c.assign(mix(c, MUD.mul(n.mul(0.8).add(0.7)), smoothstep(0.42, 0.66, n.add(smoothstep(0.14, 0, vS.w).mul(0.22))).mul(vS.x))); // Dreck: unten mehr, oben Spritzer
    c.assign(mix(c, SNOW, snowMask().mul(0.5))); // eben erst gefallen: nur angeweht, sonst sind Freund und Feind nicht zu unterscheiden
    return c.mul(mix(float(1), float(0.72), U.wet.mul(U.snow.oneMinus())));
  })();
  m.normalNode = bumpFrom(hx, hy, float(0.03)); m.aoNode = ao; const metall = step(12.5, lay).mul(step(lay, 13.5)).mul(vS.x.mul(-0.5).add(1));
  m.roughnessNode = mix(float(0.93).sub(tx.a.mul(0.12)), float(0.42), max(metall, U.wet.mul(0.5))); m.metalnessNode = metall.mul(0.55);
  m.emissiveNode = vec3(1.0, 0.47, 0.13).mul(vF.add(0.10)).mul(vS.y).mul(smoothstep(2.3, 0.15, vS.w).mul(0.85).add(0.3)).mul(smoothstep(0.25, 0.85, U.night)).mul(fl).mul(1.15).add(vF.mul(glut).mul(2.6).mul(fl)); m.receivedShadowNode = shadowWithClouds; return m;
}

// Ein Ding im Topf: { i Platz, art, M Matrix4, team [r,g,b], z Zufall, k Aufbau, dreck, licht }. melde(q) nach jeder Änderung
export class Topf {
  constructor(root, name, liste, cap, o = {}) {
    const B = this.B = backen(name, liste); this.L = []; this.cap = cap; this.lo = 1e9; this.hi = -1; const g = this.geo = new THREE.InstancedBufferGeometry(), P0 = new Float32Array(B.max * 3); for (let i = 0; i < B.max; i++) P0[i * 3] = i; g.setAttribute('position', new THREE.BufferAttribute(P0, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(B.max * 4).fill(127), 4, true)); this.d = new Float32Array(cap * SCHRITT);
    const b = this.buf = new THREE.InstancedInterleavedBuffer(this.d, SCHRITT, 1); b.setUsage(THREE.DynamicDrawUsage); ['iR0', 'iR1', 'iR2', 'iT', 'iS'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); g.instanceCount = 1; // eine leere Instanz, damit der Shader schon im Ladebild übersetzt wird
    const t = this.tex = new THREE.DataTexture(B.daten, SPALTEN * 4, B.zeilen, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
    const e = this.mesh = new THREE.Mesh(g, stoff(t, o)); e.name = 'feld:' + name; e.matrixAutoUpdate = false; e.castShadow = !!o.schatten; e.receiveShadow = true; root.add(e);
  }
  get voll() { return this.L.length >= this.cap; }
  neu(q) { if (this.voll) return null; q.i = this.L.length; q.k ??= 1; q.dreck ??= 0; q.licht ??= 0; q.M ||= new THREE.Matrix4(); this.L.push(q); this.melde(q); return q; }
  melde(q) { const o = q.i * SCHRITT, d = this.d, e = q.M.elements, t = q.team || WEISS; d[o] = e[0]; d[o + 1] = e[4]; d[o + 2] = e[8]; d[o + 3] = e[12]; d[o + 4] = e[1]; d[o + 5] = e[5]; d[o + 6] = e[9]; d[o + 7] = e[13]; d[o + 8] = e[2]; d[o + 9] = e[6]; d[o + 10] = e[10]; d[o + 11] = e[14]; d[o + 12] = t[0]; d[o + 13] = t[1]; d[o + 14] = t[2]; d[o + 15] = q.z || 0; d[o + 16] = this.B.start[q.art]; d[o + 17] = q.k; d[o + 18] = q.dreck; d[o + 19] = q.licht; if (q.i < this.lo) this.lo = q.i; if (q.i > this.hi) this.hi = q.i; }
  weg(q) { const L = this.L, n = L.pop(); if (n !== q) { n.i = q.i; L[q.i] = n; this.melde(n); } q.i = -1; this.neuZahl = true; }
  // einmal je Bild: nur geänderte Plätze hochladen, Hüllkugel nachführen, damit ein Schlachtfeld außerhalb des Bildes nichts kostet
  schick() {
    const L = this.L, n = L.length; if (this.hi >= 0 || this.neuZahl) { this.neuZahl = false; if (this.hi >= 0) { const b = this.buf; b.clearUpdateRanges(); b.addUpdateRange(this.lo * SCHRITT, (Math.min(this.hi, this.cap - 1) - this.lo + 1) * SCHRITT); b.needsUpdate = true; } this.lo = 1e9; this.hi = -1; this.geo.instanceCount = n; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9; for (const q of L) { const e = q.M.elements; x0 = Math.min(x0, e[12]); x1 = Math.max(x1, e[12]); y0 = Math.min(y0, e[13]); y1 = Math.max(y1, e[13]); z0 = Math.min(z0, e[14]); z1 = Math.max(z1, e[14]); } if (n) { const s = this.geo.boundingSphere; s.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); s.radius = hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 3.5; } }
    this.mesh.visible = n > 0 || this.warm > 0; if (this.warm > 0) { this.warm--; if (!n) this.geo.instanceCount = 1; }
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.mesh.removeFromParent(); }
}
const WEISS = [1, 1, 1];

// ---------- 6. Matsch: lappige Flecken, die dem Boden folgen. Gras und Blumen verschwinden über den Pfadkanal des Geländes (sturm-feld.js), der Fleck liefert Dunkel, Stiefelspuren und Nässe ----------
const MT = 256, FLECKEN = 24, GN = 11;
let _mt = null; function matschbild() { // R Helligkeit, G Höhe, B Nässe, A Abdruck; kachelbar, 2,6 Einheiten breit
  if (_mt) return _mt; const n = MT * MT, H = new Float32Array(n), A = new Float32Array(n), d = new Uint8Array(n * 4); for (let i = 0; i < n; i++) H[i] = 0.5 + 0.5 * (fbm((i % MT) / MT * 7, ab(i / MT) / MT * 7, 4, 41, 7) - 0.5);
  const stempel = (cx, cy, w, fn, r) => { const c = K(w), s = S(w); for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const u = (x * c + y * s) / MT, v = (y * c - x * s) / MT, i = ((cy + y + MT * 2) % MT) * MT + (cx + x + MT * 2) % MT; fn(i, u, v); } };
  for (let k = 0; k < 74; k++) { const cx = ab(hash2(k, 1, 77) * MT), cy = ab(hash2(k, 2, 77) * MT), w = hash2(k, 3, 77) * TAU, tief = 0.5 + 0.5 * hash2(k, 4, 77); stempel(cx, cy, w, (i, u, v) => { const D = Math.min(SDF.cap(u, v, 0, -0.004, 0.003, 0.02, 0.0118, 0.0138), hypot(u, v + 0.026) - 0.0115), q = smooth(0.004, -0.004, D) * tief, w2 = Math.exp(-(((D - 0.0055) / 0.0045) ** 2)) * tief; H[i] = H[i] * (1 - q) + 0.12 * q + w2 * 0.22; A[i] = Math.max(A[i], q); }, 16); } // Stiefel: Sohle und Absatz, ringsum hochgedrückter Rand
  for (let k = 0; k < 26; k++) { const cx = ab(hash2(k, 5, 78) * MT), cy = ab(hash2(k, 6, 78) * MT), r = 0.008 + 0.012 * hash2(k, 7, 78); stempel(cx, cy, 0, (i, u, v) => { const q = hypot(u, v * 1.2) / r; if (q < 1) H[i] = Math.max(H[i], 0.55 + 0.42 * Math.sqrt(1 - q * q)); }, 8); } // Klumpen
  for (let i = 0; i < n; i++) { const x = i % MT, y = ab(i / MT), g = fbm(x / MT * 22, y / MT * 22, 2, 43, 22), h = cl(H[i] + (g - 0.5) * 0.16, 0, 1); d[i * 4] = cl(0.18 + h * 0.62 + (g - 0.5) * 0.3, 0, 1) * 255; d[i * 4 + 1] = h * 255; d[i * 4 + 2] = smooth(0.34, 0.12, h) * 255; d[i * 4 + 3] = A[i] * 255; }
  const t = new THREE.DataTexture(d, MT, MT); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (_mt = t);
}
export class Matsch {
  constructor(root, heightAt) {
    this.h = heightAt; const nv = FLECKEN * GN * GN, idx = [], g = this.geo = new THREE.BufferGeometry(); for (let f = 0; f < FLECKEN; f++) for (let y = 0; y < GN - 1; y++) for (let x = 0; x < GN - 1; x++) { const a = f * GN * GN + y * GN + x; idx.push(a, a + GN, a + 1, a + 1, a + GN, a + GN + 1); }
    this.at = [['position', 3], ['normal', 3], ['uv', 2], ['dat', 2]].map(([n, s]) => { const a = new THREE.BufferAttribute(new Float32Array(nv * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); this.frei = Array.from({ length: FLECKEN }, (_, i) => FLECKEN - 1 - i);
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }), D = attribute('dat', 'vec2'), vD = varyingProperty('vec2', 'matschD'), xz = positionWorld.xz, tex = matschbild(); m.positionNode = Fn(() => { vD.assign(D); return select(D.y.lessThan(0.002), vec3(0, -9999, 0), positionLocal); })(); m.vertexNode = pull(positionView, 0.1);
    const w = vD.x.mul(6.283), c = cos(w), s = sin(w), T0 = vec2(xz.x.mul(c).sub(xz.y.mul(s)), xz.x.mul(s).add(xz.y.mul(c))).div(2.6), t = texture(tex, T0), n1 = texture(noiseTex, xz.mul(0.17).add(vD.x.mul(3.1))).r.sub(0.5), n2 = texture(noiseTex, xz.mul(0.47).add(vD.x.mul(5.7))).g.sub(0.5), r = length(uv()).add(n1.mul(1.15)).add(n2.mul(0.5)), deck = smoothstep(0.98, 0.62, r), kern = smoothstep(0.78, 0.25, r); // lappiger Rand aus zwei Wellen Rauschen
    m.colorNode = MUD.mul(mix(float(0.62), float(1.42), t.r)).mul(mix(float(1), float(0.68), U.wet)); m.opacityNode = deck.mul(kern.mul(0.34).add(0.30).add(t.a.mul(0.24))).mul(vD.y).mul(smoothstep(0.55, 0.15, U.snow)); // im Schnee bleibt wenig davon
    const hx = texture(tex, T0.add(dFdx(T0))).g.sub(t.g), hy = texture(tex, T0.add(dFdy(T0))).g.sub(t.g); m.normalNode = bumpFrom(hx, hy, float(0.07)); m.roughnessNode = mix(float(0.95), mix(float(0.42), float(0.16), U.wet), t.b.mul(kern)); m.receivedShadowNode = shadowWithClouds;
    const e = this.mesh = new THREE.Mesh(g, m); e.name = 'feld:matsch'; e.matrixAutoUpdate = false; e.receiveShadow = true; e.renderOrder = 1; root.add(e); this.warm = 3; this.n = 0;
  }
  // Fleck an den Boden legen. f = { p Platz, x, z, r, s Zufall, a Stärke }
  lege(f) {
    if (f.p === undefined) { if (!this.frei.length) return false; f.p = this.frei.pop(); this.n++; } const [P0, N0, T0, D0] = this.at, b = f.p * GN * GN, H = this.h, e = 0.25; for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) { const q = b + j * GN + i, u = i / (GN - 1) * 2 - 1, v = j / (GN - 1) * 2 - 1, x = f.x + u * f.r * 1.3, z = f.z + v * f.r * 1.3, nx = H(x - e, z) - H(x + e, z), nz = H(x, z - e) - H(x, z + e), l = hypot(nx, 2 * e, nz); P0.setXYZ(q, x, H(x, z) + 0.012, z); N0.setXYZ(q, nx / l, 2 * e / l, nz / l); T0.setXY(q, u * 1.3, v * 1.3); D0.setXY(q, f.s, f.a); }
    for (const a of [P0, N0, T0]) { a.addUpdateRange(b * a.itemSize, GN * GN * a.itemSize); a.needsUpdate = true; } this.staerke(f, f.a); return true;
  }
  staerke(f, a) { f.a = a; const D = this.at[3], b = f.p * GN * GN; for (let i = 0; i < GN * GN; i++) D.array[(b + i) * 2 + 1] = a; D.addUpdateRange(b * 2, GN * GN * 2); D.needsUpdate = true; }
  weg(f) { this.staerke(f, 0); this.frei.push(f.p); f.p = undefined; this.n--; }
  schick(L) { this.mesh.visible = this.n > 0 || this.warm > 0; if (this.warm > 0) { this.warm--; return; } if (!this.neu) return; this.neu = false; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const f of L) { x0 = Math.min(x0, f.x); x1 = Math.max(x1, f.x); z0 = Math.min(z0, f.z); z1 = Math.max(z1, f.z); } if (x1 >= x0) { const s = this.geo.boundingSphere; s.center.set((x0 + x1) / 2, this.h((x0 + x1) / 2, (z0 + z1) / 2), (z0 + z1) / 2); s.radius = hypot(x1 - x0, z1 - z0) / 2 + 8; } }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

// ---------- 7. Tücher: Mast und Banner. Das Tuch kennt drei Zustände (schlaff, im Wind, als Haufen am Boden) und geht im Vertex-Shader weich von einem in den anderen über ----------
const ZEICHEN = ['turm', 'stern', 'schluessel', 'schwert', 'rose', 'hammer', 'krone', 'rad', 'fisch', 'eiche', 'raute', 'tatze', 'reiher', 'kelle', 'meiler', 'salz'], ZT = 96;
const WAPPEN = { tower: 'turm', star: 'stern', key: 'schluessel', sword: 'schwert', rose: 'rose', grapes: 'rose', hammer: 'hammer', trowel: 'kelle', crown: 'krone', wheel: 'rad', fish: 'fisch', otter: 'fisch', heron: 'reiher', oak: 'eiche', beaver: 'eiche', coal: 'meiler', salt: 'salz', bell: 'krone', bear: 'tatze', ram: 'raute' };
export const zeichenVon = (p, i) => { const k = ZEICHEN.indexOf(WAPPEN[p?.arms?.charge]); return k >= 0 ? k : [0, 2, 9, 3, 4, 8, 7, 6][(p?.color ?? i) % 8]; }; // wer kein Wappen führt, bekommt eins nach seiner Farbe
let _zt = null; function zeichenbild() {
  if (_zt) return _zt; const { cap, poly, box2 } = SDF, m = Math.min, stern = (n, r0, r1) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = PI / 2 + i * PI / n, r = i % 2 ? r1 : r0; p.push(K(a) * r, S(a) * r); } return p; }, ST = stern(8, 0.94, 0.4);
  const F = {
    turm: (x, y) => m(poly(x, y, [-0.5, -0.86, 0.5, -0.86, 0.42, 0.2, -0.42, 0.2]), poly(x, y, [-0.62, 0.14, 0.62, 0.14, 0.62, 0.8, 0.36, 0.8, 0.36, 0.5, 0.13, 0.5, 0.13, 0.8, -0.13, 0.8, -0.13, 0.5, -0.36, 0.5, -0.36, 0.8, -0.62, 0.8])), stern: (x, y) => poly(x, y, ST),
    schluessel: (x, y) => m(Math.max(hypot(x, y - 0.5) - 0.38, 0.2 - hypot(x, y - 0.5)), cap(x, y, 0, 0.12, 0, -0.84, 0.095), cap(x, y, 0, -0.76, 0.36, -0.76, 0.095), cap(x, y, 0, -0.48, 0.28, -0.48, 0.085)), schwert: (x, y) => m(poly(x, y, [-0.12, 0.74, 0, 0.95, 0.12, 0.74, 0.1, -0.36, -0.1, -0.36]), cap(x, y, -0.46, -0.4, 0.46, -0.4, 0.085), cap(x, y, 0, -0.42, 0, -0.78, 0.075), hypot(x, y + 0.84) - 0.12),
    rose: (x, y) => { let d = hypot(x, y) - 0.4; for (let i = 0; i < 5; i++) { const a = PI / 2 + i * TAU / 5; d = m(d, hypot(x - K(a) * 0.52, y - S(a) * 0.52) - 0.37); } return Math.max(d, 0.05 - Math.abs(hypot(x, y) - 0.27)); }, hammer: (x, y) => m(cap(x, y, 0, 0.4, 0, -0.88, 0.1), box2(x, y - 0.5, 0.62, 0.26, 0.05)), krone: (x, y) => m(box2(x, y + 0.52, 0.72, 0.18, 0.04), poly(x, y, [-0.72, -0.3, 0.72, -0.3, 0.84, 0.62, 0.42, 0.12, 0, 0.78, -0.42, 0.12, -0.84, 0.62])),
    rad: (x, y) => { const r = hypot(x, y), a = Math.atan2(y, x), k = PI / 3, b = Math.abs(((a % k) + k * 1.5) % k - k / 2) * r; return m(Math.max(r - 0.88, 0.66 - r), r - 0.2, Math.max(r - 0.7, (b < 0 ? 0 : b) - 0.075)); }, fisch: (x, y) => m(Math.max(hypot(x - 0.1, y - 0.62) - 0.96, hypot(x - 0.1, y + 0.62) - 0.96), poly(x, y, [-0.5, 0, -0.95, 0.42, -0.78, 0, -0.95, -0.42])),
    eiche: (x, y) => m(cap(x, y, 0, -0.9, 0, 0, 0.11), hypot(x, y - 0.5) - 0.36, hypot(x - 0.38, y - 0.12) - 0.34, hypot(x + 0.38, y - 0.12) - 0.34, hypot(x, y - 0.05) - 0.36), raute: (x, y) => m(...[[0, 0.46], [-0.4, -0.3], [0.4, -0.3]].map(([a, b]) => Math.abs(x - a) * 1.1 + Math.abs(y - b) * 0.8 - 0.36)), tatze: (x, y) => m(hypot(x * 0.92, (y + 0.3) * 1.15) - 0.46, ...[[-0.62, 0.12], [-0.24, 0.52], [0.24, 0.52], [0.62, 0.12]].map(([a, b]) => hypot(x - a, (y - b) * 0.82) - 0.2)),
    // Meinlohs Reiher, Gerwigs Kelle, Hiltruds Meiler, Richenzas Salzstöcke: Jeder der zehn Burgherren hat sein eigenes Zeichen
    reiher: (x, y) => m(poly(x, y, [-0.19, -0.08, -0.04, 0.15, 0.17, 0.21, 0.4, 0.15, 0.54, 0, 0.77, -0.2, 1.02, -0.35, 0.75, -0.44, 0.46, -0.46, 0.17, -0.42, -0.08, -0.29]), cap(x, y, -0.06, -0.1, -0.24, 0.08, 0.1), cap(x, y, -0.24, 0.08, -0.18, 0.34, 0.095), cap(x, y, -0.18, 0.34, -0.2, 0.62, 0.085), cap(x, y, -0.2, 0.62, -0.4, 0.75, 0.085), hypot(x + 0.4, y - 0.75) - 0.15, poly(x, y, [-0.46, 0.88, -1.04, 0.64, -0.46, 0.62]), poly(x, y, [-0.38, 0.9, -0.1, 0.97, 0.22, 0.8, -0.1, 0.78, -0.3, 0.7]), cap(x, y, 0.19, -0.3, 0.19, -0.92, 0.055), cap(x, y, -0.08, -0.94, 0.33, -0.94, 0.055), cap(x, y, 0.36, -0.3, 0.52, -0.58, 0.055), cap(x, y, 0.52, -0.58, 0.32, -0.74, 0.055)),
    kelle: (x, y) => m(box2(x, y - 0.72, 0.15, 0.26, 0.04), cap(x, y, 0, 0.46, 0, 0.08, 0.075), poly(x, y, [0, -1, -0.35, -0.67, -0.57, -0.25, -0.65, 0.1, -0.3, 0.2, 0.3, 0.2, 0.65, 0.1, 0.57, -0.25, 0.35, -0.67])),
    meiler: (x, y) => { let d = m(poly(x, y, [-0.82, -0.62, -0.72, -0.2, -0.47, 0.12, -0.2, 0.26, 0.2, 0.26, 0.47, 0.12, 0.72, -0.2, 0.82, -0.62]), box2(x, y + 0.74, 0.9, 0.09, 0.03)); for (const [a, b] of [[-0.38, -0.26], [0.38, -0.26], [-0.17, 0.02], [0.17, 0.02]]) d = Math.max(d, 0.085 - hypot(x - a, y - b)); d = Math.max(d, 0.15 - hypot(x, Math.max(0, y + 0.42) + m(0, y + 0.66))); return m(d, poly(x, y, [-0.2, 0.36, -0.28, 0.52, -0.18, 0.7, -0.16, 0.95, 0.02, 0.8, 0.08, 0.58, 0.15, 0.78, 0.29, 0.56, 0.28, 0.42, 0.2, 0.36])); },
    salz: (x, y) => m(...[[-0.5, 0.42], [0.5, 0.42], [0, -0.52]].map(([a, b]) => poly(x, y, [a - 0.3, b - 0.4, a - 0.2, b - 0.46, a + 0.2, b - 0.46, a + 0.3, b - 0.4, a + 0.11, b + 0.42, a + 0.05, b + 0.48, a - 0.05, b + 0.48, a - 0.11, b + 0.42]))),
  };
  const n = ZEICHEN.length, d = new Uint8Array(ZT * ZT * n * 4); ZEICHEN.forEach((k, l) => { for (let y = 0; y < ZT; y++) for (let x = 0; x < ZT; x++) { const v = cl(0.5 - F[k]((x + 0.5) / ZT * 2.2 - 1.1, (y + 0.5) / ZT * 2.2 - 1.1) * 4, 0, 1) * 255, o = (l * ZT * ZT + y * ZT + x) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } });
  const t = new THREE.DataArrayTexture(d, ZT, ZT, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return (_zt = t);
}
export const TUCH_L = 1.4, TUCH_H = 0.9, MAST = 4.5; const NU = 16, NV = 7;
export class Tuecher {
  constructor(root, cap = 44) {
    this.L = []; this.cap = cap; const pos = [], nor = [], teil = [], col = [], g = this.geo = new THREE.InstancedBufferGeometry(); // Tuch als Gitter (u, v), Mast als fertige Form, beides in einem Netz
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push((i + a) / NU, (j + b) / NV, 0); nor.push(0, 0, 1); teil.push(0); col.push(1, 1, 1); }
    const m = new Mesher(); m.groundAO = false; m.cyl(0, -0.2, 0, 0.055, 0.036, MAST + 0.2, 7, { c: P.oakLight }); m.beam(0.062, 0.5, 0.03, 0.05, MAST - 0.1, 0.03, 0.013, { ...SEIL, open: true }); m.push(); m.move(0, MAST, 0); dreh(m, [[0.05, 0], [0.085, 0.05], [0.05, 0.11], [0.062, 0.14], [0, 0.34]], 6, { c: C.gold, kant: true }); m.pop(); m.box(0.045, 0.9, 0, 0.09, 0.05, 0.05, { c: C.eisen, skip: '-' }); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; m.blob(K(a) * 0.17, 0.02, S(a) * 0.17, 0.12 + 0.03 * hash2(i, 4, 2), { c: [P.rock, P.stoneDark, P.rubble][i % 3], nu: 5, nv: 3, noise: 0.2, sq: 0.8 }); } // Mast mit Seil, Knauf und verkeilten Steinen am Fuß
    for (let i = 0; i < m.pos.length / 3; i++) { pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); nor.push(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]); teil.push(1); col.push(m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]); } this.tris = pos.length / 9;
    for (const [n, a, s] of [['position', pos, 3], ['normal', nor, 3], ['teil', teil, 1], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); this.d = new Float32Array(cap * 16); const b = this.buf = new THREE.InstancedInterleavedBuffer(this.d, 16, 1); b.setUsage(THREE.DynamicDrawUsage); ['iA', 'iB', 'iC', 'iD'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const e = this.mesh = new THREE.Mesh(g, this.stoff()); e.name = 'feld:banner'; e.matrixAutoUpdate = false; e.castShadow = e.receiveShadow = true; root.add(e); this.warm = 3;
  }
  // iA: Fuß x, y, z, Windrichtung · iB: Oberkante des Tuchs über dem Fuß, Wind 0..1, Art (0 Tuch, 1 Mast), Zufall · iC: Farbe, Zeichen · iD: Neigung x, z, Mastlänge 0..1, Schwung 0..1
  stoff() {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), iC = attribute('iC', 'vec4'), iD = attribute('iD', 'vec4'), teil = attribute('teil', 'float'), vF = varyingProperty('vec4', 'bannerF'), vK = varyingProperty('vec4', 'bannerK');
    const form = (u, v) => { // Ort eines Tuchpunkts: x mit dem Wind, y über dem Mastfuß, z quer
      const t = U.time.mul(U.wind.z.mul(2.6).add(3.4)), z0 = iB.w.mul(6.283), s = u.mul(TUCH_L), y0 = iB.x.sub(v.oneMinus().mul(TUCH_H)), a = v.mul(0.24).add(0.24), aus = a.mul(exp(s.negate().div(a)).oneMinus()), w = smoothstep(u.mul(0.62), u.mul(0.62).add(0.38), iB.y), ph = u.mul(7.4).sub(t.mul(1.9)).add(v.mul(0.8)).add(z0);
      const matt = vec3(aus.add(sin(v.mul(5).add(z0)).mul(0.03).mul(u)), y0.sub(s.sub(aus).mul(0.95)), sin(s.mul(9.5).add(v.mul(2.4)).add(z0)).mul(0.10).mul(smoothstep(0, 0.3, u)).add(sin(t.mul(0.7).add(z0)).mul(u).mul(iD.w.mul(0.16).add(0.03)))); // schlaff: fällt vom Mast in Falten herab
      const weht = vec3(s.mul(sin(ph.mul(0.5)).mul(0.02).add(0.955)), y0.sub(u.mul(u).mul(0.13)).add(cos(ph).mul(u).mul(0.03)), sin(ph).mul(0.155).mul(u.mul(1.25).min(1)).add(sin(ph.mul(0.47).add(2)).mul(0.10).mul(u)));
      const q = mix(matt, weht, w).toVar(), tief = max(q.y.negate().add(0.035), 0).toVar(); return vec3(q.x.add(tief.mul(0.42)).add(sin(v.mul(9).add(tief.mul(5))).mul(0.06).mul(smoothstep(0, 0.4, tief))), max(q.y, sin(u.mul(17).add(v.mul(8)).add(z0)).mul(0.035).add(0.055).mul(smoothstep(0, 0.15, tief)).add(0.012)), q.z.add(v.sub(0.5).mul(smoothstep(0, 0.7, tief)).mul(0.62)).add(sin(u.mul(8)).mul(tief).mul(0.09))); // was unter den Boden geriete, legt sich in Falten auf ihn
    };
    m.positionNode = Fn(() => {
      const p = positionGeometry.toVar(), out = vec3(0, -9999, 0).toVar(), n = vec3(0, 1, 0).toVar(), art = iB.z;
      If(teil.lessThan(0.5).and(art.lessThan(0.5)), () => { const u = p.x, v = p.y, e = 0.03, a = form(u, v).toVar(), b = form(u.add(e), v).toVar(), c = form(u, v.add(e)).toVar(); out.assign(a); n.assign(normalize(cross(b.sub(a), c.sub(a)).add(vec3(0, 1e-5, 0)))); });
      If(teil.greaterThan(0.5).and(art.greaterThan(0.5)), () => { const y = attribute('normal', 'vec3'); out.assign(vec3(p.x, p.y.mul(select(p.y.greaterThan(0.4), iD.z, min(iD.z.mul(3), 1))), p.z)); n.assign(y); });
      const c = cos(iA.w), s = sin(iA.w), kipp = q => vec3(q.x.add(q.y.mul(iD.x)), q.y.sub(q.x.mul(iD.x)).sub(q.z.mul(iD.y)), q.z.add(q.y.mul(iD.y))), W = q => vec3(q.x.mul(c).sub(q.z.mul(s)), q.y, q.x.mul(s).add(q.z.mul(c))); normalLocal.assign(normalize(kipp(W(n)))); vF.assign(vec4(iC.rgb, iC.w)); vK.assign(vec4(p.xy, teil, iB.w)); return kipp(W(out)).add(iA.xyz);
    })();
    const u = vK.x, v = vK.y, istT = step(vK.z, 0.5), lay = select(vK.z.lessThan(0.5), float(LAY.CLOTH), float(LAY.TIMBER)), T0 = select(vK.z.lessThan(0.5), vec2(u.mul(1.2), v.mul(0.8)), vec2(positionWorld.x.add(positionWorld.z).mul(1.2), positionWorld.y.mul(0.8))), tx = texture(buildTex(), T0).depth(lay.toInt());
    m.maskNode = vK.z.greaterThan(0.5).or(u.lessThan(float(1).sub(abs(v.mul(2).sub(1)).oneMinus().mul(0.17)))); // Schwalbenschwanz
    m.colorNode = Fn(() => {
      const rand = min(min(v, v.oneMinus()).mul(TUCH_H), u.mul(TUCH_L)), saum = smoothstep(0.085, 0.075, rand).mul(smoothstep(0.035, 0.045, rand)), eu = u.mul(TUCH_L).sub(0.56).div(0.52).add(0.5), ev = v.sub(0.5).mul(TUCH_H).div(0.52).add(0.5), drin = step(0.02, eu).mul(step(eu, 0.98)).mul(step(0.02, ev)).mul(step(ev, 0.98)), z = texture(zeichenbild(), vec2(eu, ev)).depth(vF.w.add(0.5).toInt()).r.mul(drin); // helles Zeichen und Zierstreifen auf Herrschaftsfarbe
      const cl0 = mix(vF.rgb, vec3(...C.creme), max(smoothstep(0.35, 0.65, z), saum)), c = select(vK.z.lessThan(0.5), cl0, attribute('color', 'vec3')).mul(tx.rgb.mul(2)).toVar(); c.assign(mix(c, SNOW, snowMask().mul(0.8))); return c.mul(mix(float(1), float(0.72), U.wet.mul(U.snow.oneMinus())));
    })();
    m.roughnessNode = float(0.9); m.emissiveNode = m.colorNode.mul(istT).mul(0.05); m.receivedShadowNode = shadowWithClouds; return m; // Tuch lässt etwas Licht durch
  }
  neu(q) { if (this.L.length >= this.cap) return null; this.L.push(q); return q; }
  weg(q) { const i = this.L.indexOf(q); if (i >= 0) this.L.splice(i, 1); }
  schick(wind, buildings) {
    // Keep ownership and hoisting time intact while a gate is cut away.
    const L = this.L, d = this.d;
    let count = 0;
    for (const q of L) {
      if (q.gate && buildings?.deckFade?.(q.gate) === 1) continue;
      const o = count++ * 16, t = q.team; d[o] = q.x; d[o + 1] = q.y; d[o + 2] = q.z; d[o + 3] = wind; d[o + 4] = q.oben || 0; d[o + 5] = q.wind || 0; d[o + 6] = q.mast ? 1 : 0; d[o + 7] = q.s || 0; d[o + 8] = t[0]; d[o + 9] = t[1]; d[o + 10] = t[2]; d[o + 11] = q.bild || 0; d[o + 12] = q.kx || 0; d[o + 13] = q.kz || 0; d[o + 14] = q.lang ?? 1; d[o + 15] = q.schwung || 0;
    }
    this.geo.instanceCount = count || 1; this.mesh.visible = count > 0 || this.warm > 0; if (this.warm > 0) this.warm--; if (!count) return; const b = this.buf; b.clearUpdateRanges(); b.addUpdateRange(0, count * 16); b.needsUpdate = true; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y = 0; for (const q of L) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); y = Math.max(y, q.y); } const s = this.geo.boundingSphere; s.center.set((x0 + x1) / 2, y / 2 + 2, (z0 + z1) / 2); s.radius = hypot(x1 - x0, z1 - z0) / 2 + y / 2 + 5;
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
