// Kampf in der Enge (Paket S3a): Tor, Gasse, Bresche, Wehrgang, Treppe, Leiter, Rückzug von Ring zu Ring. Vertrag: docs/SCHLACHT.md, „Was S3 liest und ruft“.
// Trägt sich beim Laden über anschluss() bei js/sim/verband.js ein. Im Importkreis ist beim Laden nur anschluss() fertig, alles andere wird erst zur Laufzeit benutzt.
// Rein rechnerisch, kein Zufall. Zwischenspeicher gelten für einen Takt und liegen unter w._krone, gespeichert wird nichts Eigenes.
import { anschluss, leute, platz, sitze } from './verband.js';
import { UNITS, MOUNTED } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { strike, reachOf, rangeOf, lead, goNode } from './army.js';
import { NO_DECK } from './nav.js';

const { sin, cos, abs, min, max, floor, ceil, atan2, sqrt, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wink = d => atan2(sin(d), cos(d));

// ---------- Breite: Tor, Gasse, Bresche ----------
const offen = (w, x, z, pl) => w.inside(x, z, 1) && w.nav.pass(w.idx(x, z), pl);
// freier Platz links und rechts von (x, z), quer zur Front, höchstens bis weit. null = dort steht niemand (Haus, Mauer, Graben)
function raum(w, pl, x, z, rx, rz, weit) { if (!offen(w, x, z, pl)) return null; const s = d => { let k = 0.25; while (k <= weit && offen(w, x + rx * d * k, z + rz * d * k, pl)) k += 0.25; return k - 0.25; }; return [s(-1), s(1)]; }
// So viele Rotten haben am Anker nebeneinander Platz, über die ganze Tiefe des Verbands und ein Stück voraus.
// Nebenbei richtet sich der Verband in der Engstelle aus: V.ql, der Querversatz in ihre Mitte, und V.yaw, der Blick entlang der Durchfahrt. Sonst stünde eine Rotte in der Wand
function breite(w, V) {
  if (V.oben) { V.ql = 0; return min(V.W, max(1, V.n)); } // auf der Mauer führt oben(), nicht das Glied
  const E = T.ENGE, n = max(1, V.n), leib = T.KOERPER[V.g === 'reiter' ? 'reiter' : 'fuss'], halb = W => ((W - 1) * V.ab + leib) / 2, W0 = min(V.W, n), weit = halb(W0) * 2 + 0.5, vorn = V.ph === 'marsch' || V.ph === 'anlauf' ? E.VORAUS : E.VORAUS_KAMPF, ruht = V.ph === 'steht' || V.ph === 'sammelt'; let fx, fz, rx, rz, R;
  const blick = () => { fx = sin(V.yaw); fz = cos(V.yaw); rx = -fz; rz = fx; R = new Map(); }, reihe = r => { if (!R.has(r)) R.set(r, raum(w, V.pl, V.x - fx * r, V.z - fz * r, rx, rz, weit)); return R.get(r); }; blick();
  const M = []; for (let k = -vorn; k <= 2; k++) { const q = reihe(k); if (q && q[0] + q[1] < min(weit, E.SCHMAL)) { const m = (q[1] - q[0]) / 2; M.push([V.x - fx * k + rx * m, V.z - fz * k + rz * m]); } } // Mitte der Durchfahrt, von vorn nach hinten
  if (M.length > 1) { const a = M[0], b = M[M.length - 1], d = wink(atan2(a[0] - b[0], a[1] - b[1]) - V.yaw); if (abs(d) > 0.02 && abs(d) < 0.8) { V.yaw = wink(V.yaw + clamp(d, -E.AUSRICHTEN, E.AUSRICHTEN)); blick(); } }
  // Passt die Breite W? Jede Reihe braucht den Platz, gemessen ab der gemeinsamen Mitte. extra = so viel Luft hinter dem letzten Glied, nötig zum Auffächern. Schmaler wird die Front nur für die ersten Glieder, sonst zöge ein zweites Tor weit hinten alle zu einer Schlange auseinander
  const passt = (W, extra) => { const ganz = (ceil(n / W) - 1) * V.gl, tief = extra ? ganz + extra : min(ganz, E.TIEF); let l = weit, r = weit; for (let k = -vorn; k <= tief; k++) { const q = reihe(k); if (q && !(k < 0 && ruht && q[0] + q[1] >= E.SCHMAL)) { l = min(l, q[0]); r = min(r, q[1]); } } /* wer steht, wird vor einer Hauswand nicht schmal, vor einem Tor schon */ return l + r + 0.05 >= halb(W) * 2 && min(l, r) + E.VERSATZ >= halb(W) ? [l, r] : null; };
  let W = W0; while (W > 1 && !passt(W, 0)) W--; if (W > V.We) { const mehr = W; W = V.We; for (let k = mehr; k > V.We && (k >= V.We * E.AUFFAECHERN || k === W0); k--) if (passt(k, E.RESERVE)) { W = k; break; } }
  // Once the anchor stops, the extra marching clearance can keep the rear ranks
  // on the wrong side of a gate. Only unfold if the full footprint is clear.
  if (W < W0 && V.ph === 'steht' && V.bef === 'halten' && !V.hin && V.nah > T.SICHT && passt(W0, 0)) {
    const depth = (ceil(n / W0) - 1) * V.gl + leib / 2;
    const fits = back => {
      const room = reihe(back);
      return room && min(...room) >= halb(W0);
    };
    let clear = fits(depth);
    for (let k = 0; clear && k < depth; k++) clear = fits(k);
    if (clear) W = W0;
  }
  let [l, r] = passt(W, 0) || reihe(0) || [weit, weit]; const eng = l + r < weit * 2 - 0.3, G = eng && l + r < E.SCHMAL ? gegenzug(w, V) : 0; if (G) { const m = (r - l) / 2; if (G > 0) l = -m; else r = m; W = clamp(floor((l + r - leib) / V.ab + 1.05), 1, W); } // Gegenverkehr: nur die eigene rechte Hälfte
  const h = halb(W), soll = !eng ? 0 : l + r <= h * 2 ? (r - l) / 2 : l < h ? h - l : r < h ? r - h : 0, q = V.ql || 0; V.ql = q + clamp(clamp(soll, -E.VERSATZ, E.VERSATZ) - q, -E.QUER, E.QUER); if (abs(V.ql) < 1e-3) V.ql = 0;
  // A diagonal bank can cut across a wing between the sampled rows.
  // Keep the narrower line if only its slots fit at the current offset.
  if (W > V.We && V.fest && V.bef === 'halten' && V.ph === 'marsch') {
    const fits = width => {
      const shape = { x: V.x, z: V.z, yaw: V.yaw, ql: V.ql, ab: V.ab, gl: V.gl, We: width };
      return sitze(n, width).every(slot => offen(w, ...platz(shape, slot), V.pl));
    };
    if (!fits(W) && fits(V.We)) return V.We;
  }
  return W;
}
// Kommt ein eigener Verband in derselben Engstelle entgegen? 1 = rechts vom Blick ausweichen, −1 = links (wer rückwärts weicht), 0 = nein
const zug = V => (V.ph === 'marsch' || V.ph === 'anlauf' || V.ph === 'weicht' ? [V.zx - V.x, V.zz - V.z] : null);
function gegenzug(w, V) {
  const a = zug(V); if (!a || w.vb.length < 2) return 0; const la = hyp(a[0], a[1]); if (la < 1) return 0;
  for (const B of w.vb) { if (B === V || B.pl !== V.pl) continue; const dx = B.x - V.x, dz = B.z - V.z; if (hyp(dx, dz) > T.ENGE.GEGEN) continue; const b = zug(B), lb = b ? hyp(b[0], b[1]) : 0; if (lb < 1 || (a[0] * b[0] + a[1] * b[1]) / la / lb > -0.6 || (dx * a[0] + dz * a[1]) / la < -3) continue; return (a[0] * sin(V.yaw) + a[1] * cos(V.yaw)) < 0 ? -1 : 1; } return 0;
}

// ---------- Rückhalt: wohin weicht der Verband? ----------
// Hinter das nächste eigene Tor nach innen, im innersten Ring vor den Bergfried. Angreifer in einer fremden Burg gehen hinaus. Auf freiem Feld null: geradeaus zurück.
// was = 'zurueck' | 'weicht' | 'flieht' | 'weiter' (der Feind setzt nach). Abgeschnitten (Tor zu, Feind auf dem Weg): Wer weicht, geht geradeaus zurück, solange hinter ihm Platz ist, und stellt sich dann. Wer flieht, läuft an der Mauer entlang davon
function rueckhalt(w, V, was = 'weicht') { const p = ziel(w, V, was); return p && hyp(p[0] - V.x, p[1] - V.z) > 0.1 ? daneben(w, V, p) : p; }
// Steht dort schon ein eigenes Fähnlein oder ist eines dorthin unterwegs? Dann daneben, wo man von dort aus geradeaus hinkommt
function daneben(w, V, p) {
  const nav = w.nav, a = w.idx(p[0], p[1]), b = (V.g === 'reiter' ? 1.6 : 1) * sqrt(V.n), voll = (x, z) => w.vb.some(N => N !== V && !N.oben && w.friend(N.pl, V.pl) && hyp((N.ph === 'weicht' || N.ph === 'marsch' ? N.zx : N.x) - x, (N.ph === 'weicht' || N.ph === 'marsch' ? N.zz : N.z) - z) < (b + sqrt(N.n)) * 0.6);
  if (!voll(p[0], p[1])) return p; for (const r of [3, 5, 7]) for (let k = 0; k < 8; k++) { const x = p[0] + sin(k * PI / 4) * r, z = p[1] + cos(k * PI / 4) * r, i = w.idx(x, z); if (w.inside(x, z, 2) && nav.pass(i, V.pl) && nav.solid[i] !== 2 && nav.clear(a, i, V.pl) && !voll(x, z)) return [x, z]; } return p;
}
function ziel(w, V, was) {
  const E = T.ENGE.RUECKHALT, p = w.pl[V.pl], nav = w.nav, N = w.N, L = leute(w, V), hoch = L.filter(u => u.up).length * 2 > L.length, a = fuss(w, V, hoch); if (hoch && a >= 0) { V.x = a % N + 0.5; V.z = floor(a / N) + 0.5; V.yaw = atan2(V.mx - V.x, V.mz - V.z); } /* der Anker steigt mit herunter und blickt zur Mauer, sonst lägen Plätze außen am Mauerfuß */ if (a < 0) return null; const abgeschnitten = () => (was === 'zurueck' ? null : was !== 'weicht' ? davon(w, V, a) : hinten(w, V) ? null : stellen(V));
  const K = p && w.bld(p.keep), ort = i => [i % N + 0.5, floor(i / N) + 0.5]; if (!K || hyp(p.sx - V.mx, p.sz - V.mz) > E.weit) return nav.inner(a) && (hoch || eigen(w, V, a)) ? hof(w, V, a) : was === 'weiter' ? null : hinaus(w, V, a);
  const t = nav.nearest(...w.door(K), V.pl, -1, 8); if (t < 0) return null; if (nav.dist(a, t) < E.halle) return was === 'weicht' ? stellen(V) : [V.x, V.z]; // mit dem Rücken zum Bergfried: Hier wird gestanden
  const P = nav.reach(a, t, V.pl) ? nav.find(a, t, V.pl, { force: 1, raw: 1 }) : null; if (!P) return was === 'flieht' || was === 'weiter' || nav.inner(a) || hyp(p.sx - V.mx, p.sz - V.mz) < E.weit / 2 ? abgeschnitten() : null; if (P.length > E.weit * 1.5) return null;
  let tor = -1, ab = 0; for (let k = 0; k < P.length; k++) { const i = P[k]; if (i >= nav.S) { ab = 1; continue; } const g = nav.solid[i] === 2 && w.bld(w.occ[i]); if (g?.gate && !g.gate.br) tor = k; else if (tor >= 0) break; if (tor < 0 && k < 14 && versperrt(w, V, ...ort(i))) return abgeschnitten(); }
  if (tor < 0 && (was === 'zurueck' || was === 'weicht') && !nav.inner(t)) return null; // kein Tor, keine Mauer: Hinter dem Bergfried ist man nicht sicherer als hier. Geordnet geht es nur ein Stück geradeaus zurück, der Blick bleibt am Feind
  if (ab && tor < 0) return abgeschnitten(); // nur noch über die Mauer: Ein ganzer Verband geht dort nicht
  const k = tor >= 0 ? min(tor + E.hinter, P.length - 1) : max(0, P.length - 1 - E.halle), i = P[k] < nav.S ? P[k] : t; return ort(i);
}
// Flucht vor der verschlossenen Burg: an der Mauer entlang dorthin, wo der Feind am weitesten weg ist. Geht es nirgends weiter, bleiben sie und stellen sich
function davon(w, V, a) {
  const N = w.N, x = a % N + 0.5, z = floor(a / N) + 0.5, [fx, fz] = V.fd < 99 ? [V.fx, V.fz] : [x + sin(V.yaw), z + cos(V.yaw)]; let b = null, bs = hyp(x - fx, z - fz) + 2;
  for (const r of [16, 10, 5]) for (let k = 0; k < 16; k++) { const X = x + sin(k * PI / 8) * r, Z = z + cos(k * PI / 8) * r; if (!w.inside(X, Z, 2)) continue; const i = w.nav.nearest(X, Z, V.pl, a, 3); if (i < 0) continue; const p = [i % N + 0.5, floor(i / N) + 0.5], q = hyp(p[0] - fx, p[1] - fz) - (w.nav.clear(a, i, V.pl) ? 0 : 6); if (q > bs) { bs = q; b = p; } } return b || [x, z];
}
// Kein Weg zurück: Die Leute stellen sich und fassen noch einmal Mut, wie Fliehende in der Ecke (js/sim/moral.js)
function stellen(V) { V.mo = max(V.mo, T.MORAL.eckMut); V.wT = -9999; return [V.x, V.z]; }
// Ist hinter dem Verband noch Platz für ein paar Schritte zurück?
function hinten(w, V) { for (let k = 1; k <= T.ENGE.RUECKHALT.platz; k++) { const x = V.x - sin(V.yaw) * k, z = V.z - cos(V.yaw) * k; if (!offen(w, x, z, V.pl) || versperrt(w, V, x, z)) return false; } return true; }
// Kachel am Boden, von der aus gerechnet wird. Steht der Verband auf einer Mauer, zählt ihre innere Seite: Niemand flieht über die Leitern des Feindes nach draußen
function fuss(w, V, hoch) {
  const nav = w.nav, N = w.N, x = V.mx | 0, z = V.mz | 0, p = w.pl[V.pl], K = p && w.bld(p.keep), t = K ? nav.nearest(...w.door(K), V.pl, -1, 8) : -1; if (!hoch && nav.pass(w.idx(V.mx, V.mz), V.pl)) return w.idx(V.mx, V.mz);
  const drin = K && hyp(p.sx - V.mx, p.sz - V.mz) < T.ENGE.RUECKHALT.weit || eigen(w, V, w.idx(V.mx, V.mz)); let b = -1, bs = 1e9; // eigene Mauer: nach innen, möglichst dorthin, wo der Weg zum Bergfried offen ist. Fremde Mauer: nach draußen
  for (let c = -7; c <= 7; c++) for (let a = -7; a <= 7; a++) { const s = a * a + c * c; if (s >= bs || !w.inside(x + a, z + c, 1)) continue; const i = (z + c) * N + x + a; if (!nav.pass(i, V.pl)) continue; const q = s + (nav.inner(i) === !!drin ? 0 : 200) + (!drin || t < 0 || nav.reach(i, t, V.pl) ? 0 : 100); if (q < bs) { bs = q; b = i; } } return b;
}
// Umschlossen von eigenen Mauern? Gezählt wird, wem die Mauern ringsum gehören
function eigen(w, V, a) { const N = w.N, x = a % N, z = floor(a / N); let k = 0; for (let c = -14; c <= 14; c += 2) for (let e = -14; e <= 14; e++) if (w.inside(x + e, z + c, 1)) { const o = w.wown[(z + c) * N + x + e]; if (o >= 0 && w.wk[(z + c) * N + x + e]) k += w.friend(o, V.pl) ? 1 : -1; } return k > 0; }
// Mauer ohne Bergfried dahinter: in den Hof hinein, weg vom Feind. Geht es nicht weiter, stellen sich die Leute dort
function hof(w, V, a) { const N = w.N, x = a % N + 0.5, z = floor(a / N) + 0.5, [fx, fz] = V.fd < 99 ? [V.fx, V.fz] : [V.mx, V.mz], l = hyp(x - fx, z - fz) || 1; for (const k of [10, 8, 6, 4, 2]) { const i = w.nav.nearest(x + (x - fx) / l * k, z + (z - fz) / l * k, V.pl, a, 4); if (i >= 0 && w.nav.inner(i)) return [i % N + 0.5, floor(i / N) + 0.5]; } return [x, z]; }
// Stehen auf diesem Fleck des Wegs mehrere Feinde? Wer den Leuten schon auf den Füßen steht, zählt nicht
function versperrt(w, V, x, z) { const E = T.ENGE.RUECKHALT; if (hyp(x - V.mx, z - V.mz) < E.frei) return false; let n = 0; w.forNear(x, z, E.zu, q => { if (q.mil && !q.up && !q.under && w.foe(V.pl, q.pl)) n++; }); return n > 1; }
// Beschießen Schützen von der Mauer aus diesen Fleck?
const imSchuss = (w, V, x, z) => w.someNear(x, z, T.ENGE.RUECKHALT.schuss, q => q.mil && q.up && w.foe(V.pl, q.pl) && UNITS[q.u].rng && hyp(q.x - x, q.z - z) < UNITS[q.u].rng + 2);
// Angreifer vor oder in einer fremden Burg: weg von ihrem Bergfried, vor Tor oder Bresche und aus dem Schuss der Mauer
function hinaus(w, V, a) {
  const E = T.ENGE.RUECKHALT, nav = w.nav, N = w.N; let K = null, bd = E.weit; for (const q of w.pl) { const b = q.alive && w.foe(V.pl, q.id) && w.bld(q.keep), d = b ? hyp(b.cx - V.mx, b.cz - V.mz) : 99; if (d < bd) { bd = d; K = b; } } if (!K) return null;
  const l = bd || 1, dx = (V.mx - K.cx) / l, dz = (V.mz - K.cz) / l, t = nav.nearest(clamp(V.mx + dx * 26, 2, N - 3), clamp(V.mz + dz * 26, 2, N - 3), V.pl, a, 30); if (t < 0) return null; const P = nav.find(a, t, V.pl, { force: 1, raw: 1 }); if (!P || P.some(i => i >= nav.S)) return null;
  let k = -1; P.forEach((i, j) => { if (nav.solid[i] === 2 || nav.inner(i)) k = j; }); const ort = j => [P[j] % N + 0.5, floor(P[j] / N) + 0.5]; let j = k < 0 ? 0 : min(P.length - 1, max(E.hinaus, k + E.hinaus / 2 | 0)); if (k < 0 && !imSchuss(w, V, V.mx, V.mz)) return null; // im Freien und außer Schuss: geradeaus zurück
  while (j < P.length - 1 && (j < E.hinaus / 2 || imSchuss(w, V, ...ort(j)))) j++; return ort(j);
}

// Reicht irgendein Schuss von Mauer oder Turm hierher? Schützen mit ihrer wirklichen Reichweite von oben, dazu bemannte Turmgeschütze
function beschossen(w, V, x, z) {
  const y = w.hAt(x, z); if (w.someNear(x, z, 26, q => { const d = UNITS[q.u]; return q.mil && q.up && d.rng && !d.engine && w.foe(V.pl, q.pl) && hyp(q.x - x, q.z - z) < rangeOf(w, q, d, { y }) + 0.5; })) return true;
  return w.blds.some(b => { const M = MOUNTED[BLD[b.t].engine]; return M && b.crew?.length && w.foe(V.pl, b.pl) && hyp(b.cx - x, b.cz - z) < M.rng + min(4, (b.y - w.hAt(b.cx, b.cz)) * 0.4) + 0.5; });
}
// Vor einer verschlossenen, mit Schützen besetzten Burg: Wo wartet ein Heer, das nach (x, z) will? Auf dem Weg dorthin am letzten Fleck außer Schuss, steht es schon im Schuss, ein Stück zurück. ab = weitere Orte neben dem Fleck, die ebenfalls frei sein müssen
// null = es führt ein Weg hinein, oder auf der Mauer steht niemand, der schießt: Dann braucht auch keiner zu warten
function vormauer(w, V, x, z) {
  const nav = w.nav, N = w.N, E = T.ENGE.VORMAUER, a = nav.pass(w.idx(V.x, V.z), V.pl) ? w.idx(V.x, V.z) : nav.nearest(V.x, V.z, V.pl, -1, 8); if (a < 0) return null; const i = nav.nearest(x, z, V.pl, a, 40), ort = i => [i % N + 0.5, floor(i / N) + 0.5]; if (i < 0 || hyp(ort(i)[0] - x, ort(i)[1] - z) <= T.VERSPERRT) return null; const ruhig = !beschossen(w, V, ort(i)[0], ort(i)[1]);
  const P = a === i ? [a] : nav.find(a, i, V.pl, { force: 1, raw: 1 }); if (!P || P.some(n => n >= nav.S)) return null; const heiss = p => beschossen(w, V, p[0], p[1]); let k = P.findIndex(n => heiss(ort(n))); if (ruhig && k < 0) return null; /* der Fleck am Ziel und der ganze Weg dorthin liegen außer Schuss */ if (!heiss([V.x, V.z]) && k !== 0) { k = max(0, (k < 0 ? P.length : k) - 1 - E.luft); return ort(P[k]); }
  const X = V.x, Z = V.z, l = hyp(X - x, Z - z) || 1; for (let s = 2; s <= E.zurueck; s++) for (const b of [0, 0.4, -0.4, 0.8, -0.8]) { const g = atan2((X - x) / l, (Z - z) / l) + b, p = [X + sin(g) * s, Z + cos(g) * s]; if (offen(w, p[0], p[1], V.pl) && !heiss(p) && nav.reach(a, w.idx(p[0], p[1]), V.pl)) return p; } return null;
}

// ---------- Auf der Mauer ----------
// Entfernungskarte entlang der Krone: von den Kacheln in Q aus, höchstens bis T.ENGE.KRONE.sicht. Map: Kachel → Schritte
function karte(w, Q) { const D = new Map(), N = w.N, weit = T.ENGE.KRONE.sicht; for (const i of Q) D.set(i, 0); for (let a = 0; a < Q.length; a++) { const i = Q[a], d = D.get(i) + 1; if (d > weit) break; for (const j of [i + 1, i - 1, i + N, i - N]) if (!D.has(j) && w.nav.deckStep(i, j)) { D.set(j, d); Q.push(j); } } return D; }
const speicher = w => { let k = w._krone; if (!k || k.t !== w.t) k = w._krone = { t: w.t, M: new Map() }; return k.M; };
// Wie weit ist es von jeder Kachel der Krone zum nächsten Feind von pl, der oben steht oder gleich über die Leiter kommt?
function feindkarte(w, pl) {
  const M = speicher(w), key = 'f' + (w.pl[pl]?.team ?? pl); let D = M.get(key); if (D) return D; const Q = [], hab = new Set(), dazu = i => { if (!hab.has(i) && w.nav.deck[i] > NO_DECK) { hab.add(i); Q.push(i); } };
  for (const u of w.units) if (u.mil && u.hp > 0 && !u.rm && u.up && w.foe(pl, u.pl)) dazu(w.idx(u.x, u.z)); for (const l of w.ladders) if (l.up >= 1 && w.foe(pl, l.pl) && w.near(l.x + 0.5, l.z + 0.5, 1.3).some(u => u.lk === 2 && u.path && w.foe(pl, u.pl))) dazu(l.tz * w.N + l.tx);
  D = karte(w, Q); M.set(key, D); return D;
}
const umkreis = (w, i) => { const M = speicher(w); let D = M.get(i); if (!D) M.set(i, D = karte(w, [i])); return D; };
// Steht t so, dass u ihn von der Mauer aus treffen kann, ohne sie zu verlassen? Wer auf der Leiter hochkommt, gilt, sobald ihn die Waffe über die Brüstung hinweg erreicht
const dran = (w, u, d, t) => { const dy = abs(t.y - u.y); return hyp(t.x - u.x, t.z - u.z) <= reachOf(d) && (t.up ? dy < 1.25 : t.lk === 2 && dy < T.ENGE.KRONE.greift); };
// Wer ist in Reichweite? Der bisherige Gegner zuerst, sonst der nächste
function gegner(w, u, d) { let t = null, bd = 9; w.forNear(u.x, u.z, reachOf(d), e => { if (e.mil && !e.under && w.foe(u.pl, e.pl) && dran(w, u, d, e)) { const s = hyp(e.x - u.x, e.z - u.z) - (e.id === u.tg ? 0.6 : 0); if (s < bd) { bd = s; t = e; } } }); return t; }
// Notwehr: Wer mit einem Marschbefehl auf der Mauer in der Schlange steht und nicht vorankommt, schlägt nach einem Feind in Reichweite, statt sich stehend erschlagen zu lassen (KRONE.notwehr). Sobald es weitergeht, geht er weiter
function notwehr(w, u, d) {
  if (!T.ENGE.KRONE.notwehr || !u.up || d.rng || d.engine || u.crew || u.cl || (u.lk && u.lift) || hyp(u.x - u.ox, u.z - u.oz) > 0.03) return false;
  const t = gegner(w, u, d); if (!t || davor(w, u, t)) return false; u.tg = t.id; u.vt = w.t; strike(w, u, d, t); u.tg = 0; return true;
}
// Ein eigener Mann steht zwischen u und dem Gegner: Nur die Spitze ficht
const davor = (w, u, t) => { const q = hyp(t.x - u.x, t.z - u.z), dx = (t.x - u.x) / (q || 1), dz = (t.z - u.z) / (q || 1); return w.someNear(u.x, u.z, 1.1, c => { if (c === u || !c.mil || !c.up || w.foe(u.pl, c.pl)) return false; const a = (c.x - u.x) * dx + (c.z - u.z) * dz, s = abs((c.x - u.x) * dz - (c.z - u.z) * dx); return a > 0.25 && a < q && s < 0.4; }); };
const voll = (w, u, t) => { let n = 0; w.forNear(t.x, t.z, 1.7, c => { if (c !== u && c.mil && c.tg === t.id && c.up && c.pl === u.pl && c.vb && w.t - c.vt < 15) n++; }); return n >= T.ENGE.KRONE.zugleich; };

// Haken am Verband, jeden Takt: Wer oben angekommen ist, gibt den Marschbefehl ab, sein Ziel bleibt seine Heimat. Ab da führt ihn oben() als Reihe
function krone(w, V) {
  let n = 0, o = 0; for (const u of leute(w, V)) { n++; if (!u.up) continue; o++; const b = u.o; if (!b || u.lk || u.cl || u.oq?.length || b.k !== 'amove' || !(b.n >= w.nav.S) || (u.path && u.lift === 1)) continue; const i = b.n - w.nav.S; if (UNITS[u.u].rng || !(w.nav.deck[i] > NO_DECK)) continue; u.hx = i % w.N + 0.5; u.hz = floor(i / w.N) + 0.5; u.hu = 1; u.o = null; u.path = null; u.lift = 0; u.tg = 0; }
  if (o * 2 > n && V.fd < 14) V.yaw = wink(V.yaw + clamp(wink(atan2(V.fx - V.mx, V.fz - V.mz) - V.yaw), -0.12, 0.12)); // wer oben steht, hat das Gesicht am Feind, sonst zählte jeder Hieb als Flanke
}

// Wo auf der Krone darf einer stehen? Nie näher am Rand als T.ENGE.KRONE.rand, sonst hinge er zwischen den Zinnen in der Luft
function innen(w, x, z) {
  const r = T.ENGE.KRONE.rand, a = floor(x), c = floor(z), i = c * w.N + a, frei = m => !w.nav.deckStep(i, i + m); return [clamp(x, frei(-1) ? a + r : a, frei(1) ? a + 1 - r : a + 1), clamp(z, frei(-w.N) ? c + r : c, frei(w.N) ? c + 1 - r : c + 1)];
}
function vomRand(w, u) { const i = w.idx(u.x, u.z); if (!(w.nav.deck[i] > NO_DECK)) return; const p = innen(w, u.x, u.z), dx = p[0] - u.x, dz = p[1] - u.z, l = hyp(dx, dz); if (l < 0.01) return; const s = min(1, 0.12 / l), x = u.x + dx * s, z = u.z + dz * s; if (w.idx(x, z) === i) { u.x = x; u.z = z; } }

// Der Nahkämpfer auf der Mauer: Spitze ficht, der Rest steht an. true = hier geführt
function oben(w, V, u, d) {
  if (V.ph === 'flieht' || V.ph === 'weicht') { const zu = u.path && u.up && imWeg(w, u); if (zu || (u.path && schlange(w, u))) { const e = (zu || V.ph === 'weicht') && !d.rng && u.up && gegner(w, u, d); if (e) { u.tg = e.id; u.vt = w.t; strike(w, u, d, e); } else ruhig(w, u, 'guard'); } else goNode(w, u, d, w.idx(V.x, V.z), true); return true; } // hinunter in der Reihe. Wer beim Weichen anstehen muss, wehrt sich, und wem ein Feind auf der Mauer den Weg verstellt, der schlägt sich durch. Das Ziel ist der Anker, nicht der Platz: Der kann hinter der nächsten Mauer liegen, dann führte der Weg über die Leitern des Feindes
  if (d.rng || !u.up || (u.lk && u.path) || u.cl) return false; vomRand(w, u); const K = T.ENGE.KRONE, N = w.N, i = w.idx(u.x, u.z), D = feindkarte(w, u.pl), q = D.get(i);
  if (q === undefined) { u.tg = 0; return heim(w, u, d, i); } u.path = null;
  if (u.vf > w.t && wechsel(w, u, d)) return true; const t = gegner(w, u, d);
  if (t && !davor(w, u, t) && !voll(w, u, t)) { u.tg = t.id; u.vt = w.t; strike(w, u, d, t); return true; } u.tg = 0;
  if (w.t - u.vt > K.wechsel && vortreten(w, u)) return true;
  // Leine: Wer hält, bleibt. Wer verteidigt, geht dem Feind entlang der Mauer nur so weit entgegen, wie seine Haltung erlaubt. Wer noch unterwegs zu seinem Platz ist, räumt den Weg frei
  const fern = hyp(u.x - u.hx, u.z - u.hz), weg = u.hu && fern > 1.1; if (!t && !weg && (u.st === 'hold' || q > lead(u))) return luft(w, u, d, i) || warten(w, u, D, i);
  return (!t && approach(w, u, d, i, D)) || luft(w, u, d, i) || warten(w, u, D, i);
}
// Ablösung an der Spitze: Wer lange hinter einem Kameraden steht, der ficht und nicht viel frischer ist als er, tauscht mit ihm den Platz. Beide gehen aneinander vorbei, der Neue vor (u.vf gerade), der Alte zurück (ungerade)
const naechster = (w, u, r) => { let b = null, bd = r; w.forNear(u.x, u.z, r, e => { if (e.mil && e.hp > 0 && (e.up || e.lk === 2) && w.foe(u.pl, e.pl) && abs(e.y - u.y) < 1.25) { const q = hyp(e.x - u.x, e.z - u.z); if (q < bd) { bd = q; b = e; } } }); return b; };
function vortreten(w, u) {
  const e = naechster(w, u, 1.9); if (!e) return false; const l = hyp(e.x - u.x, e.z - u.z) || 1, dx = (e.x - u.x) / l, dz = (e.z - u.z) / l;
  for (const c of w.near(u.x, u.z, 0.95)) { if (c === u || !c.mil || !c.up || c.hp <= 0 || c.path || c.vf > w.t || UNITS[c.u].rng || c.pl !== u.pl || !c.tg || c.bt > w.t || c.hp / c.mhp > u.hp / u.mhp + 0.2) continue; const a = (c.x - u.x) * dx + (c.z - u.z) * dz, s = abs((c.x - u.x) * dz - (c.z - u.z) * dx); if (a < 0.25 || s > 0.4) continue; const bis = w.t + 6; u.vf = bis - bis % 2; c.vf = u.vf + 1; u.vt = c.vt = w.t; return wechsel(w, u, UNITS[u.u]); } return false;
}
function wechsel(w, u, d) {
  const vor = u.vf % 2 === 0, e = naechster(w, u, 2.4); if (!e) return false; const l = hyp(e.x - u.x, e.z - u.z) || 1, k = (vor ? 1 : -1) * d.spd / 10; if (vor && l < T.ENGE.KRONE.leib + 0.1) return false;
  const i = w.idx(u.x, u.z), [x, z] = innen(w, ...[u.x + (e.x - u.x) / l * k, u.z + (e.z - u.z) / l * k]), j = w.idx(x, z); if (!(w.nav.deck[j] > NO_DECK) || (j !== i && !w.nav.deckStep(i, j))) return false; u.x = x; u.z = z; u.y += clamp(w.nav.deck[j] - u.y, -0.3, 0.3); u.vt = w.t; u.run = 0; u.tg = 0; setAnim(w, u, 'walk'); return true;
}
// Prüft, ob u im Umkreis von weit Kacheln auf einen Treppen- oder Leitereinstieg zuläuft
function einstiegNah(w, u, weit) {
  const S = w.nav.S, N = w.N, Q = u.path; if (!Q || u.bt > w.t || (u.lk && u.lift)) return false;
  let k = u.pi; while (k < u.pi + 4 && k + 1 < Q.length && (Q[k] >= S) === (Q[k + 1] >= S)) k++;
  if (k >= u.pi + 4 || k + 1 >= Q.length) return false;
  const a = Q[k]; return hyp(a % S % N + 0.5 - u.x, floor(a % S / N) + 0.5 - u.z) <= weit;
}
// Gedränge am Kopf der Leiter: Wer wartet und zu dicht steht, rückt entlang der Mauer dorthin, wo mehr Luft ist, und bleibt dann stehen
function luft(w, u, d, i) {
  if (einstiegNah(w, u, 1.1) && !stau(w, u)) return false;
  const K = T.ENGE.KRONE, W = K.luft, L = w.near(u.x, u.z, W + 0.15).filter(c => c !== u && c.mil && (c.up || c.lk) && abs(c.y - u.y) < 1); if (!L.length) return false; const enge = (x, z) => { let s = 0; for (const c of L) { const q = W - hyp(c.x - x, c.z - z); if (q > 0) s += q * q; } return s; };
  const jetzt = enge(u.x, u.z), geht = u.anim === 'walk'; if (geht ? jetzt < 0.01 : jetzt < 0.08 || w.t - u.at < K.ruhe) return false; const m = d.spd * K.tempo * 0.5 / 10; let b = null, bs = jetzt - 0.003;
  for (let k = 0; k < 8; k++) { let x = u.x + sin(k * PI / 4) * m, z = u.z + cos(k * PI / 4) * m; const j = w.idx(x, z); if (!(w.nav.deck[j] > NO_DECK) || (j !== i && !w.nav.deckStep(i, j))) continue; [x, z] = innen(w, x, z); const s = enge(x, z); if (s < bs) { bs = s; b = [x, z, w.nav.deck[j]]; } }
  if (!b) return false; u.x = b[0]; u.z = b[1]; u.y += clamp(b[2] - u.y, -0.3, 0.3); u.run = 0; u.vt = w.t; setAnim(w, u, 'walk'); return true;
}
// Steht ein Feind auf der Mauer dicht vor ihm im Weg? Durch ihn hindurch geht niemand
function imWeg(w, u) { const dx = u.tx - u.x, dz = u.tz - u.z, l = hyp(dx, dz); if (l < 0.05) return false; return w.someNear(u.x, u.z, T.ENGE.KRONE.leib, q => q.mil && q.hp > 0 && q.up && w.foe(u.pl, q.pl) && abs(q.y - u.y) < 0.8 && ((q.x - u.x) * dx + (q.z - u.z) * dz) / l > 0.1); }
// Geht einer der Eigenen dicht vor ihm auf demselben Weg hinunter?
function schlange(w, u) { const m = u.path[u.pi]; if (m === undefined) return false; const i = m % w.nav.S, dx = i % w.N + 0.5 - u.x, dz = floor(i / w.N) + 0.5 - u.z, l = hyp(dx, dz); if (l < 0.05) return false; return w.someNear(u.x, u.z, 0.5, q => q !== u && q.vb === u.vb && q.hp > 0 && q.path && abs(q.y - u.y) < 0.8 && (((q.x - u.x) * dx + (q.z - u.z) * dz) / l > 0.05 || (((q.x - u.x) * dx + (q.z - u.z) * dz) / l > -0.05 && q.id < u.id))); }
// Ein Mann mit eigenem Weg (Sturm auf Mauer und Tor, hinauf und hinunter): Muss er in diesem Takt warten? → true = ja
// Vor Leiter und Treppe (Fuß wie Kopf) stehen die Leute an: Wer dem Antritt am nächsten ist, geht als Nächster, die anderen halten Abstand. Es steigt immer nur einer an, wer entgegenkommt, hat Vorrang. Auf freier Strecke wartet, wer einen vor sich hat. Wer zu lange wartet, drückt sich vorbei, sonst stünden sich zwei ewig im Weg
// Führt der Rest des Wegs noch über Leiter oder Treppe (hinauf oder herunter)?
const ansteigt = (Q, pi, S) => { const oben = Q[pi] >= S; for (let k = pi + 1; k < Q.length; k++) if ((Q[k] >= S) !== oben) return true; return false; };
function stau(w, u) {
  const S = w.nav.S, N = w.N, Q = u.path, m = Q && Q[u.pi]; if (m === undefined || (u.lk && u.lift)) return false; const d = UNITS[u.u], t = u.tg && w.unit(u.tg); if (t && hyp(t.x - u.x, t.z - u.z) < reachOf(d) + 0.3) return false; // wer schlagen kann, schlägt
  const E = T.ENGE.SCHLANGE, lang = w.t - u.vt, dx = u.tx - u.x, dz = u.tz - u.z, l = hyp(dx, dz); let k = u.pi; while (k < u.pi + 4 && k + 1 < Q.length && (Q[k] >= S) === (Q[k + 1] >= S)) k++;
  if (k < u.pi + 4 && k + 1 < Q.length) {
    const a = Q[k], n = Q[k + 1], fx = a % S % N + 0.5, fz = floor(a % S / N) + 0.5, f = hyp(fx - u.x, fz - u.z);
    // Hysterese am Einstieg: Wer aktiv nah auf den Einstieg zuläuft, hält 0.35 Kacheln Vorsprung vor wartenden Verfolgern, damit Mikro-Rückstöße die Spitze nicht jeden Tick tauschen
    const aktiv = (m, dist) => dist < 1.1 && m.hp > 0 && !m.rm && !(m.bt > w.t) && m.vt >= w.t - 1 && (m.stk || 0) < 2 && m.path && m.path[m.pi] === a && m.path[m.pi + 1] === n;
    const rang = (m, dist) => dist - (aktiv(m, dist) ? 0.35 : 0);
    const rf = rang(u, f), naeher = q => { const e = hyp(fx - q.x, fz - q.z), re = rang(q, e); return re < rf - 1e-6 || (re < rf + 1e-6 && q.id < u.id); };
    const nx = n % S % N + 0.5, nz = floor(n % S / N) + 0.5, geduld = w.near(nx, nz, 2.5).some(q => q.mil && q.hp > 0 && q.up && w.foe(u.pl, q.pl)) ? E.oben : 0; // nur wenn oben gefochten wird, wartet man auf einen freien Platz
    if (k === u.pi && l < 0.45) { // am Antritt
      for (const q of w.near(fx, fz, 1.6)) { if (q === u || !q.mil || q.hp <= 0 || !q.path) continue; const nn = q.path[q.pi]; if (q.lk && q.lift) { if (nn === a && q.ls === n) return true; if (nn !== n || q.ls !== a) continue; if (q.sl - hyp(q.tx - q.x, q.tz - q.z) < E.stufe + max(0, 1 - UNITS[q.u].spd / d.spd) * q.sl) return true; } else if (nn === a && q.path[q.pi + 1] === n && naeher(q)) return true; }
      const i = n % S, x = i % N + 0.5, z = floor(i / N) + 0.5; if (lang < geduld) for (const q of w.near(x, z, 0.4)) if (q !== u && q.mil && q.hp > 0 && !q.path && !!q.up === n >= S && w.friend(q.pl, u.pl)) return true;
    }
    if (l < 0.02 || lang > geduld) return false; const s = min(l, d.spd / 10), x = u.x + dx / l * s, z = u.z + dz / l * s; for (const q of w.near(x, z, E.leib)) if (q !== u && q.mil && q.hp > 0 && !!q.up === !!u.up && !(q.lk && q.lift && q.path) && abs(q.y - u.y) < 0.8 && w.friend(q.pl, u.pl) && hyp(q.x - x, q.z - z) < hyp(q.x - u.x, q.z - u.z) && naeher(q)) return true; return false;
  }
  // SCHLANGE.fluss und durch: Im dichten Haufen standen die hinteren Glieder nach einem Marschbefehl bis zu zwölf Sekunden, weil jeder auf jeden vor sich wartete und nach Ablauf der Geduld nur einen einzigen Takt ging (u.vt beginnt mit dem ersten Schritt neu)
  // Wer nur marschiert und dabei über ebene Erde muss, wartet kurz: Hinter einer Wegecke stünden sonst hundert Mann sieben Sekunden je Vordermann an. Angriff und Sturm bleiben beim langen Anstehen
  if (l < 0.05) return false; const H = w.flags.heer, geduld2 = E.eben && !w.pl[u.pl]?.ai && !(H && H.von === u.pl && H.st !== 'frei' && !H.frei.includes(u.id)) && u.o?.k === 'move' && !ansteigt(Q, u.pi, S) ? E.eben : E.lang, marsch = geduld2 !== E.lang; if (marsch && u.dv) { if (u.dv > w.t) return false; delete u.dv; } if (lang > geduld2 + u.id % 10) { if (marsch && E.durch) u.dv = w.t + E.durch; if (lang > geduld2 + 22) u.vt = w.t; return false; } for (const q of w.near(u.x, u.z, 0.5)) if (q !== u && q.mil && q.hp > 0 && q.path && !!q.up === !!u.up && !(q.lk && q.lift === 1) && abs(q.y - u.y) < 0.8 && w.friend(q.pl, u.pl)) { if (marsch && E.fluss && hyp(q.x - u.x, q.z - u.z) >= E.fluss) continue; /* auf dem Marsch hält nur auf, wer Leib an Leib davorsteht */ const a = ((q.x - u.x) * dx + (q.z - u.z) * dz) / l, b = q.path[q.pi] === undefined ? 0 : ((u.x - q.x) * (q.tx - q.x) + (u.z - q.z) * (q.tz - q.z)) / (hyp(q.tx - q.x, q.tz - q.z) || 1); if (a > 0.05 ? q.id < u.id || b <= 0.05 : a > -0.05 && q.id < u.id) return true; } return false;
}
// Leib an Leib auf der Mauer: Wer einem anderen zu nah steht, Freund wie Feind, rückt weg, soweit die Krone reicht
function ruecken(w, u) {
  const R = T.ENGE.KRONE.leib * 0.8; let px = 0, pz = 0; for (const c of w.near(u.x, u.z, R)) if (c !== u && c.mil && c.hp > 0 && c.up && (!(c.path && c.lk) || (w.foe(u.pl, c.pl) && c.y > u.y - 0.5)) && !(c.vf > w.t && u.vf > w.t) && abs(c.y - u.y) < 1) { const dx = u.x - c.x, dz = u.z - c.z, l = hyp(dx, dz); if (l < 0.01) px += u.id < c.id ? 1 : -1; else { px += dx / l * (R - l); pz += dz / l * (R - l); } } const l = hyp(px, pz); if (l < 0.01) return; const i = w.idx(u.x, u.z), s = min(0.07, l);
  for (const a of [0, 0.8, -0.8, 1.5, -1.5]) { const c = cos(a), q = sin(a); let x = u.x + (px * c - pz * q) / l * s, z = u.z + (px * q + pz * c) / l * s; const j = w.idx(x, z); if (!(w.nav.deck[j] > NO_DECK) || (j !== i && !w.nav.deckStep(i, j))) continue; const p = innen(w, x, z); if (hyp(p[0] - u.x, p[1] - u.z) < 0.02) continue; u.x = p[0]; u.z = p[1]; u.y += clamp(w.nav.deck[w.idx(p[0], p[1])] - u.y, -0.3, 0.3); return; }
}
// Kein Feind auf diesem Stück Mauer: an den eigenen Platz. Steht ein Kamerad im Weg, der schon angekommen ist, tauschen beide die Plätze
function heim(w, u, d, i) {
  if (!u.hu || hyp(u.x - u.hx, u.z - u.hz) <= 0.3) return false; const h = w.idx(u.hx, u.hz), D = umkreis(w, h); if (!D.has(i)) return false; // zu weit oder ein anderes Stück Mauer: alter Weg
  if (i === h) { const dx = u.hx - u.x, dz = u.hz - u.z, l = hyp(dx, dz); if (l > 0.3 && geh(w, u, d, u.hx, u.hz)) return true; return false; } if (schleichen(w, u, d, i, j => D.get(j))) return true;
  for (const c of w.near(u.x, u.z, 1)) if (c !== u && c.vb === u.vb && c.up && !c.o && !c.path && c.hu && !UNITS[c.u].rng && (D.get(w.idx(c.x, c.z)) ?? 99) <= D.get(i)) { const x = c.hx, z = c.hz; if (umkreis(w, w.idx(x, z)).get(i) < D.get(i)) { c.hx = u.hx; c.hz = u.hz; u.hx = x; u.hz = z; break; } }
  ruhig(w, u, 'idle'); return true;
}
// Ein Schritt zur nächsten Kachel mit kleinerem Wert. Steht dort jemand, bleibt der Mann in der Reihe. Nur wenn nebenan eine ganze Bahn frei ist, wechselt er hinüber
function schleichen(w, u, d, i, wert) {
  const N = w.N, v = wert(i), L = []; for (const m of [N, -N, 1, -1]) { const j = i + m, x = wert(j); if (x !== undefined && w.nav.deckStep(i, j) && x <= v) L.push([x - (abs(m) === 1 ? abs(sin(u.yaw)) : abs(cos(u.yaw))) * 0.1, j, x < v]); } L.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [, j, naeher] of L) { const x = j % N + 0.5, z = floor(j / N) + 0.5; if (!naeher && belegt(w, u, x, z, 0.75)) continue; if (geh(w, u, d, x, z)) return true; } return false;
}
const belegt = (w, u, x, z, r) => w.someNear(x, z, r, c => c !== u && c.mil && (c.up || c.lk) && abs(c.y - u.y) < 1);
// A blocked tile center can still leave a clear lane to striking distance.
function approach(w, u, d, i, D) {
  const K = T.ENGE.KRONE, enemy = naechster(w, u, reachOf(d) + K.luft);
  const route = () => schleichen(w, u, d, i, j => D.get(j));
  if (!enemy?.up || enemy.under) return route();
  const tiles = abs(floor(enemy.x) - floor(u.x)) + abs(floor(enemy.z) - floor(u.z));
  if (umkreis(w, i).get(w.idx(enemy.x, enemy.z)) !== tiles) return route();
  if (voll(w, u, enemy)) return false;
  const distance = hyp(enemy.x - u.x, enemy.z - u.z), heading = atan2(enemy.x - u.x, enemy.z - u.z), step = d.spd * K.tempo / 10;
  for (const angle of [heading, heading + PI / 4, heading - PI / 4]) {
    const x = u.x + sin(angle) * step, z = u.z + cos(angle) * step, j = w.idx(x, z);
    if (j !== i && !w.nav.deckStep(i, j)) continue;
    if (floor(x) !== floor(u.x) && floor(z) !== floor(u.z) &&
        (!w.nav.deckStep(i, w.idx(x, u.z)) || !w.nav.deckStep(i, w.idx(u.x, z)))) continue;
    const [nx, nz] = innen(w, x, z);
    if (hyp(enemy.x - nx, enemy.z - nz) < distance && geh(w, u, d, nx, nz, true)) return true;
  }
  return false;
}
function geh(w, u, d, x, z, closing = false) {
  const dx = x - u.x, dz = z - u.z, l = hyp(dx, dz); if (l < 0.02) return false; const s = min(l, d.spd * T.ENGE.KRONE.tempo / 10), nx = u.x + dx / l * s, nz = u.z + dz / l * s, j = w.idx(nx, nz), i = w.idx(u.x, u.z), k = w.nav.deck[j]; if (!(k > NO_DECK) || (j !== i && !w.nav.deckStep(i, j))) return false; // niemand tritt über die Kante
  const K = T.ENGE.KRONE, r = K.leib + (closing || u.anim === 'walk' || u.anim === 'run' ? 0 : K.nach); if (w.someNear(nx, nz, r, c => c !== u && c.mil && (c.up || c.lk) && abs(c.y - u.y) < 1 && (c.x - u.x) * dx + (c.z - u.z) * dz > 0)) return false; // vorn steht einer
  u.x = nx; u.z = nz; u.y += clamp(k - u.y, -0.3, 0.3); if (abs(k - u.y) > 1) u.y = k; u.run = 0; u.yaw += wink(atan2(dx, dz) - u.yaw) * 0.5; u.vt = w.t; setAnim(w, u, d.spd * T.ENGE.KRONE.tempo > 2.15 ? 'run' : 'walk'); return true;
}
// Anstehen: Gesicht zum Feind, Waffe bereit, kein Trippeln
function warten(w, u, D, i) { let b = null, bd = 5; w.forNear(u.x, u.z, 5, e => { if (e.mil && (e.up || e.lk === 2) && w.foe(u.pl, e.pl)) { const q = hyp(e.x - u.x, e.z - u.z); if (q < bd) { bd = q; b = e; } } }); if (b) u.yaw += wink(atan2(b.x - u.x, b.z - u.z) - u.yaw) * 0.3; ruhig(w, u, 'guard'); return true; }
function ruhig(w, u, a) { u.run = 0; if (u.anim !== a && (u.anim === 'walk' || u.anim === 'run' || w.t - u.at > 9)) setAnim(w, u, a); }

// Darf die Mauerwache ohne Befehl den Nahkampf mit t suchen? Nur, wenn sie dafür oben bleibt: t steht auf demselben Stück Mauer oder kommt gerade über die Leiter
function posten(w, u, t) { if (t.up) { const q = umkreis(w, w.idx(t.x, t.z)).get(w.idx(u.x, u.z)); return q !== undefined && q <= lead(u) + 2; } return t.lk === 2 && hyp(t.x - u.x, t.z - u.z) < 1.6 && abs(t.y - u.y) < T.ENGE.KRONE.leiter; }

anschluss('breite', breite); anschluss('rueckhalt', rueckhalt); anschluss('oben', oben); anschluss('posten', posten); anschluss('krone', krone); anschluss('stau', stau); anschluss('notwehr', notwehr); anschluss('ruecken', ruecken); anschluss('vormauer', vormauer); anschluss('beschossen', beschossen);
