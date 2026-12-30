// Griffe an Zerwirktisch, Wabenschüssel, Kessel und Trog.
import { K } from './rig.js';
import { knoechel, becken } from './bewegung.js';
import { schau, atme, EIGEN } from './arbeit-schlag.js';

const { PI, sin, cos, min, max, abs } = Math;
const weich = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };

function stand(p, ziel, tief = 0, seite = 0, atem = 0, fussRoll = 0) {
  const reck = max(0, fussRoll), neig = max(0, -fussRoll);
  p.fL = knoechel(0.083, 0.045, 0.24, reck * 0.14 - neig * 0.02);
  p.fR = knoechel(-0.085, -0.07, -0.40, reck * 0.14 + max(0, tief) * 0.05 + neig * 0.04);
  p.haengt = 1;
  p.pel = [0.061 * seite, -0.039 - 0.15 * tief + 0.012 * reck, -0.019 - 0.042 * tief];
  p.pelR = [0.15 + 0.36 * tief - 0.06 * reck, 0.24 * seite, -0.12 * seite];
  p.tor = [0.22 + 0.17 * tief - 0.08 * reck, 0.48 * seite, -0.24 * seite];
  p.bru = [0.055 + 0.025 * tief - 0.04 * reck, 0.07 * seite, -0.04 * seite];
  p.cL = [0.028 * max(0, -seite) + 0.02 * reck, 0.06 + 0.04 * max(0, tief) - 0.02 * seite];
  p.cR = [0.028 * max(0, seite) + 0.02 * reck, 0.06 + 0.04 * max(0, tief) + 0.02 * seite];
  p.eL = [1, -0.38, -0.26]; p.eR = [-1, -0.38, -0.26];
  atme(p, atem);
  becken(p, p.pel[1], 0.995, 0.002); schau(p, ziel, 0.87);
}

// Gezielter Haut-Abziehzug mit Schulter- und Rumpfdrehung statt Scheibenwischer.
function abziehen(p, u) {
  const zug = K(u, 0, 0.95, 0.11, 1.0, [0.54, 'i'], -1.0, 0.65, -0.92, [0.91, 'o'], 0.95, 1, 0.95);
  const hub = K(u, 0, 0.08, 0.09, 0, 0.56, 0, 0.66, 1.0, 0.86, 0.90, 0.95, 0.08, 1, 0.08);
  const atem = K(u, 0, 0.82, 0.12, 0.90, 0.54, 0.06, 0.68, 0.25, 0.90, 0.85, 1, 0.82);
  const seite = 0.22 * zug;
  stand(p, [-0.038 + 0.078 * zug, 0.575, 0.33], 0.03 * (1 - hub), seite, atem, -0.35 * (1 - hub));
  p.cR[0] += 0.055 * (1 - hub);
  p.hL = [0.118, 0.636 + 0.023 * hub, 0.33, 1];
  p.tr = { at: [-0.038 + 0.078 * zug, 0.653 + 0.04 * hub, 0.171, 1],
    r: [1.907, 0, 0], m: 1, gR: 0 };
}

// Echtes Hineinlehnen mit Körpergewicht, kurzes Halten am Druckpunkt, Ausatmen beim Lösen.
function pressen(p, u) {
  const druck = K(u, 0, 0, 0.14, 0.06, [0.44, 'i'], 1.0, 0.62, 0.96, [0.88, 'o'], 0.0, 1, 0);
  const schub = K(u, 0, 0, 0.28, 0.85, 0.48, 0.40, 0.60, -0.80, 0.84, 0, 1, 0);
  const atem = K(u, 0, 0.25, 0.18, 0.92, 0.46, 0.80, 0.66, 0.06, 0.90, 0.25, 1, 0.25);
  stand(p, [0, 0.515, 0.34], druck * 0.19, 0.04 * schub, atem, -0.5 * druck);
  p.cL[0] -= 0.04 * druck; p.cR[0] -= 0.04 * druck;
  p.cL[1] += 0.08 * druck; p.cR[1] += 0.08 * druck;
  p.hL = [0.046, 0.62 - 0.086 * druck, 0.344 + 0.017 * schub, 1];
  p.hR = [-0.046, 0.62 - 0.086 * druck, 0.344 - 0.017 * schub, 1];
}

