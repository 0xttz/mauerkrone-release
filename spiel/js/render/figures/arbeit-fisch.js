// Hand, Schwimmer und Fang folgen derselben Bewegung. Der vierte Fisch liegt
// obenauf und kommt am Putztisch unter das Messer. Alles in Figurenkoordinaten.
import { K } from './rig.js';
import { knoechel, becken, nach } from './bewegung.js';
import { schau, atme } from './arbeit-schlag.js';

const { PI, sin, cos, min, max, floor } = Math;
const weich = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };
const zwischen = (x, y, t) => x + (y - x) * t;
export const FANG = [[-0.037, 0.091, 0, 0.11], [0.038, 0.094, 0.009, -0.07], [0, 0.122, -0.012, 1.24], [0.005, 0.153, 0, -1.52]];
export const BISS = 0.55, AB = 0.82, LAND = 0.9;
// Beim letzten Fang bleibt die Angel an seiner Seite. Beim Ablegen und Aufnehmen
// des Korbs wird weder noch einmal ausgeworfen noch der letzte Fisch zurückgezogen.
export function rute(t, ab = 0) {
  const g = t - min(FANG.length - 1, floor(t)), ruhe = 1 - weich((t - 0.05) / 0.12) + weich((t - 3.84) / 0.16);
  const biss = weich((g - 0.49) / 0.04) - weich((g - BISS) / 0.04);
  const zug = weich((g - BISS) / 0.23) - weich((g - AB) / 0.18), b = sin(4 * PI * t) * (1 - zug);
  const a = 1.02 - 0.81 * zug + 0.39 * ruhe + 0.012 * b;
  const griff = [-0.047 - 0.191 * ruhe, 0.545 + 0.095 * zug - 0.11 * ruhe, 0.15 - 0.072 * ruhe, 1];
  const schwimmer = [
    0.01 * zug - 0.238 * ruhe, -0.345 + 0.8 * zug + (0.012 * b - 0.048 * biss) * (1 - zug),
    1.22 - 0.942 * zug, 1,
  ];
  if (ab > 0) {
    const ziel = rute(0), hin = (v, i) => zwischen(v, ziel.griff[i], ab);
    return { a: zwischen(a, ziel.a, ab), griff: griff.map(hin),
      schwimmer: schwimmer.map((v, i) => zwischen(v, ziel.schwimmer[i], ab)),
      zug: zug * (1 - ab), ruhe: zwischen(ruhe, 1, ab), b: b * (1 - ab) };
  }
  return { a, griff, schwimmer, zug, ruhe, b };
}

export function angeln(p, u, ab = 0) {
  const t = u * FANG.length, { a, griff, schwimmer, zug, ruhe, b } = rute(t, ab);
  const g = t - floor(t), loesen = (1 - ab) * (weich((g - 0.665) / 0.11) - weich((g - AB) / 0.14));
  // Ruhiger Gewichtswechsel beim Warten, knackiger Anschlag mit Nachfedern bei BISS,
  // zurückgelehntes Einholen mit Körperspannung, natürliches Ausatmen beim Lösen.
  const wieg = (1 - zug) * (1 - ruhe) * sin(2 * PI * g);
  const ruck = nach(g, BISS, 4.4, 10) * (1 - ab);
  const atem = (0.35 + 0.28 * sin(2 * PI * t * 0.5)) * (1 - zug) + 0.85 * zug * (1 - loesen) + 0.12 * loesen;
  p.fL = knoechel(0.09, 0.075, 0.20, 0.03 * zug);
  p.fR = knoechel(-0.085, -0.05, -0.33, 0.02 * loesen);
  p.haengt = 1;
  p.pel = [0.012 * wieg - 0.008 * zug, -0.018 - 0.034 * loesen - 0.008 * zug, -0.012 - 0.022 * zug - 0.009 * ruck];
  p.pelR = [0.04 + 0.11 * loesen - 0.035 * zug, -0.13 + 0.035 * wieg, -0.018 * wieg];
  p.tor = [0.08 - 0.12 * zug + 0.26 * loesen + 0.012 * b - 0.045 * ruck, -0.12 + 0.04 * wieg, -0.016 * zug];
  p.bru = [0.02 - 0.035 * zug + 0.04 * loesen - 0.028 * ruck, 0.03 * wieg, 0];
  p.cL = [0.02 * loesen, 0.05 + 0.04 * loesen];
  p.cR = [0.045 * zug + 0.025 * ruck, 0.05 - 0.04 * zug];
  p.tr = { at: griff, r: [a, 0, 0], m: 1, gR: 0 };
  // Die linke Hand lässt die Rute kurz vor dem Schwimmer los, löst den Haken
  // über dem Korb und greift zum nächsten Wurf wieder oberhalb der Rechten.
  p.hL = [zwischen(griff[0], 0.025, loesen) + 0.36 * ruhe,
    zwischen(griff[1] + 0.108 * cos(a), 0.438, loesen),
    zwischen(griff[2] + 0.108 * sin(a), 0.275, loesen) - 0.095 * ruhe, 1];
  p.eL = [1.0, -0.28, -0.20]; p.eR = [-1.0, -0.32, -0.18];
  p.x1 = { at: schwimmer, m: 1 };
  atme(p, atem);
  becken(p, p.pel[1], 0.995, 0.002);
  schau(p, loesen > 0.25 ? [0.025, 0.42, 0.28] : schwimmer, 0.79);
  p.head[0] += 0.05 * ruck;
}

