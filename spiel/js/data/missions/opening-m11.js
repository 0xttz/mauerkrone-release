import { KAPITEL3 } from './kapitel3.js';
import { FESTE } from './burgen.js';

const home = KAPITEL3.find(m => m.id === 'm11').map.gen.ops.find(o => o.op === 'start' && o.i === 0);
const eastLane = [home.x + 14, home.z + 6.5];
const yard = [home.x + 0.5, home.z + 12, 0];
const [, , east, north] = FESTE.find(([type, building, x, z]) => type === 'b' && building === 'towerSq' && x > 0 && z < 0);
const tower = [home.x + east + 2, home.z + north + 2, 0];

export default {
  n: 'Die Kelle', platz: 'auftakt', buehne: yard, umkreis: 8,
  zaehl: 'Zwischen Quaderau und Erzwang, Frühling {jahr} · Korbinian ist wieder frei.',
  licht: { stunde: 8.4 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [1.65, 0.23] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [0.26, -1.36] },
    player: { wer: 'herr', ort: [-1.12, -0.1], tempo: 1.15 },
    archers: { wer: 'archer', n: 2, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: yard, sieht: ['father', 'player', 'steward'], scharf: '@father', dauer: 5.6, blende: 0.07,
      stell: [{ d: 7.8, s: 1.2, k: 1.15, h: 0.54, zs: -0.2, mm: 43 }, { d: 6.35, s: 0.4, k: 0.85, h: 0.56, zs: -0.24, mm: 43 }],
      who: 'vater', spricht: 'father', txt: 'Weißt du, Kind, was mir im Kerker am meisten gefehlt hat?',
      tu: {
        father: ['schau', '@player'], steward: ['schau', '@father'],
        player: [['schau', tower], [0.84, 'schau', '@father']],
      },
    },
    {
      art: 'auge', ort: '@steward', sieht: ['steward', 'father'], scharf: '@steward', dauer: 4.5, blende: 0.16,
      stell: [{ d: 6.95, g: 0.17, h: 0.72, k: 0.8, zs: -0.56, mm: 70 }, { d: 6.67, g: 0.26, h: 0.7, k: 0.76, zs: -0.51, mm: 70 }],
      who: 'beraterin', spricht: 'steward', txt: 'Wenn Ihr jetzt „meine Kelle“ sagt, bring ich Euch zurück.',
      tu: { father: [0.68, 'schau', '@steward'], player: [1.24, 'schau', '@steward'] },
    },
    {
      art: 'auge', ort: yard, dauer: 5.7, ab: 0.64, scharf: '@father', sieht: ['father', 'player'], blende: 0.08,
      stell: [{ d: 6.25, s: -0.65, k: 0.8, h: 0.52, zs: -0.31, mm: 48 }, { d: 5.21, s: 0.05, k: 0.7, h: 0.53, zs: -0.86, mm: 48 }],
      who: 'vater', spricht: 'father', txt: 'Du, Kind.',
      tu: {
        father: [['schau', '@player'], [4.57, 'schau', tower]],
        player: [[0.5, 'schau', '@father'], [1.22, 'geh', [home.x, home.z + 12], 0, null, 0], [3.16, 'schau', '@father'], [4.26, 'schau', tower]],
        steward: [3.2, 'schau', tower],
        archers: ['stell', [[3.5, -5.25, -1.57], [4.5, -5.95, -1.57]]],
        'archers:0': [2.4, 'geh', eastLane, 0, null, 0],
        'archers:1': [2.68, 'geh', eastLane, 0, null, 0],
      },
    },
    {
      art: 'kran', ort: tower, sieht: [], dauer: 6.4, aus: 1, blende: 0,
      zaehl: 'Zwei Fronten · Bezwinge Gerwig oder Eberwin.',
      stell: [{ d: 40, g: -0.58, n: 0.65, h: 4.6, mm: 35 }, { d: 21, g: -0.2, n: 0.50, h: 5, mm: 37 }],
      who: 'burgwart', txt: 'Gerwigs Mange kommt von Osten. Schickt die Bogenschützen auf den Nordostturm!',
    },
  ],
};
