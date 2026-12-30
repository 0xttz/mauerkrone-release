// Kleine Bewegungen für die Distanz im Gespräch. Die Zeit bezieht sich
// auf den jeweiligen Schnitt, auch bei einer verlängerten Sprachaufnahme.
import { add, app, eul } from './figures/rig.js';

function ease(t, a, b) {
  const d = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return d * d * (3 - 2 * d);
}
const arc = (t, a, b, c) => ease(t, a, b) * ease(t, c, b);
const hold = (t, a, b, c, d) => ease(t, a, b) * ease(t, d, c);
const blink = (t, at) => hold(t, at, at + 0.06, at + 0.096, at + 0.234);
// Kurzes Fixieren innerhalb eines Blickziels. Die Augen wechseln zuerst,
// der Kopf hält den Blick auf dem Gesprächspartner.
const shift = (t, at, end) => hold(t, at, at + 0.072, end, end + 0.096);
const aim = (p, pitch, yaw, roll) => {
  p.head = [pitch, yaw, roll].map((v, i) => v - p.tor[i] - p.pelR[i]);
};

// Der Blick zum Wagen reicht fast schon. Nur der Unterarm dreht sich
// nach außen. Der Nachsatz bleibt in seinem Gesicht.
function father(a, t) {
  const p = a.body, show = hold(t, 0.93, 1.81, 2.21, 3.68);
  const wagon = hold(t, 0.19, 1.31, 2.13, 3.17);
  const face = ease(t, 2.27, 3.19), down = arc(t, 3.76, 4.51, 5.26);
  const sigh = arc(t, 3.97, 4.77, 5.89);
  p.pel[0] *= 0.63;
  p.tor[0] = 0.052 + 0.073 * sigh + 0.022 * arc(t, 1.24, 1.72, 2.72);
  p.tor[1] = 0.08 + 0.142 * wagon - 0.231 * face;
  p.tor[2] *= 0.5;
  p.cL[0] *= 0.42;
  p.cR[0] *= 0.36;
  aim(p, 0.047 - 0.069 * wagon - 0.076 * face + 0.142 * down,
    0.07 + 0.56 * wagon - 0.443 * face + 0.072 * down, 0.018 - 0.032 * wagon - 0.037 * sigh);
  p.hL = [0.147 + 0.124 * show, 0.445 + 0.171 * show - 0.014 * arc(t, 2.08, 2.34, 2.95),
    0.103 + 0.034 * show + 0.023 * arc(t, 2.49, 2.98, 3.61)];
  p.eL = [0.55 - 0.36 * show, -0.6 - 0.26 * show, -0.55 + 0.22 * show];
  p.wL = [0.045 * show, -0.035 + 0.142 * show, 0.1 + 1.46 * hold(t, 1.18, 1.82, 2.25, 3.45)];
  p.aR = [-0.09, 0.113, 0.33, 0.41 + 0.08 * sigh];
  a.hands = [0.41 + 0.56 * hold(t, 1.08, 1.71, 2.21, 3.42), 0.33];
  a.x = 0.12 + 0.17 * hold(t, 0.07, 0.24, 1.03, 1.74) - 0.255 * ease(t, 2.08, 2.23)
    - 0.117 * arc(t, 2.08, 2.44, 2.99) + 0.105 * down + 0.033 * shift(t, 3.43, 3.86)
    - 0.029 * shift(t, 5.12, 5.56);
  a.y = 0.016 - 0.127 * arc(t, 3.71, 4.14, 4.99) + 0.033 * shift(t, 5.35, 6);
  a.lid = 0.076 + 0.12 * show + blink(t, 2.28) + blink(t, 4.01) + 0.14 * sigh;
  a.brow = [0.73 * arc(t, 2.31, 3.11, 3.91) - 0.44 * wagon + 0.34 * down,
    0.34 * face - 0.51 * show - 0.58 * sigh];
  a.corners = [-0.1 - 0.54 * sigh, -0.28 - 0.39 * arc(t, 4.8, 5.21, 5.94)];
}

