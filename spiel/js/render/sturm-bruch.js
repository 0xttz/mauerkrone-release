// Zerlegung für den Einsturz: macht aus einem Gebäudemodell oder einer Mauerkachel einen Satz massiver Brocken.
// Die Bruchkanten folgen den Fugen: Entlang jeder Kante werden die Quader der Textur einzeln ausgeschnitten und bekommen Tiefe, dahinter sitzt ein geschlossener Kern aus Bruchstein.
// In Ruhe sieht das Ergebnis aus wie das Original. Jede Ecke trägt in "zelle" die Nummer ihres Brockens, bewegt wird nur noch eine kleine Matrix je Brocken (js/render/sturm-einsturz.js).
// Alles läuft als Generator, damit sich die Arbeit auf viele Bilder verteilt: const g = zerlege(quelle(geo), plan); while (!(r = g.next()).done) …; r.value = { g: Geometrie, Z: Brocken }.
import { skala } from './masse.js';
import * as THREE from '../../lib/three.webgpu.js';
import { LAY, LAY_SCALE } from './textures.js';
import { lin } from './kit.js';
import { P } from './palette.js';
import { hash2 } from '../core/rng.js';

const { min, max, abs, floor, ceil, round, hypot, sin, cos, atan2, sqrt, PI } = Math, TAU = PI * 2;
export const MAXZ = 84; // Brocken je Einsturz (Breite der Bewegungstextur)
export const ART = { FUSS: 0, BLOCK: 1, KRONE: 2, FAHNE: 3, STEIN: 4, DACH: 5, WAND: 6, BODEN: 7, BALKEN: 8, STAMM: 9 };
const F = { core: lin('#a08f76'), pale: lin('#f0e8d6'), stone: lin('#c6b99f'), warm: lin('#d3b683'), grau: lin('#aba594'), holz: lin('#6a4c32'), brett: lin('#96764f'), hell: lin('#d2ae78'), lehm: lin('#b59a72') };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mal = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const MAUER = new Set([LAY.ASHLAR, LAY.RUBBLE, LAY.PLASTER, LAY.BRICK, LAY.COBBLE]), DACH = new Set([LAY.TILE, LAY.SLATE, LAY.THATCH, LAY.SHINGLE]), WEICH = new Set([LAY.CLOTH, LAY.LEAF, LAY.GLOW, LAY.EMBER, LAY.STRAW]);

// ---------- Schreibpuffer ----------
class Puffer {
  constructor(n) { this.n = 0; this.cap = 0; this.wachs(n); }
  wachs(n) { const g = (a, k, T) => { const b = new T(n * k); if (a) b.set(a); return b; }; this.cap = n; this.p = g(this.p, 3, Float32Array); this.k = g(this.k, 4, Int8Array); this.u = g(this.u, 2, Float32Array); this.c = g(this.c, 4, Float32Array); this.x = g(this.x, 4, Float32Array); this.z = g(this.z, 4, Uint8Array); }
  ecke(x, y, z, nx, ny, nz, u, v, r, g, b, lay, ao, sway, team, zelle) {
    if (this.n >= this.cap) this.wachs(ceil(this.cap * 1.6)); const i = this.n++, a = i * 3, d = i * 4; this.p[a] = x; this.p[a + 1] = y; this.p[a + 2] = z; this.k[d] = nx * 127; this.k[d + 1] = ny * 127; this.k[d + 2] = nz * 127; this.u[i * 2] = u; this.u[i * 2 + 1] = v;
    this.c[d] = r; this.c[d + 1] = g; this.c[d + 2] = b; this.x[d] = lay; this.x[d + 1] = ao; this.x[d + 2] = sway; this.x[d + 3] = team; this.z[d] = zelle;
  }
  q(e, zelle) { this.ecke(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9], e[10], e[11], e[12], e[13], e[14], zelle); }
  // ebenes Vieleck in einer Farbe, Textur in Weltmaß aufprojiziert; ao darf je Ecke verschieden sein, cs = Farbe je Ecke
  flach(P, c, lay, ao, zelle, cs) {
    const [a, b, d] = P; let nx = (b[1] - a[1]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[1] - a[1]), ny = (b[2] - a[2]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[2] - a[2]), nz = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); const l = hypot(nx, ny, nz); if (l < 1e-9) return; nx /= l; ny /= l; nz /= l;
    const s = 1 / LAY_SCALE[lay], ax = abs(nx), ay = abs(ny), az = abs(nz), u = p => (ay > ax && ay > az ? p[0] : ax > az ? p[2] : p[0]) * s, v = p => (ay > ax && ay > az ? p[2] : p[1]) * s, e = (p, i) => { const k = cs ? cs[i] : c; this.ecke(p[0], p[1], p[2], nx, ny, nz, u(p), v(p), k[0], k[1], k[2], lay, ao, 0, 0, zelle); };
    for (let i = 1; i + 1 < P.length; i++) { e(P[0], 0); e(P[i], i); e(P[i + 1], i + 1); }
  }
  *bau() { // in Häppchen, damit auch das Umkopieren kein Bild aufhält
    const n = this.n, g = new THREE.BufferGeometry(), f = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, norm)); f('position', this.p.slice(0, n * 3), 3); f('normal', this.k.slice(0, n * 4), 4, true); yield; f('uv', this.u.slice(0, n * 2), 2); f('zelle', this.z.slice(0, n * 4), 4, true); yield;
    g.setAttribute('color', new THREE.Float16BufferAttribute(this.c.subarray(0, n * 4), 4)); yield; g.setAttribute('aux', new THREE.Float16BufferAttribute(this.x.subarray(0, n * 4), 4)); g.userData.tris = n / 3; return g;
  }
  geometrie() { const g = this.bau(); let r; do r = g.next(); while (!r.done); return r.value; }
}
// leere Geometrie mit demselben Aufbau, damit der Shader vorab übersetzt werden kann
export function leer() { const b = new Puffer(3); for (let i = 0; i < 3; i++) b.ecke(0, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0); return b.geometrie(); }
// das Original unzerlegt in einem einzigen Brocken: überbrückt die Bilder, bis die Zerlegung fertig ist
export function ganz(q) { const b = new Puffer(q.n); for (let v = 0; v < q.n; v++) b.q(ecke(q, v), 0); return b.geometrie(); }

// ---------- Quelle: Eckenfelder ohne Index, Lage im Modellraum ----------
export function quelle(geo) { const A = geo.attributes; return { n: A.position.count, p: A.position.array, k: A.normal.array, ks: 4, kf: 1 / 127, u: A.uv.array, c: A.color.array, cs: A.color.itemSize, x: A.aux.array }; }
// Bereich einer Kachel aus einem Mauerblock (Indizes i0…i1), um (cx, cy, cz) verschoben. Der Block wird gleich darauf neu gebaut, darum eine Kopie
export function kachel(geo, i0, i1, cx, cy, cz) {
  const A = geo.attributes, I = geo.index.array, n = i1 - i0, q = { n, p: new Float32Array(n * 3), k: new Float32Array(n * 3), ks: 3, kf: 1, u: new Float32Array(n * 2), c: new Float32Array(n * 3), cs: 3, x: new Float32Array(n * 4) }, P = A.position.array, N = A.normal.array, W = A.uv.array, C = A.color.array, X = A.aux.array;
  for (let i = 0; i < n; i++) { const v = I[i0 + i], a = v * 3, b = i * 3; q.p[b] = P[a] - cx; q.p[b + 1] = P[a + 1] - cy; q.p[b + 2] = P[a + 2] - cz; for (let j = 0; j < 3; j++) { q.k[b + j] = N[a + j]; q.c[b + j] = C[a + j]; } q.u[i * 2] = W[v * 2]; q.u[i * 2 + 1] = W[v * 2 + 1]; for (let j = 0; j < 4; j++) q.x[i * 4 + j] = X[v * 4 + j]; } return q;
}
// eine Ecke als Zahlenfeld: Lage 0-2, Normale 3-5, uv 6-7, Farbe 8-10, Ebene 11, AO 12, Wehen 13, Herrschaftsfarbe 14
function ecke(q, v) { const a = v * 3, b = v * q.ks, c = v * q.cs, d = v * 4; return [q.p[a], q.p[a + 1], q.p[a + 2], q.k[b] * q.kf, q.k[b + 1] * q.kf, q.k[b + 2] * q.kf, q.u[v * 2], q.u[v * 2 + 1], q.c[c], q.c[c + 1], q.c[c + 2], q.x[d], q.x[d + 1], q.x[d + 2], q.x[d + 3]]; }
const zwischen = (a, b, t) => { const o = new Array(15); for (let i = 0; i < 15; i++) o[i] = a[i] + (b[i] - a[i]) * t; o[11] = a[11]; return o; };
// Vieleck teilen: [Teil mit f <= 0, Rest]
function teile(P, f) { const A = [], B = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], fa = f(a), fb = f(b); (fa <= 0 ? A : B).push(a); if ((fa <= 0) !== (fb <= 0)) { const m = zwischen(a, b, fa / (fa - fb)); A.push(m); B.push(m); } } return [A, B]; }

