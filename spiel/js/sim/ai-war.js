// Krieg der KI: Wache, Gegenwehr, Ausheben, Störtrupps und Belagerung in Etappen (jede mit Zeitgrenze, Fortschrittsmessung und Ausweichmittel).
// Gedächtnis B.w = { z: Züge (Angriffskolonnen), r: Trupps, post: Wachposten je Einheit, k: Zahl der Belagerungen, next, … }
import { hofseite } from './ai-prussen.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import * as BAL from '../data/balance.js';
import { GOODS } from '../data/goods.js';
import { TER } from '../data/terrain.js';
import { GRUDGE } from '../data/lords.js';
import { SCHLACHT } from '../data/schlacht.js';
import { NO_DECK } from './nav.js';
import { ordensgeraet } from './ai-orden.js';
import { nodeOf } from './move.js';
import { breach, verdeckt } from './army.js';
import { lueckenlinie } from './bresche.js';
import { heimPlan, torReicht } from './heimweg.js';
import { kampf, summe, erspaeht, kundschaft, feuer, warteplatz, leiterhaufen, leiterstelle, kranz, haufen, schuetzen, brennpunkte, zuflucht, verlegen, ausfallziel, ortsname, einbruch, haltung, umriss, sicher, vollerLeute, inRotten, stellen, aufteilen } from './ai-belagerung.js';
import { geo, worth, value, centre, ent, clamp, hyp, r1 } from './ai-util.js';
import { werbung, soldFrei, notnagel, masse, kopfwert, kopfzahl, hergeben, vorlauf, schaetzt, schirm, reif, rastet, drang, latte, schuld, akte } from './ai-wesen.js'; // Charakter: womit, wann, gegen wen
import { sprich as say, worte, hilferuf } from './ai-worte.js';
import { chooseRaid } from './ai-raids.js';
import { litauen, kannReiten, feldbereit, aufgebot, fuss, ausscheren } from './ai-litauen.js';
import { spreadWatch } from './ai-watch.js';
import { raidReachable, raidRisk, raidTarget } from './ai-foray.js';
import { vorsicht } from './ai-vorsicht.js';

const HELP = new Set(['engineer', 'ladder', 'sapper', 'medic', 'banner']), rng = u => !!UNITS[u.u].rng, melee = u => !UNITS[u.u].rng && !HELP.has(u.u);
export const warBrain = () => ({ z: [], r: [], post: {}, k: 0, next: 0, rt: 0, sally: 0, side: -1, said: {}, n: 0 });
const order = (S, us, o, a) => us.length ? S.cmd({ t: 'order', ids: us.map(u => u.id ?? u), o, ...(S.dienst ? { heer: 2 } : {}), ...a }).ok : false, /* dienst: vor einer Burg führen Haufen, keine Fähnlein */ at = (w, i) => [i % w.nav.S % w.N, ((i % w.nav.S) / w.N) | 0];
const human = q => q && !q.ai, calm = S => S.w.t < (S.w.opt.peace || 0); // Friedensfrist der Partie: keine Heere, keine Störtrupps

// ---------- Lage: eigene Leute, Feinde vor der Haustür ----------
export function scan(S) {
  const { w, p, B } = S, W = B.w, R = Math.max(24, geo(w, p).r + 13), busy = new Set(); for (const z of W.z) for (const id of z.ids) busy.add(id); for (const z of W.r) for (const id of z.ids) busy.add(id); let near = null; // Feinde zählen auch, wenn sie weiter draußen über die eigenen Höfe herfallen
  const farm = u => { if (!near) near = S.own.filter(b => BLD[b.t].cat !== 'castle'); for (const b of near) if (Math.abs(b.cx - u.x) < 11 && Math.abs(b.cz - u.z) < 11) return true; return false; };
  S.mine = []; S.eng = []; S.foes = []; S.fe = []; S.home = []; S.wolf = []; S.army = 0; S.vor = [];
  for (const u of w.units) {
    if (!u.mil || u.hp <= 0 || u.rm) continue; const d = UNITS[u.u]; if (u.pl === p.id) { if (d.engine) S.eng.push(u); else if (u.u === 'lord') S.lord = u; else if (u.u !== 'hound') { S.mine.push(u); if (!busy.has(u.id) && !(u.o?.waveUntil > w.t)) S.home.push(u); if (!HELP.has(u.u)) S.army++; } continue; }
    if (!w.foe(u.pl, p.id) || u.under || !erspaeht(w, p.id, u, true)) continue; const q = (u.x - p.sx) ** 2 + (u.z - p.sz) ** 2; if (d.engine) { if (q < (R + 28) ** 2 && u.u !== 'mantlet') S.fe.push(u); } else if (u.u === 'wolf') { if (q < 3400 && farm(u)) S.wolf.push(u); } else if (!u.crew) { if (q < (R + 40) ** 2) S.vor.push(u); if (q < R * R || (q < 3400 && farm(u))) S.foes.push(u); }
  }
  S.fv = value(S.foes); if (S.foes.length) { B.alarm = w.t + 160; if (S.fv > 60) W.hot = w.t; }
}
function hunt(S) { // Wölfe an den eigenen Höfen: ein paar Leute schicken
  const { w, p } = S, W = S.B.w; if (!S.wolf.length || S.foes.length) return; const u0 = S.wolf[0], L = S.home.filter(u => !u.crew && !HELP.has(u.u) && !busyFighting(w, u)).sort((a, b) => (a.id in W.post) - (b.id in W.post) || rng(b) - rng(a) || a.id - b.id).slice(0, S.wolf.length + 3); order(S, L.filter(u => !u.o || u.o.k !== 'amove'), 'amove', { x: u0.x, z: u0.z });
}
// Platz im Hof zwischen Hauptburg und Haupttor
function yard(S) {
  const { w, p, B } = S, W = B.w; if (W.yard && w.t < W.yt) return W.yard; W.yt = w.t + 1200; const K = w.bld(p.keep), [dx, dz] = w.door(K), g = mainGate(S), tx = g ? g.cx : dx * 2 - K.cx, tz = g ? g.cz : dz * 2 - K.cz, l = hyp(tx, tz, dx, dz) || 1, k = Math.min(0.55, 8 / l), n = w.nav.nearest(dx + (tx - dx) * k, dz + (tz - dz) * k, p.id, w.idx(dx, dz), 8);
  return (W.yard = n >= 0 ? [n % w.N + 0.5, ((n / w.N) | 0) + 0.5] : [dx, dz]);
}
const mainGate = S => { let b = null, bs = -1e9; const f = S.foeDir || [0, 1]; for (const g of S.own) if (g.gate && g.prog >= 1) { const s = (g.cx - S.p.sx) * f[0] + (g.cz - S.p.sz) * f[1]; if (s > bs) { bs = s; b = g; } } return b; };
// Treffpunkt vor dem Haupttor
function muster(S) { const { w, p } = S, g = mainGate(S), y = yard(S); if (!g) return y; const l = hyp(g.cx, g.cz, p.sx, p.sz) || 1, n = w.nav.nearest(g.cx + (g.cx - p.sx) / l * 9, g.cz + (g.cz - p.sz) / l * 9, p.id, w.idx(y[0], y[1]), 8); return n >= 0 ? [n % w.N + 0.5, ((n / w.N) | 0) + 0.5] : y; }

