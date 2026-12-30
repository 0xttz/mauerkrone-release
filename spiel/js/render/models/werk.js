// Paket B: Werkstaetten, Hof und Militaer. Ursprung = Mitte der Grundflaeche auf Bodenhoehe, Tuer nach +z.
import { LAY, lin, alsBau } from '../kit.js';
import { P } from '../palette.js';
import { SCHMIEDE, KELTER, GERBER, WEBEREI, BOGNER, SCHAEFTER, KERZEN, HARNISCH } from '../../data/gewerke-handwerk.js';
import { rauchschale } from './rauchschale.js';
import { LAY_SCALE } from '../textures.js';
import { hash2 } from '../../core/rng.js';
import { Vector3 } from '../../../lib/three.webgpu.js';

// Achtung Baukasten: box({ skip: '' }) laesst den Boden trotzdem weg ('' ist falsy). Fuer alle sechs Seiten steht hier skip: '-'.
const PI = Math.PI, vec = (x, y, z) => new Vector3(x, y, z), cos = Math.cos, sin = Math.sin;
// zusaetzliche Farben dieses Pakets
const C = {
  steel: lin('#b4bcc8'), mail: lin('#8b929e'), brick: lin('#b0603f'), coal: lin('#2b2a30'), water: lin('#5b8fa3'), wine: lin('#7a2342'), grape: lin('#5d3a7c'), grapeG: lin('#a3b451'),
  weld: lin('#e6b73f'), madder: lin('#bf3c2f'), woad: lin('#3f74b0'), green: lin('#64964a'), violet: lin('#8454a0'), orange: lin('#de7f35'), rose: lin('#e2677c'), pink: lin('#f0a3b0'), sand: lin('#dcc692'),
  oakRed: lin('#54402f'), wax: lin('#f0c95c'), waxW: lin('#f6edd6'), honey: lin('#d99a2b'), clay: lin('#c0714a'), skin: lin('#c99a6b'), skinD: lin('#7b4a2c'), skinP: lin('#e0cdaa'), bread: lin('#c98a45'), chalk: lin('#efe9dc'),
};
// haeufige Werkstoffe
const S = {
  rub: { c: P.rubble, lay: LAY.RUBBLE }, rubD: { c: P.stoneDark, lay: LAY.RUBBLE }, ash: { c: P.stone, lay: LAY.ASHLAR }, ashW: { c: P.stoneWarm, lay: LAY.ASHLAR }, ashD: { c: P.stoneDark, lay: LAY.ASHLAR }, cap: { c: P.stoneCap, lay: LAY.PLAIN }, plain: { c: P.stone, lay: LAY.PLAIN },
  plk: { c: P.wood, lay: LAY.PLANKS }, plkP: { c: P.woodPale, lay: LAY.PLANKS }, plkG: { c: P.woodGrey, lay: LAY.PLANKS }, oak: { c: P.oak, lay: LAY.TIMBER }, oakL: { c: P.oakLight, lay: LAY.TIMBER }, pale: { c: P.woodPale, lay: LAY.TIMBER }, grey: { c: P.woodGrey, lay: LAY.TIMBER },
  iron: { c: P.iron, lay: LAY.METAL }, steel: { c: C.steel, lay: LAY.METAL }, gold: { c: lin('#8a7444'), lay: LAY.METAL }, brick: { c: C.brick, lay: LAY.BRICK }, straw: { c: P.hay, lay: LAY.STRAW }, coal: { c: C.coal, lay: LAY.ROCK }, ember: { c: lin('#8c3204'), lay: LAY.EMBER }, hot: { c: lin('#d4680c'), lay: LAY.EMBER }, flame: { c: lin('#ffab3d'), lay: LAY.EMBER },
  team: { c: P.white, lay: LAY.CLOTH, team: 1, noAO: true }, white: { c: P.cloth, lay: LAY.CLOTH, noAO: true }, cobble: { c: P.stoneDark, lay: LAY.COBBLE, noAO: true }, soil: { c: P.dirt, lay: LAY.SOIL, noAO: true },
};
const pick = (a, i) => a[((i % a.length) + a.length) % a.length];

// ---------- Grundformen ----------
// Drehkoerper um Y. Profil [[r,y],…] aufwaerts = Aussenhaut, danach einwaerts/abwaerts = Rand und Innenhaut. o.col(i,k) faerbt Felder, o.gap(i,k) laesst sie weg
function lathe(m, x, y, z, prof, seg, o = {}) {
  const s = 1 / LAY_SCALE[o.lay || 0], a0 = o.a0 ?? 0, a1 = o.a1 ?? a0 + PI * 2, rm = Math.max(...prof.map(p => p[0])), u0 = m.rnd(), N = [];
  for (let k = 0; k + 1 < prof.length; k++) { const dr = prof[k + 1][0] - prof[k][0], dy = prof[k + 1][1] - prof[k][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l, -dr / l]); }
  const nAt = (k, e) => { const a = N[k], b = N[k + e]; if (!o.smooth || !b || a[0] * b[0] + a[1] * b[1] < 0.2) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
  let v = 0;
  for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], L = Math.hypot(r1 - r0, y1 - y0) * s, n0 = nAt(k, -1), n1 = nAt(k, 1);
    for (let i = 0; i < seg; i++) {
      if (o.gap && o.gap(i, k)) continue; const p = a0 + (a1 - a0) * i / seg, q = a0 + (a1 - a0) * (i + 1) / seg, h = (p + q) / 2, oo = o.col ? { ...o, ...o.col(i, k) } : o, ua = u0 + p * rm * s, ub = u0 + q * rm * s;
      const A = (t, r, yy) => vec(x + cos(t) * r, y + yy, z + sin(t) * r), n = (t, w) => { if (o.flat) t = h; return vec(cos(t) * w[0], w[1], sin(t) * w[0]); };
      if (r0 > 1e-4) m.tri(A(q, r0, y0), A(p, r0, y0), A(p, r1, y1), [ub, v], [ua, v], [ua, v + L], oo, n(q, n0), n(p, n0), n(p, n1));
      if (r1 > 1e-4) m.tri(A(q, r0, y0), A(p, r1, y1), A(q, r1, y1), [ub, v], [ua, v + L], [ub, v + L], oo, n(q, n0), n(p, n1), n(q, n1));
    }
    v += L;
  }
}
// Scheibe nach +z
const disc = (m, x, y, z, r, seg, o) => { for (let i = 0; i < seg; i++) { const a = 2 * PI * i / seg, b = 2 * PI * (i + 1) / seg; m.tri3(vec(x, y, z), vec(x + cos(a) * r, y + sin(a) * r, z), vec(x + cos(b) * r, y + sin(b) * r, z), o); } };
// liegende Flaeche (Wasserspiegel, Belag)
const flat = (m, x, y, z, w, d, o) => m.quad(vec(x - w / 2, y, z + d / 2), vec(x + w / 2, y, z + d / 2), vec(x + w / 2, y, z - d / 2), vec(x - w / 2, y, z - d / 2), { noAO: true, ...o });
// Waende mit Dicke t auf den Seiten n,e,s,w: fuer offene Raeume, in die man hineinsieht
function room(m, x, z, w, d, h, sides, o, t = 0.16, y = 0) {
  const a = sides.includes('n') ? t : 0, b = sides.includes('s') ? t : 0, zz = z + (a - b) / 2, dd = d - a - b;
  if (a) m.box(x, y, z - d / 2 + t / 2, w, h, t, o); if (b) m.box(x, y, z + d / 2 - t / 2, w, h, t, o);
  if (sides.includes('w')) m.box(x - w / 2 + t / 2, y, zz, t, h, dd, { ...o, skip: 'b' + (a ? 'n' : '') + (b ? 's' : '') }); if (sides.includes('e')) m.box(x + w / 2 - t / 2, y, zz, t, h, dd, { ...o, skip: 'b' + (a ? 'n' : '') + (b ? 's' : '') });
}
// massives Giebeldreieck in der xy-Ebene, Dicke t
const gableTri = (m, w, h, t, o) => { m.tri3(vec(-w / 2, 0, t / 2), vec(w / 2, 0, t / 2), vec(0, h, t / 2), o); m.tri3(vec(w / 2, 0, -t / 2), vec(-w / 2, 0, -t / 2), vec(0, h, -t / 2), o); };
// Dieselbe Seite als Blockbau (Prussen, Litauen): nur Fenster und Tueren aus dem Feldplan, sonst liegende Staemme
function blockseite(m, s, len, h, o, quer) {
  const b = len / Math.max(1, s.length), loch = []; [...s].forEach((k, i) => { const c = -len / 2 + b * (i + 0.5); if ('wWB'.includes(k)) { const ww = Math.min(0.34, b - 0.24), wy = h * 0.4, wh = Math.min(0.42, h * 0.42); loch.push([c - ww / 2 - 0.05, c + ww / 2 + 0.05, wy - 0.05, wy + wh + 0.05]); m.window(c, wy, 0.008, ww, wh, {}); } if (k === 'd') { const tw = Math.min(0.5, b - 0.14), th = Math.min(0.96, h - 0.08); loch.push([c - tw / 2 - 0.05, c + tw / 2 + 0.05, 0, th + 0.06]); m.door(c, 0, 0.012, tw, th, o.door || {}); } });
  m.blockwand(len, h, loch, { quer });
}
// Fachwerkgeschoss mit Feldplan je Seite (von links nach rechts, von aussen gesehen): '/' '\\' Streben, 'x' Andreaskreuz unten, 'w' Fenster, 'W' mit Laeden in Herrschaftsfarbe, 'B' dazu Blumen, 'd' Tuer, '-' Riegel, '.' frei
function frame(m, x, y, z, w, h, d, plan, o = {}) {
  const T = { c: o.tc || P.oak, open: true, wand: true }, t = o.t || 0.09, e = 0.024, blk = m.bw?.block; m.box(x, blk ? y - 0.05 : y, z, w, blk ? h + 0.05 : h, d, blk ? { c: m.bw.wand.bauer.c.map(v => v * 0.4), lay: LAY.TIMBER, skip: 't' } : { c: o.c || P.plaster, lay: o.lay ?? LAY.PLASTER, skip: 'bt' });
  const side = (cx, cz, len, ry, s) => s != null && m.at(cx, y, cz, ry, m => {
    const n = Math.max(1, s.length), b = len / n, hl = len / 2; if (blk) { blockseite(m, s, len, h, o, cz === z); return; } m.beam(-hl - 0.02, t / 2, e, hl + 0.02, t / 2, e, t, { ...T, open: false }); m.beam(-hl - 0.02, h - t / 2 - 0.055, e, hl + 0.02, h - t / 2 - 0.055, e, t, { ...T, open: false }); for (let i = 0; i <= n; i++) m.beam(-hl + b * i, t * 0.5, e, -hl + b * i, h - t * 0.5, e, t, T);
    [...s].forEach((k, i) => {
      const a = -hl + b * i + t * 0.4, q = a + b - t * 0.8, c = (a + q) / 2, lo = t * 0.9, hi = h - t * 0.9 - 0.05, my = h * 0.48, ww = Math.min(0.34, b - 0.24), wy = h * 0.4, wh = Math.min(0.42, h * 0.42);
      if (k === '/') m.beam(a, lo, e - 0.006, q, hi, e - 0.006, t * 0.85, T); else if (k === '\\') m.beam(q, lo, e - 0.006, a, hi, e - 0.006, t * 0.85, T); else if (k === 'x') { m.beam(a, lo, e - 0.008, q, my, e - 0.008, t * 0.75, T); m.beam(q, lo, e - 0.012, a, my, e - 0.012, t * 0.75, T); }
      if ('x-/\\'.includes(k)) m.beam(a, my, e - 0.003, q, my, e - 0.003, t * 0.8, T);
      if ('wWB'.includes(k)) { m.beam(a, wy - 0.07, e - 0.003, q, wy - 0.07, e - 0.003, t * 0.8, T); m.window(c, wy, 0.008, ww, wh, k === 'w' ? {} : { shut: b > 0.62, sc: P.white, team: 0.9, sill: k === 'B' }); }
      if (k === 'd') m.door(c, 0, 0.012, Math.min(0.5, b - 0.14), Math.min(0.96, h - 0.08), o.door || {});
    });
  });
  side(x, z + d / 2, w, 0, plan.s); side(x, z - d / 2, w, PI, plan.n); side(x + w / 2, z, d, PI / 2, plan.e); side(x - w / 2, z, d, -PI / 2, plan.w);
}
// Fachwerkgiebel, sichtbar nach +z; hd = halbe Breite, h = Firsthoehe
function gableTF(m, hd, h, wall, o = {}) {
  const T = { c: o.tc || P.oak }, e = 0.025, k = o.k ?? 0.45, x1 = hd * (1 - k); if (m.bw?.block) { m.tri3(vec(-hd, 0, 0), vec(hd, 0, 0), vec(0, h, 0), { c: P.woodGrey, lay: LAY.PLANKS }); m.beam(-hd + 0.05, 0.05, e, hd - 0.05, 0.05, e, 0.1, T); return; }
  m.tri3(vec(-hd, 0, 0), vec(hd, 0, 0), vec(0, h, 0), { c: wall, lay: o.lay ?? LAY.PLASTER });
  m.beam(-hd + 0.05, 0.05, e, hd - 0.05, 0.05, e, 0.1, T); m.beam(-x1 + 0.03, h * k, e, x1 - 0.03, h * k, e, 0.085, T); m.beam(0, 0.1, e, 0, h - 0.12, e, 0.09, T);
  for (const s of [-1, 1]) { m.beam(s * hd * 0.52, 0.09, e, s * x1 * 0.34, h * k - 0.03, e, 0.075, T); if (o.win !== false) m.window(s * hd * 0.25, 0.17, 0.008, 0.17, Math.min(0.28, h * k - 0.26), { cross: false }); }
}
// Treppengiebel in der xy-Ebene (n Stufen), hw = halbe Wandbreite, h = Firsthoehe
function stepGable(m, hw, h, n, t, o, cap) {
  if (m.bw?.block) { gableTri(m, hw * 2, h, t * 0.9, { c: P.woodGrey, lay: LAY.PLANKS }); for (const s of [-1, 1]) m.beam(s * hw, 0, 0, 0, h + 0.03, 0, t, { c: P.oak }); return; } // Holzgiebel mit Ortgangbrettern
  gableTri(m, hw * 2, h, t * 0.9, o); const bw = hw / n;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = s * (hw - bw * (i + 0.5)), y = h * i / n - 0.12; m.box(x, y, 0, bw + 0.02, h / n + 0.32, t, { ...o, skip: 'b' }); m.box(x, y + h / n + 0.32, 0, bw + 0.07, 0.05, t + 0.06, cap || S.cap); }
  m.box(0, h - 0.2, 0, bw * 1.1, 0.5, t + 0.01, { ...o, skip: 'b' }); m.box(0, h + 0.3, 0, bw * 1.1 + 0.06, 0.05, t + 0.07, cap || S.cap);
}
// Krueppelwalmdach: First entlang x (axis 'z' dreht), f = Hoehenanteil, ab dem der Walm beginnt. Giebelflaeche darunter in o.wall
function halfHip(m, x, y, z, w, d, h, o = {}) {
  if (o.axis === 'z') { m.at(x, y, z, PI / 2, m => halfHip(m, 0, 0, 0, d, w, h, { ...o, axis: 'x' })); return; }
  const ov = o.ov ?? 0.22, og = o.og ?? 0.16, th = o.th ?? 0.09, hd = d / 2, k = h / hd, f = o.f ?? 0.5, X = w / 2 + og, zs = hd + ov, ey = -ov * k, yc = h * f, zc = hd * (1 - f), r = zc * (o.hs ?? 0.85), R = { c: o.c, lay: o.lay }, E = { c: o.edge || P.oak, lay: LAY.TIMBER }, U = { ...E, ao: 0.5 }, sc = 1 / LAY_SCALE[o.lay || 0];
  m.at(x, y, z, 0, m => {
    for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, m => {
      const L = Math.hypot(yc - ey, zs - zc) * sc, u0 = m.rnd();
      m.quad(vec(-X, ey + th, zs), vec(X, ey + th, zs), vec(X, yc + th, zc), vec(-X, yc + th, zc), { ...R, u0 }); m.quad(vec(-X, yc + th, zc), vec(X, yc + th, zc), vec(X - r, h + th, 0), vec(-X + r, h + th, 0), { ...R, u0, v0: L });
      m.quad(vec(X, ey, zs), vec(-X, ey, zs), vec(-X, yc, zc), vec(X, yc, zc), U); m.quad(vec(X, yc, zc), vec(-X, yc, zc), vec(-X + r, h, 0), vec(X - r, h, 0), U); m.quad(vec(-X, ey, zs), vec(X, ey, zs), vec(X, ey + th, zs), vec(-X, ey + th, zs), E);
      for (const q of [1, -1]) { const a = vec(q * X, ey, zs), b = vec(q * X, yc, zc), c = vec(q * X, yc + th, zc), e = vec(q * X, ey + th, zs); q > 0 ? m.quad(a, b, c, e, E) : m.quad(b, a, e, c, E); }
      m.at(0, 0, 0, PI / 2, m => { m.tri3(vec(-zc, yc + th, X), vec(zc, yc + th, X), vec(0, h + th, X - r), R); m.tri3(vec(zc, yc, X), vec(-zc, yc, X), vec(0, h, X - r), U); m.quad(vec(-zc, yc, X), vec(zc, yc, X), vec(zc, yc + th, X), vec(-zc, yc + th, X), E); if (o.wall) m.quad(vec(-hd, 0, w / 2), vec(hd, 0, w / 2), vec(zc, yc, w / 2), vec(-zc, yc, w / 2), o.wall); });
    });
    m.beam(-X + r - 0.03, h + th, 0, X - r + 0.03, h + th, 0, o.lay === LAY.THATCH ? 0.17 : 0.11, { lay: o.lay === LAY.THATCH ? LAY.THATCH : LAY.PLAIN, c: R.c.map(v => v * 0.85) });
  });
}
// Fachwerk auf der Trapezflaeche unter dem Krueppelwalm, sichtbar nach +z
function halfTF(m, hd, h, f, tc = P.oak) {
  const T = { c: tc }, e = 0.025, yc = h * f, zc = hd * (1 - f); if (m.bw?.block) m.quad(vec(-hd, 0, 0.008), vec(hd, 0, 0.008), vec(zc, yc, 0.008), vec(-zc, yc, 0.008), { c: P.woodGrey, lay: LAY.PLANKS }); m.beam(-hd + 0.05, 0.05, e, hd - 0.05, 0.05, e, 0.1, T); if (m.bw?.block) return; m.beam(-zc, yc - 0.05, e, zc, yc - 0.05, e, 0.09, T);
  for (const q of [-1, 0, 1]) m.beam(q * zc * 0.62, 0.08, e, q * zc * 0.62, yc - 0.08, e, 0.085, T); for (const s of [-1, 1]) m.beam(s * hd * 0.86, 0.08, e, s * zc * 0.66, yc - 0.1, e, 0.075, T);
}
// Pultdach (faellt nach +z) mit geschlossener Oberkante, fuer freistehende Daecher
const shed = (m, x, y, z, w, d, h, o = {}) => { m.lean(x, y, z, w, d, h, o); const hw = w / 2 + (o.ov ?? 0.15); m.beam(x - hw, y + h + 0.04, z - d / 2 - 0.012, x + hw, y + h + 0.04, z - d / 2 - 0.012, 0.1, { c: o.edge || P.oak, tw: 0.05 }); };
// Strohdach mit dickem Rand, Firstwulst und Reiterhoelzern
function thatch(m, x, y, z, w, d, h, o = {}) {
  if (o.axis === 'z') { m.at(x, y, z, PI / 2, m => thatch(m, 0, 0, 0, d, w, h, { ...o, axis: 'x' })); return; }
  const c = o.c || P.thatch, og = o.og ?? 0.18, X = w / 2 + og; m.gable(x, y, z, w, d, h, { th: 0.15, ov: 0.24, og, sag: 0.05, edge: c.map(v => v * 0.8), gable: false, ...o, c, lay: LAY.THATCH, ridge: false });
  m.at(x, y + h + 0.13, z, 0, m => { const n = Math.max(3, Math.round(X * 2 / 0.4)); m.beam(-X - 0.03, 0.02, 0, X + 0.03, 0.02, 0, 0.12, { lay: LAY.THATCH, c: c.map(v => v * 0.92), tw: 0.3 }); for (let i = 0; i < n; i++) { const p = -X + 0.12 + (2 * X - 0.24) * i / (n - 1); for (const s of [-1, 1]) m.beam(p, 0.17, s * 0.05, p, -0.12, -s * 0.24, 0.035, { c: P.oakLight, open: true }); } });
}
// flaches Legschindeldach mit Schwerstangen und Steinen
function stoneRoof(m, x, y, z, w, d, h, o = {}) {
  const ov = o.ov ?? 0.26, og = o.og ?? 0.22, hd = d / 2, k = h / hd, X = w / 2 + og; m.gable(x, y, z, w, d, h, { lay: LAY.SHINGLE, c: o.c || P.woodGrey, gable: false, ov, og, th: 0.08, sag: 0.02, ridge: false, edge: P.oakLight }); m.beam(x - X, y + h + 0.1, z, x + X, y + h + 0.1, z, 0.08, { c: P.oakLight, tw: 0.24, lay: LAY.PLANKS });
  for (const s of [-1, 1]) for (const f of [0.2, 0.66]) { const zz = z + s * (hd + ov) * (1 - f), yy = y - ov * k + 0.08 + (h + ov * k) * f + 0.03; m.beam(x - X + 0.04, yy, zz, x + X - 0.04, yy, zz, 0.06, { c: P.oakLight }); const n = Math.round(X * 2 / 0.62); for (let i = 0; i < n; i++) m.blob(x - X + 0.3 + (2 * X - 0.6) * i / (n - 1) + (m.rnd() - 0.5) * 0.2, yy + 0.03, zz - s * 0.05, 0.085 + 0.03 * m.rnd(), { c: pick([P.rock, P.stoneDark, P.rubble], i), lay: LAY.ROCK, nu: 6, nv: 3, sq: 0.7, noise: 0.2 }); }
}

// ---------- Tuch, Zelte, Fahnen ----------
const cloth = (m, a, b, c, d, o) => { const k = { lay: LAY.CLOTH, noAO: true, ...o }; m.quad(a, b, c, d, k); m.quad(c, b, a, d, { ...k, rotUV: !k.rotUV }); }; // Rueckseite mit derselben Diagonale
const clothTri = (m, a, b, c, o) => { const k = { lay: LAY.CLOTH, noAO: true, ...o }; m.tri3(a, b, c, k); m.tri3(b, a, c, k); };
// Windbewegung: 0 an der Aufhaengung y0, amp am unteren Ende
const hang = (m, y0, len, amp = 0.4) => { const t = vec(0, y0, 0).applyMatrix4(m.m).y; return p => amp * Math.min(1, Math.max(0, (t - p.y) / len)); };
// haengende Bahn: oben bei y, Breite w, Laenge len
function drape(m, x, y, z, w, len, o = {}) {
  const n = o.n || 4, sway = hang(m, y, len, o.amp ?? 0.35), u0 = m.rnd(), s = 1 / LAY_SCALE[LAY.CLOTH];
  for (let i = 0; i < n; i++) { const a = y - len * i / n, b = y - len * (i + 1) / n; cloth(m, vec(x - w / 2, b, z), vec(x + w / 2, b, z), vec(x + w / 2, a, z), vec(x - w / 2, a, z), { c: P.white, ...o, sway, u0, v0: (n - i) * len / n * s }); }
}
// Bahn a-b (unten) nach d-c (oben) in n Laengsstreifen
function stripes(m, a, b, c, d, n, cols, o = {}) { const L = (p, q, t) => p.clone().lerp(q, t); for (let i = 0; i < n; i++) cloth(m, L(a, b, i / n), L(a, b, (i + 1) / n), L(d, c, (i + 1) / n), L(d, c, i / n), { ...pick(cols, i), ...o }); }
// Zackenborte haengt von a nach b
function valance(m, a, b, n, len, cols) { const L = t => a.clone().lerp(b, t); for (let i = 0; i < n; i++) { const p = L(i / n), q = L((i + 1) / n), r = L((i + 0.5) / n), k = pick(cols, i); cloth(m, vec(p.x, p.y - len * 0.45, p.z), vec(q.x, q.y - len * 0.45, q.z), q, p, k); clothTri(m, vec(p.x, p.y - len * 0.45, p.z), vec(r.x, r.y - len, r.z), vec(q.x, q.y - len * 0.45, q.z), k); } }
// Rundzelt: Radius r, Wandhoehe hw, Dachhoehe hr, Eingang nach +z (ry dreht)
function tentRound(m, x, z, r, hw, hr, cols, o = {}) {
  const n = o.n || 12; m.at(x, 0, z, o.ry || 0, m => {
    const a0 = PI / 2 - PI / n, col = i => pick(cols, i), door = i => i === 0, K = { lay: LAY.CLOTH, noAO: true, a0 };
    lathe(m, 0, 0, 0, [[r * 1.08, 0], [r, hw]], n, { ...K, col, gap: door }); lathe(m, 0, hw, 0, [[r + 0.12, -0.05], [r * 0.52, hr * 0.44], [r * 0.12, hr * 0.9], [0, hr]], n, { ...K, col, smooth: true }); lathe(m, 0, hw, 0, [[r + 0.12, -0.16], [r + 0.12, -0.05]], n, { ...K, col: i => o.trim || pick(cols, i + 1) });
    lathe(m, 0, hw - 0.055, 0, [[0, 0], [r + 0.12, 0]], n, { c: P.dark, a0, noAO: true });
    const hx = sin(PI / n) * r, zz = cos(PI / n) * r; m.quad(vec(-hx, 0, zz - 0.05), vec(hx, 0, zz - 0.05), vec(hx, hw, zz - 0.05), vec(-hx, hw, zz - 0.05), { c: P.soot, noAO: true });
    for (const s of [-1, 1]) clothTri(m, vec(s * hx * 1.08, 0, zz * 1.09), vec(s * hx * 0.45, hw, zz + 0.03), vec(s * hx * 1.02, hw, zz + 0.015), col(s > 0 ? 1 : n - 1));
    for (let i = 0; i < 6; i++) { const a = PI / 6 + i * PI / 3 + 0.001, q = r * (o.rk || 1.42); if (o.rope === false) break; m.beam(cos(a) * (r + 0.1), hw - 0.05, sin(a) * (r + 0.1), cos(a) * q, 0.02, sin(a) * q, 0.018, { c: P.linen, open: true }); m.beam(cos(a) * q, 0, sin(a) * q, cos(a) * q * 1.03, 0.1, sin(a) * q * 1.03, 0.035, { c: P.oakLight, open: true }); }
    if (o.flag !== 0) { m.cyl(0, hw + hr - 0.05, 0, 0.025, 0.02, o.flag || 0.5, 5, S.oakL); m.flag(0.02, hw + hr + (o.flag || 0.5) - 0.05, 0, 0.5, 0.24, { pole: 0, cut: 1.2, team: o.team ?? 1 }); m.blob(0, hw + hr + (o.flag || 0.5) - 0.03, 0, 0.035, { ...S.gold, nu: 5, nv: 3, noise: 0 }); }
  });
}
// Firstzelt: Breite w (x), Laenge l (z), Hoehe h, offen nach +z
function tentRidge(m, x, z, w, l, h, cols, o = {}) {
  m.at(x, 0, z, o.ry || 0, m => {
    const n = o.n || 5, hw = w / 2, hl = l / 2; stripes(m, vec(hw, 0, hl), vec(hw, 0, -hl), vec(0, h, -hl), vec(0, h, hl), n, cols); stripes(m, vec(-hw, 0, -hl), vec(-hw, 0, hl), vec(0, h, hl), vec(0, h, -hl), n, cols.length > 1 && n % 2 === 0 ? [...cols].reverse() : cols);
    clothTri(m, vec(hw, 0, -hl), vec(-hw, 0, -hl), vec(0, h, -hl), cols[0]); for (const s of [-1, 1]) clothTri(m, vec(s * hw, 0, hl), vec(s * hw * 0.55, 0.02, hl + 0.16), vec(0, h, hl), pick(cols, 1));
    for (const e of [-1, 1]) for (const s of [-1, 1]) m.beam(s * hw * 1.02, 0, e * (hl + 0.015), -s * hw * 0.12, h * 1.12, e * (hl + 0.015), 0.04, { c: P.oakLight, open: true }); m.beam(0, h + 0.015, -hl - 0.1, 0, h + 0.015, hl + 0.1, 0.04, { c: P.oakLight });
    if (o.bed !== false) { m.box(-hw * 0.3, 0, -0.05, w * 0.36, 0.07, l * 0.72, { c: P.hay, lay: LAY.STRAW, noAO: true }); m.box(-hw * 0.3, 0.07, -0.02, w * 0.33, 0.035, l * 0.5, { ...pick(cols, 1), lay: LAY.CLOTH, noAO: true }); }
  });
}
// Schnur mit Durchhang; bunting haengt Wimpel daran
function rope(m, a, b, sag, n = 6, t = 0.016, c = P.linen) { const at = k => { const p = a.clone().lerp(b, k); p.y -= sag * 4 * k * (1 - k); return p; }; for (let i = 0; i < n; i++) { const p = at(i / n), q = at((i + 1) / n); m.beam(p.x, p.y, p.z, q.x, q.y, q.z, t, { c, open: true }); } return at; }
function bunting(m, a, b, sag, n, cols, s = 0.15) { const at = rope(m, a, b, sag, 5), sway = p => Math.max(0, Math.min(1, hash2(Math.round(p.x * 50), Math.round(p.z * 50)) * 0.2)); for (let i = 0; i < n; i++) { const p = at((i + 0.2) / n), q = at((i + 0.8) / n), r = at((i + 0.5) / n); r.y -= s; clothTri(m, r, q, p, { ...pick(cols, i), sway }); } }

// ---------- Waffen und Ruestung ----------
// Schwert, Spitze unten bei y, flach in der xy-Ebene
function sword(m, x, y, z, len = 0.72) {
  const b = y + len * 0.78, K = S.steel; m.beam(x, y + 0.07, z, x, b, z, 0.052, { ...K, tw: 0.018, open: true }); m.tri3(vec(x, y, z), vec(x + 0.026, y + 0.07, z + 0.009), vec(x - 0.026, y + 0.07, z + 0.009), K); m.tri3(vec(x, y, z), vec(x - 0.026, y + 0.07, z - 0.009), vec(x + 0.026, y + 0.07, z - 0.009), K);
  m.beam(x - 0.09, b, z, x + 0.09, b, z, 0.032, S.iron); m.beam(x, b, z, x, y + len, z, 0.032, { c: P.leather, open: true }); m.box(x, y + len - 0.01, z, 0.05, 0.05, 0.04, S.gold);
}
// Dreieckschild, Wappenseite nach +z. pat: 0 gespalten, 1 geviert, 2 voll, 3 mit hellem Haupt
function shield(m, x, y, z, w = 0.34, h = 0.44, pat = 0, o = {}) {
  if (m.bau && o.own !== false && !o.herr) return; // an Werkstaetten haengt kein Wappen, nur Handelsware und Turnier zeigen Schilde
  const q = [[0, 0.5], [0.5, 0.5], [0.5, 0.02], [0.34, -0.27], [0, -0.5], [-0.34, -0.27], [-0.5, 0.02], [-0.5, 0.5]], F = i => vec(x + q[i % 8][0] * w * 0.9, y + q[i % 8][1] * h * 0.92, z + 0.03), B = i => vec(x + q[i % 8][0] * w, y + q[i % 8][1] * h, z + 0.012), c = vec(x, y + 0.03 * h, z + 0.07), rim = { c: o.rim || P.iron, lay: LAY.METAL };
  for (let i = 0; i < 8; i++) { const rt = q[i][0] + q[(i + 1) % 8][0] > 0, up = q[i][1] + q[(i + 1) % 8][1] > 0.2, t = pat === 0 ? rt : pat === 1 ? rt !== up : pat === 2 ? true : !up; m.tri3(c, F(i + 1), F(i), t ? { c: P.white, team: o.own === false ? 0 : 1, noAO: true, ...o.a } : { c: P.white, noAO: true, ...o.b }); m.quad(F(i), F(i + 1), B(i + 1), B(i), rim); m.tri3(vec(x, y, z), B(i), B(i + 1), S.plk); }
}
// Eisenhut
const helm = (m, x, y, z, r = 0.11, c = C.steel) => lathe(m, x, y, z, [[r * 1.55, -0.025], [r, 0.02], [r * 0.92, 0.09], [r * 0.5, 0.15], [0, 0.17]], 8, { c, lay: LAY.METAL, smooth: true });
// Ruestungsstaender: Kettenhemd oder Leder, wahlweise Waffenrock in Herrschaftsfarbe
function armorStand(m, x, z, ry, o = {}) {
  m.at(x, 0, z, ry, m => {
    m.beam(-0.2, 0.03, 0, 0.2, 0.03, 0, 0.06, S.oakL); m.beam(0, 0.03, -0.18, 0, 0.03, 0.18, 0.06, S.oakL); m.beam(0, 0, 0, 0, 1.03, 0, 0.055, S.oakL); const mail = o.leather ? { c: P.leather, lay: LAY.CLOTH } : { c: C.mail, lay: LAY.METAL };
    m.push(); m.scale(1, 1, 0.74); lathe(m, 0, 0, 0, [[0.19, 0.34], [0.155, 0.54], [0.2, 0.8], [0.08, 0.92]], 8, mail); m.pop(); for (const s of [-1, 1]) m.beam(s * 0.14, 0.83, 0, s * 0.31, 0.56, 0.02, 0.105, mail);
    if (o.team) for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, m => { cloth(m, vec(-0.14, 0.26, 0.17), vec(0.14, 0.26, 0.17), vec(0.1, 0.56, 0.13), vec(-0.1, 0.56, 0.13), S.team); cloth(m, vec(-0.1, 0.56, 0.13), vec(0.1, 0.56, 0.13), vec(0.12, 0.84, 0.15), vec(-0.12, 0.84, 0.15), S.team); });
    m.blob(0, 1.01, 0, 0.088, { c: P.woodPale, lay: LAY.TIMBER, nu: 7, nv: 4, noise: 0 }); if (o.helm !== false) helm(m, 0, 1.0, 0, 0.1);
  });
}
// Speer/Pike von a nach b mit Blattspitze am Ende b
function spear(m, ax, ay, az, bx, by, bz, t = 0.028, c = P.woodPale) { const a = vec(ax, ay, az), b = vec(bx, by, bz), d = b.clone().sub(a).normalize(), e = b.clone().addScaledVector(d, 0.17); m.beam(ax, ay, az, bx, by, bz, t, { c, open: true }); m.beam(b.x, b.y, b.z, b.x + d.x * 0.1, b.y + d.y * 0.1, b.z + d.z * 0.1, 0.055, { ...S.steel, tw: 0.02 }); m.beam(b.x + d.x * 0.09, b.y + d.y * 0.09, b.z + d.z * 0.09, e.x, e.y, e.z, 0.03, { ...S.steel, tw: 0.015 }); }
// Spiesspyramide: n Spiesse zusammengestellt
const spearCone = (m, x, z, n, len, r = 0.3, c) => { for (let i = 0; i < n; i++) { const a = 2 * PI * i / n + 0.3; spear(m, x + cos(a) * r, 0, z + sin(a) * r, x - cos(a) * r * 0.16, len, z - sin(a) * r * 0.16, 0.03, c); } };
// Bogen in der xy-Ebene, Sehne nach -x, Mitte im Ursprung
function bow(m, x, y, z, len = 0.95, o = {}) { const n = 6, k = len * 0.15, at = i => { const t = i / n * 2 - 1; return [x + k * (1 - t * t), y + t * len / 2]; }; for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); m.beam(a[0], a[1], z, b[0], b[1], z, i === 2 || i === 3 ? 0.045 : 0.032, { c: o.c || lin('#b5793f'), open: true }); } if (o.string !== false) m.beam(x, y - len / 2, z, x, y + len / 2, z, 0.012, { c: P.white, open: true }); }
// Zielscheibe nach +z auf Dreibein, Mitte in Hoehe h; n Pfeile stecken darin
function target(m, x, z, ry, r = 0.4, h = 0.72, n = 4, o = {}) {
  m.at(x, 0, z, ry, m => {
    for (const s of [-1, 1]) m.beam(s * r * 0.8, 0, 0.12, s * 0.05, h + r * 1.15, -0.05, 0.055, S.oakL); m.beam(0, 0, -0.5, 0, h + r * 1.1, -0.06, 0.055, S.oakL); m.beam(-r * 0.75, h - r * 0.72, 0.03, r * 0.75, h - r * 0.72, 0.03, 0.05, S.oakL);
    m.push(); m.move(0, h, 0.02); m.rotX(PI / 2 - 0.1); m.cyl(0, 0, 0, r, r, 0.13, 14, { ...S.straw, bottom: true }); m.pop(); m.push(); m.move(0, h, 0.02); m.rotX(-0.1);
    [[1, P.white], [0.8, C.madder], [0.6, P.white], [0.4, C.woad], [0.18, C.weld]].forEach(([k, c], i) => disc(m, 0, 0, 0.136 + i * 0.006, r * 0.94 * k, 14, { c: o.team && i === 3 ? P.white : c, team: o.team && i === 3 ? 1 : 0, noAO: true }));
    for (let i = 0; i < n; i++) { const a = i * 2.4 + 0.5, q = r * (0.12 + 0.6 * hash2(i, 3, 9)), px = cos(a) * q, py = sin(a) * q; m.beam(px, py, 0.13, px + 0.03, py + 0.05, 0.46, 0.018, { c: P.woodPale, open: true }); m.beam(px + 0.025, py + 0.042, 0.4, px + 0.03, py + 0.05, 0.47, 0.055, { c: pick([P.white, C.madder], i), tw: 0.012 }); } m.pop();
  });
}
// Strohpuppe zum Ueben
function dummy(m, x, z, ry, o = {}) {
  m.at(x, 0, z, ry, m => {
    m.beam(0, 0, 0, 0, 1.0, 0, 0.07, S.oak); m.beam(-0.16, 0.03, 0, 0.16, 0.03, 0, 0.07, S.oak); m.beam(0, 0.03, -0.16, 0, 0.03, 0.16, 0.07, S.oak); lathe(m, 0, 0, 0, [[0.1, 0.36], [0.17, 0.46], [0.19, 0.68], [0.1, 0.84]], 8, { ...S.straw, noAO: true, smooth: true }); m.beam(-0.36, 0.72, 0, 0.36, 0.72, 0, 0.11, { ...S.straw, noAO: true });
    for (const s of [-1, 1]) m.beam(s * 0.27, 0.72, 0, s * 0.3, 0.72, 0, 0.125, { c: P.leather, open: true }); lathe(m, 0, 0, 0, [[0.178, 0.5], [0.186, 0.54]], 8, { c: P.leather }); m.blob(0, 0.95, 0, 0.115, { c: P.linen, lay: LAY.CLOTH, nu: 7, nv: 5, noise: 0.05, noAO: true });
    if (o.helm) helm(m, 0, 1.0, 0, 0.105, P.iron); if (o.mark !== false) for (const [r, c, z] of [[0.095, P.white, 0.185], [0.055, C.madder, 0.192]]) disc(m, 0, 0.64, z, r, 8, { c, noAO: true });
  });
}
// Waffenstaender: Bock mit aufrecht gestellten Waffen, sichtbar nach +z. kinds: 's' Spiess, 'w' Schwert, 'k' Kolben, 'a' Axt
function weaponRack(m, x, z, ry, w, kinds, o = {}) {
  m.at(x, 0, z, ry, m => {
    for (const s of [-1, 1]) { m.beam(s * w / 2, 0, -0.12, s * w / 2, 0.86, 0, 0.06, S.oak); m.beam(s * w / 2, 0, 0.16, s * w / 2, 0.86, 0, 0.06, S.oak); } m.beam(-w / 2 - 0.05, 0.8, 0, w / 2 + 0.05, 0.8, 0, 0.06, S.oakL); m.beam(-w / 2, 0.16, 0.1, w / 2, 0.16, 0.1, 0.06, S.oakL);
    [...kinds].forEach((k, i) => { const p = -w / 2 + w * (i + 0.6) / kinds.length; if (k === 's') spear(m, p, 0.05, 0.2, p + 0.02, 1.35, -0.06, 0.026); else m.push(), m.move(p, 0.14, 0.14), m.rotX(-0.12), k === 'w' ? sword(m, 0, 0.02, 0, 0.8) : (m.beam(0, 0, 0, 0, 0.72, 0, 0.032, { c: P.oakLight, open: true }), k === 'k' ? m.blob(0, 0.76, 0, 0.065, { ...S.steel, nu: 6, nv: 4, noise: 0.12, flat: true }) : m.box(0.05, 0.6, 0, 0.16, 0.17, 0.025, { ...S.steel, skip: '-' })), m.pop(); });
  });
}

