const yard = [120, 132, 0];
const southField = [120, 146, 0];

export default {
  n: 'Vier Feuer', platz: 'mitte', sonst: 'blasen', buehne: yard, umkreis: 8,
  zaehl: 'Marktbrugg, vor dem Tau · Drinnen {leute} Leute, draußen {feinde}',
  licht: { stunde: 20.6, upperTorchScale: 0.28 }, wetter: { k: 'snow', a: 0.35 }, nebel: 0, klang: 'feuer',
  taten: [
    { a: 'camp', x: 172, z: 154 },
    { a: 'camp', x: 74, z: 154 },
    { a: 'camp', x: 178, z: 124 },
  ],
  leute: {
    korbinian: { kind: 'peasant', sd: 0.657, ort: [-1.35, 0.2] },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [1.25, -0.3] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [0.05, -0.95] },
  },
  bilder: [
    {
      art: 'auge', ort: yard, sieht: ['korbinian', 'utz'], scharf: '@korbinian', dauer: 6.6, blende: 0.12,
      stell: [{ d: 6.3, g: -0.25, k: 0.82, h: 0.64, zs: -0.18, mm: 48 }, { d: 5.8, g: -0.12, k: 0.8, h: 0.62, zs: -0.14, mm: 50 }],
      who: 'vater', spricht: 'korbinian', txt: 'Noch eine Frostnacht bis zum Tau, Kind. Der Mörtel friert, aber die Fuge hält.',
      tu: {
        korbinian: [['schau', '@utz'], [1.0, 'tu', 'talk'], [4.2, 'ruhe']],
        utz: ['schau', '@korbinian'],
        mechthild: ['schau', '@korbinian'],
      },
    },
    {
      art: 'auge', ort: yard, sieht: ['utz', 'mechthild'], scharf: '@utz', dauer: 6.8, blende: 0.12,
      stell: [{ d: 6.4, s: 0.55, k: 0.8, h: 0.64, zs: -0.2, mm: 46 }, { d: 5.9, s: 0.2, k: 0.78, h: 0.62, zs: -0.15, mm: 48 }],
      who: 'burgwart', spricht: 'utz', txt: 'Still mal. Da draußen am Hang brennt ein Feuer – und keins nach Irmhilds Ordnung.',
      tu: {
        utz: [['schau', [172, 154]], [1.5, 'schau', '@mechthild'], [2.0, 'tu', 'talk'], [4.6, 'ruhe']],
        mechthild: [['schau', '@utz'], [3.0, 'schau', [172, 154]]],
        korbinian: ['schau', [172, 154]],
      },
    },
    {
      art: 'kran', ort: southField, sieht: [], dauer: 6.4, blende: 0,
      stell: [{ d: 38, g: -0.24, n: 0.44, h: 2.2, mm: 33 }, { d: 54, g: 0.18, n: 0.52, h: 2.6, mm: 31 }],
      who: 'burgwart', txt: 'Zwei. Drei am Waldrand. Ich fange zur Sicherheit noch einmal von vorn an.',
      tu: {
        utz: ['schau', [74, 154]],
      },
    },
    {
      art: 'auge', ort: '@mechthild', dauer: 8.6, aus: 1, blende: 0.14, musik: 'peace', stark: 0.35,
      stell: [{ d: 5.2, g: 0.45, k: 0.8, h: 0.72, zs: -0.14, mm: 88 }, { d: 4.9, g: 0.34, k: 0.78, h: 0.73, zs: -0.1, mm: 94 }],
      who: 'beraterin', spricht: 'mechthild', txt: [
        { wenn: { k: 'buch', f: 'm07.scheune', n: 1 }, txt: 'Selbst Burgas Hund am Tor hat die Ohren gespitzt. Das ist der Bund – morgen steht Marktbrugg nicht mehr allein.' },
        { txt: 'Ich kenne diese Feuerstellen am Hang. Das ist der Bund – morgen steht Marktbrugg nicht mehr allein.' },
      ],
      tu: {
        mechthild: [['schau', '@utz'], [1.0, 'tu', 'talk'], [6.0, 'ruhe']],
      },
    },
  ],
};
