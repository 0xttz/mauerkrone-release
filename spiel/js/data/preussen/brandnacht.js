import { KAP9 } from './kap9.js';
import { ort } from './karten.js';
import { familie } from './auftakt9.js';

const closed = { k: 'zu', of: KAP9.prep.find(site => site.loch).loch.map(([x, z]) => ort(x, z)) };
const courtyard = [...ort(-1.9, 21.6), Math.PI / 2];
const river = [...ort(-24, 21.5), 0];
const breach = [...ort(-6.5, 27.5), Math.PI / 2];

export default {
  n: 'Der Weg zur Großmutter', platz: 'mitte', sonst: 'blasen',
  zaehl: 'Marienburg, 26.07.1410 · Am Brücktor',
  licht: { stunde: 23 }, flach: 1, nebel: 0, klang: 'feuer', buehne: courtyard, umkreis: 8,
  leute: {
    mother: familie.mother,
    child: familie.child,
    carpenter: { kind: 'peasant', sd: 0.657, versteckt: 1 },
    watch: { wer: 'spearman', nah: breach, n: 2, versteckt: 1 },
  },
  bilder: [
    {
      art: 'kran', ort: river, sieht: [], dauer: 5.9, blende: 0,
      stell: [{ d: 18.5, g: -1.08, n: 0.27, h: 4.1, mm: 35 }, { d: 11.6, g: -0.84, n: 0.09, h: 4, mm: 35 }],
      who: 'plauen', txt: [
        { wenn: { k: 'build', b: 'mb_bruecke' }, txt: 'Zündet die Brücke an. Sonst reiten sie uns bis in den Hof.' },
        { txt: 'Ich ließ die Brücke anzünden. Sonst wären sie bis in den Hof geritten.' },
      ],
    },
    {
      // Just inside the arch, between the two torches. The child turns towards the river.
      art: 'auge', ort: courtyard, sieht: ['mother', 'child', 'carpenter'], scharf: '@child', dauer: 6.2, blende: 0.11,
      stell: [{ d: 4.65, s: -1.6, zs: 0.1, k: 0.84, h: 0.72, mm: 81 }, { d: 4, s: 2.67, zs: 0.07, k: 0.73, h: 0.57, mm: 95 }],
      who: 'feyerabend', spricht: 'carpenter', txt: 'Die Kleine aus der Stadt fragt, wer ihr den Weg zur Großmutter angezündet hat.',
      tu: {
        mother: [['stell', [0.55, -0.24, -2.04]], [0.1, 'schau', '@child'], [3.5, 'tu', 'pray']],
        child: [['stell', [0, 0.04, -1.03]], [0.1, 'schau', '@carpenter'], [2.2, 'schau', river], [3.1, 'tu', 'frieren']],
        carpenter: [['stell', [-0.62, -0.33]], ['schau', '@child'], [0.7, 'tu', 'talk'], [3.8, 'ruhe'], [4.3, 'schau', ort(1, 21)]],
      },
    },
    {
      // Hear Plauen from the courtyard. Stay with the child as she turns towards him.
      art: 'auge', ort: courtyard, scharf: '@child', dauer: 7.1, ab: 0.9, blende: 0.17,
      stell: [{ d: 4.45, s: 0.64, zs: -0.28, k: 0.76, h: 0.52, mm: 129 }, { d: 4.1, s: 1.06, zs: -0.29, k: 0.7, h: 0.50, mm: 134 }],
      who: 'plauen', txt: [
        { wenn: closed, txt: 'Ich war’s. Sagt ihr das. Stellt Spießknechte hinter die Mauer südlich vom Brücktor.' },
        { txt: 'Ich war’s. Sagt ihr das. Und lasst die Lücke südlich vom Brücktor flicken.' },
      ],
      tu: { child: [[1.7, 'ruhe'], [1.9, 'schau', ort(1, 21)], [5.2, 'schau', '@mother']] },
    },
    {
      // Return to the player's wall, including any repairs already made.
      art: 'auge', ort: breach, dauer: 4, aus: 1, blende: 0,
      stell: [{ d: 8.6, s: 0.98, k: 1.12, h: 0.24, mm: 35 }, { d: 6.6, s: 0.08, k: 0.92, h: 0.28, mm: 36 }],
      tu: {
        mother: ['weg'], child: ['weg'], carpenter: ['weg'],
        watch: ['stell', [[3.3, -0.45], [5.6, 0.32]]],
        'watch:0': ['geh', ort(-5.5, 26.5), 0, null, 0],
        'watch:1': [0.5, 'geh', ort(-5.5, 28.5), 0, null, 0],
      },
    },
  ],
};
