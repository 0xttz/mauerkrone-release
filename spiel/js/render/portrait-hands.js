import { B, J, NB, LEN } from './figures/gelenke.js';
import { LAGE } from './figures/stoffstapel.js';

const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
export const FINGER_ARC = 0.95;

// Closed fingertips lie against the palm. Measure along the skin from
// the wrist, joining duplicate vertices at texture and shading seams.
function trace(mesh) {
  const { f, u, idx } = mesh;
  const points = new Map(), vertices = [], queue = [], faces = [];
  for (let i = 0, k = 0; i < f.length; i += 8, k += 12) {
    const bone = u[k + 4];
    if (bone !== B.HAL && bone !== B.HAR || u[k + 8] !== LAGE.HAUT) continue;
    const x = f[i], y = f[i + 1], z = f[i + 2];
    const key = (Math.round(x * 20000) * 16384 + Math.round(y * 20000)) * 16384 + Math.round(z * 20000);
    let point = points.get(key);
    if (!point) {
      const d = y > J[bone][1] - 0.02 ? 0 : Infinity;
      point = { x, y, z, d, nx: 0, ny: 0, nz: 0, serial: points.size, links: new Set() };
      points.set(key, point);
      if (!d) queue.push(point);
    }
    vertices[i / 8] = point;
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = vertices[idx[i]];
    if (!a) continue;
    const b = vertices[idx[i + 1]], c = vertices[idx[i + 2]];
    if (!b || !c) continue;
    faces.push(a, b, c);
    a.links.add(b).add(c); b.links.add(a).add(c); c.links.add(a).add(b);
  }
  for (let i = 0; i < queue.length; i++) {
    const a = queue[i];
    for (const b of a.links) {
      const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
      const d = a.d + Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < b.d) { b.d = d; queue.push(b); }
    }
  }
  return { hands: vertices, points: [...points.values()], faces };
}

// Round folds in the open hand only. Pair each smoothing step with
// a smaller reverse step to preserve the thickness of the digits.
function roundKnuckles(points) {
  for (const weight of [0.55, -0.4, 0.55, -0.4]) {
    for (const v of points) {
      if (!v.links.size || !v.d) continue;
      let x = 0, y = 0, z = 0, sum = 0;
      for (const n of v.links) {
        // A long diagonal must not pull the short edges of a fingertip flat.
        const dx = n.x - v.x, dy = n.y - v.y, dz = n.z - v.z;
        const w = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz + 0.0005 ** 2);
        sum += w;
        x += w * (dx + n.dx - v.dx);
        y += w * (dy + n.dy - v.dy);
        z += w * (dz + n.dz - v.dz);
      }
      const step = weight / sum;
      v.nx = x * step; v.ny = y * step; v.nz = z * step;
    }
    for (const v of points) {
      v.dx += v.nx; v.dy += v.ny; v.dz += v.nz;
      v.nx = v.ny = v.nz = 0;
    }
  }
}

