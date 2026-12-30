// Malkasten fuer Koepfe: glatte Flaechen, Pinselstriche mit an- und abschwellender Breite, Gesicht im Dreiviertelprofil und von vorn.
// Eigenes Mass je Kopf: Nullpunkt an der Nasenwurzel, Augen auf y = 0, Kinn bei y = 76, Scheitel bei y = -78. Der Kopf blickt nach links (fern = links, Ohr rechts); gespiegelt wird aussen.
import { mix, at } from './pinsel.js';
export const r1 = v => Math.round(v * 10) / 10;
export const UMR = '#20150e', LIN = '#4a2718';
// Glatte Kurve durch Punkte; [x, y, 1] = Ecke
export function kurve(P, zu = true, k = 0.36) {
  const n = P.length, q = i => zu ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]; let d = `M${r1(P[0][0])} ${r1(P[0][1])}`;
  const tan = (a, b, c) => { const x = c[0] - a[0], y = c[1] - a[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  for (let i = 0; i < (zu ? n : n - 1); i++) { const a = q(i - 1), b = q(i), c = q(i + 1), e = q(i + 2), l = Math.hypot(c[0] - b[0], c[1] - b[1]) * k, t = b[2] ? tan(b, b, c) : tan(a, b, c), u = c[2] ? tan(b, b, c) : tan(b, c, e); d += `C${r1(b[0] + t[0] * l)} ${r1(b[1] + t[1] * l)} ${r1(c[0] - u[0] * l)} ${r1(c[1] - u[1] * l)} ${r1(c[0])} ${r1(c[1])}`; }
  return d + (zu ? 'Z' : '');
}
const punkte = (P, m) => { const n = P.length, q = i => P[Math.max(0, Math.min(n - 1, i))], O = []; for (let i = 0; i < n - 1; i++) { const a = q(i - 1), b = q(i), c = q(i + 1), e = q(i + 2); for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t; O.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t3))); } } O.push(P[n - 1]); return O; };
// Pinselstrich: w groesste Breite, a/b Breite an Anfang und Ende (0..1), m Lage der dicksten Stelle
export function strich(P, f, w = 2, { a = 0, b = 0, m = 0.45, o } = {}) {
  const Q = punkte(P, P.length > 5 ? 3 : 4), n = Q.length, L = [], R = []; for (let i = 0; i < n; i++) { const p = Q[Math.max(0, i - 1)], q = Q[Math.min(n - 1, i + 1)], x = q[0] - p[0], y = q[1] - p[1], l = Math.hypot(x, y) || 1, t = i / (n - 1), e = t < m ? a + (1 - a) * Math.sin(t / m * 1.5708) : b + (1 - b) * Math.sin((1 - t) / (1 - m) * 1.5708), h = w / 2 * e; L.push([Q[i][0] - y / l * h, Q[i][1] + x / l * h]); R.unshift([Q[i][0] + y / l * h, Q[i][1] - x / l * h]); }
  return `<path d="M${[...L, ...R].map(q => `${r1(q[0])} ${r1(q[1])}`).join('L')}Z"${at({ fill: f, opacity: o })}/>`;
}
export const fl = (P, f, o, x) => `<path d="${typeof P === 'string' ? P : kurve(P)}"${at({ fill: f, opacity: o, ...x })}/>`;                       // Flaeche ohne Umriss
export const ma = (P, f, w = 2.4, x) => `<path d="${typeof P === 'string' ? P : kurve(P)}"${at({ fill: f, stroke: UMR, 'stroke-width': w, 'stroke-linejoin': 'round', ...x })}/>`; // Masse mit Umriss
export const zug = (P, f, w = 1.5, o, x) => `<path d="${typeof P === 'string' ? P : kurve(P, false)}"${at({ fill: 'none', stroke: f, 'stroke-width': w, opacity: o, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...x })}/>`; // gleichmaessige Linie
export const kr = (x, y, r, f, o, s) => `<ellipse cx="${r1(x)}" cy="${r1(y)}" rx="${r1(r)}" ry="${r1(s ?? r)}"${at({ fill: f, opacity: o })}/>`;
export const gr = (s, t) => `<g transform="${t}">${s}</g>`;
export const zf = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }; // fester Zufall
const zwischen = (A, B, t) => A.map((p, i) => [p[0] + (B[i][0] - p[0]) * t, p[1] + (B[i][1] - p[1]) * t]);
// Straehnen zwischen zwei Leitlinien gleicher Punktzahl
export const straehnen = (A, B, n, F, w = 2, o = {}) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n + (zf(i + n) - 0.5) * 0.7 / n, u = o.z ?? 1.5, P = zwischen(A, B, t).map((p, j) => [p[0] + (zf(i * 7 + j) - 0.5) * u, p[1] + (zf(i * 13 + j) - 0.5) * u]); return strich(P, F[i % F.length], w * (0.55 + 0.8 * zf(i * 3 + 1)), { a: 0.1, b: 0, m: 0.4, ...o }); }).join('');
// Hautfarben: b Grund, h Licht, s Schatten, d Tiefe, r Roete, l Linie, m Lippen
export const haut = (b, o = {}) => ({ b, h: mix(b, '#fff3d8', 0.5), s: mix(b, '#8a4a2c', 0.34), d: mix(b, '#4a2114', 0.58), r: '#d2614a', l: LIN, m: mix(b, '#a03a30', 0.52), ...o });

