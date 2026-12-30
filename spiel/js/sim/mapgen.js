// Kartengenerator: formt aus Vorlage, Startwert und Handgriffen (ops) eine Voralpenlandschaft. Rein rechnerisch, gleiche Optionen = gleiche Karte.
// Ablauf: Grundform der Vorlage, Ruecken und Kuppen, Abtragung durch Regen, Felsbaender, Wasser, Bauplaetze, Vorkommen, Bodenarten,
// Tore, Weiler, Wege, Wald, Wild, Handgriffe auf der Oberflaeche, zuletzt Nachbessern, bis checkMap() nichts mehr findet.
//
// Zusaetze zum Vertrag 4.11: Von Hand gesetzte Fluesse, Seen und Tore ersetzen die der Vorlage. turn: 0..7 legt Drehung/Spiegelung der Vorlage fest
// (sonst aus dem Startwert), phase: 0..1 verschiebt die Starts im Kreis. ridge kennt pass: [0..1 …] (dort fuehrt ein Pass durch), plateau kennt
// ramps: [Winkel …] (sonst zwei Rampen Richtung Starts), river kennt bluff: Hoehe der Steilufer, lake und plateau auch pts: [[x,z,r] …] aus mehreren
// Kreisen, lake ausserdem isle: [x,z,r] oder mehrere. drop: ['rivers', 'ridges', …] laesst Teile der Vorlage weg, mound: Hoehe setzt jede Burg auf
// eine Kuppe. Zu kleine Karten waechst generate() auf minSize(players), sofern keine Starts von Hand gesetzt sind.
import { RNG, hash2, hashStr } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';
import { TER, DEP, TREES, TER_COST, MAX_SLOPE, BUILD_SLOPE } from '../data/terrain.js';
import { WATER_Y } from '../data/balance.js';
import { sculptFieldMap } from '../data/field-sculpt.js';

export const PAD = 44, REACH = 45, MAX_TREES = 3500;
export const TEMPLATES = {
  tal: { n: 'Flusstal', d: 'Breiter Talboden, Berge zu beiden Seiten, eine Enge in der Mitte.' },
  fluss: { n: 'Großer Fluss', d: 'Ein Strom teilt das Land, wenige Furten verbinden es.' },
  see: { n: 'Seenland', d: 'Ein See in der Mitte, Wege nur am Ufer entlang.' },
  gebirge: { n: 'Gebirge', d: 'Talkessel hinter Felsrücken, dazwischen Pässe.' },
  kueste: { n: 'Seeufer', d: 'Buchten, Steilufer und ein Hinterland voller Hügel.' },
  moor: { n: 'Moor', d: 'Trockene Inseln, Knüppeldämme und viel Pech.' },
  hochebene: { n: 'Hochebene', d: 'Ein Felsplateau mit Rampen überragt die Gegend.' },
  furt: { n: 'Furten', d: 'Steile Ufer, wenige Übergänge, kurze Fronten.' },
  wald: { n: 'Waldland', d: 'Große Forste mit Lichtungen und Hohlwegen.' },
  flach: { n: 'Ebene', d: 'Offenes Bauernland mit Hainen und Bächen.' },
};
const DX = [1, 0, -1, 0, 1, -1, -1, 1], DZ = [0, 1, 0, -1, 1, 1, -1, -1], DC = [1, 1, 1, 1, 1.4142, 1.4142, 1.4142, 1.4142];
const DEEP_AT = -0.84, WET_AT = -0.33, STEEP = MAX_SLOPE * 0.98; // mittlere Kachelhoehe: tief / Furt, Neigung: unpassierbar
const GOLD = 2.399963, MIN_N = [128, 128, 128, 160, 160, 192, 192, 224, 224]; // kleinste sinnvolle Karte je Spielerzahl

// ---------- Rauschen und Linien ----------
const fade = t => t * t * t * (t * (t * 6 - 15) + 10), len = (a, b) => Math.sqrt(a * a + b * b);
const GX = [], GZ = []; for (let i = 0; i < 16; i++) { GX.push(Math.cos(i * Math.PI / 8) * 1.42); GZ.push(Math.sin(i * Math.PI / 8) * 1.42); }
// Gradientenrauschen, etwa -1..1, ohne sichtbares Raster
function gn(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, u = fade(fx), v = fade(fz);
  const a = (hash2(xi, zi, s) * 16) | 0, b = (hash2(xi + 1, zi, s) * 16) | 0, c = (hash2(xi, zi + 1, s) * 16) | 0, d = (hash2(xi + 1, zi + 1, s) * 16) | 0;
  const p = GX[a] * fx + GZ[a] * fz, q = GX[b] * (fx - 1) + GZ[b] * fz, r = GX[c] * fx + GZ[c] * (fz - 1), t = GX[d] * (fx - 1) + GZ[d] * (fz - 1), m = p + (q - p) * u;
  return m + (r + (t - r) * u - m) * v;
}
// mehrere Lagen, jede doppelt so fein und gedreht (meist zwischen -0,35 und 0,35)
function fb(x, z, oct, s) { let v = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { v += a * gn(x, z, s + i * 19); n += a; a *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 7.3; x = t + 3.1; } return v / n; }
// Grate: 0..1, scharf an den Kaemmen
function crag(x, z, oct, s) { let v = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { const g = 1 - Math.min(1, Math.abs(gn(x, z, s + i * 23)) * 1.5); v += a * g * g; n += a; a *= 0.5; const t = x * 1.6 - z * 1.2; z = x * 1.2 + z * 1.6 + 5.7; x = t + 1.9; } return v / n; }
// Linienzug als dichte Punktfolge (Abstand rund 1), auf Wunsch quer verwackelt
function spline(pts, amp = 0, seed = 0, freq = 0.03) {
  if (pts.length < 2) return pts.map(p => [p[0], p[1]]); const out = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)], n = Math.max(1, Math.round(len(c[0] - b[0], c[1] - b[1])));
    const q = (k, t) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
    for (let j = 0; j < n; j++) out.push([q(0, j / n), q(1, j / n)]);
  }
  out.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]); if (!amp) return out; const n = out.length;
  return out.map((p, i) => { const a = out[Math.max(0, i - 3)], b = out[Math.min(n - 1, i + 3)], dx = b[0] - a[0], dz = b[1] - a[1], l = len(dx, dz) || 1, k = amp * 1.6 * gn(i * freq, 7.5, seed) * Math.min(1, i / 8, (n - 1 - i) / 8); return [p[0] - dz / l * k, p[1] + dx / l * k]; });
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return len(x - a[0] - dx * t, z - a[1] - dz * t); };
// Abstand zum Rand weich verschmolzener Kreise (innen negativ)
const union = (P, x, z) => { let m = 1e9; for (const p of P) { const e = len(x - p[0], z - p[1]) - p[2]; if (m > 1e8) { m = e; continue; } const t = clamp(0.5 + (m - e) / 16, 0, 1); m = lerp(m, e, t) - 8 * t * (1 - t); } return m; };

