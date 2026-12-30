// Torweg und einspurige Gasse: Wo ein Ochsenkarren die ganze Breite braucht, wartet man vor der Öffnung an der Wand, bis er durch ist. Wer schon drin ist, geht zuerst hinaus, so lange hält der Karren davor.
// Aufruf aus gasse.js, jeden Takt neu gerechnet. Gespeichert wird nur u.eng: beim Fußgänger { k, f, m, e, x, z, t, a }, beim Karren { t }. t = seit wann, a = seit wann er still steht. Kein Zufall
import { seg, setAnim } from './move.js';
import { hyp } from './unit.js';

const { abs, max, min, sin, cos, sign } = Math;
const GEDULD = 26, PAUSE = 80;  // so lange hält ein Karren höchstens, und so lange danach fährt er durch, statt gleich wieder zu halten
const LANGE = 25, HART = 90;    // wer so lange gewartet hat, kommt vor dem nächsten Karren dran; in einen fahrenden Wagen läuft er erst nach HART Takten, damit nie etwas für immer klemmt
const LANG = 6;                 // längere Gassen sperrt kein Karren ab, das dauerte zu lange
const VOR = 1.9, NAH = 1.3;       // so weit vor der Öffnung meldet sich der Karren an und hält, wenn noch jemand entgegenkommt (ein anderer Karren: FERN); näher davor hält er nicht mehr, sonst käme keiner an ihm vorbei hinaus
const FERN = 3.2;
const NASE = 0.7, HECK = 1.15;  // der Ochse vor seinem Ort, die Achse dahinter. Frei ist die Öffnung erst, wenn auch der Kasten ein Stück weg ist
const S = [], T = new Map(), P = [0, 0, 0]; // Engstellen mit Karren in diesem Takt, je Karren eine; Kachel -> die Karren dort

// 0 = offen, 1 = schmal und läuft in z, 2 = schmal und läuft in x
function schmal(w, i, pl) { const n = w.nav, N = w.N; if (!n.pass(i, pl)) return 0; return !n.pass(i - 1, pl) && !n.pass(i + 1, pl) ? 1 : !n.pass(i - N, pl) && !n.pass(i + N, pl) ? 2 : 0; }
function stelle(w, i, pl) {
  const a = schmal(w, i, pl); if (!a) return null; const d = a === 1 ? w.N : 1; let lo = i, hi = i, n = 1;
  while (n <= LANG && schmal(w, lo - d, pl) === a) { lo -= d; n++; } while (n <= LANG && schmal(w, hi + d, pl) === a) { hi += d; n++; }
  return n > LANG ? null : { a, d, lo, hi, von: a === 1 ? (lo / w.N) | 0 : lo % w.N, bis: (a === 1 ? (hi / w.N) | 0 : hi % w.N) + 1, c: null, s: 1, drin: false, weit: 0 };
}
// Weg von u vor sich her, in Schritten von r bis zur Länge l: ruft f(x, z, Kachel, Wegpunkt), bis f etwas anderes als undefined liefert
function voraus(w, u, l, r, f) {
  const p = u.path, N = w.N; if (!p) return undefined; let x = u.x, z = u.z, k = u.pi, tx = u.tx, tz = u.tz, da = 0;
  while (k < p.length && p[k] < w.nav.S) {
    const d = hyp(tx - x, tz - z), hx = d ? (tx - x) / d : 0, hz = d ? (tz - z) / d : 0;
    for (let s = min(r, d); ; s = min(s + r, d)) { if (da + s > l) return undefined; const q = f(x + hx * s, z + hz * s, w.idx(x + hx * s, z + hz * s), k); if (q !== undefined) return q; if (s >= d) break; }
    da += d; x = tx; z = tz; const n = p[++k]; if (n === undefined) break; tx = n % N + 0.5; tz = ((n / N) | 0) + 0.5;
  }
  return undefined;
}
const laengs = (q, x, z) => (q.a === 1 ? z : x);
const muendung = q => (q.s > 0 ? q.von : q.bis); // hier fährt der Karren hinein

