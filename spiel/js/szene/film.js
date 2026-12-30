// Bild der Darsteller: Haut, Stoppeln und Augen für die Nahaufnahme, dazu ein eigener enger Schatten um jede Figur.
// Der Schatten der Sonne im Spiel ist für ganze Burgen gemacht und zu grob für ein Gesicht. Hier wirft die Haube ihren Schatten auf die Stirn, die Nase auf die Wange, der Arm auf die Brust.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, attribute, varying, texture, uniform, float, vec2, vec3, vec4, mix, smoothstep, clamp, abs, dot, cross, sign, normalize, length, exp, floor, fract, step, sin, atan, asin, dFdx, dFdy, fwidth, reflect, select,
  positionGeometry, normalGeometry, positionWorld, positionView, normalView, normalWorldGeometry, normalLocal, positionViewDirection,
} from '../../lib/three.tsl.js';
import { makeFigureMaterial } from '../render/figures/skin.js';
import { U, noiseTex, cloudShadow } from '../render/atmos.js';

export const FILM = 5, FILME = 24, HUB = 0.14; // Ebenen ab FILM sieht nur der enge Schatten, jede Figur hat ihre eigene: So zeichnet jeder dieser Schatten nur eine Figur. HUB wie LIFT in skin.js: Figuren werfen und empfangen Schatten zur Sonne hin versetzt

// ---------- enger Schatten ----------
class Nahknoten extends THREE.ShadowNode {
  static get type() { return 'Nahknoten'; }
  setup(b) { if (!b.renderer.shadowMap.enabled) return float(1); return Fn(() => { this.setupShadowPosition(b); return this._node ||= this.setupShadow(b); })(); }
}
export class Nahschatten {
  constructor({ px = 2048, weite = 0.70, ebene = FILM } = {}) {
    const l = this.licht = new THREE.DirectionalLight(), s = l.shadow; l.name = 'Darsteller'; l.castShadow = true; s.mapSize.set(px, px); s.bias = -0.00022; s.normalBias = 0.0011; s.radius = 1.4; const c = s.camera; c.near = 0.5; c.far = 6; c.layers.set(ebene); this.weite(weite); this.node = new Nahknoten(l);
  }
  weite(w) { const c = this.licht.shadow.camera; c.left = c.bottom = -w; c.right = c.top = w; c.updateProjectionMatrix(); }
  stelle(x, y, z) { const l = this.licht, d = U.sunDir.value; l.target.position.set(x, y, z).addScaledVector(d, HUB); l.position.copy(l.target.position).addScaledVector(d, 3); l.target.updateMatrixWorld(); l.updateMatrixWorld(); }
  weg() { this.node.dispose(); this.licht.dispose(); }
}

const rausch = (p, k) => texture(noiseTex, vec2(p.x.add(p.z.mul(0.7)), p.y.sub(p.z.mul(0.25))).mul(k));
// Höhe h (in Einheiten) als Relief auf die Normale N legen
const relief = (N, h) => { const px = dFdx(positionView), py = dFdy(positionView), r1 = cross(py, N), r2 = cross(N, px), det = dot(px, r1); return normalize(abs(det).add(1e-13).mul(N).sub(sign(det).mul(r1.mul(dFdx(h)).add(r2.mul(dFdy(h)))))); };

