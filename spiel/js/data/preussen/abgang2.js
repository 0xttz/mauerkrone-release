import { WEG2 } from './karten-kap2.js';

const north = [WEG2.koenigsberg.x, WEG2.koenigsberg.z + 2.8, Math.PI + 0.18];
const west = [WEG2.elbing.x + 4, WEG2.elbing.z - 1, Math.PI];
const onNorthRoad = (dx, dz, yaw) => [north[0] + dx - west[0], west[1] - north[1] - dz, yaw];
const record = (key, value) => ({ k: 'buch', b: 'kap2.' + key, v: value });

// The count covers both forest exits. It says nothing about who reached either town.
const atTheTrees = [
  'Keinen von den vieren haben wir bis zum Wald gebracht. Und ich hatte ihnen gesagt, wir schaffen das.',
  'Einen von den vieren haben wir bis zum Wald getragen. Er hat uns den ganzen Weg Mut gemacht.',
  'Zwei von den vieren haben wir bis zum Wald getragen. Ich spür die Griffe noch in den Händen.',
  'Drei von den vieren haben wir bis zum Wald getragen. Ich dreh mich immer noch nach der vierten Trage um.',
  'Alle vier haben wir bis zum Wald getragen. Einer hat schon wieder gefragt, was es zu essen gibt.',
];

export default {
  n: 'Bis zur nächsten Biegung', platz: 'abgang', buehne: west,
  zaehl: 'Vor Bartenstein, Februar 1264 · Auf dem Weg nach Königsberg',
  licht: { stunde: 7.8 }, wetter: { k: 'snow', a: 0.32 }, nebel: 0, flach: 1, klang: 'still', musik: null,
  leute: {
    ruprecht: { kind: 'swordsman', pl: 0, sd: 0.19, ort: onNorthRoad(0, 0, 2.92) },
    guard: { kind: 'axeman', pl: 0, sd: 0.52, ort: onNorthRoad(-1.32, 0.6, -2.4) },
    hedwig: { kind: 'healer', sd: 0.38, ort: [0, 0, 0.49], haltung: 'frieren', tempo: 1.25 },
    escort: { kind: 'xbowman', pl: 0, sd: 0.28, ort: [1.32, -0.5, -1.11], tempo: 1.26 },
    scout: { kind: 'spearman', pl: 0, sd: 0.63, ort: [-1.6, 0.86, -1.32], tempo: 1.35 },
  },
  bilder: [
    {
      art: 'auge', ort: north, scharf: '@ruprecht', sieht: ['ruprecht', 'guard'], dauer: 6.2, ab: 0.8,
      stell: [{ d: 5.15, s: -0.38, k: 0.74, h: 0.73, mm: 76, zs: 0.44 }, { d: 4.8, s: 0.29, k: 0.78, h: 0.75, mm: 82, zs: 0.39 }],
      who: 'ruprecht', spricht: 'ruprecht', txt: [
        { wenn: record('schlaege', 0), txt: 'Halt. Hört ihr das? Die Reiter. Sie haben ihn gefunden. Weiter!' },
        { txt: 'Halt. War das noch ein Schlag? Nein. Das war mein Schwert am Schild.' },
      ],
      tu: { guard: [1.2, 'schau', '@ruprecht'], ruprecht: [[3.4, 'schau', '@guard'], [5.4, 'schau', [north[0], north[1] - 5]]] },
    },
    {
      art: 'auge', ort: '@hedwig', dauer: 7.7, blende: 0.55,
      zaehl: 'Am Waldrand · Auf dem Weg nach Elbing',
      stell: [{ d: 4.82, g: -0.41, k: 0.8, h: 0.8, mm: 176, zs: 0.14 }, { d: 4.54, g: -0.35, k: 0.83, h: 0.84, mm: 194, zs: 0.11 }],
      who: 'hedwig', spricht: 'hedwig', txt: [
        { wenn: record('verwundete', 'geblieben'), txt: 'Die vier sind beim Bruder geblieben. Der Jüngste hat mir seine Handschuhe angeboten.' },
        ...atTheTrees.map((txt, count) => ({ wenn: record('litterEscaped', count), txt })),
        { txt: 'Mir tun die Hände weh. Immer noch. Als hätte ich die Griffe der Trage gar nicht losgelassen.' },
      ],
      tu: { hedwig: [4.1, 'tu', 'idle'] },
    },
    {
      art: 'auge', ort: [west[0] - 1.85, west[1], 0.2], scharf: '@hedwig', sieht: ['hedwig', 'escort', 'scout'], dauer: 6.5, aus: 1,
      // Der Begleiter geht als Letzter los. Rechts Platz lassen, bis er mit Hedwig Schritt hält.
      stell: [{ d: 7.5, k: 0.79, h: 0.66, mm: 36, zs: 3.28 }, { d: 9.5, k: 1.04, h: 0.59, mm: 34, zs: -2.35 }],
      who: 'hedwig', spricht: 'hedwig', txt: 'Erzähl mir was von daheim. Nur bis zur nächsten Biegung. Dann bin ich dran.',
      tu: {
        hedwig: [['schau', '@escort'], [2.36, 'geh', [west[0] - 7.6, west[1] + 0.6], 0, null, 0]],
        escort: [['schau', '@hedwig'], [2.58, 'geh', [west[0] - 7.3, west[1] + 1.8], 0, null, 0]],
        scout: [1.65, 'geh', [west[0] - 10.4, west[1] - 1], 0, null, 0],
      },
    },
  ],
};
