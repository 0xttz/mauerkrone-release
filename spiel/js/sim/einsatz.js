// Gassendienste. Der letzte Schritt endet eine Schaufel- bzw. Netzlänge vor
// dem Ziel. Ist dieser Platz verbaut, versucht man es von der anderen Seite.
import { beiseite } from '../core/dorfplan.js';

export function kehrplatz(w, u, ziel, haufen) {
  const [x, z] = haufen && beiseite(w, u.pl).get(ziel.id) || [ziel.x, ziel.z];
  const a = Math.atan2(x - u.x, z - u.z), i = w.idx(x, z);
  for (const d of [0, 1, -1, 2, -2, 3]) {
    const X = x - 0.48 * Math.sin(a + d), Z = z - 0.48 * Math.cos(a + d), j = w.idx(X, Z);
    if (w.nav.pass(j, u.pl) && (i === j || w.nav.reach(i, j, u.pl))) return [X, Z, a + d];
  }
  return [x, z, a];
}

// Auf halbem Weg hat womöglich schon jemand anders geholfen. Nur den
// Außeneinsatz abbrechen: PLAN bringt einen vollen Eimer an seinen Platz.
export function erledigt(w, u, k) {
  const Q = u.q, o = Q[0];
  if (!o || u.pauseT > w.t) return false;
  if (k === 'fire') {
    const i = o[0] === 'go' ? 2 : o[0] === 'do' ? 1 : 0, f = Q[i];
    return f?.[1] === 'dowse' && !(w.bld(f[2])?.burn > 0);
  }
  if (k === 'clean') {
    const f = Q.at(-2)?.[0] === 'sweepw' ? Q.at(-2) : Q.at(-1);
    if (f[0] !== 'sweepw' || w.waste.some(h => h.id === f[1] && h.pl === u.pl)) return false;
    // Ist der zweite Haufen schon weg, bleibt der abgestellte Eimer
    // trotzdem hier. Den Ladevorgang erst zu Ende bringen.
    if (Q.some(q => q[0] === 'load' && q[1] === 'waste' && q[4] !== undefined)) {
      if (o[0] === 'do' && o[1] === 'sweep') o[2] = 1;
      return false;
    }
    return true;
  }
  if (k === 'guard' && Q.at(-1)[1] === 'arrest') {
    const c = w.unit(Q.at(-1)[2]);
    return !c || c.hp <= 0 || c.crim !== 1 || o[1] === 'arrest' && Math.hypot(u.x - c.x, u.z - c.z) > 1.5;
  }
  if (k === 'priest' && o[1] === 'bless' && Q[1]?.[0] === 'bless') {
    // Ein persönlicher Segen gilt dem Vorübergehenden, auch wenn dieser
    // während der Geste weiterläuft. Messe und Andacht haben eigene Plätze.
    const c = w.unit(u.lastV);
    if (!c || c.hp <= 0 || c.inside) return true;
    if (Math.hypot(u.x - c.x, u.z - c.z) > 3.1) Q.unshift(['near', c.id, 1.6]);
    else u.yaw = Math.atan2(c.x - u.x, c.z - u.z);
  }
  if (k === 'ratter' && Q.at(-1)[1] === 'dogs') {
    // Ratten laufen weiter. Das Netz folgt der nächsten eigenen Ratte.
    // Ist sie außer Reichweite, plant die Fängerin einen neuen Anlauf.
    const geht = o[0] === 'go' || o[0] === 'in';
    if (geht && u.inb) return false;
    const x = geht ? o[1] : u.x, z = geht ? o[2] : u.z;
    let nah = null, d = (geht ? 1.15 : 1.35) ** 2;
    for (const r of w.rats) if (r.pl === u.pl) {
      const e = (r.x - x) ** 2 + (r.z - z) ** 2;
      if (e < d) { d = e; nah = r; }
    }
    if (!nah) return true;
    if (!geht) u.yaw = Math.atan2(nah.x - u.x, nah.z - u.z);
  }
  return false;
}
