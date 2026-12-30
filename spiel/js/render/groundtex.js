// Bodentexturen: eine Array-Textur, beim Start gemalt (Halme, Laub, Kiesel, Bruchflaechen). Keine Bilddateien.
// RGB = Farbe (sRGB-Bytes), A = Hoehe 0..1 (entscheidet, was an Uebergaengen oben liegt, und liefert das Relief).
import * as THREE from '../../lib/three.webgpu.js';
import { RNG, hash2 } from '../core/rng.js';
import { fbm } from '../core/noise.js';
import { clamp, smooth, lerp } from '../core/math.js';

// Ebenen der Bodentextur
export const GT = { GRASS: 0, MEADOW: 1, DRY: 2, SAND: 3, ROCK: 4, MARSH: 5, FOREST: 6, DIRT: 7, STONE: 8, IRON: 9, PITCH: 10, YARD: 11, FIELD: 12, PAVE: 13, BED: 14 };
export const GT_COUNT = 15;
export const GT_SCALE = 4.5;            // Welt-Einheiten je Wiederholung
// Materialwerte je Ebene: [Laubton 0..1 (nimmt Wiesenfaerbung an), Rauheit, Reliefstaerke, Schneehaftung (unter 0.4 nur Pech, daran erkennt es der Shader)]
export const GT_PROPS = [
  [1, 0.96, 0.10, 1], [1, 0.95, 0.10, 1], [0.8, 0.97, 0.10, 1], [0.12, 0.95, 0.12, 0.95], [0.1, 0.90, 0.42, 0.9], [0.7, 0.80, 0.16, 0.8], [0.3, 0.97, 0.18, 0.8], [0.1, 0.96, 0.20, 0.8],
  [0.05, 0.86, 0.50, 0.62], [0.03, 0.78, 0.46, 0.58], [0, 0.90, 0.10, 0.3], [0.08, 0.96, 0.16, 0.8], [0.05, 0.95, 0.34, 0.85], [0.08, 0.90, 0.30, 0.85], [0.1, 0.70, 0.20, 0.5],
];

const S = 512, W = S - 1, NN = S * S;
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
// Beim Malen entstehen Millionen kurzlebiger Farben: sie kommen aus einem Ringpuffer (gueltig fuer die naechsten 63 Aufrufe), Fuellfarben aus einem festen Feld
const RING = Array.from({ length: 64 }, () => [0, 0, 0]), Q4 = [0, 0, 0, 0]; let ri = 0;
const col3 = (r, g, b) => { const o = RING[ri = (ri + 1) & 63]; o[0] = r; o[1] = g; o[2] = b; return o; }, q4 = (r, g, b, h) => { Q4[0] = r; Q4[1] = g; Q4[2] = b; Q4[3] = h; return Q4; };
const mixc = (a, b, t) => col3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
const mulc = (a, k) => col3(a[0] * k, a[1] * k, a[2] * k);
const pal = (...h) => h.map(hex);

// ---------- Rauschtafeln (grob gerechnet, weich vergroessert) ----------
const TAFELN = new Map(); // Boden und Laub teilen sich dieselben Tafeln
function table(cells, oct, seed, res, fn) {
  if (fn) return tafel(cells, oct, seed, res, fn); const k = cells + '/' + oct + '/' + seed + '/' + res; let t = TAFELN.get(k); if (!t) TAFELN.set(k, t = tafel(cells, oct, seed, res, fbm)); return t;
}
function tafel(cells, oct, seed, res, fn) {
  const a = new Float32Array(res * res), out = new Float32Array(NN), k = res / S;
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) a[y * res + x] = fn(x / res * cells, y / res * cells, oct, seed, cells);
  if (res === S) return a;
  for (let y = 0; y < S; y++) {
    const fy = y * k, y0 = fy | 0, y1 = (y0 + 1) % res, ty = fy - y0;
    for (let x = 0; x < S; x++) { const fx = x * k, x0 = fx | 0, x1 = (x0 + 1) % res, tx = fx - x0, p = lerp(a[y0 * res + x0], a[y0 * res + x1], tx), q = lerp(a[y1 * res + x0], a[y1 * res + x1], tx); out[y * S + x] = p + (q - p) * ty; }
  }
  return out;
}
// Zellmuster auf einmal: f1, f2 (Abstaende in Zellen), id, dx/dy (Lage zur Zellmitte). warp = [Tafel, Tafel, Staerke] verbiegt die Kanten
function cells(p, q, jit, seed, warp) {
  const px = new Float32Array(p * q), py = new Float32Array(p * q), pid = new Float32Array(p * q);
  for (let j = 0; j < q; j++) for (let i = 0; i < p; i++) { const o = j * p + i; px[o] = 0.5 + (hash2(i, j, seed) - 0.5) * jit; py[o] = 0.5 + (hash2(i, j, seed + 77) - 0.5) * jit; pid[o] = hash2(i, j, seed + 191); }
  const f1 = new Float32Array(NN), f2 = new Float32Array(NN), id = new Float32Array(NN), dx = new Float32Array(NN), dy = new Float32Array(NN);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = y * S + x; let u = x / S * p, v = y / S * q; if (warp) { u += (warp[0][o] - 0.5) * warp[2]; v += (warp[1][o] - 0.5) * warp[2]; }
    const xi = Math.floor(u), yi = Math.floor(v); let a = 9, b = 9, ci = 0, cx = 0, cy = 0;
    for (let j = -1; j <= 1; j++) { const gy = yi + j, wy = ((gy % q) + q) % q; for (let i = -1; i <= 1; i++) {
      const gx = xi + i, c = wy * p + ((gx % p) + p) % p, ex = gx + px[c] - u, ey = gy + py[c] - v, d = ex * ex + ey * ey;
      if (d < a) { b = a; a = d; ci = c; cx = -ex; cy = -ey; } else if (d < b) b = d;
    } }
    f1[o] = Math.sqrt(a); f2[o] = Math.sqrt(b); id[o] = pid[ci]; dx[o] = cx; dy[o] = cy;
  }
  return { f1, f2, id, dx, dy };
}

