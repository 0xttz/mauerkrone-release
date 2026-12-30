import { pickupOffset } from './stock-pickup.js';
import { Mesher, LAY, lin } from './kit.js';
import { ANIM } from '../data/kinds.js';
import { CLIPS } from './figures/clips.js';
import { TPS } from '../data/balance.js';
import { constructionTicks, constructionWork } from '../sim/construction.js';
import { siteLoads } from '../sim/construction-jobs.js';
import { stapel } from './construction-bild.js';
import { bauhaltung, istMeister, stillen } from './construction-gewerke.js';

const { abs, min, max, PI, hypot } = Math;
const clamp = t => max(0, min(1, t));
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const timber = { lay: LAY.TIMBER, c: lin('#845d39') };
const neutral = [1, 1, 1];
const worker = -0.71, delivery = -0.13, depot = 0.81;
// Door center, front wall and step height in models/stadt.js (mirrored after variant 5).
const doors = [
  [-0.10, 0.26, 0.16], [-0.02, 0.79, 0.34], [-0.30, -0.21, 0.15],
  [-0.32, 0.66, 0.06], [0, 0.38, 0.12], [-0.12, 0.36, 0.16],
];

function bench(m) {
  for (const x of [-1.04, -0.16, 0.82]) {
    for (const z of [-1, 1]) m.beam(x, -0.09, z * 0.145, x, 0.25, z * 0.065, 0.064, timber);
    m.box(x, 0.217, 0, 0.095, 0.05, 0.28, timber);
  }
  m.box(-0.02, 0.26, 0, 2.4, 0.055, 0.265, timber);
  m.box(-0.11, 0.21, 0.12, 0.065, 0.09, 0.20, timber);
}

function bundle(m, stone, half = false) {
  // Match the stockyard's pair of beams or dressed stones. The underside is
  // visible in a carrier's hands, unlike a pile resting on the ground.
  m.groundAO = false;
  if (stone) {
    m.box(0, 0, 0, half ? 0.46 : 0.78, 0.018, 0.222, { ...timber, skip: '' });
    m.box(half ? 0 : -0.177, 0.018, 0, 0.342, 0.066, 0.21, { lay: LAY.PLAIN, c: lin('#c4bcae'), taper: 0.008 });
    if (!half) m.box(0.165, 0.018, 0, 0.325, 0.066, 0.204, { lay: LAY.PLAIN, c: lin('#9d9c97'), taper: 0.012 });
  } else {
    const beams = half ? [[0, 0.82, '#a37c54']] : [[-0.057, 0.82, '#a37c54'], [0.057, 0.75, '#806143']];
    for (const [z, length, color] of beams) {
      m.box(0, 0, z, length, 0.084, 0.108, { lay: LAY.TIMBER, c: lin(color), skip: 'ew' });
      m.box(0, 0, z, length, 0.084, 0.108, { lay: LAY.PLAIN, c: lin('#cca777'), skip: 'btsn' });
    }
  }
}

function clear(view, site, checkPeople) {
  const w = view.world, { x, y, z, s, c } = site;
  for (const dx of [-1.22, -0.74, -0.24, 0.24, 0.74, 1.22]) {
    const px = x + dx * c, pz = z - dx * s, tile = w.idx(px, pz);
    if (!w.inside(px, pz) || w.wk[tile] || w.nav.solid[tile] || w.moat[tile]
      || w.occ[tile] && !view.opts?.hide?.(w.bld(w.occ[tile]))
      || abs(w.hAt(px, pz) - y) > 0.09 || abs(w.hAt(px + s * 0.4, pz + c * 0.4) - y) > 0.075
      || checkPeople && w.some(px, pz, 0.45, u => !u.inside && !u.up)) return false;
  }
  return true;
}

function reserved(crews, site, id) {
  for (const [otherId, other] of crews) {
    if (otherId === id) continue;
    const a = other.site;
    if (abs(a.x - site.x) < 0.88 + 0.84 * (abs(a.c) + abs(site.c))
      && abs(a.z - site.z) < 0.88 + 0.84 * (abs(a.s) + abs(site.s))) return true;
  }
  return false;
}

