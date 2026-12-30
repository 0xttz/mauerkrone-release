import { WATER_Y } from '../data/balance.js';
import { liegt } from '../sim/preussen-glocke.js';
import { litterIds, litterRoster } from '../sim/litters.js';
import { animInfo } from './figures.js';
import { makeLitter, grip, bearer } from './gate-litter.js';

const { sin, cos, abs, atan2, hypot, min, max, PI } = Math;
const wrap = a => atan2(sin(a), cos(a));
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => min(b, max(a, x));
const smooth = x => x * x * (3 - 2 * x);
// Keep the wicker hats off the canvas and vary the pairings between litters.
const clothes = [[0.24, 0.34, 0.44], [0.34, 0.44, 0.24], [0.44, 0.24, 0.34], [0.34, 0.24, 0.44]];
// A pair shares a cadence but not a build. Half cycles exchange the lead foot.
const crews = [
  { size: 1.024, difference: 0.008, foot: 0.5 },
  { size: 0.983, difference: -0.009, foot: 0 },
  { size: 1.005, difference: -0.009, foot: 0.5 },
  { size: 0.972, difference: 0.007, foot: 0 },
];
// Palm heights over a half cycle of the loaded walk, measured on the rig.
// The heel strike comes before the next step, not exactly at phase zero.
const palms = [0.503, 0.512, 0.519, 0.525, 0.532, 0.535, 0.536, 0.536, 0.534, 0.525, 0.508, 0.498];
const cycle = p => p - Math.floor(p);
function palmHeight(phase) {
  const x = cycle(phase * 2) * palms.length, i = Math.floor(x);
  return lerp(palms[i], palms[(i + 1) % palms.length], x - i);
}

const offsets = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6];

// Death events carry kind and id, but no longer have the full unit record.
export function isFieldPatient(w, u) {
  return u.pl === 0 && (u.u ?? u.kind) === 'militia' && !!w.flags.g && litterRoster(w).includes(u.id);
}

function floorAt(w, u, x, z) {
  if (u.up) {
    const h = w.nav.deck[w.idx(x, z)];
    return h > -90 ? h : u.y;
  }
  // Bartenstein's winter ford is covered in ice, above the river bed.
  return max(WATER_Y, w.hAt(x, z));
}

function clear(w, u, x, z) {
  if (!w.inside(x, z)) return false;
  const i = w.idx(x, z);
  return u.up ? w.nav.deck[i] > -90 : w.nav.pass(i, u.pl);
}

function nearbyBlock(w, u, x, z) {
  for (let i = (x | 0) - 1; i <= (x | 0) + 1; i++) for (let j = (z | 0) - 1; j <= (z | 0) + 1; j++) {
    if (!clear(w, u, i, j) && hypot(x - clamp(x, i, i + 1), z - clamp(z, j, j + 1)) < 1) return true;
  }
  return false;
}

// Project the footprint onto the grid axes and the litter's own axes.
// The ends taper from the two rails to each bearer's stance at rest.
function fit(w, u, x, z, yaw) {
  const reach = 0.96, rail = 0.69, width = 0.26;
  const dx = sin(yaw), dz = cos(yaw);
  const a = abs(dx), b = abs(dz), half = (a + b) / 2;
  const ex = max(reach * a, rail * a + width * b) + 0.5;
  const ez = max(reach * b, rail * b + width * a) + 0.5;
  let sx = x, sz = z, blocked;
  for (let pass = 0; pass < 5; pass++) {
    blocked = false;
    const cx = sx | 0, cz = sz | 0;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
      const px = sx - i - 0.5, pz = sz - j - 0.5;
      const lx = ex - abs(px), lz = ez - abs(pz);
      if (min(lx, lz) < 1e-6 || clear(w, u, i, j)) continue;
      const along = px * dx + pz * dz, cross = px * dz - pz * dx;
      const ld = reach + half - abs(along), ln = width + half - abs(cross);
      const shift = min(lx, lz, ld, ln);
      if (abs(along) + abs(cross) > reach + max(a, b)) continue;
      if (shift < 1e-6) continue;
      blocked = true;
      // A continuous wall requires a push away from its face, not along it.
      if (lz < 1 && lz < lx && !clear(w, u, i - Math.sign(px), j)) sz += Math.sign(pz) * lz;
      else if (lx < 1 && lx < lz && !clear(w, u, i, j - Math.sign(pz))) sx += Math.sign(px) * lx;
      else if (shift === lx) sx += Math.sign(px) * shift;
      else if (shift === lz) sz += Math.sign(pz) * shift;
      else {
        const lengthwise = shift === ld;
        const push = Math.sign(lengthwise ? along : cross) * shift;
        sx += push * (lengthwise ? dx : dz);
        sz += push * (lengthwise ? dz : -dx);
      }
    }
    if (!blocked) break;
  }
  return { x: sx, z: sz, shift: hypot(sx - x, sz - z), blocked };
}

