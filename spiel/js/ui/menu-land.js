// Zeichenschatz der alten Landkarten: Berge, Wald, Wasser, Häuser und Burgen als Federzeichnung mit Lavierung,
// für Kampagnenkarte, Wegbilder, Kalenderblätter und Ladebild. Strich und Farbe kommen aus feder.js.
// Alle Figuren stehen mit der Mitte ihrer Unterkante auf (x, y). Licht von links oben.
import { fenster as spitzbogen } from './menu-stein.js';
import { RNG } from '../core/rng.js';
import { vnoise } from '../core/noise.js';
import { TAU, zitter, kurve, zug, mix, klar } from './menu-malen.js';
import { T, strich, buendel, umriss, lavur, form, schraffur } from './feder.js';

const poly = (g, P, f, k = 1) => form(g, P, f, k), P2 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const SCHATTEN = 'rgba(74,50,28,.26)', TIEF = '#2a1d13';
export const rechteck = (g, x, y, w, h, f, k = 1) => poly(g, P2(x, y, w, h), f, k);
const fuell = (g, P, f) => { zug(g, P, true); g.fillStyle = f; g.fill(); };

// ---------- Natur ----------
// Der Grund der erzählenden Bilder. Die eigentlichen Landkarten bleiben
// auf hellem Pergament, damit Routen, Zeugnisse und Ortsnamen lesbar sind.
export function himmel(g, x, y, w, h, { zeit = 1, seed = 1, sanft = false } = {}) {
  const rand = y + h * .49, r = new RNG(73 + seed);
  const k = g.createLinearGradient(0, y, 0, y + h);
  const feld = ['#9aaa69', '#939650', '#b48a3b', '#e3e3da'][zeit] || T.laub;
  k.addColorStop(0, sanft ? '#486e9a' : '#1c479a');
  k.addColorStop(.24, zeit === 3 ? '#7a98c5' : '#567fc1');
  k.addColorStop(.47, zeit === 3 ? '#d9e3ee' : '#a6bdd1');
  k.addColorStop(.58, mix(feld, T.hell, .46));
  k.addColorStop(1, feld);
  g.save();
  g.globalAlpha *= sanft ? .75 : .94;
  g.fillStyle = k; g.fillRect(x, y, w, h);
  const weiss = buendel(g, '#fff5db99');
  for (let i = 0; i < 4; i++) {
    const a = x + w * (i + r.range(.26, .74)) / 4, b = y + h * r.range(.105, .29);
    const q = Math.min(.13 * w, .29 * h) * r.range(.74, 1.1);
    // Aufgerollte weiße Wolkenbänder aus feinen Deckweißstrichen.
    for (let j = 0; j < 3; j++) {
      const t = j * .022;
      const K = [[-.54, t], [-.24, t - .03], [-.16, t - .1], [-.03, t - .08], [.1, t - .17], [.24, t - .18], [.32, t - .11]];
      weiss.s(kurve(K.map(([u, v]) => [a + u * q, b + v * q]), 4), q * .011);
      weiss.s([[a - q * (.28 - t), b + q * t], [a + q * .04, b + q * (t - .025)], [a + q * .55, b - t * q]], q * .012);
    }
  }
  if (zeit === 3) for (let i = 0; i < 64; i++) weiss.punkt(r.range(x, x + w), r.range(y, rand), r.range(.25, 1.1));
  weiss.aus();
  const hell = buendel(g, '#f3db8e91'), dunkel = buendel(g, '#59462861');
  for (let i = 0; i < 5; i++) {
    const X = x + w * (i - .1) / 4, H = h * r.range(.05, .13);
    const K = kurve([[X - w * .26, rand + .09 * h], [X - w * .1, rand - H * .56], [X, rand - H], [X + w * .09, rand - H * .82], [X + w * .26, rand + .09 * h]], 8);
    const verlauf = g.createLinearGradient(0, rand - H, 0, rand + .09 * h);
    verlauf.addColorStop(0, i % 2 ? '#7495b8' : '#829eb7');
    verlauf.addColorStop(1, '#adc2ce00');
    fuell(g, K, verlauf);
    hell.s(K, .9);
    dunkel.s(K.slice(16), 1.2);
  }
  dunkel.aus(); hell.aus(); g.restore();
}

