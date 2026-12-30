const camp = [72, 176, Math.PI];
const approach = [72, 173, 0];

export default {
  n: 'Fünf nach Mittag', platz: 'mitte', sonst: 'blasen', buehne: camp, umkreis: 7,
  zaehl: 'Labenau, fünf nach Mittag · Vor dem Südtor',
  licht: { stunde: 12.15 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [0.1, 0] },
    vogt: { kind: 'steward', pl: 1, sd: 0.72, ort: [-1.35, 0.35] },
    knechte: { kinds: ['axeman', 'axeman'], pl: 1, sd: [0.18, 0.61], ort: [[1.35, -0.4], [0.75, -1.25]] },
  },
  bilder: [
    {
      art: 'kran', ort: approach, sieht: [], dauer: 7.5, blende: 0,
      musik: 'intrigue', stark: 0.65,
      stell: [{ d: 32, g: 0.14, n: 0.48, h: 1.9, mm: 34 }, { d: 24, g: -0.04, n: 0.4, h: 1.6, mm: 35 }],
      who: 'burgwart', txt: 'Herr – die Axtkämpfer im Lager treten hinter Euren Vater! Keiner von denen schaut auf sein Lot!',
      tu: {
        knechte: ['schau', '@father'],
        vogt: ['schau', '@father'],
      },
    },
    {
      art: 'auge', ort: camp, sieht: ['father', 'vogt'], scharf: '@vogt', dauer: 9.6, blende: 0.12,
      stell: [{ d: 6.3, g: -0.24, k: 0.82, h: 0.66, zs: -0.15, mm: 48 }, { d: 5.8, g: -0.12, k: 0.8, h: 0.64, zs: -0.12, mm: 50 }],
      who: 'ortlieb', spricht: 'vogt', txt: 'Unser Vertrag galt bis Mittag. Es ist fünf nach. Meister Korbinian behalte ich als Pfand für Außenstände seit 1243, zuzüglich Staub.',
      tu: {
        vogt: [['schau', '@father'], [1.0, 'tu', 'talk'], [7.2, 'ruhe']],
        father: ['schau', '@vogt'],
      },
    },
    {
      art: 'auge', ort: '@father', dauer: 7.9, aus: 1, blende: 0.14,
      stell: [{ d: 5.3, g: 0.52, k: 0.8, h: 0.72, zs: -0.15, mm: 88 }, { d: 5.0, g: 0.38, k: 0.78, h: 0.73, zs: -0.12, mm: 94 }],
      who: 'vater', spricht: 'father', txt: 'Zieh das Gatter hoch, Kind! Die zwei Kiesel hab ich in der Tasche – halt du die Dörfer und das Korn!',
      tu: {
        father: [['tor', 'zu'], [0.8, 'tu', 'talk'], [4.6, 'ruhe']],
      },
    },
  ],
};
