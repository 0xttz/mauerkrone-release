// Die Spielleute: jedes Instrument spielt eine ganze Phrase am Stück, damit Bindung, Atem und Bogenwechsel stimmen.
// spiele(name, noten, sek, sr, seed) → Tonspuren. Note = { t, d (Sekunden), f (Hz) | s (Schlagart), v (0..1), b: 1 = an die vorige gebunden, l: Vokal, … }
import { Bild, Zufall, TAU, kl, misch, cent, svf, peak, kante, lp1, hp1, saett, mal, saege, puls, tafel, saite, stimme, LAUT, db } from './dsp.js';
const { exp, sin, min, max, log2, ceil, round, abs, PI } = Math, BLOCK = 64;

// ---------- Tonvorrat: sieben weiße Stufen, pythagoreisch über reine Quinten gestimmt, a' = 440 ----------
// Stufe 0 = d (146,7 Hz), 7 = d', 14 = d''. Welche Kirchentonart daraus wird, entscheidet allein der Grundton (Finalis).
const CENT = [0, 204, 294, 498, 702, 906, 996]; export const NAMEN = ['d', 'e', 'f', 'g', 'a', 'h', 'c'];
export const hz = (stufe, alt = 0) => { const o = Math.floor(stufe / 7), i = stufe - o * 7; return 440 / 3 * 2 ** (o + (CENT[i] + alt * 114) / 1200); };

// ---------- Spielweise: aus Noten werden Verläufe für Tonhöhe und Stärke ----------
// an/ab: Ein- und Ausschwingen, gleit: Bindung, vib: [Cent, Hz, ab Sekunde], von: Anschleifen in Cent, bauch: Anschwellen auf langen Tönen, drift: Unruhe in Cent
function verlauf(B, N, { an = 0.05, ab = 0.07, gleit = 0.014, vib = [8, 5.2, 0.25], von = -25, bauch = 0.2, drift = 3, streu = 3 }) {
  const { sr, R, n } = B, cr = sr / BLOCK, M = ceil(n / BLOCK) + 2, f = new Float32Array(M), a = new Float32Array(M), x = new Float32Array(M), kG = 1 - exp(-1 / (cr * gleit)), kA = 1 - exp(-1 / (cr * an * 0.4)), kB = 1 - exp(-1 / (cr * ab * 0.4)), kD = 0.018, k0 = 1 - exp(-1 / (cr * 0.03));
  let k = -1, lf = log2(N[0]?.f || 220), ziel = lf, am = 0, dr = 0, vp = R.n(), ge = 0, off = 0;
  for (let j = 0; j < M; j++) {
    const u = j / cr; while (k + 1 < N.length && N[k + 1].t <= u) { const c = N[++k]; ziel = log2(c.f) + R.w() * streu / 1200; if (!c.b) { lf = ziel; off = von / 1200 * (0.5 + R.n()); ge = 1; } else am *= 0.88; }
    const c = N[k]; if (!c) { f[j] = 2 ** lf; continue; } const e = u - c.t, p = kl(e / c.d), in_ = e < c.d, z = in_ ? c.v * (1 - bauch + bauch * sin(PI * p ** 0.8) - (c.d > 0.7 ? 0.12 * p : 0)) : 0;
    am += (z - am) * (z > am ? kA : kB); lf += (ziel - lf) * kG; off -= off * k0; dr += kD * (R.w() * drift * 10 / 1200 - dr); vp += vib[1] * (1 + 0.1 * sin(u * 1.7)) / cr; ge *= 0.955;
    const vi = vib[0] / 1200 * (c.d > vib[2] + 0.15 ? kl((e - vib[2]) * 3.2) : 0) * (0.6 + 0.4 * c.v); f[j] = 2 ** (lf + off + dr + vi * sin(TAU * vp)); a[j] = am; x[j] = ge * c.v;
  } return { f, a, x };
}
// Periodische Quelle mit Tiefpass, der mit der Stärke aufgeht, und Reibe- oder Atemgeräusch
function quelle(B, V, { tab, h0 = 1200, h1 = 5000, ger = 0.04, gan = 0.2, eng = 0.2, zit = 0, beb = 0, bebHz = 5 }) {
  const { d, sr, R, n } = B, { f, a, x } = V; let p = R.n(), y1 = 0, y2 = 0, w = 0, bp = 0;
  for (let j = 0; j * BLOCK < n; j++) {
    const i0 = j * BLOCK, e = min(n, i0 + BLOCK), g0 = a[j], g1 = a[j + 1]; if (g0 < 2e-5 && g1 < 2e-5) { y1 = y2 = 0; continue; } const T = tab(sr, f[j]), st = f[j] / sr, k = 1 - exp(-TAU * (h0 + h1 * g0 * g0 + f[j] * 0.8) / sr), nz = ger + gan * x[j]; bp += TAU * bebHz * BLOCK / sr; const am = 1 + beb * sin(bp); let g = g0 * am; const s = (g1 * am - g) / BLOCK; w = st * (1 + zit * R.w());
    for (let i = i0; i < e; i++) { const q = p * 2048, z = q | 0, r = R.w() * (p < eng ? 1.4 : 0.5) * nz, o = T[z] + (T[z + 1] - T[z]) * (q - z) + r; y1 += k * (o - y1); y2 += k * (y1 - y2); d[i] += y2 * g; g += s; p += w; if (p >= 1) p -= 1; }
  } return B;
}
const eq = (B, L) => { for (const [f, g, q] of L) peak(B.d, B.sr, f, g, q); return B; };
const zupfe = (B, N, o) => { for (const n of N) { const T = kl(o.T * (o.bei / n.f) ** o.ex, 0.5, 5), d = o.offen ? n.d + o.offen : n.d * 1.02; saite(B, n.t, n.f, { v: n.v, T, zupf: n.nah ? o.zupf * 0.5 : o.zupf, hell: o.hell, kratz: o.kratz, daempf: d, dauer: min(T * 1.1, d + 0.45), doppel: o.doppel }); if (o.chor) saite(B, n.t + 0.004 + 0.003 * B.R.n(), cent(n.f * (n.f < o.okt ? 2 : 1), o.chor), { v: n.v * (n.f < o.okt ? 0.4 : 0.8), T: T * 0.9, zupf: o.zupf, hell: o.hell, kratz: o.kratz, daempf: d, dauer: min(T, d + 0.45), doppel: 0 }); } return B; };

