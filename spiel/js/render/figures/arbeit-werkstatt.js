// Zugmesser und Schleifstein. Die Werkstücke liegen im Raum der Figur wie beim Absetzen
// (werkstueck-handwerk.js), auch wenn sich der Oberkörper über der Bank mitbewegt.
import { K } from './rig.js';
import { becken, knoechel } from './bewegung.js';
import { schau, atme, EIGEN } from './arbeit-schlag.js';

const { PI, sin, cos, min, max, abs } = Math;
const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;

function stand(p, seit, vor, ziel, atem = 0, drall = 0) {
  const hint = max(0, vor), rueck = max(0, -vor);
  p.fL = knoechel(0.083, 0.045, 0.24, -0.025 * rueck);
  p.fR = knoechel(-0.085, -0.07, -0.40, 0.045 * hint);
  p.haengt = 1;
  p.pel = [0.020 * seit, -0.046 - 0.008 * abs(vor), -0.014 + 0.011 * vor];
  p.pelR = [0.15 + 0.025 * vor, 0.085 * seit - 0.03 * drall, -0.022 * seit];
  p.tor = [0.26 + 0.048 * vor, 0.105 * seit + 0.05 * drall, -0.028 * seit];
  p.bru = [0.06 + 0.018 * vor, 0.055 * seit + 0.025 * drall, -0.012 * seit];
  p.cL = [0.022 * max(0, seit) + 0.016 * rueck, 0.15 + 0.035 * vor + 0.02 * seit];
  p.cR = [0.022 * max(0, -seit) + 0.016 * rueck, 0.15 + 0.035 * vor - 0.02 * seit];
  p.eL = [1, -0.38, -0.26]; p.eR = [-1, -0.38, -0.26];
  atme(p, atem);
  becken(p, p.pel[1], 0.995, 0.002); schau(p, ziel, 0.9);
}

// Die Schneide zieht kräftig zum Körper, auf dem Rückweg hebt sie leicht ab und führt zügig vor.
// Die Hände greifen die beiden kurzen Holzgriffe quer zur Klinge, nicht den Mittelpunkt des Eisens.
const schaben = (hoehe, weg) => (p, u) => {
  const vor = K(u, 0, 0.95, 0.12, 1.0, [0.56, 'i'], -1.0, 0.64, -0.92, [0.92, 'o'], 0.95, 1, 0.95);
  const ab = K(u, 0, 0.06, 0.10, 0, 0.58, 0, 0.68, 1.0, 0.88, 0.92, 0.96, 0.08, 1, 0.06);
  const seit = K(u, 0, -0.18, 0.16, 0.25, 0.42, -0.35, 0.62, -0.12, 0.86, 0.22, 1, -0.18);
  const atem = K(u, 0, 0.85, 0.14, 0.9, 0.56, 0.05, 0.66, 0.2, 0.90, 0.88, 1, 0.85);
  const drall = K(u, 0, 0.2, 0.54, -0.35, 0.72, -0.1, 0.94, 0.22, 1, 0.2);
  const x = 0.065 * seit, y = hoehe + 0.037 * ab, z = 0.285 + weg * vor;
  stand(p, seit, vor, [x, y, z], atem, drall);
  p.cL[0] += 0.045 * (1 - ab); p.cR[0] += 0.045 * (1 - ab);
  p.tr = { at: [x, y, z, 1], r: [0.38 + 0.19 * ab, 0, 0], m: 1, gR: null };
  p.hL = [x + 0.112, y + 0.002, z - 0.005, 1]; p.hR = [x - 0.112, y + 0.002, z - 0.005, 1];
};

