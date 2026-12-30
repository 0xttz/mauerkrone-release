// Klangbausteine, rein rechnerisch: läuft gleich in Node, im Worker und auf der Seite. Zeiten in Sekunden, Pegel linear, Frequenzen in Hertz.
export const TAU = Math.PI * 2, { exp, sin, cos, tan, min, max, abs, floor, round, ceil, sqrt, log2, PI } = Math;
export const kl = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), misch = (a, b, t) => a + (b - a) * t, db = x => 10 ** (x / 20), inDb = x => 20 * Math.log10(max(1e-9, x));
export const cent = (f, c) => f * 2 ** (c / 1200), hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

// Schneller Zufall (Xorshift). w: -1..1, n: 0..1, r: Bereich, um: Wert gestreut um den Faktor e^±k
export class Zufall {
  constructor(s = 1) { this.s = (typeof s === 'string' ? hash(s) : s) | 0 || 1; for (let i = 0; i < 6; i++) this.w(); }
  w() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s * 4.656612873077393e-10; }
  n() { return this.w() * 0.5 + 0.5; }
  r(a, b) { return a + (b - a) * this.n(); }
  i(n) { return floor(this.n() * n); }
  p(L) { return L[this.i(L.length)]; }
  um(x, k = 0.06) { return x * exp(k * this.w()); }
  ja(p) { return this.n() < p; }
}

// Stückweise Kurve: Zahl | [[t, wert], …] | Funktion(t). geo = im Verhältnis statt linear (Tonhöhen)
export const kurve = (k, geo) => {
  if (typeof k === 'function') return k; if (typeof k === 'number') return () => k; const L = k;
  return t => { if (t <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (t <= L[i][0]) { const [a, x] = L[i - 1], [b, y] = L[i], u = (t - a) / (b - a || 1e-9); return geo ? x * (y / x) ** u : x + (y - x) * u; } return L[L.length - 1][1]; };
};

// ---------- Filter, alle an Ort und Stelle ----------
// Zustandsfilter (TPT), f darf eine Kurve über die Zeit sein. typ: lp, hp, bp (Spitze 1), no
export function svf(d, sr, typ, f, q = 0.707, i0 = 0, i1 = d.length) {
  const fest = typeof f === 'number', F = fest ? null : kurve(f, true), k = 1 / q; let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0; const setz = v => { const g = tan(PI * min(v, sr * 0.47) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }; if (fest) setz(f);
  const m0 = typ === 'hp' || typ === 'no' ? 1 : 0, m1 = typ === 'bp' ? k : typ === 'hp' || typ === 'no' ? -k : 0, m2 = typ === 'lp' ? 1 : typ === 'hp' ? -1 : 0;
  for (let i = i0; i < i1; i++) { if (!fest && ((i - i0) & 31) === 0) setz(F((i - i0) / sr)); const x = d[i], v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; d[i] = m0 * x + m1 * v1 + m2 * v2; }
  return d;
}
function biquad(d, b0, b1, b2, a1, a2, i0 = 0, i1 = d.length) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = i0; i < i1; i++) { const x = d[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; } return d; }
// Glockenfilter: hebt oder senkt um g Dezibel
export function peak(d, sr, f, g, q = 1) { if (f > sr * 0.47) return d; const A = 10 ** (g / 40), w = TAU * f / sr, al = sin(w) / (2 * q), c = -2 * cos(w), n = 1 / (1 + al / A); return biquad(d, (1 + al * A) * n, c * n, (1 - al * A) * n, c * n, (1 - al / A) * n); }
export function kante(d, sr, f, g, hoch = true) { // Kuhschwanz: Höhen (hoch) oder Tiefen anheben, absenken
  const A = 10 ** (g / 40), w = TAU * f / sr, C = cos(w), al = sin(w) / 2 * Math.SQRT2, s = 2 * sqrt(A) * al, v = hoch ? 1 : -1, n = 1 / ((A + 1) - v * (A - 1) * C + s);
  return biquad(d, A * ((A + 1) + v * (A - 1) * C + s) * n, -2 * v * A * ((A - 1) + v * (A + 1) * C) * n, A * ((A + 1) + v * (A - 1) * C - s) * n, 2 * v * ((A - 1) - v * (A + 1) * C) * n, ((A + 1) - v * (A - 1) * C - s) * n);
}
export function lp1(d, sr, f) { const k = 1 - exp(-TAU * f / sr); let y = 0; for (let i = 0; i < d.length; i++) d[i] = y += k * (d[i] - y); return d; }
export function hp1(d, sr, f) { const k = 1 - exp(-TAU * f / sr); let y = 0; for (let i = 0; i < d.length; i++) { y += k * (d[i] - y); d[i] -= y; } return d; }
export function saett(d, k = 1) { const n = 1 / Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) * n; return d; }
export function mal(d, g) { for (let i = 0; i < d.length; i++) d[i] *= g; return d; }

