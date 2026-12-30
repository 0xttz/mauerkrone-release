// Zweite Spielprobe. Alle Kurven sind reine Funktionen der Einstellungszeit.
// Die aus den Aufnahmen gewonnenen Winkel sind in Zehntausendstel Radiant.
import { CubicInterpolant, ZeroSlopeEnding } from '../../lib/three.webgpu.js';
import { add, app, eul } from './figures/rig.js';
import { levels, motion, speech } from './kanzlei-daten.js';
import { closeRoles } from './kanzlei-nah.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const closeDialogue = scene => scene?.id === 'p01.auftakt' &&
  !scene.probe?.ersteProbe && !scene.probe?.zweiteProbe;
function ease(x, a, b) {
  const d = clamp((x - a) / (b - a));
  return d * d * (3 - 2 * d);
}
const beat = (t, a, high, b) => ease(t, a, high) * ease(t, b, high);
const hold = (t, a, b, c, d) => ease(t, a, b) * ease(t, d, c);

function interpolate(rows) {
  const keys = Float32Array.from(rows, (_, i) => i / (rows.length - 1));
  const values = Float32Array.from(rows.flat(), n => n / 10000);
  const clip = new CubicInterpolant(keys, values, rows[0].length);
  clip.settings = { endingStart: ZeroSlopeEnding, endingEnd: ZeroSlopeEnding };
  return u => clip.evaluate(u);
}
const breathe = interpolate(motion.idle);
const agree = interpolate(motion.agree);
const shake = interpolate(motion.headShake);

// Körperachsen wie in rig.js. Die Kopfspur ist absolut. Den Anteil der
// Brust abziehen, damit der Rücken die Blickrichtung nicht zweimal dreht.
function layer(a, sample, weight, look = 1, mirror = 1) {
  const p = a.body;
  p.pel[0] += weight * sample[0] * mirror;
  p.pel[2] += weight * sample[1];
  for (let k = 0; k < 3; k++) {
    const v = weight * (k ? mirror : 1);
    const chest = v * sample[2 + k];
    const head = v * sample[5 + k] * (k === 1 ? look : 1);
    p.tor[k] += chest * 0.62;
    (p.bru ??= [0, 0, 0])[k] += chest * 0.38;
    p.head[k] += head - chest;
    if (k === 1) a.x -= 0.56 * head;
    if (!k) a.y += 0.52 * head;
  }
  p.cL[0] += weight * sample[8];
  p.cR[0] += weight * sample[8];
}

// Beide Blicke bleiben beim Gegenüber, wenn der Kopf beim Sprechen nickt.
// In der Nahaufnahme liegt das Gegenüber rund 27 Grad neben der Standachse.
function focus(a, azimuth, elevation, weight) {
  const p = a.body;
  const turn = k => p.pelR[k] + p.tor[k] + (p.bru?.[k] ?? 0) + p.head[k];
  a.x += weight * (azimuth - turn(1) - a.x);
  a.y += weight * (elevation + turn(0) - a.y);
}

// Die Blicksprünge enden vor der Bewegung von Kopf und Schultern.
// Für jede Hand bleibt das Ziel im Brustraum, auch während der Drehung.
function appeal(a, t) {
  const p = a.body, disbelief = hold(t, 3.78, 4.12, 4.86, 5.6);
  layer(a, shake((t - 3.18) / 2.67), 0.87, 0.68, -1);
  const reach = beat(t, 0.74, 1.99, 3.65);
  p.wL[2] -= 0.36 * reach;
  p.hL[1] += 0.018 * beat(t, 1.26, 1.91, 2.48) - 0.028 * beat(t, 2.37, 2.93, 3.64);
  // Offene zweite Hand bei „elf Jahren“. Das Handgelenk gibt zuletzt nach.
  const offer = hold(t, 3.37, 4.34, 4.69, 5.94);
  p.aR[0] += 0.87 * offer;
  p.aR[1] += 0.17 * offer;
  p.aR[2] -= 0.18 * offer;
  p.aR[3] += (1.51 - p.aR[3]) * offer;
  p.wR = [0.09 * offer, -0.07 * offer, -1.5 * offer];
  a.hands[1] = clamp(a.hands[1] + 0.71 * hold(t, 3.73, 4.16, 5.02, 5.88));
  p.tor[0] += 0.065 * disbelief;
  p.cape[0] += 0.05 * beat(t, 4.31, 5.21, 6.32);
  a.brow[0] += 1.12 * disbelief;
  a.brow[1] -= 0.4 * disbelief;
  a.x += 0.11 * beat(t, 0.21, 0.35, 0.84) - 0.08 * beat(t, 2.05, 2.28, 2.77);
  a.lid += 0.18 * disbelief + 0.09 * reach;
  focus(a, -0.48, -0.046, 0.87 * (hold(t, 2.71, 3.01, 3.56, 4.12) + ease(t, 4.51, 4.97)));
}