// Blattbüschel statt regelmäßiger Punkte. Die Farbe des Standorts bleibt
// bestimmend, an den belichteten Zweigen sitzen gelbe und weiße Spitzen.
function blattwerk(g, x, y, h, farbe, r) {
  const licht = buendel(g, '#ffdc6b'), schatten = buendel(g, '#2e3b27');
  for (let i = 0; i < 4; i++) {
    const a = -1.35 + i * .92, l = h * r.range(.5, .82);
    const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l, d = h * r.range(.28, .42);
    const K = [[X, Y + d], [X - d, Y], [X - d * .4, Y - d], [X + d * .5, Y - d * .86], [X + d, Y - d * .1], [X + d * .5, Y + d]];
    fuell(g, K, i > 1 ? mix(farbe, '#122e20', .45) : farbe);
    schatten.s(K.slice(3), h * .09);
    licht.s([[X - d * .56, Y], [X - d * .7, Y - d * .5], [X - d * .4, Y - d * .84]], h * .14);
    if (h > 5) licht.punkt(X + d * .22, Y - d * .52, h * .08);
  }
  schatten.aus(); licht.aus();
}
// Berg: Umriss links dünn, rechts kräftig, ein Grat vom Gipfel, die Schattenseite schraffiert. Der Fuß läuft offen aus
export function berg(g, x, y, b, h, { seed = 1, farbe = T.grau, schnee = 0, grund: gr = '#c3d1db' } = {}) {
  const r = new RNG(seed), px = x + b * r.range(-0.12, 0.08), n = 11, za = (i, s, a) => (vnoise(i * 0.85, s, seed + s) - 0.5) * a, hang = (e, s) => { const A = []; for (let i = 0; i <= n; i++) { const t = i / n, q = t ** 1.18, k = i && i < n ? 1 : 0; A.push([e + (px - e) * t + za(i, s, b * 0.07) * k, y - h * q + za(i, s + 2, h * 0.13) * k]); } return A; };
  const L = hang(x - b / 2, 2), R = hang(x + b / 2, 5), grat = []; for (let i = 0; i <= n; i++) { const t = i / n; grat.push([px + (1 - t) * b * 0.13 + za(i, 9, b * 0.13) * Math.min(1, (1 - t) * 2.4), y - h * t ** 1.08]); }
  const U = [...L, ...[...R].reverse().slice(1)], k = g.createLinearGradient(0, y - h, 0, y); k.addColorStop(0, gr); k.addColorStop(0.72, gr); k.addColorStop(1, klar(gr, 0)); fuell(g, U, k);
  const S = [...grat, ...[...R].reverse()]; g.save(); g.globalCompositeOperation = 'multiply'; const s = g.createLinearGradient(0, y - h, 0, y); s.addColorStop(0, klar(mix(farbe, '#4a4038', 0.2), 0.72)); s.addColorStop(0.65, klar(farbe, 0.5)); s.addColorStop(1, klar(farbe, 0)); fuell(g, S.map(([u, v]) => [u + 1.2, v + 1]), s); const l = g.createLinearGradient(0, y - h * (1 - schnee), 0, y); l.addColorStop(0, klar(T.ocker, 0)); l.addColorStop(0.35, klar(T.ocker, 0.26)); l.addColorStop(1, klar(T.ocker, 0)); fuell(g, U, l); g.restore();
  const B = buendel(g), D = buendel(g, klar(T.tinte, 0.72)), an = (K, t) => { const f = t * n, i = Math.min(n - 1, Math.floor(f)), q = f - i; return [K[i][0] + (K[i + 1][0] - K[i][0]) * q, K[i][1] + (K[i + 1][1] - K[i][1]) * q]; };
  const m = Math.round(h / 3.4); for (let i = 1; i < m; i++) { const t = 1 - i / m, [ax, ay] = an(grat, t), e = an(R, Math.max(0, t - 0.1)), q = r.range(0.45, 0.94) * (t < 0.25 ? 0.5 : 1), dx = (e[0] - ax) * q, dy = (e[1] - ay) * q + h * 0.05; if (r.chance(0.08)) continue; D.s([[ax + 1, ay], [ax + dx * 0.5, ay + dy * 0.42], [ax + dx, ay + dy]], Math.max(0.6, h / 105)); }
  for (let i = 0; i < 5; i++) { const t = r.range(0.2, 0.8), a = an(grat, t), q = an(L, Math.max(0, t - 0.2)), e = r.range(0.25, 0.6), X = a[0] + (q[0] - a[0]) * e, Y = a[1] + (q[1] - a[1]) * e + h * 0.03; B.s(zitter([a, [(a[0] + X) / 2 + 1, (a[1] + Y) / 2 - h * 0.012], [X, Y]], 0.7, 6, seed + i), Math.max(0.7, h / 120)); for (let j = 0; j < 3; j++) D.s([[X + (a[0] - X) * j * 0.24, Y + (a[1] - Y) * j * 0.24], [X + (a[0] - X) * j * 0.24 + b * 0.012, Y + (a[1] - Y) * j * 0.24 + h * r.range(0.05, 0.11)]], 0.7); }
  const weiss = buendel(g, schnee ? '#f8f6ea' : '#e5ebdf');
  // Schneefelder und Felsrippen laufen vom selben, leicht versetzten Grat.
  for (let i = 0; i < 5; i++) {
    const t = .97 - .056 * i, a = an(grat, t), b = an(L, t - (schnee ? .29 : .17));
    const dx = (b[0] - a[0]) * (.2 + .14 * i);
    weiss.s([a, [a[0] + dx * .45, a[1] + h * .08], [a[0] + dx, b[1]]], h * (schnee ? .042 : .024));
  }
  weiss.aus();
  const w = Math.max(.85, Math.min(1.7, h / 75)); B.s([...L].reverse(), w * 0.85); B.s([...R].reverse(), w * 1.35); B.s([...grat].reverse(), w * 0.95); D.aus(); B.aus();
}
// Kuppe: nur die Oberkante gezeichnet, rechts eine Lage Bergstriche
export function huegel(g, x, y, b, h, { farbe = T.laub, seed = 1, kontur = 1.2 } = {}) {
  const P = kurve([[x - b / 2, y], [x - b * 0.3, y - h * 0.62], [x - b * 0.04, y - h], [x + b * 0.27, y - h * 0.66], [x + b / 2, y]], 7), k = g.createLinearGradient(0, y - h, 0, y); const grund = mix(farbe, T.hell, .41); k.addColorStop(0, grund); k.addColorStop(0.5, grund); k.addColorStop(1, klar(grund, 0)); fuell(g, P, k);
  g.save(); g.globalCompositeOperation = 'multiply'; const s = g.createLinearGradient(x - b * 0.3, y - h, x + b * 0.4, y); s.addColorStop(0, klar(farbe, 0.16)); s.addColorStop(0.6, klar(farbe, 0.42)); s.addColorStop(1, klar(farbe, 0.05)); fuell(g, P, s); g.restore();
  const D = buendel(g, klar(T.tinte, 0.55)), r = new RNG(seed), m = Math.max(5, Math.round(b / 7)); for (let i = 0; i < m; i++) { const j = Math.floor(P.length * (0.5 + 0.44 * i / m)), [a, c] = P[j], l = h * r.range(0.16, 0.42); D.s([[a, c + 1], [a + l * 0.35, c + l * 0.5], [a + l * 0.5, c + l]], 0.75); } D.aus(); if (kontur) strich(g, P, kontur * 1.05, klar(T.tinte, 0.85), seed);
}
// Bäume: kleine Zeichen, die zusammenrücken und Flächen bilden
export function tanne(g, x, y, h, { farbe = T.tann, seed = 1, schnee = 0 } = {}) {
  const b = h * 0.2, n = Math.max(4, Math.min(11, Math.round(h / 4))), t = y - h, r = new RNG(seed * 13 + Math.round(x)), L = [], R = [], u = y - h * 0.1; for (let i = 0; i <= n; i++) { const q = i / n, e = b * (0.1 + 0.95 * q) * r.range(0.85, 1.15), Y = t + (u - t) * q; L.push([x - e, Y + h * 0.03], [x - e * 0.62, Y + h * 0.01]); R.push([x + e, Y + h * 0.03], [x + e * 0.62, Y + h * 0.01]); }
  fuell(g, [[x, t], ...R, ...L.reverse()], mix(farbe, T.papier, schnee ? .58 : .08)); fuell(g, [[x, t], ...R, [x, u]], 'rgba(48,42,24,.24)');
  const B = buendel(g); B.s([[x, t - h * 0.03], [x + 0.2, y]], Math.max(0.8, h * 0.035), false); for (let i = 1; i <= n; i++) { const q = i / n, Y = t + (u - t) * q, e = b * (0.15 + 0.95 * q); B.s([[x, Y - h * 0.05], [x - e * r.range(0.8, 1.1), Y + h * 0.028]], Math.max(0.6, h * 0.022)); B.s([[x, Y - h * 0.05], [x + e * r.range(0.85, 1.15), Y + h * 0.03]], Math.max(0.9, h * 0.034)); } B.aus();
  const weiss = buendel(g, schnee ? '#fff9ed' : '#dfcc71');
  for (let i = 2; i < R.length; i += 4) {
    const l = L[L.length - i - 1];
    weiss.s([[x, l[1] - h * .08], l], h * (schnee ? .06 : .031));
    if (schnee) weiss.s([[x, R[i][1] - h * .07], R[i]], h * .038);
  }
  weiss.aus();
}
export function laub(g, x, y, h, { farbe = T.laub, seed = 1 } = {}) {
  const r = new RNG(seed * 7 + Math.round(y)), zweig = buendel(g, '#4e3422'), licht = buendel(g, '#c28748');
  const krone = [];
  for (const [u, v, b] of [[-.19, .5, .155], [.22, .58, .162], [-.12, .73, .165], [.10, .81, .162], [0, .59, .15]]) {
    const X = x + h * (u + r.range(-.034, .034)), Y = y - h * (v + r.range(-.045, .045));
    zweig.s([[x, y - .12 * h], [x + (X - x) * .32, y - h * .34], [X, Y]], h * .03);
    krone.push([X, Y, h * b * r.range(.92, 1.2)]);
  }
  zweig.s([[x - h * .04, y], [x + h * .026, y], [x, y - .17 * h], [x - h * .02, y - .46 * h]], h * .056);
  licht.s([[x - h * .02, y], [x - h * .008, y - h * .35]], h * .021);
  zweig.aus(); licht.aus();
  for (const [a, b, q] of krone) blattwerk(g, a, b, q, farbe, r);
}
export const wald = (g, L, o = {}) => { for (const [x, y, h, art] of [...L].sort((a, b) => a[1] - b[1])) (art === 'l' ? laub : tanne)(g, x, y, h, { seed: Math.round(x * 3 + y), ...(art === 'l' ? { farbe: o.laub } : { farbe: o.tanne, schnee: o.schnee }) }); };
// Waldfläche: n Zeichen in einer Ellipse, darüber eine Lavierung, die am Rand auftrocknet
export function forst(x, y, rx, ry, { h = 19, dicht = 1, laub: q = 0, seed = 1 } = {}) {
  const r = new RNG(seed * 31 + 7), B = [], dy = h * 0.34 / dicht, dx = h * 0.5 / dicht; for (let Y = -ry; Y <= ry; Y += dy) { const e = rx * Math.sqrt(Math.max(0, 1 - (Y / ry) ** 2)) * r.range(0.82, 1.08); for (let X = -e + r.range(0, dx); X <= e; X += dx * r.range(0.8, 1.25)) B.push([x + X, y + Y + r.range(-1.5, 1.5), h * r.range(0.82, 1.16), vnoise(X * 0.03 + 5, Y * 0.05, seed) < q ? 'l' : 't', Math.abs(X) > e * 0.9 && Y > 0 || Y + dy * 1.4 > ry * Math.sqrt(Math.max(0, 1 - (X / rx) ** 2))]); }
  const U = kurve(Array.from({ length: 13 }, (_, i) => { const a = i / 13 * TAU, k = r.range(0.95, 1.16); return [x + Math.cos(a) * (rx + h * 0.3) * k, y - h * 0.4 + Math.sin(a) * (ry + h * 0.55) * k]; }), 5, true); return { B, ton: g => lavur(g, U, q > 0.6 ? T.laub : T.moos, { a: 0.26, rand: 0.26, seed, zittern: 3, wolkig: 3, weich: 6 }) };
}
// Krone im Bestand: breit, unregelmäßig, ohne Stamm (den zeigt nur der vordere Saum), rechts eine Lage Schatten
function bestand(g, x, y, h, seed, saum) {
  const r = new RNG(seed), b = h * r.range(0.4, 0.62), t = h * r.range(0.62, 0.95), n = 5, P = [[x - b, y - t * 0.12]], K = []; let v = P[0]; for (let i = 1; i <= n; i++) { const a = Math.PI * (1 - i / n), e = [x + Math.cos(a) * b * r.range(0.86, 1.1), y - t * 0.14 - Math.sin(a) * t * r.range(0.74, 1.02)], m = [(v[0] + e[0]) / 2, (v[1] + e[1]) / 2], d = Math.hypot(e[0] - v[0], e[1] - v[1]) || 1, q = d * 0.36, z = [m[0] + (e[1] - v[1]) / d * q, m[1] - (e[0] - v[0]) / d * q]; K.push(kurve([v, z, e], 3)); P.push(z, e); v = e; }
  if (saum) { const S = buendel(g); for (const q of [-0.2, 0.25]) S.s([[x + b * q, y - t * 0.2], [x + b * q + 0.3, y + h * 0.2]], h * 0.05, false); S.aus(); } fuell(g, [...P, [x + b * 0.5, y + 0.6], [x - b * 0.5, y + 0.6]], r.chance(0.5) ? '#8a995c' : '#a8ac69'); const B = buendel(g), D = buendel(g, klar(T.tinte, 0.66)); K.forEach((k, i) => (i || r.chance(0.6)) && B.s(k, i > 2 ? 0.95 : 0.65)); for (let i = 0; i < 5; i++) { const X = x + b * (0.1 + i * 0.17), Y = y - t * (0.62 - i * 0.07); D.s([[X, Y], [X + 0.7, Y + t * 0.42]], 0.62); } D.aus(); B.aus();
  const licht = buendel(g, '#f8d77f');
  for (let i = 1; i < 4; i++) {
    const [a, b] = K[i][1];
    licht.s([[a - 1.3, b + 3.2], [a, b + 1], [a + 1.6, b + 1.5]], h * .069);
  }
  licht.aus();
}
export const baumzeichen = (g, [x, y, h, art, saum]) => (art === 'l' ? bestand(g, x, y, h, Math.round(x * 5 + y), saum) : tanne(g, x, y, h * 1.12, { seed: Math.round(x) }));
const ufer = (P, f) => P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * f(i), p[1] + (b[0] - a[0]) / l * f(i)]; });
// Fluss: Punkte mit Breite [x, y, b]; zwei Uferlinien, Lavierung, Uferstriche an der Schattenseite
export function fluss(g, P, { seed = 1, farbe = T.wasser } = {}) {
  const K = kurve(P.map(p => [p[0], p[1]]), 10), B = kurve(P.map((p, i) => [i, p[2]]), 10).map(p => p[1]), br = i => B[i] / 2 * (0.88 + 0.24 * vnoise(i * 0.3, seed, seed)), A = ufer(K, br), C = ufer(K, i => -br(i)), U = [...A, ...[...C].reverse()]; fuell(g, U, mix(farbe, '#f6f7ed', .51)); lavur(g, U, farbe, { a: 0.6, rand: 0.7, seed, zittern: 0.6 });
  const weiss = buendel(g, '#f9f2d8de');
  for (let i = 2; i < K.length - 2; i += 3) {
    const [a, b] = K[i];
    if (B[i] > 4) weiss.s([[a - B[i] * .18, b], [a, b - .6], [a + B[i] * .18, b]], Math.min(1.5, B[i] * .12));
  }
  weiss.aus();
  const Q = buendel(g, klar(T.tinte, 0.62)), r = new RNG(seed); for (let i = 2; i < K.length - 1; i++) { const l = B[i] * r.range(0.16, 0.42), s = A[i][0] > C[i][0] ? A[i] : C[i], w = A[i][0] > C[i][0] ? C[i] : A[i]; Q.s([[s[0], s[1]], [s[0] - l, s[1] + 0.4]], 0.7); if (B[i] > 9 && i % 2) Q.s([[w[0], w[1]], [w[0] + l * 0.6, w[1] + 0.3]], 0.6); if (B[i] > 12 && i % 3 === 0) { const [a, b] = K[i], [c, d] = K[i + 1], m = r.range(-0.12, 0.12) * B[i]; Q.s([[a + m, b], [(a + c) / 2 + m + 0.6, (b + d) / 2], [c + m, d]], 0.6); } } Q.aus(); strich(g, A, 1.25, T.tinte, seed, false); strich(g, C, 1.25, T.tinte, seed + 1, false);
}
// See: Uferlinie und drei nachgezogene Wasserlinien, nach innen blasser
export function see(g, P, { seed = 1, farbe = T.wasser } = {}) {
  const Y = P.map(p => p[1]), am = (Math.max(...Y) - Math.min(...Y)) * 0.3, U = kurve(P, 9, true).map(([x, y], i, A) => { const q = i / A.length * TAU, n = (o, k) => vnoise(Math.cos(q) * k + o, Math.sin(q) * k + o, seed) - 0.5; return [x + n(30, 2.2) * am, y + (n(9, 2.6) + 0.35 * n(20, 6)) * am]; }), Z = [...U, U[0]]; let f = 0; for (let i = 0; i < U.length; i++) { const a = U[i], b = U[(i + 1) % U.length]; f += a[0] * b[1] - b[0] * a[1]; } const s = f > 0 ? 1 : -1; fuell(g, U, mix(farbe, '#f6f7ed', .51)); lavur(g, U, farbe, { a: 0.5, rand: 0.9, seed, zittern: 0.6, weich: 7 }); g.save(); zug(g, U, true); g.clip(); [2.6, 5.8, 10, 15.5].forEach((d, k) => strich(g, zitter(ufer(Z, () => s * d), 0.5, 9, seed + k), 0.8 - k * 0.1, klar(T.tinte, 0.6 - k * 0.12), seed + k, false)); const weisse = buendel(g, '#fff7dfcc'), r = new RNG(seed), X = P.map(p => p[0]);
  for (let i = 0; i < 65; i++) {
    const x = r.range(Math.min(...X), Math.max(...X)), y = r.range(Math.min(...Y), Math.max(...Y)), d = r.range(2, 8);
    weisse.s([[x - d, y], [x, y - .55], [x + d, y + .24]], r.range(.5, 1.18));
  }
  weisse.aus(); g.restore(); strich(g, Z, 1.5, T.tinte, seed, false);
}
export function weg(g, P, { breite = 5, seed = 1, farbe = '#f9dfaa' } = {}) { const K = zitter(kurve(P, 9), 0.6, 9, seed), b = breite * 0.5; fuell(g, [...ufer(K, () => b), ...ufer(K, () => -b).reverse()], klar(farbe, 0.92)); strich(g, ufer(K, () => b), 0.8, klar(T.tinte, 0.62), seed, false); strich(g, ufer(K, () => -b), 0.6, klar(T.tinte, 0.5), seed + 3, false); return K; }
// Weg auf der Karte: eine Reihe feiner Punkte. farbe Zinnober für den zurückgelegten
export function pfad(g, P, { w = 1.05, ab = 5.2, farbe = T.tinte, strichel = 0 } = {}) { const K = kurve(P, 12), B = buendel(g, farbe); let rest = 0; for (let i = 1; i < K.length; i++) { const [a, b] = K[i - 1], [c, d] = K[i], l = Math.hypot(c - a, d - b); let q = rest; for (; q < l; q += ab) { const x = a + (c - a) * q / l, y = b + (d - b) * q / l; if (strichel) B.s([[x, y], [x + (c - a) / l * strichel, y + (d - b) / l * strichel]], w * 2, false); else B.punkt(x, y, w); } rest = q - l; } B.aus(); }
export function feld(g, P, { farbe = T.ocker, seed = 1, n = 7 } = {}) { // Ackerstreifen: Furchen, ein Rain, wenig Farbe
  const U = zitter(P, 0.9, 9, seed, true, 0.07), [a, b, c, d] = P; fuell(g, U, klar(farbe, .42)); lavur(g, U, mix(farbe[0] === '#' ? farbe : T.ocker, T.ocker, 0.6), { a: 0.2, rand: 0.3, seed }); const Q = buendel(g, klar(T.tinte, 0.5)); for (let i = 0; i <= n; i++) { const t = (i + 0.4) / (n + 0.8); Q.s([[a[0] + (d[0] - a[0]) * t, a[1] + (d[1] - a[1]) * t], [b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t]], 0.65, true); } Q.aus();
}
export function wolke(g, x, y, b, { seed = 1, a = 1 } = {}) { const B = buendel(g, klar(T.blass, 0.55 * a)), r = new RNG(seed); for (let i = 0; i < 5; i++) { const l = b * r.range(0.25, 0.6), X = x + b * r.range(-0.3, 0.3), Y = y - b * 0.05 * i; B.s(kurve([[X - l / 2, Y], [X - l * 0.1, Y - b * 0.03], [X + l / 2, Y - b * 0.01]], 5), 1.1); } B.aus(); }
export function sonne(g, x, y, r) { const B = buendel(g, klar(T.gold, 0.9)); for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, l = i % 2 ? 1.5 : 1.95; B.s([[x + Math.cos(a) * r * 1.2, y + Math.sin(a) * r * 1.2], [x + Math.cos(a) * r * l, y + Math.sin(a) * r * l]], r * 0.09); } B.aus(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = klar(T.gold, 0.6); g.fill(); const K = Array.from({ length: 30 }, (_, i) => [x + Math.cos(i / 29 * TAU) * r, y + Math.sin(i / 29 * TAU) * r]); strich(g, K, 1.1, T.tinte, 2, false); }

