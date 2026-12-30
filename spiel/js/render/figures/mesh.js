// Figuren-Mesher: erweitert den Baukasten um Knochen, weiche Rohrformen (loft) und dicht gepackte, indizierte Geometrie.
// Modelliert wird in Ruhehaltung im Modellraum. m.on(Knochen, fn) verschiebt den Ursprung in das jeweilige Gelenk.
import * as THREE from '../../../lib/three.webgpu.js';
import { Mesher, lin } from '../kit.js';
import { LAY, LAY_SCALE } from '../textures.js';
import { ecke, J_ALT, J_NEU } from './umrechnen.js';

export { lin, LAY };
export const TAU = Math.PI * 2;
// Farbklassen: werden je Instanz ueber den Zufallswert eingefaerbt (Paletten in skin.js)
export const CLS = { NONE: 0, SKIN: 1, HAIR: 2, CLOTH: 3, CLOTH2: 4, COW: 5, COWP: 6, HORSE: 7, HORSEP: 8, DOG: 9, DOGP: 10, CAT: 11, CATP: 12, HEN: 13, PIG: 14, PIGP: 15 };
// Muster im Fell: Flecken, Tigerstreifen, Sattelzeichnung (dunkler Ruecken), Sattelschwein (dunkles Band, nur jedes zweite Tier)
export const PAT = { NONE: 0, PATCH: 1, STRIPE: 2, SADDLE: 3, BAND: 4 };
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const STEP = LAY_SCALE.map(s => 1 / s);
const _p = V(), _n = V(), _e1 = V(), _e2 = V();

export class FigMesher extends Mesher {
  // joints: Ruhelage der Gelenke [[x,y,z],…], vr: Nummer der Trachtvariante
  constructor(joints, vr = 0) {
    super(); this.groundAO = false; this.alt = joints === J_NEU; this.J = this.alt ? J_ALT : joints; this.bone = 0; this.vr = vr; // alt: Menschen sind in der alten Ruhelage modelliert, put() rechnet um (umrechnen.js)
    this.v = []; this.idx = []; this.map = new Map(); this.nm = new THREE.Matrix3(); this.nmOf = null;
  }
  // Bauteil an Knochen b. Mit abs = true bleiben die Koordinaten im Modellraum.
  on(b, fn, abs) {
    const old = this.bone, st = this.stack; this.bone = b; const j = this.J[b] || [0, 0, 0];
    this.stack = [new THREE.Matrix4()]; const k = this.boneScale && this.boneScale[b]; if (k) this.move(j[0], j[1], j[2]).scale(k).move(-j[0], -j[1], -j[2]); if (!abs) this.move(j[0], j[1], j[2]);
    fn(this); this.stack = st; this.bone = old; return this;
  }
  // Teil, das schon im neuen Koerpermass gebaut ist (gelenke.js): Ursprung in den neuen Gelenken, keine Umrechnung
  neu(fn) { const a = this.alt, j = this.J; if (a) { this.alt = false; this.J = J_NEU; } fn(this); this.alt = a; this.J = j; return this; }
  // Teil am Knochen b, das so umgerechnet wird, als haenge es an wie: Lasten auf Schulter und Ruecken (props.js)
  als(wie, b, fn) { this.wie = wie; this.on(b, fn, true); this.wie = undefined; return this; }
  // Trachtvariante: fn baut nur, wenn diese Variante gerade gemeint ist (this.vr, 0-basiert)
  only(i, fn) { if (i === this.vr) fn(this); return this; }