// ---------- Steinraster: Lagen und Stoßfugen der Texturen in uv. Für Quader genau wie in textures.js, sonst ein gestörtes Raster in Steingröße ----------
const REIHEN = [0, 0.115, 0.245, 0.365, 0.5, 0.61, 0.745, 0.87, 1], RASTER = { [LAY.RUBBLE]: [6, 8], [LAY.PLASTER]: [8, 9], [LAY.BRICK]: [4, 7], [LAY.COBBLE]: [5, 5], [LAY.PLAIN]: [5, 6], [LAY.TILE]: [4, 5.5], [LAY.SLATE]: [4, 6], [LAY.THATCH]: [4, 4], [LAY.SHINGLE]: [4, 4.5], [LAY.PLANKS]: [6, 2.4], [LAY.TIMBER]: [4, 2] }, L4 = [0, 0, 0, 0];
function lage(lay, v) { // v0, v1, Schlüssel der Lage
  if (lay === LAY.ASHLAR) { const iy = floor(v), f = v - iy; let r = 0; while (f >= REIHEN[r + 1]) r++; L4[0] = iy + REIHEN[r]; L4[1] = iy + REIHEN[r + 1]; L4[2] = r; return L4; }
  const n = (RASTER[lay] || [5, 5])[1], y = v * n, g = k => (k + 0.42 * (hash2(k, 11, 71) - 0.5)) / n; let k = floor(y); if (v < g(k)) k--; else if (v >= g(k + 1)) k++; L4[0] = g(k); L4[1] = g(k + 1); L4[2] = k; return L4;
}
function stoss(lay, r, u) { // u0, u1 des Steins
  if (lay === LAY.ASHLAR) { const off = (r % 2) * 0.1 + hash2(r, 3) * 0.06, uu = u + off, iu = floor(uu), q = (uu - iu) * 5, k = floor(q), f = q - k; let a = 0, b = 1; if (hash2(k, r, 9) > 0.72) { const s = 0.38 + 0.24 * hash2(k, r, 10); if (f < s) b = s; else a = s; } return [iu + (k + a) / 5 - off, iu + (k + b) / 5 - off]; }
  const n = (RASTER[lay] || [5, 5])[0], o = hash2(r, 5, 73), x = u * n + o, g = k => (k + 0.5 * (hash2(k, r, 75) - 0.5) - o) / n; let k = floor(x); if (u < g(k)) k--; else if (u >= g(k + 1)) k++; return [g(k), g(k + 1)];
}

// ---------- konvexe Körper: Liste von Flächen { p: Ecken gegen den Uhrzeigersinn, b: 1 = Bruchfläche } ----------
export const kreis = (r, n, cx = 0, cz = 0, a0 = 0) => Array.from({ length: n }, (_, i) => [cx + sin(a0 + i / n * TAU) * r, cz + cos(a0 + i / n * TAU) * r]), eck = (x0, x1, z0, z1) => [[x0, z1], [x1, z1], [x1, z0], [x0, z0]];
const prisma = ([G, y0, y1]) => { const n = G.length, u = G.map(([x, z]) => [x, y0, z]), o = G.map(([x, z]) => [x, y1, z]); return [{ p: o }, { p: [...u].reverse() }, ...G.map((_, i) => ({ p: [u[i], u[(i + 1) % n], o[(i + 1) % n], o[i]] }))]; };
function schnitt(K, nx, ny, nz, d) { // behält n·p <= d
  const R = [], E = []; for (const f of K) { const P = f.p, Q = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], fa = nx * a[0] + ny * a[1] + nz * a[2] - d, fb = nx * b[0] + ny * b[1] + nz * b[2] - d; if (fa <= 0) Q.push(a); if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb), m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; Q.push(m); E.push(m); } } if (Q.length > 2) R.push({ p: Q, b: f.b }); }
  if (E.length < 3) return R; let cx = 0, cy = 0, cz = 0; for (const e of E) { cx += e[0]; cy += e[1]; cz += e[2]; } cx /= E.length; cy /= E.length; cz /= E.length; let ux = abs(ny) < 0.9 ? nz : 1, uy = 0, uz = abs(ny) < 0.9 ? -nx : 0; const t = ux * nx + uz * nz; ux -= t * nx; uy -= t * ny; uz -= t * nz; const l = hypot(ux, uy, uz); ux /= l; uy /= l; uz /= l; const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  const S = E.map(e => ({ e, a: atan2((e[0] - cx) * vx + (e[1] - cy) * vy + (e[2] - cz) * vz, (e[0] - cx) * ux + (e[1] - cy) * uy + (e[2] - cz) * uz) })).sort((a, b) => a.a - b.a), D = []; for (const { e } of S) { const o = D[D.length - 1]; if (!o || hypot(e[0] - o[0], e[1] - o[1], e[2] - o[2]) > 1e-3) D.push(e); } if (D.length > 1 && hypot(D[0][0] - D[D.length - 1][0], D[0][1] - D[D.length - 1][1], D[0][2] - D[D.length - 1][2]) < 1e-3) D.pop(); if (D.length > 2) R.push({ p: D, b: 1 }); return R;
}

// ---------- Bauteile: Dreiecke mit gemeinsamen Ecken ----------
function* bauteile(q) {
  const n = q.n, nt = n / 3, uf = new Int32Array(nt), M = (1 << ceil(Math.log2(n * 1.6 + 16))) - 1, H = new Int32Array(M + 1).fill(-1), I = new Int32Array(n * 3), wurzel = i => { while (uf[i] !== i) i = uf[i] = uf[uf[i]]; return i; }; for (let i = 0; i < nt; i++) uf[i] = i;
  for (let i = 0; i < n * 3; i++) I[i] = round(q.p[i] * 400); yield;
  for (let v = 0; v < n; v++) { const a = v * 3, x = I[a], y = I[a + 1], z = I[a + 2]; let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & M; for (; ;) { const o = H[h]; if (o < 0) { H[h] = v; break; } const b = o * 3; if (I[b] === x && I[b + 1] === y && I[b + 2] === z) { const r = wurzel((o / 3) | 0), s = wurzel((v / 3) | 0); if (r !== s) uf[s] = r; break; } h = (h + 1) & M; } if ((v & 1023) === 1023) yield; }
  const map = new Map(), B = [], von = new Int32Array(nt); for (let t = 0; t < nt; t++) {
    if ((t & 255) === 255) yield; const r = wurzel(t); let b = map.get(r); if (!b) { map.set(r, b = { i: B.length, n: 0, a: 0, x0: 1e9, y0: 1e9, z0: 1e9, x1: -1e9, y1: -1e9, z1: -1e9, mauer: 0, dach: 0, weich: 0, sway: 0, holz: 0, erde: 0, ziel: -1, g: -1 }); B.push(b); } von[t] = b.i; b.n++; const a = t * 9, p = q.p; for (let k = 0; k < 9; k += 3) { const x = p[a + k], y = p[a + k + 1], z = p[a + k + 2]; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; if (z < b.z0) b.z0 = z; if (z > b.z1) b.z1 = z; }
    const l = q.x[t * 12], ux = p[a + 3] - p[a], uy = p[a + 4] - p[a + 1], uz = p[a + 5] - p[a + 2], vx = p[a + 6] - p[a], vy = p[a + 7] - p[a + 1], vz = p[a + 8] - p[a + 2], f = hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2; b.a += f; if (MAUER.has(l)) b.mauer += f; else if (DACH.has(l)) b.dach += f; else if (l === LAY.TIMBER || l === LAY.PLANKS || l === LAY.BARK) b.holz += f; else if (l === LAY.SOIL) b.erde += f; if (WEICH.has(l)) b.weich += f; if (q.x[t * 12 + 2] > 0 || q.x[t * 12 + 6] > 0) b.sway = 1;
  }
  for (const b of B) { b.cx = (b.x0 + b.x1) / 2; b.cy = (b.y0 + b.y1) / 2; b.cz = (b.z0 + b.z1) / 2; b.d = max(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0); } return [B, von];
}
// Bauteile, deren Hüllen sich berühren, zu einem Haufen zusammenfassen
function haufen(L, e = 0.04) { const uf = L.map((_, i) => i), w = i => { while (uf[i] !== i) i = uf[i]; return i; }; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) { const a = L[i], b = L[j]; if (a.x0 < b.x1 + e && b.x0 < a.x1 + e && a.z0 < b.z1 + e && b.z0 < a.z1 + e && a.y0 < b.y1 + e && b.y0 < a.y1 + e) uf[w(i)] = w(j); } const M = new Map(); L.forEach((b, i) => { const r = w(i); if (!M.has(r)) M.set(r, []); M.get(r).push(b); }); return [...M.values()]; }

