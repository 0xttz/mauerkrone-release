// Warenstapel (alle Waren ausser Pferden) und die kleinen Formhelfer, die auch crops.js und land.js benutzen.
// ITEMS[ware] = { per, make(m), at(i) }: ein Stueck steht fuer `per` Einheiten, at(i) -> [x, y, z, ry] stapelt bis zu 10 Stueck.
// Lagerware fuellt 1,15 x 1,15, Speisen und Hofvorraete 0,95 x 0,95 (Speicherbretter), Waffen stehen in Staendern auf 1,15 x 1,15.
import { LAY, lin, alsBau } from '../kit.js';
import { LAY_SCALE } from '../textures.js';
import { P } from '../palette.js';
import { Vector3, Matrix4, Quaternion } from '../../../lib/three.webgpu.js';

const PI = Math.PI, UP = new Vector3(0, 1, 0);
export const V = (x, y, z) => new Vector3(x, y, z);

// ---------- Formhelfer ----------
// Ebenes Vieleck, gegen den Uhrzeigersinn von aussen. UV waagrecht/hangaufwaerts im Weltmass: Ziegel- und Bretterreihen laufen ueber Stossstellen weiter.
export function face(m, pts, o = {}) {
  const p = pts.map(q => q.isVector3 ? q : V(q[0], q[1], q[2])), n = V(0, 0, 0);
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }); n.normalize();
  const ux = Math.abs(n.y) > 0.999 ? V(1, 0, 0) : V(n.z, 0, -n.x).normalize(), uy = n.clone().cross(ux), s = 1 / (LAY_SCALE[o.lay || 0] * (o.us || 1));
  let uv = p.map(q => [q.dot(ux) * s + (o.u0 || 0), q.dot(uy) * s + (o.v0 || 0)]); if (o.rotUV) uv = uv.map(([a, b]) => [b, a]);
  const q = o.up ? n.clone().multiplyScalar(1 - o.up).addScaledVector(UP, o.up).normalize() : null; // up: Normale nach oben biegen, damit Laub und Korn weich im Licht stehen
  for (let i = 1; i < p.length - 1; i++) m.tri(p[0], p[i], p[i + 1], uv[0], uv[i], uv[i + 1], o, ...(q ? [q, q, q] : []));
  return m;
}
// Grundriss [[x, z], ...] so ordnen, dass die Deckflaeche nach oben zeigt
const upward = pts => { let a = 0; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a > 0 ? [...pts].reverse() : pts; };
// waagrechte Flaeche und Saeule ueber beliebigem Grundriss. o.in zieht die Oberkante ein (Boeschung)
export const flat = (m, pts, y, o = {}) => face(m, upward(pts).map(([x, z]) => V(x, y, z)), o);
export function prism(m, pts, y0, y1, o = {}, topO = {}) {
  const p = upward(pts), cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length, k = 1 - (o.in || 0), T = ([x, z]) => V(cx + (x - cx) * k, y1, cz + (z - cz) * k);
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]; face(m, [V(a[0], y0, a[1]), V(b[0], y0, b[1]), T(b), T(a)], o); });
  if (topO !== null) face(m, p.map(T), { ...o, ...topO }); return m;
}
// unregelmaessiger Rundling als Grundriss (Pfuetze, Fell, Beet)
export const round = (m, x, z, rx, rz, n = 9, j = 0.12, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + 2 * PI * i / n, k = 1 + (m.rnd() * 2 - 1) * j; return [x + Math.cos(a) * rx * k, z + Math.sin(a) * rz * k]; });
// Richtet +y auf eine Strecke a->b aus
export function along(m, ax, ay, az, bx, by, bz, fn) {
  const d = V(bx - ax, by - ay, bz - az), len = d.length(); if (len < 1e-5) return m;
  m.push(); m.m.multiply(new Matrix4().compose(V(ax, ay, az), new Quaternion().setFromUnitVectors(UP, d.multiplyScalar(1 / len)), V(1, 1, 1))); fn(m, len); m.pop(); return m;
}
// Stange, Ast oder Stamm zwischen zwei Punkten, r0 unten, r1 oben
export const stem = (m, ax, ay, az, bx, by, bz, r0, r1 = r0, seg = 5, o = {}) => along(m, ax, ay, az, bx, by, bz, (m, len) => m.cyl(0, 0, 0, r0, r1, len, seg, { lay: LAY.TIMBER, c: P.oakLight, skip: 't', ...o }));
// Scheibe mit Normale +y im lokalen System
export const disc = (m, y, r, seg, o = {}) => face(m, Array.from({ length: seg }, (_, i) => { const a = -2 * PI * i / seg; return V(Math.cos(a) * r, y, Math.sin(a) * r); }), o);
// Rundholz mit hellen Schnittflaechen
export const trunk = (m, ax, ay, az, bx, by, bz, r, seg = 7, o = {}) => along(m, ax, ay, az, bx, by, bz, (m, len) => { const cut = { lay: LAY.TIMBER, c: o.cut || lin('#dcb884'), ao: o.ao }; m.cyl(0, 0, 0, r, r * 0.95, len, seg, { lay: LAY.BARK, c: lin('#86633f'), skip: 't', ...o }); disc(m, len, r * 0.95, seg, cut); m.push(); m.rotX(PI); disc(m, 0, r, seg, cut); m.pop(); });
// Glatt schattierte Flaeche aus Punktreihen G[i][j]; Vierecke (i,j)(i,j+1)(i+1,j+1)(i+1,j) gegen den Uhrzeigersinn von aussen. two: beidseitig, loop: Reihen sind geschlossen
export function sheet(m, G, o = {}) {
  const R = G.length, K = G[0].length, s = 1 / LAY_SCALE[o.lay || 0], N = G.map(r => r.map(() => V(0, 0, 0)));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < K - 1; j++) { const n = G[i + 1][j + 1].clone().sub(G[i][j]).cross(G[i + 1][j].clone().sub(G[i][j + 1])); for (const [p, q] of [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) N[p][q].add(n); }
  if (o.loop) for (let i = 0; i < R; i++) { const n = N[i][0].clone().add(N[i][K - 1]); N[i][0].copy(n); N[i][K - 1].copy(n); }
  N.forEach(r => r.forEach(n => n.lengthSq() < 1e-12 ? n.set(0, 1, 0) : n.normalize()));
  const uv = G.map(r => r.map(() => [0, 0])); for (let i = 0; i < R; i++) for (let j = 0; j < K; j++) uv[i][j] = [(j ? uv[i][j - 1][0] + G[i][j].distanceTo(G[i][j - 1]) * s : 0), (i ? uv[i - 1][j][1] + G[i][j].distanceTo(G[i - 1][j]) * s : 0)];
  const w = o.rotUV ? uv.map(r => r.map(([a, b]) => [b, a])) : uv, f = o.flat;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < K - 1; j++) {
    const oo = o.col ? { ...o, ...o.col(i, j) } : o, q = [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]], T = (a, b, c, sg) => { const g = [a, b, c].map(k => q[k]), P3 = g.map(([x, y]) => G[x][y]); if (P3[0].distanceToSquared(P3[1]) < 1e-10 || P3[1].distanceToSquared(P3[2]) < 1e-10 || P3[2].distanceToSquared(P3[0]) < 1e-10) return; const nn = f ? [] : g.map(([x, y]) => sg > 0 ? N[x][y] : N[x][y].clone().negate()); m.tri(...P3, ...g.map(([x, y]) => w[x][y]), oo, ...nn); };
    T(0, 1, 2, 1); T(0, 2, 3, 1); if (o.two) { T(0, 2, 1, -1); T(0, 3, 2, -1); }
  }
  return m;
}
// Schummer von unten (dunkel) nach oben (hell) fuer kleine Einzelstuecke
export const shade = (h, lo = 0.62) => p => lo + (1 - lo) * Math.min(1, Math.max(0, p.y / h));
export const ball = (m, x, y, z, r, c, o = {}) => m.blob(x, y, z, r, { nu: 5, nv: 3, noise: 0, c, lay: LAY.PLAIN, ...o });

