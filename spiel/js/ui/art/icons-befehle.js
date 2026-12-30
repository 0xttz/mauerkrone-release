// Befehle, Bauen, Tempo und Bedienung
import { FIG } from './icons-figuren.js';
import { INK, K, E, R, F, g, S, T, N, ic, turn, put, r2 } from './pinsel.js';
import { C } from './siegel.js';
// Gespaltener Schaft, Blattspitze, schmaler Lichtgrat.
const pfeil = (f, h, d, tr) => [
  F('M2.4 11.6Q8 12.6 16 11.7L14.5 4.7Q21 9 30 16Q21 23 14.5 27.3L16 20.3Q8 19.4 2.4 20.4L5 16Z', f, tr),
  T('M2.4 11.6Q8 12.6 16 11.7L14.5 4.7Q21 9 30 16H5Z', h, 1, tr),
  T('M2.4 20.4L5 18.5H18L16.3 24.5L30 16L14.5 27.3L16 20.3Z', d || f, 1, tr),
  N('M7 16H25M18.5 9.5L22 12.2', d || C.goldD, .75, tr),
];
const klinge = tr => [
  F('M16 1L18.3 6L18.7 21H13.3L13.7 6Z', C.eisenH, tr),
  T('M16 1L18.3 6L18.7 21H16Z', C.eisen, 1, tr),
  N('M16 6V19', C.eisenD, .7, tr), N('M14.4 7L14.1 16', C.weiss, .65, tr),
  S('M16 21V28', C.blau, 2.7, tr), N('M14.6 25L17.1 24M14.6 27L17.1 26', C.blauH, .75, tr),
  F('M9.7 19.6Q16 21 22.3 19.6L22.5 22.6Q16 21.8 9.5 22.6Z', C.gold, tr),
  N('M10.2 20.4Q16 21.4 21.8 20.4', C.goldH, .8, tr), F(K(16, 29, 1.8), C.gold, tr), T(K(15.5, 28.5, .8), C.weiss, 1, tr),
];
const schild = kreuz => [
  F('M5 5Q15.6 4.9 16 2.2Q17.2 4.9 27 5C26 16.4 24.5 22.4 16 27.8C7.6 22 5.7 16.6 5 5Z', C.eisenH),
  F('M6.7 6.4Q13 6 16 4Q19 6 25.3 6.4C24.8 15 23 20.6 16 25.8C9.4 20.6 7.3 14.7 6.7 6.4Z', C.blau),
  T('M16 4Q19 6 25.3 6.4C24.8 15 23 20.6 16 25.8Z', C.blauD),
  N('M8 7.2Q11 7 14 6M8 9L9 14M21 19.2L19 21.6', C.blauH, .8),
  ...(kreuz ? [T('M14 5L16 4L18 5V11H24.8L23.9 15H18V24.2L16 25.8L14 24.2V15H8.1L7.3 11H14Z', C.weiss)]
    : [F(K(16, 13, 4.1), C.goldD), T(K(15.8, 12.5, 3.4), C.gold), T(K(14.9, 11.6, 1.4), C.goldH)]),
];
const rad = (x, y, r) => [F(K(x, y, r), C.holzD), T(K(x, y, r - 1.6), C.holzH), N(`M${x - r + 1.6} ${y}H${x + r - 1.6}M${x} ${y - r + 1.6}V${y + r - 1.6}M${r2(x - r * 0.55)} ${r2(y - r * 0.55)}L${r2(x + r * 0.55)} ${r2(y + r * 0.55)}M${r2(x - r * 0.55)} ${r2(y + r * 0.55)}L${r2(x + r * 0.55)} ${r2(y - r * 0.55)}`, C.holzD, 1.3), T(K(x, y, r * 0.28), C.eisenH)];
const torbogen = [
  F('M2.4 30V6.4H6.3V9H9V6.4H12V3.5H20V6.4H23V9H25.7V6.4H29.6V30Z', C.stein),
  T('M2.4 30V6.4H6.3V9H8V30Z', C.steinH), T('M25.7 6.4H29.6V30H25.7Z', C.steinD),
  N('M3 11H10M22 11H29M3 16H7M3 21H8M3 26H8M5.2 16V21M6 26V30M25 16H29M24 21H29M24 26H29M27 21V26', C.steinD, .7),
  N('M8.2 29V18Q8.2 12.3 16 10.1Q23.8 12.3 23.8 18V29', C.steinH, 2.7),
  N('M9.2 14L7.5 12.8M16 11V8.6M22.8 14L24.5 12.8', C.steinD, .9),
  F('M14 4H18V7Q16 10 14 7Z', C.rot),
];
const oeffnung = 'M9 30V18Q9 13.8 16 11Q23 13.8 23 18V30Z';
const gitter = (y1) => [N(`M11.4 13.4V${y1}M16 12V${y1}M20.6 13.4V${y1}`, C.eisen, 1.8), N(`M9.6 ${y1 - 4.6}H22.4${y1 > 23 ? `M9.6 ${y1 - 9.6}H22.4` : ''}`, C.eisen, 1.8), N(`M11.4 ${y1}V${y1 + 0.8}M16 ${y1}V${y1 + 0.8}M20.6 ${y1}V${y1 + 0.8}`, C.eisenH, 2)];
const zahn = (x, y, r, f, h, n = 8) => {
  const ring = [], licht = [];
  for (let i = 0; i < n; i++) {
    for (const [j, q] of [-.32, -.21, .21, .32].entries()) {
      const a = (i + q) / n * Math.PI * 2, l = j === 0 || j === 3 ? r * .76 : r;
      const punkt = `${r2(x + l * Math.sin(a))} ${r2(y - l * Math.cos(a))}`;
      ring.push(punkt);
      if (j === 1 || j === 2) licht.push((j === 1 ? 'M' : 'L') + punkt);
    }
  }
  return [F('M' + ring.join('L') + 'Z', f), N(licht.join(''), h, .9), N(K(x, y, r2(r * .63)), C.eisenD, .85),
    F(K(x, y, r2(r * .33)), C.gold), T(K(x, y, r2(r * .16)), INK)];
};
const horn = [F('M2.4 8.4L6.2 6C8 11.6 12.4 13.4 17.4 11.2L21.6 5.6L24.4 22.6L18.6 22.4C10.4 23.4 4 17.6 2.4 8.4Z', '#d9b476'), T('M2.4 8.4L6.2 6C8 11.6 12.4 13.4 17.4 11.2L21.6 5.6L22 8.6C18.4 15 10 18.4 4.4 14C3.4 12.4 2.8 10.4 2.4 8.4Z', '#f4dcaa'), F('M21.2 3.4C24.4 3.2 27 7.6 27 13.6S25.6 24.6 23 24.8C20.6 24.8 19.4 20 19.2 14.4S19 3.6 21.2 3.4Z', C.gold), T('M22.6 6.4C24 6.4 25.2 9.6 25.2 13.6S24.4 21.6 23.2 21.6C22 21.6 21.2 18 21 14.2S21.2 6.6 22.6 6.4Z', INK), N('M8.6 11.4L7 17.8M14.4 12.6L14.6 21', C.gold, 2.1)];
const blatt = [
  F('M5.5 5Q5.5 2.6 8.6 2.6H24Q27.2 2.6 27.2 6V9H25.4V26Q25.4 29 22 29H4V25H6.4V8H5.5Z', C.perg),
  T('M8 4H23Q24.3 4 24.3 6.4V25H8Z', C.weiss),
  N('M8 6.3H22M6.4 24H23Q21 26 22 29', C.goldD, .9),
  N('M10 7V22M11.5 7V22', C.rot, .52), N('M7 26.4H15', C.weiss, 1.1),
];
const truhe = auf => [...(auf ? [F('M4.4 14.6C4 7.6 7 5.6 9 5.6H23C25 5.6 28 7.6 27.6 14.6Z', C.holzD), T('M7 14.6C7 9.6 8.6 8 10 8H22C23.4 8 25 9.6 25 14.6Z', '#2a1a0e')] : [F('M4 17C4 11.6 7 10 9 10H23C25 10 28 11.6 28 17Z', C.holzH), T('M20.4 10H23C25 10 28 11.6 28 17H20.4Z', C.holz)]), F('M4 16.4H28V28.4H4Z', C.holz), T('M4 16.4H9V28.4H4Z', C.holzH), T('M23 16.4H28V28.4H23Z', C.holzD), T('M4 16.4H28V18.8H4Z', C.eisen), T('M4 16.4H14V18.8H4Z', C.eisenH), N('M4 23H28M4 27H28', C.holzD, .8), N('M8 17.4V28M24 17.4V28', C.eisenD, 2.4), N('M8 19V19.1M8 26V26.1M24 19V19.1M24 26V26.1', C.goldH, 1.35), F('M13 16.4H19V22L16 23.6L13 22Z', C.gold), T(K(16, 19, 1.3), INK), T('M15.5 19H16.5L17 21.8H15Z', INK)];
const winkel = a => turn(a, ic(F('M20.2 2.9L25 7.7L16.1 16L25 24.3L20.2 29.1L7.6 16Z', C.perg), T('M20.2 2.9L25 7.7L16.1 16H7.6Z', C.weiss), N('M21.3 6.5L12 16L21 25.2', C.pergD, 1.2)));
const schloss = offen => ic(
  S(offen ? 'M9 15V9C9 1 22 1 23 7.5' : 'M9 15V10C9 1 23 1 23 10V15', C.eisen, 3.3),
  N('M8.3 11Q8 5 13.7 4.3', C.eisenH, 1.2),
  F('M5 14.6Q16 11 27 14.6V26L23 29H9L5 26Z', C.gold),
  T('M5 14.6Q8 13.6 11 13.4V28.8H9L5 26Z', C.goldH), T('M21 13.4Q24 13.6 27 14.6V26L23 29H21Z', C.goldD),
  N('M6 15.8Q16 12.6 25.5 15.6M8 25.7H10M22 25.7H24', C.weiss, .9),
  T(K(16, 19.4, 2.4), INK), T('M14.8 20.6H17.2L18 25.4H14Z', INK));

