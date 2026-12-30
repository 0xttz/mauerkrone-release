// Wege zwischen Betrieb und Lager.
//   naechstesLager(w, pl, art, b) → das Lager mit dem kürzesten Weg zu Fuß, nicht mit der kürzesten Luftlinie: Hinter einer Ringmauer liegen Welten dazwischen.
//                    Merkt sich die Antwort eine Weile am Gebäude (b.lw), das steht im Spielstand und bleibt deshalb nach dem Laden gleich
// Rein lesend, für Hinweise in Tafeln und Meldungen:
//   lagerweg(w, b) → { n: Kacheln zu Fuß, luft: Luftlinie, s: Lager, art: 'stock' | 'food' | … } oder null (kein Betrieb mit Lager, kein Weg)
//   zuWeit(w, b)   → dasselbe, wenn der Weg den Ertrag spürbar drückt, sonst null. arg: es kommt deutlich weniger als die Hälfte an, fuhre: ein Ochsengespann fährt mit
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { WEIT } from '../data/balance.js';
const OHNE = new Set(['ox', 'dance']), merk = new WeakMap();
function ziel(b) { const j = BLD[b.t]?.job; if (!j || OHNE.has(j.k)) return null; const g = j.k === 'inn' ? 'ale' : j.rec ? Object.keys(j.rec[b.prod || 0]?.out || {})[0] : j.out && Object.keys(j.out)[0]; return GOODS[g]?.s || null; }
let D = null, M = null, lauf = 0; // Feld der Entfernungen, gilt nur, wo M den laufenden Zähler trägt
function suche(w, a, z, pl, max) { // kürzester Weg zu Fuß in Kacheln, bis höchstens max; mit Fächern statt Halde
  const N = w.N, nav = w.nav, S = N * N, F = [[a]]; if (!D || D.length < S) { D = new Int32Array(S); M = new Int32Array(S); lauf = 0; } lauf++; D[a] = 0; M[a] = lauf; const Z = z % N, ZZ = (z / N) | 0;
  for (let d = 0; d < F.length && d <= max * 10; d++) { const L = F[d]; if (L) for (const i of L) {
    if (D[i] !== d) continue; if (i === z) return d / 10; const x = i % N, y = (i / N) | 0; if (d + 10 * Math.max(Math.abs(x - Z), Math.abs(y - ZZ)) > max * 10) continue; // von hier reicht es nicht mehr
    for (let c = -1; c < 2; c++) for (let e = -1; e < 2; e++) {
      if ((!c && !e) || x + e < 1 || y + c < 1 || x + e >= N - 1 || y + c >= N - 1) continue; const j = i + c * N + e, q = d + (c && e ? 14 : 10); if (M[j] === lauf && D[j] <= q) continue;
      if (!nav.pass(j, pl) || (c && e && !(nav.pass(i + e, pl) && nav.pass(i + c * N, pl)))) continue; D[j] = q; M[j] = lauf; (F[q] ||= []).push(j);
    }
  } } return null;
}
// Kacheln zu Fuß vom Tor eines Betriebs mitten ins Lager, wie jemand wirklich geht: schräg über die Wiese statt im Zickzack des Rasters
export function fussweg(w, b, s) {
  const [x, z] = w.door(b), dx = Math.abs(s.cx - x), dz = Math.abs(s.cz - z), luft = Math.hypot(dx, dz), n = suche(w, w.idx(x, z), w.idx(s.cx, s.cz), b.pl, 260); return n === null ? luft * 1.3 : Math.max(luft, n * luft / (Math.max(dx, dz) + 0.4142 * Math.min(dx, dz) || 1));
}
export function naechstesLager(w, pl, art, b) {
  const L = w.stores(pl, art), m = b.lw?.[art]; if (L.length < 2) return L.length && w.nav.reach(w.idx(...w.door(b)), w.idx(...w.door(L[0])), pl) ? L[0] : null;
  if (m && w.t < m[0]) { const s = w.bld(m[1]); if (s && s.pl === pl && s.prog >= 1 && w.nav.reach(w.idx(...w.door(b)), w.idx(...w.door(s)), pl)) return s; }
  const a = w.idx(...w.door(b)), K = L.map(s => ({ s, e: Math.hypot(s.cx - b.cx, s.cz - b.cz), z: w.idx(...w.door(s)) })).filter(k => w.nav.reach(a, k.z, pl)).sort((p, q) => p.e - q.e || p.s.id - q.s.id).slice(0, 4); if (!K.length) return null;
  let best = K[0].s; if (K.length > 1 && !w.nav.clear(a, K[0].z, pl)) { let n = suche(w, a, K[0].z, pl, 260) ?? 260; for (const k of K.slice(1)) { if (k.e >= n) break; const q = suche(w, a, k.z, pl, n - 2); if (q !== null) { n = q; best = k.s; } } } // erst ab zwei Kacheln Vorteil wechseln
  (b.lw ||= {})[art] = [w.t + 400 + b.id % 50, best.id]; return best;
}
export function lagerweg(w, b) {
  const art = b.prog >= 1 && b.pl >= 0 ? ziel(b) : null; if (!art) return null; let G = merk.get(w); if (!G) merk.set(w, G = new Map()); const k = w.nav.ver + ':' + w.pl[b.pl].bver, alt = G.get(b.id); if (alt?.k === k || (alt && w.t - alt.t < 50 && w.t >= alt.t)) return alt.r;
  const q = b.lw?.[art], L = w.stores(b.pl, art), s = (q && L.find(k => k.id === q[1])) || L.reduce((m, k) => (!m || Math.hypot(k.cx - b.cx, k.cz - b.cz) < Math.hypot(m.cx - b.cx, m.cz - b.cz) ? k : m), null), e = s && Math.hypot(s.cx - b.cx, s.cz - b.cz); let r = null; if (s) { const n = suche(w, w.idx(...w.door(b)), w.idx(...w.door(s)), b.pl, 220); if (n !== null) r = { n, luft: e, s, art }; }
  G.set(b.id, { k, t: w.t, r }); return r;
}
export function zuWeit(w, b) {
  const r = lagerweg(w, b); if (!r) return null; const j = BLD[b.t].job, fuhre = j.k === 'quarry' && w.blds.some(q => q.t === 'oxpost' && q.pl === b.pl && q.on && q.ws?.length); if (fuhre && b.pile < j.pile * 0.8) return null; // Halde nicht voll: die Fuhre kommt nach
  const g = (WEIT[j.k] || 45) * (fuhre ? 1.5 : 1); return r.n >= g ? { ...r, fuhre, arg: r.n >= g * 1.35 } : null;
}
// Ist die Hauptburg ringsum zu? true, wenn man von ihrer Tür zu Fuß nicht aus dem engeren Umkreis herauskommt. Rein lesend
export function ringZu(w, pl) {
  const k = w.bld(w.pl[pl]?.keep); if (!k) return false; const N = w.N, a = w.idx(...w.door(k)), S = new Uint8Array(N * N), Q = [a], X = a % N, Z = (a / N) | 0; S[a] = 1;
  for (let q = 0; q < Q.length; q++) { const i = Q[q], x = i % N, z = (i / N) | 0; if (Math.abs(x - X) > 45 || Math.abs(z - Z) > 45 || x < 3 || z < 3 || x > N - 4 || z > N - 4) return false; for (const j of [i + 1, i - 1, i + N, i - N]) if (!S[j] && w.nav.pass(j, pl)) { S[j] = 1; Q.push(j); } } return true;
}
