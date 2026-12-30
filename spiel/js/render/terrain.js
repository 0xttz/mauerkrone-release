// Gelaende: 32x32-Bloecke, deren Hoehe, Bodenart, Pfade und Hofboden aus kleinen Datentexturen kommen. Aendert sich die Welt,
// wird nur die Textur nachgeladen. Rund um die Karte liegt ein erfundener Rand (gleiches Material), dahinter Huegel und Bergkette.
import { villageMesh } from './floodplain.js';
import { uferEcke } from './graben.js';
import { pfadbild } from '../core/pfadbild.js';
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, all, bool, materialEnvIntensity, attribute, texture, textureLoad, uniform, property, varyingProperty, positionGeometry, positionWorld, cameraPosition, cameraViewMatrix, vec2, vec3, vec4, ivec2, float, mix, smoothstep, step, clamp, max, min, abs, dot, normalize, dFdx, dFdy, fract, floor, length, select, pow, sin, exp, varying, output, transformNormalByViewMatrix,
} from '../../lib/three.tsl.js';
import { U, noiseTex, shadowWithClouds, cloudShadow, hazeAt, himmelsspiegel, NUR_SCHATTEN } from './atmos.js';
import { mattlicht } from './bodenlicht.js';
import { boeAus, gustUV, MITTEL } from './boe.js';
import { Wiesenwuchs } from './wiesenwuchs.js';
import { Jahrdecke, liegt } from './jahrdecke.js';
import { Schneespur } from './schneespur.js';
import { groundTex, GT, GT_SCALE, GT_PROPS } from './groundtex.js';
import { TER } from '../data/terrain.js';
import { BLD } from '../data/buildings.js';
import { SPOTS } from '../data/spots/burg.js';
import { fbm, ridged } from '../core/noise.js';
import { RNG, hash2 } from '../core/rng.js';
import { clamp as cl, lerp, smooth } from '../core/math.js';

export const WATER_Y = -0.35;
export const CHUNK = 32;
export const SNOW_COL = vec3(0.80, 0.86, 0.95);
// Wiese, Au, Trockenwiese, Waldboden und Ufersand bilden eine Familie (Ebene GRASS); ihre Anteile stehen weich verwischt in vTex
const TER_GT = [GT.GRASS, GT.GRASS, GT.GRASS, GT.GRASS, GT.ROCK, GT.BED, GT.BED, GT.MARSH, GT.GRASS, GT.DIRT], DEP_GT = [0, GT.STONE, GT.IRON, GT.PITCH];
const SCHICHT = [GT.GRASS, GT.MEADOW, GT.DRY, GT.FOREST, GT.SAND], _vmax = new Float32Array(4), _vmin = new Float32Array(4); // SCHICHT: nichts davon, dann die Kanaele von vTex
// Graswuchs je Bodenart (0..1), Reihenfolge wie TER
const TER_LUSH = [0.8, 1, 0.6, 0.06, 0.12, 0, 0, 0.9, 0.34, 0.04];
const half = THREE.DataUtils.toHalfFloat;

// ---------- Boden unter Gebaeuden ----------
// Hofart je Kachel: [Ebene oder -1 (Boden bleibt), Graswuchs 0..1, Abnutzung ringsum 0..1]
const PAVED = new Set(['keep', 'gate1', 'gate2', 'turret', 'towerSq', 'towerRd', 'towerGr', 'church', 'minster', 'fountain', 'court', 'statue', 'market', 'bower', 'stairs']);
const GREEN = new Set(['garden', 'maypole', 'pond', 'abbey', 'shrine', 'bannerpole', 'tourney']);
const HERDS = new Set(['dairy', 'sheep']);
function yardOf(b, lx, lz) { // lx, lz = Kachel im ungedrehten Gebaeude
  const t = b.t, D = BLD[t]; if (!D) return [GT.YARD, 0, 1];
  if (t === 'pit') return [-1, 1, 0];
  if (D.need && D.need.dep) return [-1, 0, 0.8];
  if (D.field || HERDS.has(t) || t === 'piggery' || t === 'bees') {
    const hut = Array.isArray(D.walk) && D.walk.some(w => lx >= w[0] && lz >= w[1] && lx <= w[2] && lz <= w[3]);
    if (hut) return [GT.YARD, 0, 0.7]; if (HERDS.has(t) || t === 'bees' || (D.field && D.field.kind === 'apple')) return [-1, 0.45, 0.35]; if (t === 'piggery') return [GT.DIRT, 0.04, 0.6]; return [GT.FIELD, 0, 0.4];
  }
  if (GREEN.has(t)) return [-1, 0.35, 0.45];
  if (PAVED.has(t)) return [GT.PAVE, 0, 1];
  if (t === 'camp' || t === 'siegetent' || t === 'stock') return [GT.DIRT, 0.03, 0.9];
  if (t === 'hamlet') return [GT.YARD, 0.12, 0.8];
  return [GT.YARD, 0, 0.9];
}

// ---------- Datenschicht: erweiterte Karte (E x E Kacheln, Rand M) samt Texturen ----------
const LANDS = new WeakMap();
export const landOf = world => { let l = LANDS.get(world); if (!l) LANDS.set(world, l = new Land(world)); return l; };

export const TRAIL_LOW = 60, TRAIL_HIGH = 110;
const ROAD = 228; // Abnutzung fester Strassen (TER.DIRT) im Pfadkanal
export class Land {
  constructor(world) {
    this.world = world; const N = this.N = world.N, seed = this.seed = (world.map && world.map.seed) || 7;
    const E = this.E = Math.ceil((N + 72) / CHUNK) * CHUNK, M = this.M = (E - N) >> 1, C = E + 1; this.C = C;
    this.h = new Float32Array(C * C); this.ter = new Uint8Array(E * E); this.version = 0; this.hVersion = 0; this.propVersion = 0;
    this.floodplain = world.mission?.id === 'mb9';
    this._edges();
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const x = i - M, z = j - M; this.h[j * C + i] = x >= 0 && z >= 0 && x <= N && z <= N ? world.h[z * (N + 1) + x] : this.outside(x, z); }
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { const x = i - M, z = j - M; this.ter[j * E + i] = x >= 0 && z >= 0 && x < N && z < N ? world.map.ter[z * N + x] : this._terOutside(i, j); }
    // Texturen: Eckhoehen je Kachel, Neigung, Kachelart, Abnutzung
    const tex = (data, n, fmt, type, lin) => { const t = new THREE.DataTexture(data, n, n, fmt, type); t.magFilter = t.minFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    this.hQ = new Float32Array(E * E * 4); this.gQ = new Uint16Array(C * C * 4); this.kQ = new Uint8Array(E * E * 4); this.wQ = new Uint8Array(E * E * 4); this.vQ = new Uint8Array(E * E * 4); this.sQ = new Uint8Array(E * E * 8); this.hang = new Float32Array(C * C); const B = E / CHUNK; this.kann = new Uint8Array(E * E).fill(63); this.strasse = new Uint8Array(E * E); this.blockV = new Uint32Array(B * B); this.grob = new Uint8Array(B * B); // hang = Steigung je Ecke, kann = was das Bodenprogramm der Kachel koennen muss, je Block: Stand und noch nicht genau eingeteilt
    this.hTex = tex(this.hQ, E, THREE.RGBAFormat, THREE.FloatType, false); this.gTex = tex(this.gQ, C, THREE.RGBAFormat, THREE.HalfFloatType, true);
    this.kTex = tex(this.kQ, E, THREE.RGBAFormat, THREE.UnsignedByteType, false); this.wTex = tex(this.wQ, E, THREE.RGBAFormat, THREE.UnsignedByteType, true); this.vTex = tex(this.vQ, E, THREE.RGBAFormat, THREE.UnsignedByteType, true); this.sTex = tex(this.sQ, E * 2, THREE.RGFormat, THREE.UnsignedByteType, true);
    this.shade = new Float32Array(E * E); this.extraTrees = null; this._t = 0; this._watch = {};
    this.decke = new Jahrdecke(this); this.spur = new Schneespur(this); this.spur.anlegen(); this.weg = new Uint8Array(E * E); this._pfade(false); this._snap(); this._heights(0, 0, E, E); this._trees(); this._roads(); this._veg(); this._tiles(0, 0, E, E);
    this.nodes = landNodes(this);
  }
  inMap(x, z) { return x >= 0 && z >= 0 && x < this.N && z < this.N; }

  // ----- erfundenes Umland -----
  // Kartenrand vorbereiten: rohe und geglaettete Randhoehen, austretende Fluesse
  _edges() {
    const N = this.N, h = this.world.h, C = N + 1, wetBelow = WATER_Y - 0.04;
    const index = (s, k) => (k === 0 ? s : k === 1 ? N * C + s : k === 2 ? s * C : s * C + N);
    let sum = 0, n = 0; this.sides = [];
    for (let k = 0; k < 4; k++) {
      const raw = new Float32Array(C), dry = new Float32Array(C), runs = []; for (let s = 0; s <= N; s++) { raw[s] = h[index(s, k)]; dry[s] = Math.max(raw[s], 0.18); sum += dry[s]; n++; }
      for (let s = 0, a = -1; s <= N + 1; s++) { const wet = s <= N && raw[s] < wetBelow; if (wet && a < 0) a = s; if (!wet && a >= 0) { let lo = 9; for (let q = a; q < s; q++) lo = Math.min(lo, raw[q]); runs.push({ c: (a + s - 1) / 2, w: (s - a) / 2 + 0.4, bed: Math.min(lo, -0.9), open: a === 0 || s > N }); a = -1; } }
      const blur = r => { const o = new Float32Array(C); for (let s = 0; s <= N; s++) { let a = 0, c = 0; for (let q = -r; q <= r; q++) { const w = 1 - Math.abs(q) / (r + 1), p = cl(s + q, 0, N); a += dry[p] * w; c += w; } o[s] = a / c; } return o; };
      this.sides.push({ raw, b1: blur(3), b2: blur(11), runs });
    }
    this.edgeMean = sum / n;
    if (this.floodplain) return; // Die Nogat hat ihr eigenes Umland.
    // Auch ein breites Bett zieht weiter, wenn es mit zwei Ufern bis zur Gegenseite reicht.
    // Nur beim Aufbau den nassen Gelaendeecken folgen, auch unter Bruecken und durch Furten.
    let basin, id = 0;
    for (let k = 0; k < 4; k++) for (const r of this.sides[k].runs) {
      r.lake = r.w > 7;
      const other = k ^ 1, opposite = this.sides[other].runs; // Nord/Sued, West/Ost
      if (!r.lake || r.open || !opposite.some(q => !q.open)) continue;
      basin ??= new Uint16Array(C * C);
      const start = index(Math.floor(r.c), k);
      if (!basin[start]) {
        const queue = [start]; basin[start] = ++id;
        const visit = i => { if (!basin[i] && h[i] < wetBelow) { basin[i] = id; queue.push(i); } };
        for (let j = 0; j < queue.length; j++) {
          const i = queue[j], x = i % C;
          if (x > 0) visit(i - 1); if (x < N) visit(i + 1);
          if (i >= C) visit(i - C); if (i < N * C) visit(i + C);
        }
      }
      r.lake = !opposite.some(q => !q.open && basin[index(Math.floor(q.c), other)] === basin[start]);
    }
  }
  _side(x, z) { const N = this.N, ox = x < 0 ? -x : x > N ? x - N : 0, oz = z < 0 ? -z : z > N ? z - N : 0; return ox > oz ? [x < 0 ? 2 : 3, cl(z, 0, N), Math.hypot(ox, oz), z] : [z < 0 ? 0 : 1, cl(x, 0, N), Math.hypot(ox, oz), x]; }
  // Hoehe ausserhalb der Karte: Randhoehe laeuft in sanfte Huegel aus, Fluesse ziehen weiter
  outside(x, z) {
    const N = this.N, [k, s0, d, sRaw] = this._side(x, z), E = this.sides[k], seed = this.seed; if (d < 1e-6) return E.raw[Math.round(s0)];
    const s = cl(s0 + (fbm(x * 0.09, z * 0.09, 2, seed + 3) - 0.5) * Math.min(d, 22) * 0.9, 0, N), i = Math.min(N - 1, s | 0), f = s - i, L = a => a[i] + (a[i + 1] - a[i]) * f;
    const he = lerp(lerp(L(E.raw), L(E.b1), smooth(0, 5, d)), L(E.b2), smooth(4, 16, d));
    if (this.floodplain) {
      // Only the scenery beyond the map. The wide Nogat is a river at both edges, not a lake.
      const meadow = 0.3 + 0.95 * fbm(x * 0.019, z * 0.019, 3, seed + 7);
      let h = lerp(he, meadow, smooth(0, 18, d));
      for (const r of E.runs) {
        const bend = 16 * Math.sin(d / 42) - 8 * Math.sin(d / 22);
        const width = r.w * (1 + 0.1 * Math.sin(d / 21));
        const bank = Math.abs(sRaw - r.c - bend) / width;
        h = lerp(h, r.bed, smooth(0, 5, d) * smooth(1.3, 0.62, bank));
      }
      return h;
    }
    const roll = fbm(x * 0.024 + 5, z * 0.024 + 9, 4, seed + 7), big = fbm(x * 0.0085 + 3, z * 0.0085, 3, seed + 8);
    let H = this.edgeMean * 0.6 + 0.4 + (roll - 0.42) * lerp(7, 15, smooth(10, 120, d)) + (big - 0.42) * 30 * smooth(12, 120, d) + 9 * smooth(40, 260, d) + ridged(x * 0.009, z * 0.009, 3, seed + 21) * 26 * smooth(90, 330, d);
    H = H < 0.3 ? 0.3 / (1 + (0.3 - H) * 0.8) + 0.06 * roll : H; let h = lerp(he, H, smooth(0, 26, d));
    for (const r of E.runs) { // Flusslauf fortsetzen, Seen schliessen sich
      const lake = r.lake, sc = r.c + (fbm(d * 0.03, r.c, 3, seed + 31) - fbm(0, r.c, 3, seed + 31)) * Math.min(d, 60) * 1.5; let w = lake ? r.w * Math.sqrt(Math.max(0, 1 - (d / (r.w * 1.6)) ** 2)) : r.w * (1 + d * 0.012), q = Math.abs(sRaw - sc); const on = smooth(0, 5, d);
      if (!lake && d > 58) { const e = Math.hypot((d - 96) * 0.8, sRaw - sc) - 25 * (0.72 + 0.6 * fbm(x * 0.03, z * 0.03, 3, seed + 33)), ch = d < 96 ? q - w : 99, m = Math.min(e, ch); w = 4; q = m + 4; } // Fluss muendet in einen See
      if (w < 0.2) continue; h = lerp(h, Math.min(h, 0.32 + 0.03 * q), on * (1 - smooth(w + 1, w + 24, q))); h = lerp(h, Math.min(h, r.bed), on * smooth(w * 1.25 + 0.6, w * 0.45, q));
    }
    return h;
  }
  _terOutside(i, j) {
    const C = this.C, h = this.h, o = j * C + i, a = h[o], b = h[o + 1], c = h[o + C], d = h[o + C + 1], m = (a + b + c + d) / 4, N = this.N, x = i - this.M, z = j - this.M, seed = this.seed;
    if (m < -0.9) return TER.DEEP; if (m < WATER_Y) return TER.SHALLOW;
    const [k, s, dist] = this._side(x + 0.5, z + 0.5), n = fbm(x * 0.13, z * 0.13, 3, seed + 41);
    if (Math.min(a, b, c, d) < WATER_Y + 0.12) return TER.SAND; if (Math.max(a, b, c, d) - Math.min(a, b, c, d) > 1.35) return TER.ROCK;
    if (dist + (n - 0.5) * 16 < 7) { const q = cl(Math.round(s + (hash2(x, z, 9) - 0.5) * 3), 0, N - 1), t = this.world.map.ter[k === 0 ? q : k === 1 ? (N - 1) * N + q : k === 2 ? q * N : q * N + N - 1]; if (t !== TER.DEEP && t !== TER.SHALLOW && t !== TER.SAND && t !== TER.ROCK) return t; }
    if (this.forestAt(x, z, dist)) return TER.FOREST; const f = fbm(x * 0.03 + 70, z * 0.03, 3, seed + 43); return f > 0.6 ? TER.DRY : f < 0.42 && m < 1.6 ? TER.MEADOW : TER.GRASS;
  }
  forestNoise(x, z, d) { return fbm(x * 0.032, z * 0.032, 4, this.seed + 51) + 0.05 * smooth(20, 120, d); }
  forestAt(x, z, d = 60) { return this.forestNoise(x, z, d) > 0.535; }

