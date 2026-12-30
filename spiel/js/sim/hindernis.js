import { UNITS } from '../data/units.js';

// Stammradien je Baumtyp (orientiert an STAMM in folge-kamera.js) und Findlings-Basisradien.
const STAMM = [0.26, 0.31, 0.18, 0.26, 0.47, 0.23];
const FELS_R = { findling: 0.58, boulder: 0.52, rock: 0.36, rocks: 0.36, stone: 0.36 };
const STEER_FELS = new WeakMap();

export function baumRadius(t) {
  const b = STAMM[t.k] ?? 0.26;
  return Math.min(0.30, Math.max(0.14, b * (t.s || 1) * 0.72));
}

export function unitRadius(u) {
  return UNITS[u.u]?.mount ? 0.28 : 0.19;
}

function felsRadius(q) {
  const b = FELS_R[q.k];
  return b ? Math.min(1.05, Math.max(0.25, b * (q.s || 1) * 0.58)) : 0;
}

function felsGitter(w) {
  const map = w?.map;
  if (!map || !Array.isArray(map.props)) return null;
  const props = map.props, len = props.length;
  let entry = STEER_FELS.get(map);
  if (entry && entry.len === len) return entry;
  const cols = (w.N >> 2) + 2;
  const buckets = new Array(cols * cols);
  for (let idx = 0; idx < len; idx++) {
    const q = props[idx];
    const r = felsRadius(q);
    if (!r) continue;
    const ti = q.i ?? ((q.z | 0) * w.N + (q.x | 0));
    const bx = (q.x | 0) >> 2, bz = (q.z | 0) >> 2;
    if (bx < 0 || bz < 0 || bx >= cols || bz >= cols) continue;
    const bi = bz * cols + bx;
    (buckets[bi] || (buckets[bi] = [])).push({ x: q.x, z: q.z, r, i: ti });
  }
  entry = { len, cols, buckets };
  STEER_FELS.set(map, entry);
  return entry;
}

function addSteer(x0, z0, dx, dz, rx, rz, maxF, ox, oz, r, seiteBias) {
  const vx = ox - x0, vz = oz - z0;
  const f = vx * dx + vz * dz;
  if (f <= -0.15 || f >= maxF) return 0;
  const d2 = vx * vx + vz * vz;
  if (d2 >= (maxF + r) * (maxF + r)) return 0;
  const seit = vx * rx + vz * rz;
  if (Math.abs(seit) >= r) return 0;
  const dir = Math.abs(seit) > 0.04 ? -Math.sign(seit) : seiteBias;
  return dir * (1 - Math.abs(seit) / r) * (1.25 - Math.max(0, f) / maxF) * 1.45;
}

export function ausweichKraft(w, u, x0, z0, dx, dz, rx, rz, v0, seiteBias = 1) {
  if (!w || u.up) return 0;
  const uR = unitRadius(u);
  const maxF = Math.min(2.8, Math.max(1.4, v0 * 22));
  const saum = 0.16;
  let pos = 0, neg = 0;
  const sammle = f => { if (f > 0) pos += f; else if (f < 0) neg += f; };

  if (w.treeAt && w.trees) {
    const N = w.N;
    const tx0 = Math.max(0, Math.floor(x0 - maxF - 1)), tx1 = Math.min(N - 1, Math.floor(x0 + maxF + 1));
    const tz0 = Math.max(0, Math.floor(z0 - maxF - 1)), tz1 = Math.min(N - 1, Math.floor(z0 + maxF + 1));
    for (let tz = tz0; tz <= tz1; tz++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const tidx = w.treeAt[tz * N + tx];
        if (tidx < 0) continue;
        const t = w.trees[tidx];
        if (!t || t.st !== 0 || t.g <= 0.35) continue;
        sammle(addSteer(x0, z0, dx, dz, rx, rz, maxF, t.x, t.z, baumRadius(t) + uR + saum, seiteBias));
      }
    }
  }

  const fg = felsGitter(w);
  if (fg) {
    const bx0 = Math.max(0, ((x0 | 0) >> 2) - 1), bx1 = Math.min(fg.cols - 1, ((x0 | 0) >> 2) + 1);
    const bz0 = Math.max(0, ((z0 | 0) >> 2) - 1), bz1 = Math.min(fg.cols - 1, ((z0 | 0) >> 2) + 1);
    for (let bz = bz0; bz <= bz1; bz++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        const list = fg.buckets[bz * fg.cols + bx];
        if (!list) continue;
        for (let k = 0; k < list.length; k++) {
          const q = list[k];
          if (w.occ?.[q.i] || w.wk?.[q.i]) continue;
          sammle(addSteer(x0, z0, dx, dz, rx, rz, maxF, q.x, q.z, q.r + uR + saum, seiteBias));
        }
      }
    }
  }

  if (pos > 0.08 && neg < -0.08) {
    return seiteBias >= 0 ? Math.max(pos, 0.9) : Math.min(neg, -0.9);
  }
  return pos + neg;
}