// ---------- Hausrat und Hof ----------
// Tisch oder Bank mit Bohlenplatte entlang x
function table(m, x, z, w, d, h, o = {}) { const y = o.y || 0; m.beam(x - w / 2, y + h - 0.025, z, x + w / 2, y + h - 0.025, z, 0.05, { tw: d, c: o.c || P.woodPale, lay: LAY.PLANKS }); for (const a of [-1, 1]) for (const b of d > 0.3 ? [-1, 1] : [0]) m.beam(x + a * (w / 2 - 0.08), y, z + b * (d / 2 - 0.06), x + a * (w / 2 - 0.08), y + h - 0.04, z + b * (d / 2 - 0.06), 0.065, { c: P.oakLight, tw: d > 0.3 ? 0.065 : d * 0.8, open: true }); }
// offener Bottich mit Fuellung
function tub(m, x, y, z, r, h, fill, o = {}) { lathe(m, x, y, z, [[r * 0.86, 0], [r, h], [r * 0.87, h], [r * 0.85, h * 0.8]], o.seg || 10, { c: o.c || P.wood, lay: LAY.PLANKS }); lathe(m, x, y, z, [[r * 0.86, h * 0.82], [0, h * 0.82]], o.seg || 10, { c: fill, noAO: true, lay: o.lay || 0 }); for (const k of [0.24, 0.76]) lathe(m, x, y, z, [[r * (0.875 + 0.14 * k), h * k - 0.018], [r * (0.88 + 0.14 * k), h * k + 0.018]], o.seg || 10, S.iron); }
// Kessel mit Inhalt
function kettle(m, x, y, z, r, fill) { lathe(m, x, y, z, [[0, 0], [r * 0.62, r * 0.12], [r, r * 0.62], [r * 0.9, r * 1.12], [r * 1.04, r * 1.24], [r * 0.9, r * 1.24], [r * 0.84, r * 1.0]], 10, { ...S.iron, smooth: true, noAO: true }); lathe(m, x, y, z, [[r * 0.88, r * 1.06], [0, r * 1.06]], 10, { c: fill, noAO: true }); }
// Dreibein ueber einer Feuerstelle, traegt Kessel in Hoehe y
function tripod(m, x, z, h, r, y, fill, kr = 0.17) { for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.5; m.beam(x + cos(a) * r, 0, z + sin(a) * r, x - cos(a) * 0.05, h, z - sin(a) * 0.05, 0.045, S.oakL); } m.beam(x, y + kr * 1.2, z, x, h - 0.06, z, 0.02, { ...S.iron, open: true }); kettle(m, x, y, z, kr, fill); }
// Lagerfeuer mit Steinring; Anker 'fire', s = Groesse
function campfire(m, x, z, r = 0.34, s = 0.42, topf = 0) { // topf: Höhe des Kesselbodens darüber, dann bleiben die Flammen darunter
  lathe(m, x, 0, z, [[r * 1.05, 0.012], [0, 0.03]], 9, { c: P.soot, noAO: true }); for (let i = 0; i < 8; i++) { const a = 2 * PI * i / 8; m.blob(x + cos(a) * r, 0.05, z + sin(a) * r, 0.085 + 0.025 * m.rnd(), { c: pick([P.rock, P.stoneDark, P.rubble], i), lay: LAY.ROCK, nu: 6, nv: 3, sq: 0.85 }); }
  for (let i = 0; i < 5; i++) { const a = 2 * PI * i / 5 + 0.4; m.beam(x + cos(a) * r * 0.72, 0.04, z + sin(a) * r * 0.72, x - cos(a) * 0.05, 0.27, z - sin(a) * 0.05, 0.065, { c: i % 2 ? P.oak : P.soot, lay: LAY.BARK }); } embers(m, x, 0.02, z, r * 0.66, r * 0.66, 5); m.anchor('fire', x, topf ? 0.06 : 0.16, z, topf ? { s, kind: 'kesselfeuer', h: topf - 0.06, r: r * 0.92 } : { s, kind: 'campfire' });
}
// Fackelhalter an der Wand (+z) oder frei auf Pfahl; Anker 'torch'
function torch(m, x, y, z, pole = 0) { if (pole) m.beam(x, 0, z, x, y, z, 0.06, S.oak); else m.beam(x, y - 0.12, z - 0.1, x, y - 0.02, z, 0.035, S.iron); lathe(m, x, y - 0.06, z, [[0.03, 0], [0.065, 0.12], [0.045, 0.12], [0.03, 0.06]], 6, S.iron); lathe(m, x, y + 0.03, z, [[0.045, 0], [0, 0.04]], 6, S.flame); m.anchor('torch', x, y + 0.08, z, { s: 0.34 }); }
// Leiter von a nach b, Breite w
function ladder(m, ax, ay, az, bx, by, bz, w = 0.3, c = P.woodPale) { const a = vec(ax, ay, az), b = vec(bx, by, bz), d = b.clone().sub(a), r = vec(d.z, 0, -d.x); if (r.lengthSq() < 1e-4) r.set(1, 0, 0); r.normalize().multiplyScalar(w / 2); for (const s of [-1, 1]) m.beam(ax + r.x * s, ay, az + r.z * s, bx + r.x * s, by, bz + r.z * s, 0.05, { c }); const n = Math.round(d.length() / 0.24); for (let i = 1; i < n; i++) { const p = a.clone().lerp(b, i / n); m.beam(p.x - r.x, p.y, p.z - r.z, p.x + r.x, p.y, p.z + r.z, 0.03, { c, open: true }); } }
// zweiraedriger Karren, Deichsel nach +x; load(m) fuellt die Ladeflaeche (Oberkante 0.44)
function cart(m, x, z, ry, o = {}) {
  m.at(x, 0, z, ry, m => { const l = o.l || 0.95, w = o.w || 0.56; m.box(0, 0.36, 0, l, 0.06, w, { ...S.plk, skip: '-' }); for (const s of [-1, 1]) { m.beam(-l / 2, 0.5, s * w / 2, l / 2, 0.5, s * w / 2, 0.16, { c: P.wood, lay: LAY.PLANKS, tw: 0.035 }); m.beam(-l / 2, 0.38, s * w * 0.36, l / 2 + 0.72, 0.3, s * w * 0.36, 0.05, S.oakL); m.wheel(-0.05, 0.3, s * (w / 2 + 0.07), 0.3, { t: 0.055 }); } m.box(-l / 2, 0.42, 0, 0.035, 0.16, w, { ...S.plk, skip: '-' }); m.beam(-0.05, 0.3, -w / 2, -0.05, 0.3, w / 2, 0.06, S.oak); m.beam(l / 2 + 0.6, 0, 0, l / 2 + 0.6, 0.32, 0, 0.04, S.oakL); if (o.load) o.load(m); });
}
// liegendes Fass auf Bock entlang z
function bigBarrel(m, x, y, z, r, len, o = {}) { m.push(); m.move(x, y + r + 0.08, z - len / 2); m.rotX(PI / 2); lathe(m, 0, 0, 0, [[0, 0.03], [r * 0.8, 0.03], [r * 0.82, 0], [r, len * 0.32], [r, len * 0.68], [r * 0.82, len], [r * 0.8, len - 0.03], [0, len - 0.03]], 10, { c: o.c || P.wood, lay: LAY.PLANKS, smooth: true, col: (i, k) => (k < 2 || k > 4 ? { c: P.woodPale } : {}) }); for (const k of [0.1, 0.9]) { const q = r * 0.89; lathe(m, 0, 0, 0, [[q, len * k - 0.022], [q + 0.004, len * k + 0.022]], 10, S.iron); } m.pop(); if (o.cradle !== false) for (const e of [-1, 1]) { m.box(x, y, z + e * len * 0.3, r * 1.5, 0.1, 0.09, S.oakL); for (const s of [-1, 1]) m.box(x + s * r * 0.68, y + 0.1, z + e * len * 0.3, 0.12, 0.12, 0.09, S.oakL); } if (o.tap) { m.beam(x, y + r * 0.62, z + len / 2 - 0.03, x, y + r * 0.62, z + len / 2 + 0.1, 0.045, S.oakL); m.beam(x, y + r * 0.62, z + len / 2 + 0.07, x, y + r * 0.62 + 0.08, z + len / 2 + 0.07, 0.03, S.oakL); } }
// Busch mit Blueten
function bush(m, x, y, z, r, o = {}) { m.blob(x, y + r * 0.7, z, r, { c: o.c || P.leaf, lay: LAY.LEAF, nu: 7, nv: 5, sq: o.sq ?? 0.9, noise: 0.16, noAO: o.noAO ?? true }); for (let i = 0; i < (o.n ?? 6); i++) { const a = i * 2.4 + r * 40, e = 0.25 + 0.75 * hash2(i, Math.round(x * 90), Math.round(z * 70)), q = Math.sqrt(1 - e * e); m.blob(x + cos(a) * q * r * 1.0, y + r * 0.7 + e * r * (o.sq ?? 0.9), z + sin(a) * q * r * 1.0, r * 0.24, { c: pick(o.bloom || [C.rose], i), nu: 5, nv: 2, noise: 0.1, noAO: true, lay: LAY.PLAIN }); } }
// Laubbaum
function tree(m, x, z, h) { m.cyl(x, 0, z, 0.035 * h, 0.02 * h, h * 0.4, 6, { c: lin('#6e5640'), lay: LAY.BARK, skip: 't' }); m.anchor('baum', x, 0, z, { art: 'beech', h: h * 1.2 }); } // die Krone setzt der Wald (flora.js)
// Getreidegarbe
const sheaf = (m, x, y, z, h = 0.5, c = P.hay) => { lathe(m, x, y, z, [[h * 0.26, 0], [h * 0.11, h * 0.52], [h * 0.3, h * 0.94], [h * 0.12, h * 1.02], [0, h * 0.96]], 7, { c, lay: LAY.STRAW, noAO: true }); lathe(m, x, y, z, [[h * 0.135, h * 0.47], [h * 0.135, h * 0.57]], 7, { c: P.oakLight }); };
// Hochbeet mit Flechtrand; rows: Farben der Reihen, fill(m,x,z,c,i) setzt eine Pflanze
function bed(m, x, z, w, d, rows, o = {}) { const h = o.h ?? 0.14; m.box(x, 0, z, w - 0.06, h - 0.02, d - 0.06, { ...S.soil, c: lin('#6b5138') }); for (const s of [-1, 1]) { m.beam(x - w / 2, h / 2, z + s * d / 2, x + w / 2, h / 2, z + s * d / 2, h, { c: P.woodPale, lay: LAY.WICKER, tw: 0.05, noAO: true }); m.beam(x + s * w / 2, h / 2, z - d / 2, x + s * w / 2, h / 2, z + d / 2, h, { c: P.woodPale, lay: LAY.WICKER, tw: 0.05, noAO: true }); } const nx = Math.max(2, Math.round((w - 0.1) / (o.dx || 0.2))); rows.forEach((c, j) => { for (let i = 0; i < nx; i++) { const px = x - w / 2 + (w - 0.04) * (i + 0.55) / nx, pz = z - d / 2 + d * (j + 0.5) / rows.length; if (o.fill) o.fill(m, px, h - 0.03, pz, c, i); else m.blob(px, h + 0.02, pz, (o.r || 0.075) * (0.85 + 0.3 * m.rnd()), { c, lay: LAY.LEAF, nu: 5, nv: 3, sq: 0.9, noAO: true }); } }); }
// aufgespannte Haut im Rahmen, sichtbar von beiden Seiten
function hide(m, x, z, ry, w, h, c, o = {}) {
  m.at(x, o.y || 0, z, ry, m => { const b = o.b ?? 0.16, K = S.oakL; m.push(); if (o.tilt) m.rotX(-o.tilt); for (const s of [-1, 1]) m.beam(s * w / 2, 0, 0, s * w / 2, b + h + 0.06, 0, 0.05, K); for (const y of [b, b + h]) m.beam(-w / 2 - 0.05, y, 0, w / 2 + 0.05, y, 0, 0.045, K);
    const q = [[-0.3, 0.42], [0, 0.34], [0.3, 0.42], [0.42, 0.34], [0.3, 0.05], [0.42, -0.36], [0.28, -0.42], [0, -0.33], [-0.28, -0.42], [-0.42, -0.36], [-0.3, 0.05], [-0.42, 0.34]].map(([a, e]) => vec(a * w, b + h / 2 + e * h, 0)), o0 = vec(0, b + h / 2, 0); q.forEach((p, i) => { const r = q[(i + 1) % q.length]; clothTri(m, o0, r, p, { c: hash2(i, 5, 3) > 0.7 ? c.map(v => v * 0.86) : c, lay: LAY.PLAIN }); if (i !== 1 && i !== 7 && i !== 4 && i !== 10) m.beam(p.x, p.y, 0, p.x * 1.17, b + h / 2 + (p.y - b - h / 2) * 1.17, 0, 0.012, { c: P.linen, open: true }); }); m.pop(); if (o.tilt) for (const s of [-1, 1]) m.beam(s * w / 2, (b + h) * 0.86 * cos(o.tilt), -(b + h) * 0.86 * sin(o.tilt), s * w * 0.4, 0, -(b + h) * 0.86 * sin(o.tilt) - 0.34, 0.04, K); });
}

// ---------- Webstuhl, Kerzen, Bienen, Reben ----------
// Webstuhl: Weber sitzt bei -x und schaut nach +x; Kette hell, Gewebe in Farbe c
function loom(m, x, z, c, c2) {
  m.at(x, 0, z, 0, m => {
    const w = 0.72, hw = w / 2; for (const s of [-1, 1]) { m.beam(-0.5, 0, s * hw, -0.5, 0.62, s * hw, 0.08, S.oak); m.beam(0.5, 0, s * hw, 0.5, 0.74, s * hw, 0.08, S.oak); m.beam(0, 0, s * hw, 0, 1.42, s * hw, 0.085, S.oak); m.beam(-0.56, 0.32, s * hw, 0.56, 0.32, s * hw, 0.07, S.oakL); m.beam(-0.52, 0.58, s * hw, 0, 1.0, s * hw, 0.05, S.oakL); } m.beam(0, 1.4, -hw - 0.08, 0, 1.4, hw + 0.08, 0.08, S.oak);
    for (const [px, y, r, k] of [[-0.5, 0.64, 0.05, S.oakL], [0.5, 0.74, 0.06, S.oakL], [-0.42, 0.34, 0.085, { c, lay: LAY.CLOTH }], [0.44, 0.44, 0.09, S.white]]) { m.push(); m.move(px, y, -hw); m.rotX(PI / 2); m.cyl(0, 0, 0, r, r, w, 8, { ...k, bottom: true }); m.pop(); }
    const Y = t => 0.7 + 0.1 * t, q = (a, b, k) => cloth(m, vec(a, Y(a), hw - 0.06), vec(b, Y(b), hw - 0.06), vec(b, Y(b), -hw + 0.06), vec(a, Y(a), -hw + 0.06), k); q(-0.5, -0.36, { c }); q(-0.36, -0.28, { c: c2 }); q(-0.28, -0.18, { c }); q(-0.18, 0.5, { c: P.white }); cloth(m, vec(-0.52, 0.42, hw - 0.06), vec(-0.52, 0.42, -hw + 0.06), vec(-0.53, 0.66, -hw + 0.06), vec(-0.53, 0.66, hw - 0.06), { c });
    for (const px of [0.08, 0.2]) { m.beam(px, 0.94, -hw + 0.05, px, 0.94, hw - 0.05, 0.04, S.pale); m.beam(px, 0.54, -hw + 0.05, px, 0.54, hw - 0.05, 0.035, S.pale); for (let i = 0; i < 5; i++) m.beam(px, 0.54, -hw + 0.1 + i * 0.13, px, 0.94, -hw + 0.1 + i * 0.13, 0.012, { c: P.linen, open: true }); for (const s of [-1, 1]) m.beam(px, 0.94, s * 0.2, 0.04, 1.4, s * 0.2, 0.012, { c: P.linen, open: true }); }
    m.beam(-0.9, 0.24, 0, -0.68, 0.24, 0, 0.045, { ...S.plkP, tw: 0.5 }); for (const s of [-1, 1]) m.beam(-0.79, 0, s * 0.18, -0.79, 0.23, s * 0.18, 0.05, S.oakL);
  });
}
// Kerzengestell: Rahmen, in dem n Stangen mit Kerzen haengen
function candleRack(m, x, z, ry, w, o = {}) {
  m.at(x, 0, z, ry, m => { const h = o.h || 1.12; for (const s of [-1, 1]) { m.beam(s * w / 2, 0, -0.16, s * w / 2, h, -0.16, 0.05, S.oakL); m.beam(s * w / 2, 0, 0.16, s * w / 2, h, 0.16, 0.05, S.oakL); for (const y of [0.5, h - 0.04]) m.beam(s * w / 2, y, -0.2, s * w / 2, y, 0.2, 0.045, S.oakL); }
    for (const [y, q] of [[0.5, 0], [h - 0.04, 1]]) for (const zz of [-0.12, 0.02, 0.15]) { m.beam(-w / 2 - 0.04, y + 0.03, zz, w / 2 + 0.04, y + 0.03, zz, 0.022, { c: P.woodPale, open: true }); const n = Math.round(w / 0.115); for (let i = 0; i < n; i++) { const px = -w / 2 + 0.08 + (w - 0.16) * i / (n - 1); m.cyl(px, y - 0.31, zz, 0.024, 0.017, 0.31, 4, { c: pick(o.cols || [C.waxW, C.wax], (zz > 0.1 ? 0 : 1) + q), noAO: true, skip: 't' }); } } });
}
// Bienenkorb aus Stroh; cap = kegelige Strohhaube
function skep(m, x, y, z, r, cap, c = P.hay) {
  lathe(m, x, y, z, [[r, 0], [r * 1.06, r * 0.5], [r * 0.95, r * 1.05], [r * 0.62, r * 1.5], [0, r * 1.72]], 9, { c, lay: LAY.WICKER, smooth: true, noAO: true }); disc(m, x, y + r * 0.38, z + r * 1.07, r * 0.2, 6, { c: P.dark, noAO: true });
  if (cap) { lathe(m, x, y + r * 0.98, z, [[r * 1.36, 0], [r * 0.6, r * 0.72], [r * 0.13, r * 1.34], [r * 0.2, r * 1.52], [0, r * 1.56]], 9, { c: P.thatch, lay: LAY.THATCH, noAO: true }); lathe(m, x, y + r * 0.98, z, [[0, r * 0.14], [r * 1.36, 0]], 9, { c: P.thatchOld, noAO: true }); }
}
// Bienenstand: Regal mit zwei Boeden, unten Koerbe mit Flugloch, oben Koerbe mit Strohhaube
function hiveStand(m, x, z, ry, w, n) {
  m.at(x, 0, z, ry, m => { for (const s of [-1, 1]) { m.beam(s * w / 2, 0, -0.18, s * w / 2, 0.86, -0.18, 0.07, S.oak); m.beam(s * w / 2, 0, 0.2, s * w / 2, 0.7, 0.2, 0.07, S.oak); m.beam(s * w / 2, 0.66, -0.24, s * w / 2, 0.66, 0.26, 0.06, S.oakL); } for (const y of [0.2, 0.7]) m.beam(-w / 2 - 0.06, y, 0.02, w / 2 + 0.06, y, 0.02, 0.05, { ...S.plkP, tw: 0.46 }); m.box(0, 0.2, -0.21, w, 0.5, 0.035, { ...S.plk, skip: '-' });
    for (let i = 0; i < n; i++) { const px = -w / 2 + w * (i + 0.5) / n; skep(m, px, 0.225, 0.03, 0.17, false, pick([P.hay, lin('#c9a04e'), lin('#dfc074')], i)); skep(m, px + 0.03 * (i % 2), 0.725, 0.0, 0.175, true, pick([lin('#dfc074'), P.hay], i)); } });
}
// Blumenpolster
const flowers = (m, x, z, r, cols, n = 6) => { m.blob(x, r * 0.28, z, r, { c: pick([P.leaf, P.leafDark, lin('#739b3d')], Math.round(x * 7 + z * 3)), lay: LAY.LEAF, nu: 6, nv: 3, sq: 0.5, noise: 0.2, noAO: true }); for (let i = 0; i < n; i++) { const a = i * 2.4 + x * 5, q = r * Math.sqrt((i + 0.6) / n) * 0.95; m.blob(x + cos(a) * q, r * 0.28 + r * 0.5 * Math.sqrt(Math.max(0.05, 1 - (q / r) ** 2)) + 0.05, z + sin(a) * q, 0.042 + 0.012 * m.rnd(), { c: pick(cols, i), nu: 4, nv: 2, noise: 0, noAO: true }); } };
// Rankwerk: n Laubpolster entlang a-b (Bogen nach oben um arc), dazwischen Trauben oder Bluten
function vine(m, a, b, n, r, cols, o = {}) { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, p = a.clone().lerp(b, t); p.y += (o.arc || 0) * 4 * t * (1 - t); m.blob(p.x + (m.rnd() - 0.5) * r * 0.5, p.y + (m.rnd() - 0.5) * r * 0.4, p.z + (m.rnd() - 0.5) * r * 0.3, r * (0.8 + 0.4 * m.rnd()), { c: pick([P.leaf, P.leafDark, lin('#7a9f42')], i), lay: LAY.LEAF, nu: 6, nv: 4, noise: 0.22, noAO: true, sq: 0.85 }); if (cols) for (let k = 0; k < (o.per || 1); k++) { const h = (m.rnd() - 0.5) * r * 1.4, c = pick(cols, i + k); if (o.grape) lathe(m, p.x + h, p.y - r * 0.74, p.z + r * 0.52, [[0, -0.09], [0.05, 0.02], [0.03, 0.07], [0, 0.08]], 5, { c, smooth: true, noAO: true }); else m.blob(p.x + h, p.y + (m.rnd() - 0.4) * r, p.z + r * 0.86, 0.052, { c, nu: 5, nv: 2, noise: 0.1, noAO: true }); } } }
// Korb mit Inhalt
const basket = (m, x, y, z, r, h, c, o = {}) => { lathe(m, x, y, z, [[r * 0.78, 0], [r, h], [r * 0.86, h], [r * 0.8, h * 0.7]], 8, { c: o.c || lin('#a8804e'), lay: LAY.WICKER, noAO: true }); for (let i = 0; i < 6; i++) { const a = i * 2.4, q = i ? r * 0.55 : 0; m.blob(x + cos(a) * q, y + h * 0.86 + (i ? 0 : r * 0.25), z + sin(a) * q, r * 0.36, { c: pick(Array.isArray(c[0]) ? c : [c], i), nu: 5, nv: 3, noAO: true, lay: o.lay || 0, noise: 0.12 }); } };

// ---------- Weitere Bauteile ----------
// Glutbett: dunkle Kohlen, dazwischen verschieden heisse Stuecke
function embers(m, x, y, z, rx, rz = rx, n = 8) {
  m.push(); m.move(x, y, z); m.scale(1, 1, rz / rx); m.blob(0, 0, 0, rx, { ...S.ember, half: true, sq: 0.3, nu: 8, nv: 2, noise: 0.1 });
  for (let i = 0; i < n; i++) { const a = i * 2.4 + x * 3, q = rx * Math.sqrt((i + 0.5) / n) * 0.98; m.blob(cos(a) * q, rx * 0.3 * Math.sqrt(Math.max(0, 1 - (q / rx) ** 2)) + 0.01, sin(a) * q, rx * 0.2, { ...[S.hot, S.coal, S.ember, S.coal][i % 4], nu: 5, nv: 3, flat: true, noAO: true }); } m.pop();
}
// Wand in der xy-Ebene (Dicke t um z = 0) mit Rundbogenoeffnungen ops = [[Mitte, halbe Breite, Kaempferhoehe], ...]; ring: Bogensteine vorn und hinten
function archWall(m, x0, x1, h, t, ops, o, ring = S.cap) {
  const s = 1 / LAY_SCALE[o.lay || 0], T = t / 2, n = 6, q = (...e) => { for (const k of [1, -1]) { const p = (k > 0 ? e : [e[1], e[0], e[3], e[2]]).map(a => vec(a[0], a[1], k * T)), u = p.map(a => [a.x * s * k, a.y * s]); m.tri(p[0], p[1], p[2], u[0], u[1], u[2], o); m.tri(p[0], p[2], p[3], u[0], u[2], u[3], o); } };
  const jamb = (x, y, k) => m.quad(vec(x, 0, k * T), vec(x, 0, -k * T), vec(x, y, -k * T), vec(x, y, k * T), o); let x = x0;
  for (const [c, r, y] of ops) {
    q([x, 0], [c - r, 0], [c - r, h], [x, h]); x = c + r; jamb(c - r, y, 1); jamb(c + r, y, -1); const A = (i, k = 0) => { const a = PI - PI * i / n; return [c + cos(a) * (r + k), y + sin(a) * (r + k)]; };
    for (let i = 0; i < n; i++) { const a = A(i), b = A(i + 1), e = A(i, 0.034), f = A(i + 1, 0.034); q(a, b, [b[0], h], [a[0], h]); m.quad(vec(a[0], a[1], -T), vec(b[0], b[1], -T), vec(b[0], b[1], T), vec(a[0], a[1], T), o); if (ring) m.beam(e[0], e[1], 0, f[0], f[1], 0, 0.09, { ...ring, tw: t + 0.05, open: true }); }
    if (ring) for (const k of [-1, 1]) m.box(c + k * (r + 0.02), y - 0.05, 0, 0.13, 0.07, t + 0.07, { ...ring, skip: '-' });
  }
  q([x, 0], [x1, 0], [x1, h], [x, h]); jamb(x0, h, -1); jamb(x1, h, 1); flat(m, (x0 + x1) / 2, h, 0, x1 - x0, t, { ...o, noAO: false });
}
// schlankes Rundbogenfenster (45 statt 114 Dreiecke), Rahmen als flacher Steinring
function lancet(m, x, y, z, w, h, o = {}) {
  const n = 5, r = w / 2, k = r + (o.b ?? 0.05), ys = y + h - r, D = { c: P.dark, noAO: true, lay: LAY.GLOW, ao: m.rnd() }, F = o.f || { c: o.fc || P.stoneCap, lay: LAY.PLAIN }, e = 0.035, A = (i, q) => { const a = PI * i / n; return [x + cos(a) * q, ys + sin(a) * q]; };
  const O = [[x + r, y], ...Array.from({ length: n + 1 }, (_, i) => A(i, r)), [x - r, y]], K = [[x + k, y], ...Array.from({ length: n + 1 }, (_, i) => A(i, k)), [x - k, y]]; m.quad(vec(x - r, y, z + 0.008), vec(x + r, y, z + 0.008), vec(x + r, ys, z + 0.008), vec(x - r, ys, z + 0.008), D); for (let i = 0; i < n; i++) m.tri3(vec(x, ys, z + 0.008), vec(...O[i + 1], z + 0.008), vec(...O[i + 2], z + 0.008), D);
  for (let i = 0; i < O.length - 1; i++) { m.quad(vec(...O[i], z + e), vec(...K[i], z + e), vec(...K[i + 1], z + e), vec(...O[i + 1], z + e), F); m.quad(vec(...K[i], z + e), vec(...K[i], z), vec(...K[i + 1], z), vec(...K[i + 1], z + e), F); }
  if (o.sill !== false) m.box(x, y - 0.06, z + 0.03, w + 0.17, 0.06, 0.11, { ...F, skip: 'n' }); if (o.bar) { m.beam(x, y, z + 0.018, x, y + h, z + 0.018, 0.022, { c: P.oakLight, open: true }); m.beam(x - r, y + h * 0.5, z + 0.018, x + r, y + h * 0.5, z + 0.018, 0.022, { c: P.oakLight, open: true }); }
}
// Gaube, Front bei z nach +z, dep = Tiefe ins Dach hinein
const dormer = (m, x, y, z, w, h, dep, R, wall, o = {}) => m.at(x, y, z, 0, m => { m.box(0, 0, -dep / 2, w, h, dep, { ...wall, skip: 'bnt' }); m.tri3(vec(-w / 2, h, 0), vec(w / 2, h, 0), vec(0, h + w * 0.62, 0), wall); m.gable(0, h, -dep / 2, w, dep, w * 0.62, { axis: 'z', ...R, gable: false, ov: 0.09, og: 0.08, th: 0.05 }); m.window(0, 0.07, 0.005, w * 0.5, h * 0.8, { cross: true, ...o }); });
// Knauf mit Spitze
const finial = (m, x, y, z, h = 0.3) => { m.cyl(x, y, z, 0.03, 0.012, h, 5, S.gold); m.blob(x, y + h * 0.42, z, h * 0.16, { ...S.gold, nu: 6, nv: 4, noise: 0 }); };
// haengender Schinken, Wurstkette, Kraeuterbund (y = Aufhaengung)
const ham = (m, x, y, z, k = 1) => { m.beam(x, y, z, x, y - 0.06 * k, z, 0.012, { c: P.linen, open: true }); lathe(m, x, y - 0.42 * k, z, [[0, 0], [0.07 * k, 0.03 * k], [0.088 * k, 0.12 * k], [0.05 * k, 0.26 * k], [0.02 * k, 0.36 * k]], 7, { c: lin('#b0604a'), smooth: true, noAO: true, col: i => (i < 2 ? { c: lin('#e6bd9f') } : {}) }); };
const sausages = (m, x, y, z, w) => { for (let k = 0; k < 2; k++) { const at = i => { const t = i / 6; return [x - w / 2 + w * t, y - (0.13 + 0.09 * k) * 4 * t * (1 - t)]; }; for (let i = 0; i < 6; i++) { const a = at(i), b = at(i + 1); m.beam(a[0], a[1], z + k * 0.05, b[0], b[1], z + k * 0.05, 0.05, { c: i % 2 ? lin('#9d4632') : lin('#b0533c'), lay: LAY.PLAIN }); } } };
const herbs = (m, x, y, z, c = P.leaf) => { lathe(m, x, y - 0.3, z, [[0, 0], [0.085, 0.03], [0.06, 0.16], [0.018, 0.28], [0, 0.3]], 6, { c, lay: LAY.LEAF, noAO: true }); };

// =====================================================================================================================
// Werkstaetten
// =====================================================================================================================

// Waffenschmied: Bruchsteinhalle mit offenem Giebel, gluehende Esse mit Blasebalg, Amboss und Loeschtrog im Hof
// Keep the draw order stable for the texture seed and roof deformation.
function smith(m, v, level, style, site) {
  const part = site?.at ?? ((progress, draw) => draw());
  const R = { c: v ? P.slateDark : P.slate, lay: LAY.SLATE }, w = 2.4, d = 2.1, h = 1.62;
  part(0.025, () => m.box(0.62, 0, -0.2, 2.56, 0.05, 3.1, { ...S.cobble, taper: 0.04 }));
  m.at(0.64, 0, -0.78, 0, m => {
    const t = 0.2;
    part(0.19, () => m.box(0, 0, -d / 2 + t / 2, w, h, t, S.rub));
    for (const s of [-1, 1]) {
      part(s < 0 ? 0.235 : 0.28, () => m.box(s * (w / 2 - t / 2), 0, t / 2, t, h, d - t, { ...S.rub, skip: 'bn' }));
    }
    part(0.56, () => m.box(0, h - 0.02, -d / 2 + 0.1, w, 0.13, 0.2, { ...S.rub, skip: 'bt' }));
    part(0.56, () => m.at(0, h + 0.1, -d / 2 + 0.1, 0, m => gableTri(m, w, 1.3, 0.2, S.rub)));
    for (const s of [-1, 1]) {
      // Narrow only the outer edge of the pier beside the door. Keep the work area clear.
      const width = s < 0 ? 0.24 : 0.38;
      part(s < 0 ? 0.315 : 0.35, () => m.box(s * (w / 2 - 0.31 + width / 2), 0, d / 2 - 0.1, width, h, 0.38, { ...S.ashD, skip: 'b', taper: 0.03 }));
      part(s < 0 ? 0.455 : 0.48, () => m.beam(s * (w / 2 - 0.1), h + 0.05, -d / 2 + 0.02, s * (w / 2 - 0.1), h + 0.05, d / 2 + 0.12, 0.13, S.oak));
    }
    for (const z of [d / 2 - 0.05, -0.05]) {
      const start = z < 0 ? 0.58 : 0.63;
      part(start, () => m.beam(-w / 2 + 0.04, h + 0.1, z, w / 2 - 0.04, h + 0.1, z, 0.15, S.oak));
      part(start + 0.015, () => m.beam(0, h + 0.15, z, 0, h + 1.28, z, 0.11, S.oak));
      part(start + 0.03, () => {
        for (const s of [-1, 1]) m.beam(s * 0.75, h + 0.15, z, s * 0.06, h + 0.85, z, 0.09, S.oak);
      });
    }
    part(0.78, () => m.gable(0, h + 0.1, 0, w, d, 1.3, { axis: 'z', ...R, gable: false, ov: 0.2, og: 0.17, sag: 0.02 }));
    // Hearth, iron supports, lintel and flue. Only the finished model shows live coals.
    part(0.15, () => m.box(0.5, 0, -0.5, 1.04, 0.6, 0.74, { ...S.brick, skip: 'b' }));
    part(0.87, () => m.box(0.5, 0.58, -0.5, 0.86, 0.06, 0.56, { ...S.coal, noAO: true }));
    part(1, () => embers(m, 0.5, 0.62, -0.44, 0.34, 0.23, 12));
    part(0.38, () => {
      for (const s of [-1, 1]) m.box(0.5 + s * 0.46, 0.6, -0.2, 0.1, 0.66, 0.1, S.iron);
    });
    part(0.495, () => m.box(0.5, 1.24, -0.5, 1.08, 0.12, 0.76, { ...S.cap, skip: '-' }));
    part(0.515, () => m.box(0.5, 1.36, -0.52, 1.0, 0.72, 0.68, { ...S.brick, taper: 0.17 }));
    part(0.54, () => m.chimney(0.5, 2.05, -0.55, 1.75, { t: 0.5, c: C.brick, lay: LAY.BRICK }));
    m.anchor('fire', 0.5, 0.7, -0.4, { s: 0.52, kind: 'torch' });
    part(0.805, () => {
      for (const [a, b] of [[-0.86, -0.18], [-0.22, -0.18], [-0.86, 0.18], [-0.22, 0.18]]) m.beam(a, 0, -0.5 + b, a, 0.5, -0.5 + b, 0.07, S.oak); m.box(-0.54, 0.42, -0.5, 0.76, 0.24, 0.44, { ...S.plk, skip: '-' }); m.push(); m.move(-0.16, 0.62, -0.5); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 0.07, 0.03, 0.2, 7, S.iron); m.pop();
      m.anchor('deckel', -0.17, 0.67, -0.5); for (const z of [-0.18, 0.18]) m.beam(-0.96, 0, -0.5 + z, -0.96, 0.75, -0.5 + z, 0.06, S.oak); m.anchor('crank', SCHMIEDE.kurbel[0] - 0.64, SCHMIEDE.kurbel[1], SCHMIEDE.kurbel[2] + 0.78);
    });
    part(0.835, () => {
      for (const [i, x] of [-0.72, -0.55, -0.38].entries()) m.beam(x, 0.95 + 0.04 * i, -0.84, x, 1.3, -0.84, 0.03, { ...S.iron, open: true }); m.beam(-0.85, 1.3, -0.84, -0.25, 1.3, -0.84, 0.05, S.oak);
    });
  });
  // Keep the doorstep between the shared slope and the forge pier.
  m.at(-1.12, 0, -0.86, 0, m => {
    const wall = v ? P.plaster : P.plasterWarm;
    part(0.075, () => m.box(0, 0, 0, 1.36, 0.2, 1.72, S.rubD));
    part(0.425, () => frame(m, 0, 0.2, 0, 1.3, 1.02, 1.66, { s: '.d', w: '/W\\', n: 'x-' }, { c: wall }));
    part(0.735, () => m.gable(0.04, 1.22, 0, 1.46, 1.66, 0.8, { ...R, gable: false, ov: 0.18, og: 0.16 }));
    part(0.70, () => m.at(-0.65, 1.22, 0, -PI / 2, m => gableTF(m, 0.83, 0.8, wall, { win: false })));
    part(0.115, () => m.box(0.325, 0, 0.98, 0.54, 0.17, 0.24, S.cap));
    part(0.955, () => {
      m.box(-0.3, 0.58, 0.86, 0.56, 0.62, 0.05, { ...S.plk, skip: 'bn' }); for (let i = 0; i < 4; i++) sword(m, -0.48 + i * 0.12, 0.6, 0.915, 0.54); shield(m, 0.325, 1.36, 1.0, 0.28, 0.34, v ? 1 : 0);
    });
  });
  // Schlagfläche unter der Hammerbahn, 0,35 vor dem Standplatz.
  m.at(0.01, 0.05, 0.51, 0.15, m => {
    part(0.90, () => m.cyl(0, 0, 0, 0.18, 0.16, 0.21, 9, { c: P.oakLight, lay: LAY.BARK, topO: { c: P.woodPale, lay: LAY.TIMBER } }));
    part(0.925, () => {
      m.box(0, 0.21, 0, 0.2, 0.1, 0.14, { ...S.iron, taper: 0.025 });
      m.box(0, 0.3, 0, 0.36, 0.08, 0.17, { ...S.iron, skip: '-' });
      m.push();
      m.move(0.18, 0.34, 0);
      m.rotZ(-PI / 2);
      m.cone(0, 0, 0, 0.046, 0.17, 7, S.iron);
      m.pop();
    });
    // Der Schmied hält das glühende Eisen bereits in seiner Zange.
    m.anchor('amboss', 0, 0.39, 0);
  });
  part(0.855, () => m.at(1.6, 0.02, 1.06, 0, m => {
    room(m, 0, 0, 0.62, 0.36, 0.36, 'nesw', { ...S.plk, rotUV: true }, 0.06); flat(m, 0, 0.28, 0, 0.54, 0.28, { c: C.water }); for (const s of [-1, 1]) m.box(s * 0.25, 0, 0, 0.07, 0.4, 0.42, S.oak);
  }));
  part(0.865, () => m.at(-1.5, 0, 1.35, 0, m => {
    room(m, 0, 0, 0.72, 0.62, 0.26, 'nesw', S.plk, 0.05); for (let i = 0; i < 9; i++) m.blob(-0.22 + (i % 3) * 0.22, 0.2 + (i === 4 ? 0.1 : 0), -0.17 + ((i / 3) | 0) * 0.17, 0.14, { ...S.coal, nu: 5, nv: 3, flat: true }); m.beam(0.5, 0.02, 0.1, 0.2, 0.62, -0.05, 0.035, S.oakL);
  }));
  // Schleifstein (SCHMIEDE in js/data/gewerke-handwerk.js), derselbe Bau wie beim Harnischmacher, kleiner
  part(0.95, () => m.at(SCHMIEDE.stein[0], 0, SCHMIEDE.stein[2], PI / 2, m => { m.scale(0.75); steinbock(m); m.anchor('stone', 0, 0.52, 0, { ry: PI / 2 }); }));
  part(0.94, () => m.at(-0.77, 0, 1.68, 0.06, m => {
    for (const s of [-1, 1]) m.box(s * 0.22, 0, 0, 0.07, 0.07, 0.34, S.oakL); for (let i = 0; i < 7; i++) m.beam(-0.38, 0.095 + (i > 3 ? 0.05 : 0), -0.12 + (i > 3 ? i - 3.5 : i) * 0.08, 0.38, 0.095 + (i > 3 ? 0.05 : 0), -0.12 + (i > 3 ? i - 3.5 : i) * 0.08, 0.045, { c: lin('#7b7f8a'), lay: LAY.METAL });
  }));
  part(0.885, () => {
    m.barrel(-1.72, 0, 0.62, 0.15, 0.38); m.push(); m.move(-1.47, 0.27, 0.19); m.rotX(-0.22); m.wheel(0.02, 0, 0, 0.27, { t: 0.055 }); m.pop();
  });
  // Append the temporary roof timbers last to preserve the detail seed.
  if (site) m.at(0.64, 0, -0.78, 0, m => {
    part(0.65, () => m.beam(0, h + 1.31, -d / 2 + 0.1, 0, h + 1.31, d / 2, 0.09, S.oak));
    for (const z of [-0.05, d / 2 - 0.05]) part(z < 0 ? 0.655 : 0.665, () => {
      for (const s of [-1, 1]) m.beam(s * (w / 2 - 0.04), h + 0.15, z, 0, h + 1.37, z, 0.07, S.oak);
    });
  });
}
const smithCrank = k => { k.wheel(0, 0, 0.03, 0.19, { t: 0.04, c: P.oakLight }); k.beam(0.12, 0, 0.03, 0.12, 0, 0.27, 0.035, S.pale); k.beam(0, 0, 0.03, 0, 0, -0.52, 0.05, S.iron); k.beam(0, 0, -0.28, 0.12, 0, -0.28, 0.09, S.oak); };
function bellowsLid(k) { for (let i = 0; i < 7; i++) { k.push(); k.rotZ(-0.3 + i * 0.075); k.box(-0.37 - (i ? 0 : 0.01), i ? -0.028 : -0.02, 0, i ? (i % 2 ? 0.68 : 0.72) : 0.78, i ? 0.05 : 0.045, i ? (i % 2 ? 0.36 : 0.42) : 0.46, i ? { c: i % 2 ? P.leather.map(v => v * 0.75) : P.leather, lay: LAY.PLAIN, skip: '-' } : { ...S.plkP, skip: '-' }); k.pop(); } k.push(); k.rotZ(-0.3); k.blob(-0.6, 0.07, 0, 0.09, { c: P.rock, lay: LAY.ROCK, nu: 6, nv: 4 }); k.beam(-0.7, 0.02, 0, -0.7, 0.2, 0, 0.03, S.iron); k.pop(); }

