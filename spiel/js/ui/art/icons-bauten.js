// Bauten in klein: b:<id> fuer alle Eintraege aus BLD und die Mauern. Ersatz fuer die Vorschaubilder und Zeichen in Meldungen.
import { INK, K, E, R, F, S, T, N, ic, put, r2 } from './pinsel.js';
import { C } from './siegel.js';
import { WAREN } from './icons-waren.js';
import { TRUPPEN } from './icons-truppen.js';
import { BEFEHLE } from './icons-befehle.js';
import { WELT } from './icons-welt.js';
const WAND = {
  fach: [C.weiss, C.perg], kalk: ['#fff8e4', '#dbbb91'], stein: [C.steinH, C.stein],
  holz: [C.holzH, C.holz], backstein: ['#e9a47e', '#b95a39'],
};
const DACH = {
  rot: [C.rot, C.rotH, C.rotD], braun: ['#a0592e', '#df924b', '#63351e'], blau: [C.blau, C.blauH, C.blauD],
  stroh: ['#d49835', '#ffdc7f', '#905c1f'], gruen: [C.gruen, C.gruenH, C.gruenD], grau: ['#586388', '#9cadd1', '#383650'],
};

// Giebelfront im Licht, Traufseite im Schatten. Die Marken der Werkstätten
// sitzen rechts unten, die Haustür bleibt daher bei jeder Größe links.
export function hof({ x = 2.4, y = 6, w = 25, h = 23, wand = 'fach', dach = 'rot', kamin } = {}) {
  const [W, WD] = WAND[wand], [D, DH, DD] = DACH[dach];
  const s = [];
  if (kamin) s.push(F('M15 5V-2.6H19V5Z', C.rot), T('M15 -2.6H16.4V5H15Z', C.rotH), N('M14.4 -2.5H19.6', C.tinte, 1));
  s.push(
    F('M0 22V12L6 2 12.5 12V23Z', W), F('M12.5 23V12L25 10V20.8Z', WD),
    T('M.3 21L12.5 21.8 24.7 19.8V20.8L12.5 23 0 22Z', C.steinD),
    N('M12.5 12V22.6M24.5 12V20.4', C.holzD, 1.1),
  );
  if (wand === 'fach' || wand === 'kalk') s.push(
    N('M.8 21.5V12L6.1 3.8 12 13M.8 12.4L12 13.3 24.4 11.6M6.1 5V12.8M18 12.5V21.3M13 21.5L18 14 24 20.2', C.holzD, 1.17),
    T('M3 11.6L5 8.6V11.8ZM7.2 11.9V8.6L9.5 12Z', D),
  );
  if (wand === 'holz') s.push(N('M.5 14L12.5 15 24 13.4M.5 17L12.5 18 24 16.4M.5 20L12.5 21 24 19M3 10.6L9 11', C.holzD, 0.9));
  if (wand === 'stein' || wand === 'backstein') s.push(
    N('M1 14H4M1 17H3V14M8 11V14H11M9 18H12M13 16L24 14M16 15.4V18L24 17M21 15V12M13 20H18', C.steinD, .73),
    T('M5 11V9L6.2 7.4 7.5 9V11Z', C.tinte),
  );
  s.push(
    T('M3.3 22.2V17Q5.9 11.5 8.7 17V22.5ZM19.7 17V14.6Q21 11.4 22.6 14.2V16.6Z', INK),
    N('M4.6 21V17.8Q5.2 16.3 5.9 16.5', C.holzH, 0.8),
    F('M6 .8L19.6 -.4Q22 5 26.4 11L12.5 13Z', D),
    T('M6 .8L19.6 -.4 20.8 1.6 7.4 3Z', DH),
    T('M11.5 11.3L25 9 26.4 11 12.5 13Z', DD),
    N(dach === 'stroh' ? 'M9 2L14 10M12 1L17.6 11M15 2L20 9M18 1L23 10' :
      'M9.6 6.1L21.3 4.7M11 8.8L23.1 7.2M12.5 3L13.8 5.3M17.6 2L19 4.6M16.4 5.8L17.6 7.8M14.4 9L15.6 11M20 8L21.2 10', DD, .71),
    N('M10 5.2L20.9 3.8M14.2 10.4L18.6 9.8', DH, .65),
    F('M-1.6 12.2L6 .2 13.8 12.5 12 14.1 6 4 -.1 13.9Z', D),
    T('M-1.6 12.2L6 .2V4L-.1 13.9Z', DH),
  );
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + r2(w / 25) + ' ' + r2(h / 23) + ')">' + ic(...s) + '</g>';
}
const marke = (s, k = 0.6, x, y) => put(s, x ?? r2(32 - 32 * k), y ?? r2(32 - 32 * k), k);
const HK = { x: 2.6, y: 3.6, w: 23, h: 20.4 };
const werk = (wand, dach, ware, o = {}) => hof({ ...HK, wand, dach, ...o }) + marke(WAREN[ware] || ware, o.k);

function zinnen(x, y, w, h, n) {
  const k = r2(w / (n * 2 - 1));
  return 'M' + r2(x) + ' ' + r2(y + h) + 'V' + r2(y) + 'h' + k + ('v2.4h' + k + 'v-2.4h' + k).repeat(n - 1) + 'V' + r2(y + h) + 'Z';
}

