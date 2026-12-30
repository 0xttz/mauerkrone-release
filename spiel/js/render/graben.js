// Wassergraben und Pechspur. In der Simulation sind beide Kacheln, hier werden daraus ein durchgehendes Ufer und eine zusammenhängende Lache.
//
// Ufer: An einer Schrägen bilden die Kachelränder eine Treppe. Jede Eckkachel der Treppe ist deshalb nur halb ausgehoben: Die Hälfte zur Landecke bleibt Wiese, das Ufer läuft von Kachelecke zu Kachelecke.
// terrain.js und flora.js lesen dieselbe Kennung (uferEcke), damit Gelände, Gras und Ufer an derselben Linie enden.
import { hash2 } from '../core/rng.js';
import { fbm } from '../core/noise.js';
import { LAY, LAY_SCALE } from './textures.js';

// Landecke einer Grabenkachel mit genau zwei Ufern über Eck: 0 Nordwest, 1 Nordost, 2 Südost, 3 Südwest, sonst -1
function ecke(w, x, z) {
  const N = w.N, M = w.moat, n = (X, Z) => X >= 0 && Z >= 0 && X < N && Z < N && M[Z * N + X] === 2; if (!n(x, z)) return -1;
  const o = !n(x + 1, z), l = !n(x - 1, z), v = !n(x, z + 1), h = !n(x, z - 1); if (o === l || v === h) return -1; return h ? (l ? 0 : 1) : o ? 2 : 3;
}
// 0 = ganze Kachel ausgehoben, 1 + Landecke = nur die andere Hälfte. Gilt nur, wo die Treppe weitergeht: Eine einzelne Ecke bleibt eine Ecke
export function uferEcke(w, x, z) {
  const c = ecke(w, x, z); if (c < 0) return 0; const a = c === 1 || c === 2 ? 1 : -1, b = c > 1 ? 1 : -1; return ecke(w, x - a, z + b) === c || ecke(w, x + a, z - b) === c ? c + 1 : 0;
}

const DEEP = 1.15, bank = d => DEEP * Math.pow(Math.sin(Math.min(1, d / 0.5) * Math.PI / 2), 0.85); // Tiefe des Grabens, Böschung
const BOGEN = 0.8, welle = (x, z) => Math.max(0, Math.min(1, fbm(x * 0.85, z * 0.85, 2, 733) * 1.9 - 0.45)); // Radius freier Ecken; wie weit die Wiese ins Wasser ragt (0 bis 1)
const strecke = (x, z, s) => { const vx = s[2] - s[0], vz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * vx + (z - s[1]) * vz) / (vx * vx + vz * vz || 1))), a = x - s[0] - vx * t, b = z - s[1] - vz * t; return a * a + b * b; }; // Abstand im Quadrat

