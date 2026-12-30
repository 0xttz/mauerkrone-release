// Tageslauf: wer wann Feierabend macht, wo er schläft und wann er wieder anfängt. Reine Daten für js/sim/tageslauf.js und js/sim/regung.js.
// Stunden wie am Himmel (Stage.hourAt): Ein Lichttag dauert eine Jahreszeit, um 5.6 geht die Sonne auf, um 19.4 unter.
// Der helle Tag hat 2304 Takte (167 je Stunde), die Nacht nur 576 (56 je Stunde). Wer nachts schläft, fehlt der Wirtschaft also kaum ein Siebtel des Tages.
// versatz: Takte zwischen Sonnenaufgang und Beginn der Partie. Dieselbe Zahl benutzt der Himmel (Stage.hourAt), die Muße und das Messwerkzeug: Es gibt nur diese eine Uhr
export const UHR = { auf: 5.6, unter: 19.4, hell: 0.8, versatz: 651 };

// Schicht je Arbeitsart (job.k in js/data/buildings.js) oder je Betrieb. heim: um diese Zeit ist man daheim, auf: dann geht es wieder los, streu: Stunden, um die es von Mensch zu Mensch schwankt,
// hier: hat seine Kammer im Betrieb, sonst geht es heim ins Wohnhaus, bier: dieser Anteil kehrt nach der Arbeit im Wirtshaus ein
const FELD = { heim: 21.3, auf: 4.35, streu: 1.2, bier: 0.45 }, HUETTE = { ...FELD, hier: 1, bier: 0.25 }, WERK = { heim: 21.7, auf: 4.5, streu: 0.9, hier: 1, bier: 0.4 }, STUBE = { heim: 21.2, auf: 5.6, streu: 1.2, hier: 1, bier: 0.3 };
export const SCHICHT = {
  farm: FELD, herd: FELD, quarry: FELD, wood: HUETTE, plant: HUETTE, hunt: HUETTE, fish: HUETTE, ox: HUETTE, ratter: HUETTE, clean: HUETTE,
  craft: WERK, service: STUBE, judge: STUBE, cook: WERK, dance: STUBE, tourney: FELD, stable: { ...WERK, bier: 0.25 },
  priest: { heim: 21, auf: 4.9, streu: 0.4, hier: 1 }, heal: { heim: 21.6, auf: 5, streu: 0.5, hier: 1 }, fire: { ...FELD, bier: 0 },
  inn: { heim: 23.4, auf: 6.6, streu: 0.5, hier: 1 }, show: { heim: 22.4, auf: 7, streu: 0.6 },
};
// Mittag bei der Arbeit: Wer nicht wegkann, isst nebenher (ohne), um: Betriebe mit anderer Stunde. Dauer und Fenster stehen in RAST (js/data/gewerke.js). Dafür beginnt und endet die Schicht je 0,4 Stunden weiter in der Nacht
export const MAHL = { ohne: new Set(['inn', 'guard', 'fire', 'priest', 'heal', 'ox', 'show', 'ratter', 'clean']), um: { bakery: 10 } };
export const EIGEN = {
  bakery: { heim: 20.2, auf: 3, streu: 0.4, hier: 1 },     // „Steht um drei Uhr auf. Redet gern darüber.“
  bees: FELD, market: { ...FELD, heim: 20.6, auf: 5.2 }, pitchery: HUETTE, oxpost: { ...HUETTE, auf: 4.2, bier: 0 }, // Fuhrleute fahren vor Tag los
  firewatch: { heim: 21.4, auf: 5, streu: 0.6, hier: 1 },
};
// Nachtwache: Von zwei Wächtern geht einer nachts und schläft in den Morgen, der andere hat den Tag
export const WACHE = { nacht: { heim: 5.8, auf: 9.6, streu: 0.2, hier: 1 }, tag: { heim: 21.4, auf: 5.2, streu: 0.4, hier: 1 } };

// Kacheln je Sekunde ohne Arbeitsauftrag. Beim Schlendern zählt das eigene
// Schrittmaß stärker, bei einem Ruf zur Messe oder auf dem Heimweg das Ziel.
export const GANG = {
  schlendern: 1.22, gehen: 1.38, zielstrebig: 1.57, streu: 0.48, last: 0.90,
  gemach: new Set(['bank', 'garten', 'zuschauen', 'nickerchen', 'angeln', 'rekruten']),
  ziel: new Set(['messe', 'kirche', 'heim', 'wasser', 'einkauf', 'essen']),
  // Für Arbeitswege gelten weiter die Zuschläge aus TAGWERK und der Zunft.
  arbeit: 0.10, schwer: 0.95, fracht: new Set(['wheat', 'flour', 'ale', 'wine', 'log', 'stone', 'iron']),
  dienst: new Set(['guard', 'healer', 'fireman', 'ratcatcher', 'nightman']),
};

