// Kachelarten und Vorkommen
export const TER = { GRASS: 0, MEADOW: 1, DRY: 2, SAND: 3, ROCK: 4, DEEP: 5, SHALLOW: 6, MARSH: 7, FOREST: 8, DIRT: 9 };
export const TER_NAME = ['Wiese', 'Fruchtbare Au', 'Trockene Wiese', 'Ufersand', 'Fels', 'Tiefes Wasser', 'Furt', 'Moor', 'Waldboden', 'Erde'];
export const DEP = { NONE: 0, STONE: 1, IRON: 2, PITCH: 3 };
export const TER_COST = [1, 1, 1, 1.15, 1.3, 99, 2.2, 1.7, 1.15, 0.92]; // Wegekosten
export const FERTILE = new Set([1]);     // Weizen und Hopfen brauchen fruchtbaren Boden (Mehrheit der Flaeche)
export const TREES = ['spruce', 'beech', 'birch', 'pine', 'oak', 'larch']; // Baumarten (Index = k)
export const KRONE = [[2.3, 1.6, 13], [3.2, 3.2, 10], [1.8, 2.4, 11], [2.8, 7.4, 11.5], [4.5, 2.5, 9.3], [1.9, 3, 12.4]]; // Krone einer ausgewachsenen Fichte, Buche …: Halbmesser, Unter- und Oberkante in Kacheln (gezeichnet in js/render/flora-laub.js und flora-nadel.js)
export const MAX_SLOPE = 1.15;           // Hoehenunterschied je Kachel, ab dem es unpassierbar ist
export const BUILD_SLOPE = 2.2;          // groesster Hoehenunterschied unter einem Gebaeude (wird eingeebnet)