// Versetzte Steinfugen, mit nur einer Federlinie pro Lage.
function verband(x, y, w, h, b = 6.2) {
  let d = '';
  for (let j = 0, v = y; v < y + h - 1; v += 3.42, j++) {
    d += 'M' + r2(x) + ' ' + r2(v) + 'h' + r2(w);
    for (let u = x + (j % 2 ? .72 : .27) * b; u < x + w - .6; u += b) {
      d += 'M' + r2(u) + ' ' + r2(v) + 'v' + r2(Math.min(3.42, y + h - v));
    }
  }
  return N(d, '#967251', .62);
}
function turm(x, y, w, h, n = 3) {
  const tr = 'translate(' + x + ' ' + y + ') scale(' + r2(w / 16) + ' ' + r2(h / 24) + ')';
  return [
    F('M0 24V4H16V24Z', C.stein, tr), T('M0 4H9V24H0Z', C.steinH, 1, tr),
    T('M12.5 4H16V24H12.5Z', '#a48262', 1, tr), verband(x, y + 6, w, h - 6, Math.min(7, w * .62)),
    F(zinnen(x - 1.2, y, w + 2.4, 5.6, n), C.steinH),
    T('M' + r2(x - 1.2) + ' ' + r2(y + 4) + 'h' + r2(w + 2.4) + 'v1.6h-' + r2(w + 2.4) + 'Z', C.stein),
    N('M' + x + ' ' + r2(y + 5.8) + 'h' + w, C.holzD, 1.05),
    T('M.5 22H15.5V24H.5Z', C.steinD, .55, tr),
  ];
}
const spalt = (x, y, h = 4) => T('M' + r2(x - .94) + ' ' + r2(y + h) + 'v-' + r2(h - 1) + 'l.94-1 .94 1v' + r2(h - 1) + 'Z', INK);
const zelt = (a, b, h) => ic(
  S('M16 6V2.4', C.holzH, 1.6), F('M16 4.6L29.6 27.4C20 29.6 12 29.6 2.4 27.4Z', a),
  T('M16 4.6L2.4 27.4C5.6 28.2 8.4 28.6 11 28.9Z', h), T('M16 4.6L22 28.8C24.6 28.5 27 28.1 29.6 27.4Z', b),
  N('M5 24.2Q15 27 27 24.2M10.8 18Q16 19.6 22 18', C.goldD, 1.2),
  N('M6 22.6Q15 25.3 26 22.6', C.goldH, 1),
  T('M16 12L20 29Q16 29.6 12 29Z', INK), F(K(16, 3, 1.6), C.goldH),
);
const beet = (f, h) => [0, 1, 2].flatMap(i => [
  F('M2 19.4H26L27.6 22.6H3.6Z', C.erde, 'translate(' + r2(i * 1.6) + ' ' + i * 4 + ')'),
  ...[0, 1, 2, 3, 4].map(j => T('M0 2Q-4 0 -2 -1Q-.4 -1 0 .4Q1 -2 2 -1Q3 1 0 2Z', j % 2 ? f : h, 1,
    'translate(' + r2(5.6 + i * 1.6 + j * 4.9) + ' ' + r2(19.6 + i * 4) + ')')),
]);
const kreuz = (x, y, k = 1) => S('M0 0V6M-2 2H2', C.goldH, 1.65, 'translate(' + x + ' ' + y + ') scale(' + k + ')');
function kirche(x, y, w, h, dach = 'blau') {
  const [D, DH, DD] = DACH[dach], tr = 'translate(' + x + ' ' + y + ') scale(' + r2(w / 25) + ' ' + r2(h / 25) + ')';
  return [
    F('M8 25V15H25V25Z', C.steinH, tr), T('M21 15H25V25H21Z', C.stein, 1, tr),
    N('M10 24H24M16 17V24M22 17V24', C.steinD, .82, tr),
    T('M11.8 22V19L13 17.4 14.2 19V22ZM17.8 22V19L19 17.4 20.2 19V22Z', C.blauD, 1, tr),
    F('M7 16L11 8H22L26 16Z', D, tr), N('M10 13.6H24M11 11H23M17 11L18 13.6M14 9L15 10.8', DD, .84, tr),
    N('M11 9H21', DH, 1, tr),
    F('M0 25V8H9.8V25Z', C.steinH, tr), T('M6.4 8H9.8V25H6.4Z', C.stein, 1, tr),
    N('M0 10H9.6M1 16H9.6M1 22H4M8 18H9.4', C.steinD, .9, tr),
    F('M-1 8L4.9 0 10.8 8Z', D, tr), T('M-1 8L4.9 0 3.5 8Z', DH, 1, tr),
    T('M2.9 25V21Q4.8 16.2 7 21V25ZM3.6 15V12.2L4.8 11 6 12.2V15Z', INK, 1, tr),
  ];
}
const pfahl = (x, y, h, w = 3.6, farbe = C) => {
  const tr = 'translate(' + x + ' ' + y + ') scale(' + r2(w / 4) + ' ' + r2(h / 23) + ')';
  return [F('M0 23V3L2 0 4 3V23Z', farbe.holz, tr), T('M0 23V3L2 0V23Z', farbe.holzH, 1, tr), N('M1 6V12M3 16V20M1 19V21', farbe.holzD, .55, tr)];
};
// Die fünf Linienbauten haben keine Modellkarte. Ihre Schrägansicht
// erscheint daher sowohl als 18-px-Zeichen als auch groß im Handbuch.
const BAU = {
  steinH: '#9e927f', stein: '#786e60', steinD: '#524c44', weiss: '#c4b8a0',
  holzH: '#9f8162', holz: '#72553e', holzD: '#453327',
  gruen: '#5c6040', gruenH: '#757954', erde: '#6e5942', erdeH: '#8f795c', erdeD: '#493b2d',
  blau: '#445e70', blauH: '#78959d', pech: '#2e2a27', pechH: '#665d52', pergD: '#867660', goldH: '#b8a37e',
};
function mauerstueck(y) {
  const h = 23 - y, tr = 'matrix(1 .26 0 1 1 0)';
  const stirn = ic(
    F(zinnen(1, y, 22, h, 4), BAU.steinH), T(R(1, y + 3.2, 22, 1.5), BAU.stein),
    T(R(1, 21, 22, 2), BAU.stein), N('M1 ' + r2(y + 4.7) + 'H23', BAU.holzD, .75),
    verband(1, y + 6.4, 22, h - 6.4, 5.5),
    N('M2 21H6M7 21H11M17 21H21', BAU.weiss, .65),
  );
  return ic(
    F('M2 ' + (y + 3) + 'l6 -5.2 22 5.7v' + (h + 1.1) + 'l-6 4.4Z', BAU.stein),
    T('M24 ' + (y + 5.8) + 'l6 -4.7V24.5L24 29Z', BAU.steinD),
    N('M24 28L29.6 24M24 24L29.6 20M24 20L29.6 16M27 18V22', BAU.stein, .72),
    ...[0, 1, 2, 3].map(i => F('M0 0l1.5 -1.15 3.2 .78 -1.5 1.2Z', BAU.weiss, 'translate(' + r2(2 + i * 6.28) + ' ' + r2(y + .26 + 1.63 * i) + ')')),
  ) + '<g transform="' + tr + '">' + stirn + '</g>';
}
const palisade = '<g transform="matrix(.86 .19 0 1 1 .15)">' + ic(
  ...[1.8, 6.4, 11, 15.6, 20.2, 24.8].flatMap((x, i) => pfahl(x, i % 2 ? 3.2 : 4.6, i % 2 ? 20 : 18.6, 4.8, BAU)),
  F('M1.4 10H30.2V12.6H1.4ZM1.4 18H30.2V20.6H1.4Z', BAU.holzD),
  N('M2 10.6H29M2 18.6H29', BAU.holzH, .68),
  N('M5 11H5.4M15 11H15.4M25 11H25.4M5 19H5.4M15 19H15.4M25 19H25.4', BAU.weiss, 1.12),
) + '</g>';
function graben(wasser) {
  const grund = ic(
    F('M1.4 22L10 11.6 17 10.8 30.4 15.5 22 29.5 2 24Z', BAU.erdeH),
    T('M7 17L10 11.8 17.2 10.4 30.2 15.2 28 17.2 16 15Z', BAU.gruen),
    T('M5 21L11 14.3 25 18 18 25Z', BAU.erdeD),
    F('M3.3 22Q9 20 12.6 16.4L27.4 20.4 21.3 27.1Z', wasser ? BAU.blau : BAU.pech),
    N('M7 22L13 19M13 21L17 20M15 24L20 22M20 25L24 22', wasser ? BAU.blauH : BAU.pechH, 1.4),
    N('M11 21H13M15 23H17M22 22H23', wasser ? BAU.weiss : BAU.pergD, .75),
    T('M2 23L5 25 4 22 9 24 12 27ZM18 28L22 27 26 24 25 28 21 29Z', BAU.gruenH),
    N('M13 13L16 12.3M19 13L22 14M14 26L16 26.5', BAU.goldH, .73),
  );
  return grund + (wasser ? ic(
    S('M6 17L5 9.4M7 17L8.6 6.4M25.2 17L28 9', BAU.gruenH, .9),
    F('M4 10L4.2 6 5.5 6.5 5.6 10ZM8 7L8.7 3 10 3.8 9.4 7.5ZM27 10L28 6 29 6.4 28.4 10Z', BAU.erde),
  ) : put(WELT.fire, 8.6, -.4, .55));
}