// ---------- Wache und Gegenwehr ----------
const quota = S => { const { N, tr, V, w } = S; return N < 16 ? (S.wolf.length || S.foes.length ? 4 : 0) : Math.round((3 + N / 7) * (0.6 + tr.defend * 0.8) * (0.55 + V.skill * 0.5) * (w.t < 3000 ? 0.6 : 1)); };
function gates(S) { // schließen, wenn Feinde nahen; verrammeln, wenn ein Heer oder ein Widder kommt (je Tor einmal in zwanzig Wochen, das Holz soll reichen)
  const { w, p, B, V } = S, W = B.w, ernst = V.skill > 0.3 && S.foes.length > 7 && (S.fv > value(S.home) * 0.8 || S.fe.some(e => e.u === 'ram')); for (const g of S.own) if (g.gate && g.prog >= 1 && g.gate.cap < 0) { if (W.raus?.tor?.[g.id] > w.t) continue; /* steht kurz für die eigenen Leute offen */ if (g.gate.rg > 0 || (W.rg?.[g.id] && g.gate.m === 2)) { if (!S.foes.length && !S.fe.length && !(B.alarm > w.t)) { delete W.rg?.[g.id]; if (!S.cmd({ t: 'riegel', id: g.id, on: 0 }).ok) S.cmd({ t: 'gate', id: g.id, m: 0 }); } continue; } let n = 0, own = 0; if (S.foes.length) for (const u of w.near(g.cx, g.cz, 15)) if (u.mil && !u.up) { if (w.foe(u.pl, p.id)) n++; else if (u.pl === p.id && !u.crew) own++; } const m = n > 2 && !(W.sally > w.t) ? 2 : 0; if (m && ernst && !g.gate.br && !W.rg?.[g.id] && p.goods.wood > 14 && S.cmd({ t: 'riegel', id: g.id }).ok) { (W.rg ||= {})[g.id] = w.t; continue; } if (g.gate.m !== m) S.cmd({ t: 'gate', id: g.id, m }); }
}
// Wachposten des Bauplans besetzen: je Posten eine Gruppe, die Reihe ergibt sich aus dem Marschbefehl
function posts(S) {
  const { w, p, B } = S, W = B.w, P = B.plan; if (!P) return; const H = new Map(S.home.map(u => [u.id, u])), G = new Map(), K = w.bld(p.keep), kd = w.door(K), from = w.idx(kd[0], kd[1]), ch = new Set(); for (const id in W.post) { const u = H.get(+id), s = P.steps[W.post[id]]; if (!u || u.crew || !s) { delete W.post[id]; continue; } (G.get(W.post[id]) || G.set(W.post[id], []).get(W.post[id])).push(u); }
  const ruhig = !S.foes.length && !belagerer(S), free = S.home.filter(u => !(u.id in W.post) && !u.crew && !HELP.has(u.u) && !(u.o && u.o.k !== 'move') && !(W.man && u.id in W.man && !ruhig)); let left = quota(S) - Object.keys(W.post).length;
  P.steps.forEach((s, i) => {
    if (s.k !== 'guard') return; const n = w.idx(s.x, s.z), L = G.get(i) || [], up = s.up && w.nav.deck[n] > NO_DECK && w.nav.reach(from, n + w.nav.S, p.id); if (s.up && !up) { for (const u of L) delete W.post[u.id]; return; } if (!s.up && s.ph > 2 && w.t < 6000) return;
    while (L.length < s.n && left > 0) { let b = -1, bs = -1e9; const far = !!UNITS[s.u]?.rng; for (let k = 0; k < free.length; k++) { const u = free[k]; if (rng(u) !== far) continue; const v = (u.u === s.u ? 12 : 0) - hyp(u.x, u.z, s.x, s.z) * 0.2 - (UNITS[u.u].merc ? 6 : 0); if (v > bs) { bs = v; b = k; } } if (b < 0) break; const u = free.splice(b, 1)[0]; W.post[u.id] = i; L.push(u); left--; ch.add(i); }
    if (!ch.has(i) && ruhig && L.some(u => !u.o && hyp(u.x, u.z, s.x + 0.5, s.z + 0.5) > 7 + s.n * 0.5)) ch.add(i); if (ch.has(i) && L.length) order(S, L, 'move', { x: s.x, z: s.z, ...(up ? { up: 1 } : {}) });
  });
  // Scripted sieges can use peace to disable raids while the assault is already underway.
  const distantWatch = u => {
    if (w.mission || !u.up || !calm(S)) return false;
    const i = w.idx(u.x, u.z);
    return (w.wk[i] ? w.wown[i] : w.bld(w.occ[i])?.pl) === u.pl;
  };
  if (ruhig || S.vor.every(u => !u.o && !u.tg && (u.pl < 0 || distantWatch(u)))) spreadWatch(S, yard(S), from);
}
const belagerer = S => S.closed && S.vor.length > 5; // ein Heer liegt in Sichtweite vor der geschlossenen Burg
function dig(S) { // eigenen Graben ausheben, solange Ruhe herrscht
  const { w, p, B } = S; if (B.alarm > w.t || !B.plan?.steps.some(s => s.k === 'moat')) return; let any = 0; for (const s of B.plan.steps) if (s.k === 'moat') for (const q of s.pts) { const i = q[1] * w.N + q[0]; if (w.moat[i] === 1 && w.moatOwn[i] === p.id) any++; } if (!any) return;
  const D = S.home.filter(u => UNITS[u.u].can?.includes('dig') && !u.crew && !u.o && !(u.id in B.w.post)), n = S.home.filter(u => u.o?.k === 'dig').length; if (n < 8 && D.length) order(S, D.slice(0, 8 - n), 'dig');
}
// Schützen ohne festen Posten auf die bedrohte Seite des Wehrgangs
function man(S) {
  const { w, p, B } = S, W = B.w; W.man ||= {}; if (S.V.skill > 0.5) return umziehen(S); const L = S.home.filter(u => rng(u) && !u.crew && !(u.id in W.post)), free = L.filter(u => !(u.id in W.man)), [fx, fz] = centre(S.foes); if (!L.length || (!free.length && W.mt > w.t)) return; const all = !(W.mt > w.t); W.mt = w.t + 400; if (all) W.man = {};
  const kd = w.door(w.bld(p.keep)), from = w.idx(kd[0], kd[1]), Q = []; for (const s of B.plan.steps) if (s.k === 'guard' && s.up) Q.push([s.x, s.z]); for (const b of S.own) if (b.prog >= 1 && (b.gate || BLD[b.t].tower)) Q.push([Math.floor(b.cx), Math.floor(b.cz)]);
  const P = Q.map(q => [q[0], q[1], hyp(q[0], q[1], fx, fz)]).sort((a, b) => a[2] - b[2]).filter(q => { const n = w.idx(q[0], q[1]); return w.nav.deck[n] > NO_DECK && w.nav.reach(from, n + w.nav.S, p.id); }).slice(0, 6); if (!P.length) return; const G = P.map(() => []); (all ? L : free).forEach((u, i) => { G[Math.min(P.length - 1, (i / 5) | 0)].push(u); W.man[u.id] = 1; }); G.forEach((g, i) => order(S, g, 'move', { x: P[i][0], z: P[i][1], up: 1 }));
}
// Geübte Burgherren sehen, wo es brennt: Schützen von ruhigen Mauern ziehen an die bedrohte um, auch wer dort seinen Posten hat. Auf jeder Seite bleibt eine Wache
function umziehen(S) {
  const { w, p, B } = S, W = B.w; if (W.mt > w.t) return; W.mt = w.t + 40; const kd = w.door(w.bld(p.keep)), from = w.idx(kd[0], kd[1]), Q = [], F = brennpunkte(w, p.id, S.vor.length > S.foes.length ? S.vor : S.foes, S.fe, geo(w, p).r); if (!F.length) return;
  for (const s of B.plan.steps) if (s.k === 'guard' && s.up) Q.push([s.x, s.z]); for (const b of S.own) if (b.prog >= 1 && (b.gate || BLD[b.t].tower)) Q.push([Math.floor(b.cx), Math.floor(b.cz)]); const P = Q.filter(q => { const n = w.idx(q[0], q[1]); return w.nav.deck[n] > NO_DECK && w.nav.reach(from, n + w.nav.S, p.id); });
  const onWatch = u => u.up && (u.id in W.post || u.id in W.man) && w.nav.reach(nodeOf(w, u), from, p.id);
  W.um ||= {}; for (const id in W.um) if (W.um[id] < w.t) delete W.um[id]; const eilig = w.ladders.some(l => w.foe(l.pl, p.id)) ? 140 : 0, L = S.home.filter(u => rng(u) && !u.crew && (S.closed || onWatch(u)) && !(W.um[u.id] > w.t + eilig) /* stehen erst Leitern, zieht man auch nach kurzer Zeit wieder um */ && !(u.tg && w.t - (u.sT || -99) < 50) && !(u.o && u.o.k !== 'move'));
  for (const [q, us] of verlegen(w, p.id, L, P, F)) if (order(S, us, 'move', { x: q[0], z: q[1], up: 1 })) for (const u of us) { W.um[u.id] = w.t + 260; W.man[u.id] = 1; }
}
// Wer einem Fliehenden nachsetzt, wird zurückgepfiffen, bevor er allein unter fremden Mauern steht
function leash(S) {
  const { w, p } = S, R = Math.max(30, geo(w, p).r + 15), H = [...S.foes, ...S.wolf, ...S.fe], relief = S.B.w.relief;
  const L = S.home.filter(u => {
    if (u.crew || u.o?.k === 'move') return false;
    if (relief?.ids.includes(u.id)) {
      const t = w.unit(u.tg), b = w.bld(relief.farm);
      return t && b && (hyp(t.x, t.z, b.cx, b.cz) > 11 || w.nav.inner(w.idx(t.x, t.z)));
    }
    const e = hyp(u.x, u.z, p.sx, p.sz);
    return e > R && (e > R + 8 ? !S.own.some(b => Math.abs(b.cx - u.x) < 12 && Math.abs(b.cz - u.z) < 12) : !H.some(f => Math.abs(f.x - u.x) < 11 && Math.abs(f.z - u.z) < 11));
  });
  if (L.length) { const y = yard(S); order(S, L, 'move', { x: y[0], z: y[1] }); }
}
// Offene Bresche in der eigenen Mauer: [x, z], sonst null. Gemerkt in W.gap, bis sie wieder zu ist
function gap(S) {
  const { w, p, B } = S, W = B.w, zu = (x, z) => !lueckenlinie(w, p.id, x, z).length; let b = W.gap || null; if (b && zu(b[0], b[1])) b = null; if (!b) for (const q of w.wund) if (q.pl === p.id && q.k === 'bresche' && !zu(q.x, q.z)) { b = [r1(q.x), r1(q.z)]; break; } if (b) W.gap = b; else delete W.gap; return b;
}
// Notschanze zimmern, solange der Feind noch nicht in der Lücke steht. Rückgabe: Sammelplatz ein paar Schritte dahinter
function mend(S, b) {
  const { w, p, B, V } = S, W = B.w, [x, z] = b, l = hyp(p.sx, p.sz, x, z) || 1, k = Math.min(l, tiefe(S, x, z, 4.5)), kd = w.door(w.bld(p.keep)); if (V.skill > 0.3 && !(W.fl > w.t) && p.goods.wood >= 9 && !w.near(x, z, 6).some(u => u.mil && !u.up && w.foe(u.pl, p.id))) { W.fl = w.t + 200; S.cmd({ t: 'flicken', x, z }); }
  const n = w.nav.nearest(x + (p.sx - x) / l * k, z + (p.sz - z) / l * k, p.id, w.idx(kd[0], kd[1]), 6); return n >= 0 ? [n % w.N + 0.5, ((n / w.N) | 0) + 0.5] : null;
}
// Feinde im Vorfeld: angreifen, was schlagbar ist; Belagerungsgerät ausfallen; sonst hinter der Mauer bleiben
// Der Burgherr selbst: Sobald Feinde im Anmarsch sind (oder er draußen vor dem Ring steht!), stellt er sich hinter den Bergfried statt vor die Tür
function hort(S) {
  const { w, p, B } = S, W = B.w, l = S.lord, k = w.bld(p.keep); if (!l || !k || l.tg) return;
  const feinde = S.vor.length > S.foes.length ? S.vor : S.foes, draussen = S.closed && !w.nav.inner(w.idx(l.x, l.z));
  const gefahr = feinde.length >= 3 || S.fe.length > 0 || (draussen && feinde.length > 0), feuer = w.t - (l.ht ?? -99) < 30;
  if (!gefahr) {
    if (W.hort && !(W.ht > w.t) && !l.o) { W.ht = w.t + 90; order(S, [l], 'move', { x: W.hort[0], z: W.hort[1] }); W.hort = null; }
    return;
  }
  if (!draussen && (W.ht > w.t + (feuer ? 60 : 0) || (!feuer && l.o))) return;
  W.ht = w.t + (draussen ? 30 : 90);
  const z = zuflucht(w, p.id, brennpunkte(w, p.id, feinde, S.fe, geo(w, p).r), feinde, hof(S), S.closed);
  if (z && (draussen || hyp(l.x, l.z, z[0], z[1]) > 4)) {
    W.hort ||= [Math.round(l.x * 10) / 10, Math.round(l.z * 10) / 10];
    order(S, [l], 'move', { x: z[0], z: z[1] });
  }
}
function recallWatch(S) {
  const { w, B } = S;
  // Only recall our own unchanged orders. A new command or formation takes priority.
  for (const { id, n, x, z } of B.w.gateWatch.guards) {
    const u = S.home.find(v => v.id === id);
    if (!u || u.crew || u.vb || u.up || u.under || u.oq.length || w.ausfall.some(a => a.ids.includes(id)) || u.st !== 'defend') continue;
    if (u.o ? u.o.k !== 'amove' || u.o.n !== n : w.idx(u.hx, u.hz) !== n) continue;
    order(S, [u], 'move', { x, z });
  }
  delete B.w.gateWatch;
}
// Meet a lone raider on the courtyard side. Keep the same pair until contact breaks.
function watchEntry(S, visible, inside, fort) {
  const { w, p, B } = S, W = B.w, last = W.gateWatch;
  const foe = S.foes[0];
  let entry, distance = 10;
  function consider(x, z) {
    const d = hyp(foe.x, foe.z, x, z);
    if (d < distance) { distance = d; entry = [x, z]; }
  }
  for (const g of S.own) if (g.gate && g.prog >= 1) consider(g.cx, g.cz);
  const hole = gap(S);
  if (hole) consider(...hole);
  const seen = entry && w.near(foe.x, foe.z, 9).some(v => v.pl === p.id && !v.rm && !v.inside && !v.under &&
    (v.mil || (v.u === 'civ' && !v.leave)) && visible(v, foe));
  if (last) {
    if (seen && distance <= 6 && hyp(...entry, last.x, last.z) < 3) return true;
    recallWatch(S);
    // A retreat may still trigger farm relief, but should not draw a general sortie.
    if (!inside) W.withdrawn = foe.id;
  }
  if (inside || (seen && distance < 5)) delete W.withdrawn;
  if (!entry || (inside && distance > 6)) return false;
  if (!seen || distance > 6 || W.withdrawn) return true;

  const [x, z] = entry, { bits } = geo(w, p), len = hyp(p.sx, p.sz, x, z) || 1;
  const n = w.nav.nearest(x + (p.sx - x) * 3 / len, z + (p.sz - z) * 3 / len, p.id, -1, 3);
  if (n < 0 || !(bits[n] & 4)) return true;
  const distanceToPost = u => hyp(u.x, u.z, x, z);
  const eta = u => distanceToPost(u) / UNITS[u.u].spd;
  const free = S.home.filter(u => melee(u) && u.st === 'defend' && !u.up && !u.under && !u.crew && !u.vb &&
    !u.o && !u.oq.length && !u.tg && !u.cl && !u.lk && !fort.has(u.id) && !W.man?.[u.id] && !(W.auf?.[u.id] > w.t) &&
    distanceToPost(u) <= 15 && w.nav.reach(nodeOf(w, u), n, p.id, true));
  free.sort((a, b) => eta(a) - eta(b) || a.id - b.id);
  const post = free.find(u => u.id in W.post && !B.plan.steps[W.post[u.id]]?.up);
  const reserve = free.filter(u => !(u.id in W.post));
  const group = post ? [post] : [];
  group.push(...reserve.slice(0, Math.min(2 - group.length, Math.floor(reserve.length / 2))));
  if (!group.length) return true;
  const guards = group.map(u => ({ id: u.id, x: u.hx, z: u.hz }));
  if (order(S, group, 'amove', { x: n % w.N + 0.5, z: Math.floor(n / w.N) + 0.5 })) {
    guards.forEach((g, i) => { g.n = group[i].o.n; });
    W.gateWatch = { foe: foe.id, x, z, guards };
  }
  return true;
}
function react(S) {
  const { w, p, B, tr } = S, W = B.w; leash(S); hort(S);
  // Keep the detachment together until the raid leaves the farm or the castle needs it.
  const raid = S.foes.length && S.foes.length <= 5 && S.vor.length <= 5 && !S.fe.length &&
    S.foes.every(u => !u.up && u.u !== 'ladder' && hyp(u.x, u.z, p.sx, p.sz) > 16 &&
      !(geo(w, p).bits[w.idx(u.x, u.z)] & 4) && !S.own.some(b => b.gate && hyp(u.x, u.z, b.cx, b.cz) < 10));
  if (W.relief) {
    const { farm, ids, until } = W.relief, b = w.bld(farm);
    if (raid && b?.pl === p.id && w.t < until && S.foes.some(u => hyp(u.x, u.z, b.cx, b.cz) < 11)) return;
    const [x, z] = yard(S);
    order(S, S.home.filter(u => ids.includes(u.id) && !u.crew && !(u.id in W.post)), 'move', { x, z });
    delete W.relief;
  }
  if (belagerer(S)) man(S);
  // After the last gate falls, keep the existing watch mobile without drawing in reserves.
  else if (B.plan && W.man && S.V.skill > 0.5 && S.foes.length && S.vor.length > 5) umziehen(S);
  const single = S.foes.length === 1 && S.vor.length <= 5 && !S.fe.length && !S.foes[0].up && S.foes[0].u !== 'ladder';
  if (W.gateWatch && (!single || W.gateWatch.foe !== S.foes[0].id)) recallWatch(S);
  if (W.withdrawn && (!single || W.withdrawn !== S.foes[0].id)) delete W.withdrawn;
  bilanz(S); if (!S.foes.length && !S.fe.length) { if (W.man && !(B.alarm > w.t) && !belagerer(S)) W.man = null; if (W.sally && w.t > W.sally) { W.sally = 0; const y = yard(S), L = S.home.filter(u => !(u.id in W.post) && !u.crew && hyp(u.x, u.z, y[0], y[1]) > 10); order(S, L, 'move', { x: y[0], z: y[1] }); } return; }
  const G = geo(w, p), bits = G.bits, ring = S.V.skill > 0.4 && belagerer(S) ? hof(S) : null, inside = S.foes.filter(u => (ring ? ring[w.idx(u.x, u.z)] : bits[w.idx(u.x, u.z)] & 4) || (u.up && w.wown[w.idx(u.x, u.z)] === p.id)), fort = new Set(w.ausfall.flatMap(a => a.ids)); let res = S.home.filter(u => !u.crew && !HELP.has(u.u) && !fort.has(u.id) && u.o?.k !== 'flick' && !((W.auf?.[u.id] || 0) > w.t) && !(W.man && u.id in W.man) && (!(u.id in W.post) || (melee(u) && inside.length)));
  const visible = (v, u) => {
    const d = hyp(u.x, u.z, v.x, v.z);
    if (u.inside || d >= 9 || verdeckt(w, v, u)) return false;
    return !UNITS[u.u].stealth || d <= 4.5 || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST || w.t - (u.sT || -99) < 40;
  };
  if (single && B.plan && watchEntry(S, visible, inside.length, fort)) return;
  if (raid) {
    const farm = S.own.find(b => b.prog >= 1 && BLD[b.t].job && !(bits[w.idx(b.cx, b.cz)] & 4) &&
      S.foes.some(u => hyp(u.x, u.z, b.cx, b.cz) < 11));
    if (farm) {
      // Only a nearby witness can report a target. Send one group to the sighting.
      const seen = S.foes.filter(u => hyp(u.x, u.z, farm.cx, farm.cz) < 11 && !w.nav.inner(w.idx(u.x, u.z)) &&
        w.near(u.x, u.z, 9).some(v => v.pl === p.id && !v.inside && !v.under && (v.mil || v.u === 'civ') && visible(v, u)));
      if (!seen.length) return;
      const { x, z } = seen[0], distance = u => hyp(u.x, u.z, x, z);
      const free = res.filter(u => !u.up && !u.o && !u.tg && !u.vb && !u.under && w.nav.reach(nodeOf(w, u), w.idx(x, z), p.id, true));
      const n = Math.min(6, Math.floor(free.length / 2), seen.length + 1 + Math.round(tr.aggro));
      const group = free.sort((a, b) => distance(a) - distance(b) || a.id - b.id).slice(0, n);
      if (n >= 2 && summe(group) >= summe(seen) * (1.5 - tr.aggro * 0.5) && order(S, group, 'amove', { x, z })) {
        W.relief = { farm: farm.id, ids: group.map(u => u.id), until: w.t + 400 };
      }
      return;
    }
  }
  if (W.withdrawn) return;
  if (S.fv > 90 && S.closed && !inside.length) man(S);
  // The lord can call idle guards even after the last reserve has fallen.
  if (inside.length > 2 && S.lord) {
    const l = S.lord, n = inside.filter(u => visible(l, u)).length;
    if (n > 2) {
      const distance = u => hyp(u.x, u.z, l.x, l.z);
      const guards = S.home.filter(u => u.id in W.post && !u.o && !u.tg && !u.crew && distance(u) > 13 && w.nav.reach(nodeOf(w, u), nodeOf(w, l), p.id));
      guards.sort((a, b) => distance(a) - distance(b) || a.id - b.id);
      order(S, guards.slice(0, n * 2), 'amove', { x: l.x, z: l.z });
    }
  }
  if (!res.length) return;
  if (inside.length && reserve(S, res, inside)) return;
  if (inside.length) { const [x, z] = centre(inside.slice(0, 6)); order(S, res.filter(u => !busyFighting(w, u)), 'amove', { x, z }); return; }
  const mel = res.filter(melee), rv = value(res), vv = value(S.vor), belagert = S.closed && vv > 90 && vv > rv * 1.15, near = (x, z, r) => value(w.near(x, z, r).filter(u => u.mil && w.foe(u.pl, p.id) && !UNITS[u.u].engine && !u.crew));
  // Ausfall: nur, wenn das Gerät schlecht bewacht ist und genug Nahkämpfer zurückbleiben, solange ein stärkeres Heer davorsteht. Die letzten Sieben zogen sonst hinaus, während hinter ihnen Leitern an die leere Mauer kamen. Ein schneller Trupp kehrt von selbst um, gegen einen kleinen Haufen gehen alle. Wer dabei Lehrgeld gezahlt hat, bleibt eine Weile drinnen
  if (S.fe.length && mel.length > 2 && !(belagert && mel.length < SCHLACHT.ENGE.ABWEHR.hueter) && !(W.aus > w.t) && !(W.lehre > w.t)) { const z = ausfallziel(w, p.id, S.fe, mel, tr.aggro, S.vor); if (z) { W.aus = w.t + Math.round(1300 - S.V.skill * 400 - tr.aggro * 300); let ids = null; if (z.alle) { if (!belagert && summe(mel) > 2 * summe(w.units.filter(u => u.mil && u.hp > 0 && !u.crew && !UNITS[u.u].engine && w.foe(u.pl, p.id) && hyp(u.x, u.z, p.sx, p.sz) < 85)) /* auch wer erst noch aufmarschiert, zählt mit */ && order(S, mel, 'att', { tg: z.e.id })) { W.sally = w.t + 500; draussen(S, mel); ids = mel.map(u => u.id); } } else if (S.cmd({ t: 'ausfall', tg: z.e.id }).ok) ids = w.ausfall[w.ausfall.length - 1].ids.slice(); if (ids) { W.af = { t: w.t, ids, tg: z.e.id }; return; } } }
  let f = null, fs = 1e9; for (const u of S.foes) { const q = hyp(u.x, u.z, p.sx, p.sz); if (q < fs) { fs = q; f = u; } } if (!f) return; const fv = near(f.x, f.z, 11), raus = S.closed ? mel : res, grob = S.vor.length > 5 && summe(S.vor) > summe(res) * 0.9, nahe = !S.closed ? fs < (grob ? G.r + (gap(S) ? -1 : 6) : Math.max(G.r, 14) + 26) && summe(res) > 0.9 * summe(S.vor.filter(u => hyp(u.x, u.z, f.x, f.z) < 20)) : (fs < G.r + 12 && mel.length > 3 && summe(mel) > 2.1 * summe(S.vor)); /* hinter geschlossenen Toren zählt das ganze Heer in Sicht, nicht nur der nächste Haufen: Wer draußen steht, wird sonst abgeschnitten. Mit einem Loch in der Mauer und einem Heer davor wird das Loch gehalten, und zwar von innen, nicht das Feld */ if (!belagert && nahe && rv > fv * (S.closed ? 1.3 : 0.75)) { W.sally = w.t + 300; draussen(S, raus); order(S, raus.filter(u => !busyFighting(w, u)), 'amove', { x: f.x, z: f.z }); return; }
  if (W.sally > w.t && rv > fv && !(ring && summe(S.vor) > summe(mel))) return; W.sally = 0; { const n = S.home.length; heimkehrer(S); if (S.home.length < n) { const d = new Set(S.home); res = res.filter(u => d.has(u)); } } /* rückt ein Heer nach, das den Leuten draußen überlegen ist, endet der Ausfall sofort */ if (rv > S.fv * 0.4 && reserve(S, res, inside)) return; const luecke = gap(S), h = luecke && rv > S.fv * 0.4 ? mend(S, luecke) : null; if (!h && S.closed && S.V.skill > 0.4 && S.fe.some(e => (e.u === 'trebuchet' || e.u === 'catapult') && e.cw?.length && hyp(e.x, e.z, p.sx, p.sz) < UNITS[e.u].rng + 6) && streuen(S, res)) return; const y = h || (S.closed || !S.lord ? yard(S) : [S.lord.x, S.lord.z]), L = res.filter(u => u.o?.k !== 'flick' && hyp(u.x, u.z, y[0], y[1]) > (h ? 5 : 8) && (!u.o || u.o.k !== 'move')); order(S, L, 'move', { x: y[0], z: y[1], ...(h ? { dir: Math.atan2(luecke[0] - y[0], luecke[1] - y[1]) } : {}) });
}
// Belagerter Burgherr mit Übersicht: Die Bereitschaft verteilt sich auf alle Lücken, Leitern und Eingedrungenen statt nur auf die erste. Schützen decken die schwerste Lücke aus der zweiten Reihe. false = nichts bedroht oder zu einfältig dafür, dann gilt die alte Regel
function reserve(S, res, inside) {
  const { w, p, B, V } = S, W = B.w, A = SCHLACHT.ENGE.ABWEHR; if (V.skill <= 0.4 || !belagerer(S)) return false; const P = stellen(w, p.id, S.vor, inside); if (!P.length || (P.every(q => q.k === 'leiter') && !inside.length)) return false; // nur Leitern, noch keiner oben: das regelt wehr()
  const luecke = P.filter(q => q.k === 'bresche' || q.k === 'tor'), ruhig = luecke.find(q => q.k === 'bresche' && !w.near(q.x, q.z, 6).some(u => u.mil && !u.up && w.foe(u.pl, p.id))); if (ruhig) mend(S, [ruhig.x, ruhig.z]);
  const kd = w.door(w.bld(p.keep)), from = w.idx(kd[0], kd[1]), hinter = (q, t) => { const l = hyp(p.sx, p.sz, q.x, q.z) || 1, k = Math.min(t, l) / l, n = w.nav.nearest(q.x + (p.sx - q.x) * k, q.z + (p.sz - q.z) * k, p.id, from, 6); return n >= 0 && n < w.nav.S ? [n % w.N + 0.5, ((n / w.N) | 0) + 0.5] : null; };
  const mel = res.filter(u => melee(u) && u.o?.k !== 'flick'), frei = mel.filter(u => !busyFighting(w, u)), y = yard(S);
  for (const [q, us] of aufteilen(P, frei, mel.filter(u => busyFighting(w, u)), W.wo ||= {})) {
    if (!us.length) continue; if (q?.k === 'innen') { order(S, us.filter(u => !u.tg), 'amove', { x: q.x, z: q.z }); continue; }
    const o = q ? hinter(q, tiefe(S, q.x, q.z, A.tief)) || y : y; order(S, us.filter(u => hyp(u.x, u.z, o[0], o[1]) > (q ? A.da : A.haufen) && !(u.o?.k === 'move' && hyp(u.o.x ?? u.hx, u.o.z ?? u.hz, o[0], o[1]) < A.da)), 'move', { x: o[0], z: o[1], ...(q ? { dir: Math.atan2(q.x - o[0], q.z - o[1]) } : {}) });
  }
  const bow = res.filter(u => rng(u) && !busyFighting(w, u)), q = P.find(q => q.k === 'innen') || luecke[0], o = q && (hinter(q, A.tiefFern) || y); if (o) order(S, bow.filter(u => hyp(u.x, u.z, o[0], o[1]) > A.haufen && u.o?.k !== 'move'), 'move', { x: o[0], z: o[1] });
  return true;
}
// Wo schlagen gerade Steine ein? alle: jede beschossene Stelle des Rings, ruhig: davon die, an denen noch kein Feind steht und keine Leiter lehnt. Dort hält keiner etwas auf, er wird nur getroffen
function einschlag(S) {
  if (S.steine) return S.steine; const { w, p } = S, A = SCHLACHT.ENGE.DECKUNG, H = []; if (S.V.skill <= A.ab || !S.fe.some(e => UNITS[e.u].splash && e.cw?.length)) return (S.steine = { alle: H, ruhig: H });
  for (const q of w.wund) if (q.pl === p.id && (q.k === 'mauer' || q.k === 'bresche') && w.t - q.t < A.frist && (q.k === 'bresche' || q.d >= A.stein * q.n)) H.push([q.x, q.z]);
  for (const b of S.own) if ((b.gate || BLD[b.t].tower) && w.t - (b.hitT ?? -999) < A.frist && w.foe(b.hitBy, p.id)) H.push([b.cx, b.cz]);
  const nah = (x, z) => w.near(x, z, A.sturm).some(u => u.mil && w.foe(u.pl, p.id) && !UNITS[u.u].engine && u.o?.k !== 'flee') || w.ladders.some(l => w.foe(l.pl, p.id) && hyp(l.tx, l.tz, x, z) < A.sturm);
  return (S.steine = { alle: H, ruhig: H.filter(q => !nah(q[0], q[1])) });
}
// So weit hinter einer Lücke wartet die Bereitschaft: dicht dahinter, solange der Feind kommt, tiefer im Hof, solange nur Steine kommen
const tiefe = (S, x, z, t) => (einschlag(S).ruhig.some(q => hyp(q[0], q[1], x, z) < 7) ? Math.max(t, SCHLACHT.ENGE.DECKUNG.tief) : t);
// Schlagen Steine in ein Mauerstück, bleibt dort niemand stehen: Wer oben ist, geht den Wehrgang entlang zur Seite, bis der Beschuss aufhört oder Leitern kommen. Dann zieht umziehen() sie wieder hin.
// Solange kein Feind am Ring steht, verteilt sich auch die Bereitschaft im Hof: react() läuft dann noch nicht. Die Hälfte einer Besatzung starb vorher unter den Bliden, ohne einen Schritt zu tun
function deckung(S) {
  const { w, p, B } = S, W = B.w, A = SCHLACHT.ENGE.DECKUNG; if (S.V.skill <= A.ab || !S.closed || !S.fe.some(e => UNITS[e.u].splash && e.cw?.length)) return;
  if (!S.foes.length) { const L = S.home.filter(u => !u.up && !u.crew && !HELP.has(u.u) && !(u.id in W.post) && !u.o && !u.tg); if (L.length) streuen(S, L); }
  const { alle: H, ruhig: Z } = einschlag(S); if (!Z.length) return;
  const frei = (x, z) => H.every(q => hyp(q[0], q[1], x, z) >= A.weg), N = w.N, voll = new Map(), G = new Map(); W.um ||= {};
  for (const u of S.home) {
    if (!u.up || u.crew || u.u === 'lord' || u.o?.k === 'move' || busyFighting(w, u) || !Z.some(q => hyp(q[0], q[1], u.x, u.z) < A.kreis)) continue; const von = nodeOf(w, u), cx = u.x | 0, cz = u.z | 0; let b = -1, bd = 1e9;
    for (let c = -A.such; c <= A.such; c++) for (let a = -A.such; a <= A.such; a++) { const x = cx + a, z = cz + c; if (!w.inside(x, z, 1)) continue; const i = z * N + x, d = a * a + c * c; if (d >= bd || w.nav.deck[i] <= NO_DECK || (voll.get(i) || 0) >= A.platz || !frei(x + 0.5, z + 0.5) || !w.nav.reach(von, i + w.nav.S, p.id)) continue; bd = d; b = i; }
    if (b < 0) continue; voll.set(b, (voll.get(b) || 0) + 1); (G.get(b) || G.set(b, []).get(b)).push(u); W.um[u.id] = w.t + A.frist;
  }
  for (const [i, us] of G) order(S, us, 'move', { x: i % N, z: (i / N) | 0, up: 1 });
  // Unten in der Lücke steht nach einem Ausfall oft noch der halbe Haufen: zurück in den Hof, statt auf den nächsten Stein zu warten
  const kd = w.door(w.bld(p.keep)), from = w.idx(kd[0], kd[1]), weg = new Set();
  for (const [x, z] of Z) { const L = S.home.filter(u => !u.up && !u.crew && !u.o && !u.tg && !weg.has(u.id) && hyp(u.x, u.z, x, z) < A.kreis); if (!L.length) continue; const l = hyp(p.sx, p.sz, x, z) || 1, k = Math.min(l, A.tief), n = w.nav.nearest(x + (p.sx - x) / l * k, z + (p.sz - z) / l * k, p.id, from, 6); if (n < 0 || n >= w.nav.S) continue; for (const u of L) weg.add(u.id); order(S, L, 'move', { x: n % N + 0.5, z: ((n / N) | 0) + 0.5, dir: Math.atan2(x - p.sx, z - p.sz) }); }
}
// Fliegen Steine über die Mauer, steht niemand mehr als dichter Haufen im Hof: Je drei, vier Mann suchen sich eine andere Ecke zwischen den Häusern. Zwei Bliden erschlugen sonst mit den ersten beiden Würfen die halbe Bereitschaft
function streuen(S, L) {
  const { w, p, B } = S, W = B.w, E = !W.ek || W.ekt < w.t ? (W.ek = []) : W.ek; if (!E.length) { W.ekt = w.t + 1200; const k = w.door(w.bld(p.keep)), from = w.idx(k[0], k[1]), R = Math.min(20, geo(w, p).r - 3); for (let r = 5; r < R; r += 4) for (let i = 0; i < 12 && E.length < 18; i++) { const a = i * 0.5236 + r, n = w.nav.nearest(p.sx + Math.cos(a) * r, p.sz + Math.sin(a) * r, p.id, from, 2); if (n < 0 || n >= w.nav.S || !w.nav.inner(n)) continue; const x = n % w.N + 0.5, z = ((n / w.N) | 0) + 0.5; if (E.every(q => hyp(q[0], q[1], x, z) > 4.5)) E.push([x, z]); } }
  if (E.length < 4) return false; const G = new Map(); for (const u of L) { const e = E[u.id % E.length]; if (u.up || busyFighting(w, u) || u.o?.k === 'move' || u.o?.k === 'flick' || hyp(u.x, u.z, e[0], e[1]) < 3) continue; (G.get(e) || G.set(e, []).get(e)).push(u); } for (const [e, us] of G) order(S, us, 'move', { x: e[0], z: e[1] }); return true;
}
// Eine Minute nach dem Ausfall wird gezählt: Kam höchstens die Hälfte zurück und das Gerät steht noch, bleibt das Tor vier Minuten zu
function bilanz(S) { const { w, B } = S, W = B.w, a = W.af; if (!a || w.t - a.t < 600) return; W.af = null; const n = alive(w, a.ids).length, t = w.unit(a.tg); if (n <= a.ids.length / 2 && t && t.hp > 0) W.lehre = w.t + 2400; }
const busyFighting = (w, u) => u.tg && w.t - u.at < 40 && !u.path;
// Unter Belagerung: wo eine Leiter steht oder ein Ebenhoch anlegt, müssen Nahkämpfer hinauf. Tore und Breschen: gates(), mend()
function wehr(S) {
  const { w, p, B } = S, W = B.w, T = w.t, C = (W.wt ||= {}), frist = (k, ms) => { if ((C[k] || 0) > T) return false; C[k] = T + ms; return true; };
  if (!S.foes.length && !S.fe.some(e => e.cw?.length)) { // Sie sind fort, höchstens leeres Gerät steht noch da. Ihre Leitern bleiben nicht als Einladung stehen: Die zwei Nächsten gehen hinauf und stoßen sie um
    if (!(W.lt > T) && w.ladders.length) { W.lt = T + 120; const l = w.ladders.find(l => !l.e && w.foe(l.pl, p.id) && w.wown[l.tz * w.N + l.tx] === p.id), L = l ? S.home.filter(u => !u.crew && !u.o && !HELP.has(u.u)).sort((a, b) => hyp(a.x, a.z, l.tx, l.tz) - hyp(b.x, b.z, l.tx, l.tz) || a.id - b.id).slice(0, 2) : []; if (L.length) order(S, L, 'move', { x: l.tx, z: l.tz, up: 1 }); }
    if (B.alarm <= T && Object.keys(C).length) { W.wt = {}; W.auf = null; } return;
  }
  if (!S.closed) return; W.auf ||= {}; const frei = S.home.filter(u => melee(u) && !u.crew && !u.up && !busyFighting(w, u) && u.o?.k !== 'flick' && !((W.auf[u.id] || 0) > T) && !w.ausfall.some(a => a.ids.includes(u.id)));
  // Wo eine Leiter steht oder ein Ebenhoch anlegt, müssen Nahkämpfer hinauf: höchstens drei Stellen je Durchgang, je vier Mann
  let n = 0; for (const l of w.ladders) { if (n > 2 || !w.foe(l.pl, p.id) || w.wown[l.tz * w.N + l.tx] !== p.id) continue; const x = l.tx + 0.5, z = l.tz + 0.5, da = w.near(x, z, 3.2).filter(u => u.up && u.pl === p.id && u.mil && melee(u)).length; if (da > 2 || !frist('l' + l.id, 70)) continue; const L = frei.filter(u => !((W.auf[u.id] || 0) > T)).sort((a, b) => hyp(a.x, a.z, x, z) - hyp(b.x, b.z, x, z) || a.id - b.id).slice(0, 4 - da); if (!L.length) break; n++; if (order(S, L, 'move', { x: l.tx, z: l.tz, up: 1 })) for (const u of L) W.auf[u.id] = T + 260; }
  // Leitern im Anlauf: Spieße stoßen am besten, die gehen schon hinauf, bevor die erste steht
  if (S.V.skill > 0.5 && n < 2 && frist('anlauf', 60)) { const H = S.foes.filter(u => u.u === 'ladder' && u.o?.k === 'ladder' && u.o.i >= 0 && w.wown[u.o.i] === p.id && hyp(u.x, u.z, u.o.i % w.N, (u.o.i / w.N) | 0) < 15); if (H.length) { const i = H[0].o.i, x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5, da = w.near(x, z, 5).filter(u => u.up && u.pl === p.id && u.mil && melee(u)).length, L = frei.filter(u => !((W.auf[u.id] || 0) > T)).sort((a, b) => (UNITS[b.u].can?.includes('push') ? 9 : 0) - (UNITS[a.u].can?.includes('push') ? 9 : 0) + hyp(a.x, a.z, x, z) - hyp(b.x, b.z, x, z) || a.id - b.id).slice(0, Math.max(0, 5 - da)); if (L.length && order(S, L, 'move', { x: i % w.N, z: (i / w.N) | 0, up: 1 })) for (const u of L) W.auf[u.id] = T + 260; } }
}

