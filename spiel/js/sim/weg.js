// Der Weg eines Soldaten über freien Boden. nav.find liefert eine Kette von Kachelmitten, hier wird daraus ein Laufweg: straff gezogen (ein Knick nur, wo ein Hindernis oder teurer Boden ihn verlangt),
// in Spuren aufgefächert (eine Gruppe nutzt die Breite des Durchgangs, wer links geht, bleibt links) und um die Ecken rund abgelaufen. Gerufen aus js/sim/move.js, Zahlen in js/data/marsch.js.
// Rein und ohne Zufall. u.bahn = [Anfang x, z, dann je Knoten von u.path ein Punkt x, z] geht mit in den Spielstand. Der Knoten ist immer die Kachel seines Punkts, deshalb lesen alle anderen u.path wie bisher.
import { MARSCH } from '../data/marsch.js';
import { TER } from '../data/terrain.js';
import { hyp } from './unit.js';

const { floor, abs, min, max, sin, cos } = Math;
// Kosten einer Kachel je Schritt, wie in nav.astar. Unter 0 = hier führt keine Gerade durch (Haus, Wand, Tor, Graben)
const boden = (w, i) => w.nav.solid[i] !== 0 ? -1 : w.nav.cost[i] * (w.trail[i] > 90 ? 0.88 : 1) * (w.occ[i] ? 1.5 : 1);
// So viel länger braucht er auf der Kachel (Furt, Moor, Schutt), wie step() in move.js
const zaeh = (w, i) => { const t = w.map.ter[i], s = w._sn ? w.schutt[i] : 0; return (t === TER.SHALLOW ? 1 / 0.55 : t === TER.MARSH ? 1 / 0.62 : 1) * (s > 15 ? 1 / max(0.5, 1 - s / 230) : 1); };
// Kosten der Geraden, -1 = nicht frei; schreibt bei Erfolg die gewichtete Dauer inzeit[0]
function strahl(w, x0, z0, x1, z1, zeit) {
  const N = w.N, dx = x1 - x0, dz = z1 - z0, l = hyp(dx, dz), X = floor(x1), Z = floor(z1), sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = dx ? abs(1 / dx) : 1e9, az = dz ? abs(1 / dz) : 1e9;
  let x = floor(x0), z = floor(z0), tx = dx ? (dx > 0 ? x + 1 - x0 : x0 - x) * ax : 1e9, tz = dz ? (dz > 0 ? z + 1 - z0 : z0 - z) * az : 1e9, t = 0, c = 0, d = 0;
  for (let n = abs(X - x) + abs(Z - z); ; n--) {
    const k = boden(w, z * N + x); if (k < 0) return -1; const m = n > 0 ? min(1, tx, tz) : 1; c += max(0, m - t) * l * k; d += max(0, m - t) * l * zaeh(w, z * N + x); t = m; if (n <= 0) { if (zeit) zeit[0] = d; return c; }
    if (tx < tz) { x += sx; tx += ax; } else { z += sz; tz += az; }
  }
}
// Dasselbe für einen Mann, der links und rechts r Platz braucht
function linie(w, x0, z0, x1, z1, r, zeit) {
  const c = strahl(w, x0, z0, x1, z1, zeit); if (c < 0 || !r) return c; const l = hyp(x1 - x0, z1 - z0); if (l < 1e-6) return c; const a = -(z1 - z0) / l * r, b = (x1 - x0) / l * r;
  return strahl(w, x0 + a, z0 + b, x1 + a, z1 + b) < 0 || strahl(w, x0 - a, z0 - b, x1 - a, z1 - b) < 0 ? -1 : c;
}
// Ist die Gerade für einen Mann mit r Platz zu beiden Seiten frei von Haus, Wand und Tor?
export const freieGerade = (w, x0, z0, x1, z1, r) => linie(w, x0, z0, x1, z1, r) >= 0;
// Knoten, die jeder genau abgeht: Mauer, Treppe, Tor, Brücke. Eine Bruchstelle darf keiner überspringen (recordEntry in move.js zählt, wer durch die Bresche kam), er darf sie aber irgendwo in ihrer Breite kreuzen
const fest = (w, n) => n >= w.nav.S || w.nav.solid[n] !== 0, bruch = (w, n) => (w.schuttK[n] & 12) === 4 && !w.wk[n] && !w.occ[n], kachel = (w, p) => floor(p[1]) * w.N + floor(p[0]);
const amZiel = (w, u, n) => [n % w.N + 0.5 + u.off, floor(n / w.N) + 0.5 + u.of2]; // wie seg() in move.js

