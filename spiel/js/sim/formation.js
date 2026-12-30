import { SCHLACHT as rules } from '../data/schlacht.js';

// Leave space for the outer rank to unfold after marching through a gap.
const margin = 1 + rules.ENGE.RESERVE + rules.KOERPER.fuss;

// Allocate whole files, including the space taken by mounts and loose ranks.
// When the drag is too short, keep every group's minimum frontage intact.
function widths(groups, length) {
  const files = groups.map(group => Math.min(group.n, rules.BREIT[0]));
  let free = length - (groups.length - 1) * rules.STELL.luecke;
  for (const [i, group] of groups.entries()) free -= files[i] * group.ab;
  while (free > 0) {
    let next = -1, priority = 0;
    for (const [i, group] of groups.entries()) {
      if (files[i] >= group.n || group.ab / 2 > free + 1e-8) continue;
      // Give the next file to the deepest group, rounding at half a file.
      const score = group.n / (files[i] + 0.5);
      if (score > priority || (score === priority && group.id < groups[next].id)) {
        next = i;
        priority = score;
      }
    }
    if (next < 0) break;
    free -= groups[next].ab;
    files[next]++;
  }
  return files;
}

// Keep the entire footprint inside the map. Clamping individual anchors or
// individual soldiers makes adjacent groups pile up along the same edge.
export function fitOffset(min, max, size) {
  const low = margin - min, high = size - margin - max;
  if (low > high) return (low + high) / 2;
  return Math.min(high, Math.max(low, 0));
}

// Balance whole companies between successive lines. Those already closest to
// the front lead, and each line keeps its own left-to-right marching order.
function lines(groups, limit, keep, fx, fz, wings) {
  const gap = rules.STELL.luecke;
  const cost = v => Math.min(v.n, keep ? v.W : rules.BREIT[0]) * v.ab + gap;
  let left = groups.reduce((sum, v) => sum + cost(v), 0);
  if (left <= limit + gap + 1e-8) return [groups];
  const ordered = groups.slice().sort((a, b) => (b.mx - a.mx) * fx + (b.mz - a.mz) * fz || a.id - b.id);
  if (wings) {
    // When the line folds, give the first rank a centre and two mounted flanks.
    const center = ordered.findIndex(g => g.g !== 'reiter');
    if (center >= 0) {
      const first = ordered.splice(center, 1)[0];
      ordered.sort((a, b) => Number(b.g === 'reiter') - Number(a.g === 'reiter'));
      ordered.unshift(first);
    }
  }
  const result = [];
  for (let i = 0; i < ordered.length;) {
    const target = left / Math.ceil(left / (limit + gap));
    const first = i;
    let used = cost(ordered[i++]);
    while (i < ordered.length) {
      const next = cost(ordered[i]);
      if (used + next > limit + gap || used + next / 2 > target) break;
      used += next;
      i++;
    }
    result.push(ordered.slice(first, i));
    left -= used;
  }
  // A single foot company between mounted wings should not come from the
  // far edge just because it is a fraction of a rank ahead of its peers.
  const [lead, next] = result;
  if (wings && !keep && next && lead.length > 1 && lead[0].g === 'fuss' && lead.slice(1).every(g => g.g === 'reiter')) {
    const side = g => g.mz * fx - g.mx * fz;
    const foot = groups.filter(g => g.g === 'fuss');
    const middle = foot.reduce((sum, g) => sum + side(g), 0) / foot.length;
    const first = lead[0];
    let best = Math.abs(side(first) - middle), index = -1;
    for (const [i, group] of next.entries()) {
      if (group.g !== 'fuss' || cost(group) !== cost(first)) continue;
      if (group.ph && group.ph !== 'steht' && group.ph !== 'marsch') continue;
      if ((first.mx - group.mx) * fx + (first.mz - group.mz) * fz > rules.GLIED) continue;
      const distance = Math.abs(side(group) - middle);
      if (distance < best - 1e-8) { best = distance; index = i; }
    }
    if (index >= 0) [lead[0], next[index]] = [next[index], first];
  }
  return result;
}

function placeWings(ordered, rx, rz) {
  const horse = ordered.filter(g => g.g === 'reiter');
  const foot = ordered.filter(g => g.g !== 'reiter');
  if (!horse.length || !foot.length) return ordered;
  // Send an unpaired company to the closer wing, keeping the others in order.
  const side = g => g.mx * rx + g.mz * rz;
  const middle = Math.floor(horse.length / 2);
  const extraLeft = horse.length % 2 && side(horse[middle]) < (side(foot[0]) + side(foot.at(-1))) / 2;
  const split = middle + Number(extraLeft);
  return [...horse.slice(0, split), ...foot, ...horse.slice(split)];
}