// Harnischmacher: schmales Giebelhaus mit Ladenfenster, Staender mit Kettenhemden im Hof, laufender Schleifstein
function armourer(m, v) {
  const wall = v ? P.plasterOchre : lin('#efc09c'), tile = { c: v ? P.tileDark : P.tile, lay: LAY.TILE }, pw = { c: wall, lay: LAY.PLASTER };
  m.at(-0.78, 0, -0.66, 0, m => {
    const w = 2.0, d = 2.1; m.box(0, 0, 0, w + 0.08, 0.16, d + 0.08, S.rubD); m.box(0, 0.16, 0, w, 1.04, d, { ...S.ashW, skip: 'bt' }); m.box(0, 1.2, 0, w + 0.14, 0.09, d + 0.14, { ...S.cap, skip: '-' }); m.box(0, 1.29, 0, w + 0.06, 0.95, d + 0.06, { ...pw, skip: 'b' });
    for (const s of [-1, 1]) { m.at(0, 2.24, s * (d / 2 - 0.08), s > 0 ? 0 : PI, m => stepGable(m, w / 2 + 0.03, 1.45, 5, 0.22, pw)); for (const q of [-1, 1]) for (let i = 0; i < 3; i++) m.box(q * (w / 2 - 0.05), 1.31 + i * 0.31, s * (d / 2 - 0.05), 0.2 + (i % 2) * 0.06, 0.17, 0.2 + ((i + 1) % 2) * 0.06, S.plain); }
    m.gable(0, 2.24, 0, w + 0.06, d - 0.3, 1.4, { axis: 'z', ...tile, gable: false, ov: 0.22, og: 0.02 }); m.chimney(0.55, 2.5, -0.35, 1.3, { t: 0.32, c: C.brick, lay: LAY.BRICK });
    m.at(0, 0, d / 2, 0, m => { // Schauseite
      m.door(0.58, 0.16, 0, 0.46, 0.98, { arch: true, sc: P.stoneCap }); m.box(0.58, 0, 0.16, 0.66, 0.12, 0.28, S.cap);
      m.quad(vec(-0.84, 0.52, 0.012), vec(0.14, 0.52, 0.012), vec(0.14, 1.06, 0.012), vec(-0.84, 1.06, 0.012), { c: P.dark, noAO: true }); for (const [a, b, c, e] of [[-0.88, 0.5, -0.88, 1.1], [0.18, 0.5, 0.18, 1.1], [-0.92, 1.08, 0.22, 1.08]]) m.beam(a, b, 0.03, c, e, 0.03, 0.09, S.oak); m.beam(-0.94, 0.5, 0.2, 0.24, 0.5, 0.2, 0.05, { ...S.plkP, tw: 0.42 }); for (const x of [-0.8, 0.1]) m.beam(x, 0.22, 0.02, x, 0.48, 0.34, 0.05, S.oakL);
      stripes(m, vec(-0.98, 0.98, 0.5), vec(0.28, 0.98, 0.5), vec(0.28, 1.2, 0.06), vec(-0.98, 1.2, 0.06), 6, [S.team, S.white]); valance(m, vec(-0.98, 0.98, 0.5), vec(0.28, 0.98, 0.5), 6, 0.1, [S.team, S.white]); helm(m, -0.68, 0.55, 0.22, 0.1); helm(m, -0.36, 0.55, 0.24, 0.1, C.mail); m.box(-0.02, 0.525, 0.22, 0.2, 0.05, 0.16, S.steel);
      for (const x of [-0.55, 0.55]) m.window(x, 1.58, 0.03, 0.3, 0.42, { shut: true, sc: P.white, team: 0.9, sill: x > 0 }); shield(m, 0, 1.78, 0.04, 0.36, 0.46, v ? 0 : 3); m.archWindow(0, 2.46, 0.035, 0.26, 0.5, { fc: P.stoneCap });
    });
    m.at(-w / 2, 0, 0, -PI / 2, m => { m.window(-0.5, 1.58, 0.035, 0.28, 0.4); m.window(0.45, 1.58, 0.035, 0.28, 0.4); m.window(0, 0.55, 0.005, 0.28, 0.34); }); m.at(0, 0, -d / 2, PI, m => { m.window(-0.4, 1.58, 0.035, 0.28, 0.4); m.window(0.45, 1.58, 0.035, 0.28, 0.4); });
  });
  // Werkdach mit Bank und Gluehofen
  m.at(1.03, 0, -1.06, 0, m => {
    m.box(0, 0, 0.02, 1.5, 0.05, 1.5, { ...S.cobble, taper: 0.02 }); m.box(0.02, 0.05, -0.66, 1.42, 1.62, 0.1, { ...S.plk, ao: 0.85 }); for (const x of [-0.58, 0.68]) m.beam(x, 0, 0.6, x, 1.42, 0.6, 0.11, S.oak); m.beam(0.68, 0, -0.6, 0.68, 1.75, -0.6, 0.11, S.oak); m.beam(-0.66, 1.42, 0.6, 0.76, 1.42, 0.6, 0.11, S.oak); shed(m, 0.05, 1.46, 0, 1.36, 1.34, 0.42, { ...tile });
    table(m, -0.12, -0.38, 0.9, 0.36, 0.32, { y: 0.05 });
    m.cyl(-0.32, 0.37, -0.36, 0.05, 0.05, 0.14, 7, S.iron); m.blob(-0.32, 0.52, -0.36, 0.09, { ...S.steel, nu: 7, nv: 5, noise: 0 });
    m.beam(0.0, 0.39, -0.3, 0.22, 0.39, -0.42, 0.04, S.oakL); m.box(0.23, 0.37, -0.42, 0.09, 0.08, 0.07, S.iron);
    for (let i = 0; i < 4; i++) m.beam(-0.5 + i * 0.16, 0.98, -0.59, -0.5 + i * 0.16, 1.26, -0.59, 0.04, i % 2 ? S.iron : S.oakL); m.beam(-0.6, 1.28, -0.59, 0.1, 1.28, -0.59, 0.05, S.oak);
    m.at(0.52, 0.05, -0.36, 0, m => { m.box(0, 0, 0, 0.42, 0.5, 0.42, { ...S.brick, skip: 'b' }); m.blob(0, 0.5, 0, 0.22, { ...S.brick, half: true, nu: 9, nv: 4, noise: 0, sq: 0.9 }); m.quad(vec(-0.12, 0.24, 0.215), vec(0.12, 0.24, 0.215), vec(0.12, 0.44, 0.215), vec(-0.12, 0.44, 0.215), S.ember); m.beam(-0.15, 0.46, 0.22, 0.15, 0.46, 0.22, 0.05, S.cap); });
    m.anchor('fire', 0.52, 0.36, -0.12, { s: 0.36, kind: 'torch' });
  });
  // Nietbank im Hof (HARNISCH in js/data/gewerke-handwerk.js): Hier wird kalt vernietet. Die Rüstungen draußen stehen nur zur Anprobe
  m.at(HARNISCH.bank[0], 0, HARNISCH.bank[1], 0, m => { table(m, 0, 0, 0.52, 0.30, 0.32); m.box(-0.02, 0.32, 0.02, 0.14, 0.026, 0.16, { ...S.steel, taper: 0.008 }); m.box(0.20, 0.32, -0.08, 0.09, 0.05, 0.09, S.plk); for (let i = 0; i < 6; i++) m.cyl(-0.19 + 0.03 * (i % 3), 0.322, -0.08 + 0.035 * (i / 3 | 0), 0.012, 0.012, 0.006, 6, S.iron); m.anchor('amboss', 0, 0.36, 0.0); });
  // Schleifstein mit Trog
  m.at(1.42, 0, 0.86, 0, m => { steinbock(m); m.anchor('stone', 0, 0.52, 0); });
  armorStand(m, -1.6, 1.2, 0.35, { team: true }); armorStand(m, -1.02, 1.5, 0.15, {}); armorStand(m, -0.42, 1.3, -0.15, { team: true, helm: false }); shield(m, 0.02, 0.24, 0.46, 0.34, 0.44, 1);
  m.crate(1.72, 0, 1.45, 0.3); m.barrel(1.76, 0, 1.8, 0.13, 0.34); for (let i = 0; i < 5; i++) m.beam(1.2 + i * 0.06, 0.03, 1.46, 1.2 + i * 0.06, 0.03, 1.9, 0.04, { c: lin('#7b7f8a'), lay: LAY.METAL });
  m.at(0, 0, 0, 0, m => m.fence(-1.92, 1.86, -0.2, 1.86, { h: 0.36, rails: [0.8] }));
}
function steinbock(m) { for (const s of [-1, 1]) { m.beam(s * 0.17, 0, -0.22, s * 0.17, 0.52, 0, 0.065, S.oak); m.beam(s * 0.17, 0, 0.22, s * 0.17, 0.52, 0, 0.065, S.oak); } for (const s of [-1, 1]) m.beam(s * 0.17, 0.14, -0.2, s * 0.17, 0.14, 0.2, 0.055, S.oakL); m.box(0, 0.08, 0, 0.24, 0.16, 0.5, { ...S.plk, topO: { c: C.water, lay: 0, noAO: true } }); }
const grindstone = k => { k.push(); k.rotZ(PI / 2); k.cyl(0, -0.06, 0, 0.3, 0.3, 0.12, 16, { c: lin('#c9bda6'), lay: LAY.PLAIN, bottom: true }); k.cyl(0, -0.24, 0, 0.03, 0.03, 0.48, 6, S.iron); k.pop(); k.beam(0.23, 0, 0, 0.23, 0.17, 0, 0.035, S.iron); k.beam(0.21, 0.17, 0, 0.36, 0.17, 0, 0.045, S.oakL); for (const a of [0.3, 2.4, 4.5]) k.beam(0.062, cos(a) * 0.1, sin(a) * 0.1, 0.062, cos(a) * 0.24, sin(a) * 0.24, 0.02, { c: P.stoneDark, open: true }); };

// Bogner: Haus mit Krueppelwalm, Rohlinge trocknen an der Wand, rechts eine Schiessbahn zum Einschiessen
function bowyer(m, v) {
  const wall = v ? P.plaster : P.plasterOchre, R = { c: v ? P.thatchOld : lin('#93765a'), lay: LAY.SHINGLE }, tc = v ? P.oak : C.oakRed;
  m.at(-0.62, 0, -0.95, 0, m => {
    const w = 2.3, d = 1.72; m.box(0, 0, 0, w + 0.06, 0.2, d + 0.06, S.rub); frame(m, 0, 0.2, 0, w, 1.12, d, { s: '.d.B', n: '/ww\\', e: '/W\\', w: '/-\\' }, { c: wall, tc }); // die Tür nie hinter der Hobelbank
    halfHip(m, 0, 1.32, 0, w, d, 1.42, { ...R, f: 0.5, og: 0.2, edge: P.oakLight, wall: { c: wall, lay: LAY.PLASTER } }); for (const s of [-1, 1]) m.at(s * w / 2, 1.32, 0, s * PI / 2, m => { halfTF(m, d / 2, 1.42, 0.5, tc); m.window(0, 0.2, 0.01, 0.24, 0.32); });
    m.at(0.1, 1.72, 0.52, 0, m => { frame(m, 0, 0, 0, 0.62, 0.44, 0.6, { s: 'w' }, { c: wall, tc }); m.gable(0, 0.44, 0, 0.62, 0.6, 0.4, { axis: 'z', ...R, ov: 0.1, og: 0.1, ridge: true, gable: { c: wall, lay: LAY.PLASTER } }); }); m.chimney(-0.7, 2.1, -0.25, 0.95, { t: 0.28 });
    m.box(-0.29, 0, d / 2 + 0.16, 0.6, 0.15, 0.26, S.cap);
  });
  // Rohlinge lehnen an der Wand, fertige Boegen haengen am Reck
  for (let i = 0; i < 7; i++) { const x = (v ? 0.14 : -1.66) + i * 0.075; m.beam(x - 0.02 + 0.02 * (i % 3), 0, 0.3 + (i % 2) * 0.04, x + 0.03, 1.34 + 0.08 * (i % 3), 0.02, 0.038, { c: pick([C.sand, lin('#c08a4e'), P.woodPale], i), tw: 0.05 }); }
  m.at(-1.12, 0, 1.36, 0, m => { for (const s of [-1, 1]) { m.beam(s * 0.56, 0, -0.16, s * 0.56, 1.12, 0, 0.05, S.oak); m.beam(s * 0.56, 0, 0.16, s * 0.56, 1.12, 0, 0.05, S.oak); } m.beam(-0.66, 1.1, 0, 0.66, 1.1, 0, 0.055, S.oakL); for (let i = 0; i < 6; i++) bow(m, -0.5 + i * 0.19, 0.6, i % 2 ? 0.05 : -0.05, 0.94, { c: pick([lin('#b5793f'), lin('#8e4f2a'), lin('#cf9a55')], i) }); });
  // Hobelbank mit eingespanntem Bogen, Spaene
  m.at(BOGNER.bank[0], 0, BOGNER.bank[1], 0, m => { table(m, 0, 0, 1.0, 0.32, 0.40); for (const x of [-0.26, 0.24]) m.box(x, 0.40, 0, 0.08, 0.061, 0.12, S.oak); m.beam(0.34, 0.43, 0.1, 0.46, 0.43, 0.04, 0.035, S.iron); for (let i = 0; i < 9; i++) m.blob(-0.42 + i * 0.1, 0.02, 0.22 + 0.13 * (i % 3), 0.05, { c: pick([C.sand, P.woodPale], i), nu: 5, nv: 2, sq: 0.45, noAO: true }); });
  // Schiessbahn
  target(m, 1.42, -1.3, 0, 0.44, 0.74, 5, { team: true }); for (let i = 0; i < 3; i++) { m.box(0.96 + i * 0.41, 0, -1.72, 0.4, 0.34, 0.3, { ...S.straw, noAO: true }); if (i < 2) m.box(1.17 + i * 0.41, 0.34, -1.74, 0.4, 0.32, 0.28, { ...S.straw, noAO: true }); }
  m.fence(0.86, -1.1, 0.86, 0.2, { wicker: true, h: 0.46 }); m.fence(1.9, -1.5, 1.9, 1.3, { h: 0.42 }); m.at(1.8, 0, 0.95, 0, m => { m.barrel(0, 0, 0, 0.11, 0.34); for (let i = 0; i < 6; i++) m.beam(cos(i) * 0.05, 0.2, sin(i) * 0.05, cos(i) * 0.09, 0.74, sin(i) * 0.09, 0.02, { c: P.woodPale, open: true }); for (let i = 0; i < 6; i++) m.beam(cos(i) * 0.085, 0.66, sin(i) * 0.085, cos(i) * 0.092, 0.76, sin(i) * 0.092, 0.05, { c: pick([P.white, C.madder, P.white], i), tw: 0.014 }); });
  m.logs(-1.2, 0, 1.8, 1.1, 2, { r: 0.055, c: lin('#9a6a45') });
}

// Schaefter: lange offene Halle unter flachem Legschindeldach, Stangen auf Boecken, Wippdrehbank
function shafter(m, v) {
  const d = 1.75, h = 1.5; m.at(0, 0, -1.0, 0, m => {
    m.box(0, 0, 0, 3.7, 0.06, d + 0.06, { ...S.plkG, noAO: true }); m.box(-1.24, 0.06, 0, 1.2, h - 0.06, d - 0.06, { ...(v ? S.plkG : S.plk), skip: 'b' }); m.box(0.62, 0.06, -d / 2 + 0.06, 2.5, h - 0.06, 0.08, { ...S.plk, c: P.wood, ao: 0.9 }); m.box(1.81, 0.06, -0.3, 0.07, 0.8, 1.05, S.plk);
    for (const x of [-0.6, 0.6, 1.8]) for (const z of [d / 2 - 0.06, -d / 2 + 0.06]) { m.beam(x, 0, z, x, h, z, 0.13, S.oak); if (z > 0) for (const s of [-1, 1]) if (x + s * 0.4 < 1.9 && x + s * 0.4 > -0.7) m.beam(x + s * 0.03, h - 0.42, z, x + s * 0.36, h - 0.04, z, 0.075, S.oak); } for (const s of [-1, 1]) m.beam(-1.88, h + 0.02, s * (d / 2 - 0.06), 1.92, h + 0.02, s * (d / 2 - 0.06), 0.13, S.oak);
    stoneRoof(m, 0, h + 0.06, 0, 3.7, d, 0.72, { c: v ? lin('#8d8a78') : P.woodGrey }); for (const s of [-1, 1]) m.at(s * 1.82, h + 0.08, 0, s * PI / 2, m => gableTri(m, d, 0.7, 0.06, { ...S.plk, c: P.wood }));
    m.at(-1.24, 0, d / 2 - 0.03, 0, m => { m.door(-0.16, 0.06, 0, 0.48, 0.95); m.window(0.33, 0.66, 0.0, 0.22, 0.32, { shut: false }); shield(m, 0.33, 1.2, 0.02, 0.24, 0.3, 2); }); m.at(-1.84, 0, 0, -PI / 2, m => m.window(0, 0.66, 0.0, 0.34, 0.34, { shut: true, sc: P.white, team: 0.9 }));
    // Schaefte an der Rueckwand
    for (let r = 0; r < 3; r++) { for (const x of [-0.35, 0.6, 1.5]) m.beam(x, 0.5 + r * 0.3, -d / 2 + 0.08, x, 0.48 + r * 0.3, -d / 2 + 0.42, 0.045, S.oak); for (let i = 0; i < 4; i++) m.beam(-0.5 - 0.02 * i, 0.55 + r * 0.3, -d / 2 + 0.15 + i * 0.075, 1.72 - 0.04 * ((i + r) % 3), 0.55 + r * 0.3, -d / 2 + 0.15 + i * 0.075, 0.04, { c: pick([C.sand, P.woodPale, lin('#c49a62')], i + r) }); }
  });
  // Wippdrehbank: Bett, Docken, Wippstange; die Welle ist beweglich
  m.at(SCHAEFTER.dreh[0], 0.06, SCHAEFTER.dreh[1], 0, m => { for (const s of [-1, 1]) { m.beam(s * 0.5, 0, 0, s * 0.5, 0.60, 0, 0.09, S.oak); m.box(s * 0.5, 0, 0, 0.12, 0.06, 0.42, S.oak); } for (const z of [-0.07, 0.07]) m.beam(-0.62, 0.32, z, 0.62, 0.32, z, 0.07, S.oakL); m.beam(-0.55, 0.40, 0.13, 0.55, 0.40, 0.13, 0.035, S.oakL); for (const s of [-1, 1]) m.beam(s * 0.5, 0.40, 0.02, s * 0.5, 0.40, 0.15, 0.04, S.oakL); m.anchor('trittbrett', 0.13, 0.05, -0.1); m.beam(0.15, 0.06, 0.24, 0.24, 0.46, 0.02, 0.012, { c: P.linen, open: true }); m.beam(0.24, 0.46, -0.02, 0.24, 1.36, 0.1, 0.012, { c: P.linen, open: true }); m.anchor('shaft', 0, SCHAEFTER.achse, 0); });
  { const [x, z] = SCHAEFTER.bock; for (const q of [-0.32, 0.32]) { for (const k of [-1, 1]) m.beam(x + q, 0, z + k * 0.13, x + q, 0.43, z, 0.045, S.oak); m.beam(x + q, 0.16, z - 0.10, x + q, 0.16, z + 0.10, 0.035, S.oakL); } }
  // Die Schnitzbank trägt den abgelegten Schaft. Die Stange selbst kommt
  // aus werkstueck-handwerk.js, damit nach dem Abheben nur die Auflage bleibt.
  m.at(-0.48, 0, 0.79, PI + 0.12, m => {
    m.beam(-0.46, 0.32, 0, 0.46, 0.32, 0, 0.06, { ...S.plkP, tw: 0.2 });
    for (const x of [-0.36, 0.36]) {
      for (const s of [-1, 1]) m.beam(x, 0.32, s * 0.06, x * 1.06, 0, s * 0.16, 0.045, S.oakL);
      m.box(x, 0.34, 0, 0.065, 0.11, 0.14, S.oak);
      for (const s of [-1, 1]) m.box(x, 0.45, s * 0.045, 0.065, 0.048, 0.035, S.oakL);
    }
  });
  for (let i = 0; i < 12; i++) m.blob(-0.95 + (i % 6) * 0.13, 0.02, 0.95 + 0.11 * ((i / 6) | 0) + 0.05 * (i % 2), 0.055, { c: pick([C.sand, P.woodPale], i), nu: 5, nv: 2, sq: 0.45, noAO: true });
  // Langspiesse auf Boecken, Spiesse zusammengestellt
  m.at(-0.31, 0, 1.6, 0, m => { for (const x of [-1.25, 0.6]) { m.beam(x, 0, -0.2, x, 0.62, 0, 0.055, S.oak); m.beam(x, 0, 0.2, x, 0.62, 0, 0.055, S.oak); m.beam(x, 0.36, -0.24, x, 0.36, 0.24, 0.05, S.oak); } for (let i = 0; i < 6; i++) spear(m, -1.84 + 0.03 * (i % 3), 0.41, -0.19 + i * 0.076, 0.78 - 0.05 * (i % 2), 0.41, -0.19 + i * 0.076, 0.036, pick([C.sand, P.woodPale], i)); });
  spearCone(m, -1.52, 0.66, 6, 1.5, 0.3, C.sand); m.flag(-1.53, 1.6, 0.66, 0.42, 0.2, { pole: 0, cut: 1.4 }); m.logs(1.57, 0, 0.3, 0.7, 3, { r: 0.075, c: lin('#a08867') });
}
const latheShaft = m => {
  m.push(); m.rotZ(-PI / 2);
  m.cyl(0, -0.53, 0, 0.014, 0.017, 1.06, 7, { c: C.sand, lay: LAY.TIMBER, bottom: true });
  m.cyl(0, 0.225, 0, 0.02, 0.02, 0.03, 7, { c: P.leather });
  m.pop();
};

// Gerberei: Haus mit offenem Trockenboden, Gruben mit Lohbruehe und Kalk, aufgespannte Haeute, Haspelrad
function tanner(m, v) {
  const wall = v ? P.plasterGrey : P.plasterWarm, R = { c: v ? P.tileDark : P.tileOld, lay: LAY.TILE };
  m.at(-0.75, 0, -0.98, 0, m => {
    const w = 2.1, d = 1.7, y = 1.12, h = 0.82; m.box(0, 0, 0, w, 0.24, d, S.rubD); m.box(0, 0.24, 0, w - 0.06, y - 0.24, d - 0.06, { c: wall, lay: LAY.PLASTER, skip: 'bt' }); m.box(0, y, 0, w + 0.2, 0.09, d + 0.2, { ...S.plk, skip: '-' }); for (let i = 0; i < 6; i++) m.beam(-w / 2 + 0.1 + i * (w - 0.2) / 5, y - 0.05, -d / 2 - 0.14, -w / 2 + 0.1 + i * (w - 0.2) / 5, y - 0.05, d / 2 + 0.14, 0.08, S.oak);
    m.door(-0.48, 0.12, d / 2 - 0.03, 0.48, 0.94); m.box(-0.48, 0, d / 2 + 0.12, 0.6, 0.12, 0.26, S.cap); m.window(0.42, 0.5, d / 2 - 0.03, 0.36, 0.36, { shut: true, sc: P.white, team: 0.9 }); m.at(w / 2 - 0.03, 0, 0, PI / 2, m => m.window(0.2, 0.5, 0, 0.3, 0.34)); m.at(-w / 2 + 0.03, 0, 0, -PI / 2, m => m.window(0, 0.5, 0, 0.3, 0.34)); m.at(0, 0, -d / 2 + 0.03, PI, m => { m.window(-0.5, 0.5, 0, 0.3, 0.34); m.window(0.5, 0.5, 0, 0.3, 0.34); });
    // Trockenboden: Staender, Gelaender, Haeute auf Stangen
    const yy = y + 0.09, X = w / 2 + 0.03, Z = d / 2 + 0.03; for (const x of [-X, 0, X]) for (const z of [-Z, Z]) m.beam(x, yy, z, x, yy + h, z, 0.1, S.oak); for (const x of [-X, X]) m.beam(x, yy, 0, x, yy + h, 0, 0.1, S.oak); for (const s of [-1, 1]) { m.beam(-X, yy + 0.26, s * Z, X, yy + 0.26, s * Z, 0.05, S.oakL); m.beam(s * X, yy + 0.26, -Z, s * X, yy + 0.26, Z, 0.05, S.oakL); m.beam(-X - 0.05, yy + h, s * Z, X + 0.05, yy + h, s * Z, 0.11, S.oak); m.beam(s * X, yy + h, -Z, s * X, yy + h, Z, 0.1, S.oak); }
    const hd = [C.skin, C.skinD, C.skinP, P.leather, C.skin.map(k => k * 0.8)]; for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : PI, m => { for (let i = 0; i < 4; i++) drape(m, -0.78 + i * 0.52, yy + h - 0.06, Z - 0.1, 0.36, 0.58 + 0.08 * (i % 2), { c: hd[(i + (s > 0 ? 0 : 2)) % 5], n: 2, amp: 0.12, lay: LAY.PLAIN }); m.at(X - 0.1, 0, 0, PI / 2, m => { for (const x of [-0.42, 0.3]) drape(m, x, yy + h - 0.06, 0, 0.4, 0.6, { c: hd[x > 0 ? 1 : 3], n: 2, amp: 0.12, lay: LAY.PLAIN }); }); });
    m.box(0, yy, 0, w - 0.5, h, d - 0.6, { c: P.oak.map(k => k * 0.7), lay: LAY.PLANKS, skip: 'bt' }); m.hip(0, yy + h + 0.05, 0, w + 0.1, d + 0.1, 1.12, { ...R, ov: 0.24 }); m.at(0, yy + h + 0.42, 0.56, 0, m => { m.box(0, 0, 0, 0.5, 0.26, 0.5, { ...S.plk }); shed(m, 0, 0.26, 0.02, 0.5, 0.56, 0.16, { ...R, ov: 0.08 }); m.quad(vec(-0.18, 0.06, 0.255), vec(0.18, 0.06, 0.255), vec(0.18, 0.2, 0.255), vec(-0.18, 0.2, 0.255), { c: P.dark, noAO: true }); });
  });
  // runde Gruben: Rand aus Bohlen, unterschiedliche Bruehen
  [[-1.42, 0.62, lin('#9a5a26')], [-0.62, 0.86, lin('#6e2c1c')], [-1.38, 1.44, lin('#d9d8c6')]].forEach(([x, z, c], i) => { lathe(m, x, 0, z, [[0.44, 0], [0.42, 0.17], [0.35, 0.17], [0.34, 0.08]], 12, { ...S.rub, c: P.stone, noAO: true }); lathe(m, x, 0, z, [[0.35, 0.1], [0, 0.1]], 12, { c, noAO: true }); if (i < 2) m.beam(x - 0.3, 0.19, z + 0.1, x + 0.36, 0.19, z - 0.16, 0.04, S.oakL); if (i < 2) drape(m, x + 0.02, 0.2, z - 0.02, 0.22, 0.12, { c: hash2(i, 1) > 0.5 ? C.skin : P.leather, n: 1, amp: 0, lay: LAY.PLAIN }); });
  // Steingrube mit Haspelrad
  m.at(1.12, 0, -0.98, 0, m => { room(m, 0, 0, 1.36, 1.0, 0.3, 'nesw', S.ash, 0.13); flat(m, 0, 0.2, 0, 1.12, 0.78, { c: lin('#8a4a22') }); for (const s of [-1, 1]) { m.beam(s * 0.62, 0.28, -0.24, s * 0.62, 0.74, 0, 0.07, S.oak); m.beam(s * 0.62, 0.28, 0.24, s * 0.62, 0.74, 0, 0.07, S.oak); } m.anchor('reel', 0, 0.68, 0); for (const [x, z] of [[-0.42, 0.3], [0.34, -0.3], [0.46, 0.28]]) m.blob(x, 0.18, z, 0.13, { c: P.leather, nu: 6, nv: 2, sq: 0.35, noAO: true, noise: 0.3 }); });
  hide(m, 1.52, 0.5, -0.35, 0.8, 0.82, C.skinP, { tilt: 0.12 }); hide(m, 1.5, 1.38, -0.5, 0.8, 0.82, C.skin, { tilt: 0.12 });
  // Werktisch, Schabebaum, Lohhaufen. Haut und Leder darauf zeichnet js/render/werkstueck-handwerk.js
  { const [x, z] = GERBER.bock; m.beam(x - 0.24, 0.404, z, x + 0.24, 0.404, z, 0.088, S.pale); for (const s of [-1, 1]) for (const q of [-1, 1]) m.beam(x + s * 0.20, 0, z + q * 0.12, x + s * 0.18, 0.40, z, 0.045, S.oakL); m.beam(x - 0.16, 0.14, z, x + 0.16, 0.14, z, 0.035, S.oakL); }
  m.at(-0.45, 0, 1.60, 0, m => { m.push(); m.move(-0.36, 0.12, 0); m.rotZ(0.46); m.cyl(0, 0, 0, 0.01, 0.01, 0.01, 3, S.oak); m.push(); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 0.13, 0.13, 0.86, 9, { c: P.woodPale, lay: LAY.TIMBER, bottom: true }); m.pop(); m.pop(); for (const s of [-1, 1]) m.beam(0.24, 0.32, s * 0.08, 0.3, 0, s * 0.2, 0.05, S.oakL); });
  m.blob(-1.78, 0, 1.0, 0.2, { c: lin('#8c4f2c'), lay: LAY.SOIL, half: true, nu: 8, nv: 3, sq: 0.9, noAO: true }); m.barrel(0.22, 0, 0.12, 0.14, 0.36);
}
const tannerReel = k => { k.push(); k.rotZ(PI / 2); k.cyl(0, -0.7, 0, 0.035, 0.035, 1.4, 6, S.oak); k.pop(); for (let i = 0; i < 6; i++) { const a = i * PI / 3; for (const s of [-1, 1]) k.beam(s * 0.42, 0, 0, s * 0.42, cos(a) * 0.4, sin(a) * 0.4, 0.045, S.oakL); k.push(); k.rotX(a); k.box(0, 0.32, 0, 0.92, 0.13, 0.025, { ...S.plkP, skip: '-', rotUV: true }); k.pop(); } k.beam(0.7, 0, 0, 0.7, 0.24, 0, 0.035, S.iron); k.beam(0.68, 0.24, 0, 0.84, 0.24, 0, 0.04, S.oakL); };

// Weberei: zweistoeckiges Fachwerk, Webstuhl im offenen Hof, bunte Bahnen auf der Leine, Spinnrad
function weaver(m, v) {
  const wall = v ? P.plaster : lin('#eebfa4'), tc = v ? P.oak : C.oakRed, R = { c: v ? P.tileOld : P.tile, lay: LAY.TILE };
  m.at(-0.85, 0, -0.72, 0, m => {
    const w = 1.86, d = 2.1; m.box(0, 0, 0, w, 0.22, d, S.rub); m.box(0, 0.22, 0, w - 0.06, 0.96, d - 0.06, { c: v ? P.plasterOchre : P.plaster, lay: LAY.PLASTER, skip: 'bt' }); for (let i = 0; i < 6; i++) m.beam(-w / 2 + 0.12 + i * (w - 0.24) / 5, 1.13, -d / 2 - 0.1, -w / 2 + 0.12 + i * (w - 0.24) / 5, 1.13, d / 2 + 0.16, 0.085, { c: tc });
    frame(m, 0, 1.18, 0.02, w + 0.12, 0.96, d + 0.14, { s: 'B/W', n: 'w-w', e: '/w\\', w: '/ww\\' }, { c: wall, tc }); m.gable(0, 2.14, 0.02, w + 0.12, d + 0.14, 1.42, { axis: 'z', ...R, gable: false, sag: 0.03 }); for (const s of [1, -1]) m.at(0, 2.14, 0.02 + s * (d / 2 + 0.07), s > 0 ? 0 : PI, m => gableTF(m, w / 2 + 0.06, 1.42, wall, { tc }));
    m.door(-0.42, 0.12, d / 2 - 0.03, 0.48, 0.94, { arch: true }); m.box(-0.42, 0, d / 2 + 0.12, 0.62, 0.12, 0.28, S.cap); m.window(0.38, 0.52, d / 2 - 0.03, 0.44, 0.42, { shut: true, sc: P.white, team: 0.9, sill: true }); m.at(-w / 2 + 0.03, 0, 0, -PI / 2, m => m.window(0, 0.55, 0, 0.36, 0.36)); m.at(0, 0, -d / 2 + 0.03, PI, m => m.window(0, 0.55, 0, 0.36, 0.36)); m.chimney(0.4, 2.7, -0.55, 1.15, { t: 0.3 });
    // Kranbalken mit Tuchbahnen am Giebel
    m.beam(0, 3.2, d / 2 - 0.2, 0, 3.2, d / 2 + 0.62, 0.09, S.oak); m.beam(-0.42, 3.12, d / 2 + 0.52, 0.42, 3.12, d / 2 + 0.52, 0.05, S.oakL); drape(m, -0.22, 3.1, d / 2 + 0.52, 0.34, 1.0, { ...S.team, amp: 0.3 }); drape(m, 0.22, 3.1, d / 2 + 0.52, 0.34, 0.86, { c: C.weld, amp: 0.3 });
  });
  // Garnlager unter Pultdach
  m.at(1.0, 0, -1.27, 0, m => { m.box(0, 0, -0.46, 1.66, 1.62, 0.08, { ...S.plk, ao: 0.9 }); for (const s of [-1, 1]) m.beam(s * 0.78, 0, 0.42, s * 0.78, 1.42, 0.42, 0.1, S.oak); m.beam(-0.82, 1.42, 0.42, 0.82, 1.42, 0.42, 0.1, S.oak); shed(m, 0, 1.46, 0, 1.6, 0.96, 0.34, R); m.beam(-0.7, 0.5, -0.22, 0.7, 0.5, -0.22, 0.045, { ...S.plkP, tw: 0.4 }); for (const s of [-1, 1]) m.box(s * 0.66, 0, -0.22, 0.05, 0.48, 0.36, S.plk);
    [C.madder, C.weld, C.woad, C.green, C.violet, C.orange].forEach((c, i) => { m.push(); m.move(-0.56 + i * 0.225, 0.6, -0.38); m.rotX(PI / 2); m.cyl(0, 0, 0, 0.085, 0.085, 0.36, 8, { c, lay: LAY.CLOTH, noAO: true, topO: { c: P.linen } }); m.pop(); }); for (let i = 0; i < 3; i++) basket(m, -0.5 + i * 0.48, 0, 0.0, 0.17, 0.24, [P.white, P.cloth], { lay: LAY.CLOTH }); });
  loom(m, 1.12, 0.12, v ? C.woad : C.madder, C.weld);
  // Spinnrad: Bank und Stuetzen fest, Rad beweglich
  m.at(1.42, 0, 1.36, 0, m => { m.beam(-0.42, 0.34, 0, 0.36, 0.4, 0, 0.05, { ...S.plkP, tw: 0.16 }); for (const [x, z] of [[-0.36, 0.07], [-0.36, -0.07], [0.3, 0.07], [0.3, -0.07]]) m.beam(x, 0.36, z, x * 1.1, 0, z * 2.2, 0.04, S.oakL); for (const s of [-1, 1]) m.beam(0.1, 0.36, s * 0.07, 0.1, 0.66, s * 0.07, 0.04, S.oakL); m.beam(-0.34, 0.36, 0, -0.34, 0.72, 0, 0.04, S.oakL); m.blob(-0.34, 0.8, 0, 0.085, { ...S.white, nu: 6, nv: 4, sq: 1.4 }); m.anchor('spin', 0.1, 0.64, 0); });
  // Farbbottiche und Waescheleine
  tub(m, -1.64, 0, 0.72, 0.23, 0.34, C.woad); tub(m, -0.62, 0, 0.84, 0.23, 0.34, C.madder); m.beam(-1.72, 0.2, 0.76, -1.48, 0.72, 0.56, 0.035, S.oakL);
  // Leine mit zwei Bahnen, daneben das Trockengestell mit zwei Plätzen, Truhen fürs Garn (WEBEREI in js/data/gewerke-handwerk.js)
  { const z = 1.48, y = 1.52; for (const x of [-1.92, -1.18]) { m.beam(x, 0, z, x, y + 0.08, z, 0.06, S.oak); m.beam(x, 0, z - 0.2, x, y * 0.7, z, 0.045, S.oakL); } rope(m, vec(-1.92, y, z), vec(-1.18, y, z), 0.03, 4, 0.02); [[C.weld, 1.02], [C.woad, 1.1]].forEach(([c, k], i) => drape(m, -1.72 + i * 0.35, y - 0.04, z, 0.32, k, { c, amp: 0.5 }));
    const { A, B } = WEBEREI.gestell; for (const x of [A[0] - 0.19, (A[0] + B[0]) / 2, B[0] + 0.19]) { m.beam(x, 0, A[1] - 0.12, x, 0.60, A[1], 0.04, S.oakL); m.beam(x, 0, A[1] + 0.12, x, 0.60, A[1], 0.04, S.oakL); } m.beam(A[0] - 0.22, 0.595, A[1], B[0] + 0.22, 0.595, A[1], 0.036, S.pale);
    for (const [x, z] of WEBEREI.truhe) { room(m, x, z, 0.32, 0.24, 0.31, 'nesw', { ...S.plk, rotUV: true }, 0.03); flat(m, x, 0.26, z, 0.26, 0.18, { c: P.oak.map(k => k * 0.6), lay: LAY.PLANKS }); } }
}
const spinWheel = k => { k.wheel(0, 0, 0, 0.29, { t: 0.036, c: P.oakLight }); };