// Either end can lead. On reverse orders the bearers exchange the lead
// with their feet instead of swinging the stretcher through a half turn.
function axisTurn(a) {
  const turn = wrap(a);
  return abs(turn) > PI / 2 ? turn - Math.sign(turn) * PI : turn;
}

function heading(w, u, x, z, prior, dt) {
  const vx = (u.x - u.ox) * 2, vz = (u.z - u.oz) * 2;
  let best = 0, cost = Infinity;
  for (const n of offsets) {
    const turn = axisTurn(u.yaw + n * PI / 12 - prior);
    const yaw = prior + turn;
    let score = 0.06 * abs(n) + 0.14 * abs(turn);
    if (score >= cost) continue;
    const p = fit(w, u, x, z, yaw);
    score += 5 * p.shift + (p.blocked ? 5 : 0);
    if (score >= cost) continue;
    // Start the turn before the front bearer steps into the obstruction.
    if (vx || vz) score += min(0.6, 3 * fit(w, u, x + vx, z + vz, yaw).shift);
    const dx = bearer * sin(yaw), dz = bearer * cos(yaw);
    const rise = abs(floorAt(w, u, p.x + dx, p.z + dz) - floorAt(w, u, p.x - dx, p.z - dz));
    score += max(0, rise - 0.23);
    if (score < cost) { best = turn; cost = score; }
    if (cost < 0.06) break;
  }
  return prior + clamp(best, -dt * 0.28, dt * 0.28);
}

function place(entry, w, u, T) {
  const a = clamp(T - w.t, 0, 1);
  let x = lerp(u.ox, u.x, a), z = lerp(u.oz, u.z, a);
  const dt = T - entry.t, fresh = !Number.isFinite(dt) || dt < 0 || dt > 12 || hypot(x - entry.x, z - entry.z) > 2.5;
  const prone = u.anim === 'idle' && !u.up && liegt(w, u);
  if (!fresh && dt === 0) return;
  const prior = fresh ? u.yaw : entry.yaw;
  if (fresh || x !== entry.rawX || z !== entry.rawZ) {
    entry.rawX = x; entry.rawZ = z;
    entry.yaw = heading(w, u, x, z, prior, fresh ? Infinity : dt);
    const p = fit(w, u, x, z, entry.yaw);
    // Slow the whole assembly through corners. Do not slide or rotate at rest.
    const travel = fresh ? 0 : hypot(p.x - entry.x, p.z - entry.z);
    if (!fresh && travel > dt * 0.22) {
      const rate = dt * 0.22 / travel;
      entry.yaw = lerp(prior, entry.yaw, rate);
      p.x = lerp(entry.x, p.x, rate);
      p.z = lerp(entry.z, p.z, rate);
    }
    // Stay within half a tile of the order. The detour ends on open ground.
    const distance = hypot(p.x - x, p.z - z);
    if (distance && (p.shift || nearbyBlock(w, u, x, z))) {
      const k = min(1, 0.5 / distance);
      x = lerp(x, p.x, k); z = lerp(z, p.z, k);
    }
  } else {
    x = entry.x; z = entry.z;
  }
  if (!fresh) {
    const gait = animInfo('peasant', 'carry').gait * entry.crew.size;
    const step = (x - entry.x) * sin(entry.yaw) + (z - entry.z) * cos(entry.yaw);
    const pivot = bearer * wrap(entry.yaw - prior);
    const distance = hypot(x - entry.x, z - entry.z);
    // Each end travels an arc through turns. Count only real travel.
    entry.stride += (step < 0 ? -1 : 1) * hypot(distance, pivot) / gait;
  }
  entry.prone = prone;
  // Match FigureView's 0.32 s blend between the two stances.
  entry.rest = fresh ? +prone : clamp(entry.rest + (prone ? dt : -dt) / 3.2, 0, 1);
  entry.x = x; entry.z = z; entry.t = T;
}

