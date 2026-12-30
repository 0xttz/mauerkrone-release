// Kampfstile zu Pferd und mit kurzer Klinge: Ritter (Lanzenstoss, Reiterschwert) und Mauersteiger (Nachtschatten, Klingentanz).
// Muster und Messlatte: stile-schild.js. FECHT[figur] = Hut, Abwehr, Treffer und Gruss ohne Schule, STILE[figur] = [erste, zweite Schule] wie in js/data/drill.js.
import { hut, folge, stand, misch, S, C, PI } from './stil-kit.js';
import { CLIPS, RIDE, SEAT, walk, run } from './clips.js';
import { K, eul, app, add, sub, sc, dot, norm, ik2 } from './rig.js';
import { ROSS } from './fauna.js';

const sin = Math.sin, max = Math.max, min = Math.min;

// ==================== RITTER ====================
// Reiter und Ross sind zwei Gruppen mit demselben Einzelbild: jede Kampfbewegung hat genau RIDE.hit.n Bilder. ROSS (fauna.js) sagt, wo der Ruecken gerade ist.
// p.pel ist hier der Abstand vom Sattel, die Fuesse bleiben in den Buegeln: der Reiter kann sich aufstellen und hineinlegen, ohne sie zu verlieren.
const RUMPF = [0, 0.560 * 1.12, 0], SITZ = [0, SEAT + 0.03, -0.03], N = RIDE.hit.n;
function sattel(p, q, k = 0.55) {
  const R = eul(q.rot), o = add(RUMPF, [q.x, q.y, q.z]), am = v => add(o, app(R, sub(v, RUMPF))), s = am(SITZ), [rx, ry, rz] = q.rot; p.pel = [s[0] + p.pel[0], s[1] - 0.46 + p.pel[1], s[2] + p.pel[2]]; p.pelR = [p.pelR[0] + rx * k, p.pelR[1] + ry, p.pelR[2] + rz * k];
  for (const [f, k1, e] of [['fL', 'kL', 1], ['fR', 'kR', -1]]) { const b = am([e * 0.158, 0.540, 0.100]); p[f] = [b[0], b[1], b[2], rx - 0.12, ry + e * 0.25]; p[k1] = [e * 1.1, 0.35, 1]; } p.skirt = 0.8; p.robe = 0.9;
}
// Reiterschwert statt Lanze: das Werkzeug haengt an X3 und folgt dem Griff, tr.on = 0 blendet die Lanze aus
const schwert = p => { p.tr.on = 0; p.x3 = { of: 'R' }; };
const rHut = (id, dur, G, nach) => hut(id, dur, (p, u) => { G(p, u); sattel(p, ROSS.guard(u)); nach?.(p); }, { n: N });
const rFolge = (id, dur, hit, G, tier, keys, o = {}) => { folge(id, dur, hit, G, keys, { ...o, n: N, nach: (p, u) => { o.vor?.(p, u); sattel(p, ROSS[tier](u), o.k); o.danach?.(p); } }); CLIPS[id].ross = tier; return id; }; // ross: Zu welcher Bewegung des Pferdes er sitzt. Die zeigt das Streitross dann auch, gleich unter welchem Namen die Rechnung den Hieb ruft (figures.js)
// Reiten und Stehen: Bildzahl und Takt aus RIDE, Rumpf und Beine aus clips.js, nur die Waffenhaltung wechselt
const rLauf = (id, r, von, f) => { CLIPS[id] = { id, dur: r.gait ? r.gait / 1.6 : r.dur, ...(r.gait ? { gait: r.gait, v: r.v } : null), loop: true, n: r.n, arm: 1, f: (p, u) => CLIPS[von].f(p, u, f) }; return id; };

// ---------- Ritter ohne Schule: Lanze halb gesenkt, Schild vor der Brust ----------
const lanzenhut = (p, u) => {
  const b = S(u); p.pel = [0, 0, 0]; p.pelR = [0.02, -0.06, 0]; p.tor = [0.05 + 0.012 * b, -0.08, 0]; p.head = [0.02, 0.14 + 0.03 * b, 0];
  p.hR = [-0.195, 0.600, 0.095]; p.eR = [-0.9, -0.8, -0.5]; p.tr = { r: [0.50 + 0.015 * b, -0.05, 0.04], m: 1, gR: -0.13 }; p.hL = [0.085, 0.600 + 0.003 * b, 0.170]; p.eL = [1, -0.7, -0.15]; p.tl = { r: [0.02, 0.36, 0] };
};
rHut('gRitter', 2.6, lanzenhut);
// Abwehr: der Schild faehrt dem Hieb entgegen, die Lanze steigt aus dem Weg
rFolge('pRitter', 0.55, 0.26, lanzenhut, 'parry', [
  [0.22, 'o', { hL: [0.045, 0.790, 0.215], tl: { r: [-0.16, 0.16, 0.04] }, pel: [0, 0.012, 0.012], tor: [0.02, -0.22, 0], head: [0.10, 0.24, 0], hR: [-0.255, 0.650, 0.040], tr: { r: [0.16, -0.05, 0.02] } }],
  [0.42, 'o', { hL: [0.060, 0.740, 0.165], tl: { r: [-0.28, 0.22, 0.10] }, pel: [0, -0.006, -0.030], tor: [-0.04, -0.20, 0.06], head: [0.16, 0.26, 0.05], hR: [-0.262, 0.640, 0.040], tr: { r: [0.12, -0.05, 0.03] } }],
]);
rFolge('fRitter', 0.48, 0.16, lanzenhut, 'flinch', [
  [0.18, 'o', { pel: [0.012, 0, -0.035], pelR: [-0.08, 0.12, 0.06], tor: [-0.20, 0.30, 0.16], head: [-0.22, 0.10, 0.16], hR: [-0.330, 0.690, 0.110], tr: { r: [0.26, 0.10, 0.10] }, hL: [0.175, 0.560, 0.110], tl: { r: [0.12, 0.80, 0.10] } }],
  [0.46, 's', { pel: [0.006, -0.008, -0.010], pelR: [0.06, 0.02, 0.02], tor: [0.16, 0.06, 0.05], head: [0.14, 0.06, 0.05], hR: [-0.255, 0.610, 0.105], tr: { r: [0.62, 0.03, 0.05] }, hL: [0.105, 0.590, 0.150], tl: { r: [0.04, 0.50, 0.04] } }],
]);
// Gruss: Lanze hoch, dann senkt sich der Wimpel, Kopf und Pferd neigen sich mit
rFolge('sRitter', 1.9, 0.46, lanzenhut, 'salute', [
  [0.22, 's', { pel: [0, 0.018, 0], tor: [-0.05, -0.05, 0], head: [-0.06, 0.06, 0], hR: [-0.205, 0.800, 0.110], eR: [-1, -0.6, -0.3], tr: { r: [0.02, 0, 0.02] } }],
  [0.30, 'l', { pel: [0, 0.018, 0], tor: [-0.05, -0.05, 0], head: [-0.06, 0.06, 0], hR: [-0.205, 0.804, 0.110], eR: [-1, -0.6, -0.3], tr: { r: [0.02, 0, 0.02] } }],
  [0.50, 's', { tor: [0.16, -0.12, 0], head: [0.30, 0.12, 0], hR: [-0.225, 0.610, 0.150], tr: { r: [1.62, -0.16, 0] }, hL: [0.065, 0.640, 0.165], tl: { r: [0.05, 0.20, 0] } }],
  [0.68, 'l', { tor: [0.17, -0.12, 0], head: [0.32, 0.12, 0], hR: [-0.225, 0.605, 0.150], tr: { r: [1.66, -0.16, 0] }, hL: [0.065, 0.640, 0.165], tl: { r: [0.05, 0.20, 0] } }],
  [0.90, 's', { tor: [0.03, -0.08, 0], head: [0.0, 0.14, 0], tr: { r: [0.30, -0.05, 0.04] } }],
]);

