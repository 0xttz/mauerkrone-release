// Was auf der Wiese in Gruppen hochsteht: ungemähtes Gras mit Rispen, Dolden, Ampfer und niedrige Kräuterpolster. Das feine Gras zeichnet flora.js, hier entstehen die Flecken, die man aus der Spielkamera sieht.
// Die Büschel stehen fest je Karte dort, wo wuchsAn() in terrain.js hohen Wuchs vorsieht. Derselbe Wert färbt den Boden darunter. Wege, Höfe, Äcker, Wald und Ufer bleiben frei: Wird gebaut oder getrampelt, verschwinden sie.
// Gezeichnet werden nur Blöcke im Bild und in Reichweite, vier Aufrufe für alles, ohne Schattenwurf. Ferne Blöcke nehmen dieselben Büschel mit knapp halb so vielen Dreiecken (grob): ein Halm ist dort ein Dreieck, dafür etwas breiter.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, BasicShadowFilter, context, attribute, positionGeometry, property, varyingProperty, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, sin, cos, length, normalize, select, cameraPosition } from '../../lib/three.tsl.js';
import { U, cloudShadow, hazeAt } from './atmos.js';
import { mattlicht } from './bodenlicht.js';
import { boe, MITTEL } from './boe.js';
import { groundTex, GT } from './groundtex.js';
import { SEASON, SNOW_COL, WATER_Y, dormant, meadowTintWither, wuchsAn, rauschAn } from './terrain.js';
import { TER } from '../data/terrain.js';
import { RNG, hash2 } from '../core/rng.js';

const EINE_PROBE = context({ shadowFilter: BasicShadowFilter }); // eine Schattenprobe wie das feine Gras in flora.js
const BLOCK = 16, WEIT = 84, GROB = 36; // Kacheln je Block, Sichtweite ab Kamera, ab hier genügen die groben Büschel
// Ein Halm: am Fuß breit, in der Mitte geknickt, oben spitz. farbe: 0 Gras, 1 Stroh, 2 Blüte, 3 Rostbraun, 4 dunkles Blatt
class Busch {
  constructor(seed, grob = false) { this.grob = grob; this.R = new RNG(seed); this.P = []; this.A = []; this.I = []; }
  ecke(x, y, z, farbe, hell) { this.P.push(x, y, z); this.A.push(farbe, hell, this.z); return this.P.length / 3 - 1; }
  halm(x, z, a, l, h, w, farbe = 0, hell = 1) { this.z = this.R.next(); const c = Math.cos(a), s = Math.sin(a), k = 0.42; if (this.grob) { w *= 1.4; this.I.push(this.ecke(x - s * w, 0, z + c * w, farbe, 0.5), this.ecke(x + s * w, 0, z - c * w, farbe, 0.5), this.ecke(x + c * l, h, z + s * l, farbe, 1.2 * hell)); return; } const a0 = this.ecke(x - s * w, 0, z + c * w, farbe, 0.5), a1 = this.ecke(x + s * w, 0, z - c * w, farbe, 0.5), m0 = this.ecke(x + c * l * k - s * w * 0.8, h * 0.62, z + s * l * k + c * w * 0.8, farbe, 0.85 * hell), m1 = this.ecke(x + c * l * k + s * w * 0.8, h * 0.62, z + s * l * k - c * w * 0.8, farbe, 0.85 * hell), t = this.ecke(x + c * l, h, z + s * l, farbe, 1.2 * hell); this.I.push(a0, a1, m0, m0, a1, m1, m0, m1, t); }
  rispe(x, z, a, l, h, w, lang, farbe) { this.halm(x, z, a, l, h, 0.008, 1, 0.9); const c = Math.cos(a), s = Math.sin(a), X = x + c * l, Z = z + s * l, b = a + 1.57 * this.R.range(0.6, 1.4), u = this.ecke(X, h - lang, Z, farbe, 0.8), r = this.ecke(X + Math.cos(b) * w, h - lang * 0.45, Z + Math.sin(b) * w, farbe, 1.05), q = this.ecke(X - Math.cos(b) * w, h - lang * 0.45, Z - Math.sin(b) * w, farbe, 0.95), o = this.ecke(X + c * 0.03, h + lang * 0.25, Z + s * 0.03, farbe, 1.2); this.I.push(u, r, q, q, r, o); }
  dolde(x, z, a, l, h, r) { this.halm(x, z, a, l, h, 0.011, 4, 1.1); const X = x + Math.cos(a) * l, Z = z + Math.sin(a) * l, m = this.ecke(X, h + 0.02, Z, 2, 0.86), n = 5, k = []; for (let i = 0; i < n; i++) { const b = i * 6.283 / n + this.R.range(-0.2, 0.2), q = r * this.R.range(0.75, 1.15); k.push(this.ecke(X + Math.cos(b) * q, h - 0.012 + this.R.range(-0.012, 0.012), Z + Math.sin(b) * q, 2, 1.08)); } if (this.grob) for (let i = 2; i < n; i++) this.I.push(k[0], k[i], k[i - 1]); else for (let i = 0; i < n; i++) this.I.push(m, k[(i + 1) % n], k[i]); }
}
const kreis = (R, r) => { const a = R.range(0, 6.283), q = r * Math.sqrt(R.next()); return [Math.cos(a) * q, Math.sin(a) * q, a]; };
const ARTEN = [
  b => { const R = b.R; for (let i = 0; i < 13; i++) { const [x, z, a] = kreis(R, 0.44); b.halm(x, z, a + R.range(-1, 1), R.range(0.08, 0.24), R.range(0.24, 0.44), R.range(0.016, 0.028), i % 4 ? 0 : 1); } for (let i = 0; i < 8; i++) { const [x, z, a] = kreis(R, 0.42); b.rispe(x, z, a + R.range(-0.8, 0.8), R.range(0.05, 0.14), R.range(0.42, 0.58), 0.012, 0.24, 1); } },
  b => { const R = b.R; for (let i = 0; i < 9; i++) { const [x, z, a] = kreis(R, 0.24); b.halm(x, z, a, R.range(0.12, 0.26), R.range(0.12, 0.24), R.range(0.034, 0.055), 4); } for (let i = 0; i < 5; i++) { const [x, z, a] = kreis(R, 0.30); b.dolde(x, z, a, R.range(0.03, 0.10), R.range(0.36, 0.56), R.range(0.038, 0.066)); } },
  b => { const R = b.R; for (let i = 0; i < 8; i++) { const [x, z, a] = kreis(R, 0.18); b.halm(x, z, a, R.range(0.16, 0.30), R.range(0.10, 0.20), R.range(0.045, 0.065), 4); } for (let i = 0; i < 6; i++) { const [x, z, a] = kreis(R, 0.26); b.rispe(x, z, a, R.range(0.02, 0.08), R.range(0.42, 0.60), 0.014, 0.27, 3); } },
  b => { const R = b.R; for (let i = 0; i < 15; i++) { const [x, z, a] = kreis(R, 0.62); b.halm(x, z, a + R.range(-2, 2), R.range(0.08, 0.14), R.range(0.05, 0.13), R.range(0.052, 0.078), 4, R.range(0.9, 1.25)); } for (let i = 0; i < 5; i++) { const [x, z] = kreis(R, 0.55); b.dolde(x, z, 0, 0, R.range(0.10, 0.17), 0.021); } },
];

