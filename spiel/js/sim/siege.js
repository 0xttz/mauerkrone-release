// Belagerung: Geraete und Mannschaften, Leitern, Stollen, Turmgeschuetze, Pechkessel, Fallen, Pechfeuer.
import { SCHLACHT } from '../data/schlacht.js';
import { UNITS, MULT, MOUNTED } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { plattform } from '../data/turmformen.js';
import { TER } from '../data/terrain.js';
import { NO_DECK } from './nav.js';
import { slide, setAnim, nodeOf } from './move.js';
import { hyp } from './unit.js';
import { gattung, tauglich, verbandVon } from './verband.js';
import { wankt } from './moral.js';
import { tickFlick } from './bresche.js';
import * as BAL from '../data/balance.js';
import { hurt, kill, shoot, goNode, walk, demolish, breach, slotFor, ringOf, face, armorOf, spots, plunder, SPUR, spuren } from './army.js';

export const OFF = [[-0.45, -0.95], [0.45, -0.95], [-0.95, -0.1], [0.95, -0.1], [0, -1.3]];
const turn = (u, want, sp) => { let d = (want - u.yaw) % 6.28319; if (d > Math.PI) d -= 6.28319; if (d < -Math.PI) d += 6.28319; u.yaw += Math.max(-sp, Math.min(sp, d)); return Math.abs(d) < 0.06; };
export function freeCrew(w, e) { for (const id of e.cw || e.crew || []) { const u = w.unit(id); if (u) { u.crew = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up; u.path = null; u.o = null; } } if (e.cw) e.cw = []; if (e.crew && Array.isArray(e.crew)) e.crew = []; }

// ---------- Geraete ----------
// ---------- Brennendes Gerät: u.brand 0..1, ab ZUND frisst sich das Feuer selbst weiter. u.nass = Vorrat nasser Häute (Widder, Ebenhoch), jede fängt eine Zündung ab ----------
const ZUND = 0.15, FRISST = 0.035, LOESCHT = 0.08; // je Sekunde: ungelöscht rund 25 s bis zur Asche, eine ruhige Mannschaft löscht schneller, als es wächst
export function entzuende(w, u, f) { const d = UNITS[u.u]; if (!d?.engine || u.hp <= 0 || !w.opt.fire) return false; if ((u.nass ??= d.nass || 0) > 0) { u.nass--; w.fx('splash', u.x, u.y + 0.8, u.z); return false; } const neu = !(u.brand > 0); u.brand = Math.min(1, (u.brand || 0) + f * (w.opt.rain ? 0.5 : 1)); if (neu) { w.sfx('fire_start', u.x, u.z); w.emit('brand', { id: u.id, was: 'an', x: u.x, z: u.z }); } return true; }
function tickBrand(w, u) { // einmal je Sekunde: true = ausgebrannt
  const ruhe = (u.cw?.length || 0) > 0 && w.t - (u.ht || -99) > 30; u.brand += (u.brand >= ZUND ? FRISST : -0.01) - (ruhe ? LOESCHT : 0) - (w.opt.rain ? 0.03 : 0); if (u.brand <= 0) { u.brand = 0; w.emit('brand', { id: u.id, was: 'aus', x: u.x, z: u.z }); return false; } u.hp -= u.mhp * 0.022 * (0.3 + u.brand);
  if (u.brand < 1 && u.hp > 0) return false; w.emit('brand', { id: u.id, was: 'asche', x: u.x, z: u.z }); kill(w, u, u.hbp ?? -1); return true;
}
// A saved engine may already be climbing or have a foot route queued. Recover at
// the last ground node on its own side, keeping the order and crew together.
function restoreEngine(w, u) {
  const { S } = w.nav;
  if (!u.up && !u.lk && !u.lift && !u.path?.some(n => n >= S)) return;
  if (u.up || u.lk || u.lift) {
    let i = u.ls;
    if (u.path) for (let k = u.pi - 1; k >= 0; k--) if (u.path[k] < S) { i = u.path[k]; break; }
    if (!(i >= 0 && i < S && w.nav.pass(i, u.pl))) {
      const link = w.ladders.find(l => l.tx === (u.x | 0) && l.tz === (u.z | 0));
      i = w.nav.nearest(link?.x ?? u.x, link?.z ?? u.z, u.pl);
    }
    if (i >= 0) {
      u.x = u.ox = i % w.N + 0.5;
      u.z = u.oz = ((i / w.N) | 0) + 0.5;
      for (const id of u.cw || []) {
        const c = w.unit(id);
        if (c?.crew === u.id) { c.x = c.ox = u.x; c.z = c.oz = u.z; c.y = c.oy = w.hAt(u.x, u.z); }
      }
    }
    u.y = u.oy = w.hAt(u.x, u.z);
    u.up = u.lk = u.lift = 0;
    setAnim(w, u, 'idle');
  }
  u.path = null;
  u.pw = u.ers = u.pathT = 0;
  if (u.o) delete u.o.g;
}

// The shared near-target fallback can choose the far side of a ladder.
// Keep the original goal so an opening gate can shorten the route.
function drive(w, u, d, n) {
  const from = nodeOf(w, u), nav = w.nav;
  // A gate may close on a moving engine. Let pathTo leave the blocked tile
  // before asking for a ground route from the nearest side of the gate.
  if (!nav.pass(from, u.pl)) {
    const exit = nav.nearest(u.x, u.z, u.pl, -1, 8);
    if (exit < 0) return 'no';
    const result = goNode(w, u, d, exit, false);
    return result === 'arrived' ? 'wait' : result;
  }
  if (nav.reach(from, n, u.pl, true)) {
    if (u.ers) { u.path = null; u.pw = 0; }
    return goNode(w, u, d, n, false);
  }
  if (u.path && u.goal === n && u.ers) return walk(w, u, d);
  const i = n % nav.S, m = nav.nearest(i % w.N, (i / w.N) | 0, u.pl, from, 40, true);
  if (m < 0 || m === from) return 'no';
  const r = goNode(w, u, d, m, false);
  if (u.path && u.goal === m) { u.goal = n; u.ers = 1; }
  return r;
}

function engineSlot(w, u, target, cap) {
  const from = nodeOf(w, u);
  let best = -1, score = Infinity;
  for (const i of ringOf(w, target)) {
    if (w.nav.solid[i] || !w.nav.reach(from, i, u.pl, true)) continue;
    const count = w._slots?.get(i) || 0;
    if (count >= cap && u.slot !== i) continue;
    const cost = hyp(i % w.N + 0.5 - u.x, ((i / w.N) | 0) + 0.5 - u.z) + 3 * count;
    if (cost < score) { best = i; score = cost; }
  }
  return best;
}

export function turmweite(w, b, M = MOUNTED[BLD[b?.t]?.engine]) {
  return M ? M.rng + (M.arc === false ? 0 : Math.min(4, Math.max(0, ((b.y || 0) - w.hAt(b.cx, b.cz)) * 0.4))) : 0;
}
export function turmGefahr(w, pl, x, z, margin = 1.5) {
  for (const b of w.blds) {
    if (b.prog < 1 || b.gone || !b.crew?.length || !w.foe(pl, b.pl)) continue;
    const M = MOUNTED[BLD[b.t]?.engine];
    if (!M) continue;
    if (hyp(b.cx - x, b.cz - z) <= turmweite(w, b, M) + margin) return b;
  }
  return null;
}
// Rollende Mangen unter Hauptmann-Automatik fahren nicht blind in aktives Turmgeschützfeuer.
// Ein manueller Spielerbefehl löst die Mange aus dem Heer und darf das Risiko eingehen.
function imTurmfeuer(w, u, t) {
  const H = w.flags.heer;
  if (u.u !== 'catapult' || H?.von !== u.pl || H.st === 'frei' || !H.eng.includes(u.id)) return false;
  if (turmGefahr(w, u.pl, u.x, u.z, 2)) return true;
  if (t) {
    const dx = t.x - u.x, dz = t.z - u.z, q = hyp(dx, dz) || 1, step = Math.min(q, 2.5);
    if (turmGefahr(w, u.pl, u.x + dx / q * step, u.z + dz / q * step, 1.5)) return true;
  }
  return false;
}