// ---------- Gebautes ----------
const DX = 0.72, DY = -0.4; // Tiefe läuft nach rechts oben
const dachton = f => (f && f[0] === '#' ? f : T.krapp);
// Baukörper in Schrägsicht: Traufseite vorn (Länge l), Giebel rechts (Tiefe t), Wand h, First dh höher. (x, y) = vordere linke Ecke
export function bau(g, x, y, l, t, h, dh, { putz = T.putz, dach = T.krapp, fenster = 2, tuer = 0, k = 0.9, giebel = 1, fach = 0, schnee = 0 } = {}) {
  const tx = t * DX, ty = t * DY, a = [x, y], b = [x + l, y], c = [x + l + tx, y + ty], o = Math.min(1.6, t * 0.08), fr = [x + l + tx / 2, y + ty / 2 - h - dh], fl = [x + tx / 2, fr[1]], u = p => [p[0], p[1] - h]; dach = schnee ? '#eae6da' : dachton(dach);
  form(g, [a, b, u(b), u(a)], putz, k); form(g, [b, c, u(c), fr, u(b)], mix(putz, '#6f563a', 0.26), k); schraffur(g, [b, c, u(c), u(b)], { dx: 0.35, dy: 1, s: Math.max(1.5, t * 0.13), w: 0.5 * k, farbe: klar(T.tinte, 0.5), luecke: 0.2 });
  const D = [[x - o, y - h + o * 0.8], [x + l + o * 0.6, y - h + o * 0.8], [fr[0] + o * 0.4, fr[1]], [fl[0] - o, fl[1] + 0.3]]; form(g, D, dach, k); schraffur(g, D, { dx: (fl[0] - x), dy: fl[1] - (y - h), s: Math.max(1.5, l * 0.06), w: 0.55 * k, farbe: klar(mix(T.tinte, dach, 0.25), 0.6), luecke: 0.16 }); strich(g, [[x + l + o * 0.6, y - h + o * 0.8], [fr[0] + o * 0.4, fr[1]], [c[0] + o * 0.8, c[1] - h + o * 0.6]], 1.15 * k, T.tinte, 3, false);
  if (l > 12) {
    const Q = buendel(g, klar(T.hell, .55));
    const r = new RNG(Math.floor((x + y) * 11));
    const n = Math.min(12, Math.max(2, Math.floor(dh / 3)));
    for (let i = 1; i < n; i++) {
      const t = i / n, a = x + (fl[0] - x) * t;
      const v = y - h + (fl[1] + h - y) * t;
      for (let j = 0; j < l - 2; j += 5) {
        if (r.chance(.42)) Q.s([[a + j, v], [a + Math.min(l, j + 4), v - .36]], .8);
      }
    }
    Q.s([[fl[0], fl[1] + .72], [fr[0], fr[1] + .72]], .94);
    Q.s([[x + .72, y - h + 1], [x + .72, y]], .92);
    Q.aus();
    strich(g, [[x, y - h + 1], [x + l, y - h + 1]], 1.35, '#6d361397', 1, false);
  }
  const B = buendel(g, TIEF); for (let i = 0; i < fenster; i++) { const X = x + l * (i + 0.6) / (fenster + 0.2); if (h > 12 && !fach) spitzbogen(g, X, y - h * .33, Math.min(h * .21, l / fenster * .49), h * .46); else B.s([[X, y - h * 0.72], [X, y - h * 0.42]], Math.min(2, h * 0.17), false); } if (tuer) B.s([[x + l * tuer, y - h * 0.5], [x + l * tuer, y - 0.3]], Math.min(3.4, h * 0.36), false); if (giebel && t > 7) B.s([[fr[0], fr[1] + dh * 0.5], [fr[0], fr[1] + dh * 0.72]], 1.2, false); B.aus();
  if (fach) { const Q = buendel(g, klar('#5a3d28', 0.85)); for (let i = 0; i <= 3; i++) Q.s([[x + l * i / 3, y], [x + l * i / 3, y - h]], 0.8 * k, false); Q.s([[x, y - h * 0.5], [x + l, y - h * 0.5], [c[0], c[1] - h * 0.5]], 0.8 * k, false); Q.s([[b[0] + tx / 2, b[1] + ty / 2], [fr[0], fr[1]]], 0.7 * k, false); Q.aus(); }
}
const rauchfahne = (g, x, y, h, seed = 1) => { const B = buendel(g, klar(T.tinte, 0.5)); for (const q of [0, 1.6, 3.4]) B.s(kurve([[x + q, y], [x + q + h * 0.1, y - h * 0.25], [x + q * 0.4 - h * 0.02, y - h * 0.5], [x + q * 1.5 + h * 0.2, y - h * 0.78], [x + q + h * 0.16, y - h]], 5), 0.75); B.aus(); };
export function haus(g, x, y, b, { dach = T.krapp, putz = T.putz, fach = true, seed = 1, rauch = 0, schnee = 0 } = {}) { const r = new RNG(seed), l = b * r.range(0.58, 0.68), t = b * 0.5; bau(g, x - b / 2, y, l, t, b * 0.24, b * 0.3, { putz, dach, fach: fach && b > 24, fenster: b > 13 ? 2 : 1, tuer: b > 10 ? 0.24 : 0, k: Math.max(0.75, Math.min(1.3, b / 40)), schnee }); if (rauch) rauchfahne(g, x + b * 0.08, y - b * 0.66, b * 0.8, seed); }
export function dorf(g, x, y, b, { seed = 1, kirche: k = true, dach, schnee } = {}) {
  const r = new RNG(seed), L = [[-0.38, -0.2, 0.2], [0.36, -0.24, 0.2], [-0.13, -0.3, 0.18], [0.2, -0.36, 0.17], [-0.44, 0.03, 0.24], [-0.18, 0.05, 0.25], [0.12, 0.1, 0.24], [0.4, 0.04, 0.23]].map(([u, v, w], i) => [u * b * r.range(0.9, 1.06), v * b * 0.42 + r.range(-1.5, 1.5), w * b * r.range(0.9, 1.12), i]); if (k) L.push([0.03 * b, -b * 0.045, b * 0.36, -1]);
  lavur(g, kurve(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU; return [x + Math.cos(a) * b * r.range(0.52, 0.62), y - b * 0.03 + Math.sin(a) * b * r.range(0.19, 0.25)]; }), 5, true), T.ocker, { a: 0.24, rand: 0.4, seed }); L.sort((p, q) => p[1] - q[1]); for (const [u, v, w, i] of L) i < 0 ? kirche(g, x + u, y + v, w, { schnee }) : haus(g, x + u, y + v, w, { dach: dach || (r.chance(0.62) ? T.krapp : '#9a8458'), seed: seed + i, rauch: i === 5 && b > 95, fach: false, schnee });
  const Z = buendel(g, klar(T.tinte, 0.75)), zy = y + b * 0.1; for (let i = 0; i < 12; i++) { const X = x - b * 0.5 + i * b * 0.035; Z.s([[X, zy], [X + 0.3, zy - b * 0.035]], 0.8, false); } Z.s([[x - b * 0.51, zy - b * 0.022], [x - b * 0.1, zy - b * 0.02]], 0.7, false); Z.aus();
}
// Kirche: Langhaus mit niedrigem Chor, Turm im Westen mit spitzem Helm und Kreuz
export function kirche(g, x, y, b, { schnee = 0, dach = T.grau } = {}) { const w = b * 0.2, tx = x - b * 0.42; bau(g, x + b * 0.24, y - b * 0.02, b * 0.18, b * 0.2, b * 0.18, b * 0.15, { fenster: 1, dach: T.krapp, schnee, giebel: 0 }); bau(g, tx + w * 0.8, y, b * 0.5, b * 0.32, b * 0.26, b * 0.24, { fenster: 4, dach: T.krapp, schnee }); vierkant(g, tx + w / 2, y + 0.5, w, b * 0.62, { stein: T.putz, dach: 'spitz', df: schnee ? '#eae6da' : dach, fenster: 1, dh: b * 0.5, kreuz: 1, k: 0.9 }); }
// Eine geschwungene, gespaltene Fahne mit Goldsaum. Die beiden Spitzen
// folgen dem Wind, Mannschaftsfarbe und Anschlagseite gibt der Ort vor.
export function fahne(g, x, y, h, farbe = T.lasur, s = 1) {
  const ton = farbe[0] === '#' ? farbe : T.lasur;
  const p = (a, b) => [x + h * a * s, y + h * (b - 1)];
  strich(g, [[x, y], p(0, -.07)], Math.max(.82, h * .048), T.tinte, 1, false);
  const a = kurve([p(0, 0), p(.23, .017), p(.51, .132), p(.77, .14)], 4);
  const b = kurve([p(.71, .46), p(.48, .463), p(.23, .38), p(0, .35)], 4);
  form(g, [...a, p(.38, .225), ...b], ton, Math.max(.52, h * .022));
  const gold = buendel(g, '#ffd466');
  gold.s(a, Math.max(.38, h * .035), false);
  gold.s(b, Math.max(.38, h * .035), false);
  gold.punkt(...p(0, -.04), h * .067);
  if (h > 13) {
    gold.s([p(.166, .08), p(.166, .305)], h * .075);
    gold.s([p(.065, .176), p(.28, .193)], h * .053);
  }
  gold.aus();
}
const zahnkranz = (A, B, h, n) => { const P = []; for (let i = 0; i < n * 2 - 1; i++) { const t0 = i / (n * 2 - 1), t1 = (i + 1) / (n * 2 - 1), d = i % 2 ? 0 : h; for (const t of [t0, t1]) P.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - d]); } return P; };
// Versetzte Quader. An Kanten bleiben schmale, warme Lichtstriche stehen.
function steine(g, x, y, w, h, n, seed) {
  if (w < 5 || h < 5) return;
  const r = new RNG(seed), B = buendel(g, '#56342185'), H = buendel(g, '#fff7dbb2');
  const d = Math.min(5.5, Math.max(2.2, w * .16)), reihen = Math.min(Math.ceil(h / d), n + 4);
  for (let i = 1; i < reihen; i++) {
    const v = y - h * i / reihen;
    const a = x + (i % 2 ? d * .8 : .3);
    for (let u = a; u < x + w - .8; u += d * 1.8) {
      const e = Math.min(x + w - .4, u + d * 1.79);
      if (r.chance(.73)) B.s([[u, v + d * .7], [u, v], [e, v]], .47, false);
      if (r.chance(.63)) H.s([[u + .25, v + .45], [e, v + .45]], .67);
    }
  }
  B.aus(); H.aus();
}
// Viereckiger Turm in Schrägsicht. dach: 'zelt' | 'spitz' | 'zinne' | 'sattel'
export function vierkant(g, x, y, w, h, { stein = T.stein, dach = 'zinne', df = T.krapp, fenster = 2, fahne: f, dh = w * 0.8, kreuz = 0, k = 1, holz = 0 } = {}) {
  const l = w * 0.66, sx = w * 0.34, sy = -w * 0.2, x0 = x - w / 2, a = [x0, y], b = [x0 + l, y], c = [x0 + w, y + sy], u = (p, q = h) => [p[0], p[1] - q], dk = mix(stein, '#6f563a', 0.3); form(g, [a, b, u(b), u(a)], stein, k); form(g, [b, c, u(c), u(b)], dk, k); schraffur(g, [b, c, u(c), u(b)], { dx: 1, dy: -0.55, s: 1.9, w: 0.5, farbe: klar(T.tinte, 0.55), luecke: 0.18 }); steine(g, x0, y, l, h, Math.round(h * l / 55), Math.round(x * 3 + h));
  const B = buendel(g, TIEF); for (let i = 0; i < fenster; i++) if (l > 7 && h > 16 && !holz) spitzbogen(g, x0 + l * .52, y - h * (.7 - i * .3), Math.min(9, l * .28), h * .17); else B.s([[x0 + l * 0.52, y - h * (0.86 - i * 0.3)], [x0 + l * 0.52, y - h * (0.74 - i * 0.3)]], Math.max(1.1, w * 0.1), false); B.aus();
  if (dach === 'zinne') { const e = w * 0.07, z = Math.max(1.8, w * 0.17), A = [a[0] - e, y - h], M = [b[0] + e * 0.4, y - h], C = [c[0] + e, c[1] - h - e * 0.3], br = z * 1.1; form(g, [A, M, ...zahnkranz([M[0], M[1] - br], [A[0], A[1] - br], z, 3)], stein, k); form(g, [M, C, ...zahnkranz([C[0], C[1] - br], [M[0], M[1] - br], z, 2)], dk, k); if (f) fahne(g, x, y - h - br, w * 0.7 + 6, f); return y - h - br - z; }
  const e = w * (holz ? 0.12 : 0.05), A = [a[0] - e, y - h + 0.6], M = [b[0] + e * 0.5, y - h + 1], C = [c[0] + e, c[1] - h + 0.4], S = [x0 + w / 2, y - h - dh + sy * 0.3], hell = dachton(df), tief = mix(hell, '#3a2414', 0.32); if (holz) { const q = w * 0.3; form(g, [A, M, [M[0], M[1] - q], [A[0], A[1] - q]], '#a08258', k); form(g, [M, C, [C[0], C[1] - q], [M[0], M[1] - q]], '#7d6242', k); A[1] -= q; M[1] -= q; C[1] -= q; S[1] -= q; }
  if (dach === 'sattel') { const D = [[A[0] + sx / 2, A[1] - dh * 0.6 + sy / 2], [M[0] + sx / 2, M[1] - dh * 0.6 + sy / 2]]; form(g, [M, C, D[1]], dk, k); form(g, [A, M, D[1], D[0]], hell, k); schraffur(g, [A, M, D[1], D[0]], { dx: sx / 2, dy: -dh * 0.6, s: 1.8, w: 0.6, farbe: klar(T.tinte, 0.5) }); if (f) fahne(g, D[0][0] + 1, D[0][1], w * 0.7 + 6, f); return D[0][1]; }
  form(g, [A, M, S], hell, k); form(g, [M, C, S], tief, k); schraffur(g, [M, C, S], { dx: S[0] - (M[0] + C[0]) / 2, dy: S[1] - (M[1] + C[1]) / 2, s: 1.5, w: 0.6, farbe: klar(T.tinte, 0.6) }); const Q = buendel(g, klar(T.tinte, 0.4)); for (let i = 1; i < 4; i++) { const t = i / 4, X = A[0] + (M[0] - A[0]) * t; Q.s([[X, A[1] - 0.5], [X + (S[0] - X) * 0.6, A[1] + (S[1] - A[1]) * 0.6]], 0.55); } Q.aus();
  strich(g, [[A[0] + .7, A[1] - .8], S], .72, '#fff3cdf2', 4);
  if (kreuz) { const q = w * 0.5; strich(g, [S, [S[0], S[1] - q]], 0.9 * k, T.tinte, 1, false); strich(g, [[S[0] - q * 0.28, S[1] - q * 0.62], [S[0] + q * 0.28, S[1] - q * 0.62]], 0.9 * k, T.tinte, 1, false); } else if (f) fahne(g, S[0], S[1] + 1, w * 0.6 + 6, f); return S[1];
}
// Runder Turm mit gewölbter Schattenschraffe. dach: 'kegel' | 'zelt' (viereckiger Turm mit Zeltdach) | 'zinne'
export function turm(g, x, y, w, h, { stein = T.stein, dach = 'kegel', df = T.grau, fahne: f, fenster = 2, holz = 0 } = {}) {
  if (dach === 'zelt') return vierkant(g, x, y, w, h, { stein, dach: 'zelt', df, fahne: f, fenster, holz, dh: w * 0.72 });
  const R = w / 2, e = w * 0.13, bg = (Y, q, a0 = 0, a1 = Math.PI, n = 9) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [x + Math.cos(a) * q, Y + Math.sin(a) * q * 0.26]; }), U = [...bg(y - e, R * 1.05), [x - R * 0.94, y - e - h * 0.3], [x - R * 0.92, y - h], [x + R * 0.92, y - h], [x + R * 0.94, y - e - h * 0.3]]; form(g, U, stein, 1); g.save(); zug(g, U, true); g.clip(); g.fillStyle = SCHATTEN; g.fillRect(x + R * 0.2, y - h, R, h + e); g.fillStyle = 'rgba(74,50,28,.2)'; g.fillRect(x + R * 0.6, y - h, R, h + e); g.restore();
  const D = buendel(g, klar(T.tinte, 0.62)), r = new RNG(Math.round(x + h * 3)); for (let Y = y - h + 2; Y < y - e; Y += 1.75) { const q = r.range(0.05, 0.5); D.s([[x + R * q, Y + R * 0.24 * Math.sqrt(1 - q * q)], [x + R * 0.75, Y + R * 0.17], [x + R * 0.95, Y + R * 0.05]], 0.65); } D.aus(); steine(g, x - R * 0.9, y - e, w * 0.62, h, Math.round(h * w / 95), Math.round(x + 5 * h)); const B = buendel(g, TIEF); for (let i = 0; i < fenster; i++) B.s([[x - R * 0.2, y - h * (0.84 - i * 0.3)], [x - R * 0.2, y - h * (0.73 - i * 0.3)]], Math.max(1.1, w * 0.09), false); B.aus();
  if (dach === 'zinne') { const q = R * 1.14, z = Math.max(1.8, w * 0.16), br = z * 1.2, Y = y - h, V = bg(Y, q, Math.PI, 0, 14), O = []; for (let i = 14; i >= 0; i--) { const [a, b] = V[i], o = Math.floor(i / 2) % 2 ? 0 : z; O.push([a, b - br - o]); if (i % 2 === 0 && i) O.push([a, b - br - (Math.floor((i - 1) / 2) % 2 ? 0 : z)]); } g.beginPath(); g.ellipse(x, Y - br, q, q * 0.26, 0, 0, TAU); g.fillStyle = mix(stein, '#3a2414', 0.5); g.fill(); form(g, [...V, ...O], stein, 1); g.save(); zug(g, [...V, ...O], true); g.clip(); g.fillStyle = SCHATTEN; g.fillRect(x + R * 0.25, Y - br * 3, R * 2, br * 5); g.restore(); if (f) fahne(g, x, Y - br, w * 0.7 + 6, f); return Y - br - z; }
  const y1 = y - h, q = R * 1.16, H = w * 1.15, hell = dachton(df), K = [...bg(y1, q), [x, y1 - H]]; form(g, K, hell, 1); g.save(); zug(g, K, true); g.clip(); fuell(g, [[x, y1 - H], [x + q * 0.12, y1 + 5], [x + q * 1.2, y1 + 5], [x + q, y1]], 'rgba(48,28,14,.34)'); g.restore(); const Q = buendel(g, klar(T.tinte, 0.6)); for (let i = 0; i < 6; i++) { const a = 0.12 + i * 0.24; Q.s([[x + Math.cos(a) * q, y1 + Math.sin(a) * q * 0.26], [x + Math.cos(a) * q * 0.25, y1 - H * 0.72]], 0.65); } Q.aus();
  const licht = buendel(g, '#fff7d9bb');
  licht.s([[x - q * .83, y1], [x - q * .4, y1 - H * .48], [x, y1 - H]], .87);
  for (let i = 1; i < 4; i++) licht.s(bg(y1 - H * i / 4, q * (1 - i / 4)), .54);
  licht.punkt(x, y1 - H, w * .079);
  licht.aus();
  if (f) fahne(g, x, y1 - H + 1, w * 0.6 + 6, f); return y1 - H;
}
// Mauerstück von A nach B in der Fläche, mit Zinnen. schatten: 0 im Licht, 1 abgewandt
export function wandstueck(g, A, B, h, { stein = T.stein, schatten = 0, z = 2.4, k = 0.95, innen = 0 } = {}) {
  const l = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(2, Math.round(l / (z * 2.3))), f = mix(stein, '#6f563a', schatten ? 0.3 : innen ? 0.16 : 0), P = [A, B, ...zahnkranz([B[0], B[1] - h], [A[0], A[1] - h], z, n)]; form(g, P, f, k); if (schatten || innen) schraffur(g, [A, B, [B[0], B[1] - h], [A[0], A[1] - h]], { dx: innen ? 1 : 0.5, dy: innen ? 0.25 : 1, s: innen ? 2.8 : 2, w: 0.55, farbe: klar(T.tinte, innen ? 0.35 : 0.55), luecke: 0.2 }); else steine(g, Math.min(A[0], B[0]), Math.max(A[1], B[1]) - 1, l, h - 1, Math.round(l * h / 60), Math.round(A[0] + B[0] * 3)); strich(g, [[A[0], A[1] - h + z * 0.7], [B[0], B[1] - h + z * 0.7]], 0.6, klar(T.tinte, 0.6), 2, false);
}
// Ringmauer: P im Uhrzeigersinn, erst die Rückseite, dann innen(), dann die Vorderseite. T_: { Eckennummer: Turm } als Funktion (x, y)
export function ring(g, P, h, { innen, ecken = {}, stein, z } = {}) {
  const n = P.length, S = P.map((p, i) => [p, P[(i + 1) % n]]), m = P.reduce((s, p) => s + p[1], 0) / n, t = v => { Object.entries(ecken).filter(([i]) => P[i][1] >= m === v).sort((a, b) => P[a[0]][1] - P[b[0]][1]).forEach(([i, f]) => f(P[i][0], P[i][1])); }; for (const [A, B] of S) if (B[0] > A[0]) wandstueck(g, A, B, h, { innen: 1, stein, z }); t(false); innen?.(); for (const [A, B] of S.filter(([a, b]) => b[0] <= a[0]).sort((a, b) => a[0][1] + a[1][1] - b[0][1] - b[1][1])) wandstueck(g, A, B, h, { schatten: B[1] > A[1] + 1, stein, z }); t(true);
}
// Bergstriche rund um den Fuß eines Baus: so zeigten alte Karten, dass etwas oben liegt
export function kuppe(g, x, y, rx, ry, l, { seed = 1, a0 = -0.15, a1 = Math.PI + 0.15, farbe = T.umbra } = {}) { const r = new RNG(seed), n = Math.round(rx * 0.75), K = []; const B = buendel(g, klar(T.tinte, 0.7)); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a), q = l * r.range(0.55, 1) * (0.55 + 0.45 * Math.abs(s)) * (c > 0.1 ? 1.12 : 0.85), X = x + c * rx, Y = y + s * ry; K.push([X + c * l * 0.8, Y + Math.abs(s) * l + 1]); B.s([[X, Y], [X + c * q * 0.35, Y + q * 0.5], [X + c * q * 0.85, Y + q]], c > 0.1 ? 0.95 : 0.65); } const U = [[x - rx, y - ry * 0.3], ...K.reverse(), [x + rx, y - ry * 0.3]]; fuell(g, U, klar(T.papier, 0.9)); lavur(g, U, farbe, { a: 0.3, rand: 0.4, seed }); B.aus(); }
export function zinnen(g, x, y, w, h, stein = T.stein) { const n = Math.max(2, Math.round(w / (h * 1.5))); form(g, [[x, y], [x + w, y], ...zahnkranz([x + w, y - h * 0.45], [x, y - h * 0.45], h * 0.55, n)], stein, 1); }
export function mauer(g, x, y, w, h, { stein = T.stein } = {}) { wandstueck(g, [x, y], [x + w, y], h, { stein, z: Math.max(2, Math.min(11, h * 0.15)) }); }
export function tor(g, x, y, w, h, { stein = T.stein, farbe, zu = 0 } = {}) { const z = Math.max(2, h * 0.12); form(g, [[x - w / 2, y], [x + w / 2, y], ...zahnkranz([x + w / 2, y - h], [x - w / 2, y - h], z, Math.max(3, Math.round(w / Math.max(4.4, z * 1.4))))], stein, 1); steine(g, x - w / 2, y, w, h, 5, Math.round(x + h)); const q = w * 0.24; g.beginPath(); g.moveTo(x - q, y); g.lineTo(x - q, y - h * 0.34); g.arc(x, y - h * 0.34, q, Math.PI, 0); g.lineTo(x + q, y); g.closePath(); g.fillStyle = zu ? '#6b4f35' : TIEF; g.fill(); g.lineWidth = 0.9; g.strokeStyle = T.tinte; g.stroke(); if (zu) { const B = buendel(g, klar(TIEF, 0.8)); for (const i of [-0.5, 0, 0.5]) B.s([[x + i * q, y], [x + i * q, y - h * 0.5]], 0.6, false); B.aus(); } if (farbe) form(g, [[x - w * 0.1, y - h * 0.9], [x + w * 0.1, y - h * 0.9], [x + w * 0.1, y - h * 0.74], [x, y - h * 0.66], [x - w * 0.1, y - h * 0.74]], farbe, 0.6); }
export function palas(g, x, y, w, h, { putz = T.putz, dach = T.krapp } = {}) { bau(g, x - w * 0.5, y, w * 0.74, w * 0.34, h, h * 0.62, { putz, dach, fenster: Math.max(2, Math.round(w / 11)) }); }
// Burgen: jede Herrschaft baut anders. b = Breite, art siehe unten, farbe = Fahnenfarbe
export function burg(g, x, y, b, { art = 'stein', farbe = T.lasur } = {}) {
  g.save(); g.translate(x, y); const s = b / 100; g.scale(s, s); const f = farbe, R = (w, h, o) => (X, Y) => turm(g, X, Y, w, h, o), V = (w, h, o) => (X, Y) => vierkant(g, X, Y, w, h, o), sch = '#425a79', kalk = '#f2dfc1', schindel = '#97815c';
  if (art === 'bunt') { // schlanke Rundtürme, jeder anders hoch, dazwischen ein großer Saal
    kuppe(g, 0, -9, 42, 11, 9, { seed: 2 }); ring(g, [[-41, -14], [-20, -27], [18, -28], [42, -15], [22, 0], [-18, 1]], 9, { ecken: { 0: R(9, 26, { df: T.krapp, fahne: f }), 1: R(8, 34, { df: sch }), 2: R(9, 41, { df: T.krapp, fahne: f }), 3: R(9, 24, { df: sch, fahne: f }), 4: R(10, 23, { df: T.krapp }), 5: R(10, 27, { df: T.krapp }) }, innen: () => { bau(g, -16, -11, 28, 14, 15, 13, { fenster: 4 }); R(8, 47, { df: sch, fahne: f })(-19, -11); } }); tor(g, 2, 1, 13, 15);
  } else if (art === 'doppel') { // zwei Burgen in einer, eine Mauer mitten durch den Hof
    kuppe(g, 0, -9, 45, 10, 8, { seed: 3 }); ring(g, [[-45, -11], [-25, -25], [0, -21], [25, -25], [45, -12], [24, 1], [0, -3], [-24, 1]], 9, { ecken: { 0: R(9, 16, { dach: 'zinne' }), 4: R(9, 16, { dach: 'zinne' }) }, innen: () => { bau(g, -23, -10, 15, 10, 9, 9, {}); bau(g, 24, -11, 12, 10, 9, 9, { dach: sch }); wandstueck(g, [0, -21], [2, -3], 15, { schatten: 1 }); V(16, 47, { dach: 'zelt', df: T.krapp, fahne: '#8e2f25', dh: 13 })(-31, -10); V(16, 47, { dach: 'zelt', df: sch, fahne: '#dcd4bd', dh: 13 })(15, -10); } }); tor(g, -13, 0, 11, 13); tor(g, 13, 0, 11, 13);
  } else if (art === 'zoll') { // flacher Bau quer über der Straße, Schlagbaum davor
    bau(g, 18, -10, 20, 14, 10, 9, { dach: schindel }); vierkant(g, -24, -6, 17, 30, { dach: 'zelt', df: schindel, holz: 1, fahne: f, dh: 9 }); wandstueck(g, [-46, -6], [-31, -1], 9); wandstueck(g, [-16, -1], [46, -3], 10); vierkant(g, 3, 1, 20, 20, { dach: 'sattel', df: schindel, fenster: 0, dh: 18 }); g.beginPath(); g.moveTo(-6, 1); g.lineTo(-6, -7); g.arc(-1.4, -7, 4.6, Math.PI, 0); g.lineTo(3.2, 1); g.fillStyle = TIEF; g.fill(); strich(g, [[-13, 6], [-13, -3]], 1.8, T.tinte, 1, false); strich(g, [[-17, -1], [14, 5]], 2.4, '#8e2f25', 1, false); for (const q of [-9, -1, 7]) strich(g, [[q, 0.6 + (q + 9) * 0.19], [q + 3.4, 1.2 + (q + 9) * 0.19]], 2.3, T.hell, 1, false);
  } else if (art === 'holz') { // Turmhügel mit Palisade, alles aus Holz
    const pfahl = (P, h) => { for (const [X, Y] of P) form(g, [[X - 1.5, Y], [X - 1.5, Y - h], [X, Y - h - 2.4], [X + 1.5, Y - h], [X + 1.5, Y]], '#a48a62', 0.65); }, bogen = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1); return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]; }); const M = kurve([[-34, -2], [-24, -14], [-15, -27], [0, -30], [12, -27], [20, -15], [30, -3], [0, 3]], 5, true); pfahl(bogen(8, -6, 40, 11, Math.PI * 1.05, Math.PI * 1.95, 24), 7); form(g, M, '#cdbf98', 0); lavur(g, M, T.laub, { a: 0.35 }); const B = buendel(g, klar(T.tinte, 0.7)); for (let i = 0; i < 22; i++) { const t = i / 21, X = -17 + t * 34; B.s([[X, -26 + Math.abs(t - 0.5) * 3], [X * 1.35, -15], [X * 1.75, -4 - Math.abs(t - 0.5) * 6]], t > 0.5 ? 0.95 : 0.6); } B.aus(); pfahl(bogen(-1, -27, 15, 4, Math.PI, TAU, 12), 5); vierkant(g, 0, -26, 18, 27, { stein: '#a48a62', dach: 'zelt', df: schindel, holz: 1, fahne: f, dh: 12, fenster: 1 }); pfahl(bogen(-1, -27, 15, 4, Math.PI, 0, 14), 5); bau(g, 28, -7, 11, 9, 5, 7, { putz: '#a48a62', dach: schindel, fenster: 1 }); pfahl(bogen(8, -6, 40, 11, Math.PI, 0, 30), 7);
  } else if (art === 'garten') { // Wasserburg mit Obstgarten, hell verputzt
    const U = kurve(Array.from({ length: 12 }, (_, i) => { const a = i / 12 * TAU; return [Math.cos(a) * 49, -9 + Math.sin(a) * 15]; }), 4, true); fuell(g, U, mix(T.wasser, '#f6f7ed', .51)); lavur(g, U, T.wasser, { a: 0.6, rand: 0.8 }); umriss(g, U, 0.9, klar(T.tinte, 0.8)); ring(g, [[-36, -11], [-20, -19], [24, -19], [38, -11], [22, -1], [-20, -1]], 6, { stein: kalk, ecken: { 0: R(8, 17, { stein: kalk, df: sch }), 3: R(8, 17, { stein: kalk, df: sch }) }, innen: () => { bau(g, -18, -9, 34, 15, 15, 13, { putz: kalk, fenster: 5 }); R(9, 34, { stein: kalk, df: sch, fahne: f })(-20, -8); } }); for (const [X, Y] of [[-10, -3], [18, -4], [10, -1]]) laub(g, X, Y, 9, { seed: X + 20 }); strich(g, [[-3, 0], [-6, 7]], 1.1, T.tinte, 1, false); strich(g, [[3, 0], [2, 7]], 1.1, T.tinte, 1, false); for (const [X, Y, h] of [[-44, 5, 13], [42, 5, 14], [32, 9, 12]]) laub(g, X, Y, h, { seed: X + 60 });
  } else if (art === 'salz') { // lange Siedehäuser, über jedem steht der Dampf
    for (const [X, Y, l] of [[-42, -13, 24], [12, -14, 24]]) { bau(g, X, Y, l, 13, 8, 11, { putz: kalk, dach: schindel, fenster: 3 }); rauchfahne(g, X + l * 0.5, Y - 20, 24, X); } R(12, 44, { stein: kalk, df: sch, fahne: f })(0, -8); for (const [X, Y, l] of [[-32, -4, 22], [10, -4, 24]]) { bau(g, X, Y, l, 13, 7, 10, { putz: kalk, dach: schindel, fenster: 3 }); rauchfahne(g, X + l * 0.55, Y - 18, 26, X); } wandstueck(g, [-46, -1], [46, -1], 6, { stein: kalk, z: 1.8 }); tor(g, -2, 0, 12, 13, { stein: kalk });
  } else if (art === 'streng') { // vier gleiche Türme, ein Rechteck, kein Spaß
    const t = o => V(13, 28, { dach: 'zelt', df: sch, fenster: 1, dh: 11, ...o }); ring(g, [[-36, -7], [-20, -25], [39, -25], [27, -2], [-30, -2]].slice(0, 4).concat([[-30, -2]]), 13, { innen: () => V(20, 48, { dach: 'zelt', df: sch, fahne: f, dh: 17, fenster: 3 })(2, -11), ecken: {} }); t({})(-22, -21); t({})(38, -21); wandstueck(g, [-32, 0], [30, 0], 14); t({ fahne: f })(-34, 2); t({ fahne: f })(31, 2); tor(g, -2, 1, 14, 18, { farbe: f });
  } else if (art === 'mauer') { // eine einzige gewaltige Mauer, am Gerüst wird noch gebaut
    V(17, 50, { dach: 'zinne', fahne: f })(23, -14); wandstueck(g, [-46, -14], [34, -16], 24, { innen: 1 }); form(g, [[-47, 1], [40, 1], [40, -27], [6, -27], [6, -31], [-10, -31], [-10, -26], [-28, -26], [-28, -21], [-47, -21]], T.stein, 1.1); steine(g, -46, 0, 84, 26, 70, 9); wandstueck(g, [40, 1], [49, -9], 28, { schatten: 1 }); zinnen(g, 14, -27, 26, 6); const B = buendel(g, '#4d3825'); for (let i = 0; i < 6; i++) B.s([[-44 + i * 9.4, 3], [-44 + i * 9.4, -36]], 1.1, false); for (const Y of [-8, -18, -29]) { B.s([[-47, Y], [7, Y]], 1.3, false); B.s([[-47, Y + 1.6], [7, Y + 1.6]], 0.6, false); } B.s([[-34, 3], [-25, -18]], 0.9, false); B.s([[-6, -31], [-6, -62], [16, -70]], 1.7, false); B.s([[-6, -52], [6, -66]], 1.2, false); B.s([[-13, -31], [-6, -60], [1, -31]], 1, false); B.s([[16, -70], [16, -42]], 0.6, false); B.aus(); form(g, [[12.5, -42], [19.5, -42], [19.5, -37.5], [12.5, -37.5]], T.stein, 0.8); tor(g, 27, 1.5, 13, 18, { zu: 1 });
  } else if (art === 'fels') { // Burg unter dem Überhang, der Berg ist die Rückwand
    const W = zitter([[-50, 3], [-46, -22], [-38, -40], [-22, -60], [-6, -67], [12, -64], [30, -54], [42, -34], [51, -10], [53, 3]], 3, 7, 5), H = zitter([[-29, 0], [-27, -24], [-12, -38], [8, -41], [24, -31], [30, -14], [31, 0]], 1.6, 6, 8); fuell(g, W, mix(T.papier, T.grau, 0.4)); lavur(g, W, T.grau, { a: 0.4, rand: 0.7, wolkig: 3 }); const B = buendel(g, klar(T.tinte, 0.72)), r = new RNG(3); for (let i = 0; i < 40; i++) { const X = r.range(-44, 46), q = 1 - ((X + 1) / 50) ** 2, Y = -8 - r.range(0.1, 0.92) * q * 52; if (Math.abs(X - 1) < 32 && Y > -44 + Math.abs(X) * 0.5) continue; const l = r.range(5, 13); B.s([[X, Y], [X + r.range(-1, 2), Y + l * 0.5], [X + r.range(0, 4), Y + l]], X > 4 ? 1.1 : 0.7); } B.aus(); umriss(g, W, 1.3); fuell(g, H, '#4a3a2b'); schraffur(g, H, { dx: 1, dy: 0.1, s: 1.8, w: 0.8, farbe: klar(TIEF, 0.8) }); strich(g, H, 1.5, T.tinte, 2, false); V(12, 27, { dach: 'zinne', fahne: f, fenster: 2 })(-12, -2); bau(g, -2, -2, 17, 9, 11, 8, { dach: schindel, fenster: 3 }); wandstueck(g, [-31, 3], [32, 3], 8); tor(g, 2, 4, 11, 13, { zu: 1 });
  } else if (art === 'firn') { // steil auf dem Grat, schmal und hoch
    const W = zitter([[-47, 6], [-37, -6], [-31, -17], [-20, -22], [30, -24], [38, -13], [45, -5], [51, 6]], 2, 6, 4); fuell(g, W, mix(T.papier, T.grau, 0.24)); lavur(g, W, T.grau, { a: 0.36, rand: 0.6 }); const B = buendel(g, klar(T.tinte, 0.72)), r = new RNG(5); for (let i = 0; i < 34; i++) { const X = -36 + i * 2.35, Y = -20 + r.range(0, 9) + Math.max(0, Math.abs(X) - 26) * 0.7, l = r.range(6, 14); B.s([[X, Y], [X + X * 0.03, Y + l * 0.5], [X + X * 0.12, Y + l]], X > 4 ? 1.1 : 0.65); } B.aus(); strich(g, W, 1.2, T.tinte, 3, false); ring(g, [[-30, -19], [-12, -29], [28, -30], [36, -20], [14, -12], [-18, -12]], 9, { stein: '#d3cdbb', ecken: { 3: R(9, 21, { df: sch, stein: '#d3cdbb' }), 0: R(9, 19, { df: sch, stein: '#d3cdbb' }) }, innen: () => { V(13, 49, { dach: 'spitz', df: sch, stein: '#d3cdbb', fahne: f, dh: 17, fenster: 3 })(-13, -19); bau(g, -4, -19, 22, 12, 15, 13, { putz: kalk, dach: sch, fenster: 3 }); } }); tor(g, 0, -11, 11, 14, { stein: '#d3cdbb' });
  } else if (art === 'gross') { // Hauptburg: Vorburg, Kernburg, fünf Türme und der Bergfried
    kuppe(g, 1, -8, 46, 12, 9, { seed: 6 }); ring(g, [[-47, -13], [-24, -30], [22, -31], [47, -16], [28, 1], [-26, 1]], 10, { ecken: { 0: R(11, 25, { dach: 'zinne' }), 1: R(10, 27, { df: sch }), 2: R(10, 28, { df: sch, fahne: f }), 3: R(11, 25, { dach: 'zinne' }), 4: R(12, 24, { df: sch }), 5: R(12, 24, { df: sch }) }, innen: () => { V(18, 52, { dach: 'zelt', df: sch, fahne: f, dh: 15, fenster: 3, holz: 1 })(-13, -16); bau(g, 1, -15, 24, 14, 15, 14, { fenster: 4 }); bau(g, -31, -7, 13, 10, 7, 8, { dach: schindel }); wandstueck(g, [-6, -5], [30, -8], 8); } }); tor(g, 2, 2, 17, 21, { farbe: f });
  } else { kuppe(g, 0, -8, 38, 10, 8, { seed: 4 }); ring(g, [[-38, -10], [-18, -23], [18, -23], [39, -11], [20, 1], [-20, 1]], 10, { ecken: { 0: R(10, 20, { dach: 'zinne' }), 3: R(10, 25, { df: T.krapp }) }, innen: () => { V(16, 45, { dach: 'zelt', df: sch, fahne: f, dh: 13 })(-13, -11); bau(g, 0, -10, 20, 13, 12, 12, { fenster: 3 }); } }); tor(g, 1, 1, 13, 16, { farbe: f }); }
  g.restore();
}
// Stadt: Ring mit Türmen, dicht an dicht Dächer, die Pfarrkirche ragt heraus
export function stadt(g, x, y, b, { seed = 1 } = {}) { g.save(); g.translate(x, y); const s = b / 150; g.scale(s, s); const r = new RNG(seed), R = (w, h, df) => (X, Y) => turm(g, X, Y, w, h, { df, fenster: 1 }), V = (X, Y) => vierkant(g, X, Y, 12, 22, { dach: 'zelt', df: T.krapp, fenster: 1 }); ring(g, [[-74, -14], [-46, -40], [40, -42], [74, -20], [52, 3], [-44, 5]], 9, { ecken: { 0: R(11, 21, T.krapp), 1: V, 2: R(11, 22, T.krapp), 3: V, 4: R(12, 21, T.krapp), 5: R(12, 21, T.krapp) }, innen: () => { const H = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) H.push([-58 + i * 15 + (j % 2) * 7 + r.range(-2, 2), -35 + j * 7.5 + r.range(-1, 1), r.range(14, 18)]); const D = H.filter(([X, Y]) => Math.abs(X + 2) / 64 + Math.abs(Y + 18) / 30 < 1.02 && !(Math.abs(X - 2) < 19 && Y > -26 && Y < -13)); D.push([4, -15, 58, 1]); D.sort((p, q) => p[1] - q[1]); for (const [X, Y, w, k] of D) k ? kirche(g, X, Y, w) : haus(g, X, Y, w, { seed: Math.round(X + 90), fach: false, dach: r.chance(0.75) ? T.krapp : '#8a6a4c' }); } }); tor(g, 0, 5, 15, 18, {}); g.restore(); }
export function kloster(g, x, y, b, { schnee = 0 } = {}) { // Kirche mit Dachreiter, Kreuzgang um einen Hof, niedrige Mauer
  const s = b / 100; g.save(); g.translate(x, y); g.scale(s, s); bau(g, -40, -23, 48, 15, 13, 13, { fenster: 7, schnee }); vierkant(g, -36, -22, 12, 34, { stein: T.putz, dach: 'spitz', df: schnee ? '#eae6da' : T.grau, dh: 24, kreuz: 1, fenster: 2 }); vierkant(g, 14, -30, 6, 12, { stein: T.putz, dach: 'spitz', df: T.grau, dh: 14, kreuz: 1, fenster: 0 }); bau(g, 14, -13, 12, 34, 8, 8, { fenster: 2, schnee }); bau(g, -34, -5, 44, 11, 8, 8, { fenster: 8, schnee }); wandstueck(g, [-48, 3], [48, 3], 4.5, { stein: T.putz, z: 0.8 }); tor(g, -4, 4, 9, 9, { stein: T.putz }); laub(g, 38, 1, 13, { seed: 3 }); laub(g, 45, 2, 11, { seed: 5 }); g.restore();
}
// Bockwindmühle: Kasten auf dem Bock, vier Gatterflügel, hinten der Steert
export function muehle(g, x, y, h, { a = 0.4 } = {}) { const q = h / 60, B = buendel(g); B.s([[x - 9 * q, y], [x, y - 17 * q], [x + 9 * q, y]], 1.4 * q + 0.3, false); B.s([[x, y], [x, y - 18 * q]], 1.7 * q + 0.3, false); B.s([[x - 6 * q, y - 6 * q], [x + 6 * q, y - 6 * q]], 0.9, false); B.s([[x + 8 * q, y - 18 * q], [x + 24 * q, y - 1 * q]], 1.1, false); B.aus(); bau(g, x - 9 * q, y - 15 * q, 13 * q, 11 * q, 19 * q, 9 * q, { putz: '#b39a70', dach: '#97815c', fenster: 1, k: 0.9 }); const cx = x - 4 * q, cy = y - 31 * q, C = buendel(g), D = buendel(g, klar(T.tinte, 0.65)); for (let i = 0; i < 4; i++) { const w = a + i * TAU / 4, c = Math.cos(w), s = Math.sin(w), l = 27 * q, t = 5.4 * q, p = (u, v) => [cx + c * u - s * v, cy + s * u + c * v]; fuell(g, [p(l * 0.25, 0), p(l, 0), p(l, t), p(l * 0.25, t)], klar(T.hell, 0.85)); C.s([p(0, 0), p(l * 1.03, 0)], 1.3 * q + 0.3, false); D.s([p(l * 0.25, t), p(l, t)], 0.7, false); for (let j = 0; j <= 6; j++) D.s([p(l * (0.25 + j * 0.125), 0), p(l * (0.25 + j * 0.125), t)], 0.6, false); } C.punkt(cx, cy, 1.6 * q); D.aus(); C.aus(); }
export function bruecke(g, x, y, b, { h = b * 0.2 } = {}) { const O = kurve([[x - b / 2, y], [x, y - h], [x + b / 2, y]], 8), U = [...O, [x + b / 2, y + h * 0.9], [x - b / 2, y + h * 0.9]]; form(g, U, T.stein, 1); const n = b > 45 ? 3 : 2; for (let i = 0; i < n; i++) { const X = x + (i - (n - 1) / 2) * b * 0.84 / n; g.beginPath(); g.arc(X, y + h * 0.95, b * 0.33 / n, Math.PI, 0); g.fillStyle = '#5a5a4e'; g.fill(); g.lineWidth = 0.9; g.strokeStyle = T.tinte; g.stroke(); } strich(g, O.map(([a, c]) => [a, c + 2]), 0.7, klar(T.tinte, 0.7), 1, false); strich(g, O, 1.4, T.tinte, 1, false); }

