import { BURG2, GLOCKE, TOR2 } from './karten-kap2.js';

const chapel = [GLOCKE[0], GLOCKE[1] + 2, Math.PI];
const watch = [TOR2[0] - 6, TOR2[1] + 1, -Math.PI / 2];
const yard = [BURG2.x0 + 5, TOR2[1] + 2, 1.28];
const mark = (anchor, dx, dz, yaw) => [anchor[0] + dx - chapel[0], chapel[1] - anchor[1] - dz, yaw];

export default {
  n: 'Die Glocke', platz: 'auftakt', buehne: chapel, umkreis: 17,
  zaehl: '{ort}, um {jahr} · Vierter Winter der Belagerung. Ihr führt die Besatzung.',
  licht: { stunde: 6.95 }, wetter: { k: 'snow', a: 0.37 }, nebel: 0, flach: 1, schleier: 'schnee', klang: 'schnee', musik: null,
  leute: {
    scout: { kind: 'spearman', pl: 1, sd: 0.42, ort: mark(watch, -0.36, -1.02, 1.16) },
    sentry: { kind: 'javelin', pl: 1, sd: 0.27, ort: mark(watch, 0.45, 1.12, 1.82) },
    hedwig: { kind: 'healer', sd: 0.38, ort: [-1.04, -0.08, 1.48] },
    brother: { kind: 'monk', pl: 0, sd: 0.59, ort: [0.42, 0.08, -0.94] },
    ruprecht: { kind: 'swordsman', pl: 0, sd: 0.19, ort: mark(yard, 0, 0.7, 0.8), haltung: 'ill' },
    archers: { wer: 'xbowman', n: 4, haltung: 'dead', ort: [
      mark(yard, -1.2, -0.24, -1.7), mark(yard, -2.5, 1.7, -1.29),
      mark(yard, 0.12, 1.76, -2.2), mark(yard, -0.5, -1.47, 0.87),
    ] },
  },
  bilder: [
    {
      art: 'auge', ort: watch, scharf: '@scout', sieht: ['scout', 'sentry'], blende: 0.08, dauer: 5.8,
      stell: [{ d: 5.1, k: 0.94, h: 1.07, mm: 36, s: 0.58 }, { d: 3.78, k: 0.8, h: 0.89, mm: 39, s: -0.22 }],
      who: 'posdraupote', spricht: 'scout', txt: 'Vier Winter lang hat mich ihre Glocke geweckt. Heute war’s die Stille.',
      tu: { sentry: [3.4, 'schau', '@scout'], scout: [4.75, 'schau', '@sentry'] },
    },
    {
      art: 'auge', ort: '@hedwig', blende: 0.16, dauer: 7.2,
      stell: [{ d: 4.88, g: -0.84, k: 0.82, h: 0.79, zs: 0.15, mm: 167 }, { d: 4.53, g: -0.68, k: 0.85, h: 0.835, zs: 0.115, mm: 203 }],
      who: 'hedwig', spricht: 'hedwig', txt: 'Acht müssen durch. Mindestens drei nach Elbing, drei nach Königsberg. Mit wem geht Ihr, Bruder?',
    },
    {
      art: 'auge', ort: '@brother', blende: 0.33, dauer: 6.5,
      stell: [{ d: 4.85, g: 0.32, k: 0.8, h: 0.71, zs: -0.54, mm: 65 }, { d: 4.1, g: 0.45, k: 0.78, h: 0.79, zs: -0.24, mm: 92 }],
      who: 'blinder', name: 'Der blinde Bruder', spricht: 'brother', txt: 'Ich bleibe am Seil. Solange ich läute, glauben sie draußen, ihr seid alle noch hier.',
      tu: { hedwig: [3.65, 'geh', '@ruprecht', 0, null, 0] },
    },
    {
      art: 'auge', ort: yard, scharf: '@ruprecht', sieht: ['ruprecht'], aus: 1, dauer: 7.9,
      stell: [{ d: 3.92, k: 0.29, h: 0.35, mm: 48, zs: -0.42 }, { d: 5.85, k: 0.88, h: 0.64, mm: 42, zs: 0.14 }],
      who: 'ruprecht', spricht: 'ruprecht', txt: 'Bis zur Non um drei stellen wir uns tot. Lasst den ersten Trupp auf acht Schritt heran. Dann drückt „Jetzt!“',
      tu: { hedwig: ['weg'], scout: ['weg'], sentry: ['weg'] },
    },
  ],
};