// ---------- Schlagwerk ----------
const FELL = [[1, 1], [1.59, 0.55], [2.14, 0.42], [2.3, 0.3], [2.65, 0.25], [2.92, 0.2], [3.5, 0.16], [4.06, 0.12], [4.6, 0.08]];
function fell(B, t, f, v, { T = 0.42, hart = 1, zieh = 0.1, klopf = 0.5 } = {}) { // gespanntes Fell: Grundton sackt kurz ab, Obertöne sind schnell weg
  B.ton(t, T * 1.5, { f: s => f * (1 + zieh * v * exp(-s * 26)), a: s => v * exp(-6.9 * s / T), an: 0.0025, ab: 0.05 }); B.modi(t, FELL.slice(1).map(([r, a]) => [B.R.um(f * r, 0.012), a * hart * v ** 0.4, T * (0.62 / r) * (0.7 + 0.5 * v)]), v * 0.8, 0.001);
  B.rausch(t, 0.05, { f: 420, q: 0.5, typ: 'lp', a: v * klopf * 1.6, T: 0.045 }); B.rausch(t, 0.012, { f: 2600, q: 0.6, a: v * v * klopf * 0.7, T: 0.01 });
}
const SCHLAG = {
  // Rahmentrommel: D Mitte, d leise Mitte, t Rand, k Rand leise, r Wirbel
  trommel: { D: (B, t, v) => fell(B, t, B.R.um(84, 0.01), v), d: (B, t, v) => fell(B, t, B.R.um(88, 0.01), v * 0.6, { T: 0.3 }), t: (B, t, v) => rand(B, t, v), k: (B, t, v) => rand(B, t, v * 0.5), r: (B, t, v, d) => wirbel(B, t, v, d, rand, 19) },
  // Naker: zwei kleine Kesselpauken im Quintabstand, D tief (A), a hoch (d)
  pauke: { D: (B, t, v) => kessel(B, t, 110, v), a: (B, t, v) => kessel(B, t, 146.7, v), d: (B, t, v) => kessel(B, t, 110, v * 0.5), r: (B, t, v, d) => wirbel(B, t, v * 0.8, d, (b, u, w) => kessel(b, u, 110, w), 15) },
  // Große Heertrommel
  heer: { D: (B, t, v) => fell(B, t, B.R.um(52, 0.01), v, { T: 0.75, zieh: 0.2, hart: 0.8, klopf: 1 }), d: (B, t, v) => fell(B, t, B.R.um(56, 0.01), v * 0.6, { T: 0.5, zieh: 0.14, hart: 0.7 }), t: (B, t, v) => holzrand(B, t, v), r: (B, t, v, d) => wirbel(B, t, v, d, (b, u, w) => fell(b, u, 56, w, { T: 0.3, hart: 0.9, klopf: 0.8 }), 13) },
  // Schellenkranz
  schellen: { D: (B, t, v) => schell(B, t, v), t: (B, t, v) => schell(B, t, v * 0.55), r: (B, t, v, d) => wirbel(B, t, v * 0.6, d, schell, 13) },
  // Klatschen und Stampfen beim Fest
  hand: { D: (B, t, v) => { for (let i = 0; i < 6; i++) { const u = t + 0.018 * B.R.n(), f = B.R.r(900, 1700); B.rausch(u, 0.03, { f, q: 1.4, a: v * 0.7, T: 0.026 }); B.rausch(u, 0.05, { f: f * 0.55, q: 1.2, a: v * 0.35, T: 0.045 }); } }, t: (B, t, v) => { for (let i = 0; i < 4; i++) { const u = t + 0.02 * B.R.n(); B.modi(u, [[B.R.r(70, 110), 1, 0.09], [B.R.r(180, 260), 0.4, 0.05]], v * 0.5, 0.002); B.rausch(u, 0.04, { f: 500, typ: 'lp', a: v * 0.3, T: 0.04 }); } } },
  // Glocke als Taktgeber: f in der Note
  glocke: { D: (B, t, v, d, n) => glocke(B, t, n.f || 293.3, v, n.T || 5) },
};
const rand = (B, t, v) => { const R = B.R; B.modi(t, [[R.um(305, 0.03), 0.7, 0.1], [R.um(520, 0.03), 0.8, 0.085], [R.um(790, 0.03), 0.6, 0.06], [R.um(1180, 0.04), 0.35, 0.045], [R.um(1720, 0.04), 0.2, 0.035]], v * 0.55, 0.0006); B.rausch(t, 0.03, { f: 3000, q: 0.5, a: v * 0.5, T: 0.018 }); };
const holzrand = (B, t, v) => { B.modi(t, [[B.R.um(410), 0.7, 0.07], [B.R.um(1130), 0.8, 0.05], [B.R.um(2050), 0.4, 0.03]], v * 0.7, 0.0005); B.rausch(t, 0.015, { f: 3500, q: 0.6, a: v * 0.35, T: 0.01 }); };
const kessel = (B, t, f, v) => { const R = B.R; B.modi(t, [[f, 1, 0.55], [f * 1.504, 0.62, 0.5], [f * 1.742, 0.3, 0.2], [f * 2, 0.4, 0.38], [f * 2.45, 0.24, 0.24], [f * 2.9, 0.16, 0.18]].map(([a, b, c]) => [R.um(a, 0.003), b, c * (0.6 + 0.5 * v)]), v * 0.75, 0.0015); B.rausch(t, 0.03, { f: 700, q: 0.5, typ: 'lp', a: v * 0.7, T: 0.03 }); B.rausch(t, 0.01, { f: 2800, q: 0.7, a: v * v * 0.3, T: 0.008 }); };
const schell = (B, t, v) => { const R = B.R; for (let i = 0; i < 5; i++) { const f = R.r(3300, 5200), u = t + R.n() * 0.022; B.modi(u, [[f, 1, 0.13], [f * 1.34, 0.8, 0.1], [f * 1.71, 0.7, 0.09], [f * 2.13, 0.45, 0.07], [f * 2.6, 0.25, 0.05]].map(([a, b, c]) => [a, b, R.um(c, 0.4)]), v * R.r(0.08, 0.2)); } B.rausch(t, 0.05, { f: 8200, q: 0.7, a: v * 0.12, T: 0.05 }); };
function wirbel(B, t, v, d, f, rate) { const n = max(2, round(d * rate)); for (let i = 0; i < n; i++) { const u = i / n; f(B, t + (i + 0.12 * B.R.w()) * d / n, v * (0.35 + 0.65 * u) * (i & 1 ? 0.8 : 1)); } }
// Glocke mit Teiltönen Unterton, Prime, Terz, Quinte, Oktave … und leichten Schwebungen. f = Schlagton
export function glocke(B, t, f, v = 0.7, T = 5, hell = 1) {
  const R = B.R; for (const [r, a, z] of [[0.5, 0.42, 1], [1, 0.5, 0.62], [1.19, 0.62, 0.5], [1.5, 0.22, 0.34], [2, 0.8, 0.3], [2.51, 0.24 * hell, 0.2], [2.66, 0.2 * hell, 0.17], [3.01, 0.34 * hell, 0.15], [4.17, 0.24 * hell, 0.1], [5.43, 0.15 * hell, 0.07], [6.8, 0.1 * hell, 0.05]]) { const g = f * r, s = 0.0016 / r ** 0.5; B.modi(t, [[g * (1 - s * R.n()), a * 0.66, T * z], [g * (1 + s * (0.5 + R.n())), a * 0.4, T * z * 0.93]], v * 0.5, 0.0015); }
  B.rausch(t, 0.03, { f: min(9000, f * 9), q: 0.8, a: v * 0.35 * hell, T: 0.022 }); B.rausch(t, 0.06, { f: f * 2.4, q: 1.2, a: v * 0.3, T: 0.05 }); return B;
}

