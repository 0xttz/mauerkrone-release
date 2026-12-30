const yard = [68.5, 167.5, 0];
const byGate = [67.5, 170.5];

export default {
  n: 'Bis zur Ernte', platz: 'auftakt', buehne: yard, umkreis: 9,
  zaehl: 'Lotrecht, Sommer {jahr} · 34 Wochen Frist',
  licht: { stunde: 7.95 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    korbinian: { kind: 'peasant', sd: 0.657, ort: [1.5, 0.23] },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [-1.4, 0.49] },
    ruler: { wer: 'herr', ort: [0, -0.2], tempo: 1.08 },
    mason: { kind: 'quarryman', sd: 0.342, ort: [1, 7], tempo: 0.94 },
    waiting: { kinds: ['farmerF', 'peasant'], sd: [0.283, 0.043], ort: [[-0.22, 6.35], [-1, 7.12]] },
  },
  bilder: [
    {
      art: 'auge', ort: [169.5, 68.5, -Math.PI / 2], sieht: [], dauer: 6, blende: 0.025,
      stell: [{ d: 4.9, s: 2.85, k: 1.2, h: 1.48, mm: 33 }, { d: 4.45, s: 1.45, k: 1.1, h: 1.18, mm: 36 }],
      who: 'beraterin', txt: 'Erfüllen wir Volkmars fünf Artikel nicht, kommt er mit dem Heer.',
    },
    {
      art: 'auge', ort: yard, sieht: ['korbinian', 'ruler'], scharf: '@korbinian', dauer: 7.3, blende: 0.21,
      zaehl: 'Zinnwart · {leute} Leute, Vorrat für {brotwochen} Wochen.',
      stell: [{ d: 7.1, g: 0.61, k: 0.98, h: 0.74, zs: -0.81, mm: 90 }, { d: 6.55, g: 0.53, k: 0.93, h: 0.72, zs: -0.77, mm: 99 }],
      who: 'vater', spricht: 'korbinian', txt: 'Mit dem da hab ich des Herzogs Halle gemauert, Kind. Elf Jahre haben wir auf den Lohn gewartet.',
      tu: {
        mason: [[0.45, 'geh', byGate, 0, null, 0], [5.4, 'schau', '@ruler']],
        waiting: ['schau', '@ruler'],
        korbinian: [['schau', '@mason'], [2.4, 'schau', '@ruler'], [5.7, 'schau', '@mason']],
        ruler: [['schau', '@korbinian'], [1.1, 'schau', '@mason'], [4.1, 'schau', '@korbinian']],
        mechthild: ['schau', '@mason'],
      },
    },
    {
      art: 'auge', ort: [69.22, 167.65, -1.79], sieht: ['mechthild', 'ruler'], scharf: '@mechthild', dauer: 5.9, blende: 0.66,
      stell: [{ d: 6.18, k: 1.02, h: 0.85, mm: 214 }, { d: 5.91, k: 0.95, h: 0.84, mm: 219 }],
      who: 'beraterin', spricht: 'mechthild', txt: 'Er fragt, ob wir mit den Abgaben bis zur Ernte warten können.',
      tu: {
        mechthild: [[1.1, 'schau', '@ruler'], [4.6, 'schau', '@waiting']],
        ruler: [[0.5, 'schau', '@mechthild'], [3.7, 'schau', '@mason']],
        'waiting:1': [1.5, 'schau', '@waiting:0'],
      },
    },
    {
      art: 'auge', ort: [67.55, 169.65, 1.2], sieht: ['ruler', 'mason'], scharf: '@ruler', dauer: 7, ab: 0.9, blende: 0.08, aus: 1,
      zaehl: 'Artikel eins · Vier Wochen am Stück mindestens 78 Stimmungspunkte.',
      stell: [{ d: 6.8, k: 0.94, h: 0.72, zs: 0.53, mm: 66 }, { d: 5.9, k: 0.86, h: 0.72, zs: -0.31, mm: 93 }],
      who: 'spieler', spricht: 'ruler', txt: 'Bis zur Ernte hat’s Zeit. Mechthild, senkt die Abgaben. Für alle.',
      tu: {
        ruler: [['geh', [67.5, 169.5], 0, null, 0], [2.7, 'schau', '@mason'], [3.55, 'schau', '@mechthild'], [5.1, 'schau', '@waiting']],
        mason: [[1.2, 'schau', '@ruler'], [2.6, 'schau', '@ruler']],
        mechthild: [2.6, 'schau', '@ruler'], korbinian: [3.4, 'schau', '@mason'],
        waiting: [5, 'schau', '@ruler'],
      },
    },
  ],
};
