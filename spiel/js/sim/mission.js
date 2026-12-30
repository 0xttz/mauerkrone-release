// Missionen: Ziele, Bedingungen, Ausloeser. Alles rein beschreibend, damit es sich mit dem Spielstand speichern laesst.
// Initialize the registry before events can load the world and register mission extensions.
import { MEHR } from './mission-registry.js';
import { schutzbrief } from './katzbruck.js';
import './heerprobe.js';
import { GOODS } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import { UNITS } from '../data/units.js';
import { runEvent, spawnWave } from './events.js';
import { honour } from './people.js';
import { mass, tat, imBett } from './besatzung.js';

export { MEHR };

// Wert und Sollwert eines Ziels oder einer Bedingung
export function measure(w, c, M = w.mission) {
  const p = w.pl[c.pl ?? 0] || { id: c.pl, stats: {}, goods: {}, cov: {}, virt: {} }; switch (c.k) { // auch Herrenlose (pl: -2) lassen sich zählen
    case 'goods': return [p.goods[c.g], c.n]; case 'food': return [Object.keys(GOODS).filter(g => GOODS[g].s === 'food').reduce((a, g) => a + p.goods[g], 0), c.n]; case 'gold': return [p.gold, c.n]; case 'people': return [p.people, c.n]; case 'pop': return [p.pop, c.n]; case 'honour': return [p.honourAll, c.n]; case 'rank': return [p.rank, c.n];
    case 'build': { const L = w.blds.filter(b => b.pl === p.id && (Array.isArray(c.b) ? c.b.includes(b.t) : b.t === c.b) && b.prog >= 1 && (!c.lvl || b.lvl >= c.lvl)); return [c.each ? new Set(L.map(b => b.t)).size : L.length, c.n || 1]; } case 'walls': { let n = 0; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id && (!c.w || w.wk[i] >= c.w)) n++; return [n, c.n]; }
    case 'units': { let n = 0; for (const u of w.units) if (u.pl === p.id && u.mil && u.u !== 'lord' && ((M?.id !== 'field' && !M?.feldSchlacht) || (u.hp > 0 && !u.rm)) && (!c.u || (Array.isArray(c.u) ? c.u.includes(u.u) : u.u === c.u))) n++; if (p.id === 0) n += imBett(w, c.u); return [n, c.n]; } // Kranke in der Firmarie leben auch
    case 'kill': return [w.pl[c.who] && !w.pl[c.who].alive ? 1 : 0, 1]; case 'clear': { let n = 0; for (const u of w.units) if (u.mil && u.pl === c.who && u.hp > 0) n++; for (const b of w.blds) if (b.pl === c.who && b.t === 'camp') n += 5; const t = (M.seen ||= {})[c.id || c.who + 'c'] = Math.max(M.seen?.[c.id || c.who + 'c'] || 1, n); return [t - n, t]; }
    case 'camps': { const n = w.blds.filter(b => b.t === 'camp').length, t = ((M.seen ||= {}).camps = Math.max(M.seen.camps || 1, n)); return [t - n, t]; } case 'survive': return [Math.min(w.t, c.n), c.n]; case 'time': return [w.t, c.n]; case 'sites': return [w.sites.filter(id => w.friend(w.bld(id).pl, p.id)).length, c.n]; case 'site': return [w.sites.some(id => w.bld(id).name === c.name && w.friend(w.bld(id).pl, p.id)) ? 1 : 0, 1];
    case 'closed': { const k = w.bld(p.keep), g = w.map.gates?.[0]; if (!k || !g) return [0, 1]; const [x, z] = w.door(k), a = w.nav.nearest(g.x, g.z, -2), b = w.idx(x, z); let n = 0; for (let i = 0; i < w.wk.length && n < 12; i++) if (w.wk[i] && w.wown[i] === p.id) n++; return [n >= 12 && !w.nav.reach(a, b, -2) ? 1 : 0, 1]; }
    case 'feast': return [p.stats.feasts, c.n || 1]; case 'stat': return [p.stats[c.s] || 0, c.n]; case 'made': return [(p.stats.made || {})[c.g] || 0, c.n]; case 'flag': return [w.flags[c.f] || 0, c.n || 1]; case 'cov': return [Math.round(p.cov[c.w] * 100), c.n]; case 'virt': return [p.virt[c.v], c.n]; case 'near': { // mit b zaehlt ausser x/z auch der Umkreis um jedes eigene Gebaeude dieser Art
      const L = [[c.x, c.z]], S = new Set(); if (c.b) for (const b of w.blds) if (b.pl === p.id && [].concat(c.b).includes(b.t)) L.push([b.cx, b.cz]); for (const [x, z] of L) for (const u of w.near(x, z, c.r || 6)) if (u.mil && u.pl === p.id && (!c.up || u.up) && (!c.u || [].concat(c.u).includes(u.u))) S.add(u.id); return [S.size, c.n || 1]; }
    case 'bldgone': return [w.blds.some(b => b.pl === c.who && b.t === c.b) ? 0 : 1, 1]; case 'all': return [c.of.every(q => gilt(w, q)) ? 1 : 0, 1]; case 'any': return [c.of.some(q => gilt(w, q)) ? 1 : 0, 1]; case 'mut': case 'tag': case 'krank': case 'hunger': case 'zu': return mass(w, c); case 'buch': if (c.f !== undefined) return mass(w, c); /* falls through */ default: return MEHR.ziel[c.k]?.(w, c, p) || [0, 1];
  }
}
export const ok = (w, c) => { const [a, b] = measure(w, c); return c.below ? a < b : a + 1e-6 >= b; };
// Eine Teilbedingung mit hold (Takte) gilt erst, wenn sie so lange ohne Unterbrechung zutraf. Ohne hold, also auch in alten Spielständen, gilt sie sofort.
// held fehlt, solange sie nicht zutrifft. Ziele selbst zählen ihr held in tickMission.
const gilt = (w, c) => ok(w, c) && (!c.hold || c.held >= c.hold);
export function run(w, a) {
  if (a.ohne && ok(w, a.ohne)) return; // die Tat entfaellt, wenn diese Bedingung schon gilt: Wer fertig ist, braucht die Anweisung nicht mehr
  const p = w.pl[a.pl ?? 0]; switch (a.a) {
    case 'say': w.emit('say', { who: a.who, txt: a.txt, x: a.x, z: a.z }); break; case 'msg': w.msg(p.id, a.id, a.lvl ?? 1, a.x, a.z, a.v); break; case 'wave': { const ids = spawnWave(w, { pl: a.who ?? -2, units: a.units, gate: a.gate, x: a.x, z: a.z, tgt: a.tgt ?? 0, go: a.go }); const u = w.unit(ids[0]); if (!a.quiet) w.msg(p.id, 'wave', 3, u?.x, u?.z); break; }
    case 'gold': p.gold = Math.max(0, p.gold + a.n); break; case 'goods': for (const [g, n] of Object.entries(a.of)) w.give(p.id, g, n); break; case 'honour': honour(w, p, a.n); break; case 'unlock': if (p.locked) p.locked = p.locked.filter(x => !a.of.includes(x)); w.msg(p.id, 'unlock', 1, undefined, undefined, a.of); break; case 'event': runEvent(w, a.id, p); break;
    case 'goal': w.mission.goals.push({ ...a.goal }); w.emit('goal', { new: 1 }); break; case 'ai': Object.assign(w.pl[a.who].mods, a.set); break; case 'weather': (w.flags.wx ||= { k: 'clear', a: 0 }), Object.assign(w.flags.wx, { want: a.k, n: w.t + (a.t || 1500), lock: a.lock }); break; case 'cam': w.emit('cam', { x: a.x, z: a.z, d: a.d, ...(a.frei ? { frei: 1 } : {}) }); break; case 'flag': w.flags[a.f] = a.n ?? 1; break; case 'team': w.pl[a.who].team = a.team; w.nav.comp.clear(); w.nav.reset(); break; case 'units': { const L = [], opt = a.vip || a.nam ? { ...(a.vip ? { vip: a.vip } : null), ...(a.nam ? { nam: a.nam } : null), ...(a.hp ? { hp: a.hp, mhp: a.hp } : null) } : undefined; for (const [t, n] of Object.entries(a.units)) for (let i = 0; i < n; i++) { const u = w.addSoldier(t, a.who ?? 0, a.x + (i % 5) * 0.7, a.z + ((i / 5) | 0) * 0.7, opt); if (a.sk) u.sk = 1; L.push(u.id); } break; } case 'claim': { const from = a.from ?? 2, to = a.to ?? 0, r = a.r ?? 7; for (const u of w.units) if (u.pl === from && u.mil && u.hp > 0 && !u.rm && Math.hypot(u.x - a.x, u.z - a.z) <= r) { u.pl = to; u.st = 'defend'; u.o = null; u.oq = []; u.tg = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up | 0; } break; } case 'regel': for (const k of ['tax', 'ration']) if (a[k] !== undefined) p[k] = a[k]; if (a.lord) { const u = w.unit(p.lordId); if (u) { u.mhp = Math.round(u.mhp * a.lord); u.hp = Math.min(u.hp, u.mhp); } } break; /* lord: Anteil der vollen Kraft, mit der der Burgherr antritt */ case 'heim': case 'mut': case 'ruhr': case 'ration': case 'brand': case 'ersetze': case 'aufschub': case 'pflege': case 'entschieden': tat(w, a); break; case 'szene': w.flags[a.id] = 1; w.emit('szene', { id: a.id, x: a.x, z: a.z }); break; /* Anker für Zwischenszenen: Wer zuhört, darf übernehmen */ case 'win': finish(w, true); break; case 'lose': finish(w, false, a.txt); break; case 'camp': { const b = w.place('camp', -2, a.x - 2, a.z - 2, 0, { free: true }); if (b) b.rt = w.t + (a.rt ?? 1e9); break; }
    case 'buch': if (a.f !== undefined) { tat(w, a); break; } // Notiz der Besatzung, sonst Buch der Entscheidungen
    default: MEHR.tat[a.a]?.(w, a, p);
  }
}
export function finish(w, win, why) { if (w.over) return; const M = w.mission; w.over = { team: win ? w.pl[0].team : -1, win, t: w.t, why }; M.state = win ? 'won' : 'lost'; w.emit('end', w.over); }

