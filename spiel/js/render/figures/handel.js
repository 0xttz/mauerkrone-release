// Ein gemeinsamer Griffpunkt für die beiden Personen auf dem Jahrmarkt.
// Das Paket liegt von der Ankunft an mit der Vorderseite zum Kunden.
import { B, add, app, eul, mixR, mul, sc, sub } from './rig.js';
import { drehung, greife, mix, ort, setze } from './handziel.js';
import { GRIFF } from '../../data/gewerke.js';

const tiefe = { apple: 0.075, fish: 0.082, robe: 0.045, honey: 0.065 };
const um = eul([0, Math.PI, 0]);

export function handelsgriff(P, { gibt, u, v, t, gut }, x, y, z, yaw, k) {
  const R = drehung(P, B.HND), rand = [0, 0, tiefe[gut] ?? 0.062];
  const mitte = add(ort(P, B.HND), app(R, rand));
  const ausgang = gibt ? mul(R, um) : R;
  let ziel = mitte, lage = ausgang;
  if (v && Math.hypot(u.x - v.x, u.z - v.z) < 0.84) {
    const f = Math.max(0, Math.min(1, (GRIFF / 2 - Math.abs(t - GRIFF / 2)) / 2.45));
    const s = f * f * (3 - 2 * f);
    const dx = (u.x + v.x) / 2 - x, dz = (u.z + v.z) / 2 - z;
    const c = Math.cos(yaw), b = Math.sin(yaw), a = (gibt ? v : u).yaw - yaw;
    const punkt = sc([c * dx - b * dz, (u.y + v.y) / 2 + 0.59 - y, b * dx + c * dz], 1 / k);
    const d = eul([0, a, 0]);
    for (const i of [-1, 1]) {
      const griff = [i * (gut === 'honey' ? 0.07 : 0.107), 0, -0.053];
      greife(P, i > 0, add(punkt, sc(app(d, griff), (gibt ? -1 : 1) / k)), s);
    }
    ziel = mix(mitte, punkt, s);
    // Am Übergabepunkt ist das Paket unabhängig von der Körpergröße.
    lage = mixR(ausgang, d, s).map(r => r * (1 + s * (1 / k - 1)));
  }
  setze(P, B.HND, lage, sub(ziel, app(lage, rand)));
}
