// Die Marienburg von 1410 in Backstein. Bauten der Kampagne (js/data/preussen/bauten.js), dazu der Palast als Hauptburg der Bauweise 'orden' (w.pl[n].bauweise).
// Massstab 3 m je Kachel, Drehung immer 0: Sueden +z, Osten +x, der Fluss liegt bei -x. Fakten: docs/research/preussen/01-burg-und-stadt.md
// Aufbau: 1. Farben und Grundformen  2. Mauer, Blenden, Fenster  3. Dach, Giebel, Tuerme  4. Hochschloss  5. Palast  6. Mittelschloss  7. Danzker  8. Bruecke, Stadt, Vorburg  9. Wagen, Vorraete, Notlager, Vieh  10. MODELS
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { lagerfeuer } from './burg.js';
import { FEUER_ORDEN } from '../../data/spots/burg.js';
import { LAY_SCALE } from '../textures.js';
import { vnoise } from '../../core/noise.js';
import { Vector3 } from '../../../lib/three.webgpu.js';

// ---------- 1. Farben und Grundformen ----------
const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, round, hypot, asin } = Math;
const dim = (c, f) => c.map(v => v * f), Z0 = P.brick;
const ZIEGEL = { c: Z0, lay: LAY.BRICK }, RAUTE = { c: Z0, lay: LAY.BRICK }, ALT = { c: P.brickDark, lay: LAY.BRICK }, BLASS = { c: P.brickPale, lay: LAY.BRICK }, FELD = { c: P.base, lay: LAY.RUBBLE }, PUTZ = { c: lin('#bfb49b'), lay: LAY.PLASTER }, GRANIT = { c: lin('#8d8a84'), lay: LAY.PLAIN }, WERK = { c: lin('#a79d88'), lay: LAY.PLAIN };
const PFANNE = { c: P.tile, lay: LAY.TILE }, PFANNE2 = { c: P.tileOld, lay: LAY.TILE }, HOLZ = { c: P.woodGrey, lay: LAY.PLANKS }, BALKEN = { c: P.oak, lay: LAY.TIMBER }, EISEN = { c: P.iron, lay: LAY.METAL }, GOLD = { c: P.gold, lay: LAY.METAL }, PFLASTER = { c: lin('#7f7667'), lay: LAY.COBBLE }, KOHLE = { c: lin('#2a2522'), lay: LAY.TIMBER };
const q4 = (m, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, o) => m.quad(V(ax, ay, az), V(bx, by, bz), V(cx, cy, cz), V(dx, dy, dz), o);
const kiste = (m, x0, x1, y0, y1, z0, z1, o, skip = 'b') => m.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, { ...o, skip: skip || '.' });
const stab = (m, ax, ay, az, bx, by, bz, t = 0.06, o = BALKEN) => m.beam(ax, ay, az, bx, by, bz, t, { open: true, ...o });
// ebenes konvexes Vieleck nach +z, Textur in Weltmass: Ziegelschichten laufen ueber alle Teile einer Front durch
function fl(m, pts, z, o) { const s = 1 / LAY_SCALE[o.lay || 0], uv = p => [p[0] * s, p[1] * s]; for (let i = 1; i + 1 < pts.length; i++) m.tri(V(pts[0][0], pts[0][1], z), V(pts[i][0], pts[i][1], z), V(pts[i + 1][0], pts[i + 1][1], z), uv(pts[0]), uv(pts[i]), uv(pts[i + 1]), o); }
const LAGE = LAY_SCALE[LAY.BRICK] / 24, lagen = h => max(1, round(h / LAGE)) * LAGE; // eine Ziegellage
// Mauerflaeche nach +z, unterteilt, damit die Verwitterung (altern) greifen kann. Am Fuss feiner, sonst waere der Schmutzrand eine gerade Linie
function mauer(m, x0, x1, y0, y1, z, o = ZIEGEL) {
  const R = [y0]; if (y0 < 0.8 && y1 > 1.2) R.push(max(y0 + 0.3, 0.85), ...(y1 > 2.2 ? [1.55] : [])); const u = R[R.length - 1], ny = max(1, round((y1 - u) / 1.7)); for (let j = 1; j <= ny; j++) R.push(u + (y1 - u) * j / ny);
  for (let j = 0; j + 1 < R.length; j++) { const c = R[j], d = R[j + 1], nx = max(1, round((x1 - x0) / (c < 1.2 ? 1.1 : 2.4))); for (let i = 0; i < nx; i++) { const a = x0 + (x1 - x0) * i / nx, e = x0 + (x1 - x0) * (i + 1) / nx; fl(m, [[a, c], [e, c], [e, d], [a, d]], z, o); } }
}
// Seite eines Baukoerpers mit eigenem Rahmen: +z zeigt nach aussen. S, O, N, W
const S = 0, O = PI / 2, N = PI, W = -PI / 2, seite = (m, x, z, ry, fn) => m.at(x, 0, z, ry, fn);
// alle vier Seiten eines Rechtecks x0..x1, z0..z1: fn(m, halbe Laenge, Himmelsrichtung)
const rundum = (m, x0, x1, z0, z1, fn, list = [S, O, N, W]) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2; for (const r of list) seite(m, r === O ? x1 : r === W ? x0 : cx, r === S ? z1 : r === N ? z0 : cz, r, m => fn(m, r === S || r === N ? hx : hz, r)); };
// Spitzbogen: Punkte von rechts unten ueber die Spitze nach links unten, r halbe Breite, h Stich
function bogen(r, h, n = 3) { const R = (r * r + h * h) / (2 * r), a = asin(min(1, h / R)), L = []; for (let i = 0; i <= n; i++) { const t = a * i / n; L.push([r - R + R * cos(t), R * sin(t)]); } return [...L, ...L.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; }
// Alterung am fertigen Modell: unten Schlamm und Moos mit ausgefranster Kante, oben ausgeblichen, dazwischen ein Brand neben dem anderen, Russ unter den Schloten
const MISCH = (a, i, c, t) => { for (let q = 0; q < 3; q++) a[i + q] += (c[q] - a[i + q]) * t; };
function altern(m, k0 = 1) {
  const n = m.pos.length / 3, C = m.col, rauch = m.anchors.smoke || []; for (let i = 0; i < n; i++) {
    const lay = m.aux[i * 4]; if (lay === LAY.GLOW || lay === LAY.METAL || lay === LAY.CLOTH || lay === LAY.EMBER) continue; const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], nz = m.nor[i * 3 + 2], j = i * 3, f = 0.84 + 0.32 * vnoise(x * 0.42 + y * 0.23 + 60, z * 0.42 - y * 0.19 + 60, 23), g = vnoise(x * 0.3 + 11, z * 0.3 + y * 0.2 + 11, 29), k = f * k0;
    if (lay === LAY.TILE) { // Dachziegel: von gebranntem Rot bis altes Braun, an der Nordseite bemoost. Blau herausnehmen, sonst kippt das gedaempfte Rot ins Rosa. alt: Flicken aus verschiedenen Braenden und Russ
      const r = vnoise(x * 0.55 + 31, z * 0.55 + y * 0.3 + 31, 37), alt = k * (0.70 + 0.30 * vnoise(x * 0.9 + 31, z * 0.9 + y * 0.7 + 31, 31)) * (1 - 0.4 * max(0, min(1, (vnoise(x * 0.22 + 90, z * 0.22 + 90, 41) - 0.54) * 3))); C[j] *= alt * (1.06 - 0.14 * r); C[j + 1] *= alt * (0.90 + 0.08 * r); C[j + 2] *= alt * 0.77; MISCH(C, j, P.moss, max(0, vnoise(x * 1.7 + 13, z * 1.7 + y * 1.3 + 13, 47) - 0.55) * (nz < -0.2 ? 0.24 : 0.12)); continue; }
    if (lay === LAY.BRICK) { const r = vnoise(x * 0.5 + y * 0.4 + 71, z * 0.5 - y * 0.35 + 71, 41); MISCH(C, j, r > 0.5 ? P.brickPale : P.brickDark, min(0.7, abs(r - 0.5) * 2.2)); }
    const h = 0.75 + 1.7 * vnoise(x * 0.8 + 5, z * 0.8 + 5, 43), nass = max(0, 1 - max(0, y) / h), hell = min(0.12, max(0, y - 4) * 0.016); for (let q = 0; q < 3; q++) C[j + q] *= k * (1 - 0.18 * nass + hell);
    if (lay === LAY.BRICK || lay === LAY.PLASTER || lay === LAY.RUBBLE || lay === LAY.PLAIN) { MISCH(C, j, P.mud, 0.62 * nass * (0.6 + 0.4 * g)); if (y < 2.4) MISCH(C, j, P.moss, max(0, g - 0.45) * (1 - y / 2.4) * (nz < -0.3 ? 1.3 : 0.5)); }
    if (y > 5) for (const a of rauch) { const d = hypot(x - a.x, z - a.z), t = a.y - y; if (d < 0.5 && t > -0.2 && t < 1) MISCH(C, j, P.soot, 0.55 * (1 - max(0, t))); }
  }
}

// ---------- 2. Mauer, Blenden, Fenster ----------
// Feldsteinsockel mit Anlauf, reicht unter den Boden
function sockel(m, h, hs = 0.7, a = 0.16, x0 = -h, x1 = h) { const n = max(1, round((x1 - x0) / 1.4)), fuss = x => (abs(x) > h - 0.01 ? x + Math.sign(x) * a : x); for (let i = 0; i < n; i++) { const p = x0 + (x1 - x0) * i / n, q = x0 + (x1 - x0) * (i + 1) / n; q4(m, fuss(p), -0.35, a, fuss(q), -0.35, a, q, hs, 0.02, p, hs, 0.02, FELD); } }
const band = (m, x0, x1, y0, y1, z, t, o = PUTZ) => kiste(m, x0, x1, y0, y1, z, z + t, o, 'nb');
// Wandschale mit n Spitzbogennischen. Vorderkante z, Tiefe t, Rueckwand wird mitgebaut. o: yb Sohlbank, kopf Mauer ueber der Spitze, hb Stich, p Pfeileranteil, st, grund (Rueckwand), offen (Arkade), f(m, x, y, r, hb, i) Fuellung
function blenden(m, x0, x1, y0, y1, n, z, o = {}) {
  const w = (x1 - x0) / n, r = w * (1 - (o.p ?? 0.32)) / 2, hb = o.hb ?? r * 1.55, yb = o.yb ?? y0, yk = y1 - (o.kopf ?? 0.22) - hb, t = o.t ?? 0.15, st = o.st || ZIEGEL, B = bogen(r, hb, o.n || 3), tief = { ...ALT, ao: 0.7 };
  if (yb > y0 + 0.01) mauer(m, x0, x1, y0, yb, z, st); if (!o.offen) mauer(m, x0, x1, yb, y1, z - t, { ...(o.grund || st), ao: 0.82 });
  for (let i = 0; i <= n; i++) { const a = i ? x0 + i * w - w / 2 + r : x0, b = i < n ? x0 + i * w + w / 2 - r : x1; mauer(m, a, b, yb, y1, z, st); if (i) q4(m, a, yb, z - t, a, yb, z, a, yk, z, a, yk, z - t, tief); if (i < n) q4(m, b, yb, z, b, yb, z - t, b, yk, z - t, b, yk, z, tief); }
  for (let i = 0; i < n; i++) { const x = x0 + (i + 0.5) * w; for (let j = 0; j + 1 < B.length; j++) { const [ax, ay] = B[j], [bx, by] = B[j + 1]; fl(m, [[x + bx, yk + by], [x + ax, yk + ay], [x + ax, y1], [x + bx, y1]], z, st); q4(m, x + ax, yk + ay, z - t, x + ax, yk + ay, z, x + bx, yk + by, z, x + bx, yk + by, z - t, { ...tief, ao: 0.5 }); }
    if (!o.offen) q4(m, x - r, yb, z, x + r, yb, z, x + r, yb + 0.05, z - t, x - r, yb + 0.05, z - t, st); o.f?.(m, x, yk, r, hb, i); }
}
// A little sky at the top of each pane. Stay below the shader's tint threshold
// so the occupied rooms still cast warm light at night.
const GLASS = lin('#293036'), SKY = lin('#3c464a');
function pane(m, points, z, height) {
  const start = m.pos.length, roll = m.rnd();
  fl(m, points, z, { c: GLASS, noAO: true, lay: LAY.GLOW, ao: roll });
  const sill = m.pos[start + 1];
  for (let i = start; i < m.pos.length; i += 3) {
    MISCH(m.col, i, SKY, (m.pos[i + 1] - sill) / height * (0.75 + 0.25 * roll));
    // Stretch the fine plaster grain into gentle ripples in the glass.
    const uv = i / 3 * 2;
    m.uv[uv] *= 0.08;
    m.uv[uv + 1] *= 0.04;
  }
}

// The two buildings left standing in the burnt town have no household.
// Keep the original random sequence and disable every pane, including the turrets.
const vacant = make => m => {
  const start = m.aux.length;
  make(m);
  for (let i = start; i < m.aux.length; i += 4) if (m.aux[i] === LAY.GLOW) m.aux[i + 1] = 1;
};

// Spitzbogenfenster in der Flaeche z: heller Putzrand, dunkles Glas, Masswerk aus Stein. h bis zur Spitze
function spitzfenster(m, x, y, w, h, z, o = {}) {
  const r = w / 2, hb = r * (o.k || 1.5), yk = y + h - hb, e = o.rand ?? 0.06, A = bogen(r + e, hb + e * 1.5, o.n || 3), B = bogen(r, hb, o.n || 3); if (e) fl(m, [[x - r - e, y - e], [x + r + e, y - e], ...A.map(([a, b]) => [x + a, yk + b])], z + 0.012, o.putz || PUTZ);
  pane(m, [[x - r, y], [x + r, y], ...B.map(([a, b]) => [x + a, yk + b])], z + 0.026, h); const k = o.pfosten || 0, zz = z + 0.03; for (let i = 1; i <= k; i++) { const a = x - r + 2 * r * i / (k + 1); stab(m, a, y, zz, a, yk + (k === 1 ? hb * 0.45 : hb * 0.6 * (1 - abs(a - x) / r)), zz, 0.05, WERK); }
  if (k) { for (const s of [-1, 1]) stab(m, x, yk + hb * 0.4, zz, x + s * r * 0.72, yk + hb * 0.42, zz, 0.045, WERK); stab(m, x - r, y + (yk - y) * 0.5, zz, x + r, y + (yk - y) * 0.5, zz, 0.035, WERK); } if (o.bank !== false) kiste(m, x - r - 0.09, x + r + 0.09, y - e - LAGE, y - e, z, z + 0.09, ALT, 'bn');
}
// Rechteckfenster mit steinernem Kreuz
function kreuzfenster(m, x, y, w, h, z, o = {}) { const e = 0.07, zz = z + 0.03; fl(m, [[x - w / 2 - e, y - e], [x + w / 2 + e, y - e], [x + w / 2 + e, y + h + e], [x - w / 2 - e, y + h + e]], z + 0.012, WERK); pane(m, [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]], z + 0.026, h); stab(m, x, y, zz, x, y + h, zz, 0.06, WERK); stab(m, x - w / 2, y + h * 0.6, zz, x + w / 2, y + h * 0.6, zz, 0.06, WERK); if (o.bank !== false) kiste(m, x - w / 2 - 0.1, x + w / 2 + 0.1, y - e - 0.07, y - e, z, z + 0.08, WERK, 'bn'); }
const schlitz = (m, x, y, h, z, w = 0.1) => { fl(m, [[x - w / 2 - 0.05, y - 0.05], [x + w / 2 + 0.05, y - 0.05], [x + w / 2 + 0.05, y + h + 0.05], [x - w / 2 - 0.05, y + h + 0.05]], z + 0.012, ALT); fl(m, [[x - w / 2, y], [x + w / 2, y], [x + w / 2, y + h], [x - w / 2, y + h]], z + 0.024, { c: P.dark, noAO: true }); };
// Portal: gestaffeltes Gewaende, Holztor
function portal(m, x, w, h, z, o = {}) { const T = [[0.34, 0.16, ZIEGEL], [0.2, 0.1, ALT], [0.07, 0.05, WERK]]; for (const [e, t, st] of T) { const r = w / 2 + e, hb = (w / 2) * 1.35 + e, B = bogen(r, hb, 4), yk = h - (w / 2) * 1.35; fl(m, [[x - r, 0], [x + r, 0], ...B.map(([a, b]) => [x + a, yk + b])], z + t, st); const K = [[r, -yk], ...B, [-r, -yk]]; for (let i = 0; i + 1 < K.length; i++) { const [a, b] = K[i], [c, d] = K[i + 1]; q4(m, x + a, yk + b, z + t, x + a, yk + b, z, x + c, yk + d, z, x + c, yk + d, z + t, { ...st, ao: 0.8 }); } }
  // innen nach vorn gestaffelt sieht man nur als Farbringe; das Tor sitzt davor als dunkle Oeffnung
  const r = w / 2, hb = r * 1.35, B = bogen(r, hb, 4), zz = z + 0.175; fl(m, [[x - r, 0], [x + r, 0], ...B.map(([a, b]) => [x + a, h - hb + b])], zz, o.offen ? { c: P.dark, noAO: true } : { c: P.oak, lay: LAY.PLANKS }); if (!o.offen) for (const y of [0.25, 0.62]) kiste(m, x - r + 0.03, x + r - 0.03, h * y, h * y + 0.05, zz, zz + 0.015, EISEN, 'bn'); }
// Zinnenkranz auf einer Kante: x0..x1, Aussenflaeche z
function zinnen(m, x0, x1, y, z, o = {}) { const L = x1 - x0, n = o.n || max(1, round(L / 0.85)), w = L / n, t = o.t ?? 0.28, b = o.b ?? 0.42, h = o.h ?? 0.5, st = o.st || ZIEGEL; kiste(m, x0, x1, y, y + b, z - t, z, st, o.skip ?? 'b'); for (let i = 0; i < n; i++) { const c = x0 + (i + 0.5) * w, a = c - w * 0.3, e = c + w * 0.3, k = 0.03 * (m.rnd() - 0.5); kiste(m, a, e, y + b, y + b + h + k, z - t, z, st, 'bt'); const yy = y + b + h + k; q4(m, a - 0.03, yy - 0.02, z + 0.04, e + 0.03, yy - 0.02, z + 0.04, e + 0.03, yy + 0.12, z - t / 2, a - 0.03, yy + 0.12, z - t / 2, PFANNE); q4(m, e + 0.03, yy - 0.02, z - t - 0.04, a - 0.03, yy - 0.02, z - t - 0.04, a - 0.03, yy + 0.12, z - t / 2, e + 0.03, yy + 0.12, z - t / 2, PFANNE); m.tri3(V(e + 0.03, yy - 0.02, z + 0.04), V(e + 0.03, yy - 0.02, z - t - 0.04), V(e + 0.03, yy + 0.12, z - t / 2), ZIEGEL); m.tri3(V(a - 0.03, yy - 0.02, z - t - 0.04), V(a - 0.03, yy - 0.02, z + 0.04), V(a - 0.03, yy + 0.12, z - t / 2), ZIEGEL); } }

