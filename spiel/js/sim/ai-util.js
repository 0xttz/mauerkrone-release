// Werkzeuge der KI: Momentaufnahme des Spielers, Einkauf, Flächen des Burgplans, Bauplatzsuche.
// Zwischenspeicher (WeakMap, View) sind reine Ableitungen aus Welt und p.brain und gehören nie zum Spielstand.
import { BLD } from '../data/buildings.js';
import { GOODS, FOODS, STOCK } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { TER, FERTILE } from '../data/terrain.js';
import { SPOTS } from '../data/spots/index.js';
import { LORDS, AI_LEVELS } from '../data/lords.js';
import { hash2 } from '../core/rng.js';
import { rotPt } from './world.js';

export const ent = Object.entries, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), hyp = (x, z, X, Z) => Math.sqrt((x - X) ** 2 + (z - Z) ** 2), r1 = v => Math.round(v * 10) / 10;

// ---------- Momentaufnahme: einmal je KI-Aufruf ----------
export class View {
  constructor(w, p) {
    this.w = w; this.p = p; this.B = p.brain; this.L = LORDS[p.ai.lord] || LORDS.meinloh; this.V = AI_LEVELS[p.ai.lvl] || AI_LEVELS[2]; this.tr = this.L.traits; this.res = {}; this.own = []; const T = this.T = {}; let jobs = 0, open = 0, soon = 0;
    for (const b of w.blds) { if (b.pl !== p.id) continue; (T[b.t] ||= []).push(b); this.own.push(b); const d = BLD[b.t]; if (d.w && b.on) { jobs += d.w; open += b.prog < 1 ? d.w : Math.max(0, d.w - b.ws.length); } if (b.t === 'house' && b.prog < 1) soon += d.house; }
    this.jobs = jobs; this.open = open; this.N = p.people; this.H = p.homes + soon; this.spare = p.idle - open; let f = 0, k = 0; for (const g of FOODS) { f += p.goods[g]; if (p.goods[g] >= 1) k++; } this.food = f; this.kinds = k;
  }
  n(t) { return this.T[t] ? this.T[t].length : 0; }
  fin(t) { let n = 0; for (const b of this.T[t] || []) if (b.prog >= 1) n++; return n; }
  cmd(c) { c.pl = this.p.id; return this.w.cmd(c); }
  get rate() { return this.m === undefined ? (this.m = this.w.handel(this.p.id)) : this.m; } // Preisvorteil im Handel, null = kein Ort zum Handeln
  get market() { return this.rate !== null; }
  slots() { let u = 0; for (const g of STOCK) u += Math.ceil(this.p.goods[g] / BAL.SLOT_CAP); return this.fin('stock') * BAL.SLOTS_PER_STOCK - u; }
  price(g, n) { return Math.ceil(GOODS[g].buy * n * (1 - (this.rate || 0))); }
  buy(g, n, keep = 0) { // höchstens n Stück, solange `keep` Gold bleibt
    if (!GOODS[g].buy || !this.market) return 0; n = Math.min(Math.ceil(n), Math.floor(this.w.room(this.p.id, g))); const one = this.price(g, 1); if (one > 0) n = Math.min(n, Math.floor((this.p.gold - keep) / one)); return n > 0 && this.cmd({ t: 'trade', g, n }).ok ? n : 0;
  }
  sell(g, n) { n = Math.floor(Math.min(n, this.p.goods[g])); return n > 0 && this.market && this.cmd({ t: 'trade', g, n: -n }).ok ? n : 0; }
  // Reicht es für diese Kosten, ohne Rücklagen (S.res) anzutasten? Fehlendes wird nachgekauft. null = bezahlbar, sonst die fehlende Ware
  has(g) { return (g === 'gold' ? this.p.gold : g === 'honour' ? this.p.honour : this.p.goods[g]) - (this.res[g] || 0); }
  afford(cost, keep = 0, buy = true) {
    const p = this.p; let pay = cost.gold || 0; if (cost.honour && this.has('honour') < cost.honour) return 'honour'; const miss = []; for (const [g, n] of ent(cost)) if (g !== 'gold' && g !== 'honour' && this.has(g) < n) miss.push([g, Math.ceil(n - this.has(g))]);
    for (const [g, n] of miss) { if (!buy || !this.market || !GOODS[g].buy || this.w.room(p.id, g) < n) return g; pay += this.price(g, n); } if (this.has('gold') < pay + (miss.length ? keep : 0)) return miss.length ? miss[0][0] : 'gold';
    for (const [g, n] of miss) if (this.buy(g, n) < n) return g; return null;
  }
  reserve(cost) { for (const [g, n] of ent(cost)) this.res[g] = (this.res[g] || 0) + n; }
}

