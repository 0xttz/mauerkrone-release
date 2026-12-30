import { hash2 } from '../core/rng.js';
import { MASSE } from './figures/uebergang.js';

const infantry = new Set(['militia', 'archer', 'xbowman', 'pavisier', 'spearman', 'pikeman', 'halberdier', 'maceman',
  'swordsman', 'ranger', 'javelin', 'axeman', 'bandit', 'poacher']);

function profile(id, seed) {
  const base = MASSE.mensch;
  const response = 0.69 + 0.57 * hash2(id, 17, 81);
  const turn = 0.84 + 0.32 * hash2(id, 7, 46);
  return {
    w: base.w * response, wy: base.wy * turn, dreh: base.dreh * (0.5 + 0.5 * turn), kehr: base.kehr,
    lean: 0.72 + 0.56 * hash2(id, 9, 97),
    // Torch sockets in sturm-feuer.js are bound to the original stature.
    scale: ((seed * 997) | 0) % 5 === 0 ? 0.97 + 0.06 * seed : 1 + 0.08 * (seed - 0.5) + 0.05 * (hash2(id, 5, 23) - 0.5),
  };
}

// FigureView advances the feet by visible distance divided by model size.
// Vary the body's response, never the clip clock or the simulated route.
export function footfall(u, m, T, pose) {
  if (!infantry.has(u.u)) return;
  const stride = m.stride ??= profile(u.id, m.seed);
  const moving = m.will === 'walk' || m.will === 'run';
  // Keep the standard response until a soldier has turned or finished dressing the line.
  const aligning = u.vb && (Math.abs(m.vd) > 2 || m.an === 'seitL' || m.an === 'seitR' || m.an === 'rueck');
  const ordinary = !aligning && !pose && !u.up && !u.lk && !u.cl && !u.crew && !u.carry && !u.tg &&
    !u.under && !u.inside && !m.turm && !m.fest && !m.li && u.hp > u.mhp * 0.35 &&
    (moving || m.will === 'idle' || m.will === 'guard');
  if (!ordinary) {
    if (m.M === m.stride) m.M = MASSE.mensch;
    return;
  }
  m.M = stride;
  // Match the first step to the slower bodies as they leave a stationary pose.
  if (moving && (m.an === 'idle' || m.an === 'guard') && T - u.at < 1.1 * MASSE.mensch.w / stride.w) m.will = m.an;
}