  // ----- Hoehen -----
  heightAt(x, z) {
    const C = this.C, E = this.E, u = x + this.M, v = z + this.M; if (!(u >= 0 && v >= 0 && u <= E && v <= E)) return Number.isFinite(u + v) ? this.outside(x, z) : 0;
    const i = Math.min(E - 1, u | 0), j = Math.min(E - 1, v | 0), o = j * C + i, h = this.h, a = h[o], b = h[o + 1], c = h[o + C], d = h[o + C + 1], m = (a + b + c + d) * 0.25, X = u - i - 0.5, Z = v - j - 0.5;
    if (Math.abs(X) > Math.abs(Z)) return X > 0 ? m + X * (b + d - 2 * m) + Z * (d - b) : m - X * (a + c - 2 * m) + Z * (c - a);
    return Z > 0 ? m + Z * (c + d - 2 * m) + X * (d - c) : m - Z * (a + b - 2 * m) + X * (b - a);
  }
  slopeAt(x, z) { const e = 0.8; return Math.hypot(this.heightAt(x + e, z) - this.heightAt(x - e, z), this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e); }
  // Kacheldaten an einer Weltposition
  terAt(x, z) { const i = Math.floor(x + this.M), j = Math.floor(z + this.M), E = this.E; return i < 0 || j < 0 || i >= E || j >= E ? TER.GRASS : this.ter[j * E + i]; }
  _heights(i0, j0, i1, j1) { // Kachelbereich (erweitert)
    const { E, C, h, hQ, gQ } = this, W = this.world.h, N = this.N, M = this.M; let ch = !this.hVersion;
    for (let j = Math.max(j0, M); j <= Math.min(j1, M + N); j++) for (let i = Math.max(i0, M); i <= Math.min(i1, M + N); i++) { const o = j * C + i, v = W[(j - M) * (N + 1) + i - M]; if (h[o] !== v) { h[o] = v; ch = true; } }
    if (!ch) return; // nur Bebauung geaendert: Hoehen, Wasser und Pflanzen bleiben unberuehrt
    for (let j = Math.max(0, j0 - 1); j < Math.min(E, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(E, i1 + 1); i++) { const o = j * C + i, k = (j * E + i) * 4; hQ[k] = h[o]; hQ[k + 1] = h[o + 1]; hQ[k + 2] = h[o + C]; hQ[k + 3] = h[o + C + 1]; }
    const H = (i, j) => h[cl(j, 0, E) * C + cl(i, 0, E)];
    for (let j = Math.max(0, j0 - 3); j <= Math.min(E, j1 + 3); j++) for (let i = Math.max(0, i0 - 3); i <= Math.min(E, i1 + 3); i++) {
      const c = H(i, j), l = H(i - 1, j), r = H(i + 1, j), u = H(i, j - 1), d = H(i, j + 1), k = (j * C + i) * 4; // Sobel glaettet das Licht
      const gx = (2 * (r - l) + H(i + 1, j - 1) - H(i - 1, j - 1) + H(i + 1, j + 1) - H(i - 1, j + 1)) / 8, gz = (2 * (d - u) + H(i - 1, j + 1) - H(i - 1, j - 1) + H(i + 1, j + 1) - H(i + 1, j - 1)) / 8;
      const cv = (H(i - 3, j) + H(i + 3, j) + H(i, j - 3) + H(i, j + 3)) / 4 - c; gQ[k] = half(c); gQ[k + 1] = half(gx); gQ[k + 2] = half(gz); gQ[k + 3] = half(cl(cv, -4, 4)); this.hang[j * C + i] = Math.hypot(gx, gz);
    }
    this.hTex.needsUpdate = this.gTex.needsUpdate = true; this.hVersion++; this.version++;
  }

  // ----- Kachelarten, Pfade, Hoefe -----
  _yards() { // Hofart je Karten-Kachel aus world.occ / Mauern / Graeben
    const w = this.world, N = this.N, NN = N * N, Y = this.yard ||= { lay: new Int8Array(NN), lush: new Float32Array(NN), wear: new Float32Array(NN) }; Y.lay.fill(-1); Y.lush.fill(1); Y.wear.fill(0);
    const seen = new Map(), get = id => { let b = seen.get(id); if (b === undefined) { b = (w.bld && w.bld(id)) || (w.blds || []).find(x => x.id === id) || null; seen.set(id, b); } return b; };
    // Wird ein Bau gerade abgetragen (Bild: buildings.js, abtragen), kennt ihn die Rechnung schon nicht mehr. Sein Hof bleibt, bis der letzte Stein weg ist
    const alt = this.yardBau, nach = this.nach = new Map(), neu = this.yardBau = new Map(); if (alt) for (const [id, b] of alt) if (b.gone && !b.att && this.steht?.(b)) { nach.set(id, b); seen.set(id, b); neu.set(id, b); }
    const rest = i => { for (const b of nach.values()) { const x = i % N, z = (i / N) | 0; if (x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d) return b.id; } return 0; };
    for (let i = 0; i < NN; i++) {
      const id = (w.occ ? w.occ[i] : 0) || (nach.size ? rest(i) : 0), wk = w.wk ? w.wk[i] : 0, mo = w.moat ? w.moat[i] : 0;
      if (id && get(id)?.t === 'pit') continue; // ein Fleck Erde verriete die Fallgrube
      if (id) { const b = get(id); let y = [GT.YARD, 0, 0.9]; if (b) { const x = i % N - b.x, z = ((i / N) | 0) - b.z, W = b.w || 1, D = b.d || 1, r = (b.rot || 0) & 3, p = r === 0 ? [x, z] : r === 1 ? [D - 1 - z, x] : r === 2 ? [W - 1 - x, D - 1 - z] : [z, W - 1 - x]; y = yardOf(b, p[0], p[1]); } Y.lay[i] = y[0]; Y.lush[i] = y[1]; Y.wear[i] = y[2]; }
      else if (wk) { Y.lay[i] = wk > 1 ? GT.YARD : -1; Y.lush[i] = 0; Y.wear[i] = wk > 1 ? 0.9 : 0.55; } else if (mo === 2) { Y.lush[i] = 0; Y.wear[i] = 1; } else if (mo === 1) Y.lush[i] = 0.5;
    }
    // Vor und hinter jedem Tor draengt sich alles durch: Der Boden ist weit umher zu Schlamm getreten, nach aussen in Fetzen
    for (const b of seen.values()) if (b && BLD[b.t]?.gate) {
      const cx = b.x + (b.w || 1) / 2, cz = b.z + (b.d || 1) / 2, R = Math.max(b.w || 1, b.d || 1) / 2 + 4.2;
      for (let z = Math.max(0, Math.floor(cz - R)); z < Math.min(N, cz + R); z++) for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(N, cx + R); x++) {
        const i = z * N + x, d = Math.hypot(x + 0.5 - cx, z + 0.5 - cz) + (fbm(x * 0.31, z * 0.31, 2, 19) - 0.5) * 3; if (Y.lay[i] < 0 && !(w.wk && w.wk[i]) && !(w.moat && w.moat[i])) Y.wear[i] = Math.max(Y.wear[i], 0.95 * smooth(R, R - 3.4, d));
      }
    }
    for (const [id, b] of seen) if (b) neu.set(id, b);
    this._clearBrush(seen.values());
    this.propVersion++;
  }
  // Rebuild with the yards, not on camera moves or every change in trail wear.
  _clearBrush(buildings) {
    const N = this.N, brush = this.yard.brush ??= new Uint8Array(N * N);
    brush.fill(255);
    this.keepRotations = [];
    const clear = (x, z, width, depth, inner, outer) => {
      const x0 = Math.max(0, Math.floor(x - outer)), x1 = Math.min(N, Math.ceil(x + width + outer));
      const z0 = Math.max(0, Math.floor(z - outer)), z1 = Math.min(N, Math.ceil(z + depth + outer));
      for (let j = z0; j < z1; j++) {
        const dz = Math.max(0, z - j - 0.5, j + 0.5 - z - depth);
        for (let i = x0; i < x1; i++) {
          const dx = Math.max(0, x - i - 0.5, i + 0.5 - x - width), k = j * N + i;
          const d2 = dx * dx + dz * dz;
          if (d2 < outer * outer) brush[k] = Math.min(brush[k], 255 * smooth(inner * inner, outer * outer, d2));
        }
      }
    };
    for (const b of buildings) {
      if (!b || b.t === 'pit') continue;
      clear(b.x, b.z, b.w ?? 1, b.d ?? 1, 2, 4);
      if (b.t === 'keep' && this.world.toWorld) {
        this.keepRotations.push([b, b.rot]);
        const [x, z] = this.world.toWorld(b, ...SPOTS.keep.door);
        clear(x, z, 0, 0, 9, 12);
      }
    }
  }
  // weicher Schatten und Laubstreu unter Baeumen, so breit wie die Krone (Halbmesser je Art, hoechstens 3,4: weiter reicht das Nachziehen in poll nicht); ohne Angaben ueberall, sonst nur im Kachelbereich (erweitert, einschliesslich)
  _trees(i0 = 0, j0 = 0, i1 = this.E - 1, j1 = this.E - 1) {
    const { E, M, shade } = this; i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(E - 1, i1); j1 = Math.min(E - 1, j1); for (let j = j0; j <= j1; j++) shade.fill(0, j * E + i0, j * E + i1 + 1);
    const put = t => {
      const u = t.x + M - 0.5, v = t.z + M - 0.5, g = (t.g ?? 1), R = Math.min(3.4, Math.max(0.8, ([2.1, 3.1, 1.9, 2.5, 3.8, 1.8][t.k | 0] ?? 2.2) * g * (t.s || 1))); if (u + R < i0 || u - R > i1 || v + R < j0 || v - R > j1) return;
      for (let j = Math.max(j0, Math.ceil(v - R)); j <= v + R && j <= j1; j++) for (let i = Math.max(i0, Math.ceil(u - R)); i <= u + R && i <= i1; i++) { const d = Math.hypot(i - u, j - v) / R; if (d < 1) shade[j * E + i] = Math.min(1, shade[j * E + i] + (1 - d) * 0.42 * Math.min(1, g * 1.6)); }
    };
    for (const t of this.world.trees || []) if (t.st !== 2) put(t); for (const t of this.extraTrees || []) put(t); this.decke.neu = true;
  }
  _roads() { // feste Strassen (TER.DIRT) weich verwischt: Mitte Erde, Rand zertretenes Gras
    const { E, ter } = this, r = this.road ||= new Uint8Array(E * E), W = [1, 2, 1, 2, 4, 2, 1, 2, 1]; r.fill(0); for (let i = 0; i < E * E; i++) if (ter[i] === TER.DIRT) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i % E + a, z = ((i / E) | 0) + b; if (x >= 0 && z >= 0 && x < E && z < E) r[z * E + x] += W[(b + 1) * 3 + a + 1]; }
    for (let i = 0; i < E * E; i++) if (r[i]) r[i] = ter[i] === TER.DEEP || ter[i] === TER.SHALLOW ? 0 : Math.min(ROAD, r[i] / 16 * 1.3 * ROAD);
    this._ruts();
    this.propVersion++;
  }
  // Trampelpfade aus w.pfad (js/core/pfadbild.js) in den Pfadkanal. Sie wachsen langsam, alle drei Sekunden nachsehen genügt. true = es hat sich etwas geändert
  _pfade(zeigen = true) {
    const w = this.world, { N, M, E, weg, wQ } = this; if (!w.pfad) return false;
    let T = null, extra = [];
    if (this.netz?.size) {
      T = this._tuerSet ||= new Set(); T.clear();
      for (const b of w.blds) { const d = w.door(b); T.add(w.idx(d[0], d[1])); }
      extra = this._netzFlat ||= []; extra.length = 0;
      for (const arr of this.netz.values()) for (let j = 0; j < arr.length; j++) extra.push(arr[j]);
    }
    const B = this._pb = pfadbild(w.pfad, N, this._pb, i => w.occ[i] > 0 || w.wk[i] > 0, extra, T ? i => w.map.ter[i] === TER.DIRT || T.has(i) : null), hub = zeigen && !this.sofort && w.t > this._pw ? (w.t - this._pw) * 0.4 : 255; let neu = false; this._pw = w.t; this.sofort = false;
    if (this.erde) for (const [i, v] of this.erde) if (B[i] < v && !w.occ[i]) B[i] = v; // Erde unter Beeten und Haufen, netz: Wege von den Türen (dorfwuchs.js). hub: Kein Weg ist von einem Bild zum nächsten nackt
    for (let i = 0; i < B.length; i++) { const u = B[i]; if (!u && !weg[i % N + M + (((i / N) | 0) + M) * E]) continue; const x = i % N + M, z = ((i / N) | 0) + M, k = z * E + x, alt = weg[k], v = cl(u, alt - hub, alt + hub) | 0; if (alt === v || (u && Math.abs(u - alt) < 4)) continue; weg[k] = v; if (!zeigen) continue; const soll = Math.max(w.trail[i], this.road[k], v), kante = (soll > 12) !== (wQ[k * 4] > 12); wQ[k * 4] = soll; if (kante) this._nah(x, z, x + 1, z + 1); neu = true; }
    return neu;
  }
  _ruts() { // Fahrspuren: je halber Einheit der Abstand zur Wegmitte (r) und die halbe Wegbreite (g), beide / 6. Daraus rechnet der Boden zwei Radspuren und den Grasstreifen dazwischen
    const { E, road, sQ } = this, n = E * 2, d = new Float32Array(n * n), w = new Float32Array(n * n), t = new Float32Array(n * n), at = (x, z) => road[cl(z, 0, E - 1) * E + cl(x, 0, E - 1)], D = 0.5, Q = D * Math.SQRT2;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i * 0.5 - 0.25, v = j * 0.5 - 0.25, x = Math.floor(u), z = Math.floor(v), f = u - x, g = v - z; d[j * n + i] = (at(x, z) * (1 - f) + at(x + 1, z) * f) * (1 - g) + (at(x, z + 1) * (1 - f) + at(x + 1, z + 1) * f) * g > ROAD * 0.62 ? 9 : 0; }
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (d[k]) d[k] = Math.min(d[k], d[k - 1] + D, d[k - n] + D, d[k - n - 1] + Q, d[k - n + 1] + Q); }
    for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; if (d[k]) d[k] = Math.min(d[k], d[k + 1] + D, d[k + n] + D, d[k + n + 1] + Q, d[k + n - 1] + Q); }
    const R = 5; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 0; for (let a = Math.max(0, i - R); a <= Math.min(n - 1, i + R); a++) if (d[j * n + a] > m) m = d[j * n + a]; t[j * n + i] = m; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let m = 0; for (let a = Math.max(0, j - R); a <= Math.min(n - 1, j + R); a++) if (t[a * n + i] > m) m = t[a * n + i]; w[j * n + i] = m; }
    // Mittellinie: Kaemme der Abstandskarte (zwei Schritte weit nach beiden Seiten faellt es ab), davon wieder der Abstand, einmal geglaettet
    t.fill(9); for (let j = 2; j < n - 2; j++) for (let i = 2; i < n - 2; i++) { const k = j * n + i, v = d[k], g = Math.min(1.3, v * 2 - 0.01); if (v && (v * 2 - d[k - 2] - d[k + 2] >= g || v * 2 - d[k - 2 * n] - d[k + 2 * n] >= g)) t[k] = 0; }
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; t[k] = Math.min(t[k], t[k - 1] + D, t[k - n] + D, t[k - n - 1] + Q, t[k - n + 1] + Q); }
    for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; t[k] = Math.min(t[k], t[k + 1] + D, t[k + n] + D, t[k + n + 1] + Q, t[k + n - 1] + Q); }
    d.set(t); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; d[k] = t[k] * 0.25 + (t[k - 1] + t[k + 1] + t[k - n] + t[k + n]) * 0.125 + (t[k - n - 1] + t[k - n + 1] + t[k + n - 1] + t[k + n + 1]) * 0.0625; }
    for (let k = 0; k < n * n; k++) { sQ[k * 2] = cl(d[k] / 6, 0, 1) * 255; sQ[k * 2 + 1] = cl(w[k] / 6, 0, 1) * 255; } this.sTex.needsUpdate = true;
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { let ja = 0; for (const e of [0, 1, n, n + 1]) { const o = ((j * n + i) * 2 + e) * 2, x = sQ[o], y = sQ[o + 1]; if (y > 21 && (x < 58 || (y > 70 && x < 106))) ja = 1; } this.strasse[j * E + i] = ja; } // Weg breit genug und Mitte nah genug (1,35 oder bei breiten Wegen 2,5): Nur dort zeichnet der Boden Radspuren
  }
  _veg() { // Anteile Au / Trockenwiese / Waldboden / Sand, zweimal mit Radius 2 verwischt: keine Kacheltreppen
    const { E, ter, vQ } = this, n = E * E, a = [0, 1, 2, 3].map(() => new Float32Array(n)), b = new Float32Array(n), of = { [TER.MEADOW]: 0, [TER.DRY]: 1, [TER.FOREST]: 2, [TER.SAND]: 3 }, wet = t => t === TER.DEEP || t === TER.SHALLOW;
    for (let i = 0; i < n; i++) { const k = of[ter[i]]; if (k !== undefined) a[k][i] = 1; }
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) if (ter[j * E + i] === TER.SAND) for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const x = i + u, z = j + v; if (x >= 0 && z >= 0 && x < E && z < E && wet(ter[z * E + x])) a[3][z * E + x] = 1; } // Sand reicht unter Wasser weiter
    a.forEach((f, k) => { for (let p = 0; p < 2; p++) { for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { let s = 0; for (let d = -2; d <= 2; d++) s += f[j * E + cl(i + d, 0, E - 1)]; b[j * E + i] = s / 5; } for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { let s = 0; for (let d = -2; d <= 2; d++) s += b[cl(j + d, 0, E - 1) * E + i]; f[j * E + i] = s / 5; } } for (let i = 0; i < n; i++) vQ[i * 4 + k] = f[i] * 255; });
    this.vTex.needsUpdate = true; this._neu = [0, 0, E - 1, E - 1];
  }
  setExtraTrees(list) { this.extraTrees = list; this._trees(); this._tiles(0, 0, this.E, this.E); }
  _tiles(i0, j0, i1, j1) {
    const { E, M, N, kQ, wQ, ter, shade } = this, w = this.world, dep = w.map.dep; if (!this.yard || this._yardDirty) { this._yards(); this._yardDirty = false; } const Y = this.yard;
    for (let j = Math.max(0, j0); j < Math.min(E, j1); j++) for (let i = Math.max(0, i0); i < Math.min(E, i1); i++) {
      const k = (j * E + i) * 4, x = i - M, z = j - M; let lay = TER_GT[ter[j * E + i]] ?? 0, lush = TER_LUSH[ter[j * E + i]] ?? 0.8, trail = 0, wear = 0, hide = 0;
      if (x >= 0 && z >= 0 && x < N && z < N) {
        const q = z * N + x; const t = w.map.ter[q]; if (t !== ter[j * E + i]) ter[j * E + i] = t; lay = TER_GT[t] ?? 0; lush = TER_LUSH[t] ?? 0.8; if (dep && dep[q]) { lay = DEP_GT[dep[q]] ?? lay; lush = dep[q] === 3 ? 0.2 : 0.08; }
        if (Y.lay[q] >= 0) lay = Y.lay[q]; lush = Y.lay[q] >= 0 ? Y.lush[q] : lush * Y.lush[q]; trail = w.trail ? w.trail[q] : 0; hide = w.moat && w.moat[q] === 2 ? uferEcke(w, x, z) || 255 : 0; wear = Y.wear[q]; if (w.pitch && w.pitch[q] && (!this.pechSichtbar || this.pechSichtbar(q))) { lay = GT.PITCH; lush = 0; } // unter einer Pechspur ist der Boden getraenkt; fremde Spuren verraet er nicht
        if (wear < 0.6) for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = x + a, Z = z + b; if ((a || b) && X >= 0 && Z >= 0 && X < N && Z < N) { const e = Y.wear[Z * N + X]; if (e > 0) wear = Math.max(wear, e * (1.02 - 0.30 * Math.hypot(a, b))); } }
      }
      if (lay === GT.DIRT) lay = GT.GRASS; trail = Math.max(trail, this.road[j * E + i], this.weg[j * E + i]); // Strassen laufen ueber den weichen Pfadkanal statt als harte Kacheln
      if (kQ[k] !== lay) { const r = this._neu ||= [i, j, i, j]; r[0] = Math.min(r[0], i); r[1] = Math.min(r[1], j); r[2] = Math.max(r[2], i); r[3] = Math.max(r[3], j); } if (kQ[k + 1] !== hide) this.blockV[(j >> 5) * (E / CHUNK) + (i >> 5)]++;
      kQ[k] = lay; kQ[k + 1] = hide; wQ[k] = trail; wQ[k + 1] = cl(wear * 255, 0, 255); wQ[k + 2] = cl(lush * 255, 0, 255); wQ[k + 3] = cl(shade[j * E + i] * 255, 0, 255);
    }
    this._nah(i0, j0, i1, j1); this._klar(); this.kTex.needsUpdate = this.wTex.needsUpdate = true; this.version++;
  }
  // ----- Was muss der Boden auf welcher Kachel koennen? -----
  // Laub, Tritt, Radspur und Steilhang: im Bereich (Kacheln, Ende ausschliesslich) und einer Kachel ringsum, so weit reicht das Rauschen im Shader
  _nah(i0, j0, i1, j1) {
    const { E, C, wQ, kann, strasse, hang, h } = this, von = v => Math.max(0, v), bis = v => Math.min(E, v);
    for (let z = von(j0 - 1); z < bis(j1 + 1); z++) for (let x = von(i0 - 1); x < bis(i1 + 1); x++) {
      const o = z * E + x, e = z * C + x; let b = 0; for (let q = von(z - 1); q < bis(z + 2); q++) for (let p = von(x - 1); p < bis(x + 2); p++) { const n = q * E + p, k = n * 4; if (wQ[k + 3] > 5) b |= LAUB; if (wQ[k] > 12 || wQ[k + 1] > 12) b |= TRITT; if (strasse[n]) b |= SPUR; }
      if (!(b & TRITT)) b &= ~SPUR; if (Math.max(hang[e], hang[e + 1], hang[e + C], hang[e + C + 1]) > 0.45 && Math.max(h[e], h[e + 1], h[e + C], h[e + C + 1]) > WATER_Y + 0.35) b |= STEIL; // unter Wasser gibt es keinen Fels
      if (x > 6 && z > 6 && x < E - 7 && z < E - 7 && h[e] < WATER_Y - TRUEB) { let tief = true; for (let q = z - 3; tief && q < z + 5; q++) for (let p = x - 3; p < x + 5; p++) if (h[q * C + p] > WATER_Y - TRUEB - 0.02) { tief = false; break; } if (tief) b |= TIEF; } // drei Kacheln ringsum: schraeg durch flaches Wasser sieht man unter die Nachbarn
      const was = kann[o] & (MISCH | FAMILIE) | b; if (was !== kann[o]) { kann[o] = was; this.blockV[(z >> 5) * (E / CHUNK) + (x >> 5)]++; }
    }
  }
  // Bodenarten und Wiesenschichten rings um geaenderte Kacheln (_neu), grob und sofort: Was liegt so nah, dass das Rauschen einen Bildpunkt dorthin schieben kann? 2 Kacheln fuer die Bodenart, 3 fuer die Wiesenfamilie. Lieber zu viel als zu wenig, fein() streicht spaeter.
  // Dazu in kTex.b die Schicht, wenn es nur eine gibt. Wer das Rauschen im Shader staerker biegt, muss hier mitgehen
  _klar() {
    if (!this._neu) return; const { E, kQ, vQ, kann } = this, [V, Z] = this._kl ||= [new Uint8Array(E * E), new Uint8Array(E * E)], von = v => Math.max(0, v), bis = v => Math.min(E, v), r = this._neu, i0 = von(r[0] - 3), j0 = von(r[1] - 3), i1 = bis(r[2] + 4), j1 = bis(r[3] + 4), z0 = von(j0 - 3), z1 = bis(j1 + 3); this._neu = null;
    for (let z = z0; z < z1; z++) for (let x = von(i0 - 3); x < bis(i1 + 3); x++) { const o = z * E + x, k = o * 4, a = vQ[k], b = vQ[k + 1], c = vQ[k + 2], d = vQ[k + 3]; V[o] = d > 251 ? 4 : d > 2 ? 9 : c > 251 ? 3 : c > 2 || b > 2 ? 9 : a > 251 ? 1 : a > 2 ? 9 : 0; } // oberste Schicht der Familie, 9 = gemischt. Trockenwiese gilt immer als gemischt, im Fruehling ist sie es
    for (let z = z0; z < z1; z++) for (let x = i0; x < i1; x++) { // erst je Zeile, dann je Spalte: 1 = andere Bodenart, 2 = andere Wiesenschicht, 4 = irgendeine Wiesenschicht
      const o = z * E + x, art = kQ[o * 4], v = V[o]; let b = 0; for (let q = von(x - 3); q < bis(x + 4); q++) { const p = z * E + q, y = V[p]; if (Math.abs(q - x) < 3 && kQ[p * 4] !== art) b |= 1; if (y !== v) b |= 2; if (y) b |= 4; } Z[o] = b;
    }
    for (let z = j0; z < j1; z++) for (let x = i0; x < i1; x++) {
      const o = z * E + x, art = kQ[o * 4], v = V[o]; let b = 0; for (let q = von(z - 3); q < bis(z + 4); q++) { const p = q * E + x; if (Math.abs(q - z) < 3) b |= Z[p] & 1 | (kQ[p * 4] !== art ? 1 : 0); b |= Z[p] & 6 | (V[p] !== v ? 2 : 0); }
      let was = kann[o] & ~(MISCH | FAMILIE), rein = 255; if (b & 1) was |= MISCH | (b & 4 ? FAMILIE : 0); else if (art !== GT.GRASS) rein = art; else if (b & 2 || v === 9) was |= FAMILIE; else rein = SCHICHT[v]; kQ[o * 4 + 2] = rein; kann[o] = was;
    }
    for (let z = j0 >> 5; z <= (j1 - 1) >> 5; z++) for (let x = i0 >> 5; x <= (i1 - 1) >> 5; x++) { const b = z * (E / CHUNK) + x; this.grob[b] = 1; this.blockV[b]++; if (this._arb?.b === b) this._arb = null; } this.kTex.needsUpdate = true;
  }
  // Genau und nebenbei: dasselbe Rauschen an 5 x 5 Stellen je Kachel wirklich ausrechnen. Danach bleiben nur die Mischungen, die man auch sieht. Hoechstens ms Millisekunden, der Block am Blickpunkt (x, z) zuerst. true = es ist noch etwas zu tun
  fein(ms, x = this.N / 2, z = this.N / 2) {
    const B = this.E / CHUNK, t0 = performance.now(); for (;;) {
      if (!this._arb) { let best = 1e9, wer = -1; for (let b = 0; b < B * B; b++) if (this.grob[b]) { const d = Math.hypot((b % B + 0.5) * CHUNK - this.M - x, (((b / B) | 0) + 0.5) * CHUNK - this.M - z); if (d < best) { best = d; wer = b; } } if (wer < 0) return false; this._arb = { b: wer, j: 0, neu: false }; }
      const a = this._arb, i0 = a.b % B * CHUNK, j0 = ((a.b / B) | 0) * CHUNK; for (; a.j < CHUNK; a.j++) { if (performance.now() - t0 > ms) return true; for (let i = i0; i < i0 + CHUNK; i++) if (this.kann[(j0 + a.j) * this.E + i] & (MISCH | FAMILIE) && this._fein(i, j0 + a.j)) a.neu = true; }
      this.grob[a.b] = 0; this._arb = null; if (a.neu) { this.blockV[a.b]++; this.kTex.needsUpdate = true; }
    }
  }
  _fein(i, j) { // true = es faellt etwas weg
    const { E, M, kQ, vQ, kann } = this, o = j * E + i, D = noiseTex.image.data, S = 256, vmax = _vmax.fill(0), vmin = _vmin.fill(1), misch = kann[o] & MISCH, familie = kann[o] & FAMILIE; let erste = -1, eine = true, wiese = !misch;
    for (let q = 0; q < 5; q++) for (let p = 0; p < 5; p++) {
      const x = i - M + (p + 0.5) / 5, z = j - M + (q + 0.5) / 5, u = x * 0.066 * S - 0.5, v = z * 0.066 * S - 0.5, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b, w00 = (1 - fu) * (1 - fv), w10 = fu * (1 - fv), w01 = (1 - fu) * fv, w11 = fu * fv, a0 = a & 255, a1 = a + 1 & 255, b0 = (b & 255) << 8, b1 = (b + 1 & 255) << 8, c0 = a + RX & 255, c1 = a + RX + 1 & 255, d0 = (b + RZ & 255) << 8, d1 = (b + RZ + 1 & 255) << 8;
      const hol = (p, q, r, s, k) => (D[p + k] * w00 + D[q + k] * w10 + D[r + k] * w01 + D[s + k] * w11) / 255 - 0.5, P0 = (b0 | a0) << 2, P1 = (b0 | a1) << 2, P2 = (b1 | a0) << 2, P3 = (b1 | a1) << 2, Q0 = (d0 | c0) << 2, Q1 = (d0 | c1) << 2, Q2 = (d1 | c0) << 2, Q3 = (d1 | c1) << 2, nx = hol(P0, P1, P2, P3, 0), ny = hol(P0, P1, P2, P3, 1), nz = hol(Q0, Q1, Q2, Q3, 0), nw = hol(Q0, Q1, Q2, Q3, 1);
      if (misch && (eine || !wiese)) { const X = x + M - 0.5 + nx * 2.3 + ny * 0.45, Y = z + M - 0.5 + nz * 2.3 + nw * 0.45; for (let t = Math.ceil(Y - 0.95); t <= Y + 0.95; t++) for (let s = Math.ceil(X - 0.95); s <= X + 0.95; s++) { const k = kQ[(cl(t, 0, E - 1) * E + cl(s, 0, E - 1)) * 4]; if (k === GT.GRASS) wiese = true; if (erste < 0) erste = k; else if (k !== erste) eine = false; } } // so weit reicht eine Kachel in ihre Nachbarn, bis ihr Gewicht unter 3 % faellt
      if (familie) { const X = x + nx * 5 + M - 0.5, Y = z + nz * 5 + M - 0.5, s = Math.floor(X), t = Math.floor(Y), f = X - s, g = Y - t, s0 = cl(s, 0, E - 1), s1 = cl(s + 1, 0, E - 1), t0 = cl(t, 0, E - 1) * E, t1 = cl(t + 1, 0, E - 1) * E, e1 = ny * 0.55 + nz * 0.5, e2 = nw * 0.55 + nx * 0.5; for (let c = 0; c < 4; c++) { const y = ((vQ[(t0 + s0) * 4 + c] * (1 - f) + vQ[(t0 + s1) * 4 + c] * f) * (1 - g) + (vQ[(t1 + s0) * 4 + c] * (1 - f) + vQ[(t1 + s1) * 4 + c] * f) * g) / 255; if (y < 0.01) { vmin[c] = 0; continue; } const e = c & 1 ? e2 : e1, lo = c === 3 ? 0.36 : 0.22, hi = c === 3 ? 0.60 : 0.78, h = smooth(0.01, 0.12, y); vmax[c] = Math.max(vmax[c], smooth(lo, hi, y + e + 0.05) * h); vmin[c] = Math.min(vmin[c], smooth(lo, hi, y + e - 0.05) * h); } }
    }
    let was = kann[o] & ~(MISCH | FAMILIE), rein = 255; if (misch && !eine) was |= MISCH; const da = familie && wiese && (vmax[0] > 0.03 || vmax[1] > 0.03 || vmax[2] > 0.03 || vmax[3] > 0.03);
    if (was & MISCH) was |= da ? FAMILIE : 0; else if ((misch ? erste : kQ[o * 4]) !== GT.GRASS) rein = misch ? erste : kQ[o * 4]; else if (!da) rein = GT.GRASS; else { let c = 3; while (vmax[c] <= 0.03) c--; if (c !== 1 && vmin[c] > 0.97) rein = SCHICHT[c + 1]; else was |= FAMILIE; }
    if (was === kann[o]) return false; kann[o] = was; kQ[o * 4 + 2] = rein; return true;
  }

  // ----- Aenderungen verfolgen (auch ohne markDirty) -----
  _snap() { const w = this.world, c = (k, a) => { if (a) { const s = this._watch[k]; if (s && s.length === a.length) s.set(a); else this._watch[k] = a.slice(); } }; c('h', w.h); c('occ', w.occ); c('wk', w.wk); c('moat', w.moat); c('pitch', w.pitch); c('trail', w.trail); c('ter', w.map.ter); c('dep', w.map.dep); const T = w.trees || [], S = this._ts; if (!S || S.length !== T.length) this._ts = T.map(this._code); }
  _code(t) { return t.st === 2 ? 1 : 2 + ((t.g ?? 1) * 6 | 0); }
  dirty(x0, z0, x1, z1) {
    const M = this.M, w = this.world, N = this.N, S = this._watch; this._yardDirty = true; this._heights(x0 + M, z0 + M, x1 + M + 1, z1 + M + 1); this._tiles(x0 + M - 3, z0 + M - 3, x1 + M + 4, z1 + M + 4);
    // nur diesen Bereich als gelesen merken: Aenderungen an anderer Stelle findet poll() weiterhin
    const c = (k, a, n, p) => { const s = S[k]; if (a && s) for (let z = Math.max(0, z0 - p); z <= Math.min(n - 1, z1 + p); z++) for (let x = Math.max(0, x0 - p); x <= Math.min(n - 1, x1 + p); x++) s[z * n + x] = a[z * n + x]; }; c('h', w.h, N + 1, 0); for (const k of ['occ', 'wk', 'moat', 'pitch']) c(k, w[k], N, 0); c('ter', w.map.ter, N, 0); c('dep', w.map.dep, N, 0); c('trail', w.trail, N, 3);
  }
  // Vergleicht Weltfelder mit der letzten Aufnahme; billig genug fuer zweimal je Sekunde
  poll(dt) {
    this._t += dt; if (this._t < 0.5) return false; this._t = 0; const w = this.world, S = this._watch, N = this.N, M = this.M; let ch = false; if (this.nach?.size) for (const [id, b] of this.nach) if (!this.steht?.(b)) { this.nach.delete(id); this.dirty(b.x, b.z, b.x + b.w - 1, b.z + b.d - 1); ch = true; }
    const box = (a, s, n) => { if (!a || !s) return null; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; for (let i = 0; i < a.length; i++) if (a[i] !== s[i]) { const x = i % n, z = (i / n) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; s[i] = a[i]; } return x1 < 0 ? null : [x0, z0, x1, z1]; };
    const bh = box(w.h, S.h, N + 1); if (bh) { this._heights(bh[0] + M, bh[1] + M, bh[2] + M + 1, bh[3] + M + 1); this._nah(bh[0] + M - 4, bh[1] + M - 4, bh[2] + M + 4, bh[3] + M + 4); ch = true; }
    let r = null; const join = b => { if (b) r = r ? [Math.min(r[0], b[0]), Math.min(r[1], b[1]), Math.max(r[2], b[2]), Math.max(r[3], b[3])] : b; };
    for (const k of ['occ', 'wk', 'moat', 'pitch']) {
      const area = box(w[k], S[k], N);
      if (area && k !== 'pitch') this._yardDirty = true;
      join(area);
    }
    // A square keep can turn in place without changing a single occupied tile.
    for (const [keep, rotation] of this.keepRotations) {
      if (keep.rot === rotation) continue;
      this._yardDirty = true;
      join([keep.x, keep.z, keep.x + keep.w - 1, keep.z + keep.d - 1]);
    }
    const bt = box(w.map.ter, S.ter, N); join(bt); if (bt) { for (let z = bt[1]; z <= bt[3]; z++) for (let x = bt[0]; x <= bt[2]; x++) this.ter[(z + M) * this.E + x + M] = w.map.ter[z * N + x]; this._roads(); } join(box(w.map.dep, S.dep, N));
    // Pfade aendern sich staendig und ueberall: nur den Farbkanal der betroffenen Kacheln nachziehen, sobald man es saehe
    if (w.trail && S.trail) {
      const a = w.trail, b = S.trail, E = this.E, wQ = this.wQ;
      let up = false, props = false;
      for (let i = 0; i < a.length; i++) {
        const d = a[i] - b[i];
        if (!d) continue;
        // Only a threshold crossing changes which props can be seen.
        const crossed = (a[i] > TRAIL_LOW) !== (b[i] > TRAIL_LOW) || (a[i] > TRAIL_HIGH) !== (b[i] > TRAIL_HIGH);
        if (!crossed && a[i] && Math.abs(d) <= 3) continue;
        props ||= crossed;
        b[i] = a[i];
        const x = i % N + M, z = ((i / N) | 0) + M, k = z * E + x, v = Math.max(a[i], this.road[k], this.weg[k]);
        const redraw = (v > 12) !== (wQ[k * 4] > 12);
        wQ[k * 4] = v;
        if (redraw) this._nah(x, z, x + 1, z + 1);
        up = true;
      }
      if ((this._pt = (this._pt || 0) + 1) % 6 === 0 && this._pfade()) up = true;
      if (props) this.propVersion++;
      if (up) { this.wTex.needsUpdate = true; this.version++; ch = true; }
    }
    // Baeume: neue, gewachsene und gefaellte einzeln, nur bei grossen Umbruechen alles
    const T = w.trees || [], Z = this._ts ||= []; if (T.length < Z.length) { Z.length = 0; } const neu = []; for (let i = 0; i < T.length; i++) { const c = this._code(T[i]); if (Z[i] !== c) { Z[i] = c; neu.push(T[i]); } }
    if (neu.length > 60) { this._trees(); r = [-M, -M, N + M, N + M]; } else for (const t of neu) { const x = Math.floor(t.x), z = Math.floor(t.z); this._trees(x + M - 3, z + M - 3, x + M + 3, z + M + 3); if (r) join([x - 3, z - 3, x + 3, z + 3]); else { this._tiles(x + M - 3, z + M - 3, x + M + 4, z + M + 4); ch = true; } }
    if (r) { this._tiles(r[0] + M - 3, r[1] + M - 3, r[2] + M + 4, r[3] + M + 4); ch = true; } if (bt) { this._veg(); this._nah(0, 0, this.E, this.E); this._klar(); } return ch;
  }

  // ----- Strahl gegen Gelaende (Kachel fuer Kachel, vier Dreiecke je Kachel) -----
  raycast(ray) {
    const R = ray.ray || ray, o = R.origin, d = R.direction, { E, C, M, h } = this, ox = o.x + M, oz = o.z + M; let hi = this.hMax ?? (this.hMax = 1e9); if (hi > 1e8) hi = this._maxH();
    let t0 = 0, t1 = 4000; const slab = (p, v, a, b) => { if (Math.abs(v) < 1e-9) return p >= a && p <= b; let q = (a - p) / v, s = (b - p) / v; if (q > s) [q, s] = [s, q]; t0 = Math.max(t0, q); t1 = Math.min(t1, s); return t0 <= t1; };
    const inside = slab(ox, d.x, 0, E) && slab(oz, d.z, 0, E) && slab(o.y, d.y, -30, hi + 0.01);
    if (inside) {
      const e = 1e-6; let i = cl(Math.floor(ox + d.x * (t0 + e)), 0, E - 1), j = cl(Math.floor(oz + d.z * (t0 + e)), 0, E - 1), t = t0;
      const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, dtx = Math.abs(d.x) < 1e-9 ? 1e9 : Math.abs(1 / d.x), dtz = Math.abs(d.z) < 1e-9 ? 1e9 : Math.abs(1 / d.z); let tx = dtx > 1e8 ? 1e9 : ((d.x > 0 ? i + 1 : i) - ox) / d.x, tz = dtz > 1e8 ? 1e9 : ((d.z > 0 ? j + 1 : j) - oz) / d.z;
      for (let n = 0; n < 4 * E && i >= 0 && j >= 0 && i < E && j < E && t <= t1; n++) {
        const te = Math.min(tx, tz, t1), q = j * C + i, a = h[q], b = h[q + 1], c = h[q + C], g = h[q + C + 1], top = Math.max(a, b, c, g, WATER_Y), yl = Math.min(o.y + d.y * t, o.y + d.y * te);
        if (yl <= top + 1e-4) { const s = this._tileHit(o, d, ox - i - 0.5, oz - j - 0.5, a, b, c, g, t - 1e-5, te + 1e-5); if (s >= 0) return { x: o.x + d.x * s, y: o.y + d.y * s, z: o.z + d.z * s, t: s }; }
        t = te; if (tx < tz) { i += si; tx += dtx; } else { j += sj; tz += dtz; }
      }
    }
    if (d.y < -1e-4) { const s = -o.y / d.y; if (s > 0 && s < 1500) return { x: o.x + d.x * s, y: 0, z: o.z + d.z * s, t: s, out: true }; } // jenseits des Randes: Ebene y = 0
    return null;
  }
  _tileHit(o, d, px, pz, a, b, c, g, ta, tb) {
    const m = (a + b + c + g) * 0.25; let best = -1;
    const tri = (gx, gz, k) => { const den = d.y - gx * d.x - gz * d.z; if (Math.abs(den) < 1e-9) return; const s = -(o.y - m - gx * px - gz * pz) / den; if (s < ta || s > tb || (best >= 0 && s >= best)) return; const X = px + d.x * s, Z = pz + d.z * s, e = 1e-5; if (k === 0 ? X + e >= Math.abs(Z) : k === 1 ? -X + e >= Math.abs(Z) : k === 2 ? Z + e >= Math.abs(X) : -Z + e >= Math.abs(X)) best = s; };
    tri(b + g - 2 * m, g - b, 0); tri(2 * m - a - c, c - a, 1); tri(g - c, c + g - 2 * m, 2); tri(b - a, 2 * m - a - b, 3);
    if (Math.min(a, b, c, g) < WATER_Y && Math.abs(d.y) > 1e-9) { const s = (WATER_Y - o.y) / d.y; if (s >= ta && s <= tb && (best < 0 || s < best)) { const x = o.x + d.x * s, z = o.z + d.z * s; if (this.heightAt(x, z) < WATER_Y) best = s; } } // Wasserspiegel zaehlt als Boden
    return best;
  }
  dispose() { for (const t of [this.hTex, this.kTex, this.wTex, this.gTex, this.vTex, this.sTex, this.decke, this.spur]) t.dispose(); } // gibt nur die Kopien auf der Grafikkarte frei
  _maxH() { let m = -1e9; for (const v of this.h) if (v > m) m = v; return (this.hMax = m); }
}

