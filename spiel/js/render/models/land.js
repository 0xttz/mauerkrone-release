// Paket A "Land": Rohstoffe und Nahrung. Ursprung = Mitte der Grundflaeche auf Bodenhoehe, Tuer nach +z.
// Aufbau: Farben, Formhelfer (Daecher, Waende, Zaeune), Kleinteile (Tische, Karren, Werkzeug), dann je Gebaeude eine Funktion und ganz unten die Tabelle MODELS.
import { BEET } from '../../data/gewerke-hof.js';
import { LAY, lin, alsBau } from '../kit.js';
import { entrance, frontWall, markEntrance, opening, portal } from './house-door.js';
import { P } from '../palette.js';
import { CROPS, plantCells } from './crops.js';
import { KURBEL } from '../figures/arbeit-griff.js';
import { PECH } from '../../data/gewerke-dienste.js';
import { BRUCH, GRUBE, GEWERKE } from '../../data/gewerke.js';
import { BACKHAUS, MUEHLE, BRAUHAUS, WIRT } from '../../data/gewerke-handwerk.js';
import { V, face, flat, prism, round, along, stem, disc, trunk, sheet, ball, basket, cask, keg, bin, sackUp, sackFlat, spindle, cheese, fish, loaf, ham, sheaf } from './goods.js';

const PI = Math.PI, H = PI / 2, { sin, cos, min, max, hypot, atan2 } = Math;
const tint = (c, k) => c.map(v => v * k), blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), pick = (a, i) => a[((i % a.length) + a.length) % a.length];

// ---------- Farben dieses Pakets ----------
const C = {
  log: lin('#b98450'), logG: lin('#9c8a72'), logR: lin('#9a5f3a'), pale: lin('#e0be8a'), plank: lin('#bb9362'), plankD: lin('#7f5e3e'), plankG: lin('#a79f90'), beam: lin('#5a3d28'), fence: lin('#92764f'), rail: lin('#b0926a'), dust: lin('#d9bd8a'),
  moss: lin('#676d3e'), moosDach: lin('#5a5a38'), moosDachD: lin('#4d4f33'), mossD: lin('#565f36'), grass: lin('#66743a'), grassD: lin('#546231'), soil: lin('#8a6a47'), soilD: lin('#6e5238'), path: lin('#b99d70'), mud: lin('#6d5239'),
  lime: lin('#e0d6bf'), limeD: lin('#c6baa1'), limeW: lin('#eee6d4'), rust: lin('#a9603d'), rustD: lin('#824a35'), rustL: lin('#c27a4c'), coalD: lin('#2a262a'), tar: lin('#1a181e'),
  brick: lin('#b8643f'), clay: lin('#cf8d60'), copper: lin('#d47d48'), redOak: lin('#54402f'), blueG: lin('#8ba3b0'), blueD: lin('#5d7a8c'), water: lin('#6fa3b5'), milk: lin('#f6f1e4'), straw: lin('#e2c163'), strawD: lin('#c49d47'),
  green: lin('#4f8a45'), greenD: lin('#2f6038'), needle: lin('#3f7038'), needleL: lin('#5a8f45'), hide: lin('#c99b6a'), hideD: lin('#8a5a3a'), bone: lin('#eee4cc'), rope: lin('#cdb482'), net: lin('#b9a88a'),
  fl: ['#8c4a3c', '#a88e4e', '#c4bca6', '#86586c', '#6e5f80'].map(lin),
};
// haeufige Werkstoffe
const S = {
  rub: { c: P.rubble, lay: LAY.RUBBLE }, rubD: { c: P.stoneDark, lay: LAY.RUBBLE }, cap: { c: P.stoneCap, lay: LAY.PLAIN }, plain: { c: P.stone, lay: LAY.PLAIN },
  plk: { c: C.plank, lay: LAY.PLANKS }, plkD: { c: C.plankD, lay: LAY.PLANKS }, plkG: { c: C.plankG, lay: LAY.PLANKS }, oak: { c: P.oak, lay: LAY.TIMBER }, oakL: { c: P.oakLight, lay: LAY.TIMBER }, pale: { c: P.woodPale, lay: LAY.TIMBER }, grey: { c: P.woodGrey, lay: LAY.TIMBER },
  iron: { c: P.iron, lay: LAY.METAL }, steel: { c: lin('#b4bcc8'), lay: LAY.METAL }, gold: { c: lin('#8a7444'), lay: LAY.METAL }, straw: { c: C.straw, lay: LAY.STRAW }, team: { c: P.white, lay: LAY.CLOTH, team: 1, noAO: true }, ember: { c: P.ember, lay: LAY.EMBER },
};

// ---------- Boden ----------
// flacher Fleck (Erde, Weg, Spaene, Pfuetze) dicht ueber dem Gelaende
const fleck = (m, x, z, rx, rz, c, o = {}) => flat(m, round(m, x, z, rx, rz, o.n || 11, o.j ?? 0.14), o.y ?? 0.014, { c, lay: o.lay ?? LAY.SOIL, noAO: true });
const platte = (m, pts, c, o = {}) => flat(m, pts, o.y ?? 0.02, { c, lay: o.lay ?? LAY.SOIL, noAO: true });
// Rechteck mit ausgefransten Raendern: Kante etwa alle 0,8 ein Punkt
function rauh(m, x0, z0, x1, z1, j = 0.07) {
  const o = [], side = (ax, az, bx, bz) => { const n = max(1, Math.round(hypot(bx - ax, bz - az) / 0.8)); for (let i = 0; i < n; i++) { const t = i / n, k = () => (m.rnd() * 2 - 1) * j; o.push([ax + (bx - ax) * t + k(), az + (bz - az) * t + k()]); } };
  side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1); side(x0, z1, x0, z0); return o;
}

// ---------- Daecher ----------
// Koordinaten auf die Dachhaut legen: x entlang First, z ab First hangabwaerts, y = Flaechennormale. s = 1 Suedseite, -1 Nordseite
const aufDach = (m, x, y, z, hd, h, s, fn) => { m.push(); m.move(x, y + h, z); if (s < 0) m.rotY(PI); m.rotX(atan2(h, hd)); fn(m); m.pop(); };
const quer = (m, x, y, z, fn) => { m.push(); m.move(x, y, z); m.rotY(H); fn(m); m.pop(); }; // First entlang z: Bauteil um 90 Grad drehen (lokal x -> -z)
// Krueppelwalmdach, First entlang x. o.wall schliesst den Giebel darunter
function walm(m, x, y, z, w, d, h, o = {}) {
  const ov = o.ov ?? 0.22, og = o.og ?? 0.2, th = o.th ?? 0.09, f = o.f ?? 0.34, k = h / (d / 2), X = w / 2 + og, Z = d / 2 + ov, ey = -ov * k, cy = h - h * f, cz = d / 2 * f, rx = X - h * f * (o.run ?? 0.62);
  const R = { lay: o.lay ?? LAY.TILE, c: o.c || P.tile }, E = { lay: LAY.TIMBER, c: o.edge || P.oak }, U = { ...E, ao: 0.5 }, up = p => V(p.x, p.y + th, p.z);
  m.at(x, y, z, 0, m => {
    const A0 = V(-X, ey, Z), A1 = V(X, ey, Z), B0 = V(-X, cy, cz), B1 = V(X, cy, cz), R0 = V(-rx, h, 0), R1 = V(rx, h, 0), N0 = V(-X, ey, -Z), N1 = V(X, ey, -Z), C0 = V(-X, cy, -cz), C1 = V(X, cy, -cz);
    for (const F of [[A0, A1, B1, R1, R0, B0], [N1, N0, C0, R0, R1, C1], [B1, C1, R1], [C0, B0, R0]]) { face(m, F.map(up), R); face(m, [...F].reverse(), U); }
    for (const [a, b] of [[A0, A1], [N1, N0], [A1, B1], [B1, C1], [C1, N1], [B0, A0], [C0, B0], [N0, C0]]) face(m, [a, b, up(b), up(a)], E);
    const g = { lay: LAY.PLAIN, c: tint(R.c, 0.86) }, L = (a, b) => m.beam(a.x, a.y + th, a.z, b.x, b.y + th, b.z, 0.1, g); L(V(-rx - 0.02, h, 0), V(rx + 0.02, h, 0)); if (R.lay === LAY.TILE || R.lay === LAY.SLATE) for (const [a, b] of [[B1, R1], [C1, R1], [B0, R0], [C0, R0]]) L(a, b);
    if (o.wall) { const wy = cy + og * h * f / (X - rx), wz = (h - wy) / k; for (const s of [-1, 1]) face(m, (s > 0 ? [[w / 2, 0, d / 2], [w / 2, 0, -d / 2], [w / 2, wy, -wz], [w / 2, wy, wz]] : [[-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [-w / 2, wy, wz], [-w / 2, wy, -wz]]), o.wall); }
  });
  m.senke(x, y, z, w, d, h, { ov, og, th });
}
// Strohdach: dicke weiche Decke mit runder Traufe, Halbwalm (f = Anteil der Firsthoehe) und gezacktem Firstband. First entlang x
function stroh(m, x, y, z, w, d, h, o = {}) {
  const ov = o.ov ?? 0.26, og = o.og ?? 0.2, T = o.th ?? 0.17, f = o.f ?? 0.36, hd = d / 2, L = hypot(h, hd), nz = h / L, ny = hd / L, X = w / 2 + og, Lc = f ? h * f * (o.run ?? 0.72) : 0, t0 = f ? 1 - f : 0.55, te = -ov / hd, sag = o.sag ?? 0.04;
  const c = o.c || C.straw, mat = { c, lay: LAY.THATCH }, sz = hd / L, sy = -h / L, U = t => [hd * (1 - t), h * t], O = (t, k = T) => { const [a, b] = U(t); return [a + nz * k, b + ny * k]; };
  const Ue = U(te), prof = [[...U(f ? t0 : 0.97), 0], [...Ue, 0], [Ue[0] + nz * T * 0.45 + sz * 0.07, Ue[1] + ny * T * 0.45 + sy * 0.07, 0], [...O(te + 0.02), 0], [...O(t0 * 0.5, T + 0.025), 0], [...O(t0), 0], [...O(t0 + (1 - t0) * 0.75), 0.75], [0, h + T * L / hd * 0.9, 1]];
  const n = max(2, Math.round(2 * X / 0.75)), lump = (i, j) => (i > 2 ? (m.rnd() - 0.5) * 0.025 : 0);
  m.at(x, y, z, 0, m => {
    const G = s => prof.map(([pz, py, q], i) => Array.from({ length: n + 1 }, (_, j) => { const xe = X - Lc * q, u = j / n; return V(s * (-xe + 2 * xe * u), py - sag * sin(PI * u) * (i > 2 ? i / 7 : 0) + (j > 0 && j < n ? lump(i, j) : 0), s * pz); }));
    const col = i => i === 0 ? { ao: 0.42, c: tint(c, 0.75) } : i < 3 ? { c: tint(c, 0.86) } : {};
    for (const s of [1, -1]) sheet(m, G(s), { ...mat, col });
    for (const s of [1, -1]) { // Ortgang und Halbwalm
      const q = (p, k = 0) => V(s * (X - k), p[1], p[0]), nq = (p, k = 0) => V(s * (X - k), p[1], -p[0]), F = (l, oo) => face(m, s > 0 ? l : [...l].reverse(), oo), ge = { ...mat, c: tint(c, 0.84) }, [p2, p3, p4] = [prof[2], prof[3], prof[4]], Pt = O(t0), Ut = U(t0), top = V(s * (X - Lc), prof[7][1], 0);
      F([q(Ue), q(Ut), q(Pt), q(p4), q(p3), q(p2)], ge); F([nq(Ut), nq(Ue), nq(p2), nq(p3), nq(p4), nq(Pt)], ge);
      const p6 = prof[6], k6 = Lc * 0.75, hip = { ...mat, up: 0.12 };
      if (f) { F([q(Ut), nq(Ut), nq(Pt), q(Pt)], ge); F([q(Pt), nq(Pt), nq(p6, k6), q(p6, k6)], hip); F([q(p6, k6), nq(p6, k6), top], hip); F([nq(Ut), q(Ut), V(s * (X - Lc), h, 0)], { ...mat, ao: 0.4, c: tint(c, 0.7) }); }
      else { F([q(Ut), V(s * X, h, 0), top, q(p6), q(Pt)], ge); F([V(s * X, h, 0), nq(Ut), nq(Pt), nq(p6), top], ge); }
    }
    // Firstband: aufgelegte Garben mit gezackter Kante, darauf zwei Haselruten
    const xr = X - Lc + (f ? 0.02 : 0), b = 0.3, k = max(4, Math.round(2 * xr / 0.24)), yt = prof[7][1] + 0.035, D = (t, e) => { const v = (t * b) / L; return [hd * v + nz * e, yt - h * v * 1.0 - 0.01]; }, band = { c: o.band || tint(c, 0.82), lay: LAY.THATCH };
    for (const s of [1, -1]) for (let i = 0; i < k; i++) { const a = s * (-xr + 2 * xr * i / k), e = s * (-xr + 2 * xr * (i + 1) / k), g = u => -sag * sin(PI * (u + X) / (2 * X)), [z1, y1] = D(0.95, 0.03), [z2, y2] = D(1.55, 0.03), mid = (a + e) / 2; face(m, [V(a, y1 + g(a), s * z1), V(e, y1 + g(e), s * z1), V(e, yt + g(e), 0), V(a, yt + g(a), 0)], band); face(m, [V(mid, y2 + g(mid), s * z2), V(e, y1 + g(e), s * z1), V(a, y1 + g(a), s * z1)], band); }
    for (const s of [1, -1]) { const [z1, y1] = D(0.72, 0.045); m.beam(-xr, y1, s * z1, 0, y1 - sag, s * z1, 0.03, { c: C.fence }); m.beam(0, y1 - sag, s * z1, xr, y1, s * z1, 0.03, { c: C.fence }); }
    if (o.wall) { const wy = f ? h * (t0 + og * (1 - t0) / Lc) : h, wz = hd * (1 - wy / h); for (const s of [-1, 1]) { const l = [V(s * w / 2, 0, hd), V(s * w / 2, 0, -hd), V(s * w / 2, wy, -wz), V(s * w / 2, wy, wz)]; face(m, (s > 0 ? l : l.reverse()).filter((p, i) => f || i !== (s > 0 ? 3 : 0)), o.wall); } }
  });
  m.senke(x, y, z, w, d, h, { ov, og, th: T, dick: T });
}
// flaches Legschindeldach mit Schwerstangen und Steinen
function legdach(m, x, y, z, w, d, h, o = {}) {
  const th = 0.09, hd = d / 2, L = hypot(h, hd), k = th * hd / L; m.gable(x, y, z, w, d, h, { lay: LAY.SHINGLE, c: o.c || P.woodGrey, gable: false, ov: o.ov ?? 0.28, og: o.og ?? 0.24, th, sag: 0, ridge: false, edge: o.edge || C.beam });
  const X = w / 2 + (o.og ?? 0.24) - 0.05, ls = L * (1 + (o.ov ?? 0.28) / hd), rows = o.rows || [0.36, 0.72];
  for (const s of [1, -1]) aufDach(m, x, y, z, hd, h, s, m => { m.box(0, k + 0.004, 0.05, 2 * X + 0.1, 0.03, 0.12, { c: tint(o.c || P.woodGrey, 0.8), lay: LAY.PLANKS, rotUV: true }); for (const r of rows) { m.beam(-X, k + 0.035, ls * r, X, k + 0.035, ls * r, 0.055, { c: C.beam, open: true }); const n = max(2, Math.round(2 * X / 0.55)); for (let i = 0; i < n; i++) m.blob(-X + 2 * X * (i + 0.3 + 0.4 * m.rnd()) / n, k + 0.075, ls * r - 0.07, 0.075 + 0.03 * m.rnd(), { c: tint(P.stoneCap, 0.9 + 0.25 * m.rnd()), nu: 5, nv: 3, sq: 0.62, noise: 0.2, flat: true }); } });
}
// Pultdach nach +z mit geschlossener Hinterkante (frei stehend oder vor niedriger Wand)
function pult(m, x, y, z, w, d, h, o = {}) { m.lean(x, y, z, w, d, h, o); const hw = w / 2 + (o.ov ?? 0.15), q = z - d / 2, a = y + h; face(m, [[x + hw, a, q], [x - hw, a, q], [x - hw, a + 0.08, q], [x + hw, a + 0.08, q]], { c: o.edge || P.oak, lay: LAY.TIMBER }); }
// Mooskissen auf einer Dachflaeche (im System von aufDach)
const moos = (m, x, y, z, r, c = C.moss) => flat(m, round(m, x, z, r * 0.9, r * 0.5, 9, 0.6), y, { c, lay: LAY.LEAF, noAO: true });

// ---------- Waende ----------
// Fachwerkgeschoss. plan.{s,e,n,w}: ein Zeichen je Feld, von aussen von links nach rechts:
// '/' '\\' Strebe, 'x' Andreaskreuz, 'm' Mann-Figur, 'w' Fenster, 'W' mit Laeden in Herrschaftsfarbe, 'B' dazu Blumen, 'd' Tuer, '-' Riegel, '.' frei
function fach(m, x, y, z, w, h, d, plan, o = {}) {
  const T = { c: o.tc || P.oak, open: true, wand: true }, t = o.t || 0.09, e = 0.024, sc = { shut: true, sc: P.white, team: 0.9 };
  const blk = m.bw?.block, entry = m.anchors.houseDoor && o.entry && plan.s != null;
  const body = (a, b, c, pw, ph, pd, mat) => entry ? frontWall(m, a, b, c, pw, ph, pd, mat) : m.box(a, b, c, pw, ph, pd, mat);
  body(x, blk ? y - 0.05 : y, z, w, blk ? h + 0.05 : h, d, blk ? { c: tint(m.bw.wand.bauer.c, 0.4), lay: LAY.TIMBER, skip: 't' } : { c: o.c || P.plaster, lay: LAY.PLASTER, skip: 'bt' });
  for (const [k, cx, cz, len, ry] of [['s', x, z + d / 2, w, 0], ['n', x, z - d / 2, w, PI], ['e', x + w / 2, z, d, H], ['w', x - w / 2, z, d, -H]]) if (plan[k] != null) m.at(cx, y, cz, ry, m => {
    const s = plan[k], n = max(1, s.length), b = len / n, hl = len / 2, loch = [];
    if (!blk) {
      if (entry && k === 's') { const { left, right } = opening(m); for (const [a0, b0] of [[-hl - 0.03, left], [right, hl + 0.03]]) m.beam(a0, t / 2, e, b0, t / 2, e, t, { ...T, open: false }); }
      else m.beam(-hl - 0.03, t / 2, e, hl + 0.03, t / 2, e, t, { ...T, open: false });
      m.beam(-hl - 0.03, h - t / 2, e, hl + 0.03, h - t / 2, e, t, { ...T, open: false });
    }
    if (!blk) for (let i = 0; i <= n; i++) m.beam(-hl + b * i, t * 0.5, e - 0.003, -hl + b * i, h - t * 0.5, e - 0.003, t * 0.96, T);
    [...s].forEach((q, i) => {
      const a = -hl + b * i + t * 0.4, r = a + b - t * 0.8, c = (a + r) / 2, lo = t * 0.8, hi = h - t * 0.8, my = h * 0.5, B = (x0, y0, x1, y1, k = 0.8, dz = 0.007) => blk || m.beam(x0, y0, e - dz, x1, y1, e - dz, t * k, T), ww = min(o.ww || 0.32, q === 'w' ? b - 0.22 : (b - t) / 2.06), wy = h * 0.4, wh = min(0.42, h * 0.42);
      if (q === '/') B(a, lo, r, hi); else if (q === '\\') B(r, lo, a, hi); else if (q === 'x') { B(a, lo, r, my, 0.7); B(r, lo, a, my, 0.62, 0.011); B(a, my, r, my, 0.8, 0.003); } else if (q === '-') B(a, my, r, my, 0.8, 0.003);
      else if (q === 'm') { B(c, lo, c, hi, 0.9, 0.004); for (const u of [-1, 1]) { const v = u < 0 ? a : r; B(v, lo, c, h * 0.62, 0.74); B(c, h * 0.66, v - (v - c) * 0.35, hi, 0.6, 0.011); } }
      if ('wWB'.includes(q)) { B(a, wy - 0.075, r, wy - 0.075, 0.8, 0.003); loch.push([c - ww / 2 - 0.05, c + ww / 2 + 0.05, wy - 0.05, wy + wh + 0.05]); m.window(c, wy, 0.008, ww, wh, q === 'w' || blk ? {} : { ...sc, sill: q === 'B' }); }
      if (q === 'd') { const tw = min(0.5, b - 0.14), th = min(0.94, h - 0.1); loch.push([c - tw / 2 - 0.05, c + tw / 2 + 0.05, 0, th + 0.06]); m.door(c, 0.01, 0.012, tw, th, { c: o.dc }); }
    });
    if (blk) m.blockwand(len, h, loch, { quer: k === 'e' || k === 'w' });
  });
}
// Giebeldreieck nach +z in der Ebene z = 0. kind: 'fach' Fachwerk, 'brett' senkrechte Schalung. hb = halbe Breite, h = Hoehe
function giebel(m, hb, h, o = {}) {
  const e = 0.024, T = { c: o.tc || P.oak }; if (m.bw?.block) o = { ...o, kind: 'brett', wall: { c: P.woodGrey, lay: LAY.PLANKS } }; face(m, [[-hb, 0, 0], [hb, 0, 0], [0, h, 0]], o.wall || { c: P.plaster, lay: LAY.PLASTER });
  if (o.kind === 'brett') { m.beam(-hb + 0.02, 0.04, e, hb - 0.02, 0.04, e, 0.08, T); return; }
  const k = o.k ?? 0.46, x1 = hb * (1 - k); m.beam(-hb + 0.04, 0.05, e, hb - 0.04, 0.05, e, 0.1, T); m.beam(-x1 + 0.03, h * k, e - 0.004, x1 - 0.03, h * k, e - 0.004, 0.085, T); m.beam(0, 0.08, e - 0.008, 0, h - 0.12, e - 0.008, 0.085, T);
  for (const s of [-1, 1]) { m.beam(s * hb * 0.55, 0.09, e - 0.011, s * x1 * 0.4, h * k - 0.03, e - 0.011, 0.075, T); if (o.win) m.window(s * hb * 0.24, 0.17, 0.008, 0.18, min(0.3, h * k - 0.26), { cross: false }); }
}
// Fachwerk vor einem gekappten Giebel (Trapez unter dem Krueppelwalm), nach +z. hb = halbe Breite unten, h = Firsthoehe, wy = Hoehe der Wand
function walmgiebel(m, hb, h, wy, o = {}) {
  const T = { c: o.tc || P.oak }, e = 0.024, x = y => hb * (1 - y / h), k = o.k ?? 0.5, yk = wy * k; if (m.bw?.block) { face(m, [[-hb, 0, 0.008], [hb, 0, 0.008], [x(wy), wy, 0.008], [-x(wy), wy, 0.008]], { c: P.woodGrey, lay: LAY.PLANKS }); m.beam(-hb + 0.05, 0.05, e, hb - 0.05, 0.05, e, 0.1, T); return; } m.beam(-hb + 0.05, 0.05, e, hb - 0.05, 0.05, e, 0.1, T); m.beam(-x(yk) + 0.02, yk, e - 0.004, x(yk) - 0.02, yk, e - 0.004, 0.085, T); m.beam(-x(wy) + 0.02, wy - 0.05, e - 0.004, x(wy) - 0.02, wy - 0.05, e - 0.004, 0.08, T);
  for (const s of [-1, 1]) { const q = o.post ?? 0.2; m.beam(s * q, 0.08, e - 0.008, s * q, yk, e - 0.008, 0.075, T); m.beam(s * (hb - 0.12), 0.09, e - 0.011, s * (q + 0.05), yk - 0.03, e - 0.011, 0.075, T); m.beam(s * (x(wy) - 0.03), wy - 0.06, e - 0.011, s * 0.05, yk + 0.03, e - 0.011, 0.07, T); }
  if (o.win !== false) m.window(0, 0.16, 0.008, 0.24, yk - 0.26, o.win || {});
}
// Blockhaus aus Rundholz mit ueberstehenden Eckkoepfen auf einem Steinkranz; dunkler Kern haelt die Fugen dicht
function block(m, w, d, h, o = {}) {
  const r = o.r || 0.08, n = max(3, Math.round(h / (r * 1.8))), s = h / n, e = o.e ?? 0.13, c = o.c || C.log, y0 = 0.1, k = () => ({ lay: LAY.TIMBER, c: tint(c, 0.84 + 0.3 * m.rnd()), cut: C.pale });
  m.box(0, 0, 0, w + 0.1, y0 + 0.03, d + 0.1, S.rub); m.box(0, y0, 0, w - r, h + s / 2, d - r, { c: tint(c, 0.4), skip: 'bt' });
  for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const y = y0 + s * (i + 0.5); trunk(m, -w / 2 - e, y, q * d / 2, w / 2 + e, y, q * d / 2, r, 6, k()); const f = i === n - 1 ? -r : e; trunk(m, q * w / 2, y + s / 2, -d / 2 - f, q * w / 2, y + s / 2, d / 2 + f, r, 6, k()); }
  return y0 + h;
}

// ---------- Zaeune ----------
// Zaun entlang eines Linienzugs: Pfosten etwa alle 0,9, durchlaufende Holme. wattle = Flechtwerk, latten = Staketen
function zaun(m, pts, o = {}) {
  const h = o.h || 0.42, post = { c: o.c || C.fence, lay: LAY.TIMBER }, rail = { c: o.rc || C.rail, lay: LAY.TIMBER, open: true };
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], len = hypot(bx - ax, bz - az), n = max(1, Math.round(len / (o.step || 0.92))), ux = (bx - ax) / len, uz = (bz - az) / len;
    for (let k = i ? 1 : 0; k <= n; k++) { const x = ax + ux * len * k / n, z = az + uz * len * k / n; m.beam(x, 0, z, x + (m.rnd() - 0.5) * 0.04, h * (1.02 + 0.14 * m.rnd()), z, 0.066, post); }
    if (o.wattle) { const q = { c: o.wc || lin('#b58f58'), lay: LAY.WICKER }, A = V(ax, 0.02, az), B = V(bx, 0.02, bz), D = V(ax, h * 0.86, az), E = V(bx, h * 0.86, bz); for (const s of [1, -1]) { const n0 = V(-uz * s * 0.018, 0, ux * s * 0.018), a = [A, B, E, D].map(p => p.clone().add(n0)); face(m, s > 0 ? a : a.reverse(), q); } flat(m, [[ax - uz * 0.018, az + ux * 0.018], [bx - uz * 0.018, bz + ux * 0.018], [bx + uz * 0.018, bz - ux * 0.018], [ax + uz * 0.018, az - ux * 0.018]], h * 0.86, { ...q, c: lin('#cfae76') }); continue; }
    if (o.latten) { const k = max(2, Math.round(len / 0.17)); for (let j = 0; j < k; j++) { const t = (j + 0.5) / k * len; m.at(ax + ux * t, 0.05, az + uz * t, atan2(-uz, ux), m => m.box(0, 0, 0.03, 0.085, h * (0.86 + 0.08 * m.rnd()), 0.022, { ...rail, c: o.latten === true ? C.rail : o.latten, open: undefined, skip: 'b', taper: 0.006 })); } }
    for (const k of o.rails || [0.4, 0.8]) m.beam(ax, h * k + (m.rnd() - 0.5) * 0.02, az, bx, h * k + (m.rnd() - 0.5) * 0.03, bz, 0.046, rail);
  }
}

