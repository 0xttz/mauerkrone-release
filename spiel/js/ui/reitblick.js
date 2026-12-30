// Vor dem Rechtsklick nur die sichtbare Stellung beurteilen.
import { SCHLACHT as S } from '../data/schlacht.js';
import { RITT } from '../data/reiterstoss.js';
import { UNITS } from '../data/units.js';
import { kontaktPose } from '../render/verband.js';
import { deploymentSize, gesenkt, seite, verband, verbandVon } from '../sim/verband.js';
import { reachOf } from '../sim/army.js';
import { straightLine } from '../sim/burgform.js';
import { wankt } from '../sim/moral.js';

const warnung = txt => ({ txt, schlecht: 'achtung' });
const boden = u => u?.mil && u.hp > 0 && !u.rm && !u.up && !u.lk && !u.cl && !u.inside && !u.under && !u.crew;

export function reitblick({ game: g, stage, tasten, down }, id) {
  // Ein Folgeauftrag kann an ganz anderer Stelle beginnen.
  if (g.still || g.mode || down?.outside || down?.shift || tasten?.has('ShiftLeft') || tasten?.has('ShiftRight')) return;
  const w = g.world, ids = g.sel.units, A = verbandVon(w, w.unit(ids[0]));
  if (A?.g !== 'reiter' || A.pl !== g.me || A.oben || wankt(A) || (A.ph !== 'steht' && A.ph !== 'marsch') ||
      ids.length !== deploymentSize(w, A)) return;
  for (const i of ids) {
    const u = w.unit(i);
    if (u?.vb !== A.id || !boden(u) || u.o) return;
  }
  const t = w.unit(id);
  if (!boden(t) || !w.foe(g.me, t.pl) || !kontaktPose(stage, w, t)) return;
  const V = verbandVon(w, t);
  if (!V || V.oben || V.g === 'reiter' || A.zg === V.id ||
      (V.ph !== 'steht' && V.ph !== 'sammelt' && V.ph !== 'gedraenge')) return;

  // Reiter zielen auf das Fähnlein. Von der Mitte des ersten Glieds bis zum
  // ersten sichtbaren Mann in der Bahn messen, auch beim Zeigen ins letzte Glied.
  const dx = V.mx - A.x, dz = V.mz - A.z, d = Math.hypot(dx, dz);
  if (!d || d > S.SICHT) return;
  const linie = straightLine([Math.floor(A.x), Math.floor(A.z)], [Math.floor(V.mx), Math.floor(V.mz)]);
  // Keine Wegsuche und kein w.occ: Auch eine unsichtbare Fallgrube belegt eine Kachel.
  if (linie.some(([x, z]) => w.nav.solid[w.idx(x, z)])) return;
  let erster, weg = d + S.KOERPER.reiter;
  for (const u of stage.seen) {
    if (u.vb === A.id || !boden(u)) continue;
    const m = stage.mem.get(u.id);
    if (!m) continue;
    const x = m.x - A.x, z = m.z - A.z, vor = (x * dx + z * dz) / d;
    if (vor <= 0 || vor >= weg || Math.abs(x * dz - z * dx) > S.KOERPER.reiter * d || !kontaktPose(stage, w, u)) continue;
    erster = u; weg = vor;
  }
  if (!erster || !w.foe(g.me, erster.pl)) return;
  // Nur ein Punkt ohne vb: gesenkt darf keinem Angreifer einen Abprall melden.
  if (gesenkt(w, erster, { x: A.x, z: A.z })) {
    if (!stage.seen.some(u => u.vb === erster.vb && UNITS[u.u]?.vsMount && boden(u) && kontaktPose(stage, w, u))) return;
    return warnung(erster.vb === V.id ? 'Spießfront meiden' : 'Spieße im Weg');
  }
  if (erster.vb !== V.id) return;
  const reiter = w.unit(A.fu) || w.unit(ids[0]);
  if (weg + reiter.run <= RITT.galopp + reachOf(UNITS[reiter.u])) return warnung('Wenig Anlauf');

  const s = seite(V, A.x, A.z);
  if (!s) return;
  // Gebunden wie in aufprall(). Die Sperrfrist eines Moralereignisses ist dafür unerheblich.
  const G = V.ph === 'gedraenge' && V.geg !== A.id && w.t - V.kt < S.KONTAKT && verband(w, V.geg);
  const partner = G && w.unit(G.fu || G.ba);
  if (boden(partner) && kontaktPose(stage, w, partner)) {
    return { txt: s === 2 ? 'Anritt von hinten möglich' : 'Anritt in die Flanke möglich' };
  }
  if (V.ph === 'steht' && V.dicht && UNITS[erster.u]?.vsMount) return warnung('Erst die Spieße binden');
}