// ---------- Zerlegen ----------
// plan: { saat: [[x, y, z, Gruppe = 0, Art = BLOCK], …], koerper: [[Grundriss, y0, y1], …] (Kern) oder schale: Dicke (hohle Bauten), ordne(B, A) weist Bauteilen einen Brocken (b.ziel) oder eine Gruppe (b.g) zu (-2 = weglassen), tiefe(y) Dicke der Quader, extra(A) zusätzliche Brocken }
export function* zerlege(q, plan) {
  const [B, von] = yield* bauteile(q); yield; const S = plan.saat ? [...plan.saat] : [], Z = [], b = new Puffer(ceil(q.n * 1.6) + 9000), neu = (art, o) => { if (Z.length >= MAXZ) return MAXZ - 1; Z.push({ art, ...o }); return Z.length - 1; };
  const A = { B, S, Z, neu, b, q, haufen, von, F }; if (plan.vor) yield* plan.vor(A); for (const s of S) neu(s[4] ?? ART.BLOCK, { sx: s[0], sy: s[1], sz: s[2], g: s[3] || 0 }); const ns = S.length; plan.ordne?.(A); yield;
  let d1 = 0; const nah = (x, y, z, g) => { let k = 0, a = 1e9, c = 1e9, j = 0; for (let i = 0; i < ns; i++) { const s = S[i]; if ((s[3] || 0) !== g) continue; const d = (s[0] - x) ** 2 + (s[1] - y) ** 2 + (s[2] - z) ** 2; if (d < a) { c = a; j = k; a = d; k = i; } else if (d < c) { c = d; j = i; } } d1 = c > 1e8 ? 9 : (c - a) / (2 * (hypot(S[k][0] - S[j][0], S[k][1] - S[j][1], S[k][2] - S[j][2]) || 1)); return k; }; // d1 = Abstand zur Bruchebene
  const T = plan.tiefe || (() => 0.24), dicke = (lay, y, d) => (DACH.has(lay) ? 0.05 : lay === LAY.TIMBER || lay === LAY.PLANKS ? 0.05 : lay === LAY.PLASTER ? 0.1 : d < 0.9 ? 0.1 : T(y)), schale = plan.schale || 0, seite = (P, i, t, c, z) => { const a = P[i], e = P[(i + 1) % P.length], h = v => [v[0] - v[3] * t, v[1] - v[4] * t, v[2] - v[5] * t], p = v => [v[0], v[1], v[2]]; b.flach([p(a), h(a), h(e), p(e)], c, LAY.PLAIN, 0.86, z); };
  const innen = plan.innen || mal(F.core, 0.8), rueck = (P, t, z, c, lay) => b.flach(P.map(v => [v[0] - v[3] * t, v[1] - v[4] * t, v[2] - v[5] * t]).reverse(), c || innen, lay ?? plan.innenLage ?? LAY.RUBBLE, 0.8, z);
  const nt = q.n / 3, e3 = [null, null, null]; let arbeit = 0;
  for (let t = 0; t < nt; t++) {
    const c = B[von[t]]; if (c.ziel === -2) continue; const v = t * 3; for (let i = 0; i < 3; i++) e3[i] = ecke(q, v + i); const [a, d, f] = e3, lay = a[11] + 0.5 | 0; if (++arbeit > 70) { arbeit = 0; yield; }
    const mx = (a[0] + d[0] + f[0]) / 3, my = (a[1] + d[1] + f[1]) / 3, mz = (a[2] + d[2] + f[2]) / 3, dick = schale && c.a > 0.3 && (MAUER.has(lay) || (lay === LAY.PLANKS && c.a > 0.5) || (DACH.has(lay) && c.holz < 0.1 * c.a)) ? min(DACH.has(lay) ? 0.05 : lay === LAY.PLANKS || c.d < 0.9 ? 0.03 : lay === LAY.PLASTER ? 0.09 : 0.2, max(0.012, 0.4 * min(c.x1 - c.x0, c.y1 - c.y0, c.z1 - c.z0))) : 0; let z = c.ziel;
    const roh = k => { b.q(a, k); b.q(d, k); b.q(f, k); if (dick) rueck([a, d, f], dick, k); else if (c.beid) for (const v of [a, f, d]) b.ecke(v[0] - v[3] * 0.003, v[1] - v[4] * 0.003, v[2] - v[5] * 0.003, -v[3], -v[4], -v[5], v[6], v[7], v[8] * 0.85, v[9] * 0.85, v[10] * 0.85, v[11], v[12], v[13], v[14], k); }, /* beid: offene Kleinteile auch von hinten */ dach = DACH.has(lay), neige = (k, e) => { const n = Z[k].N ||= [0, 0, 0], x = e[1], y = e[0], z = e[2], ux = x[0] - y[0], uy = x[1] - y[1], uz = x[2] - y[2], vx = z[0] - y[0], vy = z[1] - y[1], vz = z[2] - y[2]; n[0] += uy * vz - uz * vy; n[1] += uz * vx - ux * vz; n[2] += ux * vy - uy * vx; }; // neige: mittlere Dachneigung, damit Dachstücke flach zu liegen kommen
    if (z >= 0) { roh(z); if (dach) neige(z, e3); continue; } const g = max(0, c.g), l = max(hypot(a[0] - d[0], a[1] - d[1], a[2] - d[2]), hypot(d[0] - f[0], d[1] - f[1], d[2] - f[2]), hypot(f[0] - a[0], f[1] - a[1], f[2] - a[2])); if (l < 0.44 || WEICH.has(lay)) { roh(nah(mx, my, mz, g)); continue; }
    const k0 = nah(a[0], a[1], a[2], g), m0 = d1, k1 = nah(d[0], d[1], d[2], g), m1 = d1, k2 = nah(f[0], f[1], f[2], g), m2 = d1; if (k0 === k1 && k1 === k2 && min(m0, m1, m2) > 0.36) { roh(k0); if (dach) neige(k0, e3); continue; }
    // an der Bruchkante: Stein für Stein. Abbildung uv -> Raum für die Steinmitte
    const U1 = d[6] - a[6], V1 = d[7] - a[7], U2 = f[6] - a[6], V2 = f[7] - a[7], D = U1 * V2 - U2 * V1; if (abs(D) < 1e-6) { roh(nah(mx, my, mz, g)); continue; } const an = (u, w) => { const x = u - a[6], y = w - a[7], s = (x * V2 - y * U2) / D, r = (y * U1 - x * V1) / D; return [a[0] + (d[0] - a[0]) * s + (f[0] - a[0]) * r, a[1] + (d[1] - a[1]) * s + (f[1] - a[1]) * r, a[2] + (d[2] - a[2]) * s + (f[2] - a[2]) * r]; };
    let P = [a, d, f]; const zu = (u, w) => { const M = an(u, w); return nah(M[0], M[1], M[2], g); }; for (let n = 0; P.length > 2 && n < 60; n++) {
      let vm = 1e9; for (const e of P) vm = min(vm, e[7]); const [v0, v1, r] = lage(lay, vm + 2e-4), [R, rest] = teile(P, e => e[7] - v1), lm = (v0 + v1) / 2; P = rest; let Q = R, u2 = -1e9; if (Q.length > 2) for (const e of Q) u2 = max(u2, e[6]); for (let m = 0; Q.length > 2 && m < 60; m++) {
        let um = 1e9; for (const e of Q) um = min(um, e[6]); let [u0, u1] = stoss(lay, r, um + 2e-4); const w = zu((u0 + u1) / 2, lm); let rand = d1 < 0.3; while (!rand && u1 < u2 - 1e-4) { const [, u3] = stoss(lay, r, u1 + 2e-4); if (zu((u1 + u3) / 2, lm) !== w || d1 < 0.3) break; u1 = u3; } // Steine im Inneren eines Brockens bleiben am Stück
        const [E, mehr] = teile(Q, e => e[6] - u1); Q = mehr; if (E.length < 3) continue; for (let i = 1; i + 1 < E.length; i++) { b.q(E[0], w); b.q(E[i], w); b.q(E[i + 1], w); if (dach) neige(w, [E[0], E[i], E[i + 1]]); } arbeit += 5; if ((!rand && !dick) || (c.dach && !dach)) continue; /* Untersicht des Dachs: die Ziegelstücke bringen ihre Dicke schon mit */ const M = an((u0 + u1) / 2, lm), tf = dick || dicke(lay, M[1], c.d); let offen = 0;
        if (rand) { const h = hash2(round(u0 * 97), round(v0 * 89), 61), col = E[0].slice(8, 11), rc = DACH.has(lay) ? mal(col, 0.62) : schale ? mal(mix(col, plan.kante || F.pale, 0.4), 0.8 + 0.25 * h) : mal(mix(col, F.pale, 0.3 + 0.3 * h), 0.92 + 0.14 * h); // frischer Bruch ist heller als die verwitterte Außenseite
          for (let i = 0; i < E.length; i++) { const p = E[i], o = E[(i + 1) % E.length], gl = (x, k) => abs(p[k] - x) < 2e-4 && abs(o[k] - x) < 2e-4, u = (p[6] + o[6]) / 2; let j = w; if (gl(u0, 6) || gl(u1, 6)) { const [a0, a1] = stoss(lay, r, gl(u0, 6) ? u0 - 2e-3 : u1 + 2e-3); j = zu((a0 + a1) / 2, lm); } else if (gl(v0, 7) || gl(v1, 7)) { const [b0, b1, k] = lage(lay, gl(v0, 7) ? v0 - 2e-3 : v1 + 2e-3), [a0, a1] = stoss(lay, k, u); j = zu((a0 + a1) / 2, (b0 + b1) / 2); } if (j !== w) { offen = 1; seite(E, i, tf, rc, w); } } } // nur Flanken zeigen, an denen der Nachbarstein zu einem anderen Brocken gehört
        if (dick || offen) { const holz = lay === LAY.TIMBER || lay === LAY.PLANKS || DACH.has(lay); rueck(E, tf, w, holz ? mal(E[0].slice(8, 11), DACH.has(lay) ? 0.5 : 0.75) : undefined, holz ? LAY.TIMBER : undefined); }
      }
    }
  }
  yield;
  if (plan.koerper) for (let i = 0; i < ns; i++) { kern(b, S, i, plan, Z); yield; }
  if (plan.extra) { plan.extra(A); yield; } yield* messen(b, Z); yield; return { g: yield* b.bau(), Z, plan };
}
// Kern eines Brockens: Zelle der Saat, geschnitten mit dem Mauerkörper. Bruchflächen sind außen hell, innen dunkel; einzelne Bruchsteine stehen heraus
function kern(b, S, i, plan, Z) {
  const s = S[i], fuge = plan.fuge ?? 0.05, H = plan.koerper; Z[i].kern = 0; for (const G of H) {
    let K = prisma(G); for (let j = 0; j < S.length && K.length; j++) { if (j === i || (S[j][3] || 0) !== (s[3] || 0)) continue; const dx = S[j][0] - s[0], dy = S[j][1] - s[1], dz = S[j][2] - s[2], l = hypot(dx, dy, dz), nx = dx / l, ny = dy / l, nz = dz / l; K = schnitt(K, nx, ny, nz, nx * (s[0] + dx / 2) + ny * (s[1] + dy / 2) + nz * (s[2] + dz / 2) - fuge); } if (K.length < 4) continue;
    const E = G[0], ausen = p => { let m = min(G[2] - p[1], 9); for (let k = 0, n = E.length; k < n; k++) { const [ax, az] = E[k], [bx, bz] = E[(k + 1) % n], l = hypot(bx - ax, bz - az) || 1; m = min(m, abs((p[0] - ax) * (bz - az) - (p[2] - az) * (bx - ax)) / l); } return m; };
    for (const f of K) {
      const P = f.p, n = P.length; if (!f.b) { b.flach(P, mal(F.core, 0.62), LAY.RUBBLE, 0.7, i); continue; } let cx = 0, cy = 0, cz = 0; for (const p of P) { cx += p[0] / n; cy += p[1] / n; cz += p[2] / n; } const e = P.map(ausen), hell = P.map((p, k) => (e[k] < 0.03 ? mal(mix(F.core, F.pale, 0.62), 0.86) : mal(F.core, 0.62)));
      const h = hash2(i * 7 + n, round(cx * 50) + round(cz * 70), 401), R = P.map((p, k) => { const t = 0.42 + 0.2 * hash2(k, i, 403); return [p[0] + (cx - p[0]) * t, p[1] + (cy - p[1]) * t, p[2] + (cz - p[2]) * t]; }), a = P[0], c = P[1], d = P[2]; let nx = (c[1] - a[1]) * (d[2] - a[2]) - (c[2] - a[2]) * (d[1] - a[1]), ny = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]), nz = (c[0] - a[0]) * (d[1] - a[1]) - (c[1] - a[1]) * (d[0] - a[0]); const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const vor = R.map((p, k) => { const t = 0.09 * (hash2(k, i, 405) - 0.35); return [p[0] + nx * t, p[1] + ny * t, p[2] + nz * t]; }), mi = [cx + nx * 0.05 * h, cy + ny * 0.05 * h, cz + nz * 0.05 * h], dunkel = mal(F.core, 0.6), mitte = mal(F.core, 0.7);
      for (let k = 0; k < n; k++) { const m = (k + 1) % n; b.flach([P[k], P[m], vor[m], vor[k]], dunkel, LAY.RUBBLE, 0.82, i, [hell[k], hell[m], dunkel, dunkel]); b.flach([vor[k], vor[m], mi], mitte, LAY.RUBBLE, 0.72, i); }
      const fl = R.reduce((q, p, k) => { const o = R[(k + 1) % n]; return q + hypot((p[1] - cy) * (o[2] - cz) - (p[2] - cz) * (o[1] - cy), (p[2] - cz) * (o[0] - cx) - (p[0] - cx) * (o[2] - cz), (p[0] - cx) * (o[1] - cy) - (p[1] - cy) * (o[0] - cx)) / 2; }, 0); Z[i].kern += fl;
      for (let k = 0, m = min(2, round(fl * 1.7 + h * 0.7)); k < m; k++) { const o = R[(hash2(k, i, 407) * n) | 0], t = 0.35 + 0.5 * hash2(k, i, 409), g = 0.075 + 0.085 * hash2(k, n + i, 411), px = cx + (o[0] - cx) * t, py = cy + (o[1] - cy) * t, pz = cz + (o[2] - cz) * t; stein(b, i, px + nx * g * 0.35, py + ny * g * 0.35, pz + nz * g * 0.35, g * 1.35, g * 0.85, g, mal(mix(F.core, hash2(k, i, 413) > 0.5 ? F.stone : F.grau, 0.55), 0.72 + 0.3 * hash2(k, i, 415)), i * 13 + k + n); }
    }
  }
}
// behauener oder grober Stein: Quader mit gestörten Ecken, beliebig gedreht. rau 0 = scharf behauen
export function stein(b, z, px, py, pz, hx, hy, hz, c, sd, rau = 0.2, lay = LAY.PLAIN, dreh = 1) {
  const a = TAU * hash2(sd, 1, 421) * dreh, t = (hash2(sd, 2, 421) - 0.5) * 1.6 * dreh, ca = cos(a), sa = sin(a), ct = cos(t), st = sin(t), Q = []; for (let i = 0; i < 8; i++) { const j = k => 1 - rau * hash2(sd * 8 + i, k, 423), x = (i & 1 ? 1 : -1) * hx * j(3), y = (i & 2 ? 1 : -1) * hy * j(4), w = (i & 4 ? 1 : -1) * hz * j(5), X = x * ct - y * st, Y = x * st + y * ct; Q.push([px + X * ca + w * sa, py + Y, pz - X * sa + w * ca]); }
  for (const [i, j, k, l, h] of [[4, 5, 7, 6, 1], [1, 0, 2, 3, 0.92], [5, 1, 3, 7, 1.04], [0, 4, 6, 2, 0.96], [6, 7, 3, 2, 1.1], [0, 1, 5, 4, 0.7]]) b.flach([Q[i], Q[j], Q[k], Q[l]], mal(c, h), lay, 0.95, z);
}
// Balken mit hellen, gesplitterten Enden, Länge entlang x um (px, py, pz)
export function balken(b, z, px, py, pz, l, t, c, sd) { const h = l / 2, w = t / 2, e = k => h * (1 - 0.12 * hash2(sd, k, 431)), Q = [[-e(1), -w, w], [e(2), -w, w], [e(3), w, w], [-e(4), w, w], [-e(5), -w, -w], [e(6), -w, -w], [e(7), w, -w], [-e(8), w, -w]].map(p => [p[0] + px, p[1] + py, p[2] + pz]); for (const [i, j, k, m, en] of [[0, 1, 2, 3], [5, 4, 7, 6], [3, 2, 6, 7], [4, 5, 1, 0], [1, 5, 6, 2, 1], [4, 0, 3, 7, 1]]) b.flach([Q[i], Q[j], Q[k], Q[m]], en ? F.hell : c, LAY.TIMBER, 0.92, z); }

