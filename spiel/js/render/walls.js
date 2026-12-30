// Mauern, Palisaden, Graeben und Pechspuren (Vertrag 4.4).
// Die Geometrie entsteht je Block (16x16 Kacheln) direkt in Zahlenfeldern, damit ein Neubau nur wenige Millisekunden dauert.
// Kantenrahmen: s laengs der Kante (nach rechts, von aussen gesehen), y Hoehe, o nach aussen ab der Kachelkante (negativ = in die Kachel hinein).
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, varying, texture, positionWorld, cameraPosition, vec2, vec3, float, mix, smoothstep, max, abs, dot, normalize, pow, reflect, transformNormalToView } from '../../lib/three.tsl.js';
import { LAY, LAY_SCALE } from './textures.js';
import { lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U, skyColor, shadowWithClouds, noiseTex } from './atmos.js';
import { hash2 } from '../core/rng.js';
import { vnoise } from '../core/noise.js';
import { BLD, WALL_BY_K } from '../data/buildings.js';
import { plattform } from '../data/turmformen.js';
import { teamHex } from '../data/teams.js';
import { WALL_MAX } from '../data/balance.js';
import { stufe } from '../sim/bresche.js';
import { bauseite } from './bresche-bohlwerk.js';
import { schaden } from './bresche-mauer.js';
import { ZINNE } from './masse.js';
import { schraege } from './schraege.js';
import { graben } from './graben.js';
import { mauerstoffe } from './mauer-orden.js';
import { holzmauer } from './mauer-holz.js';
import { faden, grenze, aufMauer, davor, anWand, kachelBei, krone, neben, strahl, flucht, ort, liegt, steht, ereignis } from './mauer-wuchs.js';
import { beiwerk, mauerhaut } from './mauer-beiwerk.js';
import { abschnitt } from '../sim/mauerwuchs.js';
import { Bauschau, FRISCH } from './mauer-bau.js';
import { ZU } from '../sim/flickwerk.js';

const BS = 16, CONN = 0, INNER = 1, OUTER = 2, RAW = 3, DOCK = 4, PLAIN = 5; // Blockgroesse; Kantenarten: verbunden, innen, aussen, Bruchkante, Turm/Tor, schlicht (Treppe, Ausguck)
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], CXO = [0, 1, 1, 0], CZO = [1, 1, 0, 0]; // Richtungen wie rot 0..3; Ecke d = linkes Ende der Kante d
const IN = -0.10, PT = 0.20, GAP = 0.21, WALKUP = 1.62;   // Mauerflucht, Dicke der Brustwehr, halbe Zinnenluecke, groesste Treppe vor Turm oder Tor (hoeher: Pforte)
export const C = { // gemeinsame Farben für Mauern, Schutt und Schäden
  stone: lin('#a89f8c'), grey: lin('#958f81'), warm: lin('#b3a17f'), plinth: lin('#6f695d'), cap: lin('#8f8777'), deck: lin('#857c6b'), low: lin('#9f957f'), lowDeck: lin('#857c6b'), core: lin('#786c5a'), crack: lin('#3a332b'),
  moss: lin('#5d6338'), board: lin('#7d6b52'), boardGrey: lin('#7d7466'), beam: lin('#5a4a3a'), log: lin('#74614c'), logGrey: lin('#7d7466'), logPale: lin('#a08a66'), char: lin('#332d28'),
  earth: lin('#5e4c38'), mud: lin('#4f4334'), turf: lin('#586330'), ivy: lin('#4b5c2c'), ivyDark: lin('#3b4b26'), tar: lin('#191512'), rope: lin('#a1906c'), pale: lin('#d6cdb9'), gold: P.gold, iron: P.iron,
};