// ---------- Land: Hoehen, Bodenarten und alle Werkzeuge, die sie veraendern (Generator und Editor) ----------
class Land {
  constructor(N, seed) {
    const C = this.C = N + 1, S = this.S = N * N; this.N = N; this.seed = seed; this.s = seed % 60013; this.r = new RNG((seed ^ 0x5eedc0de) >>> 0);
    this.h = new Float32Array(C * C); this.cl = new Float32Array(C * C); // cl: Felsband (hier darf es steil sein)
    this.ter = new Uint8Array(S); this.dep = new Uint8Array(S); this.m = new Float32Array(S); this.sl = new Float32Array(S);
    this.trees = []; this.starts = []; this.sites = []; this.herds = []; this.packs = []; this.camps = []; this.gates = []; this.props = []; this.au = []; this.moor = []; this.deps = []; this.roads = []; this.still = []; this.ponds = []; this.handRoads = [];
    this.maxTrees = MAX_TREES;
  }
  static of(map) { const g = new Land(map.N, (map.seed ?? 1) >>> 0); for (const k of ['h', 'ter', 'dep', 'trees', 'starts', 'sites', 'herds', 'packs', 'camps', 'gates', 'props']) g[k] = map[k] || (map[k] = []); g.tiles(); return g; }
  idx(x, z) { const N = this.N; return clamp(z | 0, 0, N - 1) * N + clamp(x | 0, 0, N - 1); }
  each(x0, z0, x1, z1, f) { const { N, C } = this; x0 = Math.max(0, Math.ceil(x0)); z0 = Math.max(0, Math.ceil(z0)); x1 = Math.min(N, Math.floor(x1)); z1 = Math.min(N, Math.floor(z1)); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) f(x, z, z * C + x); }
  disc(x, z, r, f) { const N = this.N; for (let b = Math.max(0, Math.floor(z - r)); b <= Math.min(N - 1, z + r); b++) for (let a = Math.max(0, Math.floor(x - r)); a <= Math.min(N - 1, x + r); a++) { const d = len(a + 0.5 - x, b + 0.5 - z); if (d <= r) f(b * N + a, d, a, b); } }
  at(x, z) { const { N, C, h } = this; x = clamp(x, 0, N - 0.001); z = clamp(z, 0, N - 0.001); const i = x | 0, j = z | 0, u = x - i, v = z - j, o = j * C + i; return (h[o] * (1 - u) + h[o + 1] * u) * (1 - v) + (h[o + C] * (1 - u) + h[o + C + 1] * u) * v; }
  mean(x, z, r) { let s = 0, n = 0; this.each(x - r, z - r, x + r, z + r, (a, b, o) => { if (len(a - x, b - z) <= r) { s += this.h[o]; n++; } }); return n ? s / n : this.at(x, z); }
  range(x, z, r) { let a = 1e9, b = -1e9; this.each(x - r, z - r, x + r, z + r, (X, Z, o) => { if (len(X - x, Z - z) <= r) { const y = this.h[o]; if (y < a) a = y; if (y > b) b = y; } }); return [a, b]; }
  // Abstand jedes Eckpunkts zu einer Punktfolge und Nummer des naechsten Punkts (bis R)
  near(L, R) {
    const { C } = this, d = new Float32Array(C * C).fill(1e9), k = new Int16Array(C * C).fill(-1);
    L.forEach((p, i) => this.each(p[0] - R, p[1] - R, p[0] + R, p[1] + R, (x, z, o) => { const q = (x - p[0]) ** 2 + (z - p[1]) ** 2; if (q < d[o]) { d[o] = q; k[o] = i; } }));
    for (let o = 0; o < d.length; o++) if (k[o] >= 0) { d[o] = Math.sqrt(d[o]); if (d[o] > R) k[o] = -1; } return { d, k };
  }

  // ----- Formen -----
  // sanfte Wellen und in Eisrichtung gestreckte Ruecken; tiefe Lagen laufen in einen ebenen Talboden aus
  base(F) {
    const { N } = this, s = this.s, w = F.dir ?? this.r.next() * Math.PI, c = Math.cos(w), t = Math.sin(w), a = F.a; for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) {
      const X = x + 10 * gn(x * 0.021, z * 0.021, s + 1), Z = z + 10 * gn(x * 0.021 + 9, z * 0.021, s + 2), e = Math.min(x, z, N - x, N - z); let y = F.y + a * (2.4 * fb(X * 0.017, Z * 0.017, 4, s + 3) + 1.6 * Math.max(0, gn((X * c + Z * t) * 0.016, (Z * c - X * t) * 0.038, s + 4)) ** 1.25);
      if (F.rim) y += F.rim * smooth(24, -6, e) * smooth(-0.2, 0.3, gn(x * 0.024, z * 0.024, s + 6)) * (0.7 + 0.5 * crag(x * 0.05, z * 0.05, 3, s + 7)); this.h[o] = y < 0.7 ? 0.7 - 0.65 * (1 - Math.exp((y - 0.7) / 0.65)) : y;
    }
  }
  hill(x, z, r, hh, lo = -9) { const s = this.s + 211; this.each(x - r * 1.3, z - r * 1.3, x + r * 1.3, z + r * 1.3, (X, Z, o) => { const d = len(X - x, Z - z) / r * (1 + 0.45 * fb(X * 0.045, Z * 0.045, 3, s)); if (d < 1) { const y = this.h[o] + hh * (hh > 0 && this.pe ? smooth(PAD / 2, PAD / 2 + 12, this.pe[o]) : 1) * (1 - d * d) ** 2 * (1 + 0.35 * fb(X * 0.1, Z * 0.1, 2, s + 5)); this.h[o] = hh < 0 ? Math.max(Math.min(this.h[o], lo), y) : y; } }); }
  // ebene Kuppe mit Felskante aus einem oder mehreren Kreisen P = [[x, z, r] …]; ramps: Winkel (von der Mitte) oder [x, z, Winkel], dort geht es sanft hinauf
  plateau(P, hh, ramps = []) {
    const s = this.s + 223, mx = P.reduce((a, q) => a + q[0], 0) / P.length, mz = P.reduce((a, q) => a + q[1], 0) / P.length, y = Math.max(0.5, P.reduce((a, q) => a + this.mean(q[0], q[1], q[2] * 1.1), 0) / P.length) + hh, M = Math.max(...P.map(q => q[2])) * 1.3 + 18, X = P.map(q => q[0]), Z = P.map(q => q[1]), W = ramps.map(w => w.length ? w : [mx, mz, w]);
    this.each(Math.min(...X) - M, Math.min(...Z) - M, Math.max(...X) + M, Math.max(...Z) + M, (x, z, o) => {
      const e = union(P, x, z) + 9 * fb(x * 0.045, z * 0.045, 3, s) + 2.4 * gn(x * 0.16, z * 0.16, s + 7); let k = smooth(1.7, -1.5, e), a = 0;
      for (const [px, pz, w] of W) { const c = Math.cos(w), t = Math.sin(w), dx = x - px, dz = z - pz; if (dx * c + dz * t > 0) a = Math.max(a, smooth(8, 4, Math.abs(dz * c - dx * t))); } if (a > 0) k = lerp(k, smooth(9, -8, e), a);
      if (k > 0) { this.h[o] = lerp(this.h[o], Math.max(this.h[o], y + 0.6 * fb(x * 0.05, z * 0.05, 3, s + 3)), k); if (a < 0.4 && k > 0.02 && k < 0.98) this.cl[o] = 1; if (a > 0.6) this.cl[o] = 0; }
    });
  }
  ridge(pts, w, hh, pass = [], wob = w * 0.35) { // Felsruecken mit Kamm; an Paessen sinkt er zum Sattel ab
    const L = this.around(spline(pts, wob, this.s + 31), PAD / 2 + 4 + w * 0.7), n = L.length, R = w * 1.3, { d, k } = this.near(L, R), N = this.N, s = this.s + 37, edge = p => p[0] < 3 || p[1] < 3 || p[0] > N - 3 || p[1] > N - 3, e0 = edge(L[0]), e1 = edge(L[n - 1]);
    for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) {
      const i = k[o]; if (i < 0) continue; const q = d[o] / w * (1 + 0.6 * fb(x * 0.05, z * 0.05, 3, s)); if (q >= 1) continue;
      let cut = 0; for (const p of pass) cut = Math.max(cut, smooth(12, 4, Math.abs(i - p * (n - 1)))); const end = Math.min(e0 ? 1 : smooth(0, w * 0.9, i), e1 ? 1 : smooth(0, w * 0.9, n - 1 - i));
      const p = 1 - q, y = hh * (p * p * (3 - 2 * p) * 0.6 + p * 0.4) * (0.8 + 0.55 * gn(i * 0.055, 2.5, s + 3)) * (0.75 + 0.45 * crag(x * 0.05, z * 0.05, 3, s + 9)) * end * (1 - 0.84 * cut) * smooth(PAD / 2 + 1, PAD / 2 + 14, this.pe[o]); this.h[o] += y; if (cut < 0.35 && end > 0.6 && y > hh * 0.12) this.cl[o] = Math.max(this.cl[o], smooth(0.12, 0.3, y / hh)); else if (cut > 0.35) this.cl[o] = 0;
    }
  }
  // Fluss: vale() formt Talboden und Steilufer, bed() graebt das Bett. Furten sind flach und breit, Aussenkurven steiler als Innenkurven
  course(f) {
    if (f.W) return f; const w = f.w ?? 3, L = f.L, n = L.length, s = this.s + 61, F = (f.fords || []).map(t => t * (n - 1)), small = w < 1.8; f.V ??= 5 + w * 2.6; f.R = f.V + 26; Object.assign(f, this.near(L, f.R)); const W = f.W = new Float32Array(n), Q = f.Q = new Float32Array(n), K = f.K = new Float32Array(n);
    for (let i = 0; i < n; i++) { const g = f.spring ? smooth(0, 22, i) : 1, a = L[Math.max(0, i - 6)], b = L[i], c = L[Math.min(n - 1, i + 6)]; for (const t of F) Q[i] = Math.max(Q[i], smooth(8.5, 3.2, Math.abs(i - t))); K[i] = clamp(((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) / 14, -1, 1); W[i] = w * (0.25 + 0.75 * g) * (1 + 0.42 * gn(i * 0.045, 3.5, s) + 0.2 * Math.abs(K[i])) + Q[i] * (small ? 0 : 1.1); } return f;
  }
  vale(f) {
    this.course(f); const { d, k, W, Q, V } = f, N = this.N, s = this.s + 61, bluff = f.bluff || 0; for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) {
      const i = k[o]; if (i < 0 || this.pe[o] < PAD / 2 + 1 || this.h[o] < WATER_Y) continue; const v = d[o] - W[i], edge = V * (1 + 0.8 * gn(x * 0.04, z * 0.04, s + 5)), low = WATER_Y + 0.42 + 0.018 * v + 0.35 * Math.max(0, fb(x * 0.07, z * 0.07, 2, s + 7)), cap = v < edge ? low : low + (v - edge) * 0.34 + ((v - edge) / 8) ** 2; let y = Math.min(this.h[o], cap);
      if (bluff) { const t = bluff * (1 + 0.7 * gn(x * 0.05, z * 0.05, s + 11)) * smooth(1.6, 4.4, v) * smooth(24, 9, v) * (1 - smooth(0.02, 0.6, Q[i])); if (t > 0.05) { y = Math.max(y, low + t); if (v < 6) this.cl[o] = 1; } } this.h[o] = y;
    }
  }
  bed(f) {
    const { d, k, W, Q, K, L } = this.course(f), n = L.length, N = this.N, s = this.s + 61, small = (f.w ?? 3) < 1.8; for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) {
      const i = k[o]; if (i < 0 || d[o] > W[i] + 3 || this.pe[o] < PAD / 2 + 1) continue; const q = d[o], wi = W[i], a = L[Math.max(0, i - 2)], b = L[Math.min(n - 1, i + 2)], inn = Math.sign((b[0] - a[0]) * (z - L[i][1]) - (b[1] - a[1]) * (x - L[i][0])) * K[i]; // inn > 0: Innenkurve
      const B = small ? -0.74 : lerp(-1.55, -0.62, Q[i]), t = smooth(wi + 1.7 + inn * 1.1, wi * (0.42 - inn * 0.2), q) * (f.spring ? smooth(-2, 9, i) : 1); if (t > 0) { const y = lerp(Math.min(this.h[o], small ? 9 : 0.35 + q * 0.12), B + 0.1 * gn(x * 0.2, z * 0.2, s + 9), t); if (y < this.h[o]) { this.h[o] = y; this.cl[o] = 0; } }
    }
  }
  river(f) { this.vale(f); this.bed(f); }
  // Ufer nach vorzeichenbehaftetem Abstand: fn < 0 liegt im Wasser. Sanft genug fuer Fischer
  shore(fn, x0 = 0, z0 = 0, x1 = this.N, z1 = this.N, deep = 2.3) {
    const s = this.s + 71; this.each(x0, z0, x1, z1, (x, z, o) => { const d = Math.max(fn(x, z), PAD / 2 + 7 + 3 * gn(x * 0.08, z * 0.08, s + 9) - this.pe[o]); if (d > 34 || this.pe[o] < PAD / 2) return; if (d < 0) { this.h[o] = Math.max(-deep, WATER_Y - 0.04 + d * 0.27) + 0.06 * gn(x * 0.2, z * 0.2, s); this.cl[o] = 0; return; } const k = 0.10 + 0.05 * gn(x * 0.05, z * 0.05, s + 3), cap = WATER_Y + 0.12 + d * k + Math.max(0, d - 8) * 0.36 + (Math.max(0, d - 14) / 6) ** 2; if (this.h[o] > WATER_Y) this.h[o] = lerp(this.h[o], clamp(this.h[o], WATER_Y + Math.min(0.5, 0.08 + d * 0.14), cap), smooth(PAD / 2 + 3, PAD / 2 + 10, this.pe[o])); if (d < 5) this.cl[o] = 0; });
  }
  lake(f) { // ein Becken oder mehrere verbundene
    const P = f.pts || [[f.x, f.z, f.r]], I = f.isle ? (f.isle[0].length ? f.isle : [f.isle]) : null, s = this.s + 83, R = Math.max(...P.map(p => p[2])) * 1.4 + 36, X = P.map(p => p[0]), Z = P.map(p => p[1]);
    this.shore((x, z) => { const r = Math.min(14, P[0][2]), n = 0.62 * fb(x * 0.045, z * 0.045, 3, s) + 0.22 * gn(x * 0.13, z * 0.13, s + 4), e = union(P, x, z) + r * n; return I ? Math.max(e, 13 * n - union(I, x, z)) : e; }, Math.min(...X) - R, Math.min(...Z) - R, Math.max(...X) + R, Math.max(...Z) + R, f.deep);
  }
  // ebene Flaeche; half = halbe Kantenlaenge (abgerundetes Quadrat) oder Halbmesser (round: true oder [Winkel, Streckung laengs, Streckung quer])
  level(x, z, half, soft, y, round = false, amp = 0.13) {
    const s = this.s + 97, el = round.length ? round : null, R = (half + soft * 1.4) * (el ? Math.max(el[1], el[2]) : 1), c = el ? Math.cos(el[0]) : 1, t = el ? Math.sin(el[0]) : 0; this.each(x - R, z - R, x + R, z + R, (X, Z, o) => {
      const a = X - x, b = Z - z, e = el ? len((a * c + b * t) / el[1], (b * c - a * t) / el[2]) : round ? len(a, b) : sq(a, b); if (e > R) return; let k = smooth(half + soft * (1 + 0.8 * gn(X * 0.06, Z * 0.06, s)), half, e); if (this.lock) k *= smooth(PAD / 2 + 2.6, PAD / 2 + 8, this.pe[o]) * this.calm(X, Z); if (this.wd && e > half) k *= smooth(0.5, 5, this.wd[Math.min(Z, this.N - 1) * this.N + Math.min(X, this.N - 1)]); if (e > half) k *= 1 - 0.9 * this.cl[o]; if (k <= 0) return;
      this.h[o] = lerp(this.h[o], y + amp * fb(X * 0.06, Z * 0.06, 2, s + 3), k); this.cl[o] *= 1 - k;
    });
  }
  // fertige Plaetze (Weiler, Tore, Lager, Vorkommen) bleiben eben, egal was daneben entsteht
  guard(q, r) { this.still.push([q.x, q.z, r]); }
  calm(x, z, f = 3.5) { let v = 1; for (const q of this.still) { const d = len(x - q[0], z - q[1]) - q[2]; if (d < f) v *= smooth(0, f, d); } return v; }
  // Regen formt Rinnen und Schwemmfaecher (Tropfen folgen dem Gefaelle, tragen ab und lagern an)
  erode(n) {
    const { C, h, r } = this, B = [], G = []; let sw = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const w = Math.max(0, 2.4 - len(a, b)); if (w > 0) { B.push(b * C + a); G.push(w); sw += w; } } for (let i = 0; i < G.length; i++) G[i] /= sw;
    for (let q = 0; q < n; q++) {
      let x = 3 + r.next() * (C - 7), z = 3 + r.next() * (C - 7), dx = 0, dz = 0, v = 1, wa = 1, sed = 0;
      for (let l = 0; l < 36; l++) {
        const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, o = zi * C + xi, a = h[o], b = h[o + 1], c = h[o + C], d = h[o + C + 1], y = (a * (1 - fx) + b * fx) * (1 - fz) + (c * (1 - fx) + d * fx) * fz;
        dx = dx * 0.12 - ((b - a) * (1 - fz) + (d - c) * fz) * 0.88; dz = dz * 0.12 - ((c - a) * (1 - fx) + (d - b) * fx) * 0.88; const L = len(dx, dz); if (L < 1e-4) break; dx /= L; dz /= L; x += dx; z += dz; if (x < 3 || z < 3 || x > C - 4 || z > C - 4) break;
        const dh = this.at(x, z) - y, cap = Math.max(-dh * v * wa * 3.4, 0.006);
        if (sed > cap || dh > 0) { const e = dh > 0 ? Math.min(dh, sed) : (sed - cap) * 0.3; sed -= e; h[o] += e * (1 - fx) * (1 - fz); h[o + 1] += e * fx * (1 - fz); h[o + C] += e * (1 - fx) * fz; h[o + C + 1] += e * fx * fz; } else { const e = Math.min((cap - sed) * 0.28, -dh); for (let i = 0; i < B.length; i++) h[o + B[i]] -= e * G[i]; sed += e; }
        v = Math.sqrt(Math.max(0, v * v - dh * 4)); wa *= 0.98;
      }
    } for (let i = 0; i < h.length; i++) if (h[i] < 0.04) h[i] = 0.04;
  }
  // Felsbaender: Stufen laengs der Hoehenlinien, dazwischen ebene Baenke. amt = Anteil der Huegel mit Baendern
  bands(amt, step = 2.7) {
    const { N, h, cl } = this, s = this.s + 103; for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) {
      const y = h[o]; if (y < 1.6) { continue; } const c = Math.max(cl[o], smooth(0.52 - amt, 0.8 - amt, 0.5 + gn(x * 0.032, z * 0.032, s) * 0.8) * smooth(1.9, 3.2, y)); if (c <= 0) continue;
      const q = y / step + 0.35 * gn(x * 0.03, z * 0.03, s + 4), f = q - Math.floor(q), t = smooth(0.3, 0.68, f); h[o] = y + (t - f) * step * c * 0.96; cl[o] = Math.max(cl[o], c > 0.35 && f > 0.2 && f < 0.8 ? c : 0);
    }
  }
  // zu steile Haenge ausserhalb der Felsbaender abflachen
  relax(lim = 0.72, it = 7) {
    const { N, C, h, cl } = this; for (let k = 0; k < it; k++) for (let z = 0, o = 0; z <= N; z++) for (let x = 0; x <= N; x++, o++) { if (cl[o] > 0.35) continue;
      if (x < N && cl[o + 1] <= 0.35) { const d = h[o] - h[o + 1]; if (d > lim || d < -lim) { const e = (d - Math.sign(d) * lim) / 2; h[o] -= e; h[o + 1] += e; } } if (z < N && cl[o + C] <= 0.35) { const d = h[o] - h[o + C]; if (d > lim || d < -lim) { const e = (d - Math.sign(d) * lim) / 2; h[o] -= e; h[o + C] += e; } } }
  }

  // ----- Kacheln -----
  tiles(x0 = 0, z0 = 0, x1 = this.N - 1, z1 = this.N - 1) { const { N, C, h, m, sl } = this; for (let z = Math.max(0, z0 | 0); z <= Math.min(N - 1, z1); z++) for (let x = Math.max(0, x0 | 0); x <= Math.min(N - 1, x1); x++) { const o = z * C + x, a = h[o], b = h[o + 1], c = h[o + C], d = h[o + C + 1], i = z * N + x; m[i] = (a + b + c + d) / 4; sl[i] = Math.max(a, b, c, d) - Math.min(a, b, c, d); } }
  // Abstand jeder Kachel zur naechsten mit f(i) (zwei Durchgaenge)
  dist(f) {
    const { N, S } = this, d = new Float32Array(S); for (let i = 0; i < S; i++) d[i] = f(i) ? 0 : 1e6;
    for (let z = 0, i = 0; z < N; z++) for (let x = 0; x < N; x++, i++) { let v = d[i]; if (v === 0) continue; if (x) v = Math.min(v, d[i - 1] + 1); if (z) { v = Math.min(v, d[i - N] + 1); if (x) v = Math.min(v, d[i - N - 1] + 1.414); if (x < N - 1) v = Math.min(v, d[i - N + 1] + 1.414); } d[i] = v; }
    for (let z = N - 1, i = S - 1; z >= 0; z--) for (let x = N - 1; x >= 0; x--, i--) { let v = d[i]; if (v === 0) continue; if (x < N - 1) v = Math.min(v, d[i + 1] + 1); if (z < N - 1) { v = Math.min(v, d[i + N] + 1); if (x) v = Math.min(v, d[i + N - 1] + 1.414); if (x < N - 1) v = Math.min(v, d[i + N + 1] + 1.414); } d[i] = v; } return d;
  }
  // Wegekosten wie in nav.js; -1 = unpassierbar
  walk() { const { N, S, ter, sl } = this, c = new Float32Array(S); for (let i = 0; i < S; i++) { const x = i % N; c[i] = ter[i] === TER.DEEP || sl[i] > STEEP || x < 1 || x >= N - 1 || i < N || i >= S - N ? -1 : TER_COST[ter[i]] * (1 + sl[i] * 0.55); } return c; }
  // guenstigste Wege von den Kacheln src aus (Dijkstra): Entfernung und Vorgaenger
  flow(src, cost, max = 1e9, stop = null) {
    const { N, S } = this, { D, from, H, P } = this.buf ||= { D: new Float32Array(S), from: new Int32Array(S), H: new Int32Array(S + 1), P: new Int32Array(S) }; D.fill(1e9); from.fill(-1); P.fill(-1); let n = 0, hit = -1; // Ergebnis gilt nur bis zum naechsten Aufruf
    const up = k => { const v = H[k]; while (k > 0) { const q = (k - 1) >> 1; if (D[H[q]] <= D[v]) break; H[k] = H[q]; P[H[k]] = k; k = q; } H[k] = v; P[v] = k; };
    const down = k => { const v = H[k]; for (;;) { let c = 2 * k + 1; if (c >= n) break; if (c + 1 < n && D[H[c + 1]] < D[H[c]]) c++; if (D[H[c]] >= D[v]) break; H[k] = H[c]; P[H[k]] = k; k = c; } H[k] = v; P[v] = k; };
    for (const s of src) if (D[s] > 0) { D[s] = 0; H[n] = s; up(n++); }
    while (n > 0) {
      const i = H[0], d = D[i], l = H[--n]; if (n) { H[0] = l; down(0); } P[i] = -2; if (stop && stop(i)) { hit = i; break; } if (d > max) break; const x = i % N, z = (i / N) | 0;
      for (let q = 0; q < 8; q++) { const X = x + DX[q], Z = z + DZ[q]; if (X < 1 || Z < 1 || X >= N - 1 || Z >= N - 1) continue; const j = Z * N + X, c = cost[j]; if (P[j] === -2 || c < 0 || (q > 3 && (cost[z * N + X] < 0 || cost[Z * N + x] < 0))) continue; const g = d + c * DC[q]; if (g < D[j]) { D[j] = g; from[j] = i; if (P[j] < 0) { H[n] = j; up(n++); } else up(P[j]); } }
    } return { D, from, hit };
  }
  // Zusammenhangsgebiet einer Kachel (Uint8, 1 = zu Fuss erreichbar)
  flood(a, cost = this.walk()) { const { N, S } = this, L = new Uint8Array(S), q = new Int32Array(S); let h = 0, t = 0; if (cost[a] >= 0) { L[a] = 1; q[t++] = a; } while (h < t) { const c = q[h++]; for (const j of [c - 1, c + 1, c - N, c + N]) if (!L[j] && cost[j] >= 0) { L[j] = 1; q[t++] = j; } } return L; }
  trail(from, i) { const P = []; for (let k = i; k >= 0; k = from[k]) P.push([k % this.N + 0.5, ((k / this.N) | 0) + 0.5]); return P; }

  // ----- Bauplaetze der Starts -----
  // e: Abstand jedes Eckpunkts vom naechsten Start im Mass eines abgerundeten Quadrats (22 = Rand der Bauflaeche)
  pads() { const { C } = this; this.pe = new Float32Array(C * C).fill(999); for (const s of this.starts) this.each(s.x - 64, s.z - 64, s.x + 64, s.z + 64, (x, z, o) => { const e = sq(x - s.x, z - s.z); if (e < this.pe[o]) this.pe[o] = e; }); }
  // Linie weich um die Bauplaetze herumfuehren und neu abtasten (Punktabstand 1)
  around(L, R) {
    for (const s of this.starts) {
      const E = q => sq(q[0] - s.x, q[1] - s.z), a = L.findIndex(q => E(q) < R); if (a < 0) continue; let b = L.length - 1; while (E(L[b]) >= R) b--;
      const A = L[Math.max(0, a - 1)], B = L[Math.min(L.length - 1, b + 1)], l = len(A[0] - B[0], A[1] - B[1]) || 1; let nx = (A[1] - B[1]) / l, nz = (B[0] - A[0]) / l, k = 0; for (let i = a; i <= b; i++) k += (L[i][0] - s.x) * nx + (L[i][1] - s.z) * nz; if (k < 0) { nx = -nx; nz = -nz; }
      for (let i = a; i <= b; i++) for (let t = 0, r = R + 4.5 * (1 + 1.7 * gn(i * 0.055, 1.5, this.s + 43)); t < 160 && E(L[i]) < r; t++) { L[i][0] += nx * 0.6; L[i][1] += nz * 0.6; }
      for (let t = 0; t < 14; t++) { const Q = L.map(q => [q[0], q[1]]); for (let i = Math.max(1, a - 16); i < Math.min(L.length - 1, b + 16); i++) for (const c of [0, 1]) L[i][c] = Q[i][c] * 0.4 + (Q[i - 1][c] + Q[i + 1][c]) * 0.3; }
    }
    const out = [L[0]]; let r = 0; for (let i = 1; i < L.length; i++) { const p = L[i - 1], q = L[i], l = len(q[0] - p[0], q[1] - p[1]); let t = 1 - r; while (t <= l) { out.push([lerp(p[0], q[0], t / l), lerp(p[1], q[1], t / l)]); t += 1; } r = l - (t - 1); } return out;
  }
  // Hoehe in der Mitte aller Hoehen im Umkreis (unempfindlich gegen einzelne Gipfel)
  median(x, z, r) { const L = []; this.each(x - r, z - r, x + r, z + r, (X, Z, o) => { if ((X + Z) % 3 === 0) L.push(this.h[o]); }); L.sort((a, b) => a - b); return L.length ? L[L.length >> 1] : 0.8; }
  startPad(s) { const l = this.lock, m = this.mound || 0; this.lock = 0; this.level(s.x, s.z, m ? 31.5 : PAD / 2 + 3, m ? 8 : 12, s.y ??= Math.max(0.65, this.median(s.x, s.z, 20)) + m, !!m, 0.1); this.lock = l; }
  // Insel oder Landzunge: hebt den Grund sanft ueber das Wasser
  isle(x, z, r, top = 1.4) { const s = this.s + 113; this.each(x - r * 1.6, z - r * 1.6, x + r * 1.6, z + r * 1.6, (X, Z, o) => { const d = r - len(X - x, Z - z) + r * 1.1 * fb(X * 0.06, Z * 0.06, 3, s); if (d < -4) return; const y = WATER_Y + (d < 0 ? d * 0.27 : Math.min(d * 0.17, top + 0.5 * fb(X * 0.06, Z * 0.06, 2, s + 4))); if (y > this.h[o]) this.h[o] = y; }); }
  water() { this.tiles(); const { S, m, ter } = this; for (let i = 0; i < S; i++) ter[i] = m[i] < DEEP_AT ? TER.DEEP : m[i] < WET_AT ? TER.SHALLOW : TER.GRASS; this.wd = this.dist(i => ter[i] === TER.DEEP || ter[i] === TER.SHALLOW); }
  // kleine Baeche: von Quellen im Huegelland auf dem bequemsten Weg zum naechsten Wasser
  brooks(n, R) {
    const { N, S, m, wd } = this, src = [], c = new Float32Array(S), s = this.s + 127; for (let i = 0; i < S; i++) { const x = i % N, z = (i / N) | 0; if (m[i] < WET_AT) src.push(i); c[i] = x < 5 || z < 5 || x > N - 6 || z > N - 6 ? -1 : (this.pe[z * (N + 1) + x] < R ? 60 : 1 + 5 * smooth(R + 16, R, this.pe[z * (N + 1) + x])) + 1.6 * Math.max(0, m[i] - 0.6) + 1.5 * (1 + gn(x * 0.09, z * 0.09, s)); } if (!src.length) return;
    const { from } = this.flow(src, c), Q = []; for (let k = 0; k < 500 && Q.length < n; k++) {
      const x = 10 + this.r.next() * (N - 20), z = 10 + this.r.next() * (N - 20), i = this.idx(x, z); if (wd[i] < 24 || wd[i] > 70 || m[i] < 0.9 || m[i] > 3.2 || this.pe[(z | 0) * (N + 1) + (x | 0)] < R + 2 || Q.some(q => len(q[0] - x, q[1] - z) < N * 0.22)) continue;
      const L = this.trail(from, i); if (L.length < 18 || L.filter(q => this.pe[(q[1] | 0) * (N + 1) + (q[0] | 0)] < R + 5).length > 12) continue; Q.push([x, z]); const P = L.filter((q, j) => j % 5 === 0 || j === L.length - 1); this.river({ L: spline(P, 3, s + k, 0.075), w: 1.1, V: 5, spring: 1 });
    }
  }

  // ----- Vorkommen, Au, Weiler, Tore -----
  // bester Platz im Ring a..b um einen Start; score(x, z, d, Winkel) in Punkten
  seek(s, a, b, r, score, gap = 2.5) {
    const j = this.r.next() * TAU, { N } = this; let best = null, bv = -1e8;
    for (let d = a; d <= b; d += 2) for (let k = 0; k < 36; k++) { const w = j + k / 36 * TAU, x = s.x + Math.cos(w) * d, z = s.z + Math.sin(w) * d; if (!this.vacant(x, z, r, gap)) continue; const v = score(x, z, d, w); if (v > bv) { bv = v; best = { x, z, d, w }; } } return best;
  }
  vacant(x, z, r, gap = 2.5) {
    const { N } = this; if (x < r + 5 || z < r + 5 || x > N - r - 5 || z > N - r - 5 || this.wd[this.idx(x, z)] < r + gap) return false;
    for (const s of this.starts) if (sq(x - s.x, z - s.z) < PAD / 2 + r + 0.5 + (this.mound ? 7 : 0)) return false; for (const q of this.deps) if (len(q.x - x, q.z - z) < q.r * 1.2 + r * 1.2 + 2) return false; for (const q of this.au) if (len(q.x - x, q.z - z) < 12 + r) return false;
    for (const q of this.gates) if (len(q.x - x, q.z - z) < 8 + r) return false; for (const q of this.sites) if (len(q.x - x, q.z - z) < 7 + r) return false; for (const q of this.camps) if (len(q.x - x, q.z - z) < 7 + r) return false; return true;
  }
  other(x, z, s) { let d = 1e9; for (const q of this.starts) if (q !== s) d = Math.min(d, len(q.x - x, q.z - z)); return d; }
  // Vorkommen: Grund ebnen, zur Bergseite hin eine Felswand
  deposit(k, x, z, r, w = this.uphill(x, z, r + 7), face = k === DEP.PITCH ? 0 : (k === DEP.IRON ? 3.4 : 2.8) * (this.F?.face ?? 1)) {
    const s = this.s + 137, y = k === DEP.PITCH ? Math.max(0.16, this.range(x, z, r + 2)[0]) : Math.max(0.5, this.median(x, z, r + 1)), c = Math.cos(w), t = Math.sin(w), q = { k, x, z, r, w }; this.level(x, z, r + 1.2, 6, y, [w, 0.86, 1.42], k === DEP.PITCH ? 0.06 : 0.25); this.deps.push(q); if (y > 3.6) face *= 0.4; if (!face) { this.guard(q, r * 1.1); return q; }
    this.each(x - r - 24, z - r - 24, x + r + 24, z + r + 24, (X, Z, o) => { const dx = X - x, dz = Z - z, a = dx * c + dz * t, b = -dx * t + dz * c, d = len(a / 0.82, b / 1.4); if (this.pe[o] < PAD / 2 + 3 || (this.wd && this.wd[Math.min(Z, this.N - 1) * this.N + Math.min(X, this.N - 1)] < 3)) return; const e = d - r - 0.7, g = smooth(0.12, 0.62, a / (d || 1) + 0.25 * gn(X * 0.16, Z * 0.16, s)), v = g * smooth(0, 1.5, e) * smooth(15, 5, e) * smooth(PAD / 2 + 3, PAD / 2 + 9, this.pe[o]) * this.calm(X, Z); if (v > 0.01) { this.h[o] += face * v * (0.75 + 0.5 * crag(X * 0.09, Z * 0.09, 2, s + 3)); if (e < 3 && v > 0.1) this.cl[o] = 1; } });
    this.guard(q, r * 1.1); return q;
  }
  uphill(x, z, d) { let b = -1e9, w = 0; const s = this.near1(x, z), out = Math.atan2(z - s.z, x - s.x); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, v = this.at(x + Math.cos(a) * d, z + Math.sin(a) * d) + 1.6 * Math.cos(a - out); if (v > b) { b = v; w = a; } } return w; }
  near1(x, z) { let b = { x: this.N / 2, z: this.N / 2 }, d = 1e9; for (const s of this.starts) { const q = len(s.x - x, s.z - z); if (q < d) { d = q; b = s; } } return b; }
  // Abstand zur Mitte eines Vorkommens, 1 = Rand (leicht ausgefranst)
  inDep(q, X, Z) { const c = Math.cos(q.w), t = Math.sin(q.w), dx = X - q.x, dz = Z - q.z; return len((dx * c + dz * t) / (q.r * 0.84), (-dx * t + dz * c) / (q.r * 1.42)) + 0.26 * gn(X * 0.24, Z * 0.24, this.s + 139) + 0.1 * gn(X * 0.6, Z * 0.6, this.s + 140); }
  // ein Start bekommt, was er zum Leben braucht. f: Lockerung beim Nachbessern
  provide(s, k, rich, f = 0) {
    const near = (d, t) => -Math.abs(d - t) * 0.22, own = (x, z, d) => this.starts.length < 2 ? 0 : -Math.max(0, d + 10 - this.other(x, z, s)) * 0.4, R = 43 + f;
    if (k === 'au') { const q = this.seek(s, 27 - f, 38 + f * 0.5 + (this.mound ? 3 : 0), 8 - f, (x, z, d) => { const [a, b] = this.range(x, z, 10), w = this.wd[this.idx(x, z)]; return near(d, 32) + own(x, z, d) * 1.2 - (b - a) * 1.6 - Math.max(0, a - 0.6) * 0.8 - Math.abs(clamp(w, 0, 40) - 12) * 0.12; }, 3); if (!q) return null; this.meadow(q.x, q.z, 14.5, 10.5, this.along(q.x, q.z)); return q; }
    if (k === 'water') { const q = this.seek(s, 30, 40, 6, (x, z, d) => near(d, 34) + own(x, z, d) - this.range(x, z, 9)[1] * 1.2, 0); if (q) { this.lake({ x: q.x, z: q.z, r: 5.2 + this.r.next() * 1.5, deep: 1.6 }); this.water(); this.ponds.push(q); } return q; }
    const t = { [DEP.STONE]: [31, 5.4], [DEP.IRON]: [35, 4.3], [DEP.PITCH]: [37, 4.6] }[k], r = Math.max(3.1, t[1] * (0.86 + 0.3 * rich) - f * 0.22);
    const q = this.seek(s, 27, R, r, (x, z, d, w) => { const [a, b] = this.range(x, z, r + 2), y = this.at(x, z), up = Math.max(...[-0.7, 0, 0.7].map(v => this.at(x + Math.cos(w + v) * (r + 8), z + Math.sin(w + v) * (r + 8)))) - y; return near(d, t[0]) + own(x, z, d) - (b - a) * 0.5 + (k === DEP.PITCH ? -Math.max(0, y - 0.3) * 1.2 - (b - a) * 0.6 : Math.min(3, up) * 0.9 + (k === DEP.IRON ? Math.min(4, y) * 0.25 : 0)); }, Math.max(0.6, 2.5 - f * 0.4)); // spaetere Runden nehmen auch engere Plaetze
    return q && this.deposit(k, q.x, q.z, r);
  }
  along(x, z) { let b = 1e9, w = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI, v = Math.abs(this.at(x + Math.cos(a) * 11, z + Math.sin(a) * 11) - this.at(x, z)) + Math.abs(this.at(x - Math.cos(a) * 11, z - Math.sin(a) * 11) - this.at(x, z)); if (v < b) { b = v; w = a; } } return w; } // Richtung mit dem wenigsten Gefaelle
  meadow(x, z, a, b, w) { this.level(x, z, (a + b) / 2 - 1, 9, Math.max(0.3, this.median(x, z, 9)), true, 0.3); this.au.push({ x, z, a, b, w }); }
  // freie Punkte im Raster, nach Punkten sortiert ausgewaehlt
  choose(n, step, r, ok, score, gap) { const { N } = this, C = [], out = []; for (let z = 8 + r; z < N - 8 - r; z += step) for (let x = 8 + r; x < N - 8 - r; x += step) { const X = x + (this.r.next() - 0.5) * step, Z = z + (this.r.next() - 0.5) * step; if (this.vacant(X, Z, r) && ok(X, Z)) C.push([score(X, Z), X, Z]); } C.sort((a, b) => b[0] - a[0]); for (const [, x, z] of C) { if (out.length >= n) break; if (!out.some(q => len(q.x - x, q.z - z) < gap)) out.push({ x, z }); } return out; }
  // Tore: trockene Stellen am Kartenrand, weit weg von den Burgen und voneinander
  autoGates(n) {
    const { N } = this, A = []; for (const far of [40, 32, 24]) { if (A.length) break; for (let k = 8; k < N - 8; k += 3) for (const [x, z] of [[5.5, k + 0.5], [N - 5.5, k + 0.5], [k + 0.5, 5.5], [k + 0.5, N - 5.5]]) { if (this.wd[this.idx(x, z)] < 6 || this.deps.some(q => len(q.x - x, q.z - z) < q.r + 9)) continue; const [a, b] = this.range(x, z, 5), D = this.starts.map(s => len(s.x - x, s.z - z)); if (b - a > 5 || Math.min(...D) < far) continue; A.push({ x, z, v: Math.min(60, Math.min(...D)) * 0.12 - (D.length > 1 ? Math.abs(D.sort((p, q) => p - q)[0] - D[1]) * 0.05 : 0) - (b - a) * 0.9 - Math.max(0, this.at(x, z) - 1.5) * 0.5 + this.r.next() * 1.5 }); } }
    while (this.gates.length < n && A.length) { let b = null, v = -1e9; for (const q of A) { let d = 1e9; for (const g of this.gates) d = Math.min(d, len(g.x - q.x, g.z - q.z)); if (d < N * 0.3) continue; const w = q.v + Math.min(d, N) / N * 5; if (w > v) { v = w; b = q; } } if (!b) break; this.level(b.x, b.z, 3.2, 7, this.median(b.x, b.z, 4), true); this.gates.push({ x: b.x, z: b.z }); this.guard(b, 2.8); }
  }
  autoSites(n) {
    const S = this.starts, lone = S.length < 2, far = this.N < 170 && S.length > 2 ? 7 : 11, P = this.choose(n, 4, 5, (x, z) => { const [a, b] = this.range(x, z, 5.5), d = this.near1(x, z); return b - a < 3.4 && sq(x - d.x, z - d.z) > PAD / 2 + far && this.at(x, z) < 6; }, (x, z) => { const D = S.map(s => len(s.x - x, s.z - z)).sort((a, b) => a - b), [a, b] = this.range(x, z, 6); return (lone ? -Math.abs(D[0] - 56) * 0.06 : -Math.abs(D[0] - D[1]) * 0.09 - Math.max(0, D[0] - 60) * 0.05) - (b - a) * 0.8 - Math.max(0, this.at(x, z) - 1.5) * 0.4 + this.r.next() * 1.6; }, far + 16);
    for (const q of P) { this.level(q.x, q.z, 4.8, 6, Math.max(0.5, this.median(q.x, q.z, 5)), true, 0.05); this.sites.push(q); this.guard(q, 5.3); }
  }
  // Was ein Weiler liefert, richtet sich nach seiner Umgebung (nach dem Wald aufrufen)
  trades() {
    const used = {}, names = this.r.shuffle([...NAMES]); for (const q of this.sites) {
      if (!q.good) { let w = 0, f = 0, k = 0, au = 0, mo = 0, n = 0; this.disc(q.x, q.z, 15, i => { const t = this.ter[i]; n++; if (t === TER.SHALLOW || t === TER.DEEP) w++; else if (t === TER.FOREST) f++; else if (t === TER.ROCK) k++; else if (t === TER.MEADOW) au++; else if (t === TER.MARSH) mo++; }); const v = { wood: 0.5 + 3.2 * f / n, stone: 0.3 + 9 * k / n, cheese: 0.75 + 0.5 * (1 - (f + k) / n), wheat: 0.45 + 2.6 * au / n, meat: 0.42 + 1.1 * f / n, apple: 0.55 + 0.6 * au / n, ale: 0.6 + 0.8 * w / n, pitch: 0.1 + 6 * mo / n, wool: 0.62, wax: 0.5 + 0.7 * f / n, hops: 0.5 + 1.2 * au / n, iron: 0.2 + 5 * k / n }; let b = 'wood', bv = -1; for (const g in v) { const e = v[g] - (used[g] || 0) * 0.55 + this.r.next() * 0.35; if (e > bv) { bv = e; b = g; } } q.good = b; }
      used[q.good] = (used[q.good] || 0) + 1; q.n ||= AMOUNT[q.good] || 6; if (!q.name) q.name = names.pop() || 'Weiler';
    }
  }

  // ----- Wege -----
  // verbindet alle Punkte zu einem Wegenetz. Wo es nicht anders geht, entstehen Furten und Paesse
  roadCost() { const { N, S, ter, sl, m } = this, c = new Float32Array(S), s = this.s + 149; for (let i = 0; i < S; i++) { const x = i % N, z = (i / N) | 0, t = ter[i]; c[i] = x < 2 || z < 2 || x > N - 3 || z > N - 3 ? -1 : 1 + sl[i] * 0.9 + sl[i] * sl[i] * 5 + (t === TER.DEEP ? 26 : t === TER.SHALLOW ? 4 : 0) + (sl[i] > STEEP ? 14 : 0) + (this.wd[i] < 3 && t !== TER.DEEP && t !== TER.SHALLOW ? 1.2 : 0) + 1.1 * gn(x * 0.05, z * 0.05, s) + 0.5 * gn(x * 0.13, z * 0.13, s + 1) + 0.9; } for (const q of this.deps) this.disc(q.x, q.z, q.r + 2.5, i => { c[i] += 6; }); for (const q of this.au) this.disc(q.x, q.z, 7, i => { c[i] += 1.2; }); return c; }
  network() {
    const { N, S } = this, on = new Uint8Array(S), c = this.roadCost(), at = q => this.idx(q.x, q.z), T = [], add = P => { for (const q of P) { const i = this.idx(q[0], q[1]); on[i] = 1; c[i] = 0.32; } if (P.length > 3) this.roads.push({ L: this.road(P), a: P[0], b: P[P.length - 1] }); };
    // Bei Kreuzungen gilt wie bisher der zuletzt gezogene Weg. Nur alte Karten
    // brauchen den damaligen Überlauf, damit Gelände und Anschlüsse identisch bleiben.
    const hand = this.wegnetz === 2 && this.handRoads.length > 255 ? new Uint16Array(S) : new Uint8Array(S);
    this.handRoads.forEach((r, k) => { for (const q of r) { const i = this.idx(q[0], q[1]); hand[i] = k + 1; c[i] = 0.32; } });
    const A = this.starts.map(s => ({ x: s.x + 0.5, z: s.z + 8.5, s: 1 })), all = [...A, ...this.gates, ...this.sites.map(s => ({ x: s.x, z: s.z + 5 })), ...this.handRoads.map((r, k) => ({ L: r.filter((q, i) => i % 6 === 0).map(q => ({ x: q[0], z: q[1] })), k: k + 1 }))]; if (!all.length) return; const hub = this.sites.findIndex(q => len(q.x - N / 2, q.z - N / 2) < N * 0.08); if (hub >= 0) all.unshift(...all.splice(A.length + this.gates.length + hub, 1)); on[at(all[0])] = 1;
    // Für jede offene Verbindung zählt nur ihr kleinster Abstand zum Netz.
    // Pro Runde kommt genau ein neuer Nachbar hinzu. Bei Gleichstand gewinnt
    // wie bisher der frühere Eintrag in der ursprünglichen Reihenfolge.
    const rest = all.slice(1).map(q => ({ q, punkte: q.L || [q], min: 1e9 }));
    let neu = all[0];
    while (rest.length) {
      const nachbarn = neu.L || [neu];
      let b = 0;
      for (let i = 0; i < rest.length; i++) {
        const r = rest[i], bonus = r.q.s ? 40 : 0;
        if (r.min > -bonus) {
          paare: for (const e of r.punkte) for (const f of nachbarn) {
            const d = len(f.x - e.x, f.z - e.z) - bonus;
            if (d < r.min) r.min = d;
            if (d === -bonus) break paare;
          }
        }
        if (r.min < rest[b].min) b = i;
      }
      const { q, punkte } = rest.splice(b, 1)[0], { from, hit } = this.flow(punkte.map(at), c, 1e9, i => on[i]);
      if (hit >= 0) add(this.trail(from, hit));
      if (q.L) for (let i = 0; i < S; i++) if (hand[i] === q.k) on[i] = 1;
      neu = q;
    }
    // zweiter Zugang: jeder Start bekommt einen Weg, der die vorhandenen meidet
    const D = this.dist(i => on[i]), done = new Set(); for (const s of A) { const to = [...A.filter(q => q !== s && !done.has(q)), ...(A.length < 3 ? this.gates : [])].sort((p, q) => len(p.x - s.x, p.z - s.z) - len(q.x - s.x, q.z - s.z)), q = to[0]; if (!q || (A.length === 2 && done.size)) continue; done.add(s); const k = Float32Array.from(c, (v, i) => { const e = Math.min(len(i % N - s.x, ((i / N) | 0) - s.z), len(i % N - q.x, ((i / N) | 0) - q.z)); return v < 0 ? v : v < 0.5 ? (e < 20 ? 0.5 : 9) : v + 9 * smooth(16, 6, D[i]) * smooth(20, 34, e); }), g = at(q), { from, hit } = this.flow([at(s)], k, 1e9, i => i === g); if (hit >= 0) { const P = this.trail(from, hit); if (P.length < len(q.x - s.x, q.z - s.z) * 2.6 + 30) add(P); } }
  }
  // Weg glaetten und in das Gelaende legen; liefert die Linie. Bauplatz und Furt bleiben, wie sie sind, dazwischen steigt die Rampe gleichmaessig
  road(P, raw) {
    const L = raw ? P : spline(P.filter((q, i) => i % 5 === 0 || i === P.length - 1), 1.3, this.s + P.length, 0.06), n = L.length, { h, N, C } = this, y = L.map(q => this.at(q[0], q[1])), wet = y.map(v => v < WET_AT), Y = y.map((_, i) => { let s = 0, k = 0; for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) { const w = 7 - Math.abs(i - j); s += Math.max(-0.62, y[j]) * w; k += w; } return s / k; });
    const pin = L.map((q, i) => wet[i] || this.pe[clamp(Math.round(q[1]), 0, N) * C + clamp(Math.round(q[0]), 0, N)] < PAD / 2 + 1.5 || this.still.some(s => len(s[0] - q[0], s[1] - q[1]) < s[2] + 0.6)), G = 0.42, cut = new Uint8Array(n); for (let i = 0; i < n; i++) if (pin[i] && !wet[i]) Y[i] = y[i];
    for (let i = 0; i < n; i++) if (wet[i]) { Y[i] = Math.min(Y[i], -0.55); if (y[i] < DEEP_AT + 0.1) this.disc(L[i][0], L[i][1], 5.5, (q, d, X, Z) => { for (const o of [Z * C + X, Z * C + X + 1, (Z + 1) * C + X, (Z + 1) * C + X + 1]) if (h[o] < -0.6) h[o] = lerp(-0.6, h[o], smooth(3.4, 5.4, d)); }); }
    for (const e of [1, -1]) for (let i = e > 0 ? 0 : n - 1; i >= 0 && i < n; i += e) { // Ufer dicht am Bauplatz: Die Rampe beginnt schon als Kiesbank in der Furt
      if (!wet[i] || i + e < 0 || i + e >= n || wet[i + e]) continue; let j = i + e, a = i; while (j >= 0 && j < n && !pin[j]) j += e; if (j < 0 || j >= n || wet[j] || Math.abs(j - i) > 12) continue;
      const steil = () => Math.abs(y[j] + 0.55) > 0.55 * Math.abs(j - a); if (!steil()) continue; while (steil() && wet[a - e] && wet[a - 2 * e] && Math.abs(a - i) < 7) a -= e; for (let q = a + e; q !== j; q += e) { cut[q] = 1; wet[q] = pin[q] = false; }
    }
    for (let a = 0, b; a < n; a = b) { b = a + 1; if (pin[a]) continue; while (b < n && !pin[b]) b++; if (a && b < n && Math.abs(Y[b] - Y[a - 1]) > G * (b - a + 1)) for (let i = a; i < b; i++) Y[i] = lerp(Y[a - 1], Y[b], (i - a + 1) / (b - a + 1)); else { for (let i = Math.max(1, a); i < b; i++) Y[i] = clamp(Y[i], Y[i - 1] - G, Y[i - 1] + G); for (let i = Math.min(b, n - 1) - 1; i >= a; i--) Y[i] = clamp(Y[i], Y[i + 1] - G, Y[i + 1] + G); } }
    const { d, k } = this.near(L, 7); for (let o = 0; o < d.length; o++) { const i = k[o]; if (i < 0) continue; const w = wet[i] ? 0 : (cut[i] ? smooth(7, 2.9, d[o]) : smooth(5.4, 1.5, d[o])) * 0.92 * (cut[i] ? smooth(PAD / 2 - 0.5, PAD / 2 + 0.5, this.pe[o]) : smooth(PAD / 2, PAD / 2 + 2.5, this.pe[o])) * this.calm(o % C, (o / C) | 0, 1.2); if (w <= 0 || (h[o] < WATER_Y && !cut[i])) continue; h[o] += (Math.max(Y[i], WATER_Y + 0.14) - h[o]) * w; if (d[o] < 3.2) this.cl[o] = 0; } return L;
  }

  // ----- Boden -----
  ground(F, dry) {
    this.water(); const { N, C, S, ter, dep, m, sl, wd, cl } = this, s = this.s + 163; dep.fill(0); const rd = this.dist(i => ter[i] === 77); for (let i = 0; i < S; i++) rd[i] = 99;
    for (const L of [...this.roads.map(r => r.L), ...this.handRoads]) for (const q of L) this.disc(q[0], q[1], 7, (i, d) => { if (d < rd[i]) rd[i] = d; }); this.rd = rd;
    const lum = this.low = new Float32Array(S); for (let z = 0, i = 0; z < N; z++) for (let x = 0; x < N; x++, i++) {
      if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW) continue; const y = m[i], q = sl[i], o = z * C + x, d = wd[i], n = fb(x * 0.055, z * 0.055, 3, s), f = gn(x * 0.23, z * 0.23, s + 7), pad = this.pe[o] < PAD / 2 + 4; let t = TER.GRASS;
      const sun = (this.h[o + C] - this.h[o]) * -1; // Suedhang (z waechst nach Sueden)
      if (q > 0.98 || (q > 0.7 && cl[o] > 0.4 && y > 0.6)) t = TER.ROCK; else if (y > 8.6 + n * 5) t = q > 0.45 + f * 0.3 ? TER.ROCK : TER.DRY; else if (d < 1.6 && y < 0.05 && q < 0.7 && n + f * 0.25 > -0.02) t = TER.SAND;
      else { const low = lum[i] = smooth(1.5, 0.35, y) * smooth(0.5, 0.18, q); if (!pad && low > 0.3 && dry < 1 && n * 1.7 + gn(x * 0.028, z * 0.028, s + 21) * 0.55 + F.moor - 0.62 + low * 0.18 - 0.5 * smooth(PAD / 2 + 12, PAD / 2 + 2, this.pe[o]) > 0) t = TER.MARSH; else if (d < 9 + n * 16 + f && y < 1.15 && q < 0.42) t = TER.MEADOW; else if (n + 0.16 * f + sun * 0.35 + smooth(2, 6, y) * 0.22 > 0.27) t = TER.DRY; }
      ter[i] = t;
    }
    for (const q of this.au) this.disc(q.x, q.z, q.a * 1.4, (i, d, X, Z) => { const t = ter[i]; if (t === TER.DEEP || t === TER.SHALLOW || t === TER.ROCK || sl[i] > 0.7) return; const c = Math.cos(q.w), a = Math.sin(q.w), dx = X + 0.5 - q.x, dz = Z + 0.5 - q.z; if (len((dx * c + dz * a) / q.a, (-dx * a + dz * c) / q.b) < 1.04 + 0.55 * gn(X * 0.085, Z * 0.085, s + 9) + 0.16 * gn(X * 0.3, Z * 0.3, s + 10)) ter[i] = TER.MEADOW; });
    for (const q of this.deps) this.disc(q.x, q.z, q.r * 1.9 + 1, (i, d, X, Z) => { if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW) return; const e = this.inDep(q, X + 0.5, Z + 0.5); if (this.pe[Z * C + X] < PAD / 2 + 3 || this.pe[Z * C + C + X + 1] < PAD / 2 + 3) return; if (e < 1) { dep[i] = q.k; ter[i] = q.k === DEP.PITCH ? TER.MARSH : TER.ROCK; } else if (q.k === DEP.PITCH && e < 1.45 + 0.4 * gn(X * 0.3, Z * 0.3, s + 13) && ter[i] !== TER.ROCK) ter[i] = TER.MARSH; else if (q.k !== DEP.PITCH && e < 1.16) ter[i] = TER.DRY; });
    for (const q of [...this.gates, ...this.sites, ...this.camps]) this.disc(q.x, q.z, 5.2, i => { if (ter[i] === TER.MARSH) ter[i] = TER.GRASS; });
    for (let i = 0; i < S; i++) if (rd[i] < 0.92 + 0.25 * gn(i % N * 0.3, ((i / N) | 0) * 0.3, s + 15) && ter[i] !== TER.DEEP && ter[i] !== TER.SHALLOW && !dep[i]) ter[i] = TER.DIRT;
  }

  // ----- Wald -----
  forest(F, woods) {
    const { N, C, S, ter, dep, m, sl, wd, rd } = this, s = this.s + 173, f = new Float32Array(S).fill(-9), sm = blur(sl, N, 2), smp = [];
    const clear = new Float32Array(S).fill(99); for (const [L, r] of [[this.deps, 1], [this.gates, 4], [this.sites, 7.5], [this.camps, 4.5]]) for (const q of L) this.disc(q.x, q.z, (q.r ?? 0) * 1.25 + r + 6, (i, d) => { clear[i] = Math.min(clear[i], d - (q.r ?? 0) * 1.25 - r); });
    for (let z = 0, i = 0; z < N; z++) for (let x = 0; x < N; x++, i++) { const t = ter[i]; if (t === TER.DEEP || t === TER.SHALLOW || dep[i] || clear[i] < 0) continue; const e = this.pe[z * C + x]; if (e < PAD / 2 + 2.5) continue; f[i] = fb(x * 0.026 + 5, z * 0.026, 3, s) + 0.1 * gn(x * 0.11, z * 0.11, s + 5) + 0.34 * smooth(0.12, 0.5, sm[i]) + 0.06 * smooth(1, 6, m[i]) - 0.16 * smooth(7, 1, wd[i]) - (t === TER.MEADOW ? 0.3 : t === TER.MARSH ? 0.16 : t === TER.DRY ? 0.05 : 0) - 1.5 * smooth(PAD / 2 + 9, PAD / 2 + 2, e) - 0.3 * smooth(3, 0, clear[i]) - 0.6 * smooth(3.2, 4.6, m[i]) * smooth(0.36, 0.2, sm[i]); if (e > PAD / 2 + 4) smp.push(f[i]); }
    for (const q of this.au) this.disc(q.x, q.z, q.a + 1, (i, d) => { f[i] -= 0.8 * smooth(q.a + 1, q.b - 1, d); });
    smp.sort((a, b) => b - a); const area = Math.min(smp.length * clamp(0.06 + 0.42 * woods * F.woods, 0, 0.7), 9500), thr = smp[Math.min(smp.length - 1, area | 0)] ?? 9; let k = new Uint8Array(S); for (let i = 0; i < S; i++) k[i] = f[i] > thr ? 1 : 0;
    for (const q of this.starts) { let n = 0; const L = [], want = 270 + 170 * woods; this.disc(q.x, q.z, 42, i => { if (k[i]) n++; else if (f[i] > -5) L.push(i); }); if (n < want) { L.sort((a, b) => f[b] - f[a]); for (const i of L.slice(0, want - n)) k[i] = 1; } } // jeder Start hat Wald in der Naehe
    for (let q = 0; q < 2; q++) { const b = blur(k, N, 1), v = new Uint8Array(S); for (let i = 0; i < S; i++) v[i] = b[i] > 0.5 && f[i] > -5 ? 1 : 0; k = v; } this.wood = k; this.plant(1);
  }
  // Waldmaske in Baeume verwandeln: innen dicht, am Rand jung und licht
  plant(dens) {
    const { N, S, ter, sl, rd, wood: k, wd } = this, s = this.s + 179, fd = this.dist(i => !k[i]), has = this.has = new Uint8Array(S); this.trees.length = 0; let n = 0, est = 0; for (let i = 0; i < S; i++) if (k[i]) est += 0.33; dens *= Math.min(1, ((this.maxTrees || MAX_TREES) - 330) / Math.max(1, est));
    for (let z = 0, i = 0; z < N; z++) for (let x = 0; x < N; x++, i++) {
      if (x < 1 || z < 1 || x > N - 2 || z > N - 2 || rd[i] < 1.9 || ter[i] === TER.SHALLOW || ter[i] === TER.DEEP || this.dep[i]) continue; const r = hash2(x, z, s), v = fb(x * 0.09, z * 0.09, 2, s + 3), e = fd[i];
      if (k[i]) { if (ter[i] !== TER.ROCK && ter[i] !== TER.MARSH && e > 1) ter[i] = TER.FOREST; if (r < dens * lerp(0.24, 0.385 + v * 0.2, smooth(0.6, 3.2, e)) * (sl[i] > 1.3 ? 0.3 : sl[i] > 0.9 ? 0.6 : 1)) this.tree(x, z, e < 2.2 ? smooth(0, 1.6, hash2(x, z, s + 1) + 0.55) * 0.95 : 1, e < 2.2); }
      else if (this.pe[z * (N + 1) + x] > PAD / 2 + 1 && sl[i] < 1) { const nw = Math.min(...[-1, 1, -N, N].map(j => fd[i + j] > 0 ? 1 : 9)); let p = nw < 9 ? 0.05 : ter[i] === TER.MEADOW ? 0.0022 : 0.005; if (wd[i] > 1 && wd[i] < 3.4) p += 0.09 * smooth(0, 0.3, v); if (v > 0.24 && ter[i] !== TER.MEADOW) p += 0.05; if (rd[i] > 2 && rd[i] < 3.2 && v > 0.1) p += 0.05; if (ter[i] === TER.ROCK) p *= 0.4; if (r < p && !this.au.some(q => len(q.x - x, q.z - z) < q.b)) this.tree(x, z, 0.8 + 0.2 * hash2(x, z, s + 2), true); }
    }
  }
  tree(x, z, g = 1, edge = false, kinds = null) {
    const i = z * this.N + x; if (this.has[i] || this.trees.length >= (this.maxTrees || MAX_TREES)) return false; const s = this.s + 191, a = hash2(x, z, s), b = hash2(x, z, s + 1), c = hash2(x, z, s + 2), t = hash2(x, z, s + 3); let k;
    if (kinds) k = kinds[(t * kinds.length) | 0]; else { const y = this.m[i], T = this.ter[i], wet = T === TER.MARSH || this.wd[i] < 4, dry = T === TER.DRY || T === TER.ROCK || this.sl[i] > 0.7, n = q => Math.max(0.05, 0.5 + 1.1 * gn(x * 0.045, z * 0.045, s + 10 + q * 13)), w = [(0.45 + 1.1 * smooth(1.2, 5, y)) * n(0) * (wet ? 0.5 : 1), 0.95 * smooth(8, 3, y) * n(1) * (wet ? 0.4 : 1), ((edge ? 0.55 : 0.1) + (wet ? 1 : 0)) * n(2), (0.08 + (dry ? 0.65 : 0) + (T === TER.MARSH ? 0.3 : 0)) * n(3), 0.8 * smooth(4.5, 1, y) * n(4) * (edge ? 1.5 : 0.8), smooth(3, 7, y) * 0.9 * n(5)]; let q = t * w.reduce((p, v) => p + v, 0); for (k = 0; k < 5 && (q -= w[k]) > 0; k++); }
    this.has[i] = 1; this.trees.push({ x: x + 0.2 + a * 0.6, z: z + 0.2 + b * 0.6, k, g: Math.round(clamp(g, 0.3, 1) * 100) / 100, s: Math.round((0.82 + 0.36 * c) * 100) / 100 }); return true;
  }
  // rundes Waldstueck; liefert die Zahl neuer Baeume
  grove(x, z, r, kinds, d = 0.75) { const s = this.s + 197; let n = 0; this.disc(x, z, r * 1.25, (i, q, X, Z) => { const e = r * (1 + 0.5 * gn(X * 0.13, Z * 0.13, s)) - q; if (e <= 0 || X < 2 || Z < 2 || X > this.N - 3 || Z > this.N - 3 || this.dep[i] || this.sl[i] > 1.4) return; const t = this.ter[i]; if (t === TER.DEEP || t === TER.SHALLOW || (this.rd && this.rd[i] < 1.9)) return; if (e > 1 && t !== TER.ROCK && t !== TER.MARSH) this.ter[i] = TER.FOREST; if (hash2(X, Z, s + 5) < (this.wood?.[i] ? 0.1 : 0.52) * d * smooth(-0.5, 2.5, e) && this.tree(X, Z, e < 2 ? 0.85 : 1, e < 2, kinds)) n++; }); return n; }
  treesNear(s, r = REACH) { let n = 0; for (const t of this.trees) if (len(t.x - s.x, t.z - s.z) < r) n++; return n; }

  // ----- Wild, Lager, Kleinigkeiten -----
  autoCamps(n) { for (const q of this.choose(n, 5, 4, (x, z) => { const [a, b] = this.range(x, z, 4), d = this.near1(x, z); return b - a < 3.2 && len(x - d.x, z - d.z) > 45 && this.gates.every(t => len(t.x - x, t.z - z) > 24); }, (x, z) => 2.2 * smooth(1, 4, this.at(x, z)) + fb(x * 0.026 + 5, z * 0.026, 3, this.s + 173) * 6 + this.r.next(), 38)) { this.level(q.x, q.z, 3.6, 5, Math.max(0.5, this.median(q.x, q.z, 4)), true, 0.05); this.camps.push(q); this.guard(q, 3.9); } }
  wildlife(wild, only) {
    if (only) return; const N = this.N, k = N / 160, put = (L, q, n) => L.push({ x: q.x, z: q.z, n }), dry = (x, z) => this.wd[this.idx(x, z)] > 2.5 && this.range(x, z, 3)[1] - this.range(x, z, 3)[0] < 3;
    for (const s of this.starts) { if (this.herds.some(h => len(h.x - s.x, h.z - s.z) < REACH)) continue; const q = this.seek(s, 28, 42, 3, (x, z, d) => dry(x, z) ? -Math.abs(d - 34) * 0.1 - Math.max(0, d - this.other(x, z, s)) * 0.3 - (this.wood[this.idx(x, z)] ? 1.5 : 0) + this.r.next() : -50, 1); if (q) put(this.herds, q, 4 + Math.round(wild * 3)); }
    for (const q of this.choose(Math.round((0.6 + wild * 3) * k * k), 6, 3, (x, z) => dry(x, z) && this.herds.every(h => len(h.x - x, h.z - z) > 30), () => this.r.next(), 34)) put(this.herds, q, 3 + this.r.int(3) + Math.round(wild * 3));
    if (wild > 0.15) for (const q of this.choose(Math.round(wild * 2.6 * k * k), 6, 3, (x, z) => dry(x, z) && this.wood[this.idx(x, z)] && this.starts.every(s => len(s.x - x, s.z - z) > 50) && this.gates.every(t => len(t.x - x, t.z - z) > 26), () => this.r.next(), 40)) put(this.packs, q, 2 + this.r.int(2) + Math.round(wild * 2));
  }
  // Findlinge auf den Wiesen, Bloecke am Fuss der Waende, Holz am Wegrand, Beeren am Waldsaum
  scatter(F) {
    const { N, C, S, ter, sl, rd, wd, r } = this, L = this.props, put = (k, x, z, s) => { if (L.length < 190) L.push({ k, x: r2(x), z: r2(z), r: r2(r.next() * TAU), s: r2(s) }); }, near = (i, f) => f(i - 1) || f(i + 1) || f(i - N) || f(i + N), fd = this.dist(i => this.wood[i]);
    for (let t = 0, n = 0; t < 400 && n < 7 + N / 20; t++) { const x = 6 + r.next() * (N - 12), z = 6 + r.next() * (N - 12), i = this.idx(x, z), T = ter[i]; if ((T !== TER.GRASS && T !== TER.DRY && T !== TER.MEADOW) || sl[i] > 0.6 || rd[i] < 2.5 || this.pe[(z | 0) * C + (x | 0)] < PAD / 2 + 1 || this.has[i]) continue; n++; put('findling', x, z, 0.9 + r.next() * 1.3); if (r.chance(0.35)) put('rock', x + 1.3, z + 0.7, 0.7 + r.next() * 0.4); }
    for (let t = 0, n = 0; t < 9000 && n < 45; t++) { const i = 2 * N + r.int(S - 4 * N), x = i % N, z = (i / N) | 0; if (x < 2 || x > N - 3 || this.has[i] || this.dep[i] || rd[i] < 2) continue; if (sl[i] < 0.6 && ter[i] !== TER.ROCK && near(i, j => ter[j] === TER.ROCK && sl[j] > 0.9)) { n++; put(r.chance(0.4) ? 'boulder' : 'rocks', x + 0.5, z + 0.5, 0.6 + r.next() * 0.7); } }
    for (let t = 0, n = 0; t < 6000 && n < 26; t++) { const i = 2 * N + r.int(S - 4 * N), x = i % N, z = (i / N) | 0; if (x < 2 || x > N - 3 || this.has[i] || wd[i] < 2 || fd[i] < 1 || fd[i] > 2.6 || sl[i] > 0.6 || ter[i] === TER.ROCK || this.dep[i]) continue; const w = rd[i] > 1.9 && rd[i] < 4; if (!w && r.chance(0.75)) continue; n++; put(w ? r.pick(['log', 'log', 'stump']) : 'berry', x + 0.5, z + 0.5, 0.8 + r.next() * 0.4); }
    if (F.hedges) for (const q of this.au) for (const e of [-1, 1]) { const c = Math.cos(q.w), t = Math.sin(q.w); for (let a = -q.a; a <= q.a; a += 1.6) { if (hash2(a * 10 | 0, q.x | 0, this.s) < 0.3) continue; const x = q.x + a * c - e * (q.b + 1) * t, z = q.z + a * t + e * (q.b + 1) * c, i = this.idx(x, z); if (x > 3 && z > 3 && x < N - 3 && z < N - 3 && wd[i] > 2 && rd[i] > 1.6 && !this.has[i] && sl[i] < 0.7 && this.pe[(z | 0) * C + (x | 0)] > PAD / 2 + 1) put('hedge', x, z, 0.95 + 0.3 * r.next()); } }
  }
  // Editor: nach Formarbeiten Wasser, Ufer, Fels und Baeume der Umgebung anpassen
  refresh(x0, z0, x1, z1) {
    this.tiles(x0, z0, x1, z1); const { N, m, sl, ter, dep } = this; x0 = Math.max(0, x0 | 0); z0 = Math.max(0, z0 | 0); x1 = Math.min(N - 1, x1); z1 = Math.min(N - 1, z1);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x, t = ter[i], y = m[i], wet = t === TER.DEEP || t === TER.SHALLOW; if (y < DEEP_AT) ter[i] = TER.DEEP; else if (y < WET_AT) ter[i] = TER.SHALLOW; else if (wet) ter[i] = y < 0.05 ? TER.SAND : TER.GRASS; else if (sl[i] > 0.98 && !dep[i]) ter[i] = TER.ROCK; else if (t === TER.ROCK && !dep[i] && sl[i] < 0.6) ter[i] = TER.GRASS; else if (t === TER.SAND && y > 0.6) ter[i] = TER.GRASS; if (ter[i] === TER.DEEP || ter[i] === TER.SHALLOW) dep[i] = 0; }
    this.keep(t => { const i = this.idx(t.x, t.z); return ter[i] !== TER.DEEP && ter[i] !== TER.SHALLOW && sl[i] < 1.8; });
  }
  keep(f) { const T = this.trees; let n = 0; for (const t of T) if (f(t)) T[n++] = t; T.length = n; if (this.has) { this.has.fill(0); for (const t of T) this.has[this.idx(t.x, t.z)] = 1; } }
  dirt(L) { for (const q of L) this.disc(q[0], q[1], 0.95, i => { const t = this.ter[i]; if (t !== TER.DEEP && t !== TER.SHALLOW && !this.dep[i]) this.ter[i] = TER.DIRT; }); const B = new Set(); for (const q of L) this.disc(q[0], q[1], 1.6, i => B.add(i)); this.keep(t => !B.has(this.idx(t.x, t.z))); }
}
const r2 = v => Math.round(v * 100) / 100, sq = (a, b) => Math.cbrt(Math.sqrt(a ** 6 + b ** 6)); // abgerundetes Quadrat
function blur(a, N, r) { // Mittel ueber (2r+1)² Kacheln
  const t = new Float32Array(N * N), o = new Float32Array(N * N), k = 2 * r + 1; for (let z = 0; z < N; z++) { let s = 0; for (let x = -r; x < N; x++) { if (x + r < N) s += a[z * N + x + r]; if (x - r - 1 >= 0) s -= a[z * N + x - r - 1]; if (x >= 0) t[z * N + x] = s / k; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let z = -r; z < N; z++) { if (z + r < N) s += t[(z + r) * N + x]; if (z - r - 1 >= 0) s -= t[(z - r - 1) * N + x]; if (z >= 0) o[z * N + x] = s / k; } } return o;
}
// Lieferung der Weiler je Woche und ihre Namen
const AMOUNT = { wood: 12, stone: 8, cheese: 8, wheat: 6, iron: 2, ale: 3, meat: 8, hops: 4, apple: 8, pitch: 3, wax: 2, wool: 4 };
const NAMES = ['Kienried', 'Gerstmoos', 'Haferau', 'Immenried', 'Hopfegg', 'Lodenwang', 'Birkschwand', 'Ahornried', 'Tannreut', 'Eberwang', 'Moosbruck', 'Fohrenau', 'Krautschwand', 'Schlehenreut', 'Weidenbruck', 'Lärchegg', 'Dachsried', 'Finkenau', 'Holderwang', 'Mühlschwand', 'Rahmegg', 'Zwetschgenried', 'Hennenmoos', 'Unterkäs', 'Oberkäs', 'Pfannenreut', 'Schneckenegg', 'Kuhfluchten', 'Katzbruck', 'Rübenau', 'Sauerwang', 'Strohegg'];

