// Regiebuch für Brunnen, Feuerwache, Heilerin, Holzfäller und Pechsieder. Datenform und Felder stehen am Anfang von js/data/gewerke.js, die Vorlage in docs/tagwerk/gewinnung.md, die Bilder dazu in js/render/werkstueck-dienste.js.
import { SPOTS, ZUBER } from './spots/stadt.js';
const N = Math.PI, S = 0, O = Math.PI / 2, W = -Math.PI / 2;
const wege = (A, B, P) => Object.fromEntries(A.flatMap(a => B.map(b => [a + '>' + b, P]))); // dieselben Zwischenpunkte für viele Strecken

// Ablage neben dem Messplatz und um den Nähstuhl. Je [Blickrichtung,
// Standhöhe der Last]. Die vordere Kirch- und Domstufe liegen tiefer
// als die Füße. Eine Kerzenkiste fasst den Vorrat für zwei Messen.
export const ABLAGE = {
  chapel: [[O, 0], [W, 0]],
  church: [[W, 0.067], [-0.13, 0]],
  minster: [[-0.60, 0.08], [0.60, 0.08]],
  abbey: [[0.60, 0.05], [N, 0.05]],
  kapellenzelt: [[-0.36, 0], [-2.57, 0]],
  bower: [[O, 0.05], [0.17, 0.05], [2.97, 0.05]],
};
export const fach = (b, d, n = 0) => {
  const anzahl = b.t === 'bower' ? (b.robes || 0) + n : Math.ceil(((b.candle || 0) + n) / (4 * d.faith));
  return Math.min(anzahl, ABLAGE[b.t].length);
};

// ---------- Brunnen ----------
// Er steht auf dem Tritt links vor dem Schacht: Dort hängt er den Eimer ein, dreht sich zur Kurbel und gießt ins linke Becken. Ins rechte trägt er ihn herum. Der Eimer hängt immer am Haken, wenn keiner ihn hat. Im rechten Becken schwimmt der Löscheimer
// boden: Höhe des Pflasters, tritt: Höhe des Tritts, achse: Höhe der Welle über dem Grund, seil: hier läuft es von der Trommel, trommel: ihr Halbmesser, haken: so hoch hängt der Bügel des Eimers, wasser: Spiegel im Schacht, umdrehungen: bis unten
export const BRUNNEN = { boden: 0.06, tritt: 0.22, achse: 0.86, seil: [-0.085, 0.26], trommel: 0.085, haken: 0.69, wasser: 0.12, umdrehungen: 3, becken: [0.79, 0.66], rand: 0.43 };
const TRITT = ['haken', 'kurbel', 'linkes'], AB = [[-0.16, 1.06, 0.06]];
const wasser = (p, tx) => [
  { p: 'kurbel', a: 'kurbeln', t: 42, rueck: 1, tx: 'Lässt den Eimer hinunter' },
  { p: 'kurbel', a: 'kurbeln', t: 42, tx: 'Kurbelt den vollen Eimer herauf' },
  { p: 'haken', a: 'heb', t: 8, h: 0.6, auf: ['wassereimer', 1], tx: 'Nimmt den Eimer vom Haken' },
  { p, a: 'pour', wz: ['pail'], t: 26, wird: ['leereimer', 1], tx },
  { p: 'haken', a: 'setz', h: 0.6, ab: 1, tx: 'Hängt den Eimer wieder ein' },
];
const well = {
  platz: { kurbel: [-0.265, 0.80, O, 0.22], haken: [-0.40, 0.68, 2.498, 0.22], linkes: [-0.42, 0.68, W, 0.22], rechtes: [0.42, 0.66, O, 0.06], kehren: [0.22, 1.04, S, 0.06], rast: [0.30, 1.02, S, 0.06], schoepf0: [0.34, 0.68, O, 0.06] },
  weg: { ...wege(TRITT, ['kehren', 'rast', 'tor'], AB), ...wege(TRITT, ['rechtes', 'schoepf0'], [...AB, [0.28, 1.00, 0.06]]) },
  wechsel: 1, brunnen: 1, // Mittag macht er im dritten Durchgang
  eimer: ['schoepf0'],
  draussen: [{ a: 'heb', t: 9, h: 0.6, auf: ['bucket', 1], tx: 'Greift den Löscheimer' }, { a: 'setz', t: 8, h: 0.6, ab: 1, tx: 'Wirft den Eimer zurück ins Becken' }, { a: 'setz', t: 8, h: 0.6, ab: 1, tx: 'Hängt den Eimer wieder ein' }],
  rollen: [{ kette: wasser('linkes', 'Gießt das linke Becken voll') }, { kette: wasser('rechtes', 'Gießt das rechte Becken voll') }, { kette: [
    { p: 'kurbel', a: 'griff', wz: ['lappen'], t: 48, tx: 'Schmiert die Welle' },
    { p: 'kehren', a: 'sweep', t: 56, tx: 'Kehrt das Pflaster' },
    { p: 'rast', a: 'sitzbrot', t: 48, tx: 'Isst sein Brot auf dem Brunnenplatz' },
    { p: 'rast', a: 'sitzkrug', t: 48, tx: 'Trinkt einen Schluck' },
  ] }],
  neben: [{ p: 'kehren', a: 'sweep', t: 60, tx: 'Kehrt das Pflaster' }, { p: 'rast', a: 'sit', t: 80, tx: 'Sitzt am Brunnen' }],
  regung: [{ nach: 4, a: 'strecken', t: 24, je: 3, tx: 'Streckt den Rücken' }],
};

