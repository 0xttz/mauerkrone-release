// Erfahrung, Raenge und Lebenslaeufe: wer kaempft, lernt dazu, bekommt einen Namen, sammelt Taten und steht am Ende bei den Gefallenen. Felder je Einheit: Kopf von drill.js
import { UNITS } from '../data/units.js';
import { GRADES, XP, XPV } from '../data/drill.js';
import { nameFuer, beinameFuer } from '../data/drill-texte.js';
import { namePreussen } from '../data/preussen/namen.js';
import { istPerson, name } from './person.js';

// ---------- Erfahrung ----------
export function learn(w, id, t, dealt) { // Einheit id hat t um dealt verletzt
  const a = w.unit(id); if (!a || !a.mil || a.pl < 0 || a.pl === t.pl) return; const d = UNITS[a.u]; if (d.engine || d.beast) return; if (t.mil && a.hp > 0) gain(w, a, dealt / t.mhp * (XPV[t.u] || 0));
  if (t.mil && t.pl >= 0 && t.hp > 0 && !UNITS[t.u].engine && !UNITS[t.u].beast) gain(w, t, dealt / t.mhp * XP.taken); if (t.hp <= 0) { if (t.mil && a.hp > 0) deed(w, a, t); if (t.gr > 1 && t.u !== 'lord') buried(w, t, a); }
}
export function gain(w, u, x) { if (u.gr > 2 || u.hp <= 0) { u.xp += x; return; } u.xp += x; while (u.gr < 3 && u.xp >= GRADES[u.gr + 1].xp) rise(w, u); }
function rise(w, u) { // Der Burgherr heißt schon, für ihn gibt es keinen neuen Namen
  const herr = u.u === 'lord'; u.gr++; if (herr); else if (u.gr === 2) { u.nam = istPerson(u) ? name(w, u) : w.flags.pr || w.opt.tagebuch ? namePreussen(w.pl[u.pl]?.partei, u.id) : nameFuer(u.id, w.map.seed || 0); story(w, u, 'name'); } else if (u.gr === 3) { u.bei = beinameFuer(u); story(w, u, 'meister'); } w.fx('levelup', u.x, u.y, u.z, { s: u.gr > 1 ? 1 : 0.6 }); w.emit('rise', { id: u.id, pl: u.pl, gr: u.gr });
  if (u.gr > 1) { w.sfx('questdone', u.x, u.z, 0.5); w.msg(u.pl, herr ? 'herrRang' : u.gr > 2 ? 'master' : 'veteran', 1, u.x, u.z, herr ? u.gr : { n: u.nam, b: u.bei, u: u.u }); }
}
export function story(w, u, k, x) { const L = (u.tat ||= []); if (L.some(e => e[1] === k && k !== 'rival' && k !== 'schule')) return; L.push(x === undefined ? [w.t, k] : [w.t, k, x]); if (L.length > 9) L.splice(1, 1); }
function deed(w, a, t) {
  a.kl++; if (t.u === 'wolf' || t.pl >= -2) (a.kt ||= {})[t.u] = (a.kt?.[t.u] || 0) + 1; if (t.u === 'lord') story(w, a, 'lord', w.pl[t.pl]?.name || ''); else if (t.nam) story(w, a, 'rival', t.nam + (t.bei ? ' ' + t.bei : '')); else if (t.u === 'knight') story(w, a, 'knight'); if (a.kl === 5) story(w, a, 'k5'); else if (a.kl === 10) story(w, a, 'k10'); else if (a.kl === 25) story(w, a, 'k25');
  if (a.hp < a.mhp * 0.15) story(w, a, 'knapp'); if (a.up) { const i = w.idx(a.x, a.z), o = w.wk[i] ? w.wown[i] : w.bld(w.occ[i])?.pl ?? a.pl; if (w.foe(o, a.pl)) story(w, a, 'mauer'); }
}
function buried(w, t, a) { const p = w.pl[t.pl]; if (!p) return; const L = (p.fallen ||= []); L.push({ n: t.nam, b: t.bei || '', u: t.u, sc: t.sc, gr: t.gr, kl: t.kl, t: w.t, by: a.nam || a.u }); if (L.length > 40) L.shift(); w.msg(t.pl, 'veteranLost', 1, t.x, t.z, { n: t.nam, b: t.bei || '', u: t.u }); }
