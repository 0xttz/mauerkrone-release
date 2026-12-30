// Schutt und Ruinen: was von Mauern, Türmen, Toren und Häusern liegen bleibt. Baustein der Belagerung (Vertrag: docs/BELAGERUNG.md, Einhängepunkt: sturm.js).
// Alles folgt allein aus w.schutt, w.schuttK und der Umgebung (hash2 statt Zufall): Ein geladener Spielstand sieht genauso aus wie der gespeicherte.
// Die Höhen liegen je Kachel in einer kleinen Datentextur. Der Vertex-Shader glättet sie mit demselben B-Spline wie schuttAt() und lässt sie wachsen und schrumpfen, darum stehen die Figuren immer richtig.
// Neu gebaut wird nur, wo sich Steine ändern: Blöcke von 8×8 Kacheln, die sich ein einziges Netz teilen. So bleibt es bei einem Zeichenaufruf für allen Schutt der Karte.
// Aufbau eines Bergs: 1. geschlossene Haut aus Splitt und Staub  2. halb begrabene Quader  3. Bruchstein  4. Holz, Zinnen, Dachteile  5. bei Türmen und Toren der Stumpf der Außenwand samt Banner.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, varying, texture, textureLoad, uniform, positionWorld, positionView, positionGeometry, normalGeometry, normalLocal, ivec2, vec3, float, floor, mix, clamp, smoothstep, select, max, pow, abs, sin, normalize } from '../../lib/three.tsl.js';
import { LAY, LAY_SCALE } from './textures.js';
import { lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U, noiseTex, shadowWithClouds } from './atmos.js';
import { pull } from './fx.js';
import { C as MAUER } from './walls.js';
import { schuttstoffe } from './mauer-orden.js';
import { holzschutt } from './mauer-holz.js';
import { hash2 } from '../core/rng.js';
import { vnoise } from '../core/noise.js';
import { BLD } from '../data/buildings.js';
import { schutthoehen } from '../data/turmformen.js';

const BS = 8, ST = 19, RA = 4, { PI, sin: sn, cos: cs, min, abs: ab, hypot, floor: fl } = Math; // Blockgröße in Kacheln; Zahlen je Eckpunkt; Gitterweite der Haut: RA Felder je Kachel
const LOS = 3.5, DAUER = 10, SINKEN = 5, SCHUB = 2; // in Ticks: Verzug nach dem Fall, Wachstum, Schrumpfen. SCHUB: Die Masse kommt erst gegen Ende an, der Berg wächst anfangs langsam
const C = { ...MAUER, // Farben aus walls.js, dazu, was nur im Schutt vorkommt
  splitt: lin('#968772'), fuss: lin('#ab9068'), spreu: lin('#80664a'), staub: lin('#cbbd9f'), putz: P.plaster, schiefer: P.slate, schindel: P.shingle, ziegel: P.tile, stroh: P.thatchOld,
};
const STOFF = { ...schuttstoffe(C), prussen: holzschutt(C), litauen: holzschutt(C, true) }; // Bauweise des Bauherrn: Schutt aus Backstein statt Quadern
// Außenwand der gefallenen Bauten (Maße wie in models/burg.js): s halbe Breite und Tiefe, r Radius, tor halbe Durchfahrt, so Sockelhöhe, a Anlauf, y Höhe des Bergs an der Wand, h Höhe des Stumpfs darüber
const BAU = {
  turret: { s: [1.2, 1.2], so: 0.62, a: 0.14, y: 0.78, h: 1.25, dach: 'schindel' }, towerSq: { s: [1.66, 1.66], so: 0.85, a: 0.2, y: 0.92, h: 1.42, dach: 'schiefer' }, towerRd: { r: 1.66, so: 0.95, a: 0.22, y: 0.95, h: 1.45, dach: 'schiefer' }, towerGr: { s: [2.5, 2.5], e: [2.05, 0.94], so: 1.15, a: 0.26, y: 1.05, h: 1.6, dach: 'schiefer' },
  gate1: { s: [1.38, 1.28], tor: 0.5, so: 0.6, a: 0.12, y: 0.76, h: 1.25, dach: 'ziegel' }, gate2: { s: [2.84, 2.28], tor: 0.95, so: 0.75, a: 0.14, y: 0.9, h: 1.45, dach: 'schiefer' }, steinhaus: { so: 0.3, a: 0.06, y: 0.4, h: 0.55, dach: 'ziegel' },
};
const FORMEN = [[6, 6], [6, 5], [5, 6], [4, 4], [3, 3]]; // Grundflächen, nach denen verwachsene Trümmerfelder zerlegt werden
const cl = (v, a, b) => (v < a ? a : v > b ? b : v), stufig = (a, b, v) => { v = cl((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, misch = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---------- Außenwand eines gefallenen Baus als Folge schmaler Säulen, von außen gesehen nach rechts gezählt ----------
// { x0, z0, x1, z1 Außenkante; ax, az, bx, bz einwärts am linken und rechten Ende; u Lauflänge; e Nähe zur Ecke 0..1; tor Wand der Durchfahrt; neu Beginn eines neuen Zugs }
const REIHEN = [0, 0.115, 0.245, 0.365, 0.5, 0.61, 0.745, 0.87, 1], LS = LAY_SCALE[LAY.ASHLAR], LB = LAY_SCALE[LAY.BRICK], DICK = 0.35, ZUEGE = new Map();
const lage0 = y => { const i = fl(y / LS), v = y / LS - i + 1e-4; let r = 0; while (v >= REIHEN[r + 1]) r++; return (i + REIHEN[r]) * LS; }; // Steinlagen der Quadertextur: Brüche enden an einer Lagerfuge
function saeulen(typ, W, D) {
  const B = BAU[typ], key = typ + W + 'x' + D; let L = ZUEGE.get(key); if (L) return L; ZUEGE.set(key, L = []); let u = 0;
  const zug = (x0, z0, x1, z1, i0, i1, e0, e1, tor = 0) => { const l = hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 0.31)), nx = (z0 - z1) / l, nz = (x1 - x0) / l; for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, p = k ? [-nx, -nz] : i0 || [-nx, -nz], q = k < n - 1 ? [-nx, -nz] : i1 || [-nx, -nz]; L.push({ x0: x0 + (x1 - x0) * a, z0: z0 + (z1 - z0) * a, x1: x0 + (x1 - x0) * b, z1: z0 + (z1 - z0) * b, ax: p[0], az: p[1], bx: q[0], bz: q[1], u, e: Math.max(e0 * stufig(1, 0, a * l), e1 * stufig(1, 0, (1 - b) * l)), tor, neu: !k }); u += l / n; } };
  const bogen = (cx, cz, r, a, b, e) => { const n = Math.max(3, Math.round((b - a) * r / 0.34)); for (let k = 0; k < n; k++) { const p = a + (b - a) * k / n, q = a + (b - a) * (k + 1) / n; L.push({ x0: cx + sn(p) * r, z0: cz + cs(p) * r, x1: cx + sn(q) * r, z1: cz + cs(q) * r, ax: -sn(p), az: -cs(p), bx: -sn(q), bz: -cs(q), u, e, tor: 0, neu: !k }); u += (b - a) * r / n; } };
  if (B.r) { bogen(0, 0, B.r, 0, 2 * PI, 0); return L; } const [A, T] = B.s || [W / 2 - 0.16, D / 2 - 0.16], [c, r] = B.e || [], g = B.tor && B.tor + 0.06, k = r && c - Math.sqrt(r * r - (A - c) ** 2), w = r && Math.acos((A - c) / r);
  for (let s = 0; s < 4; s++) { const nx = [0, 1, 0, -1][s], nz = [1, 0, -1, 0][s], rx = nz, rz = -nx, a = s & 1 ? T : A, b = s & 1 ? A : T, P = (l, o = b) => [rx * l + nx * o, rz * l + nz * o], li = [-nx + rx, -nz + rz], re = [-nx - rx, -nz - rz]; // Gehrung an den Ecken
    if (r) { zug(...P(-k), ...P(k), null, null, 0, 0); const [X, Z] = P(c, c), q = Math.atan2(nx, nz); bogen(X, Z, r, q - w, q + PI / 2 + w, 0.8); } else if (g && !(s & 1)) { zug(...P(-a), ...P(-g), li, null, 1, 0.2); zug(...P(g), ...P(a), null, re, 0.2, 1); } else zug(...P(-a), ...P(a), li, re, 1, 1); }
  if (g) { zug(-g, T, -g, -T, null, null, 0, 0, 1); zug(g, -T, g, T, null, null, 0, 0, 1); } return L;
}

// ---------- Lage eines Steins: Achsen u (längs), n (oben), v (quer), dem Hang angelegt und um eine Achse in der Hangebene gekippt ----------
const R = new Float64Array(9);
function lage(gier, gx, gz, kipp = 0, um = 0) {
  let l = 1 / hypot(gx, 1, gz), nx = -gx * l, ny = l, nz = -gz * l, ux = cs(gier), uy = 0, uz = -sn(gier), t = ux * nx + uz * nz; ux -= t * nx; uy -= t * ny; uz -= t * nz; l = 1 / hypot(ux, uy, uz); ux *= l; uy *= l; uz *= l;
  let vx = uy * nz - uz * ny, vy = uz * nx - ux * nz, vz = ux * ny - uy * nx;
  if (kipp) { const c = cs(kipp), s = sn(kipp), p = cs(um), q = sn(um), ax = ux * p + vx * q, ay = uy * p + vy * q, az = uz * p + vz * q, bx = vx * p - ux * q, by = vy * p - uy * q, bz = vz * p - uz * q, ex = bx * c - nx * s, ey = by * c - ny * s, ez = bz * c - nz * s; nx = nx * c + bx * s; ny = ny * c + by * s; nz = nz * c + bz * s; ux = ax * p - ex * q; uy = ay * p - ey * q; uz = az * p - ez * q; vx = ax * q + ex * p; vy = ay * q + ey * p; vz = az * q + ez * p; }
  R[0] = ux; R[1] = uy; R[2] = uz; R[3] = nx; R[4] = ny; R[5] = nz; R[6] = vx; R[7] = vy; R[8] = vz;
}

