const spot = [62.5, 66.5, 0];
const hill = [62, 62, 0];

export default {
  n: 'Vier Wände im Morgenlicht', platz: 'abgang', buehne: spot, umkreis: 8,
  zaehl: 'Zinnwart, Frühling 1251 · Vier Wände über der Rauschach',
  licht: { stunde: 8.6 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-1.35, -0.35] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [1.45, -0.45] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [0.35, -1.35] },
    lord: { wer: 'herr', ort: [-0.25, 0.35] },
  },
  bilder: [
    {
      art: 'auge', ort: spot, sieht: ['father', 'lord'], scharf: '@father', dauer: 7.2, blende: 0.12,
      stell: [{ d: 6.4, g: -0.22, k: 0.82, h: 0.64, zs: -0.2, mm: 46 }, { d: 5.9, g: -0.1, k: 0.8, h: 0.62, zs: -0.15, mm: 48 }],
      who: 'vater', spricht: 'father', txt: 'Vierzig Jahre Regen, Kind, und kein einziger Eckstein hat nachgegeben. Hier stehen wir fest.',
      tu: {
        father: [['schau', hill], [1.4, 'schau', '@lord'], [2.0, 'tu', 'talk'], [5.2, 'ruhe']],
        lord: [['schau', hill], [1.8, 'schau', '@father']],
        steward: ['schau', '@lord'],
        utz: ['schau', '@father'],
      },
    },
    {
      art: 'auge', ort: spot, sieht: ['steward', 'utz', 'lord'], scharf: '@steward', dauer: 8.4, blende: 0.14,
      stell: [{ d: 6.8, s: 0.65, k: 0.78, h: 0.62, zs: -0.25, mm: 44 }, { d: 6.3, s: 0.25, k: 0.76, h: 0.6, zs: -0.2, mm: 46 }],
      who: 'beraterin', spricht: 'steward', txt: 'Fremder Sold, verschnürt mit einem schmalen blauen Seidenfaden. Jemand im Gau wusste vor uns, wohin wir ziehen.',
      tu: {
        steward: [['schau', '@lord'], [0.8, 'tu', 'talk'], [5.2, 'ruhe']],
        lord: ['schau', '@steward'],
        father: ['schau', '@steward'],
        utz: [['schau', '@steward'], [4.0, 'schau', '@lord']],
      },
    },
    {
      art: 'kran', ort: hill, sieht: [], dauer: 7.6, aus: 1, blende: 0, musik: 'peace', stark: 0.4,
      stell: [{ d: 38, g: -0.32, n: 0.52, h: 1.8, mm: 33 }, { d: 52, g: -0.14, n: 0.64, h: 2.1, mm: 32 }],
      who: 'spieler', spricht: 'lord', txt: [
        { wenn: { k: 'buch', f: 'p02.wiege', n: 1 }, txt: 'Holt die Familie mit der Wiege über die Furt herauf. Ab morgen decken wir unser eigenes Dach.' },
        { wenn: { k: 'buch', f: 'p02.kasse', n: 1 }, txt: 'Bringt den Werkzeugwagen und die erbeutete Truhe herauf. Ab morgen decken wir unser eigenes Dach.' },
        { txt: 'Bringt den Werkzeugwagen über die Furt herauf. Ab morgen decken wir unser eigenes Dach.' },
      ],
      tu: {
        lord: ['schau', hill],
        father: ['schau', hill],
      },
    },
  ],
};
