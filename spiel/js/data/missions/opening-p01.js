const road = [58, 120, 0];
const eastGate = [134, 120, 0];

export default {
  n: 'Vor der Kanzlei', platz: 'auftakt', buehne: road, umkreis: 7,
  zaehl: 'Hofstatt, Frühling 1251 · Der Vogt fordert Standgeld.',
  licht: { stunde: 8.2 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    father: { kind: 'peasant', sd: 0.657, ort: [-0.495, -1.02, -Math.PI] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [0.54, -1.12, -Math.PI] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [1.71, -2.02] },
    lord: { wer: 'herr', ort: [0, -0.07, 0], tempo: 1.05 },
    wagen: { kind: 'oxcart', sd: 0.3, ort: [-1.52, -1.94, 1.08] },
  },
  bilder: [
    {
      art: 'auge', ort: road, sieht: ['father', 'steward', 'lord', 'wagen'], scharf: '@father', dauer: 2.4, blende: 0.24,
      stell: [{ d: 7.4, g: 0.96, k: 0.80, h: 0.84, zs: -0.20, mm: 48 },
        { d: 6.4, g: 0.74, k: 0.82, h: 0.78, zs: -0.15, mm: 54 }],
      acting: { father: 'arrive', steward: 'waitQuiet', lord: 'listenQuiet' },
      tu: { utz: ['schau', '@wagen'] },
    },
    {
      art: 'auge', ort: '@father', sieht: ['father', 'lord'], scharf: '@father', dauer: 6.25, ab: 0.25, blende: 0.34,
      stell: [{ d: 4.9, g: 0.14, k: 0.85, h: 0.72, zs: -0.02, mm: 92 },
        { d: 4.5, g: 0.08, k: 0.87, h: 0.76, zs: -0.10, mm: 112 }],
      who: 'vater', spricht: 'father', txt: 'Sein Vogt lässt heute den Werkzeugwagen beschlagen, Kind. Nach elf Jahren warten.',
      acting: { father: 'protest', lord: 'listen' },
      tu: { utz: ['schau', '@wagen'] },
    },
    {
      art: 'auge', ort: '@steward', sieht: ['steward', 'lord'], scharf: '@steward', dauer: 6.45, ab: 0.25, blende: 0.36,
      stell: [{ d: 4.85, g: 0.18, k: 0.88, h: 0.74, zs: 0.08, mm: 96 },
        { d: 4.45, g: 0.12, k: 0.86, h: 0.78, zs: 0.12, mm: 114 }],
      who: 'beraterin', spricht: 'steward', txt: 'In der Kanzlei liegt eine vergessene Schenkung auf Zinnwart. Nehmt mich mit, ehe jemand nachzählt.',
      acting: { steward: 'confidence', lord: 'follow' },
      tu: { utz: [1.4, 'schau', '@steward'] },
    },
    {
      art: 'auge', ort: '@lord', sieht: ['lord'], scharf: '@lord', dauer: 3.35, ab: 0.65, blende: 0.36,
      stell: [{ d: 4.95, g: 0.12, k: 0.74, h: 0.86, zs: 0.06, mm: 102 },
        { d: 4.75, g: 0.18, k: 0.74, h: 0.84, zs: -0.06, mm: 114 }],
      who: 'spieler', spricht: 'lord', txt: 'Erst zu den Gesellen im Zunfthof.',
      acting: { lord: 'decision', father: 'watch', steward: 'wait' },
    },
    {
      art: 'kran', ort: eastGate, sieht: [], dauer: 5.2, ab: 0.2, aus: 1, blende: 0,
      musik: 'march', stark: 0.5,
      stell: [{ d: 62, g: -0.35, n: 0.50, h: 1.8, mm: 30 }, { d: 46, g: -0.15, n: 0.64, h: 1.5, mm: 34 }],
      zaehl: 'Hofstatt · Zunfthof im Norden, Osttor & Rauschach dahinter',
      who: 'spieler', txt: 'Dann über die Treppe aufs Osttor und hinaus ins Firngau.',
      tu: {
        lord: [['schau', eastGate], [0.8, 'geh', [60.8, 120], 0, null, 0]],
        utz: [['schau', eastGate], [1.1, 'geh', [61.5, 118.6], 0, null, 0]],
        father: [['schau', [80, 86]], [1.3, 'geh', [59.5, 119.4], 0, null, 0]],
        steward: [['schau', eastGate], [1.5, 'geh', [60.2, 120.2], 0, null, 0]],
      },
    },
  ],
};