// Tagwerk: Tagsüber geht die Arbeit um so viel schneller von der Hand, dass der Wochenertrag trotz Nachtruhe bleibt, wie er war (eingestellt und nachzumessen mit tools/welt/ertrag.mjs)
// Je Arbeitsart oder, wo es davon abweicht, je Betrieb. wuchs: Wachstum auf dem Feld, gehen: Schritt aller Leute
// Alle Betriebe mit Kette (js/data/gewerke*.js) stellen ihre Zeit dort nach (zeit, wuchs, reift), das Mittagessen ist darin schon enthalten. Hier noch einmal dafür aufzuschlagen, zählte es doppelt
export const TAGWERK = {
  craft: 1.4, wood: 1.52, quarry: 1.48, farm: 1.55, herd: 1.7, fish: 1.32, hunt: 2, stable: 1.35, wuchs: 1.24, gehen: 1.1,
  bakery: 1.24, brewery: 1.3, mill: 2.1, dairy: 1.8, shafter: 1.7, bowyer: 1.55, tanner: 1.55, winepress: 1.6, vineyard: 1.75, bees: 1.52, piggery: 1.48,
};

export const MASS = {
  naehe: 40, kammer: 24,                         // weiter weg nimmt sich niemand ein Bett; wer weiter als `kammer` Kacheln Weg von der Arbeit wohnt, schläft in der Kammer am Betrieb, statt die halbe Nacht zu laufen
  sturm: 0.3, schnee: 0.25,                      // ab dieser Stärke gilt Gewitter, schneit es
  decke: [0.775, 0.955],                         // in diesem Teil des Jahres liegt der Schnee geschlossen (seasonLook in js/render/terrain.js)
  dach: 18,                                      // so weit läuft man bei Gewitter unter ein Dach
  spaet: 110,                                    // so viele Takte nach Feierabend macht man in der Werkstatt höchstens noch fertig, was man in der Hand oder in der Glut hat
  bier: 26, durst: 270, zeche: 22.9,             // so weit geht man auf ein Bier, so viele Takte früher legt man dafür die Arbeit hin, um diese Zeit wird die Zeche bezahlt
};