// ---------- 3. Dach, Giebel, Tuerme ----------
// Satteldach von a bis b entlang ax ('x' oder 'z'), Mitte c, Spannweite w, Traufhoehe y, Firsthoehe h ueber der Traufe.
// ra, rb: Ruecksprung des Firsts am Ende (> 0 Walm, < 0 laeuft in ein Nachbardach hinein). Der First haengt leicht durch, die Bahnen liegen nie ganz glatt
function dach(m, ax, a, b, c, w, y, h, o = {}) {
  const ra = o.ra || 0, rb = o.rb || 0, ov = o.ov ?? 0.22, hw = w / 2, k = h / hw, ye = y - ov * k, sag = o.sag ?? min(0.16, (b - a) * 0.008), st = o.st || PFANNE, s = 1 / LAY_SCALE[st.lay], n = max(1, round((b - a) / 1.7)), F = [], L = hypot(hw + ov, h + ov * k) * s, ta = a - (ra > 0 ? ov : 0), tb = b + (rb > 0 ? ov : 0); // Walmseiten stehen ebenfalls ueber
  m.push(); if (ax === 'z') { m.move(c, 0, 0); m.rotY(-PI / 2); } else m.move(0, 0, c); // im Rahmen: First entlang x, bei 'z' zeigt +x nach +z
  for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? 0.05 * (m.rnd() - 0.5) : 0; F.push([ta + (tb - ta) * t, a + ra + (b - rb - a - ra) * t, y + h - sag * sin(PI * t) + j, ye + j * 0.6]); }
  for (let i = 0; i < n; i++) { const [e0, f0, y0, t0] = F[i], [e1, f1, y1, t1] = F[i + 1]; for (const d of [1, -1]) { const z = d * (hw + ov), P4 = [[e0, t0, z], [e1, t1, z], [f1, y1, 0], [f0, y0, 0]].map(p => V(...p)), U = [[e0 * s, 0], [e1 * s, 0], [f1 * s, L], [f0 * s, L]], c2 = { ...st, c: dim(st.c, 0.965 + 0.07 * m.rnd()) };
      // jede Bahn in zwei Hoehen, damit Flecken und Durchhang Platz haben
      const M0 = P4[0].clone().lerp(P4[3], 0.5), M1 = P4[1].clone().lerp(P4[2], 0.5), u0 = [(U[0][0] + U[3][0]) / 2, L / 2], u1 = [(U[1][0] + U[2][0]) / 2, L / 2]; M0.y -= 0.03; M1.y -= 0.03; for (const [A, B, C, D, ua, ub, uc, ud] of [[P4[0], P4[1], M1, M0, U[0], U[1], u1, u0], [M0, M1, P4[2], P4[3], u0, u1, U[2], U[3]]]) if (d > 0) { m.tri(A, B, C, ua, ub, uc, c2); m.tri(A, C, D, ua, uc, ud, c2); } else { m.tri(B, A, D, ub, ua, ud, c2); m.tri(B, D, C, ub, ud, uc, c2); }
      const z0 = d * hw; d > 0 ? q4(m, e0, t0 - 0.09, z, e1, t1 - 0.09, z, e1, t1, z, e0, t0, z, BALKEN) : q4(m, e1, t1 - 0.09, z, e0, t0 - 0.09, z, e0, t0, z, e1, t1, z, BALKEN); d > 0 ? q4(m, e1, t1 - 0.09, z, e0, t0 - 0.09, z, e0, t0 - 0.02, z0, e1, t1 - 0.02, z0, { ...BALKEN, ao: 0.6 }) : q4(m, e0, t0 - 0.09, z, e1, t1 - 0.09, z, e1, t1 - 0.02, z0, e0, t0 - 0.02, z0, { ...BALKEN, ao: 0.6 }); }
    m.beam(f0, y0 + 0.02, 0, f1, y1 + 0.02, 0, 0.15, { ...st, c: dim(PUTZ.c, 0.42), lay: LAY.PLAIN, open: true }); }
  const Hw = hw + ov; if (ra > 0) m.tri3(V(ta, ye, -Hw), V(ta, ye, Hw), V(a + ra, F[0][2], 0), st); if (rb > 0) m.tri3(V(tb, ye, Hw), V(tb, ye, -Hw), V(b - rb, F[n][2], 0), st); m.pop();
}
// Treppengiebel nach +z, Vorderflaeche z = 0, Staerke d nach hinten. n Stufen je Seite, h Dachhoehe ueber y. Jede Stufe traegt eine verputzte Blendnische und ein Satteldaechlein
function giebel(m, w, y, h, n, o = {}) {
  const d = o.d ?? 0.42, k = 2 * n + 1, b = w / k, top = i => y + lagen(h * (1 - (abs(i) - 0.15) / (n + 0.65)) + (o.ueber ?? 0.35)), st = o.st || ZIEGEL; for (let i = -n; i <= n; i++) {
    const x = i * b, Y = i ? top(i) : y + h + (o.ueber ?? 0.35) + 0.25, x0 = x - b / 2, x1 = x + b / 2, nb = s => (abs(i + s) > n ? y : i + s ? top(i + s) : y + h + (o.ueber ?? 0.35) + 0.25), H = Y - y, r = b * 0.27;
    blenden(m, x0, x1, y, Y, 1, 0, { p: 0.4, yb: y + min(0.3, H * 0.15), kopf: 0.2, st, grund: PUTZ, t: 0.12, f: o.f && H > 1.6 ? (m, X, yk) => spitzfenster(m, X, y + 0.55, r * 1.1, min(1.1, (yk - y) * 0.6), -0.12, { rand: 0.04, bank: false }) : null });
    q4(m, x1, y, -d, x0, y, -d, x0, Y, -d, x1, Y, -d, st); for (const s of [-1, 1]) { const u = nb(s); if (u >= Y - 0.02) continue; const X = s > 0 ? x1 : x0; s > 0 ? q4(m, X, u, 0, X, u, -d, X, Y, -d, X, Y, 0, st) : q4(m, X, u, -d, X, u, 0, X, Y, 0, X, Y, -d, st); }
    const e = 0.05, f = 0.24; for (const s of [-1, 1]) s > 0 ? q4(m, x1 + e, Y - 0.03, e, x1 + e, Y - 0.03, -d - e, x, Y + f, -d - e, x, Y + f, e, PFANNE) : q4(m, x0 - e, Y - 0.03, -d - e, x0 - e, Y - 0.03, e, x, Y + f, e, x, Y + f, -d - e, PFANNE); m.tri3(V(x0 - e, Y - 0.03, e), V(x1 + e, Y - 0.03, e), V(x, Y + f, e), st); m.tri3(V(x1 + e, Y - 0.03, -d - e), V(x0 - e, Y - 0.03, -d - e), V(x, Y + f, -d - e), st);
    if (i > -n) { const u = x0, yt = max(Y, nb(-1)); kiste(m, u - 0.09, u + 0.09, y, yt + 0.3, -0.1, 0.1, ALT); m.cone(u, yt + 0.28, 0, 0.16, 0.46, 4, { ...PFANNE, flat: true }); } // Fialen auf den Stufenkanten
  }
}
const knauf = (m, x, y, z, s = 1, o = EISEN) => { m.cyl(x, y - 0.05, z, 0.03 * s, 0.02 * s, 0.5 * s, 4, { ...o, skip: 't' }); m.blob(x, y + 0.3 * s, z, 0.075 * s, { ...o, nu: 6, nv: 4, noise: 0 }); };
// schlankes Ecktuermchen, achteckig. y0 > 0: kragt auf einem Ziegelkegel aus der Ecke
function tuermchen(m, x, z, r, y0, y1, h, o = {}) {
  const n = 8, f = { flat: true, a0: PI / 8, a1: PI / 8 + 2 * PI }, st = { ...(o.st || ZIEGEL), ...f }; if (y0 > 0.5) m.cyl(x, y0 - r * 2, z, 0.05, r, r * 2, n, { ...st, skip: 't' }); else m.cyl(x, -0.3, z, r + 0.18, r + 0.02, 1.1, n, { ...FELD, ...f, skip: 't' }); const H = y1 - y0, k = max(1, round(H / 2)); for (let i = 0; i < k; i++) m.cyl(x, y0 + H * i / k, z, r, r, H / k, n, { ...st, skip: 't' });
  for (const [u, v] of o.baender || [[y1 - 0.12, 0.14], [y1 - 1.25, 0.1]]) m.cyl(x, u, z, r + 0.05, r + 0.05, v, n, { ...PUTZ, ...f, bottom: true });
  for (let i = 0; i < n; i++) m.at(x, 0, z, i * PI / 4, m => { const e = r * cos(PI / 8); if (H > 1.5) spitzfenster(m, 0, y1 - 1.02, r * 0.38, 0.72, e, { rand: 0.035, bank: false, n: 2 }); if (H > 4 && i & 1) schlitz(m, 0, y0 + H * 0.35, 0.5, e, 0.08); });
  if (o.zinnen) { const e = r + 0.12; m.cyl(x, y1, z, r, e, 0.2, n, { ...st, skip: 't' }); for (let i = 0; i < n; i++) m.at(x, 0, z, i * PI / 4, m => { const w = 2 * e * Math.tan(PI / 8), g = e * cos(PI / 8); kiste(m, -w / 2, w / 2, y1 + 0.2, y1 + 0.55, g - 0.18, g, ZIEGEL, 'b'); kiste(m, -w * 0.3, w * 0.3, y1 + 0.55, y1 + 0.98, g - 0.18, g, ZIEGEL, 'b'); }); m.cyl(x, y1 + 0.24, z, e * 0.9, e * 0.9, 0.01, n, { ...FELD, ...f }); if (h) { m.cone(x, y1 + 0.3, z, e * 0.72, h, n, { ...PFANNE, flat: true }); knauf(m, x, y1 + 0.3 + h, z, 0.8); } }
  else { m.cyl(x, y1 - 0.06, z, r + 0.17, r + 0.17, 0.05, n, { ...BALKEN, ...f, bottom: true }); m.cyl(x, y1, z, r + 0.17, r * 0.72, h * 0.24, n, { ...PFANNE, flat: true, skip: 't', a0: f.a0, a1: f.a1 }); m.cone(x, y1 + h * 0.24, z, r * 0.72, h * 0.76, n, { ...PFANNE, flat: true, a0: f.a0, a1: f.a1 }); knauf(m, x, y1 + h, z, o.knauf || 0.8); }
}
// Strebepfeiler nach +z, mit Abtreppung und schraeger Abdeckung
function strebe(m, x, w, h, d, z = 0, st = ZIEGEL) { const h1 = h * 0.58, d1 = d, d2 = d * 0.62; for (const [a, b, t] of [[-0.35, h1, d1], [h1, h, d2]]) { mauer(m, x - w / 2, x + w / 2, max(a, 0), b, z + t, st); for (const s of [-1, 1]) s > 0 ? q4(m, x + w / 2, a, z + t, x + w / 2, a, z, x + w / 2, b, z, x + w / 2, b, z + t, st) : q4(m, x - w / 2, a, z, x - w / 2, a, z + t, x - w / 2, b, z + t, x - w / 2, b, z, st); const c = b + (t === d1 ? 0.3 : 0.45), i = t === d1 ? d2 : 0; q4(m, x - w / 2 - 0.03, b, z + t + 0.04, x + w / 2 + 0.03, b, z + t + 0.04, x + w / 2 + 0.03, c, z + i, x - w / 2 - 0.03, c, z + i, PFANNE); for (const s of [-1, 1]) { const u = x + s * w / 2, A = V(u, b, z + t), B = V(u, b, z), C = V(u, c, z + i); s > 0 ? m.tri3(A, B, C, st) : m.tri3(B, A, C, st); } } kiste(m, x - w / 2 - 0.05, x + w / 2 + 0.05, -0.35, 0.55, z, z + d + 0.06, FELD, 'bn'); }
const schlot = (m, x, y, z, h = 1.5, o = {}) => { kiste(m, x - 0.22, x + 0.22, y, y + h, z - 0.22, z + 0.22, ZIEGEL, 'bt'); kiste(m, x - 0.28, x + 0.28, y + h, y + h + 0.13, z - 0.28, z + 0.28, ALT, ''); kiste(m, x - 0.15, x + 0.15, y + h + 0.13, y + h + 0.15, z - 0.15, z + 0.15, { c: P.dark }); m.anchor('smoke', x, y + h + 0.25, z, o); };
// Dachgaube, zeigt nach +z
const gaube = (m, x, y, z, w = 0.55, h = 0.55, d = 1.0) => { kiste(m, x - w / 2, x + w / 2, y, y + h, z - d, z, { c: P.woodGrey, lay: LAY.PLANKS }, 'btn'); fl(m, [[x - w * 0.3, y + 0.1], [x + w * 0.3, y + 0.1], [x + w * 0.3, y + h * 0.8], [x - w * 0.3, y + h * 0.8]], z + 0.02, { c: P.dark, noAO: true }); m.tri3(V(x - w / 2, y + h, z), V(x + w / 2, y + h, z), V(x, y + h + w * 0.6, z), HOLZ); for (const s of [-1, 1]) { const u = x + s * (w / 2 + 0.08), yy = y + h - 0.09, t = y + h + w * 0.6 + 0.02; s > 0 ? q4(m, u, yy, z + 0.08, u, yy, z - d, x, t, z - d, x, t, z + 0.08, PFANNE2) : q4(m, u, yy, z - d, u, yy, z + 0.08, x, t, z + 0.08, x, t, z - d, PFANNE2); } };
// Gaube auf dem Dach ueber der Traufe T: Seite r, Traufkante bei (x, z), Dachneigung k, Abstand e von der Traufe
const gaubeAuf = (m, x, z, r, T, k, e = 0.7, w = 0.55, h = 0.5) => seite(m, x - sin(r) * e, z - cos(r) * e, r, m => gaube(m, 0, T + e * k - 0.04, 0, w, h, (h + w * 0.6) / k + 0.15));
const saeule = (m, x, z, y0, y1, r = 0.09, o = GRANIT) => { m.cyl(x, y0, z, r * 1.7, r * 1.25, 0.14, 8, { ...o, skip: 't' }); m.cyl(x, y0 + 0.14, z, r, r, y1 - y0 - 0.34, 8, { ...o, skip: 't' }); m.cyl(x, y1 - 0.2, z, r, r * 1.8, 0.2, 8, { ...o }); };

