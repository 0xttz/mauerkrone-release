// Ringmauer der Prussen: ein Wall aus Erde und Balken. Unten eine Boeschung aus Lehm und Gras mit Feldsteinen, darueber liegende Staemme mit Zangenkoepfen,
// oben eine Palisade mit Luecken fuer die Schuetzen. Hoehe, Wehrgang, Luecken und Anschluesse stimmen mit der Steinmauer in walls.js ueberein.
// kachel() zeichnet eine ganze Kachel, auch beschaedigt oder neben einer Bresche. farbe() uebersetzt, was walls.js selbst baut (Stufen, Pforten).
// Schraege Mauern stellt schraege.js: Es ruft beginne(), dann boden(), seite(), bruchseite() und pfosten() in seinen eigenen Rahmen auf.
import { LAY } from './textures.js';
import { lin } from './kit.js';
import { P } from './palette.js';
import { hash2 } from '../core/rng.js';
import { vnoise } from '../core/noise.js';

const { min, max, floor, abs, round, SQRT1_2 } = Math, CONN = 0, INNER = 1, OUTER = 2, RAW = 3, DOCK = 4, PLAIN = 5;
const dim = (c, k) => c.map(v => v * k), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const LEHM = lin('#6b5a41'), ERDE = lin('#5a5238'), FRISCH = lin('#54402d'), KERN = lin('#4a3a2a'), FELD = dim(P.rock, 0.92), HELL = lin('#a08a66'), BOHLE = lin('#857762');
const ROH = [mix(P.woodGrey, P.wood, 0.1), mix(P.woodGrey, P.wood, 0.4), mix(P.woodGrey, P.wood, 0.7), dim(mix(P.woodGrey, P.wood, 0.55), 0.86)];
export const LAGE = 0.215, KRONE = 2.2; // Stammlage; so viele Lagen Zeit braucht beim Wachsen die Pfahlreihe auf der Krone (mauer-bau.js)
const BRUCH = [[0, -0.3], [0.3, -0.22], [0.65, 0], [1, 0.32]]; // Boeschung der Bruchkante: Tiefe unter dem Gang (Anteil) -> Abstand von der Kachelkante
const bruchO = (f, v = 0) => { for (let k = 1; k < BRUCH.length; k++) if (f <= BRUCH[k][0] || k === BRUCH.length - 1) { const [a, p] = BRUCH[k - 1], [b, q] = BRUCH[k]; return p + (q - p) * min(1, max(0, (f - a) / (b - a))) + v; } };

