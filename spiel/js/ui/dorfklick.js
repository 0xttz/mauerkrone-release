// Wen meint der Zeiger: den Menschen oder den Betrieb, in dem er steht? Wer zu sehen ist und nah am Zeiger steht, geht vor. Steht Dach oder Wand davor, ist der Betrieb gemeint.
// Bauleute, die im Bild noch am Dach arbeiten, während die Rechnung sie schon entlassen hat (buildings.haeltAn), gehören für Zeiger und Tafel zu diesem Bau. Sonst träfe ein Klick aufs fertige Haus den Mann davor.
//   vorrang(w, ich, h, verstellt, amBau)   aus einem Treffer von stage.pick: entscheidet, setzt h.unit auf 0, wenn der Betrieb gemeint ist, und merkt sich den Menschen in h.dahinter
//   amBau(stage, u)          der Bau, an dem er im Bild noch arbeitet, oder null
//   schild(w, u, bau)        Name und Beruf am Zeiger
import { BLD } from '../data/buildings.js';
import { beruf } from './hud-info.js';
import { istPerson, name } from '../sim/person.js';

export const NAH = 0.6; // so viele Figurenhöhen neben dem Körper gilt er noch als gemeint
export const ZIVIL_BAU = new Set(['church', 'house', 'market', 'well']);
export const offen = b => !!b && (BLD[b.t].walk === 'open' || !!BLD[b.t].flat);
export const bewohner = (w, ich, id) => { const u = id && w.unit(id); return u && u.u === 'civ' && u.pl === ich ? u : null; };
export const amBau = (stage, u) => (u && stage?.buildings?.haeltAn?.(u.id)) || null;
export function imZielRing(w, x, z) {
  const prüfe = g => {
    if (!g || g.done) return false;
    if (g.k === 'all' || g.k === 'any') return !!g.of?.some(prüfe);
    return g.k === 'near' && g.x !== undefined && g.z !== undefined && g.r > 0 && Math.hypot(x - g.x, z - g.z) <= g.r;
  };
  return !!w?.mission?.goals?.some(prüfe);
}
export function vorrang(w, ich, h, verstellt, amBau) {
  const u = h && bewohner(w, ich, h.unit), b = u && h.bld && (amBau?.(u)?.id || u.job) === h.bld ? w.bld(h.bld) : null;
  if (b && b.prog >= 1 && !offen(b) && (h.nah > NAH || verstellt?.(b))) { h.dahinter = u.id; h.unit = 0; } return h;
}
// Trifft der Strahl (Ort o, Richtung d, im Maß des Modells) das Netz näher als weit? Über der Höhe bis steht noch nichts
const LAGE = new WeakMap();
export function trifftNetz(geo, ox, oy, oz, dx, dy, dz, weit, bis = Infinity) {
  let G = LAGE.get(geo);
  if (!G) {
    const p = geo.attributes.position, n = p.count, P = new Float32Array(n * 3);
    let minX = 1e9, minY = 1e9, minZ = 1e9, maxX = -1e9, maxY = -1e9, maxZ = -1e9;
    for (let i = 0; i < n; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    LAGE.set(geo, G = { P, I: geo.index?.array || null, n: geo.index ? geo.index.count : n, minX, minY, minZ, maxX, maxY, maxZ });
  }
  // Schneller Quader-Test vor dem Dreieckslauf
  let t0 = 0.01, t1 = weit;
  const invX = dx !== 0 ? 1 / dx : 0, invY = dy !== 0 ? 1 / dy : 0, invZ = dz !== 0 ? 1 / dz : 0;
  if (dx === 0) { if (ox < G.minX || ox > G.maxX) return false; } else { let a = (G.minX - ox) * invX, b = (G.maxX - ox) * invX; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  if (dy === 0) { if (oy < G.minY || oy > G.maxY) return false; } else { let a = (G.minY - oy) * invY, b = (G.maxY - oy) * invY; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  if (dz === 0) { if (oz < G.minZ || oz > G.maxZ) return false; } else { let a = (G.minZ - oz) * invZ, b = (G.maxZ - oz) * invZ; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
  if (oy + dy * t0 >= bis && oy + dy * t1 >= bis) return false;
  const { P, I, n } = G; for (let i = 0; i < n; i += 3) {
    const a = (I ? I[i] : i) * 3, b = (I ? I[i + 1] : i + 1) * 3, c = (I ? I[i + 2] : i + 2) * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz; if (det > -1e-9 && det < 1e-9) continue; const q = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az, s = (tx * px + ty * py + tz * pz) * q; if (s < 0 || s > 1) continue;
    const kx = ty * uz - tz * uy, ky = tz * ux - tx * uz, kz = tx * uy - ty * ux, r = (dx * kx + dy * ky + dz * kz) * q; if (r < 0 || s + r > 1) continue; const t = (vx * kx + vy * ky + vz * kz) * q; if (t > 0.01 && t < weit && oy + dy * t < bis) return true;
  } return false;
}
export const taetig = (w, u, bau) => { const b = u.job && w.bld(u.job); return bau || b?.site || u.siteJob ? (u.fem ? 'Bauhelferin' : 'Bauhelfer') : b ? beruf(u) : u.crim ? 'Langfinger' : ''; };
export function schild(w, u, bau) { const t = taetig(w, u, bau), n = istPerson(u) ? name(w, u) : u.fem ? 'Dorfbewohnerin' : 'Dorfbewohner'; return t ? `${n} · ${t}` : n; }
