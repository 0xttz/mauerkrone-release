// Bewegungen der Menschen. Jede Bewegung ist eine Funktion f(p, u): Haltung p zur Phase u (0..1).
// Schleifen: dur = Dauer in s oder gait = Weg je Schrittzyklus in Kacheln. Einmalige Bewegungen (once) bleiben im letzten Bild stehen.
// hit = Zeitpunkt des Auftreffens als Anteil von dur (fuer Klang, Splitter, Treffer). Schleifen mit mehreren Schlaegen nennen dazu hits = [Anteil oder [Anteil, Lautstaerke], …], hit bleibt der Hauptschlag.
// Zwei Masse: Gang, Stand, Tragen, Schieben, Hiebe, Treffer und Fallen stehen im neuen Koerpermass (neu: 1, Handwerk in bewegung.js). Arbeit, Leben, Schuetzen und Reiten sind noch am alten Koerper geschrieben, altmass.js zieht sie nach.
import { B, J, HAND, K, S, C, wrap, eul, app, inv, pose } from './rig.js';
import { mass, zieh } from './altmass.js';
import { ARMED_MARCH, FUSS, ankleFloor, fussbahn, beide, becken, knoechel, schluessel, nach } from './bewegung.js';
import { aufnahme, SCHRITT } from './aufnahmen.js';
import { RUECKEN, FAUST, J as horseJoints, P as horseBones } from './pferd.js';
import { darbietungen } from './darbietung.js';
import { lautenspiel } from './laute.js';
import { gefecht } from './gefecht.js';
import { festschritte } from './reigen.js';
import { stuerze } from './kampffolgen.js';

export const CLIPS = {};
const loop = (id, dur, f, o) => { CLIPS[id] = { id, dur, loop: true, n: Math.max(16, Math.min(24, Math.round(dur * 14))), f, ...o }; };
const once = (id, dur, hit, f, o) => { CLIPS[id] = { id, dur, hit, loop: false, n: Math.max(16, Math.min(24, Math.round(dur * 18))), f, ...o }; };
const gait = (id, g, f, o) => { CLIPS[id] = { id, gait: g, dur: g / 1.6, loop: true, n: 20, f, ...o }; };
const max = Math.max, min = Math.min, sin = Math.sin, cos = Math.cos, PI = Math.PI;
const sm = t => { t = max(0, min(1, t)); return t * t * (3 - 2 * t); };

// ---------- Grundhaltungen im alten Mass ----------
// walk, run und jog nutzen nur noch die Fechtschulen in stile-ross.js und stile-spiess.js, samt altmass.js. Neu geschriebene Gangarten entstehen mit gang() weiter unten
export function stand(p, u, k = 1) {
  const b = S(u); p.pel[1] = -0.007 - 0.002 * b * k; p.pel[0] = 0.006 * S(u * 1) * k; p.tor[0] = 0.02 + 0.014 * b * k; p.head[0] = 0.0 - 0.012 * b * k;
  p.aL = [0.04 + 0.02 * b, 0.13, 0.2, 0.30]; p.aR = [0.06 - 0.02 * b, 0.13, 0.2, 0.34];
}
// Fusskurve: k-ter Teil des Schrittes → [z, y, Neigung]
function step(u, o) {
  u = wrap(u); const { s, st, lift, toe = 0.7 } = o;
  if (u < st) { const k = u / st, a = k < 0.16 ? -0.32 * (1 - k / 0.16) : k > 0.66 ? toe * ((k - 0.66) / 0.34) ** 1.4 : 0; return [s * (1 - 2 * k), max(0, sin(a)) * 0.07, a]; }
  const k = (u - st) / (1 - st), a = k < 0.5 ? toe * (1 - k * 1.5) : toe * 0.25 - (toe * 0.25 + 0.32) * sm((k - 0.5) * 2); return [s * (2 * sm(k) - 1) - (o.back || 0) * sin(PI * k), max(0, sin(a)) * 0.07 * (1 - k) + lift * sin(PI * k) ** 0.9, a];
}
export function walk(p, u, o = {}) {
  o = { s: 0.198, st: 0.56, lift: 0.048, arm: 0.55, el: 0.32, lean: 0.05, bob: 0.013, hip: 0.13, tw: 0.24, wide: 0.055, sway: 0.014, low: 0.026, ...o };
  const c = C(u), s = S(u), a = step(u, o), b = step(u + 0.5, o);
  p.fL = [o.wide, 0.052 + a[1], a[0], a[2], 0.1]; p.fR = [-o.wide, 0.052 + b[1], b[0], b[2], -0.1];
  p.pel = [o.sway * s, -o.low - o.bob * C(2 * u - 0.06), 0]; p.pelR = [o.lean * 0.35, -o.hip * c, -0.035 * s]; p.tor = [o.lean, (o.hip + o.tw * 0.55) * c, 0.05 * s]; p.head = [-o.lean * 0.9 + 0.015 * C(2 * u), -o.tw * 0.5 * c, 0.01 * s];
  p.aL = [0.03 - o.arm * c, 0.12, 0.25, o.el + 0.22 * max(0, -c)]; p.aR = [0.03 + o.arm * c, 0.12, 0.25, o.el + 0.22 * max(0, c)];
  p.cape = [0.20 + 0.05 * C(2 * u), 0.05 * s, 0.10 + 0.07 * C(2 * u + 0.2)];
}
export function run(p, u, o = {}) {
  o = { s: 0.235, st: 0.38, lift: 0.13, back: 0.10, arm: 0.95, el: 1.45, lean: 0.22, bob: 0.026, hip: 0.16, tw: 0.42, wide: 0.05, sway: 0.008, low: 0.026, toe: 1.0, ...o }; walk(p, u, o);
  p.pel[1] = -o.low + o.bob * -C(2 * (u - 0.19)); p.cape = [0.62 + 0.10 * C(2 * u), 0.06 * S(u), 0.28 + 0.14 * C(2 * u + 0.25)];
}
export const jog = (p, u) => run(p, u, { s: 0.22, st: 0.43, lift: 0.085, back: 0.05, lean: 0.13, arm: 0.70, el: 1.0, bob: 0.019, tw: 0.34, low: 0.022, toe: 0.9 });
const feet = (p, lx, lz, rx, rz, ly = 0.25, ry = -0.3) => { p.fL = [lx, 0.052, lz, 0, ly]; p.fR = [rx, 0.052, rz, 0, ry]; };
// auf dem Boden/der Bank sitzen: h = Sitzhoehe ueber dem Boden
function seat(p, h, z = 0, spread = 0.075, fz = 0.19) { p.pel = [0, h + 0.045 - 0.46, z]; p.fL = [spread, 0.052, z + fz, 0, 0.12]; p.fR = [-spread, 0.052, z + fz, 0, -0.12]; p.kL = [0.18, 0.8, 1]; p.kR = [-0.18, 0.8, 1]; p.skirt = 0.86; p.falte = 0.75; p.robe = 0.75; p.cape = [0.05, 0, 0.02]; }

// auf dem Boden/der Bank sitzen im neuen Mass: y = Welt-Y des Becken-Gelenks (Schemel-Oberkante 0.195 + ~0.08 = 0.275)
function seatNew(p, y = 0.275, z = 0, spread = 0.078, fz = 0.215, footZ = 0) {
  p.pel = [0, y - J[B.PEL][1], z];
  p.fL = knoechel(spread, footZ + fz, 0.14);
  p.fR = knoechel(-spread, footZ + fz, -0.14);
  p.kL = [0.22, 0.85, 1]; p.kR = [-0.22, 0.85, 1];
  p.skirt = 0.86; p.falte = 0.78; p.robe = 0.75; p.cape = [0.05, 0, 0.02];
}
const atmeBru = (p, a) => {
  p.bru ||= [0, 0, 0]; p.bru[0] -= 0.022 * a;
  p.cL = [(p.cL?.[0] || 0) + 0.032 * a, p.cL?.[1] || 0];
  p.cR = [(p.cR?.[0] || 0) + 0.032 * a, p.cR?.[1] || 0];
};
const STOOL = { at: [0, 0, -0.01, 1], m: 1 };

// ---------- Gehen und Stehen im neuen Mass ----------
const N = { neu: 1, n: 24 }, MASS = mass(J, HAND), NULL3 = () => [0, 0, 0];
// A rigid shoe pivots on the tip of the mesh (body.js) when rising in place.
const toeStand = (x, z, yaw, roll, lift = 0) => knoechel(x, z, yaw, roll, lift, FUSS.tip);
// Haende und Geraet aus einer Haltung im alten Mass uebernehmen: f(q) setzt sie wie frueher, der Rumpf bleibt, wie er ist, Zuschlaege auf tor und head kommen dazu
function leih(p, f) {
  const q = { ...p, pel: NULL3(), pelR: NULL3(), tor: NULL3(), head: NULL3(), aL: [...p.aL], aR: [...p.aR], hL: null, hR: null, tr: null, tl: null, x1: null, x2: null, x3: null }; f(q); for (let i = 0; i < 3; i++) { p.tor[i] += q.tor[i]; p.head[i] += q.head[i]; }
  const abs_ = [q.tr, q.tl, q.x1, q.x2, q.x3].map(t => t && t.at && t.at[3]); q.tor = NULL3(); q.head = NULL3(); zieh(q, MASS); [q.tr, q.tl, q.x1, q.x2, q.x3].forEach((t, i) => { if (t && t.at && !abs_[i]) t.at = t.at.slice(0, 3); });
  for (const k of ['aL', 'aR', 'hL', 'hR', 'eL', 'eR', 'tr', 'tl', 'x1', 'x2', 'x3']) p[k] = q[k]; return p;
}
// Gang. Fuesse aus fussbahn() (bewegung.js): der Stuetzpunkt steht in der Welt still, die Schrittlaenge folgt aus gait. Das Becken pendelt ueber dem Standbein, faellt auf der Schwungseite ab und dreht mit dem Schritt,
// der Brustkorb haelt dagegen, der Kopf bleibt ruhig, die Arme schwingen etwas verspaetet nach.
//   hip, tw Drehung von Becken und Brust · roll, sway Absinken und Wandern des Beckens · low, bob Hoehe und Wippen · lean Vorlage · arm, el, beug Armschwung, Ellbogen, Beugung beim Vorschwingen · spreiz Oberarme abgespreizt · lauf 1 = Flugphase
const GANG = { gait: 0.98, anteil: 13 / 24, heb: 0.030, x: 0.034, hip: 0.11, tw: 0.09, roll: 0.050, sway: 0.016, low: 0.012, bob: 0.010, lean: 0.035, arm: 0.40, el: 0.24, beug: 0.34, spreiz: 0.09, kopf: 0.75, lauf: 0, z: 0 };
export function gang(o) {
  o = { ...GANG, ...o }; const bahn = fussbahn(o), m = o.anteil * 0.46; return (p, u) => {
    beide(p, bahn, u); const s = S(u - 0.03), br = o.tw * C(u - 0.03), hi = -o.hip * C(u + 0.015), wipp = C(2 * (u - (o.lauf ? m : 0.07)));
    p.pelR = [o.lean * 0.35, hi, o.roll * s]; p.pel = [o.sway * S(u - 0.05), 0, o.z]; p.tor = [o.lean * 0.65 + 0.012 * C(2 * (u - 0.08)), br - hi, -o.roll * 1.35 * s]; p.bru = [0.010 * C(2 * (u - 0.14)), o.tw * 0.3 * C(u - 0.08), 0]; p.nek = [0.010 * C(2 * (u - 0.2)), 0, 0]; p.head = [-o.lean * 0.8 - 0.012 * C(2 * (u - 0.12)), -(br + p.bru[1]) * o.kopf, o.roll * 0.25 * s];
    becken(p, -o.low - o.bob * wipp); const c = C(u - 0.045), l = max(0, -c), r = max(0, c); p.aL = [0.03 - o.arm * c * (c > 0 ? 0.85 : 1), o.spreiz, 0.28, o.el + o.beug * l * l]; p.aR = [0.03 + o.arm * c * (c > 0 ? 1 : 0.85), o.spreiz, 0.28, o.el + o.beug * r * r];
    p.kL = [0.10, 0, 1]; p.kR = [-0.10, 0, 1]; p.cape = [0.10 + o.lean + (o.lauf ? 0.32 : 0.05) + 0.035 * C(2 * u - 0.2), 0.05 * S(u - 0.1), 0.08 + (o.lauf ? 0.14 : 0) + 0.05 * C(2 * u - 0.35)];
  };
}
const RENNEN = { gait: 1.72, anteil: 7 / 24, auf: 0.03, ab: 1.05, sohle: 0.42, kick: 1.35, heb: 0.075, x: 0.022, hip: 0.13, tw: 0.17, roll: 0.035, sway: 0.006, low: 0.022, bob: 0.017, lean: 0.20, arm: 0.72, el: 1.35, beug: 0.25, spreiz: 0.14, kopf: 0.85, lauf: 1 };
export const GANGART = {
  walk: GANG, frau: { gait: 0.90, anteil: 14 / 24, x: 0.022, heb: 0.028, hip: 0.13, roll: 0.068, sway: 0.019, tw: 0.07, arm: 0.30, bob: 0.008 },
  geistlich: { gait: 0.90, anteil: 14 / 24, x: 0.030, heb: 0.028, hip: 0.07, tw: 0.04, roll: 0.034, bob: 0.007, lean: 0.045 }, adlig: { gait: 0.96, anteil: 13 / 24, x: 0.036, lean: -0.015, hip: 0.08, tw: 0.07, roll: 0.040, arm: 0.30, bob: 0.008, dreh: 0.20 },
  schwer: { gait: 1.06, anteil: 12 / 24, x: 0.044, heb: 0.028, low: 0.018, bob: 0.012, lean: 0.055, sway: 0.024, roll: 0.052, arm: 0.34, dreh: 0.16 }, last: { gait: 0.80, anteil: 15 / 24, x: 0.046, heb: 0.028, low: 0.024, bob: 0.011, lean: 0.08, sway: 0.024, roll: 0.045, hip: 0.08, tw: 0.04, arm: 0.28, dreh: 0.16 },
  marsch: { gait: 1.06, anteil: 12 / 24, lean: 0.06, arm: 0.50, el: 0.40, beug: 0.45, bob: 0.013, hip: 0.13, tw: 0.11 }, schleich: { gait: 0.98, anteil: 13 / 24, auf: 0.10, ab: 0.80, sohle: 0.62, heb: 0.055, x: 0.036, low: 0.062, bob: 0.008, lean: 0.34, hip: 0.09, tw: 0.05, roll: 0.03, arm: 0.22, el: 0.85, spreiz: 0.22, kopf: 0.9 },
  trab: { ...RENNEN, gait: 1.36, anteil: 9 / 24, auf: -0.10, ab: 1.0, sohle: 0.50, kick: 1.15, heb: 0.045, x: 0.028, low: 0.022, bob: 0.013, lean: 0.12, arm: 0.52, el: 0.95, tw: 0.14, hip: 0.12 }, renn: RENNEN,
  eile: { ...RENNEN, gait: 1.40, anteil: 9 / 24, auf: -0.06, kick: 1.1, heb: 0.045, lean: 0.17, arm: 0.45, el: 1.0, low: 0.030, bob: 0.012, tw: 0.09 }, schub: { gait: 0.90, anteil: 14 / 24, auf: -0.12, ab: 1.0, sohle: 0.50, heb: 0.028, x: 0.046, weit: -0.13, z: -0.08, low: 0.050, bob: 0.006, lean: 0.62, hip: 0.09, tw: 0.02, roll: 0.03, sway: 0.016, kopf: 0.6 },
};
// Aufgezeichnete Bewegungen (aufnahmen.js) als Grundlage: Rumpf und Beine kommen dann von dort, die Schrittlaenge auch. Tragen, Waffen und Trachten legen sich wie sonst darueber
const ECHT = { walk: 'mann', frau: 'frau', geistlich: 'ruhig', adlig: 'ruhig', last: 'last', renn: 'lauf' }; for (const k in ECHT) GANGART[k] = { ...GANGART[k], gait: SCHRITT[ECHT[k]] };
const geh = Object.fromEntries(Object.entries(GANGART).map(([k, o]) => {
  const base = gang(o), capture = ECHT[k] && aufnahme(ECHT[k]);
  return [k, (p, u) => {
    base(p, u); capture?.(p, u);
    for (const foot of [p.fL, p.fR]) foot[1] = max(foot[1], ankleFloor(foot[3]));
  }];
}));
const schritt = (id, art, f, o) => gait(id, GANGART[art].gait, f ? (p, u) => { geh[art](p, u); f(p, u); } : geh[art], { ...N, ...o });
schritt('walk', 'walk'); schritt('marsch', 'marsch'); schritt('jog', 'trab'); schritt('run', 'renn');
// Der linke Ärmel schwingt außen am gewölbten Lautenboden vorbei.
const mitLaute = p => { p.hL[0] += 0.025; p.eL[0] += 0.15; };
schritt('walkLaute', 'walk', mitLaute);
schritt('runLaute', 'renn', mitLaute);

// Stehen: das Gewicht ruht auf einem Bein und wandert je Schleife einmal hinueber. Ueber dem Standbein steigt die Huefte, die Schultern halten dagegen, das freie Knie ist weich und die Ferse leicht
// o: k Staerke, x Spurweite, t Zahl der Atemzuege
function steh(p, u, o = {}) {
  const k = o.k ?? 1, x = o.x || 0.052, w = k * K(u, 0, 1, 0.36, 1, 0.50, -1, 0.86, -1, 1, 1), b = S(u * (o.t || 3)), li = max(0, w), re = max(0, -w), wd = sin(PI * K(u, 0.34, 0, 0.52, 1)) + sin(PI * K(u, 0.84, 0, 1, 1));
  p.fL = toeStand(x, 0.018, 0.17, 0.16 * re * re); p.fR = toeStand(-x - 0.004, -0.016, -0.26, 0.20 * li * li); p.kL = [0.22, 0, 1]; p.kR = [-0.30, 0, 1];
  p.pel = [0.028 * w, 0, -0.004]; p.pelR = [0.01, 0.05 * w, 0.075 * w]; p.tor = [0.015 + 0.010 * b, -0.07 * w, -0.115 * w]; p.bru = [0.012 - 0.018 * b, 0, -0.01 * w]; p.head = [-0.03 + 0.008 * b, 0, 0.035 * w]; p.cL = [0.012 * b, 0]; p.cR = [0.012 * b, 0]; becken(p, -0.004 - 0.006 * wd * k, 0.997, 0.002);
  p.aL = [0.02 + 0.015 * b, 0.09 + 0.02 * li, 0.30, 0.20 + 0.04 * re]; p.aR = [0.03 - 0.015 * b, 0.09 + 0.02 * re, 0.30, 0.22 + 0.04 * li];
}
const ruhe = (p, u) => { steh(p, u); p.head[1] = K(u, 0, 0, 0.12, 0, 0.20, 0.42, 0.34, 0.40, 0.44, -0.08, 0.60, -0.10, 0.68, -0.45, 0.82, -0.40, 0.92, 0, 1, 0); p.tor[1] += p.head[1] * 0.12; };
// Civilian listeners keep facing their partner. A brief dip precedes the shift of weight.
function listen(p, u, strength = 0.76) {
  steh(p, u, { k: strength });
  const nod = K(u, 0.15, 0, 0.22, 1, 0.32, 0) * strength;
  p.bru[0] += 0.022 * nod;
  p.head[0] += 0.082 * nod;
  // The torso already turns back toward the partner as the hips shift sideways.
  p.head[1] = -0.014 * nod;
  p.head[2] += 0.035 * nod;
}
loop('idle', 8, listen, N);
// Frauen: Haende vor der Schuerze, kleinere Schritte. Geistliche: Haende in den Aermeln. Adlige: aufrecht
const fold = (p, u, y = 0.505, z = 0.155) => leih(p, p => { const b = 0.004 * S(u); p.hL = [0.012, y + b, z]; p.hR = [-0.022, y - 0.012 + b, z + 0.012]; p.eL = [0.85, -0.7, -0.35]; p.eR = [-0.85, -0.7, -0.35]; });
loop('idleF', 8, (p, u) => { listen(p, u); fold(p, u * 3); p.pelR[2] *= 1.3; p.tor[2] *= 1.3; }, N); schritt('walkF', 'frau');
loop('idleP', 8, (p, u) => { listen(p, u, 0.6); fold(p, u * 3, 0.55, 0.165); p.head[0] += 0.024; }, N); schritt('walkP', 'geistlich', (p, u) => { fold(p, u * 2, 0.55, 0.165); p.head[0] += 0.08; });
const huefthand = p => leih(p, p => { p.hL = [0.16, 0.50, 0.075]; p.eL = [0.9, -0.3, -0.6]; });
loop('idleN', 8, (p, u) => { listen(p, u); p.tor[0] -= 0.04; p.head[0] += 0.012; p.aR = [-0.05, 0.50, 1.15, 1.45]; huefthand(p); }, N); schritt('walkN', 'adlig', huefthand);
// Hunched shoulders, tucked chin, crossed arms. Rub the hands once per cycle.
loop('frieren', 6.4, (p, u) => {
  steh(p, u, { k: 0.75, t: 4 }); const r = K(u, 0, 0, 0.50, 0, 0.58, 1, 0.84, 1, 0.93, 0, 1, 0), z = 0.0016 * S(u * 58) * (1 - r), q = 0.009 * S(u * 26) * r, m = (a, b) => a.map((v, i) => v + (b[i] - v) * r);
  leih(p, p => { p.hL = m([-0.048, 0.628 + z, 0.118], [0.013, 0.715 + q, 0.138]); p.hR = m([0.050, 0.590 - z, 0.134], [-0.013, 0.709 - q, 0.142]); p.eL = m([0.55, -1, 0.05], [0.7, -1, -0.1]); p.eR = m([-0.55, -1, 0.05], [-0.7, -1, -0.1]); });
  p.cL = [0.17, 0.10]; p.cR = [0.17, 0.10]; p.tor[0] += 0.08 + 0.03 * r; p.bru[0] += 0.07; p.nek = [0.08, 0, 0]; p.head = [0.12 + 0.10 * r, K(u, 0, 0, 0.14, 0.26, 0.30, 0.22, 0.42, -0.12, 0.50, 0, 0.92, 0, 1, 0), p.head[2]];
}, N);
// Dieb: geduckt auf leisen Sohlen, Ballen zuerst, Blick nach links und rechts
schritt('sneak', 'schleich', (p, u) => { p.head = [-0.30, 0.34 * S(u), 0]; });

