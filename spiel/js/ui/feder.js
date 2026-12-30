// Feder und Pinsel: der gemeinsame Strich aller gezeichneten Menübilder.
//   strich()     ein Federzug. Die Breite folgt der Richtung (schräg gehaltene Feder), dem Druck und dem Fortschritt.
//   buendel()    viele Züge derselben Tinte in einer einzigen Füllung, für Schraffen, Wälder und Mauerfugen
//   lavur()      durchscheinende Lavierung: läuft über den Strich und trocknet am Rand dunkler
//   form()       deckende Fläche mit Federkontur, was dahinter liegt, verschwindet
//   papier()     Pergamentgrund bis an den Rand: Fasern, Poren, Falze, ein Wasserfleck
import { RNG } from '../core/rng.js';
import { vnoise } from '../core/noise.js';
import { TAU, zitter, kurve, zug, mix, klar } from './menu-malen.js';

// Wie im Stundenbuch: Eisengallustinte, kühler Schiefer, Azurit, Krapp,
// Grünspan, gelber Ocker, Blattgold und feine Höhungen mit Deckweiß.
export const T = {
  tinte: '#392317', blass: '#886443', papier: '#ecdcbf', hell: '#fff3d8', tief: '#c4a372',
  zinnober: '#a83922', krapp: '#ad472c', lasur: '#254d8a', wasser: '#4779a8',
  moos: '#4c6642', laub: '#839553', tann: '#405d4c', gold: '#cb8d2b',
  ocker: '#cca356', umbra: '#8b6341', grau: '#687e98', holz: '#976039',
  eiche: '#432818', eisen: '#8195ab', stein: '#dcc2a2', putz: '#f6e2c3',
};
export const ERDE = {
  ...T, eicheD: '#2a1c12', eisenH: '#acbfd1', pergament: T.papier,
  zinnD: '#7f201a', zinnH: '#d96848', goldD: '#874d1b', goldH: '#f9dc88',
  steinH: '#f7e3c9', ziegel: T.krapp, schiefer: '#4e6684',
};

// Doppelte Linie mit schmalem Goldgrund und abgesetzten Eckpunzen.
export function bildrand(g, w, h) {
  const d = Math.min(w, h) * .014;
  g.save();
  for (const [e, b, f] of [[.7, 1.18, '#673813'], [.7, .82, T.gold], [.57, .2, '#f3d87d'], [1.65, .15, T.tinte]]) {
    g.strokeStyle = f; g.lineWidth = Math.max(.55, d * b);
    g.strokeRect(d * e, d * e, w - 2 * d * e, h - 2 * d * e);
  }
  for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) {
    g.save(); g.translate(x, y); g.scale(x ? -d : d, y ? -d : d);
    form(g, [[.5, 1.75], [1.75, .5], [3, 1.75], [1.75, 3]], T.lasur, .13);
    form(g, [[1.14, 1.75], [1.75, 1.14], [2.36, 1.75], [1.75, 2.36]], '#ffe594');
    g.restore();
  }
  g.restore();
}
const NX = Math.cos(0.7), NY = -Math.sin(0.7); // Schneide der Feder, rund 40 Grad

// Umriss eines Federzugs an ein Ziel anhängen (Kontext oder Path2D)
function spur(z, P, w, seed, spitz) {
  let L = P; if (P.length < 5) { L = []; for (let i = 0; i < P.length - 1; i++) { const [x0, y0] = P[i], [x1, y1] = P[i + 1], l = Math.hypot(x1 - x0, y1 - y0), k = Math.max(P.length < 3 ? 2 : 1, Math.min(14, Math.round(l / 7))), a = Math.min(0.33, l * 0.018); for (let j = 0; j < k; j++) { const t = j / k, q = i || j ? (vnoise(i * 9 + j * 0.8, seed * 0.37, seed) - 0.5) * 2 * a : 0; L.push([x0 + (x1 - x0) * t - (y1 - y0) / (l || 1) * q, y0 + (y1 - y0) * t + (x1 - x0) / (l || 1) * q]); } } L.push(P[P.length - 1]); }
  const n = L.length, R = []; if (n < 2) return;
  for (let i = 0; i < n; i++) {
    const p = L[i ? i - 1 : 0], q = L[i < n - 1 ? i + 1 : n - 1], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, t = i / (n - 1), schneide = 0.5 + 0.72 * Math.abs(dx / l * NY - dy / l * NX), druck = spitz ? Math.min(1, 0.4 + t * 6) * Math.min(1, 0.16 + (1 - t) * 1.9) : Math.min(1, 0.7 + 3 * Math.min(t, 1 - t));
    const b = w * 0.5 * schneide * druck * (0.78 + 0.44 * vnoise(i * 0.55, seed * 1.3, seed)), nx = -dy / l * b, ny = dx / l * b; i ? z.lineTo(L[i][0] + nx, L[i][1] + ny) : z.moveTo(L[i][0] + nx, L[i][1] + ny); R.push(L[i][0] - nx, L[i][1] - ny);
  }
  for (let i = R.length - 2; i >= 0; i -= 2) z.lineTo(R[i], R[i + 1]); z.closePath();
}
export function strich(g, P, w = 1.3, farbe = T.tinte, seed = 1, spitz = true) { g.beginPath(); spur(g, P, w, seed, spitz); g.fillStyle = farbe; g.fill(); }
export function buendel(g, farbe = T.tinte) { const p = new Path2D(); let n = 1; return { s(P, w = 1, spitz = true) { spur(p, P, w, n++, spitz); return this; }, punkt(x, y, r) { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); return this; }, aus(f = farbe) { g.fillStyle = f; g.fill(p); } }; }
// Geschlossener Umriss: der Zug setzt an einer Ecke an und schließt nicht ganz sauber
export function umriss(g, P, w = 1.3, farbe = T.tinte, seed = 1) { strich(g, [...P, P[0]], w, farbe, seed, false); }

