import { TORE } from './karten-kap1.js';
import { zahlwort } from './texte.js';

const gate = TORE.n;
const road = [gate[0] + 1, gate[1] - 12, Math.PI];
const homeStanding = { k: 'buch', b: 'kap1.kalgen', v: 'gehalten' };

// Read the final count from the ledger. Eight alone does not imply a deal with Wargullo.
const hostages = Array.from({ length: 38 }, (_, i) => ({
  wenn: { k: 'buch', b: 'kap1.geiseln', v: i + 2 },
  txt: `Der Orden nimmt ${zahlwort(i + 2)} Söhne als Geiseln. Deinen und meinen.`,
}));

export default {
  n: 'Der Schlüssel', platz: 'abgang', buehne: road, umkreis: 12,
  zaehl: 'Vor dem Nordtor von Königsberg · {monat} {jahr}',
  licht: { stunde: 16.5 }, wetter: { k: 'clear', a: 0 }, klang: 'still', flach: 1, nebel: 0,
  leute: {
    palstock: { kind: 'peasant', sd: 0.043, ort: [-1.12, 0, 1.52] },
    berisko: { kind: 'farmer', sd: 0.65, ort: [1.12, 0, -1.52] },
    sons: { kinds: ['child', 'child'], sd: [0.125, 0.306], ort: [[-0.44, -0.46, -1.02], [0.44, -0.46, 1.02]], tempo: 1.3 },
  },
  bilder: [
    {
      art: 'auge', ort: road, scharf: '@berisko', sieht: ['berisko', 'palstock', 'sons'], dauer: 5.6, blende: 0.1,
      stell: [{ d: 5.3, k: 0.72, h: 0.65, s: 0.51, mm: 52 }, { d: 4.65, k: 0.68, h: 0.63, s: 0.24, mm: 56 }],
      who: 'berisko', spricht: 'berisko', txt: [
        { wenn: { k: 'buch', b: 'kap1.ende', v: 'verhandelt' }, txt: 'Wargullo holt acht Söhne als Geiseln. Deinen und meinen auch.' },
        ...hostages,
        { txt: 'Der Orden nimmt unsere Söhne als Geiseln, Palstock.' },
      ],
      tu: { berisko: [3.5, 'schau', '@sons:1'], palstock: [4.1, 'schau', '@sons:0'] },
    },
    {
      art: 'auge', ort: [road[0] - 0.78, road[1] + 0.2, Math.PI - 0.21], scharf: '@palstock', sieht: ['palstock', 'sons:0'], dauer: 6.6, blende: 0.4,
      stell: [{ d: 4.25, k: 0.58, h: 0.69, mm: 111 }, { d: 4.05, k: 0.62, h: 0.66, mm: 113 }],
      who: 'palstock', spricht: 'palstock', txt: [
        { wenn: homeStanding, txt: 'Seine kleine Schwester hat ihm den Schlüssel mitgegeben. Falls wir schon schlafen.' },
        { txt: 'Seine kleine Schwester hat ihm den Schlüssel mitgegeben. Dabei steht nur noch der Ofen.' },
      ],
      tu: { 'sons:0': [['schau', '@palstock'], [5.4, 'schau', gate]] },
    },
    {
      art: 'auge', ort: [road[0], road[1], Math.PI - 0.075], sieht: ['palstock', 'berisko', 'sons'], scharf: '@sons', dauer: 6.2, aus: 1, blende: 0.06,
      stell: [{ d: 4.4, k: 1.04, h: 1.08, mm: 39 }, { d: 6.1, k: 1.55, h: 1.40, mm: 38 }],
      who: 'palstock', spricht: 'palstock', ab: 1.2, txt: [
        { wenn: homeStanding, txt: 'Junge! Wenn du heimkommst, klopf trotzdem. Ich will dich hören.' },
        { txt: 'Junge! Wenn du heimkommst, passt der Schlüssel. Dafür sorg ich.' },
      ],
      tu: { sons: [0.7, 'geh', gate], palstock: [1.2, 'schau', gate], berisko: [1.7, 'schau', gate] },
    },
  ],
};