// ---------- Kleinteile ----------
const eimer = (m, x, y, z, r = 0.085, o = {}) => { m.cyl(x, y, z, r * 0.78, r, r * 1.75, 8, { c: o.c || C.plank, lay: LAY.PLANKS, topO: { c: o.fill || C.water, lay: LAY.PLAIN, ao: 0.9 } }); m.cyl(x, y + r * 0.35, z, r * 0.86, r * 0.89, r * 0.2, 8, { ...S.iron, skip: 't' }); for (const [a, b] of [[0, 1], [1, 2]]) { const q = i => [x + cos(PI * i / 2) * r, y + r * 1.75 + sin(PI * i / 2) * r * 0.9]; m.beam(...q(a), z, ...q(b), z, 0.014, { ...S.iron, open: true }); } };
const bank = (m, x, z, l, ry = 0, o = {}) => m.at(x, o.y || 0, z, ry, m => { const h = o.h || 0.24; m.box(0, h - 0.04, 0, l, 0.04, 0.17, { c: o.c || C.plank, lay: LAY.PLANKS, rotUV: true, skip: '-' }); for (const s of [-1, 1]) m.box(s * (l / 2 - 0.09), 0, 0, 0.05, h - 0.04, 0.14, { c: P.oakLight, lay: LAY.PLANKS, skip: 'bt' }); });
const hocker = (m, x, z, o = {}) => { m.cyl(x, (o.y || 0) + 0.19, z, 0.105, 0.105, 0.045, 9, { c: o.c || C.plank, lay: LAY.PLANKS, bottom: true }); for (const a of [0.5, 2.6, 4.7]) m.beam(x + cos(a) * 0.1, o.y || 0, z + sin(a) * 0.1, x + cos(a) * 0.05, (o.y || 0) + 0.2, z + sin(a) * 0.05, 0.032, { ...S.oakL, open: true }); };
// Tisch auf gekreuzten Boecken
const tisch = (m, x, z, l, w, h, ry = 0, o = {}) => m.at(x, o.y || 0, z, ry, m => { m.box(0, h - 0.05, 0, l, 0.05, w, { c: o.c || C.plank, lay: LAY.PLANKS, rotUV: true, skip: '-' }); for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(s * (l / 2 - 0.12) + q * 0.012, 0, q * w * 0.42, s * (l / 2 - 0.12) + q * 0.012, h - 0.04, -q * w * 0.3, 0.05, { ...S.oakL, open: true }); m.beam(-l / 2 + 0.12, h * 0.44, 0, l / 2 - 0.12, h * 0.44, 0, 0.04, { ...S.oakL, open: true }); });
// Leiter zwischen Fuss- und Kopfpunkt; die Sprossen liegen quer zur Laufrichtung
function leiter(m, ax, ay, az, bx, by, bz, w = 0.26, o = {}) { const l = hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * w / 2, nz = (bx - ax) / l * w / 2, n = max(3, Math.round(hypot(l, by - ay) / 0.2)), c = { c: o.c || C.rail, lay: LAY.TIMBER }; for (const s of [-1, 1]) m.beam(ax + nx * s, ay, az + nz * s, bx + nx * s * 0.86, by, bz + nz * s * 0.86, 0.04, c); for (let i = 1; i < n; i++) { const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t; m.beam(x - nx, y, z - nz, x + nx, y, z + nz, 0.026, { ...c, open: true }); } }
// Rad stehend in der xy-Ebene, leichter als m.wheel: Felge als Ring, sechs Speichen
function rad(m, x, y, z, r, o = {}) {
  const n = 12, c = { c: o.c || C.redOak, lay: LAY.TIMBER }, t = o.t || 0.05, w = r * 0.16, Q = (a, q, s) => V(x + cos(a) * q, y + sin(a) * q, z + s * t / 2);
  for (let i = 0; i < n; i++) { const a = 2 * PI * i / n, b = 2 * PI * (i + 1) / n; face(m, [Q(a, r - w, 1), Q(a, r, 1), Q(b, r, 1), Q(b, r - w, 1)], c); face(m, [Q(b, r - w, -1), Q(b, r, -1), Q(a, r, -1), Q(a, r - w, -1)], c); face(m, [Q(a, r, 1), Q(a, r, -1), Q(b, r, -1), Q(b, r, 1)], { ...S.iron }); face(m, [Q(a, r - w, -1), Q(a, r - w, 1), Q(b, r - w, 1), Q(b, r - w, -1)], c); }
  for (let i = 0; i < 3; i++) { const a = PI * i / 3 + (o.a || 0.2); m.beam(x - cos(a) * (r - w), y - sin(a) * (r - w), z, x + cos(a) * (r - w), y + sin(a) * (r - w), z, t * 0.62, { ...c, open: true }); }
  m.push(); m.move(x, y, z - t); m.rotX(H); m.cyl(0, 0, 0, r * 0.17, r * 0.15, t * 2, 7, { c: P.oak, bottom: true }); m.pop();
}
// zweiraedriger Handkarren, Deichsel nach -x; fn beladet die Pritsche (Ursprung Mitte Ladeflaeche)
function karren(m, x, z, ry, fn, o = {}) {
  m.at(x, 0, z, ry, m => { const r = o.r || 0.23, y = r + 0.03, l = o.l || 0.78, w = o.w || 0.5, p = { c: o.c || C.plank, lay: LAY.PLANKS, rotUV: true };
    m.box(0, y, 0, l, 0.045, w, { ...p, skip: '-' }); for (const s of [-1, 1]) { m.box(0, y + 0.045, s * (w / 2 - 0.015), l, 0.15, 0.03, p); m.beam(-l / 2 - 0.5, y - 0.09, s * w * 0.3, l / 2, y - 0.02, s * w * 0.34, 0.042, S.oakL); rad(m, 0.04, r, s * (w / 2 + 0.06), r, { c: o.rc }); } m.box(l / 2 - 0.015, y + 0.045, 0, 0.03, 0.15, w - 0.05, p); m.beam(0.04, r, -w / 2 - 0.09, 0.04, r, w / 2 + 0.09, 0.05, S.oak); m.beam(-l / 2 - 0.46, y - 0.085, -w * 0.3, -l / 2 - 0.46, y - 0.085, w * 0.3, 0.035, { ...S.oakL, open: true }); m.beam(-l / 2 + 0.05, 0, 0, -l / 2 + 0.05, y, 0, 0.045, { ...S.oakL, open: true });
    if (fn) m.at(0, y + 0.045, 0, 0, fn); });
}
// Schubkarre: ein Rad vorn (+x), zwei Holme nach hinten
function schub(m, x, z, ry, fn) {
  m.at(x, 0, z, ry, m => { const p = { c: C.plank, lay: LAY.PLANKS, rotUV: true }; rad(m, 0.42, 0.14, 0, 0.14, { t: 0.045 }); for (const s of [-1, 1]) { m.beam(0.44, 0.15, s * 0.06, -0.62, 0.3, s * 0.2, 0.04, S.oakL); m.beam(-0.2, 0, s * 0.17, -0.18, 0.24, s * 0.15, 0.04, { ...S.oakL, open: true }); } m.box(0, 0.23, 0, 0.5, 0.035, 0.32, { ...p, skip: '-' }); m.box(0.24, 0.26, 0, 0.03, 0.17, 0.32, p); for (const s of [-1, 1]) m.box(0, 0.26, s * 0.15, 0.46, 0.1, 0.025, p); if (fn) m.at(0, 0.265, 0, 0, fn); });
}
// ausgehoehlter Baumstamm als Trog, Laenge entlang x
function trog(m, x, z, l, ry, o = {}) { m.at(x, o.y || 0, z, ry, m => { const h = o.h || 0.24, w = o.w || 0.26, y = 0.05 + h, c = { c: o.c || C.logG, lay: LAY.TIMBER, rotUV: true }; m.box(0, 0.05, 0, l, h, w, { ...c, taper: -0.02, topO: { c: tint(c.c, 1.12) } }); m.quad(V(-l / 2 + 0.05, y + 0.004, w / 2 - 0.03), V(l / 2 - 0.05, y + 0.004, w / 2 - 0.03), V(l / 2 - 0.05, y + 0.004, -w / 2 + 0.03), V(-l / 2 + 0.05, y + 0.004, -w / 2 + 0.03), { c: o.fill || C.water, noAO: true, lay: o.lay ?? LAY.PLAIN }); for (const s of [-1, 1]) m.box(s * (l / 2 - 0.12), 0, 0, 0.09, 0.06, w + 0.06, S.oakL); }); }
// duenne Flaeche mit Vorder- und Rueckseite (gleiche Teilung, damit nichts durchblitzt); k = Helligkeit der Rueckseite
const zweis = (m, pts, o, k = 0.78) => { for (let i = 1; i < pts.length - 1; i++) { face(m, [pts[0], pts[i], pts[i + 1]], o); face(m, [pts[0], pts[i + 1], pts[i]], { ...o, c: tint(o.c, k) }); } };
// Tuch ueber einer Stange entlang x: vorn und hinten unterschiedlich lang, beidseitig sichtbar
function decke(m, x, y, z, w, a, b, o = S.team) { const R = [[-b, -0.05], [-b * 0.4, -0.045], [0.012, -0.03], [0.03, 0], [0.012, 0.03], [-a * 0.4, 0.045], [-a, 0.05]]; sheet(m, R.map(([dy, dz]) => [-1, -0.33, 0.33, 1].map((q, j) => V(x - q * w / 2, y + dy, z + dz + (dy < -0.05 ? 0.012 * (j % 2) : 0)))), { ...o, two: true }); }
// Laterne: vier leuchtende Scheiben und eine kleine Flamme (Anker torch brennt nur nachts)
function laterne(m, x, y, z, s = 1) { m.at(x, y, z, 0, m => { m.scale(s); m.box(0, 0, 0, 0.11, 0.02, 0.11, { ...S.iron, skip: '-' }); m.box(0, 0.02, 0, 0.08, 0.11, 0.08, { c: lin('#e8b45a'), lay: LAY.GLOW, ao: 0, noAO: true, skip: 'bt' }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * 0.045, 0.02, b * 0.045, 0.014, 0.11, 0.014, { ...S.iron, skip: 'bt' }); m.cyl(0, 0.13, 0, 0.085, 0.015, 0.06, 6, S.iron); m.anchor('torch', 0, 0.045, 0, { s: 0.15 * s }); }); }
const wimpel = (m, x, y, z, l, h, o = {}) => m.flag(x, y, z, l, h, { cut: 0.95, ...o });
const fels = (m, x, y, z, r, c = P.rock, o = {}) => m.blob(x, y, z, r, { c, lay: LAY.PLAIN, nu: 6, nv: 4, noise: 0.24, sq: 0.72, flat: true, ...o });
// Busch, Polster, Blumen
const busch = (m, x, y, z, r, c = P.leaf, o = {}) => m.blob(x, y, z, r, { c, lay: LAY.LEAF, nu: 6, nv: 4, noise: 0.22, sq: 0.85, ...o });
const blume = (m, x, z, h, c, o = {}) => { m.beam(x, o.y || 0, z, x + 0.01, (o.y || 0) + h, z, 0.016, { c: P.leaf, lay: LAY.PLAIN, open: true }); ball(m, x + 0.01, (o.y || 0) + h, z, o.r || 0.035, c); };
// Werkzeug an die Wand gelehnt: Stiel von (x,0,z) nach oben-hinten (-z), kind = Kopf
function geraet(m, x, z, ry, kind, h = 0.72, o = {}) {
  m.at(x, o.y || 0, z, ry, m => { const tz = -0.12, st = { c: C.rail, lay: LAY.TIMBER, open: true }; m.beam(0, 0.02, 0, 0, h, tz, 0.026, st);
    if (kind === 'schaufel') { m.push(); m.move(0, h, tz); m.rotX(-0.16); m.box(0, -0.02, 0, 0.13, 0.17, 0.018, { ...S.steel, taper: 0.004 }); m.pop(); } else if (kind === 'gabel') { for (const s of [-1, 0, 1]) m.beam(s * 0.04, h, tz, s * 0.05, h + 0.17, tz - 0.03, 0.013, { ...S.steel, open: true }); m.beam(-0.055, h, tz, 0.055, h, tz, 0.018, S.steel); } else if (kind === 'rechen') { m.beam(-0.13, h, tz, 0.13, h, tz, 0.028, S.oakL); for (let i = 0; i < 6; i++) m.beam(-0.11 + i * 0.044, h, tz, -0.11 + i * 0.044, h + 0.01, tz + 0.06, 0.012, S.oakL); }
    else if (kind === 'axt') { m.box(0.045, h - 0.09, tz + 0.012, 0.12, 0.09, 0.03, { ...S.steel, taper: 0.004 }); } else if (kind === 'hacke') { m.beam(-0.15, h - 0.03, tz + 0.01, 0, h + 0.02, tz, 0.03, S.steel); m.beam(0, h + 0.02, tz, 0.15, h - 0.03, tz + 0.01, 0.03, S.steel); } else if (kind === 'besen') { m.cyl(0, h - 0.05, tz, 0.022, 0.06, 0.2, 6, { c: C.strawD, lay: LAY.STRAW }); } });
}
// Geweih nach +z an der Wand, Spannweite s
function geweih(m, x, y, z, s = 0.4) { m.at(x, y, z, 0, m => { m.box(0, -0.05, 0.015, 0.1, 0.14, 0.03, { c: C.plankD, lay: LAY.PLANKS }); m.box(0, -0.02, 0.05, 0.05, 0.07, 0.05, { c: C.bone }); const c = { c: C.bone, lay: LAY.PLAIN, skip: '' }; for (const q of [-1, 1]) { stem(m, q * 0.02, 0.03, 0.05, q * s * 0.4, s * 0.32, 0.1, 0.017, 0.014, 4, c); stem(m, q * s * 0.4, s * 0.32, 0.1, q * s * 0.46, s * 0.8, 0.06, 0.014, 0.004, 4, c); stem(m, q * s * 0.2, s * 0.17, 0.08, q * s * 0.16, s * 0.52, 0.11, 0.011, 0.003, 4, c); stem(m, q * s * 0.42, s * 0.5, 0.09, q * s * 0.64, s * 0.62, 0.1, 0.01, 0.003, 4, c); } }); }
// Holzbeuge: Schnittflaechen zeigen nach +z. l = Laenge, h = Hoehe, d = Scheitlaenge
function beuge(m, x, y, z, l, h, d, o = {}) {
  const r = o.r || 0.062, n = Math.round(l / (r * 2.02)), k = Math.round(h / (r * 1.78));
  m.at(x, y, z, o.ry || 0, m => { m.box(0, 0, -0.03, l - 0.06, h - 0.07, d - 0.08, { c: C.hideD, lay: LAY.BARK, skip: 'b' });
    for (let j = 0; j < k; j++) for (let i = 0; i < n - (j % 2); i++) { const px = -l / 2 + r * (1 + (j % 2)) + i * r * 2.02, py = r + j * r * 1.78, R = r * (0.86 + 0.2 * m.rnd()), a0 = m.rnd() * 6, q = Array.from({ length: 5 }, (_, e) => { const a = a0 + 2 * PI * e / 5; return [px + cos(a) * R, py + sin(a) * R]; }), zf = d / 2 + (m.rnd() - 0.5) * 0.05; face(m, q.map(([u, v]) => V(u, v, zf)), { c: tint(C.pale, 0.82 + 0.28 * m.rnd()), lay: LAY.TIMBER }); for (let e = 0; e < 5; e++) { const [ax, ay] = q[e], [bx, by] = q[(e + 1) % 5]; face(m, [[bx, by, zf], [ax, ay, zf], [ax, ay, zf - 0.12], [bx, by, zf - 0.12]], { c: C.hideD, lay: LAY.BARK }); } } });
}
// Fichte aus gezackten Astkraenzen
function fichte(m, x, z, h, r, o = {}) {
  if (h > 2) { m.cyl(x, 0, z, r * 0.12, r * 0.05, h * 0.5, 6, { c: C.hideD, lay: LAY.BARK, skip: 't' }); m.anchor('baum', x, 0, z, { art: 'spruce', h: h * 1.2 }); return; } // ausgewachsen: ein echter Baum aus dem Wald
  const n = o.n || 5, k = o.seg || 8, y0 = h * 0.12; m.cyl(x, 0, z, r * 0.15, r * 0.06, h * 0.7, 6, { c: C.hideD, lay: LAY.BARK });
  for (let i = 0; i < n; i++) { const t = i / n, yb = y0 + (h - y0) * t * 0.9, yt = min(h, yb + (h - y0) * 1.75 / n), R = r * (1 - t * 0.86), a0 = i * 0.9, c = blend(C.needle, C.needleL, t * 0.8 + 0.15 * m.rnd()), Q = j => { const a = a0 + PI * j / k, q = j % 2 ? R * 0.7 : R * (0.94 + 0.12 * m.rnd()); return V(x + cos(a) * q, yb + (j % 2 ? 0.07 * R / r : 0), z + sin(a) * q); }, pts = Array.from({ length: 2 * k }, (_, j) => Q(j)), top = V(x, yt, z), sw = p => 0.12 * min(1, p.y / 3); pts.forEach((p, j) => { const q = pts[(j + 1) % (2 * k)]; face(m, [q, p, top], { c, lay: LAY.LEAF, up: 0.3, sway: sw, ao: 1 }); face(m, [p, q, V(x, yb + 0.16, z)], { c: tint(c, 0.55), lay: LAY.LEAF, ao: 0.5 }); }); }
}
// Laubbaum: Hier steht nur der Stamm, die Krone setzt der Wald (flora.js, Anker 'baum'). balls [x,y,z,r] geben die Hoehe
function laub(m, x, z, h, balls, cols, o = {}) {
  const r = (o.r || 0.13) * 0.6, H = Math.max(...balls.map(b => b[1] + b[3])); m.cyl(x, 0, z, r, r * 0.7, h * 0.7, 7, { c: o.bark || lin('#7a6048'), lay: LAY.BARK, skip: 't' }); m.anchor('baum', x, 0, z, { art: 'beech', h: H * 1.15 });
}
// Heuhaufen als weicher Kegelstumpf
const heu = (m, x, z, r, h, c = C.straw) => { m.cyl(x, 0, z, r, r * 0.72, h * 0.5, 9, { c: tint(c, 0.92), lay: LAY.STRAW, skip: 't' }); m.cyl(x, h * 0.5, z, r * 0.72, r * 0.1, h * 0.5, 9, { c, lay: LAY.STRAW }); };
// Wandausleger mit Volute, an dem fn sein Zeichen haengt (Ursprung Ringunterkante, Ausleger nach +z)
function ausleger(m, x, y, z, l, ry, fn) { m.at(x, y, z, ry, m => { m.beam(0, 0, 0, 0, 0, l, 0.035, S.iron); m.beam(0, -0.22, 0.01, 0, -0.01, l * 0.55, 0.026, S.iron); m.beam(0, 0.0, l * 0.3, 0, 0.12, l * 0.62, 0.02, S.iron); m.beam(0, 0.12, l * 0.62, 0, 0, l * 0.92, 0.02, S.iron); for (const s of [-1, 1]) m.beam(0, 0, l * 0.62 + s * 0.09, 0, -0.09, l * 0.62 + s * 0.09, 0.014, S.iron); m.at(0, -0.09, l * 0.62, H, fn); }); }

// =====================================================================================================================
// Gruppe 1: Lager, Wald, Wasser
// =====================================================================================================================
// Lagerhalle: ueberdachtes Fachwerk-Lagerhaus mit offenen Ladebuchten, neun Bohlenfeldern, Giebelkran und Kerbtafel
function stock(m, v) {
  const tone = ['#c79f6b', '#b48a57', '#d0ab78', '#a98253', '#bd9561'].map(lin);
  const R = v % 2 ? { c: P.tileOld, lay: LAY.TILE } : { c: P.shingle, lay: LAY.SHINGLE };
  const wall = v % 2 ? P.plasterWarm : P.plaster;
  platte(m, [[-1.92, -1.92], [1.92, -1.92], [1.92, 1.92], [-1.92, 1.92]], C.soilD, { y: 0.012 });
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.at((i - 1) * 1.24, 0, (j - 1) * 1.24, (i + j + v) % 2 ? H : 0, m => { for (let k = 0; k < 5; k++) m.box(0, 0.008 * ((k * 7 + i + j) % 2), (k - 2) * 0.236, 1.18, 0.052, 0.222, { c: tint(pick(tone, k * 3 + i + 2 * j), 0.92 + 0.14 * m.rnd()), lay: LAY.PLANKS, rotUV: true, noAO: true, taper: 0.006 }); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) m.box(s * 0.52, 0.056, (k - 2) * 0.236, 0.03, 0.012, 0.03, { ...S.iron, noAO: true }); });
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m.anchor('slot', (i - 1) * 1.24, 0.064, (j - 1) * 1.24);
  for (const s of [-1, 1]) { m.box(s * 0.62, 0, 0, 0.05, 0.045, 3.72, { ...S.oak, noAO: true }); m.box(s * 1.89, 0, 0, 0.09, 0.09, 3.88, { ...S.oakL, noAO: true }); m.box(0, 0, s * 1.89, 3.69, 0.09, 0.09, { ...S.oakL, rotUV: true, noAO: true }); }
  // Drei Stapel pro Seite. Das mittlere Feld und die hintere Ladekante
  // müssen auch unterhalb der Hüfte für Bretter und Fässer frei bleiben.
  const h = 2.08;
  for (const sz of [-1, 1]) for (const sx of [-1, 1]) {
    const x = sx * 1.86, z = sz * 1.86;
    m.box(x, 0, z, 0.26, 0.22, 0.26, { ...S.ashD, taper: 0.015 });
    m.box(x, 0.22, z, 0.17, h - 0.22, 0.17, { ...S.oakL, taper: 0.006 });
    // Längere Kopfbänder stützen die frei durchlaufenden Balken.
    m.beam(sx * 1.13, h - 0.10, z, x, h - 0.65, z, 0.09, S.oak);
    m.beam(x, h - 0.10, sz * 1.13, x, h - 0.65, z, 0.09, S.oak);
  }
  for (const s of [-1, 1]) {
    m.box(s * 1.86, h - 0.08, 0, 0.16, 0.14, 3.92, { ...S.oakL, rotUV: true });
    m.box(0, h - 0.13, s * 1.86, 3.94, 0.19, 0.16, S.oakL);
  }
  m.box(0, h - 0.08, 0, 0.14, 0.14, 3.74, { ...S.oak, rotUV: true });
  // Satteldach mit Fachwerkgiebeln, Speicherluke und Dachüberstand (ov: 0.28)
  m.gable(0, h + 0.04, 0, 3.96, 3.96, 1.48, { axis: 'x', ...R, ov: 0.28, gable: false });
  for (const s of [-1, 1]) m.at(s * 1.88, h + 0.04, 0, s * H, m => {
    giebel(m, 1.88, 1.48, { wall: { c: wall, lay: LAY.PLASTER }, tc: P.oak, k: 0.48, win: false });
    // geschlossene/halb geöffnete Dachbodenluke im Giebel
    m.box(0, 0.22, 0.025, 0.56, 0.68, 0.05, S.plkP);
    m.box(0, 0.2, 0.04, 0.62, 0.05, 0.08, S.oakL);
    m.box(0, 0.9, 0.04, 0.62, 0.05, 0.08, S.oakL);
    for (const q of [-1, 1]) m.box(q * 0.29, 0.2, 0.04, 0.05, 0.72, 0.08, S.oakL);
    m.beam(-0.22, 0.36, 0.055, 0.22, 0.36, 0.055, 0.024, S.iron);
    m.beam(-0.22, 0.74, 0.055, 0.22, 0.74, 0.055, 0.024, S.iron);
  });
  // Firstbalken und kleiner Firstwimpel
  m.box(0, h + 1.5, 0, 4.46, 0.09, 0.11, S.oak);
  m.at(1.75, h + 1.52, 0, PI, m => wimpel(m, 0, 0, 0, 0.68, 0.34, { pole: 0.7 }));
  // Giebelkran mit Ausleger, Rolle, Seil und Eisenhaken vorn über der Ladebucht
  m.at(-1.88, h + 0.96, 0, -H, m => {
    m.beam(0, 0.16, -0.35, 0, 0.24, 1.05, 0.09, S.oakL);
    m.beam(0, -0.36, 0.0, 0, 0.18, 0.62, 0.065, S.oakL);
    m.push(); m.move(-0.04, 0.14, 0.96); m.rotZ(-H); m.cyl(0, 0, 0, 0.08, 0.08, 0.085, 9, { ...S.oak, bottom: true }); m.pop();
    m.beam(0, 0.14, 1.02, 0, -1.05, 1.02, 0.02, { c: C.rope, open: true });
    m.box(0, -1.12, 1.02, 0.065, 0.1, 0.048, { ...S.oak, skip: '-' });
    m.beam(0, -1.12, 1.02, 0, -1.22, 1.02, 0.024, S.iron);
    m.beam(0, -1.22, 1.02, 0, -1.25, 1.09, 0.024, S.iron);
    m.beam(0, -1.25, 1.09, 0, -1.18, 1.12, 0.02, S.iron);
  });
  // Laterne und Kerbtafel an den vorderen Eckpfosten
  laterne(m, -1.86, 1.38, 1.98);
  m.at(1.48, 0.67, 1.86, 0, m => {
    for (const x of [-0.16, 0.16]) m.beam(x, 1.08, 0.10, x, 1.34, 0.055, 0.026, S.oak);
    m.box(0, 0.72, 0.1, 0.46, 0.36, 0.035, { c: lin('#3d4a44'), lay: LAY.PLAIN, skip: '-' });
    for (const [y, l] of [[0.7, 0.5], [1.08, 0.5]]) m.beam(-l / 2, y, 0.105, l / 2, y, 0.105, 0.045, S.oakL);
    const k = { c: P.white, lay: LAY.PLAIN, open: true, noAO: true };
    for (let g = 0; g < 2; g++) for (let i = 0; i < 4 + g; i++) {
      const x = -0.17 + g * 0.2 + i * 0.036;
      if (i < 4) m.beam(x, 0.84, 0.122, x + 0.006, 1.0, 0.122, 0.014, k);
      else m.beam(-0.19, 0.86, 0.125, -0.045, 0.99, 0.125, 0.014, k);
    }
  });
}

// Holzfaellerhuette: Blockhaus mit bemoostem Schindeldach, Brennholz unter dem Schleppdach, Stammlager und Saegebock
function woodcutter(m, v, level, style, site) {
  const cx = -0.5, cz = -0.62, w = 1.6, d = 1.3, h = 0.84, log = [C.log, C.logG, C.logR][v % 3], sh = [P.shingle, P.woodGrey, lin('#8a6a4c')][v % 3];
  const at = site?.at ?? ((progress, draw) => draw());
  const y = 0.1 + h, rh = 0.76;
  at(0.06, () => fleck(m, -0.1, 0.85, 1.15, 0.6, C.path));
  at(0.96, () => fleck(m, 0.14, 0.86, 0.42, 0.4, C.dust, { y: 0.022, n: 9, j: 0.25, lay: LAY.PLAIN }));
  at(0.98, () => fleck(m, -0.86, 1.02, 0.3, 0.26, C.dust, { y: 0.022, n: 8, j: 0.28, lay: LAY.PLAIN }));
  m.at(cx, 0, cz, 0, m => {
    if (!site) block(m, w, d, h, { c: log });
    else {
      // Match the six interlocking courses of block(), starting with the single delivery at 56%.
      const step = h / 6, wood = () => ({ lay: LAY.TIMBER, c: tint(log, 0.84 + 0.3 * m.rnd()), cut: C.pale });
      at(0.18, () => m.box(0, 0, 0, w + 0.1, 0.13, d + 0.1, S.rub));
      at(0.69, () => m.box(0, 0.1, 0, w - 0.08, h + step / 2, d - 0.08, { c: tint(log, 0.4), skip: 'bt' }));
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        const height = 0.1 + step * (i + 0.5), end = d / 2 + (i === 5 ? -0.08 : 0.13);
        at(0.565 + 0.024 * i, () => trunk(m, -w / 2 - 0.13, height, s * d / 2, w / 2 + 0.13, height, s * d / 2, 0.08, 6, wood()));
        at(0.575 + 0.024 * i, () => trunk(m, s * w / 2, height + step / 2, -end, s * w / 2, height + step / 2, end, 0.08, 6, wood()));
      }
    }
    // The rear scaffold post sits inside the overhang until its upper section comes down.
    at(0.94, () => m.gable(0, y, 0, w, d, rh, { lay: LAY.SHINGLE, c: sh, gable: false, ov: 0.2, og: 0.22, sag: 0.03, edge: C.beam }));
    for (const s of [-1, 1]) m.at(s * (w / 2 + 0.01), y, 0, s * H, m => {
      at(0.8 + s * 0.01, () => giebel(m, d / 2, rh, { kind: 'brett', wall: { c: tint(log, 0.92), lay: LAY.PLANKS } }));
      at(0.945, () => m.window(0, 0.2, 0.004, 0.2, 0.22, { cross: true }));
    });
    for (const [yy, z] of [[y + rh - 0.09, 0], [y - 0.02, d / 2 - 0.02], [y - 0.02, -d / 2 + 0.02]]) for (const s of [-1, 1]) at(z ? 0.70 : 0.75, () => trunk(m, s * (w / 2 - 0.1), yy, z, s * (w / 2 + 0.2), yy, z, 0.06, 6, { lay: LAY.TIMBER, c: log }));
    at(1, () => {
      for (const [s, x, z, r] of [[1, -0.5, 0.62, 0.3], [1, 0.1, 0.86, 0.22], [1, 0.62, 0.45, 0.17], [-1, 0.2, 0.6, 0.34], [-1, -0.5, 0.8, 0.24]]) aufDach(m, 0, y, 0, d / 2, rh, s, m => moos(m, x, 0.088, z, r, m.rnd() > 0.4 ? C.moosDach : C.moosDachD));
    });
    at(0.72, () => m.door(-0.36, 0.06, d / 2 + 0.075, 0.44, 0.76, { c: C.plankD }));
    at(0.4, () => m.box(-0.36, 0, d / 2 + 0.2, 0.62, 0.07, 0.22, S.cap));
    at(0.83, () => m.window(0.34, 0.42, d / 2 + 0.075, 0.26, 0.26, { shut: true, sc: P.white, team: 0.9 }));
    at(0.83, () => {
      m.at(-w / 2 - 0.075, 0, 0, -H, m => m.window(0.05, 0.42, 0.0, 0.26, 0.26)); m.at(0, 0, -d / 2 - 0.075, PI, m => m.window(-0.2, 0.42, 0.0, 0.26, 0.26));
    });
    at(0.95, () => m.chimney(0.42, y + 0.26, -0.3, 0.86, { t: 0.27, c: P.rubble }));
  });
  m.at(0.94, 0, -0.95, 0, m => {
    at(0.92, () => beuge(m, 0, 0.05, 0.03, 0.84, 0.66, 0.5));
    at(0.63, () => m.box(0, 0, 0.03, 0.9, 0.05, 0.5, S.oakL));
    for (const s of [-1, 1]) at(0.74 + s * 0.025, () => {
      m.box(s * 0.46, 0, 0.32, 0.07, 0.84, 0.07, S.oakL);
      m.box(s * 0.46, 0, -0.32, 0.07, 1.08, 0.07, S.oakL);
    });
    at(0.90, () => pult(m, 0, 0.83, 0, 0.94, 0.72, 0.26, { lay: LAY.SHINGLE, c: tint(sh, 1.08), ov: 0.12, edge: C.beam }));
  });
  const T = (x, y, z0, z1, r, c) => trunk(m, x, y, z0, x, y, z1, r, 8, { c: lin(c) });
  at(0.93, () => { T(0.86, 0.13, 1.4, -0.36, 0.13, '#86633f'); T(1.13, 0.12, 1.34, -0.4, 0.12, '#7a5a3c'); T(1.375, 0.115, 1.42, -0.3, 0.115, '#8d6a45'); });
  at(0.94, () => { T(1.0, 0.345, 1.37, -0.33, 0.12, '#92704a'); T(1.25, 0.335, 1.3, -0.36, 0.115, '#7d5c3a'); });
  at(0.95, () => T(1.12, 0.545, 1.35, -0.3, 0.11, '#8a673f'));
  at(0.93, () => { m.box(0.7, 0, 0.9, 0.09, 0.09, 0.12, { ...S.pale, taper: 0.03 }); m.box(0.7, 0, -0.05, 0.09, 0.09, 0.12, { ...S.pale, taper: 0.03 }); });
  at(0.96, () => m.at(0.33, 0, 0.88, 0, m => { for (const z of [-0.22, 0.22]) for (const s of [-1, 1]) m.beam(-s * 0.17, 0, z + s * 0.018, s * 0.13, 0.52, z + s * 0.018, 0.045, S.oakL); m.beam(0, 0.2, -0.22, 0, 0.2, 0.22, 0.04, S.oakL); trunk(m, 0.1, 0.08, 0.3, -0.12, 0.08, 0.52, 0.08, 7); })); // was auf dem Bock und dem Klotz liegt, zeichnet js/render/werkstueck-dienste.js
  at(0.98, () => m.at(-0.98, 0, 1.02, 0, m => { trunk(m, 0, 0, 0, 0, 0.3, 0, 0.17, 9, { c: lin('#7a5a3c') }); for (const [x, z, a] of [[-0.28, 0.12, 0.4], [-0.34, -0.12, 1.2], [-0.24, -0.30, 1.9]]) m.at(x, 0, z, a, m => { m.beam(-0.13, 0.045, 0, 0.13, 0.045, 0, 0.08, { c: C.pale, lay: LAY.TIMBER }); }); }));
  at(0.91, () => zaun(m, [[-1.42, 0.3], [-1.42, 1.42], [-0.95, 1.42]], { h: 0.4 }));
  at(1, () => { busch(m, -1.32, 0.06, 0.62, 0.15, C.moss); busch(m, -1.3, 0.05, 0.84, 0.11, P.leaf); });
  // Set both end pairs before the ridge, then fill the span. Keep the detail seed intact.
  if (site) m.at(cx, 0, cz, 0, m => {
    for (const [x, progress] of [[-0.74, 0.71], [0.74, 0.73], [-0.25, 0.76], [0.25, 0.78]]) at(progress, () => {
      for (const s of [-1, 1]) m.beam(x, y - 0.04, s * d / 2, x, y + rh - 0.06, 0, 0.085, S.oakL);
    });
    at(0.74, () => m.beam(-w / 2, y + rh - 0.09, 0, w / 2, y + rh - 0.09, 0, 0.10, S.oak));
    for (const z of [-d / 4, d / 4]) at(z < 0 ? 0.84 : 0.86, () => {
      const height = y + rh / 2 - 0.10;
      m.beam(-w / 2, height, z, w / 2, height, z, 0.075, S.oak);
    });
  });
}

// Forsthaus: moosgruenes Nurdachhaus, Samenfichte, Pflanzbeete mit Setzlingen und Schubkarre
function forester(m, v) {
  const cx = -0.62, cz = -0.52, w = 1.5, d = 1.55, h = 1.62, grun = [lin('#7f9a48'), lin('#6f8f55'), lin('#94a04c')][v % 3];
  fleck(m, -0.1, 1.0, 0.85, 0.42, C.path);
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w + 0.12, 0.14, d + 0.1, S.rub); quer(m, 0, 0.14, 0, m => { m.gable(0, 0, 0, d, w, h, { lay: LAY.SHINGLE, c: grun, gable: false, ov: 0.03, og: 0.2, th: 0.1, ridge: false, edge: C.beam }); m.beam(-d / 2 - 0.24, h + 0.12, 0, d / 2 + 0.24, h + 0.12, 0, 0.13, { c: C.beam }); });
    for (const s of [-1, 1]) m.at(0, 0.14, s * d / 2, s > 0 ? 0 : PI, m => { giebel(m, w / 2, h, { kind: 'brett', wall: { c: lin('#cfa472'), lay: LAY.PLANKS } }); for (const q of [-1, 1]) m.beam(q * w * 0.46, 0.0, 0.2, -q * 0.09, h + 0.3, 0.2, 0.07, { c: C.beam }); });
    for (const [s, x, z, r] of [[1, -0.3, 0.8, 0.3], [1, 0.4, 1.3, 0.26], [-1, 0.2, 0.7, 0.33], [-1, -0.4, 1.35, 0.27], [1, 0.1, 1.55, 0.2]]) quer(m, 0, 0.14, 0, m => aufDach(m, 0, 0, 0, w / 2, h, s, m => moos(m, x, 0.054, z, r, m.rnd() > 0.5 ? C.moosDach : C.moosDachD)));
    m.door(-0.06, 0.12, d / 2 + 0.004, 0.42, 0.78, { c: P.white, fc: C.beam }); m.box(-0.06, 0, d / 2 + 0.17, 0.62, 0.1, 0.24, S.cap); geweih(m, -0.06, 1.1, d / 2 + 0.01, 0.34); m.at(0, 0, -d / 2, PI, m => m.window(0, 0.5, 0.004, 0.28, 0.34));
    m.chimney(-0.34, 0.95, -0.42, 0.98, { t: 0.25 });
  });
  fichte(m, 1.0, -0.98, 3.1, 0.52, { n: 6 });
  // zwei Pflanzbeete mit Flechtrand, abgestufte Setzlinge
  for (const [z0, z1, k] of [[-0.42, 0.42, 0], [0.62, 1.42, 1]]) {
    const x0 = 0.55, x1 = 1.42, zm = (z0 + z1) / 2; m.box((x0 + x1) / 2, 0, zm, x1 - x0, 0.09, z1 - z0, { c: C.soilD, lay: LAY.SOIL, noAO: true }); for (const [a, b, c, e] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) { m.beam(a, 0.06, b, c, 0.06, e, 0.05, { ...S.pale, tw: 0.045 }); m.box(a, 0, b, 0.07, 0.16, 0.07, S.oakL); }
    for (let i = 0; i < 9; i++) { const x = x0 + 0.17 + (i % 3) * 0.265, z = z0 + 0.15 + Math.floor(i / 3) * 0.26, g = 0.16 + 0.1 * k + 0.05 * m.rnd(); if (k && i === 3) continue; // An der Beetkante wechselt ein Setzling zwischen Erde und Händen (werkstueck-hof.js).
      if (k) { stem(m, x, 0.08, z, x + 0.01, 0.1 + g, z, 0.012, 0.01, 4, { c: C.hideD }); busch(m, x + 0.01, 0.12 + g, z, 0.085, i % 2 ? lin('#8fbf4c') : lin('#76a83e'), { nu: 5, nv: 4 }); } else { m.cone(x, 0.1, z, 0.09, g * 0.75, 6, { c: C.needleL, lay: LAY.LEAF }); m.cone(x, 0.1 + g * 0.42, z, 0.065, g * 0.75, 6, { c: lin('#7cab54'), lay: LAY.LEAF }); } }
  }
  // Schubkarre mit Ballen-Setzlingen, Eimer, Spaten
  schub(m, -0.84, 1.14, -0.1, m => { for (const [x, z, h2] of [[-0.12, -0.05, 0.2], [0.05, 0.06, 0.26], [0.13, -0.07, 0.18]]) { m.blob(x, 0.04, z, 0.075, { c: C.soilD, lay: LAY.SOIL, nu: 5, nv: 3 }); m.cone(x, 0.08, z, 0.09, h2, 6, { c: C.needleL, lay: LAY.LEAF }); m.cone(x, 0.08 + h2 * 0.5, z, 0.06, h2 * 0.7, 6, { c: lin('#7cab54'), lay: LAY.LEAF }); } });
  eimer(m, 0.4, 0, 1.36); geraet(m, 0.36, -0.58, 0, 'schaufel', 0.72); geraet(m, -1.3, 0.46, 0.3, 'hacke', 0.7); for (const q of [-1, 1]) m.beam(0.36 + q * 0.12, 0, -0.68, 0.36 + q * 0.12, 0.58, -0.7, 0.05, S.oakL); m.beam(0.18, 0.56, -0.7, 0.54, 0.56, -0.7, 0.05, S.oakL);
}

// Ochsenposten: offener Strohdachstand mit Krippe, Traenke, Ersatzrad und Jochstange
function oxpost(m, v) {
  const tc = [C.redOak, P.oak, lin('#6b5138')][v % 3], cx = -0.5, cz = -0.26, w = 1.62, d = 1.04, h = 1.02, st = { c: tc, lay: LAY.TIMBER };
  fleck(m, 0.1, 0.5, 1.32, 0.42, C.path); platte(m, rauh(m, cx - w / 2 + 0.05, cz - d / 2 + 0.05, cx + w / 2, cz + d / 2 + 0.12, 0.05), tint(C.straw, 0.86), { lay: LAY.STRAW, y: 0.024 });
  m.at(cx, 0, cz, 0, m => {
    for (const x of [-w / 2 + 0.06, 0.02, w / 2 - 0.06]) for (const s of [-1, 1]) { m.box(x, 0, s * (d / 2 - 0.05), 0.15, 0.07, 0.15, S.cap); m.box(x, 0.07, s * (d / 2 - 0.05), 0.1, h - 0.07, 0.1, { ...st, skip: 'bt' }); if (s > 0) for (const q of [-1, 1]) if ((q < 0 && x > -0.5) || (q > 0 && x < 0.5)) m.beam(x, h - 0.32, d / 2 - 0.05, x + q * 0.24, h - 0.06, d / 2 - 0.05, 0.055, st); }
    for (const s of [-1, 1]) m.beam(-w / 2 - 0.08, h - 0.04, s * (d / 2 - 0.05), w / 2 + 0.08, h - 0.04, s * (d / 2 - 0.05), 0.1, st);
    m.box(0, 0.06, -d / 2 + 0.03, w - 0.2, h - 0.12, 0.04, { c: C.plank, lay: LAY.PLANKS, skip: 'b' }); m.box(-w / 2 + 0.05, 0.06, -0.12, 0.04, 0.6, d - 0.5, { c: C.plank, lay: LAY.PLANKS });
    stroh(m, 0, h, 0, w, d, 0.7, { ov: 0.16, og: 0.1, f: 0.4, th: 0.16, wall: { c: C.plank, lay: LAY.PLANKS } });
    // Krippe mit Heu, Trennbalken
    m.box(0, 0.12, -d / 2 + 0.18, w - 0.34, 0.2, 0.24, { ...S.plkD, rotUV: true, topO: { c: C.straw, lay: LAY.STRAW } }); for (const [x, r] of [[-0.42, 0.13], [0.36, 0.15]]) m.blob(x, 0.32, -d / 2 + 0.18, r, { c: tint(C.straw, 0.95), lay: LAY.STRAW, sq: 0.6 }); for (const x of [-0.6, 0.6]) m.box(x, 0, -d / 2 + 0.18, 0.06, 0.13, 0.2, S.oakL); m.beam(0.02, 0.5, -d / 2 + 0.06, 0.02, 0.5, d / 2 - 0.06, 0.06, st);
  });
  // rechts: Traenke, angelehntes Rad, Joche und Satteldecke auf dem Balken
  trog(m, 1.3, -0.2, 0.9, H, { h: 0.2 }); eimer(m, 0.98, 0, 0.12, 0.08); m.at(0.44, 0, -0.68, 0, m => { m.push(); m.rotY(H - 0.1); m.rotX(-0.2); rad(m, 0, 0.27, 0.0, 0.27, { t: 0.06, c: C.rust }); m.pop(); });
  for (const x of [0.6, 1.38]) m.beam(x, 0, 0.52, x, 0.62, 0.52, 0.075, S.oakL); m.beam(0.52, 0.55, 0.52, 1.46, 0.55, 0.52, 0.06, S.oakL); decke(m, 0.82, 0.555, 0.52, 0.3, 0.32, 0.3); for (const y of [0.2, 0.25]) m.beam(0.67, y, 0.55, 0.97, y, 0.55, 0.016, { c: C.straw, open: true });
  m.at(1.18, 0.6, 0.52, 0, m => { m.beam(-0.2, 0.02, 0, 0.2, 0.02, 0, 0.055, { c: C.clay }); for (const s of [-1, 1]) for (const q of [-0.05, 0.05]) m.beam(s * 0.12 + q, 0.0, 0.03, s * 0.12 + q * 0.7, -0.2, 0.05, 0.02, { c: C.pale }); });
  heu(m, -1.35, 0.72, 0.19, 0.36); /* neben dem Stand, Kuno geht rückwärts daran vorbei */ geraet(m, -1.36, 0.42, 0.2, 'gabel', 0.74);
}

