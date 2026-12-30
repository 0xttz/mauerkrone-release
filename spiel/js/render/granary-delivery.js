import { SPOTS } from '../data/spots/index.js';
import { GOODS } from '../data/goods.js';
import { GRIFF } from '../data/gewerke.js';

const food = g => GOODS[g]?.s === 'food';

function approach(w, u, go) {
  for (const b of w.stores(u.pl, 'food')) {
    if (b.t !== 'granary') continue;
    // A blocked door may route the carrier around the building, away from the steps.
    const [x, z] = w.toWorld(b, ...SPOTS.granary.door);
    if (go[1] !== x || go[2] !== z) continue;
    const [ax, az] = w.toWorld(b, -0.85, 2.16);
    if (w.nav.solid[w.idx(ax, az)]) return;
    const angle = b.rot * Math.PI / 2;
    return { id: b.id, x: ax, z: az, yaw: angle + 2.85, nx: Math.sin(angle), nz: Math.cos(angle), job: u.job, go };
  }
}

// Ease the last stride toward the edge of the porch and set the food down there. The first half of the grip still shows the load (lagergriff.js).
export function deliverFood(w, u, m, T) {
  let d = m.delivery;
  if (!d && !food(u.carry)) return false;
  if (d) {
    m.lager = null;
    m.sx = m.sz = 0;
    m.will = undefined;
    m.delivery = null;
    if (T < m.T || T - m.T >= 8 || d.job !== u.job || !(w.bld(d.id)?.prog >= 1)) d = null;
  }
  if (u.u !== 'civ' || !u.job || u.siteJob || u.wait > w.t || u.up) return false;
  const [current, next] = u.q;
  const a = T - w.t, x = u.ox + a * (u.x - u.ox), z = u.oz + a * (u.z - u.oz);
  let dx, dz;
  if (food(u.carry) && current?.[0] === 'go' && (next?.[0] === 'put' || next?.[0] === 'kipp')) {
    if (!u.path || u.pi !== u.path.length - 1) return false;
    const distance = Math.hypot(u.tx - x, u.tz - z);
    if (distance > 2.4) return false;
    if (d?.go !== current) d = approach(w, u, current);
    if (!d) return false;
    const weight = Math.min(1, (2.4 - distance) / 2);
    dx = (d.x - u.tx) * weight;
    dz = (d.z - u.tz) * weight;
    // A diagonal approach must clear the bottom step before turning in.
    const inset = (d.x - x - dx) * d.nx + (d.z - z - dz) * d.nz;
    if (inset > 0) {
      const clearance = Math.min(inset, weight * 1.4);
      dx += clearance * d.nx;
      dz += clearance * d.nz;
    }
    if (distance < 0.9) m.blick = d.yaw;
  } else if (d && food(u.carry) && (current?.[0] === 'put' || current?.[0] === 'kipp')) {
    d.release = w.t + 1; d.load = u.carry;
  } else if (d?.release && !food(u.carry) && (!current || current[0] === 'go')) {
    if (T - d.release >= GRIFF) {
      // Use the normal catch-up after a stationary pose instead of sprinting back to the path.
      m.lx = x - d.x;
      m.lz = z - d.z;
      return false;
    }
    m.will = 'setz'; m.lager = { t: d.release, art: 'setz', last: d.load, rest: u.carry, h: 0.32 };
  } else return false;

  m.delivery = d;
  m.neben = m.quer = 0;
  m.sx = dx ?? (d.x - x);
  m.sz = dz ?? (d.z - z);
  if (d.release) m.blick = d.yaw;
  return true;
}