// ---------- Feuerwache ----------
// Einer sorgt für Wasser, einer für das Gerät, am nächsten Tag umgekehrt. Gibt es einen Brunnen in der Nähe, holt der eine dort frisches Wasser für den Bottich, sonst gießt er das alte aus den Löscheimern und füllt sie aus dem Bottich
// reihe: hier stehen drei volle Eimer bereit, bottich: Mitte, haken: der Feuerhaken an der Wand
export const WACHE = { bottich: [0.98, 0.72], haken: [0.09, 0.24], leer: 'eimerplatz', weit: 13 };
const VORN = [-1.05, 0.98], firewatch = {
  platz: { eimerplatz: [0.66, 1.34, N], bottich: [0.42, 0.66, O], reihe1: [-0.82, 1.24, S], reihe2: [-0.46, 1.24, S], gosse: [0.30, 1.40, S], wetz: [-0.05, 1.43, S], stange: [-0.38, 0.56, N], haken: [0.02, 0.62, N], remise: [-0.54, 0.78, N], bank: [-1.05, 0.66, S], schoepf0: [0.42, 0.72, O], schoepf1: [1.06, 1.33, N] },
  weg: { ...wege(['bottich', 'schoepf0', 'haken', 'stange', 'remise', 'mittag'], ['eimerplatz', 'schoepf1'], [[0.38, 1.20]]), ...wege(['schoepf1', 'eimerplatz'], ['drin'], [[0.38, 1.20]]), ...Object.assign({}, ...['bank', 'mittag0'].map(p => ({ ...wege(['eimerplatz', 'schoepf1'], [p], [[0.38, 1.20], VORN]), ...wege(['haken', 'remise', 'bottich', 'schoepf0', 'reihe1', 'reihe2', 'gosse', 'wetz', 'mittag1', 'tor', 'drin'], [p], [VORN]), ...wege(['stange'], [p], [[-0.50, 0.94], VORN]) }))), ...wege(['bank'], ['drin'], [VORN]), ...wege(['bank'], ['mittag1'], [VORN, [-0.54, 1.04], [-0.10, 1.10]]), ...wege(['reihe1', 'reihe2'], ['mittag1'], [[-0.54, 1.04], [-0.10, 1.10]]), ...wege(['bank'], ['stange'], [VORN, [-0.50, 0.94]]), // auf die Bank setzt man sich von vorn
    ...wege(['reihe1', 'reihe2'], ['eimerplatz', 'schoepf1', 'gosse', 'wetz', 'bottich', 'schoepf0', 'haken'], [[-0.54, 1.04], [-0.10, 1.10]]) },
  mittag: [[-1.05, 0.66, S], [-0.08, 1.42, S]] /* am Rand, nicht im Weg der Eimer */, wechsel: 1, eimer: ['reihe1', 'reihe2'],
  draussen: [{ a: 'heb', t: 9, auf: ['bucket', 1], tx: 'Greift den Löscheimer' }, { a: 'setz', t: 8, ab: 1, tx: 'Stellt den Löscheimer zurück' }],
  rollen: [
    { kette: [ // mit Brunnen
      { p: 'eimerplatz', a: 'heb', auf: ['leereimer', 1], tx: 'Nimmt den leeren Eimer' },
      { p: 'brunnen', a: 'tauchen', wz: [], drauf: [['leereimer', 0, 0.42, 1], ['volleimer', 0.42, 99, 1]], t: 22, wird: ['wassereimer', 1], tx: 'Schöpft am Brunnen' },
      { p: 'bottich', a: 'pour', wz: ['pail'], t: 26, wird: ['leereimer', 1], tx: 'Füllt den Löschbottich' },
      { p: 'eimerplatz', a: 'setz', ab: 1, tx: 'Stellt den Eimer zurück' },
      { p: 'bottich', a: 'griff', wz: ['lappen'], t: 48, tx: 'Wischt den Bottich ab' },
      { p: 'wetz', a: 'wetzen', t: 60, tx: 'Schärft das Feuerbeil' },
    ] },
    { kette: [
      { p: 'stange', a: 'griff', wz: [], t: 48, tx: 'Prüft die Ledereimer' },
      { p: 'haken', a: 'pruefen', wz: ['feuerhaken'], t: 28, tx: 'Prüft den Feuerhaken' },
      { p: 'remise', a: 'sweep', t: 60, tx: 'Kehrt die Remise' },
      { p: 'bank', a: 'sit', t: 90, tx: 'Behält die Dächer im Auge' },
    ] },
    { kette: ['reihe1', 'reihe2'].flatMap(p => [ // ohne Brunnen
      { p, a: 'heb', auf: ['wassereimer', 1], tx: 'Nimmt einen Löscheimer' },
      { p: 'gosse', a: 'pour', wz: ['pail'], t: 26, wird: ['leereimer', 1], tx: 'Gießt das alte Wasser weg' },
      { p: 'bottich', a: 'tauchen', wz: [], drauf: [['leereimer', 0, 0.42, 1], ['volleimer', 0.42, 99, 1]], t: 22, wird: ['wassereimer', 1], tx: 'Füllt ihn frisch aus dem Bottich' },
      { p, a: 'setz', ab: 1, tx: 'Stellt den vollen Eimer bereit' },
    ]) },
  ],
  neben: [{ p: 'stange', a: 'griff', wz: [], t: 48, tx: 'Prüft die Ledereimer' }, { p: 'bank', a: 'sit', t: 80, tx: 'Behält die Dächer im Auge' }],
  regung: [{ nach: 2, a: 'strecken', t: 24, je: 4, tx: 'Hebt die Nase in den Wind' }],
};