// Jaegerhaus: ockerfarbener Giebel mit grossem Geweih, Raeucherturm, Fellrahmen und Zerwirktisch
function hunter(m, v) {
  const wand = [P.plasterOchre, P.plasterWarm, lin('#d9a06a')][v % 3], dach = [P.tileDark, P.tileOld, lin('#7b8a52')][v % 3], cx = -0.62, cz = -0.66, w = 1.4, d = 1.44, rh = 1.0;
  fleck(m, 0.0, 0.85, 1.1, 0.56, C.path);
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w + 0.06, 0.2, d + 0.06, S.rub); fach(m, 0, 0.2, 0, w, 0.84, d, { s: '.W', n: '/w', e: 'xw/', w: '\\w' }, { c: wand }); m.door(-0.36, 0.05, d / 2 + 0.03, 0.42, 0.88, { c: C.greenD }); m.box(-0.36, 0, d / 2 + 0.16, 0.58, 0.07, 0.24, S.cap);
    quer(m, 0, 1.04, 0, m => walm(m, 0, 0, 0, d, w, rh, { c: dach, lay: v % 3 === 2 ? LAY.SHINGLE : LAY.TILE, ov: 0.17, og: 0.17, f: 0.32, wall: { c: wand, lay: LAY.PLASTER } }));
    const wy = rh * 0.68 + 0.17 / 0.62; for (const s of [1, -1]) m.at(0, 1.04, s * d / 2, s > 0 ? 0 : PI, m => walmgiebel(m, w / 2, rh, wy, { win: false }));
    geweih(m, 0, 1.24, d / 2 + 0.05, 0.6); m.chimney(0.4, 1.3, -0.34, 0.98, { t: 0.26, c: C.brick, lay: LAY.BRICK });
  });
  // Raeucherturm: Bretterschaft auf Steinsockel, Rauch zieht durch den Dachreiter
  m.at(0.98, 0, -0.92, 0, m => {
    m.box(0, 0, 0, 0.8, 0.36, 0.76, { ...S.rubD, taper: 0.03 }); m.box(0, 0.36, 0, 0.7, 0.98, 0.66, { c: tint(C.plankD, 0.72), lay: LAY.PLANKS, skip: 'bt', taper: 0.02 }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam(a * 0.345, 0.36, b * 0.325, a * 0.325, 1.34, b * 0.305, 0.06, S.oak);
    m.gable(0, 1.34, 0, 0.66, 0.62, 0.5, { c: tint(P.shingle, 0.85), lay: LAY.SHINGLE, ov: 0.12, og: 0.1, ridge: false, gable: { c: tint(C.plankD, 0.72), lay: LAY.PLANKS } }); m.box(0, 1.8, 0, 0.3, 0.17, 0.16, { c: P.soot, lay: LAY.PLANKS }); m.gable(0, 1.97, 0, 0.3, 0.16, 0.12, { c: tint(P.shingle, 0.85), lay: LAY.SHINGLE, ov: 0.06, og: 0.06, ridge: false, gable: { c: P.soot } }); m.anchor('smoke', 0, 2.14, 0, { s: 0.6 });
    m.door(0, 0.4, 0.316, 0.34, 0.7, { c: tint(C.plankD, 0.6) }); m.box(0, 0, 0.44, 0.4, 0.24, 0.16, { c: P.soot, lay: LAY.RUBBLE }); m.quad(V(-0.11, 0.05, 0.525), V(0.11, 0.05, 0.525), V(0.11, 0.17, 0.525), V(-0.11, 0.17, 0.525), S.ember);
  });
  // Galgen mit Wildbret vor dem Turm
  for (const x of [0.5, 1.42]) m.beam(x, 0, 0.08, x, 0.98, 0.08, 0.06, S.oakL); m.beam(0.42, 0.94, 0.08, 1.48, 0.94, 0.08, 0.055, S.oakL);
  for (const [x, k, c] of [[0.7, 0.3, '#a8473c'], [0.96, 0.34, '#bd6250'], [1.22, 0.28, '#993f38']]) { m.beam(x, 0.93, 0.08, x, 0.86, 0.08, 0.014, { c: C.rope, open: true }); m.push(); m.move(x, 0.66, 0.08); m.rotZ(H); ham(m, 0, 0, 0, k, 0, { c: lin(c), rind: C.clay }); m.pop(); }
  // Fellrahmen
  for (const [x, z, a, c, hh] of [[1.12, 0.86, -0.42, '#cf9560', 0.84], [0.72, 1.24, -0.22, '#e2c698', 0.7]]) m.at(x, 0, z, a, m => {
    m.push(); m.rotX(-0.16); for (const s of [-1, 1]) m.beam(s * 0.3, 0, 0, s * 0.27, hh, 0, 0.04, S.oakL); for (const y of [0.13, hh - 0.05]) m.beam(-0.33, y, 0, 0.33, y, 0, 0.034, S.oakL);
    const q = [[-0.05, 0.22], [0.05, 0.22], [0.12, 0.27], [0.23, 0.2], [0.215, 0.36], [0.2, hh * 0.5 + 0.05], [0.215, hh - 0.25], [0.235, hh - 0.12], [0.11, hh - 0.15], [0.05, hh - 0.08], [-0.05, hh - 0.08], [-0.11, hh - 0.15], [-0.235, hh - 0.12], [-0.215, hh - 0.25], [-0.2, hh * 0.5 + 0.05], [-0.215, 0.36], [-0.23, 0.2], [-0.12, 0.27]], o = { c: lin(c), lay: LAY.CLOTH, noAO: true }, y0 = hh * 0.5;
    q.forEach(([px, py], i) => { const [rx, ry] = q[(i + 1) % q.length]; face(m, [[0, y0, 0.016], [px, py, 0.01], [rx, ry, 0.01]], o); face(m, [[rx, ry, 0.01], [px, py, 0.01], [0, y0, 0.016]], { ...o, c: tint(o.c, 0.8) }); });
    for (const s of [-1, 1]) for (const [px, py] of [[0.23, 0.2], [0.23, hh - 0.12]]) m.beam(s * px, py, 0.008, s * 0.29, py + (py < 0.4 ? -0.05 : 0.05), 0.008, 0.012, { c: C.rope, open: true }); m.pop(); m.beam(0, hh - 0.08, -0.14, 0, 0, -0.42, 0.035, S.oakL);
  });
  // Zerwirktisch, quer zur Hauswand
  tisch(m, 0.3, 0.72, 0.62, 0.36, 0.5, H, { c: lin('#b98a60') }); eimer(m, 0.3, 0, 1.13, 0.075, { fill: lin('#7d2a2c') }); // Wild und Fleisch legt der Jäger selbst auf
  zaun(m, [[-1.42, 0.2], [-1.42, 1.42], [-0.62, 1.42]], { h: 0.38 }); for (const [x, z, r] of [[-1.26, 0.3, 0.13], [-1.25, 0.54, 0.16], [-1.28, 0.8, 0.12]]) busch(m, x, 0.06, z, r, m.rnd() > 0.5 ? P.leaf : C.green); for (let i = 0; i < 5; i++) ball(m, -1.34 + 0.17 * m.rnd(), 0.17 + 0.03 * m.rnd(), 0.26 + i * 0.13, 0.03, C.fl[1]);
}

// Fischerhuette auf Pfaehlen: blaugraue Bretter mit weissen Leisten, Schilfdach, Netzgestell, Boot kieloben
function fisher(m, v) {
  const wand = [C.blueG, lin('#9fbd9e'), lin('#d3b98f')][v % 3], cx = -0.66, cz = -0.76, w = 1.36, d = 1.2, y0 = 0.32, wh = 0.8, rh = 0.92, weiss = { c: P.white, lay: LAY.TIMBER };
  fleck(m, 0.1, 0.95, 1.25, 0.5, lin('#d2bf92')); fleck(m, -0.6, -0.7, 0.85, 0.72, lin('#8a8268'), { y: 0.01 });
  m.at(cx, 0, cz, 0, m => {
    for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06, d / 2 + 0.34]) trunk(m, x, 0, z, x, y0, z, 0.06, 6, { c: C.plankG, lay: LAY.TIMBER });
    m.box(0, y0 - 0.05, 0.2, w + 0.1, 0.07, d + 0.42, { c: C.plankG, lay: LAY.PLANKS, skip: '-', topO: { c: tint(C.plankG, 1.08) } }); m.box(0, y0 + 0.02, 0, w - 0.06, wh, d - 0.06, { c: wand, lay: LAY.PLANKS, skip: 'bt' });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * (w / 2 - 0.03), y0 + 0.02, b * (d / 2 - 0.03), 0.09, wh, 0.09, { ...weiss, skip: 'bt' }); for (const s of [-1, 1]) { m.beam(-w / 2, y0 + wh, s * (d / 2 - 0.01), w / 2, y0 + wh, s * (d / 2 - 0.01), 0.07, weiss); m.beam(s * (w / 2 - 0.01), y0 + wh, -d / 2, s * (w / 2 - 0.01), y0 + wh, d / 2, 0.07, weiss); }
    quer(m, 0, y0 + wh + 0.03, 0, m => stroh(m, 0, 0, 0, d - 0.04, w - 0.04, rh, { c: lin('#bdab7c'), ov: 0.18, og: 0.17, f: 0.3, th: 0.15, wall: { c: wand, lay: LAY.PLANKS } }));
    for (const s of [-1, 1]) m.at(0, y0 + wh + 0.03, s * (d / 2 - 0.02), s > 0 ? 0 : PI, m => { m.window(0, 0.18, 0.004, 0.22, 0.26, { fc: P.white }); m.beam(-0.3, 0.52, 0.02, 0.3, 0.52, 0.02, 0.05, weiss); });
    m.door(-0.32, y0 + 0.02, d / 2 - 0.028, 0.4, 0.7, { c: P.white, fc: P.white }); m.window(0.3, y0 + 0.36, d / 2 - 0.028, 0.28, 0.26, { fc: P.white }); m.at(-w / 2 + 0.03, 0, 0, -H, m => m.window(0, y0 + 0.36, 0.002, 0.28, 0.28, { fc: P.white })); m.at(w / 2 - 0.03, 0, 0, H, m => m.window(0.1, y0 + 0.36, 0.002, 0.28, 0.28, { fc: P.white }));
    // Steg mit Treppe und Gelaender, Fass
    for (let i = 0; i < 3; i++) m.box(-0.32, 0, d / 2 + 0.47 + i * 0.12, 0.52, y0 - 0.08 - i * 0.09, 0.12, { ...S.plkG, rotUV: true }); for (const x of [0.02, w / 2 - 0.02]) m.beam(x, y0, d / 2 + 0.37, x, y0 + 0.36, d / 2 + 0.37, 0.045, weiss); m.beam(-0.02, y0 + 0.35, d / 2 + 0.37, w / 2 + 0.02, y0 + 0.35, d / 2 + 0.37, 0.045, weiss); cask(m, w / 2 - 0.16, y0 + 0.02, d / 2 + 0.17, 0.12, 0.28);
    m.chimney(0.36, y0 + 1.1, -0.28, 0.72, { t: 0.22 });
  });
  // Boot kieloben auf zwei Boecken
  m.at(0.98, 0, -0.66, -0.06, m => { boot(m, 1.52, 0.42); for (const z of [-0.36, 0.4]) { m.beam(-0.3, 0, z, -0.2, 0.25, z, 0.05, S.oakL); m.beam(0.3, 0, z, 0.2, 0.25, z, 0.05, S.oakL); m.beam(-0.4, 0.24, z, 0.4, 0.24, z, 0.055, S.oakL); } });
  // Netzgestell: durchhaengendes Netz mit Korkschwimmern
  m.at(-0.78, 0, 1.2, 0, m => { for (const x of [-0.58, 0.58]) m.beam(x, 0, 0, x, 0.98, 0, 0.055, S.oakL); m.beam(-0.66, 0.96, 0, 0.66, 0.96, 0, 0.045, S.oakL); netz(m, 1.08, 0.62, 0.94); });
  // Putztisch, Fischkorb, Doerrstange
  // Putztisch mit abgesenkter Korbablage. Den Fang zeichnet werkstueck-hof.js.
  tisch(m, 0.66, 0.92, 0.62, 0.36, 0.405, H, { c: lin('#c4b498') });
  m.box(0.66, 0.405, 1.075, 0.36, 0.095, 0.31, { c: lin('#c4b498'), lay: LAY.PLANKS });
  for (const z of [0.36, 1.0]) m.beam(1.4, 0, z, 1.4, 0.86, z, 0.05, S.oakL); m.beam(1.4, 0.84, 0.28, 1.4, 0.84, 1.08, 0.036, S.oakL); for (let i = 0; i < 4; i++) { m.push(); m.move(1.4, 0.68, 0.45 + i * 0.15); m.rotY(H); m.rotZ(-H); fish(m, 0, 0, 0, 0.27, 0, { c: lin(i % 2 ? '#d9c08c' : '#c9b080') }); m.pop(); }
}
// umgedrehter Kahn, Laenge entlang z, Kiel oben; Zierband in Herrschaftsfarbe
function boot(m, l, b) {
  const n = 8, prof = [[1, 0], [0.97, 0.13], [0.8, 0.27], [0.4, 0.37], [0, 0.4]], K = t => max(0.02, (1 - Math.abs(t) ** 2.1) ** 0.72), Y = (y, t) => 0.27 + y * (0.55 + 0.45 * K(t)), P3 = (s, q, y, t) => V(s * q * b * K(t), Y(y, t), t * l / 2 * (1 - 0.12 * y));
  for (const s of [1, -1]) sheet(m, prof.map(([q, y]) => Array.from({ length: n + 1 }, (_, j) => P3(s, q, y, -s * (j / n * 2 - 1)))), { lay: LAY.PLANKS, rotUV: true, c: C.log, col: i => i === 0 ? { c: P.white, team: 0.95 } : { c: i === 1 ? lin('#efe6d0') : i === 2 ? lin('#c29a68') : lin('#b08856') } });
  for (let j = 0; j < 6; j++) { const a = -1 + j / 3, c = -1 + (j + 1) / 3, p = P3(1, 0, 0.4, a), q = P3(1, 0, 0.4, c); m.beam(0, p.y, p.z, 0, q.y, q.z, 0.05, S.oak); } for (const t of [-1, 1]) { const p = P3(1, 0, 0.4, t), q = P3(1, 0, 0, t); m.beam(0, p.y + 0.02, p.z, 0, q.y, q.z, 0.055, S.oak); }
}
// haengendes Netz in der xy-Ebene: zwei Lagen Maschen als duenne Streifen, unten Bleikugeln, oben Korken
function netz(m, w, h, top) {
  const n = 7, k = 4, sagx = i => 0.05 * sin(PI * i / n), P2 = (i, j) => { const t = i / n, u = j / k; return V(-w / 2 + w * t, top - h * u * (0.78 + 0.22 * sin(PI * t)) - sagx(i), 0.05 * u + 0.035 * sin(i * 1.9 + j)); }, c = { c: C.net, lay: LAY.CLOTH, open: true };
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = P2(i, j), b = P2(i + 1, j + 1), d = P2(i + 1, j), e = P2(i, j + 1); m.beam(a.x, a.y, a.z, b.x, b.y, b.z, 0.014, c); m.beam(d.x, d.y, d.z, e.x, e.y, e.z, 0.014, c); }
  for (let i = 0; i <= n; i++) { const a = P2(i, 0), b = P2(i, k); m.box(a.x, a.y - 0.02, a.z, 0.075, 0.05, 0.05, { c: C.rust, lay: LAY.PLAIN, skip: '-' }); ball(m, b.x, b.y - 0.015, b.z, 0.024, P.iron, { nu: 4 }); }
}

// =====================================================================================================================
// Gruppe 2: Stein, Eisen, Pech, Markt
// =====================================================================================================================
// Steinbruch: hufeisenfoermige Grube mit drei Baenken im hellen Kalk, aussen Fels und Grashang, vorn rechts Kran mit Laufrad
function quarry(m) {
  const hb = [0, 0.48, 0.94, 1.42], n = 18, A0 = PI * 0.86, A1 = PI * 2.12, cx = -0.1, cz = -0.12, se = (a, e) => (Math.abs(cos(a)) ** e + Math.abs(sin(a)) ** e) ** (-1 / e), K = Array.from({ length: n + 1 }, () => Array.from({ length: 12 }, () => m.rnd() * 2 - 1));
  const R = [[1.42, 2.6], [1.76, 3], [2.03, 3.6], [2.24, 4.6], [2.42, 7]], P2 = (i, k, y, j = 0) => { const a = A0 + (A1 - A0) * i / n, r = (R[k][0] + (k < 3 ? 0.05 : 0.03) * K[i][k] + j) * se(a, R[k][1]), q = 1 - k / 4; return V(max(-2.46, min(2.46, cx * q + cos(a) * r)), y, max(-2.46, cz * q + sin(a) * r)); };
  const lev = i => { const e = min(i, n - 1 - i); return e < 1 ? 1 : e < (i < n / 2 ? 3 : 2) ? 2 : 3; }, kalk = ['#dccaa2', '#e6d8b8', '#cdb88c', '#dfcfac', '#c2ac82'].map(lin), rock = { lay: LAY.PLAIN }, gras = [C.grass, C.grassD, lin('#8aa845')], fels3 = [lin('#b7a681'), lin('#a49270'), lin('#c2b28c'), lin('#ab9a78')];
  // Hangpunkt j, Band b = 0 Rand … 5 Fuss; 2/3 sind die Kanten des Absatzes
  const HT = [0, 0.2, 0.52, 0.52, 0.82, 1], HO = [0, 0.03, -0.01, 0.07, 0.05, 0], hang = (j, yo, b) => { const v = P2(j, 3, yo).lerp(P2(j, 4, 0), HT[b]), o = HO[b] + (b % 5 ? 0.045 * K[j][b < 3 ? 7 : 8] : 0), l = hypot(v.x, v.z); if (b % 5) v.y += 0.08 * K[j][b === 1 ? 9 : b === 4 ? 11 : 10] * min(1, yo); v.x = max(-2.47, min(2.47, v.x * (1 + o / l))); v.z = max(-2.47, v.z * (1 + o / l)); return v; };
  // senkrechter Schnitt am Ende einer Stufe: eine Tafel je Bank, dahinter der Hangkeil. s = 1 Blick gegen, -1 mit der Laufrichtung
  const schnitt = (i, L, s) => { const F = (l, c) => face(m, s > 0 ? [...l].reverse() : l, { ...rock, c }); for (let k = 0; k < L; k++) F([P2(i, k, 0), P2(i, k + 1, 0), P2(i, k + 1, hb[k + 1]), P2(i, k, hb[k + 1])], pick(kalk, k + i)); if (L < 3) F([P2(i, L, 0), P2(i, 3, 0), P2(i, 3, hb[L]), P2(i, L, hb[L])], pick(fels3, i)); const yo = hb[L] + (L === 3 ? 0.05 : 0); zweis(m, [P2(i, 3, 0), P2(i, 4, 0), hang(i, yo, 4), hang(i, yo, 3), hang(i, yo, 2), hang(i, yo, 1), P2(i, 3, yo)], { ...rock, c: pick(fels3, i + 1) }, 1); };
  for (let i = 0; i < n; i++) {
    const L = lev(i), y = hb[L], g = pick(gras, i), yo = L === 3 ? y + 0.05 : y;
    for (let k = 0; k < L; k++) { // Wand in zwei Steinlagen, davor die helle Bank
      const a = hb[k], b = hb[k + 1]; for (const [t, u, w] of [[0, 0, 0.52], [1, 0.52, 1]]) { const Y = (j, f) => a + (b - a) * (f === 0.52 ? 0.52 + 0.1 * K[j][k + 3] : f); face(m, [P2(i, k, Y(i, u)), P2(i + 1, k, Y(i + 1, u)), P2(i + 1, k, Y(i + 1, w)), P2(i, k, Y(i, w))], { ...rock, c: tint(pick(kalk, i * 2 + k * 3 + t), 0.9 + 0.14 * m.rnd()) }); }
      if (k < L - 1) face(m, [P2(i, k, b), P2(i + 1, k, b), P2(i + 1, k + 1, b), P2(i, k + 1, b)], { ...rock, c: tint(kalk[1], 0.94 + 0.1 * m.rnd()), noAO: true });
    }
    face(m, [P2(i, L - 1, y), P2(i + 1, L - 1, y), P2(i + 1, 3, yo), P2(i, 3, yo)], { lay: LAY.LEAF, c: g, noAO: true, up: 0.3 });
    // Aussenseite: Grasueberhang, obere Felslage, bemooster Absatz, untere Lage, Grasfuss
    [[0, 1, { lay: LAY.LEAF, c: tint(g, 0.92), up: 0.25 }], [1, 2, { ...rock, c: tint(fels3[2], 0.95 + 0.1 * m.rnd()) }], [2, 3, { lay: LAY.LEAF, c: pick([C.moss, C.grassD, lin('#8c9a4e')], i), up: 0.3 }], [3, 4, { ...rock, c: tint(fels3[1], 0.95 + 0.1 * m.rnd()) }], [4, 5, i % 5 === 2 ? { ...rock, c: fels3[3] } : { lay: LAY.LEAF, c: tint(g, 0.86), up: 0.3 }]].forEach(([a, b, o]) => { const A = hang(i + 1, yo, b), B = hang(i, yo, b), D = hang(i, yo, a), E = hang(i + 1, yo, a); face(m, [A, B, D], o); face(m, [A, D, E], { ...o, c: tint(o.c, 0.96) }); });
    if (i === 0) schnitt(0, L, 1); if (i === n - 1) schnitt(n, L, -1); if (i < n - 1 && lev(i + 1) !== L) (L > lev(i + 1) ? schnitt(i + 1, L, -1) : schnitt(i + 1, lev(i + 1), 1));
  }
  // Grubensohle, Abfuhrweg, Kranplatz
  { const sohle = Array.from({ length: n + 1 }, (_, i) => { const p = P2(i, 0, 0, 0.03); return [p.x, p.z]; }); flat(m, sohle, 0.012, { c: lin('#cfc09c'), lay: LAY.PLAIN, noAO: true }); } platte(m, rauh(m, -0.8, 0.3, 0.72, 2.4, 0.09), lin('#c9b78f'), { y: 0.02 }); fleck(m, 1.5, 1.5, 0.84, 0.86, C.path, { y: 0.015 });
  // Bloecke auf den Baenken: halb geloest oder schon zugerichtet
  const quad = (x, y, z, w, h, d, ry, c) => m.at(x, y, z, ry, m => { m.box(0, 0, 0, w, h - 0.03, d, { c, lay: LAY.PLAIN }); m.box(0, h - 0.03, 0, w, 0.03, d, { c: tint(c, 1.08), lay: LAY.PLAIN, taper: 0.02 }); });
  for (const [x, y, z, w, h, d, a, c] of [[-0.62, 0.48, -1.68, 0.44, 0.26, 0.26, 0.05, 1], [-0.12, 0.48, -1.7, 0.36, 0.24, 0.24, -0.04, 3], [-0.1, 0.72, -1.7, 0.3, 0.2, 0.22, 0.12, 0], [1.68, 0.48, -0.5, 0.26, 0.24, 0.4, 0.06, 0], [-1.78, 0.48, 0.12, 0.26, 0.25, 0.42, -0.05, 1], [-1.36, 0.94, -1.72, 0.34, 0.24, 0.26, 0.7, 3], [0.62, 0.94, -1.98, 0.4, 0.22, 0.2, 0.02, 1]]) quad(x, y, z, w, h, d, a, kalk[c]);
  quad(0.36, 0, -1.2, 0.3, 0.22, 0.24, 0.35, kalk[3]); quad(-1.26, 0, 0.42, 0.26, 0.24, 0.34, 0.2, kalk[0]);
  for (const [x, z, ry] of BRUCHWAND) m.at(x, 0, z, ry, m => bruchwand(m, kalk));
  for (const [x, z, r] of [[-1.12, -0.8, 0.13], [-0.94, -1.02, 0.09], [1.02, -1.0, 0.11], [0.74, -1.16, 0.08], [1.22, 0.16, 0.09], [-1.24, 0.1, 0.08], [2.2, 0.62, 0.12], [-0.66, 2.3, 0.07]]) fels(m, x, r * 0.35, z, r, tint(pick(kalk, Math.round(x * 9) + 9), 0.98));
  // Bewuchs auf dem Rand, eine junge Birke, Leitern
  for (const [x, y, z, r, c] of [[-2.0, 1.52, -2.02, 0.26, C.green], [-1.6, 1.5, -2.2, 0.17, P.leaf], [1.25, 1.5, -2.22, 0.2, P.leaf], [2.1, 1.5, -1.75, 0.22, C.green], [-2.24, 1.46, -0.7, 0.18, P.leaf], [0.1, 1.48, -2.26, 0.14, lin('#93ad48')], [2.24, 1.0, 0.1, 0.17, C.green], [-2.3, 0.06, 0.95, 0.16, P.leaf], [2.26, 0.06, -2.28, 0.17, C.green]]) busch(m, x, y, z, r, c);
  stem(m, -2.0, 1.44, -1.95, -1.94, 2.35, -1.92, 0.05, 0.03, 6, { c: lin('#efe9dc'), lay: LAY.BARK }); for (const [x, y, z, r] of [[-1.94, 2.55, -1.92, 0.3], [-2.1, 2.24, -1.86, 0.24], [-1.76, 2.26, -1.98, 0.25]]) m.blob(x, y, z, r, { c: pick([lin('#8fb84a'), lin('#a4c556')], Math.round(y * 9)), lay: LAY.LEAF, nu: 7, nv: 5, noise: 0.18, sway: () => 0.05 });
  leiter(m, -1.02, 0, -1.0, -1.2, 0.62, -1.3, 0.26); leiter(m, 1.32, 0.48, -1.24, 1.5, 1.08, -1.44, 0.24);
  // Kran: Mast, Ausleger mit Block am Seil, Laufrad im Bock
  m.at(1.7, 0, 0.98, 0, m => {
    m.box(0, 0, 0, 0.5, 0.12, 0.5, { c: P.stoneDark, lay: LAY.PLAIN, taper: 0.03 }); m.beam(-0.3, 0.17, 0, 0.45, 0.17, 0, 0.11, S.oak); m.beam(0, 0.17, -0.34, 0, 0.17, 0.32, 0.11, S.oak); m.box(0, 0.12, 0, 0.17, 2.6, 0.17, { ...S.oakL, taper: 0.02 }); for (const [a, b] of [[-0.28, 0], [0.42, 0], [0, -0.3]]) m.beam(a, 0.2, b, 0, 0.85, 0, 0.07, S.oakL);
    const jx = -1.2, jz = -0.98, jy = 2.82; m.beam(0.26, 2.5, 0.21, jx, jy, jz, 0.12, S.oakL); m.beam(-0.02, 1.7, 0, jx * 0.62, 2.63, jz * 0.62, 0.08, S.oakL); m.beam(0, 2.7, 0, 0, 2.98, 0, 0.09, S.oak); m.beam(0, 2.96, 0, jx * 0.94, jy + 0.03, jz * 0.94, 0.022, S.iron); m.beam(0, 2.96, 0, 0.26, 2.55, 0.21, 0.022, S.iron);
    // Die Rollen sitzen seitlich auf Bolzen. Das Tau läuft am Ausleger vorbei
    // über beide Scheitel und links an die Trommel vor dem hinteren Radbock.
    const a = atan2(-jz, jx), u = cos(a), v = -sin(a), r = KRAN.radius;
    const rolle = (t, y) => {
      const x = jx * t + v * 0.16, z = jz * t - u * 0.16;
      m.at(x, y, z, a, m => {
        m.rotX(H);
        m.cyl(0, -0.035, 0, r, r, 0.07, 10, { ...S.oak, bottom: true });
        m.cyl(0, -0.054, 0, 0.03, 0.03, 0.22, 6, { ...S.iron, bottom: true, skip: 't' });
      });
      return [x, z];
    };
    const [x, z] = rolle(0.95, KRAN.oben), [hx, hz] = rolle(0.06, 2.6);
    m.beam(x, KRAN.oben + r, z, hx, 2.6 + r, hz, 0.024, TAU);
    m.beam(hx - u * r, 2.6, hz - v * r, 0.04 - r, 0.72, 0.365, 0.024, TAU);
    hubpunkt(m, KRAN, x + u * r, z + v * r);
  });
  m.at(1.74, 0, 1.76, 0, m => { for (const z of [-0.26, 0.3]) { for (const s of [-1, 1]) m.beam(s * 0.42, 0, z, s * 0.05, 0.8, z, 0.09, S.oakL); m.box(0, 0.62, z, 0.2, 0.2, 0.1, { ...S.oak, skip: '-' }); } for (const s of [-1, 1]) m.beam(s * 0.4, 0.06, -0.3, s * 0.4, 0.06, 0.34, 0.09, S.oak); m.anchor('crane', 0, 0.72, 0.02); });
  // Lagerstelle fuer gebrochene Bloecke, Wimpel, Werkzeug, Schubkarre
  m.at(-1.62, 0, 1.72, 0, m => { for (const x of [-0.42, 0, 0.42]) m.beam(x, 0.035, -0.6, x, 0.035, 0.6, 0.07, S.oakL); m.anchor('pile', 0, 0.07, 0); });
  for (const [x, z] of [[-2.34, 1.34]]) { m.box(x, 0, z, 0.11, 0.6, 0.11, S.oakL); m.box(x, 0.6, z, 0.14, 0.04, 0.14, { ...S.oak, taper: 0.03 }); } /* nur hinten: Vorn hält der Karren, dort steigt der Fuhrmann ab und lädt */ wimpel(m, -2.34, 0.64, 1.34, 0.55, 0.28, { pole: 0.95 }); geraet(m, 1.32, 0.86, -0.3, 'hacke', 0.62); schub(m, 0.86, 1.86, 1.5, m => { fels(m, -0.06, 0.06, 0.02, 0.12, kalk[0]); fels(m, 0.12, 0.05, -0.05, 0.1, kalk[1]); fels(m, 0.02, 0.14, 0, 0.09, kalk[2]); });
}
// Die drei Bruchstellen: wo der Steinbrecher steht, wenn er die Wand vor sich hat, und wohin er schaut 
const BRUCHWAND = ['wandA', 'wandB', 'wandC'].map(p => GEWERKE.quarry.platz[p]);
// Ansicht vom Mann aus, +z ist sein Blick: ein kniehoher Absatz, in dessen Fuge er die Keile setzt, dahinter die lotrechte Bruchwand mit den Riefen der letzten Bloecke.
// Der Block, den er bricht, steckt hinter dieser Wand und kommt aus ihr heraus (js/render/werkstueck.js)
function bruchwand(m, kalk) {
  const w = 0.35, f = BRUCH.wand, h = BRUCH.absatz, H1 = 0.74, st = (c, k = 1) => ({ c: tint(c, k), lay: LAY.PLAIN }), V3 = (x, y, z) => [x, y, z];
  const vorn = [[-w - 0.03, 0.02], [-0.12, -0.02], [0.14, 0.012], [w + 0.03, 0.03]]; // die Vorderkante des Absatzes ist gebrochen, nicht gesaegt
  for (let i = 0; i < 3; i++) { const [x0, a] = vorn[i], [x1, c] = vorn[i + 1], z = BRUCH.vorn; face(m, [V3(x1, 0, z + c - 0.03), V3(x0, 0, z + a - 0.03), V3(x0, h - 0.015, z + a), V3(x1, h - 0.015, z + c)], st(kalk[i % 2 ? 2 : 0], 0.95 + 0.04 * i)); face(m, [V3(x1, h - 0.015, z + c), V3(x0, h - 0.015, z + a), V3(x0, h, f), V3(x1, h, f)], { ...st(kalk[1], 0.98 + 0.03 * i), noAO: true }); }
  for (const s of [-1, 1]) { const x = s * (w + 0.03), l = [V3(x, 0, 0.98), V3(x, 0, BRUCH.vorn), V3(x, h - 0.015, BRUCH.vorn + 0.02), V3(x, h, f), V3(x, h, 0.98)]; face(m, s > 0 ? l : l.reverse(), st(kalk[2])); }
  // Wand: drei Felder nebeneinander, oben unregelmaessig, darauf ein Grasrand
  const oben = [[-w, H1 - 0.05], [-0.13, H1 + 0.02], [0.12, H1 - 0.02], [w, H1 + 0.03]];
  for (let i = 0; i < 3; i++) { const [x0, a] = oben[i], [x1, c] = oben[i + 1]; face(m, [V3(x1, h, f), V3(x0, h, f), V3(x0, a, f), V3(x1, c, f)], st(kalk[i === 1 ? 1 : 3], i === 1 ? 1.03 : 0.98)); face(m, [V3(x1, c, f), V3(x0, a, f), V3(x0, a - 0.02, 1.0), V3(x1, c - 0.02, 1.0)], { ...st(kalk[1], 0.95), noAO: true }); }
  for (const s of [-1, 1]) { const y = s < 0 ? oben[0][1] : oben[3][1], l = [V3(s * w, h, 1.0), V3(s * w, h, f), V3(s * w, y, f), V3(s * w, y - 0.02, 1.0)]; face(m, s > 0 ? l : l.reverse(), st(kalk[4], 1.04)); }
  for (let i = 0; i < 7; i++) { const x = -w + 0.07 + i * 0.093 + 0.02 * m.rnd(), y = h + 0.04 + 0.1 * m.rnd(), l = 0.12 + 0.2 * m.rnd(); m.box(x, y, f - 0.004, 0.011, l, 0.01, { ...st(kalk[4], 0.72), skip: 'bn' }); } // Riefen vom Eisen
  for (const [x, z, r] of [[-0.31, 0.2, 0.05], [0.36, 0.14, 0.06], [0.28, 0.21, 0.035], [-0.2, 0.235, 0.03]]) fels(m, x, r * 0.3, z, r, tint(kalk[(r * 100 | 0) % 4], 0.97), { nu: 5, nv: 3 });
}
// Last, freies Seil und Wicklung folgen derselben Arbeitszeit. Ein kurzer
// Halt an beiden Enden, auch nach Stillstand kein Nachlaufen der Trommel.
const TAU = { c: tint(C.rope, 0.88), lay: LAY.TIMBER, open: true };
const KRAN = { oben: 2.79, unten: 0.02, auge: 0.54, radius: 0.1, dicke: 0.024, hub: 1.16, fahrt: 6.5, rast: 0.8 };
const HASPEL = { oben: 0.64, unten: 0.18 - GRUBE.haspel * 2 * PI * 0.082, auge: 0.205, radius: 0.082, dicke: 0.018, hub: GRUBE.haspel * 2 * PI * 0.082 }; // der Kübel hängt tief im Schacht, der schwarze Deckel verbirgt ihn
function hubpunkt(m, h, x, z) {
  m.anchor('zugseil', x, h.oben, z);
  m.anchor('last', x, h.unten, z); if (h === HASPEL) m.anchor('erz', x, h.unten, z);
}
function hubwerk(h, name, antrieb, last) {
  const laenge = h.oben - h.unten - h.auge, halb = h.fahrt + h.rast;
  const weg = t => {
    const u = min(1, max(0, (halb - Math.abs(t % (2 * halb) - halb) - h.rast / 2) / h.fahrt));
    return h.hub * u * u * (3 - 2 * u);
  };
  // Haspel: t = { a: Winkel der Kurbel, y: wie weit der Kübel oben ist, 0 bis 1, haengt: er hängt am Haken, voll: mit Erz }, nach dem Mann an der Kurbel (js/render/werkstueck.js)
  if (h === HASPEL) return [
    { name, make: antrieb, when: 'work', pose: t => [0, 0, 0, -(t.a || 0), 0, 0] },
    { name: 'last', make: last, when: 'work', pose: t => [0, t.haengt === false ? -4 : (t.y || 0) * h.hub, 0, 0, 0, 0] },
    { name: 'erz', make: kuebelerz, when: 'work', pose: t => [0, t.haengt === false || !t.voll ? -4 : (t.y || 0) * h.hub, 0, 0, 0, 0] },
    { name: 'zugseil', make: m => m.cyl(0, -laenge, 0, h.dicke / 2, h.dicke / 2, laenge, 7, { ...TAU, skip: 't' }), when: 'work', pose: t => [0, 0, 0, 0, 0, 0, 1 - (t.y || 0) * h.hub / laenge] },
  ];
  return [
    { name, make: antrieb, when: 'work', pose: t => [0, 0, 0, 0, 0, weg(t) / h.radius] },
    { name: 'last', make: last, when: 'work', pose: t => [0, weg(t), 0, 0, 0, 0] },
    { name: 'zugseil', make: m => m.cyl(0, -laenge, 0, h.dicke / 2, h.dicke / 2, laenge, 7, { ...TAU, skip: 't' }), when: 'work', pose: t => [0, 0, 0, 0, 0, 0, 1 - weg(t) / laenge] },
  ];
}
function kalkblock(m) {
  m.at(0, 0, 0, 0.4, m => {
    m.box(0, 0, 0, 0.42, 0.28, 0.3, { c: lin('#e6d8b8'), lay: LAY.PLAIN, skip: '-' });
    m.box(0, 0.28, 0, 0.42, 0.02, 0.3, { c: lin('#eddfbf'), lay: LAY.PLAIN, taper: 0.016 });
    // Zwei Schlingen laufen ganz unter dem Stein hindurch.
    for (const x of [-0.135, 0.135]) {
      m.beam(x, -0.009, -0.164, x, -0.009, 0.164, 0.023, TAU);
      for (const z of [-0.158, 0.158]) {
        m.beam(x, -0.018, z, x, 0.31, z, 0.023, TAU);
        m.beam(x, 0.302, z, 0, KRAN.auge, 0, 0.02, TAU);
      }
    }
    m.cyl(0, KRAN.auge - 0.035, 0, 0.035, 0.021, 0.058, 6, { ...S.iron, bottom: true });
  });
}
function kuebelerz(m) { // das Erz im Kübel, leer fährt er wieder hinunter. Brocken wie auf der Halde und im Korb (js/render/werkstueck.js), dunkler gemischt, weil Teile am Haus heller herauskommen als Lasten in der Hand
  m.cyl(0, 0.118, 0, 0.060, 0.063, 0.009, 8, { c: tint(C.rustD, 0.7), lay: LAY.PLAIN });
  for (const [x, z, r, c] of [[-0.026, 0.011, 0.028, '#743012'], [0.019, -0.019, 0.030, '#5e2814'], [0.020, 0.027, 0.022, '#743012']]) m.blob(x, 0.129, z, r, { c: lin(c), lay: LAY.PLAIN, nu: 5, nv: 3, noise: 0.28, flat: true });
}
function erzkuebel(m) {
  eimer(m, 0, 0, 0, 0.072, { c: lin('#7c6140'), fill: lin('#2c1f17') }); // so groß und so dunkel wie der Eimer in der Hand (LOADS.eimer)
  m.cyl(0, -0.002, 0, 0.058, 0.058, 0.014, 8, { ...S.iron, bottom: true, skip: 't' });
  m.cyl(0, HASPEL.auge - 0.012, 0, 0.016, 0.013, 0.028, 6, { ...S.iron, bottom: true });
}
// Laufrad: zwei Felgen mit Trittbrettern, Welle entlang z
function tretrad(k) {
  const n = 14, r = 0.6, b = 0.17, c = { c: lin('#a9743f'), lay: LAY.TIMBER, open: true }, Q = i => [cos(2 * PI * i / n) * r, sin(2 * PI * i / n) * r];
  for (let i = 0; i < n; i++) { const [ax, ay] = Q(i), [bx, by] = Q(i + 1); for (const s of [-1, 1]) k.beam(ax, ay, s * b, bx, by, s * b, 0.075, { ...c, c: i % 2 ? c.c : lin('#96663a') }); const f = 0.95, l = [V(ax * f, ay * f, b), V(ax * f, ay * f, -b), V(bx * f, by * f, -b), V(bx * f, by * f, b)]; zweis(k, l, { c: C.plank, lay: LAY.PLANKS }); k.beam(ax * 0.9, ay * 0.9, -b, ax * 0.9, ay * 0.9, b, 0.04, { ...S.oakL, open: true }); }
  for (let i = 0; i < 3; i++) { const a = PI * i / 3 + 0.2, x = cos(a) * r, y = sin(a) * r; for (const s of [-1, 1]) k.beam(-x, -y, s * b, x, y, s * b, 0.055, { ...S.oakL, open: true }); }
  k.push(); k.rotX(H); k.cyl(0, -0.52, 0, 0.06, 0.06, 0.9, 8, { ...S.oak, bottom: true }); k.cyl(0, -0.5, 0, KRAN.radius, KRAN.radius, 0.13, 9, { c: C.rope, lay: LAY.WICKER, bottom: true }); k.pop();
}

