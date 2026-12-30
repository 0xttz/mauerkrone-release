// Nur für die Vorschau. Wie individualOrders in army.js zählt beim Einheitenziel
// die Bodenverbindung zum Gegner, auch wenn der Strahl daneben ein Tor trifft.
import { nodeOf } from '../sim/move.js';
import { kontaktPose } from '../render/verband.js';

export function widderziel(g, ids, ziel, text, controls, helfer = false) {
  const w = g.world, widder = [];
  let angriff = false;
  for (const id of ids) {
    const u = w.unit(id);
    if (!u || u.crew || u.dock || u.under || u.rm || u.hp <= 0) continue;
    if (u.u === 'ram') widder.push(u);
    else angriff = true;
  }
  if (!widder.length) return;
  if (!ziel.tg) return widder.some(u => !u.cw?.length) ? { txt: text + ' · Widder braucht Rüstmeister', schlecht: 'achtung' } : undefined;

  const t = w.unit(ziel.tg), stage = controls?.stage || g.stage, fog = controls?.hud?.karte?.fog;
  if (!t || (fog?.length === w.nav.S && !fog[w.idx(t.x, t.z)]) || (stage?.mem && !kontaktPose(stage, w, t))) {
    return { txt: 'Ziel außer Sicht', bild: 'forbid' };
  }

  // Kein Probebefehl und keine Wegsuche. Bei freiem Weg bleibt der alte Auftrag bestehen.
  const vor = widder.filter(u => !w.nav.reach(nodeOf(w, u), nodeOf(w, t), g.me, true));
  const teil = angriff ? 'Feind angreifen · ' : helfer ? 'Helfer heranführen · ' : '';
  if (!vor.length) return { txt: teil + 'Kein neuer Befehl für den Widder', bild: angriff ? 'attack' : helfer ? 'move' : 'forbid' };
  const was = vor.length === widder.length ? 'Widder vorrücken lassen' : 'Einige Widder vorrücken lassen';
  const wartet = vor.some(u => !u.cw?.length);
  return { txt: teil + was + (wartet ? ' · Rüstmeister fehlt' : ''), bild: angriff ? 'attack' : 'amove', schlecht: wartet && 'achtung' };
}
