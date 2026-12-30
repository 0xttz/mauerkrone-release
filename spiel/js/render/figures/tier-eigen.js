// Eigenart der Tiere: Fellfarben und Zeichnungen je Art, Masse fuer Alter und Wuchs, Geweihe, und die Kennung, an der das Material ein Tier erkennt. Reine Werte ohne three.js, gezeichnet wird in tier-fell.js.
// Kennung im Netz (faux.w): VIEH + 2 * Art + Fell. Fell = 1 heisst Haut und Haar in den Farben unten, 0 heisst Horn, Klaue, Auge, Halsband, Schnabel: bleibt, wie es gebacken ist. Pferde haben ihre eigene Kennung (ross-eigen.js)
import { CLS, LAY } from './mesh.js';

export const VIEH = 16, ARTEN = ['kuh', 'ochse', 'hirschkuh', 'hirsch', 'schaf', 'schwein', 'wolf', 'hund', 'dackel', 'katze', 'ratte', 'huhn', 'gans', 'kraehe', 'reiher'], JE = 8;
// Zeichnungen: EIN farbig, SCHECK grosse Platten, RUECKEN heller Rueckenstreif und Bauch, GURT heller Guertel, STROM dunkle Streifen, SATTEL dunkler Ruecken, BLESS weisser Kopf, Brust und Struempfe, SPRENKEL, BRAND helle Laeufe und Fang auf dunklem Fell, MASKE dunkler Fang
const [EIN, SCHECK, RUECKEN, GURT, STROM, SATTEL, BLESS, SPRENKEL, BRAND, MASKE] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
// Je Art acht Tiere: Fell, zweite Farbe, Zeichnung, wie dunkel die Laeufe sind (0..1). Landrassen, keine Zuchtfarben von heute. Zeilen doppelt = haeufiger
export const FELLE = {
  kuh: [['#6f4531', '#cfc3ab', EIN, 0.25], ['#2d2724', '#cbbfa8', SCHECK, 0], ['#a5865b', '#c9b892', EIN, 0.55], ['#784c36', '#cfc3ab', BLESS, 0], ['#8b8274', '#474039', SATTEL, 0.5], ['#643f2d', '#cdc1a9', RUECKEN, 0], ['#6f5339', '#43301f', STROM, 0.45], ['#332a25', '#cdc2ac', GURT, 0]],
  ochse: [['#6b4027', '#cfc3ab', EIN, 0.4], ['#8b8274', '#474039', SATTEL, 0.5], ['#3a2d25', '#9a7a54', EIN, 0.2], ['#9a7b52', '#c9b892', EIN, 0.6], ['#643f2d', '#cdc1a9', RUECKEN, 0], ['#6f5339', '#43301f', STROM, 0.45], ['#784c36', '#cfc3ab', BLESS, 0], ['#2d2724', '#cbbfa8', SCHECK, 0]],
  // Zweite Farbe beim Rotwild: Spiegel, Bauch, Innenseite der Laeufe
  hirschkuh: [['#68492f', '#c8b48c', EIN, 0.30], ['#594232', '#bca882', EIN, 0.40], ['#745537', '#d0bd97', EIN, 0.20], ['#4f3d31', '#b39f7b', EIN, 0.45], ['#665747', '#c4b494', EIN, 0.35], ['#5f3f29', '#c2ab80', EIN, 0.30], ['#70604c', '#cbbb9c', EIN, 0.25], ['#594536', '#bda985', EIN, 0.40]],
  hirsch: [['#6b482e', '#bfa97f', EIN, 0.50], ['#4f3b2d', '#ad9873', EIN, 0.55], ['#694c34', '#c8b48c', EIN, 0.40], ['#66523f', '#b9a888', EIN, 0.50], ['#5a3823', '#b59c70', EIN, 0.50], ['#615241', '#c1b090', EIN, 0.45], ['#5f452f', '#b7a27b', EIN, 0.55], ['#6e5338', '#cab58c', EIN, 0.35]],
  // Beim Schaf ist die zweite Farbe Gesicht und Beine
  schaf: [['#b9ae96', '#b4a48a', EIN, 0], ['#b2a78f', '#39302b', EIN, 0], ['#beb49d', '#866f59', EIN, 0], ['#8a8276', '#3a3430', EIN, 0], ['#b5aa93', '#332b27', EIN, 0], ['#4d3b2f', '#2b2320', EIN, 0], ['#bbb099', '#a8977d', SPRENKEL, 0], ['#6f5a47', '#40342c', EIN, 0]],
  schwein: [['#7b5a48', '#372c27', EIN, 0.2], ['#3d332e', '#b99b86', GURT, 0], ['#b08c77', '#372e2a', SCHECK, 0], ['#43372f', '#7c614c', SATTEL, 0.2], ['#957764', '#33291f', SPRENKEL, 0], ['#7a6250', '#352c27', SATTEL, 0.4], ['#b3927e', '#c9ae9a', EIN, 0], ['#7a5642', '#2e2622', SCHECK, 0.2]],
  wolf: [['#8c8374', '#3d3732', SATTEL, 0], ['#6a6156', '#2d2926', SATTEL, 0], ['#a0937e', '#5a4c3e', SATTEL, 0], ['#6f5a47', '#2e2722', SATTEL, 0], ['#403a35', '#201d1b', SATTEL, 0], ['#7e7364', '#38322d', SATTEL, 0], ['#a9a192', '#66605a', SATTEL, 0], ['#5a5046', '#2a2623', SATTEL, 0]],
  hund: [['#2c2724', '#93633b', BRAND, 0], ['#a07c4c', '#2b2522', MASKE, 0], ['#bfb296', '#553723', SCHECK, 0], ['#6e5138', '#2b221d', STROM, 0], ['#79726a', '#45403c', SPRENKEL, 0], ['#6f4733', '#c7baa0', BLESS, 0], ['#927e5e', '#352b22', SATTEL, 0], ['#c3b69c', '#2c2724', SCHECK, 0]],
  dackel: [['#6c432c', '#3a2418', MASKE, 0], ['#2b2523', '#96653b', BRAND, 0], ['#5f3a24', '#2c1f18', EIN, 0.3], ['#8d6038', '#3a2a1e', SATTEL, 0], ['#6c432c', '#3a2418', EIN, 0], ['#2b2523', '#96653b', BRAND, 0], ['#6e4b32', '#2b211b', STROM, 0], ['#7b5138', '#c0ae90', MASKE, 0]],
  katze: [['#877b69', '#4d443a', STROM, 0], ['#987048', '#7a4823', STROM, 0], ['#2c2928', '#c9bda6', BLESS, 0], ['#6e675d', '#2f2a26', STROM, 0], ['#c6bba3', '#8d5a33', SCHECK, 0], ['#2c2928', '#4a413a', EIN, 0], ['#8d8a84', '#c9c2b4', BLESS, 0], ['#9a7d5a', '#4a3828', STROM, 0]],
  ratte: [['#665c50', '#8a7c6a', EIN, 0], ['#4b433b', '#776a5b', EIN, 0], ['#78695a', '#97886f', EIN, 0], ['#39332e', '#5f554a', EIN, 0], ['#665c50', '#8a7c6a', EIN, 0], ['#5a4a3b', '#857560', EIN, 0], ['#4b433b', '#776a5b', EIN, 0], ['#6f675c', '#8f8370', EIN, 0]],
  // Gefluegel: Zweitfarbe sind Schwingen und Schwanz
  huhn: [['#98673b', '#3a2a22', EIN, 0], ['#cabfa9', '#8f8574', EIN, 0], ['#6f452c', '#2a211d', EIN, 0], ['#b8a077', '#4a392c', SPRENKEL, 0], ['#37302c', '#1f1c1b', EIN, 0], ['#a57440', '#3a2a22', EIN, 0], ['#8d877c', '#4d4842', SPRENKEL, 0], ['#7d5232', '#2f241e', SPRENKEL, 0]],
  gans: [['#cbc5b6', '#c2bbab', EIN, 0], ['#8a8171', '#5f574b', EIN, 0], ['#cdc7b9', '#7c7363', SCHECK, 0], ['#cbc5b6', '#bdb6a6', EIN, 0], ['#7d7566', '#544d43', EIN, 0], ['#cfc9bb', '#8a8171', SATTEL, 0], ['#cbc5b6', '#c2bbab', EIN, 0], ['#958b7a', '#645b4e', EIN, 0]],
  kraehe: [['#17181b', '#101114', EIN, 0], ['#17181b', '#101114', EIN, 0], ['#6d6a66', '#131417', EIN, 0], ['#17181b', '#101114', EIN, 0], ['#1b1b1e', '#121316', EIN, 0], ['#75726d', '#131417', EIN, 0], ['#17181b', '#101114', EIN, 0], ['#17181b', '#101114', EIN, 0]],
  reiher: Array.from({ length: 8 }, (_, i) => [i % 3 === 1 ? '#c9c7bd' : '#747f85', i % 3 === 1 ? '#3a3f44' : '#5d676d', EIN, 0]),
};
// Masse in Ruhelage: Bauch und Ruecken [y], Heck und Bug [z], Haupt ab [y, z], hell = so hell ist das Fell im Netz im Mittel (linear), vorn = Genick [y, z], um das der Kopf der Jungen waechst
export const MASSE = {
  kuh: { r: [0.36, 0.68, -0.44, 0.30], h: [0.50, 0.45], hell: 0.60, g: [0.700, 0.480] }, ochse: { r: [0.38, 0.72, -0.47, 0.32], h: [0.53, 0.48], hell: 0.60, g: [0.742, 0.509] },
  hirschkuh: { r: [0.36, 0.60, -0.32, 0.24], h: [0.70, 0.295], hell: 0.052, g: [0.775, 0.300] }, hirsch: { r: [0.41, 0.69, -0.365, 0.27], h: [0.80, 0.335], hell: 0.052, g: [0.884, 0.342] },
  schaf: { r: [0.18, 0.42, -0.26, 0.16], h: [0.36, 0.205], hell: 0.20, g: [0.440, 0.205] }, schwein: { r: [0.16, 0.41, -0.27, 0.20], h: [0.20, 0.245], hell: 0.70, g: [0.350, 0.240] },
  wolf: { r: [0.23, 0.42, -0.22, 0.19], h: [0.36, 0.262], hell: 0.135, g: [0.430, 0.260] }, hund: { r: [0.19, 0.335, -0.18, 0.155], h: [0.29, 0.210], hell: 0.78, g: [0.350, 0.206] },
  dackel: { r: [0.062, 0.165, -0.13, 0.125], h: [0.125, 0.160], hell: 0.075, g: [0.172, 0.156] }, katze: { r: [0.085, 0.158, -0.10, 0.082], h: [0.140, 0.108], hell: 0.78, g: [0.165, 0.106] }, ratte: { r: [0.018, 0.058, -0.04, 0.03], h: [0.03, 0.042], hell: 0.115, g: [0.050, 0.042] },
  huhn: { r: [0.07, 0.19, -0.11, 0.09], h: [0.20, 0.03], hell: 1, g: [0.225, 0.078] }, gans: { r: [0.09, 0.26, -0.17, 0.14], h: [0.30, 0.05], hell: 0.50, g: [0.395, 0.125] }, kraehe: { r: [0.04, 0.13, -0.09, 0.07], h: [0.12, 0.04], hell: 0.0035, g: [0.135, 0.070] }, reiher: { r: [0.27, 0.40, -0.15, 0.11], h: [0.42, 0.05], hell: 0.20, g: [0.545, 0.110] },
};
export const JUNG = 0.74; // unter dieser Groesse zeichnet das Material ein Jungtier: grosser Kopf, schmaler Leib, keine Hoerner, beim Kitz Flecken, beim Ferkel Streifen