// ---------- Ritter A: Lanzenstoss. Stuermisch: Lanze unter der Achsel, der ganze Reiter liegt schon darin ----------
const lanzenstoss = (p, u) => {
  const b = S(u), c = C(u); p.pel = [0, 0.012 + 0.004 * c, 0.018]; p.pelR = [0.16, -0.10, 0]; p.tor = [0.22 + 0.014 * b, -0.14, 0.03]; p.head = [-0.26, 0.22, 0];
  p.hR = [-0.180, 0.612, 0.060]; p.eR = [-1, -0.25, -0.8]; p.tr = { r: [1.26 + 0.022 * b, 0.03, 0], m: 1, gR: -0.13 }; p.hL = [0.070, 0.640 + 0.003 * b, 0.180]; p.eL = [1, -0.7, -0.1]; p.tl = { r: [0.0, 0.26, 0] };
};
rHut('gLanzenstoss', 1.7, lanzenstoss);
for (const [Z, G] of [['Lanzenstoss', lanzenstoss], ['Ritter', lanzenhut]]) { // dieselben Angriffe auch ohne Schule, dann aus der halb gesenkten Lanze
  // Stoss: kurz zurueck, dann schiebt das ganze Pferd die Spitze ins Ziel
  const L1 = { pel: [0, 0.030, 0.062], pelR: [0.26, 0.06, 0], tor: [0.34, 0.16, 0.05], head: [-0.46, -0.16, 0], hR: [-0.150, 0.610, 0.180], tr: { r: [1.68, 0.05, 0] }, hL: [0.085, 0.655, 0.150], tl: { r: [0, 0.48, 0] } };
  rFolge('h' + Z, 1.05, 0.39, G, 'hew', [
    [0.22, 's', { pel: [0, 0.004, -0.030], pelR: [0.04, -0.22, 0], tor: [0.02, -0.34, 0], head: [-0.02, 0.50, 0], hR: [-0.190, 0.625, -0.060], tr: { r: [1.46, 0.05, 0] }, hL: [0.055, 0.660, 0.195], tl: { r: [0, 0.14, 0] } }],
    [0.40, 'i', L1],
    [0.52, 'o', { ...L1, pel: [0, 0.024, 0.048], hR: [-0.155, 0.612, 0.135], tr: { r: [1.60, 0.05, 0] }, tor: [0.30, 0.10, 0.04] }],
    [0.70, 's', { ...L1, pel: [0, 0.018, 0.034], hR: [-0.165, 0.612, 0.105], tr: { r: [1.48, 0.04, 0] }, tor: [0.27, 0.0, 0.03], head: [-0.34, 0.06, 0] }],
  ]);
  // Stich von oben: im Buegel aufstehen, Lanze ueber den Helm, schraeg hinunter
  const L2 = { pel: [0, 0.040, 0.050], pelR: [0.24, 0.08, 0], tor: [0.32, 0.20, 0.08], head: [-0.20, -0.18, 0], hR: [-0.150, 0.790, 0.235], eR: [-1, 0.25, 0.1], tr: { r: [2.12, 0.02, 0], gR: -0.06 }, hL: [0.120, 0.600, 0.120], tl: { r: [0.05, 0.70, 0.05] } };
  rFolge('i' + Z, 1.05, 0.39, G, 'hew2', [
    [0.14, 's', { pel: [0, 0.050, 0.0], pelR: [0.05, -0.18, 0], tor: [0.02, -0.28, 0], head: [-0.04, 0.40, 0], hR: [-0.225, 0.790, 0.080], eR: [-1, -0.2, -0.2], tr: { r: [1.40, 0.02, 0], gR: -0.09 }, hL: [0.060, 0.660, 0.190], tl: { r: [0, 0.18, 0] } }],
    [0.27, 's', { pel: [0, 0.085, -0.020], pelR: [-0.02, -0.26, 0], tor: [-0.10, -0.36, -0.03], head: [0.14, 0.56, 0], hR: [-0.195, 0.930, -0.020], eR: [-1, 0.1, 0.1], tr: { r: [1.72, 0.03, 0], gR: -0.06 }, hL: [0.050, 0.680, 0.200], tl: { r: [0, 0.12, 0] } }],
    [0.40, 'i', L2],
    [0.52, 'o', { ...L2, hR: [-0.155, 0.775, 0.215], tr: { r: [2.16, 0.02, 0], gR: -0.06 } }],
    [0.74, 's', { pel: [0, 0.040, 0.020], tor: [0.12, -0.12, 0.02], head: [-0.14, 0.22, 0], hR: [-0.215, 0.760, 0.120], eR: [-1, -0.2, -0.3], tr: { r: [1.50, 0.02, 0], gR: -0.10 } }],
  ]);
  // Meisterstueck „Speerbrecher“: das Ross springt in den Gegner, die Lanze geht durch und noch weiter, danach steigt der Wimpel
  const L3 = { pel: [0, 0.040, 0.075], pelR: [0.34, 0.10, 0], tor: [0.40, 0.22, 0.06], head: [-0.58, -0.22, 0], hR: [-0.140, 0.605, 0.200], tr: { r: [1.66, 0.04, 0] }, hL: [0.110, 0.640, 0.115], tl: { r: [0, 0.80, 0] } };
  rFolge('m' + Z, 1.05, 0.42, G, 'feat', [
    [0.24, 's', { pel: [0, 0.050, 0.010], pelR: [0.30, -0.16, 0], tor: [0.22, -0.34, 0], head: [-0.24, 0.48, 0], hR: [-0.185, 0.620, -0.050], tr: { r: [1.34, 0.05, 0] }, hL: [0.050, 0.665, 0.200], tl: { r: [0, 0.10, 0] } }],
    [0.43, 'i', L3],
    [0.57, 'l', { ...L3, pel: [0, 0.036, 0.085], tr: { r: [1.72, 0.05, 0] }, hR: [-0.138, 0.600, 0.210] }],
    [0.72, 's', { pel: [0, 0.030, 0.030], pelR: [0.08, -0.06, 0], tor: [0.06, -0.10, 0.02], head: [-0.10, 0.12, 0], hR: [-0.215, 0.740, 0.130], eR: [-1, -0.6, -0.4], tr: { r: [0.62, -0.10, 0.06] }, hL: [0.110, 0.620, 0.140], tl: { r: [0, 0.50, 0] } }],
    [0.85, 's', { pel: [0, 0.026, 0.0], pelR: [-0.02, -0.06, 0], tor: [-0.06, -0.08, 0], head: [-0.02, 0.10, 0], hR: [-0.215, 0.820, 0.090], eR: [-1, -0.6, -0.3], tr: { r: [0.10, -0.05, 0.10] } }],
  ], { k: 0.5 });
}
// Das Pferd steigt: Der Reiter wirft sich an den Hals, Lanze und Schild fliegen auseinander, mit dem Aufsetzen sackt er in den Sattel
const STEIGT = (r, h) => [
  [0.14, 'o', { pel: [0, 0.0, -0.015], tor: [-0.06, 0.06, 0], head: [-0.10, 0.10, 0] }],
  [0.34, 's', { pel: [0, 0.030, 0.050], pelR: [0.30, 0.04, 0], tor: [0.40, 0.14, 0.05], head: [-0.16, 0.10, 0], hR: h, eR: [-1, -0.3, -0.3], tr: { r }, hL: [0.150, 0.640, 0.170], tl: { r: [0.05, 0.75, 0.10] } }],
  [0.54, 'l', { pel: [0, 0.030, 0.046], pelR: [0.28, 0.0, 0], tor: [0.38, 0.06, -0.04], head: [-0.16, 0.02, 0], hR: h, eR: [-1, -0.3, -0.3], tr: { r }, hL: [0.155, 0.630, 0.160], tl: { r: [0.05, 0.80, 0.10] } }],
  [0.74, 'i', { pel: [0, -0.010, -0.012], pelR: [0.02, -0.04, 0], tor: [0.24, -0.06, 0], head: [0.20, 0.06, 0] }],
];
rFolge('zRitter', 1.05, 0.30, lanzenhut, 'steigt', STEIGT([0.30, 0.20, 0.30], [-0.300, 0.780, 0.080]), { k: 0.4 }); rFolge('zLanzenstoss', 1.05, 0.30, lanzenstoss, 'steigt', STEIGT([0.62, 0.20, 0.24], [-0.290, 0.760, 0.080]), { k: 0.4 });
rFolge('pLanzenstoss', 0.55, 0.26, lanzenstoss, 'parry', [
  [0.22, 'o', { hL: [0.030, 0.800, 0.220], tl: { r: [-0.20, 0.10, 0.02] }, pel: [0, 0.0, 0.010], tor: [0.20, -0.34, 0.02], head: [-0.06, 0.40, 0], tr: { r: [1.02, -0.02, 0] } }],
  [0.42, 'o', { hL: [0.050, 0.745, 0.165], tl: { r: [-0.30, 0.18, 0.08] }, pel: [0, -0.004, -0.028], pelR: [0.04, -0.12, 0], tor: [0.06, -0.30, 0.06], head: [0.06, 0.40, 0.04], tr: { r: [0.94, -0.03, 0.03] } }],
]);
rFolge('fLanzenstoss', 0.46, 0.16, lanzenstoss, 'flinch', [
  [0.18, 'o', { pel: [0.012, 0, -0.035], pelR: [-0.04, 0.10, 0.06], tor: [-0.14, 0.26, 0.16], head: [-0.20, 0.10, 0.16], hR: [-0.262, 0.660, 0.080], tr: { r: [0.92, 0.14, 0.06] }, hL: [0.165, 0.590, 0.120], tl: { r: [0.10, 0.74, 0.10] } }],
  [0.46, 's', { pel: [0.006, 0.0, 0.0], tor: [0.26, 0.02, 0.06], head: [-0.12, 0.08, 0.05], hR: [-0.225, 0.622, 0.068], tr: { r: [1.36, 0.08, 0.02] } }],
]);
// Stehen in der Burg: Lanze schraeg im Buegelschuh, die Hand hoch am Schaft, als ginge es gleich los
const schraeg = (p, u) => { const b = S(u); p.hR = [-0.215, 0.665 + 0.002 * b, 0.115]; p.eR = [-0.9, -0.9, -0.2]; p.tr = { r: [0.40 + 0.01 * b, -0.10, 0.02], m: 1, gR: -0.10 }; };
rLauf('oLanzenstoss', RIDE.idle, 'idleKn', (p, u) => { schraeg(p, u); p.tor[0] += 0.05; });
rLauf('vLanzenstoss', RIDE.step, 'stepKn', (p, u) => schraeg(p, u * 2)); rLauf('wLanzenstoss', RIDE.trot, 'walkKn', (p, u) => schraeg(p, u * 2)); rLauf('rLanzenstoss', RIDE.run, 'rideKn', (p, u) => schraeg(p, u));
// Lean into the lance above the seat so the stirrups stay fixed.
rLauf('cLanzenstoss', RIDE.run, 'runKn', (p, u) => { const b = S(u); p.tor[0] += 0.18; p.tor[1] = -0.12; p.head[0] -= 0.20; p.head[1] = 0.18; p.hR = [-0.172, 0.612, 0.075]; p.eR = [-1, -0.25, -0.8]; p.tr = { r: [1.52 + 0.03 * b, 0.04, 0], m: 1, gR: -0.13 }; });