// Tragearten: S Schulter, B Ruecken (Kraxe), F vor dem Bauch, H Eimer an der Hand, Y Schulterjoch, A Handkorb am linken Arm, genau dort, wo er beim Pfluecken haengt (Handziele im alten Mass, leih() rechnet um)
const CARRY_ARMS = {
  S: p => { p.hR = [-0.165, 0.80, 0.075]; p.eR = [-0.8, -0.2, 0.5]; p.tor[2] = -0.07; p.head[2] = -0.08; p.head[1] = 0.08; },
  B: p => { p.hR = [-0.088, 0.615, 0.105]; p.hL = [0.088, 0.615, 0.105]; p.eR = [-0.6, -1, 0.1]; p.eL = [0.6, -1, 0.1]; p.tor[0] = 0.17; p.head[0] = -0.13; },
  F: p => { p.hR = [-0.085, 0.485, 0.185]; p.hL = [0.085, 0.485, 0.185]; p.eR = [-0.7, -0.6, -0.3]; p.eL = [0.7, -0.6, -0.3]; p.tor[0] = -0.10; p.head[0] = 0.06; },
  H: p => { p.aR = [0.10 + p.aR[0] * 0.25, 0.10, 0.1, 0.10]; p.aL = [p.aL[0] * 0.6, 0.42, 0.1, 0.35]; p.tor[2] = 0.12; p.head[2] = -0.06; p.tr = { r: [0, 0, 0], m: 1, gR: 0 }; },
  A: p => { p.hL = [0.175, 0.465, 0.10]; p.eL = [0.9, -0.3, -0.6]; p.tor[2] = -0.04; p.head[2] = 0.03; p.tl = { r: [0, 0, 0], m: 1, gR: 0 }; },
  Y: p => { p.hR = [-0.215, 0.745, 0.05]; p.hL = [0.215, 0.745, 0.05]; p.eR = [-0.8, -1, 0.0]; p.eL = [0.8, -1, 0.0]; p.tor[0] = 0.05; },
};
for (const k in CARRY_ARMS) {
  const f = p => { leih(p, CARRY_ARMS[k]); if (k === 'S' || k === 'B') p.x3 = { b: B.BRU, p: [0, 0, 0] }; if (k === 'S') p.cR = [0.10, 0.05]; if (k === 'H') { p.cR = [-0.12, 0]; p.cL = [0.05, 0]; } if (k === 'F') p.pelR[0] -= 0.03; };
  loop('hold' + k, 5, (p, u) => { steh(p, u, { k: 0.45, x: 0.062, t: 3 }); p.pel[1] -= 0.008; f(p); }, N); schritt('carry' + k, 'last', f); schritt('haste' + k, 'eile', f);
}
// Gruss: die rechte Hand ueber Kopfhoehe, sie schwenkt zweimal, der Kopf geht mit. Liegt wie eine Trageart ueber Stehen, Gehen und Laufen (o.gruss in figures.js)
{ const winkt = (p, w) => { p.hR = [-0.225 + 0.060 * w, 1.030 - 0.016 * w * w, 0.070]; p.eR = [-1, -0.25, 0.15]; p.wR = [0, 0.30 * w, 0]; p.cR = [0.20, 0.02]; p.tor[2] += 0.055; p.head[0] -= 0.07; p.head[2] -= 0.04; };
  loop('holdG', 1.1, (p, u) => { steh(p, 0.30, { k: 0.6 }); p.pel[0] += 0.004 * S(u * 2); p.bru[2] += 0.02 * S(u * 2 - 0.1); winkt(p, S(u * 2)); }, N); schritt('carryG', 'walk', (p, u) => winkt(p, S(u * 2))); schritt('hasteG', 'trab', (p, u) => winkt(p, S(u * 2))); }
// ---------- Arbeit ----------
// Schlagwerkzeuge stehen in arbeit-schlag.js, im neuen Mass und mit weltfesten Fuessen: chop, hammer, brechen
import { schlagwerk } from './arbeit-schlag.js'; schlagwerk(loop);
// Handgriffe des Regiebuchs: heben, absetzen, hantieren, schneiden, brechen und weitere
import { griffe } from './arbeit-griff.js'; griffe(loop, once, CLIPS);
import { hofarbeit } from './arbeit-hof.js'; hofarbeit(loop, once);
import { fischerei } from './arbeit-fisch.js'; fischerei(once);
import { werkstatt } from './arbeit-werkstatt.js'; werkstatt(loop, CLIPS);
import { bauwerk } from './arbeit-bau.js'; bauwerk(loop); // Bauleute: nageln, mauern, verputzen, Leiter
// Buegelsaege auf dem Bock (neues Mass: voller Schub aus Schulter und Rumpf, fester Stand)
loop('saw', 0.85, (p, u) => {
  const c = C(u), s = S(u);
  p.fL = knoechel(0.095, 0.145, 0.22); p.fR = knoechel(-0.095, -0.110, -0.32);
  p.kL = [0.24, 0, 1]; p.kR = [-0.28, 0, 1]; p.haengt = 1;
  p.pel = [0.008 * c, 0, -0.022 + 0.016 * c];
  p.pelR = [0.20, 0.12 + 0.03 * c, 0.02 * s];
  p.tor = [0.24 + 0.045 * c, -0.10 - 0.09 * c, 0.04];
  p.bru = [0.12 + 0.025 * c, -0.06 * c, 0.02];
  p.nek = [-0.08, 0.04, 0];
  p.head = [-0.14 - 0.02 * c, 0.08 + 0.04 * c, -0.02];
  p.cR = [0.02, 0.08 * c]; p.cL = [0.02, 0.03];
  p.tr = { at: [-0.048, 0.445 - 0.028 * c, 0.095 + 0.072 * c, 1], r: [1.05, 0.12, 0], m: 1, gR: 0 };
  p.hL = [0.104, 0.415, 0.158, 1];
  p.eR = [-0.6, -0.2, -0.9]; p.eL = [0.7, -0.3, -0.5];
  p.cape = [0.16 + 0.04 * c, -0.04 * c, 0.08];
  becken(p, -0.072 - 0.010 * c, 0.995, 0.002);
  atmeBru(p, 0.5 + 0.5 * s);
}, { neu: 1, n: 20, hit: 0.25 });
// Graben: einstechen, mit dem Fuss nachtreten, hebeln, zur linken Seite werfen (neues Mass)
loop('dig', 2.0, (p, u) => {
  const st = K(u, 0, 0, [0.13, 'i'], 1, 0.30, 1, 0.42, 0, 1, 0);
  const th = K(u, 0.42, 0, [0.62, 'i'], 1, 0.74, 1, 0.92, 0, 1, 0);
  const lf = K(u, 0.28, 0, 0.44, 1, 0.70, 1, 0.9, 0, 1, 0);
  const tr = K(u, 0.10, 0, 0.17, 1, 0.28, 1, 0.36, 0, 1, 0);
  p.fL = knoechel(0.086, 0.028, 0.22);
  p.fR = tr > 0
    ? knoechel(-0.082 + 0.052 * tr, -0.084 + 0.210 * tr, -0.22 + 0.10 * tr, 0.22 * tr, 0.105 * tr - 0.032 * st * tr)
    : knoechel(-0.082, -0.084, -0.22);
  p.kL = [0.22, 0, 1]; p.kR = [-0.26, 0, 1]; p.haengt = 1;
  p.pel = [0.022 * th, 0, 0.010];
  p.pelR = [0.14 + 0.04 * st - 0.05 * lf, 0.30 * th, -0.03 * th];
  p.tor = [0.28 + 0.09 * st - 0.16 * lf, -0.10 + 0.44 * th, 0.02 * th];
  p.bru = [0.14 + 0.05 * st - 0.08 * lf, -0.04 + 0.24 * th, 0];
  p.nek = [-0.06, 0.05 * th, 0];
  p.head = [-0.06 - 0.06 * st, -0.08 + 0.18 * th, -0.02 * th];
  p.cR = [0.03 * lf, 0.06 * st]; p.cL = [0.03 * lf, 0.08 * th];
  p.tr = {
    at: K(u, 0, [-0.042, 0.695, 0.12], [0.13, 'i'], [-0.025, 0.640, 0.135], 0.30, [-0.025, 0.625, 0.125], 0.44, [-0.090, 0.630, 0.085], [0.62, 'i'], [-0.075, 0.680, 0.13], 0.74, [-0.075, 0.680, 0.13], 1, [-0.042, 0.695, 0.12]),
    r: K(u, 0, [2.25, 0.05, 0], [0.13, 'i'], [2.35, 0.04, 0], 0.30, [2.05, 0.04, 0], 0.44, [1.55, 0.25, 0], [0.62, 'i'], [1.15, 0.35, 0], 0.74, [1.15, 0.35, 0], 1, [2.25, 0.05, 0]),
    gR: 0, gL: 0.145,
  };
  p.eR = [-0.8, -0.15, -0.5]; p.eL = [0.8, -0.35, -0.4];
  p.x1 = { of: 'R', p: [0, 0.475, 0.012], s: K(u, 0.27, 0, 0.34, 1, 0.60, 1, 0.66, 0, 1, 0) };
  p.cape = [0.16 + 0.06 * st, 0.08 * th, 0.08];
  becken(p, -0.066 - 0.028 * st + 0.018 * lf, 0.995, 0.002);
  atmeBru(p, 0.5 + 0.5 * lf);
}, { neu: 1, hit: 0.13, n: 24 });
// Spitzhacke: weit ueber den Kopf, schwer nach vorn unten (neues Mass, volle Rueckenkette)
loop('pick', 1.5, (p, u) => {
  const w = K(u, 0, 0, 0.14, 0.05, 0.52, 1, 0.60, 1, [0.73, 'i'], 0, 1, 0);
  const j = K(u, 0.73, 0, 0.77, 1, 0.88, 0, 1, 0);
  p.fL = knoechel(0.095, 0.088, 0.22); p.fR = knoechel(-0.095, -0.078, -0.28);
  p.kL = [0.24, 0, 1]; p.kR = [-0.28, 0, 1]; p.haengt = 1;
  p.pel = [0, 0, -0.036 + 0.024 * w];
  p.pelR = [0.26 - 0.26 * w, -0.06 * w, 0];
  p.tor = [0.36 - 0.46 * w + 0.035 * j, -0.03 - 0.08 * w, 0];
  p.bru = [0.18 - 0.24 * w + 0.025 * j, -0.02 - 0.05 * w, 0];
  p.nek = [-0.14 + 0.16 * w, 0, 0];
  p.head = [-0.22 + 0.28 * w - 0.04 * j, 0.05 * w, 0];
  p.cR = [0.18 * w, 0.06 * w]; p.cL = [0.18 * w, 0.06 * w];
  p.tr = {
    at: K(w, 0, [0, 0.56, 0.22], 0.35, [-0.01, 0.70, 0.24], 0.7, [-0.025, 0.89, 0.16], 1, [-0.025, 0.96, 0.06]),
    r: K(w, 0, [1.28, 0, 0], 0.35, [0.75, 0, 0], 0.7, [0.05, 0, 0.05], 1, [-0.80, 0, 0.12]),
    gR: 0.07 + 0.09 * w, gL: 0,
  };
  p.eR = [-0.75, -0.2, -0.4]; p.eL = [0.75, -0.2, -0.4];
  p.cape = [0.20 - 0.12 * w, 0, 0.08 + 0.05 * j];
  becken(p, -0.082 + 0.072 * w - 0.014 * j, 0.995, 0.002);
  atmeBru(p, 0.4 * w);
}, { neu: 1, hit: 0.73, n: 24 });
// Saeen: Griff in den Saatbeutel, weiter Bogen nach aussen (neues Mass, volle Hueft-/Brustdrehung)
loop('sow', 1.7, (p, u) => {
  const w = K(u, 0, 0, 0.20, 0, [0.48, 'i'], 1, 0.62, 1, 0.92, 0, 1, 0);
  const griff = K(u, 0.05, 0, 0.14, 1, 0.24, 0);
  p.fL = knoechel(0.074, 0.090, 0.18, 0.08 * w); p.fR = knoechel(-0.074, -0.060, -0.22, 0.06 * (1 - w));
  p.kL = [0.20, 0, 1]; p.kR = [-0.22, 0, 1];
  p.pel = [0.015 - 0.026 * w, 0, 0.012 * w];
  p.pelR = [0.04, 0.06 - 0.16 * w, -0.022 * w];
  p.tor = [0.09 - 0.03 * w + 0.04 * griff, 0.14 - 0.38 * w, 0.02 * w];
  p.bru = [0.04 - 0.02 * w, 0.10 - 0.26 * w, 0.02 * w];
  p.nek = [0.03, -0.05 + 0.12 * w, 0];
  p.head = [0.08, -0.08 + 0.22 * w, 0.02 * w];
  p.cR = [0.03 * w, 0.10 * w]; p.cL = [0.02, 0.03];
  p.hR = K(u, 0, [0.078, 0.565, 0.165], 0.12, [0.088, 0.535, 0.155], 0.24, [0.052, 0.615, 0.195], [0.36, 'i'], [-0.130, 0.665, 0.280], 0.50, [-0.335, 0.680, 0.170], 0.62, [-0.320, 0.640, 0.085], 0.86, [-0.052, 0.600, 0.205], 1, [0.078, 0.565, 0.165]);
  p.hL = [0.130, 0.560, 0.125]; p.tl = { r: [0, 0, 0] };
  p.eR = [-0.65, -0.9, -0.25]; p.eL = [0.65, -0.8, -0.35];
  p.wR = [-0.15 * w, 0.25 * w, -0.25 * w];
  p.cape = [0.10, -0.06 * w, 0.06];
  becken(p, -0.022 - 0.008 * griff, 0.995, 0.002);
  atmeBru(p, 0.4 * w);
}, { neu: 1, hit: 0.42, n: 24 });
// Hacken im Beet (neues Mass)
loop('hoe', 1.25, (p, u) => {
  const w = K(u, 0, 0, 0.42, 1, 0.50, 1, [0.62, 'i'], 0, 1, 0);
  const d = K(u, 0.62, 0, 0.9, 1, 1, 0);
  p.fL = knoechel(0.084, 0.095, 0.20); p.fR = knoechel(-0.084, -0.085, -0.26);
  p.kL = [0.22, 0, 1]; p.kR = [-0.26, 0, 1]; p.haengt = 1;
  p.pel = [0, 0, -0.022 + 0.012 * w];
  p.pelR = [0.20 - 0.05 * w, -0.03 * w, 0];
  p.tor = [0.28 - 0.14 * w + 0.025 * d, -0.08 - 0.04 * w, 0];
  p.bru = [0.14 - 0.07 * w + 0.015 * d, -0.04, 0];
  p.nek = [-0.05 + 0.04 * w, 0.02, 0];
  p.head = [-0.06 + 0.06 * w, 0.04, 0];
  p.cR = [0.06 * w, 0.06]; p.cL = [0.06 * w, 0.06];
  p.tr = { at: K(w, 0, [-0.032, 0.695, 0.115 - 0.05 * d], 1, [-0.042, 0.760, 0.065]), r: K(w, 0, [2.02 + 0.16 * d, 0.06, 0], 1, [1.28, 0.06, 0]), gR: 0, gL: 0.17 };
  p.eR = [-0.75, -0.35, -0.4]; p.eL = [0.75, -0.35, -0.4];
  p.cape = [0.16 - 0.05 * w, 0, 0.08];
  becken(p, -0.052 + 0.018 * w - 0.008 * d, 0.995, 0.002);
  atmeBru(p, 0.4 * w);
}, { neu: 1, hit: 0.62, n: 20 });
// Sense: Blatt streicht flach in weitem Bogen von rechts nach links, der ganze Oberkoerper dreht mit; angehoben zurueck (neues Mass)
loop('reap', 1.75, (p, u) => {
  const a = K(u, 0, -1, 0.08, -1, [0.44, 's'], 1, 0.52, 1, 0.95, -1, 1, -1);
  const up = K(u, 0, 0, 0.44, 0, 0.60, 1, 0.84, 1, 0.96, 0, 1, 0);
  p.fL = knoechel(0.128, 0.048, 0.34); p.fR = knoechel(-0.128, 0.048, -0.34);
  p.kL = [0.28, 0, 1]; p.kR = [-0.28, 0, 1]; p.haengt = 1;
  p.pel = [0.028 * a, 0, -0.020];
  p.pelR = [0.09, 0.24 * a, -0.025 * a];
  p.tor = [0.18 - 0.02 * up, 0.28 * a, 0.02 * a];
  p.bru = [0.09 - 0.02 * up, 0.17 * a, 0.015 * a];
  p.nek = [-0.02, -0.10 * a, 0];
  p.head = [0.04, -0.22 * a, 0];
  p.cL = [0.03 * up, 0.05 * a]; p.cR = [0.03 * up, -0.05 * a];
  p.tr = { at: [0.052 + 0.038 * a, 0.585 + 0.032 * up, 0.130, 1], r: [2.36 - 0.10 * up, 0.92 * a - 0.10, -0.05 * up], m: 1, gL: 0, gR: 0.165 };
  p.eL = [0.85, -0.1, -0.4]; p.eR = [-0.85, -0.2, -0.2];
  p.cape = [0.16, -0.08 * a, 0.08];
  becken(p, -0.068 + 0.012 * up, 0.995, 0.002);
  atmeBru(p, 0.35 * up);
}, { neu: 1, hit: 0.26, n: 24 });
// Pfluecken: rechte Hand hoch ins Geaest, Zug, ab in den Korb an der linken Huefte
loop('pluck', 1.6, (p, u) => {
  const r = K(u, 0, 0, 0.26, 1, 0.42, 1, 0.50, 0.86, 0.72, 0, 1, 0), t = r * r; p.pel = [0, -0.012 + 0.032 * t, 0.01]; p.tor = [0.03 - 0.10 * r, 0.12 - 0.22 * r, -0.05 * r]; p.head = [0.22 - 0.78 * r, 0.25 - 0.32 * r, 0];
  p.hR = K(u, 0, [0.07, 0.52, 0.17], 0.13, [-0.06, 0.72, 0.24], 0.26, [-0.10, 0.955, 0.13], 0.42, [-0.085, 0.965, 0.14], 0.50, [-0.10, 0.92, 0.16], 0.62, [-0.02, 0.70, 0.24], 0.74, [0.075, 0.54, 0.17], 0.84, [0.085, 0.50, 0.16], 1, [0.07, 0.52, 0.17]); p.hL = [0.175, 0.465, 0.10]; p.tl = { r: [0, 0, 0], m: 0 }; p.eR = [-1, -0.4, 0.2];
  zieh(p, MASS);
  p.fL = toeStand(0.058, 0.024, 0.25, 0.42 * t); p.fR = toeStand(-0.064, -0.012, -0.3, 0.42 * t);
}, { hit: 0.48, ...N });
// Melken: auf dem Schemel, Kopf an der Flanke, Haende ziehen abwechselnd (neues Mass)
loop('milk', 0.95, (p, u) => {
  const c = C(u), s = S(u);
  seatNew(p, 0.216, -0.05, 0.155, 0.19, -0.05);
  p.kL = [0.85, 0.5, 1]; p.kR = [-0.85, 0.5, 1]; p.skirt = 0.80;
  p.pelR = [0.10, 0, 0.018 * s];
  p.tor = [0.28 + 0.025 * s, 0.03 * c, 0.015 * s];
  p.bru = [0.12 - 0.018 * s, 0.02 * c, 0];
  p.nek = [-0.04, 0.16, 0.05];
  p.head = [-0.04, 0.30, 0.09];
  p.hL = [0.042, 0.298 + 0.032 * c, 0.348, 1];
  p.hR = [-0.042, 0.298 - 0.032 * c, 0.348, 1];
  p.eL = [0.75, -0.65, -0.25]; p.eR = [-0.75, -0.65, -0.25];
  p.x1 = { at: [0, 0, 0.345, 1], m: 1 }; p.x2 = { at: [0, 0, -0.05, 1], m: 1 };
}, { neu: 1, n: 18 });
// Ruehren mit dem Paddel im Kessel (neues Mass: weiche Kreisbewegung aus Becken, Brust und Schultern)
loop('stir', 1.9, (p, u) => {
  const c = C(u), s = S(u);
  p.fL = knoechel(0.085, 0.072, 0.20); p.fR = knoechel(-0.085, -0.062, -0.26);
  p.kL = [0.22, 0, 1]; p.kR = [-0.24, 0, 1]; p.haengt = 1;
  p.pel = [0.016 * c, 0, 0.014 * s];
  p.pelR = [0.06, -0.05 * c, 0.025 * c];
  p.tor = [0.15 + 0.045 * s, -0.07 * c, -0.035 * c];
  p.bru = [0.08 + 0.025 * s, -0.05 * c, -0.02 * c];
  p.nek = [0.06, 0.02 * c, 0];
  p.head = [0.14 + 0.02 * s, 0.04 * c, -0.02 * c];
  p.cR = [0.02, 0.05 * s]; p.cL = [0.02, 0.05 * s];
  p.tr = { at: [0.048 * c, 0.765, 0.205 + 0.042 * s], r: [2.72 - 0.14 * s, 0, -0.15 * c], gR: 0, gL: 0.14 };
  p.eR = [-0.85, -0.25, -0.2]; p.eL = [0.85, -0.45, -0.2];
  becken(p, -0.024 - 0.008 * s, 0.995, 0.002);
  atmeBru(p, 0.35 + 0.35 * s);
}, { neu: 1, n: 24 });
// Teig kneten: Ballen druecken, zurueckfalten (neues Mass: Gewicht verlagert nach vorn beim Druecken)
loop('knead', 1.15, (p, u) => {
  const w = K(u, 0, 0, [0.38, 's'], 1, 0.55, 1, 1, 0), s = S(u);
  p.fL = knoechel(0.078, 0.072, 0.18); p.fR = knoechel(-0.078, -0.082, -0.24);
  p.kL = [0.22, 0, 1]; p.kR = [-0.24, 0, 1]; p.haengt = 1;
  p.pel = [0.006 * s, 0, -0.012 + 0.042 * w];
  p.pelR = [0.06 + 0.06 * w, 0.03 * s, 0.015 * s];
  p.tor = [0.16 + 0.14 * w, 0.06 * s, 0.015 * s];
  p.bru = [0.09 + 0.09 * w, 0.03 * s, 0];
  p.nek = [0.04 - 0.04 * w, 0, 0];
  p.head = [0.08 - 0.08 * w, -0.02 * s, 0];
  p.cL = [0.02 * (1 - w), 0.10 * w]; p.cR = [0.02 * (1 - w), 0.10 * w];
  const y = 0.54 + 0.045 * (1 - w), z = 0.185 + 0.068 * w;
  p.hL = [0.052, y + 0.010 * s, z]; p.hR = [-0.052, y - 0.010 * s, z];
  p.eL = [0.75, -0.25, -0.5]; p.eR = [-0.75, -0.25, -0.5];
  p.wL = [0.25 * w, 0, 0]; p.wR = [0.25 * w, 0, 0];
  becken(p, -0.024 - 0.014 * w, 0.995, 0.002);
  atmeBru(p, 0.4 * (1 - w));
}, { neu: 1, n: 18 });
// Naehen/Weben im Sitzen: Faden weit ausziehen (neues Mass, Hocker STOOL)
loop('sew', 1.9, (p, u) => {
  const b = S(u), q = K(u, 0, 0, 0.22, 0, 0.50, 1, 0.60, 1, 0.9, 0, 1, 0);
  seatNew(p, 0.275);
  p.tor = [0.14 + 0.012 * b, 0.02 - 0.05 * q, 0];
  p.bru = [0.07 - 0.015 * b, 0.02 - 0.06 * q, 0.015 * q];
  p.nek = [0.08, 0.02 * b, 0];
  p.head = [0.20 + 0.03 * b, -0.06 * q + 0.04 * b, -0.02 * q];
  p.cR = [0.03 * q, 0.05 * q];
  p.hL = [0.048, 0.595, 0.180];
  p.hR = K(q, 0, [-0.022, 0.605, 0.195], 0.5, [-0.110, 0.680, 0.215], 1, [-0.215, 0.765, 0.145]);
  p.eL = [0.65, -0.85, -0.25]; p.eR = [-0.70, -0.55, -0.25];
  p.tl = { r: [0.75, 0, 0] }; p.tr = { r: [1.3, 0.6, 0], gR: 0 };
  p.x2 = STOOL;
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 24 });
// Angeln: ruhig stehen, ab und zu ein Ruck
// Angeln: bis 0,56 wartet er, der Schwimmer zuckt, er schlaegt an und hebt die Rute, bis die Schnur vor ihm haengt (0,76). Bei ANGELN.ab loest er den Fisch in den Korb, dann wirft er neu aus. Den Fisch zeichnet js/render/werkstueck-hof.js an X1
export const ANGELN = { an: 20 / 34, ab: 0.82 };
loop('fish', 3.4, (p, u) => {
  const j = K(u, 0, 0, 0.56, 0, [0.62, 'o'], 0.34, 0.76, 1, 0.84, 1, 0.94, 0.12, 1, 0), zuck = K(u, 0.44, 0, 0.47, 1, 0.50, 0, 0.53, 1, 0.56, 0, 1, 0), tief = K(u, 0.70, 0, 0.79, 1, 0.84, 1, 0.90, 0), b = S(u * 2) * (1 - j); feet(p, 0.09, 0.08, -0.085, -0.05); p.pel = [0, -0.018 - 0.02 * tief, -0.012 - 0.03 * j]; p.tor = [0.06 - 0.10 * j + 0.14 * tief + 0.01 * b, -0.10, 0]; p.head = [0.12 + 0.22 * tief - 0.05 * j, 0.05, 0];
  const n = 1.02 - 0.80 * j + 0.012 * b, a = [-0.02, 0.535 + 0.05 * j, 0.13], spitze = [a[1] + 1.215 * Math.cos(n), a[2] + 1.215 * Math.sin(n)]; p.tr = { at: a, r: [n, 0, 0], gR: 0.09, gL: 0 };
  const y = K(u, 0, -0.345, 0.60, -0.345, 0.70, 0.10, 0.76, 0.24, 0.84, 0.20, 0.92, 0.10, 1, -0.345), z = K(u, 0, 1.22, 0.60, 1.20, 0.70, 0.72, 0.76, 0.36, 0.84, 0.34, 0.92, 0.95, 1, 1.22); p.x1 = { at: [0.02 * j, Math.max(y + (0.018 * S(u * 6) - 0.05 * zuck) * (1 - j), spitze[0] - 1.56), z, 1], m: 1 };
}, { n: 40, hit: ANGELN.an });
// Ausgiessen: Eimer mit beiden Haenden vor der Brust kippen
loop('pour', 2.6, (p, u) => {
  const t = K(u, 0, 0, 0.18, 0, 0.42, 1, 0.70, 1.12, 0.88, 0, 1, 0); feet(p, 0.09, 0.06, -0.09, -0.05); p.pel = [0, -0.02, -0.01]; p.tor = [0.02 + 0.16 * t, 0, 0]; p.head = [0.12 + 0.10 * t, 0, 0];
  p.tr = { at: [0, 0.535 + 0.07 * t, 0.185 + 0.03 * t], r: [1.75 * t, 0, 0], gR: null }; p.hR = [-0.085, 0.555 + 0.06 * t, 0.185 + 0.02 * t]; p.hL = [0.085, 0.555 + 0.06 * t, 0.185 + 0.02 * t]; p.x1 = { of: 'R', p: [0, 0.09, 0.06], r: [-1.75 * t], s: K(t, 0.6, 0, 0.8, 1, 1.12, 1) };
}, { hit: 0.45 });

