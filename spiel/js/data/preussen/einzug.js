import { BAU, HOEFE, dammlinie } from './karten-kap3.js';
import { hofleute } from './auftakt3.js';

const [farmX, farmZ] = HOEFE[0];
const stayed = { k: 'buch', b: 'kap3.hoefe', v: 'geblieben' };
const moved = { ...stayed, v: 'umgesiedelt' };
const gate = [BAU.x1 - 4.2, BAU.z + 0.5, Math.PI / 2];
const road = [BAU.x1 + 11, gate[1]];
const bank = [dammlinie(125), 125, 0.68];
// Vom Bauplatz durchs Osttor. Im Hof kommt der Zug auf die Kamera zu.
const mark = (x, z) => [z - gate[1], x - gate[0]];
const ranks = [[-0.42, 0.53], [0.86, 0.97], [-0.59, 1.55], [0.32, 1.91], [-0.45, 2.4], [0.65, 2.87], [-0.32, 3.15]];
const family = {
  art: 'auge', who: 'kropelto', spricht: 'kropelto', blende: 0.12,
  sieht: ['kropelto', 'mother'], scharf: '@kropelto',
  stell: [{ d: 4.95, k: 0.95, h: 0.62, s: -0.5, mm: 38 }, { d: 4.1, k: 0.79, h: 0.56, s: 0.22, mm: 38 }],
};

export default {
  n: 'Wer hier zu Hause ist', platz: 'mitte', sonst: 'blasen', buehne: gate, umkreis: 18,
  zaehl: 'Marienburg an der Nogat, {monat} {jahr}. Einzug des Konvents.',
  licht: { stunde: 10.95 }, wetter: { k: 'rain', a: 0.24 }, flach: 1, nebel: 0, klang: 'regen',
  leute: {
    kropelto: { ...hofleute.kropelto, versteckt: 1 },
    mother: { ...hofleute.mother, versteckt: 1, traegt: 'bread' },
    hen: { kind: 'chicken', sd: 0.4, versteckt: 1, haltung: 'eat', tempo: 1.45 },
    widego: { kind: 'priest', sd: 0.22, versteckt: 1, tempo: 0.95 },
    brothers: {
      kind: 'monk', n: 7, sd: [0.43, 0.11, 0.7, 0.54, 0.37, 0.81, 0.26], tempo: 1.03,
      versteckt: 1, traegt: ['loot', null, null, 'robe', 'loot', null, null],
    },
    geseke: { kind: 'peasantF', sd: 0.535, versteckt: 1 },
    kropf: { kind: 'priest', sd: 0.51, versteckt: 1, tempo: 1.03 },
    helper: { kind: 'quarryman', sd: 0.324, versteckt: 1, traegt: 'wood', gang: 'carry', tempo: 0.89 },
  },
  bilder: [
    // Dasselbe Brot, einmal vor der eigenen Haustür, einmal vor dem Tor der Brüder.
    { ...family, wenn: stayed, dauer: 5.7, ort: [farmX + 2.55, farmZ + 5.2, 1.4],
      txt: 'Mutter, brich das Brot. Die Brüder aus Zantir essen heut bei uns.',
      tu: {
        mother: [['stell', mark(farmX + 2.4, farmZ + 4.48)], [0.1, 'schau', '@kropelto'], [2.4, 'schau', gate]],
        kropelto: [['stell', mark(farmX + 2.65, farmZ + 5.95)], ['schau', '@mother'], [0.6, 'tu', 'talk'], [2.1, 'ruhe'], [2.5, 'schau', gate]],
      } },
    { ...family, wenn: moved, dauer: 5.9, ort: [BAU.x1 + 3.12, gate[1] - 1.41, 1.06],
      txt: 'Die Tür hat Mutter damals mitgenommen. Darf sie noch einmal auf den Hof?',
      tu: {
        mother: [['stell', mark(BAU.x1 + 2.78, gate[1] - 2.13)], [0.1, 'schau', '@kropelto'], [3.1, 'schau', gate]],
        kropelto: [['stell', mark(BAU.x1 + 3.5, gate[1] - 0.92)], ['schau', '@mother'], [1.4, 'schau', road],
          [2, 'tu', 'talk'], [3.5, 'ruhe'], [4.1, 'schau', gate]],
      } },
    { art: 'auge', ort: [gate[0] + 0.9, gate[1], -Math.PI / 2], fest: {}, dauer: 7.6, ab: 0.9, zaehl: '', blende: 0.07,
      stell: [{ d: 4.55, k: 0.92, h: 0.63, s: 0.18, zs: 0.12, mm: 34 }, { d: 4.72, k: 0.75, h: 0.54, s: 2.45, zs: 0.55, mm: 35 }],
      sieht: ['widego', 'hen'], scharf: '@widego', who: 'widego', spricht: 'widego',
      txt: 'Die Glocke verträgt den Regen. Die Bücher nicht. Bringt die Kiste ins Trockne!',
      tu: {
        widego: [['stell', [0.65, 0, 0.38]], ['geh', gate, 3.85, road], [4.6, 'schau', '@brothers:0'], [4.9, 'tu', 'talk'], [6.5, 'ruhe'], [6.9, 'schau', [121, 111.5]]],
        brothers: [['stell', ranks], ['geh', gate, 5.4, road]],
        hen: [['stell', [-0.58, 0.25, 1.35]], [2.3, 'geh', [126.5, 112.6], 0, null, 0]],
      } },
    { art: 'auge', ort: bank, sieht: ['geseke', 'kropf'], bis: 0.59, scharf: '@geseke', dauer: 6.5, aus: 1, blende: 0.1,
      stell: [{ d: 4.5, k: 0.82, h: 0.61, s: 0.76, mm: 37 }, { d: 5.3, k: 1.29, h: 0.61, s: -0.68, mm: 35 }],
      who: 'geseke', spricht: 'geseke',
      txt: 'Holt das Messseil, Bruder. Wo der Damm zu niedrig ist, setzt einen Pflock.',
      tu: {
        kropf: [['stell', mark(bank[0] - 0.4, bank[1] + 0.82)], [0.1, 'schau', '@geseke'], [4.6, 'geh', [dammlinie(118), 118], 0, null, 0]],
        geseke: [['stell', mark(bank[0] + 0.42, bank[1] - 0.56)], ['schau', '@kropf'], [0.5, 'tu', 'talk'], [2.1, 'ruhe'], [2.5, 'schau', [dammlinie(118), 118]]],
        helper: [['stell', mark(dammlinie(122), 122)], ['geh', [dammlinie(113), 113], 0, null, 0]],
      } },
  ],
};
