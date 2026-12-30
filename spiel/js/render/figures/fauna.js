// Tiergerueste (Vierbeiner, Voegel): Haltungsloeser und Bewegungen. Jede Art liefert Masse und Gelenke, siehe beasts.js.
// Beine sind in Ruhehaltung senkrecht modelliert, die Haltung knickt sie (Vorderlauf nach vorn, Hinterlauf nach hinten).
import { NB, ID, mul, app, Rx, Ry, Rz, eul, add, sub, sc, ik2, S, C, K, wrap } from './rig.js';
import { gesten } from './tier-gesten.js';

const PI = Math.PI, sin = Math.sin, max = Math.max, min = Math.min, abs = Math.abs;
// Knochen: Rumpf, Brust, Hals, Kopf, Laeufe (oben/unten), Schwanz, Fluegel (innen/aussen), Karren, Raeder
export const Q = { BOD: 0, CHE: 1, NEK: 2, HED: 3, F1L: 4, F2L: 5, F1R: 6, F2R: 7, H1L: 8, H2L: 9, H1R: 10, H2R: 11, TA1: 12, TA2: 13, WL1: 14, WL2: 15, WR1: 16, WR2: 17, CRT: 18, RAD: 19, RAD2: 34 };

// ---------- Loeser ----------
// d.joints: Gelenke der Art, d.k: Groesse (1 = Kuh), d.s: halbe Schrittweiten [Schritt, Trab, Galopp], d.v: Tempo dazu in Kacheln/s. p: x,y,z Verschiebung, rot [Neigung, Drehung, Rollen], flex Kruemmung der Brust, neck/head Winkel, drop/reach Halsansatz senken und Hals strecken,
// legs je [x,y,z] Hufziel im Modellraum (vl, vr, hl, hr), pole eigene Knierichtung, tail [heben, seitlich, Kruemmung]
const blank = d => ({ x: 0, y: 0, z: 0, rot: [0, 0, 0], flex: 0, neck: [0, 0, 0], head: [0, 0, 0], drop: 0, reach: 1, legs: d.feet.map(f => [...f]), pole: [null, null, null, null], tail: [0, 0, 0], wing: [0, 0, 0] });
function solveBeast(d, p, out, o0) {
  const J = d.joints; for (let i = 0; i < NB * 12; i++) out[o0 + i] = 0;
  const put = (b, R, t, sx = 1, sy = 1, sz = 1) => { const j = J[b] || [0, 0, 0], M = [R[0] * sx, R[1] * sy, R[2] * sz, R[3] * sx, R[4] * sy, R[5] * sz, R[6] * sx, R[7] * sy, R[8] * sz], q = app(M, j), k = o0 + b * 12; for (let i = 0; i < 3; i++) { out[k + i * 4] = M[i * 3]; out[k + i * 4 + 1] = M[i * 3 + 1]; out[k + i * 4 + 2] = M[i * 3 + 2]; out[k + i * 4 + 3] = t[i] - q[i]; } };
  const Rb = eul(p.rot), tb = add(J[Q.BOD], [p.x, p.y, p.z]); put(Q.BOD, Rb, tb); const inB = v => add(tb, app(Rb, sub(v, J[Q.BOD])));
  const Rc = mul(Rb, Rx(p.flex)), tc = inB(J[Q.CHE]); put(Q.CHE, Rc, tc); const inC = v => add(tc, app(Rc, sub(v, J[Q.CHE])));
  const Rn = mul(Rc, eul(p.neck)), tn = inC(sub(J[Q.NEK], [0, p.drop, 0])), ns = 1 + 0.4 * (p.reach - 1); put(Q.NEK, Rn, tn, ns, ns, ns); const th = add(tn, app(Rn, sc(sub(J[Q.HED], J[Q.NEK]), p.reach))), Rh = mul(mul(Rc, eul([p.neck[0] * (d.level ?? 0.5), p.neck[1], p.neck[2]])), eul(p.head)); put(Q.HED, Rh, th);
  const leg = (a, b, i, front) => { const H = (front ? inC : inB)(J[a]), h = front ? d.knee || 1.01 : d.hock || 1.05, r = ik2(H, p.legs[i], (J[a][1] - J[b][1]) * h, J[b][1] * h, app(front ? Rc : Rb, p.pole[i] || [0, 0, front ? 1 : -1]), front ? -1 : 1); put(a, r.R1, H, 1, h, 1); put(b, r.R2, r.k, 1, h, 1); };
  if (d.bird) for (const [a, b, i] of [[Q.F1L, Q.F2L, 0], [Q.F1R, Q.F2R, 1]]) { // Vogelbein: steifer Lauf, Fuss bleibt flach
    const H = inB(J[a]), T = p.legs[i], v = sub(T, H), L = Math.hypot(...v) || 1, l0 = J[a][1] - J[b][1], u = sc(v, 1 / L), y = sc(u, -1), x = app(Rb, [1, 0, 0]), z0 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; put(a, [x[0], y[0], z0[0], x[1], y[1], z0[1], x[2], y[2], z0[2]], H, 1, L / l0, 1); put(b, mul(Ry(p.rot[1]), Rx(T[3] || 0)), T);
  } else { leg(Q.F1L, Q.F2L, 0, true); leg(Q.F1R, Q.F2R, 1, true); leg(Q.H1L, Q.H2L, 2, false); leg(Q.H1R, Q.H2R, 3, false); }
  if (J[Q.TA1]) { const R1 = mul(Rb, mul(Ry(p.tail[1]), Rx(p.tail[0]))), t1 = inB(J[Q.TA1]); put(Q.TA1, R1, t1); if (J[Q.TA2]) put(Q.TA2, mul(R1, mul(Ry(p.tail[1] * 0.7), Rx(p.tail[2]))), add(t1, app(R1, sub(J[Q.TA2], J[Q.TA1])))); }
  if (d.bird) { // Fluegel: wing = [Entfaltung 0..1, Schlagwinkel, Nachlauf der Spitze]. Gefaltet liegen sie wie ein Dach an der Flanke: Spannweite nach hinten, Vorderkante unten, Handschwingen eingeschoben
    const [f, a, b] = p.wing, q = 1 - f, F = d.foldW || {}, k = 1 - q * (1 - (F.k ?? 0.58)), kc = 1 - q * (1 - (F.c ?? 0.66)), k2 = 1 - q * (1 - (F.k2 ?? 0.40)); for (const [s, w1, w2] of [[1, Q.WL1, Q.WL2], [-1, Q.WR1, Q.WR2]]) {
      const R = mul(Rb, mul(Rx(-q * (F.dip ?? 0.12)), mul(Ry(s * q * (PI / 2 + (F.in ?? 0.10))), mul(Rx(q * (F.roof ?? 1.02)), Rz(s * a * f))))), t = inB(add(J[w1], [s * q * d.wide * (F.x ?? 0.26), q * d.wide * (F.y ?? -0.10), q * d.wide * (F.z ?? 0.30)])); put(w1, R, t, k, 1, kc);
      const R2 = mul(R, mul(Ry(s * q * 0.06), Rz(s * b * f))), v = sub(J[w2], J[w1]); put(w2, R2, add(t, app(R, [v[0] * k, v[1], v[2] * kc])), k2, 1, kc * (1 - 0.12 * q)); }
  }
  if (d.after) d.after(p, put);
  if (d.oz) for (let b = 0; b < NB; b++) out[o0 + b * 12 + 11] += d.oz; // Ursprung verschieben (Gespann)
}