// Beim Melken stehen die beiden Eimer rechts und links am Joch. An der Kufe
// kommt der Schweinehirt schon mit dem Eimer in der Hand an.
function giessen(s) {
  return (p, u) => {
    const v = min(u, 1 - u), auf = weich((v - 0.105) / 0.23), kipp = weich((v - 0.30) / 0.12);
    const tief = s ? 1 - auf : 0, a = kipp * 1.94;
    const x = s ? s * (0.315 - 0.274 * auf) : -0.16 * (1 - auf);
    const y = s ? 0.069 + 0.603 * auf : 0.254 + 0.28 * auf;
    const z = s ? 0.012 + 0.283 * auf : 0.12 + 0.136 * auf;
    // Spürbares Eimer-Gewicht beim Anheben und Gegengewicht der freien Schulter/Hüfte.
    const hebLast = s ? auf * (1 - kipp) : (1 - auf) * 0.65;
    const atem = K(u, 0, 0.2, 0.22, 0.90, 0.48, 0.65, 0.66, 0.12, 0.88, 0.35, 1, 0.2);
    const gegen = s ? s * (tief + 0.16 * hebLast) : 0.14 * hebLast;
    stand(p, [x, y, z], tief + 0.04 * hebLast, gegen, atem, -0.35 * kipp);
    if (s < 0) { p.cR[0] -= 0.04 * hebLast; p.cL[0] += 0.055 * hebLast; }
    else if (s > 0) { p.cL[0] -= 0.04 * hebLast; p.cR[0] += 0.055 * hebLast; }
    else { p.cR[0] -= 0.045 * hebLast; p.cL[0] += 0.04 * hebLast; }
    const griff = (seite) => {
      const nah = s ? seite === s : seite < 0;
      const r = nah ? (s ? 0.171 : 0.155) * (1 - auf) : 0;
      const at = [x + 0.067 * auf * seite, y + cos(a) * r, z + sin(a) * r, 1];
      if (!nah) {
        const an = weich((auf - 0.45) / 0.55);
        return [(1 - an) * 0.115 * seite + at[0] * an, (1 - an) * 0.46 + at[1] * an, 0.15 * (1 - an) + at[2] * an, 1];
      }
      return at;
    };
    p.hL = griff(1); p.hR = griff(-1);
    p.tr = { at: [x, y, z, 1], r: [a, 0, 0], m: 1, gR: null };
    // Der Guss läuft senkrecht ab der gekippten Vorderkante und endet im Kessel.
    const strahl = weich((u - 0.366) / 0.055) * (1 - weich((u - 0.56) / 0.066));
    p.x1 = { at: [x, y - 0.067 * sin(a) + 0.067 * cos(a), z + 0.067 * sin(a) + 0.067 * cos(a), 1], m: 1, s: (s ? 0.54 : 0.83) * strahl };
    if (s) p.x3 = { at: [x, y + 0.043 * cos(a), z + 0.043 * sin(a), 1], r: [a, 0, 0], m: 1, s: 1 - weich((u - 0.356) / 0.11) };
  };
}