// Ein Stück freier Weg: P = Punkte [x, z], P[0] und der letzte stehen fest. Gibt die straffe Punktfolge zurück
function straff(w, P) {
  const G = MARSCH.GERADE, luft = (a, b, n) => a === 0 ? 0.1 : b === n - 1 ? 0.2 : G.luft, zt = [0];
  let K = null, Z = null; // was die gefundene Kachelkette bis hierher kostet: das Maß für jede Abkürzung, es wächst über die Runden nicht mit
  for (let runde = 0; runde < 5; runde++) {
    const n = P.length; if (n < 3) break; if (!K) { K = [0]; Z = [0]; for (let i = 1; i < n; i++) { const c = linie(w, ...P[i - 1], ...P[i], 0, zt), l = hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); K[i] = K[i - 1] + (c < 0 ? l * 2 : c); Z[i] = Z[i - 1] + (c < 0 ? l : zt[0]); } }
    const Q = [P[0]], M = [0], Y = [0]; let i = 0;
    while (i < n - 1) { let j = i + 1, c = -1; while (j < n - 1 && j < i + G.voraus && !bruch(w, kachel(w, P[j]))) j++; for (; j > i + 1; j--) { c = linie(w, ...P[i], ...P[j], luft(i, j, n), zt); if (c >= 0 && c <= (K[j] - K[i]) * G.mehr + G.plus && zt[0] <= (Z[j] - Z[i]) * G.zeit + 0.1) break; } M.push(M[M.length - 1] + K[j] - K[i]); Y.push(Y[Y.length - 1] + Z[j] - Z[i]); Q.push(P[j]); i = j; }
    const vorher = P.length; P = Q; K = M; Z = Y; let zog = 0;
    // Jede Ecke an ihr Hindernis heranziehen: eine Nachbarkachel, über die beide Schenkel zusammen billiger sind
    for (let k = 1; k < P.length - 1; k++) for (let s = 0, br = bruch(w, kachel(w, P[k])); s < 8; s++) {
      const A = P[k - 1], B = P[k + 1], e = P.length, r0 = luft(k - 1, k, e), r1 = luft(k, k + 1, e); const h0 = linie(w, ...A, ...P[k], 0), h1 = linie(w, ...P[k], ...B, 0); if (h0 < 0 || h1 < 0) break; let best = null, bc = h0 + h1 - 0.02, b0 = 0, z0 = 0; const zm = (Z[k + 1] - Z[k - 1]) * G.zeit + 0.1;
      for (let q = 0; q < 8; q++) { const x = floor(P[k][0]) + 0.5 + RX[q], z = floor(P[k][1]) + 0.5 + RZ[q], i = floor(z) * w.N + floor(x); if (!w.inside(x, z, 1) || fest(w, i) || br && !bruch(w, i)) continue; const c0 = linie(w, ...A, x, z, r0, zt); if (c0 < 0 || c0 >= bc) continue; const d = zt[0], c1 = linie(w, x, z, ...B, r1, zt); if (c1 >= 0 && c0 + c1 < bc && d + zt[0] <= zm) { z0 = d / (d + zt[0]); bc = c0 + c1; best = [x, z]; b0 = c0; } }
      if (!best) break; P[k] = best; K[k] = K[k - 1] + (K[k + 1] - K[k - 1]) * b0 / bc; Z[k] = Z[k - 1] + (Z[k + 1] - Z[k - 1]) * z0; zog = 1;
    }
    if (!zog && P.length === vorher) break;
  }
  return P;
}
const RX = [1, 1, 0, -1, -1, -1, 0, 1], RZ = [0, 1, 1, 1, 0, -1, -1, -1];

