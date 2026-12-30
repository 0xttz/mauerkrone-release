import { TPS } from '../data/balance.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { centre } from './field-targets.js';
import { atem } from './moral.js';
import { seite, stark, verband } from './verband.js';

// Measure from the first rank. Compare time to contact at marching pace
// with the next decision. A fresh start has to finish its march phase first.
function approach(w, v, x, z, target) {
  const dx = x - v.x, dz = z - v.z, length = Math.hypot(dx, dz);
  const sx = dx / (length || 1), sz = dz / (length || 1);
  const half = (v.We - 1) * v.ab / 2 + T.KOERPER.reiter;
  const angle = Math.atan2(dx, dz) - v.yaw;
  const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
  const rate = v.tempo * T.SCHWENK.faktor / TPS / Math.max(1, v.We * v.ab / 2);
  const wheel = Math.max(0, turn - T.SCHWENK.schief * Math.PI / 180) / rate;
  const march = v.tempo * atem(v) * T.MARSCH / TPS;
  const delay = Math.max(0, T.PHASE_MIN - (v.ph === 'marsch' ? w.t - v.pt : 0));
  const arrival = length / march + wheel * (1 - T.SCHWENK.langsam);
  // Aim at the visible company, but a closing front file reaches us first.
  const edge = target ? Math.hypot(target.x - v.x, target.z - v.z) : length;
  const closing = target ? Math.max(0, (target.ox - target.x) * sx + (target.oz - target.z) * sz) : 0;
  const contact = (edge - T.NAHKAMPF + march * wheel * (1 - T.SCHWENK.langsam)) / (march + closing);
  const used = march * (delay + wheel * T.SCHWENK.langsam) + closing * Math.max(delay, wheel);
  const room = Math.min(T.ANLAUF.weiteRitt, edge - used) - T.NAHKAMPF;
  function open(wheeling) {
    if (!length || !w.inside(v.x, v.z, half + 1) || !w.inside(x, z, half + 1)) return false;
    const wet = i => w.map.ter[i] === TER.SHALLOW || w.map.ter[i] === TER.MARSH;
    for (const offset of [0, half, -half]) {
      const a = w.idx(v.x + offset * sz, v.z - offset * sx);
      const b = w.idx(x + offset * sz, z - offset * sx);
      // A file can still be leaving the water during the wheel, never at the run-up.
      if (wet(b) || (!wheeling && wet(a)) || !w.nav.pass(a, v.pl) || !w.nav.clear(a, b, v.pl, 0.2)) return false;
    }
    return true;
  }
  function blocks(u, to = length, extra = 0) {
    const a = u.x - v.x, b = u.z - v.z, along = a * sx + b * sz;
    return along > 0 && along < to && Math.abs(a * sz - b * sx) < half + extra;
  }
  return { length, edge, turn, arrival, contact, room, open, blocks };
}