// ---------- 4. Hochschloss ----------
// Vier Seiten eines Hofs, Blick nach innen: fn(m, halbe Laenge, Richtung)
const innen = (m, x0, x1, z0, z1, fn) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2; seite(m, cx, z0, S, m => fn(m, hx, S)); seite(m, cx, z1, N, m => fn(m, hx, N)); seite(m, x0, cz, O, m => fn(m, hz, O)); seite(m, x1, cz, W, m => fn(m, hz, W)); };
// Wehrganggeschoss unter der Traufe: Putzband, kleine Luken, Zahnfries
function wehrgang(m, x0, x1, y0, y1, n) { mauer(m, x0, x1, y0, y1, 0, ZIEGEL); band(m, x0, x1, y0 + 0.02, y0 + 0.17, 0, 0.035); band(m, x0, x1, y1 - 0.13, y1, 0, 0.09, ALT); const w = (x1 - x0) / n; for (let i = 0; i < n; i++) for (const s of [-0.25, 0.25]) schlitz(m, x0 + (i + 0.5 + s) * w, y0 + 0.32, (y1 - y0) * 0.34, 0, 0.2); }
// Aussenfront: glattes Untergeschoss, hohe Blendnischen mit Fenstern, Wehrgang. x0..x1 im Rahmen der Seite, n Achsen
function front(m, x0, x1, n, o = {}) {
  const T = o.T ?? 7, y1 = o.y1 ?? 2.7, y2 = o.y2 ?? T - 0.95, w = (x1 - x0) / n; mauer(m, x0, x1, 0, y1, 0, ZIEGEL); band(m, x0, x1, y1 - 0.12, y1, 0, 0.05, ALT);
  for (let i = 0; i < n; i++) if (!o.ohne?.includes(i)) { const x = x0 + (i + 0.5) * w; if ((i + (o.ver || 0)) % 3 !== 1) spitzfenster(m, x, 1.25, 0.34, 0.72, 0, { rand: 0.05 }); else schlitz(m, x, 1.3, 0.55, 0); }
  blenden(m, x0, x1, y1, y2, n, 0, { yb: y1 + 0.3, st: RAUTE, grund: o.grund || ZIEGEL, p: o.p ?? 0.34, t: o.t ?? 0.18, hb: o.hb ?? min(1.2, w * 0.5), f: o.f || ((m, x, yk, r, hb) => { const u = y1 + 0.62; spitzfenster(m, x, u, r * 1.05, yk + hb * 0.45 - u, -0.18, { pfosten: 1 }); }) });
  wehrgang(m, x0, x1, y2, T, n * (o.lu || 1));
}
// Muttergottes am Chor: acht Meter hohes Relief aus Glasmosaik in einer goldenen Nische. +z aussen, y0 Fuss, H Hoehe der Figur
function madonna(m, y0, H, z) {
  const G = hex => ({ c: lin(hex), lay: LAY.METAL, noAO: true }), gold = G('#b8923e'), rot = G('#96402f'), blau = G('#3a5478'), haut = G('#c9a184'), weiss = G('#cfc2a0'), krone = G('#cfa94a'), Y = t => y0 + H * t, k = H / 3.4, zr = z - 0.2;
  const r = 0.72 * k, B = bogen(r, r * 1.5, 5), ys = Y(0.86); fl(m, [[-r, y0 - 0.12], [r, y0 - 0.12], ...B.map(([a, b]) => [a, ys + b])], zr, gold);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) m.blob(s * r * 0.86, Y(0.05 + i * 0.095), zr, 0.05 * k, { ...(i & 1 ? rot : blau), nu: 5, nv: 3, noise: 0 }); // Randborte
  // gewoelbte Schale aus Ringen: [Hoehe, halbe Breite, Tiefe, Farbe]
  const schale = (L, x = 0) => { for (let j = 0; j + 1 < L.length; j++) { const [ya, wa, da, c] = L[j], [yb, wb, db] = L[j + 1], n = 6, p = (i, w, d) => [x - cos(PI * i / n) * w, sin(PI * i / n) * d]; for (let i = 0; i < n; i++) { const a = p(i, wa, da), b = p(i + 1, wa, da), e = p(i + 1, wb, db), f = p(i, wb, db); q4(m, a[0], Y(ya), zr + a[1], b[0], Y(ya), zr + b[1], e[0], Y(yb), zr + e[1], f[0], Y(yb), zr + f[1], c); } } };
  schale([[0.0, 0.5 * k, 0.22 * k, blau], [0.12, 0.47 * k, 0.24 * k, blau], [0.4, 0.4 * k, 0.26 * k, blau], [0.6, 0.45 * k, 0.26 * k, blau], [0.72, 0.42 * k, 0.24 * k, blau], [0.79, 0.27 * k, 0.2 * k, blau], [0.835, 0.13 * k, 0.12 * k, haut]]); // Mantel um die ganze Gestalt
  schale([[0.0, 0.3 * k, 0.36 * k, rot], [0.14, 0.25 * k, 0.35 * k, rot], [0.42, 0.18 * k, 0.33 * k, rot], [0.62, 0.21 * k, 0.32 * k, rot], [0.76, 0.17 * k, 0.26 * k, rot], [0.8, 0.09 * k, 0.18 * k, haut]]); // Gewand in der Oeffnung des Mantels
  for (const s of [-1, 1]) { let p = null; for (const [t, w, d] of [[0.01, 0.31, 0.25], [0.14, 0.27, 0.27], [0.42, 0.2, 0.28], [0.62, 0.23, 0.28], [0.78, 0.17, 0.24]]) { const q = [s * w * k, Y(t), zr + d * k + 0.02]; if (p) stab(m, ...p, ...q, 0.04 * k, krone); p = q; } } // goldene Mantelborte
  for (const x of [-0.1, 0.02, 0.12]) stab(m, x * k, Y(0.02), zr + 0.35 * k, x * 0.6 * k, Y(0.4), zr + 0.33 * k, 0.03 * k, G('#6e2a20')); // Falten
  fl(m, Array.from({ length: 14 }, (_, i) => [cos(i * PI / 7) * 0.42 * k, Y(0.9) + sin(i * PI / 7) * 0.42 * k]), zr + 0.012, rot); fl(m, Array.from({ length: 14 }, (_, i) => [cos(i * PI / 7) * 0.34 * k, Y(0.9) + sin(i * PI / 7) * 0.34 * k]), zr + 0.024, G('#8a6a2c'));
  m.blob(0, Y(0.885), zr + 0.2, 0.17 * k, { ...haut, nu: 8, nv: 6, noise: 0, sq: 1.25 }); schale([[0.82, 0.21 * k, 0.2 * k, weiss], [0.93, 0.2 * k, 0.16 * k, weiss], [0.95, 0.1 * k, 0.1 * k, weiss]]); m.cyl(0, Y(0.94), zr + 0.16, 0.15 * k, 0.17 * k, 0.12 * k, 8, { ...krone, bottom: true }); for (let i = 0; i < 5; i++) m.cone((i - 2) * 0.07 * k, Y(0.972), zr + 0.16 + (0.15 - 0.02 * (i - 2) ** 2) * k, 0.045 * k, 0.15 * k, 4, krone);
  // Kind auf dem Arm, Zepter in der anderen Hand
  schale([[0.5, 0.13 * k, 0.5 * k, krone], [0.64, 0.12 * k, 0.48 * k, krone], [0.7, 0.05 * k, 0.4 * k, krone]], 0.2 * k); m.blob(0.2 * k, Y(0.735), zr + 0.42 * k, 0.1 * k, { ...haut, nu: 7, nv: 5, noise: 0 }); stab(m, -0.32 * k, Y(0.36), zr + 0.42 * k, -0.36 * k, Y(0.8), zr + 0.4 * k, 0.05 * k, krone); m.blob(-0.36 * k, Y(0.82), zr + 0.4 * k, 0.07 * k, { ...krone, nu: 6, nv: 4, noise: 0 });
}
function hauptturm(m, x, z, h, T) {
  const R = [[0, 7.4, 1], [7.4, 10.9, 3], [11.1, 14.5, 3], [14.7, T, 4]]; rundum(m, x - h, x + h, z - h, z + h, (m, L, r) => { const q = r === O || r === W ? 0.36 : 0; // Ecken nur einmal bauen
    for (const [a, b, n] of R) { if (n === 1) { mauer(m, -L, L, a, b, 0, RAUTE); continue; } blenden(m, -L, L, a, b, n, 0, { yb: a + 0.3, st: n === 3 ? RAUTE : ZIEGEL, grund: n === 4 ? PUTZ : ZIEGEL, p: 0.42, t: 0.16, hb: 0.55, f: (m, X, yk, q, hb, i) => { if (n === 3 && i === 1) spitzfenster(m, X, a + 0.6, q * 1.3, yk - a - 0.35, -0.16, { bank: false }); else if (n === 4 && (i === 1 || i === 2)) spitzfenster(m, X, a + 0.45, q * 1.25, yk - a - 0.2, -0.16, { rand: 0, bank: false }); } }); band(m, -L, L, b, b + 0.2, 0, 0.05); }
    mauer(m, -L - 0.08, L + 0.08, T, T + 0.7, 0.08, ZIEGEL); for (let i = 0; i <= 7; i++) { const u = -L + 0.06 + (2 * L - 0.12) * i / 7; kiste(m, u - 0.07, u + 0.07, T + 0.2, T + 0.55, 0, 0.2, ALT, 'n'); } zinnen(m, -L - 0.2 + q, L + 0.2 - q, T + 0.55, 0.2, { n: 4, b: 0.55, h: 0.8, t: 0.36 });
  }); m.box(x, T + 0.55, z, 2 * h + 0.1, 0.1, 2 * h + 0.1, PFLASTER);
  m.at(x, 0, z, 0, m => { const r = h * 0.8, y = T + 0.65; for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => { mauer(m, -r, r, y, y + 0.5, r, ZIEGEL); m.tri3(V(-r - 0.1, y + 0.45, r + 0.1), V(r + 0.1, y + 0.45, r + 0.1), V(0, y + 2.5, 0), PFANNE); }); knauf(m, 0, y + 2.45, 0, 1.6, GOLD); });
  m.flag(x, T + 3.0, z, 1.7, 0.95, { pole: 2.1, herr: 1, kreuz: 1 });
}
function hochschloss(m) {
  const X0 = -8.2, X1 = 7.6, A = -9.6, B = 9.7, T = 7, H = 4.2, wN = 5, wS = 4.8, wW = 4.8, wO = 4.4, zN = A + wN, zS = B - wS, xW = X0 + wW, xO = X1 - wO, TK = 7.9;
  // Paar hoher Fenster in einer breiten Nische
  const paar = t => (m, x, yk, r, hb) => { for (const s of [-1, 1]) spitzfenster(m, x + s * r * 0.44, 3.35, r * 0.5, yk - 3.05, -t, { pfosten: 1 }); if (t > 0.2) { spitzfenster(m, x, yk + hb * 0.3, r * 0.3, 0.55, -t, { rand: 0.04, bank: false, n: 2 }); for (const s of [-1, 1]) spitzfenster(m, x + s * r * 0.44, 1.75, 0.34, 0.75, -t); } };
  rundum(m, X0, X1, A, B, (m, h, r) => {
    if (r === N) { // Westen liegt im Rahmen bei +x. Westhaelfte: Burgtor und Kapitelsaal, Osthaelfte: Kirche
      const xk = -(-0.4 - (X0 + X1) / 2), g0 = h - 3.6, gx = h - 1.8; sockel(m, h, 0.7, 0.16, -h, g0 + 0.65); sockel(m, h, 0.7, 0.16, h - 0.65, h); wehrgang(m, g0, h, 6.05, T, 2); kiste(m, gx - 0.85, gx + 0.85, -0.2, 0.06, -0.4, 0.75, HOLZ); for (const s of [-1, 1]) kiste(m, gx + s * 0.92 - 0.12, gx + s * 0.92 + 0.12, 0, 1.5, -0.4, 0.06, GRANIT);
      blenden(m, g0, h, 0, 6.05, 1, 0, { p: 0.36, t: 0.4, hb: 1.5, st: RAUTE, grund: ZIEGEL, f: m => { portal(m, gx, 1.45, 2.5, -0.4); spitzfenster(m, gx, 3.15, 0.5, 1.2, -0.4, { pfosten: 1 }); } });
      front(m, xk, g0, 2, { T, f: paar(0.18) });
      const a = -h - 0.24, n = 3, w = (xk - a) / n; mauer(m, a, xk, 0, TK, 0, RAUTE); band(m, a, xk, TK - 0.32, TK - 0.12, 0, 0.05); for (let i = 0; i <= n; i++) strebe(m, a + i * w + (i ? (i < n ? 0 : -0.25) : 0.3), 0.5, TK - 0.7, 0.36); for (let i = 0; i < n; i++) spitzfenster(m, a + (i + 0.5) * w, 2.5, 1.25, 4.6, 0, { pfosten: 2, n: 4, rand: 0.1 });
      return; }
    sockel(m, h); if (r === O) return front(m, -h, h - wN, 6, { T });
    if (r === W) front(m, -h, h, 6, { T, ohne: [0, 1, 2, 3, 4, 5], y1: 1.05, p: 0.24, t: 0.34, hb: 1.25, lu: 2, f: paar(0.34) }); else front(m, -h, h, 7, { T, grund: PUTZ });
  });
  // Marienkirche mit Chor, der nach Osten vortritt
  const zk = A + wN / 2, hk = wN / 2, xc = X1 + 0.24, s = hk * Math.tan(PI / 8), xe = xc + hk - s, E = [[xc, zk + hk], [xe, zk + s], [xe, zk - s], [xc, zk - hk]], apex = V(X1 - 0.2, TK + 4.4, zk);
  E.forEach((a, i) => { if (i === 3) return; const b = E[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], h = hypot(dx, dz) / 2; m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, Math.atan2(-dz, dx), m => {
    sockel(m, h, 0.9, 0.16); if (i === 1) { blenden(m, -h, h, 0, TK, 1, 0, { p: 0.2, t: 0.42, yb: 1.75, hb: 1.15, kopf: 0.75, st: ZIEGEL }); madonna(m, 1.95, 4.15, -0.2); } else { mauer(m, -h, h, 0, TK, 0, RAUTE); spitzfenster(m, 0, 2.5, 0.95, 4.5, 0, { pfosten: 1, n: 4, rand: 0.1 }); } band(m, -h, h, TK - 0.32, TK - 0.12, 0, 0.05); }); });
  for (const i of [1, 2]) m.at(E[i][0], 0, E[i][1], Math.atan2(1, i === 1 ? 0.41 : -0.41), m => strebe(m, 0, 0.42, TK - 0.7, 0.36, -0.1));
  const o = p => V(X1 + (p[0] - X1) * 1.1 + 0.02, TK - 0.12, zk + (p[1] - zk) * 1.1), F = s => V(X1 + 0.08, TK - 0.12, zk + s * (hk + 0.07)); for (let i = 0; i < 3; i++) m.tri3(o(E[i]), o(E[i + 1]), apex, PFANNE); m.tri3(F(1), o(E[0]), apex, PFANNE); m.tri3(o(E[3]), F(-1), apex, PFANNE); // die beiden Keile schliessen das Chordach an das Kirchendach an
  seite(m, 0, zk + hk, S, m => { mauer(m, -0.1, xc, T, TK, 0); mauer(m, X1, xc, 0, T, 0); });
  // Daecher: Nord- und Suedfluegel laufen durch, West und Ost schieben sich hinein
  dach(m, 'x', -0.1, X1 + 0.1, zk, wN, TK, 4.4, { ov: 0.24 }); seite(m, X1 + 0.1, zk, O, m => fl(m, [[-hk - 0.24, TK - 0.42], [hk + 0.24, TK - 0.42], [0, TK + 4.36]], 0, ALT)); seite(m, -0.3, zk, W, m => giebel(m, wN + 0.1, T - 0.1, 5.3, 3)); dach(m, 'x', X0 + 0.42, -0.3, zk, wN, T, H);
  dach(m, 'x', X0 + 0.42, X1 - 0.42, B - wS / 2, wS, T, H); dach(m, 'z', zN, zS, X0 + wW / 2, wW, T, H, { ra: -wN / 2, rb: -wS / 2 }); dach(m, 'z', zN, zS, X1 - wO / 2, wO, T, H * 0.94, { ra: -wN / 2, rb: -wS / 2 });
  seite(m, X0, zk, W, m => giebel(m, wN, T, H, 3, { f: 1 })); seite(m, X0, B - wS / 2, W, m => giebel(m, wS, T, H, 3, { f: 1 })); seite(m, X1, B - wS / 2, O, m => giebel(m, wS, T, H, 3, { f: 1 }));
  for (const [x, z] of [[X0, B], [X0, A], [X1, B]]) tuermchen(m, x, z, 0.64, 4.7, 8.7, 1.5, { zinnen: 1 });
  // Hof mit zweigeschossigem Kreuzgang
  m.quad(V(xW, 0.03, zS), V(xO, 0.03, zS), V(xO, 0.03, zN), V(xW, 0.03, zN), { ...PFLASTER, noAO: true }); const g = 1.15;
  innen(m, xW, xO, zN, zS, (m, h, r) => { mauer(m, -h, h, 0, T, 0, ALT); band(m, -h, h, T - 0.5, T - 0.35, 0, 0.04); const n = r === S || r === N ? 4 : 6; for (let i = 0; i < n; i++) spitzfenster(m, -h + (i + 0.5) * 2 * h / n, 5.15, 0.42, 1.0, 0); });
  innen(m, xW + g, xO - g, zN + g, zS - g, (m, h, r) => { const n = r === S || r === N ? 4 : 7, y = 2.2; blenden(m, -h, h, 0, 2.15, n, 0, { offen: 1, yb: 0.4, p: 0.26, t: 0.3, hb: 0.62, kopf: 0.2 }); band(m, -h, h, 2.12, 2.3, 0, 0.06); blenden(m, -h, h, 2.3, 4.15, n * 2, 0, { offen: 1, yb: 2.75, p: 0.3, t: 0.22, hb: 0.4, n: 2 }); q4(m, -h, y, -0.1, h, y, -0.1, h + g, y, -g, -h - g, y, -g, { ...PFLASTER, ao: 0.6 }); q4(m, -h - 0.1, 4.12, 0.16, h + 0.1, 4.12, 0.16, h + g, 4.95, -g, -h - g, 4.95, -g, PFANNE2); kiste(m, -h, h, 4.02, 4.12, 0, 0.14, BALKEN, 'n'); });
  // Brunnen mit Granitring unter spitzem Dach
  m.at((xW + xO) / 2, 0, 0.4, 0, m => { m.cyl(0, 0, 0, 0.62, 0.58, 0.55, 8, { ...GRANIT, flat: true, topO: { c: P.dark } }); for (let i = 0; i < 6; i++) { const a = i * PI / 3, b = a + PI / 3, q = 0.88; stab(m, sin(a) * q, 0, cos(a) * q, sin(a) * q, 1.65, cos(a) * q, 0.12); stab(m, sin(a) * q, 1.6, cos(a) * q, sin(b) * q, 1.6, cos(b) * q, 0.1); } m.cone(0, 1.62, 0, 1.2, 1.35, 6, { ...PFANNE, flat: true }); knauf(m, 0, 2.95, 0, 1.2, GOLD); });
  for (const [x, z] of [[-2.0, 2.9], [1.7, -2.6], [2.0, 3.0]]) m.barrel(x, 0.03, z, 0.17, 0.42); m.crate(1.6, 0.03, 2.8, 0.4);
  hauptturm(m, 2.75, -5.0, 1.5, 16.4);
  for (const [x, y, z] of [[-6.4, 9.8, -2.4], [-5.2, 9.8, 3.1], [-3.6, 9.7, 7.8], [2.4, 9.7, 6.8], [6.0, 9.2, 1.6]]) schlot(m, x, y, z, 1.9);
  for (const z of [-3, 0.2, 3.2]) gaubeAuf(m, X0, z, W, T, H / wW * 2); for (const x of [-4.2, -0.4, 3.4]) gaubeAuf(m, x, B, S, T, H / wS * 2);
  altern(m);
}

// ---------- 5. Palast des Hochmeisters (Hauptburg der Bauweise orden) ----------
// The palace wall sits behind the piers. Cap the exposed ledge and turn
// the stonework back into the recess on either side of the south door.
function palacePlinth(m, h, depth, door) {
  const height = 0.8, foot = 0.15, lip = 0.02;
  const stone = { ...FELD, u0: 0 };
  const span = (a, b) => {
    sockel(m, h, height, foot, a, b);
    q4(m, a, height, lip, b, height, lip,
      min(b, h - depth), height, -depth, max(a, depth - h), height, -depth, stone);
  };
  if (door === undefined) return span(-h, h);
  const left = door - 0.5, right = door + 0.5;
  span(-h, left);
  span(right, h);
  q4(m, left, -0.35, foot, left, -0.35, -depth, left, height, -depth, left, height, lip, stone);
  q4(m, right, -0.35, -depth, right, -0.35, foot, right, height, lip, right, height, -depth, stone);
  kiste(m, left, right, -0.15, 0.055, -depth, foot, { ...WERK, u0: 0 }, 'bn');
}

// Eine Schauseite: Pfeiler bis unter das Hauptgeschoss, dort stehen vor den Fensterbaendern Granitsaeulen, darueber tragen Boegen den Zinnenkranz. Die Felder dazwischen sind getuencht
function schauseite(m, h, n, t = 0.5, o = {}) {
  const w = 2 * h / n, YS = 5.3, YA = 7.95, Y = 9.4, b = 0.62, F = { ...PUTZ, c: dim(PUTZ.c, 0.85) }; mauer(m, -h + t, h - t, 0, Y, -t, F);
  palacePlinth(m, h, t, o.tuer >= 0 ? -h + (o.tuer + 0.5) * w : undefined);
  for (let i = 0; i <= n; i++) { const x = -h + i * w, a = i ? x - b / 2 : -h, e = i < n ? x + b / 2 : h, eck = !i || i === n, k = eck ? t : 0; if (!eck || !o.ohneEck) for (const [u, v] of [[0, 1.0], [1.0, eck ? YA : YS - 0.3]]) kiste(m, k && i ? h - k : a, k && !i ? k - h : e, u, v, -t, 0, ZIEGEL, k ? 'bt' : 'bnt'); // geteilt, damit der Schmutz unten bleibt
    if (eck && !o.ohneEck) kiste(m, i ? h - t : 0.02 - h, i ? h - 0.02 : t - h, YA, Y, -t, -0.02, ZIEGEL, 'bt'); if (eck) continue; q4(m, a, YS - 0.3, 0.02, e, YS - 0.3, 0.02, e, YS, -t, a, YS, -t, WERK); kiste(m, a, e, YA - 0.14, YA, -t, 0.02, WERK, '.'); for (const s of [-0.17, 0.17]) saeule(m, x + s, -0.16, YS - 0.24, YA - 0.12, 0.075); }
  for (let i = 0; i < n; i++) { const x = -h + (i + 0.5) * w, q = (w - b) / 2; for (const s of [-1, 1]) kreuzfenster(m, x + s * q * 0.52, 5.35, q * 0.78, 2.35, -t, { bank: false }); band(m, x - q, x + q, 5.1, 5.24, -t, 0.09, WERK); band(m, x - q, x + q, 2.55, 2.67, -t, 0.06, ALT); if (o.tuer !== i) { kreuzfenster(m, x, 3.05, min(0.95, q * 1.3), 1.45, -t); for (const s of [-1, 1]) schlitz(m, x + s * q * 0.45, 1.15, 0.62, -t, 0.14); } else { portal(m, x, 0.95, 1.95, -t + 0.05); spitzfenster(m, x, 3.1, 0.6, 1.4, -t); } }
  blenden(m, -h, h, YA, Y, n, 0, { offen: 1, t, p: b / w, hb: 0.42, kopf: 0.42 }); band(m, -h, h, Y - 0.24, Y - 0.08, 0, 0.05);
  // Bruestung mit verputzten Feldern, darauf die Zinnen
  kiste(m, -h, h, Y, Y + 0.1, -t, 0.12, WERK, ''); const k = n * 3, f = 2 * h / k; zinnen(m, -h, h, Y + 0.1, 0.1, { n: k, b: 0.62, h: 0.55, t: 0.3 }); for (let i = 0; i < k; i++) fl(m, [[-f * 0.32, 0], [f * 0.32, 0], ...bogen(f * 0.32, f * 0.4, 2).map(([a, b]) => [a, 0.18 + b])].map(([a, b]) => [-h + (i + 0.5) * f + a, Y + 0.2 + b]), 0.115, PUTZ);
}
function palast(m) {
  const X0 = -4.35, X1 = 1.7, A = -4.35, B = 4.35, Y = 9.5; rundum(m, X0, X1, A, B, (m, h, r) => { if (r !== O) return schauseite(m, h, r === W ? 4 : 3, 0.5, { tuer: r === S ? 2 : -1, ohneEck: r === W }); mauer(m, -h + 0.5, h - 0.5, 0, Y, 0, RAUTE); zinnen(m, -h + 0.45, h - 0.45, Y, 0, { n: 8, b: 0.7, h: 0.55 }); for (const x of [-3.2, -1.9]) { kreuzfenster(m, x, 5.5, 0.6, 1.6, 0); kreuzfenster(m, x, 3.0, 0.5, 1.1, 0); } });
  m.box((X0 + X1) / 2, Y - 0.05, 0, X1 - X0 - 0.5, 0.1, B - A - 0.5, PFLASTER);
  // Walmdach hinter dem Wehrgang, 1410 niedriger als heute
  const xm = (X0 + X1) / 2, bw = 4.3; rundum(m, xm - bw / 2, xm + bw / 2, A + 0.85, B - 0.85, (m, h) => mauer(m, -h, h, Y, Y + 0.55, 0, ZIEGEL)); dach(m, 'z', A + 0.85, B - 0.85, xm, bw, Y + 0.5, 3.9, { ra: 1.5, rb: 1.5, ov: 0.14, sag: 0.1 }); for (const z of [-2.0, 2.0]) knauf(m, xm, Y + 4.4, z, 1.3, GOLD);
  for (const z of [-1.5, 0, 1.5]) gaubeAuf(m, xm - bw / 2, z, W, Y + 0.5, 3.9 / bw * 2, 0.45); for (const z of [-1.7, 1.2]) schlot(m, xm + 1.3, Y + 1.0, z, 3.1);
  for (const z of [-1, 1]) { tuermchen(m, X0 + 0.16, z * (B - 0.16), 0.78, 7.6, 10.4, 1.7, { zinnen: 1, baender: [[9.4, 0.14], [8.1, 0.12]] }); tuermchen(m, X1 - 0.05, z * (B - 0.05), 0.55, 8.2, 10.4, 1.3, { zinnen: 1, baender: [[9.4, 0.14]] }); }
  // niedriger Ostteil mit Treppengiebel und der kleine Hof im Suedosten
  const E1 = 4.42, C = 0.5, TT = 5.9, xo = (X1 + E1) / 2, wo = E1 - X1; rundum(m, X1, E1, A, C, (m, h, r) => { if (r === W) return; sockel(m, h, 0.7, r === O ? 0.06 : 0.12); front(m, -h, h, r === O ? 3 : 2, { T: TT, y1: 2.5 }); }); dach(m, 'z', A + 0.42, C - 0.42, xo, wo, TT, 3.0); seite(m, xo, A, N, m => giebel(m, wo, TT, 3.0, 2, { f: 1 })); seite(m, xo, C, S, m => giebel(m, wo, TT, 3.0, 2, { f: 1 }));
  m.quad(V(X1, 0.03, 4.4), V(E1, 0.03, 4.4), V(E1, 0.03, C), V(X1, 0.03, C), { ...PFLASTER, noAO: true }); seite(m, 3.6, 4.35, S, m => { kiste(m, -0.8, 0.8, -0.3, 1.5, -0.3, 0, ZIEGEL); q4(m, -0.85, 1.48, 0.06, 0.85, 1.48, 0.06, 0.85, 1.72, -0.15, -0.85, 1.72, -0.15, PFANNE); q4(m, 0.85, 1.48, -0.36, -0.85, 1.48, -0.36, -0.85, 1.72, -0.15, 0.85, 1.72, -0.15, PFANNE); });
  m.barrel(4.0, 0.03, 1.2, 0.17, 0.42); m.barrel(3.6, 0.03, 1.05, 0.15, 0.38); m.logs(2.4, 0.03, 0.95, 0.9, 3, { r: 0.09 }); m.flag(xm, Y + 4.4, 0, 1.6, 0.9, { pole: 1.9, herr: 1, kreuz: 1 }); m.anchor('torch', 0, 2.0, 4.7, { s: 0.24 });
  altern(m);
}