// Klinge quer über den Stein führen: betonter Druckstrich mit Oberkörper-Einsatz,
// weicher Rückstrich mit kurzer Kontrolle. Die Schneide (+z am Blatt) weist zur Achse.
const schleifen = (hoehe, tiefe, radius, klinge = false) => (p, u) => {
  const seit = K(u, 0, -0.96, 0.10, -0.92, [0.46, 'i'], 0.98, 0.57, 0.94, [0.90, 's'], -0.96, 1, -0.96);
  const druck = K(u, 0, 0.35, 0.11, 1.0, 0.44, 0.92, 0.56, -0.58, 0.86, -0.42, 1, 0.35);
  const atem = K(u, 0, 0.7, 0.12, 0.85, 0.46, 0.1, 0.58, 0.25, 0.88, 0.82, 1, 0.7);
  const drall = K(u, 0, -0.42, 0.46, 0.52, 0.58, 0.42, 0.90, -0.45, 1, -0.42);
  const neigung = 0.95 + 0.055 * druck;
  const x = klinge ? -0.021 + 0.033 * seit : -0.097 + 0.055 * seit, y = hoehe + (radius + 0.016) * cos(neigung), z = tiefe - (radius + 0.016) * sin(neigung);
  stand(p, seit, 0.30 + 0.28 * druck, [0, y, z], atem, drall);
  if (hoehe < 0.45) {
    p.pel[1] -= 0.032; p.pelR[0] += 0.08; p.tor[0] += 0.06;
    becken(p, p.pel[1], 0.995, 0.002); schau(p, [0, y, z], 0.9);
  }
  if (klinge) p.hnd = [PI / 2 - neigung, 0, 0];
  p.tr = { at: [x, y, z, 1], r: [PI / 2, PI / 2, 0, -neigung], m: 1, gR: klinge ? -0.132 : 0, gL: klinge ? 0.132 : 0.145 };
};

// Die Angel liegt in der rechten Hand. Beim Ansetzen des Hefts bleibt das
// Blatt zwischen den Händen und hat dieselbe Längsachse wie beim Prüfen.
function griffKlinge(p, u) {
  const zug = K(u, 0, 0, 0.14, 0.12, [0.46, 'i'], 0.98, 0.62, 1.0, 0.88, 0.12, 1, 0);
  const dreh = K(u, 0, 0, 0.16, 0.65, 0.36, -0.82, 0.54, 0.55, 0.68, 0.12, 0.86, -0.35, 1, 0);
  const atem = K(u, 0, 0.25, 0.22, 0.78, 0.56, 0.15, 0.84, 0.45, 1, 0.25);
  const y = 0.555 + 0.025 * zug, z = 0.285 - 0.02 * zug;
  stand(p, 0.22 * dreh, -0.9 * zug, [-0.04, y, z], atem, 0.45 * dreh);
  p.hnd = [0.20 + 0.16 * dreh, 0.05 * dreh, 0.04 * dreh];
  p.tr = { at: [-0.022, y, z, 1],
    r: [0, 0.05 * dreh, -PI / 2 + 0.04 * dreh, -0.25 + 0.20 * dreh], m: 1, gR: -0.17 + 0.043 * zug, gL: 0.17 - 0.043 * zug };
}

// Mit einer Hand an der Auflage, die andere am Heft. Echte Wippen-Rhythmik:
// ruhiges Hochlassen beim Rücklauf (hub → 1), kräftiger Tritt des rechten Fußes treibt den Span (hub → 0).
function drechseln(p, u) {
  const hub = K(u, 0, 0.08, 0.10, 0.0, 0.28, 0.36, 0.48, 0.94, 0.55, 1.0, [0.76, 'i'], 0.02, 0.86, 0.0, 1, 0.08);
  const seit = K(u, 0, -0.62, 0.12, -0.82, 0.46, -0.48, 0.56, 0.16, [0.78, 'o'], 0.96, 0.90, 0.72, 1, -0.62);
  const tritt = 1 - hub;
  const atem = K(u, 0, 0.25, 0.48, 0.90, 0.78, 0.08, 0.94, 0.3, 1, 0.25);
  const x = 0.042 + 0.12 * seit, y = 0.464, z = 0.284 + 0.12 * x;
  stand(p, seit * 0.85, 0.58 * tritt - 0.25, [x, y, z], atem, 0.4 * seit);
  p.fL = knoechel(0.083, 0.045, 0.24, 0.02 * tritt);
  p.fR = knoechel(-0.027, -0.045, -0.12, 0.18 * hub, 0.06 + 0.064 * hub);
  p.kR = [-0.4, 0.15, 1];
  const d = 0.195, winkel = 0.72, neigung = 0.12 + 0.05 * hub;
  p.tr = { at: [x - d * cos(neigung) * sin(winkel), y + d * sin(neigung), z - d * cos(neigung) * cos(winkel), 1],
    r: [PI / 2 + neigung, winkel, 0], m: 1, gR: 0, gL: 0.115 };
}

