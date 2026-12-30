// Danzig vor der Bresche. Die Mangen zeigen, wo es ernst wird, auch wenn der
// Leiterhaufen schon um die Burg zieht. Ein Ausfall kann die Schieber allein treffen.
import { FRAKTIONEN } from '../data/fraktionen.js';
import { FELDHERR } from '../data/schlacht-feldherr.js';
import { UNITS } from '../data/units.js';
import { seen } from './army.js';
import { stufe } from './bresche.js';

const stadt = FRAKTIONEN.danzig, wand = UNITS.mantlet, armbrust = UNITS.xbowman;
const abstand = (u, x, z) => Math.hypot(u.x - x, u.z - z);
export function schirmgasse(S, A, lage) {
  const { w, p } = S;
  if (p.partei !== stadt.id || p.ai?.lord !== stadt.herr || p.lord !== stadt.leiter ||
      p.ai.feld || p.ai.wache || w.mission || w.flags.pr || w.flags.heer || w.flags.lauf || w.opt.tagebuch) return lage?.bow;
  if (!lage) {
    // Nur neu gemusterte Züge. Ältere Spielstände haben diesen Auftrag nicht.
    if (A.st === 'sammeln' && A.e.includes('catapult') && A.ids.some(id => w.unit(id)?.u === 'xbowman')) A.schirmgasse = {};
    return;
  }
  const { E, bow, K } = lage, g = A.schirmgasse;
  if (!g || A.st !== 'oeffnen' || A.m || A.cv > w.t) return bow;
  // Wie bei inRotten() höchstens zehn Mann. Leitertrupps sind in bow bereits ausgespart.
  const team = bow.filter(u => u.u === 'xbowman' && u.pl === p.id && !u.up && !u.under && !u.inside && !u.vb && !u.crew).slice(0, 10);
  if (team.length < 3) return bow;
  // Erst muss die Mangenbesatzung den Wehrgang einsehen, beim Nachzug
  // mindestens eine Schirmbesatzung. Es gilt dieselbe Tarnung wie im Kampf.
  const wehrschuetze = (q, zeuge) => q.up && w.foe(p.id, q.u.pl) && q.r > armbrust.rng - wand.cover / 2 &&
    abstand(zeuge, q.x, q.z) <= FELDHERR.SICHT && seen(w, zeuge, q.u);
  const besetzt = e => e?.pl === p.id && e.hp > 0 && !e.rm && !e.under && e.cw?.some(id => {
    const u = w.unit(id);
    return u?.pl === p.id && u.crew === e.id && u.hp > 0 && !u.rm && A.ids.includes(id) && abstand(u, e.x, e.z) < 2.4; // wie tickEngine
  });
  const move = (us, x, z, dir) => S.cmd({ t: 'order', ids: us.map(u => u.id), heer: 2, o: 'move', x, z, dir }).ok;
  const frei = (u, x, z) => w.inside(x, z, 2) && w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), p.id);
  if (!g.sw) {
    const paar = E.filter(e => e.u === 'mantlet' && !e.o && !e.oq?.length && !e.dock && besetzt(e) &&
      !A.P?.hf?.some(h => h.sw?.includes(e.id))).slice(0, 2);
    if (paar.length < 2) return bow;
    // Nur eine tatsächlich beschossene, aufgerissene Mauer und sichtbare Schützen auf dem Wehrgang.
    const mange = E.find(e => e.u === 'catapult' && besetzt(e) && e.ammo > 0 && e.o?.k === 'wall' &&
      w.wk[e.o.i] && stufe(w.whp[e.o.i] / w.wallHp(e.o.i)) >= 2);
    if (!mange) return bow;
    const i = mange.o.i, x = i % w.N + 0.5, z = Math.floor(i / w.N) + 0.5;
    let ziel, nah = 9;
    for (const q of K.S) {
      if (!wehrschuetze(q, mange)) continue;
      const d = abstand(q, x, z);
      if (d < nah) { ziel = q; nah = d; }
    }
    if (!ziel) return bow;
    const [cx, cz] = A.camp, dir = Math.atan2(ziel.x - cx, ziel.z - cz), dx = Math.sin(dir), dz = Math.cos(dir);
    const r = armbrust.rng - wand.cover, mx = ziel.x - dx * r, mz = ziel.z - dz * r;
    const quer = u => u.x * dz - u.z * dx;
    paar.sort((a, b) => quer(a) - quer(b) || a.id - b.id);
    const plaetze = paar.map((e, k) => [mx + dz * (k - 0.5) * wand.cover, mz - dx * (k - 0.5) * wand.cover]);
    const bx = mx - dx * wand.cover / 2, bz = mz - dz * wand.cover / 2;
    if (team.some(u => !frei(u, bx, bz)) || paar.some((e, k) => !frei(e, ...plaetze[k]))) return bow;
    if (paar.every((e, k) => move([e], ...plaetze[k], dir))) Object.assign(g, { sw: paar.map(e => e.id), x: bx, z: bz, dir });
    return bow;
  }
  const waende = g.sw.map(id => w.unit(id));
  if (waende.some(e => !besetzt(e) || abstand(g, e.hx, e.hz) > wand.cover) ||
      !K.S.some(q => abstand(q, g.x, g.z) < armbrust.rng && waende.some(e => wehrschuetze(q, e)))) return bow;
  if (!g.ids) {
    // Den Vorsprung an der Fahrt messen. Auch der vorderste Schütze darf die Wände nicht überholen.
    const rest = Math.max(...waende.map(e => abstand(e, e.hx, e.hz))) / wand.spd;
    const dx = Math.sin(g.dir), dz = Math.cos(g.dir);
    if (team.some(u => u.o || u.tg || (g.x - u.x) * dx + (g.z - u.z) * dz < rest * armbrust.spd || !frei(u, g.x, g.z))) return bow;
    if (!move(team, g.x, g.z, g.dir)) return bow;
    g.ids = team.map(u => u.id);
  }
  return bow.filter(u => !g.ids.includes(u.id));
}
