// Dinge des Gebrauchs rund um Bauten, dazu der Streifen, in dem Wand und Boden zusammenstossen.
//   ding(m, name, x, z, ry, s)   ein einzelnes Ding, s = Saat fuer die Form
//   umstellen(m, { … })          6 bis 12 Dinge unsymmetrisch um einen Baukoerper
//   wandfuss(m, { … })           Steine, Gras, Nesseln, Erde und Schutt entlang der Wand
// Beide gehoeren ans Ende von make(). Sie arbeiten mit eigener Saat und stellen m.seed danach zurueck, am Haus selbst aendert sich also nichts.
// Ding: Ursprung in der Mitte seiner Standflaeche, Rueckseite (Wand) bei -z, Vorderseite nach +z.
import { LAY, gedeckt } from '../kit.js';
import { LAY_SCALE } from '../textures.js';
import { P } from '../palette.js';
import { hash2 } from '../../core/rng.js';
import { V, face, stem, sheet } from './goods.js';

const PI = Math.PI, H = PI / 2, { sin, cos, min, max, abs, floor, hypot } = Math;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Zufall aus Saat und Merkmal, unabhaengig von m.rnd()
const wuerfel = (s, art = 977) => k => hash2(s | 0, k, art);
// Kleine Dinge dunkeln nur auf der untersten Handbreit ab, der hohe Bodenschatten der Haeuser wuerde sie ganz verschlucken
const BODEN = p => 0.7 + 0.3 * min(1, max(0, (p.y + 0.01) / 0.18));
// Werkstoff: Farbe gleich auf die Grenze der Lage gebracht, k = Helligkeit
const st = (lay, c, k = 1, o) => ({ lay, c: gedeckt(c.map(v => v * k), lay), noAO: true, ao: BODEN, ...o });
const HOLZ = [P.woodGrey, mix(P.woodGrey, P.woodPale, 0.5), mix(P.oakLight, P.woodGrey, 0.5), mix(P.tool, P.woodGrey, 0.5)], ERDE = mix(P.mud, P.dirt, 0.4), HOF = mix(P.dirt, P.woodPale, 0.62), TRITT = mix(P.dirt, P.woodPale, 0.4), HEU = mix(P.hay, P.linen, 0.3), TON = mix(P.leather, P.stoneCap, 0.6), WASSER = mix(P.slateDark, P.dark, 0.4), BRAND = P.soot;
const holz = (r, k = 1, o) => st(LAY.TIMBER, HOLZ[floor(r * HOLZ.length)], k, o), brett = (r, k = 1, o) => st(LAY.PLANKS, HOLZ[floor(r * HOLZ.length)], k, o), schnitt = (k = 1) => st(LAY.PLAIN, mix(P.woodPale, P.linen, 0.3), k, { us: 4 }), rinde = (k = 1) => st(LAY.BARK, P.oakLight, k), eisen = (k = 1) => st(LAY.METAL, P.iron, k), fels = (r, k = 1) => st(LAY.ROCK, [P.rock, P.stoneDark, P.base, P.stoneCap][floor(r * 4)], k);

// ---------- Formen ----------
// Stange mit drei Seiten (6 Dreiecke)
const stab = (m, a, b, r, o) => stem(m, ...a, ...b, r, r * 0.85, 3, o);
// Balken mit vier Seiten und Koepfen (12 Dreiecke), offen = 1 ohne Koepfe (8)
const kant = (m, a, b, t, o, offen) => m.beam(...a, ...b, t, offen ? { ...o, open: true } : o);
// Bohle, flach liegend, mit Koepfen (12 Dreiecke)
const bohle = (m, a, b, breit, dick, o) => m.beam(...a, ...b, dick, { ...o, tw: breit });
// Drehkoerper aus [Radius, Hoehe], von unten aussen nach oben und innen wieder hinab; j = Unrundheit, farbe(i) = Werkstoff je Ring
function rund(m, x, y, z, prof, n, o, { j = 0, s = 1, farbe } = {}) {
  const R = max(...prof.map(q => q[0])), G = prof.map(([r, h]) => { const q = Array.from({ length: n }, (_, i) => { const a = -2 * PI * i / n, k = r * (1 + (hash2(i, s, 41) * 2 - 1) * j); return V(x + cos(a) * k, y + h, z + sin(a) * k); }); q.push(q[0]); return q; });
  let l = 0; const hoehe = prof.map(([r, h], i) => (l += i ? hypot(r - prof[i - 1][0], h - prof[i - 1][1]) : 0)); return netz(m, G, o, (i, e) => [2 * PI * R * e / n, hoehe[i]], farbe);
}
// Weich schattierter Ring aus Punktreihen (erste und letzte Spalte gleich). uv(i, j) in Welteinheiten, farbe(i) = Werkstoff je Reihe
function netz(m, G, o, uv, farbe) {
  const K = G[0].length - 1, N = G.map(r => r.map(() => V(0, 0, 0))), d = V(0, 0, 0), e = V(0, 0, 0);
  for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < K; j++) { d.copy(G[i + 1][j + 1]).sub(G[i][j]); e.copy(G[i + 1][j]).sub(G[i][j + 1]); d.cross(e); for (const [p, q] of [[i, j], [i, j + 1], [i + 1, j + 1], [i + 1, j]]) N[p][q % K].add(d); }
  for (const r of N) { r[K] = r[0]; for (let j = 0; j < K; j++) r[j].lengthSq() < 1e-14 ? r[j].set(0, 1, 0) : r[j].normalize(); }
  for (let i = 0; i < G.length - 1; i++) { const w = farbe ? farbe(i) || o : o, s = 1 / LAY_SCALE[w.lay], T = (...q) => m.tri(...q.map(([a, b]) => G[a][b]), ...q.map(([a, b]) => { const [u, v] = uv(a, b); return w.rotUV ? [v * s, u * s] : [u * s, v * s]; }), w, ...q.map(([a, b]) => N[a][b])); for (let j = 0; j < K; j++) { const A = [i, j], B = [i, j + 1], C = [i + 1, j + 1], E = [i + 1, j]; if (G[i][j].distanceToSquared(G[i][j + 1]) > 1e-10) T(A, B, C); if (G[i + 1][j].distanceToSquared(G[i + 1][j + 1]) > 1e-10) T(A, C, E); } }
  return m;
}
// Haufen mit ausgefranstem Rand; gibt die Hoehe an einer Stelle zurueck (a = Winkel, q = 0 Mitte bis 1 Rand)
const HAUF = [[1, 0], [0.74, 0.5], [0.36, 0.9], [0, 1]];
function haufen(m, x, z, rx, rz, h, n, s, o, prof = HAUF) {
  const K = (i, q) => 1 + (hash2(((i % n) + n) % n, floor(q * 10), s * 7 + 3) * 2 - 1) * 0.16 * (q > 0 ? 1 : 0), G = prof.map(([q, y]) => { const p = Array.from({ length: n }, (_, i) => { const a = -2 * PI * i / n, k = K(i, q); return V(x + cos(a) * rx * q * k, h * y * (y > 0 && y < 1 ? 2 - k : 1), z + sin(a) * rz * q * k); }); p.push(p[0]); return p; });
  netz(m, G, o, o.lay === LAY.STRAW ? (i, e) => [e / n * PI * (rx + rz), prof[i][1] * h * 1.4] : (i, e) => [G[i][e].x - x + G[i][e].y * 0.6 + s % 7, G[i][e].z - z - G[i][e].y * 0.9]);
  return (a, q) => { let i = 0; while (i < prof.length - 2 && prof[i + 1][0] > q) i++; const [q0, y0] = prof[i], [q1, y1] = prof[i + 1], t = (q0 - q) / (q0 - q1); return V(x + cos(a) * rx * q, h * (y0 + (y1 - y0) * t) + 0.04, z + sin(a) * rz * q); };
}
// Rundlicher Feldstein (15 Dreiecke)
function brocken(m, x, y, z, r, s, o) {
  const k = wuerfel(s, 55), n = 5, a0 = k(0) * 6, h = r * (0.85 + 0.4 * k(1)), lang = 0.85 + 0.35 * k(2), dreh = k(3) * 3, R = (q, yy, f) => { const p = Array.from({ length: n }, (_, i) => { const a = a0 - 2 * PI * i / n, e = r * q * (0.88 + 0.24 * k(f + i)), px = cos(a) * e * lang, pz = sin(a) * e / lang; return V(x + px * cos(dreh) - pz * sin(dreh), y + yy * (1 + 0.2 * (k(f + 9 + i) - 0.5)), z + px * sin(dreh) + pz * cos(dreh)); }); p.push(p[0]); return p; };
  netz(m, [R(1, 0, 10), R(0.82, h * 0.62, 30), Array(n + 1).fill(V(x + (k(5) - 0.5) * r * 0.3, y + h, z))], o, (i, e) => [e / n * r * 5 + k(6), i * r * 0.8]);
}
// Gespaltenes Scheit auf dem Boden (6 Dreiecke)
function scheit(m, x, y, z, ry, l, r, k = 1) { m.at(x, y, z, ry, m => { const a = l / 2, A = V(-a, 0, r), B = V(a, 0, r * 0.9), C = V(a, 0, -r * 0.8), D = V(-a, 0, -r), E = V(-a, r * 1.4, 0), F = V(a, r * 1.3, r * 0.1); face(m, [A, B, F, E], schnitt(k)); face(m, [C, D, E, F], rinde(k)); face(m, [D, A, E], schnitt(k)); face(m, [B, C, F], schnitt(k)); }); }
// Scheibenrad aus Bohlen in der xy-Ebene (n = 12: 34 Dreiecke). Vom Laufkranz stehen nur die Stuecke, die nach oben zeigen, die anderen sieht die Kamera nie
const oben = a => sin(a) > -0.3;
function scheibenrad(m, x, y, z, r, t, n, o, a0 = 0) {
  const Q = (i, e) => V(x + cos(a0 + 2 * PI * i / n) * r, y + sin(a0 + 2 * PI * i / n) * r, z + e * t / 2), I = Array.from({ length: n }, (_, i) => i); face(m, I.map(i => Q(i, 1)), o); face(m, I.map(i => Q(-i, -1)), o);
  for (const i of I) if (oben(a0 + 2 * PI * (i + 0.5) / n)) face(m, [Q(i, 1), Q(i, -1), Q(i + 1, -1), Q(i + 1, 1)], { ...o, c: o.c.map(v => v * 0.8) });
}
// Sack, unten breit gesetzt (35 Dreiecke)
const sack = (m, x, z, h, ry, s, c) => m.at(x, 0, z, ry, m => { m.rotZ((hash2(s, 3, 5) - 0.5) * 0.3); rund(m, 0, 0, 0, [[0.11, -0.01], [0.135, h * 0.42], [0.036, h * 0.86], [0.062, h], [0, h * 0.94]], 5, st(LAY.CLOTH, c), { j: 0.12, s }); });
// Boden eines umgekippten Gefaesses
const boden = (m, r, n, o) => face(m, Array.from({ length: n }, (_, i) => { const a = 2 * PI * i / n; return V(cos(a) * r, 0, sin(a) * r); }), o);
// Fass: Achse +y (50 bis 60 Dreiecke), deckel = Werkstoff der Oberseite
function fass(m, r, h, n, r0, deckel, reif = 2) {
  const d = brett(r0, 0.9); rund(m, 0, 0, 0, [[r * 0.82, 0], [r, h * 0.48], [r * 0.84, h], [0, h - 0.008]], n, d, { farbe: i => i === 2 ? deckel : d });
  for (const k of reif > 1 ? [0.2, 0.8] : [0.72]) m.cyl(0, h * k - 0.018, 0, r * 0.945, r * 0.945, 0.036, n, { ...holz(0.6, 0.62), skip: 't' });
}