// Zeit und Seitenwechsel der Hände sind an die Lage der Werkstücke gebunden.
// Drei gezielte Züge je Schleife mit spürbarem Ansetzen, Zug/Druck und kurzem Halten.
function bank(p, u, wischen) {
  const q = (u * 3) % 1;
  const seit = wischen
    ? K(q, 0, -0.92, 0.08, -0.95, [0.44, 'i'], 0.96, 0.56, 0.92, [0.88, 'o'], -0.92, 1, -0.92)
    : K(q, 0, -0.75, 0.12, -0.82, 0.36, 0.78, 0.52, 0.88, 0.76, -0.55, 0.92, -0.75, 1, -0.75);
  const tief = wischen
    ? K(q, 0, 0.65, 0.08, 0.95, 0.44, 0.78, 0.56, -0.65, 0.86, -0.50, 1, 0.65)
    : K(q, 0, 0.85, 0.14, 1.0, 0.36, 0.55, 0.52, -0.65, 0.76, -0.82, 0.92, 0.75, 1, 0.85);
  const atem = 0.5 + 0.42 * sin(2 * PI * u - 0.6);
  const x = wischen ? -0.025 + 0.115 * seit : -0.038 + 0.021 * seit;
  const y = wischen ? 0.408 : 0.371 + 0.045 * (1 - tief) / 2, z = (wischen ? 0.35 : 0.34) + 0.025 * tief;
  stand(p, 0.42 * seit, 0.35 + 0.50 * tief, [x, y, z], atem, 0.32 * seit);
  // Über den niedrigen Amboss bzw. die Ringbank beugen, damit beide Hände wirklich ankommen.
  p.pel[1] -= 0.075; p.pelR[0] += 0.18; p.tor[0] += 0.10;
  becken(p, p.pel[1], 0.995, 0.002); schau(p, [x, y, z], 0.9);
  p.hR = [x, y, z, 1]; p.hL = wischen ? [0.145, 0.459, 0.131, 1] : [0.055 - 0.018 * seit, 0.373, 0.323 - 0.02 * tief, 1];
  p.tr = { r: [PI / 2, 0.04 * seit, 0], m: 1, gR: 0 };
}

function sehne(p, u, arm) {
  // Ansetzen, kräftiges Durchziehen mit wachsender Spannung, kurzes Halten im Auszug, ruhiges Zurücksetzen.
  const zug = K(u, 0, 0, 0.16, 0.06, [0.56, 'i'], 0.98, 0.70, 1.0, 0.90, 0.05, 1, 0);
  const zit = u > 0.52 && u < 0.72 ? 0.005 * sin(28 * PI * u) : 0;
  const ziehen = cl(zug + zit);
  const atem = K(u, 0, 0.2, 0.18, 0.88, 0.68, 0.92, 0.88, 0.12, 1, 0.2);
  stand(p, ziehen * 0.28, 0.3 - 0.95 * ziehen, [0.08, 0.57, 0.28], atem, -0.4 * ziehen);
  p.cL[0] += 0.04 * ziehen; p.cR[0] += 0.04 * ziehen;
  if (arm) {
    // Säule in Schussrichtung, die linke Hand zieht die Sehne zum Schloss.
    p.tr = { at: [-0.035, 0.568, 0.211, 1], r: [PI / 2, 0, 0], m: 1, gR: -0.036 };
    p.hL = [0.095 - 0.11 * ziehen, 0.57, 0.389 - 0.13 * ziehen, 1];
  } else {
    p.tr = { at: [-0.02, 0.575, 0.265, 1], r: [0, 0, -PI / 2 + 0.10 * sin(2 * PI * u)], m: 1, gR: -0.1, gL: 0.08 + 0.21 * ziehen };
  }
}

