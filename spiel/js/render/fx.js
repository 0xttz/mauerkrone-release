// Effekte: Rauch, Feuer, Staub, Funken, Truemmer, Geschosse, Bodenspuren und Brandlicht.
// Alle Teilchen (hoechstens 6000) liegen in einem Topf und werden mit EINEM Zeichenaufruf gemalt, von hinten nach vorn sortiert.
// Truemmer und Geschosse sind Instanzen echter Modelle, Bodenspuren ein gemeinsames Netz auf dem Gelaende.
import { wurfstein } from './geraet-stein.js';
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, Loop, attribute, uniform, uniformArray, varyingProperty, texture, positionGeometry, positionLocal, positionView, normalView, cameraNear, cameraViewMatrix, cameraWorldMatrix, cameraProjectionMatrix, cameraPosition, positionWorld,
  vec2, vec3, vec4, float, mix, smoothstep, step, clamp as tclamp, max as tmax, min as tmin, dot, normalize, length, exp as texp, pow as tpow, sin as tsin, cos as tcos, sqrt as tsqrt, select, uv, dFdx, dFdy, varying,
} from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial, bumpFrom } from './material.js';
import { U, noiseTex, cloudShadow, shadowWithClouds, skyColor, hazeAt } from './atmos.js';
import { boeAn } from './boe.js';
import { deckFire } from './bridge-fire.js';
import { Brandlicht } from './brandlicht.js';
import { ballen } from './fx-wolken.js';
import { treffer } from './fx-treffer.js';
import { schrittstaub } from './schrittstaub.js';
import { fbm, vnoise, worley } from '../core/noise.js';
import { hash2 } from '../core/rng.js';
import { WATER_Y } from '../data/balance.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const { sin, cos, abs, min, max, sqrt, exp, pow, hypot, PI, floor, round, atan2 } = Math;

// ---------- Teilchenbilder: je Ebene R = Helligkeit (bei Flammen Hitze), GB = Normale, A = Deckung ----------
export const SPR = { PUFF: 0, FLAME: 4, GLOW: 7, STREAK: 8, RING: 9, DROP: 10, LEAF: 11, FEATHER: 12, HEART: 13, NOTE: 14, NOTE2: 15, COIN: 16, PAPER: 17, GLINT: 18, STAR: 19, PLUS: 20, SPLINT: 21, SHARD: 22, BUG: 23, PILLAR: 24, FLASH: 25, WISP: 26, BLOB: 27, RAUCH: 28 };
const NSPR = 32, SS = 128;

// Abstandsfunktionen (negativ = innen)
const cap = (x, y, ax, ay, bx, by, ra, rb = ra) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1); return hypot(x - ax - dx * t, y - ay - dy * t) - (ra + (rb - ra) * t); };
function poly(x, y, p) {
  let d = 1e9, s = 1;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ex = p[j] - p[i], ey = p[j + 1] - p[i + 1], wx = x - p[i], wy = y - p[i + 1], t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t;
    d = min(d, bx * bx + by * by); const a = y >= p[i + 1], b = y < p[j + 1], c = ex * wy > ey * wx; if (a === b && b === c) s = -s;
  }
  return s * sqrt(d);
}
const curve = (x, y, pts, r0, r1) => { let d = 9; const n = pts.length / 2 - 1; for (let i = 0; i < n; i++) d = min(d, cap(x, y, pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], lerp(r0, r1, i / n), lerp(r0, r1, (i + 1) / n))); return d; };
const box2 = (x, y, w, h, r) => { const dx = abs(x) - w + r, dy = abs(y) - h + r; return hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - r; };
export const SDF = { cap, poly, curve, box2 };
// Praegung aus Abstand: [Deckung, Hoehe, Helligkeit], mit dunkler Kontur fuer Lesbarkeit auf Schnee
const solid = (d, bev = 0.2, lum = 1, line = 0) => { const b = clamp(-d / bev, 0, 1); return [smooth(0.02, -0.02, d), bev * 0.8 * sqrt(1 - (1 - b) * (1 - b)), line ? lerp(0.12, lum, smooth(-line + 0.02, -line - 0.03, d)) : lum]; };

const SPRITES = {
  rauch: ballen, // 28 bis 31: quellende Rauchballen, siehe fx-wolken.js
  // 0 und 1: Staubballen, mehrere Kugeln weich verschmolzen. 2 und 3: Rauchschwaden ohne Rand, in Faeden gezogen
  puff(v) {
    if (v > 1) return (x, y) => {
      const wx = x + (fbm(x * 1.7 + v * 5, y * 1.7 + 3, 3, 61) - 0.5) * 0.9, wy = y + (fbm(x * 1.7 + 8, y * 1.7 + v * 6, 3, 67) - 0.5) * 0.9, d = fbm(wx * 2.1 + v * 3 + 5, wy * 3.4 + 5, 4, 71), r = hypot(x, y);
      return [clamp(smooth(1, 0.12, r) * smooth(0.26, 0.72, d + 0.22 * (1 - r)), 0, 1), 0.20 * d + 0.16 * sqrt(max(0, 1 - r * r)), clamp(0.80 + 0.30 * (d - 0.5), 0, 1)];
    };
    const B = [[0, 0, 0.52]], n = 6 + (v & 1); for (let i = 0; i < n; i++) { const a = TAU * (i + 0.5 * hash2(i, v, 5)) / n, r = 0.29 + 0.13 * hash2(i, v, 6), d = 0.86 - r - 0.08 * hash2(i, v, 7); B.push([cos(a) * d, sin(a) * d, r]); }
    for (let i = 0; i < 5; i++) { const a = TAU * (i + 0.8 * hash2(i, v, 8)) / 5; B.push([cos(a) * 0.33, sin(a) * 0.33, 0.27 + 0.1 * hash2(i, v, 9), 0.2]); }
    return (x, y) => {
      const nx = x + (fbm(x * 2.2 + v * 9 + 4, y * 2.2 + 4, 2, 31) - 0.5) * 0.14, ny = y + (fbm(x * 2.2 + 9, y * 2.2 + v * 7 + 3, 2, 47) - 0.5) * 0.14; let s = 0, hm = 0; const k = 15;
      for (const [bx, by, r, z = 0] of B) { const q = r * r - (nx - bx) ** 2 - (ny - by) ** 2; if (q > 0) { const h = sqrt(q) * 0.95 + z * smooth(0, 0.03, q); s += exp(k * h) - 1; hm = max(hm, h); } }
      const h = Math.log(1 + s) / k, f = fbm(x * 5 + v + 7, y * 5 + 7, 2, 77), soft = smooth(0.95, 0.24, hypot(x, y)); return [clamp(smooth(0, 0.52, h) * soft * (0.83 + 0.52 * (f - 0.5)), 0, 1), h * 0.6 + (f - 0.5) * 0.06, clamp(0.7 + 0.32 * h - 1.5 * max(0, h - hm), 0, 1)];
    };
  },
  // Flammenzungen: Hitzefeld aus Tropfenformen, Spitze oben
  flame(v) {
    const L = [[[0, 0.06, 0.66, 1.0, 0.22], [-0.24, 0, 0.42, 0.66, -0.12], [0.26, 0, 0.4, 0.74, 0.18]], [[0.04, 0.02, 0.62, 0.96, -0.26], [0.27, 0, 0.4, 0.6, 0.2]], [[-0.06, 0, 0.5, 1.0, 0.16], [0.18, 0, 0.46, 0.8, -0.2], [-0.28, 0, 0.34, 0.52, -0.1]]][v];
    return (x, y) => { let T = 0; for (const [cx, y0, w, h, sw] of L) { const t = ((y + 0.94) / 1.88 - y0) / h; if (t <= 0 || t >= 1) continue; const ww = w * pow(sin(PI * pow(t, 0.58)), 0.85), c = cx * (1 - 0.5 * t) + sw * t * t; T = max(T, (1 - abs(x - c) / ww) * (1.08 - 0.62 * t)); } return [smooth(0.02, 0.3, T), T * 0.3, clamp(T * 1.12, 0, 1)]; };
  },
  glow: () => (x, y) => { const r = hypot(x, y), q = max(0, 1 - r); return [clamp(0.72 * pow(q, 2.5) + 0.36 * exp(-r * r * 16), 0, 1), 0, 1]; },
  streak: () => (x, y) => { const v = (y + 1) / 2, w = 0.10 + 0.5 * pow(v, 1.4); return [exp(-((x / w) ** 2) * 3) * pow(v, 1.6) * smooth(1, 0.86, y), 0, 0.5 + 0.5 * v]; },
  ring: () => (x, y) => { const r = hypot(x, y), a = atan2(y, x), n = 0.75 + 0.5 * vnoise(cos(a) * 3 + 5, sin(a) * 3 + 5, 3); return [(exp(-(((r - 0.82) / 0.075) ** 2)) + 0.28 * smooth(0.25, 0.8, r) * smooth(0.86, 0.8, r)) * n * smooth(1, 0.95, r), 0, 1]; },
  drop: () => (x, y) => { const d = min(hypot(x, y + 0.35) - 0.42, cap(x, y, 0, -0.35, 0, 0.8, 0.36, 0.03)), s = solid(d, 0.4, 0.8); s[2] = 0.7 + 0.3 * smooth(0.25, 0, hypot(x + 0.13, y + 0.2)); return s; },
  leaf: () => (x, y) => { const v = (y + 0.85) / 1.7, w = v > 0 && v < 1 ? 0.5 * pow(sin(PI * pow(v, 0.75)), 0.8) : 0, c = 0.12 * sin(v * 3), u = abs(x - c), a = v > 0 && v < 1 ? smooth(0, 0.05, w - u) : smooth(0.03, 0, cap(x, y, 0, -0.95, 0, -0.8, 0.02)); return [a, 0.24 - u * 0.55, 0.78 + 0.22 * smooth(0.02, 0.07, u) - 0.16 * smooth(0.08, 0, abs(((v * 6 + u * 4) % 1) - 0.5) - 0.38)]; },
  feather: () => (x, y) => { const c = 0.22 * y * y - 0.1, u = x - c, v = (y + 0.7) / 1.6, w = v > 0 && v < 1 ? 0.27 * pow(sin(PI * pow(v, 0.62)), 0.7) * (1 - 0.35 * smooth(0.6, 0.7, vnoise(v * 14 + (u > 0 ? 9 : 0), 1, 8))) : 0, a = max(w > 0 ? smooth(0, 0.05, w - abs(u)) : 0, smooth(0.02, -0.01, abs(u) - 0.022) * smooth(-0.98, -0.94, y) * smooth(0.8, 0.7, y)); return [a, 0.1 - abs(u) * 0.35, 0.86 + 0.14 * smooth(0.02, 0.06, abs(u)) - 0.12 * smooth(0.3, 0.5, abs(((v * 11 - abs(u) * 5) % 1) - 0.5))]; },
  heart: () => { const p = []; for (let i = 0; i < 40; i++) { const t = TAU * i / 40, c = cos(t); p.push(0.0535 * 16 * sin(t) ** 3, 0.0535 * (13 * c - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) + 0.13); } return (x, y) => solid(poly(x, y, p), 0.36, 1, 0.075); },
  note: () => (x, y) => { const h = hypot((x + 0.22) * 0.86 + (y + 0.52) * 0.3, ((y + 0.52) * 0.95 - (x + 0.22) * 0.3) * 1.3) - 0.37, d = min(h, cap(x, y, 0.09, -0.45, 0.09, 0.78, 0.125), curve(x, y, [0.09, 0.72, 0.24, 0.4, 0.52, 0.22, 0.56, -0.12], 0.18, 0.08)); return solid(d, 0.16, 1, 0.06); },
  note2: () => (x, y) => { const e = (cx, cy) => hypot((x - cx) * 0.9 + (y - cy) * 0.28, ((y - cy) * 0.95 - (x - cx) * 0.28) * 1.3) - 0.3, d = min(e(-0.5, -0.56), e(0.32, -0.4), cap(x, y, -0.28, -0.5, -0.28, 0.54, 0.11), cap(x, y, 0.56, -0.36, 0.56, 0.7, 0.11), cap(x, y, -0.28, 0.52, 0.56, 0.68, 0.17)); return solid(d, 0.15, 1, 0.06); },
  // Muenze mit kleiner Mauerkrone
  coin: () => (x, y) => { const r = hypot(x, y), k = poly(x, y, [-0.42, -0.36, 0.42, -0.36, 0.5, 0.36, 0.28, 0.36, 0.26, 0.14, 0.11, 0.14, 0.11, 0.36, -0.11, 0.36, -0.11, 0.14, -0.26, 0.14, -0.28, 0.36, -0.5, 0.36]), rim = smooth(0.66, 0.72, r); return [smooth(0.93, 0.88, r), 0.09 * rim * smooth(0.93, 0.84, r) + 0.07 * smooth(0.02, -0.04, k), lerp(0.7, 1, max(rim, smooth(0.02, -0.03, k))) * (r > 0.86 ? 0.45 : 1)]; },
  paper: () => (x, y) => solid(box2(x, y, 0.86, 0.5, 0.06), 0.1, 1),
  glint: () => (x, y) => { const q = sqrt(abs(x)) + sqrt(abs(y)), r = hypot(x, y); return [clamp(smooth(1.0, 0.45, q) + exp(-r * r * 22), 0, 1), 0, 1]; },
  star: () => (x, y) => { const p = []; for (let i = 0; i < 10; i++) { const a = PI / 2 + i * PI / 5, r = i % 2 ? 0.42 : 0.92; p.push(cos(a) * r, sin(a) * r); } return solid(poly(x, y, p) - 0.03, 0.34, 1, 0.08); },
  plus: () => (x, y) => solid(min(box2(x, y, 0.26, 0.84, 0.1), box2(x, y, 0.84, 0.26, 0.1)), 0.24, 1, 0.08),
  splint: () => (x, y) => { const s = solid(poly(x, y, [-0.16, -0.92, 0.05, -0.7, 0.2, -0.86, 0.24, 0.1, 0.1, 0.94, -0.06, 0.52, -0.2, 0.7]), 0.14, 1); s[2] = 0.72 + 0.28 * vnoise(x * 26, y * 3, 12); return s; },
  shard: () => (x, y) => {
    const d = poly(x, y, [-0.62, -0.5, 0.1, -0.78, 0.74, -0.3, 0.6, 0.44, -0.04, 0.8, -0.72, 0.3]);
    const h = min(-d * 1.6, 0.4 - x * 0.35, 0.46 + x * 0.8 + y * 0.19, 0.55 - y * 0.72);
    return [smooth(0.02, -0.02, d), max(0, h), 0.69 + 0.22 * vnoise(x * 5, y * 5, 14)];
  },
  bug: () => (x, y) => { const b = hypot(x * 1.7, y) - 0.42, w = min(hypot((x - 0.45) * 0.9 + y * 0.35, (y - 0.12) * 1.9) - 0.4, hypot((x + 0.45) * 0.9 - y * 0.35, (y - 0.12) * 1.9) - 0.4); return [max(smooth(0.05, -0.05, b), 0.35 * smooth(0.05, -0.08, w)), 0, b < 0 ? 0.3 : 1]; },
  pillar: () => (x, y) => [exp(-((x / 0.42) ** 2) * 2) * smooth(-1, -0.86, y) * pow(clamp((1 - y) / 2, 0, 1), 1.3) * (0.7 + 0.5 * vnoise(x * 8 + 3, 2, 5)) * smooth(1, 0.8, abs(x)), 0, 1],
  flash: () => (x, y) => { const r = hypot(x, y), a = atan2(y, x), k = vnoise(cos(a) * 5 + 9, sin(a) * 5 + 9, 21); return [clamp(exp(-r * 4.6) * 1.5 + pow(k, 3) * 2.6 * exp(-r * 2.6) * smooth(1, 0.5, r), 0, 1) * smooth(1, 0.8, r), 0, 1]; },
  // duenner Kringel fuer Weihrauch und Fackeln
  wisp: () => (x, y) => { const c = 0.32 * sin(y * 3.6 + 0.4) * smooth(-1, 0.1, y), w = 0.10 + 0.13 * (y + 1), e = exp(-(((x - c) / w) ** 2) * 1.6); return [e * smooth(-1, -0.7, y) * smooth(1, 0.35, y) * (0.7 + 0.5 * fbm(x * 4 + 2, y * 4, 3, 5)), e * 0.14, 0.95]; },
  blob: () => (x, y) => { const r = hypot(x, y) * (1 + 0.3 * (fbm(x * 2 + 4, y * 2 + 4, 2, 9) - 0.5)), s = solid(r - 0.78, 0.6, 0.62); s[2] = 0.55 + 0.45 * smooth(0.2, 0.04, hypot(x + 0.24, y - 0.28)); return s; },
};
function makeSprites() {
  const data = new Uint8Array(SS * SS * 4 * NSPR), H = new Float32Array(SS * SS), W = new Float32Array(SS * SS), glatt = () => { for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) { let s = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) s += H[clamp(y + j, 0, SS - 1) * SS + clamp(x + i, 0, SS - 1)]; W[y * SS + x] = s / 9; } H.set(W); }, put = (l, fn) => {
    const o0 = l * SS * SS * 4;
    for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) { const i = y * SS + x, r = fn((x + 0.5) / SS * 2 - 1, (y + 0.5) / SS * 2 - 1), o = o0 + i * 4, rim = x < 1 || y < 1 || x > SS - 2 || y > SS - 2 ? 0 : 1; H[i] = r[1]; data[o] = clamp(r[2], 0, 1) * 255; data[o + 3] = clamp(r[0], 0, 1) * 255 * rim; }
    if (l >= SPR.RAUCH) for (let i = 0; i < 4; i++) glatt(); // weiche Mulden statt harter Kugelränder
    for (let y = 0; y < SS; y++) for (let x = 0; x < SS; x++) { const i = y * SS + x, k = SS / 4, dx = (H[y * SS + min(SS - 1, x + 1)] - H[y * SS + max(0, x - 1)]) * k, dy = (H[min(SS - 1, y + 1) * SS + x] - H[max(0, y - 1) * SS + x]) * k, n = 1 / hypot(dx, dy, 1), o = o0 + i * 4; data[o + 1] = 127.5 - dx * n * 127; data[o + 2] = 127.5 - dy * n * 127; }
  };
  for (const k in SPR) { const f = SPRITES[k.toLowerCase()], n = k === 'PUFF' || k === 'RAUCH' ? 4 : k === 'FLAME' ? 3 : 1; for (let v = 0; v < n; v++) put(SPR[k] + v, f(v)); }
  const t = new THREE.DataArrayTexture(data, SS, SS, NSPR); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
let _spr = null; export const spriteTex = () => (_spr ||= makeSprites());

// ---------- Gemeinsame Shader-Bausteine ----------
// Bildposition behalten, aber die Tiefe um b Einheiten zur Kamera ziehen: verhindert Flimmern am Boden und harte Schnittkanten in Waenden
export const pull = (v, b) => { const p = cameraProjectionMatrix.mul(vec4(v, 1)), q = cameraProjectionMatrix.mul(vec4(v.mul(float(1).sub(tmin(float(b), length(v).mul(0.4)).div(length(v)))), 1)); return vec4(p.xy, q.z.div(q.w).mul(p.w), p.w); };

// Fade the entire billboard before the depth bias can push it through the near plane.
export const particleFade = (depth, radius) => smoothstep(tmax(0.18, radius.mul(0.9)), tmax(2.6, radius.mul(4.5)), depth.sub(cameraNear));

const NL = 6; // Brandlichter
const uni = () => ({ t: uniform(0), px: uniform(0.001), sun: uniform(new THREE.Vector3(1, 1, 1)), sky: uniform(new THREE.Vector3(0.4, 0.4, 0.4)), gnd: uniform(new THREE.Vector3(0.2, 0.2, 0.2)), sunV: uniform(new THREE.Vector3(0, 1, 0)), upV: uniform(new THREE.Vector3(0, 1, 0)), lp: uniformArray(Array.from({ length: NL }, () => new THREE.Vector4(0, -99, 0, 1)), 'vec4'), lc: uniformArray(Array.from({ length: NL }, () => new THREE.Vector4()), 'vec4') });

