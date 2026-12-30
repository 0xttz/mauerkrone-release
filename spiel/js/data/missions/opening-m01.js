const yard = [110.5, 120.5, 0];
const forestEdge = [129.5, 107, 0];

export default {
  n: 'Unter dem ersten Dach', platz: 'auftakt', buehne: yard, umkreis: 8,
  zaehl: 'Zinnwart, Frühling 1251 · Du bist achtzehn und stammst aus armem Landadel.',
  licht: { stunde: 7.6 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-2.46, -1.52] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [2.28, -0.65] },
    lord: { wer: 'herr', ort: [-1.12, -0.32], tempo: 1.1 },
    girl: { kind: 'child', sd: 0.254, ort: [1.32, 0.04] },
    goose: { kind: 'goose', sd: 0.27, ort: [2.6, 1.03, -1.57], tempo: 0.8 },
  },
  bilder: [
    {
      art: 'kran', ort: [110, 109, 0], sieht: [], dauer: 6.9, blende: 0,
      stell: [{ d: 56, g: -0.66, n: 0.5, h: 2.3, mm: 32 }, { d: 42, g: -0.45, n: 0.43, h: 2.1, mm: 32 }],
      who: 'vater', txt: 'Da hängt es, Kind. Das Wappen deiner Mutter. Jetzt fehlt uns bloß noch ein Dach.',
      tu: {
        lord: ['schau', 'burg'], father: ['schau', 'burg'],
        steward: ['schau', '@girl'], girl: ['schau', '@goose'],
      },
    },
    {
      art: 'auge', ort: yard, sieht: ['steward', 'girl', 'lord'], scharf: '@girl', dauer: 5.65, blende: 0.17,
      stell: [{ d: 6.9, s: 1.25, k: 0.69, h: 0.55, zs: -0.55, mm: 41 }, { d: 6.25, s: 0.3, k: 0.67, h: 0.54, zs: -0.46, mm: 41 }],
      who: 'beraterin', spricht: 'steward', txt: 'Bei Regen steht ihr Haus im Wasser. Sie hat mich gefragt, ob die Wiege ihres Bruders schwimmt.',
      tu: {
        goose: ['geh', [112.5, 121.5], 0, null, 0],
        girl: [[0.55, 'schau', '@lord']],
        steward: ['schau', '@lord'], father: [1.6, 'schau', '@girl'],
        lord: [[0.35, 'schau', '@girl'], [2.15, 'geh', [110.5, 120.5], 0, null, 0], [4.3, 'schau', '@girl']],
      },
    },
    {
      art: 'auge', ort: yard, sieht: ['girl', 'lord'], scharf: '@lord', dauer: 5.25, blende: 0.12,
      stell: [{ d: 5.35, g: -0.32, k: 0.59, h: 0.5, zs: -0.66, mm: 58 }, { d: 5.05, g: -0.17, k: 0.64, h: 0.52, zs: -0.66, mm: 58 }],
      who: 'spieler', spricht: 'lord', txt: 'Euer Haus kommt zuerst. Und für die Wiege lassen wir Platz am Ofen.',
      tu: {
        girl: ['schau', '@lord'], lord: ['schau', '@girl'],
        goose: ['geh', [116.5, 121.5], 0, null, 0],
        steward: [1.5, 'schau', '@girl'], father: [3.7, 'schau', forestEdge],
      },
    },
    {
      art: 'kran', ort: forestEdge, sieht: [], dauer: 6.1, aus: 1, blende: 0,
      stell: [{ d: 51, g: -0.08, n: 0.61, h: 1.7, mm: 32 }, { d: 34, g: 0.04, n: 0.76, h: 1.5, mm: 33 }],
      zaehl: 'Zinnwart · Drei Wohnhäuser bis zum Herbstregen',
      who: 'spieler', txt: 'Vater, schick zwei Holzfäller an den Waldrand vor der Ostmauer.',
      tu: { lord: ['schau', forestEdge], girl: ['geh', [105.5, 123.5], 0, null, 0] },
    },
  ],
};