// ---------- Stimmungen ----------
//   bi/bg/ba Braue innen/Gipfel/aussen (+ tiefer), eng Brauen zueinander, auf Oberlid, unter Unterlid hoch, blick, laecheln, offen, zaehne, neig Kopfneigung, schulter, falte Stirnfalten, zorn Falten ueber der Nase, roete
export const MIENEN = {
  neutral: { bi: 0, bg: 0, ba: 0, eng: 0, auf: 1, unter: 0, blick: 0, laecheln: 0, offen: 0, neig: 0, schulter: 0, falte: 0, zorn: 0, roete: 1, backe: 0 },
  froh: { bi: -2, bg: -4, ba: -0.5, eng: 0, auf: 0.8, unter: 0.8, blick: 0, laecheln: 6.4, offen: 3.4, zaehne: 1, neig: 2.5, schulter: 0, falte: 0.15, zorn: 0, roete: 1.7, backe: 1.2 },
  zornig: { bi: 7.4, bg: 2.2, ba: -3, eng: 3, auf: 0.8, unter: 0.35, blick: 0, laecheln: -5, offen: 0, neig: -4, schulter: -4, falte: 0, zorn: 1.15, roete: 1.8, backe: 0 },
  besorgt: { bi: -7.4, bg: -2.4, ba: 4, eng: 1, auf: 1.14, unter: -0.1, blick: -0.55, laecheln: -4, offen: 1.8, neig: 4.5, schulter: -2, falte: 1.15, zorn: 0.25, roete: 0.7, backe: 0 },
};
export const miene = (m, o = {}) => { const M = { ...(MIENEN[m] || MIENEN.neutral) }, E = o[m]; if (o.alle) Object.assign(M, Object.fromEntries(Object.entries(o.alle).map(([k, v]) => [k, (M[k] || 0) + v]))); return E ? { ...M, ...E } : M; };