  // eine Ecke ablegen (bereits transformiert), gleiche Ecken werden geteilt
  put(p, n, u, v, o, ao, b1, b2, w) {
    if (this.alt) ecke(this.wie ?? b1, p = p.clone(), n = n.clone());
    const c = o.c || [1, 1, 1], q = this.v, k = `${Math.round(p.x * 5e3)},${Math.round(p.y * 5e3)},${Math.round(p.z * 5e3)},${Math.round(n.x * 40)},${Math.round(n.y * 40)},${Math.round(n.z * 40)},${Math.round(u * 200)},${Math.round(v * 200)},${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${Math.round(ao * 60)},${b1},${b2},${Math.round(w * 60)},${o.cls || 0},${o.lay || 0},${o.team || 0},${Math.round((o.swayV ?? o.sway ?? 0) * 60)},${o.pat || 0}`;
    let i = this.map.get(k);
    if (i === undefined) { i = q.length; this.map.set(k, i); q.push({ x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, u, v, r: c[0], g: c[1], b: c[2], ao, b1, b2, w, cls: o.cls || 0, lay: o.lay || 0, team: o.team || 0, sway: o.swayV ?? o.sway ?? 0, pat: o.pat || 0 }); }
    return i;
  }
  normalMatrix() { const m = this.m, e = m.elements; const key = e.join(); if (key !== this.nmOf) { this.nm.getNormalMatrix(m); this.nmOf = key; this.flip = m.determinant() < 0; } return this.nm; }

  // Senke fuer alle Grundformen des Baukastens (box, beam, cyl, blob, barrel …)
  tri(a, b, c, ua, ub, uc, o, na, nb, nc) {
    o = { ...o }; const nm = this.normalMatrix(), pts = [a, b, c], uvs = [ua, ub, uc], ns = [na, nb, nc], b1 = o.b ?? this.bone, b2 = o.b2 ?? b1, id = [];
    if (!na) { _e1.subVectors(b, a); _e2.subVectors(c, a); _n.crossVectors(_e1, _e2).normalize(); }
    const k = 1 / (o.us || 1);
    for (let i = 0; i < 3; i++) {
      const n = (na ? ns[i].clone() : _n.clone()).applyMatrix3(nm).normalize(), lp = pts[i]; _p.copy(lp).applyMatrix4(this.m);
      const ao = typeof o.ao === 'function' ? o.ao(_p) : (o.ao ?? 1), w = typeof o.w === 'function' ? o.w(_p, lp) : (o.w || 0); if (typeof o.sway === 'function') o.swayV = o.sway(_p, lp);
      id.push(this.put(_p, n, uvs[i][0] * k, uvs[i][1] * k, o, ao, b1, b2, w));
    }
    if (id[0] === id[1] || id[1] === id[2] || id[0] === id[2]) return;
    if (this.flip) this.idx.push(id[0], id[2], id[1]); else this.idx.push(id[0], id[1], id[2]);
  }