function entrust(a, t) {
  const p = a.body;
  const guard = hold(t, 0.21, 0.58, 0.96, 1.51);
  const read = hold(t, 1.46, 2.04, 2.35, 2.96);
  const plea = hold(t, 3.74, 4.53, 5.12, 6.68);
  layer(a, agree((t - 2.23) / 1.61), 0.48, 0.64, -1);
  layer(a, shake((t - 4.5) / 2.71), 0.5, 0.66);
  p.head[1] -= 0.17 * guard;
  p.head[0] += 0.135 * read;
  p.head[2] += 0.095 * guard - 0.085 * plea;
  p.pel[0] += 0.015 * plea;
  p.tor[0] += 0.07 * plea;
  p.tor[1] -= 0.09 * plea;
  p.cL[0] += 0.09 * plea;
  // Erst anbieten, dann die Rolle mit beiden Händen an sich nehmen.
  const lift = hold(t, 1.75, 2.78, 3.17, 4.23);
  const draw = hold(t, 3.53, 4.37, 5.81, 6.92);
  p.tr.r[0] += 0.19 * beat(t, 2.35, 2.76, 3.76);
  p.tr.r[2] -= 0.12 * beat(t, 3.53, 4.18, 5.22);
  // Die zweite Hand folgt dem oberen Ende, auch wenn die Rolle kippt.
  const grip = add(p.tr.at, app(eul(p.tr.r), [0, 0.088, 0.032]));
  const raised = add(p.hL, [0.033 * lift, 0.109 * lift, 0.08 * lift]);
  p.hL = raised.map((v, i) => v + draw * (grip[i] - v));
  p.eL = add(p.eL, [-0.12 * draw, -0.72 * draw, 0.44 * draw]);
  p.wL[2] += 1.37 * lift - 0.43 * draw;
  const open = beat(t, 3.62, 4.08, 4.55) + beat(t, 5.6, 5.95, 6.58);
  a.hands[0] = clamp(a.hands[0] + 0.45 * lift + 0.03 * draw + 0.43 * open);
  a.x -= 0.09 * guard + 0.098 * read;
  a.y -= 0.08 * read;
  a.lid += 0.14 * guard + 0.17 * read + 0.085 * plea;
  a.brow[1] -= 0.93 * guard;
  a.brow[0] += 0.48 * lift;
  a.corners[0] += 0.41 * lift - 0.8 * plea;
  a.corners[1] -= 0.62 * plea;
  focus(a, 0.47, 0.025, 0.89 * ease(t, 2.64, 3.03));
}

function resolve(a, t) {
  const p = a.body, send = beat(t, 1.75, 2.78, 4.26);
  layer(a, agree((t - 0.05) / 1.59), 0.88, 0.52);
  a.x -= 0.118 * beat(t, 1.35, 1.55, 1.95);
  a.y += 0.137 * hold(t, 0.32, 0.55, 1.35, 1.87);
  focus(a, 0.47, -0.03, 0.91 * hold(t, 0.11, 0.44, 1.25, 1.54));
  a.brow[1] -= 0.56 * send;
  a.lid += 0.1 * send;
  p.tor[1] -= 0.165 * send;
  p.head[1] += 0.21 * send;
  p.hR[1] += 0.048 * send;
  p.hR[2] += 0.047 * send;
  p.wR[2] += 0.47 * send;
  p.cR[0] += 0.1 * send;
  p.cape[0] += 0.074 * beat(t, 1.91, 2.87, 4.35);
}

const parts = ['protest', 'confidence', 'decision'];
const lead = [appeal, entrust, resolve];
const refDur = [6.35, 7.28, 4.35];
const phases = { arrive: 0.11, waitQuiet: 0.4, listenQuiet: 0.68, protest: 0.11, listen: 0.68, confidence: 0.4, follow: 0.26, decision: 0.07, watch: 0.39, wait: 0.9 };

export function performanceFor(action, original, duration, quiet = false) {
  const who = parts.indexOf(action);
  return u => {
    const a = original(u), t = duration * u;
    const rt = who >= 0 ? refDur[who] * u : t;
    a.openPalm = true;
    if (quiet) a.relaxed = true;
    // At a cut use the exact authored match pose.
    const blend = hold(u, 0, 0.1, 0.89, 1);
    if (quiet && who >= 0) closeRoles[who](a, rt);
    layer(a, breathe((phases[action] ?? 0 + t / 3.17) % 1), blend * (quiet ? 0.62 : 1));
    if (quiet && who >= 0) {
      if (who === 0) layer(a, shake((rt - 3.78) / 2.03), 0.43, 0.58, -1);
      if (who === 1) layer(a, shake((rt - 4.65) / 1.94), 0.23, 0.54);
      if (who === 2) layer(a, agree((rt - 0.13) / 1.27), 0.42, 0.48);
      a.brow = a.brow.map(v => v * Math.sqrt(levels[who][1]));
      a.lid = clamp(a.lid);
    } else if (who >= 0) {
      lead[who](a, rt);
      a.brow = a.brow.map(v => clamp(v * levels[who][1], -1.7, 2.1));
      a.lid = clamp(a.lid);
    } else if (action === 'follow') {
      layer(a, agree((t - 2.71) / 2.16), quiet ? 0.27 : 0.53, 0.48);
    } else if (action === 'listen') {
      layer(a, shake((t - 0.34) / 2.33), quiet ? 0.19 : 0.46, 0.49, -1);
    }
    a.x = clamp(a.x, -0.42, 0.42);
    a.y = clamp(a.y, -0.36, 0.33);
    return a;
  };
}