const stab = x => [
  F(`M${x} 5l6-1v24l-6-1Z`, C.pergD), T(`M${x} 5l4-.66V26l-4-.5Z`, C.weiss),
  N(`M${x+1} 7h3M${x+1} 24h3`, C.goldD, .75),
];
const zeit = (x, w, y, gold = false) => [
  F(`M${x} ${y}L${x+w} 16L${x} ${32-y}Z`, gold ? C.gold : C.pergD),
  T(`M${x} ${y}L${x+w} 16H${x}Z`, gold ? C.goldH : C.weiss),
  N(`M${x+1} ${y+2}V${30-y}`, gold ? C.weiss : C.perg, .9),
];
const auge = (lid = false) => ic(
  F('M1.8 15.8Q15.6 -.8 30.2 15.8Q17 33.3 1.8 15.8Z', C.weiss),
  T('M2.4 15.7Q15.6 .1 29.7 15.7Q15.6 6 2.4 15.7Z', C.pergD),
  F(K(16, 15.8, 6), C.blau), T(K(16.6, 16.3, 4.9), C.blauH), T(K(16, 15.5, 3.8), C.blauD),
  T(K(14.1, 13.5, 1.6), C.weiss), N('M2 16Q15 1 30 16', C.tinte, 1.3),
  ...(lid ? [N('M5 8Q16 1 26 8M9 25Q15 28 20 26', C.holz, 1.2)] : []));
const knecht = ic(
  F('M2 29Q3 19 9 18H14Q21 19 22 29Z', C.blau), T('M2 29Q3 19 9 18L6 29Z', C.blauH),
  F('M6 9Q11 4 16 11L17 14H15L14 18Q10 19 7 15Z', C.hautH),
  N('M13 11.6h.4M12.5 15.8H14', C.tinte, 1),
  F('M5 8L10 9Q8 16 13 19L11 21L3 18Z', C.eisenD),
  F('M4 8Q5 3 10 3Q15 3 16 8L19 10H1Z', C.eisen),
  N('M4 8H16M10 4Q8 4 7 6M5 12L8 13M4 15L8 16', C.eisenH, 1.1));
// Schildmauer der beiden Sturmbefehle, mit Lichtkante und Schießscharte.
const wehr = ic(
  F('M15 30V6H20V9.5H24.5V6H30V30Z', C.stein),
  T('M15 30V6H20V11H24.5V6H30V8H26V12.5H18.5V30Z', C.steinH),
  T('M26.5 12H30V30H26.5Z', C.steinD),
  N('M15 12H30M15 17H21M25 17H30M15 23H30M15 27H30M20 23V27M24 27V30M28 17V23', C.steinD, .75),
  T('M21 21V16L22.5 14.5L24 16V21Z', C.tinte), N('M21.3 21.5H24.5', C.weiss, .8));
const streife = (f, h, d) => ic(
  F('M3 15Q4.5 4 19 5L18 1.8L29.5 7.3L18.3 13.2L19 9Q11 7.8 7 15L5 13.2Z', f),
  T('M3 15Q4.5 4 19 5L18 1.8L29.5 7.3H15Q7 7.4 3 15Z', h),
  T('M19 7.3H29.5L18.3 13.2L22 9Z', d), N('M8 8.3Q11 6.6 15.8 6.4', C.weiss, .8));
const kugel = (x, y) => {
  const tr = `translate(${x} ${y})`;
  return [F(K(0, 0, 5.7), C.stein, tr), T('M-5.7 0A5.7 5.7 0 0 1 4-4Q-4-4-4 3Z', C.steinH, 1, tr),
    T('M5.7 0A5.7 5.7 0 0 1-4 4Q3.4 5 5.7-1Z', C.steinD, 1, tr),
    N('M-3.1-1L-2-2.5M.4 3.2L2 2M2 3.1L3.2 2', C.steinD, .7, tr)];
};
const kreispfeil = (f, h, d) => ic(
  F('M25.3 6.8L28.7 3.5L29.5 15.2L17.9 13.2L22.1 9.6A8.8 8.8 0 1 0 24.7 18.4L29 19A13.2 13.2 0 1 1 25.3 6.8Z', f),
  T('M3 16.4A13.2 13.2 0 0 1 25.3 6.8L28.7 3.5L29.5 15.2L23 8.1Q10-1 3 16.4Z', h),
  T('M3.3 19.8Q15.6 36.6 29 19A13.4 13.4 0 0 1 3.3 19.8Z', d),
  N('M7.4 9Q11.4 4.4 17.2 5M27.8 7.3L28.2 12.2', C.weiss, 1));
