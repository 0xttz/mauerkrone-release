export default {
  n: 'Die Hände des Meisters', platz: 'mitte', sonst: 'blasen', buehne: 'dorf:rand',
  zaehl: '{ort}, im {monat}. {leute} Leute, Vorrat für {brotwochen} Wochen.',
  licht: { stunde: 18.8 }, wetter: { k: 'storm', a: 0.82 }, klang: 'regen', nebel: 0, musik: null,
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-0.38, -0.02, 0.8], traegt: 'wood', gang: 'carry' },
    steward: { kind: 'peasantF', sd: 0.535, ort: [0.5, -0.1, -2.35] },
  },
  bilder: [
    {
      art: 'auge', ort: 'dorf:rand', blick: 'kartentor:0', scharf: '@father', dauer: 5.8,
      stell: [{ d: 4.85, s: -0.48, k: 0.9, mm: 53 }, { d: 4, s: -0.18, k: 0.86, mm: 57 }],
      who: 'vater', spricht: 'father', ab: 1, txt: 'Mechthild! Greift zu! Ich spür die Finger nicht mehr.',
      tu: {
        father: ['geh', 'dorf:rand', 3.8, 'kartentor:0'],
        steward: [['schau', '@father'], [2.2, 'schau', '@father'], [3.7, 'schau', '@father'], [4.4, 'tu', 'talk']],
      },
    },
    {
      art: 'auge', ort: 'dorf:rand', blick: 'feuer', achse: 1, scharf: '@steward', sieht: ['father', 'steward'], dauer: 7.6, blende: 0.08,
      stell: [{ d: 4.5, s: 0.13, k: 0.8, mm: 67 }, { d: 4.14, s: -0.08, k: 0.76, mm: 73 }],
      who: 'beraterin', spricht: 'steward', txt: [
        { wenn: { k: 'food', n: 100, below: true }, txt: 'Ans Feuer, Meister! Für hundert Portionen reicht’s noch nicht. Ein Krautgarten am Speicher wär gut.' },
        { txt: 'Ans Feuer, Meister! Hundert Portionen haben wir beisammen. Eine davon esst Ihr jetzt.' },
      ],
      tu: {
        father: [['stell', [0.57, 0.12, -2.15]], ['traegt', null], ['tu', 'frieren'], [4.8, 'schau', 'feuer']],
        steward: [['stell', [-0.48, -0.15, 2.6]], ['traegt', 'wood'], [3.6, 'schau', 'feuer']],
      },
    },
    {
      art: 'auge', ort: '@father', dauer: 7.6, aus: 1,
      stell: [{ d: 4.2, g: -0.57, k: 0.79, h: 0.71, zs: 0.17, mm: 106 }, { d: 3.98, g: -0.44, k: 0.77, h: 0.73, zs: 0.12, mm: 115 }],
      who: 'vater', spricht: 'father', txt: [
        { wenn: { k: 'all', of: [{ k: 'goods', g: 'wood', n: 60, below: true }, { k: 'build', b: 'woodcutter', n: 2, below: true }] }, txt: 'Kind, zwei Holzfäller am Waldrand wären mir lieb. Dann muss dein Vater nicht wieder raus.' },
        { wenn: { k: 'build', b: 'house', n: 3, below: true }, txt: 'Kind, erst die drei Wohnhäuser. Acht Holz für jedes. Die Halle kann warten.' },
        { wenn: { k: 'goods', g: 'wood', n: 60, below: true }, txt: 'Die Wohnhäuser stehen, Kind. Jetzt lass das Holz liegen, bis wir sechzig für den Dachstuhl haben.' },
        { wenn: { k: 'people', n: 24, below: true }, txt: 'Platz ist da, Kind. Halt die Abgaben niedrig. Dann spricht sich herum, dass man hier leben kann.' },
        { txt: 'Die Häuser stehen. Das Holz reicht auch. Was muss ich jetzt noch tun, Kind? Ach ja. Ans Feuer.' },
      ],
      tu: {
        father: [['stell', [-0.5, 0, 0.42]], ['tu', 'frieren'], [2.8, 'tu', 'talk'], [4.6, 'ruhe'], [5.35, 'schau', 'feuer']],
        steward: ['weg'],
      },
    },
  ],
};