// Keep the first clear side facing the player. Local +Z points into the plot.
function workplace(view, b) {
  const w = view.world, eye = view.auge;
  let site = null, best = -Infinity;
  for (const [c, s] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
    if ((s ? b.d : b.w) < 3) continue;
    const edge = (s ? b.w : b.d) / 2 + 0.35;
    const x = b.cx - s * edge, z = b.cz - c * edge;
    const score = (b.cx - eye.x) * s + (b.cz - eye.z) * c;
    if (score <= best) continue;
    const y = w.hAt(x + worker * c, z - worker * s);
    const spot = { x, y, z, c, s, yaw: Math.atan2(s, c), version: w.nav.ver };
    if (!reserved(view.crews, spot, b.id) && clear(view, spot, true)) { site = spot; best = score; }
  }
  return site;
}

const crewVisibility = (b, eye) => ease((81 - hypot(b.cx - eye.x, b.cz - eye.z, b.y - eye.y)) / 10);

// Four sites can face the same walkable tile. Offset the trestles clockwise:
// each occupies [-.475, .185] across and [.195, .495] towards its own site.
function trestle(m) {
  for (const x of [-0.29, 0.29]) {
    for (const z of [-1, 1]) m.beam(x, -0.18, z * 0.115, x, 0.28, z * 0.063, 0.058, timber);
    m.box(x, 0.23, 0, 0.064, 0.05, 0.26, timber);
  }
  m.box(0, 0.26, 0, 0.66, 0.055, 0.30, timber);
  m.box(0, 0.045, 0, 0.58, 0.035, 0.24, timber);
}

function prop(name) {
  const mesh = new Mesher();
  if (name === 'bench') trestle(mesh);
  else bundle(mesh, name.startsWith('stone'), name.endsWith('-half'));
  return mesh;
}

function facing(b, x, z) {
  const dx = max(b.x, min(b.x + b.w, x)) - x;
  const dz = max(b.z, min(b.z + b.d, z)) - z;
  return dx || dz ? Math.atan2(dx, dz) : Math.atan2(b.cx - x, b.cz - z);
}

const reach = 0.345, offset = -0.145, top = 0.315, thickness = 0.084;
const pickupReach = 0.275, pickupTop = 0.397;
// Staged preview only: its trestle is lower, so the load on it ends where the hammer lands, 0.34 above the ground (arbeit-schlag.js).
const previewTop = 0.34 - thickness, grip = 0.508;
const materials = ['wood', 'stone'];
const loadName = (name, amount) => amount <= 2 ? name + '-half' : name;

// Size the rows once from the order, never from the number already delivered.
// The largest order (43 loads) fits even if one worker delivers everything.
function rackFor(site) {
  const capacity = Math.ceil(site.required.wood / 4) + Math.ceil(site.required.stone / 4);
  const places = capacity <= 8 ? 2 : 6, scale = places === 2 ? 0.63 : 0.38;
  // Leave the worker's grip clear above every completed course, even on a
  // single crowded bench. Large projects use a low pallet instead.
  const courses = Math.ceil(capacity / places);
  return { scale, places, height: min(top, 0.421 - courses * thickness * scale) };
}
function slot(rack, index) {
  const place = index % rack.places, layer = Math.floor(index / rack.places);
  const x = rack.places === 2 ? 0 : (place % 2 ? 0.163 : -0.163);
  // Reverse each short row so the third load stacks on the second, keeping
  // the first stone tray visible next to both timber deliveries.
  const z = rack.places === 2 ? ((place + layer) % 2 ? -0.075 : 0.075) : (1 - Math.floor(place / 2)) * 0.094;
  return { x: offset + x, y: rack.height + layer * thickness * rack.scale, z: reach + z };
}

// The smithy's front bay stays clear between the posts at +/-1.31.
// Set the board above the late iron bars, with its feet outside them.
function forgeShelf() {
  const m = new Mesher();
  for (const x of [-1.12, 1.12]) {
    m.box(x, -0.18, 0, 0.08, 0.44, 0.16, timber);
    m.box(x, 0.22, 0, 0.12, 0.04, 0.26, timber);
  }
  m.box(0, 0.26, 0, 2.44, 0.055, 0.25, timber);
  return m;
}