// Eisengrube: grauer Fels in Schichten mit einem Rostband, gezimmertes Mundloch mit Huntslauf, Haspel ueber dem Schacht
function ironmine(m, v) {
  const XS = [-1.97, -1.88, -1.66, -1.39, -1.13, -0.87, -0.61, -0.3, 0, 0.3, 0.6, 0.9, 1.2, 1.48, 1.7, 1.89, 1.97], nx = XS.length - 1, ZS = [-1.97, -1.9, -1.7, -1.6, -1.36, -1.26, -0.98, -0.88, -0.42, -0.04, 0.34], CAP = [0, 0.46, 0.55, 0.98, 1.08, 1.5, 1.6, 9, 9, 9, 9], nz = ZS.length - 1, X = i => XS[i], zf = 0.34, Z = j => ZS[j], px = -1.0, top = v % 2 ? 1.78 : 2.0, st = 0.5, J = (i, j, s) => { const q = sin(i * 12.9898 + j * 78.233 + s * 37.7 + v * 5.1) * 43758.5453; return (q - Math.floor(q)) * 2 - 1; };
  const Y = (x, j, r, i) => { const u = 1 - Math.abs(x + 0.25) / 1.95, y = top * min(1, max(0, u) * 1.8) ** 0.75 * (1 - 0.24 * max(0, (Z(j) + 0.6) / 0.95)) + 0.2 * r, q = y / st, f = q - Math.floor(q); return min(st * (Math.floor(q) + min(1, f * 2.1)), CAP[j], i === 1 || i === nx - 1 ? 0.5 : 9) + 0.05 * r; }; // Stufen von etwa 1 m, hinten je zwei Zeilen als Kante und Absatz
  const G = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const e = i === 0 || i === nx || j === 0, x = X(i), z = Z(j), k = j < 8 ? j >> 1 : j, rx = i === 1 || i === nx - 1 ? 0.03 : 0.09; return V(x + (e ? 0 : rx * J(i, k, 1)), e ? 0 : max(0.1, Y(x, j, J(i, j, 2), i)), max(-1.96, z + (e || j === nz ? 0 : j < 8 ? 0.07 * J(i, k, 3) : 0.1 * J(i, j, 3)))); })); // Zeilen von hinten nach vorn
  const band = [lin('#5f564c'), lin('#6f6558'), lin('#6e4c3b'), lin('#7c7162'), lin('#665c50')], farbe = y => pick(band, Math.floor((y + 0.1) / 0.27)), gruen = [C.moss, C.grassD, lin('#666b3a')];
  // Gestein nach der Hoehe des ganzen Felds faerben (nicht je Dreieck, sonst entsteht ein Zackenmuster); Steilstufen tragen zwei Schichten mit welliger Grenze
  const feld = (q, i, j) => { const hq = q.reduce((h, p) => h + p.y, 0) / 4, stein = { c: tint(farbe(hq), 0.93 + 0.13 * m.rnd()), lay: LAY.PLAIN }, moos = { c: tint(pick(gruen, Math.floor(1.5 + 1.49 * J(i >> 2, j >> 1, 7))), 0.95 + 0.1 * m.rnd()), lay: LAY.LEAF, up: 0.3 };
    for (const t of J(i, j, 5) > 0 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]]) { const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])).normalize(); face(m, t, n.y > 0.74 && hq > 0.3 ? moos : stein); } };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = G[j + 1][i], b = G[j + 1][i + 1], c = G[j][i + 1], d = G[j][i], M = (u, o, k) => u.clone().lerp(o, 0.5 + 0.2 * J(k, j, 9)); if (j < 8 && j % 2 === 0) { const e = M(d, a, i), g = M(c, b, i + 1); feld([a, b, g, e], i, j); feld([e, g, c, d], i, j); } else feld([a, b, c, d], i, j); }
  // Felswand vorn: drei Schichten mit Rueckspruengen, Aussparung fuer das Mundloch
  const lagen = [0, 0.3, 0.62, 0.95, 1.3, 1.65, 2.2], VZ = (i, k) => zf + 0.14 - 0.03 * k + 0.075 * J(i, k, 4);
  for (let i = 0; i < nx; i++) { const a = G[nz][i], b = G[nz][i + 1], por = i > 2 && i < 6; for (let k = por ? 3 : 0; k < 6; k++) { const u = lagen[k], w = lagen[k + 1]; if (min(a.y, b.y) <= u && max(a.y, b.y) <= u) break; const Q = (p, ii, y, kk) => p.y <= y + 0.001 ? V(p.x, p.y, zf) : V(p.x, y, VZ(ii, kk)), A = Q(a, i, u, k), B = Q(b, i + 1, u, k), D = Q(b, i + 1, w, k + 1), E = Q(a, i, w, k + 1); const c = tint(farbe((u + w) / 2), 0.9 + 0.24 * m.rnd()); if (D.y > B.y) face(m, [A, B, D], { c, lay: LAY.PLAIN }); if (E.y > A.y) face(m, [A, D, E], { c: tint(c, 0.92), lay: LAY.PLAIN }); } }
  // Erzadern: dunkel glaenzende Brocken stecken in Wand und Hang
  for (const [i, k, r] of [[8, 2, 0.1], [9, 2, 0.075], [7, 3, 0.08], [8, 3, 0.06], [9, 4, 0.07], [13, 1, 0.09], [14, 1, 0.06], [2, 1, 0.09]]) if (G[nz][i].y > lagen[k] + 0.05) fels(m, G[nz][i].x, lagen[k], VZ(i, k), r, lin('#8d93ad'), { lay: LAY.METAL, nu: 5, nv: 4 }); for (const [j, i] of [[7, 12], [4, 2], [8, 13], [3, 8], [2, 11], [6, 14]]) fels(m, G[j][i].x, G[j][i].y - 0.02, G[j][i].z, 0.09, lin('#8d93ad'), { lay: LAY.METAL, nu: 5, nv: 4 });
  for (const [x, z, r, c] of [[-1.8, 0.56, 0.16, C.rust], [1.82, 0.5, 0.14, C.rustD], [0.48, 0.56, 0.1, C.rustL], [-1.72, 0.7, 0.1, C.rustD], [1.72, 0.6, 0.08, C.rustL]]) fels(m, x, r * 0.35, z, r, c);
  const auf = (j, i, f) => { const g = G[j][i]; m.at(g.x, g.y - 0.03, g.z, 0, f); }; auf(8, 5, m => busch(m, 0, 0.05, 0, 0.2, C.green)); auf(6, 11, m => busch(m, 0, 0.05, 0, 0.17, P.leaf)); auf(2, 5, m => busch(m, 0, 0.05, 0, 0.13, C.green)); auf(7, 8, m => fichte(m, 0, 0, 1.15, 0.3, { n: 4, seg: 6 })); auf(4, 4, m => fichte(m, 0, 0, 0.8, 0.22, { n: 3, seg: 6 })); for (const [j, i] of [[8, 7], [9, 10], [8, 3], [6, 6], [4, 9], [2, 8], [2, 13], [9, 4], [7, 13], [4, 12]]) auf(j, i, m => { for (let q = 0; q < 2; q++) busch(m, -0.05 + 0.13 * q, 0.04, 0.05 * q, 0.075 - 0.015 * q, q ? lin('#b07fc0') : lin('#9468a8'), { nu: 5, nv: 3, sq: 0.8 }); }); // Heidekraut
  // Mundloch: Tuerstoecke, Kappe, Bretterverzug, kleines Schindeldach, dunkler Stollen
  m.at(px, 0, zf, 0, m => {
    const w = 0.66, h = 0.94, z1 = 0.46, z0 = -0.5, dk = { c: lin('#2a1d18'), noAO: true }, blk = { c: lin('#0e0b0d'), noAO: true }; m.quad(V(-w / 2, 0.01, z0), V(w / 2, 0.01, z0), V(w / 2, h, z0), V(-w / 2, h, z0), blk);
    m.quad(V(-w / 2, 0, z1), V(-w / 2, 0, z0), V(-w / 2, h, z0), V(-w / 2, h, z1), dk); m.quad(V(w / 2, 0, z0), V(w / 2, 0, z1), V(w / 2, h, z1), V(w / 2, h, z0), dk); m.quad(V(-w / 2, h, z0), V(w / 2, h, z0), V(w / 2, h, z1), V(-w / 2, h, z1), dk); m.quad(V(-w / 2, 0.008, 0.36), V(w / 2, 0.008, 0.36), V(w / 2, 0.008, z0), V(-w / 2, 0.008, z0), { c: lin('#4a3429'), lay: LAY.SOIL, noAO: true });
    for (const s of [-1, 1]) m.box(s * (w / 2 + 0.05), 0, 0.2, 0.08, h, 0.5, { c: C.plank, lay: LAY.PLANKS, skip: 'b' }); for (const z of [z1 + 0.02, 0.1]) { for (const s of [-1, 1]) m.beam(s * (w / 2 + 0.05), 0, z, s * (w / 2 + 0.01), h, z, 0.13, S.oakL); m.beam(-w / 2 - 0.2, h + 0.03, z, w / 2 + 0.2, h + 0.03, z, 0.14, S.oakL); }
    quer(m, 0, h + 0.1, 0.17, m => m.gable(0, 0, 0, 0.66, w + 0.22, 0.34, { lay: LAY.SHINGLE, c: P.shingle, ov: 0.12, og: 0.08, gable: { c: C.plank, lay: LAY.PLANKS }, ridge: false }));
    m.at(0, h + 0.22, 0.52, 0, m => { for (const s of [-1, 1]) { m.push(); m.rotZ(s * PI / 4); m.beam(0, -0.15, 0.012 * s, 0, 0.13, 0.012 * s, 0.03, { c: C.pale }); m.box(0, 0.08, 0.012 * s, 0.13, 0.055, 0.045, { ...S.steel, skip: '-' }); m.pop(); } }); laterne(m, w / 2 + 0.05, 0.6, z1 + 0.15); m.beam(w / 2 + 0.05, 0.76, z1 + 0.06, w / 2 + 0.05, 0.76, z1 + 0.18, 0.02, S.iron);
    // Huntslauf aus Bohlen. Der Hunt fährt darauf (js/render/werkstueck.js)
    for (const s of [-1, 1]) m.box(s * 0.14, 0, 0.63, 0.13, 0.035, 1.9, { c: C.plank, lay: LAY.PLANKS, noAO: true }); for (let i = 0; i < 7; i++) m.box(0, 0, -0.15 + i * 0.27, 0.5, 0.022, 0.09, { ...S.oak, noAO: true });
  });
  // Vorplatz
  fleck(m, -0.1, 1.2, 1.75, 0.72, lin('#b98f6a')); fleck(m, 1.1, 0.85, 0.62, 0.46, lin('#a3694c'), { y: 0.019 });
  // Haspel ueber dem Schacht
  m.at(1.16, 0, 0.86, 0, m => { const k = { ...S.oakL }; m.box(0, 0, 0, 0.62, 0.14, 0.62, { c: P.oakLight, lay: LAY.PLANKS, rotUV: true, topO: { c: lin('#0e0b0d'), noAO: true } }); for (const s of [-1, 1]) { m.beam(-0.36, 0.13, s * 0.29, 0.36, 0.13, s * 0.29, 0.09, k); m.beam(s * 0.29, 0.13, -0.36, s * 0.29, 0.13, 0.36, 0.085, k); m.beam(s * 0.3, 0.1, 0, s * 0.3, 0.71, 0, 0.09, k); for (const q of [-1, 1]) m.beam(s * 0.3, 0.16, q * 0.26, s * 0.3, 0.5, 0, 0.055, k); } m.anchor('winch', 0, HASPEL.oben, 0); hubpunkt(m, HASPEL, 0.03, HASPEL.radius); });
  // Erzplatz, Scheideklotz, Gezaehe
  m.at(GRUBE.halde[0], 0, GRUBE.halde[1], 0, m => { m.anchor('pile', 0, 0.05, 0); for (const x of [-0.4, 0, 0.4]) m.beam(x, 0.025, -0.36, x, 0.025, 0.34, 0.05, S.oakL); });
  m.at(-0.42, 0, 1.6, 0, m => { trunk(m, 0, 0, 0, 0, 0.32, 0, 0.17, 9); fels(m, -0.2, 0.04, 0.14, 0.08, C.rust); fels(m, -0.14, 0.03, -0.18, 0.06, C.rustL); });
  geraet(m, -1.56, 0.8, 0, 'schaufel', 0.7); geraet(m, -1.7, 0.86, 0.2, 'hacke', 0.64); m.at(1.88, 0, 1.88, PI, m => wimpel(m, 0, 0, 0, 0.5, 0.26, { pole: 1.5 })); zaun(m, [[-1.9, 1.1], [-1.9, 1.88], [-1.42, 1.88]], { h: 0.36 }); fels(m, -1.7, 0.06, 1.42, 0.15, C.rust); fels(m, -1.62, 0.04, 1.62, 0.1, C.rustL); fels(m, -1.8, 0.04, 1.62, 0.09, lin('#7b6a78'));
}
// Die Handkurbel sitzt links am Bock, dort steht der Haspler (js/data/gewerke.js)
function haspel(k) {
  k.push(); k.rotZ(-H);
  k.cyl(0, -0.42, 0, 0.05, 0.05, 0.78, 8, S.oak);
  k.cyl(0, 0.35, 0, 0.061, 0.061, 0.022, 7, { ...S.iron, bottom: true });
  k.cyl(0, -0.16, 0, HASPEL.radius, HASPEL.radius, 0.32, 9, { c: C.rope, lay: LAY.WICKER, bottom: true });
  k.pop();
  k.beam(-0.41, 0, 0, -0.41, KURBEL.r, 0, 0.032, S.iron);
  k.beam(-0.4, KURBEL.r, 0, -0.6, KURBEL.r, 0, 0.034, { c: C.pale });
}

// Pechsiederei: Bohlensteg ueber schwarzem Moor, Siedekessel, Schilfhuette und Faesser
function pitchery(m, v) {
  const teer = { c: C.tar, lay: LAY.METAL, noAO: true }, pool = (x, z, rx, rz, s, matt) => { flat(m, round(m, x, z, rx + 0.16, rz + 0.16, 13, 0.1, s), 0.021, { c: lin('#4c4030'), lay: LAY.SOIL, noAO: true }); flat(m, round(m, x, z, rx, rz, 13, 0.09, s), 0.032, matt ? { ...teer, c: lin('#0c0b10'), lay: LAY.PLAIN } : teer); for (let i = 0; i < 5; i++) { const a = s + i * 1.3, r = 0.35 + 0.4 * m.rnd(); m.blob(x + cos(a) * rx * r, 0.02, z + sin(a) * rz * r, 0.03 + 0.04 * m.rnd(), { ...teer, c: lin('#3b3848'), half: true, nu: 7, nv: 2, noise: 0 }); } };
  fleck(m, 0.72, 1.4, 1.06, 0.5, lin('#76684a'), { y: 0.007, n: 16, j: 0.1 }); fleck(m, -0.55, 0.55, 1.35, 1.3, lin('#8d7a58'), { n: 17, j: 0.09 }); pool(0.82, -0.62, 1.0, 1.12, 0.4); pool(-1.38, 1.42, 0.38, 0.34, 2, 1); // der kleine Tuempel bleibt matt, sonst spiegelt er nur das Feuer
  // Schilf und Moos am Rand
  for (const [x, z, k] of [[1.76, -1.55, 9], [0.0, -1.78, 8], [1.82, 0.5, 8], [-1.8, 1.12, 5], [-1.0, 1.72, 4], [0.92, -1.86, 6]]) for (let i = 0; i < k; i++) { const a = m.rnd() * 6.3, r = 0.15 * m.rnd(), h = 0.4 + 0.36 * m.rnd(), px = x + cos(a) * r, pz = z + sin(a) * r, lx = (m.rnd() - 0.5) * 0.16, lz = (m.rnd() - 0.5) * 0.16, c = { c: pick([lin('#8f9c4a'), lin('#a8a857'), lin('#7a8a3e')], i), sway: p => 0.1 * min(1, p.y), lay: LAY.PLAIN, up: 0.4 }; const b = V(px - 0.016, 0, pz), e = V(px + 0.016, 0, pz), t = V(px + lx, h, pz + lz); face(m, [b, e, t], c); face(m, [e, b, t], c); if (i % 2) stem(m, px + lx * 0.8, h * 0.86, pz + lz * 0.8, px + lx, h * 0.86 + 0.1, pz + lz, 0.02, 0.018, 5, { c: lin('#6b4426'), lay: LAY.PLAIN, skip: '', sway: () => 0.06 }); }
  for (const [x, z, r] of [[-0.3, -1.72, 0.14], [1.74, 0.18, 0.13], [0.35, 0.72, 0.11], [-1.84, 0.78, 0.14]]) m.blob(x, 0.03, z, r, { c: C.moss, lay: LAY.LEAF, sq: 0.6, nu: 6, nv: 4 });
  // Stege: einer vom Eingang, einer vom Kessel; beide treffen sich auf der Schoepfbuehne im Becken
  const steg = (ax, az, bx, bz) => m.at((ax + bx) / 2, 0, (az + bz) / 2, atan2(az - bz, bx - ax), m => { const l = hypot(bx - ax, bz - az), n = Math.round(l / 0.17); for (const s of [-1, 1]) m.beam(-l / 2, 0.055, s * 0.15, l / 2, 0.055, s * 0.15, 0.07, { ...S.oak, noAO: true }); for (let i = 0; i < n; i++) m.box(-l / 2 + l * (i + 0.5) / n, 0.073 + 0.007 * (i % 2), (m.rnd() - 0.5) * 0.04, l / n - 0.014, 0.03, 0.48, { c: tint(C.plankG, 0.9 + 0.24 * m.rnd()), lay: LAY.PLANKS, noAO: true, skip: 'b' }); for (const s of [-1, 1]) for (const e of [-1, 1]) m.beam(s * (l / 2 - 0.12), 0, e * 0.23, s * (l / 2 - 0.12), 0.2, e * 0.23, 0.06, S.oakL); });
  steg(0.42, 0.76, 0.78, -0.4); steg(-0.36, 0.06, 0.62, -0.5); for (let i = 0; i < 4; i++) m.box(0.94, 0.088 + 0.006 * (i % 2), -0.86 + i * 0.17, 0.74, 0.03, 0.155, { c: tint(C.plankG, 0.92 + 0.22 * m.rnd()), lay: LAY.PLANKS, rotUV: true, noAO: true, skip: 'b' }); for (const x of [0.64, 1.24]) m.beam(x, 0.05, -0.92, x, 0.05, -0.3, 0.07, { ...S.oak, noAO: true }); for (const [x, z] of [[0.6, -0.93], [1.3, -0.93], [1.3, -0.29]]) m.beam(x, 0, z, x, 0.24, z, 0.07, S.oakL);
  // Schoepfgeraet: Bottich auf der Buehne, Kelle im Pech
  m.cyl(0.72, 0.12, -0.84, 0.1, 0.13, 0.18, 9, { c: C.plank, lay: LAY.PLANKS, topO: teer }); m.cyl(0.72, 0.17, -0.84, 0.122, 0.128, 0.03, 9, { ...S.iron, skip: 't' }); stem(m, 1.62, 0.04, -0.62, 1.32, 0.42, -0.34, 0.014, 0.014, 4, { c: C.pale }); m.cyl(1.63, 0.02, -0.62, 0.07, 0.085, 0.06, 7, { ...S.iron });
  // Siedekessel am Dreibein ueber dem Feuer
  m.at(-1.34, 0, 0.12, 0, m => {
    for (let i = 0; i < 9; i++) { const a = i * 2 * PI / 9; fels(m, cos(a) * 0.4, 0.06, sin(a) * 0.4, 0.105, tint(P.stoneDark, 0.8 + 0.25 * m.rnd()), { nu: 5, nv: 3 }); } m.cyl(0, 0, 0, 0.34, 0.3, 0.05, 9, { c: C.coalD, topO: { c: lin('#ff7a2a'), lay: LAY.EMBER } }); for (const a of [0.3, 1.35, 2.4]) trunk(m, cos(a) * 0.36, 0.06, sin(a) * 0.36, -cos(a) * 0.2, 0.11, -sin(a) * 0.2, 0.04, 6);
    m.cyl(0, 0.17, 0, 0.17, 0.33, 0.1, 11, { c: C.coalD, lay: LAY.METAL, skip: 't', bottom: true }); m.cyl(0, 0.27, 0, 0.33, 0.36, 0.2, 11, { c: lin('#3b3c44'), lay: LAY.METAL, topO: teer }); m.cyl(0, 0.44, 0, 0.365, 0.385, 0.03, 11, { c: lin('#565963'), lay: LAY.METAL, topO: { c: lin('#6a6d78') } }); m.push(); disc(m, 0.478, 0.335, 11, teer); m.pop(); for (const [x, z, r] of [[0.12, 0.08, 0.06], [-0.1, -0.06, 0.05], [0.02, -0.18, 0.04]]) m.blob(x, 0.47, z, r, { ...teer, c: lin('#46425a'), half: true, nu: 7, nv: 2, noise: 0 });
    for (const a of [-0.9, 1.2, 3.4]) m.beam(cos(a) * 0.6, 0, sin(a) * 0.52, 0, 1.36, 0, 0.055, S.oakL); m.beam(0, 1.3, 0, 0, 0.8, 0, 0.022, S.iron); for (const a of [0.4, 2.5, 4.6]) m.beam(0, 0.8, 0, cos(a) * 0.36, 0.47, sin(a) * 0.36, 0.018, S.iron); m.anchor('fire', 0, 0.05, 0, { s: 0.55, kind: 'kesselfeuer', h: 0.12, r: 0.41 }); m.anchor('smoke', 0, 0.42, 0, { s: 0.75, kind: 'smoulder' }); // niedriges Feuer unter dem Kessel, dunkler Qualm darüber
  });
  // Rinne vom Kessel: Hier läuft das gesottene Pech in den Eimer (js/render/werkstueck-dienste.js)
  { const [x, z, y] = PECH.ablauf, X = PECH.kessel[0] + (x - PECH.kessel[0]) * 0.52, Z = PECH.kessel[1] + (z - PECH.kessel[1]) * 0.52; m.beam(X, 0.40, Z, x, y, z, 0.05, S.oakL); m.beam(X, 0.43, Z, x, y + 0.026, z, 0.022, { ...teer, noAO: true }); m.beam(x + 0.05, 0, z - 0.06, x, y - 0.02, z - 0.03, 0.03, S.oakL); m.beam(x - 0.06, 0, z - 0.04, x, y - 0.02, z - 0.03, 0.03, S.oakL); }
  m.at(PECH.holz[0], 0, PECH.holz[1] + 0.02, 0, m => { for (const s of [-1, 1]) m.beam(s * 0.13, 0.02, -0.10, s * 0.13, 0.02, 0.10, 0.035, S.oakL); }); // Lager fuers Kienholz
  // Schilfhuette mit offener Front fuer Brennholz und Geraet
  m.at(-1.2, 0, -1.2, 0, m => { const w = 1.24, d = 1.0, h = 1.04; /* so hoch, dass er aufrecht zur Tür hineinkommt */ m.box(0, 0, -0.06, w - 0.1, h, d - 0.22, { c: tint(C.plankD, 1.05), lay: LAY.PLANKS, skip: 'bt' }); for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) m.box(x, 0, z, 0.09, h, 0.09, { ...S.oakL, skip: 'bt' }); for (const s of [-1, 1]) m.beam(-w / 2 - 0.06, h - 0.03, s * (d / 2 - 0.05), w / 2 + 0.06, h - 0.03, s * (d / 2 - 0.05), 0.09, S.oakL); stroh(m, 0, h, 0, w, d, 0.74, { c: lin('#c3ab6c'), ov: 0.10, og: 0.14, f: 0.34, th: 0.15, wall: { c: C.plankD, lay: LAY.PLANKS } }); m.door(0.28, 0, d / 2 - 0.166, 0.38, 0.84, { c: C.redOak }); beuge(m, -0.28, 0, d / 2 - 0.14, 0.5, 0.34, 0.24, { r: 0.05 }); });
  // Pechfaesser, eines offen; Trichter; Wimpel am Steg
  for (const [x, z, r, h, o] of [[1.5, 1.5, 0.18, 0.42, 0], [1.1, 1.62, 0.18, 0.42, 1], [1.62, 1.08, 0.17, 0.4, 1], [1.28, 1.2, 0.17, 0.4, 2]]) { cask(m, x, 0, z, r, h, { c: tint(C.plankD, 1.12), topO: o === 1 ? teer : undefined }); if (o === 1) for (const a of [0.6, 2.8, 4.4]) m.at(x, 0, z, a, m => m.box(0, h - 0.17, r * 0.88, 0.05, 0.17, 0.025, { ...teer, taper: 0.006 })); } m.push(); m.move(1.38, 0.17, 1.78); m.rotY(0.3); m.rotZ(H); cask(m, 0, -0.2, 0, 0.165, 0.4, { c: tint(C.plankD, 1.1) }); m.push(); m.rotX(PI); disc(m, 0.2, 0.135, 8, { c: C.log, lay: LAY.PLANKS }); m.pop(); m.pop(); wimpel(m, 1.32, 0.2, -0.29, 0.44, 0.24, { pole: 1.15 });
}

