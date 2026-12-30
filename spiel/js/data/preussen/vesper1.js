import { captain } from './auftakt1.js';
import { KAP1 } from './kap1.js';
import { FURTEN, pregel } from './karten-kap1.js';

const camp = KAP1.szenen.find(anchor => anchor.ab === 'akt2');
const west = FURTEN[1];
const bank = [west, pregel(west) - 9, Math.PI];
const crossing = [west, pregel(west) + 10];

export default {
  n: 'Die Feuer am Pregel', platz: 'mitte', sonst: 'blasen',
  zaehl: 'Vor Königsberg, 21.01.1262 · Zur Vesper',
  licht: { stunde: 19.42 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', flach: 1, nebel: 0,
  buehne: bank,
  leute: {
    palstock: { kind: 'peasant', sd: 0.043, ort: [-0.5, 0, 0.65], haltung: 'frieren' },
    ...captain,
    scouts: { wer: 'spearman', n: 3, versteckt: 1 },
    guide: { kind: 'hunter', sd: 0.37, versteckt: 1 },
  },
  bilder: [
    {
      art: 'kran', ort: [camp.x, camp.z, 0], sieht: [], fest: {}, dauer: 8,
      stell: [{ d: 13, g: -2.1, h: 1, n: 0.24, mm: 36 }, { d: 16.15, g: -2.2035, h: 1, n: 0.3345, mm: 36 }],
      who: 'chronist62', txt: 'Da kamen die Grafen von Jülich und von der Mark, am Samstag zur Vesper, und wollten noch am selben Abend streiten.',
    },
    {
      art: 'auge', ort: '@palstock', dauer: 5.6, zaehl: 'An der Westfurt des Pregels',
      stell: [{ d: 4.6, g: -0.95, k: 0.83, h: 0.79, zs: 0.27, mm: 133 }, { d: 4.27, g: -0.83, k: 0.85, h: 0.81, zs: 0.24, mm: 133 }],
      who: 'palstock', spricht: 'palstock', txt: 'Meine Kleine schläft in Kalgen. Wer weckt sie, wenn die Reiter kommen?',
      tu: { palstock: ['schau', '@glande'], glande: ['schau', '@palstock'] },
    },
    {
      art: 'auge', ort: bank, blick: crossing, sieht: ['glande', 'palstock'], fest: {}, scharf: '@glande', aus: 1, dauer: 7.9,
      stell: [{ d: 4.4, k: 0.81, h: 0.71, s: -0.17, mm: 41 }, { d: 5.5, k: 1.15, h: 0.84, s: 0.12, mm: 41 }], blende: 0.07,
      who: 'glande', spricht: 'glande', txt: 'Geh vor, Palstock. Über die Westfurt, höchstens zwölf auf einmal. Vor Tagesanbruch in den Wald hinter Kalgen.',
      tu: {
        glande: [['stell', [0.94, 0, -1.65]], [2.2, 'schau', crossing]],
        palstock: [['stell', [-1, 0.1, 1.42]], [1.65, 'geh', '@guide', 0, null, 0]],
        guide: ['stell', [0, -18, 0]],
        scouts: [['stell', [[0.35, -1.5], [-0.54, -2.8], [0.42, -4.1]]], ['geh', '@guide']],
      },
    },
  ],
};
