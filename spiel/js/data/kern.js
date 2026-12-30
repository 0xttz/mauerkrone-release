// Der Kern der Burg: wie der Hof um die Hauptburg liegt, wohin ihre Tür zeigt und wie weit sie ausgebaut ist. Je Burgherr ein Hofplan, die Burgen der Belagerung haben eigene.
// Die Bauten der Hauptburg selbst stehen in js/render/models/kern.js. Gelesen wird das hier von js/sim/hof.js (Rechner im Gefecht, Kampagne, Belagerung).
//
// Kacheln zählen ab der Mittelkachel der Hauptburg (sie deckt -4..4), Front der Burg nach +z, gedreht wird alles mit der Burg.
//   dreh   Tür der Hauptburg gegen die Front der Burg: 0 nach vorn, 1 rechts, 2 nach hinten, 3 links. Vor der Tür bleiben 7 x 6 Kacheln frei, dort sitzen die Leute am Feuer
//   lager  Startausstattung, je Art der Reihe nach: [Typ, x, z, Tür] (linke obere Kachel). Hält sich an die Kacheln 7..11 neben der Hauptburg, die jeder Burgplan freilässt
//   plan   Wohin der Rechner im Lauf der Partie baut, je Art Mittelpunkte [x, z]. Er sucht den nächsten freien Platz dort
//   starr  1 = der Bau sitzt genau auf seinem Punkt, sonst darf er eine Kachel danebenliegen (Volkmar)
//   hof    nur Belagerungen: was außer dem Lager schon steht, [Typ, x, z, Tür, { lvl }?]
// Laufen die Leute vom Tor kürzer, wenn links und rechts vertauscht sind, wird der ganze Hof gespiegelt (hof.js)
const reihe = (x, z, dx, dz, n) => Array.from({ length: n }, (_, i) => [x + dx * i, z + dz * i]);
const pfosten = [[-6, 6], [6, 6], [-6, -6], [6, -6]]; // Bildstöcke stehen an den Ecken des Burgplatzes, nicht irgendwo
const rahmen = (...q) => q.flatMap(([x, z]) => [[x, z], [-x, z]]);