export function tickEngine(w, u, d) {
  if (!u._groundChecked) { restoreEngine(w, u); u._groundChecked = true; }
  if (u.brand > 0 && w.t % 10 === u.id % 10 && tickBrand(w, u)) return;
  u.cw = (u.cw || []).filter(id => { const q = w.unit(id); return q && q.hp > 0 && q.crew === u.id; });
  if (u.dock) return;
  let n = 0;
  for (const id of u.cw) { const q = w.unit(id); if (hyp(q.x - u.x, q.z - u.z) < 2.4) n++; }
  if (!n) {
    // Einmal beim Stillstand auf dem Anmarsch. Der Angriff bleibt für den Ersatz bestehen.
    if (u.u === 'ram' && !u.cw.length && u.o && (u.path || u.mv === w.t - 1) && w.pl[u.pl] && !w.pl[u.pl].ai) {
      w.emit('msg', { pl: u.pl, id: 'widderLeer', lvl: 2, x: u.x, z: u.z, bild: 'engineer', txt: 'Widder ohne Mannschaft. Schick einen Rüstmeister per Rechtsklick hin.' });
    }
    u.path = null; u.run = 0; return;
  }
  const f = Math.min(1, n / d.crew), dd = f < 1 ? { ...d, spd: d.spd * (0.35 + 0.65 * f) } : d, x = u.x, z = u.z; let o = u.o; const next = () => { u.o = u.oq.shift() || null; u.path = null; u.stk = 0; };
  if (o && (o.k === 'move' || o.k === 'amove' || o.k === 'patrol')) {
    const str = o.k === 'patrol', n = str ? o.pts[o.i % o.pts.length] : o.n, am = o.k !== 'move', zu = am && u.u === 'ram' && !w.nav.reach(nodeOf(w, u), n, u.pl, true), t = am && d.rng ? autoTarget(w, u, d) : null;
    if (!d.spd) next(); else if (zu && ramThrough(w, u, dd, n, f)) { /* Ziel hinter geschlossener Mauer: aufs Tor */ } else if (t) { u.path = null; fireAt(w, u, dd, t, f); } // erst schiessen, dann weiterfahren
    else { const r = drive(w, u, dd, n); if (r === 'arrived' || r === 'no') { const h = zu ? ramObstacle(w, u, n) : null; if (h === undefined || h?.i >= 0) { /* gleich noch einmal fragen, oder es geht durchs Tor */ } else if (str) { o.i = (o.i + 1) % o.pts.length; u.path = null; } else { next(); if (!u.o && o.yaw !== undefined) u.wy = o.yaw; } } }
  }
  else if (o && o.k === 'dock') { const i = o.i; if (!(w.nav.deck[i] > NO_DECK)) next(); else { if (o.g === undefined) { o.g = engineSlot(w, u, { i }, 99); if (o.g < 0) { o.g = undefined; o.bad = (o.bad || 0) + 1; if (o.bad > 40) { w.msg(u.pl, 'noDock', 1, u.x, u.z); next(); } return; } } const r = goNode(w, u, dd, o.g, false); if (r === 'arrived') { const tx = i % w.N, tz = (i / w.N) | 0; if (turn(u, Math.atan2(tx + 0.5 - u.x, tz + 0.5 - u.z), 0.06)) { u.dock = { i }; w.ladders.push({ id: w.nid++, k: 'belfry', e: u.id, x: u.x | 0, z: u.z | 0, tx, tz, up: 0.02, pl: u.pl, hp: 1 }); freeCrew(w, u); w.sfx('bridge', u.x, u.z); w.msg(u.pl, 'docked', 1, u.x, u.z); } } else if (r === 'no') { o.g = undefined; o.bad = (o.bad || 0) + 6; if (o.bad > 40) next(); } } }
  else if (o && d.boom && (o.k === 'bld' || o.k === 'wall' || o.k === 'att')) { const t = o.k === 'att' ? w.unit(o.id) : null, T = o.k === 'bld' ? { b: w.bld(o.id) } : { i: o.i }; if (o.k === 'att' ? !t : o.k === 'bld' ? !T.b : !w.wk[o.i]) next(); else { let near = false; if (t) near = hyp(t.x - u.x, t.z - u.z) < 1.4; else near = ringOf(w, T).includes(w.idx(u.x, u.z)); if (near) { boom(w, u, d); return; } const g = t ? nodeOf(w, t) : (o.g ?? (o.g = engineSlot(w, u, T, 3))); if (g < 0) { o.g = undefined; if ((o.bad = (o.bad || 0) + 1) > 60) next(); } else if (drive(w, u, dd, g) === 'no') next(); } }
  else if (o && u.u === 'ram' && (o.k === 'bld' || o.k === 'wall' || o.k === 'att')) { if (o.k === 'bld') { const b = w.bld(o.id); if (!b || w.friend(b.pl, u.pl)) next(); else if (u.pz > w.t) u.path = null; else if (ram(w, u, dd, { b }, f) === 'full') { if (!ramThrough(w, u, dd, w.idx(b.cx, b.cz), f)) { if (graben(w, u, b)) { u.path = null; u.pz = w.t + 20; } else next(); } } } else if (o.k === 'wall') { if (!w.wk[o.i]) next(); else if (ram(w, u, dd, { i: o.i }, f) === 'full') next(); } else next(); }
  else if (!o && u.vt) { const b = w.bld(u.vt); u.vt = 0; if (b?.gate?.br && hyp(b.cx - u.x, b.cz - u.z) < 6) beiseite(w, u, b); } // nur gleich hinter dem Tor, nicht vom Ziel im Hof zurück
  else if (!o && u.u === 'ram' && u.pl < 0) plunder(w, u, d);
  else if (d.rng) { let t = null; if (o && o.k === 'att') { const q = w.unit(o.id); if (!q || q.hp <= 0 || !w.foe(u.pl, q.pl)) return next(); t = uT(q); } else if (o && o.k === 'bld') { const b = w.bld(o.id); if (!b || w.friend(b.pl, u.pl)) return next(); t = bT(b); } else if (o && o.k === 'wall') { if (!w.wk[o.i]) { const N = w.N, j = [1, -1, N, -N, N + 1, N - 1].map(k => o.i + k).find(j => w.wk[j] && !w.friend(w.wown[j], u.pl)); if (j !== undefined && (o.wide = (o.wide || 0) + 1) < 4) { o.i = j; return; } return next(); } t = wT(w, o.i); } else if (u.st !== 'hold') t = autoTarget(w, u, d);
    if (t) { const q = hyp(t.x - u.x, t.z - u.z), R = d.rng + (u.y - w.hAt(t.x, t.z) > 2 ? 2 : 0); if (q > R) { if (d.spd && o) { if (imTurmfeuer(w, u, t)) u.path = null; else if (drive(w, u, dd, w.idx(Math.max(1, Math.min(w.N - 2, t.x)), Math.max(1, Math.min(w.N - 2, t.z)))) === 'no') next(); } else if (o) { w.msg(u.pl, 'outOfRange', 0, u.x, u.z); next(); } } else if (q < (d.minRng || 0)) { if (o && o.k !== 'att') { w.msg(u.pl, 'tooClose', 0, u.x, u.z); next(); } } else { u.path = null; fireAt(w, u, dd, t, f); } } }
  else if (o) next(); // Schirmwand und Ebenhoch greifen nichts an
  if (u.path || u.o) u.wy = null; else { if (u.u === 'mantlet' && (w.t + u.id) % 15 === 0) gegen(w, u); if (u.wy !== null && !(u.aim && (u.aim.u || u.aim.b) && w.t - u.aim.t < 30) && turn(u, u.wy, 0.05)) u.wy = null; }
  const m = hyp(u.x - x, u.z - z); u.roll = (u.roll || 0) + m; u.mv = m > 0.004 ? w.t : u.mv; if (m > 0.02 && w.t % 24 === 0) w.sfx('cart', u.x, u.z, 0.4);
}
// Die Schirmwand schuetzt nur, wer hinter ihr steht: im Stand dreht sie sich dorthin, wo die meisten Schuetzen herkommen
function gegen(w, u) { let a = 0, b = 0; for (const t of w.near(u.x, u.z, 26)) if (t.mil && UNITS[t.u].rng && !t.under && w.foe(u.pl, t.pl)) { const q = (t.x - u.x) ** 2 + (t.z - u.z) ** 2 + 4; a += (t.x - u.x) / q; b += (t.z - u.z) / q; } if (a || b) u.wy = Math.atan2(a, b); }
const uT = u => ({ u, x: u.x, z: u.z, y: u.y + 0.4 }), bT = b => ({ b, x: b.cx, z: b.cz, y: b.y + Math.min(3.4, (plattform(b) || 2.4) * 0.6) }), wT = (w, i) => ({ i, x: i % w.N + 0.5, z: ((i / w.N) | 0) + 0.5, y: w.top[i] - 0.9 });
// Der Widder faehrt erst auf die Achse der Durchfahrt, dann geradeaus heran: 1 = steht richtig, 2 = unterwegs, 0 = hier ist kein Platz vor dem Tor
function vorsTor(w, u, d, b) {
  const q = b.rot & 1, T = (q ? b.w : b.d) / 2, von = nodeOf(w, u), P = (s, a, l = 0) => (q ? [b.cx + s * (T + a), b.cz + l] : [b.cx + l, b.cz + s * (T + a)]), frei = (s, a, l) => { const [x, z] = P(s, a, l); if (!w.inside(x, z, 1)) return -1; const i = w.idx(x, z); return !w.nav.solid[i] && w.nav.reach(von, i, u.pl, true) ? i : -1; };
  let s = 0, bs = 1e9; for (const k of [1, -1]) if (frei(k, 0.5) >= 0) { const [x, z] = P(k, 0.5), e = hyp(x - u.x, z - u.z); if (e < bs) { bs = e; s = k; } } if (!s) return 0;
  // Spur suchen: die Mitte, dann links oder rechts daneben. Sind alle drei vergeben, dahinter warten
  const lat = q ? u.z - b.cz : u.x - b.cx, e = lat < 0 ? -1 : 1, L = spuren(w, b), ich = L.find(k => k[0] === u.id), sp = ich ? ich[1] : [0, e, -e].find(k => !L.some(m => m[1] === k) && frei(s, 0.5, k * SPUR) >= 0);
  if (sp === undefined) { const n = bs > 8 ? frei(s, 6.5) : -1; if (n >= 0) goNode(w, u, d, n, false); else u.path = null; return 2; } if (bs < 7) { if (ich) ich[2] = w.t; else L.push([u.id, sp, w.t]); b.gate.wr = L; }
  const S = sp * SPUR, nah = sp ? 0.6 : BLD[b.t].gate.nah ?? 0.9, a = s * (q ? u.x - b.cx : u.z - b.cz) - T, l = Math.abs(lat - S); if (l < 0.05 && a > 0 && a < nah + 0.05) { u.vt = b.id; return 1; }
  let k = 0; while (k < 2 && frei(s, k + 1.5, S) >= 0) k++; if (!(a > 0 && a < 3.2 && l < 0.8 && (a > nah || !k))) { const r = goNode(w, u, d, frei(s, k + 0.5, S), false); if (r === 'no') return L.length > 1 ? 2 : 0; if (r !== 'arrived') return 2; }
  u.path = null; slide(w, u, ...P(s, a > nah ? Math.max(nah, a - 1) : Math.max(0.1, a), S), d.spd); return 2;
}
function ram(w, u, d, T, f) { const c = u.cd, b = T.b?.gate && !T.b.gate.br && !T.b.gone ? T.b : null, v = b ? vorsTor(w, u, d, b) : 0; if (v === 2) return true; const r = demolish(w, u, d, T); if (v) u.yaw = b.rot & 1 ? Math.atan2(b.cx - u.x, 0) : Math.atan2(0, b.cz - u.z); /* immer geradeaus, auch neben dem Torhaus */ if (u.cd > c) { u.cd = Math.round(d.cd / f); u.sh = w.t; w.sfx('ram', u.x, u.z); if (T.b) w.fx('dust', u.x + Math.sin(u.yaw), u.y + 0.8, u.z + Math.cos(u.yaw)); } return r; }
// Das Tor ist auf und der Widder steht noch davor: ein Stueck zur Seite, damit das Heer hindurchkann
function beiseite(w, u, b) {
  const q = b.rot & 1, T = (q ? b.w : b.d) / 2, H = (q ? b.d : b.w) / 2, s = (q ? u.x - b.cx : u.z - b.cz) < 0 ? -1 : 1, e = u.id & 1 ? 1 : -1, von = nodeOf(w, u), R = w.near(b.cx, b.cz, 14).filter(r => r !== u && r.u === 'ram'); if (Math.abs(q ? u.z - b.cz : u.x - b.cx) > 1.9) return; // steht schon neben der Durchfahrt
  for (const [k, m] of [[e, 1.6], [-e, 1.6], [e, 4], [-e, 4]]) { const l = k * (H + m), t = s * (T + 2.6), x = b.cx + (q ? t : l), z = b.cz + (q ? l : t); if (!w.inside(x, z, 1) || R.some(r => hyp(r.x - x, r.z - z) < 2.6)) continue; const n = w.nav.nearest(x, z, u.pl, von, 2, true); if (n >= 0) { u.o = { k: 'move', n }; return; } }
}
// Infantry can report a clear route over the wall. Keep the ram's first
// obstacle separate, including failed searches, across saves and reloads.
function ramObstacle(w, u, goal) {
  const nav = w.nav, from = nodeOf(w, u), target = goal % nav.S;
  const cache = w._br ||= new Map(), key = 'ram:' + u.id, last = cache.get(key);
  if (last?.goal === goal && w.t - last.t < 80 && (last.i < 0 ? last.ver === nav.ver : !nav.pass(last.i, u.pl))) return last;
  const path = nav.find(from, target, u.pl, { ground: true, siege: { gate: 2, moat: 90 } });
  if (path === undefined) return undefined;
  const i = path?.find(n => !nav.pass(n, u.pl)) ?? -1;
  const result = { t: w.t, goal, ver: nav.ver, i };
  cache.set(key, result);
  return result;
}
function ramThrough(w, u, d, goal, f) { const h = ramObstacle(w, u, goal); if (h === undefined) return true; if (!h || h.i < 0 || w.moat[h.i] === 2) { if (h && h.i >= 0 && !(u.said > w.t)) { u.said = w.t + 300; w.msg(u.pl, 'moatInWay', 1, u.x, u.z); } return false; } ram(w, u, d, w.wk[h.i] ? { i: h.i } : { b: w.bld(w.occ[h.i]) }, f); return true; }
// Schuetten eigene Leute gerade den Graben zu oder sind sie dafuer schon unterwegs? Dann lohnt es sich zu warten
const graben = (w, u, b) => w.units.some(q => q.mil && q.hp > 0 && w.friend(q.pl, u.pl) && (q.fill >= 0 || (q.o?.k === 'bld' && q.o.id === b.id && UNITS[q.u].can?.includes('dig'))) && hyp(q.x - u.x, q.z - u.z) < 40);
function boom(w, u, d) { const b = d.boom; w.fx('explosion', u.x, u.y + 0.5, u.z, { r: b.r }); w.sfx('explosion', u.x, u.z); for (const t of w.near(u.x, u.z, b.r)) if (t !== u) hurt(w, t, b.dmg * (1 - 0.6 * hyp(t.x - u.x, t.z - u.z) / b.r) * (MULT.fire[armorOf(t)] ?? 1), u.pl, 0); const done = new Set(), R = Math.ceil(b.r); for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const q = hyp(x, z); if (q > b.r - 0.6) continue; const X = u.x + x, Z = u.z + z; if (!w.inside(X, Z, 1)) continue; const i = w.idx(X, Z), k = 1 - 0.5 * q / b.r; if (w.pitch[i]) igniteTile(w, i, u.pl); if (w.wk[i]) w.hitWall(i, b.bdmg * k, u.pl); const B = w.occ[i] && w.bld(w.occ[i]); if (B && !done.has(B.id)) { done.add(B.id); w.hitBld(B, b.bdmg * k, u.pl, 0.8); } } kill(w, u, -1); }
function autoTarget(w, u, d) {
  const A = u.aim; if (A && w.t - A.t < 22) { if (!A.u && !A.b) return null; const q = A.u && w.unit(A.u), b = A.b && w.bld(A.b); if (q && q.hp > 0) return uT(q); if (b) return bT(b); }
  let best = null, bs = -1e9; const R = d.rng, m = d.minRng || 0; for (const t of w.near(u.x, u.z, R)) { if (!t.mil || t.under || !w.foe(u.pl, t.pl)) continue; const q = hyp(t.x - u.x, t.z - u.z); if (q < m) continue; let s = -q * 0.5; const e = UNITS[t.u].engine; if (u.u === 'firebolt') s += (MULT.fire[armorOf(t)] ?? 1) * 24 + (t.inc > t.hp ? -50 : 0); else { let c = 0; for (const o of w.near(t.x, t.z, 1.8)) if (o.mil && w.foe(u.pl, o.pl)) c++; s += c * 7 + (e ? 34 : 0) - (t.path ? 12 : 0) + (c < 2 && !e ? -22 : 0); } if (s > bs) { bs = s; best = uT(t); } }
  if (u.u !== 'firebolt') for (const b of w.blds) { const e = BLD[b.t]; if (b.att || !w.foe(u.pl, b.pl) || b.t === 'hamlet' || !(e.tower || e.gate || b.t === 'siegetent' || b.t === 'camp')) continue; const q = hyp(b.cx - u.x, b.cz - u.z); if (q > R || q < m) continue; const s = 14 - q * 0.6 + (b.mnt ? 22 : 0) + (e.gate ? 5 : 0) + (1 - b.hp / b.mhp) * 14; if (s > bs) { bs = s; best = bT(b); } }
  if (best && bs < -14) best = null; u.aim = { t: w.t, u: best?.u?.id || 0, b: best?.b?.id || 0 }; return best;
}
function fireAt(w, u, d, t, f) {
  const ok = turn(u, Math.atan2(t.x - u.x, t.z - u.z), u.u === 'trebuchet' ? 0.035 : 0.07); if (!ok || u.cd > 0) return; if (d.ammo && !(u.ammo > 0)) { const p = w.pl[u.pl]; if (p && p.goods.stone >= 8) { p.goods.stone -= 8; u.ammo = d.ammo / 2; u.cd = 60; w.sfx('stock', u.x, u.z); } else if (!(u.said > w.t)) { u.said = w.t + 400; w.msg(u.pl, 'noAmmo', 1, u.x, u.z); } return; }
  if (d.ammo) u.ammo--; u.cd = Math.round(d.rcd / f); u.sh = w.t; const pow = w.pl[u.pl]?.mods.atk ?? 1; shoot(w, { id: u.id, pl: u.pl, x: u.x + Math.sin(u.yaw) * 0.4, y: u.y, z: u.z + Math.cos(u.yaw) * 0.4 }, { k: d.rtype, dmg: d.rdmg * pow * (d.ignites && t.u ? MULT.fire[armorOf(t.u)] ?? 1 : 1), bd: d.bdmg * pow, sp: d.splash || 0, tg: u.u === 'firebolt' && t.u ? t.u.id : 0, x: t.x, z: t.z, y: t.y, fire: d.ignites ? 1 : 0, err: u.u === 'trebuchet' ? 1.1 : 0.7, h: u.u === 'trebuchet' ? 2.6 : 1.3, bi: d.splash || (d.ignites && !t.b?.att) ? 0 : t.b?.id || 0 }); w.sfx(u.u === 'trebuchet' ? 'trebuchet' : u.u === 'firebolt' ? 'ballista' : 'catapult', u.x, u.z);
}
// ---------- Mannschaft ----------
// Was die Mannschaft am stehenden Geraet tut: Am Widder schwingen alle den Balken, solange er schlaegt. Am Wurfzeug drehen zwei die Winde, bis der Arm wieder unten liegt, der dritte schmiert die Achse
function arbeit(w, e, k) { const q = w.t - (e.sh || -999), E = UNITS[e.u]; if (e.u === 'ram') return q < E.cd + 14 ? 'push' : 'idle'; const R = E.rcd || 0; return q > R * 0.28 && q < R * 0.86 ? (k < 2 ? 'stir' : 'pour') : 'idle'; }
export function tickCrew(w, u) {
  const e = w.unit(u.crew); if (e) { const k = Math.max(0, e.cw.indexOf(u.id)), [ox, oz] = OFF[k % OFF.length], s = Math.sin(e.yaw), c = Math.cos(e.yaw), x = e.x + ox * c + oz * s, z = e.z - ox * s + oz * c, mv = w.t - (e.mv || -99) < 3; if (hyp(u.x - x, u.z - z) > 0.12) slide(w, u, x, z, 2.5, undefined, mv ? 'push' : 'walk'); else { u.x = x; u.z = z; u.y = w.hAt(x, z); setAnim(w, u, mv ? 'push' : arbeit(w, e, k)); } if (mv || k < 2) u.yaw = e.yaw; u.up = 0; u.hx = u.x; u.hz = u.z; return; }
  const b = w.bld(u.crew); if (!b) { u.crew = 0; u.hx = u.x; u.hz = u.z; return; } const k = Math.max(0, b.crew.indexOf(u.id)), oil = b.t === 'oil', fest = q => Math.abs(w.nav.deck[w.idx(b.cx + Math.sin(q) * 0.6, b.cz + Math.cos(q) * 0.6)] - b.y) < 0.7; let a = (b.yaw || 0) + (k ? 2.4 : Math.PI), r = oil ? 0.6 : 1.15; if (oil && !fest(a)) { const q = [a + Math.PI / 2, a - Math.PI / 2, a + Math.PI].find(fest); if (q === undefined) r = 0.42; else a = q; } const x = b.cx + Math.sin(a) * r, z = b.cz + Math.cos(a) * r; // auf schmaler Mauer neben dem Kessel, nicht dahinter in der Luft
  if (hyp(u.x - x, u.z - z) > (oil ? 0.02 : 0.1)) { const y = u.y; slide(w, u, x, z, 1.6, b.y); u.y = y + (b.y - y) * 0.4; } /* oben bleibt oben: slide() naehme bis zum letzten Schritt den Boden unter dem Turm */ else { u.y = b.y; u.yaw = oil ? Math.atan2(b.cx - x, b.cz - z) : b.yaw || u.yaw; setAnim(w, u, w.t - (b.sh || -999) < 26 ? (oil ? 'pour' : 'xload') : 'idle'); } u.up = 1; u.hx = u.x; u.hz = u.z; u.hu = 1;
}
export function tickTunnel(w, u) {
  const T = u.tn, d = hyp(T.x - u.x, T.z - u.z); if (d > 0.35) { const v = 0.062; u.x += (T.x - u.x) / d * v; u.z += (T.z - u.z) / d * v; u.y = w.hAt(u.x, u.z); if ((w.t + u.id) % 7 === 0) w.fx('dirt', u.x, u.y, u.z); if ((w.t + u.id) % 30 === 0) w.sfx('dig', u.x, u.z, 0.5); return; }
  u.under = 0; w.fx('collapse', T.x, w.hAt(T.x, T.z), T.z, { w: 3, d: 3, h: 3 }); w.sfx('collapse', T.x, T.z); const done = new Set(); for (let z = -2; z <= 2; z++) for (let x = -2; x <= 2; x++) { if (x * x + z * z > 5) continue; const X = T.x + x, Z = T.z + z; if (!w.inside(X, Z, 1)) continue; const i = w.idx(X, Z); if (w.wk[i] && !w.friend(w.wown[i], u.pl)) w.hitWall(i, BAL.MINE.wall, u.pl); const b = w.occ[i] && w.bld(w.occ[i]); if (b && !done.has(b.id) && !w.friend(b.pl, u.pl)) { done.add(b.id); w.hitBld(b, BLD[b.t].tower || BLD[b.t].gate ? BAL.MINE.tower : BAL.MINE.other, u.pl); } }
  const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0) { u.x = n % w.N + 0.5; u.z = ((n / w.N) | 0) + 0.5; u.y = w.hAt(u.x, u.z); } u.tn = null; u.hx = u.x; u.hz = u.z; if (u.o?.k !== 'flee') u.o = u.oq.shift() || null; hurt(w, u, 25, -1);
}