// ---------- 6. Mittelschloss ----------
function westfluegel(m) {
  const X = 3.3, A = -15.8, B = 15.8, T = 6.4, H = 4.3, R0 = -5.4, R1 = 7.6; // Grosser Remter z R0..R1, noerdlich davon die Firmarie
  seite(m, -X, 0, W, m => { sockel(m, B, 0.8, 0.16); // zum Fluss, im Rahmen +x = Sueden. Acht hohe Fenster
    front(m, A, R0, 5, { T, y1: 2.4 }); mauer(m, R0, R1, 0, T, 0, RAUTE); band(m, R0, R1, T - 0.5, T - 0.24, 0, 0.05); band(m, R0, R1, T - 0.14, T, 0, 0.09, ALT); const n = 8, w = (R1 - R0) / n; for (let i = 0; i < n; i++) { const x = R0 + (i + 0.5) * w; spitzfenster(m, x, 1.75, 0.98, 3.95, 0, { pfosten: 1, n: 4, rand: 0.1 }); spitzfenster(m, x, 0.75, 0.3, 0.55, 0, { rand: 0.04, bank: false, n: 2 }); } for (let i = 0; i <= n; i++) strebe(m, R0 + i * w, 0.36, T - 0.75, 0.4);
    front(m, R1, B, 3, { T, y1: 2.4 }); });
  seite(m, X, 0, O, m => { sockel(m, B, 0.6, 0.12); // Hofseite, +x = Norden, sechs Fenster
    front(m, -R0, B, 4, { T, y1: 2.4, ver: 1 }); mauer(m, -R1, -R0, 0, T, 0, ZIEGEL); const n = 6, w = (R1 - R0) / n; for (let i = 0; i < n; i++) { const x = -R1 + (i + 0.5) * w; spitzfenster(m, x, 3.2, 1.1, 2.5, 0, { pfosten: 1, rand: 0.1 }); if (i === 2) portal(m, x, 1.2, 2.2, 0.02); else schlitz(m, x, 1.2, 0.7, 0, 0.16); } band(m, -R1, -R0, T - 0.42, T - 0.24, 0, 0.05); band(m, -R1, -R0, 2.75, 2.9, 0, 0.05);
    front(m, A, -R1, 4, { T, y1: 2.4 }); });
  for (const [z, r] of [[A, N], [B, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.7, 0.1); front(m, -X, X, 3, { T, y1: 2.4 }); giebel(m, 2 * X, T, H, 3, { f: 1 }); });
  // Remterdach etwas hoeher als die Nachbarn, dazwischen Brandgiebel
  dach(m, 'z', A + 0.42, R0, 0, 2 * X, T, H); dach(m, 'z', R0, R1, 0, 2 * X, T, H + 0.45); dach(m, 'z', R1, B - 0.42, 0, 2 * X, T, H); for (const [z, r] of [[R0 - 0.02, N], [R1 + 0.02, S]]) seite(m, 0, z, r, m => giebel(m, 2 * X + 0.1, T, H + 0.45, 3, { d: 0.4 }));
  for (const [x, y, z] of [[1.1, 8.5, -12.5], [-1.0, 8.5, -8.4], [1.2, 8.7, 3.4], [-1.1, 8.5, 11.8]]) schlot(m, x, y, z, 2.6); for (const z of [-13.4, -10.6, -7.8, 10, 12.8]) gaubeAuf(m, -X, z, W, T, H / X); for (const z of [-12, -9, 11]) gaubeAuf(m, X, z, O, T, H / X);
  altern(m);
}
// zugemauerte Nische: Flickwerk in anderem Ton, darin ein Schlitz
const vermauert = (m, x, y0, r, yk, hb) => { fl(m, [[x - r * 0.72, y0], [x + r * 0.72, y0], ...bogen(r * 0.72, hb * 0.7, 2).map(([a, b]) => [x + a, yk + b])], -0.15, { c: dim(Z0, 0.74), lay: LAY.BRICK }); schlitz(m, x, y0 + 0.7, 0.6, -0.15, 0.09); };
function nordfluegel(m, v = 0) { // zwei Fassungen, damit links und rechts vom Tor keine Zwillinge stehen
  m.seed += v * 31;   const X = 4.85, Z = 2.8, T = 6.2, H = 3.7; seite(m, 0, -Z, N, m => { sockel(m, X, 0.9, 0.2); front(m, -X, X, 5, { T, y1: 2.3, f: (m, x, yk, r, hb) => vermauert(m, x, 2.65, r, yk, hb) }); }); seite(m, 0, Z, S, m => { sockel(m, X, 0.6, 0.12); front(m, -X, X, 5, { T, y1: 2.3, ohne: [2], ver: 1 }); portal(m, 0, 0.95, 1.95, 0); });
  for (const [x, r] of [[-X, W], [X, O]]) seite(m, x, 0, r, m => { sockel(m, Z, 0.7, 0.1); front(m, -Z, Z, 3, { T, y1: 2.3 }); giebel(m, 2 * Z, T, H, 3, { f: 1 }); }); dach(m, 'x', -X + 0.42, X - 0.42, 0, 2 * Z, T, H); for (const x of v ? [-0.6, 3.1] : [-2.6, 2.4]) schlot(m, x, 8.2, v ? -0.7 : 0.7, v ? 2.4 : 2.0); for (const x of v ? [-3.2, 1.4] : [-2.6, 0, 2.6]) gaubeAuf(m, x, Z, S, T, H / Z); altern(m);
}
function ostfluegel(m) {
  const X = 2.75, A = -15.8, B = 15.8, T = 5.9, H = 3.8, K = [A, -7.6, 0.4, 8.2, B]; seite(m, X, 0, O, m => { sockel(m, B, 0.9, 0.18); for (let i = 0; i < 4; i++) front(m, -K[i + 1], -K[i], 4, { T, y1: 2.5, ver: i, f: (m, x, yk, r) => spitzfenster(m, x, 3.3, r * 0.7, yk - 3.2, -0.18) }); for (const z of [...K, -11.7, -3.6, 4.3, 12]) strebe(m, min(B - 0.3, max(A + 0.3, -z)), 0.5, T - 1.0, 0.24); });
  seite(m, -X, 0, W, m => { sockel(m, B, 0.6, 0.12); for (let i = 0; i < 4; i++) { front(m, K[i], K[i + 1], 4, { T, y1: 2.5, ohne: [1], ver: i }); portal(m, K[i] + (K[i + 1] - K[i]) * 0.375, 0.9, 1.85, 0); } }); for (const [z, r] of [[A, N], [B, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.7, 0.1); front(m, -X, X, 3, { T, y1: 2.5 }); giebel(m, 2 * X, T, H, 3, { f: 1 }); });
  for (let i = 0; i < 4; i++) dach(m, 'z', K[i] + (i ? 0 : 0.42), K[i + 1] - (i === 3 ? 0.42 : 0), 0, 2 * X, T, H - (i & 1) * 0.25); for (const z of K.slice(1, 4)) seite(m, 0, z + 0.15, S, m => giebel(m, 2 * X + 0.06, T, H, 2, { d: 0.3 }));
  for (const [z, s] of [[-14, 1], [-9.2, -1], [-4.6, -1], [-1.4, 1], [3.2, 1], [6.6, -1], [10.4, 1], [14, -1]]) schlot(m, s, 7.7, z, 2.4); for (const z of [-11.8, -3.4, 4.4, 12]) gaubeAuf(m, -X, z, W, T, H / X); altern(m);
}

// ---------- 7. Danzker ----------
// Gang von a nach b (x, z) auf Pfeilern pf (Abstand laengs). Kaempfer 3,9, Boden 5,0: darunter bleibt Platz fuer Ringmauer und Zwinger samt Wachen
function gang(m, a, b, pf) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = hypot(dx, dz), hw = 0.72, y0 = 5.0, y1 = 6.75, d = 0.5, YK = 3.95; m.at(a[0], 0, a[1], Math.atan2(-dz, dx), m => {
    for (const p of pf) { for (const [u, v] of [[0.4, 1.4], [1.4, YK]]) kiste(m, p - d, p + d, u, v, -hw, hw, ZIEGEL, 'bt'); m.box(p, -1.2, 0, 2 * d + 0.4, 1.9, 2 * hw + 0.4, { ...FELD, taper: 0.16 }); } const G = [0, ...pf, L];
    for (const s of [1, -1]) m.at(s > 0 ? 0 : L, 0, s * hw, s > 0 ? 0 : PI, m => { const X = u => (s > 0 ? u : L - u); for (let i = 0; i + 1 < G.length; i++) { const [p, q] = [X(G[i] + (i ? d : 0)), X(G[i + 1] - (i + 2 < G.length ? d : 0))].sort((a, b) => a - b), c = (p + q) / 2, r = (q - p) / 2; if (r < 0.3) { mauer(m, p, q, YK, y0, 0); continue; } const B = bogen(r, min(0.92, r * 1.1), 4); for (let j = 0; j + 1 < B.length; j++) { const [ax, ay] = B[j], [bx, by] = B[j + 1]; fl(m, [[c + bx, YK + by], [c + ax, YK + ay], [c + ax, y0], [c + bx, y0]], 0, ZIEGEL); if (s > 0) q4(m, c + ax, YK + ay, -2 * hw, c + ax, YK + ay, 0, c + bx, YK + by, 0, c + bx, YK + by, -2 * hw, { ...ZIEGEL, ao: 0.5 }); } }
      for (const p of pf) mauer(m, X(p) - d, X(p) + d, YK, y0, 0); mauer(m, 0, L, y0, y1, 0, RAUTE); band(m, 0, L, y0, y0 + 0.13, 0, 0.05); const n = max(2, round(L / 1.5)); for (let i = 0; i < n; i++) spitzfenster(m, (i + 0.5) * L / n, y0 + 0.55, 0.3, 0.8, 0, { rand: 0.05 }); }); dach(m, 'x', 0, L, 0, 2 * hw, y1, 1.05, { ov: 0.16 }); m.at(L, 0, 0, PI / 2, m => fl(m, [[-hw, YK], [hw, YK], [hw, y1], [0, y1 + 1.05], [-hw, y1]], 0, ZIEGEL)); });
}
function danzker(m) {
  const h = 2.1, T = 9.2; rundum(m, -h, h, -h, h, (m, L, r) => { const e = r === O || r === W; sockel(m, L, 1.0, 0.25); mauer(m, -L, L, 0, 3.2, 0); // unten offene Boegen ueber dem Graben, der Zweck ist bekannt
    if (r !== N) { fl(m, [[-1.0, -0.3], [1.0, -0.3], ...bogen(1.0, 1.4, 4).map(([a, b]) => [a, 1.3 + b])], 0.27, ALT); fl(m, [[-0.8, -0.3], [0.8, -0.3], ...bogen(0.8, 1.15, 4).map(([a, b]) => [a, 1.3 + b])], 0.29, { c: P.dark, noAO: true }); const K = [[1, -0.3], ...bogen(1.0, 1.4, 4).map(([a, b]) => [a, 1.3 + b]), [-1, -0.3]]; for (let i = 0; i + 1 < K.length; i++) q4(m, K[i][0], K[i][1], 0.27, K[i][0], K[i][1], 0, K[i + 1][0], K[i + 1][1], 0, K[i + 1][0], K[i + 1][1], 0.27, ALT); }
    band(m, -L, L, 3.2, 3.36, 0, 0.05); blenden(m, -L, L, 3.2, 7.6, 3, 0, { yb: 3.6, st: RAUTE, grund: ZIEGEL, t: 0.17, p: 0.4, hb: 0.7, f: (m, x, yk, q, hb, i) => (i === 1 || r !== N ? spitzfenster(m, x, 4.7, q, 1.5, -0.17) : 0) }); band(m, -L, L, 7.6, 7.78, 0, 0.05); mauer(m, -L, L, 7.6, T, 0);
    for (let i = 0; i < 9; i++) { const x = -L + 0.12 + (2 * L - 0.24) * i / 8; kiste(m, x - 0.08, x + 0.08, T - 0.65, T - 0.1, 0, 0.26, ALT, 'n'); } kiste(m, e ? 0.2 - L : -L - 0.26, e ? L - 0.2 : L + 0.26, T - 0.12, T + 0.1, -0.2, 0.26, ZIEGEL, '.'); zinnen(m, e ? 0.02 - L : -L - 0.26, e ? L - 0.02 : L + 0.26, T + 0.1, 0.26, { n: 6, b: 0.45, h: 0.55 }); for (const s of [-1.3, 0, 1.3]) schlitz(m, s, 7.95, 0.5, 0, 0.12); });
  m.box(0, T, 0, 2 * h, 0.08, 2 * h, PFLASTER); const r = 1.75; rundum(m, -r, r, -r, r, (m, L) => mauer(m, -L, L, T, T + 0.5, 0)); dach(m, 'x', -r, r, 0, 2 * r, T + 0.45, 3.4, { ra: 1.3, rb: 1.3, ov: 0.14, sag: 0.03 });
  gang(m, [0.9, -1.9], [5.0, -9.7], [3.2]); gang(m, [5.0, -9.7], [11.9, -13.6], [2.4, 5.9]); tuermchen(m, 5.0, -9.7, 0.98, 0, 7.3, 2.3, { baender: [[7.1, 0.14], [5.0, 0.13]] }); altern(m);
}

