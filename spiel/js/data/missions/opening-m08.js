const doorstep = [73.75, 102.85, Math.PI];
const yard = (x, z) => [doorstep[0] + x, doorstep[1] + z, 0];
const well = [86, 101, 0];

export default {
  n: 'Der Eimer', platz: 'auftakt', buehne: doorstep,
  zaehl: 'Am Rand der Kohlstatt, Sommer 1253 · Das Fieber ist im Dorf.',
  licht: { stunde: 8.5 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'still',
  leute: {
    thatcher: { kind: 'peasant', sd: 0.043, ort: [0.83, 0, -0.55], haltung: 'ill' },
    boy: { kind: 'child', sd: 0.254, ort: [0.05, 0.22, -0.7] },
    korbinian: { kind: 'peasant', sd: 0.657, ort: [-0.88, 0.12, 0.8], traegt: 'bucket' },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [1.82, 0.27, -0.8] },
    lord: { wer: 'herr', ort: [2.94, -0.52, -1.5], tempo: 1.14 },
  },
  bilder: [
    {
      art: 'auge', ort: yard(0, 0), scharf: '@boy', sieht: ['korbinian', 'boy', 'thatcher'], dauer: 5.9, blende: 0.12,
      stell: [{ d: 5.3, k: 0.79, h: 0.49, s: -0.32, mm: 67 }, { d: 4.85, k: 0.71, h: 0.48, s: 0.24, mm: 67 }],
      who: 'vater', spricht: 'korbinian', txt: 'Der Bub hat mir den Eimer gebracht. „Mein Vater brennt“, hat er gesagt.',
      tu: {
        boy: [['schau', '@korbinian'], [2.7, 'schau', '@thatcher']],
        korbinian: [['schau', '@boy'], [3.5, 'schau', '@thatcher']],
        mechthild: ['schau', '@thatcher'], lord: ['schau', '@boy'],
      },
    },
    {
      art: 'auge', ort: yard(0.45, 0), scharf: '@thatcher', sieht: ['boy', 'thatcher'], dauer: 5.9, blende: 0.94,
      stell: [{ d: 5.55, k: 0.76, h: 0.48, g: -1.04, mm: 184 }, { d: 5.32, k: 0.7, h: 0.4, g: -1.06, mm: 201 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Gestern hat er noch mein Dach gedeckt. Heut kennt er den Buben nimmer.',
      tu: { boy: [1.4, 'tu', 'pray'], mechthild: [2.4, 'schau', '@boy'], korbinian: [4.5, 'schau', '@lord'] },
    },
    {
      art: 'auge', ort: yard(2.45, 0.25), scharf: '@lord', sieht: ['mechthild', 'lord'], dauer: 4.4, blende: 0.17,
      stell: [{ d: 5.95, g: -0.94, k: 0.94, h: 0.68, zs: 0.16, mm: 82 }, { d: 5.65, g: -0.9, k: 0.84, h: 0.67, zs: 0.15, mm: 82 }],
      who: 'spieler', spricht: 'lord', txt: 'Vater, bleib bei den beiden. Ich hol die Heilerin.',
      tu: { lord: [['schau', '@korbinian'], [3.6, 'schau', well]], mechthild: [1.8, 'schau', '@lord'] },
    },
    {
      art: 'kran', ort: well, sieht: [], dauer: 6.7, aus: 1, blende: 0,
      stell: [{ d: 13, g: -0.43, n: 0.5, h: 0.92, mm: 38 }, { d: 31, g: -0.14, n: 0.68, h: 1.15, mm: 34 }],
      zaehl: 'Kohlstatt · Ein Brunnen für das ganze Dorf.',
      who: 'beraterin', spricht: 'mechthild', txt: 'Wenn Hiltrud Feuer legt, ist der Weg zu weit. Lasst bei den Höfen noch zwei Brunnen graben.',
      tu: { lord: ['geh', well, 0, null, 0], mechthild: [1.05, 'schau', well], korbinian: ['schau', '@boy'] },
    },
  ],
};
