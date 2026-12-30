// Unterholz und Kleinkram: Gestruepp, hohes Gras, Jungwuchs, Farn, Schilf, Seerosen, Findlinge, Vorkommen, Totholz.
import { lin } from './kit.js';
import { LV } from './laubtex.js';
import { lin3 } from './flora-bau.js';
import { RNG } from '../core/rng.js';
import { clamp as cl, lerp, smooth, TAU } from '../core/math.js';

const STONE = lin('#85807a'), LIME = lin('#a89f8c'), IRONST = lin('#625d5e'), RUST = lin('#6d4633'), LICHEN = lin('#8f9180'), EARTH = lin('#5a4a38'), DEAD = lin('#5b4d3e'), BARE = lin('#8b7f6c'), ROD = lin('#54463a');
const nrm = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---------- Gestruepp: EINE Masse mit zerrissenem Umriss ----------
// Umriss vom Fusspunkt aus: Buckel (Ellipsoide), daraus Buchten geschnitten. Haengt nur an der Form, nie an der Feinheit
function umriss(S, o) {
  const bu = o.buckel, no = Array.from({ length: o.buchten }, (_, i) => [(i + S.range(-0.3, 0.3)) * TAU / o.buchten, S.range(0.1, 1.15), S.range(0.28, 0.5), S.range(0.24, 0.44), S.range(0.3, 0.55)]), q = [S.range(0, 6), S.range(0, 6), S.range(0, 6)];
  return (az, el) => {
    const d = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]; let r = 0, m = 1;
    for (let j = -1; j < 2; j++) { let g = 0; for (const [x, z, w, h] of bu) { const e = [Math.cos(az + j * 0.2) * Math.cos(el) / w, d[1] / h, Math.sin(az + j * 0.2) * Math.cos(el) / w], a = e[0] * e[0] + e[1] * e[1] + e[2] * e[2], b = (e[0] * x + e[2] * z) / w, k = b * b - a * ((x * x + z * z) / (w * w) - 1); if (k > 0) g = Math.max(g, (b + Math.sqrt(k)) / a); } r += g / 3; } // ueber drei Richtungen gemittelt, sonst stehen schmale Buckel als Stacheln vor
    for (const [a, e, t, wa, we] of no) { const u = Math.atan2(Math.sin(az - a), Math.cos(az - a)) * Math.cos(el * 0.7) / wa, v = (el - e) / we; m *= 1 - t * Math.exp(-u * u - v * v); }
    return { d, m, r: r * m * (1 + 0.06 * Math.sin(az * 5 + q[0]) + 0.05 * Math.sin(az * 9 + el * 4 + q[1]) + 0.05 * Math.sin(el * 7 + q[2])) };
  };
}
// Trieb: feste Laubkarte vom Ansatz in Richtung d (Ranken der Ebene laengs), reisst den Umriss auf (Kugelkarten allein wirken wie Watte)
function trieb(p, b, d, len, wid, lay, k, n, ao, c = [1, 1, 1]) {
  let s = nrm([d[2] + 0.01, p.R.range(-0.5, 0.5), -d[0]]); const w = k + p.R.range(0.01, 0.98), e = [b[0] + d[0] * len, b[1] + d[1] * len, b[2] + d[2] * len], h = wid / 2;
  const i = [[b, -h, 0, 0.96, ao * 0.85, 0], [b, h, 1, 0.96, ao * 0.85, 0], [e, h, 1, 0.06, ao, 1], [e, -h, 0, 0.06, ao, 1]].map(([q, t, u, v, a, sw]) => p.v(q[0] + s[0] * t, q[1] + s[1] * t, q[2] + s[2] * t, n, u, v, 0, 0, lay, a, sw, w, c)); p.I.push(i[0], i[1], i[2], i[0], i[2], i[3]);
}
// o: h, w (Mass), buckel, buchten, lay, k, Karten n, Groesse s, Triebe t, Ruten rt, Bogen (Ruten haengen ueber), dark
function gestruepp(p, L, S, o) {
  const R = p.R, um = umriss(S, o), H = o.h, k = o.k ?? 6, [nu, ringe] = L ? [7, [-0.02, 0.62]] : [o.nu || 11, [-0.02, 0.36, 0.78, 1.18]], kern = L ? 0.80 : o.kern || 0.80, my = H * 0.22;
  // Normalen kippen nach oben: die Schattenseite bekommt Himmelslicht wie der Boden daneben und laeuft nicht schwarz zu
  const nor = q => { const a = nrm([q[0], q[1] - my + 0.42 * H, q[2]]); return nrm([a[0] * 0.75, a[1] + 0.55, a[2] * 0.75]); }, hell = (y, m) => lerp(o.dark, 1, cl(0.72 * y / H + 0.28 * smooth(0.45, 1, m), 0, 1)) * lerp(0.86, 1, smooth(0.5, 0.95, m));
  // Kern zuerst: schliesst die Masse bis in den Boden und verdeckt die Karten der Rueckseite. Er haelt sich an den kleinsten Umriss ringsum, sonst steht er in den Buchten frei
  const eng = (az, el) => { let r = 1e9; for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) for (const e of [-0.2, 0, 0.2]) r = Math.min(r, um(az + a * TAU / nu, cl(el + e, 0, 1.5)).r); return r; };
  const rows = ringe.map((el, j) => Array.from({ length: nu + 1 }, (_, i) => { const az = (i % nu + 0.5 * (j & 1)) * TAU / nu, u = um(az, Math.max(0, el)), r = eng(az, Math.max(0, el)) * (j ? kern : L ? 0.98 : 0.90), q = [u.d[0] * r, j ? u.d[1] * r : -0.06, u.d[2] * r], g = L ? 0.50 : 0.56; return p.v(q[0], q[1], q[2], nor(q), (i + 0.5 * (j & 1)) * (L ? 1.0 : 0.62), q[1] * 1.1, 0, 0, o.lay + 32, lerp(o.dark, 1, cl(q[1] / H, 0, 1)), 0, k + 0.5, mul(o.c, g)); }));
  const g1 = L ? 0.54 : 0.60, top = p.v(0, eng(0, 1.5) * kern, 0, [0, 1, 0], 0.5, H * 1.1, 0, 0, o.lay + 32, 0.8, 0, k + 0.5, mul(o.c, g1));
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < nu; i++) { const a = rows[j - 1][i], b = rows[j - 1][i + 1], c = rows[j][i], d = rows[j][i + 1]; if (j & 1) p.I.push(a, c, b, b, c, d); else p.I.push(a, d, b, a, c, d); }
  for (let i = 0, r = rows[rows.length - 1]; i < nu; i++) p.I.push(r[i], top, r[i + 1]);
  // Ruten: tragen im Winter das Bild und stehen im Sommer ueber
  for (let i = 0; i < (L ? 0 : o.rt); i++) {
    const az = (i + S.range(-0.3, 0.3)) * TAU / o.rt, c = Math.cos(az), s = Math.sin(az), u = um(az, o.bogen ? 0.75 : S.range(0.75, 1.25)), r = u.r * S.range(0.86, 1.04), w = um(az, 0.12).r * S.range(0.80, 1.0), b = [c * 0.12 * w, -0.05, s * 0.12 * w], v = [u.d[0] * r, u.d[1] * r, u.d[2] * r];
    p.tube(o.bogen ? [[...b, 0.018], [...v, 0.012], [c * w, S.range(0.05, 0.3), s * w, 0.005]] : [[...b, 0.030], [v[0] * 0.42, v[1] * 0.62, v[2] * 0.42, 0.019], [...v, 0.005]], 3, LV.BARK, o.rute || ROD, { ao: 0.75 });
    const e = o.bogen ? nrm([c, -0.35, s]) : nrm(v); trieb(p, o.bogen ? v : mul(v, 0.86), e, o.s * 1.15, o.s * 0.8, o.lay, k, nor(v), 0.95, o.c);
  }
  // Zweige fuer den Winter: ungleich gross, jeder vierte weit ueber den Umriss hinaus, sonst steht dort ein runder Ballen
  for (let i = 0; i < (L ? 5 : 11); i++) { const az = i * 2.4 + 0.3, raus = i % 4 === 1, u = um(az, raus ? 0.55 + (i % 3) * 0.3 : 0.25 + (i % 3) * 0.38), q = u.r * (raus ? 0.98 : 0.58), g = Math.min(H, 1.9 * o.s / 0.52) * (L ? 0.92 : 0.74) * (raus ? 0.62 : [1.2, 0.5, 0.85, 1.0, 0.65][i % 5]); p.card(u.d[0] * q, Math.max(0.36 * g, u.d[1] * q), u.d[2] * q, [u.d[0], 0.8, u.d[2]], g, LV.TWIG, k, { rot: 0, sw: 0.4, ao: 0.9, c: o.rute || ROD }); }
  // Laub: zuerst ein Kranz am Boden, dann Abstand nach bestem Kandidaten, nah in Buchten duenner
  const pts = [], n = o.n[L], nt = o.t[L], sz = o.s * (L ? 1.72 : 1), kranz = L ? 5 : 8;
  for (let i = 0; i < n + nt; i++) { let best = null, bd = -1; for (let t = 0; t < (i < kranz ? 1 : 14); t++) { const az = i < kranz ? (i + R.range(-0.2, 0.2)) * TAU / kranz : R.range(0, TAU), u = um(az, i < kranz ? 0.06 : Math.asin(R.range(0.03, 1))); if (!L && i >= kranz && u.m < 0.72 && R.next() < 0.4) continue; const q = [u.d[0] * u.r, u.d[1] * u.r, u.d[2] * u.r]; let m = 1e9; for (const e of pts) m = Math.min(m, (e[0][0] - q[0]) ** 2 + (e[0][1] - q[1]) ** 2 + (e[0][2] - q[2]) ** 2); if (m > bd) { bd = m; best = [q, u]; } } if (best) pts.push(best); }
  pts.forEach(([q, u], i) => {
    const N = nor(q), ao = hell(q[1], u.m), g = R.range(0.93, 1.07), c = mul(o.c, g);
    if (nt && i % Math.round((n + nt) / nt) === 1) { const d = nrm([N[0] + R.range(-0.6, 0.6), N[1] * 0.6 + R.range(0.15, 0.8) * (o.bogen ? 0.5 : 1), N[2] + R.range(-0.6, 0.6)]), b = mul(q, 0.80); b[1] = Math.max(0.03, b[1]); trieb(p, b, d, sz * R.range(0.95, 1.35) * (L ? 0.72 : o.lang || 1), sz * R.range(0.75, 1.05), o.lay, k, N, ao, c); }
    else { const s = sz * R.range(0.8, 1.2), h = mul(q, 0.93); p.card(h[0], Math.max(s * 0.30, h[1]), h[2], N, s, i % 2 ? LV.BEECH : o.lay, k, { ao, c }); }
  });
}
// c nimmt dem Laub die Buntheit (Sonne und Spaetsommer faerben kraeftig nach Gelb).
// 0 Schlehe (dicht, sparrig), 1 Hasel (Rutenfaecher, hoch), 2 Brombeere (flach, Bogenruten). q = Massstab
const SAUM = [
  q => ({ h: 2.1 * q, buckel: [[0, 0, 1.25 * q, 2.0 * q], [0.75 * q, 0.35 * q, 1.0 * q, 1.45 * q], [-0.8 * q, -0.2 * q, 0.95 * q, 1.7 * q]], buchten: 8, lay: LV.BIRCH, s: 0.56 * q, rt: 4, c: [0.85, 0.93, 1.20], rute: lin('#463c36'), dark: 0.78 }),
  q => ({ h: 2.6 * q, buckel: [[0, 0, 1.05 * q, 2.3 * q], [0.65 * q, -0.45 * q, 0.90 * q, 1.75 * q], [-0.55 * q, 0.5 * q, 0.85 * q, 1.5 * q]], buchten: 8, lay: LV.BIRCH, s: 0.62 * q, rt: 4, lang: 1.4, c: [0.92, 0.98, 1.20], rute: lin('#6a5b49'), dark: 0.78 }),
  q => ({ h: 1.2 * q, buckel: [[0, 0, 1.5 * q, 1.05 * q], [1.05 * q, 0.3 * q, 1.0 * q, 0.75 * q], [-0.95 * q, 0.45 * q, 1.05 * q, 0.9 * q], [0.1 * q, -0.9 * q, 0.95 * q, 0.65 * q]], buchten: 8, lay: LV.BIRCH, s: 0.50 * q, rt: 4, bogen: true, c: [0.84, 0.84, 1.08], rute: lin('#5a4038'), dark: 0.80 }),
];