// ---------- Leben (neues Mass) ----------
loop('sit', 5, (p, u) => {
  const b = S(u * 2), w = S(u);
  seatNew(p, 0.275);
  p.pelR = [0.02, 0.02 * w, 0.015 * w];
  p.tor = [0.08 + 0.012 * b, 0.04 * w, -0.015 * w];
  p.bru = [0.02 - 0.014 * b, 0.03 * w, 0];
  p.nek = [0.02, 0, 0];
  p.head = [0.02 + 0.01 * b, K(u, 0, 0, 0.2, 0.42, 0.4, 0.38, 0.6, -0.32, 0.8, -0.36, 1, 0), 0.02 * w];
  p.hL = [0.084, 0.525, 0.195]; p.hR = [-0.084, 0.525, 0.195];
  p.eL = [0.65, -0.85, -0.25]; p.eR = [-0.65, -0.85, -0.25];
  p.x2 = STOOL;
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 24 });
// Brotzeit im Sitzen: Die Rechte hebt Brot oder Krug zum Mund, der Kopf kommt entgegen, danach kaut er und schaut in die Runde.
const sitzmahl = (krug, k) => (p, u) => {
  const b = S(u);
  const t = K(u, 0, 0, 0.09, 0, 0.29 + 0.03 * k, 1, 0.47, krug ? 1.12 : 1, 0.66, 0, 1, 0);
  const an = K(u, 0.20, 0, 0.32, 1, 0.45, 1, 0.58, 0);
  const kau = krug ? 0 : K(u, 0.44, 0, 0.52, 1, 0.92, 1, 1, 0) * S(u * 7);
  const reiss = krug ? 0 : K(u, 0.40, 0, 0.45, 1, 0.53, 0);
  const blick = K(u, 0, 0, 0.12, 0, 0.30, 0, 0.60, 0, 0.72, 1, 0.90, 1, 1, 0) * k;
  seatNew(p, 0.275, krug ? -0.008 * an : 0);
  p.tor = [0.08 + 0.012 * b + (krug ? -0.10 : 0.05) * an, 0.02 + 0.04 * blick, 0];
  p.bru = [0.03 - 0.012 * b + (krug ? -0.06 : 0.03) * an, 0.03 * blick, 0];
  p.nek = [0.02 + (krug ? -0.10 : 0.04) * an, 0.08 * blick, 0];
  p.head = [0.02 + (krug ? -0.26 : 0.12) * an - 0.09 * reiss + 0.022 * kau, 0.28 * blick + 0.05 * reiss, 0.03 * reiss];
  p.cR = [0.03 * an, 0.05 * an];
  p.hL = [0.088, 0.520, 0.195]; p.eL = [0.65, -0.85, -0.25];
  p.hR = K(t, 0, [-0.088, 0.528, 0.195], 0.5, [-0.092, 0.685, 0.220], 1.12, krug ? [-0.028, 0.855, 0.145] : [-0.022, 0.825, 0.125]);
  p.hR[1] -= 0.016 * reiss; p.hR[2] += 0.014 * reiss;
  p.eR = [-0.70, -0.65, -0.10];
  p.tr = { r: krug ? [-0.06 - 1.22 * t, 0.2, 0] : [0.4, 0.3, 0], gR: 0 };
  p.x2 = STOOL;
  atmeBru(p, 0.4 + 0.4 * b);
};
for (const [id, krug] of [['sitzbrot', 0], ['sitzkrug', 1]]) { loop(id, 2.4, sitzmahl(krug, 1), { neu: 1, n: 24, hit: 0.32 }); loop(id + '2', 2.4, sitzmahl(krug, -0.8), { neu: 1, n: 24, hit: 0.32 }); }
loop('drink', 3.6, (p, u) => {
  const t = K(u, 0, 0, 0.12, 0, 0.26, 1, 0.52, 1.15, 0.66, 0, 1, 0);
  const ch = K(u, 0.66, 0, 0.76, 1, 0.84, 1, 0.96, 0, 1, 0);
  steh(p, u, { k: 0.55, t: 2 });
  p.tor[0] += -0.07 * t + 0.02 * ch; p.tor[1] += 0.06 * ch;
  p.bru[0] += -0.05 * t - 0.02 * ch; p.bru[1] += 0.06 * ch;
  p.nek = [-0.14 * t, 0.04 * ch, 0];
  p.head = [-0.02 - 0.28 * t, 0.10 * ch, 0];
  p.cR = [0.05 * t + 0.06 * ch, 0.05 * t];
  p.hR = K(t, 0, [-0.118, 0.610, 0.185], 0.5, [-0.078, 0.745, 0.210], 1.15, [-0.026, 0.855, 0.142]);
  if (ch) p.hR = [p.hR[0] - 0.055 * ch, p.hR[1] + 0.205 * ch, p.hR[2] + 0.035 * ch];
  p.tr = { r: [-0.1 - 1.25 * t, 0.2, 0], gR: 0 };
  p.eR = [-0.70, -0.60, -0.10];
  p.hL = [0.148, 0.518, 0.072]; p.eL = [0.70, -0.35, -0.55];
  becken(p, -0.010, 0.996, 0.002);
}, { neu: 1, n: 24 });
loop('eat', 2.4, (p, u) => {
  const t = K(u, 0, 0, 0.2, 1, 0.42, 1, 0.62, 0, 1, 0);
  const kau = K(u, 0.36, 0, 0.48, 1, 0.88, 1, 1, 0) * S(u * 6);
  steh(p, u, { k: 0.45, t: 2 });
  p.tor[0] += 0.03 * t; p.bru[0] += 0.02 * t;
  p.head = [0.05 + 0.04 * t + 0.022 * kau, 0.05 * S(u), 0];
  p.cR = [0.03 * t, 0.04 * t];
  p.hR = K(t, 0, [-0.092, 0.605, 0.175], 1, [-0.024, 0.822, 0.125]);
  p.tr = { r: [0.4, 0.3, 0], gR: 0 };
  p.eR = [-0.70, -0.65, -0.12];
  p.hL = [0.095, 0.575, 0.145]; p.eL = [0.60, -0.9, -0.25];
  becken(p, -0.008, 0.996, 0.002);
}, { neu: 1, n: 22 });
// Lead with the right shoulder, extend the hand, then let it settle before the smaller reply.
loop('talk', 3.4, (p, u) => {
  const weight = K(u, 0.03, -0.85, 0.32, 1, 0.47, 1, 0.83, -0.85);
  const breath = S(u);
  p.fL = toeStand(0.052, 0.018, 0.17, 0); p.fR = toeStand(-0.056, -0.016, -0.26, 0);
  p.pel = [0.017 * weight, 0, -0.004];
  p.pelR = [0.01, 0.03 * weight, 0.034 * weight];
  becken(p, -0.005 - 0.003 * (1 - weight * weight), 0.997, 0.002);
  const lead = K(u, 0.04, 0, 0.19, 1, 0.30, 0.86, 0.50, 0);
  const reach = K(u, 0.12, 0, 0.30, 1, 0.36, 0.95, 0.54, 0);
  const reply = K(u, 0.54, 0, 0.66, 1, 0.73, 0.84, 0.91, 0);
  const turn = 0.105 * lead - 0.054 * reply;
  p.tor = [0.02, -0.034 * weight, -0.046 * weight];
  p.bru = [0.01 - 0.014 * breath, turn, 0];
  const nod = K(u, 0.21, 0, 0.30, 1, 0.44, 0);
  // Counter the shoulder turn and the sideways shift without losing the nod.
  p.head = [-0.03 + 0.045 * nod - 0.024 * reply, -0.94 * turn - 0.006 * weight, 0.02 * weight];
  p.cR = [0.018 * breath, 0.12 * lead];
  p.cL = [0.012 * breath, 0.06 * reply];
  p.hR = [-0.092 - 0.012 * reach, 0.565 + 0.085 * lead - 0.012 * reach, 0.151 + 0.018 * lead + 0.105 * reach];
  p.hL = [0.075 + 0.048 * reply, 0.554 + 0.073 * reply, 0.137 + 0.052 * reply];
  p.eR = [-0.27, -1, -0.32]; p.eL = [0.48, -1, -0.32];
  p.wR = [0, 0, -0.35 * reach];
  p.wL = [0, 0, 0.35 * reply];
}, N);
// Zweite Gespraechsfassung: linke Hand fuehrt zuerst, dann beidhaendiges Oeffnen im Ausgleich
loop('talk2', 3.4, (p, u) => {
  const weight = K(u, 0.04, 0.85, 0.34, -1, 0.50, -1, 0.84, 0.85);
  const breath = S(u);
  p.fL = toeStand(0.056, -0.014, 0.24, 0); p.fR = toeStand(-0.052, 0.018, -0.18, 0);
  p.pel = [0.016 * weight, 0, -0.004];
  p.pelR = [0.01, -0.03 * weight, 0.032 * weight];
  becken(p, -0.005 - 0.003 * (1 - weight * weight), 0.997, 0.002);
  const lead = K(u, 0.05, 0, 0.20, 1, 0.34, 0.88, 0.54, 0);
  const open = K(u, 0.48, 0, 0.64, 1, 0.78, 0.82, 0.94, 0);
  const turn = -0.095 * lead + 0.045 * open;
  p.tor = [0.025, 0.03 * weight, -0.042 * weight];
  p.bru = [0.012 - 0.014 * breath, turn, 0];
  p.nek = [0.01, -0.4 * turn, 0];
  const nod = K(u, 0.22, 0, 0.32, 1, 0.45, 0);
  p.head = [-0.025 + 0.042 * nod - 0.02 * open, -0.58 * turn + 0.01 * weight, -0.025 * weight];
  p.cL = [0.02 * breath + 0.03 * open, 0.11 * lead + 0.05 * open];
  p.cR = [0.015 * breath + 0.03 * open, 0.08 * open];
  p.hL = [0.095 + 0.030 * lead + 0.045 * open, 0.575 + 0.088 * lead + 0.045 * open, 0.155 + 0.105 * lead + 0.065 * open];
  p.hR = [-0.082 - 0.052 * open, 0.562 + 0.068 * open, 0.145 + 0.085 * open];
  p.eL = [0.42, -1, -0.32]; p.eR = [-0.42, -1, -0.32];
  p.wL = [-0.12 * lead, 0.08 * open, 0.35 * lead + 0.20 * open];
  p.wR = [-0.10 * open, -0.08 * open, -0.35 * open];
}, N);
// Schimpfen/Drohen: vorgebeugtes Gewicht, geballte Faust / deutender Arm, Kopfschuetteln, fester Stand
const schimpf = alt => (p, u) => {
  const sto = K(u, 0, 0, 0.16, 0.25, 0.30, 0.15, [0.42, 'i'], 1, 0.54, 0.90, 0.72, 0.35, 0.88, 0.12, 1, 0);
  const wut = K(u, 0.10, 0, 0.28, 1, 0.76, 1, 0.95, 0);
  const wack = S(u * 4) * wut;
  const schuett = S(u * 3) * K(u, 0.35, 0, 0.48, 1, 0.80, 1, 0.96, 0);
  p.fL = knoechel(0.072, 0.108, 0.22); p.fR = knoechel(-0.076, -0.078, -0.28);
  p.kL = [0.22, 0, 1]; p.kR = [-0.26, 0, 1];
  p.pel = [0.012 * alt, 0, -0.018 + 0.045 * sto];
  p.pelR = [0.06 + 0.06 * sto, -0.10 * alt + 0.08 * sto * alt, 0];
  p.tor = [0.10 + 0.11 * sto + 0.03 * wack, -0.08 * alt + 0.16 * sto * alt, 0.02 * wack];
  p.bru = [0.06 + 0.07 * sto, 0.12 * sto * alt, 0];
  p.nek = [-0.04, 0.10 * schuett, 0];
  p.head = [-0.06 - 0.06 * sto + 0.04 * wack, 0.24 * schuett - 0.10 * sto * alt, 0.04 * schuett];
  p.cR = [0.05 * wut, 0.12 * sto]; p.cL = [0.03 * wut, 0.06 * wut];
  if (!alt) {
    // Rechte Faust stoesst drohend nach vorn, Linke stuetzt entschlossen in die Huefte
    p.hR = [-0.115 + 0.035 * sto, 0.610 + 0.145 * sto + 0.026 * wack, 0.155 + 0.175 * sto];
    p.hL = [0.155, 0.515, 0.065];
    p.eR = [-0.55, -0.95, -0.25]; p.eL = [0.85, -0.20, -0.60];
    p.wR = [-0.15 * sto, 0.12 * wack, -0.25 * sto];
  } else {
    // Zweite Fassung: Linke deutet wuetend, Rechte schwingt mit offener Wutgeste
    p.hL = [0.115 - 0.035 * sto, 0.630 + 0.155 * sto + 0.022 * wack, 0.160 + 0.180 * sto];
    p.hR = [-0.165 - 0.045 * wut, 0.585 + 0.055 * wack, 0.125 + 0.085 * sto];
    p.eL = [0.55, -0.95, -0.25]; p.eR = [-0.75, -0.75, -0.30];
    p.wL = [-0.12 * sto, -0.10 * wack, 0.25 * sto];
  }
  p.cape = [0.14 + 0.08 * sto, 0.05 * wack, 0.08];
  becken(p, -0.020 - 0.024 * sto, 0.995, 0.002);
};
loop('schimpfen', 2.0, schimpf(1), { neu: 1, n: 24, hit: 0.42 });
loop('schimpfen2', 2.0, schimpf(-1), { neu: 1, n: 24, hit: 0.42 });
// Ausdrucksstarke Sitz-Clips (alle auf Hocker STOOL, neues Mass)
const sitzred = s => (p, u) => {
  const b = S(u * 2), g1 = K(u, 0.04, 0, 0.18, 1, 0.34, 0.85, 0.52, 0), g2 = K(u, 0.48, 0, 0.64, 1, 0.80, 0.8, 0.96, 0);
  seatNew(p, 0.275);
  p.pelR = [0.04 + 0.04 * g1, 0.06 * s * (g1 - 0.4 * g2), 0.015 * s * g1];
  p.tor = [0.12 + 0.06 * g1 + 0.014 * b, 0.12 * s * g1 - 0.06 * s * g2, -0.02 * s * g1];
  p.bru = [0.05 + 0.03 * g1 - 0.014 * b, 0.09 * s * g1 - 0.05 * s * g2, 0];
  p.nek = [-0.03, -0.05 * s * g1, 0];
  p.head = [-0.02 + 0.05 * K(u, 0.20, 0, 0.30, 1, 0.44, 0), 0.16 * s * g1 - 0.10 * s * g2, 0.04 * s * g1];
  p.cR = [0.02 * b, 0.08 * (s > 0 ? g2 : g1)]; p.cL = [0.02 * b, 0.08 * (s > 0 ? g1 : g2)];
  const lead = [0.098 * s + 0.042 * s * g1, 0.540 + 0.145 * g1, 0.195 + 0.095 * g1];
  const supp = [-0.092 * s - 0.028 * s * g2, 0.525 + 0.105 * g2, 0.192 + 0.068 * g2];
  p.hL = s > 0 ? lead : supp; p.hR = s > 0 ? supp : lead;
  p.eL = [0.58, -0.95, -0.25]; p.eR = [-0.58, -0.95, -0.25];
  p.wL = [-0.1 * g1, 0, s * 0.30 * g1]; p.wR = [-0.1 * g2, 0, -s * 0.25 * g2];
  p.x2 = STOOL;
  atmeBru(p, 0.5 + 0.5 * b);
};
loop('sitzred', 3.2, sitzred(1), { neu: 1, n: 24 });
loop('sitzred2', 3.2, sitzred(-1), { neu: 1, n: 24 });
loop('sitzhorch', 3.6, (p, u) => {
  const b = S(u * 2), w = S(u), nod = K(u, 0.22, 0, 0.32, 1, 0.44, 0) + 0.6 * K(u, 0.68, 0, 0.77, 1, 0.87, 0);
  seatNew(p, 0.275);
  p.pelR = [0.01, 0.03 * w, 0.02 * w];
  p.tor = [0.07 + 0.012 * b, 0.04 * w, -0.02 * w];
  p.bru = [0.03 - 0.012 * b + 0.02 * nod, 0.02 * w, 0];
  p.nek = [0.02 + 0.03 * nod, 0, 0];
  p.head = [0.01 + 0.085 * nod, 0.06 * w, 0.035 * w];
  p.hL = [0.082, 0.520, 0.195]; p.hR = [-0.082, 0.520, 0.195];
  p.eL = [0.62, -0.88, -0.25]; p.eR = [-0.62, -0.88, -0.25];
  p.x2 = STOOL;
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 22 });
loop('sitzwarm', 3.4, (p, u) => {
  const b = S(u * 2), reib = S(u * 6), w = S(u), nah = K(u, 0, 0, 0.20, 1, 0.82, 1, 1, 0);
  seatNew(p, 0.275, 0.015 * nah);
  p.pelR = [0.10 + 0.04 * nah, 0.02 * w, 0.015 * w];
  p.tor = [0.16 + 0.05 * nah + 0.012 * b, 0.03 * w, -0.01 * w];
  p.bru = [0.07 - 0.012 * b, 0.02 * w, 0];
  p.nek = [-0.04, 0, 0];
  p.head = [0.04 - 0.02 * nah, 0.08 * w, 0.02 * w];
  p.cL = [0.03 * nah, 0.08 * nah]; p.cR = [0.03 * nah, 0.08 * nah];
  // Haende vor der Brust/Knien zum Feuer ausgestreckt und sanft gegeneinander gerieben
  const z = 0.245 + 0.075 * nah, y = 0.625 + 0.020 * nah;
  p.hL = [0.026 + 0.008 * reib, y + 0.012 * reib, z + 0.010 * reib];
  p.hR = [-0.026 + 0.008 * reib, y - 0.012 * reib, z - 0.010 * reib];
  p.eL = [0.60, -0.95, -0.25]; p.eR = [-0.60, -0.95, -0.25];
  p.x2 = STOOL;
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 24 });
loop('sitzklatsch', 1.3, (p, u) => {
  const w = S(u), auf = Math.pow(0.5 + 0.5 * C(2 * u), 0.72), schlag = 1 - auf;
  seatNew(p, 0.275);
  p.pelR = [0.03 + 0.03 * schlag, -0.04 * w, 0.022 * w];
  p.tor = [0.09 + 0.04 * schlag, 0.07 * w, -0.03 * w];
  p.bru = [0.03 + 0.025 * schlag, 0.05 * w, -0.015 * w];
  p.nek = [0.02 * schlag, -0.03 * w, 0];
  p.head = [-0.02 + 0.06 * schlag, -0.06 * w, -0.025 * w];
  p.cL = [0.02 * schlag, 0.05 * schlag]; p.cR = [0.02 * schlag, 0.05 * schlag];
  const x = 0.020 + 0.145 * auf, h = 0.695 - 0.024 * auf + 0.010 * schlag, z = 0.245 - 0.045 * auf;
  p.hL = [x + 0.014 * w, h + 0.008, z]; p.hR = [-x + 0.014 * w, h - 0.008, z - 0.006];
  p.eL = [0.58, -1.0, -0.32]; p.eR = [-0.58, -1.0, -0.32];
  p.wL = [0, 0.14 * auf, 0.24 * schlag]; p.wR = [0, -0.14 * auf, -0.24 * schlag];
  p.x2 = STOOL;
}, { neu: 1, n: 22, hit: 0.25, hits: [0.25, 0.75] });
// Zivile Mikro-Idles (reine Darstellungs-Clips, registriert in MEHR in figures.js)
loop('dHueft', 5.5, (p, u) => {
  const b = S(u * 2), arm = K(u, 0, 0, 0.14, 1, 0.84, 1, 0.98, 0, 1, 0);
  steh(p, u, { k: 0.9, t: 2 });
  p.head[1] = K(u, 0, 0, 0.18, 0.34, 0.36, 0.32, 0.56, -0.36, 0.76, -0.32, 0.92, 0, 1, 0);
  p.cL = [0.02 * b, -0.02 * arm]; p.cR = [0.02 * b, -0.02 * arm];
  p.hL = K(arm, 0, [0.145, 0.455, 0.025], 1, [0.158, 0.535, 0.032]);
  p.hR = K(arm, 0, [-0.145, 0.455, 0.025], 1, [-0.158, 0.535, 0.032]);
  p.eL = [0.95, 0.05, -0.58]; p.eR = [-0.95, 0.05, -0.58];
  becken(p, -0.008, 0.996, 0.002);
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 24 });
loop('dStirn', 3.0, (p, u) => {
  const wisch = K(u, 0, 0, 0.20, 1, 0.42, 1, 0.62, 0.45, 0.84, 0, 1, 0);
  const zug = K(u, 0.24, -1, 0.52, 1, 0.66, 1.15);
  const seufz = K(u, 0.55, 0, 0.72, 1, 0.94, 0, 1, 0);
  steh(p, u, { k: 0.65, t: 1 });
  p.tor[0] += -0.04 * seufz + 0.03 * wisch;
  p.bru[0] += -0.05 * seufz;
  p.head = [0.05 * wisch - 0.04 * seufz, -0.08 * zug * wisch, 0.06 * wisch];
  p.cR = [0.14 * wisch, 0.08 * wisch];
  p.hR = K(wisch, 0, [-0.145, 0.460, 0.035], 0.45, [-0.075, 0.720, 0.165], 1, [-0.042 + 0.075 * zug, 0.895, 0.105]);
  p.eR = [-0.85, -0.15, 0.35];
  p.hL = [0.148, 0.505, 0.048]; p.eL = [0.75, -0.35, -0.50];
  becken(p, -0.008 - 0.006 * wisch, 0.996, 0.002);
  atmeBru(p, seufz);
}, { neu: 1, n: 24 });
loop('dArme', 5.5, (p, u) => {
  const b = S(u * 2), ein = K(u, 0, 0, 0.14, 1, 0.86, 1, 0.98, 0, 1, 0);
  steh(p, u, { k: 0.85, t: 2 });
  p.head[1] = K(u, 0, 0, 0.25, -0.26, 0.45, -0.24, 0.68, 0.24, 0.88, 0, 1, 0);
  p.cL = [0.03 * ein, 0.06 * ein]; p.cR = [0.03 * ein, 0.06 * ein];
  p.hL = K(ein, 0, [0.142, 0.460, 0.035], 1, [-0.052, 0.642, 0.128]);
  p.hR = K(ein, 0, [-0.142, 0.460, 0.035], 1, [0.056, 0.608, 0.138]);
  p.eL = [0.58, -1.0, -0.08]; p.eR = [-0.58, -1.0, -0.08];
  becken(p, -0.007, 0.996, 0.002);
  atmeBru(p, 0.45 + 0.45 * b);
}, { neu: 1, n: 24 });
loop('dHimmel', 3.6, (p, u) => {
  const auf = K(u, 0, 0, 0.22, 1, 0.72, 1, 0.96, 0, 1, 0);
  const hand = K(u, 0.18, 0, 0.36, 1, 0.74, 1, 0.94, 0, 1, 0);
  steh(p, u, { k: 0.55, t: 1 });
  p.tor[0] -= 0.06 * auf; p.bru[0] -= 0.08 * auf;
  p.nek = [-0.14 * auf, 0.04 * auf, 0];
  p.head = [-0.30 * auf, 0.16 * auf * S(u * 1.5), -0.06 * auf];
  p.cR = [0.04 * hand, 0.07 * hand];
  p.hR = K(hand, 0, [-0.142, 0.465, 0.035], 1, [-0.185, 0.640, 0.245]);
  p.eR = [-0.62, -0.95, -0.25];
  p.wR = [-0.35 * hand, 0, -0.20 * hand];
  p.hL = [0.142, 0.470, 0.035]; p.eL = [0.65, -0.80, -0.35];
  becken(p, -0.007, 0.996, 0.002);
  atmeBru(p, 0.4 * auf);
}, { neu: 1, n: 24 });
loop('dLehn', 6.0, (p, u) => {
  const b = S(u * 2), w = K(u, 0, 0.8, 0.35, 1, 0.55, 0.6, 0.85, -0.6, 1, 0.8);
  p.fL = knoechel(0.060, 0.025, 0.16); p.fR = knoechel(-0.074, -0.035, -0.34, 0.14 * max(0, w));
  p.kL = [0.22, 0, 1]; p.kR = [-0.34, 0, 1];
  p.pel = [0.034 * w, 0, -0.006];
  p.pelR = [0.01, 0.06 * w, 0.088 * w];
  p.tor = [0.02 + 0.01 * b, -0.08 * w, -0.12 * w];
  p.bru = [0.01 - 0.015 * b, 0.04 * w, -0.02 * w];
  p.nek = [0.01, 0.04 * w, 0.02 * w];
  p.head = [-0.02 + 0.01 * b, K(u, 0, 0.10, 0.28, 0.36, 0.48, 0.32, 0.72, -0.28, 0.90, 0, 1, 0.10), 0.045 * w];
  p.hL = [0.155, 0.525, 0.055]; p.eL = [0.85, -0.15, -0.58];
  p.hR = [-0.142, 0.462, 0.030]; p.eR = [-0.62, -0.80, -0.35];
  becken(p, -0.008, 0.996, 0.002);
  atmeBru(p, 0.5 + 0.5 * b);
}, { neu: 1, n: 26 });
loop('cheer', 0.9, (p, u) => {
  const h = max(0, S(u)) ** 0.8, w = S(u * 2); p.pel = [0, -0.045 + 0.10 * h, 0]; p.tor = [-0.07, 0.08 * w, 0]; p.head = [-0.22, 0, 0.05 * w];
  p.hL = [0.21 + 0.03 * w, 0.90 + 0.05 * h, 0.05]; p.hR = [-0.21 + 0.03 * w, 0.90 + 0.05 * h, 0.05]; p.eL = [1, -0.2, 0.3]; p.eR = [-1, -0.2, 0.3]; p.cape = [0.2 + 0.2 * h, 0, 0.1];
  zieh(p, MASS);
  const lift = max(0, h - 0.5) * 0.115;
  p.fL = toeStand(0.064, 0.012, 0.2, 0.52 * h, lift); p.fR = toeStand(-0.064, -0.012, -0.2, 0.52 * h, lift);
}, { neu: 1 });
festschritte(once, loop);
loop('dance', 2.4, (p, u) => {
  const step = Math.floor(u * 4), q = wrap(u * 4), h = sin(PI * q), side = step % 2 ? 1 : -1;
  p.pelR = [0, u * PI * 2, 0.05 * side * h]; p.tor = [-0.02, 0.16 * S(u * 2), -0.12 * side * h]; p.head = [-0.05, 0.1 * side * h, 0.10 * side * h];
  const hand = K(u, 0, 0, 0.085, 1, 0.415, 1, 0.585, -1, 0.915, -1, 1, 0);
  // Beim Wechsel vor den Schultern vorbeigreifen, damit der Ellbogen außen bleibt.
  p.hL = [0.165 + 0.035 * hand, 0.69 + 0.19 * hand, 0.12 + 0.01 * hand];
  p.hR = [-0.165 + 0.035 * hand, 0.69 - 0.19 * hand, 0.12 - 0.01 * hand];
  p.eL = [1, -0.3, -0.4]; p.eR = [-1, -0.3, -0.4]; p.cape = [0.35, -0.3, 0.2]; p.skirt = 1;
  zieh(p, MASS);
  // One fixed footprint per quarter turn. Only the raised leg swings to its next mark.
  const turn = (step + 0.5) * PI / 2, hip = eul(p.pelR);
  const foot = sign => {
    const swing = sign === side, angle = turn + (swing ? PI * (sm(q) - 0.5) : 0), up = swing ? h : 0;
    const width = sign * (0.084 + 0.045 * up), forward = 0.075 * up;
    return toeStand(width * cos(angle) + forward * sin(angle), forward * cos(angle) - width * sin(angle), angle + sign * 0.34, 0.45 * up, 0.11 * up);
  };
  p.fL = foot(1); p.fR = foot(-1); p.kL = app(hip, p.kL); p.kR = app(hip, p.kR);
  p.pel = [-side * 0.027 * h * cos(turn), 0, side * 0.027 * h * sin(turn)]; becken(p, -0.034 + 0.028 * h);
}, { ...N, n: 36 });
// The knee seam is skinned equally to thigh and shin. Set it on the ground with both toes tucked under.
loop('pray', 4.5, (p, u) => {
  p.pel = [0, -0.26, -0.024]; p.fL = toeStand(0.051, -0.366, 0.05, 1.45); p.fR = toeStand(-0.051, -0.366, -0.05, 1.45);
  p.kL = [0.1, -0.35, 1]; p.kR = [-0.1, -0.35, 1]; p.robe = 0.85;
  const b = S(u * 2), n = K(u, 0, 0, 0.35, 0, 0.5, 1, 0.68, 1, 0.85, 0, 1, 0);
  p.tor = [0.10 + 0.012 * b + 0.22 * n, 0, 0]; p.head = [0.42 + 0.10 * n, 0, 0];
  p.hL = [0.014, 0.673, 0.185]; p.hR = [-0.014, 0.673, 0.185]; p.eL = [0.8, -0.8, 0]; p.eR = [-0.8, -0.8, 0];
}, N);
loop('bless', 3.0, (p, u) => {
  const t = K(u, 0, 0, 0.18, 1, 0.82, 1, 1, 0);
  const x = K(u, 0.2, 0, 0.36, 0, 0.44, 1, 0.52, 0.5, 0.60, 0, 0.72, 1, 1, 0);
  const senk = K(u, 0.24, 0, 0.38, 1, 0.5, 0.5, 1, 0.5);
  steh(p, u, { k: 0.45, t: 2 });
  p.tor[0] = 0.02 + 0.03 * t; p.bru[0] += 0.02 * t;
  p.nek = [0.04 * t, -0.03, 0]; p.head = [0.08, -0.05, 0];
  p.cR = [0.05 * t, 0.06 * t];
  p.hR = K(t, 0, [-0.105, 0.605, 0.165], 1, [-0.135 + 0.075 * (x - 0.5), 0.875 - 0.105 * senk, 0.215]);
  p.eR = [-0.68, -0.92, -0.08];
  p.hL = [0.072, 0.610, 0.175]; p.eL = [0.68, -0.75, -0.25];
  p.tl = { r: [0.45, 0.15, 0] };
  becken(p, -0.008, 0.996, 0.002);
}, { neu: 1, n: 24 });
loop('sweep', 1.5, (p, u) => {
  const a = K(u, 0, -1, [0.42, 's'], 1, 0.52, 1, 1, -1);
  const up = K(u, 0.46, 0, 0.72, 1, 0.96, 0, 1, 0);
  p.fL = knoechel(0.088, 0.055, 0.20); p.fR = knoechel(-0.088, -0.045, -0.26);
  p.kL = [0.22, 0, 1]; p.kR = [-0.24, 0, 1]; p.haengt = 1;
  p.pel = [0.020 * a, 0, 0];
  p.pelR = [0.06, 0.12 * a, -0.018 * a];
  p.tor = [0.14, 0.16 * a, 0.015 * a];
  p.bru = [0.07, 0.10 * a, 0];
  p.nek = [0.04, -0.07 * a, 0];
  p.head = [0.09, -0.14 * a, 0];
  p.cR = [0.02 * up, 0.04 * a]; p.cL = [0.02 * up, -0.04 * a];
  p.tr = { at: [-0.052, 0.765, 0.125], r: [2.60 - 0.10 * up, 0.12 + 0.30 * a, 0.12 * a], gR: 0, gL: 0.21 };
  p.eR = [-0.75, -0.35, -0.3]; p.eL = [0.75, -0.45, -0.3];
  becken(p, -0.032 + 0.008 * up, 0.995, 0.002);
  atmeBru(p, 0.35 * up);
}, { neu: 1, n: 21 });
import { DAUER as WURFZEIT, jonglieren } from './jonglieren.js';
loop('juggle', WURFZEIT, jonglieren, { n: 216, neu: 1 });
loop('lute', 1.3, (p, u) => {
  stand(p, u); p.pel[0] = 0.014 * S(u); p.pelR[2] = -0.04 * S(u); p.tor = [0.05, 0.10 + 0.05 * S(u), 0.05 * S(u)]; p.head = [0.06, 0.28 + 0.08 * S(u), -0.12 + 0.05 * S(u)];
  zieh(p, MASS); p.fR = knoechel(p.fR[0], p.fR[2], p.fR[4], -0.22 * max(0, S(u * 2)));
  lautenspiel(p, u);
}, { arm: 1, neu: 1, n: 40 }); // arm: die Laute des Spielmanns wechselt vom Ruecken in die Haende
// Schlafen auf dem Ruecken, Kopf nach -z
loop('sleep', 4, (p, u) => { const b = 0.5 + 0.5 * S(u); p.lie = 1; p.pel = [0, -0.46 + 0.085, 0.10]; p.pelR = [-PI / 2, 0, 0]; p.tor = [0.03 + 0.025 * b, 0, 0]; p.head = [0.10, 0.45, 0]; p.fL = [0.05, 0.05, 0.50, -1.1, 0.3]; p.fR = [-0.07, 0.05, 0.47, -1.1, -0.4]; p.kL = [0.3, 1, 0]; p.kR = [-0.4, 1, 0]; p.hL = [0.02, 0.56 + 0.004 * b, 0.115]; p.hR = [-0.03, 0.53 + 0.004 * b, 0.112]; p.eL = [1, 0, -0.5]; p.eR = [-1, 0, -0.5]; p.robe = 1; });
// Krank: am Boden kauernd, Arme um den Bauch, Hustenstoss
loop('ill', 3.2, (p, u) => {
  p.pel = [0, -0.46 + 0.105, -0.07]; p.fL = [0.07, 0.052, 0.155, 0, 0.15]; p.fR = [-0.06, 0.052, 0.14, 0, -0.1]; p.kL = [0.2, 1, 0.8]; p.kR = [-0.2, 1, 0.8]; const c = K(u, 0.52, 0, 0.56, 1, 0.61, 0.2, 0.65, 1, 0.71, 0.1, 0.75, 0.8, 0.84, 0, 1, 0), s = 0.006 * S(u * 12); p.pelR = [-0.05, 0, 0.03 * S(u)]; p.tor = [0.56 + 0.05 * S(u) + 0.18 * c, 0.05, s]; p.head = [0.20 + 0.22 * c, 0.08 * S(u), 0.08];
  p.hL = [-0.05, 0.545, 0.145]; p.hR = K(c, 0, [0.05, 0.525, 0.14], 1, [-0.01, 0.72, 0.13]); p.eL = [1, -0.6, 0.2]; p.eR = [-1, -0.6, 0.2]; p.skirt = 0.98; p.robe = 0.9; p.cape = [0.02, 0, 0];
}, { n: 24 });
// Am Pranger: Gesicht und Handgelenke stecken im Brett (Hoehe 0,63, 0,27 vor der Standmitte, Haende bei x = +-0,19). Im Kaefig haelt dieselbe Haltung die Staebe
loop('pilloried', 3.6, (p, u) => {
  const b = S(u * 2), w = K(u, 0.3, 0, 0.42, 1, 0.52, -1, 0.62, 0.6, 0.74, 0, 1, 0); p.fL = [0.075, 0.045, -0.05, 0, 0.2]; p.fR = toeStand(-0.075, -0.09, -0.2, 0.15 + 0.1 * w); p.pel = [0.012 * w, -0.069, -0.069]; p.pelR = [0.42, 0, 0.03 * w]; p.tor = [0.83 + 0.012 * b, 0, 0.02 * w]; p.head = [-0.90 + 0.03 * b, 0.26 * w, 0.05 * w];
  p.hL = [0.19, 0.64, 0.315, 1]; p.hR = [-0.19, 0.64, 0.315, 1]; p.eL = [0.7, -1, -0.3]; p.eR = [-0.7, -1, -0.3];
}, { n: 24, neu: 1 });