// ---------- Die Dinge ----------
// b, t = halbe Breite und halbe Tiefe der Standflaeche, r = Umkreis, h = groesste Hoehe, n = groesste Zahl der Dreiecke
// platz: wand (lehnt oder steht davor), frei (davor im Hof), klein (neben Tuer oder grossem Ding). lehnt: braucht die Wand im Ruecken, ueber: reicht hoechstens so weit ueber die Hausecke
// tuerfern: Mindestabstand zu Tueren, ziegel: nur wo mit Backstein gebaut wird, oft: darf zweimal vorkommen
// art: 'haus:9 hof:3' = Umgebung und Gewicht bei der Auswahl. masse: gross genug, um aus der Spielkamera zu zaehlen, davon stehen an jedem Haus zwei bis drei
const D = (platz, art, b, t, h, n, make, o) => { const g = Object.fromEntries(art.split(' ').map(q => { const [a, v] = q.split(':'); return [a, +v]; })); return { platz, art: Object.keys(g), g, b, t, r: hypot(b, t), h, n, make, ...o }; };
export const DINGE = {
  // Gespaltenes Holz zwischen zwei Pfosten, halb verbraucht. Stirnseiten: Keile, abwechselnd Spitze oben und unten, mit runder Rindenseite, dazwischen Knueppel
  holzstoss: D('wand', 'haus:6.8 hof:0.96 burg:4.2 werkstatt:2.9', 0.58, 0.2, 0.74, 150, (m, s) => {
    const k = wuerfel(s), L = 0.94 + 0.1 * k(0), d = 0.3, y = 0.142, um = k(2) < 0.5, tief = 1 + floor(k(3) * 2), schnittX = L * (0.35 + 0.35 * k(1)), hoehe = 4, q = um ? -1 : 1, X = v => q * (v - L / 2), dreh = p => um ? p.reverse() : p;
    for (const [a, b, n] of [[0, schnittX, hoehe], [schnittX, L, tief]]) m.box(X((a + b) / 2), 0, -0.01, b - a - 0.02, n * y - 0.01, d - 0.06, { ...rinde(0.42), skip: 'bt' });
    for (let r = 0, i = 0; r < hoehe; r++) {
      const ende = (r < tief ? L : schnittX) - 0.01, y0 = r * y; let u = 0.01, o = 0.01 + 0.08 * k(20 + r), unten = r % 2;
      for (; min(u, o) < ende - 0.05 && i < 60; i++) {
        const K = wuerfel(s * 7 + i, 981), z = d / 2 + (K(0) - 0.35) * 0.05, hell = 0.72 + 0.5 * K(1);
        if (abs(u - o) < 0.045 && K(2) < 0.35 && max(u, o) + y < ende) { const c = max(u, o) + y * 0.52, R = y * (0.42 + 0.07 * K(3)); face(m, Array.from({ length: 6 }, (_, e) => V(X(c) + cos(e * PI / 3 + K(4)) * R, y0 + y / 2 + sin(e * PI / 3 + K(4)) * R, z)), schnitt(hell * 0.85)); u = o = c + y * 0.54; continue; }
        const w = 0.12 + 0.1 * K(5), u1 = min(ende, unten ? u + w : u + 0.03 * K(6)), o1 = min(ende, unten ? o + 0.03 * K(6) : o + w), f = 0.007, p = [[u + f, y0 + f]]; if (u1 - u > 0.035) p.push([u1 - f, y0 + f * (1 + K(7))]);
        if (K(8) < 0.45) p.push([(u1 + o1) / 2 + 0.018, y0 + y * 0.5]); p.push([o1 - f, y0 + y - f * (1 + K(9))]); if (o1 - o > 0.035) p.push([o + f, y0 + y - f]); if (p.length > 2) face(m, dreh(p.map(([a, b]) => V(X(a), b, z))), schnitt(hell)); u = u1; o = o1; unten = !unten;
      }
    }
    for (const [a, b, n, e] of [[0, schnittX, hoehe, 0], [schnittX, L, tief, 20]]) for (let u = a, i = e; u < b - 0.03; i++) { const w = min(b - u, 0.12 + 0.07 * k(100 + i)), v = b - u - w < 0.05 ? b - u : w, y0 = n * y - 0.005, y1 = y0 + 0.035 + 0.05 * k(130 + i), xm = X(u + v * (0.3 + 0.4 * k(160 + i))), [xa, xb] = [X(u), X(u + v)].sort((p, q) => p - q), z1 = d / 2 + (k(190 + i) - 0.3) * 0.05, z0 = -d / 2, o = rinde(0.8 + 0.4 * k(220 + i)), sp = k(250 + i) < 0.4 ? schnitt(0.85) : o; face(m, [[xm, y1, z0], [xa, y0, z0], [xa, y0, z1], [xm, y1, z1]], o); face(m, [[xm, y1, z1], [xb, y0, z1], [xb, y0, z0], [xm, y1, z0]], sp); face(m, [[xa, y0, z1], [xb, y0, z1], [xm, y1, z1]], schnitt(0.75 + 0.2 * k(280 + i))); u += v; }
    for (const e of [-1, 1]) { m.push(); m.move(e * (L / 2 + 0.03), 0, 0.02); m.rotZ(-e * 0.05 * k(4 + e)); m.box(0, 0, 0, 0.045, 0.62 + 0.08 * k(7 + e), 0.05, { ...holz(k(5)), skip: 'bn', rotUV: true }); m.pop(); }
  }, { ueber: 0.16, masse: 1 }),
  reisig: D('wand', 'haus:16 hof:22', 0.5, 0.2, 0.3, 76, (m, s) => {
    const k = wuerfel(s); for (let i = 0; i < 2; i++) m.at(i * 0.06 - 0.03, 0.07 + i * 0.1, (i - 0.5) * -0.1, (k(i) - 0.5) * 0.4, m => { m.push(); m.move(-0.32, 0, 0); m.rotZ(-H); rund(m, 0, 0, 0, [[0, 0], [0.075, 0], [0.055, 0.62], [0, 0.62]], 5, rinde(0.7 + 0.15 * i)); m.pop(); for (let e = 0; e < 3; e++) { const y = (k(10 + i * 9 + e) - 0.3) * 0.1, z = (k(12 + i * 9 + e) - 0.5) * 0.14; stab(m, [-0.44, y, z], [0.42 + 0.05 * k(14 + e), y * 1.4 + 0.02, -z], 0.012, rinde(0.8)); } });
  }),
  misthaufen: D('frei', 'hof:5 haus:4.8', 0.5, 0.35, 0.9, 80, (m, s) => {
    const k = wuerfel(s), f = haufen(m, 0, 0, 0.41 + 0.03 * k(0), 0.295, 0.31 + 0.09 * k(1), 9, s, st(LAY.SOIL, ERDE, 0.85));
    for (let i = 0; i < 16; i++) { const a = (i + k(10 + i)) * 0.785, q = 0.3 + 0.6 * k(30 + i), l = 0.1 + 0.12 * k(50 + i), v = k(90 + i) - 0.5; face(m, [f(a, q), f(a - l * 3.4, q + v * 0.25), f(a - l * 1.8, q - 0.11 + v * 0.1)], st(LAY.STRAW, mix(HEU, ERDE, 0.4 * k(70 + i)), 0.78, { up: 0.5 })); }
    const x = 0.08, g = holz(k(3)); stab(m, [x, 0.22, 0], [x + 0.16, 0.88, 0.06], 0.016, g);
  }, { tuerfern: 0.9, masse: 1 }),
  // Halber, ausgehoehlter Stamm auf zwei Hoelzern
  trog: D('frei', 'hof:26', 0.46, 0.17, 0.28, 60, (m, s) => {
    const k = wuerfel(s), l = 0.36 + 0.08 * k(0), y = 0.05, h = 0.2, w = 0.14, o = holz(k(1) * 0.5, 0.95), io = { ...o, c: o.c.map(v => v * 0.6) }, X = (sx, p) => p.map(([z, yy]) => V(sx, y + yy, z)), pr = [[w, h], [w * 0.95, h * 0.45], [w * 0.5, 0]], e = 0.03, nass = k(2) < 0.7, yi = nass ? h * 0.72 : h * 0.35;
    for (let i = 0; i < 2; i++) { const [a, b] = [pr[i], pr[i + 1]]; face(m, [V(-l, y + b[1], b[0]), V(l, y + b[1], b[0]), V(l, y + a[1], a[0]), V(-l, y + a[1], a[0])], o); face(m, [V(l, y + b[1], -b[0]), V(-l, y + b[1], -b[0]), V(-l, y + a[1], -a[0]), V(l, y + a[1], -a[0])], o); }
    const q = [...pr].reverse(), kopf = [...pr.map(([z, yy]) => [-z, yy]), ...q]; face(m, X(-l, kopf), o); face(m, X(l, [...kopf].reverse()), o);
    const A = [[-l, w], [l, w], [l, -w], [-l, -w]], B = [[-l + e * 2, w - e], [l - e * 2, w - e], [l - e * 2, -w + e], [-l + e * 2, -w + e]];
    for (let i = 0; i < 4; i++) { const n = (i + 1) % 4, T = ([x, z], yy) => V(x, y + yy, z); face(m, [T(A[i], h), T(A[n], h), T(B[n], h - 0.01), T(B[i], h - 0.01)], { ...o, c: o.c.map(v => v * 1.0) }); face(m, [T(B[i], h - 0.01), T(B[n], h - 0.01), T(B[n], yi), T(B[i], yi)], io); }
    face(m, B.map(([x, z]) => V(x, y + yi, z)), nass ? st(LAY.PLAIN, WASSER) : io); for (const x of [-0.6, 0.6]) m.box(x * l, 0, 0, 0.07, 0.07, 0.26, holz(0.3, 0.7));
  }),
  regentonne: D('wand', 'haus:1.9 werkstatt:7.9 burg:1.5', 0.2, 0.2, 0.52, 100, (m, s) => {
    const k = wuerfel(s), r = 0.175 + 0.02 * k(0), h = 0.44 + 0.07 * k(1), level = h - 0.05 - 0.1 * k(3);
    const staves = brett(k(2), 0.93), hoop = st(LAY.TIMBER, P.oak, 0.72, { rotUV: true });
    const ring = (radius, y) => Array.from({ length: 8 }, (_, i) => {
      const a = -2 * PI * (i % 7) / 7;
      return V(cos(a) * radius * r, y, sin(a) * radius * r);
    });
    // The bent wooden hoops share edges with the staves. Keep the end grain and water flat.
    const top = ring(0.91, h), lip = ring(0.78, h), water = ring(0.8, level);
    const shell = [ring(0.88, 0), ring(0.9, 0.04), ring(1, h * 0.46), ring(0.93, h - 0.04), top];
    // Two repeats give twelve staves. Use the uninterrupted grain between plank joints.
    const grain = (y, j) => [2 * j / 7 * LAY_SCALE[LAY.PLANKS], (0.08 + y * 0.18) * LAY_SCALE[LAY.PLANKS]];
    netz(m, shell, staves, (i, j) => grain(shell[i][0].y, j), i => i === 0 || i === 3 ? hoop : staves);
    netz(m, [top, lip], schnitt(0.75), (i, j) => [j / 7, i * 0.02]);
    netz(m, [lip, water], { ...staves, c: staves.c.map(v => v * 0.42) }, (i, j) => grain(i ? level : h, j));
    face(m, water.slice(0, -1), st(LAY.PLAIN, WASSER));
  }),
  leiter: D('wand', 'hof:2.8 burg:0.2 werkstatt:1.5', 0.17, 0.2, 1.3, 66, (m, s) => {
    const k = wuerfel(s), h = 1.16 + 0.12 * k(0), o = holz(k(1)), S = (q, t) => [q * (0.15 - 0.03 * t), h * t, 0.17 - 0.34 * t]; for (const q of [-1, 1]) kant(m, S(q, 0), S(q, 1), 0.04, o);
    for (let i = 0; i < 7; i++) { if (i === 4 && k(2) < 0.4) continue; const t = (i + 0.7) / 7.4, a = S(-1.1, t), b = S(1.1, t); b[1] += (k(5 + i) - 0.5) * 0.03; stab(m, a, b, 0.014, o); }
  }, { lehnt: 1 }),
  leiterQuer: D('wand', 'hof:1.2 burg:0.14 werkstatt:0.91', 0.66, 0.1, 0.34, 66, (m, s) => {
    const k = wuerfel(s), o = holz(k(1)), l = 0.56 + 0.08 * k(0); kant(m, [-l, 0.02, 0.07], [l, 0.02, 0.06], 0.04, o); kant(m, [-l + 0.02, 0.27, -0.07], [l + 0.01, 0.29, -0.075], 0.04, o);
    for (let i = 0; i < 7; i++) { const x = -l + 0.1 + (2 * l - 0.2) * i / 6; stab(m, [x, 0.02, 0.065], [x, 0.29, -0.075], 0.014, o); }
  }, { lehnt: 1 }),
  // Zweiraedriger Karren, auf die Deichsel gekippt
  karren: D('frei', 'hof:12 werkstatt:5.6 burg:3.3 haus:4.2', 0.7, 0.36, 0.72, 150, (m, s) => {
    const k = wuerfel(s), r = 0.27, o = brett(k(0) * 0.7, 0.95, { rotUV: true }), h = holz(k(1) * 0.7, 0.9), rad = st(LAY.PLANKS, HOLZ[1], 0.85), L = 0.76, W = 0.44;
    m.push(); m.move(0.27, r, 0); m.rotZ(0.265); m.box(0, 0.03, 0, L, 0.035, W, { ...o, skip: 'nsb' }); for (const q of [-1, 1]) { m.box(0, 0.065, q * (W / 2 - 0.012), L, 0.13 + 0.03 * k(4 + q), 0.024, { ...o, skip: 'b' }); kant(m, [L / 2, 0.015, q * 0.17], [-0.95, 0.0, q * 0.15], 0.042, h, 1); } m.box(L / 2 - 0.012, 0.065, 0, 0.024, 0.13, W - 0.05, { ...o, skip: 'bns' }); kant(m, [-0.88, 0.0, -0.17], [-0.88, 0.0, 0.17], 0.034, h, 1);
    const last = k(6); if (last < 0.35) haufen(m, 0, 0, 0.36, 0.2, 0.2, 5, s, st(LAY.STRAW, HEU, 0.7), [[1, 0.25], [0.6, 0.85], [0, 1]]); else if (last < 0.6) for (let i = 0; i < 2; i++) scheit(m, 0.02 - 0.05 * i, 0.066, -0.08 + 0.14 * i, 0.1 - 0.12 * i, 0.55, 0.05, 0.85); m.pop();
    for (const q of [-1, 1]) scheibenrad(m, 0.27, r, q * (W / 2 + 0.075), r, 0.05, 12, rad, k(8 + q)); kant(m, [0.27, r, -W / 2 - 0.125], [0.27, r, W / 2 + 0.125], 0.06, h, 1);
  }, { masse: 1 }),
  schubkarre: D('frei', 'werkstatt:40 burg:41', 0.6, 0.2, 0.44, 126, (m, s) => {
    const k = wuerfel(s), o = brett(k(0), 0.95, { rotUV: true }), h = holz(k(1), 0.9); scheibenrad(m, 0.42, 0.13, 0, 0.13, 0.045, 10, st(LAY.PLANKS, HOLZ[1], 0.8), k(2));
    for (const q of [-1, 1]) { kant(m, [0.45, 0.14, q * 0.05], [-0.56, 0.27, q * 0.17], 0.036, h); stab(m, [-0.2, 0, q * 0.17], [-0.17, 0.24, q * 0.13], 0.02, h); m.box(-0.02, 0.235, q * 0.145, 0.46, 0.12, 0.022, o); } m.box(-0.02, 0.21, 0, 0.46, 0.028, 0.27, { ...o, skip: 'be' }); m.box(0.21, 0.2, 0, 0.024, 0.17, 0.28, o);
    if (k(3) < 0.5) haufen(m, -0.02, 0, 0.2, 0.12, 0.33, 6, s, st(LAY.SOIL, ERDE), [[1, 0.75], [0.5, 0.96], [0, 1]]);
  }),
  korb: D('klein', 'haus:2.7 hof:3.6 werkstatt:2.2 burg:3.6', 0.15, 0.15, 0.28, 40, (m, s) => {
    const k = wuerfel(s), r = 0.115 + 0.025 * k(0), h = 0.13 + 0.06 * k(1), o = st(LAY.WICKER, P.tool, 0.85), leer = k(2) < 0.6, innen = leer ? { ...o, c: o.c.map(v => v * 0.4) } : st(LAY.ROCK, mix(P.dirt, P.stoneDark, 0.5)); m.push(); if (leer && k(3) < 0.4) { m.move(0, r * 0.93, -0.06); m.rotX(H * 1.02); boden(m, r * 0.78, 7, o); }
    rund(m, 0, 0, 0, [[r * 0.74, 0], [r, h], [r * (leer ? 0.72 : 0.86), leer ? h * 0.3 : h * 0.8], [0, leer ? h * 0.25 : h * 1.05]], 7, o, { j: 0.05, s, farbe: i => i ? innen : o }); m.pop();
  }, { oft: 1 }),
  bank: D('wand', 'haus:0.46 werkstatt:1.4 burg:0.055', 0.48, 0.11, 0.27, 60, (m, s) => {
    const k = wuerfel(s), l = 0.38 + 0.08 * k(0), h = 0.24, o = holz(k(1), 0.9); m.push(); m.rotZ((k(2) - 0.5) * 0.05); bohle(m, [-l, h - 0.022, 0], [l, h - 0.022, 0], 0.17, 0.045, holz(k(3))); m.pop(); for (const q of [-1, 1]) for (const e of [-1, 1]) kant(m, [q * (l - 0.05), 0, e * 0.085], [q * (l - 0.12), h - 0.03, e * 0.045], 0.035, o);
  }),
  schemel: D('klein', 'haus:1.5 werkstatt:1.9 hof:2 burg:2', 0.13, 0.14, 0.26, 46, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.9), um = k(1) < 0.4; m.push(); if (um) { m.move(0, 0.115, 0.09); m.rotX(-H * 0.93); }
    rund(m, 0, 0.15, 0, [[0.11, 0], [0.115, 0.035], [0, 0.036]], 7, holz(k(2)), { j: 0.06, s }); if (um) m.at(0, 0.151, 0, 0, m => boden(m, 0.108, 7, o)); for (let i = 0; i < 3; i++) { const a = i * 2.09 + (um ? 1.57 : k(3)); stab(m, [cos(a) * 0.1, 0, sin(a) * 0.1], [cos(a) * 0.05, 0.16, sin(a) * 0.05], 0.018, o); } m.pop();
  }),
  // Hackklotz mit eingeschlagener Axt, Scheite am Boden
  hackklotz: D('frei', 'haus:39 hof:39 burg:41', 0.37, 0.34, 0.56, 72, (m, s) => {
    const k = wuerfel(s), h = 0.24 + 0.06 * k(0), top = schnitt(0.75), re = rinde(0.8); rund(m, -0.04, 0, -0.04, [[0.18, 0], [0.155, h], [0, h + 0.004]], 7, re, { j: 0.09, s, farbe: i => i ? top : re });
    if (k(1) < 0.7) { m.at(-0.02, h, -0.04, k(2) * 3, m => { stab(m, [0.02, 0.07, 0], [-0.34, 0.22, 0.01], 0.014, holz(0.8)); m.at(0.03, -0.02, 0, 0, m => m.box(0, 0, 0, 0.055, 0.14, 0.03, { ...eisen(1.5), taper: 0.004 })); }); }
    for (let i = 0; i < 4; i++) { const a = 0.6 + i * 1.35 + k(10 + i) * 0.8, q = 0.24 + 0.05 * k(20 + i); scheit(m, cos(a) * q * 1.05, 0, sin(a) * q * 0.9, k(30 + i) * 6, 0.17, 0.035 + 0.015 * k(40 + i), 0.75 + 0.25 * k(50 + i)); }
  }),
  saegebock: D('frei', 'werkstatt:40 haus:11 burg:17', 0.48, 0.2, 0.56, 78, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.9), l = 0.4 + 0.08 * k(1); for (const x of [-0.2, 0.2]) for (const q of [-1, 1]) kant(m, [x + q * 0.02, 0, -q * 0.17], [x + q * 0.02, 0.5, q * 0.13], 0.042, o); stab(m, [-0.2, 0.19, 0], [0.2, 0.19, 0], 0.02, o);
    if (k(2) < 0.75) { m.push(); m.move(0.03, 0.4, 0); m.rotZ(-H); m.move(0, -l, 0); const re = rinde(0.8), sc = schnitt(0.85); rund(m, 0, 0, 0, [[0, 0], [0.085, 0], [0.078, l * 2], [0, l * 2]], 6, re, { j: 0.06, s, farbe: i => i === 1 ? re : sc }); m.pop(); }
  }),
  // Holzrechen und gewachsene Astgabel
  rechen: D('wand', 'hof:3.2 haus:0.12', 0.22, 0.1, 1, 66, (m, s) => {
    const k = wuerfel(s), o = holz(k(0)), h = 0.86 + 0.08 * k(1), x = 0.1; stab(m, [x, 0, 0.09], [x - 0.03, h, -0.07], 0.013, o); kant(m, [x - 0.16, h - 0.01, -0.07], [x + 0.1, h + 0.01, -0.07], 0.026, o); for (let i = 0; i < 6; i++) m.cone(x - 0.15 + i * 0.048, h, -0.07, 0.009, 0.055, 3, o);
    const e = holz(k(2), 0.9), y = 0.6 + 0.08 * k(3), gx = -0.14; stab(m, [gx, 0, 0.08], [gx + 0.02, y, -0.04], 0.014, e); for (const q of [-1, 1]) { stab(m, [gx + 0.02, y, -0.04], [gx + 0.02 + q * 0.055, y + 0.1, -0.05], 0.011, e); stab(m, [gx + 0.02 + q * 0.055, y + 0.1, -0.05], [gx + 0.02 + q * 0.05, y + 0.24, -0.075], 0.009, e); }
  }, { lehnt: 1 }),
  // Laken, Hemd mit Aermeln und Tuch, ungefaerbt. Der Saum haengt waagrecht, damit nichts nach Wimpel aussieht
  waescheleine: D('frei', 'haus:37', 0.72, 0.14, 0.98, 84, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.95), X = 0.66, y = 0.92, T = t => [-X + 2 * X * t, y - 0.07 * sin(PI * t), 0]; for (const q of [-1, 1]) kant(m, [q * X, 0, 0.02], [q * (X + 0.03), y + 0.05, (k(3 + q) - 0.5) * 0.06], 0.042, o); for (let i = 0; i < 3; i++) stab(m, T(i / 3), T((i + 1) / 3), 0.007, st(LAY.CLOTH, P.linen, 0.7));
    const tuch = (t, w, l, i) => { const a = T(t), b = T(t + w), M = T(t + w / 2), u = min(a[1], b[1]) - l, z = 0.05 * (k(30 + i) - 0.5), c = st(LAY.CLOTH, [P.linen, P.cloth][i % 2], 0.8 + 0.18 * k(40 + i), { two: true }); sheet(m, [[[a[0], u, z], [M[0], u - 0.004, 0.03 - z], [b[0], u + 0.012 * (k(50 + i) - 0.5), z * 0.6]], [a, M, b]].map(r => r.map(p => V(...p))), c); return [a, b, c, z]; };
    const vorn = k(6) < 0.5, S = vorn ? [0.05, 0.56] : [0.46, 0.17]; tuch(S[0] + 0.02 * k(7), 0.32 + 0.06 * k(10), 0.36 + 0.14 * k(20), 0);
    const [a, b, c, z] = tuch(S[1] + 0.02 * k(8), 0.17, 0.32 + 0.05 * k(21), 1); for (const [p, q] of [[a, -1], [b, 1]]) { const r = [[V(p[0], p[1] - 0.1, z * 0.3), V(p[0] + q * 0.085, p[1] - 0.23, 0.02 + z)], [V(p[0], p[1], 0), V(p[0] + q * 0.14, p[1] - 0.19, 0.02 + z)]]; sheet(m, q > 0 ? r : r.map(e => e.reverse()), c); }
    if (k(9) < 0.6) tuch(vorn ? 0.84 : 0.02, 0.1, 0.2 + 0.1 * k(22), 2);
  }),
  eimer: D('klein', 'haus:1.8 hof:1.3 werkstatt:1.1 burg:1.8', 0.11, 0.11, 0.26, 52, (m, s) => {
    const k = wuerfel(s), r = 0.085, h = 0.155, o = brett(k(0), 0.85), voll = k(1) < 0.4, innen = voll ? st(LAY.PLAIN, WASSER) : { ...o, c: o.c.map(v => v * 0.4) }; m.push(); if (!voll && k(2) < 0.45) { m.move(0, r * 0.92, -0.07); m.rotX(H * 1.03); boden(m, r * 0.8, 7, o); }
    rund(m, 0, 0, 0, [[r * 0.8, 0], [r, h], [r * (voll ? 0.86 : 0.76), voll ? h * 0.82 : h * 0.3], [0, voll ? h * 0.82 : h * 0.25]], 7, o, { farbe: i => i ? innen : o }); for (const q of [-1, 1]) stab(m, [q * r * 0.95, h * 0.9, 0], [q * 0.01, h + 0.05, 0.05], 0.007, eisen()); m.pop();
  }, { oft: 1 }),
  kruege: D('klein', 'haus:14', 0.26, 0.16, 0.27, 108, (m, s) => {
    const k = wuerfel(s); for (let i = 0; i < 3; i++) { const r = 0.05 + 0.03 * k(i), h = r * (2.5 + 0.8 * k(5 + i)), o = st(LAY.PLAIN, TON, 0.75 + 0.35 * k(10 + i)), in0 = { ...o, c: o.c.map(v => v * 0.25) }; m.push(); m.move([-0.1, 0.05, 0.12][i], 0, [0.0, -0.05, 0.05][i]); if (i === 2 && k(20) < 0.5) { m.move(0, r * 0.95, -0.02); m.rotY(k(21) * 3); m.rotX(H); m.move(0, -h * 0.4, 0); boden(m, r * 0.6, 5, o); } rund(m, 0, 0, 0, [[r * 0.6, 0], [r, h * 0.45], [r * 0.5, h * 0.85], [r * 0.62, h], [0, h * 0.9]], 5, o, { farbe: q => q === 3 ? in0 : o }); m.pop(); }
  }),
  bretterstapel: D('wand', 'werkstatt:3.6 burg:3.4 haus:2.2', 0.66, 0.24, 0.24, 84, (m, s) => {
    const k = wuerfel(s), l = 0.52 + 0.1 * k(0); for (const q of [-1, 1]) kant(m, [q * l * 0.7, 0.03, -0.2], [q * l * 0.72, 0.03, 0.21], 0.055, holz(0.2, 0.7));
    for (let i = 0; i < 5; i++) { const lage = i < 3 ? 0 : 1, z = lage ? -0.08 + (i - 3) * 0.17 : -0.145 + i * 0.145, b = l - 0.1 * k(10 + i); m.at((k(20 + i) - 0.5) * 0.12, 0.058 + lage * 0.036, z, (k(30 + i) - 0.5) * (lage ? 0.16 : 0.05), m => bohle(m, [-b, 0.017, 0], [b, 0.017, 0], 0.13, 0.034, holz(k(40 + i), 0.85 + 0.25 * k(50 + i)))); }
  }, { masse: 1 }),
  steinhaufen: D('frei', 'burg:3 hof:1.2 werkstatt:1.6 haus:2.3', 0.38, 0.35, 0.36, 110, (m, s) => {
    const k = wuerfel(s); for (let i = 0; i < 5; i++) { const a = i * 1.256 + k(i) * 0.5, q = 0.17 + 0.05 * k(10 + i), r = 0.1 + 0.05 * k(20 + i); brocken(m, cos(a) * q * 1.1, -0.01, sin(a) * q * 0.95, r, s * 9 + i, fels(k(30 + i), 0.75 + 0.3 * k(40 + i))); } brocken(m, 0.02, 0.08, 0, 0.15, s * 9 + 6, fels(k(36), 0.9)); if (k(7) < 0.6) brocken(m, 0.27, -0.01, 0.22, 0.06, s * 9 + 7, fels(k(37), 0.8));
  }, { masse: 1 }),
  garben: D('wand', 'hof:20', 0.3, 0.27, 0.6, 96, (m, s) => {
    const k = wuerfel(s), n = 3, h = 0.48 + 0.08 * k(0); for (let i = 0; i < n; i++) { const a = i * 2.094 + k(1) * 2, o = st(LAY.STRAW, HEU, 0.75 + 0.25 * k(8 + i), { rotUV: true }); m.push(); m.move(cos(a) * 0.15, 0, sin(a) * 0.13); m.rotZ(cos(a) * 0.3); m.rotX(-sin(a) * 0.28); rund(m, 0, 0, 0, [[0.115, -0.03], [0.068, h * 0.6], [0.11, h * 0.92], [0, h * (1 + 0.1 * k(12 + i))]], 6, o, { j: 0.16, s: s + i }); m.pop(); }
  }),
  heuhaufen: D('frei', 'hof:3.5 haus:1.3', 0.48, 0.4, 0.88, 64, (m, s) => {
    const k = wuerfel(s), h = 0.42 + 0.14 * k(0), f = haufen(m, 0, 0, 0.39, 0.33, h, 9, s, st(LAY.STRAW, HEU, 0.78), [[1, 0], [0.86, 0.42], [0.5, 0.85], [0, 1]]); if (k(1) < 0.6) stab(m, [0, h * 0.8, 0], [0.04, h + 0.3, 0.02], 0.016, holz(k(2)));
    for (let i = 0; i < 4; i++) { const a = 6.28 * k(10 + i); face(m, [f(a, 0.99), f(a - 0.25, 1.12), f(a - 0.5, 0.97)].map(p => p.setY(max(0.012, p.y - 0.01))), st(LAY.STRAW, HEU, 0.65, { up: 0.6 })); }
  }, { masse: 1 }),
  schleifstein: D('frei', 'werkstatt:14 burg:3.9', 0.32, 0.17, 0.5, 98, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.9), y = 0.3; m.push(); m.move(0, y, 0); scheibenrad(m, 0, 0, 0, 0.17, 0.065, 12, st(LAY.PLAIN, P.stoneDark), k(1)); m.pop(); for (const q of [-1, 1]) { kant(m, [-0.3, 0.27, q * 0.08], [0.3, 0.3, q * 0.08], 0.038, o); for (const x of [-1, 1]) stab(m, [x * 0.27, 0, q * 0.14], [x * 0.2, 0.29, q * 0.08], 0.02, o); } stab(m, [0, y, -0.13], [0, y, 0.15], 0.014, eisen()); stab(m, [0, y, 0.15], [0.07, y + 0.08, 0.155], 0.012, eisen());
  }),
  joch: D('wand', 'hof:2.7', 0.42, 0.09, 0.44, 84, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.95), y = 0.32, X = [-0.39, -0.2, 0, 0.2, 0.39], Y = [0, 0.06, 0.0, 0.06, 0]; m.push(); m.rotZ((k(1) - 0.5) * 0.14); for (let i = 0; i < 4; i++) kant(m, [X[i], y + Y[i], -0.05], [X[i + 1], y + Y[i + 1], -0.05], i % 3 ? 0.075 : 0.055, o);
    for (const q of [-1, 1]) { const x = q * 0.2, e = holz(0.6, 0.75), A = [x - 0.08, y + 0.04, -0.045], B = [x - 0.05, 0.012, 0.055], C = [x + 0.05, 0.012, 0.055], E = [x + 0.08, y + 0.04, -0.045]; stab(m, A, B, 0.012, e); stab(m, B, C, 0.012, e); stab(m, C, E, 0.012, e); } m.pop();
  }, { lehnt: 1 }),
  // Kalte Kochstelle: Steinkranz, Asche, Dreibein mit Kessel
  kochstelle: D('frei', 'haus:37', 0.34, 0.32, 0.72, 128, (m, s) => {
    const k = wuerfel(s); haufen(m, 0, 0, 0.2, 0.19, 0.035, 7, s, st(LAY.SOIL, mix(BRAND, P.stoneDark, 0.35)), [[1, 0.4], [0, 1]]);
    for (let i = 0; i < 6; i++) { if (i === 1 + floor(k(0) * 4)) continue; const a = i * 1.047 + k(1 + i) * 0.3; kiesel(m, cos(a) * 0.23, sin(a) * 0.22, 0.065 + 0.02 * k(9 + i), s + i, fels(k(20 + i), 0.75 + 0.2 * k(28 + i))); }
    const o = holz(0.6, 0.6); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; stab(m, [cos(a) * 0.29, 0, sin(a) * 0.27], [-cos(a) * 0.02, 0.7, -sin(a) * 0.02], 0.014, o); } stab(m, [0, 0.66, 0], [0, 0.34, 0], 0.006, eisen());
    const e = eisen(0.8), d = { ...e, c: e.c.map(v => v * 0.4) }; rund(m, 0, 0.14, 0, [[0.03, 0], [0.105, 0.06], [0.09, 0.15], [0.1, 0.165], [0, 0.13]], 7, e, { farbe: i => i === 3 ? d : e }); for (let i = 0; i < 2; i++) stab(m, [-0.13 + 0.1 * i, 0.03, 0.12 - 0.2 * i], [0.05 + 0.1 * i, 0.05, -0.03], 0.017, st(LAY.BARK, BRAND));
  }),
  saecke: D('wand', 'werkstatt:39 haus:6.3 burg:12', 0.32, 0.22, 0.36, 105, (m, s) => {
    const k = wuerfel(s), n = 2 + floor(k(0) * 2), T = [P.linen, mix(P.linen, P.woodGrey, 0.5), mix(P.linen, P.dirt, 0.35)]; for (let i = 0; i < n; i++) sack(m, [-0.15, 0.13, 0.0][i], [-0.03, -0.04, 0.09][i], [0.33, 0.29, 0.24][i] * (0.9 + 0.15 * k(4 + i)), k(8 + i) * 6, s + i, T[floor(k(12 + i) * 3)]);
  }),
  // Rest eines Flechtzauns, am freien Ende ausgebrochen. quer: geht an der Hausecke von der Wand ab und fasst den Hof ein
  zaunstueck: D('wand', 'hof:33 haus:2.9', 0.62, 0.07, 0.56, 60, (m, s) => {
    const k = wuerfel(s), n = 4, X = i => -0.56 + 1.12 * i / (n - 1), h = i => (i === n - 1 ? 0.16 : 0.36) + 0.06 * k(i), w = st(LAY.WICKER, mix(P.tool, P.woodGrey, 0.3), 0.85), z = i => (k(20 + i) - 0.5) * 0.05; for (let i = 0; i < n; i++) stab(m, [X(i), 0, z(i)], [X(i) + (k(10 + i) - 0.5) * 0.06, h(i) + 0.08 + 0.05 * k(14 + i), z(i) * 1.6], 0.022, holz(k(5)));
    for (let i = 0; i < n - 1; i++) { const a = [X(i), z(i)], b = [X(i + 1), z(i + 1)]; for (const q of [1, -1]) { const p = [[a[0], 0.01, a[1] + q * 0.016], [b[0], 0.01, b[1] + q * 0.016], [b[0], h(i + 1), b[1] + q * 0.012], [a[0], h(i), a[1] + q * 0.012]]; face(m, q > 0 ? p : p.reverse(), w); } face(m, [[a[0], h(i), a[1] + 0.012], [b[0], h(i + 1), b[1] + 0.012], [b[0], h(i + 1), b[1] - 0.012], [a[0], h(i), a[1] - 0.012]], w); }
  }, { quer: 1 }),
  pfosten: D('klein', 'hof:0.57 burg:0.98', 0.1, 0.1, 0.62, 32, (m, s) => {
    const k = wuerfel(s), h = 0.46 + 0.12 * k(0); m.push(); m.rotX((k(1) - 0.5) * 0.16); m.rotZ((k(2) - 0.5) * 0.16); rund(m, 0, 0, 0, [[0.05, -0.02], [0.042, h - 0.03], [0, h]], 5, holz(k(3) * 0.6), { j: 0.12, s }); if (k(4) < 0.7) m.cyl(0, h * 0.62, 0, 0.058, 0.055, 0.045, 5, { ...st(LAY.STRAW, P.linen, 0.7), skip: 't' }); else for (const q of [-1, 1]) stab(m, [0, h * 0.8, 0.045], [q * 0.035, h * 0.66, 0.06], 0.008, eisen()); m.pop();
  }),
  backsteine: D('wand', 'burg:19 werkstatt:31 haus:1.6', 0.36, 0.22, 0.36, 60, (m, s) => {
    const k = wuerfel(s), o = q => st(LAY.BRICK, P.brick, 0.85 + 0.2 * k(q)); m.at(-0.1, 0, -0.02, 0, m => { m.box(0, 0, 0, 0.46, 0.17, 0.28, o(1)); m.box(-0.06, 0.17, 0.0, 0.32, 0.1, 0.27, o(2)); if (k(3) < 0.6) m.box(-0.12, 0.27, -0.03, 0.17, 0.05, 0.2, o(4)); }); for (let i = 0; i < 3; i++) m.at(0.22 + 0.07 * (k(10 + i) - 0.5), i === 2 ? 0.05 : 0, 0.1 - 0.13 * i, k(20 + i) * 3, m => m.box(0, 0, 0, 0.15, 0.05, 0.075, o(5 + i)));
  }, { ziegel: 1 }),
  dachziegel: D('wand', 'burg:0.21 werkstatt:1.8', 0.3, 0.13, 0.3, 64, (m, s) => {
    const k = wuerfel(s), o = q => st(LAY.PLAIN, mix(P.tileOld, P.stoneDark, 0.4), 0.75 + 0.3 * k(q)); for (let i = 0; i < 6; i++) { m.push(); m.move(-0.24 + i * 0.085, 0, 0); m.rotZ(0.16 + 0.06 * k(i)); m.box(0, 0, (k(10 + i) - 0.5) * 0.03, 0.05, 0.23 + 0.02 * k(20 + i), 0.19, o(30 + i)); m.pop(); }
  }, { ziegel: 1 }),
  fass: D('wand', 'werkstatt:2.4 burg:2.3 haus:3.9', 0.29, 0.22, 0.56, 80, (m, s) => {
    const k = wuerfel(s), r = 0.18 + 0.025 * k(0), h = 0.47 + 0.07 * k(1); m.push(); if (k(2) < 0.6) { m.move(-h / 2, r, 0); m.rotZ(-H); fass(m, r, h, 8, k(3), st(LAY.PLANKS, HOLZ[1], 0.8)); boden(m, r * 0.82, 8, st(LAY.PLANKS, HOLZ[1], 0.8)); } else fass(m, r, h, 8, k(3), st(LAY.PLANKS, HOLZ[1], 0.8)); m.pop();
  }, { masse: 1 }),
  butterfass: D('klein', 'haus:1.6', 0.11, 0.11, 0.7, 60, (m, s) => {
    const k = wuerfel(s), o = brett(k(0), 0.95), h = 0.36 + 0.05 * k(1); rund(m, 0, 0, 0, [[0.1, 0], [0.07, h], [0, h + 0.01]], 7, o); for (const q of [0.22, 0.8]) m.cyl(0, h * q, 0, 0.1 - 0.027 * q, 0.1 - 0.027 * q - 0.003, 0.03, 7, { ...holz(0.6, 0.6), skip: 't' }); stab(m, [0, h, 0], [0.015, h + 0.26, 0], 0.012, holz(0.9));
  }),
  // Beide lehnen an der Wand, die Rueckseite fehlt deshalb
  muehlstein: D('wand', 'werkstatt:0.023 hof:0.02', 0.27, 0.1, 0.5, 64, (m, s) => {
    const k = wuerfel(s), r = 0.22 + 0.03 * k(0), n = 12, o = st(LAY.PLAIN, P.stoneDark, 0.95), P2 = (i, q, z) => V(cos(2 * PI * i / n) * q, sin(2 * PI * i / n) * q, z), bruch = floor(k(1) * n), R = i => r * (((i % n) + n) % n === bruch ? 0.86 : 1); m.push(); m.move(0, r * 0.98, 0.01); m.rotX(-0.2);
    for (let i = 0; i < n; i++) { face(m, [P2(i, 0.05, 0.04), P2(i, R(i), 0.035), P2(i + 1, R(i + 1), 0.035), P2(i + 1, 0.05, 0.04)], o); if (oben(2 * PI * (i + 0.5) / n)) face(m, [P2(i, R(i), 0.035), P2(i, R(i), -0.045), P2(i + 1, R(i + 1), -0.045), P2(i + 1, R(i + 1), 0.035)], { ...o, c: o.c.map(v => v * 0.85) }); } face(m, Array.from({ length: 6 }, (_, i) => P2(i * 2, 0.052, 0.03)), st(LAY.PLAIN, P.dark)); m.pop();
  }, { lehnt: 1 }),
  wagenrad: D('wand', 'hof:0.79 werkstatt:0.48', 0.31, 0.11, 0.6, 96, (m, s) => {
    const k = wuerfel(s), r = 0.29, q = 0.235, n = 12, t = 0.022, o = holz(k(0) * 0.7, 0.9), a0 = k(1), Q = (i, e, z) => V(cos(a0 + 2 * PI * i / n) * e, sin(a0 + 2 * PI * i / n) * e, z); m.push(); m.move(0, r * 0.985, 0); m.rotX(-0.2);
    for (let i = 0; i < n; i++) { const a = a0 + 2 * PI * (i + 0.5) / n; face(m, [Q(i, q, t), Q(i, r, t), Q(i + 1, r, t), Q(i + 1, q, t)], { ...o, c: o.c.map(v => v * (0.9 + 0.2 * k(20 + (i >> 1)))) }); if (oben(a)) face(m, [Q(i, r, t), Q(i, r, -t), Q(i + 1, r, -t), Q(i + 1, r, t)], o); if (oben(a + PI)) face(m, [Q(i, q, -t), Q(i, q, t), Q(i + 1, q, t), Q(i + 1, q, -t)], { ...o, c: o.c.map(v => v * 0.6) }); }
    for (let i = 0; i < 3; i++) { const a = a0 + 0.3 + i * PI / 3; stab(m, [cos(a) * q, sin(a) * q, 0], [-cos(a) * q, -sin(a) * q, 0], 0.017, o); } m.at(0, 0, 0, 0, m => { m.rotX(H); m.cyl(0, -0.03, 0, 0.05, 0.042, 0.09, 6, { ...holz(0.6, 0.75) }); }); m.pop();
  }, { lehnt: 1 }),
  altetuer: D('wand', 'haus:0.019 hof:0.02 werkstatt:0.02', 0.42, 0.13, 0.86, 30, (m, s) => {
    const k = wuerfel(s), quer = k(0) < 0.5, o = brett(k(1), 0.85, { rotUV: quer }), w = quer ? 0.8 : 0.44, h = quer ? 0.42 : 0.8; m.push(); m.move(0, 0.005, 0.09); m.rotX(-0.2); m.rotZ((k(2) - 0.5) * 0.04); m.box(0, 0, 0, w, h, 0.03, o); for (const e of [0.2, 0.75]) quer ? m.box(-w / 2 + w * e, 0.02, 0.025, 0.06, h - 0.04, 0.02, { ...o, c: o.c.map(v => v * 0.75), skip: 'nb' }) : m.box(0, h * e, 0.025, w - 0.04, 0.06, 0.02, { ...o, c: o.c.map(v => v * 0.75), skip: 'nb' }); m.pop();
  }, { lehnt: 1 }),
  aschehaufen: D('klein', 'haus:4.5 werkstatt:18 hof:45 burg:19', 0.24, 0.2, 0.14, 44, (m, s) => {
    const k = wuerfel(s), f = haufen(m, 0, 0, 0.2, 0.17, 0.08 + 0.04 * k(0), 7, s, st(LAY.SOIL, mix(BRAND, P.stoneCap, 0.45)), [[1, 0], [0.55, 0.7], [0, 1]]); for (let i = 0; i < 3; i++) { const p = f(6.28 * k(3 + i), 0.5); kiesel(m, p.x, p.z, 0.03, s + i, st(LAY.BARK, BRAND), p.y - 0.02); }
  }, { tuerfern: 0.7 }),
  huehnerkiste: D('wand', 'hof:12', 0.36, 0.24, 0.5, 66, (m, s) => {
    const k = wuerfel(s), o = brett(k(0) * 0.6, 0.8), w = 0.62, y = 0.12; for (const q of [-1, 1]) m.box(q * 0.27, 0, 0, 0.05, y, 0.32, { ...holz(0.3, 0.7), skip: 'bt' }); m.box(0, y, -0.02, w, 0.26, 0.34, o); face(m, [[-0.17, y + 0.02, 0.153], [-0.02, y + 0.02, 0.153], [-0.02, y + 0.19, 0.153], [-0.17, y + 0.19, 0.153]], st(LAY.PLAIN, P.dark));
    m.push(); m.move(0, y + 0.25, -0.01); m.rotX(0.24); for (let i = 0; i < 3; i++) m.at((i - 1) * 0.225 + 0.01 * k(5 + i), 0.006 * (i % 2), 0, (k(8 + i) - 0.5) * 0.06, m => m.box(0, 0, 0, 0.225, 0.025, 0.43 + 0.03 * k(11 + i), brett(k(14 + i), 0.75))); m.pop(); face(m, [[-0.16, 0.012, 0.24], [-0.04, 0.012, 0.24], [-0.04, y + 0.03, 0.15], [-0.16, y + 0.03, 0.15]], o);
  }),
  // Behauene Werksteine auf Rollhoelzern
  quader: D('frei', 'burg:2.2', 0.4, 0.26, 0.36, 60, (m, s) => {
    const k = wuerfel(s), o = q => st(LAY.PLAIN, [P.stoneDark, P.stoneCap, P.stone][floor(k(q) * 3)], 0.8 + 0.2 * k(q + 1)); for (const x of [-0.3, 0.02]) stab(m, [x, 0.03, -0.24], [x + 0.03, 0.03, 0.22], 0.032, rinde(0.7)); m.at(-0.13, 0.05, 0, (k(0) - 0.5) * 0.2, m => { m.box(-0.1, 0, 0, 0.23, 0.16, 0.3, { ...o(2), taper: 0.006 }); m.box(0.15, 0, 0.02, 0.24, 0.15, 0.26, { ...o(4), taper: 0.006 }); if (k(5) < 0.6) m.at(-0.02, 0.16, 0, k(6) - 0.5, m => m.box(0, 0, 0, 0.27, 0.13, 0.2, { ...o(7), taper: 0.008 })); }); m.at(0.27, 0, 0.12, k(9) * 2, m => m.box(0, 0, 0, 0.18, 0.13, 0.15, { ...o(8), taper: 0.012 }));
  }, { masse: 1 }),
  balken: D('wand', 'burg:3 werkstatt:3.3 haus:1.9', 0.72, 0.2, 0.28, 72, (m, s) => {
    const k = wuerfel(s), l = 0.58 + 0.1 * k(0); for (let i = 0; i < 5; i++) { const oben = i > 2, z = oben ? -0.06 + (i - 3) * 0.13 : -0.13 + i * 0.13, y = oben ? 0.18 : 0.06, dx = (k(10 + i) - 0.5) * 0.12, q = (k(20 + i) - 0.5) * 0.04, a = l * (0.85 + 0.15 * k(30 + i)); m.beam(dx - a, y, z - q, dx + a, y + (k(40 + i) - 0.5) * 0.02, z + q, 0.11, { ...holz(k(50 + i), 0.75 + 0.25 * k(60 + i)) }); }
  }, { masse: 1 }),
  // Moerteltrog mit Schaufel und Sandhaufen
  moertel: D('frei', 'burg:41 werkstatt:30', 0.44, 0.28, 0.72, 76, (m, s) => {
    const k = wuerfel(s), o = brett(k(0), 0.85, { rotUV: true }), kalk = st(LAY.PLASTER, P.plasterGrey, 0.75); m.at(-0.16, 0, 0.02, (k(1) - 0.5) * 0.3, m => { for (const q of [-1, 1]) { m.box(0, 0, q * 0.15, 0.5, 0.13, 0.025, o); m.box(q * 0.24, 0, 0, 0.025, 0.13, 0.28, { ...o, skip: 'bsn' }); } face(m, [[-0.23, 0.085, 0.14], [0.23, 0.07, 0.14], [0.23, 0.09, -0.14], [-0.23, 0.08, -0.14]], kalk); stab(m, [0.05, 0.08, 0], [0.24, 0.68, -0.1], 0.014, holz(k(2))); });
    haufen(m, 0.25, -0.05, 0.18, 0.2, 0.13, 7, s, st(LAY.SOIL, mix(P.stoneWarm, P.dirt, 0.45)), [[1, 0], [0.5, 0.72], [0, 1]]);
  }),
  // --- Dinge der Jahreszeit und einzelner Gewerbe, nur ueber beiwerk.js ---
  // Netz zum Trocknen ueber zwei Gabelstangen, unten mit Senksteinen
  netz: D('frei', 'jahr:0', 0.78, 0.2, 1.06, 150, (m, s) => {
    const k = wuerfel(s), X = 0.7, o = holz(k(0), 0.85), g = st(LAY.CLOTH, mix(P.tool, P.woodGrey, 0.35), 0.8, { two: true }), n = 9, r = 4; for (const q of [-1, 1]) { stab(m, [q * X, 0, 0.03 * q], [q * (X + 0.02), 1.04, 0], 0.024, o); stab(m, [q * X, 0.9, 0], [q * (X - 0.05), 1.06, 0.05], 0.013, o); } stab(m, [-X - 0.06, 0.95, 0], [X + 0.06, 0.95, 0], 0.017, o);
    const Q = (i, e) => { const t = i / n, u = e / r, l = 0.62 + 0.16 * sin(PI * t * 2 + k(1) * 6) + 0.05 * (k(20 + i) - 0.5); return V(-X * 0.92 + 1.84 * X * t + 0.02 * sin(i * 2.1 + e), 0.95 - u * l, 0.02 + 0.13 * u + 0.03 * sin(i * 1.9 + k(2) * 6) * u); };
    const faden = (a, b, d = 0.0055) => { const v = V(b.y - a.y, a.x - b.x, 0).normalize().multiplyScalar(d), p = [a.clone().sub(v), a.clone().add(v), b.clone().add(v), b.clone().sub(v)]; face(m, p, g); };
    for (let i = 0; i < n; i++) for (let e = 0; e < r; e++) { faden(Q(i, e), Q(i + 1, e + 1)); faden(Q(i + 1, e), Q(i, e + 1)); }
    for (let i = 0; i <= n; i += 3) { const p = Q(i, r); kiesel(m, p.x, p.z, 0.035, s + i, fels(k(40 + i), 0.8), max(0.02, p.y - 0.03)); }
  }, { frei: 1 }),
  // Fischreuse aus Weide, liegt an der Wand
  reuse: D('wand', 'jahr:0', 0.42, 0.17, 0.34, 96, (m, s) => {
    const k = wuerfel(s), o = st(LAY.WICKER, mix(P.tool, P.woodGrey, 0.25), 0.85), d = { ...o, c: o.c.map(v => v * 0.35) }; m.push(); m.move(-0.36, 0.145, 0); m.rotZ(-H + 0.06); rund(m, 0, 0, 0, [[0.035, 0], [0.11, 0.16], [0.13, 0.42], [0.15, 0.7], [0.05, 0.5], [0, 0.48]], 8, o, { j: 0.04, s, farbe: i => i > 3 ? d : o }); m.pop();
    m.push(); m.move(0.34, 0.15, 0); m.rotZ(-H); m.cyl(0, 0, 0, 0.158, 0.158, 0.025, 8, { ...holz(k(1), 0.8), skip: 'tb' }); m.pop();
  }),
  // Stockfisch am Trockengestell
  stockfisch: D('frei', 'jahr:0', 0.6, 0.2, 0.98, 130, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.85), X = 0.52; for (const q of [-1, 1]) for (const e of [-1, 1]) stab(m, [q * X, 0, e * 0.17], [q * X, 0.98, -e * 0.03], 0.019, o); stab(m, [-X - 0.06, 0.92, 0], [X + 0.06, 0.92, 0], 0.017, o);
    for (let i = 0; i < 9; i++) { if (k(10 + i) < 0.14) continue; const x = -0.44 + i * 0.11, l = 0.24 + 0.07 * k(20 + i), z = 0.022 * (i % 2 ? 1 : -1), c = st(LAY.PLAIN, mix(P.stoneCap, P.tool, 0.25 + 0.25 * k(30 + i)), 0.85, { two: true }); face(m, [[x - 0.012, 0.92, z], [x - 0.042, 0.92 - l * 0.55, z * 1.5], [x, 0.92 - l, z], [x + 0.042, 0.92 - l * 0.55, z * 1.5], [x + 0.012, 0.92, z]], c); }
  }, { frei: 1 }),
  // Lastschlitten mit Kufen und zwei Rundhoelzern
  schlitten: D('frei', 'jahr:0', 0.6, 0.24, 0.42, 130, (m, s) => {
    const k = wuerfel(s), o = holz(k(0), 0.9); for (const q of [-1, 1]) { const z = q * 0.16; kant(m, [-0.5, 0.03, z], [0.36, 0.03, z], 0.045, o); kant(m, [0.36, 0.03, z], [0.55, 0.22, z], 0.04, o); for (const x of [-0.36, 0.22]) stab(m, [x, 0.05, z], [x, 0.17, z * 0.95], 0.02, o); } for (let i = 0; i < 4; i++) bohle(m, [-0.42 + i * 0.23, 0.18, -0.2], [-0.42 + i * 0.23, 0.18, 0.2], 0.12, 0.025, holz(k(3 + i), 0.95)); stab(m, [0.54, 0.21, -0.18], [0.54, 0.21, 0.18], 0.014, o);
    if (k(8) < 0.65) for (let i = 0; i < 3; i++) m.beam(-0.44, 0.245 + (i > 1 ? 0.09 : 0), i > 1 ? 0 : i * 0.13 - 0.065, 0.3, 0.245 + (i > 1 ? 0.09 : 0), i > 1 ? 0.01 : i * 0.13 - 0.06, 0.1, rinde(0.8 + 0.1 * i));
  }, { masse: 1, frei: 1 }),
  // Zur Seite geschaufelter Schnee, die Holzschaufel steckt darin
  schneehaufen: D('frei', 'jahr:0', 0.42, 0.3, 0.86, 80, (m, s) => {
    const k = wuerfel(s), h = 0.24 + 0.08 * k(0), f = haufen(m, 0, 0, 0.38, 0.26, h, 9, s, st(LAY.PLAIN, mix(P.white, P.stoneCap, 0.12), 1), [[1, 0], [0.78, 0.55], [0.4, 0.92], [0, 1]]), p = f(1 + 4 * k(1), 0.45); stab(m, [p.x, p.y - 0.06, p.z], [p.x + 0.1 * (k(2) - 0.5), p.y + 0.5, p.z - 0.09], 0.014, holz(k(3)));
  }, { frei: 1 }),
  // Flacher Korb voller Aepfel, daneben ein zweiter
  aepfel: D('klein', 'jahr:0', 0.32, 0.19, 0.24, 130, (m, s) => {
    const k = wuerfel(s), o = st(LAY.WICKER, P.tool, 0.85), C = [mix(P.red, P.tool, 0.45), mix(P.thatch, P.leaf, 0.35), mix(P.red, P.thatch, 0.6)]; for (let e = 0; e < 2; e++) { const x = e ? 0.17 : -0.13, z = e ? 0.04 : -0.02, r = e ? 0.115 : 0.15, h = e ? 0.12 : 0.14; rund(m, x, 0, z, [[r * 0.8, 0], [r, h], [r * 0.85, h * 0.85], [0, h * 0.95]], 7, o, { j: 0.05, s: s + e }); for (let i = 0; i < (e ? 4 : 6); i++) { const a = i * 1.25 + k(e) * 3, q = i ? r * 0.55 : 0; kiesel(m, x + cos(a) * q, z + sin(a) * q, 0.045, s * 3 + i + e * 9, st(LAY.PLAIN, C[floor(k(9 + i) * 3)], 0.9), h * 0.86); } }
  }),
  // Kohlkoepfe und Rueben, zum Einkellern vor die Wand geschuettet
  kohl: D('wand', 'jahr:0', 0.36, 0.22, 0.26, 130, (m, s) => {
    const k = wuerfel(s); for (let i = 0; i < 7; i++) { const oben = i > 4, x = oben ? (i - 5.5) * 0.22 : (i - 2) * 0.145, z = oben ? -0.03 : (k(i) - 0.4) * 0.14; brocken(m, x, oben ? 0.085 : 0, z, 0.078 + 0.018 * k(10 + i), s * 5 + i, st(LAY.LEAF, mix(P.leaf, P.linen, 0.3 + 0.25 * k(20 + i)), 0.75 + 0.2 * k(30 + i))); }
  }),
};
// Flacher Stein, halb im Boden (4 Dreiecke)
function kiesel(m, x, z, r, s, o, y = 0) { const k = wuerfel(s, 66), a0 = k(0) * 6, T = V(x + (k(1) - 0.5) * r * 0.5, y + r * (0.55 + 0.4 * k(2)), z + (k(3) - 0.5) * r * 0.5), U = [0, 1, 2, 3].map(i => { const a = a0 - H * i - 0.5 * k(4 + i), q = r * (0.8 + 0.4 * k(8 + i)); return V(x + cos(a) * q, y - 0.005, z + sin(a) * q); }); for (let i = 0; i < 4; i++) face(m, [U[i], U[(i + 1) % 4], T], o); }

