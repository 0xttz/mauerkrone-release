import { BLD } from '../data/buildings.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { ringOf } from './army.js';
import { hyp, value } from './ai-util.js';

export function raidRisk({ w, p }, x, z, radius = 11) {
  return value(w.near(x, z, radius).filter(u => {
    if (!u.mil || u.hp <= 0 || u.rm || u.crew || u.inside || u.under || !w.foe(u.pl, p.id)) return false;
    return !UNITS[u.u].stealth || w.t - (u.sT || -99) < 40 || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST;
  }));
}

// A landing point across a wall does not put a raider within striking distance.
export function raidReachable({ w, p }, x, z, b) {
  const keep = w.bld(p.keep);
  if (keep && w.occ[w.idx(x, z)] === keep.id) [x, z] = w.door(keep);
  const from = w.nav.nearest(x, z, p.id, -1, 4, true);
  if (from < 0) return false;
  if (b.t === 'hamlet') return w.nav.nearest(b.cx, b.cz, p.id, from, 3, true) >= 0;
  return ringOf(w, { b }).some(i => w.nav.pass(i, p.id) && w.nav.reach(from, i, p.id, true));
}

// Prefer visible trades and supplies, never the contents of an enemy store.
const priorities = {
  meinloh: ['stable', 'barracks', 'tourney'],
  zwiesel: ['merc', 'bowyer', 'shafter'],
  ortlieb: ['market', 'stock', 'tithe'],
  hiltrud: ['woodcutter', 'forester', 'pitchery'],
  adelheid: ['dungeon', 'stocks', 'cage'],
  richenza: ['guild', 'weaver', 'winepress'],
  volkmar: ['merc', 'siegeyard', 'armoury'],
  gerwig: ['quarry', 'oxpost', 'siegeyard'],
  eberwin: ['ironmine', 'smith', 'armourer'],
  irmhild: ['granary', 'mill', 'bakery'],
};

export function raidTarget(S, q, x, z, radius = Infinity) {
  const { w, p, tr, B } = S, W = B.w;
  if (!q?.alive || !w.foe(q.id, p.id)) return null;
  let best = null, score = Infinity;
  for (const b of w.blds) {
    if (b.pl !== q.id || b.att || b.t === 'hamlet' || BLD[b.t].cat === 'castle' || b.burn > 0.35 || b.gone) continue;
    if (W.shy?.[b.id] > w.t || W.r.some(r => r.b === b.id)) continue;
    const distance = hyp(b.cx, b.cz, x, z), isolation = hyp(b.cx, b.cz, q.sx, q.sz);
    if (distance > radius || isolation < (tr.raid > 0.9 ? 12 : tr.raid > 0.45 ? 17 : 24)) continue;
    const interest = priorities[p.ai.lord]?.includes(b.t) ? 18 : 0;
    const cost = distance - Math.min(60, isolation) * tr.raid * 0.5 - interest;
    if (cost >= score || w.nav.inner(w.idx(b.cx, b.cz)) || !raidReachable(S, x, z, b)) continue;
    const guarded = cost + raidRisk(S, b.cx, b.cz) * (0.18 - tr.aggro * 0.09);
    if (guarded < score) { best = b; score = guarded; }
  }
  return best;
}