function kerzen(p, u, wachs) {
  const weg = K(u, 0, 0, 0.16, 0.04, 0.56, 1.0, 0.72, 0.96, [0.95, 'o'], 0.0, 1, 0);
  const hub = K(u, 0, 0, 0.18, 0.55, 0.38, 1.0, 0.56, 0.22, 0.72, 0.08, 0.86, 0.48, 1, 0);
  const atem = K(u, 0, 0.25, 0.28, 0.82, 0.62, 0.15, 0.88, 0.35, 1, 0.25);
  const x = wachs ? 0.075 - 0.128 * weg : -0.067 + 0.15 * weg;
  const y = (wachs ? 0.757 - 0.076 * weg : 0.522 - 0.04 * weg) + 0.077 * hub, z = 0.313 + (wachs ? 0.129 : 0.03) * weg;
  stand(p, (wachs ? 0.45 : -0.45) * (weg - 0.5), 0.15 + 0.65 * weg, [x, y, z], atem, (wachs ? -0.35 : 0.35) * (weg - 0.5));
  p.hL = [wachs ? 0.195 : 0.113, wachs ? 0.70 : 0.608, 0.327, 1];
  p.tr = { at: [x, y, z, 1], r: [wachs ? 0.8 * weg : PI / 2 * weg, 0, 0], m: 1, gR: 0 };
}

function spinnen(p, u) {
  // Faser fassen, gleichmäßiger Auszug mit Drall-Pause, lockeres Zurückführen.
  const zieh = K(u, 0, 0, 0.14, 0.08, [0.58, 'l'], 0.98, 0.72, 1.0, [0.95, 'o'], 0.0, 1, 0);
  const atem = K(u, 0, 0.2, 0.22, 0.75, 0.66, 0.82, 0.92, 0.12, 1, 0.2);
  const hx = 0.045 - 0.19 * zieh, hy = 0.695 - 0.08 * zieh, hz = 0.328 - 0.12 * zieh;
  stand(p, -0.36 * zieh, 0.45 - 0.95 * zieh, [hx * 0.5 + 0.03, 0.72, 0.34], atem, -0.38 * zieh);
  p.hL = [0.108, 0.63 + 0.05 * zieh, 0.23 + 0.06 * zieh, 1];
  p.hR = [hx, hy, hz, 1];
  p.tl = { r: [0, 0, 0], m: 1 }; p.tr = { r: [0, 0, 0], m: 1, gR: 0 };
  p.x1 = { at: [0.062, 0.80, 0.37, 1], m: 1 };
}

// Die Hände greifen die Oberkante. Häute und Tücher müssen beim Eintauchen
// vor den Rand schwingen, die Dochte dagegen senkrecht hängen.
function eintauchen(p, u, clips, haut) {
  clips.tauchen.f(p, u);
  const t = max(0, min(1, (0.61 - p.hL[1]) / 0.215));
  const kipp = haut ? -0.33 * t : -0.08 * t;
  const y = p.hL[1] - (haut ? 0.093 : 0) * t, z = p.hL[2] + (haut ? 0.052 : 0.037) * t;
  if (haut) {
    p.pel[1] -= 0.065 * t; p.pelR[0] += 0.16 * t; p.tor[0] += 0.16 * t;
    becken(p, p.pel[1], 0.995, 0.002);
  }
  p.hL = [0.087, y, z, 1]; p.hR = [-0.087, y, z, 1];
  p.tr = { at: [0, y - 0.055 * cos(kipp), z - 0.055 * sin(kipp), 1], r: [kipp, 0, 0], m: 1, gR: null };
  schau(p, [0, y - 0.13, z + 0.06], 0.88);
}

