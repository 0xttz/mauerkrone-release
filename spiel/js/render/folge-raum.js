// Was steht im Weg? Grobes Abbild der Umgebung für die Folgekamera (folge-kamera.js): Bauten als Raster aus ihrem eigenen Netz (jede Zelle kennt ihre Dreiecke, ein Blick trifft also genau), dazu Mauern, Stämme, Felsen, Büsche und das Gelände.
// Rein: ohne three.js und DOM, prüfbar in Node (tests/verfolgen.mjs).
//   const r = new Raum({ w, boden(x,z), netz(b) → Geometrie, hoch(b) → Oberkante, stand(b) → so hoch steht ein Bau im Bild schon über seinem Boden, Infinity = fertig, nichts = nicht im Bild, geruest(b) → Laufbretter davor als Kästen im Maß des Modells, rad(b) → Mühlenflügel { x, y, z, nx, nz, r } oder nichts, natur(x, z, R) → [{ x, y, z, r, h }], laub(x, z, R) → [{ i oder f, x, y, z, r, h }] });   laub: Kronen und Büsche als Ellipsoide um x, y, z, h = halbe Höhe
//   r.sammle(x, z, R, ms)                   merkt sich, was im Umkreis steht. r.roh: Ein Haus ist noch nicht vermessen und gilt so lange als Klotz
//   r.wachse()                              einmal je Bild: Baustellen sind so hoch, wie man sie gerade sieht. Das Haus schließt sich nicht mit einem Schlag um die Kamera
//   r.strahl(x, y, z, dx, dy, dz, weit)     freie Strecke bis zum ersten Hindernis, höchstens weit
//   r.bau(x, y, z, dx, dy, dz, weit)        dasselbe nur für Bauten, ohne Gelände, Mauern und Pflanzen
//   r.umbaut(x, y, z)                      steckt er gerade in einem Haus, sodass man ihn von nirgends sieht?
//   r.dreht(x, y, z, dx, dy, dz, weit)      Strecke bis zur Scheibe, in der sich Mühlenflügel drehen, sonst weit
//   r.dickicht(x, y, z, dx, dy, dz, weit, f)   durch wie viel Laub geht der Blick? f(q) wird je Krone oder Busch gerufen
//   r.kegel(x, y, z, X, Y, Z, f)            ruft f(q) für alles Laub, das der Kamera bei X, Y, Z den Blick auf x, y, z füllt
//   r.fest(x, y, z, rand, grob)             darf hier keine Kamera stehen? grob = nur Gelände, Mauern und Häuser, keine Stämme, Zäune und Pfosten. rad = false: Mühlenflügel zählen nicht
import { BLD } from '../data/buildings.js';
const { floor, ceil, min, max, abs, sqrt, cos, sin, PI } = Math;
export const FEIN = 0.25; // Kantenlänge einer Zelle in Kacheln
const BOHLWERK = 2.2; // so hoch wird eine geflickte Bresche
const FLACH = 0.16; // Pflaster, Beete und Matten stören keinen Blick

