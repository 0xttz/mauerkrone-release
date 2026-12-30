// Nur die einfachen Bauaufträge im Einstieg. Der Wegweiser zählt schon den
// Bauplatz, die Mission erst das fertige Haus. Beides in derselben Zeile zeigen.
import { UNDO_TICKS } from '../data/balance.js';
import { ding, hat, sperre, ware } from './hud-info.js';

export const einstieg = w => /^(lehre[123]|m01)$/.test(w?.mission?.id);

// Beim Setzen ist der Bau bezahlt. Für die Lieferung zählt der echte
// Arbeitsauftrag. Beim Hinweg zum Lager ist noch kein Holz unterwegs.
function arbeit(w, offen) {
  let abholung;
  for (const b of offen) {
    for (const id of b.site?.workers || []) {
      const u = w.unit(id), j = u?.siteJob;
      if (j?.id !== b.id || u.job !== b.id || u.pl !== b.pl || u.hp <= 0 || u.rm) continue;
      if (j.phase === 'carry' && u.carry === j.material) return ware(j.material) + ' unterwegs';
      if (j.phase === 'fetch') abholung = j.material;
    }
  }
  if (abholung) return ware(abholung) + ' wird geholt';
  if (offen.every(b => b.site && !b.site.workers.length && b.born < w.t)) return 'auf Arbeiter warten';
  const [b] = offen;
  return offen.length === 1 && b.prog > 0 ? Math.floor(b.prog * 100) + ' %' : 'abwarten';
}

// Nur für eine noch zu setzende Baustelle kann im Lager etwas fehlen.
// Bei mehreren möglichen Bauarten (Torhaus) keinen einzelnen Preis unterstellen.
function mangel(w, g) {
  if (Array.isArray(g.b)) return '';
  const p = w.pl[0], s = sperre(w, p, g.b);
  if (s?.k !== 'fehlt') return '';
  const n = Math.ceil(ding(g.b).cost[s.g] - hat(p, s.g));
  return `Zum Setzen ${n === 1 ? 'fehlt' : 'fehlen'} ${n} ${ware(s.g)}`;
}

export function lehrbau(w, g, fertig, soll) {
  if (!einstieg(w) || g.done || g.pl || g.opt || g.each || g.lvl || g.hold || g.below) return null;
  if (fertig >= soll) return { t: fertig + ' fertig', f: null };
  const arten = [g.b].flat();
  const offen = w.blds.filter(b => b.pl === 0 && !b.gone && b.prog < 1 && arten.includes(b.t));
  const n = offen.length, fehlt = soll - fertig - n;
  const knapp = fehlt > 0 && mangel(w, g);
  if (!fertig && !n && !knapp) return null;

  // Ein zusätzlicher Bau darf weder den Balken füllen noch das Ziel abschließen.
  const relevant = offen.sort((a, b) => b.prog - a.prog).slice(0, soll - fertig);
  const anteil = relevant.reduce((sum, b) => sum + b.prog, fertig) / soll;
  const pausiert = offen.filter(b => b.site && !b.on).length, aktiv = n - pausiert;
  const teile = [];
  if (fertig) teile.push(fertig + ' fertig');
  if (aktiv) teile.push(soll === 1 && n === 1 ? 'Im Bau' : aktiv + ' im Bau');
  if (pausiert) teile.push((soll === 1 && n === 1 ? 'Bau' : pausiert) + ' pausiert');
  if (fehlt < 0) {
    teile.push(soll === 1 ? '1 genügt' : soll + ' genügen');
    const u = w.pl[0].undo?.at(-1);
    if (u && !u.weg && w.t - u.t <= UNDO_TICKS && offen.some(b => b.id === u.id && !b.burn))
      teile.push('„Zurücknehmen“ im Baumenü');
  } else if (fehlt > 0) {
    teile.push(knapp || 'noch ' + fehlt + ' setzen');
  } else if (pausiert) {
    teile.push('„Weiter“ wählen');
  } else if (offen.some(b => b.site?.reason === 'nostore')) {
    teile.push('Lagerplatz prüfen');
  } else if (offen.some(b => b.site?.reason === 'blocked')) {
    teile.push('Zugang prüfen');
  } else if (!fertig) {
    teile.push(arbeit(w, offen));
  }
  return { t: teile.join(' · '), f: anteil || null };
}