// ---------- Schreibpuffer, wird fuer alle Bloecke wiederverwendet ----------
const STEIN = new Set([LAY.ASHLAR, LAY.RUBBLE, LAY.PLAIN, LAY.COBBLE, LAY.BRICK, LAY.PLASTER]), HOLZ = new Set([LAY.TIMBER, LAY.BARK, LAY.PLANKS]), EINS = [1, 1, 1], LR = [0, 0, 0, 0];
class Buf {
  constructor(v = 60000) { this.cap = 0; this.icap = 0; this.grow(v); this.K = [1, 1, 1, 1]; this.A = [1, 1, 1, 1]; this.M = [0, 0, 0, 0]; this.W = [0, 0, 0, 0]; this.reset(); }
  grow(v) {
    const g = (old, n, T) => { const a = new T(n); if (old) a.set(old); return a; };
    this.cap = v; this.p = g(this.p, v * 3, Float32Array); this.nn = g(this.nn, v * 3, Float32Array); this.u = g(this.u, v * 2, Float32Array); this.c = g(this.c, v * 3, Float32Array); this.x = g(this.x, v * 4, Float32Array); this.i = g(this.i, v * 2, Uint32Array);
  }
  reset() { this.n = 0; this.ni = 0; this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; this.lay = 0; this.grain = -1; this.sway = null; this.warp = null; this.linie = null; this.ton = null; this.jung = null; this.stoff = null; this.marken = this.lagen = this.jeLog = this.rest = null; this.zellen = 2; this.fest = null; this.neuwand = this.neuholz = this.ohneLaub = this.ohneLog = false; this.r = this.g = this.b = 1; this.mr = this.mg = this.mb = 1; this.k(1); this.a(1, 1); this.m(0, 0); this.w(0, 0, 0, 0); }
  // warp(x, y, z): Versatz der geneigten Wand laengs (wx, wz), Textur und Normale bleiben gerade
  // Grundfarbe, optional zweite Farbe, die ueber m() eingemischt wird
  // stoff: Bauweise des Bauherrn, uebersetzt Stein in Backstein (mauer-orden.js)
  // linie: Mauerzug, der das gerade Stueck auf seine geschwungene Linie legt (mauer-wuchs.js). ton: Steinton des Bauabschnitts [r, g, b], gilt nur fuer Stein und Putz. jung: Ton des Backsteins ueber einer geflickten Bresche
  col(c, lay = this.lay, c2) { if (this.stoff) { const q = this.stoff.farbe(c, lay, c2); c = q.c; lay = q.lay; c2 = q.c2; } const t = this.jung && lay === LAY.BRICK ? this.jung : this.ton && STEIN.has(lay) ? this.ton : this.neuholz && HOLZ.has(lay) ? FRISCH.holz : EINS; this.r = c[0] * t[0]; this.g = c[1] * t[1]; this.b = c[2] * t[2]; this.lay = lay; if (c2) { this.mr = c2[0] * t[0]; this.mg = c2[1] * t[1]; this.mb = c2[2] * t[2]; } else this.m(0); return this; }
  stueck(m) { this.marken?.push(this.n, m); } // ab hier gehört alles zu einem Stück mit eigener Zeit und eigenem Weg (mauer-bau.js). marken und lagen sind sonst leer
  als(y = null) { this.fest = y; } // Beim Wachsen erscheint alles Folgende als Ganzes, sobald die Mauer bis zur Höhe y steht: Ein Stein am Hang kommt nicht vor der Erde, auf der er liegt. Ohne y gilt wieder jede Ecke für sich
  k(a, b = a, c = b, d = a) { const K = this.K; K[0] = a; K[1] = b; K[2] = c; K[3] = d; return this; }           // Helligkeit je Ecke
  a(lo, hi = lo) { const A = this.A; A[0] = A[1] = lo; A[2] = A[3] = hi; return this; }                              // Umgebungsverdeckung unten, oben
  m(a, b = a, c = 0, d = 0) { const M = this.M; M[0] = a; M[1] = b; M[2] = c; M[3] = d; return this; }              // Anteil der zweiten Farbe je Ecke
  w(a, b, c, d) { const W = this.W; W[0] = a; W[1] = b; W[2] = c; W[3] = d; return this; }                           // Farbton je Ecke: > 0 waermer, < 0 kuehler
  frame(cx, cz, d) { this.cx = cx; this.cz = cz; this.nx = DX[d]; this.nz = DZ[d]; this.rx = DZ[d]; this.rz = -DX[d]; return this; }
  vert(x, y, z, nx, ny, nz, u, v, i) {
    if (this.warp) { const q = this.warp(x, y, z); x += this.wx * q; z += this.wz * q; } const weht = this.sway ? this.sway(x, y, z) : 0; if (this.linie) { this.linie.lege(x, z, LR); x = LR[0]; z = LR[1]; const q = nx; nx = -LR[3] * q - LR[2] * nz; nz = LR[2] * q - LR[3] * nz; }
    const n = this.n++, p = n * 3, k = this.K[i], m = this.M[i], w = this.W[i] * k; this.p[p] = x; this.p[p + 1] = y; this.p[p + 2] = z; this.nn[p] = nx; this.nn[p + 1] = ny; this.nn[p + 2] = nz; this.u[n * 2] = u; this.u[n * 2 + 1] = v;
    this.c[p] = (this.r + (this.mr - this.r) * m) * (k + w); this.c[p + 1] = (this.g + (this.mg - this.g) * m) * k; this.c[p + 2] = (this.b + (this.mb - this.b) * m) * (k - w);
    const q = n * 4; this.x[q] = this.lay; this.x[q + 1] = this.A[i]; this.x[q + 2] = this.neuwand ? -1 : weht; this.x[q + 3] = 0; if (this.lagen) this.lagen.push(((this.fest ?? y) - this.unten) / this.hoehe, this.beginn, this.takt, this.zellen); // neuwand: -1 = noch kein Moos und kein Schlamm (material.js)
    if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; if (z < this.z0) this.z0 = z; if (z > this.z1) this.z1 = z;
  }
  // Viereck gegen den Uhrzeigersinn. Textur wird in Weltmass aufprojiziert, dadurch laufen Steinlagen ueber Kachelgrenzen durch
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    if (this.ohneLaub && this.lay === LAY.LEAF) return; if (this.n + 4 > this.cap) this.grow(Math.ceil(this.cap * 1.6));
    const ux = cx - ax, uy = cy - ay, uz = cz - az, vx = dx - bx, vy = dy - by, vz = dz - bz; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
    const s = 1 / LAY_SCALE[this.lay], g = this.grain; let ua = 0, va = 1; if (Math.abs(ny) > 0.72) va = 2; else if (Math.abs(nx) > Math.abs(nz)) ua = 2; if (g >= 0 && ua === g) { ua = va; va = g; }
    const o = this.n, w = (x, y, z, i) => this.vert(x, y, z, nx, ny, nz, (ua === 0 ? x : ua === 1 ? y : z) * s, (va === 0 ? x : va === 1 ? y : z) * s, i);
    w(ax, ay, az, 0); w(bx, by, bz, 1); w(cx, cy, cz, 2); w(dx, dy, dz, 3); const I = this.i; let q = this.ni; I[q++] = o; I[q++] = o + 1; I[q++] = o + 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 3; this.ni = q;
  }
  // Viereck und Quader im Kantenrahmen
  fq(s0, y0, o0, s1, y1, o1, s2, y2, o2, s3, y3, o3) {
    const { cx, cz, rx, rz, nx, nz } = this; o0 += 0.5; o1 += 0.5; o2 += 0.5; o3 += 0.5;
    this.quad(cx + rx * s0 + nx * o0, y0, cz + rz * s0 + nz * o0, cx + rx * s1 + nx * o1, y1, cz + rz * s1 + nz * o1, cx + rx * s2 + nx * o2, y2, cz + rz * s2 + nz * o2, cx + rx * s3 + nx * o3, y3, cz + rz * s3 + nz * o3);
  }
  // f: 1 aussen, 2 innen, 4 links, 8 rechts, 16 oben, 32 unten
  fb(s0, s1, y0, y1, o0, o1, f = 31) {
    if (f & 1) this.fq(s0, y0, o1, s1, y0, o1, s1, y1, o1, s0, y1, o1); if (f & 2) this.fq(s1, y0, o0, s0, y0, o0, s0, y1, o0, s1, y1, o0);
    if (f & 4) this.fq(s0, y0, o0, s0, y0, o1, s0, y1, o1, s0, y1, o0); if (f & 8) this.fq(s1, y0, o1, s1, y0, o0, s1, y1, o0, s1, y1, o1);
    if (f & 16) this.fq(s0, y1, o1, s1, y1, o1, s1, y1, o0, s0, y1, o0); if (f & 32) this.fq(s0, y0, o0, s1, y0, o0, s1, y0, o1, s0, y0, o1);
  }
  // loser Stein: gedrehter, nach oben verjuengter Quader
  stone(px, py, pz, hx, hy, hz, yaw, tilt = 0) {
    // A loose stone is rigid, even at the inside of a tight bend.
    const strip = this.linie, warp = this.warp;
    if (strip) {
      if (warp) { const shift = warp(px, py, pz); px += this.wx * shift; pz += this.wz * shift; this.warp = null; }
      strip.lege(px, pz, LR);
      px = LR[0]; pz = LR[1]; yaw -= Math.atan2(LR[2], -LR[3]);
      this.linie = null;
    }
    const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), Q = [];
    for (let j = -1; j < 2; j += 2) for (const [i, k] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const t = j > 0 ? 0.78 : 1, a = i * hx * t, b = j * hy, e = k * hz * t; Q.push(px + c * ct * a - c * st * b + s * e, py + st * a + ct * b, pz - s * ct * a + s * st * b + c * e); }
    const f = (a, b, d, e) => this.quad(Q[a * 3], Q[a * 3 + 1], Q[a * 3 + 2], Q[b * 3], Q[b * 3 + 1], Q[b * 3 + 2], Q[d * 3], Q[d * 3 + 1], Q[d * 3 + 2], Q[e * 3], Q[e * 3 + 1], Q[e * 3 + 2]);
    f(0, 1, 5, 4); f(1, 2, 6, 5); f(2, 3, 7, 6); f(3, 0, 4, 7); f(4, 5, 6, 7); this.linie = strip; this.warp = warp;
  }
  // Rundholz zwischen zwei Punkten, tip = Laenge der angespitzten Spitze (0 = gerade gesaegt)
  log(ax, ay, az, bx, by, bz, r, tip, seg = 6, tipCol = C.logPale, capStart = false) {
    if (this.ohneLog) return; if (this.jeLog) { const m = this.jeLog(ay, ax, az, by); this.stueck(m); if (m.tief !== undefined) ay = m.tief; }
    if (this.n + seg * 8 > this.cap) this.grow(Math.ceil(this.cap * 1.6));
    let dx = bx - ax, dy = by - ay, dz = bz - az; const len = Math.hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len;
    let ux = 1, uy = 0, uz = 0; if (Math.abs(dx) > 0.8) { ux = 0; uz = 1; } let t = ux * dx + uy * dy + uz * dz; ux -= t * dx; uy -= t * dy; uz -= t * dz; t = 1 / Math.hypot(ux, uy, uz); ux *= t; uy *= t; uz *= t; const wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux; // w = d x u
    const s = 1 / LAY_SCALE[this.lay], base = this.n, I = this.i, sl = tip > 0 ? r / tip : 0, L = this.lay, r0 = this.r, g0 = this.g, b0 = this.b;
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28319, c = Math.cos(a), e = Math.sin(a), nx = ux * c + wx * e, ny = uy * c + wy * e, nz = uz * c + wz * e, v = i / seg * r * 6.28 * s; this.vert(ax + nx * r, ay + ny * r, az + nz * r, nx, ny, nz, v, 0, 0); this.vert(bx + nx * r, by + ny * r, bz + nz * r, nx, ny, nz, v, len * s, 2); }
    let q = this.ni; for (let i = 0; i < seg; i++) { const o = base + i * 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 3; I[q++] = o; I[q++] = o + 3; I[q++] = o + 1; }
    this.col(tipCol, LAY.TIMBER); const cap = this.n, h = tip > 0 ? tip : 0;
    for (let i = 0; i <= seg; i++) { const a = i / seg * 6.28319, c = Math.cos(a), e = Math.sin(a); let nx = ux * c + wx * e, ny = uy * c + wy * e, nz = uz * c + wz * e; const x = bx + nx * r, y = by + ny * r, z = bz + nz * r; nx += dx * sl * 1.2; ny += dy * sl * 1.2; nz += dz * sl * 1.2; if (!tip) { nx = dx; ny = dy; nz = dz; } const m = 1 / Math.hypot(nx, ny, nz); this.vert(x, y, z, nx * m, ny * m, nz * m, i / seg, 0, 2); this.vert(bx + dx * h, by + dy * h, bz + dz * h, nx * m, ny * m, nz * m, i / seg, 0.2, 2); }
    for (let i = 0; i < seg; i++) { const o = cap + i * 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 1; }
    if (capStart) {
      const start = this.n;
      for (let i = 0; i < seg; i++) {
        const a = i / seg * 6.28319, c = Math.cos(a), e = Math.sin(a);
        this.vert(ax + (ux * c + wx * e) * r, ay + (uy * c + wy * e) * r, az + (uz * c + wz * e) * r, -dx, -dy, -dz, c * r * s, e * r * s, 0);
        if (i > 1) { I[q++] = start; I[q++] = start + i; I[q++] = start + i - 1; }
      }
    }
    this.ni = q; this.lay = L; this.r = r0; this.g = g0; this.b = b0; if (this.jeLog) this.stueck(this.rest);
  }
  // unveraenderte Kachel aus der alten Blockgeometrie uebernehmen: Ecken v0..v1, Indizes i0..i1
  take(o, v0, v1, i0, i1) {
    const n = v1 - v0, at = this.n, d = at - v0, A = o.attributes; if (at + n > this.cap) this.grow(Math.ceil((at + n) * 1.6)); this.p.set(A.position.array.subarray(v0 * 3, v1 * 3), at * 3); this.nn.set(A.normal.array.subarray(v0 * 3, v1 * 3), at * 3); this.u.set(A.uv.array.subarray(v0 * 2, v1 * 2), at * 2); this.c.set(A.color.array.subarray(v0 * 3, v1 * 3), at * 3); this.x.set(A.aux.array.subarray(v0 * 4, v1 * 4), at * 4);
    const I = this.i, S = o.index.array; let t = this.ni; for (let q = i0; q < i1; q++) I[t++] = S[q] + d; this.ni = t; this.n += n;
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.nn.slice(0, n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.u.slice(0, n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, n * 3), 3)); g.setAttribute('aux', new THREE.BufferAttribute(this.x.slice(0, n * 4), 4));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1)); return bounds(g, this);
  }
}
const bounds = (g, b) => { g.boundingBox = new THREE.Box3(new THREE.Vector3(b.x0, b.y0, b.z0), new THREE.Vector3(b.x1, b.y1, b.z1)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g; };
const merge = (b, g) => { if (!g) return; const m = g.boundingBox.min, M = g.boundingBox.max; b.x0 = Math.min(b.x0, m.x); b.y0 = Math.min(b.y0, m.y); b.z0 = Math.min(b.z0, m.z); b.x1 = Math.max(b.x1, M.x); b.y1 = Math.max(b.y1, M.y); b.z1 = Math.max(b.z1, M.z); };
// Wasserflaeche: nur Lage und Tiefe, je Kachel ein gleichartiges Gitter
const SUB = 6, WV = (SUB + 1) * (SUB + 1), WI = SUB * SUB * 6; let WIX = null;
class WBuf {
  constructor() { this.p = new Float32Array(BS * BS * WV * 3); this.d = new Float32Array(BS * BS * WV); this.reset(); }
  reset() { this.n = 0; this.t = 0; this.x0 = this.y0 = this.z0 = 1e9; this.x1 = this.y1 = this.z1 = -1e9; }
  v(x, y, z, d) { const n = this.n++, p = this.p; p[n * 3] = x; p[n * 3 + 1] = y; p[n * 3 + 2] = z; this.d[n] = d; if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; if (z < this.z0) this.z0 = z; if (z > this.z1) this.z1 = z; }
  take(g, t) { this.p.set(g.attributes.position.array.subarray(t * WV * 3, (t + 1) * WV * 3), this.n * 3); this.d.set(g.attributes.dep.array.subarray(t * WV, (t + 1) * WV), this.n); this.n += WV; this.t++; }
  geometry() {
    if (!WIX) { WIX = new Uint16Array(BS * BS * WI); let q = 0; for (let t = 0; t < BS * BS; t++) for (let j = 0; j < SUB; j++) for (let k = 0; k < SUB; k++) { const o = t * WV + j * (SUB + 1) + k, e = o + SUB + 1; WIX[q++] = o; WIX[q++] = e; WIX[q++] = e + 1; WIX[q++] = o; WIX[q++] = e + 1; WIX[q++] = o + 1; } }
    const g = new THREE.BufferGeometry(), n = this.n, nn = new Float32Array(n * 3); for (let i = 1; i < n * 3; i += 3) nn[i] = 1; g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.setAttribute('dep', new THREE.BufferAttribute(this.d.slice(0, n), 1)); g.setIndex(new THREE.BufferAttribute(WIX.slice(0, this.t * WI), 1)); return bounds(g, this);
  }
}

// ---------- Quader der Mauertextur: liefert den Umriss des Steins an der Stelle (u, y) in Weltmass ----------
const ROWS = [0, 0.115, 0.245, 0.365, 0.5, 0.61, 0.745, 0.87, 1], LS = LAY_SCALE[LAY.ASHLAR], R4 = [0, 0, 0, 0];
function ashlar(u, y) {
  const iy = Math.floor(y / LS), v = y / LS - iy; let r = 0; while (v >= ROWS[r + 1]) r++;
  const off = (r % 2) * 0.1 + hash2(r, 3) * 0.06, uu = u / LS + off, iu = Math.floor(uu), q = (uu - iu) * 5, k = Math.floor(q), f = q - k; let a = 0, b = 1;
  if (hash2(k, r, 9) > 0.72) { const s = 0.38 + 0.24 * hash2(k, r, 10); if (f < s) b = s; else a = s; }
  R4[0] = (iu + (k + a) / 5 - off) * LS; R4[1] = (iu + (k + b) / 5 - off) * LS; R4[2] = (iy + ROWS[r]) * LS; R4[3] = (iy + ROWS[r + 1]) * LS; return R4;
}
const rowTop = y => { const q = y / LS + 1e-4, iy = Math.floor(q), v = q - iy; let r = 0; while (v >= ROWS[r + 1]) r++; return (iy + ROWS[r + 1]) * LS; }; // Oberkante der Steinlage

// Zwischenspeicher je Kachel: Bodenhoehe, Helligkeit, Moosanteil je Ecke; Kantenart, Ueberstand und Hoehe des Anschlusses je Kante
const G = [0, 0, 0, 0], TW = [0, 0, 0, 0], TN = [0, 0, 0, 0], MS = [0, 0, 0, 0], WR = [0, 0, 0, 0], E = [0, 0, 0, 0], EX = [0, 0, 0, 0], ET = [0, 0, 0, 0];
const cornerNoise = (V, x, z) => { for (let d = 0; d < 4; d++) { const a = x + CXO[d], c = z + CZO[d]; G[d] = V.hc(a, c); TN[d] = 0.83 + 0.29 * vnoise(a * 0.23, c * 0.23, 31); TW[d] = 0.2 * vnoise(a * 0.19, c * 0.19, 43) - 0.13; MS[d] = Math.max(0, vnoise(a * 0.31, c * 0.31, 35) - 0.42) * 1.5; WR[d] = Math.max(0, vnoise(a * 0.17, c * 0.17, 39) - 0.4) * 1.1; } };

// ---------- Steinmauer (2 niedrig, 3 Ringmauer) ----------
function stoneTile(V, b, x, z, i) {
  const w = V.world, ring = w.wk[i] === 3, T = V.topOf(i), cx = x + 0.5, cz = z + 0.5, st = V.stage(i);
  cornerNoise(V, x, z); for (let d = 0; d < 4; d++) { E[d] = (V.cls[i] >> (4 * d)) & 15; EX[d] = 0; ET[d] = 0; if (E[d] === DOCK) { const q = V.dockAt(x + DX[d], z + DZ[d]); EX[d] = q ? q.ext(x, z, d) : 0.1; ET[d] = q ? q.top : 0; } }
  if (V.dia[i]) return SCHRAEG.kachel(V, b, x, z, i, T, ring, st); // Treppenkachel einer schraegen Mauer
  const tn = (TN[0] + TN[1] + TN[2] + TN[3]) / 4; if (b.stoff?.kachel) return b.stoff.kachel(V, b, x, z, i, T, ring, st, tn); if (SCHADEN.betroffen(V, i, st)) return SCHADEN.kachel(V, b, x, z, i, T, ring, st, tn); // beschädigt, neben Schaden oder neben einer Bresche: bresche-mauer.js
  // --- Laufflaeche ---
  b.grain = -1; {
    let x0 = x, x1 = x + 1, z0 = z, z1 = z + 1; if (E[1] === DOCK) x1 += EX[1]; else if (E[1]) x1 += IN; if (E[3] === DOCK) x0 -= EX[3]; else if (E[3]) x0 -= IN; if (E[0] === DOCK) z1 += EX[0]; else if (E[0]) z1 += IN; if (E[2] === DOCK) z0 -= EX[2]; else if (E[2]) z0 -= IN;
    b.col(ring ? C.deck : C.lowDeck, ring ? LAY.ASHLAR : LAY.COBBLE).k(TN[0], TN[1], TN[2], TN[3]).a(0.86).m(0).w(TW[0], TW[1], TW[2], TW[3]); b.quad(x0, T, z1, x1, T, z1, x1, T, z0, x0, T, z0);
  }
  for (let d = 0; d < 4; d++) {
    const e = E[d], L = (d + 3) & 3, R = (d + 1) & 3, kl = TN[d], kr = TN[R]; b.frame(cx, cz, d); b.grain = -1; b.w(TW[d], TW[R], TW[R], TW[d]);
    if (e === CONN || e === DOCK) { joint(V, b, x, z, i, d, T, kl, kr, ring); continue; }
    // Enden: -1 Aussenecke, 0 gerade weiter, +1 Innenecke; xl/xr = Verlaengerung in einen Turm hinein
    const el = end(V, x, z, d, L, T), er = end(V, x, z, d, R, T), cl = el.c, cr = er.c, xl = el.x, xr = er.x; const s0 = o => -0.5 + cl * o - xl, s1 = o => Math.max(s0(o), 0.5 - cr * o + xr);
    const gl = el.g ?? G[d], gr = er.g ?? G[R], ph = ring ? 0.56 : 0.3, crown = e === OUTER || e === RAW ? (ring ? T - 0.29 : T - 0.1) : ring ? T - 0.16 : T - 0.04, pl = Math.min(gl + ph, crown - 0.35), pr = Math.min(gr + ph, crown - 0.35);
    const face = ring ? C.stone : C.low, lay = ring ? LAY.ASHLAR : LAY.RUBBLE, dkl = cl > 0 ? 0.8 : 1, dkr = cr > 0 ? 0.8 : 1;
    sockel(b, d, ring, s0, s1, gl, gr, pl, pr, kl * dkl, kr * dkr, V);
    // Mauerflaeche in zwei Baendern: unten feucht und bemoost, oben mit warmem Kalkton
    const ym = Math.max(pl, pr) + 0.1 < T - 1.15 ? T - 1.15 : (crown + Math.max(pl, pr)) / 2, sA = s0(IN), sB = s1(IN);
    b.col(face, lay, C.moss).k(kl * 0.86 * dkl, kr * 0.86 * dkr, kr * 1.03 * dkr, kl * 1.03 * dkl).a(0.8, 1).m(MS[d] * 0.55, MS[R] * 0.55, 0, 0); b.fq(sA, pl + 0.045, IN, sB, pr + 0.045, IN, sB, ym, IN, sA, ym, IN);
    b.col(face, lay, C.warm).k(kl * 1.03 * dkl, kr * 1.03 * dkr, kr * 0.88 * dkr, kl * 0.88 * dkl).a(1, 0.76).m(WR[d] * 0.5, WR[R] * 0.5, WR[R], WR[d]); b.fq(sA, ym, IN, sB, ym, IN, sB, T, IN, sA, T, IN);
    if (ring) relief(V, b, x, z, d, e, null, Math.max(pl, pr) + 0.08, e === OUTER ? T - 0.35 : crown - 0.02, cl < 0 ? sA + 0.04 : cl > 0 ? sA + 0.02 : -0.62, cr < 0 ? sB - 0.04 : cr > 0 ? sB - 0.02 : 0.62, kl, kr);
    if (ring && cr < 0 && E[R] !== DOCK && straight(V, x, z, d, R)) quoins(b, pr + 0.05, e === OUTER ? T - 0.33 : crown - 0.01, kr);
    if (e === OUTER) parapet(V, b, x, z, i, d, T, ring, el, er, kl, kr);
    else if (e === INNER) (ring ? boards : coping)(V, b, x, z, d, T, L, R, el.k, er.k, xl, xr, tn);
    else if (e === PLAIN) { b.col(C.cap, LAY.PLAIN).k(kl * 1.04, kr * 1.04).a(0.9); b.fb(-0.5, 0.5, T - 0.13, T + 0.012, IN - 0.05, 0.0, 17); }
    if (e === OUTER || e === INNER) { dressing(V, b, x, z, i, d, e, ring, st, T, gl, gr, el.k, er.k, sA, sB); foot(V, b, x, z, d, gl, gr, s0(0.06), s1(0.06)); }
  }
  b.w(0, 0, 0, 0); if (ring) deckProps(V, b, x, z, T, tn);
}
// Sockel mit Anlauf und hellem Absatz. s0, s1 = Enden je nach Abstand o zur Kachelkante
// Sample the projecting edge in the same frame as the mesh, including bends.
function footing(V, b, left, right, offset) {
  const x = b.cx + b.nx * (0.5 + offset), z = b.cz + b.nz * (0.5 + offset);
  const height = s => V.ground(x + b.rx * s, z + b.rz * s);
  return Math.min(height(left), height((left + right) / 2), height(right)) - 0.18;
}
function sockel(b, d, ring, s0, s1, gl, gr, pl, pr, kl, kr, V) {
  const R = (d + 1) & 3; b.col(ring || b.stoff ? C.plinth : C.low, LAY.RUBBLE, C.moss).k(kl * 0.94, kr * 0.94, kr, kl).a(0.52, 0.86).m(MS[d] * 0.9, MS[R] * 0.9, MS[R] * 0.45, MS[d] * 0.45); b.fq(s0(0.07), gl - 0.3, 0.07, s1(0.07), gr - 0.3, 0.07, s1(-0.045), pr, -0.045, s0(-0.045), pl, -0.045);
  // Continue vertically below the shared bevel where the ground falls away.
  const left = s0(0.07), right = s1(0.07), base = footing(V, b, left, right, 0.07);
  if (base < Math.max(gl, gr) - 0.3) {
    const bottom = Math.min(base, gl - 0.3, gr - 0.3);
    b.a(0.45, 0.52).fq(left, bottom, 0.07, right, bottom, 0.07, right, gr - 0.3, 0.07, left, gl - 0.3, 0.07);
  }
  b.col(C.cap, LAY.PLAIN, C.moss).k(kl * 1.08, kr * 1.08).a(0.9).m(MS[d] * 0.8, MS[R] * 0.8, MS[R] * 0.6, MS[d] * 0.6); b.fq(s0(-0.045), pl, -0.045, s1(-0.045), pr, -0.045, s1(IN), pr + 0.045, IN, s0(IN), pl + 0.045, IN);
}
// Wie laeuft die Kante d am Ende auf der Seite S weiter? c gilt fuer den Mauerkoerper, k fuer die Krone (ein viel tieferer Nachbar bildet oben keine Innenecke)
function end(V, x, z, d, S, T) {
  const t = E[S]; if (t === DOCK) return { c: 0, k: 0, x: EX[S] }; if (t !== CONN) return { c: -1, k: -1, x: 0 }; const s = SCHRAEG.knick(V, x, z, d, S); if (s) return s;
  const X = x + DX[S] + DX[d], Z = z + DZ[S] + DZ[d], q = V.wkAt(X, Z); if (q >= 2) return { c: 1, k: V.topOf(Z * V.N + X) > T - 0.8 ? 1 : 0, x: 0 };
  const k = V.dockAt(X, Z); return { c: 0, k: 0, x: k ? k.ext(x + DX[d], z + DZ[d], S) : 0 };
}
// Ecke nur dann mit Eckquadern betonen, wenn beide Mauerzuege mindestens zwei Kacheln geradeaus laufen (nicht an Treppenlinien)
const straight = (V, x, z, d, R) => { const a = (d + 2) & 3, c = (R + 2) & 3, s = (q, n) => V.wkAt(x + DX[q] * n, z + DZ[q] * n) >= 2; return (s(a, 1) ? s(a, 2) : true) && (s(c, 1) ? s(c, 2) : true); };
function quoins(b, y0, y1, k) {
  if (b.stoff && !b.stoff.ecken) return;
  let y = y0, n = 0; b.grain = -1; const s = 0.4; // Aussenkante der Flucht bei s = 0.5 + IN
  while (y < y1 - 0.06) { let t = Math.min(rowTop(y), y1); if (y1 - t < 0.09) t = y1; const long = (n++ & 1) ? 0.38 : 0.23, q = (n & 1) ? 0.38 : 0.23, h = k * (0.95 + 0.16 * hash2(Math.round(y * 9), n, 71)), o = IN + 0.028, e = s + 0.028; b.col(C.cap, LAY.PLAIN).k(h, h, h * 1.03, h * 1.03).a(0.95);
    b.fb(e - long, e, y + 0.008, t - 0.008, IN - q + 0.028, o, 1 | 4 | 8 | 2 | 16); y = t; }
}
// Anschluss an Mauer, Turm oder Tor: Hoehenversatz, Stufen oder Tuer
function joint(V, b, x, z, i, d, T, kl, kr, ring, lim = [0, 0, 0, 0]) { // lim: so weit bleiben Stirnflaeche (links, rechts) und Stufen (links, rechts) von der Kante weg, weil dort die Krone fehlt
  const L = (d + 3) & 3, R = (d + 1) & 3, dock = E[d] === DOCK, X = x + DX[d], Z = z + DZ[d], ob = q => E[q] === OUTER ? -0.5 + PT : E[q] === INNER ? -0.52 : E[q] ? -0.5 : -0.5, a = Math.max(ob(L), -0.5 + lim[2]), c = Math.min(-ob(R), 0.5 - lim[3]);
  const O = dock ? ET[d] : V.topOf(Z * V.N + X), up = O - T;
  if (dock) { b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE).k(kl * 0.85, kr * 0.85).a(0.6, 0.85).m(0); b.fb(-0.5 - IN, 0.5 + IN, Math.min(V.hc(x, z), V.hc(x + 1, z), V.hc(x, z + 1), V.hc(x + 1, z + 1)) - 0.3, T, EX[d], EX[d], 1); } // Mauerende: neben Rundtuermen sieht man es durch den Spalt
  if (!dock && up < -0.004) { // Stirnflaeche ueber dem tieferen Nachbarn
    const s0 = Math.max(-0.5 + lim[0], E[L] === CONN || E[L] === DOCK ? -0.5 : -0.5 - IN), s1 = Math.min(0.5 - lim[1], E[R] === CONN || E[R] === DOCK ? 0.5 : 0.5 + IN); if (s1 > s0 + 0.02) { b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE, C.warm).k(kl, kr).a(0.72, 0.95).m(0); b.fb(s0, s1, O - 0.02, T, IN, 0, 1 | (s0 === -0.5 ? 4 : 0) | (s1 === 0.5 ? 8 : 0)); }
    if (up < -0.12) { b.col(C.cap, LAY.PLAIN).k(kl * 1.05, kr * 1.05).a(0.95); b.fb(Math.max(-0.5, a), Math.min(0.5, c), T - 0.075, T + 0.012, -0.24, 0.025, 1 | 16 | 4 | 8); }
  }
  if (up > 0.07 && up <= (dock ? WALKUP : WALL_MAX)) { // Stufen auf der tieferen Seite, genau dort, wo auch die Simulation Leute durchlaesst
    const n = Math.max(1, Math.round(up / 0.2)), run = Math.min(0.155, 0.9 / n), e = dock ? 0.03 : 0;
    for (let k = 1; k < n; k++) {
      const h = T + up * (n - k) / n, j = 0.97 + 0.09 * hash2(k, x * 3 + z, 12), o0 = -k * run + e, o1 = -(k - 1) * run + e;
      // Only the top step can show its back past the edge of the adjoining wall.
      const faces = 2 | 4 | 8 | (k === 1 ? 1 : 0);
      b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE).k(kl * j, kr * j).a(0.76, 0.94);
      b.fb(a + 0.015, c - 0.015, T - 0.01, h - 0.05, o0, o1, faces);
      b.col(C.cap, LAY.PLAIN).k(kl * j * 1.06, kr * j * 1.06).a(0.95, 1);
      b.fb(a, c, h - 0.05, h, o0 - 0.012, o1, faces | 16);
    }
  } else if (dock && up > WALKUP && V.dockAt(X, Z)?.door) door(b, T, EX[d], (a + c) / 2, (kl + kr) / 2);
}
// Pforte im Turm auf Hoehe des Wehrgangs, blickt zurueck auf die Mauer: dunkle, offene Treppe-Nische mit kleinem Trittstein
function door(b, T, ext, s, k) {
  const o = ext - 0.06, y = T, w = 0.29, h = 1.02, dp = 0.34, F = (a, y0, c, y1, q) => b.fq(c, y0, q, a, y0, q, a, y1, q, c, y1, q); b.grain = -1;
  // Gewaende und Schwelle auf dem Wehrgang
  b.col(C.cap, LAY.PLAIN).k(k * 1.06).a(0.86, 1);
  b.fb(s - w - 0.13, s - w, y, y + h - 0.12, o - 0.02, o + dp, 2 | 4 | 8);
  b.fb(s + w, s + w + 0.13, y, y + h - 0.12, o - 0.02, o + dp, 2 | 4 | 8);
  b.fb(s - w - 0.14, s + w + 0.14, y - 0.02, y + 0.055, o - 0.18, o + dp, 1 | 2 | 4 | 8 | 16);
  const st = [[-w - 0.13, 0], [-w - 0.02, 0.17], [-0.13, 0.3], [0.13, 0.3], [w + 0.02, 0.17], [w + 0.13, 0]], yo = y + h - 0.12, ins = [[-w, 0], [-w + 0.05, 0.11], [-0.1, 0.18], [0.1, 0.18], [w - 0.05, 0.11], [w, 0]];
  for (let q = 0; q < 5; q++) { b.k(k * (q & 1 ? 1.12 : 1)); b.fq(s + st[q + 1][0], yo + st[q + 1][1], o - 0.02, s + st[q][0], yo + st[q][1], o - 0.02, s + ins[q][0], yo + ins[q][1], o - 0.02, s + ins[q + 1][0], yo + ins[q + 1][1], o - 0.02); b.fq(s + st[q][0], yo + st[q][1], o - 0.02, s + st[q + 1][0], yo + st[q + 1][1], o - 0.02, s + st[q + 1][0], yo + st[q + 1][1], o + dp, s + st[q][0], yo + st[q][1], o + dp); }
  // Tiefer, dunkler Durchgang ins Treppenhaus statt flach aufgesetzter Bretterwand
  b.col(C.dark || [0.06, 0.05, 0.05], LAY.PLAIN).k(0.22).a(0.18, 0.25);
  const q = o + dp - 0.02; F(s - w, y + 0.05, s + w, yo + 0.02, q);
  for (let j = 0; j < 5; j++) b.fq(s + ins[j + 1][0], yo + ins[j + 1][1], q, s + ins[j][0], yo + ins[j][1], q, s + ins[j][0], yo, q, s + ins[j + 1][0], yo, q);
  b.fb(s - w, s + w, y + 0.05, y + 0.055, o - 0.01, q, 16);
  // Seitlich offene Eichentuer, angelehnt an die Laibung
  b.col(C.beam, LAY.PLANKS).k(1.08).a(0.68, 0.78); b.grain = 1;
  b.fb(s - w + 0.01, s - w + 0.05, y + 0.06, yo + 0.01, o + 0.04, q - 0.04, 1 | 2 | 4 | 8 | 16);
}

