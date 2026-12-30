// Vieh auf dem Hof (b.an, örtlich bei Drehung 0): weiden, ausweichen, sich treiben lassen, beim Scheren oder Melken stillhalten.
// Ein Tier: { x, z, yaw, a: Bewegung, at, tx, tz: Ziel oder null, n: frühester nächster Gang, v: Schritt je vier Takte, wenn es eilt, r: Mensch, der es gerade braucht, sch: zuletzt geschoren, drin: seit wann im Stall, fr: Blick am Trog }. Neue Felder dürfen fehlen
// Schritte in der Liste des Menschen (kein o[6], das gehört der Muße):
//   ['treib', Tier, [x, z, Blick] örtlich, [x, z] Welt, Takte, k]   er geht hinter dem Tier her, beide kommen zugleich an
//   ['tdreh', Tier]                                                 das Tier wendet auf der Stelle
//   ['los', Tier, 1 = geschoren]                                    es läuft zurück zur Herde. Steht der Schritt nicht mehr in seiner Liste, ist es ebenfalls frei
import { SPOTS } from '../data/spots/index.js';
import { BLD } from '../data/buildings.js';
import { hash2 } from '../core/rng.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { weide } from './gasse.js';

export const SCHRITT = 0.16; const TRAB = 0.44, HINTER = 0.60, DRINNEN = 260, FRISST = 170, NAH = { cow: 0.60, pig: 0.44, sheep: 0.44 }, VOR = 1.5; // Kacheln je vier Takte; so weit hinter dem Tier geht er; so nah kommt ihm keins, so weit sieht es voraus
const gatter = b => SPOTS[b.t]?.herd || [-1, 0, 1, 1], klemm = (v, a, b) => Math.max(a, Math.min(b, v));
const ruhe = (w, a) => { a.tx = null; a.a = 'idle'; a.at = w.t; };

// Das nächste Tier: bei der Schur das, bei dem es am längsten her ist, sonst (nah) das nächste am Ziel. ziel: wohin es soll. Rückgabe { i, ort: Platz hinter ihm }
export function waehle(w, u, b, ziel, nah) {
  let i = -1, bs = Infinity; b.an.forEach((a, k) => { const s = a.drin || (a.r && a.r !== u.id) ? Infinity : nah ? hyp(a.x - ziel[0], a.z - ziel[1]) : (a.sch ?? -1e6 + hash2(b.id, k, 3) * 999); if (s < bs) { bs = s; i = k; } }); if (i < 0) i = 0;
  const a = b.an[i], dx = ziel[0] - a.x, dz = ziel[1] - a.z, l = hyp(dx, dz) || 1; a.r = u.id; a.n = w.t + 40; ruhe(w, a); if (nah) a.a = 'eat'; return { i, ort: [a.x - dx / l * HINTER, a.z - dz / l * HINTER, Math.atan2(dx, dz)] };
}
// Das Joch liegt 0,42 hinter dem Melkplatz. Beide Eimer und die sitzende
// Magd brauchen ihren Platz, auch während die andere erst noch herankommt.
function melkplatz([x, z, r]) {
  const c = Math.cos(r), s = Math.sin(r);
  return [[x + 0.42 * s, z + 0.42 * c, 0.22], ...[-0.315, 0, 0.315].map(q => [x + q * c, z - q * s, 0.09])];
}