// ---------- Ritter B: Reiterschwert. Ruhig: aufrecht im Sattel, die Klinge steht hoch und wartet ----------
const reiterschwert = (p, u) => {
  const b = S(u); p.pel = [0, 0.004, -0.004]; p.pelR = [-0.01, -0.08, 0]; p.tor = [-0.02 + 0.012 * b, -0.14, 0]; p.head = [0.05, 0.22 + 0.05 * b, 0];
  p.hR = [-0.235, 0.745 + 0.003 * b, 0.105]; p.eR = [-0.8, -1, -0.3]; p.tr = { r: [-0.30 + 0.02 * b, 0, 0.16], m: 1, gR: 0 }; p.hL = [0.095, 0.575 + 0.003 * b, 0.165]; p.eL = [1, -0.7, -0.15]; p.tl = { r: [0.02, 0.44, 0] };
};
const mitSchwert = { danach: schwert }, O = 2 * PI;
rHut('gReiterschwert', 3.4, reiterschwert, schwert);
// Hieb rechts hinunter, die Klinge laeuft hinten herum im Kreis wieder nach oben
rFolge('hReiterschwert', 1.05, 0.39, reiterschwert, 'hew', [
  [0.22, 's', { pel: [0, 0.045, -0.018], pelR: [-0.04, -0.18, 0], tor: [-0.12, -0.38, -0.05], head: [0.10, 0.54, 0], hR: [-0.200, 0.915, -0.045], eR: [-1, -0.3, 0.1], tr: { r: [-0.95, 0, 0.22] }, hL: [0.065, 0.640, 0.185], tl: { r: [0, 0.24, 0] } }],
  [0.32, 'i', { pel: [0, 0.050, 0.010], pelR: [0.06, -0.08, 0.02], tor: [0.06, -0.20, 0.08], head: [0.10, 0.30, 0], hR: [-0.235, 0.880, 0.120], eR: [-1, -0.3, 0.1], tr: { r: [0.42, -0.06, 0.05] }, hL: [0.090, 0.600, 0.160], tl: { r: [0, 0.44, 0] } }],
  [0.40, 'l', { pel: [-0.010, 0.012, 0.034], pelR: [0.16, 0.02, 0.06], tor: [0.26, 0.04, 0.20], head: [0.04, -0.02, 0], hR: [-0.245, 0.650, 0.220], eR: [-1, -0.4, -0.1], tr: { r: [1.78, -0.12, 0] }, hL: [0.120, 0.580, 0.125], tl: { r: [0, 0.68, 0] } }],
  [0.52, 'o', { pel: [-0.012, 0.0, 0.030], pelR: [0.16, 0.0, 0.08], tor: [0.30, 0.0, 0.26], head: [0.10, 0.10, 0], hR: [-0.265, 0.500, 0.060], eR: [-1, -0.2, -0.4], tr: { r: [2.85, -0.20, 0] }, hL: [0.125, 0.580, 0.120], tl: { r: [0, 0.70, 0] } }],
  [0.68, 's', { pel: [-0.004, 0.0, 0.010], tor: [0.08, -0.22, 0.10], head: [0.06, 0.32, 0], hR: [-0.290, 0.600, -0.040], eR: [-1, -0.3, -0.4], tr: { r: [4.25, -0.10, 0.05] }, tl: { r: [0, 0.54, 0] } }],
  [0.84, 's', { pel: [0, 0.006, 0], tor: [-0.02, -0.22, 0.02], head: [0.05, 0.32, 0], hR: [-0.250, 0.735, 0.050], tr: { r: [O - 0.62, 0, 0.14] } }],
], { ...mitSchwert, bis: { tr: { r: [O - 0.30, 0, 0.16] } } });
// Hieb nach links ueber den Pferdehals hinweg
rFolge('iReiterschwert', 1.05, 0.39, reiterschwert, 'hew2', [
  [0.20, 's', { pel: [0, 0.055, 0.0], pelR: [-0.04, -0.16, 0], tor: [-0.12, -0.26, 0.04], head: [0.12, 0.44, 0], hR: [-0.120, 0.945, 0.055], eR: [-1, 0.2, 0.2], tr: { r: [-0.85, 0.45, 0] }, hL: [0.140, 0.590, 0.120], tl: { r: [0, 0.80, 0.05] } }],
  [0.31, 'i', { pel: [0.006, 0.065, 0.016], pelR: [0.04, 0.10, -0.03], tor: [0.04, 0.10, -0.06], head: [0.08, 0.06, 0], hR: [-0.075, 0.920, 0.150], eR: [-1, 0.2, 0.3], tr: { r: [0.35, 0.42, 0] }, hL: [0.185, 0.560, 0.080], tl: { r: [0, 1.15, 0.08] } }],
  [0.40, 'l', { pel: [0.016, 0.030, 0.030], pelR: [0.12, 0.30, -0.05], tor: [0.22, 0.42, -0.14], head: [0.02, -0.20, 0], hR: [0.010, 0.735, 0.240], eR: [-0.8, 0.2, 0.4], tr: { r: [1.70, 0.62, 0] }, hL: [0.210, 0.540, 0.020], tl: { r: [0, 1.40, 0.12] } }],
  [0.52, 'o', { pel: [0.018, 0.020, 0.026], pelR: [0.12, 0.36, -0.06], tor: [0.24, 0.56, -0.18], head: [0.04, -0.34, 0], hR: [0.050, 0.655, 0.200], eR: [-0.7, 0.2, 0.5], tr: { r: [2.15, 1.05, 0] }, hL: [0.212, 0.540, 0.0], tl: { r: [0, 1.45, 0.12] } }],
  [0.68, 's', { pel: [0.010, 0.030, 0.014], pelR: [0.06, 0.16, -0.02], tor: [0.10, 0.20, -0.06], head: [0.04, -0.04, 0], hR: [-0.030, 0.830, 0.205], eR: [-0.9, 0.1, 0.3], tr: { r: [0.85, 0.85, 0] }, hL: [0.170, 0.565, 0.090], tl: { r: [0, 1.05, 0.06] } }],
  [0.84, 's', { pel: [0, 0.016, 0.0], tor: [0.0, -0.06, 0], head: [0.05, 0.16, 0], hR: [-0.175, 0.820, 0.150], tr: { r: [0.0, 0.20, 0.10] } }],
], mitSchwert);
// Meisterstueck „Kreuzhieb“: das Ross steigt, der Hieb faellt mit ihm nach rechts und sofort nach links
rFolge('mReiterschwert', 1.10, 0.44, reiterschwert, 'feat', [
  [0.24, 's', { pel: [0, 0.070, 0.0], pelR: [0.10, -0.16, 0], tor: [0.0, -0.36, -0.04], head: [0.12, 0.52, 0], hR: [-0.185, 0.945, -0.010], eR: [-1, -0.2, 0.1], tr: { r: [-0.55, 0, 0.14] }, hL: [0.060, 0.690, 0.195], tl: { r: [-0.05, 0.14, 0] } }],
  [0.34, 's', { pel: [0, 0.080, 0.006], pelR: [0.14, -0.16, 0], tor: [-0.02, -0.40, -0.04], head: [0.12, 0.54, 0], hR: [-0.190, 0.945, -0.030], eR: [-1, -0.2, 0.1], tr: { r: [-0.72, 0, 0.18] }, hL: [0.060, 0.690, 0.195], tl: { r: [-0.05, 0.14, 0] } }],
  [0.44, 'i', { pel: [-0.012, 0.016, 0.040], pelR: [0.16, 0.0, 0.06], tor: [0.28, 0.06, 0.22], head: [0.02, 0.0, 0], hR: [-0.245, 0.640, 0.215], eR: [-1, -0.4, -0.1], tr: { r: [1.86, -0.14, 0] }, hL: [0.130, 0.590, 0.115], tl: { r: [0, 0.76, 0] } }],
  [0.49, 'o', { pel: [-0.012, 0.010, 0.036], pelR: [0.16, -0.02, 0.07], tor: [0.30, 0.0, 0.24], head: [0.04, 0.08, 0], hR: [-0.255, 0.560, 0.150], eR: [-1, -0.3, -0.3], tr: { r: [2.20, -0.24, 0] }, hL: [0.130, 0.590, 0.115], tl: { r: [0, 0.76, 0] } }],
  [0.64, 's', { pel: [0.002, 0.065, 0.016], pelR: [0.04, 0.04, 0], tor: [-0.02, 0.02, -0.02], head: [0.10, 0.12, 0], hR: [-0.110, 0.935, 0.110], eR: [-1, 0.2, 0.2], tr: { r: [0.10, 0.40, 0] }, hL: [0.190, 0.560, 0.070], tl: { r: [0, 1.20, 0.08] } }],
  [0.75, 'i', { pel: [0.018, 0.026, 0.034], pelR: [0.14, 0.34, -0.06], tor: [0.26, 0.48, -0.16], head: [0.0, -0.26, 0], hR: [0.020, 0.705, 0.240], eR: [-0.8, 0.2, 0.4], tr: { r: [1.86, 0.74, 0] }, hL: [0.212, 0.540, 0.0], tl: { r: [0, 1.45, 0.12] } }],
  [0.82, 'o', { pel: [0.018, 0.020, 0.028], pelR: [0.12, 0.36, -0.06], tor: [0.24, 0.56, -0.18], head: [0.04, -0.34, 0], hR: [0.050, 0.655, 0.200], eR: [-0.7, 0.2, 0.5], tr: { r: [2.15, 1.05, 0] }, hL: [0.212, 0.540, 0.0], tl: { r: [0, 1.45, 0.12] } }],
  [0.92, 's', { pel: [0.004, 0.020, 0.010], pelR: [0.02, 0.06, 0], tor: [0.02, 0.06, 0], head: [0.05, 0.06, 0], hR: [-0.130, 0.830, 0.180], tr: { r: [0.35, 0.45, 0.06] } }],
], { ...mitSchwert, k: 0.5 });
// Abwehr: die Klinge als Dach vor dem Helm
rFolge('pReiterschwert', 0.55, 0.26, reiterschwert, 'parry', [
  [0.22, 'o', { pel: [0, 0.030, 0.008], tor: [-0.02, -0.06, 0], head: [0.08, 0.10, 0], hR: [-0.150, 0.925, 0.135], eR: [-1, -0.2, 0.2], tr: { r: [1.36, 1.15, 0] }, hL: [0.085, 0.640, 0.175], tl: { r: [0, 0.34, 0] } }],
  [0.44, 'o', { pel: [0, 0.006, -0.026], tor: [-0.08, -0.02, 0.03], head: [0.14, 0.06, 0.03], hR: [-0.165, 0.880, 0.120], eR: [-1, -0.2, 0.2], tr: { r: [1.62, 1.05, 0] }, hL: [0.085, 0.630, 0.170], tl: { r: [0, 0.34, 0] } }],
], mitSchwert);
rFolge('zReiterschwert', 1.05, 0.30, reiterschwert, 'steigt', STEIGT([-0.60, 0.10, 0.50], [-0.300, 0.840, 0.060]), { ...mitSchwert, k: 0.4 });
rFolge('fReiterschwert', 0.46, 0.16, reiterschwert, 'flinch', [
  [0.18, 'o', { pel: [0.012, 0, -0.030], pelR: [-0.06, 0.14, 0.05], tor: [-0.18, 0.26, 0.15], head: [-0.18, 0.10, 0.16], hR: [-0.285, 0.700, 0.060], tr: { r: [-0.50, 0, 0.70] }, hL: [0.170, 0.570, 0.110], tl: { r: [0.10, 0.80, 0.10] } }],
  [0.46, 's', { pel: [0.006, -0.006, 0], tor: [0.12, 0.0, 0.05], head: [0.12, 0.12, 0.05], hR: [-0.235, 0.690, 0.120], tr: { r: [0.08, 0, 0.26] } }],
], mitSchwert);
// Gruss: Griff vor das Visier, dann oeffnet sich der Arm nach rechts unten
rFolge('sReiterschwert', 1.9, 0.30, reiterschwert, 'salute', [
  [0.22, 's', { tor: [0.0, 0.0, 0], head: [0.02, 0.02, 0], hR: [-0.030, 0.790, 0.215], eR: [-1, -0.7, 0.1], tr: { r: [0.06, 0, 0.02] } }],
  [0.42, 'l', { tor: [0.04, 0.0, 0], head: [0.16, 0.0, 0], hR: [-0.030, 0.795, 0.212], eR: [-1, -0.7, 0.1], tr: { r: [0.02, 0, 0.02] } }],
  [0.60, 's', { tor: [0.13, -0.16, 0.04], head: [0.26, 0.10, 0], hR: [-0.300, 0.580, 0.160], eR: [-1, -0.5, -0.2], tr: { r: [1.98, -0.60, 0] }, tl: { r: [0.02, 0.36, 0] } }],
  [0.74, 'l', { tor: [0.14, -0.16, 0.04], head: [0.28, 0.10, 0], hR: [-0.300, 0.575, 0.158], eR: [-1, -0.5, -0.2], tr: { r: [2.02, -0.60, 0] }, tl: { r: [0.02, 0.36, 0] } }],
], mitSchwert);
// Stehen und Reiten: Klinge auf der Schulter, in vollem Lauf nach vorn gestreckt
const geschultert = (p, u) => { p.hR = [-0.165, 0.600 + 0.002 * S(u), 0.135]; p.eR = [-0.7, -1, -0.2]; p.tr = { r: [-0.72, 0, 0.12], gR: 0 }; schwert(p); }, vorgestreckt = (p, k, b) => { p.hR = [-0.245, 0.850 + 0.01 * b, 0.130]; p.eR = [-1, -0.8, -0.1]; p.tr = { r: [k + 0.03 * b, -0.10, 0.06], m: 1, gR: 0 }; schwert(p); };
rLauf('oReiterschwert', RIDE.idle, 'idleKn', (p, u) => { geschultert(p, u); p.tor[0] -= 0.04; });
rLauf('vReiterschwert', RIDE.step, 'stepKn', (p, u) => geschultert(p, u * 2)); rLauf('wReiterschwert', RIDE.trot, 'walkKn', (p, u) => geschultert(p, u * 2)); rLauf('rReiterschwert', RIDE.run, 'rideKn', (p, u) => geschultert(p, u)); rLauf('cReiterschwert', RIDE.run, 'runKn', (p, u) => { p.tor[0] -= 0.06; vorgestreckt(p, 0.72, S(u)); });
for (const [a, b] of [['xReiterschwert', 'fallKn'], ['yReiterschwert', 'deadKn']]) CLIPS[a] = { ...CLIPS[b], id: a, f: (p, u) => { CLIPS[b].f(p, u); schwert(p); } };