// Der Weg durch die Tür: Punkte örtlich zur Gebäudemitte bei Drehung 0, erst davor, dann drinnen, wo man von außen nicht mehr zu sehen ist. Die Türen sind an den Modellen abgemessen
// Sitzt sie je Bauform woanders, ist es eine Funktion des Hauses. Fehlt ein Bau, geht es vom Betretpunkt geradewegs auf die Mitte zu. Auf Höfen ist es die Tür des Wohnhauses, auf dem Weizenfeld die offene Tenne
const tor = (x, z, vor = 0.5, rein = 0.5) => [[x, z + vor], [x, z - rein]], stufe = (x, z, h) => [[x, z + 0.5], [x, z + 0.2, h], [x, z - 0.5, h]]; // stufe: Vor der Tür liegt ein Stein, h: so hoch steht man darauf
// Wohnhäuser: zwölf Formen (sechs und ihre Spiegelbilder), je Ausbaustufe eine Tür
// Local threshold centre, height above ground and clear opening. The last six homes are mirrored.
const doors = [
  [[-0.1, 0.26, 0.16, 0.44, 0.89], [0.05, 0.43, 0.1, 0.5, 0.9], [0, 0.59, 0.14, 0.56, 0.9]],
  [[-0.02, 0.81, 0.34, 0.48, 0.84], [0, 0.7, 0.16, 0.5, 0.88], [0.44, 0.49, 0.14, 0.54, 0.9]],
  [[-0.3, -0.21, 0.15, 0.46, 0.87], [-0.2, -0.26, 0.12, 0.5, 0.88], [-0.42, 0.4, 0.14, 0.52, 0.9]],
  [[-0.32, 0.66, 0.06, 0.48, 0.84], [-0.36, 0.7, 0.1, 0.54, 0.94], [-0.32, 0.63, 0.14, 0.54, 0.92]],
  [[0, 0.38, 0.12, 0.46, 0.84], [0, 0.28, 0.12, 0.5, 0.88], [0.08, -0.16, 0.14, 0.52, 0.86]],
  [[-0.12, 0.36, 0.16, 0.44, 0.9], [0.42, 0.45, 0.12, 0.48, 0.88], [0.1, 0.13, 0.14, 0.54, 0.86]],
];
// Öffnung, Vorplatz und Stufenkanten der Kirchen. Der gleiche Anschlag
// bestimmt den Gang der Besucher und die beweglichen Flügel am Modell.
export const PORTALE = {
  chapel: { x: -0.42, z: 0.98, y: 0.16, w: 0.6, h: 0.93, vor: 2.3, stufen: [0.67, 0.34] },
  church: { x: 0, z: 3.02, y: 0.2, w: 0.62, h: 0.92, vor: 4.2, stufen: [0.51, 0.36, 0.22] },
  minster: { x: 0, z: 5.825, y: 0.24, w: 0.96, h: 0.89, vor: 6.7, stufen: [0.655, 0.482, 0.31], doppelt: true },
};
// Weitere begehbare Bauten mit schwingendem Türblatt (Anschlag deckt sich mit den Modelltüren).
export const TUEREN = {
  firewatch: { x: 0.25, z: 0.082, y: 0.07, w: 0.24, h: 0.86 },
  healer: { x: -1.0625, z: -0.18, y: 0.2, w: 0.435, h: 0.89 },
  bath: { x: -1.06, z: -0.17, y: 0.12, w: 0.6, h: 0.86 },
  nightman: { x: -0.4, z: -0.29, y: 0.14, w: 0.4, h: 0.78 },
  guardhouse: { x: -0.3, z: 0.12, y: 0.16, w: 0.54, h: 0.98 },
  court: { x: -0.52, z: -0.4, y: 0.12, w: 0.56, h: 0.92 },
  guild: { x: 0.25, z: -0.07, y: 0.14, w: 0.62, h: 1.02 },
  inn: { x: -0.56, z: -0.24, y: 0.05, w: 0.56, h: 0.92 },
  bakery: { x: -0.34, z: -0.16, y: 0.07, w: 0.5, h: 0.94 },
  dairy: { x: -2.28, z: -0.99, y: 0.06, w: 0.52, h: 0.9 },
  woodcutter: { x: -0.86, z: 0.105, y: 0.06, w: 0.44, h: 0.76, aussen: true },
  forester: { x: -0.68, z: 0.259, y: 0.12, w: 0.42, h: 0.78, aussen: true },
  hunter: { x: -0.98, z: 0.09, y: 0.05, w: 0.42, h: 0.88, aussen: true },
  fisher: { x: -0.98, z: -0.188, y: 0.34, w: 0.4, h: 0.7, aussen: true },
  pitchery: { x: -0.92, z: -0.866, y: 0, w: 0.38, h: 0.84, aussen: true },
  orchard: { x: -2.04, z: -1.365, y: 0.07, w: 0.48, h: 0.96, aussen: true },
  cabbage: { x: -1.22, z: -0.93, y: 0.06, w: 0.42, h: 0.82, aussen: true },
  piggery: { x: -0.68, z: -0.89, y: 0.02, w: 0.44, h: 0.8, aussen: true },
  hopyard: { x: -1.92, z: -1.66, y: 0.05, w: 0.46, h: 0.84, aussen: true },
  vineyard: { x: -2.08, z: -1.16, y: 0, w: 0.72, h: 0.96, aussen: true },
  bees: { x: -1.8, z: -0.745, y: 0.1, w: 0.46, h: 0.92, aussen: true },
  sheep: { x: 1.86, z: -2.106, y: 0.46, w: 0.4, h: 0.74, aussen: true },
  mill: { x: 0, z: 1.25, y: 0.14, w: 0.58, h: 0.98, aussen: true },
  brewery: { x: -0.36, z: -0.25, y: 0.06, w: 0.54, h: 0.88, aussen: true },
  shafter: { x: -1.4, z: -0.155, y: 0.06, w: 0.48, h: 0.95, aussen: true },
  tanner: { x: -1.23, z: -0.16, y: 0.12, w: 0.48, h: 0.94, aussen: true },
  smith: { x: -0.795, z: -0.018, y: 0.2, w: 0.5, h: 0.94, aussen: true },
  armourer: { x: -0.2, z: 0.39, y: 0.16, w: 0.46, h: 0.98, aussen: true },
  weaver: { x: -1.27, z: 0.3, y: 0.12, w: 0.48, h: 0.94, aussen: true },
  winepress: { x: -0.74, z: -0.17, y: 0, w: 0.8, h: 1.12, aussen: true },
  kitchen: { x: -1.14, z: 0.007, y: 0, w: 0.58, h: 1.12, aussen: true },
  bower: { x: 0.08, z: 0.2, y: 0, w: 0.54, h: 1.06, aussen: true },
  armoury: { x: -1.07, z: -0.6, y: 0.05, w: 0.52, h: 1.0, aussen: true },
  bowyer: { x: -0.907, z: -0.078, y: 0.2, w: 0.435, h: 0.96, aussen: true },
  chandler: v => ({ x: v % 2 ? 0.153 : 0.82, z: -0.258, y: 0.2, w: 0.5, h: 0.96, aussen: true }),
  ratter: { x: -1.045, z: -0.17, y: 0.147, w: 0.46, h: 0.9, aussen: true },
  abbey: { x: -2.62, z: 2.43, y: 0.1, w: 0.72, h: 1.16, aussen: true },
};
const portalweg = ({ x, z, vor }) => [[x, vor], [x, z - 0.5]];
export const hatTuer = b => b?.t === 'house' || !!PORTALE[b?.t];
export const hatSchwingtuer = b => hatTuer(b) || !!TUEREN[b?.t];
export function portalMass(t, v = 0) { const d = PORTALE[t] || TUEREN[t]; return typeof d === 'function' ? d(v) : d; }
export function houseDoor(b) {
  if (PORTALE[b.t]) return PORTALE[b.t];
  const v = (b.v || 0) % 12, [x, z, y, w, h] = doors[v % 6][Math.min(2, b.lvl || 0)];
  return { x: v > 5 ? -x : x, y, z, w, h };
}
export const DRIN = {
  abbey: [[-2.62, 3.76], [-2.62, 2.15, 0.1]], // über den Vorhof ins Kirchenschiff
  kapellenzelt: [[-0.42, 1.7], [-0.42, 0.8, 0.06]], // links am Mast vorbei
  house: b => { const { x, z } = houseDoor(b); return tor(x, z, 0.7); },
  keep: [[0.15, 3.6], [0.9, 2.75]], 'orden:keep': [[0, 4.0], [0, 2.6]], inn: [[-0.42, 1.95], ...tor(-0.56, -0.21)],
  chapel: portalweg(PORTALE.chapel), church: portalweg(PORTALE.church), minster: portalweg(PORTALE.minster),
  woodcutter: tor(-0.86, 0.1), forester: tor(-0.68, 0.26), hunter: tor(-0.98, 0.09), fisher: [[-0.98, 0.72], [-0.98, 0.55, 0.06], [-0.98, 0.43, 0.15], [-0.98, 0.31, 0.24], [-0.98, 0.18, 0.32], [-0.98, -0.69, 0.32]], pitchery: [[-0.80, -0.40], [-0.92, -1.37]], /* am Dreibein des Kessels vorbei */ oxpost: [[-0.5, 0.78], [-0.5, 0]],
  orchard: tor(-2.04, -1.37), cabbage: tor(-1.22, -0.93), dairy: tor(-2.28, -0.99), piggery: tor(-0.68, -0.89), hopyard: tor(-1.92, -1.66), vineyard: tor(-2.08, -1.16), wheat: [[-3.4, -1.0], [-3.3, -2.7]], bees: tor(-1.8, -0.74), sheep: [[1.6, -1.55], [1.86, -2.5]],
  mill: stufe(0, 1.25, 0.15), bakery: tor(-0.34, -0.11), brewery: tor(-0.36, -0.25), shafter: tor(-1.4, -0.16), tanner: [[-1.04, 0.05, 0.12], [-1.23, 0.02, 0.12], [-1.23, -0.66, 0.12]], smith: stufe(-0.8, -0.02, 0.17), armourer: stufe(-0.2, 0.39, 0.12), weaver: stufe(-1.27, 0.3, 0.12), /* beim Gerber liegt die Grube vor der Tür, er kommt von der Seite auf die Stufe */ winepress: tor(-0.74, -0.17), kitchen: tor(-1.14, 0.01), bower: tor(0.08, 0.2), armoury: tor(-1.07, -0.6),
  bowyer: tor(-0.91, -0.08), chandler: b => tor(b.v % 2 ? 0.15 : 0.82, -0.26), /* unter dem niedrigen Vordach dieser beiden hebt ihn die Stufe nicht an, sonst stieße er mit dem Kopf an */
  healer: stufe(-1.06, -0.18, 0.2), bath: stufe(-1.06, -0.17, 0.12), guardhouse: tor(-0.3, 0.12), court: tor(-0.52, -0.4), guild: tor(0.25, -0.07), firewatch: tor(0.25, 0.08), nightman: stufe(-0.4, -0.29, 0.14), ratter: stufe(-1.04, -0.17, 0.12),
};
// Arbeit unter Dach, wenn auf dem Acker Schnee liegt: dreschen, flicken, Holz machen. [x, z, Blick, Bewegung, Höhe, Name des Platzes im Regiebuch: Dann geht es auf dessen Wegen dorthin]. Fehlt ein Bau, gelten seine Plätze aus js/data/spots
const N = Math.PI, W = -Math.PI / 2;
export const SCHEUNE = {
  wheat: [[-3.55, -1.5, N, 'hammer', 0.125, 'dresch'], [-2.72, -1.02, W, 'sweep', 0, 'gabel']], // einer drischt auf der Tenne, einer gabelt davor das Stroh
};
