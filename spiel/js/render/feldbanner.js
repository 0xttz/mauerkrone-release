// Feldbanner der Fähnlein: Tuch und Stange als Material für die Instanzen aus verband.js (VerbandBild.bild schreibt die Puffer).
//   const [holz, tuch] = bannerStoffe(wappenbild(w)), netz = bannerNetz()
// Puffer je Banner: iP = Fuß der Stange, Länge · iD = Richtung der Stange, Nummer des Wappens (-1 = keines) · iF = Wehrichtung am Boden (x, z), Länge und Höhe des Tuchs · iT = Farbe, Zufall
//                   iS = Spannung (0 schlaff, 1 steif im Wind), Form (0 Banner, 1 Schwalbenschwanz, 2 Wimpel), 1 / Vergrößerung, Stangenlänge ohne Vergrößerung
// Schweres Wolltuch: Es hängt an Laschen, die Wellen laufen von der Stange zum freien Ende, bei Flaute fällt es in Zugfalten zusammen. Die Normale kommt aus derselben Formel, deshalb sind die Falten weich.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, interleavedGradientNoise, screenCoordinate, attribute, varying, texture, positionGeometry, positionWorld, cameraViewMatrix, faceDirection, vec2, vec3, vec4, float, mix, smoothstep, step, clamp, max, abs, fract, normalize, sin, cos, cross, dot, floor } from '../../lib/three.tsl.js';
import { U, noiseTex, cloudShadow, shadowWithClouds } from './atmos.js';
import { boe, MITTEL } from './boe.js';
import { lin } from './kit.js';
import { PARTEIEN } from '../data/parteien.js';
import { LORDS } from '../data/lords.js';
import { arms } from '../ui/art/arms.js';

// Genug Felder für weiche Wellen: rund 700 Dreiecke je Banner, bei zwanzig Fähnlein weniger als drei Soldaten der feinsten Stufe
export const bannerNetz = () => new THREE.PlaneGeometry(1, 1, 36, 10).translate(0.5, 0.5, 0);

// Wappen aller Spieler in einem Bild, vier mal zwei Felder. Gezeichnet wird, sobald der Browser die Schilde geladen hat, bis dahin weht glattes Tuch
export function wappenbild(w) {
  if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  w.pl.slice(0, 8).forEach((p, i) => { const A = p && (p.arms || PARTEIEN[p.partei]?.wappen || LORDS[p.lord]?.arms); if (!A) return; const b = new Image(); b.onload = () => { x.drawImage(b, i % 4 * 256 + 22, (i >> 2) * 256 + 1, 212, 254); t.needsUpdate = true; }; b.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(arms(A, { size: 212 })); }); return t;
}