// ---------- Ausheben ----------
const canHire = (S, t) => { const { w, p } = S, d = UNITS[t]; return p.rank >= (d.rank || 1) && !(p.locked && p.locked.includes(t)) && S.own.some(b => b.prog >= 1 && BLD[b.t].recruit?.includes(t)) && (!d.honour || p.honour >= d.honour + (p.rank < 5 ? 30 : 0)); };
function hire(S, t, n, floor) { // Waffen nachkaufen, dann ausheben. Gibt die Zahl der Rekruten zurück
  const { w, p } = S, d = UNITS[t]; if (!canHire(S, t)) return 0; if (!d.merc) n = Math.min(n, p.idle); let kit = 0; for (const g in d.kit) { if (g === 'horse') { if (!S.own.some(b => b.horses > 0)) return 0; n = 1; continue; } const lack = Math.max(0, n - Math.floor(p.goods[g])); if (lack && (!S.market || w.room(p.id, g) < lack)) { if (p.goods[g] < 1) return 0; n = Math.floor(p.goods[g]); } else kit += lack * S.price(g, 1); }
  while (n > 0 && p.gold < d.gold * n + kit + floor) { n--; kit = 0; for (const g in d.kit) if (g !== 'horse') kit += Math.max(0, n - Math.floor(p.goods[g])) * S.price(g, 1); } if (n < 1) return 0; for (const g in d.kit) if (g !== 'horse' && p.goods[g] < n) S.buy(g, n - Math.floor(p.goods[g]), 0); const r = S.cmd({ t: 'recruit', u: t, n }); return r.ok ? r.n : 0;
}
const few = (S, t, h) => t === 'banner' ? h < Math.min(3, S.army / 18) : t === 'medic' ? h < Math.min(4, S.army / (S.L.army.assault.medic > 1 ? 11 : 20)) : true; // Banner und Feldscher nur als Beigabe
// So viele Leute stehen höchstens unter Waffen, Wachen eingerechnet, Platz für ein paar Rüstmeister bleibt frei. Gegen Menschen gilt die Grenze der Stufe (AI_LEVELS.men), sonst ist nach einem Jahr kein Kraut mehr gewachsen. Burgherren unter sich rüsten weiter, solange das Gold reicht, damit ihre Kriege ein Ende finden
const mensch = S => S.w.pl.some(q => q.alive && !q.ai && S.w.foe(q.id, S.p.id));
const top = S => { const { w, p, V } = S; return Math.round((mensch(S) ? V.men : clamp(Math.round(420 / Math.max(2, w.pl.filter(q => q.alive).length)), 40, 60 + 60 * V.army + clamp((p.gold - 6000) / 300, 0, 80) * V.skill)) * kopfzahl(S)) - Math.max(S.mine.length - S.army, Math.round(4 + V.skill * 9)); };
// Heeresgröße: wächst mit jeder Belagerung, mit dem, was die Kundschafter beim Gegner gezählt haben, und mit jedem Vierteljahr, in dem es für einen Feldzug nicht gereicht hat
export const target = S => { const { V, tr, B, w } = S, W = B.w; if (w.t <= W.next - vorlauf(S) && !W.z.length) return 4 + Math.round(tr.raid * 6 * V.army); const n = V.army * (18 + 10 * Math.max(W.k, W.next ? (w.t - W.next) / 4500 : 0)) * (0.8 + tr.wait * 0.5) * masse(S) * (1 + clamp((S.p.gold - 2500) / 9000, 0, 0.4 + V.skill * 1.6)); return Math.round(clamp(V.skill > 0.5 ? clamp((W.ref || 0) * (V.skill > 0.9 ? 1.65 : 1.35) / clamp(kopfwert(S.L), 45, 100), n, n * (V.skill > 0.8 ? 2.3 : 1.8)) : n, 6, Math.max(6, Math.min(top(S), hergeben(S)) - quota(S)))); };
function recruit(S) {
  const { w, p, B, L, V, N } = S, W = B.w, q = quota(S), sorge = vorsicht(S), T = Math.max(target(S), sorge - q), danger = B.alarm > w.t && S.fv > 80, rich = p.gold - B.need, want = Math.round(Math.min((q + T) * (danger ? 1.15 : 1), top(S))), peril = danger ? Math.min(S.fv < 420 ? 0.5 : 9, S.fv / Math.max(1, value(S.home))) : 0, land = Math.max(q, N * (peril > 0.6 ? 0.9 : 0.22 + 0.5 * Math.min(1, N / B.goal) + peril * 0.3) * (L.aufgebot || 1)), cnt = {}, home = {}; let folk = 0; for (const u of S.mine) { if (!(u.id in W.post)) cnt[u.u] = (cnt[u.u] || 0) + 1; if (!UNITS[u.u].merc) folk++; } for (const u of S.home) home[u.u] = (home[u.u] || 0) + 1;
  const frist = 480, young = N < 75 && N < B.goal * 0.6 && S.army >= q && peril < 0.6, levy = S.army < want && folk < land && !(young && w.t < (W.lv || 0)), sold = soldFrei(S, want, sorge > S.mine.length), spart = !!L.spart && !danger && S.army >= q && w.t < (W.next || 1e9) + 2600;
  B.hold = N < 18 ? 0 : levy ? (S.army < q ? 3 : 5) : 1; W.land = Math.round(land); if (N < 14 && !S.wolf.length && !S.foes.length) return; const floor = danger ? 0 : S.army < q ? 60 : B.need * (spart ? 0.25 : 0.5) + (w.t < 5000 ? 320 : 180); let k = rich > 1500 && !danger ? 4 : danger ? 3 : 2;
  // Fachleute für den laufenden Feldzug, dann Rüstmeister für Turmgeschütze und Kessel
  let crew = 0; for (const b of S.own) if (b.att && BLD[b.t].crew) crew += BLD[b.t].crew; for (const z of W.z) if (z.st === 'sammeln') for (const [t, n] of ent(z.need)) { let h = 0; for (const id of z.ids) if (w.unit(id)?.u === t) h++; if (h < n) { const m = hire(S, t, Math.min(k, n - h), 40); if (m) { k -= m; W.join = z.k; } if (k < 1) return; } }
  if (crew && (home.engineer || 0) < crew && hire(S, 'engineer', Math.min(k, crew - (home.engineer || 0)), floor)) return; if (S.army >= want) return;
  if (w.t - (W.nt ?? -999) > 480) { W.nt = w.t; W.nn = 0; } if (S.army >= q && W.nn >= (3 + want * 0.05) * (0.5 + V.skill) * (danger ? 2 : 1)) return; // auch volle Truhen stampfen kein Heer aus dem Boden: Wer einen Angriff abwehrt, bekommt Zeit zum Nachstoßen
  if (V.skill > 0.4) furlough(S, levy && S.army < want * 0.8 && rich > 2500);
  let guards = 0, bows = 0; for (const u of S.home) if (!HELP.has(u.u)) { guards++; if (rng(u)) bows++; } const thin = bows < q * 0.7, mix = thin ? Object.fromEntries(ent(L.army.guard).filter(([t]) => UNITS[t].rng)) : guards < q ? L.army.guard : S.army < q + 7 && w.t < W.next - 3500 ? L.army.harass : L.army.assault, have = guards < q || thin ? home : cnt, list = werbung(S, mix, have, levy, sold, t => canHire(S, t) && few(S, t, cnt[t] || 0));
  if (levy && !danger && guards >= q && !thin && kannReiten(S, floor)) { list.unshift('knight'); k = 1; }
  for (const t of list) { const m = hire(S, t, t === 'banner' || t === 'medic' ? 1 : young && !UNITS[t].merc ? 1 : k, floor); if (m) { W.nn += m; if (!UNITS[t].merc) W.lv = w.t + frist; return; } if ((V.skill > 0.7 || spart) && worth(t) > 60 && p.gold > 90 && p.idle > 0 && !danger && rich < 400) break; } // geübte Burgherren sparen für die gute Rüstung
  if (danger || (!spart && (W.poor = (W.poor || 0) + 1) > 14)) { W.poor = 0; if (levy) for (const t of notnagel(S, danger)) if (hire(S, t, young ? 1 : k, danger ? 0 : 20)) { W.lv = w.t + frist; return; } }
}