// Ein Material fuer alle Teilchen. Ausgabe vormultipliziert: rgb kommt dazu, a deckt ab (a = 0 -> rein leuchtend)
function makeParticleMaterial(u) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  m.lights = false;
  const iP = attribute('iP', 'vec4'), iD = attribute('iD', 'vec4'), iX = attribute('iX', 'vec2'), iC = attribute('iC', 'vec4'), iM = attribute('iM', 'vec4'), iN = attribute('iN', 'vec4'), q = select(iD.w.equal(0), positionGeometry.xy, uv());
  const vU = varyingProperty('vec3', 'fxU'), vC = varyingProperty('vec4', 'fxC'), vM = varyingProperty('vec4', 'fxM'), vN = varyingProperty('vec4', 'fxN'), vL = varyingProperty('vec4', 'fxL'), vS = varyingProperty('vec4', 'fxS'), vF = varyingProperty('vec4', 'fxF');
  m.vertexNode = Fn(() => {
    const c = cameraViewMatrix.mul(vec4(iP.xyz, 1)).xyz.toVar(), dist = tmax(c.z.negate(), 0.1).toVar(), size = tmax(iP.w, u.px.mul(dist).mul(0.8)).toVar();
    const ca = tcos(iD.x), sa = tsin(iD.x), qx = q.x.mul(iD.y);                                                                            // frei gedreht / taumelnd
    const ax = cameraViewMatrix.mul(vec4(iD.xyz, 0)).xyz.toVar(), pr = ax.xy.sub(c.xy.mul(ax.z.negate().div(dist))).toVar(), pl = tmax(length(pr), 1e-4), dr = pr.div(pl).toVar(), anch = step(50, iD.w), along = dr.mul(q.y.add(anch)).mul(size.mul(iD.w.sub(anch.mul(100)).mul(pl).add(1))).add(vec2(dr.y, dr.x.negate()).mul(q.x).mul(size)); // gestreckt entlang einer Achse
    const flat = cameraViewMatrix.mul(vec4(ca.mul(q.x).sub(sa.mul(q.y)), 0, sa.mul(q.x).add(ca.mul(q.y)), 0)).xyz.mul(size);              // liegt waagrecht
    const off = select(iD.w.greaterThan(0), vec3(along, 0), select(iD.w.lessThan(0), flat, vec3(ca.mul(qx).sub(sa.mul(q.y)), sa.mul(qx).add(ca.mul(q.y)), 0).mul(size))).toVar(), up = select(iD.w.greaterThan(0), dr, vec2(sa.negate(), ca));
    vU.assign(vec3(q.mul(0.5).add(0.5), iP.w)); vC.assign(vec4(iC.xyz.mul(iC.xyz), iC.w.mul(tclamp(iP.w.div(size), 0.25, 1)).mul(particleFade(dist, size)))); vM.assign(iM); vN.assign(vec4(iN.xyz, select(iD.w.equal(0), iD.z, 1)));
    vS.assign(vec4(up, iP.y.add(cameraWorldMatrix.mul(vec4(off, 0)).y).sub(iX.x), iX.y));
    const l = vec3(0).toVar(); Loop(NL, ({ i }) => { const L = u.lp.element(i), d = L.xyz.sub(iP.xyz), dd = dot(d, d), k = tmax(float(1).sub(dd.div(L.w.mul(L.w))), 0); l.addAssign(u.lc.element(i).xyz.mul(k.mul(k)).div(dd.add(u.lc.element(i).w).add(0.7))); });
    // Keep haze color and opacity separate for premultiplied particles.
    vL.assign(vec4(l, cloudShadow(iP.xyz))); vF.assign(hazeAt(iP.xyz));
    return pull(c.add(off), iN.w.mul(2.55).mul(size));
  })();
  m.colorNode = Fn(() => {
    const lay = vM.x.mul(255).add(0.5).floor().toVar(), er = vM.w, cov = float(1).sub(vM.z), a = float(0).toVar(), rgb = vec3(0).toVar();
    const nz = texture(noiseTex, vec2(vS.w.mul(7.3).add(vU.x.mul(0.20)), vS.w.mul(3.1).add(vU.y.mul(0.17)).sub(u.t.mul(0.42)))).rg.sub(0.5).toVar(), t = texture(spriteTex(), vU.xy).depth(lay.toInt()).toVar(); // Bildzugriffe mit Ableitung stehen vor der Verzweigung
    If(lay.greaterThan(3.5).and(lay.lessThan(6.5)), () => {
      // Flammen. Zungen: durchlaufendes Rauschen verbiegt das Bild. Koerper (Ebene 6): Huelle, unten breit und oben spitz, plus aufsteigendes Rauschen, reisst oben in Zungen auf
      const T = float(0).toVar(), by = vU.y;
      If(lay.lessThan(5.5), () => { const f = texture(spriteTex(), vU.xy.add(vec2(nz.x.mul(0.95), nz.y.mul(0.38)).mul(by.mul(0.9).add(0.12)))).depth(lay.toInt()).level(0); T.assign(f.r.sub(er.mul(0.9)).sub(by.mul(0.12))); a.assign(smoothstep(0, 0.06, f.a).mul(smoothstep(0.02, 0.3, by))); }).Else(() => {
        const x0 = vU.x.mul(2).sub(1), bf = vU.z.mul(0.24).add(0.19), nb = texture(noiseTex, vec2(x0.mul(bf).add(vS.w.mul(5.7)), by.mul(bf.mul(0.9)).sub(u.t.mul(0.36)).add(vS.w.mul(3.3)))).level(1).r, nc = texture(noiseTex, vec2(x0.mul(bf.mul(0.62)).add(vS.w.mul(9.1)), by.mul(bf.mul(0.5)).sub(u.t.mul(0.21)))).level(1).g;
        const bx = x0.add(nc.sub(0.5).mul(by).mul(1.5)).add(nb.sub(0.5).mul(by).mul(0.7)).toVar(), env = float(1.04).sub(tpow(bx.abs(), 1.6).mul(by.mul(2.1).add(1.1))).sub(by.mul(0.86)), rim = smoothstep(1.0, 0.8, by).mul(smoothstep(1.0, 0.82, x0.abs()));
        T.assign(env.mul(0.95).add(nb.sub(0.5).mul(by.mul(2.5).add(0.5))).add(nc.sub(0.5).mul(by.mul(1.3).add(0.5))).sub(float(1).sub(rim).mul(0.9))); a.assign(smoothstep(0, 0.17, by.sub(bx.mul(bx).mul(0.12))));
      });
      a.mulAssign(smoothstep(0.0, 0.2, T).mul(smoothstep(0.01, 0.12, tmin(vU.x, vU.x.oneMinus()))).mul(smoothstep(0, 0.14, by.oneMinus())));
      // Heißer Kern unten, orange Zungen, dunkelrote Spitzen. Nachts gedämpft, sonst überstrahlt der Kern den ganzen Hof
      const H = T.sub(by.mul(0.26)).toVar(); rgb.assign(mix(mix(vec3(0.20, 0.008, 0), vec3(0.98, 0.115, 0), smoothstep(-0.12, 0.24, H)), mix(vec3(2.3, 0.60, 0.012), vec3(4.4, 2.2, 0.26), smoothstep(0.62, 1.02, H)), smoothstep(0.22, 0.66, H)).mul(mix(1, 0.62, U.night)).mul(vC.xyz));
    }).Else(() => {
      const rauch = step(27.5, lay).toVar(), nx = t.g.mul(2).sub(1), ny = t.b.mul(2).sub(1), n = vec3(vec2(vS.y, vS.x.negate()).mul(nx).add(vS.xy.mul(ny)), tsqrt(tmax(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), 0))).toVar(), up = dot(n, u.upV).mul(0.5).add(0.5).toVar();
      // Rauch: harte Sonnenseite, dunkle Rückseite. vN.w sagt, ob der Ballen auf der Sonnenseite der Säule steht. Im Gegenlicht leuchtet der dünne Rand
      const ndl = dot(n, u.sunV), wand = mix(tclamp(ndl.mul(0.62).add(0.42), 0, 1), tpow(tclamp(ndl.mul(0.80).add(0.30), 0, 1), 1.3).mul(1.25).mul(vN.w).add(tpow(tmax(u.sunV.z.negate(), 0), 3).mul(t.a.oneMinus()).mul(0.7)), rauch).toVar();
      const L = u.sun.mul(wand.mul(vL.w)).add(mix(u.gnd, u.sky, up)).add(vL.xyz.mul(mix(0.32, up.oneMinus().mul(1.3).add(0.25), rauch))), heat = vN.x.mul(4), nest = smoothstep(0, 0.5, heat.mul(0.8).add(nz.x.mul(1.6)).add(t.r.sub(0.8).mul(0.8)).sub(0.2)).mul(1.15).add(0.2); // Sonne umfliesst die Wolke, Himmel von oben, Boden von unten, Feuer ringsum
      // Erosion may only remove coverage. Negative noise used to reveal the square corners.
      a.assign(tclamp(t.a.mul(mix(float(1), smoothstep(1.0, 0.2, length(vU.xy.mul(2).sub(1))), tmin(er.mul(1.9), 1))).sub(er.mul(tmax(0, nz.x.mul(1.7).add(0.5)))).div(float(1).sub(er.mul(0.6))), 0, 1));
      const gloss = step(26.5, lay).mul(step(lay, 27.5)).mul(0.3).add(step(15.5, lay).mul(step(lay, 16.5))), spec = tpow(tmax(dot(n, normalize(u.sunV.add(vec3(0, 0, 1)))), 0), 22).mul(vL.w).mul(gloss); // Muenze und Pech glaenzen
      rgb.assign(vC.xyz.mul(t.r).mul(L.mul(vM.y).add(vN.y.mul(8))).add(mix(vec3(1.15, 0.24, 0.0), vec3(2.8, 1.25, 0.12), tclamp(heat.mul(0.8).sub(0.4), 0, 1)).mul(heat).mul(nest).mul(t.r.mul(t.r).mul(t.r).mul(1.25)).mul(float(1.2).sub(up.mul(0.8)))).add(u.sun.mul(spec.mul(1.1))).add(u.sky.mul(gloss.mul(tpow(up, 6)).mul(0.25))));
    });
    a.mulAssign(vC.w.mul(smoothstep(-0.02, tmax(vN.z.mul(2), 0.001), vS.z)));                                                              // weicher Bodenansatz
    return vec4(mix(rgb, vF.xyz.mul(cov), vF.w).mul(a), a.mul(cov));
  })();
  return m;
}

// ---------- Teilchensorten ----------
// tex/n Bild und Zahl der Varianten; face 0 frei, 1 gestreckt nach Flugrichtung, 2 aufrecht, 3 liegend, 4 taumelnd; lit Aussenlicht, glow Eigenlicht, add 0 deckend .. 1 leuchtend, ero Zerfransen im Alter;
// drag Luftwiderstand, g Schwere, wind/turb Einfluss; soft Bodenansatz, bias Tiefenversatz in Groessen; fin/fout Ein- und Ausblenden (Anteil der Lebenszeit); hit am Boden: 0 egal, 1 weg, 2 springt, 3 bleibt liegen; vis 1: auf hellem Schnee decken statt leuchten
const D0 = { tex: 0, n: 1, face: 0, str: 0, lit: 1, glow: 0, add: 0, ero: 0, drag: 0.5, g: 0, wind: 0, turb: 0, soft: 0.02, bias: 0.6, vis: 0, foot: 0, fin: 0.1, fout: 0.6, hit: 0, path: 0, aus: 0, k: 0 };
const SORTS = {
  smoke: { tex: SPR.RAUCH, n: 4, ero: 0.62, drag: 0.55, wind: 1.0, turb: 0.34, soft: 0.3, bias: 0.8, fin: 0.05, fout: 0.30 },
  soot: { tex: SPR.RAUCH, n: 4, ero: 0.60, drag: 0.5, wind: 0.95, turb: 0.42, soft: 0.25, bias: 0.7, fin: 0.05, fout: 0.40, aus: 0.35 },
  blast: { tex: SPR.RAUCH, n: 4, ero: 0.55, drag: 3.4, wind: 0.9, turb: 0.5, soft: 0.25, bias: 0.7, fin: 0.02, fout: 0.3 },
  dust: { tex: SPR.RAUCH, n: 4, ero: 0.48, drag: 2.0, wind: 0.4, turb: 0.2, soft: 0.35, bias: 0.58, fin: 0.05, fout: 0.2 },
  steam: { tex: SPR.PUFF + 2, n: 2, ero: 0.75, drag: 1.0, wind: 0.8, turb: 0.35, soft: 0.2, bias: 0.8, fin: 0.16, fout: 0.25 },
  haze: { tex: SPR.GLOW, drag: 0.8, wind: 0.5, turb: 0.3, soft: 0.2, bias: 0.8, fin: 0.3, fout: 0.4 },
  wisp: { tex: SPR.WISP, face: 2, str: 0.9, drag: 0.7, wind: 0.55, turb: 0.35, bias: 1, fin: 0.25, fout: 0.35 },
  flame: { tex: SPR.FLAME, n: 2, face: 2, foot: 1, str: 0.75, lit: 0, add: 0.09, ero: 0.75, drag: 1.4, wind: 0.35, turb: 0.5, soft: 0, bias: 0.5, fin: 0.1, fout: 0.35 },
  sheet: { tex: SPR.FLAME + 2, face: 2, foot: 1, str: 0.55, lit: 0, add: 0.04, soft: 0, bias: 0.35, fin: 0, fout: 0.3 },
  comet: { tex: SPR.FLAME + 2, face: 1, foot: 1, lit: 0, add: 0.12, soft: 0, bias: 0.5, fin: 0, fout: 0.3 },
  glow: { tex: SPR.GLOW, lit: 0, glow: 1, add: 1, soft: 0.3, bias: 1, fin: 0, fout: 0.3 },
  flash: { tex: SPR.FLASH, vis: 1, lit: 0, glow: 3, add: 1, bias: 1.2, fin: 0, fout: 0.2 },
  pillar: { tex: SPR.PILLAR, vis: 1, face: 2, foot: 1, str: 2.6, lit: 0, glow: 1, add: 0.8, bias: 0.3, fin: 0.2, fout: 0.4 },
  spark: { tex: SPR.STREAK, vis: 1, face: 1, str: 0.045, lit: 0, glow: 3.4, add: 0.85, drag: 0.9, g: -6.5, wind: 0.3, bias: 2, fin: 0, fout: 0.55, hit: 2 },
  ember: { tex: SPR.GLOW, vis: 1, lit: 0, glow: 3, add: 0.7, drag: 1.1, wind: 1.1, turb: 3.6, bias: 2, fin: 0.05, fout: 0.5 },
  trail: { tex: SPR.STREAK, face: 1, str: 1, lit: 0.8, glow: 0.12, add: 0.1, bias: 0.5, fin: 0, fout: 0.1 },
  blaze: { tex: SPR.STREAK, face: 1, str: 1, lit: 0, glow: 2.2, add: 1, bias: 0.5, fin: 0, fout: 0 },
  drop: { tex: SPR.DROP, face: 1, str: 0.05, glow: 0.05, drag: 0.2, g: -9, bias: 1, fin: 0, fout: 0.85, hit: 1 },
  ooze: { tex: SPR.BLOB, face: 1, str: 0.075, drag: 0.1, g: -9, bias: 1, fin: 0, fout: 0.9, hit: 1 },
  ring: { tex: SPR.RING, face: 3, drag: 0, soft: 0, bias: 0.05, fin: 0.05, fout: 0.15 },
  aura: { tex: SPR.RING, vis: 1, face: 3, lit: 0, glow: 1, add: 0.6, soft: 0, bias: 0.08, fin: 0.1, fout: 0.3 },
  leaf: { tex: SPR.LEAF, face: 4, drag: 1.6, wind: 0.8, turb: 3.2, bias: 1, fin: 0, fout: 0.8, hit: 3 },
  feather: { tex: SPR.FEATHER, face: 4, drag: 2.2, wind: 0.8, turb: 2.6, bias: 1, fin: 0, fout: 0.75, hit: 3 },
  paper: { tex: SPR.PAPER, face: 4, glow: 0.12, drag: 1.9, wind: 0.6, turb: 3, bias: 1.5, fin: 0, fout: 0.85, hit: 3 },
  coin: { tex: SPR.COIN, face: 4, glow: 0.22, drag: 0.2, g: -8.5, bias: 1.5, fin: 0, fout: 0.8, hit: 2 },
  sym: { tex: SPR.HEART, lit: 0.45, glow: 0.42, drag: 1.2, wind: 0.2, turb: 1.1, bias: 3, fin: 0.12, fout: 0.65 },
  glint: { tex: SPR.GLINT, vis: 1, lit: 0, glow: 2, add: 0.8, drag: 1, turb: 0.4, bias: 3, fin: 0.3, fout: 0.4 },
  chip: { tex: SPR.SPLINT, face: 4, drag: 0.5, g: -9, bias: 1, fin: 0, fout: 0.8, hit: 2 },
  shard: { tex: SPR.SHARD, face: 4, drag: 0.4, g: -9, bias: 1, fin: 0, fout: 0.8, hit: 2 },
  flake: { tex: SPR.GLOW, glow: 0.05, drag: 1.6, g: -2.2, wind: 0.6, turb: 1.4, bias: 1, fin: 0, fout: 0.6, hit: 1 },
  tritt: { tex: SPR.RAUCH, n: 4, ero: 0.70, drag: 1.3, wind: 0.5, turb: 0.2, soft: 0.35, bias: 0.6, fin: 0.10, fout: 0.25 }, // Staub unter Füßen und Hufen (schrittstaub.js)
  // Einschläge (js/render/sturm-treffer.js): Kalkblitz, gerichteter Staubstrahl, hängender Schleier, Erdfontäne, liegende Erdklumpen, Wassersäule, Schattenfleck unter einem Geschoss
  kalk: { tex: SPR.FLASH, lit: 0.9, glow: 1.5, add: 0.3, bias: 2.5, fin: 0, fout: 0.3 },
  strahl: { tex: SPR.RAUCH, n: 4, ero: 0.55, drag: 4.2, wind: 0.35, glow: 0.05, turb: 0.15, soft: 0.2, bias: 0.8, fin: 0, fout: 0.2 },
  schleier: { tex: SPR.RAUCH, n: 4, ero: 0.85, drag: 1.5, wind: 0.6, turb: 0.25, soft: 0.4, bias: 0.9, fin: 0.16, fout: 0.3 },
  erde: { tex: SPR.PUFF, n: 4, ero: 0.35, drag: 0.35, g: -9, soft: 0.12, bias: 0.8, fin: 0, fout: 0.45 },
  spritzer: { tex: SPR.STREAK, face: 1, str: 0.09, drag: 0.2, g: -9.4, soft: 0.05, bias: 0.8, fin: 0, fout: 0.6 },
  klumpen: { tex: SPR.SHARD, face: 4, drag: 0.15, g: -9.5, bias: 1, fin: 0, fout: 0.92, hit: 3 },
  gischt: { tex: SPR.PUFF, n: 4, face: 1, str: 0.075, ero: 0.5, drag: 0.4, g: -7.5, wind: 0.2, glow: 0.08, soft: 0.15, bias: 0.8, fin: 0, fout: 0.4 },
  // Pechguss: matter Schwall und Fäden ohne Glanzlicht, sonst sieht der Guss wie ein Zopf aus
  schwall: { tex: SPR.PUFF, n: 4, face: 1, str: 0.06, ero: 0.3, drag: 0.1, g: -9, bias: 1, fin: 0, fout: 0.92, hit: 1 },
  faden: { tex: SPR.STREAK, face: 1, str: 0.13, drag: 0.1, g: -9, bias: 1, fin: 0, fout: 0.92, hit: 1 },
  schatten: { tex: SPR.GLOW, face: 3, lit: 0, drag: 0, soft: 0, bias: 0.5, fin: 0, fout: 1 },
  fly: { tex: SPR.BUG, lit: 0.7, glow: 0.01, bias: 3, fin: 0.05, fout: 0.95, path: 1 },
};
const T = {}, SL = Object.keys(SORTS).map((k, i) => { T[k] = i; return { ...D0, ...SORTS[k] }; });
// Felder eines Teilchens im gemeinsamen Float-Feld
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, S0 = 8, S1 = 9, ROT = 10, SPIN = 11, R = 12, G = 13, B = 14, A = 15, SEED = 16, GY = 17, HEAT = 18, PH = 19, KIND = 20, TEX = 21, RISE = 22, GLOW = 23, SEITE = 24, ST = 25; // SEITE: 0,3 Schattenseite der Rauchsäule bis 1,1 Sonnenseite


// Zufall: schnell, wiederholbar
let _s = 90210; const rnd = () => { _s ^= _s << 13; _s ^= _s >>> 17; _s ^= _s << 5; return (_s >>> 0) / 4294967296; }, rs = a => (rnd() * 2 - 1) * a, rr = (a, b) => a + (b - a) * rnd(), pick = a => a[(rnd() * a.length) | 0];
export const seedFx = s => { _s = (s | 0) || 1; };
const C = {
  house: lin('#b9b5ad'), pale: lin('#efece5'), soot: lin('#3d3733'), sootL: lin('#6f665d'), forge: lin('#857a6f'), dust: lin('#d2bd97'), earth: lin('#a98d64'), stone: lin('#d3cbbb'), wood: lin('#c09a66'), steam: lin('#f5f8fa'), snow: lin('#f1f6fc'), rime: lin('#c9d5e6'), winter: lin('#8f97a3'),
  water: lin('#d5eaf4'), foam: lin('#f3fafc'), white: [1, 1, 1], spark: lin('#ffb545'), ember: lin('#ff8a2e'), gold: lin('#ffcb45'), red: lin('#e8384f'), note: lin('#ffe9b0'), herb: lin('#7fdc5a'), oil: lin('#2c1f16'), blood: lin('#6e1512'), stench: lin('#9aa05a'), incense: lin('#d9d6ea'), fly: lin('#191713'), bee: lin('#c98a1e'), burn: [1.0, 0.44, 0.12],
  waterS: lin('#5f9cc0'), foamS: lin('#8fbdd6'), noteS: lin('#c9780e'), paleS: lin('#a39b90'), herbS: lin('#1f9a16'), goldS: lin('#e78a00'), sparkS: lin('#e0500a'), trailS: lin('#5f6b7a'), stoneS: lin('#b3a892'), dustS: lin('#b5a286'), // vor Schnee
};
const PAPERS = ['#e8413c', '#f3b52e', '#3f8fe0', '#4fb56a', '#f2efe6', '#c25fd0'].map(lin), LEAVES = ['#86b53e', '#a9cc52', '#5f8f2f', '#d2bd48'].map(lin), LEAVES_A = ['#c9782b', '#d9a236', '#a9502a', '#8f8a3a'].map(lin), ROCKS = ['#b5a78c', '#a09279', '#8a7e6a', '#c0aa84'].map(lin), WOODS = ['#ffffff', '#d8c3a4', '#b79c7c'].map(lin);

