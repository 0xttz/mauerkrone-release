// Marsch im Glied (Phase „marsch“, Befehl „halten“ mit Ziel) für Fähnlein, die der Spieler selbst führt. Zahlen: js/data/glied.js.
// Früher zog der Anker von Wegpunkt zu Wegpunkt, das ganze Fähnlein drehte sich starr um ihn, und je Sekunde wurde die Front neu vermessen und jeder neu eingeteilt. Die Leute liefen quer durch die eigenen Reihen.
// Jetzt steht mit dem ersten Takt eine glatte Spur fest. Jeder hat Rotte und Glied, solange der Marsch dauert, und geht sie ab: sein Glied so weit hinter der Spitze, seine Rotte so weit neben der Mitte. An der Ecke geht innen der kürzere, außen der längere Weg.
// Wird es eng, rücken die Rotten zusammen, reicht das nicht, doppeln sie ein. Kurz vor dem Ziel bekommt jeder seinen endgültigen Platz (js/sim/ankunft.js) und geht geradewegs darauf.
// V.zug = { zx, zz, yaw     Ziel, für das die Spur gilt
//   P: [[x, z, links, rechts, Krümmung, Breite] …]   Spur alle GLIED.schritt Kacheln, L ihre Länge
//   s, v, t                 Spitze auf der Spur, ihr Tempo, letzter Takt
//   B, W, M: { id: [Rotte, Glied in der Grundstellung B breit, Ort auf der Spur, weitester Ort, seit wann, am Ende dazu der kleinste Abstand zu seinem Platz, seit wann] }, ende: Takt, seit dem sie in die Front treten, sonst 0 }
// Rein rechnerisch, kein Zufall, alles speicherbar.
import { GLIED as G } from '../data/glied.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { dabei as inSchicht, wunsch } from './lauf.js';
import { leute, phase, pfad, halt, bremse, imWeg, feldschlacht } from './verband.js';
import { belege, vergeben, ziel, schritt, zuordnen } from './ankunft.js';
import * as MO from './moral.js';

const { sin, cos, abs, min, max, floor, ceil, round, atan2 } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wink = d => atan2(sin(d), cos(d)), D = G.schritt;
const eigen = (w, V) => { const H = w.flags.heer; return !!w.pl[V.pl] && !w.pl[V.pl].ai && w.flags.lauf?.von !== V.pl && !(H && H.von === V.pl && H.st !== 'frei' && V.ids.some(id => !H.frei.includes(id))) && !feldschlacht(w); };
const gilt = (w, V) => V.ph === 'marsch' && V.bef === 'halten' && !!V.ziel && !V.disengage && !V.reserveTurn && !V.oben && !V.hin && !V.eil && !V.wart;
const frei = (w, x, z, pl) => w.inside(x, z, 1) && w.nav.pass(w.idx(x, z), pl);

// Kommt einer geradeaus hin? Gezählt wird, wo er wirklich geht, auch über Felder und Höfe, die nav.clear() als bebaut ablehnt
function sicht(w, ax, az, bx, bz, pl) { const l = hyp(bx - ax, bz - az), n = ceil(l * 4), qx = -(bz - az) / (l || 1) * G.rand, qz = (bx - ax) / (l || 1) * G.rand; for (let k = 1; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; if (!frei(w, x, z, pl) || (k > 1 && k < n && (!frei(w, x + qx, z + qz, pl) || !frei(w, x - qx, z - qz, pl)))) return false; } return true; }

const dabei = u => !u.o && !u.up && !u.lk && !u.cl && !u.crew; // wer einzeln unterwegs ist oder noch auf der Mauer steht, behält seinen Platz, aber niemand wartet auf ihn

