// Regiebuch der Betriebe: wer was an welchem Platz tut, Schritt für Schritt. Reine Daten für js/sim/gewerk.js. Die Vorlage steht in docs/tagwerk, dort auch, warum etwas so abläuft.
// Fehlt ein Betrieb hier, gilt der alte Ablauf aus PLAN in js/sim/jobs.js. Eine Partei mit eigenem Modell bekommt einen eigenen Eintrag: 'danzig:quarry'.
//
//   platz    { name: [x, z, Blick, Höhe?] } örtlich bei Drehung 0, wie in js/data/spots. Feste Namen: tor (Betretpunkt), drin (im Haus, durch die Tür aus DRIN), feld1 … (Stellen auf dem Acker), tier1, tier2 (die gewählten Tiere)
//   weg      { 'a>b': [[x, z, Höhe?], …] } Zwischenpunkte, gelten auch von b nach a. Fehlt die Strecke, geht es geradeaus. 'a>drin' und 'a>tor' nimmt er auch zum Feierabend, ins Wirtshaus und bei Sturm (hofweg() in js/sim/gewerk.js), 'a>drin1' gilt bei jeder zweiten Bauform, wenn dort die Tür woanders sitzt
//   rollen   [{ versatz, zeit?, kette: [Schritt, …] }] je Arbeiter eine Rolle nach u.wi, wer keine freie findet, nimmt seine eigene
//   phasen   [rollen, rollen, rollen] statt rollen auf Feldern: Bestellen, Pflegen, Ernten. null: diese Phase läuft wie bisher
//   allein   Kette, wenn nicht alle Rollen besetzt sind oder das Warten auf den Kollegen zu lange dauert
//   nah      auf Feldern: So weit liegen feld2, feld3 … neben feld1 statt irgendwo auf dem Acker
//   mit      { ware: Kette } Griffe vor dem zweiten Gang, wenn ein Betrieb noch eine Nebenware hat (Haut, Honig)
//   zugleich Nebenware, die er mit der ersten zusammen trägt und danach an ihr Lager bringt
//   neben    [{ p, a, t, tx }] was man tut, solange nicht gearbeitet werden kann
//   regung   [{ nach, a, t, je, p? }] kleine Geste nach Schritt nach, in jedem je-ten Durchgang
//   drin     [[x, z], …] Weg ins Innere, wenn er nicht durch die Tür aus DRIN führt (Stollen)
//   ablage   { Platz: Höhe } Wird er mit Halbfertigem in der Hand weggerufen (Alarm, Feuer), legt er es an diesem Platz auf Amboss, Tisch oder Rand statt auf den Boden
//   mittag   [Sitzplatz, …] nach u.wi. Der Weg dorthin steht unter weg als 'a>mittag', für einen einzelnen Sitzplatz als 'a>mittag0'. mittagUm: Stunde, wenn nicht um MITTAG.von. Fehlt mittag, wird durchgearbeitet
//   hol      [Platz an der Halde, …], von dem ein Steinbrecher selbst zum Lager trägt, wenn kein Karren kommt, der erste freie. holMit: das leere Gefäß, mit dem er zurückkommt. last: so viele Stück trägt er (Standard: carry des Betriebs)
//   anstehen Platz mit Abstand zur Halde. Es lädt immer nur einer, der Nächste wartet hier
//   trage    [[Platz, über?], …] nach u.wi: Hier steht das Gefäß dessen, der ohne Karren trägt (holMit), einen Schritt hinter ihm. über: Platz, an dem der Weg dorthin vorbeiführt. So viele tragen höchstens gleichzeitig
//   lade     [Blick, …] zu hol: so herum stellt er die Kraxe dort ab, sie steht dann hinter ihm. Der Platz gehört dem Träger allein, wer etwas auf die Halde legt, hat seinen eigenen
//   zweiter  so voll muss die Halde sein (Anteil), damit auch der Zweite trägt
//   stueck   1 auf Feldern: Beim Bestellen und Ernten ist jede Rolle ein Stück des Ackers. Welches dran ist, folgt aus dem Rest auf dem Feld und der Zahl der Ernten (b.cyc). umlauf: So viele Beete wechseln sich ab, wuchs: Faktor auf das Wachstum
//   raus     [Platz, …] auf dem Acker: Wer dort weggerufen wird, geht über weg 'tor>…' hinaus und wieder hinein statt durch das stehende Korn
//   fest     1 auf Feldern: Die Rollen stehen an festen Plätzen statt an zufälligen Stellen. phasen[3]: zwei Ketten für die Ernte allein, je eine Hälfte des Ackers
//   gefaess  [Last, Platz] das Gefäß, in dem er zum Lager trägt und das er leer wieder mitbringt. Ist nichts mehr zu holen, kommt es an seinen Platz
//   wechsel  1: nach jedem Durchgang die nächste Rolle, 2: eine zufällige
//   ziel     { name: [x, z, Blick] } Plätze für Tiere, treib: davon der, zu dem das ausgesuchte zuerst soll: der Platz, an dem gearbeitet wird: Vor jedem Durchgang wird das nächste Tier der Herde ausgesucht, tier1 ist die Stelle hinter ihm. nah: 1 das nächste statt dem, das am längsten nicht dran war. trog: [x, z, Blick, Abstand] dort stehen sie beim Fressen
//   melken   1: Vor jedem Durchgang wird eine Kuh ausgesucht. tier1: dort stellt sie das Joch ab, tier2: dort melkt sie
//   rezept   { 1: Eintrag } eigener Eintrag für das zweite Erzeugnis (b.prod)
//   zeit     Anteil der heutigen Dauer, mit dem gerechnet wird (Standard 1), etwa 0.975, damit das Mittagessen hineinpasst
//
// Schritt: p Platz · a Bewegung · t Takte bei Tempo 1 (heb und setz: GRIFF, schwere Last: t: SCHWER) · rest: 1 nimmt auf, was der Zeitausgleich übrig lässt (sonst der längste Schritt)
//   treib Platz: Er geht nach p und treibt das Tier dabei vor sich her auf diesen Platz · vieh 'dreh' das Tier wendet, bevor der Schritt beginnt, 'los' es läuft geschoren zur Herde, 'frei' es darf wieder gehen, 'ruf' die Herde kommt an den Trog · rein: 1 zu treib, das Tier verschwindet danach im Stall
//   falls Last ('' = leere Hand): Der Schritt entfällt, wenn er gerade etwas anderes in der Hand hat
//   auf [Last, Menge] danach in der Hand. 'ware' heißt: das Erzeugnis in der Menge dieses Durchgangs
//   ab 1 legt weg · ['pileup', n] auf die Halde, ['pileup', n, 1] und behält das Gefäß · ['st', name, n] bereit für den Kollegen (b.st)
//   wird [Last, Menge] verwandelt sich im Treffer der Bewegung · braucht [name, höchstens] wartet auf etwas aus b.st und nimmt es, solange zeigt er warte (sonst idle). vorher 1: er wartet schon, bevor er hingeht
//   h Zielhöhe für heb und setz (0,1), ein Eimer am Haken hängt bei 0,39 und 0,52 vor dem Mann · wz [Werkzeug, …] statt des Werkzeugs seines Berufs · bild Zustand des Werkstücks (js/render/werkstueck.js) · rueck: 1 Schleife rückwärts (Kurbel) · ganz: 1 dauert nur ganze Schleifen, was übrig bleibt, steht er am Ende aufrecht da · fest: 1 hier keine Pause davor · tx Satz für die Tafel, höchstens 36 Zeichen
//   drauf [Ding, von, bis] oder eine Liste davon: was in diesem Teil jeder Schleife (0 bis 1) vorn auf dem Werkzeug liegt, mit einer 1 dahinter in Schleifen seit Beginn · stueck so viele davon verteilen sich auf alle Schleifen, dann heißt das Ding im Bild drauf + Anzahl (teigling3) · liegt: 1 die mitgebrachte Last liegt bei diesem Schritt vor ihm und nicht in der Hand · lehnt: 1 sein Gerät lehnt danach sofort wieder an der Wand, es verblasst nicht in der Hand
//   erst     so viele Takte steht er noch am alten Platz, bevor er hierher geht: Wer gesessen hat, steht erst auf
//   draussen Griffe außerhalb des Hofs (im Wald, beim Kranken), einzeln abgerufen mit aussen() in js/sim/gewerk.js
//   eimer    [Platz, …] nach u.wi: Dort steht der Eimer, mit dem er zum Feuer läuft, dorthin kommt er zurück. Die Griffe dazu sind draussen[0] und draussen[1], nachgefüllt wird am Platz schoepf0, schoepf1
//   brunnen als Platz p: am nächsten Brunnen des Dorfs, dafür gilt die Rolle nur, wenn einer nah genug steht. Als Feld am Betrieb: 1 = er ist selbst einer
// Werkstätten stehen in js/data/gewerke-handwerk.js, Brunnen, Feuerwache, Heilerin, Holzfäller und Pechsieder in js/data/gewerke-dienste.js
import { HANDWERK } from './gewerke-handwerk.js';
import { DIENSTE } from './gewerke-dienste.js';
import { HOEFE } from './gewerke-hof.js';
export { BEET } from './gewerke-hof.js';
export const GRIFF = 6, SCHWER = 10;                       // Takte für Aufnehmen und Absetzen
export const RAST = { mal: 60, sitz: 6, brot: 24, krug: 24, auf: 6, von: 11.3, bis: 13.2, anfang: 30 }; // Mittag. anfang: Kommt er am nächsten Platz nur noch so kurz zum Arbeiten, geht er gar nicht erst hin
export const WARTEN = { steh: 50, pause: 30, schau: 20, rest: 150 };  // so lange steht man, ehe die Nebenarbeit beginnt, dazwischen, und so oft schaut man nach, ob es weitergeht. rest: Danach hebt man vor vollem Lager auch auf, wenn nur ein Teil Platz hat
// Was jemand tut, der vor vollem Lager oder ohne Rohstoff an seinem Platz wartet und keine eigene Nebenarbeit hat (neben): [Bewegung, Takte, Drehung]. plausch: nach so vielen Takten geht er auf einen Schwatz ins Dorf, höchstens so weit (Takte Weg), so lange. Auch wer eine Nebenarbeit hat, geht dann
export const VERWEILEN = [['sit', 84, 0], ['strecken', 24, 0], ['idle', 34, 0.7], ['sweep', 70, 0], ['idle', 34, -0.7], ['sitzkrug', 24, 0]], PLAUSCH = { nach: 320, weg: 90, von: 110, bis: 190 };
// Takte je Schleife und Treffer darin, wie es die Tabellen des Regiebuchs rechnen. Schritte enden am Ende einer Schleife
export const SCHLEIFE = {
  hammer: [14, 7], brechen: [14, 7], schieben: [14, 6], tauchen: [22, 9], seilziehen: [28, 7], kurbeln: [14, 7], treten: [14, 7], binden: [20, 15], dreschen: [14, 7], schoepfen: [28, 12], stampfen: [10, 6], wetzen: [10, 5], ernten: [20, 9], griff: [8, 4],
  pruefen: [14, 7], strecken: [24, 12], pour: [26, 12], bless: [30, 15], drink: [36, 12], talk: [34, 17], eat: [24, 12], pluck: [16, 8], fish: [34, 20], reap: [18, 5], hacken: [13, 8],
};
// Blickrichtungen und Punkte vor einem Mann: at = [x, z, Blick], r nach rechts, f nach vorn, dreh = Blick gegen seinen gedreht
const N = Math.PI, S = 0, O = Math.PI / 2, W = -Math.PI / 2, rund = v => Math.round(v * 1000) / 1000;
const vor = (at, r, f, dreh = 0) => [rund(at[0] + f * Math.sin(at[2]) - r * Math.cos(at[2])), rund(at[1] + f * Math.cos(at[2]) + r * Math.sin(at[2])), at[2] + dreh];

