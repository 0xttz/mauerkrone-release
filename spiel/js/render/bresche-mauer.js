// Mauerschäden: drei Stufen mit echter Geometrie, Bruchkanten neben einer Bresche, geknickte Palisaden und die Lage des Bohlwerks in einer geflickten Bresche.
// walls.js ruft hier an und leiht Werkzeuge und Zwischenspeicher (K). Kein eigenes Netz: alles landet im selben Blockpuffer.
//
// Eine beschädigte Mauer ist ein Riegel aus Steinlagen. Jede Lage besteht aus Zellen, meist genau den Quadern, die auch die Textur zeigt. Eine Zelle ist zwischen zwei Tiefen massiv (F vorn, B hinten, von der Außenflucht nach innen gemessen).
// Leibungen zwischen ungleichen Nachbarn und Absätze zwischen ungleichen Lagen schließen jede Lücke: Egal was fehlt, nirgends schaut man ins Hohle.
// Was fehlt, steht in Merkmalen (merk): Scharte in der Krone, Nester in der Verblendung, Durchbrüche. Sie gehören einer Kachel, gelten in Weltmaß und werden von den Nachbarn mitgelesen. Darum passt jede Naht.
import { hash2 } from '../core/rng.js';
import { LAY } from './textures.js';
import { bohlwerk } from './bresche-bohlwerk.js';

const { abs, min, max, floor, ceil, round, sin, cos, sqrt } = Math, CONN = 0, INNER = 1, OUTER = 2, RAW = 3, DOCK = 4, PLAIN = 5; // Kantenarten wie in walls.js
const TH = 0.8, BAND = 0.34, HL = 0.27, BL = 0.37, UE = 0.0015, CN = 28, LN = 46; // Dicke zwischen den Fluchten, Tiefe des Riegels an Ecken, Lagenhöhe und Steinlänge der niedrigen Mauer, Überlappung gegen Haarrisse, Platz für Zellen je Lage und Lagen