// ---------- Behaelter ----------
// Weidenkorb; `c` ist die Farbe des Inhalts knapp unter dem Rand
export function basket(m, x, y, z, r, h, o = {}) {
  const w = { c: o.wc || lin('#d3a563'), lay: LAY.WICKER, ao: o.ao };
  m.cyl(x, y, z, r * 0.76, r * 0.97, h, 8, { ...w, skip: 't' }); m.cyl(x, y + h - 0.02, z, r * 1.05, r * 1.02, 0.035, 8, { ...w, c: lin('#e2bc7c'), lay: LAY.PLAIN, topO: { c: o.c || lin('#4a3624'), lay: o.lay ?? LAY.PLAIN } });
  if (o.heap) m.blob(x, y + h, z, r * 0.92, { half: true, sq: o.heap, nu: 7, nv: 2, noise: 0.1, c: o.c, lay: o.lay ?? LAY.PLAIN, ao: o.ao });
  if (o.handle) for (let i = 0, k = 4, q = a => [x + Math.cos(a) * r, y + h + Math.sin(a) * r * 1.1]; i < k; i++) { const [ax, ay] = q(PI * i / k), [bx, by] = q(PI * (i + 1) / k); m.beam(ax, ay, z, bx, by, z, 0.022, { ...w, c: lin('#a07a44'), open: true }); }
  return m;
}
// bauchiges Fass, Achse +y, Mitte des Bodens im Ursprung
export function cask(m, x, y, z, r, h, o = {}) {
  const w = { c: o.c || lin('#9a6a3c'), lay: LAY.PLANKS, ao: o.ao }, i = { c: o.hoop || lin('#4c4e57'), lay: LAY.METAL, ao: o.ao, skip: 't' }, n = o.seg || 8, e = r * 0.82, R = t => e + (r - e) * (1 - (2 * t - 1) ** 2);
  m.cyl(x, y, z, e, r, h * 0.5, n, { ...w, skip: 't' }); m.cyl(x, y + h * 0.5, z, r, e, h * 0.5, n, { ...w, topO: { c: o.head || lin('#c99a5e'), lay: LAY.PLANKS, ...o.topO } });
  for (const [a, b] of o.hoops || [[0.06, 0.13], [0.27, 0.34], [0.66, 0.73], [0.87, 0.94]]) m.cyl(x, y + h * a, z, R(a) + 0.007, R(b) + 0.007, h * (b - a), n, i);
  return m;
}
// liegendes Fass, Laengsachse z, liegt auf y = 0 auf
export const keg = (m, x, y, z, r, len, o = {}) => m.at(x, y + r, z, 0, m => { const head = { c: o.head || lin('#cda064'), lay: LAY.PLANKS, ao: o.ao }; m.rotX(PI / 2); cask(m, 0, -len / 2, 0, r, len, o); m.push(); m.rotX(PI); disc(m, len / 2, r * 0.82, o.seg || 8, head); m.pop(); });
// Lattenkiste ohne Deckel: Brettwaende, dunkler Einblick in Hoehe `fill`
export function bin(m, x, y, z, w, h, d, o = {}) {
  const c = { c: o.c || lin('#b48a56'), lay: LAY.PLANKS, rotUV: true, ao: o.ao }, t = 0.03;
  for (const s of [-1, 1]) { m.box(x, y, z + s * (d / 2 - t / 2), w, h, t, c); m.box(x + s * (w / 2 - t / 2), y, z, t, h, d - 2 * t, c); }
  m.quad(V(x - w / 2 + t, y + h * (o.fill ?? 0.7), z + d / 2 - t), V(x + w / 2 - t, y + h * (o.fill ?? 0.7), z + d / 2 - t), V(x + w / 2 - t, y + h * (o.fill ?? 0.7), z - d / 2 + t), V(x - w / 2 + t, y + h * (o.fill ?? 0.7), z - d / 2 + t), { c: o.in || lin('#4a3624'), ao: 0.8, lay: o.lay ?? LAY.PLAIN }); return m;
}
// liegender zugebundener Sack, Laenge entlang x
export function sackFlat(m, x, y, z, l, w, h, o = {}) {
  const c = { c: o.c || lin('#ece2cc'), lay: LAY.CLOTH, ao: o.ao };
  m.push(); m.move(x, y + h / 2, z); m.scale(l / 2, h / 2, w / 2); m.rotZ(-PI / 2); m.blob(0, 0, 0, 1, { ...c, nu: 8, nv: 6, noise: 0.06 }); m.pop();
  stem(m, x + l * 0.44, y + h * 0.5, z, x + l * 0.62, y + h * 0.52, z, w * 0.1, w * 0.2, 5, { ...c, skip: '' }); m.box(x + l * 0.49, y + h * 0.36, z, 0.025, h * 0.3, w * 0.28, { c: lin('#8a5a36'), ao: o.ao }); return m;
}
// stehender Sack mit Zipfeln
export function sackUp(m, x, y, z, r, h, o = {}) {
  const c = { c: o.c || lin('#d6c094'), lay: LAY.CLOTH, ao: o.ao };
  m.cyl(x, y, z, r * 0.9, r, h * 0.45, 8, { ...c, skip: 't' }); m.cyl(x, y + h * 0.45, z, r, r * 0.34, h * 0.4, 8, { ...c, skip: 't' }); m.cyl(x, y + h * 0.84, z, r * 0.3, r * 0.52, h * 0.18, 7, c); m.cyl(x, y + h * 0.8, z, r * 0.38, r * 0.38, 0.025, 7, { c: lin('#8a5a36'), ao: o.ao, skip: 't' }); return m;
}
// Aehre, Zapfen, Speerspitze: Doppelkegel entlang einer Strecke
export const spindle = (m, ax, ay, az, bx, by, bz, r, k = 0.35, seg = 3, o = {}) => along(m, ax, ay, az, bx, by, bz, (m, len) => { const R = Array.from({ length: seg }, (_, i) => { const a = 2 * PI * i / seg; return V(Math.cos(a) * r, len * k, Math.sin(a) * r); }), a = V(0, 0, 0), b = V(0, len, 0); for (let i = 0; i < seg; i++) { const p = R[i], q = R[(i + 1) % seg]; if (!o.noBase) face(m, [a, p, q], o); face(m, [q, p, b], o); } });
// Kaeselaib; cut > 0 schneidet eine Ecke heraus und zeigt den hellen Teig
export function cheese(m, x, y, z, r, h, o = {}) {
  const c = { c: o.c || lin('#e3b044'), lay: LAY.PLAIN, ao: o.ao, topO: { c: o.top || lin('#eec565') } }, cut = o.cut || 0, a0 = o.a0 || 0, pale = { c: lin('#f7e6a8'), lay: LAY.PLAIN, ao: o.ao };
  m.cyl(x, y, z, r, r * 0.97, h, 12, { ...c, a0: a0 + cut, a1: a0 + 2 * PI });
  if (cut) for (const [a, s] of [[a0 + cut, 1], [a0, -1]]) { const p = V(x, y, z), q = V(x + Math.cos(a) * r, y, z + Math.sin(a) * r), t = V(x + Math.cos(a) * r * 0.97, y + h, z + Math.sin(a) * r * 0.97), u = V(x, y + h, z); face(m, s < 0 ? [p, q, t, u] : [q, p, u, t], pale); }
  return m;
}
// Fisch, Laenge entlang x, Kopf bei +x
export function fish(m, x, y, z, len, ry = 0, o = {}) {
  const c = { c: o.c || lin('#8fb0c4'), lay: LAY.PLAIN, ao: o.ao };
  m.at(x, y, z, ry, m => {
    m.push(); m.move(len * 0.06, 0, 0); m.scale(len * 0.44, len * 0.13, len * 0.16); m.rotZ(-PI / 2); m.blob(0, 0, 0, 1, { ...c, nu: 6, nv: 5, noise: 0 }); m.pop();
    m.box(len * 0.08, len * 0.1, 0, len * 0.42, len * 0.05, len * 0.05, { ...c, c: c.c.map(v => v * 0.62), taper: len * 0.02 }); // dunkler Ruecken
    const t = [V(-len * 0.3, len * 0.02, 0), V(-len * 0.52, len * 0.03, len * 0.13), V(-len * 0.45, len * 0.02, 0), V(-len * 0.52, len * 0.03, -len * 0.13)]; face(m, t, c); face(m, [...t].reverse(), c);
    for (const k of [-1, 1]) m.box(len * 0.36, len * 0.035, k * len * 0.085, len * 0.05, len * 0.05, len * 0.02, { c: lin('#1f2328') });
  }); return m;
}
// runder Brotlaib mit Kreuzschnitt
export function loaf(m, x, y, z, r, o = {}) {
  m.blob(x, y, z, r, { half: true, sq: 0.72, nu: 8, nv: 3, noise: 0.05, c: o.c || lin('#c9853f'), lay: LAY.PLAIN, ao: o.ao });
  const k = { c: lin('#f0d49a'), lay: LAY.PLAIN, tw: r * 0.16, open: true, ao: o.ao }; for (const a of [0.4, 0.4 + PI / 2]) { const cx = Math.cos(a) * r * 0.62, cz = Math.sin(a) * r * 0.62; m.beam(x - cx, y + r * 0.56, z - cz, x, y + r * 0.72, z, 0.014, k); m.beam(x, y + r * 0.72, z, x + cx, y + r * 0.56, z + cz, 0.014, k); } return m;
}
// Schinken mit Knochen, Laenge entlang x
export function ham(m, x, y, z, len, ry = 0, o = {}) {
  const c = { c: o.c || lin('#b4574a'), lay: LAY.PLAIN, ao: o.ao, skip: 't' };
  m.at(x, y, z, ry, m => { m.scale(1, 0.8, 1); along(m, -len * 0.42, 0, 0, len * 0.5, 0.02, 0, (m, l) => { m.cyl(0, 0, 0, len * 0.12, len * 0.26, l * 0.3, 7, c); m.cyl(0, l * 0.3, 0, len * 0.26, len * 0.2, l * 0.35, 7, c); m.cyl(0, l * 0.65, 0, len * 0.2, len * 0.075, l * 0.3, 7, { ...c, c: o.rind || lin('#c98a5a') }); m.push(); m.rotX(PI); disc(m, 0, len * 0.12, 7, { c: lin('#f0cdb0'), ao: o.ao }); m.pop(); }); stem(m, len * 0.42, 0.01, 0, len * 0.66, 0.02, 0, len * 0.045, len * 0.05, 5, { c: lin('#efe6d2'), lay: LAY.PLAIN, skip: '', ao: o.ao }); }); return m;
}
// Getreidegarbe, stehend, mit Band
export function sheaf(m, x, y, z, h, o = {}) {
  const s = o.c || lin('#d6ab4a'), e = o.e || lin('#efca68'), r = h * (o.r || 0.3), c = { c: s, lay: LAY.THATCH, ao: o.ao, skip: 't' };
  m.cyl(x, y, z, r, r * 0.52, h * 0.46, 8, c); m.cyl(x, y + h * 0.46, z, r * 0.52, r * 0.98, h * 0.36, 8, { ...c, skip: '', topO: { c: e.map(v => v * 0.72), lay: LAY.STRAW } }); m.cyl(x, y + h * 0.42, z, r * 0.6, r * 0.6, h * 0.07, 7, { c: lin('#a9572f'), ao: o.ao, skip: 't', lay: LAY.CLOTH });
  for (let i = 0; i < 8; i++) { const a = i * 2.4, k = i ? r * (0.45 + 0.5 * ((i * 0.37) % 1)) : 0, dx = Math.cos(a), dz = Math.sin(a); spindle(m, x + dx * k * 0.85, y + h * 0.74, z + dz * k * 0.85, x + dx * k * 1.35, y + h * (1.02 - 0.05 * (i % 3)), z + dz * k * 1.35, r * 0.2, 0.42, 3, { c: e, noBase: true, ao: o.ao }); }
  return m;
}

