// Alter, Nässe und Schnee auf allem Gebauten. Gehört zu material.js: Dort stehen Texturlage, Relief, Fenster und Bewegung, hier steht, wie der Stoff aussieht.
//   stoffEcke(lage) in der Ecke, dann lesen(UV, x, y, los)  Alterskarte und Stoffwerte, dazu die Stellen, an denen Putz ab ist und Bruchstein zum Vorschein kommt
//   witterung({ … })            Farbe, Rauheit und Relief eines Bildpunkts
// Fünf Proben je Bildpunkt: Alterskarte, Flecken und in material.js die Baustoff-Textur mit zwei Nachbarn fürs Relief. Schnee und Schaden lesen je eine dazu, Nässe keine. Was je Haus oder je Stoff gleich ist, rechnet die Ecke.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, If, attribute, varying, ivec2, texture, textureLoad, positionWorld, positionViewDirection, normalView, normalViewGeometry, cameraViewMatrix, transformNormalByInverseViewMatrix, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, abs, dot, normalize, fract, floor, step, select } from '../../lib/three.tsl.js';
import { LAY, LAY_SCALE } from './textures.js';
import { ALT, REIHEN, alterslagen } from './alterung.js';
import { U, noiseTex } from './atmos.js';

const { DACH, STROH, STEIN, PUTZ, HOLZ, KEINS } = ALT;
// Eigenschaften je Texturlage, Werte aus docs/KUNST.md Abschnitt 6. Reihenfolge wie LAY, 22 Eintraege (20 Fenster, 21 Glut)
// rau = Rauheit | fuss = Schlamm am Wandfuss | moos | krone = oben ausgeblichen | spur = wie stark Fuhren, Bauabschnitte und Regenlaeufer zeichnen | alt = Lage der Alterskarte
const STOFF = [
  //  rau  fuss moos  krone spur  alt
  [0.88, 1, 0.45, 0.2, 0.6, STEIN],   // PLAIN
  [0.86, 1, 0.70, 1.0, 1.0, STEIN],   // ASHLAR
  [0.93, 1, 0.75, 1.0, 1.0, STEIN],   // RUBBLE
  [0.90, 1, 0.45, 1.0, 1.0, PUTZ],    // PLASTER
  [0.82, 1, 0.20, 0.5, 1.0, HOLZ],    // TIMBER
  [0.83, 1, 0.20, 0.5, 0.9, HOLZ],    // PLANKS
  [0.70, 0, 0.42, 0.0, 1.0, DACH],    // TILE
  [0.55, 0, 0.45, 0.0, 0.9, DACH],    // SLATE
  [0.98, 0, 0.70, 0.0, 1.0, STROH],   // THATCH
  [0.84, 0, 0.75, 0.0, 1.0, DACH],    // SHINGLE
  [0.97, 0, 0.0, 0.0, 0.0, KEINS],    // SOIL
  [0.90, 1, 0.50, 0.5, 0.6, STEIN],   // COBBLE
  [0.92, 0, 0.0, 0.0, 0.0, KEINS],    // CLOTH
  [0.60, 0, 0.0, 0.0, 0.0, KEINS],    // METAL
  [0.98, 0, 0.0, 0.0, 0.0, KEINS],    // STRAW
  [0.85, 0, 0.0, 0.0, 0.0, KEINS],    // LEAF
  [0.90, 0, 0.35, 0.3, 0.6, HOLZ],    // BARK
  [0.92, 1, 0.55, 0.6, 0.6, STEIN],   // ROCK
  [0.88, 1, 0.10, 0.4, 0.4, HOLZ],    // WICKER
  [0.75, 1, 0.45, 0.8, 0.9, STEIN],   // BRICK
  [0.50, 0, 0.0, 0.0, 0.0, KEINS],    // GLOW
  [0.90, 0, 0.0, 0.0, 0.0, KEINS],    // EMBER
];
// Die Werte einer Lage reisen als zwei Zahlen aus der Ecke mit, denn sie sind je Dreieck gleich: x = Lage + 0,4 Rauheit, y = Alterslage, Schlammfuss, Krone, Spur und Moos zu 3, 1, 4, 4 und 4 Bit. Das spart im Bildpunkt das Nachschlagen und dem Farbwert eine Abhaengigkeit
const stoffTex = (() => { const n = STOFF.length, d = new Float32Array(n * 4), v = x => Math.round(x * 15); STOFF.forEach(([rau, fuss, moos, krone, spur, alt], i) => d.set([i + 0.4 * rau, alt + 8 * fuss + 16 * v(krone) + 256 * v(spur) + 4096 * v(moos), 0, 1], i * 4)); const t = new THREE.DataTexture(d, n, 1, THREE.RGBAFormat, THREE.FloatType); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
export const stoffEcke = lage => textureLoad(stoffTex, ivec2(lage.add(0.5).toInt(), 0)).xy; // nur in der Ecke
let _alt = null; const altTex = () => (_alt ||= alterslagen());

const FUGE = vec3(0.40, 0.35, 0.27), SCHLAMM = vec3(0.068, 0.057, 0.044), MOOS = vec3(0.110, 0.125, 0.040), FLECHTE = vec3(0.128, 0.118, 0.066), SCHNEE = vec3(0.80, 0.86, 0.95), GRAU = vec3(0.3, 0.59, 0.11), NASSHIMMEL = vec3(0.39, 0.42, 0.45);
const PUTZLOCH = LAY_SCALE[LAY.PLASTER] / LAY_SCALE[LAY.RUBBLE];
export { PUTZLOCH };
// Normale in der Welt aus der ohnehin vorhandenen Ansichtsnormale, im Vertex-Shader gerechnet
export const normalWelt = () => normalize(varying(transformNormalByInverseViewMatrix(normalViewGeometry, cameraViewMatrix)));

// Los des Hauses 0..1 für Alter und Farbe. fest = der Bau steht (buildings.js): Dann zählt der Ort mit, und Nachbarn fallen sicher verschieden aus. Gerät und Waren behalten ihren Zufall, sonst wechselten sie im Fahren die Farbe
export const hauslos = (zufall, fest) => (fest ? fract(attribute('iR0', 'vec4').w.mul(0.1353).add(attribute('iR2', 'vec4').w.mul(0.0893)).add(fract(zufall).mul(0.3))) : fract(zufall));

// Was fuer das ganze Haus gilt, in der Ecke gerechnet: Ton (Waende 7 Prozent hell und 6 im Farbstich, Daecher viel staerker) und wie viel ausgebessert ist. Nicht jedes Haus hat Flicken
export const hauston = (lage, los) => { const l = lage.add(0.5).floor(), dach = step(5.5, l).mul(step(l, 9.5)), alt = step(l, 11.5).add(step(15.5, l)).mul(step(l, 19.5)).mul(step(0.5, abs(l.sub(10)))), s = los.sub(0.5); return mix(vec3(1), vec3(s.mul(-0.12).add(1), 1, s.mul(0.12).add(1)).mul(float(1.04).sub(fract(los.mul(3.77)).sub(0.40).mul(mix(float(0.14), float(0.50), dach)))), alt); };
export const hausflicken = (lage, los) => smoothstep(0.20, 0.34, fract(los.mul(11.3)).add(step(lage, 5.5).mul(0.5)));

// Versatz der Dachtextur je Haus, in der Ecke gerechnet: ganze Ziegelbreiten und ganze Reihen, damit die Traufe eine volle Reihe behält
export const dachversatz = (lage, los) => {
  const l = lage.add(0.5).floor(), dach = step(5.5, l).mul(step(l, 9.5)), reihen = select(l.lessThan(6.5), float(16), select(l.lessThan(7.5), float(18), select(l.lessThan(8.5), float(1), float(14))));
  return vec2(floor(fract(los.mul(13.7)).mul(18)).div(18), floor(fract(los.mul(29.3)).mul(reihen)).div(reihen)).mul(dach);
};

// los = Zufall des Hauses 0..1 (ohne Instanzen 0,5), vx und vy = Werte aus stoffEcke. Gibt die Alterskarte A, die Stoffwerte und lay(l), mass: Lage und Massstab fuer die Baustoff-Textur
export function lesen(UV, vx, vy, los) {
  const li = vx.add(0.5).floor(), z = vy.add(0.5).floor().toVar(), teil = (von, n) => floor(z.div(von)).mod(n), alt = teil(1, 8), stein = step(2.5, alt).mul(step(alt, 3.5)), putz = step(3.5, alt).mul(step(alt, 4.5));
  const A = texture(altTex(), UV.mul(mix(mix(float(0.25), float(1 / 9), stein), float(0.4), putz)).add(vec2(fract(los.mul(7.9)), floor(fract(los.mul(17.3)).mul(REIHEN)).div(REIHEN)))).depth(alt.toInt()).toVar(), loch = step(0.5, A.a).mul(putz).toVar();
  return { li, A, rau: vx.sub(li).div(0.4), fuss: teil(8, 2), krone: teil(16, 16).div(15), spur: teil(256, 16).div(15), moos: teil(4096, 16).div(15), stein, putz, loch, lay: l => select(loch.greaterThan(0.5), float(LAY.RUBBLE), l), mass: loch.mul(PUTZLOCH - 1).add(1) };
}

// Schneedecke auf nach oben zeigenden Flaechen, fuer Teile ohne Alterskarte (sturm-feld-modelle.js)
export const snowMask = Fn(() => {
  const n = texture(noiseTex, positionWorld.xz.mul(0.21)).g, s = smoothstep(0.2, 0.85, U.snow);
  return smoothstep(0, 0.16, normalWelt().y.add(n.sub(0.5).mul(mix(float(0.5), float(0.3), s))).sub(mix(float(0.62), float(0.40), s))).mul(smoothstep(0, 0.55, U.snow.mul(1.25).sub(n.mul(0.35))));
});

// roh = Farbe des Bauteils, tx = Baustoff-Textur, ao, L = lesen(…), los = Zufall des Hauses oder null, flicken = 0 bis 1 aus hausflicken oder null, hoch = Hoehe ueber dem Fuss oder null, bodenlos, schaden
// Gibt { farbe: rgb und Rauheit, relief: wie viel vom Relief der Textur noch zu sehen ist }
export function witterung({ roh, tx, ao, L, los, flicken, hoch, bodenlos, schaden, nw: nwIn = null, wetter = true, einfach = false }) {
  const relief = float(1).toVar();
  const farbe = Fn(() => {
    const wp = positionWorld, nw = (nwIn || normalWelt()).toVar();
    if (einfach) {
      const alb = roh.mul(tx.rgb.mul(2)).mul(mix(float(1), ao, 0.45)).toVar();
      const rau = L.rau.sub(tx.a.sub(0.5).mul(0.10)).toVar();
      if (wetter) If(U.wet.add(U.snow).greaterThan(0.001), () => {
        const w = texture(noiseTex, wp.xz.mul(0.09)), naesse = U.wet.mul(float(1).sub(U.snow)).toVar(), schnee = float(0).toVar();
        If(U.snow.greaterThan(0.001), () => {
          const n2 = texture(noiseTex, wp.xz.mul(0.37).add(wp.yy.mul(0.2))), s = smoothstep(0.2, 0.85, U.snow).toVar(), n = w.g.mul(0.45).add(n2.g.mul(0.55)).toVar(), duenn = float(1).sub(s);
          const menge = U.snow.mul(1.45).sub(n.mul(0.62)).sub(clamp(nw.z.mul(0.9).add(nw.x.mul(0.35)), -0.35, 0.8).mul(duenn).mul(0.34)).sub(tx.a.sub(0.45).mul(duenn.mul(0.34).add(0.03))).add(0.06);
          const halt = nw.y.add(n.sub(0.5).mul(mix(float(0.5), float(0.42), s))).sub(mix(float(0.62), float(0.40), s));
          schnee.assign(smoothstep(0, 0.16, halt).mul(smoothstep(0.02, 0.30, menge)));
          naesse.assign(max(naesse, smoothstep(0.02, 0.2, U.snow).mul(smoothstep(0.98, 0.7, U.snow)).mul(smoothstep(0.2, 0.6, nw.y)).mul(0.8)));
        });
        alb.mulAssign(mix(vec3(1), vec3(0.67), naesse));
        alb.assign(mix(alb, SCHNEE.mul(w.g.mul(0.22).add(0.86)).mul(tx.a.mul(0.05).add(0.97)), schnee.mul(0.95)));
        relief.mulAssign(float(1).sub(schnee.mul(0.78)));
        rau.assign(mix(rau.sub(naesse.mul(0.28)), float(0.9), schnee));
      });
      return vec4(alb, clamp(rau, 0.22, 1));
    }
    const { li, A, rau: grund, fuss: erdig, stein, putz, loch } = L, krone = L.krone.toVar(), spur = L.spur.toVar(), dach = step(5.5, li).mul(step(li, 9.5)).toVar(), stroh = step(7.5, li).mul(step(li, 8.5)), blatt = step(14.5, li).mul(step(li, 15.5)).toVar(), ziegel = step(18.5, li).mul(step(li, 19.5));
    const h1 = los || float(0.5);
    const alb = roh.mul(tx.rgb.mul(2)).toVar();
    alb.assign(mix(alb, FUGE, ziegel.mul(float(1).sub(clamp(tx.a.div(0.6), 0, 1)))));            // Kalkfuge im Backstein, unabhaengig von der Steinfarbe
    alb.mulAssign(mix(float(1), ao, 0.45));                                       // Kontaktschatten auch im Sonnenlicht
    // Fleckenprobe in Weltkoordinaten. Waende bekommen die Flecken aus Laenge und Hoehe, Boeden und Daecher aus der Aufsicht. Ein gemeinsamer Schnitt ergaebe schraege Streifen an der Wand
    const steil = smoothstep(0.62, 0.30, abs(nw.y)).toVar(), quer = wp.x.sub(wp.z).toVar(), wand = steil.greaterThan(0.5);
    const w = texture(noiseTex, select(wand, vec2(wp.x.add(wp.z), wp.y.add(quer.mul(0.12))), wp.xz.add(wp.yy.mul(vec2(0.7, 0.4)))).mul(0.09)).toVar(); alb.mulAssign(w.r.mul(0.34).add(0.83));

    const gealtert = step(0.002, spur);
    // Abgeplatzter Putz: dahinter Bruchstein im Schatten der Bruchkante, der Rand des Putzes hell
    alb.mulAssign(mix(vec3(1), mix(vec3(0.44, 0.42, 0.40), vec3(0.66, 0.64, 0.61), smoothstep(0.50, 0.66, A.a)), loch)); alb.mulAssign(smoothstep(0.38, 0.50, A.a).mul(putz).mul(loch.oneMinus()).mul(0.10).add(1));
    // Fuhren, Bauabschnitte und Regenlaeufer
    alb.mulAssign(A.r.sub(0.5).mul(3.4).mul(spur).mul(mix(float(0.6), float(1), max(steil, dach))).add(1).clamp(0.34, 1.6));
    // Ausgebessert: neue Ziegel und Schindeln, frisches Stroh, am Stein ein Rest Kalkputz. Nicht jedes Haus hat das, und nicht gleich viel
    const flick = smoothstep(0.30, 0.62, A.a.add(tx.a.sub(0.5).mul(mix(float(0.10), float(0.55), stein)))).mul(max(dach, steil.mul(step(0.5, li)).mul(step(li, 2.5)).mul(0.92))).mul(flicken || 1).toVar(), hell = dot(alb, GRAU).toVar();
    const patina = clamp(A.g.sub(0.36).mul(1.15).add(w.r.sub(0.5).mul(1.3)).add(mix(float(0.42), h1.mul(0.86).add(0.02), dach)), 0, 1).mul(gealtert).mul(float(1).sub(flick.mul(0.62))).mul(float(1).sub(loch.mul(0.7))).toVar();
    alb.assign(mix(alb, hell.mul(mix(vec3(0.70, 0.665, 0.60), vec3(1.02, 0.93, 0.78), dach)), patina.mul(mix(float(0.78), mix(float(0.76), float(0.52), stroh), dach)))); // Dach vergraut und verblasst, Stein und Putz werden schmutzig, Holz silbrig
    alb.assign(mix(alb, mix(alb.mul(mix(vec3(1.24, 1.10, 1.0), vec3(1.42, 1.28, 0.98), stroh)), dot(roh, GRAU).mul(vec3(1.36, 1.29, 1.13)).mul(w.g.mul(0.36).add(tx.g.mul(0.35)).add(0.63)).mul(A.r.sub(0.5).mul(2.2).add(1)).mul(float(1.04).sub(patina.mul(0.22))), stein), flick.mul(mix(float(0.9), float(0.86), stein))));
    relief.assign(float(1).sub(flick.mul(stein).mul(0.72)));
    // Oben ausgeblichen: Mauerkronen, Absaetze und Gesimse hell und blass
    alb.assign(mix(alb, vec3(dot(alb, GRAU)).mul(vec3(1.30, 1.27, 1.19)), smoothstep(0.45, 0.85, nw.y).mul(krone).mul(0.42)));
    // Schlammfuss: 0,35 bis 0,6 hoch, ausgefranst an den Steinen entlang, ganz unten Spritzwasser
    const fuss = float(0).toVar(), schlamm = () => alb.mul(0.113).add(dot(alb, GRAU).mul(0.049)).add(SCHLAMM.mul(0.55)); // ein Rest der Wandfarbe unter dem Schlamm
    if (hoch) {
      const h = hoch.sub(tx.a.sub(0.5).mul(0.14)), kante = float(0.5).sub(A.r).mul(1.1).add(A.b.sub(0.3).mul(0.22)).add(w.g.sub(0.5).mul(0.7)).add(0.46);
      fuss.assign(smoothstep(kante, kante.sub(0.26), h).mul(steil).mul(erdig).mul(float(1).sub(bodenlos)));
      alb.assign(mix(alb, schlamm(), fuss.mul(0.92))); alb.mulAssign(float(1).sub(smoothstep(0.16, 0.02, h).mul(fuss).mul(0.2)));
    } else {
      // Der Mauersockel ist die einzige Flaeche mit leichtem Anlauf (Normale 0,13 bis 0,19 nach oben). Nur dort reicht der Fuss hoch, Zinnenfuesse und Stufen bleiben sauber
      const anlauf = smoothstep(0.05, 0.11, nw.y), a = ao.add(A.r.sub(0.5).mul(0.24)).add(w.g.sub(0.5).mul(0.12)).add(tx.a.sub(0.5).mul(0.06));
      fuss.assign(smoothstep(mix(float(0.68), float(0.96), anlauf), mix(float(0.50), float(0.76), anlauf), a).mul(steil).mul(erdig).mul(float(1).sub(bodenlos)));
      alb.assign(mix(alb, schlamm(), fuss.mul(0.80)));
    }
    // Moos: Nordseiten, flache Flaechen, feuchte Ecken und der Fuss, zuerst in den Fugen. Auf Ziegel und Schiefer als graugruene Flechte, sattes Gruen auf Rot wird aus der Ferne zu Tarnflecken
    const feucht = smoothstep(0.15, 0.7, nw.z.negate()).mul(0.62).add(smoothstep(0.5, 0.9, nw.y).mul(0.30)).add(fuss.mul(0.35)).add(smoothstep(0.9, 0.6, ao).mul(0.35)).toVar();
    const moos = smoothstep(0.38, 0.56, w.g.mul(0.60).add(A.b.mul(0.34)).add(feucht.mul(0.28)).sub(tx.a.sub(0.5).mul(0.22))).mul(clamp(feucht.mul(1.6), 0, 1)).mul(L.moos).mul(float(1).sub(bodenlos)).toVar();
    alb.assign(mix(alb, mix(MOOS, FLECHTE, step(5.5, li).mul(step(li, 7.5))).mul(tx.rgb.mul(0.9).add(0.7)).mul(float(1).sub(fuss.mul(0.55))), moos));
    // Schaden: Russ und dunkle Risse
    If(schaden.greaterThan(0.001), () => {
      const crack = smoothstep(0.02, 0, abs(texture(noiseTex, wp.xy.add(wp.zz).mul(0.23)).g.sub(0.5))).add(smoothstep(0.62, 0.4, w.g));
      alb.mulAssign(float(1).sub(clamp(crack, 0, 1).mul(schaden).mul(0.62)));
    });

    const rau = grund.sub(tx.a.sub(0.5).mul(0.10)).sub(fuss.mul(0.08)).add(moos.mul(0.10)).add(patina.mul(0.06)).toVar();
    // Wetter. Ohne opts.wetter entfällt der ganze Zweig im trockenen Sommer bereits beim Uebersetzen
    if (wetter) If(U.wet.add(U.snow).greaterThan(0.001), () => {
      const glatt = smoothstep(0.90, 0.66, grund).mul(dach).toVar(), naesse = U.wet.mul(float(1).sub(U.snow)).toVar(), schnee = float(0).toVar();
      // Schnee: haelt auf allem, was nach oben zeigt. Taut zuerst auf der Suedseite und auf den Ziegelkoepfen, bleibt in den Reihen und auf der Nordseite liegen. Ringsum ist das Dach nass
      If(U.snow.greaterThan(0.001), () => {
        const n2 = texture(noiseTex, wp.xz.mul(0.37).add(wp.yy.mul(0.2))), s = smoothstep(0.2, 0.85, U.snow).toVar(), n = w.g.mul(0.45).add(n2.g.mul(0.55)).toVar(), duenn = float(1).sub(s);
        const menge = U.snow.mul(1.45).sub(n.mul(0.62)).sub(clamp(nw.z.mul(0.9).add(nw.x.mul(0.35)), -0.35, 0.8).mul(duenn).mul(0.34)).sub(tx.a.sub(0.45).mul(duenn.mul(0.34).add(0.03))).add(0.06);
        const halt = nw.y.add(n.sub(0.5).mul(mix(float(0.5), float(0.42), s))).sub(mix(float(0.62), float(0.40), s));
        schnee.assign(smoothstep(0, 0.16, halt).mul(smoothstep(0.02, 0.30, menge)));
        naesse.assign(max(naesse, smoothstep(0.02, 0.2, U.snow).mul(smoothstep(0.98, 0.7, U.snow)).mul(smoothstep(0.2, 0.6, nw.y)).mul(0.8)));
      });
      // Regen: Poroeses saugt sich voll und wird dunkel, zuerst in den Laeufern. Ziegel und Schiefer bekommen eine Wasserhaut und spiegeln den Himmel, je flacher der Blick, desto mehr, auf den Ziegelkoepfen zuerst
      const flach = float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)).toVar();
      alb.mulAssign(mix(vec3(1), mix(vec3(0.67), vec3(0.84, 0.72, 0.68), glatt).sub(smoothstep(0.52, 0.30, A.r).mul(steil).mul(0.14)), naesse.mul(blatt.mul(0.5).oneMinus())));
      alb.assign(mix(alb, NASSHIMMEL, naesse.mul(glatt).mul(flach.mul(flach).mul(0.34).add(0.015)).mul(tx.a.mul(0.9).add(0.35)).mul(w.g.add(0.5)).clamp(0, 0.32)));
      alb.assign(mix(alb, SCHNEE.mul(w.g.mul(0.22).add(0.86)).mul(tx.a.mul(0.05).add(0.97)), schnee.mul(0.95)));
      relief.mulAssign(float(1).sub(schnee.mul(0.78)));
      rau.assign(mix(rau.sub(naesse.mul(mix(float(0.28), w.g.mul(0.12).add(0.20), glatt))), float(0.9), schnee));
    });
    return vec4(alb, clamp(rau, 0.22, 1));
  })().toVar();
  return { farbe, relief: farbe.w.mul(0).add(relief) }; // erst die Farbe, dann das Relief: Es wird dort gesetzt
}
