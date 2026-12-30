import { BAU, HOEFE } from './karten-kap3.js';
import { hofblick, hofleute } from './auftakt3.js';

const [farmX, farmZ] = HOEFE[0];
const mark = (x, z, yaw) => [BAU.x - x, z - BAU.z, yaw];
const listener = [farmX + 3.75, farmZ + 9.5];
const gate = [BAU.x1 + 2.45, BAU.z + 0.5, 1.94];

export default {
  n: 'Der erste Ring', platz: 'mitte', buehne: [BAU.x, BAU.z, 0],
  zaehl: 'Marienburg an der Nogat, {monat} {jahr}.',
  licht: { stunde: 9.65 }, flach: 1, nebel: 0, klang: 'wind',
  leute: {
    // Der Stein kommt eine knappe Drittelkachel vor dem Maurer an den Sockel des Osttors.
    mason: { kind: 'quarryman', sd: 0.324, ort: mark(BAU.x1 + 2.22, gate[1] + 0.93, Math.PI / 2) },
    geseke: { kind: 'peasantF', sd: 0.535, ort: mark(BAU.x1 + 2.8, gate[1] - 0.92, 2.84), tempo: 0.88 },
    kropelto: { ...hofleute.kropelto, versteckt: 1 },
    mother: { ...hofleute.mother, versteckt: 1, traegt: 'bucket', gang: 'carry', tempo: 0.93 },
    hen: { kind: 'chicken', sd: 0.4, versteckt: 1, haltung: 'eat' },
  },
  bilder: [
    { art: 'auge', ort: gate, scharf: '@mason', sieht: ['geseke', 'mason'], dauer: 6.3, ab: 1.8, blende: 0.11,
      stell: [{ d: 4.65, k: 0.76, h: 0.54, s: 0.85, mm: 38 }, { d: 4.15, k: 0.88, h: 0.66, s: -1.32, mm: 38 }],
      who: 'geseke', spricht: 'geseke', txt: 'Der Ring ist zu. Wisst Ihr noch, wo das Messseil lag?',
      tu: {
        mason: [['tu', 'mauern'], [4.6, 'ruhe'], [5.1, 'schau', '@geseke']],
        geseke: [['schau', '@mason'], [2.8, 'schau', [BAU.x1 + 6, BAU.z + 1]], [3.2, 'tu', 'talk'], [4.7, 'ruhe'], [5.6, 'schau', [BAU.x, BAU.z]]],
      } },
    { ...hofblick, wenn: { k: 'buch', b: 'kap3.hoefe', v: 'geblieben' },
      scharf: '@kropelto', sieht: ['kropelto'], dauer: 6.4,
      who: 'kropelto', spricht: 'kropelto', txt: 'Hinterm Haus ging’s zur Furt. Jetzt trägt Mutter den Eimer um die halbe Burg.',
      tu: {
        mother: [['stell', mark(farmX + 3.74, farmZ + 4.62, 1.3)], [2.4, 'geh', [BAU.x + 1, gate[1]], 0, null, 0]],
        hen: ['stell', mark(farmX + 2.5, farmZ + 5.49, 0.2)],
        kropelto: [['stell', mark(farmX + 1.86, farmZ + 4.94, -2.05)], ['schau', listener], [0.6, 'tu', 'talk'], [2, 'ruhe'],
          [2.2, 'schau', '@mother'], [4.8, 'schau', listener]],
      } },
    { ...hofblick, wenn: { k: 'buch', b: 'kap3.hoefe', v: 'umgesiedelt' },
      scharf: '@geseke', sieht: ['geseke'], dauer: 6.3, ab: 1.1,
      who: 'geseke', spricht: 'geseke', txt: 'Hier stand Kropeltos Herd. Die Steine sitzen jetzt unten im Tor.',
      tu: {
        geseke: [['stell', mark(farmX + 3.74, farmZ + 4.62, 1.3)], ['geh', [farmX + 1.5, farmZ + 4.5], 0, null, 0],
          [2.9, 'schau', listener], [3.3, 'tu', 'talk'], [4.9, 'ruhe'], [5.3, 'schau', gate]],
      } },
    { art: 'kran', ort: [BAU.x + 0.5, BAU.z, 0], sieht: [], dauer: 7.1, ab: 2, aus: 1, fest: {},
      stell: [{ d: 20, g: 1.25, n: 0.36, h: 0.8, mm: 34 }, { d: 53, g: 1.47, n: 0.88, h: 0, mm: 34 }],
      who: 'geseke', txt: 'Legt die besten Ziegel beiseite. Die brauch ich für die Kapelle.' },
  ],
};
