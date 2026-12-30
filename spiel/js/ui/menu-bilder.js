// Kleine Landschaftsbilder in der Art eines Stundenbuchs: Gegend, Jahreszeit und Hauptsache des Bildes sind wählbar.
//   landbild(g, w, h, { wo, zeit, seed, motiv })   wo: Kartenart aus mapgen (tal, fluss, see, gebirge, kueste, moor, hochebene, furt, wald, flach) · zeit 0..3 · motiv: siehe MOTIV
//   bogenbild(g, w, h, o)                          dasselbe im Rundbogen mit Goldrahmen
import { RNG } from '../core/rng.js';
import { TAU, zug, kurve, mix, klar, zitter } from './menu-malen.js';
import { ERDE as F, form as flaeche, strich as feder, papier, schraffur } from './feder.js';
import * as L from './menu-land.js';
import { mensch, figur } from './menu-leute.js';
import { drolerie, miniatur } from './menu-miniaturen.js';

const ZEIT = [ // Frühling, Sommer, Herbst, Winter: Lavierungen auf Pergament, die Jahreszeit trägt der Ton, nicht die Buntheit
  { wiese: '#95ae68', nah: '#899e54', fern: '#95ac86', laub: ['#6b8f51', '#c58a72', '#567545'], tanne: '#6f7a58', feld: ['#a7aa72', '#94785a', '#b0b27c'], schnee: 0 },
  { wiese: '#99a456', nah: '#829345', fern: '#899758', laub: ['#647b42', '#8a8e44', '#547445'], tanne: '#667252', feld: ['#c4a868', '#bb9d5c', '#acac74'], schnee: 0 },
  { wiese: '#cda13c', nah: '#bf933b', fern: '#a18d4e', laub: ['#c97d29', '#a9491a', '#de9432'], tanne: '#667052', feld: ['#94785a', '#b39a68', '#8a7050'], schnee: 0 },
  { wiese: '#e6e0cd', nah: '#ece6d5', fern: '#c9c5b6', laub: ['#d6d0be', '#cdc8b8', '#e0dbca'], tanne: '#6d7868', feld: ['#d5cfbc', '#c9c3b0', '#dfd9c6'], schnee: 1 },
];
// ---------- Tiere und Kleinigkeiten ----------
function tier(g, x, y, b, { farbe = '#8a5a34', hoerner, wolle } = {}) { // Kuh, Schaf oder Schwein, je nach Zutaten
  g.save(); g.translate(x, y); g.scale(b / 20, b / 20);
  for (const q of [-6, -3.6, 3.8, 6]) {
    const k = q > 0 ? -.38 : .68;
    flaeche(g, [[q - .45, 0], [q - .6 + k, -2.6], [q - 1.3, -5.3], [q + .86, -5.8], [q + .43 + k, -2.4], [q + .31, -.58], [q + 1, 0]], mix(farbe, '#351905', .26), .38);
  }
  feder(g, kurve([[-7.6, -9.8], [-9.5, -8.7], [-9.4, -5.4], [-10.2, -3.7]], 4), .77, F.tinte, 3, false);
  feder(g, [[-10.2, -4.9], [-10.9, -3.15]], 1.04, F.tinte);
  flaeche(g, kurve([[-8, -5], [-8.4, -10], [-3, -11.4], [4, -11], [8, -9.6], [7.6, -4.4], [0, -3.4]], 5, true), farbe, 0.9); if (wolle) for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-6 + i * 3, -10.6 + (i % 2), 2, Math.PI, TAU); g.lineWidth = 0.7; g.strokeStyle = klar(F.tinte, 0.7); g.stroke(); }
  feder(g, kurve([[-6.3, -10], [-2.7, -10.6], [2, -10.25], [5.4, -10]], 4), .71, F.hell);
  flaeche(g, kurve([[7, -10], [11, -11.4], [13.4, -8.6], [11, -6.6], [7.6, -7]], 5, true), wolle ? '#4a3b2e' : farbe, 0.8); feder(g, [[9.5, -10.2], [10.5, -9.8]], .8, F.tinte, 1, false);
  feder(g, [[8.9, -10.8], [6.8, -11.3]], 1.1, F.tinte, 2, false);
  if (hoerner) feder(g, kurve([[9, -11.4], [9.4, -14], [11.6, -14.6]], 4), 1.3, '#f1e6cf', 2, false); g.restore();
}
function segel(g, x, y, b, farbe = F.zinnober) { flaeche(g, kurve([[x - b * 0.42, y - b * 0.1], [x, y + b * 0.08], [x + b * 0.44, y - b * 0.13], [x + b * 0.3, y + b * 0.08], [x - b * 0.28, y + b * 0.1]], 5, true), '#7a5230', 1.1); feder(g, [[x, y], [x, y - b * 0.78]], 1.5, F.tinte, 1, false); flaeche(g, kurve([[x - b * 0.24, y - b * 0.7], [x + b * 0.27, y - b * 0.7], [x + b * 0.32, y - b * 0.42], [x + b * 0.24, y - b * 0.2], [x - b * 0.22, y - b * 0.2], [x - b * 0.13, y - b * 0.45]], 4, true), farbe, 1.1); }
const bienenkorb = (g, x, y, b) => { flaeche(g, kurve([[x - b / 2, y], [x - b * 0.46, y - b * 0.55], [x, y - b], [x + b * 0.46, y - b * 0.55], [x + b / 2, y]], 5, false), '#d6a648', 1); for (let i = 1; i < 4; i++) feder(g, kurve([[x - b * 0.47, y - i * b * 0.21], [x, y - i * b * 0.21 + 1.4], [x + b * 0.47, y - i * b * 0.21]], 3), 0.8, klar('#6b4513', 0.8), i, false); g.fillStyle = F.tinte; g.beginPath(); g.arc(x, y - b * 0.16, b * 0.1, 0, TAU); g.fill(); };
const garbe = (g, x, y, h) => { for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) feder(g, [[x + a * 2, y], [x - a, y - h * 0.45], [x + a * h * 0.6, y - h]], 2.2, '#dcb044', 1, false); feder(g, [[x - 3, y - h * 0.42], [x + 3, y - h * 0.42]], 1.6, '#8a5a24', 1, false); };
const fassl = (g, x, y, b) => { flaeche(g, kurve([[x - b * 0.42, y], [x - b * 0.52, y - b * 0.5], [x - b * 0.42, y - b], [x + b * 0.42, y - b], [x + b * 0.52, y - b * 0.5], [x + b * 0.42, y]], 4, true), '#ad8a5c', 1); for (const t of [0.18, 0.82]) feder(g, [[x - b * 0.46, y - b * t], [x + b * 0.46, y - b * t]], 2, '#36261a', 1, false); };
function stand(g, x, y, b, farbe) { flaeche(g, [[x - b * 0.44, y], [x - b * 0.44, y - b * 0.3], [x + b * 0.44, y - b * 0.3], [x + b * 0.44, y]], '#94754f', 1); for (const q of [-0.42, 0.42]) feder(g, [[x + b * q, y - b * 0.3], [x + b * q, y - b * 0.78]], 1.8, '#4a3220', 1, false); const n = 6; for (let i = 0; i < n; i++) flaeche(g, [[x - b * 0.52 + i * b * 1.04 / n, y - b * 0.62], [x - b * 0.44 + i * b * 0.88 / n, y - b * 0.88], [x - b * 0.44 + (i + 1) * b * 0.88 / n, y - b * 0.88], [x - b * 0.52 + (i + 1) * b * 1.04 / n, y - b * 0.62]], i % 2 ? '#f3e8cd' : farbe, 0.8); for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x - b * 0.32 + i * b * 0.16, y - b * 0.34, b * 0.07, 0, TAU); g.fillStyle = ['#9c4f3a', '#b2934e', '#8c9160', '#9c4f3a', '#a9764a'][i]; g.fill(); g.lineWidth = 0.7; g.strokeStyle = F.tinte; g.stroke(); } }

