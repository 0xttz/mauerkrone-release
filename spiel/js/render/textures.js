// Prozedurale Texturen. Alles wird beim Start im Browser berechnet, es gibt keine Bilddateien.
// Stein und Dach rechnen in 512, alles andere in 256 und wird verdoppelt (Mittel je Vierergruppe bleibt gleich, Figuren sehen also unveraendert aus).
// Bau-Texturen (buildLayers): RGB = Farbmultiplikator um 0.5 (Shader rechnet *2), A = Hoehe fuer Bump.
// Boden-Texturen (groundLayers): RGB = echte Farbe (linear gespeichert als sRGB-Bytes), A = Hoehe fuer Uebergaenge.
import * as THREE from '../../lib/three.webgpu.js';
import { hash2 } from '../core/rng.js';
import { fbm, worley } from '../core/noise.js';
import { clamp, smooth } from '../core/math.js';

// Ebenen der Bau-Textur. Reihenfolge = Layer-Index.
export const LAY = {
  PLAIN: 0, ASHLAR: 1, RUBBLE: 2, PLASTER: 3, TIMBER: 4, PLANKS: 5, TILE: 6, SLATE: 7, THATCH: 8, SHINGLE: 9,
  SOIL: 10, COBBLE: 11, CLOTH: 12, METAL: 13, STRAW: 14, LEAF: 15, BARK: 16, ROCK: 17, WICKER: 18, BRICK: 19,
  GLOW: 20, EMBER: 21, // ohne eigene Textur: Fenster (leuchten nachts, aux.y = Zufall) und dauerhafte Glut
};
// Welt-Einheiten je Texturwiederholung. 1 Einheit = 1,84 m: Quaderlage 26 bis 32 cm, Ziegel 16 cm, Backstein 28 x 14 x 9 cm
export const LAY_SCALE = [2, 1.3, 1.4, 3, 1.2, 1.4, 1.6, 1.5, 1.6, 1.6, 2, 1.6, 1.2, 1.2, 1.2, 1.6, 1.2, 3, 0.9, 1.3, 2, 2];
// Backsteinraster je Wiederholung: Lagen und Halbsteine. Lage = LAY_SCALE[LAY.BRICK] / 24 = 0,054
export const BACKSTEIN = { lagen: 24, halbe: 15 };

const SIZE = 256, FINE = 512;

function precompute() {
  const S = SIZE, mk = f => { const a = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) a[y * S + x] = f(x / S, y / S); return a; };
  return {
    low: wolke(S, 4, 4, 4, 11), mid: wolke(S, 16, 16, 3, 23), fine: wolke(S, 64, 64, 2, 37), // dieselben Gitter wie fbm, ein Zehntel der Zeit
    white: mk((u, v) => hash2(Math.round(u * S), Math.round(v * S), 5)),
    grainV: (() => { const a = wolke(S, 48, 4, 3, 53), b = wolke(S, 32, 2, 1, 59); return a.map((q, i) => 0.5 * q + 0.5 * b[i]); })(),
  };
}

// Kachelbares Wertrauschen mit nx x ny Zellen, schnell ueber ein vorberechnetes Gitter; addiert k-fach auf out
function raster(out, S, nx, ny, seed, k) {
  const L = new Float32Array(nx * ny), X0 = new Int32Array(S), X1 = new Int32Array(S), FX = new Float32Array(S);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) L[j * nx + i] = hash2(i, j, seed) * k;
  for (let x = 0; x < S; x++) { const p = x / S * nx, i = Math.floor(p), f = p - i; X0[x] = i; X1[x] = (i + 1) % nx; FX[x] = f * f * (3 - 2 * f); }
  for (let y = 0, o = 0; y < S; y++) {
    const p = y / S * ny, j = Math.floor(p), g = p - j, fy = g * g * (3 - 2 * g), a = j * nx, b = ((j + 1) % ny) * nx;
    for (let x = 0; x < S; x++) { const i = X0[x], q = X1[x], f = FX[x], l = L[a + i] + (L[a + q] - L[a + i]) * f, h = L[b + i] + (L[b + q] - L[b + i]) * f; out[o++] += l + (h - l) * fy; }
  }
}
// Summe aus Oktaven, Ergebnis 0..1
export const wolke = (S, nx, ny, okt, seed) => { const a = new Float32Array(S * S), sum = 2 - 2 ** (1 - okt); for (let o = 0; o < okt; o++) raster(a, S, nx << o, ny << o, seed + o * 17, 0.5 ** o / sum); return a; };