export const HOEFE = {
  // Zwei Höfe, die nichts voneinander wissen wollen: links Hartnid, rechts Hadmar, jeder mit Lager, Brunnen und eigenen Häusern. Dazwischen bleibt eine Gasse, die keiner fegt
  zwiesel: { dreh: 0, lager: [['stock', 7, 1, 0], ['granary', -10, 1, 0], ['armoury', -10, -5, 1], ['stock', 7, -5, 3]],
    plan: { house: [...rahmen([14, 8], [9, 13], [14, 3], [14, -3], [9, -10], [14, -8])], well: [[-12, 4], [12, 4]], maypole: [[-9, 12], [9, 12], [-13, -1], [13, -1]], shrine: pfosten, barracks: [[-10, -12], [10, -12]], market: [[11, 14]], chapel: [[-11, 14]], inn: [[14, 12]], stock: [[9, 8], [-9, 8]], granary: [[-9, 8], [9, 8]], armoury: [[14, -6]] } },
  // Bauhof: Steinplatz an Steinplatz auf der einen Seite, Bauhütte dahinter, die Leute wohnen, wo noch Platz war
  gerwig: { dreh: 3, lager: [['stock', 7, 1, 0], ['granary', -4, 7, 0], ['armoury', -4, -10, 2], ['stock', 7, -4, 0]],
    plan: { house: [...reihe(-13, -12, 5, 0, 4), [-9, 9], [-9, 14], [-4, 14], [-14, 9]], stock: [[9, 8], [9, -8], [14, -2], [14, 3]], siegeyard: [[13, -8]], smith: [[13, 8]], armourer: [[13, 13]], barracks: [[4, 12]], guild: [[3, -13]], market: [[-2, 14]], well: [[11, 11]], statue: [[-9, 0], [6, 11]], fountain: [[-9, 4]], shrine: pfosten, chapel: [[-14, 14]], inn: [[-14, 4]] } },
  // Rechter Winkel, rechte Seite wie linke Seite. Was hier schief steht, war gestern noch nicht da
  volkmar: { dreh: 0, starr: 1, lager: [['stock', 4, 7, 0], ['granary', -7, 7, 0], ['armoury', -7, -10, 2], ['stock', 4, -10, 2]],
    plan: { house: rahmen([11.5, 8.5], [5.5, 13.5], [11.5, 13.5], [11.5, -8.5], [11.5, -13.5], [5.5, -13.5], [11.5, 3.5], [11.5, -3.5]), barracks: [[7, -15], [-6, -15]], well: rahmen([14, 0.5]), shrine: rahmen([5, 5], [5, -5], [9, 5], [9, -5], [3, 12], [3, -8]), statue: rahmen([9.5, 0.5], [2.5, 8.5]), chapel: [[-11.5, 0]], market: [[11, 0]], guardhouse: [[-11.5, 3.5]], court: [[11, -8]], armoury: [[-11.5, -8.5]], granary: [[-11.5, 8.5]], stock: [[11.5, 8.5]] } },
  // Markthof: Haus an Haus um einen offenen Platz, alles Salz auf einer Seite
  richenza: { dreh: 0, lager: [['stock', 7, 1, 0], ['granary', 7, -4, 0], ['armoury', -4, -10, 2], ['stock', 7, -9, 0]],
    plan: { market: [[-9, 8], [9, 9]], house: [...reihe(-9, 2, 0, -5, 3), ...reihe(-14, 11, 0, -5, 5), [-9, 13], [-4, 14]], fountain: [[-4, 9]], stock: [[14, 3], [14, -2]], granary: [[14, 8], [14, -7]], barracks: [[3, -13]], well: [[-6, 6]], shrine: pfosten, garden: [[-4, 12], [4, 11], [0, -9], [-6, 13]], inn: [[4, 13]], chapel: [[-9, -13]], guild: [[9, 14]] } },
  // Vorn Bühne, Garten und Tuch. Speicher und Lager stehen, wo der Besuch nicht hinsieht
  meinloh: { dreh: 0, lager: [['stock', -10, -1, 0], ['granary', 7, -1, 0], ['armoury', 7, -6, 3], ['stock', -10, -6, 0]],
    plan: { garden: [[-7, 7], [7, 7], [-7, 11], [7, 11]], stage: [[-11, 9]], fountain: [[8, 14]], statue: [[-5, 13]], bannerpole: [[-4, 9], [4, 9], [-4, 13], [4, 13]], maypole: [[11, 9]], market: [[-12, 14]], house: [...reihe(-7, -13, 5, 0, 4), ...reihe(13, -12, 0, 5, 4), ...reihe(-14, -12, 0, 5, 4)], barracks: [[0, -13]], well: [[11, 3]], shrine: pfosten, inn: [[13, 12]], chapel: [[-13, 3]] } },
  // Lagerhof: ein Speicher am anderen, dazu die Zehntscheuer. Gewohnt wird in der Zeile, die übrig blieb
  ortlieb: { dreh: 1, lager: [['granary', -10, 2, 0], ['stock', -10, -3, 0], ['armoury', -4, -10, 2], ['stock', -10, -8, 1]],
    plan: { granary: [[-8, 9], [-13, 4], [-13, 9]], stock: [[-3, 9], [-13, -1], [-13, -6]], tithe: [[-12, -12], [-13, 9]], market: [[-3, 14]], guardhouse: [[9, 10]], house: [...reihe(3, 9, 5, 0, 3), ...reihe(3, 14, 5, 0, 3), ...reihe(3, -13, 5, 0, 3), [13, -8]], barracks: [[12, -9]], well: [[6, 13]], shrine: pfosten, inn: [[8, 14]], chapel: [[13, 13]] } },
  // Winterhof: Rücken an Rücken im Windschatten des Felsens, davor bleibt der Hof leer, damit man sieht, wer kommt
  irmhild: { dreh: 3, lager: [['stock', 7, 1, 0], ['granary', 7, -4, 0], ['armoury', -4, -10, 2], ['stock', 1, -10, 2]],
    plan: { house: [...reihe(13, -13, 0, 5, 4), ...reihe(-12, -9, 5, 0, 2), ...reihe(-12, -14, 5, 0, 5)], granary: [[9, 8], [9, -8]], stock: [[14, 3], [14, -2]], barracks: [[3, 12]], siegeyard: [[13, 9]], well: [[8, 5]], fountain: [[8, 5]], shrine: pfosten, statue: [[-6, 5]], healer: [[-9, -8]], bath: [[-13, -8]], market: [[2, 13]], chapel: [[-13, 9]], inn: [[13, 6]] } },
  // Schachthof: Erz, Holz und Schmieden drängen sich an der Tür zum Schacht, die andere Seite gehört der Halde
  eberwin: { dreh: 1, lager: [['stock', 7, 5, 0], ['granary', -4, 7, 0], ['armoury', 7, -8, 0], ['stock', 2, -10, 0]],
    plan: { smith: [[13, 6], [13, -5]], armourer: [[13, 11]], stock: [[14, 7], [3, 9]], house: [...reihe(-7, 13, 5, 0, 3), ...reihe(-3, -13, 5, 0, 2), [-12, 9], [-12, 14], [-8, -9], [-13, -13], [-13, -8]], barracks: [[9, -13]], well: [[11, 0]], shrine: pfosten, market: [[3, 14]], inn: [[14, 1]], chapel: [[-12, -4]] } },
  // Offener Innenhof, ringsum Küche, Backhaus, Spital und Häuser. Wer hungrig ist, findet von jeder Seite hinein
  adelheid: { dreh: 0, lager: [['granary', 7, 1, 0], ['stock', -10, 1, 0], ['armoury', -10, -8, 1], ['stock', 7, -4, 3]],
    plan: { house: [[10, 10], [-10, 10], [13, 5], [-13, 5], [14, -1], [-14, -1], [12, -7], [-12, -7], [7, -12], [-7, -12], [0, -14], [6, 13], [-6, 13]], garden: [[-6, 8], [6, 8], [-8, 11]], pond: [[8, 11]], well: [[0, 13]], healer: [[-13, 4]], kitchen: [[9, -8]], bakery: [[13, 3]], chapel: [[-4, -9]], granary: [[9, 8], [12, -3]], market: [[8, 13]], fountain: [[-3, 11]], inn: [[-10, 13]], bath: [[-13, -3]], shrine: pfosten, barracks: [[2, -14]], stock: [[-9, 8], [-14, 0]] } },
  // Köhlerhof: die Hütten im Kreis um den Blockturm wie um einen Meiler, das Holz in langer Reihe vorn am Tor, Gerber und Hunde abseits
  hiltrud: { dreh: 1, lager: [['stock', 5, 7, 0], ['granary', -10, 1, 0], ['armoury', -4, -10, 2], ['stock', 0, 7, 0]],
    plan: { house: [[-9, 9], [-12, 4], [-12, -4], [-9, -9], [-4, -12], [4, -12], [9, -9], [12, -4], [-4, 12], [11, 7], [4, 12]], stock: [[2, 9], [12, 8]], tanner: [[12, -9]], barracks: [[-11, 8]], well: [[10, -5]], maypole: [[8, 4], [-6, 8]], shrine: pfosten, market: [[13, 4]], inn: [[-5, 12]], granary: [[-14, 3]], chapel: [[4, -9]], kennel: [[-12, 3]] } },
};
// Ausbaustufe der Hauptburg in Belagerungen nach der Größe der Burg (a, b, c). In der Kampagne ist sie nur zu sehen und zählt nicht mit, dort sind Gegner und Aufgaben genau abgestimmt (missions/prep.js, hauptbau)
export const STUFE = [1, 2, 2];

