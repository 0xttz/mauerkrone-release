// Gemeinsames Material fuer alles Gebaute: Textur-Array + Vertexfarbe + Herrschaftsfarbe + AO + Relief + Schnee/Naesse + Baufortschritt/Schaden.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, attribute, varying, texture, uv, uniform, int, positionLocal, positionWorld, positionView, positionGeometry, normalView, normalLocal, normalGeometry, normalViewGeometry, cameraPosition, cameraViewMatrix, transformNormalByInverseViewMatrix, vec2, vec3, vec4, float, length, mix, smoothstep, clamp, max, abs, dot, cross, sign, normalize, dFdx, dFdy, sin, cos, min, fract, floor, step, select, If, faceDirection,
} from '../../lib/three.tsl.js';
import { LAY, makeBuildLayers } from './textures.js';
import { stoffEcke, lesen, witterung, dachversatz, hauslos, hauston, hausflicken, PUTZLOCH } from './witterung.js';
import { wehen } from './fahnentuch.js';
import { U, noiseTex, shadowWithClouds } from './atmos.js';
import { SEASON, dormant } from './terrain.js';

// Laub an Gebaeuden (Ranken, Hofbaeume, Blumenkaesten) folgt der Jahreszeit: im Herbst golden (dunkler Buchs bleibt gruen), bei Schnee fahl und braun
const laub = c => { const g = dot(c, vec3(0.3, 0.55, 0.15)), w = smoothstep(0.02, 0.35, U.snow), h = smoothstep(1.15, 1.6, U.season.r.div(U.season.g)).mul(smoothstep(0.11, 0.16, g)); return mix(mix(c.mul(U.season), vec3(2.05, 0.92, 0.22).mul(g), h.mul(0.75)), vec3(0.74, 0.60, 0.43).mul(g), w.mul(0.72)); };
// Gras auf Erde und als Halme (Burghuegel, Grabenrand, Mauerfuss) geht mit der Wiese ringsum: im Herbst gelb, im Winter Stroh. Gerechnet je Ecke, kostet also nichts je Bildpunkt
const gras = (c, lage) => { const l = lage.add(0.5).floor(), da = step(abs(l.sub(10)), 0.5).add(step(abs(l.sub(14)), 0.5)), gruen = smoothstep(0.003, 0.018, c.y.sub(c.x)), h = c.mul(SEASON.tint); return mix(c, mix(h, vec3(1.20, 1.06, 0.72).mul(dot(h, vec3(0.32, 0.58, 0.10))), dormant.mul(0.82)), da.mul(gruen)); };

// Wehendes Tuch: Bewegung in fahnentuch.js, auch die Wappen auf den Fahnen (heraldik.js) rechnen damit
export { wehen };

let _tex = null;
export const buildTex = () => (_tex ||= makeBuildLayers());

// Relief aus Hoehendifferenzen in Bildschirmrichtung x und y
export const bumpFrom = (dhx, dhy, scale) => Fn(() => {
  const sx = dFdx(positionView), sy = dFdy(positionView), n = normalView, r1 = cross(sy, n), r2 = cross(n, sx), det = dot(sx, r1);
  const g = sign(det).mul(dhx.mul(r1).add(dhy.mul(r2)));
  return normalize(abs(det).mul(n).sub(g.mul(scale)));
})();

export { snowMask } from './witterung.js';
const FUGE = vec3(0.40, 0.35, 0.27);

// In fertigen Häusern bedeutet Zustand.z > 1 Wärme statt Dunkelheit.
// Erst die Stube zur Straße, dann Kammern und Giebel. aux.y ist je Fenster
// konstant. Die Reihenfolge braucht weder weitere Instanzen noch Lichtquellen.
const stubenlicht = Fn(([state, aux]) => {
  const licht = state.z.oneMinus().mul(step(aux.y, 0.62)).toVar();
  If(state.z.greaterThan(1).and(aux.x.equal(20)), () => {
    const los = fract(aux.y.add(state.w)), unten = step(positionGeometry.y, 1.08).mul(step(0.8, normalGeometry.z));
    const rang = mix(los.mul(0.65).add(0.22).add(smoothstep(1, 3, positionGeometry.y).mul(0.2)), los.mul(0.22), unten);
    licht.assign(smoothstep(0, 0.36, state.z.sub(1).sub(rang)).mul(los.mul(0.4).add(0.74)));
  });
  return licht;
});