// Zuerst ausschließen, dass eine der beiden festgehaltenen Kühe auf dem
// jeweils anderen Melkplatz steht. Erst dann zählt, wer lange nicht dran war.
export function melkkuh(w, u, b) {
  const r = gatter(b), belegt = b.an.filter(a => a.r && a.r !== u.id && a.joch).map(a => [a, melkplatz(a.joch)]);
  let beste, kleinsterWert = Infinity;
  for (const [i, a] of b.an.entries()) {
    if (a.r && a.r !== u.id) continue;
    const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
    const seite = ((r[0] + r[2]) / 2 - a.x) * c - ((r[1] + r[3]) / 2 - a.z) * s < 0 ? -1 : 1;
    const X = a.x + 0.55 * seite * c - 0.25 * s, Z = a.z - 0.55 * seite * s - 0.25 * c, B = a.yaw - seite * Math.PI / 2;
    const jx = X - 0.42 * Math.sin(B), jz = Z - 0.42 * Math.cos(B), ort = [jx, jz, B], P = melkplatz(ort);
    if (belegt.some(([q, Q]) => luft(P, q.x, q.z, q.yaw, LEIB.cow) < 0 || luft(Q, a.x, a.z, a.yaw, LEIB.cow) < 0 ||
      P.some(([x, z, d]) => Q.some(([h, k, e]) => hyp(x - h, z - k) < d + e)))) continue;
    let eng = jx < r[0] - 0.5 || jx > r[2] + 0.5 || jz < r[1] - 0.6 || jz > r[3] + 0.7 ? 1 : 0;
    for (const q of b.an) if (q !== a && Math.min(hyp(q.x - X, q.z - Z), hyp(q.x - jx, q.z - jz)) < 0.7) eng++;
    for (const [q] of belegt) if (Math.min(hyp(q.joch[0] - X, q.joch[1] - Z), hyp(q.joch[0] - jx, q.joch[1] - jz)) < 1.1) eng += 3;
    const wert = (a.sch ?? i - 9e5) + eng * 2400;
    if (wert < kleinsterWert) { beste = { i, ort, sitz: [X, Z, B] }; kleinsterWert = wert; }
  }
  if (!beste) return null;
  const a = b.an[beste.i];
  a.r = u.id; a.n = w.t + 40; ruhe(w, a); a.joch = beste.ort;
  return beste;
}
const los = (w, b, a, i) => { const r = gatter(b); a.r = 0; a.tx = r[0] + (r[2] - r[0]) * hash2(i, w.t, 5); a.tz = r[1] + (r[3] - r[1]) * hash2(i, w.t, 6); weide(b, a, r); a.a = 'walk'; a.at = w.t; a.v = TRAB; };
export const OPVIEH = {
  treib(w, u, o) {
    const b = w.bld(u.job), a = b?.an?.[o[1]]; if (!a) return 1; const [sx, sz, sa] = o[2], n = Math.max(1, o[4]), dx = sx - a.x, dz = sz - a.z; setAnim(w, u, 'walk'); a.ox = a.x; a.oz = a.z; a.lt = w.t; a.x += dx / n; a.z += dz / n; a.tx = null; if (a.a !== 'walk') { a.a = 'walk'; a.at = w.t; }
    if (hyp(dx, dz) > 0.05) a.yaw = Math.atan2(dx, dz); const [mx, mz] = o[3], ex = mx - u.x, ez = mz - u.z; if (hyp(ex, ez) > 0.02) u.yaw = Math.atan2(ex, ez); u.x += ex / n; u.z += ez / n; u.y = w.hAt(u.x, u.z); b.act = w.t; if (--o[4] > 0) return 0; a.yaw = sa; ruhe(w, a); return 1;
  },
  // ['rein', Tier]: Es ist im Stall, man sieht es nicht mehr. Nach DRINNEN Takten kommt ein anderes heraus
  rein(w, u, o) { const a = w.bld(u.job)?.an?.[o[1]]; if (a) { a.drin = w.t; a.r = 0; a.tx = null; } return 1; },
  // ['ruf', x, z, Blick, Abstand]: Futter im Trog, alle freien Tiere kommen und stehen nebeneinander davor. b.fut: seitdem
  ruf(w, u, o) { const b = w.bld(u.job); if (!b?.an) return 1; b.fut = w.t; const L = b.an.filter(a => !a.r && !a.drin).sort((p, q) => p.x - q.x), n = L.length; L.forEach((a, i) => { a.tx = o[1] + (i - (n - 1) / 2) * o[4]; a.tz = o[2]; a.fr = o[3]; a.a = 'walk'; a.at = w.t; a.v = TRAB; }); return 1; },
  tdreh(w, u, o) { const a = w.bld(u.job)?.an?.[o[1]]; if (a) { a.yaw += Math.PI; ruhe(w, a); } return 1; },
  los(w, u, o) { const b = w.bld(u.job), a = b?.an?.[o[1]]; if (a) { if (o[2]) a.sch = w.t; if (o[2] === 2) { a.r = 0; a.n = w.t + 25; } else los(w, b, a, o[1]); } return 1; }, // 2: gemolken, sie bleibt, wo sie ist
};

