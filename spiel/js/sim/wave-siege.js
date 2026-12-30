// Scripted reinforcements have no siege commander. Give them ordinary orders once,
// leaving the rest of the march (including any later AI orders) alone.
import { UNITS } from '../data/units.js';
import { orderUnits, ringOf } from './army.js';
import { NO_DECK } from './nav.js';
import { front } from './sturmlauf.js';
import { hyp } from './unit.js';

export function waveFront(w, o, target, from) {
  const { units, pl } = o;
  if (!(units.ladder || units.belfry || units.firecart || units.trebuchet || units.mantlet || units.catapult)) return null;
  if (!w.mission && pl === -2 && w.flags.besuch) return null; // Ordered visits have their own deployment.
  if (o.go === 0 || from < 0 || !target?.alive || !w.foe(pl, target.id) || !w.bld(target.keep)) return null;

  const x = from % w.N + 0.5, z = (from / w.N | 0) + 0.5;
  const angle = Math.atan2(x - target.sx, z - target.sz);
  const line = front(w, target.id, angle).filter(q => {
    if (!q.b) return w.wown[q.i] === target.id;
    const b = w.bld(q.b);
    return b.pl === target.id && !b.gate?.br;
  });
  line.sort((a, b) => Math.abs(a.s) - Math.abs(b.s) || a.i - b.i);
  if (!line.length) line.push({ b: target.keep });
  const aim = line[0], b = aim.b && w.bld(aim.b);
  return { from, line, keep: target.keep, x: b ? b.cx : aim.x + 0.5, z: b ? b.cz : aim.z + 0.5, used: [] };
}

// A trebuchet cannot roll. Deploy it and its crew together on the approach,
// at the first firing position reachable from the entry side.
export function batteryPosition(w, plan, pl, at) {
  const { from, x, z, used } = plan, d = UNITS.trebuchet;
  const dx = at[0] - x, dz = at[1] - z, len = hyp(dx, dz) || 1;
  const start = Math.max(d.minRng + 1, Math.min(d.rng - 1, len));
  for (let r = start; r >= d.minRng; r--) for (const offset of [0, -4, 4, -8, 8]) {
    const a = Math.floor(x + (dx * r - dz * offset) / len) + 0.5;
    const b = Math.floor(z + (dz * r + dx * offset) / len) + 0.5;
    if (!w.inside(a, b, 2)) continue;
    const i = w.idx(a, b), dist = hyp(a - x, b - z);
    if (dist < d.minRng || dist > d.rng || w.nav.solid[i] || !w.nav.reach(from, i, pl, true)) continue;
    if (used.some(([u, v]) => hyp(u - a, v - b) < 4)) continue;
    used.push([a, b]);
    return [a, b];
  }
  return at;
}

const attack = q => q.b ? { k: 'bld', id: q.b } : { k: 'wall', i: q.i };

export function siegeOrders(w, plan, pl, ids) {
  const { from, line, x, z } = plan, aim = line[0], units = ids.map(id => w.unit(id));
  const free = i => !w.nav.solid[i] && w.nav.reach(from, i, pl, true);
  const foot = q => ringOf(w, q.b ? { b: w.bld(q.b) } : q)
    .filter(free).sort((a, b) => w.nav.dist(a, from) - w.nav.dist(b, from))[0];
  // Keep the approaches separate, clear of the breach and existing ladders.
  const climbers = units.filter(u => u.u === 'ladder' || u.u === 'belfry');
  if (climbers.length) {
    const taken = new Set(w.ladders.map(l => w.idx(l.tx, l.tz)));
    const guns = units.some(u => u.u === 'catapult' || u.u === 'trebuchet');
    const infantry = units.filter(u => {
      const d = UNITS[u.u];
      return !d.engine && !d.rng && !d.mount && d.bdmg > 1 && u.o?.k === 'amove';
    });
    let next = 0, escortIndex = 0;
    for (const q of line) {
      if (next === climbers.length) break;
      if (!(q.k > 1 && w.nav.deck[q.i] > NO_DECK) || taken.has(q.i)) continue;
      if (guns && hyp(q.x + 0.5 - x, q.z + 0.5 - z) < 3) continue;
      const g = foot(q);
      if (g === undefined) continue;
      const u = climbers[next++];
      u.o = { k: u.u === 'ladder' ? 'ladder' : 'dock', i: q.i, g };
      // Another gate may already be open. Send one escort to this ladder
      // before resuming the original march into the courtyard.
      if (u.u === 'ladder' && escortIndex < infantry.length) {
        const escort = infantry[escortIndex++];
        escort.oq = [{ k: 'amove', n: q.i + w.nav.S }, escort.o];
        escort.o = { k: 'amove', n: g };
      }
      taken.add(q.i);
      for (const offset of [1, -1, w.N, -w.N]) taken.add(q.i + offset);
    }
  }
  for (const u of units) {
    if (u.u === 'catapult') u.o = attack(aim);
    if (u.u === 'trebuchet') {
      const r = hyp(u.x - x, u.z - z), d = UNITS.trebuchet;
      if (r >= d.minRng && r <= d.rng) u.o = attack(aim);
    }
    if (u.u === 'firecart') {
      const q = line.find(q => q.tor && foot(q) !== undefined) || line.find(q => foot(q) !== undefined);
      if (q) u.o = attack(q);
    }
  }
  // A building attack places archers behind shields at the first wall on the
  // approach. A direct wall order requires a demolition unit in the group.
  if (units.some(u => u.u === 'mantlet')) {
    const support = units.filter(u => u.u === 'mantlet' || !UNITS[u.u].engine && UNITS[u.u].rng);
    const group = { pl, ids: support.map(u => u.id), heer: 2 };
    const result = orderUnits(w, { ...group, o: 'att', b: aim.b || plan.keep });
    if (!result.ok) {
      const dir = Math.atan2(x - support[0].x, z - support[0].z), r = UNITS.mantlet.cover;
      orderUnits(w, { ...group, o: 'move', x: x - r * Math.sin(dir), z: z - r * Math.cos(dir), dir });
    }
  }
}

// Melee troops can fill a moat on their own march. Ranged troops normally stop on the bank.
export function orderCrossing(w, pl, target, ids) {
  if (!w.moat.includes(2)) return;
  const troops = ids.map(id => w.unit(id)).filter(u => u.o?.k === 'amove' && !u.oq.length && !UNITS[u.u].engine);
  const canDig = u => UNITS[u.u].can?.includes('dig');
  const diggers = troops.filter(canDig);
  if (!diggers.length || diggers.some(u => !UNITS[u.u].rng)) return;
  const lead = troops.find(u => !UNITS[u.u].rng && !w.nav.reach(w.idx(u.x, u.z), u.o.n, pl));
  if (!lead) return;
  const route = w.nav.find(w.idx(lead.x, lead.z), lead.o.n, pl, { siege: { moat: 26 } });
  if (!route) return;
  const line = [];
  for (const i of route) {
    if (w.moat[i] === 2 && w.moatOwn[i] === target && !w.occ[i]) line.push(i);
    else if (line.length || w.nav.solid[i] && !w.nav.pass(i, pl)) break;
  }
  if (!line.length) return;
  for (const u of diggers.slice(0, 2)) {
    const march = u.o;
    if (!orderUnits(w, { pl, ids: [u.id], o: 'fill' }).ok || u.o?.k !== 'dig') continue;
    u.o.pts = line;
    u.o.i = line[0];
    u.oq.push(march);
  }
}
