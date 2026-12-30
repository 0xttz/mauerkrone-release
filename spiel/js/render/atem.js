// Sichtbarer Atem bei Frost: ein kleines Woelkchen je Ausatmen vor Mund und Nuestern, nur nahe der Kamera. Wer geht, atmet schneller, jeder in seinem eigenen Takt.
// Aufruf aus schrittstaub.js, liest nur die Welt. Hoechstens 45 Woelkchen je Sekunde.
import { UNITS } from '../data/units.js';
import { hash2 } from '../core/rng.js';

const { hypot, min, floor, sin, cos } = Math, WEIT = 44, JE_SEK = 45, HAUCH = [0.80, 0.84, 0.90];
const WILD = { deer: [0.72, 0.42], stag: [0.83, 0.47], wolf: [0.38, 0.40] }; // Nüstern: Höhe und Abstand vor der Mitte (tier-eigen.js, MASSE)
let uhr = 0, frei = 0;
export function atem(f, w, view, dt, FX, schnee) {
  uhr += dt; frei = min(6, frei + JE_SEK * dt); if (schnee < 0.3 || view.dist > WEIT || f.n > f.max * 0.7) return;
  const { T, RISE } = FX, F = f.F, R = view.dist * 0.75 + 4, stark = min(1, (WEIT - view.dist) / 12) * min(1, schnee * 1.4);
  for (const u of w.units) {
    if (u.inside || u.under || u.up || !(u.hp > 0) || hypot(u.x - view.x, u.z - view.z) > R) continue;
    const D = UNITS[u.u], tier = u.u === 'wild' ? WILD[u.kind] : null; if (D?.engine || u.anim === 'dead' || u.u === 'wild' && (!tier || u.anim === 'eat')) continue; // Gerät atmet nicht, Erlegtes nicht mehr, und wer äst, hat die Nase im Gras
    const ross = !!D?.mount, v = u.ox === undefined ? 0 : hypot(u.x - u.ox, u.z - u.oz) * 10, takt = (v > 0.5 ? 1.5 : 2.6) * (0.85 + 0.3 * hash2(u.id, 3, 7)), a = uhr / takt + hash2(u.id, 11, 5); if (floor(a) === floor(a - dt / takt)) continue; if (frei < 1) return;
    const s = sin(u.yaw), c = cos(u.yaw), vx = v > 0.5 ? (u.x - u.ox) * 6 : 0, vz = v > 0.5 ? (u.z - u.oz) * 6 : 0;
    for (let n = ross ? 2 : 1; n > 0; n--) { const pferd = n === 2, l = tier ? tier[1] : pferd ? 0.92 : ross ? 0.18 : 0.15, y = u.y + (tier ? tier[0] : pferd ? 1.12 : ross ? 1.62 : 0.93); if (!f.sees(u.x, y, u.z, 1)) break; frei--;
      const o = f.p(T.schleier, u.x + s * l, y, u.z + c * l, s * 0.35 + vx, 0.05, c * 0.35 + vz, pferd ? 1.9 : 1.6, pferd ? 0.08 : 0.05, pferd ? 0.52 : 0.36, HAUCH, (pferd ? 0.42 : 0.34) * stark); F[o + RISE] = 0.12; }
  }
}