// K = Werkzeuge und Maße einer Mauerart (Feldstein in walls.js, Backstein in mauer-orden.js). Hier nichts fest aus walls.js holen, sonst reißt die zweite Art falsch
export function schaden(K) {
  const { C, ZINNE, E, EX, G, TN, TW, MS, WR, IN, PT, GAP, DX, DZ, CXO, CZO, ROWS, LS, ashlar, end, joint, sockel, merlon, relief, quoins, parapet, dressing, deckProps, foot, straight } = K;
  let V, b, w, N, x, z, i, T, ring, st, tn, h0, hw; // Kachel in Arbeit. h0 = Brustwehr über dem Gang, hw = Mauerhöhe

  // ---------- Steine: Umriss [u0, u1, y0, y1] an der Stelle (u, y). Ringmauer: Quader der Textur, niedrige Mauer: eigener Bruchsteinverband ----------
  const Q = [0, 0, 0, 0];
  const bett = y => { if (!ring) return floor(y / HL) * HL; const k = floor(y / LS), v = y / LS - k; let r = 0; while (v >= ROWS[r + 1]) r++; return (k + ROWS[r]) * LS; };
  const deckel = y => { if (!ring) return (floor(y / HL + 1e-4) + 1) * HL; const q = y / LS + 1e-4, k = floor(q), v = q - k; let r = 0; while (v >= ROWS[r + 1]) r++; return (k + ROWS[r + 1]) * LS; }; // erst die Spur dazu, dann abrunden: 9,1 / 1,3 ergibt knapp unter 7
  const stein = (u, y) => { if (ring) return ashlar(u, y); const r = floor(y / HL), o = 0.37 * hash2(r, 5, 71), fu = k => (k + 0.4 * hash2(k, r, 73)) * BL - o; let k = floor((u + o) / BL); if (u < fu(k)) k--; Q[0] = fu(k); Q[1] = fu(k + 1); Q[2] = r * HL; Q[3] = Q[2] + HL; return Q; };

  // ---------- Merkmale einer Kachel, längs der Mauer in Weltmaß ----------
  // v, c, b, s Scharte (Tiefe unter der Brustwehr, Mitte, halbe Breite, Steilheit) · N, H Nester außen und innen [u, y, ru, ry, tief] · K Durchbrüche [u, halbe Breite, Tiefe unter dem Gang]
  function merk(X, Z, ax, T, st, roh) {
    const h = n => hash2(X * 2 + ax, Z, 610 + n), u = (ax ? Z : X) + 0.5, k = ring ? 1 : 0.66, y0 = T - hw + (ring ? 0.72 : 0.42), H = T - (ring ? 0.3 : 0.16) - y0, q = { st, v: 0, c: u, b: 1, s: 1, w: st === 3 ? 0.5 : st === 2 ? 0.44 : 0, wc: u, wb: st === 3 ? 0.56 : 0.36, N: [], H: [], K: [] };
    const nest = (L, a, c, ru, ry, f) => L.push([u + a, y0 + H * c, ru * (ring ? 1 : 0.85), ry * (ring ? 1 : 0.8), f]);
    if (roh) { q.v = 0.14 + 0.24 * h(1); q.c = u + 0.4 * (h(2) - 0.5); q.b = 0.75; q.s = 1.3; return q; }
    if (st === 1) { const a = h(1) < 0.5 ? -1 : 1; nest(q.N, a * (0.06 + 0.26 * h(2)), 0.52 + 0.34 * h(3), 0.21 + 0.07 * h(4), 0.15 + 0.06 * h(5), 0); if (h(6) > 0.3) nest(q.N, -a * (0.05 + 0.27 * h(7)), 0.1 + 0.28 * h(8), 0.17, 0.12, 0); if (!ring && h(9) < 0.82) { q.v = 0.4; q.c = u + 0.4 * (h(10) - 0.5); q.b = 0.34 + 0.1 * h(11); q.s = 2; } }
    if (st === 2) { // eine große Wunde von der Scharte abwärts, dazu ein einzelner Stein: große Flächen lesen sich aus der Ferne, viele kleine Löcher nicht
      const g = ax ? Z : X, l = ax ? X : Z, a = (g & 1) === (hash2(g >> 3, l, 609) < 0.5 ? 1 : 0) ? 1 : -1, c = q.c = u + a * (0.2 + 0.1 * h(2)); q.wc = c; q.v = (0.68 + 0.26 * h(1)) * k; q.b = 0.46 + 0.05 * h(4); q.s = 1.35; // je zwei Nachbarn beißen zur gemeinsamen Naht hin: ein breites V, daneben bleibt ein Zahn stehen
      nest(q.N, c - u, 0.86, 0.36 + 0.1 * h(5), 0.26, 1); nest(q.N, c - u - a * (0.04 + 0.16 * h(6)), 0.58, 0.32 + 0.1 * h(7), 0.24 + 0.06 * h(8), 1); if (h(9) < 0.7) nest(q.N, c - u - a * (0.1 + 0.24 * h(10)), 0.3, 0.2 + 0.08 * h(11), 0.17, 0); if (h(12) < 0.6) nest(q.N, -a * (0.24 + 0.16 * h(13)), 0.12 + 0.4 * h(14), 0.1, 0.1, 0);
      if (h(17) > 0.25) nest(q.H, 0.6 * (h(18) - 0.5), 0.3 + 0.5 * h(19), 0.25, 0.18, 0);
    }
    if (st === 3) {
      const a = h(1) < 0.5 ? -1 : 1; q.v = (1.12 + 0.18 * h(2)) * (ring ? 1 : 0.72); q.c = u + 0.12 * (h(3) - 0.5); q.b = 0.9 + 0.08 * h(4); q.s = 1.75; nest(q.N, -a * (0.1 + 0.2 * h(5)), 0.5, 0.42, 0.24, 1); nest(q.N, a * (0.16 + 0.2 * h(6)), 0.36 + 0.1 * h(7), 0.3, 0.2, 1); if (h(8) < 0.6) nest(q.N, -a * (0.2 + 0.2 * h(9)), 0.14, 0.18, 0.14, 0);
      nest(q.H, 0.6 * (h(21) - 0.5), 0.62 + 0.25 * h(22), 0.3, 0.2, 1); nest(q.H, 0.7 * (h(23) - 0.5), 0.2 + 0.25 * h(24), 0.24, 0.16, 0);
      q.K.push([u + a * (0.1 + 0.11 * h(25)), 0.17 + 0.07 * h(26), (0.78 + 0.26 * h(27)) * (ring ? 1 : 0.68)], [u - a * (0.25 + 0.05 * h(28)), 0.12 + 0.05 * h(29), (0.36 + 0.3 * h(30)) * (ring ? 1 : 0.8)]);
    }
    return q;
  }

  // ---------- Kantenarten der Nachbarn ----------
  const kante = (c, q) => (c >> (4 * (q & 3))) & 15, offen = e => e === CONN || e === DOCK || e === RAW, still = (c, d) => d > 1 && kante(c, d) === OUTER && kante(c, d + 2) === OUTER; // still: freie Mauer ohne Innenseite, nur eine Seite bekommt den Schaden
  const gerade = (j, d) => { const c = V.cls[j]; if (!offen(kante(c, d + 3)) || !offen(kante(c, d + 1))) return false; if (kante(c, d + 2) !== CONN) return true; const o = (d + 2) & 3; return V.topOf(j + DX[o] + DZ[o] * V.N) > V.topOf(j) - 0.3; }; // läuft der Zug hier gerade durch, und steht dahinter nichts Niedrigeres?
  const riegelseite = j => { for (let d = 0; d < 4; d++) if (kante(V.cls[j], d) === OUTER && gerade(j, d)) return d; return -1; }; // Außenseite eines geraden Mauerstücks: dort darf die ganze Dicke mitspielen
  const tiefe = (j, d) => { const t = K.tiefe?.(j, d); if (t > 0) return t; const e = kante(V.cls[j], d + 2); return (e === INNER || e === CONN) && gerade(j, d) ? 0.55 : 0.22; }; // so tief darf die Krone dort ausbrechen

  // ---------- Zustand des Riegels ----------
  const Y = new Float64Array(LN + 1), n = new Int32Array(LN), P0 = new Float64Array(LN * CN), P1 = new Float64Array(LN * CN), F = new Float64Array(LN * CN), B = new Float64Array(LN * CN), Mt = new Uint8Array(LN * CN), cut = new Float64Array(80), RU = new Float64Array(LN), e3 = [0, 0, 0], D2 = [0, 0, 0, 0];
  let nr = 0, nc = 0, A = 0, ax = 0, sg = 1, uA = 0, uE = 0, LO = null, HI = null, M = [], KK = [], art = 0, dicke = TH, zwei = false, rauh = false, tief = 0.55, dk = 0, kl = 1, kr = 1, el = null, er = null, ym = 0, yu = 0, krone = 0, riss = NaN, rissB = 0.05, neig = null, wf = 0, wb = 0, wm = 0, nd = 0;
  const S = u => (u - A) * sg, leer = m => { wf = wb = 9; wm = m; };

  // Wie geht es am Ende q der Kante d weiter? f, t, h = Ende vorn, oben, hinten (Abstand von der Kachelmitte). fest, festh = dort bleibt es heil (Ecke, Turm). m = Merkmale der Nachbarkachel, wenn die Mauer gerade weiterläuft
  function ende(d, q, e, eh, riegel) {
    const R = { f: 0.5 - e.c * IN + e.x, t: e.c < 0 ? 0.4 : 0.5 + e.x, h: eh ? 0.5 + (eh.c > 0 ? -IN : 0) + eh.x : 0.5, g: 0, fest: 0, festh: 0, m: null, mh: 0, gleich: 0, nah: 0, innen: 0.5, T, eng: 0.55, bruch: null }, kind = E[q], o = (d + 2) & 3;
    if (e.knie) return Object.assign(R, e.knie); // Knick zur schrägen Mauer (schraege.js): wie weit der Körper reicht und ab wo er heil bleibt
    if (kind === RAW && riegel) { const g = min(G[0], G[1], G[2], G[3]), beide = E[(q + 2) & 3] === RAW, n = 3, p = beide ? 0.38 : 0.34, l = beide ? 0.2 : 0.29 + 0.02 * hash2(x, z, 601 + q), u = ring ? 1.12 + 0.2 * hash2(x, z, 603 + q) : 0.66; R.bruch = { sa: 0.5 + p - n * l, l, n, p, dh: max(0.2, (T - g - u) / n), s: q * 7 }; R.f = R.t = R.h = 0.5 + p; R.innen = V.wkAt(x + DX[q] + DX[o], z + DZ[q] + DZ[o]) > 1 ? 0.5 : 0.4; return R; }
    if (kind === CONN && (e.c > 0 || eh?.c > 0)) R.T = V.topOf(i + DX[q] + DZ[q] * N);
    if (kind === CONN && !e.c && !e.x) { const j = i + DX[q] + DZ[q] * N, c = V.cls[j], Tj = V.topOf(j); if (w.wk[j] === w.wk[i] && kante(c, d) === E[d] && !still(c, d) && !still(V.cls[i], d) && abs(Tj - T) < 0.7) { R.T = Tj; R.eng = tiefe(j, d); R.m = merk(x + DX[q], z + DZ[q], ax, Tj, V.stage(j), art === 2); R.gleich = kante(c, o) === E[o] ? 1 : 0; R.mh = eh && !eh.c && !eh.x && R.gleich ? 1 : 0; } }
    if (art === 2 && R.m) R.flush = riegelseite(i + DX[q] + DZ[q] * N) === o;
    if (!R.m) { R.fest = kind === DOCK ? 0.15 : e.c < 0 ? 0.5 : e.c > 0 ? 0.25 : 0.15; R.nah = e.c < 0 ? 0.24 : 0.1; R.g = e.c < 0 && (kind === OUTER || kind === RAW) ? 1 : 0; } if (!R.mh) R.festh = eh && eh.c > 0 ? 0.25 : 0.15; return R;
  }
  // Tiefe der Scharte unter der Brustwehr. An Ecken und Türmen steht die Krone am längsten
  function scharte(u) {
    let D = 0; for (const q of M) if (q && q.v) { const a = abs(u - q.c) / q.b; if (a < 1) D = max(D, q.v * min(1, (1 - a) * q.s)); } if (!D) return 0;
    let k = 1; if (LO.fest) k = min(k, (u - A + 0.5 - LO.fest) / min(0.42, 0.74 - LO.fest)); if (HI.fest) k = min(k, (A + 0.5 - HI.fest - u) / min(0.42, 0.74 - HI.fest)); return k <= 0 ? 0 : D * k; // der Auslauf endet vor den Steinen, die in die Nachbarkachel ragen: sonst rechnen beide verschieden
  }
  // Bruchkante neben einer Bresche: drei Stufen, jede Lage reißt etwas anders ab, der Kern etwas anders als die Schalen
  function reiss(q, y) { const R = q.bruch, k = max(0, min(R.n, floor((T - y) / R.dh))), r = round(bett(y) * 40), e = R.sa + k * R.l; for (let j = 0; j < 3; j++) e3[j] = min(0.5 + R.p, e + (hash2(r, j + R.s, 651) - 0.5) * 0.15 - (j === 1 ? 0.03 : 0)); }
  const mitte = y => { const u = bett(y); return (u + min(T, deckel(u + 1e-3))) / 2; }; // Mitte der Steinlage: alle Abfragen derselben Lage rechnen mit derselben Höhe
  const kerbe = (k, y) => k[1] * (1 - 0.35 * max(0, (T - y) / k[2])) * (0.82 + 0.4 * hash2(round(bett(y) * 40), round(k[0] * 8), 653));

  let nu = 0, ny = 0, nb = 0, nh = 0, nid = 0; // Stein, der gerade geprüft wird: Mitte, halbe Größe, Zufallszahl
  function nest(L, f) { for (let j = 0; j < L.length; j++) { const n = L[j], du = abs(nu - n[0]), dy = abs(ny - n[1]); if ((du > n[2] && du > nb) || (dy > n[3] && dy > nh)) continue; const r = (du / n[2]) ** 2 + (dy / n[3]) ** 2; if (r < 1 || (du < nb && dy < nh)) f = max(f, n[4] && r < 0.42 ? (nid < 0.5 ? 0.15 : 0.2) : nid < 0.5 ? 0.07 : 0.095); } return f; }
  // Wie weit ist es an der Stelle (u, y) ausgebrochen? wf, wb = massiv von, bis; wm = 0 heil, 1 Nest, 2 Krone, 3 Riss, 4 Bruchkante
  function wert(u, y) {
    wf = 0; wb = dicke; wm = 0; const To = u < A - 0.5 && LO.m ? LO.T : u > A + 0.5 && HI.m ? HI.T : T; if (y > To) return leer(2); const yk = KK.length || LO.bruch || HI.bruch ? mitte(y) : y;
    for (let j = 0; j < 2; j++) { const q = j ? HI : LO; if (!q.bruch) continue; const s = j ? u - A : A - u; if (s < q.bruch.sa - 0.12) continue; reiss(q, yk); const a = s < e3[0], c = s < e3[1], e = s < e3[2]; if (!a && !c && !e) return leer(4); if (a && c && e) continue; wf = a ? 0 : c ? 0.22 : 0.58; wb = e ? dicke : c ? 0.58 : 0.22; wm = 4; return; }
    const v = !(LO.fest && u < A - 0.5 + LO.fest) && !(HI.fest && u > A + 0.5 - HI.fest), vn = v || (!(LO.fest && u < A - 0.5 + LO.nah) && !(HI.fest && u > A + 0.5 - HI.nah)), h = zwei && !(LO.festh && u < A - 0.5 + LO.festh) && !(HI.festh && u > A + 0.5 - HI.festh); if (!vn && !h) return;
    if (v && h) for (const k of KK) if (yk > T - k[2] && abs(u - k[0]) < kerbe(k, yk)) return leer(2);
    const yb = bett(y), s = stein(u, To - yb < 0.12 ? yb - 0.02 : y), a = s[0], e = s[1], yl = s[2], yh = s[3], uc = nu = (a + e) / 2, Tc = uc < A - 0.5 && LO.m ? LO.T : uc > A + 0.5 && HI.m ? HI.T : T, yc = ny = (yl + min(yh, Tc)) / 2, id = nid = hash2(round(uc * 40), round(yl * 40), 641); nb = (e - a) / 2; nh = (yh - yl) / 2;
    if (vn) {
      if (art === 2) { wf = id < 0.4 ? 0.03 : id < 0.75 ? 0.08 : 0.14; wm = 1; } const D = art === 1 || !v ? 0 : scharte(uc);
      if (D > 0.03 && yc > Tc + h0 - D + (id - 0.5) * (D > 0.7 * hw / 3.2 + 0.25 ? 0.34 : 0.12)) { let c = tief; if (LO.m && a < A - 0.48) c = min(c, LO.eng); if (HI.m && e > A + 0.48) c = min(c, HI.eng); wf = min(c, D > 0.98 * (ring ? 1 : 0.75) ? (id < 0.35 ? 0.3 : id < 0.7 ? 0.4 : 0.5) : id < 0.5 ? 0.16 : 0.22); wm = 2; }
      else if (art < 2) { let f = 0; for (let j = 0; j < 3; j++) if (M[j]) f = nest(art ? M[j].H : M[j].N, f); if (f) { wf = v ? f : 0.07; wm = 1; } }
    }
    if (h) { let g = nest(M[1].H, 0); if (LO.mh) g = nest(M[0].H, g); if (HI.mh) g = nest(M[2].H, g); if (g) { wb = dicke - g; if (wb < wf + 0.05) leer(2); } }
  }

  // ---------- Lagen und Zellen ----------
  function lagen(y0) { nr = 0; Y[0] = y0; let y = y0; while (y < T - 1e-3 && nr < LN - 1) { let t = min(T, deckel(y)); for (const q of [LO, HI]) if (q.m && q.T > y + 0.004 && q.T < t - 0.004) t = q.T; Y[++nr] = t; y = t; } for (let r = nr - 1; r >= 0; r--) lage(r); }
  const split = u => (neig && u === A) || (b.linie && (u === LO.split || u === HI.split));
  function fixedCut(at) {
    let m = 0;
    for (let j = 0; j < nc; j++) if (abs(cut[j] - at) > 0.024) cut[m++] = cut[j];
    nc = m; cut[nc++] = at;
  }
  function lage(r) {
    const y = (Y[r] + Y[r + 1]) / 2, yb = bett(y), yk = mitte(y), ys = T - yb < 0.12 ? yb - 0.02 : y, p = r * CN, h = round(yb * 40); nc = 0; RU[r] = NaN; let ru = NaN;
    for (let u = uA + 1e-3, g = 0; g++ < 14;) { const e = stein(u, ys)[1]; if (e > uE - 0.02) break; cut[nc++] = e; u = e + 1e-3; }
    if (riss === riss) { let k = -1, bd = 0.34; for (let j = 0; j < nc; j++) { const q = abs(cut[j] - riss); if (q < bd && abs(cut[j] - A) < 0.4) { bd = q; k = j; } } if (k < 0 || y < yu + (T - yu) * 0.3) riss = NaN; else { riss = ru = cut[k]; cut[k] = ru - rissB / 2; cut[nc++] = ru + rissB / 2; rissB = max(0.03, rissB * 0.95); } }
    for (const q of [LO, HI]) { const s = q === LO ? -1 : 1; if (q.fest) { cut[nc++] = A + s * (0.5 - q.fest); cut[nc++] = A + s * (0.5 - q.nah); } if (zwei && q.festh) cut[nc++] = A + s * (0.5 - q.festh); if (q.bruch) { reiss(q, yk); for (let j = 0; j < 3; j++) cut[nc++] = A + s * e3[j]; } }
    for (const k of KK) if (yk > T - k[2]) { const q = kerbe(k, yk); cut[nc++] = k[0] - q; cut[nc++] = k[0] + q; }
    if (neig) fixedCut(A);
    if (LO.split) fixedCut(LO.split);
    if (HI.split) fixedCut(HI.split);
    for (let k = 1; k < nc; k++) { const v = cut[k]; let j = k - 1; while (j >= 0 && cut[j] > v) { cut[j + 1] = cut[j]; j--; } cut[j + 1] = v; }
    let m = 0, u = uA; const setz = e => { wert((u + e) / 2, y); if (abs((u + e) / 2 - ru) < 0.02 && wf < 0.02 && wb === dicke) { wf = 0.13; wm = 3; RU[r] = ru; } F[p + m] = wf; B[p + m] = wb; Mt[p + m] = wm; P0[p + m] = P1[p + m] = u; m++; u = e; };
    for (let k = 0; k < nc && m < CN - 2; k++) if (cut[k] > u + 0.022 && cut[k] < uE - 0.02) setz(cut[k]); setz(uE); P0[p + m] = P1[p + m] = uE; n[r] = m;
    for (let k = 1; k < m; k++) { // Bruchkanten laufen schräg statt lotrecht
      const q = p + k; if ((abs(F[q] - F[q - 1]) < 0.02 && abs(B[q] - B[q - 1]) < 0.02) || Mt[q] === 3 || Mt[q - 1] === 3 || abs(P0[q] - A + 0.5) < 0.06 || abs(P0[q] - A - 0.5) < 0.06 || P0[q] === LO.split || P0[q] === HI.split || (neig && P0[q] === A)) continue;
      const g = min(0.05, 0.4 * min(P0[q] - P0[q - 1], P0[q + 1] - P0[q])), c = round(P0[q] * 50); P1[q] = P0[q] + (hash2(c, h, 661) - 0.5) * 2 * g; P0[q] += (hash2(c, h, 662) - 0.5) * 2 * g; }
  }

  // ---------- Zeichnen ----------
  // Farbe der heilen Fläche an einer Ecke: unten feucht und bemoost, oben warmer Kalkton, an Innenecken dunkler (wie stoneTile)
  function ton(j, s, y) {
    const q = s + 0.5, R = (dk + 1) & 3, k = (kl + (kr - kl) * q) * (1 - (el.c > 0 ? 0.2 * max(0, 1 - q) : 0) - (er.c > 0 ? 0.2 * min(1, max(0, q)) : 0)); b.W[j] = TW[dk] + (TW[R] - TW[dk]) * q;
    if (y < ym) { const t = max(0, (y - yu) / (ym - yu)); b.K[j] = k * (0.86 + 0.17 * t); b.M[j] = (MS[dk] + (MS[R] - MS[dk]) * q) * 0.55 * (1 - t); b.A[j] = 0.8 + 0.2 * t; } else { const t = min(1, (y - ym) / (krone - ym)); b.K[j] = k * (1.03 - 0.13 * t); b.M[j] = (WR[dk] + (WR[R] - WR[dk]) * q) * (0.5 + 0.5 * t); b.A[j] = 1 - 0.18 * t; }
  }
  const flaeche = y => b.col(ring ? C.stone : C.low, ring ? LAY.ASHLAR : LAY.RUBBLE, y < ym ? C.moss : C.warm);
  function vorn(r, k, e, hinten) { // Zellen k..e-1 der Lage r, von außen oder von innen gesehen
    const p = r * CN, f = hinten ? B[p + k] : F[p + k], m = Mt[p + k], y0 = Y[r] - UE, y1 = Y[r + 1] + (r < nr - 1 ? UE : 0); let a = P0[p + k], c = P0[p + e], a1 = P1[p + k], c1 = P1[p + e]; if (hinten) { if (!k) a = a1 = A - LO.h; if (e === n[r]) c = c1 = A + HI.h; }
    a = S(a); c = S(c); a1 = S(a1); c1 = S(c1); if (sg < 0) { let t = a; a = c; c = t; t = a1; a1 = c1; c1 = t; } const o = IN - f, glatt = hinten ? f === dicke && !rauh : f < 0.001 && art < 2;
    if (glatt) { flaeche((y0 + y1) / 2); if (hinten) { ton(0, c, y0); ton(1, a, y0); ton(2, a1, y1); ton(3, c1, y1); } else { ton(0, a, y0); ton(1, c, y0); ton(2, c1, y1); ton(3, a1, y1); } }
    else if (m === 3 && !hinten) b.col(C.crack, LAY.PLAIN).k(0.5).a(0.7).w(0, 0, 0, 0);
    else { const h = hash2(round((a + c) * 30) + x * 5, r + z * 7, 671), g = ((m === 2 || m === 4) && !hinten ? 0.7 : f < 0.12 || hinten ? 0.72 : 0.6) + 0.18 * h; b.col(C.core, LAY.RUBBLE).k(g * 0.92, g * 0.92, g, g).a(m === 2 ? 0.72 : 0.7, m === 2 ? 0.92 : 0.6).w(0, 0, 0, 0); }
    // Stop the corner overlap at the lower walkway. Split only the face
    // crossing that height so the rest of the damaged course stays intact.
    if (a < -0.5 && Y[r + 1] > SL.T + 0.004) {
      if (y0 < SL.T) cornerFace(a, -0.5, y0, SL.T, o, hinten);
      a = a1 = -0.5;
    }
    if (c > 0.5 && Y[r + 1] > SR.T + 0.004) {
      if (y0 < SR.T) cornerFace(0.5, c, y0, SR.T, o, hinten);
      c = c1 = 0.5;
    }
    if (hinten) b.fq(c, y0, o, a, y0, o, a1, y1, o, c1, y1, o); else b.fq(a, y0, o, c, y0, o, c1, y1, o, a1, y1, o);
  }
  function cornerFace(left, right, bottom, top, offset, back) {
    const start = back ? right : left, end = back ? left : right;
    b.fq(start, bottom, offset, end, bottom, offset, end, top, offset, start, top, offset);
  }
  // was von a übrig bleibt, wenn b wegfällt: bis zu zwei Stücke in D2
  function diff(a0, a1, b0, b1) { nd = 0; if (a1 - a0 < 0.012) return; if (b1 - b0 < 0.012) { D2[nd++] = a0; D2[nd++] = a1; return; } if (b0 > a0 + 0.012) { D2[nd++] = a0; D2[nd++] = min(a1, b0); } if (b1 < a1 - 0.012) { D2[nd++] = max(a0, b1); D2[nd++] = a1; } }
  const haut = t => (t < 0.02 && art < 2 ? 0.8 : zwei && t > dicke - 0.02 ? 0.7 : 0.08); // frischer Bruch ist an der Kante hell, zum Kern hin dunkel
  function leibung(u0, u1, y0, y1, t0, t1, auf) {
    // Split only at the two facing layers. The core has one material across its depth.
    if (t1 - t0 > 0.400001) {
      if (t0 < 0.02) { leibung(u0, u1, y0, y1, t0, t0 + 0.2, auf); t0 += 0.2; }
      if (zwei && t1 > dicke - 0.02) { leibung(u0, u1, y0, y1, t1 - 0.2, t1, auf); t1 -= 0.2; }
    }
    const s0 = S(u0), s1 = S(u1), a = IN - t0, c = IN - t1, p = haut(t0), q = haut(t1), h = 0.86 + 0.2 * hash2(round(u0 * 30), round(y0 * 30), 673), schale = (t0 < 0.02 || (zwei && t1 > dicke - 0.02)) && art < 2; b.col(schale ? C.cap : C.core, schale ? LAY.PLAIN : LAY.RUBBLE, C.pale).k(h * 0.92, h * 0.92, h, h).a(0.78, 0.86).w(0, 0, 0, 0);
    if (auf === (sg > 0)) { b.m(p, q, q, p); b.fq(s0, y0, a, s0, y0, c, s1, y1, c, s1, y1, a); } else { b.m(q, p, p, q); b.fq(s0, y0, c, s0, y0, a, s1, y1, a, s1, y1, c); }
  }
  function absatz(u0, u1, y, t0, t1, frei, underside) {
    let s0 = S(u0), s1 = S(u1); if (sg < 0) { const t = s0; s0 = s1; s1 = t; } const p = haut(t0), q = haut(t1), h = (frei ? 0.98 : 0.86) + 0.18 * hash2(round(u0 * 30), round(y * 30), 675); b.col(C.core, LAY.RUBBLE, C.pale).k(h, h, h * 0.92, h * 0.92).a(0.92, frei ? 0.92 : 0.74).m(p, p, q, q).w(0, 0, 0, 0);
    if (underside) b.a(0.58).m(q, q, p, p).fq(s0 - UE, y, IN - t1, s1 + UE, y, IN - t1, s1 + UE, y, IN - t0, s0 - UE, y, IN - t0);
    else b.fq(s0 - UE, y, IN - t0, s1 + UE, y, IN - t0, s1 + UE, y, IN - t1, s0 - UE, y, IN - t1);
  }
  // Behind a broken double wall the adjoining row ends at its own walkway.
  // Above it only the surviving stones have a back, even at a stepped breach.
  function backing(r, y0, y1) {
    const p = r * CN, d = (dk + 2) & 3, top = V.topOf(i + DX[d] + DZ[d] * N);
    const o = IN - dicke, left = A - LO.innen, right = A + HI.innen;
    for (let k = 0; k < n[r]; k++) {
      const j = p + k, solid = F[j] < 8, full = solid && B[j] > dicke - 0.02;
      const low = P0[j + 1] <= left || P0[j] >= right ? y0 : max(top, y0);
      if (full && low >= y1) continue;
      if (solid && !full) vorn(r, k, k + 1, true);
      b.col(C.core, LAY.RUBBLE).k(0.8).a(0.7, 0.85).w(0, 0, 0, 0);
      if (!full) {
        const a = max(left, P0[j]), c = min(right, P0[j + 1]), high = min(y1, top);
        if (c - a < 0.004 || high <= y0) continue;
        const s0 = min(S(a), S(c)), s1 = max(S(a), S(c));
        b.fq(s0, y0, o, s1, y0, o, s1, high, o, s0, high, o);
        if (s0 < -0.499) b.fq(s0, y0, o - 0.1, s0, y0, o, s0, high, o, s0, high, o - 0.1);
        if (s1 > 0.499) b.fq(s1, y0, o, s1, y0, o - 0.1, s1, high, o - 0.1, s1, high, o);
      } else {
        const a = sg > 0 ? j : j + 1, c = sg > 0 ? j + 1 : j, f = (low - y0) / (y1 - y0);
        const at = k => S(P0[k] + (P1[k] - P0[k]) * f);
        b.fq(at(c), low, o, at(a), low, o, S(P1[a]), y1, o, S(P1[c]), y1, o);
      }
    }
  }
  function zeichne() {
    for (let r = 0; r < nr; r++) {
      const p = r * CN, m = n[r], y0 = Y[r], y1 = Y[r + 1], y = (y0 + y1) / 2;
      for (let k = 0; k < m;) { let e = k + 1; if (F[p + k] > 8) { k = e; continue; } while (e < m && F[p + e] === F[p + k] && Mt[p + e] === Mt[p + k] && !split(P0[p + e])) e++; vorn(r, k, e, false); k = e; }
      if (zwei) for (let k = 0; k < m;) { let e = k + 1; if (F[p + k] > 8) { k = e; continue; } while (e < m && B[p + e] === B[p + k] && F[p + e] < 8 && !split(P0[p + e])) e++; vorn(r, k, e, true); k = e; }
      if (!zwei && dicke > 0.8) backing(r, y0, y1);
      for (let k = 0; k <= m; k++) { // Leibungen, an den Enden gegen den Nachbarn
        // A full wall presents a flush back to the recessed broken edge.
        if (!k && LO.flush && y < LO.T) {
          if (F[p] > 0) leibung(uA, uA, y0, y1, 0, F[p], true);
          continue;
        }
        if (k === m && HI.flush && y < HI.T) {
          if (F[p + m - 1] > 0) leibung(uE, uE, y0, y1, 0, F[p + m - 1], false);
          continue;
        }
        let f0 = 9, b0 = 9, f1 = 9, b1 = 9; if (k) { f0 = F[p + k - 1]; b0 = B[p + k - 1]; } else if (LO.m) { wert(A - 0.525, y); f0 = wf; b0 = wb; } else if (!LO.bruch) continue; if (k < m) { f1 = F[p + k]; b1 = B[p + k]; } else if (HI.m) { wert(A + 0.525, y); f1 = wf; b1 = wb; } else if (!HI.bruch) continue;
        if (f0 === f1 && b0 === b1) continue; if (k) { diff(f0, b0, f1, b1); for (let j = 0, q = nd, a = D2[0], c = D2[1], e = D2[2], g = D2[3]; j < q; j += 2) leibung(P0[p + k], P1[p + k], y0, y1, j ? e : a, j ? g : c, true); } if (k < m) { diff(f1, b1, f0, b0); for (let j = 0, q = nd, a = D2[0], c = D2[1], e = D2[2], g = D2[3]; j < q; j += 2) leibung(P0[p + k], P1[p + k], y0, y1, j ? e : a, j ? g : c, false); }
      }
    }
    for (let r = -1; r < nr - 1; r++) {
      absaetze(r, false);
      if (r >= 0) absaetze(r, true);
    }
    b.col(C.crack, LAY.PLAIN).k(0.5).a(0.75).w(0, 0, 0, 0); for (let r = 0; r < nr - 1; r++) { const u0 = RU[r], u1 = RU[r + 1]; if (!(abs(u1 - u0) > 0.03)) continue; const a = min(S(u0), S(u1)), c = max(S(u0), S(u1)), y = Y[r + 1]; wert(A + (a + c) / 2 * sg, y - 0.03); if (wf > 0.02) continue; wert(A + (a + c) / 2 * sg, y + 0.03); if (wf > 0.02) continue; b.fq(a - 0.012, y - 0.014, IN + 0.003, c + 0.012, y - 0.014, IN + 0.003, c + 0.012, y + 0.016, IN + 0.003, a - 0.012, y + 0.016, IN + 0.003); }
  }
  function absaetze(r, underside) { // zwischen Lage r und r + 1; r = -1 ist der heile Unterbau
    const y = Y[r + 1], p = r * CN, q = p + CN, m0 = r < 0 ? 1 : n[r], m1 = n[r + 1]; let i0 = 0, i1 = 0, u = uA, z0 = 0, zf = 0, zb = 0, zm = -1;
    const raus = e => { if (zm >= 0) absatz(z0, e, y, zf, zb, zm, underside); zm = -1; };
    while (i0 < m0 && i1 < m1) {
      const e0 = r < 0 ? uE : P1[p + i0 + 1], e1 = P0[q + i1 + 1], e = min(e0, e1), f0 = r < 0 ? 0 : F[p + i0], b0 = r < 0 ? dicke : B[p + i0];
      if (e - u > 0.003) {
        if (underside) diff(F[q + i1], B[q + i1], f0, b0);
        else diff(f0, b0, F[q + i1], B[q + i1]);
        const frei = Mt[q + i1] === 2 || Mt[q + i1] === 4 ? 1 : 0;
        if (nd === 4) {
          raus(u);
          absatz(u, e, y, D2[0], D2[1], frei, underside);
          absatz(u, e, y, D2[2], D2[3], frei, underside);
        } else if (!nd) raus(u);
        else if (zm !== frei || zf !== D2[0] || zb !== D2[1] || split(u)) {
          raus(u); z0 = u; zf = D2[0]; zb = D2[1]; zm = frei;
        }
      }
      u = e; if (e0 <= e + 1e-9) i0++; if (e1 <= e + 1e-9) i1++;
    } raus(uE);
  }
  // Lauffläche des Riegels: Oberseite der obersten Lage, wo sie noch steht
  function gang() {
    const p = (nr - 1) * CN, m = n[nr - 1], R = (dk + 1) & 3, oL = (dk + 3) & 3, oR = (dk + 2) & 3, ecke = (j, s, t) => { const q = s + 0.5, v = t - IN; b.K[j] = (TN[dk] + (TN[R] - TN[dk]) * q) * (1 - v) + (TN[oL] + (TN[oR] - TN[oL]) * q) * v; b.W[j] = (TW[dk] + (TW[R] - TW[dk]) * q) * (1 - v) + (TW[oL] + (TW[oR] - TW[oL]) * q) * v; };
    for (let k = 0; k < m;) {
      let e = k + 1; const f = F[p + k], g = B[p + k]; if (f > 8) { k = e; continue; } while (e < m && F[p + e] === f && B[p + e] === g && !split(P0[p + e])) e++;
      const u0 = P1[p + k], u1 = P1[p + e], L = sg > 0 ? LO : HI, H = sg > 0 ? HI : LO, erst = sg > 0 ? k === 0 : e === m, letzt = sg > 0 ? e === m : k === 0, s0 = erst ? -L.t : S(sg > 0 ? u0 : u1), s1 = letzt ? H.t : S(sg > 0 ? u1 : u0), tm = s => min(g, L.g ? s + 0.4 : 9, H.g ? 0.4 - s : 9), X = [s0, s1]; if (L.g) X.push(f - 0.4, g - 0.4); if (H.g) X.push(0.4 - f, 0.4 - g); X.sort((a, c) => a - c); // auf Gehrung geschnitten, wo zwei Außenkanten zusammenlaufen
      b.col(ring ? C.deck : C.lowDeck, ring ? LAY.ASHLAR : LAY.COBBLE).a(0.86).m(0); for (let j = 0; j + 1 < X.length; j++) { const a = max(s0, X[j]), c = min(s1, X[j + 1]); if (c - a < 0.002 || tm((a + c) / 2) < f + 0.001) continue; const ta = max(f, tm(a)), tc = max(f, tm(c)); ecke(0, a, f); ecke(1, c, f); ecke(2, c, tc); ecke(3, a, ta); b.fq(a, T, IN - f, c, T, IN - f, c, T, IN - tc, a, T, IN - ta); } k = e;
    }
  }

  // ---------- Werkzeug: gedrehte Quader. hb = halbe Breite längs der Querachse w, hd = halbe Dicke, zu = 1 vorn, 2 hinten geschlossen ----------
  function quader(ax_, ay, az, bx, by, bz, wx, wy, wz, hb, hd, zu = 3) {
    let dx = bx - ax_, dy = by - ay, dz = bz - az; const l = sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l; const hx = (dy * wz - dz * wy) * hd, hy = (dz * wx - dx * wz) * hd, hz = (dx * wy - dy * wx) * hd; wx *= hb; wy *= hb; wz *= hb;
    const g = b.grain, q = (e, j, k, e1, j1, k1, e2, j2, k2, e3, j3, k3) => { const X = (e, j, k) => (e ? bx : ax_) + j * wx + k * hx, U = (e, j, k) => (e ? by : ay) + j * wy + k * hy, W = (e, j, k) => (e ? bz : az) + j * wz + k * hz; b.quad(X(e, j, k), U(e, j, k), W(e, j, k), X(e1, j1, k1), U(e1, j1, k1), W(e1, j1, k1), X(e2, j2, k2), U(e2, j2, k2), W(e2, j2, k2), X(e3, j3, k3), U(e3, j3, k3), W(e3, j3, k3)); };
    b.grain = abs(dx) > abs(dy) && abs(dx) > abs(dz) ? 0 : abs(dy) > abs(dz) ? 1 : 2; q(0, -1, 1, 1, -1, 1, 1, 1, 1, 0, 1, 1); q(0, 1, -1, 1, 1, -1, 1, -1, -1, 0, -1, -1); q(0, 1, -1, 0, 1, 1, 1, 1, 1, 1, 1, -1); q(0, -1, 1, 0, -1, -1, 1, -1, -1, 1, -1, 1);
    if (zu) { const c0 = [b.r, b.g, b.b, b.lay, ...b.M]; b.r = C.logPale[0]; b.g = C.logPale[1]; b.b = C.logPale[2]; b.lay = LAY.TIMBER; b.m(0); if (zu & 2) q(1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1); if (zu & 1) q(0, 1, -1, 0, -1, -1, 0, -1, 1, 0, 1, 1); b.r = c0[0]; b.g = c0[1]; b.b = c0[2]; b.lay = c0[3]; b.m(c0[4], c0[5], c0[6], c0[7]); } b.grain = g; // Stirnseiten zeigen helles Hirnholz
  }
  function balken(ax_, ay, az, bx, by, bz, hb, hd, roll = 0, zu = 3) { // Querachse waagerecht, roll dreht um die Längsachse
    let dx = bx - ax_, dy = by - ay, dz = bz - az; const l = sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l; let wx = dz, wy = 0, wz = -dx; const m = sqrt(wx * wx + wz * wz); if (m < 0.05) { wx = 1; wz = 0; } else { wx /= m; wz /= m; }
    if (roll) { const c = cos(roll), e = sin(roll), hx = dy * wz, hy = dz * wx - dx * wz, hz = -dy * wx; wx = wx * c + hx * e; wy = hy * e; wz = wz * c + hz * e; } quader(ax_, ay, az, bx, by, bz, wx, wy, wz, hb, hd, zu);
  }
  const PX = (s, o) => b.cx + b.rx * s + b.nx * (0.5 + o), PZ = (s, o) => b.cz + b.rz * s + b.nz * (0.5 + o), bohle = (s0, y0, o0, s1, y1, o1, hb, hd, roll, zu) => balken(PX(s0, o0), y0, PZ(s0, o0), PX(s1, o1), y1, PZ(s1, o1), hb, hd, roll, zu);
  // Oberkante des Mauerwerks an der Stelle s in der Tiefe t (Kantenrahmen des Riegels)
  function hoehe(s, t) { const u = A + s * sg; for (let r = nr - 1; r >= 0; r--) { const p = r * CN, m = n[r]; for (let k = 0; k < m; k++) if (u >= P0[p + k] && u < P0[p + k + 1]) { if (F[p + k] <= t && B[p + k] >= t) return Y[r + 1]; break; } } return Y[0]; }

  // ---------- Riegel aufstellen und zeichnen: m = 0 Außenseite, 1 Innenseite allein, 2 rohe Bruchfläche; ganz = über die volle Dicke ----------
  let SL = null, SR = null, pl = 0, pr = 0;
  function baseJoint(a, c) {
    if (neig && a < 0 && c > 0) return 0;
    if (b.linie && a < -0.5 && c > -0.5) return -0.5;
    if (b.linie && a < 0.5 && c > 0.5) return 0.5;
    return null;
  }
  function riegel(d, m, ganz) {
    const R = (d + 1) & 3, L = (d + 3) & 3, o = (d + 2) & 3, c = V.cls[i], s3 = still(c, d) ? 0 : st, ph = ring ? 0.56 : 0.3; b.frame(x + 0.5, z + 0.5, d); b.grain = -1; dk = d; art = m; ax = b.rx ? 0 : 1; sg = b.rx || b.rz; A = (ax ? z : x) + 0.5;
    el = end(V, x, z, d, L, T); er = end(V, x, z, d, R, T); zwei = ganz && E[o] !== CONN; rauh = E[o] === RAW; dicke = zwei ? TH : ganz ? 0.9 : m === 1 ? 0.3 : BAND; tief = ganz ? tiefe(i, d) : 0.22; h0 = m === 2 ? 0 : ring ? 0.23 : 0.3;
    SL = ende(d, L, el, zwei ? end(V, x, z, o, L, T) : null, ganz); SR = ende(d, R, er, zwei ? end(V, x, z, o, R, T) : null, ganz); LO = sg > 0 ? SL : SR; HI = sg > 0 ? SR : SL; M = [LO.m, merk(x, z, ax, T, s3, m === 2), HI.m]; KK = zwei && tief > 0.5 ? M[1].K : []; kl = TN[d]; kr = TN[R]; uA = A - LO.f; uE = A + HI.f;
    // A projecting course crosses the edge of the backing row or a bend
    // in the strip. Keep the same vertex on the faces and ledges at a bend.
    if (!zwei || b.linie) {
      if (LO.bruch) LO.split = A - (zwei ? 0.5 : LO.innen);
      if (HI.bruch) HI.split = A + (zwei ? 0.5 : HI.innen);
    }
    krone = m === 0 ? (ring ? T - 0.29 : T - 0.1) : ring ? T - 0.16 : T - 0.04; pl = min(G[d] + ph, krone - 0.35); pr = min(G[R] + ph, krone - 0.35); yu = max(pl, pr) + 0.045; ym = max(pl, pr) + 0.1 < T - 1.15 ? T - 1.15 : (krone + max(pl, pr)) / 2;
    riss = m === 0 && s3 ? A + 0.6 * (hash2(x * 3 + d, z, 621) - 0.5) : NaN; rissB = s3 > 1 ? 0.06 : 0.05; neig = ganz && s3 === 3 && tief > 0.5 ? { l: SL.bruch ? 1.1 : SL.m?.st === 3 && SL.eng > 0.5 && SL.gleich ? 1 : 0, r: SR.bruch ? 1.1 : SR.m?.st === 3 && SR.eng > 0.5 && SR.gleich ? 1 : 0, m: el.knie?.mitte || er.knie?.mitte ? 0 : 1 } : null; if (neig && !neig.m && !neig.l && !neig.r) neig = null; lagen(deckel(yu + 0.06)); lehne();
    // Unterbau bis zur ersten Lage, heil; neben einer Bresche mit offenem Ende
    const y0 = Y[0], f = (a, c, ya, yc, hint) => {
      const cut = baseJoint(a, c);
      if (cut !== null) {
        const height = ya + (yc - ya) * (cut - a) / (c - a);
        f(a, cut, ya, height, hint); f(cut, c, height, yc, hint); return;
      }
      flaeche(yu); const o = IN - (hint ? dicke : 0); if (hint) { ton(0, c, yc); ton(1, a, ya); ton(2, a, y0); ton(3, c, y0); b.fq(c, yc, o, a, ya, o, a, y0, o, c, y0, o); } else { ton(0, a, ya); ton(1, c, yc); ton(2, c, y0); ton(3, a, y0); b.fq(a, ya, o, c, yc, o, c, y0 + UE, o, a, y0 + UE, o); } };
    if (m === 2) { b.col(C.core, LAY.RUBBLE).k(kl * 0.8, kr * 0.8, kr * 0.9, kl * 0.9).a(0.6, 0.75).w(0, 0, 0, 0); b.fq(-SL.f, G[d] - 0.3, IN, SR.f, G[R] - 0.3, IN, SR.f, y0 + UE, IN, -SL.f, y0 + UE, IN); } else f(-SL.f, SR.f, pl + 0.045, pr + 0.045, false);
    if (zwei) { const a = min(G[L] + ph, T - 0.51) + 0.045, c = min(G[o] + ph, T - 0.51) + 0.045; f(-SL.h, SR.h, a, c, true); }
    for (const q of [LO, HI]) if (q.bruch) { const u = q === LO ? uA : uE, g = min(G[0], G[1], G[2], G[3]) - 0.3; leibung(u, u, g, y0, 0, dicke, q === HI); if (!zwei && dicke > 0.8) { const a = S(u), c = S(q === LO ? A - q.innen : A + q.innen), s0 = min(a, c), s1 = max(a, c), o = IN - dicke; b.col(C.core, LAY.RUBBLE).k(0.8).a(0.55, 0.8).w(0, 0, 0, 0); b.fq(s1, g, o, s0, g, o, s0, y0, o, s1, y0, o); } }
    zeichne(); if (m !== 1) gang();
  }
  // Kurz vor dem Fall lehnt sich die Wand nach außen: Fuß fest, Krone 0,18, Bauch auf halber Höhe 0,08. An Ecken, Türmen und zu heileren Nachbarn läuft das auf null aus, am Knick zu einer schrägen Mauer (m = 0) schon in der Kachelmitte
  function lehne() {
    if (!neig) { b.warp = null; return; } const { l, r, m } = neig, g = min(G[0], G[1], G[2], G[3]), H = T - g, cx = b.cx, cz = b.cz, rx = b.rx, rz = b.rz, nx = b.nx, nz = b.nz, dick = !zwei; b.wx = nx; b.wz = nz;
    b.warp = (X, y, Z) => { const s = (X - cx) * rx + (Z - cz) * rz, t = max(0, min(1.15, (y - g) / H)), k = s < 0 ? m + (l - m) * min(1, -2 * s) : m + (r - m) * min(1, 2 * s), v = k * (0.18 * t + 0.08 * max(0, 1 - abs(2 * t - 1))); return dick ? v * max(0, min(1, ((X - cx) * nx + (Z - cz) * nz + 0.5) / 0.9)) : v; };
  }

  // ---------- Brustwehr: steht nur, wo die oberste Lage noch steht, und bröckelt zur Scharte hin ab ----------
  const weg = s => { const u = A + s * sg; let D = scharte(u); for (const q of M) if (q && q.w) D = max(D, q.w * min(1, 4 * (1 - abs(u - q.wc) / q.wb))); for (const q of [SL, SR]) if (q.bruch) D = max(D, 1.4 * ((q === SL ? -s : s) - q.bruch.sa + 0.26)); return D; }; // so viel fehlt an der Stelle s unter der Brustwehr
  function brustwehr(d) {
    const L = (d + 3) & 3, R = (d + 1) & 3, cL = el.k < 0 && E[L] === OUTER, cR = er.k < 0 && E[R] === OUTER, sl = !!SL.m && abs(SL.T - T) < 0.02, sr = !!SR.m && abs(SR.T - T) < 0.02, P = T + h0, yb = ring ? T - 0.18 : T - 0.1, o1 = ring ? -0.012 : -0.03, lay = ring ? LAY.ASHLAR : LAY.RUBBLE;
    const a = el.k > 0 ? -0.5 - PT : cL ? -0.5 : el.k < 0 ? -0.42 : -0.5 - el.x, c = er.k > 0 ? 0.5 : er.k < 0 && !cR ? 0.42 : 0.5 + er.x, kq = s => kl + (kr - kl) * (s + 0.5), wq = s => (WR[d] + (WR[R] - WR[d]) * (s + 0.5)) * 0.6, hoch = s => { const D = weg(s); return D < 0.02 ? P : max(yb, P - D - 0.13 * hash2(round((A + s * sg) * 18), d, 681)); };
    const g0 = -0.5 + (el.k > 0 ? 0.02 : cL ? -0.02 : el.k < 0 ? -IN : -el.x), g3 = 0.5 + (er.k > 0 ? -0.02 : cR ? 0.02 : er.k < 0 ? IN : er.x), gs = [g0, -0.17 + 0.1 * (hash2(x, z, 41 + d) - 0.5), 0.17 + 0.1 * (hash2(x, z, 51 + d) - 0.5), g3], stehen = []; b.grain = -1;
    const lauf = (s0, s1, zl, zr) => {
      if (s1 - s0 < 0.02) return; // am Knick zu einer schrägen Mauer endet sie in der Kachelmitte
      let X = [], H = [], I = [], heil = true; const m = ceil((s1 - s0) / 0.2); for (let j = 0; j <= m; j++) { const s = s0 + (s1 - s0) * j / m, h = hoch(s); X.push(s); H.push(h); I.push(h > P - 1e-6 ? h : max(yb, h - 0.07 * hash2(round((A + s * sg) * 18), d, 682))); if (h < P - 1e-6) heil = false; } if (heil) { X = [s0, s1]; H = [P, P]; I = [P, P]; } stehen.push([s0, s1]);
      for (let j = 0; j + 1 < X.length; j++) {
        const p = X[j], q = X[j + 1], h = H[j], e = H[j + 1], hi = I[j], ei = I[j + 1]; if (max(h, e) < yb + 0.03) continue; b.col(ring ? C.stone : C.low, lay, C.warm).k(kq(p), kq(q)).a(0.9, 1).m(wq(p), wq(q), wq(q), wq(p)).w(0, 0, 0, 0); b.fq(p, yb, o1, q, yb, o1, q, e, o1, p, h, o1); b.fq(q, yb, -PT, p, yb, -PT, p, hi, -PT, q, ei, -PT);
        if (!heil) b.col(C.cap, LAY.PLAIN, C.pale).k(kq(p)).a(0.95).m(h < P - 1e-6 ? 0.75 : 0.1, e < P - 1e-6 ? 0.75 : 0.1); b.fq(p, h, o1, q, e, o1, q, ei, -PT, p, hi, -PT);
      }
      b.col(ring ? C.stone : C.low, lay, C.pale).k(kq(s0)).a(0.85, 1).m(heil ? 0 : 0.5); const e = X.length - 1; if (zl && H[0] > yb + 0.02) b.fq(s0, yb, -PT, s0, yb, o1, s0, H[0], o1, s0, I[0], -PT); if (zr && H[e] > yb + 0.02) b.fq(s1, yb, o1, s1, yb, -PT, s1, I[e], -PT, s1, H[e], o1);
      if (ring) for (let q = 0; q < 3; q++) { // Gurtgesims, wie in parapet()
        const p0 = max(gs[q], s0) + 0.006, p1 = min(gs[q + 1], s1) - 0.006; if (p1 - p0 < 0.07 || min(hoch(p0), hoch(p1)) < yb + 0.08) continue; const r = hash2(x * 3 + q, z * 5 + d, 61), o = 0.012 + 0.022 * r, k = (q === 0 ? kl : q === 2 ? kr : (kl + kr) / 2) * (0.98 + 0.14 * hash2(q + x, z * 3, 63)), y = T - 0.335 + 0.02 * r; b.col(C.cap, LAY.PLAIN).k(k * 0.8, k * 0.8, k, k).a(0.7, 0.95); b.fq(p0, y, IN, p1, y, IN, p1, y + 0.075, o, p0, y + 0.075, o); b.k(k).a(0.95); b.fb(p0, p1, y + 0.075, T - 0.165 + 0.01 * r, IN, o, 1 | 4 | 8 | 16); b.fq(p0, y, IN, p0, y + 0.075, o, p0, y + 0.075, IN, p0, y + 0.075, IN); b.fq(p1, y + 0.075, o, p1, y, IN, p1, y + 0.075, IN, p1, y + 0.075, IN); }
      b.m(0);
    };
    const p = (nr - 1) * CN, m = n[nr - 1], y = (Y[nr - 1] + T) / 2; let an = false, s0 = 0, zl = false; // Läufe über alle stehenden Zellen der obersten Lage
    for (let j = 0; j <= m; j++) { const k = sg > 0 ? j : m - 1 - j, steht = j < m && (F[p + k] < 0.1 || Mt[p + k] === 3) && B[p + k] > 0.15, s = j < m ? S(P1[p + (sg > 0 ? k : k + 1)]) : 0; if (steht && !an) { an = true; s0 = j ? s : a; zl = true; if (!j && sl) { wert(A - 0.525 * sg, y); zl = wf > 0.1; } } if (!steht && an) { an = false; let zr = true; if (j === m && sr) { wert(A + 0.525 * sg, y); zr = wf > 0.1; } lauf(s0, j < m ? s : c, zl, zr); } }
    const traegt = (s, e) => stehen.some(q => s > q[0] - 0.02 && min(e, 0.5) < q[1] + 0.02), kk = (kl + kr) / 2;
    if (!ring) { for (let q = 0; q < 3; q++) { const r = hash2(x * 7 + q, z * 5 + d, 141), p0 = a + (c - a) * q / 3, p1 = a + (c - a) * (q + 1) / 3; if ((st && r < 0.12 + st * 0.3) || max(weg(p0), weg(p1), weg((p0 + p1) / 2)) > 0.03 || !traegt(p0, p1)) continue; const h = 0.075 + 0.05 * r; b.col(C.cap, LAY.PLAIN).k(kk * (0.9 + 0.24 * hash2(q, x * 3 + z, 143))).a(0.95, 1); b.fb(p0 + 0.012, p1 - 0.012, P - 0.005, P + h, -PT - 0.025, o1 + 0.03, 31); } return; }
    // Zinnen sitzen auf den Kachelgrenzen; die rechte zeichnet diese Kachel ganz, wenn die Mauer weiterläuft
    const zinne = (s, e, kz, f, cut, slit, stufe, g, ecke) => { if (max(weg(s), weg(e), weg((s + e) / 2)) > 0.05 || !traegt(s, e)) return; if (sr && e > 0.5) { wert(A + 0.64 * sg, y); if (wf > 0.1) return; } const u = round(A + (s + e) / 2 * sg), gr = floor(u / 3), l = ax ? x : z, fest = ecke || floor(hash2(gr, l, 691) * 3) !== u - gr * 3; if (!stufe || (fest && (stufe === 1 || (stufe === 2 && !ecke && hash2(u, l, 693) < 0.72)))) merlon(b, s, e, P, ZINNE - h0 + g, kz, f, cut, slit); else stumpf(s, e, P, kz, u * 7 + l); };
    const facet = el.k * er.k < 0, ungleich = q => 0.05 * (hash2(x + CXO[q], z + CZO[q], 81) - 0.5), bump = (cn, k) => (cn ? 0.09 : k > 0 ? 0.05 : 0);
    if (!sl && !(facet && el.k > 0)) zinne(a, -GAP, kl, 12, cL ? PT : 0, false, max(st, SL.m ? SL.m.st : 0), bump(cL, el.k) + ungleich(d), cL); if (facet && er.k > 0) return;
    zinne(GAP, sr ? 1 - GAP : c, kr, 12, 0, sr, max(st, SR.m ? SR.m.st : 0), bump(cR, er.k) + ungleich(R), cR);
  }
  // Abgeschlagene Zinne: schartiger Stumpf, oben frischer heller Bruch
  function stumpf(s0, s1, y, k, sd) {
    if (s1 - s0 < 0.07) return; // am Knick endet die Brüstung schon in der Kachelmitte
    const m = 3, o = -0.016, X = [], H = [], I = []; for (let j = 0; j <= m; j++) { const h = q => hash2(sd, j, q); X.push(s0 + (s1 - s0) * (j + (j && j < m ? 0.5 * (h(701) - 0.5) : 0)) / m); H.push(0.04 + 0.17 * h(702)); I.push(0.03 + 0.15 * h(703)); }
    for (let j = 0; j < m; j++) { b.col(C.stone, LAY.ASHLAR, C.pale).k(k).a(0.88, 1).m(0, 0, 0.35, 0.35); b.fq(X[j], y - 0.01, o, X[j + 1], y - 0.01, o, X[j + 1], y + H[j + 1], o, X[j], y + H[j], o); b.fq(X[j + 1], y - 0.01, -PT, X[j], y - 0.01, -PT, X[j], y + I[j], -PT, X[j + 1], y + I[j + 1], -PT); b.col(C.cap, LAY.PLAIN, C.pale).k(k * (0.96 + 0.1 * hash2(sd, j, 704))).a(1).m(0.8); b.fq(X[j], y + H[j], o, X[j + 1], y + H[j + 1], o, X[j + 1], y + I[j + 1], -PT, X[j], y + I[j], -PT); }
    b.col(C.stone, LAY.ASHLAR, C.pale).k(k * 0.95).a(0.9).m(0.3); b.fq(X[0], y - 0.01, -PT, X[0], y - 0.01, o, X[0], y + H[0], o, X[0], y + I[0], -PT); b.fq(X[m], y - 0.01, o, X[m], y - 0.01, -PT, X[m], y + I[m], -PT, X[m], y + H[m], o); b.m(0);
  }

  // ---------- Wehrgang innen: Bohlen auf Knaggen, gebrochen, hängend oder fort ----------
  function dielen(d, ganz) {
    const L = (d + 3) & 3, R = (d + 1) & 3, q0 = end(V, x, z, d, L, T), q1 = end(V, x, z, d, R, T), cl = q0.k, cr = q1.k, D = -0.44, ov = 0.09, a = cl > 0 ? -0.5 + D : cl < 0 ? (E[L] === OUTER ? -0.5 + PT - 0.04 : E[L] === INNER ? -0.5 - D : -0.4) : -0.5 - q0.x, c = cr > 0 ? 0.5 - ov : cr < 0 ? (E[R] === OUTER ? 0.5 - PT + 0.04 : 0.5 + (E[R] === INNER ? ov : IN)) : 0.5 + q1.x;
    b.frame(x + 0.5, z + 0.5, d); const m = max(1, round((c - a) / 0.235)), bw = (c - a) / m, gr = b.nx !== 0 ? 0 : 2, al = b.nx !== 0 ? 2 : 0, sd = b.rx || b.rz, traegt = (s, y = T - 0.03) => { if (!ganz) return true; wert(A + s * sd, y); return wf < 0.62 && wb > 0.7 && wb < 8; };
    const f1 = floor(hash2(x, z, 635 + d) * m), f2 = (f1 + 1 + floor(hash2(x, z, 637 + d) * max(1, m - 1))) % m, fehlt = [0, 0.1, 0.34, 0.66][st];
    for (let q = 0; q < m; q++) {
      const r = hash2(x * 11 + q, z * 7 + d, 101), r2 = hash2(x * 5 + q, z * 13 + d, 103), r3 = hash2(x * 7 + q, z * 3 + d, 631), s = a + q * bw, o = ov - 0.055 * r2, y = T + 0.022 + 0.012 * r2, fest = traegt(s + bw / 2); b.col(r2 > 0.62 ? C.boardGrey : C.board, LAY.PLANKS).k(tn * (0.82 + 0.36 * r)).a(0.96); b.grain = gr;
      if (st > 1 && (q === f1 || (q === f2 && st === 2))) { const g = 0.5 + 0.2 * (r3 - 0.5), l = 0.36 + 0.14 * r; b.a(0.9); bohle(s + bw / 2, T - 0.005, -0.02, s + bw / 2 + 0.12 * (r3 - 0.5), T - 0.005 - l * cos(g), -0.02 + l * sin(g) + 0.04, bw / 2 - 0.012, 0.018, 0.2 * (r - 0.5)); continue; } // hängt nur noch am Randbalken
      if (!fest || r3 < fehlt) continue; const kurz = st && r3 < fehlt + 0.16 ? 0.14 + 0.12 * r : 0; b.fb(s + 0.008, s + bw - 0.008, T - 0.03, y, D + 0.03 * r, o - kurz, 31);
    }
    // Randbalken und Knaggen
    b.grain = al; let p = max(cl < 0 ? -0.4 : a, -0.5 - q0.x), q = cr < 0 ? 0.4 : c; if (ganz && E[L] === RAW) p = -SR.bruch.sa - 0.16; if (ganz && E[R] === RAW) q = SL.bruch.sa + 0.2; b.col(C.beam, LAY.TIMBER).k(tn).a(0.7); b.fb(p, q, T - 0.13, T - 0.03, IN, 0, 1 | (cl < 0 ? 4 : 0) | (cr < 0 ? 8 : 0) | 16 | 2); b.grain = 1;
    for (const s of cl < 0 || cr < 0 ? [0] : [-0.25, 0.25]) { if (!traegt(s, T - 0.3)) continue; b.a(0.6, 0.75).k(tn * 1.05); b.fq(s - 0.035, T - 0.46, IN + 0.01, s + 0.035, T - 0.46, IN + 0.01, s + 0.035, T - 0.12, 0.05, s - 0.035, T - 0.12, 0.05); b.fq(s - 0.035, T - 0.12, 0.05, s + 0.035, T - 0.12, 0.05, s + 0.035, T - 0.12, IN, s - 0.035, T - 0.12, IN); b.fq(s - 0.035, T - 0.13, IN, s - 0.035, T - 0.46, IN + 0.005, s - 0.035, T - 0.46, IN + 0.01, s - 0.035, T - 0.12, 0.05); b.fq(s + 0.035, T - 0.46, IN + 0.01, s + 0.035, T - 0.46, IN + 0.005, s + 0.035, T - 0.13, IN, s + 0.035, T - 0.12, 0.05); }
    b.grain = -1;
  }
  function randsteine(d, ganz) { // niedrige Mauer innen
    const L = (d + 3) & 3, R = (d + 1) & 3, q0 = end(V, x, z, d, L, T), q1 = end(V, x, z, d, R, T), cl = q0.k, cr = q1.k, a = cl > 0 ? -0.72 : cl < 0 ? (E[L] === INNER ? -0.28 : -0.4) : -0.5 - q0.x, c = cr > 0 ? 0.5 : cr < 0 ? 0.42 : 0.5 + q1.x; b.frame(x + 0.5, z + 0.5, d); b.grain = -1; const sd = b.rx || b.rz;
    for (let q = 0; q < 3; q++) { const r = hash2(x * 11 + q, z * 7 + d, 121), s0 = a + (c - a) * q / 3 + 0.01, s1 = a + (c - a) * (q + 1) / 3 - 0.01; if (st && r < st * 0.26) continue; if (ganz) { let ok = true; for (const s of [s0, (s0 + s1) / 2, s1]) { wert(A + max(-0.499, min(0.499, s)) * sd, T - 0.03); if (wf > 0.55 || wb < 0.72 || wb > 8) ok = false; } if (!ok) continue; } b.col(C.cap, LAY.PLAIN).k(tn * (0.92 + 0.2 * r)).a(0.95); b.fb(s0, s1, T - 0.1, T + 0.02 + 0.03 * r, -0.24 - 0.05 * r, -0.06 + 0.03 * r, 31); }
  }
  // Notbohlen längs über die Lücken: meist frisches Holz, krumm hingelegt, darunter zwei Querhölzer. Hier stehen Leute, darum genau auf Ganghöhe und nie mit der Wand geneigt
  // Lage der Bohlen: Anzahl, Tiefe der vordersten, welche immer liegen (dort stehen Leute), Enden der kurzen Bretter, Tiefe der zwei Balken. Schräge Mauern sind breiter und bringen eigene Maße mit (K.bohlen)
  const BOHLEN = { n: 5, o: -0.186, fest: q => q > 0 && q < 4, kurz: [-0.24, 0.2, -0.78, 0.16], balken: [-0.29, -0.74] };
  function notbohlen(d) {
    b.frame(x + 0.5, z + 0.5, d); const L = K.bohlen?.(d) || BOHLEN, W = b.warp; b.warp = null; const voll = st === 3, lb = SL.bruch, rb = SR.bruch, l0 = lb ? -(lb.sa + 0.25) : voll ? (SL.m?.st === 3 ? -0.53 : -0.47) : rb.sa - 0.42, r0 = rb ? rb.sa + 0.25 : voll ? (SR.m?.st === 3 ? 0.53 : 0.47) : -(lb.sa - 0.42), pa = (x + z) & 1;
    const farbe = (h, q, anteil) => b.col(h(6) < anteil ? C.logPale : h(7) < 0.5 ? C.boardGrey : C.board, LAY.PLANKS).k(0.72 + 0.36 * h(8)).a(0.97);
    if (voll && !lb && !rb && hash2(x, z, 709) < 0.55) { // zwei Balken über die Lücke, darauf kurze Bretter quer: Enden stehen verschieden weit vor
      b.col(C.beam, LAY.TIMBER).k(1).a(0.75); for (const o of L.balken) bohle(-0.5, T - 0.034, o + 0.04 * (hash2(x, z, 711) - 0.5), 0.5, T - 0.034, o - 0.04 * (hash2(x, z, 712) - 0.5), 0.04, 0.032, 0, 3);
      for (let q = 0; q < 7; q++) { const h = e => hash2(x * 5 + q, z * 3 + d, 735 + e); if ((q === 0 || q === 6) && h(5) < 0.35) continue; farbe(h, q, 0.6); const s = (q - 3) * 0.153, g = 0.05 * (h(0) - 0.5), y = T + 0.014 + 0.012 * h(1) + 0.004 * pa; bohle(s - g, y, L.kurz[0] + L.kurz[1] * h(2), s + g, y, L.kurz[2] - L.kurz[3] * h(3), 0.064 + 0.009 * h(4), 0.018, 0.05 * (h(9) - 0.5), 3); } b.warp = W; K.bohlen?.(-1); return;
    }
    b.col(C.beam, LAY.TIMBER).k(0.95).a(0.75); for (const s of [l0 + (lb ? 0.36 : 0.16), r0 - (rb ? 0.36 : 0.16)]) bohle(s, T - 0.036, L.o + 0.036, s + 0.06 * (hash2(x, z, 711) - 0.5), T - 0.036, L.o - (L.n - 1) * 0.157 - 0.126, 0.042, 0.034, 0, 3);
    for (let q = 0; q < L.n; q++) { // außen fehlt oder endet mal eine
      const h = e => hash2(x * 5 + q, z * 3 + d, 713 + e), rand = !L.fest(q), o = L.o - q * 0.157 + 0.012 * (h(0) - 0.5), u = rand ? 0.6 * h(1) : 0.07 * h(1), v = h(2) < 0.5; if (rand && h(5) < 0.5) continue; const a = l0 + (lb ? -0.2 * h(3) : v ? u : 0.04 * h(4)), c = r0 + (rb ? 0.2 * h(3) : v ? -0.04 * h(4) : -u); if (c - a < 0.3) continue;
      farbe(h, q, voll ? 0.6 : 0.36); const y = T + 0.012 + 0.008 * (q & 1) + 0.004 * pa, g = (rand ? 0.12 : 0.06) * (h(9) - 0.5); bohle(a, y, o + g, c, y, o - g, 0.07 + 0.012 * h(11), 0.02, 0, 3); }
    b.warp = W; K.bohlen?.(-1);
  }

  // ---------- Loses: Brocken auf den Absätzen, vorstehende Steine im Kern, Schutthalde am Fuß ----------
  const steinfarbe = h => b.col(h > 0.72 ? C.warm : h > 0.42 ? C.stone : C.cap, LAY.PLAIN, C.pale);
  function lose(d, zahl) {
    for (let q = 0, m = 0; q < 14 && m < zahl; q++) { const h = e => hash2(x * 7 + q, z * 11 + d, 721 + e), s = -0.46 + 0.92 * h(0), t = zwei ? [0.1, 0.12, 0.38, 0.66][floor(h(1) * 4)] : 0.12, y = hoehe(s, t); if (y > T - 0.1 || y <= Y[0] + 0.01) continue; m++; const r = 0.06 + 0.05 * h(2); steinfarbe(h(3)).k(0.84 + 0.24 * h(4)).a(0.75, 1).m(0.3 * h(5)); b.stone(PX(s, IN - t), y + r * 0.45, PZ(s, IN - t), r * 1.25, r * 0.72, r * 0.95, h(6) * 6, 0.7 * (h(7) - 0.5)); }
    for (let q = 0, m = 0; q < 12 && m < zahl; q++) { const h = e => hash2(x * 13 + q, z * 5 + d, 731 + e), s = -0.44 + 0.88 * h(0), y = Y[0] + (T - Y[0]) * h(1), u = A + s * sg; let r = 0; while (r < nr - 1 && Y[r + 1] < y) r++; const p = r * CN; for (let k = 0; k < n[r]; k++) if (u > P0[p + k] + 0.05 && u < P0[p + k + 1] - 0.05 && F[p + k] < 8 && F[p + k] > 0.06 && (Mt[p + k] === 1 || Mt[p + k] === 2)) { m++; const e = 0.045 + 0.03 * h(2); steinfarbe(h(3)).k(0.62 + 0.2 * h(4)).a(0.7, 0.9).m(0); b.stone(PX(s, IN - F[p + k]), y, PZ(s, IN - F[p + k]), e * 1.3, e * 0.9, min(e, F[p + k] * 0.8), b.nx ? 1.57 : 0, 0.5 * (h(5) - 0.5)); break; } }
    b.m(0);
  }
  const frei = d => { const X = x + DX[d], Z = z + DZ[d], j = Z * N + X; return X >= 0 && Z >= 0 && X < N && Z < N && !w.occ[j] && !w.wk[j] && w.moat[j] !== 2; };
  function brocken(d, m, weit) {
    if (!frei(d)) return; b.frame(x + 0.5, z + 0.5, d); b.grain = -1; for (let q = 0; q < m; q++) { const h = e => hash2(x * 5 + q, z * 3 + d, 181 + e), s = -0.5 + h(0), o = 0.06 + weit * h(1) ** 1.4, r = 0.04 + 0.075 * h(2) ** 1.7 * (q ? 1 : 1.4), px = PX(s, o), pz = PZ(s, o); steinfarbe(h(3)).k(0.76 + 0.3 * h(4)).a(0.55, 0.95).m(0.25 * h(5)); b.stone(px, V.ground(px, pz) + r * 0.42, pz, r * 1.3, r * 0.78, r, q * 1.7 + h(6), 0.6 * (h(7) - 0.5)); } b.m(0);
  }
  // Halde: durchgehende Schräge am Mauerfuß, Höhe folgt den Stufen und läuft über Kachelgrenzen glatt weiter
  function halde(d) {
    if (!frei(d) || (b.linie && b.linie.clearance(x) < 1.4)) return; const H = [0, 0.07, 0.24, 0.44], e = q => (q.m ? (H[q.m.st] + H[st]) / 2 : q.bruch ? 0.5 : H[st] * 0.3); if (max(e(SL), e(SR), H[st]) < 0.1) return; b.frame(x + 0.5, z + 0.5, d); b.grain = -1; const m = 4, O = [-0.02, 0.18, 0.42, 0.74], Hh = [1, 0.66, 0.24, -0.05], P = [];
    for (let j = 0; j <= m; j++) { const s = -0.5 + j / m, k = s < 0 ? H[st] + (e(SL) - H[st]) * -2 * s : H[st] + (e(SR) - H[st]) * 2 * s; for (let q = 0; q < 4; q++) { const g = hash2(round((A + s * sg) * 4), q + d * 5, 741), o = O[q] * (q ? 0.55 + 0.45 * min(1, k * 3.4) + 0.3 * (g - 0.5) : 1), X = PX(s, o), Z = PZ(s, o); P.push([X, V.ground(X, Z) + (q < 3 ? k * Hh[q] * (0.78 + 0.5 * g) : -0.05), Z]); } }
    for (let j = 0; j < m; j++) for (let q = 0; q < 3; q++) { const a = P[j * 4 + q + 1], c = P[j * 4 + q + 5], f = P[j * 4 + q + 4], g = P[j * 4 + q], h = 0.86 + 0.24 * hash2(x * 4 + j, z * 3 + q, 743); b.col(C.core, LAY.RUBBLE, C.earth).k(h).a(0.62 + 0.1 * q, 0.86).m(q === 2 ? 0.75 : 0.2, q === 2 ? 0.75 : 0.2, 0.15, 0.15); b.quad(...a, ...c, ...f, ...g); } b.m(0);
  }

  // ---------- Kachel ----------
  const wl = [0, 0, 0, 0], wr = [0, 0, 0, 0];
  function schmuck(d, s0, s1) { // Efeu bleibt nur, wo ihm noch Mauer bleibt; Banner und Speier nur an heilen Stellen
    const e = E[d], schad = d === dk && (weg(-0.4) > 0 || weg(0.4) > 0 || weg(0) > 0) ? 2 : 0, gl = G[d], gr = G[(d + 1) & 3], halb = [1, 0.9, 0.42, 0.24], hl = SL?.m ? (halb[SL.m.st] + halb[st]) / 2 : halb[st], hr = SR?.m ? (halb[SR.m.st] + halb[st]) / 2 : halb[st], g = (gl + gr) / 2, q0 = end(V, x, z, d, (d + 3) & 3, T), q1 = end(V, x, z, d, (d + 1) & 3, T), dreh = d === dk ? 1 : -1;
    const lim = s => { const q = s * dreh, k = halb[st] + ((q < 0 ? hl : hr) - halb[st]) * min(1, 2 * abs(q)); let y = 9; if (dk === d || zwei) for (const j of [SL, SR]) if (j?.bruch) { const v = (j === SL ? -q : q) - j.bruch.sa; if (v > -0.05) y = T - (1 + floor(max(0, v) / j.bruch.l)) * j.bruch.dh - g - 0.06; } return [k, y]; };
    b.frame(x + 0.5, z + 0.5, d); b.w(0, 0, 0, 0); dressing(V, b, x, z, i, d, e, ring, max(st, schad), T, gl, gr, q0.k, q1.k, s0, s1, lim); foot(V, b, x, z, d, gl, gr, el.c < 0 && d === dk ? -0.44 : -0.5, 0.5);
  }
  function fuss(d, s0, s1, p0, p1, k0, k1) { // Sockel, bei geneigter Wand in der Mitte geteilt
    const g0 = G[d], g1 = G[(d + 1) & 3];
    const first = s0(IN), last = s1(IN);
    if (baseJoint(first, last) === null) return sockel(b, d, ring, s0, s1, g0, g1, p0, p1, k0, k1, V);
    const mix = (a, c, s) => a + (c - a) * (s - first) / (last - first);
    function slice(a, c) {
      const cut = baseJoint(a, c);
      if (cut !== null) { slice(a, cut); slice(cut, c); return; }
      sockel(b, d, ring, a === first ? s0 : () => a, c === last ? s1 : () => c,
        mix(g0, g1, a), mix(g0, g1, c), mix(p0, p1, a), mix(p0, p1, c), mix(k0, k1, a), mix(k0, k1, c), V);
    }
    slice(first, last);
  }
  // Check the whole footprint against the actual broken courses, including slanted edges.
  // An arch can straddle a breach even when its centre still has a solid backing.
  function supported(a, c, y0, y1, direction, back) {
    const left = A + (direction > 0 ? a : -c), right = A + (direction > 0 ? c : -a);
    if ((left < uA && LO.m?.st === 3) || (right > uE && HI.m?.st === 3)) return false;
    for (let r = 0; r < nr && Y[r] <= y1; r++) {
      if (Y[r + 1] < y0) continue;
      for (let j = r * CN, end = j + n[r]; j < end; j++) {
        if (min(P0[j], P1[j]) >= right) break;
        if (max(P0[j + 1], P1[j + 1]) <= left) continue;
        if (back ? B[j] !== dicke : F[j] !== 0) return false;
      }
    }
    return true;
  }
  function aussen(d, ganz) {
    const R = (d + 1) & 3; riegel(d, 0, ganz); wl[d] = SL.m ? 1 : 0; wr[d] = SR.m ? 1 : 0; const s0 = SL.bruch ? () => -SL.f : o => -0.5 + el.c * o - el.x, s1 = SR.bruch ? () => SR.f : o => 0.5 - er.c * o + er.x, f = (a, c, y0, y1) => supported(a, c, y0, y1, sg, false);
    b.w(TW[d], TW[R], TW[R], TW[d]); fuss(d, s0, s1, pl, pr, kl * (el.c > 0 ? 0.8 : 1), kr * (er.c > 0 ? 0.8 : 1)); if (ganz) stirn(false);
    if (ring) { relief(V, b, x, z, d, OUTER, f, max(pl, pr) + 0.08, T - 0.35, el.c < 0 ? s0(IN) + 0.04 : el.c > 0 ? s0(IN) + 0.02 : -0.62, er.c < 0 ? s1(IN) - 0.04 : er.c > 0 ? s1(IN) - 0.02 : 0.62, kl, kr); if (er.c < 0 && E[R] !== RAW && E[R] !== DOCK && straight(V, x, z, d, R)) quoins(b, pr + 0.05, T - 0.33, kr); }
    b.w(0, 0, 0, 0); brustwehr(d); if (st) lose(d, (ganz ? [0, 0, 3, 4] : [0, 0, 1, 2])[st]); schmuck(d, s0(IN), s1(IN)); b.frame(x + 0.5, z + 0.5, d); halde(d); brocken(d, (ganz ? [0, 4, 6, 7] : [0, 3, 4, 4])[st] || (SL.bruch || SR.bruch ? 3 : 0), [0, 0.45, 0.62, 0.8][st] || 0.5);
  }
  function stirn(hinten) { // offenes Ende des Sockels neben einer Bresche
    for (const q of [SL, SR]) if (q.bruch) { const re = (q === SR) !== hinten, s = re ? q.f : -q.f, g = min(G[0], G[1], G[2], G[3]) - 0.3, y = hinten ? min(pl, pr) : re ? pr : pl; b.col(C.core, LAY.RUBBLE).k(0.8).a(0.55, 0.8).m(0); re ? b.fq(s, g, 0.07, s, g, IN, s, y + 0.045, IN, s, y, -0.045) : b.fq(s, g, IN, s, g, 0.07, s, y, -0.045, s, y + 0.045, IN); }
  }
  function innen(d, ganz) { // Innenseite: Fläche kommt bei ganzen Riegeln schon von dort
    const e = E[d], R = (d + 1) & 3, L = (d + 3) & 3, ph = ring ? 0.56 : 0.3; if (!ganz) riegel(d, 1, false); const q0 = end(V, x, z, d, L, T), q1 = end(V, x, z, d, R, T), bl = ganz && SR.bruch, br = ganz && SL.bruch, s0 = bl ? () => -SR.f : o => -0.5 + q0.c * o - q0.x, s1 = br ? () => SL.f : o => 0.5 - q1.c * o + q1.x, k0 = TN[d], k1 = TN[R], p0 = min(G[d] + ph, T - 0.51), p1 = min(G[R] + ph, T - 0.51); b.frame(x + 0.5, z + 0.5, d); b.grain = -1; b.w(TW[d], TW[R], TW[R], TW[d]);
    fuss(d, s0, s1, p0, p1, k0 * (q0.c > 0 ? 0.8 : 1), k1 * (q1.c > 0 ? 0.8 : 1)); if (ganz) stirn(true); const sd = b.rx || b.rz, f = (a, c, y0, y1) => supported(a, c, y0, y1, sd, ganz);
    if (ring) relief(V, b, x, z, d, e, f, max(p0, p1) + 0.08, T - 0.18, q0.c < 0 ? s0(IN) + 0.04 : q0.c > 0 ? s0(IN) + 0.02 : -0.62, q1.c < 0 ? s1(IN) - 0.04 : q1.c > 0 ? s1(IN) - 0.02 : 0.62, k0, k1); b.w(0, 0, 0, 0);
    if (e === INNER) { (ring ? dielen : randsteine)(d, ganz); schmuck(d, s0(IN), s1(IN)); brocken(d, (ganz ? [0, 1, 3, 3] : [0, 0, 1, 2])[st], 0.6); } else if (e === PLAIN) { b.frame(x + 0.5, z + 0.5, d); b.col(C.cap, LAY.PLAIN).k(k0 * 1.04, k1 * 1.04).a(0.9); b.fb(-0.5, 0.5, T - 0.13, T + 0.012, IN - 0.05, 0, 17); }
  }
  // Stufen vor einer rohen Fläche: hier endet der Mauerzug an einer Ecke, der Riegel selbst kann nicht abtreppen
  function stufen(d) {
    const eL = E[(d + 3) & 3], eR = E[(d + 1) & 3], a0 = eL ? -0.4 : -0.5, a1 = eR ? 0.4 : 0.5; if (!eL && !eR) return; b.frame(x + 0.5, z + 0.5, d); const g = min(G[0], G[1], G[2], G[3]) - 0.3, H = T - g - 0.3, u = ring ? 1.15 : 0.66, dh = (H - u) / 3; b.grain = -1;
    for (let k = 1; k <= 3; k++) for (let j = 0; j < 2; j++) { const h = q => hash2(x * 3 + (q === 9 ? 0 : j), z * 5 + k + d * 7, 751 + q), m = 0.12 * (h(9) - 0.5), s = j ? m : a0, e = j ? a1 : m, y = T - k * dh + 0.1 * (h(1) - 0.5), o0 = k === 1 ? IN - 0.1 : IN + (k - 1) * 0.27 - 0.08, o1 = IN + k * 0.27 + 0.07 * (h(2) - 0.5), f = 0.86 + 0.2 * h(3); b.col(C.core, LAY.RUBBLE, C.pale).k(f * 0.9, f * 0.9, f, f).a(0.62, 0.9).m(0, 0, 0.35, 0.35); b.fb(s, e, g, y, o0, o1, 15); b.a(0.95).m(0.5); b.fb(s, e, y - 0.01, y, o0, o1, 16); } b.m(0);
  }
  function kachel(V_, b_, x_, z_, i_, T_, ring_, st_, tn_) {
    V = V_; b = b_; w = V.world; N = V.N; x = x_; z = z_; i = i_; T = T_; ring = ring_; st = st_; tn = tn_; hw = ring ? 3.2 : 1.8; const rd = riegelseite(i), op = (rd + 2) & 3; b.warp = null; wl.fill(0); wr.fill(0); SL = SR = null; dk = -1; zwei = false;
    if (rd >= 0) { aussen(rd, true); if (E[op] === OUTER) hinten(op); else if (E[op] === INNER || E[op] === PLAIN) innen(op, true); if (st === 3 || E[(rd + 1) & 3] === RAW || E[(rd + 3) & 3] === RAW) notbohlen(rd); }
    else { // Ecken, Abzweige, Enden: gewöhnliche Lauffläche, an Außenkanten um das Band schmaler, das der Riegel selbst belegt
      const e = q => (E[q] === DOCK ? EX[q] : E[q] === OUTER || E[q] === RAW ? IN - BAND : E[q] ? IN : 0); b.grain = -1; b.col(ring ? C.deck : C.lowDeck, ring ? LAY.ASHLAR : LAY.COBBLE).k(TN[0], TN[1], TN[2], TN[3]).a(0.86).m(0).w(TW[0], TW[1], TW[2], TW[3]); b.quad(x - e(3), T, z + 1 + e(0), x + 1 + e(1), T, z + 1 + e(0), x + 1 + e(1), T, z - e(2), x - e(3), T, z - e(2));
      for (let d = 0; d < 4; d++) if (E[d] === OUTER) aussen(d, false); else if (E[d] === INNER || E[d] === PLAIN) innen(d, false); else if (E[d] === RAW) { riegel(d, 2, false); wl[d] = SL.m ? 1 : 0; wr[d] = SR.m ? 1 : 0; stufen(d); }
    }
    for (let d = 0; d < 4; d++) if (E[d] === CONN || E[d] === DOCK) {
      // The stepped backs already follow the breach above the lower walkway.
      if (rd >= 0 && d === op && E[d] === CONN && V.topOf(i + DX[d] + DZ[d] * N) < T) continue;
      const l = (d + 3) & 3, r = (d + 1) & 3, B2 = q => E[q] === OUTER || E[q] === RAW, k = rd >= 0 ? 2 : 0.44; b.frame(x + 0.5, z + 0.5, d); b.w(TW[d], TW[r], TW[r], TW[d]); b.grain = -1; joint(V, b, x, z, i, d, T, TN[d], TN[r], ring, [B2(l) && wr[l] ? k : 0, B2(r) && wl[r] ? k : 0, B2(l) && st > 1 ? 0.45 : 0, B2(r) && st > 1 ? 0.45 : 0]); }
    b.warp = null; b.w(0, 0, 0, 0); b.m(0); b.grain = -1; if (ring && st < 2) deckProps(V, b, x, z, T, tn);
  }
  // freie Mauer ohne Innenseite: die zweite Außenseite behält ihre Fläche, nur ihre Zinnen leiden mit
  function hinten(d) {
    const L = (d + 3) & 3, R = (d + 1) & 3, ph = ring ? 0.56 : 0.3, q0 = end(V, x, z, d, L, T), q1 = end(V, x, z, d, R, T); b.frame(x + 0.5, z + 0.5, d); b.grain = -1; b.w(TW[d], TW[R], TW[R], TW[d]); fuss(d, SR.bruch ? () => -SR.f : o => -0.5 + q0.c * o - q0.x, SL.bruch ? () => SL.f : o => 0.5 - q1.c * o + q1.x, min(G[d] + ph, T - 0.51), min(G[R] + ph, T - 0.51), TN[d], TN[R]); stirn(true); b.w(0, 0, 0, 0);
    if (st > 1) for (const s of [-0.47, 0.04]) stumpf(s, s + 0.4, T + 0.02, TN[d], x * 3 + z + d + (s > 0 ? 5 : 0)); else parapet(V, b, x, z, i, d, T, ring, q0, q1, TN[d], TN[R]); schmuck(d, -0.5, 0.5); brocken(d, [0, 1, 3, 3][st], 0.6);
  }

  // ---------- Holz: Teile der Palisade ----------
  const holz = (h, frisch) => (frisch ? C.logPale : h > 0.55 ? C.logGrey : C.log);
  // gebrochener Pfahl: Stumpf und ein paar lange helle Splitter
  function bruchholz(ax_, ay, az, bx, by, bz, r, sd) {
    b.log(ax_, ay, az, bx, by, bz, r, 0, 6); let dx = bx - ax_, dy = by - ay, dz = bz - az; const l = sqrt(dx * dx + dy * dy + dz * dz) || 1, c0 = [b.r, b.g, b.b, b.lay]; dx /= l; dy /= l; dz /= l; b.col(C.logPale, LAY.TIMBER, C.char).k(0.95 + 0.15 * hash2(sd, 1, 801)).a(1).m(0);
    for (let q = 0; q < 3; q++) { const a = 2.1 * q + 6 * hash2(sd, q, 803), e = 0.09 + 0.17 * hash2(sd, q, 805), x0 = bx + cos(a) * r * 0.46, z0 = bz + sin(a) * r * 0.46; b.log(x0 - dx * 0.03, by - dy * 0.03, z0 - dz * 0.03, x0 + dx * 0.012, by + dy * 0.012, z0 + dz * 0.012, r * 0.5, e, 4); } b.r = c0[0]; b.g = c0[1]; b.b = c0[2]; b.lay = c0[3];
  }
  const stamm = (ax_, ay, az, bx, by, bz, r, tip) => { b.log(ax_, ay, az, bx, by, bz, r, tip, 6); b.log(ax_ + (bx - ax_) * 0.06, ay + (by - ay) * 0.06, az + (bz - az) * 0.06, ax_, ay, az, r * 1.004, 0, 6); }; // liegender Stamm, auch hinten zu
  // Drehkörper mit weichen Normalen: Ursprung o, Achse a, Profil [[Höhe, Radius], …], flach staucht eine Querrichtung. zu = Deckel oben
  function dreh(ox, oy, oz, ax_, ay, az, P, seg, zu = false, flach = 1) {
    let ux = 0, uy = 1, uz = 0; if (abs(ay) > 0.8) { ux = 1; uy = 0; } let t = ux * ax_ + uy * ay + uz * az; ux -= t * ax_; uy -= t * ay; uz -= t * az; t = 1 / sqrt(ux * ux + uy * uy + uz * uz); ux *= t; uy *= t; uz *= t; const wx = ay * uz - az * uy, wy = az * ux - ax_ * uz, wz = ax_ * uy - ay * ux, s = 1 / K.LAY_SCALE[b.lay]; if (b.n + P.length * seg * 3 + 40 > b.cap) b.grow(ceil(b.cap * 1.6)); const I = b.i;
    for (let j = 0; j + 1 < P.length; j++) {
      const [t0, r0] = P[j], [t1, r1] = P[j + 1], sl = (r0 - r1) / (abs(t1 - t0) + 1e-3), m = 1 / sqrt(1 + sl * sl), base = b.n; let q = b.ni;
      for (let e = 0; e <= seg; e++) { const c = cos(e / seg * 6.28319), f = sin(e / seg * 6.28319), nx = (ux * c + wx * f + ax_ * sl) * m, ny = (uy * c + wy * f + ay * sl) * m, nz = (uz * c + wz * f + az * sl) * m, v = e / seg * 6.283 * max(r0, r1) * s, X = (t, r) => [ox + ax_ * t + (ux * c * flach + wx * f) * r, oy + ay * t + (uy * c * flach + wy * f) * r, oz + az * t + (uz * c * flach + wz * f) * r], p = X(t0, r0), g = X(t1, r1); b.vert(p[0], p[1], p[2], nx, ny, nz, v, t0 * s, 0); b.vert(g[0], g[1], g[2], nx, ny, nz, v, t1 * s, 2); }
      for (let e = 0; e < seg; e++) { const o = base + e * 2; I[q++] = o; I[q++] = o + 2; I[q++] = o + 3; I[q++] = o; I[q++] = o + 3; I[q++] = o + 1; } b.ni = q;
    }
    if (zu) { const [t1, r1] = P[P.length - 1], base = b.n; let q = b.ni; for (let e = 0; e <= seg; e++) { const c = cos(e / seg * 6.28319), f = sin(e / seg * 6.28319); b.vert(ox + ax_ * t1 + (ux * c * flach + wx * f) * r1, oy + ay * t1 + (uy * c * flach + wy * f) * r1, oz + az * t1 + (uz * c * flach + wz * f) * r1, ax_, ay, az, c * r1 * s, f * r1 * s, 2); } b.vert(ox + ax_ * t1, oy + ay * t1, oz + az * t1, ax_, ay, az, 0, 0, 2); for (let e = 0; e < seg; e++) { I[q++] = base + e; I[q++] = base + e + 1; I[q++] = base + seg + 1; } b.ni = q; }
  }

  // ---------- Palisade: 1 ein Pfahl geknickt, 2 Lücke mit hängendem Riegel, 3 halb weg ----------
  // arm = Reichweite je Richtung, bent = Ecke, side(d) = Vorzeichen der Innenseite, rand[d] = 1: daneben ist die Palisade gefallen
  function palisade(V_, b_, x_, z_, i_, T_, st_, arm, bent, side, rand) {
    V = V_; b = b_; w = V.world; N = V.N; x = x_; z = z_; i = i_; T = T_; st = st_; b.warp = null; const cx = x + 0.5, cz = z + 0.5, L = [], hz = e => hash2(x, z, e); let a0 = arm[1] || arm[3] ? 1 : 0; if (arm[0] && arm[2]) a0 = 0;
    for (let d = 0; d < 4; d++) if (arm[d]) for (let t = bent ? 0.2 : 0.09; t < arm[d] - 0.02; t += 0.18) L.push({ x: cx + DX[d] * t, z: cz + DZ[d] * t, r: 0.092, d, q: (d - a0) & 1 ? 2 + t : d === a0 ? t : -t, t }); if (bent) L.push({ x: cx, z: cz, r: 0.118, d: a0, q: 0, t: 0 }); L.sort((a, c) => a.q - c.q);
    const m = L.length, j0 = st === 1 ? floor(hz(811) * m) : 1 + floor(hz(811) * max(1, m - 3)); // Mitte des Schadens
    L.forEach((p, j) => {
      const h = hash2(round(p.x * 40), round(p.z * 40), 301), h2 = hash2(round(p.x * 40), round(p.z * 40), 303), h3 = hash2(round(p.x * 40), round(p.z * 40), 813), g = V.ground(p.x, p.z), sd = side(p.d), lx = DX[p.d], lz = DZ[p.d], ox = -DZ[p.d] * sd, oz = DX[p.d] * sd, H = T - g, am = rand[p.d] ? max(0, 1 - (arm[p.d] - p.t) / 0.42) : 0, r = p.r * (0.94 + 0.14 * h);
      const bricht = st === 1 ? j === j0 : st === 2 ? j === j0 || j === j0 + 1 : st === 3 ? (j + (hz(815) < 0.5 ? 1 : 0)) % 2 === 0 || h3 < 0.16 : false, kurz = bricht || am > 0.4, zug = am ? 1 : j < j0 ? 1 : -1, w0 = [0.02, 0.03, 0.2, 0.3][st] + 0.24 * am, tl = (am ? w0 : st > 1 ? w0 * zug * (0.65 + 0.5 * h3) * (st === 3 && h2 < 0.35 ? -1 : 1) * (p.d === a0 ? 1 : -1) : w0 * (h - 0.5) * 2), tq = [0.02, 0.05, 0.13, 0.26][st] * (h2 - 0.62) * 2; // längs zur Lücke, quer eher nach innen
      const kohle = st > 1 && h3 > 0.42 ? 0.75 : 0.1 + 0.14 * (st > 0), oben = kurz ? H * (st === 1 && bricht ? 0.42 + 0.2 * h : am > 0.4 && !bricht ? 0.72 - 0.42 * am + 0.12 * h : 0.16 + 0.34 * h) : H - 0.24 + 0.13 * (h - 0.5) + (p.t ? 0 : 0.12), dx = (lx * tl + ox * tq), dz = (lz * tl + oz * tq), k = (0.86 + 0.3 * h) * TN[0]; b.col(holz(h2), LAY.TIMBER, C.char).k(k * 0.84, k * 0.84, k, k).a(0.55, 1).m(kohle * 0.9, 0, st > 1 ? kohle * (h > 0.4 ? 0.9 : 0.35) : 0, 0);
      const bx = p.x + dx * oben, by = g + oben * (1 - 0.5 * (dx * dx + dz * dz)), bz = p.z + dz * oben; if (!kurz) { if (st === 3 && h3 < 0.72) { const f = 0.52 + 0.3 * h; bruchholz(p.x, g - 0.12, p.z, p.x + (bx - p.x) * f, g + (by - g) * f, p.z + (bz - p.z) * f, r, j + x * 7); } else b.log(p.x, g - 0.12, p.z, bx, by, bz, r, 0.23, 6, st > 1 && kohle > 0.5 ? C.char : C.logPale); return; }
      bruchholz(p.x, g - 0.12, p.z, bx, by, bz, r, j + x * 7 + z * 3); const l = H - oben - 0.3; if (l < 0.35 || (st === 3 && h3 > 0.5)) return;
      if (st === 1) { const e = 0.35 * (h - 0.5); b.col(holz(h2), LAY.TIMBER).k(k).a(0.85, 1); b.log(bx + ox * 0.03, by + 0.03, bz + oz * 0.03, bx + (ox * 0.93 + lx * e) * l, by - 0.3 * l, bz + (oz * 0.93 + lz * e) * l, r * 0.96, 0.23, 6); } // abgeknickt, hängt nach außen
      else { const a = 6.28 * h, o = 0.34 + 0.24 * h2, X = p.x + ox * o, Z = p.z + oz * o, c = cos(a) * l * 0.5, e = sin(a) * l * 0.5; b.col(holz(h2), LAY.TIMBER, C.char).k(k).a(0.6, 0.9).m(kohle * 0.6); stamm(X - c, V.ground(X - c, Z - e) + r * 0.8, Z - e, X + c, V.ground(X + c, Z + e) + r * 0.8, Z + e, r, h3 < 0.5 ? 0.22 : 0); b.m(0); } // liegt davor
    }); b.m(0);
    // Riegel innen: ganz, in der Lücke gebrochen und hängend, oder fort. Dazu die Erdanschüttung wie bei der heilen Palisade
    const gx = L[min(m - 1, j0)], gq = gx ? gx.q : 0;
    for (let d = 0; d < 4; d++) {
      if (!arm[d]) continue; b.frame(cx, cz, d); const a = arm[d], sd = side(d), alo = d & 1 ? 0 : 2, o0 = sd > 0 ? 0.122 : -0.122; // Rahmen der Kante d: s quer, o längs
      for (const f of [0.6, 1.5]) {
        if ((st === 3 && f < 1) || (st > 1 && rand[d])) continue; const y = T - f - 0.078, hier = st > 1 && (d - a0) % 2 === 0 && f < 1, l = d === a0 ? gq : -gq, frei_ = hier && l > -0.12 ? max(0.1, l - 0.08) : 0; b.grain = alo; b.col(C.beam, LAY.TIMBER, C.char).k(1.08 * TN[1]).a(0.9).m(st > 1 ? 0.35 : 0);
        if (st === 3 && f > 1 && hz(817 + d) < 0.5) { bohle(o0, y, a - 0.5, o0 + sd * 0.12, V.ground(cx, cz) + 0.12, -0.5 + 0.08, 0.042, 0.04); continue; } // ein Ende liegt am Boden
        if (frei_) { bohle(o0, y, a - 0.5, o0 + sd * 0.05, y - (a - frei_) * 0.75 - 0.05, frei_ - 0.5, 0.042, 0.038); continue; } if (hier && l > -0.3) { bohle(o0, y, a - 0.5, o0 + sd * 0.04, y - 0.34, -0.42, 0.042, 0.038); continue; }
        b.fb(o0 - 0.037, o0 + 0.037, y - 0.042, y + 0.042, -0.5, a - 0.5, 31); b.col(C.rope, LAY.WICKER).k(0.95).a(0.9); b.grain = -1; const s = a * 0.5 - 0.5; b.fb(o0 - 0.047, o0 + 0.047, y - 0.057, y + 0.057, s - 0.035, s + 0.035, 31);
      }
      const g0 = V.ground(cx, cz), g1 = V.ground(cx + DX[d] * a, cz + DZ[d] * a); b.grain = -1; for (const s of [1, -1]) { b.col(C.earth, LAY.SOIL, C.turf).k(0.95 * TN[2]).a(0.8, 0.72).m(0.75, 0.75, 0.05, 0.05); s > 0 ? b.fq(0.36, g1 - 0.05, a - 0.5, 0.36, g0 - 0.05, -0.5, 0.05, g0 + 0.2, -0.5, 0.05, g1 + 0.2, a - 0.5) : b.fq(-0.36, g0 - 0.05, -0.5, -0.36, g1 - 0.05, a - 0.5, -0.05, g1 + 0.2, a - 0.5, -0.05, g0 + 0.2, -0.5); } b.m(0);
    }
  }

  // ---------- Geflickte Bresche: Achse, Außenseite und Reichweite aus den Nachbarn bestimmen, gezeichnet wird das Bohlwerk in bresche-bohlwerk.js ----------
  const werk = bohlwerk({ C, DX, DZ });
  function notschanze(V_, b_, x_, z_, i_, T_, st_, seite = -1) {
    const W = V_.world, K4 = V_.cls[i_], arm = [0, 1, 2, 3].map(d => { const X = x_ + DX[d], Z = z_ + DZ[d], j = Z * V_.N + X, q = V_.wkAt(X, Z), k = q ? null : V_.dockAt(X, Z); return q > 1 && !V_.verbaut(j) ? { l: 1, wand: 1, hoch: V_.topOf(j), unten: V_.ground(X + 0.5, Z + 0.5), niedrig: q === 2 } : q || V_.imBau(j) ? { l: 0.5, bau: 1 } : k ? { l: 0.6 + k.ext(x_, z_, d) } : W.occ[j] ? { l: 0.62 } : null; }), da = d => (arm[d] ? 1 : 0);
    const ost = da(1) + da(3) >= da(0) + da(2), A2 = ost ? [0, 2] : [1, 3]; let front = A2.includes(seite) ? seite : -1; if (front < 0 && W.wk[i_]) front = A2.find(f => kante(K4, f) === OUTER) ?? -1; // Außenseite: wie gebaut wurde, sonst aus der eigenen Einteilung, sonst aus der Nachbarmauer, sonst weg von der Hauptburg
    if (front < 0) for (const d of ost ? [1, 3] : [0, 2]) { const j = i_ + DX[d] + DZ[d] * V_.N; if (front < 0 && V_.wkAt(x_ + DX[d], z_ + DZ[d])) front = A2.find(f => kante(V_.cls[j], f) === OUTER) ?? -1; }
    if (front < 0) { const p = W.pl?.[W.wown[i_] >= 0 ? W.wown[i_] : 0]; front = (x_ + 0.5 - (p?.sx ?? 0)) * DX[A2[0]] + (z_ + 0.5 - (p?.sz ?? 0)) * DZ[A2[0]] >= 0 ? A2[0] : A2[1]; }
    const L = (front + 3) & 3, R = (front + 1) & 3, frei = { l: 0.5 }; werk(V_, b_, x_, z_, T_, st_, front, arm[L] || frei, arm[R] || frei, A2.filter(d => arm[d]).map(d => [d, arm[d]]));
  }
  // Kachel braucht den Riegel, wenn sie selbst, eine Nachbarkachel im Mauerzug oder die Kachel daneben gelitten hat
  function betroffen(V, i, st) { if (st) return true; const c = V.cls[i], w = V.world, N = V.N; for (let d = 0; d < 4; d++) { const e = kante(c, d); if (e === RAW) return true; if (e === CONN) { const j = i + DX[d] + DZ[d] * N; if (w.wk[j] > 1 && V.stage(j)) return true; } } return false; }

  return { kachel, betroffen, palisade, notschanze };
}