const andreaskreuz = (f, h, d) => ic(
  F('M4.6 8.6L8.6 4.6L16 12.6L23.4 4.6L27.4 8.6L19.4 16L27.4 23.4L23.4 27.4L16 19.4L8.6 27.4L4.6 23.4L12.6 16Z', f),
  T('M4.6 8.6L8.6 4.6L16 12.6L23.4 4.6L25.4 6.6L16 16L6.6 6.6ZM4.6 23.4L12.6 16H16L6.6 25.4Z', h),
  T('M6.6 25.4L16 16L25.4 25.4L23.4 27.4L16 19.4L8.6 27.4Z', d));
const sparren = y => [
  F('M16 2L29 13L26 17.5L16 10L6 17.5L3 13Z', C.gold, y),
  T('M16 2V7.4L5 16L3 13Z', C.goldH, 1, y),
  T('M5 16L16 7.4L27 16L26 17.5L16 10L6 17.5Z', C.goldD, 1, y),
  N('M6 12L14 5M18 5L25 11', C.weiss, .95, y),
  T('M16 4L17.5 6L16 8L14.5 6Z', C.rot, 1, y)];
const lupe = z => [
  S('M20.4 20.4L28.2 28.2', C.holz, 4.6), N('M21 19.8L29 27.8', C.holzH, 1.4),
  N('M19.5 23.1L23.1 19.5M26 29.2L29.2 26', C.goldH, 1.5),
  F(K(12.8, 12.8, 10.8), C.gold), N('M3.6 12Q5 3.8 13 3.5', C.goldH, 1.7),
  F(K(12.8, 12.8, 8.2), C.blauH), T(K(12.3, 12.2, 7.3), '#d2e4e6'),
  T('M5.7 12.9Q6 6 13.7 5.2Q8.2 7.6 7.2 13.6Z', C.weiss),
  ...(z ? [N(z > 0 ? 'M12.8 8.5V17.1M8.5 12.8H17.1' : 'M8.5 12.8H17.1', C.rotD, 2.8)]
    : [N('M9.6 13.2L13.1 9.7M11.5 16L16.8 10.7', C.weiss, 1.3)])];
const trend = (f, h, d) => ic(
  F('M16 3L28.4 19.2L20.4 17.2L21 28L16 26L11 28L11.6 17.2L3.6 19.2Z', f),
  T('M16 3V26L11 28L11.6 17.2L3.6 19.2Z', h),
  T('M16 3L28.4 19.2L20.4 17.2L21 28L18.6 25L19 15L23.6 16Z', d),
  N('M9.2 14.8L14.7 7.8', C.weiss, 1.1));
