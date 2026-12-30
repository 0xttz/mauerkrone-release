// Rangabzeichen der gebackenen Figuren (assets/figuren). Kragen, Helmwulst, Kopf und Arm werden aus dem Netz der Figur gelesen, deshalb sitzen sie bei jeder Tracht und folgen jeder Bewegung.
//   Erprobt   heller Leinenstreifen mit dunklen Kanten am linken Oberarm, aussen geknotet
//   Veteran   dazu eine Eisenspange auf dem Kragen und eine Schwungfeder mit dunkler Spitze an Helm, Hut oder Gugel
//   Meister   Goldborte am Saum des Kragens, goldene Spange, der Helmwulst mit Gold umwunden (ohne Wulst ein Goldreif) und eine Straussenfeder
// rangNetz(netz, 1..3) → Netz im Eckenformat von mesh.js, Stoffe und uv wie nach ausStoff() (zuordnen.js). Die alten Figuren tragen weiter figures/abzeichen.js.
import { LAGE as L, KACHEL } from './stoffstapel.js';
import { B } from './gelenke.js';
import { lin, TAU } from './mesh.js';

const { sin, cos, min, max, hypot, abs, floor, round, sqrt, atan2 } = Math, D = Math.PI / 180;
const farbe = hex => lin(hex).map(v => round(sqrt(v) * 255)), LEIN = farbe('#efe7d6'), KANTE = farbe('#4a3226'), DUNKEL = farbe('#3a2c24'), KIEL = farbe('#c9bda6'), WEISS = farbe('#fbf7ee'), GRAU = farbe('#d6cfc2'), EISEN = farbe('#7d838d'), GOLD = farbe('#e2ab36'), FADEN = farbe('#cf9424'), SCHATTEN = farbe('#8a5f1c');
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mal = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], eins = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const misch = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---------- Figur lesen ----------
// P Orte, N Normalen, H Haut [Knochen, zweiter Knochen, Anteil], T alle Dreiecke, teile = zusammenhaengende Stuecke in Herrschaftsfarbe
function lesen({ f, u, idx }) {
  const n = f.length / 8, von = new Map(), g = new Int32Array(n), P = [], N = [], H = [], T = [], F = [];
  for (let i = 0; i < n; i++) { const k = i * 8, s = `${round(f[k] * 4e3)},${round(f[k + 1] * 4e3)},${round(f[k + 2] * 4e3)}`; let z = von.get(s); if (z === undefined) { von.set(s, z = P.length); P.push([f[k], f[k + 1], f[k + 2]]); N.push([0, 0, 0]); H.push([u[i * 12 + 4], u[i * 12 + 5], u[i * 12 + 6]]); } g[i] = z; for (let d = 0; d < 3; d++) N[z][d] += f[k + 3 + d]; }
  const up = P.map((_, i) => i), wurzel = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < idx.length; t += 3) { const q = [g[idx[t]], g[idx[t + 1]], g[idx[t + 2]]]; T.push(q); if (u[idx[t] * 12 + 9] > 127 && u[idx[t + 1] * 12 + 9] > 127 && u[idx[t + 2] * 12 + 9] > 127) { F.push(q); up[wurzel(q[1])] = wurzel(q[0]); up[wurzel(q[2])] = wurzel(q[0]); } }
  const M = new Map(); for (const q of F) { const w = wurzel(q[0]); (M.get(w) || M.set(w, []).get(w)).push(q); }
  const teile = [...M.values()].map(Q => { const E = [...new Set(Q.flat())], lo = [9, 9, 9], hi = [-9, -9, -9], z = {}; for (const i of E) { z[H[i][0]] = (z[H[i][0]] || 0) + 1; for (let d = 0; d < 3; d++) { lo[d] = min(lo[d], P[i][d]); hi[d] = max(hi[d], P[i][d]); } } return { T: Q, E, lo, hi, knochen: +Object.entries(z).sort((a, b) => b[1] - a[1])[0][0] }; });
  return { P, N: N.map(eins), H, T, teile };
}
// Umriss von oben: groesster Abstand je Winkel, wo die Ebene y die gewaehlten Dreiecke schneidet
function umriss(F, y, wahl, n, mitte) {
  const S = []; for (const q of F.T) { if (!q.every(wahl)) continue; const s = []; for (let e = 0; e < 3; e++) { const a = F.P[q[e]], b = F.P[q[(e + 1) % 3]]; if (a[1] < y !== b[1] < y) { const t = (y - a[1]) / (b[1] - a[1]); s.push([a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t]); } } if (s.length === 2) S.push(s); }
  if (!S.length) return null; const x = S.flat(), c = mitte || [(min(...x.map(p => p[0])) + max(...x.map(p => p[0]))) / 2, (min(...x.map(p => p[1])) + max(...x.map(p => p[1]))) / 2];
  const r = Array.from({ length: n }, (_, j) => { const u = cos(j / n * TAU), v = sin(j / n * TAU); let w = 0; for (const [a, b] of S) { const ax = a[0] - c[0], az = a[1] - c[1], dx = b[0] - a[0], dz = b[1] - a[1], q = u * dz - v * dx; if (abs(q) < 1e-9) continue; const k = (ax * dz - az * dx) / q, t = (ax * v - az * u) / q; if (t >= 0 && t <= 1 && k > w) w = k; } return w; });
  for (let i = 0; i < n; i++) r[i] ||= max(r[(i + 1) % n], r[(i + n - 1) % n]); return { c, r: r.map((v, i) => max(v, (r[(i + 1) % n] + r[(i + n - 1) % n]) / 2)) };
}
const naechste = (F, p, wahl) => { let b = -1, w = 9; for (let i = 0; i < F.P.length; i++) if (wahl(i)) { const q = F.P[i], d = hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < w) { w = d; b = i; } } return b; };