// ---------- Sonderbefehle ----------
export function specialOrder(w, u, d, o, next) {
  switch (o.k) {
    case 'ladder': {
      if (!(w.nav.deck[o.i] > NO_DECK)) { const h = o.goal !== undefined ? breach(w, u, o.goal) : null; if (h === undefined) return setAnim(w, u, 'idle'); if (h && h.i >= 0 && w.nav.deck[h.i] > NO_DECK) o.i = h.i; else return next(w, u); } if (w.ladders.some(l => l.tx === o.i % w.N && l.tz === ((o.i / w.N) | 0)) && !o.up) { const N = w.N, j = [1, -1, N, -N, 2, -2, 2 * N, -2 * N].map(k => o.i + k).find(j => w.nav.deck[j] > NO_DECK && w.wk[j] && !w.ladders.some(l => l.tx === j % N && l.tz === ((j / N) | 0))); if (j === undefined) return next(w, u); o.i = j; o.g = undefined; }
      if (o.g === undefined || w.nav.solid[o.g]) { const s = slotFor(w, u, { i: o.i }, 1); if (s < 0) { if ((o.bad = (o.bad || 0) + 1) > 30) next(w, u); else { const h = breach(w, u, o.i + w.nav.S, { gate: 80, moat: 80 }); if (h && h.i >= 0 && w.nav.deck[h.i] > NO_DECK && w.wk[h.i]) o.i = h.i; setAnim(w, u, 'idle'); } return; } o.g = s; } const r = goNode(w, u, d, o.g, false); if (r === 'no') { o.g = undefined; if ((o.bad = (o.bad || 0) + 1) > 12) next(w, u); return; } if (r !== 'arrived') return;
      w.ladders.push({ id: w.nid++, k: 'ladder', x: o.g % w.N, z: (o.g / w.N) | 0, tx: o.i % w.N, tz: (o.i / w.N) | 0, up: 0.02, pl: u.pl, hp: 60 }); w.sfx('ladder', u.x, u.z); u.rm = 1; const p = w.pl[u.pl]; if (p) p.stats.lost += 0; return;
    }
    case 'crew': {
      const e = w.unit(o.id), b = e ? null : w.bld(o.id), E = e && UNITS[e.u]; if (e ? !E?.engine || e.dock : !BLD[b?.t]?.crew) return next(w, u); if (e) { e.cw ||= []; if (e.cw.length >= E.crew || (w.foe(e.pl, u.pl) && e.cw.length)) return next(w, u); if (hyp(e.x - u.x, e.z - u.z) < 1.7) { if (e.pl !== u.pl) { e.pl = u.pl; e.o = null; e.oq = []; e.aim = null; e.path = null; w.msg(u.pl, 'claimed', 1, e.x, e.z); } e.cw.push(u.id); u.crew = e.id; u.path = null; u.o = null; return; } if (goNode(w, u, d, nodeOf(w, e), true) === 'no') next(w, u); return; }
      if (b.pl !== u.pl || b.crew.length >= BLD[b.t].crew) return next(w, u); const n = w.idx(b.cx, b.cz) + w.nav.S; if (u.up && hyp(b.cx - u.x, b.cz - u.z) < 2.1) { b.crew.push(u.id); u.crew = b.id; u.path = null; u.o = null; return; } if (goNode(w, u, d, n, false) === 'no') { if ((o.bad = (o.bad || 0) + 1) > 6) { if (!(b.said > w.t)) { b.said = w.t + 600; w.msg(u.pl, 'noWay', 1, b.cx, b.cz); } next(w, u); } } return;
    }
    case 'build': { const b = w.bld(o.id); if (!b) return next(w, u); const near = ringOf(w, { b }).includes(w.idx(u.x, u.z)); if (!near) { if (o.g === undefined || w.nav.solid[o.g]) o.g = slotFor(w, u, { b }, 2); if (o.g < 0) { o.g = undefined; if ((o.bad = (o.bad || 0) + 1) > 40) next(w, u); return; } if (goNode(w, u, d, o.g, true) === 'no') next(w, u); return; } u.path = null; face(u, b.cx, b.cz); setAnim(w, u, 'hammer'); if ((w.t - u.at) % 16 === 7) w.sfx('hammer', u.x, u.z, 0.4); b.bp = (b.bp || 0) + 1 / UNITS[b.eng].crew; b.bw = w.t; if (!b.by.includes(u.id)) b.by.push(u.id); return; }
    case 'tunnel': {
      const b = o.b && w.bld(o.b), tx = b ? b.cx : o.i % w.N + 0.5, tz = b ? b.cz : ((o.i / w.N) | 0) + 0.5; if (o.b ? !b : !w.wk[o.i]) return next(w, u); const q = hyp(tx - u.x, tz - u.z); if (q > 23) { const k = 21 / q, /* ausser Bogenweite */ n = w.nav.nearest(tx + (u.x - tx) * k, tz + (u.z - tz) * k, u.pl, nodeOf(w, u), 9); if (n < 0 || goNode(w, u, d, n, true) === 'no') next(w, u); else if (hyp(u.x - n % w.N, u.z - ((n / w.N) | 0)) < 1.2) o.near = 1; if (!o.near) return; }
      for (let s = 0; s <= q; s += 0.5) { const i = w.idx(u.x + (tx - u.x) * s / q, u.z + (tz - u.z) * s / q); if (w.moat[i] === 2 || w.map.ter[i] === TER.DEEP) { w.msg(u.pl, 'tunnelWet', 1, u.x, u.z); return next(w, u); } } if (q < 3.5) { const n = w.nav.nearest(tx + (u.x - tx) / q * 7, tz + (u.z - tz) / q * 7, u.pl, nodeOf(w, u), 6); if (n >= 0 && !o.back) { o.back = 1; u.path = null; o.bn = n; } if (o.bn && goNode(w, u, d, o.bn, false) !== 'arrived' && q < 6) return; } if (!o.dig) { o.dig = 1; setAnim(w, u, 'dig'); u.path = null; } if (o.dig++ < 45) { face(u, tx, tz); setAnim(w, u, 'dig'); if (o.dig % 12 === 0) { w.fx('dirt', u.x, u.y, u.z); w.sfx('dig', u.x, u.z, 0.5); } return; } u.under = 1; u.tn = { x: tx, z: tz }; u.path = null; return;
    }
    case 'ignite': { const q = hyp(o.x - u.x, o.z - u.z); if (q > (d.rng || 7)) { if (goNode(w, u, d, w.idx(o.x, o.z), true) === 'no') next(w, u); return; } u.path = null; face(u, o.x, o.z); if (u.cd > 0) return; u.cd = d.rcd || 20; u.anim = d.rtype === 'arrow' ? 'shoot' : 'throw'; u.at = w.t; shoot(w, u, { k: d.rtype === 'arrow' ? 'arrow' : 'fire', dmg: 0, x: o.x, z: o.z, fire: 1, bd: 1 }); w.sfx('bow', u.x, u.z, 0.5); return next(w, u); }
    case 'flick': return tickFlick(w, u, d, next); // Notschanze bauen
    default: next(w, u);
  }
}
export function siegeAttack(w, u, d, T, k) { // passender Sonderbefehl beim Rechtsklick auf Mauer oder Gebaeude
  const N = w.N; if (T.i !== undefined && w.nav.deck[T.i] > NO_DECK && (u.u === 'ladder' || u.u === 'belfry')) { let i = T.i; if (k) { const seq = []; for (let s = 1; s < 14; s++) for (const m of [s, -s, s * N, -s * N]) if (w.wk[T.i + m] > 1 && !w.friend(w.wown[T.i + m], u.pl)) seq.push(T.i + m); i = seq[(k * 2 - 1) % Math.max(1, seq.length)] ?? T.i; } return u.u === 'ladder' ? { k: 'ladder', i } : { k: 'dock', i }; }
  if (u.u === 'sapper') { if (T.b && !(BLD[T.b.t].tower || BLD[T.b.t].gate || BLD[T.b.t].cost.stone > 8)) return null; return T.b ? { k: 'tunnel', b: T.b.id } : { k: 'tunnel', i: T.i }; } return null;
}
// „Leiter anlegen“ mit Fußvolk: gemeinsam zum Leiterfuß. Das normale
// Nachrücken (nach) führt erst auf die Krone, wenn ein Aufstieg offen ist.
function leiterGeleit(w, c, us, leitern, put) {
  if (c.heer || w.pl[c.pl]?.ai || us.length === leitern.length) return;
  const fuss = us.filter(u => {
    if (u.up || u.lk || u.o?.k === 'flee' || !tauglich(u) || gattung(u) !== 'fuss' || !(UNITS[u.u].bdmg > 1)) return false;
    const v = verbandVon(w, u);
    return !v || !wankt(v);
  });
  if (!fuss.length) return;
  const ziele = [];
  for (const [u, o] of leitern) {
    const g = slotFor(w, u, { i: o.i }, 1);
    if (g >= 0) ziele.push({ o, g });
  }
  if (!ziele.length) return;
  const geleit = [];
  for (const [k, u] of fuss.entries()) {
    const { o, g } = ziele[k % ziele.length];
    if (w.nav.reach(nodeOf(w, u), g, c.pl)) geleit.push({ u, g, i: o.i });
  }
  if (!geleit.length) return;
  const spd = Math.min(UNITS.ladder.spd, ...geleit.map(({ u }) => UNITS[u.u].spd));
  for (const { o } of ziele) o.spd = spd;
  for (const { u, g, i } of geleit) put(u, { k: 'amove', n: g, nach: w.nav.S + i, spd });
}