// ---------- TSL-Bausteine zum Lesen der Datenschicht (auch fuer Gras und Wasser) ----------
// Grabenkachel (g = zweiter Kanal der Bodenart): 255 ganz ausgehoben, 1 bis 4 nur eine Haelfte, siehe uferEcke(). Abstand zur Uferlinie, f = Lage zur Kachelmitte, Wasserseite positiv
const uferlinie = (g, f) => { const c = g.mul(255).add(0.5).floor(); return select(c.lessThan(1.5).or(c.greaterThan(3.5)), f.x, f.x.negate()).add(select(c.lessThan(2.5), f.y, f.y.negate())); };
function landNodes(L) {
  const E = L.E, M = L.M, C = L.C;
  const tile = xz => ivec2(clamp(floor(xz.add(M)), 0, E - 1)), hT = texture(L.hTex), kT = texture(L.kTex), wT = texture(L.wTex), gT = texture(L.gTex), vT = texture(L.vTex), sT = texture(L.sTex);
  return {
    veg: xz => texture(vT, xz.add(M).div(E)), spur: xz => texture(sT, xz.add(M).div(E)).rg.mul(6),
    quad: xz => textureLoad(hT, tile(xz)), kind: xz => textureLoad(kT, tile(xz)), kindAt: ij => textureLoad(kT, ivec2(clamp(ij, 0, E - 1))),
    wear: xz => texture(wT, xz.add(M).div(E)), geo: xz => texture(gT, xz.add(M).add(0.5).div(C)),
    fest: (xz, g) => select(g.greaterThan(0.5).or(g.greaterThan(0.002).and(uferlinie(g, fract(xz).sub(0.5)).greaterThan(0))), 0, 1), // 0 im Graben, sonst 1
    // Gelaendehoehe, genau wie die gezeichneten Dreiecke
    height: Fn(([xz]) => {
      const p = xz.add(M).toVar(), t = clamp(floor(p), 0, E - 1), q = textureLoad(hT, ivec2(t)).toVar(), m = q.x.add(q.y).add(q.z).add(q.w).mul(0.25), X = p.x.sub(t.x).sub(0.5), Z = p.y.sub(t.y).sub(0.5);
      const ew = select(X.greaterThan(0), m.add(X.mul(q.y.add(q.w).sub(m.mul(2)))).add(Z.mul(q.w.sub(q.y))), m.sub(X.mul(q.x.add(q.z).sub(m.mul(2)))).add(Z.mul(q.z.sub(q.x))));
      const ns = select(Z.greaterThan(0), m.add(Z.mul(q.z.add(q.w).sub(m.mul(2)))).add(X.mul(q.w.sub(q.z))), m.sub(Z.mul(q.x.add(q.y).sub(m.mul(2)))).add(X.mul(q.y.sub(q.x))));
      return select(abs(X).greaterThan(abs(Z)), ew, ns);
    }),
  };
}

