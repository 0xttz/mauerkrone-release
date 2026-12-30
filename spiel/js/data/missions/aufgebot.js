// Nachspiel im Firngau. Zwei Heere, keine Hauptburgen. Alle eigenen Fähnlein
// stehen schon vor dem ersten Takt bereit, auch ohne Eintrag im alten Buch.
import { R, B, U, Z, neu, sag, um, frist, ich, zeit, wo } from './kit.js';

// So lange müssen genug Leute ohne Unterbrechung im Dorf stehen, bis es fällt (Takte, 10 je Sekunde). Gilt auch in der freien Feldschlacht.
export const DORF_HALTEN = 100;

const scheune = { k: 'buch', f: 'm07.scheune', n: 1 };
const gen = {
  name: 'Lodenried', template: 'flach', size: 144, seed: 1276, season: 2, players: 2,
  sites: 0, camps: 0, wild: 0, woods: 0.6, only: true, drop: ['brooks'],
  ops: [
    { op: 'start', i: 0, x: 72, z: 111 }, { op: 'start', i: 1, x: 72, z: 30 },
    { op: 'river', pts: [[-5, 65], [27, 68], [50, 75], [72, 72], [94, 69], [117, 76], [149, 79]], w: 4, wob: 0, fords: [0.47, 0.5, 0.53] },
    { op: 'gate', x: 51, z: 6 }, { op: 'gate', x: 93, z: 6 },
    { op: 'site', x: 72, z: 46, name: 'Fährhof', good: 'wood', n: 8 },
    { op: 'site', x: 72, z: 127, name: 'Lodenried', good: 'wheat', n: 8 },
    { op: 'road', pts: [[51, 6], [64, 34], [77, 45], [72, 62], [72, 84], [69, 106], [76, 127], [72, 141]], wob: 0.4 },
    { op: 'road', pts: [[58, 129], [72, 127], [86, 129]], wob: 0.3 },
    { op: 'clear', x: 72, z: 101, r: 23 }, { op: 'clear', x: 72, z: 72, r: 17 },
    { op: 'clear', x: 72, z: 48, r: 19 },
    { op: 'prop', k: 'boulder', x: 44, z: 68, s: 1.1 },
    { op: 'prop', k: 'log', x: 48, z: 78, r: 0.5, s: 1.2 },
    { op: 'prop', k: 'boulder', x: 100, z: 71, s: 1.0 },
    { op: 'prop', k: 'log', x: 96, z: 65, r: 1.8, s: 1.1 },
    { op: 'prop', k: 'log', x: 56, z: 124, r: 0.3, s: 1.1 },
    { op: 'prop', k: 'boulder', x: 88, z: 125, s: 0.9 },
  ],
};

// Vier Mann je Glied in einem Posten. Abstände und Versatz lassen den Heerweg frei.
const posten = (u, n, x, z) => ['guard', u, n, [x, z]];
const aufstellung = [
  { pl: 0, steps: [
    posten('pikeman', 12, -9, -14), posten('pikeman', 12, 5, -14),
    posten('swordsman', 8, -14, -10), posten('swordsman', 8, 10, -10),
    posten('archer', 12, -10, -7), posten('archer', 12, 6, -7),
    posten('xbowman', 8, -5, -7), posten('xbowman', 8, 1, -7),
    posten('knight', 8, 15, -12), posten('banner', 1, -5, -10), posten('banner', 1, 4, -10),
  ] },
  { pl: 0, wenn: scheune, steps: [posten('ranger', 8, -18, -12)] },
  { pl: 1, steps: [
    posten('spearman', 8, -5, 22), posten('spearman', 8, 2, 22),
    posten('archer', 4, -5, 18), posten('archer', 4, 2, 18),
  ] },
];

const angriff = (gate, units) => ({ a: 'trupp', who: 1, gate, units, nach: [72, 123] });
const faehrhof = Z('site', 'Den Fährhof am Nordufer einnehmen', {
  name: 'Fährhof', keep: 1, wo: { x: 72, z: 46, n: 'Fährhof' },
  hint: 'Überquert die Furt. Lasst eure Leute auf dem Dorfplatz am Nordufer stehen, bis dort euer Banner weht.',
});
const strasse = Z('all', 'Den Heerweg von Lodenried bis zum Fährhof räumen', {
  of: [
    { k: 'near', pl: 1, x: 72, z: 63, r: 27, n: 6, below: true },
    { k: 'near', pl: 1, x: 72, z: 105, r: 24, n: 6, below: true },
  ],
  keep: 1, wo: { x: 72, z: 72, n: 'Furt' },
  hint: 'Vertreibt die letzten Trupps an beiden Ufern. Weniger als sechs Gegner je Ufer können die Straße nicht sperren.',
});