// ---------- Beiwerk der Karte ----------
// Streuzeichen: Grasbüschel auf offenem Land. frei(x, y) sagt, ob dort Platz ist
// Spitz ausgezogene Halme mit ganz wenigen gelben und weißen Tupfen.
// Die Szene bestimmt Ort, Saat und Jahreszeit, der Weg wird darübergelegt.
export function wiesenrand(g, links, rechts, oben, unten, seed = 1, zeit = 1) {
  const r = new RNG(19 * seed + 3);
  const gold = buendel(g, '#f4c450'), hell = buendel(g, '#fff0c8');
  const gruen = buendel(g, zeit === 3 ? '#707d84ad' : '#40562dca');
  const n = Math.min(410, Math.ceil((rechts - links) * (unten - oben) / 85));
  for (let i = 0; i < n; i++) {
    const x = r.range(links, rechts), y = r.range(oben, unten);
    const q = (y - oben) / (unten - oben), h = (.45 + q) * r.range(2, 6);
    if (zeit === 3 && i % 4) continue;
    gruen.s([[x - h * .6, y], [x, y + .33], [x + h * .7, y]], .87);
    gruen.s([[x, y], [x - h * .2, y - h * .68], [x - h * .54, y - h]], .95);
    gruen.s([[x + 1, y], [x + h * .36, y - h * .72]], .94);
    if (i % 3 === 0) (zeit === 3 || i % 2 ? hell : gold).punkt(x - h * .51, y - h, .6 + q * .74);
  }
  gruen.aus(); hell.aus(); gold.aus();
}