// ---------- Figur ----------
// ffilm je Ecke: x = Haut, y = Bartwuchs (ohne Haut: Haar), z = feucht (Lippen), w = wirft keinen Schatten. Die ersten drei reisen in einer Zahl zum Bildpunkt, denn mehr als 16 Werte lässt WebGPU nicht zu. W = Regler dieser Figur
export const regler = () => ({ sonne: uniform(6.5), stoppel: uniform(new THREE.Color('#1a120d')), dichte: uniform(1), streu: uniform(1), glanz: uniform(0), lippen: uniform(0) });
export function figurMaterial(tex, nah, W) {
  const m = makeFigureMaterial(tex), fi = attribute('ffilm', 'vec4'), V = varying(vec4(positionGeometry, mix(fi.y.add(4), fi.y.sub(fi.z), fi.x))), P = V.xyz, haut = step(V.w, 2), haar = step(4.5, V.w), wuchs = clamp(V.w, 0, 1).mul(haut).mul(W.dichte), feucht = clamp(V.w.negate(), 0, 1), c0 = m.colorNode, r0 = m.roughnessNode, nr = m.normalNode, n0 = select(dot(nr, nr).greaterThan(0.5), nr, normalView), e0 = m.emissiveNode;
  const farbe = Fn(() => {
    const c = clamp(vec3(c0), 0, 1).toVar(), n1 = rausch(P, 7).r.sub(0.5), n2 = rausch(P, 31).g.sub(0.5), h = c.mul(vec3(0.35, 0.85, 1).mul(n1).mul(-0.55).add(1)).mul(n2.mul(0.16).add(1)); c.assign(mix(c, h, haut)); c.mulAssign(mix(vec3(1), vec3(0.66, 0.53, 0.49), smoothstep(0.15, 0.75, feucht).mul(W.lippen))); // Haut ist nie einfarbig: rote und fahle Flecken, feine Poren
    // Stoppeln: einzelne kurze Haare, von weitem ein dunkler Schimmer
    // Zellen auf einer Kugel um den Kopf statt im Raum: Im Raumgitter schneidet die Haut die Lagen an, das gibt Linien wie bei einem Fingerabdruck
    const rk = normalize(P.sub(vec3(0, 0.872, 0.020))), q = vec2(atan(rk.x, rk.z).mul(146), asin(clamp(rk.y, -1, 1)).mul(118)), z = floor(q), r = fract(sin(dot(z, vec2(12.9898, 78.233))).mul(43758.5453)).toVar(), r2 = fract(r.mul(71.7)), o = fract(q).sub(0.5).sub(vec2(r.sub(0.5), r2.sub(0.5)).mul(0.55)), d = length(vec2(o.x.add(o.y.mul(r2.sub(0.5)).mul(0.9)), o.y.mul(0.62))), weit = length(fwidth(q)).mul(0.75), punkt = mix(smoothstep(0.40, 0.10, d).mul(step(0.12, r)).mul(r2.mul(0.5).add(0.6)), float(0.27), smoothstep(0.30, 0.95, weit));
    c.assign(mix(c, W.stoppel, clamp(wuchs.mul(punkt).mul(0.80), 0, 0.80))); return c;
  })().toVar();
  m.colorNode = farbe; if (m.aoNode) m.aoNode = clamp(m.aoNode, 0, 1); // an haardünnen Dreiecken rechnet die Kantenglättung Werte über die Ecken hinaus, das gäbe grelle Einzelpunkte
  m.normalNode = select(haut.greaterThan(0.5), relief(n0, rausch(P, 60).g.mul(0.000045).add(rausch(P, 17).r.mul(0.00016))), n0); // wählen statt mischen: Wo ein Haar nur einen halben Bildpunkt breit ist, hat das Relief keinen Wert, und ein einziger solcher Punkt überstrahlt das Bild
  m.metalnessNode = m.metalnessNode.mul(haar.oneMinus()); m.roughnessNode = mix(mix(r0, float(0.70).add(rausch(P, 40).g.mul(0.16)), haar), clamp(float(0.50).add(rausch(P, 23).g.sub(0.5).mul(0.24)).add(wuchs.mul(0.16)).sub(feucht.mul(0.07)).sub(W.glanz.mul(0.14)), 0.28, 0.9), haut);
  // Licht dringt ein: an der Schattengrenze färbt sich Haut rot, statt grau abzureißen
  const s = dot(normalWorldGeometry, U.sunDir), nahes = nah ? nah.node : float(1);
  m.emissiveNode = e0.add(farbe.mul(U.sunCol).mul(W.sonne).mul(W.streu).mul(vec3(0.044, 0.0135, 0.0075)).mul(exp(s.sub(0.02).div(0.24).pow2().negate())).mul(haut).mul(mix(float(0.35), float(1), nahes)));
  m.receivedShadowNode = Fn(([sh]) => sh.mul(cloudShadow(positionWorld)).mul(nahes)); m.receivedShadowPositionNode = positionWorld.add(U.sunDir.mul(HUB));
  m.castShadowPositionNode = mix(m.castShadowPositionNode, vec3(0, -900, 0), step(0.5, fi.w)); return m; // Knöpfe am Helmrand würfen im Streiflicht Punkte ins Gesicht
}

