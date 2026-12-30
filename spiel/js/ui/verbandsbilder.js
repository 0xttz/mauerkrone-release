// Kleine Wappenschilde für die Befehle. Die goldenen Kanten trennen die
// Glieder auch bei 16 px. Breite und Richtung der Pfeile bleiben ablesbar.
import { F, S, T, N, K, ic, put, turn } from './art/pinsel.js';
import { C } from './art/siegel.js';

const schild = (grund, hell, tief) => ic(
  F('M-3.1-3.4Q0-2.8 3.1-3.4V-.2Q3.1 2.4 0 3.9Q-3.1 2.4-3.1-.2Z', grund),
  T('M0-3.1V3.9Q2.9 2.5 3.1 0V-3.4Z', tief),
  T('M-2.8-2.9L-.8-2.5-2.3 1Q-2.9 0-2.8-2.9Z', hell),
  N('M-2.8-2.9Q0-2.3 2.8-2.9M-2.8-1.6Q-3 1.8-.1 3.3', C.goldH, .75),
  T(K(0, -.4, .75), C.goldH),
);
const blau = schild(C.blau, C.blauH, C.blauD), rot = schild(C.rot, C.rotH, C.rotD);
const reihe = (x, y, bild = blau, k = 1) => y.map(v => x.map(u => put(bild, u, v, k)).join('')).join('');
const glied = y => reihe([6.5, 16, 25.5], [y]);
const marsch = ic(
  F('M16 2.9L25 13 19.5 11.6 20 19Q16 18 12 19L12.5 11.6 7 13Z', C.perg),
  T('M16 3V18.5L12 19 12.5 11.6 7 13Z', C.weiss),
  N('M18.8 17.8L18.6 10.1 22.1 11', C.pergDD, .95),
);
const sturm = ic(
  F('M16 1.8L27.4 14 21 12.7 21.3 19.7 16 17.8 10.7 19.7 11 12.7 4.6 14Z', C.rot),
  T('M16 2V17.8L21.3 19.7 21 12.7 27.4 14 19 10.3Z', C.rotD),
  T('M16 3.6L7.7 12.2 12.5 10 12.3 17.2 14 15.6Z', C.rotH),
  N('M8.8 10.6L15.5 3.4M12.4 12.7V16.3', C.goldH, .95),
);
const keil = ic(F('M-2.4 5.6L2.3 0-2.4-5.6-1.6 0Z', C.gold), T('M-2.4-5.6L2.3 0H-1.6Z', C.goldH));
const pfeil = ic(
  S('M4 0H24', C.holzH, 2),
  F('M21.5-3.8L30 0 21.5 3.8 22.7 0Z', C.eisen), T('M21.5-3.8L30 0H22.7Z', C.weiss),
  F('M2-3.1H7L10.6 0 7 3.1H2L4.1 0Z', C.rot), T('M2-3.1H7L10.6 0H4Z', C.rotH),
  N('M4 0H20', C.goldH, .84),
);
const bogen = ic(
  S('M8.5 3L7.5 16 8.5 29', C.perg, 1.15),
  S('M8 3C10 3 10.7 3.2 12 4.4C15 7.4 22.4 6.4 23.8 16C22.4 25.6 15 24.6 12 27.6Q10 29.4 8 29', C.holz, 3.15),
  N('M8 2.5Q10 2.2 11.9 3.9C15.3 7 22.5 5.9 24.3 15', C.goldH, 1.14),
  N('M10 28C13.6 24.2 21.6 25.4 23 16', C.holzD, 1.2),
  S('M23.3 13Q24 16 23.3 19', C.gold, 3.3), N('M22.2 14L24.8 15M22.2 16.3L24.6 17.3', C.holzD, .75),
);
const schneller = ic(
  F('M-.5-9.8L8 0-.5 9.8-.5 4 2.4 0-.5-4Z', C.gold),
  T('M-.5-9.8L8 0H2.4L-.5-4Z', C.goldH), N('M.6 6.3L5.7 .3', C.goldD, .85),
);
export const WIMPEL = ic(
  S('M6.7 5V29.3', C.holz, 2.8), N('M6.1 5V29', C.holzH, .9),
  F('M8 6C15 1 19 9 29 5L24 12 29 18C18 22 17 14 8 19Z', C.rot),
  T('M15.5 4.9C18.5 5.6 20.1 6.9 25 6.2C18 8.8 17.8 14.2 24.6 18.8L20.2 18.3Q13 14.1 15.5 4.9Z', C.rotD),
  T('M9.6 6.1Q13.7 4 15 5L13.5 16.6Q12 16.3 9.6 17.2Z', C.rotH),
  N('M8.3 7.4C15 2.5 19.1 10.5 27 6.8M8.3 17.5C17 12.8 21.8 21.4 27.2 17.2', C.goldH, .95),
  F(K(6.7, 4.2, 2.4), C.gold), T(K(5.9, 3.4, 1.1), C.weiss),
);
export const MARSCHORDNUNG = reihe([7, 16, 25], [5.7, 14.8]) + put(turn(180, marsch), 6.4, 12.5, .6);

export const VERBANDSBILDER = {
  'vb:zurueck': glied(6.7) + turn(180, marsch),
  'vb:vor': marsch + glied(25.3),
  'vb:sturm': sturm + glied(25.3),
  'vb:front': reihe([5.4, 12.5, 19.5, 26.6], [8.8], blau, .92) + ic(
    F('M2 23L10 17.5 9 21.5H23L22 17.5 30 23 22 28.5 23 24.5H9L10 28.5Z', C.gold),
    T('M2 23L10 17.5 9 21.5H23L22 17.5 30 23Z', C.goldH),
  ),
  'vb:breiter': reihe([9.7, 16, 22.3], [16], blau, .86) + put(keil, 27.9, 16) + turn(180, put(keil, 27.9, 16)),
  'vb:tiefer': reihe([11.5, 20.5], [6.2, 15.7, 25.2]),
  'vb:reihe0': reihe([6.2, 16, 25.8], [7, 24.3]),
  'vb:reihe1': reihe([6, 12.7, 19.3, 26], [11.4, 19.4], blau, .9),
  'vb:feuer0': bogen + ic(S('M4.6 27.3L27.2 4.7', C.rot, 3.6), N('M4 26.8L26.7 4', C.rotH, .9)),
  'vb:feuer1': bogen + put(pfeil, 0, 16),
  'vb:feuer2': [6, 16, 26].map(y => put(pfeil, 0, y)).join(''),
  'vb:verf': put(blau, 6.6, 16, 1.28) + put(schneller, 12.2, 16) + put(schneller, 21.8, 16),
  'vb:bilden': WIMPEL,
  'vb:teilen': reihe([6.8], [10.5, 21]) + reihe([25.2], [10.5, 21], rot) + ic(
    F('M16 3Q19 16 16 29Q13 16 16 3Z', C.perg), N('M15.8 7Q14.6 16 15.8 24', C.weiss, 1.1),
  ),
  'vb:vereinen': reihe([12.5], [10.5, 21]) + reihe([19.5], [10.5, 21], rot) + put(keil, 4.3, 16) + turn(180, put(keil, 4.3, 16)),
};