// Maße je Brocken: Mitte, Radius und Stützpunkte (äußerste Ecken in 26 Richtungen), damit er flach aufliegt
const RI = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) { const l = hypot(x, y, z); RI.push([x / l, y / l, z / l]); }
function* messen(b, Z) {
  const n = b.n, P = b.p, N = Z.length; for (const c of Z) { c.x0 = c.y0 = c.z0 = 1e9; c.x1 = c.y1 = c.z1 = -1e9; c.nv = 0; } for (let v = 0; v < n; v++) { const c = Z[b.z[v * 4]], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; c.nv++; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y; if (z < c.z0) c.z0 = z; if (z > c.z1) c.z1 = z; if ((v & 2047) === 2047) yield; }
  for (const c of Z) { if (!c.nv) { c.x0 = c.x1 = c.sx || 0; c.y0 = c.y1 = c.sy || 0; c.z0 = c.z1 = c.sz || 0; } c.c = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2]; c.h = [(c.x1 - c.x0) / 2, (c.y1 - c.y0) / 2, (c.z1 - c.z0) / 2]; c.r = hypot(...c.h); c.w = new Float32Array(26).fill(-1e9); c.S = new Float32Array(78); } yield;
  for (let v = 0; v < n; v++) { const c = Z[b.z[v * 4]], x = P[v * 3] - c.c[0], y = P[v * 3 + 1] - c.c[1], z = P[v * 3 + 2] - c.c[2]; for (let k = 0; k < 26; k++) { const d = RI[k], w = x * d[0] + y * d[1] + z * d[2]; if (w > c.w[k]) { c.w[k] = w; c.S[k * 3] = x; c.S[k * 3 + 1] = y; c.S[k * 3 + 2] = z; } } if ((v & 1023) === 1023) yield; }
  for (let i = 0; i < N; i++) { const c = Z[i]; c.i = i; c.gr = (c.h[0] + c.h[1] + c.h[2]) / 1.5; delete c.w; }
}