export function siegeOrder(w, c, us, put) {
  const no = why => ({ ok: false, why }), i = c.w ? c.w[1] * w.N + c.w[0] : -1; switch (c.o) {
    case 'ladder': {
      const L = us.filter(u => u.u === 'ladder');
      if (!L.length) return no('Dafür brauchst du Leiterträger');
      if (!(w.nav.deck[i] > NO_DECK)) return no('Leitern lehnen am besten an einer Mauer');
      const leitern = L.map((u, k) => [u, siegeAttack(w, u, UNITS.ladder, { i }, k)]);
      if (w.foe(c.pl, w.wown[i])) leiterGeleit(w, c, us, leitern, put);
      for (const [u, o] of leitern) put(u, o);
      return { ok: true };
    }
    case 'dock': { const L = us.filter(u => u.u === 'belfry'); if (!L.length) return no('Dafür brauchst du ein Ebenhoch'); if (!(w.nav.deck[i] > NO_DECK)) return no('Das Ebenhoch braucht eine Mauer'); L.forEach((u, k) => put(u, siegeAttack(w, u, UNITS.belfry, { i }, k))); return { ok: true }; }
    case 'tunnel': { const L = us.filter(u => u.u === 'sapper'), B = c.b && w.bld(c.b); if (!L.length) return no('Dafür brauchst du Stollengräber'); if (c.b ? !B || !w.foe(c.pl, B.pl) || !(BLD[B.t].tower || BLD[B.t].gate || BLD[B.t].cost.stone > 8) : !w.wk[i] || !w.foe(c.pl, w.wown[i])) return no('Stollen lohnen sich nur unter feindlichem Mauerwerk'); L.forEach(u => put(u, c.b ? { k: 'tunnel', b: c.b } : { k: 'tunnel', i })); return { ok: true }; }
    case 'crew': {
      const L = us.filter(u => u.u === 'engineer'), T = c.tg && w.unit(c.tg), B = !T && w.bld(c.b || c.tg);
      if (!L.length) return no('Dafür brauchst du Rüstmeister');
      if (T ? !UNITS[T.u]?.engine : !BLD[B?.t]?.crew || B.pl !== c.pl) return no('Hier gibt es nichts zu bedienen');
      if (T && !c.q && T.pl === c.pl && T.cw?.length >= UNITS[T.u].crew) return no('Die Mannschaft ist schon vollständig');
      L.forEach(u => put(u, { k: 'crew', id: (T || B).id }));
      return { ok: true };
    }
    case 'build': { const L = us.filter(u => u.u === 'engineer'), B = w.bld(c.b); if (!L.length) return no('Dafür brauchst du Rüstmeister'); if (B?.t !== 'siegetent' || B.pl !== c.pl) return no('Hier wird kein Gerät gebaut'); L.forEach(u => put(u, { k: 'build', id: c.b })); return { ok: true }; }
    case 'ignite': { const L = us.filter(u => (u.fa > w.t || u.u === 'firebug')); if (!L.length) return no('Dafür braucht es Bogenschützen an einem Feuerkorb'); if (c.x === undefined || c.z === undefined) return no('Wohin denn?'); put(L[0], { k: 'ignite', x: c.x, z: c.z }); return { ok: true }; }
  } return no('Unbekannter Befehl');
}
export function siegeCmd(w, p, c) {
  const no = why => ({ ok: false, why }); switch (c.t) {
    case 'engine': {
      const d = UNITS[c.e]; if (!d?.engine) return no('Unbekannt'); if (c.x === undefined || c.z === undefined) return no('Wohin damit?'); const L = (c.ids || []).map(i => w.unit(i)).filter(u => u && u.u === 'engineer' && u.pl === p.id && !u.crew); if (L.length < d.crew) return no(d.crew === 1 ? 'Dafür brauchst du einen freien Rüstmeister' : `Dafür brauchst du ${d.crew} freie Rüstmeister`); if (p.gold < d.gold) return no('Es fehlt Gold'); if (p.goods.wood < d.wood) return no('Es fehlt Holz'); const x = Math.round(c.x) - 1, z = Math.round(c.z) - 1, why = w.canBuild(p.id, 'siegetent', x, z, 0, { free: true }); if (why) return no(why);
      p.gold -= d.gold; p.goods.wood -= d.wood; const b = w.place('siegetent', p.id, x, z, 0, { free: true, done: true }); b.eng = c.e; b.bp = 0; b.bw = w.t; b.by = []; w.sfx('place_wood', b.cx, b.cz); for (const u of L.slice(0, d.crew)) { u.o = { k: 'build', id: b.id }; u.oq = []; u.path = null; u.tg = 0; } return { ok: true, id: b.id };
    }
    case 'trap': { const b = w.bld(c.id); if (!b || b.pl !== p.id) return no('Nicht deins'); if (b.t === 'logs') return rollLogs(w, b) ? { ok: true } : no('Die Stämme werden noch gestapelt'); if (b.t === 'kennel') return dogs(w, b) ? { ok: true } : no('Die Hunde ruhen sich aus'); return no('Nicht möglich'); }
    case 'target': { const b = w.bld(c.id); if (!b || b.pl !== p.id || !BLD[b.t].engine) return no('Kein Geschütz'); b.mt = c.tg && w.foe(p.id, w.unit(c.tg)?.pl ?? p.id) ? c.tg : 0; return { ok: true }; }
    case 'reload': { const u = w.unit(c.id), d = u && UNITS[u.u]; if (!u || u.pl !== p.id || !d?.ammo) return no('Nicht möglich'); if (u.ammo >= d.ammo) return no('Schon voll beladen'); if (p.goods.stone < 8) return no('Es fehlt Stein (8)'); p.goods.stone -= 8; u.ammo = Math.min(d.ammo, u.ammo + d.ammo / 2); w.sfx('stock', u.x, u.z); return { ok: true }; }
    case 'ignite': { if (c.x === undefined || c.z === undefined) return no('Wohin denn?'); let best = null, bd = 1e9; for (const u of w.units) if (u.pl === p.id && u.mil && (u.fa > w.t || u.u === 'firebug')) { const q = hyp(u.x - c.x, u.z - c.z); if (q < bd) { bd = q; best = u; } } if (!best) return no('Dafür braucht es Bogenschützen an einem Feuerkorb'); if (bd > 24) return no('Zu weit weg für einen Brandpfeil'); best.o = { k: 'ignite', x: c.x, z: c.z }; best.path = null; best.cd = 0; return { ok: true }; }
  } return null;
}