// ---------- 8. Bruecke, Stadt, Vorburg ----------
// Beim Brand brechen die Fasern schraeg statt zu gleichfoermigen Spitzen.
// Derselbe Bruch schliesst rundes Jochholz und vierkantige Hausstaender ab.
function brandbruch(m, x, y, z, r, h, n) {
  const phase = m.rnd() * 2 * PI, fuss = [], kopf = [];
  for (let i = 0; i < n; i++) {
    const a = (i + (n === 4 ? 0.5 : 0)) * 2 * PI / n;
    const dx = r * cos(a), dz = r * sin(a);
    fuss.push(V(x + dx, y, z + dz));
    kopf.push(V(x + dx * 0.88, y + h * (0.33 + 0.26 * cos(a - phase) + 0.38 * m.rnd()), z + dz * 0.88));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.quad(fuss[j], fuss[i], kopf[i], kopf[j], { ...KOHLE, lay: LAY.BARK });
    m.tri3(V(x, y + h * 0.21, z), kopf[j], kopf[i], i % 3 ? GLANZ : KOHLE);
  }
}
function pfahl(m, ax, ay, az, bx, by, bz, r, o, bruch = 0, joch = false) {
  const d = V(bx - ax, by - ay, bz - az), L = d.length();
  m.push(); m.move(ax, ay, az); m.rotY(Math.atan2(d.x, d.z)); m.rotX(Math.acos(max(-1, min(1, d.y / L))));
  if (joch && abs(bz) > 1) {
    // Derselbe Ring schliesst nasse und trockene Eiche an der Wasserlinie an.
    const u = (SPIEGEL + 0.26 - ay) / (by - ay), R = r * (1 - 0.12 * u);
    m.cyl(0, 0, 0, r, R, L * u, 5, { ...NASS, skip: 't' });
    m.cyl(0, L * u, 0, R, r * 0.88, L * (1 - u), 5, { ...o, skip: 't' });
  } else m.cyl(0, 0, 0, r, r * 0.88, L, joch ? 5 : 6, bruch || joch ? { ...o, skip: 't' } : o);
  if (bruch) brandbruch(m, 0, L, 0, r * 0.88, bruch, 6);
  m.pop();
}
const EICHE = { c: dim(P.oak, 0.95), lay: LAY.BARK }, NASS = { c: lin('#3b3329'), lay: LAY.BARK };
// Die Brueckenlager stehen hier knapp 1,9 ueber der Nogat.
// Der eisenbeschlagene Sporn reicht bis unter den Spiegel, auch nach dem Brand.
const SPIEGEL = -1.88;
function eisbrecher(m, x, brand) {
  const unten = SPIEGEL - 0.32, oben = brand ? -0.22 : 0.41;
  const z = y => 1.53 + (0.41 - y) * 1.54 / (0.41 - unten);
  pfahl(m, x, unten, z(unten), x, oben, z(oben), 0.16, brand ? NASS : EICHE, brand ? 0.27 : 0);
  m.beam(x, SPIEGEL - 0.08, z(SPIEGEL - 0.08) + 0.155, x, oben - 0.09, z(oben - 0.09) + 0.14, 0.055, { ...EISEN, tw: 0.1 });
  if (brand) return;
  for (const s of [-0.3, 0, 0.3]) pfahl(m, x + s, -2.4, 2.35 - abs(s) * 1.5, x + s * 0.9, 0.08 - abs(s) * 0.5, 2.03 - abs(s) * 1.2, 0.11, EICHE);
  for (const s of [-1, 1]) for (const y of [-1.42, -0.89, -0.34]) {
    m.beam(x + s * 0.08, y, z(y), x + s * 0.41, y + 0.06, 1.53, 0.21, { ...BALKEN, c: dim(P.oak, 0.68 + 0.26 * m.rnd()), tw: 0.065, open: true });
  }
}
// Jochbruecke ueber den Fluss, Laenge entlang x. Jedes Joch hat fuenf gespreizte Pfaehle, jedes zweite einen Eisbrecher gegen die Stroemung (von Sueden, +z)
function bruecke(m) {
  const teile = m.joche = [], teil = (art, i, s = 0) => teile.push([m.pos.length / 3, art, i, s]);
  const n = 10, L = 14.4, J = Array.from({ length: n + 1 }, (_, i) => -L + 2 * L * i / n), tief = x => 0.09 * sin(x * 0.9 + 1) + 0.05 * sin(x * 2.3), Y = x => 0.4 + 0.5 * tief(x); // die Bahn haengt zwischen den Jochen leicht durch
  J.forEach((x, i) => {
    teil('pfahl', i);
    const y = Y(x);
    for (const [z, a] of [[-1.22, -0.42], [-0.62, -0.14], [0, 0], [0.62, 0.14], [1.22, 0.42]]) {
      const r = 0.115 + 0.025 * m.rnd(), j = 0.08 * (m.rnd() - 0.5);
      pfahl(m, x + j, -2.6, z + a, x + j * 0.3, y - 0.24, z, r, EICHE, 0, true);
    }
    teil('kappe', i);
    pfahl(m, x, y - 0.2, -1.62, x, y - 0.17, 1.62, 0.13, EICHE); for (const s of [-1, 1]) { m.beam(x + s * 0.12, -0.35, -1.42 * s, x + s * 0.12, y - 0.3, 1.2 * s, 0.09, { ...BALKEN, open: true }); m.beam(x, y - 0.85, s * 0.9, x + (i < n ? 0.75 : -0.75), y - 0.16, s * 0.9, 0.1, { ...BALKEN, open: true }); }
    if (i % 2) { teil('pfahl', i); eisbrecher(m, x, false); }
  });
  for (const z of [-1.15, -0.4, 0.4, 1.15]) for (let i = 0; i < n; i++) {
    teil('schwelle', i, z);
    const o = 0.05 * (m.rnd() - 0.5);
    m.beam(J[i] - 0.3, Y(J[i]) - 0.02, z + o, J[i + 1] + 0.3, Y(J[i + 1]) - 0.02, z - o, 0.19, { ...BALKEN, open: i > 0 && i < n - 1 });
  }
  // Brandnacht: Das Glimmen greift an den PLANKS-Flanken im 0,3-Raster an.
  const lehm = dim(P.mud, 0.7);
  for (let i = 0; i < 100; i++) {
    teil('bohle', i);
    const x = -15 + (i + 0.5) * 0.3, neu = m.rnd() > 0.91;
    const w = 0.28 - 0.018 * m.rnd();
    const c = dim(neu ? P.woodPale : m.rnd() > 0.5 ? P.woodGrey : P.wood, neu ? 0.91 : 0.63 + 0.3 * m.rnd());
    m.push(); m.move(x, Y(x) + 0.08 + 0.017 * m.rnd(), 0.07 * (m.rnd() - 0.5));
    m.rotY(0.018 * (m.rnd() - 0.5)); m.rotX(0.012 * (m.rnd() - 0.5));
    // Die Radspuren sind in die Bohlen gefahren. Keine schwebenden Streifen
    // ueber Luecken oder Feyerabends hellen, noch unversehrten Flicken.
    m.box(0, 0, 0, w, 0.07, 2.96, { c, lay: LAY.PLANKS, rotUV: true, v0: 0.04, skip: 't' });
    const spur = 0.052 * sin(x * 1.17), u = m.rnd();
    const stufen = neu ? [-1.48, 1.48] : [-1.48, spur - 0.55, spur, spur + 0.55, 1.48];
    const tiefe = z => !neu && abs(abs(z - spur) - 0.55) < 0.05 ? 0.008 : 0;
    const oben = (a, z) => V(a * w * 0.5, 0.07 - tiefe(z), z);
    for (let j = 1; j < stufen.length; j++) {
      const z = stufen[j - 1], Z = stufen[j], start = m.col.length;
      m.quad(oben(-1, Z), oben(1, Z), oben(1, z), oben(-1, z), { c, lay: LAY.TIMBER, u0: u, v0: -Z / LAY_SCALE[LAY.TIMBER] });
      for (let a = start; a < m.col.length; a += 3) {
        if (tiefe(m.pos[a + 2])) MISCH(m.col, a, lehm, 0.64);
      }
    }
    m.pop();
  }
  for (const s of [-1, 1]) {
    const P0 = [];
    for (let i = 0; i <= 20; i++) {
      teil('holm', Math.min(9, i >> 1), s);
      const x = -14.7 + 29.4 * i / 20 + 0.1 * (m.rnd() - 0.5), h = 0.86 + 0.1 * m.rnd(), schief = 0.1 * (m.rnd() - 0.5);
      m.beam(x, Y(x) - 0.12, s * 1.46, x + schief, Y(x) + h, s * (1.5 + 0.05 * m.rnd()), 0.11, BALKEN);
      if (i % 2) {
        m.beam(x, Y(x) - 0.095, s * 1.12, x, Y(x) - 0.095, s * 1.76, 0.14, BALKEN);
        m.beam(x, Y(x) - 0.06, s * 1.7, x, Y(x) + 0.5, s * 1.5, 0.07, { ...BALKEN, open: true });
      }
      P0.push([x + schief, Y(x) + h - 0.06]);
    }
    for (let i = 0; i < 20; i++) {
      teil('holm', i >> 1, s);
      const [x, y] = P0[i], [X, Y1] = P0[i + 1];
      if (s > 0 && i === 13) {
        m.beam(x, y, s * 1.5, x + 0.9, Y(x) + 0.2, s * 1.35, 0.08, BALKEN);
        continue;
      }
      const neu = i % 7 === 3;
      m.beam(x, y, s * 1.5, X, Y1, s * 1.5, 0.085, { ...BALKEN, open: true, c: dim(neu ? P.woodPale : P.woodGrey, 0.8) });
      m.beam(x, y - 0.38, s * 1.48, X, Y1 - 0.38, s * 1.48, 0.06, { ...BALKEN, open: true });
      if (neu) for (const [a, b] of [P0[i], P0[i + 1]]) {
        m.box(a, b - 0.145, s * 1.513, 0.134, 0.078, 0.162, EISEN);
      }
    }
  }
  teil('lager', 0);
  for (const x of [-14.85, 14.85]) kiste(m, x - 0.35, x + 0.35, -1.5, 0.36, -1.7, 1.7, FELD);
  teil('fass', 0);
  m.barrel(-13.2, Y(-13.2) + 0.15, -1.1, 0.16, 0.4); altern(m);
}
// verkohltes Holz: oben schwarz und silbrig gerissen, unten nasse Eiche
const GLANZ = { c: lin('#565049'), lay: LAY.BARK };
function brandpfahl(m, x, z, y, r) { const a = 0.24 * (m.rnd() - 0.5), b = 0.24 * (m.rnd() - 0.5), t = 0.3 + 0.35 * m.rnd(); pfahl(m, x - a * 2, -2.6, z - b * 2, x, y - t, z, r, NASS, 0); pfahl(m, x, y - t - 0.03, z, x + a * t, y, z + b * t, r * 1.02, { ...KOHLE, lay: LAY.BARK }, 0.12 + 0.3 * m.rnd()); if (m.rnd() > 0.45) pfahl(m, x + r * 0.5, y - t * 0.6, z + r * 0.4, x + r * 0.5 + a, y + 0.22, z + r * 0.4, r * 0.42, GLANZ, 0.12); }
function pfaehle(m) {
  const n = 10, L = 14.4; for (let i = 0; i <= n; i++) { const x = -L + 2 * L * i / n, ufer = i === 0 || i === n, Q = []; for (const z of [-1.5, -0.72, 0, 0.72, 1.5]) { if (!ufer && m.rnd() < 0.2) continue; const y = ufer ? 0.35 + 0.3 * m.rnd() : -0.12 + 0.9 * m.rnd() ** 1.6, X = x + 0.3 * (m.rnd() - 0.5); brandpfahl(m, X, z + 0.12 * (m.rnd() - 0.5), y, 0.12 + 0.03 * m.rnd()); Q.push([X, y, z]); }
    if (Q.length > 2 && (ufer || m.rnd() < 0.45)) { const [a, b] = [Q[0], Q[1 + (m.rnd() * (Q.length - 1) | 0)]]; m.beam(a[0], a[1] - 0.12, a[2] - 0.3, b[0], ufer ? a[1] - 0.1 : -0.25, b[2] + 0.3, 0.2, KOHLE); } // abgesackte Jochbalken
    if (i % 2) eisbrecher(m, x, true);
    if (!ufer && m.rnd() < 0.6 && Q.length) {
      const [X, y, z] = Q[m.rnd() * Q.length | 0];
      m.beam(X, y - 0.22, z, X + 1.16, SPIEGEL - 0.12, z * 0.65, 0.17, KOHLE);
    }
  }
  for (const s of [-1, 1]) { kiste(m, s * 14.85 - 0.35, s * 14.85 + 0.35, -1.5, 0.36, -1.7, 1.7, { ...FELD, c: dim(FELD.c, 0.7) }); for (const z of [-1.1, -0.3, 0.45, 1.15]) { const l = 0.8 + 1.7 * m.rnd(); m.beam(s * 15, 0.4, z, s * (15 - l), 0.38 - 0.16 * l * m.rnd(), z + 0.1 * (m.rnd() - 0.5), 0.19, KOHLE); } for (let i = 0; i < 6; i++) { const x = s * (14.85 - i * 0.29), k = m.rnd(); if (i > 2 && k < 0.45) continue; const z1 = i < 2 ? 1.45 : -0.2 + 1.5 * k; m.push(); m.move(x, 0.5 - 0.02 * i, 0); m.rotY(0.1 * (k - 0.5)); kiste(m, -0.13, 0.13, 0, 0.07, -1.45, z1, { c: i < 2 ? dim(P.woodGrey, 0.6) : KOHLE.c, lay: LAY.PLANKS }); m.pop(); } for (const z of [-1.46, 1.46]) m.beam(s * 14.7, 0.3, z, s * 14.6, 1.15 - 0.3 * m.rnd(), z * 1.04, 0.11, KOHLE); }
  altern(m);
}
// Brandstaette: verbrannter Boden ohne scharfen Rand, Grundmauer aus Findlingen, Schwelle, Asche in Haufen
const RUSSIG = { c: lin('#5a5149'), lay: LAY.ROCK }, ZR = { c: lin('#6a4a3f'), lay: LAY.BRICK };
function brandboden(m) {
  const n = 18, R = Array.from({ length: n }, () => 1.75 + 0.35 * m.rnd()), g = (hex, k = 1) => ({ c: dim(lin(hex), k), lay: LAY.SOIL, noAO: true }); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, j = (i + 1) % n, p = (w, r, y) => V(min(2, max(-2, sin(w) * r)), y, min(2, max(-2, cos(w) * r))); m.tri3(V(0, 0.1, 0), p(a, 1.1, 0.07), p(b, 1.1, 0.07), g('#2f2b28', 0.8 + 0.5 * m.rnd())); q4(m, ...p(a, R[i], 0.012).toArray(), ...p(b, R[j], 0.012).toArray(), ...p(b, 1.1, 0.07).toArray(), ...p(a, 1.1, 0.07).toArray(), g(i % 3 ? '#433b32' : '#574c3e')); }
  for (let i = 0; i < 12; i++) { const a = m.rnd() * 6.28, q = 1.5 * Math.sqrt(m.rnd()), h = m.rnd(); m.blob(sin(a) * q, 0.03, cos(a) * q, 0.14 + 0.22 * m.rnd(), { ...g(h > 0.6 ? '#7d776f' : h > 0.3 ? '#4d4843' : '#242120'), half: true, nu: 7, nv: 3, sq: 0.35, noise: 0.35 }); }
}
// Mauerstumpf aus einzelnen Steinen von a nach b, Hoehe faellt unregelmaessig
function stumpf(m, ax, az, bx, bz, h0, h1, o = RUSSIG, d = 0.24) { const L = hypot(bx - ax, bz - az), n = max(2, round(L / 0.3)); m.at(ax, 0, az, Math.atan2(az - bz, bx - ax), m => { for (let i = 0; i < n; i++) { const t = i / n, h = (h0 + (h1 - h0) * t) * (0.7 + 0.6 * m.rnd()), e = 0.05 * (m.rnd() - 0.5); m.box((i + 0.5) * L / n, -0.1, e, L / n + 0.02, h + 0.1, d + 0.06 * m.rnd(), { ...o, c: dim(o.c, 0.8 + 0.4 * m.rnd()), taper: 0.02 }); if (m.rnd() < 0.4) m.blob((i + 0.5) * L / n, 0.05, e + (m.rnd() > 0.5 ? 0.28 : -0.28), 0.08 + 0.05 * m.rnd(), { ...RUSSIG, nu: 6, nv: 4, noise: 0.25 }); } }); }
// gestuerzte Sparren: ein Ende liegt auf der Mauer, das andere in der Asche
const sparren = (m, L) => { for (const [ax, ay, az, bx, by, bz, t = 0.13] of L) { m.beam(ax, ay, az, bx, by, bz, t, KOHLE); m.beam(ax + (bx - ax) * 0.3, ay + (by - ay) * 0.3 + t * 0.5, az + (bz - az) * 0.3, ax + (bx - ax) * 0.55, ay + (by - ay) * 0.55 + t * 0.5, az + (bz - az) * 0.55, 0.05, { ...GLANZ, open: true }); } };
const scherben = (m, x, z, n, r = 0.5) => { for (let i = 0; i < n; i++) { const a = m.rnd() * 6.28, q = r * Math.sqrt(m.rnd()); m.push(); m.move(x + sin(a) * q, 0.08 + 0.12 * (1 - q / r), z + cos(a) * q); m.rotY(m.rnd() * 6); m.rotX(0.5 * (m.rnd() - 0.3)); m.box(0, 0, 0, 0.17, 0.03, 0.22, { c: dim(m.rnd() > 0.6 ? P.tileDark : lin('#4c3831'), 0.8 + 0.4 * m.rnd()), lay: LAY.PLAIN }); m.pop(); } }; // Dachziegel vom Nachbarn
// Haus am Weg in »Die Stufe«. Vom Kind vor der Tuer aus liegt +x links.
// Der alte Ausbruch zieht durch die ganze Platte, bis zur eingelaufenen Kante.
function tuerstufe(m, pfosten) {
  const rand = [[0.065, -1.98], [0.052, -1.29], [1.316, -1.29], [1.322, -1.65], [1.165, -1.71], [1.102, -1.83], [0.93, -1.97]];
  const stein = { c: lin('#b7ac97'), lay: LAY.ROCK }, bruch = { ...stein, c: lin('#c3b598') };
  const mitte = V(0.69, 0.222, -1.63);
  const uv = p => [p.x * 0.68, p.z * 0.68];
  const a = rand.map(([x, z], i) => V(x, i === 4 ? 0.112 : 0.178, z));
  const b = rand.map(([x, z]) => V(0.69 + (x - 0.69) * 0.95, 0.224, -1.63 + (z + 1.63) * 0.91));
  for (let i = 0; i < rand.length; i++) {
    const j = (i + 1) % rand.length, kerbe = i >= 3 && i <= 5;
    m.quad(V(a[i].x, -0.07, a[i].z), V(a[j].x, -0.07, a[j].z), a[j], a[i],
      kerbe ? bruch : { ...stein, c: dim(stein.c, 0.68) });
    m.quad(a[i], a[j], b[j], b[i], kerbe ? bruch : stein);
    m.tri(mitte, b[i], b[j], uv(mitte), uv(b[i]), uv(b[j]), stein);
  }
  // Unteres Tuereisen. Vom Fluegel blieb nur das herabgeknickte Band am Kloben.
  const [x, y, z] = pfosten, t = 0.76 / y, X = x * t + 0.075, Z = -1.42 + (z + 1.42) * t - 0.102;
  m.box(X - 0.061, 0.685, Z, 0.144, 0.13, 0.055, EISEN);
  m.cyl(X + 0.03, 0.68, Z, 0.041, 0.041, 0.17, 7, EISEN);
  m.at(X + 0.03, 0.755, Z, -0.08, m => {
    m.rotZ(-1.12);
    m.box(0.224, -0.039, 0, 0.45, 0.078, 0.032, { ...EISEN, skip: '' });
    for (const x of [0.1, 0.35]) m.box(x, -0.016, -0.019, 0.026, 0.032, 0.02, { ...EISEN, c: dim(P.iron, 1.65) });
  });
}
// Offene, verrusste Feuerstelle mit einem kleinen Backsteinbogen.
function feuerstelle(m) {
  const asche = { c: lin('#211e1a'), lay: LAY.ROCK };
  m.box(0.35, -0.1, -0.76, 1.25, 1.25, 0.53, ZR);
  m.box(0.35, 0.05, -0.23, 1.08, 0.1, 0.63, asche);
  m.box(0.35, 0.12, -0.49, 0.8, 0.78, 0.02, asche);
  for (const x of [-0.1625, 0.8625]) m.box(x, -0.1, -0.285, 0.225, 1.25, 0.42, ZR);
  const arc = bogen(0.4, 0.3, 4).map(([a, b]) => [0.35 + a, 0.55 + b]);
  for (let i = 1; i < arc.length; i++) {
    const [x, y] = arc[i - 1], [X, Y] = arc[i];
    fl(m, [[X, Y], [x, y], [x, 1.15], [X, 1.15]], -0.075, { ...ZR, c: dim(P.brick, abs(x - 0.35) < 0.23 ? 0.44 : 0.61) });
    q4(m, X, Y, -0.49, x, y, -0.49, x, y, -0.075, X, Y, -0.075, asche);
    m.beam(x, y, -0.064, X, Y, -0.064, 0.086, { c: dim(P.brick, i % 3 === 1 ? 0.48 : 0.92), lay: LAY.PLAIN, tw: 0.11 });
  }
  for (const x of [-0.05, 0.75]) m.box(x, 0.14, -0.066, 0.086, 0.434, 0.11, ZR);
  m.beam(0.07, 0.17, -0.27, 0.62, 0.165, -0.12, 0.066, KOHLE);
  m.beam(0.22, 0.173, -0.045, 0.42, 0.236, -0.32, 0.067, GLANZ);
}
function brandstatt(m, v) {
  m.seed += v * 17; brandboden(m);
  if (v === 0) { // Schornstein: der Herd steht noch, das Haus nicht mehr
    stumpf(m, -1.6, 1.5, 1.5, 1.55, 0.45, 0.2); stumpf(m, -1.6, -1.5, -1.6, 1.5, 0.6, 0.35); stumpf(m, 1.55, -1.4, 1.5, 0.2, 0.3, 0.12); feuerstelle(m); m.box(0.35, 1.15, -0.6, 1.36, 0.08, 1.02, { ...ZR, c: dim(ZR.c, 0.7) }); m.box(0.35, 1.23, -0.68, 0.95, 1.0, 0.72, { ...ZR, taper: 0.14 }); m.push(); m.move(0.35, 2.2, -0.68); m.rotZ(0.035); m.box(0, 0, 0, 0.62, 2.0, 0.46, ZR); m.box(-0.14, 2.0, 0, 0.3, 0.35, 0.44, ZR); m.box(0.2, 2.0, 0.08, 0.16, 0.14, 0.26, ZR); m.box(0, 1.3, 0, 0.7, 0.1, 0.54, { ...ZR, c: dim(ZR.c, 0.75) }); m.pop();
    m.cyl(-0.15, 0.1, 0.35, 0.16, 0.2, 0.24, 8, { ...EISEN, skip: 't', bottom: true }); sparren(m, [[-1.55, 0.5, 0.4, 0.6, 0.12, 1.2], [-1.5, 0.45, -0.6, -0.1, 0.15, 0.7], [1.5, 0.3, 0.9, -0.6, 0.12, 0.2, 0.16]]); scherben(m, 1.0, 0.9, 9); m.anchor('smoke', -0.6, 0.35, 0.8, { s: 0.5 }); }
  else if (v === 1) { // Kellerloch: Gewoelbe eingestuerzt, Treppe ins Dunkle
    const h = 1.15; for (let r = 0; r < 4; r++) m.at(0, 0, 0, r * PI / 2, m => { stumpf(m, -h - 0.1, h + 0.12, h + 0.1, h + 0.12, r === 2 ? 0.55 : 0.3, r === 1 ? 0.6 : 0.25, r & 1 ? ZR : RUSSIG, 0.3); q4(m, -h * 0.9, 0.115, -h * 0.72, h * 0.9, 0.115, -h * 0.72, h, 0.32, -h, -h, 0.32, -h, { ...ZR, c: dim(ZR.c, 0.5), ao: 0.4 }); }); m.quad(V(-h, 0.112, h), V(h, 0.112, h), V(h, 0.112, -h), V(-h, 0.112, -h), { c: lin('#0c0b0a'), noAO: true }); for (let i = 0; i < 4; i++) kiste(m, 0.35, 1.0, 0.1, 0.34 - i * 0.055, 0.75 - i * 0.26, 1.0 - i * 0.26, { ...GRANIT, c: dim(GRANIT.c, 0.62 - i * 0.13) });
    m.at(-0.45, 0, -0.35, 0.4, m => { const B = bogen(0.6, 0.42, 3); for (let i = 0; i < 3; i++) m.beam(B[i][0], 0.1 + B[i][1], 0, B[i + 1][0], 0.1 + B[i + 1][1], 0, 0.2, { ...ZR, tw: 0.5 }); }); sparren(m, [[-1.5, 0.35, -0.9, 0.9, 0.22, 1.2, 0.16], [-1.2, 0.3, 1.4, -0.3, 0.3, -1.5], [1.6, 0.3, -1.1, -0.2, 0.18, 0.1]]); scherben(m, -0.9, 0.4, 7, 0.4); }
  else if (v === 2) { // Staender: das Gerippe eines Fachwerkhauses
    stumpf(m, -1.55, 1.5, 1.5, 1.5, 0.28, 0.2);
    stumpf(m, -1.55, -1.5, 0.055, -1.5, 0.3, 0.25);
    m.box(1.412, -0.08, -1.436, 0.255, 0.32, 0.3, { ...RUSSIG, taper: 0.024 });
    const S0 = [[-1.45, 1.42, 1.9], [-1.45, 0, 2.3], [-1.45, -1.42, 2.75], [0, -1.42, 2.5], [1.38, -1.42, 1.35], [1.4, 1.3, 0.75], [0.1, 1.42, 1.1]]
      .map(([x, z, y]) => {
        const a = 0.14 * (m.rnd() - 0.5), b = 0.14 * (m.rnd() - 0.5);
        m.beam(x, 0.2, z, x + a, y, z + b, 0.19, KOHLE);
        brandbruch(m, x + a, y - 0.018, z + b, 0.133, 0.2 + 0.2 * m.rnd(), 4);
        return [x + a, y, z + b];
      });
    tuerstufe(m, S0[3]);
    m.beam(-1.45, 0.26, 1.42, -1.45, 0.26, -1.42, 0.2, KOHLE); m.beam(S0[0][0], 1.55, 1.42, S0[2][0], 1.62, -1.42, 0.17, KOHLE); m.beam(-1.45, 1.6, -1.42, 0.05, 1.5, -1.42, 0.17, KOHLE); m.beam(-1.45, 0.35, -0.1, -1.45, 1.5, -1.3, 0.13, KOHLE); m.beam(-1.3, 0.4, -1.42, -0.1, 1.45, -1.42, 0.13, KOHLE); m.box(-1.45, 0.35, 0.75, 0.13, 0.85, 1.05, { c: lin('#6f6250'), lay: LAY.PLASTER, taper: 0.01 }); // ein Gefach steht noch
    sparren(m, [[0.05, 1.5, -1.4, 1.1, 0.12, 0.4, 0.15], [1.35, 1.0, -1.4, -0.4, 0.15, 0.9, 0.15], [-1.4, 1.5, 0.4, 0.5, 0.14, 0.2, 0.15], [-0.9, 0.16, 1.1, 1.2, 0.2, 0.9], [0.4, 0.18, -0.6, 1.5, 0.32, 1.1]]); scherben(m, 0.6, -0.4, 8); m.anchor('smoke', 0.4, 0.35, 0, { s: 0.5 }); }
  else { // Asche: nur noch Umriss, Hausrat und ein Rad
    stumpf(m, -1.5, -1.5, 1.4, -1.45, 0.24, 0.1); stumpf(m, -1.5, -1.4, -1.45, 1.2, 0.2, 0.08); m.beam(-1.3, 0.12, 1.4, 1.3, 0.1, 1.45, 0.17, KOHLE); sparren(m, [[-0.9, 0.12, -0.8, 0.9, 0.16, -0.3], [0.2, 0.12, 0.9, 1.4, 0.3, -0.5]]); m.push(); m.move(-0.5, 0.17, 0.45); m.rotX(-PI / 2 + 0.25); m.wheel(0, 0, 0, 0.38, { c: KOHLE.c }); m.pop(); m.cyl(0.85, 0.02, 0.75, 0.2, 0.26, 0.32, 9, { ...EISEN, skip: 't' }); for (const [x, z, r] of [[0.3, 0.2, 0.2], [0.45, 0.35, 0.18]]) m.cyl(x, 0.12, z, r, r, 0.035, 10, { ...EISEN, skip: 't' }); scherben(m, -0.6, -0.7, 8); m.blob(0.1, 0.05, -0.3, 0.55, { c: lin('#837d75'), lay: LAY.SOIL, noAO: true, half: true, nu: 9, nv: 4, sq: 0.4, noise: 0.3 }); m.anchor('smoke', 0.1, 0.35, -0.3, { s: 0.6 }); }
  altern(m, 0.95);
}
// gleichmaessige Strebenreihe, an den Enden eingerueckt
const reihe = (m, h, n, w, T, d) => { for (let i = 0; i <= n; i++) strebe(m, -h + i * 2 * h / n + (i ? (i < n ? 0 : -w * 0.58) : w * 0.58), w, T, d); };
const johannes = vacant(m => {
  const X = 2.65, A = -5.6, B = 5.6, T = 5.0; for (const [x, r] of [[X, O], [-X, W]]) seite(m, x, 0, r, m => { sockel(m, B); mauer(m, -B, B, 0, T, 0, RAUTE); band(m, -B, B, T - 0.4, T - 0.22, 0, 0.05); for (let i = 0; i < 5; i++) spitzfenster(m, -B + (i + 0.5) * 2 * B / 5, 1.5, 0.85, 2.7, 0, { pfosten: 1, rand: 0.09 }); reihe(m, B, 5, 0.42, T - 0.6, 0.3); });
  for (const [z, r] of [[A, N], [B, S]]) seite(m, 0, z, r, m => { sockel(m, X); mauer(m, -X, X, 0, T, 0, RAUTE); if (r === N) spitzfenster(m, 0, 1.4, 1.3, 3.2, 0, { pfosten: 2, rand: 0.1 }); else { portal(m, 0, 1.1, 2.1, 0); for (const s of [-1.7, 1.7]) spitzfenster(m, s, 1.5, 0.6, 2.6, 0); } giebel(m, 2 * X, T, 4.4, 3, { f: 1 }); }); dach(m, 'z', A + 0.42, B - 0.42, 0, 2 * X, T, 4.4);
  m.at(0, 0, -1.4, 0, m => { m.cyl(0, 8.8, 0, 0.42, 0.42, 1.5, 8, { ...HOLZ, flat: true, skip: 't' }); m.cone(0, 10.3, 0, 0.6, 2.4, 8, { ...PFANNE, flat: true }); knauf(m, 0, 12.6, 0, 1.2, GOLD); }); altern(m);
});
const rathaus = vacant(m => { // fuenf Spitzboegen zum Markt, Ecktuermchen: der Palast im Kleinen
  const X = 2.25, Z = 2.75, T = 4.9; for (const [x, r] of [[X, O], [-X, W]]) seite(m, x, 0, r, m => { sockel(m, Z, 0.5, 0.12); front(m, -Z, Z, 3, { T, y1: 2.1 }); });
  for (const [z, r] of [[-Z, N], [Z, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.5, 0.12); if (r === S) { blenden(m, -X, X, 0, 2.2, 5, 0, { p: 0.28, t: 0.4, hb: 0.6, grund: ALT, f: (m, x, yk, q, hb, i) => (i === 2 ? portal(m, x, q * 1.2, 1.4, -0.4) : 0) }); blenden(m, -X, X, 2.2, T, 5, 0, { yb: 2.6, st: RAUTE, grund: PUTZ, f: (m, x, yk, q) => spitzfenster(m, x, 2.85, q * 1.1, 1.35, -0.15) }); } else front(m, -X, X, 3, { T, y1: 2.2 }); giebel(m, 2 * X, T, 3.6, 3, { f: 1 }); });
  for (const s of [-1, 1]) tuermchen(m, s * X, Z, 0.34, 3.6, 6.3, 1.4, { baender: [[6.1, 0.12]] }); dach(m, 'z', -Z + 0.42, Z - 0.42, 0, 2 * X, T, 3.6); m.cyl(0, 8.0, 0, 0.34, 0.34, 1.2, 8, { ...HOLZ, flat: true, skip: 't' }); m.cone(0, 9.2, 0, 0.5, 1.7, 8, { ...PFANNE, flat: true }); knauf(m, 0, 10.8, 0, 1.0); schlot(m, 1.0, 6.6, -1.4, 2.3); altern(m);
});
function karwan(m) { // langer Wagenschuppen, grosse Tore nach Westen und Norden
  const X = 3.2, Z = 7.2, T = 3.6; seite(m, -X, 0, W, m => { sockel(m, Z, 0.4, 0.1); mauer(m, -Z, Z, 0, T, 0); for (let i = 0; i < 5; i++) portal(m, -Z + (i + 0.5) * 2 * Z / 5, 1.7, 2.35, 0, { offen: i === 1 || i === 3 }); band(m, -Z, Z, 2.95, 3.08, 0, 0.05); for (let i = 0; i < 10; i++) schlitz(m, -Z + (i + 0.5) * 2 * Z / 10, 3.15, 0.26, 0, 0.16); });
  seite(m, X, 0, O, m => { sockel(m, Z, 0.7, 0.14); front(m, -Z, Z, 7, { T, y1: 1.0, y2: 2.95, ohne: [0, 1, 2, 3, 4, 5, 6], f: (m, x) => schlitz(m, x, 1.6, 0.6, -0.18) }); }); for (const [z, r] of [[-Z, N], [Z, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.5, 0.1); mauer(m, -X, X, 0, T, 0, RAUTE); if (r === N) portal(m, 0, 1.7, 2.35, 0); for (const s of r === N ? [-2.1, 2.1] : [-1.6, 0, 1.6]) spitzfenster(m, s, 1.5, 0.45, 1.2, 0); giebel(m, 2 * X, T, 4.0, 3, { f: 1 }); });
  dach(m, 'z', -Z + 0.42, Z - 0.42, 0, 2 * X, T, 4.0, { st: PFANNE2, sag: 0.18 }); for (const z of [-4.4, -1.4, 1.6, 4.6]) gaubeAuf(m, -X, z, W, T, 4 / X); altern(m);
}
function speicher(m) { // vier Boeden, Ladeluken in der Giebelachse
  const X = 2.2, Z = 5.65, T = 5.6; for (const [x, r] of [[X, O], [-X, W]]) seite(m, x, 0, r, m => { sockel(m, Z, 0.7, 0.14); mauer(m, -Z, Z, 0, T, 0); band(m, -Z, Z, T - 0.14, T, 0, 0.08, ALT); for (let j = 0; j < 3; j++) for (let i = 0; i < 8; i++) schlitz(m, -Z + (i + 0.5) * Z / 4, 1.5 + j * 1.35, 0.34, 0, 0.26); reihe(m, Z, 4, 0.42, 3.4, 0.22); });
  for (const [z, r] of [[-Z, N], [Z, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.7, 0.12); mauer(m, -X, X, 0, T, 0, RAUTE); portal(m, 0, 1.1, 1.8, 0); for (const y of [2.6, 4.0]) { kiste(m, -0.42, 0.42, y, y + 0.95, 0, 0.05, { c: P.oak, lay: LAY.PLANKS }, 'n'); kiste(m, -0.55, 0.55, y - 0.12, y, 0, 0.2, BALKEN, 'n'); for (const s of [-1.4, 1.4]) schlitz(m, s, y + 0.2, 0.42, 0, 0.26); } giebel(m, 2 * X, T, 4.2, 2); m.beam(0, T + 3.1, 0, 0, T + 3.1, 0.75, 0.16, BALKEN); stab(m, 0, T + 3.0, 0.65, 0, 3.6, 0.65, 0.03, { c: P.linen, lay: LAY.TIMBER }); });
  dach(m, 'z', -Z + 0.42, Z - 0.42, 0, 2 * X, T, 4.2, { st: PFANNE2, sag: 0.17 }); for (const e of [0.45, 1.15]) for (const z of [-3.6, -1.2, 1.2, 3.6]) for (const s of [-1, 1]) gaubeAuf(m, s * X, z, s > 0 ? O : W, T, 4.2 / X, e, 0.5, 0.34); altern(m);
}
function lorenz(m) {
  const X = 2.05, B = 3.65, T = 3.7; for (const [x, r] of [[X, O], [-X, W]]) seite(m, x, 0, r, m => { sockel(m, B, 0.6, 0.12); mauer(m, -B, B, 0, T, 0); band(m, -B, B, T - 0.34, T - 0.2, 0, 0.05); for (let i = 0; i < 4; i++) spitzfenster(m, -B + (i + 0.5) * B / 2, 1.3, 0.55, 1.75, 0, { pfosten: 1 }); reihe(m, B, 4, 0.36, T - 0.5, 0.26); });
  for (const [z, r] of [[-B, N], [B, S]]) seite(m, 0, z, r, m => { sockel(m, X, 0.6, 0.12); mauer(m, -X, X, 0, T, 0, RAUTE); if (r === S) { portal(m, 0, 0.85, 1.75, 0); for (const s of [-1.35, 1.35]) spitzfenster(m, s, 1.4, 0.4, 1.4, 0); } else spitzfenster(m, 0, 1.2, 0.9, 2.1, 0, { pfosten: 1 }); giebel(m, 2 * X, T, 3.3, 2, { f: 1 }); }); dach(m, 'z', -B + 0.42, B - 0.42, 0, 2 * X, T, 3.3); m.at(0, 0, 2.2, 0, m => { m.box(0, 6.6, 0, 0.55, 0.9, 0.55, HOLZ); m.cone(0, 7.5, 0, 0.5, 1.5, 4, { ...PFANNE, flat: true, a0: PI / 4, a1: PI / 4 + 2 * PI }); knauf(m, 0, 8.95, 0, 0.9); }); altern(m);
}

