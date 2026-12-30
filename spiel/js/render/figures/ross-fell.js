// Pferde im Bild: Fellfarbe mit dunklen Beinen, Abzeichen und Apfelung, gemusterte Decken mit Falten und Schmutzsaum, wehende Decke, Maehne und Schweif. Haengt an drei Stellen im Material der Figuren (skin.js).
// Alles folgt aus dem Zufallswert der Instanz und dem Ort in Ruhelage: kein zusaetzliches Netz, keine weitere Zeichengruppe. Gerechnet wird nur auf Bildpunkten und Ecken von Pferden.
import * as THREE from '../../../lib/three.webgpu.js';
import { If, uniformArray, vec3, float, mix, smoothstep, step, sin, cos, abs, sign, fract, floor, max, min, dot, normalize, clamp } from '../../../lib/three.tsl.js';
import { U } from '../atmos.js';
import { lin } from './mesh.js';
import { LEINEN } from './farben.js';
import { FELL, LANGHAAR, ZEUG, PFERDE } from './ross-eigen.js';

const V4 = (h, w) => new THREE.Vector4(...lin(h), w);
export const istRoss = pat => step(FELL - 0.5, pat).mul(step(pat, ZEUG + 0.5)), istTier = pat => step(FELL - 0.5, pat).mul(step(pat, LANGHAAR + 0.5));
// Laufweite laengs der Decke: an der Seite nach vorn, um Brust und Hinterhand herum
const umfang = p => p.z.sub(sign(p.z).mul(abs(p.x)));

// ---- Ecken: Tuch und Haar schlagen aus. roh = Ort in Ruhelage, sw = Anteil des Saums, fahrt 0..1 ----
export function rossweht(wp, roh, sw, pat, seed, fahrt, groesse, dreh) {
  const haar = step(pat, LANGHAAR + 0.5), s = umfang(roh), t = U.time.add(seed.mul(37)), hinten = step(roh.z, -0.30).mul(haar);
  // Tuch: schwere Welle vom Bug zum Heck, nur nach aussen, damit kein Bein hindurchkommt. Im Lauf faellt der Saum zurueck und hebt sich im Takt
  const welle = sin(t.mul(7.4).add(s.mul(15)).add(roh.y.mul(5))).toVar(), leise = sin(t.mul(1.7).add(s.mul(9))).toVar(), aus = normalize(dreh(vec3(roh.x.mul(2.4), 0, roh.z.mul(0.5))).add(vec3(1e-4, 0, 0)));
  const hub = welle.mul(0.5).add(0.5).mul(fahrt).mul(0.052).add(leise.mul(0.5).add(0.5).mul(0.010)).mul(float(1).sub(haar.mul(0.55)));
  wp.addAssign(aus.mul(hub.mul(sw)).mul(groesse));
  wp.addAssign(dreh(vec3(0, sin(t.mul(7.4).add(1.1)).mul(0.5).add(0.5).mul(0.030).mul(fahrt), fahrt.mul(-0.050))).mul(sw).mul(float(1).sub(hinten)).mul(groesse));
  // Schweif: Die Welle laeuft von der Ruebe zur Spitze, im Stand traege, im Lauf flatternd
  const w = sin(t.mul(2.1).sub(roh.y.mul(7))).mul(0.030).add(sin(t.mul(8.2).add(roh.y.mul(15))).mul(fahrt).mul(0.045)).mul(sw).mul(hinten);
  wp.addAssign(dreh(vec3(w, w.mul(0.3), w.mul(0.5))).mul(groesse));
}

// ---- Falten der Decke als Hoehe in Einheiten, fuer Relief und Faltentaeler ----
export function deckenfalte(p, wolke, zufall, fahrt) {
  const s = umfang(p), fall = smoothstep(0.70, 0.42, p.y), g = wolke.mul(5).add(zufall.mul(6.28)), zug = sin(U.time.mul(7.4).add(zufall.mul(37)).add(s.mul(34)).add(p.y.mul(9))).mul(fahrt).mul(0.0030);
  return sin(s.mul(52).add(g)).add(sin(s.mul(97).sub(g.mul(1.3))).mul(0.5)).mul(0.0062).add(zug).mul(fall);
}