// Resolve competing objectives at the same mission check, using player-first counts.
function fieldDecision(w, M) {
  const [target, enemyBreak] = M.goals[0].of, [home, ownBreak] = M.fail;
  const [ours, limit] = measure(w, ownBreak), [theirs] = measure(w, enemyBreak);
  const [north] = measure(w, target), [south] = measure(w, home);
  const broken = ours < limit || theirs < limit;
  const intro = ours < limit && theirs < limit ? 'Beide Heere brechen.'
    : gilt(w, target) && gilt(w, home) ? 'Beide Dörfer fallen.' : 'Ein Dorf fällt, ein Heer bricht.';
  const result = (a, b, label) => ({ margin: a - b, why: `${intro} ${a} zu ${b} ${label}.` });
  // An army that breaks cannot outrank a larger army by taking a village.
  if (!broken && north !== south) return result(north, south, 'Kämpfer am Ziel');
  if (ours !== theirs) return result(ours, theirs, 'Kämpfer im Feld');
  if (north !== south && (gilt(w, target) || gilt(w, home))) return result(north, south, 'Kämpfer am Ziel');
  const hp = [0, 0];
  for (const u of w.units) if (u.mil && u.u !== 'lord' && u.hp > 0 && !u.rm && (u.pl === 0 || u.pl === 1)) hp[u.pl] += u.hp;
  return result(Math.round(hp[0]), Math.round(hp[1]), 'Lebenspunkte');
}