// ---------- Pechfeuer ----------
export function igniteTile(w, i, by) { if (!w.pitch[i]) return; w.pitch[i] = 0; const x = i % w.N, z = (i / w.N) | 0; w.emit('wall', { x, z }); w.fires.push({ x: x + 0.5, z: z + 0.5, y: w.hAt(x + 0.5, z + 0.5), t: w.t + 130, b: w.t, k: 'pitch', i, pl: by }); if (w.fires.length % 5 === 1) w.sfx('fire_start', x, z); }
function tickFires(w) {
  for (const f of w.fires) { if (f.i !== undefined && !f.s && w.t - f.b > 4) { f.s = 1; const x = f.i % w.N, z = (f.i / w.N) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (w.inside(x + a, z + b, 1)) igniteTile(w, (z + b) * w.N + x + a, f.pl); } if (w.t % 5 === 0) { for (const u of w.near(f.x, f.z, 0.85)) if (!u.up && !u.under && u.u !== 'wild') { if (UNITS[u.u]?.engine) entzuende(w, u, 0.05); hurt(w, u, 13 * (MULT.fire[armorOf(u)] ?? 1), f.pl === u.pl ? -1 : f.pl); } } }
  if (w.fires.length) w.fires = w.fires.filter(f => f.t > w.t);
}
// ---------- Fallen ----------
function dogs(w, b) { if (b.cdT > w.t) return false; b.cdT = w.t + 1100; w.sfx('dogs', b.cx, b.cz); const [x, z] = w.door(b); for (let i = 0; i < 3; i++) { const u = w.addSoldier('hound', b.pl, x + (i % 2) * 0.7, z + (i >> 1) * 0.6); u.st = 'attack'; u.kb = b.id; u.life = w.t + 480; } return true; }
function rollLogs(w, b) { if (b.cdT > w.t || b.prog < 1) return false; b.cdT = w.t + 900; const s = [[0, 1], [1, 0], [0, -1], [-1, 0]][b.rot]; w.sfx('logs', b.cx, b.cz); for (let i = -1; i <= 1; i++) (w.rolls ||= []).push({ id: w.nid++, g: b.id, x: b.cx + s[0] * 0.8, z: b.cz + s[1] * 0.8, dx: s[0], dz: s[1], w: i, v: 3.2, t: w.t + 62 + i * 5, pl: b.pl, hit: [], r: 0 }); return true; }
function tickRolls(w) { if (!w.rolls?.length) return; for (const r of w.rolls) { const h0 = w.hAt(r.x, r.z), x = r.x + r.dx * r.v / 10, z = r.z + r.dz * r.v / 10; if (!w.inside(x, z, 2) || (w.nav.solid[w.idx(x, z)] && w.nav.solid[w.idx(x, z)] !== 2)) { r.t = 0; const b = w.occ[w.idx(x, z)] && w.bld(w.occ[w.idx(x, z)]); if (b && w.foe(b.pl, r.pl)) w.hitBld(b, 60, r.pl); w.fx('chips', r.x, h0 + 0.3, r.z); continue; } r.v = Math.max(1.4, Math.min(7, r.v + (h0 - w.hAt(x, z)) * 2.4 - 0.05)); r.x = x; r.z = z; r.r += r.v / 10; for (const u of w.near(x, z, 1.5)) if (u.mil && !u.up && w.foe(u.pl, r.pl) && !w.rolls.some(q => q.g === r.g && q.hit.includes(u.id))) { r.hit.push(u.id); hurt(w, u, 95 * (UNITS[u.u].engine ? 0.8 : 1), r.pl); w.sfx('hit', u.x, u.z); } } w.rolls = w.rolls.filter(r => r.t > w.t); }
function tickTraps(w) {
  const blds = w.blds;
  for (let i = 0; i < blds.length; i++) { const b = blds[i]; if (!b) continue; const d = BLD[b.t]; if (!d.trap || b.prog < 1 || b.gone) continue;
    if (d.trap === 'pit') {
      const hit = w.someNear(b.cx, b.cz, 0.62, u => u.mil && !u.up && !u.under && w.foe(u.pl, b.pl) && !UNITS[u.u].beast ? (hurt(w, u, UNITS[u.u].engine ? 90 : 260, b.pl), true) : false);
      if (hit) { w.fx('dust', b.cx, b.y, b.cz, { w: 1, d: 1 }); w.sfx('pit', b.cx, b.cz); w.remove(b, 'fall'); i--; }
    } else if (d.trap === 'dogs' && !(b.cdT > w.t)) {
      let n = 0; w.forNear(b.cx, b.cz, 13, u => { if (u.mil && !u.up && !u.under && w.foe(u.pl, b.pl) && !UNITS[u.u].engine) n++; }); if (n) dogs(w, b);
    } else if (d.trap === 'logs' && !(b.cdT > w.t) && b.auto !== 0) {
      const s = [[0, 1], [1, 0], [0, -1], [-1, 0]][b.rot]; let n = 0; w.forNear(b.cx + s[0] * 5, b.cz + s[1] * 5, 4.5, u => { if (u.mil && !u.up && !u.under && w.foe(u.pl, b.pl)) n++; }); if (n >= 3) rollLogs(w, b);
    }
  }
}
// ---------- Turmgeschuetze und Kessel ----------
function tickMounted(w, b, d) {
  b.crew = b.crew.filter(id => { const q = w.unit(id); return q && q.hp > 0 && q.crew === b.id; }); if (b.cd > 0) b.cd--; if (!b.crew.length) return; const f = b.crew.length / d.crew;
  if (b.t === 'oil') { if (b.cd > 0 || w.t % 5) return; let n = 0, X = 0, Z = 0, e = 0; for (const u of w.near(b.cx, b.cz, 2.9)) if (u.mil && !u.under && w.foe(u.pl, b.pl) && u.y < b.y - 1) { n++; X += u.x; Z += u.z; if (UNITS[u.u].engine) e++; } if (n < 2 && !e) return; const p = w.pl[b.pl]; if (!p || p.goods.pitch < 1) { if (!(b.said > w.t)) { b.said = w.t + 500; w.msg(b.pl, 'noPitch', 2, b.cx, b.cz); } return; } p.goods.pitch--; b.cd = 85; b.sh = w.t; X /= n; Z /= n; b.yaw = Math.atan2(X - b.cx, Z - b.cz); w.fx('oil', X, w.hAt(X, Z), Z, { from: [b.cx, b.y + 0.6, b.cz] }); w.sfx('oil', b.cx, b.cz); for (const u of w.near(X, Z, 2)) if (!u.up && u.u !== 'wild') hurt(w, u, 105 * (MULT.fire[armorOf(u)] ?? 1) * (UNITS[u.u]?.engine ? 0.7 : 1), b.pl); w.fires.push({ x: X, z: Z, y: w.hAt(X, Z), t: w.t + 45, b: w.t, k: 'oil', pl: b.pl }); const i = w.idx(X, Z); if (w.pitch[i]) igniteTile(w, i, b.pl); return; }
  const M = MOUNTED[d.engine], R = turmweite(w, b, M); let t = b.tg && w.unit(b.tg); if (t && (t.hp <= 0 || !t.mil || t.under || hyp(t.x - b.cx, t.z - b.cz) > R || hyp(t.x - b.cx, t.z - b.cz) < M.minRng)) t = null; const man = b.mt && w.unit(b.mt); if (man && man.mil && hyp(man.x - b.cx, man.z - b.cz) <= R) t = man;
  if ((w.t + b.id) % 12 === 0 && !(man && t === man)) { let bs = -1e9; t = null; for (const u of w.near(b.cx, b.cz, R)) { if (!u.mil || u.under || !w.foe(u.pl, b.pl)) continue; const q = hyp(u.x - b.cx, u.z - b.cz); if (q < M.minRng) continue; const e = UNITS[u.u].engine; let s = -q * 0.5; if (d.engine === 'ballista') s += e ? (u.u === 'mantlet' ? 5 : 60) + (u.u === 'trebuchet' || u.u === 'catapult' ? 14 : 0) : u.hp * 0.12 + (UNITS[u.u].armor === 'plate' ? 8 : 0); else { let c = 0; for (const o of w.near(u.x, u.z, 2.4)) if (o.mil && w.foe(o.pl, b.pl)) c++; s += c * 8 - 20; } if (s > bs) { bs = s; t = u; } } }
  b.tg = t ? t.id : 0; if (!t) return; const ok = turn(b, Math.atan2(t.x - b.cx, t.z - b.cz), 0.09); if (!ok || b.cd > 0) return; b.cd = Math.round(M.rcd / f); b.sh = w.t; const s = { id: b.id, pl: b.pl, x: b.cx, y: b.y, z: b.cz, up: 1 }; if (d.engine === 'ballista') { shoot(w, s, { k: 'spear', dmg: M.rdmg * (UNITS[t.u].engine ? M.vsEngine : MULT.bolt[armorOf(t)] ?? 1), tg: t.id, ve: 1, h: 0.9 }); w.sfx('ballista', b.cx, b.cz); } else { shoot(w, s, { k: 'rocks', dmg: M.rdmg, bd: M.bdmg, sp: M.splash, x: t.x, z: t.z, y: t.y, tg: 0, err: 1.4, h: 1.2, ve: M.vsEngine }); w.sfx('mangonel', b.cx, b.cz); }
}
// Ist der Sturm abgeschlagen und seit 15 Sekunden niemand mehr da, der hinaufwollte, werfen die Burgleute die Leiter um
const verwaist = (w, l, i) => { if (!w.foe(l.pl, w.wown[i])) return false; l.leer = w.near(l.tx + 0.5, l.tz + 0.5, 14).some(u => u.mil && u.hp > 0 && w.friend(u.pl, l.pl)) ? 0 : (l.leer || 0) + 1; return l.leer > 15; };
// ---------- Takt ----------
// Einmal je Sekunde: Wie fest drücken die Verteidiger gegen die Leiter, wie schwer hängt sie voll? (ENGE.STOSS) → der Mann, der sie umwirft, sonst null
function stoss(w, l) {
  const E = SCHLACHT.ENGE.STOSS, x = l.tx + 0.5, z = l.tz + 0.5, unten = w.near(l.x + 0.5, l.z + 0.5, 12).some(v => v.mil && v.hp > 0 && w.friend(v.pl, l.pl)), fuss = l.z * w.N + l.x, kopf = w.nav.S + l.tz * w.N + l.tx;
  const D = w.near(x, z, E.weit).filter(u => u.up && !u.lk && u.hp > 0 && !u.rm && w.foe(u.pl, l.pl) && UNITS[u.u] && (UNITS[u.u].can?.includes('push') || !unten) && !w.near(u.x, u.z, E.frei).some(q => q.mil && q.up && q.hp > 0 && w.foe(u.pl, q.pl)));
  const last = D.length ? w.near(l.x + 0.5, l.z + 0.5, 1.5).filter(q => q.lk === 2 && q.path && (q.ls === fuss || q.ls === kopf)).length * E.last : 0, k = D.length - last;
  if (k <= 0) { if (l.st) l.st = Math.max(0, l.st - E.zurueck); return null; } l.st = (l.st || 0) + k; for (const u of D) { u.anim = 'stab'; u.at = w.t; face(u, l.x + 0.5, l.z + 0.5); } return l.st >= E.bis ? D[0] : null;
}
export function tickSiege(w) {
  const T = w.t; // Leitern und Ebenhochs
  if (w.ladders.length) { let ch = false; for (const l of w.ladders) { const i = l.tz * w.N + l.tx; if (!(w.nav.deck[i] > NO_DECK) || (l.e && !w.unit(l.e)) || w.nav.solid[l.z * w.N + l.x]) { l.gone = 1; ch = true; const e = l.e && w.unit(l.e); if (e) e.dock = null; continue; } if (l.up < 1) { l.up = Math.min(1, l.up + 0.04); if (l.up >= 1) { ch = true; if (l.k === 'ladder') w.sfx('ladder_hit', l.tx + 0.5, l.tz + 0.5); } continue; }
      if (l.k === 'ladder' && T % 10 === l.id % 10) { const u = stoss(w, l); if (u) { /* mit dem Spieß jederzeit, ist unten niemand mehr, macht es jeder */ l.gone = 1; ch = true; face(u, l.x + 0.5, l.z + 0.5); w.emit('leiter', { id: l.id, was: 'stoss', x: l.x, z: l.z, tx: l.tx, tz: l.tz, h: w.top[l.tz * w.N + l.tx] - w.hAt(l.x + 0.5, l.z + 0.5), pl: l.pl }); const fuss = l.z * w.N + l.x; for (const q of w.near(l.x + 0.5, l.z + 0.5, 1.5)) if (q.lk === 2 && q.path && (q.ls === fuss || q.ls === w.nav.S + i) && q.y > w.hAt(l.x + 0.5, l.z + 0.5) + 0.5) { q.path = null; q.up = 0; q.lk = 0; q.lift = 0; q.x = l.x + 0.5; q.z = l.z + 0.5; q.y = w.hAt(q.x, q.z); hurt(w, q, 45, u.pl); } w.fx('dust', l.x + 0.5, w.hAt(l.x + 0.5, l.z + 0.5), l.z + 0.5); w.sfx('ladder', l.x, l.z); }
        if (!l.gone && verwaist(w, l, i)) { l.gone = 1; ch = true; w.emit('leiter', { id: l.id, was: 'stoss', x: l.x, z: l.z, tx: l.tx, tz: l.tz, h: w.top[i] - w.hAt(l.x + 0.5, l.z + 0.5), pl: l.pl }); w.fx('dust', l.x + 0.5, w.hAt(l.x + 0.5, l.z + 0.5), l.z + 0.5); w.sfx('ladder', l.x, l.z); } } } if (ch) { w.ladders = w.ladders.filter(l => !l.gone); w.nav.touch(); } }
  if (w.fires.length) tickFires(w); tickRolls(w); if (T % 3 === 0) tickTraps(w);
  const blds = w.blds;
  for (let bi = 0; bi < blds.length; bi++) { const b = blds[bi]; if (!b || b.gone) continue; if (b.att && b.prog >= 1 && BLD[b.t].crew) { tickMounted(w, b, BLD[b.t]); if (T % 25 === b.id % 25 && b.crew.length < BLD[b.t].crew) { let best = null, bd = 60; for (const u of w.units) if (u.u === 'engineer' && u.pl === b.pl && !u.crew && !u.o && u.st !== 'hold' && u.hp > 0) { const q = hyp(u.x - b.cx, u.z - b.cz); if (q < bd) { bd = q; best = u; } } if (best) { best.o = { k: 'crew', id: b.id }; best.path = null; } } }
    else if (b.t === 'siegetent') { const d = UNITS[b.eng]; if (b.bp >= d.build) { const by = b.by, x = b.cx, z = b.cz, pl = b.pl; w.remove(b, 'done'); bi--; const u = w.addSoldier(b.eng, pl, x, z); u.cw = []; u.ammo = d.ammo || 0; u.yaw = 0; u.st = 'defend'; const f = w.pl[pl]; if (f) { let e = null, q = 1e9; for (const o of w.blds) if (w.foe(o.pl, pl)) { const g = (o.cx - x) ** 2 + (o.cz - z) ** 2; if (g < q) { q = g; e = o; } } if (e) u.yaw = Math.atan2(e.cx - x, e.cz - z); } for (const id of by) { const c = w.unit(id); if (c && c.hp > 0 && c.o?.k === 'build' && c.o.id === b.id) { c.o = null; c.path = null; if (u.cw.length < d.crew) { u.cw.push(c.id); c.crew = u.id; } } } w.emit('engine', { id: u.id }); w.msg(pl, 'engineReady', 1, x, z, b.eng); w.sfx('repair', x, z); } else if (T - b.bw > 900) { const p = w.pl[b.pl]; if (p) { p.gold += d.gold; p.goods.wood += d.wood; } w.remove(b); bi--; } } }
  for (const u of w.units) if (u.u === 'hound' && u.life < T) { const b = w.bld(u.kb); if (!b) { u.rm = 1; continue; } if (!u.o) { u.o = { k: 'move', n: w.idx(...w.door(b)) }; u.path = null; u.st = 'hold'; } if (hyp(u.x - b.cx, u.z - b.cz) < 3 || T > u.life + 400) u.rm = 1; }
}