export function streu(g, n, x0, y0, x1, y1, frei = () => true, seed = 1) { const r = new RNG(seed), B = buendel(g, klar(T.tinte, 0.5)); for (let i = 0; i < n; i++) { const x = r.range(x0, x1), y = r.range(y0, y1); if (!frei(x, y)) continue; const l = r.range(3, 5.5); for (const d of [-1, 0, 1]) B.s([[x + d * 1.3, y], [x + d * 2.6, y - l * (d ? 0.75 : 1)]], 0.7); B.s([[x - 4, y + 0.7], [x + 5, y + 0.9]], 0.55); } B.aus(); }
// Windrose: 16 Strahlen, je halb voll und halb leer, feine Kompassringe, Lilie im Norden
export function windrose(g, x, y, r, { strahlen = 0 } = {}) {
  if (strahlen) { const B = buendel(g, klar(T.zinnober, 0.2)); for (let i = 0; i < 32; i++) { const a = i * TAU / 32, c = Math.cos(a), s = Math.sin(a); B.s([[x + c * r * 1.5, y + s * r * 1.5], [x + c * strahlen, y + s * strahlen]], i % 2 ? 0.7 : 1, false); } B.aus(); }
  g.save(); g.translate(x, y); const kreis = q => Array.from({ length: 41 }, (_, i) => [Math.cos(i / 40 * TAU) * q, Math.sin(i / 40 * TAU) * q]); fuell(g, kreis(r * 1.12), klar(T.hell, 0.75)); strich(g, kreis(r), 0.9, T.tinte, 1, false); strich(g, kreis(r * 0.93), 0.6, T.tinte, 2, false); strich(g, kreis(r * 0.45), 0.7, T.tinte, 3, false); const M = buendel(g); for (let i = 0; i < 64; i++) { const a = i / 64 * TAU; M.s([[Math.cos(a) * r * 0.93, Math.sin(a) * r * 0.93], [Math.cos(a) * r, Math.sin(a) * r]], 0.6, false); } M.aus();
  for (const [n, o, l, w, f] of [[8, TAU / 16, 0.7, 0.055, T.tinte], [4, TAU / 8, 0.86, 0.1, T.lasur], [4, 0, 1.06, 0.13, T.zinnober]]) for (let i = 0; i < n; i++) { g.save(); g.rotate(o + i * TAU / n); fuell(g, [[0, -r * l], [r * w, -r * w * 1.4], [0, 0]], T.hell); fuell(g, [[0, -r * l], [-r * w, -r * w * 1.4], [0, 0]], klar(f, 0.88)); umriss(g, [[0, -r * l], [r * w, -r * w * 1.4], [0, 0], [-r * w, -r * w * 1.4]], 0.6); g.restore(); }
  const q = r * 0.17, Y = -r * 1.16; form(g, kurve([[0, Y - q * 1.9], [q * 0.42, Y - q], [q * 0.2, Y], [-q * 0.2, Y], [-q * 0.42, Y - q]], 4, true), T.zinnober, 0.6); for (const s of [-1, 1]) strich(g, kurve([[s * q * 0.15, Y - q * 0.2], [s * q * 0.6, Y - q * 0.95], [s * q * 1.1, Y - q * 0.9], [s * q, Y - q * 0.4]], 4), 1.5, T.zinnober, 2, false); strich(g, [[-q * 0.7, Y - q * 0.1], [q * 0.7, Y - q * 0.1]], 1.1, T.zinnober, 2, false); g.restore();
}
// Maßstab: Leiter mit gefüllten Feldern, darüber ein Stechzirkel
export function massstab(g, x, y, l) { const n = 5, h = 5; for (let i = 0; i < n; i++) form(g, P2(x + i * l / n, y, l / n, h), i % 2 ? T.hell : '#4a382a', 0.7); const B = buendel(g); for (let i = 0; i <= n; i++) B.s([[x + i * l / n, y - 3], [x + i * l / n, y + h]], 0.8, false); const a = x + l * 0.3, b = x + l * 0.7, m = [x + l / 2, y - l * 0.52]; B.s([m, [a, y - 1]], 1.8); B.s([m, [b, y - 1]], 2.1); B.s([[a + l * 0.09, y - l * 0.24], [b - l * 0.09, y - l * 0.24]], 0.7, false); B.punkt(m[0], m[1] - 1, 2.4); B.aus(); }
// Rahmenleiste mit Gradstrichen, in Bildpunkten des ganzen Feldes
export function rahmenleiste(g, w, h, { b = 13, grad = 54 } = {}) { g.save(); g.globalCompositeOperation = 'multiply'; g.lineWidth = b; g.strokeStyle = klar(T.ocker, 0.4); g.strokeRect(b / 2, b / 2, w - b, h - b); g.restore(); const B = buendel(g, klar(T.tinte, 0.9)), n = Math.round(w / grad), m = Math.round(h / grad), q = b * 0.42; for (const [k, v] of [[2.2, 0.9], [b * 0.62, 0.7], [b, 1.5]]) { B.s([[k, k], [w - k, k]], v, false).s([[w - k, k], [w - k, h - k]], v, false).s([[w - k, h - k], [k, h - k]], v, false).s([[k, h - k], [k, k]], v, false); } for (let i = 0; i < n * 5; i++) { const x = b + (w - 2 * b) * i / (n * 5), l = i % 5 ? 0.62 : 1; for (const s of [0, 1]) { const Y = s ? h - b : b, d = s ? 1 : -1; B.s([[x, Y], [x, Y + d * b * 0.36 * (l === 1 ? 2.2 : 1)]], l === 1 ? 1 : 0.6, false); } } for (let i = 0; i < m * 5; i++) { const y = b + (h - 2 * b) * i / (m * 5), l = i % 5; for (const s of [0, 1]) { const X = s ? w - b : b, d = s ? 1 : -1; B.s([[X, y], [X + d * b * 0.36 * (l ? 1 : 2.2), y]], l ? 0.6 : 1, false); } } B.aus(); g.fillStyle = klar(T.tinte, 0.72); for (let i = 0; i < n; i += 2) { const x = b + (w - 2 * b) * i / n; g.fillRect(x, 2.4, (w - 2 * b) / n, q); g.fillRect(x, h - 2.4 - q, (w - 2 * b) / n, q); } for (let i = 0; i < m; i += 2) { const y = b + (h - 2 * b) * i / m; g.fillRect(2.4, y, q, (h - 2 * b) / m); g.fillRect(w - 2.4 - q, y, q, (h - 2 * b) / m); } }
