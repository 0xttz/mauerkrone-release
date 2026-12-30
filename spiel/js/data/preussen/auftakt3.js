import { BAU, FURT3, HOEFE, nogat3, ORTE3 } from './karten-kap3.js';

const ford = nogat3(FURT3);
const [farmX, farmZ] = HOEFE[0];
const pit = ORTE3.grubeA;
// Die Bühne blickt nach Süden. Die beiden Pflöcke stehen wie in KapitelView auf dem ersten Hof.
const mark = (x, z, yaw) => [BAU.x - x, z - BAU.z, yaw];
const stake = [farmX + 1.34, farmZ + 5.32];
const other = [farmX + 3.63, farmZ + 6.26];
const listener = [farmX + 3.75, farmZ + 9.5];

// Kropelto ist der erwachsene Sohn. Derselbe Mann mit Schürze und grauem
// Haarkranz (45) steht in beiden Ausgängen neben seiner Mutter (67).
export const hofleute = {
  kropelto: { kind: 'innkeeper', sd: 0.657 },
  mother: { kind: 'peasantF', sd: 0.342 },
};

// Nach dem Mauerbau fällt der Blick noch einmal von derselben Stelle auf die Haustür.
export const hofblick = {
  art: 'auge', ort: [farmX + 2.1, farmZ + 5, -0.13], blende: 0.13,
  stell: [{ d: 4.65, k: 0.89, h: 0.59, s: -0.32, zs: 0.86, mm: 38 },
    { d: 3.92, k: 0.78, h: 0.57, s: 0.2, zs: 0.69, mm: 38 }],
};

export default {
  n: 'Mitten durch den Hof', platz: 'auftakt', buehne: [BAU.x, BAU.z, 0],
  zaehl: 'Marienburg an der Nogat, 27. April 1276. Du bist Heinrich von Wilnow, Bauherr.',
  licht: { stunde: 7.1 }, flach: 1, nebel: 0, klang: 'wind',
  leute: {
    porter: { kind: 'peasant', sd: 0.956, ort: mark(ford + 1, FURT3 + 0.4, -1.57), traegt: 'fish', gang: 'carry', tempo: 1.12 },
    fisher: { kind: 'fisher', sd: 0.29, ort: mark(ford + 5, FURT3 - 2, 1.38), haltung: 'fish' },
    kropelto: { ...hofleute.kropelto, ort: mark(stake[0] + 0.52, stake[1] - 0.38, -2.1) },
    kropf: { kind: 'priest', sd: 0.51, tempo: 1.03, ort: mark(other[0] + 0.38, other[1] + 0.31, 0.94) },
    mother: { ...hofleute.mother, ort: mark(farmX + 4.48, farmZ + 4.62, 2.6), haltung: 'sweep' },
    hens: { kinds: ['chicken', 'chicken', 'chicken'], sd: [0.2, 0.4, 0.7], haltung: ['eat', 'idle', 'eat'],
      ort: [mark(farmX + 1.02, farmZ + 4.88, -0.5), mark(farmX + 2.46, farmZ + 5.49, 0.2), mark(farmX + 4.72, farmZ + 5.75, 1.2)] },
    geseke: { kind: 'peasantF', sd: 0.535, ort: mark(pit.x - 0.69, pit.z + 0.1, -2.3) },
    worker: { kind: 'pitchman', sd: 0.324, ort: mark(pit.x + 0.85, pit.z - 0.58, 2.48), haltung: 'dig' },
  },
  bilder: [
    { art: 'auge', ort: [ford + 5, FURT3 - 0.5, 0.32], scharf: '@porter', sieht: ['porter', 'fisher'], dauer: 5.2, ab: 0.9, blende: 0.1,
      stell: [{ d: 6.7, k: 1.05, h: 0.52, s: -1.15, mm: 34 }, { d: 6.1, k: 0.78, h: 0.48, s: 1.05, mm: 34 }],
      who: 'kropelto', txt: 'Hier an der Furt hat mein Vater unser Haus gebaut.',
      tu: { porter: ['geh', '@kropelto', 0, null, 0] } },
    { art: 'auge', ort: [farmX + 3, farmZ + 5.8, -1.25], scharf: '@kropf', sieht: ['kropf', 'kropelto', 'mother'], bis: 0.65, dauer: 6.1, blende: 0.1,
      stell: [{ d: 6.3, k: 0.9, h: 0.76, s: -0.44, zs: -0.19, mm: 76 }, { d: 5.55, k: 0.83, h: 0.64, s: 0.04, zs: -0.14, mm: 57 }],
      taten: [{ a: 'flag', f: 'surveyLine' }],
      who: 'kropf', spricht: 'kropf', txt: 'Lasst den Pflock stecken. Bis Martini 1280 muss der Konvent unter Dach sein.',
      tu: {
        porter: ['weg'], kropelto: [['schau', stake], [1.4, 'schau', '@kropf']],
        kropf: [['schau', other], [0.4, 'tu', 'talk'], [1.7, 'schau', '@kropelto'], [3.5, 'ruhe'],
          [4.3, 'geh', [farmX + 7.5, farmZ + 6.5], 0, null, 0]],
        mother: [3.8, 'schau', '@kropf'],
      } },
    { ...hofblick, scharf: '@kropelto', sieht: ['kropelto', 'mother'], dauer: 7.2,
      stell: [{ d: 5.15, k: 0.86, h: 0.72, s: 1.87, zs: 1.01, mm: 55 }, { d: 4.32, k: 0.81, h: 0.68, s: 1.56, zs: 0.96, mm: 48 }],
      who: 'kropelto', spricht: 'kropelto', txt: 'Dein Messseil geht durch Mutters Küche. Baust du um unsere fünf Höfe herum oder müssen wir fort?',
      tu: {
        kropelto: [['schau', '@mother'], [1.8, 'schau', listener], [2.4, 'tu', 'talk'], [4.6, 'ruhe']],
        mother: [['schau', '@kropelto'], [4.3, 'schau', listener]],
      } },
    { art: 'auge', ort: [pit.x, pit.z, 0.52], scharf: '@geseke', sieht: ['geseke', 'worker'], dauer: 6.7, aus: 1, blende: 0.16,
      stell: [{ d: 4.87, k: 0.92, h: 0.72, s: -0.24, zs: 0.18, mm: 72 }, { d: 4.28, k: 0.83, h: 0.68, s: 0.21, zs: 0.2, mm: 66 }],
      taten: [{ a: 'flag', f: 'surveyLine', n: 0 }],
      who: 'geseke', spricht: 'geseke', txt: 'Um die Höfe herum? Das kostet mehr Ziegel. Schickt mir drei Mann zur Tonprobe ans Ufer.',
      tu: {
        geseke: [['schau', '@worker'], [1.5, 'schau', [pit.x + 3, pit.z + 3.6]], [2, 'tu', 'talk'], [4.4, 'ruhe'], [5.5, 'schau', '@worker']],
      } },
  ],
};
