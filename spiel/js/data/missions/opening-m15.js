// Die Leute warten auf dem Heerweg hinter der letzten Reihe der Schützen.
const weg = [72, 113, 0];
const furt = [72, 72];
const vormarsch = {};
// Zwei Glieder links und rechts der Straße. Jeder behält seine eigene Spur.
const glieder = Array.from({ length: 24 }, (_, i) => {
  const seite = i < 12 ? -1 : 1, reihe = Math.floor(i % 12 / 6);
  const x = seite * (2.1 + (i % 6) * 1.14), z = 96 + reihe * 1.55;
  vormarsch['spiesse:' + i] = [1.1 + reihe * 0.6 + i % 4 * 0.1, 'geh', [72 + x, z - 11], 0, null, 0];
  return [-x, z - weg[1], 0];
});

export default {
  n: 'Der erste Wagen', platz: 'auftakt', buehne: weg, umkreis: 5,
  zaehl: 'Lodenried, Herbst 1276 · 21 Jahre nach der Krönung',
  licht: { stunde: 8.15 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', nebel: 0,
  leute: {
    wagen: { kind: 'oxcart', ort: [-1.15, 2.25, -Math.PI / 2] },
    fuhrmann: { kind: 'peasant', sd: 0.469, ort: [1.25, 3.32] },
    kind: { kind: 'child', sd: 0.306, ort: [2.28, 3.76] },
    mutter: { kind: 'peasantF', sd: 0.092, ort: [2.95, 3.05] },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [-1, -0.5] },
    herr: { wer: 'herr', ort: [-2.4, -0.18] },
    spiesse: { wer: 'pikeman', n: glieder.length, ort: glieder },
  },
  bilder: [
    {
      art: 'auge', ort: [70.08, 116.42, 0], sieht: ['fuhrmann', 'kind', 'mutter'], scharf: '@kind',
      dauer: 5.7, blende: 0.12,
      stell: [{ d: 6.1, g: -0.15, k: 0.7, h: 0.57, mm: 66 }, { d: 5.65, g: 0.02, k: 0.63, h: 0.55, mm: 72 }],
      who: 'wagenmeister', spricht: 'fuhrmann', txt: 'Du allein? Nein, für deine Mutter ist auch noch Platz.',
      tu: {
        fuhrmann: [['schau', '@kind'], [1.94, 'schau', '@mutter']],
        kind: [['schau', '@fuhrmann'], [1.23, 'schau', '@mutter']],
        mutter: [['schau', '@fuhrmann'], [2.46, 'schau', '@kind'], [4.1, 'schau', '@fuhrmann']],
        mechthild: ['schau', '@fuhrmann'], herr: ['schau', '@kind'],
      },
    },
    {
      art: 'auge', ort: [73.65, 112.6, 0], sieht: ['mechthild', 'herr'], scharf: '@mechthild',
      dauer: 6.7, blende: 0.4,
      stell: [{ d: 5.5, g: 0.5, k: 0.86, h: 0.77, mm: 94 }, { d: 5.2, g: 0.38, k: 0.83, h: 0.78, mm: 99 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Wisst Ihr noch, wie mich die Kleine auf Zinnwart fragte, ob eine Wiege schwimmt?',
      tu: {
        mechthild: [['schau', '@herr'], [0.7, 'tu', 'talk'], [2.9, 'ruhe'], [4.1, 'schau', '@fuhrmann']],
        herr: [[0.45, 'schau', '@mechthild'], [5, 'schau', '@fuhrmann']],
      },
    },
    {
      art: 'auge', ort: [70.75, 116.32, -1.02], sieht: ['fuhrmann'], scharf: '@fuhrmann',
      dauer: 5.2, blende: 0.48,
      stell: [{ d: 5.6, k: 0.78, h: 0.73, zs: -0.09, mm: 122 }, { d: 5.36, k: 0.88, h: 0.84, zs: -0.14, mm: 158 }],
      who: 'beraterin', txt: 'In der Wiege lag ihr Bruder. Heute führt er die Wagen.',
      tu: {
        fuhrmann: [1.32, 'schau', '@kind'],
        kind: [['schau', '@fuhrmann'], [3.51, 'schau', '@wagen']], mutter: ['schau', '@fuhrmann'],
      },
    },
    {
      art: 'kran', ort: [72, 92, 0], sieht: [], dauer: 7.3, aus: 1, blende: 0,
      stell: [{ d: 35, n: 0.26, g: -0.26, h: 1.1, mm: 31 }, { d: 44, n: 0.56, g: -0.13, h: 1, mm: 31 }],
      zaehl: 'Die Furt von Lodenried · Das Aufgebot des Königs',
      who: 'spieler', txt: 'Spieße nach Norden bis ans Südufer! Schützen dahinter. Wir bringen die Leute heim.',
      tu: { herr: ['schau', furt], mechthild: [0.6, 'schau', furt], ...vormarsch },
    },
  ],
};