// ---------- Maler: Farb- und Hoehenpuffer, alles umlaufend kachelbar ----------
// Alle Werkzeuge laufen zeilenweise und nur ueber den Abschnitt, den die Form treffen kann. span() schneidet ihn auf lo <= k * d <= hi zu
let sa0 = 0, sb0 = 0; const span = (k, lo, hi) => { if (k > 1e-9) { sa0 = Math.max(sa0, lo / k); sb0 = Math.min(sb0, hi / k); } else if (k < -1e-9) { sa0 = Math.max(sa0, hi / k); sb0 = Math.min(sb0, lo / k); } else if (lo > 0 || hi < 0) sb0 = -1e9; };
class Painter {
  constructor(seed) { this.R = new RNG(seed); this.c = new Float32Array(NN * 3); this.h = new Float32Array(NN); }
  fill(fn) { const c = this.c, h = this.h; for (let i = 0, k = 0; i < NN; i++, k += 3) { const r = fn(i, i & W, i >> 9); c[k] = r[0]; c[k + 1] = r[1]; c[k + 2] = r[2]; h[i] = r[3]; } return this; }
  flat(r, g, b, a) { const c = this.c; c[0] = r; c[1] = g; c[2] = b; for (let n = 3; n < c.length; n *= 2) c.copyWithin(n, 0, Math.min(n, c.length - n)); this.h.fill(a); return this; }
  put(i, r, g, b, h, a) { const c = this.c, k = i * 3; c[k] += (r - c[k]) * a; c[k + 1] += (g - c[k + 1]) * a; c[k + 2] += (b - c[k + 2]) * a; this.h[i] += (h - this.h[i]) * a; }
  // Halm oder Pinselstrich: am Ansatz c0/h0, an der Spitze c1/h1, verjuengt, um bend gebogen
  stroke(x, y, a, len, wid, c0, c1, h0, h1, bend = 0, alpha = 1) {
    const ca = Math.cos(a), sa = Math.sin(a), ex = x + ca * len - sa * bend * len, ey = y + sa * len + ca * bend * len, pad = wid + 1.5, B = bend * len, H = wid * 0.5 + 0.51, lo = -H + Math.min(0, B), hi = H + Math.max(0, B), c = this.c, h = this.h, edge = this.edge;
    const r0 = c0[0], g0 = c0[1], b0 = c0[2], dr = c1[0] - r0, dg = c1[1] - g0, db = c1[2] - b0, dh = h1 - h0;
    const xa = Math.floor(Math.min(x, ex) - pad), xb = Math.ceil(Math.max(x, ex) + pad), ya = Math.floor(Math.min(y, ey) - pad), yb = Math.ceil(Math.max(y, ey) + pad);
    for (let j = ya; j <= yb; j++) {
      if (edge && (j < 0 || j > S - 2)) continue; const dy = j - y, row = (j & W) << 9; sa0 = xa - x; sb0 = xb - x; span(ca, -dy * sa - 0.01, len - dy * sa + 0.01); span(-sa, lo - dy * ca, hi - dy * ca);
      let i = Math.ceil(x + sa0 - 1e-6), ie = Math.floor(x + sb0 + 1e-6); if (edge) { if (i < 1) i = 1; if (ie > S - 2) ie = S - 2; } // Pflanzenkarten kacheln nicht
      for (; i <= ie; i++) {
        const dx = i - x, t = (dx * ca + dy * sa) / len; if (t < 0 || t > 1) continue;
        const p = -dx * sa + dy * ca - bend * len * t * t, hw = wid * 0.5 * Math.min(1, t * 5 + 0.35) * (1 - t * t), cov = clamp(hw - Math.abs(p) + 0.5, 0, 1) * alpha; if (cov <= 0) continue;
        const s = 1 + 0.10 * clamp(p / (hw + 0.5), -1, 1), o = row | (i & W), k = o * 3; // eine Blatthaelfte liegt im Licht
        c[k] += ((r0 + dr * t) * s - c[k]) * cov; c[k + 1] += ((g0 + dg * t) * s - c[k + 1]) * cov; c[k + 2] += ((b0 + db * t) * s - c[k + 2]) * cov; h[o] += (h0 + dh * t - h[o]) * cov;
      }
    }
  }
  // Kiesel, Bluete, Moospolster: Ellipse mit gemaltem Licht von oben links
  dab(x, y, rx, ry, a, q, h0, h1, sh = 0.25, alpha = 1) {
    const ca = Math.cos(a), sa = Math.sin(a), m = Math.max(rx, ry) + 1.5, rm = Math.min(rx, ry), Rm = 1.01 + 0.5 / rm, c = this.c, h = this.h, r0 = q[0], g0 = q[1], b0 = q[2], ie = Math.floor(x + m);
    for (let j = Math.floor(y - m); j <= y + m; j++) {
      const dy = j - y, row = (j & W) << 9; sa0 = Math.floor(x - m) - x; sb0 = ie - x; span(ca, -rx * Rm - dy * sa, rx * Rm - dy * sa); span(-sa, -ry * Rm - dy * ca, ry * Rm - dy * ca);
      for (let i = Math.ceil(x + sa0 - 1e-6), e = Math.floor(x + sb0 + 1e-6); i <= e; i++) {
        const dx = i - x, u = (dx * ca + dy * sa) / rx, v = (-dx * sa + dy * ca) / ry, r = Math.sqrt(u * u + v * v), cov = clamp((1 - r) * rm + 0.5, 0, 1) * alpha; if (cov <= 0) continue;
        const nx = u * ca - v * sa, ny = u * sa + v * ca, s = 1 - sh * (nx * 0.6 + ny * 0.8) * Math.min(1, r * 1.1), z = Math.sqrt(Math.max(0, 1 - r * r)), o = row | (i & W), k = o * 3;
        c[k] += (r0 * s - c[k]) * cov; c[k + 1] += (g0 * s - c[k + 1]) * cov; c[k + 2] += (b0 * s - c[k + 2]) * cov; h[o] += (h0 + h1 * z - h[o]) * cov;
      }
    }
  }
  // Laubblatt mit Spitze und Mittelrippe
  leaf(x, y, len, wid, a, q, hh, sh = 0.16) {
    const ca = Math.cos(a), sa = Math.sin(a), m = len * 0.5 + 1.5, L = len * 0.5, H = wid * 0.625 + 0.41, c = this.c, h = this.h, r0 = q[0], g0 = q[1], b0 = q[2], ie = Math.floor(x + m);
    for (let j = Math.floor(y - m); j <= y + m; j++) {
      const dy = j - y, row = (j & W) << 9; sa0 = Math.floor(x - m) - x; sb0 = ie - x; span(ca, -L - dy * sa - 0.01, L - dy * sa + 0.01); span(-sa, -H - dy * ca, H - dy * ca);
      for (let i = Math.ceil(x + sa0 - 1e-6), e = Math.floor(x + sb0 + 1e-6); i <= e; i++) {
        const dx = i - x, u = (dx * ca + dy * sa) / L, v = -dx * sa + dy * ca; if (u < -1 || u > 1) continue;
        const hw = wid * 0.5 * (1 - Math.pow(Math.abs(u), 1.7)) * (1 + 0.25 * u), cov = clamp(hw - Math.abs(v) + 0.4, 0, 1); if (cov <= 0) continue;
        const s = (Math.abs(v) < 0.55 ? 0.82 : 1) * (1 + sh * clamp(v / (hw + 0.3), -1, 1)), o = row | (i & W), k = o * 3;
        c[k] += (r0 * s - c[k]) * cov; c[k + 1] += (g0 * s - c[k + 1]) * cov; c[k + 2] += (b0 * s - c[k + 2]) * cov; h[o] += (hh - h[o]) * cov;
      }
    }
  }
}

