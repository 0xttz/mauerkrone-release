import { KAPITEL2 } from './kapitel2.js';

const delivery = KAPITEL2.find(m => m.id === 'm05').goals.find(goal => goal.k === 'near');
const yard = [delivery.x, delivery.z, -Math.PI / 2];

export default {
  n: 'Der Fuhrmann', platz: 'auftakt', buehne: 'tor',
  zaehl: 'Salzstraße, Sommer 1252 · Du führst Richenzas Geleit.',
  licht: { stunde: 9.1 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [-0.88, 4.4] },
    richenza: { kind: 'lady', sd: 0.38, ort: [0.79, 4.52] },
    cart: { kind: 'oxcart', ort: [4.1, 1.6, -Math.PI / 2], tempo: 1.15 },
    lord: { wer: 'herr', versteckt: 1 },
    spears: { wer: 'spearman', n: 3, versteckt: 1 },
    archers: { wer: 'archer', n: 3, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: 'tor', sieht: ['mechthild', 'richenza'], scharf: '@richenza', dauer: 6.4, blende: 0.035,
      stell: [{ d: 10.1, s: 1.1, k: 0.92, h: 0.63, zs: -0.52, mm: 37 }, { d: 9.72, s: 0.24, k: 0.92, h: 0.58, mm: 38 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Euer Fuhrmann fragt, wen wir vor den Räubern retten sollen. Ihn oder das Salz?',
      tu: {
        mechthild: [['schau', '@richenza'], [2.1, 'schau', '@cart'], [4.5, 'schau', '@richenza']],
        richenza: [['schau', '@mechthild'], [2.7, 'schau', '@cart']], cart: [0.2, 'geh', 'kartentor:1', 0, null, 0],
      },
    },
    {
      art: 'auge', ort: '@richenza', sieht: ['richenza', 'mechthild'], scharf: '@richenza', dauer: 5.2, blende: 0.11,
      stell: [{ d: 5.6, g: -1.1, k: 0.86, h: 0.67, zs: 0.66, mm: 67 }, { d: 5.4, g: -1.24, k: 0.86, h: 0.65, zs: 0.7, mm: 67 }],
      who: 'richenza', spricht: 'richenza', txt: 'Ihn natürlich. Mir hat noch kein Sack Salz ein Rad geflickt.',
      tu: { richenza: ['schau', '@mechthild'], mechthild: [4, 'schau', '@cart'] },
    },
    {
      art: 'kran', ort: yard, sieht: [], dauer: 6.5, zaehl: 'Handelshof vor Marktbrugg · Am Ende der Salzstraße',
      stell: [{ d: 26, g: 0.28, h: 1.2, n: 0.52, mm: 36 }, { d: 19, g: 0.04, h: 1.4, n: 0.34, mm: 35 }],
      who: 'richenza', txt: 'Drei Züge gehen nach Marktbrugg. Wenigstens dreizehn meiner Leute müssen durchkommen.',
    },
    {
      art: 'auge', ort: 'tor', sieht: ['lord'], scharf: '@lord', fest: {}, dauer: 6, blende: 0.04, aus: 1,
      zaehl: 'Bei deiner Burg · Zum Westtor am Kartenrand',
      stell: [{ d: 8.6, s: 0.36, k: 0.82, h: 0.58, mm: 42 }, { d: 9.6, s: -0.65, k: 0.88, h: 0.62, zs: -1, mm: 37 }],
      who: 'spieler', spricht: 'lord', txt: 'Speere und Bögen zum Westtor! Sichert den Weg, bevor die Karren kommen.',
      tu: {
        mechthild: ['weg'], richenza: ['weg'], cart: ['weg'],
        spears: [['stell', [[1, 1.55, 2.8], [0, 1.55, 2.8], [-1, 1.55, 2.8]]], [1.3, 'geh', 'kartentor:0']],
        archers: [['stell', [[1, 0, 2.8], [0, 0, 2.8], [-1, 0, 2.8]]], [2.4, 'geh', 'kartentor:0']],
        lord: [['stell', [-1.88, 2.88]], ['schau', '@spears'], [2.9, 'schau', 'kartentor:0']],
      },
    },
  ],
};