// Beim Pflücken bleibt der Bügel in der Linken. Einzelne Früchte folgen dem
// rechten Griff bis zur Öffnung. Beim Rebschnitt steht der Korb schon unter
// der Traube, während das Messer den Stiel quer durchtrennt.
const zwischen = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function pfluecke(ziel, schnitt = false, tief = 0) {
  return (p, u) => {
    const hin = weich((u - 0.045) / 0.285), ab = weich((u - 0.40) / 0.30), weg = weich((u - 0.77) / 0.225);
    const halten = hin * (1 - weg), hoch = hin * (1 - ab);
    const korb = schnitt ? [0.038, 0.467, 0.263] : [0.108, 0.471, 0.192];
    const hand = zwischen([0.175, 0.465, 0.10], korb, halten);
    // Kleines Nachwippen des linken Korbarms erst nach dem Fang-Prüffenster beim Einlegen.
    const wippT = schnitt ? (u - 0.71) / 0.13 : (u - 0.84) / 0.13;
    if (wippT > 0 && wippT < 1) hand[1] -= 0.014 * sin(PI * wippT) * (1 - 0.35 * wippT);
    const ruhe = [-0.143, 0.44, 0.12], innen = [korb[0], korb[1] - 0.078, korb[2] + 0.037];
    let frucht;
    if (schnitt) {
      // Die Schneide liegt zwischen 0,04 und 0,205 vor dem Griff.
      const zug = weich((u - 0.31) / 0.19), punkt = [-0.138 + 0.134 * zug, ziel[1] + 0.04, ziel[2] - 0.128];
      p.hR = [...zwischen(ruhe, punkt, hin * (1 - weich((u - 0.54) / 0.41))), 1];
      p.tr = { r: [1.50, 0.28, 0], m: 1, gR: 0 };
      frucht = zwischen(ziel, innen, weich((u - 0.485) / 0.205));
    } else {
      const greifen = [ziel[0], ziel[1] + 0.019, ziel[2] - 0.040];
      const los = [innen[0], korb[1] + 0.089, innen[2] - 0.04];
      const rechts = zwischen(zwischen(zwischen(ruhe, greifen, hin), los, ab), ruhe, weg);
      rechts[2] += 0.055 * sin(PI * ab);
      // Kurzes Zupfen am Zweig, Hand und Frucht bewegen sich gemeinsam.
      const zupf = u > 0.33 && u < 0.43 ? sin(PI * (u - 0.33) / 0.10) : 0;
      rechts[1] -= 0.013 * zupf; rechts[2] -= 0.008 * zupf;
      p.hR = [...rechts, 1];
      const trage = [rechts[0], rechts[1] - 0.019, rechts[2] + 0.040];
      frucht = zwischen(u < 0.33 ? ziel : trage, innen, weich((u - 0.70) / 0.126));
    }
    const istHoch = ziel[1] > 0.78 ? hoch * 0.75 : 0;
    const atem = K(u, 0, 0.22, 0.30, 0.85, 0.55, 0.45, 0.82, 0.12, 1, 0.22);
    stand(p, frucht, tief * hoch, -0.22 * hoch, atem, istHoch);
    p.hL = [...hand, 1]; p.tl = { r: [0, 0, 0], m: 1, gR: 0 };
    // Vor dem Griff steckt das Stück im Laub, nach dem Fall im gefüllten Korb.
    const s = weich((u - 0.17) / 0.13) * (1 - weich((u - (schnitt ? 0.68 : 0.81)) / 0.06));
    p.x1 = { at: [...frucht, 1], m: 1, s };
  };
}

export function hofarbeit(loop, once) {
  loop('apfelPfluecken', 1.6, pfluecke([-0.08, 0.893, 0.287]), { neu: 1, n: 40, hit: 0.40 });
  loop('doldenPfluecken', 1.6, pfluecke([-0.08, 0.817, 0.281]), { neu: 1, n: 40, hit: 0.40 });
  loop('traubeSchneiden', 2.4, pfluecke([0.03, 0.645, 0.287], true), { neu: 1, n: 48, hit: 0.485 });
  loop('doldenLesen', 2.4, pfluecke([-0.08, 0.493, 0.403], false, 0.32), { neu: 1, n: 48, hit: 0.40 });
  loop('abziehen', 1.4, abziehen, { neu: 1, n: 36, hit: 0.5, eigen: EIGEN });
  loop('wabenPressen', 1.15, pressen, { neu: 1, n: 28, hit: 0.5, eigen: EIGEN });
  for (const [id, s] of [['milchRechts', -1], ['milchLinks', 1], ['trogFuellen', 0]])
    once(id, s ? 2.6 : 5.2, 0.45, giessen(s), { neu: 1, n: 65 });
}
