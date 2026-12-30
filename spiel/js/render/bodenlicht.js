// Licht für matte Naturflächen (Boden, Wasser): dieselbe Rechnung wie MeshStandardNodeMaterial von three.js r188, nur ohne alles, was dort immer null oder überall gleich ist.
// Die allgemeine Fassung rechnet für Metall und Nichtmetall, je Farbkanal und in zwei Koordinatensystemen. Erde, Gras, Stein und Wasser sind nie aus Metall, ihr Glanz ist farblos: Aus den meisten Farben wird eine Zahl.
// Weggelassen ist nur, was man nicht sieht: die Kantenglättung der Himmelslinie auf spiegelglatten Flächen, und die Mehrfachstreuung in Mulden rechnet mit der Helligkeit statt je Farbe.
//   mattlicht(m, { N, rau, ao, himmel })      m = MeshStandardNodeMaterial · N = Flächenrichtung in der Welt · rau = Rauheit · ao = gemalte Verdeckung · himmel(richtung, rauheit) = Himmelsspiegelung, ohne Angabe keine
// N und rau werden an vielen Stellen gelesen: am besten property(), einmal in colorNode gefüllt.
import * as THREE from '../../lib/three.webgpu.js';
import { If, DFGLUT, normalWorld, cameraPosition, cameraViewMatrix, cameraWorldMatrix, transformNormalByViewMatrix, positionWorld, diffuseColor, diffuseContribution, metalness, roughness, specularColor, specularColorBlended, specularF90, vec3, float, mix, clamp, max, dot, normalize, inverseSqrt, sqrt, exp2 } from '../../lib/three.tsl.js';

const OBEN = vec3(0, 1, 0), SCHATTEN_AB = 0.05; // so weit rückt three.js den Schatten von der Fläche ab, normalBias in atmos.js
const F0 = 0.04, F_MITTEL = F0 + (1 - F0) / 21; // Glanz eines Nichtmetalls: senkrecht betrachtet und im Mittel über alle Winkel

export function mattlicht(m, { N, rau, ao = null, himmel = null }) {
  m.userData.matt = true; m.setupLightingModel = () => new Mattlicht({ N, ao, himmel });
  m.setupVariants = () => { metalness.assign(0); roughness.assign(rau); specularColor.assign(vec3(F0)); specularColorBlended.assign(vec3(F0)); specularF90.assign(1); diffuseContribution.assign(diffuseColor.rgb); };
  // three.js dreht die Flächenrichtung in den Blickraum und zurück in die Welt. Hier bekommt es stattdessen eine feste Richtung, die für das ganze Bild gleich ist und darum nichts kostet: senkrecht nach oben. Gebraucht wird sie nur noch für den Abstand, mit dem die Schattenkarte gelesen wird, und den richtet die zweite Zeile wieder gerade
  m.normalNode = transformNormalByViewMatrix(OBEN, cameraViewMatrix); m.receivedShadowPositionNode = positionWorld.add(N.sub(OBEN).mul(SCHATTEN_AB)); return m;
}

