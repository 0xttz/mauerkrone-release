// Wendepunkte: die kleinen Taten der Missionssprache, die eine Entscheidung mitten in einer Mission braucht. Texte, Preise und Folgen stehen in js/data/missions/wendepunkte.js, gefragt wird über die Audienz (js/sim/audienz.js).
//   { a: 'besuch', id, da, beim }     ein Gast kommt zur Burg. da: 1 oder Bedingung = er steht sofort vor der Tür (eine Zwischenszene hat seinen Weg schon gezeigt). beim: Spieler = Karte an dessen Burgherrn, niemand kommt und geht
//   { a: 'spaeter', n, do }           Taten in n Wochen, gerechnet ab jetzt
//   { a: 'ziel', goal, frist, wort }  neue Zeile, auf Wunsch mit sichtbarer Frist in Wochen        { a: 'streich', zeile }  Zeilen dieser Kennung (goal.zeile) verschwinden und zählen nicht mehr
//   { a: 'befehl', c, frei: 1 }       ein gewöhnlicher Befehl des Spielers, etwa raze. frei: Er kostet und bringt nichts, beides steht schon auf der Karte
//   { a: 'tor', who, n }              alle Tore eines Burgherrn für n Wochen aufgebrochen
//   { a: 'fest', n, pl }              im Burghof wird n Wochen lang getanzt und getrunken, ohne Kosten und Ehre; n 0 = Schluss damit
//   { a: 'stelle', gast, u, n, do }   bis zu n von denen, die nach einer Audienz geblieben sind, nehmen die Waffe u; do gilt nur, wenn sich jemand findet
//   { a: 'trupp', who, units, gate | x, z, nach: [x, z], quiet }   Truppe nach Drehbuch, die zu einem Dorf zieht statt zu einer Burg. Ein Burgherr mit eigenem Kopf führt sie selbst, als hätte er sie losgeschickt
//   { a: 'ruhe', an }                 Waffenruhe: Kein Burgherr mit eigenem Kopf zieht in den Krieg, solange sie gilt. an 0 = sie ist vorbei, es gilt wieder die Schonzeit der Mission
//   { a: 'friede', who }              ein Burgherr wechselt auf die Seite des Spielers, pfeift seine Trupps zurück, und niemand rüstet mehr zum Feldzug
//   { a: 'schick', x, z, r, nach: [x, z], pl, o }   eigene Leute im Umkreis brechen dorthin auf. Ohne r alle, pl = die eines Freundes, o 'amove' = kämpfend
//   { a: 'tier', kind, x, z }         ein Tier, das zum Haus gehört und am Burgfeuer liegt, etwa Burgas Hund
//   { a: 'zaehl', f, n }              Flagge weiterzählen (Takte)        { k: 'wochen', f, n }  Ziel: so viele Wochen sind gezählt
// Dazu wenn: Bedingung an Zeilen in Brief und Nachwort und an prep-Einträgen: gilt(Bedingung, Buch) ohne Welt, ok(w, Bedingung) mit Welt.
import { commandFieldArmy } from './field-command.js';
import { MEHR, ok, run } from './mission.js';
import { FAELLE, SAAT } from '../data/audienz.js';
import { FAELLE as F, SAAT as S } from '../data/missions/wendepunkte.js';
import { WEEK } from '../data/balance.js';
import { hofVon, rufe } from './audienz.js';
import { hitTor } from './bresche.js';
import { spawnWave } from './events.js';
import { orderUnits } from './army.js';
import { value } from './ai-util.js';
import { releaseWorker } from './jobs.js';
import { uebergib, alsMann } from './person.js';

// Die Fälle der Missionen stehen neben denen des Hofes, aber nicht aufzählbar: Wer die Kennung kennt, findet sie, der Zufall und die Prüfung der übrigen Fälle sehen sie nicht
for (const [L, N] of [[FAELLE, F], [SAAT, S]]) for (const id in N) Object.defineProperty(L, id, { value: N[id], configurable: true });

const wo = n => Math.max(10, Math.round(n * WEEK / 10) * 10), T = MEHR.tat, spaeter = (w, n, tun) => w.mission?.trig.push({ at: w.t + wo(n), do: tun });
MEHR.ziel.wochen = (w, c) => [(w.flags[c.f] || 0) / WEEK, c.n];