// Weben im Neumaß auf dem Hocker (kein clips.sew-Altmaß mehr!).
// Schneller Schiffchenwurf rechts→links, Fangen, kräftiger Lade-Anschlag, Rückwurf links→rechts.
function weben(p, u) {
  const zug = K(u, 0, -1.0, [0.26, 'o'], 1.0, 0.48, 1.0, [0.76, 'o'], -1.0, 1, -1.0);
  const beug = K(u, 0, 0.0, 0.34, 0.12, [0.46, 'i'], 1.0, 0.56, 0.85, 0.72, 0.0, 0.86, 0.38, 1, 0.0);
  const bogen = K(u, 0, 0, 0.13, 1.0, 0.27, 0, 0.62, 0.85, 0.77, 0, 1, 0);
  const atem = K(u, 0, 0.3, 0.30, 0.88, 0.52, 0.08, 0.78, 0.65, 1, 0.3);
  p.fL = knoechel(0.082, 0.195, 0.14, 0.03 * max(0, -beug));
  p.fR = knoechel(-0.082, 0.185, -0.14, 0.03 * max(0, beug));
  p.kL = [0.18, 0.8, 1]; p.kR = [-0.18, 0.8, 1];
  p.pel = [0.010 * zug, -0.246, -0.012 + 0.014 * beug];
  p.pelR = [0.06 + 0.03 * beug, 0.06 * zug, -0.016 * zug];
  p.tor = [0.22 + 0.065 * beug, 0.15 * zug, -0.024 * zug];
  p.bru = [0.05 + 0.02 * beug, 0.06 * zug, -0.010 * zug];
  p.cL = [0.03 * max(0, zug) + 0.02 * beug, 0.10 + 0.05 * beug];
  p.cR = [0.03 * max(0, -zug) + 0.02 * beug, 0.10 + 0.05 * beug];
  p.eL = [1, -0.36, -0.24]; p.eR = [-1, -0.36, -0.24];
  p.skirt = 0.86; p.falte = 0.80; p.robe = 0.75; p.cape = [0.05, 0, 0.02];
  p.hR = [-0.055 + 0.126 * zug, 0.69 + 0.016 * bogen, 0.335 - 0.016 * beug, 1];
  p.hL = [0.175 + 0.032 * zug, 0.68, 0.319 - 0.030 * beug, 1];
  p.tr = { r: [0, 0, -PI / 2], m: 1, gR: 0 };
  p.x2 = { at: [0, 0, -0.01, 1], m: 1 };
  atme(p, atem);
  schau(p, [p.hR[0] * 0.55, 0.685, 0.33], 0.84);
}

