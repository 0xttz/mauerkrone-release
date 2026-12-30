// Nur den Zeiger ändern. Die Befehle gehen beim Loslassen weiterhin an World.cmd.
import { BLD } from '../data/buildings.js';
import { schonGrund, schonUhr, friede } from '../sim/schonzeit.js';
import { vorAlsVerband } from '../render/verband.js';
import { reitblick } from './reitblick.js';
import { widderziel } from './widderziel.js';

const gilt = ({ world: w, me }) => w.opt?.friede > w.t && w.pl[me]?.alive && !w.pl[me].ai;
const gesperrt = txt => txt && { bild: 'forbid', schlecht: true, txt };
const marsch = txt => ({ bild: 'move', txt });

// Beim Gebäudeangriff leistet der Burgherr wegen seiner Aura nur Beistand (army.js).
// Gegen Truppen darf er selbst kämpfen. Helfer bekommen beim Rechtsklick eigene Marschziele.
const verstaerkung = 'Nimm z. B. Spießknechte dazu';
const bauGrund = (w, ids) => ids.length && ids.every(id => w.unit(id)?.u === 'lord')
  ? `Burgherr hilft nur · ${verstaerkung}` : '';

export function schonZiel(g, t, { x, z }) {
  return gilt(g) && schonGrund(g.world, { pl: g.me, t, x, z });
}

// Ein Auftrag mit Bodenpunkt bleibt ein Marsch, selbst wenn über dem Punkt eine Burg steht.
export function schonAuftrag(g, m, a) {
  if (!a.c) return;
  const t = m.o === 'stelle' ? 'heer' : m.o === 'target' || m.o === 'ignite' ? m.o : 'order';
  const grund = gilt(g) && schonGrund(g.world, { pl: g.me, t, o: m.o, pts: m.pts, ...a.c });
  if (grund && m.o === 'amove' && vorAlsVerband(g, a.c.x, a.c.z)) {
    return marsch('Schonzeit · Nur Fähnlein können vorrücken');
  }
  const sperre = gesperrt(grund || (m.o === 'att' && a.c.b && bauGrund(g.world, g.soldiers)));
  if (sperre || m.o !== 'att') return sperre;
  return widderziel(g, g.soldiers, a.c, a.txt);
}

export function schonKlick(controls, a, h) {
  const g = controls.game, w = g.world, pl = g.me, schon = gilt(g);
  const widder = (a.k === 'feind' || a.k === 'bau' || a.k === 'mauer') && g.sel.units.some(id => w.unit(id)?.u === 'ram');
  if (!schon && !widder && a.k !== 'bau') {
    // Nur die Absicht am Zeiger ergänzen. So bleibt der Maustipp für Neulinge erhalten.
    const ritt = a.k === 'feind' && !a.schlecht && reitblick(controls, a.id);
    if (ritt) { a.txt += ' · ' + ritt.txt; a.schlecht = ritt.schlecht; }
    return;
  }
  switch (a.k) {
    case 'nichts': {
      const b = g.sel.bld && w.bld(g.sel.bld);
      if (b && b.pl === pl && BLD[b.t].recruit && !h.bld) return gesperrt(schonZiel(g, 'rally', h));
      break;
    }
    case 'ziel': return gesperrt(schonGrund(w, { pl, t: 'target', tg: h.unit }));
    case 'gehen': return gesperrt(schonZiel(g, 'order', h));
    case 'hinauf': return gesperrt(schonZiel(g, 'order', a));
    case 'graben': case 'zuschuetten':
      return gesperrt(schonZiel(g, 'order', { x: Math.floor(h.x), z: Math.floor(h.z) }));
    case 'feind': case 'bau': case 'mauer': {
      // Bei gemischter Auswahl zählt das wirkliche Ziel jeder Gruppe. Helfer marschieren
      // nur bis vor den Feind, Schützen bis vor die Mauer. Keinen Probebefehl ausführen.
      let sperre = '', geht = false, greiftAn = false, geraet;
      controls.angriffsZiele(a, g.soldiers, (ids, c) => {
        if (!ids.length) return { ok: true };
        const grund = (schon && schonGrund(w, { pl, t: 'order', ...c })) || (c.o === 'att' && c.b && bauGrund(w, ids));
        if (grund) sperre ||= grund;
        else if (c.o === 'move' || c.o === 'amove') geht = true;
        else {
          greiftAn = true;
          if (widder && c.o === 'att') geraet = { ids, c };
        }
        return { ok: !grund };
      });
      if (geraet) {
        const rat = widderziel(g, geraet.ids, geraet.c, a.txt, controls, geht);
        if (rat?.bild === 'forbid') return rat;
        if (rat) Object.assign(a, rat); // Rechtsklick- und Trackpadhilfe für Neulinge behalten
      }
      if (greiftAn) return;
      if (geht && !schon) return marsch(sperre ? `Nur Helfer rücken vor · ${verstaerkung}` : 'Heranrücken');
      if (geht) return marsch((sperre ? 'Ein Teil rückt vor' : 'Heranrücken') + ` · Noch ${schonUhr(friede(w))} Schonzeit`);
      return gesperrt(sperre);
    }
  }
}
