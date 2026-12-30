// Stück für Stück bauen: Beim Zusammenbau eines Modells merkt sich der Baumesher jeden Aufruf des Baukastens (Kiste, Balken, Rohr, Dach, loses Vieleck) als eigenes Teil.
// ordne() gibt danach jedem Teil einen Rang zwischen 0 und 1, eine Bewegung und einen Fußpunkt. Der Shader (material.js, opts.rang) setzt die Teile nach dem Baustand, ohne dass das Netz neu entsteht.
// Reihenfolge: Erdreich, Fundament, je Geschoss Ständer und Wand, Sparren, Giebel, Deckung ab Traufe, was auf dem Dach sitzt, Fenster und Türen, Zaun und Hausrat, zuletzt die Glut.
// Reine Rechnung wie backen.js, läuft im Werker. Was nur im Rohbau zu sehen ist (Innenseiten, Sparren, Gerüst, Schnurgerüst), entsteht hier zusätzlich und steht nie im fertigen Netz.
import * as THREE from '../../lib/three.webgpu.js';
import { LAY, Mesher, lin } from './kit.js';
import { geruest, grube, schnurgeruest, werkliste } from './construction-geruest.js';
import { ENDE, VOR } from './construction-bild.js';

const { abs, min, max, hypot, floor, round, PI, cos, sin, sqrt } = Math, V = (x, y, z) => new THREE.Vector3(x, y, z), klemm = (v, a = 0, b = 1) => min(b, max(a, v));
export const RANG = 12;                      // Zahlen je Ecke: Rang, Dauer, Ende, Art | Fußpunkt, Oberkante | Bewegung (Fallweg x y z, w = wie viel davon ein Teil beim Weggehen wieder steigt)
export const SETZEN = 0, WACHSEN = 1, RICHTEN = 2;
const DECKUNG = new Set([LAY.TILE, LAY.SLATE, LAY.THATCH, LAY.SHINGLE]), STEIN = new Set([LAY.PLAIN, LAY.ASHLAR, LAY.RUBBLE, LAY.PLASTER, LAY.BRICK, LAY.ROCK, LAY.COBBLE]), HOLZ = new Set([LAY.TIMBER, LAY.BARK, LAY.PLANKS]);
const WAND = new Set([...STEIN, LAY.PLANKS, LAY.TIMBER, LAY.WICKER, LAY.SHINGLE]), ERDE = new Set([LAY.SOIL, LAY.COBBLE]), WUCHS = new Set([LAY.LEAF, LAY.STRAW, LAY.CLOTH]);
const SPARREN = { c: lin('#8a6742'), lay: LAY.TIMBER, gerade: 1, u0: 0.2 }, DIELE = { c: lin('#a5805a'), lay: LAY.PLANKS, u0: 0.1 };
const HOCH = 0.62;                           // ab dieser Höhe wächst eine Wand in Lagen, statt am Stück zu erscheinen
const lage = lay => ({ [LAY.BRICK]: 0.2, [LAY.PLASTER]: 0.3, [LAY.PLANKS]: 0.26, [LAY.TIMBER]: 0.2, [LAY.WICKER]: 0.3 }[lay] || 0.25);

export class Baumesher extends Mesher {
  constructor() { super(); this.teil = []; this.teile = []; this._in = -1; }
  _neu(art, o) { this.teile.push({ art, ...o }); return this.teile.length - 1; }
  // Ein Teil öffnen, solange fn malt. Innerhalb eines offenen Teils zählt nur das äußere
  _als(art, fn, o) { if (this._in >= 0) return fn(); this._in = this._neu(art, o); try { return fn(); } finally { this._in = -1; } }
  _extra(art, o, fn) { const alt = this._in; this._in = this._neu(art, o); try { fn(); } finally { this._in = alt; } }
  tri(...a) { const n = this.pos.length; super.tri(...a); if (this.pos.length === n) return; this.teil.push(this._in >= 0 ? this._in : this._neu('lose')); }
  _teile(t, k) { super._teile(t, k); this.teil.push(this.teil[t / 3]); return this; }

  tri3(a, b, c, o) {
    if (this._in >= 0 && this.teile[this._in].art === 'dach') { this._extra('giebel', { dachteil: this._in }, () => super.tri3(a, b, c, o)); return this; }
    return this._als('lose', () => super.tri3(a, b, c, o));
  }
  quad(a, b, c, d, o = {}) {
    if (this._in >= 0) return super.quad(a, b, c, d, o);
    this._als('lose', () => super.quad(a, b, c, d, o)); this._dicke(a, b, c, d, o, this.teile.length - 1); return this;
  }
  // Lose Wandfläche: im Rohbau hat sie eine Rückseite und eine Krone, sonst wäre die Mauer dünn wie Papier
  _dicke(a, b, c, d, o, wand) {
    if (!WAND.has(o.lay || 0) || o.team) return; const M = this.m, W = [a, b, c, d].map(p => p.clone().applyMatrix4(M)), i0 = [0, 1, 2, 3].find(i => abs(W[i].y - W[(i + 1) % 4].y) < 0.05 && W[i].y < W[(i + 2) % 4].y - 0.3); if (i0 === undefined) return; [a, b, c, d] = [0, 1, 2, 3].map(i => [a, b, c, d][(i0 + i) % 4]);
    const [A, B, C, D] = [0, 1, 2, 3].map(i => W[(i0 + i) % 4]), H = min(C.y, D.y) - max(A.y, B.y), l = B.clone().sub(A), L = hypot(l.x, l.z); if (H < HOCH || L < 0.22 || abs(A.y - B.y) > 0.05 || abs(C.y - D.y) > 0.05) return;
    const n = l.clone().cross(D.clone().sub(A)).normalize(); if (abs(n.y) > 0.4 || M.determinant() < 0) return; const t = H > 3 ? 0.26 : 0.15, q = b.clone().sub(a), k = L / q.length(), r = q.clone().normalize().multiplyScalar(min(t * 0.55, L * 0.16) / k), tief = q.clone().cross(d.clone().sub(a)).normalize().multiplyScalar(-t / k);
    const [e, f, g, h] = [a.clone().add(tief).add(r), b.clone().add(tief).sub(r), c.clone().add(tief).sub(r), d.clone().add(tief).add(r)], s = { ...o, c: o.c?.map(v => v * 0.85), ao: 0.8, u0: 0.3, rotUV: false };
    this._extra('innen', { wand }, () => { super.quad(f, e, h, g, s); super.quad(d, c, g, h, { ...s, ao: 1 }); });
  }
  box(x, y, z, w, h, d, o = {}) {
    if (this._in >= 0) return super.box(x, y, z, w, h, d, o); this._als('kiste', () => super.box(x, y, z, w, h, d, o));
    const E = this.m.elements, sy = E[5], sx = hypot(E[0], E[2]), sz = hypot(E[8], E[10]), wand = this.teile.length - 1; if (!WAND.has(o.lay || 0) || h * sy < HOCH || abs(E[4]) + abs(E[6]) > 0.02) return this; const W = w * sx, D = d * sz, sk = o.skip ?? 'b';
    const s = { ...o, c: (o.c || [1, 1, 1]).map(v => v * 0.85), ao: 0.8, u0: 0.3, rotUV: false, taper: 0 }, oben = y + h, tp = o.taper || 0;
    if (min(W, D) <= 0.8) { if (sk.includes('t')) this._extra('innen', { wand }, () => super.quad(V(x - w / 2 + tp, oben, z + d / 2 - tp), V(x + w / 2 - tp, oben, z + d / 2 - tp), V(x + w / 2 - tp, oben, z - d / 2 + tp), V(x - w / 2 + tp, oben, z - d / 2 + tp), s)); return this; }
    this.teile[wand].hohl = 1; const t = min(0.34, max(0.14, h * sy * 0.055)), hx = w / 2 - tp, hz = d / 2 - tp, ix = hx - t / sx, iz = hz - t / sz, P = [[-1, 1], [1, 1], [1, -1], [-1, -1]], namen = ['s', 'e', 'n', 'w'];
    this._extra('innen', { wand }, () => { for (let i = 0; i < 4; i++) { if (sk.includes(namen[i])) continue; const [a, b] = [P[i], P[(i + 1) % 4]], I = (p, yy) => V(x + p[0] * ix, yy, z + p[1] * iz), A = p => V(x + p[0] * hx, oben, z + p[1] * hz); super.quad(I(b, y), I(a, y), I(a, oben), I(b, oben), s); super.quad(A(a), A(b), I(b, oben), I(a, oben), { ...s, ao: 1 }); } });
    if (E[13] + y * sy > 0.7) this._extra('boden', { wand }, () => super.box(x, y - 0.01, z, 2 * ix, 0.05 / sy, 2 * iz, DIELE)); // Dielen eines Obergeschosses
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 10, o = {}) {
    if (this._in >= 0) return super.cyl(x, y, z, r0, r1, h, seg, o); const dach = DECKUNG.has(o.lay || 0) && r1 < r0 * 0.4 && r0 > 0.3; this._als(dach ? 'dach' : 'rohr', () => super.cyl(x, y, z, r0, r1, h, seg, o));
    const E = this.m.elements, sy = E[5], s = hypot(E[0], E[2]), wand = this.teile.length - 1; if (abs(E[4]) + abs(E[6]) > 0.02) return this; const a0 = o.a0 || 0, a1 = o.a1 ?? PI * 2, voll = a1 - a0 > 6;
    if (dach) { if (r0 * s > 0.6) for (let i = 0, n = voll ? 8 : 5; i < n + (voll ? 0 : 1); i++) { const a = a0 + (a1 - a0) * i / n; this._extra('sparren', { wand }, () => super.beam(x + cos(a) * r0 * 0.9, y + 0.02, z + sin(a) * r0 * 0.9, x + cos(a) * r1 * 0.9, y + h - 0.1, z + sin(a) * r1 * 0.9, 0.07, SPARREN)); } return this; }
    if (!WAND.has(o.lay || 0) || h * sy < HOCH || min(r0, r1) * s < 0.5) return this; this.teile[wand].hohl = 1; const t = min(0.34, max(0.14, h * sy * 0.055)) / s, st = { ...o, c: (o.c || [1, 1, 1]).map(v => v * 0.85), ao: 0.8, u0: 0.3 };
    this._extra('innen', { wand }, () => { for (let i = 0; i < seg; i++) { const p = a0 + (a1 - a0) * i / seg, q = a0 + (a1 - a0) * (i + 1) / seg, K = (a, r, yy) => V(x + cos(a) * r, yy, z + sin(a) * r); super.quad(K(p, r0 - t, y), K(q, r0 - t, y), K(q, r1 - t, y + h), K(p, r1 - t, y + h), st); super.quad(K(q, r1, y + h), K(p, r1, y + h), K(p, r1 - t, y + h), K(q, r1 - t, y + h), { ...st, ao: 1 }); } });
    return this;
  }
  beam(...a) { this._als('balken', () => super.beam(...a)); return this; }
  blob(...a) { this._als('klumpen', () => super.blob(...a)); return this; }