// Bergfried, Palas und zwei gedeckte Flankentürme wie im großen Burgenbild.
function flankenturm(x) {
  const tr = 'translate(' + x + ' 0)';
  return [
    F('M-3.6 29V18H3.6V29Q0 30 -3.6 29Z', C.steinH, tr),
    T('M1 18H3.6V29L1 29.5Z', C.stein, 1, tr),
    N('M-3.4 20Q0 20.8 3.4 20M-3.4 25Q0 25.8 3.4 25M-1.6 25V28', C.steinD, .68, tr),
    F('M-4.6 18L0 9.5 4.6 18Q0 19.8 -4.6 18Z', C.blau, tr),
    T('M-4.6 18L0 9.5 -1 18.7Z', C.blauH, 1, tr),
    N('M-2.7 15.7Q0 16.4 2.7 15.7', C.blauD, .72, tr),
    F(K(0, 9.6, .75), C.goldH, tr), spalt(x, 21.3, 3.2),
  ];
}
export const BAUTEN = {
  keep: ic(
    S('M14 8V1.6', C.gold, 1.15), F('M14 1.6Q19 .3 24 2L22 3.4 24 5Q19 3.6 14 4.9Z', C.blau),
    N('M15.5 3.2H18.5', C.goldH, .89), F('M16 19L22 9 27.8 19V29H16Z', C.rot),
    ...turm(8.7, 6.7, 12.7, 22.9), spalt(12.7, 13.6, 3.5), spalt(17.2, 13.6, 3.5),
    F('M8.2 29.4V20L16 17.4 23.8 20V29.4Z', C.steinH), verband(8.3, 21, 15, 8),
    F('M12.5 29.6V25Q16 17.2 19.5 25V29.6Z', C.holzD), T('M14 29.5V25L16 23 18 25V29.5Z', INK),
    ...flankenturm(6), ...flankenturm(26),
  ),
  stairs: ic(F('M2.4 29.6V25H8V20.4H13.6V15.8H19.2V11.2H24.8V4H29.6V29.6Z', C.stein), T('M2.4 25H8V26.8H2.4ZM8 20.4H13.6V22.2H8ZM13.6 15.8H19.2V17.6H13.6ZM19.2 11.2H24.8V13H19.2ZM24.8 4H29.6V5.8H24.8Z', C.steinH), N('M8 29V25M13.6 29V20.6M19.2 29V16M24.8 29V11.6', C.steinD, 1.2)) + ic(N('M26 9H29M20.5 15H29M15.2 19H29M9 24H29M26.8 9V14.6M16.4 19V23.8M11.5 24V28M22.4 24V28', C.steinD, .7), T('M2 29L5 27 9 29ZM22 29L26 27 30 29Z', C.gruen)),
  gateWood: ic(...pfahl(1.8, 7, 22.6), ...pfahl(5.6, 6, 23.6), ...pfahl(22.8, 6, 23.6), ...pfahl(26.6, 7, 22.6), F('M7.6 7.4H24.4V11.4H7.6Z', C.holz), T('M7.6 7.4H24.4V9H7.6Z', C.holzH), F('M9.6 12.4H22.4V29.6H9.6Z', C.holz), T('M9.6 12.4H12.8V29.6H9.6Z', C.holzH), N('M16 12.6V29.4', INK, 1.4), T('M9.6 16H22.4V18H9.6ZM9.6 24H22.4V26H9.6Z', C.eisen)) + ic(N('M11 18L15 23M21 18L17 23M8 8H22', C.holzH, 1), N('M11 17H12M20 17H21M11 25H12M20 25H21', C.eisenDD, .95), F('M13 5H19V9L16 11.6 13 9Z', C.blau)),
  gate1: ic(
    ...turm(4, 4, 24, 25.5, 5), F('M9 29.6V20Q16 8 23 20V29.6Z', C.weiss),
    T('M10.8 29.6V20.4Q16 11 21.2 20.4V29.6Z', C.tinte),
    N('M13.5 18V29M18.5 18V29M11 21H21M11 25H21', C.eisenH, 1.1),
    F('M12.8 8H19.2V12L16 14.8 12.8 12Z', C.blau), N('M16 9V12.8M14 10.6H18', C.goldH, .95),
  ),
  gate2: ic(F('M9.6 11H22.4V29.6H9.6Z', C.stein), F('M8.6 14.4L16 7.4L23.4 14.4Z', C.rot), T('M8.6 14.4L16 7.4V14.4Z', C.rotH), T('M11.6 29.6V22C11.6 17.4 20.4 17.4 20.4 22V29.6Z', INK), N('M14 19.6V29M18 19.6V29M12 24.4H20', C.eisen, 1.5), ...turm(2.4, 4, 7.4, 25.6, 2), ...turm(22.2, 4, 7.4, 25.6, 2), spalt(6, 14), spalt(26, 14)) + ic(N('M11 15H21M12.8 11.8H19.2', C.rotD, .86), F(K(16, 7.3, 1), C.goldH)),
  bridge: ic(F('M2.4 23.4H29.6V29.6H2.4Z', C.blau), T('M2.4 23.4H29.6V25H2.4Z', C.blauH)) + ic(F(zinnen(17.6, 5, 12.2, 24.6, 2), C.stein), T('M17.6 7.4H20.4V29.6H17.6Z', C.steinH), T('M20.6 29.6V19C20.6 14.6 27 14.6 27 19V29.6Z', INK), S('M22.6 12L7 20.4', C.eisen, 1.4), F('M3.4 20.4H22.6V23.6H3.4Z', C.holz), T('M3.4 20.4H22.6V21.8H3.4Z', C.holzH), N('M8 20.6V23.4M13 20.6V23.4M18 20.6V23.4', C.holzD, 1.2)) + ic(N('M3 27Q6 25 9 27T15 27M18 10H29M18 13H29M22 10V13M25 13V15', C.steinH, .74), N('M18 10H29M19 11V14M26 10V13', C.steinD, .85)),
  lookout: ic(S('M10 15L6.4 29.4M22 15L25.6 29.4M8.6 21.4L23.4 21.4M9 22L23.6 28.4M23 22L8.4 28.4', C.holz, 2), F('M6.6 10H25.4V16H6.6Z', C.holzH), N('M11 10.4V15.6M16 10.4V15.6M21 10.4V15.6', C.holzD, 1.2), F('M4.6 10L16 2.4L27.4 10Z', C.holz), T('M4.6 10L16 2.4V10Z', C.holzH)) + ic(N('M9 9L16 4 22 9M9 12H24M7 17H25', C.holzD, .95), S('M16 3V1.4', C.holz, .9), F('M16.6 1.4H24L22 3.1 24 5H16.6Z', C.blau), N('M17 3.1H21', C.weiss, .76)),
  turret: ic(...turm(9, 5, 14, 24.6, 3), F(zinnen(1.8, 16, 8.4, 13.6, 2), C.stein), F(zinnen(21.8, 16, 8.4, 13.6, 2), C.stein), T('M1.8 18.4H4.4V29.6H1.8Z', C.steinH), spalt(16, 14)) + ic(verband(2.2, 22, 7.5, 7), verband(22, 22, 7.5, 7), N('M2 21H10M22 21H30', C.holzD, .85), spalt(16, 21)),
  towerSq: ic(...turm(7.4, 3.4, 17.2, 26.2, 4), spalt(16, 12), spalt(12.4, 19), spalt(19.6, 19), N('M8 25H12M20 26H24', C.steinD, 1.1)),
  towerRd: ic(S('M16 5V1.6', C.holzH, 1.4), F('M8.4 13.4C8.4 11 23.6 11 23.6 13.4V29.6H8.4Z', C.stein), T('M8.4 13.4C8.4 12 10.4 11.6 12.6 11.4V29.6H8.4Z', C.steinH), T('M20.4 11.6C22.4 11.8 23.6 12.4 23.6 13.4V29.6H20.4Z', C.steinD), F('M5.4 14.4L16 2.6L26.6 14.4C22 16.4 10 16.4 5.4 14.4Z', C.blau), T('M5.4 14.4L16 2.6L13.4 15.8C10 15.6 7.2 15.2 5.4 14.4Z', C.blauH), spalt(16, 18.4), spalt(12.6, 23.4, 3), spalt(19.6, 23.4, 3)) + ic(N('M9 17Q16 19 23 17M9 22Q16 24 23 22M9 26.8Q16 28.8 23 26.8M15.6 23V27M19 18V22', C.steinD, .7), N('M10 10Q16 11 22 10M8 12.4Q16 14 24 12.4M16 3L19 15', C.blauD, .74), F(K(16, 2.4, 1.4), C.goldH)),
  towerGr: ic(...turm(5, 7.4, 22, 22.2, 5), spalt(11, 17), spalt(21, 17), T('M13.6 29.6V25C13.6 22.4 18.4 22.4 18.4 25V29.6Z', INK)) + put(ic(...[S('M4 20L20 6', C.holz, 3.4), S('M18 1C23 4 25 9 24 15', C.eisen, 2.6), S('M18 1L10 14L24 15', C.perg, .9)]), 9, -.6, .42),
  pit: ic(F(E(16, 20, 13.4, 8), C.erdeH), T(E(16, 21, 10.4, 5.8), INK), F('M9 24.4L10.6 15.4L12.2 25.4Z', C.holzH), F('M14.2 26L15.8 16.4L17.4 26Z', C.holzH), F('M19.4 25.4L21 15.4L22.6 24.4Z', C.holzH), S('M5 13L13 9.4M19 9L27.6 13.4M12 8L21 12', C.gruen, 1.7)) + ic(N('M7 13L9 8M11 12L9 7M14 12L17 7M23 13L27 8', C.gruen, 1.6), T('M4 23L11 27 5 26ZM26 24L21 28 27 27Z', C.gruenH)),
  logs: ic(F('M2.4 29.6V20L29.6 29.6Z', C.erde), T('M2.4 20L29.6 29.6H26L2.4 22Z', C.erdeH)) + ic(...[[8, 16.4], [15.4, 19.4], [12.6, 11.6]].flatMap(([x, y]) => [F(K(x, y, 4.6), C.holz), T(K(x, y, 3), C.holzH), N(K(x, y, 1.4), C.holz, 1)]), S('M20.4 12.4L26.4 15.4M23 9.4L28.4 12', C.perg, 1.6)) + ic(N('M4 25L9 28M7 25L14 28M20 9L27 12', C.holzH, .8), T('M1.8 29L4 25 5 28 9 26 12 29Z', C.gruenH)),
  brazier: ic(S('M10 29.4L14.4 19M22 29.4L17.6 19', C.eisen, 2.2), F('M16 1.6C20 5 21 8 20.4 11C22.4 10.4 23 8.4 23 7C26 11 25.4 16 22 18.4H10C6.6 16 6 10.6 9.4 7.4C9.6 9.6 10.4 11 11.6 11.4C11 7.4 13 4 16 1.6Z', C.feuer), T('M16.4 9C18.6 11.4 18.8 13.4 18.6 15C19.4 14.6 20 13.8 20.2 13C21.4 15.4 21 17.4 19.6 18.4H12.6C11 17 11 14.6 12.4 12.6C12.8 13.8 13.4 14.4 14.2 14.4C14 12.4 15 10.4 16.4 9Z', C.feuerH), F('M7 17.4H25L22.6 23H9.4Z', C.eisen), T('M7 17.4H12L12.6 23H9.4Z', C.eisenH), N('M12.6 18V22.6M16 18V22.6M19.4 18V22.6', C.eisenDD, 1.2)) + ic(N('M8 19H24M10 22H22', C.eisenD, .84), T('M14 16.6L16 12 18 16.6Z', C.goldH)),
  oil: ic(S('M4 28V8H28V28', C.holz, 2.6), S('M16 8V12', C.eisenH, 1.6), F('M7 12.4H25C25.6 19 22 23.4 16 23.4S6.4 19 7 12.4Z', C.eisenD), T('M7 12.4H11.6C11.4 17 12.6 21 15 23.3C9.6 22.8 6.6 18.8 7 12.4Z', C.eisen), F(E(16, 12.4, 9, 2.4), C.pechH), T(E(16, 12.6, 7.2, 1.5), C.pech), F('M13 30C11.4 27.4 14 26.4 14 24.4C16.4 25.4 17 26.4 17 27.4C18 26.8 18.4 26 18.4 25.2C20.6 27 20.4 29 19.4 30Z', C.feuer)) + ic(N('M3 9L8 13M29 9L24 13M3 7H29', C.holzH, 1.05), N('M10 15.8Q12 21 15 21.4M14.4 12H18', C.eisenH, .84)),
  kennel: ic(F('M3 29.6V15L14 6L25 15V29.6Z', C.holz), T('M3 29.6V15L14 6V29.6Z', C.holzH), F('M1.4 16.4L14 4.4L26.6 16.4L24.6 18.4L14 8.8L3.4 18.4Z', C.rot), T('M1.4 16.4L14 4.4V8.8L3.4 18.4Z', C.rotH), N('M5 19H22M5 22H24M5 25H24M5 28H23M12 14H16', C.holzD, .86), T('M8.6 29.6V22C8.6 17.4 19.4 17.4 19.4 22V29.6Z', INK)) + marke(TRUPPEN.hound, .58),
  // Festes Drehkreuz und Spindel, der Bolzen liegt auf der Führung.
  ballista: ic(
    F('M3 23L24 18 29 21 5 27Z', C.holzD), T('M3 23L24 18 27 19.8 4 25Z', C.holzH),
    F('M8 16L12 15 23 27 20 30Z', C.holz), N('M10 17L20 27', C.holzH, 1.1),
    T('M3 23L6 22.4 7.3 26.4 5 27ZM20.2 26L22.5 24.6 23 27 20 30 18.5 28Z', C.eisenD),
    N('M4 23.6L6 23.2M20.1 27.4L21.9 26', C.eisenH, .74),
    F(E(15.6, 20.8, 6, 2.9), C.holz), N('M11 20Q16 22.8 20 20', C.gold, 1),
    F('M12.6 20V10H17.6V20Q15 21.4 12.6 20Z', C.holzH), T('M15.6 11H17.5V20H15.6Z', C.holzD),
    N('M13 18H17', C.eisenD, 1.7), S('M6.2 4.7L24.2 8.6 20.3 17.4', C.perg, .86),
    F('M3 14.8L25.5 4.8 28 8 4.6 18Z', C.holz), N('M5 15.9L25 7.3', C.holzH, 1.3),
    S('M6 4.6Q7.2 14.1 20.4 17.3', C.holzH, 2.4), N('M6.2 4.7L7.1 7M18.5 16.8L20.3 17.3', C.eisenD, 2.8),
    F(K(9.4, 6.4, 3.1), C.blau), T(K(8.9, 6, 1.15), C.goldH),
    N('M8.2 6.4L10.6 6.4M9.4 5.2V7.6', C.goldH, .86),
    S('M5.2 14L23 6.8', C.weiss, 1.1), F('M1.3 15.5L5.1 11.6 6.6 15.7Z', C.eisenH),
    T('M17 8.4L21.5 5.2 23.8 5.8 20.2 8.5Z', C.blau),
    S('M26 7L30 9M28 11L30 6', C.holzH, 1.15), F(K(13.3, 12.5, 1.85), C.eisenD),
  ),
  // Turmmange mit Steinkorb, Anschlag und seitlicher Winde.
  mangonel: ic(
    F('M4 23L20 17 29 21 12 29Z', C.holz), T('M4 23L20 17 29 21 12 26Z', C.holzH),
    S('M7 27L23 19M13 30L29 22', C.holz, 2.1),
    S('M8 22L15 7 22 17M13.5 24L21 10 27.5 21', C.holz, 2.1),
    S('M15.6 7V19M21 10V22', C.holzH, 2.4),
    F('M13.8 4L22.5 8.1V12L13.8 7.9Z', C.holz), N('M14.4 4.8L22 8.4', C.holzH, .95),
    N('M16.4 5.8L15.6 8.2M19 7L18.3 9.5', C.goldH, 1.35),
    N('M13.5 21.3L19.6 11M22.1 12L26.3 20M7 23L12 25', C.holzD, .73),
    S('M6 12L19 22', C.holzH, 2.7), N('M11 14L9.5 16.2M13.2 15.6L11.6 18', C.weiss, 1.25),
    F(K(7.5, 7.3, 2.5), C.stein), F(K(4.3, 8.6, 2.2), C.steinH), F(K(9.6, 9.7, 2.3), C.steinD),
    F('M1.5 9L11.8 11Q10 17 5 14.2Q2.2 13.2 1.5 9Z', C.holz),
    N('M3 10.4L10.3 11.8', C.holzH, 1.15), F(K(18.9, 22.2, 2.7), C.eisenD),
    N('M5 11.6L6.6 13.4M8 12.2L9.1 13.8', C.holzD, .71),
    T(K(18.3, 21.6, 1.05), C.eisenH), F(K(25, 27.1, 2.2), C.stein), F(K(21.3, 28.5, 1.75), C.steinH),
  ),
  // Rohstoffe
  stock: ic(F('M2.4 22.4L16 17.4L29.6 22.4L16 28.6Z', C.holzH), N('M7 24.4L20.6 19M11.4 26.4L25 20.6', C.holz, 1.2)) + ic(F('M6 13.4H14.4V22.4H6Z', C.holz), T('M6 13.4H14.4V15H6Z', C.holzH), N('M6.4 14L14 22M14 14L6.4 22', C.holzD, 1.2)) + put(WAREN.stone, 12.4, 8.4, .5) + put(WAREN.wood, 6.6, .4, .46) + ic(N('M4 23L16 28 28 23M5 24L16 29 27 24', C.holzD, .7), N('M7 16L7 20', C.goldH, .67)),
  woodcutter: werk('holz', 'braun', 'wood'), forester: werk('holz', 'gruen', put(ic(S('M16 26V31', C.holzD, 3), F('M16 2L25 15H21L28 27H4L11 15H7Z', C.gruen), T('M16 2V27H4L11 15H7Z', C.gruenH)), 0, 0)), pitchery: werk('stein', 'braun', 'pitch', { kamin: 1 }),
  quarry: ic(F('M2 29.4L4 16L10.4 6.4L18 4L25.4 9L30 20.4V29.4Z', C.stein), T('M2 29.4L4 16L10.4 6.4L18 4L14 13L8 18L7.4 29.4Z', C.steinH), T('M25.4 9L30 20.4V29.4H22L20.4 18Z', C.steinD), N('M14.4 13L20.4 18M8.4 18L15 22L14.4 29', C.steinD, 1.2)) + put(ic(S('M26 30L14 12', C.holz, 2.6), F('M5 18C6 10 11 4 20 3C17 6 16.6 7 16 9L13 12.4C10 13 8 15 5 18Z', C.eisen), T('M5 18C6 10 11 4 20 3C13 6.4 9 10.6 5 18Z', C.eisenH)), 13, 12.6, .6) + ic(N('M6 17L11 9 16 7M9 18L12 14M5 23L7 20M9 25L11 23', C.steinD, .8), T('M2 29L4 24 7 28 12 26 14 29Z', C.gruen)),
  // Kuno unter dem Strohdach, am Wagen das Rad und vorne die Tränke.
  oxpost: ic(
    F('M2 23.5L16 20 30 25.3 24 30 4 27Z', C.gruen), T('M3 24L15 21 28 25 23 28 5 26Z', C.erdeH),
    F('M6 21V10L21 6 27 12V24Z', C.holzD), N('M18 11V23M26 11V23M4.6 12V23', C.holzH, 1.4),
    F('M2 11Q7 6.8 9 2L23 5 29 13.4 24.3 12 20 15.3Z', C.gold),
    T('M2 11Q7 6.8 9 2L23 5 20 11Z', C.goldH), T('M23 5L29 13.4 24.3 12 20 15.3Z', C.holz),
    N('M7 6L21 9M9 10L13 4M13 12L17 5M17 13L20.5 6', C.goldD, .75),
    F(K(23.6, 19.3, 4.2), C.holz), N('M21 17L26 22M21 22L26 17', C.holzH, 1.15),
    F('M14.6 23.3L19 21.8 30.3 24.8 26.4 29.5 16 26.7Z', C.holz),
    T('M16 23.3L19 22.4 29 25.1 26 26.7Z', C.blauH), N('M21 23.9L25 25', C.weiss, .75),
    F('M5.4 18Q.6 17 1.3 12.2Q4.2 15.1 7.2 14.8L12.1 15Q16.2 16.4 18.3 12.8Q18 19.3 12.7 18Z', C.weiss),
    F('M4.6 16.6Q8.6 12.1 14.2 16.8L12.3 23.4 10.3 25.6 6.2 24.1Z', C.holz),
    T('M5.6 16.2L9.2 15.1 8.2 23.1 6.2 23Z', C.holzH),
    N('M6.7 18.1L7.3 18.5M11.5 18.6L12 18.3', INK, 1.45),
    F(E(9, 23.1, 3.8, 2.45), C.pergD), N('M7.4 23V23.2M10.6 23V23.2', INK, 1.3),
  ),
  ironmine: ic(F('M1.8 29.4L8 12L14 5L21 9.4L30.2 29.4Z', '#8a8074'), T('M1.8 29.4L8 12L14 5L12.6 15L8 29.4Z', '#b7ad9f')) + ic(F('M7.4 29.4V17.4H20.6V29.4Z', INK), S('M8 29.4V17M20 29.4V17', C.holz, 2.4), S('M6 16.4H22', C.holzH, 2.6)) + marke(WAREN.iron, .54) + ic(N('M10 14L15 8 19 13M9 19L13 18M12 21L18 19', C.erdeH, .83), F('M5 8L10 1.6 15 8H12L16 13H4L8 8Z', C.gruen)),
  market: ic(S('M5 29.4V14M27 29.4V14', C.holz, 2.2), F('M3.4 20.4H28.6V25.4H3.4Z', C.holz), T('M3.4 20.4H28.6V22H3.4Z', C.holzH), F(K(9, 18.4, 2.6), C.rot), F(K(14, 18.2, 2.8), C.gold), F(K(19.4, 18.4, 2.6), C.gruenH), F(K(24, 18.6, 2.2), C.rot), F('M5 4.4H27L30.4 12.4C29 15.4 26.4 15.4 25 13C23.6 15.4 20.4 15.4 19 13C17.6 15.4 14.4 15.4 13 13C11.6 15.4 8.4 15.4 7 13C5.6 15.4 3 15.4 1.6 12.4Z', C.rot), T('M5 4.4H9.4L7 13C5.6 15.4 3 15.4 1.6 12.4ZM13.8 4.4H18.2L19 13C17.6 15.4 14.4 15.4 13 13ZM22.6 4.4H27L30.4 12.4C29 15.4 26.4 15.4 25 13Z', C.weiss)) + ic(N('M3 11Q16 14 29 11M5 5.3H27', C.gold, .92), N('M5.2 24H27M6 22H10M15 22H20', C.holzD, .77), N('M8 17H9M13 17H14M19 17H20M24 17H25', C.goldH, 1)),
  // Nahrung
  granary: ic(S('M7 29.4V24M16 29.4V24M25 29.4V24', C.holzD, 2.6), F('M4.4 12.4H27.6V25H4.4Z', C.holz), T('M4.4 12.4H10V25H4.4Z', C.holzH), N('M4.6 16.6H27.4M4.6 20.8H27.4', C.holzD, 1.1), T('M13 25V17.4H19V25Z', INK), F('M1.6 13.6L16 2.4L30.4 13.6Z', C.rot), T('M1.6 13.6L16 2.4V13.6Z', C.rotH), N('M10 8.6H22M7 11H25M11 10L12 8.8M18 7L20 12', C.rotD, .87), N('M7 14L12 24M11 14L6 24', C.holzD, 1.13)) + marke(WAREN.wheat, .5),
  orchard: ic(F(E(16, 27, 13, 2.8), C.gruen), S('M16 27V17', C.holz, 3.2), F('M16 2.4C22 2 26.4 5.4 25.8 9.4C29.4 11.4 28.6 17.4 24 18.4C21.4 21.4 10.6 21.4 8 18.4C3.4 17.4 2.6 11.4 6.2 9.4C5.6 5.4 10 2 16 2.4Z', C.gruen), T('M16 2.4C10 2 5.6 5.4 6.2 9.4C2.6 11.4 3.4 17.4 8 18.4C7.4 12 10.4 6 16 2.4Z', C.gruenH), ...[[11, 9], [19.4, 7], [22.4, 13.4], [14.6, 14.6], [8.4, 14.6]].flatMap(([x, y]) => [T(K(x, y, 2.1), C.rot), T(K(x - .6, y - .7, .8), C.rotH)])) + ic(N('M8 12L10 11M18 12L20 10M14 7L16 5M21 17L24 16M11 17L13 16M6 27L9 26M20 27L24 26', C.goldH, .91), N('M16 25L11 19M16 24L19 20', C.holzD, 1.05)),
  cabbage: ic(...beet(C.gruen, C.gruenH)) + put(WAREN.cabbage, 7.4, .6, .56), dairy: werk('holz', 'stroh', 'cheese'), hunter: werk('holz', 'braun', 'venison'), fisher: werk('holz', 'stroh', 'fish'), piggery: werk('holz', 'stroh', 'meat'),
  wheat: ic(F('M2 20.4L22 17.4L30.4 25.4L9.4 29.6Z', C.goldH), N('M6 22L26 19M8.4 25L28 22', C.goldD, 1.3)) + put(WAREN.wheat, 5.6, -.4, .66) + ic(N('M8 21L13 26M15 20L20 25M22 19L27 24', C.goldD, .84), N('M11 28L27 25', C.holzD, .92)),
  mill: ic(F('M10.4 29.6L12 12H20L21.6 29.6Z', C.holz), T('M10.4 29.6L12 12H14.4L13.8 29.6Z', C.holzH), F('M10 12.4L16 5.4L22 12.4Z', C.rot), T('M14.4 29.6V25C14.4 23.4 17.6 23.4 17.6 25V29.6Z', INK)) + ic(...[45, 135, 225, 315].flatMap(a => [S('M16 12.4V-.6', C.holzD, 1.3, `rotate(${a} 16 12.4)`), F('M16.4 9.4H20V-.4H16.4Z', C.weiss, 'rotate(' + a + ' 16 12.4)'), N('M16 2H20M16 5H20M16 8H20', C.holzD, .8, 'rotate(' + a + ' 16 12.4)')]), F(K(16, 12.4, 1.9), C.holzD)) + ic(F(K(16, 12.4, 1.35), C.gold), N('M11.5 21H20M11 23H21', C.holzD, .75)),
  bakery: werk('fach', 'rot', 'bread', { kamin: 1 }), hopyard: ic(N('M5.4 6H21M5 16H20', C.holzD, 1.1),...[5.4, 13, 20.6].flatMap(x => [S(`M${x} 29.4V3.4`, C.holz, 1.7), S(`M${x + 1.4} 28C${x - 3} 24 ${x + 4} 20 ${x} 16S${x + 3.4} 8.4 ${x} 5.4`, C.gruen, 2.4)]), S('M2.4 29H29', C.erde, 2.2)) + marke(WAREN.hops, .58), inn: werk('fach', 'rot', 'ale'),
  brewery: hof({ ...HK, wand: 'fach', dach: 'braun', kamin: 1 }) + marke(ic(F('M8 4.4H24C27.6 10 27.6 22 24 27.6H8C4.4 22 4.4 10 8 4.4Z', C.holz), T('M8 4.4H12.4C9.6 10 9.6 22 12.4 27.6H8C4.4 22 4.4 10 8 4.4Z', C.holzH), T('M19.6 4.4H24C27.6 10 27.6 22 24 27.6H19.6C22.4 22 22.4 10 19.6 4.4Z', C.holzD), T('M6.4 8H25.6L26.2 11H5.8ZM5.8 21H26.2L25.6 24H6.4Z', C.eisen), F(K(16, 16, 2.3), C.gold)), .56),
  // Handwerk
  bowyer: werk('fach', 'braun', 'bow'), shafter: werk('fach', 'braun', 'spear'), tanner: werk('holz', 'braun', 'leather'), smith: werk('stein', 'grau', 'sword', { kamin: 1 }), armourer: werk('stein', 'grau', 'mail', { kamin: 1 }), sheep: werk('holz', 'stroh', 'wool'), weaver: werk('fach', 'blau', 'robe'),
  bees: ic(F('M3.4 24.4H28.6V27.4H3.4Z', C.holz), T('M3.4 24.4H28.6V25.6H3.4Z', C.holzH), S('M7 27V29.6M25 27V29.6', C.holzD, 2), F('M6 24.4C5 14 9 4.4 16 4.4S27 14 26 24.4Z', '#d2ab58'), T('M6 24.4C5 14 9 4.4 16 4.4C11.4 9 10.4 17 11 24.4Z', '#efd692'), N('M7.4 12.6C12 14.4 20 14.4 24.6 12.6M6 18C12 20 20 20 26 18M10 8C13 9.4 19 9.4 22 8', '#a17c33', 1.4), T(E(16, 21.4, 2.6, 2), INK), F(E(27.4, 8.4, 1.8, 1.2), C.goldH), F(E(4.6, 12, 1.8, 1.2), C.goldH), N('M27 8V9M4.6 11.5V12.7', INK, .89), T('M26 7Q23 3 27 4.8L28 7ZM3 10Q1 6 4 7L5 10Z', C.weiss)),
  chandler: werk('fach', 'braun', 'candle'), vineyard: ic(...[0, 1].flatMap(i => [S(`M${3.4 + i * 3} ${27 - i * 9}H${25 + i * 3}`, C.holz, 1.5), ...[0, 1, 2].flatMap(j => [S(`M${6 + i * 3 + j * 8} ${29 - i * 9}V${17 - i * 9}`, C.holz, 1.5), F(E(6 + i * 3 + j * 8, 20.4 - i * 9, 3.9, 3.5), C.gruen), T(E(5 + i * 3 + j * 8, 19.4 - i * 9, 1.8, 1.5), C.gruenH)])])) + ic(N('M8 11L11 9M16 12L19 9M24 12L27 9M4 21L7 19M12 21L15 19', C.goldH, .82)) + marke(WAREN.grape, .56), winepress: werk('stein', 'rot', 'wine'),
  // Stadt
  house: hof({ x: 3, y: 4, w: 25.4, h: 25.4, kamin: 1, dach: 'stroh' }),
  well: ic(S('M7.4 22V9M24.6 22V9', C.holz, 2.4), F('M3 10.4L16 2.4L29 10.4Z', C.rot), T('M3 10.4L16 2.4V10.4Z', C.rotH), S('M7.4 13H24.6', C.holzH, 2), S('M16 13V18', C.perg, 1.2), F('M5 20.4H27V29.4H5Z', C.stein), T('M5 20.4H11V29.4H5Z', C.steinH), N('M5.4 25H26.6M12 20.6V25M20 20.6V25M16 25V29', C.steinD, 1.2), F(E(16, 20.4, 11, 2.7), C.steinH), T(E(16, 20.6, 8.6, 1.6), C.blau)) + ic(N('M8 8H23M12 5H20M16 3L19 10', C.rotD, .85), N('M10 14H14M19 14H22M11 20H15', C.weiss, .8), F(K(24, 13, 1.65), C.gold)),
  firewatch: ic(F('M4 29.6L6.4 13.4H15.6L18 29.6Z', C.perg), T('M4 29.6L6.4 13.4H9.4L8 29.6Z', '#ffffff'), N('M5.4 20.6H16.6M6 14L16 29M16 14L6 29', C.holzD, 1.2), F('M4.4 7.4H17.6V13.6H4.4Z', C.holzH), T('M7 8.4H15V12.4H7Z', INK), T(E(11, 10.6, 2, 2), C.gold), F('M2.6 7.6L11 .8L19.4 7.6Z', C.rot), T('M2.6 7.6L11 .8V7.6Z', C.rotH), N('M6 6H16M9 4H13M11.4 1V7', C.rotD, .74)) + marke(ic(S('M7 11C7 0 25 0 25 11', C.eisen, 2), F('M5 11H27L24 29H8Z', C.holz), T('M5 11H11L12 29H8Z', C.holzH), T('M5.6 15H26.4L26 18H6ZM7 23H25L24.6 26H7.4Z', C.eisen), F(E(16, 11, 11, 3), C.blauH)), .5),
  healer: werk('kalk', 'gruen', put(ic(F('M16 14C9 11 7 5 9 .6C15 2 18 8 16 14Z', C.gruenH), F('M16 14C17 8 21 4 26 4C27 10 22 14 16 14Z', C.gruen), F('M4 13H28C28 21 25 26 20 27L22 31H10L12 27C7 26 4 21 4 13Z', '#c98d5a'), T('M4 13H10C10 20 12 25 15 27.4H12C7 26 4 21 4 13Z', '#edbd8d')), 0, 0)),
  bath: werk('kalk', 'blau', WELT.bath), chapel: ic(kreuz(8.4, .6, .8), ...kirche(3.4, 5, 24.4, 24.6, 'rot')), church: ic(kreuz(8, .4, .7), ...kirche(2.4, 4.4, 27, 25.2)),
  minster: ic(kreuz(7.2, 0, .6), kreuz(24.8, 0, .6), F('M9 29.6V13.4L16 6.4L23 13.4V29.6Z', C.steinH), F('M8.4 14.4L16 5.6L23.6 14.4L21.6 15.6L16 9.4L10.4 15.6Z', C.blau), T(K(16, 17, 2.7), C.blau), N('M16 14.6V19.4M13.6 17H18.4', C.goldH, 1), T('M13.4 29.6V25C13.4 21.6 18.6 21.6 18.6 25V29.6Z', INK), ...[3.4, 21].flatMap(x => [F(R(x, 11, 7.6, 18.6), C.steinH), T(R(x + 5.2, 11, 2.4, 18.6), C.stein), F(`M${x - .8} 11.4L${x + 3.8} 2.6L${x + 8.4} 11.4Z`, C.blau), T(`M${x - .8} 11.4L${x + 3.8} 2.6V11.4Z`, C.blauH), spalt(x + 3.8, 14), spalt(x + 3.8, 21)])) + ic(N('M3.6 13H10M22 13H28M4 19H10M22 19H28M4 26H10M22 26H28M11.6 21H20.4', C.steinD, .9), N('M5 9H9M23 9H27', C.blauD, .7)),
  nightman: werk('holz', 'grau', WELT.waste), ratter: werk('holz', 'braun', WELT.rats), guardhouse: werk('stein', 'blau', put(ic(F('M4 3H28V15C28 23 22 28 16 30.4C10 28 4 23 4 15Z', C.blau), T('M4 3H16V30.4C10 28 4 23 4 15Z', C.blauH), T('M13.4 3H18.6V29L16 30.4L13.4 29ZM4 10H28V15H4Z', C.perg)), 0, 0), { k: .54 }), court: werk('stein', 'rot', WELT.maze, { k: .64 }),
  stocks: ic(S('M6 29.4V8M26 29.4V8', C.holz, 2.8), F('M3 9.4H29V22H3Z', C.holzH), T('M3 16H29V22H3Z', C.holz), N('M3.2 15.8H28.8', INK, 1.5), T(E(16, 15.8, 3.6, 3.4), INK), T(K(8, 15.8, 1.9), INK), T(K(24, 15.8, 1.9), INK), T('M3.6 10.4H6V21H3.6ZM26 10.4H28.4V21H26Z', C.eisen)) + ic(N('M7 11H12M20 11H25M11 20H15M19 18H24', C.holzD, .75), N('M4.6 12V13M27 12V13M4.6 18V19M27 18V19', C.eisenDD, .95), T('M6 8L4 5 6 3.2 8 5ZM26 8L24 5 26 3.2 28 5Z', C.holzH)),
  // Das Schellendach unterscheidet den Narrenkäfig von Pranger und Kerker.
  cage: ic(
    F('M3.3 24.6L11.8 21.3 29.1 24.4V27L20.4 30.5 3.3 27.5Z', C.stein),
    T('M4 24.5L11.8 21.3 29.1 24.4 20.4 27.9Z', C.steinH), N('M6 25.6L20 28.2 27.5 25', C.steinD, .82),
    F('M6.2 24V10L26.3 9.6V24L20 27Z', C.eisenDD), T('M7.4 11L20 13V25.3L7.4 23Z', C.perg),
    T('M20.5 12.7L25.4 10V22.9L20.5 25.3Z', C.pergDD),
    N('M10 11V24M14 12V25M17.9 13V25.3M23 11.5V24M7 17.7L20 20 25.8 17.4', C.eisenDD, 1.32),
    N('M10.7 12V17.2M14.7 12.6V18M18.6 13V19', C.eisenH, .68),
    S('M6.6 10V23.7L20.5 26 26.5 23.2V10M20.5 26V13', C.holz, 1.8),
    F('M4.5 9.2L11.6 6.4 28 9.4 20.5 14.3 4.5 11.7Z', C.holzH),
    F('M4.8 11Q5 1.8 12.1 3.1Q16 0 19.1 3.1Q25.3 .8 28.5 10.7L23.1 7.3 20.5 14 14 9.3 10.4 7.2Z', C.perg),
    T('M12.1 3.1Q16 0 19.1 3.1L23.1 7.3 20.5 14 16.2 8.9Z', C.rot),
    N('M15 3.4L18.4 7.7', C.rotH, 1.2),
    F(K(4.3, 11.1, 1.62), C.gold), F(K(20.3, 14.1, 1.72), C.goldH), F(K(28.3, 10.6, 1.67), C.gold),
    F(R(16, 18.8, 3.6, 3.1, .6), C.goldH), T(K(18, 20.3, .64), INK),
  ),
  dungeon: ic(F(zinnen(3, 5, 26, 24.6, 4), C.stein), T('M3 7.4H9V29.6H3Z', C.steinH), T('M23.4 7.4H29V29.6H23.4Z', C.steinD), verband(3.6, 11, 24.6, 18), N('M3.3 9.6H28.6', C.holzD, 1), F('M9.4 14.4H22.6V25.4H9.4Z', INK), N('M12.4 14.6V25.2M16 14.6V25.2M19.6 14.6V25.2', C.eisenH, 1.7), N('M9.6 20H22.4', C.eisen, 1.5)),
  guild: hof({ ...HK, w: 26, h: 24, wand: 'fach', dach: 'rot' }) + marke(WELT.smiths, .52),
  garden: ic(F('M2.4 20.4H29.6V29.4H2.4Z', C.gruen), T('M2.4 20.4H29.6V22.4H2.4Z', C.gruenH), N('M6 25.4H6.1M12 26.4H12.1M19 25H19.1M25.4 26.4H25.5', C.rotH, 2.6)) + put(WELT.decor, 5.4, -1, .76) + ic(N('M5 22L8 27 9 23M15 22L16 28M25 22L23 27', C.gruenD, .94), N('M5.2 23H6M9 24H10M14 24H15M22 24H23M27 23H28', C.goldH, 1.33)),
  maypole: ic(S('M16 29.6V3', C.weiss, 2.2), N('M15 26L17 24M15 21L17 19M15 16L17 14M15 11L17 9', C.blau, 1.8), S('M6 8.4C8 13 24 13 26 8.4', C.gruen, 3), S('M16 4L6.4 8.4M16 4L25.6 8.4', C.perg, 1), S('M7.4 11V19M11.6 12.4V21M20.4 12.4V21M24.6 11V19', C.rot, 1.7), F('M16 .6L19 5H13Z', C.gruenH), F(E(16, 29, 8, 1.5), C.gruen)) + ic(N('M6 9L8 11M10 10L11 12M14 11L16 13M19 11L20 12M23 10L24 11', C.gruenH, .91), N('M7 12V16M20.5 13V18', C.goldH, .83)),
  shrine: ic(F('M13 29.4V15H19V29.4Z', C.stein), T('M13 29.4V15H15V29.4Z', C.steinH), F('M10.4 28H21.6V30H10.4Z', C.steinD), F('M8.6 6.4H23.4V17H8.6Z', C.steinH), T('M11 8.4H21V15.4H11Z', C.blau), T('M14.8 9.4H17.2V11H18.6V12.6H17.2V15H14.8V12.6H13.4V11H14.8Z', C.goldH), F('M6 7.4L16 .8L26 7.4Z', C.rot), T('M6 7.4L16 .8V7.4Z', C.rotH)) + ic(N('M11 5.2H21M14 3.6H18', C.rotD, .73), N('M14 19H18M14 26H18M16 19V23', C.steinD, .77), T('M8 29L11 26 13 29ZM20 29L22 25 25 29Z', C.gruen)),
  pond: ic(F(E(16, 22, 14, 7.6), C.erdeH), T(E(16, 22.4, 12.2, 6), C.blau), T('M5 20C9 17 20 16.6 26 19.4C20 18.6 10 19 5 20Z', C.blauH), S('M27 17V10M29.4 18V12.4', C.gruen, 1.7), F(E(27, 9.4, 1.3, 2.4), C.erde)) + put(WELT['ev:geese'], 3.4, -.6, .7) + ic(N('M8 23.4C12 25.4 20 25.4 23 23', C.blauH, 1.8)) + ic(N('M5.7 22H9M13 26H16M19 26H23M21 19H24', C.weiss, .65), T('M22 22L25 14 25 21 29 18 27 23Z', C.gruenH)),
  fountain: ic(F('M3.4 21H28.6L26.4 29.4H5.6Z', C.stein), T('M3.4 21H10L11 29.4H5.6Z', C.steinH), F(E(16, 21, 12.6, 2.9), C.steinH), T(E(16, 21.2, 10, 1.8), C.blau), F('M14.4 21V9.4H17.6V21Z', C.steinH), F('M9.4 12.4H22.6L20 16H12Z', C.stein), F('M16 2.6L18.6 6.4L17.6 10H14.4L13.4 6.4Z', C.gold), N('M11 13C8.4 14.4 8 17 8 20M21 13C23.6 14.4 24 17 24 20', C.blauH, 1.9)) + ic(N('M5 24H27M10 25V29M16 25V29M22 25V29M12 14H20', C.steinD, .82), N('M9 21H13M18 21H23', C.weiss, .9), T('M16 3L17.5 6.7H14.6Z', C.goldH)),
  statue: ic(
    F('M6 29V26H8V22H24V26H26V29Z', C.stein), T('M8 22H24V24H8Z', C.steinH), N('M7 26H25M11 26V28M19 26V28', C.steinD, .8),
    F('M7 22Q9 17 10 13L15 10 20 12 23 19 20 22Z', C.gold),
    T('M8.2 21L11 14 14 12 12 19 17 22Z', C.goldD), N('M16 13L17 18 20 20M14 14L11 16', C.goldH, 1.1),
    F('M12 12V7L17 5 20 9 18 11 17 14Z', C.goldH), T('M12 8L16 10 15 13 12 12Z', C.goldD),
    F('M11.5 7L10 3 14 4 15 1.5 17 4 20 2.4 18.5 7Z', C.gold), N('M12 6H18', C.goldH, 1),
    S('M23.4 21V5M21.5 8H25.4', C.goldH, 1.7), F('M26 3L20 2 22 5 24 6Z', C.gold),
  ),
  bannerpole: ic(
    S('M15.5 29V2M6.5 5H25', C.holzH, 2), F(K(15.5, 2.6, 1.45), C.goldH),
    F('M8 5H23V25L15.5 21 8 25Z', C.blau), T('M8 5H12V22.9L8 25Z', C.blauH),
    T('M10 8L13 10 15.5 7 18 10 21 8 19 13H12Z', C.goldH),
    N('M9 18L15.5 15 22 18M9 21L15.5 18 22 21', C.weiss, 1.32),
    F('M10 27H21L23 30H8Z', C.steinH),
  ),
  // Hof und Heer
  kitchen: werk('stein', 'rot', WELT.feast, { kamin: 1, k: .62 }), bower: ic(F('M5 29.6V13H18V29.6Z', C.perg), T('M5 29.6V13H9V29.6Z', '#ffffff'), N('M5.4 20.4H17.6', C.holzD, 1.5), F('M3 13.4L11.5 2.4L20 13.4Z', C.lila), T('M3 13.4L11.5 2.4V13.4Z', C.lilaH), T('M9.6 19V16C9.6 14.4 13.4 14.4 13.4 16V19Z', INK), T('M9.6 29.6V25C9.6 23 13.4 23 13.4 25V29.6Z', INK)) + ic(N('M7 10H16M10 6H13M7 23H12M7 25H8', C.lilaD, .78)) + marke(WAREN.robe, .56),
  stage: ic(S('M4.4 28V8M27.6 28V8', C.holz, 2), F('M2.4 5H29.6V11L26 14L22.4 11L19 14L16 11L13 14L9.6 11L6 14L2.4 11Z', C.lila), T('M2.4 5H9.6V11L6 14L2.4 11Z', C.lilaH), F('M2.4 22.4H29.6V29.4H2.4Z', C.holz), T('M2.4 22.4H29.6V24.4H2.4Z', C.holzH), N('M9 24.6V29M16 24.6V29M23 24.6V29', C.holzD, 1.2)) + put(BEFEHLE.music, 8.6, 8, .48) + ic(N('M3 7H29M6 11V11.5M13 11V11.5M19 11V11.5M26 11V11.5', C.goldH, 1.18), T('M4.4 13L10 14 6 22H4.4ZM27.6 13L22 14 26 22H27.6Z', C.lila)),
  tourney: ic(F('M2.4 21.4H29.6V24.4H2.4Z', C.rot), T('M2.4 21.4H8V24.4H2.4ZM13.4 21.4H18.8V24.4H13.4ZM24.2 21.4H29.6V24.4H24.2Z', C.weiss), S('M5 29.4V21M27 29.4V21M16 29.4V21', C.holz, 2)) + ic(S('M5 23V5M27 23V5', C.holzH, 1.2), F('M5 5L12 7 5 10Z', C.rot), F('M27 5L20 7 27 10Z', C.blau)) + put(WELT.joust, 5, -1, .7), tithe: werk('stein', 'stroh', 'gold', { h: 21.4, w: 25 }),
  armoury: werk('stein', 'grau', put(ic(S('M4 29L27 4', C.eisenH, 3), S('M4 22L11 28', C.gold, 2.6)) + ic(F('M9 7H29V17C29 24 24 28 19 30C14 28 9 24 9 17Z', C.rot), T('M9 7H19V30C14 28 9 24 9 17Z', C.rotH)), 0, 0), { k: .56 }), barracks: werk('stein', 'rot', TRUPPEN.spearman({}), { k: .62 }), merc: zelt('#8a6a42', '#5f4729', '#b8945f') + marke(TRUPPEN.axeman, .6), siegeyard: hof({ ...HK, wand: 'holz', dach: 'braun' }) + marke(TRUPPEN.catapult, .66), stable: werk('holz', 'stroh', 'horse', { k: .62 }), abbey: ic(kreuz(7.6, .4, .7), ...kirche(2.4, 4.4, 25, 21.6, 'rot')) + marke(TRUPPEN.monk, .58),
  siegetent: zelt(C.rot, C.rotD, C.weiss), camp: zelt('#77653f', '#4f4327', '#a08a5a') + marke(WELT.fire, .5), hamlet: hof({ x: 14, y: 3.4, w: 15, h: 14, dach: 'stroh', wand: 'holz' }) + hof({ x: 2.6, y: 7, w: 15, h: 14, dach: 'stroh' }) + hof({ x: 11, y: 15, w: 16, h: 14.4, dach: 'rot' }),
  // Mauern
  palisade, wallLow: mauerstueck(12), wall: mauerstueck(4.4), moat: graben(true), pitchline: graben(false),
  // Eigene Bauwerke der Parteien
  steinofen: hof({ ...HK, wand: 'backstein', dach: 'rot', kamin: true }) + marke(WELT.fire, .56),
  hain: ic(
    F('M2 27Q16 20 30 26L26 30H4Z', C.gruen), S('M8 27V14M24 27V15M16 29V12', C.holzD, 2.15),
    ...[8, 24, 16].flatMap(x => {
      const tr = 'translate(' + x + ' ' + (x === 16 ? 8 : 13) + ')';
      return [
        F('M-6 2Q-8 -2 -5 -4Q-4 -8 0 -6Q4 -8 5 -4Q8 -1 6 2Q7 6 2 6Q0 8 -3 6Q-8 6 -6 2Z', C.gruen, tr),
        T('M-6 1Q-6 -4 -3 -4Q-2 -7 2 -5Q-1 -2 -2 1L-4 0Z', C.gruenH, 1, tr),
        N('M-2 2L0 3 3 0M-3 -2L-2 -3M2 -2L3 -3', C.goldH, .91, tr),
      ];
    }),
    N('M5 27H6M12 25H13M20 26H21M23 28H24', C.goldH, .98),
  ),
  gestuet: ic(S('M4 29.4V21M28 29.4V21M3.6 24.4H28.4', C.holz, 2.2)) + put(WAREN.horse, 3.2, .4, .82) + ic(S('M3.6 27.8H28.4', C.holz, 2.2)) + ic(N('M5 24H27M4 27H28', C.holzH, .7), F('M2 20L4 17 6 20ZM26 20L28 17 30 20Z', C.holzH)),
  kapellenzelt: zelt(C.weiss, '#cfc4ad', C.rot) + put(ic(S('M16 9V1.6M13 4.2H19', C.gold, 1.7)), 0, -.6),
  speicherkran: ic(S('M17 8.6H26.4V20', C.holz, 2.2), S('M18 14.4L23.6 9', C.holz, 1.6)) + hof({ x: 2.6, y: 3.2, w: 16.4, h: 26, wand: 'backstein', dach: 'braun' }) + ic(F('M23.6 19.6H29L28 21.4C30.4 23.4 30 28.8 26.4 28.8S22.4 23.4 24.6 21.4Z', '#c9ae7c'), N('M25 21.5H27.6', C.holzD, 1.2)) + ic(N('M21 8H26M23 23L24 26M28 23L27 26', C.perg, .78), F(K(22, 14, 2.2), C.holzH), N('M20.6 14H23.4M22 12.6V15.4', C.holzD, .82)),
};