const HALTEN = new Set();
export const haelt = c => HALTEN.has(c), halten = c => { HALTEN.add(c); }; // halten: auch vor einem anderen Karren (karren.js)
// Vor allen anderen im Takt: Wo steckt ein Karren in einer Engstelle, und wo will gleich einer hinein?
export function torwege(w, karren) {
  if (S.length) { S.length = 0; T.clear(); } HALTEN.clear();
  for (const c of karren) {
    if (c.inside || c.up || c.hp <= 0 || !c.path || c.wz >= GEDULD + 5) continue;
    const y = c.qz ? c.qx : c.yaw, hx = sin(y), hz = cos(y); let q = null, drin = true;
    for (const h of [0, HECK, HECK / 2, HECK + 0.8]) { q = stelle(w, w.idx(c.x - hx * h, c.z - hz * h), c.pl); if (q) break; }
    if (!q) { drin = false; const i = voraus(w, c, FERN, 0.25, (x, z, i) => (schmal(w, i, c.pl) ? (P[0] = x, P[1] = z, i) : undefined)); if (i !== undefined) q = stelle(w, i, c.pl); }
    if (!q) continue; q.c = c; q.drin = drin; const v = drin ? (q.a === 1 ? hz : hx) : laengs(q, P[0] - c.x, P[1] - c.z); if (abs(v) < 0.2) { if (drin) continue; q.s = laengs(q, c.x, c.z) < (q.von + q.bis) / 2 ? 1 : -1; } else q.s = sign(v);
    q.weit = drin ? 0 : hyp(P[0] - c.x, P[1] - c.z); S.push(q);
  }
  for (const q of S) { if (!q.drin && q.weit > NAH && gegen(q)) HALTEN.add(q.c); if (q.weit > VOR) continue; for (let i = q.lo; i <= q.hi; i += q.d) { const L = T.get(i); if (L) L.push(q); else T.set(i, [q]); } raeumen(w, q); }
  for (const q of S) if (q.weit <= VOR && !HALTEN.has(q.c) && wartet(w, q.c, q)) stehe(w, q.c);
}
// Kommt ein anderer Karren entgegen, der schon drin steckt oder zuerst da war?
const gegen = q => S.some(o => o !== q && o.a === q.a && o.lo === q.lo && o.s !== q.s && (o.drin || (o.weit < VOR && q.weit > VOR) || (q.weit < VOR) === (o.weit < VOR) && o.c.id < q.c.id));
// Der Karren hält, wenn seine Geduld noch reicht
function stehe(w, c) { const da = c.eng ? w.t - c.eng.t : 1e9; if (da < GEDULD + PAUSE && da >= GEDULD) return; if (da >= GEDULD) c.eng = { t: w.t }; HALTEN.add(c); }
// Steht oder kommt dem Karren noch jemand entgegen, oder geht einer dicht vor ihm her?
function wartet(w, c, q) {
  const N = w.N, kommt = !q.drin && q.weit >= NAH; // ist er schon dicht davor, hält er nur noch hinter einem Vordermann
  const X = q.a === 1 ? q.lo % N + 0.5 : (q.von + q.bis) / 2, Z = q.a === 1 ? (q.von + q.bis) / 2 : ((q.lo / N) | 0) + 0.5, R = (q.bis - q.von) / 2 + 2.4, o = laengs(q, c.x, c.z);
  return w.some(X, Z, R, u => {
    if (u.u !== 'civ' || u === c || u.kind === 'oxcart' || u.inside || u.up || u.lk) return false; const l = laengs(q, u.x, u.z); if (kommt && u.eng && u.eng.f === undefined && u.path && (l - (q.s > 0 ? q.bis : q.von)) * q.s > 0) return hyp(u.x - X, u.z - Z) < R; if (abs(q.a === 1 ? u.x - X : u.z - Z) > 0.5 || l < q.von - 0.4 || l > q.bis + (q.drin ? 0.2 : 0)) return false;
    const v = laengs(q, u.x - u.ox, u.z - u.oz) * q.s, vor = (l - o) * q.s; if (vor < 0) return false; const nah = hyp(u.x - c.x, u.z - c.z); return kommt ? v < 0.03 || nah < q.weit + 0.9 : v > -0.02 && nah < NASE + 0.65;
  });
}
// Der Karren hält: Der Schritt dieses Takts gilt nicht
export function halte(w, c) { c.x = c.ox; c.z = c.oz; c.y = c.oy; { c.anim = 'idle'; c.at = w.t - max(0, c.wz); } }

