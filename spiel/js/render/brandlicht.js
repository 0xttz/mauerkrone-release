// Brandlicht: der Schein aller Fackeln, Feuerkörbe und brennenden Dächer in EINER Lichtquelle.
// Vorher lagen dafür sechs THREE.PointLight in der Szene. Jedes Pixel rechnete sechsmal die volle Lichtformel samt Glanzlicht, auch wenn gar nichts brannte: gut 2 ms je Bild bei 2940x1680. Jetzt sind es 0,1 ms.
// Inverse square falloff outside a finite glowing core. The core grows with intensity, so a torch bolted to a wall lights the stone instead of burning a white patch into it.
// Das Glanzlicht wird nur geformt, wenn man es sieht: bei Regen, auf Pfützen, nasser Wiese, nassem Stein und Metall. Sonst geht seine Energie gleichmäßig ins gestreute Licht; ohne sie wäre der Boden neben dem Feuer sichtbar dunkler.
//   const brand = new Brandlicht(6); scene.add(brand); Object.assign(brand.lampen[0], { intensity: 30, distance: 14 }).position.set(x, y, z);
import * as THREE from '../../lib/three.webgpu.js';
import { If, uniform, uniformArray, renderGroup, positionWorld, normalWorld, cameraPosition, diffuseColor, diffuseContribution, specularColor, specularColorBlended, roughness, vec3, vec4, dot, max, mix, normalize, sqrt, exp2, smoothstep, inverseSqrt } from '../../lib/three.tsl.js';
import { U } from './atmos.js';

const AUS = 0.002; // darunter sieht man auch nachts und aus der Nähe nichts
const GLATT = 0.80, RAU = 0.92, NASS = 0.3; // Bis zur Rauheit GLATT wird der Glanz ganz geformt, ab RAU gar nicht: Nasse Wiese liegt bei 0,77, nasser Stein bei 0,55, Pfützen bei 0,14. Von trocken bis zur Nässe NASS blendet er sich ein. Auch trocken gerechnet kostete er in der Belagerung 0,3 ms, für kaum sichtbare Lichter auf Helmen

export class Brandlicht extends THREE.Light {
  constructor(zahl = 6) {
    super('#ffffff', 1); this.type = 'Brandlicht'; this.isBrandlicht = true; this.name = 'brandlicht';
    this.lampen = Array.from({ length: zahl }, () => ({ position: new THREE.Vector3(0, -50, 0), color: new THREE.Color('#ff9a4a'), intensity: 0, distance: 15 }));
    // Je Lampe zwei Einträge: Ort und 1/Reichweite², dann Farbe mal Stärke. Beides liegt in der gemeinsamen Gruppe und geht einmal je Bild zur Karte, nicht einmal je Objekt
    this.daten = uniformArray(Array.from({ length: Math.max(1, zahl) * 2 }, () => new THREE.Vector4()), 'vec4').setGroup(renderGroup).setName('brandDaten'); this.zahl = uniform(0, 'int').setGroup(renderGroup).setName('brandZahl');
  }
}

