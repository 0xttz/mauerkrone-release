// Pflanzen und Kleinkram: Baeume (sechs Arten), Buesche, Farn, Schilf, Seerosen, Findlinge, Vorkommen-Bloecke, Totholz, Gras und Blumen.
// Ein Material fuer alles Gewachsene. Baeume bestehen aus Stamm, Aesten und Laubkarten, die sich zur Kamera drehen; Nadelbaeume aus haengenden Wedeln.
// Die CPU sortiert je Bild nach Entfernung in Feinheitsstufen, die Grafikkarte erledigt Wind, Jahreszeit, Fallen und Schnee.
import { JUNG } from '../data/gewerke-hof.js';
import * as THREE from '../../lib/three.webgpu.js';
import { BasicShadowFilter, context, output,
  Fn, If, property, attribute, texture, uniform, uniformArray, varyingProperty, positionGeometry, positionWorld, cameraPosition, cameraViewMatrix, cameraWorldMatrix, vec2, vec3, vec4, float, uint, mix, smoothstep, step, clamp, max, min, abs, dot, normalize, length, sin, cos, fract, floor, select, pow, hash, dFdx, dFdy, fwidth, log2, screenCoordinate, transformNormalByViewMatrix,
} from '../../lib/three.tsl.js';
import { U, noiseTex, shadowWithClouds, cloudShadow, hazeAt } from './atmos.js';
import { mattlicht } from './bodenlicht.js';
import { plantFloodplain } from './floodplain.js';
import { lin } from './kit.js';
import { groundTex, GT } from './groundtex.js';
import { leafTex, LV } from './laubtex.js';
import { Plant } from './flora-bau.js';
import { LAUB } from './flora-laub.js';
import { NADEL } from './flora-nadel.js';
import { SMALL } from './flora-klein.js';
import { landOf, TRAIL_LOW, TRAIL_HIGH, WATER_Y, SNOW_COL, SEASON, seasonTick, meadowTintWither } from './terrain.js';
import { boe as boeBei, boeAus, gust, MITTEL } from './boe.js';
import { flowOf } from './water.js';
import { HERBST } from './jahrdecke.js';
import { TER, DEP, TREES, KRONE as KRONEN } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { HOLZ } from '../data/gewerke-dienste.js';
import { liegende } from '../sim/baumfall.js';
import { auswaerts, schrittVon, ART } from '../sim/gewerk.js';
import { RNG, hash2 } from '../core/rng.js';
import { fbm } from '../core/noise.js';
import { clamp as cl, lerp, smooth, TAU } from '../core/math.js';

// ---------- Farbarten: [Sommer A, Sommer B, Herbst A, Herbst B, Fruehling], Laubabwurf 0/1 ----------
export const HUE = { spruce: 0, beech: 1, birch: 2, pine: 3, oak: 4, larch: 5, bush: 6, fern: 7, reed: 8, straw: 9, lily: 10, herb: 11, bloom: 12 };
const [, H_BUCHE, H_BIRKE, , H_EICHE, H_LAERCHE, H_BUSCH] = HERBST; // Herbst steht in jahrdecke.js, damit das Laub am Boden dieselbe Farbe hat
const HUES = [ // letzte Zahl: wie spaet die Art austreibt, 0 = steht zu Fruehlingsbeginn schon im Laub
  ['#263a2a', '#34482e', '#28392a', '#35472e', '#43583a', 0, 0], ['#3d5426', '#55682e', ...H_BUCHE, '#76893c', 1, 0.24], ['#5a7036', '#76863f', ...H_BIRKE, '#82953f', 1, 0.05],
  ['#2e4230', '#42543a', '#2e4230', '#40523a', '#4c6242', 0, 0], ['#3a4d24', '#4f5f2b', ...H_EICHE, '#75823c', 1, 0.36], ['#445a36', '#55693d', ...H_LAERCHE, '#748a45', 1, 0.12],
  ['#465a2a', '#5f6c33', ...H_BUSCH, '#75863f', 1, 0.10], ['#47602f', '#5d7038', '#887043', '#785a3a', '#6e863f', 1, 0], ['#5c6b3a', '#777e47', '#9e8b58', '#91804f', '#6c7d45', 0, 0],
  ['#786d4a', '#8c7e55', '#83734b', '#927f54', '#807a4e', 0, 0], ['#46653c', '#5b7848', '#6d7440', '#837544', '#507547', 1, 0], ['#5a6d36', '#717d40', '#958551', '#89754c', '#6f8144', 1, 0], ['#4d6430', '#62753a', '#7d5538', '#927343', '#c4bfa8', 1, 0],
];

const TREE = { ...LAUB, ...NADEL };