// Gesteinsbrocken: unregelmaessiges Vieleck mit Schlagschatten, heller Lichtkante und dunkler Schattenseite
const EX = new Float64Array(8), EY = new Float64Array(8), EO = new Float64Array(8);
Painter.prototype.block = function (x, y, r, q, hh, o = {}) {
  const R = this.R, n = o.n || R.int(4, 6), a0 = o.a ?? R.range(0, 6.3), sq = o.sq ?? R.range(0.62, 0.95), rot = R.range(0, 6.3), V = []; for (let i = 0; i < n; i++) { const a = a0 + (i + R.range(-0.24, 0.24)) * 6.283 / n, q = r * R.range(0.82, 1.08), u = Math.cos(a) * q, v = Math.sin(a) * q * sq; V.push([u * Math.cos(rot) - v * Math.sin(rot), u * Math.sin(rot) + v * Math.cos(rot)]); }
  for (let i = 0; i < n; i++) { const p = V[i], w = V[(i + 1) % n], ex = w[0] - p[0], ey = w[1] - p[1], l = Math.hypot(ex, ey) || 1; EX[i] = ey / l; EY[i] = -ex / l; EO[i] = (p[0] * ey - p[1] * ex) / l; }
  const m = Math.ceil(r * 1.15) + 3, bv = Math.max(1.6, r * (o.bev ?? 0.34)), X = Math.round(x), Y = Math.round(y), tx = R.range(-0.09, 0.09), ty = R.range(-0.09, 0.09), c = this.c, h = this.h, r0 = q[0], g0 = q[1], b0 = q[2];
  const sh = o.sh ?? Math.min(4, 1.2 + r * 0.14), clip = (v, d) => { for (let i = 0; i < n; i++) span(EX[i], -1e9, EO[i] - EY[i] * v + d); };
  for (let j = -m; j <= m + 4; j++) { // Schlagschatten
    const v = j - sh, row = ((Y + j) & W) << 9; sa0 = -m - sh * 0.7; sb0 = m + 4 - sh * 0.7; clip(v, 1.51);
    for (let i = Math.max(-m, Math.ceil(sa0 + sh * 0.7 - 1e-6)), e = Math.min(m + 4, Math.floor(sb0 + sh * 0.7 + 1e-6)); i <= e; i++) { const u = i - sh * 0.7; let d = 1e9; for (let k = 0; k < n; k++) { const f = EO[k] - EX[k] * u - EY[k] * v; if (f < d) d = f; } if (d > -1.5) { const w = row | ((X + i) & W), a = clamp((d + 1.5) / 3, 0, 1) * 0.55, k = w * 3; c[k] *= 1 - a; c[k + 1] *= 1 - a; c[k + 2] *= 1 - a * 0.94; h[w] *= 1 - a * 0.5; } }
  }
  for (let j = -m; j <= m; j++) {
    const row = ((Y + j) & W) << 9; sa0 = -m; sb0 = m; clip(j, 0.51);
    for (let i = Math.ceil(sa0 - 1e-6), e = Math.floor(sb0 + 1e-6); i <= e; i++) {
      let d = 1e9, z = 0; for (let k = 0; k < n; k++) { const f = EO[k] - EX[k] * i - EY[k] * j; if (f < d) { d = f; z = k; } } if (d < -0.5) continue;
      const l = -(EX[z] * 0.55 + EY[z] * 0.83), b = clamp(1 - d / bv, 0, 1), s = (1 + (i * tx + j * ty) / r * 1.6) * (1 + b * (l > 0 ? l * 0.16 : l * 0.42)), cov = clamp(d + 0.5, 0, 1), w = row | ((X + i) & W), k = w * 3;
      c[k] += (r0 * s - c[k]) * cov; c[k + 1] += (g0 * s - c[k + 1]) * cov; c[k + 2] += (b0 * s - c[k + 2]) * cov; h[w] += (hh * (1 - 0.35 * b) - h[w]) * cov;
    }
  }
};