// Maul oder Schnabel zum Ziel in Hoehe y: Halsansatz senkt sich, Hals neigt sich und streckt sich nur so weit wie noetig. face = Neigung des Gesichts, rx = Neigung des Rumpfs
function graze(d, y, face, rx, sink = 0.05, steep = 1.12) {
  const J = d.joints, b = J[Q.BOD], n = J[Q.NEK], h = J[Q.HED], L = Math.hypot(h[1] - n[1], h[2] - n[2]), a0 = Math.atan2(h[1] - n[1], h[2] - n[2]), [tilt, mz] = d.muz, drop = sink * d.k, nz = n[2] - b[2], ny = n[1] - drop - b[1];
  const H = b[1] + (d.low0 || 0) + ny * Math.cos(rx) - nz * sin(rx) - y - mz * sin(face), r = H / L, th = r < sin(steep) ? Math.asin(max(-0.9, r)) : min(1.42, steep + (r - sin(steep)) * 0.6), reach = max(1, r / sin(th)), neck = a0 + th - rx;
  return { rx, drop, reach, neck, head: face - tilt - rx - neck * (d.level ?? 0.5) };
}
const toGround = (p, g, k) => { p.rot[0] = g.rx * k; p.drop = g.drop * k; p.reach = 1 + (g.reach - 1) * k; p.neck[0] = g.neck * k; p.head[0] = g.head * k; };

