// Bei der Kaserne: Waffenuebung von selbst, Unterricht in einer Kampfschule gegen Lehrgeld. Felder je Einheit: Kopf von drill.js
import { UNITS } from '../data/units.js';
import { XP, DRILL, FEE, SCHOOLS, IMPACT, school } from '../data/drill.js';
import { hyp } from './unit.js';
import { setAnim, nodeOf } from './move.js';
import { face, goNode, spots, swing } from './army.js';
import { gain, story } from './drill-rolle.js';

const act = (w, u, a) => { u.anim = a; u.at = w.t; };

// ---------- Unterricht bei der Kaserne ----------
const lehrt = b => b.t === 'barracks' && b.prog >= 1 && !(b.burn > 0);
export function quarters(w, pl, x, z) { let b = null, bd = 1e9; for (const q of w.blds) if (q.pl === pl && lehrt(q)) { const e = hyp(q.cx - x, q.cz - z); if (e < bd) { bd = e; b = q; } } return b; }
const feind = (w, pl, x, z, r) => { for (const u of w.near(x, z, r)) if (u.mil && w.foe(u.pl, pl)) return true; return false; };
// Kann gerade ueberhaupt unterrichtet werden? '' = ja, sonst der Grund
export function closed(w, pl, x, z) { if (w.pl[pl]?.locked?.includes('drill')) return 'In dieser Mission nicht verfügbar'; const b = quarters(w, pl, x, z); return !b ? 'Dafür brauchst du eine Kaserne' : feind(w, pl, b.cx, b.cz, DRILL.foe) ? 'Feinde sind zu nah an der Kaserne' : ''; }
// Was kostet diese Schule fuer diese Einheit? { gold, t, why } – why '' = moeglich
export function lesson(w, u, s) {
  const p = w.pl[u.pl], S = school(u.u, s), G = u.gr || 0, gold = u.dp === s ? 0 : Math.max(1, Math.round((FEE[u.u] || 0) * DRILL.rebate[G])), t = u.dp === s && u.dl ? u.dl : Math.round(DRILL.time * DRILL.rebate[G]);
  const why = !S ? 'Diese Truppe kennt keine Kampfschule' : p?.locked?.includes('drill') ? 'In dieser Mission nicht verfügbar' : u.sc === s ? 'Kann das schon' : G < 1 ? 'Noch nicht erprobt: erst kämpfen oder bei der Kaserne üben' : u.crew || u.under || u.dock ? 'Ist gerade beschäftigt' : p.gold < gold ? 'Es fehlt Gold' : ''; return { gold, t, why };
}
export function drillCmd(w, p, c) { // { t: 'drill', ids, s: 1 | 2 } → { ok, n, gold, late: Zahl der noch nicht Erprobten }
  if (c.t !== 'drill') return null; const no = why => ({ ok: false, why }), s = c.s | 0, L = (c.ids || []).map(i => w.unit(i)).filter(u => u && u.mil && u.pl === p.id && u.hp > 0 && !u.rm && SCHOOLS[u.u]?.[s - 1]); if (!L.length) return no('Diese Truppe kennt keine Kampfschule'); const x0 = L.reduce((a, u) => a + u.x, 0) / L.length, z0 = L.reduce((a, u) => a + u.z, 0) / L.length, zu = closed(w, p.id, x0, z0), b = quarters(w, p.id, x0, z0); if (zu) return no(zu);
  const go = []; let gold = 0, late = 0, why = ''; L.sort((a, q) => q.gr - a.gr || a.id - q.id); for (const u of L) { const q = lesson(w, u, s); if (q.why) { if (u.gr < 1) late++; if (!why || q.why === 'Es fehlt Gold') why = q.why; continue; } p.gold -= q.gold; gold += q.gold; u.dp = s; u.dl = q.t; go.push(u); } if (!go.length) return no(why || 'Niemand kann gerade lernen');
  const [dx, dz] = w.door(b), dir = Math.atan2(dx - b.cx, dz - b.cz), P = spots(w, p.id, dx + Math.sin(dir) * 3.2, dz + Math.cos(dir) * 3.2, go.length, 0, nodeOf(w, go[0]), dir); go.forEach((u, i) => { const n = P[i] ?? P[0]; u.o = { k: 'drill', s, b: b.id, n, p: go[i ^ 1]?.id || 0 }; u.oq = []; u.path = null; u.tg = 0; u.stk = 0; u.pw = 0; u.fill = -1; u.cl = null; u.hx = n % w.N + 0.5; u.hz = ((n / w.N) | 0) + 0.5; u.hu = 0; }); w.sfx('fanfare', b.cx, b.cz, 0.3); return { ok: true, n: go.length, gold, late };
}
export function drillOrder(w, u, d, o, next) {
  const b = w.bld(o.b); if (!b) return next(w, u); if ((w.t + u.id) % 9 === 0 && feind(w, u.pl, u.x, u.z, 9)) return next(w, u); // Unterricht faellt aus, bezahlt bleibt bezahlt
  if (!o.da) { const r = goNode(w, u, d, o.n, true); if (r === 'arrived' || (r === 'no' && hyp(u.x - b.cx, u.z - b.cz) < 11)) { o.da = w.t; u.path = null; } else if (r === 'no') return next(w, u); else if (r !== 'moving') { setAnim(w, u, 'idle'); if ((o.bad = (o.bad || 0) + 1) > 160) return next(w, u); } return; }
  u.dl--; const q = o.p && w.unit(o.p); exercise(w, u, d, q && q.o?.k === 'drill' && q.o.da ? q : null, b, o.s); if (u.dl > 0) return; u.sc = o.s; u.dp = 0; u.dl = 0; u.bn = 0; u.ri = 0; story(w, u, 'schule', school(u.u, u.sc).n); w.fx('levelup', u.x, u.y, u.z, { s: 0.7 }); w.emit('rise', { id: u.id, pl: u.pl, gr: u.gr, sc: u.sc }); const p = w.pl[u.pl]; if (!(p.seen.drilled > w.t)) { p.seen.drilled = w.t + 80; w.msg(u.pl, 'drilled', 1, u.x, u.z, { u: u.u, s: u.sc }); } act(w, u, 'salute'); next(w, u);
}
// Uebung: zu zweit im Wechsel Hieb und Abwehr, Schuetzen auf die Scheibe im Kasernenhof, sonst Handgriffe fuer sich. s = Schule, die gerade gelehrt wird
function exercise(w, u, d, q, b, s) {
  const S = school(u.u, s || u.sc), B = S?.blow, T = 24, k = (w.t + (q ? Math.min(u.id, q.id) : u.id) * 5) % T;
  if (d.rng && b) { const c = Math.cos(b.rot * Math.PI / 2), i = Math.sin(b.rot * Math.PI / 2), X = b.cx + 1.95 * c + 0.4 * i, Z = b.cz - 1.95 * i + 0.4 * c; face(u, X, Z); const P = d.rtype === 'bolt' ? 58 : 36, j = (w.t + u.id * 7) % P, n = B?.throw || (d.rtype === 'javelin' ? 4 : 0); if (j === 0) act(w, u, d.rtype === 'bolt' ? 'xshoot' : d.rtype === 'arrow' ? 'shoot' : 'throw'); else if (j === 9 && d.rtype === 'bolt') setAnim(w, u, 'xload'); else if (j > 20 && d.rtype === 'arrow') setAnim(w, u, 'aim'); if (j === n && d.rtype !== 'fire') { const e = hyp(X - u.x, Z - u.z); w.emit('proj', { id: d.rtype, a: [u.x, u.y + 0.8, u.z], b: [X, b.y + 0.75, Z], t: Math.max(2, Math.round(e / 2.2)), fire: 0 }); w.sfx(d.rtype === 'bolt' ? 'xbow' : d.rtype === 'arrow' ? 'bow' : 'throw', u.x, u.z, 0.2); } return; }
  if (u.u === 'medic' || u.u === 'banner') { if (k === 0) act(w, u, u.u === 'medic' ? 'bless' : 'salute'); return; } if (q) face(u, q.x, q.z); const r = ((w.t + (q ? Math.min(u.id, q.id) : u.id) * 5) / T) | 0, dran = !q || ((r & 1) === (u.id < q.id ? 0 : 1)), a = B?.hew ? (r % 6 > 3 ? 'hew2' : 'hew') : swing[d.type] || 'smash', n = B?.[a] ?? IMPACT.slot[u.u] ?? IMPACT[a] ?? 3;
  if (dran && k === 0) act(w, u, a); else if (!dran && k === n) { act(w, u, 'parry'); w.sfx('clash', u.x, u.z, 0.22); } else if (w.t - u.at > 10) setAnim(w, u, 'guard');
}
// Wer ohne Auftrag bei der Kaserne steht, uebt von selbst und wird mit der Zeit erprobt. true = beschaeftigt
export function practice(w, u, d) {
  if (u.st === 'hold' || u.up || u.u === 'lord' || u.vip || d.beast || !d.gold) { if (u.sp) u.sp = 0; return false; } const p = w.pl[u.pl]; if (!p) return false; if ((w.t + u.id) % 20 === 0) { u.sp = 0; if (w.t - (p.seen.alarm || -999) < 300) return false; const b = quarters(w, u.pl, u.x, u.z); if (!b || hyp(b.cx - u.x, b.cz - u.z) > DRILL.near) return false; if (w.t - (b.uT || -99) >= 20) { b.uT = w.t; b.un = b.uv = 0; } const feld = u.gr < 1 ? 'un' : 'uv', grenz = u.gr < 1 ? DRILL.practice : DRILL.show; if ((b[feld] || 0) >= grenz) return false; b[feld] = (b[feld] || 0) + 1; u.sp = b.id; }
  const b = u.sp && w.bld(u.sp); if (!b) return false; let q = null; if (!d.rng && u.u !== 'medic' && u.u !== 'banner') { q = u.sq && w.unit(u.sq); if (!q || q.hp <= 0 || q.o || q.path || !q.sp || q.sq !== u.id || hyp(q.x - u.x, q.z - u.z) > 1.9) { q = null; u.sq = 0; if ((w.t + u.id) % 7 === 0) { let bd = 1.75; for (const c of w.near(u.x, u.z, 1.75)) if (c !== u && c.mil && c.pl === u.pl && c.sp && !c.sq && !c.o && !c.path && !UNITS[c.u].rng && c.u !== 'medic' && c.u !== 'banner') { const e = hyp(c.x - u.x, c.z - u.z); if (e < bd) { bd = e; q = c; } } if (q) { u.sq = q.id; q.sq = u.id; } } } }
  exercise(w, u, d, q, b, 0); if (u.gr < 1 && u.xp < XP.practiceMax) gain(w, u, XP.practice); return true;
}