// ---------- Wellentafeln ----------
const TAFEL = new Map(), TN = 2048;
// Obertonreihe als Tafel. a(h) = Stärke des h-ten Teiltons, H = Zahl der Teiltöne
export function tafel(name, H, a) {
  const k = name + '/' + H; let T = TAFEL.get(k); if (T) return T; T = new Float32Array(TN + 1); for (let h = 1; h <= H; h++) { const g = a(h); if (!g) continue; const w = TAU * h / TN, c = 2 * cos(w); let y1 = 0, y2 = -sin(w); for (let i = 0; i < TN; i++) { T[i] += g * y1; const y = c * y1 - y2; y2 = y1; y1 = y; } } T[TN] = T[0]; TAFEL.set(k, T); return T;
}
const stufe = (sr, f) => { const H = 0.44 * sr / f; return max(1, floor(2 ** (floor(log2(H) * 2) / 2))); }; // in halben Oktaven, damit wenige Tafeln reichen
export const saege = (sr, f) => tafel('s', min(160, stufe(sr, f)), h => 0.6 / h), puls = (sr, f, b = 0.2) => tafel('p' + b, min(160, stufe(sr, f)), h => 1.1 * sin(h * PI * b) / h / PI * 1.6);

// ---------- Messen und Fertigmachen ----------
// Gehörgerechte Kurzlautheit (K-Bewertung nach EBU R128, Fenster 200 ms) in LUFS; so lassen sich Klick und Donner vergleichen
export function lautheit(K, sr, fenster = 0.2) {
  const f1 = 1681.974450955533, V = 10 ** (3.999843853973347 / 20), Vb = V ** 0.4996667741545416, Q1 = 0.7071752369554196, k1 = tan(PI * f1 / sr), n1 = 1 / (1 + k1 / Q1 + k1 * k1), k2 = tan(PI * 38.13547087602444 / sr), Q2 = 0.5003270373238773, n2 = 1 / (1 + k2 / Q2 + k2 * k2), n = K[0].length, S = new Float64Array(n + 1);
  for (const d of K) { const t = Float32Array.from(d); biquad(t, (V + Vb * k1 / Q1 + k1 * k1) * n1, 2 * (k1 * k1 - V) * n1, (V - Vb * k1 / Q1 + k1 * k1) * n1, 2 * (k1 * k1 - 1) * n1, (1 - k1 / Q1 + k1 * k1) * n1); biquad(t, 1, -2, 1, 2 * (k2 * k2 - 1) * n2, (1 - k2 / Q2 + k2 * k2) * n2); let s = 0; for (let i = 0; i < n; i++) { s += t[i] * t[i]; S[i + 1] += s; } }
  const w = round(fenster * sr); let m = 0; if (n <= w) m = S[n]; else for (let i = w; i <= n; i += 64) m = max(m, S[i] - S[i - w]); return -0.691 + 10 * Math.log10(max(1e-12, m / w));
}
// Letzter Schliff: Gleichanteil raus, Stille am Ende weg, Ränder weich, auf Ziel-Lautheit bringen, Spitzen rund halten
export function fertig(K, sr, { laut = -24, ab = 0.012, an = 0.0006, tief = 28, spitze = 0.89, fest = false, schleife = false } = {}) {
  for (const d of K) { if (!schleife) { svf(d, sr, 'hp', tief, 0.707); continue; } const W = min(d.length, round(0.3 * sr)), T = new Float32Array(d.length + W); T.set(d.subarray(d.length - W)); T.set(d, W); svf(T, sr, 'hp', tief, 0.707); d.set(T.subarray(W)); } let n = K[0].length; // Schleifen: Filter am Ende vorwärmen, sonst knackt die Naht if (!fest && !schleife) { let m = 0; for (const d of K) for (let i = 0; i < n; i++) m = max(m, abs(d[i])); const g = m * 0.0006; let e = 0; for (const d of K) { let i = n - 1; while (i > 0 && abs(d[i]) < g) i--; e = max(e, i); } n = min(n, e + round(0.01 * sr)); K = K.map(d => d.subarray(0, n)); }
  const g = db(laut - lautheit(K, sr)); let m = 0; for (const d of K) for (let i = 0; i < n; i++) m = max(m, abs(d[i])); m *= g; const weich = m > spitze, A = round(an * sr), B = min(n, round(ab * sr));
  K = K.map(d => { const o = new Float32Array(n); for (let i = 0; i < n; i++) { let x = d[i] * g; if (weich) { const y = abs(x), s = spitze * 0.62; if (y > s) x = (x < 0 ? -1 : 1) * (s + (spitze - s) * Math.tanh((y - s) / (spitze - s))); } o[i] = x; } if (!schleife) { for (let i = 0; i < A; i++) o[i] *= i / A; for (let i = 0; i < B; i++) o[n - 1 - i] *= 0.5 - 0.5 * cos(PI * i / B); } return o; }); return K;
}
// Nahtlose Schleife: das überstehende Ende wird in den Anfang geblendet
export function naht(d, sr, sek) { const n = round(sek * sr), x = min(d.length - n, n), o = d.slice(0, n); for (let i = 0; i < x; i++) { const u = i / x; o[i] = d[i] * sin(u * PI / 2) + d[n + i] * cos(u * PI / 2); } return o; }