// ---------- Jahreszeit ----------
// autumn = Laub gefaerbt, bare = Laub gefallen, spring = frisches Gruen, knospe = noch nicht ausgetrieben (spaete Arten stehen dann fast kahl), bluete = Baeume und Waldboden bluehen, streu = gefallenes Laub am Boden (je 0..1). Quelle in dieser Reihenfolge: setSeason(), world.time(), sonst U.season (rotstichig = Herbst) und U.snow
export const SEASON = { autumn: uniform(0), bare: uniform(0), spring: uniform(0), knospe: uniform(0), bluete: uniform(0), streu: uniform(0), tint: uniform(new THREE.Color(1, 1, 1)) };
const NAMES = { spring: 0.12, summer: 0.375, autumn: 0.63, winter: 0.88 }; let forced = null, seasonAt = -1, seasonOf = null;
// name = spring|summer|autumn|winter, 0..3, Jahresanteil als { f: 0..1 } oder null (wieder selbsttaetig). now = ohne Uebergang
export function setSeason(name, now = true) { forced = name == null ? null : typeof name === 'object' ? name.f : typeof name === 'number' ? [0.12, 0.375, 0.63, 0.88][cl(Math.round(name), 0, 3)] : NAMES[name] ?? null; if (now) seasonAt = -1; }
export function seasonTick(world, dt) { // neue Partie: ohne Uebergang
  const S = SEASON, T = U.time.value; if (seasonAt === T && seasonOf === world) return; const first = seasonAt < 0 || seasonOf !== world; seasonAt = T; seasonOf = world; const c = U.season.value; let f = forced; if (f == null && world && world.time) f = world.time().f;
  let a, b, g, kn = 0, bl, st; if (f != null) ({ autumn: a, bare: b, spring: g, knospe: kn, bluete: bl, streu: st } = seasonLook(f)); else { a = cl((c.r / Math.max(c.g, 0.01) - 1.02) / 0.5, 0, 1); b = smooth(0.2, 0.6, U.snow.value); g = cl((c.g / Math.max(c.r, 0.01) - 1.005) / 0.05, 0, 1); bl = g * 0.8; st = Math.max(a * 0.6, b); }
  const k = first ? 1 : 1 - Math.exp(-dt * 0.5), to = (u, v) => { u.value += (v - u.value) * k; }; to(S.autumn, a); to(S.bare, b); to(S.spring, g); to(S.knospe, kn); to(S.bluete, bl); to(S.streu, st); const m = 0.4 * (1 - S.autumn.value); S.tint.value.setRGB(lerp(1, c.r, m), lerp(1, c.g, m), lerp(1, c.b, m));
}
// Aussehen zum Jahresanteil f (0 = Fruehlingsbeginn, dann ist schon alles gruen; Tauwetter und Austrieb liegen am Ende des Winters).
// Laub sowie empfohlene Werte fuer U.snow und U.season, die setzt die Buehne
export function seasonLook(f) {
  f = ((f % 1) + 1) % 1; const neu = smooth(0.955, 0.998, f), autumn = smooth(0.48, 0.58, f) * (1 - smooth(0.86, 0.95, f)), bare = smooth(0.66, 0.79, f) * (1 - neu), spring = Math.max(neu, 1 - smooth(0.17, 0.28, f)), snow = 0.9 * smooth(0.755, 0.80, f) * (1 - smooth(0.935, 0.975, f)), h = autumn * (1 - bare * 0.7);
  const knospe = Math.max(neu, 1 - smooth(0.02, 0.20, f)), bluete = smooth(0, 0.05, f) * (1 - smooth(0.15, 0.25, f)), streu = smooth(0.52, 0.68, f) * (1 - smooth(0.965, 0.998, f));
  return { autumn, bare, spring, snow, knospe, bluete, streu, tint: [1 + 0.03 * spring + 0.75 * h, 1 + 0.06 * spring - 0.02 * h, 1 - 0.08 * spring - 0.58 * h] };
}
export const autumnAmt = SEASON.autumn;
// Grossflaechige Wiesenfaerbung: warme Kuppen, kuehle Senken, Jahreszeit. Auch das Gras nutzt sie, damit Halme und Boden verschmelzen
const tintNoise = (xz, T) => vec3(T(xz.mul(0.0105).add(0.13)).r, T(xz.mul(0.031).add(0.57)).r, T(xz.mul(0.0067).add(0.31)).r); // drei grosse Flecken; der Boden rechnet sie je Eckpunkt
const tintOf = Fn(([n, y]) => {
  const a = n.x.sub(0.5), b = n.y.sub(0.5), c = n.z.sub(0.5), fr = SEASON.spring.mul(-0.85).add(1);
  // Drei Zustaende mit deutlichen, aber weichen Grenzen: duerre Kuppen und Flecken, dazwischen die gewoehnliche Wiese, in Senken und im Windschatten satter, dunkler Wuchs
  const duerr = smoothstep(0.03, 0.16, a.add(b.mul(0.75)).add(clamp(y.mul(0.012), 0, 0.10))).mul(fr).toVar(), satt = smoothstep(0.02, 0.15, a.mul(-0.8).sub(b.mul(0.62)).add(c.mul(0.45)).sub(clamp(y.mul(0.012), 0, 0.10))).mul(duerr.oneMinus()).toVar();
  const t = vec3(1).add(vec3(0.46, 0.25, 0.04).mul(duerr)).sub(vec3(0.26, 0.17, 0.30).mul(satt)).mul(b.mul(0.42).add(c.mul(0.40)).add(1.0));
  const au = SEASON.autumn.mul(clamp(b.mul(1.6).add(0.8), 0.3, 1)), s = SEASON.tint.mul(mix(vec3(1), vec3(1.70, 1.20, 1.55), au)).mul(mix(vec3(1), vec3(1.10, 1.29, 1.04), SEASON.spring)); // Herbst: fahles Stroh statt Orange. Fruehling: hell und frisch
  return t.mul(s);
});
export const meadowTint = (xz, y) => tintOf(tintNoise(xz, p => texture(noiseTex, p)), y);
// Wo das Gras ungemaeht hochsteht: grosse Flaechen, deren Rand kleineres Rauschen zerfranst. 0..1. Gerechnet aus denselben Flecken wie der Ton (tintNoise), das kostet keinen Zugriff mehr. wuchsAn() ist dasselbe fuer die CPU, danach pflanzt wiesenwuchs.js
const wuchsOf = n => smoothstep(0.535, 0.60, n.z.mul(0.42).add(n.y.mul(0.58)));
const _R = noiseTex.image.data; export function rauschAn(u, v) { const x = u * 256 - 0.5, y = v * 256 - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, p = (i & 255) << 2, q = (i + 1 & 255) << 2, r = (j & 255) << 10, s = (j + 1 & 255) << 10; return ((_R[r | p] * (1 - a) + _R[r | q] * a) * (1 - b) + (_R[s | p] * (1 - a) + _R[s | q] * a) * b) / 255; }
export const wuchsAn = (x, z) => smooth(0.535, 0.60, rauschAn(x * 0.0067 + 0.31, z * 0.0067 + 0.31) * 0.42 + rauschAn(x * 0.031 + 0.57, z * 0.031 + 0.57) * 0.58);
// Winterruhe 0..1; die Wiese verdorrt dann zu Stroh und Erdbraun (ein Faktor allein bekaeme das Gruen nicht heraus). Gilt fuer Boden, Halme und Huegel
export const dormant = max(SEASON.bare, smoothstep(0.02, 0.3, U.snow));
const witherOf = (c, n) => mix(c, vec3(1.20, 1.06, 0.72).mul(dot(c, vec3(0.32, 0.58, 0.10))), clamp(dormant.mul(n.mul(0.6).add(0.46)), 0, 0.84));
export const wither = Fn(([c, xz]) => witherOf(c, texture(noiseTex, xz.mul(0.031).add(0.57)).r));
const meadowInfo = (xz, y) => { const nn = tintNoise(xz, p => texture(noiseTex, p)).toVar(); return vec4(tintOf(nn, y), clamp(dormant.mul(nn.y.mul(0.6).add(0.46)), 0, 0.84)); };
export const meadowTintWither = (c, xz, y) => { const info = meadowInfo(xz, y); const col = c.mul(info.rgb); return mix(col, vec3(1.20, 1.06, 0.72).mul(dot(col, vec3(0.32, 0.58, 0.10))), info.w); };
// Windboeen laufen als heller Schimmer ueber die Wiesen
export { gust } from './boe.js';

