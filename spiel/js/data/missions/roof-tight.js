export default {
  n: 'Es ist dicht', platz: 'abgang', buehne: 'dorf:rand', umkreis: 7,
  zaehl: 'Zinnwart, der erste Regen · {leute} Leute im Trockenen',
  licht: { stunde: 18.1 }, wetter: { k: 'storm', a: 0.7 }, nebel: 0, klang: 'regen',
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-0.95, -0.15] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [1.15, -0.55] },
    lord: { wer: 'herr', ort: [-0.15, -1.05] },
    goose: { kind: 'goose', sd: 0.27, ort: [0.65, 0.55], tempo: 0.65 },
  },
  bilder: [
    {
      art: 'auge', ort: 'dorf:rand', blick: 'kartentor:0', sieht: ['father', 'goose'], scharf: '@father', dauer: 7.4, blende: 0.1,
      stell: [{ d: 6.2, s: -0.35, k: 0.82, mm: 50 }, { d: 5.6, s: -0.1, k: 0.78, mm: 54 }],
      who: 'vater', spricht: 'father', txt: 'Hört ihr das auf den Schindeln? Alle unter Dach, und draußen im Hof steht nur noch die Gans.',
      tu: {
        father: [['schau', '@goose'], [2.5, 'schau', '@lord'], [3.0, 'tu', 'talk'], [5.5, 'ruhe']],
        goose: ['geh', 'dorf:rand', 2.4, 'kartentor:0'],
        steward: ['schau', '@father'],
        lord: ['schau', '@father'],
      },
    },
    {
      art: 'auge', ort: 'dorf:rand', blick: 'feuer', achse: 1, sieht: ['steward', 'lord'], scharf: '@steward', dauer: 7.6, blende: 0.12,
      stell: [{ d: 5.5, s: 0.25, k: 0.82, mm: 56 }, { d: 5.0, s: 0.05, k: 0.8, mm: 60 }],
      who: 'beraterin', spricht: 'steward', txt: 'Kein einziger Tropfen auf den Dielen. Ich habe die Hand unter den First gehalten und zweimal nachgezählt.',
      tu: {
        steward: [['stell', [0.55, -0.25, 2.7]], [0.8, 'tu', 'talk'], [5.2, 'ruhe']],
        lord: [['stell', [-0.65, -0.35, 3.4]], ['schau', '@steward']],
        father: ['weg'],
        goose: ['weg'],
      },
    },
    {
      art: 'kran', ort: 'burg', sieht: [], dauer: 8.0, aus: 1, blende: 0, zaehl: '', musik: 'peace', stark: 0.45,
      stell: [{ d: 34, g: -0.35, n: 0.48, h: 1.8, mm: 34 }, { d: 48, g: -0.18, n: 0.62, h: 2.2, mm: 32 }],
      who: 'spieler', spricht: 'lord', txt: [
        { wenn: { k: 'buch', f: 'm01.balken', n: 1 }, txt: 'Deine alten Hallenbalken tragen wieder ein Dach, Vater. Und die Nordseite mauern wir im nächsten Jahr zu.' },
        { txt: 'Vierundzwanzig Leute trocken am eigenen Feuer, Vater. Lass den Herbstregen kommen.' },
      ],
      tu: {
        lord: ['schau', 'burg'],
        steward: ['schau', 'burg'],
      },
    },
  ],
};