// ---------- Truppenwert: Gold samt Waffen, Maß für Stärke ----------
const VAL = {}; for (const [t, d] of ent(UNITS)) VAL[t] = d.engine ? d.gold + d.wood * 4 : t === 'lord' ? 420 : d.beast ? 24 : d.wild ? 26 : Math.max(9, d.gold + ent(d.kit).reduce((a, [g]) => a + (GOODS[g].buy || 70), 0));
VAL.engineer = 16; VAL.ladder = 6; VAL.medic = 40; VAL.banner = 60; VAL.militia = 11; VAL.sapper = 26;
export const worth = t => VAL[t] || 10;
export const value = us => { let s = 0; for (const u of us) s += VAL[u.u] * (0.35 + 0.65 * u.hp / u.mhp); return s; };
export const centre = us => { let x = 0, z = 0; for (const u of us) { x += u.x; z += u.z; } const n = us.length || 1; return [x / n, z / n]; };

// ---------- Flächen des Burgplans ----------
// Schritte wie in castleplan.js: { k:'b', b, x, z, rot, ph } | { k:'wall'|'moat', b, pts, ph } | { k:'guard', u, n, x, z, up, ph } | { k:'zone', … }
// Bits: 1 verplant (Mauer, Turm, Tor, Graben), 2 freizuhaltende Gasse, 4 Inneres der Burg
const GEO = new WeakMap();
export function geo(w, p) {
  let m = GEO.get(w); if (!m) GEO.set(w, m = new Map()); const P = p.brain?.plan, key = P ? P.k : -1, old = m.get(p.id);
  // The courtyard can turn the keep after the first plan lookup, moving its fire.
  const rot = w.bld(p.keep)?.rot, slope = w._slopeVersion;
  if (old && old.key === key && old.keep === p.keep && old.rot === rot && old.slope === slope) return old;
  const N = w.N, bits = new Uint8Array(N * N), g = { key, keep: p.keep, rot, slope, bits, r: 0, box: null, leak: 0 }; m.set(p.id, g); if (!P) return g;
  const lane = (x, z) => { if (w.inside(x, z, 1)) bits[z * N + x] |= 2; }; let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1; const ring = (x, z) => { if (!w.inside(x, z, 1)) return; bits[z * N + x] |= 1; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); g.r = Math.max(g.r, hyp(x + 0.5, z + 0.5, p.sx, p.sz)); };
  for (const s of P.steps) {
    if (s.k === 'wall' && s.b !== 'pitchline') for (const q of s.pts) ring(q[0], q[1]); else if (s.k === 'wall' || s.k === 'moat') for (const q of s.pts) bits[q[1] * N + q[0]] |= 1; if (s.k !== 'b') continue;
    const d = BLD[s.b]; if (d.onTower || d.onWall === 'only') continue; const [W, D] = w.dims(s.b, s.rot); for (let z = s.z; z < s.z + D; z++) for (let x = s.x; x < s.x + W; x++) if (d.gate || d.top) ring(x, z); else if (w.inside(x, z, 1)) bits[z * N + x] |= 1;
    if (d.gate) for (let k = 1; k <= 6; k++) for (let q = 0; q < (s.rot & 1 ? D : W); q++) if (s.rot & 1) { lane(s.x - k, s.z + q); lane(s.x + W - 1 + k, s.z + q); } else { lane(s.x + q, s.z - k); lane(s.x + q, s.z + D - 1 + k); }
    if (s.b === 'stairs') { const [ox, oz] = rotPt(0, 1.6, s.rot); lane(Math.floor(s.x + W / 2 + ox), Math.floor(s.z + D / 2 + oz)); }
  }
  const F = w.feuerstelle(p.id); if (F) for (let z = -2; z < 2; z++) for (let x = -2; x < 2; x++) lane(Math.round(F[0]) + x, Math.round(F[1]) + z);
  if (x1 < 0) return g; g.box = [x0, z0, x1, z1]; // Inneres fluten; läuft es aus, gilt das Rechteck
  const q = [w.idx(p.sx, p.sz)], seen = new Uint8Array(N * N); seen[q[0]] = 1; for (let a = 0; a < q.length && !g.leak; a++) { const i = q[a], x = i % N, z = (i / N) | 0; if (x < x0 || x > x1 || z < z0 || z > z1) { g.leak = 1; break; } for (const j of [i + 1, i - 1, i + N, i - N]) if (!seen[j] && !(bits[j] & 1) && !w.nav.fixed[j]) { seen[j] = 1; q.push(j); } }
  if (!g.leak) for (const i of q) bits[i] |= 4; else for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) if (!(bits[z * N + x] & 1)) bits[z * N + x] |= 4; return g;
}
// Einfacher Rechteckplan im selben Format, falls zu einer Burg kein Bauplan vorliegt
export function boxPlan(w, p, rot = 0, R = 15) {
  const K = w.bld(p.keep), ox = K.x + 4, oz = K.z + 4, at = (x, z) => { const [a, b] = rotPt(x, z, rot); return [ox + a, oz + b]; }, ok = ([x, z]) => w.inside(x, z, 3) && !w.nav.fixed[z * w.N + x] && w.map.ter[z * w.N + x] !== TER.SHALLOW && w.map.ter[z * w.N + x] !== TER.DEEP, L = [], S = [];
  for (let i = -R; i < R; i++) L.push([i, R]); for (let i = R; i > -R; i--) L.push([R, i]); for (let i = R; i > -R; i--) L.push([i, -R]); for (let i = -R; i < R; i++) L.push([-R, i]); const pts = L.map(q => at(q[0], q[1])).filter(ok), front = L.filter(q => q[1] === R || Math.abs(q[0]) === R && q[1] > 0).map(q => at(q[0], q[1])).filter(ok);
  const b = (t, x, z, r, ph) => { const s = BLD[t].s, q = (r + rot) & 3, [W, D] = w.dims(t, q), [cx, cz] = rotPt(x + s[r & 1 ? 1 : 0] / 2 - 0.5, z + s[r & 1 ? 0 : 1] / 2 - 0.5, rot); S.push({ k: 'b', b: t, ph, x: Math.round(ox + cx - (W - 1) / 2), z: Math.round(oz + cz - (D - 1) / 2), rot: q, cost: BLD[t].cost, rank: BLD[t].rank }); };
  b('gateWood', -1, R, 0, 1); S.push({ k: 'wall', b: 'palisade', ph: 1, pts, rank: 1 }); b('gate1', -1, R - 1, 0, 2); S.push({ k: 'wall', b: 'wall', ph: 2, pts: front, rank: 1 }); b('stairs', -4, R - 2, 2, 2); b('stairs', 4, R - 2, 2, 2); S.push({ k: 'wall', b: 'wall', ph: 3, pts, rank: 1 });
  for (const [x, z] of [[R - 2, R - 2], [-R - 1, R - 2], [R - 2, -R - 1], [-R - 1, -R - 1]]) b('towerSq', x, z, 0, z > 0 ? 3 : 4); b('oil', 0, R, 0, 4); for (const [x, n, ph] of [[-5, 5, 2], [5, 5, 2], [-10, 4, 3], [10, 4, 3]]) { const [a, c] = at(x, R); S.push({ k: 'guard', u: 'archer', n, ph, x: a, z: c, up: 1 }); } return S;
}