// ---------- Hauptsache des Bildes: (g, W, H, Z, r) im Feld W x 300, Boden der Bildmitte bei y 236 ----------
const X = (W, t) => W * t;
export const MOTIV = {
  burg: (g, W, H, Z) => L.burg(g, X(W, 0.52), 214, 151, { art: 'gross', farbe: F.lasur, schnee: Z.schnee }),
  dorf: (g, W, H, Z, r) => { L.dorf(g, X(W, 0.5), 214, Math.min(220, W * .55), { seed: r.int(1, 99), schnee: Z.schnee }); mensch(g, X(W, 0.32), 262, 35, { kleid: F.lasur, gang: 1, mit: 'stab' }); mensch(g, X(W, 0.4), 266, 34, { kleid: F.zinnober, haube: '#f3e8cd', lang: 1, mit: 'korb', pose: 'tragen', dir: -1 }); },
  brot: (g, W, H, Z) => { L.muehle(g, X(W, 0.66), 216, 141, { a: 0.4 }); L.haus(g, X(W, 0.3), 224, 62, { seed: 4, rauch: 1, schnee: Z.schnee }); for (const [x, y] of [[0.2, 262], [0.31, 270], [0.45, 260]]) garbe(g, X(W, x), y, 24); mensch(g, X(W, 0.56), 262, 26, { kleid: '#e9e1cc', haube: '#d6c39d', arm: 0.6 }); },
  bier: (g, W, H, Z) => { L.haus(g, X(W, 0.36), 222, 84, { seed: 6, rauch: 1, schnee: Z.schnee }); for (let i = 0; i < 5; i++) { const x = X(W, 0.62) + i * 15, y = 226 + (i % 2) * 6; feder(g, [[x, y], [x + 1, y - 66]], 2, '#6b4a2a', i, false); feder(g, kurve([[x - 3, y], [x + 4, y - 16], [x - 4, y - 32], [x + 4, y - 48], [x - 2, y - 64]], 5), 3.4, Z.schnee ? '#8a8f7a' : '#8c9160', i, false); } fassl(g, X(W, 0.3), 262, 24); fassl(g, X(W, 0.44), 268, 24); mensch(g, X(W, 0.58), 268, 27, { kleid: F.zinnober, haube: F.moos, dir: -1, arm: 0.7 }); },
  wein: (g, W, H, Z) => { L.huegel(g, X(W, 0.62), 232, W * 0.86, 74, { farbe: mix(Z.wiese, '#979a66', 0.3), seed: 3 }); for (let k = 0; k < 4; k++) for (let i = 0; i < 9; i++) { const x = X(W, 0.3) + i * W * 0.075 + k * 5, y = 192 + k * 16 + Math.abs(i - 4.5) * 2.2; feder(g, [[x, y], [x, y - 11]], 1.2, '#5a3d20', i, false); g.beginPath(); g.arc(x, y - 8, 3.6, 0, TAU); g.fillStyle = Z.schnee ? '#b8b8a8' : i % 3 ? '#979a66' : '#6b3a78'; g.fill(); g.lineWidth = 0.6; g.strokeStyle = klar(F.tinte, 0.7); g.stroke(); } L.palas(g, X(W, 0.2), 226, 52, 42, {}); mensch(g, X(W, 0.46), 268, 27, { kleid: '#6d5666', haube: '#d6c39d' }); fassl(g, X(W, 0.62), 272, 26); },
  kloster: (g, W, H, Z) => { L.kloster(g, X(W, 0.5), 218, 190, { schnee: Z.schnee }); for (let i = 0; i < 3; i++) mensch(g, X(W, 0.3) + i * 20, 258 + i * 3, 23, { kleid: i % 2 ? '#6b5236' : '#8a6b48', haube: '#5a4632' }); },
  stein: (g, W, H, Z) => { flaeche(g, zitter([[X(W, 0.42), 232], [X(W, 0.47), 168], [X(W, 0.6), 140], [X(W, 0.78), 146], [W + 6, 160], [W + 6, 236]], 3, 16, 4, true), '#b7ad99', 1.6); for (let i = 0; i < 4; i++) feder(g, zitter([[X(W, 0.47) + i * 4, 172 + i * 17], [X(W, 0.7), 168 + i * 17], [W, 176 + i * 16]], 2, 14, i), 1.1, klar(F.tinte, 0.5), i, true); for (const [x, y] of [[0.14, 258], [0.24, 258], [0.19, 247], [0.34, 264]]) L.rechteck(g, X(W, x), y - 11, 24, 11, '#cfc4ae'); mensch(g, X(W, 0.5), 256, 27, { kleid: '#a68f58', haube: '#8a6a43', arm: 1 }); mensch(g, X(W, 0.7), 252, 26, { kleid: F.lasur, haube: '#d6c39d', dir: -1, arm: 0.8 }); tier(g, X(W, 0.36), 246, 34, { farbe: '#9a6a3c', hoerner: 1 }); },
  eisen: (g, W, H, Z) => { L.berg(g, X(W, 0.6), 238, W * 0.9, 120, { seed: 9, farbe: '#8d8478', schnee: Z.schnee ? 0.7 : 0.1 }); flaeche(g, kurve([[X(W, 0.52), 236], [X(W, 0.53), 206], [X(W, 0.6), 194], [X(W, 0.67), 206], [X(W, 0.68), 236]], 4), '#1d1510', 1.4); for (const q of [0.52, 0.68]) L.rechteck(g, X(W, q) - 2, 200, 5, 37, '#7a5230'); L.rechteck(g, X(W, 0.5), 196, W * 0.2, 6, '#94754f'); mensch(g, X(W, 0.4), 258, 27, { kleid: '#6b5236', haube: '#d99a1c', arm: 0.4 }); mensch(g, X(W, 0.76), 262, 26, { kleid: F.zinnober, haube: '#5a4632', dir: -1 }); for (const [x, y] of [[0.2, 256], [0.26, 262], [0.16, 264]]) { g.beginPath(); g.arc(X(W, x), y, 8, 0, TAU); g.fillStyle = '#6a5a54'; g.fill(); g.lineWidth = 1; g.strokeStyle = F.tinte; g.stroke(); } },
  markt: (g, W, H, Z) => { L.dorf(g, X(W, 0.52), 196, 169, { seed: 3, schnee: Z.schnee }); stand(g, X(W, 0.24), 252, 54, F.zinnober); stand(g, X(W, 0.74), 256, 56, F.lasur); mensch(g, X(W, 0.44), 262, 26, { kleid: F.moos, arm: 0.4 }); mensch(g, X(W, 0.53), 266, 25, { kleid: '#a68f58', haube: '#f3e8cd', dir: -1, arm: 0.6 }); },
  fest: (g, W, H, Z) => { feder(g, [[X(W, 0.5), 252], [X(W, 0.5), 132]], 4, '#94754f', 1, false); for (const [y, b] of [[150, 26], [170, 34]]) { g.beginPath(); g.ellipse(X(W, 0.5), y, b, 6, 0, 0, TAU); g.lineWidth = 4.4; g.strokeStyle = F.tinte; g.stroke(); g.lineWidth = 3; g.strokeStyle = F.moos; g.stroke(); } for (let i = 0; i < 6; i++) feder(g, kurve([[X(W, 0.5), 140], [X(W, 0.5) + (i - 2.5) * 20, 178], [X(W, 0.5) + (i - 2.5) * 30, 216]], 5), 2.2, i % 2 ? F.zinnober : F.gold, i, false); for (let i = 0; i < 6; i++) mensch(g, X(W, 0.5) + (i - 2.5) * 32, 252 + (i % 2) * 9, 26, { kleid: [F.lasur, F.zinnober, F.moos, F.gold, '#6d5666', F.zinnober][i], haube: i % 2 ? '#f3e8cd' : null, dir: i % 2 ? -1 : 1, arm: 1 }); },
  vieh: (g, W, H, Z) => { L.haus(g, X(W, 0.7), 222, 96, { seed: 8, schnee: Z.schnee }); tier(g, X(W, 0.28), 254, 44, { farbe: '#9a5f36', hoerner: 1 }); tier(g, X(W, 0.52), 262, 40, { farbe: '#c9b08a', hoerner: 1 }); tier(g, X(W, 0.16), 270, 30, { farbe: '#ece4d2', wolle: 1 }); tier(g, X(W, 0.38), 278, 30, { farbe: '#ece4d2', wolle: 1 }); mensch(g, X(W, 0.72), 266, 27, { kleid: F.lasur, haube: '#f3e8cd', dir: -1 }); },
  bienen: (g, W, H, Z) => { L.haus(g, X(W, 0.72), 222, 62, { seed: 5, schnee: Z.schnee }); flaeche(g, [[X(W, 0.12), 250], [X(W, 0.12), 243], [X(W, 0.58), 243], [X(W, 0.58), 250]], '#94754f', 1); for (let i = 0; i < 4; i++) bienenkorb(g, X(W, 0.19) + i * W * 0.11, 243, 26); mensch(g, X(W, 0.66), 268, 27, { kleid: '#e9e1cc', haube: '#d6c39d', dir: -1, arm: 0.4 }); g.fillStyle = F.tinte; for (let i = 0; i < 12; i++) g.fillRect(X(W, 0.14) + ((i * 53) % 100) / 100 * W * 0.5, 190 + (i * 29) % 40, 1.8, 1.4); },
  fisch: (g, W, H) => { segel(g, X(W, 0.62), 214, 66); segel(g, X(W, 0.24), 194, 36, '#e9e1cc'); mensch(g, X(W, 0.36), 272, 27, { kleid: F.moos, haube: '#8a5a34', arm: 0.7 }); feder(g, kurve([[X(W, 0.36) + 8, 256], [X(W, 0.5), 226], [X(W, 0.56), 246]], 5), 1.2, F.tinte, 3, false); },
  kalt: (g, W, H, Z) => { L.dorf(g, X(W, 0.55), 210, 174, { seed: 12, schnee: 1 }); mensch(g, X(W, 0.28), 262, 27, { kleid: F.zinnober, haube: '#5a4632' }); L.rechteck(g, X(W, 0.36), 254, 26, 8, '#94754f'); for (let i = 0; i < 4; i++) L.rechteck(g, X(W, 0.36) + 2 + i * 6, 249, 5, 6, '#a5773f'); },
  krank: (g, W, H, Z) => { L.haus(g, X(W, 0.34), 222, 74, { seed: 2, rauch: 1, schnee: Z.schnee }); L.haus(g, X(W, 0.7), 216, 62, { seed: 9, schnee: Z.schnee }); mensch(g, X(W, 0.5), 264, 28, { kleid: '#737a4c', haube: '#f3e8cd', arm: 0.5 }); mensch(g, X(W, 0.64), 268, 24, { kleid: '#a89470', dir: -1 }); for (let i = 0; i < 6; i++) L.huegel(g, X(W, 0.12) + i * 11, 276, 9, 8, { farbe: '#979a66', seed: i, kontur: 0.8 }); },
};
// Randzeichnung, wie Schreiber sie wirklich an den Blattrand setzten: ein Gewappneter stellt sich einer Schnecke. Es steht unentschieden.
export function schneckenkampf(g, w, h) {
  if (drolerie(g, w, h)) return;
  const b = Math.min(w, h * 1.5); g.save(); g.translate(w / 2, h * 0.76); g.scale(b / 200, b / 200); feder(g, kurve([[-96, 3], [-40, 0], [30, 4], [96, 1]], 8), 1.3, F.tinte, 3, true); for (let i = 0; i < 12; i++) feder(g, [[-90 + i * 16, 3], [-91 + i * 16 + (i % 3), -3 - (i % 4)]], 0.9, klar(F.tinte, 0.7), i, true);
  flaeche(g, kurve([[94, 0], [84, -5], [60, -7], [38, -9], [27, -24], [16, -31], [9, -27], [13, -14], [8, -3], [20, 1]], 6, true), '#c3ab82', 1.1); for (const [x, y] of [[3, -46], [11, -48]]) { feder(g, kurve([[x + 9, -29], [x + 5, -38], [x, y]], 4), 1.1, F.tinte, 1, false); feder(g, [[x - 1, y], [x + 1, y]], 2.2, F.tinte, 1, false); } for (let i = 0; i < 9; i++) feder(g, [[30 + i * 6, -2], [32 + i * 6, -5]], 0.8, klar(F.tinte, 0.6), i);
  const R = Array.from({ length: 26 }, (_, i) => [56 + Math.cos(i / 26 * TAU) * 27, -31 + Math.sin(i / 26 * TAU) * 25]), Sp = []; flaeche(g, R, '#a98a62', 1.3); for (let a = 0.4; a < 16; a += 0.3) Sp.push([56 + Math.cos(a) * (26 - a * 1.6), -31 + Math.sin(a) * (24 - a * 1.5)]); feder(g, Sp, 1.4, F.tinte, 2, true); for (let i = 0; i < 26; i++) { const a = i * 0.24 - 1.2, q = i % 2 ? 0.94 : 0.78; feder(g, [[56 + Math.cos(a) * 26 * q, -31 + Math.sin(a) * 24 * q], [56 + Math.cos(a) * 26 * (q - 0.13), -31 + Math.sin(a) * 24 * (q - 0.13)]], 0.8, klar(F.tinte, 0.6), i); }
  figur(g, -44, 1, 66, { pose: 'schwert', mit: 'schwert', kleid: F.lasur, kopf: 'becken', k: 1.1 }); g.restore();
}
// Worte im Auftrag → Bildthema
const WORT = [['bier', /bier|hopfen|brau|wirtshaus/i], ['wein', /wein|kelter|traube/i], ['brot', /brot|mehl|mühle|weizen|korn|backhaus/i], ['bienen', /kerze|wachs|biene|honig/i], ['kloster', /kloster|messe|münster|kirche|segen|abt/i], ['fest', /fest|tanz|turnier|ehre|maibaum/i], ['krank', /fieber|krank|ratte|heil/i], ['eisen', /eisen|schmied|waffe|bergwerk|grube/i], ['stein', /stein|mauer|quader|maurer/i], ['vieh', /käse|kuh|vieh|schaf|wolle|gewänd|tuch/i], ['fisch', /fisch|see|boot/i], ['markt', /markt|gold|handel|münze/i], ['kalt', /winter|schnee|frost/i]];
export const motivVon = mi => { for (const T of [[mi.n, mi.sub], (mi.goals || []).map(z => z.txt), (mi.intro || []).map(t => t.txt || t)]) for (const t of T) for (const [k, r] of WORT) if (t && r.test(t)) return k; return ['dorf', 'burg', 'vieh', 'markt'][(mi.n || '').length % 4]; };

