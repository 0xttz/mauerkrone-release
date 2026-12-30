import { TER } from '../data/terrain.js';

// Keep a clear tile on all four sides, including the ends of the trestles.
function ground(w, x, z, rot) {
  const across = rot & 1, left = x - (across ? 0.5 : 2), back = z - (across ? 2 : 0.5);
  const right = left + (across ? 1 : 4), front = back + (across ? 4 : 1);
  if (!w.inside(left - 1, back - 1, 1) || !w.inside(right, front, 1)) return null;
  let low = Infinity, high = -Infinity;
  for (let b = back - 1; b <= front; b++) for (let a = left - 1; a <= right; a++) {
    const i = w.idx(a, b), t = w.map.ter[i];
    if (w.occ[i] || w.wk[i] || w.nav.solid[i] || w.moat[i] || w.pitch[i] || w.treeAt[i] >= 0 ||
        w.schutt?.[i] || t === TER.DEEP || t === TER.SHALLOW || t === TER.MARSH) return null;
    if (a < left || a >= right || b < back || b >= front) continue;
    if (w.trail[i] > 90 || t === TER.DIRT || w.map.dep[i]) return null;
    const j = b * (w.N + 1) + a, h = w.h, k = j + w.N + 1;
    low = Math.min(low, h[j], h[j + 1], h[k], h[k + 1]);
    high = Math.max(high, h[j], h[j + 1], h[k], h[k + 1]);
  }
  if (low < -0.25 || high - low > 0.2) return null;
  // Leave both approaches to every nearby gate clear, even through an open gate.
  for (const gate of w.blds) {
    if (!gate.gate || Math.abs(gate.cx - x) > 10 || Math.abs(gate.cz - z) > 10) continue;
    const dx = gate.rot & 1 ? 4 : 1, dz = gate.rot & 1 ? 1 : 4;
    if (left < gate.x + gate.w + dx && right > gate.x - dx &&
        back < gate.z + gate.d + dz && front > gate.z - dz) return null;
  }
  return (low + high) / 2;
}

// Prefer the face of the keep. In a narrow yard turn lengthwise before
// looking farther out. Reserve the middle three tiles in front of the door.
function sites(offsets) {
  const row = depth => offsets.map(offset => [offset, depth, 0]);
  return [...row(6), [3, 7.5, 1], [-3, 7.5, 1], ...row(7), ...row(8)];
}
const entrance = sites([3.5, -3.5]), sides = sites([0.5, -1.5, 2.5, -3.5]);

export function feastTable(w, p) {
  if (!p.alive || !(p.feast?.end > w.t)) return null;
  const keep = w.bld(p.keep);
  if (!keep || keep.pl !== p.id || keep.prog < 1 || keep.gone) return null;
  for (const turn of [0, 1, 3, 2]) {
    const face = { cx: keep.cx, cz: keep.cz, rot: (keep.rot + turn) & 3 };
    for (const [offset, depth, quarter] of turn ? sides : entrance) {
      const [x, z] = w.toWorld(face, offset, depth), rot = (face.rot + quarter) & 3;
      const y = ground(w, x, z, rot);
      if (y === null) continue;
      // Do not cross a wall or a building to reach a level patch farther out.
      let clear = true;
      for (let d = 5; d < depth - 1; d++) {
        const i = w.idx(...w.toWorld(face, Math.trunc(offset), d));
        if (w.occ[i] || w.wk[i] || w.nav.solid[i] || w.moat[i]) clear = false;
      }
      if (clear) return { x, y, z, rot };
    }
  }
  return null;
}
