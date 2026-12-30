// Baukasten: erzeugt aus einfachen Bauteilen eine zusammenhaengende Geometrie mit Farbe, Textur-Ebene, AO usw.
// Einheiten: 1 = eine Kachel (die Figur misst 0,95, also ist 1 gut 1,84 m). Y ist oben. Ursprung eines Gebaeudes = Mitte der Grundflaeche auf Bodenhoehe.
import * as THREE from '../../lib/three.webgpu.js';
import { LAY, LAY_SCALE } from './textures.js';
import { hash2 } from '../core/rng.js';
import { BLD } from '../data/buildings.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _m = new THREE.Matrix4(), _n = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const colCache = new Map();
// sRGB-Hex -> lineares RGB
export function lin(hex) {
  let c = colCache.get(hex);
  if (!c) { const k = new THREE.Color(hex); c = [k.r, k.g, k.b]; colCache.set(hex, c); }
  return c;
}

// ---------- Farbregeln fuer Bauten (docs/KUNST.md Abschnitt 3 und 4) ----------
// Groesste erlaubte Saettigung und Helligkeit (HSV, sRGB) je Textur-Ebene. Wer lauter malt, wird leiser gedreht, damit keine Einzelfarbe aus der Reihe tanzt.
const GRENZE = { [LAY.PLAIN]: [0.30, 0.82], [LAY.ASHLAR]: [0.26, 0.76], [LAY.RUBBLE]: [0.26, 0.72], [LAY.PLASTER]: [0.28, 0.82], [LAY.TIMBER]: [0.36, 0.58], [LAY.PLANKS]: [0.36, 0.58], [LAY.TILE]: [0.56, 0.40], [LAY.SLATE]: [0.22, 0.44], [LAY.THATCH]: [0.36, 0.56], [LAY.SHINGLE]: [0.30, 0.48], [LAY.SOIL]: [0.38, 0.56], [LAY.COBBLE]: [0.24, 0.56], [LAY.CLOTH]: [0.40, 0.80], [LAY.METAL]: [0.62, 0.70], [LAY.STRAW]: [0.44, 0.68], [LAY.LEAF]: [0.42, 0.44], [LAY.BARK]: [0.36, 0.50], [LAY.ROCK]: [0.22, 0.60], [LAY.WICKER]: [0.36, 0.56], [LAY.BRICK]: [0.56, 0.60] };
const WEISS = [1, 1, 1], _still = new WeakMap(), { max, min } = Math;
// k = Spielraum: 1 fuer Bauten, darueber fuer Waren und Feldfruechte
export function gedeckt(c, lay, k = 1) {
  const g = GRENZE[lay]; if (!g) return c; let e = _still.get(c); if (!e) _still.set(c, e = new Map()); const key = lay + k * 100; let r = e.get(key); if (r) return r;
  const hi = max(c[0], c[1], c[2]), lo = min(c[0], c[1], c[2]), kk = (1 - min(0.6, g[0] * k)) ** 2.2, L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; r = c;
  if (hi > 1e-5 && lo < kk * hi) { const t = min(1, (kk * hi - lo) / ((L - lo) - kk * (L - hi))); r = c.map(v => v + (L - v) * t); }
  const V = min(1, g[1] * (k > 1 ? 1.08 : 1)) ** 2.2, h2 = max(r[0], r[1], r[2]); if (h2 > V) r = r.map(v => v * V / h2); e.set(key, r); return r;
}
// Teile, die frueher Herrschaftsfarbe trugen: Laeden aus vergrautem Holz, Tuch aus ungefaerbter Wolle, Tafeln aus Stein
const SCHLICHT = { [LAY.PLANKS]: lin('#74695a'), [LAY.TIMBER]: lin('#74695a'), [LAY.CLOTH]: lin('#a1957b'), [LAY.PLAIN]: lin('#958c7b') };

// ---------- Bauweise: Stoffe tauschen, ohne dass dieses Modul js/render/models/bauweise.js kennt ----------
// Uebliche Farbe je Stoff. Wer heller oder dunkler malt als hier, bleibt nach dem Tausch im selben Mass heller oder dunkler.
const BEZUG = { [LAY.PLAIN]: '#a89f8c', [LAY.ASHLAR]: '#a89f8c', [LAY.RUBBLE]: '#9a917f', [LAY.PLASTER]: '#cfc4a8', [LAY.TIMBER]: '#5a4a3a', [LAY.PLANKS]: '#7b6044', [LAY.TILE]: '#8f4a30', [LAY.SLATE]: '#4f5660', [LAY.THATCH]: '#8f7d54', [LAY.SHINGLE]: '#6b6052', [LAY.COBBLE]: '#6f695d', [LAY.STRAW]: '#b39a55', [LAY.BARK]: '#6d5c48', [LAY.ROCK]: '#77736a', [LAY.WICKER]: '#857052', [LAY.BRICK]: '#93604a' };
const leucht = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], klemm = (v, a, b) => min(b, max(a, v)), _tausch = new WeakMap();
function getauscht(e, lay, c) {
  if (!e.c) return c; let w = _tausch.get(e); if (!w) _tausch.set(e, w = new WeakMap()); let q = w.get(c); if (q) return q;
  const f = klemm(leucht(c) / leucht(lin(BEZUG[lay] || '#8a8070')), 0.6, 1.5); q = e.c.map(v => v * f); w.set(c, q); return q;
}

// ---------- Nachlauf: Dach sackt durch, Russ, Stoffe, Schiefstand ----------
// Bauten, die im Lot bleiben: alles von der Burg, alles Begehbare und alles ohne Eintrag in den Spieldaten
const imLot = id => { const b = BLD[id]; return !b || b.cat === 'castle' || !!(b.top || b.tower || b.gate || b.engine) || b.walk === 'open'; };
const FEST = new Set(['slot', 'pile', 'mount', 'houseDoor', 'houseLeaf', 'houseLeafR']), PI = Math.PI, RUSS = lin('#3a3431'), RUSSIG = new Set([LAY.PLAIN, LAY.ASHLAR, LAY.RUBBLE, LAY.PLASTER, LAY.TILE, LAY.SLATE, LAY.THATCH, LAY.SHINGLE, LAY.BRICK]);
const innen = (u, w) => u.clone().lerp(w, 0.014); // Untersicht endet knapp hinter der Traufstirn, sonst blitzen an der Naht einzelne Bildpunkte durch
// Weiches Rauschen -1..1
const weich = (x, z, sd) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => hash2(i + p, j + q, sd); return ((h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b) * 2 - 1; };

// Was auf oder dicht unter einem Dach sitzt (Moos, Gauben, Schwerstangen, Schornstein), geht mit der durchhaengenden Flaeche mit
function nachsacken(m, n0) {
  const q = V(0, 0, 0), D = m._daecher;
  const senk = (x, y, z, i) => {
    // Suspended cloth follows the top of its pole, not the roof beneath each vertex.
    const anchor = m._flagAnchors?.get(i);
    if (anchor) ({ x, y, z } = anchor);
    let s = 0; for (const d of D) {
      if (i >= d.i0 && i < d.i1) continue; q.set(x, y, z).applyMatrix4(d.inv); if (q.x < d.x0 || q.x > d.x1 || q.z < d.z0 || q.z > d.z1) continue;
      const h = q.y - d.hoch(q.x, q.z), u = -d.dick - 0.06, w = h > 2.2 || h < u - 0.12 ? 0 : h > 0.6 ? (2.2 - h) / 1.6 : h < u ? (h - u + 0.12) / 0.12 : 1; if (w > 0) s += w * d.feld(q.x, q.z);
    } return s;
  };
  const P = m.pos, S = [0, 0, 0], her = new Map(), von = t => her.get(t) ?? t; // abgeteilte Dreiecke stehen hinten, gehoeren aber weiter zu ihrem Dach
  // lange Teile (Firstbalken, Schwerstangen) unterteilen, sonst spannen sie als Gerade ueber die Senke. Geteilt wird immer die laengste Kante, das endet sicher
  // Jede geteilte Kante gehoert zwei Dreiecken: Das andere bekommt denselben Punkt, sonst klafft nach dem Absenken eine feine Ritze
  const geteilt = new Set(), naht = (a, b) => { a *= 3; b *= 3; if (Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) < 0.6) return ''; const [p, q] = [a, b].map(i => Math.round(P[i] * 1e3) + ',' + Math.round(P[i + 1] * 1e3) + ',' + Math.round(P[i + 2] * 1e3)); return p < q ? p + '|' + q : q + '|' + p; };
  for (let t = n0; t < P.length / 3; t += 3) for (; ;) {
    for (let k = 0; k < 3; k++) S[k] = senk(P[(t + k) * 3], P[(t + k) * 3 + 1], P[(t + k) * 3 + 2], von(t));
    let krumm = false, lang = 0.6, kante = -1; for (let k = 0; k < 3; k++) { const a = (t + k) * 3, b = (t + (k + 1) % 3) * 3, l = Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]); if (l < 0.6) continue; if (l > lang) { lang = l; kante = k; } krumm ||= Math.abs(senk((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2, von(t)) - (S[k] + S[(k + 1) % 3]) / 2) > 0.014; }
    if (!krumm || kante < 0) break; geteilt.add(naht(t + kante, t + (kante + 1) % 3)); her.set(P.length / 3, von(t)); m._teile(t, kante);
  }
  geteilt.delete(''); for (let t = n0; geteilt.size && t < P.length / 3; t += 3) for (let k = 0; k < 3; k++) if (geteilt.has(naht(t + k, t + (k + 1) % 3))) { her.set(P.length / 3, von(t)); m._teile(t, k); k = -1; }
  for (let i = n0; i < P.length / 3; i++) P[i * 3 + 1] += senk(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], von(i - (i % 3)));
  for (const k in m.anchors) if (!FEST.has(k)) for (const a of m.anchors[k]) a.y += senk(a.x, a.y, a.z, -1);
}
// Gedeckte Flaeche im Grundriss. Nur wer ein richtiges Dach traegt, ist ein Haus und steht schief: Standbild, Brunnen, Maibaum, Pranger, Zelt und Teich bleiben im Lot
const DACH = new Set([LAY.TILE, LAY.SLATE, LAY.THATCH, LAY.SHINGLE]);
function dachflaeche(m, n0) { const P = m.pos; let A = 0; for (let i = n0; i < P.length / 3; i += 3) { const t = i * 3; if (!DACH.has(m.aux[i * 4]) || P[t + 1] - m.m.elements[13] < 0.5) continue; const f = (P[t + 5] - P[t + 2]) * (P[t + 6] - P[t]) - (P[t + 3] - P[t]) * (P[t + 8] - P[t + 2]); if (f > 0) A += f / 2; } return A; }
function nachlauf(m, n0, id, v, starr) {
  const P = m.pos, n = () => P.length / 3; if (m._daecher.length) nachsacken(m, n0);
  for (const a of m.anchors.smoke || []) for (let i = n0; i < n(); i++) { if (!RUSSIG.has(m.aux[i * 4])) continue; const dach = DACH.has(m.aux[i * 4]), R = dach ? 1.25 : 0.45, H = dach ? 2 : 0.8, r = Math.hypot(P[i * 3] - a.x, P[i * 3 + 2] - a.z), h = a.y - P[i * 3 + 1]; if (r > R || h < -0.1 || h > H) continue; const k = (dach ? 0.72 : 0.5) * (1 - r / R) * min(1, (H - h) / 0.3); /* auf dem Dach zieht der Russ weiter */ for (let q = 0; q < 3; q++) m.col[i * 3 + q] += (RUSS[q] - m.col[i * 3 + q]) * k; }
  const st = m.bw?.stoff; if (st) { const farbe = new Map(); for (let i = n0; i < n(); i++) { const lay = m.aux[i * 4], e = st[lay]; if (!e || m._echt.has(i)) continue; const c = [m.col[i * 3], m.col[i * 3 + 1], m.col[i * 3 + 2]], key = lay + ':' + c.map(x => x.toFixed(4)); let r = farbe.get(key); if (!r) farbe.set(key, r = gedeckt(getauscht(e, lay, c), e.lay, 1)); const f = LAY_SCALE[lay] / LAY_SCALE[e.lay]; for (let q = 0; q < 3; q++) m.col[i * 3 + q] = r[q]; m.uv[i * 2] *= f; m.uv[i * 2 + 1] *= f; m.aux[i * 4] = e.lay; } }
  if (starr || !m.krumm || dachflaeche(m, n0) < 2) return;
  // Schiefstand der Haeuser: reine Scherung ueber die Hoehe. Ebenen bleiben eben, Fenster behalten ihren Abstand zur Wand
  let s = 7; for (const c of id) s = (s * 31 + c.charCodeAt(0)) | 0; const y0 = m.m.elements[13], w = 2 * PI * hash2(s, v, 71), g = Math.tan((0.5 + hash2(s, v, 72)) * PI / 180) * m.krumm; let top = 0; for (let i = n0; i < n(); i++) top = max(top, P[i * 3 + 1] - y0);
  const k = min(g, 0.12 / max(top, 0.1)), kx = k * Math.cos(w), kz = k * Math.sin(w);
  for (let i = n0; i < n(); i++) { const h = P[i * 3 + 1] - y0, a = i * 3, N = m.nor; P[a] += kx * h; P[a + 2] += kz * h; const ny = N[a + 1] - kx * N[a] - kz * N[a + 2], l = Math.hypot(N[a], ny, N[a + 2]) || 1; N[a] /= l; N[a + 1] = ny / l; N[a + 2] /= l; }
  for (const q in m.anchors) if (!FEST.has(q)) for (const a of m.anchors[q]) { a.x += kx * (a.y - y0); a.z += kz * (a.y - y0); }
}