// ---------- Gegend ----------
export function landbild(g, w, h, { wo = 'tal', zeit = 1, seed = 1, motiv = 'dorf' } = {}) {
  if (miniatur(g, w, h, { motiv, wo, zeit })) return;
  const H = 300, f = h / H * Math.min(1.25, Math.max(1, w / h * .54)), W = w / f, Z = ZEIT[(zeit = motiv === 'kalt' ? 3 : zeit) & 3], r = new RNG(seed * 91 + 7), T = [], bg = [], hain = (n, x0, x1, y0, y1, h0, h1, laub) => { for (let i = 0; i < n; i++) T.push([r.range(x0, x1) * W, r.range(y0, y1), r.range(h0, h1), r.chance(laub)]); };
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.translate(0, h - H * f); g.scale(f, f);
  papier(g, 0, 0, W, H, { seed, fleck: 0, rand: 0.6 });
  L.himmel(g, 0, 0, W, H, { zeit, seed });
  const wild = wo === 'gebirge' || wo === 'tal' || wo === 'hochebene' || wo === 'see' || wo === 'kueste', hoch = wo === 'gebirge' ? 1.35 : wo === 'tal' ? 1.05 : 0.8; if (wild) for (const [x, b, q] of [[0.1, 150, 86], [0.86, 160, 96], [0.42, 170, 74]]) L.berg(g, W * x + r.range(-10, 10), 172, b, q * hoch, { seed: seed + Math.round(x * 50), farbe: F.grau, schnee: zeit === 3 ? 0.75 : 0.36, grund: zeit === 3 ? '#edf0ef' : '#a5bfdd' });
  if (wo === 'hochebene') { const U = zitter([[W * 0.48, 184], [W * 0.54, 132], [W * 0.62, 124], [W + 8, 120], [W + 8, 188]], 2.4, 14, seed, true); flaeche(g, U, '#cfc09a', 1.2); schraffur(g, U, { dx: 0.12, dy: 1, s: 5, w: 1, farbe: klar(F.tinte, 0.5), luecke: 0.3, seed }); }
  for (const [x, b, q] of [[0.2, 0.9, 40], [0.78, 0.95, 46]]) L.huegel(g, W * x, 190, W * b, q, { farbe: Z.fern, seed: seed + b * 10, kontur: 1.2 });
  const boden = (y, farbe, wk) => { const K = kurve([[-10, y + wk], [W * 0.3, y - wk], [W * 0.62, y + wk * 0.6], [W + 10, y - wk]], 8), v = g.createLinearGradient(0, y - 10, 0, y + 70); v.addColorStop(0, mix(farbe, F.papier, 0.45)); v.addColorStop(1, mix(farbe, '#6a5434', Z.schnee ? 0.06 : 0.16)); zug(g, [...K, [W + 10, H + 10], [-10, H + 10]], true); g.fillStyle = v; g.fill(); feder(g, K, 1.3, klar(F.tinte, 0.55), Math.round(y)); return [...K, [W + 10, H + 10], [-10, H + 10]]; };
  boden(184, Z.wiese, 5); const eis = zeit === 3 ? '#a9c6d6' : '#4f8ab4';
  if (motiv === 'fisch') L.see(g, wo === 'kueste' ? [[-30, 200], [W * 0.4, 184], [W + 30, 188], [W + 30, 244], [W * 0.5, 236], [-30, 252]] : [[W * 0.08, 216], [W * 0.32, 192], [W * 0.7, 190], [W * 0.96, 208], [W * 0.78, 238], [W * 0.36, 242]], { seed, farbe: eis });
  else if (wo === 'see' || wo === 'kueste') { L.see(g, [[-40, 188], [W * 0.3, 181], [W * 0.7, 183], [W + 40, 186], [W + 40, 203], [W * 0.6, 207], [W * 0.25, 206], [-40, 205]], { seed, farbe: eis }); segel(g, W * 0.1, 199, 26, '#e9e1cc'); }
  else if (wo === 'fluss' || wo === 'furt' || wo === 'tal') L.fluss(g, [[W * 0.9, 178, 3], [W * 0.82, 194, 5], [W * 0.94, 214, 8], [W * 0.84, 240, wo === 'fluss' ? 17 : 11], [W * 0.98, 276, wo === 'fluss' ? 26 : 17], [W * 0.9, 312, wo === 'fluss' ? 34 : 22]], { seed, farbe: eis });
  else if (wo === 'moor') for (const [x, y, b] of [[0.16, 214, 0.2], [0.84, 226, 0.22], [0.5, 206, 0.12]]) L.see(g, [[W * (x - b / 2), y], [W * x, y - 7], [W * (x + b / 2), y], [W * x, y + 9]], { seed: seed + y, farbe: '#5a6a58' });
  if (wo === 'flach' || wo === 'hochebene' || wo === 'tal' || wo === 'moor') for (const [x, y, b, q, c] of [[0.04, 206, 0.2, 13, 0], [0.7, 204, 0.19, 12, 1], [0.27, 200, 0.16, 10, 2]]) L.feld(g, [[W * x, y], [W * (x + b), y - 3], [W * (x + b * 1.12), y + q], [W * (x + 0.02), y + q + 3]], { farbe: Z.feld[c], seed: seed + c, n: 6 });
  hain(wo === 'wald' ? 34 : 9, -0.02, 1.02, 186, 206, 24, 36, wo === 'wald' ? 0.35 : 0.5); if (wo === 'wald') { hain(12, -0.03, 0.18, 206, 246, 44, 62, 0.4); hain(12, 0.84, 1.03, 206, 246, 44, 62, 0.4); } T.sort((a, b) => a[1] - b[1]); for (const [x, y, q, laub] of T) if (Math.abs(x / W - 0.5) > 0.24 || (y < 200 && wo !== 'see' && wo !== 'kueste')) laub && !(zeit === 3 && q > 40) ? L.laub(g, x, y, q, { farbe: r.pick(Z.laub), seed: Math.round(x) }) : L.tanne(g, x, y, q, { farbe: Z.tanne, seed: Math.round(x), schnee: Z.schnee });
  // Kleinere Baumgruppen gliedern die Seiten der breiten Miniaturen.
  if (W > 400 && wo !== 'see' && wo !== 'kueste' && motiv !== 'fisch') {
    for (const [u, q, y] of [[.135, 71, 231], [.088, 58, 224], [.80, 68, 229], [.756, 52, 226]]) {
      const o = { seed: seed + q, schnee: Z.schnee };
      if (Z.schnee) L.tanne(g, W * u, y, q, o);
      else L.laub(g, W * u, y, q, { ...o, farbe: Z.laub[(q + 1) % 3] });
    }
  }
  const vorn = boden(238, Z.nah, 4); g.save(); zug(g, vorn, true); g.clip();
  L.wiesenrand(g, 0, W, 239, 300, seed, zeit);
  L.weg(g, [[W * 0.42, 310], [W * 0.5, 276], [W * 0.44, 252], [W * 0.53, 228]], { breite: 9, farbe: Z.schnee ? '#d8d2c2' : '#dcc18a', seed }); g.restore(); (MOTIV[motiv] || MOTIV.dorf)(g, W, H, Z, r);
  for (const s of [-1, 1]) { const x = s < 0 ? -2 : W + 2; if (wo === 'moor') for (let i = 0; i < 7; i++) feder(g, [[x - s * (4 + i * 5), 300], [x - s * (6 + i * 5), 276 - (i % 3) * 7]], 1.8, '#7d6b3a', i, true); else if (zeit === 3) L.tanne(g, x - s * 10, 306, 74, { farbe: Z.tanne, schnee: 1, seed: 4 }); else L.laub(g, x - s * 6, 324, 78, { farbe: Z.laub[s < 0 ? 0 : 2], seed: 7 }); }
  if (zeit === 3) { g.fillStyle = 'rgba(255,255,255,.9)'; for (let i = 0; i < 46; i++) { g.beginPath(); g.arc(r.range(0, W), r.range(10, 290), r.range(0.7, 1.7), 0, TAU); g.fill(); } } g.restore();
}
// Ein schmaler, innen und außen mit brauner Tinte linierter Blattgoldbogen.
export function bogenbild(g, w, h, o = {}) {
  if (Math.min(w, h) < 3) return;
  if (o.motiv === 'burg' && miniatur(g, w, h, o)) {
    if (o.matt) { g.save(); g.fillStyle = '#ecdfc480'; g.fillRect(0, 0, w, h); g.restore(); }
    return;
  }
  const rand = Math.min(5, Math.min(w, h) * .026);
  function bogen(d) {
    const rx = w / 2 - d, ry = h * .33 - d;
    g.beginPath();
    g.moveTo(d, h - d);
    g.lineTo(d, d + ry);
    g.ellipse(w / 2, d + ry, rx, ry, 0, Math.PI, TAU);
    g.lineTo(w - d, h - d);
    g.closePath();
  }
  g.save();
  bogen(rand * .5);
  g.clip();
  landbild(g, w, h, o);
  if (o.matt) { g.fillStyle = 'rgba(236,223,196,.5)'; g.fillRect(0, 0, w, h); }
  g.restore();

  g.save();
  const gold = g.createLinearGradient(0, 0, w, h);
  for (const [t, f] of [[0, '#aa671d'], [.23, '#f2cd6c'], [.41, '#b87526'], [.7, '#daa246'], [.86, '#efcc73'], [1, '#be7d2c']]) gold.addColorStop(t, f);
  bogen(rand * .5);
  for (const [d, f] of [[1, '#663812'], [.68, gold]]) {
    g.lineWidth = rand * d; g.strokeStyle = f; g.stroke();
  }
  g.setLineDash([rand * .16, rand * .56, rand * .24, rand * .46]);
  g.lineWidth = rand * .23; g.strokeStyle = '#fff2b8'; g.stroke();
  g.restore();
}
