import { feastTable } from '../core/feast-table.js';
import { tafelgast } from '../sim/gasse.js';

const cache = new WeakMap();

// The trestles occupy 3.8 by 0.9 tiles. Leave space for a person's shoulders.
const gap = 0.32, long = 1.9 + gap, short = 0.45 + gap;
const outer = 1.44; // The next building can start 1.5 tiles from the centre.
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const visible = (x, z, [i, j], a, b) => i * x >= a || j * z >= b;

// Bend the current straight walk around the nearest end. Keep the segment's
// original arrival time, including on a sprint to shelter.
export function passTable(w, u, m, time) {
  const p = w.pl[u.pl];
  if (!(p.feast.end > w.t)) return false;
  const t = tableAt(w, p);
  if (!t || Math.abs(u.x - t.x) > 5 || Math.abs(u.z - t.z) > 5) return false;
  const a = t.rot & 1 ? short : long, b = t.rot & 1 ? long : short;
  const x = u.ox + (u.x - u.ox) * (time - w.t) - t.x;
  const z = u.oz + (u.z - u.oz) * (time - w.t) - t.z;
  const detour = aroundTable(u, m, t, x, z, a, b);
  // A walk along the edge can still run through a guest, especially when
  // changing places. Ease behind occupied seats within the clear outer tile.
  const across = t.rot & 1;
  const side = across ? x + m.sx : z + m.sz;
  const along = across ? z + m.sz : x + m.sx;
  if (p.alarm || Math.abs(side) < short - 1e-6 || Math.abs(side) >= outer || Math.abs(along) >= long) return detour;
  const site = cache.get(p);
  site.guests ??= w.near(t.x, t.z, 2).filter(q => q.pl === u.pl && tafelgast(q));
  const taper = ease((long - Math.abs(along)) / 0.4);
  let outward = Math.abs(side);
  for (const q of site.guests) {
    if ((across ? q.x - t.x : q.z - t.z) * side <= 0) continue;
    const distance = Math.abs(along - (across ? q.z - t.z : q.x - t.x));
    outward = Math.max(outward, short + (outer - short) * taper * ease((1 - distance) / 0.7));
  }
  if (outward <= Math.abs(side)) return detour;
  if (across) m.sx = Math.sign(side) * outward - x;
  else m.sz = Math.sign(side) * outward - z;
  return true;
}

function aroundTable(u, m, t, x, z, a, b) {
  // A local sidestep past another guest must not push the body into the table.
  if (Math.abs(x + m.sx) < a && Math.abs(z + m.sz) < b) {
    if (Math.abs(z) >= b - gap) m.sz = Math.sign(z) * b - z;
    else if (Math.abs(x) >= a - gap) m.sx = Math.sign(x) * a - x;
  }
  const dx = u.tx - u.x, dz = u.tz - u.z, distance = Math.hypot(dx, dz);
  if (distance < 1e-6 || !u.sl) return false;
  const vx = dx / distance, vz = dz / distance;
  const end = (u.tx - t.x) * vx + (u.tz - t.z) * vz;
  const side = (u.tx - t.x) * vz - (u.tz - t.z) * vx;
  if (Math.abs(side) >= a * Math.abs(vz) + b * Math.abs(vx)) return false;

  // Clip long paths to a short section of the yard. Reconstruct the same arc
  // from the saved segment length even on the first frame after a camera cut.
  const lo = Math.max(-3.5, end - u.sl), hi = Math.min(3.5, end);
  const along = x * vx + z * vz;
  if (along <= lo || along >= hi) return false;
  const ax = lo * vx + side * vz, az = lo * vz - side * vx;
  const bx = hi * vx + side * vz, bz = hi * vz - side * vx;
  if (Math.min(ax, bx) >= a || Math.max(ax, bx) <= -a || Math.min(az, bz) >= b || Math.max(az, bz) <= -b) return false;

  let best = Infinity, route;
  for (const i of corners) {
    if (!visible(ax, az, i, a, b)) continue;
    const cx = i[0] * a, cz = i[1] * b;
    for (const j of corners) {
      if (i[0] !== j[0] && i[1] !== j[1] || !visible(bx, bz, j, a, b)) continue;
      const ex = j[0] * a, ez = j[1] * b;
      const length = Math.hypot(cx - ax, cz - az) + Math.hypot(ex - cx, ez - cz) + Math.hypot(bx - ex, bz - ez);
      if (length < best - 1e-6) {
        best = length;
        route = [[cx, cz], [ex, ez], [bx, bz]];
      }
    }
  }
  if (!route) return false;
  let left = best * (along - lo) / (hi - lo), px = ax, pz = az;
  for (const [tx, tz] of route) {
    const length = Math.hypot(tx - px, tz - pz);
    if (left <= length && length > 0) {
      m.sx = px + (tx - px) * left / length - x;
      m.sz = pz + (tz - pz) * left / length - z;
      m.blick = Math.atan2(tx - px, tz - pz);
      return true;
    }
    left -= length;
    px = tx;
    pz = tz;
  }
  return false;
}