// Baut mit eigener Saat fuer Texturversatz und verrauschte Formen, damit gleiche Saat gleiche Ecken gibt und der Zufall des Hauses unberuehrt bleibt
function eigen(m, saat, fn) { const alt = m.seed; m.seed = 1000 + (saat | 0) * 37; const r = fn(); m.seed = alt; return r; }
export function ding(m, name, x, z, ry = 0, s = 0) { eigen(m, s, () => m.at(x, 0, z, ry, m => DINGE[name].make(m, s))); return m; }

// ---------- Aufstellen ----------
// Seiten eines Baukoerpers: Normale nach aussen, Richtung nach rechts (von aussen gesehen), Drehung
const SEITE = { s: [0, 1, 1, 0, 0], e: [1, 0, 0, -1, H], n: [0, -1, -1, 0, PI], w: [-1, 0, 0, 1, -H] };
const liste = t => !t ? [] : Array.isArray(t) ? t : [t], kiste = (x, z, b, t, ry = 0) => ({ x, z, b, t, c: cos(ry), s: sin(ry) }), rechteck = ([x0, z0, x1, z1]) => kiste((x0 + x1) / 2, (z0 + z1) / 2, abs(x1 - x0) / 2, abs(z1 - z0) / 2);
const ecken = q => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [q.x + a * q.b * q.c + b * q.t * q.s, q.z - a * q.b * q.s + b * q.t * q.c]);
// Ueberschneiden sich zwei gedrehte Rechtecke (Trennachsen), l = Luft dazwischen
export function schneidet(p, q, l = 0) {
  const dx = q.x - p.x, dz = q.z - p.z; for (const [ax, az] of [[p.c, -p.s], [p.s, p.c], [q.c, -q.s], [q.s, q.c]]) { const r = k => k.b * abs(k.c * ax - k.s * az) + k.t * abs(k.s * ax + k.c * az); if (abs(dx * ax + dz * az) >= r(p) + r(q) + l) return false; } return true;
}
/* Stellt 6 bis 12 Dinge um den Baukoerper w x d mit der Mitte x, z.
   tuer   { seite: 's'|'e'|'n'|'w', x, b } oder Liste davon. x = Lage der Tuermitte entlang der Wand (bei e und w die z-Koordinate), b = Breite
   frei   Rechtecke [x0, z0, x1, z1] fuer Arbeitsplaetze und Wege
   rand   aeussere Grenze [x0, z0, x1, z1], sonst 1 Einheit rings um den Baukoerper
   art    'haus' | 'hof' | 'werkstatt' | 'burg', n = feste Anzahl, hoch = Platz unter der Traufe, dreiecke = Obergrenze
   Gibt [{ name, x, z, ry, s, seite, b, t }] zurueck. */
