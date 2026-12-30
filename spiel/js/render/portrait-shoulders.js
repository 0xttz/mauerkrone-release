import { B, J } from './figures/gelenke.js';
import { LAGE } from './figures/stoffstapel.js';

const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
const slope = x => x <= 0 || x >= 1 ? 0 : 6 * x * (1 - x);

// The long linen veil intersects the raised sleeve in profile. Drape its
// side hem behind the shoulder, leaving the face and the back folds alone.
export function drapeVeil(mesh, outfit) {
  if (outfit !== 'peasantF@mechthild' && outfit !== 'peasantF@mechthild-alt') return mesh;
  const { f, u } = mesh;
  const rise = 0.033, back = 0.064;
  for (let i = 0, k = 0; i < f.length; i += 8, k += 12) {
    if (f[i + 1] >= 0.855 || u[k + 4] !== B.HEAD || u[k + 5] !== B.BRU || u[k + 8] !== LAGE.LEINEN) continue;
    const y = f[i + 1], z = f[i + 2];
    const side = (z + 0.114) / 0.132, top = (0.855 - y) / 0.09, hem = (0.825 - y) / 0.10;
    f[i + 1] += rise * smooth(side) * smooth(top);
    f[i + 2] -= back * smooth(side) * smooth(hem);
    // Transport the original fold normals with the inverse transpose.
    const a = 1 - rise * smooth(side) * slope(top) / 0.09;
    const b = rise * slope(side) * smooth(top) / 0.132;
    const c = back * smooth(side) * slope(hem) / 0.10;
    const d = 1 - back * slope(side) * smooth(hem) / 0.132;
    const nx = (a * d - b * c) * f[i + 3];
    const ny = d * f[i + 4] - c * f[i + 5], nz = a * f[i + 5] - b * f[i + 4];
    const length = Math.hypot(nx, ny, nz) || 1;
    f[i + 3] = nx / length; f[i + 4] = ny / length; f[i + 5] = nz / length;
  }
  return mesh;
}

// Soften harsh dark AO creases and abrupt upward normal jumps along the
// upper-arm/shoulder cap seam and neck-collar junction so figures do not
// read like plugged-together wooden marionettes in chest-up dialogue shots.
export function smoothShoulders(mesh) {
  const { f, u, idx } = mesh;
  if (!f || !u || !idx) return mesh;
  const count = f.length / 8;
  const ARM = new Set([B.UAL, B.UAR, B.CLL, B.CLR, B.BRU]);
  const SHOULDER_BONE = new Set([B.UAL, B.UAR, B.CLL, B.CLR]);
  const accX = new Float32Array(count), accY = new Float32Array(count), accZ = new Float32Array(count);
  const wSum = new Float32Array(count);
  for (let i = 0; i < idx.length; i += 3) {
    const tri = [idx[i], idx[i + 1], idx[i + 2]];
    let touches = false;
    for (let a = 0; a < 3; a++) {
      const k = 12 * tri[a], y = f[8 * tri[a] + 1];
      if (y >= 0.715 && y <= 0.805 && SHOULDER_BONE.has(u[k + 4])) { touches = true; break; }
    }
    if (!touches) continue;
    for (let a = 0; a < 3; a++) {
      const v = tri[a], o = tri[(a + 1) % 3], o2 = tri[(a + 2) % 3];
      const iv = 8 * v, io = 8 * o, io2 = 8 * o2;
      accX[v] += f[io + 3] + f[io2 + 3];
      accY[v] += f[io + 4] + f[io2 + 4];
      accZ[v] += f[io + 5] + f[io2 + 5];
      wSum[v] += 2;
    }
  }
  for (let i = 0, fi = 0, ui = 0; i < count; i++, fi += 8, ui += 12) {
    const y = f[fi + 1], b1 = u[ui + 4], b2 = u[ui + 5], lay = u[ui + 8];
    // Lift harsh dark AO right around the neck/collar seam on skin (keep hair/eyes untouched)
    if (y >= 0.780 && y <= 0.822 && b1 === B.NEK || (y >= 0.780 && y <= 0.815 && b1 === B.HEAD && lay === LAGE.HAUT)) {
      const ao = u[ui + 3];
      if (ao < 215) u[ui + 3] = Math.round(ao + (215 - ao) * 0.42);
    }
    // Smooth shoulder cap crease normals and lift deep occlusion trough
    if (y >= 0.718 && y <= 0.798 && (ARM.has(b1) || ARM.has(b2)) && lay !== LAGE.HAUT && lay !== LAGE.LEDER) {
      const t = smooth((y - 0.718) / 0.032) * (1 - smooth((y - 0.780) / 0.018));
      const shoulder = SHOULDER_BONE.has(b1) || SHOULDER_BONE.has(b2) ? 1 : 0.45;
      const k = 0.55 * t * shoulder;
      if (k > 0.01 && wSum[i] > 0) {
        const sx = accX[i] / wSum[i], sy = accY[i] / wSum[i], sz = accZ[i] / wSum[i];
        const nx = f[fi + 3] * (1 - k) + sx * k;
        const ny = f[fi + 4] * (1 - k) + sy * k;
        const nz = f[fi + 5] * (1 - k) + sz * k;
        const len = Math.hypot(nx, ny, nz) || 1;
        f[fi + 3] = nx / len; f[fi + 4] = ny / len; f[fi + 5] = nz / len;
      }
      const ao = u[ui + 3];
      if (ao < 210 && shoulder > 0.5) {
        u[ui + 3] = Math.round(ao + (210 - ao) * 0.48 * t);
      }
    }
  }
  return mesh;
}

