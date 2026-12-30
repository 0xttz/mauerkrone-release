// Ringmauer in der Bauweise des Bauherrn. walls.js baut die Kachel wie immer; ist b.stoff gesetzt, uebersetzt der Schreibpuffer
// Stein in den Stoff der Bauweise. So stimmen auch Stufen, Pforten, Schaeden und Schutt, und die Maße bleiben unberuehrt.
// Ein Stoff: farbe(c, lay, c2) -> { c, lay, c2 } und relief(...) statt der vortretenden Quader. Ecksteine entfallen.
import { LAY } from './textures.js';
import { lin } from './kit.js';
import { P } from './palette.js';
import { hash2 } from '../core/rng.js';

const dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const FELDWAND = mix(P.rubble, P.plasterGrey, 0.08); // Feldsteinmauer in Polen, auch fuer polen-burg.js
const FELD = P.rubble, FORM = dim(P.brickDark, 0.92), KAPPE = P.brickDark, DUNKEL = lin('#1a1719'), GLASUR = dim(P.brickDark, 0.42), HEAD = 0.0867, LAGE = 1.3 / 24; // Binderkopf und Ziegellage der Textur BRICK

export function mauerstoffe({ C, IN, E, OUTER }) {
  // ---------- Backstein ----------
  const M = new Map(), out = { c: null, lay: 0, c2: undefined }, setze = (c, lay, c1, l1) => { let m = M.get(c); if (!m) M.set(c, m = new Map()); m.set(lay, [c1, l1]); };
  setze(C.stone, LAY.ASHLAR, P.brick, LAY.BRICK); setze(C.warm, LAY.ASHLAR, P.brick, LAY.BRICK); setze(C.grey, LAY.ASHLAR, P.brickDark, LAY.BRICK); setze(C.deck, LAY.ASHLAR, dim(P.brickDark, 0.92), LAY.BRICK);
  setze(C.low, LAY.RUBBLE, P.brick, LAY.BRICK); setze(C.lowDeck, LAY.COBBLE, dim(P.brickDark, 0.92), LAY.BRICK); setze(C.plinth, LAY.RUBBLE, FELD, LAY.RUBBLE); setze(C.core, LAY.RUBBLE, mix(C.core, P.brickDark, 0.45), LAY.RUBBLE);
  setze(C.cap, LAY.PLAIN, KAPPE, LAY.BRICK); setze(C.stone, LAY.PLAIN, P.brick, LAY.BRICK); setze(C.warm, LAY.PLAIN, P.brickPale, LAY.BRICK); setze(C.plinth, LAY.PLAIN, FELD, LAY.PLAIN);
  const fuge = P.brickPale;
  function farbe(c, lay, c2) {
    if (c === C.cap && c2 === C.moss) { out.c = FELD; out.lay = LAY.RUBBLE; out.c2 = c2; return out; } // Absatz des Sockels bleibt Feldstein
    const q = M.get(c)?.get(lay); out.c = q ? q[0] : c; out.lay = q ? q[1] : lay; out.c2 = c2 === C.warm ? fuge : c2; return out;
  }
  // Spitzbogennische aus sechs Streifen, o = Abstand vor der Mauerflucht
  const BOGEN = [[-1, 0.56], [-0.8, 0.74], [-0.45, 0.9], [0, 1], [0.45, 0.9], [0.8, 0.74], [1, 0.56]];
  function nische(b, s, y, w, h, k, r, blind) { // blind: Bogen der Stadtseite, hinten Backstein im Schatten statt Putz
    const r2 = w / 2, bogen = h * 0.42, X = i => s + BOGEN[i][0] * r2, Y = i => y + h - bogen + bogen * (BOGEN[i][1] - 0.56) / 0.44, g = 0.52 + 0.2 * r, putz = mix(P.plaster, P.plasterGrey, r);
    blind ? b.col(P.brickDark, LAY.BRICK, dim(P.brickDark, 0.7)).k(k * 0.62, k * 0.62, k * 0.44, k * 0.44).a(1) : b.col(putz, LAY.PLASTER, dim(putz, 0.62)).k(k * g * 1.05).a(1); for (let i = 0; i < 6; i++) { b.m(0.7, 0.7, 0, 0); b.fq(X(i), y, IN + 0.006, X(i + 1), y, IN + 0.006, X(i + 1), Y(i + 1), IN + 0.006, X(i), Y(i), IN + 0.006); } b.m(0);
    if (!blind) for (let i = 0; i < 2; i++) { const e = s + r2 * (1.3 * hash2(i, r * 97, 311) - 0.65), t = y + h * (0.42 + 0.2 * hash2(i, r * 89, 313)), l = h * 0.32, f = 0.014 + 0.014 * r; b.col(dim(putz, 0.7), LAY.PLASTER).k(k * g); b.fq(e - f * 0.4, t - l, IN + 0.0085, e + f * 0.4, t - l, IN + 0.0085, e + f, t, IN + 0.0085, e - f, t, IN + 0.0085); }
    if (!blind && r > 0.35) { const q = r > 0.68 ? 1 : -1, a = s + q * r2, e = s + q * r2 * (0.1 + 0.5 * r), u = y + h * 0.04, t = y + h * (0.16 + 0.2 * r), f = [a, u, e, u + 0.03, (a + e) / 2, t, a, t + 0.05]; b.col(P.brick, LAY.BRICK).k(k * 0.86); q < 0 ? b.fq(f[0], f[1], IN + 0.0105, f[2], f[3], IN + 0.0105, f[4], f[5], IN + 0.0105, f[6], f[7], IN + 0.0105) : b.fq(f[2], f[3], IN + 0.0105, f[0], f[1], IN + 0.0105, f[6], f[7], IN + 0.0105, f[4], f[5], IN + 0.0105); }
    // Gewaende aus dunklem Formstein: Seiten und Bogen als vorstehende Leisten
    const t = 0.05, o = IN + 0.034; b.col(FORM, LAY.BRICK).k(k).a(0.95, 1); b.fb(s - r2 - t, s - r2, y, Y(0), IN, o, 1 | 4 | 8); b.fb(s + r2, s + r2 + t, y, Y(6), IN, o, 1 | 4 | 8);
    for (let i = 0; i < 6; i++) { const A = v => s + BOGEN[v][0] * (r2 + t), B = v => Y(v) + t * (0.35 + 0.75 * (1 - Math.abs(BOGEN[v][0]))); b.fq(X(i), Y(i), o, X(i + 1), Y(i + 1), o, A(i + 1), B(i + 1), o, A(i), B(i), o); b.fq(A(i), B(i), o, A(i + 1), B(i + 1), o, A(i + 1), B(i + 1), IN, A(i), B(i), IN); }
    b.fb(s - r2 - t, s + r2 + t, y - 0.045, y, IN, o + 0.02, 1 | 4 | 8 | 16);
  }
  // stadt: Danzig. Aussen Zahnfries und glasierte Baender statt Putz und Rauten, zur Stadt hin eine Reihe Blendbogen
  const relief = stadt => function (V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) {
    b.grain = -1; b.m(0); const k = (kl + kr) / 2, aussen = e === OUTER, sg = b.rx || b.rz, u = b.rx ? x : z, l = lo < -0.6 ? -0.5 : lo - 0.03, r = hi > 0.6 ? 0.5 : hi + 0.03, steht = (a, c, p, q) => !frei || frei(a, c, p, q), eben = lo < -0.6 && hi > 0.6;
    // Feldsteine greifen verschieden hoch in den Backstein
    for (let s = l, j = 0; s < r - 0.02; j++) { const h = hash2(x * 13 + j, z * 7 + d, 301), f = hash2(j, x * 3 + z * 5 + d, 303); let c = Math.min(r, s + 0.17 + 0.2 * h); if (r - c < 0.12) c = r; const t = y0 - 0.035 + (f > 0.3 ? 0.04 + 0.15 * f : 0.02); if (steht(s, c, y0, t)) { b.col(mix(FELD, P.stoneWarm, 0.3 * h), LAY.RUBBLE).k(k * (0.72 + 0.2 * f)).a(0.88, 0.96); b.fq(s + 0.008, y0 - 0.12, IN + 0.012, c - 0.008, y0 - 0.12, IN + 0.012, c - 0.02 - 0.03 * h, t - 0.03 * f, IN + 0.012, s + 0.02 + 0.03 * f, t, IN + 0.012); } s = c; }
    if (aussen) { // helles Putzband mit Konsolen unter dem Gesims, laeuft auf Hoehe der Turmfriese weiter
      const a = y1 - 0.24, c = y1 - 0.02; if (stadt) { if (steht(l, r, a, c)) { b.col(GLASUR, LAY.BRICK).k(k).a(1); for (const v of [a, c - 0.045]) b.fb(l, r, v, v + 0.045, IN, IN + 0.026, 1 | 4 | 8); b.col(FORM, LAY.BRICK).k(k); for (let i = 0; i < 5; i++) { const s = l + (r - l) * (i + 0.5) / 5; b.fb(s - 0.05, s + 0.05, a + 0.045, c - 0.045, IN, IN + 0.05, 1 | 4 | 8); } } } else if (steht(l, r, a, c)) { b.col(P.plasterGrey, LAY.PLASTER).k(k * 0.62, k * 0.62, k * 0.5, k * 0.5).a(1); b.fq(l, a, IN + 0.01, r, a, IN + 0.01, r, c, IN + 0.01, l, c, IN + 0.01); b.col(FORM, LAY.BRICK).k(k); const n = 4; for (let i = 0; i < n; i++) { const s = l + (r - l) * (i + 0.5) / n; b.fb(s - 0.045, s + 0.045, a + 0.05, c + 0.02, IN, IN + 0.07, 1 | 4 | 8 | 32); } } y1 = a;
    }
    const H = y1 - y0, m = ((u % 6) + 6) % 6, z0 = Math.floor((u + d * 3) / 6); if (!eben || H < 1.2) return;
    if (stadt) {
      if (!aussen) { const h = Math.min(1.9, H - 0.24), y = y0 + 0.12; if (steht(-0.42, 0.42, y - 0.05, y + h + 0.06)) nische(b, 0, y, 0.7, h, k, 0, true); return; }
      const v = (Math.round((y0 + H * 0.52) / LAGE)) * LAGE; b.col(GLASUR, LAY.BRICK).k(k).a(1); for (const q of [v, v + LAGE * 4]) if (steht(-0.5, 0.5, q, q + LAGE)) b.fq(-0.5, q, IN + 0.007, 0.5, q, IN + 0.007, 0.5, q + LAGE, IN + 0.007, -0.5, q + LAGE, IN + 0.007);
      const u0 = v + LAGE * 7; if ((m === 1 || m === 4) && u0 + 0.6 < y1 && steht(-0.16, 0.16, u0 - 0.05, u0 + 0.6)) { b.col(FORM, LAY.BRICK).k(k); b.fb(-0.1, 0.1, u0, u0 + 0.58, IN, IN + 0.02, 1 | 4 | 8 | 16); b.col(DUNKEL, LAY.PLAIN).k(0.8); b.fq(-0.035, u0 + 0.07, IN + 0.023, 0.035, u0 + 0.07, IN + 0.023, 0.035, u0 + 0.51, IN + 0.023, -0.035, u0 + 0.51, IN + 0.023); } return;
    }
    if (aussen && (m === 4 || m === 0)) { // Pfeiler stehen bei 2, die Nischen spiegelgleich dazwischen
       const h = Math.min(1.35, H - 0.5), y = y1 - 0.16 - h; if (steht(-0.32, 0.32, y - 0.1, y1)) { nische(b, 0, y, 0.44, h, k, hash2(x, z * 3 + d, 307)); if (m ? z0 & 1 : !(z0 & 1)) { b.col(FORM, LAY.BRICK).k(k); b.fb(-0.09, 0.09, y + 0.3, y + 0.86, IN, IN + 0.02, 1 | 4 | 8 | 16); b.col(DUNKEL, LAY.PLAIN).k(0.8); b.fq(-0.035, y + 0.36, IN + 0.023, 0.035, y + 0.36, IN + 0.023, 0.035, y + 0.8, IN + 0.023, -0.035, y + 0.8, IN + 0.023); } } return; }
    // Rautenmuster aus dunkel gebrannten Bindern, liegt genau im Raster der Ziegeltextur und laeuft ueber Kachelgrenzen
    const c0 = b.rx ? b.cx : b.cz, P2 = 12, j0 = Math.ceil(y0 / LAGE + 2), j1 = Math.floor(y1 / LAGE - 2), mitte = Math.round((j0 + j1) / 2), R = Math.min(11, (j1 - j0) >> 1); if (!aussen || hash2(z0, b.rx ? z : x, 309) < 0.35) return;
    b.col(dim(P.brickDark, 0.5), LAY.BRICK).a(1); for (let j = mitte - R; j <= mitte + R; j++) { const v = Math.abs(j - mitte); for (const q of [v, -v]) { const n0 = Math.ceil(((c0 - 0.5) / HEAD - q) / (2 * P2)), w = (n0 * 2 * P2 + q) * HEAD; if (w >= c0 + 0.5 || w < c0 - 0.5) continue; const s = (w - c0) * sg, a = Math.max(-0.5, s - HEAD * 0.46), c = Math.min(0.5, s + HEAD * 0.46), y = j * LAGE; if (c - a < 0.03 || !steht(a, c, y, y + LAGE)) continue; b.k(k * (0.85 + 0.3 * hash2(j, n0 + z0, 315))); b.fq(a, y + 0.006, IN + 0.003, c, y + 0.006, IN + 0.003, c, y + LAGE - 0.006, IN + 0.003, a, y + LAGE - 0.006, IN + 0.003); if (!v) break; } }
  }
  // ---------- Polen: Feldstein mit Ausgleichslagen und Zinnenplatten aus Backstein ----------
  const F = new Map([[C.stone, FELDWAND], [C.warm, mix(FELDWAND, P.stoneWarm, 0.4)], [C.grey, dim(FELDWAND, 0.86)], [C.low, FELDWAND], [C.plinth, dim(FELD, 0.86)]]), o2 = { c: null, lay: 0, c2: undefined };
  function feldfarbe(c, lay, c2) {
    o2.c2 = c2 === C.warm ? P.stoneWarm : c2; if (c === C.cap && c2 === C.moss) { o2.c = FELD; o2.lay = LAY.RUBBLE; return o2; } if (c === C.cap && lay === LAY.PLAIN) { o2.c = KAPPE; o2.lay = LAY.BRICK; return o2; }
    if (c === C.deck && lay === LAY.ASHLAR) { o2.c = dim(FELDWAND, 0.8); o2.lay = LAY.COBBLE; return o2; } const q = F.get(c); o2.c = q || c; o2.lay = q && lay === LAY.ASHLAR ? LAY.RUBBLE : lay; return o2;
  }
  function feldrelief(V, b, x, z, d, e, frei, y0, y1, lo, hi, kl, kr) {
    b.grain = -1; b.m(0); const k = (kl + kr) / 2, aussen = e === OUTER, u = b.rx ? x : z, l = lo < -0.6 ? -0.5 : lo - 0.03, r = hi > 0.6 ? 0.5 : hi + 0.03, steht = (a, c, p, q) => !frei || frei(a, c, p, q), H = y1 - y0, m = ((u % 6) + 6) % 6, h = i => hash2(x * 11 + i, z * 7 + d, 317);
    const lage = (y, n, vor, f = 1) => { if (steht(l, r, y, y + LAGE * n)) { b.col(P.brick, LAY.BRICK, FORM).k(k * f).a(1); vor ? b.fb(l, r, y, y + LAGE * n, IN, IN + vor, 1 | 4 | 8 | 16) : b.fq(l, y, IN + 0.008, r, y, IN + 0.008, r, y + LAGE * n, IN + 0.008, l, y + LAGE * n, IN + 0.008); } };
    if (aussen) lage(y1 - 0.02 - LAGE * 3, 3, 0.03); if (H < 1.2) return; const mitte = Math.round((y0 + H * 0.5) / LAGE) * LAGE; lage(mitte, 2, 0, 0.95); if (lo > -0.6 || hi < 0.6) return;
    if (aussen && m === 2) return; // dort steht der Pfeiler
    const u0 = mitte + LAGE * 5; if (aussen && (m === 0 || m === 4) && u0 + 0.62 < y1 - 0.18 && steht(-0.2, 0.2, u0 - 0.05, u0 + 0.62)) { b.col(FORM, LAY.BRICK).k(k).a(1); b.fb(-0.14, 0.14, u0, u0 + 0.6, IN, IN + 0.024, 1 | 4 | 8 | 16); b.col(DUNKEL, LAY.PLAIN).k(0.8); b.fq(-0.035, u0 + 0.08, IN + 0.027, 0.035, u0 + 0.08, IN + 0.027, 0.035, u0 + 0.52, IN + 0.027, -0.035, u0 + 0.52, IN + 0.027); return; }
    if (h(21) < 0.3) { const s = -0.2 + 0.4 * h(22), w = 0.16 + 0.12 * h(23), y = y0 + 0.4 + (H * 0.5 - 0.8) * h(24), n = 3 + Math.floor(4 * h(25)); for (let i = 0; i < n; i++) { const g = w * (0.6 + 0.4 * h(30 + i)), yy = y + LAGE * i; if (steht(s - g, s + g, yy, yy + LAGE)) { b.col(P.brickPale, LAY.BRICK).k(k * 0.9).a(1); b.fq(s - g, yy, IN + 0.009, s + g, yy, IN + 0.009, s + g, yy + LAGE, IN + 0.009, s - g, yy + LAGE, IN + 0.009); } } } // geflickte Stelle
  }
  void E; return { orden: { id: 'backstein', farbe, relief: relief(false) }, danzig: { id: 'backstein', farbe, relief: relief(true) }, polen: { id: 'feldstein', farbe: feldfarbe, relief: feldrelief } };
}