// ---------- Steinbruch ----------
// Maße einer Bruchstelle vor dem Mann, der an der Wand steht: Wand, Vorderkante und Höhe des Absatzes, in dessen Fuge die Keile sitzen. Danach bauen js/render/models/land.js die Wand und js/render/werkstueck.js den Block.
// stein: ein zugerichteter Stein, wie er auf der Kraxe, auf der Halde und auf dem Karren liegt (breit, hoch, tief)
export const BRUCH = { wand: 0.50, vorn: 0.28, absatz: 0.27, zurueck: 0.20, block: [0.34, 0.26, 0.24], stein: [0.18, 0.095, 0.14], kraxe: 0.29, halde: [-1.62, 1.72] };
// Drei Stellen, jede gehört den ganzen Tag einem Mann: Wand (Keile, Brechen), einen Schritt zurück (Spalten, Aufladen), mit dem Rücken zur Kraxe, die links von ihm steht, und mit dem Rücken zur Halde
const STELLE = { A: [-0.98, -0.34, W], B: [-0.30, -1.00, N], C: [0.78, -0.52, O] };
const bruchplatz = (n, z) => ({ ['wand' + n]: STELLE[n], ['block' + n]: vor(STELLE[n], 0, -BRUCH.zurueck), ['kraxe' + n]: vor(STELLE[n], -BRUCH.kraxe, -BRUCH.zurueck - 0.01, N), ['halde' + n]: [-0.98, z, O] });
const bruchweg = (n, zurHalde, vomTor) => Object.fromEntries(['wand', 'block', 'kraxe'].flatMap(p => [[p + n + '>halde' + n, zurHalde], ['tor>' + p + n, vomTor]]));
const brechen = (n, keile, spalten) => [
  { p: 'wand' + n, a: 'hammer', wz: ['sledge', 'chisel'], t: keile, bild: 'keile', tx: 'Setzt Keile in die Wand' },
  { p: 'wand' + n, a: 'brechen', t: 70, bild: 'riss', tx: 'Bricht einen Block' },
  { p: 'block' + n, a: 'idle', t: 6, bild: 'faellt', tx: 'Lässt den Block kommen' },
  { p: 'block' + n, a: 'hammer', wz: ['sledge', 'chisel'], t: spalten, rest: 1, bild: 'spalten', tx: 'Spaltet den Block' },
  { p: 'block' + n, a: 'ernten', wz: [], t: 40, bild: 'laden', tx: 'Legt die Steine auf die Kraxe' },
  { p: 'kraxe' + n, a: 'heb', t: SCHWER, auf: ['stone', 4], bild: 'weg', tx: 'Nimmt die Kraxe auf' },
  { p: 'halde' + n, a: 'setz', t: SCHWER, ab: ['pileup', 4], auf: ['kraxe', 1], tx: 'Trägt vier Stein zur Halde' },
  { p: 'kraxe' + n, a: 'setz', ab: 1, bild: 'leer', tx: 'Kommt mit der leeren Kraxe zurück' },
];

