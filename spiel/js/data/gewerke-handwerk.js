// Regiebuch der Werkstätten. Datenform und Felder stehen am Anfang von js/data/gewerke.js, die Vorlage in docs/tagwerk/handwerk.md, die Bilder dazu in js/render/werkstueck-handwerk.js.
const N = Math.PI, S = 0, O = Math.PI / 2, W = -Math.PI / 2;
const wege = (A, B, P) => Object.fromEntries(A.flatMap(a => B.map(b => [a + '>' + b, P]))); // dieselben Zwischenpunkte für viele Strecken

// ---------- Backhaus ----------
// Kreislauf der Bretter: Auf dem Tisch liegt ein Stapel, eines trägt die Teiglinge zum Schragen, dort kommt das Brot darauf zurück, geht zum Auskühlen ans Regal und am nächsten Tag hinaus. Darum rückt er während des Backens das kühle Brot von A nach B und trägt am Ende B fort, das warme bleibt auf A
// tisch, schragen, regal: Mitte der Bretter darauf. js/render/models/land.js baut die Möbel danach
export const BACKHAUS = { schragen: [0.73, 0.30], regal: { z: 1.38, a: 1.22, b: 1.62 }, haufen: [-0.88, 0.70] };
const TISCH = ['knet', 'mitte', 'brett'], OFEN = ['ofen', 'bock'], REGAL = ['regalA', 'regalB'];
const bakery = {
  platz: { sack: [-0.62, 0.30, W], knet: [-0.60, 0.70, W], mitte: [-0.60, 0.92, W], brett: [-0.60, 1.14, W], ofen: [1.06, 0.30, N], bock: [1.06, 0.30, W], regalA: [BACKHAUS.regal.a, 1.71, N], regalB: [BACKHAUS.regal.b, 1.71, N], holz: [1.24, 0.36, 2.3], schwelle: [0.10, 0.72, S] },
  weg: {
    'tor>sack': [[-0.28, 1.60], [-0.32, 0.62]], ...wege([...TISCH, 'sack'], [...OFEN, 'holz'], [[-0.32, 0.76], [0.98, 0.76]]), ...wege([...TISCH, 'sack'], REGAL, [[-0.32, 0.92], [0.78, 1.56], [0.92, 1.73]]), ...wege([...OFEN, 'holz'], REGAL, [[0.80, 0.98], [0.78, 1.56], [0.92, 1.73]]),
    ...wege([...OFEN, 'holz'], ['mittag', 'schwelle'], [[0.98, 0.76]]), ...wege(REGAL, ['mittag', 'schwelle'], [[0.92, 1.73], [0.78, 1.56]]), ...wege(['sack'], ['mittag', 'schwelle'], [[-0.32, 0.62]]), ...wege([...OFEN, 'holz'], ['drin'], [[1.00, 0.64], [0.68, 0.72]]), ...wege(REGAL, ['drin'], [[0.92, 1.69]]), ...wege(OFEN, ['tor'], [[0.98, 0.76], [0.90, 0.96]]),
  },
  mittag: [[0.20, 0.50, S]], mittagUm: 10, zeit: 0.975,
  rollen: [{ versatz: 0, kette: [
    { p: 'sack', a: 'setz', ab: 1, tx: 'Stellt das Mehl an den Tisch' },
    { p: 'knet', a: 'griff', t: 24, wz: [], tx: 'Schüttet Mehl auf den Tisch' },
    { p: 'knet', a: 'knead', t: 84, rest: 1, tx: 'Knetet den Teig' },
    { p: 'ofen', a: 'schieben', t: 42, lehnt: 1, wz: ['haken'], tx: 'Zieht die Glut nach vorn' },
    { p: 'mitte', a: 'griff', t: 48, wz: [], tx: 'Formt die Laibe' },
    { p: 'brett', a: 'heb', h: 0.35, auf: ['teig', 1], tx: 'Hebt das Teigbrett auf' },
    { p: 'bock', a: 'setz', h: 0.42, ab: 1, tx: 'Stellt das Teigbrett an den Ofen' },
    { p: 'ofen', a: 'schieben', t: 56, lehnt: 1, wz: ['schieber'], drauf: ['teigling', 0.12, 0.46], stueck: 8, tx: 'Schießt die Laibe ein' },
    { p: 'regalA', a: 'heb', h: 0.42, auf: ['laibe', 1], fest: 1, tx: 'Rückt das kühle Brot weiter' },
    { p: 'regalB', a: 'setz', h: 0.42, ab: 1, fest: 1, tx: 'Rückt das kühle Brot weiter' },
    { p: 'ofen', a: 'strecken', t: 24, fest: 1, tx: 'Wartet auf die Kruste' },
    { p: 'ofen', a: 'schieben', t: 56, lehnt: 1, wz: ['schieber'], drauf: ['laib', 0.46, 0.90], stueck: 7, fest: 1, tx: 'Holt das Brot heraus' },
    { p: 'bock', a: 'heb', h: 0.42, auf: ['laibe', 1], tx: 'Hebt das warme Brot auf' },
    { p: 'regalA', a: 'setz', h: 0.42, ab: 1, tx: 'Stellt das Brot zum Auskühlen' },
    { p: 'regalB', a: 'griff', t: 16, wz: [], tx: 'Klopft auf die kühlen Laibe' },
    { p: 'regalB', a: 'heb', h: 0.42, auf: ['ware'], tx: 'Nimmt das kühle Brot' },
  ] }],
  neben: [{ p: 'ofen', a: 'schieben', lehnt: 1, wz: ['haken'], t: 70, tx: 'Kehrt den Ofen aus' }, { p: 'regalB', a: 'griff', t: 72, wz: [], tx: 'Ordnet die Brote' }, { p: 'knet', a: 'griff', t: 72, wz: [], tx: 'Kratzt den Backtisch ab' }, { p: 'schwelle', a: 'sit', t: 80, tx: 'Wartet auf Mehl' }],
  regung: [{ nach: 4, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};

// ---------- Waffenschmied ----------
// Das Eisen kommt auf der Kraxe, er stellt sie rücklings ab und zieht den Stab mit der Zange heraus. Bis zum Trog bleibt der Stab in der Zange: in der Glut, auf dem Amboss, im Wasser.
// kurbel: Mitte des Rads am Blasebalg, stein: Mitte des Schleifsteins und sein Radius
export const SCHMIEDE = { kurbel: [-0.32, 0.69, -1.0], stein: [-0.85, 0.39, 1.10], radius: 0.225 };
const h5 = 0.05, glut = [
  { p: 'eisen', a: 'setz', t: 8, ab: 1, tx: 'Stellt das Eisen ab' },
  { p: 'zieh', a: 'heb', auf: ['stab', 1], tx: 'Greift einen Stab mit der Zange' },
  { p: 'esse', a: 'setz', h: 0.62, ab: 1, tx: 'Legt den Stab in die Glut' },
  { p: 'balg', a: 'kurbeln', t: 56, fest: 1, tx: 'Kurbelt den Blasebalg' },
  { p: 'esse', a: 'heb', h: 0.62, auf: ['glut', 1], fest: 1, tx: 'Zieht den glühenden Stab heraus' },
];
const schmied = {
  platz: { eisen: [-0.10, 1.55, O], zieh: [0.06, 1.55, W], esse: [1.10, -0.56, N, h5], balg: [-0.055, -0.80, W, h5], amboss: [0.05, 0.16, S, h5], trog: [1.55, 0.62, S, h5], stein: [-0.28, 1.10, W, h5], bank: [0.62, 1.24, S] },
  weg: { ...wege(['balg', 'esse'], ['stein', 'eisen', 'zieh', 'bank', 'mittag'], [[0.62, -0.20], [0.62, 0.70]]), ...wege(['amboss'], ['stein', 'eisen', 'zieh', 'bank', 'mittag'], [[0.54, 0.34], [0.54, 0.84]]), ...wege(['amboss'], ['trog'], [[0.54, 0.34]]), ...wege(['trog'], ['esse', 'balg'], [[1.05, 0.50]]), ...wege(['trog'], ['stein', 'eisen', 'zieh', 'bank', 'mittag'], [[1.05, 0.66]]), ...wege(['tor'], ['eisen'], [[0.20, 1.80]]), ...wege(['zieh'], ['stein'], [[0.00, 1.32]]), ...wege(['stein'], ['tor'], [[0.08, 1.44]]), ...wege(['amboss'], ['tor'], [[0.54, 0.34], [0.56, 0.60]]), ...wege(['balg'], ['tor'], [[0.58, 0.40]]), ...wege(['trog'], ['tor'], [[1.12, 0.70]]),
    ...wege(['eisen', 'stein'], ['drin'], [[-0.36, 0.76]]), ...wege(['zieh'], ['drin'], [[-0.16, 1.24], [-0.36, 0.76]]), ...wege(['esse', 'balg', 'amboss'], ['drin'], [[0.56, 0.40], [0.28, 0.82], [-0.30, 0.78]]), ...wege(['trog'], ['drin'], [[1.05, 0.66], [0.28, 0.82], [-0.30, 0.78]]), ...wege(['tor'], ['drin'], [[0.08, 1.44], [-0.12, 1.16], [-0.36, 0.76]]) },
  ablage: { amboss: 0.42, trog: 0.42 }, mittag: [[0.62, 1.24, S]], zeit: 0.975,
  neben: [{ p: 'amboss', a: 'griff', wz: ['lappen'], t: 72, tx: 'Putzt den Amboss' }, { p: 'stein', a: 'schleifen', wz: ['messer'], t: 70, tx: 'Schleift sein Messer' }, { p: 'esse', a: 'schieben', wz: ['haken'], t: 56, tx: 'Hält die Glut wach' }, { p: 'bank', a: 'sit', t: 80, tx: 'Wartet auf Eisen' }],
  regung: [{ nach: 2, a: 'strecken', t: 24, je: 4, tx: 'Wischt sich die Stirn' }],
  rollen: [{ versatz: 0, kette: [...glut,
    { p: 'amboss', a: 'hammer', t: 98, rest: 1, fest: 1, tx: 'Schlägt die Klinge aus' },
    { p: 'trog', a: 'tauchen', wz: [], drauf: [['zangenglut', 0, 0.44, 1], ['zangenklinge', 0.44, 99, 1]], t: 22, wird: ['klinge', 1], fest: 1, tx: 'Löscht die Klinge im Trog' },
    { p: 'stein', a: 'schleifen', wz: ['blatt'], t: 50, tx: 'Schleift die Schneide' },
    { p: 'stein', a: 'griff', wz: ['blatt'], t: 16, wird: ['ware'], tx: 'Setzt Griff und Knauf an' },
    { p: 'stein', a: 'pruefen', wz: ['schwert'], t: 14, tx: 'Prüft die Klinge' },
  ] }],
};
const smith = { ...schmied, rezept: { 1: { ...schmied, rollen: [{ versatz: 0, kette: [...glut, // Streitkolben
  { p: 'amboss', a: 'hammer', t: 98, rest: 1, fest: 1, tx: 'Schmiedet die Schlagblätter' },
  { p: 'trog', a: 'tauchen', wz: [], drauf: [['zangenkolbenglut', 0, 0.44, 1], ['zangenkolben', 0.44, 99, 1]], t: 22, wird: ['kolben', 1], fest: 1, tx: 'Löscht den Kolben im Trog' },
  { p: 'amboss', a: 'hammer', wz: ['hammer', 'kolbenlinks'], t: 28, wird: ['ware'], tx: 'Treibt den Stiel hinein' },
  { p: 'amboss', a: 'pruefen', wz: ['streitkolben'], t: 14, tx: 'Wiegt den Kolben in der Hand' },
] }] } } };

// ---------- Mühle ----------
// Zwei Wege in den Turm: Der Müller drischt vor der Treppe, rafft das Korn in den Sack und trägt ihn hinein. Der Knecht zieht seine Garben mit der Winde auf den Speicherboden und lässt das Mehl herunter. Für mehr reicht die Zeit eines Durchgangs nicht
// tuch: Mitte des Dreschtuchs, haken: hier hängt die Last, seil: hier zieht der Knecht, oben: Höhe des Balkens, stein: der liegende Mühlstein
export const MUEHLE = { tuch: [-1.145, 2.06], haken: [1.25, 1.30], seil: [0.933, 1.408], oben: 2.86, stein: [1.63, 0.40] };
const mill = {
  platz: { leg: [-0.90, 2.06, W], dresch: [-0.36, 2.06, W], haken: [1.25, 1.535, N], winde: [0.72, 1.48, 1.90], stein: [1.63, 0.91, N], rast: [1.86, 1.72, -0.5] }, // Wer wartet, kehrt oder sitzt, tut es mindestens 0,37 neben jedem Halt und jeder Ecke der Wege, dann geht der andere im Bogen um ihn herum (vortritt.js)
  weg: { ...wege(['haken'], ['tor', 'leg', 'dresch'], [[0.66, 1.86]]), ...wege(['haken'], ['winde'], [[0.98, 1.62]]), ...wege(['haken'], ['stein'], [[1.66, 1.46]]), ...wege(['haken'], ['rast', 'mittag'], [[1.42, 1.90]]), ...wege(['tor', 'leg', 'dresch', 'winde'], ['rast'], [[0.66, 1.86], [1.42, 1.90]]), ...wege(['tor', 'leg', 'dresch', 'winde'], ['stein'], [[0.66, 1.86], [1.42, 1.90], [1.66, 1.46]]), ...wege(['leg', 'dresch', 'winde'], ['mittag'], [[0.66, 1.86]]), ...wege(['mittag'], ['stein'], [[1.42, 1.90], [1.66, 1.46]]), ...wege(['rast'], ['stein'], [[1.72, 1.46]]), ...wege(['stein'], ['drin'], [[1.66, 1.46], [1.42, 1.90], [0.66, 1.92]]) },
  mittag: [[1.02, 2.08, 0.5], [1.80, 2.12, -0.5]], zeit: 0.975,
  rollen: [
    { versatz: 0, kette: [
      { p: 'leg', a: 'setz', ab: 1, tx: 'Legt die Garben auf das Tuch' },
      { p: 'dresch', a: 'dreschen', t: 42, rest: 1, tx: 'Drischt das Korn aus' },
      { p: 'leg', a: 'ernten', wz: [], t: 20, tx: 'Rafft das Korn in den Sack' },
      { p: 'leg', a: 'heb', auf: ['korn', 1], tx: 'Schultert den Kornsack' },
      { p: 'drin', a: 'idle', t: 6, wird: ['ware'], tx: 'Schüttet auf und mahlt' },
    ] },
    { versatz: 40, kette: [
      { p: 'haken', a: 'setz', ab: 1, tx: 'Hängt die Garben an die Winde' },
      { p: 'winde', a: 'seilziehen', t: 56, rest: 1, tx: 'Zieht die Garben in den Turm' },
      { p: 'haken', a: 'heb', auf: ['ware'], tx: 'Nimmt das Mehl vom Haken' },
    ] },
  ],
  neben: [{ p: 'stein', a: 'hammer', wz: ['hammer'], t: 70, tx: 'Schärft den Mühlstein' }, { p: 'dresch', a: 'sweep', t: 70, tx: 'Kehrt die Spreu zusammen' }, { p: 'rast', a: 'sit', t: 80, tx: 'Wartet auf Korn' }],
  regung: [{ nach: 0, a: 'strecken', t: 24, je: 6, tx: 'Schaut nach dem Wind' }],
};

// ---------- Brauhaus ----------
// Der Korb steht links von ihm, wenn er sich zur Kiepe bückt: Dorthin legt ernten ab. Den Sud lässt er durch eine Rinne in den Kühlbottich laufen. Leere Fässer liegen in einer Reihe, das vorderste nimmt er, die anderen rollen nach
// hahn: Rinne am Kessel, bock: hier wird das Fass gefüllt, reihe: vorderstes leeres Fass, je: Abstand, zahl: so viele liegen dort höchstens
export const BRAUHAUS = { hahn: [1.26, 0.80], bock: [0.665, 1.32], reihe: [0.655, 1.97], je: 0.195, zahl: 5 };
const HOPFEN = ['kiepe', 'schoepf', 'korb'];
const brewery = {
  platz: { kiepe: [-0.36, 0.52, O], schoepf: [-0.20, 0.52, W], korb: [-0.13, 0.80, W], tritt: [0.46, 0.10, O, 0.12], hahn: [0.87, 0.80, O], stapel: [0.42, 1.97, O], fass: [0.42, 1.32, O], bank: [0.12, 1.12, S], reifen: [-0.60, 1.18, W] },
  weg: { ...wege(['tor'], ['schoepf', 'korb'], [[-0.16, 1.60], [-0.08, 0.78]]), ...wege(['tor'], ['kiepe'], [[-0.16, 1.60], [-0.10, 0.64], [-0.22, 0.52]]), ...wege(['kiepe'], ['mittag', 'bank', 'fass'], [[-0.20, 0.52], [-0.06, 0.68]]), ...wege(['kiepe'], ['reifen'], [[-0.20, 0.52], [-0.08, 0.68], [-0.16, 1.04]]), ...wege(['reifen'], ['tor'], [[-0.28, 1.48]]), ...wege(['hahn'], ['tor'], [[0.44, 1.00], [0.32, 1.16]]), ...wege(['korb'], ['drin'], [[-0.22, 0.28]]), ...wege(['stapel'], ['drin'], [[0.12, 1.10], [-0.10, 0.44], [-0.26, 0.24]]), ...wege(['reifen'], ['drin'], [[-0.16, 1.04], [-0.08, 0.68], [-0.24, 0.24]]), ...wege(['tor'], ['drin'], [[-0.14, 1.20], [-0.10, 0.56], [-0.24, 0.24]]), ...wege(HOPFEN, ['tritt', 'hahn'], [[0.10, 0.62]]), ...wege(['tritt'], ['hahn'], [[0.38, 0.54]]), ...wege(['tritt', 'hahn'], ['stapel'], [[0.30, 0.96], [0.20, 1.60]]), ...wege(['tritt', 'hahn'], ['fass', 'bank', 'mittag', 'reifen'], [[0.30, 0.90]]), ...wege(['schoepf', 'korb'], ['reifen'], [[-0.10, 1.10]]), ...wege(['stapel'], ['fass', 'bank', 'mittag', 'reifen'], [[0.26, 1.70]]), ...wege(HOPFEN, ['stapel'], [[0.10, 1.10]]) },
  ablage: { tritt: 0.50 }, mittag: [[0.12, 1.12, S]], zeit: 0.975,
  rollen: [{ versatz: 0, kette: [
    { p: 'kiepe', a: 'setz', t: 8, ab: 1, tx: 'Stellt die Hopfenkiepe ab' },
    { p: 'schoepf', a: 'ernten', wz: [], t: 20, tx: 'Füllt Hopfen in den Korb' },
    { p: 'korb', a: 'heb', auf: ['dolden', 1], tx: 'Hebt den Korb auf' },
    { p: 'tritt', a: 'pour', wz: ['hopfenkipp'], t: 26, wird: ['korb', 1], tx: 'Gibt den Hopfen in den Sud' },
    { p: 'korb', a: 'setz', ab: 1, tx: 'Stellt den leeren Korb zurück' },
    { p: 'tritt', a: 'stir', t: 64, rest: 1, tx: 'Rührt den Sud' },
    { p: 'hahn', a: 'griff', wz: [], t: 24, tx: 'Lässt den Sud in den Bottich' },
    { p: 'stapel', a: 'heb', auf: ['fass', 1], tx: 'Holt ein leeres Fass' },
    { p: 'fass', a: 'setz', h: 0.42, ab: 1, tx: 'Legt das Fass unter den Hahn' },
    { p: 'fass', a: 'griff', wz: [], t: 24, tx: 'Zapft das Bier ab' },
    { p: 'fass', a: 'heb', h: 0.42, auf: ['ware'], tx: 'Schultert das volle Fass' },
  ] }],
  neben: [{ p: 'tritt', a: 'stir', t: 72, tx: 'Schrubbt den Kessel' }, { p: 'reifen', a: 'hammer', wz: ['hammer'], t: 70, tx: 'Schlägt Fassreifen nach' }, { p: 'fass', a: 'griff', wz: ['lappen'], t: 72, tx: 'Wischt den Bock ab' }, { p: 'bank', a: 'sit', t: 80, tx: 'Wartet auf Hopfen' }],
  regung: [{ nach: 4, a: 'strecken', t: 24, je: 5, tx: 'Wischt sich den Dampf ab' }],
};

// ---------- Kelter ----------
// Er kippt die Kiepe rücklings über den Rand, steigt über den Tritt in den Bottich und tritt. Eimer und leere Fässer stehen bereit. Der Most läuft aus der Presse gleich ins Fass, darum liegt es dort, bevor er zieht. Das Seil vom Pressbaum läuft über eine Rolle zu ihm herunter
// bottich: Mitte und Radius, boden: so hoch steht er darin, stange: daran hält er sich, presse, seil: hier hängt das Zugseil, rolle: Höhe der Rolle, auslauf: Ende der Mostrinne, most: so weit davor liegt das Fass, reihe: vorderstes leeres Fass
export const KELTER = { bottich: [-1.12, 0.98, 0.5], boden: 0.21, stange: [-1.38, 0.81], tritt: [-0.42, 0.72, 0.18], presse: [0.72, 0.62], seil: [0.10, 1.25], rolle: 1.5, auslauf: [1.32, 1.20, 0.30], most: 0.09, reihe: [0.865, 2.03], je: 0.18, zahl: 5 };
const RAND = [-0.45, 1.29], STEIG = [[-0.34, 1.00], [-0.38, 0.80, KELTER.tritt[2]], [-0.40, 0.64, KELTER.tritt[2]], [-0.46, 0.46]], winepress = { // STEIG: Zwischen Bottich und Presse geht es nur über den Tritt zur Haustür
  platz: { kipp: [...RAND, 1.14], kiepe: [-0.62, 1.82, O], bottich: [-1.12, 0.98, W, KELTER.boden], rand: [...RAND, -2.0], presse: [0.72, 1.38, N], zug: [0.10, 1.475, N], most: [KELTER.auslauf[0], KELTER.auslauf[1] + KELTER.most + 0.235, N], fass: [0.63, 2.03, O], bank: [0.42, 1.60, S] },
  weg: { ...wege(['bottich'], ['kiepe', 'rand', 'kipp', 'zug', 'presse', 'fass', 'most', 'bank', 'mittag'], [[-0.66, 0.80, 0.37], [-0.40, 0.73, 0.18], [-0.22, 0.98], [-0.12, 1.44]]), ...wege(['rand', 'kipp'], ['presse', 'most', 'fass', 'bank', 'mittag'], [[-0.10, 1.46], [0.36, 1.56]]), ...wege(['zug'], ['most', 'fass'], [[0.52, 1.62]]), ...wege(['most'], ['fass', 'bank', 'mittag'], [[0.70, 1.68]]), ...wege(['presse'], ['fass'], [[0.60, 1.66]]), ...wege(['most'], ['tor'], [[0.62, 1.76]]), // um die leeren Fässer herum
    ...wege(['bottich'], ['drin'], [[-0.66, 0.80, 0.37], [-0.40, 0.73, 0.18], ...STEIG.slice(2)]), ...wege(['rand', 'kipp'], ['drin'], STEIG), ...wege(['presse', 'most'], ['drin'], [[0.00, 1.48], [-0.20, 1.20], ...STEIG]), ...wege(['zug'], ['drin'], [[-0.16, 1.32], ...STEIG]), ...wege(['bank'], ['drin'], [[-0.06, 1.42], [-0.19, 1.22], ...STEIG]), ...wege(['kiepe', 'fass', 'tor'], ['drin'], [[-0.19, 1.22], ...STEIG]) },
  ablage: { rand: 0.39, presse: 0.42 }, mittag: [[0.42, 1.60, S]], zeit: 0.975,
  rollen: [{ versatz: 0, kette: [
    { p: 'kipp', a: 'setz', t: 10, auf: ['kiepe', 1], tx: 'Kippt die Trauben in den Bottich' },
    { p: 'kiepe', a: 'setz', t: 8, ab: 1, tx: 'Stellt die leere Kiepe ab' },
    { p: 'bottich', a: 'treten', t: 84, rest: 1, tx: 'Tritt die Trauben' },
    { p: 'rand', a: 'heb', auf: ['eimer', 1], tx: 'Nimmt den Eimer' },
    { p: 'rand', a: 'tauchen', wz: [], drauf: [['pail', 0, 0.41, 1], ['maischeimer', 0.41, 99, 1]], t: 22, wird: ['maische', 1], tx: 'Schöpft die Maische' },
    { p: 'presse', a: 'pour', wz: ['maischkipp'], t: 26, wird: ['eimer', 1], tx: 'Füllt den Presskorb' },
    { p: 'rand', a: 'setz', ab: 1, tx: 'Stellt den Eimer zurück' },
    { p: 'fass', a: 'heb', auf: ['weinfass', 1], tx: 'Holt ein leeres Fass' },
    { p: 'most', a: 'setz', ab: 1, tx: 'Legt das Fass unter die Rinne' },
    { p: 'zug', a: 'seilziehen', t: 56, fest: 1, tx: 'Presst den Most ins Fass' },
    { p: 'most', a: 'heb', auf: ['ware'], fest: 1, tx: 'Schultert das volle Fass' },
  ] }],
  neben: [{ p: 'presse', a: 'griff', wz: ['lappen'], t: 72, tx: 'Schrubbt den Presskorb' }, { p: 'zug', a: 'griff', wz: [], t: 72, tx: 'Fettet das Zugseil' }, { p: 'bank', a: 'sit', t: 80, tx: 'Wartet auf Trauben' }],
  regung: [{ nach: 6, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
};

// ---------- Wirtshaus ----------
// Geplant wird in PLAN.inn (js/sim/jobs.js): Rolle 0 schenkt am linken Tisch aus, 1 am rechten, 2 an beiden, je nachdem, wo Gäste sitzen. mit.ale: Was er mit einem Fass vom Lager tut. fass: Plätze der Fässer vor dem Haus, eines je drei Bier, tische: Mitte der Tische
const HAHN = ['anrichte', 'zapf'], FAESSER = ['fass0', 'fass1', 'fass2', 'fass3'], voll = [
  { p: 'anrichte', a: 'heb', h: 0.42, auf: ['kanne', 1], tx: 'Nimmt die Kanne' },
  { p: 'zapf', a: 'tauchen', wz: ['zapfkanne'], t: 22, wird: ['bierkanne', 1], tx: 'Zapft die Kanne voll' },
], leer = [{ p: 'anrichte', a: 'setz', h: 0.42, ab: 1, tx: 'Stellt die Kanne zurück' }];
const schenkt = (p, w) => ({ p, a: 'pour', wz: ['schankkanne'], t: 52, ...(w ? { wird: ['kanne', 1] } : {}), tx: 'Schenkt den Gästen ein' }), redet = (p, tx) => ({ p, a: 'talk', t: 34, tx });
export const WIRT = { anrichte: [0.02, -0.12], tisch: { L: [-1.55, 1.28], R: [0.86, 1.42] } };
const inn = {
  platz: { anrichte: [0.02, 0.21, N], zapf: [0.05, 0.13, O], tischL: [-0.73, 1.28, W], tischR: [0.13, 1.45, O], fass0: [-1.80, 0.24, N], fass1: [-1.53, 0.24, N], fass2: [-1.26, 0.24, N], fass3: [-0.99, 0.24, N], kehren: [-0.30, 1.60, S], bank: [-0.12, 0.62, S] },
  weg: { ...wege(HAHN, ['tischL', 'kehren', 'tor'], [[-0.40, 0.66]]), ...wege(HAHN, ['tischR'], [[-0.06, 0.90]]), ...wege(['tor'], ['fassplatz'], [[-0.40, 1.60], [-0.52, 0.56]]), ...wege(['tischL', 'tischR', 'kehren', 'bank'], ['fassplatz', ...FAESSER], [[-0.45, 0.60]]), ...wege(FAESSER, ['tor', 'drin'], [[-0.52, 0.56], [-0.40, 1.60]]), ...wege(FAESSER, HAHN, [[-0.50, 0.46]]) },
  ablage: { tischL: 0.47, tischR: 0.47, zapf: 0.42 }, tische: [WIRT.tisch.L, WIRT.tisch.R], fass: [[-1.80, 0.24, N], [-1.53, 0.24, N], [-1.26, 0.24, N], [-0.99, 0.24, N]],
  mit: { ale: [{ p: 'fassplatz', a: 'setz', ab: ['ale'], tx: 'Legt das Fass zu den anderen' }] },
  rollen: [
    { kette: [...voll, schenkt('tischL', 1), ...leer, redet('tischL', 'Redet mit den Gästen')] },
    { kette: [...voll, schenkt('tischR', 1), ...leer, redet('tischR', 'Redet mit den Gästen')] },
    { kette: [...voll, schenkt('tischL'), schenkt('tischR', 1), ...leer, redet('tischR', 'Fragt, ob es schmeckt')] },
  ],
  neben: [{ p: 'kehren', a: 'sweep', t: 70, tx: 'Kehrt vor dem Haus' }, { p: 'zapf', a: 'griff', wz: ['lappen'], t: 72, tx: 'Putzt den Zapfhahn' }, { p: 'anrichte', a: 'griff', wz: [], t: 48, tx: 'Zählt die Krüge' }, { p: 'bank', a: 'sit', t: 80, tx: 'Wartet auf Gäste' }],
};

// ---------- Gerberei ----------
// In Wirklichkeit liegt eine Haut Monate in der Grube. Er tauscht: Die neue kommt hinein, eine reife heraus, im Kalk wie in der Lohe
// bock: Werktisch, auf dem aus dem Leder der Harnisch wird
export const GERBER = { bock: [0.10, 0.67] };
const UMGANG = [[0.54, 0.44], [0.30, 0.39], [-0.30, 0.28], [-0.66, 0.26], [-0.85, 0.16]]; // zur Haustür zwischen Werktisch und Wand hindurch, hinter den Gruben entlang
const tanner = {
  platz: { kalk: [-1.38, 2.05, N], baum: [0.24, 1.60, W], lohe: [0.95, -0.32, N], bock: [0.10, 1.00, N], bank: [0.78, 1.80, S] },
  weg: { ...wege(['kalk'], ['tor'], [[-0.40, 2.14]]), ...wege(['kalk'], ['baum', 'bock', 'lohe', 'bank', 'mittag'], [[-0.40, 2.14], [0.28, 2.00]]), ...wege(['baum', 'bank'], ['lohe'], [[0.58, 1.10], [0.60, 0.30]]), ...wege(['lohe'], ['bock', 'tor', 'bank', 'mittag'], [[0.60, 0.30], [0.56, 0.98]]), ...wege(['baum'], ['bock'], [[0.36, 1.28]]), ...wege(['bock'], ['tor', 'bank', 'mittag'], [[0.44, 1.24]]), ...wege(['baum'], ['drin'], [[0.36, 1.28], [0.56, 0.98], ...UMGANG]), ...wege(['bank', 'tor'], ['drin'], [[0.56, 0.98], ...UMGANG]), ...wege(['bock'], ['drin'], [[0.48, 0.92], ...UMGANG]), ...wege(['kalk'], ['drin'], [[-0.40, 2.14], [0.28, 2.00], [0.56, 0.98], ...UMGANG]), ...wege(['lohe'], ['drin'], [[0.60, 0.30], ...UMGANG.slice(1)]) },
  ablage: { lohe: 0.32 }, mittag: [[0.78, 1.80, S]], zeit: 0.975,
  rollen: [{ versatz: 0, kette: [
    { p: 'kalk', a: 'tauchen', wz: [], drauf: [['haut', 0, 0.42, 1], ['kalkhaut', 0.42, 99, 1]], t: 22, wird: ['kalkhaut', 1], tx: 'Tauscht die Haut im Kalk' },
    { p: 'baum', a: 'setz', h: 0.62, ab: 1, tx: 'Legt sie über den Schabebaum' },
    { p: 'baum', a: 'schaben', t: 54, rest: 1, tx: 'Schabt die Haare ab' },
    { p: 'baum', a: 'heb', h: 0.62, auf: ['bloesse', 1], tx: 'Nimmt die blanke Haut' },
    { p: 'lohe', a: 'tauchen', wz: [], drauf: [['bloesse', 0, 0.42, 1], ['nassleder', 0.42, 99, 1]], t: 22, wird: ['leder', 1], tx: 'Tauscht sie in der Lohe' },
    { p: 'bock', a: 'setz', h: 0.42, ab: 1, tx: 'Legt das Leder auf den Werktisch' },
    { p: 'bock', a: 'hammer', wz: ['hammer'], t: 42, tx: 'Nietet einen Lederharnisch' },
    { p: 'bock', a: 'heb', h: 0.42, auf: ['ware'], tx: 'Nimmt den Harnisch' },
  ] }],
  neben: [{ p: 'lohe', a: 'stir', wz: ['paddle'], t: 72, tx: 'Rührt die Lohe auf' }, { p: 'kalk', a: 'stir', wz: ['paddle'], t: 72, tx: 'Rührt den Kalk auf' }, { p: 'baum', a: 'wetzen', t: 70, tx: 'Zieht das Schabeisen ab' }, { p: 'bank', a: 'sit', t: 80, tx: 'Sitzt weit weg von den Gruben' }],
  regung: [{ nach: 5, a: 'strecken', t: 24, je: 4, tx: 'Dreht die Nase weg' }],
};

// ---------- Weberei ----------
// Auf dem Trockengestell sind zwei Plätze, auf einem hängt immer ein trockenes Tuch. Das nasse kommt auf den freien, das trockene nimmt sie zum Nähen mit, darum wechseln A und B von Mal zu Mal (wechsel)
// truhe: Garntruhe am Spinnrad und am Webstuhl, gestell: Plätze am Trockengestell
export const WEBEREI = { truhe: [[0.29, 1.42], [0.10, 0.64]], gestell: { A: [-0.86, 1.50], B: [-0.44, 1.50] } };
const weben = (nass, trocken) => [
  { p: 'wolle', a: 'setz', t: 8, ab: 1, tx: 'Stellt den Wollsack ab' },
  { p: 'rad', a: 'sew', wz: ['spinnfaden'], t: 90, tx: 'Spinnt die Wolle' },
  { p: 'garn', a: 'heb', h: 0.33, auf: ['garn', 1], tx: 'Nimmt das Garn auf den Arm' },
  { p: 'korb', a: 'setz', h: 0.33, ab: 1, tx: 'Bringt das Garn zum Webstuhl' },
  { p: 'stuhl', a: 'sew', wz: ['weaving'], t: 104, rest: 1, tx: 'Webt das Tuch' },
  { p: 'stuhl', a: 'heb', h: 0.42, auf: ['tuch', 1], tx: 'Nimmt das Tuch vom Webstuhl' },
  { p: 'farbe', a: 'tauchen', wz: [], drauf: [['weisstuch', 0, 0.42, 1], ['farbtuch', 0.42, 99, 1]], t: 44, wird: ['nasstuch', 1], tx: 'Färbt das Tuch rot' },
  { p: 'gestell' + nass, a: 'setz', h: 0.62, ab: 1, tx: 'Hängt es zum Trocknen auf' },
  { p: 'gestell' + trocken, a: 'heb', h: 0.62, auf: ['rottuch', 1], tx: 'Nimmt das trockene Tuch' },
  { p: 'naht', a: 'sew', t: 44, wird: ['ware'], tx: 'Näht das Gewand' },
];
const weaver = {
  platz: { wolle: [0.70, 1.78, N], rad: [0.72, 1.42, O], garn: [0.62, 1.42, W], korb: [0.43, 0.64, W], stuhl: [0.32, 0.12, O], farbe: [-0.26, 0.84, W], gestellA: [-0.86, 1.84, N], gestellB: [-0.44, 1.84, N], naht: [0.00, 1.10, S] },
  weg: { ...wege(['garn', 'rad'], ['korb', 'stuhl', 'naht', 'mittag', 'farbe'], [[0.56, 1.08], [0.44, 0.94]]), ...wege(['stuhl', 'korb'], ['farbe', 'naht', 'mittag'], [[0.44, 0.98], [0.10, 1.02]]), ...wege(['stuhl', 'korb'], ['rad', 'garn'], [[0.44, 0.94], [0.56, 1.08]]), ...wege(['gestellA', 'gestellB'], ['naht', 'mittag', 'farbe'], [[-0.05, 1.80], [-0.05, 1.24]]), ...wege(['gestellA', 'gestellB'], ['rad', 'garn'], [[-0.05, 1.80], [0.52, 1.72]]), ...wege(['gestellA', 'gestellB'], ['korb', 'stuhl'], [[-0.05, 1.80], [-0.05, 1.10], [0.44, 0.98]]), ...wege(['stuhl', 'korb'], ['wolle'], [[0.62, 1.08]]), ...wege(['stuhl', 'korb'], ['tor'], [[0.46, 1.00], [0.60, 1.20], [0.60, 1.64]]), ...wege(['tor'], ['naht'], [[-0.05, 1.80]]), ...wege(['farbe'], ['tor'], [[-0.04, 1.50]]), ...wege(['rad', 'garn'], ['tor'], [[0.36, 1.82]]), ...wege(['wolle'], ['naht', 'mittag', 'farbe'], [[0.60, 1.42], [0.50, 1.12]]),
    ...wege(['wolle'], ['drin'], [[0.06, 1.66], [-0.05, 1.40], [-0.20, 1.20], [-0.84, 1.24]]), ...wege(['rad', 'garn'], ['drin'], [[0.54, 1.10], [-0.20, 1.18], [-0.84, 1.24]]), ...wege(['naht', 'tor'], ['drin'], [[-0.20, 1.20], [-0.84, 1.24]]), ...wege(['stuhl', 'korb'], ['drin'], [[0.42, 0.90], [-0.16, 1.17], [-0.84, 1.24]]), ...wege(['farbe'], ['drin'], [[-0.38, 1.22], [-0.86, 1.23]]), ...wege(['gestellA', 'gestellB'], ['drin'], [[-0.04, 1.70], [-0.10, 1.25], [-0.84, 1.24]]) },
  ablage: { farbe: 0.31 }, mittag: [[0.00, 1.10, S]], zeit: 0.975, wechsel: 1,
  rollen: [{ versatz: 0, kette: weben('A', 'B') }, { versatz: 0, kette: weben('B', 'A') }],
  neben: [{ p: 'farbe', a: 'stir', t: 72, tx: 'Rührt die Farbe um' }, { p: 'korb', a: 'griff', wz: [], t: 72, tx: 'Wickelt Garn' }, { p: 'rad', a: 'sew', wz: ['spinnfaden'], t: 80, tx: 'Spinnt Reste auf' }, { p: 'naht', a: 'sit', t: 80, tx: 'Wartet auf Wolle' }],
  regung: [{ nach: 3, a: 'strecken', t: 24, je: 5, tx: 'Streckt den Rücken' }],
};

// ---------- Harnischmacher ----------
// Der Sarwürker zieht Draht, haut Ringe und nietet sie ineinander. Das Geflecht auf der Bank wächst in drei Größen. Er steht mit dem Gesicht zum Hof
// bank: Mitte der Nietbank
export const HARNISCH = { bank: [0.64, 0.62] };
const armourer = {
  platz: { eisen: [0.80, 1.62, W], zieh: [0.62, 1.62, O], ofen: [1.52, -0.72, N, 0.05], bank: [0.64, 0.28, S], stein: [1.42, 0.31, S], sitz: [0.36, 1.16, S] },
  weg: { // um die Kraxe herum und an beiden Seiten der Nietbank vorbei
    ...wege(['ofen', 'stein'], ['eisen', 'sitz', 'mittag'], [[1.05, 0.30], [1.05, 1.14]]), ...wege(['zieh'], ['ofen', 'stein'], [[0.72, 1.30], [1.05, 0.84], [1.05, 0.30]]), ...wege(['tor'], ['ofen', 'stein'], [[0.50, 1.50], [1.05, 0.84], [1.05, 0.30]]), ...wege(['bank'], ['tor'], [[1.05, 0.30], [1.05, 0.84], [0.50, 1.50]]), ...wege(['bank'], ['zieh'], [[1.05, 0.30], [1.05, 0.84], [0.72, 1.30]]), ...wege(['bank'], ['sitz', 'mittag', 'eisen'], [[1.05, 0.30], [1.05, 1.14]]),
    ...wege(['ofen', 'stein', 'bank'], ['drin'], [[1.05, 0.30], [1.05, 0.84], [0.88, 0.96], [0.30, 0.94]]), ...wege(['tor'], ['drin'], [[0.08, 1.16]]) },
  ablage: { bank: 0.35 }, mittag: [[0.36, 1.16, S]], zeit: 0.98,
  rollen: [{ versatz: 0, kette: [
    { p: 'eisen', a: 'setz', t: 8, ab: 1, tx: 'Stellt das Eisen ab' },
    { p: 'zieh', a: 'heb', auf: ['stab', 1], tx: 'Greift einen Stab mit der Zange' },
    { p: 'ofen', a: 'setz', h: 0.35, ab: 1, tx: 'Schiebt ihn in den Glühofen' },
    { p: 'ofen', a: 'schieben', wz: ['haken'], t: 42, fest: 1, tx: 'Schürt den Ofen' },
    { p: 'ofen', a: 'heb', h: 0.35, auf: ['glut', 1], fest: 1, tx: 'Zieht den glühenden Stab heraus' },
    { p: 'bank', a: 'hammer', wz: ['hammer', 'tongs'], t: 84, wird: ['draht', 1], fest: 1, tx: 'Streckt den Stab zu Draht' },
    { p: 'bank', a: 'setz', h: 0.35, ab: 1, tx: 'Legt die Drahtspule auf die Bank' },
    { p: 'bank', a: 'hammer', wz: ['hammer', 'chisel'], t: 84, tx: 'Haut die Ringe ab' },
    { p: 'bank', a: 'griff', wz: [], t: 24, tx: 'Ordnet die Ringe' },
    { p: 'bank', a: 'hammer', t: 126, rest: 1, tx: 'Nietet Ring in Ring' },
    { p: 'bank', a: 'griff', wz: [], t: 24, tx: 'Wendet das Geflecht' },
    { p: 'bank', a: 'hammer', t: 112, tx: 'Schließt die letzten Ringe' },
    { p: 'bank', a: 'heb', h: 0.35, auf: ['geflecht', 1], tx: 'Nimmt das Hemd auf' },
    { p: 'bank', a: 'pruefen', wz: ['ringhemd'], t: 28, wird: ['ware'], tx: 'Hält das Hemd gegen das Licht' },
  ] }],
  neben: [{ p: 'stein', a: 'schleifen', wz: ['messer'], t: 70, tx: 'Schleift einen Meißel' }, { p: 'bank', a: 'griff', wz: [], t: 72, tx: 'Zählt Ringe' }, { p: 'ofen', a: 'schieben', wz: ['haken'], t: 56, tx: 'Hält die Glut wach' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Wartet auf Eisen' }],
  regung: [{ nach: 1, a: 'strecken', t: 24, je: 3, tx: 'Streckt den krummen Rücken' }],
};

// ---------- Bogner ----------
// bank: Hobelbank, ziel: Mitte der Scheibe und ihre Höhe
export const BOGNER = { bank: [-0.02, 0.36], ziel: [1.42, -1.24, 0.72] };
const stabholz = tx => [
  { p: 'holz', a: 'setz', ab: 1, tx: 'Legt das Holz ab' },
  { p: 'holz', a: 'heb', auf: ['rohling', 1], tx: 'Sucht einen Stab aus' },
  { p: 'bank', a: 'setz', h: 0.42, ab: 1, tx: 'Spannt den Stab ein' },
  { p: 'bank', a: 'schaben', t: 86, rest: 1, tx },
], bogner = {
  platz: { holz: [-0.36, 1.84, W], bank: [0.02, 0.68, N], bahn: [1.42, 1.55, N], sitz: [0.50, 1.00, S] },
  weg: { ...wege(['holz'], ['bank'], [[-0.20, 1.10]]), ...wege(['tor'], ['holz'], [[-0.10, 2.10]]), 
    ...wege(['holz'], ['drin'], [[-0.32, 1.16]]), ...wege(['bank', 'sitz', 'bahn'], ['drin'], [[-0.70, 0.67]]) },
  mittag: [[0.50, 1.00, S]], zeit: 0.975,
  neben: [{ p: 'bank', a: 'sweep', t: 70, tx: 'Fegt die Späne zusammen' }, { p: 'bank', a: 'wetzen', t: 70, tx: 'Zieht das Zugmesser ab' }, { p: 'bahn', a: 'griff', wz: ['bogenstab'], t: 72, tx: 'Prüft die Wurfarme' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Wartet auf Holz' }],
  regung: [{ nach: 2, a: 'strecken', t: 24, je: 4, tx: 'Streckt den Rücken' }],
}, bowyer = { ...bogner,
  rollen: [{ versatz: 0, kette: [...stabholz('Zieht die Späne ab'),
    { p: 'bank', a: 'heb', h: 0.42, auf: ['bogenroh', 1], tx: 'Nimmt den Bogen heraus' },
    { p: 'bahn', a: 'griff', wz: ['bogenstab'], t: 24, wird: ['ware'], tx: 'Spannt die Sehne auf' },
    { p: 'bahn', a: 'aim', t: 12, tx: 'Zielt auf die Scheibe' },
    { p: 'bahn', a: 'shoot', t: 22, tx: 'Schießt den Bogen ein' },
  ] }],
  rezept: { 1: { ...bogner, rollen: [{ versatz: 0, kette: [...stabholz('Schnitzt die Säule'),
    { p: 'bank', a: 'hammer', wz: ['hammer', 'chisel'], t: 98, tx: 'Setzt Nuss und Bügel ein' },
    { p: 'bank', a: 'heb', h: 0.42, auf: ['armroh', 1], tx: 'Nimmt die Armbrust heraus' },
    { p: 'bahn', a: 'griff', wz: ['schaft0'], t: 24, wird: ['ware'], tx: 'Legt die Sehne auf' },
    { p: 'bahn', a: 'xload', t: 24, tx: 'Spannt die Armbrust' },
    { p: 'bahn', a: 'xshoot', t: 14, tx: 'Schießt die Armbrust ein' },
  ] }] } },
};

// ---------- Schäfter ----------
// dreh: Mitte der Wippdrehbank, achse: Höhe der Welle über dem Boden der Halle, bock: hier kommt die Spitze auf den Schaft
export const SCHAEFTER = { dreh: [0.85, -0.42], achse: 0.46, bock: [1.40, 1.22] };
const drechseln = t => [
  { p: 'dreh', a: 'setz', h: 0.42, ab: 1, tx: 'Spannt die Stange in die Drehbank' },
  { p: 'dreh', a: 'treten', wz: ['drechseleisen'], t, rest: 1, tx: 'Dreht den Schaft rund' },
  { p: 'dreh', a: 'heb', h: 0.42, auf: ['stange', 1], tx: 'Nimmt den Schaft heraus' },
  { p: 'bock', a: 'setz', h: 0.42, ab: 1, tx: 'Legt ihn auf den Bock' },
  { p: 'bock', a: 'hammer', wz: ['hammer'], t: 28, tx: 'Schlägt die Spitze auf' },
  { p: 'bock', a: 'heb', h: 0.42, auf: ['ware'], tx: 'Schultert den fertigen Schaft' },
], stangen = [
  { p: 'holz', a: 'setz', ab: 1, tx: 'Legt das Holz ab' },
  { p: 'holz', a: 'heb', auf: ['stange', 1], tx: 'Greift eine Stange' },
], schaefter = {
  platz: { holz: [1.18, 0.86, N], dreh: [0.948, -0.12, N + 0.12, 0.06], bock: [1.40, 1.54, N], schnitz: [-0.42, 1.10, N], sitz: [0.20, 1.10, S] },
  weg: { ...wege(['holz'], ['tor'], [[0.86, 1.00], [0.87, 1.88]]), ...wege(['holz'], ['dreh'], [[0.84, 0.50]]), ...wege(['bock'], ['schnitz', 'sitz', 'mittag', 'holz'], [[0.87, 1.56], [0.86, 0.90]]), ...wege(['dreh'], ['bock'], [[0.66, 0.40], [0.68, 0.84], [0.90, 1.52]]), ...wege(['tor'], ['schnitz', 'sitz'], [[0.78, 1.24]]), ...wege(['tor'], ['dreh'], [[0.87, 1.60], [0.68, 0.84], [0.66, 0.40]]),
    ...wege(['holz'], ['drin'], [[0.68, 0.46], [0.10, 0.27], [-0.60, 0.31]]), ...wege(['dreh'], ['drin'], [[0.56, 0.16], [-0.60, 0.31]]), ...wege(['bock'], ['drin'], [[0.90, 1.52], [0.68, 0.84], [0.56, 0.42], [0.10, 0.27], [-0.60, 0.31]]), ...wege(['schnitz'], ['dreh'], [[0.18, 1.10], [0.45, 0.64]]), ...wege(['schnitz'], ['drin'], [[0.18, 1.10], [0.20, 0.68], [0.10, 0.28], [-0.60, 0.31]]), ...wege(['sitz'], ['drin'], [[0.20, 0.68], [0.10, 0.28], [-0.60, 0.31]]), ...wege(['tor'], ['drin'], [[0.87, 1.60], [0.68, 0.84], [0.56, 0.42], [0.10, 0.27], [-0.60, 0.31]]) },
  mittag: [[0.20, 1.10, S]], zeit: 0.975,
  neben: [{ p: 'schnitz', a: 'schaben', t: 70, tx: 'Schält eine Stange' }, { p: 'dreh', a: 'sweep', t: 70, tx: 'Fegt die Späne fort' }, { p: 'schnitz', a: 'wetzen', t: 70, tx: 'Zieht das Zugmesser ab' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Wartet auf Holz' }],
  regung: [{ nach: 0, a: 'strecken', t: 24, je: 5, tx: 'Zieht sich einen Splitter' }],
}, shafter = { ...schaefter, zeit: 0.86, rollen: [{ versatz: 0, kette: [...stangen, ...drechseln(56)] }], rezept: { 1: { ...schaefter, rollen: [{ versatz: 0, kette: [...stangen,
  { p: 'schnitz', a: 'setz', h: 0.42, ab: 1, tx: 'Legt sie auf die Schnitzbank' },
  { p: 'schnitz', a: 'schaben', t: 70, tx: 'Schält die Rinde' },
  { p: 'schnitz', a: 'heb', h: 0.42, auf: ['stange', 1], tx: 'Nimmt die helle Stange' }, ...drechseln(56)] }] } } };

// ---------- Kerzenzieher ----------
// Am Gestell sind zwei Plätze, auf einem hängen immer fertige Kerzen: Die frischen kommen auf den freien (wechsel wie in der Weberei)
// gestell: Plätze am Gestell, kiste: leere Wachskisten
export const KERZEN = { gestell: { A: [1.02, 1.22], B: [1.44, 1.22] } };
const kerzen = (frisch, fertig) => [
  { p: 'kessel', a: 'griff', liegt: 1, wz: ['wachsscheibe'], t: 24, wird: ['wachskiste', 1], tx: 'Legt Wachs in den Kessel' },
  { p: 'kiste', a: 'setz', ab: 1, tx: 'Stellt die leere Kiste ab' },
  { p: 'kessel', a: 'stir', t: 56, rest: 1, tx: 'Rührt das Wachs klar' },
  { p: 'dochte', a: 'heb', h: 0.62, auf: ['dochte', 1], tx: 'Nimmt einen Reif mit Dochten' },
  { p: 'wanne', a: 'tauchen', wz: [], drauf: [['reifleer', 0, 0.42, 1], ['reif', 0.42, 99, 1]], t: 66, wird: ['kerzenreif', 1], tx: 'Taucht die Dochte ins Wachs' },
  { p: 'gestell' + frisch, a: 'setz', h: 0.62, ab: 1, tx: 'Hängt die Kerzen zum Trocknen' },
  { p: 'gestell' + fertig, a: 'heb', h: 0.62, auf: ['kerzenreif', 1], tx: 'Nimmt die trockenen Kerzen' },
  { p: 'packen', a: 'griff', liegt: 1, wz: ['kerze'], t: 24, wird: ['ware'], tx: 'Packt die Kerzen in die Kiste' },
];
const chandler = {
  platz: { kessel: [-1.38, -0.42, N], kiste: [-0.62, -0.30, N], dochte: [0.24, 1.76, W], wanne: [-0.36, 1.18, W], gestellA: [1.02, 1.56, N], gestellB: [1.44, 1.56, N], packen: [0.24, 1.76, W], sitz: [0.30, 1.05, S] },
  weg: { ...wege(['tor', 'packen', 'dochte'], ['kessel', 'kiste'], [[0.26, 1.20], [-0.10, 0.60], [-0.60, 0.20]]), ...wege(['gestellA', 'gestellB'], ['kessel', 'kiste'], [[0.60, 1.58], [0.26, 1.20], [-0.10, 0.60], [-0.60, 0.20]]), ...wege(['gestellA', 'gestellB'], ['sitz', 'mittag'], [[0.60, 1.58]]), ...wege(['kessel', 'kiste'], ['wanne', 'sitz', 'mittag'], [[-0.60, 0.20], [-0.12, 0.66]]), ...wege(['kessel', 'kiste'], ['dochte', 'packen', 'gestellA', 'gestellB'], [[-0.60, 0.20], [-0.10, 0.60], [0.26, 1.20]]), ...wege(['dochte', 'packen'], ['wanne'], [[0.22, 1.42], [-0.10, 1.22]]), ...wege(['wanne'], ['gestellA', 'gestellB', 'packen', 'dochte'], [[-0.10, 1.22], [0.24, 1.42]]), ...wege(['wanne'], ['tor'], [[-0.10, 1.22], [0.22, 1.50]]),
    ...wege(['kessel', 'kiste'], ['drin'], [[-0.38, 0.13], [0.08, 0.44], [0.50, 0.38]]), ...wege(['dochte', 'packen', 'sitz', 'tor'], ['drin'], [[0.56, 0.40]]), ...wege(['gestellA', 'gestellB'], ['drin'], [[0.70, 1.47], [0.50, 1.00], [0.52, 0.46]]), ...wege(['kessel', 'kiste'], ['drin1'], [[-0.42, 0.13], [-0.28, 0.24]]), ...wege(['gestellA', 'gestellB'], ['drin1'], [[0.70, 1.47], [0.54, 1.22]]), ...wege(['dochte', 'packen', 'sitz', 'tor'], ['drin1'], []) }, // drin1: jede zweite Bauform hat die Tür woanders
  ablage: { wanne: 0.36, packen: 0.42, kessel: 0.62 }, mittag: [[0.30, 1.05, S]], zeit: 0.975, wechsel: 1,
  rollen: [{ versatz: 0, kette: kerzen('A', 'B') }, { versatz: 0, kette: kerzen('B', 'A') }],
  neben: [{ p: 'kessel', a: 'stir', t: 72, tx: 'Schöpft den Schaum ab' }, { p: 'packen', a: 'griff', wz: ['kerze'], t: 72, tx: 'Richtet krumme Kerzen' }, { p: 'wanne', a: 'stir', t: 72, tx: 'Rührt die Tauchwanne um' }, { p: 'sitz', a: 'sit', t: 80, tx: 'Wartet auf Wachs' }],
  regung: [{ nach: 1, a: 'strecken', t: 24, je: 5, tx: 'Wischt sich die Stirn' }],
};

export const HANDWERK = { bakery, smith, mill, brewery, winepress, inn, tanner, weaver, armourer, bowyer, shafter, chandler };