export const BEFEHLE = {
  move: ic(...pfeil(C.perg, C.weiss, C.pergD)),
  amove: ic(...pfeil(C.rot, C.rotH, C.rotD)) + turn(90, put(ic(...klinge()), 3.6, 2.2, .78)),
  patrol: streife(C.perg, C.weiss, C.pergD) + turn(180, streife(C.blau, C.blauH, C.blauD)),
  hold: ic(S('M3.4 29H28.6', C.perg, 2.4), ...schild(true)),
  defend: ic(S('M6.4 6.4C.6 12.4.6 19.6 6.4 25.6M25.6 6.4C31.4 12.4 31.4 19.6 25.6 25.6', C.perg, 2.3)) + put(ic(...schild(false)), 3.2, 3.8, .8),
  attack: ic(...klinge('rotate(40 16 16)')) + ic(...klinge('rotate(-40 16 16)')),
  stop: ic(
    F('M11 26Q8 23 3.7 16Q2.6 13 5 12.9Q6.3 12.6 9.7 16L8.7 6.8Q8.5 3.5 12.6 5.4Q12.4 2.2 14.8 2.2Q17 2 17 5Q17.2 3.4 19 3.9Q21 4 21 7Q24.3 5.3 24.7 8.7L24.3 18Q24 23 21.5 26Z', C.hautH),
    T('M19 4Q21 4 21 7Q24.3 5.3 24.7 8.7L24.3 18Q24 23 21.5 26H13Q20.6 20.2 19 4Z', C.haut),
    N('M12.6 5.4L13.3 13M17 5V12.8M21 7L20.8 13.7M9.7 16Q14 17 14.6 21M13.6 16L18.2 15.4', C.hautD, 1.1),
    F('M9.8 24.5Q16 23.4 23.2 24.5L24 30H9Z', C.rot),
    T('M9.8 24.5L15 24L13 30H9Z', C.rotH), N('M10 26Q16 25.2 23 26', C.goldH, 1.2), T(K(17, 28.1, 1.1), C.goldH)),
  disband: ic(
    F('M2.8 5L14.2 2L11.8 9L15.6 12.6L11 17L14.7 21.6L12 29L4.6 27.8L5.5 24.8ZM19.7 2.7L29 5L27 25L28.4 27.8L16 30L19 21L15.8 17.4L20.4 12.6L16.3 8.6Z', C.perg),
    T('M2.8 5L14.2 2L13.2 5L7 6L7.8 23L5.5 24.8ZM19.7 2.7L29 5L19 6L16.3 8.6Z', C.weiss),
    T('M4.6 27.8L5.5 24.8L13.4 25.2L12 29ZM29 5L27 25L28.4 27.8L16 30L17.3 26L24.2 25.4L26.5 5Z', C.pergD),
    N('M6.6 9L9.8 8.3M7 12L11 11.6M7.4 15L9.2 14.8M22 9L25.4 9.7M22.7 13L25 13.5M19.6 16L24.6 16.8M21 20H24', C.holzD, 1.1),
    N('M20 23Q21 20 22 23L24 22', C.rot, .9)) + ic(
    F('M6 22L5.6 29L9 27L11 29L10 22Z', C.blau), F(K(8.5, 21, 4), C.rot),
    N('M6 22Q5 18 9 18', C.rotH, 1.2), T('M8.5 19L10 21L8.5 23L7 21Z', C.goldH)),
  dig: ic(
    F('M1.8 29.8L3.4 24.3L8 22L14 23L18.6 20.6L22 21L25 24L28 24.8L30 29.8Z', C.erde),
    T('M1.8 29.8L3.4 24.3L8 22L5.8 29.8ZM14 23L18.6 20.6L22 21L25 24L21.6 23.3L18 26Z', C.holzH),
    N('M14 28L18 26M20 27H22M26 26L27 28', C.erdeD, 1.2)) + ic(
    S('M14 17L25.4 6', C.holz, 3.4), N('M14 16.1L25.4 5.2', C.holzH, 1.2),
    F('M23.2 1.7L29.8 8L27.3 10.1L20.8 4Z', C.holz), N('M23.1 3.1L28 7.8', C.holzH, 1.2),
    F('M10 10.7L20 20.2Q14 27.7 5.4 26Q3.8 17.6 10 10.7Z', C.eisen),
    T('M10 10.7L15.2 15.6L5.4 26Q3.8 17.6 10 10.7Z', C.eisenH),
    N('M6 25.2Q13 25.8 18.4 19.8M10.5 20.6L17.2 13.4', C.eisenD, 1.1),
    S('M14.4 16.3L17.8 12.9', C.eisenH, 2.2), N('M8.4 19.4L10 16.2', C.weiss, 1.2)),
  fill: ic(
    F('M1.8 14.6L9 15.4L11 26H21L23 15.4L30.2 14.6V30H1.8Z', C.erde),
    T('M2 17L8.8 18L10 24L5.8 22L2 25ZM23 17H30V21L25 22.4L22 26Z', C.erdeH),
    T('M2 14.6L9 15.4L9.8 19.2L5 17.5L2 18ZM23 15.4L30 14.6V18L26 17.5L22 19Z', C.gruenH),
    N('M4 27L6.6 25.4M24 27L27 24', C.erdeD, 1.1),
    F('M10 20H22L21 26H11Z', C.blauH), N('M12 23Q16 24.5 20 23', C.weiss, 1),
    F('M8.4 20.8L12 16L18 16.6L20.4 15L24 20.2L19.6 22.4Z', C.erdeH),
    T('M8.4 20.8L12 16L18 16.6L14 18.4Z', C.holzH)) + ic(
    F('M12.4 2H19.6V8L24.3 7L16 16.5L7.7 7L12.4 8Z', C.perg),
    T('M12.4 2H16V16.5L7.7 7L12.4 8Z', C.weiss), N('M17.5 4V10', C.pergD, 1.3)),
  ladderUp: wehr + ic(
    S('M4.8 24H13M7.8 17.2H16M10.8 10.4H19M13.6 4.4H21.5', C.holz, 2.7),
    N('M4.8 23.4H13M8 16.6H16M11 9.8H19M13.6 3.8H21.5', C.goldH, 1.1),
    S('M2.8 29L14.8 2.4M11 29L23 2.4', C.holzH, 2.6),
    N('M3.6 29L15.6 2.4M11.8 29L23.8 2.4', C.holz, 1.2),
    N('M5 24h.1M8 17.2h.1M11 10.4h.1M13.8 4.4h.1M13.2 24h.1M16.2 17.2h.1M19.2 10.4h.1M22 4.4h.1', C.holzD, 1.35)),
  tunnel: ic(
    F('M1.6 29.8L2 19L6 10L11 4.5L20 3.4L26 10L29.5 20L30.4 29.8Z', C.erdeH),
    T('M1.6 29.8L2 19L6 10L11 4.5L20 3.4L12 8L8 16L5 20L4 29.8Z', C.holzH),
    T('M20 3.4L26 10L29.5 20L30.4 29.8H25L22 14L18 11Z', C.erde),
    N('M3 18L6 15M9 10L11 8M14 6H17M27 21L29 24M4 25V27', C.erdeD, 1),
    F('M7.8 29.8V13H24.2V29.8Z', C.tinte),
    T('M9 29.8L14 26H18L23 29.8Z', C.erdeH),
    S('M7 29L9 13M25 29L23 13M6 12H26', C.holz, 3.6),
    N('M6.4 28L8 14M24.2 28L22.2 14M6 11.2H26', C.holzH, 1.4),
    N('M9 12h.2M23 12h.2', C.tinte, 1.8),
    N('M16 14V17', C.eisenH, 1.2), F('M12.6 18L16 15.8L19.4 18L18.4 24H13.6Z', C.feuer),
    T('M14 19H18L17.4 23H14.6Z', C.goldH), T(E(16, 20.3, .8, 1.6), C.weiss)),
  dock: g(wehr, { transform: 'translate(9 0) scale(.7 1)' }) + ic(
    F('M2 25L3.4 7H7V4H10V7H14.2L16 25Z', C.holz),
    T('M2 25L3.4 7H7L6 25Z', C.holzH),
    N('M4 14H14M3 24H15M5 15L13 23M13 15L5 23M4 10H11', C.holzD, 1.5),
    N('M5 14.5H13M5 16L12 23', C.goldH, .8),
    F(K(5, 27, 3), C.holzD), F(K(13, 27, 3), C.holzD),
    T(K(5, 27, 1.45), C.goldH), T(K(13, 27, 1.45), C.goldH)) + ic(
    F('M10.5 7.6H18L17.6 3.2L26.8 10.4L17.6 17.6L18 13.2H10.5Z', C.gold),
    T('M10.5 7.6H18L17.6 3.2L26.8 10.4H10.5Z', C.goldH), N('M12 9H18', C.weiss, .9)),
  crew: ic(...rad(22, 21, 8.5)) + put(knecht, .2, .2, .92) + ic(F('M18 2Q25 2.4 27 9H31L25.4 15L19.8 9H23Q22.2 6 18 5.2Z', C.gruenH)),
  leave: put(knecht, 1, .2, .78) + ic(...rad(10, 22, 8.3)) + ic(...pfeil(C.rot, C.rotH, C.rotD, 'translate(15 4) scale(.52 .62)')),
  ignite: ic(
    S('M5 28.1L15.6 16.3', C.holz, 4), N('M4.6 27.3L14 17', C.holzH, 1.4),
    N('M5 25L8 27.4M6.5 23.2L9.4 25.6', C.holzD, 1)) + ic(
    F('M12 15Q9 11 13.3 6Q13 10 15.6 11C14 6 20 5.2 18.4 1.4Q25.3 4 22.8 11Q26.5 9.2 26 6.4C31 12 27.6 21.6 19 21Z', C.feuer),
    T('M13.3 15.6Q12 13 13.8 10Q16 14 17.2 13.6Q16 10 20.5 6Q20 11 22 13.3L25.4 10Q26 18.4 19 19.8Z', C.feuerH),
    T('M15.5 17Q18 16 19.5 12Q23.5 16 19 19Z', C.weiss),
    F('M10.4 12.6L21 21.2L14 23L9 18.6Z', C.eisenD),
    N('M11 14.6L18.6 20.9M10.7 18.6L14.2 21.5', C.goldH, 1.4)),
  repair: ic(
    F('M2 21L6 19.4H27L30 21V29.6H2Z', C.stein),
    T('M2 21L6 19.4H27L30 21V22.3H2Z', C.steinH), T('M26 22.3L30 21V29.6H26Z', C.steinD),
    N('M3 27H11M21 27H30M7 27V29.4M24 27V29.4M6 24H8', C.steinD, .85),
    N('M14.4 29.4L14.8 22H18V29.4', C.steinD, 1.1),
    T('M15 29.6V21L18 20L17 29.6Z', C.weiss)) + ic(
    F('M4 20.6Q8.5 15 16 15L20 20Q11.4 18.8 4 20.6Z', C.weiss),
    S('M17 10.4L22 4.8', C.eisen, 1.8),
    F('M2.4 18.5L13 5L22 13Q14 15.8 2.4 18.5Z', C.eisen),
    T('M2.4 18.5L13 5L17.6 9Z', C.eisenH), N('M6.2 16.6L20 12.6M13.6 12L17 9', C.eisenD, 1),
    F('M19 4.6L26.8 1.8Q30 1.8 29.6 5.6L20 8.6Z', C.holz), N('M20.5 5.4L27 3', C.holzH, 1.4)),
  raze: ic(
    F('M2 30V12.6H6V16H9V12.6H12L10 19L16 21L13 24L19 30Z', C.stein),
    T('M2 30V12.6H6V16H9V17.7H5.3V30ZM9 12.6H12L10 15.5H9Z', C.steinH),
    T('M10 19L16 21L13 24L19 30H14L10 24L12 21Z', C.steinD),
    N('M2.5 20H11M3 25H13M7.4 20V25M8 25V30', C.steinD, .8),
    F('M18.5 25L22.5 22L28 25.3L26.2 29.7L21 29Z', C.steinD),
    T('M18.5 25L22.5 22L28 25.3L23 26.4Z', C.steinH),
    F('M14.4 14L17 13L19.6 17L16 18Z', C.steinH),
    S('M3.3 7L6.6 9M9 4.2L9.7 7.6', C.goldH, 1.4)) + ic(
    S('M28.7 21.3L16.3 5.9', C.holz, 3.6), N('M28.5 20L18 7', C.holzH, 1.2),
    F('M11 15Q11 4 23.6 1.6L25 5.4L20.6 7.2L18 10L16 9.7Z', C.eisen),
    T('M11 15Q11 4 23.6 1.6L23.9 2.7Q15 6 11 15Z', C.eisenH), T(K(17.6, 6.8, 1.3), C.eisenD)),
  upgrade: ic(
    F('M4 30V21L16 12L28 21V30Z', C.perg),
    T('M4 30V21L16 12V30Z', C.weiss),
    N('M5 21L10 29M27 21L22 29M5 22H27M10.3 22V30M21.7 22V30M16 17V22', C.holz, 1.4),
    T('M13.4 30V26Q16 22 18.6 26V30Z', C.holzD),
    F('M1.6 21.4L16 10.6L30.4 21.4L28.4 24.2L16 15L3.6 24.2Z', C.rot),
    T('M1.6 21.4L16 10.6V13.4L3 23Z', C.rotH), N('M5 20L11 15.6M22 16.3L26 19.3', C.goldH, .9)) + ic(
    F('M16 1.6L25 10L20 9.4V15H12V9.4L7 10Z', C.gold),
    T('M16 1.6V15H12V9.4L7 10Z', C.goldH), T('M16 15L20 12V15Z', C.goldD), N('M11 8L15 4.3', C.weiss, 1)),
  gateOpen: ic(...torbogen, T(oeffnung, '#b9dcf0'), T('M9 24.6H23V30H9Z', '#86ad4c'), T('M14 24.6H18L20.4 30H11.6Z', C.pergD), ...gitter(16.6)),
  gateClose: ic(...torbogen, T(oeffnung, INK), ...gitter(28.6)),
  gateAuto: ic(...torbogen, T(oeffnung, '#5b7282'), ...gitter(20.6)) + ic(...zahn(23.4, 23.4, 7.4, C.gold, C.goldH)),
  rally: ic(
    F(E(13.4, 26.4, 11.6, 3.8), C.goldD), T(E(13.4, 25.6, 11.1, 3.1), C.goldH), T(E(13.4, 25.7, 7.7, 1.8), C.tinte),
    S('M12.4 26V4', C.holz, 2.7), N('M11.8 25.2V4', C.holzH, 1.2),
    F('M12.4 1.3L14.7 4L12.4 6.3L10.1 4Z', C.goldH)) + ic(
    F('M13.4 5.4C19 1.4 24.2 7.4 30 3L26.4 10L30 16Q26 19 20.7 17Q16.7 15.5 13.4 18Z', C.rot),
    T('M13.4 5.4Q17.4 3 21.5 4.5Q17.3 5 18.2 16Q15 16.7 13.4 18Z', C.rotH),
    T('M24 5Q27 5 30 3L26.4 10L30 16Q27 17.8 24 17.7Q27 13 24 5Z', C.rotD),
    N('M14 6Q17.8 3.8 22 5.8M14 16.5Q18 14.4 22 16.4', C.goldH, .85),
    T('M19.6 6L20.8 9L24 10.6L20.8 11.7L19.7 15L18.4 11.7L15.5 10.4L18.4 9Z', C.goldH)),
  target: ic(
    F(K(14.4, 17.4, 12.8), C.holz), T(K(13.6, 16.8, 11.9), C.weiss),
    T(K(13.6, 16.8, 9.4), C.rot), T(K(13.6, 16.8, 6.2), C.perg), T(K(13.6, 16.8, 3.6), C.rot),
    N('M6.2 15Q7 11 10 10M13 14.3L11.6 15.7', C.rotH, 1.2)) + ic(
    S('M13.6 16.8L26 5', C.holzH, 2.2), N('M14 16L25.3 5', C.goldH, .8),
    F('M21 10L21.8 6.2L27 1.6L26.7 5L30.4 4.8L26 9.4Z', C.blau),
    T('M21 10L21.8 6.2L27 1.6L26.7 5Z', C.blauH), N('M21 10L28 3.8', C.weiss, .9)),
  reload: ic(...kugel(16, 13.8), ...kugel(9.4, 23.6), ...kugel(22.6, 23.6)) + ic(
    F('M2.4 16Q3.4 3.2 17 4V1.6L26 6.4L16.6 11.4V8Q9 7 5.4 16Z', C.gold),
    T('M2.4 16Q3.4 3.2 17 4V1.6L26 6.4Q9 4.4 2.4 16Z', C.goldH),
    N('M7 8Q10 5 15 5', C.weiss, 1.1)),
  trap: ic(
    F('M2.4 21Q16 29 29.6 21Q26.6 29 16 29Q5.4 29 2.4 21Z', C.eisenD),
    N('M6 25Q15 30 26 25', C.eisenH, 1.1),
    F(E(16, 22.8, 5.4, 2.7), C.rot), T(E(15.7, 22, 3.7, 1.2), C.rotH),
    F('M3.2 22L3.4 10.4L7.2 16L9 7L12 14.7L16 4.8L20 14.7L23 7L24.8 16L28.6 10.4L28.8 22Q16 14 3.2 22Z', C.eisen),
    T('M3.2 22L3.4 10.4L5.5 18ZM7.2 16L9 7L10 15ZM12 14.7L16 4.8V14ZM20 14.7L23 7L22.4 15ZM24.8 16L28.6 10.4L27 18Z', C.eisenH),
    N('M4 20Q16 13 28 20', C.eisenD, 1.5),
    F(K(4, 22, 2.6), C.gold), F(K(28, 22, 2.6), C.gold), T(K(3.4, 21.3, 1), C.goldH), T(K(27.5, 21.3, 1), C.goldH)),
  // Bauen und Betrieb
  build: ic(
    F('M2 23L5 20.8H29.6V27L26.8 29H2Z', C.holz),
    T('M2 23L5 20.8H29.6L26.8 23Z', C.holzH), T('M26.8 23L29.6 20.8V27L26.8 29Z', C.holzD),
    N('M4 24.6H12Q14.3 26.4 17 24.6H24M8 27.2H10M18 27H23', C.holzD, .95),
    N('M4 22.8H26', C.goldH, .8),
    S('M8.2 21.7V15.8M5.6 15.5H10.8', C.eisenH, 2.2), N('M5.7 15.1H10.5', C.weiss, .85)) + ic(
    S('M27 17.6L16 7.2', C.holz, 4.3), N('M27.8 17.2L16.6 6.7', C.holzH, 1.4),
    N('M23 17L26 14M24.5 18.4L27.4 15.6', C.holzD, 1),
    F('M8 9.8L11 6.8L12.8 7L17 2.2L21.8 2L22 6.3L17 11L17.3 12.6L14.4 15.2Z', C.eisen),
    T('M8 9.8L11 6.8L12.8 7L17 2.2L21.8 2L16 7.8L13.4 8.4L10.7 12Z', C.eisenH),
    N('M9 10L14.6 14.7M17.5 2.6L21.5 6.6', C.eisenD, 1.2), T(K(15.7, 8.6, 1.7), C.eisenD)),
  undo: ic(
    F('M2.4 11L14.4 3L13 8.8H20C32 8.8 32.8 27.8 20 27.8H10.6L13 25.3L10.6 23H20C26 23 26 13 20 13H13L14.4 19Z', C.perg),
    T('M2.4 11L14.4 3L13 8.8H20Q27 8.8 29 15Q26 10.8 20 11Z', C.weiss),
    T('M11 27.8L13 25.3H21Q27 24.6 29 18Q28.6 27.4 20 27.8ZM2.4 11L11 14L14.4 19Z', C.pergD)),
  rotate: kreispfeil(C.perg, C.weiss, C.pergD),
  restart: kreispfeil(C.gold, C.goldH, C.goldD),
  cancel: andreaskreuz(C.rot, C.rotH, C.rotD),
  confirm: ic(
    F('M2.4 16.4L6.4 12.6L12 20Q20 9 27.8 4L29.6 7Q20 16 13.4 28H11.4Z', '#7da241'),
    T('M2.4 16.4L6.4 12.6L12 20Q20 9 27.8 4Q21 11 12.2 24L5.3 15.8Z', '#c4df84'),
    N('M14.4 24.2Q19 16.4 28 7', C.gruenD, .95)),
  power: ic(
    S('M5 27L18.4 10.8', C.holz, 4.5), N('M4.4 26.8L17.8 10.6', C.holzH, 1.5),
    N('M5.2 23.7L8.7 26.6M6.7 22L10 24.6', C.holzD, 1.1),
    F('M9.7 8.7L15.3 2L19 4.5L19 6L26.4 10.6L28 16.6L21.3 17.2L14.2 11L12.8 11.6Z', C.eisen),
    T('M9.7 8.7L15.3 2L19 4.5L19 6L26.4 10.6L28 16.6L24 12.6L17 8L15 5.4L11 10Z', C.eisenH),
    N('M12.8 11.6L18.8 4.5M22 16.6L26.2 11.4', C.eisenD, 1.1), T(K(18.9, 10.3, 1.6), C.eisenD)) + ic(
    F(K(23.6, 23.7, 6.4), '#759b3e'), N('M20.2 23.6L22.8 26L27 21.5', C.weiss, 2)),
  powerOff: ic(F('M20.4 3.4C12.4 3 4.4 8.4 4.4 16.8C4.4 24.4 10.6 29 17 29C21.4 29 25 27 27.2 23.8C18.4 25.4 12.6 19.4 13.6 12C14.2 8 16.6 5 20.4 3.4Z', C.goldH), T('M27.2 23.8C25 27 21.4 29 17 29C13.4 29 9.8 27.6 7.4 25C14 28 21.4 27.4 27.2 23.8Z', C.gold)) + ic(S('M19.4 9.4H25.4L19.4 16.4H25.4', C.weiss, 2)),
  prio: ic(...sparren(), ...sparren('translate(0 12)')),
  // Tempo
  pause: ic(...stab(7), ...stab(19)),
  speed1: ic(...stab(5), ...zeit(15, 13, 5)),
  speed2: ic(...zeit(8, 18, 4)),
  speed3: ic(...zeit(3, 12, 5), ...zeit(17, 12, 5)),
  speed4: ic(...[2, 12, 22].flatMap(x => zeit(x, 8, 6, true))),
  // Bedienung
  settings: ic(...zahn(16, 16, 13.4, C.eisen, C.eisenH)),
  sound: put(ic(...horn), 1, 4.6, .8) + ic(S('M26 10.4C27.4 13.4 27.4 17.6 26 21', C.perg, 1.9), S('M29.4 7.6C31 12.6 31 19 29.4 24', C.perg, 1.9)),
  soundOff: put(ic(...horn), 1, 2, .8) + ic(S('M19.4 19.4L28 28M28 19.4L19.4 28', C.rot, 3)),
  music: ic(S('M19.4 13L26 5.4', C.holzD, 3.4), S('M23.6 2.8L28.8 7.6M22.6 6L26 9.2', C.perg, 1.4), F('M20.4 12.6C23.4 16.4 22.4 23.4 18 27C13.4 30.6 6.4 29.6 4 25.4C1.4 21 3.4 14.4 8.4 11.6C12.6 9.4 17.6 9.4 20.4 12.6Z', '#c47f3c'), T('M20.4 12.6C17.6 9.4 12.6 9.4 8.4 11.6C3.4 14.4 1.4 21 4 25.4C5 14.6 13.4 11.6 20.4 12.6Z', '#edb26c'), T(K(12.6, 19.6, 3.1), INK), N('M7.6 25.6L24 7.6M6 24L22.6 6.4', C.perg, .9), S('M5.4 21.6L10 26.4', C.holzD, 1.6)),
  voice: ic(F('M3 6Q16 3 29 6V22Q22 21 15 22L8 29V23H3Z', C.perg), T('M4 6Q16 4 28 6V20H4Z', C.weiss), N('M7 10H9M7 15H9', C.rot, 2.6), N('M13 10H24M13 15H20', C.tinte, 1.6)),
  sfx: ic(S('M16 5.4V3', C.gold, 2.6), F('M16 4.6C22.4 4.6 24 10 24.4 15.4C24.8 19.6 26 21.6 28 23.4H4C6 21.6 7.2 19.6 7.6 15.4C8 10 9.6 4.6 16 4.6Z', C.gold), T('M16 4.6C9.6 4.6 8 10 7.6 15.4C7.2 19.6 6 21.6 4 23.4H10.4C12 18 11 10 16 4.6Z', C.goldH), F('M12.4 24.6H19.6C19.4 27.4 18 28.8 16 28.8S12.6 27.4 12.4 24.6Z', C.eisen)),
  amb: FIG.amb,
  menu: ic(...[6, 14, 22].flatMap(y => [F(R(3, y, 26, 4.6, 1), C.perg), T(R(4, y, 23, 1.7), C.weiss), T(K(6, y + 2.3, 1.3), C.rot), N('M10 '+(y+2.6)+'h14', C.pergD, .85)])),
  close: andreaskreuz(C.perg, C.weiss, C.pergD),
  save: ic(...truhe()) + ic(F('M13 2H19V6.6H23L16 13.4L9 6.6H13Z', C.gold), T('M13 2H16V13.4L9 6.6H13Z', C.goldH)),
  load: ic(...truhe(1)) + ic(F('M13 14H19V8.8H23L16 2L9 8.8H13Z', C.gold), T('M13 14H16V2L9 8.8H13Z', C.goldH)),
  quit: ic(
    F('M2.8 29.8V12Q3 5.4 12 1.8Q21 5.4 21.2 12V29.8Z', C.stein),
    T('M2.8 29.8V12Q3 5.4 12 1.8Q6 7 6 13V29.8Z', C.steinH),
    F('M7 29.8V12Q7 8.4 12 6.8Q17 8.4 17 12V29.8Z', C.tinte),
    T('M7 29.8L8 13L12 9V26Z', C.holz),
    N('M3.3 13H7M3.3 19H7M3.3 24H7M5.8 6.3L8.2 9M12 2V6.8M18 6L15.6 8.7M18 26H21', C.steinD, .9),
    T('M7 29.8L12 26H17V29.8Z', C.pergD)) + ic(
    F('M10 13.6H20L19 8.4L30 16.6L19 24.8L20 19.6H10Z', C.gold),
    T('M10 13.6H20L19 8.4L30 16.6H10Z', C.goldH), N('M12 15H21', C.weiss, 1.1)),
  help: ic(...blatt) + ic(S('M12.4 12.4C12.4 9.4 14.4 8.4 16.6 8.4S21 9.8 21 12.2C21 15.4 16.8 15.2 16.8 19', C.rot, 2.8), F(K(16.8, 24, 1.8), C.rot)),
  info: ic(F(K(16, 16, 13.8), C.goldH), F(K(16, 16, 12), C.blau), N('M6 15Q6.5 9 12 7M7.5 21L8.6 22.8', C.blauH, 1.2), T('M11.5 14L18.6 12.5L17.4 22.1L21 22.8L20 25H11L11.8 23L13.7 22L14.2 15.8H11.5Z', C.weiss), T('M16 6.4L19.1 9L16.4 11.6L13.4 9Z', C.weiss)),
  search: ic(...lupe(0)),
  zoomIn: ic(...lupe(1)),
  zoomOut: ic(...lupe(-1)),
  camera: auge(true),
  map: ic(
    F('M2.4 6.4L11.2 2.8L20.8 6.4L29.6 2.8V25.6L20.8 29.2L11.2 25.6L2.4 29.2Z', C.perg),
    T('M11.2 2.8L20.8 6.4V29.2L11.2 25.6Z', C.pergD),
    T('M2.4 6.4L11.2 2.8V5L2.4 8.6ZM20.8 6.4L29.6 2.8V5L20.8 8.6Z', C.weiss),
    T('M2.4 22L7 18L11.2 20.2L15.3 27L11.2 25.6L2.4 29.2ZM20.8 11L26 7L29.6 9V15L24 13Z', C.gruenH),
    N('M3 12Q5.8 9.8 9 13Q13 17 16.4 15.6Q19 15 21.6 17L29 15.2', C.blau, 2.4),
    N('M3 11.6Q6 10 9 12.6M16 15L19 15', '#bdd6e8', .75),
    T('M10 10L14.6 6L17.8 11.6Z', C.holzD), T('M10 10L14.6 6L13.7 10.6Z', C.steinH),
    N('M11.2 3.4V25.4M20.8 6.8V28.4', C.pergDD, .8),
    N('M22.6 20L27 24.2M27 19.5L22.6 24.8', C.rot, 2.3)),
  compass: ic(
    F(K(16, 16, 14), C.gold), T(K(16, 16, 11.4), C.perg),
    N('M3.4 16Q4 5 15.8 3.4M24.9 7L27 10', C.goldH, 1.6),
    N(K(16, 16, 11.4), C.holzD, .8),
    T('M8 8L16 13L24 8L19 16L24 24L16 19L8 24L13 16Z', C.holzH),
    F('M4.6 16L16 13L27.4 16L16 19Z', C.blau),
    T('M4.6 16L16 13L27.4 16Z', C.blauH),
    F('M16 3.2L20 16H12Z', C.rot), T('M16 3.2L12 16H16Z', C.rotH),
    F('M16 28.8L20 16H12Z', C.eisenD), T('M16 28.8L12 16H16Z', C.eisenH),
    F(K(16, 16, 2.2), C.gold), T(K(15.4, 15.3, 1), C.weiss)),
  left: winkel(0), up: winkel(90), right: winkel(180), down: winkel(270),
  plus: ic(
    F('M12.8 4.6H19.2V12.8H27.4V19.2H19.2V27.4H12.8V19.2H4.6V12.8H12.8Z', C.perg),
    T('M12.8 4.6H19.2L17.6 6.4H14.6V14.6H6.4L4.6 12.8H12.8ZM12.8 19.2L14.6 17.4V25.6L12.8 27.4Z', C.weiss),
    T('M19.2 4.6V12.8L17.6 14.6V6.4ZM27.4 12.8V19.2H19.2V27.4H12.8L14.6 25.6H17.6V17.4H25.6ZM4.6 19.2L6.4 17.4H14.6L12.8 19.2Z', C.pergD)),
  minus: ic(
    F('M4.6 12.8H27.4V19.2H4.6Z', C.perg),
    T('M4.6 12.8H27.4L25.6 14.6H6.4Z', C.weiss), T('M4.6 19.2L6.4 17.4H25.6L27.4 12.8V19.2Z', C.pergD)),
  lock: schloss(false),
  unlock: schloss(true),
  star: ic(
    F('M16 2.2L20 11.6L30 12.4L22.4 19L24.6 28.8L16 23.6L7.4 28.8L9.6 19L2 12.4L12 11.6Z', C.gold),
    T('M16 16.8L16 2.2L12 11.6ZM16 16.8L20 11.6L30 12.4ZM16 16.8L2 12.4L9.6 19ZM16 16.8L16 23.6L7.4 28.8Z', C.goldH),
    T('M16 16.8L22.4 19L24.6 28.8ZM16 16.8L9.6 19L7.4 28.8Z', C.goldD),
    N('M15 7.6L13.5 11.7M19.6 12.5L23.2 12.8', C.weiss, 1.15)),
  edit: ic(F('M4 28.4C8 24 10.4 22 13 21.4C20.4 20.6 27.4 13 28.6 3.4C19 5 12 9.6 10.4 17.4C9.8 20.4 7.4 23.6 4 28.4Z', C.weiss), T('M4 28.4C8 24 10.4 22 13 21.4C20.4 20.6 27.4 13 28.6 3.4C24 12 17 17.4 10.6 20.4C9.4 22.6 7 25 4 28.4Z', C.pergD), N('M4 28.4C10 20 17 11.6 26 5.6', C.pergDD, 1.2), S('M3 29.4L5 27', INK, 1)),
  trash: ic(
    F('M5 10.6L7.6 29Q16 31 24.4 29L27 10.6Z', C.holz),
    T('M5 10.6L7.6 29L12 29.7L10.6 12Z', C.holzH), T('M21 12L19.6 29.7L24.4 29L27 10.6Z', C.holzD),
    N('M10.6 12L12 29M16 14V29.4M21 13L20 29', C.holzD, 1),
    F('M5 14Q16 17 27 14L26.5 17Q16 20 5.5 17ZM6.5 24Q16 26 25.5 24L25 27Q16 29 7 27Z', C.eisen),
    N('M6.5 15L13 16M8 25.4L13.4 26', C.eisenH, 1.2),
    F(E(16, 10.4, 11.6, 3.7), C.holzH), T(E(16, 10.6, 9.7, 2.4), C.tinte),
    F('M7.6 11L6.4 4.6L13.6 2L17 10.8L14 12ZM15 12L18 5L25 2.6L23.6 11Z', C.perg),
    T('M7.6 11L6.4 4.6L13.6 2L11.4 6.7L8.7 7.8L11 11.5ZM15 12L18 5L25 2.6L22 7Z', C.weiss),
    N('M12 7L13 9.5M19 8.6L22.6 6.5', C.pergDD, 1)),
  list: ic(...blatt, N('M14.4 11.4H22.6M14.4 16.8H22.6M14.4 22.2H22.6', C.tinte, 1.8), N('M10.6 11.4H10.7M10.6 16.8H10.7M10.6 22.2H10.7', C.rot, 2.8)),
  chart: ic(...[ [3, 18, C.blau, C.blauH], [13, 11, C.gold, C.goldH], [23, 4, C.rot, C.rotH] ].flatMap(([x, y, f, h]) => [
    F(`M${x} 28V${y}l7-1V28Z`, f), T(`M${x} 28V${y}l7-1v2l-5 1V28Z`, h),
    N(`M${x+1} ${y+1}l4-.6`, C.weiss, .9)]),
    S('M2.4 28.8H30', C.pergD, 1.7), N('M4 28.5H27', C.weiss, .8)),
  goal: ic(...blatt, N('M11 10H22M11 14.6H22M11 19.2H16', C.pergDD, 1.7)) + ic(F('M19.4 25.4L17.6 31L21.4 29.6L22.6 26ZM25.4 25.4L27.4 31L23.6 29.6Z', C.rotD), F(K(22.4, 22.6, 5), C.rot), T(K(21, 21.2, 2), C.rotH), N('M20.2 22.8L21.8 24.4L24.8 20.8', C.goldH, 1.5)),
  eye: auge(),
  mouse: ic(
    F('M16 2.3C23.8 2.3 26.4 7.5 26.4 14V18.5C26.4 25.8 22.6 29.7 16 29.7S5.6 25.8 5.6 18.5V14C5.6 7.5 8.2 2.3 16 2.3Z', C.perg),
    T('M5.6 13.8Q5.6 2.3 16 2.3V14.8Z', C.gold),
    T('M23.7 6.2C28 14 29 30 16 29.7Q10 29.7 7.6 25.4C20.8 31 25.4 20 23.7 6.2Z', C.pergD),
    N('M7.4 16.8Q7 22.6 10.4 25.2M17.8 4.4Q21.7 5 22.5 8.4', C.weiss, 1.1),
    N('M7.7 11Q8.4 5.6 13.4 4.3', C.goldH, 1.6),
    N('M6 13.4Q16 15.5 26 13.4M16 2.6V14', C.tinte, 1.5),
    F(R(13.7, 6, 4.6, 5.9, 1.9), C.eisenD), N('M15 7.8V10', C.eisenH, 1.3)),
  trackpad: ic(
    F(R(2, 4.6, 28, 22.8, 2.6), C.eisenD), F(R(3.2, 5.8, 25.6, 19.8, 2), C.eisenH),
    T('M4 21H28V25.6H4Z', C.eisen), N('M3.6 21H28.4M16 21V25.4', C.eisenD, 1.3),
    N('M5 13V8H9M5 22.5H13M18 22.5H27', C.weiss, .9),
    F('M9 17V11C9 8.3 13.6 8.3 13.6 11V17Q11.4 20 9 17ZM17 16V9C17 6.3 21.6 6.3 21.6 9V16Q19.4 19 17 16Z', C.haut),
    N('M10.4 11V14M18.4 9V12', C.hautH, 1.4)),
  key: ic(
    F('M4.6 7L27.4 7.2L30 24.2Q30.4 27.2 27.4 27.2H4.6Q1.6 27.2 2 24.2Z', C.pergDD),
    T('M5 20L27 20L29.2 25.6H3Z', C.pergD), N('M4.4 24.7L6.7 21M25.3 21L27.8 24.7', C.pergDD, .9),
    F(R(4.4, 4.4, 23.2, 17.4, 2.8), C.perg), T(R(5.2, 5.1, 21, 15, 2.4), C.weiss),
    N('M10.6 17.8L15.4 8.2H16.6L21.4 17.8M12.4 14.6H19.6', C.tinte, 2.2),
    N('M9 18H12.4M19.6 18H23', C.tinte, 1.4)),
  fullscreen: ic(...[0, 90, 180, 270].flatMap(a => {
    const tr = `rotate(${a} 16 16)`;
    return [F('M3 3H13L11.6 7H7V11.6L3 13Z', C.perg, tr),
      T('M3 3H13L12 4.6H4.6V12L3 13Z', C.weiss, 1, tr), T('M5.5 5.5L7 7V11.6L5.5 12.1Z', C.pergD, 1, tr)];
  })),
  dice: ic(
    F('M14.4 2.7Q16 1.8 17.6 2.7L27.4 7.8Q29 8.7 29 10.4V21.3Q29 22.8 27.3 23.8L17.6 29.3Q16 30.2 14.4 29.3L4.7 23.8Q3 22.8 3 21.3V10.4Q3 8.7 4.6 7.8Z', C.perg),
    T('M14.4 2.7Q16 1.8 17.6 2.7L27.4 7.8Q29 8.7 28 9.4L16 15.8L4 9.4Q3 8.7 4.6 7.8Z', C.weiss),
    T('M29 9.4V21.3Q29 22.8 27.3 23.8L17.6 29.3L16 29.7V15.8Z', C.pergD),
    N('M4.4 10L16 16L27.6 10M16 16V28', C.pergDD, .8),
    F(E(16, 9, 3.2, 1.9), C.rot), T(E(15.6, 8.5, 1.6, .7), C.rotH),
    T(E(7.5, 15, 1.7, 2.3), C.tinte), T(E(11.6, 22.8, 1.7, 2.3), C.tinte),
    T(E(20, 17.2, 1.4, 1.9), C.tinte), T(E(24.8, 20.8, 1.4, 1.9), C.tinte),
    T(E(20, 23.5, 1.4, 1.9), C.tinte), T(E(24.8, 14.5, 1.4, 1.9), C.tinte)),
  time: ic(F('M7 3H25V6.6H7Z', C.holz), T('M7 3H25V4.6H7Z', C.holzH), F('M7 25.4H25V29H7Z', C.holz), T('M7 25.4H25V26.8H7Z', C.holzH), F('M9.4 6.6H22.6C22.6 12 18.6 13.4 17.6 16C18.6 18.6 22.6 20 22.6 25.4H9.4C9.4 20 13.4 18.6 14.4 16C13.4 13.4 9.4 12 9.4 6.6Z', '#d5e6ec'), T('M11.4 9.6H20.6C19.6 12 17 13 16 15.4C15 13 12.4 12 11.4 9.6ZM11 25.4C11.6 22.4 14.4 21.8 16 19.6C17.6 21.8 20.4 22.4 21 25.4Z', '#e0a43c'), N('M16 15.4V20', '#e0a43c', 1.1)),
  trendUp: trend('#7ca440', '#c4df84', C.gruenD),
  trendDown: turn(180, trend(C.rot, C.rotH, C.rotD)),
};
