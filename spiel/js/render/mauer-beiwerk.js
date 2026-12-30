// Woran man sieht, dass an der Ringmauer über Jahrzehnte gebaut wurde: Baufuge zwischen zwei Abschnitten, Hurde vor den Zinnen, Strebepfeiler.
// walls.js ruft beiwerk() nach jeder Kachel der Ringmauer auf, im selben Kantenrahmen (s längs, y Höhe, o nach außen). Welche Kachel was trägt, sagt js/sim/mauerwuchs.js.
// Alles aus wenigen Flächen: im Mittel unter zwanzig Dreiecke je Kachel.
import { LAY } from './textures.js';
import { P } from './palette.js';
import { hash2 } from '../core/rng.js';
import { vnoise } from '../core/noise.js';

const { min, max } = Math, kl01 = v => max(0, min(1, v)), CONN = 0, INNER = 1, OUTER = 2, DOCK = 4; // Kantenarten wie in walls.js
const TIEF = 0.34, HOCH = 0.72, JEDE = 3; // Strebepfeiler: Vorsprung, Anteil der Mauerhöhe, Abstand in Kacheln
const VOR = 0.5, BODEN = 0.1, OBEN = 1.1, LUKE = [0.6, 0.74]; // Hurde: Überstand, Dielen und Oberkante über dem Wehrgang, Schlitz für die Schützen