// ---------- Dauerquellen: j = Duesen [Rate je Sekunde, Lebensdauer, Funktion], each = je Bild, L = Lichtstaerke ----------
const flame = (f, x, y, z, s, wx = 1) => { const a = rnd() * TAU, r = sqrt(rnd()) * 0.34 * s * wx, k = 1 - r / (0.5 * s * wx + 0.01) * 0.5, z0 = rr(0.24, 0.4) * s * (0.6 + 0.5 * k), o = f.p(T.flame, x + cos(a) * r, y + rnd() * 0.05 * s, z + sin(a) * r, rs(0.12) * s, rr(0.38, 0.85) * s, rs(0.12) * s, rr(0.42, 0.8) * (0.8 + 0.2 * sqrt(s)), z0 * 0.8, z0 * 0.62, C.white, 0.95); f.F[o + RISE] = rr(1.35, 2.3) * s * k; return o; };
const klein = s => 1 - smooth(0.55, 1.35, s); // Feuerkorb und Herd rauchen dünn und hell, erst ein Hausbrand qualmt schwarz. Sonst steht über der Wiese ein brauner Fleck
// Niedrige Flamme, die nie höher steigt als h: unter einem Kessel oder in einem Schürloch
const zunge = (f, x, y, z, h) => { const z0 = rr(0.42, 0.62) * h, L = rr(0.26, 0.48), v = 0.5 * h / L, o = f.p(T.flame, x, y + 0.3 * z0, z, rs(0.05) * h, v, rs(0.05) * h, L, z0, z0 * 0.7, C.white, 0.95); f.F[o + RISE] = v; return o; };
const soot = (f, x, y, z, s, c = C.soot, a = 0.92) => { const w = rnd() * TAU, r = sqrt(rnd()), o = f.p(T.soot, x + cos(w) * r * 0.26 * s, y + rr(0.55, 1.0) * s, z + sin(w) * r * 0.26 * s, cos(w) * r * 0.34, rr(1.3, 2.0) * sqrt(s), sin(w) * r * 0.34, rr(4.8, 7.6) + 0.5 * s, (0.25 + 0.10 * rnd()) * s + 0.06, (0.82 + 0.48 * rnd()) * s + 0.48, c, a); f.F[o + RISE] = rr(1.1, 1.6) * (0.7 + 0.35 * s); f.F[o + HEAT] = 0.9; f.F[o + SEITE] = f.seite(w, r); return o; };
const spark = (f, x, y, z, v, c = C.spark, s = 0.035) => { const k = s * (1 + 0.9 * f.hell); return f.p(T.spark, x, y, z, rs(v), rr(0.5, 1.2) * v, rs(v), rr(0.35, 0.9), k, k * 0.5, f.dunkel(c, C.sparkS), 1); };
const ember = (f, x, y, z, s) => { const o = f.p(T.ember, x + rs(0.32 * s), y + rr(0.3, 1.0) * s, z + rs(0.32 * s), rs(0.7), rr(1.4, 3.0) * sqrt(s), rs(0.7), rr(1.2, 3.2), 0.040 + 0.014 * s, 0.018, C.ember, 1); f.F[o + RISE] = rr(0.9, 2.1) * sqrt(s); return o; };
const sheet = (f, x, y, z, s, sd, fl, k = 1) => { const b = s * 0.56 + 0.03; for (let i = 0; i < 2; i++) { const g = i ? 0.74 : 1, o = f.p(T.sheet, x + (i ? 0.06 : -0.05) * s, y, z + (i ? 0.05 : -0.05) * s, f.wx * 0.5, 0, f.wz * 0.5, 0, b * g * (0.94 + 0.1 * fl), b, i ? [1, 1, 1] : [0.94, 0.72, 0.6], k); f.F[o + SEED] = (sd * 0.61 + i * 0.37) % 1; } };
const halo = (f, x, y, z, s, k, c = C.burn) => { const o = f.p(T.glow, x, y, z, 0, 0, 0, 0, s, s, c, 1); f.F[o + GLOW] = k * (0.7 + 0.35 * U.night.value); };
// Einzelne Arbeitskontakte im vorhandenen Partikelpuffer. Die Esse selbst ist
// eine Dauerquelle und würde bei jedem Schlag Feuer und Rauch nachziehen.
const mehl = lin('#fff8e4');
function werkstoss(f, { werk, x, y, z }) {
  if (werk === 'smith') {
    const k = 0.026 * (1 + 0.9 * f.hell);
    f.p(T.flash, x, y, z, 0, 0, 0, 0.1, 0.12, 0.04, C.spark, 0.68);
    for (let i = 0; i < 6; i++) {
      const a = i * PI / 3 + rs(0.35), v = rr(0.6, 1.65);
      f.p(T.spark, x, y, z, cos(a) * v, rr(0.6, 1.7), sin(a) * v, rr(0.22, 0.42), k, k * 0.4, f.dunkel(C.spark, C.sparkS), 1);
    }
  } else if (werk === 'armourer') {
    // Kalte Niete auf der Brustplatte, nur ein kurzes Aufblitzen des Metalls.
    f.p(T.flash, x, y, z, 0, 0, 0, 0.15, 0.1, 0.06, C.white, 0.28);
  } else {
    const s = werk === 'mill' ? 0.94 : 0.62;
    for (let i = 0; i < 4; i++) f.p(T.dust, x + rs(0.055), y + 0.015, z + rs(0.055), rs(0.46) * s, rr(0.28, 0.61) * s, rs(0.46) * s,
      rr(0.56, 0.94) * s, 0.065, rr(0.25, 0.32) * s, mehl, 0.43 * s);
  }
}
// Beim Segen zieht ein schmaler Faden aus der Schale. Das stärkere
// Weihrauchzeichen für den abgeschlossenen Hausbesuch bleibt getrennt.
const SCHALENRAUCH = { j: [
  [() => 2.7, 2.4, (f, e) => {
    const o = f.p(T.wisp, e.x + rs(0.012), e.y + 0.09, e.z + rs(0.012), 0, 0.17, 0, rr(2, 2.8), 0.032, 0.14, C.incense, 0.26);
    f.F[o + RISE] = rr(0.22, 0.3);
  }],
  [() => 1.2, 1.7, (f, e) => {
    const o = f.p(T.dust, e.x, e.y + 0.09, e.z, rs(0.02), 0.16, rs(0.02), rr(1.4, 2), 0.03, 0.17, C.incense, 0.21);
    f.F[o + RISE] = 0.2;
  }],
] };
const EMIT = {
  // traeger Hausrauch
  chimney: { j: [[s => 2.25 + 0.4 * s, 7.4, (f, e, s) => { const w = rnd() * TAU, r = 0.06 * s, puls = 0.78 + 0.34 * sin(f.t * 1.3 + e.sd * 30), zug = clamp(hypot(f.wx, f.wz) / 3.2 - 0.45, 0, 1), o = f.p(T.smoke, e.x + cos(w) * r, e.y + 0.04, e.z + sin(w) * r, cos(w) * 0.12, rr(0.85, 1.15), sin(w) * 0.12, rr(5.4, 8.6) * (1 - 0.45 * zug), (0.15 + 0.16 * zug) * s, rr(0.95, 1.6) * s * (1 + 0.45 * zug), mixc(e.c || (e.dark ? C.sootL : C.house), C.winter, U.snow.value * (e.dark ? 0.3 : 0.75)), (e.dark ? 0.76 : 0.70) * puls * (1 - 0.38 * zug)); f.F[o + RISE] = rr(0.40, 0.62); f.F[o + SEITE] = f.seite(w, 1); }]] },
  forge: { L: s => 6 * s, j: [[s => 2.6, 4.2, (f, e, s) => { const o = f.p(T.soot, e.x + rs(0.08) * s, e.y + 0.1, e.z + rs(0.08) * s, rs(0.1), rr(0.9, 1.3), rs(0.1), rr(3, 4.6), 0.17 * s, rr(0.7, 1.0) * s, C.forge, 0.5); f.F[o + RISE] = rr(0.5, 0.75); f.F[o + HEAT] = 0.5; }], [s => 5, 0.6, (f, e, s) => { if (sin(f.t * 1.9 + e.sd * 20) > 0.1) { const o = spark(f, e.x + rs(0.1) * s, e.y + 0.08, e.z + rs(0.1) * s, 1.3); f.F[o + VY] += 1.2; } }], [s => 7, 0.5, (f, e, s) => flame(f, e.x, e.y - 0.05, e.z, 0.3 * s)]], each: (f, e, s) => halo(f, e.x, e.y + 0.2 * s, e.z, 0.3 * s, 0.5 * e.fl) },
  // Feuer in jeder Groesse
  fire: { L: s => 14 + 20 * s, j: [[s => 5 + 4 * s, 0.7, (f, e, s) => flame(f, e.x, e.y + 0.1 * s, e.z, s)], [s => 1.55 + 1.05 * s + 1.5 * klein(s), 6, (f, e, s) => (e.smoke < 1 && rnd() > e.smoke ? undefined : klein(s) > 0.5 ? soot(f, e.x, e.y, e.z, s, C.sootL, 0.20 + 0.25 * (1 - klein(s))) : soot(f, e.x, e.y, e.z, s, C.soot, 0.92 - 0.5 * klein(s)))], [s => 2.5 + 5 * s, 2.1, (f, e, s) => ember(f, e.x, e.y, e.z, s)], [s => 1 + 1.4 * s, 0.6, (f, e, s) => spark(f, e.x + rs(0.3 * s), e.y + 0.4 * s, e.z + rs(0.3 * s), 1.5 * sqrt(s))]], each: (f, e, s) => { halo(f, e.x, e.y + 0.45 * s, e.z, 1.4 * s, 0.26 * e.fl); sheet(f, e.x, e.y, e.z, s, e.sd, e.fl); } },
  torch: { S: 0.34, L: s => 34 * s, j: [[s => 5, 0.6, (f, e, s) => flame(f, e.x, e.y, e.z, s, 0.3)], [s => 0.9, 2, (f, e, s) => { const o = f.p(T.wisp, e.x, e.y + 0.5 * s, e.z, 0, 0.6, 0, rr(1.4, 2.2), 0.09, 0.2, C.sootL, 0.3); f.F[o + RISE] = 0.6; }], [s => 0.9, 1.3, (f, e, s) => ember(f, e.x, e.y, e.z, s)]], each: (f, e, s) => { halo(f, e.x, e.y + 0.3 * s, e.z, 1.7 * s, 0.40 * e.fl); sheet(f, e.x, e.y - 0.03, e.z, s * 0.85, e.sd, e.fl); } },
  // Laterne in der Hand des Nachtwächters: nur ihr Schein, keine offene Flamme
  laterne: { S: 0.34, L: s => 46 * s, j: [], each: (f, e, s) => { halo(f, e.x, e.y, e.z, 0.42 * s, 0.9 * e.fl); halo(f, e.x, e.y, e.z, 1.9 * s, 0.22 * e.fl); } },
  campfire: { S: 0.55, L: s => 40 * s, j: [[s => 7, 0.7, (f, e, s) => flame(f, e.x, e.y + 0.05, e.z, s)], [s => 1.7, 4.6, (f, e, s) => { const o = f.p(T.smoke, e.x + rs(0.08), e.y + 0.9 * s, e.z + rs(0.08), rs(0.08), rr(0.7, 1.0), rs(0.08), rr(3.6, 5.2), 0.12, rr(0.5, 0.75), C.house, 0.34); f.F[o + RISE] = rr(0.5, 0.7); f.F[o + HEAT] = 0.3; }], [s => 2.6, 1.5, (f, e, s) => ember(f, e.x, e.y, e.z, s)], [s => 0.8, 0.6, (f, e, s) => spark(f, e.x, e.y + 0.2, e.z, 1.1)]], each: (f, e, s) => { halo(f, e.x, e.y + 0.4 * s, e.z, 1.5 * s, 0.32 * e.fl); sheet(f, e.x, e.y + 0.02, e.z, s, e.sd, e.fl); } },
  // Feuer unter einem Kessel. h: so hoch bis zum Kesselboden, r: Halbmesser des Steinrings, dort züngelt es kurz heraus. Ohne r: Schürloch, h bis an dessen Oberkante. s gibt die Stärke, die Flammen werden damit niedriger
  kesselfeuer: { S: 0.5, L: (s, e) => 40 * s * e.glut ** 1.6 /* das Auge misst Helligkeit in Verhältnissen: Erst so sieht man es langsam dunkler werden */, j: [
    [s => 8 + 14 * s, 0.4, (f, e, s) => { const a = rnd() * TAU, b = e.r ? 0.62 * e.r : 0.11, q = b * sqrt(rnd()); zunge(f, e.x + cos(a) * q, e.y, e.z + (e.r ? 1 : 0.2) * sin(a) * q, e.h * min(1, 0.35 + 1.2 * s) * (1 - 0.3 * q / b)); }],
    [s => (s > 0.12 ? 6 + 16 * s : 0), 0.4, (f, e, s) => { if (!e.r) return; const a = (floor(rnd() * 5) + 0.35 * sin(f.t * 0.7 + e.sd * 9)) / 5 * TAU + e.sd * 6, h = min(e.h * 1.7, 0.22) * min(1, 0.35 + 1.2 * s) * rr(0.7, 1); zunge(f, e.x + cos(a) * e.r, e.y, e.z + sin(a) * e.r, h); }],
    [s => 1.4 * s + 0.3, 3.6, (f, e, s) => { if (!e.r) return; const a = rnd() * TAU, o = f.p(T.smoke, e.x + cos(a) * e.r, e.y + e.h * 1.6, e.z + sin(a) * e.r, rs(0.05), rr(0.5, 0.8), rs(0.05), rr(2.8, 4.2), 0.08, rr(0.4, 0.6), C.house, 0.24); f.F[o + RISE] = rr(0.4, 0.6); f.F[o + HEAT] = 0.2; }],
    [s => 1.6 * s, 1.2, (f, e, s) => { if (!e.r) return; const a = rnd() * TAU; ember(f, e.x + cos(a) * e.r, e.y, e.z + sin(a) * e.r, 0.5 * s); }],
  ], each: (f, e, s) => halo(f, e.x, e.y + 0.5 * e.h, e.z, 1.5 * s, 0.32 * e.fl) },
  steam: { j: [[s => 3.2 + 1.4 * s, 2.2, (f, e, s) => { const o = f.p(T.steam, e.x + rs(0.16) * s, e.y, e.z + rs(0.16) * s, rs(0.12), rr(0.5, 0.9), rs(0.12), rr(1.5, 2.6), 0.15 * s, rr(0.46, 0.78) * s, mixc(C.steam, C.rime, U.snow.value * 0.8), 0.56); f.F[o + RISE] = rr(0.45, 0.8); }]] },
  // Springbrunnen: Strahl in der Mitte, Boegen ringsum, Ringe auf dem Becken (o.h = Fallhoehe bis zum Wasser)
  fountain: { j: [[s => 34, 0.8, (f, e, s) => { const h = e.h ?? 0.5 * s, o = f.p(T.drop, e.x + rs(0.02), e.y, e.z + rs(0.02), rs(0.28) * s, rr(2.3, 3.1) * sqrt(s), rs(0.28) * s, 1.4, 0.045 * s, 0.03 * s, C.water, 0.85); f.F[o + GY] = e.y - h; f.F[o + PH] = -1; }], [s => 52, 0.8, (f, e, s) => { const h = e.h ?? 0.5 * s, a = floor(rnd() * 8) / 8 * TAU + rs(0.05), v = rr(0.82, 0.98) * s, o = f.p(T.drop, e.x, e.y - 0.06 * s, e.z, cos(a) * v, rr(1.5, 1.7) * sqrt(s), sin(a) * v, 1.4, 0.032 * s, 0.028 * s, C.water, 0.8); f.F[o + GY] = e.y - h; f.F[o + PH] = -1; }], [s => 9, 0.9, (f, e, s) => { const a = rnd() * TAU, r = rr(0.35, 0.62) * s, o = f.p(T.ring, e.x + cos(a) * r, e.y - (e.h ?? 0.5 * s) + 0.02, e.z + sin(a) * r, 0, 0, 0, rr(0.6, 1), 0.03, rr(0.13, 0.22) * s, C.foam, 0.5); f.F[o + GY] = -99; }], [s => 2.2, 0.9, (f, e, s) => f.p(T.haze, e.x + rs(0.3) * s, e.y - 0.3 * s, e.z + rs(0.3) * s, rs(0.1), 0.15, rs(0.1), 0.9, 0.2 * s, 0.4 * s, C.foam, 0.16)]] },
  // Arbeitsstaub, o.c = Farbe (Mehl hell, Erde braun)
  dustwork: { j: [[s => 3 + 1.4 * s, 2.4, (f, e, s) => { const a = rnd() * TAU, r = sqrt(rnd()) * 0.5 * s, o = f.p(T.dust, e.x + cos(a) * r, e.y + 0.08, e.z + sin(a) * r, cos(a) * 0.3, rr(0.2, 0.6), sin(a) * 0.3, rr(1.6, 2.8), 0.14 * s, rr(0.42, 0.72) * s, f.snowy(e.c || C.dust, 0.5), 0.55 * f.dry); f.F[o + RISE] = rr(0.08, 0.2); }]] },
  flies: { j: [[s => 2.4 * s, 5, (f, e, s) => { const o = f.p(T.fly, e.x, e.y + 0.35, e.z, e.x, e.y + rr(0.2, 0.62) * s, e.z, rr(3.4, 6), 0.042, 0.042, C.fly, 1); f.F[o + PH] = rr(0.22, 0.5) * s; }], [s => 0.7 * s, 3.4, (f, e, s) => { const o = f.p(T.wisp, e.x + rs(0.25) * s, e.y + 0.3, e.z + rs(0.25) * s, rs(0.05), 0.2, rs(0.05), rr(2.6, 4), 0.12 * s, 0.26 * s, C.stench, 0.36); f.F[o + RISE] = 0.22; }]] },
  // Bienen am Stock: enger Tanz vor den Fluglochern, einzelne ziehen weite Bogen
  swarm: { j: [[s => 2.6 * s, 4, (f, e, s) => { const far = rnd() < 0.3, o = f.p(T.fly, e.x, e.y, e.z, e.x + rs(0.3) * s, e.y + rr(-0.35, 0.25) * s, e.z + rs(0.3) * s, rr(2.6, 5), 0.034, 0.034, C.bee, 1); f.F[o + PH] = (far ? rr(0.6, 1.1) : rr(0.16, 0.36)) * s; }]] },
  incense: { j: [[s => 1.1 * s, 4.6, (f, e, s) => { const o = f.p(T.wisp, e.x + rs(0.03), e.y + 0.1, e.z + rs(0.03), 0, 0.35, 0, rr(3.4, 5), 0.07 * s, 0.26 * s, C.incense, 0.62); f.F[o + RISE] = rr(0.26, 0.4); }], [s => 0.8 * s, 3.4, (f, e, s) => { const o = f.p(T.smoke, e.x + rs(0.03), e.y + 0.08, e.z + rs(0.03), rs(0.04), 0.3, rs(0.04), rr(2.6, 4), 0.05 * s, 0.3 * s, C.incense, 0.24); f.F[o + RISE] = 0.28; }], [s => 0.6 * s, 1.4, (f, e, s) => f.p(T.glint, e.x + rs(0.25) * s, e.y + rr(0.1, 0.9) * s, e.z + rs(0.25) * s, 0, 0.15, 0, 1.3, 0.05, 0.07, C.gold, 0.7)]] },
  // Schwelbrand nach dem Loeschen
  smoulder: { j: [[s => 1.6 + s, 4.6, (f, e, s) => { const o = soot(f, e.x, e.y - 0.4 * s, e.z, s, C.sootL, 0.42); f.F[o + RISE] *= 0.6; f.F[o + HEAT] = 0.25; }], [s => 0.8 * s, 1.6, (f, e, s) => ember(f, e.x, e.y - 0.2 * s, e.z, s)]] },
};

EMIT.smoke = EMIT.chimney; // Ankername der Gebaeudemodelle