// Kennung in ein fertiges Netz schreiben
export function zeichne(N, art) {
  const a = ARTEN.indexOf(art), u = N.u.slice(), bunt = art !== 'kuh' && art !== 'ochse' && art !== 'schwein' && art !== 'hund' && art !== 'katze'; // diese fuenf trennen Fell und Horn schon im Netz, bei den anderen entscheidet der Ort
  for (let i = 0; i < u.length; i += 12) {
    const k = i / 12 * 8, x = Math.abs(N.f[k]), y = N.f[k + 1], z = N.f[k + 2], auge = u[i] + u[i + 1] + u[i + 2] < 60, band = art === 'dackel' && u[i + 4] === 28 && u[i + 2] > u[i];
    u[i + 11] = VIEH + 2 * a + (auge || band || (bunt ? art === 'hirsch' && geweih(x, y, z) : u[i + 7] === CLS.NONE) ? 0 : 1);
  } return { ...N, u };
}
// Voegel baut beasts.js selbst: ihre Tuchlage sind Federn
export const gefiedert = (d, art) => { const a = VIEH + 2 * ARTEN.indexOf(art), bau = d.make; return { ...d, make: (m, q) => { bau(m, q); for (const v of m.v) v.pat = a + (v.lay === LAY.CLOTH ? 1 : 0); } }; };
// Stangen und Sprossen: alles am Haupt des Hirschs ueber der Stirn, ohne die Lauscher
export const geweih = (x, y, z) => y > 0.937 || y > 0.912 && x < 0.034 && z < 0.345 && x > 0.012;