function shelfLane(w, b, x, z, c, s) {
  if (b.t !== 'smith' || w.bld(w.occ[w.idx(x, z)])?.t !== 'stock') return;
  const front = b.rot * PI / 2;
  if (c * Math.cos(front) + s * Math.sin(front) > -0.99) return;
  // Each of the four delivery tiles owns one column, even in saves without a trip history.
  return ((x - b.cx) * c - (z - b.cz) * s) * 0.61;
}

function shelfSlot(lane, rack, index) {
  return { x: lane, y: top + index * thickness * rack.scale, z: -1.8 };
}

// site: b.site, nach dem Fertigwerden der letzte Stand davon (r.akte), solange das Bild noch nachläuft
// progress: Baustand im Bild (construction-bild.js), nicht b.prog. Verbautes verschwindet vom Stapel, sobald es am Bau sitzt
function workstations(view, b, r, progress, form, site) {
  const w = view.world, { drops, workers } = site;
  stillen(view, b); const still = view.trupps?.get(b.id)?.still, loads = stapel(site, siteLoads(site), progress).filter(q => !still?.has(q.load)), rack = rackFor(site);
  let shelfDrawn = false; const baenke = view.trupps?.get(b.id)?.baenke, stehen = r.boecke = []; if (baenke) baenke.length = 0;
  const place = (x, z, drop) => {
    const tile = w.idx(x, z);
    if (w.wk[tile] || w.nav.solid[tile]) return;
    const yaw = facing(w.bld(b.tw) || b, x, z), c = Math.cos(yaw), s = Math.sin(yaw);
    const lane = shelfLane(w, b, x, z, c, s);
    if (lane == null && w.occ[tile] && !view.opts?.hide?.(w.bld(w.occ[tile]))) return;
    const base = lane == null ? { cx: x, cz: z, y: w.hAt(x, z) } : b;
    const put = (name, dx, dy, dz, scale, sy = 1) => { const g = view.group('site-' + name, () => form(name === 'shelf' ? forgeShelf() : prop(name))), ort = [base.cx + dx * c + dz * s, base.y + dy, base.cz - dx * s + dz * c, c, s, neutral, 1, 0, r.rnd]; g.put(...ort, scale, sy); if (name === 'bench' || name === 'shelf') stehen.push([g, ort, sy]); };
    // Auch die Bauleute sehen nur die tatsächlich aufliegende Lieferung.
    const bank = lane == null && baenke && { x, z, yaw, material: null };
    if (lane == null) { put('bench', offset, 0, reach, 1, rack.height / top); baenke?.push([base.cx + offset * c + reach * s, base.cz - offset * s + reach * c, c, s, bank]); }
    else if (!shelfDrawn) {
      put('shelf', 0, 0, -1.8, 1);
      shelfDrawn = true;
    }
    if (!drop) return;
    // What is left closes up from below, so no layer ever loses its support and the next load always lands on top.
    let index = 0;
    for (const { load, amount } of loads) {
      if (load.tx !== x || load.tz !== z) continue;
      const p = lane == null ? slot(rack, index) : shelfSlot(lane, rack, index);
      index++;
      put(loadName(load.material, amount), p.x, p.y, p.z, rack.scale);
      if (bank) bank.material = load.material;
    }
  };
  for (const drop of drops) place(drop.tx, drop.tz, drop);
  for (const id of workers) {
    const job = w.unit(id)?.siteJob;
    if (!job || job.id !== b.id || drops.some(p => p.tx === job.tx && p.tz === job.tz)) continue;
    place(job.tx, job.tz);
  }
}

