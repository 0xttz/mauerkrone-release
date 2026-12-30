// Auftritte der Hauptfiguren als Daten. js/szene/darsteller.js spielt sie ab: d.spiele('auftritt') oder d.spiele('ritter').
//
//   dauer      Sekunden. schleife: das Ende geht nahtlos in den Anfang über
//   hut        Ausgangshaltung, Felder von pose() aus figures/rig.js. Handziele hL, hR im Brustraum (Ruhelage, wandert mit dem Rumpf), mit viertem Wert 1 im Raum der Figur. +x ist ihre linke Seite, +z vorn
//   haltung    [Sekunde, Art, Abweichungen von der Hut]   Art: '' fließt durch, 'h' hält, 'x' prallt auf, 'w' zieht wuchtig durch (figures/bewegung.js)
//   tritte     { fL, fR: [[von, bis, { x, z, dreh, roll }, Hub]] }
//   griffe     [von, bis, Hand, woran, Weg hin, Weg zurück]   die Hand liegt am Ding und folgt ihm. woran = Name eines Dings, 'scheidenmund', 'brille', [x, y, z, 'figur'] im Raum der Figur oder [x, y, z] im Brustraum
//   dinge      [Sekunde, was, wohin, { in, runde }]   in = Sekunden für den Weg dorthin, runde = erst ab diesem Durchlauf einer Schleife. wohin: 'R', 'L', 'B', 'scheide', { at, r } im Raum der Figur oder null
//   bahn       { Ding: [[Sekunde, Art, [x, y, z], [neigung, drehung, rollen]], …] }   das Ding läuft auf dieser Bahn durch den Raum der Figur, die Hände folgen ihm (griffe). Ein Name ohne Ding ist nur ein Weg für die Hand
//   zug, kipp  [[Sekunde, 0 … 1], …]   wie weit das Schwert aus der Scheide ist, wie weit die Scheide zum Ziehen gekippt ist
//   blick      [Sekunde, wohin, Stärke, Tempo]   'kamera', ein Punkt im Raum der Figur [x, y, z, 'figur'] oder null
//   brille     [[Sekunde, 0 … 1], …]   0 = auf die Nase gerutscht, 1 = hochgeschoben
//   mienen     [Sekunde, { … }, Dauer]     atem [Sekunde, Tiefe]     klang [Sekunde, Name]   geht an d.klang, wenn die Regie das setzt
import { pose } from '../render/figures/rig.js';
import { schluessel, knoechel, KETTE } from '../render/figures/bewegung.js';