// ---------- 9. Was Plauen hereinschaffen liess: Wagen, Vorraete, Notlager, Vieh ----------
const T = { wolle: ['#8a7d68', '#6e6455', '#b5a88c', '#5a5247', '#7d7059'].map(lin), bunt: ['#73403a', '#47535f', '#82754c', '#5a4632'].map(lin), leinen: lin('#a89d82'), plane: lin('#857a60') };
const TUCH = (c, k = 1) => ({ c: dim(c, k), lay: LAY.CLOTH }), aus = (m, L) => L[m.rnd() * L.length | 0], KORB = { c: lin('#8a7450'), lay: LAY.WICKER }, HAUT = lin('#a87f64');
// zertretener Boden: kein Teller, sondern ein ausgefranster Fleck mit Buckeln und nassen Stellen, bleibt in der Grundflaeche hx, hz
function boden(m, hx, hz, nass = 0) {
  const n = 26, f1 = m.rnd() * 6, f2 = m.rnd() * 6, g = (c, k) => ({ c: dim(c, k), lay: LAY.SOIL, noAO: true }), R = [0, 0.42, 0.74, 1], P0 = R.map((r, j) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, e = j === 3 ? 0.87 + 0.08 * sin(3 * a + f1) + 0.05 * sin(7 * a + f2) + 0.05 * m.rnd() : r * (0.9 + 0.2 * m.rnd()), c = cos(a), s = sin(a), q = 1 / max(abs(c), abs(s)) ** 0.62; return V(max(-hx, min(hx, s * q * e * hx)), j === 3 ? 0.006 : 0.03 + 0.035 * m.rnd(), max(-hz, min(hz, c * q * e * hz))); }));
  for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) { const b = (i + 1) % n, t = vnoise(P0[j][i].x * 0.9 + 20, P0[j][i].z * 0.9 + 20, 51), o = g(t > 0.52 - nass * 0.2 ? P.mud : P.dirt, (0.85 + 0.3 * m.rnd()) * (j === 2 ? 1.12 : 1)); if (!j) { m.tri3(V(0, 0.05, 0), P0[1][i], P0[1][b], o); continue; } m.quad(P0[j + 1][i], P0[j + 1][b], P0[j][b], P0[j][i], o); }
}
const halme = (m, x, z, r, n) => { for (let i = 0; i < n; i++) { const a = m.rnd() * 6.28, q = r * Math.sqrt(m.rnd()), b = m.rnd() * 3.1, l = 0.1 + 0.14 * m.rnd(), X = x + sin(a) * q, Z = z + cos(a) * q; m.quad(V(X - cos(b) * l, 0.075, Z + sin(b) * l), V(X + cos(b) * l, 0.075, Z - sin(b) * l), V(X + cos(b) * l - 0.036 * sin(b), 0.085, Z - sin(b) * l - 0.036 * cos(b)), V(X - cos(b) * l - 0.036 * sin(b), 0.085, Z + sin(b) * l - 0.036 * cos(b)), { c: dim(P.hay, 0.7 + 0.35 * m.rnd()), lay: LAY.STRAW, noAO: true }); } };
// weicher Schlauch aus Ellipsen: Ringe [x, y, z, halbe Breite, halbe Hoehe]. laengs: Achse z (Tiere, Liegende), sonst Achse y (Sitzende; Ring = [x, y, z, rx, rz])
function schlauch(m, R, o, laengs = true, seg = 7) {
  const p = (r, i) => { const a = 2 * PI * i / seg; return laengs ? V(r[0] + cos(a) * r[3], r[1] + sin(a) * r[4], r[2]) : V(r[0] + sin(a) * r[3], r[1], r[2] + cos(a) * r[4]); }, nn = (r, i) => { const a = 2 * PI * i / seg; return laengs ? V(cos(a) / max(r[3], 0.02), sin(a) / max(r[4], 0.02), 0).normalize() : V(sin(a) / max(r[3], 0.02), 0, cos(a) / max(r[4], 0.02)).normalize(); }, s = 1 / LAY_SCALE[o.lay];
  for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < seg; i++) { const A = R[j], B = R[j + 1], a = p(A, i), b = p(A, i + 1), c = p(B, i + 1), d = p(B, i), u = [[i * 0.12, j * 0.15], [(i + 1) * 0.12, j * 0.15], [(i + 1) * 0.12, (j + 1) * 0.15], [i * 0.12, (j + 1) * 0.15]].map(q => [q[0] * s * 2, q[1] * s * 2]), na = nn(A, i), nb = nn(A, i + 1), nc = nn(B, i + 1), nd = nn(B, i); m.tri(a, b, c, u[0], u[1], u[2], o, na, nb, nc); m.tri(a, c, d, u[0], u[2], u[3], o, na, nc, nd); }
  const deck = (r, um) => { const c = V(r[0], r[1], r[2]); for (let i = 0; i < seg; i++) um ? m.tri3(c, p(r, i + 1), p(r, i), o) : m.tri3(c, p(r, i), p(r, i + 1), o); }; deck(R[0], true); deck(R[R.length - 1], false);
}
// durchhaengendes Tuch zwischen vier Punkten, von beiden Seiten zu sehen
function tuch(m, a, b, c, d, haengt, o, n = 4) { const L = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), G = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n, v = j / n, p = L(L(a, b, u), L(d, c, u), v), k = haengt * 4 * (u * (1 - u) + v * (1 - v)) / 2; G.push(V(p[0], p[1] - k - 0.02 * m.rnd(), p[2])); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = [j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i].map(k => G[k]), w = { ...o, c: dim(o.c, 0.88 + 0.2 * m.rnd()), noAO: true }; m.quad(...q, w); m.quad(q[1], q[0], q[3], q[2], { ...w, c: dim(w.c, 0.7) }); } }
const stange = (m, x, z, h, a = 0, b = 0) => m.beam(x, -0.1, z, x + a, h, z + b, 0.055, { ...BALKEN, c: P.wood });
const sack = (m, x, y, z, s = 0.17, liegt = false) => { const c = TUCH(aus(m, [T.leinen, lin('#a1957b'), lin('#9a8b6c')]), 0.85 + 0.2 * m.rnd()); m.push(); m.move(x, y, z); m.rotY(m.rnd() * 6); if (liegt) { m.move(0, s * 0.75, 0); schlauch(m, [[0, 0, -s * 1.45, s * 0.25, s * 0.2], [0, 0, -s * 1.1, s * 0.85, s * 0.62], [0, 0.01, 0, s, s * 0.75], [0, 0, s * 1.1, s * 0.85, s * 0.62], [0, 0, s * 1.35, s * 0.4, s * 0.35]], c, true, 6); } else schlauch(m, [[0, 0, 0, s * 0.85, s * 0.75], [0, s * 0.6, 0, s, s * 0.9], [0, s * 1.5, 0.01, s * 0.72, s * 0.66], [0, s * 1.85, 0.01, s * 0.24, s * 0.22], [0, s * 2.15, 0.02, s * 0.36, s * 0.3]], c, false, 6); m.pop(); };
const fass = (m, x, y, z, r = 0.17, h = 0.42) => { const c = { c: dim(P.wood, 0.75 + 0.35 * m.rnd()), lay: LAY.PLANKS }; m.cyl(x, y, z, r * 0.82, r, h / 2, 8, { ...c, skip: 't' }); m.cyl(x, y + h / 2, z, r, r * 0.82, h / 2, 8, c); for (const k of [0.16, 0.76]) m.cyl(x, y + h * k, z, r * 0.97, r * 0.97, 0.035, 8, { ...EISEN, skip: 't' }); };
const truhe = (m, x, y, z, ry = 0, w = 0.62) => m.at(x, y, z, ry, m => { const c = { c: dim(aus(m, [P.wood, P.oakLight]), 0.85 + 0.25 * m.rnd()), lay: LAY.PLANKS }; m.box(0, 0, 0, w, 0.25, 0.33, c); m.box(0, 0.25, 0, w + 0.03, 0.07, 0.36, { ...c, c: dim(c.c, 0.85), taper: 0.02 }); for (const s of [-0.3, 0.3]) kiste(m, w * s - 0.02, w * s + 0.02, 0, 0.325, 0.17, 0.185, EISEN, 'bn'); });
const korb = (m, x, y, z, r = 0.17, inhalt) => { m.cyl(x, y, z, r * 0.75, r, r * 1.1, 8, { ...KORB, skip: 't' }); m.cyl(x, y + r * 1.02, z, r * 1.05, r * 1.05, 0.03, 8, { ...KORB, topO: { c: dim(P.dirt, 0.7), lay: LAY.PLAIN } }); if (inhalt) for (let i = 0; i < 4; i++) m.blob(x + sin(i * 1.7) * r * 0.45, y + r * 1.12, z + cos(i * 1.7) * r * 0.45, r * 0.42, { c: dim(inhalt, 0.85 + 0.3 * m.rnd()), lay: LAY.PLAIN, nu: 5, nv: 3, noise: 0.12 }); };
const buendel = (m, x, y, z, s = 0.17) => { const c = TUCH(aus(m, m.rnd() > 0.65 ? T.bunt : T.wolle), 0.95); m.blob(x, y + s * 0.72, z, s, { ...c, nu: 7, nv: 4, sq: 0.78, noise: 0.16 }); m.blob(x + s * 0.1, y + s * 1.5, z, s * 0.3, { ...c, c: dim(c.c, 0.8), nu: 5, nv: 3, sq: 0.7, noise: 0.25 }); };
const federbett = (m, x, y, z, ry, l = 0.8, w = 0.5) => m.at(x, y, z, ry, m => { schlauch(m, [[0, 0.09, -l / 2, w * 0.38, 0.05], [0, 0.1, -l * 0.36, w * 0.5, 0.1], [0, 0.11, 0, w * 0.46, 0.085], [0, 0.1, l * 0.36, w * 0.5, 0.1], [0, 0.09, l / 2, w * 0.38, 0.05]], TUCH(T.leinen, 0.95), true, 8); for (const s of [-0.22, 0.22]) kiste(m, -w * 0.44, w * 0.44, 0.17, 0.2, s * l - 0.03, s * l + 0.03, TUCH(aus(m, T.bunt)), 'b'); });
function rad(m, x, y, z, r = 0.33, ry = 0) { m.push(); m.move(x, y, z); m.rotY(ry); const n = 10, t = 0.035, q = 0.055, c = { c: dim(P.oakLight, 0.9), lay: LAY.TIMBER }; for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n, p = (w, k, d) => V(cos(w) * k, sin(w) * k, d), R = r, I = r - q; m.quad(p(a, I, t), p(a, R, t), p(b, R, t), p(b, I, t), c); m.quad(p(a, R, -t), p(a, I, -t), p(b, I, -t), p(b, R, -t), c); m.quad(p(a, R, t), p(a, R, -t), p(b, R, -t), p(b, R, t), { ...c, c: dim(P.iron, 1.1) }); m.quad(p(a, I, -t), p(a, I, t), p(b, I, t), p(b, I, -t), c); if (i % 2 === 0) stab(m, 0, 0, 0, cos(a) * I, sin(a) * I, 0, 0.04, c); } m.rotX(PI / 2); m.cyl(0, -0.08, 0, 0.055, 0.05, 0.16, 6, { ...c, bottom: true }); m.pop(); }
// Fahrgestell eines Wagens, Laenge entlang z, Deichsel nach +z. Ladeflaeche auf 0,5
function gestell(m, l = 2.2, w = 0.84) { const c = { ...BALKEN, c: P.oakLight }; for (const s of [-1, 1]) { rad(m, s * (w / 2 + 0.13), 0.36, -l * 0.3, 0.36, PI / 2); rad(m, s * (w / 2 + 0.13), 0.3, l * 0.32, 0.3, PI / 2); m.beam(s * w * 0.4, 0.45, -l / 2, s * w * 0.4, 0.45, l / 2, 0.08, c); } m.beam(-w / 2 - 0.2, 0.36, -l * 0.3, w / 2 + 0.2, 0.36, -l * 0.3, 0.09, c); m.beam(-w / 2 - 0.2, 0.3, l * 0.32, w / 2 + 0.2, 0.3, l * 0.32, 0.09, c); m.beam(0, 0.34, l * 0.3, 0.12, 0.07, l / 2 + 0.72, 0.075, c); m.beam(-0.24, 0.12, l / 2 + 0.52, 0.42, 0.12, l / 2 + 0.56, 0.055, c); for (let i = 0; i < 6; i++) { const z = -l / 2 + (i + 0.5) * l / 6; kiste(m, -w / 2, w / 2, 0.48, 0.52, z - l / 12 + 0.008, z + l / 12 - 0.008, { c: dim(P.woodGrey, 0.75 + 0.35 * m.rnd()), lay: LAY.PLANKS }, '.'); } }
function leitern(m, l = 2.2, w = 0.84) { const c = { ...BALKEN, c: P.wood }; for (const s of [-1, 1]) { const x0 = s * w / 2, x1 = s * (w / 2 + 0.2); m.beam(x0, 0.54, -l / 2 - 0.05, x0, 0.54, l / 2 + 0.05, 0.06, c); m.beam(x1, 1.02, -l / 2 - 0.12, x1, 1.0, l / 2 + 0.12, 0.06, c); for (let i = 0; i <= 8; i++) { const z = -l / 2 + l * i / 8; stab(m, x0, 0.54, z, x1, 1.01, z, 0.035, c); } } }
function wagen(m, v) {
  m.seed += v * 53; boden(m, 1.45, 1.95);
  if (v === 0) m.at(0, 0, -0.35, 0.05, m => { // Leiterwagen, hoch beladen
    gestell(m); leitern(m); truhe(m, -0.12, 0.52, -0.75, 0.1); truhe(m, 0.05, 0.52, 0.72, PI / 2 + 0.1, 0.55); for (const [x, y, z, q] of [[-0.25, 0.52, -0.25, 0], [0.2, 0.52, -0.2, 0], [-0.2, 0.52, 0.25, 0], [0.24, 0.52, 0.22, 1]]) sack(m, x, y, z, 0.17, !!q); federbett(m, 0, 0.87, -0.35, 0.15, 1.0, 0.72); federbett(m, 0.05, 1.03, -0.2, -0.3, 0.8, 0.6); buendel(m, -0.2, 0.86, 0.55); buendel(m, 0.22, 0.85, 0.62, 0.14); korb(m, 0.05, 1.2, -0.55, 0.13);
    m.push(); m.move(0.12, 1.22, 0.12); m.rotZ(2.7); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) stab(m, a * 0.12, 0, b * 0.12, a * 0.15, -0.28, b * 0.15, 0.035, HOLZ); m.box(0, 0, 0, 0.32, 0.04, 0.32, { ...HOLZ, skip: '.' }); m.pop(); // der Schemel, Beine nach oben
    for (const z of [-0.6, 0.25]) { stab(m, -0.62, 1.0, z, 0, 1.22, z, 0.025, TUCH(T.leinen)); stab(m, 0, 1.22, z, 0.62, 1.0, z, 0.025, TUCH(T.leinen)); } });
  else if (v === 1) m.at(0, 0, -0.35, -0.06, m => { // Planwagen, hinten offen
    const l = 2.2, w = 0.84, n = 6, k = 4, B = (i, t) => { const a = PI * i / n, q = 0.1 * sin(PI * ((t * k) % 1)); return V(cos(a) * (w / 2 + 0.06 - q * 0.3), 0.86 + sin(a) ** 0.8 * (0.72 - q), -l / 2 + l * t - 0.02); }; gestell(m); for (const s of [-1, 1]) kiste(m, s * w / 2 - 0.025, s * w / 2 + 0.025, 0.52, 0.88, -l / 2, l / 2, { c: P.woodGrey, lay: LAY.PLANKS }, '.');
    for (let j = 0; j < k * 2; j++) for (let i = 0; i < n; i++) { const a = B(i, j / (k * 2)), b = B(i + 1, j / (k * 2)), c = B(i + 1, (j + 1) / (k * 2)), d = B(i, (j + 1) / (k * 2)), o = { ...TUCH(T.plane, 0.92 + 0.16 * m.rnd() - (i === 0 || i === n - 1 ? 0.1 : 0)) }; m.quad(a, b, c, d, o); m.quad(b, a, d, c, { ...o, c: dim(o.c, 0.55) }); }
    fass(m, -0.18, 0.52, -0.85); fass(m, 0.2, 0.52, -0.8, 0.16, 0.4); sack(m, 0.0, 0.92, -0.8, 0.14, true); truhe(m, 0, 0.52, -0.35, 0); sack(m, 0.15, 0.52, 0.9); sack(m, -0.2, 0.52, 0.85, 0.15); korb(m, 0.5, 0.05, -1.32, 0.17, lin('#7d8a52')); m.beam(-0.42, 0.62, 1.15, 0.42, 0.62, 1.15, 0.05, BALKEN); buendel(m, -0.72, 0.05, -1.2, 0.16); });
  else { // Karren, auf die Schere gekippt, halb entladen
    m.push(); m.move(-0.25, 0.4, -0.5); m.rotY(0.3); m.rotX(0.2); const c = { ...BALKEN, c: P.oakLight }; for (const s of [-1, 1]) { m.push(); rad(m, s * 0.56, 0, 0, 0.4, PI / 2); m.pop(); m.beam(s * 0.34, 0.05, -0.75, s * 0.3, 0.05, 1.7, 0.075, c); kiste(m, s * 0.42 - 0.02, s * 0.42 + 0.02, 0.1, 0.4, -0.75, 0.75, { c: P.woodGrey, lay: LAY.PLANKS }, '.'); } m.beam(-0.6, 0, 0, 0.6, 0, 0, 0.08, c); for (let i = 0; i < 5; i++) kiste(m, -0.42, 0.42, 0.08, 0.12, -0.75 + i * 0.3 + 0.01, -0.45 + i * 0.3 - 0.01, { c: dim(P.woodGrey, 0.75 + 0.35 * m.rnd()), lay: LAY.PLANKS }, '.'); sack(m, -0.18, 0.12, -0.4); sack(m, 0.17, 0.12, -0.42, 0.18); sack(m, 0, 0.12, 0.05, 0.17, true); federbett(m, 0, 0.42, -0.35, 1.4, 0.75, 0.55); m.pop();
    truhe(m, 0.85, 0.04, -0.6, 0.4); truhe(m, 0.95, 0.04, 0.2, -0.3, 0.5); fass(m, 0.8, 0.04, 0.95); fass(m, 0.45, 0.04, 1.35, 0.15, 0.38); sack(m, 1.05, 0.36, 0.2, 0.13, true); buendel(m, 0.85, 0.36, -0.6, 0.15); buendel(m, -0.95, 0.05, 1.25, 0.19); korb(m, -0.6, 0.05, 1.5, 0.16, lin('#8d6a4a')); }
  halme(m, 0.2, -0.4, 1.3, 26); altern(m);
}