// ---------- Auge ----------
// s = 1 nahes Auge (aussen rechts), -1 fernes; L Lichtseite (1 = Licht von fern/links, -1 gespiegelt)
function auge(x, y, w, s, H, M, o, L) {
  const auf = (o.auf ?? 1) * M.auf * (o['auf' + (s > 0 ? 'N' : 'F')] ?? 1), h1 = w * 0.4 * auf, h2 = w * (0.2 - 0.1 * M.unter) * (o.rund ?? 1), sl = (o.schraeg ?? -1) - M.zorn * 0.6 + (M.bi < -3 ? 1.2 : 0), ix = x - s * w * 0.52, ax = x + s * w * 0.5, iy = y + 1.4, ay = y + sl;
  const O = [[ix, iy], [x - s * w * 0.27, y - h1 * 0.76 + M.zorn * 1.6], [x + s * w * 0.04, y - h1], [x + s * w * 0.32, y - h1 * 0.62 + sl * 0.5], [ax, ay]], Un = [[ax, ay], [x + s * w * 0.26, y + h2 * 0.92], [x - s * w * 0.04, y + h2], [x - s * w * 0.3, y + h2 * 0.8], [ix, iy]];
  const r = w * 0.225, bx = x - s * w * 0.02 + (M.blick + (o.blick || 0)) * w * 0.2 * (s > 0 ? 1 : 0.8), by = y - h1 * 0.22 + (o.hoch || 0), F = o.iris || '#6b4a2a', lh = w * (o.lid ?? 0.24), Lid = O.map(([a, b], i) => [a + s * [-1.4, 0, 0, 0.6, 1.8][i], b - lh * [0.3, 1, 1.12, 0.95, 0.2][i]]), Tief = [[ix - s * 2.4, iy - 1], [x - s * w * 0.3, y - w * 0.62], [x + s * w * 0.1, y - w * 0.68], [ax + s * 3.5, y - w * 0.42], [ax + s * 3, ay + 1]];
  return fl([...O.slice(0, 4), [ax, ay], ...Un.slice(1, 4)], '#efe5d0') + fl([[ax, ay], ...Un.slice(1, 4), [ix, iy], [x, y + 1]], '#c9b498', 0.45) + kr(bx, by, r, mix(F, '#1a0f08', 0.62)) + kr(bx, by + r * 0.08, r * 0.82, F) + kr(bx - L * r * 0.1, by + r * 0.42, r * 0.5, mix(F, '#fff2c8', 0.5), 0.75, r * 0.34) + kr(bx, by, r * 0.45, '#140c07') + kr(bx - L * r * 0.36, by - r * 0.36, r * 0.24, '#fffaf0')
    + `<path d="${kurve([...O, ...Tief.slice().reverse()].map((q, i) => i === 0 || i === 4 || i === 5 || i === 9 ? [q[0], q[1], 1] : q))}" fill="${o.lidFarbe || mix(H.b, H.s, s * L > 0 ? 0.62 : 0.4)}"/>` + fl([...O.slice(0, 4), [ax, ay], ...Lid.slice().reverse()], o.lidLicht || mix(H.b, s * L > 0 ? H.s : H.h, 0.3))
    + fl([[ix, iy, 1], ...Un.slice(1, 4).reverse(), [ax, ay, 1], [ax - s * 1, ay + w * 0.24], [x, y + h2 + w * 0.2], [ix + s * 1, iy + w * 0.16]], mix(H.b, H.r, 0.12))
    + strich(O.map(q => [q[0], q[1] + 0.9]), '#2b1509', w * 0.075, { a: 1, b: 1, o: 0.35 }) + strich([...O, [ax + s * w * (o.wimper ?? 0.06), ay - (o.wimper ? 2.4 : 0.2)]], '#24130a', w * 0.15, { a: 0.25, b: 0.1, m: 0.6 }) + strich(Lid, H.l, w * 0.06, { a: 0.1, b: 0.1, o: 0.8 }) + strich(Un, mix(H.l, H.s, 0.3), w * 0.06, { a: 0.5, b: 0.2, o: 0.9 })
    + (o.sack ? strich([[ix + s * 1, iy + w * 0.17], [x - s * w * 0.05, y + h2 + w * 0.27 * o.sack], [ax - s * 1, ay + w * 0.3 * o.sack]], H.d, 1.5, { o: 0.75 }) : '') + (M.unter > 0.4 || o.kraehen ? [-0.5, 0.35, 1.1].map(q => strich([[ax + s * 2, ay + q * 1.5], [ax + s * w * 0.32, ay + q * w * 0.22]], H.d, 1.1, { a: 0.8, o: 0.3 + 0.35 * (o.kraehen || 0) + 0.2 * M.unter })).join('') : '');
}
// Braue: [innen, Gipfel, aussen] als Versatz zum Auge
const braue = (x, y, w, s, M, o, F) => { const e = s > 0 ? 1 : 0.8, b = o.braue || {}, d = b['d' + (s > 0 ? 'N' : 'F')] || 0, P = [[x - s * (w * 0.62 + M.eng * 0.4 * e), y - 12.5 + (b.i || 0) + M.bi + d * 0.4], [x - s * w * 0.2, y - 16 + (b.g || 0) + M.bi * 0.4 + M.bg * 0.6 + d], [x + s * w * 0.24, y - 17.4 + (b.g || 0) + M.bg + d], [x + s * w * 0.68, y - 12.6 + (b.a || 0) + M.ba + d * 0.6]], br = (b.w || 4.4) * e; return strich(P, F, br, { a: b.spitz ? 0.35 : 0.62, b: 0.08, m: 0.35 }) + (b.haar ? Array.from({ length: 7 }, (_, i) => { const t = i / 6, k = t * 3, j = Math.min(2, k | 0), u = k - j, px = P[j][0] + (P[j + 1][0] - P[j][0]) * u, py = P[j][1] + (P[j + 1][1] - P[j][1]) * u; return strich([[px - s * 1.5, py + br * 0.35], [px + s * (1 + 2.5 * t), py - br * (0.75 - 0.5 * t) - b.haar * zf(i + 5) * 2]], mix(F, i % 2 ? '#ffffff' : '#000000', 0.22), 1.5); }).join('') : ''); };