// ---------- Material ----------
// Der Boden hat nicht ein Programm, sondern sechs, und jede Kachel nimmt das kleinste, das alles kann, was auf ihr vorkommt (_klar, _fein): drei bei trockenem Wetter, zwei bei Regen und Schnee, eins fuer alles. Verzweigen im Programm bringt dasselbe nicht: Zweige, die nie genommen werden, belegen auf Apple-Chips trotzdem
// Register, das Programm fuer alles braucht auf einer schlichten Wiese fast doppelt so lange wie das schlichte. Alle rechnen gleich, an den Grenzen sieht man nichts. Mehr lohnen nicht, die uebrigen Kacheln sind zu wenige.
// MISCH = verschiedene Bodenarten in Reichweite, FAMILIE = Uebergaenge zwischen Wiese, Au, Trockenwiese, Waldboden und Sand, LAUB = Streu und Schatten unter Baeumen, TRITT = Trampelpfade und Hofraender, SPUR = Strasse mit Radspuren, STEIL = Fels am Hang, WETTER = Naesse, Schnee, Kachelgitter
export const MISCH = 1, FAMILIE = 2, LAUB = 4, TRITT = 8, SPUR = 16, STEIL = 32, WETTER = 64;
const TIEF = 128; // so tief unter Wasser, dass der Spiegel darueber alles deckt (TRUEB in water.js): Diese Kacheln zeichnet niemand
export const TRUEB = 0.92;
const PROGRAMME = [0, FAMILIE | LAUB, MISCH | LAUB | TRITT, FAMILIE | LAUB | WETTER, MISCH | LAUB | TRITT | WETTER, 127], VOLL = PROGRAMME.length - 1; // vom billigsten zum teuersten. Ufer koennen alle
// Welches Programm fuer welche Aufgaben? Kommt nur eine Schicht vor, muss das Programm sie auch finden: MISCH sucht ringsum nach Bodenarten, FAMILIE nimmt ueberall Wiese an und sucht deren Uebergaenge.
// Erst 128 Eintraege fuer reine Wiese (die findet jedes) und fuer Kacheln mit Mischung, dann 128 fuer andere Bodenarten, dann 128 fuer Au, Trockenwiese, Sand und Waldboden
const WAHL = [0, FAMILIE, MISCH].flatMap(nie => Array.from({ length: 128 }, (_, b) => PROGRAMME.findIndex(p => !(b & ~p) && (b & (MISCH | FAMILIE) || !nie || (p & (MISCH | FAMILIE)) !== nie))));
const reihe = rein => rein === GT.GRASS || rein === 255 ? 0 : SCHICHT.includes(rein) ? 256 : 128;
// Dasselbe Rauschen an zwei Stellen in einer Textur: r, g hier, b, a 95 und 182 Punkte weiter. Ein Zugriff statt zwei
const RX = 95, RZ = 182, RAUSCH = (() => { const S = noiseTex.image.width, q = noiseTex.image.data, d = new Uint8Array(S * S * 4); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4, p = (((y + RZ) % S) * S + (x + RX) % S) * 4; d[o] = q[o]; d[o + 1] = q[o + 1]; d[o + 2] = q[p]; d[o + 3] = q[p + 1]; } const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const ARTEN = (() => { const t = new THREE.DataTexture(new Uint16Array(GT_PROPS.flat().map(v => half(v))), GT_PROPS.length, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.needsUpdate = true; return t; })();
// Laubteppich im Herbst, Buschwindroeschen im Fruehling (jahrdecke.js). Auf dem Weg wird das Laub zertreten, an seinen Raendern sammelt es sich
const jahrdecke = (L, { c, n, wear, xz, dep, dPx, dPy }) => If(max(SEASON.streu, SEASON.bluete).greaterThan(0.004).and(dep.lessThan(0.04)), () => {
  const k = L.decke.karte(xz.add(n.yw.mul(1.8))).toVar(); If(k.a.greaterThan(0.012), () => {
    const bl = step(SEASON.streu, SEASON.bluete).toVar(), e = L.decke.blaetter(xz, dPx.xz, dPy.xz, bl.toInt()).toVar(), tritt = max(wear.r, wear.g.mul(0.8)).toVar(), fleck = n.x.add(n.w.mul(0.6)).toVar();
    const herbst = clamp(k.a.mul(1.25).add(fleck.mul(0.75)), 0, 1).mul(smoothstep(0, 0.22, k.a)).mul(smoothstep(0.55, 0.95, tritt).mul(-0.80).add(1)).mul(SEASON.streu), mai = smoothstep(0.02, 0.22, fleck).mul(smoothstep(0.05, 0.6, k.a)).mul(smoothstep(0.35, 0.15, tritt)).mul(0.85).mul(SEASON.bluete);
    const d = mix(herbst, mai, bl).toVar(), a = liegt(e.a, d).toVar(), alt = SEASON.bare.mul(0.6); // spaet im Jahr ist alles braun
    const laub = k.rgb.mul(e.rgb.mul(2)).mul(vec3(0.80, 0.85, 0.88)).toVar(); laub.assign(mix(laub, vec3(1.25, 0.92, 0.66).mul(dot(laub, vec3(0.3, 0.6, 0.1))), alt)); c.rgb.assign(mix(c.rgb.mul(d.mul(bl.oneMinus()).mul(-0.30).add(1)), mix(laub, e.rgb, bl), a));
  });
});
export function groundMaterial(L, view, low, was = PROGRAMME[VOLL], mitDecke = true) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), G = texture(groundTex()), REL = texture(groundTex().userData.relief), K = L.nodes, M = L.M, N = L.N, E = L.E, art = l => vec4(...GT_PROPS[l]), misch = was & MISCH, familie = was & FAMILIE, wetter = was & WETTER;
  const vT = varyingProperty('vec4', 'bodenT'), vG = varyingProperty('vec4', 'bodenG'), vD = varyingProperty('vec4', 'bodenD'), vW = varyingProperty('vec4', 'bodenW'); // je Eckpunkt: Wiesenton und Winterruhe · Neigung, Windboe, Kuppe oder Mulde · Dunst · Wolkenschatten, Naehe, einzige Schicht der Kachel, Hochgras
  const pN = property('vec3', 'bodenNormal'), pR = property('float', 'bodenRauh'), pAO = property('float', 'bodenAO');
  m.colorNode = Fn(() => {
    // S liest mit den Ableitungen, die die Karte selbst aus vier Nachbarpunkten bildet, das ist billiger. In Zweigen geht das nur, wo die Schicht am Rand des Zweigs auf null auslaeuft: Dort fehlen Nachbarn, und die Ableitung ist Zufall. Ueberall sonst Sg mit vorgegebenen, sonst laufen punktierte Linien durchs Bild
    const P = positionWorld.toVar(), xz = P.xz.toVar(), guv = xz.div(GT_SCALE).toVar(), slope = length(vG.xy).toVar(), dep = float(WATER_Y).sub(P.y).toVar(), nuv = xz.mul(0.066).toVar(), nx = dFdx(nuv).toVar(), ny = dFdy(nuv).toVar(), n = (was ? texture(RAUSCH, nuv).sub(0.5) : vec4(0)).toVar(), wear = vec4(0).toVar(); // das schlichte Programm braucht das Rauschen nur am Ufer
    const S = id => G.sample(guv).depth(id.toInt()), gx = misch || familie ? dFdx(guv).toVar() : null, gy = misch || familie ? dFdy(guv).toVar() : null, Sg = id => S(id).grad(gx, gy), prop = i => textureLoad(texture(ARTEN), ivec2(i.toInt(), 0)); if (was & (LAUB | TRITT)) wear.assign(K.wear(xz.add(n.yw.mul(0.7))).level(0));
    const id = vec4(0).toVar(), w = vec4(0).toVar(), eins = bool(true).toVar(), kx = float(0).toVar(), ky = float(0).toVar(), kz = float(0).toVar(), kw = float(0).toVar(); let haupt;
    // Bodenarten: vier Nachbarkacheln, Lage durch Rauschen verbogen, Uebergang nach Texturhoehe. Liegt ringsum dieselbe Schicht, steht sie schon in der Kachel
    if (misch) {
      const q = xz.add(M - 0.5).add(n.xz.mul(2.3)).add(n.yw.mul(0.45)).toVar(), b = floor(q).toVar(), g = texture(L.kTex, b.add(1).div(E)).gather(0).toVar(); id.assign(g.wzxy.mul(255).add(0.5).floor()); eins.assign(all(g.equal(g.wwww)));
      If(eins.not(), () => { const f = smoothstep(0.1, 0.9, q.sub(b)).toVar(); w.assign(vec4(f.x.oneMinus().mul(f.y.oneMinus()), f.x.mul(f.y.oneMinus()), f.x.oneMinus().mul(f.y), f.x.mul(f.y))); }); haupt = id.x.toVar();
    } else if (!familie) haupt = vW.z.mul(255).add(0.5).floor().toVar();
    // Wiesenfamilie: Au, Trockenwiese und Waldboden mischen sich breit und weich ein. Von oben nach unten gerechnet: Was spaetere Schichten fast ganz zudecken, wird weich ausgeblendet und nicht gelesen
    if (familie) {
      const fam = float(1).toVar(), frei = float(1).toVar(), mischen = () => {
        const vg = K.veg(xz.add(n.xz.mul(5))).level(0).toVar(), e1 = n.y.mul(0.55).add(n.z.mul(0.5)).toVar(), e2 = n.w.mul(0.55).add(n.x.mul(0.5)).toVar();
        const anteil = (k, v, lo, hi, e, mal) => { let a = smoothstep(lo, hi, v.add(e)).mul(smoothstep(0.01, 0.12, v)).mul(fam); if (mal) a = a.mul(mal); a = a.toVar(); k.assign(a.mul(smoothstep(0.04, 0.13, a.mul(frei)))); frei.mulAssign(a.oneMinus()); };
        anteil(kw, vg.w, 0.36, 0.60, e2); anteil(kz, vg.z, 0.22, 0.78, e1); anteil(ky, vg.y, 0.22, 0.78, e2, SEASON.spring.mul(-0.5).add(1)); anteil(kx, vg.x, 0.22, 0.78, e1); // im Fruehling ist auch die Trockenwiese frisch
      };
      if (misch) { fam.assign(select(eins, select(id.x.lessThan(0.5), float(1), float(0)), smoothstep(0.5, 0.95, dot(w, vec4(id.lessThan(0.5)))))); If(fam.greaterThan(0.001), mischen); } else mischen();
      haupt = select(eins.not().or(frei.greaterThan(0.01)), id.x, select(kw.greaterThan(0.5), GT.SAND, select(kz.greaterThan(0.5), GT.FOREST, select(ky.greaterThan(0.5), GT.DRY, GT.MEADOW)))).toVar();
    }
    // Die Schicht, die am meisten zeigt, liest jeder Bildpunkt, weitere nur, wo sie wirken
    const h = S(haupt).toVar(), c = h.toVar(), pr = vec4(...GT_PROPS[GT.GRASS]).toVar(), dom = haupt.toVar(); If(haupt.greaterThan(0.5), () => { pr.assign(prop(haupt)); });
    if (misch) If(eins.not(), () => {
      const gleich = (a, b) => abs(a.sub(b)).lessThan(0.5), t1 = h.toVar(), t2 = h.toVar(), t3 = h.toVar(); // jede Art nur einmal lesen
      If(gleich(id.y, id.x).not(), () => { t1.assign(Sg(id.y)); }); If(gleich(id.z, id.y), () => { t2.assign(t1); }).ElseIf(gleich(id.z, id.x).not(), () => { t2.assign(Sg(id.z)); }); If(gleich(id.w, id.z), () => { t3.assign(t2); }).ElseIf(gleich(id.w, id.y), () => { t3.assign(t1); }).ElseIf(gleich(id.w, id.x).not(), () => { t3.assign(Sg(id.w)); });
      const t = [h, t1, t2, t3], ch = [id.x, id.y, id.z, id.w], ws = [w.x, w.y, w.z, w.w], ps = ch.map(e => prop(e).toVar());
      const sum = ch.map(e => dot(w, vec4(abs(id.sub(e)).lessThan(0.5))).toVar()), s = sum.map((e, i) => e.add(t[i].a.sub(0.45).mul(0.62)).toVar()), hard = smoothstep(0.15, 0.40, dot(w, vec4(ps[0].z, ps[1].z, ps[2].z, ps[3].z))), top = max(max(s[0], s[1]), max(s[2], s[3])).sub(mix(float(0.55), float(0.16), hard)).toVar();
      const k = s.map((e, i) => max(e.sub(top), 0).mul(ws[i]).div(max(sum[i], 0.001)).toVar()), nn = k[0].add(k[1]).add(k[2]).add(k[3]).toVar(), kb = k[0].toVar();
      c.assign(t[0].mul(k[0]).add(t[1].mul(k[1])).add(t[2].mul(k[2])).add(t[3].mul(k[3])).div(nn)); pr.assign(ps[0].mul(k[0]).add(ps[1].mul(k[1])).add(ps[2].mul(k[2])).add(ps[3].mul(k[3])).div(nn));
      for (let i = 1; i < 4; i++) If(k[i].greaterThan(kb), () => { kb.assign(k[i]); dom.assign(ch[i]); });
    });
    if (familie) for (const [k, l] of [[kx, GT.MEADOW], [ky, GT.DRY], [kz, GT.FOREST], [kw, GT.SAND]]) If(k.greaterThan(0.004), () => { const e = h.toVar(); If(abs(haupt.sub(l)).greaterThan(0.5), () => { e.assign(Sg(float(l))); }); const a = clamp(k.add(e.a.sub(c.a).mul(k.mul(k.oneMinus())).mul(1.6)), 0, 1).toVar(); c.assign(mix(c, e, a)); pr.assign(mix(pr, art(l), a)); If(a.greaterThan(0.5), () => { dom.assign(l); }); });
    // Wiesenfaerbung, dunklere Senken, Laubstreu unter Baeumen
    const veg = pr.x.toVar(), feucht = float(0).toVar();
    c.rgb.mulAssign(vT.xyz.mul(veg).add(1)); If(dormant.greaterThan(0.001), () => { c.rgb.assign(mix(c.rgb, vec3(1.20, 1.06, 0.72).mul(dot(c.rgb, vec3(0.32, 0.58, 0.10))), vT.w.mul(veg))); });
    c.rgb.mulAssign(vG.z.mul(veg).add(1).mul(vG.w).mul(c.a.sub(0.68).mul(1.8).mul(vW.w).mul(veg).add(1))); // im hohen Gras liegen die Halmfuesse dunkel
    if (was & (LAUB | TRITT)) c.rgb.mulAssign(vec3(0.27, 0.36, 0.44).mul(wear.a).oneMinus()); // unter Baeumen braeunlich von Streu
    // Trampelpfade und Raender der Hoefe: erst zertretenes Gras, dann Erde
    if (was & TRITT) {
      const tritt = max(wear.r, wear.g).toVar(), wr = float(0).toVar();
      If(tritt.greaterThan(0.015), () => { wr.assign(max(wear.r, wear.g.mul(0.80)).add(n.x.mul(0.20)).mul(smoothstep(0.015, 0.09, tritt))); c.rgb.assign(mix(c.rgb, c.rgb.mul(mix(vec3(1.22, 1.03, 0.74), vec3(0.96, 0.88, 0.80), dormant)).add(vec3(0.030, 0.022, 0.006)), smoothstep(0.05, 0.34, wr).mul(veg).mul(0.75))); });
      const blank = wr.add(n.w.mul(0.40)).add(c.a.sub(0.5).mul(-0.62)).toVar(); // Kampf zwischen Tritten und Halmhoehe
      If(blank.greaterThan(0.37).and(veg.greaterThan(0.02)), () => {
        const dirt = smoothstep(0.37, 0.60, blank).mul(smoothstep(0.02, 0.12, veg)).toVar(), kante = dirt.mul(dirt.oneMinus()).mul(1.1), glatt = smoothstep(0.55, 0.95, wr).toVar(), e = S(float(GT.DIRT)).toVar(), er = e.rgb.mul(n.x.mul(0.3).add(1.03)).toVar(); er.mulAssign(mix(vec3(0.86, 0.86, 0.84), vec3(1.14, 1.15, 1.14), glatt)); er.assign(mix(er, vec3(0.80, 0.72, 0.65).mul(dot(er, vec3(0.3, 0.6, 0.1))), dormant.mul(0.72))); // im Winter nasse, graubraune Erde
        let steig = smoothstep(0.42, 0.74, wear.r); // Trampelpfad: in der Mitte dunkel und festgetreten, sonst verschwimmt er mit dem hellen Gras daneben
        if (was & SPUR) { // Fahrspuren links und rechts der Wegmitte, dazwischen haelt sich Gras; in den tiefsten Stellen steht Wasser
          const sp = texture(L.sTex, xz.add(n.yw.mul(0.9)).add(M).div(E)).level(0).rg.mul(6).toVar(), breit = smoothstep(0.5, 0.9, sp.y).mul(smoothstep(5.6, 4.6, sp.y)).toVar(), spur = (m, b) => { const r = sp.x.sub(m).div(b).toVar(); return exp(r.mul(r).negate()); };
          const rut = spur(0.72, 0.20).mul(smoothstep(-0.24, -0.06, n.z).mul(0.5).add(0.5)).add(spur(1.75, 0.22).mul(smoothstep(1.7, 2.4, sp.y)).mul(smoothstep(-0.08, 0.06, n.x)).mul(0.75)).mul(breit).toVar(); // auf breiten Wegen weichen Wagen aus: ein zweites, lueckenhaftes Paar
          const gras = smoothstep(0.50, 0.26, sp.x).mul(breit).mul(smoothstep(2.6, 1.6, sp.y)).mul(smoothstep(-0.10, 0.06, n.x.add(c.a.sub(0.5).mul(0.35))));
          feucht.assign(rut.mul(smoothstep(0.05, 0.18, n.x.add(n.w.mul(0.3)))).mul(dirt).mul(U.snow.oneMinus()).mul(0.75)); er.mulAssign(mix(vec3(1), vec3(0.50, 0.46, 0.42), rut)); dirt.mulAssign(gras.mul(-0.75).add(1)); steig = steig.mul(breit.mul(smoothstep(0.5, 0, sp.x.sub(mix(0.6, 1.6, smoothstep(1.6, 1.9, sp.y))))).oneMinus()); // nur auf der Fahrbahn selbst, zum Rand hin weich: Das Programm mit den Radspuren endet an einer Kachelkante (strasse), sonst sähe man dort ein Rechteck
        }
        er.mulAssign(mix(vec3(1), vec3(0.68, 0.64, 0.60), steig));
        c.rgb.assign(mix(c.rgb, er, dirt).mul(kante.oneMinus())); /* die Grasnarbe wirft einen schmalen Schatten auf den Weg */ c.a.assign(mix(c.a, e.a, dirt)); pr.assign(mix(pr, art(GT.DIRT), dirt)); If(dirt.greaterThan(0.5), () => { dom.assign(GT.DIRT); });
      });
    }
    // Fels an Steilhaengen, von drei Seiten projiziert
    const needDerivs = (mitDecke && (was & LAUB)) || (was & (STEIL | WETTER));
    const dPx = needDerivs ? dFdx(P).toVar() : null, dPy = needDerivs ? dFdy(P).toVar() : null;
    if (mitDecke && (was & LAUB)) jahrdecke(L, { c, n, wear, xz, dep, dPx, dPy });
    const N0 = normalize(vec3(vG.x.negate(), 1, vG.y.negate())).toVar(), steep = float(0).toVar(), hN = vec3(0).toVar();
    if (was & STEIL) If(slope.greaterThan(0.45), () => { steep.assign(smoothstep(0.78, 1.16, slope.add(n.x.mul(0.62)).add(n.w.mul(0.22))).mul(smoothstep(0.35, 1.3, P.y.sub(WATER_Y)))); If(steep.greaterThan(0.004), () => {
      const an = pow(abs(N0), vec3(3)).toVar(), aw = an.div(an.x.add(an.y).add(an.z)).toVar(), s = 1 / (GT_SCALE * 1.15), dx = dPx.mul(s).toVar(), dy = dPy.mul(s).toVar(), pp = P.mul(s).toVar(), R = (p, a, b) => G.sample(p).depth(GT.ROCK).grad(a, b), ex = R(pp.zy, dx.zy, dy.zy).toVar(), ez = R(pp.xy, dx.xy, dy.xy).toVar();
      const e = ex.mul(aw.x).add(ez.mul(aw.z)).add(R(pp.xz, dx.xz, dy.xz).mul(aw.y)).toVar(), k = smoothstep(0.25, 0.75, steep.add(e.a.sub(0.45).mul(0.8))).toVar();
      c.assign(mix(c, vec4(e.rgb.mul(n.z.mul(0.3).add(1.05)), e.a), k)); pr.assign(mix(pr, art(GT.ROCK), k)); steep.assign(k);
      if (!low) { // Relief in der staerksten Seitenebene
        const xs = abs(N0.x).greaterThan(abs(N0.z)), pu = select(xs, pp.zy, pp.xy).toVar(), du = select(xs, dx.zy, dx.xy).toVar(), dv = select(xs, dy.zy, dy.xy).toVar(), o = 0.006, h0 = select(xs, ex.a, ez.a).toVar(), hu = R(pu.add(vec2(o, 0)), du, dv).a.sub(h0).toVar(), hv = R(pu.add(vec2(0, o)), du, dv).a.sub(h0);
        hN.assign(vec3(select(xs, float(0), hu), hv, select(xs, hu, float(0))).mul(k).mul(-4.2));
      }
    }); });
    // Ufer: nasser, schlammiger Saum, unter Wasser zunehmend truebgruen
    const shore = float(0).toVar();
    If(dep.greaterThan(-1), () => { if (!was) n.assign(texture(RAUSCH, nuv).grad(nx, ny).sub(0.5)); const ueber = dep.negate().add(n.y.mul(0.26)).add(n.z.mul(0.34)).toVar(), nass = smoothstep(0.24, 0.05, ueber); shore.assign(smoothstep(0.80, 0.10, ueber).mul(0.45).add(nass.mul(0.55)).mul(smoothstep(0.9, 0.3, dep)).mul(smoothstep(1.4, 0.7, slope))); c.rgb.assign(mix(c.rgb, vec3(dot(c.rgb, vec3(0.3, 0.6, 0.1))).mul(vec3(1.12, 0.98, 0.76)), shore.mul(veg).mul(0.55))); c.rgb.mulAssign(mix(vec3(1), vec3(0.40, 0.37, 0.33), shore.mul(0.90)).mul(mix(vec3(1), vec3(0.42, 0.54, 0.46), smoothstep(0, 0.9, dep)))); });
    // Naesse: dunkler, Pfuetzen auf Wegen und Hoefen
    const kahl = pr.x.oneMinus(), wetK = wetter ? U.wet.mul(U.snow.oneMinus()) : float(0), puddle = feucht.toVar();
    if (wetter) If(U.wet.greaterThan(0.002), () => { puddle.assign(max(puddle, smoothstep(0.07, 0.15, n.x.add(n.w.mul(0.42)).add(U.wet.mul(0.10))).mul(smoothstep(0.35, 0.75, U.wet)).mul(smoothstep(0.35, 0.1, slope)).mul(kahl).mul(smoothstep(0.66, 0.40, c.a)))); c.rgb.mulAssign(mix(float(1), mix(float(0.80), float(0.62), kahl), wetK)); });
    if (wetter || was & SPUR) If(puddle.greaterThan(0.002), () => { c.rgb.assign(mix(c.rgb, mix(c.rgb.mul(0.32), U.skyHor.mul(0.46), 0.50), puddle)); });
    // Pech glaenzt schwarz
    const tar = float(0).toVar(); if (misch || !familie) If(pr.w.lessThan(0.54), () => { tar.assign(smoothstep(0.30, 0.10, c.a).mul(smoothstep(0.54, 0.34, pr.w)).mul(steep.oneMinus())); });
    // Schnee: Decke mit flachen, quer zum Wind langgezogenen Wehen; Kaemme hell, Mulden blaeulich
    const cover = float(0).toVar(), wn = float(0).toVar();
    if (wetter) If(U.snow.greaterThan(0.004), () => {
      const sn = texture(noiseTex, xz.mul(0.21)).grad(dPx.xz.mul(0.21), dPy.xz.mul(0.21)).g.sub(0.5).toVar(), n1 = n.x.add(0.5), wh = float(0.5).toVar(), tritt = L.spur.lesen(xz.add(n.yw.mul(0.5))).toVar(), druck = float(0).toVar(), quer = v => vec2(dot(v, vec2(-0.33, 0.944)).mul(0.028), dot(v, vec2(0.944, 0.33)).mul(0.104));
      // Getretener Schnee: Tritt neben Tritt, dazwischen stehen weiße Grate. Zwei Proben desselben Rauschens geben Abdruck und Gefälle
      If(tritt.greaterThan(0.02), () => { const g = v => v.mul(0.93), gx = g(dPx.xz).toVar(), gy = g(dPy.xz).toVar(), H = v => texture(noiseTex, g(xz).add(v)).grad(gx, gy).g, h0 = H(vec2(0)).toVar(), stark = smoothstep(0.06, 0.70, tritt.add(sn.mul(0.45))).toVar(); druck.assign(smoothstep(0.66, 0.40, h0.sub(stark.mul(0.16))).mul(stark)); if (!low) wn.assign(H(vec2(0.010, 0.004)).sub(h0).mul(stark).mul(-3.2)); });
      cover.assign(smoothstep(0.0, 0.62, U.snow.mul(1.3).sub(n1.mul(0.30)).sub(c.a.mul(0.12)).sub(pr.w.oneMinus().mul(c.a.mul(1.2).add(n1.mul(0.8)))).sub(wear.r.mul(0.74)).sub(wear.a.mul(0.22)).sub(wear.g.mul(0.16)).sub(smoothstep(0.50, 1, tritt).mul(druck).mul(0.62)).add(sn.mul(0.25))).mul(smoothstep(1.35, 0.75, slope.add(sn.mul(0.5)).add(steep.mul(0.35)))).mul(tar.oneMinus()).mul(smoothstep(-0.02, 0.14, dep.negate()))); // auf Gestein bleibt er in den Fugen, Pech haelt keinen
      If(cover.greaterThan(0.01), () => { const p = quer(xz).add(vec2(0.10, 0.34).mul(n.x)).toVar(), ax = quer(dPx.xz).toVar(), ay = quer(dPy.xz).toVar(), H = q => texture(noiseTex, q).grad(ax, ay).r; wh.assign(H(p)); if (!low) wn.addAssign(H(p.add(vec2(0, 0.008))).sub(wh).mul(druck.mul(-0.7).add(1)).mul(4.4)); wn.mulAssign(cover); });
      c.rgb.assign(mix(c.rgb, SNOW_COL.mul(n1.mul(0.10).add(sn.mul(0.10)).add(0.95)).mul(mix(vec3(0.78, 0.89, 1.04), vec3(0.96, 1.02, 1.08), smoothstep(0.36, 0.62, wh))).mul(mix(vec3(1), vec3(0.64, 0.70, 0.80), druck.mul(0.85))), cover.mul(0.96))); // getreten: verdichtet, blaugrau, in der Mitte vieler Tritte scheint der Boden durch
    });
    // Kachelgitter
    if (wetter) If(view.grid.greaterThan(0.001), () => { const inMap = smoothstep(0, 0.02, min(min(xz.x, xz.y), min(float(N).sub(xz.x), float(N).sub(xz.y))).add(0.01)), gd = abs(fract(xz.sub(0.5)).sub(0.5)).div(max(abs(dPx.xz).add(abs(dPy.xz)), vec2(1e-4))), line = smoothstep(1.15, 0.25, min(gd.x, gd.y)).mul(inMap).mul(view.grid).mul(smoothstep(150, 60, length(P.sub(cameraPosition)))).mul(smoothstep(0.05, -0.02, dep));
      c.rgb.assign(mix(c.rgb, mix(c.rgb.mul(1.7).add(0.05), c.rgb.mul(0.46), smoothstep(0.022, 0.05, dot(c.rgb, vec3(0.33)))), line.mul(0.58))); }); // auf sehr dunklem Boden hell, sonst dunkel
    // Relief der staerksten Ebene (nur nah)
    const g2 = vec2(0).toVar(), nah = pr.z.mul(vW.y).toVar(), decke = cover.max(tar).toVar(), flach = cover.mul(0.85).max(tar).max(puddle).oneMinus().mul(steep.oneMinus());
    if (!low) If(nah.greaterThan(0.01), () => { g2.assign(REL.sample(guv).depth(dom.toInt()).rg.sub(0.5).mul(nah.mul(20.7).mul(flach))); });
    pN.assign(normalize(N0.sub(vec3(g2.x, 0, g2.y)).add(hN.mul(cover.oneMinus())).sub(vec3(0.944, 0, 0.33).mul(wn))));
    pR.assign(mix(mix(mix(mix(pr.y, float(0.62), wetK.mul(0.55)), float(0.13), max(tar.mul(0.86), puddle.mul(0.92))), float(0.72), cover), float(0.42), shore.mul(0.6)));
    pAO.assign(mix(clamp(c.a.mul(0.5).add(0.72), 0, 1), float(1), decke).mul(wear.a.mul(-0.28).add(1)));
    return vec4(max(c.rgb, 0), 1);
  })();
  mattlicht(m, { N: pN, rau: pR, ao: pAO, himmel: (r, rau) => himmelsspiegel(r, rau).mul(materialEnvIntensity) });
  m.receivedShadowNode = Fn(([sh]) => sh.mul(vW.x)); m.userData.dunst = () => vD;
  m.positionNode = eckpunkte(L, { vT, vG, vD, vW }); return m;
}
// Eckpunkte holen ihre Hoehe aus der Textur; ausgehobene Graeben fallen in sich zusammen. Was sich ueber eine Kachel kaum aendert (Farbton der Wiese, Neigung, Dunst, Wolkenschatten), rechnen sie gleich mit
const eckpunkte = (L, V = null) => Fn(() => {
  const o = attribute('kachel', 'float').add(0.5), j = floor(o.div(L.E)), i = floor(o.sub(j.mul(L.E))), ij = ivec2(i, j), h = textureLoad(texture(L.hTex), ij).toVar(), kq = textureLoad(texture(L.kTex), ij).toVar(), k = kq.g, l = positionGeometry.xz, mid = positionGeometry.y.greaterThan(0.5), hm = h.x.add(h.y).add(h.z).add(h.w).mul(0.25);
  const y = select(mid, hm, mix(mix(h.x, h.y, l.x), mix(h.z, h.w, l.x), l.y)), halb = k.greaterThan(0.002).and(k.lessThan(0.5)).and(positionGeometry.y.lessThan(0.5)).and(uferlinie(k, l.sub(0.5)).greaterThan(0.9)); // Uferkachel: Die Ecke auf der Wasserseite rutscht zur Mitte, zwei Dreiecke bleiben
  const eben = mid.and(k.lessThan(0.002)).and(abs(h.x.add(h.w).sub(h.y).sub(h.z)).lessThan(0.01)), zu = k.greaterThan(0.5).or(eben); // ebene Kachel: Die Mitte rutscht in die Ecke, aus vier Dreiecken werden zwei, der Umriss bleibt
  const W = select(zu, vec3(0, h.x, 0), select(halb, vec3(0.5, hm, 0.5), vec3(l.x, y, l.y))).add(vec3(i, 0, j)).sub(vec3(L.M, 0, L.M)).toVar();
  if (V) {
    const { vT, vG, vD, vW } = V, ort = W.xz, T = (p, v = 1) => texture(noiseTex, p).level(v), nn = tintNoise(ort, T).toVar(), hoch = wuchsOf(nn).toVar(), geo = texture(L.gTex, ort.add(L.M + 0.5).div(L.C)).level(0).toVar();
    vT.assign(vec4(tintOf(nn, W.y).sub(1), clamp(dormant.mul(nn.y.mul(0.6).add(0.46)), 0, 0.84))); vG.assign(vec4(geo.g, geo.b, boeAus(T(gustUV(ort)).r.sub(0.5).mul(2)).sub(MITTEL).mul(hoch.mul(0.07).add(0.15)).mul(U.wucht.w), clamp(geo.a.mul(-0.07).add(1), 0.84, 1.12)));
    vD.assign(hazeAt(W)); vW.assign(vec4(cloudShadow(W), smoothstep(75, 40, length(W.sub(cameraPosition))), kq.b, hoch));
  }
  return W;
})();

