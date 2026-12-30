import { BURG, TORE } from './karten-kap1.js';

const northRoad = [TORE.n[0] + 3, TORE.n[1] - 25, Math.PI];
const gate = TORE.n;
const chimney = [BURG.x, BURG.z - 3, Math.PI];

// The commander is a Samland warrior. Hide the generic crowned ruler in the scene copy.
export const captain = {
  offstage: { wer: 'herr', versteckt: 1 },
  glande: { kind: 'maceman', pl: 0, sd: 0.36, ort: [0.59, 0.1, -0.78] },
};

export default {
  n: 'Drei Werke', platz: 'auftakt', buehne: northRoad,
  zaehl: 'Königsberg, Dezember 1261 · Jahre vor der Gründung der Marienburg',
  licht: { stunde: 9.5 }, klang: 'wind', nebel: 0, flach: 1,
  leute: {
    palstock: { kind: 'peasant', sd: 0.043, ort: [-0.55, 0.2, 0.75], haltung: 'frieren' },
    ...captain,
    nalubo: { kind: 'hunter', sd: 0.37, ort: [1.65, 1, -1.2] },
    berisko: { kind: 'farmer', sd: 0.65, ort: [-1.6, 1.15, 0.92] },
    gilbirs: { kind: 'fisher', sd: 0.31, ort: [0.85, 2.6, -0.35], haltung: 'frieren' },
  },
  bilder: [
    {
      art: 'auge', ort: '@palstock', sieht: ['palstock', 'glande'], dauer: 6.7,
      stell: [{ d: 5.02, g: -0.56, k: 0.84, h: 0.74, zs: 0.23, mm: 132 }, { d: 4.68, g: -0.53, k: 0.84, h: 0.75, zs: 0.21, mm: 132 }], blende: 0.68,
      who: 'palstock', spricht: 'palstock', txt: 'Meine Kleine riecht den Rauch bis nach Kalgen. Sie fragt schon wieder, ob unser Haus brennt.',
      tu: {
        palstock: [['schau', '@glande'], [5.6, 'schau', gate]],
        glande: ['schau', '@palstock'], berisko: ['weg'],
      },
    },
    {
      art: 'auge', ort: northRoad, blick: gate, scharf: '@nalubo', sieht: ['nalubo', 'glande'], fest: {}, dauer: 6.6,
      zaehl: 'Vor Königsberg, Dezember 1261 · Du bist Glande, Hauptmann der Samländer.',
      stell: [{ d: 4.5, k: 0.74, s: 2.4, g: -0.58, mm: 137 }, { d: 5.35, k: 0.9, s: -0.28, g: 0, mm: 44 }], blende: 0.055,
      who: 'nalubo', spricht: 'nalubo', txt: 'Erst brennen die Ritter vom Orden unsere Höfe nieder. Jetzt steht da oben ihre Burg.',
      tu: {
        nalubo: [['stell', [1.45, 0.1, -1.2]], [4.1, 'schau', gate]],
        glande: [['schau', '@nalubo'], [3.7, 'schau', gate]], palstock: ['schau', gate],
        berisko: [['stell', [-1.42, -0.72]], ['schau', gate]], gilbirs: [['stell', [2.21, -1.04]], ['schau', gate]],
      },
    },
    {
      art: 'kran', ort: chimney, sieht: [], dauer: 6.4,
      stell: [{ d: 10.1, n: 0.37, g: 0.23, h: 7.65, mm: 41 }, { d: 13.5, n: 0.41, g: 0.06, h: 7.7, mm: 41 }],
      who: 'berisko', txt: 'Zehn Schornsteine rauchen, Glande. Sperr die Wege. Dann bleibt unser Korn bei uns.',
    },
    {
      art: 'auge', ort: northRoad, blick: gate, scharf: '@glande', sieht: ['glande'], fest: {}, dauer: 7.4, aus: 1,
      stell: [{ d: 4.2, k: 0.74, s: 2, g: -0.47, mm: 120 }, { d: 4.32, k: 0.87, s: 0.3, g: 0, mm: 46 }], blende: 0.095,
      who: 'glande', spricht: 'glande', txt: 'Wir sperren die Wege mit drei Werken. Hier, an der Straße zum Nordtor, bauen wir den ersten Ausguck.',
      tu: {
        glande: [['stell', [0.33, 0, -2.17]], [3.6, 'geh', '@gilbirs', 0, null, 0]],
        gilbirs: ['stell', [-1.85, -11, 0]], palstock: [['stell', [-1.13, -1.13, 1.48]], [4.2, 'schau', gate]],
        berisko: ['stell', [-1.85, -2.35, 1.2]], nalubo: [['stell', [1.28, -1.4, -1.25]], [5, 'geh', gate, 0, null, 0]],
      },
    },
  ],
};