// ---------- Pläne: Saat und Mauerkörper der Burgbauten. Maße folgen js/render/models/burg.js ----------
const ring = (n, r, y, a0, art, m = 0) => { const L = kreis(r, n, 0, 0, a0).map(([x, z], i) => [x + 0.16 * (hash2(i, n, 441) - 0.5), y + 0.2 * (hash2(i, n, 443) - 0.5), z + 0.16 * (hash2(i, n, 445) - 0.5), 0, art]); if (m) L.push([0.1, y + 0.1, -0.08, 0, art]); return L; };
const gitter = (X, Zz, y, art, o = 0.22) => { const L = []; X.forEach((x, i) => Zz.forEach((z, j) => L.push([x + o * (hash2(i, j + round(y * 9), 447) - 0.5), y + 0.2 * (hash2(j, i + round(y * 9), 449) - 0.5), z + o * (hash2(i + 5, j + round(y * 9), 451) - 0.5), 0, art]))); return L; };
const { FUSS, BLOCK } = ART;
const BAU = {
  turret: { T: 4.6, fuss: 1.5, saat: [...ring(3, 0.72, 0.74, 0.5, FUSS), ...ring(4, 0.74, 2.2, 0.2, BLOCK), ...ring(4, 0.76, 3.5, 0.9, BLOCK), ...ring(5, 0.98, 4.45, 0.2, BLOCK)], koerper: [[eck(-1.16, 1.16, -1.16, 1.16), 0, 4.16], [eck(-1.47, 1.47, -1.47, 1.47), 4.2, 4.57]] },
  towerSq: { T: 5.8, fuss: 1.92, saat: [...gitter([-0.84, 0.84], [-0.84, 0.84], 0.95, FUSS), ...ring(5, 0.98, 2.85, 0.35, BLOCK), ...gitter([-0.86, 0.86], [-0.86, 0.86], 4.5, BLOCK), ...ring(7, 1.42, 5.62, 0.1, BLOCK, 1)], koerper: [[eck(-1.62, 1.62, -1.62, 1.62), 0, 5.35], [eck(-2.0, 2.0, -2.0, 2.0), 5.4, 5.77]] },
  towerRd: { T: 6, fuss: 1.98, saat: [...ring(4, 0.96, 1.0, 0.45, FUSS), ...ring(5, 1.0, 2.95, 0.1, BLOCK), ...ring(5, 1.02, 4.6, 0.75, BLOCK), ...ring(6, 1.38, 5.82, 0.3, BLOCK, 1)], koerper: [[kreis(1.62, 16), 0, 5.5], [kreis(2.06, 16), 5.55, 5.97]] },
  towerGr: { T: 7.2, fuss: 2.35, saat: [...gitter([-1.9, 0, 1.9], [-1.9, 0, 1.9], 1.15, FUSS).filter((_, i) => i !== 4), ...gitter([-1.95, 0.1, 1.95], [-1.95, 0, 1.95], 3.5, BLOCK, 0.5).filter((_, i) => i !== 4), ...gitter([-1.7, 0, 1.7], [-1.7, 0.1, 1.7], 5.6, BLOCK, 0.5), ...gitter([-2.2, 0, 2.2], [-2.2, 0, 2.2], 6.98, BLOCK, 0.4)], koerper: [[eck(-2.45, 2.45, -2.45, 2.45), 0, 6.66], ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, c]) => [kreis(0.9, 10, a * 2.05, c * 2.05), 0, 6.6]), [eck(-3.07, 3.07, -3.07, 3.07), 6.72, 7.17]] },
  gate1: { T: 4.4, fuss: 1.7, saat: [...gitter([-0.94, 0.94], [-0.62, 0.62], 0.85, FUSS, 0.12), ...gitter([-0.72, 0.72], [-0.6, 0.62], 2.75, BLOCK), ...gitter([-1.02, 0, 1.02], [-0.74, 0.74], 4.05, BLOCK)], koerper: [[eck(-1.34, -0.54, -1.24, 1.24), 0, 2.22], [eck(0.54, 1.34, -1.24, 1.24), 0, 2.22], [eck(-1.34, 1.34, -1.24, 1.24), 2.24, 3.97], [eck(-1.48, 1.48, -1.45, 1.45), 4.02, 4.37]] },
  gate2: { T: 5.6, fuss: 2.0, saat: [...gitter([-1.93, 1.93], [-1.5, -0.1, 1.4], 1.0, FUSS, 0.12), ...gitter([-2.0, 2.0], [-1.45, 0.1, 1.55], 3.1, BLOCK), [0.05, 3.5, -1.3, 0, BLOCK], [-0.1, 3.55, 0.35, 0, BLOCK], ...gitter([-2.1, 0, 2.1], [-1.4, 0.2], 4.65, BLOCK), [-1.95, 4.5, 1.6, 0, BLOCK], [1.95, 4.55, 1.62, 0, BLOCK], ...gitter([-2.2, -0.75, 0.8, 2.2], [-1.5, 0.05], 5.5, BLOCK), [-1.9, 5.4, 1.62, 0, BLOCK], [0.02, 5.3, 1.75, 0, BLOCK], [1.92, 5.42, 1.6, 0, BLOCK]],
    koerper: [[eck(-2.79, -1.0, -2.23, 1.3), 0, 2.56], [eck(1.0, 2.79, -2.23, 1.3), 0, 2.56], [eck(-2.79, 2.79, -2.23, 0.96), 2.6, 5.1], [kreis(0.88, 12, -1.93, 1.35), 0, 5.1], [kreis(0.88, 12, 1.93, 1.35), 0, 5.1], [eck(-2.94, 2.94, -2.4, 1.3), 5.16, 5.57], [kreis(1.08, 12, -1.93, 1.35), 5.16, 5.57], [kreis(1.08, 12, 1.93, 1.35), 5.16, 5.57], [eck(-1.4, 1.4, 1.3, 2.32), 5.16, 5.56]] },
};
// Zinnen, Fahnen und Gerät auf der Plattform werden eigene Brocken; Fahnen samt Mast
function krone(A, T) {
  const { B, neu, haufen, b, q, von } = A, mast = [], oben = []; for (const c of B) { if (c.y1 > T + 1.05 && c.y0 > T - 0.06) (c.sway || c.d > 1.4 || c.y0 > T + 1.05 ? mast : oben).push(c); else if (c.y0 > T - 0.03 && c.d < 1.15 && c.y1 - c.y0 > 0.1 && (c.y0 > T + 0.14 || !c.mauer)) oben.push(c); }
  const M = mast.filter(c => c.y1 - c.y0 > 1.3 && c.x1 - c.x0 < 0.3 && c.z1 - c.z0 < 0.3).map(c => ({ c, z: neu(ART.FAHNE, { mx: c.cx, mz: c.cz }) })); for (const c of mast) { let m = null, d = 1e9; for (const k of M) { const e = hypot(max(c.x0 - k.c.cx, 0, k.c.cx - c.x1), max(c.z0 - k.c.cz, 0, k.c.cz - c.z1)); if (e < d) { d = e; m = k; } } if (m) c.ziel = m.z; }
  for (const H of haufen(oben)) { const mauer = H.reduce((s, c) => s + c.mauer, 0) > 0.12, z = neu(ART.KRONE, { zinne: mauer ? 1 : 0 }); for (const c of H) { c.ziel = z; if (!mauer) c.beid = 1; } if (mauer) boden(b, H, q, von, z); }
}
// offene Unterseite einer Zinne schließen: kleinstes umschließendes Rechteck im Grundriss
function boden(b, H, q, von, z) {
  const I = new Set(H.map(c => c.i)), P = []; let y0 = 1e9, y1 = -1e9; for (let t = 0; t < von.length; t++) if (I.has(von[t]) && MAUER.has(q.x[t * 12] + 0.5 | 0)) for (let k = 0; k < 3; k++) { const a = (t * 3 + k) * 3; P.push([q.p[a], q.p[a + 2]]); y0 = min(y0, q.p[a + 1]); y1 = max(y1, q.p[a + 1]); } if (P.length < 3) return; let m = null; for (let i = 0; i < 12; i++) { const w = i * PI / 24, c = cos(w), s = sin(w); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, w2] of P) { const u = x * c + w2 * s, v = -x * s + w2 * c; a0 = min(a0, u); a1 = max(a1, u); b0 = min(b0, v); b1 = max(b1, v); } const f = (a1 - a0) * (b1 - b0); if (!m || f < m.f - 1e-4) m = { f, c, s, a0, a1, b0, b1 }; }
  const p = (u, v, y) => [u * m.c - v * m.s, y, u * m.s + v * m.c], e = 0.012, [a0, a1, b0, b1] = [m.a0 + e, m.a1 - e, m.b0 + e, m.b1 - e], y = y0 + 0.01, c = mal(mix(F.core, F.pale, 0.5), 0.85); b.flach([p(a0, b0, y), p(a1, b0, y), p(a1, b1, y), p(a0, b1, y)], c, LAY.RUBBLE, 0.9, z); b.flach([p(a0, b1, y1 - 0.02), p(a1, b1, y1 - 0.02), p(a1, b0, y1 - 0.02), p(a0, b0, y1 - 0.02)], c, LAY.RUBBLE, 0.9, z);
}
// lose Steine aus dem Kern: liegen anfangs unsichtbar im Inneren und fliegen erst beim Zerfall heraus
function lose(A, n, r, y0, y1, sd) { let bk = 0; for (let v = 0, q = A.q; v < q.n; v += 3) { const l = q.x[v * 4] + 0.5 | 0; bk += l === LAY.BRICK ? 1 : l === LAY.PLAIN || l === LAY.ASHLAR ? -1 : 0; } const ziegel = bk > 0; for (let i = 0; i < n; i++) { const a = TAU * (i + hash2(i, sd, 461)) / n, e = r * (0.35 + 0.5 * hash2(i, sd, 463)), y = y0 + (y1 - y0) * hash2(i, sd, 465), g = 0.1 + 0.11 * hash2(i, sd, 467), qu = i % 3, z = A.neu(ART.STEIN, {}); if (z === MAXZ - 1 && i) return; stein(A.b, z, sin(a) * e, y, cos(a) * e, g * (qu ? 1.5 : 1.15), g * 0.85, g * 1.05, qu ? mal(ziegel ? mix(P.brick, P.brickDark, 0.6 * hash2(i, sd, 469)) : mix(F.stone, hash2(i, sd, 469) > 0.5 ? F.warm : F.grau, 0.6), 0.9 + 0.2 * hash2(i, sd, 471)) : mal(F.core, 0.85), sd * 31 + i, qu ? 0.08 : 0.3, qu ? (ziegel ? LAY.BRICK : LAY.PLAIN) : LAY.RUBBLE); } }