  // ---------- Dächer: Haut, dazu ein Sparrensatz, den nur der Rohbau zeigt ----------
  gable(x, y, z, w, d, h, o = {}) { if (this._in >= 0) return super.gable(x, y, z, w, d, h, o); this._als('dach', () => super.gable(x, y, z, w, d, h, o)); this._sparren(x, y, z, w, d, h, o); return this; }
  senke(x, y, z, w, d, h, o = {}) { const r = super.senke(x, y, z, w, d, h, o); if (this._in < 0 && o.axis !== 'z') this._sparren(x, y, z, w, d, h, { ...o, lose: 1 }); return r; }
  _sparren(x, y, z, w, d, h, o) {
    if (o.axis === 'z') { this.at(x, y, z, PI / 2, () => this._sparren(0, 0, 0, d, w, h, { ...o, axis: 'x' })); return; } if (w < 0.8 || d < 0.7 || this.bau > 1) return; const wand = this.teile.length - 1, n = max(2, round(w / 0.62)), hx = w / 2 - 0.06, hz = d / 2, tief = 0.075, B = (a, fn) => this._extra('sparren', { wand, lose: o.lose, ...a }, fn);
    for (let i = 0; i <= n; i++) { const a = x - hx + 2 * hx * i / n; B({ nr: i / n * 0.7 }, () => { for (const s of [-1, 1]) super.beam(a, y - tief + 0.03, z + s * (hz - 0.02), a, y + h - tief - 0.02, z, 0.07, SPARREN); if (i % 2 === 0 || n < 4) super.beam(a, y - 0.03, z - hz + 0.03, a, y - 0.03, z + hz - 0.03, 0.08, SPARREN); if (h > 0.9) super.beam(a, y + h * 0.52 - tief, z - hz * 0.48, a, y + h * 0.52 - tief, z + hz * 0.48, 0.055, SPARREN); }); }
    B({ nr: 0.8 }, () => super.beam(x - hx, y + h - tief - 0.05, z, x + hx, y + h - tief - 0.05, z, 0.08, SPARREN)); const L = max(1, round(hypot(h, hz) / 0.5) - 1); for (let j = 1; j <= L; j++) { const t = j / (L + 1); B({ nr: 0.82 + 0.18 * t }, () => { for (const s of [-1, 1]) super.beam(x - hx, y + h * t - tief + 0.05, z + s * hz * (1 - t), x + hx, y + h * t - tief + 0.05, z + s * hz * (1 - t), 0.04, SPARREN); }); }
  }
  hip(x, y, z, w, d, h, o = {}) {
    if (this._in >= 0) return super.hip(x, y, z, w, d, h, o); this._als('dach', () => super.hip(x, y, z, w, d, h, o)); if (min(w, d) < 0.8 || this.bau > 1) return this; const wand = this.teile.length - 1, quer = d > w, [a, b] = quer ? [d, w] : [w, d], rl = max(0, a / 2 - b / 2 * (o.steep || 1)), n = max(2, round(a / 0.7)), tief = 0.09;
    this.at(x, y, z, quer ? PI / 2 : 0, () => { const S = (nr, ax, az, bx) => this._extra('sparren', { wand, nr }, () => super.beam(ax, -tief + 0.02, az, bx, h - tief - 0.05, 0, 0.07, SPARREN)); for (let i = 0; i <= n; i++) { const u = -a / 2 + a * i / n; for (const s of [-1, 1]) S(i / n * 0.7, u * 0.97, s * b * 0.48, klemm(u, -rl, rl)); } for (const s of [-1, 1]) for (let j = 1; j < max(2, round(b / 0.7)); j++) S(0.8, s * a * 0.485, -b / 2 + b * j / max(2, round(b / 0.7)), s * rl); if (rl > 0.1) this._extra('sparren', { wand, nr: 0.9 }, () => super.beam(-rl, h - tief - 0.07, 0, rl, h - tief - 0.07, 0, 0.08, SPARREN)); });
    return this;
  }
  lean(x, y, z, w, d, h, o = {}) {
    if (this._in >= 0) return super.lean(x, y, z, w, d, h, o); this._als('dach', () => super.lean(x, y, z, w, d, h, o)); if (w < 0.7 || d < 0.4 || this.bau > 1) return this; const wand = this.teile.length - 1, n = max(1, round(w / 0.6));
    for (let i = 0; i <= n; i++) { const a = x - w / 2 + 0.05 + (w - 0.1) * i / n; this._extra('sparren', { wand, nr: i / n }, () => super.beam(a, y + h - 0.05, z - d / 2, a, y - 0.03, z + d / 2, 0.06, SPARREN)); } return this;
  }

  // Bewegliche Teile (Tür, Rad, Flügel, Dachseiten eines Turms) gehören im Rohbau zum selben Netz
  anfuegen(k, a, art = {}) {
    if (art.anbau) art = { anbau: this._anbau = (this._anbau || 0) + 1 };
    const n = this.teile.length, P = k.pos, N = k.nor, D = a.dreh || [0, a.ry || 0, 0], M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...D, 'YXZ')), v = V(0, 0, 0), sy = a.sy ?? 1; for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1] * sy, P[i + 2]).applyMatrix4(M); this.pos.push(a.x + v.x, a.y + v.y, a.z + v.z); v.set(N[i], N[i + 1], N[i + 2]).applyMatrix4(M); this.nor.push(v.x, v.y, v.z); }
    for (const q of ['uv', 'col', 'aux']) for (const v of k[q]) this[q].push(v); for (const t of k.teil) this.teil.push(t + n); for (const e of k.teile) this.teile.push({ ...e, ...art, wand: e.wand === undefined ? undefined : e.wand + n });
  }
}