export function werkstatt(loop, clips) {
  // Dieselbe Kanne liegt beim Tragen, Zapfen und Einschenken zwischen
  // beiden Händen. Ihr Rand ist 0,13 höher und 0,062 weiter vorn.
  loop('zapfen', 2.2, (p, u) => {
    const f = min(1, min(u, 1 - u) / 0.26);
    clips.hebF.f(p, 1 - 0.5 * f);
    const an = sin(max(0, f - 0.42) / 0.58 * PI / 2) ** 2;
    for (const [k, d] of [['hL', 0.077], ['hR', -0.077]]) {
      const [x, y, z] = p[k];
      p[k] = [x + (0.01 + d - x) * an, y + (0.146 - y) * an, z + (0.248 - z) * an, 1];
    }
    p.hnd = [0, 0, 0];
    // Lebendige Körperhaltung ohne Hand- oder Ausguss-Koordinaten zu ändern.
    p.bru = [0.05 + 0.035 * an, 0, 0.025 * an];
    p.cL = [0.035 * an, 0.06 * an]; p.cR = [0.035 * an, 0.06 * an];
    atme(p, 0.2 + 0.6 * sin(PI * u) * (1 - 0.4 * an));
    schau(p, [0.01, 0.28, 0.32], 0.85 * an);
    p.head[2] += 0.08 * an;
  }, { neu: 1, n: 40, hit: 9 / 22 });
  loop('einschenken', 2.6, (p, u) => {
    const f = min(1, min(u, 1 - u) / 0.40), k = f * f * (3 - 2 * f);
    const a = 1.65 * k, x = 0.10 * k, y = 0.48 + 0.22 * k, z = 0.185 + 0.19 * k;
    const atem = K(u, 0, 0.2, 0.34, 0.85, 0.62, 0.15, 0.90, 0.35, 1, 0.2);
    stand(p, k, k * 0.85, [x, 0.55, 0.50], atem, 0.22 * k);
    p.head[2] += 0.09 * k;
    p.hL = [x + 0.077, y, z, 1]; p.hR = [x - 0.077, y, z, 1]; p.hnd = [a, 0, 0];
    const lippe = [x, y + 0.13 * cos(a) - 0.062 * sin(a), z + 0.13 * sin(a) + 0.062 * cos(a), 1];
    p.x1 = { at: lippe, m: 1, s: max(0, min(1, (a - 1.38) / 0.15)) };
  }, { neu: 1, n: 40, hit: 0.45 });

  const o = { neu: 1, hit: 0.25, n: 24, eigen: EIGEN };
  loop('schaben', 0.85, schaben(0.491, 0.034), o);
  loop('hautSchaben', 0.85, schaben(0.622, 0.066), o);
  loop('schleifen', 0.85, schleifen(0.34, 0.57, 0.225), o);
  loop('klingeSchleifen', 0.85, schleifen(0.34, 0.57, 0.225, true), o);
  loop('hautTauchen', 2.2, (p, u) => eintauchen(p, u, clips, true), { neu: 1, n: 34, hit: 9 / 22 });
  loop('stoffTauchen', 2.2, (p, u) => eintauchen(p, u, clips, false), { neu: 1, n: 34, hit: 9 / 22 });
  // Nur ein Probeschuss. Das Nachladen der Soldaten würde einen zweiten
  // Pfeil auf die Sehne legen, der beim Tragen des fertigen Bogens verschwindet.
  loop('probeschuss', 1.9, (p, u) => {
    clips.shoot.f(p, u < 0.13 ? u : 0.13 + 0.065 * (1 - Math.exp(-7 * (u - 0.13))));
  }, { neu: 1, arm: 1, loop: false, hit: 0.055, n: 36 });
  loop('griffKlinge', 1.6, griffKlinge, o);
  loop('drechseln', 1.4, drechseln, { ...o, n: 32, hit: 0.5 });
  loop('ambossWischen', 2.4, (p, u) => bank(p, u, true), { ...o, n: 36 });
  loop('ringeOrdnen', 2.4, (p, u) => bank(p, u, false), { ...o, n: 36 });
  loop('sehneSpannen', 2.4, (p, u) => sehne(p, u, false), o);
  loop('sehneLegen', 2.4, (p, u) => sehne(p, u, true), o);
  loop('wachsGeben', 2.4, (p, u) => kerzen(p, u, true), o);
  loop('kerzePacken', 2.4, (p, u) => kerzen(p, u, false), o);
  loop('spinnen', 1.9, spinnen, o);
  loop('weben', 1.9, weben, o);
  loop('schleifenHoch', 0.85, schleifen(0.52, 0.55, 0.30), o);
}