export function umstellen(m, { w, d, x = 0, z = 0, tuer, frei = [], rand, saat = 1, art = 'haus', n, hoch = 1.32, dreiecke = 650 }) {
  const k = wuerfel(saat, 311), da = [], tueren = liste(tuer).map(t => ({ b: 0.5, x: t.seite === 'e' || t.seite === 'w' ? z : x, ...t })), R = rand || [x - w / 2 - 1, z - d / 2 - 1, x + w / 2 + 1, z + d / 2 + 1], haus = kiste(x, z, w / 2, d / 2); let zahl = 0, wurf = 100; const Z = () => k(wurf++);
  const punkt = (sd, u, aus) => { const [nx, nz, tx, tz] = SEITE[sd], a = (nx ? w : d) / 2 + aus; return [x + nx * a + tx * u, z + nz * a + tz * u]; }, laenge = sd => sd === 's' || sd === 'n' ? w : d;
  const tuerort = t => { const [nx, nz] = SEITE[t.seite]; return nx ? [x + nx * w / 2, t.x] : [t.x, z + nz * d / 2]; };
  const gaenge = tueren.map(t => { const [nx, nz] = SEITE[t.seite], [px, pz] = tuerort(t), q = (t.b + 0.3) / 2; return kiste(px + nx * 0.7, pz + nz * 0.7, nx ? 0.7 : q, nx ? q : 0.7); }), zu = [...frei.map(rechteck), ...gaenge];
  // Schmutzseite: neben der Tuerseite, selten dahinter. Sie bekommt 40 Prozent, die Tuerseite 32, eine zweite Seite 20, der Rest 8
  const front = tueren[0]?.seite || 's', hinten = { s: 'n', n: 's', e: 'w', w: 'e' }[front], rest = ['s', 'e', 'n', 'w'].filter(q => q !== front && q !== hinten), schmutz = k(1) < 0.15 ? hinten : rest.splice(floor(k(2) * 2), 1)[0]; if (schmutz !== hinten) rest.push(hinten); const waehle = v => v < 0.4 ? schmutz : v < 0.72 ? front : v < 0.92 ? rest[0] : rest[1];
  // Reihenfolge der Auswahl: gewichteter Zufall, schwere Gewichte kommen meist zuerst dran
  const namen = Object.keys(DINGE).filter(q => { const e = DINGE[q]; return e.g[art] && e.h <= hoch && (!e.ziegel || m.bw?.ziegel); }).map((q, i) => [k(400 + i) ** (1 / DINGE[q].g[art]), q]).sort((a, b) => b[0] - a[0]).map(q => q[1]);
  const masse = namen.filter(q => DINGE[q].masse), mittel = namen.filter(q => !DINGE[q].masse && DINGE[q].platz !== 'klein'), klein = namen.filter(q => DINGE[q].platz === 'klein'), soll = n ?? 6 + floor(k(0) * 7), sollMasse = min(soll, k(3) < 0.7 ? 3 : 2), sollKlein = min(klein.length >> 1, floor(soll * 0.28));
  const passt = (e, px, pz, ry) => { const q = kiste(px, pz, e.b, e.t, ry); return ecken(q).every(([a, b]) => a >= R[0] && a <= R[2] && b >= R[1] && b <= R[3]) && !schneidet(q, haus) && !zu.some(f => schneidet(q, f)) && !da.some(f => schneidet(q, f.q, 0.02)) && (!e.tuerfern || tueren.every(t => { const [a, b] = tuerort(t); return hypot(px - a, pz - b) >= e.tuerfern + e.r * 0.5; })); };
  const stelle = (name, px, pz, ry, seite) => { const e = DINGE[name]; if (zahl + e.n > dreiecke || !passt(e, px, pz, ry)) return false; const s = 1 + floor(k(600 + da.length) * 997); da.push({ name, x: px, z: pz, ry, s, seite, b: e.b, t: e.t, q: kiste(px, pz, e.b, e.t, ry) }); zahl += e.n; return true; };
  // ein Platz an der Wand oder davor; lehnende Dinge brauchen Wand im Ruecken und stehen dicht an
  const anWand = (name, sd, u, wz, dreh) => { const e = DINGE[name], L = laenge(sd) / 2; if (e.quer && wz < 0.75) { const q = u < 0 ? -1 : 1, a = -H + dreh * 0.1, [px, pz] = punkt(sd, q * (L - 0.1 - 0.06 * abs(dreh)), e.b + 0.05); return stelle(name, px, pz, SEITE[sd][4] + a, sd); } const luft = e.lehnt ? -e.b : e.ueber ? e.ueber - e.b : e.platz === 'frei' ? 0.25 : -e.b * 0.4, grenze = max(0, L + luft), a = e.lehnt ? dreh * 0.12 : (dreh < 0 ? -1 : 1) * (0.05 + abs(dreh) * (e.platz === 'frei' ? 0.38 : 0.2)), tief = e.t * cos(a) + e.b * abs(sin(a)), aus = tief + (e.lehnt ? 0.005 : e.platz === 'frei' ? 0.05 + wz * 0.55 : 0.04 + wz * 0.16); if (e.lehnt && e.b > L) return false; const [px, pz] = punkt(sd, u * grenze, aus); return stelle(name, px, pz, SEITE[sd][4] + a, sd); };
  const setzeGross = name => { const sd = da.length || Z() < 0.35 ? waehle(Z()) : front; for (let i = 0; i < 16; i++) if (anWand(name, i < 8 ? sd : waehle(Z()), Z() * 2 - 1, Z(), Z() * 2 - 1)) return true; return false; };
  // Rundum absuchen, wenn das Wuerfeln keinen Platz findet
  const suche = name => { for (const sd of [schmutz, front, ...rest]) for (let u = -1; u <= 1; u += 0.1) if (anWand(name, sd, u, k(1500 + da.length) * 0.3, k(1600 + da.length) * 0.6 - 0.3)) return true; return false; };
  // Kleines steht neben der Tuer oder bei etwas Grossem
  const setzeKlein = name => { const e = DINGE[name]; for (let i = 0; i < 12; i++) { const t = tueren[floor(Z() * tueren.length)], a = Z() * 6; if (t && Z() < 0.4) { const [nx, nz, tx, tz] = SEITE[t.seite], [px, pz] = tuerort(t), q = (Z() < 0.5 ? -1 : 1) * (t.b / 2 + 0.16 + e.b + Z() * 0.45), aus = e.r + 0.03 + Z() * 0.2; if (stelle(name, px + tx * q + nx * aus, pz + tz * q + nz * aus, a, t.seite)) return true; } else if (da.length) { const g = da[floor(Z() ** 1.5 * da.length)], v = Z() * 6.28, f = 0.03 + Z() * 0.12, lx = cos(v) * (g.b + e.r + f), lz = sin(v) * (g.t + e.r + f); if (stelle(name, g.x + lx * g.q.c + lz * g.q.s, g.z - lx * g.q.s + lz * g.q.c, a, g.seite)) return true; } else if (anWand(name, waehle(Z()), Z() * 2 - 1, Z(), Z())) return true; } return false; };
  // Kommt eine zu gleichmaessige Aufstellung heraus, wird neu gewuerfelt
  const schief = () => { const v = ['s', 'e', 'n', 'w'].map(q => da.filter(e => e.seite === q).length); return max(...v) - min(...v) >= 3 || hypot(da.reduce((a, e) => a + e.x - x, 0), da.reduce((a, e) => a + e.z - z, 0)) > 0.2 * w * da.length; };
  for (let lauf = 0; lauf < 20; lauf++) { da.length = 0; zahl = 0; wurf = 2000 + lauf * 9000; fuelle(); if (schief()) break; }
  // Erst zwei bis drei Dinge mit Masse, dann Mittleres, zuletzt Kleinkram. Wo wenig Platz ist, wird der Rest der Reihe nach abgesucht
  function fuelle() {
    const luft = q => zahl + DINGE[q].n + (soll - da.length - 1) * 40 <= dreiecke, steht = q => da.some(e => e.name === q);
    for (const q of masse) { if (da.length >= sollMasse) break; if (luft(q)) setzeGross(q) || suche(q); }
    for (const q of mittel) { if (da.length >= soll - sollKlein) break; if (luft(q)) { setzeGross(q); if (DINGE[q].quer && Z() < 0.5 && da.length < soll - sollKlein) setzeGross(q); } }
    for (const q of klein) { if (da.length >= soll) break; setzeKlein(q); }
    const selten = q => DINGE[q].g[art] < 0.2; for (const q of [...mittel, ...klein, ...masse].filter(q => !steht(q)).sort((a, b) => selten(a) - selten(b)).concat(klein.filter(e => DINGE[e].oft))) { if (da.length >= max(6, soll - 2) || da.length >= soll) break; suche(q); }
  }
  eigen(m, saat, () => { for (const e of da) { m.seed = 1000 + e.s * 37; m.at(e.x, 0, e.z, e.ry, m => DINGE[e.name].make(m, e.s)); } });
  return da.map(({ q, ...e }) => e);
}