// ==================== MAUERSTEIGER ====================
// Kurze Klinge in der rechten Hand. p.tr.v = 1: im Rueckgriff am Unterarm verborgen, dann zeigt sie vom Griff zum Ellbogen und liegt aussen am Arm an. 0: r gilt wie sonst.
// Damit das Umgreifen unten herum schwingt, stehen die Winkel von verborgener und gezeigter Klinge auf derselben Seite: gezeigt = Winkel - 2 PI.
const SCHULTER = [-0.127, 0.680, 0];
function verborgen(p) {
  const v = p.tr.v || 0, q = p.tr.n || [-0.55, -0.75, 0]; if (v <= 0.001 || p.hR[3]) return; const e = ik2(SCHULTER, p.hR, 0.15, 0.15, p.eR, 1).k, d = norm(sub(e, p.hR)), w = [-Math.acos(max(-1, min(1, d[1]))), Math.atan2(-d[0], -d[2]), 0], r = p.tr.r; const n = norm(sub(q, sc(d, dot(q, d))));
  p.tr = { ...p.tr, r: w.map((a, i) => a + ((r[i] || 0) - a) * (1 - v)), at: add(p.hR, sc(n, 0.026 * v)), gR: null };
}
// ganze Figur um die Hochachse drehen (nach links), Fuesse und Knie wandern mit
function drehe(p, a) {
  const s = sin(a), c = Math.cos(a), um = ([x, y, z, ...r]) => [x * c + z * s, y, -x * s + z * c, ...r]; p.pel = um(p.pel); p.pelR[1] += a; p.kL = um(p.kL); p.kR = um(p.kR); for (const f of ['fL', 'fR']) { p[f] = um(p[f]); p[f][4] = (p[f][4] || 0) + a; }
}
const sacht = (u, a, b) => { const t = max(0, min(1, (u - a) / (b - a))); return t * t * (3 - 2 * t); };
// Schritte: Liste [Fuss, von, bis, Hoehe] hebt den Fuss waehrend er wandert
const heb = (p, u, L) => { for (const [f, a, b, h] of L) if (u > a && u < b) { const k = sin(PI * (u - a) / (b - a)); p[f][1] += h * k; p[f][3] = (p[f][3] || 0) + 0.35 * k; } };
// Zwischenbild: ein schnelles Umgreifen auf mehr Einzelbilder verteilen. Von A nach B, zur Zeit z ist der Anteil t geschafft
const mitte = (z, A, B, t) => [z, 's', misch(A, B, t)];
const mHut = (id, dur, G) => hut(id, dur, (p, u) => { G(p, u); verborgen(p); });
const mFolge = (id, dur, hit, G, keys, o = {}) => folge(id, dur, hit, G, keys, { ...o, n: o.n || 26, nach: (p, u) => { o.vor?.(p, u); heb(p, u, o.tritte || []); verborgen(p); } });
const mLauf = (id, g, von, f) => { CLIPS[id] = { id, gait: g, dur: g / 1.6, loop: true, n: 20, arm: 1, f: (p, u) => { von(p, u); f(p, u); verborgen(p); } }; return id; };

