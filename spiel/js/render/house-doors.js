import { ANIM } from '../data/kinds.js';
import { hatSchwingtuer, PORTALE, TUEREN } from '../data/tageslauf.js';

// Simulation ticks. The walk out from the back of the doorway takes three ticks.
const OPEN = 3, PUSH = 2.15, HOLD = 4, CLOSE = 8, REACH = 1.1, STRIDE = 0.175;

function phase(door, time) {
  return Math.max(0, Math.min(1, (time - door.start) / door.duration, 1 - (time - door.last - HOLD) / CLOSE));
}

export class HouseDoors {
  active = new Map();
  opening = new Map();

  // Sample the whole town once per tick, independent of camera culling.
  update(view) {
    const w = view.world, t = w.t;
    if (this.tick === t || !w.units) return;
    if (t < this.tick) this.active.clear();
    this.opening.clear();
    const fresh = this.tick === undefined || t < this.tick || t - this.tick > 1;
    this.tick = t;
    for (const [id, door] of this.active) {
      // Recheck the remaining steps until contact. A stopped or interrupted
      // approach must never open the door on its own.
      door.pending = null;
      if (door.start > t || t - door.last >= HOLD + CLOSE) this.active.delete(id);
    }
    for (const u of w.units) {
      if (u.rm || u.hp <= 0) continue;
      const step = u.q?.[0], into = step?.[0] === 'in' && step[5];
      const id = into || u.inb;
      if (!id || step?.[0] === 'do') continue;
      // Porch seats use an 'in' order with a fixed yaw or height.
      if (into && step[3] != null) continue;
      // A save just after entry still has the tick when the resident went idle.
      if (u.inside && (!fresh || step?.[0] !== 'hide' || u.anim !== 'idle' || !u.at || t - u.at >= HOLD + CLOSE - 1)) continue;
      const b = w.bld(id);
      if (!hatSchwingtuer(b) || b.prog < 1) continue;
      if (into && step[4] != null && !TUEREN[b.t]) continue;
      const r = view.record(b), sill = r.q.anchors.houseDoor?.[0];
      if (!sill) continue;
      const dx = u.x - b.cx, dz = u.z - b.cz;
      const x = dx * r.c - dz * r.s - sill.x, z = dx * r.s + dz * r.c - sill.z;
      if (x * x + z * z > REACH * REACH) continue;
      // Only a crossing on the centre line opens a church. The priest
      // and the people sheltering at either side use the same porch.
      if (PORTALE[b.t] && Math.abs(x) > 0.08) continue;
      if (!PORTALE[b.t] && Math.abs(x) > Math.max(0.45, (sill.w || 0.5) * 0.9)) continue;
      let leaving = u.inb === id && step?.[0] !== 'hide';
      if (into && step[1] != null && step[2] != null) {
        const tx = step[1] - b.cx, tz = step[2] - b.cz;
        const target = tx * r.s + tz * r.c - sill.z;
        leaving = leaving && target > 0;
        if (target > 0.71 && (!leaving || (!PORTALE[b.t] && z > 0.25))) continue;
      }

      const door = this.active.get(id);
      // A following resident can keep the door open from the porch.
      if (!leaving && z > 0.53 && (!door || t > door.last + HOLD)) continue;
      if (door && door.start <= t && !fresh && t <= door.last + HOLD) {
        door.last = t;
        continue;
      }

      // Recover the swing from the route on load or after skipped ticks.
      const last = u.inside ? u.at - 1 : t;
      const duration = leaving ? OPEN : PUSH;
      // The visible stride trails the simulation. Align contact with the final step up.
      const start = leaving ? t - Math.round((z + 0.5) / STRIDE) : t + z / STRIDE + 0.5;
      const next = { start, last, duration, opener: leaving || u.inside || u.carry ? null : u.id };
      if (door) {
        // If the leaf will shut before the next hand arrives, only the
        // reach overlaps. A save can list the approaching resident first.
        const earlier = door.start < start ? door : next;
        const later = earlier === door ? next : door;
        if (later.start >= earlier.last + HOLD + CLOSE) {
          earlier.pending = later;
          this.active.set(id, earlier);
          if (later.opener) this.opening.set(later.opener, later);
          continue;
        }
        const previous = phase(door, t);
        if (previous > 0) {
          next.start = t - duration * Math.max(previous, phase(next, t));
          next.opener = null;
        } else if (door.start < start) {
          door.last = Math.max(last, door.last);
          if (door.opener) this.opening.set(door.opener, door);
          continue;
        }
        next.last = Math.max(last, door.last);
      }
      this.active.set(id, next);
      if (next.opener) this.opening.set(next.opener, next);
    }
  }

  reach(u, m, time) {
    const door = this.opening.get(u.id);
    if (!door || door.opener !== u.id || u.carry || u.inside) return;
    const t = time - door.start;
    // Keep the walk clock running while the arms blend into the push.
    if (t >= -1.9 && t < 0.55) return [ANIM.push, Math.max(0, time - m.anT) / 10];
  }

  angle(id, time) {
    const door = this.active.get(id);
    if (!door) return 0;
    const f = phase(door, time);
    return 1.45 * f * f * (3 - 2 * f);
  }
}
