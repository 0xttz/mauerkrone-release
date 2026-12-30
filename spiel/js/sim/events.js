// Was sonst noch passiert: Wetter, Weiler-Fuhren, Raeuber, Woelfe, Zufallsereignisse, Auftraege, Angriffswellen.
import { BLD } from '../data/buildings.js';
import { GOODS, FOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { event } from './court.js';
import { infect, honour } from './people.js';
import { ausrufen, feiern, gaeste, tags } from './fest.js';
import { pathTo, step, setAnim, nodeOf } from './move.js';
import { orderUnits } from './army.js';
import { waveFront, batteryPosition, siegeOrders, orderCrossing } from './wave-siege.js';
import { heerNachschub } from './sturmlauf.js';
import { hyp } from './unit.js';
import { tickMission } from './mission.js';
import { besuchCmd, tickBesuch } from './besuch.js';

// ---------- Wetter ----------
const WX = [ // je Jahreszeit: [Art, Gewicht, Dauer min, max]
  [['clear', 6, 500, 1300], ['rain', 3, 300, 700], ['fog', 0.7, 200, 400]], [['clear', 8, 700, 1700], ['rain', 1.6, 200, 500], ['storm', 0.9, 200, 420]],
  [['clear', 5, 400, 1000], ['rain', 3, 300, 800], ['fog', 1.4, 250, 500], ['storm', 0.6, 200, 350]], [['clear', 4, 400, 1000], ['snow', 5, 400, 1100], ['fog', 1, 200, 400]],
];
function weather(w) {
  const f = w.flags, x = (f.wx ||= { k: 'clear', a: 0, n: w.t + 600 }); if (w.t > x.n && !x.lock) { const L = WX[w.time().season], S = L.reduce((a, r) => a + r[1], 0); let r = w.rng.next() * S, p = L[0]; for (const q of L) { r -= q[1]; if (r <= 0) { p = q; break; } } x.want = p[0]; x.n = w.t + w.rng.int(p[3] - p[2]) + p[2]; } if (x.want && x.want !== x.k) { x.a = Math.max(0, x.a - 0.05); if (x.a <= 0) { x.k = x.want; x.amt = x.k === 'clear' ? 0 : w.rng.range(0.55, 1); } } else if (x.k !== 'clear') x.a = Math.min(x.amt ?? 1, x.a + 0.04); w.opt.rain = x.k === 'rain' ? x.a : x.k === 'storm' ? x.a * 0.8 : x.k === 'snow' ? x.a * 0.4 : 0;
  if (x.k === 'storm' && x.a > 0.5 && w.rng.chance(0.012)) { const L = w.blds.filter(b => b.pl >= 0 && b.prog >= 1 && w.flam(b) > 0.5); const b = L[w.rng.int(L.length)]; w.emit('thunder', { x: b?.cx, z: b?.cz }); if (b && w.rng.chance(0.35)) w.ignite(b, 0.2); }
}
// ---------- Weiler ----------
function sites(w) {
  w.sites.forEach((id, k) => { const b = w.bld(id); if (!b || b.pl < 0 || w.t % BAL.WEEK !== (k * 53) % BAL.WEEK) return; const p = w.pl[b.pl]; if (!p?.alive) return; const n = Math.round(b.gn * (w.staffed(b.pl, 'tithe') ? 1.5 : 1)), [x, z] = w.door(b); w.addUnit({ u: 'cart', kind: 'oxcart', pl: b.pl, x, z, hp: 140, mhp: 140, carry: b.good, cn: n, tr: 0, wait: 0 }); p.virt.milte = Math.min(100, p.virt.milte + 0.4); });
}
function carts(w) {
  for (const u of w.units) { if (u.u !== 'cart' || u.hp <= 0) continue; if (u.wait > w.t) { setAnim(w, u, 'idle'); continue; } const p = w.pl[u.pl]; if (!p?.alive) { u.rm = 1; continue; }
    if (u.path) { const r = step(w, u, 1.25 * (p.guilds.carters ? 1.15 : 1), 'walk'); if (r === 'arrived') { if (u.cn) { const v = w.give(u.pl, u.carry, u.cn); if (v) { w.emit('float', { pl: u.pl, x: u.x, z: u.z, y: u.y + 1.6, g: u.carry, n: v }); p.stats.sites = (p.stats.sites || 0) + v; } u.cn = 0; u.carry = null; u.wait = w.t + 30; } else u.rm = 1; } else if (r === 'blocked') u.wait = w.t + 20; continue; }
    let g = null; if (u.cn) { const s = w.nearStore(u.pl, GOODS[u.carry].s, u.x, u.z) || w.bld(p.keep); if (s) g = w.idx(...w.door(s)); } else { const L = w.map.gates || []; let bd = 1e9; for (const q of L) { const e = (q.x - u.x) ** 2 + (q.z - u.z) ** 2; if (e < bd) { bd = e; g = w.nav.nearest(q.x, q.z, u.pl, nodeOf(w, u), 12); } } } if (g === null || g < 0) { u.rm = 1; continue; } const r = pathTo(w, u, g); if (r === false) { if (++u.tr > 8) { if (u.cn) w.msg(u.pl, 'cartStuck', 1, u.x, u.z); u.rm = 1; } u.wait = w.t + 80; } else if (r && (!u.path || !u.path.length)) { u.path = [g]; u.pi = 0; u.tx = u.x; u.tz = u.z; u.sl = 0.01; u.sy = u.y; u.lift = 0; } }
}
// ---------- Raeuberlager ----------
function camps(w) {
  if (w.t % 100) return;
  for (const b of w.blds) {
    if (b.t !== 'camp' || b.pl !== -2) continue; b.cr = (b.cr || []).filter(id => w.unit(id));
    for (const id of b.cr) { // wieder daheim: Der Raubzug ist vorbei, die Beute liegt in der Truhe, und keiner läuft mehr davon
      const u = w.unit(id); if (u.o || hyp(u.x - b.cx, u.z - b.cz) > 11) continue; u.til = 0; if (u.carry === 'loot') u.carry = null; if (hyp(u.hx - b.cx, u.hz - b.cz) > 7) { u.hx = b.cx + w.rng.range(-3, 3); u.hz = b.cz + 4; }
    }
    const lim = 5 + Math.min(5, (w.t / BAL.YEAR) | 0); if (b.cr.length < lim && w.rng.chance(0.3)) { const t = w.rng.chance(0.35) ? 'poacher' : 'bandit', x = b.cx + w.rng.range(-4, 4), z = b.cz + w.rng.range(-4, 4), m = w.nav.nearest(x, z, -2, w.idx(...w.door(b)), 8), u = w.addSoldier(t, -2, ...(m < 0 || m === w.idx(x, z) ? [x, z] : [m % w.N + 0.5, ((m / w.N) | 0) + 0.5])); u.st = 'defend'; b.cr.push(u.id); /* nur wo man vom Lager aus hinkommt, nicht in eine Felsnische */ }
    b.rt ??= w.t + Math.max(w.opt.peace || 0, 3600) + w.rng.int(1800); if (w.opt.raids !== false && w.t > b.rt && b.cr.length >= 4) { b.rt = w.t + 2600 + w.rng.int(2400); raubzug(w, b); }
  }
}
function raubzug(w, b) {
  let best = null, bd = 1e9; for (const q of w.blds) if (q.pl >= 0 && w.pl[q.pl].alive && !q.att && !['castle', 'mil'].includes(BLD[q.t].cat)) { const e = hyp(q.cx - b.cx, q.cz - b.cz) + w.rng.next() * 25; if (e < bd) { bd = e; best = q; } } if (!best || bd >= 90) return;
  const heim = () => ({ k: 'move', n: w.nav.nearest(b.cx + w.rng.range(-4, 4), b.cz + 5, -2), spd: 1.9 }); // zweimal heim: Fällt das Ziel früh, ist nach Ablauf der Frist noch ein Rückweg übrig
  for (const id of b.cr.slice(0, 7)) { const u = w.unit(id); u.o = { k: 'bld', id: best.id }; u.oq = [heim(), heim()]; u.path = null; u.st = 'defend'; u.til = w.t + 1700; u.wi = u.wt = 0; u.carry = null; } w.msg(best.pl, 'banditRaid', 2, best.cx, best.cz);
}
// Von wo am Kartentor kommt man ueberhaupt ins Land? Abgeschnittene Mulden am Rand meiden
function wayIn(w, x, z, pl) {
  const N = w.N, { lab, n: size } = w.nav.regions(pl);
  let best = -1, score = -1;
  for (let r = 0; r <= 9; r++) for (let k = 0; k < (r ? 12 : 1); k++) {
    const a = k * 0.5236, i = w.idx(Math.max(1, Math.min(N - 2, x + Math.cos(a) * r)), Math.max(1, Math.min(N - 2, z + Math.sin(a) * r)));
    if (!lab[i] || w.nav.solid[i]) continue;
    const value = (size.get(lab[i]) || 0) - r * 4;
    if (value > score) { score = value; best = i; }
  }
  return best;
}
// Angriffswelle vom Kartenrand. o: { pl, units: {typ: n}, gate, x?, z?, tgt? }
export function spawnWave(w, o) {
  const G = w.map.gates?.length ? w.map.gates : [{ x: 5, z: 5 }], g = G[(o.gate ?? w.rng.int(G.length)) % G.length], x = o.x ?? g.x, z = o.z ?? g.z, ids = [], P = o.tgt !== undefined ? w.pl[o.tgt] : w.pl.find(p => p.alive && !p.ai), from = wayIn(w, x, z, o.pl);
  const plan = waveFront(w, o, P, from);
  for (const [t, n] of Object.entries(o.units)) for (let i = 0; i < n; i++) {
    const a = x + w.rng.range(-3.5, 3.5), c = z + w.rng.range(-3.5, 3.5), m = from < 0 ? -1 : w.nav.nearest(a, c, o.pl, from, 8);
    const at = m < 0 || m === w.idx(a, c) ? [a, c] : [m % w.N + 0.5, ((m / w.N) | 0) + 0.5];
    const u = w.addSoldier(t, o.pl, ...(plan && t === 'trebuchet' ? batteryPosition(w, plan, o.pl, at) : at));
    if (UNITS[t].engine) {
      u.cw = []; u.ammo = UNITS[t].ammo || 0;
      for (let k = 0; k < UNITS[t].crew; k++) { const e = w.addSoldier('engineer', o.pl, u.x, u.z); e.crew = u.id; u.cw.push(e.id); }
    }
    u.st = 'attack'; if (o.go === 0) u.lau = 1; ids.push(u.id);
  }
  if (ids.length) w.sfx(ids.length > 24 ? 'drums_war' : 'horn_attack', x, z);
  if (o.go === 0 && w.flags.heer) heerNachschub(w, o.pl, ids, x, z);
  if (P && o.go !== 0) {
    const k = w.bld(P.keep), [tx, tz] = k ? w.door(k) : [P.sx, P.sz];
    // Ein Statist ohne KI bekommt keinen zweiten Befehl, der das Warten vor der Mauer beendet.
    // Bei freiem Weg bleibt der normale Marsch im Verband erhalten.
    const attacker = w.pl[o.pl], hostile = P.alive && w.foe(o.pl, P.id);
    const siege = w.mission && o.pl > 0 && attacker?.alive && !attacker.ai && hostile &&
      k?.pl === P.id && from >= 0 && !w.nav.reach(from, w.idx(tx, tz), o.pl, true);
    const detail = siege || (plan && (o.units.ladder || o.units.mantlet));
    if (o.pl >= 0) orderUnits(w, { pl: o.pl, ids, o: 'amove', x: tx, z: tz, heer: detail ? 2 : 0 });
    else for (const id of ids) w.unit(id).o = { k: 'amove', n: w.idx(tx, tz) };
    if (plan) siegeOrders(w, plan, o.pl, ids);
    // Keep the scripted march out of the garrison until the order ends. As for raids, release stragglers.
    if (attacker?.ai && hostile) {
      if (w.mission && !plan) orderCrossing(w, o.pl, P.id, ids);
      for (const id of ids) {
        const u = w.unit(id);
        for (const order of [u.o, ...u.oq]) if (order) order.waveUntil = w.t + 10 * BAL.WEEK;
      }
    }
  }
  return ids;
}
// ---------- Zufallsereignisse ----------
const home = (w, p) => { const k = w.bld(p.keep); return k ? w.door(k) : [p.sx, p.sz]; }, some = (w, L) => L[w.rng.int(L.length)], own = (w, p, f) => w.blds.filter(b => b.pl === p.id && b.prog >= 1 && f(b, BLD[b.t]));
export const EVENTS = {
  fair: { n: 'Jahrmarkt', good: 1, w: 9, ok: (w, p) => p.people >= 16 && tags(w), run: (w, p) => { event(p, 'fair', 3, 'Jahrmarkt im Burghof', 4); p.gold += 20 + p.people; return ausrufen(w, p, 'fair'); } },
  wedding: { n: 'Hochzeit', good: 1, w: 8, ok: (w, p) => p.people >= 20 && tags(w), run: (w, p) => { event(p, 'wedding', 2, 'Eine Hochzeit im Dorf', 3); honour(w, p, 8); return ausrufen(w, p, 'wedding'); } },
  harvest: { n: 'Reiche Ernte', good: 1, w: 8, ok: w => w.time().season === 1 || w.time().season === 2, run: w => { w.flags.grow = 1.35; w.flags.growT = w.t + BAL.WEEK * 5; } },
  minstrels: { n: 'Fahrende Sänger', good: 1, w: 7, ok: (w, p) => p.people >= 12 && tags(w), run: (w, p) => { event(p, 'minstrels', 2, 'Fahrende Sänger in der Burg', 3); return ausrufen(w, p, 'minstrels'); } },
  veterans: { n: 'Versprengte Knechte', good: 1, w: 5, ok: (w, p) => p.rank >= 2, run: (w, p) => { const g = some(w, w.map.gates || [{ x: 5, z: 5 }]), ids = []; for (let i = 0; i < 5; i++) ids.push(w.addSoldier(i < 3 ? 'spearman' : 'archer', p.id, g.x + i * 0.7, g.z).id); const [x, z] = home(w, p); orderUnits(w, { pl: p.id, ids, o: 'move', x, z: z + 3 }); } },
  order: { n: 'Bestellung vom Herzog', good: 1, w: 12, ok: (w, p) => !p.ai && (p.quests?.length || 0) < 2 && w.handel(p.id) !== null, run: (w, p) => quest(w, p) },
  lightning: { n: 'Blitzschlag', w: 6, ok: (w, p) => w.opt.fire && own(w, p, b => w.flam(b) > 0.5).length > 5, run: (w, p) => { const b = some(w, own(w, p, b => w.flam(b) > 0.5)); w.emit('thunder', { x: b?.cx ?? p.sx, z: b?.cz ?? p.sz }); if (b) w.ignite(b, 0.25); return b; } },
  beetles: { n: 'Kornkäfer', w: 7, ok: (w, p) => FOODS.reduce((a, g) => a + p.goods[g], 0) > 60, run: (w, p) => { for (const g of FOODS) p.goods[g] = Math.floor(p.goods[g] * (w.staffed(p.id, 'ratter') ? 0.88 : 0.72)); return w.nearStore(p.id, 'food', p.sx, p.sz); } },
  drought: { n: 'Dürre', w: 5, ok: w => w.time().season === 1, run: w => { w.flags.grow = 0.55; w.flags.growT = w.t + BAL.WEEK * 5; const x = w.flags.wx; if (x) { x.want = 'clear'; x.n = w.t + BAL.WEEK * 5; } } },
  sickness: { n: 'Das Fieber geht um', w: 6, ok: (w, p) => w.opt.illness && p.people >= 28, run: (w, p) => { const n = Math.min(9, Math.round(p.people * (w.staffed(p.id, 'bath') ? 0.05 : 0.1))); for (let i = 0; i < n; i++) infect(w, p); } },
  rats: { n: 'Rattenplage', w: 5, ok: (w, p) => w.opt.rats && p.people >= 20, run: (w, p) => { p.rattenT = w.t; const b = some(w, own(w, p, (b, d) => d.store || b.t === 'house')) || w.bld(p.keep), [x, z] = b ? w.door(b) : home(w, p); for (let i = 0; i < 8; i++) w.rats.push({ x: x + w.rng.range(-1.5, 1.5), z: z + w.rng.range(-1, 1.5), yaw: 0, pl: p.id }); return b; } },
  geese: { n: 'Ausgebrochene Gänse', w: 6, ok: (w, p) => p.people >= 10 && tags(w) && own(w, p, b => b.t === 'market').length > 0, run: (w, p) => { const b = some(w, own(w, p, b => b.t === 'market')), [x, z] = b ? w.door(b) : home(w, p); event(p, 'geese', -1, 'Gänse besetzen den Marktplatz', 2); w.sfx('geese', x, z); return ausrufen(w, p, 'geese') || b; } }, // ohne Markt kein Marktplatz
  wolves: { n: 'Wölfe', w: 6, ok: (w, p) => w.t > BAL.YEAR * 0.4, run: (w, p) => { const g = some(w, w.map.gates || [{ x: 5, z: 5 }]), b = some(w, own(w, p, (b, d) => d.cat === 'food')) || w.bld(p.keep) || { cx: p.sx, cz: p.sz }, n = 3 + Math.min(4, (w.t / BAL.YEAR) | 0); for (let i = 0; i < n; i++) { const u = w.addSoldier('wolf', -2, g.x + i * 0.6, g.z, { hx: b.cx, hz: b.cz }); u.st = 'attack'; u.til = w.t + 900 + i * 30; } return b; } },
  bandits: { n: 'Strauchdiebe', w: 7, ok: (w, p) => w.t > Math.max(w.opt.peace || 0, BAL.YEAR * 0.6) && w.opt.raids !== false, run: (w, p) => { const n = 5 + Math.min(10, Math.round(w.t / BAL.YEAR * 3)), ids = spawnWave(w, { pl: -2, units: { bandit: Math.ceil(n * 0.7), poacher: Math.floor(n * 0.3) }, tgt: p.id, go: 0 }), L = own(w, p, (b, d) => !['castle', 'mil'].includes(d.cat)), b = some(w, L); if (b) for (const id of ids) { const u = w.unit(id); u.o = { k: 'bld', id: b.id }; u.oq = [{ k: 'flee' }]; u.til = w.t + 1500; } return b; } },
  thieves: { n: 'Diebesbande', w: 5, ok: (w, p) => w.opt.crime && p.people >= 30, run: (w, p) => { let n = 3; for (const u of w.units) if (n && u.u === 'civ' && u.pl === p.id && !u.job && !u.sick && !u.leave && !u.crim) { u.crim = 1; u.crT = 0; u.kind = 'thief'; u.q = []; u.path = null; n--; } } },
};
const WANT = [['cheese', 30], ['bread', 60], ['apple', 50], ['meat', 40], ['ale', 14], ['wood', 80], ['stone', 50], ['iron', 10], ['bow', 8], ['spear', 10], ['candle', 12], ['pitch', 12], ['robe', 4], ['leather', 6], ['fish', 40]];
function quest(w, p) { const L = WANT.filter(([g]) => p.goods[g] > 0 || p.last?.[g]), [g, n] = some(w, L.length ? L : WANT.slice(0, 3)), k = 1 + Math.min(1.2, w.t / BAL.YEAR * 0.25), m = Math.round(n * k), v = (GOODS[g].buy * m); (p.quests ||= []).push({ id: w.nid++, g, n: m, t: w.t + BAL.WEEK * 9, gold: Math.round(v * 0.75), honour: Math.round(8 + v / 45) }); }
export function eventCmd(w, p, c) {
  if (c.t === 'visit' || c.t === 'visitOff') return besuchCmd(w, p, c);
  if (c.t !== 'quest') return null; const q = p.quests?.find(x => x.id === c.id); if (!q) return { ok: false, why: 'Der Auftrag ist verfallen' }; if (!c.ok) { p.quests = p.quests.filter(x => x !== q); return { ok: true }; } if (p.goods[q.g] < q.n) return { ok: false, why: `Es fehlen noch ${Math.ceil(q.n - p.goods[q.g])} ${GOODS[q.g].n}` };
  p.goods[q.g] -= q.n; p.gold += q.gold; p.stats.goldIn += q.gold; honour(w, p, q.honour); p.virt.triuwe = Math.min(100, p.virt.triuwe + 8); p.quests = p.quests.filter(x => x !== q); p.stats.quests = (p.stats.quests || 0) + 1; w.msg(p.id, 'questDone', 1, p.sx, p.sz, q); w.sfx('coin', p.sx, p.sz); return { ok: true };
}
// Ein Fest meldet sich erst, wenn auf dem Platz etwas zu sehen ist (fest.js), alles andere sofort
export function runEvent(w, id, p) { const e = EVENTS[id]; if (!e) return; const b = e.run(w, p); if (b && b === p.auflauf) b.msg = 1; else w.msg(p.id, 'ev:' + id, e.good ? 1 : 2, b?.cx ?? p.sx, b?.cz ?? p.sz); (w.flags.evs ||= []).push([w.t, id]); }
export function tickEvents(w) {
  carts(w); tickBesuch(w); gaeste(w); if (w.t % 10 === 9) feiern(w); if (w.t % 10 === 0) { weather(w); if (w.flags.growT && w.t > w.flags.growT) { w.flags.grow = 1; w.flags.growT = 0; } } sites(w); camps(w); if (w.mission && w.t % 10 === 0) tickMission(w);
  if (w.t % 50 === 0) for (const p of w.pl) if (p.quests?.length) for (const q of p.quests) if (w.t > q.t) { p.quests = p.quests.filter(x => x !== q); p.virt.triuwe = Math.max(0, p.virt.triuwe - 5); w.msg(p.id, 'questLate', 1); }
  // Wildbestand
  if (w.t % 700 === 350) for (const h of w.map.herds || []) { let n = 0; for (const u of w.units) if (u.u === 'wild' && u.hx === h.x && u.hz === h.z && !u.stop) n++; if (n < (h.n || 5) && n > 0) w.addBeast('deer', h.x + w.rng.range(-2, 2), h.z + w.rng.range(-2, 2), { hx: h.x, hz: h.z }); else if (!n && w.rng.chance(0.4)) { const g = some(w, w.map.gates || [{ x: 5, z: 5 }]); w.addBeast('stag', g.x, g.z, { hx: h.x, hz: h.z }); } }
  if (!w.opt.events) return; const f = w.flags; f.nev ??= w.t + 2200 + w.rng.int(900); if (w.t < f.nev) return; f.nev = w.t + 1500 + w.rng.int(1500); const P = w.pl.filter(p => p.alive && p.keep); if (!P.length) return; const H = P.filter(p => !p.ai), p = H.length && w.rng.chance(0.7) ? some(w, H) : some(w, P), last = (f.evs || []).slice(-4).map(e => e[1]), L = Object.entries(EVENTS).filter(([id, e]) => !last.includes(id) && e.ok(w, p)); if (!L.length) return; let r = w.rng.next() * L.reduce((a, [, e]) => a + e.w, 0); for (const [id, e] of L) { r -= e.w; if (r <= 0) { runEvent(w, id, p); break; } }
}