// ---------- die einzelnen Boeden ----------
function paintAll() { // liefert Malauftraege, einen je Ebene
  const low = table(4, 4, 11, 128), low2 = table(3, 4, 47, 128), mid = table(14, 3, 23, 256), fine = table(80, 2, 37, 512), out = [];
  const add = (seed, fn) => out.push(() => { const p = new Painter(seed); fn(p, p.R); return p; });
  // Bueschel: mehrere Halme aus einem Fusspunkt, dunkel am Ansatz, hell an der Spitze
  const tuft = (p, x, y, n, len, wid, dark, lite, h0, h1, spread = 0.9) => { const R = p.R, a0 = R.range(0, 6.283); for (let k = 0; k < n; k++) p.stroke(x + R.range(-2, 2), y + R.range(-2, 2), a0 + R.range(-spread, spread), len * R.range(0.65, 1.15), wid * R.range(0.8, 1.2), dark, lite, h0, h1, R.range(-0.22, 0.22)); };
  const turf = (p, n, darks, lites, len, wid, hue) => { const R = p.R; for (let k = 0; k < n; k++) { const x = R.range(0, S), y = R.range(0, S), o = ((y | 0) & W) << 9 | ((x | 0) & W), t = clamp((low[o] - 0.5) * 2.2 + 0.5 + R.range(-0.3, 0.3), 0, 1), d = mixc(darks[0], darks[1], t), l = mixc(lites[0], lites[1], t), q = R.range(0.93, 1.07); tuft(p, x, y, R.int(4, 6), len, wid, mulc(d, q), mulc(mixc(l, hue, R.next() * 0.22), q), 0.34, 0.62 + 0.2 * (mid[o] - 0.5)); } };
  const base = (p, a, b, h, k = 0.10) => p.fill(i => { const t = clamp((low[i] - 0.5) * 2 + 0.5, 0, 1), s = 1 + k * (mid[i] - 0.5) + 0.05 * (fine[i] - 0.5); return q4(lerp(a[0], b[0], t) * s, lerp(a[1], b[1], t) * s, lerp(a[2], b[2], t) * s, h + 0.2 * (mid[i] - 0.5)); });
  const pebbles = (p, n, cols, r0, r1, h, sh = 0.3) => { const R = p.R; for (let k = 0; k < n; k++) { const r = r0 + (r1 - r0) * Math.pow(R.next(), 2.4), x = R.range(0, S), y = R.range(0, S), a = R.range(0, 6.3), c = mulc(R.pick(cols), R.range(0.9, 1.08)), q = R.range(0.6, 0.95); p.dab(x + 1, y + 1.4, r * 1.08, r * q * 1.08, a, mulc(c, 0.52), h - 0.1, 0, 0, 0.6); p.dab(x, y, r, r * q, a, c, h, 0.28, sh); } };

  // 0 Wiese
  add(101, p => { base(p, hex('#4c5a2b'), hex('#5b6631'), 0.42); turf(p, 1500, pal('#434f27', '#525d2d'), pal('#70783a', '#8a8a48'), 17, 3.1, hex('#a39c5c')); });
  // 1 fruchtbare Au: dichter, Klee und wenige helle Bluetentupfen
  add(102, (p, R) => {
    base(p, hex('#48602c'), hex('#566b30'), 0.45); turf(p, 1450, pal('#3d5127', '#4c5f2b'), pal('#6a7a38', '#868c46'), 19, 3.4, hex('#9a9850'));
    for (let k = 0; k < 70; k++) { const x = R.range(0, S), y = R.range(0, S), c = mulc(hex('#586f3a'), R.range(0.9, 1.12)); for (let q = 0; q < 3; q++) p.dab(x + Math.cos(q * 2.1) * 3.2, y + Math.sin(q * 2.1) * 3.2, 3.4, 2.8, q * 2.1, c, 0.6, 0.1, 0.12); }
    const fl = pal('#d8d4bf', '#c9b452'); for (let g = 0; g < 9; g++) { const x = R.range(0, S), y = R.range(0, S), c = R.pick(fl), n = R.int(2, 7); for (let k = 0; k < n; k++) { const u = x + R.range(-34, 34), v = y + R.range(-34, 34), r = R.range(1.0, 1.7); p.dab(u + 0.6, v + 0.9, r, r, 0, hex('#3c4a26'), 0.5, 0, 0, 0.55); p.dab(u, v, r, r, 0, c, 0.72, 0.1, 0.08); } }
  });
  // 2 trockene Wiese
  add(103, (p, R) => {
    base(p, hex('#6b6a38'), hex('#827c46'), 0.42); for (let k = 0; k < 40; k++) p.dab(R.range(0, S), R.range(0, S), R.range(8, 20), R.range(6, 14), R.range(0, 3), hex('#84714f'), 0.34, 0.02, 0.04, 0.4);
    turf(p, 1400, pal('#5d5e32', '#706b3c'), pal('#8f8b4c', '#a39c5c'), 18, 2.7, hex('#b8ad76'));
  });
  // 3 Ufersand: weiche Rippel, wenige Kiesel
  add(104, p => {
    const a = hex('#7f725a'), b = hex('#978a6e'); p.fill((i, x, y) => { const w = 0.5 + 0.5 * Math.sin((y / S * 13 + (low[i] - 0.5) * 3.2) * 6.283), t = 0.32 * w + 0.5 * low2[i] + 0.2 * mid[i], s = 0.97 + 0.06 * fine[i]; return q4(lerp(a[0], b[0], t) * s, lerp(a[1], b[1], t) * s, lerp(a[2], b[2], t) * s, 0.30 + 0.18 * w); });
    pebbles(p, 150, pal('#837c6c', '#a29a87', '#6f6757', '#8a7a64', '#6d6e68'), 1.6, 7.5, 0.5);
  });
  // 4 Fels: Bankkalk in welligen Schichten, unregelmaessig gebrochen, Moos auf den Absaetzen
  add(105, (p, R) => {
    const rows = [0]; while (rows[rows.length - 1] < 1) rows.push(rows[rows.length - 1] + R.pick([0.035, 0.05, 0.07, 0.10, 0.13])); rows.pop(); if (1 - rows[rows.length - 1] < 0.05) rows.pop(); const nr = rows.length; rows.push(1);
    const cut = rows.slice(0, nr).map(() => { const c = [R.range(0, 0.12)]; while (c[c.length - 1] < 0.9) c.push(c[c.length - 1] + R.range(0.10, 0.30)); return c; }), c0 = hex('#5c5850'), c1 = hex('#938d80'), moss = hex('#565e34'), lich = hex('#8b865c');
    p.fill((i, x, y) => {
      const v = (((y / S + (low[i] - 0.5) * 0.16 + (mid[i] - 0.5) * 0.025) % 1) + 1) % 1; let k = 0; while (v >= rows[k + 1]) k++; const u = (((x / S + (low2[i] - 0.5) * 0.12 + (mid[i] - 0.5) * 0.03) % 1) + 1) % 1, C = cut[k]; let q = 0; while (q < C.length && u >= C[q]) q++;
      const a = C[(q + C.length - 1) % C.length], b = C[q % C.length], du = Math.min((u - a + 1) % 1, (b - u + 1) % 1), top = v - rows[k], bot = rows[k + 1] - v, id = hash2(q % C.length, k, 5), id2 = hash2(q % C.length, k, 6), wl = ((b - a + 1) % 1) || 1, fx = ((u - a + 1) % 1) / wl;
      let t = 0.42 + 0.42 * (id - 0.5) + (id2 - 0.5) * (fx - 0.5) * 0.7 + 0.45 * (mid[i] - 0.5) + 0.10 * (hash2(k, 3, 8) - 0.5); t += 0.34 * smooth(0.020, 0.004, top) - 0.40 * smooth(0.022, 0.002, bot) - 0.30 * smooth(0.009, 0.001, du) * (id2 > 0.3 ? 1 : 0.2);
      t = clamp(t, -0.45, 1.15); let c = t < 0 ? mulc(c0, 1 + t) : mixc(c0, c1, t); c = mixc(c, moss, smooth(0.50, 0.66, low2[i]) * smooth(0.05, 0.0, top) * 0.75 + smooth(0.66, 0.8, low2[i]) * 0.35); c = mixc(c, lich, smooth(0.6, 0.72, low[i]) * smooth(0.5, 0.62, mid[i]) * 0.4);
      const s = 0.97 + 0.06 * fine[i]; return q4(c[0] * s, c[1] * s, c[2] * s, 0.40 + 0.22 * id - 0.14 * smooth(0.016, 0, Math.min(bot, du)));
    });
  });
  // 5 Moor: Moospolster, Seggen, dunkle nasse Senken
  add(106, (p, R) => {
    const w = hex('#2a2e21'), m = hex('#4e582c'); p.fill(i => { const t = smooth(0.40, 0.56, low[i] + 0.25 * (mid[i] - 0.5)), c = mixc(w, m, t), s = 0.95 + 0.1 * fine[i]; return q4(c[0] * s, c[1] * s, c[2] * s, 0.16 + 0.36 * t); });
    for (let k = 0; k < 620; k++) { const x = R.range(0, S), y = R.range(0, S), o = ((y | 0) << 9) | (x | 0); if (low[o] < 0.44) continue; const c = mulc(R.pick(pal('#626b34', '#70733c', '#525c2c', '#7b7840')), R.range(0.9, 1.1)), r = R.range(4, 11); p.dab(x, y, r, r * R.range(0.7, 1), R.range(0, 3), c, 0.5, 0.18, 0.2, 0.75); }
    for (let k = 0; k < 420; k++) { const x = R.range(0, S), y = R.range(0, S); tuft(p, x, y, 4, 22, 2.3, hex('#4a5228'), R.pick(pal('#8f894c', '#7c7f42', '#a2975a')), 0.5, 0.8, 0.6); }
  });
  // 6 Waldboden: Laub, Nadeln, Zweige, Moos
  add(107, (p, R) => {
    base(p, hex('#3b3a25'), hex('#49462d'), 0.3, 0.14); const lc = pal('#5d5338', '#685b3c', '#524d34', '#706443', '#584a33', '#4e5233', '#605138', '#756a4b');
    for (let k = 0; k < 2300; k++) { const c = mulc(R.pick(lc), R.range(0.78, 1.08)); p.leaf(R.range(0, S), R.range(0, S), R.range(9, 17), R.range(4.5, 8), R.range(0, 6.3), c, R.range(0.35, 0.6)); }
    for (let k = 0; k < 230; k++) { const x = R.range(0, S), y = R.range(0, S), n = R.int(6, 14); for (let q = 0; q < n; q++) p.dab(x + R.range(-26, 26), y + R.range(-20, 20), R.range(5, 13), R.range(4, 10), R.range(0, 3), mulc(R.pick(pal('#515e30', '#5d6338', '#48552b')), R.range(0.94, 1.06)), 0.46, 0.16, 0.12, 0.55); }
    for (let k = 0; k < 46; k++) { const a = R.range(0, 6.3); p.stroke(R.range(0, S), R.range(0, S), a, R.range(24, 60), R.range(2, 3.4), hex('#3a2b1c'), hex('#54402a'), 0.7, 0.62, R.range(-0.15, 0.15)); }
    for (let k = 0; k < 240; k++) p.leaf(R.range(0, S), R.range(0, S), R.range(9, 15), R.range(4, 7), R.range(0, 6.3), mulc(R.pick(pal('#86704a', '#937b50', '#72553a')), R.range(0.9, 1.1)), 0.62);
  });
  // 7 Erde (Wege): festgetretener Lehm mit helleren trockenen und dunkleren feuchten Stellen, Fuss- und Hufspuren, Kiesel in Nestern
  add(108, (p, R) => {
    const a = hex('#5b4d3a'), b = hex('#81725a'); p.fill(i => { const t = 0.5 + 1.25 * (low2[i] - 0.5) + 0.85 * (mid[i] - 0.5), s = 0.93 + 0.14 * fine[i], c = mixc(a, b, clamp(t, 0, 1)); return q4(c[0] * s, c[1] * s, c[2] * s, 0.26 + 0.26 * mid[i] + 0.06 * fine[i]); });
    const druck = (x, y, rx, ry, w, k) => { const i = (((y | 0) & W) << 9 | ((x | 0) & W)) * 3, c = [p.c[i], p.c[i + 1], p.c[i + 2]]; p.dab(x - 1, y - 1.3, rx * 1.22, ry * 1.25, w, mulc(c, 1.09), 0.34, 0.02, 0, 0.45); p.dab(x, y, rx, ry, w, mulc(c, k), 0.16, -0.04, -0.18, 0.55); }; // aufgeworfener Rand, dunkle Mulde
    for (let k = 0; k < 70; k++) { const x = R.range(0, S), y = R.range(0, S), w = R.range(0, 6.3), q = R.range(0.70, 0.86); if (k % 3) { druck(x, y, R.range(8, 10), R.range(3.2, 4.2), w, q); druck(x + Math.cos(w) * 30 - Math.sin(w) * 9, y + Math.sin(w) * 30 + Math.cos(w) * 9, 9, 3.8, w + 0.12, q); } else druck(x, y, R.range(6.5, 8), R.range(5.5, 7), w, q - 0.04); }
    for (let k = 0; k < 210; k++) p.stroke(R.range(0, S), R.range(0, S), R.range(0, 6.3), R.range(8, 20), 1.6, hex('#8a7a50'), hex('#a0915f'), 0.36, 0.42, R.range(-0.2, 0.2), 0.6);
    const ks = pal('#8b7f6b', '#74685a', '#978c78', '#63584a'); for (let g = 0; g < 26; g++) { const x = R.range(0, S), y = R.range(0, S); for (let k = R.int(4, 9); k; k--) { const r = R.range(1.4, 5.4), u = x + R.range(-34, 34), v = y + R.range(-26, 26), c = mulc(R.pick(ks), R.range(0.9, 1.08)), e = R.range(0, 6.3); p.dab(u + 1, v + 1.4, r * 1.1, r * 0.9, e, mulc(c, 0.5), 0.34, 0, 0, 0.6); p.dab(u, v, r, r * R.range(0.65, 0.95), e, c, 0.44, 0.28, 0.3); } }
  });
  // 8 Steinvorkommen: heller geborstener Kalk, grosse Schollen, dazwischen Broeckel und Erde
  const rubble = (p, cs, n1, n2, n3, h) => { const R = p.R, at = r => [R.range(0, S), R.range(0, S), r]; for (let k = 0; k < n1; k++) { const [x, y, r] = at(R.range(34, 62)); p.block(x, y, r, mulc(R.pick(cs), R.range(0.92, 1.05)), h + R.range(0, 0.1), { bev: 0.22 }); } for (let k = 0; k < n2; k++) { const [x, y, r] = at(R.range(14, 30)); p.block(x, y, r, mulc(R.pick(cs), R.range(0.88, 1.06)), h + R.range(0.02, 0.18)); } for (let k = 0; k < n3; k++) { const [x, y, r] = at(R.range(4, 11)); p.block(x, y, r, mulc(R.pick(cs), R.range(0.85, 1.08)), h + R.range(0, 0.12)); } };
  add(109, (p, R) => {
    const cs = pal('#b3aa97', '#a89f8c', '#bfb6a3', '#9a917f', '#aea38c'), d = hex('#685a46'), g = hex('#596337'); p.fill(i => { const c = mixc(d, g, smooth(0.52, 0.66, low[i])), s = 0.9 + 0.2 * mid[i]; return q4(c[0] * s, c[1] * s, c[2] * s, 0.2 + 0.1 * mid[i]); });
    pebbles(p, 500, pal('#a89f8c', '#958c7a', '#877d6b'), 1.5, 6, 0.3, 0.34); rubble(p, cs, 46, 150, 420, 0.55); const ck = hex('#6a6253'); for (let k = 0; k < 60; k++) { const a = R.range(0, 6.3); p.stroke(R.range(0, S), R.range(0, S), a, R.range(14, 44), 1.7, ck, mulc(ck, 1.15), 0.3, 0.5, R.range(-0.25, 0.25), 0.75); }
  });
  // 9 Eisen: verwitterter grauer Fels, dazwischen Grasnarbe und Schutt. Rost sitzt an den Erzadern und laeuft von dort breit aus, damit man Eisen aus der Uebersicht sofort von hellem Kalkstein trennt
  add(110, (p, R) => {
    const cs = pal('#77695c', '#695a4e', '#82705f', '#5c5049', '#78624f'), a = hex('#4d4436'), b = hex('#525a30'), v = hex('#2e2a2a'); p.fill(i => { const c = mixc(a, b, smooth(0.44, 0.60, low[i] + 0.25 * (mid[i] - 0.5))), s = 0.88 + 0.24 * mid[i]; return q4(c[0] * s, c[1] * s, c[2] * s, 0.2 + 0.1 * mid[i]); });
    pebbles(p, 420, pal('#726859', '#5f574c', '#544d45', '#7b6b57'), 1.5, 6, 0.3, 0.34); rubble(p, cs, 34, 120, 330, 0.55);
    const abs = (x, y, o, s, pr) => Math.abs(fbm(x, y, o, s, pr) - 0.5) * 2, vein = table(4, 3, 77, 256, abs), vein2 = table(7, 2, 177, 256, abs);
    for (let i = 0; i < NN; i++) { const m = Math.max(smooth(0.060, 0.022, vein[i] + 0.06 * (fine[i] - 0.5)), 0.7 * smooth(0.036, 0.012, vein2[i])), gl = smooth(0.34, 0.06, vein[i] + 0.16 * (mid[i] - 0.5)) * smooth(0.30, 0.56, low2[i]) * (1 - m) * 0.80; p.put(i, v[0], v[1], v[2], p.h[i] * 0.8, m * 0.88); p.put(i, 0.43, 0.248, 0.150, p.h[i], gl); }
  });
  // 10 Pech: schwarze Lachen (tief, glaenzend) in dunklem Torf. A < 0.2 = Lache
  add(111, (p, R) => {
    const pool = i => smooth(0.47, 0.52, low[i] * 0.7 + low2[i] * 0.3 + 0.10 * (mid[i] - 0.5)), t0 = hex('#0c0b0f'), t1 = hex('#17161d'), a = hex('#352c22'), b = hex('#4c4230');
    p.fill(i => { const l = pool(i), k = low2[i], s = 0.94 + 0.12 * fine[i], c = mixc(mixc(t0, t1, k), mulc(mixc(a, b, mid[i]), s), l), rim = l * (1 - l) * 4; return q4(c[0] * (1 - rim * 0.25), c[1] * (1 - rim * 0.25), c[2] * (1 - rim * 0.2), l * (0.42 + 0.2 * mid[i])); });
    for (let k = 0; k < 260; k++) { const x = R.range(0, S), y = R.range(0, S), i = ((y | 0) << 9) | (x | 0); if (pool(i) > 0.95) tuft(p, x, y, 4, 15, 2.2, hex('#3a3a22'), R.pick(pal('#6b6a36', '#7b6a3c', '#5b6231')), 0.45, 0.72, 0.8); else if (pool(i) < 0.05 && k % 5 === 0) { const r = R.range(1.5, 4); p.dab(x, y, r, r, 0, hex('#24232c'), 0.05, 0.05, 0.5, 0.8); p.dab(x - r * 0.3, y - r * 0.4, r * 0.3, r * 0.3, 0, hex('#5b5f70'), 0.08, 0, 0, 0.8); } }
  });
  // 11 Hofboden: festgetretene Erde mit Kies und Strohhalmen
  add(112, (p, R) => {
    const a = hex('#7d6c50'), b = hex('#96846a'); p.fill(i => { const t = 0.1 + 0.55 * low[i] + 0.4 * low2[i] + 0.3 * (mid[i] - 0.5), s = 0.965 + 0.07 * fine[i], c = mixc(a, b, clamp(t, 0, 1)); return q4(c[0] * s, c[1] * s, c[2] * s, 0.28 + 0.16 * mid[i]); });
    for (let k = 0; k < 70; k++) p.dab(R.range(0, S), R.range(0, S), R.range(5, 9), R.range(3, 5), R.range(0, 3), hex('#6d5b43'), 0.24, -0.04, -0.2, 0.45);
    pebbles(p, 210, pal('#a2967e', '#867a63', '#afa48d', '#706452'), 1.3, 4.8, 0.4);
    for (let k = 0; k < 130; k++) { const a0 = R.range(0, 6.3); p.stroke(R.range(0, S), R.range(0, S), a0, R.range(9, 20), 1.7, hex('#a48f5a'), hex('#b8a570'), 0.5, 0.5, R.range(-0.1, 0.1), 0.9); }
  });
  // 12 Acker: Furchen im Halbkachelmass
  add(113, (p, R) => {
    const a = hex('#3f3124'), b = hex('#735a41'); p.fill((i, x, y) => { const w = (y / S * 9 + (low[i] - 0.5) * 0.35) % 1, r = Math.pow(0.5 - 0.5 * Math.cos(w * 6.283), 0.8), lit = 0.12 * Math.sin(w * 6.283), t = clamp(r * 0.72 + 0.4 * (mid[i] - 0.4) + lit, 0, 1), s = 0.93 + 0.14 * fine[i], c = mixc(a, b, t); return q4(c[0] * s, c[1] * s, c[2] * s, 0.14 + 0.5 * r); });
    for (let k = 0; k < 520; k++) { const r = R.range(2, 5.5); p.dab(R.range(0, S), R.range(0, S), r, r * 0.75, R.range(0, 3), mulc(hex('#68503a'), R.range(0.75, 1.2)), 0.4, 0.2, 0.34, 0.8); }
  });
  // 13 Pflaster aus Bruchstein, Gras in den Fugen
  add(114, p => {
    const A = cells(9, 9, 0.72, 211, [low, low2, 0.3]), cs = pal('#9a917f', '#867d6d', '#a89f8c', '#8f8777'), j = hex('#594c3a'), g = hex('#566236');
    p.fill(i => { const d = A.f2[i] - A.f1[i], gap = smooth(0.05, 0.16, d), bev = smooth(0.34, 0.16, d) * gap, k = A.id[i]; let c = mulc(cs[(k * 97 | 0) % 4], 0.9 + 0.2 * k); c = mulc(c, 1 + bev * clamp(-(A.dx[i] * 0.6 + A.dy[i] * 0.8) * 0.8, -0.22, 0.2) + 0.12 * (mid[i] - 0.5)); c = mixc(mixc(j, g, smooth(0.45, 0.62, low2[i])), c, gap); const s = 0.97 + 0.06 * fine[i]; return q4(c[0] * s, c[1] * s, c[2] * s, 0.2 + gap * (0.4 + 0.12 * k)); });
  });
  // 14 Flussbett: runde Kiesel
  add(115, p => { base(p, hex('#5f5946'), hex('#736953'), 0.25, 0.12); pebbles(p, 900, pal('#77766a', '#8a8473', '#5f6357', '#968d79', '#706959', '#64594a'), 3, 15, 0.34, 0.34); });
  return out;
}

