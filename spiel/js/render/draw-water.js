import { Mesher, LAY, lin } from './kit.js';
import { ANIM } from '../data/kinds.js';

const iron = { c: lin('#363532'), lay: LAY.METAL }, neutral = [1, 1, 1];
function pail(name) {
  const mesh = new Mesher();
  mesh.groundAO = false;
  mesh.cyl(0, -0.21, 0.025, 0.053, 0.066, 0.12, 8, {
    c: lin('#906f4d'), lay: LAY.PLANKS, bottom: true, flat: true, skip: 't'
  });
  mesh.cyl(0, -0.09, 0.025, 0.066, 0.058, 0.002, 8, {
    c: lin('#b48e66'), lay: LAY.PLANKS,
    topO: { c: lin(name === 'well-empty' ? '#3d3024' : '#7f959c'), lay: LAY.PLAIN }
  });
  for (const y of [-0.19, -0.12]) {
    const r = 0.057 + (y + 0.19) * 0.108;
    mesh.cyl(0, y, 0.025, r, r + 0.001, 0.012, 8, { ...iron, skip: 't' });
  }
  for (const s of [-1, 1]) mesh.beam(s * 0.064, -0.1, 0.025, s * 0.048, 0, 0, 0.009, iron);
  mesh.beam(-0.054, 0, 0, 0.054, 0, 0, 0.015, iron);
  return mesh;
}

// Use the two-handed reach until the rim clears the water, then the ordinary carry grip.
export function drawWater(view, u, m, T, o) {
  const t = T - u.at;
  if (m.will === 'walk') return [ANIM.walk, t / 10];
  if (m.will === 'idle' || m.will === 'carry') {
    o.carry = 'bucket';
    return [ANIM[m.will], t / 10];
  }
  const phase = Math.max(0, Math.min(1, (t - 3) / 25));
  const dip = Math.min(1, phase / 0.38, (1 - phase) / 0.45);
  const reach = dip * dip * (3 - 2 * dip);
  const scale = o.scale * (u.kind === 'peasantF' ? 0.97 : 1);
  const c = Math.cos(m.yaw), s = Math.sin(m.yaw);
  const hand = (0.18 + 0.08 * reach) * scale, sway = 0.015 * Math.sin(2 * Math.PI * phase) * scale;
  view.siteProp(phase < 0.45 ? 'well-empty' : 'well-pail', pail).put(m.x + hand * s + sway * c, m.y + (0.54 - 0.12 * reach) * scale,
    m.z + hand * c - sway * s, c, s, neutral, 1, 0, m.seed, scale);
  return [ANIM.knead, (8 + phase - m.seed * 7.31) * 1.15];
}