// ---------- Klangbild: eine Tonspur, auf die Bausteine gelegt werden ----------
export class Bild {
  constructor(sr, sek, R) { this.sr = sr; this.R = R instanceof Zufall ? R : new Zufall(R); this.n = ceil(sek * sr); this.d = new Float32Array(this.n); }
  get sek() { return this.n / this.sr; }
  neu(sek) { return new Bild(this.sr, sek, this.R); }
  // Ausklingende Eigentöne L = [[f, stärke, t60], …]; an = Anstieg (weicher Schlägel)
  modi(t, L, g = 1, an = 0) {
    const { d, sr, n } = this, i0 = round(t * sr), A = round(an * sr); if (i0 >= n || i0 < 0) return this;
    for (const [f, a, T] of L) { if (f > sr * 0.45 || f < 12 || !a) continue; const w = TAU * f / sr, r = exp(-6.9078 / (T * sr)), k1 = 2 * r * cos(w), k2 = r * r, e = min(n, i0 + ceil(T * sr * 1.45)); let y2 = 0, y1 = a * g * r * sin(w), i = i0 + 1; if (A) for (const z = min(e, i0 + A); i < z; i++) { d[i] += y1 * (0.5 - 0.5 * cos(PI * (i - i0) / A)); const y = k1 * y1 - k2 * y2; y2 = y1; y1 = y; } for (; i < e; i++) { d[i] += y1; const y = k1 * y1 - k2 * y2; y2 = y1; y1 = y; } } return this;
  }
  // Gefärbtes Rauschen. f: Zahl, Kurve oder [[t,f],…]; form(u 0..1) oder Anstieg an + Abfall T (t60)
  rausch(t, dauer, { f = 1000, q = 0.7, typ = 'bp', a = 1, an = 0.001, T = dauer * 1.6, form = null, x2 = false } = {}) {
    const { sr, R, d, n } = this, i0 = max(0, round(t * sr)), N = min(n - i0, round(dauer * sr)); if (N <= 0) return this; const b = new Float32Array(N); for (let i = 0; i < N; i++) b[i] = R.w(); svf(b, sr, typ, f, q); if (x2) svf(b, sr, typ, f, q);
    if (form) { let g0 = form(0) * a; for (let i = 0; i < N; i += 32) { const e = min(N, i + 32), g1 = form(e / N) * a, s = (g1 - g0) / (e - i); for (let j = i; j < e; j++) { d[i0 + j] += b[j] * g0; g0 += s; } g0 = g1; } }
    else { const A = max(1, round(an * sr)), r = exp(-6.9078 / (T * sr)), Z = min(N, round(0.006 * sr) + 1); let g = a; for (let i = 0; i < N; i++) { const h = i < A ? i / A : 1; if (i >= A) g *= r; d[i0 + i] += b[i] * g * h * (N - i < Z ? (N - i) / Z : 1); } } return this;
  }
  // Schwingung aus einer Wellentafel. f und a dürfen Kurven über die Zeit sein
  ton(t, dauer, { f = 440, a = 1, tab = null, an = 0.004, ab = 0.02, vib = 0, vr = 5.5, vd = 0, ph = 0 } = {}) {
    const { sr, d, n } = this, i0 = max(0, round(t * sr)), N = min(n - i0, round(dauer * sr)), F = kurve(f, true), A = kurve(a), T = tab || (tab = SINUS), nA = max(1, an * sr), nB = max(1, ab * sr); let p = ph % 1, g0 = 0;
    for (let i = 0; i < N; i += 32) { const e = min(N, i + 32), u = i / sr, v = vib ? 2 ** (vib / 1200 * sin(TAU * vr * u) * kl((u - vd) * 5)) : 1, w = F(u) * v / sr, x = e, g1 = A(e / sr) * min(1, x / nA) * min(1, (N - x) / nB), s = (g1 - g0) / (e - i); for (let j = i; j < e; j++) { const y = p * TN, k = y | 0; d[i0 + j] += (T[k] + (T[k + 1] - T[k]) * (y - k)) * g0; g0 += s; p += w; if (p >= 1) p -= 1; } g0 = g1; } return this;
  }
  // Fremdes Stück einmischen, wahlweise schneller oder langsamer
  misch(s, t, g = 1, rate = 1) { if (s instanceof Bild) s = s.d; const { d, sr, n } = this, i0 = round(t * sr); if (rate === 1) { for (let i = max(0, -i0), e = min(s.length, n - i0); i < e; i++) d[i0 + i] += s[i] * g; return this; } const e = min(n - i0, floor((s.length - 2) / rate)); for (let i = max(0, -i0); i < e; i++) { const y = i * rate, k = y | 0; d[i0 + i] += (s[k] + (s[k + 1] - s[k]) * (y - k)) * g; } return this; }
  // Wie misch, läuft am Ende vorn weiter (für Schleifen)
  rund(s, t, g = 1, rate = 1) { if (s instanceof Bild) s = s.d; const { d, sr, n } = this; let i0 = round(t * sr) % n; for (let i = 0, e = floor((s.length - 2) / rate); i < e; i++) { const y = i * rate, k = y | 0; d[i0] += (s[k] + (s[k + 1] - s[k]) * (y - k)) * g; if (++i0 >= n) i0 = 0; } return this; }
  filter(typ, f, q) { svf(this.d, this.sr, typ, f, q); return this; }
  peak(f, g, q) { peak(this.d, this.sr, f, g, q); return this; }
  kante(f, g, hoch) { kante(this.d, this.sr, f, g, hoch); return this; }
  saett(k) { saett(this.d, k); return this; }
  mal(g) { mal(this.d, g); return this; }
  huelle(k) { const F = kurve(k), { d, sr, n } = this; let g0 = F(0); for (let i = 0; i < n; i += 32) { const e = min(n, i + 32), g1 = F(e / sr), s = (g1 - g0) / (e - i); for (let j = i; j < e; j++) { d[j] *= g0; g0 += s; } g0 = g1; } return this; }
  // Kleiner Nachhall aus vier verkoppelten Leitungen (für Ferne und Innenhöfe); sek = Nachhallzeit, m = Anteil
  raum(sek = 0.6, m = 0.2, dumpf = 3500, weite = 1) {
    const { d, sr, n } = this, L = [0.0297, 0.0371, 0.0411, 0.0437].map(x => round(x * weite * sr)), B = L.map(l => new Float32Array(l)), g = L.map(l => 10 ** (-3 * l / sr / sek)), k = 1 - exp(-TAU * dumpf / sr), s = [0, 0, 0, 0], p = [0, 0, 0, 0], v = round(0.011 * weite * sr), V = new Float32Array(v); let q = 0;
    for (let i = 0; i < n; i++) { const x = V[q]; V[q] = d[i]; if (++q >= v) q = 0; const a = B[0][p[0]], b = B[1][p[1]], c = B[2][p[2]], e = B[3][p[3]], h = (a + b + c + e) * 0.5; s[0] += k * ((a - h) * g[0] - s[0]); s[1] += k * ((b - h) * g[1] - s[1]); s[2] += k * ((c - h) * g[2] - s[2]); s[3] += k * ((e - h) * g[3] - s[3]); for (let j = 0; j < 4; j++) { B[j][p[j]] = x + s[j]; if (++p[j] >= L[j]) p[j] = 0; } d[i] += (a - b + c - e) * m; } return this;
  }
}
const SINUS = tafel('sin', 1, () => 1);

