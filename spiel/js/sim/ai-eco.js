// Wirtschaft der KI: Bauordnung, Standorte, Regler, Handel, Hof, Ausbesserung. Alles über world.cmd, Gedächtnis nur in p.brain.
import { BLD, WALLS } from '../data/buildings.js';
import { GOODS, FOODS, STOCK, ARMS, LUX } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { wunsch } from './hof.js';
import { popFactors } from './people.js';
import { tafel, pferdezucht, zuchtpause } from './ai-litauen.js';
import { feastPlan, rankCost, FEAST_WAIT } from './court.js';
import { site, woods, lode, ent, clamp, hyp } from './ai-util.js';
import { wunschform } from './castleplan.js';
import { bedroht } from './ai-vorsicht.js';

// Wochenertrag je Betrieb (gemessen, Jahresmittel, kurze Wege). Nur Startwert: sobald ein Betrieb fünf Wochen läuft, zählt sein echter Ertrag (b.hist4)
const MAIN = { orchard: 'apple', cabbage: 'cabbage', dairy: 'cheese', hunter: 'meat', fisher: 'fish', piggery: 'meat', bakery: 'bread', wheat: 'wheat', mill: 'flour', hopyard: 'hops', brewery: 'ale' };
const OUT = { orchard: 2.9, cabbage: 2.2, dairy: 4.4, hunter: 1.7, fisher: 2.2, piggery: 2, bakery: 5.5, wheat: 1.8, mill: 2.1, hopyard: 0.8, brewery: 2 };
const SHARE = { cabbage: 1.4, orchard: 2.2, hunter: 0.6, dairy: 1.7, fisher: 1.1, bakery: 4, piggery: 0.8 }; // gewünschtes Verhältnis der Speisebetriebe
export const rate = (S, t) => { let s = 0, k = 0; for (const b of S.T[t] || []) { const h = b.hist4; if (!h || h.length < 5 || !b.on) continue; let q = 0; for (const m of h) q += m[MAIN[t]] || 0; s += q / h.length; k++; } return (s + OUT[t]) / (k + 1); };
const count = S => { let n = 0; for (const t in SHARE) n += S.n(t); return n; };
export function supply(S) { // Speisen je Woche, die der heutige Bestand einbringt
  if (S._su !== undefined) return S._su; let s = 0; for (const t in SHARE) if (t !== 'bakery') s += S.n(t) * rate(S, t); const g = S.p.goods, flour = Math.min(S.n('mill') * OUT.mill, S.n('wheat') * rate(S, 'wheat') + g.wheat / 20) + g.flour / 20; return (S._su = s + Math.min(S.n('bakery') * rate(S, 'bakery'), flour * 14));
}
const at = (S, ...ts) => { const L = []; for (const t of ts) for (const b of S.T[t] || []) L.push([b.cx, b.cz]); return L; };
const far = (S, list, stores, lim) => { let b = null, bd = lim; for (const q of list) { let m = 1e9; for (const s of stores) m = Math.min(m, hyp(q[0], q[1], s[0], s[1])); if (m > bd) { bd = m; b = q; } } return b; }; // Betrieb mit dem weitesten Weg zum Lager