// Kerzenzieher: Strohdachhaus, Wachsschmelze mit Kupferkessel, drehbares Tauchrad, Gestelle voller Kerzen
function chandler(m, v) {
  const wall = v ? P.plasterOchre : P.plaster; m.at(0.82, 0, -1.02, 0, m => {
    const w = 2.0, d = 1.5; m.box(0, 0, 0, w + 0.05, 0.2, d + 0.05, S.rub); frame(m, 0, 0.2, 0, w, 1.06, d, { s: v ? 'dW.' : '.dB', e: '/W\\', w: '-w-', n: '/w\\' }, { c: wall, tc: v ? C.oakRed : P.oak }); thatch(m, 0, 1.27, 0, w, d, 1.24, { c: v ? P.thatchOld : P.thatch }); for (const s of [-1, 1]) m.at(s * w / 2, 1.27, 0, s * PI / 2, m => gableTF(m, d / 2, 1.2, wall, { tc: v ? C.oakRed : P.oak, k: 0.5 })); m.box(v ? -0.66 : 0, 0, d / 2 + 0.16, 0.6, 0.15, 0.26, S.cap);
    m.at(v ? 0 : -0.67, 1.12, d / 2 + 0.06, 0, m => { m.beam(0, 0, 0, 0, 0, 0.44, 0.045, S.iron); m.beam(0, -0.02, 0.3, 0, -0.1, 0.3, 0.015, S.iron); m.box(0, -0.42, 0.3, 0.05, 0.32, 0.3, { ...S.plkP, skip: '-' }); for (const s of [-1, 1]) { m.at(s * 0.03, -0.36, 0.3, s * PI / 2, m => { m.quad(vec(-0.03, 0.02, 0), vec(0.03, 0.02, 0), vec(0.03, 0.14, 0), vec(-0.03, 0.14, 0), { c: C.madder, noAO: true }); m.tri3(vec(-0.025, 0.15, 0), vec(0.025, 0.15, 0), vec(0, 0.22, 0), S.flame); }); } }); // Zunftzeichen Kerze
  });
  // Schmelzofen mit Schornstein
  m.at(-1.38, 0, -1.15, 0, m => { m.box(0, 0, 0, 0.92, 0.30, 0.86, S.rubD); m.box(0, 0.30, 0, 0.98, 0.07, 0.92, { ...S.brick, skip: '-' }); m.quad(vec(-0.18, 0.03, 0.436), vec(0.18, 0.03, 0.436), vec(0.18, 0.21, 0.436), vec(-0.18, 0.21, 0.436), { ...S.ember }); m.beam(-0.24, 0.25, 0.45, 0.24, 0.25, 0.45, 0.08, S.cap); lathe(m, 0, 0.30, 0.10, [[0.3, 0], [0.36, 0.1], [0.34, 0.3], [0.38, 0.34], [0.32, 0.34], [0.3, 0.24]], 12, { c: lin('#c4703a'), lay: LAY.METAL, smooth: true }); lathe(m, 0, 0.30, 0.10, [[0.31, 0.25], [0, 0.26]], 12, { c: C.wax, noAO: true }); m.chimney(-0.2, 0.30, -0.3, 2.22, { t: 0.3, c: C.brick, lay: LAY.BRICK }); m.anchor('fire', 0, 0.05, 0.45, { s: 0.24, kind: 'kesselfeuer', h: 0.16 }); m.anchor('steam', 0, 0.68, 0.10, { s: 0.42 }); m.beam(0.2, 0.50, 0.2, 0.42, 0.98, 0.1, 0.035, S.oakL); });
  // Auflage auf dem vorderen Rand des Kessels für die Wachskiste.
  m.box(-1.53, 0.625, -0.745, 0.29, 0.022, 0.21, S.plkP);
  // Tauchrad: Pfosten und Wanne fest, Armkreuz mit Kerzenreifen beweglich
  m.at(-1.18, 0, 0.88, 0, m => { m.cyl(0, 0, 0, 0.09, 0.06, 1.34, 7, S.oak); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; m.beam(cos(a) * 0.32, 0.03, sin(a) * 0.32, 0, 0.36, 0, 0.06, S.oak); } m.anchor('dip', 0, 1.3, 0); tub(m, 0.44, 0, 0.3, 0.22, 0.42, C.wax); });
  { const { A, B } = KERZEN.gestell; for (const x of [A[0] - 0.19, (A[0] + B[0]) / 2, B[0] + 0.19]) { m.beam(x, 0, A[1] - 0.12, x, 0.60, A[1], 0.04, S.oakL); m.beam(x, 0, A[1] + 0.12, x, 0.60, A[1], 0.04, S.oakL); } m.beam(A[0] - 0.22, 0.595, A[1], B[0] + 0.22, 0.595, A[1], 0.036, S.pale); } // Trockengestell (KERZEN in js/data/gewerke-handwerk.js)
  candleRack(m, 1.24, 0.74, 0, 1.0, { cols: [C.waxW, C.wax, C.madder] });
  m.at(0.82, 0, -0.06, 0, m => { for (const s of [-1, 1]) m.beam(s * 0.98, 1.0, -0.3, s * 0.98, 1.0, 0.1, 0.05, S.oakL); m.beam(-1.04, 1.0, 0.08, 1.04, 1.0, 0.08, 0.04, S.oakL); for (let i = 0; i < 14; i++) m.cyl(-0.9 + i * 0.138, 0.66, 0.08, 0.026, 0.018, 0.33, 4, { c: pick([C.wax, C.waxW, C.madder, C.waxW], i), noAO: true, skip: 't' }); });
  // Wachsscheiben, grosse Kerzen vor der Tuer
  m.at(-0.42, 0, 1.76, 0, m => { table(m, 0, 0, 0.8, 0.3, 0.42); for (let i = 0; i < 2; i++) for (let k = 0; k < 3 - i; k++) m.cyl(-0.24 + i * 0.24, 0.42 + k * 0.075, 0, 0.1, 0.1, 0.07, 9, { c: pick([C.wax, C.honey], i + k), noAO: true }); });
  // Zwei Gabeln halten den Reif hoch genug, dass die Kerzen frei hängen.
  for (const s of [-1, 1]) {
    const z = 1.76 + s * 0.13;
    m.box(-0.09, 0.42, z, 0.03, 0.18, 0.024, S.oakL);
    m.box(-0.09, 0.59, z, 0.075, 0.016, 0.025, S.oak);
  }
  for (const x of v ? [-0.24, 0.62] : [0.36, 1.26]) { m.cyl(x, 0, -0.02, 0.09, 0.06, 0.12, 8, S.iron); m.cyl(x, 0.12, -0.02, 0.055, 0.05, 0.52, 8, { c: x < 0.5 ? C.waxW : C.madder, noAO: true }); lathe(m, x, 0.66, -0.02, [[0, -0.02], [0.022, 0.03], [0, 0.1]], 5, { ...S.flame, smooth: true }); m.anchor('torch', x, 0.7, -0.02, { s: 0.12 }); }
}
const dipWheel = k => { k.cyl(0, -0.03, 0, 0.09, 0.09, 0.1, 8, { ...S.oakL, bottom: true }); for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = cos(a) * 0.5, z = sin(a) * 0.5; k.beam(0, 0.03, 0, cos(a) * 0.54, 0.03, sin(a) * 0.54, 0.045, S.oakL); k.beam(x, 0.02, z, x, -0.12, z, 0.012, { c: P.linen, open: true }); lathe(k, x, -0.14, z, [[0, 0], [0.125, 0], [0.125, 0.025], [0, 0.025]], 8, S.pale); for (let j = 0; j < 6; j++) { const b = j * PI / 3 + 0.3; k.cyl(x + cos(b) * 0.095, -0.44, z + sin(b) * 0.095, 0.022, 0.016, 0.3, 4, { c: i % 2 ? C.waxW : C.wax, skip: 't' }); } } };

// Kelter: Spindelpresse im Hof, Tretbottich, Faesser, Weinlaub am Haus
function winepress(m, v) {
  const R = { c: v ? P.tile : P.tileOld, lay: LAY.TILE }; m.at(-0.84, 0, -0.98, 0, m => {
    const w = 1.95, d = 1.62; m.box(0, 0, 0, w, 1.28, d, S.rub); m.box(0, 1.28, 0, w + 0.08, 0.08, d + 0.08, { ...S.cap, skip: '-' }); frame(m, 0, 1.36, 0, w, 0.62, d, { s: 'w-w', n: '/-\\', e: '/-\\', w: '/-\\' }, { c: v ? P.plasterOchre : P.plaster, tc: P.oakLight }); m.gable(0, 1.98, 0, w, d, 1.18, { ...R, gable: false, sag: 0.03 }); for (const s of [-1, 1]) m.at(s * w / 2, 1.98, 0, s * PI / 2, m => gableTF(m, d / 2, 1.18, v ? P.plasterOchre : P.plaster, { tc: P.oakLight, win: false }));
    m.at(0, 0, d / 2, 0, m => { m.door(0.1, 0, 0, 0.8, 1.12, { arch: true, sc: P.stoneCap }); shield(m, -0.72, 1.0, 0.0, 0.26, 0.34, 2); }); m.at(-w / 2, 0, 0, -PI / 2, m => m.archWindow(0.1, 0.6, 0, 0.24, 0.4)); m.at(0, 0, -d / 2, PI, m => m.archWindow(0, 0.6, 0, 0.24, 0.4));
    vine(m, vec(-0.88, 0.5, d / 2 + 0.05), vec(-0.5, 1.5, d / 2 + 0.07), 4, 0.19, [C.grape, C.grapeG], { grape: true }); vine(m, vec(-0.6, 1.42, d / 2 + 0.08), vec(0.92, 1.36, d / 2 + 0.08), 7, 0.19, [C.grape], { grape: true, arc: 0.1 }); m.beam(-0.93, 0, d / 2 + 0.05, -0.66, 1.3, d / 2 + 0.04, 0.05, { c: P.oakLight, lay: LAY.BARK });
  });
  // Fasslager unter Pultdach
  m.at(1.12, 0, -1.26, 0, m => { for (const s of [-1, 1]) { m.beam(s * 0.74, 0, 0.5, s * 0.74, 1.3, 0.5, 0.1, S.oak); m.beam(s * 0.74, 0, -0.5, s * 0.74, 1.62, -0.5, 0.1, S.oak); } m.beam(-0.8, 1.3, 0.5, 0.8, 1.3, 0.5, 0.1, S.oak); shed(m, 0, 1.34, 0, 1.5, 1.1, 0.36, R); bigBarrel(m, -0.36, 0, 0, 0.32, 0.86, { tap: true }); bigBarrel(m, 0.36, 0, 0, 0.32, 0.86, { tap: true, c: P.oakLight }); bigBarrel(m, 0, 0.5, -0.04, 0.26, 0.7, { cradle: false, c: P.woodPale }); });
  // Presse
  m.at(0.72, 0, 0.62, 0, m => {
    for (const z of [-0.3, 0.3]) m.beam(-0.86, 0.09, z, 0.86, 0.09, z, 0.17, S.oak); m.cyl(0, 0, 0, 0.54, 0.5, 0.3, 12, { c: P.stoneDark, lay: LAY.PLAIN }); lathe(m, 0, 0.3, 0, [[0.5, 0], [0.56, 0.1], [0.49, 0.1], [0.46, 0.04], [0, 0.04]], 12, { c: P.stone, noAO: true });
    for (let i = 0; i < 14; i++) { const a = 2 * PI * i / 14; m.at(cos(a) * 0.37, 0.36, sin(a) * 0.37, -a + PI / 2, m => m.box(0, 0, 0, 0.115, 0.34, 0.03, { ...S.pale, skip: 'b' })); } for (const y of [0.42, 0.62]) lathe(m, 0, y, 0, [[0.395, -0.022], [0.395, 0.022]], 14, S.iron);
    m.anchor('platte', 0, 0.70, 0);
    for (const s of [-1, 1]) { m.beam(s * 0.74, 0, 0, s * 0.74, 2.0, 0, 0.2, S.oak); m.beam(s * 0.74, 0.12, 0.3, s * 0.74, 0.82, 0.04, 0.09, S.oakL); m.beam(s * 0.74, 0.12, -0.3, s * 0.74, 0.82, -0.04, 0.09, S.oakL); m.beam(s * 0.86, 1.86, 0, s * 0.98, 1.86, 0, 0.1, S.oakL); } m.beam(-0.96, 1.82, 0, 0.96, 1.82, 0, 0.26, { ...S.oak, tw: 0.3 }); m.box(0, 1.6, 0, 0.36, 0.14, 0.34, { ...S.oakL, skip: '-' });
    m.anchor('screw', 0, 0.94, 0); m.beam(0.40, 0.36, 0.34, KELTER.auslauf[0] - 0.72, KELTER.auslauf[2] + 0.03, KELTER.auslauf[1] - 0.62, 0.05, { ...S.plkP, tw: 0.1 });
  });
  for (const s of [-1, 1]) m.beam(KELTER.auslauf[0] + s * 0.08, 0.012, KELTER.auslauf[1] + KELTER.most - 0.10, KELTER.auslauf[0] + s * 0.08, 0.012, KELTER.auslauf[1] + KELTER.most + 0.10, 0.024, S.oakL); // Lagerhölzer: Hier liegt das Fass unter der Mostrinne
  // Rolle für das Zugseil an einem Ausleger der Presse, Tritt und Haltestange am Bottich, Lagerhölzer für die leeren Fässer (KELTER in js/data/gewerke-handwerk.js)
  { const [sx, sz] = KELTER.seil, y = KELTER.rolle, [tx, tz, th] = KELTER.tritt, [gx, gy] = KELTER.stange, [, bz] = KELTER.bottich, [rx, rz] = KELTER.reihe; m.beam(-0.02, y + 0.08, 0.60, sx + 0.01, y + 0.08, sz + 0.06, 0.08, S.oak); m.beam(-0.02, y - 0.30, 0.66, 0.04, y + 0.05, 0.94, 0.05, S.oakL); m.box(sx, y - 0.02, sz, 0.05, 0.08, 0.09, S.iron); m.beam(sx, y, sz, sx, 0.14, sz, 0.018, { c: C.rope, open: true });
    m.box(tx, 0, tz, 0.26, th, 0.30, { ...S.plk }); for (const s of [-1, 1]) m.beam(gx, 0, bz + s * 0.52, gx, gy + 0.05, bz + s * 0.52, 0.05, S.oakL); m.beam(gx, gy, bz - 0.56, gx, gy, bz + 0.56, 0.042, S.oakL); for (const s of [-1, 1]) m.beam(rx - 0.12, 0.012, rz + s * 0.07, rx + (KELTER.zahl - 0.3) * KELTER.je, 0.012, rz + s * 0.07, 0.024, S.oakL); }
  // Tretbottich mit leerem Boden, was darin ist, zeichnet js/render/werkstueck-handwerk.js. Koerbe
  m.at(-1.12, 0, 0.98, 0, m => { lathe(m, 0, 0, 0, [[0.5, 0], [0.56, 0.36], [0.5, 0.36], [0.49, 0.2]], 14, { c: P.wood, lay: LAY.PLANKS }); lathe(m, 0, 0, 0, [[0.5, 0.205], [0, 0.208]], 14, { c: lin('#76583f'), lay: LAY.PLANKS, noAO: true }); for (const y of [0.09, 0.27]) lathe(m, 0, 0, 0, [[0.505 + y * 0.17, y - 0.02], [0.51 + y * 0.17, y + 0.02]], 14, S.iron); });
  basket(m, -1.72, 0, 1.72, 0.18, 0.26, [C.grapeG, C.grape]);
}
const pressplatte = k => { k.cyl(0, 0, 0, 0.33, 0.33, 0.06, 12, { ...S.plkP, bottom: true }); k.box(0, 0.06, 0, 0.5, 0.09, 0.2, S.oak); k.box(0, 0.15, 0, 0.26, 0.09, 0.26, S.oakL); };
const pressScrew = k => { lathe(k, 0, 0, 0, [[0.085, 0], [0.085, 1.28], [0.06, 1.34], [0, 1.34]], 9, { ...S.pale }); for (let i = 0; i < 9; i++) { k.push(); k.move(0, 0.3 + i * 0.115, 0); k.rotZ(0.16); lathe(k, 0, 0, 0, [[0.082, -0.03], [0.108, 0], [0.082, 0.03]], 8, { c: P.wood, lay: LAY.TIMBER }); k.pop(); } k.cyl(0, 0.05, 0, 0.13, 0.13, 0.17, 9, { ...S.oakL, bottom: true }); k.beam(-0.56, 0.13, 0, 0.56, 0.13, 0, 0.07, { c: P.woodPale }); };

// Zeidlerei: Strohhuette, zwei Bienenstaende, Koerbe mit Strohhauben, Klotzbeute, Blumenwiese
function bees(m, v) {
  const pal = v ? [C.violet, C.pink, C.weld, P.white] : [C.madder, C.weld, P.white, C.violet], th = v ? P.thatchOld : P.thatch;
  m.at(-1.5, 0, -1.5, 0, m => {
    const w = 1.56, d = 1.5; m.box(0, 0, 0, w + 0.05, 0.16, d + 0.05, S.rub); m.box(0, 0.16, 0, w, 1.0, d, { ...(v ? { c: P.plasterOchre, lay: LAY.PLASTER } : S.plk), skip: 'bt' }); for (const x of [-1, 1]) for (const z of [-1, 1]) m.beam(x * w / 2, 0.1, z * d / 2, x * w / 2, 1.16, z * d / 2, 0.12, S.oak); thatch(m, 0, 1.14, 0, w, d, 1.22, { c: th, og: 0.12 }); for (const s of [-1, 1]) m.at(s * w / 2, 1.14, 0, s * PI / 2, m => gableTF(m, d / 2, 1.2, P.wood, { lay: LAY.PLANKS, k: 0.5 }));
    m.at(0, 0, d / 2, 0, m => { m.door(-0.3, 0.1, 0.005, 0.46, 0.92); m.window(0.36, 0.55, 0.005, 0.28, 0.3, { shut: true, sc: P.white, team: 0.9, sill: true }); m.box(-0.3, 0, 0.14, 0.56, 0.1, 0.24, S.cap); }); m.at(-w / 2, 0, 0, -PI / 2, m => m.window(0, 0.55, 0.005, 0.28, 0.3)); m.chimney(0.42, 1.5, -0.3, 1.1, { t: 0.26 });
  });
  hiveStand(m, 1.12, -2.08, 0, 2.1, 5); hiveStand(m, 2.08, 0.1, -PI / 2, 1.9, 4); m.anchor('swarm', 1.12, 0.95, -1.6); m.anchor('swarm', 1.6, 0.95, 0.1); m.anchor('swarm', -1.7, 0.9, 1.0);
  // Koerbe mit Hauben auf Stubben
  for (const [x, z, a] of [[-2.05, 0.35, 0.9], [-2.1, 1.15, 1.2], [-1.75, 1.9, 2.2]]) m.at(x, 0, z, a, m => { m.cyl(0, 0, 0, 0.2, 0.18, 0.3, 8, { c: P.wood, lay: LAY.BARK, topO: { c: C.sand, lay: LAY.TIMBER } }); m.cyl(0, 0.3, 0, 0.25, 0.25, 0.035, 8, { ...S.plkP, bottom: true }); skep(m, 0, 0.335, 0, 0.2, true); });
  // Klotzbeute: ausgehoehlter Stamm mit Dach
  m.at(-0.2, 0, -2.15, 0.1, m => { m.cyl(0, 0, 0, 0.24, 0.21, 1.15, 9, { c: lin('#8d6c4a'), lay: LAY.BARK }); m.box(0, 0.45, 0.2, 0.12, 0.46, 0.05, S.pale); disc(m, 0, 0.36, 0.232, 0.03, 6, { c: P.dark, noAO: true }); lathe(m, 0, 1.03, 0, [[0.36, 0], [0.05, 0.34], [0, 0.36]], 8, { c: P.thatch, lay: LAY.THATCH, noAO: true }); });
  // Honigtisch: Toepfe, Wachsscheiben, Wabenrahmen
  m.at(-1.15, 0, 0.12, 0, m => { table(m, 0, 0, 0.9, 0.36, 0.46); for (const [x, c] of [[-0.36, C.clay], [-0.17, lin('#a85c3a')]]) { lathe(m, x, 0.46, 0, [[0.05, 0], [0.085, 0.08], [0.06, 0.15], [0.07, 0.18], [0.045, 0.18]], 8, { c, smooth: true, noAO: true }); lathe(m, x, 0.46, 0, [[0.055, 0.165], [0, 0.17]], 8, { c: C.honey, noAO: true }); } }); // was er gerade presst und formt: js/render/werkstueck-hof.js
  // Blumenwiese in Streifen, dazwischen Laufwege
  const F = [[0.35, -1.0], [1.68, -0.86], [0.28, -0.8], [-0.3, -0.62], [0.2, -0.5], [0.95, 0.72], [0.95, 1.12], [1.4, 1.2], [1.6, 1.42], [0.85, 1.68], [1.4, 1.9], [2.05, 1.6], [2.15, 2.1], [1.85, 2.2], [-0.34, 0.72], [-1.12, 1.62], [-1.25, 1.22], [-0.8, 2.0], [-1.25, 2.1], [-2.15, 2.25], [-2.2, -0.35], [2.2, -1.35], [-0.35, -1.5]];
  F.forEach(([x, z], i) => flowers(m, x, z, 0.17 + 0.06 * hash2(i, 4, 8), i % 4 === 3 ? [P.white, C.weld] : [pick(pal, i), pick(pal, i), pick(pal, i + 1)], 6));
  m.fence(-2.42, 2.44, -0.6, 2.44, { wicker: true, h: 0.34 }); m.fence(0.6, 2.44, 2.42, 2.44, { wicker: true, h: 0.34 }); m.fence(2.42, 2.44, 2.42, 1.2, { wicker: true, h: 0.34 }); m.fence(-2.42, 2.44, -2.42, -0.6, { wicker: true, h: 0.34 });
}

// Schaeferei: niedriger Strohstall, Schaeferkarren, Raufe und Trog, Wolle auf der Leine
function sheep(m, v) {
  const th = v ? P.thatch : P.thatchOld; m.at(-2.02, 0, -2.5, 0, m => {
    const w = 2.7, d = 1.7; m.box(0, 0, 0, w + 0.05, 0.22, d + 0.05, S.rub); room(m, 0, 0, w, d, 1.16, 'new', { ...(v ? { c: P.plasterWarm, lay: LAY.PLASTER } : { ...S.plk, rotUV: true }) }, 0.1, 0.2); m.box(0.98, 0.2, d / 2 - 0.05, 0.74, 1.16, 0.1, { ...S.plk }); m.box(-1.05, 0.2, d / 2 - 0.05, 0.6, 1.16, 0.1, { ...S.plk });
    for (const x of [-w / 2 + 0.02, -0.75, 0.6, w / 2 - 0.02]) m.beam(x, 0.1, d / 2 - 0.02, x, 1.36, d / 2 - 0.02, 0.13, S.oak); m.beam(-w / 2, 1.3, d / 2, w / 2, 1.3, d / 2, 0.13, S.oak); m.box(-0.08, 0.2, -0.3, 1.2, 0.5, 0.7, { ...S.straw, noAO: true, ao: 0.8 }); m.box(-0.08, 0.02, 0.5, 1.3, 0.21, 0.7, { ...S.straw, noAO: true });
    thatch(m, 0, 1.38, 0, w, d, 1.16, { c: th, sag: 0.07 }); for (const s of [-1, 1]) m.at(s * w / 2, 1.36, 0, s * PI / 2, m => gableTF(m, d / 2, 1.16, P.wood, { lay: LAY.PLANKS, k: 0.5, win: false })); m.at(w / 2, 0, 0, PI / 2, m => m.window(0, 0.62, 0.01, 0.3, 0.3));
    for (const [a, x] of [[-1.15, -0.72], [1.15, 0.57]]) m.at(x, 0.22, d / 2 + 0.02, a > 0 ? 0.5 : -0.5, m => { m.box(Math.sign(a) * 0.3, 0, 0.02, 0.58, 0.46, 0.05, { ...S.plkP, skip: '-' }); m.beam(Math.sign(a) * 0.05, 0.06, 0.055, Math.sign(a) * 0.56, 0.4, 0.055, 0.05, S.oakL); }); // halbe Tueren
    m.window(0.98, 0.6, d / 2, 0.24, 0.26, { shut: true, sc: P.white, team: 0.9 });
  });
  // Schaeferkarren: Huettchen auf Raedern mit Tonnendach
  m.at(2.28, 0, -2.42, -0.32, m => {
    const w = 1.5, d = 0.92; for (const x of [-0.45, 0.45]) { m.beam(x, 0.27, -d / 2 - 0.08, x, 0.27, d / 2 + 0.08, 0.07, S.oak); for (const s of [-1, 1]) m.wheel(x, 0.27, s * (d / 2 + 0.1), 0.27, { t: 0.055 }); } m.box(0, 0.36, 0, w, 0.08, d, { ...S.oakL, skip: '-' }); m.box(0, 0.44, 0, w - 0.06, 0.72, d - 0.06, { c: v ? P.white : lin('#c9dcc6'), lay: LAY.PLANKS, skip: 'bt' });
    const n = 6, R = d / 2 + 0.06, at = i => { const a = PI * i / n; return [cos(a) * R, sin(a) * 0.36]; }; for (let i = 0; i < n; i++) { const [z0, y0] = at(i), [z1, y1] = at(i + 1), X = w / 2 + 0.1; m.quad(vec(-X, 1.16 + y0, z0), vec(X, 1.16 + y0, z0), vec(X, 1.16 + y1, z1), vec(-X, 1.16 + y1, z1), { c: v ? P.tile : P.shingle, lay: LAY.SHINGLE }); for (const s of [-1, 1]) { const A = vec(s * (w / 2 - 0.03), 1.16, 0), B = vec(s * (w / 2 - 0.03), 1.16 + y0 * 0.94, z0 * 0.9), D = vec(s * (w / 2 - 0.03), 1.16 + y1 * 0.94, z1 * 0.9), k = { c: v ? P.white : lin('#c9dcc6'), lay: LAY.PLANKS }; s > 0 ? m.tri3(A, D, B, k) : m.tri3(A, B, D, k); m.beam(s * X, 1.15 + y0, z0, s * X, 1.15 + y1, z1, 0.05, S.oakL); } }
    m.at(0, 0, d / 2 - 0.03, 0, m => { m.door(-0.3, 0.46, 0.0, 0.4, 0.74); m.window(0.34, 0.68, 0.0, 0.26, 0.26, { shut: true, sc: P.white, team: 0.95 }); m.stairs(-0.3, 0, 0.3, 0.42, 0.36, 0.34, 2, { lay: LAY.PLANKS, c: P.wood }); }); m.cyl(0.42, 1.36, -0.12, 0.045, 0.045, 0.36, 7, S.iron); m.anchor('smoke', 0.42, 1.8, -0.12, { s: 0.6 }); m.beam(w / 2, 0.38, 0, w / 2 + 0.5, 0.06, 0, 0.06, S.oakL);
  });
  // Schurplatz: Wolle auf der Leine, Korb, Saecke
  for (const x of [-0.42, 1.18]) m.beam(x, 0, -3.1, x, 1.3, -3.1, 0.06, S.oak); rope(m, vec(-0.42, 1.24, -3.1), vec(1.18, 1.24, -3.1), 0.05, 4, 0.02); for (let i = 0; i < 4; i++) drape(m, -0.18 + i * 0.38, 1.2, -3.1, 0.32, 0.5 + 0.1 * (i % 2), { c: pick([P.white, lin('#e8dcc6'), P.white, lin('#a08d78')], i), n: 2, amp: 0.25 });
  basket(m, 0.1, 0, -2.5, 0.22, 0.26, [P.white, P.cloth], { lay: LAY.LEAF }); m.sack(-0.3, 0, -2.75, 0.19, { c: P.cloth }); /* der Sack, in den er stopft, steht rechts vom Korb: js/render/werkstueck-hof.js */ m.beam(0.75, 0.24, -2.15, 1.45, 0.24, -2.15, 0.05, { ...S.plkP, tw: 0.36 }); for (const x of [0.82, 1.38]) m.box(x, 0, -2.15, 0.06, 0.23, 0.3, S.oakL);
  // Raufe und Trog am Rand der Weide
  m.at(3.12, 0, 0.6, -PI / 2, m => { for (const s of [-1, 1]) { m.beam(s * 0.7, 0, -0.18, s * 0.7, 0.72, 0.16, 0.055, S.oak); m.beam(s * 0.7, 0, 0.18, s * 0.7, 0.72, -0.16, 0.055, S.oak); } for (const z of [-0.18, 0.18]) { m.beam(-0.76, 0.66, z, 0.76, 0.66, z, 0.05, S.oakL); for (let i = 0; i < 7; i++) m.beam(-0.6 + i * 0.2, 0.3, z * 0.2, -0.6 + i * 0.2, 0.66, z, 0.025, { ...S.oakL, open: true }); } m.beam(-0.7, 0.3, 0, 0.7, 0.3, 0, 0.05, S.oakL); m.blob(0, 0.58, 0, 0.3, { ...S.straw, sq: 0.6, nu: 9, nv: 5, noAO: true }); m.blob(0.36, 0.56, 0, 0.24, { ...S.straw, sq: 0.6, nu: 8, nv: 5, noAO: true }); m.blob(-0.38, 0.56, 0, 0.24, { ...S.straw, sq: 0.6, nu: 8, nv: 5, noAO: true }); });
  m.at(-3.08, 0, 1.0, PI / 2, m => { room(m, 0, 0, 1.2, 0.36, 0.28, 'nesw', { c: P.stone, lay: LAY.PLAIN }, 0.07); flat(m, 0, 0.21, 0, 1.08, 0.24, { c: C.water }); });
  // Zaun mit Gatter
  const f = { h: 0.52, rails: [0.36, 0.72] }; m.fence(-3.4, 3.4, -0.8, 3.4, f); m.fence(0.8, 3.4, 3.4, 3.4, f); m.fence(3.4, 3.4, 3.4, -3.35, f); m.fence(-3.4, 3.4, -3.4, -1.55, f); m.fence(-0.55, -3.4, 3.4, -3.4, f); for (const s of [-1, 1]) m.beam(s * 0.8, 0, 3.4, s * 0.8, 0.9, 3.4, 0.11, S.oak);
  for (const s of [-1, 1]) m.at(s * 0.8, 0, 3.31, s < 0 ? PI - 0.2 : 0.2, m => { for (const y of [0.16, 0.46]) m.beam(0.04, y, 0, 0.78, y, 0, 0.045, S.pale); for (const x of [0.06, 0.42, 0.76]) m.beam(x, 0.08, 0, x, 0.56, 0, 0.045, S.pale); m.beam(0.08, 0.14, 0.01, 0.74, 0.48, 0.01, 0.04, S.pale); });
  for (const [x, z, r] of [[2.9, 2.9, 0.2], [-2.9, 2.75, 0.22], [2.75, -1.35, 0.16]]) m.blob(x, r * 0.4, z, r, { c: P.rock, lay: LAY.ROCK, nu: 7, nv: 4, sq: 0.7 });
}

// Weinberg: Winzerhaus mit Aussentreppe und Weinlaube, Lesewagen; rechts die Rebzeilen (field)
function vineyard(m, v) {
  const R = { c: v ? P.tileOld : P.tile, lay: LAY.TILE }, wall = v ? P.plasterOchre : P.plaster; m.at(-2.5, 0, -2.2, 0, m => {
    const w = 2.3, d = 2.0; m.box(0, 0, 0, w + 0.1, 1.05, d + 0.1, { ...S.rub, taper: 0.05 }); m.box(0, 1.05, 0, w + 0.04, 0.07, d + 0.04, { ...S.cap, skip: '-' }); m.box(0, 1.12, 0, w - 0.06, 0.98, d - 0.06, { c: wall, lay: LAY.PLASTER, skip: 'b' }); halfHip(m, 0, 2.08, 0, w, d, 1.3, { ...R, f: 0.52, og: 0.2, wall: { c: wall, lay: LAY.PLASTER } }); for (const s of [-1, 1]) m.at(s * w / 2, 2.08, 0, s * PI / 2, m => { halfTF(m, d / 2, 1.3, 0.52); m.window(0, 0.2, 0.01, 0.24, 0.3); }); m.chimney(-0.62, 2.7, -0.35, 1.05, { t: 0.32 });
    m.at(0, 0, d / 2, 0, m => { m.door(0.42, 0, 0.04, 0.72, 0.96, { arch: true, sc: P.stoneCap }); m.door(-0.62, 1.12, -0.03, 0.46, 0.86); m.window(0.5, 1.38, -0.03, 0.38, 0.38, { shut: true, sc: P.white, team: 0.9, sill: true }); m.box(-0.62, 0, 0.36, 0.86, 1.1, 0.62, { ...S.rub, topO: { c: P.stoneCap, lay: LAY.PLAIN } }); m.at(-0.62, 0, 0.67, 0, m => m.stairs(0, 0, 0.52, 0.62, 0.95, 1.05, 6, { c: P.stoneCap })); m.beam(-0.22, 1.1, 0.6, -0.22, 1.62, 0.6, 0.06, S.oak); m.beam(-0.22, 1.6, 0.6, -0.22, 1.6, 0.04, 0.05, S.oak); });
    m.at(w / 2 - 0.03, 0, 0, PI / 2, m => { m.window(-0.4, 1.38, 0, 0.3, 0.38, { shut: true, sc: P.white, team: 0.9 }); m.window(0.45, 1.38, 0, 0.3, 0.38, { shut: true, sc: P.white, team: 0.9 }); m.archWindow(0, 0.5, 0.07, 0.24, 0.34); }); m.at(-w / 2 + 0.03, 0, 0, -PI / 2, m => m.window(0, 1.38, 0, 0.3, 0.38)); m.at(0, 0, -d / 2 + 0.03, PI, m => { m.window(-0.5, 1.38, 0, 0.3, 0.38); m.window(0.5, 1.38, 0, 0.3, 0.38); });
  });
  // Weinlaube vor dem Kellertor
  m.at(-1.55, 0, -0.45, 0, m => { for (const [x, z] of [[-0.5, 0.78], [0.55, 0.78], [0.55, -0.42]]) m.beam(x, 0, z, x, 1.36, z, 0.08, S.oakL); for (const z of [-0.6, -0.12, 0.34, 0.8]) m.beam(-0.62, 1.4, z, 0.68, 1.4, z, 0.06, S.oakL); for (const x of [-0.5, 0.55]) m.beam(x, 1.35, -0.68, x, 1.35, 0.92, 0.07, S.oakL); for (const z of [-0.45, 0.02, 0.42, 0.82]) vine(m, vec(-0.66, 1.46, z), vec(0.7, 1.46, z), 5, 0.19, [C.grape, C.violet], { grape: true, arc: 0.04 }); table(m, 0.02, 0.2, 0.62, 0.3, 0.42); lathe(m, -0.1, 0.42, 0.2, [[0.05, 0], [0.075, 0.07], [0.035, 0.15], [0.05, 0.19], [0, 0.17]], 7, { c: C.clay, smooth: true }); });
  // Lesewagen, Faesser, Koerbe
  cart(m, -2.75, 1.55, 0.35, { l: 1.0, w: 0.62, load: m => { tub(m, -0.08, 0.42, 0, 0.29, 0.34, C.grape, { lay: LAY.LEAF }); for (let i = 0; i < 6; i++) m.blob(-0.08 + cos(i * 2.4) * 0.15, 0.76, sin(i * 2.4) * 0.15, 0.08, { c: pick([C.grape, C.violet, C.grapeG], i), nu: 5, nv: 3, noAO: true }); } }); bigBarrel(m, -3.62, 0, 0.3, 0.26, 0.7, { tap: true }); basket(m, -1.72, 0, 2.62, 0.19, 0.3, [C.grape, C.violet]); basket(m, -1.56, 0, 2.8, 0.17, 0.26, [C.grapeG]); basket(m, -2.14, 0, 2.86, 0.17, 0.26, [C.grape, C.violet]);
  // Trockenmauern und Vogelscheuche
  const dry = (x, z, w, d, h) => m.box(x, 0, z, w, h, d, { ...S.rub, c: P.stoneWarm, taper: 0.04 }); dry(1.55, -3.36, 4.7, 0.24, 0.42); dry(3.86, 0, 0.24, 6.4, 0.42); dry(2.05, 3.36, 3.7, 0.24, 0.32); dry(-3.86, 1.6, 0.22, 3.4, 0.4); dry(-2.6, 3.36, 2.4, 0.24, 0.32);
  m.at(-3.48, 0, 2.9, 0, m => { bush(m, 0, 0, 0, 0.26, { bloom: [C.rose, C.madder] }); bush(m, 0.02, 0, -0.5, 0.2, { bloom: [P.white, C.pink] }); }); for (const s of [-1, 1]) { m.box(-0.6 + s * 0.68, 0, 3.32, 0.3, 0.66, 0.3, S.ashD); m.box(-0.6 + s * 0.68, 0.66, 3.32, 0.36, 0.07, 0.36, { ...S.cap, skip: '-' }); }
  m.at(-0.75, 0, -2.9, 0.4, m => { m.beam(0, 0, 0, 0, 1.15, 0, 0.05, S.oakL); m.beam(-0.42, 0.82, 0, 0.42, 0.82, 0, 0.045, S.oakL); lathe(m, 0, 0, 0, [[0.26, 0.42], [0.13, 0.86], [0, 0.9]], 7, { c: C.woad, lay: LAY.CLOTH, noAO: true }); for (const s of [-1, 1]) m.beam(s * 0.1, 0.82, 0, s * 0.36, 0.78, 0, 0.13, { c: C.woad, lay: LAY.CLOTH }); m.blob(0, 1.02, 0, 0.11, { ...S.straw, nu: 7, nv: 4, noAO: true }); lathe(m, 0, 1.06, 0, [[0.22, 0], [0.09, 0.05], [0.07, 0.17], [0, 0.18]], 8, { c: P.thatchOld, lay: LAY.STRAW, noAO: true }); });
}

