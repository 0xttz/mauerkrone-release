import { GLOCKE, TOR2 } from './karten-kap2.js';

const chapel = [GLOCKE[0] + 0.8, GLOCKE[1] + 1.65, Math.PI];
const watch = [TOR2[0] - 6, TOR2[1] + 1, -Math.PI / 2];
const choice = v => ({ k: 'buch', b: 'kap2.verwundete', v });
const brother = { who: 'blinder', name: 'Der blinde Bruder', spricht: 'brother' };
const close = {
  art: 'auge', ort: [chapel[0] + 0.1, chapel[1], -0.07], scharf: '@brother', dauer: 6.8, ...brother,
};

export default {
  n: 'Der letzte Schlag', platz: 'mitte', buehne: chapel, umkreis: 17,
  zaehl: 'Bartenstein, im Februar 1264 · Vor dem Westtor',
  licht: { stunde: 7.55 }, wetter: { k: 'snow', a: 0.32 }, nebel: 0, flach: 1, klang: 'still', musik: null,
  leute: {
    scout: { kind: 'spearman', pl: 1, sd: 0.42, ort: [watch[0] - chapel[0] - 0.36, chapel[1] - watch[1] + 1.02, 1.16] },
    sentry: { kind: 'javelin', pl: 1, sd: 0.27, ort: [watch[0] - chapel[0] + 0.45, chapel[1] - watch[1] - 1.12, 1.82] },
    brother: { kind: 'monk', pl: 0, sd: 0.59, ort: [0.19, 0.08, -0.42] },
    wounded: {
      kinds: ['peasant', 'peasant', 'peasant', 'peasant'], pl: 0, sd: [0.324, 0.12, 0.52, 0.042],
      versteckt: 1, haltung: ['ill', 'pray', 'ill', 'ill'],
    },
  },
  bilder: [
    {
      art: 'auge', ort: watch, scharf: '@scout', sieht: ['scout', 'sentry'], dauer: 6.7, ab: 0.8,
      stell: [{ d: 6.1, g: 1.5, k: 0.83, h: 0.77, s: 0.7, zs: 0.27, mm: 124 }, { d: 5.56, g: 1.37, k: 0.8, h: 0.75, s: 0.7, zs: 0.22, mm: 98 }],
      who: 'posdraupote', spricht: 'scout', txt: 'Es hat nicht geläutet. Ich stand schon auf der Leiter, bevor ich wusste, warum.',
      tu: { sentry: [1.4, 'schau', '@scout'], scout: [4.1, 'schau', '@sentry'] },
    },
    {
      ...close, wenn: choice('getragen'), zaehl: 'An der Kapelle · Einer ist geblieben', sieht: ['brother'], blende: 0.2,
      stell: [{ d: 4.72, k: 0.79, h: 0.78, mm: 129, s: -0.27 }, { d: 4.35, k: 0.73, h: 0.74, mm: 143, s: -0.09 }],
      txt: 'Für jeden der vier auf den Tragen hab ich einmal länger gezogen. Ob sie’s gehört haben?',
      tu: { brother: [[1.1, 'tu', 'frieren'], [5.4, 'ruhe']] },
    },
    {
      ...close, wenn: choice('geblieben'), zaehl: 'An der Kapelle · Fünf sind geblieben', sieht: ['brother', 'wounded:0'],
      stell: [{ d: 5.1, k: 0.71, h: 0.51, mm: 41, s: -0.18 }, { d: 4.67, k: 0.61, h: 0.54, mm: 43, s: 0.19 }],
      txt: 'Du hast jeden Schlag mitgezählt. Jetzt hör ich dich gar nicht mehr. Friert ihr vier sehr?',
      tu: {
        wounded: ['stell', [[-0.76, -0.35, 0.89], [-1.52, 0.42, 0.68], [1.03, 0.45, -0.73], [1.78, -0.22, -1.05]]],
        brother: [1.6, 'schau', [chapel[0] - 1.5, chapel[1] + 1.65]], 'wounded:0': [4.7, 'schau', '@brother'],
      },
    },
    {
      art: 'auge', ort: [chapel[0] + 0.19, chapel[1], -0.52], scharf: '@brother', sieht: ['brother'], dauer: 7.3, aus: 1, blende: 0.07,
      stell: [{ d: 4.44, k: 0.73, h: 0.68, mm: 74 }, { d: 4.73, k: 0.58, h: 0.33, mm: 78 }],
      who: 'schreiberin', name: 'Die Schreiberin', txt: [
        { wenn: { k: 'buch', b: 'kap2.karren', v: 'gefahren' }, txt: 'Der Mann mit dem Reisig fährt weiter. Zwei Schläge Vorsprung fehlen euch jetzt. Reicht es bis Elbing?' },
        { wenn: { k: 'buch', b: 'kap2.karren', v: 'gebunden' }, txt: 'Drei Schläge Vorsprung für euch. Dem Mann am Baum hat Hedwig ihre Decke dagelassen.' },
        { txt: 'Hedwig wartet auf eure Antwort. Lasst ihr den Mann mit dem Reisig fahren oder haltet ihr ihn fest?' },
      ],
      tu: { brother: [1.2, 'tu', 'pray'] },
    },
  ],
};