// ---------- Wohin? ----------
// Zum Bedarf des Betriebs kommt der Hofplan des Burgherrn (js/data/kern.js): Er zieht den Bauplatz an seine Stelle. Die Tür zeigt weiter zum Lager oder zur Hauptburg, die erste Gruppe entscheidet
function where(S, t) { const W = bedarf(S, t), h = wunsch(S.w, S.p, t); return h ? { ...W, to: [...(W.to?.[0]?.[0].length ? W.to : [[[S.w.door(S.w.bld(S.p.keep))], 0], ...(W.to || [])]), [h.an, h.starr ? 1.6 : 1.1]], noise: h.starr ? 0 : 0.4 } : W; }
function bedarf(S, t) {
  const st = at(S, 'stock'), gr = at(S, 'granary');
  switch (t) {
    case 'woodcutter': return { to: [[st, 0.5]], trees: 0.2, wk: 0.12 };
    case 'forester': return { to: [[at(S, 'woodcutter'), 0.9]], wk: 0.1 };
    case 'quarry': case 'ironmine': case 'pitchery': return { to: [[st, 0.6]], wk: 0.25 };
    case 'oxpost': { const q = at(S, 'quarry', 'ironmine'), o = at(S, 'oxpost'), f = far(S, q, o, 0) || q[0]; return { to: f ? [[[f], 1.3], [st, 0.3]] : [[st, 1]], wk: 0.05, gap: 0 }; }
    case 'bakery': return { to: [[st, 0.9], [gr, 0.9]], wk: 0.1, lage: 0 };
    case 'orchard': case 'cabbage': case 'dairy': case 'piggery': case 'fisher': return { to: [[gr, 0.9]], wk: 0.1 };
    case 'hunter': { const D = deer(S); return { to: [[gr, 0.6], [D, 0.4]], wk: 0.1 }; }
    case 'wheat': case 'hopyard': case 'mill': case 'brewery': case 'sheep': case 'bees': case 'vineyard': case 'winepress': case 'weaver': case 'chandler': return { to: [[st, 0.9]], wk: 0.12, ...(BLD[t].walk === 'block' ? { lage: 0 } : {}) };
    case 'bowyer': case 'shafter': case 'smith': case 'armourer': case 'tanner': return { to: [[st, 0.9], [at(S, 'armoury'), 0.5]], wk: 0.15, lage: 0 };
    case 'market': return { wk: 0.4, lage: 1 };
    case 'inn': return { to: [[st, 0.5]], wk: 0.4 };
    case 'well': return { to: [[at(S, 'house'), 0.5]], wk: 0.2 };
    default: return {};
  }
}
const deer = S => { if (S._de) return S._de; const L = []; for (const u of S.w.units) if (u.u === 'wild' && (u.kind === 'deer' || u.kind === 'stag') && hyp(u.x, u.z, S.p.sx, S.p.sz) < 46) L.push([u.x, u.z]); return (S._de = L); };
function put(S, t, o) { // erst nah suchen, dann weit, Großes dann auch Wand an Wand und vor der Mauer
  const { w, B } = S, wide = B.wide[t] ? { max: 46, ...(BLD[t].s[0] * BLD[t].s[1] > 15 ? { gap: 0, lage: 0 } : {}) } : {}, q = site(S, t, { ...where(S, t), ...wide, ...o }); S.sought = 1; if (!q) { B.no[t] = w.t + (B.wide[t] ? 900 : 20); B.wide[t] = 1; return false; } const r = S.cmd({ t: 'build', b: t, x: q.x, z: q.z, rot: q.r }); if (!r.ok) { B.no[t] = w.t + 300; return false; }
  if ((t === 'bowyer' && S.L.xbow) || (t === 'shafter' && S.L.pike)) S.cmd({ t: 'product', id: r.id, i: 1 }); return true;
}