// =====================================================================================================================
// Hof
// =====================================================================================================================

// Hofkueche: achteckiger Kuechenturm mit Dampflaterne und vier Schloten, offene Speisekammer mit Schinken, Bratspiess, Kraeuterbeet, Vorratspritsche (slot)
function kitchen(m, v) {
  const R = v ? { c: P.slate, lay: LAY.SLATE } : { c: P.tileOld, lay: LAY.TILE }, R2 = { c: v ? P.tileOld : P.tile, lay: LAY.TILE }, wall = v ? P.plasterOchre : P.plaster;
  m.at(-1.14, 0, -1.12, 0, m => {
    const r = 1.22, F = { flat: true, a0: PI / 8 }, ap = r * cos(PI / 8);
    lathe(m, 0, 0, 0, [[r + 0.1, 0], [r + 0.05, 0.3], [r, 0.35], [r, 1.7]], 8, { ...S.rub, ...F }); lathe(m, 0, 1.6, 0, [[r, 0], [r + 0.09, 0.05], [r + 0.09, 0.15], [r - 0.1, 0.15]], 8, { ...S.cap, ...F });
    lathe(m, 0, 1.72, 0, [[r - 0.12, 0.04], [r + 0.27, -0.11], [r + 0.27, -0.02]], 8, { ...S.oak, ...F }); lathe(m, 0, 1.72, 0, [[r + 0.27, -0.02], [0.84, 0.6], [0.38, 1.42]], 8, { ...R, ...F });
    // Dampflaterne
    lathe(m, 0, 1.72, 0, [[0.29, 1.3], [0.29, 1.84]], 8, { c: P.dark, ...F }); for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; m.beam(cos(a) * 0.34, 3.08, sin(a) * 0.34, cos(a) * 0.34, 3.56, sin(a) * 0.34, 0.06, S.oak); } for (const y of [3.2, 3.36]) lathe(m, 0, y, 0, [[0.35, 0], [0.31, 0.06]], 8, { ...S.oakL, ...F });
    lathe(m, 0, 3.54, 0, [[0.25, 0.03], [0.5, -0.05], [0.5, 0.01], [0, 0.74]], 8, { ...R, ...F }); finial(m, 0, 4.24, 0, 0.34); m.anchor('steam', 0, 3.5, 0, { s: 0.6 });
    for (const q of [1, 3, 5, 7]) { const a = q * PI / 4; m.at(cos(a) * (ap - 0.16), 1.74, sin(a) * (ap - 0.16), PI / 2 - a, m => m.chimney(0, 0, 0, 1.28, { t: 0.27, c: C.brick, lay: LAY.BRICK, smoke: { s: 0.7 } })); }
    m.door(0, 0, ap, 0.58, 1.12, { arch: true, sc: P.stoneCap }); m.box(0, 0, ap + 0.14, 0.76, 0.09, 0.3, S.cap); for (const a of [PI / 4, -PI / 4, -PI / 2]) m.at(0, 0, 0, a, m => lancet(m, 0, 0.66, ap, 0.26, 0.54, { fc: P.stoneCap })); m.at(0, 0, 0, PI, m => lancet(m, 0, 0.66, ap, 0.26, 0.54)); shield(m, 0, 1.38, ap + 0.03, 0.28, 0.34, v ? 3 : 1);
  });
  // Speisekammer: unten offen, oben Fachwerk
  m.at(1.12, 0, -1.4, 0, m => {
    const w = 2.36, d = 1.76, h = 1.2; m.box(0.04, 0, 0.1, w - 0.1, 0.06, d - 0.06, { ...S.cobble, noAO: false }); room(m, 0, 0, w, d, h, 'ne', S.rub, 0.16); for (const x of [-1.1, 0.02, 1.1]) { m.beam(x, 0, d / 2 - 0.06, x, h, d / 2 - 0.06, 0.13, S.oak); if (x < 1) m.beam(x + 0.04, h - 0.4, d / 2 - 0.06, x + 0.38, h - 0.04, d / 2 - 0.06, 0.075, S.oak); if (x > -1) m.beam(x - 0.04, h - 0.4, d / 2 - 0.06, x - 0.38, h - 0.04, d / 2 - 0.06, 0.075, S.oak); }
    m.box(0, h - 0.02, 0, w + 0.04, 0.12, d + 0.06, { ...S.oak, skip: '-' }); frame(m, 0, h + 0.1, 0, w + 0.06, 0.84, d + 0.08, { s: 'WxB', e: '/w\\', n: '/ww\\' }, { c: wall, tc: v ? P.oak : C.oakRed }); m.gable(0.06, h + 0.94, 0, w + 0.18, d + 0.08, 1.16, { ...R2, gable: false, sag: 0.02 }); m.at(w / 2 + 0.03, h + 0.94, 0, PI / 2, m => gableTF(m, d / 2 + 0.04, 1.16, wall, { tc: v ? P.oak : C.oakRed })); m.at(-w / 2 + 0.03, h + 0.94, 0, -PI / 2, m => gableTri(m, d, 1.14, 0.04, { c: wall, lay: LAY.PLASTER }));
    // Schinken, Wuerste, Kraeuter am Balken; Regal mit Toepfen
    ham(m, -0.72, h - 0.02, d / 2 - 0.2); ham(m, -0.5, h - 0.02, d / 2 - 0.24, 0.9); sausages(m, -0.22, h - 0.06, d / 2 - 0.2, 0.32); herbs(m, 0.4, h - 0.02, d / 2 - 0.2); herbs(m, 0.55, h - 0.02, d / 2 - 0.24, C.weld); herbs(m, 0.7, h - 0.02, d / 2 - 0.2, P.leafDark); m.beam(-1.05, h - 0.06, d / 2 - 0.22, 1.05, h - 0.06, d / 2 - 0.22, 0.035, S.oakL);
    m.beam(-0.95, 0.62, -d / 2 + 0.36, 0.98, 0.62, -d / 2 + 0.36, 0.05, { ...S.plkP, tw: 0.36 }); for (const x of [-0.9, 0.05, 0.95]) m.box(x, 0, -d / 2 + 0.36, 0.06, 0.6, 0.32, S.oakL); for (let i = 0; i < 6; i++) lathe(m, -0.76 + i * 0.32, 0.645, -d / 2 + 0.36, [[0.06, 0], [0.1, 0.1], [0.07, 0.19], [0.08, 0.22], [0.05, 0.22]], 7, { c: pick([C.clay, lin('#a85c3a'), C.sand, P.copper], i), smooth: true, noAO: true });
    m.barrel(-0.55, 0.06, -0.28, 0.17, 0.42); m.sack(0.5, 0.06, -0.3, 0.19); m.sack(0.86, 0.06, -0.22, 0.17, { c: P.linen });
  });
  // Bratplatz: Glut, Gabelstuetzen, Tropfpfanne; Spiess mit Braten dreht sich
  m.at(-1.55, 0, 0.98, 0, m => { campfire(m, 0, 0, 0.36); m.push(); m.scale(1.5, 1, 1); m.pop(); for (const s of [-1, 1]) { m.beam(s * 0.62, 0, 0, s * 0.62, 0.6, 0, 0.055, S.oak); for (const q of [-1, 1]) m.beam(s * 0.62, 0.54, 0, s * 0.62, 0.72, q * 0.09, 0.04, S.oak); m.beam(s * 0.62, 0, 0.2, s * 0.62, 0.36, 0.01, 0.045, S.oakL); } m.anchor('spit', 0, 0.64, 0); });
  // Anrichte mit Broten, Kohl, Fisch
  m.at(0.62, 0, 0.02, 0, m => { table(m, 0, 0, 1.1, 0.42, 0.46); for (let i = 0; i < 3; i++) m.blob(-0.4 + i * 0.13, 0.5, -0.08 + (i % 2) * 0.12, 0.075, { c: C.bread, sq: 0.7, nu: 6, nv: 3, noAO: true, noise: 0.06 }); for (let i = 0; i < 2; i++) m.blob(0.04 + i * 0.15, 0.53, -0.06 + i * 0.07, 0.085, { c: lin('#9db85a'), lay: LAY.LEAF, nu: 6, nv: 4, noAO: true }); m.box(0.38, 0.46, 0.02, 0.24, 0.03, 0.26, S.pale); m.beam(0.3, 0.505, 0.0, 0.46, 0.505, 0.05, 0.05, { c: lin('#b8565a') }); m.beam(0.4, 0.5, -0.09, 0.52, 0.5, -0.09, 0.02, { ...S.steel, tw: 0.045 }); });
  // Kraeuterbeete
  bed(m, -1.56, 2.06, 1.62, 0.66, [lin('#7fae4c'), P.leaf, lin('#93b06a')], { dx: 0.17, r: 0.085, fill: (m, x, y, z, c, i) => { m.blob(x, 0.17, z, 0.082, { c, lay: LAY.LEAF, nu: 5, nv: 3, noAO: true }); if (i % 2) m.blob(x + 0.02, 0.26, z, 0.04, { c: pick([C.violet, C.weld, P.white], i), nu: 4, nv: 2, noAO: true }); } });
  // Vorratspritsche fuer Honig, Wildbret und Wein
  m.at(1.93, 0, 0.98, 0, m => { m.box(0, 0.08, 0, 1.06, 0.07, 2.96, { ...S.plkP, skip: '-' }); for (const z of [-1.3, 0, 1.3]) m.box(0, 0, z, 1.0, 0.08, 0.12, S.oak); for (const z of [-1.46, -0.49, 0.49, 1.46]) m.beam(0.5, 0, z, 0.5, 0.52, z, 0.07, S.oak); for (const y of [0.3, 0.48]) m.beam(0.5, y, -1.48, 0.5, y, 1.48, 0.05, S.oakL); for (const z of [-0.98, 0, 0.98]) m.anchor('slot', -0.02, 0.15, z); });
  m.barrel(-2.28, 0, 0.36, 0.15, 0.38); m.at(-2.26, 0, 1.16, PI / 2, m => m.logs(0, 0, 0, 0.62, 3, { r: 0.065 }));
}
const roast = k => {
  k.beam(-0.74, 0, 0, 0.72, 0, 0, 0.035, S.iron); k.beam(0.72, -0.01, 0, 0.72, 0.13, 0, 0.032, S.iron); k.beam(0.7, 0.12, 0, 0.88, 0.12, 0, 0.04, S.pale); const c = { c: lin('#b4632f'), smooth: true };
  k.push(); k.rotZ(-PI / 2); lathe(k, 0, -0.36, 0, [[0, 0], [0.09, 0.03], [0.14, 0.16], [0.145, 0.42], [0.1, 0.56], [0.06, 0.68], [0.052, 0.73], [0, 0.73]], 9, { ...c, col: i => (i % 3 ? {} : { c: lin('#c98346') }) }); k.pop();
  for (const x of [-0.24, 0.14]) for (const z of [-0.07, 0.07]) k.beam(x, -0.1, z, x + 0.05, -0.23, z * 1.2, 0.05, { c: lin('#9c5227') }); for (const z of [-1, 1]) k.tri3(vec(0.2, 0.07, z * 0.05), vec(0.27, 0.05, z * 0.07), vec(0.19, 0.17, z * 0.11), { c: lin('#9c5227') }), k.tri3(vec(0.27, 0.05, z * 0.07), vec(0.2, 0.07, z * 0.05), vec(0.19, 0.17, z * 0.11), { c: lin('#9c5227') });
};

// Kemenate: helles Steinhaus mit steilem Dach, Vieleckerker, Wendeltreppenturm, Rosenbogen und Tanzterrasse
function bower(m, v) {
  const st = { c: v ? lin('#e3d2ad') : lin('#ded3bd'), lay: LAY.ASHLAR }, R = v ? { c: P.tile, lay: LAY.TILE } : { c: P.slate, lay: LAY.SLATE }, trim = { c: lin('#f0e6cf'), lay: LAY.PLAIN };
  m.at(-0.34, 0, -0.78, 0, m => {
    const w = 2.5, d = 1.96, h = 2.36; m.box(0, 0, 0, w + 0.14, 0.24, d + 0.14, { ...S.ashD, taper: 0.03 }); m.box(0, 0.24, 0, w, h - 0.24, d, { ...st, skip: 'bt' }); m.box(0, 1.2, 0, w + 0.09, 0.07, d + 0.09, { ...trim, skip: '-' }); m.box(0, h - 0.04, 0, w + 0.18, 0.12, d + 0.18, { ...trim, skip: '-' });
    m.hip(0, h + 0.1, 0, w + 0.06, d + 0.06, 1.7, { ...R, ov: 0.2 }); for (const s of [-1, 1]) finial(m, s * 0.27, h + 1.78, 0, 0.36);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const q of i % 2 ? [1] : [-1, 1]) m.box(s * (w / 2 - 0.08), 0.28 + i * 0.34, q * (d / 2 - 0.08), 0.24 + 0.08 * (i % 2), 0.17, 0.24 + 0.08 * ((i + 1) % 2), trim);
    dormer(m, 0.42, h + 0.42, d / 2 - 0.12, 0.42, 0.44, 0.62, R, { c: P.plaster, lay: LAY.PLASTER }); m.chimney(-0.92, h + 0.3, -0.42, 1.35, { t: 0.28, c: P.plaster, lay: LAY.PLASTER }); m.chimney(0.75, h + 0.3, -0.5, 1.25, { t: 0.28, c: P.plaster, lay: LAY.PLASTER });
    m.at(0, 0, d / 2, 0, m => { // Schauseite
      m.door(0.42, 0, 0.0, 0.54, 1.06, { arch: true, sc: lin('#f0e6cf'), c: lin('#7d4a2c') }); for (const x of [-0.98, -0.66]) lancet(m, x, 0.5, 0, 0.2, 0.5, { fc: lin('#f0e6cf') }); m.box(-0.82, 0.42, 0.03, 0.66, 0.06, 0.1, trim); for (const x of [0.3, 0.6]) lancet(m, x, 1.48, 0, 0.21, 0.6, { fc: lin('#f0e6cf') }); m.beam(0.45, 1.48, 0.05, 0.45, 1.94, 0.05, 0.05, trim); m.box(0.45, 1.4, 0.04, 0.74, 0.07, 0.12, trim); m.banner(0.89, 2.2, 0.0, 0.2, 0.72);
      // Erker auf Kragstein
      m.at(-0.5, 0, 0, 0, m => { const r = 0.46, F = { flat: true, a0: 0, a1: PI }, ap = r * cos(PI / 6); lathe(m, 0, 0, 0, [[0.06, 0.94], [0.26, 1.04], [r, 1.26], [r + 0.04, 1.26], [r + 0.04, 1.34], [r, 1.34]], 3, { ...trim, ...F }); lathe(m, 0, 0, 0, [[r, 1.34], [r, 2.12]], 3, { ...st, ...F }); lathe(m, 0, 0, 0, [[r - 0.1, 2.14], [r + 0.08, 2.1], [r + 0.08, 2.18]], 6, { ...trim, flat: true }); lathe(m, 0, 0, 0, [[r + 0.08, 2.18], [0.2, 2.62], [0, 3.08]], 6, { ...R, flat: true }); finial(m, 0, 2.98, 0.03, 0.26);
        for (const a of [0, PI / 3, -PI / 3]) m.at(0, 0, 0, a, m => { lancet(m, 0, 1.48, ap, 0.25, 0.52, { fc: P.gold }); m.box(0, 1.36, ap + 0.05, 0.36, 0.05, 0.09, S.plkP); for (let i = 0; i < 3; i++) m.blob(-0.1 + i * 0.1, 1.43, ap + 0.06, 0.05, { c: pick([C.rose, C.madder, C.pink], i), nu: 5, nv: 3, noAO: true, lay: LAY.LEAF }); }); });
    });
    m.at(-w / 2, 0, 0, -PI / 2, m => { for (const x of [-0.4, 0.4]) { lancet(m, x, 0.5, 0, 0.2, 0.5, { fc: lin('#f0e6cf') }); lancet(m, x, 1.48, 0, 0.22, 0.58, { fc: lin('#f0e6cf') }); } }); m.at(0, 0, -d / 2, PI, m => { for (const x of [-0.7, 0, 0.7]) lancet(m, x, 1.48, 0, 0.22, 0.58, { fc: lin('#f0e6cf') }); }); m.at(w / 2, 0, 0, PI / 2, m => lancet(m, 0.42, 1.48, 0, 0.22, 0.58, { fc: lin('#f0e6cf') }));
  });
  // Wendeltreppenturm
  m.at(1.22, 0, -0.5, 0, m => { const r = 0.52; lathe(m, 0, 0, 0, [[r + 0.08, 0], [r + 0.03, 0.26], [r, 0.3], [r, 3.1]], 12, { ...st, smooth: true }); lathe(m, 0, 1.75, 0, [[r, 0], [r + 0.045, 0.02], [r + 0.045, 0.07], [r, 0.09]], 12, trim); lathe(m, 0, 3.1, 0, [[r - 0.1, 0], [r + 0.14, -0.06], [r + 0.14, 0.02], [0.24, 0.86], [0, 1.6]], 12, { ...R, smooth: true, col: (i, k) => (k < 2 ? { c: lin('#f0e6cf'), lay: LAY.PLAIN } : {}) }); finial(m, 0, 4.62, 0, 0.3); m.flag(0.015, 4.92, 0, 0.5, 0.22, { pole: 0, cut: 1.2 }); [[0.5, 0.75], [0.1, 1.3], [-0.3, 2.1], [0.9, 2.55]].forEach(([a, y]) => m.at(0, 0, 0, a, m => lancet(m, 0, y, r - 0.01, 0.13, 0.36, { fc: lin('#f0e6cf') }))); });
  // Terrasse, Rosen, Bank
  m.box(0.04, 0, 1.08, 2.62, 0.05, 1.5, { c: lin('#cfc3ab'), lay: LAY.COBBLE, taper: 0.03, noAO: true });
  const rose = [C.rose, C.madder, C.pink, P.white]; vine(m, vec(-1.5, 0.35, 0.24), vec(-1.42, 2.0, 0.26), 5, 0.18, rose, { per: 2 }); for (const [x, r] of [[-1.42, 0.24], [-0.98, 0.21]]) bush(m, x, 0, 0.42, r, { bloom: rose, n: 7 }); for (const [x, z] of [[-1.74, 0.92], [-1.74, 1.56], [1.72, 0.62], [1.74, 1.16]]) bush(m, x, 0, z, 0.21, { bloom: rose, n: 5 });
  m.at(-1.16, 0, 1.24, PI / 2, m => { for (const s of [-1, 1]) { for (const z of [-0.1, 0.1]) m.beam(s * 0.56, 0, z, s * 0.56, 1.16, z, 0.045, { ...S.white, open: true }); for (const y of [0.3, 0.65]) m.beam(s * 0.56, y, -0.12, s * 0.56, y, 0.12, 0.03, { ...S.white, open: true }); } for (let i = 0; i < 5; i++) { const a = PI * i / 5, b = PI * (i + 1) / 5; for (const z of [-0.1, 0.1]) m.beam(cos(a) * 0.56, 1.16 + sin(a) * 0.38, z, cos(b) * 0.56, 1.16 + sin(b) * 0.38, z, 0.045, { ...S.white, open: true }); } for (const s of [-1, 1]) vine(m, vec(s * 0.6, 0.1, 0), vec(s * 0.58, 1.05, 0), 3, 0.11, rose, { per: 2 }); vine(m, vec(-0.56, 1.2, 0), vec(0.56, 1.2, 0), 5, 0.15, rose, { per: 2, arc: 0.36 }); });
  m.at(-1.12, 0.05, 1.24, PI / 2, m => { m.box(0, 0.19, 0, 0.84, 0.06, 0.26, { ...trim, skip: '-' }); for (const s of [-1, 1]) m.box(s * 0.28, 0, 0, 0.1, 0.19, 0.2, trim); });
}

// Spielmannsbuehne: Bretterbuehne mit gemalter Kulisse, Streifendach, Vorhang in Herrschaftsfarbe, Baenke fuers Publikum
function stage(m, v) {
  const h = 0.5, w = 3.3, d = 1.5, z0 = -1.08, str = [S.team, S.white]; m.at(0, 0, z0, 0, m => {
    m.box(0, 0, 0, w, h - 0.05, d, { c: P.wood, lay: LAY.PLANKS, skip: 'bt' }); m.beam(-w / 2 - 0.05, h - 0.03, 0, w / 2 + 0.05, h - 0.03, 0, 0.06, { ...S.plkP, tw: d + 0.12 }); valance(m, vec(-w / 2, h - 0.07, d / 2 + 0.03), vec(w / 2, h - 0.07, d / 2 + 0.03), 12, 0.3, [{ c: v ? C.weld : C.madder }, S.white, S.team, S.white]);
    // Pfosten und Streifendach
    const X = w / 2 - 0.06, yb = 2.05, yf = 2.4, D = 0.0; for (const s of [-1, 1]) { m.beam(s * X, 0, D - 0.06, s * X, yf + 0.02, D - 0.06, 0.1, S.oak); m.beam(s * X, 0, -d / 2 + 0.06, s * X, yb, -d / 2 + 0.06, 0.1, S.oak); m.beam(s * X, yb, -d / 2, s * X, yf, D, 0.08, S.oak); finial(m, s * X, yf + 0.02, D - 0.06, 0.3); } m.beam(-X, yf - 0.02, D - 0.06, X, yf - 0.02, D - 0.06, 0.08, S.oak); m.beam(-X, yb, -d / 2 + 0.06, X, yb, -d / 2 + 0.06, 0.08, S.oak);
    const T = (x, k) => vec(x, yb + 0.06 + (yf - yb) * k - 0.05 * sin(PI * k), -d / 2 - 0.12 + (d / 2 + D + 0.2) * k); for (let k = 0; k < 3; k++) stripes(m, T(-X - 0.12, (k + 1) / 3), T(X + 0.12, (k + 1) / 3), T(X + 0.12, k / 3), T(-X - 0.12, k / 3), 10, str); valance(m, T(-X - 0.12, 1), T(X + 0.12, 1), 10, 0.2, [S.white, S.team]); for (const s of [-1, 1]) valance(m, s > 0 ? T(X + 0.12, 1) : T(-X - 0.12, 0), s > 0 ? T(X + 0.12, 0) : T(-X - 0.12, 1), 3, 0.18, [S.white, S.team]);
    // Kulisse: Himmel, Huegel, Sonne, kleine Burg
    m.at(0, h, -d / 2 + 0.13, 0, m => { const f = (x0, y0, x1, y1, c, z = 0) => m.quad(vec(x0, y0, z), vec(x1, y0, z), vec(x1, y1, z), vec(x0, y1, z), { c, noAO: true, lay: LAY.CLOTH }), BH = 1.46, bw = X - 0.08; f(-bw, 0, bw, BH, v ? lin('#efc987') : lin('#9cc3dd')); m.quad(vec(bw, 0, -0.03), vec(-bw, 0, -0.03), vec(-bw, BH, -0.03), vec(bw, BH, -0.03), { c: P.linen, lay: LAY.CLOTH }); for (const x of [-0.8, 0, 0.8]) m.beam(x, 0, -0.06, x, BH, -0.06, 0.05, S.oakL); m.beam(-bw, BH, -0.015, bw, BH, -0.015, 0.05, S.oakL); for (const x of [-bw, bw]) m.beam(x, 0, -0.015, x, BH, -0.015, 0.05, S.oakL);
      const hill = (cx, r, sy, c, z) => { for (let i = 0; i < 8; i++) { const a = PI * i / 8, b = PI * (i + 1) / 8; m.tri3(vec(cx, 0, z), vec(cx + cos(a) * r, sin(a) * r * sy, z), vec(cx + cos(b) * r, sin(b) * r * sy, z), { c, noAO: true, lay: LAY.CLOTH }); } }; hill(-0.62, 0.86, 0.72, lin('#8fae62'), 0.01); hill(0.82, 0.66, 0.6, lin('#6f9650'), 0.018); disc(m, 0.86, 1.02, 0.006, 0.2, 12, { c: v ? lin('#d9542f') : C.weld, noAO: true }); f(-0.92, 0.6, -0.34, 0.94, lin('#f3ead6'), 0.024); for (const x of [-0.92, -0.34]) { f(x - 0.09, 0.56, x + 0.09, 1.12, lin('#e6d8bb'), 0.03); m.tri3(vec(x - 0.13, 1.12, 0.032), vec(x + 0.13, 1.12, 0.032), vec(x, 1.36, 0.032), { c: lin('#b5452f'), noAO: true }); } f(-0.69, 0.6, -0.57, 0.8, lin('#6a4a36'), 0.03); });
    // Vorhaenge gerafft
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) { const x = s * (X - 0.12 - i * 0.12), z = D - 0.16 - (i % 2) * 0.05, z2 = D - 0.16 - ((i + 1) % 2) * 0.05, x2 = x - s * 0.12, k = 0.55; const a = [vec(x, yf - 0.08, z), vec(x2, yf - 0.08, z2), vec(s * (X - 0.1 - i * 0.05), h + 0.86, z), vec(s * (X - 0.1 - (i + 1) * 0.05), h + 0.86, z2), vec(s * (X - 0.1 - i * 0.075), h + 0.02, z), vec(s * (X - 0.1 - (i + 1) * 0.075), h + 0.02, z2)]; cloth(m, a[2], a[3], a[1], a[0], S.team); cloth(m, a[4], a[5], a[3], a[2], S.team); } m.beam(s * (X - 0.06), h + 0.86, D - 0.12, s * (X - 0.34), h + 0.86, D - 0.12, 0.05, S.gold); }
    // Die Spielleute bringen Laute und Bälle selbst mit.
    m.push(); m.move(1.24, h, 0.42); lathe(m, 0, 0, 0, [[0.17, 0], [0.17, 0.26], [0, 0.26]], 10, { c: C.madder, noAO: true, col: (i, k) => (k ? { c: P.white } : i % 2 ? { c: C.weld } : {}) }); m.pop(); m.at(-1.22, h, 0.36, 0.3, m => { m.crate(0, 0, 0, 0.32); });
    m.stairs(0.5, 0, d / 2 + 0.25, 0.56, h - 0.04, 0.5, 3, { c: P.woodPale, lay: LAY.PLANKS });
  });
  for (const s of [-1, 1]) torch(m, s * 1.8, 1.3, 0.02, 1);
  // Baenke, Wimpelschnuere, Sammelhut
  for (const [x, z, w] of [[-0.95, 0.86, 1.5], [-0.95, 1.46, 1.5], [1.4, 0.86, 0.86], [1.4, 1.46, 0.86]]) { m.beam(x - w / 2, 0.25, z, x + w / 2, 0.25, z, 0.05, { ...S.plkP, tw: 0.2 }); for (const s of [-1, 1]) m.box(x + s * (w / 2 - 0.1), 0, z, 0.06, 0.24, 0.18, S.oakL); }
  for (const s of [-1, 1]) { m.cyl(s * 1.86, 0, 1.84, 0.045, 0.035, 1.9, 6, S.oakL); m.at(s * 1.86, 1.9, 1.84, s > 0 ? PI : 0, m => m.flag(0, 0, 0, 0.46, 0.24, { pole: 0.34, cut: 1.2 })); bunting(m, vec(s * 1.59, 2.44, -1.14), vec(s * 1.86, 1.86, 1.84), 0.2, 11, [S.team, { c: C.weld }, S.white, { c: C.madder }]); } bunting(m, vec(-1.86, 1.86, 1.84), vec(1.86, 1.86, 1.84), 0.22, 14, [{ c: C.weld }, S.team, { c: C.madder }, S.white]);
  lathe(m, 0.98, 0, 0.42, [[0.15, 0.01], [0.09, 0.03], [0.1, 0.13], [0.07, 0.13], [0.06, 0.05]], 8, { c: C.green, noAO: true }); for (let i = 0; i < 4; i++) m.blob(0.96 + 0.05 * (i % 2), 0.07, 0.4 + 0.02 * i, 0.028, { ...S.gold, nu: 5, nv: 2, sq: 0.5, noAO: true });
}

// Zehntscheune: hohe Fachwerkscheune mit Torgiebel und Aufzug, Garben, Waage, Zaehltisch, Karren
function tithe(m, v) {
  const wall = v ? P.plasterWarm : P.plaster, tc = v ? P.oak : C.oakRed, R = v ? { c: P.thatch, lay: LAY.THATCH, th: 0.15, edge: P.thatch.map(k => k * 0.8) } : { c: P.tileOld, lay: LAY.TILE }; m.at(-0.1, 0, -0.98, 0, m => {
    const w = 4.3, d = 2.7, y = 0.42, h = 1.16, H = 2.5, T = y + h; m.box(0, 0, 0, w + 0.1, y, d + 0.1, { ...S.rub, taper: 0.03 }); frame(m, 0, y, 0, w, h, d, { s: 'x/..\\x', n: '/x-x-x\\', e: '/w-\\', w: '/w-\\' }, { c: wall, tc, t: 0.11 }); halfHip(m, 0, T, 0, w, d, H, { ...R, f: 0.56, ov: 0.26, og: 0.2, wall: { c: wall, lay: LAY.PLASTER } }); for (const s of [-1, 1]) m.at(s * w / 2, T, 0, s * PI / 2, m => { halfTF(m, d / 2, H, 0.56, tc); for (const x of [-0.28, 0.28]) m.window(x, 0.34, 0.01, 0.24, 0.34, { cross: false }); });
    // Tordurchfahrt mit eigenem Giebel
    m.at(0, 0, d / 2, 0, m => { const gw = 1.62, gd = 0.62, gh = 1.98; for (const s of [-1, 1]) m.box(s * (gw / 2 - 0.09), 0, gd / 2, 0.18, 0.5, gd, S.rub); m.box(0, 1.42, gd / 2, gw, gh - 1.42, gd, { c: wall, lay: LAY.PLASTER, skip: 'nt' }); for (const s of [-1, 1]) { m.box(s * (gw / 2 - 0.09), 0.5, gd / 2, 0.16, 0.94, gd, { c: wall, lay: LAY.PLASTER, skip: 'bt' }); m.beam(s * (gw / 2 - 0.09), 0.5, gd + 0.01, s * (gw / 2 - 0.09), gh, gd + 0.01, 0.14, { c: tc }); m.beam(s * (gw / 2 - 0.12), 1.08, gd + 0.01, s * 0.36, 1.42, gd + 0.01, 0.09, { c: tc }); } for (const yy of [1.46, gh - 0.04]) m.beam(-gw / 2, yy, gd + 0.01, gw / 2, yy, gd + 0.01, 0.13, { c: tc });
      m.quad(vec(-0.66, 0, 0.03), vec(0.66, 0, 0.03), vec(0.66, 1.42, 0.03), vec(-0.66, 1.42, 0.03), { c: P.dark, noAO: true }); flat(m, 0, 0.02, 0.32, 1.26, 0.6, { ...S.plkG }); for (const s of [-1, 1]) m.at(s * 0.64, 0.03, gd + 0.02, s > 0 ? -0.5 : 0.5, m => { m.box(s * 0.32, 0, 0.0, 0.62, 1.34, 0.05, { ...S.plkP, skip: '-' }); for (const yy of [0.25, 1.05]) m.beam(s * 0.04, yy, 0.035, s * 0.6, yy, 0.035, 0.07, S.oakL); m.beam(s * 0.06, 0.28, 0.034, s * 0.58, 1.02, 0.034, 0.06, S.oakL); m.at(s * 0.32, 0.72, 0.045, 0, m => shield(m, 0, 0, 0, 0.26, 0.32, 0)); });
      m.gable(0, gh, 0.02, gw, 1.24, 1.0, { ...R, axis: 'z', gable: false, og: 0.16 }); m.at(0, gh, gd + 0.005, 0, m => { gableTF(m, gw / 2, 1.0, wall, { tc, win: false, k: 0.62 }); m.box(0, 0.1, 0.03, 0.36, 0.44, 0.04, S.plkP); });
      // Aufzugbalken mit Rolle und Sack
      m.beam(0, gh + 0.78, gd - 0.2, 0, gh + 0.78, gd + 0.5, 0.1, { c: tc }); m.push(); m.move(-0.03, gh + 0.66, gd + 0.42); m.rotZ(-PI / 2); m.cyl(0, 0, 0, 0.07, 0.07, 0.06, 8, { ...S.oakL, bottom: true }); m.pop(); m.beam(0, gh + 0.7, gd + 0.48, 0, 1.36, gd + 0.48, 0.02, { c: P.linen, open: true }); m.sack(0, 1.0, gd + 0.48, 0.17); });
    m.at(0, 0, -d / 2, PI, m => { for (const x of [-1.4, 0, 1.4]) m.slit(x, y + 0.5, 0.012, 0.3); });
  });
  // Garben, Saecke, Koerbe an der Wand; Heu quillt aus dem Tor
  m.blob(-0.5, 0.06, 0.52, 0.3, { ...S.straw, sq: 0.5, nu: 8, nv: 4, noAO: true }); for (const [x, z, y] of [[-1.3, 0.72, 0], [-1.62, 0.66, 0], [-1.94, 0.74, 0], [-1.48, 1.0, 0], [-1.8, 1.02, 0]]) sheaf(m, x, y, z, 0.62, x < -1.6 ? P.hay : lin('#dcbf68'));
  for (const [x, z] of [[1.2, 0.7], [1.55, 0.66], [1.9, 0.72], [1.38, 1.0], [1.74, 1.02]]) m.sack(x, 0, z, 0.19, { c: x > 1.6 ? P.linen : lin('#c9b48a') }); m.sack(1.56, 0.32, 0.84, 0.18);
  // Zaehltisch mit Buch und Muenzen, Kornwaage
  m.at(1.86, 0, 1.96, PI / 2, m => { table(m, 0, 0, 0.96, 0.42, 0.46); m.box(-0.18, 0.46, 0.02, 0.3, 0.035, 0.22, { c: P.white }); m.box(-0.18, 0.455, 0.02, 0.34, 0.02, 0.26, { c: C.madder }); for (let i = 0; i < 4; i++) m.cyl(0.14 + (i % 2) * 0.09, 0.46, -0.06 + ((i / 2) | 0) * 0.1, 0.03, 0.03, 0.03 + 0.02 * i, 7, S.gold); m.cyl(0.38, 0.46, 0.04, 0.05, 0.04, 0.08, 7, { c: P.oak }); m.beam(0.38, 0.52, 0.04, 0.45, 0.72, 0.0, 0.016, { c: P.white }); });
  m.at(-0.6, 0, 1.5, 0.35, m => { m.box(0, 0, 0, 0.42, 0.07, 0.3, S.oak); m.beam(0, 0.05, 0, 0, 1.08, 0, 0.07, S.oak); m.beam(-0.42, 1.02, 0, 0.42, 0.94, 0, 0.05, S.iron); for (const [x, y] of [[-0.4, 1.0], [0.4, 0.94]]) { for (const [a, b] of [[-0.13, 0], [0.09, 0.1], [0.09, -0.1]]) m.beam(x, y, 0, x + a, y - 0.46, b, 0.012, { ...S.iron, open: true }); lathe(m, x, y - 0.5, 0, [[0, 0], [0.05, 0], [0.16, 0.05], [0.14, 0.05], [0, 0.02]], 8, { c: lin('#b98a3e'), lay: LAY.METAL }); } m.blob(-0.4, 0.55, 0, 0.1, { c: P.hay, sq: 0.6, nu: 6, nv: 3, noAO: true }); m.box(0.4, 0.46, 0, 0.12, 0.1, 0.12, S.iron); });
  cart(m, -1.88, 1.64, -0.55, { load: m => { for (let i = 0; i < 3; i++) m.at(-0.28 + i * 0.26, 0.44, 0, 0.2 * i, m => { m.push(); m.rotX(PI / 2 - 0.12); m.move(0, -0.28, -0.09); sheaf(m, 0, 0, 0, 0.56); m.pop(); }); } });
}

