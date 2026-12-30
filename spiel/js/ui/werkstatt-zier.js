// Zeichen von Hand wie auf dem übrigen Werkzeugbrett. Beim Stamm liegt die
// lange Achse in der ungedrehten Stellung wie beim 3D-Modell in x-Richtung.
import { F, S, T, N, E, ic, put } from './art/pinsel.js';
import { C } from './art/siegel.js';
import { TER } from '../data/terrain.js';

const gras = ic(
  F('M6 26Q7 22 2 14Q6 16 7.1 19Q6 12 11 8Q9 13 9.2 18Q11 14 15 13Q11 18 10 25Z', C.gruen),
  T('M7.5 24Q7 15 10.2 10.2Q8.8 15 8.5 24Z', C.gruenH),
  N('M7 25L4 18M9.5 22L12 16.5', C.gruenD, .85),
);
const zweig = ic(
  F('M-.3 2Q-4 3-4-.8Q-4-2.8-1-2Q.5-6 2-3Q5-3 4 0Q5 3 2 3Q-.3 4-.3 2Z', C.gruen),
  T('M-.1 .8Q-3 1-3-1.6Q-.5-2-.1 .8ZM0 0Q-1-3.5 1-3Q2-1 0 0ZM1 .8Q2-2 3.8-.9Q3.5 1 1 .8Z', C.gruenH),
  N('M0 2.5L-.4 .5M-.1 1.8L2 1.1', C.gruenD, .8),
);
export const ZIERBILDER = {
  prop: gras + ic(
    F('M8 25L11 17 20 12.5 26 14 29.8 23.2 25.4 26.4 15 26.7Z', C.stein),
    T('M11 17L20 12.5 26 14 19 18.8Z', C.steinH), T('M19 18.8L26 14 29.8 23.2 25.4 26.4 21.3 25Z', C.steinD),
    N('M11.5 18L15 18.6 13 22M17.5 19L19 19 21 24M24 24L27 21M25.6 24.7L27.9 22.4', C.holzD, .85),
    N('M9.5 24L11.8 18.4M13 16.4L19.6 13.3', C.weiss, 1),
  ),
  boulder: ic(
    F('M2 19L5 11 11 9 14 5.6 21 5 27 11 30 21 24 26 8 25Z', C.stein),
    T('M5 11L11 9 14 5.6 21 5 27 11 18 15 8 14Z', C.steinH),
    T('M18 15L27 11 30 21 24 26 15 25.4 20 22Z', C.steinD),
    T('M8 14L18 15 14 17 11 17 8 22 3 19Z', C.pergD),
    N('M11 9L13 13 11 14M5 20L8 21 10 24M25 12L17 15 20.5 23M23 15L22 18 26 21M24 24L28 21M22 23L24 21', C.holzD, .95),
    N('M4 17L5.5 12 9 11M14 7L20 6 24 9M9 15L16 15.7', C.weiss, 1.1),
  ),
  hedge: ic(
    F('M3 19Q1 12 7 11Q10 6 15 10Q18 5 24 11Q30 11 29 18Q31 24 20 24H7Q2 24 3 19Z', C.gruenD),
    N('M8 22L10 15M14 22L12 14M22 22L26 16M19 22L21 12', C.holzH, 1.4),
  ) + [[6, 15, .81], [11, 12, 1.06], [19, 11, 1], [25.1, 15, 1], [12, 17.6, .84], [18.4, 17.3, .92]].map(([x, y, k]) => put(zweig, x, y, k)).join(''),
  log: ic(
    S('M12 15Q17 12 18 6.7M18 17L24 24', C.holzD, 3.4),
    F('M6 10Q12 11 18 10L28 11Q31.8 15 28 21L19 22 7 22.5Z', C.holz),
    T('M7 10L20 10 28 11 29.6 14 21 12.4 12 14 6 13Z', C.holzH),
    T('M7 21L16 20 22 17 29.4 17 28 21 19 22 7 22.5Z', C.holzD),
    N('M9 15L17.6 14.3 23 14M11 18L16 17.7 18 16 23 16 27 15M13 11L15 12 19 11M25 14L28 14', C.holzD, 1),
    N('M12 19L16.4 18.7M24 18L28.9 17.5M19 12.2L26 11.7', C.pergD, .78),
    F(E(6.6, 16.4, 4.1, 6.4), C.pergD), N(E(6.6, 16.4, 2.7, 4.6), C.holz, .9),
    N('M7 11.8Q4.7 12.4 4.1 15.4M7.3 14Q5.4 15 6 18', C.weiss, .95), N('M7 18L10 20', C.holzD, .8),
  ),
  stump: ic(
    F('M7.8 10H24Q22 21 29 24L23 23L24 27L17 24L11 27 11 23 3 25Q9 18 7.8 10Z', C.holz),
    T('M21 11L24 10Q22 21 29 24L23 23 24 27 18.8 24Z', C.holzD), T('M8 12H12L10 21 5 23Q9 19 8 12Z', C.holzH),
    N('M11 12L9 21 7 22M18 11L19 21M15 16L13.5 23M21 13V18L24 22', C.holzD, 1.1),
    N('M9 14L8.3 19M13 14L12.2 21M17 17L16 22', C.pergD, .89),
    F(E(16, 10, 8.4, 4.3), C.pergD), N(E(16, 10, 6.1, 2.8), C.holz, .9), N(E(16, 10, 2.8, 1.4), C.holz, .8),
    N('M18 10L22 12.7', C.holzD, .95), N('M9 9Q13 5 20 7', C.weiss, 1),
  ),
  fern: ic(
    F('M7 23Q1 18 3 12Q7 14 9 19Q5 11 10 7Q13 11 12 15Q11 7 17 4Q18 8 16 11Q22 2 29 3Q27 8 19 10Q25 8 29 12Q24 15 18 13Q24 15 25 19Q19 20 14 16Q20 21 19 24Q13 24 9 22Z', C.gruen),
    T('M7 21Q14 8 27.1 4.4L15 14 8.3 23 17 22 9 21Z', C.gruenD),
    N('M6 27Q11 14 25.8 5.5', C.gruenD, 2.3), N('M5.5 27Q11.4 13 25.8 5.5', C.goldH, 1.14),
    N('M8.2 20.4L4.6 14.9M11.6 16L9.8 10.2M15 12L15.4 7M10 20L16.8 22M14 15.3L22 17.6M18 11.3L25.3 11.8', C.gruenH, 1.24),
  ),
  reed: ic(
    S('M9 26L6 10M15 26L16 6M22 26L25 13', C.gruenD, 1.7),
    S('M6 12L5 7M16 9L16 4M25 14L26 9', C.holzD, 3.2),
    N('M5 11L4.6 7M15.3 8V4M24.6 13L25.3 9', C.holzH, 1.2),
    F('M10 27Q7 19 2 17Q7 17 12 22L9.8 10Q15 16 17 24Q18 13 22 11Q21 15 20 22Q25 18 29 17Q23 22 22 27Z', C.gruen),
    N('M13 26L11.8 16M17.3 26L20.8 14M21.3 25L25 21', C.gruenH, 1.2),
    S('M4 27Q9 29 14 27T28 27', C.blauH, 1.7), N('M4 26.6Q9 28.5 14 26.5T28 26.5', C.weiss, .84),
  ),
};