// ---- Farben. a = Farbe aus den Ecken (beim Fell nur die Dichte), wird ueberschrieben ----
const FARBE = uniformArray(PFERDE.map(([f, , p]) => V4(f, p))), HAAR = uniformArray(PFERDE.map(([, h, , a]) => V4(h, a)));
export function rossfarbe(a, p, pat, sd, wolken, korn, weit, herr, SCHLAMM) {
  If(istTier(pat).greaterThan(0.5), () => {
    const i = floor(fract(sd.mul(7.13).add(0.39)).mul(16)).toInt().toVar(), F = FARBE.element(i).toVar(), H = HAAR.element(i).toVar(), dicht = a.r.toVar(), rausch = korn.r.sub(0.5).toVar();
    If(pat.greaterThan(LANGHAAR - 0.5), () => { a.assign(H.rgb.mul(dicht.mul(1.2)).mul(korn.g.sub(0.5).mul(0.5).add(1))); }).Else(() => {
      const c = F.rgb.toVar(), vorn = step(0, p.z), bein = vorn.mul(2).add(step(0, p.x)), dunkelhaar = min(H.rgb, F.rgb);
      c.mulAssign(rausch.mul(0.34).add(wolken.r.sub(0.5).mul(0.34)).add(korn.b.sub(0.5).mul(0.16)).add(1));
      c.assign(mix(c, c.mul(vec3(1.22, 1.16, 1.06)), smoothstep(0.52, 0.42, p.y).mul(smoothstep(0.34, 0.40, p.y)).mul(0.6)));                               // Bauch und Ellbogen fahler
      c.assign(mix(c, vec3(dot(H.rgb, vec3(0.33))).mul(0.62), H.w.mul(smoothstep(0.52, 0.60, korn.g.mul(0.6).add(wolken.g.mul(0.4)))).mul(0.62)));         // Apfelung
      c.assign(mix(c, dunkelhaar, smoothstep(0.40, 0.24, p.y.add(rausch.mul(0.06))).mul(F.w).mul(0.94)));                                                     // dunkle Beine
      c.assign(mix(c, dunkelhaar, F.w.mul(smoothstep(0.022, 0.010, abs(p.x))).mul(step(0.66, p.y)).mul(step(p.z, 0.25)).mul(0.6)));                         // Aalstrich
      const oy = p.y.sub(0.948), oz = p.z.sub(0.518), t = oy.mul(-0.755).add(oz.mul(0.656)).toVar(), n = oy.mul(0.656).add(oz.mul(0.755)), kopf = step(0.47, p.z).mul(step(0.64, p.y));
      c.mulAssign(float(1).sub(kopf.mul(smoothstep(0.200, 0.285, t)).mul(0.62)));                                                                             // Maul
      // Abzeichen: je Bein gewuerfelt, dazu Stern, Schnippe, Blesse oder Laterne
      const z = fract(sd.mul(31.7).add(bein.mul(0.2371))), z2 = fract(sd.mul(83.3).add(bein.mul(0.619))), rand = rausch.mul(0.030), stiefel = mix(float(0.075), float(0.235), z2), hell = vec3(...lin('#c4bcab'));
      const weiss = step(z, 0.40).mul(smoothstep(0.012, -0.012, p.y.sub(stiefel).add(rand))).mul(step(p.y, 0.36)), b = fract(sd.mul(47.9)), stern = smoothstep(1.15, 0.85, abs(p.x).div(0.017).add(abs(t.sub(0.088)).div(0.030)).add(rausch));
      const breite = select3(b, 0.62, float(0.0075), float(0.0200)), lang = smoothstep(1.12, 0.88, abs(p.x).div(breite.mul(t.mul(1.6).add(0.75))).add(rausch.mul(0.8))).mul(smoothstep(0.035, 0.055, t));
      const blesse = select3(b, 0.42, select3(b, 0.20, float(0), stern), lang).mul(step(-0.022, n)).mul(kopf);
      a.assign(mix(c.mul(dicht), hell.mul(dicht), clamp(weiss.add(blesse), 0, 1)));
    });
    a.mulAssign(smoothstep(0.008, 0.032, weit).mul(0.42).add(1.0)); // von weitem heller: dort mitteln sich Glanzlichter und Muskeln weg und ein Brauner wird zum Schattenriss
  }).Else(() => {
    // Decke in Herrschaftsfarbe (herr = Anteil): schlicht, Ton in Ton gestreift, unten ungefaerbt oder mit hellem Schraegbalken. Oben bleibt immer die Farbe des Herrn
    const s = umfang(p), m = fract(sd.mul(19.31).add(0.17)), leinen = vec3(...lin(LEINEN.dunkel)).mul(0.80), w = korn.r.sub(0.5), weich = max(weit, 0.0015);
    const streif = smoothstep(weich.negate(), weich, sin(s.mul(48)).mul(0.0208)), balken = smoothstep(weich, weich.negate(), abs(s.mul(0.85).add(p.y).sub(select3(p.z, 0, float(0.30), float(0.78)))).sub(0.034)), unten = smoothstep(weich, weich.negate(), p.y.sub(0.475).add(sin(s.mul(48)).mul(0.012)));
    const muster = step(0.5, herr); a.assign(mix(a, a.mul(0.40), streif.mul(muster).mul(step(0.34, m)).mul(step(m, 0.58)))); a.assign(mix(a, leinen, max(unten.mul(step(0.58, m)).mul(step(m, 0.82)), balken.mul(step(0.82, m))).mul(muster)));
    a.assign(mix(a, SCHLAMM.mul(1.15), smoothstep(0.48, 0.29, p.y.add(w.mul(0.22))).mul(fract(sd.mul(41.77)).mul(0.40).add(0.30))));                          // die Strasse am Saum
    a.assign(mix(a, a.mul(vec3(1.18, 1.14, 1.08)), smoothstep(0.62, 0.76, p.y).mul(0.7)));                                                                     // Ruecken von der Sonne gebleicht
  });
}
const select3 = (x, grenze, unter, ueber) => mix(unter, ueber, step(grenze, x));