// ---------- Bewegungen der Vierbeiner ----------
// Fuss auf der Bahn: ph Phase, s halbe Schrittweite, st Standanteil, h Hubhoehe
function foot(p, i, d, ph, s, st, h) { const f = d.feet[i], u = wrap(ph); let z, y; if (u < st) { z = s * (1 - 2 * u / st); y = 0; } else { const k = (u - st) / (1 - st), e = k * k * (3 - 2 * k); z = s * (2 * e - 1); y = h * sin(PI * k); } p.legs[i] = [f[0], f[1] + y, f[2] + z]; }
const QUAD = {
  idle: d => ({ dur: 5, n: 20, f: (p, u) => { const b = S(u * 2); p.y = -0.004 * d.k * b; p.neck = [0.03 * b + K(u, 0, 0, 0.5, 0, 0.62, -0.10, 0.8, -0.10, 0.95, 0, 1, 0), K(u, 0, 0, 0.12, 0, 0.24, 0.45, 0.42, 0.45, 0.55, -0.1, 0.8, -0.3, 0.95, 0, 1, 0), 0]; p.head = [0.04 * S(u * 2 + 0.2), p.neck[1] * 0.5, 0]; p.tail = [d.tail?.[0] || 0, (d.wag || 0.35) * S(u * (d.wagN || 2)), (d.tail?.[1] || 0) + 0.12 * S(u * 2 + 0.3)]; } }),
  walk: d => ({ gait: d.s[0] * 3.55, v: d.v?.[0], n: 20, f: (p, u) => { const s = d.s[0], L = 0.62; foot(p, 2, d, u, s, L, d.k * 0.10); foot(p, 0, d, u + 0.75, s, L, d.k * 0.10); foot(p, 3, d, u + 0.5, s, L, d.k * 0.10); foot(p, 1, d, u + 0.25, s, L, d.k * 0.10); p.y = -0.012 * d.k + 0.012 * d.k * C(u * 2); p.x = 0.012 * d.k * S(u); p.rot = [0.015 * S(u * 2), 0.03 * S(u), 0.03 * S(u)]; p.neck = [0.07 * C(u * 2 + 0.12) + (d.walkNeck || 0), 0.03 * S(u), 0]; p.head = [-0.05 * C(u * 2 + 0.05), 0, 0]; p.tail = [(d.tail?.[0] || 0) + 0.05 * C(u * 2), (d.wag || 0.35) * 0.6 * S(u), (d.tail?.[1] || 0) + 0.1 * S(u * 2)]; } }),
  run: d => ({ gait: d.s[1] * 5.9, v: d.v?.[1], n: 18, f: (p, u) => { const s = d.s[1], L = 0.42; foot(p, 2, d, u, s, L, d.k * 0.17); foot(p, 1, d, u, s, L, d.k * 0.20); foot(p, 3, d, u + 0.5, s, L, d.k * 0.17); foot(p, 0, d, u + 0.5, s, L, d.k * 0.20); p.y = -0.02 * d.k - 0.035 * d.k * C(u * 2 - 0.42); p.rot = [0.02 * S(u * 2), 0, 0.02 * S(u)]; p.neck = [-0.12 + 0.05 * C(u * 2) + (d.walkNeck || 0), 0, 0]; p.head = [0.06, 0, 0]; p.tail = [(d.runTail ?? 0.5) + 0.12 * C(u * 2), 0.1 * S(u), 0.15 * S(u * 2)]; } }),
  gallop: d => ({ gait: d.s[2] * 7.6, v: d.v?.[2], n: 16, f: (p, u) => { const s = d.s[2], L = 0.30; foot(p, 3, d, u, s, L, d.k * 0.18); foot(p, 2, d, u - 0.10, s, L, d.k * 0.18); foot(p, 1, d, u - 0.42, s * 1.05, L, d.k * 0.22); foot(p, 0, d, u - 0.54, s * 1.05, L, d.k * 0.22); p.y = -0.01 * d.k + 0.055 * d.k * C(u - 0.98); p.rot = [0.10 * S(u), 0, 0.02 * S(u)]; p.flex = -(d.spine ?? 0.10) * S(u + 0.30); p.neck = [(d.runNeck ?? 0.22) - 0.12 * S(u), 0, 0]; p.head = [-0.10 + 0.05 * S(u), 0, 0]; p.tail = [(d.runTail ?? 0.5) + 0.35 + 0.15 * C(u), 0.08 * S(u), 0.25 * S(u + 0.2)]; } }),
  // fressen: Maul im Gras, rupfen, zum Kauen kurz heben
  eat: d => { const g = graze(d, 0.012 * d.k, d.face ?? 1.2, d.bow ?? 0.05, d.sink); return { dur: 4.5, n: 22, f: (p, u) => { const k = K(u, 0, 1, 0.55, 1, 0.66, 0.62, 0.84, 0.62, 0.95, 1, 1, 1), j = max(0, S(u * 7)); toGround(p, g, k); p.neck[0] -= 0.05 * j * k; p.neck[1] = 0.14 * S(u) * k; p.head[0] -= 0.04 * j; p.head[1] = 0.08 * S(u * 7) * (1 - k); p.legs[0][2] += d.k * 0.06; p.legs[1][2] -= d.k * 0.05; p.tail = [d.tail?.[0] || 0, (d.wag || 0.35) * S(u * 3), (d.tail?.[1] || 0) + 0.15 * S(u * 3 + 0.2)]; } }; },
  // liegen: Huftiere schlagen die Vorderlaeufe unter, Hunde und Katzen strecken die Pfoten vor und legen den Kopf darauf
  sleep: d => { const J = d.joints, dy = -(J[Q.BOD][1] - d.low), g = d.paws ? graze({ ...d, low0: dy }, d.paws * d.k, 0.30, 0, 0.02) : null; return { dur: 5, n: 16, f: (p, u) => {
    const b = S(u); p.y = dy + 0.004 * d.k * b; if (g) { toGround(p, g, 1); p.neck[0] -= 0.015 * b; p.neck[1] = p.head[1] = 0.22; } else { p.neck = [d.rest[0] + 0.02 * b, d.rest[1], 0]; p.head = [d.rest[2], d.rest[3] || 0, 0]; } p.tail = [d.lieTail ?? -0.25, 0.7, -0.2];
    for (const [i, a, s] of [[0, Q.F1L, 1], [1, Q.F1R, -1], [2, Q.H1L, 1], [3, Q.H1R, -1]]) { const L = J[a][1], z = J[a][2], x = d.feet[i][0], y = 0.022 * d.k; if (i > 1) { p.legs[i] = [x * 1.7, y, z + L * (s > 0 ? 0.70 : 0.80)]; p.pole[i] = [s * 0.9, 0.7, -0.2]; } else if (g) { p.legs[i] = [x * 1.15, y, z + L * (s > 0 ? 0.92 : 0.84)]; p.pole[i] = [s * 0.6, 1, 0]; } else p.legs[i] = [x * 1.25, y, z + (s > 0 ? 0.02 : -0.03) * d.k]; }
  } }; },
  // zubeissen oder stossen
  slash: d => ({ dur: 0.75, n: 16, once: 1, hit: 0.42, f: (p, u) => { const w = K(u, 0, 0, 0.24, 1, 0.30, 1, [0.44, 'i'], -1, 0.58, -0.9, 1, 0); p.z = -0.08 * d.k * w - 0.05 * d.k * min(0, w) * 2; p.y = -0.03 * d.k * abs(w); p.rot = [-0.09 * w, 0, 0]; p.neck = [-0.22 * w + 0.10, 0.12 * S(u), 0]; p.head = [-0.30 * max(0, w) + 0.20 * max(0, -w), 0, 0.15 * S(u * 2)]; p.tail = [(d.tail?.[0] || 0) + 0.3, 0.2 * S(u * 3), 0]; } }),
  // Laut geben: Kopf hoch, zwei Rufe
  talk: d => ({ dur: 1.6, n: 18, f: (p, u) => { const b = max(0, S(u * 2)) ** 0.7; p.rot = [-0.03 * b, 0, 0]; p.y = 0.012 * d.k * b; p.neck = [-0.20 - 0.14 * b, 0.1 * S(u), 0]; p.head = [-0.10 - 0.28 * b, 0, 0]; p.tail = [(d.tail?.[0] || 0) + 0.3, (d.wag || 0.35) * 1.3 * S(u * 5), 0]; } }),
  fall: d => ({ dur: 0.95, n: 18, once: 1, hit: 0.75, f: (p, u) => down(d, p, u) }), dead: d => ({ dur: 1, n: 2, once: 1, f: p => down(d, p, 1) }),
};
// ---------- Streitross im Kampf: Rumpf und Hufe je Bewegung. Der Reiter liest dieselben Kurven (stile-ross.js), deshalb sitzen beide immer zusammen ----------
// Rueckgabe: x,y,z Verschiebung in Kacheln, rot [Neigung, Drehung, Rollen], neck, head, tail und l je Huf [dx, dy, dz, m]: Abstand zum Stand, m = 1 haengt der Huf am Rumpf statt am Boden (vl, vr, hl, hr)
const O4 = () => [0, 0, 0, 0], hop = (u, a, b, h) => u <= a || u >= b ? 0 : h * sin(PI * (u - a) / (b - a)), tritt = (u, ...a) => K(u, 0, 0, ...a, 1, 0);
export const ROSS = {
  // wach und gesammelt: Gewicht wandert, Kopf nickt, der rechte Vorderhuf scharrt einmal
  guard: u => { const b = S(u), k = K(u, 0, 0, 0.34, 0, 0.46, 1, 0.60, 0.35, 0.68, 0.9, 0.80, 0, 1, 0), z = K(u, 0, 0, 0.36, 0, 0.48, 0.035, 0.62, -0.06, 0.70, -0.02, 0.80, 0, 1, 0); return { x: 0.012 * b, y: -0.010 + 0.010 * C(u), z: -0.006 * b, rot: [-0.012 * b, 0.02 * b, 0.018 * b], neck: [-0.10 + 0.06 * S(u * 2), 0.05 * b, 0], head: [0.20 + 0.07 * S(u * 2 + 0.12), 0.05 * b, 0], tail: [0.12, 0.35 * S(u * 2), 0.1 * b], l: [O4(), [0, 0.045 * k, z, 0], O4(), O4()] }; },
  // vorwaerts in den Stoss: Hinterhand setzt sich, dann schiebt alles nach vorn, der linke Vorderhuf greift aus
  hew: u => { const w = K(u, 0, 0, 0.18, -1, 0.24, -1, [0.38, 'i'], 1, 0.54, 0.85, 0.86, 0, 1, 0), f = max(0, w), r = max(0, -w), s = tritt(u, 0.20, 0, 0.38, 1, 0.66, 1, 0.84, 0), t = tritt(u, 0.24, 0, 0.42, 1, 0.74, 1, 0.92, 0); return { x: 0, y: -0.030 * r - 0.028 * f, z: 0.115 * f - 0.055 * r, rot: [-0.10 * r + 0.045 * f, 0, 0], neck: [-0.20 * r + 0.16 * f, 0, 0], head: [0.26 * r + 0.02 * f, 0, 0], tail: [0.25 + 0.35 * r, 0.15 * S(u * 2), 0], l: [[0, hop(u, 0.20, 0.38, 0.10) + hop(u, 0.66, 0.84, 0.06), 0.17 * s, 0], O4(), O4(), [0, hop(u, 0.24, 0.42, 0.05) + hop(u, 0.74, 0.92, 0.05), 0.12 * t, 0]] }; },
  // Vorhand hebt sich, faellt mit dem Hieb schwer zurueck auf den Boden
  hew2: u => { const a = K(u, 0, 0, 0.22, 1, 0.28, 0.96, [0.40, 'i'], -0.25, 0.54, -0.12, 0.76, 0, 1, 0), h = max(0, a), g = max(0, -a) * 4; return { x: 0.012 * h, y: 0.030 * h - 0.030 * g, z: -0.02 * h + 0.045 * tritt(u, 0.28, 0, 0.42, 1, 0.58, 0.9, 0.86, 0), rot: [-0.24 * h + 0.03 * g, 0.05 * h, 0], neck: [-0.10 * h + 0.10 * g, 0.06 * h, 0], head: [0.36 * h, 0, 0], tail: [0.2 + 0.2 * h, 0.2 * S(u * 2), 0], l: [[0, 0.04 * h, 0.05 * h, h * 0.75], [0, 0.085 * h, 0.03 * h, h], O4(), O4()] }; },
  // der grosse Satz: steigt, wirft sich nach vorn, landet mit dem Aufprall, setzt Huf fuer Huf zurueck
  feat: u => { const a = K(u, 0, 0, 0.06, -0.06, 0.24, 1, 0.31, 0.92, [0.44, 'i'], -0.12, 0.58, -0.05, 0.74, 0, 1, 0), h = max(0, a), g = max(0, -a) * 8, z = K(u, 0, 0, 0.18, -0.045, 0.28, -0.03, [0.44, 'i'], 0.17, 0.60, 0.20, 0.92, 0, 1, 0), v = tritt(u, 0.24, 0, 0.42, 1, 0.70, 1, 0.86, 0), w = tritt(u, 0.24, 0, 0.44, 1, 0.76, 1, 0.92, 0), q = tritt(u, 0.34, 0, 0.50, 1, 0.64, 1, 0.80, 0), r = tritt(u, 0.38, 0, 0.54, 1, 0.80, 1, 0.97, 0);
    return { x: 0, y: 0.055 * h - 0.045 * g, z, rot: [-0.47 * h + 0.05 * g, 0, 0], neck: [-0.06 * h + 0.16 * g, 0, 0], head: [0.50 * h, 0, 0], tail: [0.35 + 0.3 * h, 0.2 * S(u * 2), 0.2], l: [[0, 0.12 * h + hop(u, 0.70, 0.86, 0.06), 0.09 * h + 0.24 * v * (1 - h), h], [0, 0.17 * h + hop(u, 0.76, 0.92, 0.06), 0.03 * h + 0.18 * w * (1 - h), h], [0, hop(u, 0.34, 0.50, 0.06) + hop(u, 0.64, 0.80, 0.05), 0.16 * q, 0], [0, hop(u, 0.38, 0.54, 0.05) + hop(u, 0.80, 0.97, 0.05), 0.20 * r, 0]] }; },
  // Steigt: Der Treffer oder die Spiesse vor der Brust reissen es hoch, die Vorhufe schlagen in die Luft, dann faellt es schwer auf die Vorhand zurueck
  steigt: u => { const a = K(u, 0, 0, 0.08, -0.08, 0.32, 1, 0.52, 0.94, [0.70, 'i'], -0.14, 0.82, -0.05, 1, 0), h = max(0, a), g = max(0, -a) * 7, s = S(u * 4) * h; return { x: 0.010 * h, y: 0.088 * h - 0.040 * g, z: -0.085 * h - 0.020 * K(u, 0, 0, 0.4, 1, 0.8, 1, 1, 0), rot: [-0.78 * h + 0.05 * g, 0.05 * h, 0.03 * h], neck: [-0.10 * h + 0.14 * g, 0.12 * h, 0], head: [0.42 * h, 0.08 * h, 0.05 * s], tail: [0.45 * h + 0.1, 0.5 * S(u * 3), 0.2], l: [[0, 0.13 * h + 0.045 * s, 0.10 * h + 0.05 * s, h], [0, 0.17 * h - 0.045 * s, 0.05 * h - 0.05 * s, h], [0.012 * h, 0, 0.02 * h, 0], [0, hop(u, 0.10, 0.30, 0.05) + hop(u, 0.72, 0.90, 0.04), 0.05 * tritt(u, 0.10, 0, 0.30, 1, 0.72, 1, 0.90, 0), 0]] }; },
  // Abwehr: weicht auf die Hinterhand zurueck, Kopf hoch
  parry: u => { const a = K(u, 0, 0, [0.30, 'o'], 1, 0.48, 0.8, 0.82, 0, 1, 0); return { x: 0.012 * a, y: -0.028 * a, z: -0.055 * a, rot: [-0.10 * a, 0.03 * a, 0.02 * a], neck: [-0.20 * a, 0.10 * a, 0], head: [0.24 * a, 0.08 * a, 0], tail: [0.1 + 0.3 * a, 0.2 * S(u), 0], l: [[0, hop(u, 0.10, 0.52, 0.07), -0.02 * a, 0], O4(), O4(), O4()] }; },
  // Treffer: reisst den Kopf hoch, tritt zur Seite, faengt sich
  flinch: u => { const a = K(u, 0, 0, [0.20, 'o'], 1, 0.40, 0.7, 0.80, 0, 1, 0), t = tritt(u, [0.24, 'o'], 1, 0.60, 1, 0.86, 0); return { x: 0.035 * a, y: -0.024 * a, z: -0.045 * a, rot: [-0.07 * a, 0.09 * a, -0.05 * a], neck: [-0.34 * a, 0.16 * a, 0.05 * a], head: [-0.06 * a, 0.12 * a, 0.10 * a], tail: [0.1 + 0.5 * a, 0.4 * S(u * 2), 0], l: [[0.05 * t, hop(u, 0, 0.24, 0.06) + hop(u, 0.60, 0.86, 0.05), 0, 0], O4(), [0.05 * t, hop(u, 0.04, 0.30, 0.05) + hop(u, 0.62, 0.88, 0.05), 0, 0], O4()] }; },
  // Gruss: Verneigung. Der rechte Vorderhuf tritt vor, der Hals woelbt sich, die Vorhand sinkt
  salute: u => { const a = K(u, 0, 0, 0.30, 1, 0.70, 1, 0.94, 0, 1, 0), t = tritt(u, 0.06, 0, 0.26, 1, 0.74, 1, 0.94, 0); return { x: 0.010 * a, y: -0.034 * a, z: 0.010 * a, rot: [0.075 * a, 0, 0.012 * a], neck: [0.20 * a, 0, 0], head: [0.52 * a + 0.04 * S(u * 2) * a, 0, 0], tail: [0.1 + 0.15 * a, 0.2 * S(u * 2), 0], l: [[0, 0, -0.02 * a, 0], [0, hop(u, 0.06, 0.26, 0.055) + hop(u, 0.74, 0.94, 0.045), 0.15 * t, 0], O4(), O4()] }; },
};
export const kampfross = a => d => d.war ? { dur: 1.05, n: d.war, once: a !== 'guard', f: (p, u) => {
  const q = ROSS[a](u), J = d.joints[Q.BOD]; p.x = q.x; p.y = q.y; p.z = q.z; p.rot = q.rot; p.neck = q.neck; p.head = q.head; p.tail = [(d.tail?.[0] || 0) + q.tail[0], q.tail[1], (d.tail?.[1] || 0) + q.tail[2]]; const R = eul(q.rot), t = add(J, [q.x, q.y, q.z]);
  if (d.loese) p.zug = 1; p.legs.forEach((f, i) => { const [x, y, z, m] = q.l[i], v = [f[0] + x, f[1] + y, f[2] + z], w = m ? add(t, app(R, sub(v, J))) : v; for (let k = 0; k < 3; k++) f[k] = v[k] + (w[k] - v[k]) * m; if (d.loese) f[5] = m; f[1] = max(d.feet[i][1], f[1]); });
} } : null; for (const a in ROSS) QUAD[a] = kampfross(a); // im Kampf braucht der Ritter die Schildhand, der Zuegel liegt auf dem Widerrist (zug)
function down(d, p, u) { // in die Knie sacken, dann auf die rechte Seite fallen. s = Einknicken, k = Umfallen
  const s = K(u, 0, 0, 0.40, 1, 1, 1), k = K(u, 0, 0, 0.32, 0.05, [0.80, 'i'], 1, 0.88, 0.96, 1, 1), h = d.joints[Q.BOD][1], g0 = sin(PI * k); p.rot = [0.20 * s * (1 - k), 0.12 * k, 1.50 * k]; p.y = -(h - d.wide) * (0.52 * s + (1 - 0.52 * s) * k); p.x = -0.25 * h * k; p.neck = [0.25 * k + 0.18 * s * (1 - k), -0.2 * k, 0.12 * k]; p.head = [-0.1 * k - 0.1 * s * (1 - k), 0, 0]; p.tail = [(d.tail?.[0] || 0) * (1 - k), 0.3 * k, 0];
  p.legs.forEach((f, i) => { const g = d.feet[i], y = d.wide + g[0] * 0.8 + 0.01, far = h * (i < 2 ? 0.92 : 0.88); f[0] = g[0] * (1 - k) + (p.x + far) * k; f[1] = max(0.012, y * k + 0.03 * d.k * g0); f[2] = g[2] + ((i % 2 ? 0.10 : -0.06) * k + (i < 2 ? -0.05 : 0.07) * s * (1 - k)) * d.k; });
}

