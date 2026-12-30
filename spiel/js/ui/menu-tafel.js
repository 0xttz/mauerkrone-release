// Die Landtafel des Firngaus: gemalte Landkarte für Kampagne und Handbuch, mit allen Orten der Geschichte.
import { RNG } from '../core/rng.js';
import { zug, kurve, klar, zitter } from './menu-malen.js';
import { T, papier, umriss, gemerkt } from './feder.js';
import * as L from './menu-land.js';

// Gemalt wird in Einheiten: alle Orte liegen in 0..1000 x 0..820, rechts davon ist Platz für den Brief. Das Bild füllt jedes Feld:
// Höhe bestimmt den Maßstab, bei schmalen Feldern die Breite; dann wächst das Pergament nach oben.
export const TH = 820;
export const passung = (w, h, frei = 470) => { const f = Math.min(h / TH, (w - frei) / 1010); return { f, W: w / f, oben: h / f - TH }; };
// In der Kampagne brauchen die Wachssiegel bei Hofstatt und an der Klamm
// auch im Tastaturfokus Platz. Bild und Trefferflächen teilen sich dieses Maß.
export function kampagnenmass(w, h, frei = 470) {
  const f = Math.min((h - 32) / TH, (w - frei - 60) / 1010);
  const links = Math.max(60, Math.min(150, (w - frei - 1000 * f) / 2)) / f;
  return { f, W: w / f - links, oben: (h - 32) / f - TH, links };
}
// Orte: x, y (Fuß des Bildes), b Breite, Art; n Anzeigename. s = Suchworte in Missionstexten. still: ohne Pfeil bei der Auswahl, er stünde auf dem Namen darüber
export const ORTE = {
  hofstatt: { n: 'Hofstatt', x: 56, y: 706, b: 104, stadt: 1 }, klamm: { n: 'Rauschachklamm', x: 114, y: 782, b: 76, dorf: 1 },
  zinnwart: { n: 'Zinnwart', x: 190, y: 722, b: 150, art: 'gross', f: '#2c63ad', gross: 1 }, haferschwand: { n: 'Haferschwand', x: 330, y: 770, b: 112, dorf: 1 }, seligenwang: { n: 'Seligenwang', x: 128, y: 560, b: 120, kloster: 1 }, kienreut: { n: 'Kienreut', x: 107, y: 632, b: 76, dorf: 1, still: 1 },
  lautenbruck: { n: 'Lautenbruck', x: 420, y: 650, b: 118, art: 'bunt', f: '#3f7d34' }, gerstwang: { n: 'Gerstwang', x: 556, y: 752, b: 104, dorf: 1 }, marktbrugg: { n: 'Marktbrugg', x: 640, y: 596, b: 150, stadt: 1, gross: 1 }, zwieselburg: { n: 'Zwieselburg', x: 818, y: 716, b: 128, art: 'doppel', f: '#b8321f' }, hopfwang: { n: 'Hopfwang', x: 716, y: 778, b: 92, dorf: 1 },
  kargenstein: { n: 'Kargenstein', x: 882, y: 566, b: 122, art: 'zoll', f: '#33363d' }, immenwang: { n: 'Immenwang', x: 300, y: 540, b: 86, dorf: 1 }, labenau: { n: 'Labenau', x: 470, y: 500, b: 118, art: 'garten', f: '#d99a1c' }, kohlstatt: { n: 'Kohlstatt', x: 110, y: 430, b: 96, art: 'holz', f: '#c8641b' }, salzau: { n: 'Salzau', x: 300, y: 412, b: 112, art: 'salz', f: '#1f8f86' },
  lodenried: { n: 'Lodenried', x: 940, y: 440, b: 78, dorf: 1 }, lotrecht: { n: 'Lotrecht', x: 720, y: 446, b: 116, art: 'streng', f: '#7a3b8f' }, quaderau: { n: 'Quaderau', x: 842, y: 352, b: 112, art: 'mauer', f: '#b8321f' }, erzwang: { n: 'Erzwang', x: 430, y: 330, b: 96, art: 'fels', f: '#c8641b' }, firnegg: { n: 'Firnegg', x: 634, y: 236, b: 124, art: 'firn', f: '#2c63ad', gross: 1 },
};

