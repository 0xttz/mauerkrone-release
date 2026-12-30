import { ort } from './karten.js';
import { O0 } from './burg.js';

const approach = [...ort(O0 + 6.35, -44.4), Math.PI / 2];
const post = [...ort(O0 - 2.06, -40.64), 0];
const beforeQuestion = { k: 'flag', f: 'mb9-klopfen', below: true };

export default {
  n: 'Der Nachtgast', platz: 'mitte', sonst: 'still', wenn: beforeQuestion,
  zaehl: 'Marienburg, 30.08.1410 · Am Schnitztor',
  licht: { stunde: 22.5 }, wetter: { k: 'clear', a: 0 }, klang: 'wind', flach: 1, nebel: 0,
  buehne: approach, umkreis: 12,
  leute: {
    stranger: { kind: 'peasant', sd: 0.37, ort: [0, 0], gang: 'hinken', tempo: 0.86 },
    haugwitz: { kind: 'swordsman', sd: 0.324, pl: 0, versteckt: 1 },
    plauen: { wer: 'herr', versteckt: 1 },
  },
  bilder: [
    {
      art: 'steh', ort: [...ort(O0 + 4.9, -44.7), Math.PI / 2], wenn: beforeQuestion,
      dauer: 7.2, ab: 2.9, scharf: '@stranger', blende: 0.03, fest: {},
      stell: [{ d: 10.4, n: 0.15, g: -0.89, h: 1.16, mm: 35 }, { d: 7.4, n: 0.04, g: -0.77, h: 0.86, mm: 36 }],
      who: 'haugwitz', txt: 'Still. Da klopft einer. He! Wer ist da draußen?',
      tu: { stranger: [['geh', '@stranger', 0, ort(O0 + 8.9, -44.4)], [2.8, 'tu', 'talk'], [3.8, 'ruhe'], [4, 'schau', ort(O0, -45)]] },
    },
    {
      art: 'auge', ort: '@stranger', wenn: beforeQuestion, dauer: 6.2, blende: 0.14,
      stell: [{ d: 4.7, g: 1.18, k: 0.85, h: 0.89, zs: -0.15, mm: 91 }, { d: 4.25, g: 1.04, k: 0.7, h: 0.4, zs: -0.12, mm: 88 }],
      // The chronicle quotes the stranger in skip bubbles without identifying him.
      who: 'posilge', name: 'Vor dem Tor', spricht: 'stranger',
      txt: '„Ich war bei den Büchsen. Holt mich rein, bitte. Ich kann nicht mehr stehen.“',
      tu: { stranger: [['tu', 'frieren'], [3.8, 'tu', 'ill']] },
    },
    {
      art: 'auge', ort: post, wenn: beforeQuestion, dauer: 7.4, aus: 1, scharf: '@haugwitz', blende: 0.12,
      stell: [{ d: 4.75, s: 0.74, zs: -0.11, k: 0.95, h: 0.71, mm: 97 }, { d: 4.1, s: 0.1, zs: -0.1, k: 0.87, h: 0.78, mm: 126 }],
      who: 'haugwitz', spricht: 'haugwitz',
      txt: 'Ich kann ihn reintragen, Herr. Und wenn er Feuer legt? Meine Leute schlafen hier. Soll ich öffnen?',
      tu: {
        stranger: ['weg'],
        haugwitz: [['stell', [2.72, -8.18, 1.7]], ['geh', ort(43.5, -40.5), 0, null, 0],
          [1.3, 'schau', '@plauen'], [4.6, 'schau', ort(39, -37)], [6.2, 'schau', '@plauen']],
        plauen: [['stell', [7.6, -9.38]], ['schau', '@haugwitz']],
      },
    },
  ],
};