// ---------- Stapelmuster ----------
const RY = [0.3, 2.1, 4.4, 1.2, 5.3, 3.3, 0.9, 2.8, 4.9, 1.7];
const grid = (s, h) => i => i < 9 ? [(i % 3 - 1) * s, 0, (Math.floor(i / 3) - 1) * s, RY[i]] : [0, h, 0, RY[9]];                       // 3 x 3 stehend, das zehnte obenauf
const grid0 = (s, h) => i => { const p = grid(s, h)(i); p[3] = (i % 2) * PI / 2; return p; };                                             // wie grid, aber rechtwinklig ausgerichtet
const layers = (s, h) => i => { const L = Math.min(2, i >> 2), k = i - L * 4; return L < 2 ? [(k % 2 - 0.5) * 2 * s, L * h, ((k >> 1) - 0.5) * 2 * s, L ? PI / 2 : 0] : [0, 2 * h, (k - 0.5) * 2 * s, 0]; }; // 4 + 4 + 2
const racks = (sx, sz) => i => [(i % 2 - 0.5) * 2 * sx, 0, ((i >> 1) - 2) * sz, 0];                                                       // 2 Spalten, 5 Reihen Staender
// Die oberen Fässer liegen auf den achteckigen Reifen der unteren. h ist der Abstand der Achsen in der Höhe.
const pile = (r, len, h) => i => i < 6 ? [(i % 3 - 1) * r * 2.08, 0, (i < 3 ? -1 : 1) * len / 2, 0] : [(i % 2 - 0.5) * r * 2.08, h, (i < 8 ? -1 : 1) * len / 2, 0]; // liegende Faesser, zwei Reihen 3 + 2

