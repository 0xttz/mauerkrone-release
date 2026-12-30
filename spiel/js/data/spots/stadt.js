// Arbeitsplaetze Paket D (Stadt): [x, z, Blickrichtung, Bewegung, Hoehe?] relativ zur Gebaeudemitte bei Drehung 0.
// Die Plaetze gelten fuer alle Varianten und Ausbaustufen eines Typs und sind darin ueberall frei.
// Pranger, Kaefig und Kerker stellen genau work[0] aus.
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2; // Blick nach -z, +z, +x, -x
// weg: Zwischenpunkte [x, z, Höhe] wie im Regiebuch, rückwärts für den Rückweg.
// Zahlen = work, idle0 = erster Ruheplatz, tor = Betretpunkt, drin = vor der Haustür.
// Neben der Messe und zwischen Stufen und Torpfeiler hindurch.
const PFEILER = [[0.62, 3.93], [0.73, 3.70], [0.92, 3.48]];
export const ZUBER = [[-1.30, 1.86], [-1.89, 1.56], [-1.89, 0.68], [-1.53, 0.25]];
// Freitreppe am Gericht, acht Stufen und das Podest (models/stadt.js, gericht).
const TREPPE = [[0.8, 2.73], [0.8, 2.43], ...Array.from({ length: 8 }, (_, i) =>
  [0.8, 2.34 - 1.16 * (i + 0.43) / 8, 1.39 * (i + 1) / 9]), [0.8, 1.11, 1.38]];
