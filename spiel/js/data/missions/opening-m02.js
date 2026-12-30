const road = [132.6, 133.55, 0];
const yard = [82.5, 112.5, 0];
const camp = [122.5, 75.3];

// All three locations share the yard's coordinate system.
const mark = (origin, east, south, yaw) => [yard[0] - origin[0] - east, origin[1] - yard[1] + south, yaw - Math.PI];

export default {
  n: 'Zoll auf Räder', platz: 'auftakt', buehne: yard,
  zaehl: 'Immenwang, Sommer 1251 · Das Dorf bittet Zinnwart um Schutz.',
  licht: { stunde: 15.75 }, wetter: { k: 'clear', a: 0 }, nebel: 0, klang: 'wind',
  leute: {
    burga: { kind: 'peasantF', sd: 0.092, ort: mark(road, -1.45, 0.55, 1.3) },
    bartel: { kind: 'trader', sd: 0.42, ort: mark(road, -0.31, 0.85, -1.8) },
    cart: { kind: 'oxcart', sd: 0.3, ort: mark(road, 1.49, -0.39, -Math.PI / 2) },
    guard: { kind: 'bandit', sd: 0.34, versteckt: 1 },
    dog: { kind: 'dog', sd: 0.11, versteckt: 1 },
    captain: { kind: 'guard', pl: 0, sd: 0.324, versteckt: 1 },
    player: { wer: 'herr', versteckt: 1 },
  },
  bilder: [
    {
      art: 'auge', ort: road, sieht: ['burga', 'bartel', 'cart'], scharf: '@bartel', dauer: 5.2, blende: 0.08,
      stell: [{ d: 6.2, g: -0.12, k: 1.15, h: 0.51, zs: 0.34, mm: 47 }, { d: 5.85, g: -0.18, k: 1.13, h: 0.52, zs: 0.3, mm: 47 }],
      who: 'kaufmann', spricht: 'bartel', txt: 'Für jedes Rad hab ich Zoll bezahlt, Burga. Lasst uns durch!',
      tu: {
        bartel: [['schau', '@cart'], [0.83, 'schau', '@burga']],
        burga: [['schau', '@cart'], [1.2, 'schau', '@bartel']],
      },
    },
    {
      art: 'auge', ort: '@burga', fest: {}, sieht: ['burga', 'bartel'], scharf: '@burga', dauer: 4.8, blende: 0.13,
      stell: [{ d: 4.94, g: -0.61, k: 1.04, h: 0.74, zs: 0.44, mm: 88 }, { d: 4.69, g: -0.48, k: 1.00, h: 0.73, zs: 0.41, mm: 88 }],
      who: 'raeuberin', spricht: 'burga', txt: 'Die Räder dürfen ja auch weiter, Bartel. Der Käse bleibt hier.',
      tu: { burga: [2.4, 'schau', '@cart'], bartel: [3.2, 'schau', '@cart'] },
    },
    {
      art: 'steh', ort: 'lager', sieht: ['guard', 'dog'], dauer: 5.8, blende: 0,
      stell: [{ d: 10.5, g: -0.26, n: 0.24, h: 1.52, mm: 42 }, { d: 8.3, g: -0.14, n: 0.20, h: 1.30, mm: 42 }],
      who: 'beraterin', txt: 'Zwei Lager hat Burga im Wald. In Immenwang traut sich keiner mehr auf die Straße.',
      tu: {
        cart: ['weg'], bartel: ['weg'], burga: ['weg'],
        guard: [['stell', mark(camp, 0, 0, 0.82)], [2, 'schau', '@dog']],
        dog: [['stell', mark(camp, 0.95, 0.1, -0.94)], [1.7, 'tu', 'sit']],
      },
    },
    {
      art: 'auge', ort: yard, sieht: ['player', 'captain'], dauer: 6.5, aus: 1, blende: 0.055,
      stell: [{ d: 6.7, g: -2.27, k: 0.84, h: 0.69, zs: 0.04, mm: 88 }, { d: 7.1, g: -2.17, k: 1.61, h: 0.72, zs: -1.15, mm: 47 }],
      who: 'burgwart', spricht: 'captain', txt: 'Baut hier an der Nordmauer eine Kaserne. Dann schicken wir Wachen auf den Dorfplatz.',
      tu: {
        guard: ['weg'], dog: ['weg'],
        player: [['stell', [0.8, 0.25, -0.9]], [2.4, 'schau', [82, 107]]],
        captain: [['stell', [-0.75, -0.25]], ['schau', '@player'], [2.2, 'geh', [83.25, 109.25], 0, null, 0], [4.6, 'schau', '@player']],
      },
    },
  ],
};