// Einzelne Quader treten vor, einer springt zurueck: Relief im Streiflicht. Umrisse decken sich mit der Textur
function relief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) { // frei(s0, s1, y0, y1): steht dieser Stein noch?
  if (b.stoff) { y0 = b.stoff.relief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr); if (!(y0 < y1 - 0.5)) return; } // ein Stoff kann sagen, ab welcher Höhe wieder Quader liegen
  const n = e === OUTER ? 3 : 2, ax = b.rx !== 0, sg = ax ? b.rx : b.rz, c0 = ax ? b.cx : b.cz; b.grain = -1;
  for (let j = 0; j < n; j++) {
    const s = -0.42 + 0.84 * hash2(x * 5 + j, z * 3 + d, 201), y = y0 + (y1 - y0) * hash2(x + j * 7, z * 7 + d, 203), q = ashlar(c0 + s * sg, y); let a = (q[0] - c0) * sg, c = (q[1] - c0) * sg; if (a > c) { const t = a; a = c; c = t; }
    const ya = q[2] + 0.01, yb = q[3] - 0.01; a += 0.012; c -= 0.012; if (ya < y0 || yb > y1 || a < lo || c > hi || c - a < 0.12 || (frei && !frei(a, c, ya, yb))) continue; const k = (kl + kr) / 2 * (0.93 + 0.2 * hash2(j, x + z * 9 + d, 207)), t = 0.022 + 0.018 * hash2(j + x, z, 209);
    b.col(C.stone, LAY.ASHLAR, C.warm).k(k).a(0.95, 1).m(0.5 * hash2(j, x * 7 + z, 211)); b.M[2] = b.M[3] = b.M[0]; b.fb(a, c, ya, yb, IN, IN + t, 1 | 4 | 8 | 16); b.m(0);
  }
  // fast buendige Steine in anderem Farbton: graue und warme Nester statt gleichfoermiger Flaeche
  for (let j = 0, N = e === OUTER ? 7 : 5; j < N; j++) {
    const s = -0.46 + 0.92 * hash2(x * 11 + j, z * 5 + d, 221), y = y0 + (y1 - y0) * ((j + hash2(x + j * 3, z * 11 + d, 223)) / N), q = ashlar(c0 + s * sg, y); let a = (q[0] - c0) * sg, c = (q[1] - c0) * sg; if (a > c) { const t = a; a = c; c = t; }
    const ya = q[2] + 0.008, yb = q[3] - 0.008; a += 0.01; c -= 0.01; if (ya < y0 || yb > y1 || a < lo || c > hi || c - a < 0.1 || (frei && !frei(a, c, ya, yb))) continue; const f = vnoise((c0 + s * sg) * 0.7 + d * 9, y * 1.1 + (ax ? b.cz : b.cx) * 0.4, 225), g = hash2(j, x * 5 + z + d, 227), k = (kl + kr) / 2;
    if (f < 0.47) b.col(C.grey, LAY.ASHLAR).k(k * (0.8 + 0.22 * g)); else { b.col(C.stone, LAY.ASHLAR, C.warm).k(k * (0.9 + 0.22 * g)); b.m(0.75 * (f - 0.4) + 0.3 * g); b.M[2] = b.M[3] = b.M[0]; }
    b.a(0.94, 1); const o = IN + 0.008; b.fq(a, ya, o, c, ya, o, c, yb, o, a, yb, o); b.m(0);
  }
}