// ---------- Kampf ----------
// Bewaffnete Bewegungen: Waffe, Schild, Sehne und Pfeil folgen tr/tl/x1/x2 (siehe rig.js)
const A = { arm: 1 };
const guardFeet = p => feet(p, 0.085, 0.085, -0.095, -0.075, 0.1, -0.55);
// Bogen: linker Arm gestreckt, Sehnenhand am Kinn
const BOW_YAW = 1.13; // Rumpf steht seitlich: Schussrichtung im Rumpfraum
function bow(p, draw) {
  guardFeet(p); p.pel = [0, -0.02, -0.008 * draw]; p.pelR = [0, -0.62, 0]; p.tor = [-0.03, -(BOW_YAW - 0.62), 0.02 * draw]; p.head = [0.03, BOW_YAW - 0.04, 0];
  // Keep the stance, then place the grip and nock together in the current rig's model space.
  zieh(p, MASS);
  p.hL = [0.005, 0.778, 0.430, 1];
  p.eL = [1, -0.72, -0.09];
  p.tl = { r: [0.05, 0, 0.12], m: 1, gR: 0 };
  const nock = [-0.030 - 0.016 * draw, 0.815, 0.205 - 0.163 * draw, 1];
  p.x1 = { at: nock, r: [0.05, 0, 0.12], m: 1 };
  p.eR = [-1, -0.15 + 0.23 * draw, 0.35];
  p.hR = [nock[0] - 0.012, nock[1], nock[2] - 0.012, 1];
}
const nockedArrow = p => ({ at: p.x1.at, r: [PI / 2, 0.08, 0], m: 1 });
once('aim', 0.7, 1, (p, u) => {
  bow(p, K(u, 0, 0, 0.15, 0, 1, 1)); p.x2 = nockedArrow(p);
}, { ...A, neu: 1 });
// Schuss: loest sofort (0,1 s), danach neuen Pfeil aus dem Koecher ziehen und wieder spannen → endet in aim
once('shoot', 1.9, 0.055, (p, u) => {
  const d = K(u, 0, 1, 0.13, 1, 0.28, 0, 0.60, 0, 0.92, 1, 1, 1), re = K(u, 0.05, 0, [0.12, 'o'], 1, 0.22, 0, 1, 0), qv = K(u, 0.12, 0, 0.28, 1, 0.36, 1, 0.55, 0, 1, 0); bow(p, d); p.tor[0] += 0.05 * qv; p.head[0] += 0.08 * qv; p.tl.r = [0.05 + 0.10 * re, 0, 0.12 + 0.12 * re];
  // The string springs back between the tips while the draw hand follows through.
  const free = K(u, 0, 0, 0.04, 0, [0.065, 'l'], 1, 0.48, 1, 0.56, 0, 1, 0);
  const rest = app(eul(p.tl.r), [0, 0.037, -0.062]).map((v, i) => p.hL[i] + v);
  const mixp = (a, b, t) => a.map((v, i) => i < 3 ? v + (b[i] - v) * t : v);
  p.x1.at = mixp(p.x1.at, rest, free);
  const n = p.hR, rel = [-0.085, 0.822, -0.10, 1], qu = [-0.15, 0.87, -0.14, 1];
  p.hR = u < 0.05 ? n : u < 0.13 ? mixp(n, rel, K(u, 0.05, 0, [0.10, 'o'], 1)) : u < 0.60 ? K(u, 0.13, rel, 0.28, qu, 0.36, qu, 0.46, [-0.10, 0.87, 0.08, 1], 0.58, n) : n;
  if (u < 0.05 || u > 0.56) p.x2 = nockedArrow(p); else if (u > 0.31) p.x2 = { h: 'R', r: K(u, 0.31, [2.9, 0, 0.3], 0.46, [1.9, 0, 0], 0.56, [PI / 2, 0.08, 0]), m: 1 };
}, { n: 32, ...A, neu: 1 });
// Armbrust: Schaft an der Schulter. nock = gespannte Sehne
function xbow(p, kick = 0, cocked = 1) {
  guardFeet(p); p.pel = [0, -0.028, -0.012 * kick]; p.pelR = [0, -0.45, 0]; p.tor = [0.03 - 0.05 * kick, -0.05, 0.03]; p.head = [0.06, 0.42, -0.12]; p.tr = { at: [-0.090, 0.755 + 0.02 * kick, 0.115 - 0.035 * kick, 1], r: [PI / 2 - 0.05 * kick, 0.02, 0], m: 1, gR: 0, gL: 0.135 };
  // Settle the support shoulder and tuck both elbows beneath the stock.
  p.cL = [-0.24, -0.12];
  p.cR = [-0.14, 0];
  p.eL = [0.05, -1, 0];
  p.eR = [-0.64, -1, -0.15];
  p.x1 = { of: 'R', p: [0, cocked ? 0.035 : 0.155, 0] }; if (cocked) p.x2 = { of: 'R', p: [0, 0.035, 0.022] };
}
once('xaim', 0.5, 1, (p, u) => xbow(p, 0, 1), A);
once('xshoot', 0.9, 0.06, (p, u) => { xbow(p, K(u, 0.04, 0, [0.09, 'o'], 1, 0.4, 0.1, 1, 0), u < 0.06 ? 1 : 0); }, A);
function reloadCrossbow(p, u, bend, turn, lead) {
  // The stirrup and string follow the same clock as both hands. Meet at the latch and aim.
  u += lead * K(u, 0, 0, 0.18, 0.040, 0.32, 0.026, 0.60, 0, 0.68, 0, 0.81, 0.040, 0.98, 0);
  // Start and finish on the shooting rig. Keep the planted crossbow in model space.
  xbow(p, 0, 0);
  zieh(p, MASS);
  const down = K(u, 0, 0, 0.24, 1, 0.68, 1, 0.95, 0);
  const step = K(u, 0.02, 0, 0.21, 1, 0.70, 1, 0.90, 0);
  const pull = K(u, 0.32, 0, 0.60, 1);
  const crouch = (a, b) => K(down, 0, a, [1, 'l'], b);
  // Trade knee flexion for a deeper hip hinge while keeping the shoulders over the string.
  const hinge = bend * (1 - 0.30 * pull);
  p.pel = crouch(p.pel, [-0.017 * turn, -0.268 + 0.066 * pull + 0.032 * hinge - 0.019 * max(0, turn, bend) * pull, -0.075 - 0.018 * hinge]);
  p.pelR = crouch(p.pelR, [0.34 - 0.10 * pull + 0.080 * hinge, 0.064 * turn, 0]);
  p.tor = crouch(p.tor, [0.55 - 0.03 * pull + 0.105 * hinge, 0.115 * turn, 0.036 * turn]);
  p.head = crouch(p.head, [0.22 - 0.065 * hinge - 0.09 * lead * pull, -0.04 - 0.24 * turn, -0.055 * turn]);
  const boot = [-0.022 + 0.012 * turn, 0.050, 0.106 + 0.012 * bend, 0, 0];
  p.fR = K(step, 0, p.fR, [1, 'l'], boot);
  p.fR[1] += 0.052 * sin(PI * step);
  p.kR = crouch(p.kR, [-0.74 + 0.19 * turn, 0, 1]);
  p.kL = crouch(p.kL, [0.64 + 0.19 * turn, 0, 1]);
  p.cL = crouch(p.cL, [-0.18, -0.045]);
  p.cR = crouch(p.cR, [-0.18, -0.045]);
  p.eR = crouch(p.eR, [-1, 0.23, -0.45]);
  p.eL = crouch(p.eL, [1, 0.23, -0.45]);

  // The stirrup centre is 0.258 along the stock. Place it over the toe of the bracing boot.
  const stock = p.tr, tilt = 0.295 + 0.048 * bend;
  stock.at = crouch(stock.at, [boot[0], boot[1] - 0.021 + 0.258 * cos(tilt), boot[2] + 0.077 + 0.258 * sin(tilt), 1]);
  stock.r = crouch(stock.r, [PI + tilt, 0, 0]);
  // Pass the butt beside the helmet as the stirrup swings down.
  stock.at[0] -= K(down, 0, 0, 0.12, 0.052, 0.82, 0.052, 1, 0);
  stock.at[2] += K(down, 0, 0, 0.84, 0.020, 1, 0);
  stock.r[2] = K(down, 0, 0, 0.4, -0.38, 0.78, -0.52, 1, 0);
  const y = 0.155 - 0.12 * pull;
  p.x1.p[1] = y;
  if (u > 0.70) p.x2 = { of: 'R', p: [0, 0.035, 0.022] };

  // Slide both hands from the stock to the string and back without changing anchors mid-pull.
  const grasp = K(u, 0.12, 0, 0.28, 1, 0.64, 1, 0.79, 0);
  if (grasp > 0) {
    const rotation = eul(stock.r), fraction = 0.045 / 0.176;
    const hand = (side, grip) => {
      const offset = K(grasp, 0, [0, grip, 0], [1, 'l'], [side * 0.045, y + (0.158 - y) * fraction, -0.018 + 0.012 * fraction]);
      return [...app(rotation, offset).map((v, i) => stock.at[i] + v), 1];
    };
    p.hR = hand(-1, stock.gR);
    p.hL = hand(1, stock.gL);
    stock.gR = stock.gL = null;
  }
}
for (const [id, bend, turn, lead, dip, peak] of [
  ['xload', 0, 0, 0, 0.075, 0.38],
  ['xloadHinge', 1, -0.55, 0.85, 0.115, 0.56],
  ['xloadLow', -1, 0.48, -1, 0.055, 0.50],
  ['xloadLeft', 0.45, 1, -0.60, 0.155, 0.43],
  ['xloadRight', -0.60, -1, 0.55, 0.025, 0.32],
]) {
  const settle = id + 'Settle';
  once(id, 2.4, 0.62, (p, u) => reloadCrossbow(p, u, bend, turn, lead), { n: 28, ...A, neu: 1, settle });
  // Ease the front hand once, keeping the butt tucked. Return to the sights before release.
  once(settle, 0.8, undefined, (p, u) => {
    xbow(p);
    zieh(p, MASS);
    const weight = K(u, 0, 0, peak, 1, 1, 0), angle = dip * weight;
    p.tr.r[0] += angle;
    p.tr.at[1] -= 0.135 * sin(angle);
    p.tr.at[2] -= 0.135 * (1 - cos(angle));
    p.tor[1] += 0.035 * turn * weight;
    p.head[0] += 0.5 * angle;
    p.head[2] += 0.045 * lead * weight;
  }, { n: 12, ...A, neu: 1 });
}
// Werfen: weit ausholen, Koerper folgt durch
once('throw', 1.25, 0.34, (p, u) => {
  const w = K(u, 0, 0.15, 0.22, 1, 0.27, 1, [0.36, 'i'], -0.6, 0.46, -1, 0.68, -0.7, 1, 0.15); feet(p, 0.085, 0.10, -0.10, -0.09, 0.1, -0.5); p.pel = [0, -0.03, 0.02 - 0.05 * w]; p.pelR = [0.04 - 0.06 * w, -0.40 * w - 0.1, 0]; p.tor = [0.06 - 0.20 * w, -0.45 * w, 0.06 * w]; p.head = [0.0 + 0.10 * w, 0.75 * w + 0.1, 0];
  p.hR = K(u, 0, [-0.15, 0.76, 0.02], 0.22, [-0.21, 0.80, -0.16], 0.27, [-0.21, 0.80, -0.165], [0.36, 'i'], [-0.12, 0.88, 0.20], 0.46, [0.0, 0.64, 0.26], 0.68, [-0.05, 0.56, 0.18], 1, [-0.15, 0.76, 0.02]); p.eR = [-1, -0.3, 0.1]; p.hL = K(w, -1, [0.17, 0.52, -0.02], 1, [0.10, 0.73, 0.27]); p.tl = { r: [0, 0.4, 0] }; p.x2 = { h: 'L', r: [0.3, 0, -0.35], m: 1 };
  p.tr = { r: K(u, 0, [PI / 2 - 0.10, 0, 0], 0.27, [PI / 2 - 0.18, 0, 0], 0.36, [PI / 2 + 0.05, 0, 0], 1, [PI / 2 - 0.1, 0, 0]), m: 1, gR: 0, on: u < 0.345 || u > 0.80 ? 1 : 0 };
}, { n: 26, ...A });
// ---------- Hieb, Stich, Schlag, Hut und Treffer im neuen Mass ----------
// Vier Phasen, Zeiten in Anteilen: Ausholen (Gewicht aufs hintere Bein), Schlag (Becken, Rumpf, Schulter, Hand nacheinander, Ankunft bei hit), Durchzug oder Biss, Rueckkehr in die Hut. Die Kette steht in bewegung.js.
const F1 = (lx, lz, ly, rx, rz, ry) => ({ fL: [lx, 0.045, lz, 0, ly], fR: [rx, 0.045, rz, 0, ry], kL: [0.22, 0, 1], kR: [-0.55, 0, 1] }), sicher = p => { becken(p, p.pel[1], 0.995, 0.002); };
const hieb = (id, dur, hit, hut, keys, o = {}) => once(id, dur, hit, schluessel(hut, keys, { ...o, nach: (p, u) => { o.nach?.(p, u); sicher(p); } }), { n: 26, ...A, neu: 1 });
// Hut mit Einhandwaffe: linker Fuss vorn, Schild vor der Schulter, die Klinge wartet daneben
const hutSh = (p, u) => { const b = S(u), c = S(u - 0.2); Object.assign(p, F1(0.066, 0.092, 0.08, -0.078, -0.088, -0.62)); p.pel = [-0.006, -0.036 + 0.002 * b, -0.012]; p.pelR = [0.04, -0.34, 0.01]; p.tor = [0.09 + 0.006 * b, -0.06, 0]; p.bru = [0.03 - 0.014 * b, -0.02, 0]; p.head = [-0.06, 0.40, 0]; p.hL = [0.052, 0.690 + 0.004 * c, 0.205]; p.eL = [1, -0.8, -0.05]; p.tl = { r: [0.04, 0.34, 0.02] }; p.hR = [-0.176, 0.668 + 0.004 * b, 0.090]; p.eR = [-1, -0.45, -0.45]; p.tr = { r: [0.42 + 0.02 * c, 0.06, 0.04], gR: 0 }; p.cape = [0.14, 0, 0.06]; };
loop('block', 1.1, (p, u) => { hutSh(p, u); sicher(p); }, { ...N, ...A });
// Schraeghieb von der rechten Schulter durch bis zur linken Huefte
hieb('slash', 0.95, 0.36, hutSh, [
  [0.17, 'h', { pel: [-0.020, -0.030, -0.034], pelR: [-0.02, -0.46, 0.02], tor: [-0.03, -0.22, -0.04], bru: [-0.03, -0.04, -0.02], head: [0.05, 0.68, 0.02], hR: [-0.213, 0.876, -0.032], eR: [-1, -0.05, -0.35], tr: { r: [-0.87, 0.24, 0.36] }, hL: [0.150, 0.710, 0.213], tl: { r: [0.04, 0.62, 0] }, cape: [0.10, 0.08, 0.06] }],
  // Cross the target on the third simulation tick and carry the edge through the clip's contact frame.
  [0.32, 'w', { pel: [0, -0.055, 0.018], pelR: [0.06, -0.13, 0], tor: [0.10, 0.10, 0.02], bru: [0.03, 0.04, 0.01], head: [-0.11, 0, 0], hR: [-0.115, 0.734, 0.210], eR: [-1, -0.45, -0.1], tr: { r: [1.39, 0.20, 0] }, hL: [0.118, 0.678, 0.170], tl: { r: [0.02, 0.24, 0] }, cape: [0.22, -0.04, 0.12] }],
  [0.36, '', { pel: [0.006, -0.064, 0.025], pelR: [0.09, -0.09, 0], tor: [0.13, 0.13, 0.03], bru: [0.04, 0.04, 0.02], head: [-0.15, -0.08, 0], hR: [-0.131, 0.715, 0.208], eR: [-1, -0.45, -0.1], tr: { r: [1.40, 0.14, 0] }, hL: [0.116, 0.673, 0.148], tl: { r: [0.02, 0.26, 0] }, cape: [0.22, -0.04, 0.12] }],
  [0.49, 'h', { pel: [0.012, -0.066, 0.040], pelR: [0.09, 0.08, 0], tor: [0.14, 0.21, 0.04], bru: [0.04, 0.06, 0.03], head: [-0.14, -0.32, 0], hR: [-0.080, 0.606, 0.220], eR: [-1, -0.55, 0.05], tr: { r: [1.92, 0.68, 0] }, hL: [0.152, 0.660, 0.115], tl: { r: [0.04, 0.34, 0] }, cape: [0.18, -0.12, 0.10] }],
  [0.66, '', { pel: [0.006, -0.046, 0.014], pelR: [0.07, -0.10, 0], tor: [0.12, 0.10, 0.02], bru: [0.04, 0.03, 0], head: [-0.10, 0.06, 0], hR: [-0.145, 0.610, 0.215], tr: { r: [1.05, 0.30, 0] }, hL: [0.100, 0.670, 0.170], tl: { r: [0.04, 0.32, 0] } }],
], { vor: { pelR: 0.030, pel: 0.025, tor: 0.016, bru: 0.008, head: 0.006 }, tritte: { fL: [[0.17, 0.30, { z: 0.150 }, 0.022], [0.66, 0.86, { z: 0.092 }, 0.018]], fR: [[0.24, 0.36, { roll: 0.42 }, 0], [0.62, 0.84, { roll: 0 }, 0]] }, nach: (p, u) => { p.tor[1] += 0.035 * nach(u, 0.49, 3.2, 8); p.head[1] -= 0.02 * nach(u, 0.49, 3.2, 8); } });
// Take the last step into the cut. The rear toe stays down while the heel rises.
{
  const cut = CLIPS.slash;
  const step = schluessel(hutSh, [], { tritte: {
    fL: [[0.01, 0.235, { z: 0.392 }, 0.035], [0.61, 0.90, { z: 0.092 }, 0.036]],
    fR: [[0.12, 0.31, { roll: 0.96 }, 0], [0.52, 0.76, { roll: 0 }, 0]],
  } });
  once('slashStep', cut.dur, cut.hit, (p, u) => {
    const feet = pose();
    step(feet, u);
    cut.f(p, u);
    p.fL = feet.fL;
    p.fR = feet.fR;
    const drive = K(u, 0, 0, 0.10, 0.09, 0.31, 1, 0.37, 1, 0.49, 0.72, 0.76, 0);
    const reach = K(u, 0.14, 0, 0.31, 1, 0.36, 1, 0.50, 0);
    p.pel[2] += 0.284 * drive;
    p.pel[1] -= 0.054 * drive;
    p.pelR[0] += 0.082 * drive;
    p.tor[0] += 0.157 * drive;
    p.tor[1] += 0.180 * reach;
    p.head[0] -= 0.210 * drive;
    p.hR[1] += 0.185 * reach;
    p.hR[2] += 0.148 * reach;
    p.tr.r[0] -= 0.440 * reach;
    p.tr.r[1] -= 0.370 * reach;
    sicher(p);
  }, { n: 39, ...A, neu: 1 });
}
// Opposing sword cuts meet above the shields. Open the elbow, then let
// the edge glance upward as the other shield comes up.
{
  const cut = CLIPS.slash;
  once('slashBind', cut.dur, cut.hit, (p, u) => {
    cut.f(p, u);
    const reach = K(u, 0.17, 0, 0.32, 1, 0.46, 0);
    const lift = K(u, 0.32, 0, 0.36, 0.84, 0.40, 1, 0.64, 0);
    p.hR[0] -= 0.02 * reach + 0.03 * lift;
    p.hR[1] += 0.08 * reach + 0.075 * lift;
    p.hR[2] += 0.09 * reach - 0.04 * lift;
    p.tr.r[0] -= 0.08 * reach + 0.90 * lift;
    p.tr.r[1] -= 0.25 * reach + 0.45 * lift;
  }, { n: cut.n, ...A, neu: 1 });
}
// Rueckhand: die Klinge holt ueber der linken Schulter aus und faehrt ueber den Schild nach rechts, Becken und Brust oeffnen sich
hieb('rueckhand', 0.95, 0.36, hutSh, [
  [0.18, 'h', { pel: [-0.004, -0.044, -0.034], pelR: [0.04, 0.02, -0.02], tor: [0.08, 0.30, 0.04], bru: [0.04, 0.14, 0.03], head: [-0.06, -0.44, 0], hR: [0.075, 0.800, 0.165], eR: [-0.7, -0.25, 0.7], tr: { r: [0.95, 2.30, 0] }, hL: [0.150, 0.640, 0.130], tl: { r: [0.04, 0.80, 0] }, cR: [0.02, 0.22], cape: [0.12, -0.08, 0.06] }],
  [0.25, 'h', { pel: [-0.004, -0.050, -0.038], pelR: [0.04, 0.05, -0.02], tor: [0.08, 0.34, 0.04], bru: [0.04, 0.16, 0.03], head: [-0.06, -0.52, 0], hR: [0.085, 0.805, 0.155], eR: [-0.7, -0.2, 0.7], tr: { r: [1.05, 2.48, 0] }, hL: [0.152, 0.635, 0.125], tl: { r: [0.04, 0.84, 0] }, cR: [0.02, 0.24], cape: [0.10, -0.10, 0.06] }],
  // Like the forehand, meet the target on the third simulation tick and carry the edge through the contact frame.
  [0.31, 'w', { pel: [0.004, -0.058, 0.040], pelR: [0.10, -0.12, 0], tor: [0.14, 0.08, 0], bru: [0.06, 0.04, 0], head: [-0.18, 0.06, 0], hR: [-0.030, 0.740, 0.325], eR: [-1, -0.35, 0.1], tr: { r: [1.36, 0.16, 0] }, hL: [0.165, 0.610, 0.100], tl: { r: [0.04, 0.98, 0] }, cape: [0.22, 0, 0.12] }],
  [0.36, '', { pel: [0.004, -0.060, 0.044], pelR: [0.10, -0.18, 0], tor: [0.14, 0.02, -0.02], bru: [0.06, 0, -0.02], head: [-0.17, 0.18, 0], hR: [-0.070, 0.725, 0.325], eR: [-1, -0.35, 0.1], tr: { r: [1.40, 0.02, 0] }, hL: [0.165, 0.610, 0.090], tl: { r: [0.04, 1.02, 0] }, cape: [0.22, 0.04, 0.12] }],
  [0.48, 'h', { pel: [0.000, -0.056, 0.040], pelR: [0.09, -0.50, 0], tor: [0.12, -0.26, -0.05], bru: [0.05, -0.12, -0.04], head: [-0.14, 0.84, 0], hR: [-0.300, 0.640, 0.140], eR: [-1, -0.5, -0.4], tr: { r: [1.86, -1.05, 0] }, hL: [0.150, 0.625, 0.110], tl: { r: [0.04, 0.86, 0] }, cape: [0.18, 0.12, 0.10] }],
  [0.68, '', { pel: [-0.004, -0.044, 0.010], pelR: [0.06, -0.42, 0], tor: [0.10, -0.14, 0], bru: [0.04, -0.05, 0], head: [-0.08, 0.60, 0], hR: [-0.225, 0.640, 0.130], tr: { r: [1.10, -0.40, 0] }, hL: [0.090, 0.665, 0.170], tl: { r: [0.04, 0.55, 0] } }],
], { tritte: { fL: [[0.20, 0.325, { z: 0.150 }, 0.022], [0.66, 0.86, { z: 0.092 }, 0.018]], fR: [[0.27, 0.40, { roll: 0.36 }, 0], [0.62, 0.84, { roll: 0 }, 0]] }, nach: (p, u) => { p.tor[1] -= 0.03 * nach(u, 0.48, 3.2, 8); } });
// Stich ueber den Schildrand: das hintere Bein schiebt, die Spitze steht kurz im Ziel und wird zurueckgerissen
hieb('stab', 0.95, 0.34, hutSh, [
  [0.18, 'h', { pel: [-0.022, -0.044, -0.046], pelR: [0.02, -0.66, 0.02], tor: [0.03, -0.30, -0.02], bru: [0.00, -0.10, 0], head: [-0.04, 0.96, 0], hR: [-0.200, 0.655, -0.095], eR: [-1, 0.05, -0.6], tr: { r: [1.52, 1.02, 0] }, hL: [0.020, 0.700, 0.235], tl: { r: [0.02, 0.10, 0] } }],
  [0.24, 'h', { pel: [-0.022, -0.048, -0.048], pelR: [0.02, -0.67, 0.02], tor: [0.02, -0.32, -0.02], bru: [-0.01, -0.12, 0], head: [-0.04, 0.99, 0], hR: [-0.200, 0.655, -0.110], eR: [-1, 0.05, -0.6], tr: { r: [1.52, 1.07, 0] }, hL: [0.020, 0.700, 0.235], tl: { r: [0.02, 0.10, 0] } }],
  [0.34, 'x', { pel: [0.008, -0.080, 0.066], pelR: [0.13, -0.10, 0], tor: [0.15, 0.16, 0.02], bru: [0.05, 0.08, 0], head: [-0.24, -0.10, 0], hR: [-0.040, 0.725, 0.335], eR: [-1, -0.3, -0.3], tr: { r: [1.36, -0.12, 0] }, hL: [0.115, 0.655, 0.140], tl: { r: [0.02, 0.80, 0] }, cape: [0.24, 0, 0.12] }],
  [0.41, 'h', { pel: [0.008, -0.086, 0.074], pelR: [0.14, -0.08, 0], tor: [0.17, 0.18, 0.02], bru: [0.06, 0.08, 0], head: [-0.27, -0.14, 0], hR: [-0.042, 0.722, 0.330], eR: [-1, -0.3, -0.3], tr: { r: [1.33, -0.14, 0] }, hL: [0.115, 0.655, 0.140], tl: { r: [0.02, 0.80, 0] }, cape: [0.18, 0, 0.10] }],
  [0.60, '', { pel: [-0.006, -0.054, 0.000], pelR: [0.06, -0.42, 0], tor: [0.08, -0.10, 0], bru: [0.02, -0.04, 0], head: [-0.10, 0.56, 0], hR: [-0.178, 0.660, 0.040], eR: [-1, -0.2, -0.5], tr: { r: [1.30, 0.40, 0] }, hL: [0.055, 0.690, 0.200] }],
], { tritte: { fL: [[0.19, 0.305, { z: 0.190 }, 0.016], [0.52, 0.76, { z: 0.092 }, 0.020]], fR: [[0.25, 0.36, { roll: 0.46 }, 0], [0.50, 0.74, { roll: 0 }, 0]] }, nach: (p, u) => { p.tor[1] -= 0.03 * nach(u, 0.41, 3.4, 8); } });
// wuchtiger Schlag von oben, einhaendig: die Waffe prallt auf und federt zurueck
hieb('smash', 1.1, 0.42, hutSh, [
  [0.24, 'h', { pel: [-0.018, -0.020, -0.040], pelR: [-0.07, -0.46, 0.02], tor: [-0.14, -0.22, -0.05], bru: [-0.12, -0.08, -0.03], head: [0.14, 0.70, 0.03], hR: [-0.150, 0.985, -0.050], eR: [-1, 0.1, 0.10], tr: { r: [-0.92, 0, 0.16] }, hL: [0.040, 0.730, 0.240], tl: { r: [0.0, 0.16, 0] }, cape: [0.10, 0, 0.06] }],
  [0.31, 'h', { pel: [-0.018, -0.018, -0.042], pelR: [-0.08, -0.47, 0.02], tor: [-0.16, -0.23, -0.05], bru: [-0.14, -0.09, -0.03], head: [0.16, 0.72, 0.03], hR: [-0.148, 0.995, -0.070], eR: [-1, 0.1, 0.10], tr: { r: [-1.12, 0, 0.16] }, hL: [0.040, 0.730, 0.240], tl: { r: [0.0, 0.16, 0] }, cape: [0.10, 0, 0.06] }],
  [0.42, 'x', { pel: [0.010, -0.090, 0.056], pelR: [0.20, -0.08, 0], tor: [0.28, 0.12, 0.02], bru: [0.12, 0.05, 0], head: [-0.30, -0.06, 0], hR: [-0.052, 0.675, 0.315], eR: [-1, -0.35, -0.1], tr: { r: [1.40, 0.04, 0] }, hL: [0.110, 0.640, 0.160], tl: { r: [0.04, 0.70, 0] }, cape: [0.30, 0, 0.16] }],
  [0.50, 'h', { pel: [0.010, -0.098, 0.062], pelR: [0.21, -0.06, 0], tor: [0.32, 0.13, 0.02], bru: [0.14, 0.05, 0], head: [-0.24, -0.08, 0], hR: [-0.056, 0.690, 0.300], eR: [-1, -0.35, -0.1], tr: { r: [1.18, 0.04, 0] }, hL: [0.110, 0.640, 0.160], tl: { r: [0.04, 0.70, 0] }, cape: [0.18, 0, 0.12] }],
  [0.68, '', { pel: [-0.002, -0.056, 0.010], pelR: [0.10, -0.24, 0], tor: [0.16, 0.00, 0], bru: [0.05, 0, 0], head: [-0.14, 0.20, 0], hR: [-0.130, 0.640, 0.200], tr: { r: [0.90, 0.05, 0] }, hL: [0.070, 0.670, 0.185], tl: { r: [0.04, 0.48, 0] } }],
], { tritte: { fL: [[0.22, 0.365, { z: 0.150 }, 0.030], [0.66, 0.86, { z: 0.092 }, 0.018]], fR: [[0.32, 0.45, { roll: 0.40 }, 0], [0.62, 0.84, { roll: 0 }, 0]] }, nach: (p, u) => { p.tr.r[0] += 0.12 * nach(u, 0.50, 5, 10); p.tor[0] -= 0.03 * nach(u, 0.50, 3, 7); } });
// derselbe Schraeghieb mit dem Kolben: im Takt des schweren Schlags
{ const c = CLIPS.slash; once('schraeg', 1.1, 0.42, (p, u) => c.f(p, u < 0.42 ? u * 0.36 / 0.42 : 0.36 + (u - 0.42) * 0.64 / 0.58), { n: 26, ...A, neu: 1 }); }
// Getroffen: der Stoss wirft die Brust zurueck, der Kopf schlaegt nach, die Knie geben nach, ein Fuss faengt den Koerper auf, dann zurueck in die Hut. seite 0 von vorn, 1 von links, -1 von rechts
const treffer = (id, hut, seite = 0, d = {}) => {
  const g = pose(); hut(g, 0); const [hz, x, y] = [g.fR[2], g.pelR, g.tor], q = seite * 0.17, m = (a, b) => a.map((v, i) => v + (b[i] || 0)), v = seite ? 0.35 : 1; hieb(id, 0.55, 0.10, hut, [
    [0.12, '', { pel: m(g.pel, [-0.026 * seite, 0.006, -0.055 * v]), pelR: m(x, [-0.10 * v, 0.06, q * 0.5]), tor: m(y, [-0.31 * v, 0.14 - 0.1 * seite, q]), bru: m(g.bru, [-0.18 * v, 0.08, q * 0.7]), nek: [0.16 * v, 0, -q * 0.8], head: m(g.head, [0.12 * v, -0.18, -q]), cL: [0.16, 0.05], cR: [0.16, 0.05], cape: [0.02, 0.1 * seite, 0.02], ...d.a }],
    [0.34, 'h', { pel: m(g.pel, [-0.040 * seite, -0.058, -0.078 * v]), pelR: m(x, [0.10, 0.10, q * 0.3]), tor: m(y, [0.24, 0.10, q * 0.5]), bru: m(g.bru, [0.12, 0.05, q * 0.3]), nek: [-0.10, 0, q * 0.7], head: m(g.head, [0.10, -0.12, q * 0.6]), cL: [0.10, 0.10], cR: [0.06, 0.10], cape: [0.22, 0, 0.12], ...d.b }],
    [0.66, '', { pel: m(g.pel, [-0.010 * seite, -0.012, -0.018 * v]), pelR: m(x, [0.02, 0.02, 0]), tor: m(y, [0.03, 0.02, 0]), bru: m(g.bru, [-0.02, 0, 0]), head: m(g.head, [-0.03, 0, 0]), ...d.c }],
  ], { vor: {}, tritte: seite > 0 ? { fR: [[0.06, 0.30, { x: g.fR[0] - 0.060, z: hz - 0.02 }, 0.022], [0.62, 0.92, { x: g.fR[0], z: hz }, 0.016]] } : seite < 0 ? { fL: [[0.06, 0.30, { x: g.fL[0] + 0.060, z: g.fL[2] - 0.02 }, 0.022], [0.62, 0.92, { x: g.fL[0], z: g.fL[2] }, 0.016]] } : { fR: [[0.06, 0.30, { z: hz - 0.100 }, 0.022], [0.62, 0.92, { z: hz }, 0.016]] } });
};
const schildHoch = { a: { hL: [0.110, 0.670, 0.210], tl: { r: [-0.14, 0.62, 0.14] }, hR: [-0.255, 0.720, 0.090], tr: { r: [0.10, -0.10, -0.30] } }, b: { hL: [0.020, 0.775, 0.200], tl: { r: [0.10, 0.26, 0.05] }, hR: [-0.215, 0.640, 0.060], tr: { r: [0.62, 0.05, 0.10] } }, c: { hL: [0.045, 0.725, 0.205] } };
treffer('flinch', hutSh, 0, schildHoch); treffer('flinchL', hutSh, 1, schildHoch); treffer('flinchR', hutSh, -1, schildHoch);