// Haltezeiten weiterzählen, Beginn und Abbruch melden (Texte in der Bedingung: halt = { beginn, steht, frei, wort }).
// Stehen wehr Verteidiger mit im Kreis, bleibt die Uhr stehen: Wer Hilfe schickt, gewinnt Zeit, sobald sie ankommt.
// Die Restzeit steht als eigene Zeile mit Sanduhr unter dem ersten offenen Auftrag, sie ist nur Anzeige.
const RUF = 250; // sonst höchstens alle 25 s dieselbe Warnung
function haltezeit(w, M) {
  const L = [...(M.fail || []), ...M.goals.flatMap(g => g.of || [])].filter(c => c.hold);
  if (!L.length) return;
  // Jede Art hat ihre eigene Zeile, sonst stünde die Entwarnung im roten Alarm.
  const melde = (c, art, lvl, bild) => c.halt[art] && w.emit('msg', { pl: 0, id: `halt:${art}:${c.pl}`, lvl, x: c.x, z: c.z, txt: c.halt[art], bild });
  for (const c of L) {
    const feind = !!c.pl;
    if (ok(w, c)) {
      const neu = c.held === undefined, wehr = !neu && c.wehr && ok(w, { ...c, pl: c.pl ? 0 : 1, n: c.wehr });
      if (neu) c.held = 0; else if (!wehr) c.held = Math.min(c.hold, c.held + 10);
      if (wehr && c.halt && !c.steht) { c.steht = 1; melde(c, 'steht', feind ? 1 : 2, feind ? 'hinweis' : 'warnung'); }
      if (neu && c.halt && !(w.t - c.ruf < RUF)) { c.ruf = w.t; melde(c, 'beginn', feind ? 3 : 1, feind ? 'angriff' : 'hinweis'); }
    } else if (c.held !== undefined) {
      // Kurzes Flackern an der Grenze bleibt still. Nach einer Entwarnung darf sofort wieder gewarnt werden.
      if (c.halt && c.held >= 30) { melde(c, 'frei', 1, 'hinweis'); delete c.ruf; }
      delete c.held; delete c.steht;
    }
  }
  const laufend = L.filter(c => c.halt && c.held !== undefined).sort((a, b) => !!b.pl - !!a.pl || b.held - a.held)[0];
  let vorher;
  for (const g of M.goals) if (g.uhr) { vorher = g.wort; delete g.uhr; delete g.bis; delete g.wort; }
  // Wechselt das Dorf, einen Takt lang Pause: Die Liste schreibt den Namen nur in eine neue Zeile.
  if (!laufend || (vorher && vorher !== laufend.halt.wort)) return;
  const g = M.goals.find(q => !q.done && !q.aus && q.bis === undefined);
  if (g) Object.assign(g, { uhr: 1, bis: w.t + laufend.hold - laufend.held, wort: laufend.halt.wort });
}

