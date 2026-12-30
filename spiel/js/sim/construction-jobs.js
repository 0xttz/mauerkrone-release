import { BLD } from '../data/buildings.js';
import { setAnim } from './move.js';
import { constructionTicks } from './construction.js';

const materials = ['stone', 'wood'];
const loadSize = 4;
const at = (u, x, z) => !u.up && Math.hypot(u.x - x, u.z - z) < 0.03;

// The build command already paid. Pending loads belong to this order, not to the worker.
export function startSite(w, b) {
  if (w.map.kahl || (w.mission && w.pl[b.pl].fieldArmy)) return;
  const { wood = 0, stone = 0 } = BLD[b.t].cost;
  b.ws ||= [];
  b.site = { required: { wood, stone }, delivered: { wood: 0, stone: 0 }, drops: [], loads: [], workers: [], worked: -1, prevProg: 0 };
  checkSupply(w, b);
}

function nextLoad(w, site) {
  for (const material of materials) {
    let n = site.required[material] - site.delivered[material];
    for (const id of site.workers) {
      const job = w.unit(id)?.siteJob;
      if (job?.material === material) n -= job.amount;
    }
    if (n > 0) return { material, amount: Math.min(loadSize, n) };
  }
}

// Use distinct walkable tiles directly alongside the footprint, even if the usual door is blocked.
function edge(w, b, from, reserved, origin) {
  const support = b.att && w.bld(w.occ[w.idx(b.x, b.z)]);
  const box = support || b;
  // Keep the existing routes for AI construction schedules and wall crews.
  const preferOpen = b.site && !b.att && !w.pl[b.pl].ai;
  let best, distance = Infinity, fallback, fallbackDistance = Infinity;
  function check(x, z) {
    if (!w.inside(x, z, 1)) return;
    const i = w.idx(x, z), d = (x + 0.5 - origin.x) ** 2 + (z + 0.5 - origin.z) ** 2;
    // A stockyard can be reached, but its stacks leave no room for a delivery rack.
    // Keep it as a last resort when the site has no open edge.
    const occupied = preferOpen && w.occ[i] && w.bld(w.occ[i])?.t === 'stock';
    if (occupied && d >= fallbackDistance) return;
    if (d >= distance || reserved.has(i) || !w.nav.pass(i, b.pl) || !w.nav.reach(from, i, b.pl, true)) return;
    if (occupied) {
      fallback = { tx: x + 0.5, tz: z + 0.5 };
      fallbackDistance = d;
      return;
    }
    best = { tx: x + 0.5, tz: z + 0.5 };
    distance = d;
  }
  for (let x = box.x; x < box.x + box.w; x++) {
    check(x, box.z - 1);
    check(x, box.z + box.d);
  }
  for (let z = box.z; z < box.z + box.d; z++) {
    check(box.x - 1, z);
    check(box.x + box.w, z);
  }
  // An attachment in the middle row of a thick wall is supplied at the foot of the adjoining masonry.
  if (!best && !fallback && b.att && !support) {
    const tile = w.idx(b.x, b.z);
    for (const d of w.nav.D4) {
      const side = tile + d;
      if (w.wk[side] <= 1 || w.wown[side] !== b.pl) continue;
      for (const offset of w.nav.D4) {
        const i = side + offset;
        check(i % w.N, Math.floor(i / w.N));
      }
    }
  }
  // A diagonal step beside the pickup is fine, a detour around the site is not.
  if (fallback && distance > Math.max(2, fallbackDistance)) return fallback;
  return best;
}

function originNode(w, u) {
  const home = w.bld(u.inb);
  return home ? w.idx(...w.door(home)) : w.idx(u.x, u.z);
}

// Only the first stockyard can collect its already paid timber at a finished keep.
function stores(w, b) {
  const list = w.stores(b.pl, 'stock');
  if (list.length || b.t !== 'stock') return list;
  const keep = w.bld(w.pl[b.pl].keep);
  return keep?.prog >= 1 && keep.pl === b.pl ? [keep] : list;
}