// Only Meinloh's released wings before first contact. The existing rally
// and pursuit orders own everything after that. A wheel reserves no target.
export function wingCharge(w, v, seen, side, send, bend) {
  if (v.bef !== 'halten' || !['marsch', 'steht'].includes(v.ph) || v.st || v.zg || !v.ort ||
      v.mo < T.MORAL.wankt || v.zh < T.WARTEN.ab || !stark(v) || v.n < T.MIN ||
      v.We < Math.min(v.W, v.n) || v.kt >= 0) return false;
  const interval = w.mission?.trig?.find(t => t.do.some(a => a.a === 'fieldCommand'))?.every;
  if (!interval) return false;
  const distance = u => Math.hypot(u.x - v.x, u.z - v.z);
  const visible = seen.filter(u => !u.up && distance(u) < T.SICHT);
  const local = visible.filter(u => (u.x >= 72 ? 1 : -1) === side);
  if (local.length < T.REST) return false;
  const friendly = w.near(v.x, v.z, T.SICHT).filter(u => u.mil && u.pl === v.pl && u.vb !== v.id);
  const pikes = visible.filter(u => {
    const g = verband(w, u.vb);
    return g && g.spiess >= T.SPIESS.anteil && g.dicht && g.zh >= T.FRONT.ab && g.ph !== 'weicht' &&
      !seite({ mx: u.x, mz: u.z, yaw: g.yaw }, v.x, v.z);
  });
  const clearance = T.LEINE.rand + T.NAHKAMPF;

  function charge(rank) {
    if (rank.length < T.REST) return false;
    const target = rank.reduce((a, b) => distance(a) <= distance(b) ? a : b);
    const company = target.vb ? rank.filter(u => u.vb === target.vb) : rank;
    if (company.length < T.REST) return false;
    const end = target.vb ? centre(company) : target;
    const path = approach(w, v, end.x, end.z, target);
    if (path.turn > T.WINKEL.front * Math.PI / 180 || path.room < T.ANLAUF.min ||
        path.contact > interval + T.PHASE_MIN || !path.open(false) ||
        friendly.some(u => path.blocks(u, path.edge - T.NAHKAMPF)) ||
        pikes.some(u => path.blocks(u, path.edge, clearance)) ||
        visible.some(u => path.blocks(u, path.edge) && !company.includes(u))) return false;
    send(v, 'sturm', target.x, target.z, undefined, target.vb || target.id);
    return true;
  }

  function wheel(x, z) {
    const path = approach(w, v, x, z);
    if (path.arrival > interval || !path.open(true) ||
        friendly.some(u => path.blocks(u)) || visible.some(u => path.blocks(u))) return false;
    // Face south for the next order. Keep the current frontage.
    send(v, 'halten', x, z, undefined, 0, 0);
    return true;
  }

  // An uncommitted pike line can turn. Only attack its side while our
  // infantry is still holding it in melee.
  for (const foot of w.vb) {
    if (foot.pl !== v.pl || foot.g !== 'fuss' || foot.ph !== 'gedraenge' || w.t - foot.kt >= T.KONTAKT || !foot.geg) continue;
    const rank = local.filter(u => u.vb === foot.geg);
    if (rank.length < T.REST) continue;
    const foe = verband(w, foot.geg);
    if (foe?.g !== 'fuss' || foe.ph !== 'gedraenge' || w.t - foe.kt >= T.KONTAKT) continue;
    const { x, z } = centre(rank);
    if (seite({ mx: x, mz: z, yaw: foe.yaw }, v.x, v.z) && charge(rank)) return true;
  }
  if (bend.turn && charge(local.filter(u => UNITS[u.u].rng && u.z > v.z))) return true;

  // The player can close either approach while the riders are turning.
  // Leave the original lane once, and only if the outside is still clear.
  function avoidScreen(x, z) {
    if (pikes.length < T.REST) return false;
    const path = approach(w, v, x, z);
    if (pikes.filter(u => path.blocks(u, path.length, clearance)).length < T.REST) return false;
    // The full move can put an outside file back in the river.
    return wheel(v.x + side * T.WEICHEN.weit, v.z) || wheel(v.x + side * T.FELDHERR.UMGEHEN.neben, v.z);
  }
  if (w.mission.battlefield === 'plain' || w.mission.karteInfo?.offen) {
    const outside = Math.hypot(v.ort[0] - bend.x, v.ort[1] - bend.z) <= T.KOERPER.reiter;
    return bend.turn && outside && avoidScreen(bend.x, bend.z);
  }

  // Leave a full run-up to meet the opposing horse beyond the ford.
  const flank = local.filter(u => UNITS[u.u].mount && u.z > v.z && Math.abs(u.x - bend.x) <= T.SCHWENK.nah);
  if (!bend.turn) {
    const outside = side * (v.ort[0] - bend.x);
    if (v.ort[1] >= bend.z || outside < -T.SCHWENK.nah) return false;
    // After an outward dodge, don't cut straight back through a braced
    // screen to reach the archers. Finish passing it on the open side.
    if (outside > T.SCHWENK.nah) {
      return pikes.length >= T.REST && wheel(v.x, v.z + T.ANLAUF.weiteRitt);
    }
    return charge(flank) || avoidScreen(v.x, v.z + T.ANLAUF.weiteRitt);
  }
  if (flank.length < T.REST) return false;
  const outer = flank.reduce((a, b) => side * (a.x - b.x) > 0 ? a : b);
  const z = outer.z - T.ANLAUF.weiteRitt;
  return z < bend.z && z >= 74 && wheel(outer.x, z);
}