// ---------- Die Spur ----------
// Platz links und rechts von (x, z) quer zur Richtung, höchstens weit
function raum(w, pl, x, z, nx, nz, weit) { const s = d => { let k = 0.1; while (k <= weit && frei(w, x + nx * d * k, z + nz * d * k, pl)) k += 0.1; return k - 0.1; }; return [s(-1), s(1)]; }
const richtung = (P, i) => { const a = P[max(0, i - 1)], b = P[min(P.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
function teile(P) { // gleichmäßig alle D Kacheln ein Punkt
  let L = 0; for (let i = 1; i < P.length; i++) L += hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const n = max(1, round(L / D)), d = L / n, R = [[...P[0]]]; let k = 1, rest = 0;
  for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], l = hyp(bx - ax, bz - az); while (k < n && k * d <= rest + l + 1e-9) { const f = l ? (k * d - rest) / l : 0; R.push([ax + (bx - ax) * f, az + (bz - az) * f]); k++; } rest += l; }
  R.push([...P[P.length - 1]]); return R;
}
// Gefundener Weg → glatte Spur, in Engstellen in der Mitte. undefined = später, null = keine
function spur(w, V, x, z, W) {
  const N = w.N, nav = w.nav, a = nav.nearest(x, z, V.pl, w.idx(V.zx, V.zz), 6), b = w.idx(V.zx, V.zz); if (a < 0) return null;
  const p = a === b ? [] : nav.find(a, b, V.pl); if (!p) return p; if (p.some(n => n >= nav.S)) return null; if (a !== w.idx(x, z)) { x = a % N + 0.5; z = floor(a / N) + 0.5; }
  let P = teile([[x, z], ...p.slice(0, -1).map(n => [n % N + 0.5, floor(n / N) + 0.5]), [V.zx, V.zz]]); const boden = P.map(q => nav.cost[w.idx(q[0], q[1])] + G.teurer), halb = ((W - 1) * V.ab) / 2 + 0.5; let R = [];
  for (let k = 0; k < G.glatt; k++) {
    if (k % 5 === 0) R = P.map((q, i) => { const [tx, tz] = richtung(P, i); return [...raum(w, V.pl, q[0], q[1], -tz, tx, halb), -tz, tx]; });
    for (let i = 1; i < P.length - 1; i++) { const q = P[i], u = P[i - 1], v = P[i + 1], [l, r, nx, nz] = R[i], m = l + r < 2 * halb ? (r - l) / 2 : l < halb ? halb - l : r < halb ? r - halb : 0, s = clamp(m, -1, 1) * G.mitte, X = q[0] + ((u[0] + v[0]) / 2 - q[0]) * 0.6 + nx * s, Z = q[1] + ((u[1] + v[1]) / 2 - q[1]) * 0.6 + nz * s, c = G.rand + 0.05;
      if (frei(w, X, Z, V.pl) && nav.cost[w.idx(X, Z)] <= boden[i] && frei(w, X + c, Z, V.pl) && frei(w, X - c, Z, V.pl) && frei(w, X, Z + c, V.pl) && frei(w, X, Z - c, V.pl)) { q[0] = X; q[1] = Z; } }
  }
  P = teile(P); const n = P.length;
  P.forEach((q, i) => { const [tx, tz] = richtung(P, i), [l, r] = raum(w, V.pl, q[0], q[1], -tz, tx, halb), e = richtung(P, max(0, i - 2)), f = richtung(P, min(n - 1, i + 2)), k = wink(atan2(f[0], f[1]) - atan2(e[0], e[1])) / ((min(n - 1, i + 2) - max(0, i - 2)) * D || 1); q[2] = max(0, l - G.rand); q[3] = max(0, r - G.rand); q[4] = k; });
  // Positive Krümmung dreht yaw nach links: innen liegt dann bei negativem Versatz (siehe platz() in verband.js). Dort höchstens bis kurz vor den Mittelpunkt des Bogens
  for (const q of P) { const m = 0.75 / max(1e-6, abs(q[4])); if (q[4] > 0) q[2] = min(q[2], m); else q[3] = min(q[3], m); }
  for (const j of [2, 3]) { for (let i = 1; i < n; i++) P[i][j] = min(P[i][j], P[i - 1][j] + D * G.trichter); for (let i = n - 2; i >= 0; i--) P[i][j] = min(P[i][j], P[i + 1][j] + D * G.trichter); }
  return P;
}
// Breite je Punkt: so viele Rotten passen. Ein weites Stück zählt nur, wenn es lang genug ist (G.lang), sonst bleibt die Front schmal
function breiten(P, W0) {
  const n = P.length, k = min(n, round(G.lang / D)), F = P.map(q => clamp(floor((q[2] + q[3]) / G.eng + 1.05), 1, W0)), E = []; for (let i = 0; i + k <= n; i++) { let m = W0; for (let j = i; j < i + k; j++) m = min(m, F[j]); E.push(m); }
  P.forEach((q, i) => { let m = 1; for (let j = max(0, i - k + 1); j <= min(i, E.length - 1); j++) m = max(m, E[j]); q[5] = m; });
}
const stufe = (B, W) => { let k = 1; while (ceil(B / k) > W) k++; return ceil(B / k); }; // B Rotten, in k Schüben hintereinander

// ---------- Orte auf der Spur ----------
const ort = [0, 0], punkt = (Z, s) => { const P = Z.P, n = P.length - 1, i = clamp(floor(s / Z.d), 0, n - 1); return [i, s / Z.d - i]; };
function auf(Z, s, lat, aus) { // Weltort: s auf der Spur (davor und dahinter gerade weiter), lat nach rechts der Rotten
  const [i, f] = punkt(Z, s), A = Z.P[i], B = Z.P[i + 1], [ax, az] = richtung(Z.P, i), [bx, bz] = richtung(Z.P, i + 1), g = clamp(f, 0, 1); let tx = ax + (bx - ax) * g, tz = az + (bz - az) * g; const l = hyp(tx, tz) || 1; tx /= l; tz /= l;
  aus[0] = A[0] + (B[0] - A[0]) * f - tz * lat; aus[1] = A[1] + (B[1] - A[1]) * f + tx * lat; return atan2(tx, tz);
}
const wert = (Z, s, j) => { const [i, f] = punkt(Z, s), g = clamp(f, 0, 1); return Z.P[i][j] + (Z.P[i + 1][j] - Z.P[i][j]) * g; };
// Versatz der Rotte c von W an der Stelle s: In der Engstelle rücken alle zusammen
function seitlich(V, Z, c, W, s) { const h = (W - 1) * V.ab / 2, o = (c - (W - 1) / 2) * V.ab, a = wert(Z, s, 2), b = wert(Z, s, 3); if (a >= h && b >= h) return o; if (a + b >= 2 * h) return o + (a < h ? h - a : b - h); return (b - a) / 2 + (h ? o * (a + b) / (2 * h) : 0); }
function projiziere(Z, x, z, von, bis) { // nächster Punkt der Spur zwischen von und bis → [s, Versatz]
  let bs = Infinity, S = von, L = 0; const n = Z.P.length - 1; for (let i = clamp(floor(von / Z.d), 0, n - 1); i <= clamp(floor(bis / Z.d), 0, n - 1); i++) { const A = Z.P[i], B = Z.P[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], q = dx * dx + dz * dz || 1; let f = ((x - A[0]) * dx + (z - A[1]) * dz) / q; if (i > 0) f = max(0, f); if (i < n - 1) f = min(1, f); const ex = x - A[0] - dx * f, ez = z - A[1] - dz * f, d = ex * ex + ez * ez; if (d < bs) { bs = d; S = (i + f) * Z.d; L = (ex * -dz + ez * dx) / Math.sqrt(q); } } return [S, L];
}
// Rotte und Glied bei der jetzigen Breite: Aus einem Glied werden k hintereinander, die linken Rotten zuerst. Zurück geht es genauso. Danach schließt jede Rotte auf
function gliedern(w, V, Z) {
  const W = Z.W, k = ceil(Z.B / W), R = Array.from({ length: W }, () => []); for (const id of V.ids) { const m = Z.M[id]; if (m) R[m[0] % W].push([m[1] * k + floor(m[0] / W), id]); }
  for (const r of R) r.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (;;) { let hi = 0, lo = 0; for (let c = 1; c < W; c++) { if (R[c].length > R[hi].length) hi = c; if (R[c].length < R[lo].length) lo = c; } if (R[hi].length < R[lo].length + 2) break; R[lo].push(R[hi].pop()); }
  R.forEach((r, c) => r.forEach(([, id], g) => { const u = w.unit(id); if (u) u.vs = g * W + c; })); V.We = W;
}

// ---------- Antritt ----------
function antritt(w, V) {
  const L = leute(w, V), n = L.length, A = L.filter(dabei); if (n < T.REST || A.length * 2 < n) return null; let x = 0, z = 0; for (const u of A) { x += u.x / A.length; z += u.z / A.length; }
  const W0 = max(1, min(V.W, n)), Z = { zx: V.zx, zz: V.zz, yaw: V.zyaw, P: null, d: D, L: 0, s: 0, v: 0, t: w.t, B: W0, W: W0, M: {}, ende: 0 }; Z.kurz = hyp(V.zx - x, V.zz - z) <= G.nah ? 1 : 0;
  const P = spur(w, V, x, z, W0); if (!P) return P; if (P.length < 2) return null; Z.P = P; for (let i = 1; i < P.length; i++) Z.L += hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); Z.d = Z.L / (P.length - 1); if (Z.L < 0.3) return null; if (Z.L > G.nah * 1.5) Z.kurz = 0;
  breiten(P, W0); const W = Z.W = P[0][5], k = ceil(W0 / W); Z.B = W * k;
  // Einteilen, wie sie stehen: Wer vorn steht, geht vorn, wer links steht, links
  const Q = L.map(u => projiziere(Z, u.x, u.z, 0, min(Z.L, 6))), S = []; for (let i = 0; i < n; i++) S.push([i % W, floor(i / W)]); const rest = n % W; if (rest) for (let i = n - rest; i < n; i++) S[i][0] += (W - rest) >> 1;
  Z.s = Q.reduce((a, q) => a + q[0], 0) / n + S.reduce((a, q) => a + q[1], 0) * V.gl / n;
  zuordnen(L.map((u, i) => S.map(([c, g]) => (Q[i][0] - Z.s + g * V.gl) ** 2 + (Q[i][1] - (c - (W - 1) / 2) * V.ab) ** 2))).forEach((j, i) => { const [c, g] = S[j]; Z.M[L[i].id] = [(g % k) * W + c, floor(g / k), Q[i][0], Q[i][0], w.t, -1, 0, 0]; });
  V.ids = L.map(u => u.id); V.zug = Z; V.weg = null; V.ql = 0; if (V.ank) V.ank = undefined; gliedern(w, V, Z); return Z;
}
// Am Ende des Marschs hat jeder seinen endgültigen Platz in V.ank (js/sim/ankunft.js). Kontakt oder ein neuer Befehl löschen V.ank mitten im Takt: Dann ist der Marsch abgebrochen, und es gelten wieder die Regeln des Verbands. Ohne diese Abfrage stürzte das Spiel ab (tests/durchspielen.mjs, „halten“)
const ohnePlatz = V => !!V.zug?.ende && !V.ank;
function fort(w, V) { // Der Marsch ist zu Ende oder abgebrochen
  const Z = V.zug; V.zug = undefined; if (V.ph === 'steht' && !V.ziel && V.bef === 'halten') { // „Halt“ unterwegs: Sie treten an, wo sie sind, statt nach vorn aufzuschließen
    if (V.ank) V.ank = undefined; const L = leute(w, V), n = L.length; if (!n) return; let x = 0, z = 0; for (const u of L) { x += u.x / n; z += u.z / n; } const t = (ceil(n / max(1, min(V.W, n))) - 1) * V.gl / 2; x += sin(V.yaw) * t; z += cos(V.yaw) * t; if (frei(w, x, z, V.pl)) { V.x = V.zx = x; V.z = V.zz = z; V.ort = [x, z]; }
  } else if (V.ank && Z.ende) V.ank = undefined;
}