// ---------- Geraet, Klettern, Reiten ----------
// Schieben: tief im Kreuz, die Haende liegen fest am Geraet, die Beine stemmen nach hinten
schritt('push', 'schub', (p, u) => { p.hL = [0.088, 0.575, 0.343, 1]; p.hR = [-0.088, 0.575, 0.343, 1]; p.eL = [0.8, -0.6, 0]; p.eR = [-0.8, -0.6, 0]; p.head = [-0.42 + 0.03 * C(2 * (u - 0.1)), 0, 0]; p.nek = [-0.06, 0, 0]; p.cape = [0.05, 0, 0.06]; });
// Einen Haufen mit der Gabel vor sich her schieben: Griff wie bei sweep, die Zinken bleiben unten im Stroh
schritt('schubgabel', 'last', (p, u) => { leih(p, p => { p.tor[0] = 0.22; p.eL = [0.55, -0.6, -0.55]; p.eR = [-0.55, -0.6, -0.55]; p.tr = { at: [-0.05, 0.735 + 0.008 * S(u * 2), 0.115], r: [2.56, 0.12, 0], gR: 0, gL: 0.21 }; }); p.head = [0.04, 0, 0]; });
loop('climb', 1.15, (p, u) => {
  const a = wrap(u), hx = v => { v = wrap(v); return v < 0.62 ? 0.96 - 0.30 * (v / 0.62) : 0.66 + 0.30 * sm((v - 0.62) / 0.38); }, fx = v => { v = wrap(v); return v < 0.62 ? 0.30 - 0.23 * (v / 0.62) : 0.07 + 0.23 * sm((v - 0.62) / 0.38); }, off = v => { v = wrap(v); return v < 0.62 ? 0 : -0.045 * sin(PI * (v - 0.62) / 0.38); };
  p.pel = [0.016 * S(u), 0.012 + 0.012 * C(u * 2), -0.085]; p.pelR = [0.04, 0.05 * S(u), 0.05 * S(u)]; p.tor = [0.05, -0.08 * S(u), 0.03 * S(u)]; p.head = [-0.32, 0, 0]; p.hL = [0.095, hx(u), 0.155 + off(u), 1]; p.hR = [-0.095, hx(u + 0.5), 0.155 + off(u + 0.5), 1]; p.eL = [1, -0.7, 0.2]; p.eR = [-1, -0.7, 0.2];
  p.fL = [0.075, 0.052 + fx(u + 0.5), 0.085 + off(u + 0.5), 0.12, 0.15]; p.fR = [-0.075, 0.052 + fx(u), 0.085 + off(u), 0.12, -0.15]; p.kL = [0.55, 0.2, 1]; p.kR = [-0.55, 0.2, 1]; p.cape = [0.18, 0, 0.05];
});
// Reiten: Sitzhoehe passt zum Pferd (Figur 'horse')
export const SEAT = 0.735;
export function astride(p, up = 0, pit = 0, z = -0.03) { p.pel = [0, SEAT + 0.03 - 0.46 + up, z]; p.pelR = [pit, 0, 0]; p.fL = [0.153, 0.235, 0.128, -0.12, 0.25, 1]; p.fR = [-0.153, 0.235, 0.128, -0.12, -0.25, 1]; p.kL = [1.1, 0.35, 1]; p.kR = [-1.1, 0.35, 1]; p.skirt = 0.8; p.robe = 0.9; }
// Im Sattel mitgehen: das Becken macht jede Bewegung des Pferderueckens mit (RUECKEN in pferd.js liest auch das Ross), der Oberkoerper gleicht aus. hub = Anteil am Auf und Ab, den das Becken mitmacht: 1 klebt im Sattel, darunter federt der Reiter. Die Fuesse bleiben immer im Buegel, den Rest nehmen Huefte und Knie.
// LANG: figures.js rechnet den Schrittweg der Menschen auf die langen Beine um. Der Reiter legt aber den Weg des Pferdes zurueck, deshalb hier vorab geteilt
const LANG = mass(J, HAND)?.bein || 1, HOCH = 0.845 - 0.6272; // Becken ueber dem Drehpunkt des Pferderumpfs
function sitz(p, q, hub = 1, k = 0.7) { astride(p); const R = eul(q.rot), o = app(R, [0, HOCH, -0.036]), h = o[1] - HOCH + q.y, w = app(inv(R), [0, h * (1 - hub), 0]); p.pel[0] += (o[0] + q.x) / LANG; p.pel[1] += h * hub; p.pel[2] += (o[2] + 0.036 + q.z) / LANG; p.pelR = [...q.rot]; p.lot = q.rot.map(r => -k * r); for (const f of [p.fL, p.fR]) { f[0] += w[0] / LANG; f[1] += w[1] / (LANG + 0.34); f[2] += w[2] / LANG; } } // 0,34: so rechnet zieh() (altmass.js) die Fusshoehe im Sattel um
const HUB = { trab: 0.60, galopp: 0.87 };
const lot = p => { for (let i = 0; i < 3; i++) p.tor[i] += p.lot[i]; delete p.lot; };
const reins = p => { p.hL = [0.045, 0.545, 0.195]; p.hR = [-0.045, 0.545, 0.195]; p.eL = [0.8, -0.8, -0.2]; p.eR = [-0.8, -0.8, -0.2]; };
gait('ride', 0.94 / LANG, (p, u) => { sitz(p, RUECKEN.step(u)); p.tor = [0.03 - 0.02 * S(u * 2 + 0.1), 0.03 * S(u), 0]; lot(p); p.head = [0.0, 0, 0]; reins(p); p.cape = [0.16 + 0.03 * S(u * 2), 0, 0.06]; }, { v: 1.2, n: 24 });
gait('charge', 2.66 / LANG, (p, u) => { sitz(p, RUECKEN.run(u), HUB.galopp); p.tor = [0.34 - 0.05 * S(u - 0.25), 0, 0]; lot(p); p.head = [-0.24 + 0.05 * S(u), 0, 0]; reins(p); p.cape = [0.85 + 0.12 * C(u), 0.03 * S(u), 0.35 + 0.15 * C(u + 0.2)]; }, { v: 3.4, n: 24 });

