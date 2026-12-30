// Fechtboden. Der Kämpfer wächst mit dem gewählten Kameraausschnitt.
import { F, S, T, N, K, ic, put, svg } from './art/pinsel.js';
import { C } from './art/siegel.js';
import { icon } from './art/icons.js';

const LEISTE = { minus: 'minus', plus: 'plus', spiel: 'speed2', halt: 'pause', kreuz: 'close', kreis: 'restart' };
// Ein Topfhelm bleibt in allen vier Ansichten als derselbe Helm zu erkennen.
const helm = ic(
  F('M-6.7-5.2Q-1.6-8.2 6.7-5.9L7.7 2.8 2.4 7.6-6.4 5.6Z', C.eisen),
  T('M1.3-5.5L2.4 7.6 7.7 2.8 6.7-5.9Z', C.eisenD),
  T('M-6.7-5.2Q-1.6-8.2 6.7-5.9L1.3-4.1Z', C.eisenH),
  N('M-5-3.8L-4.6 3.8M-2.7 1.1L-2.5 4', C.weiss, 1.1),
  N('M-2.8-1.8L1-1 6-2', C.tinte, 2.4),
  N('M1-4L2.1 6.7', C.goldH, 1.25), N('M3.9 1V3M5.5.4V2', C.tinte, .9),
);
const kaempfer = ic(
  S('M14.4 17L11.6 27.1 9.5 28M17.6 17L20.4 27.1 22.5 28', C.eisenH, 3.15),
  S('M8.2 17L10.3 11 15.6 9.2 21.3 11 22 17.8', C.eisen, 3),
  F('M11 10L16 8.6 21 10 20 14.5 21.8 20 16 21.8 10 20 12 14Z', C.blau),
  T('M11 10L15 9 14 19.8H11L12.5 14Z', C.blauH), N('M11.9 15H20.1', C.goldH, 1.8),
  F('M5 11Q10 10 14 12L13 18 9 22 5.3 17Z', C.rot),
  N('M6.4 14H12.7M9.5 11.6L9.1 20', C.goldH, 1.35),
) + put(helm, 15.7, 6, .59);
const ATEM = ic(
  S('M3 9Q7 4 12 9T23 9M5 16Q9 11 14 16T25 16M8 23Q12 18 17 23T28 23', C.blauH, 2.8),
  N('M3 8.5Q7 3.5 12 8.5T23 8.5M5 15.5Q9 10.5 14 15.5T25 15.5M8 22.5Q12 17.5 17 22.5T28 22.5', C.weiss, 1),
);
const KAMERA = {
  nah: ic(
    F('M3 28C3 20.5 7.5 17 16 17S28.6 21 29 28Z', C.blau),
    T('M4 27Q4 19 13 18L9 27Z', C.blauH), N('M9.3 18.9L16 24 22.7 18.9', C.goldH, 1.5),
    N('M21 25.8L24.1 22.5M23.6 26L25.4 24', C.blauD, 1.1),
  ) + put(helm, 15.6, 11.1, 1.21),
  halb: kaempfer,
  seite: put(kaempfer, -3, .7, .96) + ic(
    F('M17.5 6H23V3L30 8 23 13V10H17.5Z', C.gold), T('M17.5 6H23V3L30 8H17.5Z', C.goldH),
  ),
  platz: ic(
    F('M2 26L8 7H24L30 26Z', C.gruenD), T('M4 24L9 8H23L28 24Z', C.gruen),
    N('M4 24L9 8H23L28 24ZM16 8V24', C.goldH, 1.3),
    F(K(16, 16, 3.8), C.perg), T(K(15, 15, 1.5), C.weiss),
  ),
  mit: put(kaempfer, 4.8, 4.6, .7) + ic(
    S('M3.3 9V3.3H9M23 3.3H28.7V9M3.3 23V28.7H9M23 28.7H28.7V23', C.goldH, 2.7),
  ),
  atem: ATEM,
  tot: ic(S('M7 6L25 26M7 26L25 6', C.rot, 4), N('M7 5L25 25M7 25L25 5', C.rotH, 1)),
};
const winkel = ic(
  F('M4 0L16-8.8 28 0V5.5L16-3 4 5.5Z', C.gold),
  T('M4 0L16-8.8 28 0V1.6L16-6.5 4 2.3Z', C.goldH),
);
const RANG = [
  ic(S(K(16, 16, 7.5), C.gold, 3.5), N('M8 16A8 8 0 0 1 17 8', C.goldH, 1.6)),
  put(winkel, 0, 17.5),
  put(winkel, 0, 12.5) + put(winkel, 0, 22.5),
  put(winkel, 2, 17.1, .875) + put(winkel, 2, 24.7, .875) + ic(
    F('M16 1.8L18 6 22.8 6.5 19.2 9.7 20.4 14 16 11.6 11.6 14 12.8 9.7 9.2 6.5 14 6Z', C.gold),
    T('M16 1.8V11.6L11.6 14 12.8 9.7 9.2 6.5 14 6Z', C.goldH),
  ),
];
const bild = (s, g) => svg('0 0 32 32', g + 'rem', g + 'rem', s);
export const strichbild = (k, g) => LEISTE[k] ? icon(LEISTE[k], { size: g + 'rem', vektor: true }) : bild(KAMERA[k], g);
export const rangbild = (gr, g) => bild(RANG[gr] || RANG[0], g);