// Ziel aus mehreren Stufen: teile = Bedingungen, jede zählt einmal erfüllt für immer. Der Stand steht im Text des Auftrags, teilruf meldet jede Stufe vor der letzten.
function teilstand(w, M) {
  for (const g of M.goals) {
    if (!g.teile || g.done) continue;
    const alt = g.teil || 0;
    while ((g.teil || 0) < g.teile.length && ok(w, g.teile[g.teil || 0])) g.teil = (g.teil || 0) + 1;
    if (!g.teil || g.teil === alt) continue;
    g.grund ??= g.txt;
    g.txt = `${g.grund} · ${g.teil}\u00a0von\u00a0${g.teile.length}\u00a0geschafft`;
    if (g.teil < g.teile.length && g.teilruf) w.emit('msg', { pl: 0, id: 'teil:' + g.teil, lvl: 1, txt: g.teilruf[g.teil - 1], bild: 'hinweis' });
  }
}

export function tickMission(w) {
  const M = w.mission; if (!M || w.over) return; const p = w.pl[0]; if (!p.alive || ((M.id === 'field' || M.feldSchlacht) && p.lordId && !(w.unit(p.lordId)?.hp > 0))) return finish(w, false, M.tod || `Dein Burgherr ist gefallen.${p.fall ? ' ' + p.fall.txt : ''}`); /* p.fall: wo sie hereinkamen (js/sim/ai-belagerung.js) */
  if (M.id === 'w01' && w.opt.difficulty === 2) schutzbrief(w);
  haltezeit(w, M);
  teilstand(w, M);
  for (const t of M.trig || []) { if (t.done && (!t.wieder || w.t < t.ab || !ok(w, t.if))) continue; // wieder: nach so vielen Takten darf die Bedingung erneut zuschlagen
    if (t.at !== undefined ? w.t >= t.at : ok(w, t.if)) { if (t.after) { t.at = w.t + t.after; t.after = 0; delete t.if; continue; } t.done = 1; if (t.wieder) t.ab = w.t + t.wieder; for (const a of t.do) run(w, a); if (t.every) { t.done = 0; t.at = w.t + t.every; if (t.times && --t.times <= 0) t.done = 1; } } }
  let victoryReason;
  for (const f of M.fail || []) if (gilt(w, f)) {
    if (M.id !== 'field' || !ok(w, M.goals[0])) return finish(w, false, f.txt);
    const { margin, why } = fieldDecision(w, M);
    if (margin < 0) return finish(w, false, why);
    if (!margin) {
      M.state = 'draw';
      w.over = { team: -1, win: false, draw: true, t: w.t, why };
      return w.emit('end', w.over);
    }
    victoryReason = why;
    break;
  }
  let all = M.goals.length > 0; for (const g of M.goals) { const o = ok(w, g); if (o && g.hold && !g.done) { g.held = (g.held || 0) + 10; if (g.held < g.hold) { all = all && !!g.opt; continue; } } else if (!o) g.held = 0; if (o && !g.done) { g.done = 1; w.emit('goal', { id: M.goals.indexOf(g) }); w.sfx('questdone'); if (g.do) for (const a of g.do) run(w, a); } else if (!o && g.done && !g.once) g.done = g.keep ? 0 : g.done; if (!g.done && !g.opt) all = false; } if (all) finish(w, true, victoryReason || M.goals[0].of?.find(c => c.sieg && gilt(w, c))?.sieg);
}
export const startMission = (w, m) => {
  w.mission = JSON.parse(JSON.stringify({
    id: m.id, battlefield: m.battlefield, goals: m.goals, trig: m.trig || [], fail: m.fail || [], noauto: true, state: 'run',
    ...(m.feld ? { feld: m.feld } : null),
    ...(m.feldSchlacht ? { feldSchlacht: 1 } : null),
    ...(m.fragen ? { fragen: m.fragen } : null),
    ...(m.tod ? { tod: m.tod } : null),
    ...(m.groesse ? { groesse: m.groesse } : null),
    ...(m.wetter ? { wetter: m.wetter } : null),
    ...(m.zeit ? { zeit: m.zeit } : null),
    ...(m.eigenePartei ? { eigenePartei: m.eigenePartei } : null),
    ...(m.karteInfo ? { karteInfo: m.karteInfo } : null),
    ...(m.vorbereitung ? { vorbereitung: m.vorbereitung } : null),
    ...(m.stammheer ? { stammheer: m.stammheer } : null),
    ...(m.stammStartZahl ? { stammStartZahl: m.stammStartZahl } : null),
    ...(m.tross ? { tross: m.tross } : null),
  }));
  if (m.spielmittel) MEHR.start[m.spielmittel]?.(w, m);
};