// K = Werkzeuge und Farben aus walls.js
export function graben(K) {
  const { C, DX, DZ, SUB, tuft } = K, R = SUB + 3, NM = new Uint8Array(9), HY = new Float32Array(R * R), HD = new Float32Array(R * R), F = new Float32Array(R * R);

  // Hat sich an einer Schrägen etwas geändert, wird die Umgebung neu gezeichnet
  function finde(v) { const w = v.world, N = v.N, u = v.ufer; for (let i = 0; i < N * N; i++) { const c = w.moat[i] === 2 ? uferEcke(w, i % N, (i / N) | 0) : 0; if (u[i] !== c) { u[i] = c; v.touch(i % N, (i / N) | 0); } } }

  // dugW = 0 also occurs on untouched scenario moats. Match digAt's starting depth.
  const fillStep = depth => Math.round((100 - (depth || 100)) * 8 / 100) / 8;
  function updateFill(v) {
    const w = v.world;
    if (v.fillTick === w.t) return;
    v.fillTick = w.t;
    for (const [i, previous] of v.moatFill) {
      if (w.moat[i] !== 2) v.moatFill.delete(i);
      else if (fillStep(w.dugW?.[i]) !== previous) v.eine(i);
    }
  }

  function kachel(V, b, wb, x, z) {
    const w = V.world, N = V.N, nass = (X, Z) => X >= 0 && Z >= 0 && X < N && Z < N && w.moat[Z * N + X] === 2, ufer = [], eigen = V.ufer[z * N + x]; let full = !eigen;
    for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) { const X = x + k, Z = z + j, m = nass(X, Z); NM[(j + 1) * 3 + k + 1] = m ? 0 : 1; if (!m) { full = false; continue; } const c = V.ufer[Z * N + X]; if (c) ufer.push(c & 1 ? [k, j + 1, k + 1, j] : [k, j, k + 1, j + 1]); } // Uferlinien: Südwest-Nordost oder Nordwest-Südost
    const ax = eigen === 2 || eigen === 3 ? 1 : -1, az = eigen > 2 ? 1 : -1, land = (u, v) => eigen && (u - 0.5) * ax + (v - 0.5) * az > -1e-6; // Richtung zur Landecke
    const eck = eigen ? 0 : ecke(w, x, z) + 1, ex = eck === 2 || eck === 3 ? 1 : 0, ez = eck > 2 ? 1 : 0; // freie Ecke: im Bogen statt im rechten Winkel
    const h = [V.hc(x, z), V.hc(x + 1, z), V.hc(x, z + 1), V.hc(x + 1, z + 1)], hm = (h[0] + h[1] + h[2] + h[3]) / 4, saum = u => { const [p, q] = eigen & 1 ? [h[2], h[1]] : [h[0], h[3]]; return u < 0.5 ? p + (hm - p) * u * 2 : hm + (q - hm) * (u - 0.5) * 2; }; // auf der Uferlinie genau die Höhe der Geländedreiecke
    const c = [V.level(x, z), V.level(x + 1, z), V.level(x, z + 1), V.level(x + 1, z + 1)];
    const waterAt = (u, v) => (c[0] * (1 - u) + c[1] * u) * (1 - v) + (c[2] * (1 - u) + c[3] * u) * v;
    const tile = z * N + x, fill = fillStep(w.dugW?.[tile]);
    V.moatFill.set(tile, fill);
    // Keep the crest on the wet side of diagonal banks and close to the working bank elsewhere.
    const cx = 0.5 + (eigen ? -0.18 * ax : 0.09 * (NM[5] - NM[3]));
    const cz = 0.5 + (eigen ? -0.18 * az : 0.09 * (NM[7] - NM[1]));
    // Höhenfeld mit einem Rand für glatte Normalen
    for (let j = -1; j <= SUB + 1; j++) for (let k = -1; k <= SUB + 1; k++) {
      const u = k / SUB, v = j / SUB, px = x + u, pz = z + v; let d = 9; for (let q = 0; q < 9; q++) if (NM[q]) { const ex = q % 3 - 1, ez = ((q / 3) | 0) - 1, gx = Math.max(0, ex < 0 ? u : ex > 0 ? 1 - u : Math.max(-u, u - 1)), gz = Math.max(0, ez < 0 ? v : ez > 0 ? 1 - v : Math.max(-v, v - 1)); d = Math.min(d, gx * gx + gz * gz); }
      for (const s of ufer) d = Math.min(d, strecke(u, v, s)); d = land(u, v) ? 0 : Math.sqrt(d); if (eck) { const a = Math.max(0, ex ? 1 - u : u), c = Math.max(0, ez ? 1 - v : v); if (a < BOGEN && c < BOGEN) d = Math.min(d, Math.max(0, BOGEN - Math.hypot(BOGEN - a, BOGEN - c))); } d = Math.max(0, d - 0.2 * welle(px, pz)); const n = d > 0.01 ? (hash2(Math.round(px * SUB), Math.round(pz * SUB), 321) - 0.5) * 0.09 : 0, o = (j + 1) * R + k + 1;
      const ground = (eigen && u >= 0 && u <= 1 && Math.abs((u - 0.5) * ax + (v - 0.5) * az) < 1e-6 ? saum(u) : V.ground(px, pz));
      // Cut deeper only on slopes where the bed would rise above the water. Keep the bank lip fixed.
      const extra = Math.max(0, ground - waterAt(u, v) - 0.75) * Math.min(1, Math.max(0, (d - 0.1) / 0.2));
      HD[o] = d; HY[o] = ground - bank(d) - extra + n;
      // Raise only the interior. Shared edges and the water level stay fixed until completion.
      if (fill && d > 0.01 && k > 0 && k < SUB && j > 0 && j < SUB) {
        const radius2 = (u - cx) ** 2 + (v - cz) ** 2;
        const soil = Math.min(ground - 0.04, waterAt(u, v) - 0.17 + 0.54 * fill - 1.8 * radius2 + n);
        if (soil > HY[o]) {
          HY[o] = soil;
          HD[o] = Math.min(d, 0.16 + Math.max(0, waterAt(u, v) - soil));
        }
      }
    }
    const y = (j, k) => HY[(j + 1) * R + k + 1], s = 1 / LAY_SCALE[LAY.SOIL], base = b.n; if (b.n + 60 > b.cap) b.grow(Math.ceil(b.cap * 1.6)); b.lay = LAY.SOIL; b.m(0); b.w(0, 0, 0, 0);
    for (let j = 0; j <= SUB; j++) for (let k = 0; k <= SUB; k++) {
      const nx = (y(j, k - 1) - y(j, k + 1)) * SUB / 2, nz = (y(j - 1, k) - y(j + 1, k)) * SUB / 2, l = 1 / Math.hypot(nx, 1, nz), px = x + k / SUB, pz = z + j / SUB, d = HD[(j + 1) * R + k + 1], t = Math.min(1, d / 0.16), m = Math.min(1, Math.max(0, d - 0.12) / 0.2), n = 0.9 + 0.22 * hash2(Math.round(px * SUB), Math.round(pz * SUB), 323);
      b.r = C.turf[0] + (C.earth[0] - C.turf[0]) * t; b.g = C.turf[1] + (C.earth[1] - C.turf[1]) * t; b.b = C.turf[2] + (C.earth[2] - C.turf[2]) * t; b.r += (C.mud[0] - b.r) * m; b.g += (C.mud[1] - b.g) * m; b.b += (C.mud[2] - b.b) * m; b.K[0] = n; b.A[0] = 1 - 0.3 * m; b.vert(px, y(j, k), pz, nx * l, l, nz * l, px * s, pz * s, 0);
    }
    // Dreiecke; auf der Landhälfte zeichnet das Gelände selbst
    const I = b.i; let q = b.ni; const tri = (a, c, e) => { if (eigen) { let u = 0, v = 0; for (const o of [a, c, e]) { u += (o - base) % (SUB + 1); v += ((o - base) / (SUB + 1)) | 0; } if (land(u / 3 / SUB, v / 3 / SUB)) return; } I[q++] = a; I[q++] = c; I[q++] = e; };
    for (let j = 0; j < SUB; j++) for (let k = 0; k < SUB; k++) { const o = base + j * (SUB + 1) + k, e = o + SUB + 1; if (eigen ? !(eigen & 1) : (j < SUB / 2) === (k < SUB / 2)) { tri(o, e, e + 1); tri(o, e + 1, o + 1); } else { tri(o, e, o + 1); tri(o + 1, e, e + 1); } } b.ni = q;
    // Wasserspiegel: folgt grossräumig dem Gelände, bleibt stets unter der Uferkante
    for (let j = 0; j <= SUB; j++) for (let k = 0; k <= SUB; k++) { const u = k / SUB, v = j / SUB, L = waterAt(u, v); wb.v(x + u, L, z + v, L - y(j, k)); } wb.t++;
    // Bewuchs und Steine am Ufer: an den geraden Seiten der Kachel, an einer Schrägen entlang der Uferlinie
    for (let d = 0; d < 4; d++) if (NM[(DZ[d] + 1) * 3 + DX[d] + 1] && !(eigen && (DX[d] * ax > 0 || DZ[d] * az > 0))) { b.frame(x + 0.5, z + 0.5, d); saumstreifen(V, b, x, z, d, 3, -0.36, 0.34, V.wkAt(x + DX[d], z + DZ[d]) >= 2); }
    if (eigen) { b.nx = ax * Math.SQRT1_2; b.nz = az * Math.SQRT1_2; b.rx = b.nz; b.rz = -b.nx; b.cx = x + 0.5 - b.nx * 0.5; b.cz = z + 0.5 - b.nz * 0.5; saumstreifen(V, b, x, z, 4, 4, -0.56, 0.34, V.wkAt(x + ax, z) >= 2 || V.wkAt(x, z + az) >= 2); }
    if (full ? hash2(x, z, 341) < 0.35 : !eigen && hash2(x, z, 341) < 0.16) { b.grain = -1; for (let k = 0; k < 3; k++) { const px = x + 0.5 + 0.22 * Math.cos(k * 2.2 + x), pz = z + 0.5 + 0.22 * Math.sin(k * 2.2 + x), r = 0.055 + 0.03 * hash2(k, x + z, 343), yy = Math.min(...c) * 0.5 + Math.max(...c) * 0.5 + 0.012; b.col(C.ivy, LAY.LEAF).k(1.2).a(1); b.quad(px - r, yy, pz + r * 0.6, px + r * 0.6, yy, pz + r, px + r, yy, pz - r * 0.6, px - r * 0.6, yy, pz - r); } } // Seerosen
  }
  function saumstreifen(V, b, x, z, d, n, t0, dt, wall) {
    for (let k = 0; k < n; k++) {
      const h = hash2(x * 5 + k, z * 3 + d, 331), t = t0 + dt * k + 0.1 * h, o = 0.015 + 0.07 * h, r = 0.5 - o - 0.2 * welle(b.cx + b.rx * t + b.nx * 0.5, b.cz + b.rz * t + b.nz * 0.5), px = b.cx + b.rx * t + b.nx * r, pz = b.cz + b.rz * t + b.nz * r, g = V.ground(px, pz) - bank(o);
      if (h > 0.62 && !wall) { b.col(C.cap, LAY.PLAIN).k(0.8 + 0.3 * h).a(0.8, 1); b.stone(px, g + 0.02, pz, 0.07 + 0.05 * h, 0.05, 0.065, h * 9, 0.2); } else if (h < 0.5) tuft(b, px, g - 0.02, pz, 0.2 + 0.2 * h, h < 0.16, x * 9 + k);
      if (!wall) { const u = t + 0.17, f = hash2(x * 7 + k, z * 11 + d, 333), X = b.cx + b.rx * u + b.nx * (0.52 - 0.05 * f), Z = b.cz + b.rz * u + b.nz * (0.52 - 0.05 * f); tuft(b, X, V.ground(X, Z) - 0.03, Z, 0.1 + 0.1 * f, false, x * 5 + k * 3 + d, 3); }
    }
  }

  // ---------- Pechspur ----------
  // Eine Lache aus Kachelmitten und ihren Verbindungen: Umriss aus dem Abstand dazu, vom Rauschen verformt, je Zelle ausgeschnitten. Darunter ein Saum aus getränkter Erde
  const an = (V, X, Z) => X >= 0 && Z >= 0 && X < V.N && Z < V.N && V.tar(Z * V.N + X);
  // Zeichnet auch die Nachbarkachel im Winkel einer Schrägen, sonst wäre die Lache dort gerade abgeschnitten
  function pechNah(V, x, z) { if (an(V, x, z)) return true; for (let d = 0; d < 4; d++) { const e = (d + 1) & 3; if (an(V, x + DX[d], z + DZ[d]) && an(V, x + DX[e], z + DZ[e]) && an(V, x + DX[d] + DX[e], z + DZ[d] + DZ[e])) return true; } return false; }
  function pech(V, b, x, z) {
    const G = []; for (let Z = z - 1; Z <= z + 1; Z++) for (let X = x - 1; X <= x + 1; X++) if (an(V, X, Z)) { const o = an(V, X + 1, Z), s = an(V, X, Z + 1), l = an(V, X - 1, Z), g = (a, c) => G.push([X + 0.5, Z + 0.5, X + 0.5 + a, Z + 0.5 + c]); g(0, 0); if (o) g(1, 0); if (s) g(0, 1); if ((o || s) && an(V, X + 1, Z + 1)) g(1, 1); if ((l || s) && an(V, X - 1, Z + 1)) g(-1, 1); }
    for (let j = -1; j <= SUB + 1; j++) for (let k = -1; k <= SUB + 1; k++) { const px = x + k / SUB, pz = z + j / SUB; let d = 9; for (const s of G) d = Math.min(d, strecke(px, pz, s)); F[(j + 1) * R + k + 1] = -0.16 + 0.78 * fbm(px * 0.8, pz * 0.8, 3, 517) - Math.sqrt(d); }
    const f = (j, k) => F[(j + 1) * R + k + 1]; schicht(V, b, x, z, f, 0, 0.026, C.tar, LAY.METAL, 1, 0.45);
  }
  const P = [];
  function schicht(V, b, x, z, f, plus, hoch, farbe, lay, hell, wulst) {
    b.grain = -1; b.col(farbe, lay).k(hell).a(1).m(0).w(0, 0, 0, 0); const s = 1 / LAY_SCALE[lay]; if (b.n + SUB * SUB * 6 > b.cap) b.grow(Math.ceil((b.n + SUB * SUB * 6) * 1.6));
    const ecke = (j, k) => { P.push([k / SUB, j / SUB, f(j, k) + plus, (f(j, k + 1) - f(j, k - 1)) * SUB / 2, (f(j + 1, k) - f(j - 1, k)) * SUB / 2]); }, mitte = (a, c) => { const t = a[2] / (a[2] - c[2]); return a.map((v, i) => v + (c[i] - v) * t); };
    for (let j = 0; j < SUB; j++) for (let k = 0; k < SUB; k++) {
      P.length = 0; ecke(j, k); ecke(j + 1, k); ecke(j + 1, k + 1); ecke(j, k + 1); const L = []; for (let i = 0; i < 4; i++) { const a = P[i], c = P[(i + 1) & 3]; if (a[2] > 0) L.push(a); if ((a[2] > 0) !== (c[2] > 0)) L.push(mitte(a, c)); } if (L.length < 3) continue;
      const o = b.n; for (const [u, v, e, gx, gz] of L) { const r = wulst * Math.max(0, 1 - e / 0.12), nx = -gx * r, nz = -gz * r, l = 1 / Math.hypot(nx, 1, nz), X = x + u, Z = z + v; b.vert(X, V.ground(X, Z) + hoch + (wulst ? 0.012 * Math.min(1, e / 0.12) : 0), Z, nx * l, l, nz * l, X * s, Z * s, 0); }
      for (let i = 2; i < L.length; i++) { b.i[b.ni++] = o; b.i[b.ni++] = o + i - 1; b.i[b.ni++] = o + i; }
    }
  }
  return { finde, updateFill, kachel, pech, pechNah };
}