// ---------- Schreibfeder: Ecken und Dreiecke eines Blocks ----------
// Je Ecke: Lage (y über dem Schutt an der Ankerstelle), Normale, Textur, Farbe, aux (Ebene, Verdeckung, Wehen, Tiefe), sitz (Anker x, z, Quellkachel, Schwelle)
const TIEF = new Float64Array(4).fill(9); // Höhe der vier oberen Ecken über der Trittfläche (Reihenfolge wie Ecken 4..7), von setze() gefüllt
const Q = new Float64Array(24), ECKEN = [-1, -1, 1, 1, -1, 1, 1, -1, -1, -1, -1, -1, -1, 1, 1, 1, 1, 1, 1, 1, -1, -1, 1, -1], SEITEN = [0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7, 4, 5, 6, 7];
class Feder {
  constructor(v = 26000) { this.a = new Float32Array(v * ST); this.i = new Uint32Array(v * 2); this.leeren(); }
  leeren() { this.stoff = null; this.n = this.m = 0; this.wehen = 0; this.wehen1 = -1; this.sitz(0, 0); this.ton(C.stone, LAY.PLAIN); this.dunkel(0.7, 1); }
  platz(v) { if ((this.n + v) * ST > this.a.length) { const a = new Float32Array(this.a.length * 2); a.set(this.a); this.a = a; } if (this.m + v * 3 > this.i.length) { const i = new Uint32Array(this.i.length * 2); i.set(this.i); this.i = i; } }
  // q = Quellkachel (-1: der Anker entscheidet, -2: Haut), s = Schwelle: Schutthöhe, ab der das Teil zu sehen ist (negativ: steht fest auf dem Boden), t = so tief liegt es, solange es verborgen ist
  sitz(x, z, q = -1, s = 0, t = 0) { this.sx = x; this.sz = z; this.sq = q; this.ss = s; this.st = t; return this; }
  ton(c, lay, k = 1) { if (this.stoff) [c, lay] = this.stoff.farbe(c, lay); this.r = c[0] * k; this.g = c[1] * k; this.b = c[2] * k; this.lay = lay; this.mass = 1 / LAY_SCALE[lay]; return this; }
  dunkel(a, b = a) { this.a0 = a; this.a1 = b; return this; }
  ecke(x, y, z, nx, ny, nz, u, v, k, ao) {
    const a = this.a; let o = this.n++ * ST; a[o++] = x; a[o++] = y; a[o++] = z; a[o++] = nx; a[o++] = ny; a[o++] = nz; a[o++] = u; a[o++] = v; a[o++] = this.r * k; a[o++] = this.g * k; a[o++] = this.b * k; a[o++] = this.lay; a[o++] = ao; a[o++] = this.wehen; a[o++] = this.st; a[o++] = this.sx; a[o++] = this.sz; a[o++] = this.sq; a[o] = this.ss;
  }
  // Viereck gegen den Uhrzeigersinn, k0 und k1 = Helligkeit unten (a, b) und oben (c, d), u0 und v0 = Versatz der Textur. wehen gilt links (a, d), wehen1 rechts (b, c)
  vier(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, k0 = 1, k1 = k0, u0 = 0, v0 = 0) {
    this.platz(4); const ux = cx - ax, uy = cy - ay, uz = cz - az, vx = dx - bx, vy = dy - by, vz = dz - bz; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1), s = this.mass, w = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2) * s, h = Math.sqrt((dx - ax) ** 2 + (dy - ay) ** 2 + (dz - az) ** 2) * s; nx *= l; ny *= l; nz *= l;
    const A = this.a, o = this.n, I = this.i, w0 = this.wehen, w1 = this.wehen1 < 0 ? w0 : this.wehen1, { r, g, b, lay, a0, a1, st, sx, sz, sq, ss } = this; let p = o * ST, q = this.m; // von Hand ausgeschrieben: hier entstehen neun von zehn Ecken
    A[p] = ax; A[p + 1] = ay; A[p + 2] = az; A[p + 6] = u0; A[p + 7] = v0; A[p + 8] = r * k0; A[p + 9] = g * k0; A[p + 10] = b * k0; A[p + 12] = a0; A[p + 13] = w0; p += ST; A[p] = bx; A[p + 1] = by; A[p + 2] = bz; A[p + 6] = u0 + w; A[p + 7] = v0; A[p + 8] = r * k0; A[p + 9] = g * k0; A[p + 10] = b * k0; A[p + 12] = a0; A[p + 13] = w1; p += ST;
    A[p] = cx; A[p + 1] = cy; A[p + 2] = cz; A[p + 6] = u0 + w; A[p + 7] = v0 + h; A[p + 8] = r * k1; A[p + 9] = g * k1; A[p + 10] = b * k1; A[p + 12] = a1; A[p + 13] = w1; p += ST; A[p] = dx; A[p + 1] = dy; A[p + 2] = dz; A[p + 6] = u0; A[p + 7] = v0 + h; A[p + 8] = r * k1; A[p + 9] = g * k1; A[p + 10] = b * k1; A[p + 12] = a1; A[p + 13] = w0;
    p = o * ST; for (let k = 0; k < 4; k++, p += ST) { A[p + 3] = nx; A[p + 4] = ny; A[p + 5] = nz; A[p + 11] = lay; A[p + 14] = st; A[p + 15] = sx; A[p + 16] = sz; A[p + 17] = sq; A[p + 18] = ss; } this.n = o + 4; I[q] = o; I[q + 1] = o + 1; I[q + 2] = o + 2; I[q + 3] = o; I[q + 4] = o + 2; I[q + 5] = o + 3; this.m = q + 6;
  }
  // Stab von A nach B, jedes Ende mit eigenem Anker (a, b = Werte für sitz). n = 4 Balken oder Bohle (br × ho), n = 6 Rundholz. Enden: 0 gesägt, 1 angespitzt, 2 gesplittert
  stab(ax, ay, az, bx, by, bz, br, ho, n, a, b, ea, eb, sd, roll = 0, hell = C.logPale, kohle = 0) {
    this.platz(n * 12 + 8); let dx = bx - ax, dy = by - ay, dz = bz - az; const len = hypot(dx, dy, dz) || 1; dx /= len; dy /= len; dz /= len; let l = hypot(dx, dz) || 1, wx = dz / l, wy = 0, wz = -dx / l, nx = dy * wz - dz * wy, ny = dz * wx - dx * wz, nz = dx * wy - dy * wx; // n = d × w
    { const c = cs(roll), s = sn(roll), qx = wx * c + nx * s, qy = wy * c + ny * s, qz = wz * c + nz * s; nx = nx * c - wx * s; ny = ny * c - wy * s; nz = nz * c - wz * s; wx = qx; wy = qy; wz = qz; }
    const E = [], rund = n > 4, pk = k => rund ? [cs(k / n * 2 * PI) * br, sn(k / n * 2 * PI) * ho] : [[-1, 1, 1, -1][k % 4] * br, [-1, -1, 1, 1][k % 4] * ho], z = (k, e) => (e === 2 ? (hash2(sd + (k % n), e, 661) - 0.35) * 0.26 : 0), s = this.mass, I = this.i, r0 = this.r, g0 = this.g, b0 = this.b;
    for (let k = 0; k <= n; k++) { const [p, q] = pk(k), ux = wx * p + nx * q, uy = wy * p + ny * q, uz = wz * p + nz * q, za = -z(k, ea), zb = z(k + 7 * n, eb); E.push([ax + ux + dx * za, ay + uy + dy * za, az + uz + dz * za, bx + ux + dx * zb, by + uy + dy * zb, bz + uz + dz * zb, ux, uy, uz]); }
    if (rund) { const o = this.n; for (let k = 0; k <= n; k++) { const e = E[k], q = 1 / hypot(e[6], e[7], e[8]), v = k / n * br * 6.28 * s, dunkel = 0.72 + 0.28 * stufig(-0.6, 0.7, e[7] * q); this.sitz(...a); this.ecke(e[0], e[1], e[2], e[6] * q, e[7] * q, e[8] * q, v, 0, dunkel * (1 - 0.75 * kohle), 0.85); this.sitz(...b); this.ecke(e[3], e[4], e[5], e[6] * q, e[7] * q, e[8] * q, v, len * s, dunkel, 0.85); } let q = this.m; for (let k = 0; k < n; k++) { const c = o + k * 2; I[q++] = c; I[q++] = c + 2; I[q++] = c + 3; I[q++] = c; I[q++] = c + 3; I[q++] = c + 1; } this.m = q; }
    else for (let k = 0; k < n; k++) { const e = E[k], f = E[k + 1], h = k === 2 ? 1.06 : k === 0 ? 0.6 : 0.82, o = this.n, X = f[0] - e[0], Y = f[1] - e[1], Z = f[2] - e[2]; let mx = Y * dz - Z * dy, my = Z * dx - X * dz, mz = X * dy - Y * dx; const m = 1 / (hypot(mx, my, mz) || 1), w = hypot(X, Y, Z) * s; mx *= m; my *= m; mz *= m; this.sitz(...a); this.ecke(e[0], e[1], e[2], mx, my, mz, 0, 0, h * (1 - 0.75 * kohle), 0.85); this.ecke(f[0], f[1], f[2], mx, my, mz, w, 0, h * (1 - 0.75 * kohle), 0.85); this.sitz(...b); this.ecke(f[3], f[4], f[5], mx, my, mz, w, len * s, h, 0.9); this.ecke(e[3], e[4], e[5], mx, my, mz, 0, len * s, h, 0.9); let q = this.m; I[q++] = o; I[q++] = o + 1; I[q++] = o + 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 3; this.m = q; }
    // Köpfe: Spitze der Palisade, heller Sägeschnitt oder ein Kranz aus Splittern
    this.r = hell[0]; this.g = hell[1]; this.b = hell[2]; for (const [ende, o, q, x, y, zz, t] of [[ea, 0, a, ax, ay, az, -1], [eb, 3, b, bx, by, bz, 1]]) { this.sitz(...q); const h = ende === 1 ? 0.24 : ende === 2 ? -0.05 : 0, X = x + dx * h * t, Y = y + dy * h * t, Z = zz + dz * h * t; for (let k = 0; k < n; k++) { const e = t > 0 ? E[k] : E[k + 1], f = t > 0 ? E[k + 1] : E[k], ux = f[o] - e[o], uy = f[o + 1] - e[o + 1], uz = f[o + 2] - e[o + 2], vx = X - e[o], vy = Y - e[o + 1], vz = Z - e[o + 2]; let mx = uy * vz - uz * vy, my = uz * vx - ux * vz, mz = ux * vy - uy * vx; const m = 1 / (hypot(mx, my, mz) || 1), c = this.n, i = 0.85 + 0.25 * hash2(k, sd, 662); mx *= m; my *= m; mz *= m; this.ecke(e[o], e[o + 1], e[o + 2], mx, my, mz, k / n, 0, i, 0.95); this.ecke(f[o], f[o + 1], f[o + 2], mx, my, mz, (k + 1) / n, 0, i, 0.95); this.ecke(X, Y, Z, mx, my, mz, k / n, 0.2, i * 0.9, 0.95); this.i[this.m++] = c; this.i[this.m++] = c + 1; this.i[this.m++] = c + 2; } } this.r = r0; this.g = g0; this.b = b0;
  }
  // Quader in der Lage R um (x, y, z). j = Unregelmäßigkeit der Ecken, frisch = Seite mit hellem Bruch (0..3, sonst keine)
  quader(x, y, z, hx, hy, hz, j, sd, frisch = -1, oben = 1.05) {
    for (let e = 0; e < 8; e++) { const J = j ? 1 + j * (hash2(sd + e, e, 641) - 0.5) : 1, a = ECKEN[e * 3] * hx * J, b = ECKEN[e * 3 + 1] * hy * (j ? 1 + j * (hash2(sd, e, 642) - 0.6) : 1), c = ECKEN[e * 3 + 2] * hz * J; Q[e * 3] = x + R[0] * a + R[3] * b + R[6] * c; Q[e * 3 + 1] = y + R[1] * a + R[4] * b + R[7] * c; Q[e * 3 + 2] = z + R[2] * a + R[5] * b + R[8] * c; }
    const r = this.r, g = this.g, b = this.b, u0 = hash2(sd, 3, 643), hell = this.stoff ? this.stoff.bruch : C.pale;
    for (let s = 0; s < 5; s++) { if (s < 4 && TIEF[s] < -0.088 && TIEF[(s + 1) & 3] < -0.088) continue; const A = SEITEN[s * 4] * 3, B = SEITEN[s * 4 + 1] * 3, D = SEITEN[s * 4 + 2] * 3, E = SEITEN[s * 4 + 3] * 3; if (s === frisch) { this.r = r * 0.45 + hell[0] * 0.5; this.g = g * 0.45 + hell[1] * 0.5; this.b = b * 0.45 + hell[2] * 0.5; } this.vier(Q[A], Q[A + 1], Q[A + 2], Q[B], Q[B + 1], Q[B + 2], Q[D], Q[D + 1], Q[D + 2], Q[E], Q[E + 1], Q[E + 2], s === 4 ? oben : 0.74, s === 4 ? oben : 0.98, u0 + s * 0.31, u0); if (s === frisch) { this.r = r; this.g = g; this.b = b; } }
  }
}

