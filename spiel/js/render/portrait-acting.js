// Kleine Rollen für die Nahaufnahme. Die Regie benennt pro Einstellung
// die Darsteller. Kein eigener Takt: Schnitt, Lesepause und längere
// Sprachaufnahmen nehmen Körper, Blick und Hände immer gemeinsam mit.
import { CubicInterpolant, ZeroSlopeEnding } from '../../lib/three.webgpu.js';
import { B, J, pose, solve } from './figures/rig.js';
import { closeDialogue, performanceFor } from './kanzlei-spiel.js';

function curve(...keys) {
  const times = Float32Array.from(keys, k => k[0]);
  const values = new Float32Array(keys.flatMap(k => k.slice(1)));
  const spline = new CubicInterpolant(times, values, keys[0].length - 1);
  spline.settings = { endingStart: ZeroSlopeEnding, endingEnd: ZeroSlopeEnding };
  return t => spline.evaluate(t);
}

function ease(t, from, to) {
  const x = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

const pulse = (t, a, peak, b) => ease(t, a, peak) * ease(t, b, peak);
const blink = (t, at) => ease(t, at, at + 0.066) * ease(t, at + 0.225, at + 0.1);

// Ziele in Körperkoordinaten. Die Füße stehen auf ihren Marken. Das Becken
// nimmt die Last auf, die Brust dreht weiter, der Kopf bleibt beim Partner.
// Blickwinkel hier absolut zur Standrichtung, im Rig relativ zur Brust.
function stance(t, weight, pitch, turn, tilt, gaze, nod, roll) {
  const p = pose(), breath = Math.sin(1.76 * t + 0.23 * Math.sin(2.4 * t));
  p.fL = [0.074, 0.05, 0.028, 0, 0.27];
  p.fR = [-0.074, 0.05, -0.035, 0, -0.2];
  p.pel = [weight, -0.009 - Math.abs(weight) * 0.12, 0.004];
  p.pelR = [0, turn * 0.24, weight * 0.63];
  p.tor = [pitch + 0.009 * breath, turn * 0.76, tilt - p.pelR[2]];
  p.head = [nod - p.tor[0], gaze - turn, roll - tilt];
  p.cL = [0.023 * breath, 0];
  p.cR = [0.016 * breath, 0];
  p.cape = [0.09 + 0.018 * breath, -tilt * 0.65, 0.03 + 0.018 * Math.sin(2 * t)];
  return p;
}

// Korbinian weist mit der offenen Linken zum Wagen. Erst danach kehrt
// sein Blick zum Kind zurück. Bei „elf Jahren“ fällt der Arm ganz herab.
// Zeit, Handmitte (x y z), Drehung der Handfläche
const wagon = curve(
  [0, 0.153, 0.441, 0.101, 0.08], [0.64, 0.145, 0.469, 0.115, 0.11],
  [1.01, 0.146, 0.553, 0.176, 0.29], [1.42, 0.268, 0.695, 0.181, 0.76],
  [1.86, 0.377, 0.784, 0.106, 1.15], [2.22, 0.371, 0.751, 0.099, 1.05],
  [2.84, 0.346, 0.724, 0.122, 0.98], [3.39, 0.296, 0.645, 0.197, 0.86],
  [3.94, 0.181, 0.502, 0.155, 0.41], [4.34, 0.155, 0.425, 0.065, 0.07],
  [4.72, 0.147, 0.444, 0.094, 0.13], [5.26, 0.151, 0.431, 0.082, 0.08]);
const fatherLook = curve(
  [0, 0.36, 0.15], [0.4, 0.67, 0.045], [1.15, 0.88, 0.02],
  [1.7, 1.1, -0.09], [2.09, 1.02, -0.045], [2.38, 0.84, 0.04],
  [2.69, -0.02, 0.13], [3.01, -0.43, -0.07], [3.44, -0.39, -0.145],
  [3.88, -0.41, -0.06], [4.45, -0.3, 0.15], [4.96, -0.37, 0.06],
  [5.34, -0.44, -0.145], [5.68, -0.41, -0.054], [6.35, -0.425, -0.11]);
function protest(u) {
  const t = u * 6.35, reach = pulse(t, 0.47, 1.89, 3.94), turn = ease(t, 2.24, 3.76);
  const sigh = pulse(t, 3.71, 4.52, 5.64), emphasis = pulse(t, 4.66, 5.18, 5.98);
  const [yaw, pitch] = fatherLook(t);
  const body = stance(t, 0.009 + 0.021 * reach - 0.036 * turn, 0.043 + 0.13 * sigh + 0.079 * emphasis,
    0.17 + 0.29 * reach - 0.39 * turn, -0.047 * reach + 0.06 * turn, yaw, pitch, 0.09 * turn - 0.15 * emphasis);
  const [x, y, z, twist] = wagon(t);
  body.hL = [x, y, z];
  body.wL = [-0.11 * reach, -0.04, twist * 1.39];
  body.aR = [-0.11 + 0.18 * sigh, 0.16, 0.42, 0.47 + 0.63 * emphasis];
  body.cL[0] += 0.11 * pulse(t, 0.6, 1.36, 2.35);
  body.cR[0] += 0.13 * emphasis - 0.05 * sigh;
  const question = pulse(t, 2.48, 3.18, 4.22), down = pulse(t, 3.94, 4.33, 5.13);
  return { body, hands: [0.14 + 0.86 * pulse(t, 0.96, 1.83, 4.43), 0.16 + 0.51 * emphasis],
    x: 0.17 * (1 - turn) - 0.25 * pulse(t, 2.03, 2.4, 2.97) - 0.062 * turn,
    y: 0.054 * turn - 0.18 * down, lid: blink(t, 2.37) + blink(t, 4.11) + 0.14 * emphasis,
    brow: [1.55 * question - 0.56 * reach, 1.1 * question - 0.73 * reach + 0.61 * emphasis],
    corners: [-0.32 - 0.61 * sigh, -0.45 - 0.52 * emphasis] };
}

// Mechthild prüft, ob jemand zuhört. Die Hand führt das Pergament vor,
// zieht es wieder an sich und gibt es erst beim Aufbruch frei.
// Zeit, Griff (x y z), Neigung, Drehung in der Bildebene
const letter = curve(
  [0, -0.071, 0.523, 0.136, 0.16, -0.96], [0.86, -0.068, 0.535, 0.134, 0.13, -0.95],
  [1.52, -0.094, 0.597, 0.16, 0.28, -0.64], [2.03, -0.129, 0.721, 0.175, 0.11, 0.05],
  [2.45, -0.135, 0.742, 0.187, -0.04, 0.19], [2.98, -0.119, 0.703, 0.222, 0.26, 0.07],
  [3.52, -0.095, 0.681, 0.245, 0.44, -0.12], [4.2, -0.079, 0.635, 0.169, 0.15, -0.62],
  [4.69, -0.064, 0.668, 0.123, 0.03, -0.89], [5.4, -0.067, 0.652, 0.127, 0.02, -0.83],
  [6.39, -0.072, 0.639, 0.129, 0.12, -0.81], [7.28, -0.08, 0.593, 0.139, 0.13, -0.94]);
function confidence(u) {
  const t = u * 7.28, check = pulse(t, 0.09, 0.72, 1.55), read = pulse(t, 1.45, 2.43, 3.07);
  const offer = pulse(t, 2.13, 3.4, 4.5), confide = pulse(t, 3.91, 4.99, 7.15);
  const nod = pulse(t, 4.17, 4.55, 5.04), wait = ease(t, 6.08, 7.18);
  const body = stance(t + 2.1, -0.016 + 0.036 * confide, 0.036 + 0.09 * offer + 0.18 * confide,
    0.13 - 0.22 * check + 0.19 * offer - 0.12 * confide, -0.041 + 0.095 * read,
    0.41 - 1.01 * check - 0.64 * read + 0.05 * wait, -0.106 + 0.32 * read + 0.112 * nod - 0.076 * confide,
    0.042 * read - 0.116 * confide - 0.045 * wait);
  const [x, y, z, pitch, roll] = letter(t);
  body.tr = { at: [x, y, z], r: [pitch, 0.1, roll] };
  body.hL = [0.044 + 0.077 * read, 0.529 + 0.076 * confide, 0.135 + 0.038 * offer];
  body.wL = [0.08, 0.06, 0.32];
  const away = pulse(t, -0.08, 0.26, 1.13), paper = pulse(t, 1.25, 2.12, 2.88);
  return { body, prop: 'pergament', hands: [0.31 + 0.41 * offer, 0.14 - 0.09 * confide],
    x: 0.079 - 0.31 * away - 0.19 * paper + 0.13 * pulse(t, 1, 1.23, 1.7),
    y: 0.086 - 0.28 * paper - 0.105 * away - 0.062 * nod,
    lid: blink(t, 1.09) + blink(t, 3.78) + blink(t, 6.12) + 0.095 * read,
    brow: [0.68 * check + 1.25 * confide, 1.4 * offer + 0.77 * confide - 0.45 * wait],
    corners: [0.63 * offer - 0.41 * wait, 0.29 * offer - 0.42 * check - 0.25 * wait] };
}

// Der Gegenschuss beginnt in der zuletzt gesehenen Haltung. Erst die
// Augen, dann das Kinn, zuletzt die Schulter zum Zunfthof.
function decision(u) {
  const t = u * 4.35, nod = pulse(t, 0.42, 0.87, 1.37), turn = ease(t, 1.64, 2.54);
  const command = pulse(t, 1.88, 2.81, 4.2), settle = ease(t, 3.09, 4.32);
  const body = stance(t + 6, 0.021 - 0.05 * turn, 0.04 + 0.068 * nod + 0.052 * settle,
    0.13 - 0.52 * ease(t, 1.86, 3.09), -0.04 + 0.092 * command,
    0.43 - 1.28 * turn + 0.12 * settle, 0.11 + 0.18 * nod - 0.21 * turn + 0.11 * settle,
    -0.077 * (1 - turn) + 0.037 * command);
  body.aL = [-0.2, 0.21, 0.36, 0.62];
  const release = ease(t, 1.39, 2.29);
  body.hR = [-0.084 - 0.092 * release - 0.12 * command, 0.553 - 0.096 * release + 0.285 * command, 0.118 - 0.031 * release + 0.128 * command];
  body.wR = [0.12 * command, 0.06, -1.34 * command];
  return { body, hands: [0.19, 0.14 + 0.86 * command],
    x: 0.05 - 0.25 * ease(t, 1.39, 1.63), y: -0.083 + 0.109 * turn,
    lid: blink(t, 0.69) + blink(t, 1.69) + 0.11 * command,
    brow: [0.74 * nod - 0.64 * turn, 1.1 * nod - 0.44 * turn],
    corners: [-0.55 * nod + 0.17 * settle, -0.38 * nod + 0.36 * settle] };
}

function listen(u, second) {
  const nod = pulse(u, 0.37, 0.52, 0.67), turn = second ? ease(u, 0, 0.17) : ease(u, 0.86, 1);
  const glance = second ? 0 : pulse(u, 0.16, 0.32, 0.48);
  const yaw = second ? 0.12 + turn * 0.31 : -0.46 + turn * 0.58 - 0.47 * glance;
  const body = stance(u * 6, second ? 0.021 : -0.014 + 0.035 * turn - 0.014 * glance, 0.04 + 0.064 * nod,
    yaw * 0.34, -0.03, yaw, 0.11 + 0.093 * nod - 0.115 * glance, -0.06 * turn + 0.046 * glance);
  body.aL = [-0.2, 0.21, 0.36, 0.62];
  body.hR = [-0.084, 0.553, 0.118];
  body.wR = [0, 0.06, 0];
  return { body, x: 0, y: -0.04 };
}

export function solveActing(acting, out) {
  const bones = solve(acting.body, out);
  if (acting.relaxed) {
    // Take up pronation along the forearm. The elbow and wrist remain
    // stationary on its local Y axis. Preserve the final palm orientation.
    for (const [b, w] of [[B.FAL, acting.body.wL], [B.FAR, acting.body.wR]]) {
      if (!w?.[2]) continue;
      const angle = 0.53 * w[2], c = Math.cos(angle), s = Math.sin(angle);
      for (let row = b * 12; row < b * 12 + 12; row += 4) {
        const x = bones[row], z = bones[row + 2];
        bones[row] = c * x - s * z;
        bones[row + 2] = s * x + c * z;
        bones[row + 3] += (x - bones[row]) * J[b][0];
      }
    }
  }
  if (acting.prop === 'pergament') {
    // Die Finger von Mechthilds Porträt schließen näher am Handgelenk
    // als die Arbeitsfaust. Versatz entlang der lokalen Handachse.
    for (let i = 0; i < 12; i += 4) bones[B.TR * 12 + i + 3] += 0.015 * bones[B.HAR * 12 + i + 1];
  }
  return bones;
}

// In der Rückansicht bleibt die Schriftrolle in der Hand. Beide Blicke
// folgen zeitversetzt der Geste zum Zunfthof.
function reaction(u, previous, shift, end = previous) {
  const performance = end(1), p = performance.body;
  const turn = ease(u, shift, shift + 0.26);
  p.head[1] += turn * (previous === protest ? 1.18 : 0.58) * (performance.relaxed ? 0.56 : 1);
  p.head[0] += 0.067 * pulse(u, 0.21, 0.39, 0.59) - 0.08 * turn;
  p.tor[0] += 0.023 * Math.sin(u * 5);
  p.tor[1] += (performance.relaxed ? 0.17 : 0.24) * turn;
  return performance;
}

const actions = {
  arrive: u => {
    const base = protest(0);
    const p = base.body;
    const turn = ease(u, 0.15, 0.88);
    p.head[1] += (1 - turn) * 0.28;
    p.tor[1] += (1 - turn) * 0.14;
    return { ...base, lid: blink(u * 2.4, 1.1) };
  },
  waitQuiet: u => {
    const base = confidence(0);
    const p = base.body;
    const glance = pulse(u, 0.25, 0.55, 0.9);
    p.head[1] += -0.14 * glance;
    return { ...base, lid: blink(u * 2.4, 0.7) };
  },
  listenQuiet: u => {
    const base = listen(0, false);
    const p = base.body;
    const glance = pulse(u, 0.2, 0.5, 0.9);
    p.head[1] += 0.12 * glance;
    return { ...base, lid: blink(u * 2.4, 1.4) };
  },
  protest, confidence, decision, listen: u => listen(u, false), follow: u => listen(u, true),
  watch: u => reaction(u, protest, 0.52), wait: u => reaction(u, confidence, 0.66),
};
export function blocking(scene) {
  if (!scene.B?.acting) return;
  const roles = new Map();
  for (const [name, action] of Object.entries(scene.B.acting)) {
    const actor = scene.A.die(name)[0];
    if (actor) {
      let base = actions[action];
      if (closeDialogue(scene) && (action === 'watch' || action === 'wait')) {
        const [part, shift, length] = action === 'watch' ? ['protest', 0.52, 6.25] : ['confidence', 0.66, 6.45];
        const end = performanceFor(part, actions[part], length, true);
        base = u => reaction(u, actions[part], shift, end);
      }
      roles.set(actor.id, scene.id === 'p01.auftakt' && !scene.probe?.ersteProbe
        ? performanceFor(action, base, scene.B.dauer, closeDialogue(scene)) : base);
    }
  }
  return roles;
}