// Lage einer Ecke im Rohbau. xyz = Ort im Modell, w = um wie viel die Ecke gekappt wurde (die Textur rückt mit). Ungebautes fällt auf einen Punkt zusammen und kostet keine Bildpunkte
const rohbau = state => Fn(() => {
  const A = attribute('rangA', 'vec4'), B = attribute('rangB', 'vec4'), C = attribute('rangC', 'vec4'), P = positionGeometry, hi = max(state.x, state.z), spanne = max(hi.sub(min(state.x, state.z)), 1e-5), r = vec4(P, 0).toVar();
  const rueck = step(1e-5, state.z.sub(state.x)), weg = max(clamp(hi.sub(A.z).div(spanne).mul(2).sub(1), 0, 1).mul(float(1).sub(rueck)), rueck.mul(step(A.z, 8)).mul(max(step(1, A.z), step(A.z, state.x))), step(1.0001, hi).mul(step(8, A.z))).toVar(); // erst wenn das letzte Teil davor liegt. Rückwärts (Abriss) bleibt das Gerüst weg, die Sparren stehen wieder da, sobald die Deckung über ihnen abgeht. Über 1 steht das fertige Netz schon da, hier bleibt nur das Gerüst
  If(A.w.greaterThan(0.5).and(A.w.lessThan(1.5)), () => { // Wand: Lage um Lage, die Oberkante sinkt auf den Baustand und schließt die Wand
    const n = clamp(hi.sub(A.x).div(A.y), 0, 1).mul(C.z), k = floor(n), oben = k.add(smoothstep(0, 0.4, n.sub(k))).div(C.z).mul(B.w.sub(B.y)).add(B.y), y = min(P.y, mix(oben, B.w.add(1), step(C.z, n)));
    r.assign(mix(vec4(B.x, B.y, B.z, 0), vec4(P.x, y, P.z, P.y.sub(y)), step(A.x, hi).mul(step(weg, 0.99))));
  }).Else(() => { // Teil: kommt klein in die Luft, fällt auf seinen Platz und federt kaum merklich nach. Pfosten richten sich um den Fuß auf
    const t = clamp(hi.sub(A.x).div(spanne).div(A.y), 0, 1).toVar(), f = clamp(t.div(0.8), 0, 1), fall = float(1).sub(f.mul(f)).add(sin(clamp(t.sub(0.8).div(0.2), 0, 1).mul(3.1416)).mul(0.05)).toVar(), gross = smoothstep(0, 0.32, t).mul(float(1).sub(smoothstep(0, 1, weg)));
    const q = P.sub(B.xyz).mul(gross).toVar(), richten = step(1.5, A.w);
    If(richten.greaterThan(0.5), () => { const w = C.w.mul(float(1).sub(smoothstep(0, 1, f)).add(sin(clamp(t.sub(0.8).div(0.2), 0, 1).mul(3.1416)).mul(0.03))), a = C.xyz, c = cos(w), s = sin(w); q.assign(q.mul(c).add(cross(a, q).mul(s)).add(a.mul(dot(a, q)).mul(float(1).sub(c)))); });
    r.assign(vec4(B.xyz.add(q).add(C.xyz.mul(fall.add(weg.mul(C.w))).mul(float(1).sub(richten))), 0));
  });
  return r;
})().toVar();

