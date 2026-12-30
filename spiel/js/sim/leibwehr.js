// Leibwehr: Ein Feind steht in der eigenen Burg dicht beim Burgherrn. Wer im Hof ohne Auftrag steht, kommt ihm von selbst zu Hilfe, statt zuzusehen. Zahlen: BEFOLGEN.LEIBWEHR
// Es kommen nur Nahkämpfer, die unten frei stehen und hinkommen. Wer „Halten“ soll, eine gezogene Front bildet, unterwegs ist, kämpft oder an einer anderen bedrohten Stelle steht, bleibt
// Jeder Befehl des Spielers geht vor: Wer nach dem Einbruch einen bekommt, wird bis zu dessen Ende nicht mehr gerufen und nicht heimgeschickt (leibFrei, gerufen beim Eingang des Befehls in world.js)
// Ist der Feind fort, geht jeder an seinen alten Platz zurück. Gegner führen ihre Besatzung selbst (js/sim/ai-war.js)
// Im Spielstand: w.flags.leib = { t, V: [[Fähnlein, x, z, Blick, fest]], U: [[Mann, x, z]], frei: [Mann] } und w.flags.leibRuf = Takt der letzten Meldung
import { BEFOLGEN as B } from '../data/befolgen.js';
import { UNITS } from '../data/units.js';
import { folgen } from './besatzung.js';
import { availableForCall, haeltStelle, bedroht } from './bresche.js';
import { nodeOf } from './move.js';
import { hyp } from './unit.js';
import { feldschlacht, verbandVon } from './verband.js';