export class Mattlicht extends THREE.PhysicalLightingModel {
  constructor({ N, ao = null, himmel = null }) { super(); this.N = N; this.ao = ao; this.himmel = himmel; }
  start(b) {
    const N = this.N, r = roughness, V = this.V = normalize(cameraPosition.sub(positionWorld)).toConst(), nv = this.nv = clamp(dot(N, V), 0, 1).toConst(), dfg = DFGLUT({ roughness: r, dotNV: nv }).toConst();
    const ganz = dfg.x.add(dfg.y).toConst(), einfach = dfg.x.mul(F0).add(dfg.y).toConst(), fehlt = ganz.oneMinus().mul(F_MITTEL).toConst(); // Energie, die beim ersten Mal nicht zurückkommt, streut weiter
    this.spiegelt = einfach.add(fehlt.mul(einfach).div(fehlt.oneMinus())).toConst(); this.mehr = ganz.reciprocal().sub(1).mul(F0).add(1).toConst(); this.a = r.mul(r).toConst();
    const L = b.lightsNode.getLightNodes(b); this.hemi = L.find(n => n.light?.isHemisphereLight); b.lightsNode.setupLights(b, L); this.indirect(b);
    normalWorld.assign(N); // was danach kommt und die Flächenrichtung braucht (Fackelschein in scene.fogNode), bekommt die wirkliche
  }
  direct({ lightDirection, lightColor, reflectedLight }) { // Sonne: Richtung ist für das ganze Bild gleich, die Umrechnung kostet darum nichts je Bildpunkt
    const { N, V, nv, a } = this, S = lightDirection.transformDirection(cameraWorldMatrix).toConst(), H = normalize(S.add(V)).toConst(), nl = clamp(dot(N, S), 0, 1).toConst(), nh = clamp(dot(N, H), 0, 1).toConst(), vh = clamp(dot(V, H), 0, 1).toConst();
    const f = exp2(vh.mul(-5.55473).sub(6.98316).mul(vh)), F = f.mul(1 - F0).add(F0).toConst(), a2 = a.mul(a).toConst(), q = a2.oneMinus().toConst(), d = nh.mul(nh).mul(q).oneMinus().toConst();
    const sicht = float(0.5).div(max(nl.mul(sqrt(nv.mul(nv).mul(q).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(q).add(a2)))), 1e-6)), glanz = F.mul(sicht).mul(a2.div(d.mul(d))).mul(this.mehr); // beides durch Pi, das steht unten
    reflectedLight.directDiffuse.addAssign(lightColor.mul(nl.mul(1 / Math.PI)).mul(diffuseContribution.mul(F.oneMinus()).add(glanz)));
  }
  indirectRadiance() { } // macht indirect() selbst
  indirect(b) {
    const { N, V, nv, a, hemi, himmel, ao } = this, { reflectedLight, radiance } = b.context, R = radiance;
    // Spiegelrichtung, je rauer, desto näher an der Flächenrichtung. Von der Hemisphäre zählt nur die Höhe
    const k = a.mul(a).toConst(), j = k.oneMinus().toConst(), n = nv.mul(2).mul(j).add(k).toConst(), kurz = inverseSqrt(max(n.mul(n).add(j.mul(j)).sub(n.mul(j).mul(nv).mul(2)), 1e-6)).toConst(), y = n.mul(N.y).sub(j.mul(V.y)).mul(kurz).toConst(), t = a.mul(2).div(a.add(1)).toConst();
    if (hemi) R.addAssign(mix(hemi.groundColorNode, hemi.colorNode, clamp(y.div(max(sqrt(mix(y.mul(y), float(1), t.mul(t))).mul(2), 2e-4)).add(0.5), 0, 1)).mul(1 / Math.PI));
    if (himmel) If(roughness.lessThan(0.95), () => { R.addAssign(himmel(N.mul(n).sub(V.mul(j)).mul(kurz), roughness)); });
    let D = diffuseContribution.mul(this.spiegelt.oneMinus().mul(1 / Math.PI)), S = this.spiegelt;
    if (ao) { const A = dot(diffuseContribution, vec3(1 / 3)).toConst(), m = max(ao.mul(A.mul(2.0404).sub(0.3324)).add(A.mul(-4.7951).add(0.6417)).mul(ao).add(A.mul(2.7552).add(0.6903)).mul(ao), ao); D = D.mul(m); S = S.mul(max(ao.mul(F0 * 2.0404 - 0.3324).add(F0 * -4.7951 + 0.6417).mul(ao).add(F0 * 2.7552 + 0.6903).mul(ao), ao)); }
    reflectedLight.indirectDiffuse.addAssign((hemi ? mix(hemi.groundColorNode, hemi.colorNode, N.y.mul(0.5).add(0.5)).mul(D) : vec3(0)).add(R.mul(S)));
  }
}
