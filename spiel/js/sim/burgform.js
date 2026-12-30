// Orthogonal neighbours keep the walkway continuous, even on steep diagonals.
import { BLD, WALLS } from '../data/buildings.js';
import { hash2 } from '../core/rng.js';
import { vnoise } from '../core/noise.js';

const { abs, max, min, round, sign } = Math;
export function straightLine([x, z], [endX, endZ]) {
  const cells = [[x, z]], dx = abs(endX - x), dz = abs(endZ - z);
  let ix = 0, iz = 0;
  while (ix < dx || iz < dz) {
    if ((1 + 2 * ix) * dz < (1 + 2 * iz) * dx) { x += sign(endX - x); ix++; }
    else { z += sign(endZ - z); iz++; }
    cells.push([x, z]);
  }
  return cells;
}

// A later building phase may retrace the same wall in reverse. Preserve the
// original outer corner on 45° diagonals so legacy plans keep their footprint.
export function tilesOf(points) {
  const cells = [[...points[0]]];
  let [x, z] = points[0];
  for (const [endX, endZ] of points) {
    const dx = endX - x, dz = endZ - z;
    if (abs(dx) !== abs(dz)) {
      const segment = dx < 0 ? straightLine([endX, endZ], [x, z]).reverse() : straightLine([x, z], [endX, endZ]);
      cells.push(...segment.slice(1));
      x = endX;
      z = endZ;
      continue;
    }
    while (x !== endX) {
      const a = x + sign(dx), b = z + sign(dz);
      const p = abs(a) + abs(z), q = abs(x) + abs(b);
      cells.push(p > q || (p === q && abs(a) > abs(x)) ? [a, z] : [x, b], [a, b]);
      x = a;
      z = b;
    }
  }
  return cells;
}

function connects(world, owner, x, z) {
  const i = world.idx(x, z);
  if (world.wk[i]) return world.wown[i] === owner;
  const building = world.occ[i] && world.bld(world.occ[i]);
  return building && building.pl === owner && (BLD[building.t].gate || BLD[building.t].tower);
}

// Reuse an existing wall when upgrading or filling a breach. Search only a
// narrow corridor, charging a premium for new stones over connected masonry.
function traceWall(world, owner, kind, a, b) {
  const start = world.idx(...a), goal = world.idx(...b), N = world.N;
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const queue = [[start]], cost = new Map([[start, 0]]), previous = new Map();
  for (let score = 0; score < queue.length && score < 40 + length * 7; score++) {
    for (const i of queue[score] || []) {
      if (cost.get(i) !== score) continue;
      if (i === goal) {
        const path = [];
        for (let j = goal; j !== undefined; j = previous.get(j)) path.push([j % N, Math.floor(j / N)]);
        const gaps = path.filter(p => !connects(world, owner, ...p)).length;
        return gaps <= max(3, path.length * 0.35) ? path.reverse() : null;
      }
      for (const j of [i + 1, i - 1, i + N, i - N]) {
        const x = j % N, z = Math.floor(j / N);
        if (!world.inside(x, z, 1)) continue;
        const across = abs((x - a[0]) * dz - (z - a[1]) * dx) / length;
        const along = ((x - a[0]) * dx + (z - a[1]) * dz) / length;
        if (across > 5 || along < -3 || along > length + 3) continue;
        const existing = connects(world, owner, x, z);
        if (!existing && world.canWall(owner, kind, x, z)) continue;
        // Only the impact tile marks the former corner, not its scattered debris.
        const breach = (world.schuttK?.[j] & 12) === 4;
        const next = score + (existing ? 1 : breach ? 6 : 12 + round(across * 2));
        if (next >= (cost.get(j) ?? Infinity)) continue;
        cost.set(j, next);
        previous.set(j, i);
        (queue[next] ||= []).push(j);
      }
    }
  }
  return null;
}

// Only search if none of the survey lines fits. Breadth first keeps the
// detour short. A later arrival can still win by reusing more existing wall.
function detour(world, a, b, cost, budget, limit) {
  const dx = b[0] - a[0], dz = b[1] - a[1], width = 3 * max(abs(dx), abs(dz));
  const first = cost(...a);
  if (first > budget || cost(...b) > budget) return null;
  const queue = [{ x: a[0], z: a[1], needed: first, length: 1 }];
  const cheapest = new Map([[world.idx(...a), first]]);
  for (const step of queue) {
    const { x, z, length } = step;
    if (x === b[0] && z === b[1]) {
      const path = [];
      for (let p = step; p; p = p.previous) path.push([p.x, p.z]);
      return path.reverse();
    }
    for (const [u, v] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
      if (length + 1 + abs(b[0] - u) + abs(b[1] - v) > limit) continue;
      if (abs((u - a[0]) * dz - (v - a[1]) * dx) > width) continue;
      const needed = step.needed + cost(u, v), i = world.idx(u, v);
      if (needed > budget || needed >= (cheapest.get(i) ?? Infinity)) continue;
      cheapest.set(i, needed);
      queue.push({ x: u, z: v, needed, length: length + 1, previous: step });
    }
  }
  return null;
}

