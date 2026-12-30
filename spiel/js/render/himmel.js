// Himmelskuppel: Blau, Morgenrot und Abendglut, Haufenwolken am Horizont mit Licht- und Schattenseite, Schleierwolken darüber, nachts Mond und Sterne.
// Gerechnet wird nur dort, wo Himmel zu sehen ist: aus der üblichen Spielkamera also fast nichts. Alle Richtungen und Farben kommen aus U (atmos.js), Stunde und Wetter setzt stelleHimmel() je Bild.
// Die Farben von U.skyTop und U.skyHor bleiben unangetastet: Spiegelung, Dunst und Wasser lesen sie weiter wie bisher.
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, If, uniform, texture, positionGeometry, cameraProjectionMatrix, modelViewMatrix, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, dot, normalize, pow, atan, asin, sin as tsin, cos as tcos } from '../../lib/three.tsl.js';
import { fbm } from '../core/noise.js';
import { hash2 } from '../core/rng.js';
import { clamp as cl, smooth, TAU } from '../core/math.js';
import { sterne, mond } from './sterne.js';

const glut = uniform(0), truebe = uniform(0), blitz = uniform(0), azimut = uniform(0); // glut 0..1: tief stehende Sonne; truebe 0..1: geschlossene Wolken; blitz: Gewitter hellt die Wolken von innen auf
export function stelleHimmel(nacht, o, sonne) { glut.value = (1 - smooth(0.17, 0.46, sonne.y)) * Math.max(0, 1 - nacht * 1.15) * (1 - o * 0.85); truebe.value = o; azimut.value = Math.atan2(sonne.z, sonne.x); }
export function blitzHimmel(f) { blitz.value = f; }

