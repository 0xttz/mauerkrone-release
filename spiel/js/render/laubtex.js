// Blatt-, Nadel-, Rinden- und Felsbilder der Pflanzen: eine Array-Textur, beim Start gemalt. Keine Bilddateien.
// Eigene Datei neben groundtex.js (Boden): Der Pinsel ist derselbe, die Pflanzen brauchen davon nur Strich und Tupfer.
import * as THREE from '../../lib/three.webgpu.js';
import { RNG, hash2 } from '../core/rng.js';
import { fbm } from '../core/noise.js';
import { clamp, smooth, lerp } from '../core/math.js';
import { groundTex, rippleTex, warmTextures as bodenWarm } from './groundtex.js';

const S = 512, W = S - 1, NN = S * S;
// Beim Malen entstehen Millionen kurzlebiger Farben: sie kommen aus einem Ringpuffer (gueltig fuer die naechsten 63 Aufrufe), Fuellfarben aus einem festen Feld
const RING = Array.from({ length: 64 }, () => [0, 0, 0]), Q4 = [0, 0, 0, 0]; let ri = 0;
const col3 = (r, g, b) => { const o = RING[ri = (ri + 1) & 63]; o[0] = r; o[1] = g; o[2] = b; return o; }, q4 = (r, g, b, h) => { Q4[0] = r; Q4[1] = g; Q4[2] = b; Q4[3] = h; return Q4; };
// ---------- Rauschtafeln (grob gerechnet, weich vergroessert) ----------
const TAFELN = new Map(); 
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
  const twig = (p, x, y, a, len, w0, w1, v) => p.stroke(x, y, a, len, w0, tone(v, 0.02), tone(v * 1.15, 0.02), 1, 1, p.R.range(-0.08, 0.08), 1);
  // Laubbueschel: kleine Polster aus Blaettern, unregelmaessig ueber einen gekerbten Fleck gestreut, jedes unten dunkel und oben hell, am Rand einzelne Blaetter. Von weitem bleibt so ein Korn stehen statt einer Scheibe oder eines Sterns
  const bueschel = (p, o, mal) => {
    const R = p.R, ph = [R.range(0, 6.283), R.range(0, 6.283)], rand = a => o.R * (0.86 + 0.10 * Math.sin(a * 2 + ph[1] * 1.7) + 0.09 * Math.sin(a * 3 + ph[0]) + 0.08 * Math.sin(a * 5 + ph[1]) + 0.04 * Math.sin(a * 9 + ph[0] * 2.3)), c = [];
    for (let k = 0; k < o.polster; k++) { let best = null, bd = -1; for (let t = 0; t < 8; t++) { const a = R.range(0, 6.283), r = Math.sqrt(R.next()) * (rand(a) - o.r * 0.55), x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r; let m = 1e9; for (const e of c) m = Math.min(m, (e[0] - x) ** 2 + (e[1] - y) ** 2); if (m > bd) { bd = m; best = [x, y, o.r * R.range(0.62, 1.2)]; } } c.push(best); }
    for (let k = 0; k < o.lose; k++) { const a = R.range(0, 6.283), r = Math.min(238, rand(a) * R.range(0.84, 1.08)); mal(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, a, R.range(0.50, 0.72)); } // lose Blaetter am Rand
    c.sort((a, b) => Math.hypot(b[0] - 256, b[1] - 256) - Math.hypot(a[0] - 256, a[1] - 256) + R.range(-90, 90));
    c.forEach(([x, y, r], q) => { for (let k = 0; k < o.blatt; k++) { const t = k / o.blatt, a = R.range(0, 6.283), e = r * Math.sqrt(R.next()) * lerp(1.12, 0.62, t); mal(x + Math.cos(a) * e, y + Math.sin(a) * e + r * 0.20 * (t - 0.5), a, lerp(o.lo, o.hi, Math.pow(t, 0.8)) * lerp(0.86, 1.04, q / c.length)); } });
  };
  // Laub auch ohne Deckung ringsum: Der blickdichte Kern zeigt die ganze Kachel, dort staenden sonst glatte Flecken
  const grund = p => { const R = p.R; for (let k = 0; k < 700; k++) blatt(p, R.range(0, S), R.range(0, S), 32 * R.range(0.75, 1.25), 20 * R.range(0.8, 1.15), R.range(0, 6.283), tone(lerp(0.40, 0.94, k / 700) * R.range(0.88, 1.12), 0.02)); p.h.fill(0); };
  // 0 Buche, 1 Eiche, 2 Birke (Reiser haengen, Karten stehen aufrecht)
  add(201, (p, R) => { grund(p); bueschel(p, { R: 228, polster: 26, r: 47, blatt: 27, lose: 90, lo: 0.30, hi: 1.12 }, (x, y, a, v) => blatt(p, x, y, 27 * R.range(0.75, 1.25), 17 * R.range(0.8, 1.15), a + R.range(-1.1, 1.1), tone(v * R.range(0.90, 1.10), R.range(-0.03, 0.04) * v))); });
  add(202, (p, R) => { grund(p); bueschel(p, { R: 227, polster: 21, r: 52, blatt: 25, lose: 72, lo: 0.28, hi: 1.10 }, (x, y, a, v) => blatt(p, x, y, 33 * R.range(0.75, 1.25), 20 * R.range(0.8, 1.15), a + R.range(-1.1, 1.1), tone(v * R.range(0.90, 1.10), R.range(-0.03, 0.04) * v), { lob: 0.30, ln: 10.5, pw: 2.4, off: -0.12 })); });
  add(203, (p, R) => { grund(p); const n = 44; for (let q = 0; q < n; q++) { const h = q / n, a = R.range(0, 6.283), r = Math.sqrt(R.next()) * lerp(196, 140, h), x = 256 + Math.cos(a) * r, y = 330 + Math.sin(a) * r * 0.78, l = R.range(80, 200) * (1 - 0.35 * h), b = R.range(-0.16, 0.16) - (x - 256) * 0.0006; p.stroke(x, y, -1.571, l * 0.96, 3, tone(0.42), tone(0.5), 1, 1, b, 1); for (let k = 0, m = Math.round(l / 7); k < m; k++) { const t = (k + R.next()) / m, s = k % 2 ? 1 : -1, v = lerp(0.50, 1.10, h) * lerp(1.06, 0.88, t) * R.range(0.86, 1.12); blatt(p, x + b * l * t * t + s * R.range(4, 24) * (1 - 0.3 * t), y - l * t, 28 * R.range(0.8, 1.2), 19, -1.571 + s * R.range(0.3, 1.1), tone(v, 0.05 * h), { pw: 1.25, off: 0.32 }); } } });
  // Nadelwedel: Achse, ungleich lange Seitenzweige mit Luecken, kurze dichte Nadeln, fransige Spitze
  const wedel = (p, o) => {
    const R = p.R, x0 = 14, L = 482; const needles = (x, y, a, len, v0, step, nl, nw) => { for (let q = 0; q < len; q += step) { const t = q / len, px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; for (const s of [-1, 1]) { const v = lerp(v0, v0 + o.gain, t) * R.range(0.86, 1.14); p.stroke(px, py, a + s * R.range(o.na * 0.7, o.na * 1.2), nl * R.range(0.8, 1.25) * (1 - 0.3 * t), nw, tone(v * 0.82, 0), tone(v * 1.14, o.warm * t), 1, 1, s * 0.12, 1); } } };
    const n = o.n, rows = []; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.5 : 0)) / n, kurz = R.chance(0.16) ? 0.45 : R.range(0.74, 1.12), len = (o.side * Math.pow(1 - t, o.pw) * smooth(-0.14, 0.18, t)) * kurz + o.min, a = s * lerp(o.a0, o.a1, t) + R.range(-0.13, 0.13); rows.push([x0 + t * L * 0.93, 256 + R.range(-3, 3), a, Math.min(len, 236 / Math.max(0.2, Math.abs(Math.sin(a)))), t]); }
    // jeder Seitenzweig verzweigt sich noch einmal, sonst liest man Farnblaetter
    const fein = rows.flatMap(([x, y, a, len, t]) => { const f = []; for (let q = o.abst * R.range(0.6, 1); q < len - 14; q += o.abst * R.range(0.8, 1.25)) { const s = f.length & 1 ? 1 : -1, l = Math.min(len - q, o.neben) * R.range(0.65, 1.1); f.push([x + Math.cos(a) * q, y + Math.sin(a) * q, a + s * R.range(0.40, 0.65), l, t]); } return f; });
    for (const [x, y, a, len] of rows) twig(p, x, y, a, len, o.stem, 2, 0.34);
    for (const [x, y, a, len, t] of fein) needles(x, y, a, len, o.v0 + 0.02 + 0.08 * t, o.step * 1.15, o.nl * 0.9, o.nw * 0.9);
    for (const [x, y, a, len, t] of rows) needles(x, y, a, len, o.v0 + 0.10 * t, o.step, o.nl, o.nw);
    twig(p, x0, 256, 0, L * 0.88, o.axis, 3, 0.36); needles(x0 + 46, 256, 0, L - 78, o.v0 + 0.08, o.step * 1.3, o.nl, o.nw);
  };
  add(204, p => wedel(p, { n: 14, side: 232, pw: 0.78, min: 18, a0: 1.08, a1: 0.56, na: 0.72, step: 5, nl: 16, nw: 4.6, abst: 25, neben: 34, v0: 0.50, gain: 0.54, warm: 0.08, axis: 8, stem: 4 }));
  // 4 Kiefer: viele kleine Nadelquasten mit Luecken dazwischen, hintere dunkel, vordere hell. Duenne, ungleich lange Nadeln, nach oben hell und nach unten im Schatten: Breite gleich lange gaeben Sterne
  add(205, (p, R) => { const n = 92, c = []; for (let k = 0; k < n; k++) { const a = k * 2.4 + R.range(-0.3, 0.3), r = 212 * Math.sqrt((k + 0.3) / n) * R.range(0.86, 1.08); c.push([256 + Math.cos(a) * r, 256 + Math.sin(a) * r]); } c.sort(() => R.next() - 0.5); c.forEach(([x, y], q) => { const b = q / c.length, g = R.range(0.72, 1.16); if (q > 5) twig(p, 256, 256, Math.atan2(y - 256, x - 256), Math.hypot(x - 256, y - 256), 6, 3, 0.34); p.dab(x, y - 3, 11 * g, 9 * g, R.range(0, 3), tone(lerp(0.24, 0.46, b)), 1, 0, 0.3, 1); for (let k = 0; k < 54; k++) { const a = k * 2.4 + R.range(-0.5, 0.5), l = R.range(11, 33) * g, v = lerp(0.40, 1.00, b) * R.range(0.78, 1.20) * (1 + 0.28 * Math.sin(a)); p.stroke(x + R.range(-9, 9), y + R.range(-7, 7), a, l, 3.1, tone(v * 0.62), tone(v * 1.30, 0.05), 1, 1, R.range(-0.2, 0.2), 1); } }); });
  // 5 Laerche: lockere Zweige mit weichen Bueschelchen
  add(206, (p, R) => { const tuft = (x, y, v) => { for (let k = 0; k < 11; k++) p.stroke(x, y, R.range(0, 6.283), R.range(12, 22), 5.2, tone(v * 0.82), tone(v * 1.18, 0.05), 1, 1, 0, 1); }; twig(p, 12, 256, 0, 450, 8, 3, 0.45); for (let k = 0; k < 14; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.5 : 0)) / 14, x = 16 + t * 440, a = s * lerp(1.0, 0.55, t) + R.range(-0.1, 0.1), len = (196 * Math.pow(1 - t, 0.75) * smooth(-0.1, 0.18, t)) * R.range(0.68, 1.12) + 22; twig(p, x, 256, a, len, 4.5, 2, 0.46); for (let q = 12; q < len; q += 13) tuft(x + Math.cos(a) * q, 256 + Math.sin(a) * q, R.range(0.78, 1.12)); } for (let q = 30; q < 480; q += 18) tuft(q, 256, R.range(0.85, 1.15)); });
  // 6 kahles Geaest: Faecher vom unteren Rand, bis in feine Reiser, zwischen den Faechern bleibt Luft
  add(207, (p, R) => {
    const grow = (x, y, a, len, w, d) => { const b = R.range(-0.16, 0.16), v = 0.66 + 0.07 * d + R.range(-0.06, 0.06); p.stroke(x, y, a, len * 1.10, w, tone(v), tone(v * 1.08), 1, 1, b, 1); if (d >= 6 || len < 20) return; const n = d < 1 ? 3 : 2; for (let k = 0; k < n; k++) { const t = R.range(0.55, 1), ex = x + Math.cos(a) * len * t - Math.sin(a) * b * len * t * t, ey = y + Math.sin(a) * len * t + Math.cos(a) * b * len * t * t; grow(ex, ey, a + (k - (n - 1) / 2) * R.range(0.50, 0.86) + R.range(-0.16, 0.16), len * R.range(0.66, 0.86), Math.max(4.4, w * 0.66), d + 1); } };
    grow(256, 6, 1.571, 120, 14, 0); grow(252, 40, 2.05, 96, 9, 1); grow(260, 46, 1.08, 96, 9, 1);
  });
  // 7 Rinde, 8 Birkenrinde, 9 Fels
  const solid = (seed, fn) => out.push(() => { const p = new Painter(seed); fn(p, p.R); return p; });
  const groove = table(9, 3, 311, 256), grain = table(22, 3, 517, 256, (x, y, o, sd, pr) => fbm(x, y * 5 / 22, o, sd, pr));
  solid(208, p => p.fill((i, x, y) => { const g = Math.abs(((x / S * 11 + (groove[i] - 0.5) * 2.4 + (mid[i] - 0.5) * 0.7) % 1 + 1) % 1 - 0.5) * 2, v = 0.60 + 0.42 * smooth(0.1, 0.6, g) + 0.30 * (grain[i] - 0.5) + 0.2 * (low[i] - 0.5); return q4(v * 1.02, v, v * 0.96, 1); }));
  solid(209, (p, R) => { p.fill(i => { const v = 0.98 + 0.12 * (mid[i] - 0.5) + 0.10 * (fine[i] - 0.5); return q4(v, v * 0.99, v * 0.95, 1); }); for (let k = 0; k < 46; k++) { const x = R.range(0, S), y = R.range(0, S), l = R.range(26, 90); p.dab(x, y, l, R.range(3, 8), R.range(-0.06, 0.06), [0.22, 0.21, 0.21], 1, 0, 0, 0.85); } for (let k = 0; k < 90; k++) p.dab(R.range(0, S), R.range(0, S), R.range(8, 22), 2, 0, [0.5, 0.48, 0.46], 1, 0, 0, 0.6); });
  // Fels: feines Korn, waagrechte Schichtfugen, Risse, helle Flechtenflecken
  solid(210, (p, R) => {
    const flecht = table(7, 3, 733, 256), lage = table(10, 2, 911, 256, (x, y, o, sd, pr) => fbm(x * 0.2, y, o, sd, pr));
    p.fill((i, x, y) => { const w = y / S * 9 + (low[i] - 0.5) * 1.1 + (mid[i] - 0.5) * 0.35, k = Math.floor(w), t = w - k, fuge = smooth(0.10, 0.02, Math.min(t, 1 - t)) * smooth(0.40, 0.58, lage[i]), v = 0.93 + 0.12 * (hash2((k + 9) % 9, 3, 41) - 0.5) + 0.30 * (low[i] - 0.5) + 0.30 * (mid[i] - 0.5) + 0.26 * (fine[i] - 0.5) - 0.34 * fuge, f = smooth(0.56, 0.66, flecht[i] + 0.16 * (fine[i] - 0.5)) * 0.55; return q4(lerp(v * 1.01, 1.02, f), lerp(v, 1.05, f), lerp(v * 0.98, 0.92, f), 1); });
    const riss = (x, y, a, n, w) => { for (let k = 0; k < n; k++) { const l = R.range(18, 46), v = 0.42; p.stroke(x, y, a, l * 1.15, w * 2, [v, v * 0.97, v * 0.93], [v, v * 0.97, v * 0.93], 1, 1, 0, 0.85); x += Math.cos(a) * l; y += Math.sin(a) * l; a += R.range(-0.7, 0.7); if (k > 1 && R.next() < 0.25) riss(x, y, a + R.range(0.6, 1.2), n - k - 1, w * 0.7); } }; for (let k = 0; k < 9; k++) riss(R.range(0, S), R.range(0, S), 1.571 + R.range(-0.6, 0.6), R.int(3, 6), R.range(2.2, 3.6));
    for (let k = 0; k < 260; k++) p.dab(R.range(0, S), R.range(0, S), R.range(2, 6), R.range(2, 5), R.range(0, 3), tone(R.range(0.66, 1.18)), 1, 0, 0, 0.45);
  });
  // 10 Farnwedel, 11 Schilf (unten = Ansatz), 12 Schnittholz mit Ringen, 13 Krautbueschel (unten = Ansatz)
  add(211, (p, R) => { // gefiedert, jede Fieder selbst gezaehnt, zwischen den Fiedern Luft
    twig(p, 8, 256, 0, 484, 7, 3, 0.62); for (let k = 0; k < 17; k++) for (const s of [-1, 1]) { const t = (k + (s > 0 ? 0.4 : 0)) / 17, x = 40 + t * 436, l = (200 * Math.pow(1 - t, 0.85) + 14) * smooth(-0.12, 0.22, t) * R.range(0.86, 1.08), a = s * lerp(1.32, 0.80, t) + R.range(-0.07, 0.07), v = lerp(0.62, 1.02, t) * R.range(0.88, 1.12), ca = Math.cos(a), sa = Math.sin(a), n = Math.max(3, Math.round(l / 11)); for (let q = 0; q < n; q++) { const e = q / n, b = (1 - e) * 13 + 5; for (const w of [-1, 1]) p.stroke(x + ca * l * e, 256 + sa * l * e, a + w * 1.0, b * (1.15 - 0.2 * t), 9, tone(v * 0.82, 0.02), tone(v * 1.12, 0.06), 1, 1, 0, 1); } p.stroke(x, 256, a, l, 6, tone(v * 0.8), tone(v * 1.1), 1, 1, 0, 1); } });
  add(212, (p, R) => { // Schilf: schmale Halme verschiedener Hoehe, geknickte darunter, braune Rispen, wenige Kolben
    for (let k = 0; k < 52; k++) { const x = 256 + R.range(-140, 140), a = 1.571 - (x - 256) / 460 + R.range(-0.17, 0.17), v = lerp(0.52, 1.04, k / 52); p.stroke(x, 0, a, R.range(210, 480), R.range(8, 15), tone(v * 0.70), tone(v * 1.12, 0.06), 1, 1, R.range(-0.22, 0.22), 1); }
    for (let k = 0; k < 9; k++) { const x = 256 + R.range(-125, 125), h = R.range(330, 470), a = 1.571 - (x - 256) / 620, ex = x + Math.cos(a) * h, ey = Math.sin(a) * h; p.stroke(x, 0, a, h * 1.05, 7, [0.72, 0.68, 0.48], [0.80, 0.72, 0.50], 1, 1, 0, 1); if (k % 3 === 0) p.dab(ex, ey - 24, 7, 28, 0, [0.44, 0.30, 0.20], 1, 0, 0.2, 1); else for (let q = 0; q < 12; q++) p.stroke(ex, ey - q * 6, 1.571 + (q % 2 ? 1 : -1) * R.range(0.25, 0.7) + 0.2, R.range(20, 40), 5, [0.56, 0.43, 0.32], [0.72, 0.58, 0.44], 1, 1, R.range(-0.2, 0.2), 1); } });
  solid(213, p => p.fill((i, x, y) => { const d = Math.hypot(x - 256, y - 256) / 256, r = 0.5 + 0.5 * Math.sin(d * 46 + (mid[i] - 0.5) * 5), v = 0.86 + 0.18 * r + 0.1 * (fine[i] - 0.5) - 0.12 * smooth(0.86, 0.98, d); return q4(v * 1.03, v, v * 0.93, 1); }));
  add(214, (p, R) => { // Gras und Stauden: viele duenne Halme, ueberhaengende Spitzen, darueber Aehren und Dolden
    for (let k = 0; k < 74; k++) { const x = 256 + R.range(-105, 105), a = 1.571 - (x - 256) / 260 + R.range(-0.30, 0.30), v = lerp(0.50, 1.06, k / 74); p.stroke(x, 0, a, R.range(150, 390), R.range(8, 14), tone(v * 0.70), tone(v * 1.15, 0.07), 1, 1, R.range(-0.38, 0.38), 1); }
    for (let k = 0; k < 11; k++) { const x = 256 + R.range(-95, 95), a = 1.571 - (x - 256) / 330 + R.range(-0.08, 0.08), h = R.range(330, 460), v = R.range(0.80, 1.05), ex = x + Math.cos(a) * h, ey = Math.sin(a) * h; p.stroke(x, 0, a, h * 1.08, 7, tone(v * 0.75), tone(v, 0.06), 1, 1, 0, 1); if (k % 4 === 3) for (let q = -3; q <= 3; q++) { const b = a + q * 0.30, r = 40 - Math.abs(q) * 3; p.stroke(ex, ey - 12, b, r, 5, tone(v * 0.8), tone(v), 1, 1, 0, 1); p.dab(ex + Math.cos(b) * r * 0.8, ey - 12 + Math.sin(b) * r * 0.8, 8, 6, b, tone(v * 0.92, 0.08), 1, 0, 0.1, 1); } else for (let q = 0; q < 13; q++) p.stroke(ex - Math.cos(a) * q * 6, ey - Math.sin(a) * q * 6, a + (q % 2 ? 1 : -1) * R.range(0.2, 0.5), R.range(14, 26), 6, tone(v * 0.85, 0.05), tone(v * 1.12, 0.10), 1, 1, 0, 1); } });
  return out;
}
const zuEnde = (job, hol) => { while (!hol()) if (job.next().done && !hol()) throw new Error('Blattbilder wurden nicht fertig gemalt'); return hol(); };
let _leaf = null, _leafJob = null;
function* leafSteps() {
  const P = paintLeaves(), n = LS * LS, data = new Uint8Array(n * 4 * LV_COUNT);
  for (let q = 0; q < P.length; q++) {
    yield q / P.length; const { c, h } = P[q](); let o = q * n * 4;
    for (let y = 0; y < LS; y++) for (let x = 0; x < LS; x++) { const i = (y << 10) | (x << 1), j = i + S, u = i * 3, v = j * 3, r = c[u] + c[u + 3] + c[v] + c[v + 3], g = c[u + 1] + c[u + 4] + c[v + 1] + c[v + 4], b = c[u + 2] + c[u + 5] + c[v + 2] + c[v + 5], a = h[i] + h[i + 1] + h[j] + h[j + 1]; data[o++] = clamp(r * 31.9, 0, 255); data[o++] = clamp(g * 31.9, 0, 255); data[o++] = clamp(b * 31.9, 0, 255); data[o++] = clamp(a * 63.8, 0, 255); }
  }
  const t = new THREE.DataArrayTexture(data, LS, LS, LV_COUNT); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; _leaf = t; TAFELN.clear();
}
export function leafTex() { return _leaf || zuEnde(_leafJob ||= leafSteps(), () => _leaf); }
// Boden- und Pflanzenbilder haeppchenweise (je Schritt eine Ebene), damit der Ladebalken weiterlaeuft. bodenWarm malt ab 0,6 die alten Blattbilder, die niemand mehr braucht: vorher aussteigen
export function* warmTextures() { for (const f of bodenWarm()) { if (f >= 0.6) break; yield f; } const b = _leaf || (_leafJob ||= leafSteps()); let r; while (!_leaf && !(r = b.next()).done) yield 0.6 + 0.35 * r.value; groundTex(); leafTex(); rippleTex(); yield 1; }
