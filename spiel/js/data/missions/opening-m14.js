const firnegg = [128.5, 79, 0];
const road = [119, 202.7, Math.PI / 2];
const verge = [119.6, 202.5, 0];
const square = [132.5, 202];

export default {
  n: 'Der zweite Ring', platz: 'auftakt', buehne: road, umkreis: 9,
  zaehl: 'Vor Firnegg, Frühling 1255 · Du führst das Aufgebot des Bundes.',
  licht: { stunde: 9.25 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-0.62, -0.3] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [-0.63, 2.08] },
    lord: { wer: 'herr', ort: [0.26, 0.83] },
    archers: { wer: 'archer', n: 3, versteckt: 1 },
  },
  bilder: [
    {
      art: 'kran', ort: firnegg, sieht: [], dauer: 6.1, blende: 0,
      stell: [{ d: 78, n: 0.53, g: -0.49, h: 3, mm: 31 }, { d: 62, n: 0.61, g: -0.38, h: 3, mm: 31 }],
      who: 'vater', txt: 'Siehst du den zweiten Ring? Als ich da oben stand, war ich so alt wie du jetzt.',
      tu: {
        father: ['schau', firnegg], lord: ['schau', firnegg], steward: ['schau', square],
      },
    },
    {
      art: 'auge', ort: verge, sieht: ['father', 'lord'], scharf: '@father', dauer: 4.75, blende: 0.14,
      stell: [{ d: 6.3, g: -0.61, k: 1.02, h: 0.65, zs: -0.55, mm: 60 }, { d: 5.75, g: -0.51, k: 0.87, h: 0.62, zs: -0.52, mm: 60 }],
      who: 'vater', spricht: 'father', txt: 'Lass mir ein Stück davon stehen, Kind.',
      tu: {
        father: [0.54, 'schau', '@lord'], lord: [1.26, 'schau', '@father'],
      },
    },
    {
      art: 'auge', ort: verge, sieht: ['steward', 'lord', 'father'], scharf: '@steward', dauer: 5.85, blende: 0.06,
      stell: [{ d: 6.43, s: 0.6, k: 0.98, h: 0.55, zs: 0.32, mm: 47 }, { d: 6.8, s: -1.02, k: 0.93, h: 0.56, zs: 0.61, mm: 47 }],
      who: 'beraterin', spricht: 'steward', txt: 'Wir können warten, bis Irmhild der Käse ausgeht. Der kommt von dort drüben.',
      tu: {
        steward: [['schau', '@lord'], [3.54, 'schau', square]],
        lord: [[0.66, 'schau', '@steward'], [4.1, 'schau', square]], father: [1.2, 'schau', '@steward'],
      },
    },
    {
      art: 'auge', ort: [121, 202.48, -1.34], sieht: ['lord'], scharf: '@lord', dauer: 6.6, aus: 1, blende: 0.04,
      stell: [{ d: 6.65, k: 1.14, h: 0.72, s: 0.04, mm: 36 }, { d: 5.95, k: 1.27, h: 0.76, s: 0.55, mm: 37 }],
      zaehl: 'Labenau · Gerwigs Burg liegt dahinter im Osten.',
      who: 'spieler', spricht: 'lord', txt: 'Ihr drei, nach Labenau! Haltet den Dorfplatz, bis dort unser Banner weht.',
      tu: {
        lord: ['schau', square],
        father: [1, 'schau', square], steward: ['schau', square],
        archers: [['stell', [[-1.86, 4.26], [-0.27, 4.05], [1.32, 3.92]]], ['schau', '@lord']],
        'archers:0': [1.65, 'geh', [132.5, 201.5], 0, null, 0],
        'archers:1': [1.95, 'geh', [132.5, 202.5], 0, null, 0],
        'archers:2': [2.25, 'geh', [132.5, 203.5], 0, null, 0],
      },
    },
  ],
};
