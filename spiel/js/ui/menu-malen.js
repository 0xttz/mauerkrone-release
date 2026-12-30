// Malwerkstatt des Menüs: Eiche, Eisen, Pergament, Goldgrund, Tuch und Siegel werden zur Laufzeit gezeichnet.
// Stil: Tafelmalerei. Klare Tintenkontur, flächige Farbe, eine Schatten- und eine Lichtseite, Licht von links oben.
import { RNG } from '../core/rng.js';
import { vnoise } from '../core/noise.js';

export const F = {
  tinte: '#1d1712', eicheD: '#2a1c12', eiche: '#4a3320', eicheM: '#6a4a2e', eicheH: '#8f6a43', eisen: '#2b2e31', eisenH: '#5b6167', pergament: '#ecdfc4', pergD: '#d6c39d', pergB: '#a98856', zinnober: '#b23a24', zinnD: '#7c2317', zinnH: '#d8583a',
  lasur: '#2c63ad', lasurD: '#1b3f73', lasurH: '#5c8fd0', gold: '#d9a441', goldD: '#96661c', goldH: '#f6dc94', moos: '#5f8a3a', moosD: '#3a5a26', moosH: '#8fb35a', schnee: '#eef1f0', stein: '#c2b6a0', steinD: '#8d8271', steinH: '#e2d8c4', ziegel: '#b5502f', schiefer: '#5f6b7a', putz: '#ece1c9', haut: '#e3b48c',
};
export const TAU = Math.PI * 2;
export const leinwand = (w, h, s = 1) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s)); const g = c.getContext('2d'); g.scale(s, s); g.lineJoin = g.lineCap = 'round'; return [c, g]; };
const zw = (d, r, s) => (vnoise(d * r, s * 7.3, s) - 0.5) * 2;

// Linienzug verwackeln: Zwischenpunkte alle s Einheiten, Ausschlag a, r = Unruhe
export function zitter(P, a = 1, s = 8, seed = 1, zu = false, r = 0.12) {
  const R = [], n = zu ? P.length : P.length - 1; let d = 0;
  for (let i = 0; i < n; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length], L = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.round(L / s)); for (let j = 0; j < k; j++) { const t = j / k, e = d + L * t; R.push([x0 + (x1 - x0) * t + zw(e, r, seed) * a, y0 + (y1 - y0) * t + zw(e, r, seed + 31) * a]); } d += L; }
  if (!zu) R.push(P[P.length - 1]); return R;
}
// Weiche Kurve durch die Punkte
export function kurve(P, n = 8, zu = false) {
  const R = [], m = P.length, q = i => (zu ? P[(i + m) % m] : P[Math.max(0, Math.min(m - 1, i))]);
  for (let i = 0; i < (zu ? m : m - 1); i++) { const a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2); for (let j = 0; j < n; j++) { const t = j / n, f = o => 0.5 * (2 * b[o] + (c[o] - a[o]) * t + (2 * a[o] - 5 * b[o] + 4 * c[o] - d[o]) * t * t + (3 * b[o] - a[o] - 3 * c[o] + d[o]) * t * t * t); R.push([f(0), f(1)]); } }
  if (!zu) R.push(P[m - 1]); return R;
}
export const zug = (g, P, zu = false) => { g.beginPath(); for (let i = 0; i < P.length; i++) i ? g.lineTo(P[i][0], P[i][1]) : g.moveTo(P[i][0], P[i][1]); if (zu) g.closePath(); };
export const flaeche = (g, P, farbe, kontur = 0, kf = F.tinte) => { zug(g, P, true); if (farbe) { g.fillStyle = farbe; g.fill(); } if (kontur) { g.strokeStyle = kf; g.lineWidth = kontur; g.stroke(); } };
// Federstrich mit an- und abschwellender Breite
export function feder(g, P, w = 2, farbe = F.tinte, seed = 1, spitz = true) {
  const n = P.length; if (n < 2) return; const A = [], B = [];
  for (let i = 0; i < n; i++) { const p = P[Math.max(0, i - 1)], q = P[Math.min(n - 1, i + 1)], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1), b = w * 0.5 * (0.7 + 0.5 * vnoise(i * 0.5, seed, seed)) * (spitz ? Math.min(1, 0.25 + 4 * Math.min(t, 1 - t)) : 1); A.push([P[i][0] - dy / l * b, P[i][1] + dx / l * b]); B.push([P[i][0] + dy / l * b, P[i][1] - dx / l * b]); }
  zug(g, [...A, ...B.reverse()], true); g.fillStyle = farbe; g.fill();
}
export const mix = (a, b, t) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const klar = (hex, a) => hex + Math.round(Math.max(0, Math.min(1, a)) * 255).toString(16).padStart(2, '0');

