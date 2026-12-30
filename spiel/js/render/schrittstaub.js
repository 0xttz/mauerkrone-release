// Was Füße, Hufe und Räder aufwirbeln: Staub auf trockener Erde, Schollen unter galoppierenden Pferden, Pulverschnee, Schlamm bei Nässe, Spritzer in der Furt, Laub im Herbstwald.
// Aufruf je Bild über Fx.tritte(w, view, dt) in fx.js. Liest nur die Welt, schreibt nur Teilchen. Ein festes Budget je Sekunde deckelt die Kosten: Sind viele unterwegs, stäubt jeder seltener.
import { U } from './atmos.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { WATER_Y } from '../data/balance.js';
import { P } from './palette.js';
import { lin } from './kit.js';
import { atem } from './atem.js';

const { hypot, min, max, sin, cos } = Math, JE_SEK = 110; // höchstens so viele Tritte je Sekunde
const TROCKEN = { [TER.DIRT]: 1, [TER.SAND]: 0.9, [TER.DRY]: 0.8, [TER.ROCK]: 0.5, [TER.GRASS]: 0.34, [TER.MEADOW]: 0.24, [TER.FOREST]: 0.3, [TER.MARSH]: 0 };
const SCHLAMM = [lin('#4a3a28'), lin('#5b4731')], SCHOLLE = [P.dirt, lin('#5a4630'), lin('#6b5a38')], LAUB = ['#a5682f', '#bd9a40', '#7d4329', '#8a8440'].map(lin), STAUB = lin('#cdb58c'), GRASSTAUB = lin('#cfc092');
let summe = 0; // gewünschte Tritte je Sekunde im letzten Bild

export function schrittstaub(f, w, view, dt, FX) {
  if (!(dt > 0) || !w.units) return; const { T, C, rnd, rs, rr, RISE, SPIN, GY, PH } = FX, F = f.F, R = view.dist * 1.15 + 10, teil = min(1, JE_SEK / max(1, summe)) * f.density, nass = U.wet.value, schnee = U.snow.value, herbst = U.season.value.r > U.season.value.g * 1.25; summe = 0;
  atem(f, w, view, dt, FX, schnee); if (view.dist > 95 || f.n > f.max * 0.8) return;
  for (const u of w.units) {
    if (u.inside || u.up || u.under || u.hp <= 0 || u.ox === undefined) continue; const vx = (u.x - u.ox) * 10, vz = (u.z - u.oz) * 10, v = hypot(vx, vz); if (v < 0.45 || v > 14 || hypot(u.x - view.x, u.z - view.z) > R) continue;
    const D = UNITS[u.u], ross = !!D?.mount, wagen = !!D?.engine, wucht = ross ? 1 : wagen ? 0.8 : 0.42, rate = (ross ? 0.9 + v * 0.75 : wagen ? 1.6 : 0.25 + v * 0.42); summe += rate; if (rnd() > rate * dt * teil) continue;
    const s = sin(u.yaw), c = cos(u.yaw), q = ross ? 0.18 : wagen ? 0.42 : 0.09, l = rnd() < 0.5 ? -q : q, x = u.x - s * (ross ? 0.45 : 0.1) + c * l, z = u.z - c * (ross ? 0.45 : 0.1) - s * l; if (!f.sees(x, u.y, z, 1)) continue;
    const y = f.heightAt(x, z), i = w.idx(x, z), lauf = min(1, v / (ross ? 4 : 2.6));
    if (y <= WATER_Y + 0.02) { // Furt
      for (let n = ross ? 6 : 3; n > 0; n--) { const o = f.p(T.drop, x + rs(0.08), WATER_Y + 0.04, z + rs(0.08), rs(0.7) + vx * 0.25, rr(0.9, 2.3) * (0.6 + 0.5 * wucht), rs(0.7) + vz * 0.25, 1, rr(0.022, 0.042), 0.02, C.water, 0.85); F[o + GY] = WATER_Y; F[o + PH] = -1; }
      const o = f.p(T.ring, x, WATER_Y + 0.03, z, 0, 0, 0, 1.1, 0.07, ross ? 0.55 : 0.34, C.foam, 0.45); F[o + GY] = -99; continue;
    }
    if (schnee > 0.35) { const o = f.p(T.tritt, x, y + 0.05, z, -vx * 0.05 + rs(0.2), rr(0.25, 0.6) * (0.6 + wucht), -vz * 0.05 + rs(0.2), rr(0.6, 1.2), 0.08 + 0.10 * wucht, (0.30 + 0.46 * wucht) * (0.6 + 0.5 * lauf), C.snow, 0.85 * schnee); F[o + RISE] = -0.1; continue; }
    if (nass > 0.45) { for (let n = ross ? 4 : 1; n > 0; n--) f.p(T.klumpen, x, y + 0.05, z, -vx * 0.18 + rs(0.7), rr(0.8, 1.9) * (0.5 + 0.7 * wucht), -vz * 0.18 + rs(0.7), rr(0.7, 1.3), rr(0.03, 0.065), 0.035, SCHLAMM[n & 1], 1); continue; }
    const wald = w.map.ter[i] === TER.FOREST, kahl = min(1, (w.trail?.[i] || 0) / 130), k = max(TROCKEN[w.map.ter[i]] ?? 0.4, kahl) * f.dry; if (herbst && wald && rnd() < 0.6) for (let n = ross ? 3 : 1; n > 0; n--) { const o = f.p(T.leaf, x + rs(0.15), y + 0.06, z + rs(0.15), -vx * 0.15 + rs(0.8), rr(0.7, 1.8), -vz * 0.15 + rs(0.8), rr(1.2, 2.4), rr(0.05, 0.085), 0.07, LAUB[(rnd() * 4) | 0], 1); F[o + RISE] = -rr(0.4, 0.8); }
    if (k > 0.05) { const o = f.p(T.tritt, x, y + 0.06, z, -vx * 0.06 + rs(0.22), rr(0.12, 0.35) * (0.6 + wucht), -vz * 0.06 + rs(0.22), rr(1.4, 2.6) * (0.75 + 0.4 * wucht), 0.08 + 0.10 * wucht, (0.36 + 0.60 * wucht) * (0.65 + 0.45 * lauf), kahl > 0.4 || k > 0.7 ? STAUB : GRASSTAUB, (0.47 + 0.08 * wucht) * min(1, 0.45 + k)); F[o + RISE] = 0.07; }
    if (ross && v > 3 && rnd() < 0.55) for (let n = 2; n > 0; n--) { const o = f.p(T.klumpen, x, y + 0.08, z, -vx * 0.22 + rs(0.8), rr(1.2, 2.6), -vz * 0.22 + rs(0.8), rr(0.9, 1.6), rr(0.045, 0.085), 0.05, SCHOLLE[(rnd() * 3) | 0], 1); F[o + SPIN] = rs(14); }
  }
}
