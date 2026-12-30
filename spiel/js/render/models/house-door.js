import { Vector3 } from '../../../lib/three.webgpu.js';
import { houseDoor, PORTALE, portalMass } from '../../data/tageslauf.js';
import { LAY } from '../kit.js';
import { P } from '../palette.js';

const point = (x, y, z) => new Vector3(x, y, z);
const stone = { c: P.stoneCap, lay: LAY.PLAIN };
const oak = { c: P.oak, lay: LAY.TIMBER };
const iron = { c: P.iron, lay: LAY.METAL };
const hinge = 0.02;

export function markEntrance(m, v, lvl, t) {
  const { x, y, z, w, h, doppelt, aussen } = portalMass(t, v) || houseDoor({ v, lvl, t });
  m.anchor('houseDoor', x, y, z, { w, h });
  m.anchor('houseLeaf', x - w / 2 + hinge, y, aussen ? z + 0.028 : z - 0.04);
  if (doppelt) m.anchor('houseLeafR', x + w / 2 - hinge, y, aussen ? z + 0.028 : z - 0.04);
}

// Work in the current wall's coordinates, including the mirrored cottages.
export function opening(m) {
  const a = m.anchors.houseDoor[0];
  const p = point(a.x, a.y, a.z).applyMatrix4(m.m.clone().invert());
  return { left: p.x - a.w / 2 - 0.025, right: p.x + a.w / 2 + 0.025, bottom: p.y, top: p.y + a.h };
}

export function frontWall(m, x, y, z, w, h, d, material) {
  const { left, right, bottom, top } = opening(m);
  const slope = (material.taper || 0) / h, front = z + d / 2;
  const at = (u, v) => point(u, v, front - slope * (v - y));
  const panel = (a, b, low, high, side = 0) => {
    if (high - low < 1e-6) return;
    const inset = slope * h;
    m.quad(at(a, low), at(b, low), at(side > 0 ? b - inset : b, high), at(side < 0 ? a + inset : a, high), material);
  };
  panel(x - w / 2, left, y, y + h, -1);
  panel(right, x + w / 2, y, y + h, 1);
  panel(left, right, y, bottom);
  panel(left, right, top, y + h);
  if (!d) return;
  let skip = (material.skip ?? 'b') + 's';
  // A projecting stone base can be taller than the sill. Its cap must stop at the jambs too.
  if (!skip.includes('t') && y + h < top) {
    skip += 't';
    for (const [a, b] of [[x - w / 2, left], [right, x + w / 2]]) {
      const cap = (u, v) => point(u, y + h, v);
      m.quad(cap(a, front), cap(b, front), cap(b, front - d), cap(a, front - d), material);
    }
  }
  m.box(x, y, z, w, h, d, { ...material, skip });
}

// Only the street entrance opens. Hayloft hatches and workshop doors keep their own joinery.
export function entrance(m, x, y, z, style) {
  const door = m.anchors.houseDoor?.[0];
  if (!door) return false;
  const p = m.tueren.at(-1);
  if (Math.hypot(p.x - door.x, p.y - door.y, p.z - door.z) > 0.001) return false;
  p.w = door.w;
  m.at(x, y, z, 0, m => {
    const { w, h } = door, r = w / 2, depth = style.depth || 0.8;
    const frame = style.st ? { ...stone, c: P.stoneWarm } : { ...oak, c: style.fc || P.oakLight };
    const shade = { c: P.dark.map(k => k * 0.38), ao: 0.32, lay: LAY.PLAIN, frei: true, echt: true };
    // The recess gets less skylight towards the back and under the lintel.
    const lining = {
      ...shade, lay: LAY.PLASTER, c: P.plasterGrey.map(k => k * 0.36), us: 0.42,
      ao: p => 0.84 - 0.44 * (p.y - door.y) / h - 0.14 * (door.z - p.z) / depth,
    };
    const back = r + 0.022;
    m.quad(point(-back, 0, -depth), point(back, 0, -depth), point(back, h, -depth), point(-back, h, -depth), { ...lining, lay: LAY.TIMBER, c: P.woodGrey, rotUV: true, us: 0.68 });
    m.quad(point(-back, h, -depth), point(back, h, -depth), point(back, h, 0), point(-back, h, 0), shade);
    // A packed earth floor extends just underneath the lining on all three sides.
    const floor = back + 0.04;
    m.quad(point(-floor, 0.005, -0.03), point(floor, 0.005, -0.03), point(floor, 0.005, -depth - 0.04), point(-floor, 0.005, -depth - 0.04), { ...shade, lay: LAY.SOIL });
    for (const side of [-1, 1]) {
      const a = point(side * back, 0, side > 0 ? -depth : 0), b = point(side * back, 0, side > 0 ? 0 : -depth);
      m.quad(a, b, point(b.x, h, b.z), point(a.x, h, a.z), lining);
      m.box(side * (r + 0.048), 0, -0.035, 0.078, h, 0.25, { ...frame, skip: 'btn' });
      m.box(side * r, 0, 0.026, 0.038, h, 0.066, { ...oak, skip: 'btn' });
      m.box(side * (r + 0.04), -0.015, 0.022, 0.114, 0.122, 0.17, { ...stone, skip: 'bn' });
    }
    m.box(0, h - 0.015, -0.022, w + 0.21, 0.084, 0.24, { ...frame, skip: 'n' });
    if (style.bg) {
      // The shallow segmental arch is fixed to the masonry, above the swinging panel.
      for (let i = -3; i <= 3; i++) {
        const end = (k, over) => point((r + over) * k / 3.5, h - 0.072 + (1 - (k / 3.5) ** 2) * 0.074 + over, 0.103);
        const a = i - 0.478, b = i + 0.478, size = i ? 0.069 : 0.082;
        m.quad(end(a, 0), end(b, 0), end(b, size), end(a, size), { ...frame, c: i ? frame.c : P.stone });
      }
    }
    if (!style.noStep) {
      if (!style.treppe) m.box(0, -door.y, 0.11, w + 0.22, door.y, 0.46, { ...stone, skip: 'bn' });
      else m.box(0, -door.y, 0.05, w + 0.14, door.y, 0.26, { ...stone, skip: 'bn' });
    }
    m.box(0, -0.035, 0, w + 0.04, 0.042, 0.184, { ...oak, skip: 'bn' });
    if (!style.noStep && !style.treppe && door.y > 0.2) m.box(0, -door.y, 0.44, w + 0.28, door.y / 2, 0.2, { ...stone, skip: 'bn' });
  });
  return true;
}