// ---------- Stimme: Stimmlippen und Mundraum ----------
// Formanten eines Mannes [F1..F4]; m, n, l sind Näherungen für summende Laute
export const LAUT = { a: [720, 1180, 2500, 3400], ä: [600, 1700, 2450, 3400], e: [430, 1950, 2550, 3450], i: [290, 2150, 2900, 3550], o: [460, 820, 2450, 3300], u: [320, 720, 2300, 3300], ö: [420, 1450, 2250, 3300], ü: [300, 1650, 2200, 3300], ə: [500, 1400, 2450, 3400], m: [240, 950, 2100, 3200], n: [250, 1350, 2300, 3300], l: [340, 1100, 2600, 3300], r: [450, 1250, 1750, 3200] };
const NASAL = { m: 0.42, n: 0.45, l: 0.7, r: 0.75 }, STARK = { a: 0.6, ä: 0.72, e: 1, i: 1.5, o: 0.85, u: 1.35, ö: 1.05, ü: 1.5, ə: 0.8, m: 1.7, n: 1.6, l: 1.2, r: 1 }; // STARK gleicht aus, dass offene Vokale von selbst lauter sind
// o: f0 (Kurve, Hz), a (Kurve), v: [[t, laut], …], gr (Größe: 1 Mann, 1.17 Frau, 0.6 Kuh), hauch, rau, zitter, vib [cent, Hz, ab], hell (Hz der Stimmneigung), eng (Bandbreite)
export function stimme(B, t, dauer, o) {
  const { sr, R, d, n } = B, i0 = max(0, round(t * sr)), N = min(n - i0, round(dauer * sr)), F0 = kurve(o.f0, true), A = kurve(o.a ?? [[0, 0], [0.04, 1], [dauer - 0.08, 0.8], [dauer, 0]]), V = o.v || [[0, 'a']], gr = o.gr || 1, eng = o.eng || 1, hauch = o.hauch ?? 0.06, rau = o.rau || 0, zit = o.zitter ?? 0.008, Oq = o.oq || 0.6, kT = 1 - exp(-TAU * (o.hell || 2600) / sr), vib = o.vib || null, bw = [70, 90, 130, 220, 320];
  const y = new Float64Array(10), a = new Float64Array(5), b = new Float64Array(5), c = new Float64Array(5); let p = R.n(), jit = 1, shi = 1, tick = 0, s = 0, g0 = A(0), asp = 0, w = 0;
  for (let i = 0; i < N; i += 48) {
    const e = min(N, i + 48), u = i / sr; let j = 1; while (j < V.length && V[j][0] < u) j++; const X = V[min(j, V.length - 1)], W = V[j - 1], z = j < V.length ? kl((u - W[0]) / max(0.001, X[0] - W[0])) : 0, zz = z * z * (3 - 2 * z), P = LAUT[W[1]], Q = LAUT[X[1]], na = misch(NASAL[W[1]] ?? 1, NASAL[X[1]] ?? 1, zz), aus = o.gleich ? misch(STARK[W[1]], STARK[X[1]], zz) : 1;
    for (let k = 0; k < 5; k++) { const f = min(sr * 0.45, (k < 4 ? misch(P[k], Q[k], zz) : 4300) * gr), be = bw[k] * eng * (na < 0.9 ? 1.6 : 1) * (0.5 + gr * 0.5), C = -exp(-TAU * be / sr), D = 2 * exp(-PI * be / sr) * cos(TAU * f / sr); c[k] = C; b[k] = D; a[k] = 1 - D - C; }
    const f0 = F0(u) * (vib ? 2 ** (vib[0] / 1200 * sin(TAU * vib[1] * u + (vib[3] || 0)) * kl((u - (vib[2] || 0)) * 4)) : 1); w = f0 / sr; const g1 = A(e / sr) * na * aus, st = (g1 - g0) / (e - i);
    for (let q = i; q < e; q++) {
      p += w * jit; if (p >= 1) { p -= 1; tick ^= 1; jit = 1 + zit * R.w() * 1.7; shi = 1 - rau * (tick ? 0.75 : 0) - rau * 0.3 * R.n(); }
      const off = p < Oq; let x = 0; if (off) { const h = p / Oq; x = h * (2 - 3 * h); } s += kT * (x - s); asp += 0.55 * (R.w() - asp); x = s * shi + asp * hauch * (off ? 1.1 : 0.35); x *= g0; g0 += st;
      for (let k = 0; k < 5; k++) { const v = a[k] * x + b[k] * y[k * 2] + c[k] * y[k * 2 + 1]; y[k * 2 + 1] = y[k * 2]; y[k * 2] = v; x = v; } d[i0 + q] += x;
    } g0 = g1;
  } return B;
}

