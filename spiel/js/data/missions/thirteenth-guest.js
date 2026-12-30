import { ramApproach } from './kapitel1.js';

const gate = [158.5, 81.5, 0];
export default {
  n: 'Der dreizehnte Gast', platz: 'mitte', wenn: ramApproach, sonst: 'still',
  zaehl: 'Lautenbruck · Vor dem Südtor', buehne: [144, 107, 0], umkreis: 4,
  licht: { stunde: 12.5 }, nebel: 0, klang: 'still',
  leute: {
    warden: { kind: 'guard', sd: 0.657, ort: [0.95, 0] },
    steward: { kind: 'peasantF', sd: 0.535, ort: [-1.12, -0.18] },
  },
  bilder: [
    {
      // Keep the actual ram and crew in motion on the approach.
      art: 'kran', ort: [156, 92, 0], sieht: [], dauer: 5.7,
      stell: [{ d: 27.1, g: -0.43, n: 0.25, h: 2.92, mm: 27 }, { d: 22.4, g: -0.28, n: 0.23, h: 2.54, mm: 29 }],
      who: 'meinloh', txt: 'Zwölf Teller, Koch! Ein Gast kommt mehr. Ein Brett aus Eiche, bitte sehr!',
      tu: { warden: ['schau', gate], steward: ['schau', gate] },
    },
    {
      art: 'auge', ort: '@steward', dauer: 5.4, blende: 0.19,
      stell: [{ d: 5.85, g: -0.71, k: 0.83, h: 0.72, zs: 0.19, mm: 164 }, { d: 5.45, g: -0.61, k: 0.8, h: 0.73, zs: 0.155, mm: 171 }],
      who: 'beraterin', spricht: 'steward', txt: 'Er zählt den Widder, Utz. Wer zählt die Männer darunter?',
      tu: { steward: [['schau', '@warden'], [1.9, 'tu', 'talk'], [4.1, 'ruhe']], warden: [2.4, 'schau', '@steward'] },
    },
    {
      art: 'auge', ort: '@warden', dauer: 7, blende: 0.13, aus: 1,
      stell: [{ d: 5.7, g: 0.72, k: 0.74, h: 0.73, zs: -0.19, mm: 147 }, { d: 5.9, g: 0.88, k: 0.8, h: 0.71, zs: -0.13, mm: 133 }],
      who: 'burgwart', spricht: 'warden', txt: 'Ich. Und ich will sie alle wiederhaben. Schützen hinter den Widder! Spieße an die Flanken!',
      tu: { warden: [[2.8, 'schau', gate], [3.05, 'tu', 'talk'], [5.8, 'ruhe']], steward: [3.7, 'schau', gate] },
    },
  ],
};