// Volle Truhen, aber niemand steht am Burgfeuer: Betriebe, die ohnehin stocken oder nur noch für den Markt arbeiten, geben ihre Leute frei. Später öffnen sie wieder
const MARKT = new Set(['cabbage', 'orchard', 'dairy', 'piggery', 'fisher', 'bakery', 'hunter', 'bees', 'sheep', 'weaver', 'chandler']);
function furlough(S, not) {
  const { w, p, B } = S, W = B.w, A = (W.ruht ||= {}); for (const id in A) if (A[id] < w.t && (p.idle > 1 || !not)) { delete A[id]; if (w.bld(+id)?.pl === p.id) { S.cmd({ t: 'power', id: +id, on: 1 }); return; } }
  if (!not || p.idle || W.off > w.t || Object.keys(A).length > 7) return; W.off = w.t + 80; const satt = S.food > S.N * 1.6, G = p.goods; let b = null, bs = 0; for (const q of S.own) { if (q.prog < 1 || q.on === 0 || !q.ws?.length) continue; const s = (/^need|nogame/.test(q.why || '') ? 6 : 0) + (satt && MARKT.has(q.t) ? 4 : 0) + ((q.t === 'woodcutter' && G.wood > 150) || ((q.t === 'quarry' || q.t === 'oxpost') && G.stone > 90) ? 5 : 0) + q.ws.length * 0.3; if (s > 3 && s > bs) { bs = s; b = q; } }
  if (b && S.cmd({ t: 'power', id: b.id, on: 0 }).ok) A[b.id] = w.t + 3600;
}

// ---------- Trupps: Weiler, Räuberlager, Störangriffe ----------
const alive = (w, ids) => ids.map(id => w.unit(id)).filter(u => u && u.hp > 0 && !u.rm);
function pickGroup(S, n, mix) { const { B } = S, L = S.home.filter(u => !u.crew && !HELP.has(u.u) && !(u.id in B.w.post) && !UNITS[u.u].hero); if (L.length < n) return null; L.sort((a, b) => (mix[b.u] || 0) - (mix[a.u] || 0) || a.id - b.id); return L.slice(0, n); }
export function outpost(S, q, x, z, max) {
  if (max == null) return raidTarget(S, q, x, z);
  // Local attacks by the main siege force keep their existing target selection.
  const { w } = S, nah = S.tr.raid > 0.9 ? 12 : S.tr.raid > 0.45 ? 17 : 24; let b = null, bs = max; for (const c of w.blds) { if (c.pl !== q.id || c.att || c.t === 'keep' || BLD[c.t].cat === 'castle' || c.burn > 0.4 || hyp(c.cx, c.cz, q.sx, q.sz) < nah || w.nav.inner(w.idx(c.cx, c.cz))) continue; let s = hyp(c.cx, c.cz, x, z) - hyp(c.cx, c.cz, q.sx, q.sz) * 0.5; for (const u of w.near(c.cx, c.cz, 11)) if (u.mil && u.pl === q.id) s += 5; if (s < bs) { bs = s; b = c; } } return b;
}
// Wer steht bei einem Verbündeten vor der Tür?
const guests = (w, q, p) => { const L = []; for (const u of w.units) if (u.mil && u.hp > 0 && !u.rm && u.pl >= -2 && w.foe(u.pl, p.id) && !u.under && u.u !== 'wolf' && hyp(u.x, u.z, q.sx, q.sz) < 40) L.push(u); return L; };
function raids(S) {
  const { w, p, B, L, V, tr } = S, W = B.w; for (const r of W.r) { stepRaid(S, r); if (!r.ids.length && r.st !== 'heim') bust(S, r); } W.r = W.r.filter(r => r.ids.length); let own = 0; for (const id of w.sites) if (w.bld(id)?.pl === p.id) own++; B.sites = own;
  if (W.r.filter(r => !r.cutOff).length > (V.skill > 0.8 ? 1 : 0) || W.z.some(z => z.st === 'sammeln') || B.alarm > w.t || w.t < W.rt || w.t < V.raid * 0.6) return;
  W.rt = w.t + 200;
  const guards = S.home.filter(u => !u.crew && !HELP.has(u.u) && !UNITS[u.u].hero);
  const reserve = Math.max(2, quota(S));
  if (guards.length < reserve + 3) return;
  const free = guards.filter(u => !(u.id in W.post)).length;
  const pool = pickGroup(S, free, L.army.harass);
  const attack = () => {
    if (W.next && w.t > W.next && S.army > target(S) * 0.7) return null;
    const q = pickFoe(S);
    return q && outpost(S, q, p.sx, p.sz);
  };
  const plan = chooseRaid(S, litauen(S) ? pool.filter(fuss) : pool, guards.length - reserve, attack, guests);
  if (!plan) return;
  const { go, us } = plan;
  if (!order(S, us, 'amove', { x: go.x, z: go.z })) return;
  W.r.push({ ...go, n: us.length, st: 'hin', t: w.t, ids: us.map(u => u.id), v: value(us), c: 0 });
  W.rt = w.t + Math.round(1500 - tr.raid * 700);
  // A siege can start on this very tick. These troops have already left.
  S.home = S.home.filter(u => !us.includes(u));
}
// Ein Trupp ist aufgerieben: den Ort eine Weile meiden, beim nächsten Mal mit mehr Leuten kommen
const bust = (S, r) => { const W = S.B.w; (W.shy ||= {})[r.b] = S.w.t + 5000; W.more = Math.min(12, (W.more || 0) + 4); };
export function stepRaid(S, r) {
  const { w, p, B, tr } = S, W = B.w, us = alive(w, r.ids), dt = w.t - r.t;
  r.ids = us.map(u => u.id);
  if (!us.length) return;
  if (r.st === 'heim') {
    const [x, z] = yard(S), away = us.filter(u => hyp(u.x, u.z, x, z) >= 11);
    r.ids = away.map(u => u.id);
    if (away.length && w.t >= (r.retry || 0)) {
      // A detached group still owns its return order, but cannot tie up a sortie indefinitely.
      const returning = away.filter(u => w.nav.reach(nodeOf(w, u), w.idx(x, z), p.id, !u.up));
      r.cutOff = !returning.length;
      order(S, returning.filter(u => !u.o), 'move', { x, z });
      r.retry = w.t + 120;
    }
    return;
  }
  const [x, z] = centre(us), force = value(us), b = w.bld(r.b);
  const home = (failed = false) => {
    if (failed) {
      if (r.k === 'hilfe') (W.shy ||= {})['hilfe' + r.q] = w.t + 2400;
      else if (force < r.v * 0.45) bust(S, r);
      else (W.shy ||= {})[r.b] = w.t + 2400;
    }
    if (W.more && b?.pl === p.id) W.more--;
    r.st = 'heim'; r.t = w.t; r.retry = w.t + 120;
    const [x, z] = yard(S);
    if (!order(S, us, 'move', { x, z })) order(S, us, 'stop');
  };
  if (r.k === 'dorf' && b?.pl >= 0 && w.friend(b.pl, p.id)) return home();
  if (B.alarm > w.t && S.fv > 0.7 * value(S.home) + 60) return home();
  const limit = force * (0.65 + 0.45 * tr.aggro);
  if (force < r.v * (0.7 - 0.3 * tr.aggro) || raidRisk(S, x, z) > limit) return home(true);
  // A rider can meet the guards well outside a small raiding party's centre.
  if (r.k === 'raub' && r.n < SCHLACHT.MIN && us.some(u => u.tg && raidRisk(S, u.x, u.z) > limit)) return home(true);
  const idle = us.filter(u => !u.o && !busyFighting(w, u));
  if (r.k === 'hilfe') {
    const q = w.pl[r.q], foes = q?.alive && w.friend(q.id, p.id) ? guests(w, q, p) : [];
    if (!foes.length) return home();
    if (dt > 3000) return home(true);
    const nearest = foes.sort((a, b) => hyp(a.x, a.z, x, z) - hyp(b.x, b.z, x, z))[0];
    order(S, idle, 'amove', { x: nearest.x, z: nearest.z });
    return;
  }
  if (dt > (r.k === 'dorf' ? 2400 : 2000)) return home(true);
  if (r.k === 'raub' && (!w.pl[r.q]?.alive || !w.foe(r.q, p.id) || b && b.pl !== r.q)) return home();
  if (!b || (r.k === 'raub' && b.burn > 0.35)) {
    const next = r.k === 'raub' && r.c < Math.floor(tr.raid * 3) && raidTarget(S, w.pl[r.q], x, z, 12);
    if (!next || raidRisk(S, next.cx, next.cz) > limit) return home();
    r.c++; r.b = next.id; r.x = next.cx; r.z = next.cz; r.st = 'hin'; r.best = null;
    order(S, us, 'amove', { x: r.x, z: r.z });
    return;
  }
  const distance = hyp(x, z, b.cx, b.cz);
  if (distance < 22 && raidRisk(S, b.cx, b.cz) > limit) return home(true);
  if (!raidReachable(S, us[0].x, us[0].z, b)) return home(true);
  // Allow detours and reset the stall timer on damage or capture progress.
  const cap = b.capBy === p.id ? b.cap : 0;
  if (r.best == null || distance < r.best - 1 || b.hp < r.hp || cap > r.cap) {
    r.best = Math.min(r.best ?? distance, distance);
    r.hp = b.hp; r.cap = cap; r.progress = w.t;
  } else if (w.t - r.progress > 240 + 240 * tr.wait) return home(true);
  const target = { x: b.cx, z: b.cz };
  if (r.k === 'dorf') return order(S, idle.filter(u => hyp(u.x, u.z, b.cx, b.cz) > 4.6), 'amove', target);
  if (!us.some(u => UNITS[u.u].bdmg > 1 || u.u === 'firebug')) return home(true);
  if (distance >= 13 && r.st !== 'tun') return order(S, idle, 'amove', target);
  r.st = 'tun';
  // Switch march orders immediately, before the torch bearers pass their throwing range.
  const ready = us.filter(u => (!u.o || u.o.k === 'amove') && !busyFighting(w, u));
  const attackers = ready.filter(u => UNITS[u.u].bdmg > 1);
  order(S, attackers, 'att', { b: b.id });
  for (const u of ready) if (u.u === 'firebug') order(S, [u], 'ignite', target);
  const archers = idle.filter(u => UNITS[u.u].bdmg <= 1 && u.u !== 'firebug');
  if (archers.length && hyp(...centre(archers), b.cx, b.cz) > 9) order(S, archers, 'amove', target);
}