// ---------- Eisengrube ----------
// gleis: Mitte des Gleises und wie weit der Hunt vor oder hinter dem Mann rollt. haspel: Umdrehungen, bis der Kübel oben ist
export const GRUBE = { gleis: -1.0, hunt: 0.60, haspel: 3, halde: [1.34, 1.74], klotz: [-0.42, 1.60] };
const winden = b => [
  { p: 'kurbel', a: 'kurbeln', t: 42, bild: 'auf', tx: 'Dreht die Haspel' },
  { p: 'kuebel', a: 'heb', t: SCHWER, h: 0.39, auf: ['eimerVoll', 1], tx: 'Nimmt den Kübel vom Haken' },
  { p: 'kippe', a: 'pour', wz: ['erzeimer'], t: 26, wird: ['eimer', 1], ...(b ? { ab: ['pileup', 1, 1] } : {}), bild: 'kippt', tx: 'Kippt das Erz auf die Halde' },
  { p: 'kuebel', a: 'setz', h: 0.39, ab: 1, tx: 'Hängt den Kübel ein' },
  { p: 'kurbel', a: 'kurbeln', t: 42, rueck: 1, bild: 'ab', tx: 'Lässt den Kübel hinunter' },
];

// ---------- Fuhrmann ----------
// Laden und Abladen in Takten: absteigen, einige Griffe (aufheben und absetzen je griff, dazwischen dreh), aufsteigen. griff ist gerade: In der Mitte wechselt die Last die Hand, in der Rechnung und im Bild im selben Takt
// hand: so viel nimmt er auf einmal auf die Arme, bis: so viele Griffe höchstens. Mit der Zunft der Fuhrleute sind es doppelt so viele Stücke, dann packt er größer zu
// weile: so viele Takte bleibt er höchstens länger stehen, als die Griffe brauchen. leer, beladen: Gang des Ochsen in Kacheln je Sekunde, gemach: um diesen Faktor geht er höchstens langsamer, flott: um diesen schneller, damit die Fuhre so lange dauert, wie sie soll. eile: so schnell höchstens, wenn ihn ein anderer Karren aufgehalten hat, bis zu nachholen Takte holt er so herein
export const FUHRE = { ab: 10, griff: 6, dreh: 4, auf: 10, hand: { stone: 4, iron: 3 }, bis: 4, weile: 110, leer: 1.95, beladen: 1.65, gemach: 0.7, flott: 1.15, eile: 1.25, nachholen: 240 };
// Was eine Fuhre einbringt, hängt nicht davon ab, wie umständlich der Weg um Halde und Lager gerade ist: Sie dauert genau so lange, wie die Wirtschaft es für diese Entfernung vorsieht (soll() in js/sim/fuhre.js).
// Das Maß dafür: je menge Stück einmal zu Fuß vom Tor des Betriebs zum Lager und zurück, so schnell (tempo, Kacheln je Sekunde), dazu halt Takte. karren: der Ochsenkarren, traeger: jemand aus dem Betrieb mit der Kraxe
export const RICHTMASS = { karren: { menge: 10, tempo: 1.35, halt: 60 }, traeger: { menge: { stone: 2, iron: 1 }, tempo: 1.75, halt: 16 } };
// halt: [x, z, Richtung] örtlich, wo er hält, auch andersherum. Beim Bruch und bei der Grube die Achse neben der Halde, beim Posten der Ochse des abgestellten Karrens. mitte und r: die Halde selbst, lade: dort steht der Fuhrmann und greift zu (der Platz, der dem Karren am nächsten ist), auf der Seite der Straße, den Trägern aus dem Weg. zweit: Lädt vorn schon einer, hält der Nächste hier, an der anderen Seite der Halde
export const HALDE = {
  quarry: { mitte: BRUCH.halde, r: 0.34, lade: [[-1.80, 2.32], [-2.24, 1.50]], halt: [[-1.62, 3.0, W], [-1.62, 4.0, W]], zweit: [[-3.0, 1.15, S]] },
  ironmine: { mitte: GRUBE.halde, r: 0.36, lade: [[1.70, 2.28], [1.94, 1.80]], halt: [[1.34, 3.5, W], [2.5, 1.74, S], [1.34, 4.5, W]] },
  oxpost: { halt: [[0, 1.5, W], [0, 2.5, W], [3, 0.5, S], [0, 3.5, W]], stall: [-0.9, 0.05, N], tor: [-0.9, 1.35] },
};