// Schutt gefallener Mauern und Bauten (bresche.js): Brocken im Ziegelverband, dazwischen Feldstein aus dem Kern.
// farbe(c, lay) -> [c, lay], splitt = Haut des Bergs, bruch = frische Bruchseite, wand = stehen gebliebene Aussenwand
export function schuttstoffe(C) {
  const M = new Map([[C.stone, [P.brick, LAY.BRICK]], [C.warm, [P.brickPale, LAY.BRICK]], [C.grey, [P.brickDark, LAY.BRICK]], [C.cap, [dim(P.brickDark, 0.92), LAY.BRICK]], [C.pale, [P.brickPale, LAY.PLAIN]], [C.core, [mix(C.core, P.brickDark, 0.35), LAY.PLAIN]], [C.plinth, [FELD, LAY.PLAIN]], [C.ziegel, [dim(P.tileOld, 0.62), LAY.TILE]]]), out = [null, 0];
  const farbe = (c, lay) => { const q = lay === LAY.CLOTH ? null : M.get(c); out[0] = q ? q[0] : c; out[1] = q && lay !== LAY.RUBBLE ? q[1] : lay; return out; }, backstein = { farbe, splitt: mix(P.brick, C.pale, 0.3), bruch: mix(P.brickPale, C.pale, 0.25), wand: P.brick, dunkel: P.brickDark };
  const N = new Map([[C.stone, FELDWAND], [C.warm, mix(FELDWAND, P.stoneWarm, 0.4)], [C.grey, dim(FELDWAND, 0.86)], [C.plinth, dim(FELD, 0.86)]]), aus = [null, 0];
  const feld = { farbe(c, lay) { const q = lay === LAY.CLOTH ? null : N.get(c); aus[0] = q || (c === C.cap ? KAPPE : c === C.ziegel ? P.shingle : c); aus[1] = c === C.cap ? LAY.BRICK : c === C.ziegel ? LAY.SHINGLE : q && lay === LAY.ASHLAR ? LAY.RUBBLE : lay; return aus; }, splitt: mix(FELDWAND, C.pale, 0.3), bruch: mix(FELDWAND, C.pale, 0.4), wand: FELDWAND, dunkel: dim(FELDWAND, 0.8) };
  return { orden: backstein, danzig: backstein, polen: feld };
}
