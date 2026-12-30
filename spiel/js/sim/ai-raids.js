import { UNITS } from '../data/units.js';
import { centre, hyp, value } from './ai-util.js';
import { raidReachable, raidRisk } from './ai-foray.js';
import { bann } from './schonzeit.js';

const breaksWalls = u => UNITS[u.u].bdmg > 1 || u.u === 'firebug';

// Compare all opportunities before committing one real detachment. A non-positive score means wait.
export function chooseRaid(S, pool, limit, attack, guests) {
  const { w, p, B, tr, V } = S, W = B.w;
  const truce = w.t < w.opt.friede, peace = truce || w.t < w.opt.peace;
  const available = pool.filter(u => !u.up && !u.under && !u.cl && !u.tg && !u.inside && !u.vb &&
    u.hp > u.mhp / 2 && !W.man?.[u.id] && (!u.o || u.o.k === 'move') && !w.ausfall.some(a => a.ids.includes(u.id)));
  if (available.length < 3) return;
  const danger = value(S.vor.filter(u => u.pl >= 0 && !u.up && (u.o || u.tg))) + value(S.fe.filter(u => u.cw?.length));
  const pressure = danger / Math.max(1, value(S.home));
  const free = Math.min(available.length, limit - Math.ceil(pressure * (0.5 + tr.defend) * S.home.length));
  if (free < 3) return;
  let best, score = pressure * (1 + tr.wait);
  const distance = b => hyp(p.sx, p.sz, b.cx, b.cz);
  const taken = b => W.shy?.[b.id] > w.t || W.r.some(r => r.b === b.id);
  function offer(k, b, q, benefit, risk, count, max) {
    if (count > max || count > free || (truce && bann(w, p.id, b.cx, b.cz))) return;
    const us = available.slice(0, Math.min(max, free));
    if ((k === 'raub' || k === 'lager') && !us.slice(0, count).some(breaksWalls)) {
      const fighter = available.find(breaksWalls);
      if (!fighter) return;
      const i = us.indexOf(fighter);
      if (i !== -1) us.splice(i, 1);
      us.unshift(fighter);
      us.length = Math.min(us.length, max, free);
    }
    const required = risk * (1.55 - 0.4 * tr.aggro);
    while (count < us.length && value(us.slice(0, count)) < required) count++;
    us.length = count;
    const strength = value(us);
    if (strength < required) return;
    const cost = distance(b) / (75 + 40 * tr.aggro) + risk / strength + 0.35 * count / free;
    if (benefit - cost <= score) return;
    score = benefit - cost;
    best = { go: { k, b: b.id, q, x: b.cx, z: b.cz }, us };
  }
  for (const id of w.sites) {
    const b = w.bld(id);
    if (!b || taken(b) || distance(b) >= 74 || (b.pl >= 0 && (peace || w.friend(b.pl, p.id)))) continue;
    if (peace && w.near(b.cx, b.cz, 13).some(u => u.mil && u.pl >= 0 && !w.friend(u.pl, p.id))) continue;
    if (!raidReachable(S, p.sx, p.sz, b)) continue;
    const scarce = p.goods[b.good] < b.gn * 2;
    const income = 0.65 + 0.55 * tr.eco + (scarce ? 0.45 : 0) + (b.pl >= 0 ? 0.25 * tr.aggro : 0);
    const risk = raidRisk(S, b.cx, b.cz, 13);
    // A smaller escort can secure an uncontested supply if all the guards stay home.
    const supplies = b.pl < 0 && scarce && !risk && !danger && !W.more && tr.eco > tr.aggro;
    const count = supplies ? Math.min(free, 5) : Math.min(16, (b.pl >= 0 ? 7 : 5) + (W.more || 0));
    offer('dorf', b, b.pl, income, risk, count, 16);
  }
  for (const b of w.blds) {
    if (b.t !== 'camp' || b.pl !== -2 || taken(b) || distance(b) >= 58 || !raidReachable(S, p.sx, p.sz, b)) continue;
    const reward = 0.6 + 0.7 * tr.defend + (p.gold < B.need + 300 ? 0.4 : 0);
    offer('lager', b, b.pl, reward, raidRisk(S, b.cx, b.cz), 6, 12);
  }
  if (!peace && !W.r.some(r => r.k === 'hilfe')) for (const q of w.pl) {
    if (W.shy?.['hilfe' + q.id] > w.t || q.id === p.id || !q.alive || !w.friend(q.id, p.id)) continue;
    const enemies = guests(w, q, p), force = value(enemies);
    if (force <= 200) continue;
    const defense = value(w.near(q.sx, q.sz, 35).filter(u => u.mil && u.pl === q.id && u.u !== 'lord' && !u.crew));
    if (defense >= force) continue;
    const [cx, cz] = centre(enemies), from = w.idx(...w.door(w.bld(p.keep)));
    if (w.nav.nearest(cx, cz, p.id, from, 5, true) < 0) continue;
    offer('hilfe', { id: 0, cx, cz }, q.id, 1.45 + tr.defend + 0.4 * tr.faith, force - defense, 5, 14);
  }
  if (!peace && tr.raid > 0.15 && w.t > V.raid * (1.25 - tr.raid * 0.35)) {
    const b = attack();
    if (b && !taken(b)) {
      const opportunity = 0.3 + 1.55 * tr.raid + 0.65 * tr.aggro - 0.4 * tr.wait;
      offer('raub', b, b.pl, opportunity, raidRisk(S, b.cx, b.cz), Math.min(free, 3 + Math.round(2 * V.army)), 8);
    }
  }
  return best;
}