// ---------- Bauplatzsuche ----------
// Lage: 1 gehört in die Burg, -1 bleibt draußen, sonst egal (Vorkommen liegen manchmal im Ring, dann eben dort)
const LAGE = {}; for (const t of ['house', 'granary', 'armoury', 'barracks', 'siegeyard', 'merc', 'chapel', 'healer', 'inn', 'kitchen', 'bower', 'guild', 'court', 'guardhouse', 'stage', 'well', 'church', 'minster', 'abbey', 'stable', 'tithe', 'bath', 'garden', 'maypole', 'shrine', 'pond', 'fountain', 'statue', 'bannerpole', 'stocks', 'cage', 'dungeon', 'firewatch']) LAGE[t] = 1;
for (const t of ['woodcutter', 'forester', 'orchard', 'cabbage', 'dairy', 'hunter', 'fisher', 'piggery', 'wheat', 'hopyard', 'sheep', 'bees', 'vineyard', 'tourney', 'nightman', 'ratter', 'mill']) LAGE[t] = -1;
const bufs = {}, buf = (k, n, Type = Int32Array) => (bufs[k] && bufs[k].length >= n ? bufs[k] : (bufs[k] = new Type(n)));
export const RANGE = 50;
// Unsichere Gegend: Räuberlager und Wolfsrudel, dort arbeitet niemand lange
export const peril = S => { if (S._pe) return S._pe; const { w } = S, L = []; for (const b of w.blds) if (b.t === 'camp') L.push([b.cx, b.cz, 27]); for (const u of w.units) if (u.u === 'wolf' && !L.some(q => q[2] < 20 && hyp(q[0], q[1], u.x, u.z) < 5)) L.push([u.x, u.z, 15]); return (S._pe = L); };
const FETT = new Uint8Array(256); for (const t of FERTILE) FETT[t] = 1;
// Flächensummen im Fenster um die Burg: jede Rechteckfrage kostet danach vier Zugriffe
function area(S, dep, t, gap) {
  const key = t === 'garden' ? 'garden' : !gap && BLD[t].walk !== 'open' ? 'tight' : 'normal';
  if (S._ar?.key === key && S._ar.dep === dep && S._ar.ver === S.p.bver) return S._ar; const { w, p } = S, N = w.N, x0 = Math.max(3, Math.floor(p.sx - RANGE)), z0 = Math.max(3, Math.floor(p.sz - RANGE)), x1 = Math.min(N - 3, Math.ceil(p.sx + RANGE)), z1 = Math.min(N - 3, Math.ceil(p.sz + RANGE)), W = x1 - x0, H = z1 - z0, X = W + 1, M = X * (H + 1);
  // A walkable garden still needs the usual gap from another garden.
  const open = new Set(); for (const b of w.blds) if (BLD[b.t].walk === 'open' && !(t === 'garden' && b.t === t)) open.add(b.id);
  const plan = geo(w, p).bits;
  let reserved = plan;
  if (key === 'tight') {
    // When the normal gap is waived, keep existing entrances clear of the new footprint.
    reserved = buf('entrances', plan.length, Uint8Array);
    reserved.set(plan);
    for (const b of S.own) {
      if (b.att || BLD[b.t].walk === 'open' || (BLD[b.t].cat === 'castle' && b.t !== 'keep')) continue;
      reserved[w.idx(...doorAt(b.t, b.x, b.z, b.rot))] |= 2;
    }
  }
  const A = { key, dep, plan, ver: p.bver, x0, z0, W, H, X, bad: buf('bad', M), lane: buf('lane', M), fert: buf('fert', M), tree: buf('tree', M), inn: buf('inn', M), dp: buf('dp', M), wat: buf('wat', M) }; for (let x = 0; x < X; x++) A.bad[x] = A.lane[x] = A.fert[x] = A.tree[x] = A.inn[x] = A.dp[x] = A.wat[x] = 0;
  for (let z = 0; z < H; z++) areaRow(w, A, reserved, open, z); return (S._ar = A);
}
function areaRow(w, A, G, open, z) {
  const { x0, z0, W, X, dep, bad, lane, fert, tree, inn, dp, wat } = A, N = w.N, T = w.map.ter, D = w.map.dep, occ = w.occ, wk = w.wk, moat = w.moat, pitch = w.pitch, fixed = w.nav.fixed, treeAt = w.treeAt, r = (z + 1) * X, q = z * X; let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0, v = 0; bad[r] = lane[r] = fert[r] = tree[r] = inn[r] = dp[r] = wat[r] = 0;
  for (let x = 0; x < W; x++) {
    const i = (z + z0) * N + x + x0, t = T[i], o = occ[i], g = G[i], wall = wk[i], wet = t === TER.DEEP || t === TER.SHALLOW; if (o || wall || moat[i] || pitch[i] || fixed[i] || wet || (t === TER.MARSH && dep !== 3) || g & 3) a++; if ((o && !open.has(o)) || wall || g & 1) b++; if (FETT[t]) c++; const tr = treeAt[i]; if (tr >= 0 && w.trees[tr].g > 0.4) d++; if (g & 4) e++; if (dep ? D[i] === dep : D[i] > 0) f++; if (wet) v++;
    const k = r + x + 1, l = q + x + 1; bad[k] = bad[l] + a; lane[k] = lane[l] + b; fert[k] = fert[l] + c; tree[k] = tree[l] + d; inn[k] = inn[l] + e; dp[k] = dp[l] + f; wat[k] = wat[l] + v;
  }
}
export const doorAt = (t, x, z, r) => { const s = BLD[t].s, W = r & 1 ? s[1] : s[0], D = r & 1 ? s[0] : s[1], o = SPOTS[t]?.door || [0, s[1] / 2 + 0.5], [px, pz] = rotPt(o[0], o[1], r); return [x + W / 2 + px, z + D / 2 + pz]; };
// Eine Fensterzeile bewerten und die Bestenliste K.best (zwölf Plätze, bester zuerst) nachführen. K = alles, was für die Suche feststeht
// Hier und in areaRow steht die Zeile bewusst für sich: So wird sie früh als Ganzes übersetzt, statt in einer großen Schleife immer wieder in den langsamen Betrieb zurückzufallen.
const sum = (B, X, x, z, W, D) => B[(z + D) * X + x + W] - B[z * X + x + W] - B[(z + D) * X + x] + B[z * X + x];
function siteRow(K, z, W, D, r) {
  const { A, p, lage, dep, fr, wet, wk, max, gap, foe, seed, noise, trees, to, bad, best, plus } = K, { X, x0, z0, H } = A, n = W * D, nb = bad.length, nt = to.length;
  for (let x = gap; x + W + gap <= A.W; x++) {
    if (sum(A.bad, X, x, z, W, D) !== 0) continue; if (gap && sum(A.lane, X, x - gap, z - gap, W + 2 * gap, D + 2 * gap) !== 0) continue;
    const cx = x + x0 + W / 2, cz = z + z0 + D / 2, kx = cx - p.sx, kz = cz - p.sz, dk = Math.sqrt(kx * kx + kz * kz); if (dk > max) continue;
    const ins = sum(A.inn, X, x, z, W, D); if (lage < 0 ? ins : lage > 0 && ins && ins < n) continue; const dn = sum(A.dp, X, x, z, W, D); if (dep ? dn < n * 0.4 : dn > n * 0.3) continue; if (wet) { const a = Math.max(0, x - 5), b = Math.max(0, z - 5); if (!sum(A.wat, X, a, b, Math.min(A.W, x + W + 5) - a, Math.min(H, z + D + 5) - b)) continue; }
    let s = -dk * wk; if (fr || lage <= 0) { const f = sum(A.fert, X, x, z, W, D); if (fr) { if (f < n * fr) continue; } else s -= f * 0.12; } s += dep ? Math.min(dn / n, 0.62) * 12 - dn * 0.05 : -dn * 0.8; if (ins) s += lage > 0 ? 14 : 3; if (!trees) s -= sum(A.tree, X, x, z, W, D) * 0.12; const fo = kx * foe[0] + kz * foe[1]; if (fo > 0 && !ins) s -= fo * 0.22;
    if (s + plus <= K.worst) continue; for (let k = 0; k < nb; k++) { const q = bad[k], e = hyp(q[0], q[1], cx, cz); if (e < q[2]) s -= (q[2] - e) * 1.3 + 4; } for (let k = 0; k < nt; k++) { const P = to[k][0]; let m = 1e9; for (let j = 0; j < P.length; j++) { const e = (P[j][0] - cx) ** 2 + (P[j][1] - cz) ** 2; if (e < m) m = e; } s -= Math.sqrt(m) * to[k][1]; if (s + plus <= K.worst) break; } if (s + plus <= K.worst) continue;
    if (trees) { const R = 7, a = Math.max(0, x - R), b = Math.max(0, z - R), tn = sum(A.tree, X, a, b, Math.min(A.W, x + W + R) - a, Math.min(H, z + D + R) - b); if (tn < 5) continue; s += Math.min(tn, 30) * trees; }
    s += hash2(x + x0, z + z0, seed) * noise; if (s <= K.worst) continue;
    let hit = -1; for (let k = 0; k < best.length; k++) if (Math.abs(best[k][1] - x) < 3 && Math.abs(best[k][2] - z) < 3) { hit = k; break; } if (hit >= 0) { if (best[hit][0] >= s) continue; best.splice(hit, 1); }
    let k = best.length; while (k > 0 && best[k - 1][0] < s) k--; best.splice(k, 0, [s, x, z, r]); if (best.length > 12) best.pop(); if (best.length === 12) K.worst = best[11][0];
  }
}
// Bester erlaubter Platz für ein Gebäude oder null. o: { to: [[[x,z]…], Gewicht]… Bezugsgruppen (je Gruppe zählt der nächste Punkt), wk Gewicht Burgnähe, max Abstand, trees Gewicht Bäume ringsum, gap Rand }
export function site(S, t, o = {}) {
  const { w, p } = S, d = BLD[t], dep = d.need?.dep || 0, gap = o.gap ?? 1, A = area(S, dep, t, gap), lage = o.lage ?? LAGE[t] ?? 0, [sw, sd] = d.s, B = w.bld(p.keep); if (!B) return null;
  const kd = w.door(B), from = w.idx(kd[0], kd[1]), to = (o.to || []).filter(g => g[0].length), noise = o.noise ?? 1.6, trees = o.trees || 0, best = [];
  const K = { A, p, lage, dep, fr: d.need?.fertile || 0, wet: d.need?.near === 'water', wk: o.wk ?? (lage > 0 ? 0.35 : 0.3), max: o.max ?? (lage > 0 ? 30 : RANGE), gap, foe: S.foeDir || [0, 0], seed: (p.id * 131 + w.map.N) | 0, noise, trees, to, bad: peril(S), best, worst: -1e9,
    plus: to.some(g => g[1] < 0) ? 1e9 : 30 * trees + noise }; // plus: was nach dem Vorentscheid noch dazukommen kann, alles andere zieht nur ab
  for (const r of sw === sd ? [0] : [0, 1]) { const W = r ? sd : sw, D = r ? sw : sd; for (let z = gap; z + D + gap <= A.H; z++) siteRow(K, z, W, D, r); }
  const aim = to[0]?.[0][0] || kd; for (const [, x, z, r] of best) { // Tür frei, erreichbar und möglichst dem Ziel zugewandt
    const X0 = x + A.x0, Z0 = z + A.z0, rs = (sw === sd ? [0, 1, 2, 3] : [r, r + 2]).map(q => { const [a, b] = doorAt(t, X0, Z0, q); return [q, a, b, hyp(a, b, aim[0], aim[1])]; }).sort((a, b) => a[3] - b[3] || a[0] - b[0]); let rot = d.walk === 'open' ? rs[0][0] : -1;
    if (rot < 0) for (const [q, a, b] of rs) { if (!w.inside(a, b, 1)) continue; const i = w.idx(a, b); if (!(A.plan[i] & 1) && w.nav.pass(i, p.id) && w.nav.reach(from, i, p.id)) { rot = q; break; } } if (rot >= 0 && !w.canBuild(p.id, t, X0, Z0, rot)) return { x: X0, z: Z0, r: rot };
  } return null;
}
// Größter Bestand an Bäumen im Umkreis: Mittelpunkt und Zahl, grob gerastert
export function woods(S) {
  if (S._wo) return S._wo;
  const { w, p } = S, C = 8, R = 46, m = new Map(), N = w.N, treeAt = w.treeAt, trees = w.trees;
  const x0 = Math.max(0, Math.floor(p.sx - R)), x1 = Math.min(N - 1, Math.ceil(p.sx + R)), z0 = Math.max(0, Math.floor(p.sz - R)), z1 = Math.min(N - 1, Math.ceil(p.sz + R));
  let n = 0;
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ti = treeAt[z * N + x]; if (ti < 0) continue; const t = trees[ti];
    if (!t || t.st !== 0 || t.g <= 0.5) continue;
    if (hyp(t.x, t.z, p.sx, p.sz) > R) continue;
    n++; const k = ((t.z / C) | 0) * 64 + ((t.x / C) | 0), e = m.get(k);
    if (e) e.n++; else m.set(k, { n: 1, x: ((t.x / C) | 0) * C + C / 2, z: ((t.z / C) | 0) * C + C / 2 });
  }
  return (S._wo = { n, L: [...m.values()] });
}
// Nächste Kachel mit Vorkommen dep (1 Stein, 2 Eisen, 3 Pech): grobe Mitte oder null
export function lode(S, dep) {
  const { w, p } = S, N = w.N, D = w.map.dep, R = 46, a = Math.max(3, (p.sx - R) | 0), b = Math.min(N - 3, (p.sx + R) | 0), c = Math.max(3, (p.sz - R) | 0), e = Math.min(N - 3, (p.sz + R) | 0); let bx = 0, bz = 0, bd = 1e9; for (let z = c; z < e; z += 2) for (let x = a; x < b; x += 2) if (D[z * N + x] === dep) { const q = (x - p.sx) ** 2 + (z - p.sz) ** 2; if (q < bd) { bd = q; bx = x; bz = z; } } return bd < 1e9 ? [bx, bz] : null;
}
// nächster lebender Gegner: [Spieler, Abstand]
export function nextFoe(S) { const { w, p } = S; let b = null, bd = 1e9; for (const q of w.pl) if (q.alive && w.foe(q.id, p.id)) { const e = hyp(q.sx, q.sz, p.sx, p.sz); if (e < bd) { bd = e; b = q; } } return b ? [b, bd] : null; }