// Litauen: dunkles Kiefernholz, weite Strecken mit Lehm verstrichen
const KIEFER = [0.35, 0.5, 0.65, 0.42].map((t, i) => dim(mix(P.oak, P.oakLight, t), i === 3 ? 0.86 : 1)), VERSTRICH = mix(P.plasterWarm, P.dirt, 0.42);
export function holzmauer({ C, IN, ZINNE, DX, DZ, E, EX, G, TN, end, joint, foot, boards, tuft }, litauen = false) {
  const STAMM = litauen ? KIEFER : ROH, verstrichen = (x, z, d) => litauen && hash2(floor((x + z) / 4), d, 989) < 0.62;
  const M = new Map([[C.stone, [STAMM[1], LAY.TIMBER]], [C.warm, [STAMM[2], LAY.TIMBER]], [C.grey, [STAMM[0], LAY.TIMBER]], [C.low, [STAMM[1], LAY.TIMBER]], [C.cap, [P.oak, LAY.TIMBER]], [C.deck, [BOHLE, LAY.PLANKS]], [C.lowDeck, [BOHLE, LAY.PLANKS]], [C.plinth, [ERDE, LAY.SOIL]], [C.core, [FRISCH, LAY.SOIL]]]), out = { c: null, lay: 0, c2: undefined };
  const farbe = (c, lay, c2) => { const q = M.get(c); out.c = q ? q[0] : c; out.lay = q ? q[1] : lay; out.c2 = c2 === C.warm ? undefined : c2; return out; };
  let V, b, x, z, T, ring, st, tn, LG = 0, QU = 2, SG = 1, HB = 0.5, BV = 0; // LG, QU: Maserung laengs und quer zur Wand. SG: Laufsinn der Kachelnummern. HB: halbe Laenge eines Wandstuecks. BV: so viel weiter reicht der Wall bis zu einer Bruchkante
  const achse = schraeg => { LG = schraeg ? 2 : b.rx ? 0 : 2; QU = 2 - LG; HB = schraeg ? SQRT1_2 / 2 : 0.5; BV = schraeg ? 0.1 : 0; }; // nach jedem Rahmen. Schraeg: Texturachsen der Wand, siehe quadSchraeg in schraege.js
  const PX = (s, o) => b.cx + b.rx * s + b.nx * (0.5 + o), PZ = (s, o) => b.cz + b.rz * s + b.nz * (0.5 + o), rau = (X, Z, e) => vnoise(X * 1.9, Z * 1.9, e), h = (q, e) => hash2(x * 31 + q, z * 7 + e, 971 + e);

  // Schaden an der Aussenseite: Mitte c, halbe Breite w, Tiefe nach unten y0 und nach innen dp. Benachbarte Ausbrueche wachsen an offenen Grenzen zusammen
  function loch(X, Z, d, stg, H) {
    const L = lochG(X, Z, d, stg, H); if (HB < 0.5) { L.c *= 0.45; L.w = min(L.w * 0.76, 0.3); } return L; // schraege Stuecke sind kuerzer
  }
  function lochG(X, Z, d, stg, H) {
    const q = e => hash2(X * 31 + d, Z * 7 + e, 971 + e), c = (q(1) - 0.5) * 0.3, tief = stg === 3 || q(6) < 0.45; if (stg === 1 || !tief) return { c, w: stg === 1 ? 0.17 : 0.27, y1: T - H * (0.2 + 0.16 * q(2)), y0: T - H * (0.4 + 0.14 * q(2)), dp: 0 };
    return stg === 2 ? { c, w: 0.22 + 0.12 * q(7), y1: T + 9, y0: T - H * (0.26 + 0.12 * q(2)), dp: 0.19 } : { c, w: 0.3 + 0.14 * q(7), y1: T + 9, y0: T - H * (0.46 + 0.16 * q(2)), dp: 0.2 + 0.01 * q(8) }; // dp hoechstens 0.23, sonst steht der Schuetze in der Kachelmitte in der Luft
  }
  // neben(s): Nummer der Nachbarkachel links (-1) oder rechts (1), wenn dieselbe Wand dort weiterlaeuft, sonst -1
  function wunde(i, d, H, gerade, neben, tief = 9, tiefN = 9) { // tief, tiefN: so tief darf der Ausbruch hier und nebenan hoechstens in den Gang reichen
    if (!st) return null; const W = loch(x, z, d, gerade ? st : 1, H), N = V.N; W.dp = min(W.dp, tief); W.l = W.c - W.w; W.r = W.c + W.w; W.yl = W.yr = W.y0; W.dl = W.dr = W.dp; if (!W.dp) return W;
    for (const s of [-1, 1]) { const j = neben(s); if (j < 0 || V.world.wk[j] !== 3 || abs(V.topOf(j) - T) > 0.02 || V.stage(j) < 2) continue; const U = loch(j % N, floor(j / N), d, V.stage(j), H); U.dp = min(U.dp, tiefN); if (!U.dp || hash2(min(i, j), d, 972) > 0.68) continue; if (s < 0) { W.l = -HB; W.nl = U; W.yl = (W.y0 + U.y0) / 2; W.dl = (W.dp + U.dp) / 2; } else { W.r = HB; W.nr = U; W.yr = (W.y0 + U.y0) / 2; W.dr = (W.dp + U.dp) / 2; } }
    return W;
  }
  const nebenan = (i, d) => s => { const q = (d + (s < 0 ? 3 : 1)) & 3, j = i + DX[q] + DZ[q] * V.N, a = (V.cls[j] >> (4 * d)) & 15, g = (V.cls[j] >> (4 * q)) & 15; return E[q] === CONN && a === OUTER && (g === CONN || g === DOCK) ? j : -1; };
  const tiefe = (W, s) => { const t = (s - W.l) / (W.r - W.l), f = (a, m, b) => t < 0.5 ? a + (m - a) * t * 2 : m + (b - m) * (t * 2 - 1); return [f(W.yl, W.y0, W.yr), f(W.dl, W.dp, W.dr)]; };

  // Laufbohlen quer zur Mauer. W = Ausbruch an der Kante d
  function gang(W, d) {
    const rand = q => (E[q] === DOCK ? 0.5 + EX[q] : E[q] === RAW ? 0.5 + BRUCH[0][1] : E[q] ? 0.5 + IN : 0.5), quer = E[0] === OUTER || E[0] === INNER || E[2] === OUTER || E[2] === INNER;
    const Q = d < 0 ? 0 : d; b.frame(x + 0.5, z + 0.5, Q); boden(W, -rand((Q + 3) & 3), rand((Q + 1) & 3), -rand((Q + 2) & 3) - 0.5, rand(Q) - 0.5, quer ? 2 : 0);
  }
  // Laufflaeche von l bis r und t bis v, mit der Kerbe des Ausbruchs W an der Kante v
  function boden(W, l, r, t, v, quer) {
    const k = tn * 1.04; b.col(BOHLE, LAY.PLANKS).k(k).a(0.88); b.grain = quer; const feld = (a, c, o0, o1) => { if (c - a > 0.01 && o1 - o0 > 0.01) b.fq(a, T, o1, c, T, o1, c, T, o0, a, T, o0); };
    if (!W || !W.dp) { feld(l, r, t, v); return; } const a = max(l, W.l), c = min(r, W.r); feld(l, a, t, v); feld(c, r, t, v);
    for (let q = 0; q < 4; q++) { const p = a + (c - a) * q / 4, u = a + (c - a) * (q + 1) / 4, o0 = IN - tiefe(W, p)[1], o1 = IN - tiefe(W, u)[1]; b.fq(p, T, o0, u, T, o1, u, T, t, p, T, t); }
    for (let q = 0; q < 3; q++) { const s = a + (c - a) * (q + 0.3 + 0.4 * h(q, 3)) / 3, e = 0.05 + 0.2 * h(q, 4), o = IN - tiefe(W, s)[1]; if (h(q, 10) < 0.35) continue; b.col(HELL, LAY.PLANKS).k(k * 0.9); b.fq(s - 0.07, T - 0.05 - e * 0.5, o + e, s + 0.07, T - 0.03 - e * 0.5, o + e * 0.8, s + 0.08, T + 0.006, o - 0.02, s - 0.08, T + 0.006, o - 0.02); }
  }
  // Ein Stamm der Wand von a bis c, drei Flaechen im Halbrund. sa, sc: Ende gesplittert
  // za, zc: Dort endet die Kachel mitten in der Wand. Beginnt an dieser Stelle ein neuer Stamm, schiebt er sich ein Stueck unter seinen Nachbarn, sonst scheint Licht durch die Fuge
  const SPLIT = 1, EXPOSED = 2;
  function stamm(a, c, y, u, v, j, k, sa, sc, za, zc) {
    const lang = HB < 0.5 ? 4 : 3, nr = u + (j * (lang - 1)) % lang; if (c - a < 0.04) return; const id = floor(nr / lang), f = hash2(id, j * 5 + v * 3, 973), g = hash2(id, j * 7 + v, 974), p = LAGE / 2, kk = k * (0.84 + 0.3 * g), o = IN + 0.035 + 0.02 * f, i = IN - 0.03; b.als(y); if (((nr % lang) + lang) % lang === 0) { if (SG > 0 ? za && !sa : false) a -= 0.045; if (SG < 0 ? zc && !sc : false) c += 0.045; } b.grain = LG;
    (verstrichen(x, z, b.rx ? 1 : 0) ? b.col(dim(VERSTRICH, 0.88 + 0.2 * f), LAY.PLASTER, C.char) : b.col(STAMM[floor(f * 3.99)], litauen ? LAY.TIMBER : LAY.BARK, C.char)).a(0.8, 0.92).m(st > 1 ? 0.35 * g : 0); b.k(kk * 0.66, kk * 0.66, kk * 0.86, kk * 0.86); b.fq(a, y - p, i, c, y - p, i, c, y - p * 0.45, o, a, y - p * 0.45, o); b.k(kk * 0.94, kk * 0.94, kk * 1.06, kk * 1.06); b.fq(a, y - p * 0.45, o, c, y - p * 0.45, o, c, y + p * 0.45, o, a, y + p * 0.45, o); b.k(kk * 1.06, kk * 1.06, kk * 0.8, kk * 0.8); b.fq(a, y + p * 0.45, o, c, y + p * 0.45, o, c, y + p, i, a, y + p, i);
    b.m(0);
    for (const [q, s, cut] of [[-1, a, sa], [1, c, sc]]) if (cut) {
      // Only a breach exposes the full cross section. Match the three faces of the half-log.
      if (cut === EXPOSED) {
        const rise = q * p;
        b.col(HELL, LAY.TIMBER).k(kk * 0.88).a(0.82);
        b.fq(s, y - rise, i, s, y + rise, i, s, y + rise * 0.45, o, s, y - rise * 0.45, o);
      }
      const w = min(0.5, c - a) * q; b.col(HELL, LAY.TIMBER).k(kk * 0.7).a(0.7); q > 0 ? b.fq(s, y - p, i, s - w, y - p, i, s - w, y + p, i, s, y + p, i) : b.fq(s - w, y - p, i, s, y - p, i, s, y + p, i, s - w, y + p, i); /* Rueckseite: Hier ragt der Stamm ins Freie */ const l = (0.07 + 0.09 * hash2(j, x * 5 + z + q, 975)) * q, t = y + p * (hash2(j + 9, x + z * 5, 976) - 0.5); b.col(HELL, LAY.TIMBER).k(kk).a(0.95); q > 0 ? b.fq(s, y - p * 0.7, o - 0.01, s + l, t - 0.012, o + 0.01, s + l * 0.8, t + 0.03, o + 0.005, s, y + p * 0.7, o - 0.01) : b.fq(s + l, t - 0.012, o + 0.01, s, y - p * 0.7, o - 0.01, s, y + p * 0.7, o - 0.01, s + l * 0.8, t + 0.03, o + 0.005); } b.als();
  }
  const pfahl = (s, o, y0, y1, r, kohle, kurz) => { const X = PX(s, o), Z = PZ(s, o), f = hash2(round(X * 50), round(Z * 50), 977), g = hash2(round(X * 50), round(Z * 50), 978), t = kurz ? 0 : 0.17, k = 0.12 * (st > 1 ? (g - 0.5) * st * 0.5 : 0); b.col(STAMM[floor(f * 3.99)], LAY.BARK, C.char).k((0.84 + 0.3 * g) * tn).a(0.8, 1).m(kohle * 0.3, kohle * 0.3, kohle, kohle); b.log(X, y0, Z, X + b.rx * k + b.nx * 0.03 * (f - 0.3), y1 - t + 0.07 * (g - 0.5), Z + b.rz * k + b.nz * 0.03 * (f - 0.3), r * (0.92 + 0.16 * f), t, 6, kohle > 0.6 ? C.char : HELL); b.m(0); };

  // Palisade auf der Mauerkrone von a bis c. L: Pfaehle [Stelle, 0 niedrig vor dem Schuetzen | 1 hoch | 2 Eckpfahl]
  function krone(d, { a, c, L, rl, rr }, W) {
    const hoch = T + (ring ? ZINNE : 0.4), tief = T + (ring ? 0.3 : 0.36);
    L.forEach(([s, art], q) => { const y = art > 1 ? hoch + 0.06 : art ? hoch : tief, in_ = W && W.dp && s > W.l - 0.03 && s < W.r + 0.03, f = h(q, 5 + d), kohle = st > 1 ? 0.25 + 0.7 * f : 0; if (in_) { if (f < 0.45 || st > 2) return; } const ab = in_ || (st === 1 && q === 1 + floor(h(d, 9) * 2)) || (st === 2 && f > 0.72) || (st === 3 && f > 0.4) || ((rl || rr) && f > 0.6); pfahl(s, IN + 0.075, T - 0.46 + 0.05 * f, ab ? T + 0.02 + 0.3 * f * (y - T) : y, 0.09, kohle, ab); });
    const teile = W && W.dp ? [[a, W.l], [W.r, c]] : [[a, c]]; for (const [p, q] of teile) if (q - p > 0.08) for (const [y, e] of ring ? [[T + 0.1, 0.075], [T + 0.27, 0.045]] : [[T + 0.14, 0.07]]) { b.als(T + KRONE * LAGE); b.grain = LG; b.col(STAMM[2], LAY.BARK).k(tn * 1.02).a(0.9, 1); b.fb(p, q, y - e, y + e, IN - 0.02 - 2 * e, IN - 0.01, 2 | 16 | 4 | 8 | 1); b.als(); } // die Riegel binden die Pfähle und kommen nach ihnen
  }
  // Enden und Pfaehle an einer Kante der geraden Kachel. Hohe Pfaehle an den Kachelgrenzen, niedrige in der Mitte vor dem Schuetzen
  function reihe(d, el, er, i, S) {
    const L = (d + 3) & 3, N = V.N, w = V.world, weiter = j => w.wk[j] === w.wk[i] && ((V.cls[j] >> (4 * d)) & 15) === OUTER && abs(V.topOf(j) - T) < 0.02, sl = E[L] === CONN && el.k === 0 && !el.x && weiter(i + DX[L] + DZ[L] * N);
    S.a = S.rl ? -0.14 : el.c < 0 ? -0.5 - IN + 0.05 : el.k > 0 ? -0.5 : -0.5 - el.x; S.c = S.rr ? 0.14 : er.c < 0 ? 0.5 + IN - 0.05 : er.k > 0 ? 0.42 : 0.5 + er.x; S.L = [];
    for (const s of [-0.5, -0.33, -0.11, 0.11, 0.33, 0.5]) { if (s < S.a - 0.001 || s > S.c + 0.001 || (s === -0.5 && sl)) continue; S.L.push([s, abs(s) < 0.2 ? 0 : 1]); } if (el.c < 0 && !S.rl) S.L.push([S.a + 0.02, 2]); if (er.c < 0 && !S.rr) S.L.push([S.c - 0.02, 2]);
  }
  // Runder Feldstein, halb in der Erde
  function feldstein(X, Y, Z, r, f, g) {
    const ring = (scale, height) => Array.from({ length: 6 }, (_, j) => {
      const angle = j * Math.PI / 3 + f * 6, radius = r * scale * (0.85 + 0.35 * hash2(j, round(f * 99), 979));
      return [X + Math.cos(angle) * radius * 1.3, Y + height * r, Z + Math.sin(angle) * radius];
    });
    let row = ring(1, -0.7);
    function rise(next) {
      for (let j = 0; j < 6; j++) {
        const k = (j + 1) % 6;
        b.quad(...row[k], ...row[j], ...next[j], ...next[k]);
      }
      row = next;
    }
    if (r > 0.12) rise(ring(0.95, 0.25));
    rise(ring(0.5, 0.72 + 0.1 * g));
    b.quad(...row[3], ...row[2], ...row[1], ...row[0]);
    b.quad(...row[0], ...row[5], ...row[4], ...row[3]);
  }
  // Normalen der letzten Flaeche nach oben neigen: Auf der Boeschung bleibt im Winter Schnee liegen
  const hoch4 = k => { const A = b.nn; for (let q = b.n - 4; q < b.n; q++) { const o = q * 3, y = A[o + 1] + k, l = 1 / Math.hypot(A[o], y, A[o + 2]); A[o] *= l; A[o + 1] = y * l; A[o + 2] *= l; } };
  // Erdboeschung: laeuft in Weltmaß ueber Kachelgrenzen und Ecken durch
  function boeschung(d, { s0, s1, gs, kl, kr, rl, rr, tief }, H, he, oo) {
    const zellen = b.zellen; b.zellen = -1; // Erde wächst ohne Stufen (lagenStoff in mauer-bau.js)
    const n = 4, Q = []; for (const [f, o] of [[-0.12, oo + 0.02], [0.42, oo * 0.72 + 0.02], [1, IN + 0.05]]) { const Z = []; for (let q = 0; q <= n; q++) { let a = s0(o), c = s1(o); const y = he * f, br = bruchO(1 - y / H, BV); if (rl) a = -HB - br; if (rr) c = HB + br; let s = a + (c - a) * q / n; const X = PX(s, o), Zz = PZ(s, o), r = rau(X, Zz, 981), r2 = rau(X, Zz, 982), O = o + (f === 1 ? 0 : 0.13 * (r2 - 0.45)); if (q === 0 && !rl) s = s0(O); if (q === n && !rr) s = s1(O); Z.push([s, f < 0 ? min(gs(s) - tief, V.ground(PX(s, O), PZ(s, O)) - tief) : gs(s) + y + (f < 1 ? 0.16 : 0.42) * (r - 0.5), O, r, r2]); } Q.push(Z); }
    for (let e = 0; e < 2; e++) for (let q = 0; q < n; q++) { const A = Q[e][q], B = Q[e][q + 1], D = Q[e + 1][q + 1], F = Q[e + 1][q], k = (kl + kr) / 2, m = p => min(1, max(0, (e ? 1.5 : 1.75) * (p[4] - 0.2))); b.grain = -1; b.col(LEHM, LAY.SOIL, C.turf).k(k * (0.74 + 0.3 * A[3]), k * (0.74 + 0.3 * B[3]), k * (0.8 + 0.34 * D[3]), k * (0.8 + 0.34 * F[3])).a(e ? 0.9 : 0.72, e ? 0.82 : 0.9).m(m(A), m(B), m(D) * 0.8, m(F) * 0.8); b.fq(A[0], A[1], A[2], B[0], B[1], B[2], D[0], D[1], D[2], F[0], F[1], F[2]); hoch4(e ? 0.22 : 0.4); } b.m(0);
    for (const [on, q] of [[rl, 0], [rr, n]]) if (on) for (let e = 0; e < 2; e++) { const A = Q[e][q], F = Q[e + 1][q], i = IN - 0.16; b.col(FRISCH, LAY.SOIL).k(tn * 0.84).a(0.76, 0.84); const p = [[A[0], A[1], i], [A[0], A[1], A[2]], [F[0], F[1], F[2]], [F[0], F[1], i]], [f, g, u, v] = q ? [p[1], p[0], p[3], p[2]] : p; b.fq(...f, ...g, ...u, ...v); } // Schnittflaeche an der Bruchkante, schliesst an den Querschnitt des Walls an
    b.zellen = zellen;
    // A diagonal joint can have several short bank segments in a single tile.
    const count = min(3, max(1, floor((s1(0) - s0(0)) * 3)));
    for (let q = 0; q < count; q++) { const f = h(q + d * 5, 11), g = h(q + d * 5, 12), t = (q + 0.2 + 0.6 * f) / count, u = 0.04 + 0.5 * g * g, o = oo + (IN + 0.05 - oo) * u + 0.02, s = s0(o) + (s1(o) - s0(o)) * t, y = gs(s) + he * u, r = 0.08 + 0.07 * f; if ((rl && s < 0.1) || (rr && s > -0.1)) continue; if (f + g > 0.75) { b.col(FELD, LAY.ROCK, C.moss).k(tn * (0.78 + 0.34 * g)).a(0.72, 1).m(0.5 * f, 0.5 * f, 0.1, 0.1); b.als(y + LAGE); feldstein(PX(s, o), y, PZ(s, o), r, f, g); b.als(); b.m(0); } if (g > 0.35) { b.als(y + LAGE); tuft(b, PX(s + 0.15, o + 0.04), y - 0.03, PZ(s + 0.15, o + 0.04), 0.14 + 0.13 * f, false, x * 3 + z * 7 + q, 3); b.als(); } }
  }
  // Abgerutschte Erde: vom Gang durch die Luecke bis vor den Wall. Freie Raender laufen in der Boeschung aus, offene schliessen an die Nachbarkachel an
  function rutsch(W, he, oo, g) {
    const n = 6, L = [1, 1.05, 1.08, 1.04, 1.2, 1.34], Q = L.map((k, e) => Array.from({ length: n + 1 }, (_, q) => {
      const m = (W.l + W.r) / 2, a = W.nl ? W.l : m + (W.l - m) * k, c = W.nr ? W.r : m + (W.r - m) * k, rand0 = (q === 0 && !W.nl ? -1 : q === n && !W.nr ? 1 : 0), s = a + (c - a) * q / n + (e > 2 ? 0.08 * rand0 : 0), [y0, dp] = tiefe(W, min(W.r, max(W.l, s))), r = rau(PX(s, 0) * 1.7, PZ(s, 0) * 1.7, 983 + e), f = rau(PX(s, 0) * 0.8, PZ(s, 0) * 0.8, 990), rand = rand0 !== 0, weit = 0.12 + 0.55 * f;
      const [o, y] = [[IN - dp, T - 0.012], [IN - dp * 0.5, T - (T - y0) * 0.6], [IN + 0.03, y0], [oo * 0.72 + 0.1 * f + 0.04, g + he * (0.5 + 0.22 * f)], [oo + 0.05 + weit * 0.5, g + he * 0.2 * (0.6 + f)], [oo + 0.1 + weit, g - 0.06]][e];
      const offset = o + (e > 2 ? (rand ? -0.1 : 0.1 * (r - 0.4)) : 0);
      if (e === 5) return [s, min(y, V.ground(PX(s, offset), PZ(s, offset)) - 0.1), offset, r];
      return [s, y + (e ? 0.13 * (r - 0.5) : 0) - (rand && e > 2 ? 0.05 : 0), offset, r];
    }));
    b.grain = -1; for (let e = 0; e < L.length - 1; e++) for (let q = 0; q < n; q++) { const A = Q[e + 1][q], B = Q[e + 1][q + 1], D = Q[e][q + 1], F = Q[e][q], k = tn * [0.62, 0.72, 0.9, 1, 1][e], k2 = tn * [0.74, 0.62, 0.72, 0.9, 1][e], M = p => min(1, p[3] * (e < 2 ? 0.7 : 1.3)); b.col(FRISCH, LAY.SOIL, LEHM).k(k * (0.72 + 0.5 * A[3]), k * (0.72 + 0.5 * B[3]), k2 * (0.72 + 0.5 * D[3]), k2 * (0.72 + 0.5 * F[3])).a(0.86, 0.9).m(M(A), M(B), M(D), M(F)); b.fq(A[0], A[1], A[2], B[0], B[1], B[2], D[0], D[1], D[2], F[0], F[1], F[2]); } b.m(0);
    for (const [q, zu] of [[0, W.nl], [n, W.nr]]) if (!zu) { const A = Q[0][q], B = Q[1][q], D = Q[2][q], s = q ? W.r : W.l, p = [[s, T - 0.012, IN + 0.02], [s, T - 0.012, A[2]], [B[0], B[1], B[2]], [D[0], D[1], IN + 0.02]]; b.col(KERN, LAY.SOIL).k(tn).a(0.75); const [e, f, g2, i] = q ? p : [p[1], p[0], p[3], p[2]]; b.fq(...i, ...g2, ...f, ...e); b.fq(...g2, ...i, ...e, ...f); const u0 = q ? s - 0.01 : s - 0.17, u1 = u0 + 0.18, yu = D[1] - LAGE; b.fq(u0, yu, IN - 0.028, u1, yu, IN - 0.028, u1, T - 0.02, IN - 0.028, u0, T - 0.02, IN - 0.028); }
    for (let q = 0; q < 3; q++) { const f = h(q, 20), r = h(q, 21); if (f > 0.55) continue; const s = W.l + (W.r - W.l) * (0.15 + 0.7 * r), [y0, dp] = tiefe(W, s), y = T - (T - y0) * (0.25 + 0.5 * f), o = IN - dp * 0.5; b.col(STAMM[q], LAY.BARK, C.char).k(tn * 0.85).a(0.7, 1).m(0.3 * r); b.log(PX(s, o - 0.1), y, PZ(s, o - 0.1), PX(s + 0.2 * (r - 0.5), o + 0.22 + 0.25 * f), y - 0.12 * r, PZ(s + 0.2 * (r - 0.5), o + 0.22 + 0.25 * f), 0.075, 0.1, 6, HELL); b.m(0); } // Zangen, die im Wall steckten
    for (let q = 0; q < st + 1; q++) { const f = h(q, 14), r = h(q, 15); if (r < 0.25) continue; const s = W.c + (f - 0.5) * 0.9, o = oo + 0.12 + 0.5 * r, l = 0.22 + 0.34 * f, a = 1.3 * (r - 0.5) + (q & 1 ? 1.2 : 0), c = Math.cos(a) * l, e = Math.sin(a) * l;
      // Fit both ends to the slope and keep the fallen log straight across a bend.
      const strip = b.linie, point = (p, t) => {
        const X = PX(p, t), Z = PZ(p, t), pos = [X, Z];
        if (strip) strip.lege(X, Z, pos);
        return [pos[0], V.ground(X, Z) + 0.06, pos[1]];
      };
      const start = point(s - c, o - e * 0.5), end = point(s + c, o + e * 0.5);
      b.linie = null;
      b.col(STAMM[q & 3], LAY.BARK, C.char).k(tn * 0.95).a(0.75, 1).m(st > 2 ? 0.5 * f : 0.1);
      b.log(...start, ...end, 0.09, f > 0.5 ? 0.16 : 0.05, 6, HELL, true);
      b.linie = strip;
      b.m(0);
    }
  }
  // Eine Wandseite im Rahmen des Aufrufers: s laengs von s0(o) bis s1(o), o nach aussen. S: e Kantenart, gs(s) Boden (gl, gr an den Enden), kl, kr Helligkeit, rl, rr Bruchkante, fl, fr freie Ecke,
  // u, v Nummer der Kachel laengs und quer, sg Laufsinn, glatt = ohne Ecke, frei = Platz fuer die Boeschung, tief = so weit reicht der Wall in den Boden, a, c, L Krone. W = Ausbruch
  const ende = (f, s) => s * max(s * f(IN), s * f(IN - 0.03), s * f(IN + 0.035)); // bis dorthin reichen die Staemme, damit an Ecken und Knicken kein Spalt bleibt
  function seite(d, S, W) {
    const { e, s0, s1, gl, gr, kl, kr, rl, rr, u, v, sg, glatt } = S; SG = sg; const k = (kl + kr) / 2, H = T - (gl + gr) / 2, oo = !S.frei ? 0.02 : (ring ? 0.2 : 0.13) * (e === INNER ? 0.7 : 1), he = H * (ring ? 0.44 : 0.4), oben = T - (e === OUTER ? 0.0 : 0.12), unten = min(gl, gr) + he * 0.55, a0 = ende(s0, -1), c0 = ende(s1, 1), za = s0(0.1) === s0(0), zc = s1(0.1) === s1(0);
    boeschung(d, S, H, he, oo);
    // Packed earth behind the logs closes the seams at steps and broken ends.
    const back = IN - 0.032, left = rl ? -HB - bruchO(0, BV) : s0(back), right = rr ? HB + bruchO(0, BV) : s1(back);
    const zellen = b.zellen; b.zellen = -1; b.col(KERN, LAY.SOIL).k(k * 0.8).a(0.65, 0.78);
    const fill = (a, c) => {
      if (c > a) b.fq(a, unten, back, c, unten, back, c, T, back, a, T, back);
    };
    if (W?.dp) {
      fill(left, W.l);
      fill(W.r, right);
      b.fq(W.l, unten, back, W.r, unten, back, W.r, T, IN - W.dr, W.l, T, IN - W.dl);
    } else fill(left, right); b.zellen = zellen;
    for (let q = 0, y = oben - LAGE / 2; y > unten - LAGE / 2; q++, y -= LAGE) {
      const f = (T - y) / H, br = bruchO(f, BV); let a = a0, c = c0; if (rl) a = -HB - br - 0.02 - 0.2 * hash2(q, x + z * 3, 985); if (rr) c = HB + br + 0.02 + 0.2 * hash2(q, x + z * 3, 986);
      const auf = U => U && U.dp && y > U.y0 - LAGE * 0.35, w = W && y > W.y0 - LAGE * 0.35 && y < W.y1 + LAGE * 0.35, zu = 0.1 * (hash2(q, x * 3 + z, 987) - 0.35) + 0.05 * (q & 1), hl = !w ? 9 : W.nl ? -HB : W.l - zu, hr = !w ? 9 : W.nr ? HB : W.r + zu;
      if (w) {
        if (!W.nl) stamm(a, hl, y, u, v, q, k, rl ? EXPOSED : 0, SPLIT, za, false);
        if (!W.nr) stamm(hr, c, y, u, v, q, k, SPLIT, rr ? EXPOSED : 0, false, zc);
      } else {
        const leftCut = rl ? EXPOSED : W && auf(W.nl) ? SPLIT : 0;
        const rightCut = rr ? EXPOSED : W && auf(W.nr) ? SPLIT : 0;
        stamm(a, c, y, u, v, q, k, leftCut, rightCut, za, zc);
      }
      if (q % 2 === (d & 1)) for (const [ecke, s] of [[S.fl && !rl, -1], [S.fr && !rr, 1]]) if (ecke) { b.col(STAMM[(q + d) & 3], LAY.BARK).k(k * 0.95).a(0.85, 1); const p = s * (0.5 + IN - 0.02), t = p + s * (0.13 + 0.07 * hash2(q, x + z, 988)), o = IN - 0.075; b.log(PX(p, o), y, PZ(p, o), PX(t, o), y, PZ(t, o), LAGE * 0.5, 0, 6, HELL); }
      if ((q === 2 || q === 5) && ring && glatt) { const s = sg * ((q === 2 ? 0.25 : -0.2) + 0.1 * (hash2(q, u, 989) - 0.5)); if (!(w && s > hl - 0.09 && s < hr + 0.09)) { b.als(y + LAGE); b.col(P.oak, LAY.TIMBER).k(k).a(0.8, 0.95); b.grain = QU; b.fb(s - 0.06, s + 0.06, y - 0.06, y + 0.06, IN, IN + 0.14, 4 | 8 | 16 | 32); b.col(HELL, LAY.TIMBER).k(k * 0.95); b.grain = -1; b.fb(s - 0.06, s + 0.06, y - 0.06, y + 0.06, IN, IN + 0.14, 1); b.als(); } }
    }
    if (W) { if (W.dp) rutsch(W, he, oo, (gl + gr) / 2); else { b.grain = -1; b.col(KERN, LAY.SOIL).k(k).a(0.7); b.fq(W.c - W.w - 0.14, W.y0 - LAGE, IN - 0.028, W.c + W.w + 0.14, W.y0 - LAGE, IN - 0.028, W.c + W.w + 0.14, W.y1 + LAGE, IN - 0.028, W.c - W.w - 0.14, W.y1 + LAGE, IN - 0.028); } }
    if (ring && S.stuetze && glatt && !(W && W.dp)) stuetze(0, (gl + gr) / 2 + he * 0.25, T - (e === OUTER ? 0.3 : 0.5), 0.1, k);
    if (e === OUTER) krone(d, S, W);
  }
  // Senkrechter Stamm vor der Wand an der Stelle s
  const stuetze = (s, y0, y1, r, k) => { b.col(STAMM[3], LAY.BARK).k(k * 0.98).a(0.8, 0.95); b.log(PX(s, IN + 0.11), y0, PZ(s, IN + 0.11), PX(s, IN + 0.08), y1, PZ(s, IN + 0.08), r, 0, 6, HELL); };
  const beginne = (V_, b_, x_, z_, T_, ring_, st_, tn_) => { V = V_; b = b_; x = x_; z = z_; T = T_; ring = ring_; st = st_; tn = tn_; b.warp = null; b.w(0, 0, 0, 0); b.m(0); };
  function kachel(V_, b_, x_, z_, i, T_, ring_, st_, tn_) {
    beginne(V_, b_, x_, z_, T_, ring_, st_, tn_); const cx = x + 0.5, cz = z + 0.5; let wd = -1, WD = null; HB = 0.5; BV = 0;
    for (let d = 0; d < 4 && st; d++) if (E[d] === OUTER && wd < 0) { const l = E[(d + 3) & 3], r = E[(d + 1) & 3], gerade = (l === CONN || l === DOCK) && (r === CONN || r === DOCK); wd = d; WD = wunde(i, d, T - (G[d] + G[(d + 1) & 3]) / 2, gerade && ring, nebenan(i, d)); }
    gang(WD, wd);
    for (let d = 0; d < 4; d++) {
      const e = E[d], L = (d + 3) & 3, R = (d + 1) & 3, kl = TN[d], kr = TN[R]; b.frame(cx, cz, d); achse(false); b.grain = -1; if (e === CONN || e === DOCK) { joint(V, b, x, z, i, d, T, kl, kr, ring); if (e === CONN) stoss(i, d); continue; }
      const el = end(V, x, z, d, L, T), er = end(V, x, z, d, R, T), gl = G[d], gr = G[R], s0 = o => -0.5 + el.c * o - el.x, s1 = o => 0.5 - er.c * o + er.x, rl = E[L] === RAW, rr = E[R] === RAW;
      const gs = s => gl + (gr - gl) * (s + 0.5); if (e === RAW) { bruchseite(d, s0, s1, gs, T - (gl + gr) / 2); continue; }
      const X = x + DX[d], Z = z + DZ[d], j = Z * V.N + X, u = b.rx ? x : z;
      const S = { e, s0, s1, gl, gr, gs, kl, kr, rl, rr, fl: el.c < 0, fr: er.c < 0, glatt: el.c >= 0 && er.c >= 0 && !rl && !rr, u, v: b.rx ? z : x, sg: b.rx || b.rz, stuetze: ((u % 4) + 4) % 4 === 0, tief: 0.12, frei: X >= 0 && Z >= 0 && X < V.N && Z < V.N && !V.world.occ[j] && V.world.moat[j] !== 2 };
      if (e === OUTER) reihe(d, el, er, i, S); seite(d, S, d === wd ? WD : null);
      if (e === INNER) boards(V, b, x, z, d, T, L, R, el.k, er.k, el.x, er.x, tn); else if (e !== OUTER) { b.col(P.oak, LAY.TIMBER).k((kl + kr) / 2).a(0.9); b.grain = LG; b.fb(-0.5, 0.5, T - 0.13, T + 0.012, IN - 0.05, 0.0, 17); }
      b.grain = -1; foot(V, b, x, z, d, gl, gr, s0(0.06), s1(0.06));
    }
    b.grain = -1; b.w(0, 0, 0, 0); b.m(0); b.k(1); b.a(1);
  }
  // An der Fuge zum Nachbarn d, wenn dessen Querschnitt an einer Bresche zurueckweicht: Erde statt des Blicks ins Innere dieser Kachel
  function stoss(i, d) {
    const j = i + DX[d] + DZ[d] * V.N; if (V.dia[j]) return; const y = T - (T - (G[d] + G[(d + 1) & 3]) / 2) * 0.76;
    // A damaged strip hides adjacent damage patterns, but the recessed edge still needs a return.
    const strip = b.linie, side = d === 1 ? 1 : 0;
    const edges = V.cls[j] || (strip?.rand[side][0] === j ? strip.randCls[side] : 0);
    for (const s of [-1, 1]) { const q = (d + (s < 0 ? 3 : 1)) & 3; if (((edges >> (4 * q)) & 15) !== RAW || E[q] === RAW) continue; const r = E[q] === CONN || E[q] === DOCK ? 0.5 : 0.5 + IN, a = s < 0 ? -r : 0.04, c = s < 0 ? -0.04 : r; b.col(FRISCH, LAY.SOIL, LEHM).k(tn * 0.86).a(0.76, 0.86).m(0.3, 0.5); b.fq(a, y, -0.004, c, y, -0.004, c, T - 0.012, -0.004, a, T - 0.012, -0.004); b.m(0); }
  }
  // Querschnitt neben einer Bresche: geschichtete Erde, dazwischen abgerissene Querhoelzer
  function bruchseite(d, s0, s1, gs, H) {
    const n = 4, Q = BRUCH.map(([f, o_], e) => Array.from({ length: n + 1 }, (_, q) => { const o = o_ + BV, a = s0(IN) + 0.02, c = s1(IN) - 0.02, w = ring ? [0, 0, 0.15, 0.34][e] : [0, 0, 0.12, 0.27][e], s = a - w + (c - a + 2 * w) * q / n, r = rau(PX(s, o) * 1.6, PZ(s, o) * 1.6, 991 + e), offset = o + (e ? 0.16 * (r - 0.5) : 0);
      return [s, e === 0 ? T - 0.012 : e === 3 ? min(gs(s), V.ground(PX(s, offset), PZ(s, offset))) - 0.08 : T - H * f + 0.2 * (r - 0.5), offset, r]; }));
    b.grain = -1; for (let e = 0; e < 3; e++) for (let q = 0; q < n; q++) { const A = Q[e + 1][q], B = Q[e + 1][q + 1], D = Q[e][q + 1], F = Q[e][q], k = tn * (0.86 + 0.08 * e); b.col(FRISCH, LAY.SOIL, LEHM).k(k * (0.76 + 0.4 * A[3]), k * (0.76 + 0.4 * B[3]), k * (0.76 + 0.4 * D[3]), k * (0.76 + 0.4 * F[3])).a(0.84, 0.92).m(A[3] * 0.9, B[3] * 0.9, D[3] * 0.6, F[3] * 0.6); b.fq(A[0], A[1], A[2], B[0], B[1], B[2], D[0], D[1], D[2], F[0], F[1], F[2]); } b.m(0);
    for (let q = 0; q < 5; q++) { const f = 0.12 + 0.62 * (q + h(q, 17)) / 5, r = h(q, 18), s = (q % 3 - 1) * 0.24 + 0.1 * (r - 0.5), o = bruchO(f, BV), y = T - H * f, l = 0.2 + 0.28 * r; b.col(STAMM[q & 3], LAY.BARK, C.char).k(tn * 0.95).a(0.75, 1).m(0.3 * r); b.log(PX(s, o - 0.15), y, PZ(s, o - 0.15), PX(s + 0.14 * (r - 0.5), o + l), y - 0.2 * l * r * 2, PZ(s + 0.14 * (r - 0.5), o + l), 0.085, 0.1, 6, HELL); b.m(0); }
  }
  return { id: 'holz', holz: true, farbe, kachel, relief() {}, schraeg: { beginne, achse, wunde, boden, seite, bruchseite, stuetze, rand: () => HB + BRUCH[0][1] + BV } };
}

// Schutt (bresche.js): gerutschte Erde mit zerborstenen Staemmen statt Quadern
export function holzschutt(C, litauen = false) {
  const STAMM = litauen ? KIEFER : ROH;
  const M = new Map([[C.stone, [STAMM[1], LAY.BARK]], [C.warm, [STAMM[2], LAY.BARK]], [C.grey, [STAMM[0], LAY.BARK]], [C.cap, [P.oak, LAY.TIMBER]], [C.plinth, [ERDE, LAY.SOIL]], [C.core, [FRISCH, LAY.SOIL]], [C.ziegel, [P.thatchOld, LAY.THATCH]]]), out = [null, 0];
  const farbe = (c, lay) => { const q = lay === LAY.CLOTH ? null : M.get(c); out[0] = lay === LAY.RUBBLE ? FRISCH : q ? q[0] : c; out[1] = lay === LAY.RUBBLE ? LAY.SOIL : q ? q[1] : lay; return out; };
  return { holz: true, farbe, splitt: dim(mix(FRISCH, LEHM, 0.5), 0.92), fuss: LEHM, bruch: HELL, wand: STAMM[1], dunkel: STAMM[3], lage: LAY.BARK };
}