// ---------- Kragen ----------
// Schulterkragen: breites Stueck in Herrschaftsfarbe, das ganz um den Hals laeuft. Spalten = Wege vom Saum am Tuch hinauf
function kragen(F) {
  const K = F.teile.filter(t => (t.knochen === B.BRU || t.knochen === B.TOR || t.knochen === B.NEK) && t.hi[0] - t.lo[0] > 0.24 && t.lo[2] < -0.05 && t.hi[2] > 0.05 && t.hi[1] - t.lo[1] < 0.24).sort((a, b) => b.T.length - a.T.length)[0]; if (!K) return null;
  const kante = new Map(), nah = new Map(), rand = new Map(), an = (M, a, b) => (M.get(a) || M.set(a, new Set()).get(a)).add(b);
  for (const q of K.T) for (let e = 0; e < 3; e++) { const a = q[e], b = q[(e + 1) % 3], s = a < b ? a + ',' + b : b + ',' + a; kante.set(s, (kante.get(s) || 0) + 1); an(nah, a, b); an(nah, b, a); }
  for (const [s, z] of kante) if (z === 1) { const [a, b] = s.split(',').map(Number); an(rand, a, b); an(rand, b, a); }
  const da = new Set(), R = []; for (const s of rand.keys()) { if (da.has(s)) continue; const Q = []; for (let c = s; c !== undefined; c = [...rand.get(c)].find(x => !da.has(x))) { da.add(c); Q.push(c); } R.push(Q); }
  const hoch = Q => Q.reduce((s, i) => s + F.P[i][1], 0) / Q.length, saum = R.filter(Q => Q.length > 11).sort((a, b) => hoch(a) - hoch(b))[0]; if (!saum) return null;
  const dreh = saum.reduce((s, i, j) => { const a = F.P[i], b = F.P[saum[(j + 1) % saum.length]]; return s + a[0] * b[2] - a[2] * b[0]; }, 0); if (dreh < 0) saum.reverse(); // von links (+x) nach vorn (+z)
  const n = saum.length, am = new Set(saum); return saum.map((v, j) => {
    const quer = eins(minus(F.P[saum[(j + 1) % n]], F.P[saum[(j + n - 1) % n]])), W = [v]; let r = null;
    for (let k = 0; k < 4; k++) { const a = W.at(-1); let b = -1, best = -9; for (const i of nah.get(a)) { if (am.has(i) || W.includes(i)) continue; const d = eins(minus(F.P[i], F.P[a])), s = r ? mal(d, r) : -abs(mal(d, quer)); if (s > best) { best = s; b = i; } } if (b < 0) break; r = eins(minus(F.P[b], F.P[a])); W.push(b); }
    return W;
  });
}
// Stelle auf einem Weg, s Einheiten vom Saum: Ort, Normale, Haut, Richtung nach oben
function auf(F, W, s) {
  let i = 0; for (;; i++) { const l = hypot(...minus(F.P[W[i + 1]], F.P[W[i]])); if (s <= l || i === W.length - 2) { const a = W[i], b = W[i + 1], t = min(1, s / l), h = F.H[a], k = F.H[b]; return { p: misch(F.P[a], F.P[b], t), n: eins(misch(F.N[a], F.N[b], t)), k: h[0] === k[0] && h[1] === k[1] ? [h[0], h[1], h[2] + (k[2] - h[2]) * t] : t < 0.5 ? h : k, r: eins(minus(F.P[b], F.P[a])) }; } s -= l; }
}