export const GEWERKE = {
  ...HANDWERK, ...DIENSTE,
  quarry: {
    platz: { ...bruchplatz('A', 1.28), ...bruchplatz('B', 1.72), ...bruchplatz('C', 2.16), karre: [0.42, 1.72, O], trage: [0.55, 2.20, 2.36], trage2: [0.62, 2.66, W], vorn: [0.02, 2.56, O], lade: [-1.62, 2.30, N], anstehen: [-0.45, 2.92, W], stapel1: [-0.90, 1.52, W], stapel2: [-0.90, 1.98, W], krug: [0.15, 1.95, N] },
    weg: {
      ...bruchweg('A', [], [[-0.40, 1.80], [-0.55, 1.00]]), ...bruchweg('B', [[-0.28, -0.40], [-0.30, 1.20]], [[-0.20, 1.20], [-0.28, -0.40]]), ...bruchweg('C', [[0.20, -0.20], [0.00, 0.60], [-0.35, 1.70]], [[0.00, 0.80], [0.20, -0.20]]),
      // Die zweite Kraxe lehnt vorn neben dem Tor
      ...Object.fromEntries(['wand', 'block', 'kraxe'].flatMap(p => [[p + 'A>vorn', [[-0.55, 1.00], [-0.40, 1.80]]], [p + 'B>vorn', [[-0.28, -0.40], [-0.20, 1.20]]], [p + 'C>vorn', [[0.20, -0.20], [0.00, 0.80]]]])),
      ...Object.fromEntries(['tor', 'trage', 'vorn', 'anstehen'].map(p => [p + '>lade', [[-1.20, 2.60]]])), // hinter denen vorbei, die an der Halde absetzen
      ...Object.fromEntries([['lade', [[-1.20, 2.60], [-0.35, 2.55]]], ['anstehen', [[-0.30, 2.50]]]].flatMap(([p, L]) => [[p + '>mittag0', [...L, [-0.15, 1.70]]], [p + '>mittag1', [...L, [0.00, 0.60], [0.95, 0.40]]], [p + '>mittag2', [...L, [0.00, 0.80]]]])),
      'tor>haldeC': [[-0.60, 2.02]], 'trage>haldeC': [[-0.60, 2.02]], // am Pfosten vorbei
      ...Object.fromEntries(['wandB', 'blockB', 'kraxeB', 'haldeA', 'haldeB', 'haldeC', 'stapel1', 'stapel2', 'trage', 'krug', 'karre'].map(p => [p + '>mittag1', [...(/^(halde|stapel)/.test(p) ? [[-0.35, 1.60]] : []), ...(p.endsWith('B') && p !== 'haldeB' ? [] : [[0.00, 0.60]]), [0.95, 0.40]]])), // von hinten herum an seinen Platz, nicht zwischen den Sitzenden hindurch
      ...Object.fromEntries(['wandC', 'blockC', 'kraxeC'].flatMap(p => ['karre', 'krug', 'mittag'].map(q => [p + '>' + q, [[0.20, -0.20], [0.00, 0.60]]]))), // um den Stein am Kran herum
    },
    hol: ['lade'], holMit: 'kraxe', lade: [N], trage: [['trage'], ['trage2', 'vorn']], zweiter: 0.1, last: 3, anstehen: 'anstehen', mittag: [[0.55, 1.26, 2.6], [1.00, 0.98, W], [0.50, 0.74, 0.6]],
    rollen: [{ versatz: 0, kette: brechen('A', 42, 61) }, { versatz: 88, kette: brechen('B', 42, 47) }, { versatz: 176, kette: brechen('C', 42, 43) }],
    neben: [
      { p: 'stapel1', a: 'griff', t: 72, tx: 'Stapelt um, weil kein Karren kommt' }, { p: 'karre', a: 'dig', t: 80, tx: 'Schaufelt Splitter in die Karre' }, { p: 'krug', a: 'sit', t: 80, tx: 'Wartet auf den Karren' },
      { p: 'stapel2', a: 'griff', t: 72, tx: 'Klopft die Halde gerade' },
    ],
    regung: [{ nach: 1, a: 'griff', t: 8, je: 3, tx: 'Fährt mit der Hand über den Bruch' }, { nach: 1, a: 'strecken', t: 24, je: 4, tx: 'Wischt sich den Staub ab' }, { nach: 1, a: 'drink', t: 36, je: 6, tx: 'Trinkt einen Schluck' }],
  },
  ironmine: {
    platz: {
      wandA: [-0.10, 0.98, N], korbA: [-0.12, 0.80, W], klotzS: [-0.05, 1.58, S], klotz: [-0.05, 1.60, W], haldeA: [0.70, 1.90, O],
      kurbel: [0.66, 1.12, N], kuebel: [0.70, 1.12, 1.97], haldeB: [0.72, 1.48, O], kippe: [0.86, 1.52, 1.14], // so nah an der Halde, dass das Erz darauf fällt
      gleis: [-1.00, 2.15, N], korbC: [-1.00, 1.97, W], haldeC: [1.10, 2.30, N], ruhe: [0.20, 2.10, N], trage: [-0.45, 2.58, O], trage2: [-1.00, 2.58, O], vorn: [-0.80, 2.28, W], lade: [1.56, 2.30, N], anstehen: [0.30, 2.60, O],
    },
    drin: [[-1.0, 0.1]],
    weg: { // zwischen Klotz und Zaun ist es eng, also vorn herum
      ...Object.fromEntries(['wandA', 'korbA', 'klotzS', 'klotz', 'kurbel', 'kuebel'].flatMap(p => ['gleis', 'korbC'].map(q => [p + '>' + q, [...(p.endsWith('A') ? [[0.20, 1.30]] : []), [0.12, 1.95], [-0.30, 2.22]]]))),
      ...Object.fromEntries(['tor', 'trage', 'vorn', 'anstehen'].map(p => [p + '>lade', [...(p === 'trage' || p === 'vorn' ? [[0.10, 2.32]] : []), [0.75, 2.55], [1.25, 2.62]]])), // hinter dem vorbei, der dort absetzt
      'tor>haldeA': [[0.68, 2.27]], 'tor>haldeB': [[0.68, 2.27]], 'korbC>haldeC': [[0.36, 2.34]], 'gleis>haldeC': [[0.36, 2.34]],
      'haldeA>mittag0': [[0.62, 1.50]], 'haldeC>mittag0': [[0.70, 1.60]], ...Object.fromEntries([['lade', [[1.25, 2.62], [0.74, 2.45]]], ['anstehen', []]].flatMap(([p, L]) => [[p + '>mittag0', [...L, [0.72, 2.30], [0.70, 1.60]]], [p + '>mittag1', [...L, [0.68, 2.27]]], [p + '>mittag2', [...L, [0.10, 2.28]]]])), 'haldeC>mittag2': [[0.10, 2.28]], 'haldeA>mittag2': [[0.40, 2.28]], // keiner steigt über die Beine der anderen
    },
    hol: ['lade'], holMit: 'kraxe', lade: [W], trage: [['trage'], ['trage2', 'vorn']], zweiter: 0.5, anstehen: 'anstehen', zeit: 0.97, mittag: [[0.12, 1.32, S], [0.36, 1.92, W], [-0.62, 1.95, O]], // um den Klotz herum, im Hof: Vor dem Zaun gehen die Träger
    rollen: [
      { versatz: 0, kette: [
        { p: 'wandA', a: 'brechen', t: 112, bild: 'brocken', tx: 'Haut Erz' },
        { p: 'wandA', a: 'ernten', wz: [], t: 20, bild: 'sammeln', tx: 'Liest das Erz in den Korb' },
        { p: 'korbA', a: 'heb', t: SCHWER, auf: ['erz', 1], tx: 'Hebt den Korb auf' },
        { p: 'klotzS', a: 'setz', t: SCHWER, ab: 1, tx: 'Trägt das Erz zum Klotz' },
        { p: 'klotz', a: 'hammer', wz: ['sledge'], t: 70, rest: 1, bild: 'scheiden', tx: 'Klopft das Taube ab' },
        { p: 'klotzS', a: 'heb', t: SCHWER, auf: ['erz', 1] },
        { p: 'haldeA', a: 'setz', t: SCHWER, ab: ['pileup', 1], auf: ['korb', 1], tx: 'Schüttet Erz auf die Halde' },
        { p: 'korbA', a: 'setz', ab: 1, tx: 'Bringt den leeren Korb zurück' },
      ] },
      { versatz: 87, kette: [...winden(0), ...winden(1)] },
      { versatz: 174, kette: [
        { p: 'gleis', a: 'griff', t: 8, wird: ['schub', 1], tx: 'Schiebt den leeren Hunt in den Berg' },
        { p: 'drin', a: 'idle', t: 150, rest: 1, wird: ['seil', 1], tx: 'Ist im Berg' },
        { p: 'gleis', a: 'setz', ab: 1, tx: 'Zieht den Hunt heraus' },
        { p: 'gleis', a: 'dig', t: 40, bild: 'leeren', tx: 'Schaufelt den Hunt leer' },
        { p: 'korbC', a: 'heb', t: SCHWER, auf: ['erz', 1], tx: 'Hebt den Korb auf' },
        { p: 'haldeC', a: 'setz', t: SCHWER, ab: ['pileup', 1], auf: ['korb', 1], tx: 'Trägt Erz zur Halde' },
        { p: 'korbC', a: 'setz', ab: 1, tx: 'Bringt den leeren Korb zurück' },
      ] },
    ],
    neben: [
      { p: 'klotz', a: 'hammer', wz: ['sledge'], t: 70, tx: 'Scheidet Erz nach' }, { p: 'kurbel', a: 'griff', t: 72, tx: 'Schmiert die Welle' }, { p: 'ruhe', a: 'sit', t: 80, tx: 'Wartet auf den Karren' },
      { p: 'gleis', a: 'sweep', t: 70, tx: 'Kehrt das Gleis frei' },
    ],
    regung: [{ nach: 0, a: 'strecken', t: 24, je: 4, tx: 'Wischt sich den Staub ab' }, { nach: 4, a: 'drink', t: 36, je: 6, tx: 'Trinkt einen Schluck' }],
  },
  ...HOEFE, // Felder, Gärten, Vieh: gewerke-hof.js
  oxpost: { // gefahren wird nach js/sim/fuhre.js, hier steht nur, was er ohne Fuhre tut
    platz: { heu: [-0.85, 1.0, N], ochse: [-0.45, 0.72, -2.6], rad: [0.44, -0.2, N], bank: [0.55, 1.12, S] }, weg: {}, rollen: [],
    neben: [{ p: 'heu', a: 'sweep', t: 78, tx: 'Gabelt Kuno Heu hin' }, { p: 'ochse', a: 'griff', t: 72, tx: 'Striegelt Kuno' }, { p: 'rad', a: 'griff', t: 72, tx: 'Schmiert ein Rad' }, { p: 'bank', a: 'sit', t: 80, tx: 'Macht Pause' }],
  },
};
