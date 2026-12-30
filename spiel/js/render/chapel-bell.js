import { GLOCKE } from '../data/preussen/karten-kap2.js';
import { G } from '../sim/preussen-glocke.js';

// Both chapter cues save a deadline on the same tick as bell_church.
// The last series uses a different deadline once it falls silent.
export function bellAge(w, b, alpha) {
  const g = w.flags?.g;
  if (!g || w.mission?.id !== 'mb2' || b.pl !== 0 || b.t !== 'chapel') return -1;
  const [x, z] = GLOCKE;
  if (x < b.x || x >= b.x + b.w || z < b.z || z >= b.z + b.d) return -1;
  const row = g.reihe;
  if (row?.n) return row.aus ? -1 : w.t + alpha - (row.bis - 18);
  if (!g.schlaege || !g.blick) return -1;
  return w.t + alpha - (g.blick - G.blick);
}

export function bellPose(age, clapper) {
  if (age < 0 || age >= 18) return [0, clapper ? -0.105 : 0, 0];
  const decay = (1 - (age / 18) ** 2) ** 2;
  const tilt = 0.32 * decay * Math.sin(age * 0.5);
  if (!clapper) return [0, 0, tilt];
  // The shorter pendulum swings from the crown, below the rotating axle.
  const swing = tilt - 0.45 * decay * Math.sin(age * 0.71);
  return [0.105 * Math.sin(tilt), -0.105 * Math.cos(tilt), swing];
}
