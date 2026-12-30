// Sternenhimmel fuer klare Naechte: Sterne, ein mattes Band und Flecken auf dem Mond. Gerechnet nach Blickrichtung, ohne Bild und ohne Netz.
// Kostet nur dort etwas, wo Himmel zu sehen ist, und nur bei Nacht: aus der ueblichen Spielkamera also nichts. atmos.js ruft beides auf.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, If, uniform, vec3, vec2, float, uint, hash, texture, dot, exp, floor, length, mix, normalize, smoothstep, step, cross } from '../../lib/three.tsl.js';

const klar = uniform(0), istMond = uniform(1), A = uniform(new THREE.Vector3(1, 0, 0)), B = uniform(new THREE.Vector3(0, 1, 0)), P = uniform(new THREE.Vector3(0, 0, 1)); // klar 0..1; istMond: die Scheibe am Himmel ist gerade der Mond; A, B, P drehen die Sterne um den Himmelspol
const POL = new THREE.Vector3(0, Math.sin(54 * Math.PI / 180), -Math.cos(54 * Math.PI / 180)), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3().crossVectors(POL, X); // Norden liegt bei -z, der Pol steht so hoch wie an der Weichsel

// Je Bild einmal: Nacht 0..1, Bewoelkung 0..1, Stunde
export function stelleSterne(nacht, truebe, stunde) {
  klar.value = Math.max(0, (nacht - 0.55) / 0.45) * Math.max(0, 1 - truebe / 0.6); istMond.value = stunde > 5.4 && stunde < 19.6 ? 0 : 1; const w = stunde / 24 * Math.PI * 2, c = Math.cos(w), s = Math.sin(w);
  A.value.copy(X).multiplyScalar(c).addScaledVector(Y, s); B.value.copy(Y).multiplyScalar(c).addScaledVector(X, -s); P.value.copy(POL);
}

// Eine Lage Sterne: Raumgitter, jede Zelle hat hoechstens einen. n = Feinheit, voll = Anteil besetzter Zellen, r = Groesse
const lage = Fn(([d, n, voll, r, saat]) => {
  const p = d.mul(n).add(512).toVar(), z = floor(p).toVar(), k = uint(z.x).add(uint(z.y).mul(uint(1024))).add(uint(z.z).mul(uint(1048576))).add(saat).toVar();
  const ort = vec3(hash(k.add(uint(11))), hash(k.add(uint(23))), hash(k.add(uint(37)))).mul(0.6).add(0.2), ab = length(p.sub(z).sub(ort)), da = step(hash(k), voll), w = hash(k.add(uint(53)));
  return mix(vec3(0.72, 0.83, 1.12), vec3(1.10, 0.94, 0.74), w.mul(w)).mul(smoothstep(r, r.mul(0.15), ab)).mul(da).mul(hash(k.add(uint(71))).mul(0.8).add(0.2));
});
// Himmelslicht der Sterne fuer eine Blickrichtung. rauschen = kachelbare Wolkenmaske aus atmos.js
export const sterne = (blick, rauschen) => Fn(() => {
  const hell = vec3(0).toVar(), dir = blick;
  If(klar.greaterThan(0.01).and(dir.y.greaterThan(0.01)), () => {
    const d = vec3(dot(dir, A), dot(dir, B), dot(dir, P)).toVar(), wolke = texture(rauschen, d.xz.mul(0.31).add(d.y.mul(0.17)), 0).r, fein = texture(rauschen, d.xy.mul(0.9).add(0.37), 0).g;
    const quer = dot(d, normalize(vec3(0.62, 0.35, 0.7))), band = exp(quer.mul(quer).mul(-16)).mul(smoothstep(0.30, 0.72, wolke.mul(0.65).add(fein.mul(0.35))));
    hell.assign(lage(d, float(40), float(0.040), float(0.075), uint(5)).mul(3.2).add(lage(d, float(105), float(0.085), float(0.125), uint(977)).mul(1.25)).add(lage(d, float(190), band.mul(0.42).add(0.02), float(0.19), uint(3989)).mul(0.62)).add(vec3(0.095, 0.115, 0.16).mul(band)));
    hell.mulAssign(klar.mul(smoothstep(0.02, 0.34, dir.y)));
  });
  return hell;
})();
// Mondscheibe: dunkle Flecken, am Rand etwas matter. s = Kosinus zum Mond; am Tag ist es die Sonne und bleibt glatt
export const mond = (dir, zu, s, rauschen) => {
  const q = dir.sub(zu.mul(s)).div(0.0283), seite = normalize(cross(vec3(0, 1, 0), zu)), uv = vec2(dot(q, seite), dot(q, cross(zu, seite))), f = texture(rauschen, uv.mul(0.078).add(vec2(0.86, 0.19)), 0).r, k = texture(rauschen, uv.mul(0.12).add(vec2(0.47, 0.71)), 0).g;
  return mix(float(1), mix(float(1), float(0.34), smoothstep(0.44, 0.60, f.mul(0.8).add(k.mul(0.2)))).mul(mix(float(1), float(0.7), dot(uv, uv))), istMond);
};
