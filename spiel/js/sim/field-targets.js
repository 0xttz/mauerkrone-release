import { SCHLACHT } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';

export function centre(units) {
  let x = 0, z = 0;
  for (const u of units) { x += u.x; z += u.z; }
  return { x: x / units.length, z: z / units.length };
}

// Riders follow the archer company. Only switch targets if a formed pike
// front bars the direct charge and another visible company has a clear lane.
export function flankArchers(w, v, defenders, bows, target) {
  if (!target.vb || !bows.some(u => u.vb && u.vb !== target.vb)) return target;
  const guards = defenders.filter(u => !UNITS[u.u].rng);
  const half = 2 * SCHLACHT.ABSTAND.dicht * SCHLACHT.ROSS;
  function corridor(rank, width) {
    const end = centre(rank);
    const dx = end.x - v.mx, dz = end.z - v.mz, length = Math.hypot(dx, dz);
    return u => {
      const x = u.x - v.mx, z = u.z - v.mz, along = x * dx + z * dz;
      return along > 0 && along < length * length && Math.abs(x * dz - z * dx) < width * length;
    };
  }
  const direct = corridor(bows.filter(u => u.vb === target.vb), half);
  const pikes = guards.filter(u => UNITS[u.u].vsMount && direct(u));
  if (pikes.length < SCHLACHT.REST) return target;
  const front = Math.cos(SCHLACHT.WINKEL.front * Math.PI / 180);
  const blocked = w.vb.some(rank => {
    if (rank.pl !== 0 || rank.spiess < SCHLACHT.SPIESS.anteil || !rank.dicht || rank.zh < SCHLACHT.FRONT.ab ||
        !['steht', 'gedraenge', 'sammelt'].includes(rank.ph)) return false;
    const sx = Math.sin(rank.yaw), sz = Math.cos(rank.yaw);
    return pikes.filter(u => u.vb === rank.id && (v.mx - u.x) * sx + (v.mz - u.z) * sz >
      Math.hypot(v.mx - u.x, v.mz - u.z) * front).length >= SCHLACHT.REST;
  });
  if (!blocked) return target;
  // Leave the outside files room to pass without engaging the screen.
  const clearance = half + SCHLACHT.LEINE.rand + SCHLACHT.NAHKAMPF;
  for (const id of new Set(bows.map(u => u.vb))) {
    if (!id || id === target.vb) continue;
    const rank = bows.filter(u => u.vb === id);
    if (rank.length >= SCHLACHT.MIN && !guards.some(corridor(rank, clearance))) return rank[0];
  }
  return target;
}

// Vorbereitete Schnittstelle für künftigen Tross & Munitionswagen im Rücken des Gegners.
// Solange w.mission.tross leer/null ist, liefert die Funktion sauber null.
export function findTrossTarget(w, v) {
  const tross = w.mission?.tross?.[1 - v.pl];
  return tross && tross.hp > 0 ? tross : null;
}
