// The regular guard carries the point across the file from the right hip.
// Check the occupied corridor once per simulation tick, independent of render order.
export function raisePike(w, u, m) {
  if (!u.vb || u.up || u.sc || u.anim !== 'guard' || m.an !== 'guard') return false;
  if (m.pikeTick !== w.t) {
    m.pikeTick = w.t;
    const s = Math.sin(u.yaw), c = Math.cos(u.yaw);
    const blocked = w.some(u.x + 1.25 * s, u.z + 1.25 * c, 1.05, ally => {
      if (ally.u !== 'swordsman' || ally.pl !== u.pl || ally.up || ally.rm || ally.inside || ally.under) return false;
      const dx = ally.x - u.x, dz = ally.z - u.z, forward = dx * s + dz * c;
      if (forward < 0.4 || forward > 2.08) return false;
      const across = dx * c - dz * s;
      const height = u.y + 0.58 + 0.20 * forward - ally.y;
      return height > 0.28 && height < 1.02 && Math.abs(across - (0.17 * forward - 0.15)) < 0.26;
    });
    // Let a passing gap settle before lowering. Attacks always take priority.
    if (blocked) m.pikeUntil = w.t + 3;
  }
  return w.t < m.pikeUntil;
}
