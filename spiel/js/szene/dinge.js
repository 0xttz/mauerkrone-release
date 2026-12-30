// Gegenstände der Darsteller: Hammer, Klopfholz, Stein, Rolle, Zirkel. Ursprung = Griffstelle, Schaft nach +y, Maße in Einheiten (0,0054 = 1 cm).
// userData.halt[hand] = { t, r } rückt das Ding in dieser Hand zurecht, userData.griffe[hand] = Punkt am Ding, an dem die Hand liegt
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, texture, positionGeometry, vec2, float, mix, color, varying, smoothstep, abs, max, length, step, fract, fwidth } from '../../lib/three.tsl.js';
import { noiseTex } from '../render/atmos.js';
import { dingMaterial } from './film.js';

const STOFFE = { holz: ['#7d6345', '#4e3c29', 0.72, 0, [90, 9]], eisen: ['#6e7073', '#3a3734', 0.46, 0.92, [26, 26]], stein: ['#a59f92', '#766f62', 0.92, 0, [13, 13]], leder: ['#4a3424', '#2a1d14', 0.60, 0, [30, 30]], pergament: ['#cdb98f', '#9c8358', 0.80, 0, [11, 11]], tinte: ['#2b211a', '#1a1411', 0.75, 0, [20, 20]], messing: ['#9a7d43', '#5d4a28', 0.38, 0.9, [24, 24]], moertel: ['#a79c86', '#7d7362', 0.95, 0, [30, 30]], riss: ['#cdb98f', '#9c8358', 0.82, 0, [11, 11]] };
function stoff(name, nah) { const [a, b, rau, metall, [u, v]] = STOFFE[name], m = new THREE.MeshStandardNodeMaterial(), p = varying(positionGeometry), n = texture(noiseTex, vec2(p.x.add(p.z.mul(0.8)).mul(u), p.y.add(p.z.mul(0.3)).mul(v))), n2 = texture(noiseTex, vec2(p.y.mul(u * 0.6), p.z.sub(p.x).mul(u * 0.6))); m.colorNode = mix(color(a), color(b), n.r.mul(0.65).add(n2.g.mul(0.55)).sub(0.12).clamp(0, 1)); m.roughnessNode = float(rau).add(n.g.sub(0.5).mul(0.3)).clamp(0.2, 1); m.metalnessNode = float(metall); if (name === 'riss') m.colorNode = mix(m.colorNode, color('#33251a'), bauriss(p.xz).mul(n.g.mul(0.5).add(0.62)).clamp(0, 1)); return dingMaterial(m, nah); }
// Bauriss: Grundriss einer Burg mit vier Rundtürmen, Tor und Palas, daneben ein Maßstab. Linien in Tinte, aus jeder Entfernung gleich sauber
const bauriss = Fn(([q]) => {
  const l = (d, b = 0.00055) => smoothstep(fwidth(d).add(b), float(b * 0.6), abs(d)), kasten = (v, a, b) => max(abs(v.x).sub(a), abs(v.y).sub(b)), u = q.sub(vec2(-0.035, 0.004)), ecke = length(abs(u).sub(vec2(0.100, 0.066))), innen = step(0.0165, ecke);
  let t = l(kasten(u, 0.104, 0.070)).max(l(kasten(u, 0.094, 0.060))).mul(innen).max(l(ecke.sub(0.0165))).max(l(ecke.sub(0.0100)));
  const tor = u.sub(vec2(0, 0.066)); t = t.mul(step(0.012, abs(tor.x)).max(step(0.0145, abs(tor.y)))).max(l(kasten(abs(tor).sub(vec2(0.0190, 0)), 0.0070, 0.0110))); const palas = u.sub(vec2(-0.052, -0.030)); t = t.max(l(kasten(palas, 0.036, 0.019))).max(l(palas.x.sub(0.006)).mul(step(abs(palas.y), 0.019))); const kap = u.sub(vec2(0.058, -0.030)); t = t.max(l(kasten(kap, 0.018, 0.012))).max(l(length(kap.sub(vec2(0.018, 0))).sub(0.012)).mul(step(0.018, kap.x)));
  const z = q.sub(vec2(0.150, -0.060)); t = t.max(l(length(z).sub(0.026))).max(l(length(z).sub(0.0225))).max(l(z.x).max(l(z.y)).mul(step(length(z), 0.034))).max(l(z.x.sub(z.y)).max(l(z.x.add(z.y))).mul(step(length(z), 0.0225)).mul(0.6)); const m = q.sub(vec2(0.150, 0.070)); return t.max(l(m.y).mul(step(abs(m.x), 0.045))).max(l(fract(m.x.mul(66)).sub(0.5).div(66)).mul(step(abs(m.y), 0.004)).mul(step(abs(m.x), 0.045))).max(l(kasten(q, 0.212, 0.122)).mul(0.7));
});
const G = (...L) => { const g = new THREE.Group(); for (const [geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of L) { const e = new THREE.Mesh(geo, mat); e.position.set(x, y, z); e.rotation.set(rx, ry, rz); g.add(e); } return g; };
// Quader mit krummen Flächen und bestoßenen Kanten
export function klotz(b, h, t, k = 0.004, rau = 0.0018, seed = 1, teil = 9) {
  const g = new THREE.BoxGeometry(b, h, t, teil, Math.max(4, Math.round(teil * h / b)), Math.max(4, Math.round(teil * t / b))), P = g.attributes.position, H = [b / 2 - k, h / 2 - k, t / 2 - k], r = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 13.7) * 43758.5453; return s - Math.floor(s) - 0.5; };
  for (let i = 0; i < P.count; i++) { const p = [P.getX(i), P.getY(i), P.getZ(i)], q = p.map((v, j) => Math.max(-H[j], Math.min(H[j], v))), d = p.map((v, j) => v - q[j]), l = Math.hypot(...d) || 1, e = q.map((v, j) => v + d[j] / l * Math.min(l, k)), R = p.map(v => Math.round(v * 900)); P.setXYZ(i, e[0] + rau * r(...R), e[1] + rau * r(R[1], R[2], R[0]), e[2] + rau * r(R[2], R[0], R[1])); }
  g.computeVertexNormals(); return g;
}
const BAU = {
  // Fäustel mit Eschenstiel: Kopf quer, Bahn nach ±z
  hammer: s => { const g = G([new THREE.CylinderGeometry(0.0062, 0.0075, 0.205, 10, 6), s('holz'), 0, 0.052, 0], [klotz(0.026, 0.028, 0.066, 0.0035, 0.0006, 3, 8), s('eisen'), 0, 0.148, 0]); return g; },
  klopfholz: s => G([new THREE.CylinderGeometry(0.0070, 0.0080, 0.13, 10), s('holz'), 0, 0.02, 0], [new THREE.CylinderGeometry(0.034, 0.024, 0.075, 16, 3), s('holz'), 0, 0.105, 0]),
  stein: s => { const g = G([klotz(0.185, 0.098, 0.125, 0.007, 0.0030, 5, 14), s('stein')]); g.userData.griffe = { L: [0.097, -0.012, 0.004], R: [-0.097, -0.012, 0.004] }; return g; },
  // eingerolltes Pergament mit Band
  rolle: s => { const g = G([new THREE.CylinderGeometry(0.0135, 0.0135, 0.215, 20, 1, true), s('pergament'), 0, 0.02, 0], [new THREE.CylinderGeometry(0.0095, 0.0095, 0.217, 18, 1, true), s('pergament'), 0.001, 0.02, 0.001], [new THREE.TorusGeometry(0.0140, 0.0014, 6, 20), s('leder'), 0, 0.045, 0, Math.PI / 2]); g.traverse(o => { if (o.material) o.material.side = THREE.DoubleSide; }); return g; },
  // Zirkel: zwei Schenkel an einem Gelenk, Spitzen nach unten
  zirkel: s => { const g = G([new THREE.CylinderGeometry(0.0009, 0.0036, 0.120, 6), s('eisen'), 0.0135, -0.062, 0, Math.PI, 0, -0.22], [new THREE.CylinderGeometry(0.0009, 0.0036, 0.120, 6), s('eisen'), -0.0135, -0.062, 0, Math.PI, 0, 0.22], [new THREE.CylinderGeometry(0.0072, 0.0072, 0.0060, 14), s('messing'), 0, 0, 0, Math.PI / 2]); return g; },
};
BAU.stein2 = BAU.stein3 = BAU.stein;
export const DINGE = Object.keys(BAU);
export function ding(name, nah) { const b = BAU[name]; if (!b) throw new Error('Unbekanntes Ding: ' + name); const M = new Map(), g = b(n => M.get(n) || M.set(n, stoff(n, nah)).get(n)); g.name = name; return g; }
// Kleine Kulisse im Raum der Figur, passend zu den Maßen in auftritte.js: 'maurer' Mauerstück mit Steinhaufen, 'baumeister' Zeichentisch mit Riss
export function kulisse(name, nah) {
  const M = new Map(), s = n => M.get(n) || M.set(n, stoff(n, nah)).get(n), L = [], w = (() => { let a = 11; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  if (name === 'maurer') { // vier Lagen Bruchstein, oben eine Lücke für den neuen Stein, daneben Haufen und Mörteltrog
    const hoch = [0.125, 0.112, 0.120, 0.105]; let y = 0; hoch.forEach((h, k) => { let x = -0.86 + 0.1 * (k % 2); while (x < 0.90) { const b = 0.15 + 0.10 * w(); L.push([klotz(b - 0.008, h - 0.008, 0.155 + 0.012 * w(), 0.008, 0.0045, k * 17 + x * 31, 9), s('stein'), x + b / 2, y + h / 2, 0.272 + 0.006 * (w() - 0.5), 0, 0.03 * (w() - 0.5), 0]); x += b; } L.push([new THREE.BoxGeometry(1.74, h, 0.135), s('moertel'), 0.02, y + h / 2, 0.272]); y += h; });
    L.push([new THREE.BoxGeometry(0.40, 0.016, 0.13, 8, 1, 3), s('moertel'), 0.02, 0.4635, 0.272]); for (const [x, b] of [[0.215, 0.20], [0.425, 0.19], [0.63, 0.21], [-0.40, 0.17], [-0.60, 0.20]]) L.push([klotz(b, 0.092 + 0.006 * w(), 0.13, 0.008, 0.0045, x * 77, 9), s('stein'), x, 0.518, 0.272, 0, 0.05 * (w() - 0.5), 0]);
    for (const [x, y, z, b, h, t, r] of [[-0.345, 0.070, 0.125, 0.25, 0.138, 0.17, -0.6], [-0.330, 0.182, 0.120, 0.23, 0.088, 0.16, -0.85], [-0.338, 0.264, 0.128, 0.215, 0.074, 0.15, -0.66], [-0.60, 0.062, 0.10, 0.21, 0.120, 0.16, 0.4], [-0.57, 0.168, 0.09, 0.18, 0.090, 0.14, 0.9], [-0.50, 0.045, -0.10, 0.17, 0.09, 0.13, 1.2], [-0.70, 0.050, -0.10, 0.19, 0.10, 0.13, -0.3]]) L.push([klotz(b, h, t, 0.009, 0.005, x * 91 + z * 13, 9), s('stein'), x, y, z, 0, r, 0]); }
  else if (name === 'baumeister') { // Platte auf Böcken, Riss mit Steinen beschwert
    for (let i = 0; i < 4; i++) L.push([klotz(0.70, 0.018, 0.078, 0.002, 0.0008, i * 7, 16), s('holz'), 0.004 * (i % 2), 0.459, 0.185 + 0.080 * i, 0, 0.004 * (i - 1.5), 0]); for (const x of [-0.25, 0.25]) { L.push([klotz(0.035, 0.030, 0.33, 0.002, 0.0008, x * 9, 6), s('holz'), x, 0.434, 0.305]); for (const [z, r] of [[0.17, 0.12], [0.44, -0.12]]) for (const q of [-1, 1]) L.push([klotz(0.022, 0.440, 0.022, 0.002, 0.0008, z * 9 + q, 5), s('holz'), x + q * 0.030, 0.212, z, r, 0, q * 0.10]); }
    const p = new THREE.PlaneGeometry(0.46, 0.27, 40, 24).rotateX(-Math.PI / 2), P = p.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), e = Math.max(0, Math.abs(x) - 0.17) / 0.06; P.setY(i, 0.0012 + 0.010 * e * e + 0.0009 * Math.sin(x * 60) * Math.cos(z * 45)); } p.computeVertexNormals(); L.push([p, s('riss'), 0.0, 0.4690, 0.300, 0, 0.05, 0]); for (const [x, z] of [[-0.19, 0.20], [0.20, 0.395], [-0.18, 0.40]]) L.push([klotz(0.040, 0.024, 0.032, 0.008, 0.002, x * 99, 6), s('stein'), x, 0.483, z, 0, x * 9, 0]); }
  else return null; const g = G(...L); g.name = 'Kulisse ' + name; return g;
}
