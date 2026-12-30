// Farbige Federzeichnung für Figuren und Gerät. Auch als Reserve im Bildstempel und ohne WebP.
// Gemalt wird der Reihe nach, von hinten nach vorn. Kante und Strichform stehen einmal in bild(), das haelt ein Symbol unter 2 KB.
import { C as BUNT, r2, mix, lum } from './pinsel.js';
export const KANTE = '#422819';
export const Q = {
  eisen: '#8d9090', eisenH: '#d3d4cd', eisenD: '#54575a', kette: '#6c6e6d', ketteH: '#a3a49d', holz: '#7f6140', holzH: '#b89561', holzD: '#4f3a26', leder: '#6b4a2f', lederH: '#936b46', lederD: '#432e1e',
  wolle: '#8a7d68', wolleH: '#b5a88c', wolleD: '#5a5247', leinen: '#cfc4a8', leinenH: '#ece3cb', leinenD: '#a0946f', schatten: '#33211a', haut: '#a87758', hautH: '#caa086', gold: '#a8873c', goldH: '#dcc27a', goldD: '#6d5420', rot: '#8e2f25', rotH: '#b9584a', gruen: '#56663a', gruenH: '#84925a', gruenD: '#38452a', stein: '#a89f8c', steinH: '#cdc4ae', steinD: '#6f695d', glut: '#c4622a', glutH: '#e8b65a', perg: '#d9ccae',
};
// Pigmente für die kleinen Federzeichnungen neben den gemalten Blättern:
// Kreide, Ocker, Blattgold, Zinnober, Lapis und Blattgrün. Wappen,
// Schriftzug und große Bildnisse behalten ihre eigenen Materialfarben.
export const C = {
  ...BUNT, tinte: '#3e2418', weiss: '#fff8e4', perg: '#f2d7a5', pergD: '#d8ad73', pergDD: '#996130',
  holz: '#a6652e', holzH: '#dfa65c', holzD: '#65371e',
  stein: '#c4ae91', steinH: '#f4e3c1', steinD: '#846849',
  eisen: '#9694a0', eisenH: '#e5e0d6', eisenD: '#5d5861', eisenDD: '#35303c',
  gold: '#db992e', goldH: '#ffe28b', goldD: '#946020',
  rot: '#ba4226', rotH: '#ed8158', rotD: '#7d2c1f',
  blau: '#355599', blauH: '#7997c6', blauD: '#20345f',
  gruen: '#738240', gruenH: '#b3bf63', gruenD: '#454a22',
  lila: '#77455a', lilaH: '#a66879', lilaD: '#512e40',
  feuer: '#da5227', feuerH: '#ffcb5d', haut: '#d49262', hautH: '#f8d3a3', hautD: '#a25535',
};
const B = 0.6;
export const bild = (...teile) => `<g stroke="${KANTE}" stroke-width="${B * 2}" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke">${teile.flat().join('')}</g>`;
export const f = (d, c) => `<path d="${d}" fill="${c}"/>`;                                                              // Flaeche mit Kante
export const t = (d, c, o) => `<path d="${d}" fill="${c}" stroke="none"${o ? ` opacity="${o}"` : ''}/>`;                  // Flaeche innen, ohne Kante
export const n = (d, c = KANTE, w = 0.8, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${x}/>`; // Linie innen
export const s = (d, c, w = 1.6) => n(d, KANTE, r2(w + B * 2)) + n(d, c, w);                                              // Strich mit Kante
// Herrschaftsfarbe: t Grund, h Licht, d Schatten, z Zeichen auf dem Schild. Sehr dunkle Farben werden angehoben, sonst verschwinden sie auf Eiche.
export const team = o => { let c = /^#[0-9a-f]{6}$/i.test(o?.color || '') ? o.color : '#34506f'; const v = lum(c); if (v < 0.3) c = mix(c, '#ffffff', (0.3 - v) * 0.55); return { t: c, h: mix(c, '#fff4dc', 0.34), d: mix(c, '#120c07', 0.42), z: v > 0.55 ? '#4a3526' : '#ece3cb' }; };
