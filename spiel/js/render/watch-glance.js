import { hash2 } from '../core/rng.js';

// Choose once per glance so two passing neighbours cannot flip the gaze.
function side(w, u, turn) {
  const c = Math.cos(u.yaw), s = Math.sin(u.yaw);
  let nearest = 5, direction = 0;
  for (const q of w.near(u.x, u.z, 5)) {
    if (q === u || !q.mil || q.hp <= 0 || q.rm || q.inside || q.under) continue;
    if (w.foe(u.pl, q.pl)) return 0;
    if (q.pl !== u.pl || q.up || q.crew || q.anim !== 'idle' || q.tg || q.path) continue;
    const dx = q.x - u.x, dz = q.z - u.z, d = dx * dx + dz * dz;
    const across = dx * c - dz * s;
    if (d >= nearest || Math.abs(across) < 0.36 || dx * s + dz * c < -0.3 || Math.abs(q.y - u.y) > 0.35) continue;
    nearest = d;
    direction = Math.sign(across);
  }
  return direction * (0.64 + 0.22 * hash2(u.id, turn, 51));
}

// T is simulation time in tenths of a second. Only the rendered pose turns.
export function watchGlance(w, u, m, T, camera, options) {
  if (u.anim !== 'idle' || m.will !== 'idle' || u.o || u.path || u.tg || u.aim || u.cd > 0 ||
      u.hp < u.mhp || u.rm || m.stube || Math.abs(m.ry) > 0.03 || Math.abs(m.vd) > 0.1 ||
      m.vx * m.vx + m.vz * m.vz > 0.001 || ((m.seed * 997) | 0) % 5 === 0) return 0;
  // In The Bell, sentry facing and playing dead are both part of the stealth puzzle.
  if (!camera || m.li || w.flags.g) return 0;
  if ((camera.x - m.x) ** 2 + (camera.y - m.y) ** 2 + (camera.z - m.z) ** 2 > 225 && !(T < m.watchEnd)) return 0;

  // Distribute consecutive recruits around the cycle before adding individual jitter.
  const phase = (u.id * 0.61803398875 + 0.07 * hash2(u.id, 3, 118)) % 1;
  const elapsed = T - u.at - 13 - 62 * phase;
  if (elapsed < 0) return 0;
  const period = 68 + 25 * hash2(u.id, 8, 2), turn = Math.floor(elapsed / period);
  const t = elapsed - turn * period - (turn ? 12 * hash2(u.id, turn, 27) : 0);
  const duration = 11 + 6 * hash2(u.id, turn, 13);
  if (t <= 0 || t >= duration) return 0;
  const start = u.at + turn * period;
  if (m.watchAt !== start) {
    m.watchAt = start;
    // Latch the view distance for this glance, even if the player zooms out or pauses.
    m.watchEnd = T + duration - t;
    m.watchSide = m.dt > 0 && t < 2 ? side(w, u, turn) : 0;
  }
  if (!m.watchSide) return 0;
  // A small pivot engages the existing planted-foot turn and head follow.
  const a = Math.min(1, t / 1.6, (duration - t) / 2.6);
  options.ry = m.watchSide * a * a * (3 - 2 * a);
  return options.ry * 0.04;
}