// Malauftrag zu Ende fuehren; bricht er ab, gibt es eine Fehlermeldung statt einer Endlosschleife
const zuEnde = (job, hol) => { while (!hol()) if (job.next().done && !hol()) throw new Error('Texturen wurden nicht fertig gemalt'); return hol(); };
let _tex = null, _texJob = null;
function* groundSteps() {
  const P = paintAll(), data = new Uint8Array(NN * 4 * GT_COUNT), rel = new Uint8Array(NN * 2 * GT_COUNT), avg = [], L = new THREE.Color();
  for (let q = 0; q < P.length; q++) {
    yield q / P.length; const { c, h } = P[q](); let o = q * NN * 4, r = 0, g = 0, b = 0;
    for (let i = 0; i < NN; i++) { const j = i * 3; data[o++] = clamp(c[j] * 255, 0, 255); data[o++] = clamp(c[j + 1] * 255, 0, 255); data[o++] = clamp(c[j + 2] * 255, 0, 255); data[o++] = clamp(h[i] * 255, 0, 255); if ((i & 7) === 0) { r += c[j] * c[j]; g += c[j + 1] * c[j + 1]; b += c[j + 2] * c[j + 2]; } }
    for (let y = 0, o = q * NN * 2; y < S; y++) { const u = ((y + 1) & W) * S, d = ((y - 1) & W) * S, m = y * S; for (let x = 0; x < S; x++) { rel[o++] = clamp(127.5 + (h[m + ((x + 1) & W)] - h[m + ((x - 1) & W)]) * 127.5, 0, 255); rel[o++] = clamp(127.5 + (h[u + x] - h[d + x]) * 127.5, 0, 255); } }
    const n = NN / 8; L.setRGB(Math.sqrt(r / n), Math.sqrt(g / n), Math.sqrt(b / n), THREE.SRGBColorSpace); avg.push(new THREE.Vector3(L.r, L.g, L.b));
  }
  const t = new THREE.DataArrayTexture(data, S, S, GT_COUNT); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  const s = new THREE.DataArrayTexture(rel, S, S, GT_COUNT); s.format = THREE.RGFormat; s.type = THREE.UnsignedByteType; s.wrapS = s.wrapT = THREE.RepeatWrapping; s.magFilter = THREE.LinearFilter; s.minFilter = THREE.LinearMipmapLinearFilter; s.generateMipmaps = true; s.needsUpdate = true;
  t.userData = { avg, relief: s }; _tex = t; // relief = Steigung der Hoehe je zwei Bildpunkte, 0,5 = eben: ein Zugriff statt drei
  if (_leaf) TAFELN.clear();
}
// Array-Textur aller Boeden; avg = mittlere Farbe je Ebene (linear) fuer Gras und Fernsicht
export function groundTex() { return _tex || zuEnde(_texJob ||= groundSteps(), () => _tex); }
// Alle Texturen haeppchenweise (je Schritt eine Ebene), damit der Ladebalken weiterlaeuft: for (const f of warmTextures()) { …; await luft(); }. Freiwillig, ohne Vorwaermen malt der erste Zugriff alles auf einmal
export function* warmTextures() { const a = _tex || (_texJob ||= groundSteps()), b = _leaf || (_leafJob ||= leafSteps()); let r; while (!_tex && !(r = a.next()).done) yield r.value * 0.6; while (!_leaf && !(r = b.next()).done) yield 0.6 + 0.35 * r.value; groundTex(); leafTex(); rippleTex(); yield 1; }

