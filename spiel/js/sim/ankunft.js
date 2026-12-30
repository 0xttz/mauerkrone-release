// Ankunft im Eilmarsch (js/sim/verband.js, „eilen“): Die Plätze am Ziel stehen fest, sobald der Befehl kommt. Jeder Mann läuft geradewegs auf seinen Platz, bremst auf den letzten Schritten, dreht sich dabei in die Front und bleibt stehen.
// Früher lief jeder zu einer Kachelmitte, rückte dort auf einen Platz um die Mitte der Unterwegsseienden und, sobald die Hälfte da war, noch einmal auf den endgültigen.
// V.ank = { x, z, yaw, W, neu }: Anker, Front und Breite am Ziel, u.vs ist der Platz darin, u.o.ank = 1 heißt: Der Marschbefehl führt genau dorthin. V.ank gilt, bis das Fähnlein sich bewegt, dreht, kämpft oder Leute verliert, danach gelten wieder die Regeln des Verbands.
// Rein rechnerisch, kein Zufall, alles speicherbar.
import { ANKUNFT as A } from '../data/ankunft.js';
import { MARSCH } from '../data/marsch.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { dabei as inSchicht, wunsch, vektor } from './lauf.js';
import { freieGerade } from './weg.js';
import { platz, sitze, leute, verband, feldschlacht } from './verband.js';

const { sin, cos, abs, min, max, floor, ceil, atan2 } = Math, wink = d => atan2(sin(d), cos(d)), Q = [0, 0], LAUF = MARSCH.LAUF;
const gestalt = (V, a) => ({ x: a.x, z: a.z, yaw: a.yaw, We: a.W, ab: V.ab, gl: V.gl });
const wende = (u, yaw) => { u.yaw = wink(u.yaw + max(-A.drehen, min(A.drehen, wink(yaw - u.yaw)))); };
const panzer = u => { const d = UNITS[u.u]; return d.rng ? 3 : d.armor === 'plate' ? 0 : d.armor === 'mail' ? 1 : 2; };