// ---------- Mauersteiger ohne Schule: Klinge vorn, linke Hand sichert ----------
const dolchhut = (p, u) => {
  const b = S(u); Object.assign(p, stand(0.080, 0.090, -0.085, -0.080, 0.15, -0.65)); p.pel = [0.004 * b, -0.050 + 0.004 * b, 0]; p.pelR = [0.06, -0.34, 0]; p.tor = [0.14 + 0.01 * b, -0.10, 0]; p.head = [-0.02, 0.42, 0];
  p.hR = [-0.150, 0.585, 0.190]; p.eR = [-1, -0.7, -0.5]; p.tr = { r: [1.22, 0.30, 0], gR: 0, v: 0 }; p.hL = [0.075, 0.655, 0.175]; p.eL = [1, -0.8, -0.2]; p.cape = [0.14, 0, 0.06];
};
mHut('gDolch', 1.9, dolchhut);
mFolge('pDolch', 0.50, 0.28, dolchhut, [
  [0.24, 'o', { hR: [-0.070, 0.820, 0.220], eR: [-1, -0.4, 0.1], tr: { r: [0.50, 0.70, -0.50] }, pel: [0, -0.085, -0.030], tor: [0.02, 0.06, 0.08], head: [0.10, 0.22, 0.06], hL: [0.140, 0.640, 0.110] }],
  [0.46, 'o', { hR: [-0.040, 0.780, 0.190], eR: [-1, -0.4, 0.1], tr: { r: [0.60, 0.95, -0.60] }, pel: [0, -0.090, -0.045], tor: [0.04, 0.12, 0.10], head: [0.10, 0.16, 0.06], hL: [0.140, 0.640, 0.110] }],
]);
mFolge('fDolch', 0.42, 0.16, dolchhut, [
  [0.18, 'o', { pel: [0.020, -0.045, -0.060], pelR: [-0.06, -0.10, 0.04], tor: [-0.20, 0.34, 0.18], head: [-0.16, 0.10, 0.18], hR: [-0.270, 0.640, 0.110], tr: { r: [0.80, -0.20, 0.30] }, hL: [0.205, 0.560, 0.120], fR: [-0.095, 0.052, -0.135, 0.1, -0.65] }],
  [0.50, 's', { pel: [0.008, -0.075, -0.025], tor: [0.26, 0.04, 0.06], head: [-0.06, 0.24, 0.04], hR: [-0.160, 0.560, 0.165], hL: [0.060, 0.560, 0.140], fR: [-0.095, 0.052, -0.120, 0, -0.65] }],
], { tritte: [['fR', 0, 0.18, 0.03], ['fR', 0.55, 0.85, 0.03]] });
// Gruss: Klinge an die Stirn, dann eine Verbeugung mit weitem Arm
mFolge('sDolch', 1.8, 0.24, dolchhut, [
  [0.18, 's', { ...stand(0.055, 0.020, -0.060, -0.030, 0.25, -0.40), pel: [0, -0.012, 0], pelR: [0, -0.04, 0], tor: [-0.03, 0, 0], head: [-0.02, 0.04, 0], hR: [-0.045, 0.800, 0.180], eR: [-1, -0.7, 0], tr: { r: [0.05, 0.1, -0.10] }, hL: [0.060, 0.575, 0.145], eL: [1, -0.6, -0.3] }],
  [0.32, 'l', { ...stand(0.055, 0.020, -0.060, -0.030, 0.25, -0.40), pel: [0, -0.012, 0], pelR: [0, -0.04, 0], tor: [-0.02, 0, 0], head: [0.05, 0.04, 0], hR: [-0.045, 0.804, 0.180], eR: [-1, -0.7, 0], tr: { r: [0.02, 0.1, -0.10] }, hL: [0.060, 0.575, 0.145], eL: [1, -0.6, -0.3] }],
  [0.52, 's', { ...stand(0.060, 0.095, -0.065, -0.095, 0.15, -0.70), pel: [0, -0.060, -0.035], pelR: [0.24, -0.06, 0], tor: [0.42, -0.12, 0.04], head: [0.10, 0.10, 0], hR: [-0.370, 0.610, 0.030], eR: [-1, -0.5, -0.4], tr: { r: [1.66, -1.30, 0] }, hL: [0.030, 0.600, 0.140], eL: [1, -0.6, -0.3] }],
  [0.68, 'l', { ...stand(0.060, 0.095, -0.065, -0.095, 0.15, -0.70), pel: [0, -0.062, -0.036], pelR: [0.25, -0.06, 0], tor: [0.44, -0.12, 0.04], head: [0.12, 0.10, 0], hR: [-0.370, 0.606, 0.020], eR: [-1, -0.5, -0.4], tr: { r: [1.66, -1.34, 0] }, hL: [0.030, 0.600, 0.140], eL: [1, -0.6, -0.3] }],
], { tritte: [['fL', 0.02, 0.16, 0.03], ['fR', 0.06, 0.18, 0.03], ['fR', 0.36, 0.50, 0.03], ['fL', 0.34, 0.46, 0.02], ['fL', 0.74, 0.88, 0.02], ['fR', 0.84, 0.97, 0.02]] });