// Haut der Bauabschnitte (haut in js/sim/mauerwuchs.js), Aufbau wie ein Stoff in mauer-orden.js: Der Schreibpuffer übersetzt Quader, alle Maße bleiben. Die Mauerfläche kommt in zwei Bändern: unten mit C.moss als zweiter Farbe, oben und an den Zinnen mit C.warm
// relief() zeichnet knapp vor der Flucht und gibt zurück, ab welcher Höhe walls.js seine vortretenden Quader setzen soll (nichts = keine)
export function mauerhaut({ C, IN, GAP }) {
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), M = new Map([[C.stone, mix(C.stone, C.plinth, 0.12)], [C.warm, mix(C.warm, C.stone, 0.4)], [C.grey, C.grey]]), KALK = mix(P.plaster, P.plasterGrey, 0.35), ALT = mix(KALK, P.plasterOchre, 0.55), URALT = mix(C.stone, C.plinth, 0.42), out = { c: null, lay: 0, c2: undefined }, O = IN + 0.008;
  const setz = (c, lay, c2) => { out.c = c; out.lay = lay; out.c2 = c2; return out; }, stein = (c, lay, c2) => { const q = lay === LAY.ASHLAR && M.get(c); return q ? setz(q, LAY.RUBBLE, c2) : setz(c, lay, c2); };
  const naht = (V, x, z, e, y0) => { const T = V.topOf(z * V.N + x), p = y0 - 0.08; return p + 0.1 < T - 1.15 ? T - 1.15 : (T - (e === OUTER ? 0.29 : 0.16) + p) / 2; }; // hier wechseln die beiden Bänder, gerechnet wie in stoneTile()
  // Abgleichlagen: Alle halbe Mannshöhe zog der Maurer eine Lage flacher Steine ein
  const lagen = (b, x, z, frei, y0, y1, l, r, k) => { for (let y = Math.ceil((y0 + 0.12) / 0.62) * 0.62, n = 0; y < y1 - 0.1 && n < 5; y += 0.62, n++) { const h = 0.075 + 0.02 * hash2(Math.round(y * 9), 3, 891); if (frei && !frei(l, r, y, y + h)) continue; b.col(C.cap, LAY.PLAIN).k(k * (0.84 + 0.12 * hash2(x + z * 3, n, 893))).a(0.94, 1); b.fq(l, y, O, r, y, O, r, y + h, O, l, y + h, O); } };
  const kante = lo => max(lo, -0.5), ende = hi => min(hi, 0.5), steht = (frei, a, c, y0, y1) => !frei || frei(a, c, y0, y1);
  return [null,
    { id: 'bruchstein', ecken: true, farbe: stein, relief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) { const l = kante(lo), r = ende(hi); b.grain = -1; b.m(0); if (r - l > 0.2) lagen(b, x, z, frei, y0, y1, l, r, (kl + kr) / 2); } },
    // Kalkputz hält oben unter Gesims und Zinnen am längsten. Unten frisst ihn die Nässe weg, der Rand franst aus, stellenweise ist er bis unter die Zinnen abgefallen, dazu einzelne Löcher
    { id: 'kalkputz', ecken: true, farbe: (c, lay, c2) => (c === C.stone && lay === LAY.ASHLAR && c2 && c2 !== C.moss ? setz(KALK, LAY.PLASTER, c2 === C.warm ? ALT : c2) : c === C.stone && lay === LAY.ASHLAR ? setz(URALT, LAY.RUBBLE, c2) : stein(c, lay, c2)),
      relief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) {
        const l = kante(lo), r = ende(hi), k = (kl + kr) / 2, ym = naht(V, x, z, e, y0), H = y1 - y0, g = b.rx || b.rz, u0 = b.rx ? b.cx : b.cz, R = (b.rx ? z : x) * 3 + d, N = 4; b.grain = -1; b.m(0); if (r - l < 0.2) return;
        const rand = s => { const u = u0 + g * s, f = kl01((vnoise(u * 0.23, R * 7.3, 901) - 0.56) * 3.6); return y0 + H * min(0.96, max(0.02, 0.04 + 0.26 * vnoise(u * 0.7, R * 5.1, 903) + 0.62 * f + 0.2 * (vnoise(u * 2.6, R * 3.7, 907) - 0.5))); }, putz = () => b.col(C.stone, LAY.ASHLAR, C.warm).a(0.95, 1), roh = f => b.col(C.stone, LAY.ASHLAR).k(k * f).a(0.88, 0.96);
        for (let q = 0; q < N; q++) { const a = l + (r - l) * q / N, c = l + (r - l) * (q + 1) / N, p = rand(a), t = rand(c); // unter der Naht hängt der Putz herab, über ihr liegt der Stein frei
          if (min(p, t) < ym - 0.01 && steht(frei, a, c, min(p, t), ym)) { putz().k(k * 0.93, k * 0.93, k * 1.03, k * 1.03).m(0.5, 0.5, 0.15, 0.15); b.fq(a, min(p, ym), O, c, min(t, ym), O, c, ym + 0.01, O, a, ym + 0.01, O); }
          if (max(p, t) > ym + 0.01 && steht(frei, a, c, ym, max(p, t))) { roh(0.97); b.fq(a, ym - 0.01, O, c, ym - 0.01, O, c, max(t, ym), O, a, max(p, ym), O); } }
        const h = n => hash2(x * 5 + n, z * 7 + d, 905), v = 0.07 + 0.24 * h(1) * h(1), w = v * (0.55 + 0.7 * h(2)), s = l + v + (r - l - 2 * v) * h(3), y = rand(s) + w + 0.12 + (y1 - 0.1 - w - rand(s) - w - 0.12) * h(4); b.m(0); if (h(0) > 0.42 || y + w > y1 - 0.02 || y - w < rand(s) + 0.05 || !steht(frei, s - v, s + v, y - w, y + w)) return;
        const E = [0, 1, 2, 3, 4, 5].map(n => { const a = (n + 0.7 * h(6 + n)) * 1.0472, m = 0.6 + 0.5 * h(12 + n); return [s + Math.cos(a) * v * m, y + Math.sin(a) * w * m]; }), o = O + 0.004; roh(0.82 + 0.14 * h(5)); for (const [A, B, D, F] of [[0, 1, 2, 3], [0, 3, 4, 5]]) b.fq(...E[A], o, ...E[B], o, ...E[D], o, ...E[F], o);
      } },
    // Aufgestockt: unten die alte Mauer aus Bruchstein, ihre Zinnen stecken noch in der neuen aus Quadern
    { id: 'aufgestockt', ecken: true, farbe: (c, lay, c2) => (c === C.stone && c2 === C.moss ? setz(URALT, LAY.RUBBLE, c2) : setz(c, lay, c2)),
      relief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) {
        const l = kante(lo), r = ende(hi), k = (kl + kr) / 2, y = naht(V, x, z, e, y0), t = min(y + 0.42, y1 - 0.12), o = O + 0.004, flach = (a, c, u) => { b.col(C.cap, LAY.PLAIN).k(k * 0.9).a(0.95, 1); b.fq(a, u, o, c, u, o, c, u + 0.055, o, a, u + 0.055, o); }; b.grain = -1; b.m(0); if (r - l < 0.2) return y1; lagen(b, x, z, frei, y0, y - 0.1, l, r, k); if (t < y + 0.2) return y1;
        for (const [a, c] of [[l, -GAP], [GAP, r]]) if (c - a > 0.08 && steht(frei, a, c, y - 0.01, t + 0.055)) { b.col(C.stone, LAY.ASHLAR, C.moss).k(k * 0.98).a(1).m(0); b.fq(a, y - 0.01, o, c, y - 0.01, o, c, t, o, a, t, o); flach(a, c, t); } if (l < -GAP && r > GAP && (!frei || frei(-GAP, GAP, y - 0.05, y))) flach(-GAP, GAP, y - 0.05); return y + 0.05;
      } }];
}

