// Wurfstein: grob behauener, schiefer Brocken aus ebenen Bruchflächen. Derselbe Stein liegt am Boden, in den Händen, in Schale und Schleuder (siege.js) und fliegt (fx.js), deshalb entsteht er nur hier.
// Aus Halbräumen geschnitten: Jede Fläche ist ein ebener Bruch mit eigenem Ton, dazu eine helle frische Kante. Beim Drehen blitzt sie auf, so sieht man die Drehung auch von weitem. Rund 70 Dreiecke, weniger als die Kugel vorher.
import * as THREE from '../../lib/three.webgpu.js';
import { LAY_SCALE } from './textures.js';
import { hash2 } from '../core/rng.js';

const { sqrt, cos, sin, PI, max, min, abs } = Math;
export function wurfstein(m, o, sd = 5, n = 17) {
  const E = [], M = [1.17, 0.93, 1.03], g = PI * (3 - sqrt(5)); for (let i = 0; i < n; i++) { // Richtungen gleichmäßig verteilt und verrückt, Abstände verschieden: drei Flächen sitzen tief, dort fehlt ein Stück
    let y = 1 - 2 * (i + 0.5) / n, w = i * g + 1.1 * (hash2(i, sd, 1) - 0.5), r = sqrt(max(0, 1 - y * y)); y += 0.24 * (hash2(i, sd, 2) - 0.5); const v = new THREE.Vector3(cos(w) * r, y, sin(w) * r).normalize(); E.push({ v, d: (i % 6 === 2 ? 0.62 : 0.80) + 0.13 * hash2(i, sd, 3), h: hash2(i, sd, 4) }); }
  const flaechen = E.map((e, i) => { // großes Viereck auf der Ebene, von allen anderen beschnitten
    const a = new THREE.Vector3().crossVectors(e.v, abs(e.v.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), b = new THREE.Vector3().crossVectors(e.v, a), q = (x, y) => e.v.clone().multiplyScalar(e.d).addScaledVector(a, x).addScaledVector(b, y); let P = [q(-3, -3), q(3, -3), q(3, 3), q(-3, 3)];
    E.forEach((f, j) => { if (j === i || !P.length) return; const N = []; P.forEach((p, k) => { const z = P[(k + 1) % P.length], u = p.dot(f.v) - f.d, w = z.dot(f.v) - f.d; if (u <= 0) N.push(p); if (u < 0 !== w < 0 && abs(u - w) > 1e-9) N.push(p.clone().lerp(z, u / (u - w))); }); P = N; }); return { e, a, b, P };
  });
  const S = new THREE.Vector3(...M), hell = flaechen.reduce((k, f, i, L) => (f.e.d < L[k].e.d ? i : k), 0); flaechen.forEach(({ e, a, b, P }, i) => {
    if (P.length < 3) return; const k = i === hell ? 1.42 : 0.74 + 0.46 * e.h, c = o.c.map((v, j) => min(o.team ? 1 : 0.9, v * k * (1 + 0.05 * (1 - j) * (e.h - 0.5)))), Q = P.map(p => p.clone().multiply(S)), fn = e.v.clone().divide(S).normalize(), N = Q.map(p => fn.clone().multiplyScalar(0.86).addScaledVector(p.clone().normalize(), 0.14).normalize()), t = 0.32 / LAY_SCALE[o.lay || 0], uv = P.map(p => [p.dot(a) * t + e.h, p.dot(b) * t + i * 0.13]);
    const links = new THREE.Vector3().crossVectors(Q[1].clone().sub(Q[0]), Q[2].clone().sub(Q[0])).dot(fn) > 0; for (let j = 1; j < Q.length - 1; j++) { const [u, w] = links ? [j, j + 1] : [j + 1, j]; m.tri(Q[0], Q[u], Q[w], uv[0], uv[u], uv[w], { ...o, c }, N[0], N[u], N[w]); } });
  return m;
}