// opts.instanced: erwartet Instanz-Attribute iTeam (vec3) und iState (vec4: Baufortschritt 0..1, Schaden 0..1, Fenster dunkel 0..1 oder Wärme + 1 bei opts.stuben, Zufall)
// opts.rows: wie instanced, aber die Lage steht in drei Matrixzeilen iR0..iR2 (vec4) statt in InstancedMesh.instanceMatrix. So teilen sich beliebig viele Modelle einen Shader.
// Nur mit rows kennt das Material die Hoehe ueber dem Boden (Modellhoehe) und malt den Schlammfuss danach. Ohne rows, also bei Ringmauern in Weltkoordinaten, kommt der Fuss aus der Verdeckung, die walls.js am Sockel dem Gelaende nach setzt.
// aux.z: 0 bis 1 = Wehen, unter -0.5 = steht nicht auf dem Boden (bewegliche Teile, Waren): kein Schlammfuss
// opts.mask: false laesst die Aussparung fuer Baustellen weg (fertige Bauten: Tiefentest vor dem Schattieren bleibt erhalten)
// opts.finster: true heißt, ein Zufall über 2 (Zufall + 4) steht für ein stillgelegtes Haus: Fenster und Glut bleiben dunkel. Zu Zustand.z zählt dann je 4 ein Sechzigstel erloschene Glut dazu (0: sie brennt wie immer). Nur buildings.js setzt das
// opts.rang: Rohbau. Jedes Teil des Netzes trägt Rang, Fußpunkt und Bewegung (baurang.js), iState.x ist der Baustand, iState.z der Baustand eben noch. Was dazwischen liegt, ist gerade in Bewegung, danach liegt alles still, auch wenn der Bau auf Holz wartet
export function makeBuildMaterial(opts = {}) {
  const inst = opts.instanced || opts.rows, m = new THREE.MeshStandardNodeMaterial({ side: opts.double || opts.schnitt || opts.schacht || opts.rang ? THREE.DoubleSide : THREE.FrontSide });
  const aux = attribute('aux', 'vec4'), team = inst ? attribute('iTeam', 'vec3') : (opts.team || uniform(new THREE.Color('#2d5fa8'))), state = inst ? attribute('iState', 'vec4') : vec4(1, 0, 0, 0.5);
  m.userData.team = team; const roh = opts.rang ? rohbau(state) : null, ort = roh ? roh.xyz : positionGeometry, baseUV = roh ? varying(uv().sub(attribute('rangC', 'vec4').xy.mul(roh.w))) : uv();
  // In den Ecken der Glut läuft statt des Fensterlichts mit, wie heiß sie noch ist: So braucht sie keinen eigenen Wert
  const kalt = opts.finster && !opts.geist && !opts.schacht && !roh ? floor(state.z.mul(0.25)) : null, stand = kalt ? vec4(state.xy, state.z.sub(kalt.mul(4)), state.w) : state, licht = opts.stuben ? stubenlicht(stand, aux) : roh ? float(0) : stand.z;
  const sE = stoffEcke(aux.x), vA = varying(vec4(sE.x, aux.y, aux.z, sE.y)), vP = varying(vec4(state.y, state.w, ort.y, kalt ? select(aux.x.greaterThan(20.5), kalt.div(60).oneMinus(), licht) : licht)), finster = opts.finster ? step(2, vP.y) : float(0), vS = { x: varying(state.x), y: vP.x, w: opts.finster ? vP.y.sub(finster.mul(4)) : vP.y, z: vP.w }; // je weniger Werte ueber die Flaeche laufen, desto billiger
  const li = vA.x.add(0.5).floor(), glow = step(19.5, vA.x).mul(step(vA.x, 20.5)), ember = step(20.5, vA.x), heiss = kalt ? mix(float(1), vS.z, ember) : float(1), special = max(glow, ember), ao = mix(vA.y, float(1), special);
  // Je Haus liegt die Dachdeckung anders. buildTex und altTex laufen unabhängig an; nur abgeplatzter Putz (selten) liest Bruchstein nach
  const eck = inst ? hauslos(state.w, opts.finster && opts.rows) : null, vU = inst ? varying(vec4(baseUV.add(dachversatz(aux.x, eck)), eck, hausflicken(aux.x, eck))) : null, UV = inst ? vU.xy : baseUV, los = inst ? vU.z : null;
  const hoch = opts.rows ? vP.z : null, bodenlos = step(vA.z, -0.5);
  const belaubt = c => mix(c, laub(c), step(14.5, aux.x).mul(step(aux.x, 15.5))), farbe = varying(belaubt(gras(attribute('color', 'vec3'), aux.x)).mul(mix(vec3(1), inst ? team : vec3(team), aux.w)).mul(eck ? hauston(aux.x, eck) : 1).mul(kalt ? mix(float(1), heiss.mul(0.9).add(0.1), ember) : float(1))); // Herrschaftsfarbe schon in der Ecke: jeder Wert, der ueber die Flaeche laeuft, kostet
  const metal = step(12.5, vA.x).mul(step(vA.x, 13.5)), nw = varying(transformNormalByInverseViewMatrix(normalViewGeometry, cameraViewMatrix)), dbl = opts.double || opts.schnitt || opts.schacht || opts.rang;
  const hxV = float(0).toVar(), hyV = float(0).toVar(), relV = float(1).toVar();
  // base: rgb = Farbe, w = Rauheit. relief: Kalkputz und Schnee decken die Fugen zu
  const base = Fn(() => {
    const baseLay = li.mul(float(1).sub(special)).toInt(), dUx = dFdx(UV).toConst(), dUy = dFdy(UV).toConst();
    const tx = texture(buildTex(), UV).depth(baseLay).toVar(), h0x = texture(buildTex(), UV.add(dUx)).depth(baseLay).a.toVar(), h0y = texture(buildTex(), UV.add(dUy)).depth(baseLay).a.toVar();
    const alter = opts.einfach ? { li, rau: vA.x.sub(li).div(0.4) } : lesen(UV, vA.x, vA.w, los || float(0.5));
    if (!opts.einfach) If(alter.loch.greaterThan(0.5), () => {
      const st = UV.mul(PUTZLOCH).toConst(), dx = dUx.mul(PUTZLOCH).toConst(), dy = dUy.mul(PUTZLOCH).toConst(), r = int(LAY.RUBBLE);
      tx.assign(texture(buildTex(), st).depth(r).grad(dx, dy));
      h0x.assign(texture(buildTex(), st.add(dx)).depth(r).grad(dx, dy).a);
      h0y.assign(texture(buildTex(), st.add(dy)).depth(r).grad(dx, dy).a);
    });
    hxV.assign(h0x.sub(tx.a)); hyV.assign(h0y.sub(tx.a)); // dFdx(tx.a) sparte zwei Proben, zerhackt aber die Fugen
    const w = witterung({ roh: farbe, tx, ao, L: alter, los, flicken: inst ? vU.w : null, hoch, bodenlos, schaden: vS.y, nw: dbl ? normalize(nw).mul(faceDirection) : normalize(nw), wetter: opts.wetter !== false, einfach: !!opts.einfach });
    relV.assign(w.relief);
    return w.farbe;
  })().toVar();
  const hx = base.w.mul(0).add(hxV), hy = base.w.mul(0).add(hyV), relief = base.w.mul(0).add(relV);
  m.colorNode = base.rgb;
  m.normalNode = bumpFrom(hx, hy, relief.mul(opts.bump ?? 0.032));
  m.aoNode = ao;
  // Fenster leuchten nachts (nicht alle), Glut immer
  const lit = (opts.stuben ? vS.z : step(vA.y, 0.62).mul(vS.z.oneMinus())).mul(finster.oneMinus()), fl = sin(U.time.mul(7).add(vS.w.mul(40)).add(positionWorld.x)).mul(0.12).add(sin(U.time.mul(17).add(positionWorld.z)).mul(0.08)).add(1);
  const vc = farbe, hell = max(vc.x, max(vc.y, vc.z)), schein = mix(vec3(1.0, 0.52, 0.17), vc.div(max(hell, 0.001)).mul(0.85).add(vec3(0.12, 0.06, 0.02)), smoothstep(0.07, 0.16, hell));
  m.emissiveNode = schein.mul(glow).mul(lit).mul(smoothstep(0.25, 0.8, U.night)).mul(1.7).mul(fl.mul(0.25).add(0.75)).add(farbe.mul(ember).mul(heiss).mul(finster.oneMinus()).mul(2.6).mul(fl));
  m.roughnessNode = base.w;
  m.metalnessNode = metal.mul(0.6); // mehr erst, wenn der Himmel sich spiegelt (scene.environment), sonst werden Goldknaeufe schwarz
  // Wehende Fahnen: aux.z = Auslenkung
  m.positionNode = Fn(() => {
    let q = positionLocal; if (opts.rows) { const a = attribute('iR0', 'vec4'), b = attribute('iR1', 'vec4'), c = attribute('iR2', 'vec4'), g = vec4(ort, 1), n = normalGeometry; q = vec3(dot(a, g), dot(b, g), dot(c, g)); normalLocal.assign(normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)))); }
    return vec3(q).add(wehen(positionGeometry.x.add(positionGeometry.z), max(aux.z, 0)));
  })();
  m.receivedShadowNode = shadowWithClouds;
  // Aufgeschnittenes Torhaus (js/render/torblick.js): schnitt = unterer Teil, die Rueckseiten der Waende fuellen die Schnittflaeche. geist = was darueber lag, als blasser Umriss, Deckkraft in Zustand.z
  if (opts.schnitt || opts.geist) {
    const h = varying(attribute('position', 'vec3').y), cut = vS.x.mul(opts.height || 9).add(texture(noiseTex, positionWorld.xz.mul(0.4)).g.sub(0.5).mul(0.12));
    if (opts.geist) { m.transparent = true; m.depthWrite = false; m.opacityNode = varying(state.z); m.maskNode = h.greaterThan(cut); return m; }
    const innen = step(faceDirection, 0); m.maskNode = h.lessThan(cut); m.colorNode = mix(base.rgb, FUGE.mul(0.62), innen); m.normalNode = normalize(mix(m.normalNode, cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz, innen)); m.aoNode = mix(ao, float(1), innen); return m;
  }
  if (opts.schacht) {
    const h = varying(positionGeometry.y), yMax = vS.x.mul(opts.height || 20);
    const r0 = attribute('iR0', 'vec4'), r2 = attribute('iR2', 'vec4');
    const axisLocal = vec4(float(opts.pierX || 0), float(0), float(0), float(1));
    const axisWorld = varying(vec2(dot(r0, axisLocal), dot(r2, axisLocal)));
    const toCam = cameraPosition.xz.sub(axisWorld), camDir = toCam.div(max(length(toCam), float(0.001)));
    const fragOff = positionWorld.xz.sub(axisWorld), fragDist = length(fragOff), fragDir = fragOff.div(max(fragDist, float(0.001)));
    const thresh = mix(float(1.08), float(0.08), vS.z);
    const inBand = h.greaterThan(float(0.26)).and(h.lessThan(yMax)), inArc = dot(fragDir, camDir).greaterThan(thresh);
    const cut = opts.pierR > 0 ? inBand.and(inArc).and(fragDist.lessThan(float(opts.pierR))) : inBand.and(inArc);
    const innen = step(faceDirection, 0);
    m.maskNode = cut.not(); m.colorNode = mix(base.rgb, FUGE.mul(0.55), innen); m.aoNode = mix(ao, float(0.75), innen); return m;
  }
  if (inst && opts.mask !== false && !roh) { // waechst beim Bau von unten nach oben
    // Stone courses use -(2 + height fraction). Ordinary parts can start slightly below zero.
    const level = vS.x.lessThan(-1.5);
    const h = attribute('position', 'vec3').y, cut = select(level, vS.x.negate().sub(2), vS.x).mul(opts.height || 9);
    const edge = cut.add(texture(noiseTex, positionWorld.xz.mul(0.4)).g.sub(0.5).mul(0.5));
    // Mesher.revealAt stores -(2 + reveal height). Noise would break ropes and planks into loose segments.
    const visible = select(vA.z.lessThan(-1.5), vA.z.negate().sub(2).lessThan(cut), varying(h).lessThan(select(level, cut, edge)));
    m.maskNode = vS.x.greaterThan(0.999).or(visible);
  }
  return m;
}