// Muss, wer in Richtung e (Vorzeichen längs) bei Kachel m hineinwill, den Karren erst durchlassen? l = sein Ort längs
function gesperrt(q, e, l, seit) {
  if (seit > LANGE && !q.drin && q.weit > NAH) return false;
  if (e !== q.s) return true; const c = q.c, y = c.qz ? c.qx : c.yaw, o = laengs(q, c.x, c.z), M = muendung(q);
  if (q.drin) return (laengs(q, c.x - sin(y) * HECK, c.z - cos(y) * HECK) - M) * q.s < 0.7; // hinterher erst, wenn die Achse über die Schwelle ist
  return (l - o) * q.s < 1.6; // wer weit genug voraus ist, geht vor ihm hinein
}
// Platz an der Wand neben der Öffnung f, aus der Bahn des Karrens und ohne anderen auf den Füßen zu stehen. false = keiner
function nische(w, u, L, f, e, ux = u.x, uz = u.z) {
  const N = w.N, X = f % N + 0.5, Z = ((f / N) | 0) + 0.5, B = [], q = L[0]; let entgegen = false; for (const q of L) { const c = q.c; if (e !== q.s) { entgegen = true; voraus(w, c, q.bis - q.von + 6, 0.4, (x, z) => { if ((laengs(q, x, z) - (q.s > 0 ? q.bis : q.von)) * q.s > 0) B.push(x, z); }); } else B.push(c.x, c.z); }
  let best = 1e9; const frei = (x, z) => { if (!w.inside(x, z, 2)) return false; const i = w.idx(x, z); return w.nav.solid[i] === 0 ? w.occ[i] === 0 : w.nav.pass(i, u.pl) && !T.has(i); };
  const pruef = (x, z, wert) => {
    if (wert >= best || !frei(x, z) || !frei((x * 2 + ux) / 3, (z * 2 + uz) / 3) || !frei((x + ux * 2) / 3, (z + uz * 2) / 3) || abs(w.hAt(x, z) - w.hAt(ux, uz)) > 0.6) return;
    for (let i = 0; i < B.length; i += 2) if (hyp(B[i] - x, B[i + 1] - z) < 0.85) return;
    if (w.some(x, z, 1.9, o => o !== u && !o.inside && !o.up && (o.eng?.f !== undefined ? hyp(o.eng.x - x, o.eng.z - z) < 0.48 : !o.path && hyp(o.x - x, o.z - z) < 0.45))) return;
    best = wert; P[0] = x; P[1] = z;
  };
  const quer = q.a === 1 ? ux - X : uz - Z, rechts = (quer ? sign(quer) : q.a === 1 ? -e : e); if (entgegen || abs(quer) > 0.85) pruef(ux, uz, 0.1);
  for (const v of [0, 0.5, 1, 1.6, 2.4]) for (const s of [0.95, 1.45, 1.95, 2.45]) for (const r of [rechts, -rechts]) { const x = q.a === 1 ? X + r * s : X - e * v, z = q.a === 1 ? Z - e * v : Z + r * s; pruef(x, z, hyp(x - ux, z - uz) + v * 0.3 + (r === rechts ? 0 : 0.4)); }
  return best < 1e9;
}
// Wer in der Durchfahrt steht, etwa unterm Torbogen vor dem Regen, geht vor dem Karren hinaus und stellt sich danach wieder hin
function raeumen(w, q) {
  const o = laengs(q, q.c.x, q.c.z), N = w.N, m = (q.lo + q.hi) >> 1; w.some(m % N + 0.5, ((m / N) | 0) + 0.5, (q.bis - q.von) / 2 + 0.8, u => {
    if (u.u !== 'civ' || u.path || u.inb || u.inside || u.up || u.siteJob || u.raus !== -1 || u.q?.[0]?.[0] !== 'do' || !T.get(w.idx(u.x, u.z))?.includes(q) || (laengs(q, u.x, u.z) - o) * q.s < 0) return false;
    const f = (q.s > 0 ? q.hi : q.lo) + q.s * q.d; if (!w.nav.pass(f, u.pl) || !nische(w, u, [q], f, -q.s, f % N + 0.5, ((f / N) | 0) + 0.5)) return false; u.q.unshift(['go', P[0], P[1]], ['do', 'idle', 10], ['go', u.x, u.z]); return false;
  });
}
// Für jeden, der unterwegs ist. true = er wartet vor einer Engstelle, sein Schritt ist damit erledigt
export function vorEngstelle(w, u) {
  let o = u.eng; if (!o && !S.length) return false;
  if (o && o.f !== undefined) {
    const L = T.get(o.m), da = w.t - o.t; if (!u.path || u.path[o.k] !== o.f || u.up) { u.eng = null; return false; }
    if (!L || da >= HART || !L.some(q => gesperrt(q, o.e, laengs(q, u.x, u.z), da))) { u.eng = da > LANGE ? { t: w.t } : null; u.x = u.ox; u.z = u.oz; u.y = u.oy; u.pi = o.k; seg(w, u); u.qx = 0; u.qz = 0.4; return false; } // die Bahn ist frei
    u.pi = o.k; const d = hyp(o.x - u.ox, o.z - u.oz); u.tx = o.x; u.tz = o.z; u.qx = u.qz = 0; if (d > 0.06 && !o.a) return true; // noch auf dem Weg dorthin
    if (!o.a) o.a = w.t; u.x = u.ox; u.z = u.oz; u.y = u.oy; setAnim(w, u, 'idle'); u.at = o.a; const N = w.N; u.yaw = Math.atan2(o.m % N + 0.5 - u.x, ((o.m / N) | 0) + 0.5 - u.z); return true;
  }
  if (o && w.t - o.t >= PAUSE) o = u.eng = null; if (!S.length || T.has(w.idx(u.x, u.z))) return false;
  let nah = false; for (const q of S) if (abs(q.c.x - u.x) < 11 && abs(q.c.z - u.z) < 11) nah = true; if (!nah) return false;
  const m = voraus(w, u, 2.4, 0.3, (x, z, i, k) => { if (T.has(i)) { P[2] = k; return i; } }); if (m === undefined) return false;
  const L = T.get(m), q = L[0], k = P[2], e = laengs(q, u.x, u.z) < (q.von + q.bis) / 2 ? 1 : -1, rand = e > 0 ? q.lo : q.hi, f = rand - e * q.d, weg = abs(laengs(q, u.x, u.z) - (e > 0 ? q.von : q.bis)); if (m !== rand || !w.nav.pass(f, u.pl) || !L.some(q => gesperrt(q, e, laengs(q, u.x, u.z), o ? HART : 0) && (weg <= 1.3 || (q.drin && e !== q.s)))) return false; // wer von der Seite aus einer Tür kommt, ist schon drin
  if (!nische(w, u, L, f, e)) return false;
  u.path = [...u.path.slice(0, k), f, ...u.path.slice(k)]; u.pi = k; u.eng = { k, f, m, e, x: P[0], z: P[1], t: w.t, a: 0 }; u.x = u.ox; u.z = u.oz; u.y = u.oy; u.tx = P[0]; u.tz = P[1]; u.qx = u.qz = 0; return true;
}