// ---------- Heilerin ----------
// Sie schneidet Kräuter, hängt sie auf, nimmt trockene herunter, zerstößt sie, siedet den Trank und füllt ihn ab. Wird jemand krank, stellt sie hin, was sie trägt, und geht mit dem Arzneikorb los
// kessel, tisch, gestell, moerser: Mitte der Geräte, der Mörser steht am Boden. draussen: Griffe beim Kranken, zusammen 45 Takte bis zur Wirkung. voraus: so viele Takte, bevor der Kranke daheim ist, bricht sie auf
export const HEILERIN = { kessel: [0.5, 1.4], tisch: [1.4, 1.28], gestell: [-1.22, 1.12], moerser: [1.00, 0.97], voraus: 5 };
const UM = [0.98, 0.70], healer = {
  platz: { sammel: [0.80, 0.36, O], beet: [0.56, -0.62, O], gestell: [-1.02, 1.62, N], moerser: [1.00, 0.72, S], tisch: [1.24, 0.86, S], kessel: [0.50, 0.94, S], arznei: [1.54, 0.86, S] },
  weg: {
    ...wege(['moerser', 'tisch', 'arznei', 'kessel'], ['beet'], [[0.62, 0.34]]), ...wege(['sammel'], ['beet'], [[0.62, 0.30]]), ...wege(['sammel', 'moerser', 'tisch', 'arznei', 'kessel'], ['tor'], [[0.16, 0.92], [0.02, 1.50]]), ...wege(['sammel', 'moerser', 'tisch', 'arznei', 'kessel'], ['gestell'], [[0.16, 0.92], [-0.14, 1.50], [-0.62, 1.62]]),
    ...wege(['beet'], ['tor'], [[0.56, 0.26], [0.14, 0.88], [0.02, 1.50]]), ...wege(['beet'], ['gestell'], [[0.56, 0.26], [0.10, 0.88], [-0.14, 1.50], [-0.62, 1.62]]), ...wege(['gestell'], ['tor'], [[-0.62, 1.62], [-0.10, 1.56], [0.10, 1.90]]), ...wege(['beet'], ['mittag'], [[0.56, 0.26]]), ...wege(['gestell'], ['mittag'], [[-0.62, 1.62], [-0.14, 1.50]]),
    ...wege(['sammel', 'moerser', 'tisch', 'arznei', 'kessel'], ['drin'], [[0.16, 0.76], [-0.50, 0.58]]), ...wege(['beet'], ['drin'], [[0.56, 0.26], [0.16, 0.62], [-0.50, 0.58]]), ...wege(['gestell'], ['drin'], [[-0.62, 1.62], [-0.14, 1.50], [-0.10, 0.80], [-0.50, 0.58]]), ...wege(['tor'], ['drin'], [[0.02, 1.50], [-0.06, 0.80], [-0.50, 0.58]]),
    ...wege(['tisch', 'arznei'], ['tor'], [UM, [0.16, 0.92], [0.02, 1.50]]), ...wege(['tisch', 'arznei'], ['gestell'], [UM, [0.16, 0.92], [-0.14, 1.50], [-0.62, 1.62]]), ...wege(['tisch', 'arznei'], ['drin'], [UM, [0.16, 0.76], [-0.50, 0.58]]), ...wege(['tisch', 'arznei'], ['kessel', 'mittag'], [UM]), ...wege(['kessel'], ['arznei', 'tisch'], [UM]), // vor dem Mörser vorbei
  },
  ablage: { tisch: 0.42 }, mittag: [[0.20, 0.72, S]],
  rollen: [{ versatz: 0, kette: [
    { p: 'sammel', a: 'heb', auf: ['korb', 1], tx: 'Nimmt den Kräuterkorb' },
    { p: 'beet', a: 'setz', ab: 1, tx: 'Stellt den Korb ans Beet' },
    { p: 'beet', a: 'ernten', wz: ['messer', 'krautbund'], t: 40, tx: 'Schneidet Kräuter' },
    { p: 'beet', a: 'heb', auf: ['kraeuter', 1], tx: 'Hebt den vollen Korb auf' },
    { p: 'gestell', a: 'setz', ab: 1, tx: 'Stellt ihn ans Trockengestell' },
    { p: 'gestell', a: 'griff', wz: ['krautbund'], t: 32, tx: 'Hängt die frischen Bunde auf' },
    { p: 'gestell', a: 'griff', wz: ['trockenbund'], t: 24, tx: 'Nimmt die trockenen herunter' },
    { p: 'gestell', a: 'heb', auf: ['trockenkraut', 1], tx: 'Nimmt den Korb auf' },
    { p: 'sammel', a: 'setz', ab: 1, tx: 'Stellt ihn an den Arzneitisch' },
    { p: 'moerser', a: 'stampfen', wz: ['stoessel'], t: 60, tx: 'Zerstößt die Kräuter im Mörser' },
    { p: 'tisch', a: 'griff', wz: [], t: 16, tx: 'Siebt sie in die Schale' },
    { p: 'tisch', a: 'heb', h: 0.42, auf: ['pulver', 1], tx: 'Nimmt die Schale' },
    { p: 'kessel', a: 'pour', wz: ['krautkipp'], t: 26, wird: ['schale', 1], tx: 'Setzt den Trank an' },
    { p: 'tisch', a: 'setz', h: 0.42, ab: 1, tx: 'Stellt die Schale auf den Tisch' },
    { p: 'kessel', a: 'stir', t: 57, rest: 1, fest: 1, tx: 'Rührt den Trank' },
    { p: 'tisch', a: 'heb', h: 0.42, auf: ['schale', 1], fest: 1, tx: 'Nimmt die Schale' },
    { p: 'kessel', a: 'tauchen', wz: [], drauf: [['schaleleer', 0, 0.42, 1], ['schalevoll', 0.42, 99, 1]], t: 22, wird: ['trank', 1], tx: 'Schöpft den Trank' },
    { p: 'arznei', a: 'pour', wz: ['trankkipp'], t: 26, wird: ['schale', 1], tx: 'Füllt ihn in die Flaschen' },
    { p: 'tisch', a: 'setz', h: 0.42, ab: 1, tx: 'Stellt die Schale zurück' },
  ] }],
  draussen: [
    { a: 'setz', ab: 1, tx: 'Stellt den Arzneikorb ab' }, { a: 'griff', wz: [], t: 8, tx: 'Fühlt die Stirn' }, { a: 'pour', t: 20, tx: 'Gibt den Trank' }, { a: 'talk', t: 5, tx: 'Redet dem Kranken gut zu' }, { a: 'heb', auf: ['arznei', 1], tx: 'Nimmt den Korb wieder auf' },
    { a: 'heb', h: 0.42, auf: ['arznei', 1], tx: 'Nimmt den Arzneikorb' }, { a: 'setz', h: 0.42, ab: 1, tx: 'Stellt den Arzneikorb zurück' },
  ],
  neben: [{ p: 'gestell', a: 'griff', wz: [], t: 48, tx: 'Wendet die Bunde' }],
  regung: [{ nach: 8, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};

// ---------- Holzfäller ----------
// Im Wald: fällen, zurücktreten, entasten, ein Stück abschlagen, schultern. Der Baum fällt von ihm weg. Im Hof sägt er den Stamm auf dem Bock zu Bohlen, beim nächsten Baum spaltet er ihn am Hackklotz
// bock, klotz: Mitte der Geräte. am: so weit hinter dem Stumpf steht er am liegenden Stamm, neben: so weit daneben
export const HOLZ = { bock: [0.33, 0.88], klotz: [-0.98, 1.02], am: 0.62, neben: 0.56, faellt: 17, liegt: 62, sinkt: 18, kahl: 1, fallweg: { breit: 1.1, krone: 0.85 } };
// faellt: Takte vom letzten Schlag, bis der Stamm liegt, liegt: so lange bleibt er danach, in den letzten sinkt Takten versinkt er. kahl: Griff in draussen, nach dem unten keine Äste mehr daran sind. fallweg: So weit räumen Müßige den Platz, bevor er zuschlägt: am Stamm breit, unter den Ästen krone mal Kronenradius
const woodcutter = {
  platz: { bock: [0.03, 0.90, O], klotz: [-0.61, 1.02, W], leg: [-0.61, 1.02, N], sitz: [-0.10, 0.52, S] },
  weg: { ...wege(['klotz', 'leg'], ['bock', 'sitz', 'mittag'], [[-0.08, 1.04]]), ...wege(['klotz', 'leg'], ['drin'], [[-0.08, 1.04], [-0.08, 0.62]]) },
  mittag: [[-0.10, 0.52, S]], wechsel: 1, zeit: 1.03,
  rollen: [
    { zeit: 0.88, kette: [
      { p: 'bock', a: 'setz', h: 0.45, ab: 1, tx: 'Legt den Stamm auf den Sägebock' },
      { p: 'bock', a: 'saw', t: 24, rest: 1, tx: 'Sägt ihn zu Bohlen' },
      { p: 'bock', a: 'heb', h: 0.45, auf: ['ware'], tx: 'Schultert die Bohlen' },
    ] },
    { kette: [
      { p: 'leg', a: 'setz', ab: 1, tx: 'Legt den Stamm am Hackklotz ab' },
      { p: 'klotz', a: 'hammer', wz: ['beil'], t: 28, rest: 1, tx: 'Spaltet Scheite' },
      { p: 'leg', a: 'heb', auf: ['ware'], tx: 'Schultert das Holz' },
    ] },
  ],
  draussen: [
    { a: 'chop', t: 28, tx: 'Fällt einen Baum' }, { a: 'hammer', wz: ['axe'], t: 14, fest: 1, tx: 'Schlägt die Äste ab' }, { a: 'dreschen', wz: ['axe'], t: 14, fest: 1, tx: 'Haut ein Stück ab' }, { a: 'heb', auf: ['log', 1], fest: 1, tx: 'Schultert den Stamm' }, { a: 'idle', t: 8, fest: 1, tx: 'Wartet, bis der Baum liegt' },
  ],
  neben: [{ p: 'klotz', a: 'wetzen', t: 70, tx: 'Schärft die Axt' }, { p: 'klotz', a: 'griff', wz: [], t: 72, tx: 'Schichtet Scheite auf' }, { p: 'bock', a: 'sweep', t: 60, tx: 'Fegt die Späne zusammen' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Macht Brotzeit' }],
  regung: [{ nach: 1, a: 'pruefen', t: 14, je: 5, tx: 'Prüft das geschnittene Holz' }],
};

// ---------- Pechsieder ----------
// Er sticht im Moor Kienholz und Pech, siedet es im Kessel und lässt es durch die Rinne in den Eimer ablaufen. Aus dem Eimer kommt es ins Fass
// kessel, fass: Mitte des Kessels und des Fasses, auf dem abgefüllt wird, ablauf: Ende der Rinne am Kessel und ihre Höhe, holz: Stapel Kienholz, je, zahl: Reihe der leeren Fässer
export const PECH = { kessel: [-1.34, 0.12], fass: [1.28, 1.20], ablauf: [-0.77, 0.34, 0.27], holz: [-0.86, 1.06], je: 0.17, zahl: 3 };
const STEG = [[0.16, 0.50], [0.28, 0.49, 0.11], [0.76, 0.47, 0.11], [0.88, 0.46]], pitchery = { // STEG: quer hinüber zum Schilf
  platz: { eimer: [0.50, 1.12, N], buehne: [0.98, -0.56, O, 0.12], kessel: [-1.40, 0.70, N], holz: [-0.86, 0.86, S], ablauf: [-0.66, 0.505, W], zapfen: [-0.66, 0.505, -2.0], reihe: [0.22, 1.62, O], fass: [0.90, 1.20, O], sitz: [-0.10, 1.32, S], schilf: [1.36, 0.42, O] },
  weg: {
    ...wege(['eimer', 'fass', 'reihe', 'sitz', 'mittag'], ['buehne'], [[0.36, 0.88], [0.44, 0.70, 0.11], [0.76, -0.40, 0.11]]), ...wege(['buehne'], ['kessel'], [[0.62, -0.50, 0.11], [-0.34, 0.06, 0.11], [-0.50, 0.74], [-1.00, 0.86]]), ...wege(['buehne'], ['holz', 'ablauf', 'zapfen'], [[0.62, -0.50, 0.11], [-0.34, 0.06, 0.11], [-0.50, 0.50]]), ...wege(['buehne'], ['tor'], [[0.76, -0.40, 0.11], [0.44, 0.70, 0.11], [0.20, 1.00], [0.02, 1.50]]),
    ...wege(['kessel'], ['eimer', 'fass', 'ablauf', 'zapfen'], [[-1.00, 0.86], [-0.52, 0.74]]), ...wege(['kessel'], ['tor', 'reihe', 'sitz', 'mittag'], [[-1.00, 0.84], [-0.50, 0.90]]), ...wege(['holz'], ['eimer', 'fass', 'tor', 'reihe', 'sitz', 'mittag'], [[-0.50, 0.90]]),
    ...wege(['tor'], ['eimer', 'fass', 'schilf'], [[0.02, 1.50], [0.24, 1.16]]), ...wege(['reihe'], ['fass', 'eimer', 'schilf'], [[0.14, 1.36], [0.30, 1.20]]),
    ...wege(['eimer', 'fass', 'reihe', 'sitz', 'schilf', 'tor', 'ablauf', 'zapfen', 'holz'], ['drin'], [[-0.42, 0.62], [-0.50, 0.10], [-0.74, -0.18]]), ...wege(['kessel'], ['drin'], [[-1.00, 0.86], [-0.52, 0.74], [-0.50, 0.10], [-0.74, -0.18]]), ...wege(['buehne'], ['drin'], [[0.62, -0.50, 0.11], [-0.34, 0.06, 0.11], [-0.74, -0.16]]),
    ...wege(['ablauf', 'zapfen'], ['schilf'], STEG), ...wege(['holz'], ['schilf'], [[-0.50, 0.90], ...STEG]), ...wege(['kessel'], ['schilf'], [[-1.00, 0.86], [-0.52, 0.74], ...STEG]), ...wege(['schilf'], ['drin'], [...STEG.slice().reverse(), [-0.42, 0.62], [-0.50, 0.10], [-0.74, -0.18]]),
  },
  mittag: [[-0.10, 1.32, S]], zeit: 0.94,
  rollen: [{ versatz: 0, kette: [
    { p: 'eimer', a: 'heb', auf: ['eimer', 1], tx: 'Nimmt den Schöpfeimer' },
    { p: 'buehne', a: 'schoepfen', wz: [], drauf: [['pechleer', 0, 0.43, 1], ['pechpail', 0.43, 99, 1]], t: 28, wird: ['pecheimer', 1], tx: 'Schöpft Pech aus dem Moor' },
    { p: 'kessel', a: 'pour', wz: ['pechkipp'], t: 26, wird: ['eimer', 1], tx: 'Gießt das Pech in den Kessel' },
    { p: 'ablauf', a: 'setz', ab: 1, tx: 'Stellt den Eimer unter die Rinne' },
    { p: 'holz', a: 'heb', auf: ['scheite', 1], tx: 'Holt Kienholz' },
    { p: 'kessel', a: 'setz', ab: 1, tx: 'Legt Kienholz nach' },
    { p: 'kessel', a: 'stir', t: 57, rest: 1, fest: 1, zuende: 1, tx: 'Rührt das Pech' },
    { p: 'zapfen', a: 'griff', wz: [], t: 16, fest: 1, zuende: 1, tx: 'Lässt das Pech ablaufen' },
    { p: 'reihe', a: 'heb', auf: ['pechfass', 1], fest: 1, zuende: 1, tx: 'Holt ein leeres Fass' },
    { p: 'fass', a: 'setz', h: 0.42, ab: 1, tx: 'Legt es zum Füllen bereit' },
    { p: 'ablauf', a: 'heb', auf: ['pecheimer', 1], tx: 'Nimmt den vollen Eimer' },
    { p: 'fass', a: 'pour', wz: ['fasskipp'], t: 26, wird: ['eimer', 1], tx: 'Füllt das Pech ins Fass' },
    { p: 'eimer', a: 'setz', ab: 1, tx: 'Stellt den Eimer ab' },
    { p: 'fass', a: 'hammer', wz: ['hammer'], t: 16, tx: 'Schlägt den Spund ein' },
    { p: 'fass', a: 'heb', h: 0.42, auf: ['ware'], tx: 'Schultert das Pechfass' },
  ] }],
  neben: [{ p: 'kessel', a: 'stir', t: 72, tx: 'Kratzt den Kessel aus' }, { p: 'fass', a: 'hammer', wz: ['hammer'], t: 70, tx: 'Schlägt Fassreifen nach' }, { p: 'schilf', a: 'ernten', t: 60, wz: ['messer'], tx: 'Schneidet Schilf' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Sitzt, wo der Rauch nicht hinzieht' }],
  regung: [{ nach: 9, a: 'strecken', t: 24, je: 4, tx: 'Reibt sich den Rauch aus den Augen' }],
};

// ---------- Grubenräumer und Rattenfängerin ----------
// Haufen und Ratten sucht js/sim/jobs.js (PLAN.clean, PLAN.ratter), hier steht nur, was sie daheim tun, wenn die Gassen sauber sind
const nightman = {
  platz: { grube: [0.30, 1.00, O], schaufel: [0.06, 0.36, N], blumen: [-0.55, 0.24, -2.19], tisch: [-0.50, 0.86, W] }, weg: {}, rollen: [],
  neben: [{ p: 'grube', a: 'dig', t: 60, tx: 'Wirft Kalk in die Grube' }, { p: 'schaufel', a: 'griff', wz: ['lappen'], t: 56, tx: 'Putzt seine Schaufel' }, { p: 'blumen', a: 'pour', wz: ['pail'], t: 52, tx: 'Gießt seine Blumen' }, { p: 'tisch', a: 'drink', wz: ['goblet'], t: 72, tx: 'Trinkt allein aus dem Silberbecher' }],
};
const ratter = {
  platz: { falle: [0.20, 0.95, S], klotz: [-0.36, 1.00, N], netz: [-0.80, 1.00, 0.3], dackel: [0.05, 0.80, N] }, rollen: [],
  weg: { 'falle>tor': [[0.0, 0.98], [-0.12, 1.15]], 'dackel>tor': [[-0.10, 1.05]], 'netz>dackel': [[-0.30, 1.00]], ...wege(['falle', 'dackel'], ['drin'], [[-0.10, 1.00], [-0.70, 0.95], [-0.88, 0.60]]) },
  neben: [{ p: 'falle', a: 'griff', wz: [], t: 56, tx: 'Steckt Käse in die Fallen' }, { p: 'klotz', a: 'griff', wz: ['messer'], t: 48, tx: 'Schneidet Käse für die Fallen' }, { p: 'netz', a: 'griff', wz: ['net'], t: 64, tx: 'Flickt das Netz' }, { p: 'dackel', a: 'ernten', wz: [], t: 40, tx: 'Krault den Dackel' }],
};

// ---------- Badehaus ----------
// Ein Eimer für den Weg vom warmen Zuber ins große Becken. Er steht
// unter den Handtüchern, solange die Baderin den Zuber umrührt.
const bath = {
  platz: { eimer: [-0.10, 0.99, N], becken: SPOTS.bath.work[0].slice(0, 3), zuber: SPOTS.bath.work[1].slice(0, 3) },
  weg: {
    ...wege(['zuber', 'becken', 'eimer'], ['tor'], [[-0.18, 1.79]]),
    ...wege(['zuber', 'becken', 'eimer', 'mittag'], ['drin'], [[-0.53, 1.64], ...ZUBER]),
    'tor>drin': ZUBER,
  },
  mittag: [[-0.25, 1.62, S]],
  rollen: [{ kette: [
    { p: 'eimer', a: 'heb', auf: ['leereimer', 1], tx: 'Greift den Badeeimer' },
    { p: 'zuber', a: 'tauchen', wz: [], drauf: [['leereimer', 0, 0.42, 1], ['volleimer', 0.42, 99, 1]], t: 22, wird: ['wassereimer', 1], tx: 'Schöpft Wasser aus dem Zuber' },
    { p: 'becken', a: 'pour', wz: ['pail'], t: 26, wird: ['leereimer', 1], tx: 'Gießt das Wasser ins Becken' },
    { p: 'eimer', a: 'setz', ab: 1, tx: 'Stellt den Badeeimer zurück' },
    { p: 'zuber', a: 'stir', t: 57, tx: 'Rührt das Badewasser um' },
  ] }],
};
export const DIENSTE = { well, firewatch, healer, woodcutter, pitchery, nightman, ratter, bath };
