// Karte zu Kapitel 3: das Nogatufer, wo die Marienburg entsteht, 1276 bis 1280. 3 m je Kachel, Norden oben. Das Hochschloss steht später genau hier. Orte sind Setzung.
export const BAU = { x: 120, z: 110, x0: 110, x1: 131, z0: 98, z1: 121 };         // Umriss der Ringmauer
export const nogat3 = z => 78 + 7 * Math.sin((z - 30) / 34);                       // schmal und gewunden, nicht der breite Strom von heute
export const FURT3 = 116;
export const DAMM = { z0: 84, z1: 136, krone: 0.55, breit: 2.1 }, dammlinie = z => nogat3(z) + 9.2; // Uferdamm: von wo bis wo, halbe Breite oben und unten, Mitte
// Orte der Arbeit: Hier stehen heißt arbeiten (Umkreis 8)
export const ORTE3 = {
  grubeA: { n: 'Grube am Ufer', x: 108, z: 138, art: 'lehm' }, grubeB: { n: 'Grube am Hang', x: 152, z: 134, art: 'lehm' }, grubeC: { n: 'Grube jenseits der Nogat', x: 62, z: 112, art: 'lehm' },
  sumpf: { n: 'Lehmsumpf', x: 101, z: 92, art: 'treten' }, streich: { n: 'Streichplatz', x: 118, z: 82, art: 'streichen' }, ofen: { n: 'Ofen', x: 140, z: 86, art: 'brennen' },
  bau: { n: 'Bauplatz', x: 138, z: 110, art: 'mauern' }, wald: { n: 'Wald', x: 164, z: 92, art: 'holz' }, ufer: { n: 'Uferdamm', x: 96, z: 124, art: 'ufer' }, anleger: { n: 'Anleger', x: 93, z: 106, art: 'zantir' },
};
export const HOEFE = [[112, 106], [117, 106], [118, 113], [123, 114], [125, 106]];
const flach = (x, z, y, r = 30) => ({ op: 'flat', x, z, r, y }), wald = (x, z, r, d = 0.5) => ({ op: 'forest', x, z, r, d }), Z = Array.from({ length: 75 }, (_, i) => i * 3), furt = z => Math.abs(z - FURT3) < 12;
export const karteKap3 = () => ({
  name: 'An der Nogat', size: 224, seed: 1276, template: 'flach', drop: ['rivers', 'brooks', 'lakes', 'hills', 'ridges'], players: 1, only: true, season: 0, wild: 0.2, rich: 0.1, woods: 0.35, sites: 0, camps: 0,
  ops: [
    { op: 'start', i: 0, x: 154, z: 112 }, ...[30, 85, 135, 190].flatMap(z => [flach(30, z, 0.7), flach(120, z, 1.2), flach(175, z, 1.4)]), ...Z.filter((_, i) => i % 4 === 0).flatMap(z => [-12, 12].map(d => ({ op: 'flat', x: nogat3(z) + d, z, r: 8, y: 0.15 }))), flach(BAU.x, BAU.z, 1.9, 15),
    ...Z.filter(z => !furt(z)).map(z => ({ op: 'ter', k: 'DEEP', x: nogat3(z), z, r: 5 })), ...Z.filter(furt).map(z => ({ op: 'ter', k: 'SHALLOW', x: nogat3(z), z, r: 5.5 })),
    ...Object.entries(ORTE3).filter(([k]) => k !== 'wald').map(([, o]) => ({ op: 'clear', x: o.x, z: o.z, r: 11 })), { op: 'clear', x: BAU.x, z: BAU.z, r: 20 }, ...[ORTE3.grubeA, ORTE3.grubeB, ORTE3.grubeC, ORTE3.sumpf].map(o => ({ op: 'ter', k: 'DIRT', x: o.x, z: o.z, r: 5 })), ...[ORTE3.streich, ORTE3.anleger, ORTE3.ufer].map(o => ({ op: 'ter', k: 'GRASS', x: o.x, z: o.z, r: 7 })), { op: 'ter', k: 'GRASS', x: 66, z: 112, r: 12 },
    { op: 'gate', x: 212, z: 110 }, { op: 'gate', x: 10, z: 112 }, { op: 'road', pts: [[211, 110], [160, 116], [136, 124], [100, 116], [nogat3(116), 116], [40, 114], [11, 112]] },
    wald(174, 84, 15, 0.6), wald(160, 72, 9, 0.5), wald(30, 60, 15), wald(150, 190, 18), wald(30, 170, 15), wald(110, 30, 16), wald(200, 180, 14),
    { op: 'road', pts: [[150, 114], [142, 92], [120, 84], [102, 92], [94, 106]] },
    { op: 'road', pts: [[148, 120], [152, 133]] }, { op: 'road', pts: [[124, 124], [110, 136]] }, { op: 'road', pts: [[nogat3(116) - 4, 115], [64, 112]] },
    { op: 'glatt', pts: Array.from({ length: 57 }, (_, i) => [nogat3(i * 4), i * 4]), r: 11, n: 2 },
  ],
});