export const AUFGEBOT = {
  id: 'm15', n: 'Die Furt von Lodenried', ort: 'lodenried', kind: 'story', buch: 'buch-firngau',
  sub: 'Lodenried, Herbst 1276 · Das Aufgebot des Königs',
  intro: [
    R('herzog', 'Der König hat mir sein Siegel mitgegeben. Ihr führt das Aufgebot der Städte und des Firngaus. Brecht die Sperre am Fährhof und öffnet die Straße nach Norden.'),
    R(B, 'In Lodenried stehen die Wagen bis vor die Kirche. Fast alle, die vor dem Heer geflohen sind, haben ihr Zuhause drüben am anderen Ufer.', 'besorgt'),
    R(U, 'Stellt die Spieße ans Südufer, die Schützen dahinter. Die Reiter müssen im Wasser Schritt gehen. Dort kriegen wir sie.'),
    { ...R('raeuberin', 'Acht Waldschützen für Euren linken Flügel. Zwei davon haben in jener Nacht neben mir in Eurer Scheune geschlafen.', 'froh'), wenn: scheune },
    R('spieler', 'Vor fünfundzwanzig Jahren sind wir über einen engen Pass ins Tal gezogen, um ein Dach zu finden. Heute halten wir diese Furt, damit andere heimkehren können.'),
  ],
  outro: [
    R(U, 'Der letzte Wagen ist drüben. Der Wagenmeister geht die ganze Furt noch einmal ab. Er sucht einen Kinderschuh.'),
    R(B, 'Für den König soll ich aufschreiben, wer heute den Heerweg geöffnet hat. Wie schreibt sich der Name des Wagenmeisters?'),
    R('spieler', 'Ich geh mit ihm suchen. Dann frag ich ihn.'),
  ],
  map: { gen },
  players: [
    ich({ start: 0, nokeep: true, people: 0, gold: 0, rank: 8, maxRank: 8, lordAt: { x: 72, z: 111 } }),
    { name: 'Das Heer am Fährhof', team: 1, color: 1, start: 1, ai: null, nokeep: true, people: 0, gold: 0 },
  ],
  prep: aufstellung,
  opt: { start: zeit(26, 2), events: false, raids: false, crime: false, rats: false, waste: false, illness: false, fire: false },
  goals: [
    Z('near', 'Zwölf Mann am Südufer der Furt aufstellen', {
      x: 72, z: 83, r: 12, n: 12, once: 1, wo: { x: 72, z: 83, n: 'Südufer der Furt' },
      hint: 'Folgt der Straße nach Norden bis kurz vor den Fluss. Geschlossenes Fußvolk hält die Reiter auf. Lasst die Schützen dahinter feuern.',
    }),
    { k: 'survive', n: wo(6), wo: { x: 72, z: 127, n: 'Lodenried' },
      txt: 'Lodenried sechs Wochen lang schützen',
      hint: 'Wehrt die Vorhut und das Hauptheer ab. Stehen sechs Feinde zehn Sekunden lang im Dorf im Süden, gehören die Wagen ihnen. Sechs Verteidiger dort halten die Zeit an. Lasst eine Reserve am Dorf.',
      do: [sag(U, 'Jetzt über die Furt! Nehmt den Fährhof dort oben und macht den Weg für die Wagen frei.', 72, 46), neu(faehrhof), neu(strasse)],
    },
    Z('units', 'Kür: mindestens fünfzig Mann des Aufgebots über den Tag bringen', { n: 50, opt: 1, keep: 1 }),
  ],
  trig: [
    um(0, sag(U, 'Dort, wo die Straße ins Wasser läuft! Haltet das Südufer.', 72, 83)),
    um(0.5, angriff(0, { knight: 12, maceman: 16, spearman: 14, archer: 10 }), sag(U, 'Reiter von Nordwesten! Die Spieße nach vorn.', 51, 6)),
    um(4, angriff(1, { swordsman: 18, pikeman: 12, maceman: 18, xbowman: 14 }), sag(B, 'Das zweite Banner kommt von Nordosten. Lasst keinen Trupp bis zu den Wagen durch!', 93, 6)),
  ],
  tod: 'Du bist an der Furt gefallen. Das Aufgebot zerstreut sich.',
  fail: [
    { k: 'near', pl: 1, x: 72, z: 127, r: 9, n: 6, hold: DORF_HALTEN, wehr: 6,
      halt: { wort: 'Lodenried fällt in', beginn: 'Feinde bei den Wagen! Werft sie binnen zehn Sekunden aus Lodenried.',
        steht: 'Deine Leute halten bei den Wagen dagegen. Solange steht die Zeit still.', frei: 'Zu wenige Feinde bei den Wagen. Die Zeit beginnt von vorn.' },
      txt: 'Die ersten sechs Feinde stehen zwischen den Wagen. Lodenried ist verloren.' },
    { k: 'units', n: 12, below: true, txt: 'Keine zwölf Mann sind dir geblieben. Zu wenige für die Furt und den Schutz der Wagen.' },
    frist(14, 'Der Fluss treibt Eis. Kein Wagen kommt mehr durch die Furt.'),
  ],
  tips: ['Mit X und einem Klick ins Gelände rücken die gewählten Truppen vor und stellen unterwegs jeden Feind.'],
};