// ---------- Nase, Mund, Ohr ----------
function nase(H, n, L, M) {
  const l = n.l ?? 0, v = n.v ?? 0, hk = n.hoecker ?? 0, b = n.breit ?? 0, k = n.knolle ?? 0, st = n.stups ?? 0, T = [-11 - v, 25 + l - st], F = [-9 - v, -9], R = [[-7, -11], [-5.5 - v * 0.15, -1], [-7.6 - hk - v * 0.4, 9], [-10 - hk * 0.4 - v * 0.8, 18 + l * 0.7], [-13.5 - v - k, 25.5 + l - st], [-12 - v - k * 0.6, 30.5 + l - st], [-6 - v * 0.6, 32.5 + l]], W = [[4, 33 + l], [9.5 + b, 31 + l], [11 + b, 25.5 + l], [7 + b, 21 + l]];
  const seite = [[1, -8], [-3 - v * 0.1, 2], [-4.5 - hk * 0.6 - v * 0.4, 11], [-6 - v * 0.7, 20 + l], [-7 - v, 28 + l], [-1, 32 + l], [8 + b, 32 + l], [10.5 + b, 26 + l], [7 + b, 19 + l], [6, 8], [7, -2]];
  return (L > 0 ? fl(seite, H.s, 0.72) + fl([[2, -4], [1, 8], [3, 18 + l], [8 + b, 21 + l], [7, 8], [7, -2]], H.d, 0.22) : fl([[-7, -8], [-3, -2], [-4.5 - hk * 0.5, 9], [-7 - v, 20 + l], [-9 - v, 29 + l], [-13 - v - k, 28 + l], [-12 - v, 20 + l], [-9 - hk, 9], [-7, 0]], H.s, 0.95))
    + fl(L > 0 ? [[-5.6, -4], [-3.6, -2], [-5.6 - hk * 0.8 - v * 0.3, 10], [-7.6 - v * 0.8, 20 + l], [-9.5 - v - k * 0.5, 27 + l - st], [-12.6 - v - k * 0.7, 26 + l - st], [-9.4 - v * 0.8, 17 + l], [-7 - hk - v * 0.3, 8]] : [[-2, -4], [1, 0], [0, 12], [2, 20 + l], [-4, 26 + l], [-8 - v, 24 + l - st], [-5 - v * 0.5, 14], [-3 - hk * 0.4, 6]], H.h, 0.9)
    + kr(-9 - v - k * 0.4, 25 + l - st, 2.6 + k * 0.5, mix(H.h, '#ffffff', 0.45), 0.85, 2 + k * 0.4) + (k > 1 || n.rot ? kr(-8 - v, 25 + l, 6.5 + k, H.r, 0.28, 6 + k * 0.6) : '')
    + fl([[-12 - v - k * 0.5, 30 + l - st], [-5 - v * 0.5, 30.5 + l], [2, 30 + l], [8 + b, 31.5 + l], [3, 33.4 + l], [-6 - v * 0.6, 33.6 + l]], H.d, 0.62) + strich([[-3 - v * 0.3, 31.6 + l], [1.5, 29.6 + l], [5.4 + b * 0.6, 31 + l]], '#2c130a', 2.6 + (M.zorn ? 0.7 : 0), { a: 0.3, b: 0.3 }) + strich([[-11 - v - k * 0.4, 31 + l - st], [-9.4 - v * 0.8, 30 + l], [-7.5 - v * 0.6, 31.6 + l]], '#2c130a', 1.7, { a: 0.4, b: 0.3 })
    + strich(R, H.l, 1.9, { a: 0, b: 0.35, m: 0.72 }) + strich(W, H.l, 1.9, { a: 0.4, b: 0, m: 0.4 });
}
function mund(H, o, M, L) {
  const y = 47 + (o.y ?? 0), s = M.laecheln + (o.grund || 0), w = 1 + (o.breit || 0) + (s > 2 ? 0.12 : 0) - (M.offen > 1 && s < 0 ? 0.14 : 0), v = o.voll ?? 1, of = M.offen * (o.offen ?? 1), sf = o.schief || 0, V = o.vorn, mx = V ? 0 : -5, C = [mx, y + 0.6 + (s > 2 ? 0.8 : 0)], A = [(V ? -19 : -17.5) * w, y - s * (V ? 0.7 : 0.62) + (sf < 0 ? sf : 0)], B = [(V ? 19 : 18.5) * w, y - s * 0.72 - (sf > 0 ? sf : 0)], X = V ? [-10, -4, 0, 4, 10] : [-12, -7.5, -4.6, -1.5, 7];
  const obL = [A, [X[0], y - 2.4 * v - s * 0.12], [X[1], y - 4.2 * v], [X[2], y - 3.1 * v], [X[3], y - 4.3 * v], [X[4], y - 2.6 * v - s * 0.2], B], mit = [A, [-11, y + 0.2 + s * 0.02], C, [6, y + 0.4], B], un = [A, [-11, y + 1 + of * 0.8], [-4, y + 1.4 + of], [6, y + 1.2 + of * 0.8], B], utL = [B, [10, y + 4.2 * v + of], [-2, y + 6.8 * v + of], [-10, y + 4.6 * v + of], A], e = H.m, el = mix(e, '#ffe2c4', 0.34), ed = mix(e, '#3a1009', 0.34), ecke = q => [q[0], q[1], 1];
  return fl([[-13, y + 9 + of], [-3, y + 7.5 * v + 1.5 + of], [9, y + 8 + of], [3, y + 12.5 + of], [-8, y + 12.5 + of]], H.s, 0.75)
    + (of > 0.4 ? fl([ecke(A), ...mit.slice(1, 4), ecke(B), ...un.slice(1, 4).reverse()], '#3b120d') + (M.zaehne && of > 1.5 ? fl([[A[0] + 3.5, A[1] + 0.5, 1], ...mit.slice(1, 4), [B[0] - 4, B[1] + 0.6, 1], [6, y + 0.4 + of * 0.62], C.map((c, i) => c + i * of * 0.66), [-11, y + of * 0.55]], '#f3e8d2') : '') : '')
    + fl([ecke(A), ...obL.slice(1, 6), ecke(B), ...mit.slice(1, 4).reverse()], L > 0 ? ed : mix(e, ed, 0.6)) + fl([ecke(A), ...un.slice(1, 4), ecke(B), ...utL.slice(1, 4)], e) + fl([[-9, y + 2.6 * v + of], [-2, y + 2.2 * v + of], [L > 0 ? 3 : 9, y + 2.6 * v + of], [L > 0 ? 0 : 5, y + 4.6 * v + of], [-5, y + 5 * v + of]], el, 0.85)
    + strich(of > 0.4 ? mit : [[A[0] - 1, A[1] - 0.3], ...mit.slice(1, 4), [B[0] + 1.6, B[1] - 0.4]], '#3a140d', of > 0.4 ? 1.6 : 2.3, { a: 0.5, b: 0.6 }) + strich([[B[0] - 0.5, B[1] - 1.6 - s * 0.2], [B[0] + 2.4, B[1] + (s < 0 ? 2.4 : -0.6)], [B[0] + 2.6, B[1] + 3]], H.d, 1.8, { o: 0.75 }) + strich([[A[0], A[1] - 1], [A[0] - 1.6, A[1] + (s < 0 ? 2 : 0)], [A[0] - 1, A[1] + 2.6]], H.d, 1.5, { o: 0.6 });
}
export const ohr = (H, x = 58, y = 6, k = 1) => gr(ma([[-5, -14], [2, -19], [10, -16], [11.5, -6], [8, 4], [4, 13], [-2, 16], [-5, 10]], H.b, 1.9) + fl([[-1, -12], [4, -15], [8, -12], [8, -4], [4, 4], [2, 9], [-1, 10], [1, 0]], H.s, 0.8) + strich([[-1, -11], [4, -14.5], [8, -11], [7.5, -4]], H.l, 1.4) + strich([[1, -5], [4, -3], [3, 3], [0, 6]], H.d, 2), `translate(${x} ${y}) scale(${k})`);

