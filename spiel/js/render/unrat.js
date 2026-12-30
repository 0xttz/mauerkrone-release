// Unrat in den Gassen: zeigt die Haufen aus w.waste, dazu die Fliegen. Ein frischer Haufen ist klein, nach vier Wochen ausgewachsen, weggeräumt sinkt er zusammen. Steht an seiner Stelle ein Beet oder ein Holzstoß, liegt er im Bild daneben (beiseite in js/core/dorfplan.js).
import * as THREE from '../../lib/three.webgpu.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { hash2 } from '../core/rng.js';
import { beiseite } from '../core/dorfplan.js';
import * as BAL from '../data/balance.js';

const MAX = 160, { min, max, sin, cos, PI } = Math, C = { nass: lin('#4b3d2a'), mist: lin('#54422b'), dunkel: lin('#43341f'), alt: lin('#7a6440'), stroh: lin('#a08a55'), fahl: lin('#b9a672'), asche: lin('#87817a'), knochen: lin('#cfc5a9'), kohl: lin('#6b7a3c'), welk: lin('#8d8145'), scherbe: lin('#935b41'), lumpen: lin('#77736a') };
const klumpen = (m, x, z, r, h, c, lay = LAY.SOIL, nu = 8, noise = 0.3) => m.blob(x, -0.015, z, r, { half: true, sq: h / r, nu, nv: 2, noise, c, lay });
// Flach in den Boden getretene Masse, darauf mehrere ungleiche Klumpen, keiner in der Mitte. Halme liegen kreuz und quer an der Flanke auf
function grund(m, farben) {
  for (let i = 0; i < 4; i++) { const a = i * 1.7 + m.rnd(); klumpen(m, cos(a) * 0.17, sin(a) * 0.17, 0.27 + 0.09 * m.rnd(), 0.03, C.nass, LAY.SOIL, 12, 0.13); }
  farben.forEach(([c, lay], i) => { const a = i * 2.4 + 0.8 * m.rnd(), d = i ? 0.1 + 0.15 * m.rnd() : 0.04; klumpen(m, cos(a) * d, sin(a) * d, 0.27 - i * 0.022, (0.2 - i * 0.026 + 0.03 * m.rnd()) * (c === C.asche ? 0.6 : 1), c, lay, 10, c === C.asche ? 0.1 : 0.2); });
}
const halme = (m, n, c) => { for (let i = 0; i < n; i++) { const a = 6.28 * m.rnd(), d = 0.08 + 0.3 * m.rnd(), l = 0.1 + 0.11 * m.rnd(), b = 6.28 * m.rnd(), y = max(0.03, 0.2 - 0.47 * d) + 0.02 * m.rnd(), k = (m.rnd() - 0.5) * 0.09, x = cos(a) * d, z = sin(a) * d; m.beam(x - cos(b) * l, y - k, z - sin(b) * l, x + cos(b) * l, y + k, z + sin(b) * l, 0.013, { c: i % 3 ? c : C.fahl, lay: LAY.STRAW, open: true, tw: 0.006 }); } };
const blatt = (m, x, y, z, r, c) => m.blob(x, y, z, r, { sq: 0.35, nu: 6, nv: 3, noise: 0.45, c, lay: LAY.LEAF });
const SORTEN = [
  m => { grund(m, [[C.mist], [C.alt, LAY.STRAW], [C.dunkel], [C.stroh, LAY.STRAW], [C.mist]]); halme(m, 12, C.stroh); }, // aus dem Stall: Mist und Stroh
  m => { // aus der Küche: Asche, Kohlblätter, Knochen
    grund(m, [[C.dunkel], [C.asche, LAY.PLAIN], [C.mist], [C.alt, LAY.STRAW]]); blatt(m, 0.16, 0.13, 0.15, 0.075, C.kohl); blatt(m, -0.19, 0.12, 0.05, 0.065, C.welk); blatt(m, 0.29, 0.03, -0.13, 0.07, C.kohl); blatt(m, -0.04, 0.19, -0.1, 0.06, C.welk);
    m.beam(-0.26, 0.05, 0.24, -0.12, 0.09, 0.2, 0.02, { c: C.knochen, open: true }); m.beam(0.02, 0.2, 0.06, 0.12, 0.17, 0.01, 0.018, { c: C.knochen, open: true }); halme(m, 5, C.stroh);
  },
  m => { // vom Hof: Scherben, eine Daube, Lumpen
    grund(m, [[C.mist], [C.dunkel], [C.alt, LAY.STRAW], [C.mist]]); m.push(); m.move(0.25, 0.06, 0.16); m.rotY(0.7); m.rotZ(1.25); m.cyl(0, -0.07, 0, 0.055, 0.085, 0.12, 7, { c: C.scherbe, lay: LAY.PLAIN, skip: 't' }); m.pop(); m.beam(-0.36, 0.03, -0.16, -0.05, 0.19, -0.1, 0.045, { c: P.woodGrey, lay: LAY.PLANKS, open: true, tw: 0.014 });
    m.blob(-0.1, 0.13, 0.17, 0.1, { sq: 0.38, nu: 7, nv: 3, noise: 0.4, c: C.lumpen, lay: LAY.CLOTH }); m.blob(0.33, 0.02, -0.12, 0.045, { sq: 0.5, nu: 5, nv: 2, flat: true, c: C.scherbe }); halme(m, 7, C.stroh);
  },
];
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _m = new THREE.Matrix4();

