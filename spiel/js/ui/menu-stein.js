// Mauerwerk für die Tafelbilder: Quader in Lagen, Brustwehr mit Zinnen, Scharten, Fenster, Torbogen und Wappenschild, als Federzeichnung.
import { RNG } from '../core/rng.js';
import { F, kurve, zug, klar, mix } from './menu-malen.js';
import { T, form, umriss, buendel, strich } from './feder.js';

const DUNKEL = '#2a1d13', ton = f => (f === F.stein ? T.stein : f);
// Mauerwerk in einem Umriss: Lagen mit versetzten Fugen, die Feder setzt oft ab. rund: Durchhang der Lagen, wie bei einem Fass
export function quader(g, P, { stein = T.stein, lage = 6.5, seed = 1, rund = 0, kontur = 1.3 } = {}) {
  const r = new RNG(seed), X = P.map(p => p[0]), Z = P.map(p => p[1]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Z), y1 = Math.max(...Z), b = x1 - x0, m = (x0 + x1) / 2, sack = x => (rund ? rund * Math.sqrt(Math.max(0, 1 - ((x - m) / b * 2) ** 2)) : 0), lauf = u => (rund ? m + b / 2 * Math.sin((u - 0.5) * Math.PI) : x0 + u * b); stein = ton(stein);
  zug(g, P, true); g.save(); g.clip(); g.fillStyle = mix(stein, T.papier, 0.2); g.fillRect(x0, y0, b, y1 - y0); const B = buendel(g, klar(T.tinte, 0.52)), hoehung = buendel(g, '#fff0d6aa'), hell = new Path2D(), dunkel = new Path2D();
  for (let y = y1; y > y0 - lage; y -= lage) {
    let u = -r.range(0, lage * 2) / b; while (u < 1) { const v = u + r.range(1.5, 2.6) * lage / b, a = lauf(Math.max(0, u)), c = lauf(Math.min(1, v)), t = r.next(), y2 = y + sack(a) - rund, y3 = y + sack(c) - rund; if (t > .51) hoehung.s([[a + .36, y2 - lage + .65], [c, y3 - lage + .65]], .89); if (t < 0.2 || t > 0.84) { const q = t < 0.2 ? hell : dunkel; q.moveTo(a, y2); q.lineTo(c, y3); q.lineTo(c, y3 - lage); q.lineTo(a, y2 - lage); q.closePath(); } if (r.chance(0.78)) B.s([[c, y3 - lage * r.range(0, 0.2)], [c + r.range(-0.3, 0.3), y3 - lage * r.range(0.8, 1)]], 0.62, false); if (r.chance(0.84)) B.s([[a + r.range(0, 1.5), y2 + r.range(-0.25, 0.25)], [c - r.range(0, 2), y3 + r.range(-0.25, 0.25)]], 0.7, false); u = v; }
  }
  g.fillStyle = 'rgba(244,235,212,.5)'; g.fill(hell); g.fillStyle = 'rgba(96,70,42,.2)'; g.fill(dunkel); B.aus(); hoehung.aus();
  const k = g.createLinearGradient(x0, 0, x1, 0), S = rund ? [[0, 'rgba(70,46,24,.2)'], [0.18, 'rgba(70,46,24,0)'], [0.55, 'rgba(70,46,24,.08)'], [1, 'rgba(52,34,18,.55)']] : [[0, 'rgba(70,46,24,0)'], [0.66, 'rgba(70,46,24,.03)'], [0.68, 'rgba(70,46,24,.2)'], [1, 'rgba(70,46,24,.3)']]; for (const [t, f] of S) k.addColorStop(t, f); g.fillStyle = k; g.fillRect(x0, y0, b, y1 - y0); const D = buendel(g, klar(T.tinte, 0.5)); for (let y = y0 + 1; y < y1; y += 2.5) { const l = b * r.range(0.1, rund ? 0.3 : 0.2), y2 = y + sack(x1 - l) - rund; D.s([[x1 - l, y2], [x1, y + sack(x1) - rund - 0.6]], 0.65); } D.aus(); g.restore(); umriss(g, P, kontur, T.tinte, seed);
}
// Brustwehr mit Zinnen über dem Wehrgang auf Höhe y. kragen: Vorsprung mit Kragsteinen
export function brustwehr(g, x, y, b, { n = Math.max(3, Math.round(b / 11.5)), z = 9, br = 7, kragen = 0, stein = T.stein, seed = 3 } = {}) {
  const x0 = x - b / 2 - kragen, B = b + kragen * 2, s = B / (n * 2 - 1); stein = ton(stein); for (let i = 0; i < n; i++) { const X = x0 + i * 2 * s; form(g, [[X, y - br + 1], [X, y - br - z], [X + s, y - br - z], [X + s, y - br + 1]], stein, 0.9); strich(g, [[X + .5, y - br - z + 1], [X + s - .3, y - br - z + 1]], .9, T.hell); strich(g, [[X + s * 0.72, y - br - z + 1], [X + s * 0.72, y - br]], 0.55, klar(T.tinte, 0.5), i, false); strich(g, [[X - 0.6, y - br - z], [X + s + 0.6, y - br - z]], 1.3, T.tinte, i, false); }
  if (kragen) { const m = Math.round(B / 7); for (let i = 0; i <= m; i++) { const X = x0 + 1 + i * (B - 5) / m; form(g, [[X, y], [X + 3, y], [X + 3, y + 6], [X + 1, y + 6]], mix(stein, '#5a4430', 0.3), 0.7); } } quader(g, [[x0, y - br], [x0 + B, y - br], [x0 + B, y + (kragen ? 2.5 : 1)], [x0, y + (kragen ? 2.5 : 1)]], { stein, lage: 4.6, seed, kontur: 1 });
}
export const scharte = (g, x, y, h = 11) => { const B = buendel(g, DUNKEL); B.s([[x, y - h], [x, y]], 2.3, false); B.s([[x - 2.6, y - h * 0.5], [x + 2.6, y - h * 0.5]], 1.7, false); B.aus(); strich(g, [[x + 2.4, y - h], [x + 2.4, y]], 0.5, klar(T.tinte, 0.6), 1, false); };
// Spitzbogen mit heller Laibung und einer schmalen Mittelstütze.
export function fenster(g, x, y, b = 7, h = 11) {
  const B = b / 2, t = y - h;
  const P = [[x - B, y], [x - B, t + B * 1.15], [x - B * .7, t + B * .48], [x, t],
    [x + B * .7, t + B * .48], [x + B, t + B * 1.15], [x + B, y]];
  form(g, P, '#302421', Math.min(.95, b / 5));
  strich(g, P.slice(3).map(([a, c]) => [a + b * .1, c + b * .08]), b * .23, '#fff1cb');
  strich(g, [[x - B - .6, y + .56], [x + B + .6, y + .56]], .96, '#fff7de', 2, false);
  if (b >= 4) {
    strich(g, [[x, y], [x, t + B], [x - B * .62, t + B * .63]], b * .13, T.stein, 1, false);
    strich(g, [[x, t + B], [x + B * .62, t + B * .63]], b * .12, T.stein);
  }
}
export const schild = (g, x, y, b, f = T.lasur) => { const U = [[x - b / 2, y], [x + b / 2, y], ...kurve([[x + b / 2, y], [x + b * 0.46, y + b * 0.62], [x, y + b * 1.16], [x - b * 0.46, y + b * 0.62], [x - b / 2, y]], 4)]; form(g, U, f === F.lasur ? T.lasur : f, 1.1); strich(g, [[x - b * 0.42, y + b * 0.2], [x + b * 0.34, y + b * 0.78]], b * 0.2, T.hell, 1, false); };
// Torbogen mit Keilsteinen, f: Größe. Liefert den Umriss der Öffnung zum Füllen und Nachziehen, er ist beim Rückweg gerade gezeichnet
export const torbogen = (g, x, Y, f = 1) => { const tor = (B, q) => { g.beginPath(); g.moveTo(x - B * f, Y + 2); g.lineTo(x - B * f, Y - q * f); g.arc(x, Y - q * f, B * f, Math.PI, 0); g.lineTo(x + B * f, Y + 2); g.closePath(); }; tor(16.5, 24); g.fillStyle = mix(T.stein, T.hell, 0.4); g.fill(); g.lineWidth = 0.9; g.strokeStyle = T.tinte; g.stroke(); const B = buendel(g); for (let i = 1; i < 8; i++) { const a = Math.PI + i * Math.PI / 8; B.s([[x + Math.cos(a) * 12.5 * f, Y + (Math.sin(a) * 12.5 - 24) * f], [x + Math.cos(a) * 16.5 * f, Y + (Math.sin(a) * 16.5 - 24) * f]], 0.8, false); } for (const s of [-1, 1]) for (let i = 1; i < 4; i++) B.s([[x + s * 12.5 * f, Y - i * 6 * f], [x + s * 16.5 * f, Y - i * 6 * f]], 0.7, false); B.aus(); tor(12.5, 24); return tor; };