function bearerPose(entry, w, u, side, down) {
  const { x, z, dx, dz, crew, stride } = entry;
  const scale = crew.size + side * crew.difference;
  const offset = side * (grip + (bearer - grip + 0.095 * down) * scale);
  const ax = x + dx * offset, az = z + dz * offset;
  const y = floorAt(w, u, ax, az), phase = cycle(-side * stride);
  return { side, scale, phase, x: ax, y, z: az, lift: palmHeight(phase) * scale };
}

function display(entry, w, u, add, anim, figures) {
  const { group, x, z, dx, dz, yaw, rest, t } = entry;
  const down = smooth(rest);
  const front = bearerPose(entry, w, u, 1, down), back = bearerPose(entry, w, u, -1, down);
  // One rigid litter joins both grips. On the ground only the slope remains.
  const slope = (front.y - back.y + (front.lift - back.lift) * (1 - down)) / (2 * grip);
  const mid = (front.y + back.y) / 2;
  let ground = mid + 0.085;
  if (rest > 0) {
    // Let the cloth and its folded edges clear convex ground.
    for (const a of [-0.54, 0, 0.54]) for (const b of [-0.23, 0, 0.23]) {
      const h = floorAt(w, u, x + a * dx + b * dz, z + a * dz - b * dx);
      ground = max(ground, h - a * slope + 0.056);
    }
  }
  const y = entry.y = lerp(mid + (front.lift + back.lift) / 2, ground, down);
  group.position.set(x, y, z);
  group.rotation.set(-Math.atan(slope), yaw, 0, 'YXZ');
  group.scale.z = hypot(1, slope);

  const outfit = clothes[u.id % clothes.length];
  const oldPoses = figures?.lagen, oldHeight = figures?.heightAt;
  // Limit both overrides to this litter, preserving wall and ladder poses.
  const poses = entry.poses;
  try {
    if (figures) figures.lagen = poses;
    for (const person of [back, front]) {
      const { side, scale, x: ax, y: ay, z: az, phase } = person;
      const seed = outfit[side > 0 ? 0 : 1];
      const id = -2 * u.id - (side === 1 ? 1 : 0);
      const facing = yaw + (side > 0 ? PI : 0);
      const action = entry.prone ? anim.ill : anim.carry;
      // At rest each bearer leans in and occasionally looks down the column.
      const breath = t / (7 + (u.id % 3) * 0.6 + side * 0.35) + id * 1.73;
      const glance = rest === 1 ? 0.51 * sin(0.47 * breath) : 0;
      poses.set(id, { x: ax, y: ay, z: az, yaw: facing, anim: action, t: t / 10,
        ph: entry.prone ? 0.22 + 0.19 * sin(breath) : phase });
      add('peasant', ax, ay, az, facing, action, t / 10, { id, seed, scale, ry: glance, patientId: u.id, side });
    }
    // The patient rests on the stretcher's pitched plane.
    const px = x - dx * 0.095, pz = z - dz * 0.095, py = y - 0.04 - 0.095 * slope;
    if (figures) figures.heightAt = (a, b) => py + slope * ((a - px) * dx + (b - pz) * dz);
    add('peasant', px, py, pz, yaw, anim.sleep, t / 10, { id: u.id, seed: outfit[2], scale: 0.96 });
  } finally {
    if (figures) {
      figures.heightAt = oldHeight;
      figures.lagen = oldPoses;
    }
  }
}