function drueckeWeg(nx, nz, ox, oz, r, yaw) {
  const dx = nx - ox, dz = nz - oz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2);
    return [ox + dx / d * r, oz + dz / d * r];
  }
  const s = Math.sin(yaw || 0), c = Math.cos(yaw || 0);
  const len = Math.hypot(s, c) || 1;
  return [ox + s / len * r, oz + c / len * r];
}

export function umgehe(w, u, x, z, out) {
  out[0] = x;
  out[1] = z;
  if (!w || u.up) return false;
  const N = w.N;
  const uR = unitRadius(u);
  const klemmt = (u.lf?.w || 0) > 10 || (u.stk || 0) > 8;
  const faktor = klemmt ? 0.42 : 1;
  const fg = felsGitter(w);
  let nx = x, nz = z, hit = false;

  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    if (w.treeAt && w.trees) {
      const cx = nx | 0, cz = nz | 0;
      const tx0 = Math.max(0, cx - 1), tx1 = Math.min(N - 1, cx + 1);
      const tz0 = Math.max(0, cz - 1), tz1 = Math.min(N - 1, cz + 1);
      for (let tz = tz0; tz <= tz1; tz++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const tidx = w.treeAt[tz * N + tx];
          if (tidx < 0) continue;
          const t = w.trees[tidx];
          if (!t || t.st !== 0 || t.g <= 0.35) continue;
          const res = drueckeWeg(nx, nz, t.x, t.z, (baumRadius(t) + uR) * faktor, u.yaw);
          if (res) { nx = res[0]; nz = res[1]; hit = true; moved = true; }
        }
      }
    }
    if (fg) {
      const cx = nx | 0, cz = nz | 0;
      const bx0 = Math.max(0, (cx >> 2) - 1), bx1 = Math.min(fg.cols - 1, (cx >> 2) + 1);
      const bz0 = Math.max(0, (cz >> 2) - 1), bz1 = Math.min(fg.cols - 1, (cz >> 2) + 1);
      for (let bz = bz0; bz <= bz1; bz++) {
        for (let bx = bx0; bx <= bx1; bx++) {
          const list = fg.buckets[bz * fg.cols + bx];
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const q = list[k];
            if (w.occ?.[q.i] || w.wk?.[q.i]) continue;
            const res = drueckeWeg(nx, nz, q.x, q.z, (q.r + uR) * faktor, u.yaw);
            if (res) { nx = res[0]; nz = res[1]; hit = true; moved = true; }
          }
        }
      }
    }
    if (!moved) break;
  }

  if (!hit) return false;
  if (!w.inside(nx, nz, 1)) return false;
  if (w.nav) {
    const oldI = w.idx(x, z), newI = w.idx(nx, nz);
    if (newI !== oldI && w.nav.pass(oldI, u.pl) && !w.nav.pass(newI, u.pl)) return false;
  }
  out[0] = nx;
  out[1] = nz;
  return true;
}
