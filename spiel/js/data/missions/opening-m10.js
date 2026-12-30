import { KERKER, SEIL } from './kapitel3.js';

const cellDoor = [KERKER[0] + 0.5, KERKER[1] + 1.6, 0];
const forestEdge = [SEIL[0] - 0.75, SEIL[1] - 5.75, Math.PI];
const trail = [SEIL[0] - 4, SEIL[1] - 22];
const northWall = [99.5, 68, Math.PI];

export default {
  n: 'Lass die Tür auf', platz: 'auftakt', buehne: forestEdge,
  zaehl: 'Kargenstein, November 1253 · Dein Vater sitzt in Kammer vier.',
  nebel: 0, licht: { stunde: 23.2 }, klang: 'wind',
  leute: {
    watch: { kind: 'militia', pl: 1, bei: [KERKER[0] + 0.5, KERKER[1] + 2.55], tempo: 1.1 },
    burga: { kind: 'peasantF', sd: 0.092, ort: [-0.56, -0.16], tempo: 1.2 },
    mechthild: { kind: 'peasantF', sd: 0.535, ort: [0.56, 0.16], haltung: 'frieren' },
    climbers: { kind: 'climber', pl: 0, n: 2, ort: [[-2.46, 1.25], [-1.37, 2]], tempo: 1.15 },
  },
  bilder: [
    {
      art: 'auge', ort: cellDoor, sieht: [], dauer: 6.5, blende: 0,
      stell: [{ d: 6.6, g: -0.42, k: 0.87, h: 0.77, mm: 53 }, { d: 4.85, g: -0.17, k: 0.75, h: 0.69, mm: 53 }],
      who: 'beraterin', txt: 'Auf der Rückseite von Ortliebs Rechnung steht noch eine Zeile. Die Schrift kenn ich.',
      tu: {
        watch: [['schau', cellDoor], [1.9, 'geh', [KERKER[0] + 8, KERKER[1] + 2.5], 0, null, 0]],
        burga: ['schau', cellDoor], mechthild: ['schau', '@burga'],
        'climbers:0': ['schau', trail], 'climbers:1': ['schau', '@burga'],
      },
    },
    {
      art: 'auge', ort: forestEdge, sieht: ['burga', 'mechthild'], scharf: '@burga', dauer: 4.4, blende: 0.14,
      stell: [{ d: 5.7, g: 3.75, k: 0.84, h: 0.66, mm: 85 }, { d: 5.3, g: 3.68, k: 0.78, h: 0.68, mm: 85 }],
      who: 'raeuberin', spricht: 'burga', ab: 0.7, txt: 'Vom Meister? Was schreibt er?',
      tu: { watch: ['weg'], burga: [0.4, 'schau', '@mechthild'], mechthild: [2.8, 'tu', 'idle'], 'climbers:1': [3.1, 'schau', trail] },
    },
    {
      art: 'auge', ort: '@mechthild', scharf: '@mechthild', dauer: 5.8, ab: 0.65, blende: 0.24,
      stell: [{ d: 5.7, g: 0.68, k: 0.81, h: 0.75, zs: -0.22, mm: 126 }, { d: 5.35, g: 0.61, k: 0.79, h: 0.77, zs: -0.15, mm: 126 }],
      who: 'beraterin', spricht: 'mechthild', txt: '„Die beiden Kiesel hab ich noch, Kind. Lass mir die Tür auf.“',
      tu: {
        burga: [[4.1, 'schau', '@climbers'], [4.9, 'geh', trail, 0, null, 0]],
        'climbers:0': [4.4, 'geh', trail, 0, null, 0], 'climbers:1': [5.1, 'geh', trail, 0, null, 0],
      },
    },
    {
      art: 'kran', ort: northWall, sieht: [], dauer: 7.3, blende: 0, aus: 1,
      zaehl: 'Kargenstein · Bring drei Leute zum Kerker, bevor es hell wird.',
      stell: [{ d: 15, g: 0.08, n: 0.52, h: 2.3, mm: 35 }, { d: 27, g: -0.42, n: 0.86, h: 2.3, mm: 32 }],
      who: 'raeuberin', txt: 'Durch den Wald nach Norden. Neben dem Küchentor über die Steinmauer. Ihr zwei, mit mir zum Kerker!',
    },
  ],
};