// ---------- Vorlagen ----------
// Jede Vorlage beschreibt ihre Landschaft in Kartenanteilen; p(u, v) dreht und spiegelt sie in die Karte.
// y Grundhoehe, a Unruhe, rim Randberge, bands Anteil der Felsbaender, moor/woods Neigung zu Moor und Wald, brooks Zahl der Baeche
function layout(g, o) {
  const N = g.N, P = o.players, r = g.r, k = (o.turn ?? r.int(8)) & 7, j = a => (r.next() - 0.5) * 2 * a, R = 0.5 - 30 / N, d = 37 / N, n1 = P === 1, ph = (o.phase || 0) * TAU / P;
  const p = (u, v) => { if (k & 4) u = 1 - u; for (let i = k & 3; i > 0; i--) [u, v] = [1 - v, u]; return [u * N, v * N]; };
  const inv = (x, z) => { let u = x / N, v = z / N; for (let i = k & 3; i > 0; i--) [u, v] = [v, 1 - u]; return [k & 4 ? 1 - u : u, v]; };
  const at = (a, q) => p(0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q), far = a => 0.5 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) + 0.03;
  const ring = (a0, sx = 1, sz = 1) => Array.from({ length: P }, (_, i) => { const a = a0 + ph + i / P * TAU, c = Math.cos(a), s = Math.sin(a), q = R / (c ** 4 + s ** 4) ** 0.25; return p(0.5 + c * q * sx + j(2 / N), 0.5 + s * q * sz + j(2 / N)); });
  const mids = a0 => Array.from({ length: P }, (_, i) => a0 + ph + (i + 0.5) / P * TAU), ray = (a, q0, q1, bend) => [0, 0.3, 0.6, 1].map(t => at(a + bend * Math.sin(t * Math.PI), lerp(q0, q1, t)));
  const hill = (u, v, q, h) => { const [x, z] = p(u, v); return { x, z, r: q, h }; }, lake = (u, v, q) => { const [x, z] = p(u, v); return [x, z, q]; };
  const T = {
    tal() {
      const two = P < 3, S = n1 ? [p(0.38, 0.42)] : two ? [p(0.2, 0.41), p(0.8, 0.59)] : ring(P === 3 ? 0.55 : Math.PI / P, 1, 0.92);
      return { S, y: 0.95, a: 1.5, woods: 1.05, bands: 0.22, moor: 0.1, brooks: 2,
        ridges: [{ pts: [p(-0.1, 0.03), p(0.2, -0.03), p(0.47, 0.06), p(0.8, -0.01), p(1.1, 0.04)], w: N * 0.17, h: 12 }, { pts: [p(-0.1, 0.99), p(0.2, 1.03), p(0.53, 0.94), p(0.8, 1.01), p(1.1, 0.96)], w: N * 0.17, h: 12 }, { pts: [p(0.43, 0.04), p(0.46, 0.2), p(0.485, two ? 0.35 : 0.3)], w: 15, h: 8, pass: [0.5] }, { pts: [p(0.57, 0.96), p(0.54, 0.8), p(0.515, two ? 0.65 : 0.7)], w: 15, h: 8, pass: [0.5] }],
        rivers: [two ? { pts: [p(-0.04, 0.41 + d * 0.9), p(0.18, 0.41 + d), p(0.35, 0.4 + d * 0.9), p(0.5, 0.5), p(0.65, 0.6 - d * 0.9), p(0.82, 0.59 - d), p(1.04, 0.59 - d * 0.9)], w: 3, fords: [0.24, 0.5, 0.76], wob: 9, fq: 0.034 } : { pts: [p(-0.04, 0.52), p(0.18, 0.46), p(0.4, 0.54), p(0.6, 0.46), p(0.82, 0.54), p(1.04, 0.49)], w: 3.2, fords: [0.16, 0.5, 0.84], wob: 9, fq: 0.034 }] };
    },
    fluss() {
      const S = n1 ? [p(0.4, 0.27)] : P === 2 ? [p(0.29, 0.23), p(0.71, 0.77)] : ring(P === 3 ? 0.52 : Math.PI / P); return { S, y: 1.1, a: 1.9, woods: 1, bands: 0.28, moor: 0.16, brooks: 3, hills: [hill(0.93, 0.1, 24, 6), hill(0.07, 0.9, 24, 6)],
        rivers: [{ pts: P < 3 ? [p(-0.04, 0.64), p(0.13, 0.62), p(0.3, 0.52), p(0.42, 0.44), p(0.58, 0.56), p(0.7, 0.48), p(0.87, 0.38), p(1.04, 0.36)] : [p(-0.04, 0.44), p(0.15, 0.47), p(0.32, 0.56), p(0.5, 0.5), p(0.68, 0.44), p(0.85, 0.53), p(1.04, 0.56)], w: 5.4, fords: P < 3 ? [0.2, 0.5, 0.8] : [0.1, 0.36, 0.64, 0.9], wob: 10, fq: 0.026 }] };
    },
    see() {
      const S = n1 ? [p(0.24, 0.4)] : P === 2 ? [p(0.2, 0.46), p(0.8, 0.54)] : ring(P === 4 ? Math.PI / 4 : 0.3), q = N * (P < 3 ? 0.105 : 0.15); return { S, y: 1.2, a: 1.9, woods: 1.1, bands: 0.3, moor: 0.14, brooks: 3, rim: 2.5, lakes: [{ pts: P < 3 ? [lake(0.52, 0.31, q * 0.85), lake(0.47, 0.5, q), lake(0.52, 0.69, q * 0.9)] : [lake(0.43, 0.46, q), lake(0.57, 0.54, q)] }], isles: P < 3 ? [] : [[...p(0.5, 0.5), N * 0.05]] };
    },
    gebirge() {
      const a0 = n1 ? 2.4 : P === 2 ? 0.32 : Math.PI / P, M = n1 ? [0.5, 3.6] : mids(a0), S = n1 ? [p(0.42, 0.52)] : ring(a0); return { S, y: 1.3, a: 2.3, woods: 1.15, bands: 0.45, moor: 0, brooks: 1, rim: 7,
        ridges: P === 2 ? [{ pts: [at(M[0], 0.8), at(M[0] + 0.1, 0.36), at(M[0] + 0.5, 0.1), at(M[1] + 0.5, 0.1), at(M[1] + 0.1, 0.36), at(M[1], 0.8)], w: N * 0.125, h: 12, pass: [0.27, 0.73] }] : M.map((w, i) => ({ pts: ray(w, 0.13, 0.78, i % 2 ? 0.16 : -0.16), w: Math.min(24, N * 0.12), h: 12.5, pass: [0.36] })), lakes: P > 2 ? [{ pts: [lake(0.5, 0.5, N * 0.045)] }] : [] };
    },
    kueste() {
      const row = P < 4 ? P : Math.ceil(P / 2), v0 = P < 4 ? 0.42 : 0.62, S = n1 ? [p(0.45, 0.42)] : Array.from({ length: P }, (_, i) => { const f = i < row, n = f ? row : P - row, q = f ? i : i - row, w = 0.5 - 28 / N; return p(n === 1 ? 0.5 : 0.5 - w + 2 * w * q / (n - 1), f ? v0 - (row === 3 && q === 1 ? 0.1 : 0) + j(0.01) : 0.19); }), s = g.s + 301, w0 = v0 + 34 / N;
      const line = u => w0 + 7 / N + (0.05 * gn(u * 3.1, 0.7, s) + 0.02 * gn(u * 9, 2.7, s)) * 1.6 + (n1 ? 0.3 * smooth(0.12, 0.44, Math.abs(u - 0.45)) : 0); return { S, y: 1.2, a: 1.9, woods: 1.05, bands: 0.32, moor: 0.12, brooks: 2, hills: P < 4 ? [hill(0.15, 0.03, 28, 6), hill(0.5, 0, 30, 7), hill(0.85, 0.04, 28, 6)] : [hill(0.5, 0.4, 20, 4)],
        coast: (x, z) => { const [u, v] = inv(x, z); return (line(u) - v) * N * 0.9 + 2.5 * gn(x * 0.09, z * 0.09, s + 5); }, isles: [[...p(0.2 + r.next() * 0.2, Math.min(0.94, w0 + 0.2)), 8], [...p(0.62 + r.next() * 0.2, Math.min(0.93, w0 + 0.17)), 6]], rivers: P > 1 ? [{ pts: [p(P === 3 ? 0.35 : 0.5, -0.03), p(0.47, 0.2), p(P === 3 ? 0.34 : 0.53, 0.42), p(P === 3 ? 0.36 : 0.5, w0 + 0.12)], w: 2.4, fords: [0.3, 0.66], wob: 9, fq: 0.045 }] : [] };
    },
    moor() { const S = n1 ? [p(0.46, 0.5)] : ring(P === 2 ? 0.6 : Math.PI / P), L = []; for (let t = 0; t < 60 && L.length < 5 + N / 32; t++) { const x = 14 + r.next() * (N - 28), z = 14 + r.next() * (N - 28), q = 2.6 + r.next() ** 2 * 6; if (S.every(s => sq(s[0] - x, s[1] - z) > 32 + q) && L.every(l => len(l.pts[0][0] - x, l.pts[0][1] - z) > 20)) L.push({ pts: [[x, z, q], [x + j(5), z + j(5), q * 0.7]], deep: 1.7 }); } return { S, y: 0.72, a: 0.85, woods: 0.62, bands: 0, face: 0.62, moor: 0.62, brooks: 2, lakes: L, hills: [hill(0.08, 0.1, 20, 3.4), hill(0.92, 0.88, 20, 3.4)] }; },
    hochebene() {
      const a0 = P === 2 ? 0.25 : Math.PI / P, S = n1 ? [p(0.5, 0.48)] : ring(a0), q = N * 0.118, w = a0 + Math.PI / 2, dir = (a, m = [0.5, 0.5]) => { const c = p(m[0], m[1]), e = p(m[0] + Math.cos(a) * 0.1, m[1] + Math.sin(a) * 0.1); return [...c, Math.atan2(e[1] - c[1], e[0] - c[0])]; }, c = u => [0.5 + Math.cos(w) * u, 0.5 + Math.sin(w) * u];
      return { S, y: 1.1, a: 1.7, woods: 1, bands: 0.3, moor: 0.1, brooks: 3, hills: n1 ? [hill(0.08, 0.1, 24, 7), hill(0.92, 0.88, 26, 7)] : [],
        plats: [n1 ? { pts: [[...S[0], 35]], h: 5, ramps: [dir(0.5, [0.5, 0.48]), dir(2.4, [0.5, 0.48]), dir(4.4, [0.5, 0.48])] } : P === 2 ? { pts: [lake(...c(-0.2), q), lake(...c(0.02), q * 0.85), lake(...c(0.22), q * 0.95)], h: 4.8, ramps: [dir(w), dir(w + Math.PI), dir(a0, c(-0.12)), dir(a0 + Math.PI, c(0.14))] } : { pts: [lake(0.455, 0.465, q * 1.25), lake(0.555, 0.545, q * 1.1)], h: 5.2, ramps: mids(a0).map(a => dir(a)) }] };
    },
    furt() {
      const a0 = n1 ? 3.9 : P === 2 ? 0.75 : Math.PI / P + 0.2, S = n1 ? [p(0.36, 0.36)] : ring(a0), M = mids(a0); return { S, y: 1.5, a: 1.8, woods: 1, bands: 0.3, moor: 0.06, brooks: 1,
        rivers: P < 3 ? [{ pts: [p(1.03, -0.03), p(0.8, 0.22), p(0.6, 0.36), p(0.44, 0.6), p(0.24, 0.8), p(-0.03, 1.03)], w: 3.1, fords: [0.2, 0.5, 0.8], bluff: 2, wob: 10, fq: 0.035 }, { pts: [p(1.03, 0.62), p(0.86, 0.5), p(0.72, 0.34), p(0.63, 0.34)], w: 2.2, fords: [0.4], bluff: 1.2, wob: 6, fq: 0.05 }] : M.filter((a, i) => P < 6 || i % 2 === 0).map((a, i) => ({ pts: ray(a, 0.03, far(a), i % 2 ? 0.14 : -0.14), w: 2.8, fords: [0.55], bluff: 2, wob: 8, fq: 0.04 })), lakes: P > 2 ? [{ pts: [lake(0.5, 0.5, 8)], deep: 0.72 }] : [] };
    },
    wald() { const S = n1 ? [p(0.44, 0.52)] : ring(P === 2 ? 0.7 : Math.PI / P), L = []; for (let i = 0; i < N / 22; i++) L.push({ ...hill(0.06 + r.next() * 0.88, 0.06 + r.next() * 0.88, 13 + r.next() * 9, 2.5 + r.next() * 3) }); return { S, y: 1.2, a: 2, woods: 2.7, bands: 0.26, moor: 0.1, brooks: 2, hills: L, rivers: [{ pts: [p(-0.04, 0.3), p(0.25, 0.42), p(0.5, 0.5), p(0.7, 0.62), p(1.04, 0.7)], w: 1.7, fords: [0.15, 0.4, 0.62, 0.88], wob: 8, fq: 0.05 }] }; },
    flach() { const S = n1 ? [p(0.47, 0.45)] : ring(P === 2 ? 0.45 : Math.PI / P); return { S, y: 0.9, a: 0.85, woods: 0.72, bands: 0, face: 0.45, moor: 0.14, brooks: 3, hedges: 1, rivers: [{ pts: [p(-0.04, 0.62), p(0.2, 0.55), p(0.4, 0.57), p(0.55, 0.48), p(0.75, 0.45), p(1.04, 0.36)], w: 2.3, fords: [0.12, 0.34, 0.52, 0.7, 0.9], wob: 9, fq: 0.045 }] }; },
  };
  return T[o.template]();
}