// Rundbild der Haufenwolken: einmal um den Horizont, 0 bis 38 Grad hoch. Jede Wolke ist ein Haufen verschmolzener Kugeln über flacher Unterseite. R = Deckung, G = Dicke, BA = Normale; das Licht rechnet die Kuppel, so wandert die Sonnenseite mit der Stunde
const WB = 2048, WH = 224, HOCH = 38 / 360 * TAU, { sin, cos, sqrt, exp, log, hypot, min, floor, ceil } = Math;
function wolkenbild() {
  const g = TAU / WB, a = new Float32Array(WB * WH), H = new Float32Array(WB * WH), Z = (i, k) => hash2(i, k, 1201), D = new Uint8Array(WB * WH * 4);
  for (let i = 0; i < 19; i++) {
    const gross = Math.pow(Z(i, 1), 1.5), w = (7 + 21 * gross) / 360 * TAU, h = w * (0.30 + 0.16 * Z(i, 2)), x0 = (i + 0.75 * Z(i, 3)) / 19 * TAU, y0 = (2.2 + 9 * Z(i, 4) * (0.35 + gross)) / 360 * TAU, K = [], n = 16 + (26 * gross | 0);
    for (let k = 0; k < n; k++) { const x = (Z(i, 10 + k) - 0.5) * 0.86, dom = (1 - 4 * x * x) * (0.72 + 0.5 * fbm(x * 3 + i, 2, 2, 71)), y = Z(i, 70 + k) * dom, r = (0.075 + 0.10 * Z(i, 130 + k)) * w * (1.15 - 0.45 * y); K.push(x * w, y * h * 0.86, r); }
    const px = ceil(w * 0.72 / g), py = ceil((h * 1.35) / HOCH * WH), cx = floor(x0 / g), cy = floor(y0 / HOCH * WH), kk = 9 / w;
    for (let j = -6; j < py; j++) for (let q = -px; q < px; q++) {
      const Y = cy + j; if (Y < 0 || Y >= WH) continue; const x1 = q * g / w, y1 = j / WH * HOCH / w, wx = q * g + (fbm(x1 * 9 + i * 3 + 20, y1 * 9 + 20, 3, 73) - 0.5) * 0.13 * w, wy = j / WH * HOCH + (fbm(x1 * 9 + 31, y1 * 9 + i * 5 + 20, 3, 79) - 0.5) * 0.10 * w; let s = 0;
      for (let k = 0; k < K.length; k += 3) { const dx = wx - K[k], dy = wy - K[k + 1], rr = K[k + 2] * K[k + 2] - dx * dx - dy * dy; if (rr > 0) s += exp(kk * sqrt(rr)) - 1; } if (s <= 0) continue;
      const hh = log(1 + s) / kk / w, o = Y * WB + ((cx + q) % WB + WB) % WB, d = smooth(0.005, 0.10, hh) * smooth(-0.03, 0.13, y1 + (fbm(x1 * 7 + i * 7 + 11, 4, 3, 83) - 0.5) * 0.17); a[o] = 1 - (1 - a[o]) * (1 - d); H[o] = Math.max(H[o], hh * w * smooth(-0.01, 0.10, j / WH * HOCH / w));
    }
  }
  for (let y = 0; y < WH; y++) for (let x = 0; x < WB; x++) {
    const o = y * WB + x; if (!a[o]) { D[o * 4 + 2] = D[o * 4 + 3] = 128; continue; } const l = H[y * WB + (x + WB - 1) % WB], r = H[y * WB + (x + 1) % WB], u = H[min(WH - 1, y + 1) * WB + x], d = H[Math.max(0, y - 1) * WB + x], dx = (r - l) / (2 * g), dy = (u - d) / (2 * HOCH / WH), n = 1 / hypot(dx, dy, 0.8);
    D[o * 4] = a[o] * 255; D[o * 4 + 1] = cl(H[o] * 7, 0, 1) * 255; D[o * 4 + 2] = 128 - dx * n * 127; D[o * 4 + 3] = 128 - dy * n * 127;
  }
  const t = new THREE.DataTexture(D, WB, WH); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

export function makeSky(U, noiseTex, radius = 900) {
  const bild = wolkenbild(), mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  mat.colorNode = Fn(() => {
    const dir = normalize(positionGeometry).toVar(), zu = normalize(U.sunDir).toVar(), h = clamp(dir.y, 0, 1).toVar(), s = max(dot(dir, zu), 0).toVar(), tag = float(1).sub(U.night).toVar();
    // Der Horizont bleibt hell, das Blau beginnt am Tag tiefer als im Dunst: Man sieht aus der Spielkamera nur die unteren 25 Grad
    const c = mix(U.skyHor, U.skyTop.mul(mix(float(1), float(0.90), tag)), pow(h, mix(float(0.55), float(0.40), tag))).toVar();
    const rund = dot(normalize(dir.xz.add(1e-4)), normalize(zu.xz)).mul(0.5).add(0.5).toVar(), tief = pow(float(1).sub(h), 4.5).toVar(); // rund: 1 zur Sonne hin, 0 gegenüber
    c.mulAssign(mix(vec3(1), vec3(0.62, 0.72, 1.0), glut.mul(smoothstep(0.02, 0.50, h)))); // oben wird es früher dunkel und blau, das trägt die Glut
    c.assign(mix(c, mix(vec3(0.66, 0.30, 0.30), vec3(1.15, 0.34, 0.05), rund), tief.mul(glut).mul(rund.mul(0.34).add(0.50)))); // Glut am Horizont, gegenüber der violette Erdschatten
    c.addAssign(U.fogSun.mul(pow(s, 6).mul(0.35).add(pow(s, 60).mul(0.5)).mul(float(1).sub(h.mul(0.5))))); // Hof um die Sonne
    const scheibe = smoothstep(0.9994, mix(float(0.9998), float(0.99952), U.night), s).toVar();
    c.addAssign(U.sunCol.mul(scheibe.mul(6)).mul(mond(dir, zu, s, noiseTex))); c.addAssign(sterne(dir, noiseTex).mul(float(1).sub(scheibe)));

    const hell = mix(mix(U.sunCol.mul(1.16), vec3(1.45, 0.52, 0.17), glut.mul(rund.mul(0.75).add(0.25))), U.skyHor.mul(1.25), max(U.night, truebe.mul(0.8))).toVar(), dunkel = mix(mix(U.skyHor.mul(vec3(0.44, 0.47, 0.53)), vec3(0.34, 0.24, 0.33), glut.mul(0.85)), U.skyTop.mul(0.62), max(U.night, truebe.mul(0.7))).toVar();
    // Hohe Schleier: flach über dem Land gerechnet, ziehen mit den Wolkenschatten
    const p = dir.xz.div(max(dir.y, 0.05)).mul(0.055), fern = texture(noiseTex, p.add(U.cloudOff.mul(1.3)), 0).r.mul(0.66).add(texture(noiseTex, p.mul(3.1).add(U.cloudOff), 0).g.mul(0.34));
    const schleier = smoothstep(float(0.60).sub(U.cloudAmt.mul(0.22)), 0.80, fern).mul(smoothstep(0.10, 0.34, dir.y));
    c.assign(mix(c, mix(dunkel, hell, smoothstep(0.80, 0.52, fern).mul(0.45).add(0.42)), schleier.mul(mix(float(0.62), float(0.42), U.night))));
    // Geschlossene Decke bei Regen: schwere, wandernde Bäuche statt Einheitsgrau
    const decke = truebe.mul(smoothstep(0.35, 0.75, truebe)).mul(smoothstep(-0.02, 0.12, dir.y));
    c.assign(mix(c, mix(U.skyHor.mul(0.94), U.skyTop.mul(0.50), smoothstep(0.36, 0.66, fern)).mul(mix(0.86, 1.06, smoothstep(0.35, 0.0, dir.y))), decke.mul(0.85)));
    // Haufenwolken am Horizont aus dem Rundbild, mit feinem Rauschen am Rand. Sie ziehen langsam mit
    If(dir.y.greaterThan(0.012).and(dir.y.lessThan(0.60)), () => {
      const az = atan(dir.z, dir.x).toVar(), da = az.sub(azimut), hoehe = asin(clamp(dir.y, 0, 1)), q = vec2(az.div(TAU).add(U.cloudOff.x.mul(0.9)), hoehe.div(HOCH)).toVar();
      const f = texture(noiseTex, q.mul(vec2(24, 3.0)), 0).r.sub(0.5).toVar(), g = texture(noiseTex, q.mul(vec2(44, 5.5)).add(0.3), 0).g.sub(0.5), t = texture(bild, q.add(vec2(f.mul(0.0032), g.mul(0.018))), 0).toVar();
      const n = vec3(t.b.mul(2).sub(1), t.a.mul(2).sub(1), 0.75).toVar(), L = vec3(tsin(da).negate(), zu.y.add(0.25), tcos(da).negate());
      const deck = smoothstep(0.10, 0.98, t.r.add(f.mul(0.70)).add(g.mul(0.34))).mul(smoothstep(0.02, 0.20, t.r)).mul(smoothstep(0.015, 0.06, dir.y)).mul(max(float(1).sub(truebe.mul(1.35)), 0)).toVar();
      const seite = clamp(dot(normalize(n.add(vec3(f, g, 0).mul(0.7))), normalize(L)).mul(0.80).add(0.36), 0, 1).mul(smoothstep(-0.75, 0.55, n.y.add(g.mul(0.9))).mul(0.55).add(0.45)).mul(t.g.mul(-0.22).add(1)), rand = t.g.oneMinus().mul(pow(s, 5));
      const w = mix(dunkel, hell, seite).add(hell.mul(rand.mul(0.9))).add(vec3(0.75, 0.86, 1.15).mul(blitz.mul(t.g.mul(0.8).add(0.25))));
      c.assign(mix(c, mix(U.skyHor, w, smoothstep(0.0, 0.20, dir.y).mul(0.55).add(0.45)), deck.mul(mix(mix(float(0.90), float(0.80), glut), float(0.30), U.night)))); // tief am Horizont verschwinden sie im Dunst
    });
    c.addAssign(vec3(0.30, 0.36, 0.48).mul(blitz.mul(0.35)));
    // Tags dunkler und eine Spur satter, sonst wäscht die Belichtung den Himmel weiß
    return mix(c, max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.16), 0).mul(0.74), tag.mul(0.9));
  })();
  // Zuletzt gezeichnet und ganz nach hinten gelegt: So rechnet die Karte den Himmel nur, wo nichts davorsteht. Als Erstes gezeichnet rechnete sie ihn auch unter jedem Baum, denn ausgestanztes Laub deckt für sie nicht sicher
  mat.vertexNode = Fn(() => { const p = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(positionGeometry, 1)).toVar(); return vec4(p.xy, p.w.mul(0.99999), p.w); })();
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 20), mat); m.frustumCulled = false; m.renderOrder = 4; return m;
}
