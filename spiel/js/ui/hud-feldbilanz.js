// Die Urkunde kommt erst nach den letzten Worten. Nur die Zahlen der Entscheidung
// mitnehmen, keine Einheiten oder Spieler, die in der Zwischenzeit weiterkämpfen.
import { FELDROTTEN } from './hud-feldheer.js';
import { ok } from '../sim/mission.js';

const spalten = liste => liste.map(([k, n]) => [k, n, q => q[k]]);
const FELD = spalten([
  ['initial', 'Angetreten'], ['lost', 'Gefallen'], ['remaining', 'Im Feld'],
  ...FELDROTTEN.map(r => [r.k, r.n]), ['banner', 'Banner'],
]);
const FURT = spalten([['remaining', 'Unter Waffen'], ['lost', 'Gefallen'], ['killed', 'Feinde besiegt']]);

function siegesgrund(w) {
  const ziel = w.mission.goals[0], dorf = ziel.of.find(c => c.k === 'near');
  return ok(w, dorf) ? `Dein Heer hat den ${ziel.wo?.n || 'Fährhof'} eingenommen.` : 'Das gegnerische Heer hat sich aufgelöst.';
}

export function feldbilanz(w, mi, e) {
  const frei = w.mission?.id === 'field';
  if (!frei && mi?.id !== 'm15') return null;
  const t = e.t ?? w.over?.t ?? w.t;
  const seiten = w.pl.filter(q => q.goods).map(({ id, color, alive, stats, hist }) => {
    const heer = w.units.filter(u => u.pl === id && u.mil && u.u !== 'lord' && u.hp > 0 && !u.rm);
    const seite = { id, color, alive, remaining: heer.length };
    if (!frei) {
      // Die Furt hat Verstärkungen. Die Wochenkurve endet für beide am selben Takt.
      const kurve = hist.filter(r => r[0] < t).map(r => [r[0], r[5]]);
      kurve.push([t, heer.length]);
      return { ...seite, lost: stats.lost, killed: stats.killed, kurve };
    }
    // In der freien Schlacht tritt das ganze Heer zu Beginn an, ohne den Burgherrn.
    const entry = mi.prep?.find(q => q.pl === id);
    seite.initial = (id === 0 && w.mission?.stammStartZahl) || (entry?.steps || []).reduce((summe, schritt) => summe + schritt[2], 0);
    seite.lost = Math.max(0, seite.initial - heer.length);
    for (const r of FELDROTTEN) seite[r.k] = heer.filter(r.hat).length;
    seite.banner = heer.filter(u => u.u === 'banner').length;
    return seite;
  });
  let grund = e.why;
  if (!grund && e.win) grund = frei ? siegesgrund(w) : 'Der Fährhof ist in deiner Hand und der Heerweg von Lodenried ist frei.';
  return { t, zeit: w.time(), grund, seiten, spalten: frei ? FELD : FURT };
}