// ---------- Material ----------
// Laub und Gras lesen den Schatten mit einer Probe statt mit fuenf: zwischen Blaettern sieht man den weichen Rand nicht
const KIRSCHE = 0.985; // Samen ab hier: blueht im Fruehling weiss oder zartrosa, im Herbst rot. Am Waldrand setzt syncTrees mehr davon
const BIEG = 32; // volle Umlaeufe in iB.w: 0 = nicht gebogen, sonst (Zahl - 32) / 32
const TREE_WOOD = -2; // aux.w = -1 also occurs on rocks, stumps and logs.
const EINE_PROBE = context({ shadowFilter: BasicShadowFilter });
export function floraMaterial({ opaque = false } = {}) {
  const m = new THREE.MeshLambertNodeMaterial({ side: opaque ? THREE.FrontSide : THREE.DoubleSide }); if (!opaque) m.alphaToCoverage = true; m.contextNode = EINE_PROBE; m.setupEnvironment = () => null; // matt: Glanz auf jedem Blatt legte einen grauen Schleier ueber die Kronen
  const T = texture(leafTex()), iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), uvo = attribute('uvo', 'vec4'), aux = attribute('aux', 'vec4'), col = attribute('color', 'vec3'), CA = [0, 1, 2, 3, 4].map(i => uniformArray(HUES.map(h => new THREE.Vector4(...lin(h[i]), i === 1 ? h[6] : h[5])), 'vec4'));
  const vN = varyingProperty('vec3', 'pfN'), vC = varyingProperty('vec3', 'pfC'), vT = varyingProperty('vec4', 'pfT'), vF = varyingProperty('vec4', 'pfF'), vL = varyingProperty('float', 'pfL'), vW = varyingProperty('vec2', 'pfW'), vD = varyingProperty('vec4', 'pfD');
  const is = (a, b) => step(abs(a.sub(b)), 0.5), grob = m.userData.grob = uniform(0), voll = m.userData.voll = uniform(0), korn = () => fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)), licht = m.userData.licht = [0, 1].map(() => ({ ort: uniform(new THREE.Vector4(0, 0, 0, 1)), achse: uniform(new THREE.Vector4(0, 1, 0, 0)), holz: uniform(new THREE.Vector3(0.6, 0.25, 0)) })); // grob = 1: ohne Teildeckung je Bildpunkt (keine Mehrfachabtastung oder WebGL2) wird der Schleier gerastert
  // wirft = Durchlauf der Schattenkarte: dort gibt es keinen Durchblick, der Schatten der Krone bleibt ganz. Nur über einer Lichtung lässt sie Licht durch
  const ort = wirft => Fn(() => {
    const sc = iB.x.toVar(), sd = fract(iB.y).toVar(), kk = max(aux.w, 0).toVar(), leaf0 = step(0, aux.w), id = floor(kk).toInt(), r = fract(kk).toVar(), hull = step(31.5, aux.x).toVar(), lay = aux.x.sub(hull.mul(32)).toVar(), twig = is(lay, LV.TWIG).toVar(), leaf = leaf0.mul(twig.oneMinus()).toVar();
    // Wildkirsche (einzelne Buchen, siehe KIRSCHE) und bluehendes Gestraeuch. kahl = wie weit dieser Baum gerade ohne Laub steht: Winter, dazu im Fruehling die spaeten Arten und im Herbst die ersten, die abwerfen
    const kirsche = is(float(id), 1).mul(step(KIRSCHE, sd)).toVar(), blueht = max(kirsche, is(float(id), 6).mul(step(0.75, fract(sd.mul(9.7))))).toVar(), knospe = SEASON.knospe.mul(CA[1].element(id).w).mul(fract(sd.mul(23.1)).mul(0.7).add(0.65)).mul(blueht.oneMinus()), kahl = max(SEASON.bare, max(knospe, smoothstep(0.76, 0.96, fract(sd.mul(11.9))).mul(step(kk, 5.999)).mul(SEASON.autumn).mul(0.66))).toVar();
    const dec = CA[0].element(id).w.mul(leaf0).toVar(), bareR = kahl.mul(1.02), show = mix(smoothstep(r.mul(0.80), r.mul(0.80).add(0.2), bareR).mul(dec).oneMinus(), smoothstep(0.02, 0.35, kahl.mul(dec)), twig).toVar(); // Laub faellt Karte fuer Karte, Zweige kommen zum Vorschein
    const bark = wirft ? step(LV.BARK, lay).mul(step(lay, LV.BIRCHBARK)) : step(aux.w, TREE_WOOD);
    // Ab der Reservierung bleibt das untere Stück des Stamms sichtbar, auch in
    // der Folgekamera, beim Fallen und in der Lichtung über dem Bauzeiger.
    const stamm = wirft ? null : step(64, iB.y).mul(bark).mul(smoothstep(2.8, 4.2, positionGeometry.y.mul(sc)).oneMinus()).toVar();
    if (!wirft) {
      // Use one branch order for camera and unit occlusion. Opposite orders can remove the entire crown.
      const close = smoothstep(mix(7, 1.9, voll), mix(16, 5, voll), length(cameraPosition.sub(iA.xyz).sub(vec3(0, sc.mul(7), 0))));
      // Gebüsch behält seinen Schatten. Die Nahgrenze der Kamera gilt
      // weiterhin nur für Baumkronen und das zugehörige Holz.
      const tree = step(kk, 5.999).mul(leaf0).toVar();
      const nah = max(close, smoothstep(0.15, 0.5, iB.z));
      const visibility = min(mix(float(1), nah, tree.add(bark)), floor(iB.y.mod(64)).mul(mix(float(-0.90 / 32), float(-0.74 / 32), smoothstep(0.55, 0.70, sc))).add(1)).toVar(); // Jungwuchs vor Truppen weicht fast ganz, grosse Kronen bleiben als Schleier
      show.mulAssign(mix(float(1), smoothstep(r.mul(0.7), r.mul(0.7).add(0.3), visibility), leaf0));
      vL.assign(visibility);
    }
    // Wuchsform je Exemplar leicht verzogen, um die Hochachse gedreht
    const wx = fract(sd.mul(13.7)).mul(0.18).add(0.91), wy = fract(sd.mul(29.3)).mul(0.12).add(0.94), st = vec3(wx, wy, wx).mul(sc).toVar(), c = cos(iA.w).toVar(), s = sin(iA.w).toVar(), rot = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), n0 = attribute('normal', 'vec3');
    if (!wirft) { const hinten = step(dot(rot(n0), cameraWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz), -0.35).mul(step(0.3, cameraWorldMatrix.mul(vec4(0, 0, 1, 0)).y)).mul(step(kahl, 0.01)).mul(step(0.001, length(uvo.zw))).mul(hull.oneMinus()).mul(leaf).mul(is(float(id), 1).add(is(float(id), 3)).add(is(float(id), 4))); show.mulAssign(hinten.oneMinus()); } // Bueschel auf der abgewandten Seite von Buche, Kiefer und Eiche verdeckt der Kern
    // Fallen: Drehung um den Fuss in Richtung iB.w. Volle Umlaeufe darin sind die Biegung des Schafts beim Fallen (Herd.sort)
    const kb = floor(iB.w.mul(1 / TAU).add(1e-4)).toVar(), wo = iB.w.sub(kb.mul(TAU)).toVar(), bieg = step(0.5, kb).mul(kb.sub(BIEG).div(BIEG)).toVar(), D = vec3(sin(wo), 0, cos(wo)).toVar(), cf = cos(iB.z).toVar(), sf = sin(iB.z).toVar(), tip = v => { const a = dot(v, D).toVar(), q = v.add(D.mul(a.mul(cf).add(v.y.mul(sf)).sub(a))).toVar(); return vec3(q.x, v.y.mul(cf).sub(a.mul(sf)), q.z); };
    if (!wirft) If(iB.z.greaterThan(0.15), () => { // Was fällt oder liegt, weicht nur dort, wo es der Kamera wirklich im Weg ist. Wo er die Äste abgeschlagen hat (ab 128), ist der Stamm kahl
      const da = mix(float(1), smoothstep(3.2, 7, length(cameraPosition.sub(iA.xyz).sub(tip(rot(positionGeometry.mul(st)))))), smoothstep(0.15, 0.5, iB.z)), astKahl = step(128, iB.y).mul(leaf0).mul(smoothstep(2.7, 2.1, positionGeometry.y.mul(sc)));
      show.mulAssign(mix(float(1), smoothstep(r.mul(0.7), r.mul(0.7).add(0.3), da), leaf0).mul(astKahl.oneMinus())); vL.mulAssign(da);
    });
    // The viewing cone tapers to the eye. Sun rays stay parallel in the shadow pass.
    // holz.xy controls wood thickness in the shadow, holz.z is the radius per unit of depth.
    const dick = float(1).toVar();
    if (wirft) vL.assign(1);
    If(licht[0].achse.w.add(licht[1].achse.w).greaterThan(0.001), () => { // meist ist keine offen, dann kostet das nichts
      const dreht = step(0.0001, abs(uvo.z).add(abs(uvo.w))).mul(hull.oneMinus()).toVar(), paar = dreht.mul(is(lay, LV.SPRUCE).add(is(lay, LV.LARCH))).toVar(), karte = dreht.sub(paar).toVar(), teil = rot(positionGeometry.mul(st)).toVar(), hier = iA.xyz.add(tip(teil)).add(cameraWorldMatrix.mul(vec4(uvo.z, uvo.w, 0, 0)).xyz.mul(sc.mul(paar))).toVar(), weite = mix(hull.mul(0.6), length(uvo.zw).mul(sc).mul(0.55), karte).toVar(), hoch = smoothstep(0.9, 2.0, teil.y), offen = float(1).toVar();
      for (const l of licht) {
        const axis = wirft ? U.sunDir : l.achse.xyz, q = hier.sub(l.ort.xyz).toVar(), depth = dot(q, axis).toVar(), front = max(depth, 0).toVar();
        const radius = wirft ? l.ort.w.add(0.6) : l.ort.w.sub(front.mul(l.holz.z));
        const distance = length(q.sub(axis.mul(front))).add(max(depth.negate(), 0)).sub(weite);
        const f = mix(float(1), smoothstep(radius, radius.add(wirft ? 1.3 : 0.9), distance), l.achse.w).toVar();
        if (wirft) {
          offen.mulAssign(f);
          dick.mulAssign(mix(mix(l.holz.x, l.holz.y, hoch), float(1), f));
        } else offen.assign(min(offen, f));
      }
      const foliage = step(kk, 6.999).mul(leaf0).toVar(), fade = smoothstep(r.mul(0.7), r.mul(0.7).add(0.3), offen);
      show.mulAssign(mix(float(1), fade, foliage.mul(karte)));
      if (wirft) vL.assign(mix(float(1), fade, foliage.mul(karte.oneMinus())));
      // Fade solid branches, needles and wood together using the existing pixel coverage mask.
      else vL.mulAssign(mix(float(1), offen, foliage.add(bark)));
    });
    if (!wirft) vL.assign(max(vL, stamm));
    const base = positionGeometry.add(n0.mul(vec3(1, uvo.w, 1)).mul(uvo.z).mul(hull));
    const shape = wirft ? base.sub(n0.mul(aux.z.mul(bark).mul(dick.oneMinus()))) : base;
    const p = rot(shape.mul(st)).mul(step(0.02, show)).toVar(), n = rot(n0).toVar();
    // Wind auf drei Ebenen aus derselben Boe wie im Gras: Der Schaft biegt sich als Ganzes, die Aeste wippen mit dem Abstand vom Schaft, das Laub zittert. Schaft und Ast haengen nur am Ort der Ecke, darum bleiben Holz und Laub beisammen
    const wd = normalize(U.wind.xy.add(1e-4)), w = U.wucht.z, t = U.time, wT = U.windT, ph = iA.x.mul(0.37).add(iA.z.mul(0.29)), g = gust(iA.xz).toVar(), boe = boeAus(g).toVar(), zug = boe.mul(U.wucht.x).toVar(), h = max(p.y, 0).toVar(), still = smoothstep(0.25, 0.19, iB.z).toVar(), nadel = is(float(id), 0).add(is(float(id), 5)).mul(leaf0).toVar();
    const rad = length(p.xz).toVar(), hoch0 = smoothstep(1.2, 3.5, h), takt = t.mul(1.05).add(wT.mul(0.55)).add(ph).add(p.x.mul(0.55)).add(p.z.mul(0.43)).add(h.mul(0.35)).toVar(), ast = sin(takt).mul(zug.mul(0.042).add(w.mul(0.015))).mul(rad).mul(hoch0).mul(still).toVar(), druck = rad.mul(zug).mul(hoch0).mul(still).mul(0.035);
    p.addAssign(vec3(wd.x, 0, wd.y).mul(ast.mul(nadel.mul(-0.7).add(1)).add(druck)).add(vec3(0, ast.mul(nadel.mul(1.1).add(0.55)).sub(druck.mul(nadel).mul(0.6)), 0)));
    const schwung = sin(t.mul(0.95).add(wT.mul(0.50)).add(ph)).toVar(), sway = h.mul(h).mul(0.0021).mul(boe.mul(U.wucht.y).mul(schwung.mul(0.55).add(1.35)).add(w.mul(schwung.mul(0.20).add(0.20)))).mul(still).add(max(aux.z.sub(0.95), 0).mul(leaf0).mul(step(kk, 5.999)).mul(sin(takt.mul(1.3)).mul(0.07).mul(w).add(zug.mul(0.16))).mul(still)), small = step(LV.FERN - 0.5, lay).mul(step(lay, LV.REED + 0.5)).add(is(lay, LV.HERB)), fl = aux.z.mul(leaf0).mul(mix(zug.mul(0.030).add(w.mul(0.012)), w.mul(0.085), small)).mul(still), f1 = t.mul(2.7).add(r.mul(41)).add(ph.mul(3));
    p.addAssign(vec3(wd.x, 0, wd.y).mul(sway.add(small.mul(aux.z).mul(g.add(0.7)).mul(0.05).mul(w))).add(vec3(sin(f1), sin(f1.mul(1.31).add(1.7)).mul(0.7), sin(f1.mul(0.83).add(0.6))).mul(fl)));
    p.addAssign(D.mul(bieg.mul(h).mul(h).mul(0.022))); p.assign(tip(p)); n.assign(tip(n));
    // Laubkarten zur Kamera drehen; Zweigkarten zeigen von der Kronenmitte weg
    const Rt = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz.toVar(), Up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz.toVar(), Zc = cameraWorldMatrix.mul(vec4(0, 0, 1, 0)).xyz, o = uvo.zw.mul(hull.oneMinus()).toVar(), size = length(o).toVar(), d2 = normalize(vec2(dot(n, Rt), dot(n, Up)).add(vec2(0.001, 0.002))).toVar();
    const grow = show.mul(0.5).add(0.5).mul(step(0.02, show)).mul(leaf.mul(dec).mul(smoothstep(0.35, 0.9, kahl)).mul(-0.55).add(1)); // im Spaetherbst bleiben von den letzten Buescheln nur kleine Reste, keine Kugeln neben den Aesten
    const oo = mix(o, vec2(o.x.mul(d2.y).add(o.y.mul(d2.x)), o.y.mul(d2.y).sub(o.x.mul(d2.x))), twig).mul(grow).mul(sc).toVar(), bill = step(0.001, size).toVar();
    p.addAssign(Rt.mul(oo.x).add(Up.mul(oo.y)).add(Zc.mul(size.mul(sc).mul(0.35)))); n.assign(normalize(n.add(Rt.mul(o.x).add(Up.mul(o.y)).div(max(size, 0.001)).mul(bill).mul(0.62)))); n.assign(normalize(mix(n, vec3(0, 1, 0), twig.mul(0.55))));
    // Farbe: zwei Toene je Art, Herbst von Karte zu Karte versetzt
    const mv = fract(sd.mul(7.31)).mul(0.65).add(r.mul(0.35)), A = mix(CA[0].element(id).rgb, CA[1].element(id).rgb, mv), Au = mix(mix(CA[2].element(id).rgb, CA[3].element(id).rgb, smoothstep(0.12, 0.88, fract(sd.mul(3.77))).mul(0.8).add(r.mul(0.2))), vec3(0.240, 0.052, 0.030), kirsche.mul(0.70)), spaet = fract(sd.mul(5.13)).toVar();
    const am = smoothstep(0, 0.42, SEASON.autumn.mul(1.34).add(SEASON.bare.mul(0.9)).sub(spaet.mul(spaet).mul(1.22)).sub(r.mul(0.38))); // jeder siebte Baum bleibt lange gruen und faerbt sich Bueschel fuer Bueschel
    const lc = mix(mix(A, CA[4].element(id).rgb, SEASON.spring.mul(r.mul(0.25).add(0.75))).mul(SEASON.spring.mul(0.14).add(1)), Au, am).mul(SEASON.tint).mul(col).toVar();
    lc.assign(mix(lc, mix(vec3(0.66, 0.60, 0.38), vec3(0.62, 0.45, 0.31), step(0.72, fract(sd.mul(331)))).mul(col), SEASON.bluete.mul(blueht).mul(smoothstep(0.14, 0.24, r))));
    if (!wirft) {
      // Kein Baum wie der andere: Helligkeit und Stich je Exemplar. Jedes Bueschel ist oben hell und unten dunkel, das gibt der Krone Tiefe. In der Boe zeigt das Laub seine helle Unterseite: So laeuft sie sichtbar durch den Wald
      const holzig = step(kk, 6.999).mul(leaf).toVar(), eigen = mix(vec3(0.82, 0.90, 0.95), vec3(1.15, 1.06, 0.90), fract(sd.mul(17.3))).mul(fract(sd.mul(41.7)).mul(0.24).add(0.87)), welle = boe.mul(U.wucht.w).mul(nadel.mul(-0.14).add(0.33)).add(0.92);
      lc.mulAssign(mix(vec3(1), eigen.mul(welle).mul(o.y.div(max(size, 0.001)).mul(bill).mul(is(float(id), 2).mul(-0.24).add(0.38)).add(1)), holzig));
      // Gegenlicht: duennes Laub laesst die Sonne durch, am staerksten aussen und oben
      const blick = normalize(p.add(iA.xyz).sub(cameraPosition)), durch = smoothstep(0.0, 0.85, dot(blick, U.sunDir)).mul(holzig).mul(aux.y).mul(aux.y).mul(nadel.mul(-0.45).add(1)); n.assign(normalize(n.add(U.sunDir.mul(durch.mul(1.5)))));
    }
    vC.assign(mix(col, lc, leaf));
    if (!wirft) vD.assign(hazeAt(p.add(iA.xyz))); vW.assign(vec2(cloudShadow(p.add(iA.xyz)), texture(noiseTex, p.add(iA.xyz).xz.mul(0.23)).g)); vN.assign(n); vT.assign(vec4(uvo.xy, lay, aux.y)); vF.assign(vec4(leaf, show, twig, bill.sub(hull))); return p.add(iA.xyz);
  })();
  m.positionNode = ort(false); m.castShadowPositionNode = ort(true);
  const cover = (uvp, lay, frei = float(1)) => { const tx = T.sample(uvp).depth(lay).toVar(), a = dFdx(uvp).mul(256), b = dFdy(uvp).mul(256), lod = log2(max(max(dot(a, a), dot(b, b)), 1)).mul(0.5).toVar(); return [tx, tx.a.mul(lod.mul(0.26).add(1)).mul(vF.y.mul(0.65).add(0.35)).max(step(vF.w, -0.5)).mul(frei), lod]; };
  m.colorNode = Fn(() => {
    const [tx, a, lod] = cover(vT.xy, floor(vT.z.add(0.5)).toInt()), veil = opaque ? float(0) : vF.z.mul(smoothstep(0.6, 2.2, lod)).toVar(), al = opaque ? float(1) : mix(smoothstep(0.42, fwidth(a).max(0.02).add(0.42), a), clamp(tx.a.mul(1.35), 0, 0.85), veil).toVar();
    if (!opaque) { al.lessThanEqual(mix(float(0.01), korn(), grob.mul(veil))).discard(); al.assign(mix(al, float(1), grob.mul(veil))); grob.greaterThan(0.5).and(vL.lessThan(korn())).discard(); al.mulAssign(mix(vL, float(1), grob)); } // kahles Geaest wird aus der Ferne zum lichten Schleier
    const N = normalize(vN.add(vec3(0, 1e-4, 0))).toVar(), c = clamp(vC, 0, 1.2).mul(tx.rgb.mul(2)).mul(mix(float(1), smoothstep(0.1, 0.8, tx.a).mul(0.45).add(0.55), step(vF.w, -0.5))).mul(mix(float(1), vT.w, vF.x.mul(-0.30).add(0.62))).mul(vF.x.mul(-0.10).add(1)).toVar(), nz = float(vW.y).toVar(); If(vF.x.lessThan(0.5), () => { nz.assign(texture(noiseTex, positionWorld.xz.mul(0.23)).level(0).g); }); // Wolkenschatten und Fleckung kommen beim Laub aus der Ecke, nur Stein und Holz brauchen sie je Bildpunkt
    // Moos auf Steinen und Totholz, Naesse, Schnee
    If(vF.x.lessThan(0.5), () => { c.assign(mix(c, vec3(0.085, 0.125, 0.030), smoothstep(0.60, 0.85, N.y.add(nz.sub(0.5).mul(0.7))).mul(is(vT.z, LV.ROCK)).mul(smoothstep(0.70, 0.85, vC.g.div(max(vC.r, 0.001)))).mul(0.45))); });
    c.mulAssign(mix(float(1), float(0.74), U.wet.mul(U.snow.oneMinus())));
    If(U.snow.greaterThan(0.001), () => { const sn = smoothstep(0.30, 0.72, N.y.add(nz.sub(0.5).mul(0.62)).add(tx.g.sub(0.45).mul(mix(float(0.1), float(0.9), vF.x.mul(abs(vF.w).oneMinus()))))).mul(smoothstep(0.0, 0.55, U.snow.mul(1.2).sub(nz.mul(0.35)))).mul(mix(float(1), mix(float(0.52), float(0.16), veil), vF.z)).mul(mix(float(1), float(0.22), step(vF.w, -0.5))).mul(mix(float(1), smoothstep(0.95, 0.35, abs(vT.y.sub(0.5)).mul(1.3).add(tx.g.mul(-0.7)).add(0.55)), vF.x.mul(abs(vF.w).oneMinus()))); c.assign(mix(c, SNOW_COL.mul(mix(float(0.86), float(1), clamp(vT.w, 0, 1))), clamp(sn, 0, 1).mul(0.94))); });
    return vec4(clamp(c, 0, 1), al); // Klemmen: an Dreieckskanten rechnet MSAA Werte ueber den Rand hinaus
  })();
  if (!opaque) m.maskShadowNode = Fn(() => { const [tx, a] = cover(vT.xy, floor(vT.z.add(0.5)).toInt(), vL); return mix(a.sub(0.45), tx.a.mul(1.2).sub(korn()), vF.z).greaterThan(0); })();
  m.normalNode = transformNormalByViewMatrix(normalize(vN), cameraViewMatrix); m.aoNode = mix(clamp(vT.w, 0, 1), clamp(vT.w, 0, 1).mul(0.62).add(0.38).mul(2.3), vF.x); // Laub laesst Licht durch: die Schattenseite einer Krone bekommt mehr Himmelslicht als ein fester Koerper, sonst laeuft sie schwarz zu
 
  m.receivedShadowPositionNode = positionWorld.add(U.sunDir.mul(vF.x.mul(1.2))); m.receivedShadowNode = Fn(([sh]) => sh.mul(vW.x)); m.fog = false; m.outputNode = vec4(mix(output.rgb, vD.rgb, vD.w), output.a); return m; // Dunst je Ecke statt je Bildpunkt
}