export function frontLayout(front, rear, length, centerX, centerZ, yaw, size, layout) {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
  // Give an unformed army the middle third, leaving room to maneuver on both flanks.
  if (!length && layout === 'compact') length = size / 3;
  const wings = layout === 'wings';
  const reserve = layout === 'reserve' ? front.filter(v => v.g === 'reiter') : [];
  if (reserve.length) front = front.filter(v => v.g !== 'reiter');
  const area = [...front, ...rear, ...reserve].reduce((sum, v) => sum + v.n * v.ab * v.gl, 0);
  // A tiny drag should form a compact body, not a single file across the map.
  const compact = Math.sqrt(area * rules.FORM.fuss);
  if (!length && layout === 'narrow') length = compact;
  const keep = length < rules.STELL.kurz;
  const scale = Math.max(Math.abs(rx), Math.abs(rz)), space = size - 2 * margin;
  let limit = space / scale;
  const plans = [];
  let minX, minZ, maxX, maxZ;
  function line(groups, depth, index, behind, available) {
    let ordered = groups.slice().sort((a, b) => {
      const side = (a.mx - b.mx) * rx + (a.mz - b.mz) * rz;
      return Math.abs(side) < 1e-8 ? a.id - b.id : side;
    });
    if (wings && !behind) ordered = placeWings(ordered, rx, rz);
    const files = keep ? ordered.map(v => Math.min(v.n, v.W)) : widths(ordered, available);
    const gap = rules.STELL.luecke;
    let offset = -((groups.length - 1) * gap + ordered.reduce((sum, v, i) => sum + v.ab * files[i], 0)) / 2;
    let deepest = depth;
    for (const [i, group] of ordered.entries()) {
      const W = files[i], span = W * group.ab, rows = Math.ceil(group.n / W);
      const back = depth + (rows - 1) * group.gl;
      const side = offset + span / 2;
      plans.push({ group, W, span, glieder: rows, side, depth, back, line: index, rear: behind ? 1 : 0 });
      for (const d of [depth, back]) for (const edge of [offset, offset + span]) {
        const x = centerX + rx * edge - fx * d, z = centerZ + rz * edge - fz * d;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
      deepest = Math.max(deepest, back);
      offset += span + gap;
    }
    return deepest;
  }
  // An oblique line also uses map width for its depth. Refit the whole army
  // if the corners or the last rank extend past the playable area.
  for (let pass = 0; pass < 6; pass++) {
    minX = minZ = Infinity;
    maxX = maxZ = -Infinity;
    plans.length = 0;
    let depth = 0, index = 0;
    for (const groups of [front, rear, reserve]) {
      if (!groups.length) continue;
      const capacity = keep ? limit : Math.min(limit, Math.max(length, compact));
      // A turn or a very short drag keeps the last deployment's lines as
      // well as its file counts, unless the new heading needs another split.
      const saved = new Map();
      for (const group of groups) {
        const key = keep ? group.line || 0 : 0;
        if (!saved.has(key)) saved.set(key, []);
        saved.get(key).push(group);
      }
      const rows = [...saved.keys()].sort((a, b) => a - b)
        .flatMap(key => lines(saved.get(key), capacity, keep, fx, fz, wings && groups === front));
      let available = rows.length > 1 ? capacity : Math.min(limit, length);
      if (groups === reserve) {
        const frontage = groups.reduce((sum, v) => sum + v.W * v.ab + rules.STELL.luecke, -rules.STELL.luecke);
        available = Math.min(available, frontage);
      }
      for (const row of rows) {
        depth = line(row, depth, index++, groups === rear, available) + rules.STELL.treffen;
      }
    }
    const excess = Math.max(maxX - minX, maxZ - minZ) - space;
    if (excess <= 1e-8) break;
    limit -= excess / scale + rules.ABSTAND.dicht / 2;
  }
  const cx = centerX + fitOffset(minX, maxX, size), cz = centerZ + fitOffset(minZ, maxZ, size);
  return plans.map(({ side, ...plan }) => ({
    ...plan, cx, cz,
    x: cx + rx * side - fx * plan.depth, z: cz + rz * side - fz * plan.depth, yaw,
  }));
}
