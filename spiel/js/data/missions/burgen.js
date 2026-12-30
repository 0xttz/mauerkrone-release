// Handgebaute Burgen und Doerfer der Geschichte, im Schrittformat von prep.js. Mitte = Mitte der Hauptburg, Front nach +z (Sueden).
const ring = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
const ecken = (t, x0, z0, x1, z1, s) => { const a = Math.floor(s / 2); return [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => ['b', t, x - a, z - a, 0]); };

// Zinnwart, wie es geschenkt wurde: vier Waende, kein Dach, viel Efeu
export const RUINE = [
  ['wall', 'wall', [[-16, 3], [-16, -14], [-3, -14]], { gap: 0.2, hp: 0.6 }], ['wall', 'wall', [[4, -14], [16, -14], [16, -2]], { gap: 0.28, hp: 0.5 }],
  ['wall', 'wallLow', [[16, 4], [16, 17], [6, 17]], { gap: 0.36, hp: 0.6 }], ['wall', 'wallLow', [[-7, 17], [-16, 17], [-16, 10]], { gap: 0.42, hp: 0.5 }],
  ['b', 'turret', -17, -15, 0, { hp: 0.45 }], ['b', 'shrine', 12, 11, 0],
];
// Drei Seiten stehen, die Suedseite ist Wiese: zum Schliessen (Lehrzeit und dritte Mission)
export const DREISEITIG = [
  ['wall', 'wall', [[-15, 9], [-15, -13], [15, -13], [15, 9]]], ['b', 'turret', -16, -14, 0], ['b', 'turret', 14, -14, 0], ['b', 'stairs', -14, 4, 1], ['b', 'stairs', 13, 4, 3],
];
// Zinnwart nach einem fleissigen Jahr: geschlossener Ring mit Tor und vier Tuermen
export const ZINNWART = [
  ['wall', 'wall', ring(-15, -13, 15, 17)], ...ecken('turret', -15, -13, 15, 17, 3), ['b', 'gate1', -1, 16, 0], ['b', 'stairs', -6, 15, 2], ['b', 'stairs', 6, 15, 2], ['b', 'stairs', 0, -12, 0],
  ['b', 'barracks', 7, -11, 0], ['b', 'well', -8, 9, 0], ['near', 'house', -12, 8, 1], ['near', 'house', 8, 9, 1],
];
// Zinnwart, erwachsen: weiter Ring, Viereck- und Rundtuerme, grosses Tor
export const FESTE = [
  ['wall', 'wall', ring(-21, -19, 21, 21)], ...ecken('towerSq', -21, -19, 20, 20, 4), ['b', 'gate2', -3, 19, 0], ['b', 'turret', -1, -20, 0], ['b', 'turret', -22, 0, 0], ['b', 'turret', 20, 0, 0],
  ['b', 'stairs', -8, 19, 2], ['b', 'stairs', 9, 19, 2], ['b', 'stairs', -8, -18, 0], ['b', 'stairs', 8, -18, 0], ['b', 'stairs', -20, 8, 1], ['b', 'stairs', 19, 8, 3],
  ['b', 'barracks', 8, -14, 0], ['b', 'siegeyard', 14, -7, 0], ['b', 'well', -8, 10, 0], ['b', 'well', 12, 7, 0], ['b', 'market', -18, 3, 0],
];
// Zweiter Ring aus Wasser um die Feste, mit Zugbruecke vor dem Tor
export const GRABEN = [['moat', ring(-24, -22, 24, 26)], ['moat', ring(-25, -23, 25, 27)], ['b', 'bridge', -1, 24, 0]];
// Marktbrugg: eine ganze Stadt hinter Mauern
export const STADT = [
  ['wall', 'wall', ring(-29, -23, 29, 27)], ...ecken('towerSq', -29, -23, 28, 26, 4), ['b', 'gate2', -3, 25, 0], ['b', 'gate1', 28, -1, 1], ['b', 'gate1', -30, -1, 3],
  ['b', 'towerRd', -17, 25, 0], ['b', 'towerRd', 14, 25, 0], ['b', 'towerSq', -13, -25, 0], ['b', 'towerSq', 10, -25, 0], ['b', 'turret', -30, 12, 0], ['b', 'turret', 28, 12, 0], ['b', 'turret', -30, -13, 0], ['b', 'turret', 28, -13, 0],
  ['b', 'stairs', -8, 25, 2], ['b', 'stairs', 9, 25, 2], ['b', 'stairs', -22, 25, 2], ['b', 'stairs', 22, 25, 2], ['b', 'stairs', 0, -22, 0], ['b', 'stairs', -20, -22, 0], ['b', 'stairs', 20, -22, 0], ['b', 'stairs', -28, 6, 1], ['b', 'stairs', 27, 6, 3], ['b', 'stairs', -28, -7, 1], ['b', 'stairs', 27, -7, 3],
  ['b', 'market', 12, 6, 0], ['b', 'church', -20, -14, 0], ['b', 'barracks', 14, -14, 0], ['b', 'siegeyard', 21, -13, 0], ['b', 'inn', 6, 13, 0], ['b', 'well', -7, 9, 0], ['b', 'well', 20, 5, 0], ['b', 'well', -11, -10, 0], ['b', 'healer', -20, 4, 0], ['b', 'fountain', 1, 9, 0],
  ['near', 'house', -14, 12, 3], ['near', 'house', 18, 14, 3], ['near', 'house', -20, 15, 3], ['near', 'house', 4, -14, 2],
];
// Doerfer ohne Mauern
export const WEILER = [['near', 'house', -12, 9, 1], ['near', 'house', 8, 10, 1], ['b', 'well', -2, 12, 0], ['near', 'woodcutter', -16, -14, 1], ['near', 'orchard', 12, -10, 2]];
export const DORF = [
  ['near', 'house', -14, 9, 2], ['near', 'house', 10, 10, 2], ['near', 'house', -14, -12, 2], ['b', 'well', -3, 12, 0], ['b', 'market', 2, 13, 0], ['b', 'chapel', -8, 13, 0], ['near', 'orchard', 15, -12, 2], ['near', 'dairy', -26, 6, 1], ['near', 'woodcutter', -22, -18, 2],
];
export { ring, ecken };
