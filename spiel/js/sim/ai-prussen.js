// Einschließung im freien Gefecht: Wo kann schon der Anmarsch den Weg vom Hof zur Burg stören?
import { BLD } from '../data/buildings.js';
import { FRAKTIONEN } from '../data/fraktionen.js';
import { SCHRECK } from '../data/regung.js';
import { TER } from '../data/terrain.js';
import { MOUNTED, UNITS } from '../data/units.js';
import { hyp } from './ai-util.js';
import { rangeOf, ringOf, verdeckt } from './army.js';

// Wie beim Störtrupp zählen nur offene Wachen. Schützen können den Hof auch von der Mauer aus decken.
function bewacht(w, pl, x, z, tuerme) {
  if (tuerme.some(t => hyp(t.x, t.z, x, z) < t.r)) return true;
  const ort = { x, z, y: w.hAt(x, z) };
  return w.some(x, z, 26, u => {
    if (!u.mil || u.rm || u.crew || u.inside || u.under || !w.foe(u.pl, pl)) return false;
    const d = UNITS[u.u];
    if (d.engine && !u.cw?.length) return false;
    if (d.stealth && w.map.ter[w.idx(u.x, u.z)] === TER.FOREST && w.t - (u.sT || -99) >= 40) return false;
    return hyp(u.x, u.z, x, z) <= (d.rng ? Math.max(11, rangeOf(w, u, d, ort)) : 11) && !verdeckt(w, u, ort);
  });
}

export function hofseite({ w, p, B }, q, F, from) {
  const volk = FRAKTIONEN.prussen;
  if (p.partei !== volk.id || p.ai?.lord !== volk.herr || p.lord !== volk.leiter || w.mission ||
      p.ai.feld || p.ai.wache || !q.alive || !w.foe(p.id, q.id)) return null;

  // Einmal bei der Lagerwahl. Nur sichtbare Bauten im selben Umkreis wie fort(), keine Waren oder Belegung.
  const W = B.w, hoefe = [], tuerme = [];
  for (const b of w.blds) {
    if (b.gone || b.prog < 1 || !w.foe(p.id, b.pl)) continue;
    const d = BLD[b.t];
    if (d.tower || b.gate || d.engine) {
      const g = MOUNTED[d.engine];
      tuerme.push({ x: b.cx, z: b.cz, r: g ? g.rng + 4 : 7 });
    }
    if (b.pl !== q.id || (d.cat !== 'food' && d.cat !== 'res') || (!d.store && !d.job?.out && !d.job?.rec && d.job?.k !== 'ox')) continue;
    const r = hyp(b.cx, b.cz, q.sx, q.sz);
    if (r <= F.r + 3 || r > 46 || b.burn > 0.35 || W.shy?.[b.id] > w.t || W.r.some(r => r.b === b.id && r.st !== 'heim')) continue;
    hoefe.push(b);
  }
  if (!hoefe.length) return null;

  // Nur der beste Hof zählt. Selbst direkt am Hof weniger als der Abzug für eine Furt.
  return (n, x, z) => {
    if (w.map.ter[n] === TER.SHALLOW) return 0;
    let wert = 0;
    for (const b of hoefe) {
      const d = hyp(b.cx, b.cz, x, z);
      if (d > SCHRECK.weit || 10 - d / 2 <= wert) continue;
      if (bewacht(w, p.id, b.cx, b.cz, tuerme) || bewacht(w, p.id, x, z, tuerme)) continue;
      // Eine Tür auf der Rückseite ist kein Hindernis. Ein Graben vor dem Hof schon.
      if (w.occ[n] !== b.id && !ringOf(w, { b }).some(i => w.nav.clear(n, i, p.id, 0.6))) continue;
      const tor = w.idx(...w.door(b));
      if (!w.nav.reach(from, n, p.id, true) || !w.nav.reach(n, tor, p.id, true) || w.nav.inner(tor)) continue;
      wert = 10 - d / 2;
    }
    return wert;
  };
}
