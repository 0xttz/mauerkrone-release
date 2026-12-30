// Die Heerprobe am Kammstein (lehre4): durchgehende, eskalierende 4-Züge-Feldschlacht.
// Spielbar sowohl über die Kampagne (Lehrzeit, Siegel d bei Immenwang) als auch über das Feldschlacht-Menü.
import { R, B, U, Z, neu, sag, ich, statist, zeit } from './kit.js';
import { getFieldMap } from '../field-maps.js';
import { DORF_HALTEN } from './aufgebot.js';

const ridge = getFieldMap('ridge');
const posten = (u, n, x, z) => ['guard', u, n, [x - 72, z - 111]];
const postenNord = (u, n, x, z) => ['guard', u, n, [x - 72, z - 30]];

const zug4 = {
  k: 'any',
  txt: 'Kunz’ Hauptbanner brechen oder das Haldenlager nehmen',
  hint: 'Zündet die Pechspur am Nordhang, sobald der Feind darüberzieht. Haltet das Haldenlager im Norden zehn Sekunden oder zerschlagt Kunz’ Heer auf unter acht Mann.',
  ui: 'fv-zuenden',
  kurz: 'Pechspur am Nordhang entzünden',
  wo: { x: 72, z: 46, n: 'Haldenlager' },
  of: [
    {
      k: 'near', pl: 0, x: 72, z: 46, r: 10, n: 8, hold: DORF_HALTEN, wehr: 8,
      halt: {
        wort: 'Haldenlager fällt in',
        beginn: 'Ihr steht im Haldenlager! Haltet es zehn Sekunden.',
        steht: 'Der Feind wehrt sich im Haldenlager. Solange steht die Zeit still.',
        frei: 'Zu wenige Leute im Haldenlager. Die Zeit beginnt von vorn.',
      },
      sieg: 'Das Haldenlager ist in Eurer Hand. Kunz’ Heerprobe ist bestanden.',
    },
    { k: 'heerprobe', was: 'finale', sieg: 'Kunz von der Halde muss den Kammstein räumen.' },
  ],
};

const zug3 = Z('heerprobe', 'Plänkler, Scheinflucht und Hinterhalt gegen Welle drei', {
  was: 'welle3',
  ui: ['cmd:amove', 'cmd:zurueck', 'cmd:sturm'],
  kurz: 'Leichte Reiter mit Vor plänkeln lassen, Zurück locken, dann Stürmen',
  wo: { x: 42, z: 76, n: 'Westflanke' },
  hint: 'Mit „Vor“ bewerfen Eure Leichten Reiter stehende Spieße aus sicherem Abstand. Gegen hitzige Verfolger zieht Ihr sie mit „Zurück“ heraus und stürzt bei „Wende bereit“ hinein — während die Waldschützen aus dem Gehölz schießen.',
  do: [
    { a: 'heerprobe', akt: 4 },
    neu(zug4),
  ],
});

const zug2 = Z('heerprobe', 'Kunz’ Fußvolk schlagen und die erste Reihe ablösen', {
  was: 'welle2',
  ui: ['cmd:abloesen', 'heer:reserve'],
  kurz: 'Erst „Reserve wählen“, dann „Ablösen“',
  wo: { x: 72, z: 82, n: 'Kammstein' },
  hint: 'Hellebardiere rücken als zweites Treffen nach. Sobald Eure erste Reihe im Gedränge müde wird, lösen sie sie per Knopfdruck ab.',
  do: [
    { a: 'heerprobe', akt: 3 },
    neu(zug3),
  ],
});

const zug1b = Z('heerprobe', 'Horn blasen und den Reitersturm am Hang brechen', {
  was: 'welle1',
  ui: 'fv-horn',
  kurz: 'Horn blasen — Schlacht eröffnen',
  wo: { x: 72, z: 68, n: 'Nordhang' },
  hint: 'Sobald das Horn ertönt, stürmen Kunz’ Reiter bergauf gegen Eure Spitzpfähle, Spieße und Setzschilde.',
  do: [
    { a: 'heerprobe', akt: 2 },
    neu(zug2),
  ],
});

const zug1a = Z('heerprobe', 'Auf der Schlachtkarte Anhöhe besetzen und Spitzpfähle errichten lassen', {
  was: 'aufstellen',
  ui: ['fv-form:kamm', 'pionier:spitzpfaehle'],
  kurz: 'Schlachtkarte (Tab) öffnen, „Anhöhe“ wählen & Spitzpfähle außerhalb der roten Kreise setzen',
  wo: { x: 72, z: 76, n: 'Kammstein' },
  hint: 'Die Zeit ruht. Auf der Schlachtkarte siehst du Kunz’ Reichweite rot markiert. Lass deine Baumeister die Spitzpfähle außerhalb davon einschlagen — oder blas direkt ins Horn.',
  do: [
    sag(U, 'Sauber gestellt! Eure Baumeister haben die Pfähle in den Hang geschlagen, die Pavesen decken den Rücken. Jetzt blast ins Horn — schauen wir, was Kunz’ Gaul dazu sagt.', 72, 76),
    neu(zug1b),
  ],
});