// ---------- Was als Nächstes? ----------
function nextFood(S) {
  const { w, B } = S, ok = t => !(B.no[t] > w.t), f = S.n('wheat'), m = S.n('mill'), k = S.n('bakery'), rb = Math.max(OUT.bakery, rate(S, 'bakery')) / 14, corn = f * rate(S, 'wheat'), grind = m * OUT.mill, bread = ok('wheat') || corn >= (k + 1) * rb; let b = null, bs = 1e9; // ohne Korn kein weiteres Backhaus: Ein schwacher Ertrag heißt, dass Mehl fehlt, nicht Öfen
  if (f && !m) return 'mill'; if (f && m && !k) return 'bakery';
  for (const t in SHARE) { if (!ok(t) || (t === 'bakery' && !bread) || (t === 'hunter' && deer(S).length < 4 * S.n(t) + 4) || (t === 'bakery' && S.N < 16)) continue; const s = S.n(t) / SHARE[t]; if (s < bs - 1e-9) { bs = s; b = t; } }
  if (b === 'bakery') { if (corn < (k + 1) * rb && ok('wheat')) return 'wheat'; if (grind < (k + 1) * rb) return 'mill'; } return b;
}
// Betriebe nach Dringlichkeit, höchstens vier Vorschläge: ist der erste unbezahlbar, darf der nächste
function work(S, slack) {
  const { w, p, B, N, L, tr } = S, n = t => S.n(t), G = p.goods, W = [], free = t => !(B.no[t] > w.t) && w.unlocked(p.id, t) && !(BLD[t].max && n(t) >= BLD[t].max), add = (t, ok = true, min = BLD[t]?.w - 1) => { if (t && ok && W.length < 4 && !W.includes(t) && slack >= min && free(t)) W.push(t); };
  const eat = (N + 5) * BAL.RATIONS[S.V.skill > 0.4 ? 4 : 3].use, sup = supply(S), food = nextFood(S), thin = sup < eat * 1.05; if ((thin && S.food < eat * 9) || S.food < N * 0.8) add(food, true, -2); if (slack < 1) return W;
  const wood = woods(S).n, cut = n('woodcutter'), q = n('quarry'), m = n('ironmine'), rock = lode(S, 1); add('woodcutter', cut < clamp(2 + Math.floor(N / 24) + (L.wood ? 1 : 0), 2, 6) && wood > cut * 9 && G.wood < (L.wood ? 220 : 140)); add('quarry', q < 1 && !!rock); add('oxpost', q + m > 0 && n('oxpost') < Math.ceil(q * 0.9 + m * 0.4)); add(food, thin);
  add('forester', wood < 30 && cut > 0 && !n('forester')); add('quarry', q < 1 + (N > 40) + (N > 76 && tr.build > 0.55) && !!rock); add('chapel', N >= 20 && (n('chapel') * 45 + n('church') * 85 + n('minster') * 160 + n('abbey') * 40) < N * (0.7 + tr.faith * 0.4));
  let ws = 0; for (const h of w.waste) if (h.pl === p.id) ws++; let rt = 0; for (const h of w.rats) if (h.pl === p.id) rt++; add('nightman', (ws > 2 || N > 36) && n('nightman') < 1 + (N > 90)); add('ratter', rt > 2 && !n('ratter'));
  add('well', N > 26 && n('well') < 1 + (N > 80)); add('healer', (N > 48 || p.sick > 1) && !n('healer')); add('guardhouse', (p.thieves > 0 || N > 64) && N > 30 && !n('guardhouse')); add('bath', N > 40 && n('bath') * 60 < N); add('kitchen', N > 40 - tr.feast * 20 && tr.feast + tr.eco > 0.5 && !n('kitchen')); add('church', N > 60 && !n('church')); add('minster', N > 130 && !n('minster') && p.gold > 1500);
  add(pferdezucht(S));
  add('ironmine', L.craft.some(t => t === 'smith' || t === 'armourer') && N > 38 && m < 1 + (N > 62) + (N > 90 && L.iron ? 1 : 0) && !!lode(S, 2));
  const cr = {}; let k = 0; for (const t of L.craft) { if (k++ >= Math.floor((N - 30) / 10)) break; cr[t] = (cr[t] || 0) + 1; add(t, n(t) < cr[t] && ((t !== 'smith' && t !== 'armourer') || m > 0 || G.iron > 5) && (t !== 'tanner' || G.hide > 1 || n('dairy') + n('piggery') + n('hunter') > 1) && (t !== 'chandler' || n('bees') > 0)); }
  add('bees', N > 50 && L.craft.includes('chandler') && !n('bees')); if (N > 60 && tr.eco + tr.feast > 0.6) { const i = n('inn'), b = n('brewery'), h = n('hopyard'); add('hopyard', !h); add('brewery', h > b); add('inn', b > 0 && !i); }
  add('stage', N > 66 && n('stage') < 1 + (tr.feast > 0.6)); add('court', N > 74 && !n('court') && (tr.faith > 0.6 || p.thieves > 1)); add('guild', N > 60 && !n('guild') && p.gold > 600); add('tithe', B.sites > 0 && !n('tithe')); add('stable', N > (L.gefolge?.knight ? 34 : 60) && !!L.army.assault.knight && n('stable') < 2);
  add('tourney', N > 80 && tr.feast > 0.7 && !n('tourney') && p.gold > 700); add('abbey', !!L.army.assault.monk && !n('abbey') && p.gold > 700); add('pitchery', N > 34 && !n('pitchery') && tr.defend > 0.4 && !!lode(S, 3)); add('quarry', q < 3 && G.stone < 60 && tr.build > 0.45 && !!rock && N > 55); add(food, slack > 1); return W; // überzählige Hände: Speisen für den Markt
}
const decor = S => { let s = 0; for (const b of S.own) if (BLD[b.t].decor) s += BLD[b.t].decor; return s; };
// Der eigene Anfang: die ersten Bauten nach seiner Reihenfolge (anfang in lords.js). Fehlen Leute für den nächsten Betrieb, geht erst ein Haus voraus; was der Boden nicht hergibt, wird übersprungen.
// Danach entscheidet die Dringlichkeit wie bei allen. null = heute nichts, false = der Anfang ist gemacht
const DA = { stock: 1, granary: 1 }; // steht schon, wenn die Partie beginnt
function anfang(S, slack) {
  const { w, p, B, L } = S, c = {}; if (B.anf || !L.anfang || w.t > 4800) return false;
  for (const t of L.anfang) { c[t] = (c[t] ?? (DA[t] || 0)) + 1; if (S.n(t) >= c[t] || B.no[t] > w.t || !w.unlocked(p.id, t)) continue; return slack >= (BLD[t].w || 0) - 1 ? t : S.H - S.N < 4 ? 'house' : null; }
  B.anf = 1; return false;
}
// Zierrat: Lieblingsstücke zuerst, aber abwechselnd und nie ein Wald aus gleichen Maibäumen. Was ein Burgherr nicht mag, baut er seltener oder gar nicht
// Ordinary and favourite pieces share the same limits across both spending decisions.
// The castle plan places its own rows of banners independently.
const DECOR_LIMITS = { maypole: [0, 1], statue: [0, 1], fountain: [0, 1], pond: [1, 2], bannerpole: [0, 2], shrine: [2, 2], garden: [2, 2] };
const decorLimit = (L, t) => DECOR_LIMITS[t][L.love.includes(t) ? 1 : 0];
function zier(S) {
  const { w, p, L } = S, reich = p.gold > 300; let best = null, bv = 1e9; [...new Set([...L.love, 'garden', 'shrine', 'pond', 'maypole', 'fountain'])].forEach((t, i) => { const n = S.n(t); if (!BLD[t].decor || n >= decorLimit(L, t) || !w.unlocked(p.id, t) || (!reich && t !== 'garden' && !(t === 'shrine' && p.goods.stone > 4))) return; const v = n + i * 0.3; if (v < bv) { bv = v; best = t; } }); return best;
}
const hasTimberSource = S => S.n('woodcutter') || S.n('market') || S.market;
function wishes(S) {
  const { w, p, B, N, H, L, V, tr } = S, W = [], n = t => S.n(t), add = (t, o) => { if (t && !(B.no[t] > w.t) && w.unlocked(p.id, t) && !(BLD[t].max && n(t) >= BLD[t].max)) W.push({ t, ...o }); }, st = at(S, 'stock'), slack = N - S.jobs - B.hold, food = count(S), rich = p.gold - B.need;
  if (!st.length) add('stock', { keep: 0 }); if (!n('granary')) add('granary', { keep: 0 });
  const a = anfang(S, slack);
  if (a) {
    // Keep enough timber to open a supply route before spending the last logs.
    const wood = p.goods.wood, cost = BLD[a].cost.wood || 0, cut = BLD.woodcutter.cost.wood;
    if (a !== 'woodcutter' && wood >= cut && wood < cost + cut && !(a === 'market' && wood >= cost)
      && !hasTimberSource(S) && woods(S).n > 0) add('woodcutter', { keep: 0 });
    add(a, { keep: 0 }); return W;
  }
  if (a === null && p.goods.wood > 12 && S.food > N * 2) return W; // einen Schritt nach dem anderen
  if (n('woodcutter') < 2 && woods(S).n > 8) add('woodcutter', { keep: 0 }); if (!n('market')) add('market', { keep: 0 }); if (food < 1) add(nextFood(S) || 'cabbage', { keep: 0 });
  if (H - N < 4 + N * 0.06 && H < B.goal + 6) add('house', { keep: 20 }); const J = work(S, slack); for (const t of J.slice(0, 2)) add(t, { keep: 30 });
  // A large enemy levy can outpace a village with no spare recruits. Secure paid troops before expanding.
  const mercReserve = 160;
  const urgentMercs = L.merc && !n('merc') && N > 13 && S.spare <= 0 && rich > BLD.merc.cost.gold + mercReserve && bedroht(S);
  if (urgentMercs) add('merc', { keep: mercReserve });
  const D = clamp(Math.floor((N - 4) / 4), 1, 5) * (V.skill < 0.4 ? 0.5 : 1) * (0.35 + tr.decor * 0.85); if (decor(S) < D * (1 + N / 40)) add(zier(S), { keep: 60 });
  if (S.slots() < 2 && st.length < 7) { const f = far(S, at(S, 'quarry', 'ironmine', 'wheat', 'woodcutter', 'hopyard'), st, 13); add('stock', f ? { to: [[[f], 1]], lage: 0, wk: 0.1, keep: 0 } : { keep: 0 }); }
  else if (N > 14 && st.length < 5) { const f = far(S, at(S, 'quarry', 'wheat', 'ironmine'), st, 17); if (f) add('stock', { to: [[[f], 1.2]], lage: 0, wk: 0.05 }); }
  { const gr = at(S, 'granary'), f = far(S, at(S, 'orchard', 'cabbage', 'dairy', 'piggery', 'fisher', 'bakery'), gr, 19); if (gr.length && gr.length < 5 && (w.cap(p.id, 'food') < N * 0.5 * 7 || S.food > w.cap(p.id, 'food') * 0.93 || (f && N > 26))) add('granary', f ? { to: [[[f], 1]], lage: 0, wk: 0.1 } : {}); }
  const need = clamp(1.25 - tr.defend * 0.5, 0.7, 1.2), hand = rich > 700 || B.alarm > w.t || !(n('quarry') || J.includes('quarry')); // Stein für die Mauern liefert der Bruch; zugekauft wird nur aus dem Vollen
  if (N > 17 * need || w.t > 3600) { if (!n('armoury')) add('armoury'); if (!n('barracks')) add('barracks'); const c = castleStep(S, 1); if (c) W.push({ ...c, buy: hand }); }
  for (const t of J.slice(2)) add(t); if (!urgentMercs && (N > 34 || (N > 13 && bedroht(S))) && (L.merc || rich > (V.skill > 0.9 ? 450 : 1100))) add('merc', { keep: mercReserve }); if (N > 38 && w.t > V.siege - 3600) add('siegeyard', { keep: 120 }); if (n('armoury') === 1 && w.room(p.id, 'bow') < 12) add('armoury');
  // der erste Ring eilt, alles Weitere wächst mit dem Steinbruch oder aus vollen Truhen
  const b = 1.35 - tr.build * 0.6, ph = N > 95 * b ? 5 : N > 66 * b ? 4 : N > 42 * b ? 3 : N > 24 * b ? 2 : 1, c = castleStep(S, ph); if (c && ph > 1) W.push({ ...c, buy: hand && (rich > 1400 || B.alarm > w.t || !n('quarry')) }); if (N > 85 && n('barracks') < 2) add('barracks', { keep: 200 });
  for (const g of L.love) if (n(g) < Math.min(decorLimit(L, g), 1 + tr.decor * 2) && p.gold > 900) { add(g, { keep: 400 }); break; } return W;
}

