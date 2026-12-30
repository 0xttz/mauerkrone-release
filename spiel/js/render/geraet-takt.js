// Takt am Belagerungsgerät: Wer tut wann was, und welche Phase zeigt das Gerät? Reine Rechnung ohne three.js, geprüft in tests/geraet-mannschaft.mjs.
// Die Simulation (js/sim/siege.js) kennt Schusszeit, Restzeit bis zum nächsten Schuss und die Leute am Gerät. Hier wird daraus ein Bild, nie umgekehrt.
// Gerätekoordinaten wie in siege.js: +z = Schussrichtung, +x = links aus Sicht der Mannschaft hinter dem Gerät (dort liegt auch die linke Seite einer Figur, die nach +z schaut).
// Aufbau: 1. Phasen und Kurven  2. Phase bei fehlenden Leuten  3. Dienstplan  4. Auftrag eines Mannes
const { PI, sin, min, max, abs, round, atan2 } = Math;
export const ss = (a, b, t) => { t = min(1, max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- 1. Phasen und Kurven ----------
// Bildphasen je Gerät: [Arm hat ausgeschwungen und die Winde beginnt, Winde fertig, Geschoss liegt]. wurf() und BAU in siege.js zeichnen genau diese
export const ANKER = { catapult: [0.3, 0.84, 0.9], trebuchet: [0.36, 0.88, 0.935], mangonel: [0.3, 0.84, 0.9], firebolt: [0.2, 0.74, 0.86], ballista: [0.2, 0.74, 0.86], ram: [0.12, 1, 1] };
// Umdrehungen der Winde in Bogenmaß zwischen Beginn und Ende, Zahl der Hebelenden und Winkel des ersten Hebels im Modell
export const WINDE = { catapult: [9, 4, 0.4], trebuchet: [16, 6, 0.3], mangonel: [7, 4, 0.4], firebolt: [9, 4, 0.5], ballista: [6, 4, 0.5] };
// Drehwinkel der Winde im Bild (um die Querachse, wie um() in siege.js): läuft beim Spannen rückwärts, die Hebel kommen oben auf den Mann zu und gehen vor ihm nach unten
export const windung = (kind, p) => { const A = ANKER[kind], W = WINDE[kind][0]; return p <= 0 ? 0 : p < A[0] ? (kind === 'trebuchet' || p >= 0.013 ? W : 0) : W * (1 - ss(A[0], A[1], p)); };
// Stand der Hebel im Handtakt einer Bewegung (figures/geraet-griffe.js): 1 = zwei Hebel weiter, jede Hand hat einmal gegriffen
export const hebel = (kind, p) => { const q = WINDE[kind], w = 4 * PI / q[1]; return (q[2] - PI / 2 - windung(kind, p)) / w + 12; };
// Ausschlag des Rammbocks: vor bis 0,42 (Aufprall bei 0,05), zurückziehen bis −0,52, halten, loslassen
export const balken = p => (p <= 0 ? 0 : p < 0.05 ? 0.42 * sin(p / 0.05 * PI / 2) : p < 0.55 ? 0.42 - 0.94 * ss(0.05, 0.55, p) : p < 0.68 ? -0.52 : -0.52 * (1 - ((p - 0.68) / 0.32) ** 1.7));

// ---------- 2. Phase bei fehlenden Leuten ----------
// Fehlen Leute, lädt die Simulation im selben Verhältnis langsamer (cd = rcd / f). Der Schwung nach dem Schuss dauert trotzdem gleich lang, die Winde dreht langsamer.
// q = verstrichener Anteil der wirklichen Ladezeit, n von soll Leuten. Wer allein ist, windet zuerst und holt danach den Stein: Dafür bleibt ihm mehr Zeit zwischen Winde und Laden
export function bildphase(kind, q, n, soll) {
  if (q <= 0) return 0; if (q >= 1) return 1; const A = ANKER[kind], f = min(1, max(1, n) / soll); if (!A || f >= 1 && soll > 1 && n > 1 || kind !== 'ram' && soll < 2) return q; const a = A[0] * f, k = (1 - a) / (1 - A[0]);
  if (kind === 'ram') return q < a ? q / f : A[0] + (q - a) / k; const b = n < 2 ? 0.60 : a + (A[1] - A[0]) * k, c = n < 2 ? 0.92 : a + (A[2] - A[0]) * k;
  return q < a ? q / a * A[0] : q < b ? A[0] + (q - a) / (b - a) * (A[1] - A[0]) : q < c ? A[1] + (q - b) / (c - b) * (A[2] - A[1]) : A[2] + (q - c) / (1 - c) * (1 - A[2]);
}
// Wirkliche Ladezeit in Takten: Rest und verstrichene Zeit ergeben zusammen genau, was beim Schuss galt. Passt es zu keiner Mannschaftsstärke (kein Vorrat, gestellte Szene), gilt die volle Mannschaft
export function ladezeit(rcd, soll, cd, seit) { if (cd > 0) for (let n = 1; n <= soll; n++) if (abs(round(rcd * soll / n) - cd - seit) < 1.01) return round(rcd * soll / n); return rcd; }

// ---------- 3. Dienstplan ----------
// Je Gerät, Mannschaftsstärke und Platz eine Liste: [ab Bildphase, x, z, Blick, Tätigkeit]. Sie gilt bis zur nächsten Zeile. Tätigkeiten mit Anfang und Ende (heben, hoch, tief, speer) laufen genau über ihre Zeile
//   geh Weg · winde drehen, Hand über Hand · heben Stein vom Boden · halten Stein vor dem Bauch · hoch in die Schale heben · tief in die Schleuder legen · speer auflegen · greif Abzugleine in der Hand · zieh Abzug
//   duck wegducken · schau dem Stein nachsehen · stuetz gegen das Gestell stemmen oder sich aufstützen · ruh Schweiß wischen, strecken · steh warten · ramm am Balken
const bl = (x, z, hx, hz) => atan2(hx - x, hz - z), V = 0;
// Mange (Winde bei z −0,56, Schale in Ruhe bei z −0,96, Vorrat am Boden links hinten)
export const HAUFEN = [[1.02, 0, -1.34], [1.24, 0, -1.47], [1.0, 0, -1.62], [1.09, 0.17, -1.46]]; // Vorrat der stehenden Mange: x, Höhe, z
const mW = s => [s * 0.5, -0.92, V], mA = [-1.05, -0.92, bl(-1.05, -0.92, 0, -0.63)], mD = [1.14, -0.92, -0.5], mH = [1.02, -1.02, PI], mE = [0, -1.3, V], mQ = [0.56, -1.3, -1.9];
const LADER = [[0.52, 1.0, -0.98, PI, 'geh'], [0.585, ...mH, 'heben'], [0.71, ...mQ, 'halten'], [0.75, ...mE, 'halten'], [0.84, ...mE, 'hoch'], [0.9, 0.56, -1.32, 1.4, 'geh'], [0.93, ...mD, 'steh']];
const mange = (n, k) => {
  if (n === 1) return [[0, ...mA, 'zieh'], [0.1, -1.05, -0.92, 0.2, 'schau'], [0.23, ...mW(-1), 'winde'], [0.841, 0, -1.42, 1.5, 'geh'], [0.846, ...mH, 'geh'], [0.859, ...mH, 'heben'], [0.875, ...mQ, 'halten'], [0.879, ...mE, 'halten'], [0.888, ...mE, 'hoch'], [0.9, ...mA, 'geh'], [0.96, ...mA, 'greif']];
  if (k === 0) return n < 3 ? [[0, ...mA, 'zieh'], [0.1, -1.05, -0.92, 0.2, 'schau'], [0.23, ...mW(-1), 'winde'], [0.845, ...mW(-1), 'ruh'], [0.885, ...mA, 'greif']] : [[0, -0.8, -1.14, -1.1, 'duck'], [0.06, -0.8, -1.14, 0.1, 'schau'], [0.23, ...mW(-1), 'winde'], [0.845, ...mW(-1), 'ruh'], [0.9, -0.8, -1.14, 0.2, 'steh']];
  if (k === 1) return n < 4 ? [[0, 1.14, -0.92, 1.1, 'duck'], [0.06, 1.14, -0.92, -0.1, 'schau'], [0.23, ...mW(1), 'winde'], ...LADER] : [[0, 0.8, -1.14, 1.1, 'duck'], [0.06, 0.8, -1.14, -0.1, 'schau'], [0.23, ...mW(1), 'winde'], [0.845, 0.8, -1.1, -0.2, 'ruh']];
  if (k === 2) return [[0, ...mA, 'zieh'], [0.1, -1.05, -0.92, 0.2, 'schau'], [0.24, -0.8, -0.05, V, 'stuetz'], [0.42, -1.05, -0.4, 0.5, 'ruh'], [0.84, ...mA, 'greif']];
  if (k === 3) return [[0, 1.14, -0.92, 1.1, 'duck'], [0.06, 1.14, -0.92, -0.1, 'schau'], [0.24, 0.8, -0.05, V, 'stuetz'], [0.4, ...mD, 'ruh'], ...LADER];
  return [[0, -0.45, -1.95, -2, 'duck'], [0.06, -0.45, -1.95, V, 'schau'], [0.24, -0.45, -1.95, V, 'ruh']];
};
// Blide (Winde bei z −1,42, Schleudertasche in der Rinne bei z −0,59, Vorrat links vorn)
const bW = s => [s * 0.7, -1.78, V], bA = [-1.15, -1.15, bl(-1.15, -1.15, 0, -1.44)], bD = [1.35, -0.55, -1.2], bH = [1.53, 0.94, -PI / 2], bE = [0.68, -0.36, bl(0.68, -0.36, 0.14, -0.59)];
const TRAGE = [[0.72, 1.32, 0, PI, 'halten'], [0.76, ...bE, 'halten'], [0.885, ...bE, 'tief'], [0.935, 1.1, -0.45, 1.6, 'geh'], [0.95, ...bD, 'steh']];
// An der großen Winde räumt zuerst der Knecht neben der Abzugleine das Feld.
// Der zweite hält den Hebel, bis das Seil gesichert ist. Erst zum eigenen Weg
// drehen, dann schräg vom Haspel wegtreten und dem Wurfarm zuwenden.
const bLinks = [-1.34, -1.87], bRechts = [1.23, -1.96];
const bFrei = (s, [x, z], ab, blick) => {
  const weg = bl(s * 0.7, -1.78, x, z);
  return [[ab, s * 0.7, -1.78, weg, 'steh'], [ab + 0.020, x, z, weg, 'geh'], [ab + 0.040, x, z, blick, 'steh']];
};
const blide = (n, k) => {
  if (n === 1) return [[0, ...bA, 'zieh'], [0.012, -1.15, -1.15, 0.2, 'schau'], [0.05, -1.0, -1.72, 0.3, 'ruh'], [0.33, ...bW(-1), 'winde'], [0.8802, 0, -2.2, 1.6, 'geh'], [0.8825, 1.32, -1.4, 0.6, 'geh'], [0.8865, ...bH, 'geh'], [0.8935, ...bH, 'heben'], [0.901, 1.32, 0, PI, 'halten'], [0.905, ...bE, 'halten'], [0.926, ...bE, 'tief'], [0.935, 1.32, -1.4, PI, 'geh'], [0.945, 0, -2.2, -1.6, 'geh'], [0.955, ...bA, 'greif']];
  if (k === 0) return n < 3 ? [[0, ...bA, 'zieh'], [0.05, -1.15, -1.15, 0.2, 'schau'], [0.2, -1.0, -1.72, 0.3, 'ruh'], [0.33, ...bW(-1), 'winde'], [0.885, ...bW(-1), 'ruh'], [0.92, ...bA, 'greif']] : [[0, ...bLinks, -1.2, 'duck'], [0.04, ...bLinks, 0.1, 'schau'], [0.2, -1.0, -1.72, 0.3, 'ruh'], [0.318, ...bW(-1), 'winde'], ...bFrei(-1, bLinks, 0.88, 0.36)];
  if (k === 1) return n < 4 ? [[0, 1.35, -0.55, 1.4, 'duck'], [0.04, 1.35, -0.55, -0.1, 'schau'], [0.2, 1.2, -1.5, PI, 'geh'], [0.23, 1.0, -1.72, -0.3, 'ruh'], [0.33, ...bW(1), 'winde'], [0.55, 1.32, -1.2, 0.5, 'geh'], [0.585, ...bH, 'geh'], [0.645, ...bH, 'heben'], ...TRAGE] : [[0, ...bRechts, 1.2, 'duck'], [0.04, ...bRechts, -0.1, 'schau'], [0.226, 1.0, -1.72, -0.3, 'ruh'], [0.34, ...bW(1), 'winde'], [0.88, ...bW(1), 'sichern'], ...bFrei(1, bRechts, 0.915, -0.45)];
  if (k === 2) return [[0, ...bA, 'zieh'], [0.05, -1.15, -1.15, 0.2, 'schau'], [0.22, -1.1, -0.5, 1.0, 'ruh'], [0.46, -0.92, 0.1, V, 'stuetz'], [0.72, -1.15, -0.8, 1.7, 'ruh'], [0.84, ...bA, 'greif']];
  if (k === 3) return [[0, 1.35, -0.55, 1.4, 'duck'], [0.04, 1.35, -0.55, -0.1, 'schau'], [0.2, ...bD, 'ruh'], [0.54, ...bH, 'geh'], [0.62, ...bH, 'heben'], ...TRAGE];
  return [[0, -0.4, -2.4, -2, 'duck'], [0.04, -0.4, -2.4, V, 'schau'], [0.2, -0.4, -2.4, V, 'ruh']];
};
// Riesenarmbrust: s = Platz an der Winde hinter dem Rohr, l = daneben zum Auflegen
const armbrust = (s, l) => n => [[0, ...s, 'zieh'], [0.13, ...s, 'schau'], [0.19, ...s, 'winde'], [0.735, ...l, 'geh'], [0.8, ...l, 'speer'], [0.865, ...s, 'greif']];
const nichts = [[0, 0, -1.6, V, 'steh']];
const PLAN = {
  catapult: mange, trebuchet: blide,
  // Unter dem Dach: zwei hinten am Balken, die nächsten vorn. Der Griff liegt 0,10 vor ihnen, solange der Balken in Ruhe hängt (RAMM in figures/geraet-griffe.js)
  ram: (n, k) => k > 3 ? [[0, 0.5, -2.1, V, 'ruh']] : [[0, k & 1 ? 0.31 : -0.31, k < 2 ? -1.27 : -0.02, V, 'ramm']],
  firebolt: armbrust([0, -1.2, V], [-0.38, -0.66, PI / 2]), ballista: armbrust([0, -1.18, V], [-0.4, -0.6, PI / 2]),
  mangonel: (n, k) => {
    const A = [-0.95, -0.72, bl(-0.95, -0.72, 0, -0.5)], W = s => [s * 0.43, -0.87, V], H = [0.5, -1.05, 1.9], E = [0, -1.14, V];
    if (n === 1) return [[0, ...A, 'zieh'], [0.08, -0.95, -0.72, 0.2, 'schau'], [0.24, ...W(-1), 'winde'], [0.842, 0, -1.2, 1.5, 'geh'], [0.848, ...H, 'geh'], [0.857, ...H, 'heben'], [0.874, ...E, 'halten'], [0.888, ...E, 'hoch'], [0.9, ...A, 'geh'], [0.95, ...A, 'greif']];
    return k ? [[0, 0.95, -0.72, 1.2, 'duck'], [0.06, 0.95, -0.72, -0.1, 'schau'], [0.24, ...W(1), 'winde'], [0.54, ...H, 'geh'], [0.58, ...H, 'heben'], [0.7, ...E, 'halten'], [0.84, ...E, 'hoch'], [0.9, 0.95, -0.72, -0.4, 'steh']] : [[0, ...A, 'zieh'], [0.08, -0.95, -0.72, 0.2, 'schau'], [0.24, ...W(-1), 'winde'], [0.845, ...W(-1), 'ruh'], [0.885, ...A, 'greif']];
  },
};
// Schieben: Platz je Mann, die Hände liegen 0,343 vor ihm auf 0,575 Höhe an einem Holz des Geräts
const SCHUB = {
  catapult: [[-0.24, -1.09], [0.24, -1.09], [-0.8, -0.045], [0.8, -0.045], [0, -1.5]], ram: [[-0.34, -0.925], [0.34, -0.925], [-0.34, 0.02], [0.34, 0.02], [0, -2.05]], belfry: [[-0.22, -1.39], [0.22, -1.39], [-0.6, -1.39], [0.6, -1.39], [0, -1.75]],
  mantlet: [[0, -0.83]], firebolt: [[0, -1.18]], firecart: [[0, -1.25]],
};
const plaene = new Map(); // je Gerät ein Feld mit einem Plan je Mannschaftsstärke und Platz, einmal gebaut
export function plan(kind, n, k) { let L = plaene.get(kind); if (!L) plaene.set(kind, L = []); const s = n * 16 + k; let P = L[s]; if (!P) L[s] = (P = PLAN[kind] ? PLAN[kind](max(1, n), k) : (q => q ? [[0, q[0], q[1], V, 'stuetz']] : nichts)((SCHUB[kind] || [])[k])); return P; }

// ---------- 4. Auftrag eines Mannes ----------
// o wird gefüllt: x, z, yaw im Gerät, art = Tätigkeit, u = Fortschritt der Zeile 0…1. p = Bildphase, 0 = schussbereit. wartet = Sekunden seit der Bereitschaft: Wer lange nichts zu tun hat, ruht aus
export function auftrag(kind, n, k, p, wartet, faehrt, o) {
  if (faehrt && SCHUB[kind]) { const q = SCHUB[kind][k % SCHUB[kind].length]; o.x = q[0]; o.z = q[1]; o.yaw = 0; o.art = 'schub'; o.u = 0; return o; }
  const P = plan(kind, n, k); let i = P.length - 1; if (p > 0) while (i > 0 && p < P[i][0]) i--; const q = P[i]; o.x = q[1]; o.z = q[2]; o.yaw = q[3]; o.art = q[4]; o.u = p > 0 ? min(1, (p - q[0]) / ((i < P.length - 1 ? P[i + 1][0] : 1) - q[0])) : 1;
  if (p <= 0 && wartet > 5 + (k * 2.7) % 4 && o.art !== 'stuetz') o.art = 'ruh'; return o;
}
// Trägt dieser Mann gerade den Stein? Vom Griff an den Stein bis er in Schale oder Schleuder liegt
export const traegt = (art, u) => art === 'halten' || art === 'hoch' || art === 'tief' || art === 'heben' && u > 0.42;
