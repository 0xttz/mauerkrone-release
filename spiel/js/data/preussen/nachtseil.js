import { BURG2, GLOCKE, TOR2 } from './karten-kap2.js';

const chapel = [GLOCKE[0], GLOCKE[1] + 2, Math.PI];
const gate = [BURG2.x0 + 5, TOR2[1] + 2, 1.28];
const atGate = (dx, dz, yaw) => [gate[0] + dx - chapel[0], chapel[1] - gate[1] - dz, yaw];

export default {
  n: 'Zweimal noch', platz: 'mitte', buehne: chapel, umkreis: 17,
  zaehl: '{ort} · Die Nacht der Flucht',
  licht: { stunde: 19.36 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0, flach: 1,
  leute: {
    hedwig: { kind: 'healer', sd: 0.38, ort: [-1.12, -0.15, 1.32], haltung: 'frieren' },
    brother: { kind: 'monk', pl: 0, sd: 0.59, ort: [0.26, 0.1, -1.05] },
    ruprecht: { kind: 'swordsman', pl: 0, sd: 0.19, versteckt: 1 },
    escort: { wer: 'xbowman', n: 3, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: [chapel[0] - 0.64, chapel[1], 0.6], scharf: '@hedwig', sieht: ['hedwig', 'brother'], dauer: 7.4,
      stell: [{ d: 4.72, k: 0.82, h: 0.69, mm: 52, s: 0.4 }, { d: 4.3, k: 0.8, h: 0.78, mm: 76, s: -0.22 }],
      who: 'hedwig', spricht: 'hedwig', txt: 'Wenn sie mich in Elbing nach Euch fragen, Bruder, was sag ich dann? Ich weiß nicht mal Euren Namen.',
      tu: { hedwig: [[2.4, 'tu', 'idle'], [2.5, 'schau', '@brother']] },
    },
    {
      art: 'auge', ort: '@brother', blende: 0.24, dauer: 4.35, ab: 0.9,
      stell: [{ d: 4.81, g: 0.64, k: 0.82, h: 0.82, zs: -0.12, mm: 189 }, { d: 4.55, g: 0.61, k: 0.83, h: 0.835, zs: -0.11, mm: 193 }],
      who: 'blinder', name: 'Der blinde Bruder', spricht: 'brother', txt: 'Dass ich pünktlich war.',
      tu: { ruprecht: ['stell', [1.32, -0.12, -1.45]], hedwig: [2.1, 'geh', '@escort:0', 0, null, 0], escort: ['stell', [atGate(-0.2, 1.56, -1.83), atGate(-1.3, -1.86, -1.65), atGate(-1.76, 1.1, -1.3)]] },
    },
    {
      art: 'auge', ort: [chapel[0] + 0.24, chapel[1], -0.59], scharf: '@brother', sieht: ['brother', 'ruprecht'], dauer: 5.2,
      stell: [{ d: 4.33, k: 0.83, h: 0.76, mm: 73, zs: 0.37 }, { d: 4.17, k: 0.77, h: 0.73, mm: 77, zs: 0.51 }],
      who: 'blinder', name: 'Der blinde Bruder', spricht: 'brother', txt: 'Ruprecht, übt das Läuten zweimal mit mir. Dann geht auch Ihr.',
      tu: { brother: [0.24, 'schau', '@ruprecht'] },
    },
    {
      art: 'auge', ort: gate, litter: true, scharf: '@hedwig', sieht: ['hedwig'], aus: 1, blende: 0.1, dauer: 8.1,
      stell: [{ d: 4.65, k: 0.69, h: 0.58, mm: 37 }, { d: 6.38, k: 1.33, h: 1.09, mm: 38 }],
      zaehl: 'Am Westtor. Beim Läuten schauen die Wachen zur Burg.',
      who: 'ruprecht', txt: 'Beim ersten Läuten durchs Westtor, Hedwig! Eine halbe Minute laufen, dann hinlegen. Ich bleibe noch beim Bruder.',
      tu: { hedwig: [['stell', atGate(0.1, 0.65, 1.06)], [2.5, 'schau', TOR2]], escort: [3.4, 'schau', TOR2] },
    },
  ],
};