// ---------- Brustwehr mit Zinnen. Luecke in Kachelmitte (dort steht der Schuetze), Zinnen sitzen auf den Kachelgrenzen ----------
function parapet(V, b, x, z, i, d, T, ring, el, er, kl, kr) {
  const L = (d + 3) & 3, R = (d + 1) & 3, N = V.N, h0 = ring ? 0.23 : 0.3, y0 = ring ? T - 0.18 : T - 0.1, body = ring ? C.stone : C.low, lay = ring ? LAY.ASHLAR : LAY.RUBBLE; b.grain = -1;
  // Enden der Bruestung: Aussenecke mit Nachbarbruestung (diese Kante deckt die Ecke), Innenecke, Turm, freies Ende
  const cornL = el.k < 0 && E[L] === OUTER, cornR = er.k < 0 && E[R] === OUTER, a = el.k > 0 ? -0.5 - PT : cornL ? -0.5 : -0.5 - el.x + (el.k < 0 ? -IN - 0.02 : 0), c = er.k > 0 ? 0.5 : 0.5 + er.x - (er.k < 0 && !cornR ? -IN - 0.02 : 0);
  const li = i + DX[L] + DZ[L] * N, ri = i + DX[R] + DZ[R] * N, cont = j => V.world.wk[j] === V.world.wk[i] && ((V.cls[j] >> (4 * d)) & 15) === OUTER && Math.abs(V.topOf(j) - T) < 0.02;
  const sl = E[L] === CONN && el.k === 0 && !el.x && cont(li), sr = E[R] === CONN && er.k === 0 && !er.x && cont(ri), fl = sl ? 0 : 4, fr = sr ? 0 : 8;
  if (ring) { // Gurtgesims aus einzelnen Steinen
    const j0 = -0.5 + (el.k > 0 ? 0.02 : cornL ? -0.02 : el.k < 0 ? -IN : -el.x), j3 = 0.5 + (er.k > 0 ? -0.02 : cornR ? 0.02 : er.k < 0 ? IN : er.x), p = [j0, -0.17 + 0.1 * (hash2(x, z, 41 + d) - 0.5), 0.17 + 0.1 * (hash2(x, z, 51 + d) - 0.5), j3]; p[1] = Math.max(p[1], j0); p[2] = Math.min(p[2], j3);
    for (let q = 0; q < 3; q++) { if (p[q + 1] - p[q] < 0.03) continue; const r = hash2(x * 3 + q, z * 5 + d, 61), o = 0.012 + 0.022 * r, k = (q === 0 ? kl : q === 2 ? kr : (kl + kr) / 2) * (0.98 + 0.14 * hash2(q + x, z * 3, 63)), y = T - 0.335 + 0.02 * r; b.col(C.cap, LAY.PLAIN).k(k * 0.8, k * 0.8, k, k).a(0.7, 0.95); b.fq(p[q] + 0.006, y, IN, p[q + 1] - 0.006, y, IN, p[q + 1] - 0.006, y + 0.075, o, p[q] + 0.006, y + 0.075, o); b.k(k).a(0.95); b.fb(p[q] + 0.006, p[q + 1] - 0.006, y + 0.075, T - 0.165 + 0.01 * r, IN, o, 1 | 4 | 8 | 16);
      const Y = y + 0.075; if (q === 0 && el.k < 0) b.fq(p[0] + 0.006, y, IN, p[0] + 0.006, Y, o, p[0] + 0.006, Y, IN, p[0] + 0.006, Y, IN); if (q === 2 && er.k < 0) b.fq(p[3] - 0.006, y, IN, p[3] - 0.006, Y, IN, p[3] - 0.006, Y, o, p[3] - 0.006, Y, o); } // freie Enden: Zwickel unter der Schraege schliessen
  }
  // durchgehende Bruestung
  const o1 = ring ? -0.012 : -0.03, yb = T + h0; b.col(body, lay, C.warm).k(kl, kr).a(0.9, 1).m(WR[d] * 0.6, WR[R] * 0.6, WR[R] * 0.6, WR[d] * 0.6);
  b.fb(a, c, y0, yb, -PT, o1, 1 | 2 | 16 | fl | fr);
  b.m(0);
  if (!ring) { // niedrige Mauer: unregelmaessige Decksteine statt Zinnen
    const n = 3; for (let q = 0; q < n; q++) { const r = hash2(x * 7 + q, z * 5 + d, 141), p0 = a + (c - a) * q / n, p1 = a + (c - a) * (q + 1) / n, k = (kl + kr) / 2 * (0.9 + 0.24 * hash2(q, x * 3 + z, 143)), h = 0.075 + 0.05 * r; b.col(C.cap, LAY.PLAIN).k(k).a(0.95, 1); b.fb(p0 + 0.012, p1 - 0.012, yb - 0.005, yb + h, -PT - 0.025, o1 + 0.03, 31); }
    return;
  }
  // Zinnen: linke Haelfte nur, wenn der Nachbar sie nicht schon ganz gezeichnet hat
  const gx = x + CXO[d], gz = z + CZO[d], hx = x + CXO[R], hz = z + CZO[R], bump = (cn, q) => cn ? 0.09 : q ? 0.05 : 0;
  const facet = el.k * er.k < 0; // einzelne Stufe einer schraegen Mauer: nur die Aussenecke traegt eine Zinne
  if (!sl && !(facet && el.k > 0)) merlon(b, a, -GAP, yb, ZINNE - h0 + bump(cornL, el.k > 0) + 0.05 * (hash2(gx, gz, 81) - 0.5), kl, (cornL ? 0 : 4) | 8, cornL ? PT : 0);
  if (!(facet && er.k > 0)) merlon(b, GAP, sr ? 1 - GAP : c, yb, ZINNE - h0 + bump(cornR, er.k > 0) + 0.05 * (hash2(hx, hz, 81) - 0.5), kr, 12, 0, sr);
}
// Zinne mit Schiessspalt und schiefer Abdeckplatte. cut = Ecke, die schon die Nachbarkante ausfuellt
function merlon(b, s0, s1, y, h, k, f, cut, slit) {
  const o1 = -0.012, t = 0.06, v = 0.034, r = hash2(Math.round(b.cx * 2 + s0 * 9), Math.round(b.cz * 2 + s1 * 9), 87), kk = k * (0.97 + 0.1 * r), y1 = y + h; if (cut) s0 += cut; if (s1 - s0 < 0.07) return; b.col(C.stone, LAY.ASHLAR, C.warm).k(kk).a(0.88, 1).m(0.25 * r, 0.25 * r, 0.25 * r, 0.25 * r); b.fb(s0, s1, y - 0.015, y1, -PT, o1, 3 | f); b.m(0);
  if (slit) { const m = (s0 + s1) / 2; b.col(C.crack, LAY.PLAIN).k(0.5).a(1); b.fq(m - 0.032, y + 0.02, o1 + 0.004, m + 0.032, y + 0.02, o1 + 0.004, m + 0.026, y + h * 0.74, o1 + 0.004, m - 0.026, y + h * 0.74, o1 + 0.004); }
  const a = s0 - (f & 4 ? v : 0), c = s1 + (f & 8 ? v : 0), j = 0.016 * (r - 0.5), oi = -PT - v, oo = o1 + v; b.col(C.cap, LAY.PLAIN).k(kk * 1.1).a(1); // Platte faellt nach aussen ab
  b.fq(a, y1, oo, c, y1, oo, c, y1 + t * 0.7 - j, oo, a, y1 + t * 0.7 + j, oo); b.fq(c, y1, oi, a, y1, oi, a, y1 + t * 1.5 + j, oi, c, y1 + t * 1.5 - j, oi); b.fq(a, y1 + t * 0.7 + j, oo, c, y1 + t * 0.7 - j, oo, c, y1 + t * 1.5 - j, oi, a, y1 + t * 1.5 + j, oi);
  if (f & 4) b.fq(a, y1, oi, a, y1, oo, a, y1 + t * 0.7 + j, oo, a, y1 + t * 1.5 + j, oi); if (f & 8) b.fq(c, y1, oo, c, y1, oi, c, y1 + t * 1.5 - j, oi, c, y1 + t * 0.7 - j, oo);
}

// ---------- Innenseite: offener Wehrgang mit Bohlen auf Knaggen ----------
function boards(V, b, x, z, d, T, L, R, cl, cr, xl, xr, tn) {
  const D = -0.44, ov = 0.09, a = cl > 0 ? -0.5 + D : cl < 0 ? (E[L] === OUTER ? -0.5 + PT - 0.04 : E[L] === INNER ? -0.5 - D : -0.5 - IN) : -0.5 - xl, c = cr > 0 ? 0.5 - ov : cr < 0 ? (E[R] === OUTER ? 0.5 - PT + 0.04 : 0.5 + (E[R] === INNER ? ov : IN)) : 0.5 + xr;
  const n = Math.max(1, Math.round((c - a) / 0.235)), w = (c - a) / n, gr = b.nx !== 0 ? 0 : 2, al = b.nx !== 0 ? 2 : 0;
  for (let q = 0; q < n; q++) { const r = hash2(x * 11 + q, z * 7 + d, 101), r2 = hash2(x * 5 + q, z * 13 + d, 103), s = a + q * w, k = tn * (0.82 + 0.36 * r), o = ov - 0.055 * r2, y = T + 0.022 + 0.012 * r2; b.col(r2 > 0.62 ? C.boardGrey : C.board, LAY.PLANKS).k(k).a(0.96); b.grain = gr; b.fb(s + 0.008, s + w - 0.008, T - 0.03, y, D + 0.03 * r, o, 1 | 16 | (q === 0 ? 4 : 0) | (q === n - 1 ? 8 : 0)); }
  // Randbalken und Knaggen
  b.grain = al; const p = cl < 0 ? -0.5 - IN : a, q = cr < 0 ? 0.5 + IN : c; b.col(C.beam, LAY.TIMBER).k(tn).a(0.7); b.fb(Math.max(p, -0.5 - xl), q, T - 0.13, T - 0.03, IN - 0.12, 0.0, 1 | 16 | (cl < 0 ? 4 : 0) | (cr < 0 ? 8 : 0)); b.grain = 1;
  for (const s of cl < 0 || cr < 0 ? [0] : [-0.25, 0.25]) { b.a(0.6, 0.75).k(tn * 1.05); b.fq(s - 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.12, -0.003, s - 0.035, T - 0.12, -0.003); b.fq(s - 0.035, T - 0.12, IN, s - 0.035, T - 0.46, IN, s - 0.035, T - 0.46, IN + 0.012, s - 0.035, T - 0.12, -0.003); b.fq(s + 0.035, T - 0.46, IN + 0.012, s + 0.035, T - 0.46, IN, s + 0.035, T - 0.12, IN, s + 0.035, T - 0.12, -0.003); }
  b.grain = -1;
}
// niedrige Mauer innen: nur eine Reihe flacher Randsteine
function coping(V, b, x, z, d, T, L, R, cl, cr, xl, xr, tn) {
  const a = cl > 0 ? -0.72 : cl < 0 ? (E[L] === INNER ? -0.28 : -0.4) : -0.5 - xl, c = cr > 0 ? 0.5 : cr < 0 ? 0.42 : 0.5 + xr; for (let q = 0; q < 3; q++) { const r = hash2(x * 11 + q, z * 7 + d, 121); b.col(C.cap, LAY.PLAIN).k(tn * (0.92 + 0.2 * r)).a(0.95); b.fb(a + (c - a) * q / 3 + 0.01, a + (c - a) * (q + 1) / 3 - 0.01, T - 0.1, T + 0.02 + 0.03 * r, -0.24 - 0.05 * r, -0.06 + 0.03 * r, 31); }
}