// Kaeselaib, liegend; auf dem Brett in Reihen
const laib = (m, x, y, z, r = 0.13) => m.cyl(x, y, z, r, r * 0.97, 0.085, 8, { c: dim(aus(m, [lin('#b39a5e'), lin('#a98f5a'), lin('#bfa870')]), 0.85 + 0.25 * m.rnd()), lay: LAY.PLASTER });
function vorrat(m, v) {
  m.seed += v * 41; boden(m, 1.45, 1.45); const bohle = (x0, x1, z, y = 0.08) => kiste(m, x0, x1, y, y + 0.05, z - 0.14, z + 0.14, { ...HOLZ, c: dim(P.woodGrey, 0.8 + 0.3 * m.rnd()), rotUV: true }, '');
  if (v === 0) { // Roggen: Sackstapel auf Bohlen, zur Haelfte unter der Plane
    for (const z of [-0.95, -0.6, -0.25]) bohle(-1.2, 0.7, z); for (let j = 0; j < 3; j++) for (let i = 0; i < 4 - j; i++) for (let k = 0; k < 2; k++) sack(m, -1.0 + i * 0.45 + j * 0.22, 0.13 + j * 0.24, -0.85 + k * 0.5, 0.19, true); { const A = [[-1.42, 0.08, -1.42], [0.0, 0.1, -1.42]], B = [[-1.3, 0.85, -1.2], [-0.12, 0.92, -1.22]], C = [[-1.12, 1.06, -0.62], [-0.18, 1.08, -0.62]], D = [[-1.38, 0.6, 0.06], [-0.2, 0.66, 0.1]]; tuch(m, A[0], A[1], B[1], B[0], -0.02, TUCH(T.plane)); tuch(m, B[0], B[1], C[1], C[0], -0.02, TUCH(T.plane)); tuch(m, C[0], C[1], D[1], D[0], -0.03, TUCH(T.plane)); } for (const [x, z] of [[-1.3, -1.35], [-0.05, -1.35]]) m.blob(x, 0.05, z, 0.11, { c: P.rock, lay: LAY.ROCK, nu: 5, nv: 3 });
    fass(m, 1.0, 0.04, -0.7, 0.2, 0.5); fass(m, 1.05, 0.04, -0.2, 0.19, 0.48); fass(m, 0.75, 0.04, 0.25, 0.17); sack(m, -0.9, 0.05, 0.55, 0.19); sack(m, -0.5, 0.05, 0.7, 0.18); korb(m, 0.1, 0.05, 0.75, 0.2, lin('#7d5f3a')); korb(m, 0.5, 0.05, 1.0, 0.18, lin('#6d7a48')); m.cyl(-0.05, 0.05, 1.15, 0.13, 0.15, 0.14, 8, { c: P.wood, lay: LAY.PLANKS, topO: { c: lin('#8f7d54'), lay: LAY.STRAW } }); } // Metze zum Messen
  else if (v === 1) { // Kaese und Butter: Regal unter einem Leinendach
    for (const [x, z, h] of [[-1.2, -1.0, 1.35], [1.15, -1.0, 1.4], [-1.2, -0.25, 1.15], [1.15, -0.25, 1.18]]) stange(m, x, z, h); tuch(m, [-1.35, 1.1, -0.12], [1.3, 1.13, -0.12], [1.25, 1.38, -1.2], [-1.3, 1.33, -1.2], 0.06, TUCH(T.plane), 5);
    for (const y of [0.22, 0.56, 0.9]) { kiste(m, -1.05, 1.0, y, y + 0.045, -0.95, -0.55, { ...HOLZ, rotUV: true }, '.'); const n = y > 0.8 ? 5 : 6; for (let i = 0; i < n; i++) if (m.rnd() > 0.12) { laib(m, -0.88 + i * 0.34 + 0.02 * m.rnd(), y + 0.045, -0.75); if (y < 0.5 && m.rnd() > 0.4) laib(m, -0.88 + i * 0.34, y + 0.13, -0.74, 0.12); } } for (const x of [-1.05, 0, 1.0]) for (const z of [-0.93, -0.57]) stab(m, x, 0.03, z, x, 0.98, z, 0.05, BALKEN);
    for (const [x, z, r] of [[-0.95, 0.2, 0.16], [-0.6, 0.35, 0.15], [-0.85, 0.65, 0.15]]) { m.cyl(x, 0.04, z, r, r * 0.88, 0.3, 8, { c: dim(P.woodPale, 0.8 + 0.3 * m.rnd()), lay: LAY.PLANKS, topO: { c: lin('#c2ae72'), lay: LAY.PLASTER } }); m.cyl(x, 0.12, z, r * 1.0, r * 0.98, 0.03, 8, { ...KORB, skip: 't' }); } truhe(m, 0.75, 0.04, 0.55, -0.4); m.at(0.05, 0.05, 0.85, 0.3, m => { bohle(-0.5, 0.5, 0, 0.12); for (const x of [-0.35, 0.3]) kiste(m, x - 0.05, x + 0.05, 0, 0.12, -0.13, 0.13, BALKEN); for (let i = 0; i < 3; i++) laib(m, -0.32 + i * 0.3, 0.17, 0); }); }
  else { // Faesser, Koerbe und Rauchfleisch an der Stange
    for (let i = 0; i < 3; i++) m.at(-1.05 + i * 0.44, 0.22, -0.95, 0, m => { m.push(); m.rotX(PI / 2); fass(m, 0, -0.3, 0, 0.2, 0.6); m.pop(); }); for (let i = 0; i < 2; i++) m.at(-0.83 + i * 0.44, 0.57, -0.92, 0, m => { m.push(); m.rotX(PI / 2); fass(m, 0, -0.3, 0, 0.19, 0.58); m.pop(); }); fass(m, 0.45, 0.04, -0.95, 0.19, 0.48); tuch(m, [-1.42, 0.08, -1.42], [0.2, 0.1, -1.42], [0.06, 0.8, -1.29], [-1.3, 0.78, -1.29], -0.02, TUCH(T.plane)); tuch(m, [-1.3, 0.78, -1.29], [0.06, 0.8, -1.29], [0.0, 0.86, -0.8], [-1.22, 0.84, -0.8], -0.03, TUCH(T.plane));
    for (const x of [0.55, 1.3]) { stange(m, x, 0.2, 1.1); m.beam(x, 0.05, 0.55, x, 0.85, 0.22, 0.045, BALKEN); } m.beam(0.45, 1.08, 0.2, 1.38, 1.08, 0.2, 0.05, BALKEN); for (let i = 0; i < 4; i++) { const x = 0.62 + i * 0.2; stab(m, x, 1.07, 0.2, x, 0.93, 0.2, 0.015, TUCH(T.leinen)); m.box(x, 0.62 - 0.05 * (i & 1), 0.2, 0.13, 0.32, 0.055, { c: dim(lin('#6e4a38'), 0.8 + 0.4 * m.rnd()), lay: LAY.PLASTER, taper: 0.015, skip: '.' }); }
    for (const [x, z, r, c] of [[-0.95, 0.0, 0.2, '#6d7a48'], [-0.5, 0.15, 0.19, '#8a5a3c'], [-0.85, 0.5, 0.18, '#a08a5c'], [-0.35, 0.65, 0.2, '#6d7a48']]) korb(m, x, 0.05, z, r, lin(c)); sack(m, 0.15, 0.05, 0.75, 0.19); sack(m, 0.5, 0.05, 1.0, 0.18); sack(m, 0.3, 0.36, 0.88, 0.16, true); m.crate(-0.75, 0.04, 1.05, 0.42); }
  halme(m, 0, 0.1, 1.1, 22); altern(m);
}
// ---- Leute, in Decken gehuellt. ry = Blickrichtung (0 = Sueden), k = Groesse (Erwachsene 1, Kinder um 0,65). Mass am Menschen: Kopf ein Siebtel
const kopf = (m, x, y, z, k, tracht) => { m.blob(x, y, z, 0.062 * k, { c: dim(HAUT, 0.85 + 0.2 * m.rnd()), lay: LAY.PLAIN, noAO: true, nu: 7, nv: 5, sq: 1.2, noise: 0 }); if (tracht) schlauch(m, [[x, y - 0.1 * k, z - 0.012 * k, 0.1 * k, 0.085 * k], [x, y - 0.02 * k, z - 0.02 * k, 0.078 * k, 0.068 * k], [x, y + 0.055 * k, z - 0.02 * k, 0.072 * k, 0.07 * k], [x, y + 0.095 * k, z - 0.02 * k, 0.035 * k, 0.04 * k]], tracht, false, 7); }; // Gugel oder Kopftuch, das Gesicht schaut vorn heraus
function sitzt(m, x, z, ry, k = 1, o = {}) { const d = TUCH(o.d || aus(m, T.wolle), 0.85 + 0.25 * m.rnd()), g = TUCH(o.g || aus(m, [T.leinen, ...T.wolle, T.bunt[0], T.bunt[1]]), 0.9); m.at(x, o.y || 0.04, z, ry, m => { const b = o.beugt ?? 0.05; schlauch(m, [[0, 0, 0.03 * k, 0.21 * k, 0.25 * k], [0, 0.1 * k, 0.03 * k, 0.185 * k, 0.215 * k], [0, 0.24 * k, -0.02 * k, 0.15 * k, 0.13 * k], [0, 0.36 * k, b * 0.4 * k, 0.135 * k, 0.09 * k], [0, 0.42 * k, b * 0.7 * k, 0.07 * k, 0.06 * k]], d, false, 8); schlauch(m, [[-0.0, 0.13 * k, 0.02 * k, 0.15 * k, 0.1 * k], [0, 0.17 * k, 0.17 * k, 0.13 * k, 0.085 * k], [0, 0.09 * k, 0.27 * k, 0.09 * k, 0.07 * k]], d, true, 6); kopf(m, 0, 0.495 * k, (b + 0.015) * k, k, g); if (o.arm) m.beam(0.08 * k, 0.3 * k, 0.06 * k, 0.06 * k, 0.24 * k, 0.3 * k, 0.05 * k, d); if (o.kind) { schlauch(m, [[-0.05, 0.2, 0.15, 0.05, 0.05], [0.02, 0.24, 0.17, 0.065, 0.06], [0.09, 0.28, 0.16, 0.05, 0.05]], TUCH(T.leinen), false, 6); m.blob(0.115, 0.32, 0.16, 0.038, { c: HAUT, lay: LAY.PLAIN, noAO: true, nu: 6, nv: 4, noise: 0 }); } }); }
// schlaeft auf der Seite, die Knie angezogen
function liegt(m, x, z, ry, k = 1, o = {}) { const d = TUCH(o.d || aus(m, T.wolle), 0.85 + 0.25 * m.rnd()); m.at(x, o.y || 0.05, z, ry, m => { schlauch(m, [[0, 0.08 * k, -0.32 * k, 0.07 * k, 0.06 * k], [0, 0.095 * k, -0.24 * k, 0.15 * k, 0.095 * k], [0, 0.09 * k, -0.08 * k, 0.15 * k, 0.1 * k], [0.03 * k, 0.095 * k, 0.05 * k, 0.15 * k, 0.105 * k], [0.13 * k, 0.085 * k, 0.17 * k, 0.15 * k, 0.09 * k], [0.08 * k, 0.065 * k, 0.32 * k, 0.1 * k, 0.065 * k], [0.02 * k, 0.05 * k, 0.4 * k, 0.05 * k, 0.045 * k]], d, true, 8); m.box(0, 0, -0.4 * k, 0.3 * k, 0.05 * k, 0.17 * k, { ...TUCH(T.leinen), taper: 0.02 }); m.push(); m.move(0, 0.1 * k, -0.41 * k); m.rotX(-PI / 2 + 0.3); kopf(m, 0, 0, 0, k, null); m.blob(0, 0.03 * k, -0.02 * k, 0.066 * k, { c: aus(m, ['#4a3526', '#6b5a48', '#8a8378'].map(lin)), lay: LAY.STRAW, noAO: true, nu: 7, nv: 4, noise: 0.05 }); m.pop(); }); }
const matte = (m, x, z, ry, l = 1.1, w = 0.5) => m.at(x, 0.045, z, ry, m => { m.box(0, 0, 0, w, 0.035, l, { c: dim(P.hay, 0.72), lay: LAY.STRAW, taper: 0.03 }); });
// Kochfeuer: Steinkranz, Glut, Kessel am Dreibein
function kochfeuer(m, x, z, kessel = true) { for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2 * m.rnd(); m.blob(x + sin(a) * 0.24, 0.05, z + cos(a) * 0.24, 0.07 + 0.02 * m.rnd(), { c: dim(P.rock, 0.7 + 0.3 * m.rnd()), lay: LAY.ROCK, half: true, nu: 5, nv: 3, noise: 0.15 }); } m.cyl(x, 0.05, z, 0.2, 0.16, 0.02, 8, { c: P.soot, lay: LAY.SOIL, noAO: true }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; m.beam(x + sin(a) * 0.2, 0.08, z + cos(a) * 0.2, x + sin(a) * 0.02, 0.14, z + cos(a) * 0.02, 0.05, KOHLE); } m.blob(x, 0.07, z, 0.08, { c: [0.2, 0.031, 0.001], lay: LAY.EMBER, nu: 6, nv: 3, half: true, noise: 0.3 }); m.anchor('fire', x, kessel ? 0.07 : 0.1, z, kessel ? { s: 0.42, kind: 'kesselfeuer', h: 0.16, r: 0.24 } : { s: 0.42, kind: 'torch' }); m.anchor('smoke', x, 0.75, z, { s: 0.45 });
  if (kessel) { for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.beam(x + sin(a) * 0.36, 0.03, z + cos(a) * 0.36, x - sin(a) * 0.03, 0.92, z - cos(a) * 0.03, 0.035, BALKEN); } stab(m, x, 0.88, z, x, 0.46, z, 0.018, EISEN); m.cyl(x, 0.24, z, 0.09, 0.14, 0.08, 8, { ...EISEN, skip: 't', bottom: true }); m.cyl(x, 0.32, z, 0.14, 0.12, 0.12, 8, { ...EISEN, topO: { c: lin('#5d4f38'), lay: LAY.PLAIN } }); } }
