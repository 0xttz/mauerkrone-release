// Rauchballen für den Teilchentopf (fx.js): vier Bilder aus vielen verschmolzenen Kugeln, quellend wie Blumenkohl. Jedes liefert Deckung, Höhe und Helligkeit, aus der Höhe rechnet fx.js die Normale,
// damit die Sonne die eine Seite trifft und die andere im Schatten liegt. Reine Mathematik ohne three.js, fester Same.
import { fbm } from '../core/noise.js';
import { hash2 } from '../core/rng.js';
import { clamp, smooth, TAU } from '../core/math.js';

const { sin, cos, sqrt, exp, max, min, hypot, log } = Math;

export function ballen(v) {
  const K = [[0, 0, 0.46, 0]], H = (i, k) => hash2(i, v * 13 + k, 61), kuppel = d => sqrt(max(0, 0.50 - d * d)) * 0.8;
  for (let i = 0; i < 7; i++) { const a = TAU * (i + 0.7 * H(i, 1)) / 7, d = 0.30 + 0.17 * H(i, 2); K.push([cos(a) * d, sin(a) * d, 0.22 + 0.11 * H(i, 3), kuppel(d) * 0.5]); }
  for (let i = 0; i < 17; i++) { const a = i * 2.39996 + H(i, 4), d = 0.68 * sqrt((i + 0.5) / 17), r = 0.11 + 0.13 * H(i, 5); K.push([cos(a) * d, sin(a) * d, r, kuppel(d) * 0.80]); }
  const k = 11;
  return (x, y) => {
    const nx = x + (fbm(x * 2.6 + v * 7 + 4, y * 2.6 + 4, 3, 131) - 0.5) * 0.20, ny = y + (fbm(x * 2.6 + 9, y * 2.6 + v * 5 + 3, 3, 137) - 0.5) * 0.20; let s = 0, hm = 0;
    for (const [bx, by, r, z] of K) { const q = r * r - (nx - bx) ** 2 - (ny - by) ** 2; if (q > 0) { const h = sqrt(q) + z * smooth(0, r * r * 0.9, q); s += exp(k * h) - 1; hm = max(hm, h); } }
    const h = log(1 + s) / k, R = hypot(x, y), f = fbm(x * 4.4 + v * 3 + 7, y * 4.4 + 7, 4, 149), rand = smooth(1.0, 0.26, R + (f - 0.5) * 0.75);
    return [clamp(smooth(0.02, 0.44, h) * rand * (0.84 + 0.7 * (f - 0.5)), 0, 1), 0.34 * sqrt(max(0, 1.05 - R * R)) + 0.27 * h + 0.12 * (f - 0.5), clamp(0.62 + 0.24 * h + 0.55 * (f - 0.5) - 0.5 * max(0, h - hm - 0.05), 0, 1)];
  };
}