// ---------- Waffenstaender ----------
const STEEL = lin('#b4bdc9'), SHAFT = lin('#a87b48'), ASH = lin('#c29a62');
const rack = (m, w, h, ao) => { const t = { c: lin('#6b4a30'), ao }; for (const s of [-1, 1]) { m.box(s * w / 2, 0, 0, 0.045, h, 0.045, { ...t, lay: LAY.TIMBER }); m.box(s * w / 2, 0, 0, 0.05, 0.035, 0.2, { ...t, lay: LAY.TIMBER }); } m.beam(-w / 2, h * 0.93, 0, w / 2, h * 0.93, 0, 0.035, { ...t, open: true }); m.beam(-w / 2, h * 0.3, 0, w / 2, h * 0.3, 0, 0.035, { ...t, open: true }); };
const torso = (m, c, lay, ao, o = {}) => { // Ruestung auf einem Kreuzstaender: Ringe [y, rx, rz] vom Saum bis zum Hals
  const wood = { c: lin('#6b4a30'), ao }; m.box(0, 0, 0, 0.24, 0.03, 0.05, wood); m.box(0, 0, 0, 0.05, 0.03, 0.2, wood); m.beam(0, 0, 0, 0, 0.3, 0, 0.04, { ...wood, open: true });
  const n = 9, R = o.rings || [[0.2, 0.15, 0.1], [0.36, 0.108, 0.072], [0.5, 0.145, 0.095], [0.585, 0.15, 0.08], [0.63, 0.1, 0.062], [0.655, 0.058, 0.05]];
  sheet(m, R.map(([y, a, b]) => Array.from({ length: n + 1 }, (_, i) => { const t = -2 * PI * (i % n) / n; return V(Math.cos(t) * a, y, Math.sin(t) * b); })), { c, lay, ao, loop: true });
  const [ty, ta, tb] = R[R.length - 1], hole = Array.from({ length: n }, (_, i) => { const t = -2 * PI * i / n; return V(Math.cos(t) * ta, ty, Math.sin(t) * tb); }); face(m, hole, { c: lin('#2a2320') });
  m.push(); m.scale(1, 1, 0.67); m.cyl(0, 0.345, 0, 0.118, 0.118, 0.035, 9, { c: o.belt || lin('#4a2f1c'), ao, skip: 't' }); m.pop();
  for (const s of [-1, 1]) stem(m, s * 0.115, 0.585, 0, s * 0.185, o.sleeve || 0.47, 0, 0.05, 0.052, 6, { c, lay, ao, skip: '' });
};

const beamHeight = 0.14, blockHeight = 0.22;
const placeBlocks = layers(0.275, blockHeight);
function timberPair(m, ao) {
  for (const [z, length, halfWidth, chip, color] of [[-0.09, 1.12, 0.077, 0.049, '#a37c54'], [0.09, 1.02, 0.072, 0.032, '#806143']]) {
    m.at(0, 0, z, z < 0 ? PI : 0, m => {
      // A waney edge narrows to nothing at the far end. Leave the underside open at the bearing plane.
      const x = length / 2, h = beamHeight, w = halfWidth;
      const a = V(-x, 0, -w), b = V(-x, 0, w), c = V(-x, h, w), d = V(-x, h, -w);
      const e = V(x, 0, -w), f = V(x, 0, w), g = V(x, h - chip, w), j = V(x, h, w - chip), k = V(x, h, -w);
      const side = { c: lin(color), lay: LAY.TIMBER, ao }, end = { c: lin('#cca777'), lay: LAY.PLAIN, us: 0.2, ao };
      m.quad(a, d, k, e, side);
      m.quad(d, c, j, k, side);
      m.quad(c, b, f, g, side);
      m.tri3(g, j, c, { ...side, c: lin('#745942') });
      face(m, [a, b, c, d], end);
      face(m, [e, k, j, g, f], end);
    });
  }
}