// ---------- Zielwahl und Burgenkunde ----------
export function pickFoe(S) {
  const { w, p, L } = S, F = w.pl.filter(q => q.alive && w.foe(q.id, p.id) && w.unit(q.lordId)); if (F.length < 2) return F[0] || null; const str = F.map(q => { let s = 60; for (const u of w.units) if (u.pl === q.id && u.mil) s += worth(u.u); return s; }), dist = F.map(q => hyp(q.sx, q.sz, p.sx, p.sz)), rich = F.map(q => q.gold + q.people * 12), n = (a, i) => a[i] / (Math.max(...a) || 1); let b = null, bs = -1e9;
  // Only the worst recent damage per attacker matters. Repairs and time cool the feud.
  const harm = {};
  for (const site of S.own) {
    if (!(site.hitBy >= 0) || site.prog < 1 || site.gone || site.t === 'siegetent') continue;
    const age = (w.t - site.hitT) / (BAL.YEAR / 2);
    const damage = 1 - Math.min(site.hp / site.mhp, site.gate?.mhp ? site.gate.hp / site.gate.mhp : 1);
    if (age < 1 && damage > 0.07) harm[site.hitBy] = Math.max(harm[site.hitBy] || 0, Math.min(1, 2 * damage) * (1 - age));
  }
  F.forEach((q, i) => {
    const law = 0.35 + 0.65 * schuld(L, q), near = 1 - n(dist, i);
    const v = (L.target === 'weak' ? 1.4 - n(str, i) : L.target === 'strong' ? 0.4 + n(str, i) * 0.8 : L.target === 'rich' ? 0.3 + n(rich, i) : L.target === 'law' ? 0.5 + law : 0.7) + near * (L.target === 'near' ? 1.6 : 0.7);
    const retaliation = (harm[q.id] || 0) * S.tr.aggro * 0.3;
    const s = v * (GRUDGE[p.ai.lord]?.[q.lord] || 1) + (S.B.w.last === q.id ? 0.12 : 0) + retaliation;
    if (s > bs) { bs = s; b = q; }
  });
  return b;
}
export function fort(S, q) { // Was erwartet uns dort?
  const { w, p } = S, N = w.N, F = { r: 0, pal: 0, stone: 0, moat: 0, gates: [], mnt: 0, n: 0, def: 0, bows: 0, way: 0 }, R = 46, D = hyp(q.sx, q.sz, p.sx, p.sz); for (let z = Math.max(1, (q.sz - R) | 0); z < Math.min(N - 1, q.sz + R); z++) for (let x = Math.max(1, (q.sx - R) | 0); x < Math.min(N - 1, q.sx + R); x++) { const i = z * N + x, k = w.wk[i]; if (k && w.wown[i] === q.id) { if (k === 1) F.pal++; else F.stone++; const e = hyp(x, z, q.sx, q.sz); if (e > F.r) F.r = e; } else if (w.moat[i] === 2 && w.moatOwn[i] === q.id) F.moat++; }
  for (const b of w.blds) if (b.pl === q.id) { if (b.gate) { F.gates.push(b); F.r = Math.max(F.r, hyp(b.cx, b.cz, q.sx, q.sz)); } if (b.att && BLD[b.t].engine && b.crew?.length) F.mnt++; } F.r = clamp(F.r, 13, 44);
  for (const u of w.units) if (u.mil && u.pl === q.id && u.hp > 0 && erspaeht(w, p.id, u, true)) { if (hyp(u.x, u.z, q.sx, q.sz) < F.r + 16) { F.def += worth(u.u); F.n++; if (rng(u)) F.bows++; } else if (hyp(u.x, u.z, p.sx, p.sz) < D * 0.6) F.way += worth(u.u); else { F.def += worth(u.u) * 0.75; F.n += 0.75; } } return F; // way: was schon zu uns unterwegs ist. Trupps weiter draußen kommen bei Gefahr heim und zählen deshalb mit
}
// Platz für ein Rüstzelt rings um (x, z), am liebsten auf der Seite, die der Burg abgewandt ist. null = Sumpf, Wasser oder Fels
function tentSpot(S, x, z, qx, qz) {
  const { w, p } = S, a0 = Math.atan2(z - qz, x - qx); for (let r = 2; r < 15; r += 3) for (let k = 0; k < 10; k++) { const a = a0 + ((k + 1) >> 1) * (k & 1 ? 0.62 : -0.62), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (w.inside(X, Z, 4) && !w.canBuild(p.id, 'siegetent', Math.round(X) - 1, Math.round(Z) - 1, 0, { free: true })) return [X, Z]; } return null;
}
function campSpot(S, q, F, side) { // Lagerplatz außer Schussweite; Seite nach Weg und Mauerstärke, eine gescheiterte Seite wird gemieden
  const nachbar = litauen(S) && S.B.w.z.find(a => a.tg === q.id && a.st !== 'heim' && a.ids.length && a.camp && a.side >= 0 && a.side !== side);
  const { w, p, V } = S, y = muster(S), from = w.idx(y[0], y[1]), D = F.r + (F.mnt && V.skill > 0.5 ? 31 : 22), um = V.skill > 0.5 ? umriss(w, q.id) : [], weit = sicher(w, q.id), hof = hofseite(S, q, F, from); let b = null, bs = -1e9; for (let k = 0; k < 24; k++) {
    const a = k / 24 * 6.28319; let e = D; while (e < D + 16 && um.some(u => hyp(u[0], u[1], q.sx + Math.cos(a) * e, q.sz + Math.sin(a) * e) < weit)) e += 2; /* außer Bogenweite von jeder Mauer, nicht nur vom Tor */ const x = q.sx + Math.cos(a) * e, z = q.sz + Math.sin(a) * e; if (!w.inside(x, z, 5)) continue; const n = w.nav.nearest(x, z, p.id, from, 5); if (n < 0) continue; const X = n % w.N + 0.5, Z = ((n / w.N) | 0) + 0.5; let s = -hyp(X, Z, y[0], y[1]) * 0.55; for (const o of w.pl) if (o.alive && o.id !== q.id && w.foe(o.id, p.id) && hyp(o.sx, o.sz, X, Z) < 40) s -= 60; if (!tentSpot(S, X, Z, q.sx, q.sz)) s -= 50; if (w.map.ter[n % w.nav.S] === TER.SHALLOW) s -= 14; // trockene Füße
    // Zwei Fußkolonnen bevorzugen verschiedene Seiten, wenn der andere Weg ähnlich gut ist.
    if (nachbar) { const d = Math.abs(k - nachbar.side); s -= Math.max(0, 2 - Math.min(d, 24 - d)) * 6; }
    if (side >= 0) { const e = Math.min(Math.abs(k - side), 24 - Math.abs(k - side)); s += e < 5 ? -30 + e * 6 : 0; } if (V.skill > 0.5) { let h = 0; for (let j = 6; j < F.r + 3; j++) { const i = w.idx(q.sx + Math.cos(a) * j, q.sz + Math.sin(a) * j); if (w.wk[i]) h += w.whp[i] / 60; const c = w.occ[i] && w.bld(w.occ[i]); if (c && BLD[c.t].tower) h += 5; if (w.moat[i] === 2) h += 4; } s -= h * V.skill; } if (hof) s += hof(n, X, Z); s += w.rng.next() * 8; if (s > bs) { bs = s; b = [X, Z, k]; }
  } return b;
}
// Mittel gegen diese Burg, liebstes zuerst. Jedes nennt sein Gerät und seine Fachleute
const TOOL = {
  tor: (S, F) => F.gates.length && !(F.moat > 12 && S.V.skill > 0.5) && { e: ['ram', ...(S.V.skill > 0.8 ? ['ram'] : [])] }, leiter: (S, F) => F.stone > 10 && (F.moat < 20 || S.V.skill > 0.5) && { ladder: 4 + Math.round(S.V.skill * 6) }, ebenhoch: (S, F) => F.stone > 14 && F.moat < 20 && { e: S.V.skill > 0.8 ? ['belfry', 'belfry'] : ['belfry'] },
  mange: S => ({ e: ['catapult', 'catapult', ...(S.V.skill > 0.8 ? ['catapult'] : [])] }), blide: S => ({ e: S.V.skill > 0.8 ? ['trebuchet', 'trebuchet'] : ['trebuchet'] }), stollen: (S, F) => F.stone > 10 && F.moat < 12 && { sapper: 2 + Math.round(S.V.skill * 2) }, klettern: (S, F) => F.stone > 10 && { climber: 5 + Math.round(S.V.skill * 3) }, sturm: () => ({}), brand: () => ({}),
};
function plan(S, F, q) {
  const { L, V } = S, bereit = m => {
    const t = TOOL[m](S, F);
    return t && (!t.e || canHire(S, 'engineer')) && (!t.ladder || canHire(S, 'ladder')) && (!t.sapper || canHire(S, 'sapper')) && (!t.climber || canHire(S, 'climber'));
  };
  const ok = L.siege.filter(bereit);
  // Gegen Palisaden reicht oft der Sturm, gegen Stein fängt niemand mit bloßen Händen an.
  if (F.stone < 12 && ok.includes('sturm')) ok.unshift(...ok.splice(ok.indexOf('sturm'), 1));
  else if (V.skill > 0.4 && ok[0] === 'sturm') ok.shift();
  if (!ok.includes('sturm')) ok.push('sturm');
  return ordensgeraet(S, F, ok, bereit, kit, q);
}
const crewOf = e => e.reduce((a, t) => a + UNITS[t].crew, 0);
function kit(S, A, F) { // Gerät und Fachleute für das aktuelle Mittel; Meister der Belagerung nutzen zwei zugleich
  const two = S.V.skill > 0.8 && S.tr.siege > 0.6 ? A.M.slice(A.m, A.m + 2) : [A.M[A.m]], e = [], need = {}; for (const m of two) { const t = TOOL[m](S, F) || {}; e.push(...(t.e || [])); for (const k of ['ladder', 'sapper', 'climber']) if (t[k]) need[k] = t[k]; } if (S.V.skill > 0.8 && S.L.xbow) e.push('mantlet', 'mantlet'); if (!need.ladder && S.V.skill > 0.5 && F.stone > 10 && canHire(S, 'ladder')) need.ladder = 3 + Math.round(S.V.skill * 2); /* Leitern kosten fast nichts: ein paar kommen immer mit, damit der Sturm nicht mit bloßen Händen endet */ if (e.length) need.engineer = crewOf(e); else if (S.V.skill > 0.5) { const t = TOOL[A.M[A.m + 1]]?.(S, F); if (t?.e) need.engineer = crewOf(t.e.slice(0, 2)); } A.e = e; A.need = need; // Rüstmeister kommen auch mit, wenn es zuerst ohne Gerät versucht wird
}

