import { captain } from './auftakt1.js';
import { BRUECKE, BURG, pregel } from './karten-kap1.js';

// The middle sail trails the lead ship by six tiles. On ice the same bend lies empty.
const bend = BURG.x - 18 * 2.6 + 6;
const river = [bend, pregel(bend), 0];
const approach = [BRUECKE.x + 6, pregel(BRUECKE.x), 0];
const bank = [BRUECKE.x + 4, BRUECKE.s[1] + 1, 0];

export default {
  n: 'Beide Ufer', platz: 'mitte', sonst: 'blasen',
  zaehl: 'Am Pregel vor Königsberg · {monat} {jahr}',
  licht: { stunde: 17.8 }, klang: 'wind', flach: 1, nebel: 0,
  buehne: bank, umkreis: 2,
  leute: {
    ...captain,
    berisko: { kind: 'farmer', sd: 0.65, ort: [-0.66, 0.11, 1.6] },
  },
  bilder: [
    {
      art: 'kran', ort: river, sieht: [], dauer: 7.2, fest: {},
      stell: [{ d: 25, g: -2.35, h: 2.45, n: 0.29, mm: 32 }, { d: 23, g: -2.62, h: 2.25, n: 0.36, mm: 32 }],
      who: 'berisko', txt: 'Glande, wie viele Geiseln holen sie aus Sakkeim, wenn die Brücke fällt? Mein Junge ist erst neun.',
    },
    {
      art: 'auge', ort: '@glande', dauer: 5.7, blende: 0.42,
      stell: [{ d: 4.68, g: 0.53, k: 0.84, h: 0.82, zs: -0.24, mm: 124 }, { d: 4.35, g: 0.47, k: 0.84, h: 0.83, zs: -0.18, mm: 124 }],
      who: 'glande', spricht: 'glande', txt: 'Jeder Schornstein, der da drüben wieder raucht, kostet uns drei Söhne.',
      tu: { glande: [['schau', '@berisko'], [4.9, 'schau', river]], berisko: ['schau', '@glande'] },
    },
    {
      art: 'kran', ort: approach, sieht: [], dauer: 6.4, aus: 1, fest: {},
      stell: [{ d: 44, g: -1.85, h: 2.2, n: 0.32, mm: 35 }, { d: 39, g: -1.72, h: 2.2, n: 0.37, mm: 35 }],
      who: 'glande', txt: 'Berisko, mit zehn Mann ans Nordufer der Brücke! Zehn ans Südufer! Reiter, fangt sie ab!',
    },
  ],
};
