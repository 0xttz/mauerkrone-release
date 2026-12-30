import { LAY } from './kit.js';
import { smooth } from '../core/math.js';
import { hash2 } from '../core/rng.js';

// Local plank centres on either side of the wheel tracks, followed by
// ignition, cooling (fractions of lost strength) and peak flame height.
const deck = [
  [ 2.85, -0.91, -0.07, 0.73, 1.00],
  [-0.75,  1.06, -0.23, 0.28, 0.96],
  [-4.95, -0.81,  0.30, 0.91, 0.87],
  [ 3.45, -0.17,  0.13, 0.56, 0.66],
  [ 6.45, -0.86,  0.58, 0.90, 0.86],
  [-0.15,  0.28,  0.04, 0.51, 0.55],
  [-5.55,  0.11,  0.20, 0.77, 0.54],
];

export function deckFire(b, i, intensity, at) {
  const [centre, z, start, cool, peak] = deck[i];
  // The deck can lack individual boards. Follow the closest intact neighbour.
  let x = centre, y = at(x, z);
  for (let j = 1; y < 0.42 && j <= 4; j++) {
    x = centre + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 0.3;
    y = at(x, z);
  }
  const age = b.mhp ? 1 - b.hp / b.mhp : b.burn;
  const heat = smooth(start, start + 0.25, age) * smooth(cool + 0.28, cool, age);
  const scale = 0.12 + (peak - 0.12) * heat * smooth(i, i + 0.4, intensity);
  return { x, y, z, scale };
}

// Keep the baked deck intact for roof sampling, other instances and later games.
export function burningBridge(view, b, r, sources, first) {
  const { q } = r, key = q.key + '/fire/' + b.id;
  const group = view.group(key, () => {
    const { at } = q.form;
    return { ...q.form, at: { ...at, color: at.color.clone(), aux: at.aux.clone() } };
  });
  // Blaze keeps each source in place as intensity changes. Only the count and damage band matter.
  const stage = Math.floor(4 * (1 - b.hp / b.mhp)), count = sources.length - first;
  if (group.fireStage === stage && group.fireCount === count) return group;
  const age = (stage + 0.5) / 4;
  const fires = sources.slice(first).map((e, i) => {
    const dx = e.x - b.cx, dz = e.z - b.cz;
    // Char follows the front. Ash stays when a flame cools.
    const [, , start, cool] = deck[i];
    const dry = 2 * smooth(start + 0.05, start - 0.22, age);
    const glow = 0.38 + 0.62 * smooth(cool + 0.38, cool, age);
    return { x: dx * r.c - dz * r.s, z: dx * r.s + dz * r.c, dry, glow };
  });
  scorch(group.geo.attributes, q.form.at, fires, stage);
  group.fireStage = stage;
  group.fireCount = count;
  return group;
}

function scorch({ color, aux }, base, fires, stage) {
  color.array.set(base.color.array);
  aux.array.set(base.aux.array);
  const { position, normal } = base;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), layer = aux.getX(i);
    if (y < 0.15 || (layer !== LAY.PLANKS && layer !== LAY.TIMBER && layer !== LAY.SOIL)) continue;
    let distance = Infinity, light = 0;
    for (const fire of fires) {
      const dx = x - fire.x, dz = z - fire.z;
      const d = dx * dx + 0.23 * dz * dz + fire.dry;
      if (d < distance) { distance = d; light = fire.glow; }
    }
    const seam = Math.round(x / 0.3), grain = hash2(seam, Math.sign(z), 17);
    const heat = smooth(2.2 + stage * 1.15, 0.6, distance + 0.35 * y + grain * 0.55);
    const shade = (1 - heat * 0.9) ** 2;
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);

    // The deck has 0.3-wide planks. Select whole side faces, then fade the glow along the grain.
    if (layer !== LAY.PLANKS || Math.abs(normal.getX(i)) < 0.98) continue;
    const spark = hash2(seam, 0, 43);
    if (spark < 0.48 || !fires.some(f => Math.abs(f.x - seam * 0.3) < 0.85 + stage * 0.24)) continue;
    const glow = light * heat * heat * spark * (0.12 + grain * 0.38);
    aux.setX(i, LAY.EMBER);
    color.setXYZ(i, glow, glow * 0.072, glow * 0.006);
  }
  color.needsUpdate = aux.needsUpdate = true;
}
