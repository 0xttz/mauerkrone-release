// Kleine Bronzeschale neben dem Messplatz. Die Glut bleibt unter dem Rand.
// Im Gebäude gebacken, der Anker liegt direkt unter der Austrittsstelle.
import { LAY, lin } from '../kit.js';
import { P } from '../palette.js';

const bronze = { c: lin('#aa783c'), lay: LAY.METAL, skip: 't' };
export function rauchschale(m, x, y, z) {
  m.cyl(x, y - 0.008, z, 0.078, 0.028, 0.061, 7, bronze);
  m.cyl(x, y + 0.053, z, 0.028, 0.022, 0.196, 7, bronze);
  m.cyl(x, y + 0.249, z, 0.022, 0.108, 0.073, 7, bronze);
  m.cyl(x, y + 0.322, z, 0.108, 0.113, 0.019, 7, { ...bronze, c: P.gold });
  m.cyl(x, y + 0.341, z, 0.113, 0.09, 0.005, 7, { c: P.gold, lay: LAY.METAL, topO: { c: lin('#352929'), lay: LAY.PLAIN } });
  m.anchor('weihrauch', x, y + 0.266, z);
}