export const HEERPROBE = {
  id: 'lehre4',
  n: 'Die Heerprobe am Kammstein',
  ort: 'immenwang',
  kind: 'tutorial',
  feldSchlacht: 1,
  battlefield: 'ridge',
  wetter: 'klar',
  zeit: 'mittag',
  spielmittel: 'heerprobe',
  sub: 'Immenwang, Spätsommer: Anhöhe, Reserve und Scheinflucht',
  lehrt: 'Anhöhe, Ablösen & Scheinflucht',
  intro: [
    R(U, 'Ehe Ihr ganze Heere ins offene Feld führt, kommen wir an den Kammstein. Vier Gänge, ein Bergrücken, und am Ende kein Netz.'),
    R(B, 'Drüben steht Junker Kunz von der Halde, Herr Meinlohs Neffe. Er hält Euren Hügel für einen Maulwurfshügel und hat versprochen, bis zum Abendbrot durchzureiten.', 'besorgt'),
    R(U, 'Nehmt zuerst die Anhöhe und setzt Spitzpfähle in den Hang. Danach zeige ich Euch Reserve, Ablösen, Scheinflucht — und das letzte Banner führt Ihr selbst.'),
  ],
  outro: [
    R(U, 'Kunz hat den Sattel verloren und schimpft noch im Tal auf das Gelände. Ein guter Feldherr lässt den Berg für sich arbeiten.', 'froh'),
    R(B, 'Ich habe jeden Gang mitgezählt: Anhöhe, Ablösen, Wendestoß, Feuer. Das Firngau kann sich in der Feldschlacht sehen lassen.'),
    R('spieler', 'Dann lasst das Banner stehen. Das nächste Heer soll ruhig kommen.'),
  ],
  map: ridge.map,
  openingView: { x: 72, z: 92, dist: 56, yaw: Math.PI },
  players: [
    ich({ start: 0, nokeep: true, people: 0, gold: 0, rank: 3, maxRank: 3, fieldArmy: 1, lordAt: { x: 72, z: 98 } }),
    statist('meinloh', { name: 'Junker Kunz von der Halde', start: 1, team: 1, people: 0, gold: 0, lordId: 0 }),
  ],
  prep: [
    {
      pl: 0,
      steps: [
        posten('pikeman', 16, 68, 94),
        posten('pavisier', 12, 76, 97),
        posten('banner', 1, 72, 95),
      ],
    },
    {
      pl: 1,
      steps: [
        postenNord('knight', 10, 68, 49),
        postenNord('spearman', 8, 76, 44),
        postenNord('xbowman', 6, 96, 58),
      ],
    },
  ],
  vorbereitung: {
    aktiv: 1,
    punkte: [6, 0],
    max: [6, 0],
    werke: [],
    aiDone: 1,
    nid: 1,
    bmSpawned: [0, 0],
    bmIds: [[], []],
  },
  feld: {
    titel: 'Heerprobe',
    alle: 'Truppen wählen',
    orte: [
      { id: 'immenwang', n: 'Immenwang', code: 'KeyL', x: 72, z: 127, hilfe: 'Das Dorf im Süden hinter Eurem Rücken.' },
      { id: 'kammstein', n: 'Kammstein', code: 'KeyB', x: 72, z: 76, hilfe: 'Der Höhenrücken in der Feldmitte.' },
      { id: 'haldenlager', n: 'Haldenlager', code: 'KeyN', x: 72, z: 46, hilfe: 'Kunz von der Haldes Feldlager im Norden.' },
    ],
  },
  karteInfo: {
    id: 'ridge',
    n: 'Kammstein bei Immenwang',
    ortMitte: 'Kammstein',
    ortNord: 'Haldenlager',
    ortSued: 'Immenwang',
    ambushZones: ridge.ambushZones || [],
    trossPlatz: ridge.trossPlatz || [{ x: 72, z: 119 }, { x: 72, z: 21 }],
    ...(ridge.eigenschaften || {}),
    mitteZiel: { x: 72, z: 76, n: 'Kammstein' },
    nordZiel: { x: 72, z: 46, n: 'Haldenlager' },
    suedZiel: { x: 72, z: 127, n: 'Immenwang' },
  },
  opt: { start: zeit(12, 1, 2), events: false, raids: false, crime: false, rats: false, waste: false, illness: false, fire: false },
  goals: [zug1a],
  trig: [
    { at: 0, do: [{ a: 'heerprobe', akt: 1 }] },
    { at: 10, do: [sag(U, 'Öffnet die Schlachtkarte mit Tab! Dort seht Ihr unsere Fähnlein, Kunz’ Stellung und rot seine Schussweite. Schiebt Eure Linie auf die Anhöhe und lasst die Baumeister außerhalb seiner Reichweite Spitzpfähle einschlagen.', 72, 76)] },
  ],
  tod: 'Du bist am Kammstein gefallen. Utz Riegel lässt zum Rückzug blasen.',
  fail: [
    {
      k: 'near', pl: 1, x: 72, z: 127, r: 10, n: 6, hold: DORF_HALTEN, wehr: 6,
      halt: {
        wort: 'Immenwang fällt in',
        beginn: 'Feinde in Immenwang! Werft sie binnen zehn Sekunden hinaus.',
        steht: 'Eure Leute halten in Immenwang dagegen. Solange steht die Zeit still.',
        frei: 'Zu wenige Feinde in Immenwang. Die Zeit beginnt von vorn.',
      },
      txt: 'Junker Kunz hat Immenwang besetzt.',
    },
    { k: 'units', n: 6, below: true, txt: 'Weniger als sechs Kämpfer sind noch kampffähig. Die Heerprobe ist abgebrochen.' },
  ],
  tips: [
    'Bergauf verlieren schwere Reiter ihren Schwung, bergab drückt Eure Linie härter.',
    'Leichte Reiter bewerfen stehende Spieße automatisch mit Wurfspeeren — erst bei „Wende bereit“ lohnt sich der Gegenstoß.',
  ],
};