// ---------- Instanzverwaltung: eine Liste fuer alles, sortiert nach Entfernung in Netze ----------
const STRIDE = 8, _pm = new THREE.Matrix4(), _fr = new THREE.Frustum();
class Herd {
  // defs: [{ name, forms, formen = auch die ferne Stufe unterscheidet die Formen, far: Grenze nah/mittel, end: Grenze mittel/fern, max: Sichtweite, r: Halbmesser, h: Hoehe, lods, shadow: Stufen mit Schatten }]
  constructor(group, mat, defs, opaqueMat = mat) { this.group = group; this.mat = mat; this.opaqueMat = opaqueMat; this.defs = defs; this.n = 0; this.free = []; this.cap = 0; this._grow(4096); this.bins = defs.map(d => Array.from({ length: d.lods }, (_, l) => Array.from({ length: l === 2 || (l === 1 && !d.tree && !d.formen) ? 1 : d.forms }, (_, f) => this._bin(d, l, f)))); this.force = -1; this.stat = { shown: 0 }; }
  _grow(c) { const f = (k, T) => { const a = new T(c); if (this[k]) a.set(this[k]); this[k] = a; }; for (const k of ['x', 'y', 'z', 'yaw', 'sc', 'seed', 'fall', 'dir', 'fein', 'licht', 'ziel', 'bieg']) f(k, Float32Array); f('def', Int8Array); f('form', Uint8Array); f('stufe', Uint8Array); f('axt', Uint8Array); this.cap = c; }
  _bin(d, l, f) {
    const p = new Plant(d.seed + f * 101 + l * (d.lodSeed ?? 7));
    d.make(p, l, f);
    // Only the spruce sapling uses the tree crown fade. Its trunk must follow the needles.
    const treeFade = d.tree || (d.name === 'jungwuchs' && f === 1);
    if (treeFade) for (let i = 3; i < p.A.length; i += 4) if (p.A[i] < 0) p.A[i] = TREE_WOOD;
    const g = p.geo(); g.instanceCount = 0; const m = new THREE.Mesh(g, d.opaque ? this.opaqueMat : this.mat); m.name = d.name + f + '_' + l; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.receiveShadow = true; m.castShadow = l < d.shadow; m.renderOrder = d.opaque ? -2 : l - 3; this.group.add(m); const b = { mesh: m, geo: g, tris: g.index.count / 3, n: 0, prevN: 0, cap: 0, a: null, buf: null, _range: null }; this._room(b, 64); return b; }
  _room(b, n) { // groesserer Puffer: neue Geometrie-Huelle, damit der Renderer den Wechsel sicher bemerkt
    const a = new Float32Array(n * STRIDE); if (b.a) { a.set(b.a); const g = new THREE.InstancedBufferGeometry(); g.setIndex(b.geo.index); for (const k of ['position', 'normal', 'uvo', 'aux', 'color']) g.setAttribute(k, b.geo.attributes[k]); b.mesh.geometry = b.geo = g; } b.a = a; b.cap = n; b.buf = new THREE.InstancedInterleavedBuffer(a, STRIDE, 1); b.buf.setUsage(THREE.DynamicDrawUsage); b._range ||= { start: 0, count: 0 }; b.buf.updateRanges = [b._range]; b.buf.clearUpdateRanges = () => {}; b.geo.setAttribute('iA', new THREE.InterleavedBufferAttribute(b.buf, 4, 0)); b.geo.setAttribute('iB', new THREE.InterleavedBufferAttribute(b.buf, 4, 4)); }
  add(def, form, x, y, z, yaw, sc, seed) { const i = this.free.length ? this.free.pop() : this.n++; if (i >= this.cap) this._grow(this.cap * 2); this.x[i] = x; this.y[i] = y; this.z[i] = z; this.yaw[i] = yaw; this.sc[i] = sc; this.seed[i] = Math.min(0.999, seed % 1); this.fall[i] = 0; this.dir[i] = 0; this.fein[i] = 1; this.licht[i] = this.ziel[i] = this.bieg[i] = this.stufe[i] = this.axt[i] = 0; this.def[i] = def; this.form[i] = form % this.defs[def].forms; return i; }
  kill(i) { this.def[i] = -1; this.free.push(i); }
  sort(cam, q) { // q = Faktor auf die Stufengrenzen; fein[i] = Faktor auf das Quadrat der Entfernung (Bestandesinneres wird frueher grob)
    const S = U.sunDir.value, wurf = Math.min(2.6, 1 / Math.max(0.05, S.y)), wx = -S.x * wurf, wz = -S.z * wurf; // Schattenwurf je Einheit Hoehe
    const F = _fr.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth).planes, e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], { x, y, z, def, form, sc, defs, bins } = this;
    const ord = this._ord ||= new Array(5); ord[0] = F[0]; ord[1] = F[1]; ord[2] = F[2]; ord[3] = F[3]; ord[4] = F[5] || F[0];
    const N = defs.length, lim = this._lim && this._lim.length === N * 3 ? this._lim : (this._lim = new Float64Array(N * 3)), B = 64, cnt = this._cnt ||= new Int32Array(B + 1); cnt.fill(0);
    let far = 0, m = 0; for (let k = 0; k < N; k++) { const d = defs[k], o = k * 3, f = d.far * q, en = d.end * q, mx = d.max * q; lim[o] = f * f; lim[o + 1] = en * en; lim[o + 2] = mx * mx; if (lim[o + 2] > far) far = lim[o + 2]; } far = B / Math.sqrt(far); if (!this.vi || this.vi.length < this.n) { this.vi = new Int32Array(this.cap); this.vb = new Uint8Array(this.cap); this.vg = new Uint8Array(this.cap); this.vo = new Int32Array(this.cap); } const { vi, vb, vg, vo } = this;
    for (const d of bins) for (const l of d) for (const b of l) b.n = 0;
    for (let i = 0; i < this.n; i++) { // sichten
      const k = def[i]; if (k < 0 || sc[i] <= 0.002) continue; const dx = x[i] - cx, dy = y[i] - cy, dz = z[i] - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > lim[k * 3 + 2]) continue; const D = defs[k], r = this.fall[i] > 0.2 ? D.r * 2 : D.r, py = y[i] + D.h * 0.5, sx = D.tree ? wx * D.h : 0, sz = D.tree ? wz * D.h : 0; let out = false, bild = true;
      for (let j = 0; j < 5; j++) { const p = ord[j], n = p.normal; if (n.x * x[i] + n.y * py + n.z * z[i] + p.constant < -r) { bild = false; if (n.x * (x[i] + sx) + n.y * y[i] + n.z * (z[i] + sz) + p.constant < -r) { out = true; break; } } } if (out) continue; const b = Math.min(B - 1, (Math.sqrt(d2) * far) | 0); vi[m] = i; vg[m] = bild ? 0 : 1; vb[m++] = b; cnt[b + 1]++;
    }
    for (let i = 0; i < B; i++) cnt[i + 1] += cnt[i]; for (let j = 0; j < m; j++) vo[cnt[vb[j]]++] = j; // vorn zuerst: Verdecktes faellt frueh weg
    for (let j = 0; j < m; j++) {
      const v = vo[j], i = vi[v], k = def[i], ko = k * 3, dx = x[i] - cx, dy = y[i] - cy, dz = z[i] - cz, d2 = (dx * dx + dy * dy + dz * dz) * this.fein[i], D = defs[k]; const alt = this.stufe[i]; let l = d2 < lim[ko] * (alt > 0 ? 0.88 : 1) ? 0 : d2 < lim[ko + 1] * (alt > 1 ? 0.88 : 1) ? 1 : 2; /* zurueck erst etwas naeher: an der Grenze flackert nichts */ if (vg[v]) l = Math.max(l, 1); else this.stufe[i] = l; if (this.force >= 0) l = this.force; if (l >= D.lods) l = D.lods - 1;
      const Q = bins[k][l], b = Q[form[i] % Q.length]; if (b.n >= b.cap) this._room(b, b.cap * 2); const o = b.n++ * STRIDE, a = b.a; a[o] = x[i]; a[o + 1] = y[i]; a[o + 2] = z[i]; a[o + 3] = this.yaw[i]; a[o + 4] = sc[i]; a[o + 5] = this.seed[i] + Math.round(this.licht[i] * 32) + 64 * this.axt[i]; a[o + 6] = this.fall[i]; a[o + 7] = Math.min(this.dir[i] - TAU * Math.floor(this.dir[i] / TAU), TAU * 0.9998) + (this.bieg[i] ? TAU * cl(Math.round(BIEG + this.bieg[i] * BIEG), 1, 2 * BIEG - 1) : 0);
    }
    for (const d of bins) for (const l of d) for (const b of l) { if (b.n === 0 && b.prevN === 0) continue; b.prevN = b.n; b.geo.instanceCount = b.n; b.mesh.visible = b.n > 0; if (b.n) { b._range.start = 0; b._range.count = b.n * STRIDE; b.buf.needsUpdate = true; } } this.stat.shown = m;
  }
  dispose() { for (const d of this.bins) for (const l of d) for (const b of l) { this.group.remove(b.mesh); b.geo.dispose(); } }
}

