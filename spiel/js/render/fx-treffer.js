// Treffer, die man auch aus der Spielkamera sieht: Splitter aus Holz, Erdbrocken, Pfeileinschlag, Funken beim Hieb. Kurz und kräftig, nach einer halben Sekunde ist die Sicht wieder frei.
// Ersetzt die gleichnamigen Einträge von BURST in fx.js, das auch die Werkzeuge übergibt
import { TAU } from '../core/math.js';

const { round, sqrt } = Math;
export const treffer = ({ T, C, P, LIFE, ROT, RISE, rnd, rs, rr, puffs, bits, spark, BURST }) => ({
  woodhit: (f, x, y, z, o, s) => { puffs(f, x, y, z, round(3 + 2 * s), 1.2 * s, 0.85 * s, C.dust, 0.46, 0.7); bits(f, T.chip, x, y, z, round(9 + 6 * s), 3.3 * sqrt(s), 0.125, [C.wood, P.woodPale, P.wood], o.dir); },
  arrowhit: (f, x, y, z, o, s) => { puffs(f, x, y, z, 3, 0.7, 0.62, f.snowy(o.c || C.dust, 1), 0.52, 0.6); bits(f, T.chip, x, y, z, 3, 1.8, 0.055, [P.woodPale, C.earth]); },
  hit: (f, x, y, z, o, s) => { if (rnd() < 0.4) { for (let i = 0; i < 7 * s; i++) f.F[spark(f, x, y, z, 2.5, C.spark, 0.034) + LIFE] = rr(0.14, 0.36); const q = f.p(T.flash, x, y, z, 0, 0, 0, 0.08, 0.11, 0.17, f.dunkel(C.spark, C.sparkS), 0.5); f.F[q + ROT] = rnd() * TAU; return; } if (f.blood) return BURST.blood(f, x, y, z, o, 0.55 * s); bits(f, T.chip, x, y, z, 3, 1.5, 0.03, [C.pale, C.dust]); const q = f.p(T.dust, x + rs(0.08), y + 0.05, z + rs(0.08), rs(0.7), rr(0.3, 0.7), rs(0.7), rr(0.16, 0.26), 0.05, 0.15, C.dust, 0.26); f.F[q + RISE] = 0.2; },
  dirt: (f, x, y, z, o, s) => { puffs(f, x, y, z, 4, 0.8 * s, 0.7 * s, f.snowy(C.earth, 0.5), 0.58 * f.dry, 0.9); bits(f, T.klumpen, x, y + 0.15, z, round(9 * s), 2.6 * sqrt(s), 0.075, [P.dirt, C.earth]); },
  chips: (f, x, y, z, o, s) => { puffs(f, x, y, z, 2, 0.5, 0.5, C.dust, 0.32, 0.6); bits(f, T.chip, x, y, z, round(8 * s), 2.7, 0.10, [C.wood, P.woodPale, P.wood], o.dir); },
});
