// Was jemand vor vollem Lager neben sich abgestellt hat (weile() in js/sim/gewerk.js): dieselbe Last, die er eben noch trug, auf dem Boden. Es folgt aus seiner Schrittliste, also liegt es auch nachts und nach dem Laden dort.
import { Sphere } from '../../lib/three.webgpu.js';
import { Mesher } from './kit.js';
import { FigMesher } from './figures/mesh.js';
import { J } from './figures/gelenke.js';
import { LOADS } from './figures/props.js';
import { gelagert } from '../sim/gewerk.js';
import { hoflast } from './werkstueck-hof.js';
import { hash2 } from '../core/rng.js';

const { sin, cos, min, max } = Math, VOR = 0.30, neutral = [1, 1, 1], _s = new Sphere(); // so weit vor ihm setzt er ab, wie am Lager (lagergriff.js)
// Das Netz der Last aus figures/props.js, vom Körper gelöst: mittig über dem Boden
export function lastform(g) {
  const f = new FigMesher(J), m = new Mesher(); LOADS[g].make(f); m.groundAO = false;
  const V = f.v, x = V.map(p => p.x), z = V.map(p => p.z), cx = (min(...x) + max(...x)) / 2, cz = (min(...z) + max(...z)) / 2, y0 = min(...V.map(p => p.y));
  for (const i of f.idx) { const p = V[i]; m.pos.push(p.x - cx, p.y - y0, p.z - cz); m.nor.push(p.nx, p.ny, p.nz); m.uv.push(p.u, p.v); m.col.push(p.r, p.g, p.b); m.aux.push(p.lay, p.ao, m.bodenlos ?? 0, 0); }
  return m;
}
export function drawAbgestelltUnit(w, u, view, frustum) {
  if (u.u !== 'civ' || !u.job || u.carry) return; const o = gelagert(u); if (!o || !LOADS[o.last]) return;
  const s = sin(o.a), c = cos(o.a), x = o.x + s * VOR, z = o.z + c * VOR, y = w.hAt(x, z); _s.center.set(x, y, z); _s.radius = 1; if (!frustum.intersectsSphere(_s)) return;
  const g = hoflast(u, o.last);
  view.siteProp('last-' + g, () => lastform(g)).put(x, y, z, c, s, neutral, 1, 0, hash2(u.id, 4, 2));
}
export function drawAbgestellt(w, view, frustum) {
  for (const u of w.units) drawAbgestelltUnit(w, u, view, frustum);
}