// ---------- Bewegungen der Voegel ----------
const BIRD = {
  idle: d => ({ dur: 5, n: 24, f: (p, u) => { const t = [0, 0.5, -0.45, 0.15][Math.floor(u * 4) % 4], q = [0.5, -0.45, 0.15, 0][Math.floor(u * 4) % 4], k = min(1, wrap(u * 4) * 6), y = t + (q - t) * k; p.y = 0.004 * d.k * S(u * 3); p.neck = [0.04 * S(u * 2), y * 0.35, 0]; p.head = [0.05 * S(u * 3), y, 0.12 * S(u)]; p.tail = [0.06 * S(u * 3), 0, 0]; } }),
  walk: d => ({ gait: d.s[0] * 3.5, v: d.v?.[0], n: 20, f: (p, u) => { const s = d.s[0]; for (const i of [0, 1]) { foot(p, i, d, u + i * 0.5, s, 0.62, d.k * 0.18); p.legs[i][3] = p.legs[i][1] > d.feet[i][1] + 1e-4 ? 0.5 : 0; } const b = wrap(u * 2), nod = b < 0.6 ? -b / 0.6 : -1 + (b - 0.6) / 0.4; p.x = 0.02 * d.k * S(u + 0.1) * (d.waddle || 0.5); p.rot = [0, 0.05 * S(u), 0.10 * (d.waddle || 0.5) * S(u + 0.1)]; p.y = 0.012 * d.k * C(u * 2); p.neck = [(d.nod ?? 0.30) * (nod + 0.5), 0, 0]; p.head = [-(d.nod ?? 0.30) * 0.8 * (nod + 0.5), 0, 0]; p.tail = [0.05 * C(u * 2), 0.10 * S(u), 0]; } }),
  run: d => ({ gait: d.s[1] * 5.4, v: d.v?.[1], n: 16, f: (p, u) => { const s = d.s[1]; for (const i of [0, 1]) { foot(p, i, d, u + i * 0.5, s, 0.44, d.k * 0.26); p.legs[i][3] = p.legs[i][1] > d.feet[i][1] + 1e-4 ? 0.7 : 0; } p.rot = [d.rage ? -0.06 : 0.12, 0, 0.12 * S(u)]; p.y = 0.02 * d.k * C(u * 2); p.neck = d.rage ? [0.85, 0.10 * S(u), 0] : [0.25 + 0.1 * C(u * 2), 0, 0]; p.head = d.rage ? [-0.35, 0, 0] : [-0.2, 0, 0]; p.wing = [d.rage ? 0.85 : 0.55, 0.55 + 0.45 * S(u * 2), 0.35 * S(u * 2 - 0.15)]; } }),
  gallop: d => d.fly ? { gait: d.flap, v: d.v?.[2], n: 16, f: (p, u) => { const a = S(u); p.y = d.fly - 0.05 * d.k * a; p.rot = [0.10, 0, 0]; p.neck = d.flyNeck || [0.35, 0, 0]; p.head = [-0.10 + (d.flyNeck ? 0.2 : 0), 0, 0]; p.wing = [1, 0.15 + 0.75 * a, 0.40 * S(u - 0.16)]; p.tail = [0.1, 0, 0]; for (const i of [0, 1]) p.legs[i] = [d.feet[i][0] * 0.7, p.y + d.trail[0], d.trail[1], 2.7]; } } : null,
  // gleiten: Schwingen ausgebreitet, nur die Spitzen arbeiten
  charge: d => d.fly ? { gait: d.flap * 2.2, v: d.v?.[2], n: 12, f: (p, u) => { p.y = d.fly + 0.02 * d.k * S(u); p.rot = [0.04, 0, 0.05 * S(u)]; p.neck = d.flyNeck || [0.35, 0, 0]; p.head = [-0.10 + (d.flyNeck ? 0.2 : 0), 0, 0]; p.wing = [1, 0.20 + 0.04 * S(u), -0.10 + 0.06 * S(u * 2)]; p.tail = [0.06, 0.06 * S(u), 0]; for (const i of [0, 1]) p.legs[i] = [d.feet[i][0] * 0.7, p.y + d.trail[0], d.trail[1], 2.7]; } } : null,
  eat: d => { const g = graze({ ...d, low0: -0.02 * d.k }, 0.004, d.peck[0], d.peck[1], d.peck[2] || 0.01, 1.3); return { dur: 2.6, n: 24, f: (p, u) => { const q = wrap(u * 3), k = K(u, 0, 0, 0.12, 1, 0.80, 1, 0.92, 0, 1, 0), h = k * (0.84 + 0.16 * C(q)); toGround(p, g, h); p.rot[0] = g.rx * k; p.y = -0.02 * d.k * k; p.neck[1] = 0.15 * S(u); p.tail = [-0.2 * k, 0, 0]; } }; },
  sleep: d => ({ dur: 5, n: 16, f: (p, u) => { p.y = -(d.joints[Q.BOD][1] - d.low) + 0.004 * d.k * S(u); for (const i of [0, 1]) p.legs[i] = [d.feet[i][0], 0.012, d.feet[i][2] + 0.02 * d.k, 0]; p.neck = [d.rest[0], d.rest[1], 0]; p.head = [d.rest[2], d.rest[3] || 0, 0]; p.drop = (d.rest[4] || 0) * d.k; p.tail = [-0.1, 0, 0]; } }),
  slash: d => ({ dur: 0.7, n: 16, once: 1, hit: 0.40, f: (p, u) => { const w = K(u, 0, 0, 0.22, 1, [0.40, 'i'], -1, 0.6, -0.8, 1, 0); p.rot = [-0.12 * w, 0, 0]; p.z = -0.10 * d.k * w; p.neck = [-0.3 * w + (d.rage ? 0.45 : 0), 0, 0]; p.head = [0.25 * w - (d.rage ? 0.2 : 0), 0, 0]; p.wing = [0.9, 0.7 + 0.5 * S(u * 2), 0.3 * S(u * 2 - 0.1)]; } }),
  talk: d => ({ dur: 1.4, n: 20, f: (p, u) => { const a = max(0, S(u * 2)); p.rot = [-0.22 - 0.05 * a, 0, 0]; p.neck = [-0.12 + 0.10 * a, 0.12 * S(u), 0]; p.head = [-0.15 - 0.12 * a, 0, 0]; p.wing = [0.75 * a, 0.75 + 0.35 * S(u * 6), 0.25 * S(u * 6 - 0.1)]; } }),
  fall: d => ({ dur: 0.7, n: 14, once: 1, hit: 0.75, f: (p, u) => birdDown(d, p, u) }), dead: d => ({ dur: 1, n: 2, once: 1, f: p => birdDown(d, p, 1) }),
};
function birdDown(d, p, u) { // aufflattern, auf den Ruecken fallen, Beine in die Luft
  const k = K(u, 0, 0, [0.8, 'i'], 1, 1, 1), J = d.joints, o = J[Q.BOD]; p.rot = [0, 0.3 * k, 2.7 * k]; p.y = -(o[1] - d.wide) * k + 0.10 * d.k * sin(PI * u); p.neck = [0.35 * k, 0.4 * k, 0]; p.head = [0.2 * k, 0, 0]; p.wing = [0.35 * k + 0.5 * sin(PI * u), 0.6 * S(u * 3), 0];
  const R = eul(p.rot), t = add(o, [p.x, p.y, p.z]); [[Q.F1L, Q.F2L], [Q.F1R, Q.F2R]].forEach(([a, b], i) => { const l = J[a][1] - J[b][1], q = add(t, app(R, add(sub(J[a], o), [d.feet[i][0] - J[a][0], -l * (1 - 0.12 * k), d.feet[i][2] - J[a][2] + 0.35 * l * k]))); p.legs[i] = [q[0], max(d.feet[i][1], q[1]), q[2], -1.0 * k]; });
}