// ---------- Ein Netz für alle Blöcke: jeder Block hat seinen Platz im Eckenfeld, die Dreiecksliste wird bei jeder Änderung dicht zusammengeschoben ----------
class Topf {
  constructor(mat, root) { this.L = new Set(); this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); const m = this.mesh; m.name = 'schutt'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; root.add(m); this.fassen(1 << 14, 1 << 15); }
  fassen(v, i) { // größeres Feld anlegen und alle Blöcke dicht hineinräumen
    const alt = this.D, D = this.D = new Float32Array(v * ST), g = new THREE.BufferGeometry(), b = this.vb = new THREE.InterleavedBuffer(D, ST); b.setUsage(THREE.DynamicDrawUsage); this.I = new Uint32Array(i); this.vc = v; this.ende = 0;
    for (const B of this.L) { const a = this.ende, d = a - B.v0; D.set(alt.subarray(B.v0 * ST, (B.v0 + B.n) * ST), a * ST); for (let k = 0; k < B.m; k++) B.idx[k] += d; B.v0 = a; B.platz = Math.max(B.n + 64, B.n ? 0 : B.platz); this.ende += B.platz; }
    for (const [n, s, o] of [['position', 3, 0], ['normal', 3, 3], ['uv', 2, 6], ['color', 3, 8], ['aux', 4, 11], ['sitz', 4, 15]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(b, s, o)); this.ib = new THREE.BufferAttribute(this.I, 1); this.ib.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ib); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const o = this.mesh.geometry; this.mesh.geometry = g; o.dispose(); this.liste();
  }
  setze(B, F) {
    if (!F.n) { this.L.delete(B); B.n = B.m = 0; this.offen = true; return; } let i = F.m, n = 0; for (const q of this.L) if (q !== B) { i += q.m; n += q.n + 64; }
    if (!this.L.has(B) || F.n > B.platz) { this.L.delete(B); const p = (F.n * 1.2 | 0) + 128; if (this.ende + p > this.vc) this.fassen(Math.max(this.vc, ((n + p) * 1.6 | 0) + 4096), this.I.length); B.v0 = this.ende; B.platz = p; this.ende += p; this.L.add(B); } if (i > this.I.length) { B.n = 0; B.m = 0; this.fassen(this.vc, i * 1.6 | 0); }
    B.n = F.n; B.m = F.m; const I = B.idx = F.i.slice(0, F.m), d = B.v0; for (let k = 0; k < I.length; k++) I[k] += d; this.D.set(F.a.subarray(0, F.n * ST), d * ST); this.vb.addUpdateRange(d * ST, F.n * ST); this.vb.needsUpdate = true; this.offen = true; // zuletzt: fassen() hat die Liste eben ohne diesen Block geschrieben
  }
  liste() { this.offen = false; let q = 0; for (const B of this.L) if (B.m) { this.I.set(B.idx, q); q += B.m; } this.m = q; if (!q) this.I[0] = this.I[1] = this.I[2] = 0; q = Math.max(3, q); this.ib.clearUpdateRanges(); this.ib.addUpdateRange(0, q); this.ib.needsUpdate = true; this.mesh.geometry.setDrawRange(0, q); } // ohne Schutt bleibt ein entartetes Dreieck: So sind Bild- und Schattenshader schon übersetzt, wenn die erste Mauer fällt
}

// ---------- Material: Bausteinmaterial mit eigener Höhenrechnung ----------
function material(T, uT, N) {
  const m = makeBuildMaterial({ team: uniform(new THREE.Color(1, 1, 1)) }); m.shadowSide = THREE.FrontSide;
  const kurve = (p, lang) => { const q = select(lang, pow(p, SCHUB), p); return q.mul(q).mul(float(3).sub(q.mul(2))); }, stand = t => mix(t.x, t.y, kurve(clamp(uT.sub(t.z).div(t.w), 0, 1), t.w.greaterThan(7)));
  const feld = xz => { // Höhe und Gefälle an einer Stelle, wie schuttAt()
    const c = floor(xz).toVar(), f = xz.sub(c).sub(0.5).toVar(), a = f.mul(-1).add(0.5), b = f.add(0.5), g = [a.mul(a).mul(0.5), float(0.75).sub(f.mul(f)), b.mul(b).mul(0.5)], d = [f.sub(0.5), f.mul(-2), b], h = vec3(0).toVar();
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) { const e = stand(textureLoad(T, ivec2(clamp(c.add(ivec2(k - 1, j - 1)), 0, N - 1))).toVar()); h.addAssign(vec3(g[k].x.mul(g[j].y), d[k].x.mul(g[j].y), g[k].x.mul(d[j].y)).mul(e)); } return h;
  };
  m.positionNode = Fn(() => {
    const p = positionGeometry, a = attribute('sitz', 'vec4'), x = attribute('aux', 'vec4'), fest = a.w.lessThan(0), g = feld(a.xy).toVar(), i = max(a.z, 0).toInt(), t = textureLoad(T, ivec2(i.mod(N), i.div(N))).toVar(), q = stand(t), s = abs(a.w);
    const da = select(fest, max(q, t.y), select(a.z.lessThan(-0.5), g.x, q)), y = p.y.add(select(fest, float(0), g.x)).sub(x.w.mul(smoothstep(s, s.add(select(fest.and(s.greaterThan(0.2)), float(0.4), float(0.14))), da).oneMinus())).toVar(); // Teile tauchen auf, sobald der Berg ihre Schwelle erreicht, und versinken beim Schrumpfen wieder
    const n = normalGeometry; normalLocal.assign(select(a.z.lessThan(-1.5), normalize(vec3(n.x.div(n.y).sub(g.y), 1, n.z.div(n.y).sub(g.z))), n));
    const w = U.time.mul(U.wind.z.mul(2.2).add(2)), ph = p.x.add(p.z).mul(5).sub(w); return vec3(p.x, y, p.z).add(vec3(sin(ph.mul(0.9)).mul(0.03), sin(ph.add(1.3)).mul(0.05), sin(ph).mul(0.16)).mul(x.z));
  })();
  m.colorNode = m.colorNode.mul(U.night.mul(0.22).add(1)); // nachts eine Spur heller als der Boden: der Berg bleibt lesbar
  return m;
}

// ---------- Kalkstaub: ein Schleier auf der Erde rings um den Berg, am Fuß am dichtesten, nach außen in Schwaden auslaufend ----------
class Schleier {
  constructor(root, uT) {
    const m = this.mat = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0, roughness: 0.97 }), d = varying(attribute('dicht', 'float')), t0 = attribute('beginn', 'float'), xz = positionWorld.xz, n = texture(noiseTex, xz.mul(0.17)), f = texture(noiseTex, xz.mul(0.61).add(0.31)), auf = varying(smoothstep(7, 17, uT.sub(t0)));
    m.colorNode = vec3(...C.staub).mul(f.r.mul(0.24).add(0.88)).mul(mix(float(1), float(0.72), U.wet)); m.opacityNode = smoothstep(0.16, 0.86, d.mul(1.25).add(n.g.sub(0.5).mul(0.62)).add(f.r.sub(0.5).mul(0.34))).mul(0.62).mul(auf).mul(smoothstep(0.35, 0.05, U.snow)); m.vertexNode = pull(positionView, 0.1); m.receivedShadowNode = shadowWithClouds; // Tiefe zur Kamera gezogen: kein Flackern gegen das Gelände
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m); this.mesh.name = 'schuttstaub'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1; root.add(this.mesh); this.cap = 0; this.netz([], 1, 1);
  }
  netz(K, N, G, hoch, dichte, beginn) { // K = Kacheln, dichte und beginn auf einem Raster von einer halben Kachel (G breit)
    const n = Math.max(1, K.length); if (n > this.cap) { this.cap = n * 1.5 | 0; const g = new THREE.BufferGeometry(), v = this.cap * 9, I = new Uint32Array(this.cap * 24); for (let q = 0, i = 0; q < this.cap; q++) for (const [a, b, c, d] of [[0, 3, 4, 1], [1, 4, 5, 2], [3, 6, 7, 4], [4, 7, 8, 5]]) for (const e of [a, b, c, a, c, d]) I[i++] = q * 9 + e; this.a = [['position', 3], ['normal', 3], ['dicht', 1], ['beginn', 1]].map(([k, s]) => { const a = new THREE.BufferAttribute(new Float32Array(v * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }); for (let q = 1; q < v * 3; q += 3) this.a[1].array[q] = 1; g.setIndex(new THREE.BufferAttribute(I, 1)); const o = this.mesh.geometry; this.mesh.geometry = g; o.dispose(); }
    const [P, , D, B] = this.a; let o = 0; for (const i of K) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++, o++) { const x = i % N + k / 2, z = fl(i / N) + j / 2, q = (z * G + x) * 2; P.array[o * 3] = x; P.array[o * 3 + 1] = hoch(x, z); P.array[o * 3 + 2] = z; D.array[o] = dichte[q]; B.array[o] = beginn[q]; } for (const [a, s] of [[P, 3], [D, 1], [B, 1]]) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(9, o) * s); a.needsUpdate = true; } this.mesh.geometry.setDrawRange(0, Math.max(3, K.length * 24)); this.n = K.length;
  }
  dispose() { this.mesh.geometry.dispose(); this.mat.dispose(); }
}

export class Modul {
  constructor(c) {
    const w = this.w = c.world, N = this.N = w.N, S = N * N; this.c = c; this.nb = Math.ceil(N / BS); this.F = new Feder();
    this.D = new Float32Array(S * 4); for (let i = 0; i < S; i++) { this.D[i * 4 + 2] = -1e6; this.D[i * 4 + 3] = SINKEN; } this.T = new THREE.DataTexture(this.D, N, N, THREE.RGBAFormat, THREE.FloatType); this.T.needsUpdate = true;
    this.S = new Float32Array(S); this.v = new Uint8Array(S); this.K = new Uint8Array(S); this.bel = new Uint8Array(S); this.uT = uniform(-1e5); this.gi = new Int32Array((BS * RA + 1) ** 2);
    this.B = Array.from({ length: this.nb * this.nb }, (_, k) => ({ k, n: 0, m: 0, v0: 0, platz: 0, idx: null, neu: 0 })); this.warte = []; this.spaeter = []; this.besitz = new Map(); this.herr = new Int8Array(S).fill(-1); this.bauten = []; this.takt = 0; this.bilder = 0; this.stats = { bloecke: 0, ms: 0, schlimmst: 0 };
    this.mat = material(this.T, this.uT, N); this.topf = new Topf(this.mat, c.root); this.art = new Uint16Array(S); this.zu = []; this.saumListe = []; this.saumAlt = []; this.blenden = []; this.staub = new Uint8Array(S); this.korn = new Uint8Array(S); for (let i = 0; i < S; i++) this.korn[i] = hash2(i % N, fl(i / N), 651) * 256; this.dichte = new Float32Array((2 * N + 1) ** 2); this.beginn = new Float32Array((2 * N + 1) ** 2); this.schleier = new Schleier(c.root, this.uT); this.warmlaufen(); this.abgleich(0, 0, N - 1, N - 1, 0, false); this.ruinen(); this.abarbeiten(1e9); this.saum();
  }