// ---------- Stein ----------
// Koerper aus Ecken und Dreiecken: weiche Flaechen, aber harte Bruchkanten (Normalen nur ueber Nachbarn unter 38 Grad gemittelt). farb(q, n) liefert die Eckfarbe
function koerper(p, V, F, m, farb, o = {}) {
  const N = F.map(t => { const [a, b, c] = t.map(i => V[i]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; if (n[0] * (a[0] - m[0]) + n[1] * (a[1] - m[1]) + n[2] * (a[2] - m[2]) < 0) { t.reverse(); return mul(n, -1); } return n; }), U = N.map(nrm), an = V.map(() => []), K = new Map(), kn = o.knick ?? 0.79, uo = o.uv || 0;
  F.forEach((t, j) => t.forEach(i => an[i].push(j)));
  F.forEach((t, j) => { const u = U[j], ax = Math.abs(u[1]) > 0.72 ? 1 : Math.abs(u[0]) > Math.abs(u[2]) ? 0 : 2; for (const i of t) { const s = [0, 0, 0]; for (const g of an[i]) if (U[g][0] * u[0] + U[g][1] * u[1] + U[g][2] * u[2] > kn) for (let a = 0; a < 3; a++) s[a] += N[g][a]; const n = nrm(s), q = V[i], key = i + '/' + ax + '/' + n.map(a => Math.round(a * 50)).join(); let id = K.get(key); if (id === undefined) { id = p.v(q[0], q[1], q[2], n, (ax === 0 ? q[2] : q[0]) * 0.55 + uo, (ax === 1 ? q[2] * 0.7 : q[1]) * 0.55 + uo * 1.7, 0, 0, LV.ROCK, lerp(0.5, 1, cl((q[1] + 0.02) / 0.30, 0, 1)) * lerp(0.86, 1, cl(n[1] + 0.4, 0, 1)), 0, -1, farb(q, n)); K.set(key, id); } p.I.push(id); } });
}
const fuss = (c, y, h = 0.16) => lin3(EARTH, c, smooth(-0.03, h, y)); // Erde klebt am Fuss
// Findling: vom Eis gerundet, einige Seiten abgesprengt, zur Haelfte im Boden
function findling(p, S, x, z, r, nu, nv, o = {}) {
  const sx = o.sx || 1, sy = o.sy || 0.62, y0 = o.y || 0, ry = S.range(0, TAU), w = [0, 1, 2, 3].map(() => S.range(0, 6)), tone = S.range(0.9, 1.06), uv = S.range(0, 1), cut = Array.from({ length: 6 }, (_, i) => { const a = i * 1.7 + S.range(-0.5, 0.5), e = i < 4 ? S.range(-0.05, 0.4) : S.range(0.7, 1.3); return [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), S.range(0.78, 0.95)]; });
  const at = (th, ph) => { const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]; let k = 1 + 0.07 * Math.sin(ph * 2 + w[0] + d[1] * 2) + 0.05 * Math.sin(ph * 3 + w[1]) + 0.04 * Math.sin(ph * 5 + w[2] + th * 4); for (const c of cut) { const e = d[0] * c[0] + d[1] * c[1] + d[2] * c[2]; if (e > 0.05) k = Math.min(k, c[3] / e); } const a = d[0] * k * r * sx, b = d[2] * k * r; return [x + a * Math.cos(ry) + b * Math.sin(ry), y0 + d[1] * k * r * sy, z - a * Math.sin(ry) + b * Math.cos(ry)]; };
  const V = [at(0, 0)], F = []; for (let j = 1; j <= nv; j++) for (let i = 0; i < nu; i++) V.push(at(Math.PI * 0.60 * j / nv, (i + 0.5 * (j & 1)) * TAU / nu)); const id = (j, i) => 1 + (j - 1) * nu + i % nu;
  for (let i = 0; i < nu; i++) { F.push([0, id(1, i), id(1, i + 1)]); for (let j = 1; j < nv; j++) { const a = id(j, i), b = id(j, i + 1), c = id(j + 1, i), d = id(j + 1, i + 1); if (j & 1) F.push([a, b, d], [a, d, c]); else F.push([a, b, c], [b, d, c]); } }
  // A steep bank can expose the underside of a boulder. Leave tiny gravel unchanged.
  if (r >= 0.3) {
    const bottom = V.push([x, y0 - 1.55 * r, z]) - 1;
    for (let i = 0; i < nu; i++) {
      const v = V[id(nv, i)];
      v[0] = lerp(x, v[0], 0.73);
      v[2] = lerp(z, v[2], 0.73);
      v[1] -= r * (0.87 + 0.17 * Math.sin(i * 2.4 + w[0]));
      F.push([id(nv, i), id(nv, i + 1), bottom]);
    }
  }
  koerper(p, V, F, [x, y0 - 0.1 * r, z], (q, n) => { const fl = smooth(0.35, 0.8, Math.sin(q[0] * 5 + w[0]) * Math.sin(q[2] * 6 + w[1]) + 0.5 * n[1]); if (o.erz) return fuss(lin3(lin3(mul(o.erz, tone), LICHEN, fl * 0.25), RUST, 0.62 * smooth(0.2, 0.9, Math.sin(q[0] * 9 + w[2]) * Math.sin(q[2] * 7 + w[3]) - 0.5 * n[1] + 0.35)), Math.abs(q[1])); return fuss(lin3(mul(STONE, tone), LICHEN, fl * 0.6), Math.abs(q[1])); }, { uv, knick: 0.80 });
}
// Bruchplatte: Vieleck aus Ecken [x, z], oben verwittert gerundet. o.nei = Einfallen der Schicht, o.ader = duenne Rostader am Fuss (eigener Eckring, sonst verlaeuft der Rost ueber die ganze Stirn), o.rost = einzelne Rostfahne an der Stirn
function platte(p, S, E, y0, y1, fein, c, o = {}) {
  const n = E.length, mx = E.reduce((a, e) => a + e[0], 0) / n, mz = E.reduce((a, e) => a + e[1], 0) / n, nei = o.nei || [0, 0], h = y1 - y0, tone = S.range(0.86, 1.08), uv = S.range(0, 1), fl = S.range(0, 6), hang = E.map(() => S.range(0.94, 1.05)), ab = E.map(() => S.range(0.015, 0.075)), sat = E.map(() => S.next()), lift = E.map(() => S.range(-0.5, 0.5) * h * 0.14);
  const eck = (i, y, k, d) => { const X = E[i][0] - mx, Z = E[i][1] - mz, l = Math.hypot(X, Z), q = k - Math.min(0.5, d / l), x = mx + X * q, z = mz + Z * q; return [x, y + x * nei[0] + z * nei[1], z]; }, V = [], F = [], ring = [0, ...(o.ader ? [3] : []), ...(fein ? [1] : []), 2];
  for (const j of ring) for (let i = 0; i < n; i++) V.push(j === 0 ? eck(i, y0, hang[i], 0) : j === 3 ? eck(i, y0 + h * o.ader, lerp(hang[i], 1, 0.3), 0) : j === 1 ? eck(i, y1 + lift[i] - Math.min(h * 0.4, ab[i] * 1.1), 1, 0) : eck(i, y1 + lift[i], 1, fein ? ab[i] : ab[i] * 0.4));
  for (let j = 1; j < ring.length; j++) for (let i = 0; i < n; i++) { const a = (j - 1) * n + i, e = (j - 1) * n + (i + 1) % n; F.push([a, e, a + n], [e, e + n, a + n]); } const t = (ring.length - 1) * n; for (let i = 1; i < n - 1; i++) F.push([t, t + i, t + i + 1]);
  koerper(p, V, F, [mx, (y0 + y1) / 2 + mx * nei[0] + mz * nei[1], mz], (q, m) => {
    const u = cl((q[1] - q[0] * nei[0] - q[2] * nei[1] - y0) / h, 0, 1), i = E.reduce((b, e, k) => (Math.hypot(e[0] - q[0], e[1] - q[2]) < Math.hypot(E[b][0] - q[0], E[b][1] - q[2]) ? k : b), 0); let e = mul(c, tone * lerp(0.84, 1.0, cl(m[1], 0, 1)));
    e = o.rost ? lin3(e, RUST, m[1] > 0.6 ? 0 : o.ader && u < o.ader * 0.5 ? 0.85 : fein && u > 0.5 && sat[i] > 0.75 ? 0.35 : 0) : lin3(e, LICHEN, 0.45 * smooth(0.4, 0.9, m[1] * (0.5 + 0.5 * Math.sin(q[0] * 7 + q[2] * 5 + fl)))); return fuss(e, q[1], 0.10);
  }, { uv, knick: 0.66 });
}
const vieleck = (S, x, z, r, n, sx = 1) => { const a0 = S.range(0, TAU), y = S.range(0, TAU); return Array.from({ length: n }, (_, i) => { const a = a0 + (i + S.range(-0.3, 0.3)) * TAU / n, q = r * S.range(0.78, 1.12), u = Math.cos(a) * q * sx, v = Math.sin(a) * q; return [x + u * Math.cos(y) - v * Math.sin(y), z + u * Math.sin(y) + v * Math.cos(y)]; }); };
// Felsbank: Schichten mit senkrechten Klueften, fallen nach hinten in den Boden ein, vorn bricht die Kante ab, davor liegt der Schutt
function felsbank(p, L, S, c, o) {
  const sw = S.range(0.3, 1.2), N = [Math.cos(sw), Math.sin(sw)], U = [-N[1], N[0]], nei = [N[0] * o.fall, N[1] * o.fall], P = (u, v) => [U[0] * u + N[0] * v, U[1] * u + N[1] * v]; let y = -0.12, br = o.b, vorn = o.t * 0.5, tief = o.t, mu = 0;
  const lagen = L && o.lagen.length > 2 ? [o.lagen[0], o.lagen[1] + o.lagen[2]] : o.lagen; lagen.forEach((d, i) => {
    const h = d, k = L ? 1 + (i < 1) : o.teile[i], br2 = br * S.range(0.92, 1.05); let u = mu - br2 / 2; const S2 = new RNG(S.int(1, 1e6));
    for (let j = 0; j < k; j++) { const w = br2 / k * (k > 1 ? S2.range(0.76, 1.18) : 1), v1 = vorn + S2.range(-0.10, 0.08), v0 = vorn - tief * S2.range(0.78, 1.05), q = (a = 0.05) => S2.range(-a, a), e = 0.012, m = S2.range(0.3, 0.7), E = [P(u + w * S2.range(0.12, 0.3), v0 + q()), P(u + w - e + q(), v0 + tief * S2.range(0.08, 0.25)), P(u + w - e + q(), v1 + q()), P(u + w * m, v1 + S2.range(0.02, 0.10)), P(u + e + q(), v1 - S2.range(0.02, 0.12)), P(u + e + q(), v0 + tief * S2.range(0.15, 0.4))]; platte(p, S2, E, y, y + h * S2.range(0.86, 1.08), !L, S2.next() < (o.erz || 0) ? lin3(c, lin('#3f3634'), 0.6) : c, { nei, rost: o.rost, ader: o.rost && i ? (L ? 0.24 : 0.30) : 0 }); u += w; }
    y += h; br *= S.range(0.62, 0.82); mu += S.range(-0.5, 0.5) * (br2 - br) * 0.8; vorn -= S.range(0.02, 0.10); tief *= S.range(0.62, 0.80);
  });
  for (let i = 0; i < o.schutt; i++) { const S2 = new RNG(S.int(1, 1e6)), u = S2.range(-0.62, 0.62) * o.b, q = S2.range(0.08, 0.19) * (i ? 1 : 1.25), [x, z] = P(u, o.t * 0.5 + 0.10 + q + S2.range(0, 0.28)), e = [S2.range(-0.35, 0.35), S2.range(-0.35, 0.35)], v = -(x * e[0] + z * e[1]); if (!L) platte(p, S2, vieleck(S2, x, z, q, 5, S2.range(1, 1.5)), v - 0.09, v + q * S2.range(0.7, 1.1), false, o.rost && i === 1 ? lin3(c, RUST, 0.25) : c, { nei: e, rost: o.rost }); }
}
// Totholz: Stamm auf der Seite, Rinde haengt nur noch in Fetzen, ein Ende gesplittert
function liegend(p, S, pts, seg, L) {
  const w = S.range(0, 6), rows = pts.map((q, i) => { const z = i / (pts.length - 1), o = []; for (let k = 0; k <= seg; k++) { const a = k / seg * TAU, c = Math.cos(a), s = Math.sin(a), kahl = smooth(0.1, 0.5, s * 0.7 + 0.6 * Math.sin(z * 7 + w + (k % seg) * 1.3) - 0.1), r = q[3] * (1 - 0.09 * kahl); o.push(p.v(q[0], q[1] + s * r, q[2] + c * r, [0, s, c], k / seg * 2, q[0] * 0.6, 0, 0, LV.BARK, cl(0.62 + (q[1] + s * r) * 1.2, 0.5, 1), 0, -1, lin3(DEAD, BARE, kahl))); } return o; });
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < seg; k++) { const a = rows[i - 1][k], b = rows[i - 1][k + 1], c = rows[i][k + 1], d = rows[i][k]; p.I.push(a, d, b, b, d, c); }
  const bruch = (q, dir, lang, col) => { const m = p.v(q[0] - dir * lang * 0.4, q[1], q[2], [dir, 0.3, 0], 0.5, 0.5, 0, 0, LV.BARK, 0.6, 0, -1, mul(col, 0.6)), r = [], e = []; for (let k = 0; k < seg; k++) { const a = k / seg * TAU, y = Math.sin(a) * q[3], z = Math.cos(a) * q[3], n = [dir * 0.4, Math.sin(a), Math.cos(a)]; r.push(p.v(q[0], q[1] + y, q[2] + z, n, k / seg * 2, 0, 0, 0, LV.BARK, 0.8, 0, -1, col)); e.push(p.v(q[0] + dir * lang * (k % 2 ? S.range(0.05, 0.25) : S.range(0.5, 1.1)), q[1] + y * 0.86, q[2] + z * 0.86, n, k / seg * 2, 0.3, 0, 0, LV.BARK, 1, 0, -1, mul(col, 1.1))); } for (let k = 0; k < seg; k++) { const j = (k + 1) % seg; p.I.push(r[k], e[k], r[j], r[j], e[k], e[j], m, e[j], e[k]); } };
  bruch(pts[0], -1, 0.08, lin('#8a7556')); bruch(pts[pts.length - 1], 1, L ? 0.2 : 0.34, lin('#7d6a50'));
}