// Turnierplatz: Tribuene mit Ehrenloge, Schranke in Herrschaftsfarbe, Zelte beider Parteien, Lanzen, drehbare Stechpuppe
function tourney(m, v) {
  const foe = v ? { c: C.violet } : { c: C.madder }, foe2 = v ? { c: C.weld } : { c: C.weld }, tw = [S.team, S.white], sand = { c: C.sand, lay: LAY.SOIL };
  for (const z of [-0.28, 1.12]) { flat(m, 0, 0.012, z, 9.0, 0.86, sand); for (const s of [-1, 1]) flat(m, s * 4.72, 0.012, z, 0.44, 0.6, sand); }
  // Tribuene: drei Stufen, Mittelloge mit Baldachin, Seitenfluegel unter Sonnensegeln
  m.at(0, 0, -2.56, 0, m => {
    const W = 5.6; for (let i = 0; i < 3; i++) { const z = 0.42 - i * 0.44, y = 0.36 + i * 0.26; m.beam(-W / 2, y - 0.03, z, W / 2, y - 0.03, z, 0.06, { ...S.plkP, tw: 0.46 }); m.box(0, 0, z + 0.2, W, y - 0.05, 0.04, { ...S.plk, skip: 'bn' }); if (i) for (const s of [-1, 1]) { m.beam(s * 0.9, y + 0.17, z - 0.06, s * (W / 2 - 0.08), y + 0.17, z - 0.06, 0.045, { ...S.oakL, tw: 0.2 }); for (const x of [1.1, 1.84, 2.58]) m.box(s * x, y, z - 0.06, 0.06, 0.15, 0.18, S.oakL); } } m.box(0, 0, -0.7, W, 1.5, 0.05, { ...S.plk, skip: 'b' }); for (const s of [-1, 1]) m.box(s * W / 2, 0, -0.03, 0.05, 0.84, 1.36, { ...S.plk, skip: 'b' });
    // Bruestung mit Tuch und Schilden
    m.beam(-W / 2, 0.86, 0.64, W / 2, 0.86, 0.64, 0.07, S.oak); for (let i = 0; i < 9; i++) m.beam(-W / 2 + i * W / 8, 0, 0.64, -W / 2 + i * W / 8, 0.86, 0.64, 0.07, S.oak); stripes(m, vec(-W / 2, 0.3, 0.685), vec(W / 2, 0.3, 0.685), vec(W / 2, 0.84, 0.685), vec(-W / 2, 0.84, 0.685), 14, tw); valance(m, vec(-W / 2, 0.32, 0.69), vec(W / 2, 0.32, 0.69), 14, 0.14, [S.white, S.team]); [-2.3, -1.5, 1.5, 2.3].forEach((x, i) => shield(m, x, 0.58, 0.7, 0.32, 0.4, i, i % 2 ? { own: false, a: { c: i > 2 ? C.woad : C.madder }, b: { c: C.weld } } : {}));
    // Seitensegel
    for (const s of [-1, 1]) { const a = s * 0.92, b = s * (W / 2 - 0.04), L = Math.min(a, b), Q = Math.max(a, b); for (const x of [a, b]) { m.beam(x, 0, 0.6, x, 1.92, 0.6, 0.075, S.oak); m.beam(x, 0, -0.68, x, 2.22, -0.68, 0.075, S.oak); } stripes(m, vec(L - 0.06, 1.86, 0.78), vec(Q + 0.06, 1.86, 0.78), vec(Q + 0.06, 2.24, -0.74), vec(L - 0.06, 2.24, -0.74), 6, s > 0 ? [S.white, S.team] : tw); valance(m, vec(L - 0.06, 1.86, 0.78), vec(Q + 0.06, 1.86, 0.78), 6, 0.18, s > 0 ? tw : [S.white, S.team]); m.beam(L, 1.84, 0.6, Q, 1.84, 0.6, 0.06, S.oak); }
    // Ehrenloge
    m.box(0, 0, 0.0, 1.7, 0.78, 1.3, { c: P.wood, lay: LAY.PLANKS, skip: 'b' }); m.at(0, 0.78, 0, 0, m => { for (const x of [-0.8, 0.8]) for (const z of [-0.6, 0.62]) m.beam(x, 0, z, x, 1.83, z, 0.08, S.white); drape(m, 0, 1.66, -0.58, 1.54, 1.3, { ...S.team, amp: 0.1 }); m.beam(-0.8, 0.42, 0.62, 0.8, 0.42, 0.62, 0.06, S.gold); drape(m, 0, 0.42, 0.67, 1.56, 0.72, { ...S.team, amp: 0.08, n: 2 }); shield(m, 0, 0.12, 0.7, 0.42, 0.52, 1);
      for (const x of [-0.3, 0.3]) { m.box(x, 0, -0.26, 0.4, 0.24, 0.34, { c: C.oakRed, lay: LAY.PLANKS }); m.box(x, 0, -0.44, 0.42, 0.72, 0.05, { c: C.oakRed, lay: LAY.PLANKS, skip: '-' }); m.blob(x, 0.25, -0.24, 0.16, { ...S.team, sq: 0.3, nu: 6, nv: 3 }); for (const q of [-1, 1]) m.blob(x + q * 0.18, 0.75, -0.44, 0.04, { ...S.gold, nu: 5, nv: 3 }); }
      const top = (x, z) => vec(x * 0.95, 1.72, z * 0.76), A = [top(-1, 1), top(1, 1), top(1, -1), top(-1, -1)], K = vec(0, 2.36, 0); for (let i = 0; i < 4; i++) { const a = A[i], b = A[(i + 1) % 4], n = 5; for (let k = 0; k < n; k++) clothTri(m, a.clone().lerp(b, k / n), a.clone().lerp(b, (k + 1) / n), K, pick(tw, k)); valance(m, a, b, n, 0.22, [S.white, S.team]); } finial(m, 0, 2.32, 0, 0.3); m.flag(0.01, 2.56, 0, 0.62, 0.32, { pole: 0.42, cut: 0.7 }); });
    for (const s of [-1, 1]) m.at(s * (W / 2 + 0.24), 0, 0.1, s * PI / 2, m => m.stairs(0, 0, 0, 0.6, 0.56, 0.44, 3, { c: P.woodPale, lay: LAY.PLANKS }));
  });
  // Schranke
  for (let i = 0; i < 12; i++) m.box(-3.3 + i * 0.6, 0.12, 0.42, 0.6, 0.36, 0.05, { ...pick([S.team, S.white], i), lay: LAY.PLANKS, skip: i ? (i < 11 ? 'ew' : 'w') : 'e' }); for (let i = 0; i <= 6; i++) { const x = -3.6 + i * 1.2; m.beam(x, 0, 0.42, x, 0.6, 0.42, 0.09, S.oak); m.blob(x, 0.64, 0.42, 0.06, { ...(i % 6 ? S.white : S.gold), nu: 6, nv: 4, noise: 0 }); } m.beam(-3.6, 0.5, 0.42, 3.6, 0.5, 0.42, 0.06, { ...S.oakL, tw: 0.1 });
  // Zelte: links eigene Farbe, rechts die Herausforderer
  tentRound(m, -4.72, -2.32, 0.88, 0.98, 1.05, tw, { ry: 0.35, flag: 0.6, rope: false }); tentRound(m, 4.72, -2.32, 0.88, 0.98, 1.05, [foe, foe2], { ry: -0.35, flag: 0.6, team: 0, rope: false, trim: { c: P.white } });
  for (const [x, f] of [[-3.58, 0], [3.58, 1]]) { m.at(x, 0, -2.0, 0, m => { m.beam(0, 0, 0, 0, 0.9, 0, 0.06, S.oak); shield(m, 0, 0.72, 0.03, 0.36, 0.46, f ? 0 : 1, f ? { own: false, a: foe, b: foe2 } : {}); }); m.at(x * 1.02, 0, -2.72, 0, m => { for (const y of [0.3, 0.9]) m.beam(-0.32, y, 0, 0.32, y, 0, 0.05, S.oakL); for (const q of [-0.32, 0.32]) m.beam(q, 0, 0, q, 1.0, 0, 0.055, S.oak); for (let i = 0; i < 4; i++) { const q = -0.22 + i * 0.15; m.cyl(q, 0, 0.07, 0.022, 0.014, 2.1, 5, { ...pick(f ? [foe, foe2] : tw, i), lay: LAY.PLAIN, noAO: true }); lathe(m, q, 0.34, 0.07, [[0.03, 0], [0.06, 0.03], [0.02, 0.12]], 6, S.steel); } }); }
  // Stechpuppe: Pfosten fest, Arm beweglich
  m.at(4.76, 0, 2.02, 0, m => { m.beam(0, 0, 0, 0, 1.02, 0, 0.1, S.oak); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.4; m.beam(cos(a) * 0.36, 0.03, sin(a) * 0.36, 0, 0.36, 0, 0.06, S.oak); } m.anchor('quintain', 0, 1.06, 0); });
  // Zaun, Fahnenmasten, Wimpel
  const f = { h: 0.52, rails: [0.4, 0.84], c: v ? P.woodGrey : P.woodPale }; m.fence(-5.88, 3.38, -0.95, 3.38, f); m.fence(1.95, 3.38, 5.88, 3.38, f); m.fence(-5.88, -0.9, -5.88, 3.38, f); m.fence(5.88, -0.9, 5.88, 3.38, f);
  for (const x of [-0.95, 1.95]) { m.beam(x, 0, 3.38, x, 1.92, 3.38, 0.1, S.oak); m.blob(x, 1.96, 3.38, 0.07, { ...S.gold, nu: 6, nv: 4, noise: 0 }); } m.beam(-0.95, 1.86, 3.38, 1.95, 1.86, 3.38, 0.05, S.oakL); drape(m, 0.5, 1.84, 3.38, 2.8, 0.3, { ...S.team, n: 2, amp: 0.2 }); valance(m, vec(-0.9, 1.58, 3.4), vec(1.9, 1.58, 3.4), 10, 0.2, tw);
  for (const [x, z] of [[-5.88, 3.38], [5.88, 3.38], [-3.2, 3.38], [3.9, 3.38]]) { m.cyl(x, 0, z, 0.05, 0.035, 1.7, 6, S.white); m.at(x, 1.7, z, x > 0 ? PI : 0, m => m.flag(0, 0, 0, 0.62, 0.34, { pole: 0.55, cut: 0.9 })); } bunting(m, vec(-5.88, 2.1, 3.42), vec(-3.2, 2.1, 3.42), 0.3, 11, [S.team, S.white, foe]); bunting(m, vec(3.9, 2.1, 3.42), vec(5.88, 2.1, 3.42), 0.26, 9, [S.team, S.white, foe]);
  m.barrel(-5.5, 0, 0.0, 0.17, 0.42); m.sack(-5.46, 0, 0.44, 0.17); m.at(-5.3, 0, 2.7, 0.5, m => { m.beam(-0.4, 0.26, 0, 0.4, 0.26, 0, 0.05, { ...S.plkP, tw: 0.22 }); for (const s of [-1, 1]) m.box(s * 0.32, 0, 0, 0.06, 0.24, 0.18, S.oakL); });
}
const quintain = k => { k.box(0, -0.05, 0, 0.16, 0.12, 0.16, { ...S.oakL, skip: '-' }); k.beam(-0.62, 0.02, 0, 0.62, 0.02, 0, 0.07, S.pale); k.at(-0.56, -0.02, 0, -PI / 2, k => { shield(k, 0, 0, 0.0, 0.42, 0.52, 3, { own: false, a: { c: P.white }, b: { c: C.madder } }); k.at(0, 0, -0.0, PI, k => disc(k, 0, 0, 0.0, 0.02, 5, S.iron)); }); k.beam(0.56, 0, 0, 0.56, -0.3, 0, 0.018, { c: P.linen, open: true }); k.sack(0.56, -0.62, 0, 0.14, { c: P.linen }); };

// =====================================================================================================================
// Militaer
// =====================================================================================================================

// Ruestkammer: Wehrturm in der Ecke eines ummauerten Pflasterhofs; acht offene Stellplaetze (slot) fuer Waffen
function armoury(m, v) {
  const st = v ? S.ashW : S.ash, R = v ? { c: P.tileOld, lay: LAY.TILE } : { c: P.slate, lay: LAY.SLATE }; m.box(0, 0, 0, 3.86, 0.05, 3.86, { ...S.cobble, taper: 0.02 });
  // Hofmauer mit Deckplatten, vorn Tor bei x = 0.5
  const wall = (x, z, w, d, h = 0.52) => { m.box(x, 0, z, w, h, d, S.rub); m.box(x, h, z, w + 0.06, 0.06, d + 0.06, { ...S.cap, skip: '-' }); }; wall(1.89, 0.0, 0.16, 3.94); wall(-1.89, 0.62, 0.16, 2.54); wall(0.6, -1.89, 2.42, 0.16); wall(-0.92, 1.86, 1.78, 0.16); wall(1.43, 1.86, 0.76, 0.16);
  for (const x of [0.02, 1.0]) { m.box(x, 0, 1.84, 0.24, 0.92, 0.24, st); m.box(x, 0.92, 1.84, 0.32, 0.07, 0.32, { ...S.cap, skip: '-' }); helm(m, x, 1.05, 1.84, 0.115, C.steel); m.box(x, 0.98, 1.84, 0.14, 0.07, 0.14, S.cap); } for (const s of [-1, 1]) m.at(0.51 + s * 0.36, 0.05, 1.74, s > 0 ? 0.95 : -0.95, m => { m.box(-s * 0.16, 0, 0, 0.34, 0.66, 0.05, { ...S.plkP, skip: '-' }); for (const y of [0.14, 0.5]) m.beam(-s * 0.32, y, 0.03, 0, y, 0.03, 0.05, S.iron); });
  // Turm
  m.at(-1.27, 0, -1.27, 0, m => {
    const a = 1.34, h = 2.7; m.box(0, 0, 0, a + 0.12, 0.3, a + 0.12, { ...S.ashD, taper: 0.04 }); m.box(0, 0.3, 0, a, h - 0.3, a, { ...st, skip: 'bt' }); m.box(0, 1.42, 0, a + 0.07, 0.07, a + 0.07, { ...S.cap, skip: '-' }); m.corbels(0, 0, a, a, h - 0.18, { step: 0.34, k: 0.13 });
    m.box(0, h, 0, a + 0.3, 0.1, a + 0.3, { ...S.oak, skip: '-' }); frame(m, 0, h + 0.08, 0, a + 0.24, 0.62, a + 0.24, { s: 'W', n: 'w', e: 'w', w: 'w' }, { c: v ? P.plasterOchre : P.plaster, tc: P.oak }); m.hip(0, h + 0.7, 0, a + 0.26, a + 0.26, 1.5, { ...R, ov: 0.2 }); m.flag(0, h + 2.12, 0, 0.56, 0.28, { pole: 0.55, cut: 0.9 });
    m.at(0, 0, a / 2, 0, m => { m.door(0.2, 0.05, 0, 0.52, 1.0, { arch: true, sc: P.stoneCap }); shield(m, 0.2, 1.96, 0.02, 0.44, 0.56, v ? 0 : 1); for (const q of [-1, 1]) m.at(0.2 + q * 0.42, 1.95, 0.05, 0, m => { m.push(); m.rotZ(q * 0.35); sword(m, 0, -0.36, 0, 0.74); m.pop(); }); torch(m, -0.36, 1.02, 0.12); }); m.at(a / 2, 0, 0, PI / 2, m => { m.slit(0.1, 0.7, 0, 0.42); m.slit(0.1, 1.76, 0, 0.42); m.banner(-0.36, 2.34, 0.0, 0.32, 0.9); }); m.at(-a / 2, 0, 0, -PI / 2, m => { m.slit(0, 0.8, 0, 0.42); m.slit(0, 1.76, 0, 0.42); }); m.at(0, 0, -a / 2, PI, m => m.slit(0, 1.76, 0, 0.42));
  });
  // Schilde aussen an der Mauer
  for (const [x, i] of [[-1.5, 0], [-1.06, 3], [-0.62, 1]]) shield(m, x, 0.3, 1.955, 0.28, 0.36, i); shield(m, 1.44, 0.3, 1.955, 0.28, 0.36, 2);
  for (const [x, z] of [[0.02, -1.22], [1.22, -1.22], [-1.2, -0.02], [0.02, -0.02], [1.22, -0.02], [-1.2, 1.18], [0.02, 1.18], [1.22, 1.18]]) m.anchor('slot', x, 0.055, z);
}

// Kaserne: Steinbau mit Fachwerkgeschoss, Wachturm, Uebungshof mit Strohpuppen, Zielscheibe und Waffenstaendern
function barracks(m, v) {
  const R = v ? { c: P.tileDark, lay: LAY.TILE } : { c: P.slate, lay: LAY.SLATE }, wall = v ? P.plasterWarm : P.plaster, st = S.ashW, tc = P.oak;
  m.box(0.9, 0, 0.92, 3.9, 0.035, 3.7, { ...S.soil, c: C.sand.map(k => k * 0.9), taper: 0.05 });
  // Haupthaus
  m.at(-0.62, 0, -1.95, 0, m => {
    const w = 4.3, d = 1.8, h = 1.3; m.box(0, 0, 0, w + 0.12, 0.28, d + 0.12, { ...S.ashD, taper: 0.03 }); m.box(0, 0.28, 0, w, h - 0.28, d, { ...st, skip: 'bt' }); for (let i = 0; i < 9; i++) m.beam(-w / 2 + 0.12 + i * (w - 0.24) / 8, h - 0.03, -d / 2 - 0.12, -w / 2 + 0.12 + i * (w - 0.24) / 8, h - 0.03, d / 2 + 0.17, 0.1, S.oak); frame(m, 0, h + 0.03, 0.02, w + 0.14, 0.94, d + 0.18, { s: 'W/W\\W', n: 'w/w\\w', e: '/w\\', w: '/w\\' }, { c: wall, tc, t: 0.1 }); halfHip(m, 0, h + 0.97, 0.02, w + 0.14, d + 0.18, 1.5, { ...R, f: 0.62, wall: { c: wall, lay: LAY.PLASTER } });
    for (const s of [-1, 1]) m.at(s * (w / 2 + 0.07), h + 0.97, 0.02, s * PI / 2, m => { halfTF(m, d / 2 + 0.09, 1.5, 0.62, tc); m.window(0, 0.28, 0.01, 0.24, 0.32); }); for (const x of [-1.1, 0.7]) dormer(m, x, h + 1.38, d / 2 - 0.12, 0.42, 0.36, 0.7, R, { c: wall, lay: LAY.PLASTER }); m.chimney(-1.62, h + 1.7, -0.42, 1.25, { t: 0.34 }); m.chimney(1.5, h + 1.7, -0.42, 1.25, { t: 0.34 });
    m.at(0, 0, d / 2, 0, m => { m.door(0.32, 0.12, 0.0, 0.62, 1.08, { arch: true, sc: P.stoneCap }); m.box(0.32, 0, 0.16, 0.9, 0.12, 0.34, S.cap); for (const x of [-0.42, 1.12, 1.7]) lancet(m, x, 0.52, 0, 0.2, 0.46); });
    m.at(0, 0, -d / 2, PI, m => { for (const x of [-1.5, -0.5, 0.5, 1.5]) m.slit(x, 0.55, 0.0, 0.4); }); m.at(w / 2, 0, 0, PI / 2, m => m.slit(0, 0.55, 0, 0.4));
  });
  // Fluegel links mit Waffenlaube
  m.at(-2.16, 0, 0.28, 0, m => { const w = 1.24, d = 2.7, h = 1.3; m.box(0, 0, 0, w + 0.12, 0.28, d + 0.06, { ...S.ashD, taper: 0.03 }); m.box(0, 0.28, 0, w, h - 0.28, d, { ...st, skip: 'b' }); m.gable(0, h, 0, w, d, 1.06, { axis: 'z', ...R, gable: false }); m.at(0, h, d / 2, 0, m => { gableTF(m, w / 2, 1.06, wall, { tc }); }); m.at(0, 0, d / 2, 0, m => { lancet(m, -0.28, 0.5, 0, 0.2, 0.48); lancet(m, 0.28, 0.5, 0, 0.2, 0.48); shield(m, 0, 1.06, 0.02, 0.26, 0.32, 2); });
    m.at(-w / 2, 0, 0, -PI / 2, m => { for (const x of [-0.8, 0, 0.8]) m.slit(x, 0.55, 0, 0.4); }); m.at(w / 2, 0, 0, PI / 2, m => { m.banner(-1.06, 1.24, 0.02, 0.34, 0.78); m.banner(0.36, 1.24, 0.02, 0.34, 0.78); m.door(-0.36, 0.06, 0.0, 0.5, 0.94); }); });
  // Wachturm
  m.at(2.2, 0, -2.16, 0, m => { const a = 1.24, h = 3.55; m.box(0, 0, 0, a + 0.16, 0.36, a + 0.16, { ...S.ashD, taper: 0.05 }); m.box(0, 0.36, 0, a, h - 0.36, a, { ...st, skip: 'bt' }); for (const y of [1.55, 2.6]) m.box(0, y, 0, a + 0.07, 0.06, a + 0.07, { ...S.cap, skip: '-' }); m.corbels(0, 0, a, a, h - 0.18, { step: 0.31, k: 0.14 }); m.box(0, h, 0, a + 0.3, 0.09, a + 0.3, { ...S.cap, skip: '-' }); m.crenelRing(0, 0, a + 0.3, a + 0.3, h + 0.09, { h: 0.28, base: 0.2, step: 0.4, t: 0.16 }); m.flag(0.0, h + 0.09, 0.0, 0.9, 0.46, { pole: 1.45, cut: 0.6 });
    m.at(0, 0, a / 2, 0, m => { m.door(0, 0.04, 0, 0.46, 0.98, { arch: true }); m.slit(0, 1.82, 0, 0.44); m.banner(0, 3.24, 0.0, 0.5, 1.0); }); m.at(a / 2, 0, 0, PI / 2, m => { m.slit(0, 0.9, 0, 0.44); m.slit(0, 1.82, 0, 0.44); m.slit(0, 2.85, 0, 0.44); }); m.at(-a / 2, 0, 0, -PI / 2, m => { m.slit(0, 2.85, 0, 0.44); }); m.at(0, 0, -a / 2, PI, m => { m.slit(0, 1.2, 0, 0.44); m.slit(0, 2.85, 0, 0.44); }); });
  // Uebungshof
  dummy(m, 1.05, 0.3, 0, { helm: true }); dummy(m, 1.95, 0.42, -0.25); dummy(m, -0.5, 1.45, 0.9, { helm: true }); target(m, 2.34, -1.06, -0.2, 0.36, 0.66, 5, { team: true }); weaponRack(m, 0.62, -0.72, 0, 0.9, 'swska'); weaponRack(m, -1.2, 0.95, PI / 2, 0.86, 'wkwa'); spearCone(m, 2.44, 1.36, 7, 1.5, 0.3); spearCone(m, -1.18, 2.28, 6, 1.5, 0.28);
  m.at(1.55, 0, 2.2, 0, m => { m.beam(-0.42, 0.32, 0, 0.42, 0.32, 0, 0.055, { ...S.plkP, tw: 0.26 }); for (const s of [-1, 1]) m.box(s * 0.32, 0, 0, 0.06, 0.3, 0.22, S.oakL); helm(m, -0.2, 0.37, 0, 0.1); helm(m, 0.12, 0.37, 0.02, 0.1, C.mail); });
  // Hofmauer mit Torpfosten
  const wl = (x, z, w, d) => { m.box(x, 0, z, w, 0.46, d, S.rub); m.box(x, 0.46, z, w + 0.06, 0.06, d + 0.06, { ...S.cap, skip: '-' }); }; wl(-1.55, 2.84, 2.64, 0.2); wl(1.98, 2.84, 1.8, 0.2); wl(2.84, 0.66, 0.2, 4.2); for (const x of [-0.14, 1.12]) { m.box(x, 0, 2.82, 0.3, 1.0, 0.3, S.ashD); m.box(x, 1.0, 2.82, 0.4, 0.08, 0.4, { ...S.cap, skip: '-' }); torch(m, x, 1.24, 2.82); m.box(x, 1.08, 2.82, 0.12, 0.1, 0.12, S.iron); }
}

// Soeldnerlager: bunte Zelte um ein Lagerfeuer, Kessel, Planwagen, Waffenpyramiden, Schilde vieler Herren
function merc(m, v) {
  const a = { c: C.violet }, b = { c: C.weld }, g = { c: C.green }, o = { c: C.orange }, r = { c: C.madder }, w = S.white, sets = v ? [[g, w], [r, b], [a, w], [o, w]] : [[a, b], [g, w], [o, w], [r, w]];
  tentRound(m, -0.55, -1.34, 0.96, 1.0, 1.15, sets[0], { flag: 0.62, trim: S.team, ry: 0.15, rk: 1.17 }); tentRidge(m, -1.72, 0.52, 1.2, 1.36, 1.12, sets[1], { ry: PI / 2, n: 5 }); tentRidge(m, 1.56, -1.44, 1.2, 1.46, 1.2, sets[2], { ry: -0.55, n: 6 }); tentRound(m, -1.6, 1.8, 0.56, 0.72, 0.72, sets[3], { flag: 0.4, rope: false, ry: 0.9, n: 10 });
  // Feuerstelle mit Kessel und Sitzstaemmen
  campfire(m, 0.24, 0.42, 0.36, 0.42, 0.3); tripod(m, 0.24, 0.42, 1.06, 0.46, 0.3, lin('#a5682f')); for (const [x, z, ry, l] of [[0.24, 1.16, 0.06, 0.8], [-0.58, 0.5, PI / 2 - 0.2, 0.66], [1.06, 0.2, PI / 2 + 0.25, 0.7]]) m.at(x, 0, z, ry, m => m.log(0, 0.12, 0, l, 0.12));
  // Planwagen
  m.at(1.55, 0, 1.4, -0.42, m => { m.box(0, 0.4, 0, 1.3, 0.07, 0.68, { ...S.plk, skip: '-' }); for (const s of [-1, 1]) { m.beam(-0.65, 0.57, s * 0.34, 0.65, 0.57, s * 0.34, 0.22, { c: P.wood, lay: LAY.PLANKS, tw: 0.04 }); m.wheel(-0.42, 0.32, s * 0.44, 0.32, { t: 0.055 }); m.wheel(0.42, 0.27, s * 0.44, 0.27, { t: 0.055 }); } for (const x of [-0.42, 0.42]) m.beam(x, 0.32, -0.42, x, 0.32, 0.42, 0.06, S.oak); m.beam(0.6, 0.36, 0, 1.0, 0.06, 0, 0.055, S.oakL);
    const n = 6, at = i => { const t = PI * i / n; return [cos(t) * 0.36, 0.66 + sin(t) * 0.5]; }; for (let i = 0; i < n; i++) { const [z0, y0] = at(i), [z1, y1] = at(i + 1); for (let k = 0; k < 4; k++) cloth(m, vec(-0.66 + k * 0.33, y0, z0), vec(-0.33 + k * 0.33, y0, z0), vec(-0.33 + k * 0.33, y1, z1), vec(-0.66 + k * 0.33, y1, z1), k % 2 ? sets[3][0] : w); clothTri(m, vec(-0.64, 0.66, 0), vec(-0.64, y0, z0), vec(-0.64, y1, z1), { c: P.linen }); } for (const x of [-0.66, 0.0, 0.66]) for (let i = 0; i < n; i++) { const [z0, y0] = at(i), [z1, y1] = at(i + 1); m.beam(x, y0 + 0.01, z0, x, y1 + 0.01, z1, 0.03, S.pale); } m.sack(0.36, 0.46, 0.0, 0.15); m.barrel(0.08, 0.47, 0, 0.14, 0.34); });
  // Waffen, Schilde, Fass
  spearCone(m, 0.62, -0.62, 7, 1.62, 0.32); spearCone(m, 2.18, 0.12, 5, 1.4, 0.26, C.sand); m.at(-0.42, 0, 1.96, 0.3, m => { m.cyl(0, 0, 0, 0.2, 0.18, 0.34, 8, { c: P.wood, lay: LAY.BARK, topO: { c: C.sand, lay: LAY.TIMBER } }); m.push(); m.move(0.02, 0.34, 0); m.rotZ(0.5); m.beam(0, -0.04, 0, 0, 0.52, 0, 0.036, S.pale); m.box(0.07, 0.0, 0, 0.18, 0.2, 0.03, { ...S.steel, skip: '-' }); m.pop(); });
  [[-1.08, -0.42, 0.25, 0, r, b], [-0.02, -0.42, -0.2, 1, g, w]].forEach(([x, z, ry, pat, p, q]) => m.at(x, 0.28, z, ry, m => { m.push(); m.rotX(-0.22); shield(m, 0, 0, 0, 0.4, 0.5, pat, { own: false, a: p, b: q }); m.pop(); })); m.barrel(-0.98, 0, 1.3, 0.17, 0.42); m.barrel(-0.72, 0, 1.54, 0.15, 0.36);
  for (const [x, len] of [[-0.44, 0.6], [1.0, 0.6]]) { m.cyl(x, 0, 2.36, 0.045, 0.035, 1.72, 6, S.oakL); m.at(x, 1.72, 2.36, x > 0 ? 0 : PI, m => m.flag(0, 0, 0, len, 0.34, { pole: 0.55, cut: 0.5 })); } bunting(m, vec(-0.44, 1.7, 2.38), vec(1.0, 1.7, 2.38), 0.16, 8, [...sets[0], ...sets[3]]);
}

// Blidenhaus: offene Zimmererhalle, davor eine halbfertige Blide im Geruest, Steinkugeln und Bauholz
function siegeyard(m, v) {
  const R = v ? { c: P.woodGrey, lay: LAY.SHINGLE } : { c: P.tileOld, lay: LAY.TILE }; m.at(0, 0, -1.62, 0, m => {
    const w = 4.6, d = 1.5, h = 1.86; m.box(0, 0, 0, w, 0.05, d + 0.1, { ...S.plkG, noAO: true }); m.box(0, 0.05, -d / 2 + 0.05, w, h - 0.05, 0.08, { ...S.plk }); for (const s of [-1, 1]) m.box(s * (w / 2 - 0.05), 0.05, -0.2, 0.08, h - 0.05, d - 0.5, { ...S.plk }); for (const x of [-2.24, -0.75, 0.75, 2.24]) { m.beam(x, 0, d / 2 - 0.08, x, h, d / 2 - 0.08, 0.16, S.oak); for (const s of [-1, 1]) if (Math.abs(x + s * 0.5) < 2.3) m.beam(x + s * 0.05, h - 0.56, d / 2 - 0.08, x + s * 0.5, h - 0.06, d / 2 - 0.08, 0.1, S.oak); } for (const z of [d / 2 - 0.08, -d / 2 + 0.06]) m.beam(-w / 2 - 0.06, h + 0.04, z, w / 2 + 0.06, h + 0.04, z, 0.17, S.oak);
    m.gable(0, h + 0.1, 0, w, d, 1.12, { ...R, gable: { c: P.wood, lay: LAY.PLANKS }, sag: 0.05, ov: 0.26 }); m.at(0, h - 0.3, d / 2 + 0.02, 0, m => { for (const q of [-0.14, 0.14]) m.beam(q, 0.1, 0.03, q, 0.36, 0.0, 0.02, { ...S.iron, open: true }); shield(m, 0, -0.06, 0.0, 0.46, 0.56, v ? 1 : 0); }); for (const q of [-1, 1]) m.at(q * 1.5, h - 0.06, d / 2 + 0.06, 0, m => drape(m, 0, 0, 0, 0.5, 0.62, { ...S.team, n: 2, amp: 0.25 }));
    // Rueckwand: Streben, Wappen, Ersatzrad und Stangen auf Pfloecken
    m.at(0, 0, -d / 2 + 0.01, PI, m => { for (const x of [-2.24, -0.75, 0.75, 2.24]) m.beam(x, 0, 0.03, x, h, 0.03, 0.13, S.oak); for (const x of [-1.5, 1.5]) { m.beam(x - 0.68, 0.1, 0.025, x + 0.68, h - 0.12, 0.025, 0.08, S.oakL); } shield(m, 0, 1.0, 0.03, 0.46, 0.56, v ? 0 : 1); m.wheel(1.5, 0.86, 0.09, 0.42, { t: 0.06 }); for (let i = 0; i < 3; i++) m.beam(-2.0 + 0.1 * i, 0.62 + i * 0.17, 0.085, -0.86 - 0.08 * i, 0.62 + i * 0.17, 0.085, 0.075, i % 2 ? S.oakL : S.pale); });
    // Werkbank, Raeder, Wurfarm-Rohling, Werkzeug
    m.at(-1.42, 0.05, -0.18, 0, m => { table(m, 0, 0, 1.24, 0.44, 0.5); m.beam(-0.5, 0.54, 0.02, 0.5, 0.54, 0.02, 0.1, S.pale); m.beam(0.2, 0.6, 0.12, 0.44, 0.52, 0.16, 0.04, S.oakL); m.box(-0.3, 0.6, 0.02, 0.16, 0.07, 0.07, S.oakL); }); for (const [i, x] of [0.1, 0.42].entries()) { m.push(); m.move(x, 0.47, -0.42 + 0.06 * i); m.rotX(-0.16); m.wheel(0, 0, 0, 0.42, { t: 0.08 }); m.pop(); } for (let i = 0; i < 4; i++) m.beam(1.05 + i * 0.22, 0.05, -0.34 - 0.02 * i, 1.12 + i * 0.24, 1.62, -0.62, 0.09, i % 2 ? S.pale : S.oakL); for (let i = 0; i < 4; i++) m.beam(-1.9 + i * 0.24, 1.0, -d / 2 + 0.13, -1.9 + i * 0.24, 1.42, -d / 2 + 0.13, 0.04, i % 2 ? S.iron : S.oakL); m.beam(-2.06, 1.42, -d / 2 + 0.12, -1.0, 1.42, -d / 2 + 0.12, 0.05, S.oak);
  });
  // Halbfertige Blide: Schwellen, zwei Boecke, Achse, schraeg liegender Arm, leerer Gegengewichtskasten am Kran
  m.at(-0.62, 0, 0.92, 0, m => {
    const N = S.pale; for (const s of [-1, 1]) { m.beam(-1.3, 0.1, s * 0.4, 1.3, 0.1, s * 0.4, 0.17, N); m.beam(-0.78, 0.16, s * 0.4, -0.04, 1.86, s * 0.33, 0.14, N); m.beam(0.78, 0.16, s * 0.4, 0.04, 1.86, s * 0.33, 0.14, N); m.beam(-0.52, 0.78, s * 0.385, 0.52, 0.78, s * 0.385, 0.1, S.oakL); m.box(0, 1.8, s * 0.33, 0.3, 0.2, 0.17, S.oakL); } for (const x of [-1.15, 0, 1.15]) m.beam(x, 0.16, -0.48, x, 0.16, 0.48, 0.15, S.oakL); m.beam(0, 1.92, -0.5, 0, 1.92, 0.5, 0.11, S.oak);
    m.push(); m.move(0, 1.92, 0); m.rotZ(-0.62); m.beam(-0.55, 0, 0, 1.78, 0, 0, 0.17, { ...S.pale, tw: 0.15 }); m.box(-0.5, -0.12, 0, 0.12, 0.24, 0.2, { ...S.iron, skip: '-' }); for (const x of [0.4, 0.95, 1.45]) m.box(x, -0.095, 0, 0.07, 0.19, 0.17, { ...S.iron, skip: '-' }); m.pop();
    m.beam(1.42, 0, 0.0, 1.42, 0.8, 0.0, 0.08, S.oak); for (const q of [-1, 1]) m.beam(1.42, 0, q * 0.3, 1.42, 0.66, 0, 0.07, S.oak); // Bock unter dem Arm
  });
  // Geruest mit Leiter links, Gegengewicht wartet auf Boecken
  m.at(-1.86, 0, 0.92, 0, m => { for (const z of [-0.62, 0.62]) for (const x of [-0.28, 0.28]) m.beam(x, 0, z, x, 1.5, z, 0.06, S.oakL); m.beam(0, 1.18, -0.72, 0, 1.18, 0.72, 0.05, { ...S.plkP, tw: 0.62 }); for (const z of [-0.62, 0.62]) m.beam(-0.34, 1.12, z, 0.34, 1.12, z, 0.06, S.oakL); for (const x of [-0.28, 0.28]) m.beam(x, 0.1, -0.6, x, 1.08, 0.6, 0.04, S.oakL); ladder(m, 0, 0, 1.18, 0, 1.3, 0.72, 0.3); });
  m.at(1.24, 0, 0.42, 0.25, m => { for (const s of [-1, 1]) m.box(s * 0.28, 0, 0, 0.09, 0.14, 0.6, S.oak); room(m, 0, 0, 0.74, 0.56, 0.52, 'nesw', { ...S.plkP, rotUV: true }, 0.07, 0.14); for (const x of [-0.3, 0.3]) for (const z of [-0.29, 0.29]) m.beam(x, 0.12, z, x, 0.7, z, 0.05, S.iron); m.box(0, 0.16, 0, 0.6, 0.12, 0.42, { ...S.rubD, noAO: true }); });
  // Steinkugeln, Bauholz, Fahne
  [[1.5, 1.46, 0], [1.82, 1.5, 0], [1.66, 1.76, 0], [1.98, 1.8, 0], [1.72, 1.6, 0.26], [2.14, 1.52, 0]].forEach(([x, z, y], i) => m.blob(x, 0.155 + y, z, 0.16, { c: pick([P.rock, P.stone, P.stoneDark], i), lay: LAY.ROCK, nu: 8, nv: 6, noise: 0.05 })); m.at(2.06, 0, -0.18, PI / 2, m => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - (r > 1 ? 1 : 0); i++) m.beam(-0.62, 0.08 + r * 0.14, -0.17 + i * 0.17 + (r % 2) * 0.04, 0.62, 0.08 + r * 0.14, -0.17 + i * 0.17 + (r % 2) * 0.04, 0.125, pick([S.pale, S.oakL], r + i)); }); m.logs(-1.5, 0, 2.2, 1.5, 3, { r: 0.1 }); m.at(0.34, 0, 2.18, 0, m => { for (const s of [-1, 1]) { m.beam(s * 0.3 - 0.16, 0, 0, s * 0.3 + 0.06, 0.5, 0, 0.055, S.oak); m.beam(s * 0.3 + 0.16, 0, 0, s * 0.3 - 0.06, 0.5, 0, 0.055, S.oak); } m.beam(-0.62, 0.44, 0, 0.62, 0.44, 0, 0.13, S.pale); m.beam(0.16, 0.5, -0.1, 0.36, 0.86, 0.16, 0.022, { ...S.steel, tw: 0.09 }); });
  m.flag(2.3, 0, 2.3, 0.5, 0.3, { pole: 2.0, cut: 0.8 }); rope(m, vec(-0.66, 1.98, 0.92), vec(-0.2, 0.22, 1.7), 0.0, 1, 0.024);
}