// ---------- Belagerung ----------
function campaign(S) { // W.next, der erste Termin: Mit Schonzeit rüstet er schon währenddessen und kommt bald danach, ohne sie lässt er sich mehr Zeit
  const { w, p, B, L, V, tr } = S, W = B.w; if (!W.next) { const r = reif(S), los = calm(S) ? w.opt.peace + 700 + w.rng.int(900) : 0; W.next = Math.round(los ? Math.max(r * 0.6, los) : r) + w.rng.int(700); } for (const z of W.z) if ((B.n + z.k) % 2 === 0) step(S, z); W.z = W.z.filter(z => z.ids.length || z.st === 'sammeln');
  if (B.alarm > w.t) W.fm = Math.max(W.fm || 0, S.fv); else if (W.fm) { if (W.fm > 900 && W.fm > value(S.home) * 0.4) W.abw = w.t; W.fm = 0; } const nach = V.skill > 0.5 && W.abw > 0 && w.t - W.abw < 900; // eben eine Belagerung abgeschüttelt: der andere ist jetzt schwach
  if (W.z.length || (B.alarm > w.t && S.fv > 120) || calm(S) || (!nach && (w.t < W.next - 5200 || (w.t < W.next && B.n % 40)))) return; const early = w.t < W.next && !nach; if (rastet(S)) return; // die Geduldige wartet auf den Schnee, der Landvogt auf den Ersten
  const q = pickFoe(S); if (!q) return; const voll = S.army < top(S) * 0.88 ? 0 : mensch(S) ? 0.6 : 0.85, G = quota(S) * (V.skill > 0.8 || (voll && V.skill > 0.5) ? 0.6 : 1), free = feldbereit(S, S.home.filter(u => !u.crew && !HELP.has(u.u)), G), n = Math.round(free.length - Math.min(G, free.length * 0.5)), T = target(S), F = fort(S, q), mine = schaetzt(S, value(free) * (n / Math.max(1, free.length)), n, F), late = w.t - W.next, satt = p.gold > 8000 && n > T * 0.8, min = Math.max(5, 9 * V.army); W.ref = F.def; if (n < min || F.way > mine * 0.4) return;
  if (early) { if (V.skill < 0.7 || w.t < V.siege * 0.8 || mine < (F.def + F.mnt * 60) * (2.4 - tr.aggro * 0.5)) return; } // Gelegenheit: der Nachbar steht gerade fast ohne Heer da
  else if (nach) { if (mine < (F.def + F.way) * 1.15) return; }
  else if (n < T * (late < 2600 ? 0.9 : 0.55) || (V.skill > 0.5 && mine < F.def * Math.max(voll || (satt ? 0.9 : 1), latte(S) - late / (voll ? 5000 : satt ? 9000 : 30000)) * drang(S, late, mensch(S)))) return; // erst mit Übermacht, mit der Zeit etwas mutiger, mit vollen Truhen schneller. Mehr Leute als erlaubt kommen durch Warten nicht: dann muss es so gehen
  // wer mitzieht, soll zu ihm passen: auszug() in ai-wesen.js
  const go = aufgebot(S, free, n), M = plan(S, F, q), A = { k: ++W.n, tg: q.id, st: 'sammeln', t: w.t, t0: w.t, ids: go.map(u => u.id), M, m: 0, sw: 0, camp: null, v0: value(go), need: {}, e: [], pr: 0, pt: w.t, all: 0, two: 0, mut: V.skill > 0.5 && voll || 1 }; for (const u of go) delete W.post[u.id];
  if (W.last === q.id && W.side >= 0) A.retry = 1;
  // Die Brüder ziehen getrennt, solange es reicht oder der Streit überwiegt. Wird es eng, gehen erfahrene zähneknirschend zusammen
  for (const u of S.home) if ((u.u === 'medic' || u.u === 'banner') && !u.crew) A.ids.push(u.id); kit(S, A, F); schirm(S, A); W.last = q.id; W.k++; W.z.push(A); if (L.two && (!litauen(S) || go.every(fuss)) && go.length > 11 && (V.skill < 0.5 || mine > F.def * 1.6 || w.rng.chance(V.skill > 0.8 ? 0.3 : 0.65))) { const h = A.ids.filter((_, i) => i % 2); A.ids = A.ids.filter((_, i) => i % 2 === 0); const C = { ...A, k: ++W.n, ids: h, two: 1, wait: Math.round((420 + w.rng.int(500)) * (1.3 - V.skill)), need: {}, e: [], M: M.length > 2 ? [...M.slice(1, -1), M[0], 'sturm'] : ['sturm'], v0: 0 }; kit(S, C, F); C.v0 = value(alive(w, C.ids)); A.v0 = value(alive(w, A.ids)); W.z.push(C); }
}
// Der andere steht vor unserem Tor, seins ist unbewacht: Kühne kehren nicht um, sondern sind schneller fertig. In langen Kriegen werden alle kühn
function dare(S, A, q, v) { const { w, tr } = S; if (w.t > (A.kt || 0)) { A.kt = w.t + 150; A.kn = 0; if (S.V.skill > 0.5 && (tr.aggro > 0.6 || w.t > 2.5 * BAL.YEAR)) A.kn = +(v > (fort(S, q).def + 300) * 2.2); } return A.kn; }
// Einem Menschen hinter der Mauer sagen, was da kommt und warum sie gehen: Wer zusieht, soll jede Entscheidung verstehen
const VORHABEN = { tor: () => ['Der Widder rollt auf das Tor zu.', 'tor'], mange: o => [`Die Mangen nehmen die ${o} aufs Korn.`, 'catapult'], blide: o => [`Die Blide schießt sich auf die ${o} ein.`, 'trebuchet'], ebenhoch: o => [`Ein Ebenhoch rollt auf die ${o} zu.`, 'belfry'], stollen: o => [`Unter der ${o} klopft es. Da gräbt jemand.`, 'sapper'], klettern: () => ['Sie verteilen Wurfhaken. An Stein halten die, an Holz nicht.', 'climber'] };
const GRUND = { verlust: 'Zu viele liegen vor der Mauer.', mittel: 'Es ist nichts mehr da, was die Burg öffnen könnte.', hilfe: 'Daheim steht jetzt selbst ein Heer vor dem Tor.', zeit: 'Die Geduld ist aufgebraucht, die Suppe auch.' };
function ansagen(S, A, q, hi) { const { w } = S, m = A.M[A.m]; if (!human(q) || A.an === m || !VORHABEN[m]) return; A.an = m; const [x, z] = hi >= 0 ? at(w, hi) : [q.sx, q.sz], [txt, bild] = VORHABEN[m](ortsname(w, q.id, x, z)); w.emit('msg', { pl: q.id, id: 'vorhaben' + A.k + m, lvl: 2, x: x + 0.5, z: z + 0.5, bild, txt }); }
const go = (S, A, st) => { A.st = st; A.t = S.w.t; A.pt = S.w.t; A.i = 0; };
function step(S, A) {
  const { w, p, B, L, V } = S, W = B.w, q = w.pl[A.tg], us = alive(w, A.ids), dt = S.w.t - A.t; A.ids = us.map(u => u.id); A.i = (A.i || 0) + 1; if (!us.length) { if (A.st !== 'sammeln' || dt > 1500) over(S, A); return; }
  const F = us.filter(u => !HELP.has(u.u)), v = value(F), lord = q && w.unit(q.lordId), E = S.eng.filter(e => A.camp && hyp(e.x, e.z, A.camp[0], A.camp[1]) < 48), away = A.st !== 'sammeln' && A.st !== 'heim';
  if (!q?.alive || !lord) { if (A.st !== 'heim') { retreat(S, A, us, E, 'sieg'); } else heim(S, A, us, dt); return; }
  if (away && v < A.v0 * L.keep && !(A.st === 'drin' && lord.hp < lord.mhp * 0.45) && !(V.skill > 0.5 && (A.st === 'los' || A.st === 'drin') && v > A.v0 * L.keep * 0.55 && v > fort(S, q).def * 1.1)) return retreat(S, A, us, E, 'verlust'); /* mitten im Sturm und noch in der Übermacht kehrt niemand um, der es gelernt hat */ if ((A.st === 'marsch' || A.st === 'lager') && B.alarm > w.t && S.fv > 1.4 * value(S.home) + 150 && !dare(S, A, q, v)) return retreat(S, A, us, E, 'hilfe'); if (away && w.t - A.t0 > 9000 + S.tr.wait * 6000) return retreat(S, A, us, E, 'zeit');
  if (A.st === 'sammeln') return gather(S, A, us, q, dt); if (A.st === 'heim') return heim(S, A, us, dt); if (A.st === 'marsch') return march(S, A, us, F, dt, q); reinforce(S, A);
  const ln = nodeOf(w, lord), open = !!F.length && F.some((u, i) => i % 4 === 0 && w.nav.reach(nodeOf(w, u), ln, p.id)); S.dienst = 1; if (A.st === 'lager') camp(S, A, us, F, E, q, lord, dt, open); else if (A.st === 'stell') line(S, A, us, F, E, q, lord, dt, ln); else assault(S, A, us, F, E, q, lord, dt, open, ln, v); S.dienst = 0;
}
function over(S, A) { const W = S.B.w; A.ids = []; A.st = 'aus'; if (!W.z.some(z => z !== A && z.ids.length && z.st !== 'aus')) W.next = S.w.t + Math.round(S.V.gap * (0.6 + S.tr.wait * 0.5) * (A.won ? 0.4 : S.p.gold > 8000 && S.V.skill > 0.5 ? 0.6 : 1)); }
function gather(S, A, us, q, dt) {
  const { w, p, B, V } = S, W = B.w, m = muster(S); if (W.join === A.k) { for (const u of S.home) if ((u.u in A.need) && !u.crew && !u.o?.id) A.ids.push(u.id); W.join = 0; } if (A.wait > 0) { if (dt < A.wait) return; }
  const far = us.filter(u => hyp(u.x, u.z, m[0], m[1]) > 9), idle = far.filter(u => !u.o); if (A.i === 1 || (idle.length && A.i % 4 === 0)) order(S, A.i === 1 ? us : idle, 'move', { x: m[0], z: m[1] }); const cnt = {}; for (const u of us) cnt[u.u] = (cnt[u.u] || 0) + 1; const lack = ent(A.need).some(([t, n]) => (cnt[t] || 0) < n);
  if ((lack && dt < 1500) || (far.length > us.length * 0.2 && dt < 1900) || dt < 60) return; const F = fort(S, q), c = campSpot(S, q, F, W.side); if (!c) { over(S, A); return; }
  // Ein Weg über den Wehrgang genügt nur dem Fußvolk.
  if (litauen(S)) {
    const ross = us.filter(u => !fuss(u));
    if (ross.length && (ross.length < SCHLACHT.MIN || ross.some(u => !w.nav.reach(nodeOf(w, u), w.idx(c[0], c[1]), p.id, true)))) {
      us = us.filter(fuss); A.ids = A.ids.filter(id => w.unit(id)?.u !== 'knight');
    }
  }
  A.camp = [c[0], c[1]]; A.side = c[2]; A.R = F.r; A.v0 = value(us.filter(u => !HELP.has(u.u))); if (human(q) && !A.two) say(S, 'attack', 600, { x: c[0], z: c[1] }); if (human(q)) w.msg(q.id, 'ansage', 2, c[0], c[1], [p.lord, W.k]); go(S, A, 'marsch'); order(S, us, 'amove', { x: c[0], z: c[1], form: 1 });
}
function march(S, A, us, F, dt, q) {
  const { w } = S, [x, z] = A.camp, near = us.filter(u => hyp(u.x, u.z, x, z) < 13).length, [cx, cz] = centre(us); if (near > us.length * 0.75 || (dt > 3200 && near > 4)) { go(S, A, 'lager'); return; } if (dt > 4200) return retreat(S, A, us, [], 'weg');
  ausscheren(S, A, us);
  if (A.i % 5 === 0) { const lost = us.filter(u => !u.o && hyp(u.x, u.z, x, z) > 11 && !busyFighting(w, u)); order(S, lost, 'amove', { x, z }); }
}
function camp(S, A, us, F, E, q, lord, dt, open) { // Zelte aufschlagen, Nahkämpfer als Schirm davor
  const { w, p, V } = S, [x, z] = A.camp, dx = q.sx - x, dz = q.sz - z, l = hyp(dx, dz, 0, 0) || 1, ux = dx / l, uz = dz / l; if (open && !A.e.length) { A.hole = -1; go(S, A, 'stell'); return; } const tents = S.own.filter(b => b.t === 'siegetent' && hyp(b.cx, b.cz, x, z) < 22);
  if (A.i === 1) { let vx = x + ux * 5, vz = z + uz * 5, hx = x - ux, hz = z - uz; if (V.skill > 0.5) { const K = kundschaft(w, q.id), from = w.nav.nearest(x, z, p.id, -1, 10); K.um = umriss(w, q.id); const s = warteplatz(w, p.id, K, from, q.sx, q.sz, -ux, -uz, l - 2, l + 16); if (s) { [vx, vz] = s; hx = vx - ux * 4; hz = vz - uz * 4; } haltung(w, p.id, F.filter(rng), 'hold'); } /* wer nichts zu tun hat, wartet außer Schussweite */ order(S, F.filter(melee), 'move', { x: vx, z: vz, dir: Math.atan2(ux, uz) }); order(S, us.filter(u => !melee(u)), 'move', { x: hx, z: hz, dir: Math.atan2(ux, uz) }); A.put = A.e.slice(); if (human(q)) say(S, 'siege', 2400); return; }
  cover(S, A, F.filter(melee), E); if (A.put?.length && dt > 1600) A.put = []; if (A.put?.length) { if (dt <= 40) return; const e = A.put[0], c = UNITS[e], hands = us.filter(u => u.u === 'engineer' && !u.crew && !u.o?.id); if (hands.length >= c.crew && !S.afford({ gold: c.gold, wood: c.wood }, 0)) { let done = 0; for (let k = 0; k < 14 && !done; k++) { const s = ((k + A.put.length) % 7 - 3) * 4.5, b = -2 - ((k / 7) | 0) * 4, X = x + uz * s + ux * b, Z = z - ux * s + uz * b; if (w.inside(X, Z, 4) && S.cmd({ t: 'engine', ids: hands.slice(0, c.crew).map(u => u.id), e, x: X, z: Z }).ok) done = 1; } if (!done) { const f = tentSpot(S, x, z, q.sx, q.sz); if (f && S.cmd({ t: 'engine', ids: hands.slice(0, c.crew).map(u => u.id), e, x: f[0], z: f[1] }).ok) done = 1; } if (done || (A.miss = (A.miss || 0) + 1) > 5) { A.put.shift(); A.miss = 0; } } else if (hands.length < c.crew && !tents.length && dt > 200) A.put.shift(); return; }
  if (tents.length && dt < 1300) return; go(S, A, A.e.length + (A.need.ladder || 0) + (A.need.sapper || 0) + (A.need.climber || 0) ? 'oeffnen' : 'los');
}
function reinforce(S, A) { const { w, B } = S; if (A.i % 10 || B.alarm > w.t || A.two) return; const L = S.home.filter(u => !u.crew && !HELP.has(u.u) && !(u.id in B.w.post) && !u.o && (fuss(u) || !litauen(S))), n = L.length - Math.max(0, quota(S) - Object.keys(B.w.post).length); if (n < 6) return; const G = L.slice(0, n); for (const u of G) A.ids.push(u.id); A.v0 = Math.max(A.v0, value(alive(w, A.ids).filter(u => !HELP.has(u.u)))); order(S, G, 'amove', { x: A.camp[0], z: A.camp[1], form: 1 }); }
// ---------- Vor der Mauer ----------
const rahmen = (S, A, q, lord, ln) => ({ von: S.p.id, gegen: q.id, from: S.w.nav.nearest(A.camp[0], A.camp[1], S.p.id, -1, 10), lord: ln, ziel: [lord.x, lord.z], kennt: S.V.skill, um: A.P?.um });
// Das Heer ordnen: jeder Vierte bleibt als Rückhalt, die Flinken gehen mit den Leitern an die ruhigste Stelle. A.P = { hf: [Leiterhaufen], rk: [Rückhalt], nk: nachgerückt }
function ordnen(S, A, us, mel, bow, E, q, lord, ln) {
  if (A.P) return A.P;
  const { w, V } = S, P = A.P = { hf: [], rk: [], nk: 0, um: umriss(w, q.id) };
  if (V.skill < 0.4) return P;
  const ranked = mel.slice().sort((a, b) => kampf(b) - kampf(a) || a.id - b.id);
  const reserve = ranked.length > 11 ? ranked.filter((_, k) => k % 4 === 1) : [];
  P.rk = reserve.map(u => u.id);
  // Camp positioning is still in progress when the commander first draws up the assault.
  const carriers = us.filter(u => u.u === 'ladder' && (!u.o || (A.st === 'oeffnen' && u.o.k === 'move')));
  if (carriers.length < 2) return P;
  const X = rahmen(S, A, q, lord, ln);
  if (X.from < 0) return P;
  const K = kundschaft(w, q.id, S.p.id);
  K.um = P.um;
  P.schwach = summe(ranked) > summe(K.M.map(q => q.u)) * 1.2 ? 0 : 1;
  const engines = E.some(e => e.u !== 'mantlet' && !e.dock);
  const ring = kranz(w, S.p.id, q.id, X.from);
  // On a repeat ladder assault, scout the far side for a dry approach before committing to a crossing.
  const main = !engines && A.M[A.m] === 'leiter';
  const flank = main && A.retry && V.skill > 0.5 && ring.some(c => c.g) && ring.some(c => !c.g);
  const arc = flank ? Math.PI : E.some(e => e.u === 'ram') ? 1.2 : 1 + V.skill;
  const fast = (a, b) => UNITS[b.u].spd - UNITS[a.u].spd || a.id - b.id;
  const infantry = ranked.filter(u => !reserve.includes(u)).sort(fast), archers = bow.slice().sort(fast);
  const approach = { x: A.camp[0], z: A.camp[1], weit: arc };
  let h = leiterhaufen(w, X, K, ring, infantry, archers, carriers, approach);
  // A single dry lane is worth trying if the escort can climb and reach the lord.
  // Leave spare carriers beyond the first replacement in camp.
  if (flank && h?.g && infantry.some(u => !UNITS[u.u].mount && !u.up) && archers.length) {
    const dry = ring.filter(c => !c.g && w.nav.reach(c.i + w.nav.S, ln, X.von));
    const lane = dry.length && leiterhaufen(w, X, K, dry, infantry, archers, carriers.slice(0, 1), approach);
    if (lane && !vollerLeute(K, lane)) {
      lane.lad.push(carriers[1].id);
      lane.singleFile = 1;
      h = lane;
    }
  }
  if (!h) return P;
  // Keep the escort together at crossings and bottlenecks unless another assault needs support.
  if ((!h.g && !h.singleFile) || !main) {
    h.ids.length = Math.ceil(h.ids.length * (engines ? 0.55 : 0.8));
    h.bow.length = Math.ceil(h.bow.length * 0.5);
  }
  P.hf.push(h);
  if (human(q)) w.emit('msg', { pl: q.id, id: 'haufen' + A.k, lvl: 2, x: h.x + 0.5, z: h.z + 0.5, bild: 'leiter', txt: `Ein Haufen mit Leitern löst sich und zieht zur ${ortsname(w, q.id, h.x, h.z)}.` });
  return P;
}
const THROW = new Set(['catapult', 'trebuchet', 'firebolt']), MINE = new Set(['ladder', 'sapper', 'climber']);
// Punkt auf der Linie von der Lücke zum Lager, r Kacheln vor der Mauer, samt Blickrichtung
const spot = (S, A, q, r) => { const [cx, cz] = A.camp, [hx, hz] = A.hole >= 0 ? at(S.w, A.hole) : [q.sx, q.sz], l = hyp(cx, cz, hx, hz) || 1, k = Math.min(l, A.hole >= 0 ? r : r + A.R) / l; return [hx + (cx - hx) * k, hz + (cz - hz) * k, Math.atan2(hx - cx, hz - cz)]; };
// Ausfälle abwehren: wer Gerät oder Zelte anrührt, bekommt es mit der Reserve zu tun
function cover(S, A, mel, E) {
  const { w, p } = S; if (A.cv > w.t) return true; let f = null; for (const [x, z, r] of [...E.map(e => [e.x, e.z, 8]), [...A.camp, 12]]) { for (const u of w.near(x, z, r)) if (u.mil && u.hp > 0 && !u.up && !u.crew && !u.under && w.foe(u.pl, p.id)) { f = u; break; } if (f) break; }
  if (!f) return false; A.cv = w.t + 40; order(S, mel.filter(u => !busyFighting(w, u)), 'amove', { x: f.x, z: f.z }); return true;
}
// Bruchwache: die nächsten Nahkämpfer besetzen die offene Lücke, aber nur, wenn dort kaum noch jemand hinschießt. Im Kreuzfeuer auf einen zweiten Ring zu warten kostete einmal achtzig Mann, eine Notschanze kostet einen Stein. Rückgabe: alle übrigen
function watch(S, A, mel, v) {
  const { w } = S; if (!(A.gap >= 0) || S.V.skill < 0.5) { A.gw = 0; return mel; } const [x, z] = at(w, A.gap); if (feuer(kundschaft(w, A.tg), x + 0.5, z + 0.5) > 5) { if (A.gw) { A.gw = 0; const [cx, cz] = A.camp; order(S, mel.filter(u => hyp(u.x, u.z, x, z) < 9), 'move', { x: cx, z: cz }); } return mel; } const n = clamp(Math.round(mel.length * 0.35), 6, 18), L = mel.slice().sort((a, b) => hyp(a.x, a.z, x, z) - hyp(b.x, b.z, x, z)).slice(0, n); if (L.length < 6 || v < 260) return mel; order(S, L.filter(u => hyp(u.x, u.z, x, z) > 4 && !busyFighting(w, u) && !(u.o?.k === 'amove' && A.gw)), 'amove', { x: x + 0.5, z: z + 0.5 }); A.gw = 1; const T = new Set(L); return mel.filter(u => !T.has(u));
}
// Warten, während das Loch entsteht: Nahkämpfer dort, wo nichts von der Mauer hinreicht, aber nah genug am Gerät, um einen Ausfall abzufangen. Schützen dahinter: Vor dem Sturm haben sie gegen gedeckte Bögen nichts zu gewinnen
function hold(S, A, us, mel, bow, E, q) {
  const { w, p } = S, [hx, hz] = A.hole >= 0 ? at(w, A.hole) : [q.sx, q.sz], [cx, cz] = A.camp, l = hyp(cx, cz, hx, hz) || 1, dx = (cx - hx) / l, dz = (cz - hz) / l, from = w.nav.nearest(cx, cz, p.id, -1, 8), d0 = A.hole >= 0 ? sicher(w, q.id) - 1 : A.R + 21, dir = Math.atan2(-dx, -dz); const K = kundschaft(w, q.id); K.um = A.P?.um; let [x, z] = warteplatz(w, p.id, K, from, hx, hz, dx, dz, d0, d0 + 17) || [cx, cz];
  const wurf = E.filter(e => THROW.has(e.u) && !e.o?.n); if (wurf.length && A.i > 6) { const [ex, ez] = centre(wurf); if (hyp(ex, ez, x, z) > 9) { x = ex + dx * 6; z = ez + dz * 6; } }
  // Fall back out of bow range unless deployed artillery needs an infantry screen.
  if (S.V.skill > 0.5 && !E.some(e => THROW.has(e.u) && e.cw?.length) && feuer({ S: K.S, G: [] }, x, z)) {
    const dist = hyp(cx, cz, q.sx, q.sz) || 1;
    const back = warteplatz(w, p.id, K, from, cx, cz, (cx - q.sx) / dist, (cz - q.sz) / dist, 0, 16);
    if (back && feuer(K, ...back) < feuer(K, x, z)) [x, z] = back;
  }
  const neu = A.i < 3, off = (L, X, Z) => L.filter(u => !busyFighting(w, u) && (neu || !u.o) && hyp(u.x, u.z, X, Z) > 4 + Math.sqrt(L.length)), P = A.P, rk = new Set(P && !P.nk ? P.rk : []), k = hyp(cx, cz, q.sx, q.sz) || 1, m = Math.max(hyp(x, z, q.sx, q.sz) + 5, A.R + 19.5), rx = q.sx + (cx - q.sx) / k * m, rz = q.sz + (cz - q.sz) / k * m; order(S, off(mel.filter(u => rk.has(u.id)), rx, rz), 'move', { x: rx, z: rz, dir }); mel = mel.filter(u => !rk.has(u.id)); haltung(w, p.id, bow, 'hold'); // der Rückhalt steht für sich, dahinter. Schützen halten Stellung, statt jedem Bogen auf der Mauer entgegenzugehen
  order(S, off(mel, x, z), 'move', { x, z, dir, form: 1 });
  // At a recessed gate even the rear rank may be in range of an outlying tower.
  let bx = x + dx * 5, bz = z + dz * 5;
  if (bow.length && S.V.skill > 0.5 && feuer(K, bx, bz)) {
    const back = warteplatz(w, p.id, K, from, bx, bz, dx, dz, 0, hyp(cx, cz, bx, bz) + 16);
    if (back) [bx, bz] = back;
  }
  if (A.schirmgasse) bow = schirm(S, A, { bow, E, K });
  order(S, off(bow, bx, bz), 'move', { x: bx, z: bz, dir });
}
// Vor der Lücke ordnen, außer Reichweite der meisten Bögen; die Schützen decken schon einmal
function line(S, A, us, F, E, q, lord, dt, ln) {
  const { w } = S, P = A.P, weg = new Set(P ? [...(P.nk ? [] : P.rk), ...P.hf.filter(h => h.st !== 'aus').flatMap(h => [...h.ids, ...h.bow])] : []), mel = F.filter(u => melee(u) && !weg.has(u.id)), bow = F.filter(u => rng(u) && !weg.has(u.id)), [x, z, dir] = spot(S, A, q, 18), [bx, bz] = spot(S, A, q, 15.5); haltung(w, S.p.id, bow, 'defend'); if (A.i === 1) { order(S, mel, 'amove', { x, z, dir, form: 1 }); order(S, bow, 'amove', { x: bx, z: bz }); }
  // Cover infantry already inside while the rest of the line is still forming.
  if (A.i > 1 && A.i % 2 === 1 && bow.length && mel.filter(u => hyp(u.x, u.z, q.sx, q.sz) < 13).length > 2) {
    const support = bow.filter(u => !u.o && w.nav.reach(nodeOf(w, u), ln, S.p.id));
    if (support.length) schuetzen(w, rahmen(S, A, q, lord, ln), kundschaft(w, q.id), support, true);
  }
  const hi = A.hole ?? -1; tool(S, A, us, E, q, lord, hi, hi >= 0 && w.occ[hi] ? w.bld(w.occ[hi]) : null, ln); if (mel.filter(u => hyp(u.x, u.z, x, z) > 7).length < mel.length * 0.2 || dt > 340) go(S, A, 'los');
}
// Fortschritt: Verluste des Gegners, Schaden an den Mauern, Eingedrungene. Rückgabe: Takte ohne Fortschritt.
// Beim Beschuss zählt nur ein neuer Tiefststand: Flickt der Verteidiger schneller, als die Mangen brechen, soll das Heer nach drei Wochen umdenken und nicht dreißig Wochen davor lagern
function progress(S, A, us, F, E, q, lord, hi, hb, dt) {
  const { w, p } = S, T = (A.th ||= {}), hit = (k, hp) => { const d = (T[k] ?? hp) - hp; if (d > 0) A.dm = (A.dm || 0) + d; if (d > 0 || A.st !== 'oeffnen' || T[k] === undefined) T[k] = Math.round(hp); }; const fest = b => b ? b.hp + (b.gate?.hp || 0) : 0; if (hi >= 0) hb ? hit('b' + hb.id, fest(hb)) : hit('w' + hi, w.whp[hi]); for (const e of E) if (e.o?.k === 'bld' && e.o.id !== hb?.id) hit('b' + e.o.id, fest(w.bld(e.o.id))); else if (e.o?.k === 'wall' && e.o.i !== hi) hit('w' + e.o.i, w.whp[e.o.i]);
  A.in = F.filter(u => hyp(u.x, u.z, q.sx, q.sz) < 13 || (u.up && w.wown[w.idx(u.x, u.z)] === q.id)).length; const m = p.stats.killed * 10 + p.stats.razed * 9 + A.in * 6 + (A.dm || 0) / 45 + (lord.mhp - lord.hp) / 20 + w.ladders.filter(l => l.pl === p.id).length * 8; if (A.i === 1 || m > A.pr + 5 || (dt < 1800 && us.some(u => u.under))) { A.pr = Math.round(m); A.pt = w.t; } return w.t - A.pt;
}
// Bresche schlagen, stürmen, drinnen den Burgherrn suchen
function assault(S, A, us, F, E, q, lord, dt, open, ln, v) {
  const { w, V } = S, mel = F.filter(melee), bow = F.filter(rng), lead = mel.find(u => !u.up) || mel[0] || F[0], work = A.st === 'oeffnen', [cx, cz] = A.camp; if (!lead) return retreat(S, A, us, E, 'verlust'); const vor = A.P; if (vor && !vor.hf.length && A.i % (work ? 10 : 6) === 5) A.P = null; /* noch kein Platz für die Leitern gefunden: Seither kann der äußere Ring aufgegangen sein */ const P = ordnen(S, A, us, mel, bow, E, q, lord, ln); if (vor && P !== vor && !work) { P.rk = vor.rk; P.nk = vor.nk; } const X = rahmen(S, A, q, lord, ln); X.schwach = P.schwach; X.andere = P.hf.filter(h => h.st !== 'aus'); X.offen = open; X.mittel = E.some(e => e.cw?.length && !e.dock && (THROW.has(e.u) ? e.ammo > 0 : e.u === 'ram' || e.u === 'belfry')); for (const h of P.hf) haufen(w, X, h, !work, !!A.nahe); const inH = new Set(P.hf.filter(h => h.st !== 'aus').flatMap(h => [...h.ids, ...h.bow])), rk = new Set(P.nk ? [] : P.rk), haupt = mel.filter(u => !inH.has(u.id) && !rk.has(u.id)), bo = bow.filter(u => !inH.has(u.id));
  const h = open ? null : breach(w, lead, ln, work ? { gate: E.some(e => e.u === 'ram') ? 3 : 9 } : {}), hi = h && h.i >= 0 ? h.i : A.hole ?? -1; if (hi >= 0) A.hole = hi; const [hx, hz] = hi >= 0 ? at(w, hi) : [lord.x, lord.z], hb = hi >= 0 && w.occ[hi] ? w.bld(w.occ[hi]) : null, idleTicks = progress(S, A, us, F, E, q, lord, hi, hb, dt), inn = A.in;
  // A different force can open the route without damaging our target. Count it once while passable.
  const route = A.st === 'los' && open && X.from >= 0 && w.nav.reach(X.from, ln, S.p.id, true);
  if (route) A.routeAt ??= w.t;
  const stuck = route ? Math.min(idleTicks, w.t - A.routeAt) : idleTicks;
  if (work && hi !== (A.wi ?? -1)) { const j = (A.wi ?? -1) % w.nav.S; if (j >= 0 && !w.wk[j] && !w.occ[j]) A.gap = j; A.wi = hi; } if (A.gap >= 0 && (w.wk[A.gap] || w.occ[A.gap])) A.gap = -1; // die äußere Mauer ist offen: ein Teil der Nahkämpfer hält die Lücke, sonst wird sie wieder geflickt
  if (work && open) { go(S, A, 'stell'); if (human(q)) say(S, 'winning', 3000); return; }
  if (work) {
    if (A.i > 1) ansagen(S, A, q, hi); const tools = tool(S, A, us, E, q, lord, hi, hb, ln), da = mel.filter(u => !inH.has(u.id)); if (!cover(S, A, da, E)) { if (A.i % 3 === 1) hold(S, A, us, watch(S, A, da, v), bo, E, q); if (A.i % 12 === 8) pillage(S, A, da, q); }
    // Davor stehen nur Bretter, eine Palisade oder eine Notschanze in der Lücke: Darauf wartet niemand, der Äxte und Kolben hat. Ein Trupp haut sich durch, die Schützen decken ihn
    if (hi >= 0 && !hb && w.wk[hi] === 1 && V.skill > 0.4 && dt > 100 && A.i % 4 === 2) { const K = kundschaft(w, q.id), axt = u => +(UNITS[u.u].type === 'axe'), T = da.filter(u => !rk.has(u.id) && !busyFighting(w, u)).sort((a, b) => axt(b) - axt(a) || hyp(a.x, a.z, hx, hz) - hyp(b.x, b.z, hx, hz) || a.id - b.id).slice(0, 14); if (T.length > 5 && feuer(K, hx, hz) < T.length && summe(T) * 1.6 > summe(K.M.filter(m => !m.up && hyp(m.x, m.z, hx, hz) < 14).map(m => m.u))) { const l = hyp(cx, cz, hx, hz) || 1, weit = bo.filter(u => hyp(u.x, u.z, hx, hz) > 19.5 && !busyFighting(w, u)); if (!T.some(u => u.o?.k === 'wall') && (A.hz = (A.hz || 0) + 1) > 3) { A.hz = 0; if (v > fort(S, q).def * 1.25) return go(S, A, 'stell'); return change(S, A, us, E, q); } /* dreimal durchgehauen, dreimal wieder zugenagelt: ganz oder gar nicht */ haltung(w, S.p.id, T, 'attack'); order(S, T.filter(u => u.o?.k !== 'wall'), 'att', { w: [hx, hz] }); if (weit.length) inRotten(w, S.p.id, weit, [], hx, hz, (cx - hx) / l, (cz - hz) / l); } }
    // Leiterhaufen steht bereit: Er wartet auf den Widder, damit beides zugleich kommt. Ist kein Gerät mehr da, das öffnet, oder kommt es nicht voran, geht es ohne
    const zahl = t => us.filter(u => u.u === t).length, L = P.hf.some(h => h.st === 'nah') || (!P.hf.length && (zahl('ladder') > 1 || zahl('climber') > 2)), roll = E.filter(e => (e.u === 'ram' || e.u === 'belfry') && !e.dock && e.cw?.length), wurf = E.some(e => THROW.has(e.u) && e.cw?.length); A.nahe = +(roll.length ? roll.some(e => hyp(e.x, e.z, hx, hz) < 16) || stuck > 380 : !wurf || stuck > 330); if (A.leer) A.nahe = 1; /* dann schließt der Leiterhaufen schon auf */
    if (L && P.hf.length && !roll.length && !(A.vt && w.t - A.vt > 250)) { const K = kundschaft(w, q.id); if (P.hf.every(h => h.st === 'aus' || vollerLeute(K, h))) { A.vt ||= w.t; return; } } // oben stehen gerade zu viele: eine halbe Minute Geduld, vielleicht gehen sie wieder
    if (L && A.i % 4 === 1) { const F = fort(S, q); A.leer = +(v > (F.def + F.mnt * 60) * 3); } if (L && (A.leer || (roll.length ? roll.some(e => hyp(e.x, e.z, hx, hz) < 11) || stuck > 500 : !wurf || stuck > 450))) { /* steht drinnen kaum noch jemand, wartet niemand auf das Geschütz */ go(S, A, P.hf.length ? 'los' : 'stell'); return; }
    if (!tools || stuck > (P.hf.some(h => h.st !== 'aus') ? 1100 : 700) || dt > 3600) change(S, A, us, E, q); return;
  }
  // If the sole ladder party breaks off, withdraw its escort rather than feeding in reserves.
  if (A.st === 'los' && !open && !X.mittel &&
      P.hf.some(h => h.singleFile && h.st === 'aus') && !us.some(u => u.u === 'sapper' || u.u === 'climber')) {
    return retreat(S, A, us, E, 'mittel');
  }
  // Langsame zuerst, damit alle zugleich an der Mauer sind
  const need = u => hyp(u.x, u.z, hx, hz) / UNITS[u.u].spd * 10; if (A.i === 1) { A.slow = Math.round(Math.max(...mel.map(need), 0)); A.vs = v; }
  haltung(w, S.p.id, bo, 'defend'); tool(S, A, us, E, q, lord, hi, hb, ln); if (A.st === 'los' && open && inn > 2) { go(S, A, 'drin'); einbruch(w, q.id, F); } A.so ||= w.t; if (!P.nk && P.rk.length && open && inn > 5 && w.t - A.so > 330) { P.nk = 1; if (human(q)) w.emit('msg', { pl: q.id, id: 'nach' + A.k, lvl: 2, x: cx, z: cz, bild: 'angriff', txt: 'Drinnen haben sie Fuß gefasst. Jetzt rückt ihr Rückhalt nach.' }); } if (A.st === 'drin' && !open && inn < 2) { go(S, A, 'los'); A.slow = 0; A.vs = v; } if (hi !== A.hi) { const j = (A.hi ?? -1) % w.nav.S; if (j >= 0 && !w.wk[j] && !w.occ[j]) A.vs = v; A.hi = hi; } // jedes Hindernis, das fällt, gibt neuen Mut
  const zu = !open && hi >= 0 && (hb ? (hb.gate?.mhp ? hb.gate.hp / hb.gate.mhp : hb.hp / hb.mhp) : w.whp[hi] / w.wallHp(hi)) > 0.5; const dran = P.hf.some(h => ['vor', 'nah', 'graben', 'lauf'].includes(h.st) && h.lad.some(i => w.unit(i))); /* eine Gasse durchs Wasser braucht ihre Zeit, und wer schon mit den Leitern davorsteht, kehrt nicht um */ if (stuck > (A.st === 'drin' ? 600 : dran ? 1000 : 420) || (zu && v < A.vs * (dran ? 0.55 : 0.7))) return change(S, A, us, E, q); if (A.i % 2 === 0) return;
  // Ohne Weg hinein rennt niemand mit dem Kopf gegen Stein: Der Haupthaufen wartet auf Widder, Leitern oder Bresche. Holz geben Äxte und Kolben nach
  const holz = !open && hi >= 0 && (hb ? hb.t === 'gateWood' || !hb.gate : w.wk[hi] === 1), los = open || holz || S.V.skill < 0.4, nach = open ? mel.filter(u => (!inH.has(u.id) || P.hf.every(h => h.st === 'oben' || h.st === 'aus')) && !rk.has(u.id)) : haupt; if (!los && A.i % 5 === 1) { const L = P.hf.find(h => h.st !== 'aus'), [x, z] = L && !E.some(e => e.u === 'ram' && e.cw?.length) ? [L.sx, L.sz] : spot(S, A, q, 20); order(S, haupt.filter(u => !u.o && !busyFighting(w, u) && hyp(u.x, u.z, x, z) > 9), 'move', { x, z, form: 1 }); }
  const idle = (los ? nach : []).filter(u => (!u.o || u.o.k === 'bld' || (open && u.o.k === 'move' && !u.oq.length)) && dt + need(u) + 20 >= A.slow); if (A.st === 'drin' && A.i % 4 === 1) { const best = mel.filter(u => hyp(u.x, u.z, lord.x, lord.z) < 12 && u.o?.k !== 'att').slice(0, 10); order(S, best, 'att', { tg: lord.id }); order(S, idle.filter(u => !best.includes(u)), 'amove', { x: lord.x, z: lord.z }); } else order(S, idle, 'amove', { x: lord.x, z: lord.z });
  // Schützen: vor die Bresche auf Schussweite, bei offenem Weg den Nahkämpfern nach
  if (A.i % 2 === 1) schuetzen(w, X, kundschaft(w, q.id, S.p.id), bow, open); if (bo.length && (A.i === 1 || A.i % 6 === 1)) { if (open && (inn > 2 || dt > A.slow + 60)) order(S, bo.filter(u => !busyFighting(w, u)), 'amove', { x: lord.x, z: lord.z }); else { const weit = bo.filter(u => hyp(u.x, u.z, hx, hz) > 19.5 && !busyFighting(w, u)), l = hyp(cx, cz, hx, hz) || 1; if (weit.length) inRotten(w, S.p.id, weit, [], hx, hz, (cx - hx) / l, (cz - hz) / l); } } const aid = us.filter(u => (u.u === 'medic' || u.u === 'banner') && !u.o); if (aid.length) { const [x, z] = centre(F); order(S, aid, 'move', { x: (x * 2 + cx) / 3, z: (z * 2 + cz) / 3 }); }
}
// Wer als Wurfgeschütz erst in Schussweite fahren muss, bekommt einen Platz neben den anderen statt auf ihnen. true = fährt gerade dorthin
function slot(S, A, q, e, wurf, hi, hx, hz) {
  const { w, p } = S, k = wurf.indexOf(e), R = UNITS[e.u].rng; if (k < 0 || wurf.length < 2 || hyp(e.x, e.z, hx, hz) < R - 0.5 || (A.sl ||= {})[e.id] > w.t) return false; A.sl[e.id] = w.t + 600;
  const [x, z, dir] = spot(S, A, q, R - 3), s = (k - (wurf.length - 1) / 2) * 4.5, n = w.nav.nearest(x + Math.cos(dir) * s, z - Math.sin(dir) * s, p.id, nodeOf(w, e), 4); return n >= 0 && order(S, [e], 'move', { x: n % w.N + 0.5, z: ((n / w.N) | 0) + 0.5, dir });
}
function tool(S, A, us, E, q, lord, hi, hb, ln) { // Geräte und Fachleute beschäftigen. false = nichts mehr da, was ein Loch machen könnte
  const { w, L } = S, [hx, hz] = hi >= 0 ? at(w, hi) : [0, 0], T = hb ? { b: hb.id } : { w: [hx, hz] }; let n = 0, wall = -1; const deck = () => { if (wall !== -1) return wall; const X = rahmen(S, A, q, lord, ln), c = S.V.skill > 0.5 && X.from >= 0 && leiterstelle(w, X.von, kundschaft(w, q.id), kranz(w, X.von, q.id, X.from).filter(c => !c.g), { gegen: q.id, lord: ln, n: 1, kennt: S.V.skill, x: A.camp[0], z: A.camp[1], weit: 0.9 }); if (c) return (wall = c.i); const u = us.find(x => !x.up && !UNITS[x.u].rng) || us[0], b = breach(w, u, ln, { gate: 70, moat: 60 }); return (wall = b && b.i >= 0 && w.nav.deck[b.i] > NO_DECK && w.wk[b.i] ? b.i : -2); };
  const wurf = E.filter(e => THROW.has(e.u) && UNITS[e.u].spd && !e.dock); for (const e of E) {
    if (e.dock) continue; if (!e.cw?.length && !us.some(u => u.o?.id === e.id)) { const c = us.filter(u => u.u === 'engineer' && !u.crew && !u.o).slice(0, UNITS[e.u].crew); if (!c.length) continue; order(S, c, 'crew', { tg: e.id }); }
    if (e.u === 'mantlet') { if (!e.o && hi >= 0 && A.st !== 'oeffnen' && hyp(e.x, e.z, hx, hz) > 19.5) { const [x, z, dir] = spot(S, A, q, 14.4), M = E.filter(m => m.u === 'mantlet'), s = (M.indexOf(e) - (M.length - 1) / 2) * 7.5; order(S, [e], 'move', { x: x + Math.cos(dir) * s, z: z - Math.sin(dir) * s, dir }); } continue; } n++; if (e.o || hi < 0) continue;
    if (e.u === 'belfry') { const i = deck(); if (i >= 0) order(S, [e], 'dock', { w: at(w, i) }); else n--; } else if (e.u === 'ram' && !hb && A.st === 'oeffnen') { const g = w.blds.filter(b => b.pl === q.id && b.gate).sort((a, b) => (L.target === 'strong' ? b.hp - a.hp : 0) || hyp(a.cx, a.cz, e.x, e.z) - hyp(b.cx, b.cz, e.x, e.z))[0]; order(S, [e], 'att', g ? { b: g.id } : T); } else if (!slot(S, A, q, e, wurf, hi, hx, hz)) order(S, [e], 'att', T);
  }
  const all = t => us.filter(u => u.u === t), lad = all('ladder'), sap = all('sapper'), cl = all('climber'); n += lad.length + sap.length + cl.length;
  // Do not send camp reserves after a single-file party that already broke off.
  const li = A.P?.hf.some(h => h.st !== 'aus' || h.singleFile) || (A.st !== 'los' && A.st !== 'drin') ? [] : lad.filter(u => !u.o); /* Leitern laufen nie allein voraus: entweder führt sie ihr Haufen, oder sie gehen mit dem Sturm */ if (li.length) { const i = deck(); if (i >= 0) order(S, li, 'ladder', { w: at(w, i) }); else n -= li.length; }
  const si = sap.filter(u => !u.o && !u.under); if (si.length && hi >= 0 && !order(S, si, 'tunnel', T)) { const i = deck(); if (i < 0 || !order(S, si, 'tunnel', { w: at(w, i) })) n -= si.length; } const ci = cl.filter(u => !u.o && !u.cl); if (ci.length && (A.st === 'los' || A.st === 'drin')) order(S, ci, 'amove', { x: lord.x, z: lord.z }); /* auch die Kletterer gehen erst, wenn alle gehen */ return n > 0;
}
function pillage(S, A, mel, q) { // während die Geräte arbeiten: Höfe vor der Mauer niederlegen
  const { w } = S, L = mel.filter(u => !u.o && UNITS[u.u].bdmg > 1); if (L.length < 6) return; const [x, z] = centre(L), b = outpost(S, q, x, z, 12); if (b && hyp(b.cx, b.cz, A.camp[0], A.camp[1]) < 26 && hyp(b.cx, b.cz, q.sx, q.sz) > A.R + 18) order(S, L.slice(0, Math.max(4, L.length >> 1)), 'att', { b: b.id });
}
function change(S, A, us, E, q) { // Mittel verbraucht oder ohne Wirkung: das nächste, das noch zu machen ist, dann ein Sturm, solange die Übermacht reicht, dann Rückzug
  const { tr } = S, n = t => us.reduce((a, u) => a + (u.u === t), 0), F = fort(S, q), v = value(us), eng = n('engineer'); F.def *= A.mut ?? 1; // wer mit allem kommt, was er haben darf, kehrt nicht vor der Mauer um
  A.P = null; const weg = F.stone < 12 || n('ladder') > 1 || n('climber') > 2 || S.w.ladders.some(l => l.pl === S.p.id) || E.some(e => (e.u === 'ram' || e.u === 'belfry') && (e.dock || e.cw?.length)) || F.gates.some(g => g.gate.br) || A.gap >= 0; // womit käme man überhaupt hinein?
  const ok = m => { const t = TOOL[m](S, F); return m === 'sturm' ? weg && v > F.def * (F.stone > 40 ? 1.25 : 0.8) * (1.2 - tr.aggro * 0.4) : t && m !== 'brand' && (!t.e || eng >= UNITS[t.e[0]].crew) && (!t.ladder || n('ladder') > 1) && (!t.sapper || n('sapper')) && (!t.climber || n('climber') > 2); };
  let m = A.m + 1; while (m < A.M.length && !ok(A.M[m])) m++; if (++A.sw > 3 + Math.round(tr.wait * 2) || m >= A.M.length) { if ((A.nochmal || 0) > (v > F.def * 1.5 ? 3 : 1) || !ok('sturm') || v < F.def * 1.1) return retreat(S, A, us, E, 'mittel'); A.nochmal = (A.nochmal || 0) + 1; A.e = []; return go(S, A, 'stell'); } A.m = m; const t = TOOL[A.M[m]](S, F); A.e = (t.e || []).slice(); while (A.e.length && crewOf(A.e) > eng) A.e.pop(); for (const e of E) if (!e.dock && !THROW.has(e.u) && e.cw?.length) order(S, [e], 'leave'); if (A.M[m] === 'sturm') return go(S, A, 'stell');
  const c = A.sw === 2 && !E.some(e => e.u === 'trebuchet') ? campSpot(S, q, F, A.side) : null; if (!c) return go(S, A, 'lager'); A.camp = [c[0], c[1]]; A.side = c[2]; go(S, A, 'marsch'); order(S, us.filter(u => !u.crew), 'amove', { x: c[0], z: c[1], form: 1 }); // andere Seite versuchen
}
function retreat(S, A, us, E, why) {
  const { w, p, B } = S, q = w.pl[A.tg], y = yard(S), W = B.w; if (why === 'sieg') { A.won = 1; if (human(q)) say(S, 'victory'); } else { W.side = A.side ?? -1; if (human(q) && !A.two) say(S, 'retreat', 1200); if (human(q) && GRUND[why]) w.emit('msg', { pl: q.id, id: 'abzug' + A.k, lvl: 1, x: us[0]?.x, z: us[0]?.z, bild: 'mauer', txt: `Sie ziehen ab. ${GRUND[why]}` }); } A.why = why; haltung(w, p.id, us.filter(u => u.st === 'hold' || u.st === 'attack'), 'defend'); for (const e of E) if (!e.dock) { order(S, [e], 'leave'); S.cmd({ t: 'disband', ids: [e.id] }); } go(S, A, 'heim'); const back = us.filter(u => !melee(u)); order(S, back.length ? back : us, 'move', { x: y[0], z: y[1] }); if (!back.length) A.i = 3; else if (A.camp && q) order(S, us.filter(u => melee(u) && hyp(u.x, u.z, q.sx, q.sz) < (A.R || 20) + 20), 'move', { x: A.camp[0], z: A.camp[1] }); /* gedeckt wird vom Lager aus, nicht unter der Mauer */
  if (why !== 'sieg' && S.L.two && !A.two) for (const z of W.z) if (z.two && z.st !== 'heim' && w.rng.chance(0.6 - S.V.skill * 0.4)) retreat(S, z, alive(w, z.ids), [], 'bruder'); // einer kehrt um, der andere sagt, er habe es gleich gewusst
}
function heim(S, A, us, dt) { // Schützen und Fachleute zuerst, die Nahkämpfer decken den Abzug
  const y = yard(S), [x, z] = centre(us); if (A.i === 3) order(S, us.filter(melee), 'move', { x: y[0], z: y[1] }); if (hyp(x, z, y[0], y[1]) < 13 || dt > 2800) return over(S, A); if (A.i > 3 && A.i % 8 === 0) order(S, us.filter(u => !u.o && hyp(u.x, u.z, y[0], y[1]) > 12), 'move', { x: y[0], z: y[1] });
}

