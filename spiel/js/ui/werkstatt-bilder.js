// Zeichen der Kartenwerkstatt. Feder und Schabmesser dienen auch als
// Mauszeiger und setzen mit ihrer Spitze links unten bei 2,29 an.
import { F, S, T, N, K, ic, put } from './art/pinsel.js';
import { C } from './art/siegel.js';
import { ZIERBILDER } from './werkstatt-zier.js';

const messer = ic(
  F('M2.1 29.3Q4 14 15.8 12.9L19 16.4Q16.4 27.5 2.1 29.3Z', C.eisen),
  T('M2.1 29.3Q4 14 15.8 12.9L16.9 14.6Q7 19 2.1 29.3Z', C.eisenH),
  T('M2.1 29.3Q13 24 17.4 15L19 16.4Q16.4 27.5 2.1 29.3Z', C.eisenD),
  N('M4 26.4Q7.8 18 13.4 16.2', C.weiss, 1),
  F('M14.2 13.7L24.4 3.4Q27.2 1.1 29 5Q30 7 28 8.5L18.6 17.9Z', C.holz),
  T('M16 14L25 4Q27 3 28.5 5L18 15Z', C.holzH),
  F('M13.5 13.9L16 11.4 21 16.2 18.5 18.6Z', C.gold), N('M15 13.6L18.5 17', C.goldH, 1.2),
  T(K(25.9, 6.1, 1.15), C.goldH),
);
const scholle = ic(
  F('M2.5 24Q7 21 15 21.8T29.6 23.6V29H2.5Z', C.holzD),
  T('M2.5 24Q7 21 15 21.8T29.6 23.6V25L22 24.7 14 25.3 7 24.2 2.5 25Z', C.holzH),
  N('M5 26H8M10 27H13M17.5 26L20 25.6M23 27L27 26', C.holzH, .85),
);
const nadeln = (f, licht, tief) => ic(
  F('M14.5 23H17.5L18 29.5H14Z', C.holzD), N('M15 25.5V29', C.holzH, 1.15),
  F('M16 2L22 11 19 10.4 24.5 17.8 21.7 17.3 27 24.6Q17 27 5 24.6L10 17.5 7.3 18 13 10.3 9.7 11Z', f),
  T('M16 2V24L5 24.6 11 21 9 21.6 13 16 7.3 18 13 10.3 9.7 11Z', licht),
  T('M16 5L16 24 26.8 24.5 19 18.5 24.4 17.8 17.3 11 22 11Z', tief),
  N('M10 11L16 8 21.5 11M8 17.6L16 14 24 17.5M10 22L16 18 22 22', tief, 1.15),
  N('M7 23L13.5 18M10.8 14L14.7 11M13.8 7L15.3 4.5', C.goldH, .83),
);
const laub = (f, licht, tief, birke = false) => ic(
  F('M14.1 18L18 17 18.5 29.3H13.4Z', birke ? C.weiss : C.holz),
  N(birke ? 'M14 24H16M17 26H18.3M14 28H15.2' : 'M15.2 22V28', birke ? C.eisenD : C.holzH, 1.12),
  F('M8 9Q7.7 5 12 5Q15 0 20 4Q25 3.8 24.2 9Q30 13 26 17Q26 23 19.5 22Q14 26 10.5 22Q4 22 5.7 16Q2.3 11 8 9Z', f),
  T('M8 9Q7.7 5 12 5Q15 0 20 4Q14 3 14 9Q8 10 9 15Q6 16 7.7 20Q5.4 19 5.7 16Q2.3 11 8 9Z', licht),
  T('M24 7Q28 12 26 17Q25 23 19.5 22Q14 26 10.5 22Q14 22 15.2 19Q20.2 22 20 17Q24 17.2 24 13Z', tief),
  N('M16 22V16L12 12M16 18L21 12M16 16L17 10', tief, 1.14),
  N('M7 12Q8 9.5 11 9M12.2 7Q13 4.2 16.4 4.7M9.3 15.5Q11 15 12 17M19 11Q18 7 22.1 8', licht, 1.6),
);
const spruce = nadeln('#4c7151', '#93ac66', '#283f31');
const beech = laub('#75843c', '#afbd69', '#455827');
const zelt = (grund, hell, tief) => ic(
  S('M10 4V10', C.holzH, 1.3),
  F('M2 28L10 8 18 28Z', grund),
  T('M10 8L2 28H6Z', hell), T('M10 8L18 28H14Z', tief),
  T('M10 15L13 28H7Z', C.tinte), N('M3 25L7.8 24M12 24L16.4 25', C.goldH, 1.1),
);
const haus = (f, tief) => ic(
  F('M3 17H15V28H3Z', C.perg), T('M11 17H15V28H11Z', C.pergD),
  F('M2 18L9 8.2 16 18Z', f), T('M9 8.2L16 18H11.4Z', tief),
  T('M7 28V23Q9 20 11 23V28Z', C.holzD),
  N('M5.2 20.7V22M13 20.7V22', C.holzD, 1.2), N('M4.2 16.5L8.7 10.6', C.goldH, 1),
);