// ---------- Gras und Blumen: ein mitwanderndes Raster um den Blickpunkt, Lage und Farbe rechnet der Vertex-Shader aus den Bodendaten ----------
// Gezeichnet wird in Flecken zu FELD x FELD Zellen und nur, was im Bild liegt und bewachsen sein kann. Einzelne Bueschel als Instanzen kosteten allein fuers Durchreichen der 830.000 Ecken fast eine Millisekunde
const FELD = 5;
const cellSeed = c => uint(c.x.add(9000)).mul(uint(7919)).add(uint(c.y.add(9000)).mul(uint(104729)));
class Meadow {
  constructor(group, L) {
    this.group = group; this.L = L; this.focus = uniform(new THREE.Vector2()); this.dense = uniform(1); this.vis = uniform(1); this.rings = [];
  }
  setQuality(d) { // d = Dichte 0..1,4
    for (const r of this.rings) { this.group.remove(r.mesh); r.mesh.geometry.dispose(); r.mesh.material.dispose(); } this.rings = []; if (d <= 0) return;
    this._ring(0, 0.36 / Math.sqrt(d), 22, 0, 6, 1); this._ring(1, 0.62 / Math.sqrt(d), 46, 19, 5, 1.4); this._ring(2, 0.60 / Math.sqrt(Math.min(d, 1)), 31, 0, 0, 1);
  }
  _ring(id, s, R, inner, blades, big) {
    const G = Math.ceil(R * 2 / s), g = new THREE.InstancedBufferGeometry(), RR = new RNG(77 + id), P = [], A = []; // P = seitlich, Hoehe, vor; A = Halm-Zufall, Spitze 0/1, Art
    if (blades) for (let b = 0; b < blades; b++) { const a = b * 2.4 + RR.range(-0.4, 0.4), q = RR.range(0.02, 0.17) * big, bx = Math.cos(a) * q, bz = Math.sin(a) * q, w = RR.range(0.020, 0.032) * big * (id ? 1.35 : 1), l = RR.range(0.05, 0.16) * big, h = RR.range(0.62, 1.1), px = -Math.sin(a) * w, pz = Math.cos(a) * w, r = RR.next(); P.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + Math.cos(a) * l, h, bz + Math.sin(a) * l); A.push(r, 0, 0, r, 0, 0, r, 1, 0); }
    else { P.push(-0.009, 0, 0, 0.009, 0, 0, 0, 0.93, 0); A.push(0, 0, 0, 0, 0, 0, 0, 0.6, 0); for (let j = 0; j < 5; j++) { const a = j * TAU / 5, r = 0.075; P.push(0, 0.93, 0, Math.cos(a + 0.52) * r, 0.98, Math.sin(a + 0.52) * r, Math.cos(a - 0.52) * r, 0.98, Math.sin(a - 0.52) * r); for (let q = 0; q < 3; q++) A.push(0, 1, 1); } P.push(-0.026, 0.985, -0.015, 0, 0.985, 0.03, 0.026, 0.985, -0.015); for (let q = 0; q < 3; q++) A.push(0, 1, 2); } // Stiel, fuenf Bluetenblaetter, Mitte
    const n = P.length / 3, Z = FELD * FELD, pos = new Float32Array(n * Z * 3), halm = new Float32Array(n * Z * 3), zelle = new Float32Array(n * Z * 2); for (let c = 0; c < Z; c++) { pos.set(P, c * n * 3); halm.set(A, c * n * 3); for (let i = 0; i < n; i++) { zelle[(c * n + i) * 2] = c % FELD; zelle[(c * n + i) * 2 + 1] = (c / FELD) | 0; } }
    const max = (Math.ceil(G / FELD) + 1) ** 2, ort = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('halm', new THREE.BufferAttribute(halm, 3)); g.setAttribute('zelle', new THREE.BufferAttribute(zelle, 2)); g.setAttribute('fleck', ort); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, this._material(id, s, R, inner, !blades)); mesh.name = ['GrasNah', 'GrasFern', 'Blumen'][id]; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.group.add(mesh); const r = { mesh, s, G, id, R, inner, geo: g, ort, stand: new Float64Array(19) }; mesh.onBeforeRender = (_, __, kamera) => this._sichten(r, kamera); this.rings.push(r);
  }
  _material(id, s, R, inner, flower) {
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, metalness: 0, roughness: 0.96 }), K = this.L.nodes, avg = groundTex().userData.avg, V = k => vec3(avg[k].x, avg[k].y, avg[k].z), vC = varyingProperty('vec3', 'grF'), vN = varyingProperty('vec3', 'grN'), vD = varyingProperty('vec4', 'grD'), vW = varyingProperty('float', 'grW'), pN = property('vec3', 'grasNormal'), lo = -this.L.M + 1, hi = this.L.E - this.L.M - 1; m.contextNode = EINE_PROBE;
    m.positionNode = Fn(() => {
      const cell = attribute('fleck', 'vec2').add(attribute('zelle', 'vec2')).toVar(), sd = cellSeed(cell).toVar(), h1 = hash(sd), h2 = hash(sd.add(uint(1))), h3 = hash(sd.add(uint(2))).toVar(), h4 = hash(sd.add(uint(3))).toVar(), h5 = hash(sd.add(uint(4))).toVar();
      const p = cell.add(0.5).add(vec2(h1, h2).sub(0.5).mul(0.94)).mul(s).toVar(), d = length(p.sub(this.focus)).toVar(), out = vec3(0, -90, 0).toVar(), hal = attribute('halm', 'vec3');
      const edge = smoothstep(R, R * 0.70, d.add(h3.mul(R * 0.10))).mul(inner ? smoothstep(inner - 3, inner + 1, d) : float(1)).mul(this.vis).toVar();
      If(edge.greaterThan(0.02).and(p.x.greaterThan(lo)).and(p.y.greaterThan(lo)).and(p.x.lessThan(hi)).and(p.y.lessThan(hi)), () => {
        const wear = K.wear(p).toVar(), kind = K.kind(p).toVar(), geo = K.geo(p).toVar(), n1 = texture(noiseTex, p.mul(0.066)).toVar(), n2 = texture(noiseTex, p.mul(0.066).add(vec2(0.37, 0.71))).toVar(), vg = K.veg(p.add(vec2(n1.r.sub(0.5), n2.r.sub(0.5)).mul(5))).toVar();
        const lay = kind.r.mul(255).add(0.5).floor().toVar(), moor = step(abs(lay.sub(GT.MARSH)), 0.5).toVar(), fam = max(step(lay, 0.5), moor), vm = smoothstep(vec4(0.22, 0.22, 0.22, 0.30), vec4(0.78, 0.78, 0.78, 0.52), vg.add(vec4(n1.g, n2.g, n1.g, n2.g).sub(0.5).mul(0.55)).add(vec4(n2.r, n1.r, n2.r, n1.r).sub(0.5).mul(0.5))).toVar(); vm.y.mulAssign(SEASON.spring.mul(-0.5).add(1));
        const trail = max(wear.r, wear.g.mul(0.66)).add(n1.r.sub(0.5).mul(0.2)).mul(smoothstep(0.015, 0.09, max(wear.r, wear.g))), slope = length(geo.gb), y = K.height(p).toVar(), dry = y.sub(WATER_Y + 0.07);
        const want = wear.b.mul(1.25).mul(fam).mul(smoothstep(0.36, 0.10, trail)).mul(vm.w.oneMinus()).mul(smoothstep(1.0, 0.7, slope)).mul(K.fest(p, kind.g)).mul(smoothstep(0, 0.12, dry)).mul(vm.z.mul(-0.55).add(1)).mul(smoothstep(0.75, 0.25, U.snow)).mul(SEASON.streu.mul(smoothstep(0.05, 0.4, wear.a)).mul(-0.8).add(1)).toVar(); // unter dem Laub steht kaum ein Halm
        let size, clr, tipc;
        if (flower) { // Blumen in Tuffs: Art und Farbe nach Rauschen, nur in warmer Zeit
          const patch = texture(noiseTex, p.mul(0.041).add(0.27)).r, sort = texture(noiseTex, p.mul(0.027).add(0.61)).g.mul(0.75).add(h4.mul(0.36)).toVar(); want.mulAssign(vm.x.mul(0.62).add(0.24)).mulAssign(smoothstep(0.42, 0.64, patch).mul(0.88).add(0.04)); want.mulAssign(max(SEASON.autumn.mul(1.4), SEASON.bare.mul(2)).oneMinus().max(0)).mulAssign(vm.z.oneMinus());
          want.mulAssign(SEASON.bluete.mul(smoothstep(0.53, 0.60, patch)).mul(5).add(1).div(3)); size = vec2(mix(float(0.38), float(0.62), h5).mul(SEASON.bluete.mul(0.45).add(1)), mix(float(0.18), float(0.32), h3)); tipc = mix(vec3(0.584, 0.456, 0.084), vec3(0.687, 0.658, 0.521), step(0.52, sort)); clr = vec3(0.075, 0.105, 0.030);
        } else {
          const g = mix(mix(mix(V(GT.GRASS), V(GT.MEADOW), vm.x), V(GT.DRY), vm.y), V(GT.FOREST).mul(vec3(1.0, 1.15, 0.8)), vm.z).toVar(); g.assign(mix(g, vec3(0.098, 0.110, 0.036), moor)); g.assign(meadowTintWither(g, p, y)); g.mulAssign(boeBei(p).sub(MITTEL).mul(0.15).mul(U.wucht.w).add(1)).mulAssign(mix(vec3(1), vec3(0.62, 0.60, 0.52), wear.a.mul(0.8))); g.mulAssign(mix(float(1), float(0.80), U.wet));
          size = vec2(1, mix(float(0.17), float(0.31), h3).mul(big(id)).mul(vm.x.mul(0.30).add(vm.y.mul(0.12)).add(moor.mul(0.7)).add(0.88)).mul(smoothstep(0.30, 0.05, trail).mul(0.6).add(0.4))); clr = g.mul(0.70); tipc = mix(g.mul(mix(float(1.30), float(1.75), h5)), g.mul(1.45).add(vec3(0.110, 0.078, 0.030)), step(0.86, h4.mul(0.6).add(hal.x.mul(0.4))));
        }
        If(want.mul(this.dense).greaterThan(h4), () => {
          const an = h5.mul(6.283), c = cos(an), sn = sin(an), gr = edge.mul(smoothstep(0, 0.35, want.sub(h4)).mul(0.5).add(0.5)).toVar(), q = positionGeometry, hy = q.y.mul(size.y).mul(gr).toVar(), wb = boeBei(p).toVar(), wv = wb.mul(0.42).mul(U.wucht.x).add(sin(U.time.mul(2.3).add(p.x.mul(0.9)).add(p.y.mul(0.7)).add(hal.x.mul(4))).mul(wb.mul(0.17).add(0.08)).add(0.10).mul(U.wucht.z)).mul(q.y.mul(q.y)).mul(0.11), wd = normalize(U.wind.xy.add(1e-4));
          out.assign(vec3(p.x.add(q.x.mul(c).add(q.z.mul(sn)).mul(size.x).mul(gr)).add(wd.x.mul(wv).mul(gr)), y.add(hy).sub(0.015), p.y.add(q.z.mul(c).sub(q.x.mul(sn)).mul(size.x).mul(gr)).add(wd.y.mul(wv).mul(gr))));
          vC.assign(mix(clr, flower ? mix(tipc, vec3(0.50, 0.37, 0.07), step(1.5, hal.z)) : tipc, flower ? step(0.9, hal.y) : hal.y)); vC.assign(mix(vC, SNOW_COL, smoothstep(0.05, 0.6, U.snow).mul(hal.y.mul(0.5).add(0.35))));
          vN.assign(normalize(vec3(geo.g.negate(), 1, geo.b.negate()).add(vec3(q.x.mul(c).add(q.z.mul(sn)), 0, q.z.mul(c).sub(q.x.mul(sn))).mul(1.1)))); const fuss = vec3(p.x, y, p.y); vD.assign(hazeAt(fuss)); vW.assign(cloudShadow(fuss)); // Dunst und Wolkenschatten einmal je Halm
        });
      });
      return out;
    })();
    m.colorNode = Fn(() => { pN.assign(normalize(vN)); return vec4(clamp(vC, 0, 1), 1); })(); mattlicht(m, { N: pN, rau: float(0.96) }); m.receivedShadowNode = Fn(([sh]) => sh.mul(vW)); m.userData.dunst = () => vD; return m;
  }
  update(v) { this.focus.value.set(v.x, v.z); const k = 1 - smooth(62, 84, v.dist); this.vis.value = k; if (this._ver !== this.L.version) { this._ver = this.L.version; this._gruen(); }
    const kahl = U.snow.value >= 0.75, blueht = SEASON.autumn.value * 1.4 < 1 && SEASON.bare.value * 2 < 1; for (const r of this.rings) r.mesh.visible = k > 0.02 && !kahl && (r.id < 2 || (v.dist <= 60 && blueht)); } // unter geschlossener Schneedecke zeigt der Shader ohnehin keinen Halm
  _gruen() { // je Kachel: Kann hier ueberhaupt etwas wachsen? Dieselben Bedingungen wie im Shader, aber grosszuegig
    const { E, kQ, wQ, h, C } = this.L, g = this.gruen ||= new Uint8Array(E * E); for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { const o = j * E + i, k = o * 4, p = j * C + i; g[o] = (kQ[k] === GT.GRASS || kQ[k] === GT.MARSH) && wQ[k + 2] > 0 && kQ[k + 1] < 200 && Math.max(h[p], h[p + 1], h[p + C], h[p + C + 1]) > WATER_Y + 0.07 ? 1 : 0; }
  }
  // Flecken sammeln, die diese Kamera sieht: Ring, Bildausschnitt, Bewuchs. Laeuft vor jedem Zeichnen und kehrt gleich um, wenn sich nichts bewegt hat
  _sichten(r, cam) {
    const v = this.focus.value, S = r.stand, e = _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; let neu = false; for (let i = 0; i < 19; i++) { const q = i < 16 ? e[i] : i === 16 ? v.x : i === 17 ? v.y : this._ver; if (S[i] !== q) { S[i] = q; neu = true; } } if (!neu) return;
    const { s, G, R, inner, ort, geo } = r, { E, M } = this.L, w = FELD * s, rand = 0.7072 * w + 0.5, a = ort.array, F = _fr.setFromProjectionMatrix(_pm, cam.coordinateSystem, cam.reversedDepth).planes, x0 = Math.floor((v.x / s - G / 2) / FELD), z0 = Math.floor((v.y / s - G / 2) / FELD), n = Math.ceil(G / FELD) + 1, g = this.gruen; let m = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const X = (x0 + i) * w, Z = (z0 + j) * w, x = X + w / 2, z = Z + w / 2, d = Math.hypot(x - v.x, z - v.y); if (d - rand > R || (inner && d + rand < inner - 3)) continue;
      const u0 = Math.floor(X + M - 0.5), v0 = Math.floor(Z + M - 0.5), u1 = Math.floor(X + w + M + 0.5), v1 = Math.floor(Z + w + M + 0.5); let hat = 0; for (let b = Math.max(0, v0); b <= v1 && b < E && !hat; b++) for (let c = Math.max(0, u0); c <= u1 && c < E; c++) if (g[b * E + c]) { hat = 1; break; } if (!hat) continue;
      const y = this.L.heightAt(x, z), q = rand * 1.5 + 0.5; let out = false; for (const p of F) { const N = p.normal; if (N.x * x + N.y * y + N.z * z + p.constant < -q) { out = true; break; } } if (out) continue;
      a[m * 2] = (x0 + i) * FELD; a[m * 2 + 1] = (z0 + j) * FELD; m++;
    }
    geo.instanceCount = m; if (m) { ort.clearUpdateRanges(); ort.addUpdateRange(0, m * 2); ort.needsUpdate = true; }
  }
}
const big = id => (id ? 1.12 : 1);