// ---------- Netz schreiben ----------
class Bau {
  f = []; u = []; idx = [];
  // Gitter aus Zeilen von Punkten { p, k Haut, c Farbe, ao, wind }. rund = letzte Spalte schliesst an die erste an, mitte = davon weg zeigt die Vorderseite, zwei = Rueckseite mitbauen
  gitter(Z, lage, { rund, mitte, zwei } = {}) {
    const n = Z.length, m = Z[0].length, at = (i, j) => Z[i][rund ? (j + m) % m : min(m - 1, max(0, j))].p, S = rund ? m + 1 : m, N = []; let sinn = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < S; j++) { const q = eins(kreuz(minus(at(min(n - 1, i + 1), j), at(max(0, i - 1), j)), minus(at(i, j + 1), at(i, j - 1)))); N.push(q); if (mitte) sinn += mal(q, minus(at(i, j), mitte)); }
    const kehr = mitte && sinn < 0 ? -1 : 1, z = KACHEL[lage];
    for (const s of zwei ? [1, -1] : [1]) {
      const v = kehr * s, o = this.f.length / 8, weg = new Array(S).fill(0); for (let i = 0; i < n; i++) { let lang = 0; for (let j = 0; j < S; j++) { const q = Z[i][j % m], p = q.p, w = N[i * S + j]; if (i) weg[j] += hypot(...minus(p, at(i - 1, j))); if (j) lang += hypot(...minus(p, at(i, j - 1))); this.f.push(...p, w[0] * v, w[1] * v, w[2] * v, lang * z, weg[j] * z); this.u.push(...q.c, q.ao ?? 255, ...q.k, 0, lage, 0, q.wind || 0, 0); } }
      for (let i = 0; i < n - 1; i++) for (let j = 0; j < S - 1; j++) { const a = o + i * S + j, b = a + 1, c = a + S, d = c + 1; for (const [x, y, w] of [[a, c, b], [b, c, d]]) { const X = this.ort(x), Y = this.ort(y), W = this.ort(w); if (hypot(...kreuz(minus(Y, X), minus(W, X))) < 1e-9) continue; if (v > 0) this.idx.push(x, y, w); else this.idx.push(x, w, y); } }
    }
    return this;
  }
  ort(i) { return this.f.slice(i * 8, i * 8 + 3); }
  netz() { return { f: new Float32Array(this.f), u: new Uint8Array(this.u.map(v => max(0, min(255, round(v))))), idx: new Uint16Array(this.idx) }; }
}
// Scheibe mit Buckel, zeigt entlang n
function spange(b, p, n, r, k, c) {
  const x = eins(kreuz(n, abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), y = kreuz(n, x), Z = [[1, -0.003], [0.96, 0.005], [0.58, 0.0045], [0.42, 0.0095], [0, 0.012]].map(([q, h], i) => Array.from({ length: 10 }, (_, j) => { const a = j / 10 * TAU; return { p: plus(plus(plus(p, x, cos(a) * r * q), y, sin(a) * r * q), n, h), k, c: i === 2 ? c.map(v => v * 0.72) : c }; }));
  b.gitter(Z, L.STAHL, { rund: true, mitte: plus(p, n, -0.02) });
}
// Feder: Kiel ab p in Richtung auf, neigt sich um fall Grad nach hinten ueber. quer = Breitseite. form(t) = halbe Breite, ton(t, rand) = Farbe
function feder(b, p, auf_, hinten, { lang, fall, form, ton, n = 9, wind = 24, woelb = 0.35, k }) {
  const quer = eins(kreuz(auf_, hinten)), Z = []; let q = p; for (let i = 0; i <= n; i++) {
    const t = i / n, a = fall * D * t ** 1.4, r = eins(plus(auf_.map(v => v * cos(a)), hinten, sin(a))), bauch = kreuz(r, quer), w = form(t) * (i % 2 ? 0.86 : 1); if (i) q = plus(q, r, lang / n);
    Z.push([-1, -0.5, 0, 0.5, 1].map(e => ({ p: plus(plus(plus(q, quer, e * w), r, abs(e) * w * 0.55), bauch, -woelb * w * e * e), k, c: ton(t, abs(e)), ao: 255 - 40 * (1 - abs(e)), wind: wind * t })));
  }
  b.gitter(Z, L.HAAR, { zwei: true });
}

// ---------- Abzeichen ----------
const arm = F => i => F.H[i][0] === B.UAL || F.H[i][0] === B.FAL;
function binde(F, b) {
  const wahl = arm(F), y0 = 0.626, h = 0.026, U = umriss(F, y0 + h / 2, wahl, 12); if (!U) return; const um = (y, d) => { const u = umriss(F, y, wahl, 12, U.c) || U; return u.r.map((r, j) => { const a = j / 12 * TAU, p = [U.c[0] + cos(a) * (r + d), y, U.c[1] + sin(a) * (r + d)]; return { p, k: F.H[naechste(F, p, wahl)] }; }); };
  const mit = (Z, c) => Z.map(q => ({ ...q, c })), kern = [U.c[0], y0 + h / 2, U.c[1]];
  b.gitter([mit(um(y0 - 0.004, 0), KANTE), mit(um(y0 - 0.003, 0.0045), KANTE), mit(um(y0 + 0.002, 0.0060), KANTE)], L.LEINEN, { rund: true, mitte: kern }); b.gitter([mit(um(y0 + 0.002, 0.0060), LEIN), mit(um(y0 + h * 0.5, 0.0070), LEIN), mit(um(y0 + h - 0.002, 0.0060), LEIN)], L.LEINEN, { rund: true, mitte: kern }); b.gitter([mit(um(y0 + h - 0.002, 0.0060), KANTE), mit(um(y0 + h + 0.003, 0.0045), KANTE), mit(um(y0 + h + 0.004, 0), KANTE)], L.LEINEN, { rund: true, mitte: kern });
  // Knoten aussen, zwei Enden
  const r = U.r[0] + 0.007, X = U.c[0] + r, z = U.c[1], k = F.H[naechste(F, [X, kern[1], z], wahl)];
  b.gitter([-1, -0.6, 0, 0.6, 1].map(t => Array.from({ length: 7 }, (_, j) => { const a = j / 7 * TAU, w = sqrt(1 - t * t); return { p: [X + 0.003 + cos(a) * w * 0.008, kern[1] + t * 0.011, z + sin(a) * w * 0.012], k, c: LEIN }; })), L.LEINEN, { rund: true, mitte: [X + 0.003, kern[1], z] });
  for (const [l, s] of [[0.052, -0.010], [0.042, 0.012]]) b.gitter([0, 0.35, 0.7, 1].map(t => [-1, 1].map(e => ({ p: [X + 0.005 + 0.005 * sin(t * 4), kern[1] - 0.004 - l * t + (t === 1 ? e * 0.004 : 0), z + s * (0.4 + t) + e * (0.005 + 0.003 * t)], k, c: t === 1 ? misch(LEIN, KANTE, 0.25) : LEIN, wind: 26 * t }))), L.LEINEN, { zwei: true });
}
// Saum des Kragens in Gold: folgt jeder Ecke des Tuchs, deshalb kommt auch in Bewegung nichts durch
function borte(F, K, b, h) {
  const mitte = K.reduce((s, W) => plus(s, F.P[W[0]], 1 / K.length), [0, 0, 0]), Z = [[-0.004, 0.0005, SCHATTEN], [-0.0045, 0.0052, FADEN], [h * 0.5, 0.0066, FADEN], [h, 0.0052, FADEN], [h + 0.0012, 0.0002, SCHATTEN]].map(([s, d, c]) => K.map(W => { const q = auf(F, W, max(0, s)); return { p: plus(plus(q.p, q.n, d), q.r, min(0, s)), k: q.k, c }; }));
  b.gitter(Z, L.KOEPER, { rund: true, mitte: plus(mitte, [0, -0.05, 0]) });
}
const kopf = F => i => F.H[i][0] === B.HEAD, kopfhaut = [B.HEAD, B.HEAD, 0];
// Woran sitzt der Kopfschmuck? wulst = Helmwulst in Herrschaftsfarbe, y = Hoehe des Reifs, oben = Scheitel, topf = geschlossener Helm mit Wulst am oberen Rand
function haupt(F) {
  const wahl = kopf(F); let oben = [0, 0, 0]; for (let i = 0; i < F.P.length; i++) if (wahl(i) && F.P[i][1] > oben[1]) oben = F.P[i];
  const w = F.teile.find(t => t.knochen === B.HEAD && t.hi[1] - t.lo[1] < 0.035 && t.hi[0] - t.lo[0] > 0.09 && t.T.length > 40), topf = !!w && oben[1] - w.hi[1] < 0.03; let y = w ? w.hi[1] + 0.004 : 0;
  if (!w) for (y = 0.908; y < 0.945; y += 0.006) { const u = umriss(F, y, wahl, 24); if (u && max(...u.r) < 0.098) break; } // ueber die Hutkrempe hinweg
  return { wulst: w, y, oben, topf, wahl };
}
function reif(F, S, b) {
  if (S.wulst) { // Gold um den Wulst gewunden: jedes zweite Feld noch einmal, knapp darueber
    const W = S.wulst, c = [(W.lo[0] + W.hi[0]) / 2, 0, (W.lo[2] + W.hi[2]) / 2], h = W.hi[1] - W.lo[1], nr = new Map(); for (const q of W.T) { const m = q.reduce((s, i) => plus(s, F.P[i], 1 / 3), [0, 0, 0]), a = (atan2(m[2] - c[2], m[0] - c[0]) / TAU + 1) * 10 + (m[1] - W.lo[1]) / h * 0.9; if (floor(a) % 2) continue; const I = q.map(i => { let k = nr.get(i); if (k === undefined) { nr.set(i, k = b.f.length / 8); const n = F.N[i], p = plus(F.P[i], n, 0.0022); b.f.push(...p, ...n, p[0] * KACHEL[L.KOEPER], p[1] * KACHEL[L.KOEPER]); b.u.push(...FADEN, 255, ...F.H[i], 0, L.KOEPER, 0, 0, 0); } return k; }); b.idx.push(...I); }
    return;
  }
  const n = 24, um = (y, d) => { const u = umriss(F, y, S.wahl, n) || { c: [0, 0], r: new Array(n).fill(0.07) }; return u.r.map((r, j) => ({ p: [u.c[0] + cos(j / n * TAU) * (r + d), y, u.c[1] + sin(j / n * TAU) * (r + d)], k: kopfhaut, c: GOLD })); };
  b.gitter([um(S.y - 0.001, 0), um(S.y, 0.0042), um(S.y + 0.007, 0.0052), um(S.y + 0.014, 0.0042), um(S.y + 0.015, 0)], L.STAHL, { rund: true, mitte: [0, S.y, 0.02] });
}
function schmuck(F, S, b, meister) {
  const u = umriss(F, S.y + 0.004, S.wahl, 24), j = 22, a = j / 24 * TAU, seite = [cos(a), 0, sin(a)], p = S.topf || !u ? plus(S.oben, [0, -0.004, 0]) : [u.c[0] + seite[0] * (u.r[j] + 0.004), S.y + 0.004, u.c[1] + seite[2] * (u.r[j] + 0.004)], frei = S.topf || !u, k = kopfhaut;
  if (!frei) spange(b, p, seite, meister ? 0.0135 : 0.0115, k, meister ? GOLD : EISEN);
  const hoch = eins(frei ? [0, 1, meister ? 0.10 : -0.10] : plus([0, 1, meister ? 0.05 : -0.42], seite, 0.30)), zurueck = eins(minus([0, 0, -1], hoch.map(v => v * mal([0, 0, -1], hoch))));
  if (!meister) { feder(b, plus(p, seite, frei ? 0 : 0.003), hoch, zurueck, { lang: 0.165, fall: 34, k, n: 8, wind: 20, form: t => 0.0165 * min(1, 0.25 + t * 4) * sqrt(max(0, 1 - t ** 4)) + 0.0012, ton: (t, e) => t > 0.74 ? DUNKEL : misch(KIEL, LEIN, min(1, e * 1.6)) }); return; }
  const strauss = (d, lang, breit, fall) => feder(b, plus(p, seite, frei ? 0 : 0.003), eins(plus(hoch, kreuz(hoch, zurueck), d)), zurueck, { lang, fall, k, n: lang > 0.2 ? 9 : 7, wind: 34, woelb: 0.6, form: t => breit * min(1, 0.22 + t * 2.1) * sqrt(max(0, 1 - t ** 6)) + 0.0015, ton: (t, e) => misch(GRAU, WEISS, min(1, 0.15 + e * 0.6 + t * 0.4)) });
  strauss(0, 0.225, 0.034, 128); strauss(0.32, 0.170, 0.026, 104); strauss(-0.32, 0.180, 0.026, 112);
}
// Spange vorn links auf dem Kragen, ohne Kragen auf der Brust
function fibel(F, K, b, meister) {
  const w = 60 * D; if (K) { let W = K[0], best = 9; for (const q of K) { const p = F.P[q[0]], d = abs(atan2(p[2], p[0]) - w); if (d < best) { best = d; W = q; } } const q = auf(F, W, 0.040); return spange(b, plus(q.p, q.n, 0.002), q.n, meister ? 0.0185 : 0.0155, q.k, meister ? GOLD : EISEN); }
  const wahl = i => F.H[i][0] === B.TOR || F.H[i][0] === B.BRU, u = umriss(F, 0.715, wahl, 24); if (!u) return; const n = [cos(w), 0, sin(w)], p = [u.c[0] + n[0] * (u.r[4] + 0.002), 0.715, u.c[1] + n[2] * (u.r[4] + 0.002)]; spange(b, p, n, meister ? 0.0185 : 0.0155, F.H[naechste(F, p, wahl)], meister ? GOLD : EISEN);
}

const GELESEN = new WeakMap();
export function rangNetz(netz, rang) {
  let F = GELESEN.get(netz); if (!F) { F = lesen(netz); F.kragen = kragen(F); F.haupt = haupt(F); GELESEN.set(netz, F); }
  const b = new Bau(), m = rang > 2; binde(F, b); if (rang > 1) { if (m) { if (F.kragen) borte(F, F.kragen, b, 0.017); reif(F, F.haupt, b); } fibel(F, F.kragen, b, m); schmuck(F, F.haupt, b, m); }
  return b.netz();
}