// ---------- Eiche ----------
// Maserung in ein Rechteck malen (Faser waagerecht). farben: [Grund, dunkel, hell]
export function maserung(g, w, h, { seed = 1, farben = [F.eicheM, F.eicheD, F.eicheH], dichte = 1, aeste = -1, kraft = 1 } = {}) {
  const r = new RNG(seed), [c0, cD, cH] = farben; g.fillStyle = c0; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 3; i++) { const y = r.range(0, h), k = g.createLinearGradient(0, y - h * 0.4, 0, y + h * 0.4), c = r.chance(0.5) ? cH : cD; k.addColorStop(0, klar(c, 0)); k.addColorStop(0.5, klar(c, 0.16 * kraft)); k.addColorStop(1, klar(c, 0)); g.fillStyle = k; g.fillRect(0, 0, w, h); }
  const K = Array.from({ length: aeste >= 0 ? aeste : r.chance(0.65) ? 1 + r.int(2) : 0 }, () => ({ x: r.range(w * 0.12, w * 0.88), y: r.range(h * 0.25, h * 0.75), r: r.range(h * 0.05, h * 0.11) + 1.5 }));
  const flug = (x, y, s) => { let q = y + zw(x + s * 40, 0.006, seed + 3) * h * 0.07 + zw(x, 0.021, seed + 9) * 1.4; for (const k of K) { const dx = (x - k.x) / (k.r * 3.4), dy = y - k.y; q += (dy >= 0 ? 1 : -1) * k.r * 1.5 * Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / (k.r * 3)); } return q; };
  const n = Math.round(h / 3.1 * dichte); for (let j = 0; j < n; j++) { const y = (j + r.next()) * h / n, hell = r.chance(0.3); let x = -r.range(0, w * 0.3); while (x < w) { const L = r.range(w * 0.16, w * 0.75), P = [], m = Math.max(4, Math.round(L / 16)); for (let i = 0; i <= m; i++) { const u = x + L * i / m; P.push([u, flug(u, y, j)]); } feder(g, P, r.range(0.5, hell ? 1.5 : 2.1), klar(hell ? cH : cD, r.range(0.14, hell ? 0.34 : 0.5) * kraft), j + seed); x += L + r.range(4, w * 0.2); } }
  for (const k of K) { for (let i = 4; i > 0; i--) { g.beginPath(); g.ellipse(k.x, k.y, k.r * (0.35 + i * 0.36), k.r * (0.25 + i * 0.2), 0, 0, TAU); g.strokeStyle = klar(cD, 0.45 * kraft); g.lineWidth = 0.9; g.stroke(); } g.beginPath(); g.ellipse(k.x, k.y, k.r * 0.7, k.r * 0.48, 0.2, 0, TAU); g.fillStyle = klar(cD, 0.75 * kraft); g.fill(); }
}
export function nagel(g, x, y, r = 4) { g.beginPath(); g.arc(x + r * 0.25, y + r * 0.4, r * 1.15, 0, TAU); g.fillStyle = 'rgba(12,8,5,.45)'; g.fill(); g.beginPath(); g.arc(x, y, r, 0, TAU); const k = g.createRadialGradient(x - r * 0.4, y - r * 0.5, 0, x, y, r * 1.2); k.addColorStop(0, '#8b9196'); k.addColorStop(0.45, '#484d52'); k.addColorStop(1, '#1b1d1f'); g.fillStyle = k; g.fill(); g.lineWidth = Math.max(0.6, r * 0.18); g.strokeStyle = '#121314'; g.stroke(); }
// Ein Brett: Umriss aus der Säge, Fase oben hell und unten dunkel. spitz: rechte Seite als Wegweiser, links: linke Seite als Wegweiser
export function brett(g, w, h, { seed = 1, spitz = 0, links = 0, farbe = null, naegel = [], dicke = 5, farben, kraft = 1, roh = 1.1 } = {}) {
  const r = new RNG(seed), a = 3, y0 = 2.5, y1 = h - dicke - 2.5, m = (y0 + y1) / 2, f0 = r.range(-2, 2), f1 = r.range(-2, 2);
  const P = [[a + (links || 0) + f0, y0], [w - a - spitz + f1, y0], ...(spitz ? [[w - a, m + r.range(-2, 2)]] : []), [w - a - spitz - f1, y1], [a + (links || 0) - f0, y1], ...(links ? [[a, m + r.range(-2, 2)]] : [])], U = zitter(P, roh, 7, seed, true, 0.09);
  g.save(); g.translate(0, dicke); flaeche(g, U, '#1a110a', 2, '#0f0a06'); g.restore();
  g.save(); g.translate(0, dicke * 0.55); flaeche(g, U, F.eicheD); g.restore();
  zug(g, U, true); g.save(); g.clip(); maserung(g, w, h, { seed: seed * 3 + 1, farben, kraft });
  if (farbe) { g.globalAlpha = 0.86; g.fillStyle = farbe; g.fillRect(0, 0, w, h); g.globalAlpha = 1; const q = new RNG(seed + 5); for (let i = 0; i < w * h / 900; i++) { const x = q.range(0, w), y = q.chance(0.6) ? (q.chance(0.5) ? y0 + q.range(0, 5) : y1 - q.range(0, 6)) : q.range(0, h), L = q.range(5, 34); feder(g, [[x, y], [x + L * 0.5, y + q.range(-1, 1)], [x + L, y]], q.range(0.8, 3), klar(q.chance(0.55) ? F.eicheM : mix(farbe, '#ffffff', 0.2), 0.42), i); } }
  g.lineWidth = 5; g.strokeStyle = 'rgba(255,226,170,.30)'; g.save(); g.translate(0.8, 2.6); zug(g, U, true); g.stroke(); g.restore(); g.lineWidth = 7; g.strokeStyle = 'rgba(16,8,3,.42)'; g.save(); g.translate(-0.8, -3); zug(g, U, true); g.stroke(); g.restore(); g.restore();
  g.lineWidth = 1.7; g.strokeStyle = '#150d07'; zug(g, U, true); g.stroke(); for (const [x, y, s] of naegel) nagel(g, x, y, s || 3.6); return U;
}
// Bretterwand hinter allen Seiten, senkrechte oder waagerechte Dielen
export function wand(g, w, h, { seed = 4, breite = 118, farben = ['#38261a', '#1a110b', '#5a402b'], quer = true } = {}) {
  const r = new RNG(seed), W = quer ? w : h, H = quer ? h : w; g.save(); if (!quer) { g.translate(w, 0); g.rotate(Math.PI / 2); } let y = -r.range(0, breite * 0.5), k = 0;
  while (y < H) { const b = breite * r.range(0.86, 1.14); let x = -r.range(0, W * 0.4); while (x < W) { const L = W * r.range(0.55, 0.95); g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, L, b); g.clip(); maserung(g, L, b, { seed: seed * 91 + k * 7, farben: [mix(farben[0], r.chance(0.5) ? farben[1] : farben[2], r.range(0, 0.22)), farben[1], farben[2]], dichte: 0.62, kraft: 0.8 }); g.fillStyle = 'rgba(255,220,160,.07)'; g.fillRect(0, 1.5, L, 2.5); g.fillStyle = 'rgba(8,4,2,.55)'; g.fillRect(0, b - 4, L, 4); g.fillRect(0, 0, L, 1.2); g.fillRect(L - 1.6, 0, 1.6, b); g.restore(); if (x > 0) { nagel(g, x + 13, y + b * 0.26, 3.4); nagel(g, x + 13, y + b * 0.74, 3.4); nagel(g, x - 13, y + b * 0.26, 3.4); nagel(g, x - 13, y + b * 0.74, 3.4); } x += L; k++; } y += b; }
  g.restore();
}