// ---------- Kulisse: Umland bis zum Fuss der Berge, dahinter eine Bergkette mit Schneegipfeln ----------
const FOOT = 330, TOP = 800;
// Ringnetz ab der Aussenkante der Bloecke: innen im Kachelmass (keine Fugen), nach aussen groeber
function ringMesh(L, mat) {
  const { E, M, N, C } = L, c = N / 2, H = E / 2, pos = [], nor = [], wgt = [], idx = [], rows = L.floodplain ? 44 : 32, seed = L.seed;
  const horizon = L.floodplain ? 630 : FOOT + 22;
  const rim = (k, n) => { const s = k / n * 4, e = s | 0, t = (s - e) * 2 - 1; return e === 0 ? [t, -1] : e === 1 ? [1, t] : e === 2 ? [-t, 1] : [-1, -t]; };
  const tri = (a, b, q) => { const u = [pos[b * 3] - pos[a * 3], pos[b * 3 + 2] - pos[a * 3 + 2]], v = [pos[q * 3] - pos[a * 3], pos[q * 3 + 2] - pos[a * 3 + 2]]; u[1] * v[0] - u[0] * v[1] > 0 ? idx.push(a, b, q) : idx.push(a, q, b); };
  let prev = 0, pn = 0; for (let r = 0; r <= rows; r++) {
    const n = r === 0 ? E * 4 : r <= (L.floodplain ? 12 : 1) ? E * 2 : E, f = Math.pow(r / rows, 1.5), start = pos.length / 3;
    for (let k = 0; k < n; k++) {
      const [u, v] = rim(k, n), l = Math.hypot(u, v), R = lerp(l * H, horizon, f), x = c + u / l * R, z = c + v / l * R; let y, w = 0, g = [0, 0];
      if (r === 0) { const i = Math.round(x) + M, j = Math.round(z) + M; y = L.h[j * C + i]; const q = (j * C + i) * 4, hf = THREE.DataUtils.fromHalfFloat; g = [hf(L.gQ[q + 1]), hf(L.gQ[q + 2])]; } else { y = L.outside(x, z); const e = 2 + f * 8; g = [(L.outside(x + e, z) - L.outside(x - e, z)) / (2 * e), (L.outside(x, z + e) - L.outside(x, z - e)) / (2 * e)]; }
      const dry = smooth(-0.1, 0.4, y), sl = Math.hypot(g[0], g[1]); w = smooth(0.50, 0.57, L.forestNoise(x, z, 200)) * dry; const canopy = w * smooth(0.01, 0.06, f) * (L.floodplain ? 1.05 : 3.4);
      pos.push(x, y + canopy, z); const nl = Math.hypot(g[0], 1, g[1]); nor.push(-g[0] / nl, 1 / nl, -g[1] / nl); wgt.push(w, smooth(0.53, 0.68, fbm(x * 0.03 + 70, z * 0.03, 3, seed + 43)), smooth(0.7, 1.1, sl), dry);
    }
    if (r) for (let k = 0; k < n; k++) { const a = start + k, b = start + (k + 1) % n; if (pn === n * 2) { const i0 = prev + 2 * k, i1 = i0 + 1, i2 = prev + (2 * k + 2) % pn; tri(i0, i1, a); tri(i1, b, a); tri(i1, i2, b); } else { const i0 = prev + k, i1 = prev + (k + 1) % n; tri(i0, i1, a); tri(i1, b, a); } }
    prev = start; pn = n;
  }
  return bakeMesh(pos, nor, wgt, idx, mat);
}
function bakeMesh(pos, nor, wgt, idx, mat) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); if (wgt) g.setAttribute('wgt', new THREE.Float32BufferAttribute(wgt, 4)); g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); if (!nor) g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; return m;
}
function ringMaterial(L) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.97 }), G = texture(groundTex()), w = varying(attribute('wgt', 'vec4')), pN = property('vec3', 'ringNormal'), ton = varying(meadowInfo(positionWorld.xz, positionWorld.y)); // je Ecke, wie im Kartenboden
  m.colorNode = Fn(() => {
    const xz = positionWorld.xz.toVar(), S = l => G.sample(xz.div(GT_SCALE)).depth(l), n1 = texture(noiseTex, xz.mul(0.017)).toVar(), n2 = texture(noiseTex, xz.mul(0.0208)).toVar(), N0 = normalize(varying(attribute('normal', 'vec3'))).toVar();
    const fo = smoothstep(0.35, 0.65, w.x.add(n1.g.sub(0.5).mul(0.7))).toVar(), dr = smoothstep(0.3, 0.7, w.y.add(n1.g.sub(0.5).mul(0.8))), col = mix(S(GT.GRASS).rgb, S(GT.DRY).rgb, dr.mul(SEASON.spring.mul(-0.5).add(1))).mul(ton.rgb), c = mix(col, vec3(1.20, 1.06, 0.72).mul(dot(col, vec3(0.32, 0.58, 0.10))), ton.w).toVar();
    // Wald von oben: Kronen als Buckel aus Rauschen, Mischfarben je Baumgruppe
    const o = 0.006, hx = texture(noiseTex, xz.mul(0.0208).add(vec2(o, 0))).g.sub(n2.g), hz = texture(noiseTex, xz.mul(0.0208).add(vec2(0, o))).g.sub(n2.g), kind = texture(noiseTex, xz.mul(0.0083).add(0.21)).r;
    const laub = smoothstep(0.42, 0.6, kind).toVar(), leaf = mix(mix(vec3(0.030, 0.054, 0.028), vec3(0.066, 0.108, 0.026), laub).mul(mix(vec3(1), vec3(2.5, 1.12, 1.0), autumnAmt.mul(laub))), vec3(0.105, 0.080, 0.064), SEASON.bare.mul(laub).mul(0.85)), can = leaf.mul(n2.g.mul(1.5).add(0.30));
    c.assign(mix(c, can, fo)); c.assign(mix(c, S(GT.ROCK).rgb.mul(0.95), w.z.mul(fo.oneMinus()))); c.mulAssign(mix(vec3(0.6, 0.66, 0.62), vec3(1), w.w)); c.mulAssign(mix(float(1), float(0.8), U.wet.mul(U.snow.oneMinus())));
    const cover = smoothstep(0.0, 0.62, U.snow.mul(1.3).sub(n1.g.mul(0.35)).sub(fo.mul(n2.g).mul(0.55))).mul(smoothstep(1.2, 0.7, length(N0.xz).div(max(N0.y, 0.1)))).mul(w.w); c.assign(mix(c, SNOW_COL.mul(n1.g.mul(0.12).add(0.92)).mul(vec3(0.88, 0.96, 1.06)), cover.mul(0.94))); // Ton wie im Kartenboden
    pN.assign(normalize(N0.sub(vec3(hx, 0, hz).mul(fo).mul(6)))); return vec4(c, 1);
  })();
  m.normalNode = transformNormalByViewMatrix(pN, cameraViewMatrix); m.receivedShadowNode = shadowWithClouds; return m;
}
// Bergkette: verzerrtes Gratrauschen, dazu einzelne Hauptgipfel mit scharfen Kanten
function rangeMesh(L, mat) {
  const c = L.N / 2, seed = L.seed, SEG = 440, ROWS = 24, pos = [], idx = [], R = new RNG(seed * 13 + 5), peaks = [];
  for (let k = 0; k < 17; k++) { const a = (k + R.range(-0.3, 0.3)) / 17 * 6.2832, r = R.range(560, 690); peaks.push({ x: c + Math.sin(a) * r, z: c + Math.cos(a) * r, h: R.range(0.55, 1), w: R.range(95, 150), p: R.range(0, 6.28), n: R.int(3, 5) }); }
  const amp = a => 0.60 + 0.26 * Math.cos(a - 0.9) + 0.14 * Math.cos(a * 2 + 1.1); // hoechste Gruppe in Richtung +x+z, niedriger im Ruecken
  const H = (x, z, a, r) => {
    const wx = x + (fbm(x * 0.007 + 4, z * 0.007, 3, seed + 61) - 0.5) * 110, wz = z + (fbm(x * 0.007, z * 0.007 + 8, 3, seed + 62) - 0.5) * 110, A = amp(a) * 172, rg = ridged(wx * 0.0062, wz * 0.0062, 5, seed + 63), fine = ridged(wx * 0.021, wz * 0.021, 3, seed + 64);
    let env = 0; for (const p of peaks) { const dx = wx - p.x, dz = wz - p.z, d = Math.hypot(dx, dz) / (p.w * 1.25); if (d < 1) { const t = Math.atan2(dx, dz), e = Math.min(1, d * (1 + 0.20 * Math.cos(p.n * t + p.p + d * 2))); env = Math.max(env, p.h * (1 - e) ** 1.25); } }
    let h = A * (0.40 + 0.75 * env) * (0.22 + 0.95 * Math.pow(rg, 1.25)) + A * env * 0.34; h += (fine - 0.45) * 30 * smooth(20, 90, h); return h * smooth(FOOT + 6, 560, r) + 14 * smooth(FOOT, 420, r);
  };
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < SEG; i++) {
    const a = (i + (j & 1) * 0.5) / SEG * 6.2832, r = lerp(FOOT - 14, TOP, Math.pow(j / ROWS, 0.92)), x = c + Math.sin(a) * r, z = c + Math.cos(a) * r, y = lerp(L.outside(x, z) - 2, 0, smooth(FOOT + 10, FOOT + 150, r)) + H(x, z, a, r); pos.push(x, j === ROWS ? -20 : y, z);
    if (j) { const n = (i + 1) % SEG, o = j * SEG, q = o - SEG; if (j & 1) idx.push(q + i, o + i, q + n, q + n, o + i, o + n); else idx.push(q + i, o + i, o + n, q + i, o + n, q + n); }
  }
  return bakeMesh(pos, null, null, idx, mat);
}
function rangeMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95, fog: false }), pN = property('vec3', 'bergNormal');
  m.colorNode = Fn(() => {
    const P = positionWorld.toVar(), N0 = normalize(varying(attribute('normal', 'vec3'))).toVar(), n1 = texture(noiseTex, P.xz.mul(0.0061)).toVar(), sideUV = vec2(P.x.add(P.z).mul(0.0042), P.y.mul(0.0115)), n2 = texture(noiseTex, sideUV).toVar(), n3 = texture(noiseTex, P.xz.mul(0.019).add(0.3)).toVar(), o = 0.008;
    const gx = texture(noiseTex, P.xz.mul(0.0061).add(vec2(o, 0))).g.sub(n1.g), gz = texture(noiseTex, P.xz.mul(0.0061).add(vec2(0, o))).g.sub(n1.g), N = normalize(N0.sub(vec3(gx, 0, gz).mul(2.6))).toVar(), steep = N.y.oneMinus().toVar();
    // Fels mit Baendern, darunter Matten und Wald, oben Schnee in Rinnen und auf Absaetzen
    const band = sin(P.y.mul(0.62).add(n1.r.mul(9))).mul(0.5).add(0.5), rock = mix(vec3(0.145, 0.150, 0.170), vec3(0.365, 0.345, 0.325), clamp(n2.g.mul(0.75).add(band.mul(0.22)).add(n3.g.mul(0.25)).sub(0.05), 0, 1)).toVar();
    const tree = smoothstep(56, 34, P.y.add(n1.g.sub(0.5).mul(46))).mul(smoothstep(0.62, 0.42, steep)), mat = smoothstep(84, 58, P.y.add(n1.g.sub(0.5).mul(40))).mul(smoothstep(0.52, 0.34, steep)), c = mix(rock, vec3(0.105, 0.130, 0.056).mul(n3.g.add(0.55)), mat).toVar();
    c.assign(mix(c, mix(vec3(0.024, 0.044, 0.028), vec3(0.046, 0.070, 0.030), n3.r).mul(n3.g.mul(1.3).add(0.35)), tree));
    const line = P.y.sub(74).add(n1.r.sub(0.5).mul(62)).add(U.snow.mul(120)), sn = smoothstep(-7, 9, line).mul(smoothstep(0.50, 0.36, steep.add(n2.g.sub(0.5).mul(0.5)).sub(clamp(line.mul(0.0016), 0, 0.16)))); c.assign(mix(c, SNOW_COL.mul(1.04), sn));
    pN.assign(normalize(mix(N, N0, sn.mul(0.6)))); return vec4(c, 1);
  })();
  m.normalNode = transformNormalByViewMatrix(pN, cameraViewMatrix); m.receivedShadowNode = shadowWithClouds;
  // eigener Dunst: am Fuss dicht wie die Umgebung, Gipfel bleiben klar
  m.outputNode = Fn(() => { const v = positionWorld.sub(cameraPosition), d = length(v), s = pow(max(dot(v.div(d), normalize(U.sunDir)), 0), 5), col = mix(mix(U.fogCol, U.skyHor, 0.35), U.fogSun, s.mul(0.5)), k = exp(max(positionWorld.y, 0).mul(-0.034)).mul(0.80).add(0.13); return vec4(mix(output.rgb, col, clamp(exp(d.mul(U.fogDen).mul(k).negate()).oneMinus(), 0, 0.94)), 1); })();
  return m;
}