// Score a small set of connected survey lines. Keep long courses between
// changes of direction for gates and stairs. The seed never advances the RNG.
export function wallPath(world, owner, kind, a, b) {
  if (WALLS[kind].k > 3) return straightLine(a, b);
  const axis = abs(b[0] - a[0]) >= abs(b[1] - a[1]) ? 0 : 1;
  if (a[axis] > b[axis]) return wallPath(world, owner, kind, b, a).reverse();
  const length = b[axis] - a[axis], direct = straightLine(a, b);
  if (!length) return direct;
  if (connects(world, owner, ...a) && connects(world, owner, ...b)) {
    const repair = traceWall(world, owner, kind, a, b);
    if (repair) return repair;
  }
  const side = 1 - axis, seed = world.map.seed || 0;
  const rise = b[side] - a[side];
  if (!rise && direct.length < 20) return direct;
  // Sample the same smooth field from either end. Crossing 45 degrees
  // swaps the axes, so rotate the offset to keep the bend on the same side.
  const sample = n => rise ? vnoise((a[0] + b[0]) / 48, (a[1] + b[1]) / 48, seed + n)
    : hash2(a[side], axis + n, seed);
  const bias = sample(0) * 2 - 1;
  const turn = (bias < 0 ? -1 : 1) * (axis && rise ? -sign(rise) : 1);
  const bend = length < 12 ? 0 : min(3, Math.floor(direct.length / 20) + (rise ? 1 : 0),
    rise ? 1 + Math.floor(abs(bias) * 8) : 3);
  const first = round(length * (0.25 + 0.16 * sample(2)));
  const last = round(length * (0.6 + 0.15 * sample(4)));
  const [material, price] = Object.entries(WALLS[kind].cost)[0];
  const budget = Math.floor(world.pl[owner].goods[material] / price + 1e-6);
  const point = (at, offset) => {
    const cross = a[side] + round(at * rise / length) + offset;
    return axis ? [cross, a[axis] + at] : [a[axis] + at, cross];
  };
  const costs = new Map();
  function cost(x, z) {
    if (!world.inside(x, z, 3)) return Infinity;
    const i = world.idx(x, z);
    if (!costs.has(i)) {
      const blocked = world.canWall(owner, kind, x, z);
      costs.set(i, !blocked ? 1 : connects(world, owner, x, z) ? 0 : Infinity);
    }
    return costs.get(i);
  }
  // Existing stone and gates are free. Count blocked ground at face value
  // when comparing prices, so going around a gap is still possible.
  const anchors = new Set();
  let base = 0;
  for (const [x, z] of direct) {
    if (cost(x, z) !== 0) base++;
    else {
      const id = world.occ[world.idx(x, z)];
      if (id) anchors.add(id);
    }
  }
  const limit = Math.floor(direct.length * 1.1);
  const cap = Math.floor(Math.ceil(base * price) * 1.1) / price;
  // A bend can seal a gate even if the straight line misses the whole building.
  // Keep the original line available but never add a crossing at either approach.
  for (const gate of world.blds) {
    if (!gate.gate || gate.pl !== owner) continue;
    for (const end of world.gateEnds(gate.t, gate.x, gate.z, gate.rot)) {
      for (const i of end) if (!costs.has(i)) costs.set(i, cap + 1);
    }
  }
  function score(path) {
    let blocked = 0, needed = 0;
    for (const [x, z] of path) {
      const n = cost(x, z);
      if (n === Infinity) blocked++;
      else needed += n;
    }
    return needed > cap ? Infinity : blocked + max(0, needed - budget);
  }
  let best = direct, bestScore = score(direct);
  // Reduce the bend before switching sides. Keep direct gate and tower
  // connections whenever the full straight course is available.
  for (const direction of [turn, -turn]) {
    for (let depth = bend; depth > 0; depth--) {
      const distance = depth * direction;
      const path = tilesOf([a, point(first, distance), point(last, distance), b]);
      if (path.length > limit) continue;
      if (!bestScore && anchors.size && [...anchors].some(id => !path.some(p => world.occ[world.idx(...p)] === id))) continue;
      const misses = score(path);
      if (!misses) return path;
      if (misses < bestScore) { best = path; bestScore = misses; }
    }
    if (!bestScore) return best;
  }
  return detour(world, a, b, cost, min(cap, budget), limit) || best;
}