// Lavierung. a: Deckung, rand: Kraft des Trocknungsrands, v: [dx, dy] Versatz gegen den Strich, wolkig: Pigment sammelt sich in Lachen
export function lavur(g, P, farbe, { a = 0.55, rand = 0.5, v = [0.8, 0.6], seed = 1, zittern = 1, wolkig = 0, weich = 0 } = {}) {
  const U = zittern ? zitter(P, zittern, 7, seed, true, 0.1) : P; g.save(); g.translate(v[0], v[1]); g.globalCompositeOperation = 'multiply'; zug(g, U, true); g.fillStyle = klar(farbe, a); g.fill();
  if (rand || wolkig) { g.clip(); if (wolkig) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of U) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const r = new RNG(seed + 7), D = Math.max(x1 - x0, y1 - y0); for (let i = 0; i < wolkig; i++) { const x = r.range(x0, x1), y = r.range(y0, y1), R = D * r.range(0.12, 0.34), k = g.createRadialGradient(x, y, 0, x, y, R); k.addColorStop(0, klar(farbe, a * 0.5)); k.addColorStop(0.75, klar(farbe, a * 0.28)); k.addColorStop(1, klar(farbe, 0)); g.fillStyle = k; g.fillRect(x - R, y - R, R * 2, R * 2); } }
    const d = mix(farbe, '#3a2414', 0.25); zug(g, U, true); g.lineJoin = 'round'; for (const [b, s] of weich ? [[weich * 2, 0.2], [weich, 0.2], [2, 0.34]] : [[5, 0.24], [1.8, 0.6]]) { g.lineWidth = b; g.strokeStyle = klar(d, s * rand); g.stroke(); } }
  g.restore();
}
// Deckfarbe vor der Feder. Lasuren bleiben den durchscheinenden Partien
// vorbehalten, auf Stoff und Mauerwerk stehen die Pigmente unvermischt.
export function form(g, P, farbe, kontur = 0, kf = T.tinte) {
  if (farbe) { zug(g, P, true); g.fillStyle = farbe; g.fill(); }
  if (kontur) umriss(g, P, kontur, kf, Math.round(Math.abs(P[0][0] * 7 + P[0][1])) % 97 + 1);
}
// Schraffe in einem Umriss: parallele Züge in Richtung (dx, dy), Abstand s
export function schraffur(g, P, { dx = 1, dy = 1, s = 2.4, w = 0.7, farbe = T.tinte, seed = 1, luecke = 0.12 } = {}) {
  const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, nx = -uy, ny = ux, r = new RNG(seed); let a0 = 1e9, a1 = -1e9; for (const [x, y] of P) { const a = x * nx + y * ny; a0 = Math.min(a0, a); a1 = Math.max(a1, a); } const B = buendel(g, farbe);
  for (let a = a0 + s * 0.5; a < a1; a += s * r.range(0.8, 1.2)) { const S = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = p[0] * nx + p[1] * ny - a, v = q[0] * nx + q[1] * ny - a; if (u * v < 0) { const t = u / (u - v), x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; S.push(x * ux + y * uy); } } S.sort((x, y) => x - y); for (let i = 0; i + 1 < S.length; i += 2) { if (r.chance(luecke)) continue; const e = S[i + 1] - S[i], b = S[i] + e * r.range(0, 0.06), c = S[i + 1] - e * r.range(0, 0.22); B.s([[ux * b + nx * a, uy * b + ny * a], [ux * c + nx * a, uy * c + ny * a]], w); } }
  B.aus();
}