// ---------- Eisen ----------
export function eisen(g, U, { seed = 1, hell = 1 } = {}) { // geschmiedete Fläche in einem Umriss
  g.save(); g.translate(1.2, 2.6); flaeche(g, U, 'rgba(10,6,4,.5)'); g.restore(); zug(g, U, true); g.save(); g.clip(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of U) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } g.fillStyle = '#34383c'; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  const r = new RNG(seed); for (let i = 0; i < (x1 - x0) * (y1 - y0) / 60; i++) { g.beginPath(); g.ellipse(r.range(x0, x1), r.range(y0, y1), r.range(2, 7), r.range(2, 5), r.range(0, 3), 0, TAU); g.fillStyle = r.chance(0.5) ? `rgba(150,160,168,${0.09 * hell})` : 'rgba(8,9,10,.13)'; g.fill(); }
  g.lineWidth = 3; g.strokeStyle = `rgba(190,198,204,${0.42 * hell})`; g.save(); g.translate(0.8, 1.6); zug(g, U, true); g.stroke(); g.restore(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.save(); g.translate(-0.8, -1.7); zug(g, U, true); g.stroke(); g.restore(); g.restore(); g.lineWidth = 1.4; g.strokeStyle = '#0e0f10'; zug(g, U, true); g.stroke();
}
// Türband mit Lilienende, Länge l nach rechts (dir -1: nach links)
export function beschlag(g, x, y, l, b = 15, dir = 1, seed = 1) {
  g.save(); g.translate(x, y); g.scale(dir, 1); const e = b * 0.5, B = (cx, cy, r, a0, a1, n = 7) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const o = [[0, -e], [l - b * 1.7, -e * 0.62], ...B(l - b * 1.35, -b * 0.92, b * 0.42, 2.4, 5.6), [l - b * 0.75, -e * 0.55], [l - b * 0.25, -e * 0.85], [l + b * 0.55, 0]], U = [...o, ...o.slice(0, -1).reverse().map(([a, c]) => [a, -c])]; eisen(g, zitter(U, 0.5, 6, seed, true), { seed }); for (const f of [0.08, 0.36, 0.66]) nagel(g, (l - b) * f + 4, 0, b * 0.2); g.restore();
}