// ---------- Augen ----------
// Kugel mit gewölbter Hornhaut, Halbmesser 1, Blick nach +z. Der Mesh hängt am Kopf, die Drehung des Auges steht in dreh
export function augapfelNetz() {
  const g = new THREE.SphereGeometry(1, 56, 40).rotateX(Math.PI / 2), P = g.attributes.position, N = g.attributes.normal, K = 0.50; // Rand der Hornhaut im Bogenmaß
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.acos(Math.max(-1, Math.min(1, z))); if (a < K) { const t = a / K, h = 0.085 * (1 - t * t) ** 1.4, l = 1 + h; P.setXYZ(i, x * l, y * l, z * l); const k = 1 + 0.55 * (1 - t * t); N.setXYZ(i, x * k, y * k, z); } } g.normalizeNormals(); return g;
}
export function augenRegler(iris = '#4a2c17') { return { iris: uniform(new THREE.Color(iris)), dreh: uniform(new THREE.Matrix3()), licht: uniform(1.1), lid: uniform(0), pupille: uniform(0.185) }; }
export function augenMaterial(A, nah) {
  const m = new THREE.MeshStandardNodeMaterial(), e = varying(normalize(positionGeometry)), k = varying(A.dreh.mul(normalize(positionGeometry)));
  m.positionNode = Fn(() => { normalLocal.assign(A.dreh.mul(normalGeometry)); return A.dreh.mul(positionGeometry); })();
  const ro = length(e.xy), vorn = step(0, e.z), w = atan(e.y, e.x), IR = 0.415, PU = A.pupille;
  const farbe = Fn(() => {
    const f1 = texture(noiseTex, vec2(w.mul(0.9549), ro.mul(0.55))).g, f2 = texture(noiseTex, vec2(w.mul(0.3183).add(0.3), ro.mul(1.6))).r, t = clamp(ro.sub(PU).div(float(IR).sub(PU)), 0, 1);
    const iris = A.iris.mul(f1.mul(1.5).add(0.35)).mul(mix(float(1.55), float(0.62), smoothstep(0.05, 1, t))).add(A.iris.mul(vec3(1.5, 1.15, 0.8)).mul(smoothstep(0.42, 0.10, t)).mul(0.5).mul(f2)).toVar(); iris.mulAssign(mix(float(1), float(0.16), smoothstep(0.80, 1.0, t))); iris.assign(mix(vec3(0.0025), iris, smoothstep(PU.sub(0.014), PU.add(0.014), ro)));
    const ader = texture(noiseTex, vec2(e.x.mul(1.7), e.y.mul(7))).g, weiss = mix(vec3(0.60, 0.555, 0.515), vec3(0.44, 0.26, 0.21), smoothstep(0.55, 1.0, ro).mul(0.75)).mul(mix(vec3(1), vec3(1, 0.80, 0.76), smoothstep(0.52, 0.68, ader).mul(0.35))); // nie rein weiß, zu den Winkeln hin rötlich
    const c = mix(iris, weiss, smoothstep(IR - 0.022, IR + 0.030, ro)).toVar(); c.mulAssign(mix(float(0.22), float(1), smoothstep(0.52, -0.02, k.y))); c.mulAssign(mix(float(0.55), float(1), smoothstep(-0.62, -0.30, k.y))); c.mulAssign(mix(float(0.5), float(1), smoothstep(0.98, 0.72, abs(k.x)))); return c.mul(vorn); // Schatten der Lider
  })();
  m.colorNode = farbe; m.roughnessNode = mix(float(0.055), float(0.30), smoothstep(IR - 0.02, IR + 0.12, ro)); m.metalnessNode = float(0);
  // Lichtpunkt: ein kleines Fenster schräg über der Kamera. Ohne ihn wirkt ein Blick aus dem Schatten der Haube leer
  const sp = reflect(positionViewDirection.negate(), normalView), fenster = smoothstep(0.965, 0.985, dot(sp, normalize(vec3(-0.42, 0.62, 0.72)))).add(smoothstep(0.90, 0.99, dot(sp, normalize(vec3(0.55, 0.05, 0.75)))).mul(0.05));
  m.emissiveNode = vec3(1, 0.96, 0.90).mul(fenster).mul(A.licht).mul(smoothstep(0.50, 0.10, k.y)).mul(vorn);
  m.receivedShadowNode = Fn(([sh]) => sh.mul(cloudShadow(positionWorld)).mul(nah ? nah.node : 1)); m.receivedShadowPositionNode = positionWorld.add(U.sunDir.mul(HUB)); return m;
}
// Gegenstände in der Hand: gewöhnliches Material, aber im selben engen Schatten
export function dingMaterial(m, nah) { m.receivedShadowNode = Fn(([sh]) => sh.mul(cloudShadow(positionWorld)).mul(nah ? nah.node : 1)); m.receivedShadowPositionNode = positionWorld.add(U.sunDir.mul(HUB)); m.castShadowPositionNode = null; return m; }
