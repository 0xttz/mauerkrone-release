// Nadelbaeume: Kiefer, Fichte, Laerche. Jede Art baut sich je Form (f) und Feinheit (L = 0 nah, 1 mittel, 2 fern).
// Umriss, Buchten und Astrichtungen kommen aus einer eigenen Saat je Form (S), damit der Baum beim Stufenwechsel derselbe bleibt; p.R streut nur Kleines.
import { lin } from './kit.js';
import { LV } from './laubtex.js';
import { lin3 } from './flora-bau.js';
import { RNG } from '../core/rng.js';
import { clamp as cl, lerp, smooth, TAU } from '../core/math.js';

const BARK = { spruce: lin('#57493e'), pine: lin('#5f574f'), pineTop: lin('#a06a45'), larch: lin('#685849'), tot: lin('#6d6357'), reis: lin('#66523f'), grau: lin('#837a6c') };
const bogen = (a, b) => { const d = Math.abs(a - b) % TAU; return d > Math.PI ? TAU - d : d; };
// Buchten: Gauss-Dellen im Umriss, a = Richtung, t = Hoehenanteil der Krone. dt schmal und da breit = halber Quirl fehlt
const buchten = (S, n, tief, halbe = 0) => {
  const a0 = S.range(0, TAU), B = [], sa = S.range(0, TAU); for (let i = 0; i < n; i++) B.push([a0 + i * 2.4 + S.range(-0.5, 0.5), lerp(0.04, 0.86, (i + S.range(0.1, 0.9)) / n), S.range(0.4, 0.75), S.range(0.05, 0.11), S.range(tief * 0.6, tief)]);
  for (let i = 0; i < halbe; i++) B.push([S.range(0, TAU), lerp(0.15, 0.75, (i + S.range(0.2, 0.8)) / halbe), 1.5, 0.035, 0.75]);
  return (a, t) => { let q = 1 + 0.10 * Math.cos(a - sa); for (const b of B) q -= b[4] * Math.exp(-((bogen(a, b[0]) / b[2]) ** 2) - ((t - b[1]) / b[3]) ** 2); return Math.max(0.12, q); };
};
// Ast mit Nadeln: Bahn steigt, haengt durch und hebt die Spitze. Oben ein flaches Dach, darunter ein haengender Vorhang aus Zweigen (halbe Karte), dadurch von oben und von der Seite ein Ast
function ast(p, x, y, z, a, l, w, o) {
  const dx = Math.cos(a), dz = Math.sin(a), px = -dz, pz = dx, n = o.n, k = o.k + p.R.range(0.01, 0.98), c = o.c, fo = o.fold, up = o.up ?? 0.62, sg = p.R.chance(0.5) ? 1 : -1, bend = (o.bend ?? 0.16) * p.R.range(-1, 1), dun = o.dun ?? 0.72, roll = p.R.range(-0.45, 0.45); let A = null, V = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, e = l * t * (1 - 0.10 * o.droop * t), s = l * bend * t * t, X = x + dx * e + px * s, Y = y + l * (o.rise * t - o.droop * t * t + (o.tip || 0) * t * t * t), Z = z + dz * e + pz * s, ao = lerp(o.ao0, 1, t), q = w * 0.5, f = fo * lerp(0.75, 1.15, t), sw = t * 0.7, cc = lin3(c.map(v => v * dun), c, Math.min(1, t * 1.5));
    const at = (d, v) => p.v(X + px * d * q * Math.cos(f), Y - (fo ? Math.abs(d) * q * Math.sin(f) : d * q * roll), Z + pz * d * q * Math.cos(f), [dx * (1 - up) + px * d * 0.3, up, dz * (1 - up) + pz * d * 0.3], t, v, 0, 0, o.lay, ao * (d && fo ? 0.88 : 1), sw, k, cc);
    const row = fo ? [at(-1, 0), at(0, 0.5), at(1, 1)] : [at(-1, 0), at(1, 1)]; if (A) for (let j = 1; j < row.length; j++) p.I.push(A[j - 1], row[j - 1], A[j], A[j], row[j - 1], row[j]); A = row;
    if (o.hang && (!o.grob || i % n === 0)) { const g = o.hang * w * (1 - 0.25 * t), m = cc.map(v => v * 0.80), nn = [dx * 0.75 + px * sg * 0.4, 0.42, dz * 0.75 + pz * sg * 0.4], r = [p.v(X, Y, Z, nn, t, 0.5, 0, 0, o.lay, ao * 0.85, sw, k, m), p.v(X + px * sg * g * 0.2, Y - g, Z + pz * sg * g * 0.2, nn, t, sg > 0 ? 1 : 0, 0, 0, o.lay, ao * 0.62, sw * 1.4, k, m)]; if (V) p.I.push(V[0], r[0], V[1], V[1], r[0], r[1]); V = r; }
  }
}
// Halbmesser je Ecke des Kerns ungleich, sonst liest man einen glatten Pfahl
const zerzaust = (S, seg, lo, hi) => { const z = Array.from({ length: seg }, () => S.range(lo, hi)); return a => z[Math.floor(a / TAU * seg + 0.01) % seg]; };
// dunkler, blickdichter Kern um den Stamm: ein unruhiges Gitter, verdeckt die Rueckseite. rows = [[y, Halbmesserfunktion(a)]]
function kern(p, rows, seg, lay, k, d0, d1, mx = () => [0, 0]) {
  const w = k + 0.5, G = rows.map(([y, r], j) => { const [ox, oz] = mx(y), row = []; for (let i = 0; i <= seg; i++) { const a = (i % seg + (j & 1) * 0.5) / seg * TAU, q = r(a), c = Math.cos(a), s = Math.sin(a), h = j / (rows.length - 1), d = lerp(d0, d1, h); row.push(p.v(ox + c * q, y, oz + s * q, [c * 0.85, 0.5, s * 0.85], 0.25 + 0.5 * (i & 1), 0.3 + 0.4 * (j & 1), 0, 0, lay + 32, lerp(0.42, 0.78, h), 0, w, [d, d, d])); } return row; });
  for (let j = 1; j < G.length; j++) for (let i = 0; i < seg; i++) { const a = G[j - 1][i], b = G[j - 1][i + 1], c = G[j][i + 1], d = G[j][i]; if (j & 1) p.I.push(a, d, b, b, d, c); else p.I.push(a, d, c, a, c, b); }
}
// Wipfeltrieb: zwei gekreuzte stehende Streifen. Sie zeigen nur die vordere Haelfte des Wedels: unten am breitesten, oben spitz. Je ferner die Stufe, desto groesser: Dort traegt er den ganzen Umriss der Spitze. Mit dem schmalen Ansatz stand fern eine Kugel auf einem Stiel
function wipfel(p, x, y, z, h, w, lay, k, g) { for (let i = 0; i < 2; i++) { const a = 0.6 + i * 1.571, c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2, r = k + 0.4, f = [g, g, g], v = [[-1, 0, 0], [1, 0, 1], [1, 1, 1], [-1, 1, 0]].map(([e, t, u]) => p.v(x + e * c, y + t * h, z + e * s, [e * c * 2, 0.7, e * s * 2], lerp(0.40, 1, t), u, 0, 0, lay, 0.7 + 0.3 * t, t * 0.6, r, f.map(v => v * lerp(0.7, 1, t)))); p.I.push(v[0], v[1], v[2], v[0], v[2], v[3]); } }
// ferne Stufe: ein Astpaar als Karte zur Kamera, Mitte auf dem Stamm. Links und rechts verschieden lang, Spitzen haengen, dadurch stimmt der Umriss aus jeder Richtung
function paar(p, x, y, z, ll, lr, h, dr, lay, k, g, dun) {
  const w = k + p.R.range(0.01, 0.98), o = (ox, oy, u, v, c, n, q = n < 0.5 ? 0.75 : 0.15) => p.v(x, y, z, [Math.cos(e) * q, n, Math.sin(e) * q], u, v, ox, oy, lay, u > 0.5 ? 1 : 0.6, u * 0.5, w, [c, c, c]), hi = g, lo = g * dun, e = p.R.range(0, TAU); // Unterkante schaut flacher: im Schatten dunkler, im Winter weniger Schnee
  for (const [s, l] of [[-1, ll], [1, lr]]) { const v0 = p.R.chance(0.5) ? 0 : 1, i = -s * l * 0.14, a = o(i, h * 0.42, 0.10, v0, lo, 0.7), b = o(i, -h * 0.58, 0.10, 1 - v0, lo * 0.88, 0.3), c = o(s * l, -h * 0.58 - dr * l, 1, 1 - v0, hi * 0.86, 0.3), d = o(s * l, h * 0.42 - dr * l, 1, v0, hi, 0.7); p.I.push(a, b, c, a, c, d); }
}
// Winterzweig der Laerche: Faecher zeigt vom Stamm weg, erscheint erst, wenn die Nadeln fallen
const reis = (p, x, y, z, a, l, g) => { const c = Math.cos(a), s = Math.sin(a), e = (l * 0.66 + 0.28) * g, m = l * 0.62; p.card(x + c * m, y - 0.05, z + s * m, [c, 0.12, s], e, LV.TWIG, 5, { rot: 0, ao: 0.9, sw: 0.4, c: BARK.reis }); };
// flache Nadelkarte zur Kamera: breiter als hoch, sonst liest man Kugeln. Links und rechts darf tauschen, oben und unten nicht: Die Quasten sind oben hell
function flach(p, x, y, z, n, s, h, lay, k, ao, c) { const a = p.R.range(-0.30, 0.30), um = p.R.chance(0.5) ? -1 : 1, ca = Math.cos(a), sa = Math.sin(a), w = k + p.R.range(0.01, 0.98), i = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const e = u * s * 0.5, g = v * h * 0.5; return p.v(x, y, z, n, (u * um + 1) / 2, (v + 1) / 2, e * ca - g * sa, e * sa + g * ca, lay, ao, 1, w, c); }); p.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); }