// Die Urkunde bleibt nah am Körper. Am Satzwechsel schließt sich die
// andere Hand darum. Sie löst sich erst, als die Bitte ausgesprochen ist.
function steward(a, t) {
  const p = a.body;
  const guard = hold(t, 0.08, 0.6, 0.82, 1.46);
  const read = hold(t, 1.47, 2, 2.23, 2.93);
  const offer = hold(t, 1.28, 2.26, 3.27, 4.42);
  const plea = hold(t, 3.52, 4.58, 5.37, 6.78);
  const grasp = hold(t, 3.33, 4.13, 5.91, 6.99);
  p.tor[0] = 0.035 + 0.042 * offer + 0.075 * plea;
  p.tor[1] = 0.098 - 0.086 * guard + 0.058 * offer - 0.071 * plea;
  p.tor[2] *= 0.44;
  p.pel[0] *= 0.68;
  aim(p, -0.053 + 0.21 * read + 0.027 * guard + 0.036 * arc(t, 4.12, 4.51, 5.09),
    0.369 - 0.473 * guard - 0.341 * read + 0.03 * plea, 0.019 + 0.038 * guard - 0.074 * plea);
  const lift = hold(t, 1.22, 2.04, 5.38, 7.28);
  p.tr.at = [-0.07 - 0.036 * offer + 0.008 * plea, 0.523 + 0.102 * lift + 0.057 * offer + 0.024 * plea + 0.07 * ease(t, 5.38, 7.28),
    0.136 + 0.048 * offer - 0.009 * plea];
  p.tr.r = [0.16 - 0.117 * lift + 0.098 * arc(t, 2.06, 3.03, 3.89), 0.1,
    -0.944 + 0.51 * offer + 0.05 * arc(t, 2.05, 2.34, 3.06)];
  const grip = add(p.tr.at, app(eul(p.tr.r), [0, 0.088, 0.032]));
  const idle = [0.047 + 0.025 * offer, 0.53 + 0.059 * offer, 0.135 + 0.035 * offer];
  p.hL = idle.map((v, i) => v + grasp * (grip[i] - v));
  p.eL = add(p.eL, [-0.12 * grasp, -0.72 * grasp, 0.44 * grasp]);
  p.wL[2] = 0.32 - 0.43 * grasp;
  a.hands = [0.32 + 0.41 * arc(t, 3.24, 3.87, 4.31) + 0.29 * arc(t, 5.84, 6.14, 6.62) - 0.27 * grasp, 0.035];
  a.x = 0.155 - 0.38 * hold(t, 0, 0.15, 0.73, 1.15) - 0.25 * hold(t, 1.32, 1.51, 2.38, 2.53)
    + 0.037 * shift(t, 2.56, 2.94) - 0.059 * shift(t, 3.83, 4.57) + 0.027 * shift(t, 5.24, 5.8);
  a.y = 0.041 - 0.26 * hold(t, 1.39, 1.56, 2.36, 2.57) - 0.035 * plea - 0.048 * shift(t, 3.76, 4.26);
  a.lid = 0.109 + 0.13 * read + 0.07 * guard + blink(t, 0.98) + blink(t, 3.47) + blink(t, 6.12);
  a.brow = [-0.47 * guard + 0.79 * plea, 0.49 * offer + 0.29 * plea - 0.34 * guard];
  a.corners = [0.27 * offer - 0.46 * plea, 0.12 * offer - 0.38 * plea];
}

// Erst entscheiden, dann mit einer knappen Bewegung die Richtung angeben.
// Der Ellbogen bleibt tief. Der Handrücken dreht erst auf dem Rückweg ein.
function heir(a, t) {
  const p = a.body;
  const turn = ease(t, 1.59, 2.5), send = hold(t, 1.95, 2.66, 2.94, 4.16);
  const nod = arc(t, 0.34, 0.77, 1.34);
  p.tor[0] = 0.04 + 0.026 * nod + 0.024 * turn;
  p.tor[1] = 0.096 - 0.35 * ease(t, 1.76, 2.8);
  p.tor[2] = -0.04 + 0.054 * turn;
  p.pel[0] = 0.021 - 0.03 * turn;
  aim(p, 0.11 + 0.085 * nod - 0.108 * turn, 0.43 - 0.995 * turn + 0.072 * ease(t, 3, 4.28),
    -0.066 * (1 - turn) + 0.012 * send);
  p.hR = [-0.084 - 0.036 * turn - 0.092 * send,
    0.553 - 0.035 * turn + 0.145 * send, 0.118 - 0.003 * turn + 0.054 * send];
  p.wR = [-0.04 * send, 0.05 - 0.119 * send, 1.53 * hold(t, 1.87, 2.52, 3.03, 4.14)];
  p.eR = [-0.55 + 0.39 * send, -0.6 - 0.48 * send, -0.55 + 0.1 * send];
  a.hands = [0.41, 0.39 + 0.55 * hold(t, 2, 2.57, 2.99, 3.84)];
  a.x = 0.145 - 0.316 * ease(t, 1.34, 1.49) - 0.11 * arc(t, 1.37, 1.62, 2.11)
    - 0.041 * shift(t, 0.36, 0.77) + 0.053 * shift(t, 3.38, 3.99);
  a.y = 0.094 - 0.068 * turn + 0.078 * nod;
  a.lid = 0.06 + blink(t, 0.65) + blink(t, 1.59) + 0.042 * send;
  a.brow = [0.45 * nod - 0.41 * turn, 0.29 * nod - 0.24 * turn];
  a.corners = [-0.16 - 0.24 * nod, -0.039 - 0.24 * nod];
}

export const closeRoles = [father, steward, heir];
