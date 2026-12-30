const { abs, atan2, hypot, min, max } = Math;

export const pickupOffset = -0.08;

// The stockyard is walkable in the simulation. Follow its free outer row
// between the last approach tile and the reserved loading point instead.
function aroundStock(w, u, store, job) {
  const path = u.path;
  let i = path.length - 2;
  while (i >= 0 && w.occ[path[i]] === store.id) i--;
  if (i < 0 || i === path.length - 2) return;

  const start = path[i], end = w.idx(job.x, job.z);
  const ring = [];
  for (let x = store.x - 1; x < store.x + store.w; x++) ring.push(w.idx(x, store.z - 1));
  for (let z = store.z - 1; z < store.z + store.d; z++) ring.push(w.idx(store.x + store.w, z));
  for (let x = store.x + store.w; x > store.x - 1; x--) ring.push(w.idx(x, store.z + store.d));
  for (let z = store.z + store.d; z > store.z - 1; z--) ring.push(w.idx(store.x - 1, z));
  const a = ring.indexOf(start), b = ring.indexOf(end), n = ring.length;
  if (a < 0 || b < 0 || a === b) return;
  const step = (b - a + n) % n <= n / 2 ? 1 : -1;
  const points = [];
  for (let k = a; ; k = (k + step + n) % n) {
    const tile = ring[k];
    if (w.nav.solid[tile] || w.occ[tile] || w.wk[tile] || w.moat[tile]) return;
    const x = tile % w.N + 0.5, z = Math.floor(tile / w.N) + 0.5;
    if (abs(w.hAt(x, z) - store.y) > 0.09) return;
    points.push({ x, z });
    if (k === b) break;
  }
  return { entry: i, points };
}

// Without a detour the simulated path may still cut across a corner of the
// yard. Carry the body around it, but never into a wall, a house or a ditch.
// The push fades out toward the middle and toward every obstacle, so one small
// step never makes him jump, neither deeper in the yard nor along a wall that ends.
const cornerDepth = 1, cornerRoom = 0.3, cornerFade = 0.4, obstacleFade = 0.3;
const blocked = (w, store, tile) => w.occ[tile] !== store.id
  && (w.nav.solid[tile] || w.occ[tile] || w.wk[tile] || w.moat[tile]);
// Free room around the way from (x, z) to (px, pz), at most obstacleFade.
function roomAlong(w, store, x, z, px, pz) {
  let room = obstacleFade;
  for (let k = 0; k <= 8; k++) {
    const ax = x + (px - x) * k / 8, az = z + (pz - z) * k / 8;
    for (let tz = Math.floor(az - obstacleFade); tz <= az + obstacleFade; tz++)
      for (let tx = Math.floor(ax - obstacleFade); tx <= ax + obstacleFade; tx++) {
        if (!blocked(w, store, w.idx(tx, tz))) continue;
        room = min(room, hypot(max(tx - ax, 0, ax - tx - 1), max(tz - az, 0, az - tz - 1)));
      }
  }
  return room;
}
function aroundCorner(w, store, x, z) {
  if (store.t !== 'stock') return null;
  const dx = x - max(store.x + cornerDepth, min(store.x + store.w - cornerDepth, x));
  const dz = z - max(store.z + cornerDepth, min(store.z + store.d - cornerDepth, z));
  const reach = max(abs(dx), abs(dz));
  if (reach <= cornerFade || reach >= cornerDepth + cornerRoom) return null;
  const full = ((cornerDepth + cornerRoom) / reach - 1) * min(1, (reach - cornerFade) / 0.2);
  const px = x + dx * full, pz = z + dz * full;
  const level = max(0, min(1, (0.09 - abs(w.hAt(px, pz) - store.y)) / 0.04));
  const push = full * level * roomAlong(w, store, x, z, px, pz) / obstacleFade;
  return push ? [dx * push, dz * push] : null;
}

export function approachPickup(w, u, m, T) {
  if (m.picking) {
    m.sx = m.sz = 0;
    m.picking = false;
  }
  const job = u.siteJob;
  if (job?.phase !== 'fetch') {
    m.stockPath = m.stockWalk = null;
    return false;
  }
  const store = w.bld(job.store);
  if (!store || u.up || u.inb) return false;
  const a = T - w.t, x = u.ox + (u.x - u.ox) * a, z = u.oz + (u.z - u.oz) * a;
  const distance = hypot(job.x - x, job.z - z);
  if (distance > 8) return false;
  const sx = job.x < store.x ? 1 : job.x > store.x + store.w ? -1 : 0;
  const sz = job.z < store.z ? 1 : job.z > store.z + store.d ? -1 : 0;
  if (m.stockPath !== u.path || m.stockVersion !== w.nav.ver) {
    m.stockVersion = w.nav.ver;
    m.stockPath = u.path;
    m.stockWalk = store.t === 'stock' && u.path && aroundStock(w, u, store, job);
  }
  let px = x, pz = z, yaw = u.yaw;
  const points = m.stockWalk?.points;
  if (points) {
    if (u.pi < m.stockWalk.entry) return false;
    const start = points[0], dx = job.x - start.x, dz = job.z - start.z;
    // Finish the detour before the simulation switches to its final in-tile step.
    const length = hypot(dx, dz);
    const lead = 0.8, stopShort = 0.6;
    const progress = u.pi === m.stockWalk.entry ? -hypot(x - start.x, z - start.z)
      : ((x - start.x) * dx + (z - start.z) * dz) / length;
    const t = (progress + lead) / (length + lead - stopShort);
    if (t < 0) return false;
    const along = min(1, t) * (points.length - 1), i = min(Math.floor(along), points.length - 2);
    const p = points[i], q = points[i + 1];
    const approach = max(0, -progress / lead);
    px = p.x + (q.x - p.x) * (along - i) + (x - start.x) * approach;
    pz = p.z + (q.z - p.z) * (along - i) + (z - start.z) * approach;
    const next = points[min(i + 2, points.length - 1)];
    yaw = atan2(q.x - px + (next.x - q.x) * 0.35, q.z - pz + (next.z - q.z) * 0.35);
  } else {
    // Stay on the outside of the loading row when approaching along it.
    const inset = (x - job.x) * sx + (z - job.z) * sz;
    const side = abs((x - store.cx) * sz - (z - store.cz) * sx);
    const width = (sx ? store.d : store.w) / 2;
    if (distance > 1.6 && (inset <= 0 || inset >= 1.5 || side >= width + 1)) {
      const corner = aroundCorner(w, store, x, z);
      if (!corner) return false;
      m.picking = true;
      m.neben = m.quer = 0;
      [m.sx, m.sz] = corner;
      return true;
    }
    const clearance = max(0, min(inset, 1.5 - inset, width + 1 - side));
    px -= clearance * sx;
    pz -= clearance * sz;
    // The push around the corner does not end at the loading row, it fades out there.
    const fade = min(1, max(0, (inset - 1) / 0.5)) * min(1, max(0, (distance - 1.3) / 0.3));
    const corner = fade && aroundCorner(w, store, px, pz);
    if (corner) { px += corner[0] * fade; pz += corner[1] * fade; }
  }
  // Start turning early enough for the interpolated hands to meet the load.
  const settle = min(1, max(0, (1.3 - distance) / 0.95));
  const stop = points ? 0 : settle;
  m.picking = true;
  m.neben = m.quer = 0;
  m.sx = px - x + (job.x - px) * stop + pickupOffset * sz * settle;
  m.sz = pz - z + (job.z - pz) * stop - pickupOffset * sx * settle;
  m.blick = distance < 1.1 ? atan2(sx, sz) : yaw;
  return true;
}