// Griff von der tieferen Korbablage über den Rand auf das Brett und zurück.
// Die Linke bleibt an der Schwanzwurzel, während die Rechte schneidet.
export function putzfisch(u) {
  const v = min(u, 1 - u), f = weich((v - 0.064) / 0.106);
  const [x, y, z, a] = FANG[FANG.length - 1];
  return [zwischen(0.23 + x, 0, f), zwischen(0.405 + y, 0.525, f) + 0.063 * sin(PI * f),
    zwischen(0.352 + z, 0.335, f), zwischen(a, -PI / 2, f)];
}

function ausnehmen(p, u) {
  const v = min(u, 1 - u), greifen = weich(v / 0.062), schnitt = weich((v - 0.17) / 0.075);
  const [x, y, z, a] = putzfisch(u);
  // Drei gezielte, asymmetrische Schnitte statt gleichmäßigem Hin-und-her-Pendeln.
  const k = max(0, min(1, (u - 0.245) / 0.51)) * 3, q = k - floor(k);
  const spurW = K(q, 0, -0.94, 0.14, -1.0, [0.56, 'i'], 1.0, 0.68, 0.94, [0.92, 'o'], -0.94, 1, -0.94);
  const hub = K(q, 0, 0.22, 0.12, 0, 0.56, 0, 0.66, 1.0, 0.86, 0.92, 0.95, 0.18, 1, 0.22);
  const spur = 0.045 * spurW;
  const atem = 0.35 + 0.45 * sin(2 * PI * u - 0.4) * (1 - 0.3 * schnitt);
  p.fL = knoechel(0.083, 0.045, 0.24, 0.02 * schnitt * max(0, -spurW));
  p.fR = knoechel(-0.085, -0.07, -0.40, 0.03 * schnitt * max(0, spurW));
  p.haengt = 1;
  p.pel = [0.015 * greifen + 0.008 * schnitt * spurW, -0.042, -0.014];
  p.pelR = [0.20, 0.06 + 0.04 * schnitt * spurW, 0];
  p.tor = [0.32 + 0.035 * schnitt * (1 - hub), 0.45 * x + 0.07 * schnitt * spurW, -0.018 * schnitt * spurW];
  p.bru = [0.06 + 0.02 * schnitt * (1 - hub), 0.14 * x + 0.04 * schnitt * spurW, 0];
  p.cL = [0.02 * greifen, 0.08 * greifen];
  p.cR = [0.045 * schnitt * (1 - hub), 0.09 * schnitt];
  p.hL = [zwischen(0.17, x - 0.064 * sin(a), greifen), zwischen(0.58, y + 0.037, greifen), zwischen(0.15, z - 0.064 * cos(a), greifen), 1];
  p.tr = { at: [zwischen(-0.15, -0.021 + spur, schnitt), 0.63 + 0.046 * hub * schnitt, 0.145 + 0.039 * schnitt, 1],
    r: [2.12 - 0.73 * (1 - schnitt), 0, 0], m: 1, gR: 0 };
  p.eL = [1, -0.38, -0.26]; p.eR = [-1, -0.38, -0.26];
  atme(p, atem);
  becken(p, p.pel[1], 0.995, 0.002);
  schau(p, [x + 0.35 * spur, y, z], 0.89);
}

export function fischerei(once) {
  once('angeln', 13.6, BISS / FANG.length, angeln, { neu: 1, n: 201 });
  once('ausnehmen', 4.1, 0.33, ausnehmen, { neu: 1, n: 85 });
}