// ---------- Pergament ----------
export function pergament(g, w, h, { seed = 1, rand = 7, falten = 0, ton = F.pergament, alt = 1, riss = 1 } = {}) {
  const r = new RNG(seed), a = rand, U = zitter([[a, a], [w - a, a], [w - a, h - a], [a, h - a]], rand * 0.62 * riss, 5, seed, true, 0.055).map(([x, y], i) => [x + zw(i, 0.6, seed + 4) * 1.3 * riss, y + zw(i, 0.6, seed + 8) * 1.3 * riss]);
  zug(g, U, true); g.save(); g.clip(); g.fillStyle = ton; g.fillRect(0, 0, w, h); const D = Math.max(w, h);
  for (let i = 0; i < 26; i++) { const x = r.range(0, w), y = r.range(0, h), R = r.range(0.08, 0.3) * D, k = g.createRadialGradient(x, y, 0, x, y, R), c = r.chance(0.5) ? '#fff6df' : r.chance(0.6) ? '#cfae78' : '#b98f57', s = r.range(0.06, 0.17) * alt; k.addColorStop(0, klar(c, s)); k.addColorStop(1, klar(c, 0)); g.fillStyle = k; g.fillRect(x - R, y - R, R * 2, R * 2); }
  const n = Math.min(900, w * h / 420); for (let i = 0; i < n; i++) { const x = r.range(0, w), y = r.range(0, h), L = r.range(3, 16), q = r.range(-0.5, 0.5) + (r.chance(0.2) ? 1.5 : 0); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * L, y + Math.sin(q) * L); g.lineWidth = r.range(0.4, 1); g.strokeStyle = r.chance(0.5) ? 'rgba(120,84,40,.10)' : 'rgba(255,250,235,.20)'; g.stroke(); }
  for (let i = 0; i < 9 * alt; i++) { g.beginPath(); g.arc(r.range(0, w), r.range(0, h), r.range(0.6, 2), 0, TAU); g.fillStyle = 'rgba(110,72,34,.22)'; g.fill(); }
  for (const [b, s] of [[34, 0.10], [18, 0.15], [8, 0.24], [3, 0.42]]) { g.lineWidth = b * 2; g.strokeStyle = `rgba(134,88,40,${s * alt * 0.8})`; zug(g, U, true); g.stroke(); }
  for (let i = 1; i <= falten; i++) { const y = h * i / (falten + 1) + r.range(-3, 3), k = g.createLinearGradient(0, y - 16, 0, y + 16); k.addColorStop(0, 'rgba(120,80,36,0)'); k.addColorStop(0.47, 'rgba(120,80,36,.10)'); k.addColorStop(0.5, 'rgba(90,56,20,.17)'); k.addColorStop(0.53, 'rgba(255,250,232,.26)'); k.addColorStop(1, 'rgba(255,250,232,0)'); g.fillStyle = k; g.fillRect(0, y - 16, w, 32); }
  g.restore(); g.lineWidth = 1.1; g.strokeStyle = 'rgba(92,58,24,.75)'; zug(g, U, true); g.stroke(); return U;
}