// b = Bauwerk oder nur seine Bauart. Weicht es in Höhe oder Breite ab, wächst der Plan mit
export function planBurg(b) {
  const t = b.t || b, Q = BAU[t]; if (!Q) return null; const [kx, ky, kz] = b.t ? skala(b) : [1, 1, 1], P = kx === 1 && ky === 1 && kz === 1 ? Q : { T: Q.T * ky, fuss: Q.fuss * max(kx, kz), saat: Q.saat.map(([x, y, z, ...r]) => [x * kx, y * ky, z * kz, ...r]), koerper: Q.koerper.map(([G, a, c]) => [G.map(([x, z]) => [x * kx, z * kz]), a * ky, c * ky]) };
  return { ...P, turm: 1, tiefe: y => (y > P.T - 0.01 ? 0.12 : 0.25), ordne(A) { krone(A, P.T); for (const c of A.B) if (c.ziel < 0 && c.d < 0.9 && c.ziel !== -2) c.klein = 1; klein(A); }, extra(A) { lose(A, t === 'towerGr' || t === 'gate2' ? 14 : 12, t === 'turret' || t === 'gate1' ? 0.9 : t === 'towerRd' ? 1.3 : 1.8, 0.5, P.T - 0.6, 7); } };
}
// kleine Bauteile (Fenster, Kragsteine, Eckquader, Blätter) gehen als Ganzes mit dem nächsten Brocken
function klein(A) { const { B, S } = A; for (const c of B) { if (!c.klein || c.ziel !== -1) continue; let k = -1, d = 1e9; for (let i = 0; i < S.length; i++) { if ((S[i][3] || 0) !== max(0, c.g)) continue; const e = (S[i][0] - c.cx) ** 2 + (S[i][1] - c.cy) ** 2 + (S[i][2] - c.cz) ** 2; if (e < d) { d = e; k = i; } } if (k >= 0) c.ziel = k; } }

