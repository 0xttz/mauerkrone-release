import { KAPITEL3 } from './kapitel3.js';

const mission = KAPITEL3.find(m => m.id === 'm09');
const camp = mission.prep.find(p => p.pl === 1);
const village = mission.map.gen.ops.find(op => op.name === 'Haferschwand');
const road = [camp.x + 0.5, camp.z - 7.5, 0];
const tent = [camp.x - 5.5, camp.z + 2.5];

export default {
  n: 'Zwei Kiesel', platz: 'auftakt', buehne: road,
  zaehl: 'Labenau, Herbst 1253 · Vor Ortliebs Lager',
  licht: { stunde: 8.6 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    lord: { wer: 'herr', ort: [0.83, 0.16] },
    father: { kind: 'peasant', sd: 0.657, ort: [-0.86, 0], tempo: 1.08 },
    steward: { kind: 'peasantF', sd: 0.535, ort: [-2.27, -0.77] },
    escort: { wer: 'spearman', n: 2, ort: [[2.55, -0.48], [1.73, -1.32]] },
  },
  bilder: [
    {
      art: 'auge', ort: road, sieht: ['lord', 'father', 'escort'], scharf: '@lord', dauer: 5.35, blende: 0.06,
      stell: [{ d: 6.8, k: 0.87, h: 0.61, s: -1.3, mm: 36 }, { d: 5.72, k: 0.82, h: 0.54, s: 0.13, mm: 36 }],
      who: 'spieler', spricht: 'lord', txt: 'Vater, nimm die beiden Speerträger mit. Ich trau Ortlieb nicht.',
      tu: {
        lord: [['schau', '@escort'], [1.2, 'schau', '@father']],
        father: [['schau', '@escort'], [2.6, 'schau', '@lord']],
        steward: ['schau', '@lord'], escort: ['schau', '@father'],
      },
    },
    {
      art: 'auge', ort: '@father', scharf: '@father', dauer: 6.7, blende: 0.16,
      stell: [{ d: 5.75, g: 0.85, k: 0.86, h: 0.72, zs: -0.19, mm: 111 }, { d: 5.42, g: 0.78, k: 0.81, h: 0.73, zs: -0.19, mm: 111 }],
      who: 'vater', spricht: 'father', txt: 'Als du klein warst, hast du mir zwei Kiesel gegen Drachen mitgegeben. Die hab ich noch.',
      tu: { father: [5.7, 'schau', tent], steward: [1.8, 'schau', '@father'] },
    },
    {
      art: 'auge', ort: [road[0] - 1.6, road[1] + 2.25, 2.49], sieht: ['father', 'lord'], scharf: '@father', dauer: 5.3, ab: 0.9, blende: 0.12,
      stell: [{ d: 9.6, k: 0.72, h: 1.08, s: -0.05, mm: 126 }, { d: 9, k: 0.72, h: 1.06, s: 0.33, mm: 126 }],
      who: 'spieler', spricht: 'lord', txt: 'Dann bring sie mir heut Abend wieder mit.',
      tu: {
        father: ['geh', tent, 0, null, 0],
        steward: [['schau', '@lord'], [2.35, 'schau', '@father']],
        lord: [[0.8, 'schau', '@father'], [2.6, 'schau', '@father'], [4.2, 'schau', '@father']],
        'escort:0': [1.6, 'schau', '@father'], 'escort:1': [2.2, 'schau', '@father'],
      },
    },
    {
      art: 'kran', ort: [village.x, village.z, 0], sieht: [], dauer: 6.6, aus: 1, blende: 0,
      zaehl: 'Labenauer See · Hol zwei Dörfer zurück.',
      stell: [{ d: 23, n: 0.6, g: 0.36, h: 1, mm: 38 }, { d: 15, n: 0.38, g: 0.1, h: 0.78, mm: 37 }],
      who: 'beraterin', txt: 'Schickt die Speerträger nach Norden. Sie sollen in Haferschwand am Fahnenmast warten.',
    },
  ],
};