// Waescheleine zwischen zwei Stangen
function leine(m, ax, az, bx, bz, n = 4) { stange(m, ax, az, 1.05); stange(m, bx, bz, 1.0); const P0 = t => [ax + (bx - ax) * t, 1.0 - 0.3 * t * (1 - t), az + (bz - az) * t]; for (let i = 0; i < 4; i++) stab(m, ...P0(i / 4), ...P0((i + 1) / 4), 0.014, TUCH(T.leinen)); for (let i = 0; i < n; i++) { const t = (i + 0.35) / n, u = t + 0.5 / n * (0.6 + 0.4 * m.rnd()), a = P0(t), b = P0(u), h = 0.26 + 0.2 * m.rnd(); tuch(m, [a[0], a[1] - h, a[2] + 0.04], [b[0], b[1] - h * 0.95, b[2] + 0.02], b, a, 0, TUCH(i % 3 === 1 ? aus(m, T.wolle) : T.leinen), 2); } }
function lager(m, v) {
  m.seed += v * 61; boden(m, 1.92, 1.92);
  if (v === 0) { // Schleppdach an zwei Stangen, davor das Feuer
    stange(m, -1.5, 0.05, 1.25); stange(m, 0.55, 0.0, 1.3); m.beam(-1.6, 1.22, 0.05, 0.65, 1.27, 0.0, 0.05, BALKEN); tuch(m, [-1.6, 1.22, 0.05], [0.65, 1.27, 0], [0.75, 0.06, -1.6], [-1.75, 0.06, -1.55], 0.1, TUCH(T.plane), 5); matte(m, -1.0, -0.65, PI / 2, 1.1, 0.5); liegt(m, -0.95, -0.65, PI / 2, 0.98); sitzt(m, 0.1, -0.45, 0.2, 0.97, { kind: 1, g: T.leinen }); buendel(m, 0.45, 0.05, -0.95); buendel(m, -0.2, 0.05, -1.1, 0.16);
    kochfeuer(m, -0.25, 0.95); sitzt(m, 0.45, 0.95, -PI / 2, 1, { arm: 1 }); sitzt(m, -1.0, 0.85, 1.7, 0.66); truhe(m, 1.3, 0.04, -0.5, 1.4); korb(m, 1.25, 0.05, 0.2, 0.17, lin('#6d7a48')); m.logs(1.25, 0.03, 1.15, 0.6, 2, { r: 0.05 }); }
  else if (v === 1) { // umgekippter Karren als Wand, Plane darueber
    m.push(); m.move(-0.35, 0.44, -0.95); m.rotX(1.25); for (let i = 0; i < 5; i++) kiste(m, -0.85, 0.85, -0.03, 0.02, -0.45 + i * 0.18 + 0.006, -0.27 + i * 0.18 - 0.006, { c: dim(P.woodGrey, 0.75 + 0.35 * m.rnd()), lay: LAY.PLANKS, rotUV: true }, '.'); m.beam(-1.1, -0.1, 0, 1.1, -0.1, 0, 0.08, BALKEN); m.pop(); for (const s of [-1, 1]) rad(m, -0.35 + s * 1.02, 0.42, -1.05, 0.38, PI / 2); stange(m, -1.35, 0.35, 0.95); stange(m, 0.75, 0.4, 1.0); tuch(m, [-1.4, 0.93, 0.4], [0.8, 0.98, 0.45], [0.6, 0.92, -0.95], [-1.3, 0.9, -0.95], 0.09, TUCH(aus(m, T.wolle)), 5);
    matte(m, -0.75, -0.3, PI / 2 + 0.1, 1.0, 0.62); liegt(m, -0.85, -0.4, PI / 2 + 0.1, 0.64); liegt(m, -0.8, -0.12, PI / 2 + 0.05, 0.56); sitzt(m, 0.25, -0.35, 0.5, 0.98, { g: T.leinen }); sitzt(m, 1.2, 0.35, -0.5, 1.02, { y: 0.2, beugt: 0.09 }); truhe(m, 1.22, -0.1, 0.32, -0.5); leine(m, -1.55, 1.3, 0.6, 1.55, 4); buendel(m, 1.35, 0.05, -0.55, 0.19); buendel(m, 1.05, 0.05, -0.95, 0.15); fass(m, 1.5, 0.04, 1.1, 0.16, 0.4); korb(m, 0.55, 0.05, 0.85, 0.16); }
  else if (v === 2) { // Giebelzelt aus zwei Laken ueber einer Stange
    for (const z of [-1.45, 0.25]) for (const s of [-1, 1]) m.beam(-0.55 + s * 0.62, -0.05, z, -0.55 - s * 0.06, 1.28, z, 0.05, { ...BALKEN, c: P.wood }); m.beam(-0.55, 1.2, -1.6, -0.55, 1.22, 0.4, 0.05, BALKEN); tuch(m, [-1.3, 0.1, 0.32], [-0.55, 1.24, 0.36], [-0.55, 1.22, -1.55], [-1.32, 0.1, -1.5], 0.05, TUCH(T.plane)); tuch(m, [-0.55, 1.24, 0.36], [0.2, 0.1, 0.32], [0.22, 0.1, -1.5], [-0.55, 1.22, -1.55], 0.05, TUCH(T.leinen)); matte(m, -0.55, -0.55, 0, 1.2, 0.8); liegt(m, -0.72, -0.5, 0, 0.7); liegt(m, -0.36, -0.55, 0.05, 0.92);
    kochfeuer(m, 0.75, 0.95, true); sitzt(m, 0.15, 1.2, 1.9, 0.95, { g: T.leinen, arm: 1 }); sitzt(m, 1.4, 0.95, -PI / 2, 1.0, { y: 0.16, beugt: 0.08 }); m.log(1.42, 0.1, 0.95, 0.4, 0.09); sitzt(m, 0.65, 0.3, 0.1, 0.62); buendel(m, 0.6, 0.05, -0.6, 0.2); truhe(m, 1.2, 0.04, -0.85, 0.3); federbett(m, 1.2, 0.36, -0.85, 1.7, 0.6, 0.45); korb(m, -1.45, 0.05, 1.1, 0.17, lin('#8a5a3c')); fass(m, -1.1, 0.04, 1.35, 0.15, 0.38); }
  else { // Kreis ums Feuer, Windschutz aus einer Decke
    stange(m, -1.6, -1.2, 1.0); stange(m, -0.2, -1.65, 1.05); stange(m, 1.2, -1.4, 0.98); tuch(m, [-1.62, 0.12, -1.18], [-0.2, 0.1, -1.62], [-0.2, 1.03, -1.65], [-1.6, 0.97, -1.2], 0.05, TUCH(T.wolle[1])); tuch(m, [-0.2, 0.1, -1.62], [1.22, 0.12, -1.38], [1.2, 0.95, -1.4], [-0.2, 1.03, -1.65], 0.05, TUCH(T.plane)); kochfeuer(m, 0, 0.15); sitzt(m, -0.75, 0.0, 1.4, 1, { beugt: 0.09 }); sitzt(m, -0.25, -0.65, 0.3, 0.96, { kind: 1, g: T.leinen }); sitzt(m, 0.35, -0.6, -0.4, 0.64); sitzt(m, 0.8, 0.25, -1.7, 1.02, { arm: 1 }); matte(m, 0.35, 1.25, PI / 2 - 0.15, 1.1, 0.5); liegt(m, 0.35, 1.25, PI / 2 - 0.15, 1.0);
    buendel(m, -1.2, 0.05, -0.75, 0.2); buendel(m, 1.2, 0.05, -0.9, 0.18); buendel(m, 0.95, 0.05, -1.05, 0.14); truhe(m, 1.5, 0.04, 0.6, 1.5); korb(m, -1.2, 0.05, 0.85, 0.18, lin('#a08a5c')); m.at(-1.0, 0.05, 1.4, 0.4, m => { m.box(0, 0.06, 0, 0.46, 0.17, 0.24, { ...HOLZ, taper: -0.03, topO: { ...TUCH(T.leinen) } }); for (const s of [-1, 1]) m.beam(s * 0.17, 0.05, -0.16, s * 0.17, 0.05, 0.16, 0.045, BALKEN); kiste(m, -0.26, -0.22, 0.2, 0.42, -0.13, 0.13, HOLZ, '.'); for (const q of [-1, 1]) q4(m, ...(q > 0 ? [-0.24, 0.2, 0.13, -0.08, 0.22, 0.13, -0.1, 0.36, 0.13, -0.24, 0.42, 0.13] : [-0.08, 0.22, -0.13, -0.24, 0.2, -0.13, -0.24, 0.42, -0.13, -0.1, 0.36, -0.13]), HOLZ); m.blob(-0.13, 0.26, 0, 0.045, { c: HAUT, lay: LAY.PLAIN, noAO: true, nu: 6, nv: 4, noise: 0 }); m.blob(0.05, 0.22, 0, 0.13, { ...TUCH(T.bunt[1]), nu: 7, nv: 3, half: true, sq: 0.5, noise: 0.08 }); }); } // Wiege mit Kind
  halme(m, 0, 0, 1.6, 26); altern(m);
}
// ---- Vieh: Kuehe klein wie im Mittelalter (Widerrist gut 0,65), Blick nach +z. pose: 0 steht, 1 frisst, 2 liegt
function vieh(m, art, x, z, ry, pose = 0, farbe) {
  const L = { kuh: { h: 0.4, k: 1, c: ['#6b4a30', '#7d5a3c', '#4a3a2e', '#8a765c'] }, schaf: { h: 0.25, k: 0.62, c: ['#a89e88', '#978c74', '#5f564a'] }, schwein: { h: 0.17, k: 0.66, c: ['#7a6556', '#6d5748', '#4f443c'] } }[art], q = L.k, h = pose === 2 ? 0.17 * q + 0.02 : L.h, o = { c: dim(lin(farbe || aus(m, L.c)), 0.9 + 0.2 * m.rnd()), lay: art === 'schaf' ? LAY.LEAF : LAY.PLASTER, noAO: true }; if (art === 'schaf') o.lay = LAY.THATCH; const dkl = { ...o, c: dim(o.c, 0.62), lay: LAY.PLAIN };
  m.at(x, 0.03, z, ry, m => { const B = art === 'kuh' ? [[0, h + 0.13, -0.5, 0.06, 0.07], [0, h + 0.12, -0.44, 0.13, 0.15], [0, h + 0.07, -0.18, 0.18, 0.19], [0, h + 0.07, 0.12, 0.18, 0.19], [0, h + 0.12, 0.36, 0.12, 0.17], [0, h + 0.17, 0.46, 0.07, 0.11]] : art === 'schaf' ? [[0, h + 0.09, -0.32, 0.07, 0.08], [0, h + 0.09, -0.25, 0.13, 0.13], [0, h + 0.09, 0.05, 0.15, 0.145], [0, h + 0.12, 0.24, 0.1, 0.11], [0, h + 0.16, 0.31, 0.055, 0.07]] : [[0, h + 0.12, -0.36, 0.05, 0.06], [0, h + 0.1, -0.29, 0.11, 0.13], [0, h + 0.08, 0.02, 0.125, 0.145], [0, h + 0.1, 0.24, 0.1, 0.13], [0, h + 0.08, 0.34, 0.065, 0.085]]; schlauch(m, B, o, true, art === 'kuh' ? 8 : 6);
    const e = B[B.length - 1], f = pose === 1, y0 = e[1], z0 = e[2] - 0.03, y1 = f ? 0.12 : art === 'schwein' ? y0 - 0.03 : y0 + 0.14 * q, z1 = z0 + (art === 'schwein' ? 0.06 : 0.17 * q), kz = f ? 0.1 * q : 0.25 * q, ky = f ? -0.09 * q : -0.09 * q, r = art === 'kuh' ? 1 : art === 'schaf' ? 0.62 : 0.8; if (art !== 'schwein') schlauch(m, [[0, y0, z0, e[3], e[4]], [0, y1, z1, 0.06 * r, 0.07 * r]], o, true, 6); schlauch(m, [[0, y1 + 0.02, z1 - 0.05 * r, 0.055 * r, 0.06 * r], [0, y1 + 0.01, z1 + 0.05 * r, 0.068 * r, 0.075 * r], [0, y1 + ky, z1 + kz, 0.042 * r, 0.045 * r]], art === 'schaf' ? dkl : o, true, 5);
    for (const s of [-1, 1]) { m.beam(s * 0.06 * r, y1 + 0.04 * r, z1, s * 0.15 * r, y1 + (art === 'schwein' ? 0.08 : 0.02) * r, z1 + 0.01, 0.035 * r, { ...dkl, open: true }); if (art === 'kuh') { m.beam(s * 0.045, y1 + 0.07, z1 - 0.01, s * 0.13, y1 + 0.13, z1 + 0.02, 0.028, { c: lin('#b3a88c'), lay: LAY.PLAIN, open: true }); m.beam(s * 0.13, y1 + 0.13, z1 + 0.02, s * 0.12, y1 + 0.2, z1 + 0.03, 0.018, { c: lin('#8c8068'), lay: LAY.PLAIN }); } }
    if (pose !== 2) for (const s of [-1, 1]) for (const [zz, a] of [[B[1][2] + 0.04, -0.02], [e[2] - 0.14 * q, 0.02]]) { const w = (art === 'kuh' ? 0.075 : 0.05), X = s * (art === 'kuh' ? 0.1 : 0.075); if (art !== 'kuh') { m.beam(X, h + 0.08, zz, X, 0, zz + a, w * 0.85, { ...dkl, open: true }); continue; } m.beam(X, h + 0.08, zz, X, h * 0.45, zz + a, w, { ...o, open: true }); m.beam(X, h * 0.45, zz + a, X, 0, zz + a * 0.5, w * 0.7, { ...dkl, open: true }); } else schlauch(m, [[0, 0.045, -0.3 * q, 0.2 * q, 0.05], [0, 0.05, 0.25 * q, 0.2 * q, 0.055]], dkl, true, 6);
    if (art === 'kuh') m.beam(0, h + 0.19, B[0][2] + 0.02, 0.02, max(0.08, h - 0.12), B[0][2] - 0.03, 0.025, { ...dkl, open: true }); });
}
function pferch(m, v) {
  m.seed += v * 71; boden(m, 2.92, 2.42, 1); const X = 2.8, Z = 2.3, zaun = (a, b, c, d) => { const n = max(1, round(hypot(c - a, d - b) / 0.8)), p = i => [a + (c - a) * i / n, b + (d - b) * i / n]; for (let i = 0; i <= n; i++) { const [x, z] = p(i); m.beam(x, -0.1, z, x + 0.06 * (m.rnd() - 0.5), 0.56 + 0.12 * m.rnd(), z + 0.06 * (m.rnd() - 0.5), 0.07, { c: dim(P.woodGrey, 0.75 + 0.3 * m.rnd()), lay: LAY.TIMBER }); if (i === n) break; const [u, w] = p(i + 1), h0 = 0.46 + 0.07 * m.rnd(), h1 = 0.46 + 0.07 * m.rnd(), o = { c: dim(lin('#7d6b4e'), 0.82 + 0.3 * m.rnd()), lay: LAY.WICKER }; q4(m, x, 0, z, u, 0, w, u, h1, w, x, h0, z, o); q4(m, u, 0, w, x, 0, z, x, h0, z, u, h1, w, o); } }; zaun(-X, -Z, X, -Z + 0.06); zaun(X, -Z + 0.06, X - 0.06, Z); zaun(-X, Z, -X + 0.05, -Z); zaun(X - 0.06, Z, 0.75, Z - 0.05); zaun(-0.45, Z, -X, Z - 0.04);
  m.at(-0.45, 0, Z, 0.32, m => { for (const y of [0.16, 0.36, 0.56]) stab(m, 0, y, 0, 1.15, y, 0, 0.055, BALKEN); for (const x of [0.03, 1.12]) m.beam(x, 0.03, 0, x, 0.68, 0, 0.07, BALKEN); stab(m, 0.05, 0.16, 0.02, 1.1, 0.56, 0.02, 0.045, BALKEN); }); // Gatter, nur angelehnt
  for (const [x, z, r] of [[1.4, 1.3, 0.42], [-1.6, 0.9, 0.3]]) { const n = 9, R = Array.from({ length: n }, () => r * (0.75 + 0.45 * m.rnd())); for (let i = 0; i < n; i++) { const p = (j) => V(x + sin(j * 2 * PI / n) * R[j % n] * 1.4, 0.078, z + cos(j * 2 * PI / n) * R[j % n]); m.tri3(V(x, 0.08, z), p(i), p(i + 1), { c: lin('#3a352c'), lay: LAY.METAL, noAO: true }); } } // Pfuetzen
  const raufe = (x, z, ry) => m.at(x, 0.03, z, ry, m => { for (const s of [-0.65, 0.65]) for (const t of [-1, 1]) m.beam(s, 0, t * 0.2, s, 0.62, -t * 0.05, 0.055, BALKEN); for (const t of [-1, 1]) { stab(m, -0.75, 0.68, t * 0.24, 0.75, 0.68, t * 0.24, 0.045, BALKEN); for (let i = 0; i < 5; i++) stab(m, -0.6 + i * 0.3, 0.3, 0.02 * t, -0.6 + i * 0.3, 0.68, t * 0.24, 0.03, BALKEN); } m.at(0, 0, 0, PI / 2, m => schlauch(m, [[0, 0.52, -0.66, 0.1, 0.12], [0, 0.57, -0.3, 0.18, 0.18], [0, 0.55, 0.2, 0.17, 0.16], [0, 0.52, 0.66, 0.1, 0.12]], { c: dim(P.hay, 0.85), lay: LAY.STRAW, noAO: true }, true, 7)); }), trog = (x, z, ry) => m.at(x, 0.02, z, ry, m => { kiste(m, -0.62, 0.62, 0, 0.26, -0.18, 0.18, { c: dim(P.woodGrey, 0.8), lay: LAY.PLANKS }); m.quad(V(-0.56, 0.265, 0.13), V(0.56, 0.265, 0.13), V(0.56, 0.265, -0.13), V(-0.56, 0.265, -0.13), { c: lin('#4a5148'), lay: LAY.METAL, noAO: true }); });
  if (v === 0) { raufe(-0.9, -1.5, 0); trog(1.7, -1.75, 0.08); vieh(m, 'kuh', -1.25, -0.72, PI - 0.1, 0); vieh(m, 'kuh', -0.45, -0.75, PI + 0.15, 0); vieh(m, 'kuh', 1.75, -1.0, PI - 0.15, 1); vieh(m, 'kuh', 1.3, 0.35, -1.2, 2); vieh(m, 'schaf', -2.1, 0.6, 0.8, 1); vieh(m, 'schaf', -1.75, 1.35, 2.2, 0); vieh(m, 'schaf', -1.1, 1.55, 1.4, 2);  }
  else { raufe(1.4, -1.6, 0.05); trog(-1.7, 1.7, -0.06); vieh(m, 'schwein', -1.95, 1.2, 0.15, 0); vieh(m, 'schwein', -1.4, 1.15, -0.1, 1); vieh(m, 'schwein', -2.05, -0.2, 1.3, 2); vieh(m, 'schaf', 0.95, -1.0, PI, 0); vieh(m, 'schaf', 1.35, -0.95, PI + 0.1, 0); vieh(m, 'schaf', 0.4, 0.4, 0.7, 2); vieh(m, 'schaf', 0.85, 0.9, 1.9, 0); vieh(m, 'kuh', 1.9, 0.75, -0.35, 0); vieh(m, 'kuh', -0.7, -1.6, 1.45, 1); }
  halme(m, v ? 1.3 : -0.8, -1.3, 1.0, 12); halme(m, 0, 0.3, 1.9, 6); altern(m);
}

// ---------- 10. MODELS ----------
export const MODELS = alsBau({
  mb_hochschloss: { make: hochschloss }, 'orden:keep': { make: (m, ...r) => { palast(m, ...r); lagerfeuer(m, FEUER_ORDEN); } }, mb_westfluegel: { make: westfluegel }, mb_nordfluegel: { variants: 2, make: nordfluegel }, mb_ostfluegel: { make: ostfluegel }, mb_danzker: { make: danzker },
  mb_bruecke: { make: bruecke }, mb_pfaehle: { make: pfaehle }, mb_brandstatt: { variants: 4, make: brandstatt }, mb_johannes: { make: johannes }, mb_rathaus: { make: rathaus }, mb_karwan: { make: karwan }, mb_speicher: { make: speicher }, mb_lorenz: { make: lorenz },
  mb_wagen: { variants: 3, make: wagen }, mb_vorrat: { variants: 3, make: vorrat }, mb_lager: { variants: 4, make: lager }, mb_pferch: { variants: 2, make: pferch },
});
