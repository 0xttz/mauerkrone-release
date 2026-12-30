// Pflanzenbaukasten: aus Schlaeuchen, Karten, Wedeln und Schuerzen entstehen alle Pflanzen (flora-laub, flora-nadel, flora-klein).
import * as THREE from '../../lib/three.webgpu.js';
import { LV } from './laubtex.js';
import { lin } from './kit.js';
import { RNG, hash2 } from '../core/rng.js';
import { clamp as cl, lerp, TAU } from '../core/math.js';

// ---------- Pflanzenbaukasten ----------
// Ecken: position, normal, uvo (u, v, Kartenversatz x, y), aux (Ebene, Verdeckung, Flattern oder bei Schlaeuchen ihr Halbmesser, Farbart + Zufall; -1 = feste Farbe), color
export class Plant {
  constructor(seed = 1) { this.R = new RNG(seed); this.P = []; this.N = []; this.T = []; this.A = []; this.C = []; this.I = []; }
  v(x, y, z, n, u, v, ox, oy, lay, ao, sw, w, c) { this.P.push(x, y, z); const l = Math.hypot(n[0], n[1], n[2]) || 1; this.N.push(n[0] / l, n[1] / l, n[2] / l); this.T.push(u, v, ox, oy); this.A.push(lay, ao, sw, w); this.C.push(c[0], c[1], c[2]); return this.P.length / 3 - 1; }
  // Schlauch durch Punkte [x, y, z, Halbmesser]; fuer Staemme, Aeste, Halme
  tube(pts, seg, lay, c, o = {}) {
    const rows = []; let len = 0; pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = d.map(k => k / l); if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]);
      let s = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [-d[2], 0, d[0]]; const sl = Math.hypot(...s); s = s.map(k => k / sl); const t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], row = [], cc = o.top ? lin3(c, o.top, i / (pts.length - 1)) : c, ao = typeof o.ao === 'function' ? o.ao(p) : o.ao ?? 1;
      for (let k = 0; k <= seg; k++) { const an = k / seg * TAU, e = Math.cos(an), f = Math.sin(an), n = [s[0] * e + t[0] * f, s[1] * e + t[1] * f, s[2] * e + t[2] * f], r = p[3] * (o.flute ? 1 + o.flute * Math.cos(an * 5 + 1) * Math.max(0, 1 - i * 0.8) : 1); row.push(this.v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n, k / seg * (o.ru || 1), len * (o.rv || 0.6), 0, 0, lay, ao, r, -1, cc)); }
      rows.push(row);
    });
    for (let i = 1; i < rows.length; i++) for (let k = 0; k < seg; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], c2 = rows[i][k + 1], d = rows[i][k]; this.I.push(a, b, d, b, c2, d); }
    if (o.cap) { const p = pts[pts.length - 1], q = pts[pts.length - 2], n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], m = this.v(p[0], p[1], p[2], n, 0.5, 0.5, 0, 0, o.capLay ?? LV.WOOD, 1, 0, -1, o.cap), r = rows[rows.length - 1]; const ring = r.slice(0, seg).map((i, k) => { const a = k / seg * TAU; return this.v(this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2], n, 0.5 + 0.48 * Math.cos(a), 0.5 + 0.48 * Math.sin(a), 0, 0, o.capLay ?? LV.WOOD, 1, 0, -1, o.cap); }); for (let k = 0; k < seg; k++) this.I.push(m, ring[k], ring[(k + 1) % seg]); }
    return this;
  }
  // Laubkarte: dreht sich zur Kamera
  card(x, y, z, n, size, lay, k, o = {}) {
    const a = o.rot ?? this.R.range(0, TAU), c = Math.cos(a) * size * 0.5, s = Math.sin(a) * size * 0.5, w = k + this.R.range(0.01, 0.98), f = o.c || [1, 1, 1], i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => this.v(x, y, z, n, (u + 1) / 2, (v + 1) / 2, u * c - v * s, u * s + v * c, lay, o.ao ?? 1, o.sw ?? 1, w, f)); this.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); return this;
  }
  // Wedel: Streifen vom Ansatz zur Spitze, haengt durch. (dx, dz) = Richtung, rise = Anstieg am Ansatz, droop = Durchhang, o.fold = Neigung beider Haelften (Dachform, dadurch auch von der Seite sichtbar)
  spray(x, y, z, dx, dz, len, wid, rise, droop, roll, lay, k, o = {}) {
    const n = o.seg || 2, w = k + this.R.range(0.01, 0.98), px = -dz, pz = dx, f = o.c || [1, 1, 1], fo = o.fold || 0, up = o.up ?? 0.62, L = roll - fo, R = roll + fo; let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, e = len * t * (1 - 0.10 * droop * t), h = len * (rise * t - droop * t * t), q = wid * 0.5, X = x + dx * e, Y = y + h, Z = z + dz * e, ao = lerp(o.ao0 ?? 0.55, o.ao1 ?? 1, t), sw = t * (o.sw ?? 1);
      const row = (fo ? [[-1, L, 0], [0, 0, 0.5], [1, R, 1]] : [[-1, L, 0], [1, R, 1]]).map(([s, g, v]) => this.v(X + s * px * q * Math.cos(g), Y - (fo ? Math.abs(s) * q * Math.sin(Math.abs(g)) : -s * q * Math.sin(g)), Z + s * pz * q * Math.cos(g), [dx * (1 - up) + s * px * fo * 0.75, up, dz * (1 - up) + s * pz * fo * 0.75], t, v, 0, 0, lay, ao * (s && fo ? 0.90 : 1), sw, w, f));
      if (prev) for (let j = 1; j < row.length; j++) this.I.push(prev[j - 1], row[j - 1], prev[j], prev[j], row[j - 1], row[j]); prev = row;
    }
    return this;
  }
  // stehende Karte (Schilf, Kraut): unten verankert
  blade(x, z, ry, w, h, lay, k, o = {}) { const c = Math.cos(ry) * w / 2, s = -Math.sin(ry) * w / 2, r = k + this.R.range(0.01, 0.98), lx = (o.lean || 0) * Math.sin(ry), lz = (o.lean || 0) * Math.cos(ry), n = [Math.sin(ry) * 0.25, 1, Math.cos(ry) * 0.25], f = o.c || [1, 1, 1], i = [this.v(x - c, o.y || 0, z - s, n, 0, 0, 0, 0, lay, 0.55, 0, r, f), this.v(x + c, o.y || 0, z + s, n, 1, 0, 0, 0, lay, 0.55, 0, r, f), this.v(x + c + lx, (o.y || 0) + h, z + s + lz, n, 1, 1, 0, 0, lay, 1, o.sw ?? 1, r, f), this.v(x - c + lx, (o.y || 0) + h, z - s + lz, n, 0, 1, 0, 0, lay, 1, o.sw ?? 1, r, f)]; this.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); return this; }
  // Stein: verrauschte Kugel, unten abgeschnitten. Die Kanten sind im Licht gebrochen (weich), sonst sieht man grosse glatte Dreiecke
  rock(x, y, z, r, c, o = {}) {
    const nu = o.nu || 7, nv = o.nv || 4, sx = o.sx || 1, sy = o.sy || 0.7, sz = o.sz || 1, am = o.am ?? 0.26, sd = this.R.int(1, 1e6), ry = this.R.range(0, TAU), cy = Math.cos(ry), sn = Math.sin(ry), tilt = o.tilt || 0, weich = o.weich ?? 1.1;
    const at = (i, j) => { const th = Math.PI * 0.66 * j / nv, ph = TAU * ((i % nu) + 0.5 * (j & 1)) / nu, k = 1 + am * (hash2(j === 0 ? 0 : i % nu, j, sd) * 2 - 1), bx = o.box || 0, m = (a) => Math.sign(a) * Math.pow(Math.abs(a), 1 - bx * 0.5), px = m(Math.sin(th) * Math.cos(ph)) * r * k * sx, py = m(Math.cos(th)) * r * k * sy, pz = m(Math.sin(th) * Math.sin(ph)) * r * k * sz, qx = px * Math.cos(tilt) - py * Math.sin(tilt), qy = px * Math.sin(tilt) + py * Math.cos(tilt); return [x + qx * cy + pz * sn, y + qy, z - qx * sn + pz * cy]; };
    const face = (a, b, d) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], g = 0.97 + 0.06 * this.R.next(), q = c.map(k => k * g), u = Math.abs(n[1]) > Math.abs(n[0]) + Math.abs(n[2]) ? p => [p[0], p[2]] : Math.abs(n[0]) > Math.abs(n[2]) ? p => [p[2], p[1]] : p => [p[0], p[1]]; const s = 0.55, i = [a, b, d].map(p => { const t = u(p); const l = Math.hypot(...n) || 1, m = [(p[0] - x) / (r * sx), (p[1] - y) / (r * sy) + 0.15, (p[2] - z) / (r * sz)]; return this.v(p[0], p[1], p[2], [n[0] / l + m[0] * weich, n[1] / l + m[1] * weich, n[2] / l + m[2] * weich], t[0] * s + sd % 7 * 0.13, t[1] * s, 0, 0, LV.ROCK, cl(0.55 + 0.5 * (p[1] - y + r * 0.2) / (r * sy), 0.5, 1), 0, -1, q); }); this.I.push(i[0], i[1], i[2]); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o0 = j & 1, a = at(i, j), b = at(i + 1, j), c1 = at(i, j + 1), d = at(i + 1, j + 1); if (o0) { if (j) face(a, b, d); face(a, d, c1); } else { if (j) face(a, b, c1); face(b, d, c1); } }
    return this;
  }
  // dunkler, blickdichter Kern einer Kronenkugel (Ebene + 32): blaeht sich im Shader aus der Mitte auf und verschwindet mit dem Laub
  hull(l, q, sq, lay, k, seg = 5) { const w = k + 0.5, c = [0.62, 0.62, 0.62], a0 = this.R.range(0, TAU), v = (x, y, z, u, t) => this.v(l[0], l[1], l[2], [x, y, z], u, t, l[3] * q, sq, lay + 32, 0.5 + 0.22 * y, 0, w, c), T = v(0, 1, 0, 0.5, 0.5), B = v(0, -1, 0, 0.5, 0.5), r = []; for (let i = 0; i < seg; i++) { const a = a0 + i * TAU / seg; r.push(v(Math.cos(a), 0.12, Math.sin(a), 0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))); } for (let i = 0; i < seg; i++) { const a = r[i], b = r[(i + 1) % seg]; this.I.push(T, b, a, B, a, b); } return this; }
  // Schuerze unter einem Astquirl: blickdichter Kegelmantel, der die Luecken zwischen den Wedeln schliesst
  skirt(y0, y1, r, seg, lay, k, d = 0.6) { const w = k + this.R.range(0.05, 0.95), a0 = this.R.range(0, TAU), T = [], B = []; for (let i = 0; i <= seg; i++) { const a = a0 + i * TAU / seg, c = Math.cos(a), s = Math.sin(a), q = r * (i % 2 ? 0.92 : 1.06), n = [c * 0.8, 0.6, s * 0.8]; T.push(this.v(c * 0.03, y0, s * 0.03, n, 0.12, i * 0.5, 0, 0, lay + 32, 0.42, 0, w, [d * 0.7, d * 0.7, d * 0.7])); B.push(this.v(c * q, y1 + (i % 2 ? 0.03 : -0.02), s * q, n, 0.62, i * 0.5, 0, 0, lay + 32, 0.72, 0, w, [d, d, d])); } for (let i = 0; i < seg; i++) this.I.push(T[i], B[i + 1], B[i]); return this; }
  // Krone: Karten gleichmaessig ueber die Huellen mehrerer Kugeln [x, y, z, r] verteilen
  crown(lobes, n, size, lay, k, o = {}) {
    const R = this.R, w = lobes.reduce((s, l) => s + l[3] ** 2, 0), c = [0, 1, 2].map(i => lobes.reduce((s, l) => s + l[i] * l[3] ** 2, 0) / w), y0 = Math.min(...lobes.map(l => l[1] - l[3])), y1 = Math.max(...lobes.map(l => l[1] + l[3])), rr = Math.max(...lobes.map(l => Math.hypot(l[0] - c[0], l[1] - c[1], l[2] - c[2]) + l[3])), pts = [], sq = o.sq || 1, low = o.low ?? -0.45;
    const cand = () => { for (let t = 0; t < 30; t++) { let q = R.next() * w, l = lobes[0]; for (const e of lobes) { q -= e[3] ** 2; if (q <= 0) { l = e; break; } } const y = R.range(low, 1), a = R.range(0, TAU), s = Math.sqrt(Math.max(0, 1 - y * y)), d = [Math.cos(a) * s, y, Math.sin(a) * s], p = [l[0] + d[0] * l[3] * 0.86, l[1] + d[1] * l[3] * 0.86 * sq, l[2] + d[2] * l[3] * 0.86]; if (lobes.some(e => e !== l && Math.hypot(p[0] - e[0], (p[1] - e[1]) / sq, p[2] - e[2]) < e[3] * 0.74)) continue; return [p, d]; } return null; };
    for (let i = 0; i < n; i++) { let best = null, bd = -1; for (let t = 0; t < 8; t++) { const q = cand(); if (!q) continue; let m = 1e9; for (const e of pts) { const d = (e[0][0] - q[0][0]) ** 2 + (e[0][1] - q[0][1]) ** 2 + (e[0][2] - q[0][2]) ** 2; if (d < m) m = d; } if (m > bd) { bd = m; best = q; } } if (best) pts.push(best); }
    // zuerst der Kern (verdeckt die Karten der Rueckseite): nah je Kugel, mittel jede zweite, fern ein gemeinsamer
    if (o.lod === 2) { const rx = Math.max(...lobes.map(l => Math.hypot(l[0] - c[0], l[2] - c[2]) + l[3])), ry = (y1 - y0) / 2; this.hull([c[0], (y0 + y1) / 2, c[2], rx], 0.76, ry / rx, lay, k, 5); } else for (let i = 0; i < lobes.length; i += (o.lod || 0) + 1) this.hull(lobes[i], o.lod ? 0.94 : 0.80, sq, lay, k, o.lod ? 4 : 5);
    for (const [p, d] of pts) { const e = [(p[0] - c[0]) / rr, (p[1] - c[1]) / rr, (p[2] - c[2]) / rr], out = Math.min(1, Math.hypot(...e)), ao = lerp(o.dark ?? 0.42, 1, cl(0.72 * (p[1] - y0) / (y1 - y0) + 0.42 * out - 0.04, 0, 1)), g = R.range(0.90, 1.10); this.card(p[0], p[1], p[2], [d[0] * 0.6 + e[0] * 0.6, d[1] * 0.6 + e[1] * 0.5 + 0.12, d[2] * 0.6 + e[2] * 0.6], size * R.range(0.84, 1.18), lay, k, { ao, c: [g, g, g], ...o.card }); }
    return this;
  }
  geo() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('uvo', new THREE.Float32BufferAttribute(this.T, 4)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.A, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); if (this.kernSpaet) { const vorn = [], kern = []; for (let i = 0; i < this.I.length; i += 3) (this.A[this.I[i] * 4] >= 32 ? kern : vorn).push(this.I[i], this.I[i + 1], this.I[i + 2]); this.I = [...vorn, ...kern]; } // Laub vor dem Kern zeichnen: was es verdeckt, muss niemand mehr rechnen
    g.setIndex(this.I); return g;
  }
}
export const lin3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const TWIGC = lin('#69614f');
// Kugeln oder Ansatzpunkte im Kreis: n Stueck auf Hoehe y im Abstand rad, Halbmesser r
export const ring = (R, n, y, rad, r, jit = 0.18) => { const a0 = R.range(0, TAU), o = []; for (let i = 0; i < n; i++) { const a = a0 + (i + R.range(-jit, jit)) * TAU / n, q = rad * R.range(0.86, 1.14); o.push([Math.cos(a) * q, y + R.range(-0.18, 0.18), Math.sin(a) * q, r * R.range(0.88, 1.12)]); } return o; };