// Duerrstaender: abgestorbene Fichte im Bestand. Grauer Schaft mit gebrochener Spitze, kurze haengende Aststuemmel, keine Nadel
function tot(p, L, S, H, W) {
  const bruch = H * 0.80, x = S.range(-0.25, 0.25), z = S.range(-0.25, 0.25), r = q => lerp(0.19, 0.055, q), auf = y => [x * y / bruch, y, z * y / bruch], P = (y, k) => [...auf(y), k];
  p.tube(L === 2 ? [P(-0.15, 0.2), P(bruch, 0.04)] : [P(-0.2, 0.36), P(0.35, 0.20), P(bruch * 0.55, r(0.55)), P(bruch * 0.97, r(1)), [x + 0.07, bruch + 0.28, z - 0.03, 0.008]], [7, 5, 3][L], LV.BARK, BARK.grau, { ru: 2, rv: 0.6, ao: q => cl(0.6 + q[1] * 0.2, 0.6, 1) });
  const n = [26, 14, 7][L]; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = lerp(1.6, bruch * 0.96, t), a = i * 2.4 + S.range(-0.4, 0.4), l = W * Math.pow(1 - t, 0.6) * S.range(0.35, 1) + 0.25, c = auf(y), dx = Math.cos(a), dz = Math.sin(a), k = [1, 1.3, 1.7][L]; p.tube(L ? [[...c, 0.035 * k], [c[0] + dx * l, y - l * 0.32, c[2] + dz * l, 0.01 * k]] : [[...c, 0.036], [c[0] + dx * l * 0.55, y - l * 0.10, c[2] + dz * l * 0.55, 0.022], [c[0] + dx * l, y - l * 0.36, c[2] + dz * l, 0.008]], 3, LV.BARK, BARK.grau, { ao: 0.85 }); }
}