// ---------- Mauerkachel: vorn und hinten je eine Schale aus Quadern, dazwischen Füllung. Ursprung = Kachelmitte auf Bodenhöhe ----------
// m: { h Höhe des Wehrgangs, w: [Süd, Ost, Nord, West] halbe Ausdehnung, lx: 1 = Mauer läuft längs x, aus: Vorzeichen der Außenseite quer dazu, x, z Kachel (Saat des Zufalls) }
export function planMauer(m) {
  const n = max(2, round(m.h / 0.8)), H = m.h / n, saat = [], P = (l, q, y, i) => { const a = l + 0.1 * (hash2(m.x * 3 + i, m.z, 481) - 0.5), b = q + 0.06 * (hash2(m.x + i, m.z * 3, 483) - 0.5), c = y + 0.14 * (hash2(m.x + i, m.z + i, 485) - 0.5); saat.push(m.lx ? [a, c, b, 0, saat.length < 3 ? FUSS : BLOCK] : [b, c, a, 0, saat.length < 3 ? FUSS : BLOCK]); };
  for (let r = 0, i = 0; r < n; r++) { const y = (r + 0.5) * H, q = 0.2 * m.aus; if ((r + m.x + m.z) & 1) { P(-0.26, q, y, i++); P(0.26, q, y, i++); P(0.02, -q, y, i++); } else { P(0.04, q, y, i++); P(-0.24, -q, y, i++); P(0.26, -q, y, i++); } }
  return { T: m.h, fuss: H, mauer: 1, saat, fuge: 0.03, tiefe: y => (y > m.h - 0.02 ? 0.1 : 0.2), koerper: [[m.grund || eck(-m.w[3], m.w[1], -m.w[2], m.w[0]), -0.1, m.h - 0.035]], ordne(A) {
    let br = 0; for (const c of A.B) { if ((c.erde > 0 || c.weich > 0.5 * c.a) && c.y1 < 0.6) c.ziel = -2; else if (c.y1 < 0.4 && c.d < 0.5 && c.a < 0.3) c.ziel = -2; else if (c.holz > 0.5 * c.a && c.y0 > m.h - 0.2 && c.d > 0.3 && c.d < 0.8 && br < 3 && c.y1 < m.h + 0.1) { c.ziel = A.neu(ART.BALKEN, {}); c.beid = 1; br++; } } krone(A, m.h); for (const c of A.B) if (c.ziel === -1 && (c.d < 0.8 || c.weich > 0.5 * c.a)) c.klein = 1; klein(A); // Erde und Gras am Fuß bleiben liegen
  }, extra(A) { lose(A, 7, 0.34, 0.3, m.h - 0.3, m.x * 7 + m.z); } };
}
// Palisade: jeder Stamm für sich, dazu die Riegel
export function planPalisade() {
  return { palisade: 1, saat: [], ordne(A) { const S = [], frei = c => { let m = null; for (const s of S) if (hypot(s.x - c.cx, s.z - c.cz) < 0.075) m = s; return m; }, L = A.B.filter(c => c.holz > 0.5 * c.a).sort((a, b) => b.y1 - b.y0 - a.y1 + a.y0); let rest = -1; for (const c of A.B) c.ziel = -2; for (const c of L) { const h = c.y1 - c.y0, br = max(c.x1 - c.x0, c.z1 - c.z0); if (h > 0.5 && br < 0.42) { let s = frei(c); if (!s && A.Z.length < 24) S.push(s = { x: c.cx, z: c.cz, i: A.neu(ART.STAMM, {}) }); c.ziel = s ? s.i : rest; } else if (br < 0.42 && frei(c)) c.ziel = frei(c).i; else if (br > 0.42 && h < 0.4 && c.y0 > 0.2) c.ziel = rest = A.neu(ART.BALKEN, {}); } } };
}

// Bewegliche Teile (Mühlenflügel, Kran, Kranz) liegen in ihrem eigenen Raum bei. Wo sie gerade stehen, sagt erst der Fall (Z.teil = laufende Nummer)
function lauf(A, P) { let n = 0; for (const e of P || []) { if (e.p.when === 'gate') continue; const q = quelle(e.geo); for (let k = 0; k < e.at.length; k++, n++) { if (A.Z.length > MAXZ - 2) continue; const z = A.neu(ART.BALKEN, { teil: n }); for (let v = 0; v < q.n; v++) A.b.q(ecke(q, v), z); } } }

// ---------- Häuser: Dach als Block, Wände je Seite, Dachbalken; alles am Boden bleibt liegen ----------
export function planHaus(stein = 0, teile, stairs = false) {
  return { haus: 1, schale: 1, innen: mal(F.lehm, 0.95), innenLage: LAY.PLASTER, kante: stein ? F.pale : F.hell, saat: [], tiefe: () => 0.2, *vor(A) {
    // Keep thin treads intact so new fracture faces cannot protrude through the walking surface.
    if (stairs) for (const c of A.B) if (c.y1 - c.y0 < 0.08) c.klein = 1;
    const { B, S } = A; let D = B.filter(c => c.dach > 0.7 && c.dach > 0.3 * c.a && c.d > 0.7); if (!D.length) D = B.filter(c => c.weich > 0.6 * c.a && c.a > 1 && c.y1 > 1 && c.d > 0.9); // Zelte und Marktstände: die Plane ist das Dach
    const hoch = max(...B.filter(c => c.d < 9 && c.a > 0.15).map(c => c.y1)), W = B.filter(c => !D.includes(c) && c.mauer + c.holz > 1.1 && c.y1 > 0.75 && c.d > 0.8 && c.y1 - c.y0 > 0.4); A.hoch = hoch; A.D = D;
    for (const c of B) c.g = -1; for (const d of D) { for (const c of B) if (!W.includes(c) && c.cx > d.x0 - 0.15 && c.cx < d.x1 + 0.15 && c.cz > d.z0 - 0.15 && c.cz < d.z1 + 0.15 && c.y0 > d.y0 - 0.12) c.g = 1; d.g = 1; }
    const flaeche = W.reduce((s, c) => s + c.a, 0) + 1, dfl = D.reduce((s, c) => s + c.a, 0) + 1, sw = max(1.5, sqrt(flaeche / 22)), sd = max(1.35, sqrt(dfl / 18)), dazu = (x, y, z, g, art, o) => { if (S.length > 52) return; for (const s of S) if ((s[3] || 0) === g && hypot(s[0] - x, s[1] - y, s[2] - z) < (g ? min(sd, 1.2) : sw) * 0.5) return; S.push([x, y, z, g, art]); (A.info ||= [])[S.length - 1] = o; };
    for (const c of [...W].sort((a, b) => b.a - a.a)) { const lx = c.x1 - c.x0, lz = c.z1 - c.z0, ny = max(1, round((c.y1 - c.y0) / 1.7)), nx = max(1, round(lx / sw)), nz = max(1, round(lz / sw)); for (let j = 0; j < ny; j++) { const y = c.y0 + (c.y1 - c.y0) * (j + 0.5) / ny; if (min(lx, lz) < 0.35) { const n = lx > lz ? nx : nz; for (let i = 0; i < n; i++) dazu(lx > lz ? c.x0 + lx * (i + 0.5) / n : c.cx, y, lx > lz ? c.cz : c.z0 + lz * (i + 0.5) / n, 0, ART.WAND, { nx: lx > lz ? 0 : 1, nz: lx > lz ? 1 : 0 }); continue; }
      for (const s of [1, -1]) { for (let i = 0; i < nx; i++) dazu(c.x0 + lx * (i + 0.5) / nx, y, s > 0 ? c.z1 : c.z0, 0, ART.WAND, { nx: 0, nz: s, fx: c.cx, fz: s > 0 ? c.z1 : c.z0 }); for (let i = 0; i < nz; i++) dazu(s > 0 ? c.x1 : c.x0, y, c.z0 + lz * (i + 0.5) / nz, 0, ART.WAND, { nx: s, nz: 0, fx: s > 0 ? c.x1 : c.x0, fz: c.cz }); } } yield; }
    for (const c of D.sort((a, b) => b.a - a.a)) { const lx = c.x1 - c.x0, lz = c.z1 - c.z0, breit = c.a > 2.5, nx = max(breit && lx <= lz ? 2 : 1, round(lx / sd)), nz = max(breit && lz < lx ? 2 : 1, round(lz / sd)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = (i + 0.5) / nx - 0.5, v = (j + 0.5) / nz - 0.5; dazu(c.cx + u * lx, c.y0 + (c.y1 - c.y0) * (1 - 1.2 * (lx > lz ? abs(v) : abs(u)) - 0.15), c.cz + v * lz, 1, ART.DACH, {}); } }
    { const q = A.q, nah = new Float32Array(S.length); for (let t = 0; t < A.von.length; t++) { const c = B[A.von[t]]; if (!W.includes(c)) continue; const a = t * 9, P = q.p, x = (P[a] + P[a + 3] + P[a + 6]) / 3, y = (P[a + 1] + P[a + 4] + P[a + 7]) / 3, z = (P[a + 2] + P[a + 5] + P[a + 8]) / 3; let k = -1, d = 1e9; for (let i = 0; i < S.length; i++) { if (S[i][3]) continue; const e = (S[i][0] - x) ** 2 + (S[i][1] - y) ** 2 + (S[i][2] - z) ** 2; if (e < d) { d = e; k = i; } } if (k >= 0) nah[k] += hypot((P[a + 4] - P[a + 1]) * (P[a + 8] - P[a + 2]) - (P[a + 5] - P[a + 2]) * (P[a + 7] - P[a + 1]), (P[a + 5] - P[a + 2]) * (P[a + 6] - P[a]) - (P[a + 3] - P[a]) * (P[a + 8] - P[a + 2]), (P[a + 3] - P[a]) * (P[a + 7] - P[a + 1]) - (P[a + 4] - P[a + 1]) * (P[a + 6] - P[a])) / 2; if ((t & 511) === 511) yield; }
      for (let i = S.length - 1; i >= 0; i--) if (!S[i][3] && nah[i] < 0.7) { S.splice(i, 1); A.info.splice(i, 1); } } // Splittersaat ohne eigene Wandfläche wieder streichen
    if (!S.some(s => !s[3])) S.push([0, 0.4, 0, 0, ART.BODEN]); if (!S.some(s => s[3] === 1)) for (const c of B) c.g = -1; const inW = c => W.some(w => c.cx > w.x0 - 0.25 && c.cx < w.x1 + 0.25 && c.cz > w.z0 - 0.25 && c.cz < w.z1 + 0.25); A.boden = c => c.g < 0 && !W.includes(c) && c.y1 < 1.3 && !inW(c);
  }, ordne(A) { let bo = -1; for (const c of A.B) { if (c.sway && c.y1 - c.y0 > 0.8) { c.klein = 1; continue; } if (A.boden(c)) { if (c.erde > 0 && c.y1 < 0.12) { c.ziel = -2; continue; } if (bo < 0) bo = A.neu(ART.BODEN, {}); c.ziel = bo; } else if (c.d < 0.85 || c.weich > 0.6 * c.a) c.klein = 1; } klein(A); (A.info || []).forEach((o, i) => { if (A.Z[i] && o) Object.assign(A.Z[i], o); }); },
  extra(A) { lauf(A, teile); let i = 0; for (const c of A.D.slice(0, 3)) { const lx = c.x1 - c.x0, lz = c.z1 - c.z0, n = A.D.length > 1 ? 4 : 8, quer = lx > lz, L = min(quer ? lz : lx, 2.6) * 0.86; for (let k = 0; k < n && A.Z.length < MAXZ - 2; k++, i++) { const t = (k + 0.5) / n - 0.5, z = A.neu(ART.BALKEN, {}), y = c.y0 + 0.12 + 0.3 * (k & 1); if (quer) balkenQ(A.b, z, c.cx + t * lx * 0.86, y, c.cz, L, i); else balken(A.b, z, c.cx, y, c.cz + t * lz * 0.86, L, 0.11, mal(F.holz, 0.85 + 0.4 * hash2(i, 3, 491)), i); } } } };
}
const balkenQ = (b, z, x, y, w, l, sd) => { const n = b.n; balken(b, z, 0, 0, 0, l, 0.11, mal(F.holz, 0.85 + 0.4 * hash2(sd, 3, 491)), sd); for (let v = n; v < b.n; v++) { const a = v * 3, d = v * 4, X = b.p[a], Zz = b.p[a + 2], N = b.k[d], K = b.k[d + 2]; b.p[a] = Zz + x; b.p[a + 1] += y; b.p[a + 2] = -X + w; b.k[d] = K; b.k[d + 2] = -N; } }; // Balken längs z

