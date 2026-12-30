// Grobe Detailstufen fuer Figurennetze: Kanten zusammenziehen nach kleinstem Fehler (Quadriken). Reine Rechnung ohne three.js.
// Netz = { f: 8 Kommazahlen je Ecke (Ort, Normale, uv), u: 12 Byte je Ecke (Farbe + ao, Knochen + Gewicht + Klasse, Lage + Herrschaft + Wehen + Muster), idx }
// Jede Ecke behaelt einen Ort, den es im feinen Netz schon gab. So bleiben Knochengewichte gueltig und nichts reisst in der Bewegung.
//
//   grob(netz, ziel, px)   ziel = Dreiecke, px = groesste Bildhoehe der Figur in dieser Stufe (Einheit 1 = Figurhoehe): was darin unter zwei Pixel bleibt, faellt weg
const HART = 6; // Gewicht der Raender und Farbgrenzen gegen die Flaeche

export function grob(netz, ziel, px = 90) {
  const { f, u, idx } = netz, n0 = f.length / 8; if (idx.length / 3 <= ziel) return netz;
  // ---- Ecken gleichen Orts zusammenfassen ----
  const ort = new Int32Array(n0), wo = new Map(), P = []; for (let i = 0; i < n0; i++) { const k = Math.round(f[i * 8] * 1e4) + ',' + Math.round(f[i * 8 + 1] * 1e4) + ',' + Math.round(f[i * 8 + 2] * 1e4); let o = wo.get(k); if (o === undefined) { o = P.length / 3; wo.set(k, o); P.push(f[i * 8], f[i * 8 + 1], f[i * 8 + 2]); } ort[i] = o; }
  const N = P.length / 3, stoff = i => { const o = i * 12; return u[o] | u[o + 1] << 8 | u[o + 2] << 16 | (u[o + 7] * 31 + u[o + 8] * 7 + (u[o + 9] ? 64 : 0) + u[o + 11]) << 24; };
  // Dreiecke: C = Ecke (Farbe, Normale), O = Ort. Neue Ecken [Ortsquelle, Stoffquelle] haengen hinten an
  const F0 = idx.length / 3, C = Int32Array.from(idx), O = new Int32Array(F0 * 3), tot = new Uint8Array(F0), an = Array.from({ length: N }, () => []); let rest = 0;
  for (let t = 0; t < F0; t++) { const a = O[t * 3] = ort[C[t * 3]], b = O[t * 3 + 1] = ort[C[t * 3 + 1]], c = O[t * 3 + 2] = ort[C[t * 3 + 2]]; if (a === b || b === c || a === c) { tot[t] = 1; continue; } an[a].push(t); an[b].push(t); an[c].push(t); rest++; }
  const nrm = (a, b, c, r) => { const x = P[b * 3] - P[a * 3], y = P[b * 3 + 1] - P[a * 3 + 1], z = P[b * 3 + 2] - P[a * 3 + 2], X = P[c * 3] - P[a * 3], Y = P[c * 3 + 1] - P[a * 3 + 1], Z = P[c * 3 + 2] - P[a * 3 + 2]; r[0] = y * Z - z * Y; r[1] = z * X - x * Z; r[2] = x * Y - y * X; return Math.hypot(r[0], r[1], r[2]); };
  // ---- Bauteile: Winziges faellt weg ----
  const teil = Int32Array.from({ length: N }, (_, i) => i), kopf = i => { while (teil[i] !== i) i = teil[i] = teil[teil[i]]; return i; }; for (let t = 0; t < F0; t++) if (!tot[t]) { const a = kopf(O[t * 3]); teil[kopf(O[t * 3 + 1])] = a; teil[kopf(O[t * 3 + 2])] = a; }
  const T = new Map(), g = [0, 0, 0], h = [0, 0, 0]; for (let t = 0; t < F0; t++) if (!tot[t]) { const k = kopf(O[t * 3]); let q = T.get(k); if (!q) T.set(k, q = { f: [], A: 0, lo: [9, 9, 9], hi: [-9, -9, -9] }); q.f.push(t); q.A += nrm(O[t * 3], O[t * 3 + 1], O[t * 3 + 2], g) / 2; for (let e = 0; e < 3; e++) for (let d = 0; d < 3; d++) { const v = P[O[t * 3 + e] * 3 + d]; if (v < q.lo[d]) q.lo[d] = v; if (v > q.hi[d]) q.hi[d] = v; } }
  const weg = q => { for (const t of q.f) if (!tot[t]) { tot[t] = 1; rest--; } q.weg = true; }; for (const q of T.values()) if (Math.hypot(q.hi[0] - q.lo[0], q.hi[1] - q.lo[1], q.hi[2] - q.lo[2]) * px < 2) weg(q);
  // ---- Fehlerquadriken: Flaechen, dazu Waende an Raendern und Farbgrenzen ----
  const Q = new Float64Array(N * 10), dazu = (i, a, b, c, d, w) => { const o = i * 10; Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d; Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d; Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d; };
  const kante = new Map(); for (let t = 0; t < F0; t++) if (!tot[t]) { const a = O[t * 3], l = nrm(a, O[t * 3 + 1], O[t * 3 + 2], g); if (l < 1e-12) continue; const x = g[0] / l, y = g[1] / l, z = g[2] / l, d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]); for (let e = 0; e < 3; e++) { dazu(O[t * 3 + e], x, y, z, d, l / 2); const p = O[t * 3 + e], q = O[t * 3 + (e + 1) % 3], k = p < q ? p * N + q : q * N + p; let r = kante.get(k); if (!r) kante.set(k, r = { p, q, n: 0, s: stoff(C[t * 3 + e]), x, y, z, rand: false }); else if (r.s !== stoff(C[t * 3 + e]) || r.x * x + r.y * y + r.z * z < -0.9) r.rand = true; r.n++; } }
  for (const r of kante.values()) if (r.n === 1 || r.rand) { const p = r.p * 3, q = r.q * 3, x = P[q] - P[p], y = P[q + 1] - P[p + 1], z = P[q + 2] - P[p + 2], L = x * x + y * y + z * z; let a = y * r.z - z * r.y, b = z * r.x - x * r.z, c = x * r.y - y * r.x; const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; const d = -(a * P[p] + b * P[p + 1] + c * P[p + 2]); dazu(r.p, a, b, c, d, L * HART); dazu(r.q, a, b, c, d, L * HART); }
  const wert = (i, j, v) => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], a = i * 10, b = j * 10, q = k => Q[a + k] + Q[b + k]; return Math.max(0, q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9)); };
  // ---- Halde der guenstigsten Kanten ----
  const H = [], stand = new Int32Array(N), rauf = e => { let i = H.length; H.push(e); while (i) { const p = (i - 1) >> 1; if (H[p][0] <= e[0]) break; H[i] = H[p]; i = p; } H[i] = e; }, runter = () => { const r = H[0], e = H.pop(); if (H.length) { let i = 0; const n = H.length; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && H[c + 1][0] < H[c][0]) c++; if (H[c][0] >= e[0]) break; H[i] = H[c]; i = c; } H[i] = e; } return r; };
  const lege = (a, b) => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2], l = (x * x + y * y + z * z) ** 2 * 0.02, ca = wert(a, b, b), cb = wert(a, b, a); rauf(ca <= cb ? [ca + l, a, b, stand[a], stand[b]] : [cb + l, b, a, stand[b], stand[a]]); }; // von, nach
  for (const r of kante.values()) if (!tot[an[r.p][0]]) lege(r.p, r.q);
  const neu = [], nachbar = new Set();
  const zieh = (von, nach) => {
    for (const t of an[von]) { if (tot[t]) continue; const i = t * 3, a = O[i], b = O[i + 1], c = O[i + 2]; if (a === nach || b === nach || c === nach) continue; const l = nrm(a, b, c, g), m = nrm(a === von ? nach : a, b === von ? nach : b, c === von ? nach : c, h); if (m < 1e-10 || g[0] * h[0] + g[1] * h[1] + g[2] * h[2] < 0.25 * l * m) return false; } // Dreieck wuerde umklappen
    const E = []; for (const t of an[nach]) if (!tot[t]) for (let e = 0; e < 3; e++) if (O[t * 3 + e] === nach) E.push(C[t * 3 + e]);
    const Fn = i => i < n0 ? i : neu[i - n0][1]; // Quelle von Stoff und Normale
    for (const t of an[von]) { if (tot[t]) continue; const i = t * 3; if (O[i] === nach || O[i + 1] === nach || O[i + 2] === nach) { tot[t] = 1; rest--; continue; } for (let e = 0; e < 3; e++) if (O[i + e] === von) { const c = Fn(C[i + e]), s = stoff(c); let best = -1, w = 0.3; for (const k of E) { const q = Fn(k); if (stoff(q) !== s) continue; const d = f[c * 8 + 3] * f[q * 8 + 3] + f[c * 8 + 4] * f[q * 8 + 4] + f[c * 8 + 5] * f[q * 8 + 5]; if (d > w) { w = d; best = k; } } if (best < 0) { best = n0 + neu.length; neu.push([E.length ? (E[0] < n0 ? E[0] : neu[E[0] - n0][0]) : c, c]); E.push(best); } C[i + e] = best; O[i + e] = nach; } an[nach].push(t); }
    for (let k = 0; k < 10; k++) Q[nach * 10 + k] += Q[von * 10 + k]; an[von].length = 0; an[nach] = an[nach].filter(t => !tot[t]); stand[von] = -1; stand[nach]++; nachbar.clear(); for (const t of an[nach]) for (let e = 0; e < 3; e++) if (O[t * 3 + e] !== nach) nachbar.add(O[t * 3 + e]); for (const k of nachbar) lege(nach, k); return true;
  };
  while (rest > ziel && H.length) { const [, a, b, sa, sb] = runter(); if (stand[a] !== sa || stand[b] !== sb || !an[a].length || !an[b].length) continue; zieh(a, b); }
  // Reicht das nicht, gehen die kleinsten Bauteile
  if (rest > ziel * 1.1) for (const q of [...T.values()].filter(q => !q.weg).sort((a, b) => a.A - b.A)) { if (rest <= ziel * 1.1) break; weg(q); }
  // ---- Einpacken ----
  const karte = new Map(), I = [], liste = []; for (let t = 0; t < F0; t++) if (!tot[t]) for (let e = 0; e < 3; e++) { const c = C[t * 3 + e]; let k = karte.get(c); if (k === undefined) { k = liste.length; karte.set(c, k); liste.push(c); } I.push(k); }
  const f2 = new Float32Array(liste.length * 8), u2 = new Uint8Array(liste.length * 12); liste.forEach((c, k) => { const [p, s] = c < n0 ? [c, c] : neu[c - n0]; f2.set(f.subarray(s * 8, s * 8 + 8), k * 8); f2.set(f.subarray(p * 8, p * 8 + 3), k * 8); u2.set(u.subarray(s * 12, s * 12 + 12), k * 12); u2.set(u.subarray(p * 12 + 4, p * 12 + 7), k * 12 + 4); });
  return { f: f2, u: u2, idx: liste.length > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
}