export const NADEL = {
  // Kiefer: hoher, leicht schiefer Stamm, oben rot, darueber ein aufgeloester Schirm aus ungleichen Tellern auf Starkaesten
  pine(p, L, f) { p.kernSpaet = true;
    const S = new RNG(3000 + f), R = p.R, H = [11.0, 12.0, 11.5][f], W = [2.6, 3.0, 2.8][f], y0 = [7.2, 8.0, 7.6][f], la = S.range(0, TAU), ver = S.range(0.55, 0.9), kn = S.range(0.18, 0.30), ka = la + S.range(1.6, 2.6);
    const X = y => { const t = cl(y / H, 0, 1), b = ver * t * t, k = kn * Math.max(0, 1 - Math.abs(t - 0.6) / 0.4); return [Math.cos(la) * b + Math.cos(ka) * k, y, Math.sin(la) * b + Math.sin(ka) * k]; }, stamm = (y, r) => { const c = X(y); return [c[0], y, c[2], r]; }, rot = t => lin3(BARK.pine, BARK.pineTop, smooth(0.38, 0.68, t));
    // Stamm in zwei Stuecken: unten graue Borke, oben Spiegelrinde
    const m = H * 0.55, se = [7, 5, 3][L]; if (L === 2) p.tube([stamm(-0.15, 0.25), stamm(H * 0.6, 0.12), stamm(H * 0.93, 0.04)], 3, LV.BARK, BARK.pine, { top: BARK.pineTop, ru: 2, rv: 0.5 });
    else { p.tube([stamm(-0.2, 0.35), stamm(0.35, 0.21), stamm(H * 0.30, 0.165), stamm(m, 0.135)].filter((_, i) => !L || i !== 2), se, LV.BARK, BARK.pine, { top: rot(0.55), ru: 2, rv: 0.5, ao: q => cl(0.6 + q[1] * 0.25, 0.6, 1) }); p.tube([stamm(m, 0.135), stamm(H * 0.74, 0.095), stamm(H * 0.95, 0.03)], L ? 4 : 6, LV.BARK, rot(0.6), { top: BARK.pineTop, ru: 1, rv: 0.4, ao: 0.92 }); }
    // Teller [x, y, z, r, Dicke, Ast ab Hoehe]
    const T = [], n = [7, 8, 7][f], a0 = S.range(0, TAU); for (let i = 0; i < n; i++) { const t = i / (n - 1), y = lerp(y0 + 0.35, H - 0.75, Math.pow(t, 0.8)) + S.range(-0.25, 0.25), a = a0 + i * 2.4 + S.range(-0.45, 0.45), q = W * [0.72, 0.60, 0.70, 0.62, 0.50, 0.44, 0.34, 0.26][i] * S.range(0.82, 1.18), r = [0.72, 0.95, 0.88, 1.12, 0.98, 1.05, 0.86, 0.9][i] * S.range(0.85, 1.15) * (W / 2.6), c = X(y); T.push([c[0] + Math.cos(a) * q, y, c[2] + Math.sin(a) * q, r, S.range(0.34, 0.46), Math.max(H * 0.5, y - lerp(0.5, 1.1, S.next()) - q * 0.25)]); }
    const k = X(H - 0.4); T.push([k[0] + S.range(-0.3, 0.3), H - 0.55, k[2] + S.range(-0.3, 0.3), 1.0 * W / 2.6, 0.42, 0]);
    const zacken = T.map(() => { const z = Array.from({ length: 7 }, () => S.range(0.62, 1.22)); return a => { const u = ((a / TAU % 1) + 1) % 1 * 7, i = Math.floor(u) % 7; return lerp(z[i], z[(i + 1) % 7], u - Math.floor(u)); }; });
    // Starkaeste, tote Stummel
    if (L < 2) T.forEach((e, i) => { if (!e[5] || (L && i % 2)) return; const c = X(e[5]), mx = lerp(c[0], e[0], 0.55), mz = lerp(c[2], e[2], 0.55), my = lerp(c[1], e[1], 0.35) + 0.08; p.tube(L ? [[c[0], c[1], c[2], 0.07], [e[0], e[1] - 0.1, e[2], 0.02]] : [[c[0], c[1], c[2], 0.085], [mx, my, mz, 0.06], [e[0], e[1] - 0.05, e[2], 0.02]], L ? 3 : 4, LV.BARK, BARK.pineTop, { ao: 0.75 }); });
    if (!L) for (let i = 0; i < 4; i++) { const y = H * lerp(0.40, 0.64, (i + S.next() * 0.7) / 4), a = S.range(0, TAU), c = X(y), l = S.range(0.35, 0.8); p.tube([[c[0], y, c[2], 0.045], [c[0] + Math.cos(a) * l, y + S.range(-0.05, 0.22), c[2] + Math.sin(a) * l, 0.012]], 3, LV.BARK, BARK.tot, { ao: 0.9 }); }
    // Kerne zuerst, dann Karten
    const seg = [7, 5, 4][L], mitte = X((y0 + H) / 2 - 0.6), w = 3.5; T.forEach((e, i) => {
      if (L === 2 && i % 3) return; const q = [0.56, 0.66, 0.62][L], hoch = e[3] * e[4], P = (a, el, s) => { const c = Math.cos(a) * Math.cos(el), v = Math.sin(el), z = Math.sin(a) * Math.cos(el), g = zacken[i](a) * e[3] * q; return p.v(e[0] + c * g, e[1] + v * hoch * (v > 0 ? 1 : 0.45), e[2] + z * g, [c * 0.8 + (e[0] - mitte[0]) * 0.15, v + 0.35, z * 0.8 + (e[2] - mitte[2]) * 0.15], 0.5 + 0.3 * c, 0.5 + 0.3 * z, 0, 0, LV.PINE + 32, 0.5 + 0.28 * v, 0, w, [s, s, s]); };
      const d = [0.42, 0.50, 0.84][L], top = P(0, 1.57, d * 1.12), bot = P(0, -1.57, d * (L === 2 ? 0.62 : 0.85)), r1 = [], r2 = []; for (let j = 0; j < seg; j++) { const a = (j + i * 0.37) / seg * TAU; r2.push(P(a, -0.12, d * 0.85)); if (!L) r1.push(P(a + 0.3, 0.75, d * 1.05)); }
      for (let j = 0; j < seg; j++) { const u = (j + 1) % seg; p.I.push(bot, r2[j], r2[u]); if (L) p.I.push(top, r2[u], r2[j]); else p.I.push(top, r1[u], r1[j], r1[j], r1[u], r2[u], r1[j], r2[u], r2[j]); }
    });
    // Jeder Teller besteht aus Ballen: Karten draengen sich um deren Mitte und schauen von ihr weg. Dadurch hat jeder Ballen Licht- und Schattenseite, dazwischen bleibt es dunkel. Fern traegt der Umriss, dort genuegt der Teller als Ganzes
    const BALLEN = [5, 3, 1][L], N = [190, 62, 30][L], s0 = [0.96, 1.52, 2.10][L], ges = T.reduce((s, e) => s + e[3] ** 2, 0); let rest = 0; T.forEach((e, i) => {
      rest += N * e[3] ** 2 / ges; const m = Math.round(rest); rest -= m; const v0 = R.range(0, TAU); for (let j = 0; j < m; j++) {
        const u = (j + 0.5) / m, a = v0 + j * 2.4, v = lerp(0.95, -0.22, u), c = Math.sqrt(1 - v * v), los = j % 7 === 3 ? R.range(1.12, 1.42) : 1, g = e[3] * zacken[i](a) * lerp(0.86, 1.04, u) * (L === 2 ? 0.8 : 1) * los, nx = Math.cos(a) * c, nz = Math.sin(a) * c, x = e[0] + nx * g, y = e[1] + v * e[3] * e[4] + R.range(-0.08, 0.08) - (los - 1) * 0.5, z = e[2] + nz * g, hoch = cl((y - y0) / (H - y0), 0, 1), li = cl(0.5 + 0.5 * v, 0, 1), h = lerp(0.66, 1.06, 0.6 * li + 0.4 * hoch) * R.range(0.90, 1.10), s = s0 * R.range(0.78, 1.22) * (los > 1 ? 0.8 : 1);
        if (L === 2) { flach(p, x, y, z, [nx * 0.7 + (x - mitte[0]) * 0.22, v * 0.8 + 0.42, nz * 0.7 + (z - mitte[2]) * 0.22], s, s * R.range(0.56, 0.72), LV.PINE, 3, lerp(0.45, 1, 0.65 * li + 0.35 * hoch), [h, h, h * 0.98]); continue; }
        const b = v0 + Math.round((a - v0) / TAU * BALLEN) / BALLEN * TAU, bw = e[3] * zacken[i](b) * 0.62, bx = e[0] + Math.cos(b) * bw, bz = e[2] + Math.sin(b) * bw, by = e[1] + e[3] * 0.10 * Math.cos(b * 3 + i), zu = los > 1 ? 0 : 0.34, X2 = lerp(x, bx, zu), Z2 = lerp(z, bz, zu), rand = cl(Math.hypot(X2 - bx, Z2 - bz) / (e[3] * 0.62), 0, 1), Y2 = y + (by - e[1]) + e[3] * 0.20 * (1 - rand * rand) * (v > 0 ? 1 : 0.3), oben = smooth(-0.15, 0.85, v), g2 = lerp(0.46, 1.22, 0.55 * oben + 0.25 * (1 - rand) * oben + 0.20 * hoch) * R.range(0.86, 1.14);
        flach(p, X2, Y2, Z2, [(X2 - bx) / e[3] * 1.5 + (bx - e[0]) * 0.25, v * 0.9 + 0.35, (Z2 - bz) / e[3] * 1.5 + (bz - e[2]) * 0.25], s, s * R.range(0.56, 0.72), LV.PINE, 3, lerp(0.42, 1, 0.75 * oben + 0.25 * hoch), [g2, g2, g2 * lerp(1.06, 0.94, oben)]);
      }
    });
  },
  // Fichte: einzelne haengende Aeste in versetzten Quirlen um einen dunklen, schmalen Kern. Form 1 = schlank im Bestand, Form 2 = freistehend bis zum Boden
  spruce(p, L, f) {
    const S = new RNG(f), R = p.R, H = [13.0, 13.8, 12.2, 12.4][f], W = [2.3, 2.0, 2.6, 1.7][f], y0 = [1.6, 2.4, 0.9, 2][f], um = buchten(S, 9, 0.36, 1), prof = t => Math.pow(1 - t, 0.80) * smooth(-0.35, 0.14, t) * 0.95 + 0.07;
    if (f === 3) return tot(p, L, S, H, W);
    p.tube(L === 2 ? [[0, -0.15, 0, 0.22], [0, H * 0.5, 0, 0.07]] : [[0, -0.2, 0, 0.38], [0, 0.35, 0, 0.21], [0, H * 0.45, 0, 0.10], [0, H - 0.9, 0, 0.015]], [7, 5, 3][L], LV.BARK, BARK.spruce, { ru: 2, rv: 0.6, ao: q => cl(0.5 + q[1] * 0.2, 0.5, 0.8) });
    const yt = t => lerp(y0, H - 0.75, Math.pow(t, 0.92)), rows = [], K = [6, 4, 3][L], ks = [5, 4, 4][L], kq = [0.17, 0.18, 0.27][L], Z = new RNG(70 + f); for (let i = 0; i <= K; i++) { const t = i / K, z = zerzaust(Z, ks, 0.72, 1.28); rows.push([lerp(y0 + 0.1, H - 0.9, t) - (i ? 0.2 : 0), a => W * prof(t) * kq * (i && i < K ? z(a) : 0.35) + 0.015]); }
    kern(p, rows, ks, LV.SPRUCE, 0, [0.24, 0.26, 0.32][L], [0.42, 0.44, 0.50][L]);
    // Inneres der Krone: dunkle Astpaare zur Kamera, sie verdecken Schaft und Himmel zwischen den Quirlen
    let innen = []; if (L < 2) { const n = [15, 8][L], von = p.I.length; for (let i = 0; i < n; i++) { const t = (i + 0.3) / n, l = a => W * prof(t) * um(a, t) * R.range(0.42, 0.66) + 0.14; paar(p, 0, yt(t) + R.range(-0.15, 0.15), 0, l(3.1), l(0), (H - y0) / n * [1.75, 1.7][L], lerp(0.60, 0.25, t), LV.SPRUCE, 0, lerp(0.26, 0.44, t) * R.range(0.88, 1.12), 0.7); } innen = p.I.splice(von); } // nach den Aesten zeichnen: was die verdecken, rechnet niemand
    if (!L) for (let i = 0; i < (f === 2 ? 2 : 7); i++) { const y = lerp(0.9, y0 + 0.3, S.next()), a = i * 2.4 + S.next(), l = S.range(0.4, 1.1); p.tube([[0, y, 0, 0.035], [Math.cos(a) * l, y - l * 0.18, Math.sin(a) * l, 0.008]], 3, LV.BARK, BARK.tot, { ao: 0.7 }); }
    if (L === 2) for (let i = 0; i < 14; i++) { const t = 0.92 * i / 13, h = W * lerp(1.16, 0.62, t), l = a => W * prof(t) * (0.35 + 0.65 * um(a, t)) * R.range(0.90, 1.32) * lerp(1, 0.86, smooth(0.5, 0.7, t)) + 0.12; paar(p, 0, yt(t) + R.range(-0.22, 0.22), 0, l(3.1), l(0), h, lerp(0.45, 0.10, t), LV.SPRUCE, 0, lerp(0.68, 0.80, t) * R.range(0.92, 1.08), 0.62); }
    const N = [21, 11, 3][L]; for (let i = 0; i < N; i++) {
      const t0 = i / (N - 1), gap = 1 / (N - 1), m = Math.round(lerp([8, 6, 4][L], [5, 4, 3][L], t0)), a0 = i * 2.4;
      for (let q = 0; q < m; q++) {
        const a = a0 + (q + R.range(-0.22, 0.22)) * TAU / m, t = cl(t0 + R.range(-0.62, 0.62) * gap * (L ? 0.7 : 1), 0, 1), l = W * prof(t) * um(a, t) * R.range(0.80, 1.22) + 0.10, g = R.range(0.80, 1.06) * lerp(0.84, 1.02, t), jung = smooth(0.5, 1, t);
        ast(p, 0, yt(t), 0, a, l, (l * 0.52 + 0.36) * [1, 1.25, 1.75][L], { n: L === 2 ? 1 : 2, grob: L, k: 0, lay: LV.SPRUCE, fold: 0, hang: [0.80, 0.84, 0][L], rise: L === 2 ? R.range(-0.62, -0.30) + jung * 0.2 : lerp(0.02, 0.50, jung) + R.range(-0.10, 0.10), droop: L === 2 ? 0 : lerp(0.74, 0.55, jung), tip: L === 2 ? 0 : 0.24, ao0: 0.4, up: lerp(0.62, 0.5, t), c: [g, g, g], dun: 0.55 });
      }
    }
    p.I.push(...innen); wipfel(p, 0, H - [2.2, 3.4, 5.2][L], 0, [2.25, 3.45, 5.25][L], [0.95, 1.9, 2.8][L] * W / 2.3, LV.SPRUCE, 0, 0.95);
  },
  // Laerche: duenne, fast waagrechte Aeste mit aufgebogener Spitze und haengenden Zweigen, durchscheinend, Wipfel krumm. Im Winter bleiben Stamm und Zweigwerk
  larch(p, L, f) {
    const S = new RNG(5000 + f), R = p.R, H = [12.0, 12.8, 12.4][f], W = [2.0, 1.8, 1.9][f], y0 = 3.0, um = buchten(S, 8, 0.38, 1), prof = t => Math.pow(1 - t, 0.70) * smooth(-0.45, 0.16, t) * 0.92 + 0.10, ka = S.range(0, TAU), ku = S.range(0.25, 0.5), X = y => { const t = Math.max(0, y / H - 0.45) / 0.55; return [Math.cos(ka) * ku * t * t, Math.sin(ka) * ku * t * t]; }, st = (y, r) => { const c = X(y); return [c[0], y, c[1], r]; };
    p.tube(L === 2 ? [st(-0.15, 0.20), st(H * 0.5, 0.08), st(H - 0.8, 0.015)] : [st(-0.2, 0.34), st(0.35, 0.18), st(H * 0.45, 0.10), st(H * 0.75, 0.045), st(H - 0.6, 0.012)], [7, 5, 3][L], LV.BARK, BARK.larch, { ru: 2, rv: 0.6, ao: q => cl(0.6 + q[1] * 0.2, 0.6, 1) });
    const K = [5, 3, 2][L], ks = [4, 4, 4][L], Z = new RNG(90 + f), rows = []; for (let i = 0; i <= K; i++) { const t = i / K, z = zerzaust(Z, ks, 0.65, 1.35); rows.push([lerp(y0 + 0.3, H - 1.0, t), a => W * prof(t) * 0.13 * (i && i < K ? z(a) : 0.3) + 0.015]); } kern(p, rows, ks, LV.LARCH, 5, 0.32, 0.50, X); // schmaler Kern: verdeckt den nackten Mast und faellt mit den Nadeln
    let innen = []; if (L < 2) { const n = [14, 7][L], von = p.I.length; for (let i = 0; i < n; i++) { const t = (i + 0.3) / n, y = lerp(y0, H - 0.8, t), c = X(y), l = a => W * prof(t) * um(a, t) * R.range(0.42, 0.70) + 0.14; paar(p, c[0], y + R.range(-0.2, 0.2), c[1], l(3.1), l(0), (H - y0) / n * [1.7, 1.65][L], lerp(0.45, 0.15, t), LV.LARCH, 5, lerp(0.32, 0.48, t) * R.range(0.88, 1.12), 0.75); } innen = p.I.splice(von); }
    if (L === 2) for (let i = 0; i < 11; i++) { const t = 0.90 * i / 10, y = lerp(y0, H - 0.8, t), c = X(y), l = a => W * prof(t) * (0.35 + 0.65 * um(a, t)) * R.range(0.80, 1.32) + 0.14; paar(p, c[0], y + R.range(-0.28, 0.28), c[1], l(3.1), l(0), W * lerp(0.95, 0.55, t), lerp(0.25, 0.02, t), LV.LARCH, 5, lerp(0.56, 0.66, t) * R.range(0.92, 1.08), 0.8); if (i < 9) reis(p, c[0], y, c[1], i * 2.4, W * prof(t), 1.25); }
    if (!L) for (let i = 0; i < 5; i++) { const y = S.range(1.4, y0 + 0.2), a = i * 2.4 + S.next(), l = S.range(0.3, 0.9); p.tube([[0, y, 0, 0.035], [Math.cos(a) * l, y + 0.02, Math.sin(a) * l, 0.008]], 3, LV.BARK, BARK.tot, { ao: 0.8 }); }
    const N = [20, 11, 3][L]; for (let i = 0; i < N; i++) {
      const t0 = i / (N - 1), gap = 1 / (N - 1), m = Math.round(lerp([7, 6, 4][L], [5, 4, 3][L], t0)), a0 = i * 2.4;
      for (let q = 0; q < m; q++) {
        const a = a0 + (q + R.range(-0.26, 0.26)) * TAU / m, t = cl(t0 + R.range(-0.7, 0.7) * gap, -0.06, 1), l = W * prof(t) * um(a, t) * R.range(0.66, 1.26) + 0.10, y = lerp(y0, H - 0.8, t), c = X(y), g = R.range(0.78, 1.02) * lerp(0.86, 0.98, t), o = { n: L === 2 ? 1 : 2, grob: L, k: 5, fold: 0, rise: L === 2 ? R.range(-0.45, -0.1) : lerp(0.10, 0.45, t * t) + R.range(-0.08, 0.08), droop: L === 2 ? 0 : R.range(0.34, 0.62), tip: L === 2 ? 0 : 0.36, bend: 0.32, ao0: 0.6, up: 0.6 }, w = (l * 0.46 + 0.36) * [1, 1.45, 1.9][L];
        ast(p, c[0], y, c[1], a, l, w, { ...o, lay: LV.LARCH, hang: [0.95, 0.95, 0][L], c: [g, g, g], dun: 0.72 });
        if (!L && q % 3 === 0 && l > 0.7) p.tube([[c[0], y, c[1], 0.035], [c[0] + Math.cos(a) * l * 0.8, y + l * 0.02, c[1] + Math.sin(a) * l * 0.8, 0.008]], 3, LV.BARK, BARK.larch, { ao: 0.8 });
        if (L < 2 && (q + i) % 5 < 2) reis(p, c[0], y, c[1], a, l, L ? 1.15 : 1);
      }
    }
    p.I.push(...innen); const c = X(H); wipfel(p, c[0], H - [2.0, 3.0, 4.8][L], c[1], [2.0, 3.0, 4.8][L], [0.85, 1.6, 2.4][L] * W / 2, L ? LV.SPRUCE : LV.LARCH, 5, 0.9); // fern der dichtere Fichtenwedel: Die lockeren Laerchenbueschel loesen sich in der Verkleinerung auf
  },
};