// Ein Stein im Verband: Rechteck mit eigener Schieflage je Kante. e = Abstand zur Kante nach innen (negativ in der Fuge), alles in Kachelmass
const stein = (u0, u1, v0, v1, k, s) => ({ u0, u1, v0, v1, k, uv: [0, 1, 2, 3, 4, 5, 6, 7].map(i => hash2(k, i, s)), id: hash2(k, 21, s), hue: hash2(k, 22, s), art: hash2(k, 23, s) });

// Lagerhafter Bruchstein: flache Steine in unruhigen Lagen, einzelne reichen durch zwei Lagen, dazwischen Zwickel. Liefert je Lage eine Tabelle u -> Stein
function bruchsteinplan(T) {
  const roh = [1.0, 0.72, 1.22, 0.62, 0.95, 1.42, 0.78, 0.66, 1.3, 0.85, 1.12, 0.6, 1.05, 1.36, 0.7, 0.92], sum = roh.reduce((a, b) => a + b), V = [0], L = [], R = roh.length; roh.forEach(h => V.push(V[V.length - 1] + h / sum));
  let n = 0, alt = []; const lage = r => { const e = (L[r] ||= { v0: V[r], v1: V[r + 1], tab: new Array(T).fill(null) }); return e; };
  const setz = (r, st, oben) => { const e = lage(r); for (let i = Math.ceil(st.u0 * T - 0.5); i < st.u1 * T - 0.5; i++) { const q = ((i % T) + T) % T; e.tab[q] = oben ? [e.tab[q], st] : st; } };
  for (let r = 0; r < R; r++) {
    lage(r); const start = hash2(r, 1, 301) * 0.2; let u = start; const frei = [], fugen = [];
    if (r % 2 === 0) for (let j = 0; j < 2; j++) { const a = start + 0.5 * j + 0.08 + 0.2 * hash2(r, j, 302), b = a + 0.10 + 0.05 * hash2(r, j, 303); if (hash2(r, j, 304) < 0.62) { const st = stein(a, b, V[r], V[r + 2], ++n, 300); st.zwei = 1; setz(r, st); setz(r + 1, st); (lage(r).fest ||= []).push([a, b]); (lage(r + 1).fest ||= []).push([a, b]); } }
    const fest = (lage(r).fest || []).map(([a, b]) => { let d = 0; while (a + d < start) d++; while (a + d >= start + 1) d--; return [a + d, b + d]; }).sort((a, b) => a[0] - b[0]);
    for (const [a, b] of fest) { if (a > u + 0.01) frei.push([u, a]); u = b; } if (u < start + 1 - 0.01) frei.push([u, start + 1]);
    for (const [a, b] of frei) {
      const w = b - a, m = Math.max(1, Math.round(w / (0.115 + 0.035 * hash2(r, frei.length, 305)))), P = [a]; for (let j = 1; j < m; j++) { let p = a + w * (j + 0.62 * (hash2(r * 31 + j, Math.round(a * 97), 306) - 0.5)) / m; for (const f of alt) { const d = p - f - Math.round(p - f); if (Math.abs(d) < 0.02) p += d < 0 ? -0.022 : 0.022; } P.push(p); } P.push(b);
      for (let j = 0; j < m; j++) {
        const x0 = P[j], x1 = P[j + 1], h = V[r + 1] - V[r]; fugen.push(x1);
        if (hash2(r * 17 + j, Math.round(a * 97), 307) > 0.84 && x1 - x0 > 0.08) { const c = x1 - 0.028 - 0.022 * hash2(j, r, 308), y = V[r] + h * (0.42 + 0.2 * hash2(j, r, 309)); setz(r, stein(x0, c, V[r], V[r + 1], ++n, 300)); const z = stein(c, x1, V[r], y, ++n, 300), z2 = stein(c, x1, y, V[r + 1], ++n, 300); z.klein = z2.klein = 1; setz(r, z); setz(r, z2, 1); }
        else setz(r, stein(x0, x1, V[r], V[r + 1], ++n, 300));
      }
    }
    alt = fugen;
  }
  return { L, V };
}

