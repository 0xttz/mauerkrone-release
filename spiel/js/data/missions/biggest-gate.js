const road = [113, 140, Math.PI];
const castle = [110.5, 118, 0];

export default {
  n: 'Das größte Tor', platz: 'mitte', sonst: 'blasen', buehne: road, umkreis: 7,
  zaehl: 'Zinnwart, im {monat} {jahr} · Herr Meinloh vor der Südstraße',
  licht: { stunde: 15.8 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    meinloh: { kind: 'courtier', pl: 1, sd: 0.21, ort: [-0.55, 0] },
    spielmann: { kind: 'minstrel', sd: 0.44, ort: [1.15, -0.45], haltung: 'lute' },
    knecht: { kind: 'maceman', pl: 1, sd: 0.35, ort: [-1.85, -0.85] },
  },
  bilder: [
    {
      art: 'auge', ort: road, sieht: ['meinloh', 'spielmann'], scharf: '@meinloh', dauer: 6.8, blende: 0.12,
      stell: [{ d: 6.5, g: -0.18, k: 0.82, h: 0.64, zs: -0.2, mm: 46 }, { d: 5.9, g: -0.06, k: 0.8, h: 0.62, zs: -0.15, mm: 48 }],
      who: 'meinloh', spricht: 'meinloh', txt: 'Herr Meinloh naht, vernehmt den Schritt! Er bringt auch seine Laute mit.',
      tu: {
        meinloh: [['schau', castle], [2.2, 'tu', 'talk'], [5.0, 'ruhe']],
        spielmann: ['schau', castle],
        knecht: ['schau', castle],
      },
    },
    {
      art: 'kran', ort: castle, sieht: [], dauer: 8.4, blende: 0,
      stell: [{ d: 20, g: 0.25, n: 0.5, h: 1.9, mm: 34 }, { d: 15, g: 0.08, n: 0.42, h: 1.7, mm: 35 }],
      who: 'burgwart', txt: [
        { wenn: { k: 'buch', f: 'm01.balken', n: 1 }, txt: 'Im Norden klafft die alte Lücke, im Süden stimmt einer die Laute. Haltet die Bögen ruhig, bis er näher kommt.' },
        { txt: 'Erst stimmt er die Laute, dann zählt er unsere Zinnen. Haltet die Bögen ruhig, bis er näher kommt.' },
      ],
      tu: {
        spielmann: ['tu', 'idle'],
      },
    },
    {
      art: 'auge', ort: '@meinloh', dauer: 7.2, aus: 1, blende: 0.14,
      stell: [{ d: 5.4, g: 0.42, k: 0.8, h: 0.72, zs: -0.14, mm: 84 }, { d: 5.0, g: 0.3, k: 0.78, h: 0.73, zs: -0.1, mm: 90 }],
      who: 'meinloh', spricht: 'meinloh', txt: [
        { wenn: { k: 'build', b: 'gate2', n: 1 }, txt: 'Ein großes Tor! So soll es sein. Da passt sein ganzes Lied hinein!' },
        { wenn: { k: 'build', b: 'gate1', n: 1 }, txt: 'Das Tor ist klein, Herr Meinloh groß. Er zieht den Kopf ein und legt los!' },
        { wenn: { k: 'closed' }, txt: 'Ringsum nur Mauer, nirgends Tor? Das kommt Herrn Meinloh seltsam vor!' },
        { txt: 'Hier steht kein Tor, hier steht nur Gras. So macht Belagern keinen Spaß!' },
      ],
      tu: {
        meinloh: [['schau', castle], [0.8, 'tu', 'talk'], [5.2, 'ruhe']],
      },
    },
  ],
};