// Markt: Obst und Backwerk im Norden, Tuch und Fisch an den Seiten. Die Mitte und der
// Quergang zu den Haendlern bleiben frei (spots/land.js und die Besucher in musse.js).
function market(m) {
  // Beide Seiteneingaenge fuer die Kundschaft auch vom saisonalen Beiwerk freihalten.
  for (const x of [-1.85, 1.85]) m.tuerort(x, 0, -0.78, 1.1);

  // Abgetretenes Kleinpflaster mit einer Lage groesserer Randsteine.
  const ring = round(m, 0, 0.1, 1.06, 1.1, 22, 0.035);
  const innen = ring.map(([x, z]) => [x * 0.87, 0.1 + (z - 0.1) * 0.87]);
  flat(m, innen, 0.014, { c: tint(P.stoneCap, 0.83), lay: LAY.COBBLE, noAO: true });
  for (let i = 0; i < ring.length; i++) {
    const j = (i + 1) % ring.length;
    flat(m, [ring[i], blend(ring[j], ring[i], 0.054), blend(innen[j], innen[i], 0.054), innen[i]], 0.014,
      { c: tint(P.base, 0.57 + m.rnd() * 0.56), lay: LAY.PLAIN, noAO: true });
  }

  // Pro Stand eine abnehmbare Bohle auf zwei Boecken. Die Waren stehen vor der Traufe.
  // Das Leinen liegt auf den Stangen auf und sackt nur zwischen den Auflagern durch.
  function stand(x, z, ry, breite, hoehe, farbe, seite, auslage) {
    m.at(x, 0, z, ry, m => {
      const r = breite / 2, pf = r - 0.06, hinten = farbe ? -0.46 : -0.16, vorn = 0.035, traufe = hoehe - 0.26;
      tisch(m, 0, 0.29, breite, 0.56, 0.48, 0, { c: P.woodPale });
      m.box(0, 0.34, 0.5, breite - 0.17, 0.09, 0.055, S.oak);
      for (const s of [-1, 1]) {
        const a = s * pf;
        m.beam(a, 0, hinten, a, hoehe + 0.075, hinten, 0.078, S.oak);
        m.beam(a, 0.3, hinten, a, 0.4, 0.4, 0.063, S.oakL);
        if (!farbe) continue; // Der Tuchhaendler haengt die Stoffe ueber die Stange.
        m.box(a, hoehe - 0.006, hinten, 0.093, 0.033, 0.093, { c: P.hay, lay: LAY.WICKER });
        m.beam(a, 0.48, vorn, a, traufe - 0.045, vorn, 0.06, S.oak);
        m.beam(a, hoehe - 0.15, hinten, a, traufe - 0.081, vorn, 0.055, S.oakL);
        m.beam(a, traufe - 0.28, hinten, a, traufe - 0.053, vorn - 0.04, 0.042, S.oak);
      }
      // Die Stange liegt unter der Plane leicht nach innen, auch an der hinteren Falte.
      const first = hinten + (farbe ? 0.013 : 0), oben = hoehe - (farbe ? 0.079 : 0.055);
      m.beam(-r - 0.035, oben, first, r + 0.035, oben, first, 0.06, S.oakL);
      if (farbe) {
        m.beam(-r, traufe - 0.054, vorn, r, traufe - 0.054, vorn, 0.055, S.oakL);
        // Unterer Saum, Vorderkante, Mulde, First und kurze Rueckbahn.
        const profil = [[0.109, traufe - 0.16], [0.105, traufe - 0.119], [0.085, traufe],
          [-0.19, traufe + 0.065], [hinten, hoehe], [-0.565, hoehe - 0.095]];
        const bahn = profil.map(([z, y], i) => Array.from({ length: 9 }, (_, j) => {
          const u = j / 8, falte = sin(j * 2.5) * 0.022, lose = i < 2 || i === 5;
          return V((2 * u - 1) * (r + 0.06), y - (lose ? 0.085 : i === 3 ? 0.09 : 0) * sin(PI * u) + (i === 3 ? falte : 0), z + (lose ? falte : 0));
        }));
        sheet(m, bahn, { c: farbe, lay: LAY.CLOTH, two: true, noAO: true,
          col: (i, j) => ({ c: tint(farbe, i === 0 ? 0.54 : (j === 0 || j === 7) ? 0.85 : 1) }) });
      }
      const lx = seite * (pf - 0.135), lz = farbe ? vorn : hinten, ly = (farbe ? traufe : hoehe) - 0.345;
      m.beam(lx, ly + 0.18, lz, lx, ly + 0.33, lz, 0.018, S.iron);
      laterne(m, lx, ly, lz);
      m.at(0, 0.48, 0.29, 0, m => auslage(m, hinten - 0.29, hoehe - 0.48));
    });
  }

  // Ein Tuch laeuft von der Tischplatte ueber die Kante. Die Webkante folgt den Falten.
  function tuch(m, x, breite, laenge, farbe, saum) {
    const bahn = [[0.28 + laenge * 0.14, -laenge], [0.31, 0.04 - laenge], [0.305, -0.07], [0.28, 0.009], [-0.25, 0.009]];
    sheet(m, bahn.map(([z, y], i) => Array.from({ length: 7 }, (_, j) => {
      const u = j / 6, falte = sin(j * 2.3) * 0.023;
      return V(x + (u - 0.5) * breite, y + (i < 2 ? falte - 0.02 * u : 0), z + (i < 3 ? falte : 0));
    })), { lay: LAY.CLOTH, c: farbe, col: i => i === 0 ? { c: saum } : {} });
  }

  // Die Auslage zeigt die Sorten, die Besucher hier kaufen, keinen Lagerbestand.
  stand(-1.56, -1.88, 0, 1.56, 1.57, blend(P.red, P.tile, 0.4), -1, m => {
    tuch(m, -0.02, 0.78, 0.31, P.red, P.hay);
    for (const [x, z, h, c] of [[-0.51, 0.02, 0.14, tint(P.red, 1.21)], [0, -0.025, 0.21, C.straw], [0.51, 0.02, 0.14, C.green]]) {
      basket(m, x, 0.01, z, 0.236, h, { c: tint(c, 0.55), handle: x === 0 });
      for (let i = 0; i < 10; i++) {
        const a = i < 7 ? i * 2 * PI / 7 : i * 2 * PI / 3, r = i < 7 ? 0.144 : 0.073;
        ball(m, x + r * cos(a), h + (i < 7 ? 0.036 : 0.131), z + r * sin(a), 0.069,
          tint(c, 0.86 + m.rnd() * 0.4), { sq: 0.93, noise: 0.08 });
      }
    }
  });
  stand(1.56, -1.88, 0, 1.56, 1.51, blend(P.hay, P.linen, 0.42), 1, m => {
    tuch(m, 0.31, 0.81, 0.35, P.cloth, P.red);
    bin(m, -0.407, 0, 0, 0.68, 0.112, 0.53, { c: P.oakLight, fill: 0.8 });
    for (const x of [-0.55, -0.27]) for (const z of [-0.119, 0.119]) loaf(m, x, 0.09, z, 0.135, { c: x < -0.4 ? P.wood : C.rustD });
    loaf(m, -0.4, 0.168, -0.02, 0.15, { c: P.thatch });
    for (let i = 0; i < 3; i++) cheese(m, 0.14, 0.01 + i * 0.092, -0.05, 0.174 - i * 0.008, 0.092, { c: i % 2 ? P.leafGold : C.strawD, top: P.hay });
    cheese(m, 0.525, 0.01, 0.038, 0.2, 0.123, { cut: 1.28, a0: 0.72, c: P.hay });
  });
  // Waid, Krapp und ungefaerbte Wolle am Stab. Darunter gefaltete Tuche und gerollte Ballen.
  stand(-1.89, 0.43, H, 1.44, 1.36, null, -1, (m, z, h) => {
    for (const [x, c, l] of [[-0.228, P.linen, 0.63], [0.08, P.red, 0.92], [0.403, P.blue, 0.77]]) {
      decke(m, x, h - 0.052, z, 0.286, l, l * 0.75, { c, lay: LAY.CLOTH });
    }
    tuch(m, -0.32, 0.63, 0.377, P.blue, P.hay);
    const stoff = [P.linen, P.hay, P.cloth, P.red, P.blue];
    for (let i = 0; i < 5; i++) {
      const x = i < 3 ? -0.56 + i * 0.207 : -0.456 + (i - 3) * 0.207, y = i < 3 ? 0.11 : 0.277;
      m.at(x, y, 0.24 - (i % 3) * 0.025, PI, m => {
        m.rotX(H);
        m.cyl(0, 0, 0, 0.102, 0.095, 0.47, 9, { c: stoff[i], lay: LAY.CLOTH, bottom: true });
        m.rotX(PI);
        disc(m, 0.006, 0.041, 8, { c: tint(stoff[i], 0.32), lay: LAY.CLOTH });
      });
    }
    for (let i = 0; i < 4; i++) m.at(0.38, i * 0.066, 0, 0.05 * (i % 2), m =>
      m.box(0, 0, 0, 0.54 - i * 0.025, 0.066, 0.44, { c: stoff[i], lay: LAY.CLOTH, taper: 0.008 }));
  });
  // Fischbank mit geflochtener Matte und Tragkorb.
  stand(1.89, 0.53, -H, 1.44, 1.49, tint(P.blue, 1.45), 1, m => {
    tuch(m, -0.24, 0.84, 0.27, P.linen, P.blue);
    m.box(-0.25, 0.012, 0, 0.84, 0.03, 0.49, { c: P.oak, lay: LAY.WICKER });
    for (let i = 0; i < 4; i++) fish(m, -0.536 + 0.192 * i, 0.1, 0, 0.46, H + 0.15, { c: i % 2 ? C.blueG : C.blueD });
    basket(m, 0.45, 0, 0.02, 0.226, 0.2, { c: P.oak, handle: true });
    for (let i = 0; i < 3; i++) fish(m, 0.45, 0.22, -0.09 + 0.11 * i, 0.37, 0.18, { c: C.blueG });
  });

  // Die oeffentliche Waage im Durchblick zwischen den Zelten. Drei Schnuere je Schale,
  // ein eiserner Zeiger am Waagbalken und gestaffelte Gewichte auf der Eichbank.
  m.at(0, 0, -2.19, 0, m => {
    const messing = { c: P.gold, lay: LAY.METAL }, holz = { ...S.oak, open: true };
    m.cyl(0, 0, 0, 0.29, 0.22, 0.26, 8, { ...S.rub, flat: true });
    m.beam(0, 0.23, 0, 0, 2.198, 0, 0.14, S.oak);
    m.beam(0, 1.96, -0.16, 0, 1.96, 0.46, 0.115, S.oakL);
    m.beam(0, 1.5, 0, 0, 1.94, 0.35, 0.064, holz);
    m.box(0, 2.13, 0, 0.17, 0.065, 0.17, S.iron);
    m.cone(0, 2.195, 0, 0.113, 0.165, 4, S.oakL);
    tisch(m, 0, 0.306, 1.16, 0.44, 0.46, 0, { c: P.tool });
    for (let i = 0; i < 4; i++) {
      const x = -0.4 + i * 0.208, r = 0.113 - i * 0.017;
      m.cyl(x, 0.46, 0.34, r, r * 0.77, r * 1.44, 8, { ...S.iron, topO: messing });
      m.cyl(x, 0.46 + r * 1.44, 0.34, 0.028, 0.038, 0.043, 6, messing);
    }
    m.beam(0, 1.96, 0.39, 0, 1.43, 0.39, 0.048, S.iron);
    m.beam(-0.59, 1.66, 0.39, 0.59, 1.66, 0.39, 0.072, S.iron);
    stem(m, 0, 1.66, 0.34, 0, 1.66, 0.46, 0.107, 0.092, 10, { ...messing, skip: '', bottom: true });
    for (const x of [-0.433, 0.433]) {
      m.cyl(x, 1.605, 0.39, 0.061, 0.061, 0.117, 7, messing);
      for (let i = 0; i < 3; i++) {
        const a = i * 2 * PI / 3 - H;
        m.beam(x, 1.62, 0.39, x + 0.224 * cos(a), 0.935, 0.39 + 0.224 * sin(a), 0.02, { ...S.iron, open: true });
      }
      m.cyl(x, 0.817, 0.39, 0.095, 0.226, 0.112, 12, { ...messing, bottom: true, skip: 't' });
      m.cyl(x, 0.922, 0.39, 0.233, 0.24, 0.026, 12, { ...messing, skip: 't' });
      // Offene Innenseite mit hellem Rand und vertieftem Boden.
      m.at(x, 0, 0.39, 0, m => {
        const schale = [[0.24, 0.948], [0.211, 0.948], [0.088, 0.846]];
        sheet(m, schale.map(([r, y]) => Array.from({ length: 13 }, (_, j) => V(cos(j * PI / 6) * r, y, -sin(j * PI / 6) * r))),
          { ...messing, loop: true, flat: true });
        disc(m, 0.846, 0.088, 12, { ...messing, ao: 0.65 });
      });
    }
  });

  // Der Handkarren steht mit den Holmen nach innen, ganz innerhalb der fuenf Kacheln.
  karren(m, -1.97, 1.92, PI + 0.13, m => {
    for (let i = 0; i < 8; i++) {
      const x = ((i % 3) - 1) * 0.239 + (i >= 6 ? 0.12 : 0);
      m.at(x, i < 6 ? 0.107 : 0.267, i < 6 ? (i < 3 ? -0.115 : 0.115) : 0, i * 1.4, m => {
        ball(m, 0, 0, 0, 0.121, blend(C.green, P.cloth, 0.46), { noise: 0.08 });
        for (let j = 0; j < 4; j++) {
          const a = j * H;
          zweis(m, [[0, -0.105, 0], [cos(a - 0.78) * 0.124, 0.05, sin(a - 0.78) * 0.124],
            [cos(a) * 0.133, 0.089, sin(a) * 0.133], [cos(a + 0.78) * 0.124, 0.05, sin(a + 0.78) * 0.124]], { c: P.leaf, lay: LAY.LEAF });
        }
      });
    }
  }, { l: 0.81, w: 0.55, r: 0.25 });
  m.at(1.76, 0, 1.928, -0.145, m => {
    tisch(m, 0, 0, 1.07, 0.74, 0.21, 0, { c: P.oak });
    for (const [x, z, r, h, c] of [[-0.273, -0.11, 0.181, 0.49, P.tile], [0.183, -0.12, 0.161, 0.395, P.copper], [0.331, 0.191, 0.118, 0.29, C.clay]]) {
      krug(m, x, 0.21, z, r, h, c);
      for (const s of [-1, 1]) {
        const a = x + s * r * 1.26;
        m.beam(x + s * r * 0.45, 0.21 + h * 0.83, z, a, 0.21 + h * 0.78, z, 0.036, { c, lay: LAY.PLAIN });
        m.beam(a, 0.21 + h * 0.79, z, x + s * r * 0.86, 0.21 + h * 0.451, z, 0.036, { c, lay: LAY.PLAIN });
      }
    }
    basket(m, -0.067, 0.21, 0.176, 0.186, 0.19, { c: C.straw, heap: 0.44, handle: true });
  });
}
// bauchiger Tonkrug
const krug = (m, x, y, z, r, h, c) => { m.cyl(x, y, z, r * 0.6, r, h * 0.45, 9, { c, lay: LAY.PLAIN, skip: 't' }); m.cyl(x, y + h * 0.45, z, r, r * 0.5, h * 0.35, 9, { c: tint(c, 1.06), lay: LAY.PLAIN, skip: 't' }); m.cyl(x, y + h * 0.8, z, r * 0.5, r * 0.64, h * 0.2, 9, { c: tint(c, 0.94), lay: LAY.PLAIN, topO: { c: C.coalD } }); };

// =====================================================================================================================
// Gruppe 3: Speicher, Backhaus, Brauhaus, Wirtshaus, Muehle
// =====================================================================================================================
// Brett mit Maserung in Laengsrichtung; Oberkante auf y, l entlang z (ry dreht)
const brett = (m, x, y, z, b, l, ry = 0, c = C.plank, t = 0.05) => m.at(x, y - t, z, ry, m => m.box(0, 0, 0, b, t, l, { c: tint(c, 0.9 + 0.2 * m.rnd()), lay: LAY.PLANKS, noAO: true }));
// gestreiftes Sonnendach vor einer Wand (Wand bei z = 0): n Bahnen in Herrschaftsfarbe und Weiss
function markise(m, x, y, z, l, tief, fall, n = 6, o = {}) {
  const f = { c: P.linen, lay: LAY.CLOTH, noAO: true }; for (let i = 0; i < n; i++) { const a = x - l / 2 + l * i / n, b = a + l / n; zweis(m, [[a, y - fall, z + tief], [b, y - fall, z + tief], [b, y, z], [a, y, z]], f); zweis(m, [[a, y - fall, z + tief], [a, y - fall - 0.06, z + tief + 0.01], [(a + b) / 2, y - fall - 0.1, z + tief + 0.012], [b, y - fall - 0.06, z + tief + 0.01], [b, y - fall, z + tief]], f, 0.82); }
  for (const s of [-1, 1]) m.beam(x + s * (l / 2 - 0.03), y - fall * 0.92 - 0.03, z + tief * 0.92, x + s * (l / 2 - 0.03), y - fall - 0.16, z + 0.01, 0.024, S.iron);
}
// Humpen mit Schaumkrone
const humpen = (m, x, y, z, s = 1) => { m.cyl(x, y, z, 0.038 * s, 0.034 * s, 0.078 * s, 7, { c: lin('#b98a52'), lay: LAY.PLANKS, skip: 't' }); m.blob(x, y + 0.074 * s, z, 0.04 * s, { c: P.white, lay: LAY.PLAIN, half: true, nu: 6, nv: 2, noise: 0.12, sq: 0.75 }); };
// Eckquader an einer lotrechten Mauerkante, sx/sz = Richtung der Ecke
const eckquader = (m, x, z, h, sx, sz, c = P.stoneCap) => { const n = Math.round(h / 0.22); for (let i = 0; i < n; i++) { const a = i % 2 ? 0.26 : 0.17, b = i % 2 ? 0.17 : 0.26; m.box(x - sx * (a / 2 - 0.022), h * i / n, z - sz * (b / 2 - 0.022), a, h / n - 0.012, b, { c: tint(c, 0.94 + 0.14 * m.rnd()), lay: LAY.PLAIN, skip: 'bt' }); } };
// Gaube mit kleinem Satteldach, Front nach +z; Ursprung = Mitte der Frontwand unten
const gaube = (m, x, y, z, w, h, t, wand, dach) => m.at(x, y, z, 0, m => { m.box(0, 0, -t / 2, w, h, t, { c: wand, lay: LAY.PLASTER, skip: 'bt' }); for (const s of [-1, 1]) m.beam(s * (w / 2 - 0.02), 0, 0.012, s * (w / 2 - 0.02), h, 0.012, 0.05, S.oak); quer(m, 0, h, -t / 2, m => m.gable(0, 0, 0, t, w, w * 0.52, { c: dach, lay: LAY.TILE, ov: 0.08, og: 0.09, th: 0.06, ridge: false, gable: { c: wand, lay: LAY.PLASTER } })); m.window(0, 0.08, 0.004, w * 0.5, h * 0.72, {}); });

// Kornspeicher: Bohlenkammer auf Pilzsteinen, darueber weisses Fachwerk und rotes Dach; aussen herum sechs Stellplaetze auf der Laube
function granary(m, v, level, style, site) {
  const dy = 0.4, cx = -0.5, cz = -0.56, w = 2.66, d = 2.56, h1 = 0.94, h2 = 0.7, w2 = w + 0.14, d2 = d + 0.14, rh = 1.52, y1 = dy + h1, y2 = y1 + h2, honig = [lin('#cf9450'), lin('#bd8a5c'), lin('#cda264')][v % 3], dach = [P.tile, P.tileOld, P.tileDark][v % 3];
  // Keep the draw order stable for the seeded wood grain, roof and hardware.
  const at = site?.at ?? ((progress, draw) => draw());
  at(0.01, () => {
    fleck(m, -1.42, 1.82, 0.5, 0.2, C.path); fleck(m, 0.3, 0.3, 1.5, 1.5, lin('#7b6a4d'), { y: 0.011, n: 12 });
  });
  for (const [x, z] of [[-0.86, 1.76], [0.02, 1.78], [0.9, 1.78], [1.77, 1.77], [1.78, 0.9], [1.78, 0.0], [1.78, -0.9], [1.77, -1.76], [0.9, -1.78], [0, -1.78], [-0.9, -1.78], [-1.76, -1.76], [-1.78, -0.9], [-1.78, 0], [-1.78, 0.86]]) at(0.035 + (z + 1.8) * 0.01, () => {
    m.cyl(x, 0, z, 0.14, 0.085, 0.23, 7, { c: P.stoneCap, lay: LAY.PLAIN, skip: 't' }); m.cyl(x, 0.23, z, 0.13, 0.19, 0.045, 8, { c: P.stoneCap, lay: LAY.PLAIN, skip: 't' }); m.cyl(x, 0.275, z, 0.19, 0.15, 0.05, 8, { c: tint(P.stoneCap, 1.1), lay: LAY.PLAIN });
  });
  // Laube: vorn Bohlen entlang x, rechts entlang z, Randhoelzer
  for (let i = 0; i < 5; i++) {
    const z = 0.845 + i * 0.235, l = i < 2 ? 3.8 : 2.86;
    at(0.155 + i * 0.016, () => brett(m, 1.9 - l / 2, dy, z, 0.225, l, H));
  }
  for (let i = 0; i < 5; i++) at(0.147 + i * 0.016, () => brett(m, 0.92 + i * 0.22, dy, -0.59, 0.21, 2.6));
  at(0.13, () => m.box(-0.5, 0.33, -0.58, 2.8, 0.07, 2.6, S.oakL));
  at(0.085, () => {
    for (const [a, b, c, e] of [[-0.98, 1.88, 1.9, 1.88], [1.88, 1.9, 1.88, -1.9], [-1.88, 1.28, -1.88, -1.9], [-1.9, 1.27, -0.96, 1.27], [-0.96, 1.27, -0.96, 1.9], [-1.9, -1.88, 1.9, -1.88]]) m.beam(a, 0.355, b, c, 0.355, e, 0.085, S.oakL);
  });
  for (let i = 0; i < 3; i++) at(0.225 + i * 0.01, () => m.box(-1.43, 0, 1.82 - i * 0.2, 0.74, 0.115 * (i + 1), 0.2, { c: tint(C.plankG, 0.95 + 0.08 * i), lay: LAY.PLANKS }));
  for (const [x, z] of [[1.42, 1.41], [0.45, 1.41], [-0.5, 1.41], [1.42, 0.43], [1.42, -0.54], [1.42, -1.5]]) m.anchor('slot', x, dy + 0.005, z);
  m.at(cx, 0, cz, 0, m => {
    // Bohlenkammer: liegende Bohlen zwischen Staendern
    at(0.35, () => m.box(0, dy - 0.05, 0, w, h1 + 0.05, d, { c: honig, lay: LAY.PLANKS, rotUV: true, skip: 'bt' }));
    const st = site ? { ...S.oak, topO: { u0: 0 } } : { ...S.oak, skip: 'bt' };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) at(0.28 + i * 0.014, () => {
        if (!(s > 0 && i === 1)) m.box(-w / 2 + 0.05 + i * (w - 0.1) / 3, dy, s * (d / 2 + 0.005), 0.13, h1, 0.13, st);
        if (i % 3) m.box(s * (w / 2 + 0.005), dy, -d / 2 + 0.05 + i * (d - 0.1) / 3, 0.13, h1, 0.13, st);
      });
      at(0.26, () => {
        m.beam(-w / 2 - 0.04, dy + 0.05, s * (d / 2 + 0.01), w / 2 + 0.04, dy + 0.05, s * (d / 2 + 0.01), 0.12, S.oak);
        m.beam(s * (w / 2 + 0.01), dy + 0.05, -d / 2, s * (w / 2 + 0.01), dy + 0.05, d / 2, 0.12, S.oak);
      });
    }
    // offene Tuer mit Kornsaecken im Dunkeln
    const dx = -0.86;
    at(0.365, () => {
      m.quad(V(dx - 0.28, dy + 0.02, d / 2 + 0.012), V(dx + 0.28, dy + 0.02, d / 2 + 0.012), V(dx + 0.28, dy + 0.8, d / 2 + 0.012), V(dx - 0.28, dy + 0.8, d / 2 + 0.012), { c: lin('#241a14'), noAO: true });
      for (const s of [-1, 1]) m.beam(dx + s * 0.3, dy, d / 2 + 0.03, dx + s * 0.3, dy + 0.84, d / 2 + 0.03, 0.09, S.oak); m.beam(dx - 0.36, dy + 0.83, d / 2 + 0.03, dx + 0.36, dy + 0.83, d / 2 + 0.03, 0.1, S.oak);
    });
    at(0.915, () => {
      m.box(dx + 0.31, dy + 0.02, d / 2 + 0.3, 0.035, 0.76, 0.5, { c: P.white, lay: LAY.PLANKS, team: 0.92, skip: '-' }); for (const k of [0.2, 0.6]) m.box(dx + 0.31, dy + k, d / 2 + 0.27, 0.05, 0.04, 0.44, { ...S.iron, skip: '-' }); sackUp(m, dx - 0.12, dy, d / 2 + 0.02, 0.13, 0.36); m.beam(-1.21, y1 - 0.07, d / 2, -1.21, y1 - 0.07, d / 2 + 0.2, 0.024, S.iron); laterne(m, -1.21, y1 - 0.27, d / 2 + 0.16);
    });
    // Zwiebel- und Kraeuterzoepfe
    at(0.935, () => {
      for (const [x, c, n] of [[0.0, '#d9a441', 5], [0.17, '#a8453f', 4], [0.98, '#7f9c4c', 3], [1.12, '#d9a441', 5]]) for (let i = 0; i < n; i++) ball(m, x + (i % 2 ? 0.03 : -0.03), y1 - 0.16 - i * 0.085, d / 2 + 0.06, 0.052, tint(lin(c), 0.9 + 0.2 * m.rnd()));
    });
    // Obergeschoss auf Balkenkoepfen
    at(0.425, () => {
      for (let i = 0; i < 6; i++) m.box(-w / 2 + 0.16 + i * (w - 0.32) / 5, y1 - 0.09, d / 2 + 0.05, 0.09, 0.09, 0.15, { ...S.oakL, skip: '-' });
      for (let i = 0; i < 5; i++) m.box(w / 2 + 0.05, y1 - 0.09, -d / 2 + 0.2 + i * (d - 0.4) / 4, 0.15, 0.09, 0.09, { ...S.oakL, skip: '-' });
    });
    at(0.555, () => fach(m, 0, y1, 0, w2, h2, d2, { s: '/WmW\\', n: '/x.x\\', e: 'xw/wx', w: 'xw\\wx' }, { c: P.plaster }));
    const roof = () => quer(m, 0, y2, 0, m => m.gable(0, 0, 0, d2, w2, rh, { c: dach, lay: LAY.TILE, gable: false, ov: 0.2, og: 0.2, sag: 0.04 }));
    if (site) site.cover(m, cx, roof);
    else roof();
    for (const s of [-1, 1]) m.at(0, y2, s * d2 / 2, s > 0 ? 0 : PI, m => {
      at(s < 0 ? 0.71 : 0.74, () => giebel(m, w2 / 2, rh, { k: 0.5, win: s < 0 }));
      if (s < 0) return; // Ladeluke mit Aufzug
      at(0.91, () => {
        m.box(0, 0.11, 0.045, 0.46, 0.6, 0.1, { c: C.redOak, lay: LAY.PLANKS, skip: 'n' }); for (const q of [-1, 1]) { m.beam(q * 0.25, 0.08, 0.06, q * 0.25, 0.75, 0.06, 0.075, S.oak); m.box(q * 0.12, 0.2, 0.1, 0.18, 0.035, 0.012, S.iron); m.box(q * 0.12, 0.55, 0.1, 0.18, 0.035, 0.012, S.iron); } m.beam(-0.3, 0.74, 0.06, 0.3, 0.74, 0.06, 0.085, S.oak);
      });
      at(0.92, () => {
        m.beam(0, 1.02, -0.2, 0, 1.02, 0.56, 0.12, S.oakL); m.beam(0, 0.8, 0.05, 0, 0.98, 0.36, 0.06, S.oakL); m.push(); m.move(-0.035, 0.94, 0.48); m.rotZ(-H); m.cyl(0, 0, 0, 0.075, 0.075, 0.07, 9, { ...S.oak, bottom: true }); m.pop();
      });
      at(0.925, () => {
        m.beam(0.0, 0.92, 0.55, 0, -0.3, 0.55, 0.02, { c: C.rope }); sackUp(m, 0, -0.68, 0.55, 0.13, 0.38, { c: lin('#e3d2a8') });
      });
    });
    at(0.95, () => m.at(0, y2 + rh + 0.1, d2 / 2 + 0.05, 0, m => { m.beam(0, -0.06, 0, 0, 0.44, 0, 0.03, S.iron); ball(m, 0, 0.12, 0, 0.05, P.gold, { lay: LAY.METAL, nu: 6, nv: 4 }); wimpel(m, 0, 0.42, 0, 0.42, 0.22, { pole: 0 }); }));
  });
  at(0.94, () => geraet(m, 0.6, 0.86, 0.0, 'schaufel', 0.62, { y: dy }));
  site?.frame(m, at, { cx, cz, dy, w, d, w2, d2, y1, y2, rh });
}

// Backhaus: rosa Giebelhaus mit Brotladen, daneben der grosse Kuppelofen unter dem Schleppdach, Knettisch im Hof
function bakery(m, v, level, style, site) {
  const at = site?.at ?? ((progress, draw) => draw());
  markEntrance(m, 0, 0, 'bakery');
  const wand = [P.plasterRose, lin('#e9c377'), lin('#dcc9a8')][v % 3], dach = [P.tile, P.tileDark, P.tileOld][v % 3], cx = -0.84, cz = -0.98, w = 1.98, d = 1.64, h = 0.98, rh = 1.24, mehl = lin('#efe6d3'), kruste = ['#c47f3a', '#d39449', '#b87232', '#d9a052'].map(lin);
  at(0.07, () => fleck(m, 0.25, 0.95, 1.5, 0.72, C.path));
  at(1, () => fleck(m, -0.8, 0.9, 0.44, 0.52, blend(C.path, mehl, 0.45), { y: 0.02, n: 15, j: 0.18 }));
  at(1, () => fleck(m, 1.06, 0.05, 0.6, 0.36, lin('#6f6156'), { y: 0.02 }));
  m.at(cx, 0, cz, 0, m => {
    at(0.285, () => frontWall(m, 0, 0, 0, w + 0.08, 0.18, d + 0.08, S.rub));
    at(0.818, () => fach(m, 0, 0.18, 0, w, h, d, { s: '..', n: '/w\\', e: '/.\\', w: '\\w/' }, { c: wand, entry: 1 }));
    at(0.94, () => quer(m, 0, 0.18 + h, 0, m => m.gable(0, 0, 0, d, w, rh, { c: dach, lay: LAY.TILE, gable: false, ov: 0.2, og: 0.18, sag: 0.03 })));
    for (const s of [-1, 1]) at(s < 0 ? 0.86 : 0.875, () => m.at(0, 0.18 + h, s * d / 2, s > 0 ? 0 : PI, m => giebel(m, w / 2, rh, { wall: { c: wand, lay: LAY.PLASTER }, k: 0.48, win: true })));
    at(0.85, () => { m.tuerort(0.5, 0.07, d / 2, 0.5); entrance(m, 0.5, 0.07, d / 2, { noStep: 1 }); });
    at(0.325, () => m.box(0.5, 0, d / 2 + 0.17, 0.68, 0.08, 0.28, S.cap));
    // Stock the counter only after the oven opens.
    m.at(-0.48, 0, d / 2, 0, m => {
      at(0.955, () => { m.quad(V(-0.32, 0.52, 0.03), V(0.32, 0.52, 0.03), V(0.32, 0.94, 0.03), V(-0.32, 0.94, 0.03), { c: lin('#3a2a18'), lay: LAY.GLOW, ao: 0, noAO: true }); for (const s of [-1, 1]) m.beam(s * 0.34, 0.5, 0.045, s * 0.34, 0.97, 0.045, 0.06, S.oak); m.beam(-0.38, 0.96, 0.045, 0.38, 0.96, 0.045, 0.065, S.oak); m.box(0, 0.47, 0.17, 0.78, 0.045, 0.32, { c: C.pale, lay: LAY.PLANKS, skip: '-' }); for (const s of [-1, 1]) m.beam(s * 0.3, 0.26, 0.05, s * 0.3, 0.47, 0.28, 0.04, S.oakL); });
      at(1, () => { for (let i = 0; i < 5; i++) loaf(m, -0.28 + i * 0.14, 0.515, 0.15 + 0.07 * (i % 2), 0.072, { c: pick(kruste, i) }); });
      at(0.96, () => markise(m, 0, 1.12, 0.05, 0.86, 0.36, 0.13, 5));
    });
    at(0.975, () => ausleger(m, w / 2 + 0.03, 1.06, d / 2 - 0.1, 0.56, H, m => { const q = [[-0.1, -0.11], [-0.035, -0.035], [0.035, 0.03], [0, 0.08], [-0.07, 0.15], [-0.16, 0.13], [-0.19, 0.03], [-0.15, -0.08], [-0.06, -0.15], [0.06, -0.15], [0.15, -0.08], [0.19, 0.03], [0.16, 0.13], [0.07, 0.15], [0, 0.08], [-0.035, 0.03], [0.035, -0.035], [0.1, -0.11]]; for (let i = 0; i + 1 < q.length; i++) { const z = j => (j < 4 ? 0.016 : j > 13 ? -0.016 : 0), k = i > 5 && i < 11 ? 0.062 : 0.045; m.beam(q[i][0], q[i][1] - 0.17, z(i), q[i + 1][0], q[i + 1][1] - 0.17, z(i + 1), k, { c: lin('#ffc04a'), lay: LAY.PLAIN }); } }));
  });
  // Build the cold oven from the plinth up, then raise its shelter.
  m.at(1.06, 0, -0.98, 0, m => {
    at(0.37, () => m.box(0, 0, 0, 1.36, 0.46, 1.3, { c: P.stoneWarm, lay: LAY.RUBBLE, taper: 0.03, topO: { c: P.stoneCap, lay: LAY.PLAIN } }));
    at(0.51, () => m.blob(0, 0.44, -0.03, 0.6, { half: true, sq: 0.94, nu: 13, nv: 5, noise: 0.025, c: lin('#e0a678'), lay: LAY.PLASTER }));
    at(0.46, () => m.cyl(0, 0.46, -0.03, 0.635, 0.6, 0.1, 13, { c: C.brick, lay: LAY.BRICK, skip: 't' }));
    const zf = 0.6, r = 0.2, by = 0.62;
    at(0.545, () => m.box(0, 0.46, 0.44, 0.6, 0.42, 0.3, { c: C.brick, lay: LAY.BRICK, taper: 0.02 }));
    at(0.575, () => m.box(0, 0.88, 0.44, 0.5, 0.05, 0.3, { c: tint(C.brick, 0.8), lay: LAY.BRICK }));
    const bogen = (rr, z, o) => { const q = [[-rr, 0.47], [rr, 0.47]]; for (let i = 0; i <= 6; i++) q.push([cos(PI * i / 6) * rr, by + sin(PI * i / 6) * rr]); face(m, q.map(([a, b]) => V(a, b, z)), o); };
    at(0.55, () => bogen(r, zf + 0.002, { c: lin('#1a1210'), noAO: true }));
    at(1, () => { face(m, [[-0.16, 0.475, zf + 0.02], [0.16, 0.475, zf + 0.02], [0.15, 0.57, zf + 0.02], [0.05, 0.63, zf + 0.02], [-0.07, 0.6, zf + 0.02], [-0.15, 0.55, zf + 0.02]], S.ember); face(m, [[-0.18, 0.474, zf + 0.011], [0.18, 0.474, zf + 0.011], [0.17, 0.68, zf + 0.011], [0.09, 0.76, zf + 0.011], [-0.09, 0.76, zf + 0.011], [-0.17, 0.68, zf + 0.011]], { c: lin('#7a2a12'), lay: LAY.EMBER, noAO: true }); });
    at(0.65, () => { for (let i = 0; i < 6; i++) { const a = PI * i / 6, b = PI * (i + 1) / 6, R = r + 0.045; m.beam(cos(a) * R, by + sin(a) * R, zf + 0.01, cos(b) * R, by + sin(b) * R, zf + 0.01, 0.075, { c: tint(lin('#cf7a4c'), i % 2 ? 0.86 : 1.06), lay: LAY.PLAIN }); } });
    at(0.61, () => { for (const s of [-1, 1]) m.beam(s * (r + 0.045), 0.46, zf + 0.01, s * (r + 0.045), by, zf + 0.01, 0.075, { c: lin('#cf7a4c'), lay: LAY.PLAIN }); });
    at(0.435, () => m.box(0, 0.42, 0.72, 0.62, 0.05, 0.22, S.cap));
    at(0.405, () => m.box(0, 0, 0.69, 0.5, 0.42, 0.1, { c: P.stoneCap, lay: LAY.RUBBLE, skip: 'bt' }));
    at(1, () => { loaf(m, -0.17, 0.47, 0.74, 0.075, { c: kruste[1] }); loaf(m, 0.19, 0.47, 0.75, 0.07, { c: kruste[0] }); });
    m.anchor('fire', 0, 0.5, 0.6, { s: 0.42, kind: 'torch' });
    at(0.71, () => m.chimney(0, 0.86, -0.42, 1.06, { t: 0.28, c: C.brick, lay: LAY.BRICK }));
    for (const [x, z, hh] of [[-0.68, -0.85, 1.77], [0.76, -0.85, 1.77], [-0.68, 0.04, 1.46], [0.76, 0.04, 1.46]]) at(z < 0 ? 0.865 : 0.87, () => m.box(x, 0, z, 0.1, hh, 0.1, { ...S.oakL, skip: 'bt' }));
    at(0.875, () => m.beam(-0.76, 1.4, 0.04, 0.84, 1.4, 0.04, 0.1, S.oakL));
    at(0.885, () => { for (const s of [-1, 1]) m.beam(s * 0.72 + 0.04, 1.12, 0.04, s * 0.48 + 0.04, 1.38, 0.04, 0.055, S.oakL); });
    at(0.905, () => pult(m, 0.04, 1.44, -0.42, 1.52, 0.96, 0.3, { c: tint(dach, 0.95), lay: LAY.TILE, ov: 0.1 }));
  });
  at(0.95, () => beuge(m, 1.64, 0, 0.0, 0.58, 0.4, 0.28, { r: 0.058 }));
  // Beim Niederdrücken liegen die Finger je nach Körpergröße bei 0,34–0,39.
  // Das Brett liegt darunter, der Teig reicht bis 0,42. Teig, Bretter und Laibe zeichnet js/render/werkstueck-handwerk.js nach dem, was der Bäcker gerade tut
  const brett = 0.326, laib = [BACKHAUS.haufen[0], BACKHAUS.haufen[1], 0.118];
  at(0.965, () => tisch(m, -0.93, 0.9, 0.92, 0.48, brett, H, { c: C.pale }));
  at(1, () => {
    const y = brett + 0.004;
    m.quad(V(-1.12, y, 1.2), V(-0.74, y, 1.16), V(-0.72, y, 0.7), V(-1.1, y, 0.66), { c: mehl, noAO: true, lay: LAY.PLAIN });
    m.push(); m.move(-1.12, brett + 0.03, 0.62); m.rotZ(-H); m.cyl(0, -0.02, 0, 0.026, 0.026, 0.24, 7, { c: P.woodPale, bottom: true }); m.pop();
    m.anchor('teig', laib[0], brett + laib[2] * 0.7, laib[1]);
  });
  at(0.98, () => { sackUp(m, -1.66, 0, 0.36, 0.16, 0.42, { c: mehl }); sackUp(m, -1.64, 0, 0.72, 0.15, 0.4, { c: tint(mehl, 0.94) }); sackFlat(m, -1.66, 0, 1.08, 0.42, 0.26, 0.17, { c: mehl }); cask(m, -1.72, 0, 1.56, 0.17, 0.42, { topO: { c: C.water, lay: LAY.PLAIN } }); });
  // Schragen am Ofen und Brotregal: Auf beiden liegen die Bretter mit der Oberkante bei 0,41 (BACKHAUS in js/data/gewerke-handwerk.js)
  at(1, () => { const [x, z] = BACKHAUS.schragen; m.box(x, 0.375, z, 0.26, 0.035, 0.42, { c: C.pale, lay: LAY.PLANKS, skip: '-' }); for (const s of [-1, 1]) { for (const q of [-1, 1]) m.beam(x + q * 0.12, 0, z + s * 0.17, x + q * 0.05, 0.38, z + s * 0.14, 0.04, S.oakL); m.beam(x - 0.10, 0.17, z + s * 0.16, x + 0.10, 0.17, z + s * 0.16, 0.03, S.oakL); } });
  at(1, () => m.at((BACKHAUS.regal.a + BACKHAUS.regal.b) / 2, 0, BACKHAUS.regal.z, 0, m => {
    for (const s of [-1, 1]) { m.beam(s * 0.40, 0, 0.11, s * 0.40, 0.42, 0.11, 0.05, S.oakL); m.beam(s * 0.40, 0, -0.17, s * 0.40, 0.82, -0.17, 0.05, S.oakL); m.beam(s * 0.40, 0.355, -0.17, s * 0.40, 0.355, 0.11, 0.04, S.oakL); m.beam(s * 0.40, 0.64, -0.17, s * 0.40, 0.64, -0.02, 0.04, S.oakL); }
    for (const [y, z, t] of [[0.13, 0, 0.26], [0.375, 0, 0.28], [0.655, -0.10, 0.17]]) m.box(0, y, z, 0.84, 0.035, t, { c: C.pale, lay: LAY.PLANKS, skip: '-' });
    for (let i = 0; i < 5; i++) loaf(m, -0.31 + i * 0.155, 0.69, -0.10, 0.068, { c: pick(kruste, i) }); for (let i = 0; i < 4; i++) loaf(m, -0.27 + i * 0.18, 0.165, 0.01 * (i % 2), 0.074, { c: pick(kruste, i + 1) });
  }));
  at(0.99, () => zaun(m, [[-1.9, 1.9], [-0.7, 1.9]], { h: 0.38 }));
  at(1, () => m.at(-1.9, 0.3, 1.9, 0, m => wimpel(m, 0, 0, 0, 0.44, 0.24, { pole: 1.2 })));
  // Append construction-only parts last to preserve the detail seed.
  if (site) m.at(cx, 0, cz, 0, m => {
    const x = w / 2 - 0.08, y = 0.18 + h, z = d / 2 - 0.08;
    at(0.13, () => m.box(0, 0, 0, w, 0.035, d, { c: C.soil, lay: LAY.SOIL }));
    for (const s of [-1, 1]) {
      at(s < 0 ? 0.781 : 0.785, () => {
        for (const side of [-1, 1]) m.beam(side * x, 0.18, s * z, side * x, y, s * z, 0.1, S.oak);
      });
      at(0.795, () => m.beam(-x, y - 0.05, s * z, x, y - 0.05, s * z, 0.1, S.oak));
      at(0.8, () => m.beam(s * x, y - 0.05, -z, s * x, y - 0.05, z, 0.1, S.oak));
      at(s < 0 ? 0.825 : 0.835, () => {
        for (const side of [-1, 1]) m.beam(side * x, y, s * z, 0, y + rh - 0.07, s * z, 0.09, S.oak);
      });
    }
    at(0.845, () => m.beam(0, y + rh - 0.08, -d / 2, 0, y + rh - 0.08, d / 2, 0.1, S.oak));
    at(0.855, () => {
      for (const s of [-1, 1]) m.beam(s * x, y, 0, 0, y + rh - 0.07, 0, 0.09, S.oak);
    });
  });
}