// ---------- Burgplan ----------
// die ersten n Stellen eines Mauerzugs, an denen gebaut werden darf. Weiterzusuchen lohnt nicht, für mehr reicht der Stein ohnehin nicht
const offen = (w, p, t, pts, n) => { const L = []; for (const q of pts) if (!w.canWall(p.id, t, q[0], q[1]) && L.push(q) >= n) break; return L; };
// nächster offener Schritt bis Phase ph als Bauwunsch. S.gaps merkt je Aufruf, was am Ring noch fehlt: Mehrere Bauphasen fragen danach, einmal abgehen genügt
export function castleStep(S, ph) {
  const { w, p, B } = S, P = B.plan; if (!P) return null; for (let i = 0; i < P.steps.length; i++) {
    const s = P.steps[i]; if (s.ph > ph || (s.k !== 'b' && s.k !== 'wall' && s.k !== 'moat') || (P.bad[i] || 0) > w.t) continue; const t = w.unlocked(p.id, s.b) ? s.b : s.alt && w.unlocked(p.id, s.alt) ? s.alt : null; if (!t) continue;
    if (s.k === 'b') { if (stands(w, p, s, t)) continue; return { t: 'burg' + i, cost: BLD[t].cost, keep: 80, run: () => raise(S, i, s, t) }; }
    const [g, u] = ent(WALLS[t].cost)[0], reicht = Math.max(8, Math.floor(S.has(g) / u)), L = (S.gaps ||= {})[i] ||= offen(w, p, t, s.pts, reicht); if (!L.length) continue; const n = Math.min(L.length, reicht); return { t: 'burg' + i, cost: { [g]: Math.ceil(u * n) }, keep: 80, run: () => { S.gaps = null; const r = S.cmd({ t: 'wall', k: t, pts: L.slice(0, n) }); if (!r.ok) P.bad[i] = w.t + 600; return r.ok; } };
  } return null;
}
const stands = (w, p, s, t) => { const d = BLD[t]; if (d.onTower) { const T = w.bld(w.occ[w.idx(s.x, s.z)]); return !!T?.mnt; } if (d.onWall === 'only' || (d.onWall && w.attAt(s.x, s.z))) return !!w.attAt(s.x, s.z); const [W, D] = w.dims(s.b, s.rot), b = w.bld(w.occ[w.idx(s.x + (W >> 1), s.z + (D >> 1))]); return !!b && b.pl === p.id && (b.t === s.b || b.t === t || (!!b.gate && !!d.gate && (BLD[b.t].cost.stone || 0) >= (d.cost.stone || 0))); };
function raise(S, i, s, t) { // Bauwerk setzen; ein altes Holztor an derselben Stelle weicht dem steinernen
  const { w, p, B } = S, why = w.canBuild(p.id, t, s.x, s.z, s.rot); if (why === 'Hier steht schon etwas') { const [W, D] = w.dims(t, s.rot), old = new Set(); for (let z = s.z; z < s.z + D; z++) for (let x = s.x; x < s.x + W; x++) { const b = w.bld(w.occ[w.idx(x, z)]); if (b) old.add(b); } if (![...old].some(b => b.pl !== p.id || b.t === 'keep' || (BLD[b.t].cat === 'castle' && b.t !== 'gateWood' && b.t !== 'lookout')) && !(B.alarm > w.t)) for (const b of old) S.cmd({ t: 'raze', id: b.id }); }
  const r = S.cmd({ t: 'build', b: t, x: s.x, z: s.z, rot: s.rot, ...(s.form && { form: wunschform(s, t) }) }); if (!r.ok) B.plan.bad[i] = w.t + (w.has(p.id, BLD[t].cost) ? 60 : 1200); return r.ok;
}

