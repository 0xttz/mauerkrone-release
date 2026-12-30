// Welche gebackenen Figuren (assets/figuren/<datei>.mkf) eine Partei in welchem Jahr trägt. Ohne Eintrag gelten die Figuren aus js/render/figures.
//   ab = erstes Jahr der Tracht, bis = letztes. Partien ohne Kalender spielen in der Zeit mit frei: 1
// Die Zeilen folgen PARTEIEN[…].tracht; was dort steht und hier fehlt, ist noch nicht gebacken.
export const TRACHTEN = {
  orden: [{ ab: 1231, bis: 1340, datei: 'orden-1270' }, { ab: 1400, bis: 1449, datei: 'orden-1410', frei: 1 }],
  litauen: [{ ab: 1360, bis: 1449, datei: 'litauen-1410', frei: 1 }],
  polen: [{ ab: 1380, bis: 1449, datei: 'polen-1410', frei: 1 }],
  danzig: [{ ab: 1380, bis: 1449, datei: 'danzig-1410', frei: 1 }],
  prussen: [{ ab: 1200, bis: 1300, datei: 'prussen-1270', frei: 1 }],
};
// The same driver walks to the cart and sits on its bench.
const CARTER = ['peasant', [4, 1]];
// Landvolk aus der Datei volk.mkf: Figur → [Vorrat, Nummern der Personen darin]. Hut, Haube und Schürze passen zur Arbeit, die Farben mischt das Spiel je Person.
// Personen: tools/figurbau/leute.mjs, VOLK. Bauer 0 Strohhut, 1 Gugel offen, 2 Bundhaube und Schürze, 3 Kapuze, 4 alter Mann mit Filzhut, 5 barhäuptig mit Lederschürze. Bäuerin 0 Kopftuch und Schürze, 1 junge Frau, 2 alte Frau, 3 Haube und Schürze, 4 Strohhut über dem Tuch
// Wer eine eigene Person hat (PAKETE), braucht hier keine Zeile
export const VOLK = {
  peasant: ['peasant', [0, 1, 2, 3, 4, 5]], peasantF: ['peasantF', [0, 1, 2, 3, 4]],
  farmer: ['peasant', [0, 4, 2, 1]], farmerF: ['peasantF', [4, 0, 2]], dairymaid: ['peasantF', [3, 0]], weaver: ['peasantF', [0, 3, 2]],
  swineherd: ['peasant', [3, 4]], woodcutter: ['peasant', [1, 3]], quarryman: ['peasant', [5, 2]], carter: CARTER, cartman: CARTER, groom: ['peasant', [1, 5]],
};
// Mann oder Frau bleibt jeder sein Leben lang (u.fem), der Beruf wechselt. Die meisten Berufsfiguren gibt es nur einmal, etwa den Bäcker mit Schnurrbart. Steht dort eine Frau, leiht sie sich eine Person aus dem Landvolk, Bewegung und Werkzeug bleiben die des Berufs.
// Figur → [Vorrat, Nummern] wie in VOLK. figures.js meldet die Zeilen als Tracht „frau“ und „mann“ an, trachtNach() sagt, wann sie gilt. Wer hier fehlt, passt für beide: Der Zeidler trägt einen Schleier
export const FRAU = {
  peasant: ['peasantF', [0, 1, 2, 3, 4]], woodcutter: ['peasantF', [0, 1]], forester: ['peasantF', [4, 0]], quarryman: ['peasantF', [0, 2]], ironminer: ['peasantF', [0]], pitchman: ['peasantF', [2, 0]], carter: ['peasantF', [4]], cartman: ['peasantF', [4]],
  trader: ['peasantF', [3, 1]], farmer: ['peasantF', [4, 0, 2]], swineherd: ['peasantF', [2, 0]], shepherd: ['peasantF', [4]], hunter: ['peasantF', [1]], fisher: ['peasantF', [0, 4]], miller: ['peasantF', [3, 0]], baker: ['peasantF', [3]], brewer: ['peasantF', [3, 0]], innkeeper: ['peasantF', [3, 1]], cook: ['peasantF', [3]],
  bowyer: ['peasantF', [1, 0]], shafter: ['peasantF', [0]], tanner: ['peasantF', [2, 0]], smith: ['peasantF', [0]], armourer: ['peasantF', [0]], chandler: ['peasantF', [3, 2]], vintner: ['peasantF', [4]], presser: ['peasantF', [0, 1]], groom: ['peasantF', [1, 0]],
  fireman: ['peasantF', [0, 1]], priest: ['healer', [0]], nightman: ['peasantF', [2, 0]], guard: ['peasantF', [1]], judge: ['lady', [0]], thief: ['peasantF', [1, 2]], guildmaster: ['lady', [0]], courtier: ['lady', [0]], steward: ['lady', [0]], jester: ['peasantF', [1]], minstrel: ['peasantF', [1]],
};
export const MANN = { peasantF: ['peasant', [0, 1, 2, 3, 4, 5]], farmerF: ['peasant', [0, 4, 1]], dairymaid: ['peasant', [2]], weaver: ['peasant', [2, 5]], healer: ['peasant', [4]], bather: ['peasant', [5]], ratcatcher: ['peasant', [3]], lady: ['courtier', [0]] };
export const trachtNach = (kind, fem) => (fem ? (FRAU[kind] ? 'frau' : undefined) : MANN[kind] ? 'mann' : undefined);
// Diese Dateien kommen in jeder Partie sofort
export const IMMER = ['volk', 'aufgebot'];
// Diese erst, wenn jemand daraus auftaucht oder ein Bauwerk steht, das ihn braucht (js/render/figures/trachtwahl.js). So laedt eine Partie nur, was sie zeigt. Datei → Figuren darin
export const PAKETE = {
  handwerk: ['smith', 'armourer', 'miller', 'baker', 'brewer', 'innkeeper', 'cook', 'tanner', 'bowyer', 'shafter', 'ironminer', 'pitchman', 'fisher', 'forester', 'trader', 'healer'],
  reiter: ['knight'], // drei Reisige dazu, die drei Ritter stehen im Aufgebot
  stadt: ['priest', 'guard', 'judge', 'nightman', 'ratcatcher', 'bather', 'fireman', 'thief', 'guildmaster'],
  hof: ['lady', 'courtier', 'jester', 'minstrel', 'steward'],
  feld: ['shepherd', 'hunter', 'beekeeper', 'chandler', 'vintner', 'presser'],
  gefolge: ['pikeman', 'banner', 'lord'],
  mauerleute: ['ladder', 'engineer', 'sapper', 'firebug', 'climber'],
  freischar: ['bandit', 'poacher', 'ranger', 'javelin', 'axeman', 'monk', 'medic'],
};
// jahr = Zahl oder NaN (kein Kalender)
export function trachtDatei(partei, jahr) { const L = TRACHTEN[partei]; if (!L) return null; const t = Number.isFinite(jahr) ? L.find(e => jahr >= e.ab && jahr <= e.bis) : L.find(e => e.frei); return t ? t.datei : null; }