  // ---------- Welt lesen ----------
  boden(x, z) { // Gelände ohne Schutt: das Höhere aus gezeichneter Fläche (vier Dreiecke je Kachel) und Rechenfläche der Figuren (zwei Dreiecke)
    const N = this.N, h = this.w.h, a0 = cl(fl(x), 0, N - 1), c0 = cl(fl(z), 0, N - 1), o = c0 * (N + 1) + a0, a = h[o], b = h[o + 1], c = h[o + N + 1], d = h[o + N + 2]; if (a === b && b === c && c === d) return a; const u = x - a0, v = z - c0, m = (a + b + c + d) / 4, X = u - 0.5, Z = v - 0.5;
    const r = u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v, g = ab(X) > ab(Z) ? (X > 0 ? m + X * (b + d - 2 * m) + Z * (d - b) : m - X * (a + c - 2 * m) + Z * (c - a)) : Z > 0 ? m + Z * (c + d - 2 * m) + X * (d - c) : m - Z * (a + b - 2 * m) + X * (b - a); return r > g ? r : g;
  }
  hoehe(x, z) { // Schutthöhe im Ziel, setzt nebenbei das Gefälle gx, gz
    const N = this.N, S = this.S, a = x | 0, c = z | 0; if (a < 1 || c < 1 || a >= N - 1 || c >= N - 1) { this.gx = this.gz = 0; return 0; } const f = x - a - 0.5, g = z - c - 0.5, x0 = 0.5 * (0.5 - f) * (0.5 - f), x1 = 0.75 - f * f, x2 = 0.5 * (0.5 + f) * (0.5 + f), z0 = 0.5 * (0.5 - g) * (0.5 - g), z1 = 0.75 - g * g, z2 = 0.5 * (0.5 + g) * (0.5 + g), o = c * N + a, p = o - N, q = o + N;
    const r0 = S[p - 1] * x0 + S[p] * x1 + S[p + 1] * x2, r1 = S[o - 1] * x0 + S[o] * x1 + S[o + 1] * x2, r2 = S[q - 1] * x0 + S[q] * x1 + S[q + 1] * x2, e = f - 0.5, d = -2 * f, b = f + 0.5;
    this.gx = (S[p - 1] * e + S[p] * d + S[p + 1] * b) * z0 + (S[o - 1] * e + S[o] * d + S[o + 1] * b) * z1 + (S[q - 1] * e + S[q] * d + S[q + 1] * b) * z2; this.gz = r0 * (g - 0.5) - 2 * g * r1 + r2 * (g + 0.5); return r0 * z0 + r1 * z1 + r2 * z2;
  }
  jetzt(i, T) { const D = this.D, o = i * 4, p = cl((T - D[o + 2]) / D[o + 3], 0, 1), q = D[o + 3] > 7 ? p ** SCHUB : p; return D[o] + (D[o + 1] - D[o]) * q * q * (3 - 2 * q); } // gerade sichtbare Höhe, dieselbe Kurve wie im Shader
  // Kachelbereich mit der Welt vergleichen, Höhen in die Textur geben, betroffene Blöcke vormerken. neu = frisch gefallen: wächst erst nach kurzem Verzug
  abgleich(x0, z0, x1, z1, T, bewegt = true, neu = false) {
    const { N, w, v, K, S, D, bel } = this; let ch = false, stelle = false, rand = false; x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = min(N - 1, x1); z1 = min(N - 1, z1);
    for (let z = z0; z <= z1; z++) for (let x = x0, i = z * N + x0; x <= x1; x++, i++) {
      const h = w.schutt[i], k = w.schuttK[i], b = w.wk[i] | (w.occ[i] ? 8 : 0) | (w.moat[i] === 2 ? 16 : 0); if (b !== bel[i]) { bel[i] = b; if (this.nah(x, z)) this.merke(x, z, false); } if (h === v[i] && k === K[i]) continue; const o = i * 4, alt = v[i], hoch = h > alt; if ((k ^ K[i]) & 4) stelle = true; if (min(h, alt) < 27) rand = true;
      if (bewegt) { const l = T < D[o + 2] + D[o + 3]; D[o] = this.jetzt(i, T); D[o + 1] = h * 0.01; D[o + 2] = T + (hoch && !l ? LOS : 0); D[o + 3] = hoch ? DAUER : SINKEN; } else { D[o] = D[o + 1] = h * 0.01; D[o + 2] = -1e6; }
      if (!h !== !alt || k !== K[i] || hoch || neu) this.merke(x, z, hoch); v[i] = h; K[i] = k; S[i] = h * 0.01; if (!h) this.herr[i] = -1; ch = true;
    }
    if (ch) this.T.needsUpdate = true; if (rand) this.saumFaellig = true; if (neu) for (const r of this.bauten) if (r.x - 3 <= x1 && r.x + r.w + 3 >= x0 && r.z - 3 <= z1 && r.z + r.d + 3 >= z0) { r.frisch = true; stelle = true; } if (stelle) this.neuRuinen = true; return ch;
  }
  merke(x, z, eilig) { for (let b = fl(Math.max(0, z - 2) / BS); b <= fl(min(this.N - 1, z + 2) / BS); b++) for (let a = fl(Math.max(0, x - 2) / BS); a <= fl(min(this.N - 1, x + 2) / BS); a++) this.block(b * this.nb + a, eilig); }
  block(k, eilig) { const B = this.B[k]; if (B.neu === 2 || (B.neu && !eilig)) return; if (B.neu) this.spaeter.splice(this.spaeter.indexOf(B), 1); B.neu = eilig ? 2 : 1; (eilig ? this.warte : this.spaeter).push(B); }
  // Vorgemerkte Blöcke bauen: Frisches sofort, höchstens ms je Bild; bloß Eingesunkenes nach und nach
  abarbeiten(ms) {
    const t0 = performance.now(), L = this.stats; if (this.neuRuinen) { this.neuRuinen = false; this.ruinen(); }
    do { const B = this.warte.shift() || (this.takt % 8 === 0 || ms > 1e3 ? this.spaeter.shift() : null); if (!B) break; B.neu = 0; const t = performance.now(); this.baue(B); L.ms = performance.now() - t; L.schlimmst = Math.max(L.schlimmst, L.ms); L.bloecke++; } while (performance.now() - t0 < ms); if (this.topf.offen) this.topf.liste(); this.topf.mesh.visible = this.topf.m > 0 || this.bilder < 40; this.schleier.mesh.visible = this.schleier.n > 0 || this.bilder < 40;
  }

