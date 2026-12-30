// Tiere im Bild: Fell und Gefieder je Tier, Jungtiere, Hoerner. Haengt an drei Stellen im Material der Figuren (skin.js), gerechnet wird nur auf Ecken und Bildpunkten von Tieren (Kennung in tier-eigen.js).
// Alles folgt aus dem Zufallswert der Instanz, ihrer Groesse und dem Ort in Ruhelage: kein zusaetzliches Netz, keine weitere Zeichengruppe.
import * as THREE from '../../../lib/three.webgpu.js';
import { uniformArray, vec3, float, mix, smoothstep, step, sin, abs, sign, fract, floor, min, max, dot, clamp, varying } from '../../../lib/three.tsl.js';
import { U } from '../atmos.js';
import { lin } from './mesh.js';
import { VIEH, ARTEN, JE, FELLE, MASSE, JUNG } from './tier-eigen.js';

const V4 = (h, w) => new THREE.Vector4(...lin(h), w), alle = f => ARTEN.flatMap(a => FELLE[a].map(f));
export const istVieh = pat => step(VIEH - 0.5, pat);
const artVon = pat => floor(pat.sub(VIEH).add(0.02).mul(0.5)).toInt(), jung = groesse => step(groesse, JUNG);
const R = uniformArray(ARTEN.map(a => new THREE.Vector4(...MASSE[a].r))), G = uniformArray(ARTEN.map(a => new THREE.Vector4(...MASSE[a].g, ...MASSE[a].h))), ist = (art, ...L) => L.map(n => step(abs(art.toFloat().sub(ARTEN.indexOf(n))), 0.5)).reduce((a, b) => a.add(b));

// ---- Ecken in Ruhelage: Jungtiere mit grossem Kopf und schmalem Leib, Hoerner und Leibesfuelle je Tier ----
export function tierform(p, pat, seed, groesse) {
  const art = artVon(pat).toVar(), M = R.element(art).toVar(), K = G.element(art).toVar(), j = jung(groesse).toVar(), rind = ist(art, 'kuh', 'ochse').toVar();
  const w1 = fract(seed.mul(57.31)), w2 = fract(seed.mul(91.7)), leib = smoothstep(M.x.sub(0.05), M.x.add(0.06), p.y).mul(smoothstep(K.w.add(0.02), K.w.sub(0.05), p.z)).mul(step(art.toFloat(), 10.5)).toVar();
  p.x.mulAssign(w1.sub(0.45).mul(0.24).sub(j.mul(0.10)).mul(leib).add(1));                                       // hager bis wohlgenaehrt
  p.y.addAssign(max(M.y.sub(p.y), 0).mul(j.mul(0.16)).mul(leib));                                                 // Junge: aufgezogener Bauch, hochbeinig
  // Horn: kurz oder ausladend, nach oben, vorn oder hinten geschwungen. Junge und jede sechste Kuh tragen keins
  const horn = rind.mul(step(K.x.sub(0.0015), p.y)).mul(step(0.0445, abs(p.x))).toVar(), l = abs(p.x).sub(0.045).mul(horn).toVar(), da = float(1).sub(j).mul(step(0.16, w2)).toVar();
  p.x.addAssign(sign(p.x).mul(l).mul(mix(float(-0.15), float(0.95), w1).mul(da).sub(float(1).sub(da)))); p.y.addAssign(horn.mul(mix(p.y.sub(K.x).mul(mix(float(-0.35), float(1.1), fract(w2.mul(7.3)))), K.x.sub(p.y).sub(0.02), float(1).sub(da)))); p.z.addAssign(l.mul(da).mul(fract(w1.mul(5.7)).sub(0.45).mul(0.9)));
  const kopf = smoothstep(K.w.sub(0.02), K.w.add(0.02), p.z).mul(step(K.z.sub(0.12), p.y)).mul(step(art.toFloat(), 10.5)), s = float(1).add(j.mul(0.30).add(w2.sub(0.5).mul(0.08)).mul(kopf));
  p.y.assign(p.y.sub(K.x).mul(s).add(K.x)); p.z.assign(p.z.sub(K.y).mul(s).add(K.y)); p.x.mulAssign(s);
}
// Groesse und Alter braucht auch der Bildpunkt: 1 = Jungtier
export const tieralter = groesse => varying(jung(groesse));