// Rhubarb A–H and X. Jaw travel, rounding, contribution of the energy curve.
// Anticipate vowels slightly. Preserve a completely closed core for M/B/P.
const shapes = {
  A: [0, 0, 0], B: [0.18, 0, 0.32], C: [0.65, 0, 0.32], D: [0.97, 0, 0.22],
  E: [0.61, 0.66, 0.26], F: [0.24, 1, 0.17], G: [0.085, 0, 0.08],
  H: [0.37, 0.09, 0.24], X: [0, 0, 0],
};
export function recordedLine(indexOrKey, text) {
  let entry = null, gainIdx = 0;
  if (typeof indexOrKey === 'string') {
    const key = indexOrKey.includes('|') ? indexOrKey : indexOrKey + '|' + text;
    const found = speech.findIndex(s => s && s.key === key);
    if (found >= 0) {
      entry = speech[found];
      gainIdx = key.startsWith('vater|') ? 0 : key.startsWith('beraterin|') ? 1 : 2;
    } else if (text !== undefined) {
      const alt = speech.findIndex(s => s && s.text === text);
      if (alt >= 0) { entry = speech[alt]; gainIdx = Math.min(2, alt); }
    }
  } else {
    entry = speech[indexOrKey];
    gainIdx = Math.min(2, Math.max(0, indexOrKey));
    if (!entry || (text !== undefined && entry.text !== text)) return;
  }
  if (!entry || (text !== undefined && entry.text !== text)) return;
  const { cues, energy } = entry, len = cues.at(-1)[0];
  const gain = levels[gainIdx]?.[0] ?? 1.2;
  const centers = cues.map(([end], i) => (end + (cues[i - 1]?.[0] ?? 0)) / 2);
  const level = pos => energy[clamp(pos, 0, energy.length - 1)] / 100;
  const blend = (v, w, f) => v + (w - v) * f;
  // Einmalig mit 5 ms Abstand abtasten. Der Vor- und Rücklauf begrenzt
  // das Aufklappen, ohne die vom Erkenner bestimmten Verschlüsse zu verschieben.
  const steps = 2 * len;
  const keys = Array.from({ length: steps + 1 }, (_, step) => {
    if (!step || step === steps) return [0, 0, 0];
    const time = step / 2;
    const i = centers.findLastIndex(c => c <= time);
    const a = shapes[cues[i]?.[1] ?? 'X'], b = shapes[cues[i + 1]?.[1] ?? 'X'];
    const boundary = cues[i]?.[0] ?? 0;
    const f = ease(time, Math.max(centers[i] ?? 0, boundary - 8),
      Math.min(centers[i + 1] ?? len, boundary + 6));
    const jaw = blend(a[0], b[0], f), round = blend(a[1], b[1], f), voice = blend(a[2], b[2], f);
    const at = step / steps * energy.length - 0.25, base = Math.floor(at);
    const loud = 0.5 * blend(level(base), level(base + 1), at - base) +
      0.25 * (blend(level(base - 1), level(base), at - base) + blend(level(base + 1), level(base + 2), at - base));
    const weight = ease(time, 0, 5) * ease(time, len, len - 6);
    const envelope = 0.57 + 0.43 * Math.sqrt(loud);
    const accent = (level(base - 1) + level(base) + level(base + 1) + level(base + 2)) * 0.25;
    return [weight * Math.min(1.48, gain * (jaw * envelope + voice * loud)),
      weight * round, weight * (accent - 0.22)];
  });
  for (const dir of [1, -1]) {
    for (let j = dir > 0 ? 1 : steps - 1; j > 0 && j < steps; j += dir) {
      keys[j][0] = Math.min(keys[j][0], keys[j - dir][0] + 0.075);
      keys[j][1] = Math.min(keys[j][1], keys[j - dir][1] + 0.061);
    }
  }
  return {
    duration: len / 100,
    track(u) {
      if (!(u > 0 && u < 1)) return [0, 0, 0];
      const at = u * steps, i = Math.floor(at);
      return keys[i].map((v, k) => blend(v, keys[i + 1][k], at - i));
    },
  };
}
