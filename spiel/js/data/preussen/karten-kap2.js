// Karte zu Kapitel 2: Bartenstein um 1264. 3 m je Kachel, Norden oben (-z). Lage nach docs/research/preussen/06-schauplaetze.md, Abschnitt 2 (überwiegend Setzung).
export const BURG2 = { x: 124, z: 116, x0: 112, x1: 136, z0: 106, z1: 126 };
export const TOR2 = [109, 112], GLOCKE = [127, 119];                                    // Platz vor dem Westtor, Tür der Kapelle
export const VOR2 = [100, 111];                                                         // Sammelplatz der Belagerer vor dem Westtor, jeder Besuch läuft zuerst dorthin
export const WERKE2 = [{ n: 'Westwerk', x: 64, z: 96 }, { n: 'Nordwerk', x: 104, z: 53 }, { n: 'Ostwerk', x: 167, z: 59 }];
export const WEG2 = { koenigsberg: { x: 58, z: 10, n: 'Königsberg' }, elbing: { x: 10, z: 154, n: 'Elbing' } };
// Streifen: je zwei Mann, hin und her. Fehlen draußen Leute, fällt die erste der Liste zuerst weg. Darum steht vorn,
// was auf den beiden Wegen liegt: Der Lohn für gute Schüsse am Tag soll nachts zu spüren sein. Die letzten vier gehen immer
export const STREIFEN = [
  [[140, 92], [150, 116]],
  [[44, 84], [66, 66]],
  [[60, 118], [66, 142]],  // Elbing, zweite Querung
  [[156, 82], [154, 104]],
  [[62, 50], [98, 42]],    // Königsberg, zweite Querung
  [[112, 60], [158, 66]],
  [[112, 84], [142, 86]],
  [[36, 104], [40, 146]],  // Elbing, dritte Querung
  [[84, 104], [88, 134]],  // Elbing, erste Querung
  [[72, 86], [97, 62]],    // Königsberg, erste Querung
];
// Verstecke je Weg, in der Reihenfolge des Marsches. Jedes liegt in Wald oder Busch und mindestens sieben Schritt neben jeder Streife
export const VERSTECKE = {
  elbing: [[98, 118], [75, 129], [51, 133], [26, 147]],
  koenigsberg: [[98, 98], [94, 82], [75, 63], [66, 35]],
};
// Wo der Trupp am Zaun stehen bleibt, je Besuch, und wo Schützen im Hof freie Linie dorthin haben. Das Torhaus (z 111 bis 113) sperrt den Blick
export const SAMMEL = [[110, 109], TOR2, [110, 121]];
export const SCHUETZENPLATZ = [[114, 108], null, [114, 118]];
export const KESSEL = [[72, 88], [98, 60]];
const fl = [[0, 176], [40, 166], [80, 156], [104, 152], [128, 150], [152, 144], [161, 125], [168, 104], [186, 92], [224, 88]];
const punkte = () => { const L = []; for (let i = 0; i + 1 < fl.length; i++) { const [a, b] = fl[i], [c, d] = fl[i + 1], n = Math.ceil(Math.hypot(c - a, d - b) / 3); for (let k = 0; k < n; k++) L.push([a + (c - a) * k / n, b + (d - b) * k / n]); } return L; };
const wald = (x, z, r, d = 0.5) => ({ op: 'forest', x, z, r, d }), flach = (x, z, y, r = 30) => ({ op: 'flat', x, z, r, y });
export const karteKap2 = () => ({
  name: 'Bartenstein', size: 224, seed: 1264, template: 'flach', drop: ['rivers', 'brooks', 'lakes', 'hills', 'ridges'], players: 1, only: true, season: 3, wild: 0.1, rich: 0.1, woods: 0.25, sites: 0, camps: 0,
  ops: [
    { op: 'start', i: 0, x: BURG2.x - 2, z: BURG2.z }, ...[30, 80, 130, 190].flatMap(x => [30, 75].map(z => flach(x, z, 1))), flach(30, 120, 1), flach(75, 120, 1), flach(195, 130, 0.9), ...[30, 80, 130, 190].map(x => flach(x, 200, 0.9)), flach(BURG2.x, BURG2.z, 2.6, 17),
    ...punkte().map(([x, z]) => ({ op: 'ter', k: 'DEEP', x, z, r: 5 })), ...[[100, 100, 30], [70, 90, 22], [110, 62, 22], [160, 70, 22], [80, 130, 20], [124, 116, 26]].map(([x, z, r]) => ({ op: 'clear', x, z, r })), ...[[90, 120, 24], [70, 145, 14], [100, 80, 24], [40, 130, 20], [30, 155, 14]].map(([x, z, r]) => ({ op: 'ter', k: 'GRASS', x, z, r })),
    { op: 'gate', x: 58, z: 9 }, { op: 'gate', x: 9, z: 154 }, { op: 'gate', x: 212, z: 40 },
    wald(60, 34, 16), wald(88, 26, 13), wald(34, 70, 17), wald(28, 118, 13), wald(44, 146, 9, 0.4), wald(76, 52, 8, 0.45), wald(130, 26, 14), wald(196, 70, 14), wald(70, 196, 18), wald(150, 190, 18),
    // Büsche und einzelne Bäume, unterwegs die einzige Deckung im freien Feld
    ...[[82, 124], [74, 134], [54, 130], [84, 68]].map(([x, z]) => wald(x, z, 4.5, 0.6)),
    ...Object.values(VERSTECKE).flat().map(([x, z]) => wald(x, z, 5, 0.6)),
    { op: 'road', pts: [[109, 112], [96, 112]] }, { op: 'road', pts: [[211, 40], [184, 52], [167, 59]] },
    { op: 'road', pts: [[63, 28], [58, 10]] }, { op: 'road', pts: [[19, 150], [10, 154]] },
    { op: 'boulder', x: 102, z: 74 }, { op: 'boulder', x: 48, z: 114 }, { op: 'boulder', x: 96, z: 142 },
    { op: 'glatt', pts: punkte(), r: 11, n: 2 }, // Böschung statt senkrechter Kanten
  ],
});