// ---------- Ansicht ----------
const Q = { low: [0.25, 0.55], medium: [0.55, 0.8], high: [1, 1], ultra: [1.35, 1.35] };
const LEBEND = [3, 3, 2, 2, 3, 2], TREE_FORMS = [4, 3, 2, 2, 4, 2], TREE_H = [13, 10, 10, 11.5, 9.4, 12.4], KRONE = [2.3, 3.4, 2.1, 2.8, 4.2, 2.0]; // Hoehe und Kronenradius je Art bei Groesse 1
const DEFS = [
  ...TREES.map((name, k) => ({ name, tree: true, make: TREE[name], seed: 1000 + k * 331, forms: TREE_FORMS[k], lods: 3, far: 25, end: 60, max: 420, r: 8, h: TREE_H[k], shadow: 2 })),
  { name: 'stump', make: SMALL.stump, seed: 11, forms: 1, lods: 2, far: 30, end: 90, max: 90, r: 1, h: 0.3, shadow: 1 },
  { name: 'bush', make: SMALL.bush, seed: 23, forms: 3, lods: 2, far: 36, end: 150, max: 150, r: 2.2, h: 1, shadow: 2 },
  { name: 'fern', make: SMALL.fern, seed: 37, forms: 1, lods: 2, far: 34, end: 80, max: 80, r: 1, h: 0.4, shadow: 0 },
  { name: 'boulder', opaque: true, make: SMALL.boulder, seed: 41, forms: 3, lods: 2, far: 40, end: 150, max: 150, r: 1.8, h: 0.6, shadow: 2 },
  { name: 'block', opaque: true, make: SMALL.block, seed: 53, forms: 3, lods: 2, far: 52, end: 220, max: 220, r: 1.6, h: 0.5, shadow: 2 },
  { name: 'ore', opaque: true, make: SMALL.ore, seed: 67, forms: 2, lods: 2, far: 60, end: 220, max: 220, r: 1.6, h: 0.5, shadow: 2 },
  { name: 'reed', make: SMALL.reed, seed: 71, lodSeed: 0, forms: 3, formen: true, lods: 2, far: 40, end: 120, max: 120, r: 1.6, h: 1, shadow: 1 },
  { name: 'lily', make: SMALL.lily, seed: 83, forms: 2, lods: 2, far: 36, end: 95, max: 95, r: 1, h: 0.1, shadow: 0 },
  { name: 'log', make: SMALL.log, seed: 97, forms: 2, lods: 2, far: 44, end: 120, max: 120, r: 2, h: 0.4, shadow: 2 },
  { name: 'herb', make: SMALL.herb, seed: 103, forms: 1, lods: 2, far: 34, end: 72, max: 72, r: 0.8, h: 0.4, shadow: 0 },
  { name: 'pebble', opaque: true, make: SMALL.pebble, seed: 109, forms: 1, lods: 1, far: 60, end: 60, max: 60, r: 0.6, h: 0.1, shadow: 0 },
  { name: 'saum', make: SMALL.saum || SMALL.bush, seed: 127, forms: 3, formen: true, lods: 2, far: 26, end: 140, max: 140, r: 2.8, h: 1.8, shadow: 2 },
  { name: 'hochgras', make: SMALL.hochgras || SMALL.herb, seed: 131, forms: 2, lods: 2, far: 22, end: 60, max: 60, r: 0.9, h: 0.7, shadow: 0 },
  { name: 'jungwuchs', make: SMALL.jungwuchs || SMALL.bush, seed: 139, forms: 2, formen: true, lods: 2, far: 28, end: 120, max: 120, r: 2.4, h: 2.8, shadow: 2 },
];
const D = Object.fromEntries(DEFS.map((d, i) => [d.name, i]));
// Namen aus map.props auf Bausteine: [Art, Form, Groesse]
const PROP = { bush: ['saum', 2], bush2: ['saum', 1], shrub: ['saum', 1], berry: ['saum', 2], hedge: ['saum', 0], rock: ['boulder', 1], rocks: ['boulder', 2], boulder: ['boulder', 0], stone: ['boulder', 0], findling: ['boulder', 0], block: ['block', 0], ore: ['ore', 0], log: ['log', 0], trunk: ['log', 0], stump: ['stump', 0], reed: ['reed', 0], reeds: ['reed', 0], lily: ['lily', 0], fern: ['fern', 0], herb: ['herb', 0], flower: ['herb', 0], pebble: ['pebble', 0], tree: ['oak', 0], ...Object.fromEntries(TREES.map(t => [t, [t, 0]])) };
const BREIT = { ...Object.fromEntries(TREES.map(t => [t, 1.5])), boulder: 0.85, log: 0.8, bush: 0.45, saum: 0.9, jungwuchs: 0.5 }; // Halbmesser von Kleinkram, der nicht in Haeuser und Mauern ragen darf
const grown = g => { g = cl(g ?? 1, 0, 1); return (0.14 + 0.86 * Math.pow(g, 0.85)) * (0.24 + 0.76 * smooth(0.06, 0.30, g)) * smooth(JUNG[0], JUNG[1], g); }, /* Den frisch gesetzten zeichnet jungpflanzen() in werkstueck-hof.js so, wie der Förster ihn in der Hand hatte. In diesem Alter wächst der Baum aus ihm heraus, ab 0,3 ist er so groß wie immer (kleiner fängt keine Karte an) */ wuchs = s => 0.93 + 0.39 * ((s ?? 1) - 0.82), alter = (x, z) => { const q = hash2(Math.round(x * 64), Math.round(z * 64), 19); return q < 0.12 ? 0.74 + q : q > 0.92 ? 1.09 + (q - 0.92) : 0.90 + 0.18 * q; }, masz = t => grown(t.g) * wuchs(t.s) * alter(t.x, t.z), artForm = (k, sd, tot) => (tot && LEBEND[k] < TREE_FORMS[k] && sd * 193 % 1 < 0.05 ? LEBEND[k] : ((sd * 97) | 0) % LEBEND[k]); // Groessenstreuung 0,82 bis 1,18 auf 0,93 bis 1,07 gestaucht, der Shader verzieht noch einmal

// Gedämpftes Pendel um den Fuß mit kleinem Rückprall, ein Schritt von einer Sechzigstelsekunde
function pendel(f) {
  const dt = 1 / 60; f.p += dt; f.v += dt * 2.8 * Math.sin(Math.max(f.a, 0.10)) / Math.max(0.6, f.s); f.a += f.v * dt;
  if (f.a >= f.end) { f.a = f.end; f.v = f.v > 0.5 ? -f.v * 0.16 : 0; f.ruht = !f.v; f.hit = true; }
}

