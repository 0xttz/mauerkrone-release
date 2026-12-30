// Fahnen und Banner der Burg: wie das Tuch im Wind geht und wie es im Licht aussieht. Bewegung für material.js (Tuch der Modelle) und heraldik.js (Wappen darüber), Licht nur für heraldik.js.
import { cameraViewMatrix, clamp, cos, dot, float, floor, fract, max, mix, normalViewGeometry, normalize, positionWorld, sin, step, transformNormalByInverseViewMatrix, varying, vec4 } from '../../lib/three.tsl.js';
import { U, cloudShadow } from './atmos.js';

const lauf = x => x.mul(5).sub(U.time.mul(2).add(U.windT.mul(2.2))); // Winduhr statt Zeit mal Wind, sonst springen alle Fahnen, sobald der Wind auffrischt
// Wehendes Tuch: x = Ort am Tuch (x + z im Modell), s = Auslenkung 0 bis 1. Ohne Wind und vom Regen vollgesogen hängt das freie Ende durch und schlägt träger
export const wehen = (x, s) => {
  const ph = lauf(x), matt = float(1).sub(U.wet.mul(0.45)), schwer = U.wet.mul(0.42).add(max(float(0.55).sub(U.wind.z.mul(0.5)), 0).mul(0.7));
  return vec4(sin(ph.mul(0.9)).mul(0.03), sin(ph.add(1.3)).mul(0.07).mul(matt).sub(s.mul(schwer)), sin(ph).mul(0.17).add(sin(ph.mul(1.9).add(1.1)).mul(0.05)).mul(matt), 0).xyz.mul(s);
};

// Farbe, Durchlicht und ausgefranstes Ende. bild = Farbe aus der Wappentafel, t = Mast 0 bis Ende 1 (darüber stehen nur noch Fäden), k = unten 0 bis oben 1, ort = wie bei wehen, seite = 1 vorn, -1 hinten
export const FRANSE = 0.07;
export function tuchlicht(m, bild, { t, k, ort, seite, haengt }) {
  const v = varying(vec4(t, k, ort, seite)), a = v.x.clamp(0, 1), b = v.y, ph = lauf(v.z), naesse = U.wet.mul(U.snow.oneMinus());
  // Falten: Wellen laufen zum freien Ende, am Mast ziehen Spannfalten schräg aus den Ecken. Das hängende Banner fällt in senkrechte Bahnen
  const falten = haengt
    ? sin(a.mul(19).add(b.mul(1.8)).add(sin(U.time.mul(0.5).add(v.z)).mul(0.6))).mul(0.6).add(sin(a.mul(8).sub(b.mul(2.6)).add(ph.mul(0.35))).mul(0.6)).mul(float(1.15).sub(b))
    : cos(ph.add(b.sub(0.5).mul(1.7))).mul(0.75).add(cos(ph.mul(2.2).add(b.mul(3.1))).mul(0.40)).mul(a.mul(float(1.7).sub(a.mul(0.7)))).mul(v.w).add(sin(b.sub(0.5).mul(11).div(a.mul(1.4).add(0.3))).mul(a.oneMinus().mul(a.oneMinus())).mul(0.7));
  const tal = clamp(falten.mul(0.40).add(0.93), 0.42, 1.36), farbe = bild.mul(tal).mul(mix(float(1), float(0.60), naesse));
  m.colorNode = farbe; m.roughnessNode = mix(float(0.95), float(0.62), naesse);
  // Gegen die Sonne leuchtet dünnes Tuch durch, nasses kaum
  const n = normalize(transformNormalByInverseViewMatrix(normalViewGeometry, cameraViewMatrix)), durch = max(dot(n, U.sunDir).negate(), 0);
  m.emissiveNode = farbe.mul(U.sunCol).mul(durch).mul(cloudShadow(positionWorld)).mul(float(1).sub(U.night.mul(0.94))).mul(float(0.62).sub(naesse.mul(0.40)));
  if (!haengt) { const faden = fract(sin(floor(b.mul(58)).mul(12.9898).add(4.1)).mul(43758.5453)); m.opacityNode = step(v.x, float(1.0001).add(faden.mul(faden).mul(FRANSE))); m.alphaTest = 0.5; }
}