function tableAt(w, p) {
  let site = cache.get(p);
  if (site?.tick !== w.t) {
    site = { tick: w.t, table: feastTable(w, p) };
    cache.set(p, site);
  }
  return site.table;
}

// The simulation marks reserved table visits with -50, distinct from festivities at the gate.
const guest = u => u.q?.[0]?.[4] === -50 && u.q[0][6] === 'festmahl' &&
  (u.anim === 'talk' || u.anim === 'drink') && !u.job && !u.carry && !u.inside && !u.path;
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

// Prefer the person beside us on this half of the table, then someone across it.
function companion(w, u) {
  let best, distance = Infinity;
  for (const q of w.near(u.x, u.z, 2.45)) {
    if (q === u || q.pl !== u.pl || !guest(q)) continue;
    // Seats 0..3 are the inner pair on either side, 4..7 their outer neighbours.
    if ((q.q[0][5] ^ u.q[0][5]) === 4) return q;
    const d = Math.hypot(q.x - u.x, q.z - u.z);
    if (d < distance) { best = q; distance = d; }
  }
  return best;
}

export function poseGuest(w, u, m, time) {
  const p = w.pl[u.pl];
  if (!guest(u) || p.alarm || !(p.feast?.end > w.t)) return false;
  const table = tableAt(w, p);
  if (!table) return false;
  const fx = Math.sin(u.yaw), fz = Math.cos(u.yaw);
  const x = table.x - u.x, z = table.z - u.z;
  if (Math.abs(x * fx + z * fz - 1) > 0.1 || Math.abs(x * fz - z * fx) > 1.6) return false;

  const other = companion(w, u), slot = u.q[0][5];
  const age = time - u.at, remaining = u.q[0][2] - (time - w.t);
  const weight = ease(age / 5) * ease(remaining / 6);
  const lateral = other ? (other.x - u.x) * fz - (other.z - u.z) * fx : 0;
  const ahead = other ? (other.x - u.x) * fx + (other.z - u.z) * fz : 0;
  const turn = Math.atan2(lateral, Math.max(0.65, ahead));
  const together = other ? time - Math.max(u.at, other.at) : 0;
  const facing = ease(together / 7);
  const drinking = u.anim === 'drink';
  // Two speakers exchange roles once. Never interrupt a drink and drop its cup.
  const listening = !drinking && other?.anim === 'talk' &&
    (u.id < other.id) === (together < 13 + 3 * (u.sd + other.sd));
  const attention = drinking ? 0.95 - 0.27 * u.sd : listening ? 1.11 : 0.9;
  // Settle into a fixed stance. Turning to listen should not move the feet.
  const step = (slot < 4 ? -1 : 1) * Math.sign(x * fz - z * fx) * (0.05 + 0.09 * u.sd);
  const reach = 0.01 + 0.14 * u.sd;
  m.sx = (step * fz + reach * fx) * weight;
  m.sz = (-step * fx + reach * fz) * weight;
  m.blick = u.yaw + (0.18 * (x * fz - z * fx) * (1 - facing) + turn * facing * attention) * weight;
  m.will = listening ? 'idle' : undefined;
  m.neben = m.quer = 0;
  return true;
}