export const BILD = {
  ...ZIERBILDER,
  kiel: ic(
    F('M2.1 29.3L6.5 22Q10 7.1 29.5 2.4Q29 9.6 24.6 13L20 14.2 23 15Q17.3 23 9.2 25Z', C.perg),
    T('M6.5 22Q10 7.1 29.5 2.4Q15 10.5 6.5 24Z', C.weiss),
    T('M9.2 25Q15 20.7 16 17.8L23 15Q17.3 23 9.2 25Z', C.pergD),
    N('M5 26Q15 12 27.2 4.6M12 17L13 12M16 13L17 9M13.5 17L18 16M10.5 21L15 20.2M21 11L25 9.7', C.pergDD, 1),
    T('M2.1 29.3L6.5 22 9.2 25Z', C.tinte),
  ),
  messer,
  weg: ic(
    F('M2 23Q12 21 26 24L28 29Q15 28 4 30Z', C.perg), T('M2 23Q12 21 26 24L26.7 26Q12 24 2.5 25Z', C.weiss),
    N('M14 26H24', C.rot, 1.2), N('M5 27L8 26M11 27H12', C.holz, .9),
  ) + put(messer, 4, .4, .86),
  hill: ic(
    F('M2 27C8 24 7.3 8.2 16.4 8.2S24.2 24 30 27Q16 28.7 2 27Z', C.gruen),
    T('M2 27C8 24 7.3 8.2 16.4 8.2Q11.4 12 11 21L8.5 27Z', C.gruenH),
    T('M18.5 8.4Q23.8 11 25 19L30 27 21.8 26Q23 19 18.5 8.4Z', C.gruenD),
    N('M9 20Q13.7 9 21.5 17M8 24Q17 15 24 23M15 12L17 11.8', C.gruenD, .95),
    N('M11.5 12.4Q14 9.3 17.4 9.3M10.7 21.6L13.7 20', C.goldH, 1.15),
  ),
  pit: ic(
    F('M2 11H9Q16 33 23 11H30V28.5H2Z', C.holz),
    T('M8.2 12Q15 33 24 12Q21.2 27 15.5 26Q9.7 25 8.2 12Z', C.holzD),
    F('M2 9H9L10.4 13H2ZM23 9H30V13H21.6Z', C.gruen),
    N('M3 10H8M24 10H29M3 17H7M5 21L8 22M24 24L29 21M25 17H29', C.goldH, 1.15),
    N('M4 24L9 25.6M24 26L28 25', C.holzD, .91),
  ),
  plateau: ic(
    F('M2 28L6 12H26L30 28Z', C.stein), T('M2 28L6 12H12L9 28Z', C.steinH), T('M20 12H26L30 28H22Z', C.steinD),
    N('M7 17L5 24M12 19L11 25M17 16L19 21 18 26M21 17L24 25M26 20L27 25', C.holzD, 1),
    F('M4.6 12.5Q5 8.4 16 8.4T27.4 12.5Q24 17.5 8 15.2Z', C.gruen), N('M6 12Q10 8.5 21 10', C.gruenH, 1.5),
  ),
  flat: ic(
    F('M2 24H30V28.6H2Z', C.gruen), N('M3 25H29', C.gruenH, 1.5),
    S('M5 24L16 3.6 27 24M10 16H22', C.holz, 3.1),
    N('M4.4 23.6L15.6 3.3M10 15.1H22', C.holzH, 1.2),
    S('M16 5V15', C.weiss, 1.1), F('M16 13L19 17 16 21.6 13 17Z', C.eisen),
    T('M16 13L13 17 16 21.6Z', C.eisenH), F(K(16, 5, 1.8), C.gold),
  ),
  ridge: ic(
    F('M2 27.8L9 9 13.6 17 20 3.1 30 27.8Z', C.stein),
    T('M2 27.8L9 9 10 20 7 27ZM20 3.1L21 14 16.5 27.4 11 27.6Z', C.steinH),
    T('M9 9L13.6 17 11.5 27.5 10 20ZM20 3.1L30 27.8H24.5L21 14Z', C.steinD),
    T('M16.4 11L20 3.1 23.3 11.7 20 9.7 18.4 12.7Z', C.weiss),
    N('M22.4 15.7L24.4 21M23 22L24.5 25M9.6 19L8 22M14 21L17.4 14', C.holzD, .9),
  ),
  river: ic(
    F('M12 2H21C19.5 8 25 11 25 16S16 23 16.5 30H4.4C4 21.7 14 21 14 15.5S9 8.5 12 2Z', C.blau),
    T('M12 2H15C13.5 9 19 12 18.5 16S7.5 23 8.5 30H4.4C4 21.7 14 21 14 15.5S9 8.5 12 2Z', C.blauH),
    N('M12.5 4Q11 7.4 15.4 13M14 20Q7 25 6.7 28M19 11Q22 15 20 17.8M12 26L17 21', C.weiss, 1.2),
    N('M19.2 4Q18 6 20.4 9M22 18L17.4 23', C.blauD, 1),
  ),
  lake: ic(
    F('M2 19Q3 13 9 12Q25 6 30 18Q31 27 21 26.5Q3 29 2 19Z', C.blau),
    T('M3.3 18Q5 12.7 13 12Q26 8 28 16Q21 12 16 15L12 16Q6 15.5 3.3 18Z', C.blauH),
    N('M6 18Q8 17 10 18T14 18M16 16Q18 15 20 16T25 16M10 22Q13 20 16 22T22 22', C.weiss, 1.2),
    N('M4 21Q6 26 13 25M23.5 24L28 22', C.blauD, 1.55),
  ),
  road: ic(
    F('M14 2H19C18.5 8 25.4 10 25 16S19 23 23.5 30H4.5C4 21.5 15 20 15.5 14.5S13 8 14 2Z', C.holzH),
    T('M14 2H16C15.5 8.5 19.5 9.5 19 15S7.5 21.5 8.5 30H4.5C4 21.5 15 20 15.5 14.5S13 8 14 2Z', C.pergD),
    N('M15 3C14 9 19 11 17 15S6.2 23 6.2 29M18 3Q18.4 6 20 8M23 14Q23 17 20.7 20M19 23L19.6 28', C.holzD, 1),
    N('M16 8L17 10M20.7 13.2L20 16M15 21L13 23M10.5 26L10 28', C.weiss, 1.2),
  ),
  MEADOW: scholle + ic(
    S('M16 23V9M8.5 23V16M23.5 23V16', C.gruenD, 1.7),
    F('M16 14Q9 12 9 5Q15 6 16 10Q18 4 24 3Q23 11 16 14ZM8 20Q3 20 2.4 12Q7.3 13 8 17Q9.5 12 13 11.5Q13.4 17 8 20ZM23 20Q19 19 19 13Q22 13.4 23 17Q24 13 29 12Q29 19 23 20Z', C.gruen),
    N('M11 7L15 12M17 12L22 5M4 14L7 18M24 18L27.4 14', C.gruenH, 1.4),
  ),
  GRASS: ic(
    F('M8 28Q7 16 2 10Q11 13 12.5 23Q11.4 11 16 3Q19 12 18 22Q20 11 29 8Q24 15 23 28Z', C.gruen),
    T('M8 28Q7 16 2 10Q10 16 12.5 28ZM16 3L15.5 28H13Q11.4 11 16 3ZM18 26Q22 14 28 9L21.2 26Z', C.gruenH),
    N('M16 9L16.2 22M20 26L24 17M9 22L10 26', C.gruenD, 1), N('M14 17L15 8M20 20L24 13', C.goldH, .85),
  ),
  MARSH: scholle + put(ZIERBILDER.reed, 3.2, .8, .8),
  SAND: ic(
    F('M2 27.7Q7 27 11 18Q17 6 23 19Q27 26 30 27.7Z', C.pergD),
    T('M2 27.7Q7 27 11 18Q13.5 12 18 13Q16 20 11 27.5Z', C.perg),
    N('M14 16Q17 13 19 15M8 25Q11.4 22 12 20', C.weiss, 1.1),
    T(K(20, 19, .9) + K(22.5, 23.5, .95) + K(18.5, 24, .9) + K(19, 16, .8) + K(25.5, 26, .8) + K(15, 21, .7), C.holzD),
  ),
  forest: put(spruce, -.5, 5.2, .78) + put(beech, 10.7, 9.5, .68),
  clear: put(ZIERBILDER.stump, .6, 8.9, .74) + ic(
    S('M11.5 20.2L22 4', C.holzH, 3.2), N('M10.7 20L21 4.4', C.holz, .95),
    F('M21 4Q29 4 30 12.2Q25.8 16 19 11L17.4 9Z', C.eisen),
    T('M25 5Q28.5 11 24 13Q28 14 30 12.2Q29 7 25 5Z', C.eisenH), N('M21 6.2L24 7.6', C.weiss, 1.15),
  ),
  start: ic(
    F('M4 3Q16 5.7 28 3V14.5C28 22 21.5 27 16 30C10.5 27 4 22 4 14.5Z', C.blau),
    T('M4 3Q10 4.2 16 4.2V30Q4 23.2 4 14.5Z', C.blauH),
    N('M5.5 5Q16 7 26.5 5V14.5Q26.5 22 16 28Q5.5 22 5.5 14.5Z', C.goldH, 1.1),
    F('M9 9H12V11.6H14.5V9H17.5V11.6H20V9H23V14L21 15 22 22H18V19Q16 16 14 19V22H10L11 15 9 14Z', C.weiss),
    N('M11 14H21', C.holzD, 1),
  ),
  site: ic(
    S('M23 4.2V16', C.holzH, 1.5), F('M23 4Q26 3 30 6L23 9Z', C.gold),
  ) + haus(C.rot, C.rotD) + put(haus(C.holzH, C.holzD), 14.9, 3, .92),
  camp: put(zelt(C.holzH, C.pergD, C.holzD), 15.1, 5.4, .8) + zelt(C.rot, C.rotH, C.rotD),
  gate: ic(
    F('M3 28V6H7V9H11V6H15V9H18V6H22V9H25V6H29V28H21V20Q21 15.5 16 14Q11 15.5 11 20V28Z', C.stein),
    T('M3 28V6H7V9H10V28Z', C.steinH), T('M25 6H29V28H25Z', C.steinD),
    N('M4 13H10M5 19H9M4 24H9M22 19H28M22 24H27M22 13H28M11 11H22', C.holzD, .95),
    N('M10 27V20Q10 15 16 13Q21.5 15 22 20', C.weiss, 1.25),
  ),
  spruce, beech,
  birch: laub('#99a95b', '#d2d794', '#616f33', true),
  larch: nadeln('#bd8330', '#eac966', '#82481a'),
  pine: ic(
    S('M16 28.7Q14 22 16 11M16 18L23 12M15 20L9 15', C.holz, 3.2),
    N('M15.3 28L14.5 21M15 19L10 15', C.holzH, 1),
    F('M4 14Q3 11 8 9Q10 5 13 5Q17 1 23 7Q29 7 28 14Q26 17 20 15Q15 17 11 15Q6 17 4 14Z', C.gruenD),
    T('M4 14Q3 11 8 9Q10 5 13 5Q17 1 23 7Q27 7 27.8 12Q25 10 22 12Q19 10 15 12Q9 10 4 14Z', C.gruen),
    N('M6 12Q8 10 11 10M11 8L15 6M18 5.5L21 7M22 10Q24 8 26 10', C.gruenH, 1.6),
  ),
  oak: ic(
    F('M13 29Q15 21 10 16L14 12 17 19 22 13 24 16Q17 21 19.4 29Z', C.holzD),
    N('M14.5 28Q17 21 13 18M17 21L21 17', C.holzH, 1.1),
    F('M3 15Q1 9 8 9Q9 2 16 5Q22 1 25 8Q32 10 28 17Q28 21 21 19Q18 22 13 19Q9 22 7 18Q4 19 3 15Z', C.gruen),
    T('M3 15Q1 9 8 9Q9 2 16 5Q22 1 25 8Q21 5 18 8Q12 6 10 11Q6.5 10 3 15Z', C.gruenH),
    T('M6 17Q10 18 11 14Q16 18 20 13Q26 16 29 12Q30 20 21 19Q18 22 13 19Q9 22 6 17Z', C.gruenD),
    N('M10 11Q13 7 15 11M20 11Q22 8 25 12M12 15Q16 13 17 11', C.gruenH, 1.5),
  ),
};