// The pivot is on the left in both variants. Positive local yaw swings the free edge inwards.
function leaf(m, v, lvl, door, opt = {}) {
  const w = door.doppelt ? door.w / 2 - hinge - 0.004 : door.w - hinge * 2, h = door.h - 0.022;
  const count = opt.count ?? (lvl ? 6 : 5), plank = w / count;
  const wood = opt.c ? [opt.c] : [P.wood, P.woodPale, P.oakLight, P.woodGrey], base = wood[v % wood.length];
  m.box(w / 2, 0.012, -0.012, w, h - 0.012, 0.024, { ...oak, c: P.soot, skip: 'bt' });
  for (let i = 0; i < count; i++) {
    const x = i * plank, a = x + 0.002, b = x + plank - 0.002;
    const c = base.map(k => k * (0.94 + 0.06 * ((i * 3 + v) % 4)));
    m.quad(point(a, 0.012, 0.004), point(b, 0.012, 0.004), point(b, h, 0.004), point(a, h, 0.004), { ...oak, c, echt: true });
  }
  for (const y of [0.2 * h, 0.79 * h]) {
    const length = w * 0.68;
    m.box(length / 2, y - 0.017, 0.009, length, 0.034, 0.009, { ...iron, skip: 'n' });
    m.box(0.005, y - 0.033, 0.012, 0.025, 0.066, 0.024, { ...iron, skip: 'n' });
    for (const x of [0.13 * w, 0.56 * w]) m.box(x, y - 0.006, 0.016, 0.012, 0.012, 0.006, { ...iron, c: P.stoneCap, skip: 'btn' });
    m.tri3(point(length, y - 0.025, 0.014), point(length + 0.045, y, 0.014), point(length, y + 0.025, 0.014), iron);
  }
  const x = w - 0.06, y = 0.45 * h;
  m.box(x, y - 0.043, 0.011, 0.048, 0.088, 0.014, { ...iron, skip: 'n' });
  m.box(x, y + 0.012, 0.024, 0.016, 0.016, 0.025, { ...iron, skip: 'n' });
  const ring = (a, r) => point(x + Math.sin(a) * r, y - 0.01 + Math.cos(a) * r, 0.036);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, b = (i + 1) * Math.PI / 5;
    m.quad(ring(a, 0.021), ring(b, 0.021), ring(b, 0.031), ring(a, 0.031), { ...iron, c: (opt.gold ?? lvl) ? P.gold : P.stoneCap });
  }
}

export const houseLeaf = { name: 'houseLeaf', when: 'houseDoor', make: (m, v, lvl) => leaf(m, v, lvl, houseDoor({ v, lvl })) };
export function portal(t, rechts = false, opt = {}) {
  const aussen = !!portalMass(t, 0)?.aussen;
  return { name: rechts ? 'houseLeafR' : 'houseLeaf', when: 'houseDoor', rechts, aussen, make(m, v) {
    if (rechts) m.scale(-1, 1, 1);
    leaf(m, 2, 1, portalMass(t, v), opt);
  } };
}