// ---------- Brand am Gebaeude ----------
// Dachhoehen eines Modells abtasten (einmal je Modell): liefert (lx, lz) -> hoechster Punkt. So sitzen Flammen auf dem Dach statt darin.
export function roofOf(geometry, cell = 0.25) {
  const p = geometry.attributes.position, ix = geometry.index, bb = geometry.boundingBox || (geometry.computeBoundingBox(), geometry.boundingBox), x0 = bb.min.x, z0 = bb.min.z, nx = max(1, Math.ceil((bb.max.x - x0) / cell)), nz = max(1, Math.ceil((bb.max.z - z0) / cell)), H = new Float32Array(nx * nz), n = ix ? ix.count : p.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const [a, b, c] = ix ? [ix.getX(t), ix.getX(t + 1), ix.getX(t + 2)] : [t, t + 1, t + 2], ax = p.getX(a), az = p.getZ(a), bx = p.getX(b) - ax, bz = p.getZ(b) - az, cx = p.getX(c) - ax, cz = p.getZ(c) - az, ya = p.getY(a), yb = p.getY(b) - ya, yc = p.getY(c) - ya, det = bx * cz - cx * bz; if (abs(det) < 1e-5) continue;
    const i0 = max(0, floor((ax + min(0, bx, cx) - x0) / cell)), i1 = min(nx - 1, floor((ax + max(0, bx, cx) - x0) / cell)), j0 = max(0, floor((az + min(0, bz, cz) - z0) / cell)), j1 = min(nz - 1, floor((az + max(0, bz, cz) - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = x0 + (i + 0.5) * cell - ax, pz = z0 + (j + 0.5) * cell - az, u = (px * cz - cx * pz) / det, v = (bx * pz - px * bz) / det; if (u < -0.02 || v < -0.02 || u + v > 1.02) continue; const y = ya + u * yb + v * yc; if (y > H[j * nx + i]) H[j * nx + i] = y; }
  }
  return (x, z) => H[clamp(floor((z - z0) / cell), 0, nz - 1) * nx + clamp(floor((x - x0) / cell), 0, nx - 1)];
}
// Brandherde eines Gebaeudes der Welt (id, cx, cz, y, w, d, rot, burn 0..1) als Eintraege fuer emitters(): mehr und groessere Feuer, je weiter der Brand ist.
// roof = roofOf(geometry) oder Dachhoehe als Zahl; o.out = 1: frisch geloescht, es schwelt nur noch
export function blaze(b, roof = 2.2, out = [], o = {}) {
  const k = o.out ? 0.4 : b.burn; if (!(k > 0)) return out; const odd = round(b.rot || 0) & 1, w = odd ? b.d : b.w, d = odd ? b.w : b.d, q = sqrt(w * d), n = 1 + min(6, floor(k * (1 + q))), a = (b.rot || 0) * PI / 2, c = cos(a), s = sin(a), at = typeof roof === 'function' ? roof : () => roof;
  for (let i = 0; i < n; i++) {
    let x = 0, z = 0, y = 0, scale = 1;
    if (b.t === 'mb_bruecke') {
      ({ x, y, z, scale } = deckFire(b, i, k * (1 + q), at));
    } else for (let t = 0; t < 6; t++) { const h = (hash2(i, 1, 5) + t * 0.618) % 1, g = (hash2(i, 2, b.id & 255) + t * 0.755) % 1, X = (h - 0.5) * w * 0.74, Z = (g - 0.5) * d * 0.74, Y = at(X, Z); if (Y > y + 0.4) { x = X; z = Z; y = Y; if (Y > 1.1) break; } }
    const f = clamp(1.25 * k - i * 0.09, 0.12, 1), sz = lerp(0.4, 1.55, f) * (0.72 + 0.5 * hash2(i, 3, b.id & 255)) * clamp(q / 4, 0.65, 1.3) * scale; out.push({ id: 'brand' + b.id + '.' + i, kind: o.out ? 'smoulder' : 'fire', x: b.cx + c * x + s * z, y: b.y + max(0, y - 0.12 * sz), z: b.cz - s * x + c * z, s: sz, smoke: i < 2 ? 0.85 : 0.25 }); // viele Herde, aber eine Rauchsaeule: sonst sieht man das Gefecht nicht mehr
  }
  return out;
}

// ---------- Einmalige Effekte ----------
const around = (f, o, n, fn) => { const w = (o.w || 0) / 2, d = (o.d || 0) / 2, c = cos((o.rot || 0) * PI / 2), si = sin((o.rot || 0) * PI / 2); for (let i = 0; i < n; i++) { let x, z, nx, nz; if (w || d) { const u = rnd() * (w + d) * 2, sd = rnd() < 0.5 ? 1 : -1; if (u < w * 2) { x = u - w; z = sd * d; nx = rs(0.4); nz = sd; } else { x = sd * w; z = (u - w * 2) - d; nx = sd; nz = rs(0.4); } } else { const a = rnd() * TAU, r = 0.12 * (o.s || 1); x = cos(a) * r; z = sin(a) * r; nx = cos(a); nz = sin(a); } fn(c * x + si * z, -si * x + c * z, c * nx + si * nz, -si * nx + c * nz, i); } }; // Punkte am Rand der Grundflaeche mit Richtung nach aussen
const puffs = (f, x, y, z, n, v, s, c, a, life = 1.3) => { for (let i = 0; i < n; i++) { const w = TAU * (i + rnd()) / n, k = rr(0.5, 1) * v, o = f.p(T.dust, x + cos(w) * 0.12 * s, y + 0.1 * s, z + sin(w) * 0.12 * s, cos(w) * k, rr(0.3, 0.9) * v * 0.6, sin(w) * k, rr(0.7, 1.25) * life, 0.16 * s, rr(0.42, 0.68) * s, c, a); f.F[o + RISE] = 0.12; } };
const bits = (f, t, x, y, z, n, v, s, cols, dir) => { for (let i = 0; i < n; i++) { const w = rnd() * TAU, k = rr(0.4, 1) * v, o = f.p(t, x, y, z, cos(w) * k * 0.7 - (dir ? dir[0] * v * 0.7 : 0), rr(0.7, 1.4) * v * 0.8, sin(w) * k * 0.7 - (dir ? dir[2] * v * 0.7 : 0), rr(0.9, 1.7), s * rr(0.6, 1.3), s * 0.9, pick(cols), 1); f.F[o + SPIN] = rs(16); } };
const HOCH = 0.72; // Halbmesser: So hoch steht Staub unter Füßen höchstens, gut hüfthoch. Darüber sieht man, wer mit wem ringt
const BURST = {
  dust: (f, x, y, z, o, s) => { const big = (o.w || 0) + (o.d || 0), n = big ? clamp(round(big * 4.2), 14, 64) : round(7 * s) + 3, c = f.snowy(o.c || C.dust, 0.9); around(f, o, n, (dx, dz, nx, nz) => { const v = rr(0.7, 1.7) * (0.7 + 0.3 * s), q = f.p(T.dust, x + dx, f.gnd(x + dx, z + dz, y) + 0.1, z + dz, nx * v, rr(0.15, 0.7), nz * v, rr(1.0, 2.0), 0.2 * s, rr(0.55, 0.95) * (big ? 1 : s), c, 0.62 * f.dry); f.F[q + RISE] = 0.06; }); },
  // Staub unter vielen Füßen: flache, durchscheinende Schwaden über die Breite des Gliedes, durch die man die Leute noch sieht, o.erde wirft Schollen auf. Weniger und größere Teilchen als dust, es wird also nicht mehr gemalt
  schwaden: (f, x, y, z, o, s) => {
    const w = (o.w || 0) / 2, d = (o.d || 0.3) / 2, a = (o.rot || 0) * PI / 2, c = cos(a), si = sin(a), farbe = f.snowy(o.c || C.dust, 0.9);
    // A rank may straddle a ford. Check the actual ground under each hoof plume and clod.
    for (let i = o.erde || 0; i > 0; i--) {
      const u = rs(w), X = x + c * u, Z = z - si * u;
      if (f.heightAt(X, Z) <= WATER_Y) continue;
      bits(f, T.shard, X, f.gnd(X, Z, y) + 0.15, Z, 1, 2, 0.05, [P.dirt, C.earth]);
    }
    for (let n = clamp(round(2 + w * 2.6), 2, 18); n > 0; n--) {
      const u = rs(w), v = rs(d), X = x + c * u + si * v, Z = z - si * u + c * v;
      if (f.heightAt(X, Z) <= WATER_Y) continue;
      const q = f.p(T.schleier, X, f.gnd(X, Z, y) + 0.12, Z, rs(0.35), rr(0.08, 0.3), rs(0.35), rr(1.5, 2.9), min(0.34, 0.4 * s), min(HOCH, rr(1.2, 1.9) * s), farbe, rr(0.34, 0.52) * min(1, 0.8 / s) * f.dry); f.F[q + RISE] = 0.05;
    }
  },
  build: (f, x, y, z, o, s) => {
    const w = o.w || 2, d = o.d || 2; BURST.dust(f, x, y, z, { ...o, w, d }, 1.1);
    f.run(0.7, (dt, k, e) => { for (e.a += dt * (10 + w * d * 1.6); e.a > 1; e.a--) { const px = x + rs(w * 0.42), pz = z + rs(d * 0.42), q = f.p(T.dust, px, y + 0.15 + rnd() * 0.8, pz, rs(0.5), rr(0.4, 1.0), rs(0.5), rr(1.0, 2.0), 0.2, rr(0.55, 0.95), f.snowy(C.dust, 0.6), 0.42); f.F[q + RISE] = 0.12; if (rnd() < 0.62) bits(f, T.chip, px, y + 0.5 + rnd() * 0.6, pz, 1, 2.5, 0.085, [C.wood, P.woodPale, P.wood]); } });
    for (let i = 0; i < min(6, 2 + w * d * 0.2); i++) f.debris('beam', x + rs(w * 0.3), y + 0.8, z + rs(d * 0.3), rs(1.6), rr(2.2, 3.6), rs(1.6), [rr(0.35, 0.6), 0.45, 0.9], WOODS[1], 1.1);
  },
  // Einsturz: erst brechen Balken und Steine heraus, dann rollt die Wolke nach aussen
  collapse: (f, x, y, z, o, s) => {
    const w = o.w || 4, d = o.d || 4, h = o.h || 3, ar = w * d, wood = o.wood === true ? 0.9 : o.wood === false ? 0.2 : o.wood ?? 0.5, nr = clamp(round(ar * 1.7 * (1.2 - wood)), 8, 54), nb = clamp(round(ar * 0.75 * (0.3 + wood)), 3, 26), sc = clamp(sqrt(ar) / 4, 0.7, 2.2), hq = clamp(h / 3, 0.6, 2.2);
    for (let i = 0; i < nr; i++) { const a = rnd() * TAU, v = rr(0.6, 2.6) * sqrt(sc), px = rs(w * 0.42), pz = rs(d * 0.42), r = rr(0.09, 0.25) * (rnd() < 0.12 ? 1.7 : 1); f.debris('rock', x + px, y + rr(0.25, 1) * h, z + pz, cos(a) * v, rr(-0.5, 2.6), sin(a) * v, [r, r * rr(0.6, 0.9), r * rr(0.8, 1.2)], o.tint && rnd() < 0.35 ? o.tint : pick(ROCKS), rr(4, 7)); }
    for (let i = 0; i < nb; i++) { const a = rnd() * TAU, v = rr(0.5, 2.0), l = rr(0.6, 1.5) * sqrt(sc); f.debris('beam', x + rs(w * 0.38), y + rr(0.4, 1) * h, z + rs(d * 0.38), cos(a) * v, rr(0, 2.4), sin(a) * v, [l, 1, 1], pick(WOODS), rr(4.5, 7.5)); }
    bits(f, T.shard, x, y + h * 0.5, z, 14, 3.4, 0.07, ROCKS); bits(f, T.chip, x, y + h * 0.6, z, round(6 + 12 * wood), 3.2, 0.09, [C.wood, P.wood]);
    const c1 = f.dunkel(f.snowy(o.c || C.stone, 0.1), C.stoneS), c2 = f.dunkel(C.dust, C.dustS), one = (px, py, pz, vx, vy, vz, k) => { const q = f.p(T.dust, px, py, pz, vx, vy, vz, rr(2.2, 4.4) * (0.8 + 0.25 * sc), rr(0.4, 0.6) * sc * k, rr(1.0, 1.7) * sc * k, rnd() < 0.55 ? c1 : c2, 0.62); f.F[q + RISE] = rr(0.1, 0.34); if (rnd() < 0.26) { const g = f.p(T.haze, px, py, pz, vx * 0.8, vy * 0.8, vz * 0.8, rr(2, 3.8), 0.8 * sc * k, rr(1.7, 2.6) * sc * k, c2, 0.34); f.F[g + RISE] = 0.2; } return q; }; // Schleier zwischen den Ballen
    for (let i = clamp(round(ar * 1.1), 10, 34); i > 0; i--) { const q = one(x + rs(w * 0.4), y + rr(0.05, 0.85) * h, z + rs(d * 0.4), rs(1.3), rr(-0.6, 0.7), rs(1.3), 1.55); f.F[q + AGE] = f.F[q + LIFE] * 0.055; } // sofort dicht: verdeckt, dass das Haus verschwindet
    f.run(1.0, (dt, k, e) => { for (e.a += dt * (46 + ar * 1.3) * (1 - 0.6 * k); e.a > 1; e.a--) { if (rnd() < 0.62) around(f, { w: w * 0.9, d: d * 0.9, rot: o.rot }, 1, (dx, dz, nx, nz) => { const v = rr(1.8, 5.2) * sqrt(sc) * (1 - 0.5 * k); one(x + dx, y + 0.25, z + dz, nx * v, rr(0.2, 1.1), nz * v, 1); }); else one(x + rs(w * 0.36), y + rr(0.1, 0.95) * h * (1 - 0.7 * k), z + rs(d * 0.36), rs(0.9), rr(0.6, 2.4) * hq, rs(0.9), 1.12); } });
    f.decal('rubble', x, z, { r: max(w, d) * 0.62, life: 40 });
  },
  stonehit: (f, x, y, z, o, s) => { puffs(f, x, y, z, round(5 + 4 * s), 1.5 * s, s, f.snowy(o.c || C.stone, 0.2), 0.6, 1.1); bits(f, T.shard, x, y, z, round(5 + 5 * s), 2.6 * sqrt(s), 0.06, ROCKS, o.dir); for (let i = 0; i < round(3 * s); i++) f.debris('rock', x, y + 0.1, z, rs(2.4) - (o.dir ? o.dir[0] * 1.6 : 0), rr(1.5, 4) * sqrt(s), rs(2.4) - (o.dir ? o.dir[2] * 1.6 : 0), [1, 1, 1].map(() => rr(0.05, 0.11) * s), pick(ROCKS), rr(1.6, 3)); },
  steinschlag: (f, x, y, z, o, s) => { puffs(f, x, y, z, round(2 + 3 * s), 0.55 * sqrt(s), 0.42 * sqrt(s), f.snowy(o.erz ? lin('#8f7a68') : lin('#e2d6ba'), 0.2), o.erz ? 0.3 : 0.42, 0.9); bits(f, T.shard, x, y, z, round(2 + 3 * s), 1.15 * sqrt(s), 0.026, o.erz ? [lin('#a9603d'), lin('#6e4634'), lin('#8d93ad')] : [lin('#e6d8b8'), lin('#cdb88c'), lin('#efe4c8')], o.dir); }, // ein Schlag im Bruch
  woodhit: (f, x, y, z, o, s) => { puffs(f, x, y, z, round(3 + 2 * s), 1.0 * s, 0.7 * s, C.dust, 0.34, 0.7); bits(f, T.chip, x, y, z, round(7 + 5 * s), 2.5 * sqrt(s), 0.09, [C.wood, P.woodPale, P.wood], o.dir); },
  arrowhit: (f, x, y, z, o, s) => { puffs(f, x, y, z, 3, 0.5, 0.5, f.snowy(o.c || C.dust, 1), 0.42, 0.6); bits(f, T.chip, x, y, z, 2, 1.4, 0.045, [P.woodPale, C.earth]); },
  blood: (f, x, y, z, o, s) => { if (!f.blood) return puffs(f, x, y, z, 2, 0.5, 0.5, C.dust, 0.3, 0.6); for (let i = 0; i < 5; i++) { const q = f.p(T.drop, x, y, z, rs(0.9) - (o.dir ? o.dir[0] : 0), rr(0.5, 1.6), rs(0.9) - (o.dir ? o.dir[2] : 0), 0.9, 0.022, 0.018, C.blood, 0.8); f.F[q + GLOW] = 0; } if (rnd() < 0.3) f.decal('bloodstain', x + rs(0.25), z + rs(0.25), { r: rr(0.16, 0.26), life: 14 }); },
  spark: (f, x, y, z, o, s) => { for (let i = 0; i < 9 * s; i++) { const q = spark(f, x, y, z, 2.3 * sqrt(s), C.spark, 0.028); if (o.dir) { f.F[q + VX] -= o.dir[0] * 1.5; f.F[q + VZ] -= o.dir[2] * 1.5; } } const q = f.p(T.flash, x, y, z, 0, 0, 0, 0.08, 0.11 * s, 0.18 * s, f.dunkel(C.spark, C.sparkS), 0.55); f.F[q + ROT] = rnd() * TAU; },
  splash: (f, x, y, z, o, s) => { for (let i = 0; i < 24 * s; i++) { const a = rnd() * TAU, v = rr(0.3, 1.5) * sqrt(s), q = f.p(T.drop, x + cos(a) * 0.1 * s, y, z + sin(a) * 0.1 * s, cos(a) * v, rr(1.8, 4.6) * sqrt(s), sin(a) * v, 1.4, rr(0.03, 0.055) * sqrt(s), 0.03, f.dunkel(C.water, C.waterS), 0.9); f.F[q + GY] = y - 0.05; f.F[q + PH] = -1; } for (let i = 0; i < 3; i++) f.later(i * 0.16, () => { const q = f.p(T.ring, x, y + 0.03, z, 0, 0, 0, 1.4, 0.10 * s, (0.55 + 0.22 * i) * s, f.dunkel(C.foam, C.waterS), 0.6 - 0.14 * i); f.F[q + GY] = -99; }); for (let i = 0; i < 5; i++) f.p(T.steam, x + rs(0.2) * s, y + 0.1, z + rs(0.2) * s, rs(0.7), rr(0.7, 1.7), rs(0.7), rr(0.5, 0.9), 0.14 * s, 0.42 * s, f.dunkel(C.foam, C.foamS), 0.5); },
  coins: (f, x, y, z, o, s) => { for (let i = 0; i < (o.n || 9); i++) { const q = f.p(T.coin, x + rs(0.1), y, z + rs(0.1), rs(0.95), rr(2.6, 4.3), rs(0.95), rr(1.4, 2.1), 0.10 * s, 0.10 * s, C.gold, 1); f.F[q + SPIN] = rs(3); f.F[q + RISE] = 0; } for (let i = 0; i < 5; i++) f.later(rnd() * 0.7, () => f.p(T.glint, x + rs(0.5), y + rr(0.2, 0.9), z + rs(0.5), 0, 0.2, 0, 0.5, 0.05, 0.17 * s, C.gold, 1)); },
  leaves: (f, x, y, z, o, s) => { const L = o.c ? [o.c] : U.season.value.r > U.season.value.g * 1.25 ? LEAVES_A : LEAVES; for (let i = 0; i < 16 * s; i++) { const q = f.p(T.leaf, x + rs(0.8) * s, y + rr(0, 1.6) * s, z + rs(0.8) * s, rs(1.4), rr(0, 1.6), rs(1.4), rr(2.2, 4), rr(0.075, 0.12), 0.095, pick(L), 1); f.F[q + RISE] = -rr(0.55, 0.95); } },
  feathers: (f, x, y, z, o, s) => { for (let i = 0; i < 9 * s; i++) { const q = f.p(T.feather, x + rs(0.15), y, z + rs(0.15), rs(1.5), rr(1.2, 2.8), rs(1.5), rr(2.2, 3.8), rr(0.08, 0.13), 0.1, o.c || f.dunkel(C.pale, C.paleS), 1); f.F[q + RISE] = -rr(0.3, 0.5); } puffs(f, x, y, z, 3, 0.6, 0.5, C.pale, 0.35, 0.6); },
  hearts: (f, x, y, z, o, s) => { for (let i = 0; i < (o.n || 5); i++) f.later(i * 0.12, () => { const q = f.p(T.sym, x + rs(0.32), y + rs(0.12), z + rs(0.32), rs(0.25), rr(0.7, 1.1), rs(0.25), rr(1.2, 1.7), 0.05, rr(0.11, 0.17) * s, C.red, 1); f.F[q + RISE] = rr(0.45, 0.7); f.F[q + ROT] = rs(0.3); }); },
  notes: (f, x, y, z, o, s) => { for (let i = 0; i < (o.n || 4); i++) f.later(i * 0.2, () => { const q = f.p(T.sym, x + rs(0.25), y, z + rs(0.25), rs(0.5), rr(0.7, 1.0), rs(0.5), rr(1.5, 2.1), 0.08, rr(0.19, 0.26) * s, o.c || f.dunkel(C.note, C.noteS), 1); f.F[q + TEX] = rnd() < 0.55 ? SPR.NOTE : SPR.NOTE2; f.F[q + RISE] = rr(0.4, 0.6); f.F[q + ROT] = rs(0.35); f.F[q + SPIN] = rs(0.5); }); },
  confetti: (f, x, y, z, o, s) => { const c = o.c ? [o.c, C.white, C.gold] : PAPERS; for (let i = 0; i < 46 * s; i++) { const a = rnd() * TAU, v = rr(0.3, 2.4) * sqrt(s), q = f.p(T.paper, x, y, z, cos(a) * v, rr(3.2, 6.6) * sqrt(s), sin(a) * v, rr(2.6, 4.6), rr(0.045, 0.075), 0.06, pick(c), 1); f.F[q + RISE] = -rr(0.7, 1.2); f.F[q + SPIN] = rs(4); } },
  explosion: (f, x, y, z, o, s) => {
    let q = f.p(T.flash, x, y + 0.4 * s, z, 0, 0, 0, 0.16, 1.0 * s, 2.5 * s, [1, 0.82, 0.5], 1); f.F[q + ROT] = rnd() * 6; q = f.p(T.glow, x, y + 0.5 * s, z, 0, 0, 0, 0.55, 2.3 * s, 2.9 * s, C.burn, 1); f.F[q + GLOW] = 1.6;
    for (let i = 0; i < 32; i++) { const a = rnd() * TAU, e = rr(-0.1, 1.4), v = (i < 13 ? rr(0.6, 3) : rr(3, 7.5)) * sqrt(s), k = f.p(T.blast, x, y + 0.35 * s, z, cos(a) * cos(e) * v, sin(e) * v + 0.8, sin(a) * cos(e) * v, rr(1.7, 3.6), 0.3 * s, rr(0.8, 1.35) * s, C.soot, 0.8); f.F[k + HEAT] = i < 13 ? rr(3, 4) : rr(1.8, 3.2); f.F[k + RISE] = rr(0.5, 1.3); }
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU, k = f.p(T.haze, x + cos(a) * 0.7 * s, y + rr(0.6, 1.6) * s, z + sin(a) * 0.7 * s, cos(a) * 0.7, 0.8, sin(a) * 0.7, rr(1.6, 2.8), 0.9 * s, rr(1.7, 2.4) * s, C.sootL, 0.42); f.F[k + RISE] = 0.7; }
    for (let i = 0; i < 16; i++) flame(f, x + rs(0.5) * s, y, z + rs(0.5) * s, 1.15 * s); for (let i = 0; i < 34; i++) { const k = spark(f, x, y + 0.4 * s, z, 5.4 * sqrt(s), C.spark, 0.05); f.F[k + LIFE] *= 1.7; }
    q = f.p(T.ring, x, f.gnd(x, z, y) + 0.12, z, 0, 0, 0, 0.7, 0.4 * s, 3.4 * s, f.snowy(C.dust, 0.8), 0.75); BURST.dust(f, x, y, z, { w: 0.8 * s, d: 0.8 * s }, 1.5 * s);
    for (let i = 0; i < 8; i++) f.debris(i % 3 ? 'rock' : 'beam', x, y + 0.4, z, rs(3.6), rr(3.5, 7), rs(3.6), i % 3 ? [0.1, 0.08, 0.12] : [0.5, 0.7, 0.8], i % 3 ? pick(ROCKS) : lin('#5a4a3c'), rr(2.5, 4)); f.run(1.3, (dt, k, e) => { for (e.a += dt * 16; e.a > 1; e.a--) soot(f, x, y, z, 1.25 * s); }); f.decal('scorch', x, z, { r: 1.8 * s, life: 60 }); f.pulse(x, y + 1.1, z, 150 * s, 0.7);
  },
  pitchfire: (f, x, y, z, o, s) => { for (let i = 0; i < 16; i++) { const q = flame(f, x + rs(0.3) * s, y, z + rs(0.3) * s, 1.05 * s); f.F[q + RISE] *= 1.25; } for (let i = 0; i < 5; i++) soot(f, x, y, z, 0.9 * s); for (let i = 0; i < 10; i++) spark(f, x, y + 0.3, z, 2.6 * sqrt(s)); f.run(o.secs || 0.8, (dt, k, e) => { for (e.a += dt * 26 * (1 - 0.6 * k); e.a > 1; e.a--) { flame(f, x, y, z, s * (1.05 - 0.4 * k)); if (rnd() < 0.2) soot(f, x, y, z, 0.8 * s); } }); if (o.ground ?? abs(y - f.heightAt(x, z)) < 0.4) f.decal('scorch', x, z, { r: 0.85 * s, life: 45 }); f.pulse(x, y + 0.7, z, 55 * s, 1.1 + (o.secs || 0)); },
  snowpuff: (f, x, y, z, o, s) => { puffs(f, x, y, z, round(6 * s) + 2, 1.0 * s, 0.9 * s, C.snow, 0.72, 1.1); for (let i = 0; i < 16 * s; i++) f.p(T.flake, x + rs(0.2) * s, y + 0.1, z + rs(0.2) * s, rs(1.3), rr(0.8, 2.3), rs(1.3), rr(0.8, 1.7), 0.024, 0.02, C.snow, 1); },
  heal: (f, x, y, z, o, s) => { let q = f.p(T.aura, x, f.gnd(x, z, y) + 0.08, z, 0, 0, 0, 1.1, 0.15 * s, 0.75 * s, f.dunkel(C.herb, C.herbS), 0.9); f.F[q + GLOW] = 1; for (let i = 0; i < 8; i++) f.later(i * 0.08, () => { const k = f.p(T.sym, x + rs(0.36) * s, y + rr(0.1, 0.5), z + rs(0.36) * s, 0, rr(0.6, 1.0), 0, rr(0.9, 1.3), 0.06, rr(0.11, 0.17) * s, f.dunkel(C.herb, C.herbS), 1); f.F[k + TEX] = SPR.PLUS; f.F[k + RISE] = 0.6; }); for (let i = 0; i < 7; i++) f.later(rnd() * 0.6, () => f.p(T.glint, x + rs(0.4) * s, y + rr(0.1, 1.1), z + rs(0.4) * s, 0, 0.5, 0, 0.7, 0.04, 0.10, f.dunkel(C.herb, C.herbS), 0.9)); },
  levelup: (f, x, y, z, o, s) => {
    if (o.s) { for (let i = 0; i < 5; i++) f.later(i * 0.11, () => f.p(T.glint, x + rs(0.2), y + rr(0.75, 1.3), z + rs(0.2), 0, 0.15, 0, rr(0.35, 0.6), 0.04, rr(0.1, 0.17) * s, f.dunkel(C.gold, C.goldS), 0.8)); return; } // ein Mann steigt auf: kurz blitzt es an Helm und Schulter, mehr nicht. Die Meldung sagt den Rest
    const g = f.gnd(x, z, y); for (let i = 0; i < 2; i++) f.later(i * 0.28, () => { const q = f.p(T.aura, x, g + 0.1, z, 0, 0, 0, 1.1, 0.25 * s, 1.35 * s, f.dunkel(C.gold, C.goldS), 0.8); f.F[q + GLOW] = 1; }); let q = f.p(T.pillar, x, g, z, 0, 0, 0, 1.6, 0.42 * s, 0.6 * s, f.dunkel(C.gold, C.goldS), 1); f.F[q + GLOW] = 1.3;
    f.run(1.0, (dt, k, e) => { for (e.a += dt * 26; e.a > 1; e.a--) { const a = k * 9 + rnd() * 2, r = (0.75 - 0.3 * k) * s, big = rnd() < 0.42, i = f.p(big ? T.sym : T.glint, x + cos(a) * r, y + 0.1 + k * 1.3 * s, z + sin(a) * r, -sin(a) * 0.9, rr(0.9, 1.6), cos(a) * 0.9, rr(0.7, 1.3), 0.05, (big ? rr(0.09, 0.14) : rr(0.12, 0.2)) * s, f.dunkel(C.gold, C.goldS), 1); if (big) { f.F[i + TEX] = SPR.STAR; f.F[i + SPIN] = rs(3); } f.F[i + RISE] = 0.7; } });
  },
  // Namen aus der Simulation: Nahkampftreffer, Spatenstich, Spaene, Brandgeschoss, Steinhagel, Weihrauch, Pechguss (o.from = Kessel)
  // Der Funke ist der Augenblick des Treffers, er hängt nicht als goldener Regen im Gedränge. Ohne Blut: ein paar Fasern vom Wams und ein Hauch Staub, der sofort vergeht. Eine Wolke bliebe am Körper stehen und deckte zu, wer gerade getroffen wurde
  hit: (f, x, y, z, o, s) => { if (rnd() < 0.4) { for (let i = 0; i < 5 * s; i++) f.F[spark(f, x, y, z, 1.9, C.spark, 0.026) + LIFE] = rr(0.14, 0.34); const q = f.p(T.flash, x, y, z, 0, 0, 0, 0.07, 0.06, 0.09, f.dunkel(C.spark, C.sparkS), 0.5); f.F[q + ROT] = rnd() * TAU; return; } if (f.blood) return BURST.blood(f, x, y, z, o, 0.55 * s); bits(f, T.chip, x, y, z, 3, 1.5, 0.03, [C.pale, C.dust]); const q = f.p(T.dust, x + rs(0.08), y + 0.05, z + rs(0.08), rs(0.7), rr(0.3, 0.7), rs(0.7), rr(0.16, 0.26), 0.05, 0.15, C.dust, 0.26); f.F[q + RISE] = 0.2; },
  dirt: (f, x, y, z, o, s) => { puffs(f, x, y, z, 4, 0.7 * s, 0.5 * s, f.snowy(C.earth, 0.5), 0.5 * f.dry, 0.8); bits(f, T.shard, x, y + 0.15, z, round(6 * s), 2.1 * sqrt(s), 0.05, [P.dirt, C.earth]); },
  chips: (f, x, y, z, o, s) => { puffs(f, x, y, z, 2, 0.4, 0.4, C.dust, 0.25, 0.6); bits(f, T.chip, x, y, z, round(6 * s), 2.2, 0.075, [C.wood, P.woodPale, P.wood], o.dir); },
  firehit: (f, x, y, z, o, s) => BURST.pitchfire(f, x, y, z, { ...o, secs: 1.4 }, s),
  rocks: (f, x, y, z, o, s) => BURST.stonehit(f, x, y, z, o, 0.7 * s),
  incense: (f, x, y, z, o, s) => { const e = { x, y, z, s, a: 0 }; f.run(1.6, (dt, k, r) => { for (r.a += dt * 5; r.a > 1; r.a--) EMIT.incense.j[rnd() < 0.5 ? 0 : 1][2](f, e, s); }); },
  oil: (f, x, y, z, o, s) => f.pour(o.from || [x, y + 3, z], [x, y, z], 1.1, o),
};
Object.assign(BURST, treffer({ T, C, P, LIFE, ROT, RISE, rnd, rs, rr, puffs, bits, spark, BURST })); // Holz, Erde, Pfeil und Hieb kräftiger, siehe fx-treffer.js