// ---------- Belagerungen: der ganze Hof ----------
export const BURGHOEFE = {
  // Das Probestück: drei Steinplätze in einer Linie, Bauhütte und Blidenhaus im Rücken, daneben Ochsen. Wohnen tut man in der Ecke
  'gerwig-a': { dreh: 3, lager: [['stock', 9, -3, 3], ['granary', -5, -11, 0], ['armoury', -10, 9, 0], ['stock', 9, -8, 3]],
    hof: [['stock', 9, 6, 3], ['siegeyard', 0, -12, 0], ['barracks', -12, -9, 0], ['smith', 6, -13, 0], ['oxpost', 9, 2, 3], ['house', -6, 8, 0], ['house', -10, -13, 1], ['house', -1, 8, 0], ['well', -12, 5, 0]] },
  // Die große Bühne: Turnierplatz neben dem Saal, Gärten und Standbild im Schaufenster, Lager und Speicher hinter der Kulisse.
  // Der Platz zwischen Hauptburg und großem Tor bleibt leer: Stand das Turnier dort, kamen die Leute nicht zur Bresche und die Burg fiel doppelt so oft
  'meinloh-c': { dreh: 0, lager: [['stock', -11, -9, 1], ['granary', 7, -9, 3], ['armoury', 7, -4, 3], ['stock', -11, -4, 1]],
    hof: [['tourney', 6, 0, 0], ['stage', -15, 6, 1], ['garden', -11, 6, 0], ['garden', -11, 12, 0], ['pond', -16, 12, 1], ['statue', 5, 8, 0], ['fountain', 9, 9, 0], ['barracks', 2, -14, 2], ['house', -6, -11, 2, { lvl: 1 }], ['house', -14, 0, 1, { lvl: 1 }], ['well', -7, -6, 0], ['inn', 14, 9, 3]] },
  // Zwei Höfe, alles doppelt: Halle, Lager, Speicher, Brunnen. Der eine im alten Ring, der andere vor dem zweiten Tor
  'zwiesel-b': { dreh: 0, lager: [['stock', -13, -11, 1], ['granary', -13, -6, 1], ['armoury', 8, -13, 2], ['stock', 20, 11, 3]],
    hof: [['granary', 20, 6, 3], ['barracks', -14, 3, 1], ['barracks', 6, 15, 1], ['house', -7, -13, 0], ['house', -2, -12, 0], ['house', 20, 16, 3], ['house', 8, -3, 3], ['maypole', 12, 2, 0], ['well', -8, -7, 0], ['well', 17, 14, 0], ['shrine', 17, 10, 0]] },
  // Paragraf Zwei: vor dem Donjon zwei mal vier gleiche Häuser in Reih und Glied, dahinter das Zeughaus. Links wie rechts, gemessen von Mauer zu Mauer
  'volkmar-b': { dreh: 0, lager: [['stock', 4, -10, 0], ['granary', -7, -10, 0], ['armoury', -13, -10, 0], ['stock', 10, -10, 0]],
    hof: [...[[-7, 1], [-13, 1], [4, 3], [10, 3]].flatMap(([x, r]) => [['house', x, 7, r, { lvl: 1 }], ['house', x, 12, r, { lvl: 1 }]]), ['barracks', 3, -17, 0], ['court', -7, -16, 0], ['guardhouse', -13, -15, 0], ['house', 10, -15, 0, { lvl: 1 }], ['stocks', -14, 3, 1], ['cage', 13, 3, 3], ['well', -14, -4, 1], ['well', 13, -4, 3], ['shrine', -5, 5, 0], ['shrine', 5, 5, 0]] },
  // Die Salzbastion: der Markt vor dem Haus, links die Zeile der Patrizier, rechts Speicher an Speicher
  'richenza-c': { dreh: 0, lager: [['stock', 12, -4, 3], ['granary', 12, 1, 3], ['armoury', -6, -15, 0], ['stock', 7, -4, 3]],
    hof: [['market', -12, 7, 1], ['market', 5, 8, 3], ['fountain', -6, 9, 0], ['house', -16, -14, 1, { lvl: 2 }], ['house', -16, -9, 1, { lvl: 2 }], ['house', -11, -14, 1, { lvl: 2 }], ['house', -11, -9, 1, { lvl: 2 }], ['house', -11, -4, 1, { lvl: 2 }], ['house', -11, 1, 1, { lvl: 2 }], ['house', -16, 2, 1, { lvl: 2 }], ['granary', 7, 1, 3], ['tithe', 11, -10, 3], ['barracks', 9, -16, 3], ['guild', 0, -13, 0], ['well', 12, 8, 0], ['house', 11, 11, 3, { lvl: 1 }]] },
  // Drei Stufen: im Rücken des Felsens Reihe an Reihe, vorn ein leerer Hof, über den man lange laufen muss
  'irmhild-c': { dreh: 3, lager: [['stock', 9, -10, 3], ['granary', -4, -11, 0], ['armoury', 9, -5, 3], ['stock', 7, -17, 0]],
    hof: [['granary', 1, -11, 0], ['house', -13, -17, 0, { lvl: 1 }], ['house', -8, -17, 0, { lvl: 1 }], ['house', -3, -17, 0, { lvl: 1 }], ['house', 2, -17, 0, { lvl: 1 }], ['healer', -13, -11, 0], ['chapel', -9, -11, 0], ['barracks', -14, 6, 1], ['siegeyard', 9, 1, 3], ['well', 3, 6, 0]] },
};