// Brauhaus: Steinhaus mit blauem Schieferdach und Daempfeluefter, offener Sud im Kupferkessel, Faesserstapel, Bierbusch auf hoher Stange
function brewery(m, v) {
  const stein = [P.stoneWarm, lin('#c9b79c'), lin('#d3b48e')][v % 3], cx = -0.78, cz = -1.04, w = 2.12, d = 1.58, h = 1.2, rh = 1.16, kup = { c: C.copper, lay: LAY.METAL }, wort = lin('#e0a238');
  fleck(m, 0.2, 0.95, 1.6, 0.76, C.path); fleck(m, 1.18, 0.8, 0.46, 0.24, lin('#6e5f52'), { y: 0.02 });
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w, h, d, { c: stein, lay: LAY.RUBBLE, skip: 'bt' }); for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) eckquader(m, a * w / 2, b * d / 2, h, a, b, P.stoneCap); m.box(0, 0, 0, w + 0.08, 0.14, d + 0.08, { ...S.cap, skip: 'b' });
    m.gable(0, h, 0, w, d, rh, { c: P.slate, lay: LAY.SLATE, gable: false, ov: 0.2, og: 0.2, sag: 0.03 }); for (const s of [-1, 1]) m.at(s * w / 2, h, 0, s * H, m => giebel(m, d / 2, rh, { wall: { c: P.plaster, lay: LAY.PLASTER }, k: 0.5, win: true }));
    m.door(0.42, 0.06, d / 2, 0.54, 0.88, { arch: true, c: C.redOak, sc: P.stoneCap }); m.box(0.42, 0, d / 2 + 0.16, 0.76, 0.07, 0.3, S.cap); m.window(-0.55, 0.46, d / 2 + 0.004, 0.36, 0.38, { shut: true, sc: P.white, team: 0.9 }); m.at(-w / 2, 0, 0, -H, m => m.window(0, 0.48, 0.004, 0.3, 0.36)); m.at(0, 0, -d / 2, PI, m => { m.window(-0.5, 0.48, 0.004, 0.3, 0.36); m.window(0.5, 0.48, 0.004, 0.3, 0.36); });
    // Dachreiter mit Lamellen: hier zieht der Dampf ab
    m.at(-0.35, h + rh - 0.12, 0, 0, m => { m.box(0, 0, 0, 0.62, 0.42, 0.36, { c: lin('#4a3a30'), skip: 'bt' }); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { m.push(); m.move(0, 0.14 + i * 0.105, s * 0.19); m.rotX(s * 0.6); m.box(0, 0, 0, 0.56, 0.016, 0.1, { c: P.woodPale, lay: LAY.PLANKS, skip: '-' }); m.pop(); } for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * 0.3, 0, b * 0.18, 0.06, 0.42, 0.06, { ...S.oakL, skip: 'bt' }); m.gable(0, 0.42, 0, 0.62, 0.38, 0.26, { c: P.slate, lay: LAY.SLATE, ov: 0.09, og: 0.09, th: 0.06, gable: { c: P.woodPale, lay: LAY.PLANKS } }); m.anchor('steam', 0, 0.5, 0.1, { s: 0.7 }); });
    m.chimney(0.78, h + 0.42, -0.36, 1.24, { t: 0.32, c: C.brick, lay: LAY.BRICK });
    // Hopfengirlande unter der Traufe
    for (let i = 0; i < 9; i++) { const t = i / 8, x = -w / 2 + 0.1 + t * (w - 0.2), y = h - 0.2 - 0.07 * sin(PI * ((t * 2) % 1)); if (Math.abs(x - 0.42) > 0.34) busch(m, x, y, d / 2 + 0.06, 0.066, i % 2 ? lin('#a9c65a') : C.green, { nu: 5, nv: 3 }); }
  });
  // Schleppdach mit liegenden Faessern
  m.at(1.12, 0, -1.4, 0, m => { for (const [x, z, hh] of [[-0.7, -0.4, 1.52], [0.74, -0.4, 1.52], [-0.7, 0.42, 1.22], [0.74, 0.42, 1.22]]) m.box(x, 0, z, 0.1, hh, 0.1, { ...S.oakL, skip: 'bt' }); m.beam(-0.8, 1.15, 0.42, 0.82, 1.15, 0.42, 0.1, S.oakL); m.box(0.02, 0, -0.46, 1.42, 1.3, 0.04, { c: C.plankD, lay: LAY.PLANKS, skip: 'b' }); pult(m, 0.02, 1.2, 0, 1.5, 0.92, 0.3, { c: P.slateDark, lay: LAY.SLATE, ov: 0.1 }); for (const z of [-0.2, 0.2]) m.beam(-0.62, 0.05, z, 0.66, 0.05, z, 0.08, S.oak); for (const [x, y, r, l, c] of [[-0.4, 0.09, 0.22, 0.6, 1], [0.05, 0.09, 0.22, 0.6, 1.12], [0.5, 0.09, 0.22, 0.6, 0.95], [-0.17, 0.47, 0.21, 0.56, 1.1], [0.28, 0.47, 0.21, 0.56, 1]]) keg(m, x, y, 0.02, r, l, { c: tint(lin('#a87642'), c) }); });
  // Kupferkessel auf der Feuerung, Braumeister auf dem Tritt
  m.at(1.2, 0, 0.1, 0, m => {
    m.box(0, 0, 0, 1.08, 0.32, 1.04, { c: C.brick, lay: LAY.BRICK, taper: 0.02, topO: { c: P.stoneCap, lay: LAY.PLAIN } }); m.cyl(0, 0.3, 0, 0.4, 0.49, 0.14, 15, { ...kup, c: tint(C.copper, 0.8), skip: 't' }); m.cyl(0, 0.44, 0, 0.49, 0.5, 0.15, 15, { ...kup, skip: 't' }); m.cyl(0, 0.585, 0, 0.53, 0.53, 0.045, 15, { ...kup, c: tint(C.copper, 1.25), topO: { c: tint(C.copper, 1.15) }, bottom: true });
    disc(m, 0.634, 0.46, 15, { c: wort, lay: LAY.PLAIN, noAO: true }); for (const [x, z, r] of [[0.16, 0.1, 0.13], [-0.12, -0.2, 0.11], [0.02, 0.24, 0.09], [0.25, -0.14, 0.08]]) m.blob(x, 0.63, z, r, { c: lin('#fbf0d6'), half: true, sq: 0.35, nu: 8, nv: 2, noise: 0.15, lay: LAY.PLAIN }); for (const s of [-1, 1]) m.beam(-0.12, 0.6, s * 0.55, 0.12, 0.6, s * 0.55, 0.035, { ...kup, c: tint(C.copper, 0.7) });
    m.at(0, 0, 0.52, 0, m => { const q = [[-0.17, 0.02], [0.17, 0.02], [0.17, 0.14], [0.12, 0.23], [0, 0.27], [-0.12, 0.23], [-0.17, 0.14]]; face(m, q.map(([a, b]) => V(a, b, 0.003)), { c: lin('#5a1f10'), lay: LAY.EMBER, noAO: true }); face(m, [[-0.13, 0.025, 0.007], [0.13, 0.025, 0.007], [0.11, 0.1, 0.007], [0.03, 0.15, 0.007], [-0.06, 0.12, 0.007], [-0.12, 0.09, 0.007]], S.ember); for (let i = 1; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if (i < q.length - 1) m.beam(a[0] * 1.12, a[1] * 1.08, 0.012, b[0] * 1.12, b[1] * 1.08, 0.012, 0.06, { c: P.stoneCap, lay: LAY.PLAIN }); } m.anchor('fire', 0, 0.04, 0.03, { s: 0.34, kind: 'kesselfeuer', h: 0.2 }); });
    m.anchor('steam', 0, 0.7, 0, { s: 1.1 }); m.box(-0.74, 0, 0, 0.34, 0.12, 0.7, { c: C.plank, lay: LAY.PLANKS });
  });
  // Kuehlbottich, Schapfe, Malz- und Hopfensaecke
  m.at(1.42, 0, 1.42, 0, m => { m.cyl(0, 0, 0, 0.4, 0.36, 0.44, 13, { c: C.plank, lay: LAY.PLANKS, topO: { c: P.oakLight, lay: LAY.PLANKS } }); for (const y of [0.07, 0.31]) m.cyl(0, y, 0, 0.402 - y * 0.09, 0.4 - y * 0.09, 0.045, 13, { ...kup, skip: 't' }); disc(m, 0.445, 0.325, 13, { c: lin('#d9982f'), noAO: true }); m.blob(0.08, 0.44, 0.06, 0.18, { c: lin('#f4e6c6'), half: true, sq: 0.25, nu: 9, nv: 2, noise: 0.15, lay: LAY.PLAIN }); stem(m, -0.12, 0.42, -0.1, -0.44, 0.78, -0.34, 0.015, 0.015, 4, { c: C.pale }); });
  sackUp(m, -0.72, 0, 0.18, 0.16, 0.4, { c: lin('#d9bf86') }); m.at(-1.12, 0, 0.12, 0, m => { m.cyl(0, 0, 0, 0.16, 0.18, 0.3, 9, { c: lin('#cdb98c'), lay: LAY.CLOTH, topO: { c: lin('#7f9c3e') } }); m.cyl(0, 0.27, 0, 0.19, 0.2, 0.05, 9, { c: lin('#e2d2aa'), lay: LAY.CLOTH, topO: { c: lin('#7f9c3e') }, bottom: true }); for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 0.1 : 0; m.blob(cos(a) * r, 0.31, sin(a) * r, 0.06, { c: pick([lin('#a9c65a'), lin('#8fb046')], i), nu: 5, nv: 4, lay: LAY.LEAF, noise: 0.1, sq: 1.15 }); } });
  // Rinne vom Kessel in den Bottich, Zapfhahn am Bottich, davor der Bock fürs Fass, daneben Lagerhölzer für die leeren (BRAUHAUS in js/data/gewerke-handwerk.js). Die Fässer zeichnet js/render/werkstueck-handwerk.js
  { const [hx, hz] = BRAUHAUS.hahn, [bx, bz] = BRAUHAUS.bock, [rx, rz] = BRAUHAUS.reihe; m.beam(hx, 0.56, 0.56, hx + 0.04, 0.505, 1.12, 0.07, { c: C.plank, lay: LAY.TIMBER }); m.beam(hx, 0.60, 0.57, hx + 0.04, 0.545, 1.12, 0.035, { c: wort, lay: LAY.PLAIN, noAO: true }); m.beam(hx, 0.58, hz - 0.12, hx, 0.70, hz - 0.12, 0.03, { ...kup }); m.beam(hx - 0.05, 0.70, hz - 0.12, hx + 0.05, 0.70, hz - 0.12, 0.028, S.oakL);
    m.box(bx, 0.36, bz, 0.22, 0.05, 0.30, { c: C.pale, lay: LAY.PLANKS, skip: '-' }); for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(bx + q * 0.10, 0, bz + s * 0.13, bx + q * 0.05, 0.37, bz + s * 0.10, 0.035, S.oakL); for (const s of [-1, 1]) m.box(bx + s * 0.085, 0.41, bz, 0.035, 0.035, 0.28, S.oakL); m.beam(1.06, 0.36, 1.36, 0.80, 0.34, 1.33, 0.035, S.gold);
    for (const s of [-1, 1]) m.beam(rx - 0.12, 0.012, rz + s * 0.07, rx + (BRAUHAUS.zahl - 0.3) * BRAUHAUS.je, 0.012, rz + s * 0.07, 0.024, S.oakL); }
  // Fassstapel, Probierfass mit Humpen
  m.at(-1.2, 0, 1.18, 0.12, m => { for (const z of [-0.18, 0.18]) m.beam(-0.55, 0.04, z, 0.5, 0.04, z, 0.075, S.oak); keg(m, -0.25, 0.07, 0, 0.21, 0.56, { c: lin('#a87642') }); keg(m, 0.2, 0.07, 0, 0.21, 0.56, { c: lin('#8f5f36') }); keg(m, -0.025, 0.44, 0, 0.2, 0.54, { c: lin('#b98450') }); m.box(-0.52, 0.02, 0, 0.1, 0.1, 0.3, S.oakL); m.box(0.47, 0.02, 0, 0.1, 0.1, 0.3, S.oakL); });
  cask(m, -0.58, 0, 1.72, 0.18, 0.46); humpen(m, -0.64, 0.46, 1.68); humpen(m, -0.52, 0.46, 1.76, 1.1);
  // Bierbusch: wo er haengt, wird ausgeschenkt
  m.at(1.86, 0, 0.98, 0, m => { m.box(0, 0, 0, 0.2, 0.16, 0.2, S.cap); stem(m, 0, 0.1, 0, 0, 2.5, 0, 0.045, 0.032, 6, S.oakL); for (let i = 0; i < 3; i++) m.cone(0, 1.78 + i * 0.16, 0, 0.3 - i * 0.07, 0.34, 8, { c: pick([C.greenD, C.green, C.needleL], i), lay: LAY.LEAF, bottom: true }); for (const a of [0.4, 2.5, 4.6]) zweis(m, [[cos(a) * 0.12, 1.8, sin(a) * 0.12], [cos(a) * 0.2, 1.36, sin(a) * 0.2], [cos(a + 0.3) * 0.2, 1.4, sin(a + 0.3) * 0.2], [cos(a + 0.4) * 0.12, 1.8, sin(a + 0.4) * 0.12]], { ...S.team, c: a > 2 && a < 3 ? lin('#f0d58a') : P.white, team: a > 2 && a < 3 ? 0 : 1 }); wimpel(m, 0, 2.5, 0, 0.4, 0.22, { pole: 0 }); });
}

// Schragen, Eimer und Holzkrüge bleiben auch nach dem letzten Fass stehen.
// Die Schaumkronen sitzen auf den Ankern der einzelnen Krüge, auch am schiefen Haus.
function zapffass(m) {
  m.at(0, 0, 0, H, m => keg(m, 0, 0, 0, 0.21, 0.56, { c: lin('#a87642') }));
  m.beam(-0.27, 0.09, 0, -0.37, 0.09, 0, 0.035, S.gold);
  m.beam(-0.36, 0.095, 0, -0.36, 0.045, 0, 0.03, S.gold);
  m.beam(-0.33, 0.09, 0, -0.33, 0.16, 0, 0.022, S.gold);
  m.beam(-0.33, 0.16, -0.036, -0.33, 0.16, 0.036, 0.021, S.oakL);
  m.at(-0.36, -0.137, 0, 0, m => disc(m, 0, 0.075, 8, { c: lin('#d29138'), noAO: true }));
}
function schaum(m) {
  m.blob(0, -0.004, 0, 0.044, { c: lin('#fff1cd'), lay: LAY.PLAIN, half: true, nu: 7, nv: 2, noise: 0.13, sq: 0.72 });
}
function schankkrug(m, x, y, z, platz) {
  m.cyl(x, y, z, 0.043, 0.039, 0.092, 8, { c: lin('#b98a52'), lay: LAY.PLANKS, topO: { c: C.pale } });
  m.at(x, y, z, 0, m => disc(m, 0.094, 0.032, 8, { c: C.tar }));
  const seite = platz % 4 < 2 ? -1 : 1, henkel = { ...S.oak, u0: m.rnd(), open: true };
  for (const h of [0.018, 0.073]) m.beam(x + seite * 0.034, y + h, z, x + seite * 0.065, y + h, z, 0.012, henkel);
  m.beam(x + seite * 0.065, y + 0.012, z, x + seite * 0.065, y + 0.079, z, 0.012, henkel);
  m.anchor('schaum', x, y + 0.092, z, { platz });
}

// Wirtshaus: ockergelbes Fachwerk mit rotem Holz, Erker, Schild ueber der Tuer, Biertische unter der Linde
function inn(m, v) {
  markEntrance(m, 0, 0, 'inn');
  const wand = [lin('#e2b358'), lin('#dd9a72'), lin('#c9cfa2')][v % 3], holz = [C.redOak, lin('#5d3a28'), P.oak][v % 3], dach = [P.tile, P.tileDark, P.tileOld][v % 3], cx = -0.68, cz = -1.02, w = 3.34, d = 1.56, h1 = 1.0, h2 = 0.84, w2 = w + 0.12, d2 = d + 0.14, y2 = h1 + h2, rh = 1.22, T = { c: holz };
  fleck(m, -0.35, 1.0, 1.85, 0.78, C.path); fleck(m, 1.86, 0.62, 0.56, 0.56, C.grassD, { y: 0.019, lay: LAY.LEAF });
  m.at(cx, 0, cz, 0, m => {
    // Erdgeschoss verputzt auf Bruchstein
    frontWall(m, 0, 0, 0, w + 0.06, 0.2, d + 0.06, S.rub); frontWall(m, 0, 0.2, 0, w, h1 - 0.2, d, { c: P.plaster, lay: LAY.PLASTER, skip: 'bt' }); for (const a of [-1, 1]) for (const b of [-1, 1]) eckquader(m, a * w / 2, b * d / 2, h1 - 0.04, a, b, P.stoneCap);
    m.tuerort(0.12, 0.05, d / 2, 0.56); entrance(m, 0.12, 0.05, d / 2, { bg: 1, st: 1, noStep: 1 }); m.box(0.12, 0, d / 2 + 0.2, 0.8, 0.07, 0.34, S.cap); for (const x of [-1.28, -0.62, 0.86, 1.34]) m.window(x, 0.42, d / 2 + 0.004, 0.27, 0.34, { shut: x < 0, sc: P.white, team: 0.9, sill: x > 0 }); m.at(-w / 2, 0, 0, -H, m => m.window(0, 0.42, 0.004, 0.3, 0.34)); m.at(0, 0, -d / 2, PI, m => { for (const x of [-1.1, 0, 1.1]) m.window(x, 0.42, 0.004, 0.27, 0.34); });
    for (let i = 0; i < 8; i++) { const x = -w / 2 + 0.16 + i * (w - 0.32) / 7; m.box(x, h1 - 0.09, d / 2 + 0.05, 0.09, 0.09, 0.16, { c: tint(holz, 1.15), lay: LAY.TIMBER, skip: '-' }); }
    fach(m, 0, h1, 0, w2, h2, d2, { s: '/.WxW\\', n: '/wxxw\\', e: '\\w/', w: '\\w/' }, { c: wand, tc: holz });
    walm(m, 0, y2, 0, w2, d2, rh, { c: dach, ov: 0.2, og: 0.18, f: 0.36, wall: { c: wand, lay: LAY.PLASTER } }); for (const s of [-1, 1]) m.at(s * w2 / 2, y2, 0, s * H, m => walmgiebel(m, d2 / 2, rh, rh * 0.64 + 0.18 / 0.62, { tc: holz, win: { cross: true } }));
    // Erker auf Knaggen
    m.at(-1.02, h1 - 0.05, d2 / 2, 0, m => { const ew = 0.78, et = 0.32, eh = 0.86; m.box(0, 0, et / 2, ew, eh, et, { c: wand, lay: LAY.PLASTER, skip: 't' , topO: {} }); m.box(0, -0.07, et / 2, ew + 0.06, 0.07, et + 0.05, { c: holz, lay: LAY.TIMBER, skip: '-' }); for (const s of [-1, 1]) { m.beam(s * 0.28, -0.4, -0.04, s * 0.28, -0.05, et - 0.04, 0.07, T); m.beam(s * (ew / 2 - 0.03), 0, et + 0.012, s * (ew / 2 - 0.03), eh, et + 0.012, 0.075, T); m.at(s * ew / 2, 0, et / 2, s * H, m => m.window(0, 0.3, 0.004, 0.13, 0.36, { cross: false })); } for (const y of [0.04, 0.24, eh - 0.04]) m.beam(-ew / 2 - 0.02, y, et + 0.014, ew / 2 + 0.02, y, et + 0.014, 0.075, T); m.beam(0, 0.24, et + 0.01, 0, eh, et + 0.01, 0.06, T); for (const s of [-1, 1]) m.window(s * 0.185, 0.31, et + 0.004, 0.2, 0.36, { cross: true }); m.box(0, 0.06, et + 0.03, 0.5, 0.15, 0.02, { ...S.team, skip: 'n' });
      const Y = eh, q = 0.09; face(m, [[-ew / 2 - q, Y, et + q], [ew / 2 + q, Y, et + q], [ew / 2 - 0.12, Y + 0.34, 0.02], [-ew / 2 + 0.12, Y + 0.34, 0.02]], { c: dach, lay: LAY.TILE }); for (const s of [-1, 1]) { const l = [[s * (ew / 2 + q), Y, et + q], [s * (ew / 2 + q), Y, -0.02], [s * (ew / 2 - 0.12), Y + 0.34, 0.02]]; face(m, s > 0 ? l : l.reverse(), { c: dach, lay: LAY.TILE }); } m.box(0, Y - 0.05, et / 2 + 0.03, ew + 2 * q, 0.05, et + 0.12, { c: holz, lay: LAY.TIMBER, skip: '-' }); });
    for (const x of [-0.28, 0.98]) gaube(m, x, y2 + 0.3, d2 / 2 - 0.26, 0.42, 0.34, 0.6, wand, dach); m.chimney(1.02, y2 + 0.56, -0.32, 1.02, { t: 0.3 }); m.chimney(-1.1, y2 + 0.6, -0.26, 0.88, { t: 0.26, smoke: { s: 0.6 } });
    // Schild: goldener Humpen auf der Scheibe des Hausherrn, Laterne neben der Tuer
    ausleger(m, 0.5, h1 + 0.62, d2 / 2 + 0.02, 0.6, 0, m => m.at(0, -0.2, 0, -H, m => { for (const s of [1, -1]) { m.push(); m.rotX(s * H); disc(m, 0.022, 0.2, 12, S.team); m.pop(); } for (let i = 0; i < 12; i++) { const a = 2 * PI * i / 12, b = 2 * PI * (i + 1) / 12; m.beam(cos(a) * 0.205, sin(a) * 0.205, 0, cos(b) * 0.205, sin(b) * 0.205, 0, 0.055, { ...S.gold, open: true }); } for (const s of [1, -1]) { m.box(-0.015, -0.105, s * 0.032, 0.13, 0.15, 0.03, { ...S.gold, skip: '-', taper: 0.008 }); for (const [x, y, r] of [[-0.06, 0.055, 0.032], [-0.01, 0.07, 0.036], [0.035, 0.055, 0.03]]) ball(m, x, y, s * 0.036, r, P.white); m.beam(0.05, -0.07, s * 0.036, 0.1, -0.05, s * 0.036, 0.024, S.gold); m.beam(0.1, -0.055, s * 0.036, 0.1, 0.01, s * 0.036, 0.024, S.gold); m.beam(0.1, 0.0, s * 0.036, 0.05, 0.025, s * 0.036, 0.024, S.gold); } }));
    m.beam(-0.3, 0.92, d / 2 + 0.02, -0.3, 0.92, d / 2 + 0.16, 0.024, S.iron); laterne(m, -0.3, 0.72, d / 2 + 0.14, 1.05);
  });
  // Fass auf dem Schragen, Zapfhahn nach Westen
  m.at(0.72, 0, 0.12, 0, m => {
    for (const x of [-0.17, 0.17]) {
      m.beam(x, 0, -0.2, x, 0.3, -0.12, 0.05, S.oakL); m.beam(x, 0, 0.2, x, 0.3, 0.12, 0.05, S.oakL); m.beam(x, 0.27, -0.2, x, 0.27, 0.2, 0.06, S.oakL);
    }
    for (const z of [-0.16, 0.16]) m.beam(-0.2, 0.15, z, 0.2, 0.15, z, 0.055, S.oak);
    m.anchor('zapffass', 0, 0.29, 0);
    m.seed += 6; // Das Zapffass mit seinen sechs Zylindern wird separat gezeichnet. Die Linde behält ihre Form.
    eimer(m, -0.36, 0, 0, 0.085, { fill: C.tar });
  });
  // Anrichte für die Kanne, Lagerhölzer für die vollen Fässer (WIRT in js/data/gewerke-handwerk.js), beides füllt js/render/werkstueck-handwerk.js
  { const [ax, az] = WIRT.anrichte; m.box(ax, 0.375, az, 0.30, 0.035, 0.20, { c: C.pale, lay: LAY.PLANKS, skip: '-' }); for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(ax + s * 0.12, 0, az + q * 0.07, ax + s * 0.12, 0.38, az + q * 0.07, 0.035, S.oakL); for (const q of [-0.07, 0.07]) m.beam(-1.95, 0.012, 0.005 + q, -0.84, 0.012, 0.005 + q, 0.024, S.oakL); }
  cask(m, 1.14, 0, 0.06, 0.17, 0.42, { c: lin('#8f5f36') }); schankkrug(m, 1.14, 0.42, 0.1);
  // Zwei Bänke pro Tisch, je zwei Plätze wie in PLATZ.inn (data/musse.js).
  const bt = (x, z, l, ry, start) => m.at(x, 0, z, ry, m => {
    tisch(m, 0, 0, l, 0.34, 0.46, 0, { c: C.pale });
    for (const s of [-1, 1]) bank(m, 0, s * 0.33, l - 0.06, 0);
    for (let i = 0; i < 4; i++) schankkrug(m, (i % 2 ? 0.26 : -0.24) * l, 0.46, i < 2 ? 0.095 : -0.08, start + i);
    m.cyl(0.05, 0.46, 0, 0.1, 0.11, 0.018, 9, { c: lin('#d9c08a'), lay: LAY.PLANKS }); loaf(m, 0.05, 0.476, 0, 0.06);
  });
  bt(-1.55, 1.28, 1.16, 0.04, 0); bt(0.86, 1.42, 1.02, -0.05, 4);
  // Linde mit Rundbank
  laub(m, 1.9, 0.62, 1.2, [[0, 1.86, 0, 0.5], [0.26, 1.62, 0.22, 0.36], [-0.36, 1.66, 0.16, 0.36], [0.2, 1.7, -0.36, 0.36], [-0.2, 1.76, -0.3, 0.36], [0.02, 2.26, 0.02, 0.33]], [lin('#86ad45'), lin('#9cbf52'), lin('#739a3c')], { r: 0.1 });
  for (let i = 0; i < 6; i++) { const a = PI * i / 3 + 0.2, b = a + PI / 3, q = r => [1.9 + cos(a) * r, 0.62 + sin(a) * r, 1.9 + cos(b) * r, 0.62 + sin(b) * r], [ax, az, bx, bz] = q(0.42), [cx2, cz2, dx, dz] = q(0.24); face(m, [[cx2, 0.24, cz2], [dx, 0.24, dz], [bx, 0.24, bz], [ax, 0.24, az]], { c: C.plank, lay: LAY.PLANKS }); face(m, [[ax, 0.2, az], [ax, 0.24, az], [bx, 0.24, bz], [bx, 0.2, bz]], { c: C.plank, lay: LAY.PLANKS }); m.beam(1.9 + cos(a) * 0.36, 0, 0.62 + sin(a) * 0.36, 1.9 + cos(a) * 0.36, 0.21, 0.62 + sin(a) * 0.36, 0.05, S.oakL); }
  m.at(-2.36, 0, 1.86, 0, m => wimpel(m, 0, 0, 0, 0.5, 0.26, { pole: 1.7 })); zaun(m, [[-2.36, 1.84], [-2.36, 0.1]], { h: 0.4 }); for (const [z, i] of [[0.3, 0], [0.55, 3], [0.8, 1], [1.05, 3]]) { busch(m, -2.22, 0.07, z, 0.12, C.green); blume(m, -2.2, z, 0.24, C.fl[i]); }
}