// ---------- Handgriffe ----------
const RAMPS = (g, x, z) => { const L = g.starts.map(s => [len(s.x - x, s.z - z), Math.atan2(s.z - z, s.x - x)]).filter(q => q[0] > 12).sort((a, b) => a[0] - b[0]).map(q => q[1]); const a = L[0] ?? hash2(x | 0, z | 0, g.s) * TAU, b = L.find(w => Math.cos(w - a) < 0.3) ?? a + Math.PI; return [a, b]; };
const line = (g, q, wob, R) => g.around(spline(q.pts, q.wob ?? wob, g.s + 57, q.fq ?? 0.03), R);
const SHAPE = { // veraendern die Hoehen; liefern den betroffenen Bereich [x0, z0, x1, z1]
  hill: (g, q) => { g.hill(q.x, q.z, q.r ?? 14, q.h ?? 5); return box(q, 1.4); },
  pit: (g, q) => { g.hill(q.x, q.z, q.r ?? 10, -Math.abs(q.h ?? 3)); return box(q, 1.4); },
  plateau: (g, q) => { const P = q.pts || [[q.x, q.z, q.r ?? 16]]; g.plateau(P, q.h ?? 4.5, q.ramps ?? RAMPS(g, P[0][0], P[0][1])); return q.pts ? span(P, 40) : box(q, 1.3, 20); },
  flat: (g, q) => { const w = g.wd; g.wd = null; g.level(q.x, q.z, q.r ?? 10, 7, q.y ?? Math.max(0.5, g.median(q.x, q.z, (q.r ?? 10) * 0.8)), true, 0.08); g.wd = w; return box(q, 1, 12); },
  ridge: (g, q) => { g.ridge(q.pts, q.w ?? 14, q.h ?? 9, q.pass || [], q.wob); return span(q.pts, (q.w ?? 14) * 1.4 + 6); },
  river: (g, q) => { g.river({ ...q, L: line(g, q, 1.5, 24.5 + (q.w ?? 3) + 4) }); return span(q.pts, 60); },
  lake: (g, q) => { g.lake(q); return q.pts ? span(q.pts, 60) : box(q, 1.5, 38); },
};
const box = (q, f, a = 0) => { const r = (q.r ?? 14) * f + a + 2; return [q.x - r, q.z - r, q.x + r, q.z + r]; }, span = (P, a) => [Math.min(...P.map(q => q[0])) - a, Math.min(...P.map(q => q[1])) - a, Math.max(...P.map(q => q[0])) + a, Math.max(...P.map(q => q[1])) + a];
const kindOf = (T, k) => typeof k === 'string' ? T[k] ?? T[k.toUpperCase()] : k, kindsOf = k => k == null ? null : [].concat(k).map(q => typeof q === 'string' ? TREES.indexOf(q) : q).filter(q => q >= 0);
const SURF = { // faerben den Boden und setzen Dinge
  // Gemalte Kreise aus Wasser haben senkrechte Kanten. Das hier macht eine Böschung daraus; die Kachelarten bleiben
  glatt: (g, q) => { const C = g.C, r = q.r ?? 10, nah = new Uint8Array(C * C); for (const [x, z] of q.pts) g.each(x - r, z - r, x + r, z + r, (X, Z, o) => { if (len(X - x, Z - z) <= r && X > 0 && Z > 0 && X < C - 1 && Z < C - 1) nah[o] = 1; }); for (let k = 0; k < (q.n ?? 2); k++) { const a = g.h.slice(); for (let o = 0; o < C * C; o++) if (nah[o]) g.h[o] = (a[o] * 4 + (a[o - 1] + a[o + 1] + a[o - C] + a[o + C]) * 2 + a[o - C - 1] + a[o - C + 1] + a[o + C - 1] + a[o + C + 1]) / 16; } },
  ter: (g, q) => { const t = kindOf(TER, q.k) ?? 0, deep = t === TER.DEEP, wet = deep || t === TER.SHALLOW, C = g.C, s = g.s + 211; g.disc(q.x, q.z, (q.r ?? 5) * 1.2, (i, d, X, Z) => { if (d > (q.r ?? 5) * (1 + 0.3 * gn(X * 0.2, Z * 0.2, s))) return; const O = [Z * C + X, Z * C + X + 1, (Z + 1) * C + X, (Z + 1) * C + X + 1]; if (wet) for (const o of O) g.h[o] = Math.min(g.h[o], deep ? -1.3 : -0.55); else if (g.ter[i] === TER.DEEP || g.ter[i] === TER.SHALLOW) for (const o of O) g.h[o] = Math.max(g.h[o], 0.1); g.ter[i] = t; if (wet) g.dep[i] = 0; }); if (wet) { g.keep(t => { const i = g.idx(t.x, t.z); return g.ter[i] !== TER.DEEP && g.ter[i] !== TER.SHALLOW; }); return box(q, 1.3, 2); } },
  dep: (g, q) => { const k = kindOf(DEP, q.k) || DEP.STONE, d = g.deposit(k, q.x, q.z, q.r ?? 5, undefined, 0); g.disc(q.x, q.z, d.r * 1.5, (i, e, X, Z) => { if (g.inDep(d, X + 0.5, Z + 0.5) < 1 && g.ter[i] !== TER.DEEP && g.ter[i] !== TER.SHALLOW) { g.dep[i] = k; g.ter[i] = k === DEP.PITCH ? TER.MARSH : TER.ROCK; } }); g.keep(t => !g.dep[g.idx(t.x, t.z)]); return box({ ...q, r: q.r ?? 5 }, 1.3, 9); },
  forest: (g, q) => { g.grove(q.x, q.z, q.r ?? 9, kindsOf(q.k), q.d ?? 0.75); },
  clear: (g, q) => { const r = q.r ?? 8; g.keep(t => len(t.x - q.x, t.z - q.z) > r); g.props.splice(0, g.props.length, ...g.props.filter(t => len(t.x - q.x, t.z - q.z) > r)); g.disc(q.x, q.z, r, i => { if (g.ter[i] === TER.FOREST) g.ter[i] = TER.GRASS; }); if (q.dep) for (let j = g.deps.length - 1; j >= 0; j--) { const d = g.deps[j]; if (len(d.x - q.x, d.z - q.z) > r + d.r) continue; g.deps.splice(j, 1); g.disc(d.x, d.z, d.r * 1.5 + 1, i => { if (!g.dep[i]) return; g.dep[i] = 0; if (g.ter[i] === TER.ROCK || g.ter[i] === TER.MARSH) g.ter[i] = TER.GRASS; }); } },
  start: (g, q) => { g.starts[q.i ?? g.starts.length] = { x: q.x, z: q.z }; g.startPad(q); return box({ ...q, r: 34 }, 1, 6); },
  site: (g, q) => { g.level(q.x, q.z, 4.8, 6, Math.max(0.5, g.median(q.x, q.z, 5)), true, 0.05); g.sites.push({ x: q.x, z: q.z, good: q.good || 'wood', n: q.n || AMOUNT[q.good] || 8, name: q.name || NAMES[(q.x * 7 + q.z * 13 | 0) % NAMES.length] }); return box({ ...q, r: 11 }, 1, 4); },
  camp: (g, q) => { g.level(q.x, q.z, 3.6, 5, Math.max(0.5, g.median(q.x, q.z, 4)), true, 0.05); g.camps.push({ x: q.x, z: q.z }); return box({ ...q, r: 9 }, 1, 4); },
  herd: (g, q) => { g.herds.push({ x: q.x, z: q.z, n: q.n || 6 }); }, pack: (g, q) => { g.packs.push({ x: q.x, z: q.z, n: q.n || 3 }); },
  gate: (g, q) => { g.level(q.x, q.z, 3.2, 7, Math.max(0.4, g.median(q.x, q.z, 4)), true); g.gates.push({ x: q.x, z: q.z }); return box({ ...q, r: 11 }, 1, 4); },
  road: (g, q) => { const L = spline(q.pts, q.wob ?? 0.8, g.s + 59); g.road(L, true); return [...span(q.pts, 8), () => g.dirt(L)]; },
  prop: (g, q) => { g.props.push({ k: q.k, x: q.x, z: q.z, r: q.r ?? 0, s: q.s ?? 1 }); },
};
// Editor: Handgriffe sofort auf eine fertige Karte anwenden
export function applyOps(map, ops) {
  const g = Land.of(map); g.pads(); g.has = new Uint8Array(g.S); for (const t of g.trees) g.has[g.idx(t.x, t.z)] = 1; g.wd = g.dist(i => g.ter[i] === TER.DEEP || g.ter[i] === TER.SHALLOW);
  for (const q of ops) { const wd = g.wd; if (SHAPE[q.op]) g.wd = null; const a = (SHAPE[q.op] || SURF[q.op])?.(g, q); g.wd = wd; if (a) { g.refresh(...a.slice(0, 4)); if (a[4]) a[4](); } if (q.op === 'start') g.pads(); } return map;
}