  // ---------- Schnittstelle der Bausteine ----------
  event(e) {
    const T = this.w.t; if (e.k === 'baufall') { const b = e.b; this.besitz.set([b.x, b.z, b.w, b.d].join(), b.pl); for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) this.herr[z * this.N + x] = b.pl; this.bodenMerken(b.x, b.z, b.x + b.w, b.z + b.d, T); } else if (e.k === 'mauerfall') { this.herr[e.z * this.N + e.x] = e.pl; this.bodenMerken(e.x, e.z, e.x + 1, e.z + 1, T); } else if (e.k === 'schutt') { const [a, b, c, d] = e.r; this.abgleich(a, b, c, d, T, true, !!e.neu); if (!e.neu) this.merke((a + c) >> 1, (b + d) >> 1, false); } else if (e.k === 'terrain') { const [a, b, c, d] = e.r; for (const B of this.topf.L) { const x = B.k % this.nb * BS, z = fl(B.k / this.nb) * BS; if (x <= c + 1 && x + BS >= a - 1 && z <= d + 1 && z + BS >= b - 1) this.block(B.k, true); } } else if (e.k === 'fx' && e.id === 'collapse') this.spur = 2;
    return false;
  }
  altespur() { // Der Standardeinsturz (Fx) legt eine flache Steinspur auf den Boden. Die läge jetzt als Netz über dem Berg
    const d = this.c.stage?.fx?.dec, A = d?.at?.[3], p = d?.at?.[0]; if (!A || !p) return; let n = 0; for (let q = 0; q < A.count; q++) if (A.array[q * 4] === 5 && A.array[q * 4 + 2] > 0 && this.nah(p.array[q * 3], p.array[q * 3 + 2])) { A.array[q * 4 + 2] = 0; n++; } if (n) { A.clearUpdateRanges(); A.needsUpdate = true; }
  }
  nah(x, z) { const N = this.N; for (let b = -3; b < 4; b++) for (let a = -3; a < 4; a++) { const X = fl(x) + a, Z = fl(z) + b; if (X >= 0 && Z >= 0 && X < N && Z < N && this.v[Z * N + X]) return true; } return false; }
  // Saum: Erde und Staub rings um den Fuß. Statt einer eigenen Fläche bekommt die Pfadkarte des Geländes höhere Werte, dann passt der Boden dazu und die Halme verschwinden
  saum() {
    const { N, v, K } = this, A = this.staub, G = 2 * N + 1, Y = this.dichte, Z = this.beginn; this.saumFaellig = false; this.saumAlt.push(...this.saumListe); A.fill(0); Y.fill(0); this.saumListe = [];
    for (let i = 0; i < N * N; i++) if (v[i]) {
      const x = i % N, z = fl(i / N), k = stufig(2, 26, v[i]), stein = K[i] & 2 && !this.bauweise(x, z, i)?.holz, weit = stein ? 3 : 2, t0 = this.D[i * 4 + 2] - LOS; for (let b = -weit; b <= weit; b++) for (let a = -weit; a <= weit; a++) { const X = x + a, Z2 = z + b, e = a * a + b * b; if (X < 0 || Z2 < 0 || X >= N || Z2 >= N || e > (weit + 0.2) ** 2) continue; const j = Z2 * N + X, t = k * (e < 2.3 ? 200 : e < 5.3 ? 82 + this.korn[j] * 0.31 : 14 + this.korn[j] * 0.23); if (t > A[j]) { if (!A[j]) this.saumListe.push(j); A[j] = t; } }
      for (let b = -4; b < 7; b++) for (let a = -4; a < 7; a++) { const X = 2 * x + a, Z2 = 2 * z + b; if (X < 0 || Z2 < 0 || X >= G || Z2 >= G) continue; const g = (stein ? 1 : 0.5) * k * stufig(2.7, 0.7, hypot(a - 1, b - 1) / 2), j = Z2 * G + X; if (g > Y[j]) { Y[j] = g; Z[j] = t0; } }
    }
    this.schleier.netz(this.saumListe.filter(j => A[j] > 50), N, G, (x, z) => this.boden(x, z) + 0.012, Y, Z);
    for (const p of this.c.stage?.flora?.props || []) if (p.name === 'herb' || p.name === 'fern') { const x = fl(p.x), z = fl(p.z), a = x >= 0 && z >= 0 && x < N && z < N ? A[z * N + x] : 0; if (a > 60) { p.s0 ??= p.s; p.s = 0; } else if (p.s0 !== undefined) { p.s = p.s0; delete p.s0; } } // Kräuter dort ausblenden, die Flora merkt es an der Versionsnummer
    this.saumNeu = true;
  }
  // Boden vor dem Fall merken: Die Erde soll erst mit dem Aufschlag hervorkommen, nicht schon beim ersten Knacken
  bodenMerken(x0, z0, x1, z1, T) { const L = this.c.stage?.terrain?.land; if (!L) return; const { N } = this, M = []; for (let z = Math.max(0, z0 - 6); z < min(N, z1 + 6); z++) for (let x = Math.max(0, x0 - 6); x < min(N, x1 + 6); x++) { const j = z * N + x; M.push(j, L.wQ[((z + L.M) * L.E + x + L.M) * 4]); } this.blenden.push({ t: T, M }); }
  saumLegen(T) { // läuft nach dem Gelände: Was es zurückgesetzt hat, wird hier wieder angehoben
    const L = this.c.stage?.terrain?.land, G = this.blenden; if (!L || (L.version === this.saumStand && !this.saumNeu && !G.length)) return; const { N, w } = this, E = L.E, W = L.wQ, A = this.staub, ort = j => ((fl(j / N) + L.M) * E + j % N + L.M) * 4, grund = (j, k) => Math.max(w.trail[j], L.road[k >> 2]); let ch = false;
    if (this.saumNeu && this.saumAlt.length) { for (const j of this.saumAlt) { const k = ort(j), b = grund(j, k); if (W[k] !== b) { W[k] = b; ch = true; } } this.saumAlt.length = 0; } this.saumNeu = false;
    for (const j of this.saumListe) { const k = ort(j); if (W[k] < A[j]) { W[k] = A[j]; ch = true; } } if (ch) { L.wTex.needsUpdate = true; L.version++; } this.saumStand = L.version;
    for (let q = G.length - 1; q >= 0; q--) { const { t, M } = G[q], f = stufig(6, 13, T - t); for (let e = 0; e < M.length; e += 2) { const j = M[e], k = ort(j), z = Math.max(grund(j, k), A[j]); W[k] = min(W[k], M[e + 1] + (Math.max(z, M[e + 1]) - M[e + 1]) * f); if (f >= 1) W[k] = z; } L.wTex.needsUpdate = true; if (f >= 1) G.splice(q, 1); }
  }
  update(dt, T) {
    this.uT.value = T; this.bilder++; if (this.takt++ % 20 === 0) this.abgleich(0, 0, this.N - 1, this.N - 1, T); if (this.warte.length || this.spaeter.length || this.neuRuinen || this.bilder === 40) this.abarbeiten(1.5); if (this.spur && !--this.spur) this.altespur(); if (this.saumFaellig) this.saum(); this.saumLegen(T);
  }
  dispose() { this.topf.mesh.geometry.dispose(); this.mat.dispose(); this.T.dispose(); this.schleier.dispose(); }

  // ---------- Block bauen ----------
  baue(B) { this.zeichne(B.k); if (this.F.n || B.n) this.topf.setze(B, this.F); }
  zeichne(k) {
    const F = this.F, N = this.N, bx = (k % this.nb) * BS, bz = fl(k / this.nb) * BS; F.leeren(); this.gi.fill(-1); this.x0 = bx; this.z0 = bz;
    for (let z = bz; z < min(N, bz + BS); z++) for (let x = bx; x < min(N, bx + BS); x++) { const i = z * N + x; let da = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a, Z = z + b; if (X >= 0 && Z >= 0 && X < N && Z < N && this.v[Z * N + X]) da = 1; } if (!da) continue; this.graben = false; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (this.w.moat[i + b * N + a] === 2) this.graben = true; this.kern = ((this.v[i] ? this.K[i] : this.nachbar(i)) & 3) === 1 ? C.spreu : C.splitt; F.stoff = this.kern === C.splitt ? this.bauweise(x, z, i) : null; if (F.stoff) this.kern = F.stoff.splitt; this.haut(x, z, i); this.steine(x, z, i); }
    for (const r of this.bauten) if (r.block === k) this.stumpf(r);
  }
  // Bauweise der Mauer, von der der Schutt stammt. Der Bauherr kommt aus den Ereignissen, für Verstreutes und nach dem Laden aus der Nachbarschaft
  bauweise(x, z, i) {
    const { N, w, herr } = this; let h = herr[i]; if (h < 0) { let best = 1e9; for (let b = -4; b < 5; b++) for (let a = -4; a < 5; a++) { const X = x + a, Z = z + b, e = a * a + b * b; if (X >= 0 && Z >= 0 && X < N && Z < N && e < best && herr[Z * N + X] >= 0 && this.K[Z * N + X] & 4) { best = e; h = herr[Z * N + X]; } } if (h < 0) h = this.nachbarherr(x + 0.5, z + 0.5); if (this.v[i]) herr[i] = h; }
    return STOFF[w.pl[h]?.bauweise] || null;
  }
  // Beim Laden ein paar erfundene Trümmer durchrechnen: Dann ist der Code übersetzt, bevor im Kampf die erste Mauer fällt
  warmlaufen() {
    const { N, v, K, S, w, herr } = this, n = N * N, leer = () => new Uint8Array(n), m = (N >> 4) * BS; this.w = { N, h: new Float32Array((N + 1) * (N + 1)), wk: leer(), occ: leer(), moat: leer(), wown: new Int8Array(n), pl: [], bld: () => null }; this.v = leer(); this.K = leer(); this.S = new Float32Array(n); this.herr = new Int8Array(n).fill(-1);
    for (let z = -1; z < 7; z++) for (let x = -1; x < 14; x++) { const i = (m + z) * N + m + x, t = z > 0 && z < 5 && x > 0 && x < 5, h = z > 0 && z < 5 && x > 7 && x < 11; this.v[i] = t || z === 3 ? 120 : 40; this.K[i] = (x > 6 ? 1 : 2) | (t || h || z === 3 ? 4 : 0); this.S[i] = this.v[i] * 0.01; } this.ruinen(); this.warte.length = 0; for (const B of this.B) B.neu = 0;
    const k = (m / BS) * (this.nb + 1); for (let q = 0; q < 9; q++) for (const e of [0, 1, this.nb]) this.zeichne(k + e); Object.assign(this, { v, K, S, w, herr, bauten: [], art: new Uint16Array(n) }); this.F.leeren();
  }
  // 1. geschlossene Haut aus Splitt und Staub, liegt überall eine Spur unter der Trittfläche und taucht am Rand unter den Boden: kein Flackern
  hautEcke(gx, gz) {
    const k = (gz - this.z0 * RA) * (BS * RA + 1) + gx - this.x0 * RA; let q = this.gi[k]; if (q >= 0) return q; const F = this.F, r = hash2(gx, gz, 601), s = hash2(gx, gz, 602), t = hash2(gx, gz, 603); let x = gx / RA, z = gz / RA, h = this.hoehe(x, z); if (h > 0.12) { x += (r - 0.5) * 0.12; z += (s - 0.5) * 0.12; h = this.hoehe(x, z); }
    const f = vnoise(x * 1.1, z * 1.1, 621), e = stufig(0.04, 0.34, h), c = misch(F.stoff?.holz ? F.stoff.fuss : C.fuss, this.kern, e), k2 = 0.78 + 0.14 * t + 0.18 * f, nx = (s - 0.5) * 0.34, nz = (r - 0.5) * 0.34, l = 1 / hypot(nx, 1, nz); F.platz(1); F.ton(c, LAY.SOIL).sitz(x, z, -2); q = F.n; F.ecke(x, this.boden(x, z) - 0.07 + (t - 0.5) * 0.03 - (this.graben ? this.boeschung(gx / RA, gz / RA) : 0), z, nx * l, l, nz * l, x * 1.1, z * 1.1, k2, 0.72); return (this.gi[k] = q);
  }
  boeschung(x, z) { const { w, N } = this, m = (a, b) => w.moat[fl(z + b) * N + fl(x + a)] === 2, e = 0.01; if (!(m(-e, -e) && m(e, -e) && m(-e, e) && m(e, e))) return 0; const d = 0.27; return m(-d, 0) && m(d, 0) && m(0, -d) && m(0, d) ? 1.1 : 0.82; }
  haut(x, z) {
    const F = this.F; for (let j = 0; j < RA; j++) for (let k = 0; k < RA; k++) {
      const X = x * RA + k, Z = z * RA + j; if (this.hoehe((X + 0.5) / RA, (Z + 0.5) / RA) < 0.012) continue; F.platz(8); const a = this.hautEcke(X, Z), b = this.hautEcke(X, Z + 1), c = this.hautEcke(X + 1, Z + 1), d = this.hautEcke(X + 1, Z); let q = F.m; const J = F.i;
      if (hash2(X, Z, 604) < 0.5) { J[q++] = a; J[q++] = b; J[q++] = c; J[q++] = a; J[q++] = c; J[q++] = d; } else { J[q++] = a; J[q++] = b; J[q++] = d; J[q++] = b; J[q++] = c; J[q++] = d; } F.m = q; }
  }
  // Lage so einstellen, dass die höchste Stelle der Oberseite genau um "ragt" über die Trittfläche kommt. Liefert y des Mittelpunkts über dem Schutt am Anker. hang = wie weit der Körper dem Hang folgt (1 = angelegt)
  setze(x, z, hx, hy, hz, gier, kipp, um, ragt, hang) {
    const h = this.hoehe(x, z), gx = this.gx, gz = this.gz, y = this.boden(x, z), fein = hx > 0.17, dt = hx > 0.27 ? 1 : 2; lage(gier, (gx + this.ex) * hang, (gz + this.ez) * hang, kipp, um); let m = -9;
    for (let a = -1; a < 2; a += dt) for (let b = -1; b < 2; b += dt) { const ex = R[0] * a * hx + R[3] * hy + R[6] * b * hz, ez = R[2] * a * hx + R[5] * hy + R[8] * b * hz, d = R[1] * a * hx + R[4] * hy + R[7] * b * hz - (fein ? this.hoehe(x + ex, z + ez) - h + this.boden(x + ex, z + ez) - y : (gx + this.ex) * ex + (gz + this.ez) * ez); if (d > m) m = d; if (a && b) TIEF[b > 0 ? (a < 0 ? 0 : 1) : a > 0 ? 2 : 3] = d; } for (let k = 0; k < 4; k++) TIEF[k] += ragt - m; return y + ragt - m;
  }
  stein(x, z, hx, hy, hz, gier, kipp, um, ragt, j, sd, s, frisch, hang = 0.35, q = -1) { const y = this.setze(x, z, hx, hy, hz, gier, kipp, um, ragt, hang); this.F.sitz(x, z, q, s, hy * 2 + 0.14).quader(x, y, z, hx, hy, hz, j, sd, frisch); TIEF.fill(9); }
  sperre(x, z, hx, hz, gier) { this.zu.push(x, z, cs(gier), -sn(gier), hx, hz); } // Grundriss eines großen Teils: hier liegen keine kleinen Steine
  frei(x, z, r) { const L = this.zu; for (let q = 0; q < L.length; q += 6) { const a = x - L[q], b = z - L[q + 1]; if (ab(a * L[q + 2] + b * L[q + 3]) < L[q + 4] + r && ab(b * L[q + 2] - a * L[q + 3]) < L[q + 5] + r) return false; } return true; }
  offen(x, z) { const w = this.w, N = this.N, a = fl(x), b = fl(z); if (a < 1 || b < 1 || a >= N - 1 || b >= N - 1) return false; const i = b * N + a; return !w.occ[i] && !w.wk[i] && w.moat[i] !== 2; }
  // Holz liegt auf der Fläche: beide Enden folgen dem Schutt für sich, die Mitte ragt höchstens um "ragt" heraus. Beim Holzwall liegen die Stämme obenauf
  holz(x, z, l, gier, br, ho, n, ea, eb, sd, ragt, s, tief = 0, kohle = 0) {
    const q = this.qi, dx = cs(gier) * l / 2, dz = -sn(gier) * l / 2; if (!this.offen(x + dx, z + dz) || !this.offen(x - dx, z - dz)) return false; const ax = x - dx, az = z - dz, bx = x + dx, bz = z + dz, ha = this.hoehe(ax, az), hb = this.hoehe(bx, bz), ya = this.boden(ax, az), yb = this.boden(bx, bz); let m = -9, u = 9; const auf = this.F.stoff?.holz;
    for (let k = 0; k <= 6; k++) { const t = k / 6, X = ax + (bx - ax) * t, Z = az + (bz - az) * t; const f = (ha + ya) * (1 - t) + (hb + yb) * t - this.hoehe(X, Z) - this.boden(X, Z); m = Math.max(m, f); u = Math.min(u, f); } if (auf) m = m * 0.35 + u * 0.65; const o = ragt - m - ho;
    this.F.stab(ax, ya + o - tief, az, bx, yb + o, bz, br, ho, n, [ax, az, q, s, ho * 2 + 0.12], [bx, bz, q, s, ho * 2 + 0.12], ea, eb, sd, (hash2(sd, 5, 663) - 0.5) * (n > 4 ? 3 : 0.7), C.logPale, kohle); return true;
  }
  // Verlauf der Mauer an dieser Kachel: 0 längs x, 1 längs z, -1 unklar
  zug(x, z) { const { N, w, K, v } = this, i = z * N + x, m = j => w.wk[j] > 0 || w.occ[j] > 0 || (v[j] && K[j] & 4) ? 1 : 0, a = m(i - 1) + m(i + 1), b = m(i - N) + m(i + N); return a > b ? 0 : b > a ? 1 : -1; }
  steine(x, z, i) {
    const N = this.N, h = this.w.h, o = z * (N + 1) + x; if (this.w.occ[i] || this.w.wk[i] > 1 || this.w.moat[i] === 2) return; this.ex = (h[o + 1] + h[o + N + 2] - h[o] - h[o + N + 1]) / 2; this.ez = (h[o + N + 1] + h[o + N + 2] - h[o] - h[o + 1]) / 2; this.zu = []; this.qi = i; const k = this.v[i] ? this.K[i] : this.nachbar(i), bruch = this.v[i] && k & 4, bau = this.bauten[this.art[i] - 1] || null, art = !!bau;
    if ((k & 3) === 1 || this.F.stoff?.holz) { this.holzkachel(x, z, i, bruch, bau); return; } const r = (q, s) => hash2(x * 64 + q, z, s); this.F.dunkel(0.55, 0.95);
    if (bruch) { this.brocken(x, z, r, art); if (!art) this.sockel(x, z, r); this.gebaelk(x, z, i, r, bau); this.streu(x, z, i, r, art ? 0.24 : 0.72); } this.quaderlage(x, z, r, 6); this.bruchstein(x, z, r, 14);
  }
  nachbar(i) { const N = this.N; let b = 0, k = 2; for (const d of [1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1]) if (this.v[i + d] > b) { b = this.v[i + d]; k = this.K[i + d] & 3; } return k; }
  // 2. Quader der Verblendung, halb begraben: am Hang quer zum Gefälle und fast waagerecht, so entstehen Stufen aus Licht und Schatten
  quaderlage(x, z, r, n) {
    const PX = [0.25, 0.75, 0.27, 0.73, 0.5, 0.02], PZ = [0.26, 0.73, 0.75, 0.25, 0.5, 0.5], F = this.F; for (let q = 0; q < n; q++) {
      const px = x + PX[q] + (r(q, 611) - 0.5) * 0.26, pz = z + PZ[q] + (r(q, 612) - 0.5) * 0.26, s = 0.06 + 0.09 * ((q + fl(r(9, 613) * 6)) % 6) + 0.06 * r(q, 614); if (this.hoehe(px, pz) < s) continue; const gx = this.gx, gz = this.gz, g = hypot(gx, gz); if (!this.frei(px, pz, 0.1)) continue; const t = r(q, 615), eck = r(q, 627) < 0.1 ? 1.35 : 1, gier = g > 0.25 && r(q, 626) < 0.75 ? Math.atan2(-gx, -gz) + (r(q, 620) - 0.5) * 1.1 : r(q, 620) * PI, hx = (0.2 + 0.07 * r(q, 617)) * eck, hz = (0.125 + 0.03 * r(q, 619)) * (eck > 1 ? 1.15 : 1);
      F.ton(eck > 1 ? C.cap : t < 0.55 ? C.stone : t < 0.8 ? C.warm : t < 0.93 ? C.grey : C.cap, LAY.PLAIN, 0.9 + 0.24 * r(q, 616)); this.stein(px, pz, hx, 0.13 + 0.025 * r(q, 618), hz, gier, 0.12 + (g > 0.25 ? 0.22 : 0.42) * r(q, 621), r(q, 622) * 2 * PI, 0.075 + 0.02 * r(q, 623), 0.1, x * 640 + z * 7 + q * 9, s, r(q, 624) < 0.45 ? fl(r(q, 625) * 4) : -1); this.sperre(px, pz, hx * 0.8, hz * 0.8, gier); }
  }
  // 3. Bruchstein, am Fuß dazu feiner Splitt
  bruchstein(x, z, r, n) {
    const F = this.F; for (let q = 0; q < n; q++) {
      const px = x + ((q % 4) + 0.5 + (r(q, 631) - 0.5) * 0.9) / 4, pz = z + (fl(q / 4) % 4 + 0.5 + (r(q, 632) - 0.5) * 0.9) / 4, s = 0.02 + 0.34 * r(q, 633) ** 1.8; if (this.hoehe(px, pz) < s || !this.frei(px, pz, 0.03)) continue; const t = r(q, 634);
      F.ton(t < 0.34 ? C.core : t < 0.62 ? C.stone : t < 0.78 ? C.plinth : t < 0.92 ? C.warm : C.pale, LAY.PLAIN, 0.8 + 0.3 * r(q, 635)); this.stein(px, pz, 0.08 + 0.05 * r(q, 636), 0.06 + 0.03 * r(q, 637), 0.065 + 0.04 * r(q, 638), r(q, 639) * PI, 0.1 + 0.4 * r(q, 640), r(q, 641) * 2 * PI, 0.03 + 0.05 * r(q, 642), 0.5, x * 641 + z * 11 + q * 9, s, -1); }
    for (let q = 0; q < 6; q++) { const px = x + r(q, 643), pz = z + r(q, 644), h = this.hoehe(px, pz); if (h < 0.035 || h > 0.4 || !this.frei(px, pz, 0.02)) continue; const e = 0.03 + 0.035 * r(q, 645); F.ton(r(q, 646) < 0.5 ? C.stone : C.core, LAY.PLAIN, 0.85 + 0.3 * r(q, 647)); this.stein(px, pz, e * 1.3, e * 0.8, e, r(q, 648) * PI, 0.3, r(q, 649) * 6, 0.03, 0.6, x * 97 + z * 13 + q, 0.02, -1); }
  }
  // Große Stücke: ein Brocken Mauerwerk, dessen Quader noch im Verband sitzen, oder eine umgestürzte Zinne mit Schießspalt und Abdeckplatte
  brocken(x, z, r, art) {
    const F = this.F, t = r(20, 671), px = x + 0.5 + (r(20, 672) - 0.5) * 0.3, pz = z + 0.5 + (r(20, 673) - 0.5) * 0.3; if (t > 0.54) return; this.hoehe(px, pz); const g = hypot(this.gx, this.gz), gier = g > 0.3 ? Math.atan2(-this.gx, -this.gz) + (r(20, 674) - 0.5) * 0.9 : r(20, 674) * PI, sd = x * 77 + z * 31;
    if (t < 0.28) { // jeder Quader folgt der Fläche für sich, Richtung und Fugen bleiben gemeinsam
      const c = cs(gier), e = -sn(gier); for (let q = 0; q < 7; q++) { const reihe = fl(q / 3), a = [-0.5, 0, 0.5, -0.25, 0.25, 0.75, 0][q] - 0.1, b2 = (reihe - 1) * 0.285, f = r(q, 677), X = px + c * a - e * b2, Z = pz + e * a + c * b2; if (f < [0.3, 0, 0.35, 0, 0.12, 0.7, 0.4][q] || this.hoehe(X, Z) < 0.3) continue; const g2 = r(q, 678), schief = f < 0.4 ? 1 : 0;
        F.ton(g2 < 0.6 ? C.stone : g2 < 0.85 ? C.warm : C.grey, LAY.PLAIN, 0.95 + 0.17 * f); this.stein(X, Z, 0.237, 0.14, 0.132, gier + schief * (g2 - 0.5) * 0.3, 0.03 + 0.09 * schief, f * 6.28, 0.09 - 0.02 * g2, 0.04, sd + q, 0.25, -1, 0.92); this.sperre(X, Z, 0.23, 0.13, gier); }
    } else {
      const y = this.setze(px, pz, 0.28, 0.1, 0.27, gier, 0.08 + 0.2 * r(20, 675), r(20, 676) * 6.28, 0.09, 0.85); TIEF.fill(9); F.sitz(px, pz, -1, 0.25, 0.34); F.ton(C.stone, LAY.PLAIN, 1 + 0.1 * r(20, 679)).quader(px, y, pz, 0.27, 0.1, 0.21, 0.04, sd, 2); this.sperre(px, pz, 0.3, 0.27, gier); const b = 0.245; F.ton(C.cap, LAY.PLAIN, 1.12).quader(px + R[6] * b, y + R[7] * b, pz + R[8] * b, 0.31, 0.128, 0.034, 0.05, sd + 1);
      const q = (a, c) => [px + R[0] * a + R[3] * 0.106 + R[6] * c, y + R[1] * a + R[4] * 0.106 + R[7] * c, pz + R[2] * a + R[5] * 0.106 + R[8] * c]; F.ton(C.crack, LAY.PLAIN, 0.5).vier(...q(-0.032, 0.17), ...q(0.032, 0.17), ...q(0.028, -0.16), ...q(-0.028, -0.16));
    } void art;
  }
  // Der Sockel der alten Mauer bleibt als zerbrochener Streifen in einer Linie liegen: Man sieht noch, wo sie stand
  sockel(x, z, r) {
    const d = this.zug(x, z); if (d < 0) return; const F = this.F; for (let q = 0; q < 6; q++) { if (r(q, 681) < 0.22) continue; const l = (q % 3 + 0.5) / 3 + (r(q, 682) - 0.5) * 0.08, a = (q < 3 ? 0.03 : 0.97) + (r(q, 683) - 0.5) * 0.09, px = d ? x + a : x + l, pz = d ? z + l : z + a, gier = (d ? PI / 2 : 0) + (r(q, 684) - 0.5) * 0.34; if (this.hoehe(px, pz) < 0.04 || !this.frei(px, pz, 0.1)) continue; F.ton(C.plinth, LAY.PLAIN, 0.86 + 0.24 * r(q, 685)); this.stein(px, pz, 0.15 + 0.05 * r(q, 686), 0.13, 0.1, gier, 0.06 + 0.12 * r(q, 687), r(q, 688) * 6.28, 0.09, 0.12, x * 55 + z * 17 + q, 0.04, -1, 0.15); this.sperre(px, pz, 0.15, 0.09, gier); }
  }
  // 4. Balken und Bohlen vom Wehrgang, bei Bauten auch Dachteile
  gebaelk(x, z, i, r, bau) {
    const F = this.F, sd = x * 131 + z * 29; if (r(30, 691) < 0.5) { F.ton(C.beam, LAY.TIMBER, 0.95 + 0.3 * r(30, 692)); this.holz(x + r(30, 693), z + r(30, 694), 0.8 + 0.8 * r(30, 695), r(30, 696) * PI, 0.055, 0.055, 4, 2, r(30, 697) < 0.5 ? 0 : 2, sd, 0.085, 0.12, 0.12 * r(30, 698)); }
    for (let q = 0; q < 2; q++) if (r(31 + q, 691) < 0.42) { F.ton(r(31 + q, 692) < 0.4 ? C.boardGrey : C.board, LAY.TIMBER, 0.95 + 0.25 * r(31 + q, 693)); this.holz(x + r(31 + q, 694), z + r(31 + q, 695), 0.6 + 0.6 * r(31 + q, 696), r(31 + q, 697) * PI, 0.095, 0.02, 4, 2, 0, sd + q, 0.085, 0.1, 0.07 * r(31 + q, 698)); }
    if (bau && r(34, 691) < 0.15) this.dachstueck(x + 0.5, z + 0.5, r, F.stoff ? 'ziegel' : BAU[bau.typ].dach, sd);
  }
  dachstueck(px, pz, r, dach, sd) { // Bretter mit Deckung, am Rand verschieden weit abgebrochen
    if (!this.frei(px, pz, 0.2)) return; const F = this.F, gier = r(35, 701) * PI, y = this.setze(px, pz, 0.46, 0.03, 0.36, gier, 0.06 * r(35, 702), 1, 0.092, 0.95); TIEF.fill(9); const lay = { schiefer: LAY.SLATE, schindel: LAY.SHINGLE, ziegel: LAY.TILE, stroh: LAY.THATCH }[dach]; F.sitz(px, pz, -1, 0.2, 0.3); this.sperre(px, pz, 0.42, 0.34, gier);
    for (let q = 0; q < 4; q++) { const l = 0.3 + 0.17 * r(q, 703), a = (r(q, 704) - 0.5) * 0.24, b = -0.27 + q * 0.18; F.ton(C.board, LAY.TIMBER, 0.7).quader(px + R[0] * a + R[6] * b - R[3] * 0.03, y + R[1] * a + R[7] * b - R[4] * 0.03, pz + R[2] * a + R[8] * b - R[5] * 0.03, l + 0.05, 0.02, 0.084, 0, sd + q); F.ton(C[dach], lay, 0.92 + 0.2 * r(q, 705)).quader(px + R[0] * a + R[6] * b, y + R[1] * a + R[7] * b, pz + R[2] * a + R[8] * b, l, 0.018, 0.09, 0, sd + q); }
  }
  // Einzelne Brocken weiter draußen im Feld. Ihre Quellkachel bestimmt, wann sie erscheinen und wann sie weggeräumt sind
  streu(x, z, i, r, p) {
    const F = this.F, ex = this.ex, ez = this.ez; for (let q = 0; q < 4; q++) { if (r(40 + q, 711) > p) continue; const a = r(40 + q, 712) * 6.283, e = 1.5 + 1.5 * r(40 + q, 713), px = x + 0.5 + cs(a) * e, pz = z + 0.5 + sn(a) * e; if (!this.offen(px, pz) || this.hoehe(px, pz) > 0.16 || !this.offen(px + 0.25, pz) || !this.offen(px - 0.25, pz) || !this.offen(px, pz + 0.25) || !this.offen(px, pz - 0.25)) continue; const gross = r(40 + q, 714) < 0.45, t = r(40 + q, 715), k = r(40 + q, 716); this.ex = this.boden(px + 0.5, pz) - this.boden(px - 0.5, pz); this.ez = this.boden(px, pz + 0.5) - this.boden(px, pz - 0.5);
      F.ton(t < 0.5 ? C.stone : t < 0.75 ? C.warm : C.core, LAY.PLAIN, 0.88 + 0.2 * k); if (gross) this.stein(px, pz, 0.2 + 0.05 * k, 0.13, 0.13, r(40 + q, 717) * PI, 0.12 + 0.3 * k, r(40 + q, 718) * 6.28, 0.17, 0.1, x * 67 + z * 3 + q, 0.2 + 0.2 * k, k < 0.5 ? 2 : -1, 1, i); else this.stein(px, pz, 0.08 + 0.06 * k, 0.07 + 0.03 * k, 0.07 + 0.05 * k, r(40 + q, 717) * PI, 0.2, 2, 0.085, 0.5, x * 67 + z * 3 + q, 0.2 + 0.2 * k, -1, 1, i); } this.ex = ex; this.ez = ez;
  }
  // ---------- Holz: Pfähle kreuz und quer, helle Splitter, Kohle. Kein Stein weit und breit ----------
  holzkachel(x, z, i, bruch, bau) {
    const F = this.F, r = (q, s) => hash2(x * 64 + q, z, s), sd = x * 59 + z * 23, d = this.zug(x, z); F.dunkel(0.6, 0.95);
    if (bruch && (!bau || F.stoff)) { // Palisade: die Pfähle fallen meist quer zur alten Linie
      for (let q = 0; q < 5; q++) { const k = r(q, 721), gier = (d === 1 ? 0 : PI / 2) + (k < 0.68 ? (r(q, 722) - 0.5) * 1.2 : r(q, 722) * PI), l = (1.35 + 0.75 * r(q, 723)) * (F.stoff ? 0.72 : 1), px = x + (q + 0.5) / 5 + (r(q, 724) - 0.5) * 0.3, pz = z + 0.5 + (r(q, 725) - 0.5) * 0.7, brand = r(q, 726) < 0.2 ? 0.9 : 0; F.ton(r(q, 727) > 0.55 ? C.logGrey : C.log, LAY.TIMBER, 1.05 + 0.3 * r(q, 728)); const um = r(q, 729) < 0.5 ? PI : 0; if (!this.holz(d === 1 ? x + 0.5 + (pz - z - 0.5) : px, d === 1 ? z + (px - x) : pz, l, gier + um, 0.088, 0.088, 6, 2, q === 4 ? 2 : 1, sd + q * 5, 0.092 - 0.03 * r(q, 730), 0.03, 0.05 * r(q, 731), brand)) this.holz(x + 0.5, z + 0.5, 0.8, gier + um, 0.088, 0.088, 6, 2, 1, sd + q * 5, 0.09, 0.03, 0, brand); }
      if (r(8, 721) < 0.6) { const gier = (d === 1 ? PI / 2 : 0) + (r(8, 722) - 0.5) * 0.9, px = x + 0.3 + 0.4 * r(8, 723), pz = z + 0.3 + 0.4 * r(8, 724); F.ton(C.beam, LAY.TIMBER, 1.1); this.holz(px, pz, 1 + 0.5 * r(8, 725), gier, 0.04, 0.042, 4, 2, 2, sd + 91, 0.09, 0.03); } // Riegel
    } else if (bruch) this.hauskachel(x, z, i, r, sd);
    for (let q = 0; q < (bruch ? 7 : 4); q++) { const px = x + r(q, 741), pz = z + r(q, 742), h = this.hoehe(px, pz); if (h < 0.03) continue; const t = r(q, 743); if (t < 0.86) { F.ton(t < 0.6 ? C.logPale : C.board, LAY.TIMBER, 0.85 + 0.3 * r(q, 744)); this.stein(px, pz, 0.07 + 0.12 * r(q, 745), 0.012, 0.018 + 0.014 * r(q, 746), r(q, 747) * PI, 0.05 + 0.2 * r(q, 748), 1.57, 0.03 + 0.03 * r(q, 749), 0.4, sd + q, 0.03, -1, 0.9); } else { F.ton(C.char, LAY.PLAIN, 0.8 + 0.5 * r(q, 744)); this.stein(px, pz, 0.05 + 0.04 * r(q, 745), 0.04, 0.045, r(q, 747) * PI, 0.3, 2, 0.035, 0.6, sd + q, 0.03, -1); } }
  }
  // Fachwerkhaus: Balken, Bohlen, Putzplatten und ein Stück Dach
  hauskachel(x, z, i, r, sd) {
    const F = this.F, wahl = r(50, 751); if (wahl < 0.34) this.dachstueck(x + 0.5, z + 0.5, r, wahl < 0.17 ? 'stroh' : 'schindel', sd);
    for (let q = 0; q < 3; q++) { const brand = r(q, 752) < 0.4 ? 0.85 : 0; F.ton(C.beam, LAY.TIMBER, 0.95 + 0.35 * r(q, 753)); this.holz(x + r(q, 754), z + r(q, 755), 0.9 + 1.0 * r(q, 756), fl(r(q, 757) * 2) * PI / 2 + (r(q, 758) - 0.5) * 0.9, 0.055, 0.055, 4, 2, r(q, 759) < 0.5 ? 0 : 2, sd + q, 0.09, 0.05, 0.05 * r(q, 760), brand); }
    for (let q = 0; q < 4; q++) { const px = x + r(q, 761), pz = z + r(q, 762), t = r(q, 763); if (this.hoehe(px, pz) < 0.06 || !this.frei(px, pz, 0.1)) continue; if (t < 0.6) { F.ton(C.putz, LAY.PLASTER, 0.86 + 0.16 * r(q, 764)); this.stein(px, pz, 0.12 + 0.12 * r(q, 765), 0.03, 0.1 + 0.08 * r(q, 766), r(q, 767) * PI, 0.05 + 0.2 * r(q, 768), 1, 0.06, 0.5, sd + q, 0.05, -1, 0.8); } else { F.ton(C.board, LAY.TIMBER, 1); this.holz(px, pz, 0.5 + 0.5 * r(q, 765), r(q, 767) * PI, 0.09, 0.018, 4, 2, 0, sd + q, 0.08, 0.05); } }
  }

  // ---------- 5. Ruinen: Grundflächen gefallener Bauten aus den Bruchstellen lesen ----------
  // Gespeichert ist nur "hier stand etwas". Mauern sind ein oder zwei Kacheln stark, Bauten aus Stein mindestens drei, aus Holz zwei: So trennt sich beides auch dann, wenn es nebeneinander gefallen ist.
  ruinen() {
    const { N, K, v } = this, S = N * N, art = new Uint16Array(S), M = new Uint8Array(S), L = [], alt = new Map(this.bauten.map(r => [r.key, r])), neu = [], m = i => (v[i] && K[i] & 4 ? K[i] & 3 | (K[i] & 8 ? 4 : 0) : 0), feld = (i, w, d, f) => { for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) if (f(i + b * N + a) === false) return false; return true; };
    for (let i = 0; i < S; i++) if (m(i)) L.push(i); for (const i of L) { const h = m(i), n = (h & 3) === 1 ? 2 : 3; if (feld(i, n, n, j => m(j) === h)) feld(i, n, n, j => { M[j] = h; }); }
    for (const s of L) if (M[s]) { // zusammenhängende Felder, möglichst als ein Rechteck
      const h = M[s], T = [s], R = []; let x0 = N, x1 = 0, z0 = N, z1 = 0; M[s] = 0; for (let q = 0; q < T.length; q++) { const j = T[q], x = j % N, z = fl(j / N); x0 = min(x0, x); x1 = Math.max(x1, x); z0 = min(z0, z); z1 = Math.max(z1, z); for (const d of [1, -1, N, -N]) if (M[j + d] === h) { M[j + d] = 0; T.push(j + d); } }
      const w = x1 - x0 + 1, d = z1 - z0 + 1; if (T.length === w * d) R.push([x0, z0, w, d]); else { const F = new Set(T.sort((a, b) => a - b)); for (const [a, b] of (h & 3) === 1 ? [[3, 3], [2, 2]] : FORMEN) for (const j of T) if (feld(j, a, b, q => F.has(q))) { feld(j, a, b, q => { F.delete(q); }); R.push([j % N, fl(j / N), a, b]); } }
      for (const [x, z, w, d] of R) { const key = [x, z, w, d, h].join(), o = alt.get(key); neu.push(o && !o.frisch ? o : this.ruine(key, x, z, w, d, h, o)); }
    }
    neu.forEach((r, k) => feld(r.z * N + r.x, r.w, r.d, j => { art[j] = k + 1; })); const da = new Set(neu); for (const r of [...this.bauten.filter(r => !da.has(r)), ...neu.filter(r => alt.get(r.key) !== r)]) { this.block(r.block, true); this.merke(r.x, r.z, true); this.merke(r.x + r.w - 1, r.z + r.d - 1, true); this.merke(r.x + r.w - 1, r.z, true); this.merke(r.x, r.z + r.d - 1, true); } this.art = art; this.bauten = neu;
  }
  ruine(key, x, z, w, d, h, alt) {
    const N = this.N, v = this.v, cx = x + w / 2, cz = z + d / 2, r = { key, x, z, w, d, cx, cz, holz: (h & 3) === 1, quer: false, typ: alt?.typ, pl: alt?.pl, block: fl(cz / BS) * this.nb + fl(cx / BS) }; let hoch = -1; for (let b = 0; b < d; b++) for (let a = 0; a < w; a++) { const j = (z + b) * N + x + a; if (v[j] > hoch && (w < 4 || (a && b && a < w - 1 && b < d - 1))) { hoch = v[j]; r.q = j; } } // Quellkachel: sinkt ihr Schutt, ist auch der Stumpf bald weggeräumt
    if (h & 4) r.typ ||= r.holz ? 'haus' : 'steinhaus'; // ein Haus, kein Wehrbau: sonst stünde hier der Stumpf eines Turms mit Banner
    if (w === 3 && d === 3 && !r.holz && !r.typ) { const s = f => { let n = 0; for (let k = 0; k < 3; k++) n += v[f(k)]; return n; }, o = z * N + x, a = s(k => o + k * N + 1) * 2 / (s(k => o + k * N) + s(k => o + k * N + 2)), b = s(k => o + N + k) * 2 / (s(k => o + k) + s(k => o + 2 * N + k)); r.typ ||= min(a, b) < 0.66 ? 'gate1' : 'turret'; r.quer = b < a; } // die Durchfahrt liegt tiefer
    r.typ ||= r.holz ? (w * d < 5 ? 'ausguck' : 'haus') : w === 4 && d === 4 ? (this.rund(r) ? 'towerRd' : 'towerSq') : w === 6 && d === 6 ? 'towerGr' : w + d === 11 && ab(w - d) === 1 ? 'gate2' : 'steinhaus'; if (r.typ === 'gate2') r.quer = w < d;
    r.dir = this.fallseite(r); r.pl ??= this.besitz.get([x, z, w, d].join()) ?? this.nachbarherr(cx, cz); return r;
  }
  // Rund oder eckig? Beide stehen auf 4×4 Kacheln. Der Rundturm ist aber eine Spur höher, und entsprechend höher häuft schuttBau() (schutthoehe() in js/data/turmformen.js): Abstimmung über alle Kacheln, unempfindlich gegen später Dazugefallenes und gleichmäßiges Aufräumen
  rund(r) {
    const N = this.N, stimmen = t => Math.max(...schutthoehen(t).map(stimme)), stimme = T => { let best = 0; for (let ab0 = 0; ab0 < 110; ab0++) { let n = 0; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) { const x = r.x + a, z = r.z + b; if (ab(this.v[z * N + x] + ab0 - T * (0.74 + 0.13 * min(a, b, 3 - a, 3 - b)) * (0.84 + 0.32 * hash2(x, z, 505))) < 0.52) n++; } if (n > best) best = n; } return best; }; return stimmen('towerRd') >= stimmen('towerSq');
  }
  // Fallseite: dort liegt der Schutt außerhalb des Grundrisses am höchsten. Ohne klare Richtung zeigt sie ins Feld, weg vom Burgsitz
  fallseite(r) {
    const { N, w, v, K } = this; let sx = 0, sz = 0, n = 0; for (let z = r.z - 2; z < r.z + r.d + 2; z++) for (let x = r.x - 2; x < r.x + r.w + 2; x++) { const i = z * N + x, ex = Math.max(r.x - x, x - r.x - r.w + 1, 0), ez = Math.max(r.z - z, z - r.z - r.d + 1, 0), e = Math.max(ex, ez); if (!e || w.wk[i] || w.occ[i] || K[i] & 4) continue; const g = v[i] / ((e === 1 ? 0.34 : ex && ez ? 0.052 : 0.13) * (0.5 + 0.9 * hash2(x, z, 505))), ux = x + 0.5 - r.cx, uz = z + 0.5 - r.cz, l = hypot(ux, uz); sx += ux / l * g; sz += uz / l * g; n += g; }
    const l = hypot(sx, sz); if (n && l / n > 0.12) return [sx / l, sz / l]; let s = null, best = 1e9; for (const p of w.pl) { const q = hypot(p.sx - r.cx, p.sz - r.cz); if (q < best) { best = q; s = p; } } const dx = s ? r.cx - s.sx : 0, dz = s ? r.cz - s.sz : 1, m = (x, z) => w.wk[fl(z) * N + fl(x)] > 0, laengs = m(r.x - 1, r.cz) || m(r.x + r.w, r.cz), quer = m(r.cx, r.z - 1) || m(r.cx, r.z + r.d); return laengs !== quer ? (laengs ? [0, dz < 0 ? -1 : 1] : [dx < 0 ? -1 : 1, 0]) : ab(dx) > ab(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1];
  }
  nachbarherr(x, z) { const { N, w } = this; for (let e = 1; e < 9; e++) for (let b = -e; b <= e; b++) for (let a = -e; a <= e; a++) { if (Math.max(ab(a), ab(b)) !== e) continue; const X = fl(x) + a, Z = fl(z) + b; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const i = Z * N + X, o = w.occ[i] && w.bld(w.occ[i]); if (w.wown[i] >= 0) return w.wown[i]; if (o && o.pl >= 0) return o.pl; } let s = -1, best = 1e9; for (const p of w.pl) { const q = hypot(p.sx - x, p.sz - z); if (q < best) { best = q; s = p.id; } } return s; }

  // Stumpf der Außenwand: zur Fallseite offen, an den Flanken am höchsten (dort hielten ihn die Nachbarmauern), hinten niedrig. So bleibt der Weg über den Berg frei
  stumpf(r) {
    const F = this.F, B = BAU[r.typ], y0 = this.boden(r.cx, r.cz), sd = r.x * 131 + r.z * 17; this.fest = [r.cx, r.cz, r.q, r.holz ? -0.04 : r.typ === 'steinhaus' ? -0.1 : -0.3, 3.4]; F.stoff = r.holz ? null : STOFF[this.w.pl[r.pl]?.bauweise] || null; const st = F.stoff; F.sitz(...this.fest).dunkel(0.6, 1); if (r.holz) { this.pfosten(r, y0, sd); return; } if (!B) return;
    const L = saeulen(r.typ, r.w, r.d), dreh = (x, z) => (r.quer ? [z, -x] : [x, z]), dir = r.quer ? [-r.dir[1], r.dir[0]] : r.dir, A = B.r || (B.s ? B.s[0] : (r.quer ? r.d : r.w) / 2), T = B.r || (B.s ? B.s[1] : (r.quer ? r.w : r.d) / 2), turm = r.typ !== 'steinhaus';
    const H = L.map((c, k) => { const mx = (c.x0 + c.x1) / 2 / A, mz = (c.z0 + c.z1) / 2 / T, w = Math.acos(cl((mx * dir[0] + mz * dir[1]) / (hypot(mx, mz) || 1), -1, 1)), auf = stufig(0.75, 1.3, w), hinten = stufig(2.2, 2.85, w), n = vnoise(c.u * 0.8 + sd % 97, 3.7, 811), f = hash2(k, sd, 812), h = c.tor ? B.h * auf * (0.2 + 0.75 * n) * (1 - 0.5 * hinten) : B.h * auf * (1 - 0.62 * hinten) * (0.5 + 0.85 * n) + 0.4 * c.e * auf * (1 - 0.5 * hinten) + 0.26 * (f - 0.5) * auf; return h < 0.2 ? 0 : lage0(B.y + h + 0.1); });
    let best = -1; L.forEach((c, k) => {
      const y1 = H[k]; if (!y1) return; const [x0, z0] = dreh(c.x0, c.z0), [x1, z1] = dreh(c.x1, c.z1), [ax, az] = dreh(c.ax, c.az), [bx, bz] = dreh(c.bx, c.bz), X = r.cx, Z = r.cz, s = DICK, f = hash2(k, sd, 813), g = hash2(k, sd, 814), u = c.u / LS, yb = -0.3, t = y1 + (f - 0.5) * 0.05, P = (x, z, y) => [X + x, y0 + y, Z + z], ix0 = x0 + ax * s, iz0 = z0 + az * s, ix1 = x1 + bx * s, iz1 = z1 + bz * s; if (!c.tor && (best < 0 || y1 > H[best])) best = k;
      const stein = st ? misch(st.wand, st.dunkel, g < 0.3 ? 0.4 : 0) : misch(misch(C.stone, C.grey, g < 0.3 ? 0.5 : 0), C.warm, g > 0.6 ? (g - 0.6) * 1.6 : 0), hell = 0.9 + 0.16 * f, so = c.tor ? 0 : B.so;
      if (so) { const o = B.a, p = 0.045; F.ton(C.plinth, LAY.RUBBLE, hell); F.vier(...P(x0 - ax * o, z0 - az * o, yb), ...P(x1 - bx * o, z1 - bz * o, yb), ...P(x1 - bx * p, z1 - bz * p, min(so, t)), ...P(x0 - ax * p, z0 - az * p, min(so, t)), 0.7, 1, u, 0); if (t > so) { F.ton(C.cap, LAY.PLAIN, 1.08 * hell).vier(...P(x0 - ax * p, z0 - az * p, so), ...P(x1 - bx * p, z1 - bz * p, so), ...P(x1, z1, so + 0.05), ...P(x0, z0, so + 0.05), 1, 1, u, 0); } }
      if (t > so) { const ya = so ? so + 0.05 : yb; F.ton(stein, st ? st.lage ?? LAY.BRICK : LAY.ASHLAR, hell).vier(...P(x0, z0, ya), ...P(x1, z1, ya), ...P(x1, z1, t), ...P(x0, z0, t), 0.84, 1.04, st ? c.u / LB : u, ya / (st ? LB : LS)); }
      F.ton(C.core, LAY.RUBBLE, 0.94 + 0.12 * g).vier(...P(ix1, iz1, yb), ...P(ix0, iz0, yb), ...P(ix0, iz0, t), ...P(ix1, iz1, t), 0.66, 0.96, u, 0); // innen Bruchsteinkern
      F.ton(misch(C.core, C.pale, 0.42), LAY.RUBBLE, 0.96 + 0.1 * g).vier(...P(x0, z0, t), ...P(x1, z1, t), ...P(ix1, iz1, t), ...P(ix0, iz0, t), 1.06, 0.92, u, 0.3); // frischer Bruch ist heller als alter Stein
      const vor = c.neu ? (c.u === 0 && B.r ? H[L.length - 1] : 0) : H[k - 1], nach = L[k + 1] && !L[k + 1].neu ? H[k + 1] : B.r && k === L.length - 1 ? H[0] : 0; F.ton(misch(C.core, C.pale, 0.3), LAY.RUBBLE, 1); if (vor < y1 - 0.02) { const y = vor || yb; F.vier(...P(ix0, iz0, y), ...P(x0, z0, y), ...P(x0, z0, t), ...P(ix0, iz0, t), 0.72, 1.02, 0.2, y); } if (nach < y1 - 0.02) { const y = nach || yb; F.vier(...P(x1, z1, y), ...P(ix1, iz1, y), ...P(ix1, iz1, t), ...P(x1, z1, t), 0.72, 1.02, 0.6, y); }
      if (hash2(k, sd, 815) < 0.36) { lage(hash2(k, sd, 816) * PI, 0, 0, 0.1 + 0.3 * f, g * 6.28); F.ton(g < 0.7 ? C.stone : C.warm, LAY.PLAIN, 0.94 + 0.14 * f).quader(X + (x0 + x1 + ix0 + ix1) / 4, y0 + t + 0.06, Z + (z0 + z1 + iz0 + iz1) / 4, 0.12 + 0.05 * g, 0.085, 0.1 + 0.03 * f, 0.25, sd + k, f < 0.5 ? 1 : -1); } // lose Steine auf der Krone
    });
    if (!turm || best < 0) return;
    // Balken, die am Stumpf lehnen, und das Banner des früheren Herrn an einer schiefen Stange
    for (let q = 0; q < 3; q++) { const k = (best + [2, -3, fl(L.length / 2)][q] + L.length * 2) % L.length, c = L[k]; if (!H[k] || c.tor || H[k] < B.y + 0.5) continue; const [x, z] = dreh(c.x0 + c.ax * 0.42, c.z0 + c.az * 0.42), l = 0.42 + 0.2 * hash2(q, sd, 817), px = r.cx + x * l + (hash2(q, sd, 818) - 0.5) * 0.5, pz = r.cz + z * l + (hash2(q, sd, 819) - 0.5) * 0.5; F.ton(C.beam, LAY.TIMBER, 1 + 0.2 * hash2(q, sd, 820)).stab(px, this.boden(px, pz) - 0.06, pz, r.cx + x, y0 + H[k] - 0.1, r.cz + z, 0.06, 0.06, 4, [px, pz, -1, 0.3, 0.3], this.fest, 2, 2, sd + q, 0.3); }
    const c = L[best], [x, z] = dreh((c.x0 + c.x1) / 2 + c.ax * 0.3, (c.z0 + c.z1) / 2 + c.az * 0.3), [nx, nz] = dreh(-c.ax, -c.az); this.banner(r.cx + x, y0 + H[best], r.cz + z, nx, nz, this.c.team(r.pl), sd);
  }
  banner(x, y, z, nx, nz, tc, sd) { // nach innen geneigt: Beim Einsturz steckt es noch im Baukörper und kommt erst mit dem Staub zum Vorschein
    const F = this.F, hoch = 1.75, k = 0.5 + 0.25 * hash2(1, sd, 821), sx = nz, sz = -nx, seit = hash2(2, sd, 822) < 0.5 ? 1 : -1, O = [x - nx * 0.1, y - 0.75, z - nz * 0.1], D = [-nx * k * 0.4 - sx * seit * 0.16, 1, -nz * k * 0.4 - sz * seit * 0.16], P = t => [O[0] + D[0] * t, O[1] + D[1] * t, O[2] + D[2] * t]; F.sitz(...this.fest).dunkel(0.9, 1); F.ton(C.beam, LAY.TIMBER, 1.25).stab(...O, ...P(0.75 + hoch), 0.03, 0.03, 5, this.fest, this.fest, 0, 1, sd, 0, C.gold);
    // Tuch in der Windachse: heller Saum, Herrschaftsfarbe, am freien Ende in Fetzen, zwei Löcher. Beide Seiten gezeichnet
    const Z = [0, 0.09, 0.3, 0.52, 0.72, 0.8], n = 6, l = 1.2, ein = nx * 0.94 + nz * 0.33 > 0 ? -1 : 1, wx = 0.94 * ein, wz = 0.33 * ein; for (let j = 0; j < 5; j++) { const riss = 0.62 + 0.38 * hash2(j, sd, 823), Q = (i, q) => { const t = i / n * riss, a = P(0.7 + hoch - Z[q]); return [a[0] + wx * l * t, a[1] - 0.2 * t * t - 0.05 * t, a[2] + wz * l * t]; }; for (let i = 0; i < n; i++) { if ((j === 2 && i === 2 && hash2(3, sd, 824) < 0.7) || (j === 3 && (i === n - 1 || (i === 3 && hash2(4, sd, 824) < 0.5))) || (j === 4 && (i === 2 || i > 3))) continue; F.wehen = 0.95 * i / n; F.wehen1 = 0.95 * (i + 1) / n; const saum = j === 0 || j === 4; F.ton(saum ? C.pale : tc, LAY.CLOTH, saum ? 0.92 : 1.05); const a = Q(i, j + 1), b = Q(i + 1, j + 1), c = Q(i + 1, j), d = Q(i, j); F.vier(...a, ...b, ...c, ...d, 1, 1, i / n, j * 0.2); const w = F.wehen; F.wehen = F.wehen1; F.wehen1 = w; F.vier(...b, ...a, ...d, ...c, 0.9, 0.9, i / n, j * 0.2); } }
    F.wehen = 0; F.wehen1 = -1;
  }
  // Fachwerkhaus oder Ausguck: verkohlte Pfosten stehen noch
  pfosten(r, y0, sd) {
    const F = this.F, P = r.typ === 'ausguck' ? [[-0.86, -0.86], [0.86, -0.86], [0.86, 0.86], [-0.86, 0.86]] : [], a = r.w / 2 - 0.22, b = r.d / 2 - 0.22; if (!P.length) for (let k = 0, n = 2 * (Math.max(1, Math.round(a)) + Math.max(1, Math.round(b))); k < n; k++) { let t = k / n * 4 * (a + b); P.push(t < 2 * a ? [-a + t, -b] : (t -= 2 * a) < 2 * b ? [a, -b + t] : (t -= 2 * b) < 2 * a ? [a - t, b] : [-a, b - (t - 2 * a)]); }
    P.forEach(([x, z], k) => { const f = hash2(k, sd, 831), g = hash2(k, sd, 832); if (f < 0.2 && P.length > 4) return; const h = 0.45 + 0.75 * f * (0.5 + g), px = r.cx + x, pz = r.cz + z; F.ton(C.beam, LAY.TIMBER, 1.05).stab(px + (g - 0.5) * 0.24 * h, y0 + h, pz + (f - 0.5) * 0.3 * h, px, y0 - 0.25, pz, 0.07, 0.07, 4, this.fest, this.fest, 2, 0, sd + k, 0.1, C.logPale, g < 0.6 ? 0.9 : 0.3); });
  }
}