// ---------- Ganzer Kopf (nur Haut und Zuege) ----------
// f: { haut, kontur, k Kiefer, w Wange, kinn, hals, augen, nase, mund, braue: Farbe, alter, hohl, ohr, sommer, narbe, ruß }
export function kopf(f, M, dir = 1) {
  const H = f.haut, L = dir, k = f.k || 0, w = f.w || 0, kl = f.kinn || 0, mo = M.offen * 0.8, a = f.alter || 0, A = f.augen || {}, up = M.backe || 0;
  const K = [[-18, -50], [-27, -34], [-30.5, -15], [-27.5, 0], [-31.5 - w, 12], [-29 - w * 3.6, 30], [-23.5 - w * 3.4 - k * 2.4, 49], [-15 - k * 3.2 - w, 66 + kl + mo], [-5 - k, 75 + kl + mo], [6, 77.5 + kl + mo], [18 + k, 75 + kl + mo], [37 + k * 4 + w * 2, 62 + kl * 0.6 + w * 2], [51 + k * 4 + w * 2, 42 + w * 2], [57 + w, 20], [59, -8], [55, -36], [40, -54], [8, -60]]; for (const i in f.kontur || {}) K[i] = [K[i][0] + f.kontur[i][0], K[i][1] + f.kontur[i][1]];
  const nf = K.slice(9, 15), tief = 76 + kl + mo, s = [];
  if (f.ohr !== 0) s.push(ohr(H, 59, 4, f.ohr || 1));
  s.push(ma(K, H.b, 2.2));
  if (L > 0) { // Licht von der fernen Seite: Ohrseite im Schatten
    s.push(fl([[46, -52], [41, -30], [38, -8], [40, 8], [34 - (f.hohl || 0) * 5, 24], [27 - (f.hohl || 0) * 5, 42], [24, 58], [12, tief - 5], [8, tief + 0.8], [19 + k, tief - 1.6], [36.5 + k * 4 + w * 2, 61 + kl * 0.6 + w * 2], [50.4 + k * 4 + w * 2, 41 + w * 2], [56.4 + w, 20], [58.4, -8], [54.4, -36]], H.s, 0.86));
    s.push(fl([[52, -20], [50, 10], [44, 34], [34, 52], [20, tief - 8], [19 + k, tief - 2], [36 + k * 4 + w * 2, 60.6 + kl * 0.6 + w * 2], [50 + k * 4 + w * 2, 41 + w * 2], [56 + w, 20], [58, -8]], H.d, 0.36));
    s.push(fl([[-17, -47], [-26, -33], [-29.5, -16], [-14, -19], [4, -21], [24, -24], [30, -34], [24, -48], [4, -56]], H.h, 0.75), fl([[-26, 6], [-30.5 - w, 12], [-28 - w * 3.4, 29], [-22 - w * 3, 40], [-17, 30], [-15, 14]], H.h, 0.7), fl([[13, 12], [24, 9], [31, 14], [27, 24], [16, 29], [11, 22]], H.h, 0.62), fl([[-11 - k * 2, tief - 14], [0, tief - 17], [7, tief - 12], [3, tief - 4], [-6 - k, tief - 4]], H.h, 0.62));
  } else { // Licht von der Ohrseite: ferne Gesichtshaelfte im Schatten
    s.push(fl([[-18, -49], [-6, -52], [-9, -34], [-10, -14], [-7, 0], [-12, 14], [-15, 28], [-15, 42], [-9, 56], [-5, tief - 6], [2, tief + 0.6], [-5 - k, tief - 1.5], [-14.5 - k * 3.2 - w, 65.6 + kl + mo], [-23 - w * 3.4 - k * 2.4, 49], [-28.5 - w * 3.6, 30], [-31 - w, 12], [-27, 0], [-30, -15], [-26.5, -34]], H.s, 0.86), fl([[-26, 6], [-22, 20], [-20, 40], [-12, 62], [-14.5 - k * 3.2 - w, 65 + kl + mo], [-23 - w * 3.4 - k * 2.4, 48.5], [-28.5 - w * 3.6, 30], [-31 - w, 12]], H.d, 0.3));
    s.push(fl([[2, -56], [-2, -36], [2, -20], [22, -23], [40, -20], [54, -30], [50, -44], [34, -54]], H.h, 0.75), fl([[14, 13], [28, 8], [46, 4], [55, 14], [50, 30], [38, 40], [24, 34], [13, 26]], H.h, 0.6), fl([[2, tief - 17], [12, tief - 16], [16, tief - 9], [8, tief - 4], [1, tief - 7]], H.h, 0.6), fl([[30, 52], [46, 40], [50 + k * 4 + w * 2, 41 + w * 2], [36 + k * 4 + w * 2, 60.6 + kl * 0.6 + w * 2], [20, tief - 3]], H.s, 0.7));
  }
  if (f.hohl) s.push(fl([[-27, 22], [-20, 26], [-17, 40], [-20, 48], [-24, 42]], H.d, 0.28 * f.hohl), fl([[20, 30], [34, 22], [46, 18], [40, 36], [28, 48], [20, 46]], H.d, 0.26 * f.hohl));
  const rot = (x, y, a, c, o) => [1.12, 0.94, 0.76, 0.58, 0.4].map(q => kr(x, y, a * q, H.r, Math.round(o * 58 * Math.min(1.9, M.roete * (f.roete ?? 1))) / 1000, c * q)).join('');
  s.push(rot(24, 22 - up * 2, 16 + w * 2, 11 + w * 2, 1), rot(-23.5 - w, 22 - up * 2, 8 + w, 11 + w * 2, 1));
  s.push(L > 0 ? Array.from({ length: 9 }, (_, i) => strich([[36 - i * 1.6, 9 + i * 5.6], [30 - i * 1.9, 12 + i * 5.8], [24 - i * 2, 16.5 + i * 5.9]], H.s, 1.7, { a: 0.9, b: 0, m: 0.2, o: 0.6 })).join('') : Array.from({ length: 9 }, (_, i) => strich([[-14 + i * 0.6, 14 + i * 5.4], [-8 + i * 0.9, 16 + i * 5.5], [-2 + i * 1.1, 20 + i * 5.4]], H.s, 1.6, { a: 0.9, b: 0, m: 0.2, o: 0.5 })).join(''));
  s.push(fl([[-28.5, -11], [-18, -15], [-8, -12], [-6, -2], [-14, -3], [-26, -1]], H.s, 0.7), fl([[4, -12], [20, -15], [37, -11], [40, 0], [26, -4], [8, -2]], H.s, 0.6));
  if (f.unter) s.push(f.unter(H, M));
  const ag = A.gross ?? 1; s.push(auge(-17.5, 0, 17.5 * ag, -1, H, M, A, L), auge(21.5, 0, 21.5 * ag, 1, H, M, A, L));
  const g = 0.35 + a * 0.4 + up * 0.35;
  s.push(strich([[11, 24 - up], [18 + up, 31 - up * 1.5], [21.5 + up * 2, 41], [22, 48]], H.d, 1.6 + a * 0.8 + up * 0.7, { a: 0.1, b: 0, m: 0.4, o: Math.min(1, g) }), strich([[-16, 28 - up], [-20 - up * 0.6, 36], [-21, 45]], H.d, 1.3 + a * 0.5 + up * 0.4, { o: Math.min(0.9, g * 0.8) }));
  s.push(nase(H, f.nase || {}, L, M), mund(H, f.mund || {}, M, L));
  if (M.zorn) s.push(strich([[-3.5, -20], [-2.2, -13], [-3.4, -7]], H.d, 2 * M.zorn, { o: 0.9 }), strich([[3.6, -19], [2.4, -13], [3.6, -8]], H.d, 1.8 * M.zorn, { o: 0.85 }), strich([[-6, -5], [0, -3.5], [6, -5.5]], H.d, 1.4 * M.zorn, { o: 0.7 }));
  if (M.falte + a > 0.45) for (const [i, y] of [-27, -33.5, -40].entries()) if (i < 1 + (M.falte + a) * 1.6) s.push(strich([[-21 + i * 2, y + 1.5], [-8, y - 0.8 - M.falte], [8, y + 0.8 - M.falte * 1.5], [26, y - 0.6], [35 - i * 2, y + 1.6]], H.d, 1.5, { o: 0.35 + 0.35 * Math.min(1, M.falte + a * 0.4) }));
  if (a > 0.6) s.push(strich([[-14, 53], [-15, 60], [-12, 66]], H.d, 1.4, { o: 0.4 }), strich([[21, 54], [23, 61], [20, 68]], H.d, 1.6, { o: 0.5 }));
  if (f.grueb) s.push(strich([[1, tief - 9], [0.4, tief - 4]], H.d, 2, { o: 0.7 }));
  if (f.sommer) for (let i = 0; i < 26; i++) { const q = i % 2; s.push(kr((q ? 24 : -20) + (zf(i) - 0.5) * (q ? 24 : 14), 17 + (zf(i + 50) - 0.5) * 13, 0.75 + zf(i + 9) * 0.5, '#9a5a34', 0.7)); }
  if (f.auf) s.push(f.auf(H, M));
  const bf = f.braue || '#5a3a20'; s.push(braue(-17.5, 0, 17.5, -1, M, A, bf), braue(21.5, 0, 21.5, 1, M, A, bf));
  return s.join('');
}
// Hals: vom Kiefer bis in den Kragen, unter dem Kinn im Schatten
export const hals = (H, o = {}) => { const b = o.b ?? 0, u = o.u ?? 112; return ma([[-3 - b, 58], [-4 - b, 84], [-12 - b, u], [60 + b, u], [52 + b, 84], [52 + b * 0.6, 34]], H.b, 2.2) + fl([[-2 - b, 60], [-3 - b, 80], [8, 88], [26, 92], [51 + b, 84], [51 + b * 0.6, 36], [30, 60]], H.d, 0.5) + fl([[24, 84], [34, 70], [51 + b, 60], [51.5 + b, 84], [58 + b, u - 1], [28, u - 1]], H.s, 0.8) + (o.sehne === 0 ? '' : strich([[40 + b * 0.6, 52], [30, 80], [20, u - 6]], H.d, 2, { o: 0.45 })); };
// Kopf genau von vorn (Nullpunkt mittig): Licht von links
export function kopfVorn(f, M) {
  const H = f.haut, k = f.k || 0, kl = f.kinn || 0, mo = M.offen * 0.8, a = f.alter || 0, A = f.augen || {}, N = f.nase || {}, b = N.breit || 0, l = N.l || 0, up = M.backe || 0, tief = 78 + kl + mo, s = [];
  const re = [[8, 77 + kl + mo], [22 + k * 3, 73 + kl + mo], [38 + k * 3.4, 58 + kl * 0.6], [47 + k * 2, 40], [51.5, 20], [53, 0], [52, -20], [46, -44], [30, -58], [6, -61]], K = [...re.map(([x, y]) => [-x, y]).reverse(), ...re];
  if (f.ohr !== 0) s.push(gr(ohr(H, 54, 4), 'scale(-1 1)'), ohr(H, 54, 4));
  s.push(ma(K, H.b, 2.2));
  s.push(fl([[28, -57], [35, -34], [38, -8], [37, 10], [30, 30], [25, 50], [17, tief - 12], [8, tief - 1], [22 + k * 3, 72 + kl + mo], [37.5 + k * 3.4, 57.5 + kl * 0.6], [46.4 + k * 2, 40], [51, 20], [52.4, 0], [51.4, -20], [45.5, -43]], H.s, 0.86), fl([[47, -26], [47, 8], [42, 34], [32, 54], [22, tief - 6], [37.5 + k * 3.4, 57 + kl * 0.6], [46.4 + k * 2, 40], [51, 20], [52.4, 0], [51.4, -20]], H.d, 0.36));
  s.push(fl([[-44, -40], [-49, -20], [-30, -21], [0, -22], [24, -24], [24, -50], [0, -57], [-28, -54]], H.h, 0.72), fl([[-47, 8], [-49, 22], [-42, 38], [-30, 34], [-20, 26], [-22, 12], [-34, 8]], H.h, 0.66), fl([[14, 12], [24, 9], [31, 14], [26, 26], [15, 27]], H.h, 0.45), fl([[-14, tief - 16], [0, tief - 18], [9, tief - 12], [4, tief - 4], [-9, tief - 4]], H.h, 0.6));
  for (const x of [-30, 30]) s.push(...[1.12, 0.94, 0.76, 0.58, 0.4].map(q => kr(x, 22 - up * 2, 15 * q, H.r, Math.round(54 * M.roete * (f.roete ?? 1)) / 1000, 11 * q)));
  s.push(...Array.from({ length: 9 }, (_, i) => strich([[36 - i * 1.6, 9 + i * 5.6], [30 - i * 1.8, 12 + i * 5.8], [24 - i * 1.9, 16.5 + i * 5.9]], H.s, 1.7, { a: 0.9, b: 0, m: 0.2, o: 0.75 })));
  if (f.hohl) for (const q of [-1, 1]) s.push(fl([[q * 22, 30], [q * 36, 22], [q * 47, 18], [q * 42, 38], [q * 32, 52], [q * 24, 48]], H.d, 0.24 * f.hohl));
  s.push(fl([[-40, -11], [-22, -15], [-6, -12], [-7, -1], [-22, -3], [-38, 0]], H.s, 0.6), fl([[40, -11], [22, -15], [6, -12], [7, -1], [22, -3], [38, 0]], H.s, 0.72), auge(-22, 0, 20.5, -1, H, M, A, 1), auge(22, 0, 20.5, 1, H, M, A, 1));
  const g = 0.35 + a * 0.4 + up * 0.35; for (const q of [-1, 1]) s.push(strich([[q * 13, 24 - up], [q * (20 + up), 32 - up * 1.5], [q * (24 + up * 2), 42], [q * 24, 50]], H.d, 1.6 + a * 0.8 + up * 0.7, { a: 0.1, b: 0, m: 0.4, o: Math.min(1, g) }));
  s.push(fl([[4, -9], [3.5, 4], [4.5, 16 + l], [8 + b, 21 + l], [13 + b, 27 + l], [11 + b, 32 + l], [4, 33.5 + l], [2, 26 + l], [1, 8]], H.s, 0.85), fl([[-4, -6], [-3.5, 8], [-5, 20 + l], [-3, 27 + l], [2, 27 + l], [2.5, 18 + l], [1, 6], [1, -6]], H.h, 0.9), kr(-2.4, 25 + l, 2.6, mix(H.h, '#ffffff', 0.45), 0.85, 2.1), fl([[-10 - b, 31 + l], [0, 31.5 + l], [11 + b, 31 + l], [5, 35 + l], [-5, 35 + l]], H.d, 0.6), strich([[-8.5 - b, 31.6 + l], [-5, 30.4 + l], [-2.4, 32.4 + l]], '#2c130a', 2.6, { a: 0.3, b: 0.3 }), strich([[8.5 + b, 31.6 + l], [5, 30.4 + l], [2.4, 32.4 + l]], '#2c130a', 2.6, { a: 0.3, b: 0.3 }));
  s.push(strich([[-9 - b, 21 + l], [-13.5 - b, 26.5 + l], [-11.5 - b, 32 + l], [-7, 32.6 + l]], H.l, 1.9, { a: 0.1, b: 0.3 }), strich([[9 + b, 21 + l], [13.5 + b, 26.5 + l], [11.5 + b, 32 + l], [7, 32.6 + l]], H.l, 2.1, { a: 0.1, b: 0.3 }), strich([[-3, 33.8 + l], [0, 35 + l], [3, 33.8 + l]], H.l, 1.7), strich([[-10, -13], [-6, -4], [-5, 8]], H.l, 1.5, { a: 0.6, o: 0.7 }), strich([[10, -13], [6, -4], [5.5, 10], [6, 18 + l]], H.l, 1.7, { a: 0.6, o: 0.8 }));
  s.push(mund(H, { ...(f.mund || {}), vorn: 1 }, M, 1));
  if (M.zorn) s.push(strich([[-4, -21], [-3, -13], [-4, -6]], H.d, 2.2 * M.zorn, { o: 0.9 }), strich([[4, -21], [3, -13], [4, -6]], H.d, 2.2 * M.zorn, { o: 0.9 }));
  if (M.falte + a > 0.45) for (const [i, y] of [-28, -35, -41].entries()) if (i < 1 + (M.falte + a) * 1.6) s.push(strich([[-30 + i * 3, y + 1.6], [-12, y - 0.8 - M.falte], [12, y - 0.8 - M.falte], [30 - i * 3, y + 1.6]], H.d, 1.5, { o: 0.35 + 0.35 * Math.min(1, M.falte + a * 0.4) }));
  if (f.auf) s.push(f.auf(H, M)); const bf = f.braue || '#5a3a20'; s.push(braue(-22, 0, 20.5, -1, M, A, bf), braue(22, 0, 20.5, 1, M, A, bf)); return s.join('');
}
