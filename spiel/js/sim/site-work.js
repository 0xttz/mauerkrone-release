import { BLD } from '../data/buildings.js';
import { nodeOf, pathTo, setAnim, slide, step } from './move.js';
import { cancelBuilder, deliverMaterial, pickupMaterial, workAtSite } from './construction-jobs.js';

// Use the normal walking network up to the destination tile. Only the last
// step within that tile may go straight to the exact handoff position.
function approach(w, u, x, z, speed) {
  const goal = w.idx(x, z), anim = u.carry ? 'carry' : 'walk';
  if (!w.nav.pass(goal, u.pl)) return false;
  if (u.inb) {
    const home = w.bld(u.inb);
    if (home && BLD[home.t].walk === 'block' && !slide(w, u, ...w.door(home), speed)) return;
    u.inb = 0;
    u.path = null;
    return;
  }
  if (nodeOf(w, u) === goal) {
    u.path = null;
    return slide(w, u, x, z, speed, undefined, anim) || undefined;
  }
  if (!u.path || u.goal !== goal) {
    const route = pathTo(w, u, goal, { ground: true });
    if (route !== true) { setAnim(w, u, 'idle'); return route; }
  }
  if (u.path[u.pi] === goal && !u.up) { u.tx = x; u.tz = z; }
  const state = step(w, u, speed, anim);
  if (state === 'blocked') u.path = null;
}

// A site owns its material. Do not use the shop's take/put operations here.
export function tickSiteWork(w, u, b, speed) {
  const job = u.siteJob;
  if (u.q.length) {
    // Alarm and fire response take priority and keep their original orders.
    const orders = { q: u.q.slice(), pause: u.pause, pauseT: u.pauseT };
    cancelBuilder(w, u);
    Object.assign(u, orders);
    return;
  }
  if (u.sick || u.leave || u.crim || u.rm || !b.site || b.prog >= 1 || b.pl !== u.pl) return cancelBuilder(w, u);
  const fetch = job.phase === 'fetch', target = fetch ? w.bld(job.store) : w.bld(b.tw) || b;
  if (!target || target.gone || target.pl !== u.pl || (fetch && !target.on)) return cancelBuilder(w, u);
  const x = fetch ? job.x : job.tx, z = fetch ? job.z : job.tz;
  const arrived = approach(w, u, x, z, speed);
  if (arrived === false) return cancelBuilder(w, u);
  if (!arrived) { delete job.arrived; return; }
  const dx = Math.max(target.x, Math.min(target.x + target.w, x)) - x;
  const dz = Math.max(target.z, Math.min(target.z + target.d, z)) - z;
  u.yaw = dx || dz ? Math.atan2(dx, dz) : Math.atan2(target.cx - x, target.cz - z);
  job.arrived ??= w.t;
  if (job.phase === 'work') {
    setAnim(w, u, 'hammer');
    if (!workAtSite(w, u)) cancelBuilder(w, u);
    return;
  }
  setAnim(w, u, 'knead');
  if (w.t - job.arrived < 3) return;
  delete job.arrived;
  setAnim(w, u, 'idle');
  if (!(fetch ? pickupMaterial(w, u) : deliverMaterial(w, u))) cancelBuilder(w, u);
}