// ---------- Pergamentgrund ----------
let korn = null; function kornbild() { if (korn) return korn; const c = document.createElement('canvas'); c.width = c.height = 220; const g = c.getContext('2d'), D = g.createImageData(220, 220), r = new RNG(91); for (let i = 0; i < 220 * 220; i++) { const q = r.next(), h = q > 0.5; D.data[i * 4] = h ? 255 : 92; D.data[i * 4 + 1] = h ? 248 : 62; D.data[i * 4 + 2] = h ? 226 : 28; D.data[i * 4 + 3] = Math.abs(q - 0.5) * 34; } g.putImageData(D, 0, 0); return korn = c; }
export function papier(g, x, y, w, h, { seed = 1, ton = T.papier, falze = [], fleck = 1, rand = 1 } = {}) {
  const r = new RNG(seed), D = Math.max(w, h); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = ton; g.fillRect(x, y, w, h);
  for (let i = 0; i < 18; i++) { const X = x + r.range(0, w), Y = y + r.range(0, h), R = D * r.range(0.1, 0.3), k = g.createRadialGradient(X, Y, 0, X, Y, R), c = r.chance(0.5) ? '#f2e8cf' : r.chance(0.6) ? '#b99a66' : '#a5834f', s = r.range(0.07, 0.16); k.addColorStop(0, klar(c, s)); k.addColorStop(1, klar(c, 0)); g.fillStyle = k; g.fillRect(X - R, Y - R, R * 2, R * 2); }
  g.fillStyle = g.createPattern(kornbild(), 'repeat'); g.fillRect(x, y, w, h);
  const A = buendel(g, 'rgba(110,78,40,.13)'), B = buendel(g, 'rgba(250,243,224,.22)'); for (let i = 0; i < Math.min(700, w * h / 1500); i++) { const X = x + r.range(0, w), Y = y + r.range(0, h), l = r.range(6, 26), q = r.range(-0.35, 0.35); (r.chance(0.55) ? A : B).s([[X, Y], [X + Math.cos(q) * l, Y + Math.sin(q) * l]], 0.9); } A.aus(); B.aus();
  const Q = buendel(g, 'rgba(96,64,32,.28)'); for (let i = 0; i < w * h / 9000; i++) { const X = x + r.range(0, w), Y = y + r.range(0, h); for (let j = 0; j < 4; j++) Q.punkt(X + r.range(-14, 14), Y + r.range(-14, 14), r.range(0.25, 0.7)); } Q.aus();
  for (let i = 0; i < fleck; i++) { const X = x + r.range(0.1, 0.9) * w, Y = y + r.range(0.1, 0.9) * h, R = r.range(26, 60), P = kurve(Array.from({ length: 11 }, (_, j) => { const a = j / 11 * TAU, q = R * r.range(0.82, 1.14); return [X + Math.cos(a) * q, Y + Math.sin(a) * q * 0.8]; }), 5, true); lavur(g, P, '#c4a673', { a: 0.16, rand: 0.5, seed: i + seed, weich: 9 }); }
  for (const [art, p] of falze) { const s = art === 's', q = s ? x + p * w : y + p * h, k = s ? g.createLinearGradient(q - 15, 0, q + 15, 0) : g.createLinearGradient(0, q - 15, 0, q + 15); for (const [t, c] of [[0, 'rgba(110,74,34,0)'], [0.46, 'rgba(110,74,34,.13)'], [0.5, 'rgba(84,54,22,.26)'], [0.54, 'rgba(255,249,230,.32)'], [1, 'rgba(255,249,230,0)']]) k.addColorStop(t, c); g.fillStyle = k; s ? g.fillRect(q - 15, y, 30, h) : g.fillRect(x, q - 15, w, 30); }
  if (rand) { const t = Math.min(w, h) * 0.16, S = [[x, y, x + t, y], [x + w, y, x + w - t, y], [x, y, x, y + t], [x, y + h, x, y + h - t]]; for (const [a, b, c, d] of S) { const k = g.createLinearGradient(a, b, c, d); k.addColorStop(0, `rgba(96,62,26,${0.3 * rand})`); k.addColorStop(0.3, `rgba(96,62,26,${0.11 * rand})`); k.addColorStop(1, 'rgba(96,62,26,0)'); g.fillStyle = k; g.fillRect(x, y, w, h); } }
  g.restore();
}
// Fertige Blätter merken: je Name das letzte Bild. Beim Zurückkommen auf eine Seite wird es nur kopiert, neue Größe oder neuer Stand malt neu
const blaetter = new Map();
export function gemerkt(g, w, h, name, stand, malen) {
  const m = g.getTransform(), B = Math.round(w * m.a), H = Math.round(h * m.d), k = `${B}x${H} ${m.a} ${document.fonts?.status} ${stand}`; let b = blaetter.get(name);
  if (b?.k !== k) { const c = document.createElement('canvas'); c.width = B; c.height = H; const q = c.getContext('2d'); q.lineJoin = q.lineCap = 'round'; q.setTransform(m.a, 0, 0, m.d, 0, 0); malen(q); blaetter.set(name, b = { k, c }); } g.save(); g.setTransform(1, 0, 0, 1, m.e, m.f); g.drawImage(b.c, 0, 0); g.restore();
}
