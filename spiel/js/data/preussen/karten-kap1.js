// Karte zu Kapitel 1: Königsberg 1261 bis 1265. Norden oben (-z), Osten rechts (+x). Burg etwa 1 : 1 (3 m je Kachel), Fluss halb so breit, Abstände auf ein Drittel.
// Grundlage: docs/research/preussen/06-schauplaetze.md, Abschnitt 1.3. Alle Orte der Mission stehen hier, sonst nirgends.
export const N = 224;
export const BURG = { x: 112, z: 104, x0: 95, x1: 129, z0: 91, z1: 118 }; // Mauerlinie der neuen Burg
export const TORE = { n: [112, 88], w: [91, 104], s: [112, 122] };           // Plätze vor Nordtor, Westtor, Wasserpforte
export const pregel = x => 136 + 5 * Math.sin((x - 60) / 38);                 // Mittellinie des nördlichen Pregelarms, fließt nach Westen zum Haff
export const FURTEN = [196, 22];
export const DOERFER = { quednau: [124, 34], sakkeim: [190, 88], kalgen: [58, 188], lipnick: [58, 116] };
export const STADT = { x: 62, z: 72 };                                        // St. Nikolai, nordwestlich der Burg
export const HOF = { x: 160, z: 34 };                                         // Glandes Lager: Lagerplatz und Speicher
export const WALD = { x: 26, z: 204, r: 13 };                                  // Sammelplatz im Wald hinter Kalgen
export const ANLEGER = { x: 74, z: Math.round(pregel(74)) - 10 };              // Boote der Samländer, unterhalb der Burg
export const BRUECKE = { x: 40, n: [38, Math.round(pregel(40)) - 12], s: [38, Math.round(pregel(40)) + 11] }; // Plätze der beiden Brückentürme (linke obere Kachel)
export const TOR = { west: [9, 84], nord: [112, 9], ost: [214, 60], sued: [120, 214] };
// Vier abgesteckte Plätze für Werke (linke obere Kachel des Ausgucks), jeder sieht die Wege in seiner Richtung
export const PLAETZE = [{ n: 'Platz im Norden', x: 102, z: 55 }, { n: 'Platz im Westen', x: 63, z: 99 }, { n: 'Platz im Süden', x: 103, z: 160 }, { n: 'Platz im Osten', x: 161, z: 84 }];
// Wohin die Burg nach Futter schickt: Ziel, Tor, Richtung, Weg der Trupps und eine Stelle am Weg, an der Reiter gut warten
export const ZIELE = {
  quednau: { n: 'Quednau', x: 124, z: 42, tor: 'n', richtung: 'Norden', wort: 'nach Quednau, zu den Heuschobern', weg: [[112, 84], [115, 67], [115, 52], [124, 42]], warte: [120, 50] },
  sakkeim: { n: 'Sakkeim', x: 181, z: 88, tor: 'n', richtung: 'Osten', wort: 'nach Sakkeim, zum Vieh', weg: [[112, 84], [115, 69], [146, 67], [166, 78], [181, 88]], warte: [152, 66] },
  heide: { n: 'die Heide', x: 76, z: 44, tor: 'n', richtung: 'Nordwesten', wort: 'in die Heide, Holz und Wild', weg: [[112, 84], [113, 71], [100, 56], [89, 44], [76, 44]], warte: [92, 46] },
  lipnick: { n: 'Lipnick', x: 66, z: 121, tor: 'w', richtung: 'Westen', wort: 'nach Lipnick, zu den Fischreusen', weg: [[89, 104], [85, 104], [70, 109], [67, 116], [66, 121]], warte: [64, 112] },
  stadt: { n: 'die Stadt', x: 70, z: 89, tor: 'w', richtung: 'Nordwesten', wort: 'zur Stadt, zu den Bäckern', weg: [[86, 101], [82, 99], [77, 94], [70, 89]], warte: [68, 96] },
  wiesen: { n: 'die Pregelwiesen', x: 86, z: 178, tor: 's', richtung: 'Süden', wort: 'über den Fluss, in die Wiesen', weg: [[112, 155], [98, 170], [86, 178]], warte: [92, 172] },
};