T.besuch = (w, a, p) => { const l = a.beim === undefined ? null : w.unit(w.pl[a.beim]?.lordId); if (a.beim !== undefined && !l) return; rufe(w, p, a.id, l ? { wer: l.id } : a.da && (a.da === 1 || ok(w, a.da)) ? { da: 1 } : {}); };
T.spaeter = (w, a) => spaeter(w, a.n, a.do);
T.ziel = (w, a) => { w.mission.goals.push({ ...a.goal, ...(a.frist ? { bis: w.t + wo(a.frist), wort: a.wort } : null) }); w.emit('goal', { new: 1 }); };
T.streich = (w, a) => { for (const g of w.mission.goals) if (g.zeile === a.zeile && (!g.done || a.all)) { g.aus = g.done = 1; g.opt = 1; if (g.keep) g.keep = 0; } };
T.relabel = (w, a) => { for (const g of w.mission.goals) if (g.zeile === a.zeile && !g.aus) { g.txt = a.txt; g.hint = a.hint; } };
T.befehl = (w, a, p) => {
  const vor = a.frei && { gold: p.gold, goods: { ...p.goods } }; if (a.c.t === 'raze') for (const [x, z] of a.c.pts || []) if (w.wk[w.idx(x, z)]) w.fx('collapse', x, w.tileH(w.idx(x, z)), z, { w: 1, d: 1, h: 3.2 });
  w.cmd({ pl: p.id, ...a.c }); if (vor) { p.gold = vor.gold; Object.assign(p.goods, vor.goods); }
};
// Aufgebrochen, aber ohne vermerkten Schaden (hp, mhp): So sieht der Zimmermann der KI nichts zu reparieren, sonst hinge nach 1,7 Wochen ein neuer Flügel. Nach n Wochen wird er eingehängt
T.tor = (w, a, p) => {
  for (const b of w.blds) { const g = b.gate; if (b.pl !== a.who || !g || b.prog < 1) continue; if (!a.zu) { hitTor(w, b, 1e9, p.id); delete g.hp; delete g.mhp; } else if (g.br) { Object.assign(g, { br: 0, rg: 0 }); if (g.cap < 0) g.m = 0; w.nav.reset(); w.emit('tor', { b: b.id, was: 'heil' }); } }
  if (!a.zu) spaeter(w, a.n, [{ a: 'tor', who: a.who, zu: 1 }]);
};
T.fest = (w, a, p) => { if (!a.n) { p.feast = null; return; } p.feast = { end: w.t + wo(a.n), h: 0, k: 0 }; w.sfx('feast', p.sx, p.sz); };
T.stelle = (w, a, p) => { const L = w.units.filter(u => u.u === 'civ' && u.pl === p.id && u.gast === a.gast && u.base !== 'child' && !u.leave && !u.rm).slice(0, a.n); for (const c of L) { releaseWorker(w, c, 1); c.rm = 1; p.people--; alsMann(w, c); uebergib(w, c, w.addSoldier(a.u, p.id, c.x, c.z), 'soldat'); } if (L.length) for (const t of a.do || []) run(w, t); };
T.fieldCommand = commandFieldArmy;
T.trupp = (w, a) => {
  const ids = spawnWave(w, { pl: a.who, units: a.units, gate: a.gate, x: a.x, z: a.z, go: 0 }), us = ids.map(i => w.unit(i)), [x, z] = a.nach, W = w.pl[a.who]?.brain?.w; for (const u of us) u.lau = 0; orderUnits(w, { pl: a.who, ids, o: 'amove', x, z }); if (!a.quiet) w.msg(0, 'wave', 3, us[0]?.x, us[0]?.z);
  if (W) { const b = w.sites.map(i => w.bld(i)).sort((p, q) => (p.cx - x) ** 2 + (p.cz - z) ** 2 - (q.cx - x) ** 2 - (q.cz - z) ** 2)[0]; if (b) W.r.push({ k: 'dorf', b: b.id, n: ids.length, x: b.cx, z: b.cz, st: 'hin', t: w.t, ids, v: value(us), c: 0 }); } // als Störtrupp der KI eingetragen (js/sim/ai-war.js), sonst ruft sie ihre Leute auf halbem Weg zurück
};
T.ruhe = (w, a) => {
  if (a.an === 0) { w.opt.peace = w.opt.schonzeit || 0; delete w.opt.schonzeit; for (const p of w.pl) if (p.brain?.w?.next > 1e8) p.brain.w.next = 0; return; } // ein Feldzug, der erst nach dem Ende aller Tage begänne, wird neu angesetzt
  w.opt.schonzeit ??= w.opt.peace || 0; w.opt.peace = 1e9; for (const p of w.pl) if (p.brain?.w) p.brain.w.z = [];
};
T.friede = (w, a) => { run(w, { a: 'team', who: a.who, team: w.pl[0].team }); run(w, { a: 'ruhe' }); const W = w.pl[a.who].brain?.w; if (W) W.r = []; for (const u of w.units) if (u.pl === a.who && u.mil && u.o && u.o.k !== 'move') { u.o = null; u.oq = []; u.path = null; u.tg = 0; } };
T.schick = (w, a, p) => { const ids = (a.r ? w.near(a.x, a.z, a.r) : w.units).filter(u => u.pl === p.id && u.mil && u.hp > 0).map(u => u.id); if (ids.length) orderUnits(w, { pl: p.id, ids, o: a.o || 'move', x: a.nach[0], z: a.nach[1] }); };
T.tier = (w, a, p) => { const u = w.addUnit({ u: 'guest', kind: a.kind, pl: p.id, x: a.x, z: a.z, st2: 4, wait: w.t }), h = hofVon(w, p); (h.haus ||= []).push(u.id); };
T.zaehl = (w, a) => { w.flags[a.f] = (w.flags[a.f] || 0) + a.n; };

// Gilt eine Bedingung für dieses Buch? Für den Brief vor der Mission, wenn es noch keine Welt gibt
export const gilt = (c, notiz) => !c || ok({ pl: [], flags: {}, opt: { buch: { notiz: notiz || {} } }, units: [], blds: [], wk: [] }, c);
export const zeilen = (L, w) => (L || []).filter(z => !z.wenn || ok(w, z.wenn));
