// Ein Wettlauf um einen freien Weiler. Die gewöhnliche Streifenführung übernimmt
// Gefahr, Übernahme und Heimweg. Alle Posten und die Baufolge bleiben unangetastet.
import { WEEK } from '../data/balance.js';
import { KATZBRUCK as K } from '../data/missions/katzbruck.js';
import { View, value } from './ai-util.js';
import { raidReachable, raidRisk } from './ai-foray.js';
import { bann } from './schonzeit.js';

const frei = u => u.hp > u.mhp / 2 && !u.rm && !u.up && !u.under && !u.inside && !u.crew && !u.cl && !u.tg && !u.o;

// Die Mission bietet die Wahl nur mit einem einsatzbereiten Trupp am Hof an.
// Meinloh erfährt weder Stärke noch Vorräte des Spielers.
function bereit(w, p, x, z) {
  let boegen = 0, spiesse = 0;
  for (const u of w.near(p.sx, p.sz, K.hof)) {
    if (u.pl !== p.id || (u.u !== 'archer' && u.u !== 'spearman') || !frei(u)) continue;
    if (!w.nav.reach(w.idx(u.x, u.z), w.idx(x, z), p.id, true)) continue;
    if (u.u === 'archer') boegen++; else spiesse++;
  }
  return boegen >= K.boegen && spiesse >= K.spiesse;
}

function unterwegs(w, p, W, id) {
  const r = W.r.find(r => r.k === 'dorf' && r.ids.includes(id));
  if (!r || r.st === 'heim') { w.flags.schutzbrief = -1; return; }
  const b = w.bld(r.b);
  if (b?.pl === p.id) {
    w.emit('msg', { pl: 0, id: 'katzbruck', x: b.cx, z: b.cz, lvl: 1, bild: 'wheat', txt: K.angenommen });
    w.flags.schutzbrief = -1;
  } else if (b?.pl !== -1 || p.brain.alarm > w.t || w.opt.friede > w.t) {
    // Fremdes Banner während des Anmarschs: kein Nachsetzen in der Schonzeit.
    r.st = 'heim'; r.t = w.t;
    const [x, z] = w.door(w.bld(p.keep));
    const befehl = { t: 'order', pl: p.id, ids: r.ids };
    if (!w.cmd({ ...befehl, o: 'move', x, z }).ok) w.cmd({ ...befehl, o: 'stop' });
    w.flags.schutzbrief = -1;
  }
}

export function schutzbrief(w) {
  // Das Missionsflag enthält unterwegs die Nummer des Boten, danach -1.
  const [ich, p] = w.pl, W = p?.brain?.w, id = w.flags.schutzbrief;
  if (id === -1 || !W || !p.alive || !w.ai || !w.bld(p.keep)) return;
  if (id) return unterwegs(w, p, W, id);
  if (w.t % 30 || w.opt.friede || w.opt.raids === false || w.t >= (w.opt.peace || 0) ||
      w.pl.length !== 2 || ich.ai || ich.partei || p.partei || p.ai?.lord !== 'meinloh' || p.ai.lvl !== 1 ||
      w.map.seed !== K.saat || w.map.name !== 'Sängerwiese' || !w.foe(0, p.id) || !w.bld(ich.keep)) return;
  if (!ich.stats.sites || p.brain.alarm > w.t || W.sally > w.t || W.relief || W.r.length || W.z.length || W.rt > w.t) return;
  const S = new View(w, p);
  // Auch der Heimweg soll vor der ersten regulären Streife Platz haben (ai-war.js, raids).
  const bis = Math.min(w.opt.peace, S.V.raid * 0.6);
  if (w.t + K.wegWochen * WEEK >= bis || !S.fin('mill') || S.food < p.people) return;
  const orte = w.sites.map(i => w.bld(i)), b = orte.find(b => b?.name === K.ort);
  if (!orte.some(d => d?.pl === 0) || b?.pl !== -1 || b.cap || b.good !== 'wheat' || W.shy?.[b.id] > w.t) return;
  const x = b.cx - K.west, z = b.cz;
  if (bann(w, p.id, x, z) || raidRisk(S, b.cx, b.cz, K.gefahr) ||
      w.blds.some(d => d.pl === 0 && Math.hypot(d.cx - x, d.cz - z) < K.gefahr)) return;
  const hof = w.near(p.sx, p.sz, K.hof).filter(u => u.pl === p.id && !u.rm && !u.crew);
  if (hof.filter(u => u.u === 'archer' && u.up && u.hp > u.mhp / 2).length < K.wache) return;
  const u = hof.find(u => u.u === 'spearman' && frei(u) && !u.vb && !(u.id in W.post) &&
    !W.man?.[u.id] && !w.ausfall.some(a => a.ids.includes(u.id)));
  if (!u || !raidReachable(S, u.x, u.z, b) || !w.nav.reach(w.idx(u.x, u.z), w.idx(x, z), p.id, true) ||
      !bereit(w, ich, x, z)) return;

  // Einfacher Marsch: der Bote verfolgt unterwegs weder Bauern noch Karren.
  const ids = [u.id];
  if (!S.cmd({ t: 'order', o: 'move', ids, x, z }).ok) return;
  W.r.push({ k: 'dorf', b: b.id, q: b.pl, x, z, n: 1, st: 'hin', t: w.t, ids, v: value([u]), c: 0 });
  w.flags.schutzbrief = u.id;
  const lager = w.blds.some(d => d.t === 'camp' && d.pl === -2 && d.cx > b.cx && Math.hypot(d.cx - b.cx, d.cz - b.cz) < K.lager);
  w.emit('msg', { pl: 0, id: 'schutzbrief', x, z, lvl: 2, bild: 'b:hamlet', txt: lager ? K.ruf + ' ' + K.warnung : K.ruf });
}