const mess = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
export const schildbreite = o => { mess.font = `600 ${o.gross ? 20.4 : 17}px "Grenze Gotisch", serif`; return mess.measureText(o.n).width + 20; };
export function schild(g, x, y, text, { gr = 17, gross = 0 } = {}) { // Namenszettel unter einem Ort: ausgespartes helles Pergament, dünne Federlinie
  g.save(); g.font = `600 ${gross ? gr * 1.2 : gr}px "Grenze Gotisch", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(text).width + 20, h = gross ? 26 : 22, U = zitter([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], 0.8, 9, Math.round(x), true); zug(g, U, true); g.fillStyle = 'rgba(238,229,205,.95)'; g.fill(); umriss(g, U, 0.95, klar(T.tinte, 0.85), Math.round(x)); if (gross) umriss(g, zitter([[x - w / 2 + 2.6, y - h / 2 + 2.6], [x + w / 2 - 2.6, y - h / 2 + 2.6], [x + w / 2 - 2.6, y + h / 2 - 2.6], [x - w / 2 + 2.6, y + h / 2 - 2.6]], 0.4, 9, Math.round(y), true), 0.6, klar(T.zinnober, 0.8), 3); g.fillStyle = gross ? '#75231a' : '#2a1d13'; g.fillText(text, x, y - 0.5); g.restore(); return w;
}
// Alles, was auf der Karte steht, nach Tiefe: Bergreihen, Wälder, Orte. W Wälder [x, y, rx, ry, laub, h]
export function legeLand(g, { berge = [], waelder = [], orte = [], mehr = [] }) {
  const Fo = waelder.map(([x, y, rx, ry, laub = 0, h = 19], i) => L.forst(x, y, rx, ry, { laub, h, seed: i + 3 })), D = [...mehr]; for (const [x, y, b, h, s] of berge) D.push([y, () => L.berg(g, x, y, b, h, { seed: s })]); Fo.forEach(f => { for (const b of f.B) D.push([b[1], () => L.baumzeichen(g, b)]); });
  for (const o of orte) D.push([o.y, () => { if (o.art) L.burg(g, o.x, o.y, o.b, { art: o.art, farbe: o.f }); else if (o.kloster) L.kloster(g, o.x, o.y, o.b); else if (o.stadt) L.stadt(g, o.x, o.y, o.b, { seed: 5 }); else L.dorf(g, o.x, o.y - o.b * 0.1, o.b, { seed: Math.round(o.x), kirche: o.b > 80 }); }]); for (const f of Fo) f.ton(g); D.sort((a, b) => a[0] - b[0]); for (const d of D) d[1]();
}
// Wappen des Firngaus: geteilt, oben ein Berg, unten der Fluss
export function gauwappen(g, x, y, b) { const U = kurve([[x + b / 2, y], [x + b * 0.48, y + b * 0.62], [x, y + b * 1.2], [x - b * 0.48, y + b * 0.62], [x - b / 2, y]], 6), P = [[x - b / 2, y], ...U]; zug(g, P, true); g.save(); g.fillStyle = '#e6dbc0'; g.fill(); g.clip(); g.fillStyle = klar(T.lasur, 0.86); g.fillRect(x - b, y, b * 2, b * 0.62); g.fillStyle = '#e6dbc0'; for (const [u, h, w] of [[-0.24, 0.3, 0.34], [0.24, 0.3, 0.34], [0, 0.48, 0.42]]) { zug(g, [[x + (u - w / 2) * b, y + b * 0.63], [x + u * b, y + b * (0.63 - h)], [x + (u + w / 2) * b, y + b * 0.63]], true); g.fill(); g.lineWidth = 0.8; g.strokeStyle = klar(T.tinte, 0.8); g.stroke(); } g.fillStyle = klar(T.zinnober, 0.9); g.fillRect(x - b, y + b * 0.62, b * 2, b); g.lineWidth = b * 0.09; g.strokeStyle = '#e6dbc0'; for (const q of [0.76, 0.93]) { zug(g, kurve(Array.from({ length: 7 }, (_, i) => [x - b * 0.6 + i * b * 0.2, y + b * q + (i % 2 ? 1 : -1) * b * 0.035]), 5)); g.stroke(); } g.restore(); umriss(g, P, 1.8, T.tinte, 4); }

// reise: [[ort, ort], …] schon zurückgelegte Wege, in Zinnober gepunktet. sicht: rechter Rand des freien Kartenteils in Bildpunkten, davor steht die Windrose
export const landtafel = (g, w, h, o = {}) => gemerkt(g, w, h, 'landtafel', JSON.stringify([o.reise, o.frei, o.sicht, o.kampagne]), q => malelandtafel(q, w, h, o));
function malelandtafel(g, w, h, { reise = [], frei, sicht = w - 492, kampagne = false } = {}) {
  const { f, W: TW, oben, links = 0 } = (kampagne ? kampagnenmass : passung)(w, h, frei), r = new RNG(77); papier(g, 0, 0, w, h, { seed: 6, falze: [['s', 0.335], ['s', 0.67], ['w', 0.5]], fleck: 2 }); g.save(); g.beginPath(); g.rect(10, 10, w - 20, h - 20); g.clip(); g.scale(f, f); g.translate(links, oben); const O = Object.values(ORTE), sx = Math.max(940, sicht / f - links - 62), breit = P => P.filter(p => p[0] < TW + 80);
  const unterWimpel = kampagne && (sx + links) * f < 952;
  L.windrose(g, sx, unterWimpel ? 194 / f - oben : 128 - oben * 0.5, 44, { strahlen: 2400 });
  // Rauschach mit See
  const Fl = [[[672, 246, 1.8], [702, 306, 4], [668, 350, 7], [612, 378, 9], [570, 408, 12]], [[590, 432, 11], [628, 470, 13], [590, 516, 14], [602, 560, 15], [690, 612, 17], [742, 656, 19], [704, 706, 21], [646, 742, 23], [660, 790, 26], [700, 845, 30]], [[1046, 296, 1.8], [1020, 372, 5], [1000, 440, 8], [1010, 500, 9], [960, 560, 11], [860, 604, 12], [742, 640, 13]]]; L.fluss(g, Fl[2], { seed: 9 }); L.fluss(g, Fl[0], { seed: 3 }); L.fluss(g, Fl[1], { seed: 8 }); L.see(g, [[352, 440], [402, 414], [480, 404], [560, 402], [606, 418], [590, 444], [520, 456], [436, 458], [380, 460]], { seed: 6 });
  // Straßen
  const S = [[[56, 710], [82, 748], [114, 784], [156, 756], [190, 726]], [[190, 726], [262, 756], [330, 772], [440, 742], [556, 756], [650, 770], [716, 780], [780, 750], [818, 720]], [[262, 756], [300, 690], [420, 654], [520, 630], [640, 598], [760, 580], [882, 568]], [[190, 726], [128, 690], [92, 634], [100, 596], [128, 562], [210, 548], [300, 542], [380, 520], [470, 502], [540, 540], [640, 598]], [[128, 562], [96, 500], [110, 432], [200, 418], [300, 414], [352, 372], [430, 332]], [[640, 598], [690, 530], [720, 448], [780, 400], [842, 354], [800, 318], [734, 288], [668, 250], [634, 238]], [[882, 568], [930, 500], [940, 442], [890, 392], [842, 354]], [[882, 568], [1000, 600], [1120, 580], [1260, 610], [1400, 590], [1560, 620]], [[818, 720], [940, 740], [1080, 716], [1240, 742], [1420, 720], [1560, 744]]]; for (const P of S) L.pfad(g, P);
  // Felder und Streuzeichen
  const Fd = (x, y, b, t, farbe, s) => L.feld(g, [[x, y], [x + b, y - t * 0.16], [x + b * 1.16, y + t * 0.8], [x + b * 0.1, y + t]], { farbe, seed: s, n: 6 }); Fd(388, 782, 66, 20, T.ocker, 1); Fd(232, 784, 40, 18, T.laub, 2); Fd(474, 768, 34, 18, T.ocker, 4); Fd(770, 790, 54, 18, T.laub, 5); Fd(214, 566, 40, 16, T.ocker, 6); Fd(350, 556, 46, 15, T.ocker, 7); Fd(524, 610, 50, 16, T.ocker, 8); Fd(962, 458, 40, 13, T.laub, 9);
  const eng = O.map(o => [o.x, o.y - o.b * 0.16, o.b * 0.62, o.b * 0.52]), nass = Fl.flat(); L.streu(g, 230, 20, 330, TW, 812, (x, y) => !eng.some(([a, b, c, d]) => Math.abs(x - a) < c && Math.abs(y - b) < d) && !nass.some(p => Math.hypot(p[0] - x, p[1] - y) < 34) && !(x > 340 && x < 620 && y > 396 && y < 468), 5);
  reise.forEach(([a, b], n) => { g.globalAlpha = reise.length - n > 5 ? 0.45 : 1; const A = ORTE[a], B = ORTE[b]; L.pfad(g, [[A.x, A.y + 8], [(A.x + B.x) / 2 + (B.y - A.y) * 0.12, (A.y + B.y) / 2 - (B.x - A.x) * 0.1 + 12], [B.x, B.y + 8]], { farbe: T.zinnober, w: 1.9, ab: 6.4 }); }); g.globalAlpha = 1; // ältere Wege verblassen
  L.bruecke(g, 648, 592, 42, { h: 8 }); L.bruecke(g, 654, 774, 48, { h: 9 }); L.bruecke(g, 927, 581, 30, { h: 6 });
  // Firngrat: Bergzeichen in Reihen, um die Orte herum ausgespart
  const Be = []; for (const [k, [y, b, H]] of [[176, 122, 84], [222, 136, 92], [268, 128, 80], [306, 108, 58]].entries()) for (let x = -20 + (k % 2) * 52; x < TW + 80; x += b * r.range(0.62, 0.86)) { const X = x + r.range(-10, 10), Y = y + r.range(-8, 8), q = r.range(0.8, 1.24); if (Math.abs(X - 634) < 92 && Y > 150 || Math.abs(X - 430) < 78 && Y > 254 || Math.abs(X - 842) < 90 && Y > 256 || Math.abs(X - sx) < 100 && Y < (unterWimpel ? 364 : 268) || k === 3 && r.chance(0.3)) continue; Be.push([X, Y, b * q, H * q, Math.round(X * 3 + k * 17 + 900)]); }
  Be.push([574, 246, 120, 74, 41], [706, 250, 118, 70, 44], [516, 302, 84, 44, 52]);
  legeLand(g, { berge: Be, orte: O, waelder: breit([[40, 372, 46, 26], [196, 366, 50, 14], [28, 470, 30, 32], [212, 462, 36, 18], [560, 346, 38, 12], [22, 566, 18, 24], [232, 634, 52, 18, 0.7], [528, 690, 50, 16, 1], [772, 508, 30, 16, 0.3], [930, 660, 40, 24, 0.8], [408, 566, 26, 9, 1], [560, 482, 20, 12, 1], [34, 796, 22, 10, 1], [930, 782, 52, 18, 0.9], [1070, 400, 90, 28], [1210, 470, 130, 46, 0.2], [1430, 440, 100, 60], [1090, 520, 50, 18, 0.4], [1400, 560, 80, 24, 0.4], [1180, 790, 130, 24, 0.7], [1440, 780, 90, 26, 0.7], [1640, 430, 110, 60], [1700, 620, 100, 40, 0.4], [1880, 480, 120, 90, 0.2]]), mehr: [[744, () => L.muehle(g, 404, 756, 40)], [742, () => L.muehle(g, 602, 738, 38, { a: 0.9 })], [534, () => L.muehle(g, 358, 530, 34, { a: 0.2 })], [612, () => L.huegel(g, 800, 646, 90, 16, { seed: 3 })], [690, () => L.huegel(g, 520, 660, 80, 14, { seed: 5 })], [470, () => L.huegel(g, 640, 398, 70, 14, { seed: 9 })], [471, () => L.huegel(g, 866, 470, 84, 16, { seed: 8 })], [500, () => L.huegel(g, 210, 512, 90, 16, { seed: 4 })]] });
  for (const o of O) schild(g, o.x, o.y + (o.gross ? 24 : 19), o.n, { gross: o.gross });
  gauwappen(g, sx - 32, 634, 34); L.massstab(g, sx - 6, 670, 62);
  g.restore(); L.rahmenleiste(g, w, h);
}
