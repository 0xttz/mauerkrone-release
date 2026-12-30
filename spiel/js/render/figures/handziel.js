// Handziel für eine bereits gemischte Haltung (Knochentafel, ein Einzelbild).
import { B, J, add, sub, sc, app, mul, ik2, norm, dot, cross } from './rig.js';
import { LEN } from './gelenke.js';

export const mix = (a, b, t) => add(sc(a, 1 - t), sc(b, t));
export const drehung = (P, b) => {
  const k = b * 12;
  return [P[k], P[k + 1], P[k + 2], P[k + 4], P[k + 5], P[k + 6], P[k + 8], P[k + 9], P[k + 10]];
};
export const ort = (P, b, v = J[b]) => add(app(drehung(P, b), v), [P[12 * b + 3], P[12 * b + 7], P[12 * b + 11]]);
export function setze(P, b, R, x) {
  const t = sub(x, app(R, J[b]));
  for (let i = 0; i < 3; i++) {
    const o = 12 * b + 4 * i;
    P[o] = R[3 * i]; P[o + 1] = R[3 * i + 1]; P[o + 2] = R[3 * i + 2]; P[o + 3] = t[i];
  }
}

// Die vorhandene Verdrehung von Ärmel und Handgelenk mitnehmen.
// Nur die Längsrichtung an den neuen Ellbogen bzw. Griff anpassen.
function folgen(R, v) {
  const a = norm([-R[1], -R[4], -R[7]]), b = norm(v), [x, y, z] = cross(a, b), d = 1 + dot(a, b);
  if (d < 1e-6) return mul(R, [1, 0, 0, 0, -1, 0, 0, 0, -1]);
  return mul([
    1 - (y * y + z * z) / d, x * y / d - z, x * z / d + y,
    x * y / d + z, 1 - (x * x + z * z) / d, y * z / d - x,
    x * z / d - y, y * z / d + x, 1 - (x * x + y * y) / d,
  ], R);
}

// ziel = Faustmitte im Modellraum. f = Anteil des Griffs an der Haltung.
export function greife(P, links, ziel, f, richtung = [links ? 0.8 : -1, -0.8, -0.25]) {
  if (f <= 0) return;
  const [U, F, H] = links ? [B.UAL, B.FAL, B.HAL] : [B.UAR, B.FAR, B.HAR];
  const schulter = ort(P, U), ellbogen = ort(P, F), hand = ort(P, H, add(J[H], [0, -LEN.FAUST, 0]));
  const pol = mix(norm(sub(ellbogen, schulter)), app(drehung(P, B.BRU), richtung), f);
  const { k, e } = ik2(schulter, mix(hand, ziel, f), LEN.UPPER, LEN.FORE + LEN.FAUST, pol, 1);
  const oben = folgen(drehung(P, U), sub(k, schulter)), unten = folgen(drehung(P, F), sub(e, k));
  const faust = folgen(drehung(P, H), sub(e, k));
  setze(P, U, oben, schulter);
  setze(P, F, unten, k);
  setze(P, H, faust, add(k, app(unten, [0, -LEN.FORE, 0])));
}