// ---------- Bauen: Wunschliste abarbeiten, für Unbezahlbares zurücklegen ----------
function build(S) {
  const { w, p, B, L, V } = S; B.goal = Math.round(Math.min(L.pop * V.pop, 0.62 * w.opt.limit * 1.4 / Math.max(1, w.pl.filter(q => q.alive).length))); B.hold = S.N < 22 ? 0 : S.N < B.goal * 0.75 ? 2 : 5; const again = B.more; let done = false; B.more = 0; // more: die Bauplatzsuche von eben war vergeblich, der Rest der Liste ist erst jetzt dran
  // Let a busy crew take the waiting site before queuing more work.
  if (S.spare <= 0 && B.alarm <= w.t && S.own.some(b => b.site?.workers.length)
    && S.own.some(b => b.site && !b.site.workers.length)) return false;
  for (const q of wishes(S)) {
    // Storage capacity only reflects finished buildings. Wait for the extension.
    if (BLD[q.t]?.store && S.fin(q.t) < S.n(q.t)) continue;
    const cost = q.cost || BLD[q.t].cost, lack = S.afford(cost, q.keep ?? 80, q.buy !== false); if (lack) { S.reserve(cost); const k = (B.wait[q.t] = (B.wait[q.t] || 0) + (again ? 0 : 1)); if (k > 70) { delete B.wait[q.t]; if (q.t.startsWith('burg')) B.plan.bad[+q.t.slice(4)] = w.t + 700; else B.no[q.t] = w.t + 900; } continue; }
    if (q.run ? q.run() : put(S, q.t, q)) { delete B.wait[q.t]; done = true; break; } if (S.sought) { B.more = 1; return false; } // eine Suche übers ganze Umland je Aufruf genügt, der nächste Wunsch wartet eine Sekunde
  }
  B.need = Math.min(600, S.res.gold || 0);
  if (!done && p.goods.wood < BLD.woodcutter.cost.wood && !hasTimberSource(S)) rescue(S);
  return done;
}
function rescue(S) { // kein Holz, kein Holzfäller, kein Markt: etwas Entbehrliches abreißen
  let b = null, bs = -1; for (const q of S.own) { const c = BLD[q.t].cost.wood || 0, v = c - (q.t === 'house' && S.H - S.N < 9 ? 20 : 0) - (q.ws?.length ? 6 : 0) - (BLD[q.t].store && S.n(q.t) < 2 ? 30 : 0); if (c > 7 && v > bs) { bs = v; b = q; } } if (b) S.cmd({ t: 'raze', id: b.id });
}