// Modelle als Bauten kennzeichnen: make(m, Variante, Stufe, Bauweise) und bewegliche Teile laufen mit m.bau. Herrschaftsfarbe bleibt nur an Teilen mit herr: 1.
// Nur der aeusserste Aufruf eines Baus bekommt den Nachlauf. Waren und Feldfruechte (k > 1) und bewegliche Teile bleiben gerade. o.gerade: Namen weiterer Modelle, die im Lot stehen sollen
export function alsBau(M, k = 1, o = {}) {
  const mit = (f, id, teil) => function (m, v, lvl, bw, ...a) {
    const alt = [m.bau, m.bw, m.krumm, m._starr], aussen = !m.bau && !teil && k === 1, n0 = m.pos.length / 3; m.bau = k; m.bw = bw || (m.bau && alt[0] ? m.bw : Mesher.prototype.bw); if (teil) m.krumm = 0;
    if (aussen) { m._starr = imLot(id) || !!o.gerade?.includes(id); m._daecher = []; m._echt = new Set(); }
    const r = f.call(this, m, v, lvl, bw, ...a); if (aussen) { nachlauf(m, n0, id, v || 0, m._starr); m._daecher = []; } [m.bau, m.bw, m.krumm, m._starr] = alt; return r;
  };
  for (const id in M) { const e = M[id]; if (e.make && !e.make.bau) { e.make = mit(e.make, id); e.make.bau = 1; } for (const p of e.parts || []) if (!p.make.bau) { p.make = mit(p.make, id, 1); p.make.bau = 1; } } return M;
}

export class Mesher {
  constructor() {
    this.pos = []; this.nor = []; this.uv = []; this.col = []; this.aux = []; // aux = layer, ao, sway, team
    this.stack = [new THREE.Matrix4()]; this.seed = 1; this.groundAO = true;
    this.anchors = {};   // benannte Punkte (Rauch, Feuer, Licht, Arbeitsplaetze)
    this.parts = [];     // bewegliche Teile
    this.bau = 0;        // > 0: Farbregeln fuer Bauten, siehe alsBau
    this.krumm = 1;      // 0 schaltet Durchhang, Streuung der Balken und Schiefstand ab
    this._starr = false; this._daecher = []; this._echt = new Set();
  }
  get m() { return this.stack[this.stack.length - 1]; }
  push() { this.stack.push(this.m.clone()); return this; }
  pop() { this.stack.pop(); return this; }
  move(x, y, z) { this.m.multiply(_m.makeTranslation(x, y, z)); return this; }
  rotY(a) { this.m.multiply(_m.makeRotationY(a)); return this; }
  rotX(a) { this.m.multiply(_m.makeRotationX(a)); return this; }
  rotZ(a) { this.m.multiply(_m.makeRotationZ(a)); return this; }
  scale(x, y = x, z = x) { this.m.multiply(_m.makeScale(x, y, z)); return this; }
  at(x, y, z, ry, fn) { this.push(); this.move(x, y, z); if (ry) this.rotY(ry); fn(this); this.pop(); return this; }
  rnd() { this.seed++; return hash2(this.seed, 7, 1234); }
  // benannter Ankerpunkt in Gebaeudekoordinaten
  anchor(name, x, y, z, extra) { const p = V(x, y, z).applyMatrix4(this.m); (this.anchors[name] ||= []).push({ x: p.x, y: p.y, z: p.z, ...extra }); return this; }

  // Below -1.5, aux.z encodes a clean construction cut for elevated parts without wind or ground shading.
  revealAt(height, draw) {
    const start = this.pos.length / 3;
    draw();
    for (let i = start; i < this.pos.length / 3; i++) {
      const j = i * 3;
      this.aux[i * 4 + 2] = -2 - height(this.pos[j], this.pos[j + 1], this.pos[j + 2]);
    }
  }

  suspended(y, draw) {
    const support = this.m.elements[13] + y;
    // Allow for the rough edge of the boom, then reveal the rope from top to bottom.
    this.revealAt((x, h) => support + 0.25 + 0.04 * Math.max(0, support - h), draw);
  }