export const SMALL = {
  stump(p, L, f) { p.tube([[0, -0.65, 0, 0.24], [0, -0.06, 0, 0.26], [0, 0.07, 0, 0.205], [0, 0.26 + f * 0.05, 0.02, 0.185]], L ? 5 : 9, LV.BARK, lin('#5f5040'), { ru: 2, cap: lin('#94805f'), ao: q => cl(0.6 + q[1] * 1.5, 0.6, 1), flute: 0.14 }); if (!L) p.spray(0.16, 0.0, 0.1, 0.8, 0.6, 0.34, 0.2, 0.7, 0.6, 0, LV.HERB, 11, { seg: 1 }); },
  // Waldrand: 3 Formen, 1,2 bis 2,6 hoch, breiter als hoch
  saum(p, L, f) { gestruepp(p, L, new RNG(7100 + f), { ...SAUM[f % 3](f === 1 ? 0.92 : 1), n: [92, 40], t: [40, 0] }); },
  bush(p, L, f) { gestruepp(p, L, new RNG(7200 + f), { ...SAUM[f % 3](f === 2 ? 0.7 : 0.56), nu: 8, kern: 0.76, n: [72, 25], t: [28, 0], rt: 2, k: f === 2 ? 12 : 6 }); },
  // trockenes Hochgras (0) und Stauden mit Samenstaenden (1)
  hochgras(p, L, f) {
    const S = new RNG(7300 + f), n = L ? 3 : f ? 9 : 10, st = [0.92, 1.20, 1.10]; for (let i = 0; i < n; i++) { const a = i * 2.4, d = i ? 0.09 + 0.042 * i : 0, hoch = (f ? 0.95 : 0.80) * S.range(0.68, 1.08) * (L ? 1.05 : 1), k = i % 3 === 1 ? 9 : f && i % 3 === 0 ? 11 : 8; p.blade(Math.cos(a) * d, Math.sin(a) * d, S.range(0, Math.PI), S.range(0.50, 0.72) * (L ? 1.4 : 1), hoch, LV.HERB, k, { lean: S.range(-0.22, 0.22), y: -0.05, c: k === 9 ? st : k === 8 ? [1.22, 1.20, 1.10] : undefined }); }
  },
  // 0 Laubschoessling, 1 junge Fichte
  jungwuchs(p, L, f) {
    const S = new RNG(7400 + f), R = p.R, rinde = lin('#6a6256'), mattg = [0.92, 1.0, 1.20];
    if (!f) {
      // drei gespreizte Stämmchen, EINE schmale Laubspindel darum. Umriss: Beulen zu den Wipfeln, Buchten dazwischen
      const w = [[0, 3.05, 0.34], [2.2, 2.45, 0.62], [4.1, 1.95, 0.72]].map(([a, H, nei]) => [a + S.range(-0.3, 0.3), H, nei]), q = [S.range(0, 6), S.range(0, 6)], no = Array.from({ length: 6 }, (_, i) => [i * 2.4 + S.range(-0.4, 0.4), 0.12 + 0.15 * i, S.range(0.25, 0.5)]);
      const st = ([a, H, nei], t) => [Math.cos(a) * nei * t * (0.5 + 0.5 * t) + 0.04 * Math.sin(t * 6 + a), t * H, Math.sin(a) * nei * t * (0.5 + 0.5 * t) + 0.04 * Math.cos(t * 5 + a)], win = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
      const hu = (az, t) => { let r = 0.52 * Math.pow(Math.sin(Math.PI * (0.10 + 0.88 * t)), 0.75) * (1 - 0.25 * t), m = 1; for (const [a, H, nei] of w) r += nei * 0.5 * Math.exp(-((win(az, a) / 0.75) ** 2) - (((0.62 + t * 2.45) - H * 0.80) / 0.55) ** 2); for (const [a, e, d] of no) m *= 1 - d * Math.exp(-((win(az, a) / 0.55) ** 2) - ((t - e) / 0.13) ** 2); r *= m * (1 + 0.10 * Math.sin(az * 3 + t * 9 + q[0])); return [Math.cos(az) * r, 0.62 + t * 2.45, Math.sin(az) * r, m]; };
      for (const s of L ? w.slice(0, 2) : w) p.tube(L ? [[0, -0.1, 0, 0.040], [...st(s, 0.8), 0.012]] : [[Math.cos(s[0]) * 0.05, -0.1, Math.sin(s[0]) * 0.05, 0.042], ...(s === w[0] ? [[...st(s, 0.5), 0.026]] : []), [...st(s, 1), 0.006]], 3, LV.BARK, rinde, { ao: 0.8 });
      const nr = L ? 2 : 3, K = [], hell = (y, m) => lerp(0.78, 1, cl((y - 0.6) / 2.4, 0, 1)) * lerp(0.88, 1, m), kc = mul(mattg, 0.46), kv = (x, y, z, n, u) => p.v(x, y, z, n, u, y * 1.1, 0, 0, LV.BIRCH + 32, lerp(0.78, 1, cl((y - 0.6) / 2.4, 0, 1)), 0, 6.5, kc), un = kv(0, 0.66, 0, [0, -0.2, 0.1], 0.5), ob = kv(0, L ? 2.3 : 2.6, 0, [0, 1, 0], 0.5);
      for (let j = 0; j < nr; j++) K.push(Array.from({ length: 6 }, (_, i) => { const az = (i % 5 + 0.5 * (j & 1)) * TAU / 5, T = L ? 0.22 + 0.42 * j : 0.16 + 0.28 * j, h = hu(az, T), q = Math.min(...[-0.6, -0.3, 0, 0.3, 0.6].flatMap(a => [-0.1, 0, 0.1].map(e => { const g = hu(az + a, T + e); return Math.hypot(g[0], g[2]); }))) * 0.72; return kv(Math.cos(az) * q, h[1], Math.sin(az) * q, [Math.cos(az) * 0.6, 1, Math.sin(az) * 0.6], i * 0.6); }));
      for (let i = 0; i < 5; i++) { p.I.push(un, K[0][i], K[0][i + 1], ob, K[nr - 1][i + 1], K[nr - 1][i]); for (let j = 1; j < nr; j++) { const a = K[j - 1][i], b = K[j - 1][i + 1], c = K[j][i], d = K[j][i + 1]; if (j & 1) p.I.push(a, c, b, b, c, d); else p.I.push(a, d, b, a, c, d); } }
      const n = L ? 17 : 75, pts = []; for (let i = 0; i < n; i++) { let best = null, bd = -1; for (let v = 0; v < 12; v++) { const h = hu(R.range(0, TAU), R.range(0, 1)); let m = 1e9; for (const e of pts) m = Math.min(m, (e[0] - h[0]) ** 2 + (e[1] - h[1]) ** 2 + (e[2] - h[2]) ** 2); if (m > bd) { bd = m; best = h; } } pts.push(best); }
      pts.forEach(([x, y, z, m], i) => { const l = Math.hypot(x, z) || 1, N = nrm([x / l * 0.6, 1.0, z / l * 0.6]), ao = hell(y, m), g = (L ? 0.74 : 0.36) * R.range(0.8, 1.2); if (!L && i % 5 === 0) trieb(p, [x * 0.7, y - 0.08, z * 0.7], nrm([x / l + R.range(-0.4, 0.4), R.range(0.5, 1.3), z / l + R.range(-0.4, 0.4)]), g * (L ? 1 : 1.5), g, LV.BIRCH, 6, N, ao, mattg); else p.card(x * 0.94, y, z * 0.94, N, g, i % 2 ? LV.BEECH : LV.BIRCH, 6, { ao, c: mattg }); });
      for (let i = 0; i < (L ? 2 : 7); i++) { const s = w[i % 3], o = st(s, L ? 0.62 : 0.45 + 0.09 * i); p.card(o[0] * 1.3, o[1], o[2] * 1.3, [Math.cos(s[0] + i) * 0.6, 1.2, Math.sin(s[0] + i) * 0.6], L ? 1.5 : [1.1, 0.7, 0.9, 0.6, 1.0, 0.55, 0.7][i], LV.TWIG, 6, { rot: 0, sw: 0.4, c: rinde }); } return;
    }
    // Fichte: haengende, ungleich lange Wedel. Der schmale Kern mit gezacktem Saum bleibt dunkel und dahinter; fern geben drei stehende Wedel den Umriss
    const H = 2.6, kern = (y0, y1, r) => { const T = p.v(0, y0, 0, [0, 1, 0], 0.12, 0, 0, 0, LV.SPRUCE + 32, 0.6, 0, 0.5, [0.5, 0.5, 0.5]), B = Array.from({ length: 7 }, (_, i) => { const a = (i + S.range(-0.25, 0.25)) * TAU / 7, q = r * S.range(0.8, 1.15), e = [Math.cos(a), Math.sin(a)]; return p.v(e[0] * q, y1 + S.range(-0.10, 0.10), e[1] * q, [e[0] * 0.6, 1, e[1] * 0.6], 0.62, i * 0.5, 0, 0, LV.SPRUCE + 32, 0.6, 0, 0.5, [0.55, 0.55, 0.55]); }); for (let i = 0; i < 7; i++) p.I.push(T, B[(i + 1) % 7], B[i]); };
    p.tube(L ? [[0, -0.1, 0, 0.05], [0, H * 0.97, 0, 0.008]] : [[0, -0.1, 0, 0.06], [0.03, H * 0.5, 0.02, 0.035], [0, H * 0.97, 0, 0.008]], 3, LV.BARK, lin('#4a4238'), { ao: 0.7 }); kern(H * 0.84, 0.22, L ? 0.26 : 0.30);
    if (L) for (let i = 0; i < 3; i++) { const a = i * TAU / 6 + 0.3, x = Math.cos(a) * 0.82, z = Math.sin(a) * 0.82, w = R.range(0.05, 0.9), e = [[-1, 0.02, 0, 0, 0.7], [1, 0.02, 0, 1, 0.7], [1, H, 1, 1, 1], [-1, H, 1, 0, 1]].map(([s, y, u, v, ao]) => p.v(x * s, y, z * s, [x * s, 1.1, z * s], u, v, 0, 0, LV.SPRUCE, ao, 0.3, w, [1, 1, 1])); p.I.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
    const Q = L ? [[0.36, 5], [0.95, 5], [1.55, 5], [2.05, 4]] : [[0.24, 6], [0.48, 6], [0.75, 6], [1.02, 6], [1.28, 6], [1.53, 5], [1.76, 5], [1.98, 4], [2.17, 4]];
    for (const [y, m] of Q) { const t = y / H, a0 = S.range(0, TAU); for (let i = 0; i < m; i++) { const a = a0 + (i + S.range(-0.3, 0.3)) * TAU / m, l = (L ? 1.12 : 1.04) * Math.pow(1 - t, 0.85) * S.range(0.75, 1.25) + 0.12, dr = lerp(0.72, 0.42, t) * S.range(0.85, 1.15); p.spray(0, y + S.range(-0.06, 0.06), 0, Math.cos(a), Math.sin(a), l, l * (L ? 0.95 : 0.62), L ? 0.18 : 0.36, L ? dr * 0.8 : dr, S.range(-0.5, 0.5), LV.SPRUCE, 0, { seg: L ? 1 : 2, up: 0.82, ao0: 0.80, ao1: lerp(0.92, 1, t), c: [1.12, 1.12, 1.12] }); } }
    for (let i = 0; i < 2; i++) p.blade(0, 0, i * 1.57, 0.14, 0.42, LV.SPRUCE, 0, { y: H * 0.84 });
  },
  // Farn: aufrechte Mitte, aussen liegende, teils braune Wedel
  fern(p, L) { const S = new RNG(7500), n = L ? 5 : 9; for (let i = 0; i < n; i++) { const aussen = L ? i % 2 : i % 2 || i > 6, a = i * 2.4 + S.range(-0.3, 0.3), l = S.range(0.50, 0.68) * (aussen ? 1.1 : 0.85); p.spray(Math.cos(a) * 0.04, 0.0, Math.sin(a) * 0.04, Math.cos(a), Math.sin(a), l, l * 0.52, aussen ? 0.55 : 1.25, aussen ? 0.52 : 0.85, S.range(-0.25, 0.25), LV.FERN, i === 4 || i === 7 ? 9 : 7, { seg: L ? 1 : aussen ? 2 : 3, c: i === 4 || i === 7 ? [0.66, 0.86, 0.80] : undefined, fold: L ? 0 : 0.30, ao0: 0.42, ao1: aussen ? 0.85 : 1, up: 0.75 }); } },
  boulder(p, L, f) { const S = new RNG(7600 + f); findling(p, S, 0, 0, [0.78, 0.70, 0.62][f], L ? 7 : 12, L ? 3 : 6, { sx: [1.3, 1.15, 1.35][f], sy: [0.66, 0.78, 0.6][f], y: 0.02 }); if (f) findling(p, S, 0.78, 0.38, 0.30, L ? 5 : 8, L ? 2 : 3, { sy: 0.6 }); if (f === 2) findling(p, S, -0.62, 0.52, 0.40, L ? 5 : 8, L ? 2 : 4, { sx: 1.3, sy: 0.5 }); },
  // Kalk: 0 Bank, 1 hoehere Kante, 2 flache Rippe mit viel Schutt
  block(p, L, f) { felsbank(p, L, new RNG(7700 + f), LIME, [{ b: 1.35, t: 0.95, fall: 0.15, lagen: [0.30, 0.22], teile: [3, 2], schutt: 5 }, { b: 1.15, t: 0.95, fall: 0.12, lagen: [0.30, 0.20, 0.19], teile: [3, 2, 1], schutt: 3 }, { b: 1.6, t: 0.8, fall: 0.20, lagen: [0.32, 0.16], teile: [3, 2], schutt: 5 }][f]); },
  // Eisenstein: kantige graue Brocken, halb versunken, dazu eine niedrige Bank und etwas Schutt. Rost laeuft nur in Fahnen an den Seiten herab, einzelne Stuecke sind fast schwarz
  ore(p, L, f) {
    const S = new RNG(7800 + f), dunkel = lin('#454146'), n = L ? [6, 3] : [8, 4], e = (x, z, r, o) => findling(p, S, x, z, r, n[0], n[1], { erz: IRONST, sy: 0.62, ...o });
    e(0, 0, 0.56, { sx: 1.25, sy: 0.58 }); e(-0.74, 0.34, 0.36, { sy: 0.7 }); e(0.70, -0.36, 0.33, { erz: dunkel, sx: 1.2 }); if (!L) { e(0.52, 0.56, 0.21, {}); e(-0.36, -0.66, 0.19, { erz: dunkel }); e(-1.05, -0.24, 0.14, {}); }
    if (f % 2) felsbank(p, L, S, IRONST, { b: 1.1, t: 0.8, fall: 0.2, lagen: [0.20, 0.11], teile: [2, 1], schutt: 3, rost: 1, erz: 0.2 });
  },
  reed(p, L, f) {
    // Dieselben zwei hohen Fächer stehen auch in der Ferne. Aus der Nähe
    // kommen zwei kürzere, schräg dazu stehende Büschel am Fuß hinzu.
    const R = p.R, moor = f === 2, h = moor ? 0.62 : f ? 1.05 : 1.15;
    for (let i = 0; i < (L ? 2 : 4); i++) {
      const quer = i >= 2, winkel = (i % 2) * Math.PI / 2 + (quer ? Math.PI / 4 : 0);
      p.blade(R.range(-0.18, 0.18), R.range(-0.18, 0.18), winkel + R.range(-0.2, 0.2),
        R.range(0.62, 0.86), h * R.range(0.85, 1.1) * (quer ? 0.76 : 1), LV.REED, moor ? 9 : 8,
        { lean: R.range(-0.16, 0.16), y: -0.08, c: moor ? [0.70, 0.92, 0.90] : undefined });
    }
  },
  lily(p, L, f) { const R = p.R, n = [4, 6][f % 2]; for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.12 + 0.13 * i, x = Math.cos(a) * d, z = Math.sin(a) * d, r = R.range(0.11, 0.17), w = 10 + R.range(0.1, 0.9), g = R.range(0.85, 1.15), c = p.v(x, 0.012 + i * 0.002, z, [0, 1, 0], 0.5, 0.5, 0, 0, LV.WOOD, 1, 0, w, [g, g, g]), m = 9, s = R.range(0, TAU); let q = -1; for (let j = 0; j <= m; j++) { const b = s + 0.25 + (TAU - 0.5) * j / m, e = p.v(x + Math.cos(b) * r, 0.014 + i * 0.002, z + Math.sin(b) * r, [Math.cos(b) * 0.2, 1, Math.sin(b) * 0.2], 0.5, 0.92, 0, 0, LV.WOOD, 1, 0, w, [g, g, g]); if (q >= 0) p.I.push(c, e, q); q = e; } if (i % 3 === 1 && !L) for (let j = 0; j < 6; j++) { const b = j * TAU / 6, wh = lin('#f6efe9'), y = 0.03; const t0 = p.v(x, y, z, [0, 1, 0], 0.5, 0.5, 0, 0, LV.BIRCHBARK, 1, 0, -1, lin('#f0c94a')), t1 = p.v(x + Math.cos(b - 0.4) * 0.05, y + 0.03, z + Math.sin(b - 0.4) * 0.05, [0, 1, 0], 0.5, 0.5, 0, 0, LV.ROCK, 1, 0, -1, wh), t2 = p.v(x + Math.cos(b) * 0.10, y + 0.06, z + Math.sin(b) * 0.10, [0, 1, 0], 0.5, 0.5, 0, 0, LV.ROCK, 1, 0, -1, wh), t3 = p.v(x + Math.cos(b + 0.4) * 0.05, y + 0.03, z + Math.sin(b + 0.4) * 0.05, [0, 1, 0], 0.5, 0.5, 0, 0, LV.ROCK, 1, 0, -1, wh); p.I.push(t0, t2, t1, t0, t3, t2); } } },
  log(p, L, f) { const S = new RNG(7900 + f), l = [2.4, 1.8][f % 2], e = l / 2; liegend(p, S, L ? [[-e, 0.13, 0, 0.19], [e, 0.08, -0.03, 0.13]] : [[-e, 0.13, 0, 0.20], [-e * 0.35, 0.12, 0.05, 0.18], [e * 0.3, 0.09, 0.04, 0.16], [e, 0.07, -0.05, 0.13]], L ? 5 : 8, L); if (!L) { p.tube([[-e * 0.24, 0.2, 0.05, 0.065], [-e * 0.13, 0.36, 0.17, 0.045], [-e * 0.02, 0.52, 0.24, 0.014]], 4, LV.BARK, DEAD, { top: BARE }); p.tube([[e * 0.4, 0.14, 0, 0.05], [e * 0.66, 0.44, -0.16, 0.012]], 4, LV.BARK, DEAD, { top: BARE }); for (let i = 0; i < 5; i++) p.blade(S.range(-e, e), i % 2 ? 0.2 : -0.2, S.range(-0.5, 0.5), 0.4, S.range(0.18, 0.32), LV.HERB, 11, { y: -0.03 }); } },
  herb(p, L) { const R = p.R, n = L ? 2 : 3; for (let i = 0; i < n; i++) p.blade(R.range(-0.06, 0.06), R.range(-0.06, 0.06), i * 3.14 / n + R.range(-0.2, 0.2), R.range(0.40, 0.55), R.range(0.28, 0.40), LV.HERB, 11, { lean: R.range(-0.1, 0.1), y: -0.03 }); },
  pebble(p, L) { const S = new RNG(7950); for (let i = 0; i < 4; i++) { const a = i * 2.1, d = i * 0.15; findling(p, S, Math.cos(a) * d, Math.sin(a) * d, S.range(0.07, 0.16), 6, 2, { sy: 0.55, sx: 1.25 }); } },
};