// ---------- Mauersteiger A: Nachtschatten. Tief geduckt, Klinge verborgen am Unterarm, kein Geraeusch ----------
const schatten = (p, u) => {
  const b = S(u); Object.assign(p, stand(0.100, 0.120, -0.105, -0.130, 0.20, -0.75)); p.pel = [0.010 * b, -0.136 + 0.004 * C(u), -0.012]; p.pelR = [0.26, -0.26 + 0.05 * b, 0]; p.tor = [0.40, -0.16 + 0.03 * b, 0.02]; p.head = [-0.50, 0.40 - 0.08 * b, 0]; p.kL = [0.45, 0, 1]; p.kR = [-0.6, 0, 1];
  p.hR = [-0.075, 0.560, 0.165]; p.eR = [-1, -0.10, -0.35]; p.tr = { r: [-1.80, 0, 0], gR: 0, v: 1 }; p.hL = [0.095, 0.545 + 0.004 * b, 0.195]; p.eL = [1, -0.5, -0.4]; p.cape = [0.20, 0, 0.08];
};
mHut('gNachtschatten', 2.6, schatten);
// zwei leise Schritte, Stich von unten: die Klinge kommt erst im letzten Augenblick unter dem Arm hervor
const unten = 2 * PI;
const U1 = { fR: [-0.075, 0.052, 0.110, 0, -0.35], fL: [0.085, 0.052, 0.235, 0, 0.15], pel: [0.0, -0.145, 0.110], pelR: [0.24, -0.30, 0], tor: [0.38, -0.30, 0.02], head: [-0.46, 0.56, 0], hR: [-0.200, 0.470, 0.030], eR: [-0.8, 0.1, -1], tr: { r: [-3.55, 0, 0], v: 0.15 }, hL: [0.030, 0.650, 0.200] };
const U2 = { fR: [-0.075, 0.056, 0.090, 0.30, -0.45], fL: [0.085, 0.052, 0.240, 0, 0.10], pel: [0.004, -0.070, 0.185], pelR: [0.10, 0.12, 0], tor: [0.06, 0.24, 0], head: [-0.20, -0.32, 0], hR: [-0.050, 0.700, 0.275], eR: [-0.7, -0.9, 0], tr: { r: [0.72 - unten, 0, 0], v: 0 }, hL: [0.150, 0.590, 0.080], eL: [1, -0.6, -0.5] };
mFolge('hNachtschatten', 1.0, 0.31, schatten, [
  [0.13, 's', { fR: [-0.075, 0.052, 0.110, 0, -0.35], pel: [0.004, -0.135, 0.030], pelR: [0.24, 0.02, 0], tor: [0.40, 0.02, 0], head: [-0.48, 0.02, 0], hR: [-0.110, 0.520, 0.120], hL: [0.060, 0.580, 0.205] }],
  [0.22, 's', U1],
  mitte(0.27, U1, U2, 0.42), [0.32, 'l', U2],
  [0.44, 'o', { fR: [-0.075, 0.060, 0.085, 0.38, -0.45], fL: [0.085, 0.052, 0.240, 0, 0.10], pel: [0.004, -0.052, 0.190], pelR: [0.06, 0.14, 0], tor: [0.0, 0.26, 0], head: [-0.16, -0.36, 0], hR: [-0.050, 0.735, 0.270], eR: [-0.7, -0.9, 0], tr: { r: [0.62 - unten, 0, 0], v: 0 }, hL: [0.155, 0.580, 0.065], eL: [1, -0.6, -0.5] }],
  [0.62, 's', { fR: [-0.080, 0.052, 0.060, 0, -0.50], fL: [0.085, 0.052, 0.235, 0, 0.15], pel: [0.0, -0.120, 0.080], pelR: [0.22, -0.16, 0], tor: [0.32, -0.10, 0], head: [-0.42, 0.26, 0], hR: [-0.130, 0.540, 0.140], tr: { r: [-3.60, 0, 0], v: 0.3 } }],
  [0.80, 's', { fR: [-0.095, 0.052, -0.110, 0, -0.70], fL: [0.090, 0.052, 0.150, 0, 0.20], pel: [0.0, -0.124, 0.010] }],
], { n: 28, tritte: [['fR', 0.01, 0.13, 0.035], ['fL', 0.12, 0.23, 0.040], ['fR', 0.63, 0.79, 0.030], ['fL', 0.66, 0.80, 0.02], ['fL', 0.84, 0.97, 0.025]] });
// Ziehschnitt im Rueckgriff: am Gegner vorbei nach links, die Klinge bleibt am Arm und zieht waagerecht durch
const Z1 = { fL: [0.150, 0.052, 0.130, 0, 0.30], pel: [0.035, -0.150, 0.020], pelR: [0.20, 0.26, 0], tor: [0.36, 0.46, -0.06], head: [-0.40, -0.58, 0], hR: [0.075, 0.600, 0.200], eR: [-0.8, 0.45, 0.5], tr: { r: [-1.80, 0, 0], v: 1 }, hL: [0.200, 0.560, 0.100] };
const Z2 = { fL: [0.150, 0.052, 0.170, 0, 0.30], pel: [0.060, -0.105, 0.090], pelR: [0.14, -0.10, 0], tor: [0.16, -0.12, 0], head: [-0.24, 0.24, 0], hR: [-0.145, 0.735, 0.265], eR: [-1, 0.10, 0.6], tr: { r: [-1.50, 3.60, 0], v: 0 }, hL: [0.130, 0.560, 0.130] };
mFolge('iNachtschatten', 1.0, 0.31, schatten, [
  [0.17, 's', Z1],
  mitte(0.25, Z1, Z2, 0.45), [0.32, 'l', Z2],
  [0.44, 'o', { fL: [0.150, 0.052, 0.170, 0, 0.30], pel: [0.058, -0.098, 0.090], pelR: [0.12, -0.44, 0], tor: [0.12, -0.50, 0.04], head: [-0.20, 0.90, 0], hR: [-0.345, 0.750, 0.150], eR: [-1, 0, 0.3], tr: { r: [-1.50, 2.95, 0], v: 0 }, hL: [0.100, 0.600, 0.150] }],
  [0.66, 's', { fL: [0.130, 0.052, 0.150, 0, 0.25], pel: [0.030, -0.125, 0.030], tor: [0.30, -0.26, 0.02], head: [-0.38, 0.50, 0], hR: [-0.170, 0.590, 0.170], tr: { r: [-1.70, 1.60, 0], v: 0.6 } }],
], { tritte: [['fL', 0.02, 0.16, 0.035], ['fL', 0.70, 0.90, 0.030]] });
// Meisterstueck „Kehrseite“: unter dem Hieb durch, dem Gegner den Ruecken zugedreht, Stich nach hinten unter dem Arm hindurch
mFolge('mNachtschatten', 1.10, 0.32, schatten, [
  [0.12, 's', { pel: [0.0, -0.165, 0.030], pelR: [0.30, 0.10, 0], tor: [0.46, 0.16, -0.06], head: [-0.42, -0.10, 0], hR: [-0.040, 0.620, 0.185], hL: [0.130, 0.560, 0.170], fL: [0.060, 0.052, 0.080, 0, 0.1], fR: [-0.080, 0.052, -0.070, 0.2, -0.4] }],
  [0.24, 's', { pel: [0.0, -0.140, -0.070], pelR: [0.20, 0, 0], tor: [0.34, 0.24, -0.02], head: [-0.30, 0.50, 0], hR: [-0.030, 0.640, 0.200], eR: [-1, 0, 0], tr: { r: [-1.70, 0, 0], v: 0.9 }, hL: [0.020, 0.620, 0.215], eL: [1, -0.3, 0], fL: [0.090, 0.052, 0.080, 0, 0.2], fR: [-0.090, 0.052, -0.120, 0, -0.3] }],
  [0.33, 'i', { pel: [-0.010, -0.120, -0.165], pelR: [0.12, -0.14, 0], tor: [0.30, -0.46, 0.06], head: [-0.24, -0.70, 0], hR: [-0.195, 0.560, -0.235], eR: [-1, 0.25, -0.6], tr: { r: [-2.02, 0.12, 0], v: 0 }, hL: [-0.050, 0.600, 0.150], eL: [1, -0.3, 0], fL: [0.090, 0.052, 0.090, 0, 0.2], fR: [-0.110, 0.052, -0.215, 0, -0.9] }],
  [0.50, 'l', { pel: [-0.010, -0.118, -0.165], pelR: [0.11, -0.14, 0], tor: [0.29, -0.48, 0.06], head: [-0.22, -0.74, 0], hR: [-0.195, 0.560, -0.235], eR: [-1, 0.25, -0.6], tr: { r: [-1.98, 0.12, 0], v: 0 }, hL: [-0.050, 0.600, 0.150], eL: [1, -0.3, 0], fL: [0.090, 0.052, 0.090, 0, 0.2], fR: [-0.110, 0.052, -0.215, 0, -0.9] }],
  [0.66, 's', { pel: [0.0, -0.150, -0.040], pelR: [0.24, 0, 0], tor: [0.40, 0.0, 0], head: [-0.40, 0.30, 0], hR: [-0.080, 0.580, 0.170], tr: { r: [-1.70, 0, 0], v: 0.8 }, hL: [0.110, 0.570, 0.170], fL: [0.085, 0.052, 0.090, 0, 0.2], fR: [-0.085, 0.052, -0.100, 0.1, -0.5] }],
], { tritte: [['fR', 0.08, 0.20, 0.05], ['fL', 0.14, 0.26, 0.04], ['fR', 0.24, 0.32, 0.03], ['fR', 0.52, 0.66, 0.04], ['fL', 0.60, 0.74, 0.04], ['fR', 0.72, 0.84, 0.03]], vor: (p, u) => { const a = PI * (sacht(u, 0.06, 0.28) + sacht(u, 0.52, 0.86)); if (a > 0 && a < 2 * PI - 1e-4) drehe(p, a); } });
// Abwehr: abtauchen, der bewehrte Unterarm deckt den Kopf
mFolge('pNachtschatten', 0.50, 0.28, schatten, [
  [0.26, 'o', { pel: [0.022, -0.180, -0.020], pelR: [0.24, -0.10, 0], tor: [0.36, 0.06, 0.16], head: [-0.22, 0.10, 0.10], hR: [-0.045, 0.930, 0.130], eR: [-1, 0.70, 0.35], hL: [0.150, 0.540, 0.150] }],
  [0.50, 'o', { pel: [0.030, -0.176, -0.032], pelR: [0.24, -0.08, 0], tor: [0.38, 0.12, 0.18], head: [-0.24, 0.06, 0.10], hR: [-0.030, 0.905, 0.140], eR: [-1, 0.70, 0.35], hL: [0.150, 0.540, 0.150] }],
]);
mFolge('fNachtschatten', 0.42, 0.16, schatten, [
  [0.18, 'o', { pel: [0.020, -0.090, -0.070], pelR: [0.02, -0.02, 0.04], tor: [-0.02, 0.32, 0.20], head: [-0.24, 0.0, 0.18], hR: [-0.200, 0.590, 0.150], hL: [0.205, 0.560, 0.130], fR: [-0.100, 0.052, -0.165, 0.1, -0.7] }],
  [0.50, 's', { pel: [0.008, -0.140, -0.035], tor: [0.46, 0.0, 0.06], head: [-0.38, 0.22, 0.04], hL: [0.060, 0.520, 0.160], fR: [-0.100, 0.052, -0.150, 0, -0.7] }],
], { tritte: [['fR', 0, 0.18, 0.03], ['fR', 0.55, 0.85, 0.03]] });
// Stehen in der Burg: Arme verschraenkt, Klinge am Arm, Blick ueber die Schulter
hut('oNachtschatten', 6, (p, u) => {
  CLIPS.idle.f(p, u); const b = S(u * 3); Object.assign(p, stand(0.085, 0.030, -0.045, -0.030, 0.45, -0.25)); p.pel = [-0.020, -0.018 - 0.002 * b, 0]; p.pelR = [0, 0.12, 0.06]; p.tor = [0.07 + 0.012 * b, -0.02, -0.06]; p.head = [0.10, K(u, 0, 0.10, 0.18, 0.10, 0.30, 0.75, 0.48, 0.75, 0.58, 0, 0.66, -0.55, 0.86, -0.55, 1, 0.10), 0];
  p.hR = [0.070, 0.600 + 0.002 * b, 0.172]; p.eR = [-1, -0.70, 0.25]; p.tr = { r: [-1.8, 0, 0], gR: 0, v: 1, n: [0, 0.35, 1] }; p.hL = [-0.066, 0.566 + 0.002 * b, 0.128]; p.eL = [1, -0.75, 0.10]; verborgen(p);
}, { n: 24 });
const ducken = p => { p.hR = [-0.115, 0.560, 0.120]; p.eR = [-1, -0.2, -0.6]; p.tr = { r: [-1.8, 0, 0], gR: 0, v: 1 }; };
mLauf('wNachtschatten', 1.06, (p, u) => run(p, u, { s: 0.21, st: 0.50, lift: 0.075, back: 0.03, lean: 0.34, arm: 0.35, el: 1.1, bob: 0.010, tw: 0.16, low: 0.092, toe: 0.7 }), (p, u) => { ducken(p); p.head = [-0.42, 0.10 * S(u), 0]; p.hR[2] += 0.03 * C(u); p.cape = [0.30, 0, 0.12]; });
mLauf('rNachtschatten', 1.40, (p, u) => run(p, u, { lean: 0.42, low: 0.060, arm: 0.6, bob: 0.018, tw: 0.24 }), (p, u) => { ducken(p); p.head = [-0.46, 0, 0]; p.hR[2] += 0.05 * C(u); });