// ---------- Sterben ----------
// Sturz vom Pferd (fallKn) noch im alten Mass: Waffe und Schild gleiten aus der Hand und bleiben rechts neben dem Koerper liegen
function drop(p, u, z = 0) {
  const k = sm((u - 0.12) / 0.5), h = 1 - k; p.arm = 1; p.tr = { at: [-0.17 * h - 0.33 * k, 0.56 * h + 0.022 * k, 0.12 * h + (0.02 + z) * k, 1], r: [0.5 * h + PI / 2 * k, 0.5 * k, 0.4 * sin(PI * k), PI / 2 * k], m: 1, gR: null }; p.tl = { at: [-0.10 * h - 0.38 * k, 0.55 * h + 0.045 * k, 0.15 * h + (0.18 + z) * k, 1], r: [-PI / 2 * k, 0.3 * k, 0.5 * sin(PI * k)], m: 1 }; p.x1 = { of: 'L', p: [0, 0, -0.062] };
}
function fallBack(p, u) { // einknicken, rueckwaerts umfallen
  const k = K(u, 0, 0, 0.22, 0.25, [0.78, 'i'], 1, 0.86, 0.96, 1, 1), h = K(u, 0, 0, 0.25, 0.10, 0.45, 0.30, [0.78, 'i'], 1, 1, 1); p.lie = k; p.pel = [0.01, -0.02 - 0.355 * h, -0.02 - 0.05 * k]; p.pelR = [-1.5 * k, 0.12 * k, 0]; p.tor = [-0.10 * sin(PI * u) - 0.02, 0.08, 0.05 * k]; p.head = [K(u, 0, 0, 0.15, -0.3, 0.7, 0.35, 0.82, -0.12, 1, 0.02), 0.45 * k, 0]; const f = sm((u - 0.3) / 0.5);
  p.fL = [0.09 + 0.03 * f, 0.052 - 0.004 * f, 0.04 + 0.27 * f, -1.0 * f, 0.2 + 0.5 * f]; p.fR = [-0.09, 0.052, -0.03 + 0.24 * f, -0.2 * f, -0.2]; p.kL = [0.3, 0.4 * f, 1]; p.kR = [-0.35, 1.2 * f, 1];
  p.hL = K(u, 0, [0.16, 0.56, 0.12], 0.3, [0.26, 0.76, 0.14], 0.72, [0.29, 0.80, 0.08], 1, [0.315, 0.74, -0.03]); p.hR = K(u, 0, [-0.12, 0.58, 0.14], 0.2, [-0.03, 0.62, 0.14], 0.6, [-0.02, 0.60, 0.13], 1, [-0.05, 0.55, 0.12]); p.eL = [1, -0.6, -0.6]; p.eR = [-1, -0.3, -0.5];
}
// Zu Fuss, zwei Fassungen mit Gewicht: ein Ruck, die Beine geben nach, dann faellt das Becken frei (hoechstens mit der Schwerkraft, 5,3 Einheiten je s²), schlaegt bei hit auf, Brust, Kopf und Arme kommen spaeter an und federn nach
const frei = (t0, t1, y0, y1) => u => u <= t0 ? y0 : u >= t1 ? y1 : y0 + (y1 - y0) * ((u - t0) / (t1 - t0)) ** 2;
// Waffe und Schild fallen aus den Haenden, prellen einmal auf und bleiben rechts neben dem Koerper liegen. Der vierte Winkel dreht um den eigenen Schaft: Klinge flach, Banner und Wimpel auf der Wiese statt hochkant
function gleiten(p, u, z = 0) {
  const fl = (a, b, v) => { const k = cl01((u - a) / (b - a)); return [k * k, k, u > b ? v * Math.abs(sin(PI * min(2, (u - b) / 0.07))) * Math.exp(-12 * (u - b)) : 0]; }, [f, k, r] = fl(0.16, 0.56, 0.022), [g, q, e] = fl(0.26, 0.70, 0.026), [h, w, s] = fl(0.05, 0.52, 0.024);
  p.arm = 1; p.tr = { at: [-0.176 - 0.19 * k, 0.66 - 0.638 * f + r, 0.11 + (z - 0.09) * k, 1], r: [0.5 + (PI / 2 - 0.5) * k - r * 6, 0.5 * k, 0.4 * sin(PI * k), PI / 2 * k], m: 1, gR: null }; p.tl = { at: [0.02 - 0.42 * q, 0.66 - 0.615 * g + e, 0.17 + (0.03 + z) * q, 1], r: [-PI / 2 * q + e * 5, 0.3 * q, 0.5 * sin(PI * q)], m: 1 }; p.x1 = { of: 'L', p: [0, 0, -0.062] };
  p.x2 = { at: [-0.150 - 0.39 * w, 0.80 - 0.776 * h + s, -0.05 + z * w, 1], r: [PI / 2 - s * 3, 0.12 * w, 0, PI / 2 * w], m: 1 }; // Leiter von der Schulter, Fackel, Pfeil oder Bolzen
}
const cl01 = t => max(0, min(1, t)), RY = frei(0.40, 0.775, -0.075, -0.437), VY = frei(0.24, 0.45, -0.050, -0.232), VK = K_ => K(K_, 0.52, 0, [0.82, 'i'], 1);
// rueckwaerts: Stoss vor die Brust, ein Fuss tastet nach hinten, die Knie knicken, das Gesaess schlaegt zuerst auf, dann Ruecken und Kopf
const stehtA = p => { Object.assign(p, F1(0.060, 0.050, 0.14, -0.066, -0.050, -0.34)); p.pel = [0, -0.014, 0]; p.tor = [0.06, -0.04, 0]; p.bru = [0.02, 0, 0]; p.head = [-0.02, 0.05, 0]; p.hL = [0.150, 0.640, 0.140]; p.hR = [-0.150, 0.650, 0.130]; p.eL = [1, -0.6, -0.5]; p.eR = [-1, -0.5, -0.5]; p.lie = 0; p.skirt = 0.92; p.cape = [0.14, 0, 0.06]; };
const rueck = schluessel(stehtA, [
  [0.09, '', { pel: [0.004, -0.020, -0.040], pelR: [-0.12, 0.05, 0], tor: [-0.24, 0.10, 0.04], bru: [-0.12, 0.05, 0], head: [0.20, -0.05, 0], hL: [0.235, 0.735, 0.165], hR: [-0.060, 0.690, 0.150], cape: [0.02, 0, 0.02] }],
  [0.26, '', { pel: [0.012, -0.055, -0.075], pelR: [-0.06, 0.10, 0.04], tor: [0.12, 0.10, 0.10], bru: [0.12, 0, 0.04], head: [0.16, 0.10, 0.08], hL: [0.275, 0.780, 0.120], hR: [-0.030, 0.675, 0.135], cape: [0.16, 0, 0.06] }],
  [0.44, '', { pel: [0.014, -0.090, -0.110], pelR: [-0.34, 0.12, 0.05], tor: [0.10, 0.10, 0.08], bru: [0.10, 0, 0], head: [0.10, 0.16, 0.06], hL: [0.310, 0.730, 0.110], hR: [-0.035, 0.690, 0.130], lie: 0.4, skirt: 0.86 }],
  [0.78, 'x', { pel: [0.012, -0.437, -0.165], pelR: [-1.30, 0.12, 0.03], tor: [0.20, 0.08, 0.05], bru: [0.10, 0, 0.02], head: [0.46, 0.20, 0.04], hL: [0.335, 0.780, 0.130], hR: [-0.040, 0.660, 0.130], lie: 1, skirt: 0.60 }],
  [0.85, 'h', { pel: [0.012, -0.437, -0.165], pelR: [-1.53, 0.12, 0.02], tor: [-0.02, 0.08, 0.05], bru: [-0.02, 0, 0.02], head: [-0.16, 0.30, 0.02], hL: [0.335, 0.850, 0.020], hR: [-0.045, 0.640, 0.128], lie: 1, skirt: 0.58 }],
  [0.91, '', { pel: [0.012, -0.437, -0.165], pelR: [-1.50, 0.12, 0.02], tor: [0.02, 0.08, 0.05], bru: [0.02, 0, 0.02], head: [0.06, 0.42, 0.02], hL: [0.335, 0.830, 0.000], hR: [-0.045, 0.635, 0.128], lie: 1, skirt: 0.58 }],
], { vor: {}, ende: { pel: [0.012, -0.437, -0.165], pelR: [-1.51, 0.12, 0.02], tor: [0.00, 0.08, 0.05], bru: [0, 0, 0.02], head: [0.00, 0.50, 0.02], hL: [0.335, 0.810, -0.025], hR: [-0.045, 0.630, 0.126], lie: 1, skirt: 0.58 } });
function hinfallen(p, u) {
  rueck(p, u); if (u > 0.40) p.pel[1] = RY(u); p.pel[1] += 0.012 * max(0, nach(u, 0.78, 6, 14));
  const a = K(u, 0.10, 0, 0.26, 1), h = 0.03 * sin(PI * a), l = K(u, 0.50, 0, 0.78, 1, 0.84, 1, 0.95, 1), r_ = K(u, 0.56, 0, 0.82, 1), aus = K(u, 0.80, 0, 0.92, 1); // rechter Fuss faengt, links zieht es die Ferse nach vorn weg, das rechte Knie kippt am Ende zur Seite
  p.fR = [-0.066 - 0.018 * a, 0.045 + h, -0.050 - 0.105 * a + 0.30 * r_, 0.35 * sin(PI * a) - 0.18 * r_, -0.34 - 0.2 * aus]; p.kR = [-0.35 - 1.1 * aus, 0.2 + 1.0 * r_, 1]; const kn = -1.05 * l; p.fL = [0.060 + 0.045 * l, 0.045 + 0.05 * sin(PI * K(u, 0.52, 0, 0.80, 1)) - 0.002 * l, 0.050 + 0.215 * l, kn, 0.14 + 0.55 * l]; p.kL = [0.3, 0.4 * l, 1]; becken(p, p.pel[1], 0.999, 0.0015);
}
// vorwaerts: zusammensacken auf die Knie, ein Augenblick aufrecht, dann kippt der Koerper steif nach vorn
const vorn = schluessel(stehtA, [
  [0.08, '', { pel: [0, -0.024, 0.006], pelR: [0.04, 0, 0], tor: [0.20, -0.06, 0], bru: [0.14, 0, 0], head: [-0.10, 0, 0], hL: [0.060, 0.660, 0.145], hR: [-0.070, 0.640, 0.145] }],
  [0.24, '', { pel: [0, -0.050, 0.010], pelR: [0.12, 0, 0], tor: [0.26, -0.04, 0.02], bru: [0.16, 0, 0], head: [0.20, 0, 0], hL: [0.030, 0.655, 0.135], hR: [-0.040, 0.640, 0.140] }],
  [0.45, 'x', { pel: [0, -0.232, 0.020], pelR: [0.02, 0, 0], tor: [0.16, 0, 0.02], bru: [0.10, 0, 0], head: [0.24, 0, 0], hL: [0.030, 0.650, 0.135], hR: [-0.040, 0.635, 0.140], skirt: 0.85 }],
  [0.53, 'h', { pel: [0, -0.240, 0.016], pelR: [0.10, -0.02, 0.02], tor: [0.30, 0.02, 0.03], bru: [0.16, 0, 0], head: [0.36, 0.04, 0.06], hL: [0.050, 0.640, 0.130], hR: [-0.060, 0.620, 0.130], skirt: 0.80 }],
  [0.82, 'x', { pel: [0, -0.425, 0.120], pelR: [1.34, -0.08, 0], tor: [0.10, 0.04, 0.05], bru: [-0.04, 0, 0], head: [-0.30, 0.45, 0], hL: [0.200, 0.900, 0.090], hR: [-0.225, 0.720, 0.110], lie: 1, skirt: 0.80 }],
  [0.88, 'h', { pel: [0, -0.447, 0.126], pelR: [1.47, -0.10, 0], tor: [0.02, 0.05, 0.06], bru: [0.02, 0, 0], head: [-0.06, 0.62, 0], hL: [0.235, 0.950, 0.050], hR: [-0.240, 0.690, 0.060], lie: 1, skirt: 0.80 }],
], { vor: {}, ende: { pel: [0, -0.447, 0.126], pelR: [1.46, -0.10, 0], tor: [0.02, 0.06, 0.06], bru: [0, 0, 0], head: [-0.10, 0.66, 0], hL: [0.244, 0.962, 0.048], hR: [-0.236, 0.650, 0.050], lie: 1, skirt: 0.80 } });
function vornueber(p, u) {
  vorn(p, u); if (u > 0.24 && u < 0.45) p.pel[1] = VY(u); if (u > 0.45) p.pel[1] += 0.010 * max(0, nach(u, 0.45, 5, 16)); p.pel[1] += 0.010 * max(0, nach(u, 0.84, 6, 14)); const n = K(u, 0.20, 0, [0.45, 'i'], 1), k = K(u, 0.55, 0, 0.85, 1); // Knie schlagen auf, die Fuesse kippen auf den Spann
  p.fL = [0.060 - 0.004 * n, 0.045 + 0.02 * sin(PI * n), 0.050 - 0.250 * n - 0.110 * k, 1.45 * n, 0.14 + 0.25 * k]; p.fR = [-0.066 + 0.008 * n, 0.045 + 0.02 * sin(PI * n), -0.050 - 0.165 * n - 0.110 * k, 1.45 * n, -0.34 - 0.16 * k]; p.kL = [0.15, -0.35 * n, 1]; p.kR = [-0.20, -0.35 * n, 1]; if (u < 0.24) becken(p, p.pel[1], 0.995, 0.002); else if (n > 0.99) becken(p, p.pel[1], 0.999, 0.0015);
}
once('fallA', 1.15, 0.78, (p, u) => { hinfallen(p, u); gleiten(p, u); }, { ...N, n: 28 }); once('fallB', 1.35, 0.82, (p, u) => { vornueber(p, u); gleiten(p, u, 0.17); }, { ...N, n: 30 });
once('deadA', 1, 0, p => { hinfallen(p, 1); gleiten(p, 1); }, { neu: 1, n: 2 }); once('deadB', 1, 0, p => { vornueber(p, 1); gleiten(p, 1, 0.17); }, { neu: 1, n: 2 });

