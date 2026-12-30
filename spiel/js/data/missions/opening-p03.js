const landing = [62, 112, 0];
const ruinHill = [62, 62, 0];

export default {
  n: 'Im Nebel vor Zinnwart', platz: 'auftakt', buehne: landing, umkreis: 7,
  zaehl: 'Vor Zinnwart, Frühling 1251 · Vier überwucherte Wände warten hinter dem Fluss.',
  licht: { stunde: 7.4 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    lord: { wer: 'herr', ort: [-0.9, -0.3] },
    father: { kind: 'peasant', sd: 0.657, ort: [-1.9, -1.2] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [1.4, -0.8] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [0.3, -1.4] },
  },
  bilder: [
    {
      art: 'kran', ort: ruinHill, sieht: [], dauer: 6.2, blende: 0,
      stell: [{ d: 52, g: -0.5, n: 0.52, h: 2.1, mm: 32 }, { d: 39, g: -0.28, n: 0.58, h: 1.8, mm: 33 }],
      who: 'vater', txt: 'Dort liegt Zinnwart im Frühnebel, Kind. Aber jemand wärmt sich bereits an unseren Steinen.',
      tu: {
        lord: ['schau', ruinHill],
        father: ['schau', ruinHill],
        steward: ['schau', ruinHill],
        utz: ['schau', [98, 95]],
      },
    },
    {
      art: 'auge', ort: landing, sieht: ['utz', 'lord', 'steward'], scharf: '@utz', dauer: 5.9, blende: 0.14,
      stell: [{ d: 7.2, g: 0.2, k: 0.8, h: 0.62, zs: 0.25, mm: 40 }, { d: 6.7, g: 0.08, k: 0.8, h: 0.62, zs: 0.2, mm: 42 }],
      who: 'burgwart', spricht: 'utz', txt: 'An der Hauptfurt warten Armbrüste. Weiter rechts liegt die flache Ostfurt völlig frei.',
      tu: {
        utz: [['schau', [98, 95]], [1.6, 'schau', '@lord']],
        lord: [['schau', '@utz'], [3.0, 'schau', [98, 95]]],
        steward: ['schau', '@utz'],
      },
    },
    {
      art: 'kran', ort: [80, 92, 0], sieht: [], dauer: 6.4, aus: 1, blende: 0,
      stell: [{ d: 48, g: -0.12, n: 0.55, h: 1.6, mm: 32 }, { d: 38, g: 0.08, n: 0.66, h: 1.5, mm: 33 }],
      zaehl: 'Zinnwart · Flussübergang und Hügel von Söldnern befreien',
      who: 'spieler', spricht: 'lord', txt: 'Wir nehmen den Umweg über die Ostfurt und fegen diesen Hof sauber. Danach gehört der Hügel uns.',
      tu: {
        lord: [['schau', [98, 95]], [1.4, 'geh', [64.5, 111], 0, null, 0]],
        father: ['schau', ruinHill],
      },
    },
  ],
};
