import { ort } from './karten.js';

const courtyard = [...ort(-1.5, 27.5), -Math.PI / 2];
const breach = [...ort(-6.5, 27.5), Math.PI / 2];
// The same blackened timber frame is on the family's way home in September.
const leaveTown = (x, z, toX, toZ) => [
  ['stell', [27.5 - z, -1.5 - x]], ['geh', ort(toX, toZ), 0, null, 0],
];

// Am Brücktor sieht man dieselben Leute wie auf der Flucht und bei der Heimkehr.
// Den Vater in der Lederschürze soll man auch im Dunkeln vom Nachtgast unterscheiden.
export const familie = {
  mother: { kind: 'peasantF', sd: 0.278, versteckt: 1 },
  child: { kind: 'child', sd: 0.254, versteckt: 1 },
  father: { kind: 'tanner', sd: 0.043, traegt: 'loot', gang: 'carry', tempo: 1, versteckt: 1 },
};

export default {
  n: 'Das letzte Dach', platz: 'auftakt',
  zaehl: 'Marienburg, 25.07.1410 · Du bist Heinrich von Plauen.',
  licht: { stunde: 7.1 }, wetter: { k: 'clear', a: 0 }, flach: 1, nebel: 0, klang: 'wind',
  buehne: courtyard, umkreis: 7,
  leute: {
    mother: { ...familie.mother, tempo: 1.12 },
    child: { ...familie.child, tempo: 1.06 },
    father: familie.father,
    watch: { wer: 'spearman', nah: breach, versteckt: 1 },
    carpenter: { kind: 'peasant', sd: 0.657, traegt: 'wood', gang: 'carry', tempo: 1.15, versteckt: 1 },
  },
  bilder: [
    {
      art: 'steh', ort: [...ort(17.5, 75), 0], dauer: 7.6, blende: 0,
      stell: [{ d: 13.8, g: -0.4, n: 0.16, h: 1.45, mm: 35 }, { d: 11.6, g: -0.32, n: 0.055, h: 1.65, mm: 35 }],
      who: 'posilge', txt: 'Seit 1309 regiert der Orden von hier aus. Vor zehn Tagen verlor er bei Tannenberg Heer und Hochmeister.',
      tu: {
        mother: leaveTown(16.95, 76.6, 17, 66),
        child: leaveTown(17.75, 77.1, 18, 66),
        father: leaveTown(16.2, 77.5, 16, 66),
      },
    },
    {
      art: 'auge', ort: [...ort(-0.25, 31.25), -Math.PI / 2], scharf: '@child', dauer: 6.9, blende: 0.14,
      stell: [{ d: 4.65, s: 0.35, zs: -0.18, k: 0.94, h: 0.61, mm: 74 }, { d: 4, s: -0.48, zs: -0.02, k: 0.70, h: 0.47, mm: 96 }],
      who: 'plauen', txt: 'Ich ließ die Stadt anzünden, damit Polens König kein Quartier findet. Wo sind die Familien?',
      tu: {
        mother: [['stell', [-3.44, -1.17, -2.07]], [1.4, 'tu', 'pray']],
        child: [['stell', [-3.98, -1.25, 2.48]], [2.4, 'schau', '@mother'], [3.1, 'tu', 'frieren']],
        father: [['stell', [-2.64, -2.30]], ['schau', '@child'], [3, 'geh', ort(-2.5, 26.5), 0, null, 0]],
      },
    },
    {
      art: 'kran', ort: [...ort(-8.5, 25.8), -1.25], dauer: 6, sieht: [], blende: 0,
      stell: [{ d: 30, g: 0.15, n: 0.52, h: 1, mm: 33 }, { d: 17, g: -0.14, n: 0.34, h: 0.85, mm: 33 }],
      who: 'feyerabend', txt: 'Hier im Hof, Herr. Am Fluss schützt die Kinder nur noch ein Haufen Ziegel.',
      tu: {
        watch: ['stell', [1.32, 4.19, 3.72]],
        carpenter: [['stell', [-1.22, -0.45]], ['schau', breach]],
      },
    },
    {
      art: 'auge', ort: breach, dauer: 6.8, blende: 0, aus: 1,
      stell: [{ d: 8.6, s: 0.98, k: 1.12, h: 0.24, mm: 35 }, { d: 5.9, s: 0.08, k: 0.92, h: 0.28, mm: 36 }],
      who: 'schreiberin', name: 'Dein Auftrag', txt: 'Halte die Burg bis zum 19. September. Klicke bei der Lücke am Fluss zuerst auf „Flicken“.',
      tu: {
        mother: ['weg'], child: ['weg'], father: ['weg'],
        carpenter: [['geh', ort(-5.5, 28.5), 0, null, 0], [4.4, 'schau', breach]],
        watch: [[1.8, 'schau', '@carpenter'], [5.1, 'schau', breach]],
      },
    },
  ],
};