const TISCH = [[0.03, 1.48], [-0.06, 1.28]], ARKADE = [[-0.52, 1.17], [-0.52, 0.65, 0.12]];
const AUFSTIEG = [[0.03, 1.48], [0.06, 2.7], ...TREPPE];
export const SPOTS = {
  // Wohnen
  house: { door: [0.5, 2.5], work: [], idle: [[0.05, 1.7, S, 'idle']] },
  // Glaube: Nummer 0 haelt die Messe vor dem Portal
  chapel: { door: [-0.5, 3], work: [[0.2, 1.94, -0.65, 'bless']], idle: [[0.53, 1.65, -0.5, 'pray']],
    weg: { 'tor>0': [[-0.4, 2.02]], 'tor>idle0': [[-0.37, 1.94]], 'drin>0': [[-0.37, 1.96]], 'drin>idle0': [[-0.37, 1.96]] } },
  kapellenzelt: { door: [0, 3], work: [[-0.5, 1.75, S, 'bless']], idle: [[0.55, 1.95, -0.5, 'pray']], weg: {} }, // unter dem offenen Vordach
  church: { door: [0.5, 4.5], work: [[0.48, 3.47, -0.6, 'bless', 0.067], [0.98, 3.3, -0.3, 'pray']], idle: [[-0.98, 3.3, 0.3, 'pray']],
    weg: { 'tor>1': PFEILER, 'drin>1': PFEILER, '0>1': [[0.32, 3.52, 0.07], PFEILER[1]] } },
  minster: { door: [0.5, 7], work: [[0.68, 6.17, -0.5, 'bless', 0.16], [1.42, 6.26, S, 'pray', 0.16], [-1.42, 6.26, S, 'pray', 0.16], [2.2, 6.22, -0.3, 'pray', 0.16]], idle: [[-2.2, 6.22, 0.3, 'talk', 0.16]],
    weg: { '0>tor': [[0.16, 6.62, 0.08]], 'tor>1': [[1.2, 6.62, 0.08]], 'tor>3': [[1.95, 6.66, 0.08]], 'drin>3': [[0.34, 6.49, 0.08], [1.95, 6.56, 0.08]],
      '0>1': [[0.28, 6.56, 0.08]], '0>2': [[-0.28, 6.56, 0.08]], '0>3': [[0.28, 6.56, 0.08], [1.95, 6.56, 0.08]],
      '1>2': [[0, 6.6]], '2>3': [[0, 6.6], [1.95, 6.56, 0.08]], '1>3': [[1.82, 6.48, 0.08]] } },
  shrine: { door: [0, 1], work: [], idle: [] },
  // Dienste
  well: { door: [0.5, 1.5], work: [[0.42, 0.66, E, 'pour', 0.06]], idle: [[0.22, 1.04, S, 'idle', 0.06]] },
  firewatch: { door: [0, 2], work: [[0.42, 0.56, E, 'pour'], [-0.42, 0.8, S, 'sweep'], [0.02, 0.72, S, 'idle']], idle: [[0.42, 0.6, S, 'idle'], [-0.43, 0.97, 0.5, 'talk'], [0.02, 0.72, S, 'idle']] },
  healer: { door: [0.5, 2.5], work: [[0.5, 0.85, S, 'stir'], [1.18, 0.84, S, 'stir'], [0.6, -0.68, E, 'pluck'], [-0.42, 1.12, W, 'pluck']], idle: [[-0.30, 0.50, S, 'idle']],
    weg: { 'tor>0': [[0.02, 1.5], [0.16, 0.92]] } },
  bath: { door: [0.5, 2.5], work: [[0.02, 0.95, E, 'pour'], [-0.55, 1.1, W, 'stir']], idle: [[-0.25, 1.62, S, 'idle']],
    weg: { 'tor>0': [[-0.18, 1.79]], '0>drin': [[-0.25, 1.55], ...ZUBER], '1>drin': [[-0.53, 1.64], ...ZUBER], 'tor>drin': ZUBER, 'idle0>drin': ZUBER } },
  nightman: { door: [0, 2], work: [[0.3, 1.0, E, 'dig']], idle: [[-0.4, 1.2, S, 'idle']] },
  ratter: { door: [0, 2], work: [[-0.1, 1.0, S, 'talk']], idle: [[-0.7, 1.1, 0.3, 'idle']], herd: [0.1, 0.3, 1.2, 0.95] },
  // Ordnung und Strafe
  guardhouse: { door: [0.5, 2.5], work: [[0.1, 1.5, S, 'idle'], [-0.55, 1.5, S, 'idle']], idle: [[0.1, 1.5, S, 'idle'], [-0.55, 1.5, S, 'talk']] },
  court: { door: [0, 3], work: [[0.8, 0.95, S, 'talk', 1.39], [-0.58, 1.38, S, 'griff']], idle: [[-0.12, 1.14, S, 'idle']],
    weg: { 'tor>0': TREPPE, 'tor>1': TISCH, '1>0': [TISCH[1], ...AUFSTIEG], 'idle0>0': AUFSTIEG,
      'drin>0': [...ARKADE.slice().reverse(), TISCH[1], ...AUFSTIEG], '1>drin': ARKADE, 'tor>drin': [...TISCH, ...ARKADE],
      'tor>idle0': [TISCH[0]], 'idle0>drin': ARKADE } },
  stocks: { door: [0.5, 1.5], work: [[0, -0.15, S, 'pilloried', 0.22]], idle: [] },
  cage: { door: [0.5, 1.5], work: [[0, 0.11, S, 'pilloried', 0.25]], idle: [] },
  dungeon: { door: [0, 2], work: [[-0.65, 0.45, S, 'sit', 0.13], [0.65, 0.45, S, 'sit', 0.13], [-0.9, -0.62, W, 'sit', 0.13], [0.9, -0.62, E, 'sit', 0.13]], idle: [[0.1, 1.38, S, 'idle']] },
  // Zunft und Zierrat
  guild: { door: [0, 3], work: [[-1.35, 1.99, N, 'griff'], [0.3, 1.5, S, 'talk']], idle: [[-0.45, 1.75, S, 'idle']],
    weg: { '0>drin': [[-0.1, 1.65], [0.25, 1.22]], 'idle0>drin': [[0.15, 1.55], [0.25, 1.22]], '0>1': [[-0.45, 1.76]] } },
  garden: { door: [0, 2], work: [], idle: [] },
  maypole: { door: [0.5, 1.5], work: [], idle: [] },
  pond: { door: [0.5, 2.5], work: [], idle: [], herd: [-0.65, -0.6, 0.5, 0.55] },
  fountain: { door: [0, 2], work: [], idle: [] },
  statue: { door: [0.5, 1.5], work: [], idle: [] },
  bannerpole: { door: [0, 1], work: [], idle: [] },
};