const RASTER = new WeakMap(), uhr = () => performance.now();
// Netz → Zellen. Jedes Dreieck wird so dicht abgetastet, dass keine Zelle ausfällt. kopf = Oberkante je Säule. Große Netze brauchen länger als ein Bild:
// ms = so lange darf dieser Aufruf rechnen, beim nächsten geht es dort weiter. Fertig ist es erst mit G.da
export function raster(geo, ms = Infinity) {
  let G = RASTER.get(geo); if (G?.da) return G; const ende = uhr() + ms;
  if (!G) {
    const p = geo.attributes.position, n = p.count; let P = p.array; if (p.isInterleavedBufferAttribute || p.itemSize !== 3 || p.normalized || !(P instanceof Float32Array)) { P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { P[i * 3] = p.getX(i); P[i * 3 + 1] = p.getY(i); P[i * 3 + 2] = p.getZ(i); } }
    let a0 = 1e9, c0 = 1e9, a1 = -1e9, b1 = -1e9, c1 = -1e9; for (let i = 0; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y > b1) b1 = y; if (z < c0) c0 = z; if (z > c1) c1 = z; }
    const b0 = FLACH, nx = max(1, ceil((a1 - a0) / FEIN + 0.01)), ny = max(1, ceil((b1 - b0) / FEIN + 0.01)), nz = max(1, ceil((c1 - c0) / FEIN + 0.01));
    G = { a0, b0, c0, a1: a0 + nx * FEIN, b1: b0 + ny * FEIN, c1: c0 + nz * FEIN, nx, ny, nz, Z: new Int32Array(nx * ny * nz), D: [0], V: [0], /* Zelle → letzter Eintrag, Eintrag → Dreieck und voriger Eintrag */ K: new Float32Array(nx * nz).fill(-1), P, I: geo.index?.array || null, m: geo.index ? geo.index.count : n, t: 0, da: false }; RASTER.set(geo, G);
  }
  const { P, I, m, Z, D, V, K, nx, ny, nz, a0, b0, c0 } = G, q = 1 / FEIN, setz = (x, y, z, t) => { if (y < FLACH) return; let i = (x - a0) * q | 0, j = (y - b0) * q | 0, k = (z - c0) * q | 0; if (i >= nx) i = nx - 1; if (j >= ny) j = ny - 1; if (k >= nz) k = nz - 1; const s = k * nx + i, c = s * ny + j, e = Z[c]; if (!e || D[e] !== t) { Z[c] = D.length; D.push(t); V.push(e); } if (y > K[s]) K[s] = y; };
  let t = G.t; for (; t + 2 < m; t += 3) {
    if (t % 6144 === 6141 && uhr() > ende) break;
    const a = (I ? I[t] : t) * 3, b = (I ? I[t + 1] : t + 1) * 3, c = (I ? I[t + 2] : t + 2) * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[b] - ax, by = P[b + 1] - ay, bz = P[b + 2] - az, cx = P[c] - ax, cy = P[c + 1] - ay, cz = P[c + 2] - az, l = max(bx * bx + by * by + bz * bz, cx * cx + cy * cy + cz * cz, (cx - bx) * (cx - bx) + (cy - by) * (cy - by) + (cz - bz) * (cz - bz));
    if (l < 0.01) { setz(ax + (bx + cx) / 3, ay + (by + cy) / 3, az + (bz + cz) / 3, t); continue; } const s = max(1, ceil(sqrt(l) / (FEIN * 0.8))); for (let u = 0; u <= s; u++) for (let v = 0; v <= s - u; v++) setz(ax + (bx * u + cx * v) / s, ay + (by * u + cy * v) / s, az + (bz * u + cz * v) / s, t);
  }
  G.t = t; if (t + 2 >= m) { G.da = true; G.D = new Int32Array(D); G.V = new Int32Array(V); } return G;
}
// Trifft der Strahl eines der Dreiecke, die eine Zelle berühren? Strecke oder Infinity. Was näher als 0,25 ist, hält er in der Hand
function trifft(G, e, ox, oy, oz, dx, dy, dz) {
  const { P, I, D, V } = G; let n = Infinity; for (; e; e = V[e]) {
    const i = D[e], a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (det > -1e-9 && det < 1e-9) continue; const q = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, s = (tx * px + ty * py + tz * pz) * q; if (s < 0 || s > 1) continue;
    const kx = ty * uz - tz * uy, ky = tz * ux - tx * uz, kz = tx * uy - ty * ux, r = (dx * kx + dy * ky + dz * kz) * q; if (r < 0 || s + r > 1) continue; const t = (vx * kx + vy * ky + vz * kz) * q; if (t > 0.25 && t < n) n = t;
  } return n;
}
const zelle = (G, x, y, z) => { if (x < G.a0 || y < G.b0 || z < G.c0 || x >= G.a1 || y >= G.b1 || z >= G.c1) return 0; return G.Z[(floor((z - G.c0) / FEIN) * G.nx + floor((x - G.a0) / FEIN)) * G.ny + floor((y - G.b0) / FEIN)]; };
const saeule = (G, x, z) => (x < G.a0 || z < G.c0 || x >= G.a1 || z >= G.c1 ? -1 : G.K[floor((z - G.c0) / FEIN) * G.nx + floor((x - G.a0) / FEIN)]);

