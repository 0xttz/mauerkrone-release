import { houseDoor, PORTALE } from '../data/tageslauf.js';
import { setAnim, slide } from './move.js';

// Use the threshold's local +Z, not the navigation tile in front of the house.
function depth(b, x, z) {
  switch (b.rot) {
    case 1: return x - b.cx;
    case 2: return b.cz - z;
    case 3: return b.cx - x;
    default: return z - b.cz;
  }
}

function crossing(b, order, door) {
  if (order?.[0] !== 'in' || order[5] !== b.id || order[3] != null || order[4] != null) return false;
  if (door.vor && Math.abs(side(b, order[1], order[2]) - door.x) > 0.01) return false;
  return depth(b, order[1], order[2]) <= (door.vor ?? door.z + 0.7) + 0.01;
}

function side(b, x, z) {
  switch (b.rot) {
    case 1: return b.cz - z;
    case 2: return b.cx - x;
    case 3: return z - b.cz;
    default: return x - b.cx;
  }
}

// Ein Ruf vom Dorfplatz kann beim Aufbruch schon das nächste Ziel setzen.
// Erst die Tür und ihre Stufen verlassen, dann zur Straße abbiegen.
export function vorplatz(w, u, b) {
  const d = PORTALE[b?.t];
  if (!d || Math.abs(side(b, u.x, u.z) - d.x) > 0.01 || depth(b, u.x, u.z) >= d.z + d.stufen[0] + 0.1) return false;
  u.q.unshift(['in', ...w.toWorld(b, d.x, d.vor), null, null, b.id]);
  return true;
}

export function leavingHouse(u, b) {
  const door = houseDoor(b), step = u.q[0];
  return u.inb === b.id && crossing(b, step, door) && depth(b, step[1], step[2]) > door.z;
}

// Hold the next resident behind the wall until the previous person has cleared the opening.
export function exitBlocked(w, u, b, urgent = false) {
  const door = houseDoor(b);
  return w.some(u.x, u.z, urgent ? 0.5 : 4, q => {
    if (q === u || q.u !== 'civ' || q.inside || q.rm || q.wait > w.t) return false;
    const step = q.q[0];
    // In a fire, follow closely without waiting for anyone still outside.
    if (urgent) return q.inb === b.id && (step?.[0] === 'go' || step?.[0] === 'loesch' || crossing(b, step, door));
    // The porch is a single lane. Someone on the final approach has right of way.
    if (step?.[0] === 'go') return crossing(b, q.q[1], door);
    // At a shared portal the previous worker can still be waiting on the last
    // step for a path into the street. Let them clear it before the next exit.
    if (door.vor && q.job === b.id && q.inb === b.id && (!step || step[0] === 'near') &&
        Math.abs(side(b, q.x, q.z) - door.x) < 0.36 && Math.abs(depth(b, q.x, q.z) - door.vor) < 0.36) return true;
    return crossing(b, step, door) || (q.inb === b.id && step?.[0] === 'hide');
  });
}

export function throughHouse(w, u, b, order, speed) {
  const door = houseDoor(b);
  if (!crossing(b, order, door)) return null;
  const approach = depth(b, u.x, u.z), exit = u.inb === b.id && depth(b, order[1], order[2]) > door.z;
  if (!exit && w.some(u.x, u.z, 0.7, q => {
    if (q === u || q.u !== 'civ' || q.inside || q.rm || !crossing(b, q.q?.[0], door)) return false;
    const other = depth(b, q.x, q.z);
    return other < approach || (other === approach && q.id < u.id);
  })) {
    setAnim(w, u, 'idle');
    return false;
  }
  const done = slide(w, u, order[1], order[2], speed, null, u.carry ? 'carry' : 'walk');
  // One stride over each stone riser, including the two steps of the high timber house.
  const z = depth(b, u.x, u.z) - door.z;
  const step = edge => Math.max(0, Math.min(1, (edge + 0.10 - z) / 0.20));
  const lift = door.stufen ? door.stufen.reduce((h, edge) => h + step(edge), 0) / door.stufen.length
    : door.y > 0.2 ? (step(0.54) + step(0.34)) / 2 : step(0.34);
  const ground = w.hAt(u.x, u.z);
  u.y = ground + (b.y + door.y - ground) * lift;
  return done;
}