// A single preparation for the first phrase. The idle clip already
// provides the breathing cycle and changes the supporting leg.
export function shoulderCue(scene, line, id) {
  if (!line || scene.zustand !== 'spielt') return;
  const actor = scene.A.k.unit(id);
  if (!actor || actor.u !== 'szene' || actor.anim !== 'idle' || actor.B || actor.under ||
      actor.carry || actor.inside || actor.rm || actor.hp <= 0 ||
      (actor.kind !== 'peasantF' && actor.kind !== 'peasant')) return;
  const t = scene.bt - line.start;
  const end = smooth((line.duration - t) / 0.5);
  if (id === line.id) {
    // A scheduled gesture already has a shoulder lead. Keep its onset
    // free of a second lift, including the preceding idle frames.
    const actions = scene.B?.tu?.[scene.B.spricht];
    if (actions && (Array.isArray(actions[0]) ? actions : [actions]).some(([at, what]) =>
      at === 'tu' || (what === 'tu' && at < line.start + 1.75))) return;
    const prep = smooth((t + 0.34) / 0.43) * smooth((1.62 - t) / 1.4);
    if (prep > 0) return { rise: 0.073 * prep * end, lead: 0.018 * prep * end };
  } else if (actor.eyeTarget === line.id) {
    const speaker = scene.A.k.unit(line.id);
    if (speaker && !speaker.under && !speaker.inside && !speaker.rm && speaker.hp > 0 && end) {
      return { rise: 0, lead: 0.034 * smooth((t - 0.15) / 0.55) * end };
    }
  }
}

function joint(p, bone, row) {
  const v = J[bone], k = 12 * bone + row;
  return p[k] * v[0] + p[k + 1] * v[1] + p[k + 2] * v[2] + p[k + 3];
}

// Rotate the whole arm chain about the line from sternum to wrist.
// Both endpoints, the grip, elbow bend and all link lengths stay fixed.
function roll(p, collar, upper, fore, hand, angle) {
  const x = joint(p, collar, 0), y = joint(p, collar, 4), z = joint(p, collar, 8);
  const ax = joint(p, hand, 0) - x, ay = joint(p, hand, 4) - y, az = joint(p, hand, 8) - z;
  const length = Math.hypot(ax, ay, az);
  if (length < 0.1) return;
  const a = ax / length, b = ay / length, c = az / length;
  const co = Math.cos(angle), si = Math.sin(angle);
  for (const bone of [collar, upper, fore]) {
    const k = bone * 12;
    for (let j = k; j < k + 4; j++) {
      const w = j === k + 3 ? 1 : 0;
      const X = p[j] - w * x, Y = p[j + 4] - w * y, Z = p[j + 8] - w * z;
      const dot = (a * X + b * Y + c * Z) * (1 - co);
      p[j] = w * x + X * co + (b * Z - c * Y) * si + a * dot;
      p[j + 4] = w * y + Y * co + (c * X - a * Z) * si + b * dot;
      p[j + 8] = w * z + Z * co + (a * Y - b * X) * si + c * dot;
    }
  }
}

export function settleShoulders(p, actor) {
  // Subtract the lift already present in the solved clip. Follow the
  // pelvis rather than starting an independent weight-shift cycle.
  const height = (joint(p, B.UAL, 4) + joint(p, B.UAR, 4)) / 2 - joint(p, B.NEK, 4);
  actor.height ??= height;
  const rise = Math.max(0, actor.rise - 15 * Math.max(0, height - actor.height));
  const lead = -actor.lead * Math.max(-1, Math.min(1, joint(p, B.PEL, 0) / 0.022));
  roll(p, B.CLL, B.UAL, B.FAL, B.HAL, rise + lead);
  roll(p, B.CLR, B.UAR, B.FAR, B.HAR, lead - rise);
}
