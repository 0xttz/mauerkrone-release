// Blick nach +z, linkes Rad bei +x. Der Umfang hängt nicht vom Schritt des Ochsen ab.
// Bei einer Kehre legt das äußere Rad einen weiteren Bogen zurück als das innere.
import { Q } from './fauna.js';
import { DYN, JE_LAGE, winkel } from './uebergang.js';

export const CZ = -1.15, RW = 0.30, SPUR = 0.318; // Achslage, Radius, halbe Spurweite
const { sin, cos, sqrt } = Math;

function drehe(P, rad, phi) {
  // Drehung um x durch die Nabe [x, RW, CZ]. Die Matrix wird erst nach dem
  // Mischen der Tierposen gesetzt, auch beim Wechsel vom letzten zum ersten Bild.
  const i = rad * 12, c = cos(phi), s = sin(phi);
  P[i] = 1; P[i + 1] = P[i + 2] = P[i + 3] = 0;
  P[i + 4] = 0; P[i + 5] = c; P[i + 6] = -s; P[i + 7] = RW * (1 - c) + CZ * s;
  P[i + 8] = 0; P[i + 9] = s; P[i + 10] = c; P[i + 11] = CZ * (1 - c) - RW * s;
}

export class Karrenraeder {
  constructor(weiche) { this.weiche = weiche; this.wagen = new Map(); }
  bild(slot, tick, x, z, yaw, size, hang, a, b, m) {
    const W = this.weiche, tafel = W.tafel;
    let r = this.wagen.get(slot);
    if (!r) {
      r = { x, z, yaw, links: 0, rechts: 0, platz: -1, tick };
      this.wagen.set(slot, r);
    }
    const dx = x - r.x, dz = z - r.z, w = winkel(yaw - r.yaw), mitte = r.yaw + w / 2;
    r.x = x; r.z = z; r.yaw = yaw; r.tick = tick;
    if (dx * dx + dz * dz < 1.5 ** 2 && size > 0) { // Versetzen zählt wie beim Gang nicht als Fahrt.
      const weg = (dx * sin(mitte) + dz * cos(mitte)) * sqrt(1 + hang * hang) / size;
      r.links = winkel(r.links + (weg - SPUR * w) / RW);
      r.rechts = winkel(r.rechts + (weg + SPUR * w) / RW);
    }
    if (r.platz < 0) {
      if (!r.links && !r.rechts) return -1; // abgestellter Wagen
      r.platz = tafel.nimm();
      if (r.platz < 0) return -1;
    }
    const P = tafel.haltung(r.platz);
    if (a >= DYN) P.set(tafel.haltung(a - DYN));
    else W.hole(a, b, m, P);
    drehe(P, Q.RAD, r.links);
    drehe(P, Q.RAD2, r.rechts);
    tafel.lagen.add(Math.floor(r.platz / JE_LAGE));
    return DYN + r.platz;
  }
  ende(tick) {
    for (const [slot, r] of this.wagen) if (r.tick !== tick) {
      if (r.platz >= 0) this.weiche.tafel.gib(r.platz);
      this.wagen.delete(slot);
    }
  }
}
