// Bauplatz einebnen: die Grundflaeche kommt auf eine Hoehe, ringsum wird nur so viel Boden bewegt, dass nichts, was vorher begehbar war, zu steil wird.
// Rechnet allein auf dem Hoehenfeld h aus (N + 1) x (N + 1) Ecken, damit Welt (world.level) und Burgenplaner dasselbe Gelaende sehen.
import { MAX_SLOPE } from '../data/terrain.js';
const WEIT = 8, GRENZE = MAX_SLOPE - 0.04, SAUM = 0.42; // Reichweite in Kacheln, erlaubter Hang, Hang direkt am Haus (vor der Tuer soll man gut stehen)

// Return the inclusive bounds of affected tiles, or null if the footprint was already level.
export function ebne(h, N, q, y, occupied) {
  // Only interior corners can move. Any of the four adjacent tiles can anchor one.
  const pinned = (x, z) => {
    const i = z * N + x;
    return occupied(i) || occupied(i - 1) || occupied(i - N) || occupied(i - N - 1);
  };
  const W = N + 1, X = q.x + q.w, Z = q.z + q.d, x0 = Math.max(0, q.x - WEIT), z0 = Math.max(0, q.z - WEIT), x1 = Math.min(N, X + WEIT), z1 = Math.min(N, Z + WEIT), B = x1 - x0, R = [q.x, q.z, X, Z]; let ch = false;
  const hang = i => { const a = h[i], b = h[i + 1], c = h[i + W], d = h[i + W + 1]; return Math.max(a, b, c, d) - Math.min(a, b, c, d); }, innen = (x, z) => x >= q.x && x <= X && z >= q.z && z <= Z;
  const offen = new Uint8Array(B * (z1 - z0)); for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (hang(z * W + x) <= MAX_SLOPE) offen[(z - z0) * B + x - x0] = 1; // 1 = war begehbar, 2 = steht schon in der Schlange
  for (let z = q.z; z <= Z; z++) for (let x = q.x; x <= X; x++) if (Math.abs(h[z * W + x] - y) > 0.01) { h[z * W + x] = y; ch = true; } if (!ch) return null;
  const starr = i => { const x = i % W, z = (i / W) | 0; return x <= x0 || z <= z0 || x >= x1 || z >= z1 || innen(x, z) || pinned(x, z); }, neu = (i, v) => { h[i] = v; const x = i % W, z = (i / W) | 0; R[0] = Math.min(R[0], x); R[1] = Math.min(R[1], z); R[2] = Math.max(R[2], x); R[3] = Math.max(R[3], z); };
  for (let z = q.z - 1; z <= Z + 1; z++) for (let x = q.x - 1; x <= X + 1; x++) { const i = z * W + x; if (innen(x, z) || starr(i)) continue; const v = Math.max(y - SAUM, Math.min(y + SAUM, h[i])); if (v !== h[i]) neu(i, v); }
  const Q = [], rein = i => { const x = i % W, z = (i / W) | 0; if (x < x0 || z < z0 || x >= x1 || z >= z1) return; const k = (z - z0) * B + x - x0; if (offen[k] === 1) { offen[k] = 2; Q.push(i); } };
  for (let z = q.z - 2; z <= Z + 1; z++) for (let x = q.x - 2; x <= X + 1; x++) if (x >= 0 && z >= 0 && !(x >= q.x && x < X && z >= q.z && z < Z)) rein(z * W + x);
  for (let k = 0; k < Q.length && k < 2500; k++) {
    const i = Q[k]; offen[(((i / W) | 0) - z0) * B + i % W - x0] = 1; let lo = i, hi = i; for (const j of [i + 1, i + W, i + W + 1]) { if (h[j] < h[lo]) lo = j; if (h[j] > h[hi]) hi = j; }
    const zu = h[hi] - h[lo] - GRENZE; if (zu <= 1e-3) continue; const a = starr(lo), b = starr(hi); if (a && b) continue; if (!b) neu(hi, h[hi] - (a ? zu : zu / 2)); if (!a) neu(lo, h[lo] + (b ? zu : zu / 2));
    for (const v of [lo, hi]) for (const j of [v, v - 1, v - W, v - W - 1]) rein(j);
  }
  return [Math.max(0, R[0] - 1), Math.max(0, R[1] - 1), Math.min(N - 1, R[2]), Math.min(N - 1, R[3])];
}
