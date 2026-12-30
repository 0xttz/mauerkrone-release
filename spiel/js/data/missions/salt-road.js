export default {
  n: 'Die dritte Kerbe', platz: 'mitte', sonst: 'blasen',
  zaehl: 'Marktbrugg · {monat} {jahr}',
  licht: { stunde: 16.5 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'still',
  buehne: [176, 97.6, Math.PI], umkreis: 9,
  leute: {
    bartel: { kind: 'trader', sd: 0.43, ort: [0.9, 0, -0.75] },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [-0.9, 0, 0.8] },
    porter: { kind: 'carter', sd: 0.3, ort: [2.05, 1.28], gang: 'carry', traegt: 'loot', tempo: 1.15 },
  },
  bilder: [
    {
      art: 'auge', ort: [176, 97.6, 0], sieht: ['bartel', 'mechthild'], dauer: 6.4,
      stell: [{ d: 5.9, g: -0.2, k: 1.82, h: 0.62, mm: 54 }, { d: 5.35, g: 0.02, k: 1.55, h: 0.67, mm: 57 }],
      who: 'kaufmann', spricht: 'bartel', txt: 'Den Sack ins Trockene! Bei dem Preis für Salz kauf ich ungern Wasser.',
      tu: {
        porter: ['geh', [172.8, 95.2, 0], 0, null, 0],
        bartel: [['schau', '@porter'], [0.4, 'tu', 'talk'], [1.65, 'schau', '@porter'], [2.7, 'ruhe'], [3.7, 'schau', '@mechthild']],
        mechthild: [['schau', '@porter'], [1.35, 'schau', '@bartel']],
      },
    },
    {
      art: 'auge', ort: '@mechthild', dauer: 6.5, blende: 0.1,
      stell: [{ d: 4.7, g: -0.89, k: 0.89, h: 0.74, zs: 0.13, mm: 124 }, { d: 4.3, g: -0.96, k: 0.85, h: 0.75, zs: 0.13, mm: 124 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Zwei Kerben auf Eurem Holz, Bartel? Auf meinem sind drei. Eine für jeden Zug.',
      tu: { mechthild: [['tu', 'talk'], [5.4, 'ruhe']], porter: ['weg'] },
    },
    {
      art: 'auge', ort: '@bartel', dauer: 6.2, blende: 0.12, aus: 1,
      stell: [{ d: 4.85, g: 0.76, k: 0.9, h: 0.76, zs: -0.18, mm: 154 }, { d: 4.45, g: 0.59, k: 0.86, h: 0.77, zs: -0.12, mm: 154 }],
      who: 'kaufmann', spricht: 'bartel', txt: 'Zwei hab ich bezahlt. Beim dritten werd ich bezahlt. Fürs Wegschauen.',
      tu: { bartel: [[0.8, 'tu', 'talk'], [2.8, 'ruhe'], [4.1, 'schau', [172.8, 95.2, 0]]] },
    },
  ],
};