// ---------- Wandfuss ----------
// Stuecke im System der Wand: Wandflaeche bei z = 0, +z nach aussen, k = Wuerfel, b = halbe Breite, voll = 0 spart Dreiecke
const GRUEN = [mix(P.leaf, P.moss, 0.5), P.leaf, mix(P.leaf, P.thatch, 0.4), mix(P.leaf, P.leafDark, 0.6)];
const STUECK = {
  // Feldstein, der halb in Wand und Boden steckt (15 oder 4 Dreiecke)
  stein: { b: k => 0.09 + 0.07 * k(1), n: [15, 4], make(m, k, b, voll) { const o = fels(k(3), 0.75 + 0.3 * k(4)), s = floor(k(2) * 9999); voll ? brocken(m, 0, -b * 0.25, b * 0.35, b, s, o) : kiesel(m, 0, b * 0.5, b, s, o); } },
  // Gras in Horsten: vorn einzelne Halme, dahinter breite dunkle Blaetter, die aus der Ferne als Masse stehen
  gras: { b: k => 0.18 + 0.16 * k(1), n: [16, 8], make(m, k, b, voll) {
    const n = voll ? 16 : 8, horste = voll ? 4 : 2, h0 = 0.25 + 0.17 * k(2), c = GRUEN[floor(k(3) * 4)]; for (let i = 0; i < n; i++) { const g = i % horste, e = floor(i / horste), breit = e === 0, f = breit ? (k(9 + g) - 0.5) * 0.5 : (e - 0.5) / (n / horste - 1) * 2 - 1, x = ((g + 0.5) / horste * 2 - 1) * b * 0.8 + f * 0.05, h = h0 * (0.6 + 0.6 * k(70 + g)) * (breit ? 0.7 : (0.75 + 0.45 * k(20 + i)) * (1 - 0.3 * f * f)), q = breit ? 0.065 + 0.035 * k(30 + i) : 0.015 + 0.012 * k(30 + i), z = 0.03 + 0.06 * k(80 + g) + (breit ? -0.01 : 0.03 * k(40 + i)); face(m, [[x - q, -0.005, z], [x + q, -0.005, z], [x + f * h * 0.7, h, z + (breit ? 0.02 : 0.03 + 0.1 * k(50 + i))]], st(LAY.LEAF, c, breit ? 0.7 : 0.8 + 0.35 * k(60 + i), { up: 0.75 })); }
  } },
  // Brennnesseln als dichter Trupp, die Blaetter haengen abwechselnd links und rechts (24 oder 16 Dreiecke)
  nessel: { b: k => 0.17 + 0.12 * k(1), n: [24, 16], make(m, k, b, voll) {
    const n = voll ? 6 : 4; for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n * 2 - 1) * (b - 0.05) + (k(i) - 0.5) * 0.05, z = 0.03 + 0.11 * k(5 + i), h = (0.26 + 0.2 * k(12 + i)) * (1 - 0.3 * abs(i - (n - 1) / 2) / n), dx = (k(20 + i) - 0.5) * 0.12, dz = 0.06 * k(28 + i), c = GRUEN[k(36 + i) < 0.7 ? 1 : 3], X = f => [x + dx * f, h * f, z + dz * f]; face(m, [[x - 0.011, 0, z], [x + 0.011, 0, z], X(1)], st(LAY.LEAF, c, 0.7, { up: 0.5 }));
      for (let e = 0; e < 3; e++) { const f = 0.42 + 0.27 * e, q = (e + i) % 2 ? 1 : -1, l = 0.12 - 0.02 * e, [a, y, d] = X(f), s = [a + q * l, y - 0.035 + 0.03 * k(44 + i * 4 + e), d + 0.05 * k(74 + i * 4 + e)], u = [a, y - 0.045, d + 0.012], v = [a, y + 0.028, d]; face(m, q > 0 ? [u, s, v] : [s, u, v], st(LAY.LEAF, c, 0.8 + 0.16 * e, { up: 0.75 })); } }
  } },
  // Ein handgrosser Brocken und Bruch daneben
  schutt: { b: k => 0.13 + 0.05 * k(1), n: [12, 8], make(m, k, b, voll) { const o = i => fels(k(20 + i), 0.75 + 0.3 * k(25 + i)), r = 0.085 + 0.03 * k(10), q = k(9) < 0.5 ? -1 : 1; kiesel(m, q * (b - r), 0.05, r, floor(k(15) * 9999), o(0)); for (let i = 1; i < (voll ? 3 : 2); i++) kiesel(m, -q * (b - 0.05 - 0.07 * (i - 1)), 0.03 + 0.1 * k(5 + i), 0.04 + 0.02 * k(10 + i), floor(k(15 + i) * 9999), o(i)); } },
};
// Anteile je Umgebung: Stein, Gras, Nessel, Schutt
const MISCHUNG = { gras: [0.16, 0.52, 0.22, 0.1], hof: [0.26, 0.36, 0.18, 0.2], burg: [0.36, 0.24, 0.12, 0.28] };
/* Angespuelte Erde, alle 0,15 bis 0,25 gestuetzt: an der Wand 0,04 bis 0,25 hoch in Buckeln, auf dem Boden Zungen und Luecken. ort(u, aus) -> [x, z]
   h0, o0 = Hoehe und Ausladung am Anfang, h1, o1 am Ende. t0, t1 = dort steht eine Tuer, die Erde laeuft auf Bodenhoehe aus */
