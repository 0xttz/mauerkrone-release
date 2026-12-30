// Gläser der Nietbrille. Glas sieht man nur an dem, was es spiegelt: Himmel, Sonne und ein weiches Fenster schräg über der Kamera. Deshalb addiert das Material allein Licht und dunkelt nichts ab. Gerade von vorn spiegelt es weniger als echtes Glas, sonst wirken dunkle Augen dahinter blaugrau.
//   if (this.brillentraeger) this.glas = brillenglas(this);     einmal in Darsteller.baue(). Der Mesh hängt an X1 wie die Fassung und rutscht mit ihr auf der Nase
// Maße wie nietbrille() in tools/figurbau/film.mjs, aus der Lage der Augen
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, positionWorld, normalWorld, normalView, positionViewDirection, cameraPosition, float, vec3, mix, clamp, dot, max, normalize, pow, reflect, smoothstep } from '../../lib/three.tsl.js';
import { U } from '../render/atmos.js';
import { B } from '../render/figures/rig.js';

function netz({ auge, r }) {
  const rad = 0.0124, xm = auge[0] + 0.0004, y0 = auge[1] - 0.0026, z0 = auge[2] + r + 0.0085, n = 40, R = [0, 0.35, 0.65, 0.86, 1], P = [], N = [], I = [];
  for (const s of [1, -1]) for (const q of R) for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n, u = Math.cos(a) * q * rad, v = Math.sin(a) * q * rad, x = s * xm + u, k = 19; P.push(x, y0 + v, z0 + v * 0.10 - Math.max(0, Math.abs(x) - 0.004) * 0.10 + 0.0011 * (1 - q * q)); const m = new THREE.Vector3(u * k + s * 0.10, v * k - 0.10, 1).normalize(); N.push(m.x, m.y, m.z); } // gewölbt wie eine Leselinse, so bleibt der Schein ein kleiner Fleck
  for (let g = 0; g < 2; g++) for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) { const o = (g * R.length + j) * n, a = o + i, b = o + (i + 1) % n; if (j) I.push(a, a + n, b); I.push(b, a + n, b + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
}
let MAT = null;
function material() {
  if (MAT) return MAT; const m = MAT = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }); m.lights = false;
  m.colorNode = Fn(() => {
    const blick = normalize(positionWorld.sub(cameraPosition)), n = normalize(normalWorld), R = reflect(blick, n).toVar(), F = float(0.012).add(pow(float(1).sub(clamp(dot(n, blick.negate()), 0, 1)), 5).mul(0.85)), s = max(dot(R, normalize(U.sunDir)), 0);
    const himmel = mix(U.skyHor, U.skyTop, pow(clamp(R.y, 0, 1), 0.55)).mul(smoothstep(-0.04, 0.12, R.y).mul(0.9).add(0.1)), sonne = U.sunCol.mul(pow(s, 1400).mul(46).add(pow(s, 60).mul(0.35))).mul(float(1).sub(U.night));
    const W = reflect(positionViewDirection.negate(), normalView), schein = smoothstep(0.955, 0.996, dot(W, normalize(vec3(-0.54, 0.62, 0.57)))).mul(0.045).mul(float(1).sub(U.night.mul(0.7)));
    return himmel.mul(F).add(sonne.mul(F.add(0.05))).add(vec3(1, 0.97, 0.92).mul(schein)).mul(float(1).sub(U.night.mul(0.6)));
  })();
  return m;
}
export function brillenglas(d) {
  const e = new THREE.Mesh(netz(d.merk), material()); e.name = 'Brillengläser'; e.matrixAutoUpdate = false; e.frustumCulled = false; e.castShadow = e.receiveShadow = false; e.renderOrder = 3;
  e.updateMatrixWorld = function (f) { const M = d.M, k = B.X1 * 12; d.matrix(this.matrix, [M[k], M[k + 1], M[k + 2], M[k + 4], M[k + 5], M[k + 6], M[k + 8], M[k + 9], M[k + 10]], [M[k + 3], M[k + 7], M[k + 11]]); this.matrixWorldNeedsUpdate = true; THREE.Mesh.prototype.updateMatrixWorld.call(this, f); };
  d.gruppe.add(e); return e;
}