// ---------- Geschosse: g Modell, sc Massstab, arc Scheitelhoehe je Entfernung, stick Sekunden im Ziel steckend, tail Laenge des Wischers, hit Aufschlag, dreh Umdrehungen in rad/s, schatten Deckung des Flecks am Boden ----------
// The bow model is 0.462 long, with a 0.0072 shaft and 0.014 feather radius.
const ARROW_SIZE = { nearLength: 0.77, nearWidth: 0.33, stuckWidth: 0.55 };
const SHOT = {
  arrow: { g: 'arrow', sc: [0.62, 0.62, 0.7], arc: 0.17, stick: 7, tail: 1.3, hit: 'arrowhit' },
  firearrow: { g: 'arrow', sc: [0.62, 0.62, 0.7], arc: 0.19, stick: 4.5, fire: 0.24, hit: 'arrowhit' },
  bolt: { g: 'arrow', sc: [0.85, 0.85, 0.46], arc: 0.07, stick: 6, tail: 1.15, hit: 'arrowhit' },
  javelin: { g: 'spear', sc: [0.8, 0.8, 0.62], arc: 0.2, stick: 7, tail: 0.6, hit: 'arrowhit' },
  spear: { g: 'spear', sc: [1.15, 1.15, 0.85], arc: 0.06, stick: 8, tail: 1.5, hit: 'woodhit' },
  firebolt: { g: 'spear', sc: [1.1, 1.1, 0.8], arc: 0.08, stick: 5, fire: 0.5, hit: 'pitchfire', hs: 0.6 },
  stone: { g: 'kugel', r: 0.19, arc: 0.3, hit: 'stonehit', hs: 1.25, crater: 0.75, splash: 1, dreh: [7, 12], schatten: 0.6 },
  boulder: { g: 'kugel', r: 0.35, arc: 0.44, hit: 'stonehit', hs: 2.3, crater: 1.45, dust: 1.6, splash: 1, dreh: [6.3, 8.8], schatten: 0.76 }, // schwer: dreht langsamer und zieht als einziger eine Staubfahne
  rocks: { g: 'kugel', r: 0.13, n: 7, spread: 2.1, arc: 0.36, hit: 'stonehit', hs: 0.6, splash: 1, dreh: [9, 14], schatten: 0.3 },
  firepot: { g: 'pot', sc: [1, 1, 1], arc: 0.34, spin: 7, fire: 0.3, hit: 'pitchfire', hs: 0.85, splash: 1 },
};
SHOT.fire = SHOT.firepot;
const ECHO = { stonehit: 1, firehit: 1, rocks: 1 }, SMALL = { stonehit: 1, steinschlag: 1, woodhit: 1, arrowhit: 1, blood: 1, spark: 1, splash: 1, coins: 1, leaves: 1, feathers: 1, hearts: 1, notes: 1, snowpuff: 1, heal: 1, hit: 1, dirt: 1, chips: 1, rocks: 1, incense: 1 }; // ECHO: Aufschlagmeldung zu einem eigenen Geschoss; SMALL: kurz und klein, ausserhalb des Bildes ueberfluessig

// Modelle: Spitze im Ursprung, Flugrichtung +z
const FEDER = lin('#b9ad95'); // graubraune Gänsefeder. Weiß las sich in der Wiese wie ausgestreute Striche
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const GEO = {
  // Bruchstück: verzogener Quader mit abgeschlagener Ecke, damit Trümmer nach Mauerwerk aussehen und nicht nach Kieseln
  rock: { cap: 720, shadow: true, make: m => {
    const o = { c: [1, 1, 1], lay: LAY.ROCK, team: 1, noAO: true }, E = []; for (let i = 0; i < 8; i++) { const j = q => 1 + 0.42 * (hash2(i, q, 77) - 0.5), t = i & 2 ? 0.86 : 1.02; E.push(V3((i & 1 ? 1 : -1) * j(1) * t, (i & 2 ? 0.95 : -0.95) * j(2), (i & 4 ? 1 : -1) * j(3) * t)); }
    const a = E[7].clone().lerp(E[6], 0.62), b = E[7].clone().lerp(E[5], 0.55), c = E[7].clone().lerp(E[3], 0.6), T3 = (...L) => { for (let i = 1; i + 1 < L.length; i++) m.tri3(L[0], L[i], L[i + 1], o); };
    T3(E[4], E[5], b, a, E[6]); T3(E[1], E[0], E[2], E[3]); T3(E[5], E[1], E[3], c, b); T3(E[0], E[4], E[6], E[2]); T3(E[6], a, c, E[3], E[2]); T3(E[0], E[1], E[5], E[4]); T3(b, c, a); } },
  kugel: { cap: 128, shadow: true, make: m => wurfstein(m, { c: [1, 1, 1], lay: LAY.ROCK, team: 1, noAO: true }) }, // behauener Brocken (geraet-stein.js)
  beam: { cap: 192, shadow: true, make: m => { const c = { c: P.oakLight, noAO: true, team: 1, endLay: LAY.PLAIN }; m.beam(-0.5, 0, 0, 0.42, 0, 0, 0.13, { ...c, tw: 0.15 }); for (const [y, z, l] of [[0.03, 0.03, 0.17], [-0.03, -0.035, 0.12], [0.02, -0.04, 0.08]]) m.beam(0.4, y, z, 0.42 + l, y, z, 0.05, { ...c, c: P.woodPale }); } },
  arrow: { cap: 448, make: m => {
    m.beam(0, 0, -0.84, 0, 0, -0.06, 0.034, { c: P.woodPale, noAO: true }); m.push(); m.move(0, 0, -0.07); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.042, 0, 0.09, 4, { c: P.iron, lay: LAY.METAL, noAO: true, flat: true, bottom: true }); m.pop();
    for (let i = 0; i < 3; i++) { m.push(); m.rotZ(i * TAU / 3 + PI / 2); const a = V3(0.012, 0, -0.82), b = V3(0.068, 0, -0.84), c = V3(0.052, 0, -0.75), d = V3(0.012, 0, -0.71), o = { c: FEDER, lay: LAY.CLOTH, noAO: true, team: i ? 0 : 1 }; m.quad(a, b, c, d, o); m.quad(b, a, d, c, o); m.pop(); } m.box(0, 0, -0.834, 0.04, 0.04, 0.012, { c: FEDER, noAO: true, skip: '.' }); // heller Nockpunkt, von hinten ist sonst nur ein Strich zu sehen
  } },
  spear: { cap: 128, shadow: true, make: m => {
    m.beam(0, 0, -1.6, 0, 0, -0.2, 0.05, { c: P.wood, noAO: true }); m.push(); m.move(0, 0, -0.26); m.rotX(PI / 2); m.scale(1, 1, 0.45); m.cyl(0, 0, 0, 0.03, 0.075, 0.09, 6, { c: P.iron, lay: LAY.METAL, noAO: true, skip: 't' }); m.cyl(0, 0.09, 0, 0.075, 0, 0.2, 6, { c: P.iron, lay: LAY.METAL, noAO: true }); m.pop();
    m.push(); m.move(0, 0, -0.34); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.036, 0.036, 0.08, 6, { c: P.leather, lay: LAY.CLOTH, noAO: true }); m.pop(); for (let i = 0; i < 2; i++) { m.push(); m.rotZ(i * PI / 2); const a = V3(-0.07, 0, -1.58), b = V3(0.07, 0, -1.58), c = V3(0.02, 0, -1.3), d = V3(-0.02, 0, -1.3), o = { c: P.white, lay: LAY.CLOTH, noAO: true, team: 1 }; m.quad(a, b, c, d, o); m.quad(b, a, d, c, o); m.pop(); }
  } },
  pot: { cap: 48, shadow: true, make: m => { const c = { c: lin('#a8623c'), lay: LAY.PLASTER, noAO: true }; m.cyl(0, -0.15, 0, 0.09, 0.17, 0.13, 9, { ...c, bottom: true, skip: 't' }); m.cyl(0, -0.02, 0, 0.17, 0.085, 0.12, 9, { ...c, skip: 't' }); m.cyl(0, 0.1, 0, 0.085, 0.1, 0.05, 9, c); m.blob(0, 0.17, 0, 0.07, { c: P.ember, lay: LAY.EMBER, nu: 6, nv: 4 }); m.cyl(0, -0.045, 0, 0.176, 0.176, 0.03, 9, { c: P.dirt, lay: LAY.WICKER, noAO: true, skip: 't' }); } },
};
class Prop { // eine Modellsorte mit vielen Instanzen
  constructor(scene, name, mat) {
    const g = GEO[name], m = new Mesher(); m.groundAO = false; m.seed = 3; g.make(m); const geo = m.toGeometry(); this.cap = g.cap; this.n = 0; this.prevN = 0; this._warm = 0; this._rangeM = { start: 0, count: 0 }; this._rangeT = { start: 0, count: 0 }; this.tris = m.triCount;
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(g.cap * 3), 3); this.state = new THREE.InstancedBufferAttribute(new Float32Array(g.cap * 4), 4); for (let i = 0; i < g.cap; i++) this.state.setXYZW(i, 1, 0, 0, hash2(i, 3, 9));
    this.tint.setUsage(THREE.DynamicDrawUsage); this.tint.updateRanges = [this._rangeT]; this.tint.clearUpdateRanges = () => {}; geo.setAttribute('iTeam', this.tint); geo.setAttribute('iState', this.state); this.mesh = new THREE.InstancedMesh(geo, mat, g.cap); this.mesh.name = 'fx-' + name; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.instanceMatrix.updateRanges = [this._rangeM]; this.mesh.instanceMatrix.clearUpdateRanges = () => {}; this.mesh.frustumCulled = false; this.mesh.castShadow = !!g.shadow; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = true; scene.add(this.mesh);
  }
  roh(A, o, c) { if (this.n >= this.cap) return; const M = this.mesh.instanceMatrix.array, m = this.n * 16, t = this.tint.array, q = this.n++ * 3; for (let i = 0; i < 16; i++) M[m + i] = A[o + i]; t[q] = c[0]; t[q + 1] = c[1]; t[q + 2] = c[2]; } // fertige Matrix aus einem Zahlenfeld (Liegendes)
  put(m, c) { if (this.n >= this.cap) return; m.toArray(this.mesh.instanceMatrix.array, this.n * 16); const a = this.tint.array, o = this.n++ * 3; a[o] = c[0]; a[o + 1] = c[1]; a[o + 2] = c[2]; }
  flush() {
    const n = this.n, warm = this._warm < 5;
    if (warm) this._warm++;
    if (n === 0 && this.prevN === 0) { if (!warm && this.mesh.visible) this.mesh.visible = false; return; }
    this.mesh.count = n; this.mesh.visible = n > 0 || warm; this.prevN = n;
    if (n) { this._rangeM.start = 0; this._rangeM.count = n * 16; this.mesh.instanceMatrix.needsUpdate = true; this._rangeT.start = 0; this._rangeT.count = n * 3; this.tint.needsUpdate = true; }
    this.n = 0;
  }
}