// ---------- Die Instrumente. pegel gleicht die Lautheit an: mittlere Stärke klingt bei allen etwa gleich laut ----------
export const INST = {
  harfe: { pegel: -9.7, decke: [0.26, 0.58], spiel(B, N) { zupfe(B, N, { T: 2.6, bei: 260, ex: 0.4, zupf: 0.44, hell: 0.4, kratz: 0.05, offen: 0.9, doppel: 1.1 }); eq(B, [[150, 3, 1.4], [265, 3, 2], [470, 2, 2.5], [1300, -2, 1]]); kante(B.d, B.sr, 4200, -5); hp1(B.d, B.sr, 55); } },
  laute: { pegel: -8.8, decke: [0.26, 0.58], spiel(B, N) { zupfe(B, N, { T: 1.5, bei: 260, ex: 0.45, zupf: 0.17, hell: 0.5, kratz: 0.16, doppel: 1.4, chor: 2.6, okt: 190 }); eq(B, [[126, 4, 3], [228, 4.5, 4], [430, 3.5, 4], [980, 2.5, 2], [2300, 2, 1.5]]); kante(B.d, B.sr, 5200, -6); hp1(B.d, B.sr, 75); } },
  psalter: { pegel: -9.2, decke: [0.26, 0.58], spiel(B, N) { zupfe(B, N, { T: 2.4, bei: 520, ex: 0.35, zupf: 0.11, hell: 0.86, kratz: 0.22, offen: 0.7, doppel: 0.9, chor: 2.2, okt: 0 }); eq(B, [[330, 3, 2], [660, 4, 3], [1150, 3, 2.5], [2600, 2.5, 1.5]]); hp1(B.d, B.sr, 190); kante(B.d, B.sr, 7000, -4); } },
  fiedel: { pegel: -13.3, spiel(B, N, o = {}) {
    quelle(B, verlauf(B, N, { an: 0.075, ab: 0.09, gleit: 0.013, vib: [9, 5.3, 0.3], von: -18, bauch: 0.26, drift: 3.4 }), { tab: saege, h0: 900, h1: 4200, ger: 0.035, gan: 0.22 });
    if (o.leer) { const L = N.filter(n => !n.b || n.t === 0), V = L.map((n, i) => ({ ...n, f: o.leer, d: (L[i + 1]?.t ?? n.t + n.d) - n.t - 0.03, v: n.v * 0.4 })); quelle(B, verlauf(B, V, { an: 0.1, ab: 0.1, vib: [0, 5, 1], von: 0, bauch: 0.1, drift: 1.5, streu: 0 }), { tab: saege, h0: 800, h1: 2600, ger: 0.05, gan: 0.1 }); } // leere Bordunsaite klingt mit
    eq(B, [[245, 5, 5], [425, 7, 7], [570, 5, 8], [790, 3, 6], [1180, 4, 4], [1900, -2, 2], [2650, 6, 2.2]]); svf(B.d, B.sr, 'hp', 170, 0.7); svf(B.d, B.sr, 'lp', 5600, 0.7);
  } },
  floete: { pegel: -13.3, spiel(B, N) {
    const { d, sr, R, n } = B, V = verlauf(B, N, { an: 0.03, ab: 0.05, gleit: 0.007, vib: [6, 4.7, 0.35], von: -38, bauch: 0.16, drift: 2.4, streu: 2 }), { f, a, x } = V, T0 = tafel('fl0', 4, h => [0, 1, 0.09, 0.07, 0.015][h]), T1 = tafel('fl1', 7, h => [0, 1, 0.24, 0.2, 0.06, 0.05, 0.02, 0.012][h]); let p = 0, s1 = 0, s2 = 0, l = 0, vp = 0;
    for (let j = 0; j * BLOCK < n; j++) { const i0 = j * BLOCK, e = min(n, i0 + BLOCK), g0 = a[j], g1 = a[j + 1]; if (g0 < 2e-5 && g1 < 2e-5) continue; const w = f[j] / sr, m = kl(g0 * 1.15), t = Math.tan(PI * min(0.4, w * 2.02)), q = 0.5, a1 = 1 / (1 + t * (t + q)), a2 = t * a1, a3 = t * a2, hauch = 0.05 + 0.5 * x[j]; vp += TAU * 4.7 * BLOCK / sr; const am = 1 + 0.05 * sin(vp); let g = g0 * am; const st = (g1 * am - g) / BLOCK;
      for (let i = i0; i < e; i++) { const y = p * 2048, k = y | 0, u = y - k, r = R.w(), v3 = r - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; l += 0.6 * (r - l); d[i] += g * ((1 - m) * (T0[k] + (T0[k + 1] - T0[k]) * u) + m * (T1[k] + (T1[k + 1] - T1[k]) * u) + hauch * (v1 * q * 0.9 + (r - l) * 0.12)); g += st; p += w; if (p >= 1) p -= 1; } }
    for (const c of N) if (!c.b) B.rausch(c.t, 0.028, { f: 3300, q: 0.9, a: 0.05 * c.v, an: 0.004, T: 0.03 }); // Zungenstoß
    hp1(d, sr, 200); svf(d, sr, 'lp', 7500, 0.7);
  } },
  schalmei: { pegel: -11.1, spiel(B, N) { quelle(B, verlauf(B, N, { an: 0.035, ab: 0.05, gleit: 0.009, vib: [11, 5.4, 0.28], von: -55, bauch: 0.12, drift: 3.6 }), { tab: (sr, f) => puls(sr, f, 0.17), h0: 2600, h1: 5200, ger: 0.03, gan: 0.12, zit: 0.004, beb: 0.035, bebHz: 27 }); const b = B.d; svf(b, B.sr, 'hp', 330, 0.7); eq(B, [[620, 3, 2], [1120, 9, 2.6], [1750, -3, 2.5], [2900, 8, 3], [4300, 2, 2]]); svf(b, B.sr, 'lp', 6800, 0.6); saett(b, 0.7); hp1(b, B.sr, 120); } },
  // Busine: gerade Naturtrompete, bläst nur Naturtöne. Je lauter, desto schmetternder
  busine: { pegel: -13.5, spiel(B, N) { quelle(B, verlauf(B, N, { an: 0.05, ab: 0.07, gleit: 0.012, vib: [7, 5, 0.4], von: -110, bauch: 0.14, drift: 3 }), { tab: saege, h0: 280, h1: 5200, ger: 0.015, gan: 0.1, zit: 0.003 }); const b = B.d; eq(B, [[480, 3, 1.2], [1250, 6, 1.4], [2300, 3, 1.8]]); svf(b, B.sr, 'hp', 110, 0.7); svf(b, B.sr, 'lp', 7000, 0.6); saett(b, 0.8); hp1(b, B.sr, 60); } },
  // Drehleier: Dauerton aus mehreren Saiten, das Rad dreht hörbar mit; o.schnarr = Zeitpunkte, an denen der Schnarrsteg aufbegehrt
  leier: { pegel: -10.8, spiel(B, N, o = {}) {
    const { sr, R, n } = B; for (const c of N) (c.F || [c.f]).forEach((f, i) => { const S = B.neu(c.d + 0.3), um = o.dreh || 1.05, ph = R.n(); quelle(S, verlauf(S, [{ t: 0, d: c.d, f: cent(f, R.w() * 3), v: 0.8 }], { an: c.weich || 0.35, ab: c.weich || 0.35, vib: [0, 5, 1], von: 0, bauch: 0, drift: 2, streu: 0 }), { tab: saege, h0: 700, h1: 2600, ger: 0.05, gan: 0 }); S.huelle(t => 0.82 + 0.12 * sin(TAU * (t / um + ph)) + 0.06 * sin(TAU * (2 * t / um + ph * 3))); B.misch(S, c.t, c.v * (i ? 0.55 / i ** 0.4 : 0.75)); });
    if (o.schnarr) { const hoch = N[0].F?.at(-1) ?? N[0].f; for (const [t, v] of o.schnarr) { const S = B.neu(0.2); S.ton(0, 0.17, { f: hoch, a: [[0, 0], [0.012, 1], [0.05, 0.7], [0.16, 0]], tab: puls(sr, hoch, 0.08), an: 0.004, ab: 0.03 }); svf(S.d, sr, 'hp', 900, 0.7); peak(S.d, sr, 2300, 8, 2); B.misch(S, t, v * 0.8); } }
    eq(B, [[290, 4, 3], [520, 4, 4], [880, 3, 4], [1500, 2, 2], [2700, 3, 2]]); svf(B.d, sr, 'hp', 70, 0.7); svf(B.d, sr, 'lp', 5200, 0.6);
  } },
  // Portativ: kleine Handorgel mit offenen Pfeifen
  portativ: { pegel: -8.7, spiel(B, N) { const T = tafel('port', 6, h => [0, 1, 0.42, 0.18, 0.12, 0.05, 0.03][h]); for (const c of N) { const f = cent(c.f, B.R.w() * 2), a = c.v * 0.55; B.ton(c.t, c.d + 0.05, { f: [[0, cent(f, -14)], [0.05, f]], a, tab: T, an: 0.045, ab: 0.06 }); B.ton(c.t, 0.05, { f: f * 3, a: a * 0.16, an: 0.004, ab: 0.03 }); B.rausch(c.t, c.d, { f: f * 2, q: 1.5, a: a * 0.07, an: 0.02, T: 9 }); } hp1(B.d, B.sr, 90); svf(B.d, B.sr, 'lp', 5200, 0.7); } },
};
for (const k in SCHLAG) INST[k] = { pegel: { trommel: -1.2, pauke: -4.4, heer: -2.2, schellen: -2, hand: 1, glocke: -4.7 }[k], spiel(B, N) { for (const n of N) SCHLAG[k][n.s || 'D']?.(B, n.t, n.v, n.d || 0.3, n); svf(B.d, B.sr, 'hp', 30, 0.7); } }; // jeder Schlag beginnt mit derselben Halbwelle, das ergäbe sonst Gleichanteil

