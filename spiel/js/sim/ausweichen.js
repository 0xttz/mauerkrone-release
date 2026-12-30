// Zu Fuß vor einem Karren: Käme ein fahrender Karren einem in den nächsten anderthalb Sekunden zu nah, tritt er rechtzeitig aus dessen Bahn, an die Wand oder in die nächste Lücke, und wartet dort, bis der Wagen vorbei ist.
// Im Freien reicht meist der Bogen aus gasse.js, dann ist hier nichts zu tun. Gespeichert wird u.aus = { c: Karren, x, z: dort wartet er, t: seit wann, a: steht seit }, darf fehlen. Kein Zufall
import { setAnim } from './move.js';
import { hyp } from './unit.js';
import { haelt } from './torweg.js';
import { fahrende, pq, NASE, HECK, SCHRITT } from './karren.js';

const { abs, max, min, sin, cos } = Math;
const NAH = 0.44, WEG = 0.6, VORAUS = 15, LANGE = 50, GANG = 0.15; // so nah darf ihm der Wagen kommen; so weit weg wartet er; Takte voraus; so lange höchstens; Kacheln je Takt
const E = new Map(); let takt = -1, welt = null; // je Karren die Mittellinien aller vorausgesehenen Orte: [Nase x, z, Heck x, z] ...

function linien(w, a) {
  if (takt !== w.t || welt !== w) { E.clear(); takt = w.t; welt = w; }
  let L = E.get(a.c.id);
  if (L && L.length >= a.n * 4) return L;
  if (!L) { L = new Float64Array(Math.max(64, a.n * 4)); } else { L = new Float64Array(a.n * 4); }
  for (let k = 0; k < a.n; k++) { const x = a.B[k * 3], z = a.B[k * 3 + 1], y = a.B[k * 3 + 2], s = sin(y), c = cos(y); L[k * 4] = x + s * NASE; L[k * 4 + 1] = z + c * NASE; L[k * 4 + 2] = x - s * HECK; L[k * 4 + 3] = z - c * HECK; }
  E.set(a.c.id, L); return L;
}
const ab = (L, k, x, z) => pq(x, z, L[k * 4], L[k * 4 + 1], L[k * 4 + 2], L[k * 4 + 3]);
const tempo = a => { const c = a.c, v = hyp(c.x - c.ox, c.z - c.oz); return v > 0.03 ? v : 0.12; };
// Käme ihm der Wagen zu nah, wenn er so weitergeht? Steht er schon halb darin, zählt nur, ob es enger wird
function trifft(w, a, x, z, vx, vz) {
  const L = linien(w, a), j = SCHRITT / tempo(a), d0 = ab(L, 0, x, z); for (let k = 1; k < a.n && k * j <= VORAUS; k++) { const d = ab(L, k, x + vx * k * j, z + vz * k * j); if (d < NAH && d < d0 - 0.02) return k; } return 0;
}
const bis = (w, a, x, z) => { const L = linien(w, a); let d = 9; for (let k = 0; k < a.n; k++) d = min(d, ab(L, k, x, z)); return d; };
function platz(w, u, a) {
  const L = linien(w, a), n = w.nav, frei = (x, z) => w.inside(x, z, 2) && n.pass(w.idx(x, z), u.pl) && n.solid[w.idx(x, z)] !== 2, y = w.hAt(u.ox, u.oz);
  let bw = 1e9, bx = 0, bz = 0; const seite = (x, z) => { let d = 9, s = 0; for (let k = 0; k < a.n; k++) { const e = ab(L, k, x, z); if (e < d) { d = e; s = (L[k * 4] - L[k * 4 + 2]) * (z - L[k * 4 + 3]) - (L[k * 4 + 1] - L[k * 4 + 3]) * (x - L[k * 4 + 2]); } } return s; }, hier = seite(u.ox, u.oz);
  const pruef = (x, z, r) => {
    if (r >= bw || !frei(x, z) || r && (!frei((x + u.ox) / 2, (z + u.oz) / 2) || !frei(x + (x - u.ox) / r * 0.14, z + (z - u.oz) / r * 0.14) || abs(w.hAt(x, z) - y) > 0.6)) return; const d = bis(w, a, x, z); if (d < NAH + 0.02) return;
    const wert = r + max(0, WEG - d) * 3 + (r && seite(x, z) * hier < 0 ? 0.9 : 0); if (wert >= bw || w.some(x, z, 0.44, q => q !== u && !q.inside && !q.up && (!q.path || q.aus?.a)) || w.some(x, z, 2, q => q !== u && q.aus && hyp(q.aus.x - x, q.aus.z - z) < 0.44)) return; bw = wert; bx = x; bz = z;
  };
  pruef(u.ox, u.oz, 0); for (const r of [0.3, 0.55, 0.8, 1.1, 1.4, 1.8, 2.3]) for (let k = 0; k < 12; k++) { const g = (k + (u.id & 1) * 0.5) * 0.5236; pruef(u.ox + sin(g) * r, u.oz + cos(g) * r, r); }
  return bw < 1e9 ? [bx, bz] : null;
}
// Für jeden, der auf einem Weg ist. true = er tritt gerade beiseite oder wartet, sein Schritt ist damit erledigt
export function ausDerBahn(w, u) {
  const C = fahrende(); let o = u.aus; if (o) {
    const a = C.find(b => b.c.id === o.c), l = hyp(u.tx - u.ox, u.tz - u.oz) || 1, fertig = !a || !a.n || haelt(a.c) || !u.path || u.up || w.t - o.t > LANGE || hyp(a.x - u.ox, a.z - u.oz) > 6;
    if (fertig || w.t - o.t > 4 && !trifft(w, a, u.ox, u.oz, (u.tx - u.ox) / l * 0.13, (u.tz - u.oz) / l * 0.13)) { u.aus = null; return false; }
    const doppelt = w.some(o.x, o.z, 0.3, q => q !== u && q.aus && q.id < u.id); // stehen zwei auf demselben Fleck, rückt einer
    if ((w.t - o.t) % 3 === 0 && (doppelt || bis(w, a, o.x, o.z) < NAH)) { const P = platz(w, u, a); if (P && (P[0] !== o.x || P[1] !== o.z)) { o.x = P[0]; o.z = P[1]; o.a = 0; } } // der Wagen nimmt einen anderen Weg als gedacht
    const d = hyp(o.x - u.ox, o.z - u.oz); if (d > 0.05) { const v = min(d, GANG); u.x = u.ox + (o.x - u.ox) / d * v; u.z = u.oz + (o.z - u.oz) / d * v; if (d > 0.12) u.yaw = Math.atan2(o.x - u.ox, o.z - u.oz); setAnim(w, u, u.carry ? 'carry' : 'walk'); }
    else { u.x = u.ox; u.z = u.oz; o.a ||= w.t; setAnim(w, u, 'idle'); u.at = o.a; u.yaw = Math.atan2(a.x - u.x, a.z - u.z); } u.y = w.hAt(u.x, u.z); u.qx = u.qz = 0; return true;
  }
  if (!C.length) return false; for (const a of C) {
    if (!a.n || a.c === u || abs(a.x - u.ox) > 4.5 || abs(a.z - u.oz) > 4.5 || haelt(a.c)) continue; const k = trifft(w, a, u.ox, u.oz, u.x - u.ox, u.z - u.oz); if (!k) continue; const P = platz(w, u, a); if (!P) continue;
    u.aus = { c: a.c.id, x: P[0], z: P[1], t: w.t, a: 0 }; return ausDerBahn(w, u);
  }
  return false;
}