function beistand(S) { const { w, B } = S; if (w.mission || S.vor.length < 8 || !S.closed || value(S.vor) < value(S.home) * 1.2 || (B.w.said.plead ?? -1e9) + 3600 > w.t) return; const [x, z] = centre(S.vor); hilferuf(S, 3600, { x, z }); }
// Worte über die Mauer (ai-worte.js) und jede Woche ein Eintrag in die Akte über den, den es treffen soll
function talk(S) { if (S.L.straft && S.w.t % BAL.WEEK < 10) akte(S, pickFoe(S)); worte(S); }

export function war(S) {
  const { w, p, B, V } = S, k = B.n; S.closed = !!B.plan && geo(w, p).r > 0 && !!mainGate(S); heimkehrer(S); if (k % 10 === 7) beistand(S); if (k % 2 === 0) gates(S); if (k % 2 === 1) deckung(S); if (k % V.react === 0) { react(S); wehr(S); } if (k % 6 === 5) hunt(S); if (k % 8 === 1) posts(S); if (k % 16 === 9) dig(S); if (k % 4 === 2) recruit(S); if (k % 3 === 0) raids(S); campaign(S); talk(S);
  if (k % 10 === 4) for (const b of S.own) if (BLD[b.t].recruit && b.prog >= 1 && b.rx === undefined) { const y = yard(S); S.cmd({ t: 'rally', id: b.id, x: y[0], z: y[1] }); } if (S.lord && S.lord.hp < S.lord.mhp * 0.35 && S.foes.some(u => human(w.pl[u.pl]))) say(S, 'losing', 4000);
  besatzung(S);
}
// Eine Bresche macht den Hof nicht zum freien Feld. Der Feldherr (js/sim/ai-feldherr.js) nimmt sonst jeden mit, den keine geschlossene Mauer mehr umgibt, und zieht mit der ganzen Besatzung durch die eigene Lücke hinaus.
// Solange ein Heer davorliegt, bleibt im Dienst der Burg, wer innerhalb des geplanten Rings steht. Hinaus geht es nur, wenn react() einen Ausfall beschließt (W.sally, w.ausfall), und dann nur mit dessen Leuten (W.raus).
// Ist der Ausfall vorbei, gibt der Feldherr sie frei und sie kehren heim. Auf dem Heimweg spricht nur diese Stelle zu ihnen (heimkehrer nimmt sie aus S.home): Rückruf, Reserve und Wache riefen sie sonst jede Sekunde an drei verschiedene Orte, und keiner kam an.
// Jeder Haufen bekommt seinen eigenen Platz im Hof und den Weg dorthin (heimweg.js). Gelaufen wird locker, nicht im Glied: Schwenken und Aufschließen kosteten vor dem Tor sieben Sekunden. Gerufen wird erst wieder, wer stehen bleibt. R.wo merkt sich je Mann Ziel, Art und Tor
function besatzung(S) {
  const { w, p, B } = S, W = B.w; for (const a of w.ausfall) if (a.pl === p.id) draussen(S, a.ids.map(id => ({ id }))); const R = W.raus; if (R && R.bis < w.t) delete W.raus; if (!belagerer(S)) return;
  const h = hof(S), weg = S.home.filter(u => !u.up && !h[w.idx(u.x, u.z)]); S.home = weg; if (!W.raus || W.sally > w.t) return;
  const L = unterwegs(S); if (!L.length) { delete R.tor; delete R.wo; return; } const vb = new Set(L.map(u => u.vb).filter(Boolean)); S.home = weg.filter(u => !vb.has(u.vb)); for (const k in B.fh?.H) for (const id of vb) { delete B.fh.H[k].rl[id]; delete B.fh.H[k].zt[id]; }
  const H = SCHLACHT.ENGE.HEIMWEG; for (const id in R.tor) { const b = w.bld(+id), us = L.filter(u => R.wo?.[u.id]?.tor === +id); if (b && us.length && torReicht(w, b, us)) R.tor[id] = w.t + H.ruf * 2; else if (!b || !(R.tor[id] > w.t)) delete R.tor[id]; }
  const wo = R.wo ||= {}; for (const id in wo) if (!w.unit(+id)) delete wo[id]; const neu = L.filter(u => { const q = wo[u.id]; return !q || (q.art === 'mauer' || !geht(w, u) ? q.t + H.ruf <= w.t : false); }); if (!neu.length) return;
  const y = yard(S), cmd = Object.getPrototypeOf(S).cmd, ruf = (q, x, z, k) => cmd.call(S, { t: 'order', ids: q.ids, o: 'move', x, z, ...(k ? { q: 1 } : {}), heer: 2 }); // am Vorrang des Feldherrn vorbei, er hat sie eben freigegeben
  for (const q of heimPlan(w, p.id, neu.map(u => u.id), y[0], y[1], { auf: true })) {
    if (q.art === 'spaeter') continue; const alt = wo[q.ids[0]], bleibt = q.art === 'mauer' && alt?.art === 'mauer' && hyp(alt.x, alt.z, q.x, q.z) < 6; for (const id of q.ids) wo[id] = { x: bleibt ? alt.x : q.x, z: bleibt ? alt.z : q.z, art: q.art, t: w.t, ...(q.tor ? { tor: q.tor } : {}) }; if (bleibt) continue;
    if (q.art === 'tor' && !((R.tor ||= {})[q.tor] > w.t)) { const g = w.bld(q.tor); if (!(g.gate.rg > 0 && cmd.call(S, { t: 'riegel', id: g.id, on: 0 }).ok)) cmd.call(S, { t: 'gate', id: g.id, m: 0 }); delete W.rg?.[g.id]; R.tor[q.tor] = w.t + H.ruf * 2; }
    if (q.ueber) ruf(q, q.ueber[0], q.ueber[1]); ruf(q, q.x, q.z, q.ueber);
  }
}
// Leute des letzten Ausfalls, die noch vor der Mauer sind, während er schon vorbei ist. Wer schon drinnen ist, geht weiter bis zu seinem Platz im Hof, solange hinter ihm noch einer kommt: Bliebe er gleich hinter der Lücke stehen, um sie zu halten, versperrte er sie den eigenen Leuten
function unterwegs(S) {
  const { w, p, B } = S, R = B.w.raus; if (!R || B.w.sally > w.t || !belagerer(S)) return []; const h = hof(S), fort = new Set(w.ausfall.flatMap(a => a.ids)), L = R.ids.map(id => w.unit(id)).filter(u => u && u.hp > 0 && u.pl === p.id && !u.up && !u.crew && !fort.has(u.id)), drin = u => h[w.idx(u.x, u.z)], aus = L.filter(u => !drin(u)); if (!aus.length) return aus;
  return L.filter(u => !drin(u) || (R.wo?.[u.id] && geht(w, u) && aus.some(q => hyp(q.x, q.z, u.x, u.z) < SCHLACHT.ENGE.HEIMWEG.nach)));
}
const geht = (w, u) => (u.vb ? !!w.vb.find(V => V.id === u.vb)?.ziel : u.o?.k === 'move');
function heimkehrer(S) { const L = unterwegs(S); if (L.length) { const d = new Set(L); S.home = S.home.filter(u => !d.has(u)); } }
// Wer gerade zum Ausfall gehört. Gilt noch eine Weile über sein Ende hinaus, bis alle wieder drinnen sind
function draussen(S, us) { const { w, B } = S, A = SCHLACHT.ENGE.ABWEHR, R = B.w.raus ||= { ids: [], bis: 0 }; R.ids = [...new Set([...R.ids, ...us.map(u => u.id)])].filter(id => w.unit(id)?.hp > 0); R.bis = w.t + A.heim; delete R.wo; }
// Alles, was der Plan mit Mauern und Toren umschließt, auch Vorhöfe, gleich ob gerade ein Loch darin ist: 1 = drinnen oder auf dem Ring. geo() kennt nur den innersten Hof. Vom Rand des Plans her geflutet, einmal je Plan
function hof(S) {
  const { w, p, B } = S, g = geo(w, p); if (g.hof) return g.hof; const N = w.N, H = g.hof = new Uint8Array(N * N); if (!B.plan || !g.box) return H; const [x0, z0, x1, z1] = g.box, zu = new Uint8Array(N * N), setz = (x, z) => { if (w.inside(x, z, 1)) zu[z * N + x] = 1; };
  for (const s of B.plan.steps) { if (s.k === 'wall' && s.b !== 'pitchline') for (const q of s.pts) setz(q[0], q[1]); if (s.k !== 'b' || !(BLD[s.b].gate || BLD[s.b].top) || BLD[s.b].onTower || BLD[s.b].onWall === 'only') continue; const [W, D] = w.dims(s.b, s.rot); for (let z = s.z; z < s.z + D; z++) for (let x = s.x; x < s.x + W; x++) setz(x, z); }
  const a0 = Math.max(0, x0 - 1), a1 = Math.min(N - 1, x1 + 1), c0 = Math.max(0, z0 - 1), c1 = Math.min(N - 1, z1 + 1), raus = new Uint8Array(N * N), Q = [c0 * N + a0]; raus[Q[0]] = 1;
  for (let k = 0; k < Q.length; k++) { const i = Q[k], x = i % N, z = (i / N) | 0; for (const [a, c] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) { const j = c * N + a; if (a < a0 || a > a1 || c < c0 || c > c1 || raus[j] || zu[j]) continue; raus[j] = 1; Q.push(j); } }
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (!raus[i] || g.bits[i] & 4) H[i] = 1; } return H;
}
