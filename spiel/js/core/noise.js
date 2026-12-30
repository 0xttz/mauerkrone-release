import { hash2 } from './rng.js';

const fade = t => t * t * t * (t * (t * 6 - 15) + 10);

// Wertrauschen 0..1, stetig, optional kachelbar mit Periode p
export function vnoise(x, y, seed = 0, p = 0) {
  let xi = Math.floor(x), yi = Math.floor(y);
  const xf = fade(x - xi), yf = fade(y - yi);
  let x1 = xi + 1, y1 = yi + 1;
  if (p) { xi = ((xi % p) + p) % p; yi = ((yi % p) + p) % p; x1 = ((x1 % p) + p) % p; y1 = ((y1 % p) + p) % p; }
  const a = hash2(xi, yi, seed), b = hash2(x1, yi, seed), c = hash2(xi, y1, seed), d = hash2(x1, y1, seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}

export function fbm(x, y, oct = 4, seed = 0, p = 0, gain = 0.5) {
  let v = 0, amp = 1, sum = 0, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * vnoise(x * f, y * f, seed + i * 17, p * f); sum += amp; amp *= gain; f *= 2; }
  return v / sum;
}

export function ridged(x, y, oct = 4, seed = 0) {
  let v = 0, amp = 1, sum = 0, f = 1;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(vnoise(x * f, y * f, seed + i * 31) * 2 - 1); v += amp * n * n; sum += amp; amp *= 0.5; f *= 2; }
  return v / sum;
}

// Zellrauschen: liefert Abstand zum naechsten (f1) und zweitnaechsten (f2) Punkt sowie Zell-ID; kachelbar mit p
// p, q = Periode in x und y (fuer kachelbare Muster)
export function worley(x, y, seed = 0, p = 0, jitter = 1, q = p) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0, cx = 0, cy = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    let gx = xi + i, gy = yi + j;
    let hx = gx, hy = gy;
    if (p) { hx = ((gx % p) + p) % p; hy = ((gy % q) + q) % q; }
    const px = gx + 0.5 + (hash2(hx, hy, seed) - 0.5) * jitter, py = gy + 0.5 + (hash2(hx, hy, seed + 77) - 0.5) * jitter;
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = hash2(hx, hy, seed + 191); cx = px; cy = py; } else if (d < f2) f2 = d;
  }
  return { f1, f2, id, cx, cy };
}