// Windmuehle: weisser Turm auf Bruchstein mit umlaufender Galerie, drehbare Haube mit Sterz, Muehlsteine und Mehlkarren
const sailOffset = 1.67;
function mill(m, v, level, style, site) {
  const part = site?.at ?? ((progress, draw) => draw());
  const n = 14, h0 = 0.62, H1 = 3.24, r0 = 1.14, r1 = 0.8, R = y => r0 + (r1 - r0) * (y - h0) / (H1 - h0), neig = Math.atan((r0 - r1) / (H1 - h0)), haube = [tint(P.shingle, 0.85), P.shingle, P.slate][v % 3], wand = [P.plaster, P.plasterWarm, lin('#e6e0d2')][v % 3];
  part(0.035, () => { fleck(m, 0.1, 1.5, 1.6, 0.42, C.path); fleck(m, -1.42, 1.36, 0.5, 0.4, blend(C.path, lin('#f2ead8'), 0.42), { y: 0.02, n: 15, j: 0.18 }); });
  if (site) {
    // Capped courses keep the upper work surface closed. Reuse each cylinder's original seed.
    const courses = (times, y, h, bottom, top, material) => {
      const seed = m.seed, count = times.length, radius = i => bottom + (top - bottom) * i / count;
      times.forEach((time, i) => part(time, () => {
        m.seed = seed;
        m.cyl(0, y + i * h / count, 0, radius(i), radius(i + 1), h / count, n, { ...material, uvR: bottom });
      }));
    };
    courses([0.09, 0.17, 0.235], 0, h0, 1.3, 1.17, S.rub);
    part(0.28, () => m.cyl(0, h0 - 0.02, 0, 1.2, 1.18, 0.09, n, { ...S.cap }));
    courses([0.31, 0.355, 0.405, 0.465, 0.53, 0.57], h0, H1 - h0, r0, r1, { c: wand, lay: LAY.PLASTER });
  } else {
    m.cyl(0, 0, 0, 1.3, 1.17, h0, n, { ...S.rub, skip: 't' });
    m.cyl(0, h0 - 0.02, 0, 1.2, 1.18, 0.09, n, { ...S.cap });
    m.cyl(0, h0, 0, r0, r1, H1 - h0, n, { c: wand, lay: LAY.PLASTER, skip: 't' });
  }
  // Galerie auf Streben mit Gelaender
  const gy = 1.42, gr = 1.6, Q = (i, r, y) => { const a = 2 * PI * (i + 0.5) / n; return V(cos(a) * r, y, sin(a) * r); };
  for (let i = 0; i < n; i++) {
    part(0.39 + 0.005 * i, () => {
      const a = [Q(i, R(gy) - 0.02, gy), Q(i + 1, R(gy) - 0.02, gy), Q(i + 1, gr, gy), Q(i, gr, gy)]; face(m, a, { c: tint(C.plankG, 0.92 + 0.18 * m.rnd()), lay: LAY.PLANKS, noAO: true, rotUV: i % 2 > 0 }); face(m, a.map(p => V(p.x, gy - 0.06, p.z)).reverse(), { ...S.oakL, ao: 0.5 }); face(m, [Q(i + 1, gr, gy - 0.06), Q(i, gr, gy - 0.06), Q(i, gr, gy), Q(i + 1, gr, gy)], S.oakL);
    });
    part(0.46 + 0.005 * i, () => {
      const p = Q(i, gr - 0.05, gy), q = Q(i + 1, gr - 0.05, gy); m.beam(p.x, gy, p.z, p.x, gy + 0.36, p.z, 0.05, S.oakL); m.beam(p.x, gy + 0.35, p.z, q.x, gy + 0.35, q.z, 0.05, { ...S.oakL, open: true }); m.beam(p.x, gy + 0.18, p.z, q.x, gy + 0.18, q.z, 0.03, { ...S.oakL, open: true });
    });
    if (i % 2) part(0.335 + i * 0.003, () => { const b = Q(i, R(0.86), 0.86), e = Q(i, gr - 0.14, gy - 0.05); m.beam(b.x, b.y, b.z, e.x, e.y, e.z, 0.07, S.oakL); });
  }
  // Fenster und Baender, Tuer mit Stufen
  const auf = (a, y, fn) => m.at(sin(a) * R(y), y, cos(a) * R(y), a, m => { m.rotX(-neig); fn(m); });
  for (const [a, y] of [[0.75, 1.72], [-0.75, 1.72], [2.4, 1.72], [-2.4, 1.72], [1.35, 2.5], [-1.35, 2.5], [PI, 2.5], [0.0, 2.42]]) part(y < 2 ? 0.49 : 0.585, () => auf(a, y, m => m.window(0, 0, 0.0, a === 0 ? 0.22 : 0.26, a === 0 ? 0.3 : 0.38, a && Math.abs(a) < 1 ? { shut: true, sc: P.white, team: 0.9 } : {})));
  part(0.485, () => auf(PI - 0.01, 1.44, m => m.door(0, 0, 0.0, 0.4, 0.72)));
  part(0.48, () => m.cyl(0, 2.26, 0, R(2.26) + 0.03, R(2.34) + 0.03, 0.08, n, { ...S.oak }));
  m.at(0, 0, 1.2, 0, m => {
    part(0.42, () => m.door(0, 0.14, 0.05, 0.58, 0.98, { arch: true, c: C.redOak, sc: P.stoneCap }));
    part(0.3, () => m.stairs(0, 0, 0.26, 0.82, 0.15, 0.36, 2, { c: P.stoneCap, lay: LAY.PLAIN }));
    part(0.945, () => { m.beam(0.44, 1.02, -0.06, 0.44, 1.02, 0.12, 0.024, S.iron); laterne(m, 0.44, 0.83, 0.1); });
  });
  // Haube: Drehkranz, geschwungenes Schindeldach, Knauf, Windbrett und Sterz nach hinten
  part(0.605, () => m.cyl(0, H1, 0, 0.93, 0.98, 0.12, n, { ...S.oak, bottom: true }));
  for (const [time, y, a, b, h] of [[0.69, H1 + 0.12, 1.06, 0.92, 0.16], [0.735, H1 + 0.28, 0.92, 0.72, 0.4], [0.795, H1 + 0.68, 0.72, 0.36, 0.36], [0.82, H1 + 1.04, 0.36, 0.1, 0.36]]) {
    part(time, () => m.cyl(0, y, 0, a, b, h, n, { c: haube, lay: v % 3 === 2 ? LAY.SLATE : LAY.SHINGLE, skip: 't', bottom: y < H1 + 0.2 }));
  }
  part(0.84, () => { ball(m, 0, H1 + 1.43, 0, 0.085, P.gold, { lay: LAY.METAL, nu: 8, nv: 5 }); m.beam(0, H1 + 1.4, 0, 0, H1 + 1.86, 0, 0.03, S.iron); });
  part(1, () => wimpel(m, 0, H1 + 1.84, 0, 0.46, 0.22, { pole: 0 }));
  part(0.75, () => m.box(0, H1 + 0.16, 0.82, 0.52, 0.52, 0.62, { c: C.plank, lay: LAY.PLANKS, skip: '-' }));
  part(0.8, () => quer(m, 0, H1 + 0.68, 0.84, m => m.gable(0, 0, 0, 0.62, 0.52, 0.24, { c: haube, lay: LAY.SHINGLE, ov: 0.08, og: 0.07, th: 0.06, ridge: false, gable: { c: C.plank, lay: LAY.PLANKS } })));
  m.anchor('sails', 0, H1 + 0.44, sailOffset);
  part(0.81, () => { for (const s of [-1, 1]) m.beam(s * 0.46, H1 + 0.42, -0.72, s * 0.07, 1.7, -1.66, 0.075, S.oakL); m.beam(0, H1 + 0.5, -0.74, 0, 1.52, -1.74, 0.1, S.oakL); m.beam(-0.3, 1.66, -1.7, 0.3, 1.66, -1.7, 0.055, S.oakL); m.beam(-0.4, H1 + 0.4, -0.72, 0.4, H1 + 0.4, -0.72, 0.08, S.oakL); });
  // Sackwinde: Balken mit zwei Rollen, unter der einen hängt der Sack, am anderen Seil zieht der Knecht (MUEHLE in js/data/gewerke-handwerk.js). Sack und Seil am Haken zeichnet js/render/werkstueck-handwerk.js
  part(0.625, () => { const [hx, hz] = MUEHLE.haken, [sx, sz] = MUEHLE.seil, y = MUEHLE.oben, mx = (hx + sx) / 2, mz = (hz + sz) / 2; m.beam(0.42, y - 0.02, 0.52, mx * 1.05, y - 0.02, mz * 1.05, 0.09, S.oakL); m.beam(0.62, 2.34, 0.77, mx * 0.86, y - 0.05, mz * 0.86, 0.05, S.oakL); m.beam(sx - 0.10, y + 0.05, sz + 0.034, hx + 0.10, y + 0.05, hz - 0.034, 0.07, S.oakL); for (const [x, z] of [MUEHLE.haken, MUEHLE.seil]) m.box(x, y - 0.06, z, 0.05, 0.09, 0.09, S.iron); });
  part(0.935, () => m.beam(MUEHLE.seil[0], MUEHLE.oben - 0.02, MUEHLE.seil[1], MUEHLE.seil[0], 0.16, MUEHLE.seil[1], 0.018, { c: C.rope }));
  part(0.94, () => { m.at(MUEHLE.tuch[0], 0.022, MUEHLE.tuch[1], 0.05, m => { m.quad(V(-0.36, 0, 0.21), V(0.36, 0, 0.22), V(0.35, 0, -0.21), V(-0.37, 0, -0.20), { c: lin('#cdbf9e'), lay: LAY.CLOTH, noAO: true }); for (let i = 0; i < 9; i++) { const x = -0.3 + 0.6 * m.rnd(), z = -0.17 + 0.34 * m.rnd(), a = 6 * m.rnd(); m.beam(x, 0.006, z, x + 0.12 * cos(a), 0.008, z + 0.12 * sin(a), 0.008, { c: lin('#d9b866'), open: true }); } }); });
  // Vorplatz: links Mehlkarren und Saecke, rechts Muehlsteine zum Schaerfen
  part(0.975, () => karren(m, -1.56, 1.36, -1.42, m => { sackFlat(m, -0.14, 0, -0.1, 0.4, 0.24, 0.16, { c: lin('#efe6d3') }); sackFlat(m, -0.1, 0, 0.13, 0.4, 0.24, 0.16, { c: lin('#e3d8c0') }); sackFlat(m, -0.1, 0.15, 0.02, 0.4, 0.24, 0.16, { c: lin('#f4eddc') }); }, { l: 0.72 }));
  part(0.945, () => m.at(MUEHLE.stein[0], 0, MUEHLE.stein[1], 0, m => { for (const s of [-1, 1]) m.box(s * 0.2, 0, 0, 0.12, 0.26, 0.5, S.oakL); const st = { c: lin('#cfc6b4'), lay: LAY.PLAIN }; m.cyl(0, 0.26, 0, 0.33, 0.33, 0.14, 14, { ...st, topO: { c: lin('#ddd5c4') } }); m.cyl(0, 0.4, 0, 0.055, 0.055, 0.004, 8, { c: C.coalD }); for (let i = 0; i < 8; i++) { const a = PI * i / 4 + 0.2; m.beam(cos(a) * 0.09, 0.401, sin(a) * 0.09, cos(a + 0.35) * 0.3, 0.401, sin(a + 0.35) * 0.3, 0.014, { c: lin('#8f8676'), open: true }); } }));
  part(0.955, () => m.at(1.66, 0, -0.32, 0.5, m => { m.push(); m.move(0, 0.34, 0); m.rotX(-0.2); m.push(); m.rotX(H); m.cyl(0, -0.06, 0, 0.33, 0.33, 0.12, 14, { c: lin('#bdb3a0'), lay: LAY.PLAIN, bottom: true }); m.pop(); m.pop(); }));
  part(1, () => { sackUp(m, -0.98, 0, 1.72, 0.15, 0.4, { c: lin('#d9bf86') }); sackUp(m, -1.02, 0, 1.4, 0.14, 0.38, { c: lin('#e0c993') }); cask(m, 1.72, 0, -1.56, 0.18, 0.44, { topO: { c: C.water, lay: LAY.PLAIN } }); m.crate(-1.68, 0, -1.62, 0.36); m.crate(-1.3, 0, -1.72, 0.28); });
  // The cap rafters are only visible during erection.
  if (site) for (let i = 0; i < 4; i++) part(0.63 + i * 0.015, () => {
    m.at(0, H1 + 0.1, 0, i * PI / 4, m => {
      for (const s of [-1, 1]) m.beam(s * 0.91, 0, 0, 0, 1.27, 0, 0.07, S.oakL);
    });
  });
}
// Fluegel: vier Ruten mit Gatter und Segeltuch, aeusseres Feld in Herrschaftsfarbe
function fluegel(k, v, level, style, site) {
  const part = site?.at ?? ((progress, draw) => draw());
  const shaftStart = 0.84 - sailOffset;
  part(0.785, () => { k.push(); k.rotX(H); k.cyl(0, shaftStart, 0, 0.1, 0.1, 0.14 - shaftStart, 8, { ...S.oak, bottom: true }); k.cyl(0, 0.12, 0, 0.07, 0.03, 0.08, 8, { ...S.iron }); k.pop(); k.box(0, -0.13, 0.05, 0.26, 0.26, 0.1, { ...S.oakL, skip: '-' }); });
  // Wait for the upper scaffold deck to clear before mounting opposing stocks.
  for (let i = 0; i < 4; i++) {
    k.push(); k.rotZ(i * H + 0.3); const x0 = 0.03, x1 = 0.46, z = x => 0.05 - 0.1 * (x - x0);
    part(i % 2 ? 0.885 : 0.86, () => { k.beam(0, 0.1, 0.06, 0, 1.0, 0.06, 0.095, S.oakL); k.beam(0, 1.0, 0.06, 0, 2.06, 0.055, 0.07, S.oakL); });
    part(i % 2 ? 0.933 : 0.91, () => {
      k.beam(x1, 0.46, z(x1), x1, 2.03, z(x1), 0.035, { ...S.oakL, open: true }); k.beam(-0.1, 0.5, 0.075, -0.1, 2.0, 0.075, 0.03, { c: C.pale, open: true }); for (let j = 0; j < 7; j++) { const y = 0.47 + j * 0.258; k.beam(-0.11, y, 0.072, x1 + 0.02, y, z(x1), 0.03, { ...S.oakL, open: true }); }
    });
    part(i % 2 ? 0.975 : 0.95, () => { for (const [a, b, o] of [[0.5, 1.02, { c: P.cloth, lay: LAY.CLOTH, noAO: true }], [1.02, 1.5, { c: lin('#f3ead6'), lay: LAY.CLOTH, noAO: true }], [1.5, 2.0, S.team]]) zweis(k, [[x0, a, z(x0) - 0.02], [x1 - 0.02, a, z(x1) - 0.025], [x1 - 0.02, b, z(x1) - 0.025], [x0, b, z(x0) - 0.02]], o, 0.85); });
    k.pop();
  }
}

// =====================================================================================================================
// Gruppe 4: Felder, Gaerten, Weiden. Haus hinten links, Hof davor oder daneben; die Pflanzen selbst kommen aus crops.js
// =====================================================================================================================
// Ackerflaeche: duenne Erdplatte mit Daemmen genau unter den Pflanzreihen aus plantCells
function acker(m, art, [x0, z0, x1, z1], o = {}) {
  const h = o.h ?? 0.045, c = o.c || C.soil, s = CROPS[art].dz, n = max(1, Math.floor((z1 - z0) / s)), zr = z0 + (z1 - z0 - n * s) / 2, k = max(2, Math.round((x1 - x0) / 1.5));
  // Neighbouring buildings can lower the terrain along a shared edge.
  prism(m, rauh(m, x0 - 0.12, z0 - 0.12, x1 + 0.12, z1 + 0.12, 0.06), -0.45, 0.02, { c, lay: LAY.SOIL }, { c, lay: LAY.SOIL, noAO: true });
  for (let j = 0; j < (o.reihen?.length ?? n); j++) { const z = o.reihen ? o.reihen[j] : zr + s * (j + 0.5), b = s * 0.36, a = x0 - 0.02 + 0.06 * m.rnd(), e = x1 + 0.02 - 0.06 * m.rnd(), y = 0.022, q = Array.from({ length: k + 1 }, (_, i) => h * (0.85 + 0.3 * m.rnd())); for (let i = 0; i < k; i++) { const u = a + (e - a) * i / k, w = a + (e - a) * (i + 1) / k; face(m, [[u, y, z + b], [w, y, z + b], [w, y + q[i + 1], z], [u, y + q[i], z]], { c: tint(c, 1.12), lay: LAY.SOIL, noAO: true }); face(m, [[w, y, z - b], [u, y, z - b], [u, y + q[i], z], [w, y + q[i + 1], z]], { c: tint(c, 0.86), lay: LAY.SOIL, noAO: true }); } face(m, [[a, y, z - b], [a, y, z + b], [a, y + q[0], z]], { c, lay: LAY.SOIL, noAO: true }); face(m, [[e, y, z + b], [e, y, z - b], [e, y + q[k], z]], { c, lay: LAY.SOIL, noAO: true }); }
}
// Blumensaum entlang einer Linie: Grasbueschel und Blueten in den angegebenen Farben
function saum(m, ax, az, bx, bz, cols, o = {}) { const l = hypot(bx - ax, bz - az), n = Math.round(l / (o.step || 0.34)); for (let i = 0; i < n; i++) { const t = (i + 0.2 + 0.6 * m.rnd()) / n, x = ax + (bx - ax) * t + (m.rnd() - 0.5) * 0.12, z = az + (bz - az) * t + (m.rnd() - 0.5) * 0.12; if (i % 3 === 0) busch(m, x, 0.03, z, 0.09 + 0.05 * m.rnd(), pick([C.grass, C.grassD, lin('#8ea04a')], i), { nu: 5, nv: 3, sq: 0.9 }); else { const h = (o.h || 0.26) * (0.75 + 0.5 * m.rnd()), dx = (m.rnd() - 0.5) * 0.06, b = V(x - 0.012, 0, z), e = V(x + 0.012, 0, z), q = V(x + dx, h, z), g = { c: lin('#7f9c48'), up: 0.5, sway: p => 0.06 * min(1, p.y / 0.3) }; face(m, [b, e, q], g); face(m, [e, b, q], g); m.blob(x + dx, h, z, 0.034, { c: pick(cols, i * 7 + Math.round(t * 9)), nu: 5, nv: 3, noise: 0.15, sq: 0.7, sway: () => 0.05 }); } } }
// Kiste voller Aepfel
const obstkiste = (m, x, y, z, c, ry = 0) => m.at(x, y, z, ry, m => { bin(m, 0, 0, 0, 0.36, 0.17, 0.28, { c: C.log, in: tint(c, 0.6), fill: 0.62 }); for (let i = 0; i < 6; i++) ball(m, ((i % 3) - 1) * 0.1, 0.15 + 0.012 * (i % 2), (i > 2 ? 0.055 : -0.055), 0.055, tint(c, 0.88 + 0.24 * m.rnd())); });

// Apfelgarten: Obsthaus mit gruenem Fachwerk und Rosenspalier, im Hof Presse, Sortiertisch und Karren; Baeume rechts
function orchard(m, v) {
  const cx = -2.08, cz = -2.24, w = 2.16, d = 1.66, h = 1.0, rh = 1.2, y1 = 0.22 + h, dach = [P.shingle, P.woodGrey, tint(P.shingle, 0.85)][v % 3], putz = [lin('#f0e6c8'), P.plaster, P.plasterWarm][v % 3], gr = lin('#3f6b46'), rot = lin('#cf3527'), gelb = lin('#e0b03a'), gruen = lin('#9cc24a');
  fleck(m, -2.0, 0.9, 1.25, 1.5, C.path, { n: 14 }); fleck(m, -1.25, 2.72, 0.86, 0.66, C.path, { y: 0.017 }); for (const [x, z] of plantCells('apple', [-0.35, -3.4, 3.4, 3.4])) fleck(m, x, z, 0.38, 0.38, C.soil, { n: 9, y: 0.013 });
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w + 0.08, 0.22, d + 0.08, S.rub); fach(m, 0, 0.22, 0, w, h, d, { s: 'W.x', n: '/w\\', e: '\\w', w: 'w/' }, { c: putz, tc: gr }); m.door(0.04, 0.07, d / 2 + 0.045, 0.48, 0.96, { c: rot, fc: gr }); m.box(0.04, 0, d / 2 + 0.17, 0.66, 0.08, 0.28, S.cap);
    m.gable(0, y1, 0, w, d, rh, { c: dach, lay: LAY.SHINGLE, gable: false, ov: 0.2, og: 0.2, sag: 0.04 }); for (const s of [-1, 1]) m.at(s * w / 2, y1, 0, s * H, m => giebel(m, d / 2, rh, { wall: { c: putz, lay: LAY.PLASTER }, tc: gr, k: 0.48, win: true })); gaube(m, 0.35, y1 + 0.34, d / 2 - 0.24, 0.5, 0.36, 0.6, putz, dach); m.chimney(-0.62, y1 + 0.52, -0.3, 0.98, { t: 0.28 });
    // Rosen am Spalier rechts der Tuer
    for (const x of [0.52, 0.72, 0.92]) m.beam(x, 0.1, d / 2 + 0.07, x, 1.02, d / 2 + 0.07, 0.028, S.pale); for (const y of [0.35, 0.65, 0.95]) m.beam(0.44, y, d / 2 + 0.08, 1.0, y, d / 2 + 0.08, 0.024, S.pale); for (let i = 0; i < 11; i++) { const x = 0.48 + 0.5 * m.rnd(), y = 0.12 + i * 0.085; busch(m, x, y, d / 2 + 0.1, 0.1, i % 2 ? C.green : P.leaf, { nu: 5, nv: 3 }); if (i % 2) ball(m, x + 0.03, y + 0.02, d / 2 + 0.18, 0.036, pick([C.fl[0], C.fl[3], C.fl[2]], i)); }
  });
  // Spindelpresse: Korb zwischen zwei Saeulen, Most laeuft in den Bottich
  m.at(-2.86, 0, -0.2, 0.25, m => { m.box(0, 0.14, 0, 0.9, 0.1, 0.62, { c: P.oakLight, lay: LAY.PLANKS, rotUV: true, skip: '-' }); for (const a of [-1, 1]) { for (const b of [-1, 1]) m.box(a * 0.36, 0, b * 0.24, 0.1, 0.14, 0.1, S.oak); m.box(a * 0.38, 0.24, 0, 0.12, 1.0, 0.14, S.oakL); } m.box(0, 1.16, 0, 1.0, 0.16, 0.2, { ...S.oakL, rotUV: true, skip: '-' }); m.cyl(0, 0.24, 0, 0.27, 0.27, 0.42, 12, { c: C.plank, lay: LAY.PLANKS, topO: { c: lin('#a9743a') } }); for (const y of [0.3, 0.55]) m.cyl(0, y, 0, 0.278, 0.278, 0.045, 12, { ...S.iron, skip: 't' }); m.cyl(0, 0.66, 0, 0.23, 0.23, 0.07, 10, { ...S.oakL }); m.cyl(0, 0.7, 0, 0.05, 0.05, 0.78, 7, { c: C.pale, lay: LAY.WICKER }); m.beam(-0.36, 0.9, 0.12, 0.36, 0.9, -0.12, 0.05, S.oakL); eimer(m, 0.12, 0, 0.46, 0.12, { fill: lin('#d99a3a') }); });
  // Sortiertisch, Karren, Koerbe
  tisch(m, -1.02, 1.0, 1.15, 0.42, 0.46, H, { c: C.pale }); obstkiste(m, -1.02, 0.46, 0.66, rot, H); obstkiste(m, -1.02, 0.46, 1.02, gelb, H); obstkiste(m, -1.02, 0.46, 1.38, gruen, H); basket(m, -1.06, 0, 0.16, 0.17, 0.22, { c: rot, heap: 0.5, handle: true }); basket(m, -1.02, 0, 1.2, 0.16, 0.2, { c: gelb, heap: 0.5 });
  karren(m, -2.72, 2.32, -1.2, m => { obstkiste(m, -0.16, 0, 0, rot, H); obstkiste(m, 0.16, 0, 0, gelb, H); obstkiste(m, 0, 0.17, 0, rot, 0.1); }); m.crate(-3.18, 0, 1.2, 0.34); m.crate(-3.2, 0, 1.6, 0.3); basket(m, -3.12, 0.28, 1.2, 0.13, 0.15, {});
  // Leiter in der Krone vorn rechts, Koerbe nah an den Staemmen
  leiter(m, 3.14, 0, 2.72, 2.74, 1.24, 2.58, 0.3); for (const [x, z, c] of [[0.86, -1.08, rot], [2.12, 0.72, gelb], [2.18, -2.7, gruen], [0.36, 0.66, gruen]]) basket(m, x, 0, z, 0.15, 0.19, { c, heap: 0.5 });
  // Zaun mit offenem Tor, Wimpel am Torpfosten
  zaun(m, [[-0.3, 3.42], [3.42, 3.42]], { h: 0.27, wattle: true, step: 0.62 }); zaun(m, [[3.42, 3.36], [3.42, -3.42], [-0.62, -3.42]], { h: 0.46 }); zaun(m, [[-1.8, 3.42], [-3.42, 3.42], [-3.42, -0.9]], { h: 0.46 }); for (const x of [-1.78]) { m.box(x, 0, 3.4, 0.12, 0.82, 0.12, S.oakL); m.box(x, 0.82, 3.4, 0.16, 0.05, 0.16, { ...S.oak, taper: 0.04 }); } wimpel(m, -1.78, 0.86, 3.4, 0.5, 0.26, { pole: 0.8 });
  saum(m, 0.1, 3.24, 3.2, 3.26, [C.fl[1], C.fl[2]]); saum(m, 3.24, 2.9, 3.24, -3.2, [C.fl[2], C.fl[4]]); saum(m, -3.26, 2.9, -3.26, 1.9, [C.fl[1]]); saum(m, -0.4, -3.26, 3.0, -3.26, [C.fl[2], C.fl[1]]);
}

// Krautgarten: Flechtwandhuette unter bluehendem Grasdach, Bohnenstangen, Kompost und Vogelscheuche; Beete davor
function cabbage(m, v) {
  const cx = -1.5, cz = -1.6, w = 1.44, d = 1.24, h = 1.0, rh = 0.62, ge = [lin('#d2ad6e'), lin('#c39a62'), lin('#d9b988')][v % 3], F = [-2.3, -0.2, 2.3, 2.26], gras = [lin('#7fae3c'), lin('#8fb14a'), lin('#6f9e3e')][v % 3];
  const reihen = [...new Set(BEET.stuecke.flatMap(([, z]) => BEET.kopf.map(q => +(z + q[1]).toFixed(3))))], lauch = 0.83; acker(m, 'cabbage', F, { h: 0.05, reihen: [...reihen, lauch] }); // Dämme genau unter den Köpfen (js/data/gewerke-hof.js), dazwischen eine Reihe Lauch, die stehen bleibt
  for (let x = -2.15; x < 2.2; x += 0.17) if (Math.min(...[-1.5, 0, 1.5].map(g => Math.abs(x - g))) > 0.24) for (let i = 0; i < 4; i++) { const a = i * 1.7 + x * 5, l = 0.05 + 0.03 * m.rnd(), h = 0.27 + 0.09 * m.rnd(), c = lin(i % 2 ? '#6f9d6a' : '#8bb878'), A = V(x - 0.024, 0.05, lauch), E = V(x + 0.024, 0.05, lauch), T = V(x + cos(a) * l, h, lauch + sin(a) * l), g = { c, up: 0.5, sway: p => 0.05 * min(1, p.y / 0.25) }; face(m, [A, E, T], g); face(m, [E, A, T], g); if (!i) m.cyl(x, 0.03, lauch, 0.014, 0.013, 0.07, 5, { c: lin('#e4ead0'), skip: 'tb' }); }
  fleck(m, -0.4, -0.5, 1.3, 0.24, C.path, { y: 0.017 }); fleck(m, 0.4, -1.5, 0.5, 0.9, C.path, { y: 0.015 });
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w + 0.08, 0.14, d + 0.08, S.rub); m.box(0, 0.14, 0, w - 0.04, h - 0.14, d - 0.04, { c: ge, lay: LAY.WICKER, skip: 'bt' }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * (w / 2 - 0.02), 0.1, b * (d / 2 - 0.02), 0.11, h - 0.1, 0.11, { ...S.oakL, skip: 'bt' }); for (const s of [-1, 1]) { for (const y of [0.2, h - 0.04]) { m.beam(-w / 2 - 0.05, y, s * (d / 2), w / 2 + 0.05, y, s * (d / 2), 0.085, S.oakL); m.beam(s * (w / 2), y, -d / 2, s * (w / 2), y, d / 2, 0.085, S.oakL); } }
    m.door(0.28, 0.06, d / 2 + 0.05, 0.42, 0.82, { c: lin('#d9a53a') }); m.box(0.28, 0, d / 2 + 0.15, 0.56, 0.06, 0.24, S.cap); m.window(-0.32, 0.4, d / 2 - 0.012, 0.26, 0.28, { shut: true, sc: P.white, team: 0.9 }); m.at(w / 2 - 0.02, 0, 0, H, m => m.window(0, 0.42, 0.004, 0.26, 0.26)); m.at(-w / 2 + 0.02, 0, 0, -H, m => m.window(0, 0.42, 0.004, 0.26, 0.26));
    // Grasdach: dicke Sode zwischen Ortbrettern, darauf Blumen
    m.gable(0, h, 0, w, d, rh, { c: gras, lay: LAY.LEAF, ov: 0.14, og: 0.12, th: 0.15, ridge: false, edge: P.oakLight, gable: { c: ge, lay: LAY.WICKER } }); for (const s of [1, -1]) aufDach(m, 0, h, 0, d / 2, rh, s, m => { const L = hypot(rh, d / 2); for (let i = 0; i < 9; i++) { const x = -0.72 + 1.44 * m.rnd(), z = 0.06 + (L + 0.02) * m.rnd(); if (i % 3 === 0) busch(m, x, 0.13, z, 0.1, i % 2 ? C.grassD : lin('#9fbf52'), { nu: 5, nv: 3, sq: 0.6 }); else ball(m, x, 0.155, z, 0.032, pick([C.fl[1], C.fl[2], C.fl[0]], i)); } }); for (let i = 0; i < 6; i++) busch(m, -0.68 + i * 0.27, h + rh + 0.11, 0, 0.1, i % 2 ? gras : C.grassD, { nu: 5, nv: 3, sq: 0.6 });
  });
  cask(m, -0.52, 0, -0.98, 0.19, 0.46, { topO: { c: C.water, lay: LAY.PLAIN } }); m.beam(-0.66, 0.98, -0.9, -0.5, 0.6, -0.96, 0.05, { c: C.plankG }); geraet(m, -2.02, -0.86, 0, 'rechen', 0.74); geraet(m, -1.84, -0.88, 0, 'schaufel', 0.66);
  // Bohnenstangen im Dreibein, Ranken und Blueten
  for (const [x, z] of [[0.98, -2.0], [1.62, -2.04], [2.16, -1.86], [1.28, -1.36], [1.92, -1.3]]) { const t = 1.34 + 0.14 * m.rnd(); for (let i = 0; i < 3; i++) { const a = i * 2.09 + x * 3, bx = x + cos(a) * 0.2, bz = z + sin(a) * 0.2; m.beam(bx, 0, bz, x - cos(a) * 0.03, t, z - sin(a) * 0.03, 0.03, { c: C.rail, open: true }); } for (let i = 0; i < 6; i++) { const y = 0.14 + i * 0.19, r = 0.19 * (1 - y / 1.7), a = i * 2.3 + x; busch(m, x + cos(a) * r * 0.6, y, z + sin(a) * r * 0.6, 0.155 - i * 0.012, i % 2 ? C.green : lin('#6fa03c'), { nu: 6, nv: 4, sway: p => 0.05 * min(1, p.y) }); if (i > 1) ball(m, x + cos(a) * (r + 0.09), y + 0.05, z + sin(a) * (r + 0.09), 0.032, i % 2 ? C.fl[0] : lin('#f0894a')); } }
  // Kompost in Flechtkisten, Erntekorb, Scheuche mit Schal in Herrschaftsfarbe
  m.at(0.34, 0, -2.12, 0, m => { m.box(0, 0, 0, 0.66, 0.36, 0.5, { c: lin('#b58f58'), lay: LAY.WICKER, topO: { c: C.soilD, lay: LAY.SOIL } }); m.blob(0.04, 0.33, 0, 0.25, { c: C.soilD, lay: LAY.SOIL, sq: 0.5, nu: 8, nv: 4 }); for (const [x, z, c] of [[-0.1, 0.1, '#93c95a'], [0.14, 0.06, '#c8763a'], [0.05, -0.1, '#a9d674']]) m.blob(x, 0.44, z, 0.05, { c: lin(c), nu: 5, nv: 3, sq: 0.5 }); for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) m.beam(a * 0.33, 0, b * 0.25, a * 0.33, 0.46, b * 0.25, 0.05, S.oakL); });
  schub(m, 0.5, -1.36, 0.2, m => { for (const [x, z, r, c] of [[-0.12, -0.04, 0.1, '#93c95a'], [0.08, 0.05, 0.11, '#a9d674'], [-0.02, 0.06, 0.09, '#c8769a'], [0.12, -0.07, 0.08, '#93c95a']]) m.blob(x, 0.07, z, r, { c: lin(c), nu: 7, nv: 5, noise: 0.08, lay: LAY.PLAIN }); });
  m.at(1.98, 0, -0.52, -0.1, m => { m.beam(0, 0, 0, 0, 0.98, 0, 0.05, S.oakL); m.beam(-0.42, 0.7, 0, 0.42, 0.7, 0, 0.042, S.oakL); m.cyl(0, 0.34, 0, 0.17, 0.09, 0.4, 8, { c: lin('#a8704a'), lay: LAY.CLOTH }); for (const s of [-1, 1]) { m.push(); m.move(s * 0.07, 0.69, 0); m.rotZ(-s * H); m.cyl(0, 0, 0, 0.06, 0.07, 0.24, 7, { c: lin('#a8704a'), lay: LAY.CLOTH }); m.pop(); for (const q of [-0.03, 0, 0.03]) m.beam(s * 0.3, 0.69, q, s * 0.42, 0.66 + q, q * 1.6, 0.016, { c: C.straw, open: true }); } m.blob(0, 0.88, 0, 0.1, { c: lin('#dcc28a'), lay: LAY.CLOTH, noise: 0.05 }); m.cyl(0, 0.93, 0, 0.19, 0.18, 0.02, 9, { ...S.straw, bottom: true }); m.cone(0, 0.95, 0, 0.1, 0.16, 8, { ...S.straw }); m.cyl(0, 0.75, 0, 0.09, 0.085, 0.055, 8, { ...S.team, skip: '', bottom: true }); m.box(0.05, 0.54, 0.09, 0.07, 0.22, 0.02, { ...S.team, skip: '-' }); });
  zaun(m, [[-0.62, 2.43], [-2.43, 2.43]], { h: 0.27, wattle: true, step: 0.6 }); zaun(m, [[0.62, 2.43], [2.43, 2.43]], { h: 0.27, wattle: true, step: 0.6 }); zaun(m, [[-2.43, 2.38], [-2.43, -0.7]], { h: 0.36, wattle: true, step: 0.6 }); zaun(m, [[2.43, 2.38], [2.43, -2.4], [0.72, -2.4]], { h: 0.36, wattle: true, step: 0.6 });
}

// Weizenfeld: grosse Scheune mit goldenem Strohdach und offener Tenne, Erntewagen, Garbenpuppen; Acker rechts
function wheat(m, v) {
  const cx = -3.02, cz = -2.46, w = 2.62, d = 2.3, h = 1.22, rh = 1.5, holz = [lin('#a5693f'), lin('#8f6f4c'), lin('#a0563a')][v % 3], st = { ...S.oak, skip: 'bt' }, gold = lin('#e5bd55');
  acker(m, 'wheat', [-1.3, -3.8, 4.3, 3.8], { h: 0.03, c: lin('#95714a') }); fleck(m, -3.0, 0.4, 1.3, 1.5, C.path, { n: 14 }); fleck(m, -2.75, 2.6, 1.25, 1.3, C.path, { n: 13, y: 0.017 }); fleck(m, -2.8, -0.5, 0.95, 0.5, tint(C.straw, 0.9), { y: 0.021, lay: LAY.STRAW, j: 0.22 });
  m.at(cx, 0, cz, 0, m => {
    // drei Seiten verbrettert, vorn links die offene Tenne
    m.box(0, 0, 0, w + 0.06, 0.12, d + 0.06, S.rub); m.box(0, 0.12, -d / 2 + 0.04, w - 0.08, h - 0.12, 0.05, { c: holz, lay: LAY.PLANKS, skip: 'bt' }); for (const s of [-1, 1]) m.box(s * (w / 2 - 0.04), 0.12, 0, 0.05, h - 0.12, d - 0.08, { c: holz, lay: LAY.PLANKS, skip: 'bt' }); m.box(0.92, 0.12, d / 2 - 0.04, 0.72, h - 0.12, 0.05, { c: holz, lay: LAY.PLANKS, skip: 'bt' }); m.box(0.56, 0.12, 0.1, 0.05, h - 0.12, d - 0.3, { c: tint(holz, 0.75), lay: LAY.PLANKS, skip: 'bt' });
    m.quad(V(-w / 2 + 0.07, 0.125, d / 2), V(0.54, 0.125, d / 2), V(0.54, 0.125, -d / 2 + 0.07), V(-w / 2 + 0.07, 0.125, -d / 2 + 0.07), { c: C.pale, lay: LAY.PLANKS });
    for (const x of [-w / 2 + 0.05, -0.36, 0.56, w / 2 - 0.05]) for (const s of [-1, 1]) if (!(s > 0 && x === -0.36)) { m.box(x, 0, s * (d / 2 - 0.03), 0.15, h, 0.15, st); } for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) m.box(x, 0, 0, 0.13, h, 0.13, st); for (const s of [-1, 1]) m.beam(-w / 2 - 0.1, h - 0.03, s * (d / 2 - 0.03), w / 2 + 0.1, h - 0.03, s * (d / 2 - 0.03), 0.14, S.oak); for (const [a, b] of [[-w / 2 + 0.08, 1], [0.52, -1]]) m.beam(a, h - 0.42, d / 2 - 0.03, a + b * 0.36, h - 0.07, d / 2 - 0.03, 0.08, S.oak);
    m.beam(0.66, 0.2, d / 2 + 0.0, 1.2, h - 0.16, d / 2 + 0.0, 0.07, S.oak); m.beam(1.2, 0.2, d / 2 + 0.004, 0.66, h - 0.16, d / 2 + 0.004, 0.06, S.oak); for (const s of [-1, 1]) m.at(s * (w / 2 - 0.02), 0, 0, s * H, m => { for (const q of [-1, 1]) m.beam(q * 0.1, 0.2, 0.012, q * (d / 2 - 0.14), h - 0.16, 0.012, 0.07, S.oak); });
    // Garben und Stroh in der Tenne
    for (const [x, z, y, k] of [[-1.0, -0.72, 0.12, 0.7], [-0.6, -0.76, 0.12, 0.66], [-0.2, -0.72, 0.12, 0.7], [0.2, -0.76, 0.12, 0.66], [-0.98, -0.28, 0.12, 0.64], [0.24, -0.3, 0.12, 0.64], [-1.0, 0.18, 0.12, 0.62]]) sheaf(m, x, y, z, k, { c: gold }); m.blob(-0.4, 0.12, -0.24, 0.38, { c: C.straw, lay: LAY.STRAW, half: true, sq: 0.6, nu: 9, nv: 3, noise: 0.16 });
    stroh(m, 0, h, 0, w, d, rh, { c: lin('#e0bd5e'), ov: 0.26, og: 0.18, f: 0.38, th: 0.19, wall: { c: holz, lay: LAY.PLANKS } }); for (const s of [-1, 1]) m.at(s * (w / 2 + 0.002), h, 0, s * H, m => { m.beam(-d / 2 + 0.1, 0.05, 0.03, d / 2 - 0.1, 0.05, 0.03, 0.1, S.oak); m.window(0, 0.24, 0.01, 0.3, 0.36, { shut: true, sc: P.white, team: 0.9 }); });
  });
  // Erntewagen mit Leiterwaenden, Deichsel nach vorn
  m.at(-3.42, 0, 1.28, -0.14, m => { const L = 1.7, W = 0.7, y = 0.4; m.box(0, y, 0, W, 0.06, L, { c: C.plank, lay: LAY.PLANKS, skip: '-' }); for (const s of [-1, 1]) { m.beam(s * W / 2, y + 0.05, -L / 2, s * (W / 2 + 0.16), y + 0.52, -L / 2 - 0.05, 0.05, S.oakL); m.beam(s * W / 2, y + 0.05, L / 2, s * (W / 2 + 0.16), y + 0.52, L / 2 + 0.05, 0.05, S.oakL); for (const t of [0.35, 0.95]) m.beam(s * (W / 2 + 0.16 * t), y + 0.05 + 0.47 * t, -L / 2 - 0.08, s * (W / 2 + 0.16 * t), y + 0.05 + 0.47 * t, L / 2 + 0.08, 0.05, S.oakL); for (let i = 1; i < 5; i++) m.beam(s * W / 2, y + 0.05, -L / 2 + L * i / 5, s * (W / 2 + 0.16), y + 0.52, -L / 2 + L * i / 5, 0.035, { ...S.oakL, open: true }); for (const [z, r] of [[-0.55, 0.32], [0.55, 0.27]]) { m.push(); m.move(s * (W / 2 + 0.12), r, z); m.rotY(H); rad(m, 0, 0, 0, r, { t: 0.06, a: z }); m.pop(); } } for (const [z, r] of [[-0.55, 0.32], [0.55, 0.27]]) m.beam(-W / 2 - 0.14, r, z, W / 2 + 0.14, r, z, 0.07, S.oak); m.beam(0, 0.4, L / 2 - 0.12, 0, 0.1, L / 2 + 0.72, 0.06, S.oakL); m.beam(-0.2, 0.13, L / 2 + 0.66, 0.2, 0.13, L / 2 + 0.66, 0.05, S.oakL);
    m.push(); m.move(0, y + 0.06, 0); m.scale(0.47, 0.62, 0.94); m.blob(0, 0, 0, 1, { c: gold, lay: LAY.STRAW, nu: 11, nv: 5, noise: 0.1, half: true }); m.pop(); for (let i = 0; i < 5; i++) { const z = -0.62 + i * 0.31; m.push(); m.move(i % 2 ? 0.1 : -0.12, y + 0.62 - 0.12 * Math.abs(i - 2), z); m.rotZ(i % 2 ? 0.35 : -0.35); m.rotX(H * 0.92); sheaf(m, 0, -0.26, 0, 0.52, { c: tint(gold, 0.96), r: 0.24 }); m.pop(); } m.beam(-0.02, y + 0.77, -L / 2 - 0.1, 0.0, y + 0.74, L / 2 + 0.1, 0.05, S.pale); });
  // Garbenpuppen, Sensen am Bock, Schleifstein
  for (const [x, z] of [[-2.54, 1.42], [-2.58, 2.5], [-3.3, 3.22]]) { for (let i = 0; i < 5; i++) { const a = i * 1.257, q = 0.2; m.push(); m.move(x + cos(a) * q, 0, z + sin(a) * q); m.rotZ(cos(a) * 0.26); m.rotX(-sin(a) * 0.26); sheaf(m, 0, 0, 0, 0.62, { c: tint(gold, 0.95 + 0.1 * (i % 2)), r: 0.2 }); m.pop(); } }
  m.at(-4.1, 0, 2.62, H, m => { for (const s of [-1, 1]) m.beam(s * 0.42, 0, 0, s * 0.42, 0.66, 0, 0.06, S.oakL); m.beam(-0.48, 0.62, 0, 0.48, 0.62, 0, 0.05, S.oakL); for (const x of [-0.22, 0.12]) { m.beam(x, 0.04, 0.16, x + 0.02, 0.98, -0.1, 0.028, { c: C.rail }); m.beam(x + 0.02, 0.96, -0.1, x + 0.16, 0.95, -0.02, 0.03, S.steel); m.beam(x + 0.16, 0.95, -0.02, x + 0.38, 0.86, 0.1, 0.022, { ...S.steel, tw: 0.05 }); } });
  m.at(-4.12, 0, 3.44, 0.5, m => { for (const s of [-1, 1]) { m.beam(-0.2, 0, s * 0.1, 0, 0.4, s * 0.1, 0.045, S.oakL); m.beam(0.2, 0, s * 0.1, 0, 0.4, s * 0.1, 0.045, S.oakL); } m.push(); m.move(0, 0.4, -0.05); m.rotX(H); m.cyl(0, 0, 0, 0.22, 0.22, 0.1, 12, { c: lin('#b5aa98'), lay: LAY.PLAIN, bottom: true }); m.pop(); m.beam(0, 0.4, 0.05, 0, 0.4, 0.2, 0.03, S.iron); m.beam(0, 0.4, 0.2, 0.1, 0.32, 0.2, 0.03, S.iron); });
  heu(m, -4.05, -0.72, 0.3, 0.5); geraet(m, -1.72, -0.98, 0, 'gabel', 0.8); geraet(m, -1.98, -1.0, 0, 'rechen', 0.8); wimpel(m, -4.36, 0, 3.86, 0.6, 0.3, { pole: 1.9 }); zaun(m, [[-4.4, -0.9], [-4.4, 3.86], [-3.5, 3.86]], { h: 0.46 }); saum(m, -1.42, -3.7, -1.42, 3.8, [C.fl[0], lin('#4a74c8'), C.fl[0]], { step: 0.3, h: 0.22 }); /* niedrig, hier gehen sie auf den Acker */ saum(m, -1.2, 3.84, 4.3, 3.84, [C.fl[0], lin('#4a74c8'), C.fl[2]], { step: 0.32, h: 0.32 });
}