// ---------- Mauersteiger B: Klingentanz. Aufrecht auf den Ballen, die Klinge weit vorn, der linke Arm haelt das Gleichgewicht ----------
const tanz = (p, u) => {
  const h = Math.abs(S(u)), b = S(u), c = C(u); p.fR = [-0.050 + 0.004 * b, 0.052 + 0.020 + 0.016 * h, 0.095, 0.34 + 0.20 * h, -0.10]; p.fL = [0.055 + 0.004 * b, 0.052 + 0.026 + 0.010 * h, -0.075, 0.46 + 0.14 * h, 0.95]; p.kL = [0.7, 0, 0.7]; p.kR = [-0.2, 0, 1];
  p.pel = [0.012 * b, -0.012 + 0.020 * h, 0.006]; p.pelR = [-0.02, 0.52, 0]; p.tor = [-0.03, 0.22 + 0.04 * b, -0.02]; p.head = [0.02, -0.70 - 0.03 * b, 0];
  p.hR = [-0.300, 0.690 + 0.006 * c, 0.185]; p.eR = [-0.6, -1, -0.1]; p.tr = { r: [1.28 + 0.05 * c, -0.78, 0], gR: 0, v: 0 }; p.hL = [0.262, 0.872 + 0.008 * b, -0.060]; p.eL = [1, -0.7, -0.4]; p.cape = [0.16, 0.04 * b, 0.10];
};
mHut('gKlingentanz', 0.92, tanz);
// schneller Schnitt aus dem Handgelenk: ein Huepfer hinein, von rechts nach links
mFolge('hKlingentanz', 0.80, 0.26, tanz, [
  [0.13, 'o', { pel: [-0.010, 0.010, 0.030], pelR: [-0.02, 0.36, 0], tor: [-0.02, -0.08, 0], head: [0.02, -0.26, 0], hR: [-0.300, 0.800, 0.080], eR: [-0.8, -0.8, -0.2], tr: { r: [0.35, -1.00, 0.20] }, fR: [-0.055, 0.100, 0.150, 0.30, -0.10] }],
  [0.27, 'i', { pel: [0.004, -0.045, 0.105], pelR: [0.06, 0.50, 0], tor: [0.12, 0.40, 0], head: [-0.06, -0.84, 0], hR: [-0.125, 0.720, 0.290], eR: [-0.8, -0.6, 0.2], tr: { r: [1.55, -0.30, 0] }, hL: [0.290, 0.760, -0.080], fR: [-0.055, 0.052, 0.210, 0, -0.05], fL: [0.055, 0.075, -0.040, 0.60, 0.80] }],
  [0.42, 'o', { pel: [0.008, -0.038, 0.095], pelR: [0.04, 0.64, 0], tor: [0.10, 0.62, 0.02], head: [-0.04, -1.16, 0], hR: [0.020, 0.700, 0.225], eR: [-0.8, -0.4, 0.4], tr: { r: [1.45, 0.90, 0] }, hL: [0.280, 0.740, -0.080], fR: [-0.055, 0.052, 0.210, 0, -0.05], fL: [0.055, 0.075, -0.035, 0.60, 0.80] }],
  [0.66, 's', { pel: [0.0, 0.004, 0.040], pelR: [-0.02, 0.54, 0], tor: [-0.02, 0.32, 0], head: [0.02, -0.80, 0], hR: [-0.190, 0.760, 0.205], tr: { r: [0.70, -0.30, 0] }, fR: [-0.052, 0.090, 0.150, 0.35, -0.08] }],
], { n: 24, tritte: [['fL', 0.56, 0.82, 0.02]] });
// tiefer Ausfallstich, danach mit einer ganzen Drehung wieder hinaus
mFolge('iKlingentanz', 0.90, 0.33, tanz, [
  [0.18, 's', { pel: [0.020, -0.020, -0.030], pelR: [0.0, 0.66, 0], tor: [-0.06, 0.30, -0.06], head: [0.04, -0.90, 0], hR: [-0.215, 0.640, 0.130], eR: [-0.9, -0.6, -0.4], tr: { r: [1.50, -0.92, 0] }, hL: [0.270, 0.850, -0.020], fR: [-0.045, 0.095, 0.100, 0.20, -0.10] }],
  [0.34, 'i', { pel: [-0.020, -0.150, 0.145], pelR: [0.16, 0.60, 0], tor: [0.20, 0.30, 0.02], head: [-0.20, -0.86, 0], hR: [-0.330, 0.700, 0.210], eR: [-0.7, -0.8, 0], tr: { r: [1.60, -0.92, 0] }, hL: [0.330, 0.780, -0.120], eL: [0.4, -1, -0.2], fR: [-0.060, 0.052, 0.310, 0, -0.05], fL: [0.060, 0.080, -0.125, 0.65, 0.90] }],
  [0.46, 'l', { pel: [-0.020, -0.146, 0.140], pelR: [0.16, 0.60, 0], tor: [0.20, 0.28, 0.02], head: [-0.20, -0.84, 0], hR: [-0.328, 0.700, 0.205], eR: [-0.7, -0.8, 0], tr: { r: [1.58, -0.92, 0] }, hL: [0.330, 0.780, -0.120], eL: [0.4, -1, -0.2], fR: [-0.060, 0.052, 0.310, 0, -0.05], fL: [0.060, 0.080, -0.125, 0.65, 0.90] }],
  [0.60, 's', { pel: [0.0, 0.004, 0.030], pelR: [0, 0.40, 0], tor: [-0.02, 0.10, 0], head: [0.02, -0.30, 0], hR: [-0.330, 0.720, 0.080], tr: { r: [1.50, -1.20, 0] }, hL: [0.330, 0.740, 0.050], fR: [-0.045, 0.080, 0.055, 0.45, -0.10], fL: [0.045, 0.080, -0.045, 0.45, 0.40] }],
  [0.84, 's', { pel: [0.0, 0.014, 0.0], hR: [-0.330, 0.720, 0.090], tr: { r: [1.40, -1.10, 0] }, hL: [0.320, 0.750, 0.0], fR: [-0.045, 0.080, 0.065, 0.45, -0.10], fL: [0.045, 0.080, -0.050, 0.45, 0.60] }],
], { tritte: [['fR', 0.18, 0.34, 0.01], ['fL', 0.50, 0.64, 0.03], ['fR', 0.50, 0.72, 0.04], ['fL', 0.70, 0.84, 0.03]], vor: (p, u) => { const a = 2 * PI * sacht(u, 0.46, 0.94); if (a > 0 && a < 2 * PI - 1e-4) drehe(p, a); } });
// Meisterstueck „Letzter Schritt“: dem Hieb ausweichen, eng um den Gegner drehen, langer Stich aus der Drehung
const STICH = { pel: [-0.010, -0.085, 0.175], pelR: [0.14, 0.62, 0], tor: [0.12, 0.34, 0.02], head: [-0.14, -0.90, 0], hR: [-0.335, 0.730, 0.205], eR: [-0.7, -0.8, 0], tr: { r: [1.52, -0.98, 0] }, hL: [0.330, 0.830, -0.110], eL: [0.4, -1, -0.2], fR: [-0.050, 0.052, 0.290, 0, -0.05], fL: [0.055, 0.105, -0.115, 1.00, 0.70] };
mFolge('mKlingentanz', 0.90, 0.45, tanz, [
  [0.12, 'o', { pel: [0.055, -0.010, -0.050], pelR: [-0.16, 0.60, -0.10], tor: [-0.20, 0.26, -0.14], head: [0.16, -0.82, 0], hR: [-0.270, 0.780, 0.120], tr: { r: [0.60, -0.80, 0.30] }, hL: [0.270, 0.680, 0.040], fR: [-0.020, 0.075, 0.060, 0.40, -0.10], fL: [0.095, 0.070, -0.100, 0.40, 0.90] }],
  [0.24, 's', { pel: [0.030, 0.012, 0.010], pelR: [-0.02, 0.30, 0], tor: [-0.02, 0.10, 0], head: [0.04, -0.20, 0], hR: [-0.080, 0.700, 0.185], eR: [-1, -0.6, 0], tr: { r: [0.25, 0.20, -0.20] }, hL: [0.080, 0.690, 0.185], eL: [1, -0.6, 0], fR: [-0.040, 0.085, 0.050, 0.50, -0.10], fL: [0.045, 0.085, -0.040, 0.50, 0.40] }],
  [0.36, 's', { pel: [0.010, 0.010, 0.050], pelR: [0, 0.40, 0], tor: [0, 0.16, 0], head: [0.02, -0.40, 0], hR: [-0.130, 0.690, 0.165], eR: [-1, -0.6, -0.2], tr: { r: [1.20, -0.60, 0] }, hL: [0.120, 0.720, 0.140], eL: [1, -0.6, 0], fR: [-0.045, 0.085, 0.120, 0.30, -0.10], fL: [0.045, 0.085, -0.040, 0.55, 0.50] }],
  [0.46, 'i', STICH], [0.62, 'l', { ...STICH, pel: [-0.010, -0.080, 0.170], hR: [-0.332, 0.735, 0.200] }],
  [0.80, 's', { pel: [0.0, 0.004, 0.050], hR: [-0.270, 0.840, 0.130], eR: [-0.8, -0.8, 0], tr: { r: [0.15, -0.60, 0.10] }, hL: [0.290, 0.800, -0.060], fR: [-0.050, 0.095, 0.150, 0.30, -0.10], fL: [0.055, 0.080, -0.080, 0.50, 0.90] }],
], { tritte: [['fL', 0.14, 0.24, 0.03], ['fR', 0.24, 0.34, 0.03]], vor: (p, u) => { const a = 2 * PI * sacht(u, 0.10, 0.42); if (a > 0 && a < 2 * PI - 1e-4) drehe(p, a); } });
// Abwehr: ausweichen. Der Oberkoerper lehnt sich aus der Bahn, ein Schritt zur Seite, die Klinge bleibt draussen
mFolge('pKlingentanz', 0.50, 0.28, tanz, [
  [0.26, 'o', { pel: [0.075, -0.034, -0.050], pelR: [-0.22, 0.62, -0.14], tor: [-0.30, 0.20, -0.22], head: [0.26, -0.78, 0.04], hR: [-0.300, 0.770, 0.110], tr: { r: [0.90, -0.90, 0.10] }, hL: [0.260, 0.620, 0.090], fL: [0.150, 0.052, -0.110, 0, 0.90], fR: [-0.020, 0.105, 0.110, -0.20, -0.10] }],
  [0.50, 's', { pel: [0.060, -0.026, -0.036], pelR: [-0.14, 0.60, -0.08], tor: [-0.18, 0.20, -0.14], head: [0.18, -0.78, 0.02], hR: [-0.300, 0.750, 0.140], tr: { r: [1.00, -0.88, 0.06] }, hL: [0.260, 0.680, 0.040], fL: [0.150, 0.052, -0.110, 0, 0.90], fR: [0.010, 0.070, 0.070, 0.20, -0.10] }],
], { tritte: [['fL', 0, 0.24, 0.03], ['fL', 0.56, 0.86, 0.03]] });
mFolge('fKlingentanz', 0.40, 0.16, tanz, [
  [0.18, 'o', { pel: [0.030, -0.040, -0.080], pelR: [-0.04, 0.62, -0.04], tor: [-0.06, 0.40, 0.20], head: [0.10, -0.80, 0.16], hR: [-0.280, 0.600, 0.150], tr: { r: [1.90, -0.90, 0] }, hL: [0.250, 0.640, 0.080], fL: [0.070, 0.052, -0.170, 0, 0.95], fR: [-0.050, 0.052, 0.080, 0, -0.10] }],
  [0.50, 's', { pel: [0.010, -0.034, -0.030], tor: [0.10, 0.26, 0.04], head: [-0.02, -0.72, 0.02], hR: [-0.280, 0.660, 0.170], hL: [0.265, 0.720, 0.0], fL: [0.070, 0.052, -0.150, 0, 0.95] }],
], { n: 20, tritte: [['fL', 0, 0.18, 0.03], ['fL', 0.55, 0.85, 0.03]] });
// Stehen in der Burg: ein Bein gekreuzt auf der Spitze, die Klinge pendelt aus dem Handgelenk
hut('oKlingentanz', 4, (p, u) => {
  CLIPS.idle.f(p, u); const b = S(u * 2), w = K(u, 0, 0, 0.30, 0, 0.42, 1, 0.54, -0.7, 0.66, 0.6, 0.80, 0, 1, 0); Object.assign(p, stand(0.050, -0.010, 0.030, 0.075, 0.55, 0.10)); p.fR = [0.030, 0.104, 0.075, 1.05, 0.10]; p.kR = [-0.5, 0, 1]; p.pel = [0.026, -0.006 - 0.002 * b, 0]; p.pelR = [0, 0.10, -0.08]; p.tor = [-0.05 + 0.012 * b, 0.0, 0.09]; p.head = [0, 0.16 + 0.20 * S(u), 0.05];
  p.hR = [-0.215, 0.645 + 0.003 * b, 0.170]; p.eR = [-0.6, -1, -0.3]; p.tr = { r: [0.62 + 0.25 * Math.abs(w), -0.35 + 0.55 * w, 0.75 * w], gR: 0, v: 0 }; p.hL = [0.165, 0.500, 0.045]; p.eL = [1, 0.1, -0.7];
}, { n: 24 });
mLauf('wKlingentanz', 1.10, (p, u) => run(p, u, { s: 0.195, st: 0.42, lift: 0.095, back: 0.05, lean: 0.03, arm: 0.6, el: 0.9, bob: 0.028, tw: 0.26, low: 0.030, toe: 1.0 }), (p, u) => { p.hR = [-0.270, 0.560 + 0.010 * C(u * 2), 0.080 + 0.03 * C(u)]; p.eR = [-0.8, -0.8, -0.6]; p.tr = { r: [1.95, -0.55, 0], gR: 0, v: 0 }; p.aL = [p.aL[0], 0.45, 0.2, 0.7]; });
mLauf('rKlingentanz', 1.42, (p, u) => run(p, u, { s: 0.225, lean: 0.12, bob: 0.030, low: 0.032 }), (p, u) => { p.hR = [-0.285, 0.600, 0.010 + 0.04 * C(u)]; p.eR = [-0.8, -0.6, -0.8]; p.tr = { r: [2.05, -0.80, 0], gR: 0, v: 0 }; });

