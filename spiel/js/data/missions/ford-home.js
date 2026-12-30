const fordBank = [72, 82, Math.PI];
const northRoad = [72, 68, 0];

export default {
  n: 'Die offene Furt', platz: 'abgang', buehne: fordBank, umkreis: 7,
  zaehl: 'Lodenried, Herbst 1276 · Die Straße nach Norden ist frei',
  licht: { stunde: 16.9 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    wagen: { kind: 'oxcart', ort: [-1.35, 1.55, Math.PI / 2] },
    fuhrmann: { kind: 'peasant', sd: 0.469, ort: [0.85, 0.55] },
    mutter: { kind: 'peasantF', sd: 0.092, ort: [1.95, 1.15] },
    kind: { kind: 'child', sd: 0.306, ort: [1.35, 1.85] },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [2.65, -0.85] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [0.35, -1.25] },
    herr: { wer: 'herr', ort: [-0.35, -0.15] },
  },
  bilder: [
    {
      art: 'auge', ort: fordBank, sieht: ['fuhrmann', 'mutter', 'kind'], scharf: '@fuhrmann', dauer: 7.0, blende: 0.12,
      stell: [{ d: 6.4, g: -0.18, k: 0.78, h: 0.62, zs: -0.2, mm: 48 }, { d: 5.9, g: -0.06, k: 0.76, h: 0.6, zs: -0.15, mm: 50 }],
      who: 'wagenmeister', spricht: 'fuhrmann', txt: 'Die Furt trägt, Herr! Noch vor dem Dunkelwerden sind die Wagen drüben am Fährhof.',
      tu: {
        fuhrmann: [['schau', '@herr'], [1.2, 'tu', 'talk'], [4.6, 'ruhe']],
        mutter: ['schau', '@fuhrmann'],
        kind: ['schau', '@wagen'],
        mechthild: ['schau', '@fuhrmann'],
        utz: ['schau', '@fuhrmann'],
        herr: ['schau', '@fuhrmann'],
      },
    },
    {
      art: 'auge', ort: fordBank, sieht: ['utz', 'herr'], scharf: '@utz', dauer: 7.8, blende: 0.14,
      stell: [{ d: 6.1, s: 0.45, k: 0.8, h: 0.66, zs: -0.18, mm: 52 }, { d: 5.7, s: 0.15, k: 0.78, h: 0.64, zs: -0.14, mm: 54 }],
      who: 'burgwart', spricht: 'utz', txt: 'Mit einem einzigen Karren sind wir damals aus Hofstatt losgezogen. Heute rollt hier ein halber Gau vorbei.',
      tu: {
        utz: [['schau', '@herr'], [0.8, 'tu', 'talk'], [5.0, 'ruhe']],
        herr: [['schau', '@utz'], [3.8, 'schau', northRoad]],
        mechthild: ['schau', '@utz'],
      },
    },
    {
      art: 'auge', ort: '@mechthild', dauer: 8.2, blende: 0.16,
      stell: [{ d: 5.2, g: 0.05, k: 0.82, h: 0.74, zs: 0.1, mm: 88 }, { d: 4.9, g: -0.05, k: 0.8, h: 0.75, zs: 0.08, mm: 94 }],
      who: 'beraterin', spricht: 'mechthild', txt: [
        { wenn: { k: 'buch', f: 'm07.scheune', n: 1 }, txt: 'Burgas Schützen winken schon vom Nordufer. Ich klappe das Buch jetzt zu – heute Abend geht alles auf.' },
        { txt: 'Drüben am Fährhof steigt schon der erste Rauch auf. Ich klappe das Buch jetzt zu – heute Abend geht alles auf.' },
      ],
      tu: {
        mechthild: [['schau', '@herr'], [1.0, 'tu', 'talk'], [5.4, 'ruhe']],
      },
    },
    {
      art: 'kran', ort: northRoad, sieht: [], dauer: 7.2, aus: 1, blende: 0, zaehl: '', musik: 'peace', stark: 0.55,
      stell: [{ d: 28, g: -0.18, n: 0.62, h: 2.2, mm: 33 }, { d: 34, g: 0.08, n: 0.72, h: 2.5, mm: 31 }],
      who: 'spieler', spricht: 'herr', txt: 'Damals suchten wir vier Wände gegen den Regen. Heute hält unser Friede die Straße offen.',
      tu: {
        fuhrmann: ['geh', northRoad, 0, null, 0],
        herr: ['schau', northRoad],
      },
    },
  ],
};