// Hopfengarten: Darre mit hohem Pyramidendach und Dunstabzug, Seitenfluegel, Trockenhorden; Hopfenstangen rechts
function hopyard(m, v) {
  const tx = -3.02, tz = -2.54, t = 1.5, h1 = 1.02, h2 = 0.72, yT = h1 + h2, rh = 1.5, dach = [P.tileOld, P.tileDark, P.tile][v % 3], putz = [P.plaster, lin('#e6d9b0'), P.plasterRose][v % 3], gr = C.greenD, hop = [lin('#b3cc62'), lin('#9cbb4c'), lin('#c3d67a')];
  acker(m, 'hops', [-0.8, -3.3, 3.8, 3.3], { h: 0.085 }); fleck(m, -2.4, 0.9, 1.35, 1.7, C.path, { n: 14 });
  m.at(tx, 0, tz, 0, m => { // Darrturm
    m.box(0, 0, 0, t, h1, t, { c: C.brick, lay: LAY.BRICK, skip: 'bt' }); m.box(0, 0, 0, t + 0.08, 0.14, t + 0.08, S.rub); fach(m, 0, h1, 0, t + 0.1, h2, t + 0.1, { s: '/w\\', n: 'xwx', e: '\\w/', w: '/w\\' }, { c: putz });
    m.box(0, 0.2, t / 2 + 0.02, 0.46, 0.42, 0.06, { c: P.stoneCap, lay: LAY.PLAIN }); m.quad(V(-0.15, 0.24, t / 2 + 0.056), V(0.15, 0.24, t / 2 + 0.056), V(0.13, 0.54, t / 2 + 0.056), V(-0.13, 0.54, t / 2 + 0.056), { c: lin('#5a1f10'), lay: LAY.EMBER, noAO: true }); face(m, [[-0.12, 0.245, t / 2 + 0.062], [0.12, 0.245, t / 2 + 0.062], [0.08, 0.34, t / 2 + 0.062], [-0.05, 0.38, t / 2 + 0.062]], S.ember); m.anchor('fire', 0, 0.26, t / 2 + 0.1, { s: 0.36, kind: 'torch' });
    m.hip(0, yT, 0, t + 0.1, t + 0.1, rh, { c: dach, lay: LAY.TILE, ov: 0.18, steep: 1 }); m.at(0, yT + rh - 0.34, 0, 0, m => { m.box(0, 0, 0, 0.5, 0.46, 0.5, { c: lin('#3f322a'), skip: 'bt' }); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * 0.24, 0, b * 0.24, 0.07, 0.48, 0.07, { c: P.white, lay: LAY.TIMBER, skip: 'bt' }); for (let i = 0; i < 3; i++) for (let r = 0; r < 4; r++) { m.push(); m.rotY(r * H); m.move(0, 0.16 + i * 0.11, 0.26); m.rotX(0.6); m.box(0, 0, 0, 0.44, 0.016, 0.1, { c: P.white, lay: LAY.PLANKS, skip: '-' }); m.pop(); } m.hip(0, 0.5, 0, 0.5, 0.5, 0.42, { c: P.slate, lay: LAY.SLATE, ov: 0.12 }); ball(m, 0, 0.96, 0, 0.05, P.gold, { lay: LAY.METAL }); m.anchor('steam', 0, 0.6, 0, { s: 0.8 }); wimpel(m, 0, 0.96, 0, 0.42, 0.22, { pole: 0.4 }); });
  });
  m.at(-1.62, 0, -2.44, 0, m => { const w = 1.36, d = 1.5, h = 0.98, r2 = 1.0; m.box(0, 0, 0, w + 0.04, 0.16, d + 0.06, S.rub); fach(m, 0, 0.16, 0, w, h - 0.16, d, { s: '..', n: '/\\', e: 'xw/' }, { c: putz }); m.door(-0.3, 0.05, d / 2 + 0.03, 0.46, 0.84, { c: gr }); m.window(0.32, 0.46, d / 2 + 0.006, 0.28, 0.3, { shut: true, sc: P.white, team: 0.9 }); quer(m, 0, h, 0, m => m.gable(0, 0, 0, d, w, r2, { c: dach, lay: LAY.TILE, gable: false, ov: 0.18, og: 0.16, sag: 0.02 })); for (const s of [-1, 1]) m.at(0, h, s * d / 2, s > 0 ? 0 : PI, m => giebel(m, w / 2, r2, { wall: { c: putz, lay: LAY.PLASTER }, k: 0.5 })); for (let i = 0; i < 9; i++) { const u = i / 8, x = -0.52 + 1.04 * u; busch(m, x, h - 0.06 + 0.1 * sin(PI * u) * 0 - 0.05 * sin(PI * ((u * 3) % 1)), d / 2 + 0.07, 0.062, pick(hop, i), { nu: 5, nv: 3 }); } });
  // Trockenhorden mit Hopfendolden
  for (const [x, z, a] of [[-1.84, 0.02, 0], [-1.82, 0.94, 0.05]]) m.at(x, 0, z, a, m => { for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(s * 0.44, 0, q * 0.26, s * 0.44, 0.44, q * 0.26, 0.05, S.oakL); m.box(0, 0.4, 0, 1.0, 0.05, 0.62, { c: C.plank, lay: LAY.PLANKS, rotUV: true, skip: '-' }); m.box(0, 0.45, 0, 0.88, 0.02, 0.5, { c: hop[1], lay: LAY.LEAF }); for (let i = 0; i < 12; i++) m.blob(-0.36 + (i % 4) * 0.24 + 0.05 * m.rnd(), 0.48, -0.16 + Math.floor(i / 4) * 0.16, 0.07, { c: pick(hop, i), lay: LAY.LEAF, nu: 5, nv: 3, sq: 0.8, noise: 0.2 }); for (const s of [-1, 1]) { m.box(0, 0.45, s * 0.3, 1.0, 0.07, 0.025, { ...S.pale }); m.box(s * 0.49, 0.45, 0, 0.025, 0.07, 0.58, { ...S.pale }); } });
  // Stangenlager, Hopfenkoerbe, Zupfbank
  m.at(-3.46, 0, 1.1, 0, m => { for (const z of [-0.9, 0.9]) { for (const s of [-1, 1]) m.beam(s * 0.26, 0, z, s * 0.3, 0.62, z, 0.06, S.oakL); m.beam(-0.3, 0.1, z, 0.3, 0.1, z, 0.06, S.oakL); } for (let i = 0; i < 10; i++) { const k = i < 5 ? 0 : i < 9 ? 1 : 2, x = -0.19 + (i < 5 ? i : i < 9 ? i - 5 + 0.5 : 1.8) * 0.095, y = 0.17 + k * 0.08; trunk(m, x, y, -1.45 + 0.12 * m.rnd(), x + 0.01, y, 1.4 + 0.14 * m.rnd(), 0.042, 6, { c: tint(C.rail, 0.86 + 0.25 * m.rnd()), lay: LAY.TIMBER }); } });
  for (const [x, z, r, hh] of [[-2.52, 1.92, 0.21, 0.44], [-2.92, 2.26, 0.19, 0.4], [-2.5, 2.5, 0.2, 0.42]]) { basket(m, x, 0, z, r, hh, { c: hop[1], lay: LAY.LEAF, heap: 0.55 }); for (let i = 0; i < 4; i++) m.blob(x + cos(i * 1.7) * r * 0.5, hh + 0.07, z + sin(i * 1.7) * r * 0.5, 0.06, { c: pick(hop, i), lay: LAY.LEAF, nu: 5, nv: 3 }); } bank(m, -1.32, -1.5, 0.62, 0); zaun(m, [[-3.9, -0.5], [-3.9, 3.42], [-2.9, 3.42]], { h: 0.44 }); saum(m, -0.98, 3.3, -0.98, -0.3, [C.fl[1], C.fl[2]]);
}

// Schwaighof: breites Haus mit Laubengang und Steindach, Kaesekessel, Kaesebord und Brunnentrog; Weide davor
function dairy(m, v) {
  const cx = -2.08, cz = -2.12, w = 3.2, d = 2.2, h1 = 0.98, h2 = 0.7, y2 = h1 + h2, rh = 0.86, honig = [lin('#c9884a'), lin('#a8703f'), lin('#c79a5c')][v % 3], putz = P.white, rot = C.fl[0], hd = w / 2;
  fleck(m, 0.6, -0.5, 1.6, 0.44, C.path); fleck(m, 1.4, -1.6, 1.5, 0.95, C.path, { y: 0.017 }); fleck(m, -2.0, -0.42, 1.8, 0.34, C.path, { y: 0.018 }); fleck(m, 0.5, 2.92, 0.95, 0.52, C.path, { y: 0.016 });
  m.at(cx, 0, cz, 0, m => {
    frontWall(m, 0, 0, 0, w + 0.06, 0.2, d + 0.06, S.rub);
    frontWall(m, 0, 0.2, 0, w, h1 - 0.2, d, { c: putz, lay: LAY.PLASTER, skip: 'bt' });
    m.box(0, h1, 0, w + 0.04, h2, d + 0.04, { c: honig, lay: LAY.PLANKS, rotUV: true, skip: 'bt' });
    m.tuerort(-0.2, 0.06, d / 2, 0.52);
    entrance(m, -0.2, 0.06, d / 2, { bg: true, st: true, noStep: true });
    m.box(-0.2, 0, d / 2 + 0.17, 0.74, 0.08, 0.3, S.cap); for (const x of [-1.18, 0.6]) m.window(x, 0.42, d / 2 + 0.004, 0.32, 0.32, { shut: true, sc: P.white, team: 0.9 }); m.at(-w / 2, 0, 0, -H, m => { for (const x of [-0.6, 0.5]) m.window(x, 0.44, 0.004, 0.26, 0.28); for (const x of [-0.6, 0.5]) m.window(x, h1 + 0.2, 0.024, 0.26, 0.3); });
    m.at(w / 2, 0, 0, H, m => { m.door(0.3, 0.02, 0.03, 0.62, 0.86, { c: honig }); m.window(-0.55, 0.44, 0.004, 0.26, 0.28); for (const x of [-0.6, 0.5]) m.window(x, h1 + 0.2, 0.024, 0.26, 0.3); }); m.at(0, 0, -d / 2, PI, m => { for (const x of [-1, 0, 1]) m.window(x, h1 + 0.2, 0.024, 0.28, 0.32); });
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.box(a * (w / 2), h1, b * (d / 2), 0.15, h2, 0.15, { c: tint(honig, 0.72), lay: LAY.TIMBER, skip: 'bt' }); for (const x of [-1.02, -0.2, 0.66]) { m.window(x, h1 + 0.2, d / 2 + 0.024, 0.26, 0.32, { shut: x !== -0.2, sc: lin('#5d8a4c') }); }
    // Laubengang mit Brettbruestung und Blumenkaesten
    const lz = d / 2 + 0.2; m.box(0, h1 - 0.07, lz, w + 0.1, 0.06, 0.4, { c: tint(honig, 0.9), lay: LAY.PLANKS, rotUV: true, skip: '-' }); for (const x of [-1.5, -0.62, 0.22, 1.5]) m.beam(x, h1 - 0.4, d / 2, x, h1 - 0.08, d / 2 + 0.34, 0.07, { c: tint(honig, 0.7) }); for (let i = 0; i < 20; i++) m.box(-w / 2 + 0.06 + i * (w - 0.12) / 19, h1 - 0.01, d / 2 + 0.375, 0.115, 0.27, 0.022, { c: tint(honig, i % 2 ? 1.06 : 0.92), lay: LAY.PLANKS, skip: 'b' }); m.beam(-w / 2 - 0.06, h1 + 0.28, d / 2 + 0.375, w / 2 + 0.06, h1 + 0.28, d / 2 + 0.375, 0.06, { c: tint(honig, 0.72) }); for (const x of [-w / 2, w / 2, 0.18]) m.box(x, h1, d / 2 + 0.36, 0.075, h2 + 0.1, 0.075, { c: tint(honig, 0.72), lay: LAY.TIMBER, skip: 'bt' });
    for (const [a, l] of [[-0.78, 1.2], [0.86, 1.0]]) { m.box(a, h1 + 0.18, d / 2 + 0.44, l, 0.1, 0.1, { c: tint(honig, 0.66), lay: LAY.PLANKS, skip: '-' }); const n = Math.round(l / 0.115); for (let i = 0; i < n; i++) { const x = a - l / 2 + l * (i + 0.5) / n; m.blob(x, h1 + 0.28, d / 2 + 0.45, 0.066, { c: C.green, lay: LAY.LEAF, nu: 5, nv: 3 }); m.blob(x + 0.02, h1 + 0.325, d / 2 + 0.475, 0.045, { c: i % 4 === 3 ? C.fl[2] : i % 4 === 1 ? C.fl[3] : rot, nu: 5, nv: 3, noise: 0.2 }); } }
    // Giebel, flaches Legschindeldach, Glockentuermchen
    for (const s of [-1, 1]) m.at(0, y2, s * (d / 2 + 0.02), s > 0 ? 0 : PI, m => { const D = { c: tint(honig, 0.72) }; face(m, [[-hd, 0, 0], [hd, 0, 0], [0, rh, 0]], { c: honig, lay: LAY.PLANKS }); m.beam(-hd + 0.06, 0.05, 0.02, hd - 0.06, 0.05, 0.02, 0.1, D); m.beam(0, 0.05, 0.016, 0, rh - 0.08, 0.016, 0.09, D); for (const q of [-1, 1]) { m.beam(q * 0.82, 0.06, 0.012, q * 0.82, rh * 0.46, 0.012, 0.08, D); m.beam(q * 0.42, 0.06, 0.008, q * 0.42, rh * 0.7, 0.008, 0.07, D); m.window(q * 0.2, 0.14, 0.004, 0.18, 0.24, { cross: false }); } });
    quer(m, 0, y2, 0, m => legdach(m, 0, 0, 0, d, w, rh, { c: [lin('#a08f78'), P.woodGrey, P.shingle][v % 3], ov: 0.3, og: 0.34, rows: [0.3, 0.62, 0.95] })); m.chimney(-0.7, y2 + 0.32, -0.5, 0.72, { t: 0.3, c: P.white, lay: LAY.PLASTER });
    m.at(0, y2 + rh + 0.06, d / 2 - 0.35, 0, m => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(a * 0.12, 0, b * 0.12, 0.045, 0.38, 0.045, { c: tint(honig, 0.72), lay: LAY.TIMBER, skip: 'bt' }); m.box(0, 0, 0, 0.32, 0.05, 0.32, { ...S.oak }); m.hip(0, 0.37, 0, 0.3, 0.3, 0.32, { c: P.shingle, lay: LAY.SHINGLE, ov: 0.09 }); m.cyl(0, 0.14, 0, 0.085, 0.045, 0.13, 8, { ...S.gold, bottom: true }); m.beam(0, 0.26, 0, 0, 0.37, 0, 0.02, S.iron); });
  });
  // Kaesekessel am Galgen unter kleinem Schutzdach
  m.at(0.95, 0, -1.62, 0, m => { for (const [x, z, hh] of [[-0.56, -0.56, 1.52], [0.6, -0.56, 1.52]]) m.box(x, 0, z, 0.1, hh, 0.1, { ...S.oakL, skip: 'b' }); for (const x of [-0.56, 0.6]) m.beam(x, 0.95, -0.56, x, 1.42, -0.02, 0.06, S.oakL); pult(m, 0.02, 1.36, -0.3, 1.2, 0.66, 0.24, { c: P.woodGrey, lay: LAY.SHINGLE, ov: 0.1 }); for (let i = 0; i < 9; i++) { const a = i * 2 * PI / 9; fels(m, cos(a) * 0.36, 0.05, sin(a) * 0.36, 0.09, P.stoneDark, { nu: 5, nv: 3 }); } m.cyl(0, 0, 0, 0.3, 0.26, 0.05, 9, { c: C.coalD }); /* die Glut darauf zeichnet js/render/werkstueck-hof.js */ m.cyl(0, 0.17, 0, 0.2, 0.33, 0.12, 12, { c: tint(C.copper, 0.75), lay: LAY.METAL, skip: 't', bottom: true }); m.cyl(0, 0.29, 0, 0.33, 0.34, 0.18, 12, { c: C.copper, lay: LAY.METAL, topO: { c: tint(C.copper, 1.2) } }); disc(m, 0.475, 0.3, 12, { c: C.milk, noAO: true }); for (const s of [-1, 1]) m.beam(s * 0.33, 0.47, 0, 0, 0.86, 0, 0.02, S.iron); m.beam(0, 0.84, 0, 0, 1.2, 0, 0.022, S.iron); m.beam(0, 1.2, -0.6, 0, 1.2, 0.1, 0.07, S.oakL); m.beam(-0.6, 1.14, -0.56, 0.64, 1.14, -0.56, 0.08, S.oakL); m.anchor('fire', 0, 0.05, 0, { s: 0.6, kind: 'kesselfeuer', h: 0.12, r: 0.39 }); m.anchor('steam', 0, 0.6, 0, { s: 0.8 }); });
  // Kaesebord mit Laiben, Salzfass, Milchbutten
  m.at(2.42, 0, -1.98, 0, m => { const w = 1.34; for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) m.box(s * w / 2, 0, z, 0.07, 1.3, 0.07, { ...S.oakL, skip: 'b' }); for (let j = 0; j < 3; j++) { const y = 0.2 + j * 0.36; m.box(0, y, 0, w, 0.04, 0.46, { c: C.pale, lay: LAY.PLANKS, rotUV: true, skip: '-' }); if (j !== 1) for (let i = 0; i < 4; i++) cheese(m, -0.48 + i * 0.32, y + 0.04, 0.02, 0.155, 0.14, { c: pick([lin('#e3b044'), lin('#d9a03a'), lin('#efc766')], i + j), cut: j === 1 && i === 2 ? 0.9 : 0, a0: 0.9 }); } pult(m, 0, 1.3, 0, w + 0.1, 0.5, 0.18, { c: P.woodGrey, lay: LAY.SHINGLE, ov: 0.1 }); });
  bank(m, 0.42, -2.9, 1.0, 0, { h: 0.3 }); for (const [x, h] of [[0.12, 0.3], [0.42, 0.34], [0.72, 0.28]]) { m.cyl(x, 0.3, -2.9, 0.1, 0.075, h, 8, { c: C.pale, lay: LAY.PLANKS, topO: { c: C.milk } }); for (const y of [0.35, 0.3 + h - 0.07]) m.cyl(x, y, -2.9, 0.1, 0.096, 0.03, 8, { c: C.hideD, lay: LAY.WICKER, skip: 't' }); } eimer(m, 0.92, 0, -2.52, 0.1, { fill: C.milk });
  // Brunnentrog mit Holzrohr, Heuhaufen, Ahorn
  m.at(-3.62, 0, 1.12, H, m => { trog(m, 0, 0, 1.3, 0, { h: 0.26, w: 0.36 }); m.box(0.72, 0, -0.07, 0.13, 0.72, 0.13, { ...S.oakL, taper: 0.01 }); m.beam(0.72, 0.6, -0.05, 0.4, 0.56, 0, 0.05, S.oakL); m.beam(0.4, 0.55, 0, 0.36, 0.28, 0, 0.03, { c: lin('#cfe6ee'), open: true }); }); 
  laub(m, 3.34, -2.62, 1.3, [[0, 2.0, 0, 0.6], [0.3, 1.7, 0.26, 0.42], [-0.42, 1.76, 0.2, 0.42], [0.26, 1.8, -0.4, 0.42], [-0.2, 1.9, -0.36, 0.44], [0.04, 2.46, 0.02, 0.4]], [P.leaf, lin('#78a03e'), lin('#558236')], { r: 0.13 }); heu(m, 1.78, -2.96, 0.32, 0.52);
  for (let i = 0; i < 16; i++) { const x = -3.4 + 6.8 * m.rnd(), z = 0.3 + 2.6 * m.rnd(); if (i % 4) blume(m, x, z, 0.13 + 0.06 * m.rnd(), pick([C.fl[1], C.fl[2], C.fl[1], C.fl[4]], i), { r: 0.026 }); else busch(m, x, 0.02, z, 0.09, C.grassD, { nu: 5, nv: 3 }); } // Wiesenblumen
  // Weidezaun mit Gatter
  zaun(m, [[-0.72, 3.42], [-3.92, 3.42], [-3.92, -0.32]], { h: 0.5, step: 1.05 }); zaun(m, [[1.72, 3.42], [3.92, 3.42], [3.92, -3.42], [0.1, -3.42]], { h: 0.5, step: 1.05 }); for (const [x, a] of [[-0.72, PI - 0.07], [1.72, 0.07]]) m.at(x, 0, 3.31, a, m => { for (const y of [0.16, 0.34, 0.5]) m.beam(0.05, y, 0, 0.98, y, 0, 0.045, { c: C.rail }); m.beam(0.08, 0.12, 0, 0.95, 0.52, 0, 0.04, { c: C.rail }); for (const x of [0.06, 0.96]) m.beam(x, 0.08, 0, x, 0.56, 0, 0.05, { c: C.fence }); });
  for (const x of [-0.72, 1.72]) { m.box(x, 0, 3.42, 0.13, 0.84, 0.13, S.oakL); m.box(x, 0.84, 3.42, 0.17, 0.05, 0.17, { ...S.oak, taper: 0.04 }); } wimpel(m, 1.72, 0.88, 3.42, 0.55, 0.28, { pole: 0.9 }); saum(m, -3.76, 3.16, -1.9, 3.18, [C.fl[1], C.fl[2], C.fl[4]], { step: 0.4 }); saum(m, 2.9, 3.18, 3.7, 3.18, [C.fl[1], C.fl[2]], { step: 0.4 }); saum(m, 3.74, 3.0, 3.74, -0.6, [C.fl[4], C.fl[1]], { step: 0.4 });
}

// Schweinehof: niedriger Stall mit altem Strohdach und Rundbogenloechern, Suhle, Trog, Eiche; Auslauf davor
function piggery(m, v) {
  const cx = -1.52, cz = -1.62, w = 2.6, d = 1.4, h = 1.04, rh = 1.0, wand = [lin('#e0a88c'), lin('#dcbf92'), lin('#d9d0ba')][v % 3], T = { c: P.oak }, stroh2 = lin('#a8905c');
  platte(m, rauh(m, -2.86, -0.6, 2.86, 2.32, 0.1), lin('#927350'), { y: 0.012 }); fleck(m, 1.5, 1.2, 1.0, 0.72, C.mud, { y: 0.018, n: 13 }); flat(m, round(m, 1.6, 1.22, 0.66, 0.44, 12, 0.12), 0.026, { c: lin('#5a4634'), lay: LAY.METAL, noAO: true }); fleck(m, -1.6, 0.9, 0.7, 0.46, C.mud, { y: 0.018 }); fleck(m, 1.1, -1.4, 0.9, 0.8, C.path, { y: 0.017 }); fleck(m, -1.5, -0.6, 1.1, 0.3, tint(C.straw, 0.86), { y: 0.022, lay: LAY.STRAW, j: 0.22 });
  m.at(cx, 0, cz, 0, m => {
    m.box(0, 0, 0, w + 0.08, 0.26, d + 0.08, S.rubD); m.box(0, 0.26, 0, w, h - 0.26, d, { c: wand, lay: LAY.PLASTER, skip: 'bt' });
    // krummes Fachwerk von Hand
    const Z = d / 2 + 0.02; for (const s of [-1, 1]) { m.beam(-w / 2 - 0.03, 0.3, s * Z, w / 2 + 0.03, 0.28, s * Z, 0.09, T); m.beam(-w / 2 - 0.03, h - 0.05, s * Z, w / 2 + 0.03, h - 0.04, s * Z, 0.1, T); for (const [x, q] of [[-1.26, 0.02], [-0.46, -0.05], [0.42, 0.04], [1.26, -0.02]]) m.beam(x, 0.24, s * (Z - 0.004), x + q, h, s * (Z - 0.004), 0.095, T); } for (const s of [-1, 1]) { const X = s * (w / 2 + 0.02); m.beam(X, h - 0.05, -d / 2, X, h - 0.05, d / 2, 0.1, T); for (const z of [-0.66, 0.02, 0.66]) m.beam(X, 0.24, z, X, h, z + 0.02, 0.09, T); m.beam(X - s * 0.006, 0.34, -0.6, X - s * 0.006, h - 0.1, -0.04, 0.07, T); }
    // drei Rundbogenloecher fuer die Schweine, dazu eine Menschentuer
    for (const x of [-0.86, -0.02]) { m.door(x, 0.0, d / 2 + 0.03, 0.42, 0.5, { arch: true, c: lin('#241a14'), sc: P.stoneCap }); m.quad(V(x - 0.2, 0.012, d / 2 + 0.054), V(x + 0.2, 0.012, d / 2 + 0.054), V(x + 0.19, 0.1, d / 2 + 0.05), V(x - 0.19, 0.1, d / 2 + 0.05), { c: C.straw, lay: LAY.STRAW }); } m.door(0.84, 0.02, d / 2 + 0.03, 0.44, 0.8, { c: lin('#7f9a6a') });
    m.at(w / 2, 0, 0, H, m => m.window(0.32, 0.46, 0.006, 0.26, 0.26)); m.at(-w / 2, 0, 0, -H, m => m.window(0.32, 0.46, 0.006, 0.26, 0.26));
    stroh(m, 0, h, 0, w, d, rh, { c: stroh2, ov: 0.16, og: 0.16, f: 0.42, th: 0.17, sag: 0.08, wall: { c: wand, lay: LAY.PLASTER } }); for (const [s, x, z, r] of [[1, -0.7, 0.5, 0.26], [1, 0.5, 0.78, 0.2], [-1, 0.2, 0.55, 0.3], [-1, -0.6, 0.8, 0.22]]) aufDach(m, 0, h, 0, d / 2, rh, s, m => moos(m, x, 0.215, z, r, C.moosDach));
    m.at(0.1, h + rh + 0.13, 0, 0, m => { m.beam(0, -0.1, 0, 0, 0.3, 0, 0.026, S.iron); m.push(); m.move(0, 0.33, 0); m.scale(0.13, 0.085, 0.03); m.blob(0, 0, 0, 1, { ...S.gold, nu: 8, nv: 5, noise: 0 }); m.pop(); ball(m, 0.13, 0.35, 0, 0.05, P.gold, { lay: LAY.METAL }); m.box(0.18, 0.33, 0, 0.03, 0.035, 0.03, S.gold); for (const x of [-0.07, 0.07]) m.box(x, 0.23, 0, 0.022, 0.05, 0.022, S.gold); m.beam(-0.13, 0.35, 0, -0.18, 0.4, 0, 0.014, S.gold); });
  });
  // Futterkueche: Troege, Ruebenkiste, Kuebel
  trog(m, 0.94, -0.42, 1.36, 0, { h: 0.2, w: 0.3, fill: lin('#5b4a34') }); /* was darin ist, zeichnet js/render/werkstueck-hof.js */ trog(m, -2.16, 2.0, 1.1, 0, { h: 0.16, w: 0.28, c: P.woodGrey }); m.anchor('flies', 1.6, 0.05, 1.2, { s: 0.8 });
  bin(m, 0.42, 0, -2.0, 0.6, 0.34, 0.5, { fill: 0.7, in: C.soilD }); for (let i = 0; i < 9; i++) spindle(m, 0.24 + (i % 3) * 0.17, 0.27, -2.14 + Math.floor(i / 3) * 0.14, 0.22 + (i % 3) * 0.17, 0.46, -2.12 + Math.floor(i / 3) * 0.14, 0.075, 0.6, 5, { c: pick([lin('#d9743a'), lin('#c8567a'), lin('#e8d8b8')], i) }); cask(m, 1.02, 0, -2.06, 0.2, 0.48, { topO: { c: lin('#b98f5a'), lay: LAY.PLAIN } }); geraet(m, 0.02, -1.0, H, 'gabel', 0.76);
  // Eiche mit Eicheln
  laub(m, 2.26, -1.66, 1.05, [[0, 1.75, 0, 0.56], [0.24, 1.42, 0.3, 0.4], [-0.44, 1.46, 0.2, 0.42], [0.2, 1.5, -0.4, 0.4], [-0.3, 1.6, -0.34, 0.4], [0.06, 2.12, 0.04, 0.36]], [lin('#5f7f34'), lin('#6f8f3c'), lin('#4f6f2e')], { r: 0.17 }); for (let i = 0; i < 9; i++) ball(m, 1.7 + 1.0 * m.rnd(), 0.03, -1.3 + 0.6 * m.rnd(), 0.034, lin('#b8803e'));
  // Bohlenzaun mit Gatter
  const boh = { h: 0.44, step: 0.8, rails: [0.24, 0.55, 0.86], rc: lin('#a98a62') }; zaun(m, [[-0.44, 2.42], [-2.92, 2.42], [-2.92, -0.4]], boh); zaun(m, [[1.44, 2.42], [2.92, 2.42], [2.92, -0.36], [1.8, -0.36]], boh); for (const [x, a] of [[-0.44, PI - 0.08], [1.44, 0.08]]) m.at(x, 0, 2.31, a, m => { for (const y of [0.1, 0.24, 0.38]) m.beam(0.04, y, 0, 0.84, y, 0, 0.05, { c: C.rail }); m.beam(0.06, 0.08, 0.02, 0.82, 0.4, 0.02, 0.04, { c: C.rail }); }); for (const x of [-0.44, 1.44]) { m.box(x, 0, 2.42, 0.12, 0.7, 0.12, S.oakL); } wimpel(m, 1.44, 0.7, 2.42, 0.46, 0.25, { pole: 0.8 });
}

export const MODELS = alsBau({
  stock: { variants: 2, make: stock }, woodcutter: { variants: 3, make: woodcutter }, forester: { variants: 3, make: forester }, oxpost: { variants: 3, make: oxpost }, hunter: { variants: 3, make: hunter }, fisher: { variants: 3, make: fisher },
  quarry: { variants: 1, make: quarry, parts: hubwerk(KRAN, 'crane', tretrad, kalkblock) },
  ironmine: { variants: 2, make: ironmine, parts: hubwerk(HASPEL, 'winch', haspel, erzkuebel) },
  pitchery: { variants: 1, make: pitchery }, market: { variants: 1, make: market },
  granary: { variants: 3, make: granary }, bakery: { variants: 3, make: bakery, parts: [portal('bakery', false, { c: C.redOak, gold: false })] }, brewery: { variants: 3, make: brewery },
  inn: { variants: 3, make: inn, parts: [
    { name: 'zapffass', when: 'schank', make: zapffass },
    { name: 'schaum', when: 'schank', make: schaum },
    portal('inn', false, { c: C.greenD, gold: false }),
  ] },
  orchard: { variants: 3, make: orchard }, cabbage: { variants: 3, make: cabbage }, wheat: { variants: 3, make: wheat }, hopyard: { variants: 3, make: hopyard }, dairy: { variants: 3, make: (m, v) => { markEntrance(m, v, 0, 'dairy'); dairy(m, v); }, parts: [portal('dairy', false, { c: C.redOak, gold: false })] }, piggery: { variants: 3, make: piggery },
  mill: { variants: 3, make: mill, parts: [{ name: 'sails', make: fluegel, axis: 'z', speed: 0.8, when: 'wind' }] },
});