// ---------- Gezupfte Saite (Karplus-Strong mit Zupfstelle, Finger und zwei Schwingungsebenen) ----------
// v Stärke 0..1, T t60 des Grundtons, zupf Zupfstelle 0..0.5, hell 0..1, kratz Geräuschanteil, daempf: Sekunde, ab der die Hand dämpft, doppel: Verstimmung der zweiten Ebene in Cent
export function saite(B, t, f, { v = 0.7, T = 2, zupf = 0.3, hell = 0.5, kratz = 0.12, dauer = T, daempf = 0, doppel = 1.2 } = {}) {
  const { sr, d, n, R } = B, i0 = round(t * sr), N = min(n - i0, round(dauer * sr)); if (N <= 0 || i0 < 0) return B; const zp = kl(zupf * (1 + 0.06 * R.w()), 0.03, 0.5);
  for (let e = 0; e < (doppel ? 2 : 1); e++) {
    // Schleife = ganze Verzögerung L + Tiefpass (s Abtastwerte) + Allpass (fd): zusammen genau eine Periode
    const P = sr / (e ? cent(f, doppel) : f), g = 10 ** (-3 * P / ((e ? T * 0.5 : T) * sr)), s = kl((0.5 - 0.47 * (hell * 0.8 + v * 0.2)) * sqrt(P * 440 / sr), 0.02, 0.5), soll = P - s, L = floor(soll - 0.3), fd = soll - L, C = (1 - fd) / (1 + fd), b = new Float32Array(L), z = max(1, round(L * zp)), m = hell * hell * 0.35;
    // Anregung: die geknickte Saite drückt den Steg wie ein Rechteck; helle Zupfer geben zusätzlich zwei Kanten. Fingerkuppe = Tiefpass, im Kreis eingeschwungen
    const kF = 1 - exp(-TAU * (500 + 9000 * hell * (0.3 + 0.7 * v)) / sr), q = kratz * (0.6 + hell); for (let i = 0; i < L; i++) b[i] = (i < z ? 1 - zp : -zp) * (1 - m) + q * R.w(); b[0] += m * P * 0.16; b[z] -= m * P * 0.16; let l1 = 0, l2 = 0; for (let r = 0; r < 2; r++) for (let i = 0; i < L; i++) { l1 += kF * (b[i] - l1); l2 += kF * (l1 - l2); if (r) b[i] = l2; }
    let p = 0, x1 = 0, a1 = 0, h1 = 0; const amp = v * (e ? 0.4 : 0.8), dN = daempf ? round(daempf * sr) : 1e9, gd = g * 10 ** (-3 * P / (0.16 * sr)), aN = 24;
    for (let i = 0; i < N; i++) { const x = b[p]; d[i0 + i] += x * (i < aN ? amp * i / aN : amp); const y = (i > dN ? gd : g) * (x + s * (x1 - x)); x1 = x; const w = C * (y - a1) + h1; h1 = y; a1 = w; b[p] = w; if (++p >= L) p = 0; }
  } return B;
}