export const FECHT = { knight: { guard: 'gRitter', parry: 'pRitter', flinch: 'fRitter', salute: 'sRitter', hew: 'hRitter', hew2: 'iRitter', feat: 'mRitter' }, climber: { guard: 'gDolch', parry: 'pDolch', flinch: 'fDolch', salute: 'sDolch' } };
const B1 = { idle: 'oReiterschwert', walk: 'wReiterschwert', run: 'rReiterschwert', charge: 'cReiterschwert' };
export const STILE = {
  knight: [
    { guard: 'gLanzenstoss', idle: 'oLanzenstoss', walk: 'wLanzenstoss', carry: 'wLanzenstoss', ride: 'rLanzenstoss', run: 'rLanzenstoss', charge: 'cLanzenstoss', gallop: 'cLanzenstoss', hew: 'hLanzenstoss', hew2: 'iLanzenstoss', feat: 'mLanzenstoss', parry: 'pLanzenstoss', flinch: 'fLanzenstoss', slash: 'iLanzenstoss', smash: 'iLanzenstoss', stab: 'hLanzenstoss' },
    { guard: 'gReiterschwert', idle: B1.idle, walk: B1.walk, carry: B1.walk, ride: B1.run, run: B1.run, charge: B1.charge, gallop: B1.charge, hew: 'hReiterschwert', hew2: 'iReiterschwert', feat: 'mReiterschwert', parry: 'pReiterschwert', flinch: 'fReiterschwert', salute: 'sReiterschwert', slash: 'hReiterschwert', smash: 'hReiterschwert', stab: 'iReiterschwert', throw: 'hReiterschwert', block: 'gReiterschwert', cheer: B1.idle, talk: B1.idle, fall: 'xReiterschwert', dead: 'yReiterschwert', props: { alle: ['reitschwert'] } },
  ],
  climber: [
    { guard: 'gNachtschatten', idle: 'oNachtschatten', walk: 'wNachtschatten', run: 'rNachtschatten', gallop: 'rNachtschatten', hew: 'hNachtschatten', hew2: 'iNachtschatten', feat: 'mNachtschatten', parry: 'pNachtschatten', flinch: 'fNachtschatten' },
    { guard: 'gKlingentanz', idle: 'oKlingentanz', walk: 'wKlingentanz', run: 'rKlingentanz', gallop: 'rKlingentanz', hew: 'hKlingentanz', hew2: 'iKlingentanz', feat: 'mKlingentanz', parry: 'pKlingentanz', flinch: 'fKlingentanz' },
  ],
};