// Ersatz fuer Bewegungen, die ein Tier nicht kennt
const SAME = { carry: 'walk', ride: 'walk', charge: 'gallop', climb: 'walk', push: 'walk', stab: 'slash', smash: 'slash', throw: 'slash', cheer: 'talk', dance: 'talk', sit: 'sleep', ill: 'sleep', drink: 'eat', pluck: 'eat', dig: 'eat', pray: 'sleep', pilloried: 'idle', block: 'idle', guard: 'idle', parry: 'idle', flinch: 'idle', salute: 'idle', hew: 'slash', hew2: 'slash', feat: 'slash' };
// Gibt { Bewegung: { row, n, loop, dur, gait, v, hit } } zurueck. d.only: nur diese Bewegungen, alles andere steht oder geht (Gespann, Streitross)
export function bakeBeast(bank, d) {
  const src = d.bird ? BIRD : d.gang ? { ...QUAD, ...d.gang, ...(d.only ? null : gesten(d, d.art)) } : QUAD, set = {}, leer = d.leer || blank, loes = d.loese || solveBeast; // d.gang, d.leer, d.loese: eigene Bewegungen und eigener Loeser (Pferd, siehe pferd.js)
  for (const a in src) {
    if (d.only && !d.only.includes(a)) continue; let c = src[a](d); if (!c) continue; if (d.over?.[a]) c = { ...c, ...d.over[a] };
    const loop = !c.once; set[a] = { n: c.n, loop, dur: c.dur || c.gait, gait: c.gait || 0, v: c.v, hit: c.hit, row: bank.bake(c.n, loop, (u, out, off) => { const p = leer(d); c.f(p, u); loes(d, p, out, off); }) };
  }
  if (!set.gallop) set.gallop = set.run || set.walk; if (!set.run) set.run = set.walk;
  if (d.trot) { set.walk = set.run; set.run = set.ride = set.gallop; } // Streitross: trabt im Schritt, kantert beim Reiten
  if (d.dash) set.run = set.gallop; // Hunde und Woelfe hetzen
  for (const a in SAME) set[a] ||= set[SAME[a]]; return set;
}