const sm = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6))); return t * t * (3 - 2 * t); };
const linie = L => t => { if (t <= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (t <= L[i][0]) return L[i - 1][1] + (L[i][1] - L[i - 1][1]) * sm(t, L[i - 1][0], L[i][0]); return L[L.length - 1][1]; };
// Bahn eines Dings: Ort und Drehung über der Zeit, weich durch alle Punkte. 'x' = setzt auf
const weg = L => { const T = L.map(q => q[0]), n = L.length, f = (j, k) => { const W = L.map(q => q[j]?.[k] || 0), s = T.slice(1).map((t, i) => (W[i + 1] - W[i]) / (t - T[i] || 1e-6)), a = new Array(n).fill(0), e = new Array(n).fill(0); for (let i = 1; i < n - 1; i++) { const p = s[i - 1], q = s[i]; a[i] = e[i] = L[i][1] === 'h' || p * q <= 0 ? 0 : 2 * p * q / (p + q); if (L[i][1] === 'x') { e[i] = 1.6 * p; a[i] = 0; } } return t => { if (t <= T[0]) return W[0]; if (t >= T[n - 1]) return W[n - 1]; let i = 1; while (t > T[i]) i++; const d = T[i] - T[i - 1], u = (t - T[i - 1]) / d, u2 = u * u, u3 = u2 * u; return W[i - 1] * (2 * u3 - 3 * u2 + 1) + W[i] * (3 * u2 - 2 * u3) + a[i - 1] * d * (u3 - 2 * u2 + u) + e[i] * d * (u3 - u2); }; }, F = [2, 3].map(j => [0, 1, 2].map(k => f(j, k))); return t => ({ at: F[0].map(g => g(t)), r: F[1].map(g => g(t)) }); };
// Daten → Bewegung mit f(p, u, t, d)
export function vorbereiten(A) {
  const hut = p => Object.assign(p, structuredClone(A.hut)), q = { ...A }; for (const k of ['zug', 'kipp', 'brille']) if (A[k]) q[k] = linie(A[k]); if (A.bahn) q.bahn = Object.fromEntries(Object.entries(A.bahn).map(([k, L]) => [k, weg(L)]));
  const T = {}; for (const f in A.tritte || {}) T[f] = A.tritte[f].map(([a, b, ...r]) => [a / A.dauer, b / A.dauer, ...r]);
  q.f = schluessel(hut, A.haltung.map(([t, art, d]) => [t / A.dauer, art, d]), { vor: Object.fromEntries(Object.entries(KETTE).map(([k, v]) => [k, v * 1.3 / A.dauer])), tritte: T, ende: A.ende }); q.ruhe ??= 0.8; return q;
}

// ---------- Stehen ----------
// Das Gewicht wandert unregelmäßig von einem Bein aufs andere (d.gewicht, -1 rechts … 1 links). Über dem Standbein steigt die Hüfte, die Schultern halten dagegen
function stand(p, w, o = {}) {
  const x = o.x ?? 0.054, li = Math.max(0, w), re = Math.max(0, -w); p.fL = knoechel(x, 0.020, 0.20, 0.10 * re * re); p.fR = knoechel(-x - 0.004, -0.018, -0.28, 0.12 * li * li); p.kL = [0.22, 0, 1]; p.kR = [-0.30, 0, 1];
  p.pel = [0.024 * w, -0.006, -0.002]; p.pelR = [0.01, 0.05 * w, 0.060 * w]; p.tor = [0.02, -0.06 * w, -0.090 * w]; p.bru = [0.01, 0, -0.01 * w]; p.head = [-0.02, 0, 0.030 * w]; p.aL = [0.03, 0.10 + 0.02 * li, 0.30, 0.24]; p.aR = [0.04, 0.10 + 0.02 * re, 0.30, 0.26]; p.cape = [0.08, 0, 0.06]; return p;
}
export const BEWEGUNG = {
  stehen: { dauer: 1, schleife: true, last: true, f: (p, u, t, d) => { stand(p, d ? d.gewicht : 0.6); if (d?.hat('R')?.name === 'schwert') p.aR = [0.12, 0.20, 0.30, 0.36]; } },
};

// ---------- 1. Ritter ----------
// Kopf gesenkt, die Linke am Schwert. Er atmet, hebt langsam den Kopf, sieht in die Kamera, greift ans Schwert und zieht
const haupt = stand(pose(), -0.75);
const RITTER = {
  rolle: 'ritter', dauer: 6.2, schleife: false, ruhe: 0.7, senk: 0.30,
  hut: { fL: haupt.fL, fR: haupt.fR, kL: haupt.kL, kR: haupt.kR, pel: haupt.pel, pelR: haupt.pelR, tor: [0.05, 0.05, 0.06], bru: [0.09, 0, 0], nek: [0.16, 0, 0], head: [0.44, 0.05, 0.02], hL: [0.150, 0.575, 0.075], eL: [0.75, -0.25, -0.75], hR: [-0.150, 0.432, 0.030], eR: [-0.55, -0.25, -0.80], cape: [0.08, 0, 0.06], tr: { r: [-2.35, -0.50, 0, 0], m: 1, gR: 0 } },
  haltung: [
    [1.15, 'h', {}],
    [2.10, '', { pel: [-0.004, -0.010, 0.000], pelR: [0.01, -0.03, -0.012], tor: [0.03, 0.03, 0.02], bru: [0.04, 0, 0], nek: [0.07, 0, 0], head: [0.20, 0.02, 0.01] }],
    [2.75, '', { pel: [0.012, -0.006, 0.002], pelR: [0.00, -0.02, 0.040], tor: [0.00, 0.03, -0.045], bru: [-0.02, 0, 0], nek: [0, 0, 0], head: [0, 0, 0], hR: [-0.158, 0.436, 0.040] }],
    [3.2, '', { pel: [0.004, -0.012, 0.002], pelR: [0.01, 0.06, 0.01], tor: [0.02, 0.12, 0.00], bru: [0.01, 0.06, 0], nek: [0, 0, 0], head: [0, 0, 0], hR: [-0.105, 0.545, 0.175], eR: [-0.85, -0.45, -0.20], cR: [0.02, 0.05] }],
    [3.65, 'h', { pel: [-0.010, -0.018, 0.004], pelR: [0.03, 0.14, -0.02], tor: [0.05, 0.22, 0.02], bru: [0.03, 0.12, 0], nek: [0, 0, 0], head: [0, 0, 0], hR: [0.060, 0.615, 0.150], eR: [-0.80, -0.35, 0.35], cR: [0.02, 0.16] }],
    [4.40, 'w', { pel: [-0.012, -0.012, 0.012], tor: [0.00, -0.10, 0.00], bru: [-0.02, -0.08, 0], nek: [0, 0, 0], head: [0, 0, 0], pelR: [0.01, -0.04, 0.00], hR: [-0.120, 0.775, 0.262], eR: [-0.90, -0.12, 0.05], cR: [0.08, 0.10], tr: { r: [-2.45, -0.45, 0, 0] } }],
    [4.65, '', { pel: [-0.012, -0.012, 0.016], tor: [0.00, -0.24, 0.00], bru: [-0.03, -0.12, 0], nek: [0, 0, 0], head: [0, 0, 0], pelR: [0.01, -0.06, 0.01], hR: [-0.195, 0.735, 0.225], eR: [-0.90, -0.30, -0.15], cR: [0.05, 0.10], tr: { r: [-3.55, 0.25, 0, 0] } }],
    [5.00, '', { pel: [-0.006, -0.020, 0.024], tor: [0.03, -0.24, 0.00], bru: [0.00, -0.10, 0], nek: [0, 0, 0], head: [0, 0, 0], pelR: [0.01, -0.06, 0.03], hR: [-0.198, 0.650, 0.195], eR: [-0.80, -0.50, -0.40], cR: [0.00, 0.06], hL: [0.192, 0.498, 0.076], eL: [0.74, -0.28, -0.62], tr: { r: [-5.30, 0.12, 0, 0] } }],
    [5.55, 'h', { pel: [0.000, -0.022, 0.026], tor: [0.04, -0.22, 0.00], bru: [0.01, -0.08, 0], nek: [0, 0, 0], head: [0, 0, 0], pelR: [0.01, -0.05, 0.04], hR: [-0.214, 0.588, 0.132], eR: [-0.80, -0.58, -0.45], cR: [0, 0.02], hL: [0.204, 0.464, 0.072], eL: [0.74, -0.28, -0.62], tr: { r: [-5.90, -0.30, 0.04, 0] } }],
  ],
  ende: { pel: [0.000, -0.022, 0.026], tor: [0.04, -0.22, 0.00], bru: [0.01, -0.08, 0], nek: [0, 0, 0], head: [0, 0, 0], pelR: [0.01, -0.05, 0.04], hR: [-0.214, 0.584, 0.130], eR: [-0.80, -0.58, -0.45], cR: [0, 0.02], hL: [0.202, 0.460, 0.068], eL: [0.74, -0.28, -0.62], tr: { r: [-5.92, -0.30, 0.04, 0] } },
  tritte: { fL: [[3.12, 3.62, { x: 0.092, z: -0.028, dreh: 0.52, roll: 0 }, 0.020]], fR: [[4.42, 4.98, { x: -0.078, z: 0.078, dreh: -0.30, roll: 0 }, 0.026]] },
  griffe: [[-1, 4.75, 'L', 'scheidenmund', 0.01, 0.35], [3.25, 4.60, 'R', 'schwert', 0.38, 0.22]],
  zug: [[0, 0], [3.70, 0], [4.40, 1]], kipp: [[0, 0.10], [1.30, 0.10], [2.30, 0.34], [3.20, 0.26], [3.75, 1], [4.60, 1], [5.30, 0.05]],
  dinge: [[0, 'schwert', 'scheide', { in: 0 }], [4.36, 'schwert', 'R', { in: 0.26 }]],
  blick: [[0, null], [1.45, 'kamera', 1, 0.42], [3.1, 'kamera', 1, 0.9]],
  mienen: [[0, { lid: 0.42, sorge: 0.10 }, 0.01], [1.30, { lid: 0.12, zorn: 0.12 }, 0.7], [2.5, { zorn: 0.42, schmal: 0.12, laecheln: 0.30 }, 0.7], [5.0, { zorn: 0.32, schmal: 0.12, laecheln: 0.40 }, 0.6]],
  atem: [[0, 1.7], [2.8, 1.0], [3.7, 0.6]], klang: [[3.65, 'griff'], [3.82, 'schwert-ziehen']],
};

// ---------- 2. Maurer ----------
// Steht vor der Mauer, der Steinhaufen liegt zu seiner Rechten. Hebt einen Stein, setzt ihn, rückt ihn zurecht, klopft zweimal, prüft mit einem Blick, greift nach dem nächsten. In der Schleife liegt der letzte Stein (stein3) noch, bis der neue über ihm schwebt, so verschwindet nie einer von der Mauer
const HAUFEN = [-0.330, 0.352, 0.130]; // Mitte des Steins, der als nächster drankommt
const W0 = 0.470, ST = W0 + 0.049, ZW = 0.272, RUHT = [-0.176, W0 + 0.015, 0.128], LIEGT = [0, -1.772, -1.571]; // Oberkante der Mauer, Mitte des gesetzten Steins, Mitte der Mauer, Griff des liegenden Hammers: Der Kopf ruht flach auf der Krone, der Stiel zeigt zu ihm
const BUECK = { pel: [-0.044, -0.060, 0.004], pelR: [0.20, -0.44, -0.05], tor: [0.28, -0.46, -0.05], bru: [0.10, -0.12, 0], head: [-0.05, -0.10, 0.02], hL: [0.090, 0.520, 0.215], hR: [-0.110, 0.510, 0.215], eL: [0.85, -0.45, -0.40], eR: [-0.85, -0.45, -0.40], cL: [0, 0.12], cR: [0, 0.10] };
const UEBER = { pel: [0.000, -0.026, 0.020], pelR: [0.12, 0, 0], tor: [0.20, 0, 0], bru: [0.10, 0, 0], head: [0.20, 0, 0], hL: [0.095, 0.560, 0.200], hR: [-0.095, 0.560, 0.200], eL: [0.85, -0.45, -0.35], eR: [-0.85, -0.45, -0.35], cL: [0, 0.06], cR: [0, 0.06] };
const MAURER = {
  rolle: 'maurer', dauer: 5.0, schleife: true, ruhe: 0.5, kulisse: 'maurer',
  hut: { fL: knoechel(0.085, 0.050, 0.16), fR: knoechel(-0.105, -0.020, -0.42), kL: [0.30, 0, 1], kR: [-0.45, 0, 1], nek: [0, 0, 0], cape: [0.05, 0, 0.03], skirt: 0.92, tr: { r: [1.2, 0.2, 0, 0], gR: 0 }, wL: null, ...BUECK },
  haltung: [
    [0.20, 'h', {}],
    [0.60, '', { pel: [-0.030, -0.034, 0.000], pelR: [0.10, -0.26, -0.03], tor: [0.12, -0.24, 0], bru: [-0.02, -0.06, 0], head: [0.10, -0.05, 0] }],
    [1.02, '', { ...UEBER, pel: [0.000, -0.012, 0.004], pelR: [0.02, 0, 0], tor: [0.06, 0, 0], bru: [0.00, 0, 0] }],
    [1.34, 'x', { ...UEBER }],
    [1.62, '', { ...UEBER, pel: [0.006, -0.030, 0.028], tor: [0.24, 0.05, 0.02], bru: [0.12, 0.03, 0] }],
    [1.90, '', { ...UEBER, pel: [-0.004, -0.028, 0.024], tor: [0.23, -0.03, -0.01], bru: [0.11, -0.02, 0] }],
    [2.32, 'h', { ...UEBER, tor: [0.20, -0.10, -0.03], hR: [-0.155, 0.558, 0.170], eR: [-0.85, -0.45, -0.35], tr: { r: [0.98, -0.05, 0, 0] } }],
    [2.62, '', { ...UEBER, pel: [-0.004, -0.018, 0.012], tor: [0.12, -0.20, 0], bru: [0.03, -0.06, 0], head: [0.22, 0.14, 0], hR: [-0.150, 0.770, 0.185], eR: [-0.90, -0.30, -0.30], cR: [0.10, 0], tr: { r: [0.35, 0.20, 0.10, 0] } }],
    [2.76, 'x', { ...UEBER, tor: [0.20, -0.05, 0], hR: [-0.085, 0.665, 0.215], eR: [-0.90, -0.30, -0.30], tr: { r: [1.52, 0.42, 0, 0] } }],
    [2.98, '', { ...UEBER, pel: [-0.004, -0.018, 0.012], tor: [0.14, -0.17, 0], bru: [0.05, -0.05, 0], head: [0.22, 0.12, 0], hR: [-0.135, 0.745, 0.190], eR: [-0.90, -0.30, -0.30], cR: [0.08, 0], tr: { r: [0.55, 0.24, 0.08, 0] } }],
    [3.12, 'x', { ...UEBER, tor: [0.21, -0.05, 0], hR: [-0.070, 0.665, 0.220], eR: [-0.90, -0.30, -0.30], tr: { r: [1.52, 0.46, 0, 0] } }],
    [3.28, '', { ...UEBER, tor: [0.20, -0.08, -0.01], hR: [-0.130, 0.640, 0.200], eR: [-0.88, -0.38, -0.32], tr: { r: [0.72, 0.18, 0.04, 0] } }],
    [3.50, '', { ...UEBER, tor: [0.23, -0.10, -0.03], hR: [-0.165, 0.560, 0.170], eR: [-0.85, -0.45, -0.35], tr: { r: [0.98, -0.05, 0, 0] } }],
    [3.72, 'h', { ...UEBER, pel: [0.016, -0.036, 0.020], pelR: [0.12, 0.02, 0.02], tor: [0.22, 0.05, 0.10], bru: [0.09, 0, 0.03], head: [0.04, -0.02, 0.12], hR: [-0.130, 0.560, 0.200], hL: [0.115, 0.565, 0.205] }],
    [4.12, 'h', { ...UEBER, pel: [0.004, -0.014, 0.004], pelR: [0.03, 0, 0], tor: [0.04, 0.02, 0.02], bru: [-0.02, 0, 0], head: [-0.06, 0, 0.03], hR: [-0.150, 0.560, 0.205], hL: [0.140, 0.560, 0.205] }],
  ],
  griffe: [[-1, 2.02, 'R', 'stein', 0.01, 0.22], [-1, 2.55, 'L', 'stein', 0.01, 0.35], [2.02, 2.50, 'R', [...RUHT, 'figur'], 0.28, 0.16], [3.20, 3.72, 'R', [...RUHT, 'figur'], 0.30, 0.18], [4.32, 5.7, 'R', 'stein2', 0.46, 0.01], [4.36, 5.7, 'L', 'stein2', 0.46, 0.01]],
  bahn: {
    stein: [[0, '', HAUFEN, [0.03, -0.72, 0.02]], [0.20, 'h', HAUFEN, [0.03, -0.72, 0.02]], [0.60, '', [-0.215, 0.572, 0.215], [0.12, -0.46, 0.05]], [1.02, '', [-0.020, ST + 0.082, ZW - 0.012], [0.08, -0.08, 0.03]], [1.34, 'x', [0.008, ST, ZW], [0, 0.07, 0]], [1.62, 'h', [0.014, ST, ZW + 0.008], [0, -0.05, 0]], [1.90, 'h', [0, ST, ZW], [0, 0, 0]]],
    stein2: [[0, '', HAUFEN, [0.03, -0.72, 0.02]]],
  },
  dinge: [[0, 'stein', {}, { in: 0 }], [0, 'stein2', null], [0, 'stein3', { at: [0, ST, ZW], r: [0, 0, 0] }, { in: 0, runde: 1 }], [0, 'hammer', { at: RUHT, r: LIEGT }, { in: 0 }], [0.5, 'stein2', {}, { in: 0 }], [1.20, 'stein3', null], [2.30, 'hammer', 'R', { in: 0.24 }], [3.36, 'hammer', { at: RUHT, r: LIEGT }, { in: 0.22 }]],
  blick: [[0, [-0.33, 0.37, 0.13, 'figur'], 0.9, 1.2], [0.62, [0, ST, ZW, 'figur'], 0.9, 1.1], [2.02, [-0.20, 0.48, 0.26, 'figur'], 0.7, 1.4], [2.40, [0, ST + 0.05, ZW, 'figur'], 0.95, 1.3], [3.46, [0.10, ST + 0.04, ZW, 'figur'], 1, 1.3], [3.72, 'kamera', 1, 1.25], [4.34, [-0.33, 0.37, 0.13, 'figur'], 0.9, 1.2]],
  mienen: [[0, { pressen: 0.35, zorn: 0.12 }, 0.2], [1.36, { pressen: 0.10, schmal: 0.10 }, 0.25], [2.60, { schmal: 0.22 }, 0.12], [3.45, { schmal: 0.35, zorn: 0.10 }, 0.2], [3.74, { laecheln: 0.85, lachen: 0.44, schmal: 0.62, lid: 0.10, hoch: 0.10 }, 0.30], [4.50, { laecheln: 0.35 }, 0.45]],
  atem: [[0, 0.7], [1.4, 1.1]], klang: [[1.34, 'stein-setzen'], [2.76, 'stein-klopfen'], [3.12, 'stein-klopfen']],
};

// ---------- 3. Baumeister ----------
// Über den Riss auf dem Zeichentisch gebeugt. Schiebt die Brille hoch, blickt auf, hebt die Hand und lässt sie als Zeichen fallen
const T0 = 0.478, LEHN = { pel: [0.010, -0.018, -0.022], pelR: [0.19, 0.04, 0.02], tor: [0.18, -0.06, 0.02], bru: [0.08, 0, 0], nek: [0.02, 0, 0], head: [0.10, 0.03, 0.02] }, AUF = { pel: [0.016, -0.006, 0.000], pelR: [0.02, 0.03, 0.03], tor: [0.00, 0.03, -0.05], bru: [-0.03, 0, 0], nek: [0, 0, 0], head: [-0.05, 0, 0] };
const BAUMEISTER = {
  rolle: 'baumeister', dauer: 5.4, schleife: false, ruhe: 0.8, kulisse: 'baumeister',
  hut: { fL: knoechel(0.062, 0.030, 0.18), fR: knoechel(-0.060, -0.045, -0.24), kL: [0.22, 0, 1], kR: [-0.28, 0, 1], ...LEHN, hL: [0.150, 0.520, 0.150], eL: [0.80, -0.20, -0.60], hR: [-0.060, 0.520, 0.210], eR: [-0.85, -0.25, -0.45], cape: [0.05, 0, 0.03], skirt: 0.92, robe: 0.6, wL: [0, 0, 0], wR: [0, 0, 0] },
  haltung: [
    [0.90, '', { hR: [-0.015, 0.515, 0.225] }],
    [1.20, '', { hR: [-0.080, 0.640, 0.230], eR: [-0.75, -0.65, 0.05], head: [0.10, 0, 0] }],
    [1.60, 'h', { pelR: [0.17, 0.04, 0.02], tor: [0.15, -0.04, 0.02], bru: [0.07, 0, 0], hR: [-0.055, 0.835, 0.110], eR: [-0.60, -0.78, 0.30], wR: [0.05, 0.12, 0.25], head: [0.05, 0, 0] }],
    [1.92, '', { pelR: [0.14, 0.04, 0.02], tor: [0.11, -0.03, 0.01], bru: [0.04, 0, 0], hR: [-0.070, 0.815, 0.140], eR: [-0.62, -0.76, 0.25], wR: [0.05, 0.05, 0.2], head: [0.02, 0, 0] }],
    [2.45, '', { ...AUF, hR: [-0.150, 0.640, 0.170], eR: [-0.70, -0.65, -0.20], hL: [0.150, 0.500, 0.110], eL: [0.45, -0.25, -0.85] }],
    [3.10, 'h', { ...AUF, pel: [0.018, 0.000, 0.002], bru: [-0.06, 0, 0], tor: [-0.01, 0.02, -0.07], hR: [-0.165, 1.020, 0.075], eR: [-0.90, -0.10, 0.20], cR: [0.22, 0], wR: [0, 0, 0.3], hL: [0.146, 0.452, 0.050], eL: [0.35, -0.20, -0.90] }],
    [3.62, 'h', { ...AUF, pel: [0.018, 0.000, 0.002], bru: [-0.07, 0, 0], tor: [-0.02, 0.02, -0.07], hR: [-0.165, 1.030, 0.070], eR: [-0.90, -0.10, 0.20], cR: [0.24, 0], wR: [0, 0, 0.3], hL: [0.146, 0.450, 0.048], eL: [0.35, -0.20, -0.90] }],
    [3.86, '', { ...AUF, pel: [0.012, -0.010, 0.008], bru: [0.01, -0.02, 0], tor: [0.04, -0.03, -0.03], hR: [-0.175, 0.680, 0.250], eR: [-0.85, -0.40, -0.25], cR: [0.02, 0.06], wR: [0, 0, 0.05], hL: [0.150, 0.455, 0.055], eL: [0.35, -0.20, -0.90] }],
    [4.04, 'h', { ...AUF, pel: [0.012, -0.013, 0.010], bru: [0.03, -0.02, 0], tor: [0.05, -0.04, -0.02], hR: [-0.176, 0.610, 0.236], eR: [-0.85, -0.42, -0.28], cR: [0, 0.05], wR: [0, 0, 0], hL: [0.150, 0.455, 0.055], eL: [0.35, -0.20, -0.90] }],
    [4.50, '', { ...AUF, hR: [-0.155, 0.480, 0.085], eR: [-0.40, -0.25, -0.88], hL: [0.146, 0.446, 0.042], eL: [0.35, -0.20, -0.90] }],
  ],
  ende: { ...AUF, hR: [-0.148, 0.444, 0.045], eR: [-0.35, -0.20, -0.90], hL: [0.146, 0.444, 0.040], eL: [0.35, -0.20, -0.90] },
  griffe: [[-1, 2.10, 'L', [0.170, T0 + 0.034, 0.235, 'figur'], 0.01, 0.45], [-1, 1.30, 'R', 'finger', 0.01, 0.30], [1.18, 2.02, 'R', 'brille', 0.36, 0.26]],
  bahn: { finger: [[0, '', [-0.085, T0 + 0.040, 0.225]], [0.35, 'h', [-0.085, T0 + 0.037, 0.228]], [0.95, 'h', [0.010, T0 + 0.037, 0.262]], [1.30, '', [-0.010, T0 + 0.080, 0.240]]] },
  brille: [[0, 0], [1.56, 0], [1.80, 1]],
  blick: [[0, [-0.02, T0, 0.40, 'figur'], 0.62, 1], [0.9, [0.05, T0, 0.42, 'figur'], 0.62, 1], [1.28, [0.02, 0.62, 0.75, 'figur'], 0.70, 0.9], [1.95, [0.35, 1.55, 3.2, 'figur'], 1, 0.75], [4.7, [0.10, 1.05, 3.0, 'figur'], 1, 0.6]],
  mienen: [[0, { zorn: 0.06, schmal: 0.14, laecheln: 0.55 }, 0.2], [1.25, { schmal: 0.10, laecheln: 0.30, pressen: 0.12 }, 0.4], [1.95, { hoch: 0.22, laecheln: 0.22, pressen: 0.15 }, 0.5], [3.0, { zorn: 0.14, schmal: 0.12, pressen: 0.34 }, 0.35], [4.05, { laecheln: 0.60, hoch: 0.08, schmal: 0.10, pressen: 0.10 }, 0.5]],
  atem: [[0, 0.8], [2.6, 0.9], [3.9, 0.8]], klang: [[3.88, 'zeichen']],
};
export const AUFTRITTE = { ritter: RITTER, maurer: MAURER, baumeister: BAUMEISTER };
