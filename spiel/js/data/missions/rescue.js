import { KERKER, SCHREIBSTUBE } from './kapitel3.js';

const cell = [KERKER[0] + 0.5, KERKER[1] + 2.65, 0];
const kitchenGate = [104.5, 65.5, 0];
const stairs = [kitchenGate[0] - 4, kitchenGate[1] + 3];
const courtyard = [kitchenGate[0], kitchenGate[1] + 4, 0];
const gateApproach = [kitchenGate[0] - 3.2, kitchenGate[1] + 2.4, 0];

export default {
  n: 'Der Griff', platz: 'mitte', sonst: 'blasen', buehne: cell, umkreis: 7,
  zaehl: 'Kargenstein · Dein Vater ist frei.',
  licht: { stunde: 23.2 }, nebel: 0,
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [0.35, 0.35, 3.93] },
    burga: { kind: 'peasantF', sd: 0.092, ort: [-0.57, -0.16] },
    escort: { wer: 'climber', nah: cell, ort: [-1.6, -0.02] },
    // The portrait stands in for the rescued engineer in the scene copy.
    engineer: { wer: 'engineer', versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: cell, scharf: '@father', sieht: ['father', 'burga'], dauer: 4.6, blende: 0.06,
      musik: 'intrigue', stark: 0.55,
      stell: [{ d: 5.85, g: 0.17, k: 0.85, h: 0.52, zs: 0.32, mm: 56 }, { d: 5.22, g: 0.09, k: 0.79, h: 0.59, zs: 0.21, mm: 62 }],
      who: 'raeuberin', spricht: 'burga', txt: 'Die Wache kommt, Meister! Was sucht Ihr denn noch?',
      tu: {
        father: [['tu', 'ill'], [2.4, 'ruhe'], [3.2, 'schau', '@burga']],
        burga: [['schau', '@escort'], [0.8, 'schau', '@father'], [1.05, 'tu', 'talk'], [2.4, 'ruhe']],
        escort: [['schau', kitchenGate], [1.2, 'geh', stairs, 0, null, 0]],
      },
    },
    {
      art: 'auge', ort: '@father', dauer: 6.5, blende: 0.16,
      stell: [{ d: 5.05, g: -0.78, k: 0.76, h: 0.73, zs: 0.14, mm: 165 }, { d: 4.8, g: -0.57, k: 0.78, h: 0.77, zs: 0.11, mm: 194 }],
      who: 'vater', spricht: 'father', txt: 'Meine Kelle. Den Griff hat mein Kind geschnitzt. Schief. Passt genau.',
      tu: { father: [['tu', 'frieren'], [3.8, 'ruhe']] },
    },
    {
      art: 'auge', ort: '@burga', dauer: 5.1, blende: 0.19,
      stell: [{ d: 4.85, g: 0.69, k: 0.83, h: 0.74, zs: -0.13, mm: 168 }, { d: 4.99, g: 0.88, k: 0.8, h: 0.71, zs: -0.03, mm: 155 }],
      who: 'raeuberin', spricht: 'burga', txt: 'Ich soll den Vater heimbringen. Von der Kelle war keine Rede.',
      tu: { burga: [[1.1, 'tu', 'talk'], [2.8, 'ruhe'], [3.6, 'schau', kitchenGate]], father: [4, 'schau', kitchenGate] },
    },
    {
      art: 'kran', ort: gateApproach, sieht: [], dauer: 7.3, blende: 0, aus: 1,
      zaehl: 'Kargenstein · Bring deinen Vater zu den Seilen im Südwesten.',
      stell: [{ d: 18.5, g: -0.12, n: 0.79, h: 0.18, mm: 32 }, { d: 21, g: 0.14, n: 0.63, h: 0.92, mm: 33 }],
      who: 'raeuberin', spricht: 'burga', txt: [
        { wenn: { k: 'flag', f: 'buch' }, txt: 'Das Buch haben wir. Zwei Kletterer aufs Küchentor im Norden! Los!' },
        { txt: 'Einer holt das Hauptbuch aus der Zehntscheune im Osten. Zwei aufs Küchentor im Norden!' },
      ],
      tu: {
        father: ['geh', courtyard, 0, [95.6, 72.1], 0],
        burga: [['stell', [-3.65, -2.35]], ['schau', SCHREIBSTUBE], [1.3, 'geh', courtyard, 0, null, 0.15]],
      },
    },
  ],
};