// Eine Kachel: vier Ecken und Mittelpunkt, vier Dreiecke. Die Karte zeichnet sie so oft, wie Kacheln zu sehen sind, welche, steht in 'kachel': ein Aufruf je Programm statt einer je Block
function kachelNetz(L) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 1, 0.5, 1, 0.5], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([4, 1, 0, 4, 3, 1, 4, 2, 3, 4, 0, 2]);
  g.setAttribute('kachel', new THREE.InstancedBufferAttribute(new Float32Array(L.E * L.E), 1)); g.instanceCount = 0; return g;
}
const _zahl = new Uint32Array(8), _wer = new Uint8Array(CHUNK * CHUNK), _sicht = new THREE.Frustum(), _matrix = new THREE.Matrix4();

export class TerrainView {
  constructor(scene, world, opts = {}) {
    this.scene = scene; this.world = world; this.land = landOf(world); this.opts = opts; this.grid = uniform(opts.grid ? 1 : 0); this._gridTo = opts.grid ? 1 : 0;
    if (opts.pitchVisible && this.land.pechSichtbar !== opts.pitchVisible) { this.land.pechSichtbar = opts.pitchVisible; if (world.pitch?.some(v => v)) this.land._tiles(0, 0, this.land.E, this.land.E); }
    this.group = new THREE.Group(); this.group.name = 'Gelaende'; this.group.matrixAutoUpdate = false; scene.add(this.group);
    const low = opts.quality === 'low', L = this.land, n = L.E / CHUNK, deckeAktiv = SEASON.streu.value > 0.004 || SEASON.bluete.value > 0.004;
    this.stoffeDecke = PROGRAMME.map(p => groundMaterial(L, this, low, p, true));
    this.stoffeKlar = PROGRAMME.map((p, i) => (p & LAUB) ? groundMaterial(L, this, low, p, false) : this.stoffeDecke[i]);
    this._decke = deckeAktiv; const stoffe = this.stoffe = deckeAktiv ? this.stoffeDecke : this.stoffeKlar, schatten = new THREE.MeshBasicNodeMaterial(); schatten.positionNode = eckpunkte(L); this.nass = 0; this.stand = 0; // stand zaehlt, wenn sich an den Listen der Bloecke etwas aendert
    this.bloecke = Array.from({ length: n * n }, (_, b) => ({ a: b % n * CHUNK, b: ((b / n) | 0) * CHUNK, v: -1, kugel: new THREE.Sphere(), liste: new Float32Array(CHUNK * CHUNK), ab: new Uint16Array(PROGRAMME.length + 1) })); L.fein(150); this._sortieren();
    const satz = stoffe => { const S = { sicht: new Uint8Array(n * n), stand: -1, huelle: -1, blick: new Float64Array(16) }; S.netze = stoffe.map(m => { const e = new THREE.Mesh(kachelNetz(L), m); e.frustumCulled = e.matrixAutoUpdate = false; e.onBeforeRender = (_, __, kamera) => this._zeigen(S, kamera); this.group.add(e); return e; }); return S; };
    this.bild = satz(stoffe); for (const e of this.bild.netze) { e.receiveShadow = true; e.renderOrder = 2; } /* nach Baeumen, Bauten und Leuten: Boden, der verdeckt ist, wird so gar nicht erst gerechnet */ this.wurf = satz([schatten]); for (const e of this.wurf.netze) { e.castShadow = true; e.layers.set(NUR_SCHATTEN); } // fuer die Schattenkarte genuegt ein einziges, einfaches Programm
    if (opts.backdrop !== false) {
      this.ring = ringMesh(L, ringMaterial(L)); this.group.add(this.ring);
      if (L.floodplain) { this.villages = villageMesh(); this.group.add(this.villages); }
      else { this.range = rangeMesh(L, rangeMaterial()); this.group.add(this.range); }
    }
    if (!low) this.wuchs = new Wiesenwuchs(this.group, L);
    for (const e of [this.ring, this.range]) if (e) e.renderOrder = 3;
    this._bounds(0, 0, L.E, L.E); this.group.updateMatrixWorld(true); this._hv = L.hVersion;
  }
  _bounds(i0, j0, i1, j1) { this.huelle = (this.huelle || 0) + 1; // Huellkugeln fuer das Aussortieren
    const L = this.land, C = L.C; for (const { a: x, b: z, kugel: K } of this.bloecke) { if (x > i1 + 1 || z > j1 + 1 || x + CHUNK < i0 - 1 || z + CHUNK < j0 - 1) continue; let lo = 1e9, hi = -1e9; for (let j = z; j <= z + CHUNK; j++) for (let i = x; i <= x + CHUNK; i++) { const v = L.h[j * C + i]; if (v < lo) lo = v; if (v > hi) hi = v; } K.center.set(x + CHUNK / 2 - L.M, (lo + hi) / 2, z + CHUNK / 2 - L.M); K.radius = Math.hypot(CHUNK * 0.7072, (hi - lo) / 2) + 0.1; }
    L.hMax = 1e9;
  }
  // Geaenderte Bloecke nach Programm sortieren. Ausgehobene Graeben fallen weg
  _sortieren() {
    const { E, kQ, kann, blockV } = this.land, P = PROGRAMME.length, z = _zahl;
    this.bloecke.forEach((B, b) => {
      if (B.v === blockV[b]) return; B.v = blockV[b]; this.stand++; z.fill(0);
      for (let t = 0; t < CHUNK * CHUNK; t++) { const o = (B.b + (t >> 5)) * E + B.a + (t & 31); z[_wer[t] = kQ[o * 4 + 1] > 127 || kann[o] & TIEF ? P : WAHL[reihe(kQ[o * 4 + 2]) + (kann[o] | this.nass)]]++; }
      let q = 0; for (let p = 0; p <= P; p++) { const m = z[p]; B.ab[p] = z[p] = q; q += m; } for (let t = 0; t < CHUNK * CHUNK; t++) if (_wer[t] < P) B.liste[z[_wer[t]]++] = (B.b + (t >> 5)) * E + B.a + (t & 31);
    });
  }
  // Welche Bloecke sieht diese Kamera? Laeuft vor jedem Zeichnen, fuers Bild wie fuer die Schattenkarte. Die Listen entstehen nur neu, wenn sich daran etwas aendert
  _zeigen(S, kamera) {
    const frame = this._frame;
    if (S._frame !== frame || S._cam !== kamera) {
      S._frame = frame; S._cam = kamera;
      _matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse);
    }
    const A = _matrix.elements; let gleich = S.stand === this.stand && S.huelle === this.huelle; for (let i = 0; i < 16; i++) if (S.blick[i] !== A[i]) { S.blick[i] = A[i]; gleich = false; } this.gezeigt = true; if (gleich) return; S.huelle = this.huelle; // jedes Netz fragt fuer sich, die Antwort ist dieselbe
    _sicht.setFromProjectionMatrix(_matrix, kamera.coordinateSystem, kamera.reversedDepth); let neu = S.stand !== this.stand; this.bloecke.forEach((B, b) => { const s = _sicht.intersectsSphere(B.kugel) ? 1 : 0; if (s !== S.sicht[b]) { S.sicht[b] = s; neu = true; } });
    if (!neu) return; S.stand = this.stand; const P = PROGRAMME.length, eins = S === this.wurf;
    S.netze.forEach((e, p) => { const g = e.geometry, k = g.attributes.kachel; let q = 0; this.bloecke.forEach((B, b) => { if (!S.sicht[b]) return; const a = eins ? 0 : B.ab[p], n = B.ab[eins ? P : p + 1]; k.array.set(B.liste.subarray(a, n), q); q += n - a; }); g.instanceCount = q; if (q) { k.clearUpdateRanges(); k.addUpdateRange(0, q); k.needsUpdate = true; } });
  }
  // Ein Programm, zu dem keine Kachel gehoert, braucht keinen Zeichenaufruf (bei trockenem Wetter die mit Naesse und Schnee). Erst nach dem ersten Bild, damit beim Laden alle uebersetzt sind
  _auswahl() { if (!this.gezeigt || this._wahl === this.stand) return; this._wahl = this.stand; this.bild.netze.forEach((e, p) => { e.visible = this.bloecke.some(B => B.ab[p + 1] > B.ab[p]); }); }
  heightAt(x, z) { return this.land.heightAt(x, z); }
  raycast(ray) { return this.land.raycast(ray); }
  setGrid(on) { this._gridTo = on ? 1 : 0; }
  // Bereich (Kacheln, einschliesslich) nach Aenderung von Hoehe, Bodenart, Gebaeuden oder Graeben sofort neu einlesen
  markDirty(x0, z0, x1 = x0, z1 = z0) { const L = this.land; L.dirty(Math.floor(x0), Math.floor(z0), Math.ceil(x1), Math.ceil(z1)); this._hv = L.hVersion; this._bounds(x0 + L.M - 1, z0 + L.M - 1, x1 + L.M + 2, z1 + L.M + 2); }
  update(dt, view) {
    this._frame = (this._frame || 0) + 1;
    const L = this.land, nass = U.wet.value > 0.01 || U.snow.value > 0.004 || this.grid.value > 0.001 ? WETTER : 0; /* der letzte Hauch Naesse nach einem Regen ist nicht zu sehen */ seasonTick(this.world, dt); L.spur.update(dt, this.world, U.snow.value, this.world.flags?.wx?.k === 'snow'); const deckeAktiv = SEASON.streu.value > 0.004 || SEASON.bluete.value > 0.004; L.decke.pflege(dt, deckeAktiv); L.poll(dt); L.fein(0.3, view?.x, view?.z); if (nass !== this.nass) { this.nass = nass; for (const B of this.bloecke) B.v = -1; } if (deckeAktiv !== this._decke) { this._decke = deckeAktiv; this.stoffe = deckeAktiv ? this.stoffeDecke : this.stoffeKlar; this.bild.netze.forEach((e, p) => { e.material = this.stoffe[p]; }); } this._sortieren(); this._auswahl(); this.wuchs?.update(view);
    if (this._hv !== L.hVersion) { this._hv = L.hVersion; this._bounds(0, 0, L.E, L.E); } const g = this.grid; g.value += (this._gridTo - g.value) * Math.min(1, dt * 9); if (Math.abs(g.value - this._gridTo) < 0.01) g.value = this._gridTo; }
  dispose() { this.scene.remove(this.group); this.wuchs?.dispose(); this.land.dispose(); for (const e of this.bild.netze) e.geometry.dispose(); for (const e of this.wurf.netze) { e.geometry.dispose(); e.material.dispose(); } for (const m of new Set([...this.stoffeKlar, ...this.stoffeDecke])) m.dispose(); for (const m of [this.ring, this.range, this.villages]) if (m) { m.geometry.dispose(); m.material.dispose(); } }
}