// A reserved load belongs at the store even if its carrier is out of frame.
// Several deliveries may share a loading point once the previous load has left.
export function preparePickup(view, u, spaet = false) {
  const job = u.siteJob, w = view.world;
  const site = w.bld(job.id)?.site;
  if (!job.store || job.phase === 'work' || u.hp <= 0 || !site || istMeister(view, u)) return;
  const store = w.bld(job.store);
  if (!store || store.gone || !store.on || !crewVisibility(store, view.auge)) return;
  const { x, z } = job, tile = w.idx(x, z);
  if (w.wk[tile] || w.nav.solid[tile]) return;
  const side = facing(store, x, z), s = Math.sin(side), c = Math.cos(side);
  const put = (name, height, scale, dx, dz, sy = 1) => view.siteProp(name, prop).put(x + dz * s + dx * c,
    w.hAt(x, z) + height, z + dz * c - dx * s, c, s, neutral, 1, 0, 0, scale, sy);
  const seen = view.loadingPoints ||= new Set();
  // Two adjoining stores can serve the same tile from different sides.
  const point = store.id * w.N * w.N + tile;
  if (!seen.has(point)) {
    seen.add(point);
    put('bench', 0, 1, offset, reach, pickupTop / top);
  }
  if (job.phase === 'fetch' && (job.arrived == null || spaet) && job.amount > 0) put(loadName(job.material, job.amount), pickupTop, rackFor(site).scale, pickupOffset, pickupReach);
}

// Stage owns the person and their single stable id. These props follow the
// interpolated body, including turns and sidesteps, even when the site is offscreen.
export function equipBuilder(view, u, m, T, o) {
  const pose = bauhaltung(m, o); if (pose && m.bau.heim && u.siteJob?.phase === 'fetch' && u.siteJob.arrived != null) preparePickup(view, u, true); // er kommt erst noch, solange liegt seine Last am Lager
  if (pose && !(m.bau.heim && u.siteJob?.phase === 'carry')) return pose; // arbeitet am Bau selbst oder holt gerade auf
  const job = u.siteJob, w = view.world, b = job && w.bld(job.id);
  if (!b?.site || b.gone || u.job !== b.id || u.inside || u.under || u.hp <= 0 || o.fade >= 0.99) return;
  const fetch = job.phase === 'fetch';
  if (job.phase === 'work' || fetch && job.arrived == null) return;
  const name = fetch ? job.material : u.carry, amount = fetch ? job.amount : u.cn;
  if (!materials.includes(name) || !amount) return;
  const target = fetch ? w.bld(job.store) : w.bld(b.tw) || b;
  if (!target || target.gone) return;
  const x = fetch ? job.x : job.tx, z = fetch ? job.z : job.tz;
  const yaw = facing(target, x, z), c = Math.cos(yaw), s = Math.sin(yaw);
  const y = w.hAt(x, z);
  const elapsed = job.arrived == null ? 0 : clamp((T - job.arrived) / 3);
  const hand = fetch ? ease((elapsed - 0.32) / 0.68) : 1 - ease((elapsed - 0.18) / 0.82);
  const rack = rackFor(b.site);
  let dx = x + s * pickupReach + c * pickupOffset, dz = z + c * pickupReach - s * pickupOffset, dy = y + pickupTop;
  const unloading = !fetch && job.arrived != null;
  const lane = unloading ? shelfLane(w, b, x, z, c, s) : null;
  if (unloading) {
    let index = 0;
    const still = view.trupps?.get(b.id)?.still; for (const { load } of stapel(b.site, siteLoads(b.site), view.rec?.get(b.id)?.stand?.p ?? 0)) if (!still?.has(load) && load.tx === x && load.tz === z) index++;
    const p = lane == null ? slot(rack, index) : shelfSlot(lane, rack, index);
    dx = (lane == null ? x : b.cx) + c * p.x + s * p.z;
    dz = (lane == null ? z : b.cz) - s * p.x + c * p.z;
    dy = (lane == null ? y : b.y) + p.y;
  }
  const hx = m.x + Math.sin(m.yaw) * 0.205 * o.scale;
  const hz = m.z + Math.cos(m.yaw) * 0.205 * o.scale;
  const angle = m.yaw - yaw;
  const turn = yaw + Math.atan2(Math.sin(angle), Math.cos(angle)) * hand;
  const hy = m.y + 0.508 * o.scale;
  // Reach over the near row before lowering the load onto its own support.
  const slide = unloading ? 1 - ease((elapsed - 0.08) / 0.5) : hand;
  const lower = unloading ? 1 - ease((elapsed - 0.5) / 0.5) : hand;
  let px = dx + (hx - dx) * slide, pz = dz + (hz - dz) * slide, height = dy + (hy - dy) * lower;
  if (lane != null) {
    // Clear the posts sideways before reaching over a full column.
    const across = 1 - ease(elapsed / 0.28), ahead = 1 - ease((elapsed - 0.28) / 0.34);
    px = dx + (hx - dx) * (abs(c) > 0.5 ? across : ahead);
    pz = dz + (hz - dz) * (abs(c) > 0.5 ? ahead : across);
    const lift = max(hy, dy + 0.04);
    height = dy + (lift - dy) * lower + (hy - lift) * across;
  }
  view.siteProp(loadName(name, amount), prop).put(px, height, pz, Math.cos(turn), Math.sin(turn), neutral, 1, 0, m.seed, rack.scale);
  // The generic wood/stone props are shoulder and back loads. This transfer
  // instead uses the two-handed carry clip throughout, including short stops.
  o.carry = null;
  if (job.arrived != null) {
    const phase = fetch ? 0.46 + 0.5 * elapsed : 0.03 + 0.43 * elapsed;
    return [ANIM.knead, (8 + phase - m.seed * 7.31) * 1.15];
  }
  return [ANIM.carry, max(0, T - m.anT) / TPS];
}