// ---------- Goldgrund mit Punzierung ----------
export function goldgrund(g, x, y, w, h, { seed = 3, blatt = 46, punzen = true, hell = 0 } = {}) {
  const r = new RNG(seed); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); const k = g.createLinearGradient(x, y, x + w * 0.3, y + h); k.addColorStop(0, hell ? '#f3d183' : '#e9bf62'); k.addColorStop(0.45, hell ? '#e5b554' : F.gold); k.addColorStop(1, hell ? '#d19a3f' : '#b57f2b'); g.fillStyle = k; g.fillRect(x, y, w, h);
  for (let j = 0; j < h / blatt; j++) for (let i = 0; i < w / blatt; i++) { const a = x + i * blatt + r.range(-2, 2), b = y + j * blatt + r.range(-2, 2); g.fillStyle = r.chance(0.5) ? `rgba(255,236,170,${r.range(0, 0.13)})` : `rgba(120,70,14,${r.range(0, 0.08)})`; g.fillRect(a, b, blatt, blatt); g.fillStyle = 'rgba(255,240,190,.20)'; g.fillRect(a, b, blatt + 3, 1.2); g.fillRect(a, b, 1.2, blatt + 3); if (r.chance(0.16)) { g.fillStyle = 'rgba(150,52,26,.30)'; g.beginPath(); g.ellipse(a + r.range(0, blatt), b + r.range(0, blatt), r.range(1, 5), r.range(0.6, 2), r.range(0, 3), 0, TAU); g.fill(); } }
  if (punzen) for (let j = 0; j * 18 < h; j++) for (let i = 0; i * 18 < w + 18; i++) punze(g, x + i * 18 + (j & 1 ? 9 : 0), y + j * 18 + 9, 1.5); g.restore();
}
export const punze = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = 'rgba(112,66,12,.42)'; g.fill(); g.beginPath(); g.arc(x + r * 0.35, y + r * 0.45, r * 0.6, 0, TAU); g.fillStyle = 'rgba(255,243,196,.75)'; g.fill(); };

