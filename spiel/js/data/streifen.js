// Was Wölfe, Vogelfreie und Burgherren tun, wenn nichts los ist. Reine Daten für js/sim/streifen.js. Abstände in Kacheln, Zeiten in Takten (10 je Sekunde).
export const RUDEL = { tag: 7, nacht: 14, hof: 8, abstand: 13 }; // so weit streift ein Rudel um seinen Platz, bei Tag, bei Nacht und wenn es einen Hof umschleicht; so weit bleibt es sonst von Häusern weg

// Lager, örtlich zur Mitte bei Drehung 0. sitz: Plätze ums Feuer (die Kacheln davor sind frei, siehe camp in buildings.js), schlaf: [x, z, Blick] unter Zelt und Schrägdach
export const LAGER = {
  feuer: [0.02, 0.62], sitz: [[-0.8, 0.72], [0.84, 0.74], [0.05, 1.62], [-0.64, 1.5], [0.74, 1.5]], schlaf: [[1.6, 1.12, -1.25], [-1.6, 1.12, 1.2], [1.42, 0.6, -1.25], [-1.42, 0.6, 1.2]],
  runde: 5.4, holz: 11, weit: 10,                       // Radius der Runde, Weg zum Holz, so weit weg vom Lager kehrt man um
  tun: [['sit', 120, 260, 7], ['eat', 60, 120, 3], ['drink', 60, 110, 2], ['talk', 50, 110, 2]],
  frei: [['talk', 50, 120, 5], ['idle', 30, 80, 3], ['drink', 50, 90, 2]],
};

// Der Gang des Burgherrn. posten: So nah am Burgtor muss sein Posten liegen, sonst bleibt er, wo man ihn hingestellt hat. weit: so weit geht er höchstens
// ziele: [Bau, Gewicht, Bewegungen]. Ein frischer Bau und ein Fest ziehen am stärksten
const SCHAU = [['idle', 140, 300, 5], ['talk', 90, 170, 2]];
export const UMGANG = {
  posten: 5, weit: 18, gefahr: 26, tempo: 1.35,
  ziele: {
    chapel: [2, [['pray', 140, 260, 1]]], church: [3, [['pray', 150, 280, 1]]], minster: [3, [['pray', 150, 280, 1]]], market: [3, [['talk', 120, 220, 3], ['idle', 100, 200, 2]]], granary: [2, SCHAU], stock: [1.5, SCHAU], smith: [2, SCHAU], armourer: [1.5, SCHAU], bowyer: [1.5, SCHAU], barracks: [3, SCHAU], stable: [2.5, SCHAU],
    garden: [2, SCHAU], pond: [1.5, SCHAU], fountain: [1.5, SCHAU], stage: [1.5, [['cheer', 16, 30, 1], ['idle', 60, 120, 3]]], guardhouse: [1.5, SCHAU], court: [1, SCHAU], kitchen: [1.5, SCHAU], bakery: [1, SCHAU], inn: [1.5, [['drink', 60, 110, 2], ['talk', 50, 90, 2]]], house: [0.6, SCHAU], tourney: [2, SCHAU],
  },
  warten: [['idle', 60, 150, 6], ['talk', 40, 80, 2], ['drink', 50, 90, 2]], // auf seinem Posten vor dem Tor
  hof: [3, [['idle', 160, 340, 5], ['talk', 90, 160, 1]]], mauer: [4, [['idle', 260, 480, 1]]], soldat: [4.5, [['talk', 95, 175, 3], ['idle', 70, 120, 2]]], neubau: [9, SCHAU], fest: [14, [['cheer', 14, 28, 3], ['idle', 50, 90, 3], ['talk', 40, 80, 2]]],
};