export function prepareCrew(view, b, r, progress, form) {
  const akte = b.site || r.nach && r.akte; if (akte) return workstations(view, b, r, progress, form, akte);
  if (!view.opts?.previewCrew) return;
  const w = view.world, visibility = crewVisibility(b, view.auge);
  if (!visibility || b.burn || b.att || b.pl < 0) return;
  const work = constructionWork(b, progress);
  if (!work) return;
  const crews = view.crews ||= new Map();
  if (crews.size >= 8 && !crews.has(b.id)) return;
  if (r.site === undefined) r.site = crews.get(b.id)?.site ?? workplace(view, b);
  const site = r.site;
  if (!site) return;
  if (site.version !== w.nav.ver || w.nav.dirty || !crews.has(b.id) || site.buildings !== w.blds.length) {
    if (reserved(crews, site, b.id) || !clear(view, site, false)) { r.site = null; return; }
    site.version = w.nav.ver;
    site.buildings = w.blds.length;
  }
  const { x, y, z, c, s } = site;
  const put = (name, dx, dy, dz = 0.315, angle = 0, sy = 1) => {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    view.group('crew-' + name, () => {
      const mesh = new Mesher();
      if (name === 'bench') bench(mesh);
      else bundle(mesh, name === 'stone');
      return form(mesh);
    }).put(x + c * dx + s * dz, y + dy, z - s * dx + c * dz, c * cos - s * sin, s * cos + c * sin, neutral, 1, 0, r.rnd, 1, sy);
  };
  put('bench', 0, 0, 0.315, 0, previewTop / top);
  // One bundle per paid trip, the next one always on top.
  site.loads ||= Array.from({length: work.trips}, (_, i) => constructionWork(b, (i + 0.05) / work.trips).material);
  let layer = 0;
  for (let i = work.trips - 1; i >= work.trip + Number(work.cycle >= 0.1); i--) {
    put(site.loads[i], 0.76, previewTop + thickness * layer++);
  }
  // The same mesh leaves the rack, rests in both hands and lands under the hammer.
  const cycle = work.cycle;
  const outward = clamp((cycle - 0.16) / 0.3);
  const reach = ease((cycle - 0.10) / 0.08) - ease((cycle - 0.43) / 0.11);
  const back = ease((cycle - 0.56) / 0.11) - ease((cycle - 0.91) / 0.09);
  const dx = depot + (delivery - depot) * (outward - clamp((cycle - 0.62) / 0.38));
  const dz = -0.06 * (reach + back);
  const carrier = { dx, dz, angle: back * PI / 2 - reach * 1.12 };
  if (work.carrying) {
    const lift = ease((cycle - 0.10) / 0.085), lower = ease((cycle - 0.46) / 0.1);
    const ground = w.hAt(x + c * dx + s * dz, z - s * dx + c * dz) - y;
    const height = previewTop + thickness * layer * (1 - lift) + (grip - previewTop + ground) * (lift - lower);
    const hold = dx + 0.205 * Math.sin(carrier.angle);
    put(work.material, hold + (0.76 - dx) * (1 - lift) + (-0.44 - dx) * lower,
      height, 0.315 + (dz + 0.205 * Math.cos(carrier.angle) - 0.315) * (lift - lower), carrier.angle);
  } else if (cycle >= 0.56) put(work.material, -0.44, previewTop);
  const duration = constructionTicks(b) / TPS;
  crews.set(b.id, { b, site, work, carrier, progress, duration, seed: r.rnd, visibility,
    frame: view.frame, finish: w.t + view.alpha + (1 - progress) * duration * TPS });
}