function erdsaum(m, ort, a, b, k, h0, h1, o0, o1, c, tief, t0, t1) {
  const n = max(2, Math.ceil((b - a) / 0.2)), U = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (i + (i % n ? (k(i) - 0.5) * 0.24 : 0)) / n), l = 0.62, welle = u => { const q = (u - a) / l + k(990) * 5, i = floor(q), f = q - i, g = f * f * (3 - 2 * f); return k(700 + i) * (1 - g) + k(701 + i) * g; };
  const nah = u => min(t0 ? min(1, (u - a) / 0.26) : 1, t1 ? min(1, (b - u) / 0.26) : 1), hoch = U.map((u, i) => i === 0 ? h0 : i === n ? h1 : max(0.004, (0.055 + 0.195 * welle(u) ** 1.1 * (0.6 + 0.4 * k(80 + i))) * nah(u)));
  const T = U.map((u, i) => { const [x, z] = ort(u, 0.006, 0); return V(x, hoch[i], z); }), B = [[a, o0, -o0], ...U.slice(1).map((v, i) => { const u = (U[i] + v) / 2, q = k(200 + i); return [u, (q < 0.16 ? 0.02 : 0.06 + 0.13 * welle(u) + 0.09 * k(240 + i) + (q > 0.8 ? 0.1 : 0)) * tief * (0.35 + 0.65 * nah(u)), 0]; }), [b, o1, o1]].map(([u, q, dazu]) => { const [x, z] = ort(u, q, dazu); return V(x, 0.007, z); }), M = [a, ...U.slice(1).map((v, i) => (U[i] + v) / 2), b];
  // Unten zeigt die Normale nach oben wie beim Boden, dann verschwindet die Kante. Textur laeuft entlang der Wand und die Boeschung hinauf
  const NT = T.map((p, i) => V(0, 0, 0)), auf = V(0, 1, 0), d = V(0, 0, 0), e = V(0, 0, 0), F = [], s = 1 / LAY_SCALE[LAY.SOIL], uo = i => [U[i] * s, hoch[i] * s], ub = i => [M[i] * s, -hypot(ort(M[i], 0)[0] - B[i].x, ort(M[i], 0)[1] - B[i].z) * s]; for (let i = 0; i <= n; i++) { F.push([B[i], B[i + 1], T[i], auf, auf, NT[i], ub(i), ub(i + 1), uo(i)]); if (i < n) F.push([B[i + 1], T[i + 1], T[i], auf, NT[i + 1], NT[i], ub(i + 1), uo(i + 1), uo(i)]); }
  F.forEach(([p, q, r], j) => { d.copy(q).sub(p); e.copy(r).sub(p); d.cross(e); const i = j >> 1; NT[i].add(d); if (j % 2) NT[i + 1].add(d); }); for (const q of NT) q.lengthSq() < 1e-12 ? q.copy(auf) : q.normalize().lerp(auf, 0.45).normalize();
  const o = st(LAY.SOIL, c, 1, { ao: p => 1 - 0.3 * min(1, max(0, p.y - 0.007) / 0.09) }), n0 = m.col.length; for (const [p, q, r, na, nb, nc, ...uv] of F) m.tri(p, q, r, ...uv, o, na, nb, nc);
  // Die Farbe laeuft vom trockenen Hofboden zur feuchten, dunklen Erde an der Wand
  const nass = gedeckt(ERDE.map(v => v * 0.62), LAY.SOIL); for (let i = n0; i < m.col.length; i += 3) { const t = min(1, max(0, m.pos[i + 1] - 0.007) / 0.07); for (let e = 0; e < 3; e++) m.col[i + e] += (nass[e] - m.col[i + e]) * t; }
}
/* Bricht die Linie zwischen Wand und Boden rings um w x d (oder um einen Turm mit Radius rund), Mitte x, z.
   tuer wie bei umstellen: dort waechst nichts, davor liegt zertretene Erde. rand = aeussere Grenze [x0, z0, x1, z1], bis zu der das Beiwerk reichen darf. ohne = Seiten, die ausfallen ('n', 'ew' …), dichte > 1 setzt enger
   art: 'gras' | 'hof' | 'burg'. Bei rund ist tuer.x der Winkel ab Sueden nach Osten. Gibt [{ s, t, b, seite }] zurueck: Mitte s und halbe Breite b entlang des Umfangs ab Suedwestecke, gegen den Uhrzeigersinn von oben */
