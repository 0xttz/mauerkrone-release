// Burgwart: führt im Burgduell die Besatzung einer fremden Burg. Rein und deterministisch, handelt nur über world.cmd wie jeder andere.
// Wird von aiTick gerufen, wenn p.ai.wache gesetzt ist.
import { BLD } from '../data/buildings.js';

// ---------- Umriss ----------
// umriss(w, pl) → { ver, zu, box: [x0, z0, x1, z1], cx, cz, r, innen: Uint8Array(N²) (1 Kernhof, 2 weiterer umschlossener Hof), hof: Kacheln im Kernhof, tore: [id…], ring: [Kachel…] }
// zu: Ring geschlossen (Tore gelten als zu). Offen: innen = alles Begehbare im Kasten. ring: eigene Mauer-, Turm- und Torkacheln, die an innen grenzen
const WEIT = 60, MERK = new WeakMap();
export function umriss(w, pl) {
  const alt = MERK.get(w)?.[pl]; if (alt && alt.ver === w.nav.ver) return alt; const N = w.N, S = N * N, p = w.pl[pl], K = w.bld(p.keep), kx = K ? K.cx : p.sx, kz = K ? K.cz : p.sz; let x0 = Math.floor(kx) - 4, z0 = Math.floor(kz) - 4, x1 = x0 + 8, z1 = z0 + 8;
  const nah = (x, z) => Math.abs(x - kx) < WEIT && Math.abs(z - kz) < WEIT, box = (x, z) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }, tore = [];
  for (let i = 0; i < S; i++) if (w.wk[i] ? w.wown[i] === pl : (w.moat[i] === 2 || w.pitch[i]) && w.moatOwn[i] === pl) { const x = i % N, z = (i / N) | 0; if (nah(x, z)) box(x, z); }
  for (const b of w.blds) if (b.pl === pl && !b.att && BLD[b.t].cat === 'castle' && nah(b.cx, b.cz)) { box(b.x, b.z); box(b.x + b.w - 1, b.z + b.d - 1); if (b.gate && b.prog >= 1) tore.push(b.id); }
  const innen = new Uint8Array(S), c = w.nav.regions(-9), lab = c.lab, [dx, dz] = K ? w.door(K) : [kx, kz], d = w.idx(dx, dz), L = lab[d], zu = !!L && w.nav.inner(d); let hof = 0;
  const mein = i => (w.wk[i] ? w.wown[i] === pl : w.occ[i] ? (b => !!b && b.pl === pl && (!!BLD[b.t].top || !!b.gate))(w.bld(w.occ[i])) : false), ring = [];
  if (zu) { const neben = new Set(); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (lab[i] === L) { innen[i] = 1; hof++; } else if (lab[i] && !neben.has(lab[i]) && c.n.get(lab[i]) < 900 && w.nav.inner(i) && [i + 1, i - 1, i + N, i - N].some(mein)) neben.add(lab[i]); } if (neben.size) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (!innen[i] && neben.has(lab[i])) innen[i] = 2; } }
  else for (let z = z0 + 1; z < z1; z++) for (let x = x0 + 1; x < x1; x++) { const i = z * N + x; if (!w.nav.solid[i]) { innen[i] = 1; hof++; } }
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const i = z * N + x; if (mein(i) && [i + 1, i - 1, i + N, i - N].some(j => innen[j])) ring.push(i); }
  const u = { ver: w.nav.ver, zu, box: [x0, z0, x1, z1], cx: (x0 + x1 + 1) / 2, cz: (z0 + z1 + 1) / 2, r: Math.hypot(x1 - x0 + 1, z1 - z0 + 1) / 2, innen, hof, tore, ring }; (MERK.get(w) || MERK.set(w, {}).get(w))[pl] = u; return u;
}

export function burgwart(w, p) { void w; void p; }