export class BrandlichtNode extends THREE.AnalyticLightNode {
  static get type() { return 'BrandlichtNode'; }
  // Einmal je Bild: die brennenden Lampen nach vorn packen. Ihre Zahl steht im Speicher, nicht im Programm der Karte: ein neues Feuer übersetzt nichts neu
  update() {
    const { lampen, daten, zahl } = this.light, D = daten.array; let n = 0;
    for (const l of lampen) { if (l.intensity < AUS) continue; const p = l.position, c = l.color, I = l.intensity; D[n++].set(p.x, p.y, p.z, 1 / (l.distance * l.distance)); D[n++].set(c.r * I, c.g * I, c.b * I, I * 0.22 + 0.3); }
    zahl.value = n / 2; if (daten.value) daten.updateBuffer();
  }
  setup(builder) {
    const { daten, zahl, lampen } = this.light, P = positionWorld.toConst(), N = (builder.context.lightingModel?.N || normalWorld).toConst(), E = vec3(0).toVar('brandE');
    // Lampe für Lampe ausgeschrieben und ineinander geschachtelt, keine Schleife mit laufendem Index: Für zwei brennende Lampen waren das gemessen 0,1 statt 1,1 ms je Bild. Vermutlich lädt die Karte Werte mit festem Index vorab
    // Mit g (glatte Flächen) sammelt jede Lampe zusätzlich ihre Glanzkeule in T: Richtung zum Feuer, gewichtet mit seinem Glanz, in w die Summe. nh² kommt ohne Wurzel aus nl, nv und rv. Dafür darf nv nicht bei 0 gekappt sein und m nicht unter a2 fallen, sonst funkeln Kanten, die leicht vom Betrachter wegzeigen
    const kette = (g, k = 0) => If(zahl.greaterThan(k), () => {
      const L = daten.element(k * 2), d = L.xyz.sub(P).toConst(), dd = dot(d, d).toConst(), q = dd.mul(L.w), w = max(q.mul(q).oneMinus(), 0).toConst(), i = inverseSqrt(max(dd, 1e-4)).toConst(), nl = max(dot(N, d), 0).mul(i).toConst(); // q = (Abstand / Reichweite)²
      // Spread the energy over the burning area, even when a unit crosses a merged light.
      const source = daten.element(k * 2 + 1), c = source.xyz.mul(nl.mul(w.mul(w)).div(dd.add(source.w))).toConst(); E.addAssign(c);
      if (g) { const s = max(nl.add(g.nv), 0).toConst(), m = max(s.mul(s).div(max(dot(d, g.V).mul(i).add(1).mul(2), 1e-4)).mul(g.b2).oneMinus(), g.a2).toConst(), t = c.x.div(m.mul(m)).toConst(); g.T.addAssign(vec4(d.mul(i), 1).mul(t)); }
      if (k + 1 < lampen.length) kette(g, k + 1);
    });
    // Direktes Licht wie bei PointLight, nicht Umgebungslicht: sonst würde die gemalte Verdeckung den Schein in Mauerfugen und am Mauerfuß schlucken. Matte Materialien (Laub: MeshLambert) kennen nur ihre Farbe
    const { lightingModel, reflectedLight } = builder.context; if (!lampen.length || !(lightingModel instanceof THREE.PhysicalLightingModel)) { if (lampen.length) kette(null); reflectedLight.directDiffuse.addAssign(E.mul(diffuseColor.rgb).mul(1 / Math.PI)); return; }
    If(zahl.greaterThan(0), () => {
      const formt = smoothstep(0, NASS, U.wet).mul(smoothstep(GLATT, RAU, roughness).oneMinus()).toConst(), G = vec3(0).toVar('brandGlanz');
      If(formt.greaterThan(0), () => { // GGX wie in three.js r188. Selbstverschattung und Fresnel nur einmal, für die Richtung, aus der hier der meiste Glanz kommt: Das weicht höchstens um 7 von 255 ab, eine ganze Rechnung je Feuer kostete im Regen 1,3 ms
        const V = normalize(cameraPosition.sub(P)).toConst(), nvr = dot(N, V).toConst(), nv = max(nvr, 0).toConst(), a = max(roughness, 0.045).toConst(), a2 = a.mul(a).mul(a).mul(a).toConst(), b2 = a2.oneMinus().toConst(), T = vec4(0).toVar('brandKeule'); kette({ V, nv: nvr, a2, b2, T });
        If(T.w.greaterThan(1e-4), () => {
          const R = normalize(T.xyz).toConst(), nl = max(dot(N, R), 0).toConst(), vh = sqrt(max(dot(R, V).mul(0.5).add(0.5), 0)).toConst(), f = exp2(vh.mul(-5.55473).sub(6.98316).mul(vh)), sicht = nl.mul(sqrt(nv.mul(nv).mul(b2).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(b2).add(a2)))).max(1e-6);
          G.assign(E.mul(T.w.div(E.x).mul(a2).div(sicht).mul(0.5 / Math.PI)).mul(mix(specularColorBlended, vec3(1), f)));
        });
      }).Else(() => { kette(null); });
      const rau = specularColorBlended.mul(roughness.mul(roughness).mul(0.58).oneMinus()); // so viel Glanz wirft eine raue Fläche im Mittel zurück, als gestreutes Licht
      reflectedLight.directDiffuse.addAssign(E.mul(diffuseContribution.mul(specularColor.oneMinus()).add(rau.mul(formt.oneMinus()))).mul(1 / Math.PI).add(G.mul(formt)));
    });
  }
}
Brandlicht.registerNode(BrandlichtNode);