// Der Renderer lässt die Fahrbahn frei. Am Rand müssen auch größere
// Gegenstände ganz daneben passen, sonst wären sie im Spiel unsichtbar.
export function ziergrund(q, stand) {
  const { N, ter, dep } = stand, i = Math.floor(q.z) * N + Math.floor(q.x);
  if (dep[i]) return 'Halte die Lagerstätte frei.';
  if (ter[i] === TER.DEEP || (ter[i] === TER.SHALLOW && q.k !== 'reed')) return 'Hier ist Wasser. Versuch es am Ufer.';
  const r = ({ boulder: 0.85, hedge: 0.765, log: 0.8 }[q.k] || 0) * q.s;
  for (let z = Math.floor(q.z - r); z <= Math.floor(q.z + r); z++) {
    for (let x = Math.floor(q.x - r); x <= Math.floor(q.x + r); x++) {
      if (x < 0 || z < 0 || x >= N || z >= N || ter[z * N + x] !== TER.DIRT) continue;
      const d = Math.hypot(Math.max(0, x - q.x, q.x - x - 1), Math.max(0, z - q.z, q.z - z - 1));
      if (!r || d < r) return 'Die Fahrbahn bleibt frei. Setze das Stück an den Wegrand.';
    }
  }
  return '';
}