function checkSupply(w, b) {
  const site = b.site;
  const missing = b.on && !site.workers.length && nextLoad(w, site) && !stores(w, b).some(s => s.on);
  site.reason = missing ? 'nostore' : null;
}

export function needsBuilder(w, p) {
  let available = false;
  for (const b of w.blds) {
    if (!b.site || b.pl !== p.id || b.gone || !b.on) continue;
    if (b.site.workers.length) return false;
    if (available) continue;
    available = !nextLoad(w, b.site) || stores(w, b).some(s =>
      s.on && edge(w, b, w.idx(...w.door(s)), new Set(), { x: s.cx, z: s.cz }));
  }
  return available;
}

function source(w, b, u, load, exclude = -1) {
  const from = originNode(w, u);
  const reserved = new Set();
  if (exclude >= 0) reserved.add(exclude);
  for (const worker of w.units) {
    const j = worker.siteJob;
    if (!j || worker.pl !== b.pl) continue;
    reserved.add(w.idx(j.tx, j.tz));
    if (j.phase === 'fetch') reserved.add(w.idx(j.x, j.z));
  }
  let best, distance = Infinity;
  for (const store of stores(w, b)) {
    if (!store.on || store.gone) continue;
    const slot = edge(w, store, from, reserved, { x: b.cx, z: b.cz });
    if (!slot) continue;
    const { tx: x, tz: z } = slot;
    const d = Math.hypot(x - u.x, z - u.z) + Math.hypot(x - b.cx, z - b.cz);
    if (d >= distance) continue;
    best = { phase: 'fetch', store: store.id, x, z, ...load };
    distance = d;
  }
  return best;
}

export function assignBuilders(w, p, free, release = null) {
  if (!free.length) return;
  for (const b of w.blds) {
    if (!free.length) break;
    const site = b.site;
    if (!site || b.pl !== p.id || b.gone || !b.on || b.prog >= 1 || site.workers.length >= 2) continue;
    const reserved = new Set(), tried = new Set();
    for (const id of site.workers) {
      const job = w.unit(id)?.siteJob;
      if (job) reserved.add(w.idx(job.tx, job.tz));
    }
    for (let i = 0; i < free.length && site.workers.length < 2; i++) {
      const u = free[i];
      if (u.u !== 'civ' || u.siteJob || (u.job && !release) || u.inside || u.up || u.carry || u.sick || u.leave || u.crim || u.hp <= 0) continue;
      const load = nextLoad(w, site);
      if (!load && site.workers.length) break;
      if (!site.workers.length && !tried.size) {
        checkSupply(w, b);
        if (site.reason === 'nostore') break;
        site.reason = 'blocked';
      }
      // Workers in one ground region can reach the same pickup and work spots until a reservation changes.
      const region = w.nav.regions(p.id, true).lab[originNode(w, u)];
      if (tried.has(region)) continue;
      tried.add(region);
      let route = load ? source(w, b, u, load) : { phase: 'work', amount: 0, material: null };
      if (!route) continue;
      const origin = load ? route : u;
      const start = load ? w.idx(origin.x, origin.z) : originNode(w, u);
      if (load) reserved.add(start);
      let spot = edge(w, b, start, reserved, origin);
      // In a one-tile alley the only work spot can also be the nearest pickup.
      if (!spot && load) {
        reserved.delete(start);
        spot = edge(w, b, start, reserved, origin);
        if (spot) route = source(w, b, u, load, start);
      }
      if (!route || !spot) continue;
      tried.clear();
      if (u.job) release(w, u);
      site.reason = null;
      u.job = b.id;
      u.cn = 0; // Older saves can retain a bucket count on an empty hand.
      u.siteJob = { id: b.id, ...route, ...spot };
      u.q = []; u.path = null; u.wait = 0; u.pause = ''; u.pauseT = 0;
      site.workers.push(u.id);
      b.ws.push(u.id);
      reserved.add(w.idx(spot.tx, spot.tz));
      free.splice(i--, 1);
    }
  }
}

