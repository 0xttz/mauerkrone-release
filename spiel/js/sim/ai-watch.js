// Peaceful ground positions. A recruit's rally order, a sortie or a return
// march can end on the same tile as an earlier group.
import { TER } from '../data/terrain.js';
import { geo } from './ai-util.js';
import { nodeOf } from './move.js';

const radius = 18, watchRadius = 6, offsets = [];
for (let z = -radius; z <= radius; z++) for (let x = -radius; x <= radius; x++) {
  const d = x * x + z * z;
  if (d <= radius ** 2) offsets.push({ x, z, d });
}
offsets.sort((a, b) => a.d - b.d || Math.abs(a.z) - Math.abs(b.z));

export function spreadWatch(S, yard, from) {
  const { w, p, B, home } = S, W = B.w;
  if (!home.length || S.foes.length || S.fe.length || B.alarm > w.t || W.sally > w.t) return;
  const { N, nav } = w, { bits } = geo(w, p), taken = new Set(), waiting = [];
  const reserve = i => {
    for (let j = i - N; j <= i + N; j += N) {
      taken.add(j - 1); taken.add(j); taken.add(j + 1);
    }
  };
  reserve(from);
  if (S.lord && !S.lord.up) reserve(nodeOf(w, S.lord));
  for (const b of S.own) if (b.t === 'stock' || b.t === 'barracks' || b.t === 'guardhouse') reserve(w.idx(...w.door(b)));

  // The plan reserves gate lanes, stairs, fortifications and the hearth.
  // Even passable buildings (stockpiles, orchards) are off limits.
  const safe = (i, guard) => !taken.has(i) && (bits[i] === 4 || (guard && !bits[i])) &&
    !w.occ[i] && !nav.solid[i] && !w.moat[i] && !w.pitch[i] && w.treeAt[i] < 0 &&
    w.map.ter[i] !== TER.DIRT && w.map.ter[i] !== TER.SHALLOW && w.trail[i] <= 90;
  const centers = [{ x: Math.floor(yard[0]), z: Math.floor(yard[1]) }, { x: Math.floor(p.sx), z: Math.floor(p.sz) }];
  for (const s of B.plan.steps) {
    if (s.k === 'guard' && !s.up) centers.push(s);
    if (s.k === 'zone' && s.id === 'court') centers.push({ x: (s.x0 + s.x1) >> 1, z: (s.z0 + s.z1) >> 1 });
  }
  for (const u of home) {
    const post = B.plan.steps[W.post[u.id]];
    if (u.o || u.tg || u.cl || (u.lk && u.path) || u.crew || u.vb || u.under || u.up || post?.up || W.man?.[u.id] || w.ausfall.some(a => a.ids.includes(u.id))) {
      if (u.o?.k === 'move' && u.o.n < nav.S) reserve(u.o.n);
      else if (!u.up) reserve(nodeOf(w, u));
    } else waiting.push(u);
  }

  // Keep good positions first. A short automatic return path can linger
  // indefinitely after a soldier was nudged within reach of their goal.
  const move = [];
  for (const u of waiting) {
    const post = B.plan.steps[W.post[u.id]], i = nodeOf(w, u);
    const near = c => (Math.floor(u.x) - c.x) ** 2 + (Math.floor(u.z) - c.z) ** 2 <= (post ? watchRadius : radius) ** 2;
    if (safe(i, post) && (post ? near(post) : centers.some(near))) reserve(i);
    else move.push(u);
  }
  if (!move.length) return;

  // Share one search across the reserve. Ground guards stay by their post.
  function* slots(post) {
    const anchors = post ? [post] : centers;
    for (const d of offsets) {
      if (post && d.d > watchRadius ** 2) return;
      for (const c of anchors) {
        const x = c.x + d.x, z = c.z + d.z, i = z * N + x;
        if (w.inside(x, z, 1) && safe(i, post) && nav.reach(from, i, p.id)) yield i;
      }
    }
  }
  const places = slots();
  let sent = 0;
  for (const u of move) {
    if (!nav.reach(nodeOf(w, u), from, p.id)) continue;
    const post = B.plan.steps[W.post[u.id]];
    const i = (post ? slots(post) : places).next().value;
    if (i === undefined) continue;
    if (S.cmd({ t: 'order', o: 'move', ids: [u.id], x: i % N + 0.5, z: Math.floor(i / N) + 0.5 }).ok) {
      reserve(i);
      if (++sent >= 16) break;
    }
  }
}