// ---------- Takt ----------
// Vor dem Ordnen der Glieder. true = auf dem Marsch wird niemand umgestellt
export function haelt(w, V, n) {
  const Z = V.zug; if (!Z) return false;
  if (!G.an || !gilt(w, V) || V.neu === 2 || n < T.REST || Z.zx !== V.zx || Z.zz !== V.zz || Z.yaw !== V.zyaw || ohnePlatz(V)) { fort(w, V); return false; }
  if (n !== V.ids.length || V.neu) { const L = leute(w, V); if (L.some(u => !Z.M[u.id])) { fort(w, V); return false; } V.ids = L.map(u => u.id); for (const k of ['fu', 'ba']) if (V[k] && !V.ids.includes(V[k])) V[k] = L[0].id; if (!Z.ende) gliedern(w, V, Z); }
  return true;
}
// Marschiert ein eigenes Fähnlein dicht voraus, bleibt es im Schritt dahinter, statt stehen zu bleiben
export const folgt = (w, V) => !!G.an && gilt(w, V) && eigen(w, V);
// Statt ziehen(): Die Spitze geht die Spur entlang. false = es gelten die alten Regeln
export function zieht(w, V, sp) {
  if (!G.an || !gilt(w, V) || !eigen(w, V)) return false; let Z = V.zug; if (ohnePlatz(V)) { fort(w, V); Z = null; }
  if (Z) for (let i = max(0, floor(Z.s / Z.d)); i < Z.P.length; i++) if (!frei(w, Z.P[i][0], Z.P[i][1], V.pl)) { fort(w, V); Z = null; break; } // ein Tor ging zu, ein Haus steht im Weg: neue Spur
  if (!Z) { if (V.zugT > w.t) return false; Z = antritt(w, V); if (Z === undefined) return true; if (!Z) { V.zugT = w.t + G.wieder; return false; } if (V.zugT) V.zugT = undefined; }
  const L = leute(w, V), tief = floor(max(...L.map(u => u.vs)) / Z.W) * V.gl, lag = []; for (const u of L) if (dabei(u)) { const m = Z.M[u.id], s = projiziere(Z, u.x, u.z, max(0, m[2] - 1), m[2] + 1.5); m[2] = s[0]; if (s[0] > m[3] + 0.3 || Z.v < 0.2) { m[3] = s[0]; m[4] = w.t; } const l = Z.s - floor(u.vs / Z.W) * V.gl - m[2]; if (l < G.verloren) lag.push(l); }
  if (!Z.ende) {
    // Breite: vor der Engstelle eindoppeln, dahinter erst, wenn der Letzte hindurch ist
    let W = Z.B; for (let s = max(0, Z.s - tief); s <= Z.s + G.vor; s += Z.d) W = min(W, wert(Z, min(s, Z.L), 5)); W = stufe(Z.B, max(1, floor(W))); if (W !== Z.W) { Z.W = W; gliedern(w, V, Z); }
    lag.sort((a, b) => b - a); let soll = sp * 10 * (V.st === 2 ? G.folgt : 1) * clamp(1 - ((lag[min(1, lag.length - 1)] ?? 0) - G.warten) / 4, G.wenig, 1); const h = (Z.W - 1) * V.ab / 2; let k = 0; for (let s = max(0, Z.s - tief); s <= Z.s + 1; s += Z.d) k = max(k, abs(wert(Z, s, 4))); soll = min(soll, sp * 10 * G.mehr / T.MARSCH / (1 + h * k)); // Der Äußere im Bogen kommt mit
    if (!Z.v) Z.v = soll; Z.v += clamp(soll - Z.v, -G.anziehen, G.anziehen); Z.s = min(Z.L, Z.s + Z.v / 10);
    const front = (min(V.W, L.length) - Z.W) * V.ab / 2; if (Z.s >= Z.L - 1e-6 || (!V.q.length && !Z.voll && (Z.kurz || Z.L - Z.s <= G.schluss + max(0, front) * 0.6))) schluss(w, V, Z, L);
  } else Z.s = min(Z.L + tief, Z.s + Z.v / 10);
  Z.t = w.t; if (V.zug) { V.yaw = auf(Z, min(Z.s, Z.L), 0, ort); V.x = ort[0]; V.z = ort[1]; }
  if (Z.ende && V.zug) { const P = [0, 0]; let da = 0; for (const u of L) if (!dabei(u)) da++; else { const m = Z.M[u.id]; ziel(V, u, P); const q = hyp(P[0] - u.x, P[1] - u.z); if (m[5] < 0 || !(q > m[5] - 0.3)) { m[5] = q; m[6] = w.t; } if (q < 0.12 || w.t - m[6] > G.haengt) da++; /* wer hinter Stehenden festhängt, hält das Fähnlein nicht länger im Marsch: im Stand findet er seinen Platz (antreten) */ } if (da === L.length || w.t - Z.ende > G.geduld + 10 * tief / max(0.5, Z.v)) stehen(w, V); }
  return true;
}
// Jeder bekommt seinen endgültigen Platz. Ist dort nicht für alle Raum (voll), gehen sie in Marschordnung bis ans Ziel und rücken dann zurecht
function schluss(w, V, Z, L) { if (V.q.length || !belege(w, V, V.zx, V.zz, V.zyaw, L, vergeben(w, V.pl, new Set([V.id])), 1)) { if (Z.s >= Z.L - 1e-6) stehen(w, V); else Z.voll = 1; } else Z.ende = w.t; }
function stehen(w, V) { V.zug = undefined; V.x = V.zx; V.z = V.zz; V.yaw = V.zyaw; V.ziel = 0; phase(w, V, 'steht', 1); }
// Der Platz eines Mannes in diesem Augenblick, für Zusammenhalt, Schützen und Nahkampf
export function platzAuf(V, u, aus) { const Z = V.zug; if (!Z || ohnePlatz(V)) return false; if (Z.ende) { ziel(V, u, aus); return true; } const s = Z.s - floor(u.vs / Z.W) * V.gl; auf(Z, s, seitlich(V, Z, u.vs % Z.W, Z.W, s), aus); return true; }
// Statt antreten(): ein Schritt auf der Spur. false = nicht auf dem Marsch
export function geht(w, V, u, d) {
  const Z = V.zug, m = Z?.M[u.id]; if (!m || ohnePlatz(V)) return false; const atem = MO.atem(V), Q = [0, 0], zug = w.t - Z.t > 1 ? 0 : Z.v;
  if (Z.ende) { ziel(V, u, Q); const q = hyp(Q[0] - u.x, Q[1] - u.z); if (q < G.gerade && sicht(w, u.x, u.z, Q[0], Q[1], u.pl) && schritt(w, u, d, Q[0], Q[1], V.zyaw, d.spd * atem)) { u.path = null; return true; } }
  const g = floor(u.vs / Z.W), c = u.vs % Z.W, s = m[2], lat = Z.ende ? 0 : seitlich(V, Z, c, Z.W, s + G.blick), e = Z.ende ? 1 : Z.s - g * V.gl - s, i = w.idx(u.x, u.z);
  if (Z.ende && s > Z.L - 0.3) { ziel(V, u, Q); pfad(w, V, u, d, Q[0], Q[1], d.spd * atem); return true; }
  auf(Z, min(s + G.blick, Z.L + 0.5), lat, Q);
  let dx, dz, l; const zu = () => !sicht(w, u.x, u.z, Q[0], Q[1], u.pl);
  if (w.t - m[4] > G.haengt && e > 0.5) { auf(Z, clamp(m[3] + 3, 0, Z.L), 0, Q); pfad(w, V, u, d, Q[0], Q[1], d.spd * atem * G.mehr); return true; } // kommt er nicht voran, geht er seinen eigenen Weg um das Hindernis
  if (u.path ? (w.t + u.id) % 6 || zu() : zu() && [G.blick, 0.6].every(v => { auf(Z, clamp(s + v, 0, Z.L), 0, Q); return zu(); })) { auf(Z, clamp(s + 2 * G.blick, 0, Z.L), 0, Q); pfad(w, V, u, d, Q[0], Q[1], d.spd * atem * G.mehr); return true; }
  dx = Q[0] - u.x; dz = Q[1] - u.z; l = hyp(dx, dz) || 1; const v = clamp(zug * (1 + wert(Z, s, 4) * lat) + e * G.holt, zug * G.sacht, d.spd * atem * G.mehr) * bremse(w, u.x, u.z), mv = v / 10; if (mv < 0.02) { halt(w, V, u, d); return true; }
  let nx = u.x + dx / l * mv, nz = u.z + dz / l * mv; if (!frei(w, nx, nz, u.pl)) { auf(Z, min(s + 0.8, Z.L), 0, Q); const a = Q[0] - u.x, b = Q[1] - u.z, k = hyp(a, b) || 1; nx = u.x + a / k * mv; nz = u.z + b / k * mv; if (!frei(w, nx, nz, u.pl)) { pfad(w, V, u, d, Q[0], Q[1], d.spd * atem); return true; } }
  if (inSchicht(w, u)) { wunsch(w, u, Q[0], Q[1], mv); u.path = null; u.vt = w.t; gang(w, m, u, d, v); return true; }
  if (imWeg(w, u, d, nx, nz) === 2) { halt(w, V, u, d); return true; } const j = w.idx(nx, nz); if (j !== i && w.trail[j] < 200) w.trail[j]++; const blick = atan2(nx - u.x, nz - u.z);
  u.path = null; u.x = nx; u.z = nz; u.y = w.hAt(nx, nz); u.vt = w.t; u.run = (u.run || 0) + mv; u.yaw = wink(u.yaw + clamp(wink(blick - u.yaw), -G.wende, G.wende)); gang(w, m, u, d, v); return true;
}
function gang(w, m, u, d, v) { if (d.mount) return setAnim(w, u, 'ride'); const lauf = !!m[7], soll = v > (lauf ? T.RUHE.gehen : T.RUHE.laufen) ? 'run' : 'walk'; if (u.run > 0 && w.t - u.at < G.dauer) return; m[7] = soll === 'run' ? 1 : 0; setAnim(w, u, soll); }