const reihe = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const nahFurt = (x, r) => FURTEN.some(q => Math.abs(x - q) < r);
const fluss = [...reihe(76, i => i * 3).filter(x => !nahFurt(x, 13)).map(x => ({ op: 'ter', k: 'DEEP', x, z: pregel(x), r: 6.6 })), ...reihe(76, i => i * 3).filter(x => nahFurt(x, 13)).map(x => ({ op: 'ter', k: 'SHALLOW', x, z: pregel(x), r: 6.6 }))];
const wald = (x, z, r, d = 0.5) => ({ op: 'forest', x, z, r, d });
export const karteKap1 = () => ({
  name: 'Königsberg', size: N, seed: 1262, template: 'flach', drop: ['rivers', 'brooks', 'lakes', 'hills', 'ridges'], players: 1, only: true, season: 3, wild: 0.2, rich: 0.1, woods: 0.45, sites: 0, camps: 0,
  ops: [
    { op: 'start', i: 0, x: HOF.x, z: HOF.z },
    ...[[30, 60], [30, 100], [70, 60], [70, 100], [150, 60], [150, 100], [195, 60], [195, 100], [112, 40]].map(([x, z]) => ({ op: 'flat', x, z, r: 30, y: 1.1 })),
    ...[[30, 175], [75, 175], [120, 175], [165, 175], [200, 175], [30, 205], [80, 205], [130, 205], [180, 205]].map(([x, z]) => ({ op: 'flat', x, z, r: 30, y: 0.7 })),
    ...reihe(20, i => i * 12).flatMap(x => [-13, 13].map(d => ({ op: 'flat', x, z: pregel(x) + d, r: 8, y: 0.1 }))), // flache Ufer, an den Furten kommt man hinunter
    { op: 'flat', x: BURG.x, z: BURG.z, r: 22, y: 2.4 },
    ...fluss,
    ...[[BURG.x, BURG.z, 34], [STADT.x, STADT.z, 18], [HOF.x, HOF.z, 14], [BRUECKE.x, BRUECKE.n[1] - 4, 12], [BRUECKE.x, BRUECKE.s[1] + 6, 12], [ANLEGER.x, ANLEGER.z - 6, 12], ...PLAETZE.map(p => [p.x + 1, p.z + 3, 13]), ...Object.values(DOERFER).map(([x, z]) => [x, z, 12])].map(([x, z, r]) => ({ op: 'clear', x, z, r })),
    ...Object.entries({ quednau: ['Quednau', 'wood', 11], sakkeim: ['Sakkeim', 'cheese', 12], kalgen: ['Kalgen', 'meat', 12], lipnick: ['Lipnick', 'fish', 10] }).map(([k, [name, good, n]]) => ({ op: 'site', x: DOERFER[k][0], z: DOERFER[k][1], name, good, n })),
    ...[[96, 168, 20], [40, 168, 16], [70, 176, 14], [130, 166, 16]].map(([x, z, r]) => ({ op: 'ter', k: 'MEADOW', x, z, r })), // Pregelwiesen, trocken genug für Heu
    ...Object.values(TOR).map(([x, z]) => ({ op: 'gate', x, z })),
    { op: 'road', pts: [[9, 84], [40, 80], [62, 84], [90, 104]] }, { op: 'road', pts: [[112, 87], [116, 60], [112, 9]] }, { op: 'road', pts: [[130, 84], [170, 84], [214, 60]] },
    { op: 'road', pts: [[FURTEN[1], 116], [FURTEN[1], 160], [58, 182], [120, 214]] },
    { op: 'road', pts: [[HOF.x, HOF.z + 6], [142, 36], [DOERFER.quednau[0], DOERFER.quednau[1] + 4]] }, { op: 'road', pts: [[HOF.x + 4, HOF.z + 8], [178, 62], [DOERFER.sakkeim[0] - 4, DOERFER.sakkeim[1]]] }, { op: 'road', pts: [[40, 80], [52, 98], [58, 112]] },
    wald(WALD.x, WALD.z, 15, 0.45), wald(140, 200, 18), wald(84, 26, 15), wald(200, 28, 14), wald(26, 44, 14), wald(170, 118, 9), wald(190, 190, 14),
    { op: 'glatt', pts: reihe(57, i => [i * 4, pregel(i * 4)]), r: 13, n: 2 }, // Böschung statt senkrechter Kanten
  ],
});
