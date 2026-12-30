// Die Wasserfläche liegt in Weltkoordinaten, die gebackene Haltung in
// Figurenkoordinaten. Nur der Schwimmer und der daran befestigte Faden
// müssen für den jeweiligen Standplatz über der Wasserlinie nachgeführt werden.
import { UFERZEIT } from '../../sim/gewerk.js';
import { WATER_Y } from '../../data/balance.js';
import { greife, setze } from './handziel.js';
import { B, pose, solve, eul } from './rig.js';
import { mische } from './bewegung.js';
import { FANG, rute, angeln, AB } from './arbeit-fisch.js';

const { min, max, sin, cos } = Math;
const weich = t => { t = min(1, max(0, t)); return t * t * (3 - 2 * t); };
export const RUTE_AB = 3.5, KORB_AN = 6.75, KORB_AB = 12;
export function wurfweite(w, b, k) {
  // Am flachen Ufer kann die Wasserlinie bei der kleineren Figur hinter
  // dem normalen Wurf liegen. Dann etwas weiter werfen.
  const s = sin(b.fy), c = cos(b.fy), normal = 1.22 * k;
  for (let d = normal; d < 3.2; d += 0.1) {
    const x = b.fx + d * s, z = b.fz + d * c;
    if (!w.inside(x, z, 1)) break;
    if (w.hAt(x, z) < WATER_Y - 0.045) return d;
  }
  return normal;
}

export function schwimmer(t, k, y, weit, ab = 0) {
  const { schwimmer: [x, h, z], zug } = rute(t, ab);
  return [x * k, h * k + (WATER_Y + 0.005 - y + 0.345 * k) * (1 - zug), z * k + (weit - 1.22 * k) * (1 - zug)];
}

// Nach dem Abbruch den Korb am Rand fassen, zum Wasser hin ausleeren
// und an derselben Stelle wieder absetzen. Hier liegen die beiden Griffe.
export function korbstand(t) {
  const hub = weich(min(t - KORB_AN, KORB_AB - t) / 1.3);
  const a = 1.74 * weich((t - 7.25) / 1.4) * (1 - weich((t - 9.15) / 1.55));
  return { y: 0.156 * hub, z: 0.27 + 0.02 * hub, a };
}

function wegstellen(A, k, P, clips) {
  const { t, f } = A, p = pose(), q = pose();
  angeln(p, f / FANG.length, weich(t / RUTE_AB));
  if (t <= RUTE_AB || f < AB) return solve(p, P);
  // Die rechte Hand löst sich erst jetzt von der Rute. Direkt zwischen
  // den Haltungen mischen, damit das Aufrichten über volle vier Takte läuft.
  p.hR = p.tr.at; p.tr = p.x1 = null;
  clips.hebF.f(q, 0.5);
  const K = korbstand(t);
  q.pel[2] += 0.050 * K.a / 1.74;
  for (const [h, s] of [['hL', 1], ['hR', -1]])
    q[h] = [s * 0.105 / k, (K.y + 0.085 * cos(K.a)) / k, (K.z + 0.085 * sin(K.a)) / k, 1];
  if (t <= KORB_AB) return solve(mische(p, q, weich((t - RUTE_AB) / (KORB_AN - RUTE_AB))), P);
  const oben = pose();
  clips.hebF.f(oben, 0);
  return solve(mische(q, oben, weich((t - KORB_AB) / (UFERZEIT - KORB_AB))), P);
}

export function angelbild(A, k, y, P, clips) {
  if (A.t != null) {
    // Beim Aufstehen bis zum laufenden Standbild der Person überblenden.
    // So treffen sich auch Kopf und Füße beim allerersten Schritt.
    const ende = A.f < AB ? RUTE_AB + 1.5 : UFERZEIT;
    if (A.t >= ende) return;
    const oben = A.t > ende - 1.5 && P.slice();
    wegstellen(A, k, P, clips);
    if (oben) {
      const f = weich(1 - (ende - A.t) / 1.5);
      for (let j = 0; j < P.length; j++) P[j] += (oben[j] - P[j]) * f;
    }
  }
  if (A.t == null && A.f < 0.19) {
    // Der Körper kommt vom Absetzen hoch. Die Rute bleibt bis zum Griff
    // auf den Gabeln, auch wenn die vorige Armhaltung noch nachwirkt.
    const { a, griff } = rute(A.f);
    setze(P, B.TR, eul([a, 0, 0]), griff);
    greife(P, false, griff, weich(A.f / 0.05) * (1 - weich((A.f - 0.14) / 0.05)));
  }
  if (A.t == null || A.t <= RUTE_AB) {
    const v = schwimmer(A.f, k, y, A.weit, weich((A.t || 0) / RUTE_AB));
    for (let j = 0; j < 3; j++) P[B.X1 * 12 + j * 4 + 3] = v[j] / k;
  }
}