// ---------- Erzeugen ----------
const minSize = n => MIN_N[clamp(n, 0, 8)];
export { minSize };
function options(o) {
  const P = clamp(Math.round(o.players ?? 2), 1, 8), ops = o.ops || [], hand = ops.some(q => q.op === 'start'), size = clamp(Math.round(o.size || 160), hand ? 64 : minSize(P), 256), rich = clamp(o.rich ?? 0.5, 0, 1), wild = clamp(o.wild ?? 0.5, 0, 1);
  return { kahl: !!o.kahl, /* fertige Burg ohne Wirtschaft: keine Vorkommen und Auen nachlegen */ maxTrees: o.maxTrees || MAX_TREES, name: o.name || TEMPLATES[o.template]?.n || 'Unbenanntes Land', size, seed: typeof o.seed === 'string' ? hashStr(o.seed) : (o.seed ?? 1) >>> 0, template: TEMPLATES[o.template] ? o.template : 'tal', players: P, season: o.season, rich, wild, woods: clamp(o.woods ?? 0.5, 0, 1), sites: o.sites ?? Math.round(1 + size / 80 + P * 0.4), camps: o.camps ?? Math.round(wild * 2.4), ops, only: !!o.only, turn: o.turn, phase: o.phase, drop: o.drop || [], mound: o.mound || 0, fieldSculpt: o.fieldSculpt || null };
}
export function generate(opt = {}) {
  const o = options(opt), g = new Land(o.size, o.seed), N = g.N, of = k => o.ops.filter(q => q.op === k), has = k => o.ops.some(q => q.op === k), F = g.F = layout(g, o); for (const k of o.drop) delete F[k]; g.mound = o.mound; g.maxTrees = o.maxTrees;
  g.wegnetz = opt.wegnetz; // Auch eine Nachbesserung der Karte ruft network() erneut auf.
  // 1. Wer sitzt wo? Von Hand Gesetztes geht vor
  const S = o.only && has('start') ? [] : F.S; of('start').forEach((q, i) => { S[q.i ?? i] = [q.x, q.z]; }); g.starts = (has('start') ? S : spread(S)).filter(Boolean).slice(0, 8).map(([x, z]) => ({ x: clamp(Math.round(x), 26, N - 26), z: clamp(Math.round(z), 26, N - 26) })); g.pads();
  g.gates = of('gate').map(q => ({ x: q.x, z: q.z })); g.sites = of('site').map(q => ({ x: q.x, z: q.z, good: q.good, n: q.n, name: q.name })); g.camps = of('camp').map(q => ({ x: q.x, z: q.z })); g.herds = of('herd').map(q => ({ x: q.x, z: q.z, n: q.n || 6 })); g.packs = of('pack').map(q => ({ x: q.x, z: q.z, n: q.n || 3 }));
  // 2. Relief: Grundform, Ruecken, Kuppen, Tafeln, dann Regen und Felsbaender
  g.base(F); const wet = [], early = [], late = []; for (const q of o.ops) if (SHAPE[q.op]) { const P = q.pts || [[q.x, q.z]], rad = q.r ?? q.w ?? 10, hit = wet.some(w => w.some(a => P.some(b => len(a[0] - b[0], a[1] - b[1]) < rad + 14))); if (['hill', 'ridge', 'plateau'].includes(q.op) && !hit) early.push(q); else late.push(q); if (q.op === 'river' || q.op === 'lake') wet.push(q.pts ? spline(q.pts) : [[q.x, q.z]]); }
  for (const q of F.ridges || []) g.ridge(q.pts, q.w, q.h, q.pass || []); for (const q of F.hills || []) g.hill(q.x, q.z, q.r, q.h); for (const q of early) if (q.op !== 'plateau') SHAPE[q.op](g, q);
  g.erode(N * N * 0.7 | 0); for (const q of F.plats || []) g.plateau(q.pts, q.h, q.ramps); for (const q of early) if (q.op === 'plateau') SHAPE[q.op](g, q); g.bands(F.bands); g.relax();
  // 3. Wasser
  if (F.coast) g.shore(F.coast); if (!has('lake')) for (const q of F.lakes || []) g.lake(q); if (!has('river')) { const L = (F.rivers || []).map(q => ({ ...q, L: line(g, q, 1.5, 25 + q.w + 4) })); L.forEach(q => g.vale(q)); L.forEach(q => g.bed(q)); } for (const q of F.isles || []) g.isle(...q); for (const q of late) SHAPE[q.op](g, q); g.water(); if (F.brooks) g.brooks(F.brooks, 31);
  // 4. Bauplaetze, Vorkommen, Au
  g.water(); for (const s of g.starts) g.startPad(s); g.water(); for (const q of g.gates) g.level(q.x, q.z, 3.2, 7, Math.max(0.4, g.median(q.x, q.z, 4)), true); for (const q of g.sites) g.level(q.x, q.z, 4.8, 6, Math.max(0.5, g.median(q.x, q.z, 5)), true, 0.05); for (const q of g.camps) g.level(q.x, q.z, 3.6, 5, Math.max(0.5, g.median(q.x, q.z, 4)), true, 0.05);
  g.lock = 1; for (const [L, r] of [[g.gates, 2.8], [g.sites, 5.3], [g.camps, 3.9]]) for (const q of L) g.guard(q, r); g.water();
  for (const q of of('dep')) g.deposit(kindOf(DEP, q.k) || DEP.STONE, q.x, q.z, q.r ?? 5);
  const near = (L, s, f = () => true) => L.some(q => f(q) && len(q.x - s.x, q.z - s.z) < REACH - 2); for (const k of ['au', DEP.STONE, DEP.IRON, DEP.PITCH]) for (const s of g.starts) if (k === 'au' || !near(g.deps, s, q => q.k === k)) g.provide(s, k, o.rich);
  for (const s of g.starts) { let wet = 0; g.disc(s.x, s.z, 42, i => { if (g.ter[i] === TER.DEEP || g.ter[i] === TER.SHALLOW) wet++; }); if (wet < 14 && !near(g.ponds, s)) g.provide(s, 'water'); } g.tiles();
  if (!has('gate')) g.autoGates(clamp((N > 150 ? 3 : 2) + (g.starts.length > 3 ? 1 : 0), 2, 4)); if (!o.only) { g.autoSites(Math.max(0, o.sites - g.sites.length)); g.autoCamps(Math.max(0, o.camps - g.camps.length)); extra(g, o); }
  // 5. Wege, Boden, Wald, Leben; danach pruefen und nachbessern
  g.handRoads = of('road').map(q => g.road(spline(q.pts, q.wob ?? 0.8, g.s + 59), true)); g.water(); g.network(); const wildOps = [g.herds, g.packs].map(L => [...L]);
  const finish = () => { g.ground(F, o.dry ?? 0); g.forest(F, o.woods); g.props = []; for (const s of g.starts) for (let t = 0, n = g.treesNear(s, 43); t < 6 && n < 175 + 80 * o.woods; t++) { const q = g.seek(s, 28, 42, [6, 5, 4, 3, 3, 3][t], (x, z, d) => -Math.abs(d - 33) * 0.15 - 2 * (g.wood[g.idx(x, z)] || 0) - Math.max(0, d + 6 - g.other(x, z, s)) * 0.3 - g.trees.reduce((a, q) => a + (Math.abs(q.x - x) < 7 && Math.abs(q.z - z) < 7 ? 0.06 : 0), 0) + g.r.next(), t < 2 ? 1.5 : 0); if (!q) break; n += g.grove(q.x, q.z, t < 2 ? 9 : 7, null, 0.8); } g.trades(); [g.herds, g.packs] = wildOps.map(L => [...L]); g.wildlife(o.wild, o.only); g.scatter(F); for (const q of o.ops) if (['ter', 'forest', 'clear', 'prop', 'glatt'].includes(q.op)) SURF[q.op](g, q); g.tiles(); };
  finish(); for (let t = 1; t < 6; t++) { const L = inspect(g); if (!L.length || !mend(g, L, t, o)) break; g.water(); finish(); }
  const f = L => L.map(q => { const c = { ...q }; delete c.d; delete c.w; c.x = r2(c.x); c.z = r2(c.z); return c; }), map = { v: 1, name: o.name, N, seed: o.seed, h: g.h, ter: g.ter, dep: g.dep, trees: g.trees, starts: g.starts.map(q => ({ x: q.x, z: q.z })), sites: f(g.sites), herds: f(g.herds), packs: f(g.packs), camps: f(g.camps), gates: f(g.gates), props: g.props }; if (o.season !== undefined) map.season = o.season; if (o.fieldSculpt) sculptFieldMap(map, o.fieldSculpt); return map;
}
// Reihenfolge der Starts: jeder naechste moeglichst weit weg von allen vorigen
function spread(S) { const L = S.filter(Boolean), out = L.splice(0, 1); while (L.length) { const v = L.map(q => Math.min(...out.map(p => len(p[0] - q[0], p[1] - q[1])))); out.push(L.splice(v.indexOf(Math.max(...v)), 1)[0]); } return out; }
// zusaetzliche Vorkommen im umkaempften Land zwischen den Burgen
function extra(g, o) { const S = g.starts, n = Math.round((0.4 + o.rich * 2.2) * (g.N / 160) ** 2 + (S.length - 1) * 0.3), L = [DEP.IRON, DEP.STONE, DEP.IRON, DEP.PITCH, DEP.STONE, DEP.IRON]; g.choose(n, 5, 5, (x, z) => { const d = g.near1(x, z), [a, b] = g.range(x, z, 7); return len(x - d.x, z - d.z) > 46 && b - a < 6; }, (x, z) => { const D = S.map(s => len(s.x - x, s.z - z)).sort((a, b) => a - b), [a, b] = g.range(x, z, 9); return -(D.length > 1 ? Math.abs(D[0] - D[1]) * 0.05 : 0) + Math.min(5, b - a) * 0.4 + g.r.next(); }, 30).forEach((q, i) => { const k = L[i % L.length]; g.deposit(k, q.x, q.z, (k === DEP.STONE ? 5.6 : 4.8) * (0.85 + 0.3 * o.rich)); }); g.water(); }
// Maengel beheben; true, wenn etwas geaendert wurde
function mend(g, L, t, o) {
  let n = 0; for (const q of L) { const s = g.starts[q.i]; switch (q.k) { case 'pad': g.startPad(s); n++; break; case 'au': case DEP.STONE: case DEP.IRON: case DEP.PITCH: if (!o.kahl && g.provide(s, q.k, o.rich * 0.5, t * 2)) n++; break; case 'wasser': if (g.provide(s, 'water')) n++; break; case 'weiler': case 'lager': { const A = q.k === 'lager' ? g.camps : g.sites, a = A[q.i]; if (t < 2) { g.lock = 0; g.level(a.x, a.z, q.k === 'lager' ? 3.6 : 4.8, 6, Math.max(0.5, g.median(a.x, a.z, 5)), true, 0.05); g.lock = 1; n++; } else if (!a.hand) { A.splice(q.i, 1); g.water(); g.network(); return true; } break; } case 'weg': g.water(); g.network(); return true; } } return n > 0;
}