// Stall: vier offene Boxen, Heuboden mit Ladeluke, Koppel mit Raufe, Traenke und Sattelbock
function stable(m, v) {
  const R = v ? { c: P.tileOld, lay: LAY.TILE } : { c: P.thatchOld, lay: LAY.THATCH }, tc = v ? C.oakRed : P.oak, wall = v ? P.plaster : P.plasterWarm; m.at(0, 0, -1.5, 0, m => {
    const w = 4.64, d = 1.6, h = 1.34, bw = w / 4; m.box(0, 0, 0, w + 0.04, 0.05, d + 0.04, { ...S.cobble, noAO: false }); room(m, 0, 0, w, d, h, 'new', { c: P.stoneWarm, lay: LAY.RUBBLE }, 0.12); for (let i = 0; i <= 4; i++) { const x = -w / 2 + 0.1 + i * (w - 0.2) / 4; m.beam(x, 0, d / 2 - 0.08, x, h, d / 2 - 0.08, 0.14, { c: tc }); if (i && i < 4) m.box(x, 0.05, -0.02, 0.06, 0.8, d - 0.34, { ...S.plkP }); }
    for (let i = 0; i < 4; i++) { const x = -w / 2 + bw * (i + 0.5); m.beam(x - bw / 2 + 0.1, h - 0.36, d / 2 - 0.08, x - bw / 2 + 0.42, h - 0.03, d / 2 - 0.08, 0.08, { c: tc }); m.beam(x + bw / 2 - 0.1, h - 0.36, d / 2 - 0.08, x + bw / 2 - 0.42, h - 0.03, d / 2 - 0.08, 0.08, { c: tc }); flat(m, x, 0.065, -0.05, bw - 0.14, d - 0.4, { ...S.straw }); m.box(x, 0.36, -d / 2 + 0.28, bw - 0.24, 0.16, 0.26, { ...S.plk, topO: { ...S.straw } });
      if (i % 2) m.at(x - bw / 2 + 0.08, 0.06, d / 2 + 0.04, -2.98, m => halfDoor(m, 1, bw - 0.26)); else m.at(x - bw / 2 + 0.1, 0.06, d / 2 - 0.05, 0, m => halfDoor(m, 1, bw - 0.2)); shield(m, x, h + 0.06, d / 2 + 0.03, 0.2, 0.25, 2); }
    m.at(0, 0, -d / 2, PI, m => { for (const x of [-1.5, 0, 1.5]) m.slit(x, 0.6, 0, 0.36); for (const s of [-1, 1]) shield(m, s * 0.75, 0.66, 0.02, 0.32, 0.4, 2 + s); }); for (const s of [-1, 1]) m.at(s * w / 2, 0, 0, s * PI / 2, m => { m.window(0.1, 0.62, 0, 0.3, 0.34, { shut: true, sc: P.white, team: 0.9 }); });
    // Kniestock und Dach
    m.box(0, h, 0, w + 0.1, 0.12, d + 0.12, { c: tc, lay: LAY.TIMBER, skip: '-' }); frame(m, 0, h + 0.12, 0, w + 0.04, 0.46, d + 0.06, { s: '/-\\-/-\\', n: '-----', e: '--', w: '--' }, { c: wall, tc }); const T = h + 0.58, H = 1.3; if (v) m.gable(0, T, 0, w + 0.04, d + 0.06, H, { ...R, gable: false, sag: 0.05 }); else thatch(m, 0, T, 0, w + 0.04, d + 0.06, H, { c: R.c, og: 0.14 });
    for (const s of [-1, 1]) { m.at(s * (w / 2 + 0.02), T, 0, s * PI / 2, m => { gableTF(m, d / 2 + 0.03, H, wall, { tc, win: false }); m.door(0, 0.08, 0.02, 0.4, 0.5); }); m.at(s * (w / 2 + (v ? 0.24 : 0.2)), T + H + 0.02, 0, PI / 2, m => { for (const q of [-1, 1]) { m.beam(q * 0.22, -0.2, 0, -q * 0.2, 0.26, 0, 0.07, { c: tc, tw: 0.04 }); m.beam(-q * 0.16, 0.24, 0, -q * 0.34, 0.2, 0, 0.08, { c: tc, tw: 0.04 }); m.beam(-q * 0.18, 0.28, 0, -q * 0.17, 0.36, 0, 0.035, { c: tc }); } }); }
    // Ladeluke mit Heu
    m.at(0.0, T + 0.04, d / 2 - 0.16, 0, m => { m.box(0, 0, -0.24, 0.8, 0.62, 0.6, { c: wall, lay: LAY.PLASTER, skip: 'bnt' }); m.quad(vec(-0.3, 0.04, 0.066), vec(0.3, 0.04, 0.066), vec(0.3, 0.56, 0.066), vec(-0.3, 0.56, 0.066), { c: P.dark, noAO: true }); m.tri3(vec(-0.4, 0.62, 0.06), vec(0.4, 0.62, 0.06), vec(0, 1.0, 0.06), { c: wall, lay: LAY.PLASTER }); m.gable(0, 0.62, -0.24, 0.8, 0.62, 0.4, { ...R, axis: 'z', gable: false, ov: 0.12, og: 0.14, th: v ? 0.07 : 0.11 }); m.blob(0, 0.16, 0.06, 0.24, { ...S.straw, sq: 0.6, nu: 8, nv: 5, noAO: true }); for (const q of [-1, 1]) m.beam(q * 0.34, 0.0, 0.07, q * 0.34, 0.62, 0.07, 0.07, { c: tc }); m.beam(0, 0.86, 0.02, 0, 0.86, 0.42, 0.07, { c: tc }); m.beam(0, 0.84, 0.38, 0, 0.42, 0.38, 0.018, { c: P.linen, open: true }); });
  });
  // Koppel
  const f = { h: 0.62, rails: [0.3, 0.62, 0.92] }; m.fence(-2.4, 2.4, -0.6, 2.4, f); m.fence(0.6, 2.4, 2.4, 2.4, f); m.fence(-2.4, 2.4, -2.4, -0.5, f); m.fence(2.4, 2.4, 2.4, -0.5, f); for (const x of [-0.6, 0.6]) { m.beam(x, 0, 2.4, x, 1.5, 2.4, 0.11, S.oak); } m.beam(-0.78, 1.5, 2.4, 0.78, 1.5, 2.4, 0.11, S.oak); m.at(0, 1.28, 2.42, 0, m => { for (const q of [-0.1, 0.1]) m.beam(q, 0.04, 0, q, 0.2, 0, 0.02, { ...S.iron, open: true }); for (let i = 0; i < 7; i++) { const a = -0.5 + i * (PI + 1) / 7, b = -0.5 + (i + 1) * (PI + 1) / 7; m.beam(cos(a) * 0.13, -sin(a) * 0.15, 0, cos(b) * 0.13, -sin(b) * 0.15, 0, 0.05, S.iron); } }); // Hufeisen am Tor
  m.at(-2.08, 0, 1.3, PI / 2, m => { room(m, 0, 0, 1.0, 0.36, 0.34, 'nesw', { ...S.plk, rotUV: true }, 0.06); flat(m, 0, 0.27, 0, 0.88, 0.24, { c: C.water }); }); m.at(2.06, 0, 0.9, -PI / 2, m => { m.beam(-0.42, 0.62, 0, 0.42, 0.62, 0, 0.09, S.oakL); for (const s of [-1, 1]) for (const z of [-1, 1]) m.beam(s * 0.36, 0.6, 0, s * 0.42, 0, z * 0.2, 0.055, S.oak); for (const x of [-0.2, 0.2]) { m.blob(x, 0.7, 0, 0.15, { c: P.leather, sq: 0.55, nu: 8, nv: 4, noise: 0.04 }); for (const z of [-1, 1]) m.box(x, 0.42, z * 0.12, 0.2, 0.26, 0.03, { c: x > 0 ? P.white : P.leather, team: x > 0 ? 1 : 0, lay: LAY.CLOTH, skip: '-' }); } });
  m.blob(-1.96, 0.1, 0.1, 0.34, { ...S.straw, sq: 0.6, nu: 9, nv: 5, noAO: true }); m.beam(-1.86, 0.1, 0.2, -1.62, 0.92, -0.08, 0.035, S.oakL); m.barrel(2.16, 0, -0.36, 0.16, 0.4); m.sack(2.16, 0, 0.12, 0.16);
}
// halbhohe Boxentuer, Band links (q = 1) oder rechts (q = -1)
const halfDoor = (m, q, w) => { m.box(q * w / 2, 0, 0, w, 0.62, 0.05, { ...S.plkP, skip: '-' }); for (const y of [0.08, 0.54]) m.beam(q * 0.02, y, 0.035, q * (w - 0.02), y, 0.035, 0.06, S.oakL); m.beam(q * 0.05, 0.1, 0.034, q * (w - 0.05), 0.52, 0.034, 0.05, S.oakL); };

const cross = (m, x, y, z, h = 0.42, o = S.gold) => { m.beam(x, y, z, x, y + h, z, 0.045, o); m.beam(x - h * 0.3, y + h * 0.66, z, x + h * 0.3, y + h * 0.66, z, 0.045, o); };

// Kloster: verputzte Kirche mit Chorturm und Apsis links, Kreuzgang um den Klostergarten, Schlafhaus und Refektorium, Vorhof mit Kraeutern
function abbey(m, v) {
  const R = v ? { c: P.slate, lay: LAY.SLATE } : { c: P.tile, lay: LAY.TILE }, W = { c: v ? lin('#ecd9b0') : lin('#efe6d2'), lay: LAY.PLASTER }, st = { c: lin('#d2c3a4'), lay: LAY.PLAIN }, cu = { c: P.copper, lay: LAY.METAL }, F = { fc: lin('#d2c3a4') };
  // Kirchenschiff: Giebelseite nach vorn
  m.at(-2.62, 0, 0.42, 0, m => {
    const w = 2.1, d = 4.0, h = 2.05; m.box(0, 0, 0, w + 0.14, 0.26, d + 0.14, { ...S.ash, taper: 0.03 }); m.box(0, 0.26, 0, w, h - 0.26, d, { ...W, skip: 'bt' }); m.gable(0, h, 0, w, d, 1.5, { axis: 'z', ...R, gable: W, sag: 0.01, ov: 0.2, og: 0.1 }); for (const s of [-1, 1]) m.at(s * w / 2, 0, 0, s * PI / 2, m => { for (let i = 0; i < 5; i++) { const x = -d / 2 + 0.12 + i * (d - 0.24) / 4; m.box(x, 0.26, 0.03, 0.18, h - 0.46, 0.09, st); if (i < 4) lancet(m, x + (d - 0.24) / 8, 1.0, 0, 0.26, 0.74, F); } });
    m.at(0, 0, d / 2, 0, m => { for (const s of [-1, 1]) m.box(s * (w / 2 - 0.1), 0.26, 0.04, 0.22, h - 0.18, 0.12, st); for (const [r, z] of [[0.52, 0.02], [0.42, 0.07]]) for (let i = 0; i < 7; i++) { const a = PI * i / 7, b = PI * (i + 1) / 7; m.beam(cos(a) * r, 0.9 + sin(a) * r, z, cos(b) * r, 0.9 + sin(b) * r, z, 0.11, { ...st, open: true }); } m.door(0, 0.1, 0.01, 0.72, 1.16, { arch: true, sc: lin('#d2c3a4'), c: lin('#7a4a2c') }); m.stairs(0, 0, 0.24, 1.3, 0.12, 0.4, 2, { c: P.stoneCap, lay: LAY.PLAIN });
      disc(m, 0, 1.92, 0.01, 0.34, 12, { c: P.dark, lay: LAY.GLOW, ao: 0.2, noAO: true }); for (let i = 0; i < 12; i++) { const a = PI * i / 6, b = PI * (i + 1) / 6; m.beam(cos(a) * 0.36, 1.92 + sin(a) * 0.36, 0.03, cos(b) * 0.36, 1.92 + sin(b) * 0.36, 0.03, 0.08, { ...st, open: true }); if (i < 6) m.beam(cos(a) * 0.34, 1.92 + sin(a) * 0.34, 0.02, -cos(a) * 0.34, 1.92 - sin(a) * 0.34, 0.02, 0.03, { ...st, open: true }); } lancet(m, 0, 2.62, 0, 0.18, 0.42, F); for (const s of [-1, 1]) m.banner(s * 0.76, 2.02, 0.03, 0.3, 1.05); }); m.at(0, h + 1.56, d / 2 + 0.02, 0, m => cross(m, 0, 0, 0, 0.46));
  });
  // Chorturm mit Apsis
  m.at(-2.62, 0, -2.32, 0, m => {
    const a = 1.7, h = 4.3; m.box(0, 0, 0, a + 0.16, 0.3, a + 0.16, { ...S.ash, taper: 0.04 }); m.box(0, 0.3, 0, a, h - 0.3, a, { ...W, skip: 'b' }); for (const y of [2.05, 3.15, h - 0.08]) m.box(0, y, 0, a + 0.12, 0.1, a + 0.12, { ...st, skip: '-' }); for (const x of [-1, 1]) for (const z of [-1, 1]) m.box(x * (a / 2 - 0.08), 0.3, z * (a / 2 - 0.08), 0.24, h - 0.36, 0.24, st);
    for (const r of [0, PI / 2, PI, -PI / 2]) m.at(0, 0, 0, r, m => { for (const x of [-0.2, 0.2]) { lancet(m, x, 3.36, a / 2, 0.24, 0.62, { ...F, sill: false }); } m.box(0, 3.28, a / 2 + 0.03, 0.84, 0.07, 0.12, st); lancet(m, 0, 2.36, a / 2, 0.2, 0.5, F); });
    lathe(m, 0, h, 0, [[a / 2 * 1.42 - 0.12, 0.03], [a / 2 * 1.42 + 0.2, -0.04], [a / 2 * 1.42 + 0.2, 0.04], [0.42, 1.25], [0, 2.1]], 4, { ...cu, flat: true, a0: PI / 4, col: (i, k) => (k < 2 ? st : {}) }); m.blob(0, h + 2.1, 0, 0.09, { ...S.gold, nu: 7, nv: 5, noise: 0 }); cross(m, 0, h + 2.14, 0, 0.5);
    m.at(0, 0, -a / 2, 0, m => { const o = { a0: PI, a1: 2 * PI }; lathe(m, 0, 0, 0.02, [[0.72, 0], [0.68, 0.3], [0.64, 0.32], [0.64, 1.62]], 8, { ...W, ...o }); lathe(m, 0, 1.6, 0.02, [[0.6, 0], [0.78, -0.03], [0.78, 0.05], [0, 0.72]], 8, { ...R, ...o, col: (i, k) => (k < 2 ? st : {}) }); });
  });
  // Schlafhaus hinten mit Gauben, Uebergang zum Turm
  m.at(1.12, 0, -2.86, 0, m => {
    const w = 5.2, d = 1.7, h = 2.0; m.box(0, 0, 0, w + 0.1, 0.26, d + 0.12, { ...S.ash, taper: 0.03 }); m.box(0, 0.26, 0, w, h - 0.26, d, { ...W, skip: 'bt' }); m.gable(0, h, 0, w, d, 1.36, { ...R, gable: W, sag: 0.02 }); for (const x of [-1.7, 0, 1.7]) dormer(m, x, h + 0.36, d / 2 - 0.1, 0.44, 0.38, 0.6, R, W); m.chimney(-0.86, h + 0.9, -0.3, 1.0, { t: 0.32 }); m.chimney(1.5, h + 0.9, -0.3, 1.0, { t: 0.32 });
    m.at(0, 0, d / 2, 0, m => { for (let i = 0; i < 7; i++) lancet(m, -2.1 + i * 0.7, 1.42, 0, 0.22, 0.42, F); }); m.at(0, 0, -d / 2, PI, m => { for (let i = 0; i < 6; i++) lancet(m, -1.75 + i * 0.7, 1.32, 0, 0.22, 0.44, F); for (let i = 0; i < 3; i++) lancet(m, -1.4 + i * 1.4, 0.5, 0, 0.22, 0.4, F); }); m.at(w / 2, 0, 0, PI / 2, m => { m.window(-0.36, 1.32, 0, 0.3, 0.42, { shut: true, sc: P.white, team: 0.9 }); m.window(0.36, 1.32, 0, 0.3, 0.42, { shut: true, sc: P.white, team: 0.9 }); lancet(m, 0, 2.3, 0, 0.2, 0.44, F); });
  });
  // Refektorium rechts, unten Stein, oben Fachwerk
  m.at(3.04, 0, 0.44, 0, m => {
    const w = 1.36, d = 4.7; m.box(0, 0, 0, w + 0.08, 0.98, d, { ...S.rub, skip: 'bn' }); frame(m, 0, 0.98, 0, w, 0.72, d, { s: 'W', e: '/w-w-w\\', w: null }, { c: W.c, tc: P.oakLight }); m.gable(0, 1.7, 0, w, d, 1.02, { axis: 'z', ...R, gable: false }); m.at(0, 1.7, d / 2, 0, m => gableTF(m, w / 2, 1.02, W.c, { tc: P.oakLight })); m.at(0, 0, d / 2, 0, m => m.door(0, 0, 0.0, 0.56, 0.9, { arch: true, sc: P.stoneCap })); m.at(w / 2 + 0.04, 0, 0, PI / 2, m => { for (const x of [-1.6, 0, 1.6]) lancet(m, x, 0.36, 0, 0.2, 0.36); });
  });
  // Kreuzgang: drei Fluegel mit Pultdach und Bogenreihen
  const wk = { c: lin('#e4d6b8'), lay: LAY.ASHLAR }, x0 = -1.5, x1 = 2.32, zn = -2.0, z1 = 2.5, t = 0.14, dp = 0.76, h = 1.08; m.box((x0 + x1) / 2, 0, (zn + z1) / 2, x1 - x0, 0.05, z1 - zn, { c: P.stoneWarm, lay: LAY.COBBLE, noAO: true });
  const ops = (L, n) => Array.from({ length: n }, (_, i) => [-L / 2 + L * (i + 0.5) / n, Math.min(0.25, L / n / 2 - 0.09), 0.62]), Ln = x1 - x0 - 2 * dp, Ls = z1 - zn - dp; m.at((x0 + x1) / 2, 0.05, zn + dp, 0, m => archWall(m, -Ln / 2, Ln / 2, h, t, ops(Ln, 4), wk, st)); m.at(x1 - dp, 0.05, zn + dp + Ls / 2, -PI / 2, m => archWall(m, -Ls / 2, Ls / 2, h, t, ops(Ls, 6), wk, st)); m.at(x0 + dp, 0.05, zn + dp + Ls / 2, PI / 2, m => archWall(m, -Ls / 2, Ls / 2, h, t, ops(Ls, 6), wk, st));
  m.lean((x0 + x1) / 2, h + 0.06, zn + dp / 2 + 0.05, x1 - x0, dp, 0.46, { ...R, ov: 0.14 }); m.at(x1 - dp / 2 - 0.05, h + 0.04, zn + dp + Ls / 2 + 0.1, -PI / 2, m => m.lean(0, 0, 0, Ls - 0.2, dp, 0.46, { ...R, ov: 0.12, sides: W })); m.at(x0 + dp / 2 + 0.05, h + 0.04, zn + dp + Ls / 2 + 0.1, PI / 2, m => m.lean(0, 0, 0, Ls - 0.2, dp, 0.46, { ...R, ov: 0.12, sides: W }));
  // Klostergarten: vier Beete, Brunnen
  const gx = (x0 + x1) / 2, gz = (zn + dp + z1) / 2; for (const a of [-1, 1]) for (const b of [-1, 1]) { const bx = gx + a * 0.62, bz = gz + b * 0.86; m.box(bx, 0.05, bz, 0.72, 0.1, 0.98, { c: P.leafDark, lay: LAY.LEAF, noAO: true }); for (const [p, q, w, d] of [[0, 0.46, 0.76, 0.1], [0, -0.46, 0.76, 0.1], [0.34, 0, 0.1, 0.86], [-0.34, 0, 0.1, 0.86]]) m.box(bx + p, 0.05, bz + q, w, 0.24, d, { c: P.leaf, lay: LAY.LEAF, noAO: true }); for (let i = 0; i < 6; i++) m.blob(bx - 0.16 + (i % 2) * 0.32, 0.2, bz - 0.26 + ((i / 2) | 0) * 0.26, 0.085, { c: pick(a * b > 0 ? [C.violet, P.white] : [C.rose, C.weld], i), lay: LAY.LEAF, nu: 5, nv: 3, noAO: true }); }
  m.at(gx, 0.05, gz, 0, m => { lathe(m, 0, 0, 0, [[0.36, 0], [0.33, 0.26], [0.4, 0.3], [0.4, 0.36], [0.31, 0.36], [0.3, 0.2]], 8, { ...st, flat: true }); lathe(m, 0, 0.26, 0, [[0.32, 0], [0, 0]], 8, { c: C.water, noAO: true }); m.cyl(0, 0.1, 0, 0.06, 0.045, 0.56, 7, st); lathe(m, 0, 0.62, 0, [[0.05, 0], [0.17, 0.07], [0.19, 0.12], [0.15, 0.12], [0, 0.08]], 8, st); m.blob(0, 0.78, 0, 0.055, { ...st, nu: 6, nv: 4, noise: 0 }); m.anchor('fountain', 0, 0.82, 0, { s: 0.55, h: 0.5 }); });
  // Vorhof: Mauer mit Pforte, Kraeuterbeete, Obstbaum, Bildstock
  const wl = (x, z, w, d) => { m.box(x, 0, z, w, 0.5, d, S.rub); m.at(x, 0.5, z, w > d ? 0 : PI / 2, m => m.gable(0, 0, 0, Math.max(w, d), 0.2, 0.12, { ...R, ov: 0.05, og: 0.02, th: 0.03, ridge: false, gable: false })); }; wl(-0.72, 2.66, 1.5, 0.2); wl(1.6, 2.66, 1.36, 0.2);
  m.at(0.46, 0, 2.66, 0, m => { archWall(m, -0.46, 0.46, 1.5, 0.3, [[0, 0.3, 0.86]], W, st); m.gable(0, 1.5, 0, 0.92, 0.3, 0.34, { axis: 'z', ...R, gable: W, ov: 0.1, og: 0.1, th: 0.05 }); cross(m, 0, 1.84, 0, 0.34); });
  bed(m, 1.62, 3.42, 1.5, 0.76, [P.leaf, lin('#93b06a'), lin('#7fae4c')], { dx: 0.2, r: 0.08, fill: (m, x, y, z, c, i) => m.blob(x, 0.18, z, 0.085, { c, lay: LAY.LEAF, nu: 5, nv: 3, noAO: true }) }); bed(m, 3.28, 3.42, 1.1, 0.76, [lin('#a9c36b'), lin('#8fb457')], { dx: 0.32, fill: (m, x, y, z, c) => m.blob(x, 0.2, z, 0.13, { c, lay: LAY.LEAF, nu: 7, nv: 4, sq: 0.8, noAO: true }) }); tree(m, -3.28, 3.34, 1.75, 0.55); m.at(-1.12, 0, 3.3, 0, m => { m.box(0, 0, 0, 0.26, 0.1, 0.26, S.cap); m.box(0, 0.1, 0, 0.13, 0.62, 0.13, st); m.box(0, 0.72, 0, 0.26, 0.28, 0.2, { ...W, skip: '-' }); m.quad(vec(-0.08, 0.76, 0.106), vec(0.08, 0.76, 0.106), vec(0.08, 0.94, 0.106), vec(-0.08, 0.94, 0.106), { c: C.woad, noAO: true }); m.gable(0, 1.0, 0, 0.26, 0.2, 0.16, { axis: 'z', ...R, gable: W, ov: 0.05, og: 0.05, th: 0.03, ridge: false }); });
  rauchschale(m, 0.17, 0.05, 2.38);
}

// Rüstzelt: offenes Werkzelt in Herrschaftsfarbe, Planungstisch, Balken, Raeder
function siegetent(m, v) {
  const tw = [S.team, S.white]; m.at(0, 0, -0.52, 0, m => {
    const w = 2.5, h = 1.36, H = 1.95, d = 1.5, X = w / 2, Z = d / 2; flat(m, 0, 0.015, 0, w, d, { ...S.straw }); for (const x of [-X, X]) for (const z of [-Z, Z]) m.beam(x, 0, z, x, h, z, 0.065, S.oakL); for (const x of [-X, X]) m.beam(x, 0, 0, x, H, 0, 0.075, S.oak); m.beam(-X - 0.1, H, 0, X + 0.1, H, 0, 0.07, S.oak); for (const z of [-Z, Z]) m.beam(-X, h, z, X, h, z, 0.05, S.oakL);
    const O = 0.12, Y = h - 0.05; stripes(m, vec(-X - O, Y, Z + 0.14), vec(X + O, Y, Z + 0.14), vec(X + O, H + 0.04, 0), vec(-X - O, H + 0.04, 0), 8, tw); stripes(m, vec(X + O, Y, -Z - 0.14), vec(-X - O, Y, -Z - 0.14), vec(-X - O, H + 0.04, 0), vec(X + O, H + 0.04, 0), 8, [S.white, S.team]); valance(m, vec(-X - O, Y, Z + 0.14), vec(X + O, Y, Z + 0.14), 8, 0.2, [S.white, S.team]); valance(m, vec(X + O, Y, -Z - 0.14), vec(-X - O, Y, -Z - 0.14), 8, 0.2, tw);
    stripes(m, vec(X, 0.02, -Z - 0.04), vec(-X, 0.02, -Z - 0.04), vec(-X, h, -Z - 0.04), vec(X, h, -Z - 0.04), 8, [{ c: P.linen }, S.white]); for (const s of [-1, 1]) clothTri(m, vec(s * X, h, Z), vec(s * X, h, -Z), vec(s * X, H, 0), S.white); drape(m, X - 0.12, h - 0.02, Z - 0.02, 0.24, 1.2, { ...S.team, n: 3, amp: 0.12 }); drape(m, -X + 0.12, h - 0.02, Z - 0.02, 0.24, 1.2, { ...S.team, n: 3, amp: 0.12 });
    m.flag(X + 0.02, H, 0, 0.42, 0.26, { pole: 0.6, cut: 0.8 }); m.flag(-X - 0.02, H, 0, 0.42, 0.26, { pole: 0.6, cut: 0.8 });
    // Planungstisch mit Riss, Werkzeugkiste
    m.at(-0.42, 0, -0.16, 0, m => { table(m, 0, 0, 1.0, 0.5, 0.48); m.box(0.02, 0.48, 0, 0.62, 0.012, 0.38, { c: P.white }); for (const [a, b, c, e] of [[-0.2, 0.1, 0.02, -0.12], [0.02, -0.12, 0.24, 0.1], [-0.2, 0.1, 0.24, 0.1], [-0.12, 0.0, 0.2, -0.08]]) m.beam(a, 0.497, b, c, 0.497, e, 0.012, { c: C.woad, open: true }); m.cyl(-0.4, 0.48, 0.12, 0.04, 0.035, 0.07, 7, { c: P.oak }); }); m.at(0.72, 0, -0.34, 0.2, m => { m.crate(0, 0, 0, 0.36); m.beam(-0.12, 0.31, 0.02, 0.18, 0.34, 0.06, 0.04, S.oakL); m.box(0.18, 0.31, 0.06, 0.1, 0.08, 0.06, S.iron); });
  });
  // Zimmerplatz davor
  m.at(-0.4, 0, 0.88, 0.08, m => { for (const s of [-1, 1]) { m.beam(s * 0.42, 0, -0.16, s * 0.42, 0.4, 0.05, 0.055, S.oak); m.beam(s * 0.42, 0, 0.16, s * 0.42, 0.4, -0.05, 0.055, S.oak); } m.beam(-0.86, 0.45, 0, 0.86, 0.45, 0, 0.13, S.pale); m.beam(0.1, 0.52, 0.02, 0.34, 0.86, 0.1, 0.022, { ...S.steel, tw: 0.09 }); }); for (const [x, z] of [[0.98, 0.5], [1.12, 0.64]]) { m.push(); m.move(x, 0.33, z); m.rotX(-0.2); m.wheel(0, 0, 0, 0.32, { t: 0.07 }); m.pop(); } for (let i = 0; i < 4; i++) m.beam(0.42 + 0.03 * i, 0.06 + (i > 1 ? 0.12 : 0), 1.12 + (i % 2) * 0.15, 1.36, 0.06 + (i > 1 ? 0.12 : 0), 1.12 + (i % 2) * 0.15, 0.11, pick([S.pale, S.oakL], i)); for (const [x, z, y] of [[-1.24, 0.6, 0], [-1.24, 0.9, 0], [-1.22, 0.75, 0.22]]) m.blob(x, 0.13 + y, z, 0.135, { c: P.rock, lay: LAY.ROCK, nu: 7, nv: 5, noise: 0.05 });
  for (let i = 0; i < 9; i++) m.blob(-0.62 + (i % 5) * 0.14, 0.012, 1.08 + 0.1 * ((i / 5) | 0), 0.045, { c: pick([C.sand, P.woodPale], i), nu: 5, nv: 2, sq: 0.4, noAO: true });
}

// ---------- Raeuberlager: Pfaehle, Flicken, Lumpen ----------
const RAGS = [lin('#8c5342'), lin('#b39457'), lin('#75734f'), lin('#94735a'), lin('#66616e'), lin('#a5683c')];
// angespitzter Pfahl, geneigt um rx (nach vorn) und rz (zur Seite)
const stake = (m, x, z, h, r, rz = 0, rx = 0, i = 0) => { m.push(); m.move(x, -0.05, z); m.rotZ(rz); m.rotX(rx); m.cyl(0, 0, 0, r, r * 0.94, h, 6, { c: pick([P.wood, lin('#775a3e'), P.woodGrey], i), lay: LAY.BARK, skip: 't' }); lathe(m, 0, h, 0, [[r * 0.94, 0], [0, r * 2.4]], 6, { c: P.woodPale, lay: LAY.TIMBER }); m.pop(); };
// krumme Palisade von a nach b; skip = fehlende Pfaehle
function stakes(m, ax, az, bx, bz, n, h, skip = []) { for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, q = m.rnd(), r = m.rnd(); if (!skip.includes(i)) stake(m, ax + (bx - ax) * t, az + (bz - az) * t, h * (0.78 + 0.42 * q), 0.082 + 0.022 * r, (r - 0.5) * 0.2, (q - 0.5) * 0.14, i); } m.beam(ax, h * 0.52, az, bx, h * 0.6, bz, 0.05, S.oakL); }
// zerlumptes Tuch: haengt von (x,y) nach +x, Unterkante und Ende ausgefranst
function rag(m, x, y, z, len, h, c, n = 5) { const o0 = vec(x, 0, z).applyMatrix4(m.m), sway = p => Math.min(1, Math.hypot(p.x - o0.x, p.z - o0.z) / len) * 0.8, K = { c, sway }; let y0 = y - h; for (let i = 0; i < n; i++) { const a = x + len * i / n, b = x + len * (i + 1) / n, y1 = y - h * (0.62 + 0.38 * hash2(i, 7, 3)) - 0.02 * i; cloth(m, vec(a, y0, z), vec(b, y1, z), vec(b, y - 0.03 * (i + 1), z), vec(a, y - 0.03 * i, z), K); if (i % 2) clothTri(m, vec(a, y0, z), vec((a + b) / 2, y0 - h * 0.22, z), vec(b, y1, z), K); y0 = y1; } clothTri(m, vec(x + len, y0, z), vec(x + len * 1.16, y - h * 0.36, z), vec(x + len, y - 0.03 * n, z), K); }
// Flickenbrett oder Flickentuch auf einer Dachflaeche (Neigung a zur +z-Seite)
const patch = (m, x, y, z, a, w, l, turn, o) => { m.push(); m.move(x, y, z); m.rotX(a); m.rotY(turn); m.box(0, -0.02, 0, w, 0.05, l, { ...S.plkP, ...o, skip: '-' }); m.pop(); };
// aufgenaehte Flicken auf beiden Bahnen eines Firstzelts (halbe Breite hw, halbe Laenge hl, Hoehe h)
function patches(m, hw, hl, h, cols) {
  const L = [[-0.62, 0.2, 0.3, 0.2, 0.1], [-0.1, 0.52, 0.22, 0.26, -0.2], [0.5, 0.24, 0.26, 0.24, 0.15], [0.42, 0.68, 0.2, 0.16, -0.1], [-0.5, 0.74, 0.18, 0.15, 0.2]]; for (const s of [-1, 1]) L.forEach(([u, t, w, l, a], i) => { if (s < 0 && i % 2) return; const at = (p, q) => { const T = t + (q * cos(a) + p * sin(a)) * l * 0.5; return vec(s * (hw * (1 - T) + 0.013), h * T + 0.008, u * hl * -s + (p * cos(a) - q * sin(a)) * w * 0.5 * -s); }; cloth(m, at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), { c: pick(cols, i + (s > 0 ? 0 : 2)), lay: i % 2 ? LAY.PLAIN : LAY.CLOTH }); });
}
// Bretterbude, haengt schief in der Erde
function shack(m, c, smoke = true) {
  const w = 1.42, d = 1.16, h = 0.98, H = 0.68, a = Math.atan(H / (d / 2)); m.push(); m.rotZ(0.05); m.box(0, -0.1, 0, w, h + 0.1, d, { c: P.woodGrey, lay: LAY.PLANKS, skip: 'bt' }); for (const x of [-1, 1]) for (const z of [-1, 1]) m.beam(x * w / 2, -0.1, z * d / 2, x * w / 2 * 0.98, h, z * d / 2, 0.09, S.oakL);
  m.gable(0, h, 0, w, d, H, { c, lay: LAY.THATCH, gable: { c: P.woodGrey, lay: LAY.PLANKS }, sag: 0.1, ov: 0.2, og: 0.14, th: 0.12, edge: c.map(k => k * 0.8) }); const on = (x, f, w, l, t, o) => patch(m, x, h + H * (1 - f) + 0.13 - 0.1 * Math.cos(x / w * 0) * (1 - f) * 0.7, d / 2 * f + 0.02, a, w, l, t, o); on(-0.42, 0.62, 0.42, 0.5, 0.2, {}); on(0.3, 0.86, 0.62, 0.22, -0.12, { c: P.woodGrey }); on(0.44, 0.4, 0.22, 0.56, 0.1, {}); on(-0.1, 1.05, 0.3, 0.3, 0.3, { c: RAGS[0], lay: LAY.CLOTH });
  m.at(0.18, 0, d / 2, 0, m => { m.quad(vec(-0.24, 0, 0.012), vec(0.24, 0, 0.012), vec(0.24, 0.84, 0.012), vec(-0.24, 0.84, 0.012), { c: P.dark, noAO: true }); m.beam(-0.3, 0.88, 0.03, 0.32, 0.84, 0.03, 0.09, S.oakL); for (const s of [-1, 1]) m.beam(s * 0.27, 0, 0.03, s * 0.26, 0.86, 0.03, 0.07, S.oakL); m.at(-0.24, 0.02, 0.04, -0.85, m => { m.push(); m.rotZ(-0.07); m.box(0.23, 0, 0, 0.46, 0.8, 0.045, { ...S.plkP, skip: '-' }); for (const y of [0.14, 0.6]) m.beam(0.02, y, 0.03, 0.44, y + 0.03, 0.03, 0.06, S.oakL); m.pop(); }); });
  m.at(-0.44, 0.42, d / 2, 0, m => { m.quad(vec(-0.13, 0, 0.012), vec(0.13, 0, 0.012), vec(0.13, 0.26, 0.012), vec(-0.13, 0.26, 0.012), { c: P.dark, noAO: true, lay: LAY.GLOW, ao: 0.3 }); m.beam(-0.2, 0.24, 0.03, 0.2, 0.06, 0.03, 0.07, S.plkP); m.beam(-0.18, 0.05, 0.035, 0.19, 0.15, 0.035, 0.06, S.oakL); });
  for (const s of [-1, 1]) m.at(s * w / 2, 0, 0, s * PI / 2, m => { m.beam(-0.4, 0.3, 0.03, 0.34, 0.52, 0.03, 0.1, S.plkP); m.beam(-0.2, 0.74, 0.03, 0.46, 0.66, 0.03, 0.09, S.oakL); }); if (smoke) { m.beam(-0.42, h + 0.2, -0.26, -0.45, h + 0.98, -0.28, 0.11, S.iron); m.beam(-0.46, h + 0.97, -0.28, -0.3, h + 1.02, -0.28, 0.12, S.iron); m.anchor('smoke', -0.3, h + 1.06, -0.28, { s: 0.6 }); } m.pop();
}
// Ausguck auf krummen Stelzen mit Lumpendach und finsterer Fahne
function lookout(m, c) {
  const q = [[-0.46, -0.44, -0.36, -0.35], [0.44, -0.46, 0.38, -0.32], [0.48, 0.42, 0.34, 0.38], [-0.44, 0.46, -0.38, 0.34]], h = 1.62, T = [2.52, 2.4, 2.66, 2.78]; q.forEach(([x, z, u, w], i) => { m.beam(x, -0.05, z, u, h + 0.02, w, 0.1, i % 2 ? S.oakL : S.oak); m.beam(u, h, w, u * 1.05, T[i], w * 1.05, 0.06, S.oakL); const [a, b, e, f] = q[(i + 1) % 4]; if (i !== 2) m.beam(x * 0.97, 0.3, z * 0.97, e * 1.04, 1.3, f * 1.04, 0.055, S.oakL); m.beam(u, h + 0.36, w, e, h + 0.34, f, 0.05, i % 2 ? S.pale : S.oakL); });
  for (let i = 0; i < 5; i++) m.box(-0.38 + i * 0.19, h, 0.02 * (i % 2), 0.175, 0.05, 1.0 - 0.07 * (i % 3), { ...pick([S.plkP, S.plkG, S.plk], i), skip: '-' }); for (const [x, y, t] of [[-0.24, 0.1, 0.05], [0.12, 0.06, -0.04]]) m.beam(x - 0.2, h + 0.16, 0.41, x + 0.14, h + 0.16 + t, 0.41, 0.15, { ...S.plkG, tw: 0.03 });
  const pt = (i, k = 1.24) => vec(q[i][2] * k, T[i] - 0.02, q[i][3] * k), M = vec(0, 2.72, 0); for (let i = 0; i < 4; i++) clothTri(m, pt(i), M, pt((i + 1) % 4), { c: pick(c, i) }); for (const i of [2, 3]) { const p = pt(i), r = pt((i + 1) % 4); for (let k = 0; k < 3; k++) { const a = p.clone().lerp(r, k / 3), b = p.clone().lerp(r, (k + 1) / 3); clothTri(m, a, b, vec((a.x + b.x) / 2, a.y - 0.14 - 0.06 * (k % 2), (a.z + b.z) / 2), { c: pick(c, i) }); } }
  m.beam(-0.3, h, -0.38, -0.4, 3.42, -0.38, 0.055, S.oak); m.at(-0.4, 0, -0.38, 0.3, m => { rag(m, 0.02, 3.38, 0, 0.92, 0.5, lin('#3a3038'), 5); m.beam(0.24, 3.24, 0, 0.58, 2.98, 0, 0.05, { c: lin('#c9a35a'), tw: 0.02, lay: LAY.CLOTH }); m.beam(0.24, 2.98, 0, 0.58, 3.22, 0, 0.05, { c: lin('#c9a35a'), tw: 0.022, lay: LAY.CLOTH }); }); ladder(m, 0.06, 0, 0.94, 0.02, h + 0.14, 0.5, 0.3, P.woodGrey);
}
// Astwerk-Unterstand mit Haeuten, Heulager darunter
function leanTo(m, c) {
  const w = 1.36, h = 1.02; for (const s of [-1, 1]) { m.beam(s * w / 2, 0, 0.36, s * w * 0.47, h + 0.1, 0.33, 0.07, S.oakL); m.beam(s * w * 0.56, 0.02, -0.62, s * w * 0.46, h + 0.05, 0.36, 0.06, S.oakL); } m.beam(-w / 2 - 0.14, h + 0.02, 0.34, w / 2 + 0.12, h - 0.03, 0.34, 0.07, S.oakL);
  for (let i = 0; i < 4; i++) { const a = -w / 2 + w * i / 4, b = -w / 2 + w * (i + 1) / 4, y = 0.05 * (i % 2); cloth(m, vec(a - 0.02, 0.02, -0.64 - y), vec(a - 0.02, h + 0.05, 0.4 + y), vec(b + 0.02, h + 0.05, 0.4 + y), vec(b + 0.02, 0.02, -0.64 - y), { c: pick(c, i), lay: i % 2 ? LAY.CLOTH : LAY.PLAIN }); clothTri(m, vec(a, h + 0.04, 0.4 + y), vec((a + b) / 2, h - 0.16, 0.44 + y), vec(b, h + 0.04, 0.4 + y), { c: pick(c, i) }); } for (const x of [-0.42, 0.06, 0.5]) m.beam(x - 0.05, 0.05, -0.62, x + 0.03, h + 0.12, 0.38, 0.045, S.grey);
  m.box(0, 0, -0.1, w * 0.8, 0.09, 0.6, { ...S.straw, noAO: true, taper: 0.06 }); m.box(-0.22, 0.09, -0.08, 0.6, 0.035, 0.46, { c: RAGS[4], lay: LAY.CLOTH, noAO: true }); m.sack(0.46, 0.08, -0.08, 0.13);
}
// gestohlener Lehnstuhl des Hauptmanns
const throne = m => { for (const x of [-0.18, 0.18]) for (const z of [-0.14, 0.16]) m.box(x, 0, z, 0.05, 0.28, 0.05, S.gold); m.box(0, 0.28, 0.01, 0.44, 0.06, 0.38, { ...S.gold, skip: '-' }); m.box(0, 0.34, 0.02, 0.36, 0.05, 0.31, { c: C.madder, lay: LAY.CLOTH }); m.box(0, 0.34, -0.16, 0.44, 0.52, 0.05, { ...S.gold }); m.box(0, 0.42, -0.125, 0.33, 0.38, 0.03, { c: C.madder, lay: LAY.CLOTH }); for (const x of [-0.2, 0.2]) { m.beam(x, 0.52, -0.14, x, 0.52, 0.18, 0.045, S.gold); m.beam(x, 0.33, 0.16, x, 0.52, 0.16, 0.04, S.gold); m.blob(x, 0.89, -0.16, 0.045, { ...S.gold, nu: 6, nv: 4, noise: 0 }); } m.blob(0, 0.9, -0.16, 0.07, { ...S.gold, nu: 6, nv: 4, noise: 0, sq: 1.2 }); };
// offene Beutetruhe
const chest = m => { room(m, 0, 0, 0.54, 0.36, 0.27, 'nesw', { ...S.plk, rotUV: true }, 0.05); for (const x of [-0.2, 0.2]) for (const s of [-1, 1]) m.box(x, 0, s * 0.18, 0.05, 0.275, 0.02, { ...S.iron, skip: 'b' }); m.box(0, 0.17, 0.19, 0.08, 0.1, 0.02, S.gold); m.blob(0, 0.18, 0, 0.215, { ...S.gold, sq: 0.62, nu: 9, nv: 5, noise: 0.12, noAO: true }); m.push(); m.move(0, 0.27, -0.18); m.rotX(-1.95); m.box(0, 0, 0.18, 0.54, 0.05, 0.36, { ...S.plk, skip: '-' }); for (const x of [-0.2, 0.2]) m.box(x, -0.012, 0.18, 0.05, 0.075, 0.38, { ...S.iron, skip: '-' }); m.pop(); for (let i = 0; i < 7; i++) m.blob(-0.24 + 0.09 * i + 0.03 * (i % 2), 0.014, 0.28 + 0.07 * (i % 3), 0.035, { ...S.gold, sq: 0.4, nu: 6, nv: 2, noise: 0, noAO: true }); };
const boar = k => { k.push(); k.rotZ(-PI / 2); lathe(k, 0, -0.3, 0, [[0, 0], [0.1, 0.05], [0.145, 0.2], [0.13, 0.4], [0.09, 0.5], [0.05, 0.62], [0, 0.64]], 8, { c: lin('#9a5227'), lay: LAY.PLAIN, smooth: true }); k.pop(); for (const x of [-0.18, 0.12]) for (const s of [-1, 1]) k.beam(x, -0.06, s * 0.08, x + 0.05, -0.2, s * 0.1, 0.05, { c: lin('#86451f') }); k.beam(-0.62, 0, 0, 0.62, 0, 0, 0.03, S.iron); k.beam(0.6, 0, 0, 0.6, 0.13, 0, 0.026, S.iron); };