// ---------- Schutt, solange der Baustein bresche.js fehlt ----------
// Schutthuegel
function heap(V, b, px, pz, r, h, sd) {
  const n = 8, pt = (j, f, y) => { const a = j / n * 6.2832, e = r * f * (0.8 + 0.4 * hash2(j % n, sd, 193)), X = px + Math.cos(a) * e, Z = pz + Math.sin(a) * e; return [X, V.ground(X, Z) + y, Z]; }, top = V.ground(px, pz) + h;
  for (let j = 0; j < n; j++) { const a = pt(j, 1, -0.03), c = pt(j + 1, 1, -0.03), e = pt(j, 0.5, h * 0.72), f = pt(j + 1, 0.5, h * 0.72); b.col(C.core, LAY.RUBBLE).k(0.85 + 0.25 * hash2(j, sd, 195)).a(0.6, 0.9); b.quad(...c, ...a, ...e, ...f); if (j % 2 === 0) { const g = pt(j + 2, 0.5, h * 0.72); b.a(0.9); b.quad(...f, ...e, px, top, pz, ...g); } }
}
// Kachel, auf der eine Mauer im Kampf gefallen ist: passierbarer Schutt
function rubbleTile(V, b, x, z, wood) {
  b.grain = -1; if (wood) { for (let q = 0; q < 7; q++) { const a = 6.28 * hash2(x + q, z, 221), px = x + 0.2 + 0.6 * hash2(q, x * 3 + z, 223), pz = z + 0.2 + 0.6 * hash2(q, x + z * 3, 225), l = 0.35 + 0.5 * hash2(q, x, 227), y = V.ground(px, pz) + 0.07, up = q < 3 ? 0.35 : 0.02 + 0.12 * hash2(q, z, 229); b.col(C.log, LAY.TIMBER, C.char).k(0.75 + 0.3 * hash2(q, 3, x)).a(0.6, 0.95).m(0.3, 0.3, 0.6, 0.6); q < 3 ? b.log(px, y - 0.15, pz, px + 0.05, y + up, pz, 0.085, 0.06) : b.log(px - Math.cos(a) * l * 0.5, y, pz - Math.sin(a) * l * 0.5, px + Math.cos(a) * l * 0.5, y + up, pz + Math.sin(a) * l * 0.5, 0.08, 0); } b.m(0); return; }
  heap(V, b, x + 0.36, z + 0.42, 0.5, 0.3, x * 5 + z); heap(V, b, x + 0.68, z + 0.62, 0.42, 0.22, x + z * 5);
  for (let q = 0; q < 13; q++) { const px = x + 0.04 + 0.92 * hash2(q, x * 7 + z, 231), pz = z + 0.04 + 0.92 * hash2(q, x + z * 7, 233), r = 0.06 + 0.1 * hash2(q, x, 235), e = Math.max(0, 0.2 - 0.4 * Math.hypot(px - x - 0.45, pz - z - 0.5)); b.col(hash2(q, z, 237) > 0.6 ? C.warm : hash2(q, x, 238) > 0.5 ? C.plinth : C.stone, LAY.PLAIN).k(0.74 + 0.32 * hash2(q, 5, z)).a(0.6, 0.94); b.stone(px, V.ground(px, pz) + r * 0.5 + e, pz, r * 1.3, r * 0.72, r, q * 2.1, 0.7 * (hash2(q, x + z, 239) - 0.5)); }
}

// ---------- Schmuck: Efeu, Banner, Speier, Lisenen ----------
function dressing(V, b, x, z, i, d, e, ring, st, T, gl, gr, cl, cr, sA, sB, lim) { // lim(s) = [Anteil, Hoechstmass] fuer Efeu an beschaedigten Mauern
  const H = T - (gl + gr) / 2, flat = cl === 0 && cr === 0, r = hash2(x * 3 + d, z * 5, 243);
  if (ivy(b, x, z, d, gl, gr, T - (e === OUTER ? 0.4 : 0.2), sA, sB, lim)) return;
  if (!ring || !flat || (st > 1 && e === OUTER && (r < 0.075 || r > 0.93))) return; // Speier halten bis Stufe 1, vom Strebepfeiler bleibt danach ein Stumpf
  if (e === OUTER && r < 0.075) { banner(b, T - 0.42, V.team(i), x, z); return; }
  if (e === OUTER && r > 0.93) { // Wasserspeier mit dunkler Laufspur
    b.col(C.cap, LAY.PLAIN).k(0.98).a(0.85); b.fb(-0.05, 0.05, T - 0.5, T - 0.42, IN, 0.13, 1 | 4 | 8 | 16 | 32); b.col(C.crack, LAY.PLAIN).k(0.6).a(1); b.fb(-0.025, 0.025, T - 0.419, T - 0.416, IN + 0.02, 0.135, 16); b.col(C.stone, LAY.ASHLAR, C.char).k(0.92).m(0.05, 0.05, 0.34, 0.34); b.fq(-0.04, T - 1.7, IN + 0.003, 0.045, T - 1.7, IN + 0.003, 0.06, T - 0.52, IN + 0.003, -0.06, T - 0.52, IN + 0.003); b.m(0);
  } else if (((x * DZ[d] + z * DX[d]) % 6 + 6) % 6 === 2 && H > 2) pilaster(V, b, e, T, Math.min(gl, gr), TN[d], st > 1 ? hash2(x, z, 247) : -1);
}
// Strebepfeiler gliedern lange Mauerzuege
function pilaster(V, b, e, T, g, k, rest) { // rest >= 0: abgebrochen, so viel steht noch
  const ab = rest >= 0, y1 = ab ? g + 0.95 + 0.65 * rest : e === OUTER ? T - 0.62 : T - 0.72, w = 0.19; b.col(C.plinth, LAY.RUBBLE, C.moss).k(k * 0.96).a(0.55, 0.9).m(MS[0] * 0.8, MS[0] * 0.8, 0.1, 0.1); b.fb(-w - 0.07, w + 0.07, Math.min(g - 0.3, footing(V, b, -w - 0.07, w + 0.07, 0.13)), g + 0.66, -0.06, 0.13, 1 | 4 | 8 | 16); b.m(0);
  b.col(C.stone, LAY.ASHLAR).k(k * 1.03).a(0.88, 1); b.fb(-w, w, g + 0.6, y1, IN - 0.02, 0.045, 1 | 4 | 8); if (ab) { const q = y1 + 0.16; b.col(C.stone, LAY.ASHLAR).k(k); b.fq(-w, y1, 0.045, w, y1, 0.045, w, y1 + 0.03, 0.045, -w, q, 0.045); b.fq(-w, y1, IN - 0.02, -w, y1, 0.045, -w, q, 0.045, -w, q, IN - 0.02); b.fq(w, y1, 0.045, w, y1, IN - 0.02, w, y1 + 0.03, IN - 0.02, w, y1 + 0.03, 0.045); b.col(C.pale, LAY.PLAIN).k(k * 0.94); b.fq(-w, q, 0.045, w, y1 + 0.03, 0.045, w, y1 + 0.03, IN - 0.02, -w, q, IN - 0.02); return; } b.col(C.cap, LAY.PLAIN).k(k * 1.08).a(1); b.fq(-w - 0.02, y1, 0.06, w + 0.02, y1, 0.06, w + 0.02, y1 + 0.2, IN, -w - 0.02, y1 + 0.2, IN); b.fq(-w - 0.02, y1 - 0.05, 0.06, w + 0.02, y1 - 0.05, 0.06, w + 0.02, y1, 0.06, -w - 0.02, y1, 0.06); b.fq(-w - 0.02, y1 - 0.05, IN, -w - 0.02, y1 - 0.05, 0.06, -w - 0.02, y1, 0.06, -w - 0.02, y1 + 0.2, IN); b.fq(w + 0.02, y1 - 0.05, 0.06, w + 0.02, y1 - 0.05, IN, w + 0.02, y1 + 0.2, IN, w + 0.02, y1, 0.06);
}
// Efeu waechst als zusammenhaengende Flaeche; seine Oberkante folgt einem Rauschen entlang der Mauer
const ivyLine = (u, v) => { const e = Math.min(1, (vnoise(u * 0.21, v * 0.21, 241) - 0.605) * 13); return e <= 0 ? 0 : e * (0.12 + 0.95 * vnoise(u * 0.9, v * 0.9, 242)) * (0.42 + 1.0 * vnoise(u * 2.7, v * 2.7, 244)); }; // breiter Bewuchs mit ungleich hohen Fingern, 0..1
const IT = new Float64Array(7);
function ivy(b, x, z, d, gl, gr, T, sA, sB, lim) { // lim(s) = [Anteil, Hoechstmass] an beschaedigten Mauern
  const N = 6, w = sB - sA, G = s => gl + (gr - gl) * (s + 0.5), bow = y => (y < 0.66 ? 0.045 - 0.113 * Math.max(0, y) : IN + 0.01); let sum = 0; b.grain = -1; // Hoehen zaehlen ab dem Boden, damit der Bewuchs am Hang nahtlos in die Nachbarkachel laeuft
  for (let q = 0; q <= N; q++) { const s = sA + w * q / N; let y = Math.min(1, ivyLine(b.cx + b.rx * s + d * 9.7, b.cz + b.rz * s)) * (T - G(s)); if (lim) { const l = lim(s); y = Math.max(0, Math.min(y * l[0], l[1])); } sum += IT[q] = y; } if (sum < 0.25) return false;
  // Laubdecke: dunkle Streifen bis unter die Wuchslinie, dahinter verschwindet der Stein
  for (let q = 0; q < N; q++) {
    const a = sA + w * q / N, c = sA + w * (q + 1) / N, y0 = Math.max(0, IT[q] * 0.84 - 0.09), y1 = Math.max(0, IT[q + 1] * 0.84 - 0.09), ga = G(a), gc = G(c), m0 = Math.min(y0, 0.655), m1 = Math.min(y1, 0.655); if (y0 <= 0.02 && y1 <= 0.02) continue; b.col(C.ivyDark, LAY.LEAF).k(0.56, 0.56, 0.66, 0.66).a(0.72, 0.95);
    b.fq(a, ga - 0.05, 0.05, c, gc - 0.05, 0.05, c, gc + m1, bow(m1), a, ga + m0, bow(m0)); if (y0 > 0.655 || y1 > 0.655) b.fq(a, ga + m0, bow(m0), c, gc + m1, bow(m1), c, gc + y1, IN + 0.014, a, ga + y0, IN + 0.014);
  }
  // Blaetter: jedes zweite sitzt am Rand der Decke und franst sie aus. Spitze haengt nach unten
  for (let q = 0, n = Math.min(66, 16 + sum * 9); q < n; q++) {
    const f = Math.min(0.9999, (q * 0.618 + hash2(x * 5 + q, z * 7 + d, 251) * 0.3) % 1) * N, i = f | 0, H = IT[i] + (IT[i + 1] - IT[i]) * (f - i), s = sA + w * f / N; if (H <= 0.06) continue;
    const t = q & 1 ? 0.78 + 0.26 * hash2(q, x + z * 13 + d, 252) : Math.pow(hash2(q, x + z * 13 + d, 252), 0.8), y = 0.03 + H * t, r = 0.064 + 0.05 * hash2(q, x + z * 3, 253), a = -1.57 + 2.6 * (hash2(q, x * 3 + z, 255) - 0.5), c = Math.cos(a) * r, v = Math.sin(a) * r, o = bow(y - r) + 0.022 + 0.05 * hash2(q, x, 257), l = hash2(q, z, 259), Y = y + G(s);
    b.col(l > 0.45 ? C.ivy : C.ivyDark, LAY.LEAF).k((0.74 + 0.5 * l) * (0.84 + 0.32 * t)).a(0.9, 1); b.fq(s - c * 0.75, Y - v * 0.75, o + 0.03, s + v * 0.85 + c * 0.1, Y - c * 0.85 + v * 0.1, o + 0.012, s + c * 1.3, Y + v * 1.3, o + 0.055, s - v * 0.85 + c * 0.1, Y + c * 0.85 + v * 0.1, o);
  }
  return true;
}
// Mauerfuss: getretene Erde und Grasbueschel verdecken die harte Kante zum Gelaende
function foot(V, b, x, z, d, gl, gr, a, c) {
  const X = x + DX[d], Z = z + DZ[d], j = Z * V.N + X; if (X < 0 || Z < 0 || X >= V.N || Z >= V.N || V.world.occ[j] || V.world.moat[j] || V.world.wk[j]) return; b.grain = -1; const Y = (s, o) => V.ground(b.cx + b.rx * s + b.nx * (0.5 + o), b.cz + b.rz * s + b.nz * (0.5 + o)) + 0.022, m = (a + c) / 2, w = 0.2 + 0.12 * hash2(x * 3 + d, z, 401), wl = 0.17 + 0.12 * hash2(2 * x + CXO[d] * 2, 2 * z + CZO[d] * 2, 403), wr = 0.17 + 0.12 * hash2(2 * x + CXO[(d + 1) & 3] * 2, 2 * z + CZO[(d + 1) & 3] * 2, 403);
  b.col(C.earth, LAY.SOIL, C.turf).k(0.82).a(0.72, 0.6).m(0.72, 0.72, 0.12, 0.12); b.fq(a, Y(a, wl), wl, m, Y(m, w), w, m, Y(m, 0), 0, a, Y(a, 0), 0); b.fq(m, Y(m, w), w, c, Y(c, wr), wr, c, Y(c, 0), 0, m, Y(m, 0), 0); b.m(0);
  for (let q = 0; q < 2; q++) { const h = hash2(x * 7 + q, z * 5 + d, 405); if (h > 0.42) continue; const s = -0.4 + 0.8 * hash2(x + q, z * 3 + d, 407), o = 0.07 + 0.14 * h; tuft(b, b.cx + b.rx * s + b.nx * (0.5 + o), Y(s, o) - 0.03, b.cz + b.rz * s + b.nz * (0.5 + o), 0.13 + 0.22 * h, false, x * 3 + z * 7 + q); }
}
// Keine Wandbehaenge an der Mauer (KUNST Abschnitt 3): Den Herrn zeigen vier Fahnen und das Torbanner. Bleibt als leere Stelle, weil dressing() sie aufruft
function banner() { }
// Kleinigkeiten auf dem Wehrgang, stets am Rand und nie im Laufweg
function deckProps(V, b, x, z, T, tn) {
  const r = hash2(x, z, 271); if (r > 0.085) return; let d = -1; for (let q = 0; q < 4; q++) if (E[q] === OUTER && E[(q + 1) & 3] === CONN && E[(q + 3) & 3] === CONN) d = q; if (d < 0) return; b.frame(x + 0.5, z + 0.5, d); b.grain = 1;
  if (r < 0.05) { b.col(C.log, LAY.TIMBER).k(1.05).a(0.9); for (let q = 0; q < 4; q++) { const s = 0.25 + q * 0.055, t = 0.275 + q * 0.05, P = (s, o) => [b.cx + b.rx * s + b.nx * o, b.cz + b.rz * s + b.nz * o], A = P(s, 0.14), B = P(t, 0.255); b.log(A[0], T, A[1], B[0], T + 1.0 - 0.05 * (q & 1), B[1], 0.013, 0.14, 4, C.iron); } b.grain = -1; return; }
  b.grain = -1; b.col(C.stone, LAY.PLAIN); for (let q = 0; q < 6; q++) { const s = -0.42 + 0.11 * (q % 3) + (q > 2 ? 0.055 : 0), o = q > 4 ? -0.31 : q > 2 ? -0.29 : -0.28, y = T + 0.05 + (q > 2 ? 0.085 : 0), R = 0.05; b.k(0.85 + 0.2 * hash2(q, x, 273)).a(0.8, 1); b.stone(b.cx + b.rx * s + b.nx * (0.5 + o), y, b.cz + b.rz * s + b.nz * (0.5 + o), R, R, R, q, 0); } // Wurfsteine
}