// ---------- Hallraum als Impulsantwort (für den ConvolverNode) ----------
// sek Nachhall, frueh = Zahl der ersten Rückwürfe, vor = Vorlauf, dumpf = Höhenverlust, weich = Einschwingen
export function hallraum(sr, { sek = 1.8, vor = 0.012, frueh = 9, dumpf = 0.55, hell = 7000, seed = 7, weich = 0.03 } = {}) {
  const R = new Zufall(seed), n = round((sek * 1.05 + vor) * sr), K = [new Float32Array(n), new Float32Array(n)], v = round(vor * sr);
  K.forEach((d, c) => { // drei Bänder mit eigener Nachhallzeit: Höhen verklingen zuerst
    for (const [lo, hi, T, g] of [[60, 500, sek, 1], [500, 2400, sek * 0.85, 0.8], [2400, hell, sek * dumpf, 0.55]]) { const b = new Float32Array(n - v); for (let i = 0; i < b.length; i++) b[i] = R.w(); svf(b, sr, 'hp', lo, 0.6); svf(b, sr, 'lp', hi, 0.6); const r = exp(-6.9078 / (T * sr)), W = max(1, weich * sr); let e = g; for (let i = 0; i < b.length; i++) { d[v + i] += b[i] * e * (i < W ? i / W : 1); e *= r; } }
    for (let i = 0; i < frueh; i++) { const q = v + round((0.004 + 0.055 * (i + R.n()) / frueh) * sr); if (q < n) d[q] += (R.ja(0.5) ? 1 : -1) * 2.6 * (1 - i / frueh * 0.7); } const e = round(0.02 * sr); for (let i = 0; i < e; i++) d[n - 1 - i] *= i / e;
  }); // auf Durchgang 1 zwischen 250 und 1000 Hz bringen: dort liegt die Musik, dort soll der Hallanteil stimmen
  const band = d => { const b = d.slice(); svf(b, sr, 'hp', 250, 0.7); svf(b, sr, 'lp', 1000, 0.7); let q = 0; for (let i = 0; i < b.length; i++) q += b[i] * b[i]; return q; }, stoss = new Float32Array(4096); stoss[0] = 1; const g = sqrt(2 * band(stoss) / (band(K[0]) + band(K[1]))); return K.map(d => mal(d, g));
}
