import { KAPITEL2 } from './kapitel2.js';

const { x, z } = KAPITEL2.find(m => m.id === 'm06').map.gen.ops.find(op => op.name === 'Haferschwand');
const approach = [x, z + 6.4, Math.PI];
const square = [x + 0.5, z + 3.65, 0];
const lane = [x - 0.15, approach[1], 0.13];

export default {
  n: 'Derselbe Laib', platz: 'auftakt', buehne: approach,
  zaehl: 'Haferschwand am Zwieseler See, Herbst 1252',
  licht: { stunde: 7.65 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    steward: { kind: 'peasantF', sd: 0.535, ort: [-0.63, 0.4, 1.22] },
    player: { wer: 'herr', ort: [0.97, -0.45, -1.26] },
    dairymaid: { kind: 'peasantF', sd: 0.283, ort: [-1.4, -0.14, 1.12], traegt: 'cheese', tempo: 0.77 },
  },
  bilder: [
    {
      art: 'auge', ort: lane, scharf: '@dairymaid', sieht: ['steward', 'dairymaid', 'player'], dauer: 5.8, blende: 0.08,
      stell: [{ d: 5.9, s: -0.84, k: 0.75, h: 0.54, mm: 48 }, { d: 5.5, s: -0.1, k: 0.71, h: 0.57, mm: 48 }],
      who: 'beraterin', spricht: 'steward', txt: 'Hartnid will jeden zweiten Käse aus Haferschwand. Sein Bruder Hadmar auch.',
      tu: { steward: [['schau', '@dairymaid'], [1.65, 'schau', '@player']], player: ['schau', '@steward'], dairymaid: ['schau', '@player'] },
    },
    {
      art: 'auge', ort: '@player', scharf: '@player', dauer: 4.7, blende: 0.2,
      stell: [{ d: 5.68, g: 1.12, k: 0.92, h: 0.8, mm: 112, zs: -0.36 }, { d: 5.4, g: 1.03, k: 0.89, h: 0.79, mm: 112, zs: -0.33 }],
      who: 'spieler', spricht: 'player', txt: 'Und wenn Ihr ihnen denselben Laib gebt? Zum Teilen.',
      tu: { player: [0.5, 'schau', '@dairymaid'] },
    },
    {
      art: 'auge', ort: lane, sieht: ['dairymaid', 'steward'], scharf: '@dairymaid', dauer: 6.6, blende: 0.09,
      stell: [{ d: 5.18, g: 0.22, k: 0.84, h: 0.62, zs: -1.16, mm: 74 }, { d: 5.02, g: 0.16, k: 0.82, h: 0.61, zs: -1.17, mm: 74 }],
      who: 'beraterin', spricht: 'steward', txt: 'Hat sie schon. Jetzt wollen sie ihre Kuh. Sie hat nur die eine.',
      tu: { steward: [['schau', '@dairymaid'], [3.5, 'schau', '@player']], dairymaid: [2.6, 'schau', square] },
    },
    {
      art: 'kran', ort: square, sieht: [], dauer: 7.1, blende: 0, aus: 1,
      stell: [{ d: 11.8, g: 0.42, n: 0.28, h: 0.53, mm: 35 }, { d: 20.2, g: 0.19, n: 0.61, h: 0.34, mm: 38 }],
      zaehl: 'Haferschwand · Halte sechs Wochen lang fünf der sechs Weiler.',
      who: 'spieler', spricht: 'player', txt: 'Ihr steht unter meinem Schutz. Zwei Spießknechte auf den Dorfplatz, bis unser Banner weht.',
      tu: { player: [2.8, 'schau', square], steward: [3.5, 'schau', square], dairymaid: [2.2, 'geh', [x, z + 4.8], 0, null, 0] },
    },
  ],
};