// ---------- Palisade ----------
function palisadeTile(V, b, x, z, i) {
  const T = V.topOf(i), cx = x + 0.5, cz = z + 0.5, st = V.stage(i), arm = [0, 0, 0, 0]; let n = 0; cornerNoise(V, x, z); if (V.dia[i]) return SCHRAEG.palisade(V, b, x, z, i, T, st);
  for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d], q = V.wkAt(X, Z), k = q ? null : V.dockAt(X, Z); arm[d] = q === 1 ? 0.5 : q ? 0.5 - IN + 0.02 : k ? 0.5 + (k.pal ?? k.ext(x, z, d)) : 0; if (arm[d]) n++; }
  if (!n) { arm[1] = arm[3] = 0.42; n = 2; } if (n === 1) for (let d = 0; d < 4; d++) if (arm[d] && !arm[(d + 2) & 3]) { arm[(d + 2) & 3] = 0.3; break; }
  const rand = [0, 0, 0, 0]; for (let d = 0; d < 4; d++) { const X = x + DX[d], Z = z + DZ[d]; if (X >= 0 && Z >= 0 && X < V.N && Z < V.N && V.fallen[Z * V.N + X] === 2 && !V.world.wk[Z * V.N + X] && !V.world.occ[Z * V.N + X]) { rand[d] = 1; if (arm[(d + 2) & 3]) arm[d] = 0.5; } }
  const bent = !((arm[0] && arm[2] && !arm[1] && !arm[3]) || (arm[1] && arm[3] && !arm[0] && !arm[2])), side = d => { const l = (V.cls[i] >> (4 * ((d + 1) & 3))) & 15, r = (V.cls[i] >> (4 * ((d + 3) & 3))) & 15; return l === INNER ? 1 : r === INNER ? -1 : (d === 0 || d === 3) ? 1 : -1; };
  if (st || rand[0] + rand[1] + rand[2] + rand[3]) return SCHADEN.palisade(V, b, x, z, i, T, st, arm, bent, side, rand);
  const one = (px, pz, r, extra, q) => {
    const h = hash2(Math.round(px * 40), Math.round(pz * 40), 301), h2 = hash2(Math.round(px * 40), Math.round(pz * 40), 303), k = (0.86 + 0.3 * h) * TN[0]; b.col(h2 > 0.55 ? C.logGrey : C.log, LAY.TIMBER, C.char).k(k * 0.84, k * 0.84, k, k).a(0.55, 1).m(0.12 + 0.2 * (h > 0.8), 0, 0, 0);
    b.log(px, V.ground(px, pz) - 0.12, pz, px + 0.05 * (h2 - 0.5), T - 0.24 + 0.13 * (h - 0.5) + extra, pz + 0.05 * (h - 0.5), r * (0.94 + 0.14 * h), 0.23, 6, C.logPale); };
  if (bent) one(cx, cz, 0.118, 0.12, 0);
  for (let d = 0; d < 4; d++) {
    if (!arm[d]) continue; b.frame(cx, cz, d); b.grain = -1; const a = arm[d], sd = side(d), rx = DZ[d], rz = -DX[d], alo = d & 1 ? 0 : 2;
    for (let t = bent ? 0.2 : 0.09; t < a - 0.02; t += 0.18) one(cx + DX[d] * t, cz + DZ[d] * t, 0.092, 0, t);
    // zwei Riegel auf der Innenseite, mit Seil gebunden
    b.grain = alo; for (const f of [0.6, 1.5]) { b.col(C.beam, LAY.TIMBER).k(1.08 * TN[1]).a(0.9); const o0 = sd > 0 ? 0.085 : -0.16, y = T - f - 0.12; b.grain = alo; b.fb(o0, o0 + 0.075, y, y + 0.085, -0.5, a - 0.5, 4 | 8 | 16 | 1); b.col(C.rope, LAY.WICKER).k(0.95); const q = o0 - 0.01, m = a * 0.5 - 0.5; b.grain = -1; b.fb(q, q + 0.095, y - 0.015, y + 0.1, m - 0.035, m + 0.035, 4 | 8 | 16 | 1 | 2); }
    // Erdanschuettung am Fuss
    const g0 = V.ground(cx, cz), g1 = V.ground(cx + DX[d] * a, cz + DZ[d] * a); for (const s of [1, -1]) { b.col(C.earth, LAY.SOIL, C.turf).k(0.95 * TN[2]).a(0.8, 0.72).m(0.75, 0.75, 0.05, 0.05); s > 0 ? b.fq(0.36, g1 - 0.05, a - 0.5, 0.36, g0 - 0.05, -0.5, 0.05, g0 + 0.2, -0.5, 0.05, g1 + 0.2, a - 0.5) : b.fq(-0.36, g0 - 0.05, -0.5, -0.36, g1 - 0.05, a - 0.5, -0.05, g1 + 0.2, a - 0.5, -0.05, g0 + 0.2, -0.5); } b.m(0);
    if ((d === 0 || d === 1) && !bent && (x + z) % 2 === 0) { const px = cx + rx * sd * 0.62, pz = cz + rz * sd * 0.62; b.col(C.log, LAY.TIMBER).k(0.92, 0.92, 1, 1).a(0.7, 1); b.log(px, V.ground(px, pz) - 0.06, pz, cx + rx * sd * 0.12, T - 0.72, cz + rz * sd * 0.12, 0.05, 0, 5); }
  }
  b.m(0);
}

// ---------- Wassergraben (Ufer und Pechspur: graben.js) ----------
// Grasbueschel oder Schilf aus schmalen Blaettern
function tuft(b, px, y, pz, h, reed, sd, n = reed ? 6 : 5) {
  const H = reed ? h * 2.4 : h; b.grain = -1; for (let q = 0; q < n; q++) { const a = q * 2.4 + sd, l = 0.3 + 0.5 * hash2(q, sd, 351), w = reed ? 0.014 : 0.022, dx = Math.cos(a), dz = Math.sin(a), ex = -dz * w, ez = dx * w, tx = px + dx * H * 0.35 * l, tz = pz + dz * H * 0.35 * l, hh = H * (0.7 + 0.4 * l); b.col(q % 3 ? C.turf : C.ivy, LAY.LEAF).k(0.85, 0.85, 1.35, 1.35).a(0.8, 1); b.quad(px - ex, y, pz - ez, px + ex, y, pz + ez, tx + ex * 0.4, y + hh, tz + ez * 0.4, tx - ex * 0.4, y + hh, tz - ez * 0.4); b.quad(px + ex, y, pz + ez, px - ex, y, pz - ez, tx - ex * 0.4, y + hh, tz - ez * 0.4, tx + ex * 0.4, y + hh, tz + ez * 0.4); if (reed && q % 2 === 0) { b.col(C.beam, LAY.PLAIN).k(1).a(1); b.stone(tx, y + hh + 0.03, tz, 0.016, 0.06, 0.016, a, 0); } }
}
// abgesteckter Graben: Pfloecke, Schnur und erste Spatenstiche
function plannedMoat(V, b, x, z) {
  const pl = (X, Z) => X >= 0 && Z >= 0 && X < V.N && Z < V.N && V.world.moat[Z * V.N + X] > 0; b.grain = -1; const g = (u, v) => V.ground(x + u, z + v) + 0.03;
  b.col(C.earth, LAY.SOIL, C.turf).k(0.9 + 0.2 * hash2(x, z, 361)).a(1).m(0.45, 0.45, 0.45, 0.45); const e = d => pl(x + DX[d], z + DZ[d]) ? 0 : 0.13, x0 = e(3), x1 = 1 - e(1), z0 = e(2), z1 = 1 - e(0); b.quad(x + x0, g(x0, z1), z + z1, x + x1, g(x1, z1), z + z1, x + x1, g(x1, z0), z + z0, x + x0, g(x0, z0), z + z0); b.m(0);
  for (let d = 0; d < 4; d++) { if (pl(x + DX[d], z + DZ[d])) continue; b.frame(x + 0.5, z + 0.5, d); const p = s => { const X = b.cx + b.rx * s + b.nx * 0.42, Z = b.cz + b.rz * s + b.nz * 0.42; return [X, V.ground(X, Z), Z]; }, a = p(-0.42), c = p(0.42); b.col(C.logPale, LAY.TIMBER).k(1).a(0.8, 1); for (const q of [a, c]) b.log(q[0], q[1] - 0.05, q[2], q[0], q[1] + 0.3, q[2], 0.025, 0.05, 5); b.col(C.rope, LAY.PLAIN).k(1.15).a(1); b.fb(-0.5, 0.5, a[1] + 0.235, a[1] + 0.255, -0.09, -0.07, 1 | 2 | 16); }
  if (hash2(x, z, 363) < 0.4) heapSoil(V, b, x + 0.3 + 0.4 * hash2(x, z, 365), z + 0.3 + 0.4 * hash2(x, z, 367), x + z * 3);
}
function heapSoil(V, b, px, pz, sd) { const n = 6, r = 0.2, pt = (j, f, y) => { const a = j / n * 6.2832, e = r * f * (0.8 + 0.4 * hash2(j % n, sd, 371)); return [px + Math.cos(a) * e, V.ground(px, pz) + y, pz + Math.sin(a) * e]; }; b.col(C.earth, LAY.SOIL).k(1).a(0.8, 1); for (let j = 0; j < n; j++) b.quad(...pt(j + 1, 1, 0), ...pt(j, 1, 0), px, V.ground(px, pz) + 0.16, pz, px, V.ground(px, pz) + 0.16, pz); }

// Grabenwasser: ruhig, dunkel, spiegelt den Himmel, friert im Winter zu
function moatWater() {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, roughness: 0.16, metalness: 0 }), dep = varying(attribute('dep', 'float')), p = positionWorld.xz, t = U.time;
  const a = texture(noiseTex, p.mul(0.13).add(vec2(t.mul(0.011), t.mul(0.007)))), c = texture(noiseTex, p.mul(0.31).sub(vec2(t.mul(0.013), t.mul(-0.009)))), ice = smoothstep(0.45, 0.8, U.snow), amp = float(0.34).mul(float(1).sub(ice.mul(0.85)));
  const n = normalize(vec3(a.g.sub(c.g).mul(amp), 1, a.r.add(c.g).sub(1).mul(amp))), v = normalize(cameraPosition.sub(positionWorld)), fr = pow(float(1).sub(max(dot(v, n), 0)), 3.5).mul(0.75).add(0.06), sh = smoothstep(0.0, 0.62, dep), foam = smoothstep(0.075, 0.0, abs(dep.sub(c.g.sub(0.5).mul(0.06)))).mul(0.55);
  m.colorNode = mix(mix(mix(vec3(0.088, 0.080, 0.046), vec3(0.026, 0.032, 0.022), sh), vec3(0.5, 0.55, 0.5), foam), vec3(0.62, 0.74, 0.84).mul(a.r.mul(0.3).add(0.75)), ice);
  m.emissiveNode = skyColor(normalize(reflect(v.negate(), n))).mul(fr).mul(float(1).sub(ice.mul(0.8))).mul(0.55);
  m.opacityNode = mix(mix(float(0.5), float(0.93), sh).add(foam.mul(0.3)), float(1), ice); m.normalNode = transformNormalToView(n); m.roughnessNode = mix(float(0.14), float(0.5), ice); m.receivedShadowNode = shadowWithClouds; return m;
}

// Treppenkacheln als glatte schraege Mauer: schraege.js zeichnet sie mit denselben Farben, Massen und Zinnen
const SCHRAEG = schraege({ C, ZINNE, E, EX, G, TN, TW, MS, WR, IN, PT, GAP, DX, DZ, WALL_MAX, ashlar, rowTop, cornerNoise, end, joint, merlon, ivy, tuft });
const GRABEN = graben({ C, DX, DZ, SUB, tuft });
// ---------- Schaeden: eigener Baustein, bekommt Werkzeuge und Zwischenspeicher geliehen ----------
const STOFF = { ...mauerstoffe({ C, IN, E, OUTER }), prussen: holzmauer({ C, IN, ZINNE, DX, DZ, E, EX, G, TN, end, joint, foot, boards, tuft }), litauen: holzmauer({ C, IN, ZINNE, DX, DZ, E, EX, G, TN, end, joint, foot, boards, tuft }, true) };
const HAUT = mauerhaut({ C, IN, GAP }), BEIWERK = beiwerk({ C, E, G, TN, IN, DX, DZ, end, rowTop, footing });
const WERK = { C, ZINNE, lin, LAY_SCALE, E, EX, ET, G, TN, TW, MS, WR, IN, PT, GAP, DX, DZ, CXO, CZO, ROWS, LS, ashlar, end, joint, sockel, merlon, relief, quoins, parapet, dressing, deckProps, foot, straight }, SCHADEN = schaden(WERK); SCHRAEG.mitSchaden(schaden, WERK, SCHADEN); // schräge Mauern zerbrechen mit demselben Baustein