// Raeuberlager: Bretterbude, Ausguck, Flickenzelt und Unterstand schief um das Feuer, Beute neben dem gestohlenen Lehnstuhl
function camp(m, v) {
  const rot = i => RAGS.map((_, k) => pick(RAGS, k + i)), at = [[-1.16, -1.12, 0.3], [1.3, -1.2, -0.3], [1.52, 0.86, -1.25], [-1.52, 0.86, 1.2]], plan = pick([[0, 1, 2, 3], [1, 0, 3, 2], [1, 0, 2, 3]], v), put = (i, fn) => m.at(at[plan[i]][0], 0, at[plan[i]][1], at[plan[i]][2], fn);
  put(0, m => shack(m, v === 1 ? P.thatch : P.thatchOld)); put(1, m => lookout(m, rot(v))); put(2, m => { tentRidge(m, 0, 0, 1.16, 1.4, 1.1, [{ c: pick([lin('#a08a62'), lin('#8f7a5c'), lin('#7f7a5a')], v) }], { n: 3 }); patches(m, 0.58, 0.7, 1.1, rot(v + 1)); }); put(3, m => leanTo(m, [C.skinD, C.skin, RAGS[3], C.skin]));
  // Palisade mit Luecken, vorn Spanische Reiter
  stakes(m, -2.3, -2.3, 2.3, -2.3, 19, 1.24, [7 + v, 13]); stakes(m, -2.3, -2.12, -2.28, -0.1, 8, 1.1, [6]); stakes(m, 2.3, -2.12, 2.28, -0.3, 7, 1.12, [5]); for (const [x, z, ry] of [[-1.46, 2.2, 0.12], [1.5, 2.22, -0.1]]) m.at(x, 0, z, ry, m => { m.beam(-0.62, 0.4, 0, 0.62, 0.42, 0, 0.1, S.oak); for (let i = 0; i < 5; i++) { const q = -0.5 + i * 0.25; for (const s of [-1, 1]) m.beam(q + s * 0.02, 0, s * 0.24, q - s * 0.03, 0.82, -s * 0.22, 0.05, i % 2 ? S.oakL : S.pale); } });
  // Feuer mit Wildschwein am Spiess (dreht sich immer), Lehnstuhl und Truhe dahinter
  campfire(m, 0.02, 0.62, 0.34); for (const s of [-1, 1]) { m.beam(0.02 + s * 0.5, 0, 0.5, 0.02 + s * 0.5, 0.74, 0.68, 0.05, S.oakL); m.beam(0.02 + s * 0.5, 0, 0.74, 0.02 + s * 0.5, 0.74, 0.56, 0.05, S.oakL); } m.anchor('spit', 0.02, 0.7, 0.62); m.at(-0.08, 0, -0.3, 0.12, throne); m.at(0.52, 0, -0.3, -0.35, chest); m.at(0.05, 0, 1.42, 0.12, m => m.log(0, 0.12, 0, 0.72, 0.12)); m.blob(-0.52, 0.05, -0.12, 0.05, { ...S.gold, nu: 6, nv: 3, noise: 0 });
  // Schaedel am Pfahl, Waescheleine, Beute
  m.at(-0.62, 0, 2.2, 0.1, m => { m.beam(0, 0, 0, 0.06, 1.42, 0, 0.07, S.oakL); m.at(0.06, 1.38, 0.06, 0, m => { m.push(); m.rotX(0.35); lathe(m, 0, -0.24, 0, [[0.03, 0], [0.055, 0.06], [0.06, 0.16], [0.11, 0.24], [0.1, 0.32], [0, 0.36]], 7, { c: lin('#e8dfc8') }); for (const s of [-1, 1]) { m.beam(s * 0.08, 0.04, 0, s * 0.24, 0.07, 0, 0.05, { c: P.woodPale }); m.beam(s * 0.23, 0.06, 0, s * 0.31, 0.2, 0.02, 0.035, { c: P.woodPale }); m.box(s * 0.05, -0.02, 0.085, 0.035, 0.04, 0.02, { c: P.dark, skip: '-' }); } m.pop(); }); });
  m.barrel(0.98, 0, 1.74, 0.17, 0.42); m.at(0.56, 0, 1.98, 1.1, m => bigBarrel(m, 0, -0.08, 0, 0.16, 0.42, { cradle: false })); m.sack(1.26, 0, 1.9, 0.15); m.crate(-1.02, 0, 1.78, 0.34); m.sack(-1.02, 0.34, 1.78, 0.12); m.at(-0.98, 0, -0.06, 0.6, m => { m.cyl(0, 0, 0, 0.18, 0.16, 0.3, 8, { c: P.wood, lay: LAY.BARK, topO: { c: C.sand, lay: LAY.TIMBER } }); m.push(); m.move(0, 0.3, 0); m.rotZ(-0.5); m.beam(0, -0.04, 0, 0, 0.46, 0, 0.034, S.pale); m.box(-0.06, 0.0, 0, 0.16, 0.17, 0.028, { ...S.iron, skip: '-' }); m.pop(); });
  { const a = vec(-0.5, 1.42, -1.7), b = vec(0.86, 1.5, -1.62), L = rope(m, a, b, 0.1); for (let i = 0; i < 4; i++) { const p = L((i + 0.3) / 4), q = L((i + 0.86) / 4), h = 0.34 + 0.1 * (i % 2); cloth(m, vec(p.x, p.y - h, p.z), vec(q.x, q.y - h * 0.86, q.z), q, p, { c: pick([C.sand, RAGS[0], C.woad, RAGS[2]], i + v), sway: hang(m, 1.45, 0.5, 0.3) }); } m.beam(-0.52, 0, -1.72, -0.5, 1.46, -1.7, 0.05, S.oakL); m.beam(0.88, 0, -1.64, 0.86, 1.54, -1.62, 0.05, S.oakL); }
}

// ---------- Weiler ----------
const cheese = (m, x, y, z, r, i = 0) => lathe(m, x, y, z, [[r * 0.92, 0], [r, r * 0.12], [r, r * 0.42], [r * 0.9, r * 0.54], [0, r * 0.54]], 9, { c: pick([C.wax, C.honey, lin('#e8b04a')], i), noAO: true });
// Hof mit Reetdach, Tuer nach +z. k: 0 Langhaus, 1 Giebelhaus, 2 Krueppelwalmhaus
function farm(m, k, wall, tc, roof) {
  const W = { c: wall, lay: LAY.PLASTER }, G = { fc: P.oakLight }; if (k === 1) {
    const w = 1.36, d = 1.5, h = 1.16, z = -0.2; m.box(0, 0, z, w + 0.06, 0.42, d + 0.06, { ...S.rub, skip: 'b' }); frame(m, 0, 0.42, z, w, h - 0.42, d, { s: 'd.w', n: '/w\\', e: '/w\\', w: '/w\\' }, { c: wall, tc, door: 0 }); thatch(m, 0, h, z, w, d, 1.12, { axis: 'z', c: roof, og: 0.14 }); m.at(0, h, z + d / 2, 0, m => { gableTF(m, w / 2, 1.12, wall, { tc, win: false }); m.window(0, 0.26, 0.02, 0.26, 0.32, { shut: true, sc: C.green }); }); m.at(0, h, z - d / 2, PI, m => gableTF(m, w / 2, 1.12, wall, { tc })); m.at(-0.3, 0, z + d / 2 + 0.03, 0, m => m.door(0, 0, 0.02, 0.46, 0.92, { c: lin('#5c7a4a') })); m.chimney(0.34, h + 0.42, z - 0.34, 0.92, { t: 0.26, smoke: { s: 0.6 } }); return;
  }
  const w = k ? 1.6 : 1.82, d = 1.12, h = 0.94, z = -0.34, H = 1.04; m.box(0, 0, z, w + 0.08, 0.2, d + 0.08, { ...S.rub, skip: 'b' }); frame(m, 0, 0.2, z, w, h - 0.2, d, { s: k ? 'W.d/' : '/Wd.W', n: '/w.w\\', e: '/w\\', w: '/w\\' }, { c: wall, tc }); if (k) { halfHip(m, 0, h, z, w, d, H, { c: roof, lay: LAY.THATCH, th: 0.15, ov: 0.22, og: 0.12, f: 0.5, edge: roof.map(q => q * 0.8), wall: W }); for (const s of [-1, 1]) m.at(s * w / 2, h, z, s * PI / 2, m => halfTF(m, d / 2, H, 0.5, tc)); } else { thatch(m, 0, h, z, w, d, H, { c: roof, og: 0.12 }); for (const s of [-1, 1]) m.at(s * w / 2, h, z, s * PI / 2, m => gableTF(m, d / 2, H, wall, { tc })); }
  m.chimney(k ? 0.36 : -0.52, h + 0.5, z - 0.2, 0.86, { t: 0.26, smoke: { s: 0.6 } });
}
// Vorrat im Hof, je nach Ware des Weilers; i = Hofnummer
const YARD = [
  [m => bed(m, 0.02, 0.66, 1.1, 0.42, [P.leaf, lin('#8fae58')], { dx: 0.18, r: 0.085 }), m => { m.barrel(0.5, 0, 0.78, 0.17, 0.42); m.sack(0.82, 0, 0.8, 0.16); m.barrel(-0.8, 0, 0.72, 0.16, 0.4); }, m => { hiveStand(m, 0.52, 0.66, 0, 0.7, 2); }],
  [m => { m.logs(-0.36, 0, 0.62, 0.96, 3, { r: 0.1 }); m.at(0.56, 0, 0.66, 0.4, m => { m.cyl(0, 0, 0, 0.17, 0.16, 0.3, 8, { c: P.wood, lay: LAY.BARK, topO: { c: C.sand, lay: LAY.TIMBER } }); m.push(); m.move(0, 0.3, 0); m.rotZ(0.5); m.beam(0, -0.03, 0, 0, 0.46, 0, 0.034, S.pale); m.box(0.06, 0, 0, 0.16, 0.17, 0.03, { ...S.steel, skip: '-' }); m.pop(); }); }, m => { for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) m.box(0.5 + (r % 2) * 0.03, r * 0.085 + 0.02, 0.74 + (i - 1) * 0.15, 0.86, 0.07, 0.135, { ...pick([S.plkP, S.plk], i + r), skip: '-' }); }, m => { m.logs(0.28, 0, 0.6, 1.2, 3, { r: 0.12 }); }],
  [m => { for (const [x, y, z, t] of [[-0.5, 0, 0.6, 0.05], [-0.12, 0, 0.66, -0.08], [-0.3, 0.26, 0.62, 0.1]]) m.at(x, y, z, t, m => m.box(0, 0, 0, 0.36, 0.26, 0.28, S.ash)); m.at(0.5, 0, 0.66, 0.3, m => { m.box(0, 0, 0, 0.42, 0.34, 0.3, S.ashW); m.beam(-0.05, 0.36, 0.05, 0.16, 0.37, -0.02, 0.03, S.iron); }); }, m => { m.at(0.52, 0, 0.72, 0, m => { for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + 0.5; m.beam(cos(a) * 0.34, 0, sin(a) * 0.34, -cos(a) * 0.04, 1.42, -sin(a) * 0.04, 0.06, S.oakL); } m.beam(0, 0.62, 0, 0, 1.36, 0, 0.022, { c: P.linen, open: true }); m.box(0, 0.34, 0, 0.3, 0.26, 0.26, { ...S.ash, skip: '-' }); m.box(0, 0, 0, 0.3, 0.2, 0.28, S.ashW); }); }, m => { for (let i = 0; i < 7; i++) m.blob(0.08 + (i % 4) * 0.24 - (i > 3 ? -0.1 : 0), i > 3 ? 0.28 : 0.1, 0.58 + 0.1 * (i % 2), 0.16, { c: pick([P.rock, P.stone, P.stoneDark], i), lay: LAY.ROCK, nu: 6, nv: 4, noise: 0.16 }); m.push(); m.move(-0.24, 0.3, 0.5); m.rotX(-0.25); m.at(0, 0, 0, 0, m => { disc(m, 0, 0, 0.05, 0.3, 14, S.plain); disc(m, 0, 0, 0.056, 0.06, 8, { c: P.dark, noAO: true }); m.push(); m.rotX(PI / 2); m.cyl(0, -0.05, 0, 0.3, 0.3, 0.1, 14, { ...S.plain, skip: 't' }); m.pop(); }); m.pop(); }],
  [m => { m.at(-0.1, 0, 0.58, 0, m => { for (const x of [-0.5, 0.5]) for (const z of [-0.13, 0.13]) m.beam(x, 0, z, x, 0.92, z, 0.05, S.oakL); for (let r = 0; r < 3; r++) { m.beam(-0.54, 0.16 + r * 0.29, 0, 0.54, 0.16 + r * 0.29, 0, 0.035, { ...S.plkP, tw: 0.3 }); for (let i = 0; i < 4; i++) cheese(m, -0.36 + i * 0.24, 0.18 + r * 0.29, 0, 0.115, i + r); } m.beam(-0.54, 0.92, 0.13, 0.54, 0.92, 0.13, 0.05, S.oakL); m.beam(-0.54, 0.92, -0.13, 0.54, 0.92, -0.13, 0.05, S.oakL); }); }, m => { for (const [x, z, k] of [[-0.78, 0.68, 0], [-0.5, 0.78, 1]]) { lathe(m, x, 0, z, [[0.12, 0], [0.13, 0.26], [0.075, 0.36], [0.085, 0.42], [0, 0.43]], 9, { c: k ? P.linen : C.steel, lay: k ? LAY.PLAIN : LAY.METAL }); } table(m, 0.32, 0.74, 0.6, 0.32, 0.42); cheese(m, 0.18, 0.42, 0.74, 0.14); cheese(m, 0.46, 0.42, 0.74, 0.14, 1); cheese(m, 0.18, 0.5, 0.74, 0.13, 2); }, m => { table(m, 0.5, 0.62, 0.74, 0.34, 0.42); for (let i = 0; i < 5; i++) cheese(m, 0.27 + (i % 3) * 0.23 + (i > 2 ? 0.11 : 0), 0.42 + (i > 2 ? 0.085 : 0), 0.62, 0.15, i); tub(m, -0.12, 0, 0.66, 0.17, 0.26, C.chalk); }],
  [m => { for (const [x, z] of [[-0.62, 0.6], [-0.36, 0.72], [-0.1, 0.56], [0.52, 0.66]]) sheaf(m, x, 0, z, 0.56, P.hay); }, m => { m.at(0.56, 0, 0.72, 0, m => { m.sack(-0.18, 0, 0.08, 0.17); m.sack(0.16, 0, -0.04, 0.17); m.sack(0.0, 0.24, 0.02, 0.15); }); }, m => { m.at(0.42, 0, 0.66, 0, m => { m.blob(0, 0, 0, 0.36, { c: lin('#e0b24e'), lay: LAY.STRAW, sq: 0.6, nu: 10, nv: 5, half: true, noAO: true }); m.beam(0.24, 0.06, 0.12, -0.1, 0.62, -0.12, 0.03, S.pale); }); sheaf(m, -0.16, 0, 0.62, 0.56); }],
];

// lange, schmale Vorraete entlang x (2.1 x 0.3)
const RAND = [
  m => { for (const x of [-0.7, 0, 0.7]) bush(m, x, 0, 0, 0.16, { bloom: [C.rose, P.white, C.weld], n: 5 }); },
  m => { for (const x of [-0.5, 0.56]) for (let r = 0; r < 4; r++) for (const s of [-1, 1]) m.beam(x - 0.5 + 0.03 * (r % 2), 0.07 + r * 0.125, s * 0.073, x + 0.49 - 0.02 * (r % 3), 0.07 + r * 0.125, s * 0.073, 0.115, { ...pick([S.pale, { c: lin('#c9a06a'), lay: LAY.TIMBER }, S.pale], r + s), tw: 0.135 }); for (const x of [-1.04, 0.03, 1.1]) for (const s of [-1, 1]) m.beam(x, 0, s * 0.168, x, 0.6, s * 0.168, 0.045, S.oakL); },
  m => { for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) m.box(-0.9 + i * 0.36 + r * 0.18, r * 0.21, 0, 0.33, 0.205, 0.27, { ...pick([S.ash, S.ashW, S.plain], i + r * 2) }); },
  m => { for (const x of [-1.0, 0, 1.0]) for (const s of [-1, 1]) m.beam(x, 0, s * 0.13, x, 0.56, s * 0.13, 0.05, S.oakL); for (let r = 0; r < 2; r++) { m.beam(-1.05, 0.2 + r * 0.34, 0, 1.05, 0.2 + r * 0.34, 0, 0.035, { ...S.plkP, tw: 0.3 }); for (let i = 0; i < 7; i++) cheese(m, -0.84 + i * 0.28, 0.22 + r * 0.34, 0, 0.125, i + r); } for (let i = 0; i < 4; i++) cheese(m, -0.7 + i * 0.56, 0.635, 0, 0.115, i + 1); },
  m => { for (let i = 0; i < 7; i++) sheaf(m, -0.93 + i * 0.31, 0, 0, 0.5 + 0.03 * (i % 3), i % 3 ? P.hay : lin('#dfbb5c')); },
];
// Der Hof der Mischvariante bleibt stehen. Nur die beiden Streifen am Weg
// (je 2,1 × 0,3) tragen die Ware. Kein eigener Zeichengang und keine Anker.
function bohlen(m, x, w, h) {
  for (const s of [-1, 1]) m.box(x + s * (w / 2 - 0.13), 0, 0, 0.12, h - 0.08, 0.26, { ...S.oak, skip: 'bt' });
  m.box(x, h - 0.08, 0, w, 0.08, 0.3, { ...S.plkP, skip: '-' });
}
function gestell(m, h) {
  for (const s of [-1, 1]) {
    m.beam(s, 0, 0, s * 0.93, h + 0.1, 0, 0.08, S.oakL);
    m.beam(s * 0.95, h - 0.32, 0, s * 0.66, h, 0, 0.055, S.oak);
  }
  m.beam(-1.07, h, 0, 1.07, h, 0, 0.08, { ...S.pale, gerade: true });
}
const VORRAT = {
  ale(m) {
    // Aufgekeilte Fässer. Die Böden zeigen mit Spund und quer laufenden Planken nach außen.
    bohlen(m, 0, 1.87, 0.19);
    for (const s of [-1, 1]) m.box(s * 0.73, 0.19, 0, 0.25, 0.17, 0.26, { ...S.oakL, taper: 0.058 });
    for (const [x, y, winkel] of [[-0.35, 0.52, 0], [0.35, 0.52, PI / 5], [0, 1.095, -PI / 5]]) {
      m.push().move(x, y, 0).rotZ(winkel).rotX(PI / 2);
      lathe(m, 0, 0, 0, [[0, -0.15], [0.308, -0.15], [0.35, -0.094], [0.35, 0.094]], 10,
        { flat: true, col: (i, k) => k === 1 ? S.iron : !k || i % 3 ? S.plkP : S.plk });
      m.cyl(0, 0.094, 0, 0.35, 0.302, 0.048, 10, { ...S.iron, flat: true, topO: S.plkP });
      m.box(0, 0.14, 0.146, 0.059, 0.015, 0.057, { ...S.oak, skip: 'bs' });
      m.pop();
    }
  },
  pitch(m) {
    // Ein verrußter Pechkessel am Schwenkarm, daneben drei offene Tonnen.
    const pech = { c: lin('#151318'), lay: LAY.METAL };
    m.beam(-1, 0, 0, -1, 1.37, 0, 0.09, S.oakL);
    m.beam(-1.07, 1.23, 0, -0.38, 1.23, 0, 0.085, S.pale);
    m.beam(-1, 0.9, 0, -0.73, 1.23, 0, 0.063, S.oak);
    for (const s of [-1, 1]) m.beam(-0.57, 1.2, 0, -0.57 + s * 0.25, 0.71, 0, 0.031, { ...S.iron, open: true });
    m.push().move(-0.57, 0.31, 0).scale(1, 1, 0.53);
    lathe(m, 0, 0, 0, [[0, 0], [0.21, 0.035], [0.288, 0.21], [0.254, 0.41], [0, 0.4]], 9, { ...S.iron, col: (i, k) => k === 3 ? pech : S.iron });
    m.pop();
    for (const [x, h] of [[-0.02, 0.5], [0.41, 0.59], [0.85, 0.44]]) {
      m.push().move(x, 0, 0).scale(1.34, 1, 1);
      lathe(m, 0, 0, 0, [[0.134, 0], [0.15, 0.07], [0.15, h - 0.075], [0.14, h], [0, h]], 7,
        { flat: true, col: (i, k) => k === 3 ? pech : k !== 1 ? S.grey : { c: i % 2 ? P.oak : P.soot, lay: LAY.PLANKS } });
      const l = 0.18 + 0.07 * sin(6 * x);
      m.box(-0.024, h - l, 0.134, 0.045, l + 0.004, 0.033, pech);
      m.pop();
    }
    m.beam(0.4, 0.55, 0, 0.68, 1.03, 0.04, 0.044, S.pale);
  },
  iron(m) {
    // Eisen in flachen, konischen Barren. Die obersten Lagen sind schon angebrochen.
    bohlen(m, 0, 2.08, 0.21);
    for (let j = 0; j < 5; j++) for (let i = 0; i < (j < 2 ? 3 : j < 4 ? 2 : 1); i++) {
      const x = -0.66 + 0.65 * i + (j % 2) * 0.07 + (j === 4 ? 0.23 : 0);
      for (const s of [-1, 1]) m.box(x, 0.21 + j * 0.135, s * 0.072, 0.61, 0.135, 0.135,
        { c: pick([lin('#647084'), C.mail, lin('#515866')], i + s + j), lay: LAY.METAL, topO: S.steel, taper: 0.025 });
    }
    for (const x of [0.62, 0.75, 0.88]) m.box(x, 0.48, 0, 0.118, 0.115, 0.286, { ...S.steel, taper: 0.02 });
    m.box(0.487, 0.48, 0, 0.16, 0.134, 0.27, S.iron);
    m.beam(0.5, 0.58, 0, 0.18, 1.21, 0.04, 0.055, S.pale);
  },
  wool(m) {
    // Der Strick drückt das Vlies an zwei Stellen ein.
    bohlen(m, 0, 2.06, 0.17);
    for (const [x, y] of [[-0.65, 0.37], [0, 0.37], [0.65, 0.37], [0.32, 0.78]]) {
      m.push().move(x, y, 0).scale(1, 1.65, 1).rotZ(-PI / 2);
      lathe(m, 0, 0, 0, [[0, -0.317], [0.121, -0.29], [0.144, -0.172], [0.132, -0.13], [0.145, 0.126], [0.133, 0.17], [0.127, 0.29], [0, 0.315]], 6,
        { smooth: true, col: (i, k) => k === 2 || k === 4 ? S.oakL : { c: i % 2 ? P.cloth : P.white, lay: LAY.CLOTH } });
      m.pop();
    }
  },
  hops(m) {
    gestell(m, 1.49);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.51, l = [0.29, 0.25, 0.344][i];
      m.beam(x, 1.5, 0, x + 0.05, 1.45 - l * 3, 0, 0.023, { ...S.pale, open: true });
      for (let j = 0; j < 3; j++) {
        const d = 0.071 * ((j + i) % 2 ? 1 : -1), y = 1.3 - j * l;
        m.blob(x + d, y, 0, 0.148, { c: pick([P.leaf, lin('#739b3d'), P.leafDark], i + j), lay: LAY.LEAF, sq: 1.81, nu: 4, nv: 3 });
        m.blob(x - d, y - 0.08, 0.07, 0.078, { c: lin('#b1bd65'), sq: 1.42, nu: 4, nv: 2, noise: 0.06 });
      }
    }
  },
  wax(m) {
    // Bienenkorb und gestapelte Wachskuchen mit abgefastem Rand.
    bohlen(m, 0, 2.08, 0.49);
    m.push().move(-0.77, 0.49, 0).scale(1.42, 1, 1);
    lathe(m, 0, 0, 0, [[0.149, 0], [0.15, 0.29], [0.135, 0.42], [0.092, 0.53], [0, 0.58]], 8, { c: P.hay, lay: LAY.WICKER });
    disc(m, 0, 0.09, 0.153, 0.041, 7, { c: P.dark });
    m.pop();
    m.push().scale(1.22, 1, 1);
    for (let i = 0; i < 4; i++) for (let j = 0; j < [2, 4, 2, 1][i]; j++)
      m.cyl(-0.26 + i * 0.318, 0.49 + j * 0.113, 0, 0.149, 0.128, 0.113, 8, { c: (i + j) % 3 ? C.honey : C.wax, topO: { c: C.wax } });
    m.pop();
  },
  apple(m) {
    bohlen(m, -0.41, 1.23, 0.43);
    for (const [x, y] of [[-0.74, 0.43], [-0.12, 0.43], [0.57, 0]]) {
      m.push().move(x, y, 0).scale(1.47, 1, 1);
      m.cyl(0, 0, 0, 0.121, 0.153, 0.28, 8, { c: P.woodPale, lay: LAY.WICKER, topO: { c: P.red } });
      for (let j = 0; j < 4; j++) {
        const r = j === 3 ? 0 : 0.082;
        m.blob(r * cos(2.1 * j), j === 3 ? 0.409 : 0.307, r * sin(2.1 * j), 0.079,
          { c: j === 1 ? P.leafGold : C.madder, lay: LAY.CLOTH, nu: 4, nv: 3, noise: 0.05 });
      }
      m.pop();
    }
  },
  meat(m) {
    gestell(m, 1.26);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.445, y = 0.42 + (i % 2) * 0.13;
      m.beam(x, y + 0.41, 0, x, 1.27, 0, 0.028, { c: P.linen, open: true });
      m.push().move(x, y + 0.53, 0).rotZ(0.13 * cos(i * 2)).scale(1.21, 1, 1);
      lathe(m, 0, -0.53, 0, [[0, 0], [0.148, 0.096], [0.142, 0.25], [0.043, 0.46], [0.039, 0.54]], 7,
        { smooth: true, lay: LAY.CLOTH, col: (a, k) => ({ c: k === 3 ? P.linen : a === 1 ? C.skin : P.red }) });
      m.pop();
    }
  },
};

// Weiler: drei Strohdachhoefe um den Dorfplatz (frei bei +x/+z), Dorflinde mit Rundbank, Brunnen, Fahnenmast (Anker 'flag').
// Variante = Ware wie in der Simulation: 0 gemischt, 1 Holz, 2 Stein, 3 Kaese, 4 Korn
function hamlet(m, v, lvl, bw, gut) {
  const walls = [P.plaster, P.plasterWarm, P.plasterOchre, lin('#e9dcc0'), P.plasterRose], tcs = [P.oak, C.oakRed, P.oakLight], F = [[-1.5, -1.5, 0], [1.5, -1.5, 0], [-1.5, 1.5, PI / 2]]; F.forEach(([x, z, ry], i) => m.at(x, 0, z, ry, m => { farm(m, i, pick(walls, i + v), pick(tcs, i + v), i === 1 ? P.thatchOld : P.thatch); YARD[v % 5][i](m); }));
  // Flechtzaun und Blumen an den Aussenkanten der Hoefe
  m.fence(-2.46, -0.62, -1.72, -0.58, { wicker: true, h: 0.36 }); m.fence(2.42, -0.6, 2.42, -1.1, { wicker: true, h: 0.36 }); m.fence(-2.42, 2.44, -1.0, 2.44, { wicker: true, h: 0.36 }); flowers(m, -2.3, -0.44, 0.13, [C.rose, C.weld]); flowers(m, 2.28, -0.72, 0.13, [C.violet, P.white]); flowers(m, -1.3, 2.36, 0.13, [C.madder, C.weld]);
  // Dorflinde mit Rundbank
  m.at(-0.36, 0, -0.34, 0, m => { const b = lin('#6e5640'); m.cyl(0, 0, 0, 0.17, 0.12, 1.5, 8, { c: b, lay: LAY.BARK, skip: 't' }); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6; m.beam(0, 1.1, 0, cos(a) * 0.5, 1.85, sin(a) * 0.5, 0.1, { c: b, lay: LAY.BARK, open: true }); } m.blob(0, 2.5, 0, 0.72, { c: lin('#7ba53f'), lay: LAY.LEAF, nu: 10, nv: 6, sq: 0.82, noise: 0.14, noAO: true }); for (let i = 0; i < 7; i++) { const a = i * 2 * PI / 7; m.blob(cos(a) * 0.55, 1.98 + 0.14 * (i % 2), sin(a) * 0.55, 0.44, { c: pick([P.leaf, P.leafDark, lin('#739b3d')], i), lay: LAY.LEAF, nu: 8, nv: 5, noise: 0.17, noAO: true }); } for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.3; m.at(cos(a) * 0.3, 0, sin(a) * 0.3, PI / 2 - a, m => { m.box(0, 0.22, 0, 0.36, 0.045, 0.16, { ...S.plkP, skip: '-' }); m.box(0, 0, 0, 0.05, 0.22, 0.12, S.oakL); }); } });
  // Fahnenmast auf Steinstufen in der Platzmitte
  m.at(1.5, 0, 1.5, 0, m => { lathe(m, 0, 0, 0, [[0.46, 0], [0.44, 0.1], [0.3, 0.1], [0.28, 0.22], [0.1, 0.24]], 8, { ...S.cap, flat: true }); m.cyl(0, 0.2, 0, 0.066, 0.042, 3.75, 8, S.oakL); for (const y of [0.5, 1.9]) lathe(m, 0, y, 0, [[0.072, 0], [0.07, 0.07]], 8, S.iron); m.blob(0, 4.02, 0, 0.1, { ...S.gold, nu: 8, nv: 6, noise: 0 }); m.beam(0.05, 0.6, 0.05, 0.05, 3.88, 0.02, 0.014, { c: P.linen, open: true }); m.flag(0.05, 2.98, 0, 1.75, 0.9, { pole: 0, cut: 0.6 }); m.anchor('flag', 0, 3.88, 0, { len: 1.75, h: 0.9 }); });
  // Vorrat am Aussenrand, schmal genug zum Vorbeigehen; daran erkennt man den Weiler von weitem
  const lager = gut && Object.hasOwn(VORRAT, gut) && VORRAT[gut];
  for (const [x, z] of [[3.33, -1.45], [-3.33, 1.5]]) m.at(x, 0, z, lager && x < 0 ? -PI / 2 : PI / 2, lager || RAND[v % 5]);
  // Dorfbrunnen vorn am Platz
  m.at(-0.74, 0, 2.2, 0.3, m => { lathe(m, 0, 0, 0, [[0.25, 0], [0.24, 0.32], [0.17, 0.32], [0.17, 0.1]], 9, { c: P.rubble, lay: LAY.RUBBLE }); lathe(m, 0, 0.18, 0, [[0.17, 0], [0, 0]], 9, { c: C.water, noAO: true }); for (const s of [-1, 1]) m.beam(s * 0.24, 0, 0, s * 0.24, 0.86, 0, 0.055, S.oakL); m.beam(-0.24, 0.7, 0, 0.24, 0.7, 0, 0.06, S.pale); m.gable(0, 0.84, 0, 0.5, 0.36, 0.22, { c: P.shingle, lay: LAY.SHINGLE, gable: false, ov: 0.08, og: 0.08, th: 0.04 }); });
}

export const MODELS = alsBau({
  smith: { variants: 2, make: smith, parts: [{ name: 'crank', when: 'work', make: smithCrank, pose: t => [0, 0, 0, 0, 0, PI / 2 + (t.kurbel || 0)] }, { name: 'deckel', when: 'work', make: bellowsLid, pose: t => [0, 0, 0, 0, 0, 0.09 - 0.09 * cos(t.kurbel || 0)] }, { name: 'stone', when: 'work', make: k => { k.scale(0.75); grindstone(k); }, pose: t => [0, 0, 0, t.stein || 0, PI / 2, 0] }] },
  armourer: { variants: 2, make: armourer, parts: [{ name: 'stone', when: 'work', make: grindstone, pose: t => [0, 0, 0, t.stein || 0, 0, 0] }] },
  bowyer: { variants: 2, make: bowyer },
  shafter: { variants: 2, make: shafter, parts: [
    { name: 'shaft', when: 'work', make: latheShaft, pose: t => [0, t.an ? 0 : -4, 0, t.welle || 0, 0, 0] },
    { name: 'trittbrett', when: 'work', make: m => m.beam(0, 0, 0.52, 0, 0, 0, 0.03, { ...S.plkP, tw: 0.14 }), pose: t => [0, 0, 0, -0.145 * (t.hub || 0), 0, 0] },
  ] },
  tanner: { variants: 2, make: tanner, parts: [{ name: 'reel', when: 'work', make: tannerReel, pose: t => [0, 0, 0, t.haspel || 0, 0, 0] }] },
  weaver: { variants: 2, make: weaver, parts: [{ name: 'spin', when: 'work', make: spinWheel, pose: t => [0, 0, 0, 0, 0, t.rad || 0] }] },
  chandler: { variants: 2, make: chandler, parts: [{ name: 'dip', when: 'work', make: dipWheel, pose: t => [0, 0, 0, 0, t.rad || 0, 0] }] },
  winepress: { variants: 2, make: winepress, parts: [{ name: 'screw', when: 'work', make: pressScrew, pose: t => [0, -(t.tief || 0), 0, 0, t.spindel || 0, 0] }, { name: 'platte', when: 'work', make: pressplatte, pose: t => [0, -(t.tief || 0), 0, 0, 0, 0] }] },
  bees: { variants: 2, make: bees },
  sheep: { variants: 2, make: sheep },
  vineyard: { variants: 2, make: vineyard },
  kitchen: { variants: 2, make: kitchen, parts: [{ name: 'spit', axis: 'x', when: 'work', make: roast }] },
  bower: { variants: 2, make: bower },
  stage: { variants: 2, make: stage },
  tithe: { variants: 2, make: tithe },
  tourney: { variants: 2, make: tourney, parts: [{ name: 'quintain', axis: 'y', speed: 1.4, when: 'work', make: quintain }] },
  armoury: { variants: 2, make: armoury },
  barracks: { variants: 2, make: barracks },
  merc: { variants: 2, make: merc },
  siegeyard: { variants: 2, make: siegeyard },
  stable: { variants: 2, make: stable },
  abbey: { variants: 2, make: abbey },
  siegetent: { variants: 1, make: siegetent },
  camp: { variants: 3, make: camp, parts: [{ name: 'spit', axis: 'x', speed: 0.7, when: 'always', make: boar }] },
  hamlet: { variants: 5, make: hamlet, vorrat: b => b.pl === -9 ? 0 : Object.hasOwn(VORRAT, b.good) ? b.good : b.v || 0 },
});