// ---------- Geweihe: aus dem gebackenen Zwoelfender werden beim Laden drei weitere Koepfe ----------
// Sprossen sind im Netz eigene Stuecke. ohne = Nummern der weggelassenen Sprossen von unten (0 Augsprosse, 1 Eissprosse, 2 Mittelsprosse, 3 und 4 Krone), hoch, breit, dick = Streckung ueber dem Rosenstock
const KOEPFE = [null, { ohne: [1, 3], hoch: 0.80, breit: 0.92 }, { ohne: [0, 1, 2, 3, 4], hoch: 0.46, breit: 0.55 }, { ohne: [], hoch: 1.10, breit: 1.34 }];
export const KOEPFE_ZAHL = KOEPFE.length;
export function haupt(N, art) {
  const K = KOEPFE[art]; if (!K) return N; const n = N.f.length / 8, up = Array.from({ length: n }, (_, i) => i), w = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, ort = new Map(), L = new Map();
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map(c => Math.round(N.f[i * 8 + c] * 2e4)).join(); if (ort.has(k)) up[w(i)] = w(ort.get(k)); else ort.set(k, i); } for (let t = 0; t < N.idx.length; t += 3) for (const j of [1, 2]) up[w(N.idx[t])] = w(N.idx[t + j]);
  for (let i = 0; i < n; i++) { const q = L.get(w(i)) || { i: [], y0: 9, y1: -9, z1: -9, x1: 0, x0: 9 }; L.set(w(i), q); q.i.push(i); const y = N.f[i * 8 + 1]; q.y0 = Math.min(q.y0, y); q.y1 = Math.max(q.y1, y); q.z1 = Math.max(q.z1, N.f[i * 8 + 2]); q.x1 = Math.max(q.x1, Math.abs(N.f[i * 8])); q.x0 = Math.min(q.x0, Math.abs(N.f[i * 8])); }
  const f = N.f.slice(), weg = new Uint8Array(n);
  for (const q of L.values()) { if (q.y0 < 0.90 || q.y1 < 0.94) continue; const stange = q.y1 - q.y0 > 0.25, nr = stange ? -1 : q.y0 < 0.96 ? 0 : q.y0 < 1.03 ? 1 : q.y0 < 1.2 ? 2 : q.x1 > 0.18 ? 3 : 4;
    for (const i of q.i) { if (K.ohne.includes(nr)) weg[i] = 1; const y = f[i * 8 + 1] - 0.914, x = f[i * 8]; f[i * 8 + 1] = 0.914 + y * K.hoch; f[i * 8] = Math.sign(x) * (0.020 + (Math.abs(x) - 0.020) * (1 + (K.breit - 1) * Math.min(1, y / 0.12))); } }
  const idx = []; for (let t = 0; t < N.idx.length; t += 3) if (!weg[N.idx[t]]) idx.push(N.idx[t], N.idx[t + 1], N.idx[t + 2]); return { f, u: N.u, idx: new Uint16Array(idx) };
}

// ---------- Wuchs: Groesse je Tier. wilde Zahl aus dem seed, damit Farbe und Groesse nicht zusammenhaengen ----------
const STREU = { cow: 0.075, ox: 0.05, sheep: 0.09, pig: 0.11, deer: 0.085, stag: 0.08, wolf: 0.08, dog: 0.13, dachshund: 0.06, cat: 0.08, rat: 0.15, goose: 0.06, crow: 0.07, heron: 0.05 };
export const wurf = (seed, k) => { const v = Math.sin(seed * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
export const tierwuchs = (kind, seed) => { const s = STREU[kind]; return s ? 1 - s * 0.6 + 1.6 * s * wurf(seed, 1) : 1; };