export class FloraView {
  // opts: quality, terrain (optional), camera (sonst Kamera der Grafikmaschine oder die zuletzt zeichnende), border = false laesst das Umland kahl
  constructor(scene, world, opts = {}) {
    this.scene = scene; this.world = world; this.opts = opts; this.land = landOf(world); this.group = new THREE.Group(); this.group.name = 'Pflanzen'; this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.material = floraMaterial(); this.opaqueMaterial = floraMaterial({ opaque: true }); this.herd = new Herd(this.group, this.material, DEFS, this.opaqueMaterial); this.meadow = new Meadow(this.group, this.land); this.byId = new Map(); this.falls = []; this.stumps = new Map(); this.props = []; this.cam = opts.camera || null; this.licht = [0, 1].map(() => ({ x: 0, y: 0, z: 0, r: 1, an: false, plan: false })); this._last = new Float64Array(8); this._dirty = true; this._t = 0; this.lodScale = 1;
    const probe = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -99, 0, 0, -99, 0, 0, -99, 0], 3)), new THREE.MeshBasicNodeMaterial()); probe.frustumCulled = false; probe.renderOrder = -999; probe.onBeforeRender = (r, s, c) => { if (c.isPerspectiveCamera) { this._seen = c; this.material.userData.grob.value = r.backend?.isWebGPUBackend && r.currentSamples > 0 ? 0 : 1; } }; this.group.add(probe); // merkt sich die zeichnende Kamera und ob es Teildeckung gibt
    this._border(); this._place(); this.syncTrees(true); this.setQuality(opts.quality || 'high');
  }
  setQuality(q) { if (q === this.quality) return; const [d, l] = Q[q] || Q.high; this.quality = q; this.lodScale = l; this.meadow.setQuality(d); const deep = q === 'high' || q === 'ultra'; this.herd.defs.forEach((D, i) => { if (D.tree) for (const b of this.herd.bins[i][2]) b.mesh.castShadow = deep; }); this._dirty = true; } // ferne Baeume werfen nur auf hoher Stufe Schatten

  // ----- Baeume der Welt -----
  _y(x, z) { return this.land.heightAt(x, z); }
  // Stammzahl je Kachel samt Umland, dazu alle Kacheln im Umkreis von fuenf um einen Baum; umfeld() = Zahl der Baeume im Umkreis von W Kacheln und ihr Schwerpunkt, vom Fuss aus gesehen
  _zaehlen() { const { E, M } = this.land, Z = this.dicht ||= new Uint8Array(E * E); Z.fill(0); const z = t => { const i = Math.floor(t.x + M), j = Math.floor(t.z + M); if (i >= 0 && j >= 0 && i < E && j < E) Z[j * E + i]++; }; for (const t of this.world.trees) if (t.st !== 2) z(t); for (const t of this.umland || []) z(t);
    const S = this.stand ||= new Uint8Array(E * E); S.set(Z); for (const t of this.world.trees) { const i = Math.floor(t.x + M), j = Math.floor(t.z + M); if (t.st === 2 && i >= 0 && j >= 0 && i < E && j < E) S[j * E + i] ||= 1; } // Bestand samt Gefällten: Art, Größe und Neigung eines Baums hängen nur daran, sonst wechseln sie beim Laden nach dem Holzschlag
    const n = this.baumnah ||= new Uint8Array(E * E), q = new Uint8Array(E * E), W = 5; for (const [a, b, d] of [[Z, q, 1], [q, n, E]]) { b.fill(0); for (let i = 0; i < E * E; i++) if (a[i]) for (let k = -W; k <= W; k++) { const o = i + k * d; if (o >= 0 && o < E * E) b[o] = 1; } } }
  umfeld(x, z, W = 3, Z = this.dicht) { const { E, M } = this.land, i = Math.floor(x + M), j = Math.floor(z + M); let n = 0, a = 0, b = 0; for (let v = -W; v <= W; v++) for (let u = -W; u <= W; u++) { const X = i + u, Y = j + v; if (X < 0 || Y < 0 || X >= E || Y >= E) continue; const c = Z[Y * E + X]; n += c; a += c * u; b += c * v; } return [n, n ? a / n : 0, n ? b / n : 0]; }
  // Die Stufengrenze streut je Baum, damit nie ein ganzer Ring auf einmal umspringt. Einzelne stehen schief.
  // Stellung im Bestand: innen grobe Stufe und zum Teil Unterstand, am Rand volle Stufe und Neigung ins Freie
  _rand(x, z) { const [n, a, b] = this.umfeld(x, z, 3, this.stand); return n < 9 || Math.hypot(a, b) > 0.95; }
  _stellung(i, x, z, sd) { const H = this.herd, [n, a, b] = this.umfeld(x, z, 3, this.stand), q = Math.hypot(a, b), innen = n >= 9 && q < 0.95; H.fein[i] = (innen ? 2.2 : 1) * (0.80 + 0.45 * (sd * 211 % 1)); H.fall[i] = n < 4 ? 0.035 * sd : 0.012 + 0.085 * cl((q - 0.5) / 1.2, 0, 1); if (n >= 4 && sd * 71 % 1 > 0.965) H.fall[i] = 0.12 + 0.05 * (sd * 37 % 1); H.dir[i] = n < 4 ? sd * 97 % TAU : Math.atan2(-a, -b) + (sd - 0.5) * 0.9; return innen && sd * 53 % 1 < 0.5; }
  // Bestand mit world.trees abgleichen: neue wachsen hoch, st = 2 faellt, fehlende verschwinden. Wer Unterstand ist, steht mit der Karte fest
  syncTrees(first = false) {
    const H = this.herd, seen = new Set(), W = this.world, liegt = first ? new Map(liegende(W).map(q => [q[0], q])) : null; this._zaehlen(); for (let i = 0; i < W.trees.length; i++) {
      const t = W.trees[i], id = t.id ?? i; let e = this.byId.get(id);
      if (t.st === 2 && !e && liegt?.has(id) && this._free(t.x, t.z)) { // geladen, während er noch fiel oder lag: Der Fall geht dort weiter
        const sd = hash2(Math.round(t.x * 64), Math.round(t.z * 64), 5), k = cl(t.k | 0, 0, 5), sc0 = masz(t), i2 = H.add(k, artForm(k, sd, (t.g ?? 1) >= 1 && this.umfeld(t.x, t.z, 3, this.stand)[0] >= 5), t.x, this._y(t.x, t.z), t.z, sd * 251 % TAU, sc0, sd), [, seit, dir] = liegt.get(id);
        if (k === 1 && hash2(Math.round(t.x * 64), Math.round(t.z * 64), 41) < 0.17 && this._rand(t.x, t.z)) H.seed[i2] = KIRSCHE + 0.014 * sd;
        this._stellung(i2, t.x, t.z, sd); this.byId.set(id, { i: i2, x: t.x, z: t.z, k: t.k, to: sc0, fall: 0 }); this.fell(id, dir, seit); continue;
      }
      if (t.st === 2) { if (e && !e.fall) this._free(t.x, t.z) ? this.fell(id) : this._drop(id); else if (!e && first && this._free(t.x, t.z)) this._stump(t.x, t.z, masz(t)); continue; }
      seen.add(id); let sc = masz(t);
      if (e && (e.fall || e.x !== t.x || e.z !== t.z || e.k !== t.k)) { this._drop(id); e = null; }
      if (!e) {
        const sd = hash2(Math.round(t.x * 64), Math.round(t.z * 64), 5), k = cl(t.k | 0, 0, 5), i2 = H.add(k, artForm(k, sd, first && (t.g ?? 1) >= 1 && this.umfeld(t.x, t.z, 3, this.stand)[0] >= 5), t.x, this._y(t.x, t.z), t.z, sd * 251 % TAU, 0.02, sd);
        const unter = this._stellung(i2, t.x, t.z, sd) && first;
        if (unter) sc *= 0.7;
        if (k === 1 && hash2(Math.round(t.x * 64), Math.round(t.z * 64), 41) < 0.17 && this._rand(t.x, t.z)) H.seed[i2] = KIRSCHE + 0.014 * sd;
        if (first || sc < 0.07) H.sc[i2] = sc; // der frisch gesetzte Setzling steht gleich da
        this.byId.set(id, { i: i2, x: t.x, z: t.z, k: t.k, to: sc, fall: 0, unter });
        this._clearStump(t.x, t.z);
      } else {
        // Keep the established lean and detail distance when a neighbor is felled.
        e.to = e.unter ? sc * 0.7 : sc;
      }
    }
    for (const [id, e] of this.byId) if (!seen.has(id) && !e.fall) this._drop(id); this._dirty = true; this._grow = true;
  }
  _drop(id) { const e = this.byId.get(id); if (e) { this.herd.kill(e.i); this.byId.delete(id); this._dirty = true; } }
  _free(x, z) {
    const w = this.world, i = Math.floor(z) * w.N + Math.floor(x);
    // A concealed pit must leave the same vegetation as an empty tile.
    return !w.wk?.[i] && w.moat?.[i] !== 2 && (!w.occ?.[i] || w.bld?.(w.occ[i])?.t === 'pit');
  }
  // Replanting appends a new tree ID. Only the latest occupant of a tile can leave a stump.
  _clearStump(x, z) {
    const tile = Math.floor(z) * this.world.N + Math.floor(x), i = this.stumps.get(tile);
    if (i !== undefined) { this.herd.kill(i); this.stumps.delete(tile); this._dirty = true; }
    return tile;
  }
  _stump(x, z, s) {
    const tile = this._clearStump(x, z), y = this._y(x, z);
    if (y < WATER_Y) return;
    this.stumps.set(tile, this.herd.add(D.stump, 0, x, y, z, hash2(x * 9 | 0, z * 9 | 0) * TAU, 1.08 * s, hash2(x * 7 | 0, z * 5 | 0)));
    this._dirty = true;
  }
  // Baum umwerfen; dir = Fallrichtung (Radiant), seit = Takt des letzten Schlags; ohne dir talwaerts und vom naechsten Gebaeude weg. Danach bleibt der Stumpf
  fell(id, dir, seit = this.world.t) {
    const e = this.byId.get(id); if (!e || e.fall) return false; const H = this.herd, i = e.i; e.fall = 1; const free = this._free(e.x, e.z); let d = dir; const L = TREE_H[H.def[i]] * H.sc[i]; if (d === undefined && H.fall[i] > 0.04) d = H.dir[i]; else if (d === undefined) { const gx = this._y(e.x + 1.5, e.z) - this._y(e.x - 1.5, e.z), gz = this._y(e.x, e.z + 1.5) - this._y(e.x, e.z - 1.5); d = Math.atan2(-gx + (hash2(id, 3) - 0.5) * 0.9, -gz + (hash2(id, 4) - 0.5) * 0.9); } if (dir === undefined) for (let q = 0; q < 8 && !(this._free(e.x + Math.sin(d) * 6.5, e.z + Math.cos(d) * 6.5) && this._free(e.x + Math.sin(d) * 3.4, e.z + Math.cos(d) * 3.4)); q++) d += 0.785;
    const amWerk = dir !== undefined && this.world.gefaellt?.some(q => q[0] === id);
    H.dir[i] = d; const len = 0.62 * L, a = Math.atan2(this._y(e.x, e.z) - this._y(e.x + Math.sin(d) * len, e.z + Math.cos(d) * len), len); const f = { id, i, seit, amWerk, z: 0, halt: 0, p: 0, v: 0.12, b: 0, w: 0, a: Math.max(0.03, H.fall[i]), L, end: cl(1.50 + a, 1.0, 1.95), liegt: (free ? HOLZ.liegt : 19) / 10, x: e.x, z0: e.z, s: H.sc[i], y: H.y[i] }, q = { ...f }; while (!q.hit && q.p < 9) pendel(q); f.tempo = q.p / (HOLZ.faellt / 10); H.axt[i] = 1; this.falls.push(f); if (free) this._stump(e.x, e.z, H.sc[i]); this.byId.delete(id); return true; // auf Bauplaetzen raeumt der Baum schnell das Feld
  }
  // Er fällt nach der Uhr des Spiels: doppelt so schnell bei doppeltem Tempo, in der Pause gar nicht. Jeder braucht HOLZ.faellt Takte, bis er liegt, danach federt er kurz nach und versinkt zuletzt. T: Takte der Welt samt Bruchteil, ohne T zählt dt
  _fallStep(dt, T) {
    const H = this.herd;
    for (let k = this.falls.length - 1; k >= 0; k--) {
      const f = this.falls[k], vor = f.z, warHit = f.hit;
      if (f.amWerk && !this.world.gefaellt?.some(q => q[0] === f.id)) { H.kill(f.i); this.falls.splice(k, 1); continue; }
      f.z = T === undefined ? f.z + dt : Math.max(f.z, (T - f.seit) / 10); while (f.p < f.z * f.tempo && !f.ruht) pendel(f);
      if (!warHit && f.hit) { f.w += Math.min(4.5, f.v * 2.6); this.onFell && this.onFell(f.x + Math.sin(H.dir[f.i]) * 0.62 * f.L, f.z0 + Math.cos(H.dir[f.i]) * 0.62 * f.L, f.s); }
      for (let r = Math.min(dt, 0.2); r > 1e-5; r -= 0.02) { const d = Math.min(r, 0.02); f.w += d * (-(f.b + (f.hit ? 0 : Math.min(0.45, f.v * 0.30))) * 62 - f.w * (f.hit ? 3.2 : 6)); f.b += f.w * d; }
      const L = f.liegt - HOLZ.sinkt / 10; let lag = f.z - HOLZ.faellt / 10 - f.halt; if (lag > L && this._arbeitet(f)) { f.halt += lag - Math.max(L, Math.min(lag, vor - HOLZ.faellt / 10 - f.halt)); lag = f.z - HOLZ.faellt / 10 - f.halt; } // solange er noch daran arbeitet, bleibt der Stamm liegen
      if (H.axt[f.i] < 2 && lag > 0 && this._arbeitet(f, HOLZ.kahl)) H.axt[f.i] = 2;
      H.fall[f.i] = f.a; H.bieg[f.i] = cl(f.b, -0.95, 0.95); H.y[f.i] = f.y - Math.max(0, lag - L) * 2.2; if (lag >= f.liegt) { H.kill(f.i); this.falls.splice(k, 1); }
    }
    if (this.falls.length) this._dirty = true; else if (this._fell) this._dirty = true; this._fell = this.falls.length > 0;
  }
  // Steht noch jemand am gefallenen Stamm? kahl: ist er dabei schon mit den Ästen fertig, also beim zweiten Teil dieses Griffs oder weiter
  _arbeitet(f, kahl) { for (const u of this.world.units || []) if (u.job && Math.abs(u.x - f.x) < 2 && Math.abs(u.z - f.z0) < 2 && auswaerts(u)) { if (kahl === undefined) return !u.carry; const s = schrittVon(this.world, u), i = s ? s.k - ART.draussen : -1; return !!s?.da && i < 4 && (i > kahl || i === kahl && s.f >= 0.5); } return false; }

  // ----- Umland: Baeume ausserhalb der Karte -----
  // Waelder licht genug fuer die grossen Kronen, dazu weit draussen ein Kieferngurt, der den Horizont schliesst
  _border() {
    const L = this.land, { E, M, N } = L, R = new RNG(L.seed + 71), H = this.herd, out = []; this.umland = out; this._zaehlen(); if (this.opts.border === false) return; const add = (x, z, k, s) => { const sd = R.next(); out.push({ x, z, k, g: 1, s, sd, i: H.add(k, artForm(k, sd, true), x, L.heightAt(x, z), z, sd * TAU, s, sd) }); };
    for (let j = 1; j < E - 1; j++) for (let i = 1; i < E - 1; i++) {
      const x = i - M, z = j - M; if (x > -1 && z > -1 && x <= N && z <= N) continue; const t = L.ter[j * E + i], weit = Math.max(-x, -z, x - N, z - N), land = t === TER.GRASS || t === TER.MEADOW || t === TER.DRY, gurt = land ? 0.10 * smooth(M * 0.5, M * 0.85, weit) * smooth(0.36, 0.46, fbm(x * 0.03 + 11, z * 0.03, 3, L.seed + 79)) : 0;
      const p = t === TER.FOREST ? lerp(0.17, 0.09, smooth(5, 26, weit)) : land ? Math.max(gurt, t === TER.DRY ? 0.004 : 0.0025) : 0; if (R.next() > p) continue;
      const X = x + R.next(), Z = z + R.next(), y = L.heightAt(X, Z), n = fbm(X * 0.05, Z * 0.05, 3, L.seed + 77), q = R.next(), k = gurt > 0.01 ? (q < 0.70 ? 3 : q < 0.90 ? 0 : 2) : y > 7 ? (q < 0.6 ? 0 : q < 0.85 ? 3 : 5) : n > 0.5 ? (q < 0.5 ? 3 : q < 0.86 ? 0 : 2) : q < 0.38 ? 1 : q < 0.68 ? 4 : q < 0.84 ? 3 : 2; add(X, Z, k, R.range(0.94, 1.08) * alter(X, Z) * (1 + 0.08 * smooth(6, 30, weit)));
    }
    // Distant trees stay out of the tile-sized canopy and collision grids.
    if (L.floodplain) plantFloodplain(L, (name, x, y, z, scale, seed) => H.add(D[name], 0, x, y, z, seed * TAU, scale, seed));
    L.setExtraTrees(out); this.borderTrees = out.length; this._zaehlen(); for (const t of out) if (this._stellung(t.i, t.x, t.z, t.sd)) H.sc[t.i] *= 0.7;
  }
  // ----- Kleinkram verteilen (fest je Karte), verdeckte Stellen blendet _check aus -----
  _place() {
    const L = this.land, { E, M, N, ter } = L, W = this.world, R = new RNG(L.seed + 173), H = this.herd, flow = flowOf(L), dep = W.map.dep, tr = new Uint8Array(E * E); for (const t of W.trees) tr[(Math.floor(t.z) + M) * E + Math.floor(t.x) + M] = 1;
    const put = (name, f, x, z, s, o = {}) => { const y = o.y ?? L.heightAt(x, z), i = H.add(D[name], f, x, y - (o.sink || 0), z, o.yaw ?? R.range(0, TAU), s, R.next()); this.props.push({ i, x, z, s, name, sink: o.sink || 0 }); };
    const setz = (name, x, z, s) => { if (L.heightAt(x, z) > WATER_Y + 0.2 && L.slopeAt(x, z) < 1.2) put(name, R.int(0, 2), x, z, s, { sink: 0.05 }); };
    const saum = new Uint8Array(E * E), dicht = (i, j) => { for (let b = -2; b <= 0; b++) for (let a = -2; a <= 2; a++) if (a * a + b * b < 6 && saum[(j + b) * E + i + a]) return true; return false; }; // Gestrueppe haelt gut zwei Kacheln Abstand und schliesst sich so zum Band
    // Gruppe: Gestrueppe in der Mitte, Jungwuchs waldseitig, hohes Gras feldseitig. (dx, dz) zeigt zum Wald, 0 = freies Land
    const gruppe = (x, z, dx, dz, s, jung, gras) => { const l = Math.hypot(dx, dz) || 1, a = l > 0.01 && (dx || dz) ? Math.atan2(dx / l, dz / l) : R.range(0, TAU), ab = (w, e) => [x + Math.sin(a + w) * e, z + Math.cos(a + w) * e]; setz('saum', x, z, s); for (let i = 0; i < jung; i++) setz('jungwuchs', ...ab(R.range(-1.1, 1.1), R.range(1.1, 2.3)), R.range(0.75, 1.1)); for (let i = 0; i < gras; i++) setz('hochgras', ...ab(Math.PI + R.range(-1.5, 1.5), R.range(0.9, 2.1) * s), R.range(0.8, 1.3)); };
    const at = (i, j) => (i < 0 || j < 0 || i >= E || j >= E ? TER.GRASS : ter[j * E + i]), near = (i, j, t, r) => { for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (at(i + a, j + b) === t) return true; return false; };
    for (let j = 1; j < E - 1; j++) for (let i = 1; i < E - 1; i++) {
      const x = i - M, z = j - M, inside = x >= 0 && z >= 0 && x < N && z < N, t = at(i, j), X = x + R.next(), Z = z + R.next(), y = L.heightAt(X, Z), n = fbm(X * 0.11, Z * 0.11, 3, L.seed + 91), q = R.next(), far = inside ? 1 : 0.35, d = inside && dep ? dep[z * N + x] : 0, st = L.slopeAt(X, Z);
      if (d === DEP.STONE) { if (q < 0.42) put('block', R.int(0, 2), X, Z, R.range(0.75, 1.35), { sink: 0.05 }); continue; } if (d === DEP.IRON) { if (q < 0.36) put('ore', R.int(0, 1), X, Z, R.range(0.75, 1.3), { sink: 0.05 }); continue; } if (d === DEP.PITCH) { if (q < 0.20) put('reed', 2, X, Z, R.range(0.7, 1.0)); else if (q < 0.25) put('stump', 0, X, Z, 0.8); continue; }
      const dp = WATER_Y - y; if (dp > -0.16) { // Ufer: Schilf in Buechten, Seerosen auf stillem Wasser
        const v = Math.hypot(flow[(j * E + i) * 2], flow[(j * E + i) * 2 + 1]); if (dp < 0.34) { if (n > 0.50 && q < (v > 0.3 ? 0.34 : 0.75) * far) { put('reed', R.int(0, 1), X, Z, R.range(0.8, 1.25)); if (q < 0.4 * far) put('reed', R.int(0, 1), X + R.range(-0.5, 0.5), Z + R.range(-0.5, 0.5), R.range(0.7, 1.05)); } else if (q > 0.94 && dp < 0.1) put(q > 0.97 ? 'boulder' : 'pebble', 0, X, Z, q > 0.97 ? R.range(0.35, 0.7) : 1.3, { sink: 0.05 }); } else if (dp < 1.05 && v < 0.12 && n > 0.53 && q < 0.30 * far) put('lily', R.int(0, 1), X, Z, R.range(0.8, 1.3), { y: WATER_Y + 0.012 }); continue; }
      if (t === TER.DIRT) continue; if (st > 1.15) { if (q < 0.10) put('boulder', R.int(0, 2), X, Z, R.range(0.5, 1.1), { sink: 0.12 }); continue; }
      if (t === TER.FOREST) { if (q < 0.20 * far + (n > 0.55 ? 0.22 * far : 0)) put('fern', 0, X, Z, R.range(0.8, 1.35)); else if (q > 0.965) setz(q > 0.983 ? 'jungwuchs' : 'saum', X, Z, R.range(0.6, 0.95)); else if (q > 0.945) put('log', R.int(0, 1), X, Z, R.range(0.85, 1.15)); else if (q > 0.93) put('boulder', R.int(0, 2), X, Z, R.range(0.45, 1.05), { sink: 0.08 }); continue; }
      if (t === TER.ROCK) { if (q < 0.16) put('boulder', R.int(0, 2), X, Z, R.range(0.5, 1.2), { sink: 0.08 }); continue; } if (t === TER.MARSH) { if (q < 0.16) put('reed', q < 0.05 ? 1 : 0, X, Z, R.range(0.55, 0.9)); else if (q < 0.34) put('herb', 0, X, Z, R.range(0.9, 1.5)); continue; } if (t === TER.SAND) { if (q < 0.03) put('pebble', 0, X, Z, R.range(0.8, 1.4)); continue; }
      // Waldrand: Der Schwerpunkt der Staemme ringsum liegt deutlich auf einer Seite. Das Band liegt zwei bis vier Schritte vor den Staemmen, sonst verschwindet es unter den Kronen. Freies Land bleibt frei, nur an Rainen, Ufern und Boeschungen stehen wenige Gruppen
      const [bn, bx, bz] = this.umfeld(X, Z, 5), bq = Math.hypot(bx, bz), m = fbm(X * 0.17, Z * 0.17, 2, L.seed + 97), Q = R.next();
      if (bn >= 4 && bq > 2.4 && bq < 4.4 && !tr[j * E + i]) { if (m > 0.40 && bq > 2.8 && bq < 4.1 && Q < (0.12 + 2.2 * (m - 0.40)) * (far + 0.2) && !dicht(i, j)) { gruppe(X, Z, bx, bz, R.range(0.55, 0.9) + 0.3 * smooth(0.42, 0.58, m), R.int(0, 1) + (m > 0.55 ? 1 : 0), R.int(2, 4)); saum[j * E + i] = 1; } else if (Q > (m > 0.40 ? 0.90 : 0.80) && inside) setz('hochgras', X, Z, R.range(0.8, 1.3)); continue; }
      if (bn < 3 && bn && bq < 2 && Q < 0.06) setz('hochgras', X, Z, R.range(0.7, 1.1));
      if (m > 0.55 && Q < 0.035 && inside && ((st > 0.45 && st < 1) || near(i, j, TER.DIRT, 3) || near(i, j, TER.MARSH, 3) || near(i, j, TER.SHALLOW, 4))) gruppe(X, Z, 0, 0, R.range(0.55, 0.85), R.chance(0.3) ? 1 : 0, R.int(1, 3));
      else if (Q > 0.9988) { put('boulder', R.int(0, 2), X, Z, R.range(0.5, 1.1), { sink: 0.14 }); setz('hochgras', X + 0.8, Z + 0.3, R.range(0.7, 1)); } else if (q < 0.012 + (n > 0.56 ? 0.15 : 0) && inside) put('herb', 0, X, Z, R.range(0.75, 1.35));
    }
    for (const p of W.map.props || []) { const e = typeof p.k === 'string' ? PROP[p.k] : [['bush', 0], ['boulder', 1], ['log', 0], ['stump', 0], ['reed', 0], ['fern', 0]][p.k | 0]; if (!e) continue; put(e[0], e[1] + ((p.x * 7 + p.z * 13) | 0) % 2, p.x, p.z, (p.s ?? 1) * (e[0] === 'saum' ? 0.85 : 1), { yaw: p.r ?? 0 }); if (e[0] === 'saum') for (let k = 0, b = R.range(0, TAU); k < 5; k++) { const a = b + k * 2.4; if (!k) setz('saum', p.x + Math.sin(a) * 1.5, p.z + Math.cos(a) * 1.5, 0.5); else setz('hochgras', p.x + Math.sin(a) * 1.2, p.z + Math.cos(a) * 1.2, R.range(0.7, 1.1)); } }
    this._jungbaeume(tr); this._check();
  }
  // Jungwuchs: halbhohe Baeume der Nachbararten unter und zwischen den alten, am Rand dichter. Sie schliessen den Wald nach unten und geben ihm mehrere Alter. Nur im Bild, eigener Same, damit alles andere an seinem Platz bleibt
  _jungbaeume(tr) {
    const L = this.land, { E, M, N, ter } = L, H = this.herd, R = new RNG(L.seed + 311), art = new Int8Array(E * E).fill(-1); for (const t of [...this.world.trees, ...this.umland]) { const i = Math.floor(t.x + M), j = Math.floor(t.z + M); if (i >= 0 && j >= 0 && i < E && j < E) art[j * E + i] = t.k; }
    for (let j = 2; j < E - 2; j++) for (let i = 2; i < E - 2; i++) {
      const q = R.next(), u = R.next(), v = R.next(), g = R.next(), o = j * E + i; if (ter[o] !== TER.FOREST || tr[o] || q > 0.20) continue; const x = i - M, z = j - M, innen = x >= 0 && z >= 0 && x < N && z < N; if (!innen && (q > 0.03 || x < -24 || z < -24 || x > N + 24 || z > N + 24)) continue;
      const X = x + u, Z = z + v, [n, a, b] = this.umfeld(X, Z), rand = n >= 2 && Math.hypot(a, b) > 0.9; if (n < 2 || q > (rand ? 0.18 : 0.045)) continue; let k = -1; for (let d = 0; d < 25 && k < 0; d++) { const w = o + (d % 5 - 2) + ((d / 5 | 0) - 2) * E; k = art[w]; } if (k < 0 || L.slopeAt(X, Z) > 1.1 || L.heightAt(X, Z) < WATER_Y + 0.2) continue;
      if (k === 3 && g < 0.6) k = 0; const s = (0.26 + 0.30 * g) * (k === 3 ? 0.8 : 1), nr = H.add(k, (g * 97) | 0, X, L.heightAt(X, Z) - 0.03, Z, g * 251 % TAU, s, (g * 7.7 + u) % 1); H.form[nr] %= LEBEND[k]; H.fein[nr] = 5; H.fall[nr] = 0.05 * v; H.dir[nr] = Math.atan2(-a, -b); this.props.push({ i: nr, x: X, z: Z, s, name: TREES[k], sink: 0.03 });
    }
  }
  // Findlinge, die gerade zu sehen sind: { x, z, r }. Der Wegweiser zeigt lieber auf einen Bauplatz ohne Stein
  findlinge() { return this.props.filter(p => p.name === 'boulder' && this.herd.sc[p.i] > 0).map(p => ({ x: p.x, z: p.z, r: p.s * BREIT.boulder })); }
  _ragt(p, scale) {
    const r = scale * BREIT[p.name], w = this.world, N = w.N, terrain = w.map?.ter;
    for (let z = Math.max(0, Math.floor(p.z - r)); z <= Math.min(N - 1, p.z + r); z++) {
      for (let x = Math.max(0, Math.floor(p.x - r)); x <= Math.min(N - 1, p.x + r); x++) {
        const i = z * N + x;
        if (terrain?.[i] !== TER.DIRT && !(w.trail?.[i] > TRAIL_HIGH) && this._free(x, z)) continue;
        const dx = p.x - cl(p.x, x, x + 1), dz = p.z - cl(p.z, z, z + 1);
        if (dx * dx + dz * dz < r * r) return true;
      }
    }
    return false;
  }
  // Kleinkram weicht Gebaeuden, Mauern, Graeben und Wegen
  _check() {
    const w = this.world, N = w.N, H = this.herd, brush = this.land?.yard?.brush;
    for (const p of this.props) {
      const x = Math.floor(p.x), z = Math.floor(p.z);
      let s = p.s;
      if (x >= 0 && z >= 0 && x < N && z < N) {
        const i = z * N + x, deposit = p.name === 'block' || p.name === 'ore';
        const low = p.name === 'herb' || p.name === 'pebble' || p.name === 'hochgras';
        if (!this._free(x, z)) s = 0;
        else if (!deposit && (w.map?.ter?.[i] === TER.DIRT || w.trail?.[i] > (low ? TRAIL_LOW : TRAIL_HIGH))) s = 0;
        else if (p.name === 'hochgras') {
          // Match the meadow's falloff on road shoulders and worn yards. Live trails use the threshold above.
          const { E, M, road, wQ } = this.land, k = (z + M) * E + x + M;
          const wear = Math.max(road[k], wQ[4 * k + 1] * 0.66) / 255;
          s *= 1 - smooth(0.10, 0.36, wear);
        } else if (brush && (p.name === 'saum' || p.name === 'bush' || p.name === 'jungwuchs' || p.i !== undefined && H.def?.[p.i] < 6)) {
          s = brush[i] < 56 ? 0 : p.s * brush[i] / 255;
        }
        if (s && BREIT[p.name] && this._ragt(p, s)) s = 0;
      }
      const scale = Math.fround(s);
      if (H.sc[p.i] !== scale) { H.sc[p.i] = scale; this._dirty = true; }
    }
    for (const [id, i] of this.stumps) if (!this._free(H.x[i], H.z[i])) { H.kill(i); this.stumps.delete(id); this._dirty = true; }
  }
  _heights() { const H = this.herd, L = this.land; for (const e of this.byId.values()) H.y[e.i] = L.heightAt(e.x, e.z); for (const p of this.props) if (p.name !== 'lily') H.y[p.i] = L.heightAt(p.x, p.z) - p.sink; for (const i of this.stumps.values()) H.y[i] = L.heightAt(H.x[i], H.z[i]); this._dirty = true; }

  update(dt, view, T) { // T: Takte der Welt samt Bruchteil, für alles, was mit der Rechnung Schritt hält
    const H = this.herd, L = this.land, lv = this.scene.userData.engine?.level; if (lv !== this._lv) { if (this._lv !== undefined) this.setQuality(lv); this._lv = lv; } seasonTick(this.world, dt); this._t += dt; if (this._t > 0.7) { this._t = 0; this._poll(); } if (!this.hof && this.bauten?.rec.size) this._hofbaeume();
    if (this._jung?.length) { this._jung = this._jung.filter(q => { const s = H.sc[q[0]]; if (s <= 0 || s >= q[1]) return false; H.sc[q[0]] = Math.min(q[1], s + q[1] * dt * 0.8); return true; }); this._dirty = true; }
    if (this._grow) { let more = false; for (const e of this.byId.values()) { const s = H.sc[e.i]; if (Math.abs(s - e.to) > 0.001) { H.sc[e.i] = s + (e.to - s) * Math.min(1, dt * 2.2); more = true; } } this._grow = more; if (more) this._dirty = true; }
    if (this.falls.length) this._fallStep(dt, T); if (this._hv !== L.hVersion) { if (this._hv !== undefined) this._heights(); this._hv = L.hVersion; }
    // Off-screen trees can start casting into a stationary view as the sun moves.
    const sun = this._shadowSun ||= new THREE.Vector3();
    if (sun.distanceToSquared(U.sunDir.value) > 0.0004) {
      sun.copy(U.sunDir.value);
      this._dirty = true;
    }
    const cam = view && view.camera || this.cam || this.scene.userData.engine?.camera || this._seen; if (cam) { cam.updateMatrixWorld(); if (view && view.dist) this._durchblick(dt, cam, view); const e = cam.matrixWorld.elements, l = this._last, moved = Math.abs(e[12] - l[0]) + Math.abs(e[13] - l[1]) + Math.abs(e[14] - l[2]) > 0.12 || Math.abs(e[8] - l[3]) + Math.abs(e[9] - l[4]) + Math.abs(e[10] - l[5]) > 0.004 || Math.abs(cam.projectionMatrix.elements[0] - l[6]) + Math.abs(cam.projectionMatrix.elements[5] - l[7]) > 0.01; if (moved || this._dirty) { l[0] = e[12]; l[1] = e[13]; l[2] = e[14]; l[3] = e[8]; l[4] = e[9]; l[5] = e[10]; l[6] = cam.projectionMatrix.elements[0]; l[7] = cam.projectionMatrix.elements[5]; this._dirty = false; H.sort(cam, this.lodScale); } }
    this._lichten(dt, cam); this.meadow.update(view || { x: L.N / 2, z: L.N / 2, dist: 50 });
  }
  // Slot 0 follows the preview or pointer, slot 1 the selection. Preview shadows thin down to ground level.
  // Short moves glide, long moves close at the old location. Units use _durchblick.
  lichte(i, x, y, z, r, an = true, plan = false) { const l = this.licht[i]; l.an = an; if (an) { l.x = x; l.y = y; l.z = z; l.r = r; l.plan = plan; } }
  // Wie viel von einem Bau (Mitte x, z, Fuß y, Grundfläche w × d, Höhe k) decken Kronen gerade zu, 0 bis 1? Achtzehn Punkte am Bau, Kronen als Ellipsoide, alle Blicke gleich gerichtet
  verdeckt(x, y, z, w, d, k) {
    const e = this._auge, H = this.herd; if (!e) return 0; let X = e[12] - x, Y = e[13] - y, Z = e[14] - z; const l = Math.hypot(X, Y, Z) || 1, P = []; X /= l; Y /= l; Z /= l; for (const h of [0.25, 0.85]) for (const a of [-0.4, 0, 0.4]) for (const b of [-0.4, 0, 0.4]) P.push([x + a * w, y + h * k, z + b * d, 0]);
    for (let i = 0; i < H.n; i++) {
      const K = KRONEN[H.def[i]], s = H.sc[i]; if (!K || s < 0.3) continue; const r = K[0] * s, h = (K[2] - K[1]) / 2 * s, a = H.x[i] - x, b = H.y[i] + (K[1] + K[2]) / 2 * s - y, c = H.z[i] - z, t = a * X + b * Y + c * Z, weit = Math.hypot(w, d) / 2 + k + Math.max(r, h); if (t < 0 || t > l || a * a + b * b + c * c - t * t > weit * weit) continue;
      const u = X / r, v = Y / h, o = Z / r, q = u * u + v * v + o * o; for (const p of P) { if (p[3]) continue; const a = (H.x[i] - p[0]) / r, b = (H.y[i] + (K[1] + K[2]) / 2 * s - p[1]) / h, c = (H.z[i] - p[2]) / r, m = Math.max(0, (a * u + b * v + c * o) / q); if ((a - u * m) ** 2 + (b - v * m) ** 2 + (c - o * m) ** 2 < 0.85) p[3] = 1; }
    } return P.reduce((n, p) => n + p[3], 0) / P.length;
  }
  _lichten(dt, cam) {
    const { licht, voll } = this.material.userData; this._auge = cam?.matrixWorld.elements; if (voll.value === 1 || !cam) { for (const u of licht) u.achse.value.w = 0; return; } const e = cam.matrixWorld.elements, U = this.offen ||= [...licht]; // Fotomodus: volle Kronen
    const weg = (l, u) => (!l.an ? 0 : u.achse.value.w < 0.02 ? 5 : Math.min(40, Math.hypot(l.x - u.ort.value.x, l.z - u.ort.value.z))), [A, B] = this.licht; if (weg(A, U[1]) + weg(B, U[0]) + 0.5 < weg(A, U[0]) + weg(B, U[1])) U.reverse(); // welche der beiden schon dort offen steht, übernimmt: So geht die Vorschau ohne Blinzeln in die neue Hütte über
    this.licht.forEach((l, i) => {
      const o = U[i].ort.value, a = U[i].achse.value, h = U[i].holz.value; let w = a.w; if (w < 0.02) o.set(l.x, l.y, l.z, l.r); const nah = Math.hypot(l.x - o.x, l.z - o.z) < 5, an = l.an && nah; w += ((an ? 1 : 0) - w) * Math.min(1, dt * (an ? 8 : 10)); if (!an && w < 0.004) w = 0;
      if (nah) { const k = Math.min(1, dt * 14); o.x += (l.x - o.x) * k; o.y += (l.y - o.y) * k; o.z += (l.z - o.z) * k; o.w += (l.r - o.w) * k; } const k = Math.min(1, dt * 8); h.x += ((l.plan ? 0.35 : 0.6) - h.x) * k; h.y += ((l.plan ? 0.15 : 0.25) - h.y) * k;
      const x = e[12] - o.x, y = e[13] - o.y, z = e[14] - o.z, n = Math.hypot(x, y, z) || 1; a.set(x / n, y / n, z / n, w); h.z = o.w / n;
    });
  }
  // Truppen unter und hinter Baeumen: Punkte { x, y, z }, zu denen die Sicht frei sein soll. Wer sich im Wald verbirgt, wird nicht verraten. Ganz nah zaehlt auch der Blickpunkt
  _ziele(v) { const w = this.world, L = [], r = v.dist * 1.3 + 10; for (const u of w.units || []) if (!u.under && !u.inside && Math.abs(u.x - v.x) < r && Math.abs(u.z - v.z) < r && (u.mil ? !(UNITS[u.u]?.stealth && w.map.ter[Math.floor(u.z) * w.N + Math.floor(u.x)] === TER.FOREST) : Math.hypot(u.x - v.x, u.z - v.z) < 5)) L.push(u); if (v.dist < 26) L.push(v); return L; }
  // Unterhalb der Baumkronen versperrt am Waldrand oft nur ein einzelner
  // Strauch den Blick. Sein Laub muss die Linie Brust → Auge schneiden.
  _waldrand(ziele, ex, ey, ez) {
    const H = this.herd;
    // Fotos und Zwischenszenen verwenden eine eigene Kamera und teils eine
    // andere Besetzung. Keine Lücken an den Standorten der echten Partie.
    if (this.material.userData.voll.value === 1 || (this.bauten && this.bauten.world !== this.world)) {
      if (this._straeucher) for (const i of this._straeucher) if (H.licht[i] || H.ziel[i]) {
        H.licht[i] = H.ziel[i] = 0;
        this._dirty = true;
      }
      return;
    }
    if (!this._saum) {
      // Die Standorte sind fest. Nur die jeweils vier nahen 8er-Felder prüfen.
      this._saum = new Map(); this._straeucher = [];
      for (const { i, x, z, name } of this.props) {
        if (name !== 'jungwuchs' && name !== 'saum') continue;
        const feld = Math.floor(z / 8) * 4096 + Math.floor(x / 8);
        if (!this._saum.has(feld)) this._saum.set(feld, []);
        this._saum.get(feld).push(i);
        this._straeucher.push(i);
      }
    }
    for (const i of this._straeucher) H.ziel[i] = 0;
    for (const u of ziele) {
      if (!u.mil || u.up || u.rm || !(u.hp > 0) || ey - u.y < 4) continue;
      const y = u.y + (UNITS[u.u]?.mount ? 1.02 : 0.70);
      const dx = ex - u.x, dy = ey - y, dz = ez - u.z, norm = dx * dx + dy * dy + dz * dz;
      const feld = Math.floor((u.z - 4) / 8) * 4096 + Math.floor((u.x - 4) / 8);
      for (let k = 0; k < 4; k++) {
        const liste = this._saum.get(feld + (k & 1) + (k >> 1) * 4096);
        if (!liste) continue;
        for (const i of liste) {
          const x = H.x[i] - u.x, z = H.z[i] - u.z, s = H.sc[i];
          if (s < 0.25 || x * x + z * z > 16) continue;
          const jung = H.def[i] === D.jungwuchs;
          const h = s * (jung ? H.form[i] ? 2.5 : 3 : H.form[i] === 2 ? 1.2 : 2.2);
          if (H.y[i] + h <= y) continue;
          const b = H.y[i] + h * 0.55 - y, r = (jung ? 0.84 : 1.10) * s;
          // Nächster Punkt der Sichtlinie zum Strauch, Abstand relativ
          // zu Wuchsbreite und -höhe. Am Rand bleiben einzelne Zweige.
          const f = Math.max(0, (x * dx + b * dy + z * dz) / norm);
          const d2 = ((x - f * dx) ** 2 + (z - f * dz) ** 2) / (r * r) + ((b - f * dy) / (h * 0.54)) ** 2;
          H.ziel[i] = Math.max(H.ziel[i], 0.92 * (1 - smooth(0.2, 1.16, d2)));
        }
      }
    }
    for (const i of this._straeucher) if (Math.abs(H.ziel[i] - H.licht[i]) > 0.01) { this._weich = true; break; }
  }
  // Je Ziel (dicht stehende teilen sich eines) die Sichtlinie zum Auge ablaufen und die Kacheln merken, ueber denen sie durch Kronenhoehe geht. Baeume dort werden zum Schleier
  _durchblick(dt, cam, v) {
    const H = this.herd, { E, M } = this.land; this._td = (this._td ?? 1) + dt; if (this._td > 0.12) {
      this._td = 0; const G = this.sicht ||= new Uint8Array(E * E), e = cam.matrixWorld.elements, ex = e[12], ey = e[13], ez = e[14]; if (this._sichtig) G.fill(0); this._sichtig = false; const schon = this._schon ||= new Set(); schon.clear(); const W = 6;
      const ziele = this._ziele(v);
      this._waldrand(ziele, ex, ey, ez);
      for (const u of ziele) { const hoch = ey - u.y, wo = (u.x / 1.5 | 0) * 4096 + (u.z / 1.5 | 0); if (hoch < 4 || schon.has(wo)) continue; schon.add(wo); for (let h = 2.4; h < 12.5 && h < hoch * 0.95; h += 1.7) { const k = h / hoch, px = u.x + (ex - u.x) * k + M, pz = u.z + (ez - u.z) * k + M; if (!this.baumnah[Math.floor(pz) * E + Math.floor(px)]) continue; for (let j = Math.max(0, Math.floor(pz - W)); j <= pz + W && j < E; j++) for (let i = Math.max(0, Math.floor(px - W)); i <= px + W && i < E; i++) { const q = 255 * (1 - Math.hypot(i + 0.5 - px, j + 0.5 - pz) / 7.5); if (q > G[j * E + i]) G[j * E + i] = q; } } this._sichtig = true; }
      const axt = this._axt ||= new Set(); axt.clear();
      for (const u of this.world.units || []) if (u.tree >= 0 && this.world.trees[u.tree]?.r === u.id) {
        const e = this.byId.get(u.tree); if (e) axt.add(e.i);
      }
      for (const f of this.falls) axt.add(f.i);
      for (let i = 0; i < H.n; i++) { const k = H.def[i]; if (k < 0 || k > 5) continue; const w = axt.has(i) ? 1 : 0; if ((H.axt[i] > 0) !== (w > 0)) { H.axt[i] = w; this._dirty = true; } let z = 0; if (this._sichtig) { const a = Math.floor(H.x[i] + M), b = Math.floor(H.z[i] + M); if (a >= 0 && b >= 0 && a < E && b < E) { const q = G[b * E + a]; if (q) z = 1 - smooth(1.0, 2.2, (1 - q / 255) * 7.5 - KRONE[k] * H.sc[i]); } } if (z > 0 && w) z = H.fall[i] > 0.2 ? 0 : Math.min(z, 0.6); H.ziel[i] = z; if (Math.abs(z - H.licht[i]) > 0.01) this._weich = true; }
    }
    if (this.folge) for (const i of this.folge) if (H.ziel[i] !== 1.4 || H.licht[i] !== 1.4) { H.ziel[i] = 1.4; this._weich = true; } // 1,4 = fast nichts mehr davon. Laub zwischen der Folgekamera und ihrem Menschen (folge-kamera.js)
    if (this._weich) { let mehr = false; const d = dt * 3.2; for (let i = 0; i < H.n; i++) { const a = H.licht[i], b = H.ziel[i]; if (a !== b) { H.licht[i] = Math.abs(b - a) <= d ? b : a + Math.sign(b - a) * d; mehr = true; } } this._weich = mehr; if (mehr) this._dirty = true; }
  }
  // Baeume an Haeusern: Ein Modell nennt nur Stelle, Art und Hoehe (Anker 'baum'), hier steht dann ein echter Baum. bauten = BuildingView, setzt stage.js
  _hofbaeume() {
    const B = this.bauten, H = this.herd, hof = this.hof ||= new Map(), da = this._hofDa ||= new Set(); da.clear(); if (!B) return; for (const b of this.world.blds) {
      if (!b || b.prog < 1 || B.opts.hide?.(b)) continue; const r = B.rec.get(b.id), L = r?.q.anchors.baum; if (!L || r.nach) continue; da.add(b.id); if (hof.get(b.id)?.r === r) continue; this._ohneHof(b.id);
      hof.set(b.id, { r, i: L.map((a, k) => { const [x, y, z] = r.W(a), sd = hash2(b.id, k, 17), art = TREES.indexOf(a.art), i = H.add(art, a.form ?? ((sd * 97) | 0) % LEBEND[art], x, y, z, a.yaw ?? sd * 251 % TAU, a.h / TREE_H[art], sd); H.fein[i] = 3; if (r.neu !== undefined || r.hell !== undefined) { (this._jung ||= []).push([i, H.sc[i]]); H.sc[i] *= 0.1; } /* frisch gebaut: Der Baum wird gesetzt und ist nicht auf einen Schlag da */ return i; }) }); this._dirty = true;
    }
    for (const id of hof.keys()) if (!da.has(id)) this._ohneHof(id);
  }
  _ohneHof(id) { const e = this.hof.get(id); if (!e) return; for (const i of e.i) this.herd.kill(i); if (this._jung) this._jung = this._jung.filter(q => !e.i.includes(q[0])); this.hof.delete(id); this._dirty = true; }
  _poll() { this._hofbaeume(); const T = this.world.trees, n = T.length; let s = n; for (let i = 0; i < n; i++) { const t = T[i]; s = (s * 31 + ((t.g ?? 1) * 50 | 0) + (t.st | 0) * 7 + (t.id ?? i)) | 0; } if (s !== this._sig) { const f = this._sig === undefined; this._sig = s; if (!f) this.syncTrees(); } if (this._ver !== this.land.propVersion) { this._ver = this.land.propVersion; this._check(); } }
  dispose() { this.scene.remove(this.group); this.herd.dispose(); this.meadow.setQuality(0); this.material.dispose(); this.opaqueMaterial.dispose(); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
}
export { setSeason, seasonLook, SEASON } from './terrain.js';
