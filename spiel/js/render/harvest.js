import { hash2 } from '../core/rng.js';
import { TPS } from '../data/balance.js';
import { CLIPS } from './figures/clips.js';

const strokes = new WeakMap();
const distanceSq = (p, x, z) => (p.x - x) ** 2 + (p.z - z) ** 2;

export function harvestYaw(u) {
  const stroke = strokes.get(u);
  if (stroke && stroke.at === u.at) return stroke.yaw;
}

// Pick a plant within reach, preferring the planned direction.
function target(plants, x, z, yaw, reach, reserved) {
  const tx = x + Math.sin(yaw) * reach, tz = z + Math.cos(yaw) * reach;
  let best = Infinity, plant;
  for (const p of plants) {
    if (reserved?.has(p)) continue;
    const score = (Math.sqrt(distanceSq(p, x, z)) - reach) ** 2 + 0.07 * distanceSq(p, tx, tz);
    if (score < best) { best = score; plant = p; }
  }
  return plant;
}

// The right hand sweeps outwards. Aim the throw at a tuft, even on bare soil.
export function sowWheat(w, b, field, alpha, put) {
  const clip = CLIPS.sow, swing = 0.85;
  for (const id of b.ws) {
    const u = w.unit(id), task = u?.q?.[0];
    if (u?.anim !== 'sow' || u.inb !== b.id || u.inside || task?.[0] !== 'do' || task[1] !== 'sow') continue;
    let stroke = strokes.get(u);
    if (stroke?.at !== u.at) {
      const p = target(field.P, u.x, u.z, u.yaw - swing, 0.85);
      stroke = { at: u.at, yaw: Math.atan2(p.x - u.x, p.z - u.z) + swing, p };
      strokes.set(u, stroke);
    }
    const time = (w.t + alpha - u.at) / TPS;
    const elapsed = time % clip.dur - clip.hit * clip.dur;
    // Stop scattering seed as the young green shoots give way to tall stalks.
    if (elapsed < 0 || elapsed >= 0.7 || b.ph === 1 && b.grow >= 0.5) continue;
    const c = Math.cos(stroke.yaw), s = Math.sin(stroke.yaw);
    const scale = 0.92 + 0.13 * ((u.sd ?? hash2(id, 3, 5)) * 7.77 % 1);
    const seed = u.at + Math.floor(time / clip.dur);
    for (let i = 0; i < 14; i++) {
      // Sample the hand from release to the end of the outward flick.
      const k = i / 13, age = elapsed - clip.dur * 0.04 * k;
      if (age < 0) break;
      const a = hash2(id, i, seed) * 2 * Math.PI, r = 0.19 * Math.sqrt(hash2(i, id, seed));
      const duration = 0.43 + 0.11 * hash2(i, id, seed + 1);
      const t = Math.min(1, age / duration);
      const side = (-0.236 - 0.13 * k) * scale, front = (0.247 - 0.15 * k) * scale;
      const x = u.x + c * side + s * front, z = u.z - s * side + c * front;
      const y = b.y + 0.05 + (1 - t) * (0.62 * scale - 0.05 + 3.2 * duration * age);
      put(x + (stroke.p.x + r * Math.cos(a) - x) * t, y, z + (stroke.p.z + r * Math.sin(a) - z) * t,
          a, Math.min(1, (0.7 - elapsed) * 12));
    }
  }
}
