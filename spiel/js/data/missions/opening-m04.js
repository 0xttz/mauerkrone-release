// Lautenbruck's south gate, then the open ground in front of our own camp.
const southGate = [158.5, 81.5, 0];
const council = [60.5, 184.5, 0];
const formation = [[2.3, -1.4], [0, -2.35], [-2.26, -1.5]];

export default {
  n: 'Zwölf Teller', platz: 'auftakt', buehne: council,
  zaehl: 'Lautenbruck, Frühling 1252 · Vor Meinlohs Südtor',
  licht: { stunde: 16.4 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    warden: { kind: 'guard', sd: 0.657, ort: [1.22, -0.36] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [-0.89, -0.33] },
    lord: { wer: 'herr', ort: [0.14, 0.4] },
    crew: { wer: 'engineer', n: 3, ort: formation, dreh: Math.PI, tempo: 1.1, versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: southGate, sieht: [], dauer: 5.8, blende: 0,
      stell: [{ d: 15.6, g: -0.3, h: 2.85, k: 1.2, mm: 35 }, { d: 11.6, g: -0.15, h: 2.08, k: 1.1, mm: 35 }],
      who: 'meinloh', ab: 0.5, txt: 'Am Südtor schaut der Feind uns zu. Koch, stell zwölf Teller mehr dazu!',
    },
    {
      art: 'auge', ort: council, scharf: '@warden', sieht: ['warden', 'lord'], dauer: 5.6, blende: 0.08,
      zaehl: 'Bei deinem Aufgebot · Noch gilt die Fehde.',
      stell: [{ d: 5.95, g: 0.26, k: 0.78, h: 0.68, zs: -0.05, mm: 81 }, { d: 5.65, g: 0.39, k: 0.74, h: 0.7, zs: -0.04, mm: 80 }],
      who: 'burgwart', spricht: 'warden', txt: 'Dreimal ist er gegen uns angerannt. Jetzt lädt er uns zu Tisch?',
      tu: {
        warden: [['schau', '@lord'], [4.15, 'schau', '@steward']],
        lord: ['schau', '@warden'], steward: ['schau', '@warden'],
      },
    },
    {
      art: 'auge', ort: council, scharf: '@steward', sieht: ['steward', 'lord'], dauer: 5.55, blende: 0.14,
      stell: [{ d: 5.5, g: 0.52, k: 0.8, h: 0.73, zs: 0.67, mm: 80 }, { d: 5.3, g: 0.42, k: 0.8, h: 0.7, zs: 0.67, mm: 80 }],
      who: 'beraterin', spricht: 'steward', txt: 'Hört ihn an. Vielleicht können heute Abend alle nach Hause.',
      tu: { steward: [3.3, 'schau', '@lord'], lord: ['schau', '@steward'] },
    },
    {
      art: 'auge', ort: council, scharf: '@crew', sieht: ['warden', 'lord', 'crew'], dauer: 6.9, blende: 0.04, aus: 1,
      stell: [{ d: 7.7, k: 0.92, h: 0.56, s: 1.6, mm: 41 }, { d: 7.2, k: 0.89, h: 0.56, s: 0.3, mm: 41 }],
      who: 'spieler', spricht: 'lord', txt: 'Utz, lasst drei Rüstmeister einen Widder bauen. Am Südtor warten wir auf sein Wort.',
      tu: {
        warden: [['schau', '@lord'], [1.7, 'schau', '@crew']],
        lord: [['schau', '@warden'], [2.4, 'schau', '@crew']], steward: [3.2, 'schau', '@crew'],
        crew: [['stell', formation], ['geh', council, 3.9, 'tor'], [5.6, 'schau', '@lord']],
      },
    },
  ],
};
