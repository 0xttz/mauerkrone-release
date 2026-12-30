// Sicht bei der Arbeit. Die Kamera wird vor den Figuren bewegt. Deshalb
// lesen wir die Handlage des zuletzt gezeigten Bildes, auch mitten im Blenden.
import { B, J, NB, LEN } from './figures/gelenke.js';
import { cutHeight } from './torblick.js';

const { cos, sin, hypot, min, max } = Math, pose = new Float32Array(NB * 12);
const FREI = new Set(['idle', 'walk', 'run', 'sit', 'sleep', 'talk', 'cheer', 'strecken']);

export function sichtGriffe(S, id, p) {
  const u = S.world.unit(id);
  // Beim Buchen hat die Simulation bereits den Rückweg begonnen. Die
  // dargestellte Person legt noch ab und greift ggf. eine zweite Ware.
  const ablage = S.mem?.get(id)?.lager;
  if (!u?.job || u.mil || u.kind === 'oxcart' || (!u.carry && !ablage && FREI.has(u.anim))) return null;
  const F = S.figs, W = F?.weiche, s = F?.slot.get(id);
  if (s === undefined || !W || F.mem.seen[s] !== F.tick) return null;
  const i = s * 2, g = W.lg[i];
  if (!g || hypot(W.lx[i] - p.x, W.ly[i] - p.y, W.lz[i] - p.z) > 0.5) return null;
  const P = W.T[i]?.P || W.hole(W.la[i], W.lb[i], W.lm[i], pose), c = cos(W.lw[i]) * g, a = sin(W.lw[i]) * g;
  return [B.HAL, B.HAR].map(b => {
    const o = 12 * b, x = J[b][0], y = J[b][1] - LEN.FAUST;
    const X = P[o] * x + P[o + 1] * y + P[o + 3], Y = P[o + 4] * x + P[o + 5] * y + P[o + 7], Z = P[o + 8] * x + P[o + 9] * y + P[o + 11];
    return [W.lx[i] + c * X + a * Z, W.ly[i] + g * Y, W.lz[i] - a * X + c * Z];
  });
}

// Beide Fäuste getrennt prüfen. Ein Pfosten kann die Werkzeughand verdecken,
// obwohl Kopf und Brust zu sehen sind. Der Raum ignoriert das Werkstück selbst.
export function verstellteGriffe(R, H, X, Y, Z) {
  let n = 0;
  for (const [x, y, z] of H) {
    const dx = X - x, dy = Y - y, dz = Z - z, d = hypot(dx, dy, dz) || 1;
    if (R.strahl(x, y, z, dx / d, dy / d, dz / d, d) < d - 0.05) n++;
  }
  return n;
}

// Nur das tatsächlich getroffene Dach öffnen, auch bei manuell gedrehter
// Kamera. Der Schnitt gehört zur Nahansicht und berührt den Torblick nicht.
export class Dachblick {
  offen = new Map();
  bis = new Map();

  pruefe(R, H, k, zeit, nurOffene = false) {
    const treffer = {};
    for (const [x, y, z] of H) {
      const dx = k.x - x, dy = k.y - y, dz = k.z - z, d = hypot(dx, dy, dz) || 1;
      const t = R.bau(x, y, z, dx / d, dy / d, dz / d, d, treffer), b = treffer.b;
      if (!b || nurOffene && !this.offen.has(b.id) || b.prog < 1 || b.gate || b.t === 'mill') continue;
      const h = R.hoch(b) - b.y, unten = cutHeight(h, 1);
      const hit = y + dy * t / d - b.y;
      if (hit < unten + 0.08 || h < unten) continue; // Tisch, Amboss und niedrige Zäune behalten
      // Gleiche Höhe beim Heben und Senken. Auch beim kurzen Wechsel vom
      // Tragen zum Abstellen nicht vor den Händen wieder zumachen.
      this.bis.set(b.id, zeit + 0.65);
    }
  }

  takt(dt, zeit) {
    for (const [id, bis] of this.bis) {
      const a = this.offen.get(id) || 0;
      const neu = zeit < bis ? min(1, a + 5 * dt) : max(0, a - 2.5 * dt);
      if (neu > 0) this.offen.set(id, neu);
      else if (zeit >= bis) { this.offen.delete(id); this.bis.delete(id); }
    }
  }
}