export function wandfuss(m, { w, d, x = 0, z = 0, rund: rad, tuer, rand, saat = 1, art = 'gras', ohne = '', dichte = 1 }) {
  const k = wuerfel(saat, 733), A = MISCHUNG[art] || MISCHUNG.gras, weg = [], tueren = liste(tuer), grob = 's e n w'.split(' ')[floor(k(1) * 4)], ton = mix(HOF, ERDE, 0.1 + 0.2 * k(2)); let anfang = 0, nr = 0, laenge = 0;
  const seiten = rad ? [['r', 2 * PI * rad]] : ['s', 'e', 'n', 'w'].map(q => [q, q === 's' || q === 'n' ? w : d]);
  // Ort auf der Wand: u ab dem linken Ende der Seite, von aussen gesehen, aus = Abstand von der Wand, dazu = Stueck ueber die Ecke hinaus
  const ort = (sd, u, aus = 0, dazu = 0) => { if (rad) { const a = u / rad; return [x + sin(a) * (rad + aus), z + cos(a) * (rad + aus), a]; } const [nx, nz, tx, tz, ry] = SEITE[sd], v = u + dazu - (nx ? d : w) / 2; return [x + nx * (w / 2 + aus) + tx * v, z + nz * (d / 2 + aus) + tz * v, ry]; };
  // Naeher als 0,25 an der Grenze wird alles flacher an die Wand gedrueckt
  const platz = sd => !rand || rad ? 1 : max(0.1, min(1, { s: rand[3] - z - d / 2, e: rand[2] - x - w / 2, n: z - d / 2 - rand[1], w: x - w / 2 - rand[0] }[sd] / 0.25)), knapp = rad ? 1 : min(...'senw'.split('').map(platz));
  const eh = i => 0.03 + 0.06 * k(10 + i % 4), ea = i => (0.06 + 0.08 * k(20 + i % 4)) * knapp;
  eigen(m, saat, () => {
    const vorher = m.triCount; seiten.forEach(([sd, L], nr0) => {
      if (ohne.includes(sd)) { anfang += L; return; }
      laenge += L; const T = tueren.filter(t => rad || t.seite === sd).map(t => { const b = t.b ?? 0.5; if (rad) return { u: (((t.x || 0) * rad) % L + L) % L, b }; const [, , tx, tz] = SEITE[sd], v = t.x ?? (tx ? x : z); return { u: L / 2 + (tx ? (v - x) * tx : (v - z) * tz), b }; }).sort((a, b) => a.u - b.u);
      for (const t of T) { const [px, pz, ry] = ort(sd, t.u); m.at(px, 0, pz, ry, m => { const n = 7, q = t.b / 2 + 0.1; face(m, [[-t.b / 2, 0.02, 0.004], ...Array.from({ length: n }, (_, i) => { const a = PI * (1 - i / (n - 1)), f = 0.7 + 0.6 * k(80 + i); return [cos(a) * q * f, 0.02, 0.03 + sin(a) * 0.42 * f]; }), [t.b / 2, 0.02, 0.004]], st(LAY.SOIL, TRITT, 1, { ao: 1 })); }); }
      // Erdsaum zwischen den Tueren, an den Ecken schliesst er an die Nachbarseite an
      let von = 0; const teile = []; [...T, null].forEach((t, i) => { const bis = t ? t.u - t.b / 2 - 0.02 : L, links = von === 0, q = wuerfel(saat * 17 + nr0 * 5 + i, 735); if (bis - von > 0.1) erdsaum(m, (u, aus, dazu) => ort(sd, u, aus, (u === 0 || u === L) && !rad ? dazu : 0), von, bis, q, links ? eh(rad ? 0 : nr0) : 0.004, t ? 0.004 : eh(rad ? 0 : nr0 + 1), links ? ea(rad ? 0 : nr0) : 0.02, t ? 0.02 : ea(rad ? 0 : nr0 + 1), ton, platz(sd), !links, !!t); teile.push([links ? 0 : von + 0.08, t ? bis - 0.08 : L]); if (t) von = t.u + t.b / 2 + 0.02; });
      const nord = sd === 'n' || sd === 'r', nesseln = nord || sd === grob ? 2 : 0.8, g = [A[0], A[1], A[2] * nesseln, A[3]], sum = g.reduce((a, b) => a + b, 0), art4 = Object.keys(STUECK);
      // Beiwerk: zwischen zwei Stuecken bleiben hoechstens 0,42 frei. Zusammen mit dem Saum hoechstens 30 Dreiecke je Einheit, sonst kommt die sparsame Fassung. Die Tuerseite nimmt den naechsten etwas vorweg
      const budget = 29 * dichte * laenge + (T.length && nr0 < seiten.length - 1 ? 14 : 0); for (const [a, b] of teile) {
        if (b - a < 0.16) continue; let ende = a; while (b - ende > (b === L ? 0.25 : ende === 0 ? 0.16 : 0.42)) {
          nr++; const q = wuerfel(saat * 131 + nr, 734); let v = q(90) * sum, i = 0; while (i < 3 && v > g[i]) v -= g[i++]; const ecke = !rad && ende === 0 && q(91) < 0.4;
          if (ecke) i = 0; const frei = budget - 29 * dichte * max(0, L - ende - 0.8) - (m.triCount - vorher) - min(0.8, L - ende) * 5; if ((i === 2 && frei < 16) || (i !== 1 && !ecke && frei < STUECK[art4[i]].n[0] && q(95) < 0.6)) i = 1; const e = STUECK[art4[i]], hb = min(e.b(q), (b - a) / 2), u = ecke ? 0.05 : min(b - hb, ende + hb + (ende === a ? 0.02 + 0.1 * q(94) : (0.1 + 0.32 * q(94)) / max(1, dichte))), voll = frei >= e.n[0], [px, pz, ry] = ort(sd, u);
          m.at(px, 0, pz, ry, m => { m.scale(1, 1, ecke ? knapp : platz(sd)); e.make(m, q, hb, voll); }); weg.push({ s: anfang + u, t: ecke ? 'eckstein' : art4[i], b: hb, seite: sd }); ende = u + hb;
        }
      }
      anfang += L;
    });
  });
  return weg;
}
