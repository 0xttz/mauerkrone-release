// Vogelschwaerme: Stare und Saatkraehen, die auf der Wiese picken, auffliegen, sobald jemand naht, eine Runde ziehen und anderswo wieder einfallen. Wo Gefallene liegen, kreisen Kraehen darueber.
// Reine Darstellung mit festem Samen: je Feld von FELD Kacheln ein Schwarm, sein Platz folgt aus der Karte. Gezeichnet werden nur Schwaerme im Bild, gerechnet in Spielzeit.
import { Sphere } from '../../lib/three.webgpu.js';
import { ANIM as A } from '../data/kinds.js';
import { hash2 } from '../core/rng.js';
import { U } from './atmos.js';

const { sin, cos, min, max, floor, hypot, atan2, PI } = Math, TAU = PI * 2, FELD = 38, NAH = 62, FLUG = 2.2, _s = new Sphere(), weich = u => { u = min(1, max(0, u)); return u * u * (3 - 2 * u); };
const B_FLUG = [0, 0, 0, 0, 0, 0];
function flugOrt(w, s, v, q, ax, az, B) {
  const e = q * q * (3 - 2 * q) * 0.5 + q * 0.5, dx = s.x1 - s.x, dz = s.z1 - s.z, l = hypot(dx, dz) || 1, b = sin(PI * q), a = sin(TAU * q), o = 4.6 * b * s.dreh, k = 1 + 0.5 * b + 0.25 * sin(q * 17 + v.s * 6);
  B[0] = s.x + dx * e + dz / l * o + dx / l * a * -3.2 + ax * k;
  B[2] = s.z + dz * e - dx / l * o + dz / l * a * -3.2 + az * k;
  B[1] = w.hAt(s.x, s.z) * (1 - e) + w.hAt(s.x1, s.z1) * e + (4.8 + 1.6 * v.s) * sin(PI * min(1, q * 1.12)) ** 0.7 * (q < 0.893 ? 1 : 0) + 0.35 * b * sin(q * 31 + v.s * 40);
}
class Schwarm {
  constructor(id, x, z, n, gr) { this.id = id; this.x = this.x0 = x; this.z = this.z0 = z; this.n = n; this.gr = gr; this.zu = 0; this.ab = 0; this.lauf = 0; this.dauer = 1; this.x1 = x; this.z1 = z; this.T = -99; this.k = 1; this.V = Array.from({ length: n }, (_, i) => ({ s: hash2(id, i, 5), a: hash2(id, i, 6) * TAU, r: Math.sqrt(hash2(id, i, 7)) * (0.7 + 0.16 * n), yaw: hash2(id, i, 8) * TAU, px: -1e9, py: 0, pz: -1e9 })); }
}
export class Schwaerme {
  constructor() { this.o = { team: undefined, carry: null, seed: 0, scale: 1, fade: 0, id: 0 }; this.leer(); }
  leer() { this.S = new Map(); this.K = new Map(); this.n = 0; }
  // offene Wiese? Kein Haus, keine Mauer, kein Baum, kein Wasser. Der Schwarm sitzt gut zwei Kacheln breit
  frei(w, x, z) { const N = w.N; if (x < 4 || z < 4 || x > N - 4 || z > N - 4) return false; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const i = ((z | 0) + b) * N + (x | 0) + a; if (w.occ[i] || w.wk?.[i] || w.treeAt?.[i] >= 0 || w.moat?.[i]) return false; } return w.hAt(x, z) > 0.05; }
  platz(w, s, x, z, r0, r1) { for (let i = 0; i < 14; i++) { const a = hash2(s, i, 21) * TAU, r = r0 + (r1 - r0) * hash2(s, i, 22), X = x + sin(a) * r, Z = z + cos(a) * r; if (this.frei(w, X, Z)) return [X, Z]; } return null; }
  zeichne(F, w, T, sicht, fr, kampf) {
    this.n = 0; if (!sicht || !w?.grid || sicht.dist > NAH + 12 || U.night.value > 0.45 || !w.occ) return; const x = w.flags?.wx; if (x && x.k === 'storm' && x.a > 0.4) return;
    const cx = floor(sicht.x / FELD), cz = floor(sicht.z / FELD), same = (w.map?.seed || 1) & 0xffff;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = cx + i, Z = cz + j, id = (X & 63) * 64 + (Z & 63); if (X < 0 || Z < 0 || X * FELD >= w.N || Z * FELD >= w.N) continue; let s = this.S.get(id); if (s === undefined) { const p = this.platz(w, same + id * 7, (X + 0.5) * FELD, (Z + 0.5) * FELD, 0, FELD * 0.45), gross = hash2(same, id, 3) < 0.4; this.S.set(id, s = p ? new Schwarm(id, p[0], p[1], gross ? 7 : 9, gross ? 1.12 : 0.80) : null); } if (s && hypot(s.x - sicht.x, s.z - sicht.z) < 16 + sicht.dist * 0.75) this.schwarm(F, w, T, s, fr); }
    if (kampf) for (let i = 0; i < min(2, kampf.length); i++) { const q = kampf[i]; if (q.n < 3 || hypot(q.x - sicht.x, q.z - sicht.z) > 14 + sicht.dist * 0.7) continue; this.kreise(F, w, T, q, fr); }
  }
  stoert(w, x, z, r) { const g = w.gs, W = w.gw, x1 = min(W - 1, (x + r) / g | 0), z1 = min(W - 1, (z + r) / g | 0); for (let j = max(0, (z - r) / g | 0); j <= z1; j++) for (let i = max(0, (x - r) / g | 0); i <= x1; i++) for (const u of w.grid[j * W + i]) if (u.hp > 0 && !u.inside && !u.under && !u.up && (u.x - x) ** 2 + (u.z - z) ** 2 < r * r) { this.vx = x - u.x; this.vz = z - u.z; return true; } return false; }
  schwarm(F, w, T, s, fr) {
    if (T < s.T || T - s.T > 60) { if (s.lauf) { s.x = s.x1; s.z = s.z1; } s.lauf = 0; s.ab = T + 120 + 300 * hash2(s.id, 1, 2); s.pruef = T; } s.T = T;
    if (s.lauf && T > s.zu + s.dauer + 12) { s.lauf = 0; s.x = s.x1; s.z = s.z1; s.ab = T + 160 + 420 * hash2(s.id, s.k, 9); }
    if (!s.lauf && (T > s.ab || T >= s.pruef)) { const nah = T >= s.pruef && this.stoert(w, s.x, s.z, 3.4); s.pruef = T + 3; if (nah || T > s.ab) { s.k++; let p = this.platz(w, s.id * 131 + s.k, s.x0, s.z0, 6, 17); for (let i = 1; p && i < 5 && this.stoert(w, p[0], p[1], 5); i++) p = this.platz(w, s.id * 131 + s.k + i * 977, s.x0, s.z0, 4, 18); if (p) { s.lauf = 1; s.zu = T; [s.x1, s.z1] = p; s.dauer = (hypot(s.x1 - s.x, s.z1 - s.z) + 26) / 4.6 * 10; s.dreh = hash2(s.id, s.k, 4) < 0.5 ? 1 : -1; } else s.ab = T + 60; } }
    _s.center.set(s.lauf ? (s.x + s.x1) / 2 : s.x, w.hAt(s.x, s.z) + 2, s.lauf ? (s.z + s.z1) / 2 : s.z); _s.radius = s.lauf ? 14 : 3; if (!fr.intersectsSphere(_s)) return;
    for (let i = 0; i < s.n; i++) { const v = s.V[i], ax = sin(v.a) * v.r, az = cos(v.a) * v.r; let X = s.x + ax, Z = s.z + az, Y, an, t, yaw = v.yaw;
      const u = s.lauf ? (T - s.zu - v.s * 7) / s.dauer : -1;
      if (u <= 0 || u >= 1) { if (u >= 1) { X = s.x1 + ax; Z = s.z1 + az; } if (v.px !== X || v.pz !== Z) { v.px = X; v.pz = Z; v.py = w.hAt(X, Z); } Y = v.py; const q = (T / 10 + v.s * 40) / 2.6, k = floor(q), h = hash2(s.id * 16 + i, k, 3), f = q - k; an = h < 0.62 ? A.eat : A.idle; t = f * 2.6; yaw = v.yaw + (hash2(i, k, 4) - 0.5) * 1.6; if (h > 0.86) { const b = min(1, f / 0.22); Y += 0.09 * sin(PI * b); } }
      else { this.flug(w, s, v, u, ax, az); X = B_FLUG[0]; Y = B_FLUG[1]; Z = B_FLUG[2]; yaw = B_FLUG[3]; an = B_FLUG[4]; t = B_FLUG[5]; }
      this.stelle(F, s.id * 16 + i, v.s, s.gr, X, Y, Z, yaw, an, t);
    }
  }
  // Bahn: steil auf, eine weite Schleife seitlich, im Gleitflug hinab. Jeder Vogel haelt seinen Platz im Pulk, der Pulk dehnt und verdichtet sich
  flug(w, s, v, u, ax, az) {
    const B = B_FLUG;
    flugOrt(w, s, v, min(1, u + 0.012), ax, az, B); const nx = B[0], nz = B[2], ny = B[1];
    flugOrt(w, s, v, u, ax, az, B); const t = u * s.dauer / 10, X = B[0], Y = B[1], Z = B[2], fall = ny < Y - 0.02 && u > 0.35;
    B[3] = atan2(nx - X, nz - Z); B[4] = fall && (t + v.s * 3) % 2.2 > 0.7 || (t + v.s * 5) % 2.9 > 2.2 ? A.charge : A.gallop; B[5] = t;
  }
  // Ueber dem Schlachtfeld: weite Kreise in verschiedener Hoehe, meist gleitend
  kreise(F, w, T, q, fr) {
    const n = min(7, 2 + q.n), y0 = w.hAt(q.x, q.z); _s.center.set(q.x, y0 + 6, q.z); _s.radius = 9; let ab = this.K.get(q.id); if (ab === undefined || ab > T) this.K.set(q.id, ab = T); const da = weich((T - ab) / 70) * weich((T - q.t < 480 ? 1 : 1 - (T - q.t - 480) / 100)); if (da < 0.01 || !fr.intersectsSphere(_s)) return; // sammeln sich nach und nach, ziehen ab, wenn nichts mehr liegt
    for (let i = 0; i < n; i++) { const s = hash2(q.id, i, 11), r = 3.2 + 4.2 * s, w1 = (i % 3 ? 1 : -1) * 2.6 / r, a = T / 10 * w1 + s * 40, X = q.x + sin(a) * r + 1.2 * sin(T * 0.013 + i), Z = q.z + cos(a) * r + 1.2 * cos(T * 0.011 + i * 2), Y = y0 + 4.2 + (1 - da) * 5 + 3.4 * hash2(q.id, i, 12) + 0.5 * sin(T * 0.03 + i); this.stelle(F, 6000 + (q.id & 255) * 16 + i, s, 1, X, Y, Z, a + (w1 > 0 ? PI / 2 : -PI / 2), (T / 10 + s * 7) % 3.6 < 1.3 ? A.gallop : A.charge, T / 10 + s, 1 - da); }
  }
  stelle(F, nr, seed, gr, x, y, z, yaw, an, t, fort = 0) { const o = this.o; o.fade = fort; if (an === A.gallop || an === A.charge) y -= FLUG * gr; o.id = 9.6e6 + nr; o.seed = seed; o.scale = gr * (0.94 + 0.12 * seed); F.add('crow', x, y, z, yaw, an, t, o); this.n++; } // die Flughoehe steckt schon in der Bewegung (beasts.js, fly)
}
