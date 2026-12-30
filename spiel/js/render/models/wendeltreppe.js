// Innere steinerne Wendeltreppe fuer Tuerme und Torhaeuser: Mittelspindel, Keil-Stufen, gewendelte Schachtwand (nach innen zeigend) und Wandfackel.
import { Vector3 } from '../../../lib/three.webgpu.js';
import { Mesher, LAY } from '../kit.js';
import { LAY_SCALE } from '../textures.js';
import { pack } from '../backen.js';
import { P } from '../palette.js';
import { STEIN } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z);
const { sin, cos, max, min, abs, round, PI } = Math;
const dim = (c, f) => c.map(v => v * f);
const angleDiff = (a, b) => { let d = (a - b) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return d; };

const CACHE = new Map();

export function wendeltreppeData(r, top, turns, a0) {
  const key = `${r.toFixed(2)}|${top.toFixed(2)}|${turns.toFixed(2)}|${a0.toFixed(2)}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  const m = new Mesher();
  m.seed = 29;
  const spR = max(0.12, r * 0.23);
  const wandSt = { c: dim(STEIN.stone, 0.72), lay: LAY.ASHLAR, ao: 0.62 };
  const spindelSt = { c: dim(STEIN.cap, 0.9), lay: LAY.PLAIN, ao: 0.78 };
  const trittSt = { c: STEIN.deck, lay: LAY.ASHLAR, ao: 0.92 };
  const stirnSt = { c: dim(STEIN.stone, 0.85), lay: LAY.PLAIN, ao: 0.74 };
  const unterSt = { c: dim(STEIN.core, 0.68), lay: LAY.PLAIN, ao: 0.56 };

  // 1. Steinerne Mittelspindel
  m.cyl(0, 0, 0, spR, spR * 0.96, top + 0.14, 10, { ...spindelSt, topO: { c: STEIN.cap, lay: LAY.PLAIN } });

  // 2. Rechtsdrehende Keilstufen (im Uhrzeigersinn aufwaerts: Winkel sinkt mit der Hoehe)
  const steps = max(10, round(top * 3.2));
  const rIn = spR * 0.92, rOut = r * 0.99;
  const totalSpan = turns * 2 * PI;
  const stepAng = totalSpan / steps;
  const thick = max(0.13, top / steps * 0.82);
  const sA = 1 / LAY_SCALE[LAY.ASHLAR];

  for (let k = 0; k < steps; k++) {
    const a1 = a0 - k * stepAng + 0.03;
    const a2 = a0 - (k + 1) * stepAng - 0.04;
    const yTop = (k + 1) / steps * top;
    const yBot = max(0, yTop - thick);
    const s1 = sin(a1), c1 = cos(a1), s2 = sin(a2), c2 = cos(a2);

    const it1 = V(s1 * rIn, yTop, c1 * rIn), ot1 = V(s1 * rOut, yTop, c1 * rOut);
    const it2 = V(s2 * rIn, yTop, c2 * rIn), ot2 = V(s2 * rOut, yTop, c2 * rOut);
    const ib1 = V(s1 * rIn, yBot, c1 * rIn), ob1 = V(s1 * rOut, yBot, c1 * rOut);
    const ib2 = V(s2 * rIn, yBot, c2 * rIn), ob2 = V(s2 * rOut, yBot, c2 * rOut);

    // Trittflaeche oben (+y)
    m.tri(it1, ot1, ot2, [rIn * sA, 0], [rOut * sA, 0], [rOut * sA, stepAng * rOut * sA], trittSt);
    m.tri(it1, ot2, it2, [rIn * sA, 0], [rOut * sA, stepAng * rOut * sA], [rIn * sA, stepAng * rIn * sA], trittSt);
    // Unterseite (-y)
    m.quad(ib1, ib2, ob2, ob1, unterSt);
    // Antritt-Setzstufe (a1 Seite)
    m.quad(ib1, ob1, ot1, it1, stirnSt);
    // Rueckwand der Stufe (a2 Seite)
    m.quad(ob2, ib2, it2, ot2, unterSt);
    // Aussenwange
    m.quad(ob1, ob2, ot2, ot1, stirnSt);
  }

  // 3. Innere Schachtwand (Dreiecke zeigen nach innen, damit die vordere Wandhaelfte von aussen unsichtbar bleibt)
  const segs = 16, rWall = r + 0.02, rows = max(3, round(top / 1.5)), sW = 1 / LAY_SCALE[LAY.ASHLAR];
  for (let row = 0; row < rows; row++) {
    const y0 = top * row / rows, y1 = top * (row + 1) / rows;
    for (let i = 0; i < segs; i++) {
      const p = i * 2 * PI / segs, q = (i + 1) * 2 * PI / segs, mid = (p + q) / 2;
      if (y1 <= 1.65 && abs(angleDiff(mid, a0)) < 0.55) continue; // Torbogen unten zur Tuerschwelle
      const ax = sin(p) * rWall, az = cos(p) * rWall, bx = sin(q) * rWall, bz = cos(q) * rWall;
      const a = V(ax, y0, az), b = V(bx, y0, bz), c = V(bx, y1, bz), d = V(ax, y1, az);
      const u0 = p * rWall * sW, u1 = q * rWall * sW, v0 = y0 * sW, v1 = y1 * sW;
      const na = V(-sin(p), 0, -cos(p)), nb = V(-sin(q), 0, -cos(q));
      m.tri(b, a, d, [u1, v0], [u0, v0], [u0, v1], wandSt, nb, na, na);
      m.tri(b, d, c, [u1, v0], [u0, v1], [u1, v1], wandSt, nb, na, nb);
    }
  }

  // 4. Kleine Wandfackel auf halber Hoehe an der Rueckwand
  const fa = a0 + PI, fy = min(top - 0.65, max(1.3, top * 0.52)), fr = rWall - 0.14;
  const fx = sin(fa) * fr, fz = cos(fa) * fr;
  m.beam(sin(fa) * rWall, fy - 0.12, cos(fa) * rWall, fx, fy + 0.08, fz, 0.045, { c: P.iron, lay: LAY.METAL, noAO: true });
  m.box(fx, fy + 0.08, fz, 0.075, 0.11, 0.075, { c: [1.0, 0.52, 0.12], lay: LAY.GLOW, skip: '', noAO: true });

  const data = pack(m);
  CACHE.set(key, data);
  return data;
}