export class Raum {
  constructor(o) { Object.assign(this, o); this.B = []; this.F = []; this.N = []; this.L = []; this.W = new Map(); this.x = this.z = -1e9; this.R = 0; this.roh = false; }
  // Oberkante der Mauer auf dieser Kachel, -9 = keine. Eine Bresche, an der geflickt wird, gilt schon als zu: Sonst schaut die Kamera von draußen hindurch, bis ihr das Bohlwerk den Blick verbaut
  wand(i) { return this.w.wk[i] ? this.w.top[i] : this.W.get(i) ?? -9; }
  // Vorarbeit in ruhigen Augenblicken, höchstens ms je Aufruf. Zurück kommt, ob noch etwas zu tun war
  warm(w, ms = 1.5) { for (let k = 0; k < w.blds.length; k++) { const b = w.blds[k]; if (!b || b.gone || b.att || BLD[b.t].flat || b.form || BLD[b.t].tower || BLD[b.t].gate) continue; const g = this.netz(b); if (g && !RASTER.get(g)?.da) { raster(g, ms); return true; } } return false; }
  wachse() { for (const q of this.B) if (q.baut) this.hoehe(q); }
  hoehe(q) { const { b, G } = q, h = this.stand?.(b) ?? (b.prog >= 1 ? Infinity : max(0.012, b.prog || 0) * (G ? G.b1 + 0.5 : q.voll - b.y)); q.baut = h < Infinity; if (G) { q.bis = min(1e9, h); q.dicht = !q.baut || h > 1.1; q.bretter = q.baut ? this.geruest?.(b) : null; } else q.y1 = min(q.voll, b.y + h); return q; }
  // Türme und Tore mit eigener Form setzen sich aus Teilen zusammen, die nicht im Netz stehen: Sie gelten als voller Klotz
  sammle(x, z, R, ms = 3) {
    const { w } = this; this.x = x; this.z = z; this.R = R; this.B.length = this.F.length = 0; this.roh = false; const bis = uhr() + ms;
    for (const b of w.blds) {
      if (!b || b.gone || b.att || abs(b.cx - x) > R + 9 || abs(b.cz - z) > R + 9) continue; const D = BLD[b.t]; if (D.flat || D.trap) continue;
      if (b.form || D.tower || D.gate) { this.B.push(this.hoehe({ b, klotz: 1, x0: b.x, z0: b.z, x1: b.x + b.w, z1: b.z + b.d, voll: this.hoch(b) })); continue; }
      const geo = this.netz(b); if (!geo) continue; const f = this.rad?.(b); if (f) this.F.push(f); const G = raster(geo, max(0, bis - uhr())); if (!G.da) { this.roh = true; this.B.push({ b, klotz: 1, x0: b.x, z0: b.z, x1: b.x + b.w, z1: b.z + b.d, y1: D.walk === 'open' ? b.y : min(this.hoch(b), b.y + (this.stand?.(b) ?? Infinity)) }); continue; } const a = (b.rot || 0) * PI / 2; this.B.push(this.hoehe({ b, G, c: cos(a), s: sin(a), zu: D.walk !== 'open', r2: max(G.a0 * G.a0, G.a1 * G.a1) + max(G.c0 * G.c0, G.c1 * G.c1) }));
    }
    this.W = new Map(); for (const q of w.notbau || []) { const X = q.i % w.N + 0.5, Z = floor(q.i / w.N) + 0.5; if (abs(X - x) < R + 2 && abs(Z - z) < R + 2) this.W.set(q.i, this.boden(X, Z) + BOHLWERK); }
    this.N = this.natur ? this.natur(x, z, R) : []; this.L = this.laub ? this.laub(x, z, R) : [];
  }
  bau(x, y, z, dx, dy, dz, weit, treffer) {
    if (treffer) treffer.b = null;
    let t1 = weit;
    for (const q of this.B) {
      if (q.klotz) { const [e, a] = kasten(x, y, z, dx, dy, dz, q.x0, -9, q.z0, q.x1, q.y1, q.z1); if (e <= a && a > 0 && e < t1) { t1 = max(0, e); if (treffer) treffer.b = null; } continue; }
      const { b, G, c, s } = q, X = x - b.cx, Z = z - b.cz, h = max(0, min(t1, -(X * dx + Z * dz) / (dx * dx + dz * dz || 1))); if ((X + dx * h) ** 2 + (Z + dz * h) ** 2 > q.r2) continue; /* geht weit vorbei */ const ox = X * c - Z * s, oz = X * s + Z * c, oy = y - b.y, vx = dx * c - dz * s, vz = dx * s + dz * c, [e, a] = kasten(ox, oy, oz, vx, dy, vz, G.a0, G.b0, G.c0, G.a1, min(G.b1, q.bis), G.c1);
      if (e > a || a <= 0) continue; let alt = 0; for (let t = max(0.12, e); t < min(a, t1); t += 0.11) { const n = zelle(G, ox + vx * t, oy + dy * t, oz + vz * t); if (n && n !== alt) { const h = trifft(G, n, ox, oy, oz, vx, dy, vz); if (h < t1 && oy + dy * h < q.bis) { t1 = h; if (treffer) treffer.b = b; } } alt = n; }
    }
    return t1;
  }
  umbaut(x, y, z) { if (!this.B.length || this.bau(x, y + 0.9, z, 0, 1, 0, 9) >= 9) return false; for (let i = 0; i < 8; i++) { const a = i * PI / 4; if (this.bau(x, y + 0.7, z, cos(a) * 0.94, 0.34, sin(a) * 0.94, 4) >= 4) return false; } return true; }
  dreht(x, y, z, dx, dy, dz, weit) { let t1 = weit; for (const f of this.F) { const q = dx * f.nx + dz * f.nz; if (abs(q) < 1e-5) continue; const t = ((f.x - x) * f.nx + (f.z - z) * f.nz) / q; if (t > 0 && t < t1 && (x + dx * t - f.x) ** 2 + (y + dy * t - f.y) ** 2 + (z + dz * t - f.z) ** 2 < f.r * f.r) t1 = t; } return t1; }
  strahl(x, y, z, dx, dy, dz, weit) {
    let t1 = this.bau(x, y, z, dx, dy, dz, weit);
    for (const n of this.N) { // Stämme, Felsen, Büsche: stehende Walzen
      const a = dx * dx + dz * dz; if (a < 1e-6) continue; const X = n.x - x, Z = n.z - z, t = (X * dx + Z * dz) / a; if (t < 0) continue; const e2 = (X - dx * t) ** 2 + (Z - dz * t) ** 2; if (e2 >= n.r * n.r) continue;
      const r = t - sqrt((n.r * n.r - e2) / a); if (r > 0.1 && r < t1 && y + dy * r < n.y + n.h && y + dy * r > n.y - 0.5) t1 = r;
    }
    const { w } = this, M = w.N; for (let t = 0.25; t < t1; t += 0.3) {
      const X = x + dx * t, Y = y + dy * t, Z = z + dz * t; if (Y < this.boden(X, Z) + 0.04) { t1 = t; break; } if (X < 0 || Z < 0 || X >= M || Z >= M) continue; const i = floor(Z) * M + floor(X); if (Y < this.wand(i) + 0.4) { t1 = t; break; }
    }
    return t1;
  }
  dickicht(x, y, z, dx, dy, dz, weit, f) {
    let n = 0; for (const q of this.L) { const r = q.r * 0.88, h = q.h * 0.92, X = (q.x - x) / r, Y = (q.y - y) / h, Z = (q.z - z) / r, a = dx / r, b = dy / h, c = dz / r, l = a * a + b * b + c * c, t = min(weit, max(0, (X * a + Y * b + Z * c) / l)); if ((X - a * t) ** 2 + (Y - b * t) ** 2 + (Z - c * t) ** 2 < 0.85) { n++; f?.(q); } } return n;
  }
  // Alles Laub, das zwischen Mensch (x, y, z) und Kamera (X, Y, Z) ins Bild ragt: Der Kegel ist beim Menschen schmal und vor der Linse weit
  kegel(x, y, z, X, Y, Z, f) {
    const dx = X - x, dy = Y - y, dz = Z - z, l = dx * dx + dy * dy + dz * dz || 1; for (const q of this.L) { const t = max(0, min(1, ((q.x - x) * dx + (q.y - y) * dy + (q.z - z) * dz) / l)), p = 0.55 + 1.3 * t; if (((q.x - x - dx * t) ** 2 + (q.z - z - dz * t) ** 2) / (q.r + p) ** 2 + ((q.y - y - dy * t) / (q.h + p)) ** 2 < 1) f(q); }
    for (const q of this.N) { if (q.i === undefined && !q.f) continue; const t = max(0, min(1.1, ((q.x - x) * dx + (q.z - z) * dz) / (dx * dx + dz * dz || 1))), nah = (q.x - x) ** 2 + (q.z - z) ** 2 < 1.4, p = q.r + (nah ? 0.12 : 0.42) + 0.9 * t; if (t > (nah ? 0.08 : 0.03) && (q.x - x - dx * t) ** 2 + (q.z - z - dz * t) ** 2 < p * p) f(q); } // Stämme, eine Schulterbreite weiter als der Mensch. Der Baum, an dem er gerade arbeitet, bleibt stehen, solange er nicht genau davor steht
  }
  fest(x, y, z, rand = 0.25, grob = false, rad = true) {
    if (y < this.boden(x, z) + 0.12) return true; const { w } = this, M = w.N;
    for (const [a, b] of RAND) { const X = x + a * rand, Z = z + b * rand; if (X < 0 || Z < 0 || X >= M || Z >= M) continue; const i = floor(Z) * M + floor(X); if (y < this.wand(i) + 0.4 + rand) return true; }
    for (const q of this.B) {
      if (q.klotz) { if (x > q.x0 - rand && x < q.x1 + rand && z > q.z0 - rand && z < q.z1 + rand && y < q.y1 + rand) return true; continue; }
      const { b, G, c, s } = q, X = x - b.cx, Z = z - b.cz, ox = X * c - Z * s, oz = X * s + Z * c, oy = y - b.y; if (q.bretter && !grob) for (const k of q.bretter) if (ox > k[0] - rand && ox < k[3] + rand && oy > k[1] - rand && oy < k[4] + rand && oz > k[2] - rand && oz < k[5] + rand) return true; if (ox < G.a0 - rand || ox > G.a1 + rand || oz < G.c0 - rand || oz > G.c1 + rand || oy > min(G.b1, q.bis) + rand) continue;
      // Unter dem Dach eines Hauses gibt es nichts zu suchen, auch wenn dort Luft ist. Offene Höfe darf man betreten
      // Was höher ist als ein Mensch, gilt bis über seine Oberkante als voll: auch das letzte Stück unter den Ziegeln und der offene Glockenstuhl
      if (q.zu && q.dicht) for (const [i, k] of rand > 0.05 ? RAND : MITTE) { const h = min(q.bis, saeule(G, ox + i * rand, oz + k * rand)); if (h > 1.1 && h > oy - rand * 0.7) return true; }
      if (!q.zu && oy > 1.4) for (const [i, k] of RAND) for (const j of [-1, 0, 1]) if (zelle(G, ox + i * rand, oy + j * max(0.2, rand * 0.8), oz + k * rand) && oy < q.bis) return true; /* offene Werkstatt: darunter stehen darf sie, im Dach stecken nicht */ if (grob) continue;
      for (const [i, k] of RAND) for (const j of [-0.7, 0.7]) if (zelle(G, ox + i * rand, oy + j * rand, oz + k * rand) && oy + j * rand < q.bis) return true;
    }
    if (rad) for (const f of this.F) { const X = x - f.x, Z = z - f.z, q = X * f.nx + Z * f.nz; if (abs(q) < 0.45 + rand && X * X + Z * Z - q * q + (y - f.y) ** 2 < (f.r + 0.25 + rand) ** 2) return true; } // nie zwischen die Flügel
    if (!grob) for (const n of this.N) if ((x - n.x) ** 2 + (z - n.z) ** 2 < (n.r + rand) ** 2 && y < n.y + n.h + rand) return true;
    return false;
  }
}
const RAND = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]], MITTE = [[0, 0]];
// Ein- und Austritt eines Strahls bei einem Quader
function kasten(x, y, z, dx, dy, dz, x0, y0, z0, x1, y1, z1) {
  let e = -1e9, a = 1e9; for (const [o, d, p, q] of [[x, dx, x0, x1], [y, dy, y0, y1], [z, dz, z0, z1]]) { if (abs(d) < 1e-9) { if (o < p || o > q) return [1, 0]; continue; } const s = (p - o) / d, t = (q - o) / d; e = max(e, min(s, t)); a = min(a, max(s, t)); } return [e, a];
}