export function pickupMaterial(w, u) {
  const j = u.siteJob;
  if (j?.phase !== 'fetch' || u.carry || !at(u, j.x, j.z)) return false;
  const s = w.bld(j.store);
  if (!s || s.pl !== u.pl || s.prog < 1 || !s.on || s.gone || !w.nav.pass(w.idx(j.x, j.z), u.pl)) return false;
  u.carry = j.material; u.cn = j.amount;
  j.phase = 'carry';
  return true;
}

function anotherTrip(w, u, b) {
  const load = nextLoad(w, b.site);
  if (!load) return true;
  const route = source(w, b, u, load);
  if (!route) return false;
  Object.assign(u.siteJob, route);
  delete u.siteJob.arrived;
  return true;
}

// Older saves contain totals only. Reconstruct a stable order without mutating a viewed site.
export function siteLoads(site) {
  if (site.loads) return site.loads;
  const loads = [];
  for (const material of materials) for (const drop of site.drops) {
    for (let n = drop[material]; n > 0; n -= loadSize)
      loads.push({ tx: drop.tx, tz: drop.tz, material, amount: Math.min(loadSize, n) });
  }
  return loads;
}

export function deliverMaterial(w, u) {
  const j = u.siteJob, b = w.bld(u.job);
  if (!b?.site || j?.phase !== 'carry' || !at(u, j.tx, j.tz) || u.carry !== j.material || u.cn !== j.amount) return false;
  const { drops, delivered } = b.site;
  b.site.loads ??= siteLoads(b.site);
  b.site.loads.push({ tx: j.tx, tz: j.tz, material: j.material, amount: j.amount });
  let drop = drops.find(q => q.tx === j.tx && q.tz === j.tz);
  if (!drop) drops.push(drop = { tx: j.tx, tz: j.tz, wood: 0, stone: 0 });
  delivered[j.material] += j.amount;
  drop[j.material] += j.amount;
  u.carry = null; u.cn = 0;
  j.phase = 'work'; j.amount = 0; j.material = null;
  return anotherTrip(w, u, b);
}

export function workAtSite(w, u) {
  const j = u.siteJob, b = w.bld(u.job);
  if (!b?.site || j?.phase !== 'work' || !at(u, j.tx, j.tz) || u.carry || !b.on) return false;
  const s = b.site;
  if (s.delivered.wood < s.required.wood || s.delivered.stone < s.required.stone) return anotherTrip(w, u, b);
  s.worked = w.t;
  return true;
}

export function cancelBuilder(w, u, orders = []) {
  const j = u.siteJob;
  if (!j) return;
  const b = w.bld(j.id);
  if (b?.site) for (const list of [b.site.workers, b.ws]) {
    const i = list.indexOf(u.id);
    if (i >= 0) list.splice(i, 1);
  }
  if (b?.site && !b.site.workers.length) {
    b.site.worked = -1;
    b.site.prevProg = b.prog;
  }
  u.siteJob = null;
  u.job = 0; u.q = orders; u.path = null; u.wait = 0;
  u.carry = null; u.cn = 0; u.kind = u.base || 'peasant';
  setAnim(w, u, 'idle');
}

function releaseBuilders(w, b) {
  for (const id of [...b.site.workers]) {
    const u = w.unit(id);
    if (u?.siteJob?.id === b.id) cancelBuilder(w, u, u.pause === 'alarm' ? u.q : []);
  }
}

export function endSite(w, b) {
  if (!b.site) return;
  releaseBuilders(w, b);
  delete b.site;
}

// Buildings tick before jobs. Credit only work actually performed on the previous tick.
export function advanceSite(w, b) {
  const s = b.site;
  s.prevProg = b.prog;
  // Keep the abandoned shell as a site. Deleting it would resume automatic construction.
  if (!w.pl[b.pl]?.alive) {
    if (s.workers.length) releaseBuilders(w, b);
    b.on = 0;
    s.worked = -1;
    s.reason = null;
    return;
  }
  if (w.t % 5 === 0) checkSupply(w, b);
  if (b.on && s.worked === w.t - 1) b.prog = Math.min(1, b.prog + 1 / constructionTicks(b));
  if (b.prog >= 1) endSite(w, b);
}