export class Wiesenwuchs {
  constructor(group, L) {
    this.L = L; this.group = group; const { E } = L, B = this.B = Math.ceil(E / BLOCK); this.version = -1; this.uhr = 0; this.sicht = new Uint8Array(B * B); this.neu = true; this._frustum = new THREE.Frustum(); this._matrix = new THREE.Matrix4(); this.kugel = Array.from({ length: B * B }, (_, b) => new THREE.Sphere(new THREE.Vector3((b % B + 0.5) * BLOCK - L.M, 0, (((b / B) | 0) + 0.5) * BLOCK - L.M), BLOCK * 0.75 + 2)); this.stand = new Float64Array(16);
    this._pflanzen(); const mat = this.mat = this._stoff();
    this.netze = [false, true].flatMap(grob => ARTEN.map((f, k) => {
      const b = new Busch(311 + k * 17, grob); f(b); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('halm', new THREE.Float32BufferAttribute(b.A, 3)); g.setIndex(b.I); const ort = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, this.alle[k].length / 4) * 4), 4); g.setAttribute('ort', ort); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.name = 'Wiesenwuchs' + k + (grob ? 'g' : ''); m.frustumCulled = m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); return m;
    }));
    for (const m of this.netze) m.onBeforeRender = (_, __, kamera) => this._zeigen(kamera); // three ordnet nach Tiefe: Welches Netz zuerst dran ist, steht nicht fest. Das erste füllt alle, die übrigen kehren gleich um
  }
  // Einmal je Karte: Orte in Gruppen, nach Blöcken geordnet
  _pflanzen() {
    const { E, M, ter } = this.L, B = this.B, W = 0.74, G = Math.floor(E / W), L = ARTEN.map(() => Array.from({ length: B * B }, () => [])), S = this.L.seed | 0;
    for (let j = 2; j < G - 2; j++) for (let i = 2; i < G - 2; i++) {
      const h = hash2(i, j, S + 7); if (h > 0.75 && h < 0.9965) continue; const t = ter[(j * W | 0) * E + (i * W | 0)]; if (t !== TER.GRASS && t !== TER.MEADOW && t !== TER.DRY) continue;
      const x = (i + 0.1 + 0.8 * hash2(i, j, S + 8)) * W - M, z = (j + 0.1 + 0.8 * hash2(i, j, S + 9)) * W - M, u = wuchsAn(x, z), gruppe = rauschAn(x * 0.071 + 0.21, z * 0.071 + 0.83), sorte = rauschAn(x * 0.033 + 0.67, z * 0.033 + 0.15); let k = -1;
      if (gruppe > 0.675) k = h < 0.30 ? (sorte > 0.56 ? 1 : sorte < 0.47 ? 2 : 3) : u > 0.3 && h < 0.75 ? 0 : -1; else if (gruppe < 0.335 && u < 0.5) k = h < 0.46 ? 3 : -1; else if (u > 0.05 && h < u * 0.72) k = 0; else if (h > 0.9965) k = 0;
      if (k >= 0) L[k][Math.floor((z + M) / BLOCK) * B + Math.floor((x + M) / BLOCK)].push(x, z, (0.78 + 0.5 * hash2(i, j, S + 11)) * (k === 0 ? 0.72 + 0.28 * Math.min(1, u * 1.4) : 1), hash2(i, j, S + 12));
    }
    this.alle = L.map(b => new Float32Array(b.flat())); this.da = this.alle.map(a => new Float32Array(a.length)); this.ab = L.map(b => { const a = new Uint32Array(b.length + 1); b.forEach((l, i) => { a[i + 1] = a[i] + l.length; }); return a; }); this.voll = L.map(() => new Uint32Array(B * B));
  }
  // Wo steht gerade noch etwas? Läuft nach jeder Änderung am Boden, höchstens alle zwei Sekunden
  _auslesen() {
    const { E, M, C, kQ, wQ, vQ, h } = this.L; this.version = this.L.version; this.neu = true; for (const K of this.kugel) K.center.y = this.L.heightAt(K.center.x, K.center.z);
    this.alle.forEach((A, k) => { const D = this.da[k], ab = this.ab[k], voll = this.voll[k]; for (let b = 0; b < voll.length; b++) { let q = ab[b]; for (let p = ab[b]; p < ab[b + 1]; p += 4) { const i = A[p] + M | 0, j = A[p + 1] + M | 0, o = (j * E + i) * 4, c = j * C + i; if (kQ[o] !== GT.GRASS || kQ[o + 1] || wQ[o] > 34 || wQ[o + 1] > 60 || wQ[o + 2] < 110 || wQ[o + 3] > 90 || vQ[o + 2] > 70 || vQ[o + 3] > 60) continue; const a = h[c], d = h[c + C + 1], e = h[c + 1], f = h[c + C]; if (Math.min(a, d, e, f) < WATER_Y + 0.22 || Math.max(a, d, e, f) - Math.min(a, d, e, f) > 0.75) continue; D[q] = A[p]; D[q + 1] = A[p + 1]; D[q + 2] = A[p + 2]; D[q + 3] = A[p + 3]; q += 4; } voll[b] = q - ab[b]; } });
  }
  update(view) {
    const weg = U.snow.value > 0.85 || (view && view.dist > WEIT); for (const m of this.netze) m.visible = !weg; if (weg) return;
    if (this.version !== this.L.version && performance.now() > this.uhr) { this.uhr = performance.now() + 2000; this._auslesen(); }
  }
  _zeigen(kamera) {
    const F = this._frustum.setFromProjectionMatrix(this._matrix.multiplyMatrices(kamera.projectionMatrix, kamera.matrixWorldInverse), kamera.coordinateSystem, kamera.reversedDepth), B = this.B, m4 = this._matrix.elements, e = kamera.matrixWorld.elements; let neu = this.neu, still = !neu; for (let i = 0; i < 16; i++) if (this.stand[i] !== m4[i]) { this.stand[i] = m4[i]; still = false; } if (still) return; // Kamera steht: nichts zu tun
    for (let b = 0; b < B * B; b++) { const K = this.kugel[b], c = K.center, d = Math.hypot(c.x - e[12], c.y - e[13], c.z - e[14]), s = d < WEIT + 5 && F.intersectsSphere(K) ? (d > GROB + (this.sicht[b] === 2 ? -1.5 : 0) ? 2 : 1) : 0; if (s !== this.sicht[b]) { this.sicht[b] = s; neu = true; } }
    if (!neu) return; this.neu = false;
    this.netze.forEach((m, i) => { const k = i % ARTEN.length, wie = i < ARTEN.length ? 1 : 2, a = m.geometry.attributes.ort, D = this.da[k], ab = this.ab[k], voll = this.voll[k]; let q = 0; for (let b = 0; b < B * B; b++) if (this.sicht[b] === wie && voll[b]) { a.array.set(D.subarray(ab[b], ab[b] + voll[b]), q); q += voll[b]; } m.geometry.instanceCount = q / 4; if (q) { a.clearUpdateRanges(); a.addUpdateRange(0, q); a.needsUpdate = true; } });
  }
  _stoff() {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0 }), K = this.L.nodes, avg = groundTex().userData.avg[GT.GRASS], vF = varyingProperty('vec3', 'wuF'), vN = varyingProperty('vec3', 'wuN'), vD = varyingProperty('vec4', 'wuD'), vW = varyingProperty('float', 'wuW'), pN = property('vec3', 'wuchsNormal'); m.contextNode = EINE_PROBE;
    m.positionNode = Fn(() => {
      const o = attribute('ort', 'vec4'), e = attribute('halm', 'vec3'), q = positionGeometry, p = o.xy.toVar(), y = K.height(p).toVar(), w = o.w.mul(6.283), c = cos(w).toVar(), s = sin(w).toVar(), fuss = vec3(p.x, y, p.y).toVar(), weit = smoothstep(WEIT, WEIT * 0.72, length(fuss.sub(cameraPosition))), g = o.z.mul(weit).mul(U.snow.mul(-0.55).add(1)).toVar();
      const welle = boe(p).toVar(), lx = q.x.mul(c).add(q.z.mul(s)).mul(g).toVar(), lz = q.z.mul(c).sub(q.x.mul(s)).mul(g).toVar(), hy = q.y.mul(g).toVar();
      const weg = welle.mul(0.56).mul(U.wucht.x).add(sin(U.time.mul(2.1).add(p.x.mul(0.8)).add(p.y.mul(0.6)).add(e.z.mul(3))).mul(welle.mul(0.12).add(0.05)).add(0.10).mul(U.wucht.z)).mul(hy.mul(hy)).mul(1.05), wd = normalize(U.wind.xy.add(1e-4));
      // Farbe: Gras aus demselben Ton wie der Boden, darauf Stroh, Blüten, Samenstände
      const gr = meadowTintWither(vec3(avg.x, avg.y, avg.z), p, y).toVar(), alt = max(SEASON.autumn.mul(1.1), dormant).min(1).toVar(), f = e.x;
      const F = select(f.lessThan(0.5), gr.mul(vec3(1.12, 1.10, 1.0)), select(f.lessThan(1.5), mix(gr.mul(1.35), vec3(0.315, 0.256, 0.114), SEASON.spring.mul(-0.55).add(0.72)), select(f.lessThan(2.5), mix(vec3(0.400, 0.375, 0.262), vec3(0.150, 0.110, 0.065), alt), select(f.lessThan(3.5), mix(vec3(0.165, 0.080, 0.042), vec3(0.110, 0.066, 0.040), alt), gr.mul(vec3(0.98, 1.10, 0.92)))))).toVar();
      F.mulAssign(e.y).mulAssign(welle.sub(MITTEL).mul(0.36).mul(U.wucht.w).mul(q.y.mul(2)).add(1)).mulAssign(U.wet.mul(-0.2).add(1)).mulAssign(o.w.mul(0.24).add(0.88)); vF.assign(mix(F, SNOW_COL, smoothstep(0.05, 0.6, U.snow).mul(clamp(q.y.mul(1.6).add(0.2), 0, 0.85))));
      const geo = K.geo(p); vN.assign(normalize(vec3(geo.g.negate(), 1, geo.b.negate()).add(vec3(lx, 0, lz).mul(0.8)))); vD.assign(hazeAt(fuss)); vW.assign(cloudShadow(fuss));
      return vec3(p.x.add(lx).add(wd.x.mul(weg)), y.add(hy).sub(0.02), p.y.add(lz).add(wd.y.mul(weg)));
    })();
    m.colorNode = Fn(() => { pN.assign(normalize(vN)); return vec4(vF, 1); })(); mattlicht(m, { N: pN, rau: float(0.96) }); m.receivedShadowNode = Fn(([sh]) => sh.mul(vW)); m.userData.dunst = () => vD; return m;
  }
  dispose() { for (const m of this.netze) { this.group.remove(m); m.geometry.dispose(); } this.mat.dispose(); }
}
