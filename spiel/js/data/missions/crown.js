const courtyard = [130.4, 82.8, Math.PI / 2];
const rings = [128.5, 77, 0];

export default {
  n: 'Der Platz am Ofen', platz: 'abgang', buehne: courtyard, umkreis: 12,
  zaehl: 'Firnegg, {monat} {jahr} · Die Mauerkrone',
  licht: { stunde: 17.45 }, wetter: { k: 'clear', a: 0 }, nebel: 0,
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [1.73, -0.88] },
    lord: { wer: 'herr', ort: [0.83, -0.02] },
    girl: { kind: 'child', sd: 0.254, ort: [-1.57, -0.34] },
    boy: { kind: 'child', sd: 0.902, ort: [-0.4, 0.12] },
    goose: { kind: 'goose', sd: 0.27, ort: [-1.3, 1.18], tempo: 0.53 },
  },
  bilder: [
    {
      art: 'auge', ort: courtyard, sieht: ['girl', 'boy', 'goose'], scharf: '@boy', dauer: 6.5, blende: 0.08,
      stell: [{ d: 6.7, s: 0.86, k: 0.7, h: 0.38, zs: 1.26, mm: 69 }, { d: 6.35, s: 0.12, k: 0.62, h: 0.39, zs: 0.85, mm: 69 }],
      who: 'beraterin', txt: 'Da sind die beiden aus Zinnwart. Der Kleine lag damals in der Wiege.',
      tu: {
        goose: [['geh', [131.5, 83.5], 0, null, 0], [4.85, 'schau', '@boy']],
        boy: [['schau', '@goose'], [2.4, 'schau', '@lord']],
        girl: [['schau', '@boy'], [3.7, 'schau', '@lord']],
        lord: ['schau', '@boy'], father: ['schau', '@boy'],
      },
    },
    {
      art: 'auge', ort: courtyard, sieht: ['boy', 'lord'], scharf: '@boy', dauer: 5.2, blende: 0.12,
      stell: [{ d: 5.66, g: 0.19, k: 0.56, h: 0.49, zs: -0.12, mm: 57 }, { d: 5.29, g: 0.26, k: 0.57, h: 0.52, zs: -0.16, mm: 57 }],
      who: 'spieler', spricht: 'lord', txt: 'Weißt du noch, Vater? Wir haben den Ofen dreimal versetzt.',
      tu: {
        lord: [2.1, 'schau', '@father'], boy: [3.4, 'schau', '@goose'],
        goose: ['geh', [131.5, 78.5], 0, null, 0],
      },
    },
    {
      art: 'auge', ort: courtyard, sieht: ['father', 'lord'], scharf: '@father', dauer: 5.9, blende: 0.1,
      stell: [{ d: 6.2, g: 0.26, k: 1.03, h: 0.71, zs: -1.03, mm: 62 }, { d: 5.94, g: 0.43, k: 0.91, h: 0.7, zs: -1.31, mm: 62 }],
      who: 'vater', spricht: 'father', txt: 'Zweimal. Beim dritten Mal haben wir die Wiege gedreht.',
      tu: {
        father: [['schau', '@lord'], [3.5, 'schau', '@boy']],
        goose: ['weg'],
        boy: [0.56, 'schau', '@girl'], girl: [1.65, 'schau', '@boy'],
        lord: [3.85, 'schau', '@boy'],
      },
    },
    {
      art: 'kran', ort: rings, sieht: [], dauer: 7.9, blende: 0, aus: 1, zaehl: '',
      stell: [{ d: 49, n: 0.48, g: -0.38, h: 3.2, mm: 36 }, { d: 98, n: 0.74, g: -0.28, h: 3.2, mm: 30 }],
      who: 'vater', txt: 'Deine Mutter hätte dich heute gern gesehen.',
      tu: { father: ['schau', '@lord'], lord: [1.2, 'schau', '@father'] },
    },
  ],
};