// ---------- Belagerung im Bild: Leiter, Seil und Sturz. Die Simulation kennt diese Bewegungen nicht, figures.js haengt sie hinter ANIMS an ----------
// Ganze Haltung um die Fuesse nach vorn neigen (a > 0 = zur Wand hin)
const kipp = (a, v) => { const c = cos(a), s = sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
function lehnen(p, a) { const q = kipp(a, [p.pel[0], 0.46 + p.pel[1], p.pel[2]]); p.pel = [q[0], q[1] - 0.46, q[2]]; p.pelR = [p.pelR[0] + a, p.pelR[1], p.pelR[2]]; for (const k of ['hL', 'hR']) p[k] = [...kipp(a, p[k]), 1]; for (const k of ['fL', 'fR']) p[k] = [...kipp(a, p[k]), p[k][3] + a * 0.4, p[k][4]]; for (const k of ['kL', 'kR']) p[k] = kipp(a, p[k]); }
export const LEHN = 0.29, TRITT = 0.54; // Neigung der Sturmleiter gegen die Senkrechte (rund 73 Grad) und Hoehe je Kletterzyklus: zwei Sprossen
loop('steig', 1.15, (p, u) => { // Klettern an der schraegen Leiter: Haende und Fuesse wandern genau um zwei Sprossen je Zyklus
  const h = v => { v = wrap(v); return v < 0.62 ? 0.965 - 0.335 * (v / 0.62) : 0.63 + 0.335 * sm((v - 0.62) / 0.38); }, f = v => { v = wrap(v); return v < 0.62 ? 0.37 - 0.335 * (v / 0.62) : 0.035 + 0.335 * sm((v - 0.62) / 0.38); }, off = v => { v = wrap(v); return v < 0.62 ? 0 : -0.05 * sin(PI * (v - 0.62) / 0.38); };
  p.pel = [0.018 * S(u), 0.02 + 0.012 * C(u * 2), -0.065]; p.pelR = [0.06, 0.06 * S(u), 0.06 * S(u)]; p.tor = [0.08, -0.10 * S(u), 0.03 * S(u)]; p.head = [-0.42, 0, 0]; p.hL = [0.115, h(u), 0.155 + off(u), 1]; p.hR = [-0.115, h(u + 0.5), 0.155 + off(u + 0.5), 1]; p.eL = [1, -0.7, 0.2]; p.eR = [-1, -0.7, 0.2];
  p.fL = [0.075, 0.052 + f(u + 0.5), 0.085 + off(u + 0.5), 0.10, 0.15]; p.fR = [-0.075, 0.052 + f(u), 0.085 + off(u), 0.10, -0.15]; p.kL = [0.6, 0.2, 1]; p.kR = [-0.6, 0.2, 1]; p.cape = [0.18, 0, 0.05]; lehnen(p, LEHN);
}, { n: 24 });
// An die Leiter geklammert, die Phase stellt die Neigung ein: 0 = 20 Grad zur Wand, 1 = 40 Grad hintenueber
export const haengt = a => (0.35 - a) / 1.05;
once('haeng', 1, 0, (p, u) => { p.pel = [0, 0.03, -0.035]; p.pelR = [0.02, 0, 0.03]; p.tor = [0.16, 0.05, 0]; p.head = [-0.10 - 0.35 * u, 0.5 - 0.9 * u, 0.1]; p.hL = [0.125, 0.86, 0.155, 1]; p.hR = [-0.125, 0.78, 0.155, 1]; p.eL = [1, -0.5, -0.3]; p.eR = [-1, -0.5, -0.3]; p.fL = [0.075, 0.12, 0.085, 0.1, 0.2]; p.fR = [-0.075, 0.25, 0.085, 0.1, -0.2]; p.kL = [0.6, 0.2, 1]; p.kR = [-0.7, 0.2, 1]; p.cape = [0.25, 0, 0.1]; lehnen(p, 0.35 - 1.05 * u); });
// Am Seil die Mauer hoch: Sohlen gegen den Stein (Wand 0,36 vor der Figur), Koerper haengt schraeg nach hinten, Hand ueber Hand
export const SEILWAND = 0.36, SEILHAND = [0, 0.745, 0.055];
loop('seil', 0.9, (p, u) => {
  const st = v => { v = wrap(v); return v < 0.6 ? 0.20 - 0.24 * (v / 0.6) : -0.04 + 0.24 * sm((v - 0.6) / 0.4); }, ab = v => { v = wrap(v); return v < 0.6 ? 0 : -0.07 * sin(PI * (v - 0.6) / 0.4); }, hd = v => { v = wrap(v); return v < 0.6 ? 0.10 - 0.17 * (v / 0.6) : -0.07 + 0.17 * sm((v - 0.6) / 0.4); };
  p.pel = [0.02 * S(u), -0.135 + 0.014 * C(u * 2), -0.075]; p.pelR = [-0.62, 0.10 * S(u), 0.05 * S(u)]; p.tor = [0.20, -0.14 * S(u), 0]; p.head = [-0.10, 0.05 * S(u), 0]; for (const [k, v, s] of [['hL', u, 1], ['hR', u + 0.5, -1]]) p[k] = [0.022 * s, SEILHAND[1] + hd(v), SEILHAND[2] + 0.045 * hd(v) + 0.03 * ab(v), 1]; p.eL = [1, -0.8, 0]; p.eR = [-1, -0.8, 0];
  p.fL = [0.085, 0.16 + st(u + 0.5), 0.265 + ab(u + 0.5), -1.25, 0.12]; p.fR = [-0.085, 0.16 + st(u), 0.265 + ab(u), -1.25, -0.12]; p.kL = [0.5, 1, 0.3]; p.kR = [-0.5, 1, 0.3]; p.cape = [0.05, 0, 0.05]; p.skirt = 0.95;
}, { n: 20 });
// Wurfhaken: zweimal ueber dem Kopf kreisen lassen, dann hinauf damit. Loslassen bei 0,62
once('haken', 0.95, 0.62, (p, u) => {
  const w = K(u, 0, 0, 0.12, 1, 0.50, 1, [0.62, 'i'], -1, 0.78, -1, 1, 0), a = u * 2.1 * PI * 2, k = K(u, 0, 0, 0.10, 1, 0.50, 1, 0.58, 0, 1, 0); feet(p, 0.085, 0.10, -0.10, -0.09, 0.1, -0.5); p.pel = [0, -0.03, 0.02 - 0.05 * w]; p.pelR = [0.04 - 0.05 * w, -0.35 * w, 0]; p.tor = [0.02 - 0.20 * w, -0.40 * w, 0.05 * w]; p.head = [-0.38, 0.6 * w, 0];
  p.hR = K(u, 0, [-0.15, 0.62, 0.12], 0.12, [-0.16, 0.95, 0.02], 0.50, [-0.17, 0.93, -0.08], [0.62, 'i'], [-0.10, 0.98, 0.14], 0.78, [-0.02, 0.80, 0.24], 1, [-0.06, 0.70, 0.18]); p.hR = [p.hR[0] + 0.05 * k * cos(a), p.hR[1] + 0.012 * k * sin(a), p.hR[2] + 0.05 * k * sin(a)]; p.eR = [-1, -0.3, 0.1]; p.hL = K(u, 0, [0.12, 0.56, 0.15], 0.5, [0.14, 0.66, 0.20], 1, [0.05, 0.62, 0.19]); p.eL = [0.9, -0.7, -0.2];
}, { n: 24 });
// Leiter hochstemmen: beide Arme ueber dem Kopf, kleine Schritte zur Mauer hin
gait('stemm', 0.72, (p, u) => { walk(p, u, { s: 0.15, st: 0.66, lift: 0.03, lean: 0.10, bob: 0.010, low: 0.045, tw: 0.05, hip: 0.08 }); p.head[0] = -0.42; p.hL = [0.135, 0.955 + 0.008 * S(u * 2), 0.115, 1]; p.hR = [-0.135, 0.955 - 0.008 * S(u * 2), 0.115, 1]; p.eL = [1, -0.2, 0.3]; p.eR = [-1, -0.2, 0.3]; });
// Sturz: die Phase folgt dem Drehfortschritt r 0..1 (nicht der Zeit), sturzPhase(r) liefert sie, am Ende liegt die Figur genau wie in deadA oder deadB. Ausgangslage aufrecht, Blick zur Mauer, gefallen wird nach hinten.
// R drei viertel Drehung aufs Gesicht, Q drei viertel mit Schraube auf den Ruecken, L eine viertel auf den Ruecken, W eine viertel mit Schraube aufs Gesicht (Q und W: Endlage um 180 Grad gewendet)
export const STURZ = { sturzR: { b: 1, w: 0, a: 1.46 - 2 * PI }, sturzQ: { b: 0, w: 1, a: 1.5 - 2 * PI }, sturzL: { b: 0, w: 0, a: -1.5 }, sturzW: { b: 1, w: 1, a: -1.46 } };
// Endlage im alten Mass wie der ganze Sturz, altmass.js zieht beides gemeinsam auf den neuen Koerper
function fallFront(p, u) { // auf die Knie, dann nach vorn aufs Gesicht
  const n = sm(u / 0.38), k = K(u, 0, 0, 0.42, 0.10, [0.82, 'i'], 1, 0.88, 0.97, 1, 1); p.lie = k > 0.5 ? 1 : 0; p.pel = [0, -0.02 - 0.175 * n - 0.185 * k, 0.02 - 0.02 * n + 0.10 * k]; p.pelR = [0.10 * n + 1.36 * k, -0.10 * k, 0]; p.tor = [0.30 * n - 0.27 * k, 0.06, 0.06 * k]; p.head = [0.30 * n - 0.42 * k, 0.55 * k, 0];
  p.fL = [0.075, 0.052 - 0.007 * n, 0.02 - 0.19 * n - 0.09 * k, 1.45 * n, 0.1 + 0.3 * k]; p.fR = [-0.075, 0.052 - 0.007 * n, -0.02 - 0.16 * n - 0.09 * k, 1.45 * n, -0.1 - 0.4 * k]; p.kL = [0.15, -0.35 * n, 1]; p.kR = [-0.15, -0.35 * n, 1];
  p.hL = K(u, 0, [0.12, 0.56, 0.13], 0.35, [0.03, 0.57, 0.14], 0.65, [0.16, 0.70, 0.25], 1, [0.24, 0.86, 0.06]); p.hR = K(u, 0, [-0.12, 0.56, 0.13], 0.35, [-0.03, 0.56, 0.145], 0.65, [-0.15, 0.62, 0.22], 1, [-0.235, 0.56, 0.06]); p.eL = [1, 0, 0]; p.eR = [-1, 0.2, 0.0];
}
const ENDLAGE = [p => { fallBack(p, 1); drop(p, 1); for (const v of [p.pel, p.fL, p.fR]) v[2] -= 0.067; }, p => { fallFront(p, 1); drop(p, 1, 0.15); }];
export const sturzPhase = r => r ** 0.625; // mehr Einzelbilder fuers Taumeln am Anfang
export const sturzBecken = (k, r) => { const q = sm(r), s = STURZ[k]; return [-0.375 * q - (s.b ? 0.005 * q : 0), (s.b ? 0.10 : -0.137) * (s.w ? -1 : 1) * q]; }; // Weg des Beckens in der Figur: Hoehe, Tiefe
for (const k in STURZ) {
  const { b, w, a } = STURZ[k], D = pose(), g = w ? -1 : 1; ENDLAGE[b](D); const Rp = eul(D.pelR), Ri = inv(Rp), th = D.pelR[0], inP = v => { const q = app(Ri, [v[0] - D.pel[0], v[1] - 0.46 - D.pel[1], v[2] - D.pel[2]]); return [q[0], q[1] + 0.46, q[2]]; }, fuss = f => [...inP(f), f[3] - th, f[4] * 0.5, 1], F = [fuss(D.fL), fuss(D.fR)], N = [app(Ri, D.kL), app(Ri, D.kR)]; // Fuesse der Endlage im Beckenraum
  const m3 = (x, y, t) => x.map((v, i) => v + ((y[i] ?? v) - v) * t), frei = (q, t) => ({ at: [q.at[0] * g, q.at[1], q.at[2] * g, 1], r: [q.r[0], q.r[1] + (w ? PI : 0) * t, q.r[2], q.r[3] || 0] });
  once(k, 1, 0, (p, v) => {
    const u = v ** 1.6, e = sm((u - 0.80) / 0.20), h = sm(v / 0.22), q = sm(u), f = u * 1.7 + (b ? 0.2 : 0), arm = (x, v) => { const t = -1.35 + (2.55 + 0.75 * S(v)) * h; return [x * (0.13 + 0.25 * cos(t)), 0.68 + 0.25 * sin(t), 0.10 * (1 - h) + 0.13 * h * C(v * 1.3)]; }; p.lie = 1; p.arm = 1; // Arme rudern oberhalb der Schulter
    p.pel = [D.pel[0] * g * q, D.pel[1] * q, D.pel[2] * g * q]; p.pelR = [a * u, D.pelR[1] * u, 0, w ? PI * sm((u - 0.22) / 0.62) : 0]; p.tor = m3([-0.34 * h * (1 - sm((u - 0.2) / 0.4)) + 0.30 * sm((u - 0.3) / 0.4), 0.18 * S(f), 0.12 * S(f + 0.2)], D.tor, e); p.head = m3([-0.45 * h + 0.75 * sm((u - 0.3) / 0.4), 0.2 * S(f), 0], D.head, e);
    p.hL = m3(arm(1, 0.1 + f), D.hL, e); p.hR = m3(arm(-1, 0.45 + f * 0.9), D.hR, e); p.eL = m3([1, -0.5, -0.5], D.eL, e); p.eR = m3([-1, -0.5, -0.5], D.eR, e);
    const L = h * (0.5 + 0.5 * S(f * 0.9 + 0.1)), R = h * (0.5 + 0.5 * S(f * 0.9 + 0.6)); p.fL = m3([0.085 + 0.04 * L, 0.052 + 0.17 * L, 0.02 + 0.17 * L - 0.05 * h, 0.5 * h, 0.2, 1], F[0], e); p.fR = m3([-0.085 - 0.04 * R, 0.052 + 0.17 * R, -0.02 + 0.17 * R - 0.05 * h, 0.5 * h, -0.2, 1], F[1], e); p.kL = m3([0.35, 0.2, 1], N[0], e); p.kR = m3([-0.35, 0.2, 1], N[1], e);
    const t = sm((u - 0.04) / 0.8), T = frei(D.tr, 1), Q = frei(D.tl, 1), seit = 0.10 * sin(PI * t); p.tr = { at: [-0.17 + (T.at[0] + 0.17) * t - seit * g, 0.56 + (T.at[1] - 0.56) * t, 0.12 + (T.at[2] - 0.12) * t, 1], r: m3([0.5, 0, 0, 0], T.r, t), m: 1, gR: null }; p.tl = { at: [0.12 + (Q.at[0] - 0.12) * t - seit * g, 0.56 + (Q.at[1] - 0.56) * t, 0.15 + (Q.at[2] - 0.15) * t, 1], r: m3([0, 0, 0, 0], Q.r, t), m: 1 }; p.x1 = { of: 'L', p: [0, 0, -0.062] };
    p.cape = [0.35 * h, 0.1 * S(f), 0.3 * h * (1 - e)]; p.skirt = 1; p.robe = 1;
  }, { n: 24 });
}

// ---------- Waffenstile: Haltung der Waffe beim Stehen, Gehen, Traben, Laufen ----------
// Endung: Sh Hiebwaffe+Schild, Ow eine Hiebwaffe, Sp Spiess/Hellebarde/Hirtenstab, Sf dasselbe ohne Schild, Pk Langspiess, Th zweihaendig, Bw Bogen, Xb Armbrust, Bn Banner, Ld Leiter, Fb Brandtopf+Fackel, Sd Last auf der Schulter
const free = (p, u, m) => { if (m === 'idle') p.aL = [0.04, 0.14, 0.2, 0.32]; };
const STYLES = {
  Sh: (p, u, m) => { p.hL = [0.150, 0.545 + 0.006 * C(u * 2), 0.125]; p.eL = [1, -0.7, -0.3]; p.tl = { r: [0.02, 0.62, 0] }; if (m === 'idle') { p.hR = [-0.185, 0.46, 0.075]; p.tr = { r: [2.35, -0.15, 0], gR: 0 }; } else if (m === 'run') { p.hR = [-0.185, 0.60, 0.05 + 0.05 * C(u)]; p.tr = { r: [0.25, 0, 0.15], gR: 0 }; } else { p.hR = [-0.155, 0.585, 0.115]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.62, 0, 0.10], gR: 0 }; } },
  Ow: (p, u, m) => { if (m === 'idle') { p.aL = [-0.05, 0.60, 1.1, 1.45]; p.hR = [-0.185, 0.47, 0.085]; p.tr = { r: [2.3, -0.15, 0], gR: 0 }; } else if (m === 'run') { p.hR = [-0.19, 0.62, 0.06 + 0.06 * C(u)]; p.tr = { r: [0.15, 0, 0.2], gR: 0 }; } else { p.hR = [-0.155, 0.585, 0.115]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.62, 0, 0.10], gR: 0 }; } },
  Sp: (p, u, m) => { const i = m === 'idle'; p.hR = i ? [-0.215, 0.615, 0.105, 1] : m === 'run' ? [-0.18, 0.57, 0.03 + 0.05 * C(u)] : [-0.190, 0.625 + 0.008 * C(u * 2), 0.105 + 0.02 * C(u)]; p.eR = [-0.8, -1, -0.3]; p.tr = { r: i ? [0.02, 0, 0.03] : m === 'run' ? [1.18, -0.05, 0] : [0.13 + 0.03 * C(u), 0, 0.02], m: 1, gR: 0 }; if (i) free(p, u, m); p.hL = m === 'run' ? null : [0.155, 0.535, 0.11 + (i ? 0 : 0.02 * C(u))]; p.eL = [1, -0.7, -0.3]; p.tl = { r: [0.02, 0.66, 0] }; },
  Sf: (p, u, m) => { STYLES.Sp(p, u, m); p.hL = p.tl = null; }, // ohne Schild schwingt der linke Arm frei mit
  Pk: (p, u, m) => { if (m === 'idle') { p.hR = [-0.205, 0.64, 0.115, 1]; p.hL = [-0.10, 0.72, 0.165]; p.eR = [-0.8, -1, -0.3]; p.tr = { r: [0, 0, 0.02], m: 1, gR: 0 }; p.hL = null; free(p, u, m); } else if (m === 'run') { p.tr = { at: [-0.10, 0.60, 0.10], r: [1.05, 0.02, 0], gR: -0.18, gL: 0.12 }; } else { p.hR = [-0.140, 0.605, 0.135]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.92 + 0.02 * C(u * 2), 0.05, 0.05], gR: 0 }; } },
  Th: (p, u, m) => { if (m === 'idle') { p.tr = { at: [-0.01, 0.535, 0.175], r: [0.12, 0, -0.95 + 0.02 * S(u)], gR: -0.115, gL: 0.115 }; } else if (m === 'run') { p.tr = { at: [-0.01, 0.56, 0.18], r: [0.2, 0, -0.75 + 0.06 * S(u)], gR: -0.12, gL: 0.12 }; } else { p.hR = [-0.150, 0.600, 0.120]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.70, 0, 0.12], gR: 0 }; } },
  Bw: (p, u, m) => { const i = m === 'idle'; p.hL = i ? [0.190, 0.475, 0.055] : [0.185, 0.50, 0.065 - 0.05 * C(u)]; p.eL = [0.8, -0.4, -0.8]; p.tl = { r: i ? [0.30, 0.25, -0.10] : [0.85, 0.15, -0.05], gR: 0 }; p.x1 = { of: 'L', p: [0, 0.03, -0.075] }; if (i) p.aR = [-0.02, 0.16, 0.3, 0.42]; },
  Xb: (p, u, m) => { if (m === 'idle') { p.tr = { at: [-0.03, 0.525, 0.170], r: [0.42, 0, -0.85], gR: -0.02, gL: 0.14 }; } else if (m === 'run') { p.tr = { at: [-0.03, 0.55, 0.165], r: [0.6, 0, -0.7 + 0.05 * S(u)], gR: -0.02, gL: 0.14 }; } else { p.hR = [-0.150, 0.585, 0.125]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.66, 0, 0.10], gR: 0 }; } p.x1 = { of: 'R', p: [0, 0.155, 0] }; },
  Bn: (p, u, m) => { const w = m === 'idle' ? 0.03 * S(u) : 0.02 * C(u * 2); p.tr = { at: [-0.045, 0.60, 0.155], r: [m === 'run' ? 0.28 : 0.06 + w, 0, w * 0.6], m: 0, gR: -0.03, gL: 0.115 }; p.tor[1] *= 0.4; },
  Ld: (p, u, m) => { p.x2 = { b: B.TOR, p: [-0.145, 0.868, -0.085], r: [PI / 2 - 0.04, 0, 0] }; p.hR = [-0.145, 0.835, 0.165]; p.eR = [-0.7, -0.4, 0.4]; p.tor[2] -= 0.04; p.tor[1] *= 0.4; p.head[2] = -0.08; p.head[1] += 0.06; },
  Fb: (p, u, m) => { p.hR = [-0.165, 0.555, 0.115 + (m === 'idle' ? 0 : 0.03 * C(u))]; p.eR = [-0.9, -0.8, -0.3]; p.tr = { r: [0, 0, 0], gR: 0 }; p.hL = [0.190, 0.62, 0.130 - (m === 'idle' ? 0 : 0.03 * C(u))]; p.eL = [0.9, -0.8, -0.3]; p.x2 = { h: 'L', r: [0.25, 0, -0.15], m: 1 }; },
  Sd: (p, u, m) => { p.hR = [-0.150, 0.600, 0.125]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.70, 0, 0.12], gR: 0 }; if (m === 'idle') free(p, u, m); },
};
// Beine und Rumpf aus gang() und steh(), Haende und Geraet aus dem Stil. Fahne und Leiter halten den Rumpf ruhig, die Waffe federt bei jedem Tritt etwas nach
const RUHIG = { Bn: 0.4, Ld: 0.4 }, GANGARTEN = { walk: ['walk', 'walk'], heavy: ['schwer', 'walk'], marsch: ['marsch', 'walk'], jog: ['trab', 'jog'], run: ['renn', 'run'] };
const marches = new Set(['heavySh', 'heavyPk', 'jogSh', 'jogSp', 'jogSf', 'jogTh']);
for (const s in STYLES) {
  const f = STYLES[s], hand = (p, u, m) => { if (RUHIG[s]) { p.tor[1] *= RUHIG[s]; p.bru[1] = 0; p.head[1] *= RUHIG[s]; } leih(p, q => f(q, u, m)); if (m !== 'idle') { const y = -0.005 * C(2 * (u - 0.16)); for (const k of ['hL', 'hR']) if (p[k] && !p[k][3]) p[k][1] += y; if (p.tr?.at && !p.tr.at[3]) p.tr.at[1] += y; } };
  loop('idle' + s, 8, (p, u) => { ruhe(p, u); hand(p, u * 3, 'idle'); }, { ...N, ...A });
  for (const g in GANGARTEN) {
    const [art, m] = GANGARTEN[g], id = g + s;
    schritt(id, art, (p, u) => hand(p, u, m), marches.has(id) ? { arm: ARMED_MARCH } : A);
  }
}

// Keep the same weight transfer and gaze. Each soldier has a preferred shield height
// and wrist angle throughout the wait, with no change to the ready or attack clips.
for (const style of ['Sh', 'Sp']) {
  const idle = CLIPS['idle' + style];
  idle.waiting = [];
  for (const [name, lift, turn, blade, lean] of [
    ['Rest', 0, 0, 0, 0.02],
    ['Close', -0.014, 0.07, 0.10, -0.035],
    ['Raised', 0.036, -0.13, -0.13, 0.074],
    ['Loose', 0.018, -0.05, -0.055, 0.045],
  ]) {
    const id = idle.id + name;
    idle.waiting.push(id);
    loop(id, idle.dur, (p, u) => {
      idle.f(p, u);
      p.hL[1] += lift;
      p.hL[2] += 0.4 * lift;
      p.tl.r[1] += turn;
      p.tl.r[2] -= 0.4 * turn;
      if (style === 'Sh') {
        p.tr.r[0] += blade;
        p.hR[1] -= 0.10 * blade;
      } else {
        // The shaft extends 0.60 below the grip. Plant its heel in model space.
        p.tr.r[0] = lean;
        const axis = app(eul(p.tr.r), [0, 0.60, 0]);
        p.hR = [-0.175 + axis[0], axis[1], 0.092 + axis[2], 1];
      }
    }, { ...N, ...A });
  }
}