// ---------- Ansicht ----------
const TOWERISH = b => b && BLD[b.t] && (BLD[b.t].tower || BLD[b.t].gate);
const faceOf = { turret: 0.34, towerSq: 0.36, gate1: 0.14, gate2: 0.19, gateWood: 0.06, lookout: 0.3 }; // Abstand Kachelkante - Baukoerper auf Wehrganghoehe
class Dock { // Turm oder Tor, an das Mauern anschliessen
  constructor(b) { this.b = b; this.top = (b.y || 0) + (plattform(b) || 3); this.door = !['lookout', 'gateWood'].includes(b.t); if (b.t === 'gateWood') this.pal = 0.02; if (b.t === 'lookout') this.pal = 0.25; }
  ext(x, z, d) { const { b } = this, lat = d & 1 ? Math.abs(z + 0.5 - b.cz) : Math.abs(x + 0.5 - b.cx); if (b.t === 'towerRd') return lat < 1 ? 0.7 : 1.1; if (b.t === 'towerGr') return lat > 2 ? 0.62 : 0.5; return faceOf[b.t] ?? 0.12; }
}
// Ein Stäubchen Mauer und Grabenwasser tief unter der Karte: Die Grafikkarte übersetzt beide Materialien beim Laden, nicht beim ersten Spatenstich. Nach fünf Bildern ist es wieder weg
function staub(V) {
  const b = V.buf, w = V.wbuf, y = -80; b.reset(); b.col(C.stone, LAY.PLAIN).quad(0, y, 0, 0, y, 0.01, 0.01, y, 0.01, 0.01, y, 0); w.reset(); for (let i = 0; i < WV; i++) w.v(0, y, 0, 0); w.t = 1;
  const L = [[b.geometry(), V.mat, true], [w.geometry(), V.water, false]].map(([g, m, wirft]) => { const e = new THREE.Mesh(g, m); e.name = 'staub'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.castShadow = wirft; e.receiveShadow = true; V.group.add(e); return e; });
  const probe = V.bauschau.probe(b); return { n: 5, weg() { probe(); for (const e of L) { V.group.remove(e); e.geometry.dispose(); } V.staub = null; } };
}
// A belfry is wider than a ladder. The shared posts on either edge of a
// hoarding must come down with the middle bay (WallView.sturmstellen).
export function clearBridge(walls, ladder) {
  if (!walls?.frei) return;
  const i = ladder.tz * walls.N + ladder.tx, step = ladder.x === ladder.tx ? 1 : walls.N;
  for (const j of [i - step, i + step]) {
    if (walls.world.wk[j] !== 3 || walls.frei.has(j)) continue;
    const line = walls.linie?.get(j);
    const section = line ? line.S.teil(line.q) : walls.abschnitt(j);
    if (!section?.hurde) continue;
    walls.frei.add(j);
    walls.eine(j);
  }
}