export function drawCrew(view, add) {
  if (!view.opts?.previewCrew || !view.crews?.size) return;
  const w = view.world;
  for (const [id, crew] of view.crews) {
    const { b, site, work, carrier, progress, duration, seed, finish } = crew;
    const exit = (w.t + view.alpha - finish) / TPS;
    const visibility = exit >= 0 ? crewVisibility(b, view.auge) : crew.visibility;
    if (!visibility || exit >= 1.55 || b.gone || b.site || (view.frame !== crew.frame && (exit < -0.001 || !view.rec.get(id)?.vis))) {
      view.crews.delete(id);
      continue;
    }
    const { x, z, c, s, yaw } = site, { cycle, trip } = work;
    const time = duration * progress, show = visibility * ease(time / 0.15);
    const draw = (kind, offset, dx, dz, angle, anim, t, visible = show, step = 0) => {
      const px = x + c * dx + s * dz, pz = z - s * dx + c * dz;
      add(kind, px, w.hAt(px, pz) + step, pz, yaw + angle, ANIM[anim], t, {
        id: 31e6 + id * 2 + offset, seed: (seed + offset * 0.41) % 1, fade: 1 - visible
      });
    };
    if (exit >= 0) {
      // Stop on the threshold. The closed leaf is part of the continuous facade.
      if (!clear(view, site, false)) { view.crews.delete(id); continue; }
      const front = b.t === 'house' && !b.lvl && abs(Math.cos(b.rot * PI / 2 - yaw) + 1) < 0.01;
      const variant = (b.v || 0) % 12;
      const [doorX, doorZ, rise] = doors[variant % 6];
      for (const offset of [0, 1]) {
        const start = offset ? depot : worker, t = exit - offset * 0.38;
        const u = clamp(t / 1.15);
        if (u >= 1) continue;
        const align = start * (1 - ease(u / 0.42));
        const dx = front ? align + doorX * (variant < 6 ? -1 : 1) * ease((u - 0.41) / 0.38) : start * (1 + 0.48 * ease(u));
        const approach = clamp((u - 0.24) / 0.61);
        const brake = max(0, approach - 0.72);
        const stride = (approach - brake * brake / 0.56) / 0.86;
        const dz = front ? (2.35 - doorZ - 0.31) * stride : -0.38 * ease(u);
        const turn = (offset ? -1 : 1) * ease(u / 0.13) * (front ? 1.32 * (1 - ease((u - 0.24) / 0.17)) : -2.32);
        const end = 2.35 - doorZ - dz;
        const step = front ? rise * ease((0.54 - end) / 0.23) : 0;
        const fade = ease((1 - u) / (front ? 0.13 : 0.27));
        const idle = !u || front && u >= 0.78;
        draw(offset ? 'woodcutter' : 'peasant', offset, dx, dz, turn, idle ? 'idle' : 'walk', duration + exit, visibility * fade, step);
      }
      continue;
    }

    // The hammer reaches the rail at 85% of each trip.
    const H = CLIPS.hammer.hit, a = H / 3, hit = cycle < 0.56 ? a * cycle / 0.56 : cycle < 0.85 ? a + (H - a) * (cycle - 0.56) / 0.29 : H + (1 - H) * (cycle - 0.85) / 0.15;
    draw('peasant', 0, worker, 0, 0.29, 'hammer', (trip + hit) * CLIPS.hammer.dur);
    const anim = work.phase === 'carry' ? 'carry' : work.phase === 'return' ? 'walk' : 'knead';
    const handSeed = (seed + 0.41) % 1;
    const gripTime = (8 + 2 * trip + cycle + (work.phase === 'place' ? 0.94 : 0.4) - handSeed * 7.31) * 1.15;
    draw('woodcutter', 1, carrier.dx, carrier.dz, carrier.angle, anim, anim === 'knead' ? gripTime : time);
  }
}
