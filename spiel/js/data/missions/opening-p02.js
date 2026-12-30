const campSpot = [28, 128, 0];
const fordSpot = [78, 128, 0];

export default {
  n: 'Durch die Klamm', platz: 'auftakt', buehne: campSpot, umkreis: 7,
  zaehl: 'Rauschachklamm, Frühling 1251 · Mit kleinem Gefolge auf dem Passweg ins Firngau.',
  licht: { stunde: 9.1 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    lord: { wer: 'herr', ort: [-0.9, -0.4] },
    father: { kind: 'peasant', sd: 0.657, ort: [-1.8, -1.4] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [1.3, -0.7] },
    utz: { kind: 'guard', pl: 0, sd: 0.324, ort: [0.3, -1.5] },
  },
  bilder: [
    {
      art: 'auge', ort: campSpot, sieht: ['steward', 'lord', 'utz'], scharf: '@steward', dauer: 5.8, blende: 0.14,
      stell: [{ d: 7.2, g: -0.22, k: 0.82, h: 0.64, zs: -0.35, mm: 40 }, { d: 6.7, g: -0.1, k: 0.8, h: 0.62, zs: -0.25, mm: 42 }],
      who: 'beraterin', spricht: 'steward', txt: 'Die Klamm teilt sich hinter dem Bach. Meinlohs Späher stehen schon am Ausgang im Osten.',
      tu: {
        steward: [['schau', '@lord'], [0.7, 'tu', 'talk'], [3.3, 'ruhe']],
        lord: ['schau', '@steward'],
        father: ['schau', '@lord'],
        utz: ['schau', fordSpot],
      },
    },
    {
      art: 'auge', ort: campSpot, sieht: ['father', 'lord'], scharf: '@father', dauer: 5.6, blende: 0.14,
      stell: [{ d: 6.4, g: 0.35, k: 0.85, h: 0.68, zs: 0.2, mm: 48 }, { d: 6.0, g: 0.2, k: 0.84, h: 0.66, zs: 0.18, mm: 50 }],
      who: 'vater', spricht: 'father', txt: 'Im Norden hängen Siedler mit einer Wiege fest. Unten sitzt Ortliebs Zöllner. Such dir aus, wer dich zuerst braucht.',
      tu: {
        father: ['schau', '@lord'],
        lord: [['schau', '@father'], [2.5, 'schau', [136, 62]]],
      },
    },
    {
      art: 'kran', ort: fordSpot, sieht: [], dauer: 6.6, aus: 1, blende: 0,
      stell: [{ d: 48, g: -0.18, n: 0.56, h: 1.6, mm: 31 }, { d: 36, g: 0.05, n: 0.68, h: 1.5, mm: 33 }],
      zaehl: 'Rauschachklamm · Spieße voran über die Furt',
      who: 'spieler', spricht: 'lord', txt: 'Spieße vorn an den Bach, den Feldscher dahinter. Und keine unnötige Lücke zwischen den Reihen.',
      tu: {
        lord: [['schau', fordSpot], [1.2, 'geh', [30.5, 128], 0, null, 0]],
        utz: ['schau', fordSpot],
      },
    },
  ],
};