// ---------- Zweihaendiger Kampf und Langspiess (neues Mass) ----------
// at = Schaftpunkt, gR und gL = Griffstellen darauf
const hutTh = (p, u) => { const b = S(u); Object.assign(p, F1(0.072, 0.090, 0.12, -0.084, -0.090, -0.58)); p.pel = [-0.004, -0.046 + 0.002 * b, -0.010]; p.pelR = [0.05, -0.22, 0]; p.tor = [0.10 + 0.006 * b, -0.04, 0]; p.bru = [0.04 - 0.014 * b, 0, 0]; p.head = [-0.08, 0.26, 0]; p.tr = { at: [0.010, 0.640 + 0.004 * b, 0.215], r: [0.34, 0.06, -0.46], gR: 0.05, gL: -0.13 }; p.eR = [-1, -0.6, -0.2]; p.eL = [1, -0.6, -0.2]; p.cape = [0.14, 0, 0.06]; };
hieb('slashTh', 1.05, 0.40, hutTh, [
  [0.22, 'h', { pel: [-0.026, -0.036, -0.044], pelR: [0.00, -0.62, 0.03], tor: [-0.02, -0.42, -0.06], bru: [-0.05, -0.14, -0.05], head: [0.02, 1.06, 0.04], tr: { at: [-0.110, 0.820, 0.050], r: [-0.62, 0, 0.76], gR: 0.10 }, eR: [-1, 0, -0.2], eL: [0.6, -0.8, 0.2], cape: [0.10, 0.08, 0.06] }],
  [0.29, 'h', { pel: [-0.026, -0.040, -0.046], pelR: [0.00, -0.64, 0.03], tor: [-0.03, -0.45, -0.06], bru: [-0.06, -0.16, -0.05], head: [0.01, 1.10, 0.04], tr: { at: [-0.115, 0.835, 0.040], r: [-0.78, 0, 0.82], gR: 0.12 }, eR: [-1, 0, -0.2], eL: [0.6, -0.8, 0.2], cape: [0.10, 0.08, 0.06] }],
  [0.40, 'w', { pel: [0.012, -0.072, 0.040], pelR: [0.12, -0.02, 0], tor: [0.18, 0.14, 0.03], bru: [0.08, 0.08, 0.02], head: [-0.22, -0.16, 0], tr: { at: [0.010, 0.655, 0.285], r: [1.36, 0.06, 0], gR: 0.06 }, cape: [0.24, -0.04, 0.12] }],
  [0.52, 'h', { pel: [0.024, -0.076, 0.046], pelR: [0.14, 0.26, 0], tor: [0.24, 0.40, 0.05], bru: [0.10, 0.16, 0.04], head: [-0.26, -0.70, 0], tr: { at: [0.120, 0.590, 0.200], r: [1.88, 1.12, 0], gR: 0.03 }, eL: [1, -0.6, -0.5], cape: [0.18, -0.12, 0.10] }],
  [0.72, '', { pel: [0.006, -0.056, 0.012], pelR: [0.08, -0.02, 0], tor: [0.14, 0.10, 0], bru: [0.05, 0.03, 0], head: [-0.13, 0, 0], tr: { at: [0.050, 0.610, 0.220], r: [1.00, 0.42, -0.24], gR: 0.04 } }],
], { tritte: { fL: [[0.23, 0.365, { z: 0.150 }, 0.024], [0.72, 0.90, { z: 0.090 }, 0.018]], fR: [[0.30, 0.44, { roll: 0.42 }, 0], [0.68, 0.88, { roll: 0 }, 0]] }, nach: (p, u) => { p.tor[1] += 0.035 * nach(u, 0.52, 3.2, 8); } });
hieb('smashTh', 1.2, 0.44, hutTh, [
  [0.27, 'h', { pel: [-0.012, -0.022, -0.036], pelR: [-0.08, -0.26, 0], tor: [-0.16, -0.10, -0.03], bru: [-0.16, -0.05, 0], head: [0.18, 0.36, 0], tr: { at: [-0.030, 0.965, 0.050], r: [-0.70, 0, 0.16], gR: 0.12 }, eR: [-1, 0.2, 0.2], eL: [1, 0, 0.3], cape: [0.10, 0, 0.06] }],
  [0.34, 'h', { pel: [-0.012, -0.018, -0.038], pelR: [-0.09, -0.26, 0], tor: [-0.18, -0.10, -0.03], bru: [-0.18, -0.05, 0], head: [0.20, 0.36, 0], tr: { at: [-0.030, 0.985, 0.030], r: [-0.95, 0, 0.16], gR: 0.13 }, eR: [-1, 0.2, 0.2], eL: [1, 0, 0.3], cape: [0.10, 0, 0.06] }],
  [0.44, 'x', { pel: [0.006, -0.108, 0.054], pelR: [0.26, -0.06, 0], tor: [0.36, 0.02, 0], bru: [0.16, 0, 0], head: [-0.42, 0.02, 0], tr: { at: [0.004, 0.630, 0.285], r: [1.16, 0, 0], gR: 0.03 }, cape: [0.32, 0, 0.16] }],
  [0.52, 'h', { pel: [0.006, -0.118, 0.058], pelR: [0.28, -0.06, 0], tor: [0.40, 0.02, 0], bru: [0.18, 0, 0], head: [-0.36, 0.02, 0], tr: { at: [0.004, 0.640, 0.270], r: [0.98, 0, 0], gR: 0.03 }, cape: [0.18, 0, 0.12] }],
  [0.72, '', { pel: [0, -0.066, 0.012], pelR: [0.13, -0.14, 0], tor: [0.20, 0, 0], bru: [0.08, 0, 0], head: [-0.18, 0.14, 0], tr: { at: [0.006, 0.630, 0.230], r: [0.80, 0.03, -0.20], gR: 0.04 } }],
], { tritte: { fL: [[0.25, 0.395, { z: 0.145 }, 0.030], [0.70, 0.90, { z: 0.090 }, 0.018]], fR: [[0.34, 0.47, { roll: 0.40 }, 0], [0.66, 0.88, { roll: 0 }, 0]] }, nach: (p, u) => { p.tr.r[0] += 0.10 * nach(u, 0.52, 5, 10); p.tor[0] -= 0.03 * nach(u, 0.52, 3, 7); } });
// The axe meets a raised guard before the torso finishes folding.
// Ease the shaft through contact and catch the rebound with both hands.
{
  const swing = CLIPS.smashTh;
  const handle = schluessel(hutTh, [
    [0.27, 'h', { tr: { at: [-0.030, 0.965, 0.050], r: [-0.70, 0, 0.16], gR: 0.12 } }],
    [0.31, 'h', { tr: { at: [-0.030, 0.985, 0.030], r: [-0.95, 0, 0.16], gR: 0.13 } }],
    [0.39, '', { tr: { at: [0.046, 0.860, 0.120], r: [-0.35, 0.08, -0.20], gR: 0.05 } }],
    [5 / 12, 'h', { tr: { at: [0.061, 0.829, 0.121], r: [-0.228, 0.137, -0.255], gR: 0.035 } }],
    [0.455, '', { tr: { at: [0.074, 0.832, 0.138], r: [-0.58, 0.22, -0.43], gR: 0.03 } }],
    [0.51, 'h', { tr: { at: [0.064, 0.837, 0.149], r: [-0.81, 0.10, -0.61], gR: 0.03 } }],
    [0.72, '', { tr: { at: [0.006, 0.630, 0.230], r: [0.80, 0.03, -0.20], gR: 0.04 } }],
  ]);
  once('axeImpact', swing.dur, swing.hit, (p, u) => {
    swing.f(p, u);
    const grip = pose();
    handle(grip, u);
    p.tr = grip.tr;
    p.eR[1] -= K(u, 0.31, 0, 0.39, 0.70, 0.48, 0.35, 0.64, 0);
  }, { n: 49, ...A, neu: 1 });
}
// Stoss mit Spiess, Hellebarde und Langspiess: seitlich gestellt, beide Haende schieben den Schaft gerade durch, die Spitze steht kurz und wird zurueckgerissen
const hutSpiess = (lang, y, neig, gR, gL, z) => (p, u) => { const b = S(u); Object.assign(p, F1(0.070, 0.115, 0.06, -0.082, -0.110, -0.75)); p.pel = [-0.004, -0.056 + 0.002 * b, -0.012]; p.pelR = [0.06, -0.56, 0]; p.tor = [0.12 + 0.005 * b, -0.16, 0]; p.bru = [0.05 - 0.012 * b, 0, 0]; p.head = [-0.10, 0.70, 0]; p.tr = { at: [-0.052, y + 0.003 * b, z, 1], r: [neig, 0.03, 0], m: 1, gR, gL }; p.eR = [-1, -0.25, -0.6]; p.eL = [0.8, -1, 0]; p.cape = [0.14, 0, 0.06]; };
const spiess = (id, dur, h, hut, y, z0, z1, neig, tief) => hieb(id, dur, h, hut, [
  [h * 0.58, 'h', { pel: [-0.018, tief + 0.006, -0.050], pelR: [0.03, -0.72, 0.02], tor: [0.06, -0.26, -0.02], bru: [0, -0.08, 0], head: [-0.06, 0.98, 0], tr: { at: [-0.062, y - 0.006, z0, 1], r: [neig, 0.03, 0] } }],
  [h * 0.74, 'h', { pel: [-0.018, tief + 0.002, -0.054], pelR: [0.03, -0.73, 0.02], tor: [0.05, -0.27, -0.02], bru: [-0.01, -0.09, 0], head: [-0.06, 1.00, 0], tr: { at: [-0.062, y - 0.006, z0 - 0.010, 1], r: [neig, 0.03, 0] } }],
  [h, 'x', { pel: [0.004, tief - 0.026, 0.066], pelR: [0.14, -0.34, 0], tor: [0.16, -0.02, 0], bru: [0.07, 0.06, 0], head: [-0.26, 0.30, 0], tr: { at: [-0.046, y + 0.022, z1, 1], r: [neig + 0.03, 0.02, 0] }, cape: [0.24, 0, 0.12] }],
  [h + 0.07, 'h', { pel: [0.004, tief - 0.032, 0.074], pelR: [0.15, -0.32, 0], tor: [0.18, -0.01, 0], bru: [0.08, 0.06, 0], head: [-0.29, 0.27, 0], tr: { at: [-0.046, y + 0.020, z1 - 0.008, 1], r: [neig + 0.05, 0.02, 0] }, cape: [0.18, 0, 0.10] }],
  [h + 0.26, '', { pel: [-0.006, tief - 0.004, 0.000], pelR: [0.07, -0.58, 0], tor: [0.11, -0.18, 0], bru: [0.03, -0.02, 0], head: [-0.11, 0.76, 0], tr: { at: [-0.054, y, z0 + 0.045, 1], r: [neig, 0.03, 0] } }],
], { tritte: { fL: [[h * 0.56, h * 0.90, { z: 0.190 }, 0.016], [h + 0.20, h + 0.44, { z: 0.115 }, 0.018]], fR: [[h * 0.76, h + 0.02, { roll: 0.46 }, 0], [h + 0.16, h + 0.42, { roll: 0 }, 0]] }, nach: (p, u) => { p.tor[1] -= 0.025 * nach(u, h + 0.07, 3.4, 8); } });
const hutSt = hutSpiess(0, 0.640, PI / 2 - 0.34, -0.10, 0.15, 0.110), hutPk = hutSpiess(1, 0.640, PI / 2 - 0.30, -0.24, 0.06, 0.190);
spiess('stabTh', 1.0, 0.36, hutSt, 0.650, 0.020, 0.235, PI / 2 - 0.08, -0.056); spiess('stabPk', 1.25, 0.36, hutPk, 0.655, 0.090, 0.335, PI / 2 - 0.05, -0.062);
// Abwehr mit dem Schaft: quer ueber dem Kopf; der Langspiess bleibt gesenkt
const quer = (p, u) => { hutTh(p, 0); const b = S(u); p.pel = [0, -0.060 + 0.002 * b, -0.018]; p.tor[0] = 0.05; p.head = [-0.02, 0.22, 0]; p.tr = { at: [-0.020, 0.870 + 0.003 * b, 0.205], r: [0.10, 0, -1.28], gR: -0.13, gL: 0.13 }; p.eR = [-1, -0.4, 0.2]; p.eL = [1, -0.4, 0.2]; };
loop('hutTh', 1.6, (p, u) => { hutTh(p, u); sicher(p); }, { ...N, ...A }); loop('blockTh', 1.1, quer, { ...N, ...A }); loop('blockPk', 1.6, (p, u) => { hutPk(p, u); sicher(p); }, { ...N, ...A });
treffer('flinchTh', hutTh, 0, { a: { tr: { at: [-0.020, 0.690, 0.225], r: [0.05, 0.05, -0.75] } }, b: { tr: { at: [0.010, 0.660, 0.205], r: [0.42, 0, -0.90] } } }); treffer('flinchPk', hutPk, 0, { a: { tr: { at: [-0.052, 0.665, 0.150, 1], r: [PI / 2 - 0.52, 0.10, 0] } }, b: { tr: { at: [-0.052, 0.590, 0.110, 1], r: [PI / 2 - 0.38, 0.04, 0] } } });

// ---------- Beritten: Bildzahl und Takt sind auf das Ross in beasts.js abgestimmt ----------
// (Schrittwege wie FOLGE in pferd.js, durch LANG geteilt. n muss gleich sein: Reiter und Ross zeigen immer dasselbe Einzelbild)
export const RIDE = { idle: { dur: 6, n: 36 }, step: { gait: 0.94 / LANG, n: 24, v: 1.2 }, trot: { gait: 1.60 / LANG, n: 24 }, run: { gait: 2.66 / LANG, n: 24, v: 3.4 }, hit: { dur: 1.05, n: 20 } };
const lance = (p, k, dy = 0) => { p.hR = K(k, 0, [-0.205, 0.555, 0.11], 1, [-0.175, 0.575 + dy, 0.03]); p.eR = K(k, 0, [-0.8, -1, -0.3], 1, [-1, -0.1, -0.8]); p.tr = { r: K(k, 0, [0.10, 0, 0.05], 1, [PI / 2 - 0.05, 0.10, 0]), m: 1, gR: 0 }; };
const kshield = (p, k = 0) => { p.hL = [0.105 - 0.03 * k, 0.560 + 0.08 * k, 0.150 + 0.03 * k]; p.eL = [1, -0.7, -0.2]; p.tl = { r: [0.02, 0.62 - 0.45 * k, 0] }; };
// Only mounted travel loops hold the reins. In combat the horse drops
// them on its withers so the shield arm can move freely.
function holdReins(p, gait, phase) {
  const back = gait === RIDE.idle ? RUECKEN.idle : gait === RIDE.step ? RUECKEN.step : gait === RIDE.trot ? RUECKEN.trot : RUECKEN.run;
  const q = back(phase), root = horseJoints[horseBones.BOD];
  const offset = app(eul(q.rot), FAUST.map((v, i) => v - root[i]));
  const target = [root[0] + q.x + offset[0], root[1] + q.y + offset[1], root[2] + q.z + offset[2]];
  // Invert the legacy hand conversion while baking the pose.
  p.hL = [...target, 1];
  for (let k = 0; k < 4; k++) {
    const hand = zieh({ ...p }, MASS).hL;
    for (let i = 0; i < 3; i++) p.hL[i] += (target[i] - hand[i]) * (k ? 0.65 : 1);
  }
  // Strap the shield to the outside of the bent forearm, leaving the fist free.
  p.tl = { at: [p.hL[0] + 0.115, p.hL[1] + 0.015, p.hL[2] - 0.060, 1], r: [-0.20, 1.20, 0.04], m: 1 };
}
const kloop = (id, r, f) => {
  const ride = (p, u, style) => { f(p, u); style?.(p, u); holdReins(p, r, u); };
  if (r.gait) gait(id, r.gait, ride, { n: r.n, v: r.v, ...A });
  else loop(id, r.dur, ride, { n: r.n, ...A });
};
kloop('idleKn', RIDE.idle, (p, u) => { const b = S(u); sitz(p, RUECKEN.idle(u)); p.tor = [0.02 + 0.012 * b, 0.03 * S(u), 0]; lot(p); p.head = [0.02, 0.35 * K(u, 0, 0, 0.25, 1, 0.45, 1, 0.6, -0.6, 0.85, -0.6, 1, 0), 0]; lance(p, 0); kshield(p); p.cape = [0.14, 0, 0.05]; });
kloop('walkKn', RIDE.trot, (p, u) => { sitz(p, RUECKEN.trot(u), HUB.trab); p.tor = [0.06 - 0.03 * S(u * 2 - 0.25), 0.03 * S(u), 0]; lot(p); p.head = [-0.03 + 0.02 * S(u * 2 - 0.35), 0, 0]; lance(p, 0); kshield(p); p.cape = [0.18 + 0.03 * S(u * 2), 0, 0.06]; });
kloop('stepKn', RIDE.step, (p, u) => { sitz(p, RUECKEN.step(u)); p.tor = [0.02 - 0.025 * S(u * 2 + 0.1), 0.05 * S(u), 0]; lot(p); p.head = [0.01, -0.03 * S(u), 0]; lance(p, 0); kshield(p); p.cape = [0.15 + 0.02 * S(u * 2), 0, 0.05]; }); // Schritt: Die Huefte geht mit, der Oberkoerper wiegt
// Let the knees absorb part of the drop. Fold at the hip as the saddle
// rises, with the neck countering the extra pitch to keep the gaze steady.
function canterSeat(p, u, lean, twist, head) {
  const back = RUECKEN.run(u), fold = back.y + 0.030;
  sitz(p, back, 0.74);
  p.tor = [lean + 0.05 * C(u) + fold, twist, 0];
  lot(p);
  p.head = [head + 0.05 * S(u) - fold, 0, 0];
}
kloop('rideKn', RIDE.run, (p, u) => { canterSeat(p, u, 0.12, 0.02 * S(u), -0.04); lance(p, 0); kshield(p, 0.2); p.cape = [0.50 + 0.10 * C(u), 0.03 * S(u), 0.25 + 0.12 * C(u + 0.2)]; });
kloop('runKn', RIDE.run, (p, u) => { canterSeat(p, u, 0.30, -0.06, -0.20); p.head[1] = 0.08; lance(p, 1, 0.01 * S(u)); kshield(p, 0.7); p.cape = [0.85 + 0.12 * C(u), 0.03 * S(u), 0.35 + 0.15 * C(u + 0.2)]; });
const kHit = (id, hit, f) => once(id, RIDE.hit.dur, hit, (p, u) => { sitz(p, RUECKEN.hieb(u)); delete p.lot; p.cape = [0.25, 0, 0.1]; kshield(p, 0.5); f(p, u); }, { n: RIDE.hit.n, ...A });
kHit('stabKn', 0.38, (p, u) => { const w = K(u, 0, 0, 0.22, 1, 0.28, 1, [0.40, 'i'], -1, 0.54, -0.9, 1, 0); p.tor = [0.14 - 0.14 * w, -0.05 - 0.25 * w, 0]; p.head = [0.05, 0.05 + 0.22 * w, 0]; p.hR = K(w, -1, [-0.13, 0.60, 0.24], 1, [-0.185, 0.61, -0.05]); p.eR = [-1, -0.1, -0.7]; p.tr = { r: [PI / 2 + 0.12, 0.05, 0], m: 1, gR: 0 }; });
kHit('slashKn', 0.40, (p, u) => { // Hieb nach rechts unten, ueber die Pferdeschulter
  const w = K(u, 0, 0.2, 0.24, 1, 0.30, 1, [0.43, 'i'], -1, 0.58, -1, 1, 0.2); p.tor = [0.16 - 0.18 * w, -0.24 - 0.12 * w, 0.22 - 0.20 * w]; p.head = [0.10, 0.25 + 0.2 * w, 0]; p.hR = K(u, 0, [-0.18, 0.66, 0.12], 0.24, [-0.17, 0.90, -0.05], 0.30, [-0.17, 0.905, -0.06], 0.37, [-0.22, 0.80, 0.17], [0.43, 'l'], [-0.235, 0.50, 0.18], 0.58, [-0.22, 0.46, 0.05], 1, [-0.18, 0.66, 0.12]); p.eR = [-1, -0.4, -0.1]; p.tr = { r: K(u, 0, [0.3, 0, 0.15], 0.24, [-0.9, 0, 0.2], 0.30, [-1.0, 0, 0.2], 0.37, [0.8, -0.3, 0], [0.43, 'l'], [2.0, -0.35, 0], 0.58, [2.7, -0.3, 0], 0.8, [1.2, -0.2, 0], 1, [0.3, 0, 0.15]), gR: 0 }; });
once('fallKn', 1.15, 0.7, (p, u) => { // aus dem Sattel nach rechts hinten, ueber den Ruecken des stuerzenden Pferdes hinaus
  const k = sm(u * 1.05), a = sin(PI * min(1, u * 1.15)); fallBack(p, min(1, 0.25 + 0.75 * u)); const q = 1 - k; p.pel[1] += (SEAT - 0.44) * (1 - sm((u - 0.15) / 0.6)) + 0.06 * a; p.pel[0] -= 0.64 * k; p.pel[2] -= 0.12 * k; p.fL[1] += (SEAT - 0.44) * (1 - sm((u - 0.2) / 0.6)); p.fR[1] += (SEAT - 0.44) * (1 - sm((u - 0.2) / 0.6)); p.fL[0] += 0.09 * q - 0.64 * k; p.fR[0] -= 0.64 * k + 0.09 * q; p.fL[2] -= 0.12 * k; p.fR[2] -= 0.12 * k; p.lie = 1; drop(p, u); p.tr.at[0] -= 0.10 * k; p.tl.at[0] -= 0.62 * k;
}, { n: RIDE.hit.n });
once('deadKn', 1, 0, p => { CLIPS.fallKn.f(p, 1); }, { n: 2 });

// ---------- Fuhrmann auf dem Karren: sitzt vorn auf dem Bock, Bildzahl wie die Ochsenbewegungen ----------
export const BENCH = [0, 0.44, -0.62]; // Bock des Ochsenkarrens, vom Ochsen aus
const driver = (p, u, k) => { p.pel = [0, BENCH[1] + 0.045 - 0.46 + 0.004 * k * S(u * 4), BENCH[2]]; p.pelR = [0, 0, 0.012 * k * S(u * 2)]; p.fL = [0.075, BENCH[1] - 0.165, BENCH[2] + 0.215, 0, 0.12]; p.fR = [-0.075, BENCH[1] - 0.165, BENCH[2] + 0.215, 0, -0.12]; p.kL = [0.18, 0.8, 1]; p.kR = [-0.18, 0.8, 1]; p.skirt = 0.96; p.robe = 0.75; p.tor = [0.16 + 0.02 * S(u * 2), 0.03 * S(u), 0]; p.head = [-0.06, 0.25 * S(u) * (k ? 0.5 : 1), 0]; p.hL = [0.055, 0.565, 0.185]; p.hR = [-0.055, 0.565, 0.185]; };
loop('idleCt', 5, (p, u) => driver(p, u, 0), { n: 26 }); gait('walkCt', 1, (p, u) => driver(p, u, 1), { n: 24 });

darbietungen(once, loop, hutSh); stuerze(once, { hinfallen, vornueber, gleiten, steht: stehtA });
gefecht(CLIPS, gang);
import { bohlwerker } from './arbeit-bohlwerk.js'; bohlwerker(once, loop, gait, gang); // Bresche flicken: heben, am Seil ziehen, aufrichten