export function beiwerk({ C, E, G, TN, IN, DX, DZ, end, rowTop, footing }) {
  // Naht zweier Bauabschnitte: Der ältere endet mit Eckquadern, der jüngere stößt stumpf daran
  function fuge(b, y0, y1, k) {
    const e = 0.5; let n = 0; b.grain = -1; b.col(C.core, LAY.PLAIN).k(k * 0.62).a(0.9); b.fq(e - 0.01, y0, IN + 0.0125, e + 0.008, y0, IN + 0.0125, e + 0.008, y1, IN + 0.0125, e - 0.01, y1, IN + 0.0125);
    for (let y = y0; y < y1 - 0.06; n++) { let t = min(rowTop(y), y1); if (y1 - t < 0.08) t = y1; const l = n & 1 ? 0.34 : 0.2, h = k * (1 + 0.14 * hash2(n, Math.round(b.cx + b.cz), 71)); b.col(C.cap, LAY.PLAIN).k(h).a(0.94, 1); b.fq(e - l, y + 0.008, IN + 0.012, e - 0.016, y + 0.008, IN + 0.012, e - 0.016, t - 0.008, IN + 0.012, e - l, t - 0.008, IN + 0.012); y = t; }
  }
  // Strebepfeiler auf der Kachelgrenze: dort steht keine Leiter. Fuß aus Feldstein, oben eine schräge Abdeckung
  function strebe(V, b, g, H, k) {
    const s = 0.5, w = 0.21, f = 0.27, y = g + 0.5, yb = g + H * HOCH - 0.42, yt = g + H * HOCH, o = IN + TIEF, p = o + 0.07, bottom = min(g - 0.3, footing(V, b, s - f, s + f, p)); b.grain = -1;
    b.col(C.plinth, LAY.RUBBLE).k(k * 0.94, k * 0.94, k, k).a(0.55, 0.9); b.fq(s - f, bottom, p, s + f, bottom, p, s + w, y, o, s - w, y, o); b.fq(s - f, bottom, IN, s - f, bottom, p, s - w, y, o, s - w, y, IN); b.fq(s + f, bottom, p, s + f, bottom, IN, s + w, y, IN, s + w, y, o);
    b.col(C.stone, LAY.ASHLAR).k(k * 1.02).a(0.86, 1); b.fq(s - w, y, o, s + w, y, o, s + w, yb, o, s - w, yb, o); b.k(k * 0.94); b.fq(s - w, y, IN, s - w, y, o, s - w, yb, o, s - w, yt, IN); b.fq(s + w, y, o, s + w, y, IN, s + w, yt, IN, s + w, yb, o);
    const v = 0.035; b.col(C.cap, LAY.PLAIN).k(k * 1.08).a(1); b.fq(s - w - v, yb, o + v, s + w + v, yb, o + v, s + w + v, yt + 0.04, IN, s - w - v, yt + 0.04, IN); b.k(k * 0.8); b.fq(s - w - v, yb - 0.06, o + v, s + w + v, yb - 0.06, o + v, s + w + v, yb, o + v, s - w - v, yb, o + v);
  }
  // Hurde: Bretterwehr auf Kragbalken vor den Zinnen, oben offen. Man tritt durch die Zinnenlücke hinaus. zu: 1 links, 2 rechts geschlossen. auf = von Stürmenden aufgerissen oder zerschossen
  function hurde(b, x, z, d, T, el, er, k, zu, auf) {
    const s0 = o => -0.5 + el.c * o - el.x, s1 = o => 0.5 - er.c * o + er.x, al = b.rx ? 0 : 2, qu = b.rx ? 2 : 0, y0 = T + BODEN, y1 = T + OBEN, h = n => hash2(x * 7 + n, z * 5 + d, 881), brett = (a, c, u, o, t, f = 1) => { b.col(h(t * 9 + a * 7) > 0.55 ? C.boardGrey : C.board, LAY.PLANKS).k(k * f * (0.8 + 0.34 * h(t * 5 + a * 11))).a(0.9, 1); b.grain = 1; b.fq(a, u, VOR, c, u, VOR, c, o, VOR, a, o, VOR); b.k(k * 0.62); b.fq(c, u, VOR - 0.045, a, u, VOR - 0.045, a, o, VOR - 0.045, c, o, VOR - 0.045); b.k(k * 1.1); b.fq(a, o, VOR, c, o, VOR, c, o, VOR - 0.045, a, o, VOR - 0.045); };
    // Kragbalken und Strebe auf der Kachelgrenze rechts, am linken Ende der Hurde auch links
    for (const s of zu & 1 ? [-0.46, 0.5] : [0.5]) {
      if (s > 0 && zu & 2) { if (er.c < 0) continue; } const e = s > 0 && zu & 2 ? 0.46 : s; b.grain = qu; b.col(C.beam, LAY.TIMBER).k(k).a(0.75, 0.9); b.fb(e - 0.05, e + 0.05, T - 0.02, y0 - 0.02, IN, VOR + 0.07, 1 | 4 | 8);
      b.grain = 1; b.k(k * 0.92); for (const q of [-0.04, 0.04]) q < 0 ? b.fq(e + q, T - 0.8, IN, e + q, T - 0.68, IN + 0.02, e + q, T - 0.02, VOR - 0.03, e + q, T - 0.02, VOR - 0.17) : b.fq(e + q, T - 0.68, IN + 0.02, e + q, T - 0.8, IN, e + q, T - 0.02, VOR - 0.17, e + q, T - 0.02, VOR - 0.03); b.fq(e - 0.04, T - 0.68, IN + 0.02, e + 0.04, T - 0.68, IN + 0.02, e + 0.04, T - 0.02, VOR - 0.03, e - 0.04, T - 0.02, VOR - 0.03);
      if (!auf) { b.col(C.beam, LAY.TIMBER).k(k * 1.06).a(0.9, 1); b.fb(e - 0.04, e + 0.04, y0, y1 + 0.16, VOR - 0.11, VOR - 0.03, 1 | 2 | 4 | 8 | 16); }
    }
    if (auf) { for (const s of [-0.4, 0.42]) if (h(s * 30) > 0.35) brett(s - 0.09, s + 0.09, T - 0.02, y0 + 0.2 + 0.3 * h(s * 40), 3); return; } // nur Reste an den Rändern: hier steigt jemand über
    b.grain = al; b.col(C.board, LAY.PLANKS).k(k * 0.8).a(0.7); b.fq(s0(VOR), y0, VOR, s1(VOR), y0, VOR, s1(0), y0, -0.01, s0(0), y0, -0.01);
    const L = s0(VOR), R = s1(VOR), a = max(L, -0.25), c = min(R, 0.25), hh = n => y1 - 0.09 * h(n + 20); brett(L, a - 0.006, T - 0.04, hh(1), 1); brett(c + 0.006, R, T - 0.04, hh(2), 2); brett(a, c, T - 0.04, T + LUKE[0], 4); brett(a, c, T + LUKE[1], hh(3), 5, 0.94);
    b.grain = al; b.col(C.beam, LAY.TIMBER).k(k * 1.04).a(1); b.fq(L, y1 + 0.06, VOR - 0.03, R, y1 + 0.06, VOR - 0.03, R, y1 + 0.13, VOR - 0.03, L, y1 + 0.13, VOR - 0.03); b.fq(L, y1 + 0.13, VOR - 0.03, R, y1 + 0.13, VOR - 0.03, R, y1 + 0.13, VOR - 0.1, L, y1 + 0.13, VOR - 0.1); // Holm
    for (const [q, s] of [[1, L], [2, R]]) if (zu & q) { b.col(C.board, LAY.PLANKS).k(k * 0.86).a(0.85, 1); b.grain = 1; const p = q === 1 ? [0, VOR] : [VOR, 0]; b.fq(s, T - 0.04, p[0], s, T - 0.04, p[1], s, y1 - 0.03, p[1], s, y1 - 0.03, p[0]); b.fq(s, T - 0.04, p[1], s, T - 0.04, p[0], s, y1 - 0.03, p[0], s, y1 - 0.03, p[1]); } // Stirnseite
  }

  return function beiwerk(V, b, x, z, i, A, st) {
    const w = V.world, T = V.topOf(i), cx = x + 0.5, cz = z + 0.5, bei = d => i + DX[d] + DZ[d] * V.N, mauer = j => w.wk[j] === 3, gleich = (j, d) => mauer(j) && ((V.cls[j] >> (4 * d)) & 15) === E[d]; b.w(0, 0, 0, 0); b.m(0);
    for (let d = 0; d < 4; d++) {
      const e = E[d]; if (e !== OUTER && e !== INNER) continue; const L = (d + 3) & 3, R = (d + 1) & 3, k = (TN[d] + TN[R]) / 2, jr = bei(R), jl = bei(L), weiter = E[R] === CONN && gleich(jr, d); b.frame(cx, cz, d);
      const B = weiter && st < 2 ? V.abschnitt(jr) : null, g = G[R]; if (B && B.nr !== A.nr) fuge(b, g + 0.62, min(T, V.topOf(jr)) - (e === OUTER ? 0.34 : 0.16), k); if (e !== OUTER) continue;
      if (A.strebe && B?.nr === A.nr && ((((b.rx ? x : z) + (b.rx + b.rz < 0 ? 0 : 1)) % JEDE) + JEDE) % JEDE === 0 && w.moat[bei(d)] !== 2) strebe(V, b, g, min(T, V.topOf(jr)) - g, TN[R]);
      if (!A.hurde || V.ohneHurde?.(i) || st > 1 || !((E[L] === CONN || E[L] === DOCK || E[L] === OUTER) && (E[R] === CONN || E[R] === DOCK || E[R] === OUTER))) continue; const el = end(V, x, z, d, L, T), er = end(V, x, z, d, R, T), haelt = (j, q) => E[q] === CONN && gleich(j, d) && V.abschnitt(j)?.hurde && !V.ohneHurde?.(j) && Math.abs(V.topOf(j) - T) < 0.3 && V.stage(j) < 2; if (el.c > 0 && er.c > 0) continue; if (!haelt(jl, L) && !haelt(jr, R) && el.c >= 0 && er.c >= 0) continue; // ein einzelnes Brett an der Mauer sähe verloren aus
      const links = haelt(jl, L) || (E[L] === OUTER && el.c < 0) || el.c > 0, rechts = haelt(jr, R) || (E[R] === OUTER && er.c < 0) || er.c > 0; hurde(b, x, z, d, T, el, er, k, (links ? 0 : 1) | (rechts ? 0 : 2), V.offen(i) || st === 1);
    }
    b.grain = -1;
  };
}