// ---------- Regler kurz vor der Wochenabrechnung ----------
// Am Anfang gibt es Geschenke: Zuzug ist dann mehr wert als Gold. Ist die Burg halb voll, herrscht jeder auf seine Art: tisch, lust und der Griff in fremde Taschen (tax) stehen in lords.js
function sliders(S) {
  const { w, p, B, V, tr, L } = S, N = p.people, sup = supply(S), T = BAL.TAXES, R = BAL.RATIONS, art = clamp((N / Math.max(20, B.goal) - 0.4) / 0.25, 0, 1); if (!N) return;
  if (S.market) {
    const lack = N * R[2].use - S.food;
    if (lack > 0) for (const g of ['cabbage', 'bread', 'apple']) if (S.buy(g, lack + 2, 0)) break;
    if (V.skill > 0.5 && N > 32 && p.gold > 260 + B.need && p.goods.apple + p.goods.bread > 5) {
      // Under attack, save gold for reinforcements after securing normal rations.
      const missing = FOODS.filter(g => p.goods[g] < 1);
      const target = B.alarm > w.t && p.gold - B.need <= 700 ? (L.tisch ?? 4) + 1 : FOODS.length;
      let kinds = FOODS.length - missing.length;
      for (const g of missing) {
        if (kinds >= target) break;
        if (S.buy(g, 2, 200)) kinds++;
      }
    }
  }
  let f = 0; for (const g of FOODS) f += p.goods[g]; let r = art > 0.5 ? L.tisch ?? 4 : 4; while (r > 1) { const u = N * R[r].use; if (r === 2 ? f >= u : f >= u * (r + 1) && (sup > u * 0.75 || f > u * 10)) break; r--; } if (r === 1 && f < N * R[1].use * 0.5) r = 0;
  let base = -T[2].p; for (const q of popFactors(w, p, { tax: 2, ration: r })) base += q.v; const wunsch = V.skill < 0.4 ? 72 : V.skill < 0.7 ? 88 : 97, satt = clamp((p.gold - 4000) / 6000, 0, 1) * (1 - tr.tax), goal0 = Math.min(wunsch, Math.round(wunsch + ((L.lust ?? wunsch) - wunsch) * art)), goal = Math.round(goal0 + (Math.max(goal0, 96) - goal0) * satt) /* volle Truhen: lieber Zuzug als noch mehr Gold, je weniger gern er nimmt, desto eher */, top = Math.min(8, Math.round(3 + tr.tax * 7.5) + (V.skill > 0.8 && tr.tax > 0.1 ? 1 : 0)), step = k => clamp((base + T[k].p) * BAL.POP_RATE, -BAL.POP_MAXSTEP, BAL.POP_MAXSTEP); let k = top; while (k > 2 && p.pop + step(k) < Math.min(goal, p.pop + 4)) k--;
  if (k === 2 && (p.pop + step(2) < 62 || (N < 34 && V.skill > 0.4 && p.pop + step(2) < 95)) && p.gold > N * 4) k = p.gold > N * 8 ? 0 : 1; if (p.gold < 40 && k < 3 && p.pop > 58) k = 3; if (r !== p.ration) S.cmd({ t: 'ration', v: r }); if (k !== p.tax) S.cmd({ t: 'tax', v: k });
}