export function makeBuildLayers() {
  const S = SIZE, N = precompute();
  const count = 20;
  const data = new Uint8Array(FINE * FINE * 4 * count), klein = new Uint8Array(S * S * 4);
  // 256er Lage rechnen und verdoppeln. Steigung statt Mischung: Das Mittel der vier neuen Punkte ist genau der alte Punkt
  const put = (layer, fn) => {
    let o = 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, c = fn(x / S, y / S, i);
      klein[o++] = clamp(c[0] * 127.5, 0, 255); klein[o++] = clamp(c[1] * 127.5, 0, 255); klein[o++] = clamp(c[2] * 127.5, 0, 255); klein[o++] = clamp(c[3] * 255, 0, 255);
    }
    const W = FINE * 4, base = layer * FINE * W;
    for (let y = 0; y < S; y++) {
      const m = y * S * 4, up = ((y + 1) & (S - 1)) * S * 4, dn = ((y + S - 1) & (S - 1)) * S * 4;
      for (let x = 0; x < S; x++) {
        const c = x * 4, r = ((x + 1) & (S - 1)) * 4, l = ((x + S - 1) & (S - 1)) * 4; let q = base + y * 2 * W + x * 8;
        for (let k = 0; k < 4; k++, q++) {
          const p = klein[m + c + k], room = Math.min(p, 255 - p); let dx = (klein[m + r + k] - klein[m + l + k]) >> 3, dy = (klein[up + c + k] - klein[dn + c + k]) >> 3;
          if (Math.abs(dx) + Math.abs(dy) > room) dx = dy = 0;
          data[q] = p - dx - dy; data[q + 4] = p + dx - dy; data[q + W] = p - dx + dy; data[q + W + 4] = p + dx + dy;
        }
      }
    }
  };
  // 512er Lage: fn schreibt in Q (rgb um 1, Hoehe 0..1). Danach wird jeder Kanal auf Mittel 0,5 gezogen, damit die Eckfarbe gilt
  const Q = new Float32Array(4), roh = new Float32Array(FINE * FINE * 4), F = { low: wolke(FINE, 4, 4, 4, 11), mid: wolke(FINE, 16, 16, 3, 23), fine: wolke(FINE, 96, 96, 2, 37), halm: wolke(FINE, 128, 5, 2, 53) };
  const fein = (layer, fn, mitteln = true) => {
    let o = 0, r = 0, gr = 0, b = 0; for (let y = 0, i = 0; y < FINE; y++) for (let x = 0; x < FINE; x++, i++) { fn(x / FINE, y / FINE, i, x, y); r += roh[o++] = Q[0]; gr += roh[o++] = Q[1]; b += roh[o++] = Q[2]; roh[o++] = Q[3]; }
    const n = FINE * FINE, kr = 127.5 * (mitteln ? n / r : 1), kg = 127.5 * (mitteln ? n / gr : 1), kb = 127.5 * (mitteln ? n / b : 1), z = layer * FINE * FINE * 4;
    for (let i = 0; i < o; i += 4) { data[z + i] = Math.min(255, roh[i] * kr); data[z + i + 1] = Math.min(255, roh[i + 1] * kg); data[z + i + 2] = Math.min(255, roh[i + 2] * kb); data[z + i + 3] = clamp(roh[i + 3] * 255, 0, 255); }
  };
  const malt = (r, g, b, a) => { Q[0] = r; Q[1] = g; Q[2] = b; Q[3] = a; };
  const FM = FINE - 1, feinAt = (a, x, y) => a[(y & FM) * FINE + (x & FM)];
  const g = (l, h) => [l, l, l, h];
  // zyklische Abfragen
  const at = (a, u, v) => a[(((v * S) | 0) & (S - 1)) * S + (((u * S) | 0) & (S - 1))];

  put(LAY.PLAIN, (u, v, i) => { const pit = smooth(0.60, 0.72, N.fine[i]) * smooth(0.45, 0.65, N.mid[i]); return g(0.85 + 0.17 * N.mid[i] + 0.12 * N.low[i] - 0.10 * pit, 0.5 + 0.16 * N.fine[i] + 0.12 * N.mid[i] - 0.22 * pit); });

  // Quadermauerwerk mit wechselnden Schichthoehen
  const rows = [0, 0.115, 0.245, 0.365, 0.5, 0.61, 0.745, 0.87, 1];
  fein(LAY.ASHLAR, (u, v, i, x, y) => {
    let r = 0; while (v >= rows[r + 1]) r++;
    const h = rows[r + 1] - rows[r], fy = (v - rows[r]) / h;
    const n = 5, off = (r % 2) * 0.5 / n + hash2(r, 3) * 0.06;
    let uu = (u + off) % 1; let k = Math.floor(uu * n); let fx = uu * n - k;
    const split = hash2(k, r, 9);                                   // manche Bloecke geteilt
    if (split > 0.72) { const s = 0.38 + 0.24 * hash2(k, r, 10); if (fx < s) { fx = fx / s; k = k * 7 + 1; } else { fx = (fx - s) / (1 - s); k = k * 7 + 2; } }
    const w = 1 / n; const ex = Math.min(fx, 1 - fx) * w, ey = Math.min(fy, 1 - fy) * h;
    const e = Math.min(ex, ey) + (F.fine[i] - 0.5) * 0.007 + (F.mid[i] - 0.5) * 0.010; // Kanten bestossen, keine gezogene Linie
    const joint = smooth(0.002, 0.012, e);
    const id = hash2(k, r, 21), hue = hash2(k, r, 22);
    const l = (0.76 + 0.36 * id - (hue > 0.90 ? 0.16 : 0)) * (0.84 + 0.32 * F.mid[i]) * (0.92 + 0.16 * F.fine[i]);
    const m = 0.66 + 0.14 * F.fine[i] + 0.16 * (feinAt(F.low, x * 2, y * 2) - 0.5);
    // Bearbeitete Oberflaeche: Poren, Meisselspuren je Stein in eigener Richtung, helle abgestossene Kanten
    const ort = feinAt(F.mid, x + hue * 512 | 0, y + id * 512 | 0), pit = hue < 0.55 ? smooth(0.58, 0.78, 0.7 * ort + 0.3 * F.fine[i]) : 0, dir = id > 0.5 ? 1 : -1, hieb = 0.5 + 0.5 * Math.sin((u * 50 + dir * v * 40) * 2 * Math.PI + 26 * ort + 9 * F.fine[i]), kante = smooth(0.010, 0.016, e) * smooth(0.030, 0.018, e);
    const L = m + (l * (1 - 0.12 * pit) * (0.985 + 0.03 * hieb) * (1 + 0.09 * kante) - m) * joint;
    const warm = (hue - 0.5) * 0.17 * joint;
    malt(L * (1 + warm), L, L * (1 - warm), 0.36 + joint * (0.24 + 0.22 * F.mid[i] + 0.12 * id + 0.012 * hieb - 0.09 * pit));
  });

  // Bruchstein: flache Steine in Lagen, breite Fugen aus hellem Kalk, fast buendig verstrichen
  const BT = 1024, plan = bruchsteinplan(BT);
  fein(LAY.RUBBLE, (u, v, i, x, y) => {
    const nl = F.low[i], nm = F.mid[i], nf = F.fine[i], uu = u + (feinAt(F.mid, x + 190, y + 77) - 0.5) * 0.010, vv = ((v + (nl - 0.5) * 0.045 + (nm - 0.5) * 0.008) % 1 + 1) % 1;
    let r = 0; while (vv >= plan.V[r + 1]) r++; let s = plan.L[r].tab[((uu * BT) | 0) & (BT - 1)]; if (s instanceof Array) s = vv > s[1].v0 ? s[1] : s[0];
    let a = uu - s.u0; a -= Math.floor(a); const w = s.u1 - s.u0, h = s.v1 - s.v0, fx = a / w, fy = (vv - s.v0) / h, q = s.uv, f0 = s.klein ? 0.0018 : 0.0026, k1 = s.klein ? 0.0022 : 0.0085, k2 = s.klein ? 0.0018 : 0.0062;
    // jede Kante hat eigenen Abstand und eigene Schraege
    const ex = Math.min(a - f0 - k1 * (q[0] * fy + q[1] * (1 - fy)), w - a - f0 - k1 * (q[2] * fy + q[3] * (1 - fy))), ey = Math.min(vv - s.v0 - f0 - k2 * (q[4] * fx + q[5] * (1 - fx)), s.v1 - vv - f0 - k2 * (q[6] * fx + q[7] * (1 - fx)));
    const rad = h * 0.26, kx = Math.max(0, rad - ex), ky = Math.max(0, rad - ey), e = (kx > 0 && ky > 0 ? rad - Math.sqrt(kx * kx + ky * ky) : Math.min(ex, ey)) + (nf - 0.5) * 0.005 + (nm - 0.5) * 0.008;
    const da = smooth(-0.001, 0.0035, e), rund = smooth(0, 0.014, e), pit = smooth(0.60, 0.74, nf) * smooth(0.45, 0.62, nm);
    const l = (0.62 + 0.56 * s.id) * (s.art > 0.9 ? 0.72 : 1) * (0.84 + 0.32 * nm) * (0.93 + 0.14 * nf) * (0.80 + 0.20 * rund) * (1 - 0.18 * pit), warm = (s.hue - 0.5) * 0.15, k = 1.20 * (0.90 + 0.12 * nf + 0.10 * nl);
    malt(k * 1.02 + (l * (1 + warm) - k * 1.02) * da, k + (l - k) * da, k * 0.94 + (l * (1 - warm) - k * 0.94) * da, 0.46 + 0.04 * nf + (0.50 + 0.18 * rund + 0.14 * s.id * rund + 0.12 * (nm - 0.5) - 0.12 * pit - 0.46) * da);
  });

  // Kalkputz: mit der Kelle geworfen und abgezogen, Magerstellen, feine Risse. Grosse Flecken und Schollen kommen aus der Alterskarte
  fein(LAY.PLASTER, (u, v, i, x, y) => {
    const nl = F.low[i], nm = F.mid[i], nf = F.fine[i], zug = feinAt(F.mid, (x >> 1) + y, (y >> 1) + 90), korn = smooth(0.60, 0.80, nf), riss = smooth(0.012, 0.0, Math.abs(feinAt(F.low, x + 211, y + 57) + 0.10 * (nm - 0.5) - 0.5)) * smooth(0.52, 0.66, feinAt(F.low, x + 90, y + 300));
    const l = (0.96 + 0.10 * (nl - 0.5) + 0.13 * (zug - 0.5) + 0.06 * (nf - 0.5)) * (1 - 0.07 * korn) * (1 - 0.30 * riss);
    malt(l * 1.01, l, l * (0.96 + 0.05 * nl), 0.5 + 0.30 * (zug - 0.5) + 0.16 * (nf - 0.5) - 0.30 * riss);
  });

  // Balkenholz, Maserung laeuft entlang V: Jahresringe, die um Aeste ausweichen, Trockenrisse, stehen gebliebene Beilhiebe
  const faser = wolke(FINE, 160, 3, 3, 59), lang = wolke(FINE, 24, 2, 3, 67), AUS = new Float32Array(FINE * FINE), KERN = new Float32Array(FINE * FINE);
  for (let k = 0; k < 7; k++) { // Aeste: AUS = wie weit die Faser dort zur Seite weicht, KERN = der dunkle Ast selbst
    const x0 = Math.round(hash2(k, 1, 97) * FINE), y0 = Math.round(hash2(k, 2, 97) * FINE), r = 0.010 + 0.012 * hash2(k, 3, 97);
    for (let j = -82; j <= 82; j++) for (let i = -46; i <= 46; i++) { const dx = i / FINE, dy = j / FINE, d = Math.sqrt(dx * dx + dy * dy * 0.22), o = ((y0 + j) & FM) * FINE + ((x0 + i) & FM); AUS[o] += Math.exp(-((d / (r * 2.2)) ** 2)) * (i > 0 ? 1 : -1) * r * 1.6; KERN[o] = Math.max(KERN[o], smooth(r, r * 0.55, d)); }
  }
  const holz = (x, y, k) => {
    const o = y * FINE + x, aus = AUS[o], xx = x + k * 83 - aus * FINE | 0, g = feinAt(faser, xx, y), b = feinAt(lang, xx, y + k * 131), ring = 0.5 + 0.5 * Math.sin((x / FINE - aus) * 119.38 + 9 * feinAt(F.low, x + k * 61, y >> 1)), riss = smooth(0.30, 0.20, feinAt(faser, xx * 2, y + 77)) * smooth(0.50, 0.66, b);
    HO[0] = (0.70 + 0.34 * g + 0.10 * ring + 0.30 * (b - 0.5)) * (1 - 0.42 * riss) * (1 - 0.40 * KERN[o]); HO[1] = 0.34 + 0.34 * g + 0.14 * ring - 0.42 * riss - 0.08 * KERN[o];
  }, HO = new Float64Array(2); // [Helligkeit, Hoehe]
  fein(LAY.TIMBER, (u, v, i, x, y) => { holz(x, y, 0); const l = HO[0], h = HO[1], hieb = 0.05 * smooth(0.55, 0.75, feinAt(F.mid, x >> 1, y)); malt((l - hieb) * 1.02, l - hieb, (l - hieb) * 0.96, h - hieb); });
  fein(LAY.PLANKS, (u, v, i, x, y) => {
    const n = 6, k = Math.floor(u * n), f = u * n - k, id = hash2(k, 4, 31), id2 = hash2(k, 5, 31), e = Math.min(f, 1 - f) + 0.03 * (feinAt(faser, k * 40, y) - 0.5), gap = smooth(0.012, 0.055, e), vv = (v + id) % 1, cut = smooth(0.003, 0.009, Math.abs(vv - 0.5)); // Stoss
    const nail = Math.min(Math.hypot((f - 0.28) * 0.9, (Math.abs(vv - 0.5) - 0.03) * 6), Math.hypot((f - 0.72) * 0.9, (Math.abs(vv - 0.5) - 0.03) * 6)); holz(x, y, k + 1); const hh = HO[1]; let l = HO[0] * (0.74 + 0.46 * id) * (nail < 0.06 ? 0.55 : 1); l = 0.34 + (l - 0.34) * gap * (0.4 + 0.6 * cut); const w = 0.05 * (id2 - 0.5);
    malt(l * (1.03 + w), l, l * (0.95 - w), gap * cut * (0.46 + 0.22 * id + 0.26 * hh));
  });

  // Biberschwanz-Ziegel: Reihen mit runden Unterkanten, halber Versatz (Reihenzahl gerade, sonst reisst das Muster am Kachelrand)
  const bogen = new Float32Array(257); for (let i = 0; i <= 256; i++) bogen[i] = 1 - Math.sqrt(Math.max(0, 1 - (i / 128 - 1) ** 2));
  const scales = (u, v, nx, ny, round, seed) => {
    // v laeuft vom Traufrand (0) zum First (1); jede Reihe ueberdeckt die obere
    const y = v * ny; let row = Math.floor(y), fy = y - row;
    const x = u * nx + (row % 2) * 0.5; let col = Math.floor(x), fx = x - col;
    const edge = round * bogen[(fx * 256 + 0.5) | 0]; // Unterkante gebogen
    let depth = fy - edge;
    if (depth < 0) { row -= 1; const x2 = u * nx + (((row % 2) + 2) % 2) * 0.5; col = Math.floor(x2); fx = x2 - col; depth = 1 + fy - round * bogen[(fx * 256 + 0.5) | 0]; }
    const r = ((row % ny) + ny) % ny, c = ((col % nx) + nx) % nx;
    return { id: hash2(c, r, seed), id2: hash2(c, r, seed + 1), depth, side: Math.min(fx, 1 - fx) };
  };
  // Von Hand gestrichen: Jeder Ziegel sitzt etwas anders in der Reihe, manche sind verrutscht, die Unterkante ist abgegriffen und hell
  const deckung = (u, v, nx, ny, round, seed, spiel) => { const s = scales(u, v, nx, ny, round, seed), fall = spiel * (s.id2 * 2 - 1) + (s.id > 0.955 ? 0.16 : 0); s.depth = Math.max(0, s.depth - Math.max(0, fall)); s.kante = smooth(0.10, 0.15, s.depth) * smooth(0.30, 0.17, s.depth); return s; };
  fein(LAY.TILE, (u, v, i) => {
    const s = deckung(u, v, 18, 16, 0.34, 401, 0.10), sh = smooth(0, 0.12, s.depth), side = smooth(0.0, 0.07, s.side), nm = F.mid[i], nf = F.fine[i], ton = s.id < 0.10 ? 0.70 : s.id > 0.90 ? 1.22 : 0.78 + 0.40 * s.id;
    const l = ton * (0.60 + 0.40 * sh) * (0.80 + 0.20 * side) * (0.82 + 0.36 * nm) * (0.90 + 0.2 * nf) * (1.05 - 0.20 * smooth(0.5, 1.0, s.depth)) * (1 + 0.12 * s.kante), hue = (s.id2 - 0.5) * 0.30, blass = 0.10 * smooth(0.55, 0.72, F.low[i]);
    malt(l * (1 + hue * 0.6 - blass), l * (1 - hue * 0.2 + blass * 0.5), l * (1 - hue + blass), sh * side * (1 - 0.6 * s.depth) + 0.05 + 0.06 * nf);
  });
  fein(LAY.SLATE, (u, v, i) => {
    const s = deckung(u, v, 16, 18, 0.22, 511, 0.10), sh = smooth(0, 0.12, s.depth), side = smooth(0.0, 0.06, s.side), ton = s.id > 0.93 ? 1.34 : 0.70 + 0.52 * s.id;
    const l = ton * (0.56 + 0.44 * sh) * (0.80 + 0.20 * side) * (0.82 + 0.36 * F.mid[i]) * (0.94 + 0.12 * F.fine[i]) * (1.05 - 0.18 * smooth(0.5, 1, s.depth)) * (1 + 0.10 * s.kante), hue = (s.id2 - 0.5) * 0.18;
    malt(l * (1 - hue), l, l * (1 + hue), sh * side * (1 - 0.6 * s.depth) + 0.05);
  });
  // Legschindeln: ungleich breit, jede Unterkante auf eigener Hoehe
  const SN = 20, SR = 14, kante = Array.from({ length: SR }, (_, r) => Array.from({ length: SN + 1 }, (_, k) => k / SN + (hash2(r, 2, 7) + 0.6 * (hash2(k % SN, r, 63) - 0.5)) / SN));
  fein(LAY.SHINGLE, (u, v, i) => {
    const y = v * SR, row = Math.floor(y), fy = y - row, P = kante[row]; let uu = u; if (uu < P[0]) uu += 1; let k = Math.min(SN - 1, Math.max(0, ((uu - P[0]) * SN) | 0)); while (k > 0 && uu < P[k]) k--; while (k < SN - 1 && uu >= P[k + 1]) k++;
    const a = uu - P[k], b = P[k + 1] - uu, id = hash2(k, row, 61), id2 = hash2(k, row, 62), low = 0.04 + 0.20 * id2, sh = smooth(low - 0.04, low + 0.06, fy), side = smooth(0.0008, 0.0050, Math.min(a, b)), gr = F.halm[i];
    const L = fy < low ? 0.72 + 0.44 * hash2(k, row + 31, 61) : 0.68 + 0.48 * id, l = L * (0.56 + 0.44 * sh) * (0.62 + 0.38 * side) * (0.76 + 0.48 * gr) * (0.92 + 0.16 * F.mid[i]) * (1.05 - 0.14 * fy), hue = (id2 - 0.5) * 0.08;
    malt(l * (1.01 + hue), l, l * (0.98 - hue), sh * side * (1 - 0.5 * fy) * 0.75 + 0.08 + 0.12 * gr);
  });
  // Stroh: feine Halme in zwei Laengen, dunkle Nester, eine weiche, stark verzogene Lagenlinie. Keine waagerechten Baender
  const halm2 = wolke(FINE, 220, 14, 1, 71), flock = wolke(FINE, 24, 10, 2, 83);
  fein(LAY.THATCH, (u, v, i, x) => {
    const nl = F.low[i], h1 = F.halm[i], h2 = halm2[i], fl = flock[i], nest = smooth(0.50, 0.72, nl * 0.55 + fl * 0.45), band = (v + 0.34 * (nl - 0.5) + 0.10 * (fl - 0.5) + 2) % 1, naht = smooth(0.10, 0.0, Math.min(band, 1 - band)), loch = smooth(0.60, 0.80, h2) * smooth(0.42, 0.62, h1);
    const l = (0.50 + 0.56 * h1 + 0.44 * h2) * (0.78 + 0.44 * fl) * (1 - 0.30 * nest) * (1 - 0.06 * naht) * (1 - 0.34 * loch), w = 0.05 * (nl - 0.5);
    malt(l * (1.03 + w), l, l * (0.92 - w), 0.25 + 0.35 * h2 + 0.30 * h1 - 0.12 * nest - 0.2 * loch);
  });

  put(LAY.SOIL, (u, v, i) => { const l = 0.8 + 0.3 * N.mid[i] + 0.2 * (N.fine[i] - 0.5) + (N.white[i] > 0.985 ? 0.25 : 0); return [l * 1.02, l, l * 0.96, N.mid[i]]; });
  put(LAY.COBBLE, (u, v, i) => {
    const w = worley(u * 8, v * 8, 131, 8, 0.75), gap = smooth(0.04, 0.22, w.f2 - w.f1);
    const l = 0.5 + (0.32 + 0.42 * w.id + 0.18 * (0.6 - w.f1)) * gap + 0.12 * (N.fine[i] - 0.5);
    return [l * (1 + (w.id - 0.5) * 0.08), l, l * (1 - (w.id - 0.5) * 0.08), gap * (1 - w.f1)];
  });
  put(LAY.CLOTH, (u, v, i) => {
    const wv = 0.5 + 0.5 * Math.sin(u * S * Math.PI / 2) * Math.sin(v * S * Math.PI / 2);
    const fold = 0.5 + 0.5 * Math.sin(u * 25 + 3 * N.low[i]);
    const l = 0.86 + 0.08 * wv + 0.14 * fold + 0.06 * (N.mid[i] - 0.5);
    return g(l, 0.4 + 0.3 * fold);
  });
  put(LAY.METAL, (u, v, i) => { const l = 0.82 + 0.25 * at(N.grainV, v, u) + 0.18 * (N.mid[i] - 0.5); return [l, l, l * 1.02, 0.5 + 0.2 * N.mid[i]]; });
  put(LAY.STRAW, (u, v, i) => {
    let l = 0.55, h = 0.1;
    for (let k = 0; k < 5; k++) {
      const a = k * 0.7 + 0.2, uu = u * Math.cos(a) + v * Math.sin(a), n = fbm((-u * Math.sin(a) + v * Math.cos(a)) * 46 + k * 9, uu * 5, 2, 200 + k);
      const s = smooth(0.56, 0.66, n); if (s > 0) { l = l * (1 - s) + s * (0.75 + 0.1 * k + 0.15 * N.white[i]); h = Math.max(h, s * (0.4 + 0.12 * k)); }
    }
    return [l * 1.05, l, l * 0.86, h];
  });
  put(LAY.LEAF, (u, v, i) => {
    const w = worley(u * 12, v * 12, 171, 12, 1), w2 = worley(u * 26, v * 26, 173, 26, 1);
    const l = 0.62 + 0.42 * w.id * (1 - 0.5 * w.f1) + 0.36 * (0.55 - w2.f1) + 0.2 * (N.mid[i] - 0.5);
    return [l * (0.96 + 0.12 * w.id), l, l * (0.92 + 0.08 * w2.id), clamp(0.9 - w.f1, 0, 1)];
  });
  put(LAY.BARK, (u, v, i) => { const r = at(N.grainV, u * 2 % 1, v), l = 0.6 + 0.5 * r + 0.12 * (N.mid[i] - 0.5) + (Math.abs(((v * 9 + N.low[i] * 2) % 1) - 0.5) < 0.05 ? -0.12 : 0); return [l * 1.02, l, l * 0.97, r]; });
  put(LAY.ROCK, (u, v, i) => {
    const w = worley(u * 4 + (N.mid[i] - 0.5) * 0.6, v * 4 + (N.low[i] - 0.5) * 0.9, 211, 0, 0.9), cr = smooth(0.0, 0.09, w.f2 - w.f1);
    const l = (0.72 + 0.26 * w.id + 0.24 * N.mid[i]) * (0.7 + 0.3 * cr) * (0.94 + 0.12 * N.fine[i]);
    return [l * 1.01, l, l * 0.985, cr * (0.4 + 0.4 * N.mid[i] + 0.2 * w.id)];
  });
  put(LAY.WICKER, (u, v, i) => {
    const nx = 8, ny = 16, x = u * nx, y = v * ny, r = Math.floor(y), s = Math.sin(x * Math.PI + (r % 2) * Math.PI), fy = Math.abs(y - r - 0.5) * 2;
    const l = (0.6 + 0.35 * (0.5 + 0.5 * s)) * (1 - 0.55 * fy * fy) * (0.85 + 0.3 * hash2(r, Math.floor(x), 19));
    return [l * 1.03, l, l * 0.93, (0.5 + 0.5 * s) * (1 - fy)];
  });
  // Backstein im Klosterformat: 24 Lagen hoch, 15 Halbsteine breit, je Lage Laeufer, Laeufer, Binder, jede zweite Lage um 2,5 Halbsteine versetzt.
  // Gemischter Brand von Braunrot bis hellem Ziegelrot, dunkel gebrannte Binder, dazu ein lueckenhaftes Rautenmuster.
  // A traegt Fuge (0) und Stein (ab 0.6): Die Kalkfuge mischt material.js dazu, weil sich helles Grau nicht aus roter Grundfarbe multiplizieren laesst
  const { lagen: ny, halbe: nx } = BACKSTEIN;
  fein(LAY.BRICK, (u, v, i) => {
    const r = Math.floor(v * ny), fy = v * ny - r, x = (u * nx + (r % 2) * 2.5 + (hash2(r, 5) - 0.5) * 0.24 + nx) % nx, p = Math.floor(x / 5), t = x - p * 5, q = t < 2 ? 0 : t < 4 ? 1 : 2, f = q < 2 ? (t - q * 2) / 2 : t - 4, k = p * 3 + q, nm = F.mid[i], nf = F.fine[i];
    const e = Math.min(Math.min(f, 1 - f) * (q < 2 ? 2 : 1) / nx, Math.min(fy, 1 - fy) / ny) + (nf - 0.5) * 0.003, j = smooth(0.0022, 0.0062, e), id = hash2(k, r, 81), ton = hash2(k, r, 82);
    const mitte = (p * 5 + 4.5 - (r % 2) * 2.5 + nx) % nx, weit = d => { const a = Math.abs(((mitte - 4.5 + d * r * nx / ny) % nx + nx) % nx); return Math.min(a, nx - a); }, raute = q === 2 && Math.min(weit(1), weit(-1)) < 1.05 && ton > 0.08;
    let R, G, B; if (raute || id > (q === 2 ? 0.93 : 0.985)) { const d = (raute ? 0.26 : 0.40) + 0.14 * ton; R = d; G = d * 1.22; B = d * 1.42; } else { const l = 0.62 + 0.72 * id, w = (ton - 0.4) * 0.42; R = l * (1 + w * 0.3); G = l * (1 + w); B = l * (1 + w * 0.6); }
    const s = (0.86 + 0.28 * nm) * (0.90 + 0.20 * nf) * (0.86 + 0.28 * F.low[i]);
    malt(R * s, G * s, B * s, j * (0.66 + 0.18 * id + 0.14 * nf));
  }, false);

  const tex = new THREE.DataArrayTexture(data, FINE, FINE, count);
  tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType; tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}