// Wer im Weg steht, kostet: Um einen Haufen Kameraden, der wartet oder schon steht, geht er herum, statt sich hineinzustellen. Leute mit demselben Fähnlein oder demselben Marschbefehl zählen nicht, die gehen ja mit.
// Hebt die Kosten der Kacheln für die Dauer von f an und stellt sie danach genau wieder her
export function umHaufen(w, u, f) {
  const G = MARSCH.GERADE, C = w.nav.cost, M = new Map(); if (G.steht) for (const q of w.near(u.x, u.z, G.sicht)) {
    if (q === u || !q.mil || q.hp <= 0 || q.up || !w.friend(q.pl, u.pl) || hyp(q.x - q.ox, q.z - q.oz) > 0.06 || (u.vb && q.vb === u.vb) || (u.o && q.o && q.o.k === u.o.k)) continue;
    const i = w.idx(q.x, q.z); M.set(i, (M.get(i) || 0) + 1);
  }
  const alt = []; for (const [i, n] of M) { alt.push(i, C[i]); C[i] += min(G.steht * n, G.hoechst); }
  try { return f(); } finally { for (let k = 0; k < alt.length; k += 2) C[alt[k]] = alt[k + 1]; }
}
// Steht er schon eine Weile hinter Wartenden an, sucht er von hier aus neu und geht um sie herum. Nicht vor Leiter, Treppe und Tor: Dort ist die Schlange richtig
export function steckt(w, u) {
  const G = MARSCH.GERADE, k = w.t - u.vt; if (!G.an || !G.neu || !u.bahn || !u.path || u.lk || k < G.neu || k % G.neu) return; for (let i = u.pi; i < u.path.length; i++) if (fest(w, u.path[i])) return; u.path = null;
}
// In welcher Spur geht der Mann? -1 ganz links … 1 ganz rechts in seinem Haufen, gesehen in Marschrichtung (dx, dz). Dazu, wie viele mit ihm gehen
function spur(w, u, dx, dz) {
  const l = hyp(dx, dz) || 1, ax = -dz / l, az = dx / l; let n = 0, s = 0, lo = 0, hi = 0;
  for (const q of w.near(u.x, u.z, 4)) if (q !== u && q.mil && q.hp > 0 && q.pl === u.pl && !q.up && !q.crew) { const a = (q.x - u.x) * ax + (q.z - u.z) * az; n++; s += a; if (a < lo) lo = a; if (a > hi) hi = a; }
  const rel = n ? -s / (n + 1) / max(0.4, (hi - lo) / 2) : 0; return [max(-1, min(1, rel * 0.75 + u.off * 1.6)), n];
}
// Ecken auffächern: Der Innere bleibt an der Ecke, der Äußere holt aus, soweit dort Platz ist. (dx, dz) quer zum Weg zeigt nach rechts, wenn man mit x nach rechts und z nach unten auf die Karte sieht
function faecher(w, u, P) {
  const G = MARSCH.GERADE, n = P.length; if (n < 3) return P; const [s, viele] = spur(w, u, P[1][0] - P[0][0], P[1][1] - P[0][1]), breit = min(G.breit, viele * G.je); if (breit < 0.2) return P; const Q = [P[0]];
  for (let k = 1; k < n - 1; k++) {
    const [x, z] = P[k], a = hyp(x - P[k - 1][0], z - P[k - 1][1]) || 1, b = hyp(P[k + 1][0] - x, P[k + 1][1] - z) || 1, ex = (x - P[k - 1][0]) / a, ez = (z - P[k - 1][1]) / a, fx = (P[k + 1][0] - x) / b, fz = (P[k + 1][1] - z) / b;
    let nx = ex - fx, nz = ez - fz; const m = hyp(nx, nz), rechts = ex * fz - ez * fx > 0; if (m < 0.03) { nx = -ez; nz = ex; if (rechts) { nx = -nx; nz = -nz; } } else { nx /= m; nz /= m; } // nach außen
    const br = bruch(w, kachel(w, P[k])), c0 = br ? 99 : boden(w, kachel(w, P[k])) + 0.4, weit = min(breit, min(a, b) * 0.3), platz = v => { let W = 0; while (W < weit) { const t = W + 0.25, X = x + nx * v * (t + 0.3), Z = z + nz * v * (t + 0.3), i = floor(Z) * w.N + floor(X), c = w.inside(X, Z, 1) ? boden(w, i) : -1; if (c < 0 || c > c0 || br && !bruch(w, i) || linie(w, x, z, x + nx * v * t, z + nz * v * t, 0.2) < 0) break; W = t; } return W; };
    if (br) { nx = -ez; nz = ex; } // durch die Bresche in ihrer ganzen Breite, nach links wie nach rechts
    const V = Q[k - 1], links = br ? platz(-1) : 0, o = (1 + (br || !rechts ? s : -s)) / 2 * (platz(1) + links) - links; let p = P[k];
    for (const f of [1, 0.7, 0.4, 0.2]) { if (abs(o * f) < 0.05) break; const X = x + nx * o * f, Z = z + nz * o * f; if (fest(w, floor(Z) * w.N + floor(X)) || br && !bruch(w, floor(Z) * w.N + floor(X)) || linie(w, ...V, X, Z, k === 1 ? 0.1 : G.luft) < 0 || linie(w, X, Z, ...P[k + 1], G.luft) < 0) continue; p = [X, Z]; break; }
    if (p === P[k] && k > 1 && V !== P[k - 1] && linie(w, ...V, x, z, 0.2) < 0) Q[k - 1] = P[k - 1];
    Q.push(p);
  }
  Q.push(P[n - 1]); return Q;
}
// Aus der Kachelkette path (Start a) wird der Laufweg. Setzt u.bahn und gibt die neue Knotenliste zurück
export function bahnen(w, u, a, path) {
  const out = [], B = [u.x, u.z], S = w.nav.S; let cur = [u.x, u.z], i = 0; const legt = (n, x, z) => { out.push(n); B.push(x, z); cur = [x, z]; };
  if (u.up && path.length && path[0] < S && !fest(w, path[0])) legt(path[0], ...amZiel(w, u, path[i++]));
  while (i < path.length) {
    const n = path[i]; if (n >= S || w.nav.solid[n] !== 0) { const k = n % S; legt(n, k % w.N + 0.5, floor(k / w.N) + 0.5); i++; if (n >= S && i < path.length && path[i] < S && !fest(w, path[i])) legt(path[i], ...amZiel(w, u, path[i++])); continue; } // seg() rechnet hier selbst. Der Fuß von Treppe und Leiter bleibt, wo er war
    const P = [cur]; let j = i; while (j < path.length && !fest(w, path[j])) { P.push([path[j] % w.N + 0.5, floor(path[j] / w.N) + 0.5]); j++; }
    P[P.length - 1] = amZiel(w, u, path[j - 1]);
    const Q = faecher(w, u, straff(w, P)); for (let k = 1; k < Q.length; k++) legt(floor(Q[k][1]) * w.N + floor(Q[k][0]), Q[k][0], Q[k][1]); i = j;
  }
  u.bahn = B; return out;
}
// Gilt die gespeicherte Bahn für den Weg, den er gerade geht?
export const aufBahn = (w, u) => { const B = u.bahn, k = u.pi, n = u.path[k]; return !!B && B.length === u.path.length * 2 + 2 && n < w.nav.S && !u.up && w.nav.solid[n] === 0 && floor(B[2 * k + 3]) * w.N + floor(B[2 * k + 2]) === n; };
// Ist die Ecke umrundet, gilt der nächste Knoten: sobald er dem folgenden Schenkel näher ist als dem alten
export function umrundet(w, u) {
  const k = u.pi, B = u.bahn; if (k + 1 >= u.path.length || fest(w, u.path[k]) || fest(w, u.path[k + 1])) return false; const i = 2 * k, x = B[i + 2], z = B[i + 3], dx = u.x - x, dz = u.z - z; if (dx * dx + dz * dz > 2.2) return false;
  const a = hyp(x - B[i], z - B[i + 1]) || 1, b = hyp(B[i + 4] - x, B[i + 5] - z) || 1; return dx * ((x - B[i]) / a + (B[i + 4] - x) / b) + dz * ((z - B[i + 1]) / a + (B[i + 5] - z) / b) >= 0;
}
// Worauf hält er gerade zu? Auf einen Punkt ein Stück voraus auf seiner Bahn, auch schon hinter der nächsten Ecke: So wird aus dem Knick ein Bogen. null = geradewegs auf den Knoten
export function voraus(w, u, schritt) {
  const k = u.pi, B = u.bahn, i = 2 * k, ax = B[i], az = B[i + 1], x = B[i + 2], z = B[i + 3], l = hyp(x - ax, z - az); if (l < 1e-6) return null;
  const G = MARSCH.GERADE, L = G.bogen + G.tempo * schritt, t = max(0, ((u.x - ax) * (x - ax) + (u.z - az) * (z - az)) / l) + L; let X = ax + (x - ax) / l * t, Z = az + (z - az) / l * t;
  if (t >= l) { const m = u.path[k + 1]; if (m === undefined || fest(w, u.path[k]) || fest(w, m)) return null; const b = hyp(B[i + 4] - x, B[i + 5] - z); if (b < 1e-6) return null; const s = min(1, (t - l) / b); X = x + (B[i + 4] - x) * s; Z = z + (B[i + 5] - z) * s; }
  return linie(w, u.x, u.z, X, Z, 0.12) < 0 ? null : [X, Z];
}
// Der Schritt führte in eine Wand, etwa weil ihn Kameraden aus der Spur geschoben haben: an ihr entlang, statt den Weg wegzuwerfen. null = kein Platz
export function entlang(w, u, dx, dz, mv) {
  const l = hyp(dx, dz) || 1; for (const a of [0.7, -0.7, 1.4, -1.4]) { const c = cos(a), s = sin(a), x = u.x + (dx * c - dz * s) / l * mv, z = u.z + (dx * s + dz * c) / l * mv; if (w.nav.pass(w.idx(x, z), u.pl)) return [x, z]; } return null;
}