// ---------- Teile ausmessen ----------
function messen(m) {
  const P = m.pos, X = m.aux, T = m.teil, L = m.teile; for (const e of L) Object.assign(e, { x0: 9e9, y0: 9e9, z0: 9e9, x1: -9e9, y1: -9e9, z1: -9e9, fl: 0, auf: 0, ab: 0, nx: 0, nz: 0, stoff: null, tri: [] });
  for (let t = 0; t < T.length; t++) {
    const e = L[T[t]], o = t * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, A = hypot(nx, ny, nz) / 2;
    e.tri.push(t); e.fl += A; e.nx += nx / 2; e.nz += nz / 2; if (ny > 0) e.auf += ny / 2; else e.ab -= ny / 2; const lay = X[t * 12]; (e.stoff ||= new Map()).set(lay, (e.stoff.get(lay) || 0) + A);
    for (let k = 0; k < 9; k += 3) { const x = P[o + k], y = P[o + k + 1], z = P[o + k + 2]; if (x < e.x0) e.x0 = x; if (x > e.x1) e.x1 = x; if (y < e.y0) e.y0 = y; if (y > e.y1) e.y1 = y; if (z < e.z0) e.z0 = z; if (z > e.z1) e.z1 = z; }
  }
  for (const e of L) if (e.stoff) { let b = -1; for (const [k, v] of e.stoff) if (v > b) { b = v; e.lay = k; } e.dx = e.x1 - e.x0; e.dy = e.y1 - e.y0; e.dz = e.z1 - e.z0; e.cx = (e.x0 + e.x1) / 2; e.cz = (e.z0 + e.z1) / 2; e.cy = (e.y0 + e.y1) / 2; }
}
// Lose Dreiecke desselben Stoffs, die sich eine Ecke teilen, sind ein Teil
function verbinden(m) {
  const L = m.teile, W = L.map((_, i) => i), wurzel = i => { while (W[i] !== i) i = W[i] = W[W[i]]; return i; }, ecke = new Map(), P = m.pos, T = m.teil;
  for (let t = 0; t < T.length; t++) { if (L[T[t]].art !== 'lose') continue; const lay = m.aux[t * 12]; for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3, s = lay + ',' + round(P[o] * 500) + ',' + round(P[o + 1] * 500) + ',' + round(P[o + 2] * 500), j = ecke.get(s); if (j === undefined) ecke.set(s, T[t]); else { const a = wurzel(j), b = wurzel(T[t]); if (a !== b) { if (a < b) W[b] = a; else W[a] = b; } } } }
  for (let t = 0; t < T.length; t++) T[t] = wurzel(T[t]); for (const e of L) if (e.wand !== undefined) e.wand = wurzel(e.wand);
}
// Rundtürme und andere Mauern aus einzelnen Dreiecken: Innenseite und Krone nachreichen, sonst stehen sie im Rohbau dünn wie Papier
function verdicken(m) {
  const P = m.pos, N = m.nor, U = m.uv, C = m.col, L = m.teile, dick = new Set(L.filter(e => e.art === 'innen').map(e => L[e.wand]));
  for (let i = 0, n = L.length; i < n; i++) {
    const e = L[i]; if (e.art !== 'lose' || !e.tri.length || dick.has(e) || !WAND.has(e.lay) || e.dy < HOCH || min(e.dx, e.dz) < 0.7 || e.auf > 0.3 * e.fl) continue; const t0 = e.dy > 3 ? 0.26 : 0.15;
    m._extra('innen', { wand: i }, () => { for (const t of e.tri) {
      if (abs(N[t * 9 + 1]) > 0.4) continue; const E = [0, 1, 2].map(k => { const o = t * 9 + k * 3, l = hypot(N[o], N[o + 2]) || 1, a = V(P[o], P[o + 1], P[o + 2]), nx = N[o] / l, nz = N[o + 2] / l; return { a, i: V(a.x - nx * t0, a.y, a.z - nz * t0), n: V(-nx, 0, -nz), u: [U[t * 6 + k * 2], U[t * 6 + k * 2 + 1]] }; }), o = { lay: m.aux[t * 12], c: [0, 1, 2].map(k => C[t * 9 + k] * 0.85), ao: 0.8 }, [A, B, D] = E;
      Mesher.prototype.tri.call(m, A.i, D.i, B.i, A.u, D.u, B.u, o, A.n, D.n, B.n); m.teil.push(m._in);
      for (let k = 0; k < 3; k++) { const p = E[k], q = E[(k + 1) % 3]; if (min(p.a.y, q.a.y) < e.y1 - 0.02) continue; const w = [p.a, q.a, q.i, p.i].map(v => [v.x * 0.5, v.z * 0.5]), rauf = V(0, 0, 0).crossVectors(q.a.clone().sub(p.a), q.i.clone().sub(p.a)).y > 0, T = rauf ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2], X = [p.a, q.a, q.i, p.i]; for (let j = 0; j < 6; j += 3) { Mesher.prototype.tri.call(m, X[T[j]], X[T[j + 1]], X[T[j + 2]], w[T[j]], w[T[j + 1]], w[T[j + 2]], { ...o, ao: 1 }); m.teil.push(m._in); } }
    } });
  }
  if (L.some(e => !e.tri)) messen(m);
}
// Ist dieses Teil eine Dachhaut? Selbst gebaute Dächer erkennt man an der Deckung
const istDach = e => e.art === 'dach' || DECKUNG.has(e.lay) && e.auf > 0.16 * e.fl && e.auf > 0.2;
// Neigung und Richtung eines Dreiecks aus seinen Ecken. Geglättete Normalen taugen dafür nicht, sie wechseln innerhalb der Fläche
function flaeche(P, t) { const o = t * 9, ux = P[o + 3] - P[o], uy = P[o + 4] - P[o + 1], uz = P[o + 5] - P[o + 2], vx = P[o + 6] - P[o], vy = P[o + 7] - P[o + 1], vz = P[o + 8] - P[o + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
const BAHN = 0.8, stufe = n => { const s = hypot(n[0], n[2]); return s > 0.6 ? 0.42 : s > 0.4 ? 0.3 : s > 0.28 ? 0.2 : s > 0.16 ? 0.12 : 0.06; }; // Breite einer Bahn, Höhe einer Reihe: auf flachen Dächern niedriger, damit sie gleich tief bleibt
// Eine Wehrplatte oder Terrasse: ein einziger flacher Stein über den ganzen Bau. Auch sie kommt in Feldern
const FELD = 0.9, istPlatte = e => !istDach(e) && STEIN.has(e.lay) && !['innen', 'decke', 'boden', 'sparren'].includes(e.art) && e.y0 > 0.8 && e.dy < 0.6 && min(e.dx, e.dz) > 1.8 && e.auf > 0.25 * e.fl;
// Auch das kommt nicht am Stück: Giebelwände in Reihen, die Decke über einem Geschoss Brett für Brett, eine Hofmauer von einer Ecke aus Stück für Stück
const REIHE = 0.3, BRETT = 0.45, STUECK = 0.85;
function streifen(e, w, d) {
  if (e.art === 'giebel') return e.dy > 0.45 ? { achse: 1, s: REIHE, ab: e.y0 } : null; if (e.art === 'decke') return max(e.dx, e.dz) > 1 ? { achse: e.dx > e.dz ? 0 : 2, s: BRETT, ab: e.dx > e.dz ? e.x0 : e.z0 } : null;
  return e.lay !== LAY.LEAF && e.y0 < 0.3 && e.dy > 0.2 && e.dy < 1.4 && min(e.dx, e.dz) < 0.45 && max(e.dx, e.dz) > 1.6 && amRand(e, w, d) && ['kiste', 'lose', 'rohr'].includes(e.art) ? { achse: e.dx > e.dz ? 0 : 2, s: STUECK, ab: e.dx > e.dz ? e.x0 : e.z0 } : null;
}
// Steht dieses Teil ganz außen auf dem Bauplatz? Dann gehört es zu Zaun oder Hofmauer
const amRand = (e, w, d) => max(abs(e.cx) - w / 2, abs(e.cz) - d / 2) > -0.45;
// Die Haut wirklich an Reihen und Bahnen zerschneiden, sonst fiele eine halbe Dachseite als ein einziges Dreieck herein. Nur im Baunetz
function schneiden(m, w, d) {
  const F = [[m.pos, 3], [m.nor, 3], [m.uv, 2], [m.col, 3], [m.aux, 4]], misch = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const spalten = (V, wert, s, ab) => { // ein Vieleck an allen Vielfachen von s teilen
    const w = V.map(wert), k0 = floor((min(...w) - ab) / s + 1e-4), k1 = floor((max(...w) - ab) / s - 1e-4); if (k1 <= k0) return [V]; const L = []; let rest = V;
    for (let k = k0 + 1; k <= k1; k++) { const g = ab + k * s, unten = [], oben = []; for (let i = 0; i < rest.length; i++) { const a = rest[i], b = rest[(i + 1) % rest.length], x = wert(a) - g, y = wert(b) - g; if (x <= 0) unten.push(a); if (x >= 0) oben.push(a); if (x * y < 0) { const c = misch(a, b, x / (x - y)); unten.push(c); oben.push(c); } } if (unten.length > 2) L.push(unten); rest = oben; }
    if (rest.length > 2) L.push(rest); return L;
  };
  for (const e of m.teile) {
    if (!e.tri?.length) continue; const quer = streifen(e, w, d), platte = !quer && istPlatte(e); if (!platte && !quer && !istDach(e)) continue; const y0 = e.y0; for (const t of e.tri) {
      const n = flaeche(m.pos, t); if (!platte && !quer && n[1] <= 0.12) continue; const l = hypot(n[0], n[2]), st = stufe(n), V = [0, 1, 2].map(k => F.flatMap(([A, w]) => Array.from(A.slice((t * 3 + k) * w, (t * 3 + k + 1) * w))));
      let L = quer ? spalten(V, p => p[quer.achse], quer.s, quer.ab) : platte ? spalten(V, p => p[0], FELD, 0).flatMap(q => spalten(q, p => p[2], FELD, 0)) : l < 0.06 ? spalten(V, p => p[0], BAHN, 0) : spalten(V, p => p[1], st, y0); if (!platte && !quer) L = L.flatMap(q => spalten(q, l < 0.06 ? p => p[2] : p => (p[0] * n[2] - p[2] * n[0]) / l, BAHN, BAHN / 2)); if (L.length < 2) continue;
      let erste = true; for (const q of L) for (let i = 2; i < q.length; i++) { const D = [q[0], q[i - 1], q[i]]; if (hypot(...[0, 1, 2].map(k => { const [a, b] = [[1, 2], [2, 0], [0, 1]][k]; return (D[1][a] - D[0][a]) * (D[2][b] - D[0][b]) - (D[1][b] - D[0][b]) * (D[2][a] - D[0][a]); })) < 1e-7) continue; let o = 0; for (const [A, w] of F) { for (let k = 0; k < 3; k++) for (let c = 0; c < w; c++) { const v = A === m.aux && c === 0 ? V[0][o] : D[k][o + c]; if (erste) A[(t * 3 + k) * w + c] = v; else A.push(v); } o += w; } if (!erste) m.teil.push(m.teil[t]); erste = false; }
    }
  }
  messen(m); const P = m.pos, L = m.teile; for (let i = 0, n = L.length; i < n; i++) {
    const e = L[i]; if (!e.tri?.length) continue; const quer = streifen(e, w, d); if (!quer && !istPlatte(e)) continue; const F = new Map(), art = quer ? { art: e.art, wand: e.wand, dachteil: e.dachteil, gewerk: e.gewerk } : { art: 'platte' }; for (const t of e.tri) { const o = t * 9, k = quer ? floor(((P[o + quer.achse] + P[o + 3 + quer.achse] + P[o + 6 + quer.achse]) / 3 - quer.ab) / quer.s) : floor((P[o] + P[o + 3] + P[o + 6]) / 3 / FELD) + ':' + floor((P[o + 2] + P[o + 5] + P[o + 8]) / 3 / FELD); let f = F.get(k); if (f === undefined) { f = F.size ? L.length : i; if (f !== i) L.push({ ...art }); F.set(k, f); } m.teil[t] = f; }
  }
  messen(m);
}
// Dachhaut in handliche Felder teilen: je Dachseite Bahnen entlang des Firsts und Reihen ab der Traufe
function decken(m) {
  const P = m.pos, N = m.nor, L = m.teile, daecher = []; for (let i = 0, n = L.length; i < n; i++) {
    const e = L[i]; if (!e.tri?.length || !istDach(e)) continue;
    e.art = 'dach'; const R = { y0: 9e9, y1: -9e9, x0: e.x0, x1: e.x1, z0: e.z0, z1: e.z1, von: i, felder: [] }, F = new Map(), rest = []; for (const t of e.tri) { const ny = N[t * 9 + 1]; if (ny > 0.12 && DECKUNG.has(m.aux[t * 12]) || ny > 0.5) for (let k = 1; k < 9; k += 3) { R.y0 = min(R.y0, P[t * 9 + k]); R.y1 = max(R.y1, P[t * 9 + k]); } }
    if (R.y1 < R.y0) { R.y0 = e.y0; R.y1 = e.y1; } for (const t of e.tri) {
      const o = t * 9, [nx, ny, nz] = flaeche(P, t), cx = (P[o] + P[o + 3] + P[o + 6]) / 3, cy = (P[o + 1] + P[o + 4] + P[o + 7]) / 3, cz = (P[o + 2] + P[o + 5] + P[o + 8]) / 3; if (ny <= 0.12) { rest.push(t); continue; }
      const w = round(Math.atan2(nx, nz) / (PI / 4)), l = hypot(nx, nz), eben = l < 0.06, st = stufe([nx, ny, nz]), u = eben ? cz : (cx * nz - cz * nx) / l, r = eben ? floor(cx / BAHN) : floor((cy - e.y0) / st), k = (eben ? 'e' : w) + ':' + floor((u - BAHN / 2) / BAHN) + ':' + r + ':' + st; let f = F.get(k); if (!f) F.set(k, f = { r: klemm((cy - R.y0) / max(0.3, R.y1 - R.y0)), u, n: [nx, ny, nz], tri: [] }); f.tri.push(t);
    }
    const U = [...F.values()].map(f => f.u), u0 = min(...U), u1 = max(...U); for (const f of F.values()) { const id = L.length; L.push({ art: 'ziegel', dach: R, r: f.r, u: (f.u - u0) / max(0.01, u1 - u0), n: f.n }); for (const t of f.tri) m.teil[t] = id; }
    for (const unten of [true, false]) { const T = rest.filter(t => (N[t * 9 + 1] < -0.3) === unten); if (T.length) { const id = L.length; L.push({ art: unten ? 'untersicht' : 'dachrand', dach: R }); for (const t of T) m.teil[t] = id; } } e.dach = R; daecher.push(R);
    // Selbst gebaute Dächer bringen keinen Sparrensatz mit: je Dachseite aus ihrer Fläche ableiten
    if (!L.some(q => q.art === 'sparren' && q.tri?.length && q.cx > R.x0 - 0.1 && q.cx < R.x1 + 0.1 && q.cz > R.z0 - 0.1 && q.cz < R.z1 + 0.1 && abs(q.y1 - R.y1) < 0.45)) sparren(m, [...F.values()], R);
  }
  for (const e of L) if (e.dachteil !== undefined) e.dach = L[e.dachteil].dach;
  return daecher;
}

// Sparren unter einer beliebigen Dachfläche: alle 0,6 ein Balken von der Traufe zum First, knapp unter der Haut, dazu Latten
// Durchhang und Schwung der Dachfläche mitnehmen: höchstens zwei Knicke je Sparren
function knicke(Q, tiefe = 2) {
  const a = Q[0], b = Q.at(-1), l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1; let w = 0.025, k = 0; for (let i = 1; i < Q.length - 1; i++) { const f = ((Q[i][0] - a[0]) * (b[0] - a[0]) + (Q[i][1] - a[1]) * (b[1] - a[1]) + (Q[i][2] - a[2]) * (b[2] - a[2])) / (l * l), d = hypot(...[0, 1, 2].map(j => a[j] + (b[j] - a[j]) * f - Q[i][j])); if (d > w) { w = d; k = i; } }
  return k && tiefe ? [...knicke(Q.slice(0, k + 1), tiefe - 1).slice(0, -1), ...knicke(Q.slice(k), tiefe - 1)] : [a, b];
}
function sparren(m, F, R) {
  const P = m.pos, seiten = new Map(); for (const f of F) { const k = round(Math.atan2(f.n[0], f.n[2]) / (PI / 4)); let s = seiten.get(k); if (!s) seiten.set(k, s = { n: [0, 0, 0], tri: [] }); for (let i = 0; i < 3; i++) s.n[i] += f.n[i]; s.tri.push(...f.tri); }
  for (const s of seiten.values()) {
    const l = hypot(...s.n), n = s.n.map(v => v / l), h = hypot(n[0], n[2]); if (h < 0.25 || n[1] < 0.15) continue; const ux = n[2] / h, uz = -n[0] / h; let u0 = 9e9, u1 = -9e9; for (const t of s.tri) for (let k = 0; k < 9; k += 3) { const u = P[t * 9 + k] * ux + P[t * 9 + k + 2] * uz; u0 = min(u0, u); u1 = max(u1, u); } if (u1 - u0 < 0.7) continue;
    const zahl = max(1, round((u1 - u0) / 0.6)), O = []; for (let i = 0; i <= zahl; i++) { const u = u0 + 0.06 + (u1 - u0 - 0.12) * i / zahl; const Q = []; for (const t of s.tri) for (let k = 0; k < 3; k++) { const p = t * 9 + k * 3, q = t * 9 + (k + 1) % 3 * 3, up = P[p] * ux + P[p + 2] * uz, uq = P[q] * ux + P[q + 2] * uz; if ((up - u) * (uq - u) > 0 || abs(up - uq) < 1e-6) continue; const f = (u - up) / (uq - up), c = [P[p] + (P[q] - P[p]) * f, P[p + 1] + (P[q + 1] - P[p + 1]) * f, P[p + 2] + (P[q + 2] - P[p + 2]) * f]; Q.push(c); } Q.sort((p, q) => p[1] - q[1]); if (Q.length > 1 && Q.at(-1)[1] - Q[0][1] > 0.25) O.push(knicke(Q)); }
    const tief = c => [c[0] - n[0] * 0.11, c[1] - n[1] * 0.11, c[2] - n[2] * 0.11]; O.forEach((Q, i) => m._extra('sparren', { von: R, nr: i / O.length * 0.7 }, () => { for (let k = 1; k < Q.length; k++) m.beam(...tief(Q[k - 1]), ...tief(Q[k]), 0.07, SPARREN); }));
    for (let j = 1; j < 4; j++) for (let i = 1; i < O.length; i++) { const c = (Q, f) => { const y = Q[0][1] + (Q.at(-1)[1] - Q[0][1]) * f; let i = 1; while (i < Q.length - 1 && Q[i][1] < y) i++; const g = (y - Q[i - 1][1]) / max(1e-4, Q[i][1] - Q[i - 1][1]); return tief(Q[i - 1].map((v, k) => v + (Q[i][k] - v) * g)).map((v, k) => v + n[k] * 0.045); }; m._extra('sparren', { von: R, nr: 0.75 + j * 0.06 }, () => m.beam(...c(O[i - 1], j / 4), ...c(O[i], j / 4), 0.04, SPARREN)); }
  }
}

// Höhe der gedeckten Dachfläche über einem Punkt, höchstens bis zur Höhe yb. null: hier liegt kein Dach
function dachhoehe(m, Z, x, z, yb) {
  const P = m.pos; let h = null, D = null; for (const e of Z) { if (x < e.x0 || x > e.x1 || z < e.z0 || z > e.z1 || e.y0 > yb) continue; for (const t of e.tri) {
    const o = t * 9, ax = P[o], az = P[o + 2], bx = P[o + 3] - ax, bz = P[o + 5] - az, cx = P[o + 6] - ax, cz = P[o + 8] - az, d = bx * cz - bz * cx; if (abs(d) < 1e-9) continue; const u = ((x - ax) * cz - (z - az) * cx) / d, v = (bx * (z - az) - bz * (x - ax)) / d; if (u < -1e-3 || v < -1e-3 || u + v > 1.001) continue;
    const y = P[o + 1] + (P[o + 4] - P[o + 1]) * u + (P[o + 7] - P[o + 1]) * v; if (y < yb && (h === null || y > h)) { h = y; D = e.dach; }
  } } return h === null ? null : { y: h, R: D };
}
// Ein Sparrensatz ist nach Maß gerechnet, die Haut hat Schwung, Gauben und Kehlen. Was herausschaut, rückt nach unten, und wo das nicht reicht, fehlt eben ein Sparren
function einpassen(m, E) {
  const Z = E.filter(e => e.art === 'ziegel'), P = m.pos; for (const e of E) {
    if (!e.unter || e.weg) continue; const N = Z.filter(q => q.x0 < e.x1 && q.x1 > e.x0 && q.z0 < e.z1 && q.z1 > e.z0); let da = 0; for (const t of e.tri) for (let o = t * 9; o < t * 9 + 9; o += 3) { const D = dachhoehe(m, N, P[o], P[o + 2], 1e9); if (D) da = max(da, P[o + 1] - D.y); }
    if (da <= 0.004) continue; if (da > 0.2) { e.weg = 1; continue; } da += 0.012; for (const t of e.tri) for (let o = t * 9; o < t * 9 + 9; o += 3) P[o + 1] -= da; e.y0 -= da; e.y1 -= da; e.cy -= da;
  }
}
// Schornsteine, deren Mauerwerk erst unter dem Dach beginnt, hingen im offenen Rohbau in der Luft. Sie wachsen deshalb aus dem gedeckten Dach heraus, was darunter steckt, sieht niemand
function schlote(m, E) {
  const Z = E.filter(e => e.art === 'ziegel'); if (!Z.length) return []; const L = [];
  for (const e of E) {
    if (!STEIN.has(e.lay) || ['ziegel', 'innen', 'decke', 'boden', 'dachrand', 'untersicht', 'giebel'].includes(e.art) || e.y0 < 0.35 || e.dy < 0.3 || max(e.dx, e.dz) > 1.1 || min(e.dx, e.dz) < 0.12 || e.auf > 0.6 * e.fl) continue;
    const D = dachhoehe(m, Z, e.cx, e.cz, e.y1 - 0.2); if (!D || e.y0 > D.y + 0.12) continue; const ecken = [[e.x0, e.z0], [e.x1, e.z0], [e.x0, e.z1], [e.x1, e.z1]].map(([x, z]) => dachhoehe(m, Z, x, z, e.y1 + 0.5)).filter(q => q && abs(q.y - D.y) < 1.2); if (ecken.length < 2) continue;
    e.schlot = D.R; e.yb = max(e.y0, min(D.y, ...ecken.map(q => q.y)) - 0.06); L.push(e);
  }
  return L;
}
// Wie weit ist ein wachsendes Teil, wenn es die Höhe y erreicht?
const wuchs = (e, y) => klemm((y - (e.yb ?? e.y0)) / max(0.01, e.y1 - (e.yb ?? e.y0)));

// ---------- Rang ----------
export function ordne(m, o = {}) {
  verbinden(m); messen(m); verdicken(m); const L = m.teile, mitInnen = new Set(L.filter(e => e.art === 'innen').map(e => L[e.wand])), hohl = L.filter(e => e.tri?.length && (e.hohl || e.art === 'lose' && mitInnen.has(e) && e.dx > 0.7 && e.dz > 0.7));
  for (const e of hohl) { const oben = e.tri.filter(t => m.nor[t * 9 + 1] > 0.9 && [1, 4, 7].every(k => m.pos[t * 9 + k] > e.y1 - 0.03)); if (oben.length && e.dy > HOCH) { const id = L.length; L.push({ art: 'decke', wand: L.indexOf(e) }); for (const t of oben) m.teil[t] = id; } }
  messen(m); schneiden(m, o.w || 6, o.d || 6); const daecher = decken(m); messen(m); const E = L.filter(e => e.tri.length);
  // Baukörper: übereinanderstehende Geschosse zählen zusammen
  const koerper = []; for (const e of hohl) { if (e.dy < HOCH) continue; const k = koerper.find(k => abs(k.cx - e.cx) < 0.35 && abs(k.cz - e.cz) < 0.35 && abs(k.dx - e.dx) < 0.8 && abs(k.dz - e.dz) < 0.8); if (k) { for (const a of ['x', 'y', 'z']) { k[a + '0'] = min(k[a + '0'], e[a + '0']); k[a + '1'] = max(k[a + '1'], e[a + '1']); } k.waende.push(e); } else koerper.push({ x0: e.x0, x1: e.x1, y0: e.y0, y1: e.y1, z0: e.z0, z1: e.z1, dx: e.dx, dz: e.dz, cx: e.cx, cz: e.cz, waende: [e] }); }
  const oberkante = max(0.5, ...(koerper.length ? koerper.map(k => k.y1) : E.filter(e => HOLZ.has(e.lay) || STEIN.has(e.lay)).map(e => e.y1))), T = y => 0.14 + 0.46 * klemm(y / oberkante);
  const innen = (R, x, z, r = 0) => x > R.x0 - r && x < R.x1 + r && z > R.z0 - r && z < R.z1 + r, unterDach = e => daecher.find(R => innen(R, e.cx, e.cz) && R.y0 > e.y0 - 0.1);
  const mx = (min(...E.map(e => e.x0)) + max(...E.map(e => e.x1))) / 2, mz = (min(...E.map(e => e.z0)) + max(...E.map(e => e.z1))) / 2, kraut = E.filter(e => e.lay === LAY.LEAF), glas = E.filter(e => e.lay === LAY.GLOW), anGlas = e => e.fl < 0.7 && glas.some(g => { const r = 0.12 + 0.3 * max(g.dx, g.dz); return e.x0 > g.x0 - r && e.x1 < g.x1 + r && e.z0 > g.z0 - r && e.z1 < g.z1 + r && e.y0 > g.y0 - 0.2 && e.y1 < g.y1 + 0.25; });
  const tuer = e => e.gewerk === 'tuer' || e.lay === LAY.TIMBER && min(e.dx, e.dz) < 0.05 && e.dy > 0.45 && e.dy < 1.4 && max(e.dx, e.dz) > 0.3 && max(e.dx, e.dz) < 0.9 && e.fl > 0.3 && e.tri.length < 5 || e.lay === LAY.PLANKS && min(e.dx, e.dz) < 0.1 && e.dy > 0.45 && e.dy < 1.7 && max(e.dx, e.dz) > 0.22 && max(e.dx, e.dz) < (e.y0 < 0.5 ? 1.2 : 0.75);
  const wand = e => !tuer(e) && WAND.has(e.lay) && e.dy >= HOCH && max(e.dx, e.dz) > (STEIN.has(e.lay) ? 0.1 : 0.28) && e.auf < 0.3 * e.fl && e.art !== 'balken' && !(HOLZ.has(e.lay) && min(e.dx, e.dz) < 0.2 && e.dy < 1.7 && max(e.dx, e.dz) < 1.3);
  const laengs = e => { const a = [e.dx, e.dy, e.dz].sort((p, q) => q - p); return a[0] > 0.3 && a[0] > 2.4 * a[1] || e.art === 'balken' || e.lay === LAY.TIMBER && a[2] < 0.13 && e.fl < 0.9; };
  const mauer = e => wand(e) && (koerper.some(k => innen(k, e.cx, e.cz, 0.12) || innen(k, e.cx, e.cz, 0.42) && e.y0 < k.y1 + 0.3) || !koerper.length || e.dy > 1.2 && e.fl > 1.5), sockel = e => STEIN.has(e.lay) && e.y0 < 0.12 && e.y1 < 0.75 && min(e.dx, e.dz) > 0.75;
  const rauchfang = schlote(m, E), waende = E.filter(e => !e.schlot && e.ab < 0.4 * e.fl && !['innen', 'boden', 'decke', 'ziegel', 'dachrand', 'untersicht', 'giebel', 'sparren'].includes(e.art) && e.lay !== LAY.GLOW && !(e.y1 < 0.14) && !sockel(e) && mauer(e)); for (const e of waende) { e.mode = WACHSEN; e.gewerk = 'wand'; e.t = T(e.y0); e.d = max(0.02, T(e.y1) - e.t); }
  // Fachwerk: erst das Gerippe eines Geschosses, dann die Gefache
  for (const e of hohl) {
    if (e.gewerk !== 'wand' || ![LAY.PLASTER, LAY.PLANKS, LAY.BRICK].includes(e.lay)) continue; const H = E.filter(q => q.gewerk !== 'wand' && q.tri && HOLZ.has(q.lay) && laengs(q) && q.y0 > e.y0 - 0.2 && q.y1 < e.y1 + 0.2 && innen(e, q.cx, q.cz, 0.2) && !innen(e, q.cx, q.cz, -0.2) && !['sparren', 'dachrand', 'untersicht', 'giebel', 'boden'].includes(q.art) && !anGlas(q)); if (H.length < 6) continue; const D = e.d, t0 = e.t;
    for (const q of H) { const steht = q.dy > 0.7 * e.dy && max(q.dx, q.dz) < 0.25, liegt = q.dy < 0.2; q.gewerk = 'holz'; q.mode = SETZEN; q.t = t0 + D * (steht ? 0.08 + 0.14 * klemm((q.cx - e.x0 + q.cz - e.z0) / (e.dx + e.dz)) : liegt ? (q.y0 < e.y0 + 0.12 ? 0 : 0.26 + 0.05 * klemm((q.y0 - e.y0) / e.dy)) : 0.34 + 0.1 * klemm((q.cx - e.x0) / e.dx)); q.fach = 1; }
    for (const q of waende) if (q === e || q.lay === e.lay && innen(e, q.cx, q.cz, 0.12) && abs(q.y0 - e.y0) < 0.12 && q.y1 < e.y1 + 0.12) { q.t = t0 + D * 0.45; q.d = D * 0.55; }
  }
  // Ein Dach beginnt, wenn die Wände darunter stehen und die Decke liegt, eine Gaube erst auf dem gedeckten Dach. Mehrere Dächer kommen nacheinander: Dachstuhl, Giebel, Deckung, dann das nächste
  for (const e of E) if (e.art === 'decke' && unterDach(e)) { e.lay = DIELE.lay; for (const t of e.tri) for (let k = 0; k < 3; k++) { m.aux[t * 12 + k * 4] = DIELE.lay; for (let c = 0; c < 3; c++) m.col[t * 9 + k * 3 + c] = DIELE.c[c]; } } // unter dem Dach sieht sie später niemand: Holz statt der Farbe der Wand
  const grund = R => (R.x1 - R.x0) * (R.z1 - R.z0); for (const R of daecher) { R.t = T(min(R.y0 + 0.15, oberkante)); for (const e of waende) if (innen(R, e.cx, e.cz) && e.y1 < R.y0 + 0.7 && e.y1 < R.y1 - 0.1) R.t = max(R.t, e.t + e.d); R.t += 0.03; R.steil = R.y1 - R.y0 > 1.3 * min(R.x1 - R.x0, R.z1 - R.z0); const Z = E.filter(e => e.dach === R && e.art === 'ziegel').map(e => e.r); R.eben = max(...Z) - min(...Z) < 0.2; /* eine einzige Reihe: dann eben der Länge nach */ }
  for (const R of daecher) { const q = daecher.filter(q => q !== R && grund(R) < 0.35 * grund(q) && innen(q, (R.x0 + R.x1) / 2, (R.z0 + R.z1) / 2) && R.y0 > q.y0 + 0.1 && R.y0 < q.y1 + 0.3).sort((a, b) => grund(b) - grund(a))[0]; if (q) { R.klein = 1; R.auf = q; } }
  { const reihe = [], dazu = R => { reihe.push(R); for (const q of daecher) if (q.auf === R && !reihe.includes(q)) dazu(q); }; for (const R of [...daecher].sort((a, b) => a.t - b.t)) if (!R.auf && !reihe.includes(R)) dazu(R); for (const R of daecher) if (!reihe.includes(R)) reihe.push(R); let z = 0; reihe.forEach((R, i) => { R.t = min(0.845, max(R.t, z)); R.l = min(R.klein ? 0.05 : 0.17, (0.855 - R.t) / (reihe.length - i)); R.zu = R.t + R.l; z = R.zu + 0.0005; }); }
  const haupt = daecher.length ? daecher.reduce((a, R) => (grund(R) > grund(a) ? R : a)) : null;
  const runde = e => { const a = Math.atan2(e.cx - mx, e.cz - mz) / (2 * PI) + 0.625; return a % 1; }; // einmal ums Haus
  for (const e of E) {
    if (e.t !== undefined) continue;
    if (e.art === 'innen' || e.art === 'boden' || e.art === 'decke') continue; const mitte = koerper.some(k => innen(k, e.cx, e.cz, 0.12)), nah = koerper.some(k => innen(k, e.cx, e.cz, 0.42) && e.y0 < k.y1 + 0.3); let t, d = 0;
    e.mode = SETZEN; const am = daecher.find(R => R !== e.dach && !R.klein && innen(R, e.cx, e.cz) && e.y0 > R.y0 - 0.05 && e.y1 > R.y0 + 0.15 && !waende.some(w => w.y1 > R.y0 + 0.3 && e.y0 < w.y1 && innen(w, e.cx, e.cz, 0.2) && !innen(w, e.cx, e.cz, -0.25)));
    if (e.schlot) { e.gewerk = 'wand'; e.mode = WACHSEN; t = e.schlot.zu + 0.01; d = max(0.012, 0.02 * (e.y1 - e.yb)); }
    else if (e.art === 'ziegel') { t = e.dach.t + e.dach.l * (0.46 + 0.53 * (e.dach.eben ? e.u : e.dach.steil ? e.r * 0.97 + e.u * 0.03 : e.r * 0.86 + e.u * 0.14)); }
    else if (e.art === 'dachrand') t = e.dach.t + e.dach.l * 0.455;
    else if (e.ab > 0.45 * e.fl && e.fl > 0.5 && HOLZ.has(e.lay) && daecher.some(R => innen(R, e.cx, e.cz) && e.cy > R.y0 - 0.2 && e.cy < R.y1)) { e.unten = 1; t = daecher.find(R => innen(R, e.cx, e.cz) && e.cy > R.y0 - 0.2 && e.cy < R.y1).zu; }
    else if (e.art === 'untersicht') { e.unten = 1; t = e.dach.zu; } // käme sie früher, läge eine Bretterfläche über den Sparren
    else if (e.art === 'giebel') t = e.dach.t + e.dach.l * (0.33 + 0.09 * klemm((e.cy - e.dach.y0) / max(0.3, e.dach.y1 - e.dach.y0)));
    else if (e.art === 'sparren') { const R = e.von || !e.lose && L[e.wand]?.dach || daecher.filter(R => R.x0 < e.x0 + 0.3 && R.x1 > e.x1 - 0.3 && R.z0 < e.z0 + 0.3 && R.z1 > e.z1 - 0.3 && R.y0 < e.y0 + 0.4 && R.y1 > e.y1 - 0.4).sort((a, b) => abs(a.y1 - e.y1) - abs(b.y1 - e.y1))[0] || daecher.filter(R => innen(R, e.cx, e.cz, 0.1) && e.y1 > R.y0 - 0.2 && e.y0 < R.y1).sort((a, b) => abs(a.y1 - e.y1) - abs(b.y1 - e.y1))[0]; if (!R) { e.weg = 1; continue; } t = R.t + R.l * 0.28 * (e.nr ?? 0.5); e.ende = R.zu; e.unter = R; }
    else if (e.lay === LAY.EMBER) t = 0.985;
    else if (e.lay === LAY.METAL && e.fl < 1) t = max(0.915, am ? am.zu + 0.02 : 0);
    else if (e.lay === LAY.GLOW || anGlas(e) || tuer(e) && (mitte || nah)) { e.gewerk = 'oeffnung'; t = 0.857 + 0.004 * klemm(e.cy / oberkante) + 0.016 * runde(e) + (e.lay === LAY.GLOW ? 0 : 0.001); } // erst das Dach, dann Fenster und Türen
    else if (!mitte && e.y0 < 0.3 && e.dy > 0.14 && e.y1 < 2.3 && amRand(e, o.w || 6, o.d || 6) && !ERDE.has(e.lay) && !WUCHS.has(e.lay) && e.art !== 'klumpen' && koerper.length + daecher.length && !(e.dy > 1.2 && e.fl > 3)) { e.gewerk = 'zaun'; t = 0.882 + 0.018 * runde(e); } // Zaun und Hofmauer einmal herum, von einer Ecke aus
    else if (ERDE.has(e.lay) && e.y0 < 0.1 && e.y1 < 0.36 && max(e.dx, e.dz) > 0.5) { e.gewerk = 'boden'; t = e.lay === LAY.SOIL ? 0 : 0.05; } // Erdsaum am Wandfuß: liegt von Anfang an da, Pflaster braucht Steine
    else if (e.y1 < 0.14 && e.dx + e.dz > 1.2 && (ERDE.has(e.lay) || e.auf > 0.4 * e.fl)) { e.gewerk = 'boden'; t = e.lay === LAY.SOIL ? 0 : 0.05; }
    else if ((ERDE.has(e.lay) || e.lay === LAY.LEAF) && e.y0 < 0.2 && min(e.dx, e.dz) > 2.5 && e.auf > 0.25 * e.fl) { e.gewerk = 'huegel'; e.mode = WACHSEN; t = 0; d = 0.04; } // Burghügel wird zuerst aufgeschüttet
    else if (WUCHS.has(e.lay) || e.lay === LAY.BARK && e.dy > 0.4 && kraut.some(q => q.x0 < e.x1 && q.x1 > e.x0 && q.z0 < e.z1 && q.z1 > e.z0 && q.y0 < e.y1 + 0.1 && q.y1 > e.y1)) t = WUCHS.has(e.lay) ? 0.93 : 0.91; // Bäume samt Stamm zuletzt
    else if (HOLZ.has(e.lay) && e.fl < 0.06 && e.dy > 0.5) t = 0.895; // Ranken klettern erst an die fertige Wand
    else if (e.art === 'klumpen' && e.y0 > 0.4) t = max(0.93, am ? am.zu + 0.02 : 0); // Blumen, Körbe, Bälle auf Stangen
    else if (sockel(e)) { e.gewerk = 'fundament'; e.mode = WACHSEN; t = 0.06; d = 0.06; }
    else if (am && !am.lose && e.art !== 'balken' || am && e.y0 > am.y0 + 0.3) t = am.zu + 0.012;
    else if (HOLZ.has(e.lay) && laengs(e)) { e.gewerk = 'holz'; const R = unterDach(e); t = T(e.y0); const buendig = koerper.some(k => innen(k, e.cx, e.cz, 0.11)); if (!buendig && !(R && e.y1 > R.y0 - 0.35 && e.dy > 0.5) && e.y1 < 2.2 && e.y0 < 1.3 && koerper.length + daecher.length) t = 0.902; }
    else if (nah && (STEIN.has(e.lay) || e.y0 > 0.7)) t = T(e.y0);
    else if (koerper.length + daecher.length && e.y0 < 1 && e.y1 < 1.8 && !(STEIN.has(e.lay) && min(e.dx, e.dz) > 0.7)) { e.gewerk = 'hausrat'; t = 0.902 + 0.012 * klemm(e.y0); }
    else t = T(e.y0);
    // Was an einer Wand sitzt, wartet, bis sie so hoch steht
    for (const w of waende) if (innen(w, e.cx, e.cz, e.fl < 1 ? 0.3 : 0.12) && e.y0 > w.y0 + 0.05 && e.y0 < w.y1 + 0.02) { const f = klemm((e.y0 + min(0.2, e.dy / 2) - w.y0) / w.dy); t = max(t, w.t + w.d * f); (e.an ||= []).push([w, f]); }
    for (const w of rauchfang) if (w !== e && !e.dach && !e.unter && e.y0 > w.yb && innen(w, e.cx, e.cz, 0.15) && e.y0 < w.y1 + 0.2) { t = max(t, w.schlot.zu + 0.01); (e.an ||= []).push([w, wuchs(w, e.y0)]); }
    // Gleiches kommt nacheinander, einmal ums Haus herum, nicht auf einen Schlag
    if (e.mode === SETZEN && !e.dach && e.art !== 'sparren' && e.gewerk !== 'oeffnung' && e.gewerk !== 'zaun') t += (t > 0.86 ? 0.01 : 0.02) * runde(e);
    e.t = t; e.d = d; if (e.art === 'platte' || istPlatte(e)) e.platte = 1;
  }
  for (const e of E) if (e.wand !== undefined && !e.t && (e.art === 'innen' || e.art === 'boden' || e.art === 'decke')) { const w = L[e.wand]; if (!w.tri?.length || w.mode !== WACHSEN) { e.weg = 1; continue; } if (e.art === 'innen') { e.mode = WACHSEN; e.mit = w; e.t = w.t; e.d = w.d; } else { e.mode = SETZEN; e.t = e.art === 'boden' ? w.t + 0.002 : w.t + w.d + 0.004 + 0.016 * klemm(e.dx + e.dz > 0 ? (w.dx > w.dz ? (e.cx - w.x0) / w.dx : (e.cz - w.z0) / w.dz) : 0); } }
  grube(m, koerper.length ? koerper : daecher.length ? daecher : [{ zelt: 1, x0: -(o.w || 4) * 0.36, x1: (o.w || 4) * 0.36, z0: -(o.d || 4) * 0.36, z1: (o.d || 4) * 0.36 }]); messen(m);
  let decks = []; if (o.geruest !== false) { decks = geruest(m, { koerper, daecher, E, T, w: o.w, d: o.d }); if (o.schnur !== false) schnurgeruest(m, koerper.length ? koerper : daecher); messen(m); }
  einpassen(m, E); const A = m.teile.filter(e => e.tri.length && !e.weg);
  stuetzen(A); const hoch = decks.some(k => k.y > 2.4), F = verteilen(A, o.tempo, hoch ? 2 : 0); dachfolge(A, o.tempo);
  for (let n = 0; n < 2; n++) { for (const e of rauchfang) { let z = e.t; for (const q of A) if (q.art === 'ziegel' && q.dach === e.schlot) z = max(z, q.t + 0.004); e.t = min(0.94 - e.d, z); } for (const e of A) for (const [w, f] of e.an || []) if (!e.fach) e.t = min(0.93, max(e.t, w.t + w.d * f)); stuetzen(A); }
  deckungNachStuhl(A, o.tempo); anbauten(A); sparrenEnde(A);
  for (const e of A) if (e.t > 0.93 && e.art !== 'geruest') { e.t = 0.93 + min(0.012, (e.t - 0.93) * 0.3); e.d = min(e.d, 0.01); }
  for (const e of rauchfang) for (const q of A) if (q.art === 'ziegel' && q.dach === e.schlot) e.t = max(e.t, q.t + 0.0005);
  geruestfolge(A, decks, F, o.tempo); const werk = werkliste(m, A, decks, o.w || 6, o.d || 6, RICHTEN, koerper); if (hoch) werk.krone = mauerkrone(A);
  return { ...schreiben(m, A), werk, koerper, rueck: rueckbau(A) };
}
// Nichts schwebt: Ein Teil kommt frühestens, wenn etwas darunter oder daneben steht, das es trägt
function stuetzen(A) {
  const B = A.filter(e => e.t >= 0 && !e.frei), n = B.length, fertig = new Uint8Array(n), zeit = B.map(e => (e.y0 < 0.14 || e.mit ? e.t : Infinity)), trifft = (a, b) => a.x0 < b.x1 + 0.07 && a.x1 > b.x0 - 0.07 && a.y0 < b.y1 + 0.07 && a.y1 > b.y0 - 0.07 && a.z0 < b.z1 + 0.07 && a.z1 > b.z0 - 0.07;
  for (; ;) { let k = -1; for (let i = 0; i < n; i++) if (!fertig[i] && zeit[i] < Infinity && (k < 0 || zeit[i] < zeit[k])) k = i; if (k < 0) break; fertig[k] = 1; const e = B[k]; e.t = zeit[k]; for (let i = 0; i < n; i++) { if (fertig[i]) continue; const q = B[i]; if (!trifft(e, q) || e.schlot && q.dach) continue; /* der Schornstein trägt kein Dach */ const h = e.mode === WACHSEN ? e.t + e.d * wuchs(e, q.y0) : e.t + 0.003, z = max(q.t, h); if (z < zeit[i]) zeit[i] = z; } }
  for (const e of A) if (e.mit) { e.t = e.mit.t; e.d = e.mit.d; }
}
// Erst steht der Dachstuhl, dann kommt die Deckung: Zwischen dem letzten Sparren und der ersten Reihe bleibt Luft, sonst fielen Balken noch durch die halbe Haut
function dachfolge(A, tempo = 0.08) {
  const D = new Map(); for (const e of A) { const R = e.unter || (e.art === 'ziegel' || e.art === 'dachrand') && e.dach; if (R) { let q = D.get(R); if (!q) D.set(R, q = { S: [], Z: [], K: [] }); (e.unter ? q.S : e.art === 'ziegel' ? q.Z : q.K).push(e); } }
  for (const { S, Z, K } of D.values()) {
    if (!S.length || !Z.length) continue; const t = L => L.map(e => e.t), a = min(...t(S)), b = max(...t(S)), c = min(...t(Z)), d = max(...t(Z)), l = d - a, luft = min(0.2 * l, 0.5 * tempo); if (l < 0.004 || c - b > luft) continue;
    const b1 = min(b, a + 0.34 * l), c1 = b1 + luft; for (const e of S) e.t = b > a ? a + (e.t - a) * (b1 - a) / (b - a) : a; for (const e of Z) e.t = d > c ? c1 + (e.t - c) * (d - c1) / (d - c) : e.t; for (const e of K) e.t = max(e.t, c1 - 0.004);
  }
}
// Was das Abstützen danach noch verschoben hat: Keine Ziegelreihe liegt, solange ein Sparren fehlt. Das Ende der Deckung bleibt
function deckungNachStuhl(A, tempo = 0.08) {
  const S = new Map(), D = new Map(); for (const e of A) { if (e.unter) S.set(e.unter, max(S.get(e.unter) ?? 0, e.t)); if (e.art === 'ziegel') { if (!D.has(e.dach)) D.set(e.dach, []); D.get(e.dach).push(e); } }
  for (const [R, Z] of D) {
    const b = S.get(R) ?? -1, c = min(...Z.map(e => e.t)), d = max(...Z.map(e => e.t)), eng = Z.length > 4 && d - c < 0.4 * tempo; if (c > b + 0.2 * tempo && !eng) continue; const c1 = min(max(c, b + 0.3 * tempo), 0.925), d1 = max(d, min(0.93, c1 + (eng ? 0.9 : 0.5) * tempo)), nach = e => (R.eben ? e.u : 0.8 * e.r + 0.2 * e.u);
    for (const e of Z) e.t = c1 + (eng ? nach(e) : d > c ? (e.t - c) / (d - c) : 0) * (d1 - c1);
  }
}
// Sparren gehen erst, wenn alles liegt, was sie verdeckt
function sparrenEnde(A) {
  const Z = A.filter(e => e.art === 'ziegel' || e.art === 'giebel' || e.unten); for (const e of A) if (e.unter) { let z = e.t + 0.02; for (const q of Z) if (q.dach === e.unter || q.x0 < e.x1 && q.x1 > e.x0 && q.z0 < e.z1 && q.z1 > e.z0 && q.y1 > e.y0 - 0.1 && q.y0 < e.y1 + 0.4) z = max(z, q.t); e.ende = min(0.955, z + 0.003); }
}
// Räder, Flügel und Kräne hängen an etwas: Sie kommen erst, wenn alles steht, woran sie sitzen
function anbauten(A) {
  const G = new Map(); for (const e of A) if (e.anbau) { let g = G.get(e.anbau); if (!g) G.set(e.anbau, g = []); g.push(e); }
  for (const L of G.values()) {
    const a = k => min(...L.map(e => e[k])), b = k => max(...L.map(e => e[k])), K = [a('x0'), b('x1'), a('y0'), b('y1'), a('z0'), b('z1')], x = (K[0] + K[1]) / 2, y = (K[2] + K[3]) / 2, z = (K[4] + K[5]) / 2, da = ART => max(0, ...A.filter(e => !e.anbau && !e.frei && !(e.ende < 9) && ART(e)).map(e => e.t + (e.mode === WACHSEN ? e.d : 0.004)));
    const nabe = da(e => e.gewerk !== 'hausrat' && e.x0 < x + 0.45 && e.x1 > x - 0.45 && e.y0 < y + 0.45 && e.y1 > y - 0.45 && e.z0 < z + 0.45 && e.z1 > z - 0.45), dach = da(e => e.dach && e.dach.y1 > y - 0.3 && e.dach.x0 < x + 0.7 && e.dach.x1 > x - 0.7 && e.dach.z0 < z + 0.7 && e.dach.z1 > z - 0.7), t0 = min(...L.map(e => e.t)), t1 = max(...L.map(e => e.t)), ab = max(t0, min(0.9, max(nabe, dach) + 0.004)); for (const e of L) e.t = min(0.93, ab + (t1 > t0 ? 0.03 * (e.t - t0) / (t1 - t0) : 0));
  }
}
// Zu welchem Abschnitt gehört ein Teil? Jeder Abschnitt bekommt seine Zeit, jedes Dach für sich
const abschnitt = e => (e.art === 'ziegel' || e.art === 'dachrand' ? 'dach' : e.art === 'sparren' ? 'stuhl' : e.art === 'giebel' || e.art === 'decke' ? e.art : e.gewerk === 'oeffnung' || e.gewerk === 'zaun' ? e.gewerk : e.gewerk === 'hausrat' || e.t > 0.86 ? 'klein' : 'bau');
// Sekunden, die zwei Leute sichtbar dafür brauchen: n Teile mit zusammen fl Fläche. Wände und alles Übrige teilen sich, was bleibt
const SEK = {
  dach: (n, fl) => (fl < 1.3 ? 0.5 : klemm(1 + 0.6 * sqrt(fl), 1.8, 5.5)), stuhl: (n, fl) => (fl < 1 ? 0.25 : klemm(0.35 + 0.055 * n, 0.7, 1.8)), giebel: (n, fl) => (fl < 0.8 ? 0.15 : klemm(0.35 + 0.35 * sqrt(fl), 0.6, 1.3)), decke: (n, fl) => klemm(0.4 + 0.2 * sqrt(fl), 0.6, 1.4),
  oeffnung: n => klemm(0.4 + 0.03 * n, 0.6, 1.5), zaun: (n, fl) => klemm(0.5 + 0.06 * n, 0.8, 2.2), klein: n => klemm(0.3 + 0.03 * n, 0.4, 1.4),
};
const TV = 0.045, WANDTEIL = 0.34; // bis TV geht die Vorarbeit, sie füllt genau den Rang bis VOR. WANDTEIL: so viel der Zeit behalten die Wände mindestens
// Der Rang läuft gleichmäßig mit der Zeit: Wo viel zu sehen ist, vergeht mehr davon. Sonst stünde ein Bau ohne Dach lange still und ein Dach fiele in einem Augenblick. tempo = Rang je Sekunde (construction-bild.js)
// luft = Sekunden ganz am Anfang der Wände, in denen nur das erste Gerüst entsteht
function verteilen(A, tempo = 0.08, luft = 0) {
  const K = 512, B = A.filter(e => !e.frei && e.t >= 0 && !e.mit), lang = 1.0, zeit = (ENDE - VOR) / tempo; if (!B.length) return t => t; const fach = t => klemm(floor((t - TV) / (lang - TV) * K), 0, K - 1), G = new Map();
  for (const e of B) { e.k = abschnitt(e); if (e.t + (e.d || 0) <= TV) continue; const k = e.k === 'dach' || e.k === 'giebel' ? e.dach || e.k : e.k === 'stuhl' ? e.unter : e.k, id = typeof k === 'string' ? k : (k.nr ||= {})[e.k] ||= { k: e.k }; let g = G.get(id); if (!g) G.set(id, g = { k: e.k, n: 0, fl: 0, s: new Float64Array(K), w: 0 }); const v = e.schlot ? 1 : e.mode === WACHSEN ? 0.4 + min(16, e.fl * 0.45) : e.k === 'dach' ? 0.02 + e.fl : e.k === 'giebel' || e.k === 'decke' ? 0.05 + e.fl : e.k === 'stuhl' ? 1 : e.fach && e.dy > 0.6 ? 0.8 : (0.05 + min(0.25, e.fl * 3) + min(3.2, sqrt(e.fl)) * 0.8) * 0.8, a = fach(e.t), b = fach(e.t + (e.d || 0)); g.n++; g.fl += e.fl; g.w += v; for (let i = a; i <= b; i++) g.s[i] += v / (b - a + 1); }
  if (luft) { const e = min(...B.filter(e => e.gewerk === 'wand' && e.dy > 2).map(e => e.t), 0.2), g = { k: 'luft', sek: luft, w: 1, s: new Float64Array(K) }; g.s[max(0, fach(e) - 1)] = 1; G.set('luft', g); }
  let fest = 0; for (const g of G.values()) if (g.k !== 'bau') fest += g.sek ??= SEK[g.k](g.n, g.fl); const bau = [...G.values()].find(g => g.k === 'bau'), teil = bau ? WANDTEIL : 0; if (bau) bau.sek = max(teil * zeit, zeit - fest); const eng = min(1, (1 - teil) * zeit / (fest || 1)); // was nicht hineinpasst, wird gemeinsam kürzer
  const C = new Float64Array(K + 1); for (let i = 0; i < K; i++) { let q = 0.02 * zeit / K; for (const g of G.values()) q += (g.k === 'bau' ? 1 : eng) * g.sek * g.s[i] / g.w; C[i + 1] = C[i] + q; } for (let i = 1; i <= K; i++) C[i] /= C[K] || 1;
  const F = t => { if (t <= TV) return 0.008 + (VOR - 0.008) * klemm(t / TV); const x = klemm((t - TV) / (lang - TV)) * K, i = min(K - 1, floor(x)); return VOR + (ENDE - VOR) * (C[i] + (C[i + 1] - C[i]) * (x - i)); };
  for (const e of A) { if (e.t < 0 || e.art === 'geruest') { if (e.ende < 1) e.ende = F(e.ende); continue; } const t = e.t, d = e.d || 0; e.t = F(t); e.d = max(0.004, F(t + d) - e.t); if (e.ende < 1) e.ende = F(e.ende); }
  return F;
}
// So hoch steht die Mauer des höchsten Baukörpers bei x von 32 des Baustands. Anbauten und Türmchen daneben zählen nicht, nach ihnen richtet sich niemand auf dem Gerüst
function mauerkrone(A) {
  const W = A.filter(e => e.gewerk === 'wand' && !e.schlot && e.dx > 1.2 && e.dz > 1.2), hoechste = W.reduce((a, e) => (e.y1 > a.y1 ? e : a), W[0]), H = new Float32Array(33); if (!hoechste) return H; const N = W.filter(e => abs(e.cx - hoechste.cx) < 0.6 && abs(e.cz - hoechste.cz) < 0.6);
  for (let i = 0; i <= 32; i++) for (const e of N) { const f = klemm((i / 32 - e.t) / max(1e-3, e.d)); if (f > 0) H[i] = max(H[i], e.y0 + e.dy * f); } return H;
}
// Gerüst: Erst stehen die Stangen, dann liegen die Riegel, dann die Bretter, jedes erst, wenn das Vorige sitzt (Sekunden nach dem Beginn der Etage, ein Teil fällt bis zu VERZUG = 0,7 s). Die Seiten kommen nacheinander, und alles steht, wenn die Wand davor es braucht
const NACHEINANDER = { stange: [0, 0.3], riegel: [1.05, 0.15], laengs: [1.15, 0], brett: [1.95, 0.35] };
export const ETAGE = 2.9; // Sekunden von der ersten Stange bis zum begehbaren Brett
function geruestfolge(A, decks, F, tempo = 0.08) {
  const L = new Map(); for (const k of decks) if (!k.platte) { const da = L.get(k.seite)?.at(-1)?.ab ?? 0, soll = F(k.auf) - (ETAGE - 0.8) * tempo + (k.seite % 4) * 0.3 * tempo; k.ab = max(VOR + 0.002 + (k.seite % 4) * 0.35 * tempo, soll, da ? da + 1.9 * tempo : 0); k.ab = min(k.ab, 0.9 - ETAGE * tempo); k.von = k.ab + ETAGE * tempo; let q = L.get(k.seite); if (!q) L.set(k.seite, q = []); q.push(k); } else k.von = F(k.von);
  for (const e of A) if (e.art === 'geruest') { const k = L.get(e.seite)[e.etage], [ab, breit] = NACHEINANDER[e.was]; e.t = k.ab + (ab + breit * e.nr) * tempo; e.d = 0.004; }
}
// Abriss: Auf welchem Baustand steht der Bau nach x von 32 der Zeit? Nicht gleichmäßig nach Rang, sondern nach dem, was zu sehen ist: Dach und Wände brauchen Zeit, Hausrat ist schnell fort, der Dachstuhl bleibt einen Augenblick stehen
function rueckbau(A) {
  const N = 128, S = {}, TEIL = { dach: 0.31, stuhl: 0.1, giebel: 0.05, decke: 0.04, bau: 0.36, oeffnung: 0.04, zaun: 0.07, klein: 0.05, vor: 0.05 }; for (const e of A) { if (e.t < 0 || e.frei || e.mit) continue; const k = e.t < VOR ? 'vor' : e.k || 'bau', q = S[k] ||= { w: new Float64Array(N), s: 0 }, d = e.mode === WACHSEN ? e.d : 0, a = klemm(floor(e.t * N), 0, N - 1), b = klemm(floor((e.t + d) * N), 0, N - 1), g = e.mode === WACHSEN ? 0.3 + min(36, e.fl * 2.4) : 0.05 + min(6, e.fl); q.s += g; for (let i = a; i <= b; i++) q.w[i] += g / (b - a + 1); }
  let voll = 0; for (const k in S) voll += TEIL[k]; const C = new Float64Array(N + 1); for (let i = 0; i < N; i++) { let q = 1e-4; for (const k in S) q += TEIL[k] / voll * S[k].w[N - 1 - i] / S[k].s; C[i + 1] = C[i] + q; }
  const R = new Float32Array(33); let i = 0; for (let k = 0; k <= 32; k++) { const z = C[N] * k / 32; while (i < N - 1 && C[i + 1] < z) i++; R[k] = max(0, 1 - (i + klemm((z - C[i]) / (C[i + 1] - C[i]))) / N); } R[32] = 0; return R;
}

// ---------- Zahlen je Ecke ----------
function schreiben(m, A) {
  const n = m.pos.length / 3, R = new Float32Array(n * RANG), P = m.pos, N = m.nor, U = m.uv; for (let i = 0; i < n; i++) { R[i * RANG] = 9; R[i * RANG + 1] = 1; R[i * RANG + 2] = 9; }
  let sx = 0, sz = 0, sf = 0; for (const e of A) { sx += e.cx * e.fl; sz += e.cz * e.fl; sf += e.fl; } sx /= sf || 1; sz /= sf || 1; const H = new Float32Array(33);
  for (const e of A) {
    const groesse = max(e.dx, e.dy, e.dz), ende = e.ende ?? 9; let C = [0, min(0.7, 0.28 + 0.12 * groesse), 0, 0], B = [e.cx, e.cy, e.cz, e.y1], dauer = 0.62;
    if (e.mode === WACHSEN) { const w = e.mit || e; dauer = max(0.002, e.d); const yb = w.yb ?? w.y0; B = [e.cx, yb, e.cz, w.y1]; C = [0, 0, max(1, round((w.y1 - yb) / lage(w.lay))), 0]; }
    else if (e.art === 'ziegel') { C = [e.n[0] * 0.22, 0.12 + e.n[1] * 0.22, e.n[2] * 0.22, 0]; dauer = 0.5; }
    else if (e.unten) C = [0, 0, 0, 0]; // die Untersicht darf nicht von oben durch die Deckung fallen
    else if (e.gewerk === 'boden') { C = [0, 0, 0, 0]; B[1] = e.y0; dauer = 0.8; }
    else if (e.gewerk === 'oeffnung') { const l = hypot(e.nx, e.nz) > 0.02 * e.fl && e.lay === LAY.GLOW ? [e.nx, e.nz] : e.dx < e.dz ? [e.cx - sx, 0] : [0, e.cz - sz], q = hypot(...l) || 1; C = [l[0] / q * 0.28, 0.02, l[1] / q * 0.28, 0]; dauer = 0.55; }
    else if (e.dy > 0.7 && e.dy > 2.6 * max(e.dx, e.dz) && e.fl > 0.12) { e.mode = RICHTEN; const w = ((e.cx * 12.9 + e.cz * 78.2) % 1 + 1) % 1 < 0.5 ? 1 : -1; B = [e.cx, e.y0, e.cz, e.y1]; C = e.dx < e.dz * 0.7 || abs(e.cx - sx) > abs(e.cz - sz) && e.fach ? [w, 0, 0, 1.25] : e.fach ? [0, 0, w, 1.25] : [w, 0, 0, 1.25]; dauer = 1; }
    else if (groesse > 1.6 && e.art !== 'giebel' && e.art !== 'decke') { dauer = 0.85; if (e.dy < 0.35 * groesse && e.y0 > 1) C[1] = 0.32; } // lange Hölzer reicht man hoch, sie segeln nicht über den ganzen First
    if (e.art === 'geruest' && e.mode !== RICHTEN) C[3] = 0.8; else if (e.unter && e.mode !== RICHTEN) C[3] = -0.4; // Gerüst hebt man ab, Sparren sinken unter der fertigen Deckung ins Haus und klappen zusammen
    const mode = e.mode || 0; for (const t of e.tri) {
      let gu = 0, gv = 0; if (mode === WACHSEN) { // wie sich die Textur mit der Höhe ändert: Wird die Wand gekappt, bleiben die Steine gleich groß
        const o = t * 9, u = t * 6, nx = N[o], nz = N[o + 2], l = hypot(nx, nz); if (l > 0.5) { const tx = nz / l, tz = -nx / l, a1 = (P[o + 3] - P[o]) * tx + (P[o + 5] - P[o + 2]) * tz, b1 = P[o + 4] - P[o + 1], a2 = (P[o + 6] - P[o]) * tx + (P[o + 8] - P[o + 2]) * tz, b2 = P[o + 7] - P[o + 1], D = a1 * b2 - a2 * b1; if (abs(D) > 1e-7) { gu = (a1 * (U[u + 4] - U[u]) - a2 * (U[u + 2] - U[u])) / D; gv = (a1 * (U[u + 5] - U[u + 1]) - a2 * (U[u + 3] - U[u + 1])) / D; } }
      }
      for (let k = 0; k < 3; k++) { const o = (t * 3 + k) * RANG; R[o] = e.t; R[o + 1] = dauer; R[o + 2] = ende; R[o + 3] = mode; R[o + 4] = B[0]; R[o + 5] = B[1]; R[o + 6] = B[2]; R[o + 7] = B[3]; R[o + 8] = mode === WACHSEN ? gu : C[0]; R[o + 9] = mode === WACHSEN ? gv : C[1]; R[o + 10] = C[2]; R[o + 11] = C[3]; }
    }
    if (e.ende === undefined) for (let i = 0; i <= 32; i++) { const p = i / 32; if (p < e.t) continue; H[i] = max(H[i], mode === WACHSEN ? (e.yb ?? e.y0) + (e.y1 - (e.yb ?? e.y0)) * klemm((p - e.t) / dauer) : e.y1); }
  }
  // Was nie gebraucht wird (Innenseite ohne Wand), fliegt aus dem Netz
  const weg = m.teile.some(e => e.weg && e.tri?.length); if (weg) { const gut = []; for (let t = 0; t < m.teil.length; t++) if (!m.teile[m.teil[t]].weg) gut.push(t); const nimm = (F, w) => { const r = new F.constructor(gut.length * w); gut.forEach((t, i) => { for (let k = 0; k < w; k++) r[i * w + k] = F[t * w + k]; }); return r; }; const Q = nimm(R, 3 * RANG); m.pos = nimm(m.pos, 9); m.nor = nimm(m.nor, 9); m.uv = nimm(m.uv, 6); m.col = nimm(m.col, 9); m.aux = nimm(m.aux, 12); m.teil = nimm(m.teil, 1); const neu = new Map(gut.map((t, i) => [t, i])); for (const e of A) e.tri = e.tri.map(t => neu.get(t)); return { rang: Q, hoehe: H, teile: A }; }
  return { rang: R, hoehe: H, teile: A };
}