// ---------- Plätze ----------
// Platz des Mannes in der Welt
export function ziel(V, u, aus) { return platz(gestalt(V, V.ank), u.vs, aus); }
// Liegt zwischen Anker und Platz eine Mauer, ein Tor oder tiefes Wasser, oder führt die Linie durch eine Lücke darin (bis vier Kacheln)? Dann wäre der Platz auf der falschen Seite. Dieselbe Regel wie „quer“ beim Eilmarsch in verband.js
function drueben(w, ax, az, bx, bz) {
  const zu = (x, z) => { if (!w.inside(x, z, 1)) return false; const i = w.idx(x, z); return !!w.wk[i] || w.map.ter[i] === TER.DEEP || !!(w.nav.solid[i] === 2 && w.bld(w.occ[i])?.gate); };
  const l = hyp(bx - ax, bz - az), n = max(1, ceil(l * 2)), qx = -(bz - az) / (l || 1), qz = (bx - ax) / (l || 1);
  for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (zu(x, z) || ((zu(x + qx, z + qz) || zu(x + 2 * qx, z + 2 * qz)) && (zu(x - qx, z - qz) || zu(x - 2 * qx, z - 2 * qz)))) return true; } return false;
}
// Prüft, ob auf Platz k einer stehen kann: offener Boden, kein anderes Fähnlein, vom Anker oder einem schon geprüften Nachbarplatz gerade zu erreichen
function pruefer(w, V, a, besetzt) {
  const G = gestalt(V, a), mitte = w.idx(a.x, a.z), P = [];
  return k => {
    platz(G, k, Q); const [x, z] = Q; if (!w.inside(x, z, 1)) return false; const i = w.idx(x, z); if (w.nav.solid[i] || w.occ[i]) return false;
    for (const b of besetzt) if (abs(b[0] - x) < A.platz && abs(b[1] - z) < A.platz && hyp(b[0] - x, b[1] - z) < A.platz) return false;
    if (!w.nav.clear(mitte, i, V.pl, Infinity) && !P.some(p => hyp(p[0] - x, p[1] - z) < 2 && w.nav.clear(w.idx(p[0], p[1]), i, V.pl, Infinity))) return false;
    if (drueben(w, a.x, a.z, x, z)) return false; P.push([x, z]); return true;
  };
}
// n freie Plätze um den Anker. Versperrte entfallen, dafür rücken die Leute dahinter zusammen. → { L: Platznummern, zu: Zahl der versperrten } oder null
function freie(w, V, a, n, besetzt) {
  if (!w.inside(a.x, a.z, 1) || w.nav.solid[w.idx(a.x, a.z)]) return null; const frei = pruefer(w, V, a, besetzt), L = []; let zu = 0;
  const soll = sitze(n, a.W); for (const k of soll) if (frei(k)) L.push(k); else zu++;
  const drin = new Set(soll), reihe = floor((n - 1) / a.W), rang = [...Array(a.W).keys()].sort((p, q) => abs(p - (a.W - 1) / 2) - abs(q - (a.W - 1) / 2) || p - q);
  for (let r = reihe; r <= reihe + A.tiefer && L.length < n; r++) for (const c of rang) { const k = r * a.W + c; if (L.length < n && !drin.has(k) && frei(k)) L.push(k); }
  return L.length === n ? { L, zu } : null;
}
// Billigste Zuordnung Mann → Platz (Ungarische Methode, höchstens SCHLACHT.HOECHST Leute). K[i][j] = Kosten, → Platz je Mann
export function zuordnen(K) {
  const n = K.length, u = new Float64Array(n + 1), v = new Float64Array(n + 1), p = new Int32Array(n + 1), weg = new Int32Array(n + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const m = new Float64Array(n + 1).fill(Infinity), da = new Uint8Array(n + 1);
    do { da[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0; for (let j = 1; j <= n; j++) if (!da[j]) { const c = K[i0 - 1][j - 1] - u[i0] - v[j]; if (c < m[j]) { m[j] = c; weg[j] = j0; } if (m[j] < d) { d = m[j]; j1 = j; } } for (let j = 0; j <= n; j++) if (da[j]) { u[p[j]] += d; v[j] -= d; } else m[j] -= d; j0 = j1; } while (p[j0]);
    do { const j = weg[j0]; p[j0] = p[j]; j0 = j; } while (j0);
  }
  const R = []; for (let j = 1; j <= n; j++) R[p[j] - 1] = j - 1; return R;
}
// Das Quadrat der Strecke hält die Ordnung des Haufens: Wer vorn geht, kommt nach vorn, wer links geht, nach links, niemand kreuzt
function verteile(w, V, a, L, S) {
  const G = gestalt(V, a), P = S.map(k => platz(G, k, [0, 0])), r0 = L.map(panzer), hoch = max(...r0), hinten = a.W + (a.W >> 1);
  const K = L.map((u, i) => S.map((k, j) => (P[j][0] - u.x) ** 2 + (P[j][1] - u.z) ** 2 + A.ruestung * floor(k / a.W) * (hoch - r0[i]) + (u.u === 'banner' ? 10 * (abs(k % a.W - hinten % a.W) + abs(floor(k / a.W) - 1)) : 0)));
  zuordnen(K).forEach((j, i) => { L[i].vs = S[j]; });
}
// Anker, Front und Plätze festlegen. fest = der Anker bleibt genau hier
export function belege(w, V, x, z, yaw, L, besetzt, fest) {
  const n = L.length, W = max(1, min(V.W, n)), s = sin(yaw), c = cos(yaw); let b = null, bs = Infinity;
  for (const f of fest ? [0] : [0, 1, -1, 2, -2, 3]) { for (const q of fest ? [0] : [0, 1, -1, 2, -2]) { const a = { x: x + s * f - c * q, z: z + c * f + s * q, yaw, W }, R = freie(w, V, a, n, besetzt); if (!R) continue; const k = R.zu + (abs(f) + abs(q)) * 0.75; if (k < bs) { bs = k; b = [a, R.L]; } } if (bs <= (abs(f) + 1) * 0.75) break; }
  if (!b) return false; verteile(w, V, b[0], L, b[1]); V.ank = b[0]; V.We = W; V.ql = 0; for (const u of L) schicke(w, V, u); return true;
}
// Der Marschbefehl des Mannes führt auf die Kachel seines Platzes, die letzten Schritte genau darauf
function schicke(w, V, u) {
  if (!u.o?.ank) return; ziel(V, u, Q); const altX = u.hx, altZ = u.hz, klar = w.nav.clear(w.idx(u.x, u.z), w.idx(Q[0], Q[1]), u.pl, Infinity);
  u.o.n = w.idx(Q[0], Q[1]); u.hx = Q[0]; u.hz = Q[1]; u.hu = 0;
  if (u.o.ank === 2 && !(klar && (inSchicht(w, u) || hyp(altX - Q[0], altZ - Q[1]) < 1.5))) u.o.ank = 1; /* liegt auch der neue Platz frei vor ihm, geht er geradewegs weiter, statt für einen Takt zur nächsten Kachelmitte umzukehren */
  if (u.path && u.goal !== u.o.n && !(u.lk && u.lift)) {
    const N = w.N, S = w.nav.S, alt = u.goal;
    const klein = alt >= 0 && alt < S && u.o.n < S && hyp(alt % N + 0.5 - Q[0], floor(alt / N) + 0.5 - Q[1]) < 1.5 && w.nav.pass(u.o.n, u.pl) && w.nav.clear(alt, u.o.n, u.pl, Infinity);
    if (!klein) u.path = null;
  }
}

// Wo die Leute der anderen eigenen Fähnlein stehen oder nach ihrem Marsch stehen werden
export function vergeben(w, pl, ohne) {
  const L = [], P = [0, 0]; for (const V of w.vb) if (V.pl === pl && !ohne.has(V.id) && V.ph !== 'flieht' && !V.oben) for (const u of leute(w, V)) if ((!u.o || u.o.ank) && !u.up) { if (V.ank) ziel(V, u, P); else platz(V.ziel ? { x: V.zx, z: V.zz, yaw: V.zyaw, We: V.We, ab: V.ab, gl: V.gl } : V, u.vs, P); L.push([P[0], P[1]]); } return L;
}

// ---------- Aufruf aus orderUnits: Der Eilmarsch ist befohlen ----------
export function eilplaetze(w, gruppen, us) {
  if (!A.an) return; const P = [0, 0], besetzt = vergeben(w, verband(w, gruppen[0]?.id)?.pl, new Set(gruppen.map(g => g.id)));
  for (const g of gruppen) {
    const V = verband(w, g.id), L = V && us.filter(u => u.vb === g.id && u.o?.k === 'move'); if (!V?.eil || !L.length || L.length !== leute(w, V).length) continue; V.ank = undefined;
    for (const u of L) u.o.ank = 1; if (!belege(w, V, V.eil[0], V.eil[1], V.eil[2], L, besetzt)) { for (const u of L) u.o.ank = 0; continue; }
    V.eil[0] = V.ank.x; V.eil[1] = V.ank.z; for (const u of L) { ziel(V, u, P); besetzt.push([P[0], P[1]]); }
  }
  // Lose Leute, die mitgeschickt sind, stellen sich neben die Fähnlein, nicht mitten hinein
  const N = w.N, eng = i => { const x = i % N + 0.5, z = floor(i / N) + 0.5; return besetzt.some(b => abs(b[0] - x) < A.platz && abs(b[1] - z) < A.platz); };
  const lose = us.filter(u => !u.vb && u.o?.k === 'move' && u.o.n < w.nav.S), belegt = new Set(lose.map(u => u.o.n));
  for (const u of lose) if (eng(u.o.n)) { const q = [u.o.n], da = new Set(q); for (let a = 0; a < q.length && a < 600; a++) { const i = q[a]; if (!belegt.has(i) && !eng(i)) { belegt.add(i); u.o.n = i; u.hx = i % N + 0.5; u.hz = floor(i / N) + 0.5; break; } for (const j of [i + 1, i - 1, i + N, i - N]) if (!da.has(j) && w.nav.solid[j] === 0) { da.add(j); q.push(j); } } }
}
// „Halt“ mitten im Eilmarsch: Die Spitze hält an der Vorhut, Nachzügler schließen auf (kein Umdrehen zum Gesamtmittelpunkt)
export function haltHier(w, V) {
  if (!A.an || !V.ank) return; const L = leute(w, V).filter(u => !u.up && !u.lk && !u.crew); if (L.length !== V.ids.length) { V.ank = undefined; return; }
  const yaw = V.yaw, s = sin(yaw), c = cos(yaw);
  const P = L.map(u => ({ u, p: u.x * s + u.z * c })).sort((a, b) => a.p - b.p || a.u.id - b.u.id);
  const lead = P[max(0, min(P.length - 1, floor((P.length - 1) * 0.72)))].u;
  const v = (ceil(L.length / max(1, min(V.W, L.length))) - 1) * V.gl / 2;
  V.ank = undefined;
  if (belege(w, V, lead.x - s * v * 0.35, lead.z - c * v * 0.35, yaw, L, [])) { V.x = V.ank.x; V.z = V.ank.z; }
}

// ---------- Takt ----------
// Fähnlein, die der Spieler selbst führt (wie eigen() in js/sim/move.js), nicht in der Feldschlacht
const eigen = (w, V) => { const H = w.flags.heer; return !!w.pl[V.pl] && !w.pl[V.pl].ai && w.flags.lauf?.von !== V.pl && !(H && H.von === V.pl && H.st !== 'frei' && V.ids.some(id => !H.frei.includes(id))) && !feldschlacht(w); };
// Einer ist gefallen: Aus dem letzten Glied rückt der Nächste in die Lücke, alle anderen bleiben stehen
function aufruecken(w, V, L) {
  const W = V.ank.W, frei = pruefer(w, V, V.ank, []); for (const u of L) frei(u.vs);
  for (;;) { const voll = new Set(L.map(u => u.vs)), r = floor(max(...voll) / W); let k = 0; while (k < r * W && (voll.has(k) || !frei(k))) k++; if (k >= r * W) return; ziel(V, { vs: k }, Q); let b = null, bd = Infinity; for (const u of L) if (floor(u.vs / W) === r) { const d = hyp(u.x - Q[0], u.z - Q[1]); if (d < bd) { bd = d; b = u; } } b.vs = k; schicke(w, V, b); }
}
// Je Fähnlein, bevor es seine Glieder ordnet. true = die Plätze gelten, nichts umordnen
export function haelt(w, V, n) {
  const a = V.ank;
  if (!a) { // Ein Marsch im Glied endet: Auch hier tritt jeder einmal auf seinen Platz und bleibt, statt sich später noch einmal umzustellen, wenn die Breite wechselt
    if (!A.an || !A.glied || V.ph !== 'steht' || w.t - V.pt !== 1 || V.bef !== 'halten' || V.eil || V.oben || V.hin || V.fest || V.line || V.q.length || V.neu || n !== V.ids.length || V.nah < T.DREHEN || !V.ort || hyp(V.x - V.ort[0], V.z - V.ort[1]) > 0.1 || !eigen(w, V)) return false;
    const L = leute(w, V); return !L.some(u => u.o || u.up || u.lk || u.crew) && belege(w, V, V.x, V.z, V.yaw, L, vergeben(w, V.pl, new Set([V.id])), 1);
  }
  if (!V.eil && (V.ph !== 'steht' || V.ziel || V.oben || hyp(V.x - a.x, V.z - a.z) > 0.05 || abs(wink(V.yaw - a.yaw)) > 0.05)) { V.ank = undefined; return false; }
  if (n !== V.ids.length || V.neu) { // einer ist gefallen oder fort
    const L = leute(w, V); if (V.neu === 2 || L.length < T.REST) { V.ank = undefined; return false; } V.ids = L.map(u => u.id); for (const k of ['fu', 'ba']) if (V[k] && !V.ids.includes(V[k])) V[k] = L[0].id;
    aufruecken(w, V, L); return true;
  }
  if (V.eil && !a.neu && (w.t + V.id) % 3 === 0) { const L = leute(w, V); if (L.some(u => { ziel(V, u, Q); return hyp(Q[0] - u.x, Q[1] - u.z) < A.neu; })) { a.neu = 1; verteile(w, V, a, L, L.map(u => u.vs)); for (const u of L) schicke(w, V, u); } }
  return true;
}
// Kommen die Letzten noch aus einem Handgemenge und ist am Ziel selbst kein Feind, bleibt es beim Eilmarsch, bis sie sich gelöst haben. Sonst stünde das Fähnlein „im Gedränge“, sein Anker schöbe sich dort herum, und die Angekommenen rückten wieder los
export function wartet(w, V, kontakt) {
  const a = V.ank; if (!a || !V.eil || V.ziel || !(kontakt || V.ph === 'gedraenge')) return false;
  return !w.near(a.x, a.z, T.WEICHEN.nah, V.pl).some(q => q.mil && q.hp > 0 && !q.up && !q.under && w.foe(V.pl, q.pl));
}
// Die Hälfte ist da: Der Anker liegt jetzt am Ziel. true = erledigt
export function angekommen(w, V, kontakt) {
  const a = V.ank; if (!a) return false; if (V.ziel || kontakt) { V.ank = undefined; return false; }
  V.x = V.zx = a.x; V.z = V.zz = a.z; V.yaw = V.zyaw = a.yaw; V.eil[0] = a.x; V.eil[1] = a.z; return true;
}
// Ein Schritt geradeaus auf den Platz. 1 unterwegs, 2 da, 0 geht so nicht
export function schritt(w, u, d, x, z, yaw, tempo) {
  if (u.bt > w.t && !(u.bk & 1)) return 1; const dx = x - u.x, dz = z - u.z, q = hyp(dx, dz); if (q < 0.02) { wende(u, yaw); return 2; }
  const t = w.map.ter[w.idx(u.x, u.z)], s = w._sn ? w.schutt[w.idx(u.x, u.z)] : 0, v = min(tempo * (t === TER.SHALLOW ? 0.55 : t === TER.MARSH ? 0.62 : 1) * (s > 15 ? max(0.5, 1 - s / 230) : 1), max(A.sacht, q * A.bremsen)), mv = min(q, v / 10), nx = u.x + dx / q * mv, nz = u.z + dz / q * mv, i = w.idx(nx, nz);
  if (inSchicht(w, u)) return schrittWunsch(w, u, d, x, z, yaw, v, q);
  if (!w.inside(nx, nz, 1) || w.nav.solid[i]) return 0; if (i !== w.idx(u.x, u.z) && w.trail[i] < 200) w.trail[i]++;
  const lauf = atan2(dx, dz); u.x = nx; u.z = nz; u.y = w.hAt(nx, nz); u.vt = w.t; u.run = (u.run || 0) + mv;
  if (q < A.front) { const r = wink(lauf + max(-A.schief, min(A.schief, wink(yaw - lauf))) - u.yaw) * min(1, 1.3 * mv / q); wende(u, u.yaw + r); } else wende(u, lauf); /* die Drehung verteilt sich gleichmäßig auf den Rest des Wegs */ setAnim(w, u, d.mount ? 'ride' : v > (T.RUHE.gehen + T.RUHE.laufen) / 2 ? 'run' : 'walk');
  return q - mv < 0.02 ? 2 : 1;
}
// Dasselbe in der Bewegungsschicht (lauf.js): nur der Wunsch. Auf dem letzten Stück dreht er sich schon in die Front
function schrittWunsch(w, u, d, x, z, yaw, v, q) {
  if (q < 0.25 && u.lf.w > 4) return 2; const a = q < A.front ? (1 - q / A.front) * 0.8 : 0, [bx, bz] = vektor(yaw), dx = (x - u.x) / q * (1 - a) + bx * a, dz = (z - u.z) / q * (1 - a) + bz * a, l = hyp(dx, dz); u.vt = w.t; if (a && l > 0.2) wunsch(w, u, x, z, v / 10, q, dx / l, dz / l); else wunsch(w, u, x, z, v / 10, q);
  setAnim(w, u, d.mount ? 'ride' : v > (T.RUHE.gehen + T.RUHE.laufen) / 2 ? 'run' : 'walk'); return 1;
}
// Was der Boden zwischen zwei Punkten kostet, abgetastet je halbe Kachel
function boden(w, ax, az, bx, bz) { const l = hyp(bx - ax, bz - az), n = max(1, ceil(l * 2)); let c = 0; for (let k = 0; k < n; k++) c += w.nav.cost[w.idx(ax + (bx - ax) * (k + 0.5) / n, az + (bz - az) * (k + 0.5) / n)]; return c * l / n; }
// Darf er geradeaus auf seinen Platz? Der Boden ist frei, und die Gerade kostet kaum mehr als der Rest des gefundenen Wegs
function gerade(w, u, x, z) {
  if (inSchicht(w, u) && !freieGerade(w, u.x, u.z, x, z, 0.1)) return false; // von da aus, wo er wirklich steht: Die Schicht schiebt ihn auch seitwärts
  if (!u.path && u.o.ank === 2) return true; // einmal geprüft: Die Gerade bleibt frei, auch wenn ihn einer einen Schritt zur Seite drückt
  if (!w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), u.pl, Infinity)) return false; if (!u.path) return hyp(x - u.x, z - u.z) < 1.5;
  let c = 0, a = u.x, b = u.z; for (let k = u.pi; k < u.path.length; k++) { const n = u.path[k]; if (n >= w.nav.S) return false; const p = n % w.N + 0.5, q = floor(n / w.N) + 0.5; c += boden(w, a, b, p, q); a = p; b = q; }
  return boden(w, u.x, u.z, x, z) <= c * A.mehr + A.plus;
}
// Marschbefehl mit festem Platz, in tickUnit vor dem gewöhnlichen Weg. 0 = den gewöhnlichen Weg gehen, 1 = unterwegs, 2 = angekommen
export function anlauf(w, u, d, o) {
  const V = verband(w, u.vb); if (!V?.ank) { o.ank = 0; return 0; } if (u.up || u.lk || u.cl) return 0;
  ziel(V, u, Q); const x = Q[0], z = Q[1]; if (hyp(x - u.x, z - u.z) > A.gerade || (u.path && (w.t + u.id) % 2) || !gerade(w, u, x, z)) return 0;
  const r = schritt(w, u, d, x, z, V.ank.yaw, min(d.spd, o.spd || 99)); if (r) { u.path = null; o.ank = 2; } else o.ank = 1; return r;
}
// Angekommen, im Glied: stehen bleiben, in die Front schauen. false = zu weit weg, dann führt antreten() ihn hin
export function steht(w, V, u, d, x, z) {
  const q = hyp(x - u.x, z - u.z), yaw = V.ank.yaw; if (q > 1.5) return false; u.path = null;
  if (inSchicht(w, u) ? u.run > 0 ? q > LAUF.heran : q > LAUF.los && w.t - u.lf.p > LAUF.warte : q > A.ruhe || (u.run > 0 && q > 0.05)) return schritt(w, u, d, x, z, yaw, T.RUHE.gang) > 0;
  const ging = u.run > 0; u.run = 0; wende(u, yaw); if (ging || w.t - u.at > 9) setAnim(w, u, V.nah < T.DREHEN ? 'guard' : 'idle'); return true;
}
// Wer auf seinem festen Platz steht, wird von Vorbeigehenden nicht verschoben
export function fest(w, u) { if (u.o || u.path || !u.vb || u.up) return false; const V = verband(w, u.vb); if (!V?.ank) return false; if (u.qx || u.qz) u.qx = u.qz = 0; return true; }