export class UnratView {
  constructor(scene, w, { heightAt, mat = makeBuildMaterial({ instanced: true, bump: 0.02 }) }) {
    this.scene = scene; this.w = w; this.h = heightAt; this.L = new Map(); this.regt = true; this.n = this.kopf = 0; this.T = this.S = -1; this.V = new Map();
    this.M = SORTEN.map((f, k) => {
      const m = new Mesher(); m.groundAO = false; m.seed = 11 + k * 7; f(m); const g = m.toGeometry(), team = new Float32Array(MAX * 3).fill(1), zust = new Float32Array(MAX * 4); for (let i = 0; i < MAX; i++) zust.set([1, 0, 0, hash2(i, k, 5)], i * 4);
      g.setAttribute('iTeam', new THREE.InstancedBufferAttribute(team, 3)); g.setAttribute('iState', new THREE.InstancedBufferAttribute(zust, 4)); const e = new THREE.InstancedMesh(g, mat, MAX); e.name = 'unrat-' + k; e.instanceMatrix.setUsage(THREE.DynamicDrawUsage); e.frustumCulled = false; e.castShadow = e.receiveShadow = true; e.count = 0; scene.add(e); return e;
    });
  }
  // Gerechnet wird nur, wenn ein Haufen dazukommt, verschwindet, gewachsen ist oder weichen muss
  update(dt, T) {
    const W = this.w.waste, n = W.length, kopf = n ? W[n - 1].id : 0; if (!this.regt && n === this.n && kopf === this.kopf && T >= this.T && T - this.T < 20) return;
    const L = this.L, da = new Set(), erst = this.T < 0; if (erst || n !== this.n || kopf !== this.kopf || Math.abs(T - this.S) >= 20) { this.S = T; this.V.clear(); for (const p of this.w.pl) for (const [id, o] of beiseite(this.w, p.id)) this.V.set(id, o); }
    // Muss einer weichen, sinkt er hier zusammen und wächst dort
    for (const h of W) { const [x, z] = this.V.get(h.id) || [h.x, h.z], q = L.get(h.id); da.add(h.id); if (q && q.x === x && q.z === z) continue; if (q) L.set(-h.id, q); L.set(h.id, this.neu(h, x, z, erst)); } this.n = n; this.kopf = kopf; this.T = T; this.regt = false; const z = this.M.map(() => 0);
    for (const [id, q] of L) {
      const auf = da.has(id), k = q.k = auf ? min(1, q.k + dt * 1.6) : max(0, q.k - dt * 1.4); if (!auf && k <= 0) { L.delete(id); this.regt = true; continue; } if (k < 1) this.regt = true;
      if (z[q.art] >= MAX) continue; const s = q.s * (0.6 + 0.4 * min(1, (T - q.t) / (BAL.WEEK * 4))); _p.set(q.x, q.y, q.z); _s.set(s * (0.4 + 0.6 * k), s * k, s * (0.4 + 0.6 * k)); _m.compose(_p, q.q, _s).toArray(this.M[q.art].instanceMatrix.array, z[q.art]++ * 16);
    }
    this.M.forEach((e, k) => { e.count = z[k]; e.instanceMatrix.needsUpdate = true; });
  }
  neu(h, x, z, sofort) { // schmiegt sich an den Hang
    const H = this.h, d = 0.35, r = hash2(h.id, 2, 7); _n.set(H(x - d, z) - H(x + d, z), 2 * d, H(x, z - d) - H(x, z + d)).normalize(); const q = new THREE.Quaternion().setFromUnitVectors(_y, _n).multiply(_q.setFromAxisAngle(_y, r * 2 * PI));
    return { x, z, y: H(x, z), q, s: 1.1 + 0.35 * hash2(h.id, 9, 3), t: h.t || 0, k: sofort ? 1 : 0, art: Math.floor(hash2(h.id, 5, 1) * SORTEN.length) };
  }
  // Fliegen, sobald ein Haufen älter als eine Woche ist, im Winter keine
  quellen(E, T) { if (this.w.time().season === 3) return; for (const [id, q] of this.L) if (q.k >= 1 && T - q.t > BAL.WEEK) E.push({ id: 6e6 + id % 1e6, kind: 'flies', x: q.x, y: q.y + 0.12, z: q.z, s: 0.7 }); }
  dispose() { for (const e of this.M) { this.scene.remove(e); e.geometry.dispose(); e.dispose(); } this.L.clear(); }
}