  // Koerper aus Ringen entlang +y. Ring = [y, rx, rz = rx, x = 0, z = 0, w = 0 (Gewicht fuer Knochen o.b2), ao = 1]
  // o: n Segmente, a0/a1 Winkelbereich (90 Grad = vorn), e Eckigkeit (<1 kantiger), cap 't'|'b'|'tb', crease Kantenwinkel,
  //    root Knochen, an dem der erste Ring haengt (der zweite laeuft halb mit: geschlossener Ansatz fuer Haelse),
  //    paint(i, j, winkel, y) → Material-Ueberschreibung | false (Loch), skin(i, winkel, p) → [b1, b2, w], inner Rueckseite mitbauen (true oder i → bool), wave(winkel, i) → Radiusfaktor
  loft(rings, o = {}) {
    const n = o.n || 8, a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU, full = Math.abs(a1 - a0) > TAU - 1e-6, R = rings.length, e = o.e || 1, us = STEP[o.lay || 0] / (o.us || 1);
    const ca = [], sa = [], an = []; for (let j = 0; j <= n; j++) { const a = a0 + (a1 - a0) * j / n; let c = Math.cos(a), s = Math.sin(a); if (e !== 1) { c = Math.sign(c) * Math.abs(c) ** e; s = Math.sign(s) * Math.abs(s) ** e; } ca.push(c); sa.push(s); an.push(a); }
    const P = rings.map(([y, rx, rz = rx, x = 0, z = 0], i) => ca.map((c, j) => { const k = o.wave ? o.wave(an[j], i) : 1; return V(x + rx * c * k, y, z + rz * sa[j] * k); }));
    const at = (i, j) => P[i][full ? (j + n) % n : Math.min(n, Math.max(0, j))];
    // Normalen je Ringabschnitt, an flachen Uebergaengen gemittelt
    const seg = []; for (let i = 0; i < R - 1; i++) { seg.push([]); for (let j = 0; j <= n; j++) { const t = V().subVectors(P[i + 1][j], P[i][j]), big = rings[i + 1][1] + (rings[i + 1][2] ?? rings[i + 1][1]) > rings[i][1] + (rings[i][2] ?? rings[i][1]) ? i + 1 : i, q = V().subVectors(at(big, j + 1), at(big, j - 1)); seg[i].push(V().crossVectors(t, q).normalize()); } }
    const cr = Math.cos(o.crease ?? 0.95), nrm = (s, i, j) => { const a = seg[s][j], other = i === s ? s - 1 : s + 1; if (other < 0 || other >= R - 1) return a; const b = seg[other][j]; return a.dot(b) > cr ? V().addVectors(a, b).normalize() : a; };
    let len = 0; const vv = rings.map((r, i) => { if (i) len += P[i][0].distanceTo(P[i - 1][0]) + Math.abs(P[i][n >> 1].distanceTo(P[i - 1][n >> 1]) - P[i][0].distanceTo(P[i - 1][0])) * 0.5; return len; }), rad = Math.max(...rings.map(r => Math.max(r[1], r[2] ?? r[1])));
    const nm = this.normalMatrix(), flip = this.flip, b0 = o.b ?? this.bone;
    const corner = (s, i, j, oo, inv) => {
      const p = P[i][j].clone(), g = nrm(s, i, j).clone(); if (inv) { p.addScaledVector(g, -(o.thick ?? 0.006)); g.negate(); }
      let b1 = b0, b2 = o.b2 ?? b0, w = rings[i][5] || 0; if (o.root !== undefined && i < 2) { b1 = o.root; b2 = b0; w = i * 0.5; } if (o.skin) { const k = o.skin(i, an[j], p); b1 = k[0]; b2 = k[1]; w = k[2]; }
      let ao = rings[i][6] ?? 1; if (o.ao !== undefined) ao *= typeof o.ao === 'function' ? o.ao(p, an[j], i) : o.ao; if (inv) ao *= 0.6;
      if (typeof o.sway === 'function') oo.swayV = o.sway(p, i, j);
      return this.put(p.applyMatrix4(this.m), g.applyMatrix3(nm).normalize(), an[j] * rad * us, vv[i] * us, oo, ao, b1, b2, w);
    };
    const face = (a, b, c, inv) => { if (a === b || b === c || a === c) return; if (flip !== !!inv) this.idx.push(a, c, b); else this.idx.push(a, b, c); };
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < n; j++) {
      let oo = o; if (o.paint) { const r = o.paint(i, j, (an[j] + an[j + 1]) / 2, (rings[i][0] + rings[i + 1][0]) / 2); if (r === false) continue; if (r) oo = { ...o, team: 0, cls: 0, pat: 0, ...r }; }
      for (const inv of (typeof o.inner === 'function' ? o.inner(i) : o.inner) ? [false, true] : [false]) {
        const a = corner(i, i, j, oo, inv), b = corner(i, i, j + 1, oo, inv), c = corner(i, i + 1, j + 1, oo, inv), d = corner(i, i + 1, j, oo, inv), low = rings[i][1] < 1e-4 && (rings[i][2] ?? 0) < 1e-4, top = rings[i + 1][1] < 1e-4 && (rings[i + 1][2] ?? 0) < 1e-4;
        if (!low) face(b, a, d, inv); if (!top) face(b, d, c, inv);
      }
    }
    for (const [f, i, s] of [['b', 0, -1], ['t', R - 1, 1]]) if ((o.cap || '').includes(f)) {
      const r = rings[i], c = V(r[3] || 0, r[0], r[4] || 0), g = V(0, s, 0), oo = { ...o, ...(o.capO || {}) }, u = STEP[oo.lay || 0] / (oo.us || 1), sk = o.skin ? o.skin(i, Math.PI / 2, c) : o.root !== undefined && i === 0 ? [o.root, b0, 0] : [b0, o.b2 ?? b0, r[5] || 0], ao = (r[6] ?? 1) * (typeof o.ao === 'number' ? o.ao : 1), N = g.clone().applyMatrix3(nm).normalize(), q = p => this.put(p.clone().applyMatrix4(this.m), N, p.x * u, p.z * u, oo, ao, sk[0], sk[1], sk[2]);
      const ci = q(c); for (let j = 0; j < n; j++) { const a = q(P[i][j]), b = q(P[i][j + 1]); if (s > 0) face(ci, b, a); else face(ci, a, b); }
    }
    return this;
  }
  // Rundstab zwischen zwei Punkten
  rod(ax, ay, az, bx, by, bz, r = 0.012, o = {}) {
    const a = V(ax, ay, az), d = V(bx, by, bz).sub(a), len = d.length(); if (len < 1e-5) return this;
    this.push(); this.m.multiply(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)));
    this.loft([[0, r], [len, o.r1 ?? r]], { n: 5, cap: 'tb', lay: LAY.TIMBER, us: 0.5, ...o }); this.pop(); return this;
  }
  // Ellipsoid mit weichen Normalen
  ball(x, y, z, rx, ry = rx, rz = rx, o = {}) {
    const nv = o.nv || 4, r = []; for (let i = 0; i <= nv; i++) { const t = -Math.PI / 2 + Math.PI * i / nv, c = i === 0 || i === nv ? 0 : Math.cos(t); r.push([y + Math.sin(t) * ry, rx * c, rz * c, x, z]); }
    return this.loft(r, { n: 6, crease: 2, ...o });
  }
  // Faden zwischen zwei Knochen: Ende a liegt im Raum von Knochen ba, Ende b in dem von bb (Sehne, Angelschnur). ax = Laufrichtung grob entlang x oder y
  thread(ba, a, bb, b, r = 0.003, o = {}, ax = 'y') {
    const c = [0, 1, 2].map(i => { const t = i / 3 * TAU, u = Math.cos(t), v = Math.sin(t); return ax === 'x' ? V(0, u, v) : V(u, 0, v); });
    const P = (q, k, bn) => this.put(V(q[0] + k.x * r, q[1] + k.y * r, q[2] + k.z * r), k, 0, 0, o, 1, bn, bn, 0);
    for (let i = 0; i < 3; i++) { const k = c[i], l = c[(i + 1) % 3], a0 = P(a, k, ba), a1 = P(a, l, ba), b0 = P(b, k, bb), b1 = P(b, l, bb); this.idx.push(a0, b0, b1, a0, b1, a1, a0, b1, b0, a0, a1, b1); }
    return this;
  }
  // flaches Vieleck (beidseitig), Punkte gegen den Uhrzeigersinn von vorn gesehen
  poly(pts, o = {}) { const q = pts.map(p => V(p[0], p[1], p[2])), g = o.noBack; for (let i = 1; i < q.length - 1; i++) { this.tri3(q[0], q[i], q[i + 1], o); if (!g) this.tri3(q[0], q[i + 1], q[i], o); } return this; }

  toGeometry() {
    const n = this.v.length, f = new Float32Array(n * 8), u = new Uint8Array(n * 12), B = x => Math.max(0, Math.min(255, Math.round(x)));
    this.v.forEach((q, i) => {
      f.set([q.x, q.y, q.z, q.nx, q.ny, q.nz, q.u, q.v], i * 8);
      // Farbe als Wurzel gespeichert: mehr Stufen im Dunkeln
      u.set([B(Math.sqrt(q.r) * 255), B(Math.sqrt(q.g) * 255), B(Math.sqrt(q.b) * 255), B(q.ao * 255), q.b1, q.b2, B(q.w * 255), q.cls, q.lay, B(q.team * 255), B(q.sway * 255), q.pat], i * 12);
    });
    const g = new THREE.InstancedBufferGeometry(), fb = new THREE.InterleavedBuffer(f, 8), ub = new THREE.InterleavedBuffer(u, 12), A = (b, s, o, nn) => new THREE.InterleavedBufferAttribute(b, s, o, nn);
    g.setAttribute('position', A(fb, 3, 0)); g.setAttribute('normal', A(fb, 3, 3)); g.setAttribute('uv', A(fb, 2, 6));
    g.setAttribute('fcol', A(ub, 4, 0, true)); g.setAttribute('fskin', A(ub, 4, 4, true)); g.setAttribute('faux', A(ub, 4, 8, true));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1));
    g.instanceCount = 0; return g;
  }
  get triCount() { return this.idx.length / 3; }
}