export function bannerStoffe(bild) {
  const P = attribute('iP', 'vec4'), D = attribute('iD', 'vec4'), F = attribute('iF', 'vec4'), T = attribute('iT', 'vec4'), Q = attribute('iS', 'vec4'), q = positionGeometry, vT = varying(T), vQ = varying(Q), vF = varying(F), vZ = varying(D.w), uv = varying(q.xy);
  const tuch = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.94 });

  // ---- Form: Punkt (x von der Stange zum freien Ende, y von unten nach oben) im Raum. Drei Aufrufe geben Ort und Normale ----
  const zug = clamp(Q.x.mul(U.wet.mul(-0.5).add(1)).mul(boe(P.xz).sub(MITTEL).mul(0.42).add(sin(U.time.mul(1.71).add(T.w.mul(67))).mul(0.09)).add(1)), 0.05, 1), schlaff = float(1).sub(zug), t = U.time.mul(3.3).add(U.windT.mul(1.9)).add(T.w.mul(40));
  const welle = (x, y) => { // Ausschlag quer zum Tuch, bezogen auf seine Länge
    const u = float(1).sub(y), frei = x.mul(float(1.4).sub(x.mul(0.4))), gross = sin(t.sub(x.mul(6.6)).sub(u.mul(1.5))), klein = sin(t.mul(1.43).sub(x.mul(12.5)).add(y.mul(2.4))), zugfalte = sin(x.mul(17).add(u.mul(x.mul(5).add(2.2))).add(T.w.mul(20)).add(sin(t.mul(0.4)).mul(0.5)));
    return frei.mul(gross.mul(zug.mul(0.058).add(0.046)).add(klein.mul(zug.mul(0.022).add(0.006)))).add(zugfalte.mul(schlaff.mul(0.052).add(0.006)).mul(smoothstep(0, 0.22, x)));
  };
  const punkt = (x, y, spitze, mass) => {
    const w = schlaff.mul(1.2).mul(x.mul(0.7).add(0.42)), l = x.mul(mass.x), quer = welle(x, y).mul(mass.x); // schlaffes Tuch hängt am freien Ende steiler als an der Stange
    return spitze.sub(D.xyz.mul(float(1).sub(y).mul(mass.y).add(0.06))).add(vec3(F.x.mul(cos(w)), sin(w).negate(), F.y.mul(cos(w))).mul(l)).add(vec3(F.y.negate(), 0, F.x).mul(quer));
  };
  // Aus der Ferne wächst das Banner, damit man es findet. In die Schattenkarte gehören nur die wahren Maße, im selben Takt
  const nah = P.xyz.add(D.xyz.mul(P.w)); tuch.positionNode = punkt(q.x, q.y, nah, F.zw); tuch.castShadowPositionNode = punkt(q.x, q.y, P.xyz.add(D.xyz.mul(Q.w)), F.zw.mul(Q.z));
  const e = 0.012, vN = varying(Fn(() => { const m = punkt(q.x, q.y, nah, F.zw).toVar(); return normalize(cross(punkt(q.x.add(e), q.y, nah, F.zw).sub(m), punkt(q.x, q.y.add(e), nah, F.zw).sub(m))); })()), vH = varying(welle(q.x, q.y).div(zug.mul(0.045).add(0.05)));

  // ---- Umriss: Gattung, Laschen an der Stange, ausgefranstes freies Ende ----
  const y = abs(uv.y.sub(0.5)).mul(2), kerbe = step(uv.x.sub(0.68).div(0.32), y), keil = step(y, float(1).sub(uv.x.mul(0.93))), faden = fract(sin(floor(uv.y.mul(84)).mul(12.9898).add(vT.w.mul(78))).mul(43758.5453)), riss = texture(noiseTex, vec2(uv.y.mul(0.55).add(vT.w.mul(7)), vT.w)).g;
  const franse = step(uv.x, float(0.995).sub(faden.mul(smoothstep(0.62, 0.95, vQ.z).mul(0.022))).sub(smoothstep(0.52, 0.72, riss).mul(0.075))), lasche = step(0.030, uv.x).add(step(fract(uv.y.mul(6).add(0.22)), 0.44)).min(1);
  tuch.maskNode = mix(mix(float(1), kerbe, step(0.5, vQ.y)), keil, step(1.5, vQ.y)).mul(franse).mul(lasche).greaterThan(0.5);
  tuch.maskShadowNode = tuch.maskNode.and(interleavedGradientNoise(screenCoordinate.xy).lessThan(vQ.z)); // feste Deckung je Schattentexel: von weitem lässt dünnes Tuch Licht durch

  // ---- Farbe: gefärbte Wolle mit genähtem Saum, Wappen aufgenäht, unten und am freien Ende verschmutzt ----
  const L = uv.x.mul(vF.z).mul(vQ.z), H = uv.y.mul(vF.w).mul(vQ.z), korn = texture(noiseTex, vec2(L, H).mul(0.55).add(vT.w.mul(13))).toVar(), web = texture(noiseTex, vec2(L.mul(3.7), H.mul(3.7))).g.sub(0.5), farbe = Fn(() => {
    const c = vT.xyz.toVar(), w = korn.r.sub(0.5), rand = smoothstep(0.86, 0.885, y).mul(step(vQ.y, 0.5)).add(smoothstep(0.058, 0.046, uv.x)).add(smoothstep(0.945, 0.957, uv.x).mul(step(vQ.y, 0.5))).clamp(0, 1), naht = smoothstep(0.016, 0.006, abs(y.sub(0.855))).mul(step(vQ.y, 0.5)).mul(step(0.45, fract(L.mul(16)))).mul(step(0.05, uv.x)).mul(step(uv.x, 0.95));
    c.mulAssign(w.mul(0.75).add(web.mul(0.35)).add(1)); c.assign(mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))).mul(vec3(1.05, 1, 0.92)).mul(1.15), smoothstep(-0.02, 0.22, w).mul(0.28))); // fleckig verschossen
    c.assign(mix(c, c.mul(0.46), rand.mul(0.8))); c.assign(mix(c, vec3(0.62, 0.53, 0.36), naht.mul(0.55)));
    const g = mix(float(0.80), float(0.6), step(1.5, vQ.y)), mitte = mix(float(0.62), float(0.42), step(1.5, vQ.y)), sx = uv.x.mul(vF.z).div(vF.w).sub(mitte).div(g), sy = uv.y.sub(0.5).div(g);
    if (bild) {
      const a = sx.add(0.5), b = sy.add(0.5), drin = step(0, a).mul(step(a, 1)).mul(step(0, b)).mul(step(b, 1)).mul(step(0, vZ)), z = vZ.add(0.5).floor(), s = z.mod(4), r = z.div(4).floor(), p = texture(bild, vec2(s.add(clamp(a, 0.01, 0.99)).div(4), float(1).sub(r.add(float(1).sub(clamp(b, 0.01, 0.99))).div(2)))); c.assign(mix(c, p.rgb.mul(w.mul(0.5).add(web.mul(0.3)).add(0.94)), p.a.mul(drin)));
    }
    // Wer kein Wappen führt, näht eine Raute aus Leinen auf: Man sieht, dass es ein Feldzeichen ist, und die Farbe bleibt die des Herrn
    const ra = abs(sx).mul(1.25).add(abs(sy)), raute = step(ra, 0.46).mul(max(step(0.27, ra), step(ra, 0.13))).mul(step(vZ, -0.5)); c.assign(mix(c, vec3(0.66, 0.59, 0.45).mul(w.mul(0.6).add(web.mul(0.4)).add(0.95)), raute.mul(0.9)));
    const dreck = smoothstep(0.42, -0.02, uv.y.add(w.mul(0.7))).mul(0.62).add(smoothstep(0.80, 1.04, uv.x.add(w.mul(0.4))).mul(0.35)).clamp(0, 0.8); c.assign(mix(c, vec3(...lin('#4a3f30')).mul(1.3), dreck));
    return c.mul(c.mul(0.2).add(0.44)).mul(mix(float(1), float(0.64), U.wet));
  })().toVar();
  // Faltentäler dunkler, auf jeder Seite des Tuchs die ihren
  const tal = smoothstep(-0.95, 0.75, vH.mul(faceDirection)).mul(0.62).add(0.46); tuch.colorNode = farbe.mul(tal); tuch.aoNode = tal;
  const n = normalize(vN).mul(faceDirection); tuch.normalNode = normalize(cameraViewMatrix.mul(vec4(n.add(vec3(web, korn.g.sub(0.5), web.negate()).mul(0.22)), 0)).xyz);
  // Gegenlicht: Die Sonne scheint durch, Saum und Schmutz bleiben dunkel. Dazu ein Hauch Eigenlicht, von weitem mehr, damit der Herr erkennbar bleibt
  tuch.emissiveNode = farbe.mul(U.sunCol).mul(max(dot(n, U.sunDir).negate(), 0)).mul(cloudShadow(positionWorld)).mul(float(1).sub(U.night.mul(0.92))).mul(0.85).mul(tal).add(vT.xyz.mul(tal).mul(mix(mix(float(0.15), float(0.07), smoothstep(0.62, 1, vQ.z)), float(0.045), U.night))); tuch.receivedShadowNode = shadowWithClouds;

  // ---- Stange ----
  const holz = new THREE.MeshStandardNodeMaterial({ roughness: 0.8 }), n0 = normalize(cross(D.xyz, vec3(0.31, 0.1, 0.94))), n1 = cross(D.xyz, n0), stange = lang => P.xyz.add(D.xyz.mul(q.y.mul(lang))).add(n0.mul(q.x)).add(n1.mul(q.z));
  holz.positionNode = stange(P.w); holz.castShadowPositionNode = stange(Q.w); holz.normalNode = normalize(cameraViewMatrix.mul(vec4(n0.mul(varying(q.x)).add(n1.mul(varying(q.z))), 0)).xyz);
  const kopf = smoothstep(0.965, 0.97, varying(q.y)); holz.colorNode = mix(vec3(...lin('#5a4632')), vec3(...lin('#c39a45')), kopf); for (const m of [holz, tuch]) { m.transparent = true; m.depthWrite = true; m.forceSinglePass = true; } return [holz, tuch]; // erst nach den Umrissen verdeckter Leute gezeichnet, sonst schienen sie durch das eigene Tuch
}