let _rip = null;
// Kraeusel des Wassers: RG = Steigung, B = Hoehe, A = Eisrisse
export function rippleTex() {
  if (_rip) return _rip; const n = 256, h = new Float32Array(n * n), d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.55 * fbm(x / n * 7 + 0.6 * fbm(x / n * 3, y / n * 3, 2, 5, 3), y / n * 7, 3, 401, 7) + 0.45 * (1 - Math.abs(fbm(x / n * 5, y / n * 5, 3, 433, 5) * 2 - 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, X = (a, b) => h[((b + n) % n) * n + (a + n) % n], gx = X(x + 1, y) - X(x - 1, y), gy = X(x, y + 1) - X(x, y - 1), o = i * 4;
    const cr = smooth(0.035, 0.0, Math.abs(fbm(x / n * 4, y / n * 4, 4, 877, 4) - 0.5)); d[o] = clamp(127.5 + gx * 900, 0, 255); d[o + 1] = clamp(127.5 + gy * 900, 0, 255); d[o + 2] = clamp(h[i] * 255, 0, 255); d[o + 3] = clamp(cr * 255, 0, 255);
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (_rip = t);
}

// ---------- Laub, Nadeln, Zweige, Rinden, Fels fuer den Pflanzenbaukasten ----------
// RGB = Farbfaktor / 2 (0,5 = neutral), A = Deckung. Buschige Ebenen fuellen eine Scheibe, Wedel laufen von links (Ansatz) nach rechts (Spitze)
export const LV = { BEECH: 0, OAK: 1, BIRCH: 2, SPRUCE: 3, PINE: 4, LARCH: 5, TWIG: 6, BARK: 7, BIRCHBARK: 8, ROCK: 9, FERN: 10, REED: 11, WOOD: 12, HERB: 13 };
const LV_COUNT = 14, LS = 256;
function paintLeaves() {
  const out = [], mid = table(14, 3, 23, 256), low = table(4, 4, 11, 128), fine = table(80, 2, 37, 512);
  const add = (seed, fn) => out.push(() => { const p = new Painter(seed); p.edge = true; p.flat(0.66, 0.68, 0.62, 0); fn(p, p.R); return p; });
  const tone = (v, w = 0) => col3(v * (1 + w), v, v * (0.94 - w * 1.4)); // w > 0 gelblicher
  // Blatt mit gelapptem oder gezaehntem Rand, zur Spitze heller
  const blatt = (p, x, y, len, wid, a, q, o = {}) => {
    const ca = Math.cos(a), sa = Math.sin(a), m = len * 0.55 + 2, lob = o.lob || 0, ln = o.ln || 9, pw = o.pw || 1.8, off = o.off || 0, L = len * 0.5, H = wid * 0.5 * (1 + Math.abs(lob)) + 0.51, c = p.c, h = p.h, r0 = q[0], g0 = q[1], b0 = q[2], ie = Math.min(S - 2, Math.floor(x + m));
    for (let j = Math.max(1, Math.floor(y - m)); j <= y + m && j <= S - 2; j++) {
      const dy = j - y, row = j << 9; sa0 = Math.max(1, Math.floor(x - m)) - x; sb0 = ie - x; span(ca, -L - dy * sa - 0.01, L - dy * sa + 0.01); span(-sa, -H - dy * ca, H - dy * ca);
      for (let i = Math.ceil(x + sa0 - 1e-6), e = Math.floor(x + sb0 + 1e-6); i <= e; i++) {
        const dx = i - x, u = (dx * ca + dy * sa) / L, v = -dx * sa + dy * ca; if (u < -1 || u > 1) continue;
        let hw = wid * 0.5 * (1 - Math.pow(Math.abs(u + off * (1 - u * u)), pw)); if (lob) hw *= 1 + lob * Math.cos(u * ln); const cov = clamp(hw - Math.abs(v) + 0.5, 0, 1); if (cov <= 0) continue;
        const rib = Math.abs(v) < 1.5 ? 1.12 : 1, s = rib * (1 + 0.15 * clamp(v / (hw + 0.5), -1, 1)) * (0.93 + 0.10 * u), edge = 0.80 + 0.20 * clamp((hw - Math.abs(v)) / 4, 0, 1), w = row | i, k = w * 3;
        c[k] += (r0 * s * edge - c[k]) * cov; c[k + 1] += (g0 * s * edge - c[k + 1]) * cov; c[k + 2] += (b0 * s * edge - c[k + 2]) * cov; h[w] += (1 - h[w]) * cov;
      }
    }
  };
  // Blattscheibe: aussen dunkel zuerst, oben hell zuletzt
  const disc = (p, n, R0, len, wid, o = {}) => { const R = p.R; for (let k = 0; k < n; k++) { const t = k / n, a = R.range(0, 6.283), r = (o.fill ? R0 * Math.sqrt(R.next()) : R0 * Math.sqrt(lerp(0.72, 0.02, t * R.range(0.7, 1.3) > 1 ? 1 : t))) * R.range(0.8, 1.08), v = lerp(o.lo ?? 0.56, o.hi ?? 1.20, Math.pow(t, 0.9)) * R.range(0.90, 1.10); blatt(p, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r, len * R.range(0.78, 1.18), wid * R.range(0.8, 1.15), a + R.range(-0.95, 0.95), tone(v, R.range(-0.03, 0.10) * t), o); } };
  const twig = (p, x, y, a, len, w0, w1, v) => p.stroke(x, y, a, len, w0, tone(v, 0.02), tone(v * 1.15, 0.02), 1, 1, p.R.range(-0.08, 0.08), 1);
  // 0 Buche, 1 Eiche, 2 Birke
  add(201, p => disc(p, 96, 196, 104, 60, {}));
  add(202, p => disc(p, 92, 196, 116, 66, { lob: 0.30, ln: 10.5, pw: 2.4, off: -0.12, lo: 0.52, hi: 1.18 }));
  add(203, (p, R) => { for (let k = 0; k < 26; k++) { const a = R.range(0, 6.28), r = R.range(20, 120); twig(p, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r, a, R.range(60, 120), 4, 2, 0.5); } disc(p, 120, 208, 66, 48, { pw: 1.25, off: 0.32, fill: true, lo: 0.62, hi: 1.24 }); });
  // Nadelwedel: Achse, Seitenzweige, dichte Nadeln
  const wedel = (p, o) => {
    const R = p.R, x0 = 14, x1 = 496, L = x1 - x0; const needles = (x, y, a, len, v0, step, nl, nw) => { for (let q = 0; q < len; q += step) { const t = q / len, px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; for (const s of [-1, 1]) { const v = lerp(v0, v0 + o.gain, t) * R.range(0.86, 1.14); p.stroke(px, py, a + s * R.range(o.na * 0.75, o.na * 1.15), nl * R.range(0.8, 1.2) * (1 - 0.35 * t), nw, tone(v * 0.86, 0), tone(v * 1.12, o.warm * t), 1, 1, s * 0.12, 1); } } };
    const n = o.n, rows = []; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.5 : 0)) / n, len = o.side * Math.pow(1 - t, o.pw) * smooth(-0.12, 0.16, t) + o.min, a = s * lerp(o.a0, o.a1, t) + R.range(-0.09, 0.09); rows.push([x0 + t * L * 0.94, 256 + R.range(-3, 3), a, len, t]); }
    for (let pass = 0; pass < 2; pass++) for (const [x, y, a, len, t] of rows) if (pass === 0) { if (o.stem) twig(p, x, y, a, len, o.stem, 2, 0.42); } else needles(x, y, a, len, o.v0 + 0.10 * t, o.step, o.nl, o.nw);
    twig(p, x0, 256, 0, L * 0.9, o.axis, 3, 0.46); needles(x0 + 40, 256, 0, L - 66, o.v0 + 0.12, o.step, o.nl * 0.9, o.nw);
  };
  add(204, p => wedel(p, { n: 15, side: 218, pw: 0.85, min: 20, a0: 1.05, a1: 0.62, na: 0.72, step: 5.5, nl: 27, nw: 6.4, v0: 0.60, gain: 0.48, warm: 0.10, axis: 9, stem: 5 }));
  // 4 Kiefer: Nadelquasten
  add(205, (p, R) => { const c = [[256, 256]]; for (let k = 0; k < 8; k++) c.push([256 + Math.cos(k * 0.785) * 138, 256 + Math.sin(k * 0.785) * 138]); c.sort(() => R.next() - 0.5); c.push([246, 262]); c.forEach(([x, y], q) => { const b = q / c.length; for (let k = 0; k < 74; k++) { const a = R.range(0, 6.283), l = R.range(62, 104), v = lerp(0.50, 0.98, b) * R.range(0.85, 1.15); p.stroke(x + R.range(-10, 10), y + R.range(-10, 10), a, l, 7, tone(v * 0.70), tone(v * 1.28, 0.05), 1, 1, R.range(-0.14, 0.14), 1); } }); });
  // 5 Laerche: lockere Zweige mit weichen Bueschelchen
  add(206, (p, R) => { const tuft = (x, y, v) => { for (let k = 0; k < 11; k++) p.stroke(x, y, R.range(0, 6.283), R.range(15, 27), 5, tone(v * 0.82), tone(v * 1.18, 0.05), 1, 1, 0, 1); }; twig(p, 12, 256, 0, 450, 8, 3, 0.45); for (let k = 0; k < 13; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.5 : 0)) / 13, x = 16 + t * 440, a = s * lerp(1.0, 0.55, t), len = 178 * Math.pow(1 - t, 0.75) * smooth(-0.1, 0.18, t) + 22; twig(p, x, 256, a, len, 4.5, 2, 0.46); for (let q = 12; q < len; q += 21) tuft(x + Math.cos(a) * q, 256 + Math.sin(a) * q, R.range(0.78, 1.12)); } for (let q = 30; q < 480; q += 22) tuft(q, 256, R.range(0.85, 1.15)); });
  // 6 kahles Geaest: Faecher vom unteren Rand
  add(207, (p, R) => { const grow = (x, y, a, len, w, d) => { const b = R.range(-0.12, 0.12), v = 0.72 + 0.10 * d + R.range(-0.06, 0.06); p.stroke(x, y, a, len * 1.08, w, tone(v), tone(v * 1.08), 1, 1, b, 1); if (d >= 5) return; const ex = x + Math.cos(a) * len - Math.sin(a) * b * len, ey = y + Math.sin(a) * len + Math.cos(a) * b * len, n = d === 0 ? 4 : R.int(2, 3); for (let k = 0; k < n; k++) grow(ex - Math.cos(a) * len * R.range(0, 0.35), ey - Math.sin(a) * len * R.range(0, 0.35), a + (k - (n - 1) / 2) * R.range(0.42, 0.66) + R.range(-0.12, 0.12), len * R.range(0.68, 0.86), Math.max(3.6, w * 0.66), d + 1); }; grow(256, 6, 1.571, 118, 17, 0); grow(250, 60, 1.9, 96, 11, 1); grow(262, 50, 1.22, 96, 11, 1); });
  // 7 Rinde, 8 Birkenrinde, 9 Fels
  const solid = (seed, fn) => out.push(() => { const p = new Painter(seed); fn(p, p.R); return p; });
  const groove = table(9, 3, 311, 256), grain = table(22, 3, 517, 256, (x, y, o, sd, pr) => fbm(x, y * 5 / 22, o, sd, pr));
  solid(208, p => p.fill((i, x, y) => { const g = Math.abs(((x / S * 11 + (groove[i] - 0.5) * 2.4 + (mid[i] - 0.5) * 0.7) % 1 + 1) % 1 - 0.5) * 2, v = 0.60 + 0.42 * smooth(0.1, 0.6, g) + 0.30 * (grain[i] - 0.5) + 0.2 * (low[i] - 0.5); return q4(v * 1.02, v, v * 0.96, 1); }));
  solid(209, (p, R) => { p.fill(i => { const v = 0.98 + 0.12 * (mid[i] - 0.5) + 0.10 * (fine[i] - 0.5); return q4(v, v * 0.99, v * 0.95, 1); }); for (let k = 0; k < 46; k++) { const x = R.range(0, S), y = R.range(0, S), l = R.range(26, 90); p.dab(x, y, l, R.range(3, 8), R.range(-0.06, 0.06), [0.22, 0.21, 0.21], 1, 0, 0, 0.85); } for (let k = 0; k < 90; k++) p.dab(R.range(0, S), R.range(0, S), R.range(8, 22), 2, 0, [0.5, 0.48, 0.46], 1, 0, 0, 0.6); });
  solid(210, (p, R) => { p.fill(i => { const v = 0.94 + 0.34 * (low[i] - 0.5) + 0.22 * (mid[i] - 0.5) + 0.12 * (fine[i] - 0.5); return q4(v * 1.01, v, v * 0.98, 1); }); for (let k = 0; k < 26; k++) { const a = R.range(0, 6.3); p.stroke(R.range(0, S), R.range(0, S), a, R.range(60, 190), 5, [0.58, 0.57, 0.56], [0.7, 0.69, 0.68], 1, 1, R.range(-0.3, 0.3), 0.8); } for (let k = 0; k < 120; k++) p.dab(R.range(0, S), R.range(0, S), R.range(6, 26), R.range(5, 18), R.range(0, 3), tone(R.range(0.86, 1.16)), 1, 0, 0.1, 0.35); });
  // 10 Farnwedel, 11 Schilf (unten = Ansatz), 12 Schnittholz mit Ringen, 13 Krautbueschel (unten = Ansatz)
  add(211, (p, R) => { twig(p, 8, 256, 0, 480, 7, 3, 0.7); for (let k = 0; k < 24; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.4 : 0)) / 24, x = 30 + t * 440, l = (176 * Math.pow(1 - t, 0.8) + 12) * smooth(-0.15, 0.2, t), a = s * lerp(1.35, 0.8, t); blatt(p, x + Math.cos(a) * l * 0.5, 256 + Math.sin(a) * l * 0.5, l, 25 - 9 * t, a, tone(lerp(0.70, 1.15, t) * R.range(0.9, 1.1), 0.05), { lob: 0.16, ln: 16, pw: 1.5 }); } });
  add(212, (p, R) => { for (let k = 0; k < 34; k++) { const x = 256 + R.range(-150, 150), a = 1.571 - (x - 256) / 520 + R.range(-0.13, 0.13), v = lerp(0.62, 1.12, k / 34); p.stroke(x, 0, a, R.range(300, 490), R.range(15, 24), tone(v * 0.75), tone(v * 1.12, 0.05), 1, 1, R.range(-0.14, 0.14), 1); } for (let k = 0; k < 7; k++) { const x = 256 + R.range(-120, 120), h = R.range(380, 480); p.stroke(x, 0, 1.571, h, 6, [0.8, 0.8, 0.6], [0.9, 0.85, 0.6], 1, 1, 0, 1); p.dab(x, h - 26, 9, 34, 0, [0.72, 0.42, 0.26], 1, 0, 0.2, 1); } });
  solid(213, p => p.fill((i, x, y) => { const d = Math.hypot(x - 256, y - 256) / 256, r = 0.5 + 0.5 * Math.sin(d * 46 + (mid[i] - 0.5) * 5), v = 0.86 + 0.18 * r + 0.1 * (fine[i] - 0.5) - 0.12 * smooth(0.86, 0.98, d); return q4(v * 1.03, v, v * 0.93, 1); }));
  add(214, (p, R) => { for (let k = 0; k < 40; k++) { const x = 256 + R.range(-60, 60), a = 1.571 + R.range(-0.95, 0.95), v = lerp(0.6, 1.15, k / 40); p.stroke(x, 0, a, R.range(200, 440), R.range(18, 30), tone(v * 0.72), tone(v * 1.15, 0.06), 1, 1, R.range(-0.3, 0.3), 1); } });
  return out;
}
let _leaf = null, _leafJob = null;
function* leafSteps() {
  const P = paintLeaves(), n = LS * LS, data = new Uint8Array(n * 4 * LV_COUNT);
  for (let q = 0; q < P.length; q++) {
    yield q / P.length; const { c, h } = P[q](); let o = q * n * 4;
    for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) { const i = (y << 10) | (x << 1), j = i + S, u = i * 3, v = j * 3, r = c[u] + c[u + 3] + c[v] + c[v + 3], g = c[u + 1] + c[u + 4] + c[v + 1] + c[v + 4], b = c[u + 2] + c[u + 5] + c[v + 2] + c[v + 5], a = h[i] + h[i + 1] + h[j] + h[j + 1]; data[o++] = clamp(r * 31.9, 0, 255); data[o++] = clamp(g * 31.9, 0, 255); data[o++] = clamp(b * 31.9, 0, 255); data[o++] = clamp(a * 63.8, 0, 255); }
  }
  const t = new THREE.DataArrayTexture(data, LS, LS, LV_COUNT); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; _leaf = t; if (_tex) TAFELN.clear();
}
export function leafTex() { return _leaf || zuEnde(_leafJob ||= leafSteps(), () => _leaf); }