// Kommt ein Mensch auf ein freies Tier zu, geht es ihm rechtzeitig aus dem Weg, zu der Seite mit mehr Platz
function weicht(w, b, a, G) {
  const WEIT = NAH[BLD[b.t].job.animal] || 0.44;
  for (const { x, z, dx, dz, l } of G) {
    const ax = a.x - x, az = a.z - z, t = ax * dx + az * dz; if (t < -0.15 || t > Math.min(l + 0.25, VOR)) continue; const q = ax * dz - az * dx; if (Math.abs(q) > WEIT) continue;
    const r = gatter(b); let s = q < 0 ? -1 : 1, X, Z; for (let k = 0; k < 2; k++, s = -s) { X = klemm(a.x + dz * s * (WEIT + 0.22 - s * q), r[0], r[2]); Z = klemm(a.z - dx * s * (WEIT + 0.22 - s * q), r[1], r[3]); if (Math.abs((X - x) * dz - (Z - z) * dx) > WEIT * 0.9) break; }
    delete a.fr; a.tx = X; a.tz = Z; if (a.a !== 'walk') { a.a = 'walk'; a.at = w.t; } a.v = TRAB; return true;
  }
  return false;
}
// Wo ein Mensch an seinem Tier arbeitet und wo sein Joch steht, geht kein anderes Tier hin. Punkte [x, z, Halbmesser], örtlich
function besetzt(w, b, ort) {
  const P = []; for (const a of b.an) { const u = a.r && w.unit(a.r); if (!u || u.inside) continue; const [x, z] = ort(u.x, u.z), o = u.q[0], da = a.joch || (o?.[0] === 'do' && (o[1] === 'shear' || o[1] === 'binden')); if (da && hyp(x - a.x, z - a.z) < 1.1) P.push([x, z, 0.34]); if (a.joch) { const [X, Z, r] = a.joch, c = Math.cos(r), s = Math.sin(r); for (const q of [-0.315, 0, 0.315]) P.push([X + q * c, Z - q * s, 0.09]); } } return P; // das Joch zählt schon, bevor sie damit ankommt
}
const LEIB = { cow: [0.60, 0.21], pig: [0.20, 0.15], sheep: [0.18, 0.15] }; // Mitte bis Mitte Kopf oder Hinterteil, halbe Breite
// So viel Luft bleibt zwischen dem Tier an dieser Stelle mit diesem Blick und den besetzten Punkten, negativ: Es steht darin
function luft(P, x, z, yaw, [l, r]) { const s = Math.sin(yaw), c = Math.cos(yaw); let n = 9; for (const [X, Z, R] of P) { const dx = X - x, dz = Z - z, t = klemm(dx * s + dz * c, -l, l); n = Math.min(n, hyp(dx - t * s, dz - t * c) - R - r); } return n; }
// Ziel, auf dessen Weg am meisten Luft bleibt. Rückgabe: wie viel
function umweg(w, b, a, i, P, M) {
  const r = gatter(b); let best = -9; for (let k = 0; k < 14; k++) {
    const nah = k < 8, x = nah ? klemm(a.x + 0.8 * Math.sin(k * 0.785 + i), r[0], r[2]) : r[0] + (r[2] - r[0]) * hash2(i, w.t, 20 + k), z = nah ? klemm(a.z + 0.8 * Math.cos(k * 0.785 + i), r[1], r[3]) : r[1] + (r[3] - r[1]) * hash2(i, w.t, 40 + k), l = hyp(x - a.x, z - a.z); if (l < 0.4) continue;
    const yaw = Math.atan2(x - a.x, z - a.z); let n = 0.15; for (let q = 0; q <= l; q += 0.2) n = Math.min(n, luft(P, a.x + (x - a.x) * q / l, a.z + (z - a.z) * q / l, yaw, M)); n = Math.min(n, luft(P, x, z, yaw, M));
    for (const q of b.an) if (q !== a && !q.drin && hyp(q.x - x, q.z - z) < 0.6) n -= 0.1; if (n > best) { best = n; a.tx = x; a.tz = z; }
  } if (a.tx !== null && a.a !== 'walk') { a.a = 'walk'; a.at = w.t; } delete a.fr; return best;
}
// Um ein stehendes Tier geht es herum statt hindurch. Rückgabe: wie weit es dafür von der geraden Richtung y abweicht. e: so weit ist es noch, v: so weit geht es jetzt. Am Trog stehen sie dicht an dicht, die letzten Schritte zählen deshalb nicht
const BOGEN = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6];
function herum(b, a, y, e, v, [l, r]) {
  const P = []; for (const q of b.an) if (q !== a && !q.drin && q.tx === null && hyp(q.x - a.x, q.z - a.z) < 1.3) for (const k of [-1, -0.33, 0.33, 1]) P.push([q.x + k * l * Math.sin(q.yaw), q.z + k * l * Math.cos(q.yaw), r]); if (!P.length) return 0; const jetzt = luft(P, a.x, a.z, a.yaw, [l, r]); let best = 0, n = -9;
  for (const d of BOGEN) { let m = 9; for (const s of [v, v + 0.2, v + 0.45]) if (s <= v || s < e - 0.35) m = Math.min(m, luft(P, a.x + s * Math.sin(y + d), a.z + s * Math.cos(y + d), y + d, [l, r])); if (e < 0.5 || m > 0.02 || (jetzt < 0 && m > jetzt + 0.03)) return d; m -= Math.abs(d) * 0.02; if (m > n) { n = m; best = d; } } return best;
}
// Alle vier Takte: weiden, ausweichen, zum Ziel gehen
export function weidegang(w, b) {
  if (w.t % 4) return; const G = [], c = Math.cos(b.rot * Math.PI / 2), s = Math.sin(b.rot * Math.PI / 2), ort = (x, z) => [(x - b.cx) * c - (z - b.cz) * s, (x - b.cx) * s + (z - b.cz) * c];
  for (const id of b.ws || []) { const u = w.unit(id), o = u?.q[0]; if (!u || u.inside || (o?.[0] !== 'in' && o?.[0] !== 'treib')) continue; const [x, z] = ort(u.x, u.z), [X, Z] = o[0] === 'in' ? ort(o[1], o[2]) : ort(...o[3]), l = hyp(X - x, Z - z); if (l > 0.1) G.push({ x, z, dx: (X - x) / l, dz: (Z - z) / l, l }); }
  const P = besetzt(w, b, ort), M = LEIB[BLD[b.t].job.animal] || LEIB.sheep;
  for (const [i, a] of b.an.entries()) {
    if (a.drin) { if (w.t - a.drin < DRINNEN) continue; a.drin = 0; los(w, b, a, a.x); continue; }
    if (a.r) { if (w.unit(a.r)?.q.some(o => (o[0] === 'los' || o[0] === 'rein') && b.an[o[1]] === a)) continue; a.r = 0; if (a.x < gatter(b)[0] || a.x > gatter(b)[2] || a.z < gatter(b)[1] || a.z > gatter(b)[3]) los(w, b, a, 0); }
    if (G.length) weicht(w, b, a, G);
    if (a.tx === null && a.n > w.t + 8 && b.an.some(q => q !== a && !q.drin && hyp(q.x - a.x, q.z - a.z) < (BLD[b.t].job.animal === 'cow' ? 0.42 : 0.30))) a.n = w.t + 4; // steht ineinander: einer geht bald weiter
    if (P.length) { // steht es schon zu nah, geht es weg. Führt sein nächster Schritt näher heran, sucht es einen anderen Weg oder bleibt stehen
      const jetzt = luft(P, a.x, a.z, a.yaw, M); if (a.tx === null) { if (jetzt < 0 && umweg(w, b, a, i, P, M) <= jetzt) a.tx = null; }
      else { const y = Math.atan2(a.tx - a.x, a.tz - a.z), l = Math.max(SCHRITT, Math.min(a.v || SCHRITT, hyp(a.tx - a.x, a.tz - a.z))), dann = luft(P, a.x + l * Math.sin(y), a.z + l * Math.cos(y), y, M); if (dann < 0.03 && dann < jetzt && umweg(w, b, a, i, P, M) < Math.min(0, jetzt)) { ruhe(w, a); a.n = w.t + 12; } }
    }
    if (a.tx !== null) { const dx = a.tx - a.x, dz = a.tz - a.z, e = hyp(dx, dz), v = Math.min(a.v || SCHRITT, Math.max(SCHRITT, e)); if (e < 0.12) { a.tx = null; a.v = 0; if (a.fr !== undefined) { a.x += dx; a.z += dz; /* genau auf seinen Platz, sonst stehen zwei am Trog zu dicht und eins geht wieder */ a.yaw = a.fr; delete a.fr; a.a = 'eat'; a.at = w.t; a.n = w.t + FRISST; continue; } a.a = w.rng.chance(0.7) ? 'eat' : 'idle'; a.at = w.t; a.n = w.t + 40 + w.rng.int(140); } else { const y = Math.atan2(dx, dz), d = a.fr !== undefined ? herum(b, a, y, e, v, M) : 0; a.x += Math.sin(y + d) * v; a.z += Math.cos(y + d) * v; a.yaw = y + d; } }
    else if (w.t > a.n) { const r = gatter(b); a.tx = w.rng.range(r[0], r[2]); a.tz = w.rng.range(r[1], r[3]); weide(b, a, r); a.a = 'walk'; a.at = w.t; }
  }
}