// ---------- Tuch: hängendes Banner mit Falten ----------
export function banner(g, w, h, { farbe = F.zinnober, seed = 1, schwanz = 'spitz', borte = true } = {}) {
  const t = Math.min(26, w * 0.3), P = [[2, 0], [w - 2, 0], [w - 3, h - t], ...(schwanz === 'spitz' ? [[w / 2, h - 3]] : schwanz === 'gabel' ? [[w - 4, h - 3], [w / 2, h - t], [4, h - 3]] : [[w - 3, h - 4], [3, h - 4]]), [3, h - t]], U = zitter(P, 1, 9, seed, true, 0.06);
  zug(g, U, true); g.save(); g.clip(); g.fillStyle = farbe; g.fillRect(0, 0, w, h); const n = Math.max(2, Math.round(w / 34)); for (let i = 0; i < n; i++) { const x = (i + 0.5) * w / n + zw(i, 1, seed) * 5, b = w / n * 0.5, k = g.createLinearGradient(x - b, 0, x + b, 0); k.addColorStop(0, 'rgba(0,0,0,0)'); k.addColorStop(0.35, 'rgba(255,240,210,.16)'); k.addColorStop(0.62, 'rgba(20,6,2,.26)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - b, 0, b * 2, h); }
  const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, 'rgba(10,4,2,.45)'); k.addColorStop(0.12, 'rgba(10,4,2,0)'); k.addColorStop(1, 'rgba(10,4,2,.18)'); g.fillStyle = k; g.fillRect(0, 0, w, h); if (borte) { g.lineWidth = 9; g.strokeStyle = klar(borte === true ? F.gold : borte, 0.9); zug(g, U, true); g.stroke(); g.lineWidth = 1.2; g.strokeStyle = borte === true ? klar(F.goldD, 0.9) : 'rgba(30,22,14,.6)'; g.save(); g.translate(w * 0.5, h * 0.5); g.scale(1 - 11 / w, 1 - 11 / h); g.translate(-w * 0.5, -h * 0.5); zug(g, U, true); g.stroke(); g.restore(); } g.restore(); g.lineWidth = 1.6; g.strokeStyle = klar(F.tinte, 0.9); zug(g, U, true); g.stroke();
}
// Wachssiegel mit Mauerkrone
export function siegel(g, x, y, r, { farbe = F.zinnober, seed = 1, bild = krone } = {}) {
  const U = kurve(Array.from({ length: 13 }, (_, i) => { const a = i / 13 * TAU, q = r * (0.93 + 0.13 * vnoise(i * 1.7, seed, seed)); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), 6, true), d = mix(farbe, '#1a0502', 0.5), hl = mix(farbe, '#ffd9b0', 0.5);
  g.save(); g.translate(r * 0.05, r * 0.12); flaeche(g, U, 'rgba(30,10,4,.4)'); g.restore(); flaeche(g, U, farbe); zug(g, U, true); g.save(); g.clip(); g.lineWidth = r * 0.2; g.strokeStyle = klar(hl, 0.5); g.save(); g.translate(r * 0.07, r * 0.09); zug(g, U, true); g.stroke(); g.restore(); g.strokeStyle = klar(d, 0.6); g.save(); g.translate(-r * 0.07, -r * 0.1); zug(g, U, true); g.stroke(); g.restore(); g.restore();
  g.beginPath(); g.arc(x, y, r * 0.68, 0, TAU); g.fillStyle = mix(farbe, '#2a0803', 0.22); g.fill(); g.lineWidth = r * 0.07; g.strokeStyle = klar(d, 0.9); g.stroke(); g.beginPath(); g.arc(x + r * 0.02, y + r * 0.035, r * 0.7, 0.2, 2.6); g.strokeStyle = klar(hl, 0.65); g.lineWidth = r * 0.05; g.stroke();
  // Ein Perlrand aus Punzen, erst wenn ein Abdruck wirklich Platz hat.
  if (r >= 12) {
    const n = r >= 22 ? 32 : 20;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, u = x + Math.cos(a) * r * .8, v = y + Math.sin(a) * r * .8;
      g.moveTo(u + r * .037, v); g.arc(u, v, r * .037, 0, TAU);
    }
    g.fillStyle = klar(hl, .88); g.fill();
  }
  g.save(); g.translate(x, y); g.save(); g.translate(r * 0.03, r * 0.04); bild(g, r * 0.95, klar(d, 0.9)); g.restore(); bild(g, r * 0.95, hl); g.restore(); g.lineWidth = Math.max(0.8, r * 0.035); g.strokeStyle = klar('#2a0803', 0.85); zug(g, U, true); g.stroke();
}
// Mauerkrone als Zeichen, Breite b um den Ursprung
export function krone(g, b, farbe) {
  g.save(); g.scale(b / 28, b / 28); g.beginPath();
  const zinnen = [[-14, -8], [-9.7, -8], [-9.7, -3.2], [-6.9, -3.2], [-6.9, -9.1], [-1.6, -9.1], [-1.6, -3.7], [1.6, -3.7], [1.6, -9.1], [6.9, -9.1], [6.9, -3.2], [9.7, -3.2], [9.7, -8], [14, -8]];
  g.moveTo(-12, 4); g.lineTo(-12, .5); g.lineTo(-14, -1.5);
  for (const [x, y] of zinnen) g.lineTo(x, y);
  g.lineTo(14, -1.5); g.lineTo(12, .5); g.lineTo(12, 4); g.quadraticCurveTo(0, 1, -12, 4); g.closePath();
  g.moveTo(-13, 6); g.quadraticCurveTo(0, 2.8, 13, 6); g.lineTo(13, 9.2); g.quadraticCurveTo(0, 6.5, -13, 9.2); g.closePath();
  g.fillStyle = farbe; g.fill(); g.restore();
}

// ---------- Malgrund an ein Element heften: zeichnet neu, wenn es seine Größe ändert ----------
// WebKit meldet eine Rückkopplung, wenn das Anpassen des Canvas im
// ResizeObserver gleich weitere Größenänderungen des Wegweisers auslöst.
// Gemeinsam vor dem Zeichnen ausführen, auch für neu angehängte Schilder.
const offen = new Set();
function vormerken(el) {
  if (!offen.size) requestAnimationFrame(() => {
    for (const e of offen) if (e.isConnected) e._mal?.();
    offen.clear();
  });
  offen.add(el);
}
const wach = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(L => { for (const e of L) vormerken(e.target); });
export function grund(el, malen, { rand = 0, s = 1 } = {}) {
  const c = document.createElement('canvas'); c.className = 'mm-grund'; c.setAttribute('aria-hidden', 'true'); let lw = 0, lh = 0;
  el._mal = zwang => { const u = parseFloat(getComputedStyle(el).getPropertyValue('--px')) || 1, w = el.offsetWidth, h = el.offsetHeight; if (!w || !h || (!zwang && w === lw && h === lh)) return; lw = w; lh = h; const R = rand * u, d = Math.min(2, devicePixelRatio || 1) * s; c.style.inset = `${-R}px`; c.style.width = `${w + R * 2}px`; c.style.height = `${h + R * 2}px`; c.width = Math.round((w + R * 2) * d); c.height = Math.round((h + R * 2) * d); const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; g.setTransform(d * u, 0, 0, d * u, 0, 0); malen(g, w / u + rand * 2, h / u + rand * 2); };
  el.prepend(c);
  if (wach) { wach.observe(el); vormerken(el); }
  return el;
}
