// Ein heller Leinenschirm auf der Schattenseite der Aufnahme plus feines
// Morgen-Streiflicht am Umriss der Vordergrundfiguren. Aus der Tiefe
// ermitteln wir für jede Fläche den Einfallswinkel, ohne alle Materialien
// der Burg für ein zusätzliches Licht neu zu übersetzen.
import { getNormalFromDepth, getViewPosition, vec3, vec4, float, dot, smoothstep, mix, normalize, length, abs } from '../../lib/three.tsl.js';
import { U } from '../render/atmos.js';

export function aufheller({ uv, dep, rgb, z, proj, kam, fokus }) {
  const punkt = getViewPosition(uv, z, proj).toConst();
  const normale = getNormalFromDepth(uv, dep.value, proj).toConst();
  const n = kam.mul(vec4(normale, 0)).xyz.toConst();
  const abstand = punkt.add(vec3(0, 0, fokus));
  const schirm = kam.mul(vec4(vec3(0, 1.15, 2.2).sub(abstand), 0)).xyz
    .sub(U.sunDir.mul(vec3(1.7, 0, 1.7))).toConst();
  const winkel = mix(0.45, 1, smoothstep(-1, 0.9, dot(normalize(schirm), n)));
  const schatten = float(1).sub(smoothstep(-0.65, 0.4, dot(n, U.sunDir)));
  const fall = float(14).div(dot(schirm, schirm).add(5));
  const nah = float(1).sub(smoothstep(1.8, 5.2, length(abstand)));
  const tag = float(1).sub(U.night);
  const kraft = winkel.mul(schatten).mul(fall).mul(nah).mul(tag);
  // Warmes Morgen-Streiflicht löst Schultern und Umhang sanft vom Hof-Hintergrund.
  const blick = normalize(punkt.negate());
  const kante = smoothstep(0.25, 0.88, float(1).sub(abs(dot(blick, normale))));
  const sonnenSeite = smoothstep(-0.25, 0.72, dot(n, U.sunDir));
  const streif = kante.mul(sonnenSeite).mul(nah).mul(tag).mul(0.24);
  return rgb.mul(vec3(1.26, 1.15, 1.07).mul(kraft).add(vec3(1.0, 0.84, 0.62).mul(streif)).add(1));
}