export class WallView {
  // opts: { budget: ms je update() (Standard 2), pitchVisible: (i) => bool }
  constructor(scene, world, opts = {}) {
    const N = world.N; this.world = world; this.N = N; this.opts = opts; this.budget = opts.budget ?? 2; this.nb = Math.ceil(N / BS); this.group = new THREE.Group(); this.group.name = 'mauern'; this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.moatFill = new Map();
    // Vorderseiten werfen den Schatten, sonst bleibt am Mauerfuss ein heller Streifen
    this._mats = [false, true].map(w => { const m = makeBuildMaterial({ wetter: w }); m.shadowSide = THREE.FrontSide; return m; });
    this._wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0; this.mat = this._mats[this._wet]; this.water = moatWater(); this.buf = new Buf(); this.wbuf = new WBuf(); this.blocks = Array.from({ length: this.nb * this.nb }, () => ({ mesh: null, water: null, dirty: false })); this.queue = []; this.stale = new Uint8Array(N * N).fill(1);
    this.cls = new Uint16Array(N * N); this.dia = new Uint16Array(N * N); this.roh = Object.create(this, { dia: { value: new Uint16Array(N * N) } }); this.typ = new Uint8Array(N * N); this.ufer = new Uint8Array(N * N); this.seen = new Uint8Array(N * N).fill(255); this.topSeen = new Float32Array(N * N); this.fallen = new Uint8Array(N * N); this.bar = new Uint8Array(N * N); this.lev = new Uint8Array(N * N); this.fifo = [new Int32Array(N * N), new Int32Array(N * N)]; this.docks = new Map(); this.bau = new Map(); this.schanzen = new Map(); this.linie = null; this.abs = []; this.frei = new Set(); this.umbau = 0; this.stats = { blocks: 0, tris: 0, ms: 0, worst: 0 };
    if (world.schuttK) for (let i = 0; i < N * N; i++) if ((world.schuttK[i] & 12) === 4 && !world.wk[i] && !world.occ[i]) this.fallen[i] = world.schuttK[i] & 1 ? 2 : 3; // Bruchstellen aus einem geladenen Spielstand, Hausruinen (Bit 8) zählen nicht
    for (let i = 0; i < N * N; i++) { this.seen[i] = this.sig(i); this.topSeen[i] = world.top[i]; if (this.seen[i]) this.touch(i % N, (i / N) | 0); }
    this.bauschau = new Bauschau(this, C, opts.bau); this.topo = true; this.first = true; this.umriss = true; this.watch(); this.update(); this.first = false; this.staub = staub(this);
  }
  // ----- Welt lesen -----
  hc(x, z) { const N = this.N; return this.world.h[(z < 0 ? 0 : z > N ? N : z) * (N + 1) + (x < 0 ? 0 : x > N ? N : x)]; }
  ground(px, pz) { const N = this.N, x = Math.max(0, Math.min(N - 1, Math.floor(px))), z = Math.max(0, Math.min(N - 1, Math.floor(pz))), u = px - x, v = pz - z, h = this.world.h, o = z * (N + 1) + x; return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + N + 1] * (1 - u) + h[o + N + 2] * u) * v; }
  level(cx, cz) { let m = 1e9; for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) m = Math.min(m, this.hc(cx + k, cz + j)); return Math.max(m - 0.42, -0.34); }
  wkAt(x, z) { return x < 0 || z < 0 || x >= this.N || z >= this.N ? 0 : this.world.wk[z * this.N + x]; }
  topOf(i) { const w = this.world, t = w.top[i]; if (t) return t; const x = i % this.N, z = (i / this.N) | 0; return this.ground(x + 0.5, z + 0.5) + (WALL_BY_K[w.wk[i]]?.h || 0); }
  stage(i) { const w = this.world, d = WALL_BY_K[w.wk[i]]; return d && w.whp[i] >= 0 ? stufe(w.whp[i] / (w.wallHp ? w.wallHp(i) : d.hp)) : 0; } // Schadensstufe 0 bis 3, dieselbe wie in der Simulation
  tar(i) { const f = this.opts.pitchVisible; return this.world.pitch[i] && (!f || f(i)) ? 1 : 0; }
  sig(i) { const w = this.world, k = w.wk[i]; return (k ? k | (this.stage(i) << 2) : (w.moat[i] || 0) << 4) | (this.tar(i) << 6); }
  dockAt(x, z) { if (x < 0 || z < 0 || x >= this.N || z >= this.N) return null; const id = this.world.occ[z * this.N + x]; return id ? this.docks.get(id) || null : null; }
  team(i) { const p = this.world.pl?.[this.world.wown[i]], k = p?.color; return Array.isArray(k) ? k : k?.isColor ? [k.r, k.g, k.b] : p ? lin(teamHex(k)) : C.pale; }
  notschanze(i) { const w = this.world; return w.wk[i] === 1 && (w.schutt?.[i] > 20 || w.naht?.[i] > 0); } // geflickte Bresche oder Palisade auf Schutt: hier steht ein Bohlwerk (bresche-bohlwerk.js)
  verbaut(i) { return this.umgemauert === true && this.world.naht?.[i] > ZU; } // hier steckt noch das alte Bohlwerk in der neuen Mauer (nur solange mauer-bau.js es zeichnet)
  imBau(i) { return this.bau.has(i); }
  schuttum(i) { const S = this.world.schutt, N = this.N; let s = 0; for (const o of [0, 1, -1, N, -N]) s += S[i + o]; return s; }
  // ----- Aenderungen -----
  // Kachel und Umgebung (zwei Kacheln weit) neu bauen lassen; der Rest des Blocks wird spaeter nur kopiert
  touch(x, z) {
    const N = this.N, x0 = Math.max(0, x - 2), x1 = Math.min(N - 1, x + 2), z0 = Math.max(0, z - 2), z1 = Math.min(N - 1, z + 2); for (let Z = z0; Z <= z1; Z++) for (let X = x0; X <= x1; X++) this.stale[Z * N + X] = 1;
    for (let c = (z0 / BS) | 0; c <= ((z1 / BS) | 0); c++) for (let a = (x0 / BS) | 0; a <= ((x1 / BS) | 0); a++) { const k = c * this.nb + a, b = this.blocks[k]; if (!b.dirty) { b.dirty = true; this.queue.push(k); } }
  }
  // Kachel geaendert (Bau, Abriss, Schaden, Graben, Pech). Kleine Treffer ohne sichtbare Folge kosten nichts
  markDirty(x, z) {
    if (x < 0 || z < 0 || x >= this.N || z >= this.N) return; const i = z * this.N + x, s = this.sig(i), o = this.seen[i], t = this.world.top[i]; if (s === o && t === this.topSeen[i]) return;
    if ((o & 3) && !(s & 3) && (this.world.schuttK ? this.world.schuttK[i] & 4 : o >> 2 & 3)) this.fallen[i] = (o & 3) === 1 ? 2 : 1; else if (s & 3) { this.fallen[i] = 0; if ((o & 3) !== (s & 3) && !(s >> 2 & 3)) this.bauschau.melde(i); } if ((o & 3) !== (s & 3)) { this.topo = true; this.frei.delete(i); } if ((o ^ s) & 48) this.umriss = true; this.seen[i] = s; this.topSeen[i] = t; this.touch(x, z);
  }
  // Gelaende unter Mauern oder Graeben veraendert
  markArea(x0, z0, x1, z1) { for (let z = Math.max(0, z0); z <= Math.min(this.N - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(this.N - 1, x1); x++) if (this.sig(z * this.N + x) || this.fallen[z * this.N + x]) this.touch(x, z); }
  // Tuerme, Tore, Treppen und Hauptburgen beobachten: Anschluesse passen sich von selbst an
  watch() {
    const w = this.world; if (this._watchT === w.t && this._watchN === w.blds.length) return; this._watchT = w.t; this._watchN = w.blds.length;
    const live = this.live ||= new Map(); let n = 0, ch = false; for (const b of w.blds) { const t = b.t; if (!TOWERISH(b) && t !== 'stairs' && t !== 'keep') continue; n++; const o = live.get(b.id); if (o) { o.hp = b.hp / (b.mhp || 1); o.k = this.tick; if (o.y === b.y) continue; } ch = true; live.set(b.id, { b, x: b.x, z: b.z, w: b.w, d: b.d, y: b.y, hp: 1, k: this.tick }); if (TOWERISH(b)) this.docks.set(b.id, new Dock(b)); this.around(b, false); }
    if (n !== live.size) for (const [id, o] of live) if (o.k !== this.tick) { live.delete(id); this.docks.delete(id); this.around(o, TOWERISH(o.b) && o.b.hp <= 0); ch = true; } if (ch) this.topo = true;
  }
  around(b, fell) { for (let z = b.z - 1; z <= b.z + b.d; z++) for (let x = b.x - 1; x <= b.x + b.w; x++) { if (x < 0 || z < 0 || x >= this.N || z >= this.N) continue; const i = z * this.N + x, inn = x >= b.x && z >= b.z && x < b.x + b.w && z < b.z + b.d; if (inn) this.fallen[i] = fell ? 3 : 0; if (!inn && this.world.wk[i]) this.touch(x, z); } }
  // Innen oder aussen? Eine Flut vom Kartenrand zaehlt, wie viele Mauern zu queren sind (0 = Feld, 1 = Vorburg, 2 = Kernburg …).
  // Die Seite mit der kleineren Zahl ist aussen. Sind beide gleich (freistehende oder unfertige Mauer), entscheidet die Richtung zur Hauptburg
  classify() {
    const { N, world: w, bar, lev } = this; bar.fill(0); lev.fill(255); for (let i = 0; i < N * N; i++) if (w.wk[i] || this.fallen[i] || (w.occ[i] && this.docks.has(w.occ[i]))) bar[i] = 1;
    let [cur, nxt] = this.fifo, n = 0, m = 0, L = 0; const put = i => { if (lev[i] !== 255) return; if (bar[i]) { lev[i] = L + 1; nxt[m++] = i; } else { lev[i] = L; cur[n++] = i; } }; for (let k = 0; k < N; k++) { put(k); put((N - 1) * N + k); put(k * N); put(k * N + N - 1); }
    for (; n && L < 250; L++) { while (n) { const i = cur[--n], x = i % N; if (x > 0) put(i - 1); if (x < N - 1) put(i + 1); if (i >= N) put(i - N); if (i < N * N - N) put(i + N); } [cur, nxt] = [nxt, cur]; n = m; m = 0; }
    const keep = {}; for (const b of w.blds) if (b.t === 'keep') keep[b.pl] = b;
    for (let i = 0; i < N * N; i++) {
      if (!w.wk[i]) { this.cls[i] = 0; continue; } const x = i % N, z = (i / N) | 0, own = keep[w.wown[i]]; let c = 0, lo = 255, hi = 0; for (let Z = Math.max(0, z - 1); Z <= Math.min(N - 1, z + 1); Z++) for (let X = Math.max(0, x - 1); X <= Math.min(N - 1, x + 1); X++) { const j = Z * N + X; if (!bar[j]) { lo = Math.min(lo, lev[j]); hi = Math.max(hi, lev[j]); } }
      for (let d = 0; d < 4; d++) {
        const X = x + DX[d], Z = z + DZ[d]; let e; if (X < 0 || Z < 0 || X >= N || Z >= N) e = OUTER; else {
          const j = Z * N + X, id = w.occ[j]; if (w.wk[j] >= 2 || (w.wk[i] === 1 && w.wk[j])) e = CONN; else if (id && this.docks.has(id)) e = this.docks.get(id).b.t === 'lookout' ? PLAIN : DOCK; else if (this.fallen[j] || this.notschanze(j)) e = RAW; else {
            const b = id ? this.live.get(id)?.b : null; if (b && b.t === 'stairs' && ((b.rot + 4) & 3) === d && Math.abs(X + 0.5 - (b.cx - DX[d] * 0.5)) + Math.abs(Z + 0.5 - (b.cz - DZ[d] * 0.5)) < 0.2) e = PLAIN; else if (lo < hi) e = lev[j] < hi ? OUTER : INNER; else { const n = SCHRAEG.richtung(this, i, d); e = !own || (x + 0.5 - own.cx) * n[0] + (z + 0.5 - own.cz) * n[1] >= 0 ? OUTER : INNER; } } }
        c |= e << (4 * d);
      }
      if (c !== this.cls[i]) { this.cls[i] = c; this.touch(x, z); }
    }
    SCHRAEG.finde(this.roh); this.linie = faden(this); for (let i = 0; i < N * N; i++) this.dia[i] = this.linie.has(i) ? 0 : this.roh.dia[i]; // Treppenkacheln am Zug zeichnet der Streifen (mauer-wuchs.js), den Rest schraege.js
  }
  // ----- Gewachsene Mauern: mauer-wuchs.js -----
  eine(i) { if (this.stale[i]) return; this.stale[i] = 1; const k = (((i / this.N) | 0) / BS | 0) * this.nb + ((i % this.N) / BS | 0), b = this.blocks[k]; if (!b.dirty) { b.dirty = true; this.queue.push(k); } } // nur diese eine Kachel neu
  abschnitt(i) { if (i < 0) return null; const bw = this.world.pl?.[this.world.wown[i]]?.bauweise || null; let A = this.abs[i]; if (!A || A.bw !== bw) { A = this.abs[i] = abschnitt(i % this.N, (i / this.N) | 0, this.world.map?.seed ?? 0, bw); A.bw = bw; } return A; } // gemerkt je Kachel und Bauweise ihres Herrn
  offen(i) { return this.frei.has(i); } // hier hat eine Leiter oder ein Ebenhoch die Hurde aufgerissen
  aufMauer(x, z, R) { return aufMauer(this, x, z, R); }
  davor(tx, tz, gx, gz, abstand, R) { return davor(this, tx, tz, gx, gz, abstand, R); }
  anWand(x, z, R) { return anWand(this, x, z, R); }
  kachelBei(x, z, R) { return kachelBei(this, x, z, R); }
  krone(o, d, i, R) { return krone(this, o, d, i, R); }
  neben(x, z, R, luft) { return neben(this, x, z, R, luft); }
  strahl(i, ...o) { return strahl(this, i, ...o); }
  flucht(i, ...o) { return flucht(this, i, ...o); }
  ort(u, x, z, R) { return ort(this, u, x, z, R); }
  liegt(R, k) { return liegt(this, R, k); }
  steht(b, rec) { return steht(this, b, rec); }
  ereignis(e) { return ereignis(this, e); }
  // Wo gestuermt wird, brechen die Angreifer die Hurde auf. Die Luecke bleibt, bis die Kachel neu gebaut wird
  sturmstellen() {
    for (const ladder of this.world.ladders) {
      const i = ladder.tz * this.N + ladder.tx;
      if (ladder.k === 'belfry') clearBridge(this, ladder);
      if (this.frei.has(i) || this.world.wk[i] !== 3) continue;
      this.frei.add(i);
      // A short end can inherit its hoarding from the adjacent section.
      const line = this.linie?.get(i);
      const section = line ? line.S.teil(line.q) : this.abschnitt(i);
      if (section.hurde) this.eine(i);
    }
  }
  // Breschen, an denen geflickt wird: Die Nachbarn sollen anschließen (den Bau selbst zeigt mauer-bau.js). Dazu der Schutt unter Palisaden, der mit der Zeit nachgibt oder waechst
  baustellen() {
    const L = this.world.notbau || [], B = this.bau; for (const q of L) { const s = 1; if (B.get(q.i) !== s) { B.set(q.i, s); this.touch(q.i % this.N, (q.i / this.N) | 0); } }
    if (B.size > L.length) for (const i of [...B.keys()]) if (!L.some(q => q.i === i)) { B.delete(i); this.touch(i % this.N, (i / this.N) | 0); }
    if (this.tick % 40 === 0) for (const [i, s] of this.schanzen) { if (!this.world.wk[i]) this.schanzen.delete(i); else if (Math.abs(this.schuttum(i) - s) > 9 || !this.notschanze(i)) { this.schanzen.delete(i); this.topo = true; this.touch(i % this.N, (i / this.N) | 0); } }
  }
  update() {
    const wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0;
    if (wet !== this._wet) { this._wet = wet; this.mat = this._mats[wet]; for (const B of this.blocks) if (B.mesh) B.mesh.material = this.mat; }
    GRABEN.updateFill(this);
    if (this.staub && !--this.staub.n) this.staub.weg(); this.tick = (this.tick || 0) + 1; this.watch(); this.bauschau.beginne(); if (this.world.notbau?.length || this.bau.size || this.schanzen.size) this.baustellen(); if (this.topo) { this.topo = false; this.classify(); } if (this.world.ladders?.length) this.sturmstellen(); if (this.umriss) { this.umriss = false; GRABEN.finde(this); } if (this.queue.length) this.umbauen(); this.bauschau.bild();
  }
  umbauen() {
    const t0 = performance.now(); let n = 0;
    while (this.queue.length) { const k = this.queue.shift(); this.rebuild(k); n++; if (!this.first && performance.now() - t0 > this.budget) break; } this.first = false; this.stats.blocks = n; this.stats.ms = performance.now() - t0;
  }
  // Bauweise und Ton einer Kachel in den Puffer. Über einer alten Bresche ist der Stein jünger und heller
  stoffZu(pl) { return STOFF[this.world.pl?.[pl]?.bauweise] || null; }
  teil(i) { const f = this.linie?.get(i); return this.world.wk[i] === 3 && !this.opts.raster ? (f ? f.S.teil(f.q) : this.abschnitt(i)) : null; }
  holzwall(i) { return this.world.wk[i] > 1 && !!this.stoffZu(this.world.wown[i])?.holz; }
  stoffe(b, i) { const w = this.world, A = this.teil(i), eigen = this.stoffZu(w.wown[i]); b.jung = null; b.stoff = eigen || HAUT[A?.haut] || null; b.ton = !A || eigen?.holz ? null : eigen ? A.ton.map(v => 1 + (v - 1) * 0.5) : A.ton; if (w.naht?.[i] >= ZU && w.wk[i] > 1 && !eigen?.holz) { b.ton = (b.ton || [1, 1, 1]).map((v, k) => (1 + (v - 1) * 0.4) * (eigen?.id === 'feldstein' ? FRISCH.feld : FRISCH.stein)[k]); b.jung = FRISCH.ziegel; b.neuwand = true; } b.neuholz = w.naht?.[i] >= ZU && w.wk[i] > 1 && !!eigen?.holz; b.ohneLaub = !!this.bauschau?.kahl.has(i); return b; } // Backstein und Feldstein der Parteien schwanken nur halb so stark
  // Eine Mauerkachel in den Puffer b, mit allem, was an ihr hängt
  kachel(b, i) {
    const w = this.world, N = this.N, x = i % N, z = (i / N) | 0, q = w.wk[i]; if (!q) return; const f = this.linie?.get(i), A = this.teil(i); this.stoffe(b, i);
    const V = f ? f.S.lade(this.umbau).sicht : q > 1 ? grenze(this, i) : this, X = f ? f.x : x, Z = f ? f.z : z, I = f ? f.i : i; b.linie = f ? f.S : null; // im Zug: gerader Streifen im gedachten Raster, lege() biegt ihn
    if (q === 1 && this.notschanze(i)) { this.schanzen.set(i, this.schuttum(i)); this.bohle(b, i, null); } else if (q === 1) palisadeTile(V, b, X, Z, I); else stoneTile(V, b, X, Z, I); if (A && !b.stoff?.holz) BEIWERK(V, b, X, Z, I, A, this.stage(i)); b.linie = null; b.ton = null; b.jung = null; b.stoff = null; b.neuwand = b.neuholz = b.ohneLaub = false;
  }
  // Was der Block gerade an dieser Kachel zeigt, als eigenes Netz
  stueckVon(i) { const x = i % this.N, z = (i / this.N) | 0, B = this.blocks[((z / BS) | 0) * this.nb + ((x / BS) | 0)], g = B.mesh?.geometry, t = ((z % BS) * BS + x % BS) * 4, R = B.r, b = this.buf; if (!g || !R || R[t + 1] <= R[t]) return null; b.reset(); b.take(g, R[t], R[t + 1], R[t + 2], R[t + 3]); merge(b, g); const q = b.geometry(); b.reset(); return q; }
  // Bohlwerk in einer Bresche: fertig (bau leer) oder als Baustelle mit dem Eintrag aus w.notbau
  bohle(b, i, bau) {
    const w = this.world, N = this.N, x = i % N, z = (i / N) | 0, f = this.linie?.get(i), V = f ? f.S.lade(this.umbau).sicht : this, X = f ? f.x : x, Z = f ? f.z : z, I = f ? f.i : i; b.stoff = this.stoffZu(bau ? bau.pl : w.wown[i]); b.ton = null; b.linie = f ? f.S : null; b.innen = bau ? bau.d ?? -1 : (w.naht?.[i] || 0) % ZU - 1; cornerNoise(V, X, Z);
    SCHADEN.notschanze(V, b, X, Z, I, w.tileH(i) + WALL_BY_K[1].h, bau ? 0 : this.stage(i), bauseite(this, i, f, bau ? (bau.d ?? -1) + 1 : w.naht?.[i] % ZU)); b.linie = null; b.stoff = null;
  }
  rebuild(k, all) {
    const t0 = performance.now(), B = this.blocks[k], N = this.N, w = this.world, b = this.buf, wb = this.wbuf, x0 = (k % this.nb) * BS, z0 = ((k / this.nb) | 0) * BS, og = B.mesh?.geometry, ow = B.water?.geometry, R = B.r, W = B.w, nr = new Int32Array(BS * BS * 4), nw = new Int16Array(BS * BS).fill(-1); B.dirty = false; b.reset(); wb.reset(); this.umbau++; let kept = 0;
    for (let z = z0; z < Math.min(N, z0 + BS); z++) for (let x = x0; x < Math.min(N, x0 + BS); x++) {
      const i = z * N + x, t = (z - z0) * BS + x - x0, v0 = b.n, i0 = b.ni;
      if (R && !all && !this.stale[i]) { if (R[t * 4 + 1] > R[t * 4]) { b.take(og, R[t * 4], R[t * 4 + 1], R[t * 4 + 2], R[t * 4 + 3]); kept++; } if (W[t] >= 0) { nw[t] = wb.t; wb.take(ow, W[t]); kept++; } }
      else {
        const q = w.wk[i], m = w.moat[i]; this.stale[i] = 0;
        if (this.bauschau.hat(i)) this.bauschau.veraltet(i); else if (q) this.kachel(b, i); if (!q && this.fallen[i] && !w.occ[i] && m !== 2 && !this.opts.ohneSchutt) rubbleTile(this, b, x, z, this.fallen[i] === 2);
        if (!q && m === 2) { nw[t] = wb.t; GRABEN.kachel(this, b, wb, x, z); } else if (!q && m === 1) plannedMoat(this, b, x, z); if (this.tar(i) || (!q && m !== 2 && !w.occ[i] && GRABEN.pechNah(this, x, z))) GRABEN.pech(this, b, x, z);
      }
      nr[t * 4] = v0; nr[t * 4 + 1] = b.n; nr[t * 4 + 2] = i0; nr[t * 4 + 3] = b.ni;
    }
    if (kept) { merge(b, og); merge(wb, ow); } B.r = nr; B.w = nw; this.put(B, 'mesh', b.ni ? b.geometry() : null, this.mat, true); this.put(B, 'water', wb.t ? wb.geometry() : null, this.water, false);
    const S = this.stats; S.tris += b.ni / 3 - (B.tris || 0); B.tris = b.ni / 3; S.last = performance.now() - t0; S.worst = Math.max(S.worst, S.last);
  }
  put(B, key, geo, mat, cast) { const o = B[key]; if (!geo) { if (o) { this.group.remove(o); o.geometry.dispose(); B[key] = null; } return; } if (o) { o.geometry.dispose(); o.geometry = geo; return; } const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = cast ? -2 : 1; this.group.add(m); B[key] = m; }
  dispose() { this.staub?.weg(); this.bauschau.dispose(); for (const B of this.blocks) { this.put(B, 'mesh', null); this.put(B, 'water', null); } this.group.removeFromParent(); for (const m of this._mats) m.dispose(); this.water.dispose(); }
}