// ---- Farbe je Bildpunkt. a = gebackene Farbe (nur ihre Schattierung zaehlt), p = Ort in Ruhelage ----
const F1 = uniformArray(alle(([f, , m]) => V4(f, m))), F2 = uniformArray(alle(([, g, , b]) => V4(g, b))), HELL = uniformArray(ARTEN.map(a => new THREE.Vector4(MASSE[a].hell, 0, 0, 0)));
export function tierfarbe(a, p, pat, sd, wolken, korn, weit, kind) {
  const art = artVon(pat).toVar(), fell = pat.sub(VIEH).sub(art.toFloat().mul(2)).clamp(0, 1), i = art.mul(JE).add(floor(fract(sd.mul(7.13).add(0.39)).mul(JE)).toInt()).toVar(), A = F1.element(i).toVar(), B = F2.element(i).toVar(), M = R.element(art).toVar(), K = G.element(art).toVar();
  const lum = dot(a, vec3(0.3, 0.59, 0.11)).div(HELL.element(art).x).toVar(), h = p.y.sub(M.x).div(M.y.sub(M.x)).toVar(), l = p.z.sub(M.z).div(M.w.sub(M.z)).toVar(), q = abs(p.x).div(M.y.sub(M.x)), r1 = wolken.r.sub(0.5).toVar(), r2 = korn.r.sub(0.5).toVar(), z = vec3(fract(sd.mul(41.3)), fract(sd.mul(73.9)), fract(sd.mul(23.7))).mul(6.283).toVar();
  const m = A.w, gilt = n => step(abs(m.sub(n)), 0.5), wild = ist(art, 'hirschkuh', 'hirsch').toVar(), vogel = step(10.5, art.toFloat()).toVar(), schaf = ist(art, 'schaf'), kopf = smoothstep(K.w.sub(0.015), K.w.add(0.02), p.z).mul(step(K.z, p.y)).toVar(), lauf = smoothstep(0.02, -0.45, h.add(r2.mul(0.2))).toVar(), k = max(M.y.sub(M.x), 0.05);
  const c = A.rgb.toVar(), zwei = B.rgb.toVar(), breit = max(weit.div(k), 0.05).toVar();
  // Zeichnungen, jede als Anteil der zweiten Farbe
  const feld = sin(l.mul(6.6).add(z.x).add(r1.mul(1.8))).add(sin(h.mul(3.4).add(p.x.div(k).mul(3.2)).add(z.y).add(sin(l.mul(4.1).add(z.z)).mul(1.5)))).add(r1.mul(1.7)).add(r2.mul(0.35)).toVar();
  const scheck = smoothstep(breit.negate(), breit, feld.sub(0.12)), ruecken = max(smoothstep(0.80, 0.92, h.add(r1.mul(0.32)).sub(q.mul(0.10))), smoothstep(0.24, 0.10, h.add(r1.mul(0.36)))).mul(step(-0.6, h)), gurt = smoothstep(0.17, 0.14, abs(l.sub(0.56).add(z.x.sub(3.1).mul(0.02)).add(r1.mul(0.26)).add(r2.mul(0.05)).add(h.sub(0.5).mul(z.y.sub(3.1)).mul(0.03)))).mul(step(p.z, K.w));
  const strom = smoothstep(0.05, 0.65, sin(l.mul(46).add(r1.mul(15)).add(h.mul(4))).add(r2.mul(0.9))).mul(smoothstep(-0.2, 0.35, h)).mul(0.70), sattel = smoothstep(0.34, 0.78, h.add(r1.mul(0.55)).add(r2.mul(0.12))).mul(float(1).sub(kopf.mul(0.55))), bless = max(kopf.mul(smoothstep(0.10, 0.16, float(0.30).sub(q).add(r2.mul(0.05)))), max(smoothstep(0.16, 0.02, h.add(r1.mul(0.3))).mul(smoothstep(0.35, 0.60, l)), smoothstep(-0.42, -0.52, h.add(r1.mul(0.25)))));
  const sprenkel = smoothstep(0.52, 0.60, korn.g.mul(0.55).add(wolken.g.mul(0.45))).mul(0.75), brand = max(max(smoothstep(-0.10, -0.32, h.add(r2.mul(0.1))), kopf.mul(smoothstep(K.y.add(k.mul(0.42)), K.y.add(k.mul(0.62)), p.z))), smoothstep(0.92, 1.05, l).mul(smoothstep(0.30, 0.05, h))), maske = kopf.mul(smoothstep(K.y.add(k.mul(0.30)), K.y.add(k.mul(0.55)), p.z));
  const muster = gilt(1).mul(scheck).add(gilt(2).mul(ruecken)).add(gilt(3).mul(gurt)).add(gilt(4).mul(strom)).add(gilt(5).mul(sattel)).add(gilt(6).mul(bless)).add(gilt(7).mul(sprenkel)).add(gilt(8).mul(brand)).add(gilt(9).mul(maske)).toVar();
  const dunkel = min(c, zwei).mul(0.42);
  // Fell an sich: oben satt, zum Bauch fahler, Laeufe dunkler. Vom Rotwild kommt der helle Spiegel aus dem Netz
  c.mulAssign(r2.mul(0.30).add(r1.mul(0.30)).add(korn.b.sub(0.5).mul(0.16)).add(1)); c.mulAssign(mix(vec3(1.24, 1.20, 1.12), vec3(0.94), smoothstep(0.05, 0.75, h)));
  c.assign(mix(c, dunkel.add(c.mul(0.12)), lauf.mul(B.w)));
  const mehr = float(1).sub(vogel).mul(float(1).sub(schaf)); c.assign(mix(c, zwei, muster.mul(mix(float(1), step(0.001, m), mehr)).mul(float(1).sub(wild)).mul(float(1).sub(schaf.mul(float(1).sub(gilt(7)))))));
  // Rotwild: Aalstrich, beim Hirsch die dunkle Maehne, Winterdecke grau, Spiegel und Bauch hell
  const maehne = ist(art, 'hirsch').mul(smoothstep(0.86, 1.02, l.add(r1.mul(0.12)))).mul(smoothstep(0.1, 0.5, h)).mul(step(p.z, K.w)), aal = smoothstep(0.16, 0.05, q).mul(smoothstep(0.80, 0.95, h));
  c.assign(mix(c, c.mul(vec3(0.50, 0.46, 0.42)), clamp(maehne.mul(0.85).add(aal.mul(0.5)), 0, 1).mul(wild))); c.assign(mix(c, vec3(dot(c, vec3(0.34))).mul(vec3(1.10, 1.02, 0.92)), U.snow.mul(0.65).mul(wild)));
  c.assign(mix(c, zwei, max(smoothstep(2.2, 3.6, lum), smoothstep(0.20, 0.02, h.add(r1.mul(0.2))).mul(step(-0.12, h)).mul(smoothstep(0.26, 0.12, q)).mul(0.6)).mul(wild)));
  // Kitz: zwei Reihen heller Tupfen und Streu, Frischling und Ferkel: Laengsstreifen
  const tupf = sin(l.mul(40).add(sin(h.mul(9)).mul(2.6)).add(r1.mul(5))).mul(sin(h.mul(19).add(sin(l.mul(11)).mul(2.1)))); c.assign(mix(c, vec3(...lin('#cdbd9b')), smoothstep(0.62, 0.80, tupf).mul(smoothstep(0.15, 0.40, h)).mul(kind).mul(wild).mul(0.85)));
  c.assign(mix(c, mix(c, vec3(...lin('#b79a76')), 0.7), smoothstep(-0.1, 0.4, sin(h.mul(19).add(r1.mul(1.5)))).mul(smoothstep(0.1, 0.3, h)).mul(kind).mul(ist(art, 'schwein')).mul(0.7)));
  // Schaf: zweite Farbe ist Gesicht und Beine. Gefluegel: Schwingen und Schwanz, die Nebelkraehe behaelt den schwarzen Kopf
  c.assign(mix(c, zwei, schaf.mul(max(smoothstep(0.02, -0.10, h), smoothstep(K.w.add(0.008), K.w.add(0.028), p.z)))));
  const fluegel = max(max(smoothstep(0.62, 0.72, q), smoothstep(0.10, 0.0, l)), kopf.mul(ist(art, 'kraehe'))); c.assign(mix(c, zwei, fluegel.mul(vogel.sub(ist(art, 'reiher'))).mul(float(1).sub(gilt(1))).mul(float(1).sub(gilt(7).mul(0.5)))));
  const licht = mix(min(lum, 1.55), clamp(lum, 0.62, 1.35), wild.mul(0.4)); c.mulAssign(mix(licht, float(0.72).add(licht.mul(0.28)), vogel.mul(0.4)));
  a.assign(mix(a, c, fell)); a.mulAssign(smoothstep(0.008, 0.034, weit).mul(float(0.34).sub(wild.mul(0.12))).add(1)); // von weitem heller: dort mitteln sich Glanzlichter und Muskeln weg
}
