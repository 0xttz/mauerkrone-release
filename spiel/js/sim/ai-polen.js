// Zweites Treffen im Aufbaugefecht. Spielidee zum gefährdeten Banner.
import { FRAKTIONEN } from '../data/fraktionen.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { glieder, verband, stark } from './verband.js';

const D = T.FELDHERR;
export function polen({ p, w, B }) {
  // Partei schaltet frei. Ein persönlicher Burgherr im selben Wappen bleibt bei seiner eigenen Führung.
  const F = FRAKTIONEN.polen;
  return p.partei === F.id && p.lord === F.leiter && p.ai?.lord === F.herr && B.w && !w.mission && !p.ai.feld && !p.ai.wache;
}

// Nur mit kurzem, freiem Rückweg sammeln. Hinter der nächsten Mauer kann ein Platz
// erreichbar sein und trotzdem einen langen Marsch um das Hindernis verlangen.
function platz(w, pl, von, fx, fz, yaw, weit) {
  if (w.nav.solid[von]) return null;
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  for (const seit of [0, -T.STELL.treffen, T.STELL.treffen]) {
    const x = fx - dx * weit - dz * seit, z = fz - dz * weit + dx * seit;
    if (w.inside(x, z, 2) && w.nav.clear(von, w.idx(x, z), pl, Infinity)) return { x, z, yaw };
  }
  return null;
}

export function zweitesTreffen(A, fuss) {
  const { S, cx, cz, yaw, g } = A;
  if (!polen(S) || g.geht || fuss.length < T.SOLL.fuss) return null;
  if (!A.Z.some(z => z.V && !z.fern && z.ph !== 'flieht' && z.ph !== 'weicht')) return null;
  const { w, p } = S, von = w.idx(cx, cz);
  if (!platz(w, p.id, von, cx, cz, yaw, T.STELL.treffen)) return null;

  // Ein Drittel, höchstens ein Fähnlein. Die Spieße vorn sollen weiter Reiter abfangen.
  const n = Math.min(Math.round(fuss.length / 3), T.SOLL.fuss);
  const kandidaten = fuss.filter(u => {
    const V = verband(w, u.vb);
    return UNITS[u.u].gold && u.u !== 'banner' && !u.inside && u.hp >= u.mhp * T.ABLOESEN.frisch &&
      (!V || (stark(V) && V.ph !== 'gedraenge' && V.mo >= T.MORAL.wankt)) && w.nav.reach(w.idx(u.x, u.z), von, p.id);
  });
  // Bei gleicher Eignung die hinteren Reihen nehmen, damit nicht beide Treffen tauschen müssen.
  const mut = u => T.MORAL.mut[u.u] ?? T.MORAL.sonst;
  const dx = Math.sin(yaw), dz = Math.cos(yaw), tiefe = u => u.x * dx + u.z * dz;
  kandidaten.sort((a, b) => mut(b) - mut(a) || UNITS[b.u].spd - UNITS[a.u].spd || tiefe(a) - tiefe(b) || a.id - b.id);
  const vorne = Math.ceil((fuss.length - n) * D.SPIESS);
  const spiesse = kandidaten.filter(u => UNITS[u.u].vsMount);
  const wand = new Set(spiesse.slice(-vorne));
  const auswahl = kandidaten.filter(u => !wand.has(u));
  return auswahl.length >= n ? new Set(auswahl.slice(0, n)) : null;
}

// Ein verlorenes Banner oder eine wankende Reihe braucht sofort Hilfe. Sonst erst
// nach echter Bindung, früher in Unterzahl. Ein Schuss oder bloßes Warten genügt nicht.
export function entsatz(A, V, vorn, notfall) {
  const { w } = A.S, von = w.idx(V.mx, V.mz);
  const erreichbar = z => w.nav.reach(von, w.idx(z.x, z.z), V.pl, true);
  if (notfall && erreichbar(notfall)) return notfall;
  let ziel = null, moral = Infinity;
  for (const q of vorn) {
    // Beim Gegenstoß setzt „vor“ die eben noch gebundene Reihe im selben Takt auf Marsch.
    const antritt = q.ph === 'marsch' && q.bef === 'vor' && q.pt === w.t && w.t - q.kt < T.KONTAKT;
    if ((q.ph !== 'gedraenge' && !antritt) || w.t - q.kt > T.LOESEN || q.mo >= moral) continue;
    const fest = w.t - q.pt >= (q.nf >= q.n ? T.LOESEN : D.UMGEHEN.warten);
    if (!q.baT && q.mo >= T.MORAL.wankt && (!fest || q.nf * T.MORAL.uebermacht < q.n)) continue;
    const z = A.Z.find(z => z.id === q.geg && z.ph === 'gedraenge');
    if (z && erreichbar(z)) { ziel = z; moral = q.mo; }
  }
  return ziel;
}

// In der Engstelle zählt die Tiefe der aufgestellten Front, nicht die Länge der
// Marschkolonne. Ist der Platz verstellt, seitlich ausweichen oder am letzten Platz bleiben.
export function sammelpunkt(A, V, vorn, f) {
  const { w } = A.S;
  const tief = Math.max(0, ...vorn.map(q => (glieder(q.n, q.W) - 1) * q.gl));
  const k = tief + T.STELL.treffen + (A.rolle('s').length ? D.SCHUETZEN : 0);
  return platz(w, V.pl, w.idx(V.mx, V.mz), f.x, f.z, f.yaw, k);
}