// ---------- Pruefen ----------
// Lage jedes Starts: Fusswege in Kacheln zu Stein, Eisen, Pech, Wasser und zum naechsten Nachbarn, dazu Baeume und Au-Kacheln in Reichweite
export function rate(map) {
  const g = Land.of(map), c = g.walk(), { N, S, ter, dep } = g, open = Float32Array.from(c, v => (v < 0 ? v : 1)); return g.starts.map((s, k) => {
    const { D } = g.flow([g.idx(s.x, s.z)], open), to = f => { let b = 1e9; for (let i = 0; i < S; i++) if (D[i] < b && f(i)) b = D[i]; return b > 1e8 ? Infinity : Math.round(b); }, wet = i => ter[i] === TER.SHALLOW || ter[i] === TER.DEEP; let au = 0; g.disc(s.x, s.z, REACH, i => { if (ter[i] === TER.MEADOW) au++; });
    return { stein: to(i => dep[i] === DEP.STONE), eisen: to(i => dep[i] === DEP.IRON), pech: to(i => dep[i] === DEP.PITCH), wasser: to(i => ter[i] === TER.SHALLOW || [i - 1, i + 1, i - N, i + N].some(j => wet(j))), nachbar: Math.min(...g.starts.map((q, j) => (j === k ? Infinity : Math.round(D[g.idx(q.x, q.z)])))), baeume: g.treesNear(s), au };
  });
}
// Liste der Maengel als deutsche Saetze, leer = alles in Ordnung
export const checkMap = map => { if (!map || !map.N || map.h?.length !== (map.N + 1) ** 2 || map.ter?.length !== map.N ** 2 || map.dep?.length !== map.N ** 2) return ['Die Kartendaten sind unvollständig.']; return inspect(Land.of(map)).map(q => q.t); };
function inspect(g) {
  const { N, S, C, ter, dep, sl, h } = g, L = [], bad = (k, i, t) => { L.push({ k, i, t }); }, D = g.starts, say = i => `Start ${i + 1}`; for (let i = 0; i < h.length; i++) if (!Number.isFinite(h[i])) { bad('form', 0, 'Das Gelände hat Löcher (ungültige Höhen).'); return L; }
  if (!D.length) { bad('start', 0, 'Es fehlt ein Startplatz.'); return L; } if (!g.gates.length) bad('tor', 0, 'Es fehlt ein Tor am Kartenrand, durch das Händler kommen.');
  const cost = g.walk(), R = g.flood(g.idx(D[0].x, D[0].z), cost), sum = f => { const A = new Int32Array(C * C); for (let z = 0; z < N; z++) { let s = 0; for (let x = 0; x < N; x++) { s += f(z * N + x, x, z) ? 1 : 0; A[(z + 1) * C + x + 1] = A[z * C + x + 1] + s; } } return A; }, cnt = (A, x, z, w, d) => A[(z + d) * C + x + w] - A[z * C + x + w] - A[(z + d) * C + x] + A[z * C + x];
  const wet = i => ter[i] === TER.DEEP || ter[i] === TER.SHALLOW, no = sum((i, x, z) => wet(i) || ter[i] === TER.MARSH || cost[i] < 0 || x < 3 || z < 3 || x >= N - 3 || z >= N - 3), noP = sum((i, x, z) => wet(i) || cost[i] < 0 || x < 3 || z < 3 || x >= N - 3 || z >= N - 3), au = sum(i => ter[i] === TER.MEADOW), dp = [0, 1, 2, 3].map(k => k ? sum(i => dep[i] === k) : null);
  const span = (x, z, w, d) => { let a = 1e9, b = -1e9; for (let Z = z; Z <= z + d; Z++) for (let X = x; X <= x + w; X++) { const y = h[Z * C + X]; if (y < a) a = y; if (y > b) b = y; } return b - a; };
  // wie viele Grundstuecke w x d passen in Reichweite nebeneinander?
  const plots = (s, w, d, A, share, B, max) => { const used = new Uint8Array(S); let n = 0; for (let z = Math.max(0, s.z - REACH | 0); z < Math.min(N - d, s.z + REACH) && n < max; z++) for (let x = Math.max(0, s.x - REACH | 0); x < Math.min(N - w, s.x + REACH) && n < max; x++) { if (cnt(A, x, z, w, d) < w * d * share || cnt(B, x, z, w, d) || len(x + w / 2 - s.x, z + d / 2 - s.z) > REACH || span(x, z, w, d) > BUILD_SLOPE) continue; let ok = true; for (let Z = z; Z < z + d && ok; Z++) for (let X = x; X < x + w; X++) if (used[Z * N + X]) { ok = false; break; } if (!ok || ![z * N + x - 1, z * N + x + w, (z + d) * N + x, (z - 1) * N + x].some(i => R[i])) continue; for (let Z = z; Z < z + d; Z++) for (let X = x; X < x + w; X++) used[Z * N + X] = 1; n++; } return n; };
  D.forEach((s, i) => {
    const x = Math.round(s.x) - PAD / 2, z = Math.round(s.z) - PAD / 2; if (x < 3 || z < 3 || x + PAD > N - 3 || z + PAD > N - 3) bad('pad', i, `${say(i)}: liegt zu nah am Kartenrand.`); else { let q = 0; for (let Z = z; Z < z + PAD; Z++) for (let X = x; X < x + PAD; X++) { const k = Z * N + X; if (wet(k) || ter[k] === TER.MARSH || dep[k] || sl[k] > 0.6) q++; } const e = span(x, z, PAD, PAD); if (q || e > BUILD_SLOPE) bad('pad', i, `${say(i)}: Die Baufläche von ${PAD}×${PAD} Kacheln ist nicht eben (${q ? q + ' Kacheln mit Wasser, Moor, Fels oder Steilhang' : e.toFixed(1).replace('.', ',') + ' Höhenunterschied'}).`); }
    if (i && !R[g.idx(s.x, s.z)]) bad('weg', i, `Von Start 1 führt kein Fußweg zu Start ${i + 1}.`);
    if (plots(s, 5, 5, dp[1], 0.4, no, 2) < 2) bad(DEP.STONE, i, `${say(i)}: Im Umkreis von ${REACH} Kacheln fehlt Stein (Platz für zwei Steinbrüche).`); if (!plots(s, 4, 4, dp[2], 0.4, no, 1)) bad(DEP.IRON, i, `${say(i)}: Im Umkreis von ${REACH} Kacheln fehlt Eisen.`); if (!plots(s, 4, 4, dp[3], 0.4, noP, 1)) bad(DEP.PITCH, i, `${say(i)}: Im Umkreis von ${REACH} Kacheln fehlt Pech.`);
    const f = plots(s, 9, 8, au, 0.55, no, 3); if (f < 3) bad('au', i, `${say(i)}: zu wenig fruchtbare Au (Platz für ${f} von 3 Feldern).`); const t = g.treesNear(s); if (t < 60) bad('wald', i, `${say(i)}: zu wenig Wald (${t} von 60 Bäumen).`);
    let w = g.herds.some(q => len(q.x - s.x, q.z - s.z) <= REACH); if (!w) g.disc(s.x, s.z, REACH, k => { if (wet(k)) w = true; }); if (!w) bad('wasser', i, `${say(i)}: weder Wasser noch Wild in Reichweite.`);
  });
  g.gates.forEach((q, i) => { if (!R[g.idx(q.x, q.z)]) bad('weg', 0, `Tor ${i + 1} ist zu Fuß nicht erreichbar.`); }); const spot = (q, r) => { let n = 0; g.disc(q.x, q.z, r, i => { if (wet(i)) n++; }); return n; };
  g.sites.forEach((q, i) => { if (spot(q, 3.6) || span(clamp(Math.round(q.x) - 3, 0, N - 8), clamp(Math.round(q.z) - 3, 0, N - 8), 7, 7) > BUILD_SLOPE) bad('weiler', i, `Der Weiler ${q.name || i + 1} steht im Wasser oder am Steilhang.`); else if (![[0, 5], [5, 0], [0, -5], [-5, 0]].some(d => R[g.idx(q.x + d[0], q.z + d[1])])) bad('weg', 0, `Der Weiler ${q.name || i + 1} ist zu Fuß nicht erreichbar.`); }); g.camps.forEach((q, i) => { if (spot(q, 2.6)) bad('lager', i, `Räuberlager ${i + 1} steht im Wasser.`); });
  const cap = g.maxTrees || MAX_TREES; if (g.trees.length > cap) bad('baeume', 0, `Zu viele Bäume (${g.trees.length} von höchstens ${cap}).`); let n = 0; for (const t of g.trees) { const i = g.idx(t.x, t.z); if (ter[i] === TER.DEEP) n++; } if (n) bad('baeume', 0, `${n} ${n > 1 ? 'Bäume stehen' : 'Baum steht'} im tiefen Wasser.`); return L;
}