// ---------- Handel ----------
export const kits = L => { const K = {}; for (const m of ['guard', 'assault', 'harass', 'field']) for (const [u, v] of ent(L.army[m])) for (const g in UNITS[u].kit) K[g] = (K[g] || 0) + v; return K; };
function trade(S) {
  if (!S.market) return; const { w, p, L, N, B } = S, G = p.goods, K = kits(L), low = S.slots() < 3, n = t => S.n(t);
  const use = N * BAL.RATIONS[p.ration].use, cap = w.cap(p.id, 'food'), want = Math.min(cap * 0.8, Math.max(50, use * 9)); let over = S.food - want; if (over > 6) for (const g of FOODS.slice().sort((a, b) => G[b] - G[a])) { const v = Math.min(over, G[g] - 14); if (v >= 5) over -= S.sell(g, v); }
  const keep = { wood: low ? 90 : 220, stone: B.plan && castleStep(S, 5) ? 90 + 80 * S.tr.build : 40, iron: n('smith') + n('armourer') ? 14 : 4, pitch: 12, wheat: n('mill') ? 50 : 0, flour: n('bakery') ? 40 : 0, hops: n('brewery') ? 20 : 0, ale: n('inn') ? 24 : 4, hide: n('tanner') ? 8 : 0, wool: n('weaver') ? 8 : 0, robe: n('bower') ? 6 : 0, wax: n('chandler') ? 10 : 0, candle: n('chapel') + n('church') ? 10 : 0, grape: n('winepress') ? 8 : 0 };
  for (const g in keep) keep[g] *= 1.2 - S.tr.trade * 0.4; for (const g of STOCK) if (G[g] > keep[g] * 1.15 + 4) S.sell(g, G[g] - keep[g]); for (const g of LUX) if (G[g] > (n('kitchen') ? 6 : 0) + 2) S.sell(g, G[g] - (n('kitchen') ? 6 : 0)); for (const g of ARMS) if (G[g] > (K[g] ? 14 : 0)) S.sell(g, G[g] - (K[g] ? 12 : 0));
  if (G.wood < 10 && p.gold > 90) S.buy('wood', 16, 60); if (p.gold > 420 + B.need) { if (n('inn') && G.ale < 3) S.buy('ale', 3, 300); if (n('chapel') + n('church') && G.candle < 3 && (p.popSum < 5 || S.tr.faith > 0.6)) S.buy('candle', 3, 300); if (n('oil') && G.pitch < 4) S.buy('pitch', 5, 300); if (p.gold > 1000 && n('bakery') > 1 && G.flour < 2 && G.wheat < 2) S.buy('flour', 4, 700); if (p.gold > 900 && G.stone < 30 && !S.fin('quarry')) S.buy('stone', 20, 500); }
}

// ---------- Engpässe: b.why auswerten ----------
function fix(S) {
  zuchtpause(S);
  const { w, p, B, L } = S, G = p.goods, K = kits(L); let act = 0; for (const b of S.own) {
    const d = BLD[b.t]; if (b.prog < 1 || !d.w || act > 2) continue; const r = d.job.rec?.[b.prod || 0], h = b.hist4 || [], dry = h.length >= 5 && h.slice(-4).every(m => !Object.keys(m).length);
    if (!b.on) { if (r && !B.w.ruht?.[b.id] && ent(r.in).every(([g, n]) => G[g] >= n * 2)) { S.cmd({ t: 'power', id: b.id, on: 1 }); act++; } continue; }
    if (r && dry && b.why.startsWith('need:')) { S.cmd({ t: 'power', id: b.id, on: 0 }); act++; } // ohne Rohstoff: Leute freigeben
    else if (dry && (b.why === 'notree' || b.why === 'nogame' || b.why === 'nowater')) { B.no[b.t] = w.t + (b.why === 'notree' ? 200 : 6000); S.cmd({ t: 'raze', id: b.id }); act++; } // hier ist nichts mehr zu holen
    if (d.job.rec?.length > 1) { let i = b.prod || 0, bs = -1; d.job.rec.forEach((q, k) => { const g = Object.keys(q.out)[0], s = (K[g] || 0) / (2 + G[g]); if (s > bs) { bs = s; i = k; } }); if (i !== (b.prod || 0)) S.cmd({ t: 'product', id: b.id, i }); }
  }
}