// ---------- Bodenspuren ----------
// Je Art zwei Bildebenen: Farbe (Wurzel) + Deckung, danach Hoehe + Glanz
const DEC = ['scorch', 'crater', 'puddle', 'bloodstain', 'footprints', 'rubble', 'pitch'], DS = 128;
const DECAL = {
  scorch: { r: 1, life: 45, tex: (x, y, r, a) => { const k = fbm(x * 2.4 + 5, y * 2.4 + 5, 4, 61), ray = vnoise(cos(a) * 4 + 9, sin(a) * 4 + 9, 7), q = r * (1.25 - 0.55 * ray) + (k - 0.5) * 0.5, A = smooth(0.95, 0.12, q); return [mixc([0.016, 0.013, 0.011], [0.085, 0.072, 0.06], smooth(0.25, 0.75, q + (k - 0.5) * 0.6)), A * (0.72 + 0.5 * k), 0.5 + (k - 0.5) * 0.5, 0]; } },
  crater: { r: 1, life: 60, tex: (x, y, r, a) => { const k = fbm(x * 3 + 5, y * 3 + 5, 4, 71), ray = vnoise(cos(a) * 6 + 9, sin(a) * 6 + 9, 17), q = r + (k - 0.5) * 0.16, bowl = q < 0.5 ? -(1 - (q / 0.5) ** 2) : 0, rim = exp(-(((q - 0.56) / 0.1) ** 2)), A = max(smooth(0.72, 0.6, q), smooth(1.0, 0.55, q * (1.3 - 0.62 * ray)) * 0.85); return [mixc(mixc([0.11, 0.072, 0.04], [0.27, 0.19, 0.11], clamp(rim + 0.4 * k, 0, 1)), [0.045, 0.03, 0.019], smooth(0.5, 0.1, q)), A * (0.85 + 0.3 * k), clamp(0.5 + 0.4 * bowl + 0.42 * rim + 0.12 * (k - 0.5), 0, 1), 0]; } },
  puddle: { r: 0.6, life: 30, tex: (x, y, r, a) => { const k = fbm(x * 1.7 + 5, y * 1.7 + 5, 3, 81), q = r * (1 + 0.9 * (k - 0.5)); return [[0.035, 0.042, 0.045], smooth(0.86, 0.76, q) * 0.86, 0.5, smooth(0.86, 0.72, q)]; } },
  pitch: { r: 0.9, life: 30, tex: (x, y, r, a) => { const k = fbm(x * 2 + 5, y * 2 + 5, 3, 85), ray = vnoise(cos(a) * 4 + 9, sin(a) * 4 + 9, 23), q = r * (1.25 - 0.5 * ray + 0.8 * (k - 0.5)); return [[0.013, 0.010, 0.008], smooth(0.84, 0.76, q) * 0.97, 0.5, smooth(0.86, 0.7, q) * 0.62]; } },
  bloodstain: { r: 0.25, life: 20, tex: (x, y, r) => { let d = r * (1 + 0.8 * (fbm(x * 3 + 4, y * 3 + 4, 3, 91) - 0.5)) - 0.42; for (let i = 0; i < 7; i++) { const w = TAU * hash2(i, 1, 4), l = 0.5 + 0.4 * hash2(i, 2, 4); d = min(d, hypot(x - cos(w) * l, y - sin(w) * l) - 0.05 - 0.07 * hash2(i, 3, 4)); } return [[0.085, 0.018, 0.013], smooth(0.05, -0.05, d) * 0.62, 0.5, 0.25]; } },
  footprints: { r: 0.34, life: 25, tex: (x, y) => { const f = (cx, cy, s) => min(cap(x, y, cx, cy, cx + 0.03 * s, cy + 0.26, 0.12, 0.145), hypot((x - cx) * 1.05, y - cy + 0.24) - 0.115), d = min(f(-0.3, -0.42, -1), f(0.3, 0.42, 1)), k = smooth(0.05, -0.04, d), rim = exp(-(((d - 0.05) / 0.05) ** 2)); return [mixc([0.07, 0.052, 0.036], [0.16, 0.125, 0.09], rim), max(k * 0.62, rim * 0.22), 0.5 - 0.36 * k + 0.2 * rim, 0]; } },
  rubble: { r: 2, life: 45, tex: (x, y, r, a) => { const k = fbm(x * 2.2 + 5, y * 2.2 + 5, 4, 101), w = worley(x * 11 + 20, y * 11 + 20, 111, 0, 0.9), st = smooth(0.12, 0.24, w.f2 - w.f1) * (w.id > 0.42 + 0.5 * r ? 1 : 0), q = r + (k - 0.5) * 0.7, l = 0.5 + 0.5 * ((w.id * 7.3) % 1); return [mixc([0.25, 0.20, 0.14], [0.42 * l, 0.36 * l, 0.27 * l], st), clamp(smooth(0.95, 0.25, q) * (0.5 + 0.3 * k) + st * 0.6 * smooth(1.0, 0.7, q), 0, 0.95), 0.35 + st * (0.5 - 0.4 * w.f1), 0]; } },
};
function mixc(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function makeDecalTex() {
  const n = DEC.length * 2, d = new Uint8Array(DS * DS * 4 * n);
  DEC.forEach((k, l) => { const f = DECAL[k].tex; for (let y = 0; y < DS; y++) for (let x = 0; x < DS; x++) { const u = (x + 0.5) / DS * 2 - 1, v = (y + 0.5) / DS * 2 - 1, r = hypot(u, v), [c, A, h, g] = f(u, v, r, atan2(v, u)), o = (l * 2 * DS * DS + y * DS + x) * 4, p = o + DS * DS * 4, e = smooth(1, 0.93, max(abs(u), abs(v))); for (let i = 0; i < 3; i++) d[o + i] = sqrt(clamp(c[i], 0, 1)) * 255; d[o + 3] = clamp(A, 0, 1) * e * 255; d[p] = clamp(h, 0, 1) * 255; d[p + 1] = clamp(g, 0, 1) * 255; d[p + 3] = 255; } });
  const t = new THREE.DataArrayTexture(d, DS, DS, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const NB = 120, GB = 7, NK = 260, GK = 3; // grosse Flecken mit 7x7, kleine mit 3x3 Stuetzpunkten
class Decals {
  constructor(scene, heightAt, u) {
    const nv = NB * GB * GB + NK * GK * GK, idx = []; this.h = heightAt; this.b = 0; this.k = 0; this.u = u;
    const grid = (base, g) => { for (let y = 0; y < g - 1; y++) for (let x = 0; x < g - 1; x++) { const a = base + y * g + x; idx.push(a, a + g, a + 1, a + 1, a + g, a + g + 1); } };
    for (let i = 0; i < NB; i++) grid(i * GB * GB, GB); for (let i = 0; i < NK; i++) grid(NB * GB * GB + i * GK * GK, GK);
    const geo = this.geo = new THREE.BufferGeometry(); this.at = [['position', 3], ['normal', 3], ['uv', 2], ['dat', 4]].map(([n, s]) => { const a = new THREE.BufferAttribute(new Float32Array(nv * s), s).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }); this.at[3].array.fill(-1); geo.setIndex(idx);
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false }), tex = makeDecalTex(), D = attribute('dat', 'vec4'), v = varying(D), age = varying(u.t.sub(D.y)), lay = v.x.mul(2).add(0.5).floor().toInt(), t = texture(tex, uv()).depth(lay), t2 = texture(tex, uv()).depth(lay.add(1));
    const fade = smoothstep(0, 0.12, age).mul(smoothstep(v.z, v.z.mul(0.65), age)), nz = texture(noiseTex, uv().mul(0.55).add(v.y.mul(0.37))).g.sub(0.5), a = tclamp(t.a.add(nz.mul(0.5).mul(t.a).mul(float(1).sub(t2.g))), 0, 1).mul(v.w).mul(fade), ng = texture(noiseTex, uv().mul(1.7).add(v.y.mul(0.71))).r.sub(0.5), hot = step(v.x, 0.5).mul(smoothstep(7, 0.3, age)).mul(smoothstep(0.034, 0.004, ng.abs())).mul(t.a.mul(t.a));
    m.positionNode = select(u.t.sub(D.y).greaterThan(D.z), vec3(0, -9999, 0), positionLocal); m.vertexNode = pull(positionView, 0.14); m.colorNode = t.rgb.mul(t.rgb); m.opacityNode = a;
    const hx = texture(tex, uv().add(dFdx(uv()))).depth(lay.add(1)).r.sub(t2.r), hy = texture(tex, uv().add(dFdy(uv()))).depth(lay.add(1)).r.sub(t2.r); m.normalNode = bumpFrom(hx, hy, float(0.42)); const vd = normalize(positionWorld.sub(cameraPosition)), fr = tpow(float(1).sub(vd.y.negate().max(0)), 4).mul(0.65).add(0.10); // Pfuetze spiegelt den Himmel
    m.emissiveNode = vec3(1.7, 0.26, 0.02).mul(hot).add(skyColor(vec3(vd.x, vd.y.abs(), vd.z)).mul(fr).mul(smoothstep(0.5, 1.0, t2.g)));
    m.roughnessNode = mix(float(0.95), float(0.14), t2.g.mul(t2.g)); m.receivedShadowNode = shadowWithClouds; this.mesh = new THREE.Mesh(geo, m); this.mesh.name = 'fx-decals'; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 2; this.until = 0; this.mesh.visible = false; scene.add(this.mesh);
  }
  add(kind, x, z, o, now) {
    const k = DEC.indexOf(kind), D = DECAL[kind]; if (k < 0) return; const r = o.r ?? D.r, big = r > 0.45, g = big ? GB : GK, slot = big ? this.b++ % NB : this.k++ % NK, base = big ? slot * GB * GB : NB * GB * GB + slot * GK * GK, a = o.yaw ?? (o.r === undefined && kind === 'footprints' ? 0 : rnd() * TAU), c = cos(a), s = sin(a), [p, n, uvA, dat] = this.at, h = this.h, e = max(0.12, r / g);
    for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) { const q = base + j * g + i, u = i / (g - 1), v = j / (g - 1), lx = (u * 2 - 1) * r, lz = (v * 2 - 1) * r, px = x + c * lx + s * lz, pz = z - s * lx + c * lz, y = h(px, pz), nx = h(px - e, pz) - h(px + e, pz), nz = h(px, pz - e) - h(px, pz + e), l = hypot(nx, 2 * e, nz); p.setXYZ(q, px, (o.y !== undefined ? o.y : y) + 0.015, pz); n.setXYZ(q, nx / l, 2 * e / l, nz / l); uvA.setXY(q, u, v); dat.setXYZW(q, k, now, o.life ?? D.life, o.a ?? 1); }
    for (const at of this.at) { at.addUpdateRange(base * at.itemSize, g * g * at.itemSize); at.needsUpdate = true; }
    this.until = max(this.until, now + (o.life ?? D.life)); this.mesh.visible = true;
  }
  clear() { this.at[3].array.fill(-1); this.at[3].clearUpdateRanges(); this.at[3].needsUpdate = true; this.until = 0; this.mesh.visible = false; }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Quaternion(), _v = V3(), _w = V3(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), WHITE = [1, 1, 1], BLACK = [0, 0, 0], NEUTRAL = [0.86, 0.82, 0.74];
const aim = (m, x, y, z, dx, dy, dz, sx, sy, sz, roll = 0) => { // Matrix mit +z in Flugrichtung
  const l = 1 / max(1e-6, hypot(dx, dy, dz)); dx *= l; dy *= l; dz *= l; let rx = dz, rz = -dx; const h = hypot(rx, rz); if (h < 1e-4) { rx = 1; rz = 0; } else { rx /= h; rz /= h; } let ux = dy * rz, uy = dz * rx - dx * rz, uz = -dy * rx; // u = d x r
  const c = cos(roll), s = sin(roll), ax = rx * c + ux * s, ay = uy * s, az = rz * c + uz * s, bx = ux * c - rx * s, by = uy * c, bz = uz * c - rz * s; const e = m.elements; e[0] = ax * sx; e[1] = ay * sx; e[2] = az * sx; e[3] = 0; e[4] = bx * sy; e[5] = by * sy; e[6] = bz * sy; e[7] = 0; e[8] = dx * sz; e[9] = dy * sz; e[10] = dz * sz; e[11] = 0; e[12] = x; e[13] = y; e[14] = z; e[15] = 1; return m; };
const gx = p => p.x ?? p[0], gy = p => p.y ?? p[1], gz = p => p.z ?? p[2];

export class Fx {
  // opts: heightAt(x,z), atmos (sonst Lichter aus der Szene), max Teilchen, lights 0..6, blood true/false, density 0..1, onHit(kind,x,y,z) z. B. fuer Klang und Kamerastoss
  constructor(scene, opts = {}) {
    this.scene = scene; this.heightAt = opts.heightAt || (() => 0); this.atmos = opts.atmos || null; this.max = min(6000, opts.max || 6000); this.blood = opts.blood ?? true; this.density = opts.density ?? 1; this.onHit = opts.onHit || null; this.light = 1;
    this.t = 0; this.frame = 0; this.n = 0; this.dry = 1; this.hell = 0; this.wx = this.wz = 0; this.F = new Float32Array((this.max + 1) * ST); this.key = new Uint16Array(this.max); this.ord = new Uint16Array(this.max); this.cnt = new Uint32Array(1025); this.dep = new Float32Array(this.max);
    this.near = new Map(); this.em = new Map(); this.todo = []; this.runs = []; this.pulses = []; this.treffer = null; this.shots = []; this.once = []; this.hits = []; this.stuck = []; this.cam = false; this.eye = new THREE.Vector3(); this.bodies = []; this.stats = { particles: 0, sources: 0, shots: 0, bodies: 0, ms: 0 };
    // Teilchen
    const u = this.u = uni(), geo = new THREE.InstancedBufferGeometry(); const k8 = 0.41422; // Achteck: Runde Bilder sparen die leeren Ecken, ein Sechstel weniger gerechnete Bildpunkte in dichtem Rauch. Gestreckte und liegende Bilder brauchen ihre Ecken und benutzen das Quadrat in uv
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-k8, -1, 0, k8, -1, 0, 1, -k8, 0, 1, k8, 0, k8, 1, 0, -k8, 1, 0, -1, k8, 0, -1, -k8, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, -1, 1, 1, 1, 1, -1, 1, -1, 1, -1, -1], 2)); geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
    this._fbRange = { start: 0, count: 0 }; this._ubRange = { start: 0, count: 0 }; this._warm = 0;
    this.fb = new THREE.InstancedInterleavedBuffer(new Float32Array(this.max * 10), 10).setUsage(THREE.DynamicDrawUsage); this.fb.updateRanges = [this._fbRange]; this.fb.clearUpdateRanges = () => {};
    this.ub = new THREE.InstancedInterleavedBuffer(new Uint8Array(this.max * 12), 12).setUsage(THREE.DynamicDrawUsage); this.ub.updateRanges = [this._ubRange]; this.ub.clearUpdateRanges = () => {};
    for (const [n, s, o] of [['iP', 4, 0], ['iD', 4, 4], ['iX', 2, 8]]) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.fb, s, o)); for (const [n, o] of [['iC', 0], ['iM', 4], ['iN', 8]]) geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.ub, 4, o, true));
    geo.instanceCount = 0; this.geo = geo; this.mesh = new THREE.Mesh(geo, makeParticleMaterial(u)); this.mesh.onBeforeRender = (r, sc, cam) => this.daylight(cam); // erst hier: die Maschine aendert das Licht bei Blitzen kurz vor dem Bild
    this.mesh.name = 'fx-teilchen'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.visible = true; scene.add(this.mesh);
    // Modelle, Bodenspuren, Brandlichter (Zahl bleibt fest, damit nie neu uebersetzt wird)
    const mat = this.mat = makeBuildMaterial({ instanced: true, bump: 0.02, einfach: true }); this.prop = {}; for (const k in GEO) this.prop[k] = new Prop(scene, k, mat);
    this.dec = new Decals(scene, this.heightAt, u);
    this.brand = new Brandlicht(clamp(opts.lights ?? NL, 0, NL)); scene.add(this.brand); this.lamps = this.brand.lampen.map((l, i) => ({ l, x: 0, y: -50, z: 0, I: 0, aim: 0, sd: i * 7.3, used: false }));
  }
  gnd(x, z, y) { const h = this.heightAt(x, z); return abs(h - y) < 1.2 ? h : y; }          // Boden, solange der Effekt in Bodennaehe spielt
  dunkel(c, c2) { const s = this.hell; return s < 0.02 ? c : mixc(c, c2, s); } // kraeftigere Farbe vor hellem Schnee
  tritte(w, view, dt) { schrittstaub(this, w, view, dt, FX); } // Staub, Schlamm, Schnee und Spritzer unter allen, die sich bewegen
  seite(w, r) { const d = U.sunDir.value; return 0.72 + 0.42 * r * (cos(w) * d.x + sin(w) * d.z) / max(0.2, hypot(d.x, d.z)); } // Lage in der Rauchsäule: der Sonne zugewandt hell, abgewandt im Schatten der Säule
  snowy(c, k) { const s = U.snow.value * k; return s < 0.02 ? c : mixc(c, C.rime, min(1, s)); }

  // ---------- Teilchen anlegen ----------
  p(t, x, y, z, vx, vy, vz, life, s0, s1, c, a) {
    const s = SL[t], F = this.F, o = (this.n < this.max ? this.n++ : this.max) * ST; // voller Topf: letzter Platz ist der Papierkorb
    F[o] = x; F[o + 1] = y; F[o + 2] = z; F[o + 3] = vx; F[o + 4] = vy; F[o + 5] = vz; F[o + AGE] = 0; F[o + LIFE] = life; F[o + S0] = s0; F[o + S1] = s1; F[o + ROT] = s.face === 0 && s.n > 1 ? rnd() * TAU : 0; F[o + SPIN] = s.n > 1 ? rs(0.35) : 0; F[o + R] = sqrt(c[0]); F[o + G] = sqrt(c[1]); F[o + B] = sqrt(c[2]); F[o + A] = a;
    F[o + SEED] = rnd(); F[o + GY] = s.hit || s.soft > 0.05 ? this.heightAt(x, z) : -99; F[o + HEAT] = 0; F[o + PH] = s.face === 4 ? rnd() * TAU : 0; F[o + KIND] = t; F[o + TEX] = s.tex + (s.n > 1 ? (rnd() * s.n) | 0 : 0); F[o + RISE] = 0; F[o + GLOW] = s.glow; F[o + SEITE] = 1; if (s.face === 4) { F[o + ROT] = rnd() * TAU; F[o + SPIN] = rs(9); } return o;
  }
  move(o, s, dt, k) {
    const F = this.F, sd = F[o + SEED];
    if (s.path) { const a = this.t * (2.2 + sd * 2.6) + sd * 90, r = F[o + PH]; F[o] = F[o + VX] + r * (sin(a) + 0.45 * sin(a * 2.7 + 1)); F[o + 1] = F[o + VY] + r * 0.6 * sin(a * 1.7 + sd * 7); F[o + 2] = F[o + VZ] + r * (cos(a * 1.13) + 0.45 * cos(a * 2.3 + 2)); F[o + ROT] = a; return; } // Fliegen kreisen um ihren Haufen
    const w = s.wind ? s.wind * min(1, 0.45 + max(0, F[o + 1] - max(F[o + GY], -2)) * 0.08) * (0.72 + 0.95 * boeAn(F[o], F[o + 2])) : 0; let vx = F[o + 3], vy = F[o + 4], vz = F[o + 5];
    vx += (this.wx * w - vx) * k; vz += (this.wz * w - vz) * k; vy += (F[o + RISE] - vy) * k + s.g * dt;
    if (s.turb) { const q = s.turb * dt, a = this.t * 1.7 + sd * 60 + F[o + 1] * 0.9; vx += sin(a) * q; vz += cos(a * 1.13 + sd * 9) * q; if (s.face === 4) { vy += sin(a * 2.3) * q * 0.5; } }
    let y = F[o + 1] + vy * dt; F[o] += vx * dt; F[o + 2] += vz * dt; F[o + ROT] += F[o + SPIN] * dt * (s.face === 4 ? 0.4 : 1); F[o + PH] += F[o + SPIN] * dt * (s.face === 4 ? 1 : 0);
    if (s.hit) { const g = F[o + GY] + F[o + S0] * 0.5; if (y < g) { y = g; if (s.hit === 1) F[o + AGE] = 1e9; else if (s.hit === 2 && vy < -1.3) { vy *= -0.36; vx *= 0.55; vz *= 0.55; F[o + SPIN] *= 0.6; } else { vx = vy = vz = 0; F[o + SPIN] = 0; F[o + PH] = 0.9; } } }
    F[o + 1] = y; F[o + 3] = vx; F[o + 4] = vy; F[o + 5] = vz;
  }

  // ---------- Dauerquellen ----------
  // list: [{ id, kind, x, y, z, s, … }]. Darf jedes Bild oder nur bei Aenderung kommen, Wiedererkennung ueber id. Zusaetze: c Farbe [r,g,b] linear (chimney, dustwork), dark 1 (chimney), smoke 0..1 Rauchmenge (fire), h Fallhoehe (fountain), h und r beim kesselfeuer, dazu glut 0..1: so weit ist es heruntergebrannt (s enthält das schon)
  emitters(list) {
    const M = this.em, f = ++this.stamp || (this.stamp = 1), W = this.near, cell = e => (e.x / 4 | 0) * 4096 + (e.z / 4 | 0);
    W.clear(); for (const e of list) if (e.kind === 'fire' && e.smoke === undefined) { const k = cell(e); W.set(k, (W.get(k) || 0) + 1); } // dichte Brandherde teilen sich eine Rauchsaeule, sonst verschwindet das Gefecht im Qualm
    for (const e of list) {
      if (e.stoss) { if (this.n < this.max * 0.88) this.burst(e.stoss, e.x, e.y, e.z, e); continue; } // einzelner Schlag am Werkstück (werkstueck.js)
      if (e.werk) {
        if (this.n < this.max * 0.88 && this.sees(e.x, e.y, e.z, 1)) werkstoss(this, e);
        continue;
      }
      const D = e.schale ? SCHALENRAUCH : EMIT[e.kind]; if (!D) continue; let q = M.get(e.id); if (!q || q.kind !== e.kind) { q = { id: e.id, kind: e.kind, D, a: new Float32Array(D.j.length), sd: rnd(), cold: !e.schale, off: 9, fl: 1, vis: false, stamp: 0, x: 0, y: 0, z: 0, s: 1, c: undefined, h: undefined, r: undefined, glut: 1, dark: 0, smoke: 1, I: 0 }; for (let i = 0; i < q.a.length; i++) q.a[i] = rnd(); M.set(e.id, q); } q.x = e.x; q.y = e.y; q.z = e.z; q.s = e.s ?? D.S ?? 1; q.c = e.c; q.h = e.h; q.r = e.r; q.glut = e.glut ?? 1; q.dark = e.dark; q.smoke = e.smoke ?? (e.kind === 'fire' ? min(1, 1.7 / W.get(cell(e))) : 1); q.stamp = f; }
    for (const [id, q] of M) if (q.stamp !== f) M.delete(id);
  }
  feed(dt, cam) {
    const room = clamp((this.max * 0.94 - this.n) / (this.max * 0.35), 0.12, 1) * this.density, cp = cam ? cam.position : null; let act = 0;
    for (const e of this.em.values()) {
      let k = room; e.vis = true;
      if (cam) { const d = hypot(e.x - cp.x, e.y - cp.y, e.z - cp.z); _sp.center.set(e.x, e.y + 1.5, e.z); _sp.radius = 5 + e.s * 2; e.vis = _fr.intersectsSphere(_sp); if (d > 95) k *= clamp(1.9 - d / 105, 0.35, 1); }
      e.I = e.D.L ? e.D.L(e.s, e) : 0; if (e.I) e.fl = 0.86 + 0.2 * sin(this.t * 9.3 + e.sd * 40) * sin(this.t * 5.1 + e.sd * 17) + 0.12 * sin(this.t * 23 + e.sd * 9);
      if (!e.vis) { e.off += dt; if (e.off > 2.5) e.cold = true; continue; }
      e.off = 0; act++; const J = e.D.j;
      for (let i = 0; i < J.length; i++) {
        const [rate, life, fn] = J[i], q = rate(e.s) * k;
        if (e.cold) for (let N = floor(q * life * 0.8), c = N; c > 0; c--) { const n = this.n; fn(this, e, e.s); for (let j = n; j < this.n; j++) this.warm(j * ST, (c - rnd()) / N); } // Vorlauf: Rauch steht schon da, wenn man hinsieht
        else for (e.a[i] += q * dt; e.a[i] >= 1; e.a[i]--) fn(this, e, e.s);
      }
      e.cold = false; if (e.D.each) e.D.each(this, e, e.s);
    }
    this.stats.sources = act;
  }
  warm(o, f) { const F = this.F, s = SL[F[o + KIND]]; if (s.path) { F[o + AGE] = f * F[o + LIFE]; return; } const T0 = f * F[o + LIFE] * 0.95, h = 0.12, k = 1 - exp(-s.drag * h); for (let t = 0; t < T0; t += h) { this.move(o, s, h, k); if (F[o + AGE] > 1e8) return; } F[o + AGE] = T0; }

  // ---------- Einmaliges ----------
  burst(kind, x, y, z, o = {}) { const f = BURST[kind]; if (!f || (ECHO[kind] && this.landed(x, z)) || (SMALL[kind] && !this.sees(x, y, z, 2.5))) return; f(this, x, y, z, o, o.s ?? (o.r ? clamp(o.r * 0.6, 0.6, 2.4) : 1)); }
  // Pfeile und Speere: nah massstabsgetreu, fern groesser, damit man sie ueber das ganze Schlachtfeld verfolgen kann
  // Dicke eines Schafts: nah so schlank wie der Pfeil auf dem Bogen, mit der Entfernung dicker, damit ein Hagel aus der Spielkamera zu sehen bleibt. Dieselbe Kurve rechnet der Vorrat in sturm-treffer.js auf der Grafikkarte
  schlank(d, spiess) { const u = spiess ? 0.42 : ARROW_SIZE.nearWidth; return d < 42 ? lerp(u, 0.924, clamp((d - 9) / 33, 0, 1)) : sqrt(clamp(0.54 + (d - 20) / 70, 0.54, 1.3)); }
  weit(x, y, z) { const e = this.eye; return this.cam ? hypot(x - e.x, y - e.y, z - e.z) : 38; }
  shaftLength(S, scale) { return S === SHOT.arrow || S === SHOT.firearrow ? max(ARROW_SIZE.nearLength, scale) : scale; }
  dart(S, x, y, z) { if (!S.sc || S.spin) return 1; const e = this.eye; return this.cam ? clamp(0.54 + (hypot(x - e.x, y - e.y, z - e.z) - 20) / 70, 0.54, 1.3) : 0.8; }
  sees(x, y, z, r) { if (!this.cam) return true; _sp.center.set(x, y, z); _sp.radius = r; return _fr.intersectsSphere(_sp); }
  // Schlaegt hier gerade ein eigenes Geschoss ein? Dann zeigt es seinen Aufschlag selbst, die Meldung der Simulation waere doppelt
  landed(x, z) { const near = (a, b) => (a - x) ** 2 + (b - z) ** 2 < 1.5; for (const h of this.hits) if (this.t - h.t < 0.7 && near(h.x, h.z)) return true; for (const s of this.shots) if (s.S.splash && s.T - s.t < 0.7 && near(s.x1, s.z1)) return true; return false; }
  // Ereignis der Simulation: { k:'fx', id, x, y, z, … } oder { k:'proj', id, a, b, t: Ticks, fire }. Liefert true, wenn es hierher gehoerte
  event(e, tick = 0.1) { if (e.k === 'proj') { this.projectile(e.id, e.a, e.b, (e.t || 10) * tick, e); return true; } if (e.k !== 'fx') return false; if (e.id === 'dust' && !e.w) this.burst('schwaden', e.x, e.y ?? this.heightAt(e.x, e.z), e.z, { w: 0.9, d: 0.9, s: 0.7, erde: 3 }); /* Aufprall eines Reiters, fallende Leiter */ else if (BURST[e.id]) this.burst(e.id, e.x, e.y ?? this.heightAt(e.x, e.z), e.z, e); else if (DECAL[e.id]) this.decal(e.id, e.x, e.z, e); return true; }
  later(t, fn) { this.todo.push({ t, fn }); }
  run(dur, fn) { this.runs.push({ t: 0, dur, fn, a: 0 }); }
  pulse(x, y, z, I, dur) { this.pulses.push({ x, y, z, I, t: 0, dur }); }
  decal(kind, x, z, o = {}) { if (o.y !== undefined || this.heightAt(x, z) > -0.37) this.dec.add(kind, x, z, o, this.t); } // nicht auf Wasser
  debris(g, x, y, z, vx, vy, vz, sc, tint = WHITE, life = 4) {
    const B = this.bodies; if (B.length > 300) { let j = B.findIndex(b => b.rest); if (j < 0) j = 0; B[j] = B[B.length - 1]; B.pop(); }
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rs(3), rs(3), rs(3))); B.push({ g, x, y, z, vx, vy, vz, q, ax: rs(9), ay: rs(5), az: rs(9), sx: sc[0], sy: sc[1], sz: sc[2], r: g === 'beam' ? 0.065 * sc[1] : min(sc[0], sc[1], sc[2]) * 0.8, t: 0, life, tint, rest: false });
  }

  // ---------- Geschosse ----------
  // a, b: [x,y,z] oder {x,y,z}; secs Flugzeit; o: { fire, team:[r,g,b], arc, n, spread, hit:'unit'|'wall'|'water'|'none', stick, impact:false }
  projectile(kind, a, b, secs = 1, o = {}) {
    if (kind === 'oil') return this.pour(a, b, secs, o); if (o.fire) kind = { arrow: 'firearrow', spear: 'firebolt', bolt: 'firearrow' }[kind] || kind;
    const S = SHOT[kind] || SHOT.arrow, n = o.n ?? S.n ?? 1, sp = o.spread ?? S.spread ?? 0;
    for (let i = 0; i < n; i++) {
      const w = rnd() * TAU, r = i ? sqrt(rnd()) * sp : 0, x0 = gx(a) + (i ? rs(0.2) : 0), y0 = gy(a) + (i ? rs(0.2) : 0), z0 = gz(a) + (i ? rs(0.2) : 0), x1 = gx(b) + cos(w) * r, z1 = gz(b) + sin(w) * r, y1 = i ? this.gnd(x1, z1, gy(b)) : gy(b), d = hypot(x1 - x0, z1 - z0);
      this.shots.push({ S, x0, y0, z0, x1, y1, z1, d, H: (o.arc ?? S.arc) * d * (i ? rr(0.9, 1.1) : 1), t: -i * 0.05 - (o.warte || 0), v: i * 0.05 + (o.warte || 0), w: S.dreh ? rr(...S.dreh) : S.spin || 5, T: max(0.05, secs), k: i ? rr(0.75, 1.25) : 1, roll: rnd() * TAU, tint: o.team || (S.r ? pick(ROCKS) : NEUTRAL), o, px: x0, py: y0, pz: z0, a: rnd() });
    }
  }
  // treffer = Baustein js/render/sturm-treffer.js: kennt Wände, Dächer und Figuren, bestimmt den Aufschlag selbst und lässt die Bahn notfalls über das gemeldete Ziel hinaus weiterlaufen
  fly(dt) {
    const L = this.shots, H = this.treffer;
    for (let i = L.length - 1; i >= 0; i--) {
      const s = L[i], S = s.S; s.t = H && s.o.takt !== undefined ? H.zeit(s) : s.t + dt; const u = s.t / s.T; if (u < 0) { if (H && s.o.los) H.vorher(s); continue; } if (u >= 1 && !H) { L[i] = L[L.length - 1]; L.pop(); this.impact(s); continue; }
      const x = lerp(s.x0, s.x1, u), z = lerp(s.z0, s.z1, u), y = lerp(s.y0, s.y1, u) + 4 * s.H * u * (1 - u), dx = s.x1 - s.x0, dy = s.y1 - s.y0 + 4 * s.H * (1 - 2 * u), dz = s.z1 - s.z0, l = hypot(dx, dy, dz) || 1, v = l / s.T, zk = this.dart(S, x, y, z), shaft = this.shaftLength(S, zk), zr = S.sc ? this.schlank(this.weit(x, y, z), S.g === 'spear') : 1;
      if (H && H.bahn(s, u, x, y, z, dx / l, dy / l, dz / l)) { L[i] = L[L.length - 1]; L.pop(); continue; }
      if (S.schatten) { const g = H ? H.grund(x, z, y) : this.heightAt(x, z), k = 1 / (1 + 0.075 * max(0, y - g)), q = S.r * s.k * (1.5 + 1.5 * k); this.p(T.schatten, x, g + 0.05, z, 0, 0, 0, 0, q, q, BLACK, S.schatten * (0.4 + 0.6 * k)); } // Fleck senkrecht darunter: wird kräftiger, je näher der Stein kommt, und sagt voraus, wo er einschlägt
      if (S.r || S.spin) { const r = (S.r || 1) * s.k; _e.setFromAxisAngle(_v.set(dz / l, 0.25, -dx / l).normalize(), s.roll + s.t * s.w); _m.compose(_w.set(x, y, z), _e, _v.set(r, r * (S.r ? 0.93 : 1), r)); } else aim(_m, x, y, z, dx, dy, dz, S.sc[0] * zr, S.sc[1] * zr, S.sc[2] * shaft, s.roll + s.t * 9);
      this.prop[S.g].put(_m, s.tint); if (!this.sees(x, y, z, 2)) { s.px = x; s.py = y; s.pz = z; continue; }
      const ux = dx / l, uy = dy / l, uz = dz / l;
      if (S.tail && s.t > 0.04) {
        const e = (S.g === 'arrow' ? 0.8 : 1.4) * S.sc[2] * shaft, wd = 0.047 * S.sc[0] * zr * (1.85 * zk - 0.2);
        // Keep the aspect ratio below 50, where the shader switches to a foot anchor.
        const h = min(S.tail * (0.6 + 0.6 * zk), v * s.t * 0.6, S.g === 'arrow' ? 96 * wd : Infinity);
        const o = this.p(T.trail, x - ux * (0.5 * h + e), y - uy * (0.5 * h + e), z - uz * (0.5 * h + e), ux, uy, uz, 0, wd, wd, this.dunkel(FEDER, C.trailS), 0.6 + 0.32 * min(1, zk));
        this.F[o + PH] = h / (2 * wd);
      }
      if (S.fire) { // Flamme weht nach hinten, dahinter Leuchtspur, Funken und duenner Qualm
        const q = S.fire * (0.62 + 0.38 * zk), back = S.g === 'pot' ? 0 : 0.1, bx = x - ux * back, by = y - uy * back + (S.g === 'pot' ? 0.12 : 0), bz = z - uz * back, h = min(q * 9, v * s.t * 0.7); let o = this.p(T.blaze, bx - ux * h * 0.5, by - uy * h * 0.5, bz - uz * h * 0.5, ux, uy, uz, 0, 0.42 * q, 0.1, C.burn, 0.5); this.F[o + PH] = h / (0.84 * q);
        for (let i = 0; i < 2; i++) { const g = i ? 0.68 : 1; o = this.p(T.comet, bx + ux * q * 0.3, by + uy * q * 0.3, bz + uz * q * 0.3, -ux, -uy + 0.22, -uz, 0, q * 0.62 * g, 0.1, i ? WHITE : [0.94, 0.72, 0.6], 1); this.F[o + PH] = 1.5; this.F[o + SEED] = (s.roll * 0.13 + i * 0.37) % 1; } halo(this, bx, by, bz, q * 2.4, 0.55);
        for (s.a += dt * (16 + 40 * q); s.a > 1; s.a--) { const e = rnd(), px = lerp(s.px, bx, e) - ux * q, py = lerp(s.py, by, e) - uy * q, pz = lerp(s.pz, bz, e) - uz * q; if (rnd() < 0.55) { const g = this.p(T.soot, px, py + 0.05, pz, ux * 0.6 + rs(0.1), 0.25, uz * 0.6 + rs(0.1), rr(0.6, 1.2), 0.08 + 0.2 * q, 0.2 + 0.7 * q, C.sootL, 0.34); this.F[g + RISE] = 0.3; this.F[g + HEAT] = 0.3; } else { const g = this.p(T.ember, px, py, pz, ux * v * 0.3 + rs(0.4), rs(0.3), uz * v * 0.3 + rs(0.4), rr(0.3, 0.8), 0.028, 0.012, C.ember, 1); this.F[g + RISE] = -0.3; } }
        s.px = bx; s.py = by; s.pz = bz; if (S.fire > 0.27) this.once.push([bx, by + 0.4, bz, 34 * q]);
        H?.schweif?.(s, u, x, y, z);
      } else if (S.r && H?.schweif) H.schweif(s, u, x, y, z); else if (S.dust) for (s.a += dt * 95; s.a > 1; s.a--) { const e = rnd() * dt / s.T; this.p(T.dust, x - dx * e + rs(0.07), y - dy * e + rs(0.07), z - dz * e + rs(0.07), dx / s.T * 0.12, 0, dz / s.T * 0.12, rr(0.4, 1.2), 0.08 * S.dust, 0.19 * S.dust, C.pale, 0.13); }
    }
  }
  // Ohne o.hit gilt: Ziel am Boden = Boden (Pfeil bleibt stecken), sonst eine Figur (Pfeil verschwindet). 'wall' = steckt in Mauer oder Haus
  impact(s) {
    const { S, x1: x, z1: z, o } = s, g = this.heightAt(x, z), heavy = S.r || S.g === 'pot', low = s.y1 < g + (heavy ? 0.75 : 0.3), hit = o.hit || (low ? (g < -0.37 ? 'water' : 'ground') : 'unit'), y = low && heavy ? max(g + 0.05, min(s.y1, g + 0.2)) : s.y1, dx = s.x1 - s.x0, dy = s.y1 - s.y0 - 4 * s.H, dz = s.z1 - s.z0, l = hypot(dx, dy, dz) || 1, dir = [dx / l, dy / l, dz / l];
    if (S.splash) { this.hits.push({ x, z, t: this.t }); if (this.hits.length > 24) this.hits.shift(); } if (this.onHit) this.onHit(S.hit, x, y, z, hit); if (hit === 'none') return; if (hit === 'water') return this.burst('splash', x, max(y, -0.35), z, { s: S.r ? 0.6 + S.r * 4 : 0.4 });
    if (S.stick && hit !== 'unit') { if (this.stuck.length > 330) this.stuck.shift(); this.stuck.push({ S, x: x + dir[0] * 0.09, y: y + dir[1] * 0.09, z: z + dir[2] * 0.09, dx: dir[0], dy: dir[1], dz: dir[2], t: 0, life: (o.stick ?? S.stick) * rr(0.85, 1.15), roll: s.roll + s.T * 9, tint: s.tint, a: 0 }); }
    if (o.impact === false) return; const big = S.hs || 1; if (heavy || this.sees(x, y, z, 2.5)) { BURST[S.hit](this, x, y, z, { dir }, big); if (hit === 'unit' && !heavy && rnd() < 0.4) BURST.blood(this, x, y, z, { dir }, 0.5); } if (S.crater && low) { this.decal('crater', x, z, { r: S.crater * rr(0.85, 1.15) }); BURST.dust(this, x, g, z, { w: S.crater, d: S.crater, c: C.earth }, 1.5 * S.crater); }
  }
  // Pechguss: zaehe Straehnen kippen von a nach b, unten Lache, mit o.fire sofort Feuer
  pour(a, b, secs, o) {
    const x0 = gx(a), y0 = gy(a), z0 = gz(a), x1 = gx(b), y1 = gy(b), z1 = gz(b), tf = sqrt(2 * max(0.2, y0 - y1) / 9), vx = (x1 - x0) / tf, vz = (z1 - z0) / tf, dur = max(0.7, secs);
    // erst ein Schwall, der als Masse kippt, dann Fäden, die abreißen; ein Fünftel spritzt als Tropfen zur Seite
    this.run(dur, (dt, k, e) => { const voll = k < 0.28 ? 1 : exp(-(k - 0.28) * 4.2); for (e.a += dt * 230 * voll * this.density; e.a > 1; e.a--) { const f = rnd() * dt, tr = rnd() < 0.2, dick = !tr && rnd() < 0.55 * voll, br = tr ? 0.55 : 0.07 + 0.1 * voll, q = this.p(tr ? T.ooze : dick ? T.schwall : T.faden, x0 + rs(0.05 + 0.1 * voll) + vx * f, y0 + rs(0.06), z0 + rs(0.05 + 0.1 * voll) + vz * f, vx * rr(0.9, 1.08) + rs(br), tr ? rr(0, 0.9) : rs(0.25), vz * rr(0.9, 1.08) + rs(br), tf * (tr ? 1.3 : 1.12), tr ? rr(0.02, 0.035) : dick ? rr(0.13, 0.22) : rr(0.05, 0.09), tr ? 0.02 : dick ? rr(0.16, 0.26) : rr(0.03, 0.06), C.oil, dick ? 0.95 : 0.98); if (o.fire && rnd() < (dick ? 0.2 : 0.4)) this.F[q + HEAT] = rr(0.5, 1.4); } if (rnd() < dt * 9) { const q = this.p(T.steam, x0, y0 + 0.1, z0, rs(0.2), 0.5, rs(0.2), 1.3, 0.14, 0.42, C.sootL, 0.36); this.F[q + RISE] = 0.5; } });
    this.later(tf * 0.95, () => { if (!o.spread) this.decal('pitch', x1, z1, { r: 0.95, life: 26 }); this.run(dur, (dt, k, e) => { for (e.a += dt * 34 * this.density; e.a > 1; e.a--) { const w = rnd() * TAU, q = this.p(T.ooze, x1, y1 + 0.08, z1, cos(w) * rr(0.6, 1.7), rr(0.8, 2.2), sin(w) * rr(0.6, 1.7), 0.7, 0.032, 0.03, C.oil, 0.95); if (o.fire) this.F[q + HEAT] = 1; if (rnd() < 0.2) this.p(T.steam, x1 + rs(0.4), y1 + 0.1, z1 + rs(0.4), rs(0.4), 0.7, rs(0.4), 1.2, 0.15, 0.5, C.sootL, 0.3); } }); if (o.fire && !o.spread) this.burst('pitchfire', x1, y1, z1, { s: 1.15, secs: 1.6 }); if (this.onHit) this.onHit('oil', x1, y1, z1, 'ground'); });
  }
  models(dt) {
    for (let i = this.stuck.length - 1; i >= 0; i--) { // Steckende Pfeile zittern kurz nach und verschwinden am Ende
      const s = this.stuck[i], S = s.S; s.t += dt; if (s.t > s.life) { this.stuck.splice(i, 1); continue; } const w = sin(s.t * 48) * exp(-s.t * 8) * 0.13, k = smooth(s.life, s.life - 0.6, s.t), zk = k * this.shaftLength(S, min(S.g === 'arrow' ? 0.8 : 1.3, this.dart(S, s.x, s.y, s.z))), zr = k * min(S.g === 'arrow' ? ARROW_SIZE.stuckWidth : 1.3, this.schlank(this.weit(s.x, s.y, s.z), S.g === 'spear')); aim(_m, s.x, s.y - (1 - k) * 0.1, s.z, s.dx, s.dy + w, s.dz, S.sc[0] * zr, S.sc[1] * zr, S.sc[2] * zk, s.roll); this.prop[S.g].put(_m, s.tint);
      if (S.fire && s.t < 2.6) { const f = 1 - s.t / 2.6; halo(this, s.x, s.y + 0.1, s.z, S.fire * 2.2, 0.5 * f); for (s.a += dt * 16 * f; s.a > 1; s.a--) flame(this, s.x - s.dx * 0.12, s.y - s.dy * 0.12, s.z - s.dz * 0.12, S.fire * (0.5 + 0.5 * f)); }
    }
    const B = this.bodies, h = this.heightAt;
    for (let i = B.length - 1; i >= 0; i--) { // Truemmer: fallen, springen, rollen aus, versinken
      const b = B[i]; b.t += dt; if (b.t > b.life) { B[i] = B[B.length - 1]; B.pop(); continue; }
      if (!b.rest) {
        b.vy -= 9.5 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const w = hypot(b.ax, b.ay, b.az); if (w > 0.01) { _e.setFromAxisAngle(_v.set(b.ax / w, b.ay / w, b.az / w), w * dt); b.q.premultiply(_e); }
        const g = h(b.x, b.z) + b.r; if (b.y < g) {
          b.y = g; if (b.vy < -1) { const gx = h(b.x - 0.3, b.z) - h(b.x + 0.3, b.z), gz = h(b.x, b.z - 0.3) - h(b.x, b.z + 0.3); b.vx = b.vx * 0.6 + gx * 1.5; b.vz = b.vz * 0.6 + gz * 1.5; b.vy *= -0.3; b.ax *= 0.6; b.ay *= 0.5; b.az *= 0.6; } else { b.vy = 0; b.vx *= 1 - min(1, 5 * dt); b.vz *= 1 - min(1, 5 * dt); b.ax *= 1 - min(1, 6 * dt); b.ay *= 1 - min(1, 6 * dt); b.az *= 1 - min(1, 6 * dt); if (hypot(b.vx, b.vz) < 0.12) b.rest = true; }
          if (b.g === 'beam') { _v.set(1, 0, 0).applyQuaternion(b.q); const k = min(1, 9 * dt), a = -Math.asin(clamp(_v.y, -1, 1)) * k; _w.set(-_v.z, 0, _v.x).normalize(); _e.setFromAxisAngle(_w, a); b.q.premultiply(_e); if (abs(_v.y) > 0.05) b.rest = false; } // Balken kippen flach
        }
      }
      const k = smooth(b.life, b.life - 0.9, b.t); _m.compose(_w.set(b.x, b.y - (1 - k) * (b.r * 2 + 0.05), b.z), b.q, _v.set(b.sx, b.sy, b.sz)); this.prop[b.g].put(_m, b.tint);
    }
    for (const k in this.prop) this.prop[k].flush();
  }

  // ---------- Brandlicht: staerkste Quellen in Kameranaehe, benachbarte Feuer teilen sich ein Licht ----------
  lights(dt, fx, fz, focus, cut) {
    const L = this.lamps, u = this.u, P = this.cand || (this.cand = []); let n = 0; if (!L.length) return;
    // Release the previous shot's lamps on a hard cut. Waiting for them
    // to fade out can leave the new subjects unlit for over a second.
    if (cut) for (const lamp of L) lamp.I = 0;
    const snap = cut || this.frame < 3;
    // A level dialogue camera can point well past the actors. Rank nearby
    // sources by their reach at the subject, widening the area for long shots.
    const spread = focus ? clamp(this.eye.distanceToSquared(focus) * 0.5, 9, 300) : 300;
    const add = (x, y, z, I, fast) => { const d = (x - fx) ** 2 + (z - fz) ** 2 + (focus ? (y - focus.y) ** 2 : 0); if (d > 6400) return; const w = I / (1 + d / spread); let c = P[n]; if (!c) c = P[n] = {}; n++; c.x = x; c.y = y; c.z = z; c.I = I; c.w = w; c.fast = fast; };
    for (const e of this.em.values()) if (e.I > 0 && n < 400) {
      // Match the visible torch halo in close shots. The offset for large
      // fires would place the light almost a whole figure above the flame.
      const y = focus && e.kind === 'torch' ? e.y + 0.3 * e.s : e.y + 0.85 + 0.45 * e.s;
      add(e.x, y, e.z, e.I * e.fl, false);
    }
    for (let i = this.pulses.length - 1; i >= 0; i--) { const p = this.pulses[i]; p.t += dt; if (p.t > p.dur) { this.pulses.splice(i, 1); continue; } add(p.x, p.y, p.z, p.I * (1 - p.t / p.dur) ** 1.4, true); } for (const q of this.once) add(q[0], q[1], q[2], q[3], true); this.once.length = 0;
    if (n === 0) { let active = false; for (let i = 0; i < L.length; i++) if (L[i].I > 0 || L[i].aim > 0) { active = true; break; } if (!active) return; }
    const V = this.pick || (this.pick = []), vpool = this._vpool || (this._vpool = Array.from({ length: L.length }, () => ({ x: 0, y: 0, z: 0, I: 0, fast: false, got: false }))); V.length = 0;
    const A2 = this._A2 || (this._A2 = []); A2.length = n; for (let i = 0; i < n; i++) A2[i] = P[i]; A2.sort((a, b) => b.w - a.w);
    for (let i = 0; i < n; i++) { const c = A2[i]; let m = null; for (let j = 0; j < V.length; j++) { const v = V[j]; if ((v.x - c.x) ** 2 + (v.y - c.y) ** 2 + (v.z - c.z) ** 2 < 6.5) { m = v; break; } } if (m) { const k = c.I / (m.I + c.I) * 0.5; m.x = lerp(m.x, c.x, k); m.y = lerp(m.y, c.y, k); m.z = lerp(m.z, c.z, k); m.I = min(130, m.I + c.I * 0.5); m.fast ||= c.fast; } else if (V.length < L.length) { const v = vpool[V.length]; v.x = c.x; v.y = c.y; v.z = c.z; v.I = c.I; v.fast = c.fast; v.got = false; V.push(v); } }
    for (const s of L) { s.used = false; let b = null, bd = 16; for (const v of V) { if (v.got) continue; const d = (v.x - s.x) ** 2 + (v.y - s.y) ** 2 + (v.z - s.z) ** 2; if (d < bd && s.I > 0.01) { bd = d; b = v; } } if (b) { b.got = s.used = true; s.aim = b.I; s.fast = b.fast; const k = b.fast ? 1 : min(1, dt * 8); s.x = lerp(s.x, b.x, k); s.y = lerp(s.y, b.y, k); s.z = lerp(s.z, b.z, k); } else s.aim = 0; }
    for (const v of V) if (!v.got) { let f = null; for (const s of L) if (!s.used && (!f || s.I < f.I)) f = s; if (f && (f.I < 0.6 || v.fast)) { f.used = true; f.x = v.x; f.y = v.y; f.z = v.z; f.aim = v.I; f.fast = v.fast; f.I = v.fast || snap ? v.I : 0.02; } }
    const day = lerp(0.16, 1, U.night.value) * this.light, t = this.t;
    for (let i = 0; i < L.length; i++) { const s = L[i]; s.I += (s.aim - s.I) * (s.fast || snap ? 1 : 1 - exp(-dt * 7)); const f = 1 + 0.13 * sin(t * 11.3 + s.sd) * sin(t * 6.1 + s.sd * 2) + 0.07 * sin(t * 27 + s.sd), raw = s.I * f * day, I = raw < 16 ? raw : 16 + (raw - 16) / (1 + (raw - 16) / 18); s.l.intensity = I; s.l.position.set(s.x + 0.06 * sin(t * 13 + s.sd), s.y, s.z + 0.06 * sin(t * 9 + s.sd)); s.l.distance = clamp(6 + sqrt(I) * 1.5, 7, 21); s.l.color.setRGB(1, 0.49, 0.14); u.lp.array[i].set(s.x, s.y, s.z, s.l.distance); u.lc.array[i].set(I * 0.318, I * 0.318 * 0.45, I * 0.318 * 0.13, I * 0.22 + 0.3); }
  }

  // ---------- Bild ----------
  // flug = Spielzeit dieses Bildes für Geschosse: Rauch und Staub laufen bei hohem Tempo gedämpft, ein Pfeil muss ankommen, wenn die Rechnung ihn treffen lässt
  update(dt, camera, flug = dt, focus, cut = false) {
    const t0 = performance.now(), u = this.u, F = this.F; dt = min(dt, 0.1); this.t += dt; this.frame++; u.t.value = this.t; const W = U.wind.value; this.wx = W.x * W.z * 1.05; this.wz = W.y * W.z * 1.05; this.dry = 1 - 0.65 * U.wet.value * (1 - U.snow.value); this.hell = U.snow.value * (1 - 0.85 * U.night.value);
    if (camera) { camera.updateMatrixWorld(); this.eye.setFromMatrixPosition(camera.matrixWorld); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_m, camera.coordinateSystem, camera.reversedDepth); this.cam = true; u.px.value = 2 * Math.tan((camera.fov || 40) * PI / 360) / (camera.zoom || 1) / (camera.userData.px?.[1] || globalThis.innerHeight || 900); }
    for (let i = this.todo.length - 1; i >= 0; i--) { const d = this.todo[i]; if ((d.t -= dt) <= 0) { this.todo.splice(i, 1); d.fn(); } }
    for (let i = this.runs.length - 1; i >= 0; i--) { const r = this.runs[i]; r.t += dt; r.fn(dt, min(1, r.t / r.dur), r); if (r.t >= r.dur) this.runs.splice(i, 1); }
    // Altes bewegen, dann Neues anlegen (Neues wird in diesem Bild an seinem Startpunkt gezeigt)
    for (const s of SL) s.k = 1 - exp(-s.drag * dt);
    for (let i = this.n - 1; i >= 0; i--) {
      const o = i * ST; F[o + AGE] += dt; const s = SL[F[o + KIND]]; if (F[o + LIFE] > 0 && F[o + AGE] <= F[o + LIFE]) { if (((this.frame + i) & 7) === 0 && F[o + PH] !== -1 && (s.hit || s.soft > 0.05)) F[o + GY] = this.heightAt(F[o], F[o + 2]); if (dt > 0) this.move(o, s, dt, s.k); if (F[o + AGE] < 1e8) continue; }
      if (F[o + PH] === -1 && F[o + AGE] > 1e8 && rnd() < 0.22) { const q = this.p(T.ring, F[o], F[o + GY] + 0.02, F[o + 2], 0, 0, 0, 0.6, 0.02, 0.11, C.foam, 0.5); F[q + GY] = -99; } // Tropfen zieht einen Ring
      const e = --this.n * ST; if (o !== e) F.copyWithin(o, e, e + ST);
    }
    this.feed(dt, camera); this.fly(min(flug, 0.4)); this.models(dt);
    let fx = 0, fz = 0;
    if (focus) { fx = focus.x; fz = focus.z; }
    else if (camera) { camera.getWorldDirection(_v); const k = _v.y < -0.05 ? min(140, (camera.position.y - 1) / -_v.y) : 40; fx = camera.position.x + _v.x * k; fz = camera.position.z + _v.z * k; }
    this.lights(dt, fx, fz, focus, cut);
    this.dec.mesh.visible = this.t <= this.dec.until;
    this.write(camera); const st = this.stats; st.particles = this.n; st.shots = this.shots.length; st.bodies = this.bodies.length + this.stuck.length; st.ms = lerp(st.ms, performance.now() - t0, 0.1);
  }
  // Sonne, Himmel und Boden aus den Szenenlichtern uebernehmen
  daylight(cam) {
    const u = this.u; if (!this.sun) { const a = this.atmos; this.sun = a?.sun || this.scene.children.find(c => c.isDirectionalLight); this.hemi = a?.hemi || this.scene.children.find(c => c.isHemisphereLight); }
    const s = this.sun, h = this.hemi; if (s) u.sun.value.set(s.color.r, s.color.g, s.color.b).multiplyScalar(s.intensity / PI); if (h) { u.sky.value.set(h.color.r, h.color.g, h.color.b).multiplyScalar(h.intensity / PI); u.gnd.value.set(h.groundColor.r, h.groundColor.g, h.groundColor.b).multiplyScalar(h.intensity / PI); }
    if (cam) { u.sunV.value.copy(U.sunDir.value).transformDirection(cam.matrixWorldInverse); u.upV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); }
  }
  // von hinten nach vorn sortieren (Zaehlsortierung) und in die Instanzpuffer schreiben
  write(cam) {
    const n = this.n, F = this.F, D = this.dep, K = this.key, N = this.cnt, O = this.ord, a = this.fb.array, b = this.ub.array; const hell = this.hell; let lo = 1e9, hi = -1e9, cx = 0, cy = 0, cz = 0, dx = 0, dy = -1, dz = 0; if (cam) { cam.getWorldDirection(_v); dx = _v.x; dy = _v.y; dz = _v.z; cx = cam.position.x; cy = cam.position.y; cz = cam.position.z; }
    for (let i = 0, o = 0; i < n; i++, o += ST) { const d = D[i] = (F[o] - cx) * dx + (F[o + 1] - cy) * dy + (F[o + 2] - cz) * dz; if (d < lo) lo = d; if (d > hi) hi = d; } if (cam && lo < 0) lo = 0;
    N.fill(0); const k = 1023 / max(1e-3, hi - lo); for (let i = 0; i < n; i++) N[(K[i] = D[i] < lo ? 1023 : 1023 - ((D[i] - lo) * k | 0)) + 1]++; for (let i = 1; i < 1025; i++) N[i] += N[i - 1]; for (let i = 0; i < n; i++) O[N[K[i]]++] = i;
    let w = 0;
    for (let j = 0; j < n; j++) {
      const i = O[j]; if (D[i] < 0.4 && cam) continue; const o = i * ST, s = SL[F[o + KIND]], L = F[o + LIFE], t = L > 0 ? F[o + AGE] / L : 0.5, al = F[o + A] * (s.fin > 0 && L > 0 ? smooth(0, s.fin, t) : 1) * (L > 0 ? 1 - smooth(s.fout, 1, t) : 1); if (al < 0.003) continue;
      const q = w * 10, c = w * 12, e = 1 - (1 - t) * (1 - t); w++; a[q] = F[o]; a[q + 1] = F[o + 1]; a[q + 2] = F[o + 2]; a[q + 3] = lerp(F[o + S0], F[o + S1], e);
      switch (s.face) {
        case 0: a[q + 4] = F[o + ROT]; a[q + 5] = 1; a[q + 6] = F[o + SEITE]; a[q + 7] = 0; break;
        case 1: { const vx = F[o + 3], vy = F[o + 4], vz = F[o + 5], v = hypot(vx, vy, vz); if (v < 1e-3) { a[q + 4] = 0; a[q + 5] = 1; a[q + 6] = 0; a[q + 7] = 0.001; } else { a[q + 4] = vx / v; a[q + 5] = vy / v; a[q + 6] = vz / v; a[q + 7] = (L > 0 ? max(0.001, s.str * v / a[q + 3]) : F[o + PH]) + (s.foot ? 100 : 0); } break; }
        case 2: { const l = clamp(F[o + 3] * 0.22, -0.6, 0.6), m = clamp(F[o + 5] * 0.22, -0.6, 0.6), v = 1 / hypot(l, 1, m); a[q + 4] = l * v; a[q + 5] = v; a[q + 6] = m * v; a[q + 7] = s.str + (s.foot ? 100 : 0); break; } // foot: Unterkante sitzt auf dem Punkt
        case 3: a[q + 4] = F[o + ROT]; a[q + 5] = 1; a[q + 6] = 0; a[q + 7] = -1; break;
        default: {
          const width = cos(F[o + PH]);
          a[q + 4] = F[o + ROT]; a[q + 5] = s.tex === SPR.SHARD ? 0.45 + 0.55 * abs(width) : width; a[q + 6] = 0; a[q + 7] = 0;
        }
      }
      a[q + 8] = F[o + GY]; a[q + 9] = F[o + SEED]; const hf = s.aus ? min(255, 255 * (1 + s.aus * t)) : 255; b[c] = min(255, F[o + R] * hf); b[c + 1] = min(255, F[o + G] * hf); b[c + 2] = min(255, F[o + B] * hf); b[c + 3] = al * 255; b[c + 4] = F[o + TEX]; b[c + 5] = s.lit * 255; b[c + 6] = s.add * (s.vis ? 1 - 0.85 * hell : 1) * 255; b[c + 7] = s.ero * pow(t, 1.4) * 255; b[c + 8] = min(1, F[o + HEAT] * 0.25 * exp(-F[o + AGE] * 3.2)) * 255; b[c + 9] = min(1, (s.vis && F[o + GLOW] > 1.15 ? lerp(F[o + GLOW], 1.15, hell) : F[o + GLOW]) / 8) * 255; b[c + 10] = min(1, s.soft) * 255; b[c + 11] = min(1, s.bias / 2.55) * 255;
    }
    const warm = this._warm < 5; if (warm) this._warm++;
    this.geo.instanceCount = w; this.mesh.visible = w > 0 || warm;
    if (w) { this._fbRange.start = 0; this._fbRange.count = w * 10; this.fb.needsUpdate = true; this._ubRange.start = 0; this._ubRange.count = w * 12; this.ub.needsUpdate = true; }
  }
  clear() { this.n = 0; this.em.clear(); for (const k of ['todo', 'runs', 'pulses', 'once', 'hits', 'shots', 'stuck', 'bodies']) this[k].length = 0; this.dec.clear(); for (const s of this.lamps) s.I = s.aim = 0; }
  dispose() { this.clear(); for (const m of [this.mesh, this.dec.mesh, ...Object.values(this.prop).map(q => q.mesh)]) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.scene.remove(this.brand); }
}
// Werkzeug für die Bausteine der Belagerung (js/render/sturm-*.js): eigene Teilchen anlegen, ohne diese Datei zu ändern. Beispiel: const o = fx.p(FX.T.dust, x, y, z, vx, vy, vz, sekunden, groesse0, groesse1, FX.C.stone, deckung); fx.F[o + FX.RISE] = 0.2;
export const FX = { T, C, ROCKS, WOODS, SHOT, ARROW_SIZE, aim, RISE, HEAT, GLOW, SPIN, LIFE, AGE, ROT, SEED, GY, PH, VX, VY, VZ, rnd, rs, rr, pick, puffs, bits, around, flame, soot, spark, ember, sheet, halo, mixc, BURST };
export const FX_KINDS = { emitters: Object.keys(EMIT).filter(k => k !== 'smoke'), bursts: Object.keys(BURST).filter(k => !['hit', 'steinschlag', 'dirt', 'chips', 'firehit', 'rocks', 'incense', 'oil'].includes(k)), shots: [...Object.keys(SHOT).filter(k => k !== 'fire'), 'oil'], decals: DEC };
