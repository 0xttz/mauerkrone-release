import { gesetzt } from '../missions/kit.js';
import { O0 } from './burg.js';
import { ort } from './karten.js';
import { familie } from './auftakt9.js';

const street = [...ort(20, 76.7), 0];
const home = (x, z, toX, toZ) => [
  ['stell', [20 - x, z - 76.7]], ['geh', ort(toX, toZ), 0, null, 0],
];

export default {
  n: 'Die Stufe', platz: 'abgang', wenn: gesetzt('abzug'),
  zaehl: 'Marienburg, 19.09.1410 · Nach dem Abzug des Königs',
  licht: { stunde: 12.3 }, wetter: { k: 'clear', a: 0 }, flach: 1, nebel: 0,
  buehne: street, umkreis: 8,
  leute: {
    mother: { ...familie.mother, tempo: 1.08 },
    child: { ...familie.child, tempo: 1.04 },
    father: familie.father,
  },
  bilder: [
    {
      // The visitor's place at the end of the drawbridge is empty in daylight.
      art: 'steh', ort: [...ort(O0 + 4.9, -44.7), Math.PI / 2], dauer: 6.7, blende: 0, fest: {},
      stell: [{ d: 7.4, n: 0.04, g: -0.77, h: 0.86, mm: 36 }, { d: 12.6, n: 0.15, g: -0.89, h: 1.16, mm: 35 }],
      who: 'haugwitz', txt: [
        { wenn: gesetzt('wAuf'), txt: 'Den Mann am Schnitztor ließt Ihr herein. Heute fragen die Leute, ob sie hinausdürfen.' },
        { wenn: gesetzt('wZu'), txt: 'Den Mann am Schnitztor ließt Ihr draußen. Heute fragen die Leute, ob sie hinausdürfen.' },
        { txt: 'Herr, die Leute aus der Stadt fragen, ob sie hinausdürfen.' },
      ],
    },
    {
      art: 'steh', ort: [...ort(19.45, 75.1), Math.PI], dauer: 6.2, blende: 0,
      stell: [{ d: 15.5, g: 0.48, n: 0.39, h: 0.22, mm: 38 }, { d: 10.1, g: 0.72, n: 0.28, h: 0.4, mm: 39 }],
      who: 'plauen', txt: 'Lasst sie heim. Gott, ich hab doch selbst befohlen, ihre Häuser anzuzünden.',
      tu: {
        mother: home(19.45, 70.5, 19, 76),
        child: home(20.35, 70.85, 20, 76),
        father: home(18.55, 71.8, 17, 78),
      },
    },
    {
      art: 'auge', ort: street, scharf: '@child', dauer: 5.8, blende: 0.12,
      stell: [{ d: 4.9, g: -2.46, zs: 0.09, k: 0.92, h: 0.63, mm: 90 }, { d: 4.1, g: -2.8, zs: 0.03, k: 0.7, h: 0.49, mm: 103 }],
      who: 'posilge', name: 'Das Kind', spricht: 'child', txt: '„Mutter, wenn die Tür verbrannt ist, wie finden wir dann unser Haus?“',
      tu: {
        mother: [['stell', [0.34, -0.06, 3.04]], [1.4, 'schau', '@child'], [3.7, 'tu', 'pray']],
        child: [['stell', [-0.23, -0.22]], ['schau', '@mother']],
        father: [['stell', [2.4, 1.4, 3]], [0.6, 'geh', ort(13.5, 79.5), 0, null, 0]],
      },
    },
    {
      // Erst die Antwort, dann folgt der Blick des Kindes der abgebrochenen Ecke.
      art: 'auge', ort: street, scharf: '@mother', dauer: 7.6, ab: 1, blende: 0.055, fest: {},
      stell: [{ d: 4.35, g: 2.7, zs: 0.08, k: 0.7, h: 0.48, mm: 112 }, { d: 4.38, g: 2.87, zs: -0.5, k: 1.3, h: 0.583, mm: 77 }],
      who: 'posilge', name: 'Die Mutter', spricht: 'mother', txt: '„An der Stufe. Da fehlt links die Ecke. Die hast du doch selbst abgeschlagen.“',
      tu: { child: [4.3, 'schau', ort(20.64, 78.35)] },
    },
  ],
};