// Männerchor in zwei Spuren: n Kehlen mit eigenem Zeitgefühl, eigener Stimmung und eigenem Zittern
function chor(sr, sek, R, N, { n = 5, eng = 1, hauch = 0.05, hell = 2300, an = 0.13, weit = 0.7 } = {}) {
  const L = new Bild(sr, sek, R), S = new Bild(sr, sek, R); for (let k = 0; k < n; k++) {
    const B = L.neu(sek), sp = 0.028 * k * R.n() + 0.012 * R.n(), dt = R.w() * 7, gr = R.r(0.95, 1.07), vib = [R.r(10, 24), R.r(4.4, 5.6), 0.35], M = N.map(c => ({ ...c, t: c.t + sp, f: cent(c.f, dt) })), V = verlauf(B, M, { an, ab: 0.16, gleit: 0.035, vib, von: -45, bauch: 0.2, drift: 5, streu: 5 }), cr = sr / BLOCK, at = (A, t) => { const x = t * cr, i = x | 0; return A[i] + (A[i + 1] - A[i]) * (x - i) || 0; }, T = []; let vor = 'm'; for (const c of M) { const l = c.l || 'o'; if (!c.b && c.m) T.push([max(0, c.t - 0.02), c.m], [c.t + 0.05, c.m]); T.push([c.t + (c.m && !c.b ? 0.13 : 0.05), l], [c.t + c.d * 0.8, l]); vor = l; }
    stimme(B, 0, sek, { f0: t => at(V.f, t), a: t => at(V.a, t) * 1.6, gleich: 1, v: T.length ? T : [[0, 'o']], gr, eng, hauch, hell: hell * R.r(0.85, 1.15), oq: 0.62, zitter: 0.006 }); peak(B.d, sr, 2750, 5, 2.4); const p = n > 1 ? (k / (n - 1) * 2 - 1) * weit : 0, w = (p + 1) * PI / 4; L.misch(B, 0, Math.cos(w)); S.misch(B, 0, sin(w));
  } for (const B of [L, S]) { svf(B.d, sr, 'hp', 85, 0.7); mal(B.d, 1 / n ** 0.5); } return [L.d, S.d];
}
INST.chor = { pegel: -17.5, stereo: 1 };

export function spiele(name, noten, sek, sr, seed = 1, o = {}) {
  const I = INST[name], R = new Zufall(seed); if (!I) throw new Error('Instrument fehlt: ' + name); const g = db(I.pegel); if (name === 'chor') return chor(sr, sek, R, noten, o).map(d => mal(d, g)); const B = new Bild(sr, sek, R); if (noten.length) I.spiel(B, noten, o); mal(B.d, g); if (I.decke) zahm(B.d, ...I.decke); return [B.d];
}
// Anschlagspitzen gezupfter Saiten ab a weich unter b drücken: Die ersten Millisekunden wären sonst zehnmal so hoch wie der Ton selbst
function zahm(d, a, b) { for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > a) d[i] = Math.sign(d[i]) * (a + (b - a) * Math.tanh((x - a) / (b - a))); } }