export class FieldLitters {
  constructor(parent) {
    this.parent = parent;
    this.entries = new Map();
  }
  remove(id) {
    const e = this.entries.get(id);
    if (!e) return;
    this.parent.remove(e.group);
    e.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
    this.entries.delete(id);
  }
  update(w, T) {
    const g = w.flags.g;
    const ids = g?.akt === 3 && !g.stagedBrother && !g.stagedWounded && g.litterStart == null ? litterIds(w) : [];
    for (const id of this.entries.keys()) if (!ids.includes(id)) this.remove(id);
    for (const id of ids) {
      const u = w.unit(id);
      if (!u || u.hp <= 0 || u.rm || u.under || u.inside || u.pl !== 0 || u.u !== 'militia') {
        this.remove(id);
        continue;
      }
      let e = this.entries.get(id);
      if (!e) {
        const group = makeLitter();
        group.name = 'Field litter ' + id;
        this.parent.add(group);
        const crew = crews[id % crews.length];
        this.entries.set(id, e = { group, crew, stride: crew.foot, poses: new Map() });
      }
      place(e, w, u, T);
      e.dx = sin(e.yaw); e.dz = cos(e.yaw);
    }
  }
  draw(w, add, anim, figures) {
    for (const [id, e] of this.entries) {
      display(e, w, w.unit(id), add, anim, figures);
    }
  }
  // Lie beside the stretcher, keeping head and feet clear of the bearers.
  // laufe() keeps the unadjusted position separately for the next frame.
  makeRoom(w, u, m, twist) {
    if (!this.entries.size || u.pl !== 0 || !u.mil || u.up || u.tg) return twist;
    const nearby = [];
    for (const e of this.entries.values()) {
      if (abs(m.x - e.x) < 2 && abs(m.z - e.z) < 2) nearby.push(e);
    }
    if (!nearby.length && !m.room) return twist;
    const p = m.room ||= { x: 0, z: 0, turn: 0 };
    const prone = m.li || 0;
    let x = m.x, z = m.z;
    for (const e of nearby) {
      const along = clamp((x - e.x) * e.dx + (z - e.z) * e.dz, -bearer, bearer);
      const dx = x - e.x - along * e.dx, dz = z - e.z - along * e.dz;
      const d = hypot(dx, dz), gap = 0.47 + 0.18 * prone - d;
      if (gap > 0) {
        x += gap * (d > 0.01 ? dx / d : e.dz);
        z += gap * (d > 0.01 ? dz / d : -e.dx);
      }
    }
    if (!clear(w, u, x, z)) { x = m.x; z = m.z; }
    const blend = clamp(m.dt * 12, 0, 1);
    p.x = lerp(p.x, x - m.x, blend);
    p.z = lerp(p.z, z - m.z, blend);
    m.x += p.x; m.z += p.z;
    m.y = floorAt(w, u, m.x, m.z);
    if (!prone || !nearby.length) {
      p.turn = 0;
      if (!nearby.length && hypot(p.x, p.z) < 0.001) m.room = null;
      return twist;
    }
    // The three prone clips end facing forward, left and right.
    const facing = m.yaw + twist + (m.art === 'fallVR' ? -0.65 : 0);
    let best = 0, cost = Infinity;
    for (const n of offsets) {
      const turn = n * PI / 12;
      let score = 0.006 * abs(turn) + 0.009 * abs(turn - p.turn);
      if (score >= cost) continue;
      const dx = sin(facing + turn), dz = cos(facing + turn);
      for (const e of nearby) for (const d of [-0.34, 0.26, 0.54]) {
        const a = m.x + d * dx - e.x, b = m.z + d * dz - e.z;
        const along = clamp(a * e.dx + b * e.dz, -bearer, bearer);
        score += max(0, 0.49 - hypot(a - along * e.dx, b - along * e.dz));
      }
      if (score < cost) { cost = score; best = turn; }
    }
    p.turn = lerp(p.turn, best, blend);
    return twist + p.turn;
  }
  dispose() {
    for (const id of this.entries.keys()) this.remove(id);
  }
}