function stonePair(m, ao) {
  for (const [z, width, color, cuts] of [
    [-0.134, 0.52, '#c4bcae', [0.018, 0.052, 0.026, 0.012]],
    [0.134, 0.485, '#9d9c97', [0.043, 0.014, 0.021, 0.037]],
  ]) {
    const base = [], shoulder = [], top = [], stone = { c: lin(color), lay: LAY.PLAIN, ao, us: 0.48 };
    for (const [i, [sx, sz]] of [[-1, 1], [1, 1], [1, -1], [-1, -1]].entries()) {
      const x = sx * width / 2, depth = sz * 0.121, cut = cuts[i];
      base.push(V(x, 0, z + depth));
      // Vary the slope of each chipped edge while keeping the top level.
      const rise = cuts[(i + 1) % 4];
      shoulder.push(V(x - sx * rise * 0.3, blockHeight - rise, z + depth));
      top.push(V(x - sx * (cut + rise * 0.3), blockHeight, z + depth - sz * cut));
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.quad(base[i], base[j], shoulder[j], shoulder[i], stone);
      m.quad(shoulder[i], shoulder[j], top[j], top[i], stone);
    }
    face(m, top, stone);
  }
}

const item = (per, h, at, make) => ({ per, at, h, make: m => { m.groundAO = false; make(m, shade(h)); } });
export const ITEMS = alsBau({
  // ----- Lagerplatz (je Platz 40 = 10 Stueck zu 4) -----
  wood: item(4, beamHeight, i => {
    const layer = Math.floor(i / 3), offset = i === 9 ? 0 : (i % 3 - 1) * 0.37;
    const shift = (i % 3 - 1) * 0.014, yaw = layer % 2 * PI / 2 + (i % 2) * PI;
    return layer % 2 ? [offset, layer * beamHeight, shift, yaw] : [shift, layer * beamHeight, offset, yaw];
  }, timberPair),
  stone: item(4, blockHeight, i => {
    const p = placeBlocks(i);
    if (i % 3 === 1) p[3] += PI;
    return p;
  }, stonePair),
  iron: item(4, 0.26, layers(0.265, 0.197), (m, ao) => { const c = { lay: LAY.METAL, taper: 0.022, ao }; for (let i = 0; i < 4; i++) m.box(0, 0, (i - 1.5) * 0.125, 0.5, 0.098, 0.115, { ...c, c: lin(i % 2 ? '#8391a8' : '#6f7d94') }); for (let i = 0; i < 4; i++) m.box((i - 1.5) * 0.125, 0.099, 0, 0.115, 0.098, 0.5, { ...c, c: lin(i % 2 ? '#99a7bd' : '#8290a7') }); }),
  pitch: item(4, 0.42, grid(0.375, 0.4), (m, ao) => { // Pechfass mit schwarzem Spiegel und Nasen
    const k = { c: lin('#17161c'), lay: LAY.METAL, ao }; cask(m, 0, 0, 0, 0.175, 0.4, { c: lin('#7d5c40'), ao, hoops: [[0.1, 0.18], [0.8, 0.88]], topO: k }); m.cyl(0, 0.385, 0, 0.158, 0.135, 0.03, 8, k);
    for (const [a, l] of [[0.4, 0.17], [2.3, 0.11], [4.2, 0.2]]) m.at(0, 0, 0, a, m => m.box(0, 0.4 - l, 0.158, 0.05, l, 0.03, { ...k, taper: 0.006 }));
  }),
  wheat: item(4, 0.5, grid(0.375, 0.34), (m, ao) => sheaf(m, 0, 0, 0, 0.6, { ao, r: 0.3 })),
  flour: item(4, 0.24, i => i < 6 ? [(i % 2 - 0.5) * 0.55, 0, (Math.floor(i / 2) - 1) * 0.37, i % 2 ? 0 : PI] : [((i - 6) % 2 - 0.5) * 0.5, 0.179, (Math.floor((i - 6) / 2) - 0.5) * 0.4, i % 2 ? 0.12 : PI - 0.1], (m, ao) => sackFlat(m, -0.03, -0.004, 0, 0.5, 0.36, 0.22, { ao, c: lin('#f1e9d6') })),
  hops: item(4, 0.42, grid(0.375, 0.36), (m, ao) => { basket(m, 0, 0, 0, 0.185, 0.3, { c: lin('#7f9f3f'), lay: LAY.LEAF, heap: 0.62, ao }); for (const [a, r, y] of [[0.3, 0.11, 0.37], [1.7, 0.12, 0.35], [3.1, 0.1, 0.38], [4.3, 0.12, 0.35], [5.4, 0.08, 0.41]]) spindle(m, Math.cos(a) * r * 0.7, y - 0.03, Math.sin(a) * r * 0.7, Math.cos(a) * r * 1.5, y + 0.05, Math.sin(a) * r * 1.5, 0.042, 0.4, 4, { c: lin('#bdd476'), ao }); }),
  ale: item(4, 0.36, pile(0.182, 0.55, 0.2889), (m, ao) => { keg(m, 0, 0, 0, 0.18, 0.5, { ao, c: lin('#a8703c'), head: lin('#f0c88c') }); m.cyl(0, 0.35, 0, 0.022, 0.018, 0.035, 5, { c: lin('#e4cfa0'), ao }); }),
  hide: item(4, 0.16, layers(0.27, 0.116), (m, ao) => { // Lage Haeute mit Beinlappen, die oberste gescheckt
    const H = (y, c, sx, sz) => prism(m, [[0.3, 0.06], [0.22, 0.13], [0.27, 0.25], [0.17, 0.26], [0.1, 0.15], [-0.09, 0.15], [-0.17, 0.26], [-0.27, 0.23], [-0.2, 0.11], [-0.27, 0.03], [-0.27, -0.04], [-0.2, -0.12], [-0.26, -0.24], [-0.16, -0.26], [-0.09, -0.15], [0.1, -0.15], [0.17, -0.26], [0.27, -0.25], [0.22, -0.13], [0.3, -0.06]].map(([x, z]) => [x * sx, z * sz]), y, y + 0.038, { c: lin(c), lay: LAY.CLOTH, ao }, null);
    const top = (y, c, sx, sz) => { for (const P of [[[0.3, 0.06], [0.22, 0.13], [0.1, 0.15], [-0.09, 0.15], [-0.2, 0.11], [-0.27, 0.03], [-0.27, -0.04], [-0.2, -0.12], [-0.09, -0.15], [0.1, -0.15], [0.22, -0.13], [0.3, -0.06]], [[0.22, 0.13], [0.27, 0.25], [0.17, 0.26], [0.1, 0.15]], [[-0.09, 0.15], [-0.17, 0.26], [-0.27, 0.23], [-0.2, 0.11]], [[-0.2, -0.12], [-0.26, -0.24], [-0.16, -0.26], [-0.09, -0.15]], [[0.1, -0.15], [0.17, -0.26], [0.27, -0.25], [0.22, -0.13]]]) flat(m, P.map(([x, z]) => [x * sx, z * sz]), y, { c: lin(c), lay: LAY.CLOTH, ao }); };
    H(0, '#5d3f2b', 0.98, 1); top(0.038, '#5d3f2b', 0.98, 1); H(0.039, '#d8c29c', -0.94, 0.97); top(0.077, '#d8c29c', 0.94, 0.97); H(0.078, '#94643d', 0.92, 0.94); top(0.116, '#a06f45', 0.92, 0.94);
    for (const [x, z, r] of [[-0.12, 0.05, 0.075], [0.09, -0.07, 0.06], [0.16, 0.06, 0.045]]) flat(m, round(m, x, z, r, r * 0.8, 6, 0.2), 0.119, { c: lin('#efe4cd'), lay: LAY.CLOTH, ao });
  }),
  wool: item(4, 0.36, grid(0.375, 0.31), (m, ao) => { m.blob(0, 0.17, 0, 0.205, { c: lin('#fff8e8'), lay: LAY.LEAF, nu: 8, nv: 6, noise: 0.14, sq: 0.86, ao }); for (const a of [0.4, 0.4 + PI / 2]) m.at(0, 0, 0, a, m => { for (let i = 0; i < 5; i++) { const p = PI * i / 5, q = PI * (i + 1) / 5; m.beam(Math.cos(p) * 0.2, 0.17 + Math.sin(p) * 0.178, 0, Math.cos(q) * 0.2, 0.17 + Math.sin(q) * 0.178, 0, 0.017, { c: lin('#b98a55'), open: true, ao }); } }); }),
  robe: item(4, 0.3, grid0(0.375, 0.27), (m, ao) => { // gefaltete Gewaender, oberstes mit Halsausschnitt und Goldborte
    [['#b5343d', 0, 0.335], ['#2f66ad', 0.088, 0.325], ['#dba93b', 0.176, 0.315]].forEach(([c, y, w]) => { const k = { c: lin(c), lay: LAY.CLOTH, ao }; m.box(0, y, 0, w - 0.02, 0.018, 0.275, k); m.box(0, y + 0.016, 0, w, 0.05, 0.29, { ...k, taper: 0.004 }); m.box(0, y + 0.066, 0, w - 0.008, 0.02, 0.282, { ...k, taper: 0.03 }); });
    flat(m, [[-0.05, 0.11], [0.05, 0.11], [0.02, 0.02], [-0.02, 0.02]], 0.266, { c: lin('#6b2230'), ao }); for (const s of [-1, 1]) m.beam(s * 0.055, 0.266, 0.115, s * 0.02, 0.266, 0.01, 0.016, { c: lin('#fff0c0'), open: true, ao }); m.beam(-0.13, 0.262, -0.09, 0.13, 0.262, -0.09, 0.02, { c: lin('#a8323a'), open: true, ao });
  }),
  wax: item(4, 0.24, grid0(0.375, 0.22), (m, ao) => { const w = { lay: LAY.PLAIN, ao, flat: true }; m.cyl(0, 0, 0, 0.18, 0.165, 0.11, 6, { ...w, c: lin('#e09a1f'), topO: { c: lin('#f5bd3f') } }); m.at(0.01, 0.11, 0.005, 0.5, m => m.cyl(0, 0, 0, 0.172, 0.155, 0.11, 6, { ...w, c: lin('#f0b02c'), topO: { c: lin('#ffd566') } })); }), // sechseckig gegossene Wachskuchen
  candle: item(4, 0.34, grid0(0.375, 0.33), (m, ao) => { bin(m, 0, 0, 0, 0.33, 0.17, 0.33, { ao, fill: 0.8 }); for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 0.088, z = (Math.floor(i / 3) - 1) * 0.088, h = 0.17 + 0.03 * ((i * 5) % 3); m.box(x, 0.13, z, 0.05, h, 0.05, { c: lin('#fffbe6'), ao: 1, taper: 0.004 }); m.beam(x, 0.13 + h, z, x + 0.006, 0.165 + h, z, 0.012, { c: lin('#3a2f28'), ao, open: true }); } }),
  grape: item(4, 0.36, grid(0.375, 0.3), (m, ao) => { m.cyl(0, 0, 0, 0.15, 0.182, 0.2, 9, { c: lin('#a9764a'), lay: LAY.PLANKS, ao, topO: { c: lin('#4a2459') } }); m.cyl(0, 0.05, 0, 0.166, 0.17, 0.03, 9, { c: P.iron, lay: LAY.METAL, ao, skip: 't' }); m.blob(0, 0.19, 0, 0.165, { half: true, sq: 0.7, nu: 7, nv: 2, c: lin('#5d2f72'), ao }); [[0.2, 0.1, 0.27], [1.5, 0.11, 0.26], [2.8, 0.1, 0.27], [4.0, 0.12, 0.25], [5.2, 0.09, 0.28], [0, 0, 0.31]].forEach(([a, r, y], i) => ball(m, Math.cos(a) * r, y, Math.sin(a) * r, 0.052, lin(['#7c4391', '#6a3580', '#8c52a0'][i % 3]), { ao })); for (const a of [0.9, 3.5]) { const x = Math.cos(a) * 0.1, z = Math.sin(a) * 0.1; flat(m, round(m, x, z, 0.08, 0.06, 5, 0.15), 0.315, { c: P.leaf, lay: LAY.LEAF }); } }),
  // ----- Kornspeicher (0,95 x 0,95, je Platz 50 = 10 Stueck zu 5) -----
  apple: item(5, 0.3, grid(0.312, 0.25), (m, ao) => { basket(m, 0, 0, 0, 0.158, 0.185, { c: lin('#a52a22'), heap: 0.5, ao }); [[0.2, 0.1, 0.225, '#d23b2c'], [1.4, 0.1, 0.23, '#d8a83a'], [2.7, 0.1, 0.225, '#c92f27'], [3.9, 0.1, 0.23, '#dc4a33'], [5.1, 0.1, 0.225, '#b9c04a'], [0, 0, 0.262, '#d63a2a']].forEach(([a, r, y, c]) => ball(m, Math.cos(a) * r, y, Math.sin(a) * r, 0.053, lin(c), { ao })); }),
  cabbage: item(5, 0.3, grid0(0.312, 0.24), (m, ao) => { bin(m, 0, 0, 0, 0.3, 0.13, 0.3, { ao }); [[-0.07, 0.15, -0.065], [0.07, 0.15, -0.055], [-0.055, 0.15, 0.07], [0.078, 0.155, 0.075], [0.005, 0.235, 0.005]].forEach(([x, y, z], i) => { m.blob(x, y, z, 0.082, { c: lin(['#93bd5e', '#a9cd72', '#84b152', '#9cc466', '#b8d986'][i]), lay: LAY.PLAIN, nu: 6, nv: 4, noise: 0.08, ao }); }); }),
  cheese: item(5, 0.26, layers(0.235, 0.218), (m, ao) => { cheese(m, 0, 0, 0, 0.222, 0.108, { ao, c: lin('#cf9330'), top: lin('#e6b44c') }); cheese(m, 0.006, 0.11, -0.004, 0.214, 0.108, { ao, c: lin('#e2ac3e'), top: lin('#f2cd6c'), cut: 0.9, a0: 0.3 }); }),
  meat: item(5, 0.24, layers(0.235, 0.17), (m, ao) => { m.box(0, 0, 0, 0.44, 0.03, 0.42, { c: lin('#b48a56'), lay: LAY.PLANKS, ao }); ham(m, -0.02, 0.105, -0.1, 0.33, 0.12, { ao }); ham(m, 0.03, 0.105, 0.09, 0.31, PI - 0.1, { ao, c: lin('#c4685a') }); }),
  fish: item(5, 0.16, layers(0.235, 0.135), (m, ao) => { m.box(0, 0, 0, 0.43, 0.06, 0.4, { c: lin('#c99e62'), lay: LAY.WICKER, taper: -0.02, ao, topO: { c: lin('#7d5f3a') } }); [[-0.02, -0.135, 0.06, '#a9cbe0'], [0.025, -0.045, PI - 0.05, '#86aec6'], [-0.02, 0.045, 0.04, '#bcd8e6'], [0.02, 0.135, PI + 0.06, '#94b9cf']].forEach(([x, z, a, c]) => fish(m, x, 0.095, z, 0.42, a, { ao, c: lin(c) })); }),
  bread: item(5, 0.3, grid(0.312, 0.22), (m, ao) => { basket(m, 0, 0, 0, 0.158, 0.12, { c: lin('#7a5230'), ao }); for (const [x, z, y, c] of [[-0.065, -0.045, 0.115, '#c47f3a'], [0.072, -0.03, 0.118, '#d39449'], [-0.005, 0.075, 0.115, '#b87232'], [0.005, 0.0, 0.18, '#d79a50']]) loaf(m, x, y, z, 0.092, { c: lin(c), ao }); }),
  // ----- Hofkueche (0,95 x 0,95) -----
  honey: item(2, 0.3, grid(0.312, 0.26), (m, ao) => { const g = { c: lin('#c9803a'), lay: LAY.PLAIN, ao, skip: 't' }; m.cyl(0, 0, 0, 0.09, 0.145, 0.12, 9, g); m.cyl(0, 0.12, 0, 0.145, 0.1, 0.1, 9, g); m.cyl(0, 0.075, 0, 0.133, 0.15, 0.05, 9, { ...g, c: lin('#f0b53a') }); m.cyl(0, 0.215, 0, 0.125, 0.108, 0.045, 9, { c: lin('#f2e7cb'), lay: LAY.CLOTH, ao }); m.cyl(0, 0.205, 0, 0.115, 0.115, 0.02, 8, { c: lin('#a8323a'), ao, skip: 't' }); }),
  venison: item(2, 0.26, layers(0.235, 0.2), (m, ao) => { m.box(0, 0, 0, 0.45, 0.03, 0.42, { c: lin('#8a6238'), lay: LAY.PLANKS, ao }); ham(m, -0.03, 0.12, -0.05, 0.42, 0.25, { ao, c: lin('#8e2f30'), rind: lin('#a5483c') }); for (let i = 0; i < 4; i++) m.beam(-0.13 + i * 0.075, 0.035, 0.17, -0.11 + i * 0.075, 0.13, 0.1, 0.026, { c: lin('#efe3cc'), ao, open: true }); m.box(-0.02, 0.03, 0.14, 0.32, 0.05, 0.09, { c: lin('#7d2a2c'), ao, taper: 0.01 }); for (const [x, z] of [[0.16, 0.13], [0.19, 0.08], [-0.19, 0.14]]) m.blob(x, 0.05, z, 0.04, { c: P.leaf, lay: LAY.LEAF, nu: 5, nv: 3, ao }); }),
  wine: item(2, 0.32, pile(0.152, 0.46, 0.2429), (m, ao) => { keg(m, 0, 0, 0, 0.15, 0.42, { ao, c: lin('#8a4f3a'), head: lin('#7e2440'), hoop: lin('#c9a04a') }); m.box(0, 0.05, 0.215, 0.03, 0.035, 0.05, { c: lin('#e0c187'), ao }); }),
  // ----- Ruestkammer (Staender, 1,15 x 1,15) -----
  bow: item(2, 0.7, racks(0.29, 0.225), (m, ao) => { rack(m, 0.46, 0.62, ao); for (const x of [-0.11, 0.11]) { const n = 6, Q = i => { const t = i / n * 2 - 1; return [x + 0.1 * (1 - t * t) - 0.06, 0.5 + t * 0.46, 0.045]; }; for (let i = 0; i < n; i++) stem(m, ...Q(i), ...Q(i + 1), i < n / 2 ? 0.01 + i * 0.004 : 0.022 - (i - n / 2) * 0.004, i + 1 < n / 2 ? 0.014 + i * 0.004 : 0.018 - (i - n / 2) * 0.004, 4, { c: lin('#b9763a'), ao }); m.beam(...Q(0), ...Q(n), 0.008, { c: lin('#f2ead6'), ao, open: true }); } }),
  xbow: item(2, 0.6, racks(0.29, 0.225), (m, ao) => { rack(m, 0.5, 0.56, ao); for (const x of [-0.125, 0.125]) { m.beam(x, 0.06, 0.05, x, 0.66, 0.05, 0.045, { c: SHAFT, ao }); for (const s of [-1, 1]) m.beam(x, 0.6, 0.07, x + s * 0.115, 0.52, 0.07, 0.028, { c: lin('#7d8896'), lay: LAY.METAL, ao }); m.beam(x - 0.115, 0.52, 0.07, x + 0.115, 0.52, 0.07, 0.009, { c: lin('#f2ead6'), ao, open: true }); m.box(x, 0.66, 0.05, 0.06, 0.06, 0.018, { c: STEEL, lay: LAY.METAL, ao }); } }),
  spear: item(3, 1.1, racks(0.29, 0.225), (m, ao) => { rack(m, 0.46, 0.6, ao); [-0.14, 0, 0.14].forEach((x, i) => { stem(m, x, 0.02, 0.045, x + 0.01, 1.08, 0.03, 0.014, 0.012, 4, { c: ASH, ao }); spindle(m, x + 0.01, 1.05, 0.03, x + 0.012, 1.28 + 0.02 * i, 0.028, 0.034, 0.32, 4, { c: STEEL, lay: LAY.METAL, ao }); m.box(x + 0.01, 1.02, 0.03, 0.034, 0.05, 0.034, { c: lin('#a8323a'), ao }); }); }),
  pike: item(2, 1.7, racks(0.29, 0.225), (m, ao) => { rack(m, 0.4, 0.72, ao); [-0.1, 0.1].forEach((x, i) => { stem(m, x, 0.02, 0.045, x + 0.01, 1.86, 0.02, 0.016, 0.012, 4, { c: SHAFT, ao }); spindle(m, x + 0.01, 1.82, 0.02, x + 0.012, 2.14 - 0.03 * i, 0.016, 0.03, 0.25, 4, { c: STEEL, lay: LAY.METAL, ao }); m.beam(x - 0.045, 1.84, 0.02, x + 0.065, 1.84, 0.02, 0.022, { c: STEEL, lay: LAY.METAL, ao }); }); }),
  mace: item(2, 0.6, racks(0.29, 0.225), (m, ao) => { rack(m, 0.44, 0.44, ao); for (const x of [-0.13, 0, 0.13]) { stem(m, x, 0.08, 0.045, x, 0.52, 0.045, 0.014, 0.014, 5, { c: SHAFT, ao }); m.cyl(x, 0.5, 0.045, 0.024, 0.05, 0.05, 6, { c: STEEL, lay: LAY.METAL, ao, skip: 't' }); m.cyl(x, 0.55, 0.045, 0.05, 0.022, 0.06, 6, { c: STEEL, lay: LAY.METAL, ao }); for (const a of [0, PI / 2]) m.at(x, 0.545, 0.045, a, m => m.beam(-0.07, 0, 0, 0.07, 0, 0, 0.022, { c: lin('#d5dbe3'), lay: LAY.METAL, ao })); } }),
  sword: item(2, 0.7, racks(0.29, 0.225), (m, ao) => { rack(m, 0.46, 0.5, ao); for (const x of [-0.14, 0, 0.14]) { m.box(x, 0.05, 0.045, 0.042, 0.47, 0.014, { c: lin('#cdd5de'), lay: LAY.METAL, ao }); m.beam(x - 0.07, 0.53, 0.045, x + 0.07, 0.53, 0.045, 0.024, { c: lin('#d2a548'), lay: LAY.METAL, ao }); m.box(x, 0.54, 0.045, 0.024, 0.1, 0.024, { c: lin('#7a2f2a'), ao }); ball(m, x, 0.655, 0.045, 0.023, lin('#e0b550'), { lay: LAY.METAL, nu: 4, ao }); } }),
  leather: item(2, 0.6, racks(0.27, 0.225), (m, ao) => { torso(m, lin('#a5673a'), LAY.PLAIN, ao, { belt: lin('#4a2f1c') }); for (let i = 0; i < 5; i++) m.at(0, 0.12, 0, (i - 2) * 0.62, m => m.box(0, 0, 0.1, 0.06, 0.1, 0.014, { c: lin(i % 2 ? '#8f5630' : '#b57444'), ao })); for (const [x, y] of [[-0.06, 0.5], [0.06, 0.5], [0, 0.56], [0, 0.45]]) m.box(x, y, 0.094, 0.02, 0.02, 0.012, { c: lin('#e0c070'), lay: LAY.METAL, ao }); }),
  mail: item(2, 0.7, racks(0.27, 0.225), (m, ao) => { torso(m, lin('#97a3b3'), LAY.METAL, ao, { belt: lin('#7a3b26'), sleeve: 0.43 }); m.push(); m.scale(1, 1, 0.66); m.cyl(0, 0.1, 0, 0.185, 0.165, 0.11, 9, { c: lin('#8792a2'), lay: LAY.METAL, ao, skip: 't' }); m.pop(); m.blob(0, 0.69, 0, 0.082, { half: true, sq: 1.1, nu: 8, nv: 3, noise: 0, c: lin('#b7c0cc'), lay: LAY.METAL, ao }); m.cyl(0, 0.665, 0, 0.13, 0.1, 0.03, 9, { c: lin('#a3adba'), lay: LAY.METAL, ao }); }),
}, 1.25);