export function leibwehr(w) {
  const L0 = B.LEIBWEHR, L = L0 && (w.opt.difficulty || 2) >= 3 && L0.schwer ? { ...L0, ...L0.schwer } : L0, p = w.pl.find(q => q.alive && !q.ai && q.keep), da = w.flags.leib; if (!L || !p || feldschlacht(w) || w.flags.lauf?.von === p.id) return;
  const h = w.unit(p.lordId), k = w.bld(p.keep); if (!h || h.hp <= 0 || !k || !w.blds.some(b => b.pl === p.id && b.gate && b.prog >= 1)) return; // ohne Tor keine Burg: Auf offenem Feld entscheidet der Spieler
  const ziel = nodeOf(w, h), F = !h.inside && !h.up && hyp(h.x - k.cx, h.z - k.cz) < L.hof ? w.near(h.x, h.z, L.feind).filter(u => u.mil && u.hp > 0 && u.u !== 'wolf' && !u.up && !u.under && !UNITS[u.u].engine && u.o?.k !== 'flee' && w.foe(u.pl, p.id) && w.nav.reach(nodeOf(w, u), ziel, u.pl, true)) : []; // zu Fuß, ohne Leiter: Wer noch draußen an der Mauer steht, ist nicht im Hof
  if (F.length < L.ab) { if (da && w.t - da.t > L.zurueck) heim(w, p, da); return; }
  const M = da || (w.flags.leib = { t: w.t, V: [], U: [], frei: [] }); M.t = w.t;
  for (const V of w.vb) if (V.pl === p.id && V.bef === 'zurueck' && (V.ph === 'weicht' || V.ph === 'sammelt')) for (const id of V.ids) if (!M.frei.includes(id)) M.frei.push(id); // der Rückzug wurde vor dem Einbruch befohlen und läuft noch: Er gilt wie einer, der danach kommt
  const eigen = new Set(M.frei), unterwegs = V => !!V && (V.ph === 'weicht' || (V.bef === 'halten' && !!V.ziel)); // im Schritt an einen befohlenen Ort oder zurück: erst ankommen
  const auf = (u, V) => { const q = V?.ziel ? [V.zx, V.zz] : u.o ? [u.hx, u.hz] : [u.x, u.z]; return hyp(q[0] - h.x, q[1] - h.z) < L.dabei; }, mein = w.units.filter(u => u.pl === p.id && u.mil && u.hp > 0 && !u.up && u.id !== h.id && !UNITS[u.u].rng && !UNITS[u.u].engine);
  let fehlt = Math.min(L.hoechst, Math.ceil(F.length * L.mal) + L.plus) - mein.filter(u => auf(u, verbandVon(w, u))).length; if (fehlt <= 0) return;
  const O = bedroht(w, p.id, h.x, h.z), frei = mein.filter(u => !eigen.has(u.id) && !unterwegs(verbandVon(w, u)) && hyp(u.x - h.x, u.z - h.z) < L.weit && !auf(u, verbandVon(w, u)) && !u.tg && u.u !== 'banner' && (!u.o || u.o.k === 'amove') && availableForCall(w, u) && !(O.length && haeltStelle(w, u, O)) && w.nav.reach(nodeOf(w, u), ziel, p.id)).sort((a, b) => hyp(a.x - h.x, a.z - h.z) - hyp(b.x - h.x, b.z - h.z) || a.id - b.id);
  const im = new Set(), lose = [], Vs = []; for (const u of frei) { if (fehlt <= 0) break; if (im.has(u.id)) continue; const V = verbandVon(w, u); if (V) { Vs.push(V); for (const id of V.ids) im.add(id); fehlt -= V.n; } else { lose.push(u); fehlt--; } } // ein Fähnlein kommt ganz
  let n = 0; const ruf = ids => (ids.length ? folgen(w, { pl: p.id, ids, o: 'amove', x: h.x, z: h.z, quiet: true, leib: 1 }, 1).ok : false); // leib: Niemand tritt dabei ungefragt in ein Fähnlein ein
  const platzV = Vs.filter(V => !M.V.some(e => e[0] === V.id)).map(V => [V.id, V.x, V.z, V.yaw, V.fest || 0]), platzU = lose.filter(u => !M.U.some(e => e[0] === u.id)).map(u => [u.id, u.x, u.z]);
  if (ruf([...im])) { n += im.size; M.V.push(...platzV); } if (ruf(lose.map(u => u.id))) { n += lose.length; M.U.push(...platzU); }
  if (n && w.t - (w.flags.leibRuf ?? -9999) >= L.ruf) { w.flags.leibRuf = w.t; w.emit('msg', { pl: p.id, id: 'leibwehr', lvl: 2, x: h.x, z: h.z, txt: n === 1 ? 'Ein Mann aus dem Hof eilt dem Burgherrn zu Hilfe.' : `${n} Mann aus dem Hof eilen dem Burgherrn zu Hilfe.` }); }
}
// Ein eigener Befehl während des Einbruchs: Ab jetzt führt der Spieler diese Leute wieder selbst; nur Halte-/Marschbefehle verhindern ein erneutes Rufen in derselben Notlage
const POS = new Set(['move', 'stell', 'halten', 'zurueck', 'stop', 'patrol']);
export function leibFrei(w, c) {
  const M = w.flags.leib; if (!M || c.leib || c.heer || w.pl[c.pl]?.ai) return; const Vs = new Set([c.vb ?? []].flat()), ids = new Set(c.ids || []); for (const id of ids) { const u = w.unit(id); if (u?.vb) Vs.add(u.vb); }
  for (const id of Vs) for (const i of w.vb.find(v => v.id === id)?.ids || []) ids.add(i);
  M.V = M.V.filter(e => !Vs.has(e[0])); M.U = M.U.filter(e => !ids.has(e[0]));
  if (POS.has(c.o)) for (const id of ids) if (!M.frei.includes(id)) M.frei.push(id);
}
// Heim geht, wer mit dem Kampf und dem Weg fertig ist. Die anderen kommen beim nächsten Nachsehen dran
function heim(w, p, da) {
  da.V = da.V.filter(([id, x, z, yaw, fest]) => {
    const V = w.vb.find(v => v.id === id); if (!V || V.pl !== p.id || V.ph === 'flieht' || V.q.length) return false; if (V.ph !== 'steht' || V.ziel || V.zg) return true;
    if (hyp(V.x - x, V.z - z) >= 3) { w.cmd({ t: 'verband', o: 'stell', pl: p.id, vb: id, x, z, yaw, W: V.W, quiet: true, leib: 1 }); V.fest = fest; } return false; // stell macht sonst eine gezogene Front daraus, und die käme beim nächsten Mal nicht mehr
  });
  da.U = da.U.filter(([id, x, z]) => { const u = w.unit(id); if (!u || u.hp <= 0 || u.vb || u.up) return false; if (u.o || u.tg) return true; if (hyp(u.x - x, u.z - z) >= 2) folgen(w, { pl: p.id, ids: [id], o: 'move', x, z, quiet: true, leib: 1 }, 1); return false; });
  if (!da.V.length && !da.U.length) delete w.flags.leib;
}