export function bindHands(level, openPalm = false) {
  const { hands, points, faces } = trace(level.netz);
  const channel = level.geo.getAttribute('eyeRay');
  const normals = level.geo.getAttribute('faceDelta');
  let min = Infinity, max = 0, low = Infinity;
  for (const v of points) if (v.d > 0 && Number.isFinite(v.d)) {
    min = Math.min(min, Math.abs(v.x));
    max = Math.max(max, Math.abs(v.x));
    low = Math.min(low, v.y);
  }
  const center = (min + max) / 2;
  for (const v of points) {
    v.dx = v.dy = v.dz = 0;
    if (!v.d || !Number.isFinite(v.d)) continue;
    const side = Math.sign(v.x), x = Math.abs(v.x) - center, y = v.y - low;
    const thumb = smooth((v.z - 0.021) / 0.008), pinky = smooth((-v.z - 0.009) / 0.024);
    const reach = v.d + low - (J[B.HAR][1] - 0.02) + 0.017 * pinky;
    const rise = 0.015 * smooth((0.022 - v.z) / 0.059);
    let X = x, Y = y - rise;
    function turn(px, py, angle) {
      const c = Math.cos(angle), s = Math.sin(angle), dx = X - px, dy = Y - py;
      X = px + dx * c - dy * s;
      Y = py + dx * s + dy * c;
    }
    // Uncurl the distal joints before the knuckles. The thumb opens
    // independently and the little finger remains slightly tucked.
    // Beim Zeigen lösen sich Zeige- und Mittelfinger weiter von der
    // Handfläche als bei der kleinen Geste aus der Sprechschleife.
    const gain = (1 - thumb) * (openPalm ? 1.17 - 0.11 * pinky : 0.94 - 0.17 * pinky);
    turn(-0.006, 0.015, gain * 0.58 * smooth((reach - 0.012) / 0.014));
    turn(-0.005, 0.005, gain * 1.12 * smooth((reach + 0.001) / 0.018));
    turn(0.011, 0.010, gain * 0.81 * smooth((reach + 0.014) / 0.023));
    const spread = thumb * smooth((v.d - 0.003) / 0.026);
    v.dx = side * (X - x - spread * 0.005);
    v.dy = Y + rise - y;
    v.dz = spread * 0.005 - (openPalm ? 0.003 * pinky * smooth(reach / 0.035) : 0);
  }
  // Share the extension across the knuckle before fitting the edges.
  for (const v of points) {
    if (!v.links.size || !v.d) continue;
    let x = 0, y = 0, z = 0;
    for (const n of v.links) { x += n.dx; y += n.dy; z += n.dz; }
    const w = 0.6 / v.links.size;
    v.dx = 0.4 * v.dx + x * w;
    v.dy = 0.4 * v.dy + y * w;
    v.dz = 0.4 * v.dz + z * w;
  }
  // Relax overstretched or compressed edges after opening the fist.
  for (let pass = 0; pass < 9; pass++) {
    for (const a of points) {
      for (const b of a.links) {
        if (b.serial <= a.serial || !a.d || !b.d) continue;
        const x = a.x - b.x, y = a.y - b.y, z = a.z - b.z;
        const X = x + a.dx - b.dx, Y = y + a.dy - b.dy, Z = z + a.dz - b.dz;
        const length = x * x + y * y + z * z, current = X * X + Y * Y + Z * Z;
        if (current > 0.9 * length && current < 1.1 * length || current < 1e-14) continue;
        const ratio = 0.48 * (1 - Math.sqrt(length / current));
        a.dx -= X * ratio; a.dy -= Y * ratio; a.dz -= Z * ratio;
        b.dx += X * ratio; b.dy += Y * ratio; b.dz += Z * ratio;
      }
    }
  }
  roundKnuckles(points);
  // Surfaces facing the palm in a fist now face the light. Derive their
  // new normals from the opened mesh and keep seams smooth.
  for (let i = 0; i < faces.length; i += 3) {
    const a = faces[i], b = faces[i + 1], c = faces[i + 2];
    const x = b.x + b.dx - a.x - a.dx, y = b.y + b.dy - a.y - a.dy, z = b.z + b.dz - a.z - a.dz;
    const X = c.x + c.dx - a.x - a.dx, Y = c.y + c.dy - a.y - a.dy, Z = c.z + c.dz - a.z - a.dz;
    for (let k = i; k < i + 3; k++) {
      const v = faces[k];
      v.nx += y * Z - z * Y; v.ny += z * X - x * Z; v.nz += x * Y - y * X;
    }
  }
  for (let i = 0; i < hands.length; i++) {
    const v = hands[i];
    if (!v || !v.d) continue;
    channel.setXYZ(i, v.dx, v.dy, v.dz);
    let { nx, ny, nz } = v;
    for (const n of v.links) { nx += 0.20 * n.nx; ny += 0.20 * n.ny; nz += 0.20 * n.nz; }
    const length = Math.hypot(nx, ny, nz);
    if (length) normals.setXYZW(i, nx / length, ny / length, nz / length, 1);
  }
  normals.needsUpdate = true;
  channel.needsUpdate = true;
  level.hasHands = true;
}

const scratch = new Float32Array(12 * NB);
export function gesture(view, id, scene, line) {
  if (!line || line.id !== id || scene?.zustand !== 'spielt') return;
  const actor = scene.A.k.unit(id);
  if (!actor || actor.u !== 'szene' || actor.carry || actor.B ||
      actor.under || actor.inside || actor.rm || actor.hp <= 0) return;
  if (actor.anim !== 'talk' && !(actor.anim === 'idle' && line.hands)) return;
  const slot = view.slot.get(id);
  if (slot === undefined || view.mem.seen[slot] !== view.tick) return;
  const w = view.weiche, k = slot * 2;
  const blend = w.T[k];
  if (actor.anim === 'idle') {
    // The animation name changes before the arm comes down. Relax the
    // fingers with that exact blend, never across a cut or a new line.
    const last = line.hands;
    if (!blend?.misch || last.tick < view.tick - 1 || blend.t < last.time) return;
    last.tick = view.tick;
    last.time = blend.t;
    const weight = smooth(1 - blend.t / blend.dauer);
    return [last.left * weight, last.right * weight];
  }
  const pose = blend?.P || w.hole(w.la[k], w.lb[k], w.lm[k], scratch);
  const reach = bone => {
    const row = i => pose[i] * J[bone][0] + pose[i + 1] * (J[bone][1] - LEN.FAUST) + pose[i + 3];
    return smooth((row(bone * 12 + 8) + row(bone * 12 + 4) * 0.8 - 0.61) / 0.14);
  };
  const last = line.hands ??= {};
  last.tick = view.tick;
  last.time = 0;
  last.left = reach(B.HAL);
  last.right = reach(B.HAR);
  return [last.left, last.right];
}