// ---------- Hof: Rang, Zünfte, Feste, Ausbau ----------
function court(S) {
  const { w, p, L, B, tr, V } = S, free = p.gold - B.need, gl = Object.keys(p.guilds).length; if (S.fin('guild') && gl < (p.rank >= 7 ? 7 : p.rank - 1) && free > 320) { const g = L.guilds.find(q => !p.guilds[q]); if (g && S.cmd({ t: 'guild', g }).ok) return; }
  const c = rankCost(p); if (c && p.honour >= c && p.rank < p.maxRank && !(S.fin('guild') && gl < p.rank - 2 && p.rank > 3)) { S.cmd({ t: 'rank' }); return; }
  const fest = tafel(S), seit = w.t - (p.feastT ?? 0);
  if (S.fin('kitchen') && !p.feast && (fest ? seit >= FEAST_WAIT : seit > FEAST_WAIT / Math.max(0.04, tr.feast)) && free > 300 - tr.feast * 160) { const f = feastPlan(w, p); if (!f.why || f.why.startsWith('Es fehlt')) { let m = fest || tr.feast > 0.6 ? 3 : 2; for (const g of LUX) if (m > 0) { if (p.goods[g] >= 2) m--; else if (S.buy(g, 2 - Math.floor(p.goods[g]), 200)) m--; } if (S.cmd({ t: 'feast' }).ok) return; } }
  if (S.fin('tourney') && free > 260 && S.cmd({ t: 'joust' }).ok) return;
  const k = w.bld(p.keep), u = k && BLD.keep.up[k.lvl]; if (u && p.rank >= u.rank && (k.lvl ? free > u.cost.gold * 1.5 : p.gold > u.cost.gold * 1.2) && !S.afford(u.cost, k.lvl ? 300 : 80) && S.cmd({ t: 'upgrade', id: k.id }).ok) return; // Die Hauptburg geht vor: Sobald der Rang reicht, wohnt niemand mehr in der kleinen
  if (p.rank > 1 && S.H - S.N < 6 && S.H < B.goal && (B.no.house > w.t || free > 900)) for (const b of S.T.house || []) if (b.prog >= 1 && BLD.house.up[b.lvl] && p.rank >= BLD.house.up[b.lvl].rank && !S.afford(BLD.house.up[b.lvl].cost, 150)) { S.cmd({ t: 'upgrade', id: b.id }); return; }
}

// ---------- Ausbessern ----------
// Replacing a fallen stone wall needs no construction crew or new building phase.
function rebuildBreach(S) {
  const { w, p, B } = S;
  if (!B.plan || !w._sn || !p.goods.stone) return false;
  for (const step of B.plan.steps) {
    if (step.k !== 'wall' || !WALLS[step.b]?.cost.stone || !w.unlocked(p.id, step.b)) continue;
    const gaps = step.pts.filter(([x, z]) => {
      const i = w.idx(x, z);
      // Stone rubble at the actual breach, excluding debris scattered onto adjacent tiles.
      return !w.wk[i] && w.schuttK[i] === (4 | 2) && !w.notbau.some(q => q.i === i);
    });
    const pts = offen(w, p, step.b, gaps, 14);
    if (pts.length && S.cmd({ t: 'wall', k: step.b, pts }).ok) return true;
  }
  return false;
}
function repair(S) {
  const { w, p, B } = S;
  if (B.alarm > w.t || rebuildBreach(S)) return;
  let b = null, bs = 0.96; for (const q of S.own) if (q.prog >= 1 && q.burn <= 0 && !q.att) { const f = Math.min(q.hp / q.mhp, q.gate?.mhp ? q.gate.hp / q.gate.mhp : 1) - (q.gate || BLD[q.t].tower ? 0.1 : 0); if (f < bs) { bs = f; b = q; } } if (b && S.cmd({ t: 'repair', id: b.id, x: b.cx, z: b.cz }).ok) return; // auch Torflügel
  if (B.plan) { const L = []; for (const s of B.plan.steps) if (s.k === 'wall') for (const q of s.pts) { const i = q[1] * w.N + q[0]; if (w.wk[i] && w.wown[i] === p.id && w.whp[i] < w.wallHp(i) * 0.9 && L.length < 14) L.push(q); } if (L.length) S.cmd({ t: 'repair', pts: L, x: L[0][0], z: L[0][1] }); }
}

export function eco(S) {
  const { w, p, B, V } = S, k = B.n, wk = Math.floor(w.t / BAL.WEEK); if (BAL.WEEK - w.t % BAL.WEEK <= 20 && B.wk !== wk) { B.wk = wk; sliders(S); return; }
  if (k % 12 === 3) trade(S); else if (k % 12 === 9) fix(S); else if (k % 24 === 6) court(S); else if (k % 12 === 5) repair(S); else if ((B.more || k % V.pace === 0) && !(B.alarm > w.t && k % 3)) build(S);
}