// ---------- Holztürme, Tore aus Holz, Masten und Standbilder: kippen starr, dann brechen Beine und Aufbau ----------
export function planMast(h, breit, T = h, teile) {
  const r = breit / 2, holz = h > 3.4 && breit > 1.2, saat = []; if (holz) { for (const [a, c] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) saat.push([a * r * 0.85, T * 0.17, c * r * 0.85, 0, FUSS]); for (const s of [-1, 1]) saat.push([s * r * 0.5, T * 0.55, 0.1 * s, 0, BLOCK]); for (const [a, c] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) saat.push([a * r * 0.55, T + 0.2, c * r * 0.55, 0, BLOCK]); } else if (breit > 1.4 && T > 2) { for (let i = 0; i < 6; i++) saat.push([-r + breit * (i + 0.5) / 6, T * 0.45, 0, 0, BLOCK]); for (let i = 0; i < 4; i++) saat.push([-r + breit * (i + 0.5) / 4, T + 0.3, 0.1, 0, BLOCK]); } else saat.push([0, h * 0.16, 0, 0, FUSS], [0, h * 0.62, 0, 0, BLOCK]);
  return { mast: 1, T, saat, extra(A) { lauf(A, teile); }, tiefe: () => 0.06, ordne(A) { if (T !== h || holz) krone(A, T); for (const c of A.B) { if (c.ziel === -1 && c.y1 < 0.7 && c.d < 0.7) c.ziel = -2; else if (c.ziel === -1 && (c.d < 0.9 || c.weich > 0.5 * c.a)) c.klein = 1; } klein(A); } };
}

// Vorrat loser Stücke für Treffer: behauene Quader wie in der Ringmauer, grober Bruch und halbe Zinnen mit Abdeckplatte. Alle um den Ursprung gebaut
export function splittersatz() {
  const b = new Puffer(4000), Z = [], neu = o => { Z.push({ art: ART.STEIN, ...o }); return Z.length - 1; }, ton = i => mal(mix(F.stone, hash2(i, 1, 495) > 0.55 ? F.warm : F.grau, 0.55 * hash2(i, 2, 495)), 0.9 + 0.2 * hash2(i, 3, 495));
  for (let i = 0; i < 26; i++) { const z = neu(), g = 0.8 + 0.5 * hash2(i, 5, 497); stein(b, z, 0, 0, 0, 0.17 * g, 0.105 * g, 0.12 * g, ton(i), i * 3 + 1, 0.07, LAY.PLAIN, 0); } for (let i = 0; i < 22; i++) { const z = neu(), g = 0.7 + 0.6 * hash2(i, 7, 497); stein(b, z, 0, 0, 0, 0.12 * g, 0.085 * g, 0.1 * g, mal(F.core, 0.85 + 0.25 * hash2(i, 9, 497)), i * 5 + 2, 0.34, LAY.RUBBLE, 1); }
  for (let i = 0; i < 12; i++) { const z = neu({ zinne: 1 }), w = 0.2 + 0.08 * hash2(i, 11, 497), h = 0.2 + 0.05 * hash2(i, 13, 497), c = ton(i + 40); stein(b, z, 0, 0, 0, w, h, 0.095, c, i * 7 + 3, 0.1, LAY.ASHLAR, 0); stein(b, z, 0, h + 0.03, 0, w + 0.03, 0.035, 0.13, mal(F.stone, 1.05), i * 7 + 4, 0.05, LAY.PLAIN, 0); } // Zinnenstück
  // dieselben Stücke aus Backstein: Brocken im Verband, einzelne Ziegel, halbe Zinnen
  const rot = i => mal(mix(P.brick, hash2(i, 1, 501) > 0.5 ? P.brickDark : P.brickPale, 0.6 * hash2(i, 2, 501)), 0.95 + 0.25 * hash2(i, 3, 501));
  for (let i = 0; i < 16; i++) { const z = neu({ ziegel: 1 }), g = 0.75 + 0.55 * hash2(i, 5, 503), einzeln = i % 3 === 2; stein(b, z, 0, 0, 0, (einzeln ? 0.13 : 0.17) * g, (einzeln ? 0.05 : 0.11) * g, (einzeln ? 0.065 : 0.13) * g, rot(i), i * 3 + 101, einzeln ? 0.04 : 0.16, einzeln ? LAY.PLAIN : LAY.BRICK, 0); }
  for (let i = 0; i < 6; i++) { const z = neu({ zinne: 1, ziegel: 1 }), w = 0.2 + 0.08 * hash2(i, 11, 503), h = 0.2 + 0.05 * hash2(i, 13, 503); stein(b, z, 0, 0, 0, w, h, 0.095, rot(i + 40), i * 7 + 103, 0.1, LAY.BRICK, 0); }
  const g = messen(b, Z); while (!g.next().done); return { g: b.geometrie(), Z };
}
