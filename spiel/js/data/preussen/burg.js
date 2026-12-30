// Die Marienburg von 1410 als Burgplan im Format von js/data/castles.js. Maßstab 3 Meter je Kachel, Vorburg auf etwa die Hälfte gekürzt.
// Mitte = Mitte der Hauptburg, hier der Palast des Hochmeisters. Norden ist -z (Vorburg, Elbing), Süden +z (Stadt), der Fluss liegt bei -x.
// h = Handwerkszeug aus castles.js. Gebaut wird sie nie, sie steht: alles in Phase 1. Lage und Maße: docs/research/preussen/01-burg-und-stadt.md
export const W0 = -7, O0 = 46, N0 = -59, S0 = 39, QUER = -31;     // Westmauer am Fluss, Ostmauer, Nordmauer der Vorburg, Zwinger im Süden, Quermauer vor dem Mittelschloss
// Bauplan und Auswahlpult teilen sich die Lage der vier benannten Tore.
export function toreMarienburg(gate) {
  return [
    ['Brücktor', gate('gate2', 'w', W0, 21, 1)],           // zum Fluss
    ['Schnitztor', gate('gate2', 'e', O0, -45, 1)],        // nach Elbing
    ['Pforte zur Stadt', gate('gate1', 's', S0, 38, 1)],
    ['Tor zum Mittelschloss', gate('gate2', 'n', QUER, 25, 1)],
  ];
}
export function marienburg({ W, M, B, G, Z, ring, gate, bridge, stair, post, oil, fire, tore = toreMarienburg(gate) }) {
  const am = (n, von, bis) => Array.from({ length: n }, (_, i) => Math.round(von + (bis - von) * (i + 1) / (n + 1)));
  return [
    // Ringmauer und Quermauer
    W('wall', 1, ring([[W0, N0], [O0, N0], [O0, S0], [W0, S0]])), W('wall', 1, [[W0, QUER], [O0, QUER]]),
    ...tore.map(([, schritt]) => schritt),
    // Türme: Buttermilchturm an der Nordwestecke, die Reihe der Ostmauer, Zwinger
    post('towerRd', W0, N0, 1), post('towerRd', O0, N0, 1), post('towerSq', O0, S0, 1), post('towerSq', W0, S0, 1), post('towerSq', W0, QUER, 1), post('towerSq', O0, QUER, 1),
    ...am(2, W0, O0).map(x => post('turret', x, N0, 1)), ...am(3, QUER, S0).map(z => post('turret', O0, z, 1)), post('turret', W0, -45, 1), post('turret', W0, -12, 1), post('turret', 10, S0, 1), post('turret', 26, S0, 1),
    // Aufgänge
    stair('w', W0, -52, 1), stair('w', W0, -20, 1), stair('w', W0, 10, 1), stair('w', W0, 32, 1), stair('e', O0, -54, 1), stair('e', O0, -36, 1), stair('e', O0, -20, 1), stair('e', O0, 0, 1), stair('e', O0, 16, 1), stair('e', O0, 32, 1),
    stair('n', N0, 2, 1), stair('n', N0, 20, 1), stair('n', N0, 38, 1), stair('s', S0, 3, 1), stair('s', S0, 18, 1), stair('s', S0, 32, 1), stair('n', QUER, 1, 1), stair('n', QUER, 36, 1),
    // Gräben: im Süden zwischen Burg und Stadt, im Osten, im Norden, dazu der innere vor dem Mittelschloss
    ...[2, 3, 4].map(d => M(1, [[W0, S0 + d], [O0 + d, S0 + d], [O0 + d, N0 - d], [W0, N0 - d]])), ...[2, 3, 4].map(d => M(1, [[W0 + 2, QUER - d], [O0 - 3, QUER - d]])),
    bridge('e', O0, -45, 1), bridge('s', S0, 38, 1), bridge('n', QUER, 25, 1),
    // Mittelschloss
    B('mb_westfluegel', 5, -29, 0, 1), B('mb_nordfluegel', 12, -29, 0, 1), B('mb_nordfluegel', 28, -27, 0, 1), B('mb_ostfluegel', 38, -29, 0, 1),
    B('granary', 28, -21, 0, 1), B('armoury', 28, -15, 0, 1), B('well', 21, -12, 0, 1), B('barracks', 14, -20, 0, 1), B('stock', 14, -11, 0, 1), B('healer', 29, -8, 0, 1),
    // Hochschloss im eigenen Zwinger: die letzte Zuflucht
    W('wallLow', 1, ring([[10, 9], [33, 9], [33, 36], [10, 36]])), gate('gate1', 'n', 9, 21, 1), stair('w', 10, 15, 1), stair('w', 10, 28, 1), stair('e', 33, 15, 1), stair('e', 33, 28, 1),
    B('mb_hochschloss', 13, 13, 0, 1), B('mb_danzker', -1, 44, 0, 1),
    // Vorburg: Speicher am Fluss, Kapelle, Karwan, Werkstätten
    B('mb_speicher', -4, -52, 0, 1), B('mb_lorenz', 5, -48, 0, 1), B('mb_karwan', 36, -53, 0, 1), B('siegeyard', 14, -54, 0, 1), B('smith', 21, -55, 0, 1), B('brewery', 26, -55, 0, 1), B('bakery', 14, -45, 0, 1), B('well', 24, -46, 0, 1), B('stable', 28, -49, 0, 1),
    // Gerät und Kessel
    B('mangonel', W0, S0, 0, 1), B('ballista', O0, S0, 0, 1), B('mangonel', O0, QUER, 0, 1), B('ballista', O0, N0, 0, 1), ...oil(1, [36, S0], [41, S0], [O0, -48]), ...fire(1, [20, S0], [0, S0], [O0, 8], [O0, -12]),
    // Posten
    G('xbowman', 8, 20, S0, 1), G('xbowman', 6, O0, 10, 1), G('xbowman', 4, O0, -20, 1), G('xbowman', 4, 20, N0, 1), G('spearman', 6, 34, 33, 1), G('spearman', 4, 0, 21, 1),
    Z('court', 13, -22, 33, 2), Z('yard', 5, -57, 34, -36),
  ];
}