  tri(a, b, c, ua, ub, uc, o, na, nb, nc) {
    const sway = o.sway || (!this.groundAO || this.bau > 1 || o.frei ? this.bodenlos : 0), aoF = o.ao; let lay = o.lay || 0, col = o.c || WEISS, team = o.team || 0;
    if (this.bau && team && !o.herr) { team = 0; col = SCHLICHT[lay] || col; }
    const st = this.bw?.stoff; if (st) { const e = st[lay]; if (o.echt) for (let i = this.pos.length / 3, k = 0; k < 3; k++) this._echt.add(i + k); else if (e && !team && this.bau <= 1) { const f = LAY_SCALE[lay] / LAY_SCALE[e.lay], g = u => [u[0] * f, u[1] * f]; ua = g(ua); ub = g(ub); uc = g(uc); col = getauscht(e, lay, col); lay = e.lay; } }
    if (this.bau && !team) col = gedeckt(col, lay, this.bau);
    const pts = [a, b, c], uvs = [ua, ub, uc], ns = [na, nb, nc];
    if (!na) { _a.subVectors(b, a); _b.subVectors(c, a); _n.crossVectors(_a, _b).normalize(); }
    const flip = this.m.determinant() < 0; const order = flip ? [0, 2, 1] : [0, 1, 2];
    const nm = new THREE.Matrix3().getNormalMatrix(this.m);
    for (const i of order) {
      const p = pts[i].clone().applyMatrix4(this.m);
      const n = (na ? ns[i].clone() : _n.clone()).applyMatrix3(nm).normalize();
      this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(uvs[i][0], uvs[i][1]);
      let ao = typeof aoF === 'function' ? aoF(p) : (aoF ?? 1);
      if (this.groundAO && !o.noAO) ao *= 0.62 + 0.38 * Math.min(1, Math.max(0, (p.y + 0.02) / 0.7));
      this.col.push(col[0], col[1], col[2]);
      this.aux.push(lay, ao, typeof sway === 'function' ? sway(p) : sway, team);
    }
  }
  // Baustoff nach der Bauweise des Bauherrn: { lay, c }. Ohne geladene Bauweise bleibt alles, wie es ist
  stoff(lay, c) { if (typeof c === 'string') c = lin(c); const e = this.bw?.stoff?.[lay]; return e && this.bau <= 1 ? { lay: e.lay, c: getauscht(e, lay, c || lin(BEZUG[lay] || '#8a8070')) } : { lay, c }; }
  // Dreieck t (Nummer der ersten Ecke) an der Kante k halbieren: die zweite Haelfte kommt hinten dran
  _teile(t, k) {
    const a = t + k, b = t + (k + 1) % 3, c = t + (k + 2) % 3, neu = this.pos.length / 3, L = [[this.pos, 3], [this.nor, 3], [this.uv, 2], [this.col, 3], [this.aux, 4]];
    for (const [A, n] of L) { const mi = []; for (let q = 0; q < n; q++) mi.push(A === this.aux && q !== 1 ? A[a * n + q] : (A[a * n + q] + A[b * n + q]) / 2); for (const e of [null, b, c]) for (let q = 0; q < n; q++) A.push(e === null ? mi[q] : A[e * n + q]); for (let q = 0; q < n; q++) A[b * n + q] = mi[q]; }
    if (this._echt.has(t)) for (let q = 0; q < 3; q++) this._echt.add(neu + q); return this;
  }
  // Viereck a-b-c-d gegen den Uhrzeigersinn von aussen gesehen; UV in Weltmass
  quad(a, b, c, d, o = {}) {
    const s = 1 / (LAY_SCALE[o.lay || 0] * (o.us || 1));
    let U = _a.subVectors(b, a).length(), W = _b.subVectors(d, a).length();
    const U2 = _c.subVectors(c, d).length();
    const u0 = o.u0 ?? this.rnd() * (o.fixUV ? 0 : 1), v0 = o.v0 ?? 0, vs = o.vs || 1;
    const sh = (U - U2) / 2;
    let q = [[u0, v0], [u0 + U * s, v0], [u0 + (U - sh) * s, v0 + W * s * vs], [u0 + sh * s, v0 + W * s * vs]];
    if (o.rotUV) q = q.map(([x, y]) => [y, x]);
    this.tri(a, b, c, q[0], q[1], q[2], o); this.tri(a, c, d, q[0], q[2], q[3], o);
    return this;
  }
  tri3(a, b, c, o = {}) {
    const s = 1 / (LAY_SCALE[o.lay || 0] * (o.us || 1));
    const U = _a.subVectors(b, a).length(); _b.subVectors(c, a); const t = _b.dot(_a.clone().normalize()); const h = Math.sqrt(Math.max(0, _b.lengthSq() - t * t));
    const u0 = this.rnd(); let q = [[u0, 0], [u0 + U * s, 0], [u0 + t * s, h * s]];
    if (o.rotUV) q = q.map(([x, y]) => [y, x]);
    this.tri(a, b, c, q[0], q[1], q[2], o); return this;
  }
  // Quader, Ursprung unten mittig. o.taper verjuengt nach oben, o.skip = 'bt' laesst Boden/Deckel weg
  box(x, y, z, w, h, d, o = {}) {
    const t = o.taper || 0, hw = w / 2, hd = d / 2, tw = hw - t, td = hd - t, sk = o.skip ?? 'b';
    const p = [V(x - hw, y, z + hd), V(x + hw, y, z + hd), V(x + hw, y, z - hd), V(x - hw, y, z - hd), V(x - tw, y + h, z + td), V(x + tw, y + h, z + td), V(x + tw, y + h, z - td), V(x - tw, y + h, z - td)];
    if (!sk.includes('s')) this.quad(p[0], p[1], p[5], p[4], o);       // Sued (+z)
    if (!sk.includes('e')) this.quad(p[1], p[2], p[6], p[5], o);       // Ost (+x)
    if (!sk.includes('n')) this.quad(p[2], p[3], p[7], p[6], o);       // Nord (-z)
    if (!sk.includes('w')) this.quad(p[3], p[0], p[4], p[7], o);       // West (-x)
    if (!sk.includes('t')) this.quad(p[4], p[5], p[6], p[7], { ...o, ...(o.topO || {}), rotUV: false });
    if (!sk.includes('b')) this.quad(p[3], p[2], p[1], p[0], o);
    return this;
  }
  // Balken zwischen zwei Punkten. An Bauten von Hand gebeilt: Staerke und Winkel streuen, lange Balken haben einen Bauch. o.gerade: 1 laesst ihn gerade
  beam(ax, ay, az, bx, by, bz, t = 0.1, o = {}) {
    const a = V(ax, ay, az), b = V(bx, by, bz), dir = b.clone().sub(a), len = dir.length(), oo = { lay: LAY.TIMBER, ...o, rotUV: false }, tw = o.tw || t; if (len < 1e-5) return this;
    dir.normalize(); const up = Math.abs(dir.y) > 0.95 ? V(1, 0, 0) : V(0, 1, 0), S = [a, b];
    if (this.bau === 1 && this.krumm && !this._starr && !o.gerade && len > 0.45 && t >= 0.05 && (oo.lay === LAY.TIMBER || oo.lay === LAY.BARK)) {
      const p = a.clone().applyMatrix4(this.m), i = Math.round(p.x * 97) + 131 * Math.round(p.y * 89), j = Math.round(p.z * 97) + 17 * Math.round(len * 50), h = k => hash2(i, j, 971 + k), K = this.krumm;
      t *= 1 + (h(0) * 0.24 - 0.11) * K; // nur in der Ansicht: der Vorsprung vor der Wand bleibt, sonst flimmern Balken gegeneinander
      const quer = Math.hypot(dir.x, dir.y) > 0.2 ? V(-dir.y, dir.x, 0).normalize() : V(0, 1, 0); // versetzt nur in der Wandebene, nach vorn oder hinten taucht nichts ab
      const mi = a.clone().add(b).multiplyScalar(0.5); b.addScaledVector(quer, (h(2) * 2 - 1) * min(0.02, 0.008 * len, 0.15 * t) * K);
      if (len >= 1.8 && !this._aufDach(mi)) { const f = min(0.03, (0.01 + 0.01 * h(3)) * len) * K, w = Math.abs(dir.y) < 0.3 ? V(0, -f, 0) : quer.clone().multiplyScalar(h(4) < 0.5 ? -f : f); S.splice(1, 0, ...(len < 3 ? [0.45 + 0.1 * h(5)] : [0.34, 0.67]).map(q => a.clone().lerp(b, q).add(w))); }
    }
    const r = new THREE.Vector3().crossVectors(dir, up).normalize().multiplyScalar(tw / 2), q = new THREE.Vector3().crossVectors(r, dir).normalize().multiplyScalar(t / 2), R = S.map(c => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => c.clone().addScaledVector(r, x).addScaledVector(q, y)));
    const k = 1 / (LAY_SCALE[oo.lay] * (o.us || 1)) * (o.vs || 1); for (const [x, y] of [[1, 0], [2, 1], [3, 2], [0, 3]]) { const u0 = o.u0 ?? this.rnd(); let v0 = o.v0 ?? 0; if (o.wand && (x + y === 1 ? -q.z : x + y === 5 ? q.z : x + y === 3 && x === 2 ? r.z : -r.z) < -0.35 * t) continue; /* wand: liegt auf einer Wand (+z aussen), die Rueckseite steckt darin */ for (let i = 1; i < R.length; i++) { this.quad(R[i - 1][x], R[i - 1][y], R[i][y], R[i][x], { ...oo, u0, v0 }); v0 += S[i].distanceTo(S[i - 1]) * k; } }
    if (!o.open) { const e = { ...oo, rotUV: true, lay: o.endLay ?? oo.lay }, Z = R[R.length - 1]; this.quad(R[0][0], R[0][1], R[0][2], R[0][3], e); this.quad(Z[1], Z[0], Z[3], Z[2], e); }
    return this;
  }
  // liegt der Punkt (Koordinaten des Aufrufers) auf einem schon gebauten Dach?
  _aufDach(p) { if (!this._daecher.length) return false; const g = p.clone().applyMatrix4(this.m), q = V(0, 0, 0); return this._daecher.some(d => { q.copy(g).applyMatrix4(d.inv); if (q.x < d.x0 || q.x > d.x1 || q.z < d.z0 || q.z > d.z1) return false; const h = q.y - d.hoch(q.x, q.z); return h > -0.3 && h < 0.5; }); }
  // Zylinder/Kegelstumpf mit weichen Normalen
  cyl(x, y, z, r0, r1, h, seg = 10, o = {}) {
    const s = 1 / LAY_SCALE[o.lay || 0], slope = (r0 - r1) / h, u0 = this.rnd(), a0 = o.a0 || 0, a1 = o.a1 ?? Math.PI * 2;
    for (let i = 0; i < seg; i++) {
      const p = a0 + (a1 - a0) * i / seg, q = a0 + (a1 - a0) * (i + 1) / seg, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
      const a = V(x + cp * r0, y, z + sp * r0), b = V(x + cq * r0, y, z + sq * r0), c = V(x + cq * r1, y + h, z + sq * r1), d = V(x + cp * r1, y + h, z + sp * r1);
      let na = V(cp, slope, sp).normalize(), nb = V(cq, slope, sq).normalize(); if (o.flat) { na = nb = V((cp + cq) / 2, slope, (sp + sq) / 2).normalize(); }
      const rr = o.uvR || Math.max(r0, r1), ua = u0 + p * rr * s, ub = u0 + q * rr * s, vh = Math.hypot(h, r0 - r1) * s;
      // Aussenseite: Reihenfolge b,a,d,c (gegen Uhrzeigersinn von aussen)
      this.tri(b, a, d, [ub, 0], [ua, 0], [ua, vh], o, nb, na, na); if (r1 > 1e-4) this.tri(b, d, c, [ub, 0], [ua, vh], [ub, vh], o, nb, na, nb);
      if (r1 > 1e-4 && !(o.skip || '').includes('t')) { const t = V(x, y + h, z), cap = { ...o, ...(o.topO || {}) }, k = 1 / LAY_SCALE[cap.lay || 0]; this.tri(t, c, d, [x * k, z * k], [c.x * k, c.z * k], [d.x * k, d.z * k], cap); }
      if ((o.bottom) && r0 > 1e-4) { const t = V(x, y, z); this.tri(t, a, b, [0, 0], [a.x * s, a.z * s], [b.x * s, b.z * s], o); }
    }
    return this;
  }
  cone(x, y, z, r, h, seg = 12, o = {}) { return this.cyl(x, y, z, r, 0, h, seg, o); }
  // verrauschte Kugel (Laub, Heuhaufen, Felsen). o.sq = Stauchung in Y
  blob(x, y, z, r, o = {}) {
    const nu = o.nu || 7, nv = o.nv || 5, sq = o.sq || 1, am = o.noise ?? 0.18, sd = this.seed++ * 13, s = 1 / LAY_SCALE[o.lay || 0], half = o.half ? 0.5 : 1;
    const P = (i, j) => { const th = Math.PI * half * j / nv, ph = 2 * Math.PI * (i % nu) / nu; const k = (j === 0 || (j === nv && !o.half)) ? hash2(0, j, sd) : hash2(i % nu, j, sd); const rr = r * (1 + am * (k * 2 - 1)); return V(x + Math.sin(th) * Math.cos(ph) * rr, y + Math.cos(th) * rr * sq, z + Math.sin(th) * Math.sin(ph) * rr); };
    const c0 = V(x, y, z), N = p => p.clone().sub(c0).multiply(V(1, 1 / (sq * sq), 1)).normalize();
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
      const uv = (ii, jj) => [ii / nu * 2 * Math.PI * r * s * 0.8, jj / nv * Math.PI * r * s];
      const f = o.flat;
      if (j > 0) this.tri(a, b, c, uv(i, j), uv(i + 1, j), uv(i + 1, j + 1), o, f ? null : N(a), f ? null : N(b), f ? null : N(c));
      if (j < nv - 1 || o.half) this.tri(a, c, d, uv(i, j), uv(i + 1, j + 1), uv(i, j + 1), o, f ? null : N(a), f ? null : N(c), f ? null : N(d));
    }
    return this;
  }

  // ---------- Daecher ----------
  // Gemeinsam: Die Dachhaut ist ein Punktnetz mit durchhaengendem First, welliger Traufe und leichten Beulen (Feld aus hash2, nie aus rnd()).
  // Die Oberflaeche liegt am Rand, wo sie immer lag; die Decke wird nur nach unten dicker. o.gerade: 1 schaltet die Verformung ab.
  _netz(G, U, o) { // G[j][i]: i nach rechts, j nach oben, von aussen gesehen
    const nv = G.length - 1, nu = G[0].length - 1, N = G.map((R, j) => R.map((p, i) => { const f = (jj, a, b) => V(0, 0, 0).crossVectors(G[jj][b].clone().sub(G[jj][a]), G[min(nv, j + 1)][i].clone().sub(G[max(0, j - 1)][i])); let n = f(j, max(0, i - 1), min(nu, i + 1)); if (n.lengthSq() < 1e-9) n = f(max(0, j - 1), 0, nu); return n.normalize(); }));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = G[j][i], b = G[j][i + 1], c = G[j + 1][i + 1], d = G[j + 1][i]; this.tri(a, b, c, U(a, j), U(b, j), U(c, j + 1), o, N[j][i], N[j][i + 1], N[j + 1][i + 1]); if (c.distanceToSquared(d) > 1e-8) this.tri(a, c, d, U(a, j), U(c, j + 1), U(d, j + 1), o, N[j][i], N[j + 1][i + 1], N[j + 1][i]); }
  }
  // Stoff, Dicke und Randbrett eines Dachs
  _haut(o, lay, hex, th) {
    const alt = { lay: o.lay ?? lay, c: o.c || lin(hex), echt: o.echt }, R = o.echt ? alt : this.stoff(alt.lay, alt.c), dick = max(th, ({ [LAY.THATCH]: 0.18, [LAY.SHINGLE]: 0.10, [LAY.TILE]: 0.11 }[R.lay] || 0.07) * min(1, th / 0.08)), holz = o.edge || lin('#4f4133');
    return { alt, R, dick, s: 1 / LAY_SCALE[alt.lay], K: o.gerade || this.bau > 1 ? 0 : this.krumm, traufe: { lay: R.lay, c: R.c.map(v => v * (R.lay === LAY.THATCH ? 0.8 : 0.7)), echt: o.echt }, edge: R.lay === LAY.THATCH ? { lay: LAY.THATCH, c: R.c.map(v => v * 0.8), echt: o.echt } : { lay: LAY.TIMBER, c: holz }, unter: R.lay === LAY.THATCH ? { lay: LAY.THATCH, c: R.c.map(v => v * 0.6), ao: 0.8, echt: o.echt } : { lay: LAY.TIMBER, c: holz.map(v => v * 1.5), ao: 0.8 } };
  }
  // Untersicht nur an drei Stellen geknickt: Traufkante U und Firstkante W auf diese Sehnen legen. q = Dachseite, beide knicken an derselben Stelle. Gibt [U, W, Knickstellen] zurueck
  _unten(U, W, q = 1) { const n = U.length - 1, H = n > 1 ? [0, q > 0 ? n >> 1 : n - (n >> 1), n] : [0, 1]; for (let k = 1; k < H.length; k++) { const a = H[k - 1], b = H[k]; for (let i = a + 1; i < b; i++) for (const A of [U, W]) A[i].lerpVectors(A[a], A[b], (i - a) / (b - a)); } return [U, W, H]; }
  // Stirn an beiden Giebelseiten als Faecher von der Traufe aus: G = Netz der Dachhaut, U und W = Unterkante an Traufe und First
  _ortgang(G, U, W, run, o) {
    const ny = G.length - 1, nx = U.length - 1, k = 1 / LAY_SCALE[o.lay];
    for (const e of [0, nx]) { const P = [U[e], W[e], ...G.map(R => R[e]).reverse()], T = P.map((p, i) => [(e ? 1 : -1) * (i ? (i === 1 ? 1 : (ny + 2 - i) / ny) : 0) * run * k, i > 1 ? (p.y - U[e].y - (W[e].y - U[e].y) * (ny + 2 - i) / ny) * k : 0]); for (let i = 1; i + 1 < P.length; i++) { const [a, b] = e ? [i, i + 1] : [i + 1, i]; this.tri(P[0], P[a], P[b], T[0], T[a], T[b], o); } }
  }
  _dach(i0, d) { this._daecher.push({ i0, i1: this.pos.length / 3, inv: this.m.clone().invert(), ...d }); }
  // Firstabdeckung entlang der Punkte F: Strohwulst, Firstbretter, Hohlziegel oder flacher Streifen. al = Dachneigung, g = Groesse
  _first(F, al, R, g, c0) {
    const ca = Math.cos(al), sa = Math.sin(al), q = (s, n, k) => [k * (s * ca + n * sa) * g, (n * ca - s * sa) * g], art = R.lay === LAY.THATCH ? 0 : R.lay === LAY.SHINGLE ? 1 : R.lay === LAY.TILE ? 2 : 3, c = c0 || R.c;
    const B = [[q(0.17, -0.02, 1), q(0.10, 0.055, 1), [0, 0.09 * g], q(0.10, 0.055, -1), q(0.17, -0.02, -1)], [q(0.10, -0.01, 1), q(0.10, 0.03, 1), q(-0.035, 0.03, 1), q(0.10, 0.03, -1), q(0.10, -0.01, -1)], [-0.35, 0.8, 1.571, 2.34, 3.49].map(a => [Math.cos(a) * 0.062 * g, Math.sin(a) * 0.062 * g]), [q(0.075, 0.012, 1), [0, 0.022 * g], q(0.075, 0.012, -1)]][art];
    const o = art === 0 ? { lay: LAY.THATCH, c: c.map(v => v * 0.82) } : art === 1 ? { lay: LAY.PLANKS, c: c.map(v => v * 0.92), rotUV: true } : { lay: LAY.PLAIN, c: c.map(v => v * (art === 2 ? 0.88 : 0.8)) }, s = 1 / LAY_SCALE[o.lay], n = F.length - 1, rund = art === 0 || art === 2;
    const T = [0]; for (let k = 1; k < B.length; k++) T.push(T[k - 1] + Math.hypot(B[k][0] - B[k - 1][0], B[k][1] - B[k - 1][1])); const NB = B.map((_, k) => { const a = B[max(0, k - 1)], b = B[min(B.length - 1, k + 1)]; return V(0, a[0] - b[0], b[1] - a[1]).normalize(); });
    for (let i = 0; i < n; i++) {
      const a = F[i], b = F[i + 1], ka = art === 2 ? 1.1 : 1, kb = art === 2 ? 0.93 : 1, P = (f, p, k) => V(f.x, f.y + p[1] * k, f.z + p[0] * k), oo = art ? { ...o, c: o.c.map(v => v * (0.93 + 0.14 * hash2(i, Math.round(a.x * 50), 41))) } : o; // jeder Firstziegel steckt im naechsten
      for (let k = 0; k + 1 < B.length; k++) { const p = P(a, B[k], ka), q1 = P(b, B[k], kb), r = P(b, B[k + 1], kb), t = P(a, B[k + 1], ka), uv = (x, w) => (o.rotUV ? [w * s, x * s] : [x * s, w * s]), [n0, n1] = rund ? [NB[k], NB[k + 1]] : [null, null]; this.tri(p, q1, r, uv(a.x, T[k]), uv(b.x, T[k]), uv(b.x, T[k + 1]), oo, n0, n0, n1); this.tri(p, r, t, uv(a.x, T[k]), uv(b.x, T[k + 1]), uv(a.x, T[k + 1]), oo, n0, n1, n1); }
    }
    if (art < 3) for (const [f, e, k] of [[F[0], -1, art === 2 ? 1.1 : 1], [F[n], 1, art === 2 ? 0.93 : 1]]) for (let j = 1; j + 1 < B.length; j++) { const [x, y, z] = [B[0], B[j], B[j + 1]].map(p => V(f.x, f.y + p[1] * k, f.z + p[0] * k)), uv = p => [p.z * s, p.y * s]; if (e > 0) this.tri(x, z, y, uv(x), uv(z), uv(y), o); else this.tri(x, y, z, uv(x), uv(y), uv(z), o); }
  }
  // Satteldach: First laeuft entlang X (axis 'x') oder Z. w,d = Aussenmasse der Waende, h = Firsthoehe, ov = Ueberstand. Durchhang 5 Prozent der Firstlaenge, hoechstens 0,14, zwischen gemauerten Giebeln (og bis 0,03) die Haelfte. o.sag = Mindestmass, o.hang = Hoechstmass (0 = First gerade, Flaeche bleibt uneben)
  _hang(L, og, o) { return min(o.hang ?? 0.14, 0.14, max(0.05 * L * (og <= 0.03 ? 0.5 : 1), o.sag || 0)); }
  gable(x, y, z, w, d, h, o = {}) {
    if (o.axis === 'z') { this.push(); this.move(x, y, z); this.rotY(PI / 2); this.gable(0, 0, 0, d, w, h, { ...o, axis: 'x' }); this.pop(); return this; }
    const ov = o.ov ?? 0.22, og = o.og ?? 0.18, th = (o.th ?? 0.09) + (this.krumm && this.bau <= 1 ? 0.008 : 0), hw = w / 2, hd = d / 2, k = h / hd, ey = y - ov * k, x0 = x - hw - og, x1 = x + hw + og, L = x1 - x0, Z = hd + ov, ry = y + h, run = Math.hypot(Z, ry - ey), { alt, R, dick, s, K, edge, traufe, unter } = this._haut(o, LAY.TILE, '#7f5540', th);
    this.seed += max(1, Math.round(L / 1.2)) * 4 + 4 + (o.ridge !== false ? 6 : 0); // Zufallsfolge der Modelle nicht verschieben
    const i0 = this.pos.length / 3, sd = this._saat(x, z, w, d), nx = K ? (L < 0.9 ? 1 : max(L > 1.8 ? 4 : 2, Math.ceil(L / 0.7))) : max(1, Math.round(L / 1.2)), ny = !K || run < 0.6 ? 1 : run < 1.4 ? 2 : 3, sag = nx > 1 ? this._hang(L, og, o) * K : 0, p = 0.8 + 0.45 * hash2(sd, 1, 5), wel = nx > 1 ? 0.02 * K * min(1, L / 2) : 0, bl = ny > 1 && nx > 1 ? 0.018 * K : 0, rand = nx > 1 ? 0.03 * K : 0;
    const feld = (px, pz) => { if (!K) return 0; const u = klemm((px - x0) / L, 0, 1), t = klemm(1 - Math.abs(pz - z) / Z, 0, 1); return -sag * Math.sin(PI * u ** p) * t ** 1.5 + wel * (1 - t) ** 2 * (weich(px * 1.3 + 50, pz > z ? 3.5 : 9.5, sd) - 0.25) + bl * 4 * t * (1 - t) * weich(px * 1.9 + 50, pz * 1.9 + 50, sd + 1); }, hoch = (px, pz) => ry + th - (ry - ey) * Math.abs(pz - z) / Z;
    const X = i => x0 + L * i / nx, oben = (i, j, q) => { // Raender ungleich lang: Traufe rutscht in der Dachebene, Ortgang seitlich
      let pz = z + q * Z * (1 - j / ny), px = X(i); if (rand && j === 0) pz += q * rand * weich(px * 2.3 + 50, q * 7 + 50, sd + 2); if (rand && (i === 0 || i === nx)) px += 0.8 * rand * (hash2(sd, i + 7 * q, 6) * (1 - j / ny) + hash2(sd, i, 7) * j / ny - 0.5); return V(px, hoch(0, pz) + feld(X(i), pz), pz);
    }, ein = R.lay === LAY.THATCH ? 0.05 : 0;
    for (const q of [1, -1]) { // Sued- und Nordseite
      const I = i => (q > 0 ? i : nx - i), G = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => oben(I(i), j, q))), T = G[0], F = G[ny], [U, W, H] = this._unten(T.map(v => V(v.x, v.y - dick, v.z - q * ein)), F.map(v => V(v.x, v.y - dick, v.z)), q);
      this._netz(G, (v, j) => [q * v.x * s, j / ny * run * s], alt); for (let i = 0; i < nx; i++) this.quad(U[i], U[i + 1], T[i + 1], T[i], { ...traufe, u0: q * T[i].x / LAY_SCALE[traufe.lay] }); for (let k = 1; k < H.length; k++) { const i = H[k - 1], j = H[k]; this.quad(innen(U[j], W[j]), innen(U[i], W[i]), W[i], W[j], { ...unter, u0: q * T[i].x / LAY_SCALE[edge.lay] }); }
      this._ortgang(G, U, W, run, edge);
    }
    if (o.ridge !== false) { const F = Array.from({ length: nx + 1 }, (_, i) => oben(i, ny, 1)); F[0].x -= 0.02; F[nx].x += 0.02; this._first(F, Math.atan2(ry - ey, Z), R, klemm(run / 1.1, 0.45, 1), o.ridgeC); }
    if (K && nx > 1) this._dach(i0, { x0, x1, z0: z - Z, z1: z + Z, hoch, feld, dick });
    // Giebelwaende
    if (o.gable !== false) {
      const g = o.gable || { lay: LAY.PLASTER, c: lin('#cfc4a8') };
      this.tri3(V(x + hw, y, z + hd), V(x + hw, y, z - hd), V(x + hw, y + h, z), g); this.tri3(V(x - hw, y, z - hd), V(x - hw, y, z + hd), V(x - hw, y + h, z), g);
    }
    return this;
  }
  // Selbst gebaute Daecher (eigene Netze der Modellpakete) sacken mit durch: gleiche Masse wie gable, First entlang x. Vorher oder nachher aufrufen, gilt fuer alles im Umriss des Dachs
  senke(x, y, z, w, d, h, o = {}) {
    if (o.axis === 'z') { this.push(); this.move(x, y, z); this.rotY(PI / 2); this.senke(0, 0, 0, d, w, h, { ...o, axis: 'x' }); this.pop(); return this; }
    const ov = o.ov ?? 0.22, og = o.og ?? 0.18, th = o.th ?? 0.09, X = w / 2 + og, Z = d / 2 + ov, L = 2 * X, ey = y - ov * h / (d / 2), K = this.bau > 1 ? 0 : this.krumm, sd = this._saat(x, z, w, d), sag = this._hang(L, og, o) * K, p = 0.8 + 0.45 * hash2(sd, 1, 5); if (!K) return this;
    this._dach(-1, { i1: -1, x0: x - X, x1: x + X, z0: z - Z, z1: z + Z, dick: max(th, o.dick || 0), hoch: (px, pz) => y + h + th - (y + h - ey) * Math.abs(pz - z) / Z, feld: (px, pz) => { const u = klemm((px - x + X) / L, 0, 1), t = klemm(1 - Math.abs(pz - z) / Z, 0, 1); return -sag * Math.sin(PI * u ** p) * t ** 1.5 + 0.02 * K * (1 - t) ** 2 * (weich(px * 1.3 + 50, pz > z ? 3.5 : 9.5, sd) - 0.25); } }); return this;
  }
  _saat(x, z, w, d) { const p = V(x, 0, z).applyMatrix4(this.m); return 3 + Math.round(p.x * 41) + 97 * Math.round(p.z * 43) + 389 * Math.round(p.y * 23) + 1201 * Math.round((w + 1.7 * d) * 29); }
  // Walmdach
  hip(x, y, z, w, d, h, o = {}) {
    if (d > w) { this.push(); this.move(x, y, z); this.rotY(PI / 2); this.hip(0, 0, 0, d, w, h, o); this.pop(); return this; }
    const ov = o.ov ?? 0.2, hw = w / 2 + ov, hd = d / 2 + ov, r1 = max(0, w / 2 - d / 2 * (o.steep || 1)), rl = r1 > 0.01 ? r1 : 0, k = h / (d / 2), ey = y - ov * k * 0.6, ry = y + h, run = Math.hypot(hd, ry - ey), { alt, R, dick, s, K, traufe, unter } = this._haut(o, LAY.TILE, '#7f5540', min(0.08, 0.05 * w + 0.02));
    this.seed += 5 + (rl ? 6 : 0); const i0 = this.pos.length / 3, sd = this._saat(x, z, w, d), gr = K && w > 0.8, nv = gr && run > 0.6 ? 2 : 1, sag = gr && rl > 0.25 ? klemm(0.1 * rl, 0.05, 0.1) * K : 0, wel = gr ? 0.02 * K : 0, bl = nv > 1 ? 0.016 * K : 0, rand = gr ? 0.03 * K : 0;
    const hoehe = (px, pz) => klemm(min(1 - Math.abs(pz - z) / hd, 1 - (Math.abs(px - x) - rl) / (hw - rl)), 0, 1), hoch = (px, pz) => ey + (ry - ey) * hoehe(px, pz), feld = (px, pz) => { if (!gr) return 0; const t = hoehe(px, pz); return (sag ? -sag * Math.cos(PI / 2 * min(1, Math.abs(px - x) / rl)) ** 0.85 * t ** 1.5 : 0) + wel * (1 - t) ** 2 * (weich(px * 1.3 + 50, pz * 1.3 + 50, sd) - 0.25) + bl * 4 * t * (1 - t) * weich(px * 1.9 + 50, pz * 1.9 + 50, sd + 1); };
    const E = [[-hw, hd], [hw, hd], [hw, -hd], [-hw, -hd]], S = [[-rl, 0], [rl, 0], [rl, 0], [-rl, 0]], yu = ey - dick, saum = [];
    for (let e = 0; e < 4; e++) { // Sued, Ost, Nord, West
      const [a, b] = [E[e], E[(e + 1) % 4]], [c, f] = e % 2 ? [S[e], S[e]] : [S[e], S[(e + 1) % 4]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = gr ? max(e % 2 ? 1 : sag ? 4 : 1, Math.ceil(len / 1.0)) : 1;
      const G = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => { const u = i / nu, t = j / nv, L = q => (a[q] + (b[q] - a[q]) * u) * (1 - t) + (c[q] + (f[q] - c[q]) * u) * t, px = x + L(0), pz = z + L(1); return V(px + (j ? 0 : rand * weich(px * 2.3 + 50, pz * 2.3 + 50, sd + 2)), ey + (ry - ey) * t + feld(px, pz), pz + (j ? 0 : rand * weich(px * 2.3 + 50, pz * 2.3 + 50, sd + 3))); }));
      const lauf = [v => v.x, v => -v.z, v => -v.x, v => v.z][e]; this._netz(G, (v, j) => [lauf(v) * s, j / nv * run * s], alt); for (let i = 0; i < nu; i++) { const p = G[0][i], q = G[0][i + 1]; saum.push(V(p.x, yu, p.z)); this.quad(V(p.x, yu, p.z), V(q.x, yu, q.z), q, p, { ...traufe, u0: lauf(p) / LAY_SCALE[traufe.lay] }); }
    }
    const us = 1 / LAY_SCALE[unter.lay], mitte = V(x, yu, z); for (let i = 0; i < saum.length; i++) { const p = saum[i], q = saum[(i + 1) % saum.length]; this.tri(mitte, q, p, [x * us, z * us], [q.x * us, q.z * us], [p.x * us, p.z * us], unter); }
    if (rl) { const n = sag ? max(2, Math.ceil(2 * rl / 0.55)) : 1; this._first(Array.from({ length: n + 1 }, (_, i) => { const px = x - rl + 2 * rl * i / n; return V(px, ry + feld(px, z), z); }), Math.atan2(ry - ey, hd), R, klemm(run / 1.1, 0.45, 1), o.ridgeC); }
    if (gr) this._dach(i0, { x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd, hoch, feld, dick });
    return this;
  }
  // Pultdach, faellt nach +z ab. Die Oberkante liegt an der Wand und bleibt gerade
  lean(x, y, z, w, d, h, o = {}) {
    const ov = o.ov ?? 0.15, hw = w / 2 + ov, th = 0.08, z0 = z - d / 2, z1 = z + d / 2 + ov, y0 = y + h, y1 = y - ov * h / d, run = Math.hypot(z1 - z0, y0 - y1), { alt, dick, s, K, edge, traufe, unter } = this._haut(o, LAY.SHINGLE, '#6b6052', th);
    this.seed += 6; const i0 = this.pos.length / 3, sd = this._saat(x, z, w, d), nx = K && w > 0.9 ? Math.ceil(2 * hw / 0.75) : 1, ny = nx > 1 && run > 0.6 ? 2 : 1, sag = nx > 1 ? min(0.06, 0.03 * w) * K : 0, wel = nx > 1 ? 0.02 * K : 0;
    const X = i => x - hw + 2 * hw * i / nx, hoch = (px, pz) => y1 + th + (y0 - y1) * (z1 - pz) / (z1 - z0), feld = (px, pz) => { const u = klemm((px - x + hw) / (2 * hw), 0, 1), t = klemm((z1 - pz) / (z1 - z0), 0, 1); return -sag * Math.sin(PI * u) * (1 - t) * (0.6 + 1.6 * t) + wel * (1 - t) ** 2 * (weich(px * 1.3 + 50, 3.5, sd) - 0.25); };
    const G = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => { const pz = z1 + (z0 - z1) * j / ny + (j || !wel ? 0 : 0.03 * K * weich(X(i) * 2.3 + 50, 7, sd + 2)); return V(X(i), hoch(0, pz) + feld(X(i), pz), pz); })), T = G[0], F = G[ny], [U, W, H] = this._unten(T.map(v => V(v.x, v.y - dick, v.z)), F.map(v => V(v.x, y0, v.z)));
    this._netz(G, (v, j) => [v.x * s, j / ny * run * s], alt); for (let i = 0; i < nx; i++) this.quad(U[i], U[i + 1], T[i + 1], T[i], { ...traufe, u0: T[i].x / LAY_SCALE[traufe.lay] }); for (let k = 1; k < H.length; k++) { const i = H[k - 1], j = H[k]; this.quad(innen(U[j], W[j]), innen(U[i], W[i]), W[i], W[j], { ...unter, u0: T[i].x / LAY_SCALE[edge.lay] }); }
    this.quad(W[nx], W[0], F[0], F[nx], { ...edge, u0: 0.3 }); // Kante oben, sonst sieht man von hinten durch
    this._ortgang(G, U, W, run, edge);
    if (nx > 1) this._dach(i0, { x0: x - hw, x1: x + hw, z0, z1, hoch, feld, dick });
    if (o.sides) { this.tri3(V(x + w / 2, y, z + d / 2), V(x + w / 2, y, z0), V(x + w / 2, y0, z0), o.sides); this.tri3(V(x - w / 2, y, z0), V(x - w / 2, y, z + d / 2), V(x - w / 2, y0, z0), o.sides); }
    return this;
  }

  // ---------- Sockel, Backstein und Blockbau (Ordensland) ----------
  // Feldsteinsockel um einen Baukoerper (w x d = Aussenmasse der Wand). Reicht 0,35 unter den Ursprung, damit am Hang kein Spalt bleibt; Oberkante ungleich hoch.
  // o: h 0.30, tief 0.35, vor 0.05, anlauf 0.04, lay COBBLE, c, y 0, ohne 'n' (Seiten s e n w), luecken [{ seite: 's', x: 0, b: 0.6 }] (x = laengs der Seite, von aussen gesehen nach rechts), findlinge 1 (grosse Steine an den Ecken)
  sockel(x, z, w, d, o = {}) {
    const h = o.h ?? 0.3, tief = o.tief ?? 0.35, vor = o.vor ?? 0.05, an = o.anlauf ?? 0.04, y = o.y || 0, st = { lay: o.lay ?? LAY.COBBLE, c: o.c || lin('#6f695d'), echt: o.echt }, kr = { ...st, c: st.c.map(v => v * 1.12) }, k = 1 / LAY_SCALE[st.lay], sd = this._saat(x, z, w, d), eck = e => h * (0.95 + 0.3 * hash2(sd, e, 11));
    [['s', x, z + d / 2, w, d, 0], ['e', x + w / 2, z, d, w, PI / 2], ['n', x, z - d / 2, w, d, PI], ['w', x - w / 2, z, d, w, -PI / 2]].forEach(([n, cx, cz, len, , ry], e) => {
      if ((o.ohne || '').includes(n)) return; const a = -len / 2, b = len / 2, L = (o.luecken || []).filter(l => l.seite === n).sort((p, q) => p.x - q.x), T = []; let von = a; for (const l of L) { if (l.x - l.b / 2 > von + 0.05) T.push([von, l.x - l.b / 2]); von = max(von, l.x + l.b / 2); } if (b > von + 0.05) T.push([von, b]);
      this.at(cx, y, cz, ry, m => { for (const [p, q] of T) {
        const nn = max(1, Math.round((q - p) / 0.42)), R = Array.from({ length: nn + 1 }, (_, i) => {
          const re = i === nn && q === b, li = i === 0 && p === a, u = i && i < nn ? p + (q - p) * (i + 0.5 * (hash2(sd + e, i, 12) - 0.5)) / nn : i ? q : p, hh = li ? eck(e) : re ? eck((e + 1) % 4) : h * (0.8 + 0.45 * hash2(sd + e, i, 13)), j = li || re ? 0 : 0.02 * (hash2(sd + e, i, 14) - 0.5), g = li ? -1 : re ? 1 : 0; // Ecken gehoeren beiden Seiten
          return [V(u + g * (vor + an), -tief, vor + an + j), V(u + g * vor, hh, vor + j), V(u, hh + 0.02, -0.012)];
        });
        for (let i = 0; i < nn; i++) { const [A0, A1, A2] = R[i], [B0, B1, B2] = R[i + 1], uv = v => [(v.x + e * 3.7) * k, (v.y + tief) * k], uo = v => [(v.x + e * 3.7) * k, (h + tief - v.z) * k]; m.tri(A0, B0, B1, uv(A0), uv(B0), uv(B1), st); m.tri(A0, B1, A1, uv(A0), uv(B1), uv(A1), st); m.tri(A1, B1, B2, uo(A1), uo(B1), uo(B2), kr); m.tri(A1, B2, A2, uo(A1), uo(B2), uo(A2), kr); }
        const kopf = ([A0, A1, A2], g) => { const A3 = V(A0.x, -tief, -0.012), P = g > 0 ? [A0, A3, A2, A1] : [A3, A0, A1, A2], uv = v => [v.z * k, (v.y + tief) * k]; m.tri(P[0], P[1], P[2], ...P.slice(0, 3).map(uv), st); m.tri(P[0], P[2], P[3], uv(P[0]), uv(P[2]), uv(P[3]), st); }; // Wange an Luecken und freien Enden
        if (p !== a) kopf(R[0], -1); if (q !== b) kopf(R[nn], 1);
      } });
    });
    if (o.findlinge !== 0) for (const [i, [sx, sz]] of [[1, 1], [1, -1], [-1, -1], [-1, 1]].entries()) { const f = hash2(sd, i, 15); if (f < 0.25) continue; this.push(); this.move(x + sx * (w / 2 + vor * 0.6), y + 0.02, z + sz * (d / 2 + vor * 0.6)); this.rotY(f * 6); this.scale(1.25, 0.85 + 0.4 * f, 1); this.blob(0, 0.03, 0, 0.11 + 0.04 * f, { ...st, c: st.c.map(v => v * (0.9 + 0.3 * f)), nu: 6, nv: 4, noise: 0.14 }); this.pop(); }
    return this;
  }
  // ebenes Vieleck in der xy-Ebene, +z aussen, Textur im Weltmass, damit Steinlagen ueber alle Teile durchlaufen
  _eben(P, z, o) { const k = 1 / LAY_SCALE[o.lay || 0], p = P.map(a => V(a[0], a[1], z)), u = P.map(a => [a[0] * k, a[1] * k]); for (let i = 1; i + 1 < p.length; i++) this.tri(p[0], p[i], p[i + 1], u[0], u[i], u[i + 1], o); }
  // Bogenpunkte von links nach rechts ueber einer Oeffnung der Breite w, Kaempfer auf y. art: spitz | rund | flach. Gibt [Punkte, Stichhoehe]
  _bogen(x, w, art, y = 0) {
    const r = w / 2, P = []; if (art === 'spitz') { for (const a of [0, 32, 60]) P.push([x + r - w * Math.cos(a * PI / 180), y + w * Math.sin(a * PI / 180)]); P[2][0] = x; P.push([2 * x - P[1][0], P[1][1]], [2 * x - P[0][0], y]); return [P, w * 0.866]; }
    const st = art === 'flach' ? w * 0.22 : r; for (let i = 0; i <= 4; i++) { const a = PI * (1 - i / 4); P.push(art === 'flach' ? [x - r + w * i / 4, y + st * Math.sin(a)] : [x + Math.cos(a) * r, y + Math.sin(a) * r]); } return [P, st];
  }
  // Wandfeld x0..x1, y0..y1 (Vorderseite zf) mit einer wirklich eingetieften Nische: Mitte n.x, Sohle n.y, n.w x n.h samt Bogen, Rueckwand zn
  _nischenfeld(x0, x1, y0, y1, zf, zn, n, W, F) {
    const [, st] = this._bogen(n.x, n.w, n.bogen), ys = max(n.y + 0.03, n.y + n.h - st), [B] = this._bogen(n.x, n.w, n.bogen, ys), a = n.x - n.w / 2, b = n.x + n.w / 2, L = { ...W, ao: 0.7 };
    if (a > x0) this._eben([[x0, y0], [a, y0], [a, y1], [x0, y1]], zf, W); if (b < x1) this._eben([[b, y0], [x1, y0], [x1, y1], [b, y1]], zf, W); if (n.y > y0 + 1e-4) this._eben([[a, y0], [b, y0], [b, n.y], [a, n.y]], zf, W);
    for (let i = 0; i < 4; i++) this._eben([B[i], B[i + 1], [B[i + 1][0], y1], [B[i][0], y1]], zf, W);
    const R = [[b, n.y], [a, n.y], ...B, [b, n.y]].filter((p, i, A) => !i || Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]) > 1e-5); // Laibung ringsum, Sohle zuerst
    for (let i = 0; i + 1 < R.length; i++) { const p = R[i], q = R[i + 1]; this.quad(V(p[0], p[1], zn), V(q[0], q[1], zn), V(q[0], q[1], zf), V(p[0], p[1], zf), { ...L, u0: 0.1 * i, ...(i ? {} : { ao: 0.95 }) }); }
    this._eben([[a, n.y], [b, n.y], ...B.slice().reverse()], zn, F);
  }
  // Geputzte Blendnische vor einer glatten Wand (xy-Ebene, +z aussen): heller Grund mit vorstehendem Backsteinrahmen, liest sich als Vertiefung, ohne die Wand zu schneiden.
  // x = Mitte, y = Sohle, w x h = lichtes Mass samt Bogen. o: z 0, bogen 'spitz' | 'rund' | 'flach', putz true, c (Grund), rc (Rahmen), r 0.055 (Rahmenbreite), e 0.03 (Vorsprung)
  blendnische(x, y, w = 0.3, h = 0.9, o = {}) {
    const z = o.z || 0, r = o.r ?? 0.055, e = o.e ?? 0.03, bogen = o.bogen || this.bw?.bogen || 'spitz', W = { lay: LAY.BRICK, c: o.rc || lin('#93604a') }, F = o.putz === false ? { ...W, ao: 0.72 } : { lay: LAY.PLASTER, c: o.c || lin('#cfc4a8'), ao: 0.78 }, [B, st] = this._bogen(x, w, bogen), a = x - w / 2, b = x + w / 2, ys = max(y + 0.03, y + h - st), zf = z + e, zn = z + 0.004;
    const I = [[a, y], ...B.map(p => [p[0], p[1] + ys]), [b, y]], A = I.map(([px, py], i) => (i === 0 || i === I.length - 1 ? [px + (i ? r : -r), py] : i === 1 || i === I.length - 2 ? [px + (i === 1 ? -r : r), py] : [x + (px - x) * (1 + 2 * r / w), py + r * (i === 3 ? (bogen === 'spitz' ? 1.6 : 1) : 1)])); // innerer und aeusserer Umriss
    this._eben([[a, y], [b, y], ...B.slice().reverse().map(p => [p[0], p[1] + ys])], zn, F);
    for (let i = 0; i + 1 < I.length; i++) { const p = I[i], q = I[i + 1], P = A[i], Q = A[i + 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-5) continue; this._eben([p, q, Q, P], zf, W); this.quad(V(p[0], p[1], zn), V(q[0], q[1], zn), V(q[0], q[1], zf), V(p[0], p[1], zf), { ...W, ao: 0.7, u0: 0 }); this.quad(V(Q[0], Q[1], z), V(P[0], P[1], z), V(P[0], P[1], zf), V(Q[0], Q[1], zf), { ...W, u0: 0 }); }
    this.box(x, y - 0.045, z + e * 0.7, w + 2 * r + 0.03, 0.045, e * 1.4, { ...W, c: W.c.map(v => v * 0.9), skip: 'n' }); return this;
  }
  // Zierband auf einer Wand (xy-Ebene, +z aussen), laeuft von (ax, ay) nach (bx, by), ay = Unterkante.
  // o.art: 'putz' heller Streifen, 'zahn' Zahnfries aus uebereck gestellten Steinen zwischen zwei Laeuferlagen, 'roll' hochkant gestellte Lage. o: h (zwei Backsteinlagen), e 0.02, z 0, c
  backsteinband(ax, ay, bx, by, o = {}) {
    const lage = LAY_SCALE[LAY.BRICK] / 24, art = o.art || 'putz', len = Math.hypot(bx - ax, by - ay); if (len < 0.02) return this; const h = o.h ?? lage * (art === 'zahn' ? 4 : 2), e = o.e ?? 0.02, W = { lay: LAY.BRICK, c: o.c || lin('#93604a') };
    this.push(); this.move(ax, ay, o.z || 0); this.rotZ(Math.atan2(by - ay, bx - ax));
    const leiste = (y, hh, ee, q) => { this.quad(V(0, y, ee), V(len, y, ee), V(len, y + hh, ee), V(0, y + hh, ee), { ...q, u0: 0, v0: y / LAY_SCALE[q.lay] }); this.quad(V(0, y + hh, ee), V(len, y + hh, ee), V(len, y + hh, 0), V(0, y + hh, 0), { ...q, u0: 0, rotUV: false }); this.quad(V(0, y, 0), V(len, y, 0), V(len, y, ee), V(0, y, ee), { ...q, u0: 0, ao: 0.6, rotUV: false }); for (const [x, g] of [[0, -1], [len, 1]]) { const P = [V(x, y, g > 0 ? ee : 0), V(x, y, g > 0 ? 0 : ee), V(x, y + hh, g > 0 ? 0 : ee), V(x, y + hh, g > 0 ? ee : 0)]; this.quad(...P, { ...q, u0: 0, rotUV: false }); } };
    if (art === 'putz') leiste(0, h, e * 0.6, { lay: LAY.PLASTER, c: o.c || lin('#cfc4a8') }); else if (art === 'roll') leiste(0, h, e, { ...W, rotUV: true });
    else {
      const l = h / 4, n = max(2, Math.round(len / 0.125)), b = len / n, t = min(0.055, b * 0.45); leiste(0, l, e, W); leiste(h - l, l, e + 0.012, W); this.quad(V(0, l, 0.004), V(len, l, 0.004), V(len, h - l, 0.004), V(0, h - l, 0.004), { ...W, c: W.c.map(v => v * 0.45), ao: 0.6, u0: 0 });
      for (let i = 0; i < n; i++) { const x = b * (i + 0.5), f = { ...W, c: W.c.map(v => v * (0.9 + 0.25 * hash2(i, Math.round(len * 90), 21))) }; this.quad(V(x - b * 0.46, l, 0.004), V(x, l, t), V(x, h - l, t), V(x - b * 0.46, h - l, 0.004), { ...f, u0: i * 0.13 }); this.quad(V(x, l, t), V(x + b * 0.46, l, 0.004), V(x + b * 0.46, h - l, 0.004), V(x, h - l, t), { ...f, u0: i * 0.13 + 0.06 }); this.tri(V(x - b * 0.46, l, 0.004), V(x + b * 0.46, l, 0.004), V(x, l, t), [0, 0], [0.05, 0], [0.02, 0.05], { ...f, ao: 0.6 }); }
    }
    this.pop(); return this;
  }
  // Staffelgiebel: Ursprung unten mittig auf Traufhoehe, Vorderseite in der xy-Ebene (+z aussen), Mauer t nach hinten. w = Giebelbreite, h = Firsthoehe des Dachs dahinter.
  // o: stufen (ungerade, 5 bis 9), ueber 0.14 (Ueberstand ueber das Dach), t 0.16, lay BRICK, c, kappe { lay, c } | 0, blenden 'auto' | 0 | Zahl der mittleren Felder, bogen, putz, grund (Farbe der Blenden), pfeiler 0 | 1 (Strebchen zwischen den Feldern mit Spitzen). Gibt die Hoehe der Mitte zurueck
  staffelgiebel(w, h, o = {}) {
    const lage = LAY_SCALE[LAY.BRICK] / 24, n = klemm((o.stufen ?? Math.round(w / 0.42)) | 1, 3, 11), K = (n - 1) / 2, b = w / n, t = o.t ?? 0.16, ueber = o.ueber ?? 0.14, W = { lay: o.lay ?? LAY.BRICK, c: o.c || lin('#93604a') }, kp = o.kappe === 0 ? null : { lay: LAY.TILE, c: lin('#7f5540'), ...(o.kappe || {}) };
    const s = max(1, Math.round(2 * h / n / lage)) * lage, fuss = k => h - max(0, k - 0.5) * 2 * h / n + ueber; let y0 = 0; for (let k = 0; k <= K; k++) y0 = max(y0, fuss(k) - (K - k) * s); y0 = Math.ceil(y0 / lage - 1e-6) * lage; const oben = i => y0 + (K - Math.abs(i - K)) * s, bogen = o.bogen || this.bw?.bogen || 'spitz', felder = o.blenden === 0 ? 0 : typeof o.blenden === 'number' ? o.blenden : n, F = o.putz === false ? { ...W, ao: 0.72 } : { lay: LAY.PLASTER, c: o.grund || lin('#cfc4a8'), ao: 0.8 };
    for (let i = 0; i < n; i++) {
      const x0 = -w / 2 + b * i, x1 = x0 + b, y1 = oben(i), y2 = i ? oben(i - 1) : 0, y3 = i < n - 1 ? oben(i + 1) : 0, nw = b * 0.52, nh = Math.floor((y1 - 0.13 - 2 * lage) / lage) * lage, ny = 2 * lage;
      if (Math.abs(i - K) * 2 < felder && nh > nw * 1.2) this._nischenfeld(x0, x1, 0, y1, 0, -min(0.05, t * 0.4), { x: (x0 + x1) / 2, y: ny, w: nw, h: nh, bogen }, W, F); else this._eben([[x0, 0], [x1, 0], [x1, y1], [x0, y1]], 0, W);
      this.quad(V(x1, 0, -t), V(x0, 0, -t), V(x0, y1, -t), V(x1, y1, -t), { ...W, u0: 0.2 * i }); if (y1 > y2) this.quad(V(x0, y2, -t), V(x0, y2, 0), V(x0, y1, 0), V(x0, y1, -t), { ...W, u0: 0, v0: y2 / LAY_SCALE[W.lay] }); if (y1 > y3) this.quad(V(x1, y3, 0), V(x1, y3, -t), V(x1, y1, -t), V(x1, y1, 0), { ...W, u0: 0, v0: y3 / LAY_SCALE[W.lay] });
      if (!kp) { this.quad(V(x0, y1, 0), V(x1, y1, 0), V(x1, y1, -t), V(x0, y1, -t), W); continue; }
      const g = 0.03, a = x0 - (y1 > y2 ? g : 0), e = x1 + (y1 > y3 ? g : 0), zv = g, zh = -t - g, zm = -t / 2, yf = y1 + 0.075, u = { ...kp, u0: a / LAY_SCALE[kp.lay] }, r = { ...kp, c: kp.c.map(v => v * 0.8), u0: 0 }; // Satteldaechlein je Stufe
      this.quad(V(a, y1, zv), V(e, y1, zv), V(e, yf, zm), V(a, yf, zm), u); this.quad(V(e, y1, zh), V(a, y1, zh), V(a, yf, zm), V(e, yf, zm), u); this.quad(V(a, y1 - 0.02, zv), V(e, y1 - 0.02, zv), V(e, y1, zv), V(a, y1, zv), r); this.quad(V(e, y1 - 0.02, zh), V(a, y1 - 0.02, zh), V(a, y1, zh), V(e, y1, zh), r); this.quad(V(a, y1 - 0.02, zh), V(e, y1 - 0.02, zh), V(e, y1 - 0.02, zv), V(a, y1 - 0.02, zv), { ...r, ao: 0.6 });
      const uk = 1 / LAY_SCALE[W.lay]; if (y1 > y2) this.quad(V(a, y1 - 0.02, zh), V(a, y1 - 0.02, zv), V(a, y1, zv), V(a, y1, zh), r); if (y1 > y3) this.quad(V(e, y1 - 0.02, zv), V(e, y1 - 0.02, zh), V(e, y1, zh), V(e, y1, zv), r); if (y1 > y2) this.tri(V(a, y1, zh), V(a, y1, zv), V(a, yf, zm), [0, 0], [t * uk, 0], [t * uk / 2, 0.075 * uk], W); if (y1 > y3) this.tri(V(e, y1, zv), V(e, y1, zh), V(e, yf, zm), [0, 0], [t * uk, 0], [t * uk / 2, 0.075 * uk], W);
    }
    if (o.pfeiler) for (let i = 0; i <= n; i++) { const x = -w / 2 + b * i, y1 = max(i ? oben(i - 1) : 0, i < n ? oben(i) : 0) + 0.16, q = 0.075; this.box(x, 0, 0.012, q, y1, q, { ...W, skip: 'bt' }); this.cyl(x, y1, 0.012, q * 0.8, 0, 0.13, 4, { ...(kp || W), flat: true, a0: PI / 4, a1: PI * 2.25 }); }
    return y0 + K * s;
  }
  // Blockbau aus runden, ungleichen Staemmen: die Lagen der Laengs- und Querwaende sind um eine halbe Stammdicke versetzt und an den Ecken verkaemmt, die Koepfe stehen verschieden weit vor. Dunkler Kern haelt die Fugen dicht.
  // w x d = Achsmasse der Waende, h = Wandhoehe. o: y 0, r 0.09, ueber 0.16 (Kopfueberstand), seg 8, c, kopf (Farbe des Hirnholzes), lay TIMBER, ohne 'n'. Fenster und Tueren liegen auf z = d / 2 + r. Gibt die Oberkante zurueck
  blockbau(x, z, w, d, h, o = {}) {
    const r = o.r ?? 0.09, y = o.y || 0, ue = o.ueber ?? 0.16, seg = o.seg || 8, c = o.c || lin('#74614c'), lay = o.lay ?? LAY.TIMBER, kopf = o.kopf || lin('#94805f'), n = max(2, Math.round(h / (r * 1.78))), sd = this._saat(x, z, w, d), k = 1 / LAY_SCALE[lay];
    this.box(x, y, z, w - r * 0.6, h, d - r * 0.6, { lay, c: c.map(v => v * 0.38), skip: 'b' });
    for (const [e, [s, cx, cz, len, ry]] of [['s', x, z + d / 2, w, 0], ['e', x + w / 2, z, d, PI / 2], ['n', x, z - d / 2, w, PI], ['w', x - w / 2, z, d, -PI / 2]].entries()) {
      if ((o.ohne || '').includes(s)) continue; const H = (i, q) => hash2(sd + e * 57, i, q), dick = Array.from({ length: n }, (_, i) => 0.84 + 0.32 * H(i, 31)), sum = dick.reduce((a, b) => a + b, 0), quer = e % 2; let yy = quer ? h / n / 2 : 0;
      this.at(cx, y, cz, ry, m => { for (let i = 0; i < n; i++) {
        const t = dick[i] / sum * h, R = t * 0.56, ym = yy + (quer && i === n - 1 ? t / 4 : t / 2), RR = quer && i === n - 1 ? R * 0.62 : R; yy += t; // oberste Querlage nur halb so dick, damit die Traufe eben bleibt. Die Koepfe der obersten Lagen (kz) sind kuerzer, sonst stossen sie durch das Dach
        const f = H(i, 32) < 0.5 ? 1 : -1, r0 = RR * (1 + 0.07 * f), r1 = RR * (1 - 0.07 * f), kz = ue * (i === n - 1 ? 0.35 : i === n - 2 ? 0.7 : 1), xa = -len / 2 - kz * (0.7 + 0.6 * H(i, 33)), xb = len / 2 + kz * (0.7 + 0.6 * H(i, 34)), dy = 0.02 * (H(i, 35) - 0.5), a0 = H(i, 36) * 2 * PI, dreh = 0.7 * (H(i, 40) - 0.5), ton = { lay, c: c.map(v => v * (0.82 + 0.36 * H(i, 37))) }, hk = { lay, c: kopf.map(v => v * (0.8 + 0.35 * H(i, 38))) }, u0 = H(i, 39);
        const P = (q, j) => { const a = a0 + 2 * PI * j / seg + (q ? dreh : 0), rr = (q ? r1 : r0) * (0.94 + 0.12 * H(i * 16 + j % seg, 41 + q)); return V(q ? xb : xa, ym + (q ? dy : -dy) + Math.sin(a) * rr, Math.cos(a) * rr); }, N = j => { const a = a0 + 2 * PI * j / seg; return V(0, Math.sin(a), Math.cos(a)); }, um = 2 * PI * RR * k, la = (xb - xa) * k;
        for (let j = 0; j < seg; j++) { const A = P(0, j), B = P(1, j), C = P(1, j + 1), D = P(0, j + 1), v0 = u0 + um * j / seg, v1 = u0 + um * (j + 1) / seg; m.tri(A, B, C, [v0, 0], [v0, la], [v1, la], ton, N(j), N(j), N(j + 1)); m.tri(A, C, D, [v0, 0], [v1, la], [v1, 0], ton, N(j), N(j + 1), N(j + 1)); }
        for (const q of [0, 1]) { // Stirnholz: unrund, von Hand geschlagen, der verwitterte Rand dunkler. Mehr Ecken als der Stamm, damit es rund wirkt
          const nk = seg + 2, rr = q ? r1 : r0, my = ym + (q ? dy : -dy), Mi = V((q ? xb + 0.006 : xa - 0.006), my + 0.3 * rr * (H(i, 43 + q) - 0.5), 0.3 * rr * (H(i, 45 + q) - 0.5)), g = Mi.clone().applyMatrix4(m.m), R = j => { const a = a0 + 2 * PI * j / nk; return V(q ? xb : xa, my + Math.sin(a) * rr * (0.95 + 0.1 * H(i * 16 + j % nk, 47 + q)), Math.cos(a) * rr * (0.95 + 0.1 * H(i * 16 + j % nk, 49 + q))); }, uv = p => [p.z * k + u0, p.y * k], nn = V(q ? 1 : -1, 0.3 * (H(i, 51 + q) - 0.5), 0.5 * (H(i, 53 + q) - 0.5)).normalize(), h = { ...hk, ao: p => (p.distanceToSquared(g) < 1e-8 ? 1 : 0.35) };
          for (let j = 0; j < nk; j++) { const L = [Mi, R(q ? j + 1 : j), R(q ? j : j + 1)]; m.tri(...L, ...L.map(uv), h, nn, nn, nn); }
        }
      } });
    }
    return y + h;
  }

  // ---------- Fachwerk, Oeffnungen, Details ----------
  // Fachwerkgeschoss: Putzkoerper mit Balkenraster auf allen vier Seiten
  // Wand aus liegenden Staemmen vor einem vorhandenen Baukoerper: Ursprung unten mittig, +z aussen, w und h wie die Wand.
  // loch: Oeffnungen [x0, x1, y0, y1], dort enden die Staemme an Pfosten. quer: Lage um einen halben Stamm versetzt (Nachbarwand), kopf: Laenge der Eckkoepfe
  blockwand(w, h, loch = [], o = {}) {
    const lay = LAY.TIMBER, c = o.c || this.bw?.wand.bauer.c || lin('#74614c'), n = max(2, Math.round(h / 0.165)), t = h / n, R = t * 0.56, z = o.z ?? -0.028, K = o.kopf ?? 0.11, k = 1 / LAY_SCALE[lay], sd = this._saat(w, h, this.m.elements[12], this.m.elements[14]), H = (i, q) => hash2(sd, i, q), A = [-1.3, -0.45, 0.45, 1.3], q0 = o.quer ? 0.5 : 0;
    for (let i = q0 ? -1 : 0; i < n; i++) {
      const y = (i + 0.5 + q0) * t, unten = y - t / 2 < 0, oben = y + t / 2 > h + 1e-6, r = unten || oben ? R * 0.62 : R, ym = unten ? t * 0.25 : oben ? h - t * 0.25 : y, ton = { lay, c: c.map(v => v * (0.82 + 0.34 * H(i, 37))) }, u0 = H(i, 39), N = a => V(0, Math.sin(a), Math.cos(a));
      let X = [[-w / 2, w / 2]]; for (const [a, b, u, v] of loch) if (ym + r * 0.6 > u && ym - r * 0.6 < v) X = X.flatMap(([p, q]) => [[p, min(q, a)], [max(p, b), q]].filter(([p, q]) => q - p > 0.03));
      for (const [xa, xb] of X) for (let j = 0; j < 3; j++) { const P = (x, a) => V(x, ym + Math.sin(a) * r, z + Math.cos(a) * r), a = A[j], b = A[j + 1], L = (xb - xa) * k, U = a => u0 + a * r * k, B = P(xa, a), C = P(xb, a), D = P(xb, b), E = P(xa, b), v0 = xa * k; this.tri(B, C, D, [U(a), v0], [U(a), v0 + L], [U(b), v0 + L], ton, N(a), N(a), N(b)); this.tri(B, D, E, [U(a), v0], [U(b), v0 + L], [U(b), v0], ton, N(a), N(b), N(b)); }
      if (K > 0 && !unten) for (const s of [-1, 1]) { // Eckkopf: ragt ueber die Nachbarwand hinaus, helles Stirnholz
        const xa = s * w / 2, xe = s * (w / 2 + K * (oben ? 0.5 : 0.75 + 0.5 * H(i, 33 + s))), a0 = H(i, 36 + s) * 6, P = (x, j) => { const a = a0 + j * 2 * PI / 5; return V(x, ym + Math.sin(a) * r, z + Math.cos(a) * r); }, M = V(xe, ym, z), hk = { lay, c: lin('#94805f').map(v => v * (0.75 + 0.35 * H(i, 38 + s))) }, uv = p => [p.z * k, p.y * k], nn = V(s, 0, 0);
        for (let j = 0; j < 5; j++) { const B = P(xa, j), C = P(xe, j), D = P(xe, j + 1), E = P(xa, j + 1), n0 = N(a0 + j * PI / 2.5), n1 = N(a0 + (j + 1) * PI / 2.5), v = q => u0 + q * PI / 2.5 * r * k, L = K * k; if (s > 0) { this.tri(B, C, D, [v(j), 0], [v(j), L], [v(j + 1), L], ton, n0, n0, n1); this.tri(B, D, E, [v(j), 0], [v(j + 1), L], [v(j + 1), 0], ton, n0, n1, n1); this.tri(M, D, C, uv(M), uv(D), uv(C), hk, nn, nn, nn); } else { this.tri(B, D, C, [v(j), 0], [v(j + 1), L], [v(j), L], ton, n0, n1, n0); this.tri(B, E, D, [v(j), 0], [v(j + 1), 0], [v(j + 1), L], ton, n0, n1, n1); this.tri(M, C, D, uv(M), uv(C), uv(D), hk, nn, nn, nn); } }
      }
    }
    for (const [a, b, u, v] of loch) { const T = { lay, c: c.map(q => q * 0.8) }; for (const x of [a, b]) this.beam(x, u, 0.012, x, min(v, h - 0.02), 0.012, 0.085, { ...T, gerade: 1 }); if (v < h - 0.05) this.beam(a - 0.03, v, 0.014, b + 0.03, v, 0.014, 0.075, { ...T, gerade: 1 }); if (u > 0.05) this.beam(a - 0.03, u, 0.016, b + 0.03, u, 0.016, 0.075, { ...T, gerade: 1 }); }
    return this;
  }
  timberFrame(x, y, z, w, h, d, o = {}) {
    const wall = { lay: LAY.PLASTER, c: o.c || lin('#cfc4a8'), skip: 'bt' }, T = { c: o.tc || lin('#5a4a3a'), lay: LAY.TIMBER, wand: true }, t = o.t || 0.1, e = 0.025;
    this.box(x, y, z, w, h, d, wall);
    const side = (cx, cz, len, ry, sd) => this.at(cx, y, cz, ry, m => {
      const n = Math.max(1, Math.round(len / (o.bay || 0.85))), hl = len / 2;
      m.beam(-hl, t / 2, e, hl, t / 2, e, t, T); m.beam(-hl, h - t / 2, e, hl, h - t / 2, e, t, T); if (o.mid !== false) m.beam(-hl, h * 0.5, e, hl, h * 0.5, e, t * 0.8, T);
      for (let i = 0; i <= n; i++) { const px = -hl + len * i / n; m.beam(px, 0, e, px, h, e, t, T); }
      for (let i = 0; i < n; i++) { // Streben
        const a = -hl + len * i / n, b = a + len / n, k = hash2(i, sd, 3 + (o.sd || 0));
        if (k < 0.3) m.beam(a, t, e, b, h - t, e, t * 0.75, T); else if (k < 0.6) m.beam(b, t, e, a, h - t, e, t * 0.75, T); else if (k > 0.86) { m.beam(a, t, e, b, h * 0.5, e, t * 0.7, T); m.beam(b, t, e, a, h * 0.5, e, t * 0.7, T); }
      }
    });
    side(x, z + d / 2, w, 0, 1); side(x, z - d / 2, w, Math.PI, 2); side(x + w / 2, z, d, Math.PI / 2, 3); side(x - w / 2, z, d, -Math.PI / 2, 4);
    return this;
  }
  // Fenster in Wandebene (+z zeigt nach aussen). team: Fensterlaeden in Herrschaftsfarbe
  window(x, y, z, w = 0.2, h = 0.28, o = {}) {
    const dark = { c: lin('#1b1a1e'), noAO: true, lay: LAY.GLOW, ao: this.rnd() }, fr = { c: o.fc || lin('#5a4a3a'), lay: LAY.TIMBER }, e = 0.02;
    this.quad(V(x - w / 2, y, z + 0.008), V(x + w / 2, y, z + 0.008), V(x + w / 2, y + h, z + 0.008), V(x - w / 2, y + h, z + 0.008), o.glow ? { ...dark, c: lin('#3a2a18'), ao: 0 } : dark);
    this.beam(x - w / 2 - 0.03, y, z + e, x + w / 2 + 0.03, y, z + e, 0.055, fr); this.beam(x - w / 2 - 0.03, y + h, z + e, x + w / 2 + 0.03, y + h, z + e, 0.055, fr);
    this.beam(x - w / 2, y, z + e, x - w / 2, y + h, z + e, 0.045, fr); this.beam(x + w / 2, y, z + e, x + w / 2, y + h, z + e, 0.045, fr);
    if (o.cross !== false) { this.beam(x, y, z + 0.012, x, y + h, z + 0.012, 0.025, fr); this.beam(x - w / 2, y + h * 0.55, z + 0.012, x + w / 2, y + h * 0.55, z + 0.012, 0.025, fr); }
    if (o.shut) { const sc = { c: o.sc || lin('#74695a'), lay: LAY.PLANKS, team: o.team || 0 }; for (const s of [-1, 1]) this.box(x + s * (w / 2 + w * 0.27), y, z + 0.03, w * 0.48, h, 0.03, { ...sc, skip: 'n' }); }
    if (o.sill) this.box(x, y - 0.07, z + 0.06, w + 0.12, 0.06, 0.12, { c: lin('#7b6044'), lay: LAY.PLANKS });
    return this;
  }
  // romanisches Rundbogenfenster / Schiessscharte
  archWindow(x, y, z, w = 0.2, h = 0.5, o = {}) {
    const n = 6, r = w / 2, dark = { c: lin('#17171c'), noAO: true, lay: LAY.GLOW, ao: this.rnd() }, st = { c: o.fc || lin('#8f8777'), lay: LAY.PLAIN }, zz = z + 0.006;
    this.quad(V(x - r, y, zz), V(x + r, y, zz), V(x + r, y + h - r, zz), V(x - r, y + h - r, zz), dark);
    for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n; this.tri3(V(x, y + h - r, zz), V(x + Math.cos(a) * r, y + h - r + Math.sin(a) * r, zz), V(x + Math.cos(b) * r, y + h - r + Math.sin(b) * r, zz), dark); if (o.frame !== false) this.beam(x + Math.cos(a) * (r + 0.03), y + h - r + Math.sin(a) * (r + 0.03), z + 0.02, x + Math.cos(b) * (r + 0.03), y + h - r + Math.sin(b) * (r + 0.03), z + 0.02, 0.06, st); }
    if (o.frame !== false) { this.beam(x - r - 0.03, y, z + 0.02, x - r - 0.03, y + h - r, z + 0.02, 0.06, st); this.beam(x + r + 0.03, y, z + 0.02, x + r + 0.03, y + h - r, z + 0.02, 0.06, st); this.box(x, y - 0.06, z + 0.03, w + 0.16, 0.06, 0.1, st); }
    return this;
  }
  slit(x, y, z, h = 0.42) { this.quad(V(x - 0.035, y, z + 0.006), V(x + 0.035, y, z + 0.006), V(x + 0.035, y + h, z + 0.006), V(x - 0.035, y + h, z + 0.006), { c: lin('#121216'), noAO: true }); return this; }
  // Tueren merken: beiwerk.js haelt davor frei
  tuerort(x, y, z, w) { const p = V(x, y, z).applyMatrix4(this.m); (this.tueren ||= []).push({ x: p.x, y: p.y, z: p.z, w }); }
  door(x, y, z, w = 0.5, h = 1.0, o = {}) {
    this.tuerort(x, y, z, w);
    const p = this.tueren.at(-1), hd = this.anchors.houseDoor?.[0];
    const schwing = hd && Math.hypot(p.x - hd.x, p.z - hd.z) < 0.08;
    const wood = schwing ? { c: lin('#16120f'), noAO: true, lay: LAY.PLAIN } : { c: o.c || lin('#6a5640'), lay: LAY.PLANKS }, fr = { c: o.fc || lin('#51402f'), lay: LAY.TIMBER };
    if (o.arch) {
      const r = w / 2, n = 7, zz = z + 0.012; this.quad(V(x - r, y, zz), V(x + r, y, zz), V(x + r, y + h - r, zz), V(x - r, y + h - r, zz), wood);
      for (let i = 0; i < n; i++) { const a = Math.PI * i / n, b = Math.PI * (i + 1) / n, p = V(x, y + h - r, zz); this.tri3(p, V(x + Math.cos(a) * r, p.y + Math.sin(a) * r, zz), V(x + Math.cos(b) * r, p.y + Math.sin(b) * r, zz), wood); this.beam(x + Math.cos(a) * (r + 0.05), p.y + Math.sin(a) * (r + 0.05), z + 0.03, x + Math.cos(b) * (r + 0.05), p.y + Math.sin(b) * (r + 0.05), z + 0.03, 0.11, { c: o.sc || lin('#8f8777'), lay: LAY.PLAIN }); }
      for (const s of [-1, 1]) this.beam(x + s * (r + 0.05), y, z + 0.03, x + s * (r + 0.05), y + h - r, z + 0.03, 0.11, { c: o.sc || lin('#8f8777'), lay: LAY.PLAIN });
    } else {
      this.quad(V(x - w / 2, y, z + 0.012), V(x + w / 2, y, z + 0.012), V(x + w / 2, y + h, z + 0.012), V(x - w / 2, y + h, z + 0.012), wood);
      this.beam(x - w / 2, y, z + 0.03, x - w / 2, y + h, z + 0.03, 0.08, fr); this.beam(x + w / 2, y, z + 0.03, x + w / 2, y + h, z + 0.03, 0.08, fr); this.beam(x - w / 2 - 0.04, y + h, z + 0.03, x + w / 2 + 0.04, y + h, z + 0.03, 0.09, fr);
    }
    if (!schwing) for (const k of [0.25, 0.7]) this.beam(x - w / 2 + 0.04, y + h * k, z + 0.022, x + w * 0.3, y + h * k, z + 0.022, 0.035, { c: lin('#2b2b30'), lay: LAY.METAL });
    return this;
  }
  chimney(x, y, z, h = 0.9, o = {}) { const t = o.t || 0.3; this.box(x, y, z, t, h, t, { c: o.c || lin('#9a917f'), lay: o.lay ?? LAY.RUBBLE }); this.box(x, y + h, z, t + 0.08, 0.08, t + 0.08, { c: lin('#7f786a'), skip: '' }); this.box(x, y + h + 0.08, z, t * 0.6, 0.05, t * 0.6, { c: lin('#222025') }); this.anchor('smoke', x, y + h + 0.2, z, o.smoke || {}); return this; }
  // Zinnenkranz entlang einer Strecke, aussen = links von a->b (nach +normal)
  crenels(ax, az, bx, bz, y, o = {}) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / (o.step || 0.62))), dx = (bx - ax) / len, dz = (bz - az) / len, h = o.h || 0.42, w = len / n, st = { c: o.c || lin('#a89f8c'), lay: o.lay ?? LAY.ASHLAR }, t = o.t || 0.2;
    this.at((ax + bx) / 2, y, (az + bz) / 2, Math.atan2(-dz, dx), m => {
      m.box(0, 0, 0, len, o.base ?? 0.22, t, st);
      for (let i = 0; i < n; i++) { const cx = -len / 2 + w * (i + 0.5); m.box(cx, o.base ?? 0.22, 0, w * 0.58, h, t, st); m.box(cx, (o.base ?? 0.22) + h, 0, w * 0.58 + 0.05, 0.05, t + 0.05, { c: (o.cap || lin('#8f8777')), lay: LAY.PLAIN }); }
    });
    return this;
  }
  crenelRing(x, z, w, d, y, o = {}) { const hw = w / 2, hd = d / 2, i = (o.t || 0.2) / 2; this.crenels(x - hw, z + hd - i, x + hw, z + hd - i, y, o); this.crenels(x + hw, z - hd + i, x - hw, z - hd + i, y, o); this.crenels(x + hw - i, z + hd, x + hw - i, z - hd, y, o); this.crenels(x - hw + i, z - hd, x - hw + i, z + hd, y, o); return this; }
  crenelCircle(x, z, r, y, o = {}) {
    const n = o.n || Math.round(r * 2 * Math.PI / 0.62), st = { c: o.c || lin('#a89f8c'), lay: o.lay ?? LAY.ASHLAR }, t = o.t || 0.2, h = o.h || 0.42;
    this.cyl(x, y, z, r, r, o.base ?? 0.22, Math.max(12, n), { ...st, skip: 't' });
    for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; this.at(x + Math.cos(a) * (r - t / 2), y, z + Math.sin(a) * (r - t / 2), -a + Math.PI / 2, m => { const w = 2 * Math.PI * r / n; m.box(0, 0, 0, w * 1.04, o.base ?? 0.22, t, st); m.box(0, o.base ?? 0.22, 0, w * 0.58, h, t, st); m.box(0, (o.base ?? 0.22) + h, 0, w * 0.58 + 0.05, 0.05, t + 0.05, { c: o.cap || lin('#8f8777') }); }); }
    return this;
  }
  // Konsolenfries unter auskragender Wehrplatte
  corbels(x, z, w, d, y, o = {}) { const st = { c: o.c || lin('#8f8777'), lay: LAY.PLAIN }, s = o.step || 0.42, k = o.k || 0.16; for (const [cx, cz, len, ry] of [[x, z + d / 2, w, 0], [x, z - d / 2, w, Math.PI], [x + w / 2, z, d, Math.PI / 2], [x - w / 2, z, d, -Math.PI / 2]]) this.at(cx, y, cz, ry, m => { const n = Math.max(2, Math.round(len / s)); for (let i = 0; i <= n; i++) m.box(-len / 2 + len * i / n, 0, k / 2, 0.12, 0.2, k, { ...st, skip: '' }); }); return this; }
  stairs(x, y, z, w, h, d, n = 6, o = {}) { for (let i = 0; i < n; i++) { const hh = h * (i + 1) / n; this.box(x, y, z + d / 2 - d * (i + 0.5) / n, w, hh, d / n, { c: o.c || lin('#8f8777'), lay: o.lay ?? LAY.ASHLAR }); } return this; }
  fence(ax, az, bx, bz, o = {}) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 0.55)), h = o.h || 0.5, c = { c: o.c || lin('#75664f'), lay: LAY.TIMBER }, y = o.y || 0;
    for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; this.beam(x, y, z, x + (this.rnd() - 0.5) * 0.04, y + h * (0.92 + 0.16 * this.rnd()), z, 0.07, c); }
    if (o.wicker) { const q = { c: o.wc || lin('#857052'), lay: LAY.WICKER }; this.quad(V(ax, y, az), V(bx, y, bz), V(bx, y + h * 0.85, bz), V(ax, y + h * 0.85, az), q); this.quad(V(bx, y, bz), V(ax, y, az), V(ax, y + h * 0.85, az), V(bx, y + h * 0.85, bz), q); } else for (const k of o.rails || [0.4, 0.8]) this.beam(ax, y + h * k, az, bx, y + h * k, bz, 0.05, c);
    return this;
  }
  barrel(x, y, z, r = 0.15, h = 0.36, o = {}) { const c = { c: o.c || lin('#7a6044'), lay: LAY.PLANKS }, i = { c: lin('#3a3a40'), lay: LAY.METAL }; this.cyl(x, y, z, r * 0.84, r, h / 2, 9, { ...c, skip: 't', bottom: true }); this.cyl(x, y + h / 2, z, r, r * 0.84, h / 2, 9, c); for (const k of [0.2, 0.75]) this.cyl(x, y + h * k, z, r * 0.99, r * 0.99, 0.03, 9, { ...i, skip: 't' }); return this; }
  crate(x, y, z, s = 0.32, o = {}) { const c = { c: o.c || lin('#8a7558'), lay: LAY.PLANKS }; this.box(x, y, z, s, s * 0.8, s, c); const t = s * 0.1; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.beam(x + a * s / 2, y, z + b * s / 2, x + a * s / 2, y + s * 0.8, z + b * s / 2, t, { c: lin('#74614c') }); return this; }
  sack(x, y, z, s = 0.17, o = {}) { this.blob(x, y + s * 0.8, z, s, { c: o.c || lin('#b3a685'), lay: LAY.CLOTH, sq: 1.05, nu: 7, nv: 5, noise: 0.1 }); this.cyl(x, y + s * 1.6, z, s * 0.25, s * 0.42, s * 0.35, 6, { c: o.c || lin('#b3a685'), lay: LAY.CLOTH }); return this; }
  logs(x, y, z, len, n = 3, o = {}) { const r = o.r || 0.11, c = { c: o.c || lin('#6d5c48'), lay: LAY.BARK }; for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) this.log(x, y + r + row * r * 1.72, z + (i - (n - row - 1) / 2) * r * 2.02, len * (0.94 + 0.1 * this.rnd()), r, c); return this; }
  log(x, y, z, len, r, o = {}) { this.push(); this.move(x - len / 2, y, z); this.rotZ(-Math.PI / 2); this.cyl(0, 0, 0, r, r * 0.95, len, 7, { c: lin('#6d5c48'), lay: LAY.BARK, ...o, topO: { c: lin('#a99772'), lay: LAY.TIMBER } }); this.push(); this.rotX(Math.PI); this.cyl(0, 0, 0, r, r, 0.001, 7, { c: lin('#a99772'), lay: LAY.TIMBER }); this.pop(); this.pop(); return this; }
  wheel(x, y, z, r = 0.3, o = {}) { const n = 10, c = { c: o.c || lin('#6a5844'), lay: LAY.TIMBER }, t = o.t || 0.07; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, b = 2 * Math.PI * (i + 1) / n; this.beam(x + Math.cos(a) * r, y + Math.sin(a) * r, z, x + Math.cos(b) * r, y + Math.sin(b) * r, z, t, c); if (i % 2 === 0) this.beam(x, y, z, x + Math.cos(a) * r, y + Math.sin(a) * r, z, t * 0.6, c); } this.push(); this.move(x, y, z - t); this.rotX(Math.PI / 2); this.cyl(0, 0, 0, r * 0.2, r * 0.2, t * 2, 7, { c: lin('#4c3f31'), bottom: true }); this.pop(); return this; }
  // Fahne: weht im Vertex-Shader (sway), Herrschaftsfarbe ueber team = 1
  flag(x, y, z, len = 0.9, h = 0.5, o = {}) {
    if (this.bau && !o.herr) return this; // an Bauten nur, wo die Herrschaft wirklich Flagge zeigt
    const ph = o.pole ?? 1.2; if (ph) { this.cyl(x, y, z, 0.03, 0.022, ph, 6, { c: lin('#5a4a3a'), lay: LAY.TIMBER }); this.blob(x, y + ph + 0.03, z, 0.05, { c: lin('#8a7444'), lay: LAY.METAL, nu: 6, nv: 4, noise: 0 }); }
    const top = y + (ph || 0) - 0.04, n = 6, cut = Math.min(1, o.cut ?? 0.3), w = { c: [1, 1, 1], lay: LAY.CLOTH, team: o.team ?? 1, herr: o.herr, noAO: true };
    for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, ta = h * cut * a * 0.5, tb = h * cut * b * 0.5; const oo = { ...w, sway: p => Math.min(1, Math.hypot(p.x - this._fx, p.z - this._fz) / len) }; const o0 = V(x, 0, z).applyMatrix4(this.m); this._fx = o0.x; this._fz = o0.z;
      const sw = { ...oo, c: lin('#1d1916'), team: 0 }, Q = !o.kreuz ? [[0, 1, oo]] : i === 2 ? [[0, 1, sw]] : [[0, 0.4, oo], [0.4, 0.6, sw], [0.6, 1, oo]]; // kreuz: schwarzes Kreuz des Ordens
      for (const [u, v, q] of Q) { const Y = (t, k) => top - h + t + (h - 2 * t) * k, p0 = V(x + a * len, Y(ta, u), z), p1 = V(x + b * len, Y(tb, u), z), p2 = V(x + b * len, Y(tb, v), z), p3 = V(x + a * len, Y(ta, v), z); this.quad(p0, p1, p2, p3, q); this.quad(p1, p0, p3, p2, q); } }
    return this;
  }
  // haengendes Banner an der Wand (+z aussen)
  banner(x, y, z, w = 0.4, h = 1, o = {}) { if (this.bau && !o.herr) return this; const n = 4, c = { c: [1, 1, 1], lay: LAY.CLOTH, team: 1, herr: o.herr, noAO: true }; this.beam(x - w / 2 - 0.05, y, z + 0.05, x + w / 2 + 0.05, y, z + 0.05, 0.04, { c: lin('#5a4a3a') }); for (let i = 0; i < n; i++) { const a = y - h * i / n, b = y - h * (i + 1) / n; this.quad(V(x - w / 2, b, z + 0.05), V(x + w / 2, b, z + 0.05), V(x + w / 2, a, z + 0.05), V(x - w / 2, a, z + 0.05), { ...c, sway: p => 0.12 * Math.max(0, (y - 0) - p.y) / h * 0.5 }); } this.tri3(V(x - w / 2, y - h, z + 0.05), V(x, y - h - w * 0.45, z + 0.05), V(x + w / 2, y - h, z + 0.05), c); return this; }

  toGeometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(this.aux, 4));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  get triCount() { return this.pos.length / 9; }
}
// Kennzeichen in aux.z fuer Teile, die nicht auf dem Boden stehen (das Material laesst dort Schlammfuss, Moos und Wehen weg).
Mesher.prototype.bodenlos = -1;
export { LAY };
