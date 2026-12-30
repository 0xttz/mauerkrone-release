// Arbeitsplaetze Paket B (Werkstaetten, Hof, Militaer): [x, z, Blickrichtung, Bewegung, Hoehe?] relativ zur Gebaeudemitte bei Drehung 0.
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // Blick nach -z, +z, +x, -x
// Die drei Tritte liegen zwischen den Zuschauerbänken und der Bretterkante.
const BUEHNE = [[0.5, 0.21], [0.5, 0.085, 0.153], [0.5, -0.08, 0.307], [0.5, -0.245, 0.46], [0.5, -0.44, 0.5]];
const LINKS = [...BUEHNE, [-0.3, -0.47, 0.5]];
const STALLTOR = [[0, 2.04]];
const KOPPEL = [[0.5, 2.87], [0.62, 1.86], [-0.46, -0.07]];
const ANRICHTE = [[-0.44, 0.57]];
export const SPOTS = {
  smith: { door: [0.5, 2.5], work: [[1.1, -0.58, N, 'stir', 0.05], [0.05, 0.16, S, 'hammer', 0.05], [1.2, 0.64, 0.75, 'stir', 0.05]], idle: [[0.96, 1.20, 0.1, 'idle']] },
  armourer: { door: [0.5, 2.5], work: [[0.85, -1.0, N, 'hammer', 0.05], [1.32, 0.34, S, 'saw'], [0.12, 1.22, W, 'hammer']], idle: [[0.86, -0.90, S, 'idle', 0.05]] },
  bowyer: { door: [0.5, 2.5], work: [[0.02, 0.8, N, 'saw'], [-0.22, 1.3, W, 'hammer'], [1.42, 1.55, N, 'shoot']], idle: [[0.45, 1.5, 0, 'idle']] },
  shafter: { door: [1.5, 2.5], work: [[0.85, -0.02, N, 'stir', 0.06], [-0.27, 0.62, -1.27, 'sew', 0.03], [1.38, 1.5, W, 'hammer']], idle: [[0.12, 0.12, 0, 'idle']] },
  tanner: { door: [0.5, 2.5], work: [[0.95, -0.14, N, 'stir'], [-0.03, 0.8, W, 'stir'], [0.22, 1.6, W, 'saw']], idle: [[0.46, -0.02, 0.2, 'idle']] },
  weaver: { door: [0.5, 2.5], work: [[0.32, 0.12, E, 'sew'], [0.72, 1.42, E, 'sew'], [-0.55, 1.82, N, 'pluck']], idle: [[0.92, 0.80, 0.2, 'idle']] },
  chandler: { door: [0.5, 2.5], work: [[-0.72, -0.62, -2.4, 'stir'], [-0.33, 0.88, W, 'stir'], [0.46, 0.92, E, 'pluck']], idle: [[0.50, 0.40, 0, 'idle']] },
  winepress: { door: [0.5, 2.5], work: [[-1.12, 0.98, S, 'dance', 0.2], [0.72, 1.5, N, 'stir'], [1.06, 1.62, 2.3, 'pour']], idle: [[-0.25, 1.1, 0.3, 'idle']] },
  bees: { door: [0, 3], work: [[1.12, -1.5, N, 'pluck'], [1.5, 0.05, E, 'pluck'], [-1.15, 0.5, N, 'stir']], idle: [[-0.2, 1.4, 0, 'idle']] },
  sheep: { door: [0, 4], work: [[1.1, -1.75, N, 'shear'], [-1.9, -1.2, N, 'sweep']], idle: [[0.2, -1.6, 0, 'idle']], herd: [-2.3, -0.35, 1.9, 2.1] },
  vineyard: { door: [-0.5, 4], work: [[-1.25, 2.2, -2.2, 'stir'], [-2.7, 2.3, N, 'pour'], [-1.15, 1.7, W, 'stir']], idle: [[-1.0, 0.9, 0.3, 'idle']], field: [-0.35, -3.1, 3.65, 3.1] },
  kitchen: { door: [0, 3], work: [[-0.76, 1.245, N, 'kurbeln'], [0.62, 0.52, N, 'knead'], [-0.46, 1.89, W, 'ernten']], idle: [[0.7, 1.7, 0, 'idle']], antrieb: 'kurbeln',
    weg: { 'tor>drin': ANRICHTE, 'idle0>drin': ANRICHTE, '0>drin': ANRICHTE, '2>drin': ANRICHTE, '0>1': [[-0.34, 1.05]] } },
  bower: { door: [0.5, 2.5], work: [[-0.86, 1.24, E, 'sew', 0.05], [0.5, 0.98, S, 'talk', 0.05], [-0.6, 0.72, W, 'griff', 0.05]], idle: [[0.8, 0.9, 0.2, 'idle', 0.05]] },
  stage: { door: [0.5, 2.5], work: [[-0.5, -0.76, S, 'juggle', 0.5], [0.5, -0.87, S, 'lute', 0.5]], idle: [[0.5, 0.9, N, 'idle']],
    weg: { 'tor>0': LINKS, 'tor>1': BUEHNE, 'idle0>0': LINKS, 'idle0>1': BUEHNE, 'drin>0': LINKS, 'drin>1': BUEHNE } },
  tithe: { door: [0, 3], work: [[1.40, 2.09, E, 'griff'], [0.17, 1.36, W, 'griff'], [0.06, 0.92, N, 'sweep']], idle: [[0.7, 2.2, 0, 'idle']], weg: { '0>2': [[0.29, 1.56]] } },
  tourney: { door: [0.5, 4], work: [[-2.4, 2.0, 1.2, 'sweep'], [3.81, 2.02, E, 'griff'], [1.2, 1.9, N, 'sweep']], idle: [[0.2, 2.5, 0.3, 'idle'], [1.01, 2.5, -0.3, 'idle']], antrieb: 'griff' },
  armoury: { door: [0.5, 2.5], work: [], idle: [[0.5, 1.7, 0, 'idle']] },
  barracks: { door: [0.5, 3.5], work: [], idle: [[0.5, 2.0, 0, 'idle']] },
  merc: { door: [0, 3], work: [], idle: [[0.2, 1.7, 0, 'idle']] },
  siegeyard: { door: [1, 3], work: [], idle: [[1.3, 1.95, 0, 'idle']] },
  speicherkran: { door: [0, 4], work: [[0.815, 2.44, E, 'seilziehen', 0.07], [-0.4, 2.3, N, 'sweep', 0.07]], idle: [[-0.3, 2.95, 0.4, 'talk', 0.07]], antrieb: 'seilziehen' },
  gestuet: { door: [0.5, 4], work: [[-2.6, -0.06, N, 'sweep'], [2.96, -1.2, E, 'tauchen'], [-1.6, -0.07, S, 'tauchen'], [0.74, -2.05, N, 'griff']], idle: [[-0.74, -0.08, 0, 'idle'], [1.32, 0.04, 0, 'idle']], herd: [-3.2, 0.7, 3.1, 2.9],
    weg: { 'tor>0': KOPPEL, 'tor>2': KOPPEL, 'tor>3': [[0.5, 2.87], [0.97, 0.16]], 'tor>1': [[0.5, 2.87], [0.97, 0.16]], 'tor>idle0': KOPPEL, 'tor>idle1': [[0.5, 2.87]], '0>1': [[0.92, -0.09]], '0>idle1': [[-0.44, -0.07]] } },
  stable: { door: [0, 3], work: [[-0.5, -0.32, N, 'sweep'], [-1.71, 1.3, W, 'tauchen'], [1.67, 0.9, E, 'griff'], [1.62, -0.28, N, 'sweep']], idle: [[0.4, 1.4, 0, 'idle']], herd: [-1.5, 0.2, 1.5, 1.9],
    weg: { 'tor>1': STALLTOR, 'tor>2': STALLTOR, 'tor>3': STALLTOR, '0>3': [[0.18, 0.15], [1.48, 0.16]] } },
  abbey: { door: [0.5, 4.5], work: [[0.42, 2.12, S, 'bless', 0.05], [-0.68, 3.52, -2.04, 'pray']], idle: [[0.0, 3.4, 0, 'idle']],
    weg: { '0>drin': [[0.46, 2.66], [0.36, 3.98]], '1>drin': [[-0.72, 3.98]], '0>1': [[0.46, 2.66], [0.36, 3.45]] } }, // durch die Pforte am Bildstock vorbei
  siegetent: { door: [0, 2], work: [[-0.4, 0.44, S, 'saw'], [-0.42, -0.24, N, 'talk']], idle: [[0.36, 0.3, 0, 'idle']] },
  camp: { door: [0, 3], work: [], idle: [[0.0, 1.9, 0, 'idle']] },
  hamlet: { door: [0, 4], work: [], idle: [[1.0, 2.0, 0, 'idle']] },
};
