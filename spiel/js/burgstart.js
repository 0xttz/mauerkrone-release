// Freies Bauen auf den Einzelkarten. Der Entwurf stammt vom Burgherrn,
// Partei, Bauweise und Banner bleiben beim Spieler. Keine Missionsziele.
import { CASTLES } from './data/castles.js';
import { mapById } from './data/maps.js';
import { prepare } from './data/missions/prep.js';

export const GRUNDRISSE = Object.keys(CASTLES).filter(id => !CASTLES[id].fest);
export const einzelkarte = k => k?.art === 'bauen' && k.players === 1;
export const burgplan = (k, id) => einzelkarte(k) && GRUNDRISSE.includes(id) ? id : null;

// Vorschau und Spielstart setzen denselben Ring um den tatsächlichen Sitz.
// prepare bestimmt die Ausrichtung aus Gelände und Zufahrten.
export function uebernehmen(w, setup) {
  const castle = burgplan(mapById(setup.ref), setup.burgstart);
  if (!castle || setup.kind !== 'sandbox' || setup.mission || setup.fehde ||
      w.pl.length !== 1 || w.pl[0].ai || !w.pl[0].keep || w.map.starts.length !== 1) return;
  const fehlt = prepare(w, { prep: [{ pl: 0, castle, phase: 1, guard: false }] });
  if (fehlt.length) throw new Error('Der Grundriss passt nicht auf diesen Bauplatz.');
}
