// Licht, Himmel, Dunst, Wolkenschatten, Schnee und Naesse. Alle Materialien lesen dieselben Uniforms (U).
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, uniform, texture, positionWorld, normalWorld, cameraPosition, vec2, vec3, vec4, float, mix, smoothstep, clamp, max, dot, normalize, exp, pow, abs, length, fog, fract, sin, cos, select, reference, renderGroup, screenCoordinate, interleavedGradientNoise,
} from '../../lib/three.tsl.js';
import { fbm } from '../core/noise.js';
import { clamp as cl, lerp, smooth } from '../core/math.js';
import { stelleSterne } from './sterne.js';
import { makeSky, stelleHimmel } from './himmel.js';

export const U = {
  time: uniform(0),
  sunDir: uniform(new THREE.Vector3(0.5, 0.7, 0.4)),
  sunCol: uniform(new THREE.Color('#fff0d4')),
  skyTop: uniform(new THREE.Color('#4f86c6')),
  skyHor: uniform(new THREE.Color('#d6e4ee')),
  fogCol: uniform(new THREE.Color('#b9cbd8')),
  fogSun: uniform(new THREE.Color('#ffe2b0')),
  fogDen: uniform(0.0045),
  cloudAmt: uniform(0.42),
  cloudOff: uniform(new THREE.Vector2(0, 0)),
  wind: uniform(new THREE.Vector3(1, 0.35, 1)),   // xy = Richtung, z = Staerke
  windT: uniform(0),                               // Winduhr: aufsummierte Windstaerke. Was mit dem Wind schneller laeuft, rechnet a * time + b * windT, nie time * wind.z: das springt, sobald der Wind auffrischt
  boe: uniform(new THREE.Vector2(0, 0)),           // Weg der Boeen ueber das Land, siehe boe.js
  wucht: uniform(new THREE.Vector4(1.61, 1.43, 1, 1.3)), // was der Wind ausrichtet, siehe windwucht: Zug der Boe, derselbe fuer den Schaft (hoch 0.75), staendige Unruhe, Licht der Boe auf Laub und Halm
  snow: uniform(0),                                // 0..1 Schneedecke
  wet: uniform(0),                                 // 0..1 Naesse
  night: uniform(0),                               // 0..1 Nacht (Fensterlicht)
  season: uniform(new THREE.Color(1, 1, 1)),       // Laubfaerbung (Multiplikator)
};

// Von der Windstaerke w zu dem, was man sieht. Flaute 0.4 ruehrt fast nichts, gewoehnliches Wetter 1 zieht deutlich, Sturm 2.5 bleibt bei 2.5. Nur die Boe steigt so frueh, die Unruhe dazwischen (z) nicht: Sonst wogt der Wald wie Seegras. Das Licht nimmt zum Sturm hin wieder ab, unter der Wolkendecke glaenzt nichts. ruhig = weniger Bewegung gewuenscht
export function windwucht(w, ruhig, aus) { const h = w * w * w, zug = ruhig ? 0.6 * w : 2.60 * h / (h + 0.614); return aus.set(zug, zug ** 0.75, w * Math.min(1, 0.5 + 0.5 * w) * (ruhig ? 0.6 : 1), Math.min(1.3, zug * 0.81) * (1 - 0.12 * Math.max(0, w - 1))); }

// kachelbare Wolkenmaske
function makeCloudTexture() {
  const S = 256, d = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const n = fbm(x / S * 6, y / S * 6, 5, 901, 6), m = fbm(x / S * 24, y / S * 24, 3, 77, 24), o = (y * S + x) * 4;
    d[o] = cl(n * 255, 0, 255); d[o + 1] = cl(m * 255, 0, 255); d[o + 2] = 0; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
export const noiseTex = makeCloudTexture();
const WOLKE0 = vec2(0.0156, 0.4219);
export const NUR_SCHATTEN = 1; // Ebene (Object3D.layers) fuer Netze, die nur in der Schattenkarte stehen und nie im Bild. Dieselbe wie SCHATTEN in figures.js

// Wolkenschatten an einer Weltposition: 1 = Sonne, <1 = Schatten. Grosse Flecken (rund 200 Einheiten), die das Land gliedern; der Versatz laesst jede Partie in der Sonne beginnen
export const cloudShadow = Fn(([wp]) => {
  const uvc = wp.xz.mul(1 / 900).add(U.cloudOff).add(WOLKE0);
  const c = texture(noiseTex, uvc).r;
  return float(1).sub(smoothstep(0.50, 0.60, c).mul(U.cloudAmt));
});
// Schattenfunktion fuer receivedShadowNode
export const shadowWithClouds = Fn(([sh]) => sh.mul(cloudShadow(positionWorld)));

// Weiche Schattenkante wie PCFShadowFilter von three.js: fuenf gefilterte Proben auf einer Vogel-Scheibe, je Bildpunkt gedreht. three.js rechnet Sinus und Kosinus fuer jede Probe neu,
// hier dreht ein einziges Paar die festen Punkte. Dieselben Stellen, acht Winkelfunktionen weniger auf jeder Flaeche, die Schatten empfaengt
const SCHEIBE = [0, 1, 2, 3, 4].map(i => [Math.sqrt((i + 0.5) / 5) * Math.cos(i * 2.399963229728653), Math.sqrt((i + 0.5) / 5) * Math.sin(i * 2.399963229728653)]);
export const weicherSchatten = Fn(({ depthTexture, shadowCoord, shadow, depthLayer }) => {
  const R = reference('radius', 'float', shadow).setGroup(renderGroup), S = reference('mapSize', 'vec2', shadow).setGroup(renderGroup), w = interleavedGradientNoise(screenCoordinate.xy).mul(2 * Math.PI).toConst(), k = vec2(cos(w), sin(w)).mul(R.div(S.x)).toConst(); let sum = null;
  for (const [x, y] of SCHEIBE) { let t = texture(depthTexture, shadowCoord.xy.add(vec2(k.x.mul(x).sub(k.y.mul(y)), k.y.mul(x).add(k.x.mul(y))))); if (depthTexture.isArrayTexture) t = t.depth(depthLayer); const v = t.compare(shadowCoord.z); sum = sum ? sum.add(v) : v; }
  return sum.mul(1 / 5);
});

// Himmelsfarbe fuer eine Blickrichtung (auch Dunstfarbe)
export const skyColor = Fn(([dir]) => {
  const h = clamp(dir.y, 0, 1), s = max(dot(dir, normalize(U.sunDir)), 0);
  const base = mix(U.skyHor, U.skyTop, pow(h, 0.55));
  const glow = pow(s, 6).mul(0.35).add(pow(s, 60).mul(0.5)).mul(float(1).sub(h.mul(0.5)));
  return base.add(U.fogSun.mul(glow));
});

// Bodendunst mit Sonnenstreuung: rgb = Farbe, w = Anteil 0..1. Die Dichte faellt mit der Hoehe und wird ueber den Sehstrahl gemittelt: steil von oben bleibt die Karte klar, flach in die Ferne versinkt das Land
export const hazeAt = wp => {
  const v = wp.sub(cameraPosition), d = length(v), s = pow(max(dot(v.div(max(d, 0.001)), normalize(U.sunDir)), 0), 5), K = 1 / 26; // kein pow auf negative Zahlen: in WGSL undefiniert, der Dunst fiel dadurch ganz weg
  const t0 = max(cameraPosition.y, 0).sub(max(wp.y, 0)).mul(K), t = select(abs(t0).lessThan(0.01), float(0.01), t0), dicht = exp(max(wp.y, 0).mul(-K)).mul(exp(t.negate()).oneMinus().div(t));
  return vec4(mix(U.fogCol, U.fogSun, s.mul(0.55)), clamp(exp(pow(max(d.sub(24), 0).mul(U.fogDen).mul(dicht).mul(1.25), 1.2).negate()).oneMinus(), 0, 0.93)); // die ersten 24 Einheiten bleiben klar
};
// Dunst ueber allem (scene.fogNode). Ein Material darf seinen eigenen mitbringen, je Eckpunkt oder vereinfacht gerechnet: material.userData.dunst = () => vec4(Farbe, Dichte). Nicht mit fog = false loesen:
// Andere haengen sich vor den Dunst, der Schein der Fackeln und Laternen etwa (sturm-feuer.js), und der soll auf jede Flaeche fallen
export function makeFogNode() { return Fn(b => { const h = (b.material.userData.dunst?.() ?? hazeAt(positionWorld)).toVar(); return fog(h.rgb, h.w); })(); }

// Himmelsspiegelung fuer alle Standardmaterialien (scene.environmentNode): gerechnet statt Wuerfelkarte, folgt so Stunde, Wetter und Nacht von selbst und kostet keine Abfrage.
// Das HemisphereLight spiegelt three schon als grobe Zweiteilung. Hier kommt dazu, was Stahl, nassen Stein und Ziegel lesbar macht: heller Horizont, dunkle Baumlinie, Hof um die Sonne. Je rauer, desto weicher, ab Rauheit 0,95 nichts mehr.
// Durchsichtiges (Wasser, Graben, Pfuetzen) spiegelt den Himmel selbst; material.userData.matt = true nimmt ein Material heraus.
export function himmelsspiegel(richtung, rau) {
  const dir = richtung.toVar(), weich = rau.mul(rau).mul(0.9).add(0.03), s = clamp(dot(dir, normalize(U.sunDir)), 0, 1);
  const himmel = mix(U.skyHor, U.skyTop, pow(clamp(dir.y, 0, 1), 0.55).mul(rau.mul(-0.4).add(1))).mul(smoothstep(weich.negate(), weich, dir.y.sub(0.07)));
  const hof = U.fogSun.mul(pow(s, mix(float(48), float(5), rau))).mul(mix(float(1.1), float(0.35), rau)).mul(float(1).sub(U.night.mul(0.7)));
  return himmel.add(hof).mul(float(1).sub(smoothstep(0.55, 0.95, rau)));
}
class SkyReflection extends THREE.Node {
  static get type() { return 'SkyReflection'; }
  constructor() { super('vec3'); }
  setup(b) {
    const { getUV, getTextureLevel } = b.context, r = getTextureLevel?.(), aus = !getUV || !r || r.isConstNode || b.material.transparent || b.material.userData.matt; // feste Rauheit 1 = Streulicht, das liefert das HemisphereLight
    if (aus) return vec3(0);
    return himmelsspiegel(getUV(), clamp(r, 0, 1));
  }
}

// ---- Tageszeit / Jahreszeit / Wetter -> Uniforms + Lichter ----
const C = h => new THREE.Color(h);
const KEYS = [ // Stunde, Sonne, Himmel oben, Horizont, Dunst, Dunst zur Sonne, Boden, Staerke Sonne, Staerke Himmelslicht, Nacht
  [0, '#a9c2ff', '#172a5a', '#36528f', '#2a4176', '#5a74b8', '#2c3859', 1.7, 3.38, 1],
  [4.4, '#a9c2ff', '#192e5c', '#3d5893', '#2f467b', '#627bbd', '#2e3a5a', 1.5, 3.44, 1],
  [5.4, '#d8c4e2', '#3f5890', '#9a94b0', '#707799', '#b39ca8', '#4a485c', 0.04, 3.4, 0.7], // Wechsel Mond/Sonne: Licht fast erloschen, damit der Schattensprung unsichtbar bleibt
  [6.2, '#ffc27a', '#6d8cbc', '#e6d6c6', '#cdbfad', '#f0cc9a', '#8a785c', 5.8, 1.65, 0.16],
  [7.4, '#ffd092', '#6085b6', '#dfd9cd', '#b9b9b0', '#ecd3a6', '#8a785e', 6.5, 1.52, 0],
  [9, '#ffe0b8', '#567fb0', '#d6d9d4', '#a9b2ae', '#e8d6b2', '#8a785e', 6.5, 1.46, 0],
  [12.5, '#fff0d8', '#4f7bab', '#d2d8d7', '#a5b0af', '#e6dcc6', '#8a7a62', 6.5, 1.46, 0],
  [16.2, '#ffe3b4', '#557fae', '#d5d8d2', '#a6afac', '#e8d1a4', '#8a775c', 6.5, 1.45, 0],
  [17.7, '#ffcd84', '#6486b2', '#e4d7c3', '#bfb4a2', '#eccb92', '#8a765a', 6.5, 1.52, 0.02],
  [18.8, '#ffb868', '#7187bc', '#edd0b4', '#cfb597', '#efc086', '#80695a', 5.3, 1.65, 0.2],
  [19.6, '#ffaa8c', '#40538f', '#ad90a8', '#767299', '#bd8f9c', '#4a465e', 0.04, 3.4, 0.7],
  [20.5, '#a9c2ff', '#1b3064', '#435e9b', '#344b82', '#6a7fc0', '#303c5e', 1.45, 3.44, 1],
  [24, '#a9c2ff', '#172a5a', '#36528f', '#2a4176', '#5a74b8', '#2c3859', 1.7, 3.38, 1],
].map(k => ({ h: k[0], c: k.slice(1, 7).map(C), n: k.slice(7) }));
const TRUEB = { wolke: C('#939a9b'), blei: C('#535b63'), sonne: C('#dfe3e4'), horizont: C('#bcc1c0'), horizontBlei: C('#8d9599'), dunst: C('#8d9694'), dunstBlei: C('#646d6e'), licht: C('#c9ccca'), boden: C('#5e5f5c') };
const Z = Array.from({ length: 6 }, C), z1 = C(), vx = new THREE.Vector3(), vy = new THREE.Vector3(), OBEN = new THREE.Vector3(0, 1, 0); // Zwischenwerte, jedes Bild wiederverwendet
export class Atmosphere {
  constructor(scene, { shadowSize = 2048, shadowRange = 70 } = {}) {
    this.sun = new THREE.DirectionalLight('#ffffff', 3); this.sun.castShadow = true;
    const s = this.sun.shadow; s.mapSize.set(shadowSize, shadowSize); s.normalBias = 0.05; s.radius = 1.6; s.filterNode = weicherSchatten; s.camera.layers.enable(NUR_SCHATTEN);
    s.camera.near = 1; s.camera.far = 320; this.range = 0; this.setShadowRange(shadowRange);
    this.hemi = new THREE.HemisphereLight('#bcd4f0', '#6b5a3a', 1.1);
    scene.add(this.sun, this.sun.target, this.hemi); scene.fogNode = makeFogNode(); scene.environmentNode = new SkyReflection(); scene.environmentIntensity = 0.6;
    this.sky = makeSky(U, noiseTex); scene.add(this.sky);
    this.hour = 10; this.rain = 0; this.overcast = 0; this.focus = new THREE.Vector3();
    this.set(10);
  }
  setShadowRange(r) { if (Math.abs(r - this.range) < 0.5) return; this.range = r; const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); }
  set(hour, { overcast = this.overcast } = {}) {
    this.hour = hour; this.overcast = overcast; let i = 0; while (KEYS[i + 1].h < hour) i++; const a = KEYS[i], b = KEYS[i + 1], t = (hour - a.h) / (b.h - a.h), o = overcast, num = k => lerp(a.n[k], b.n[k], t); for (let k = 0; k < 6; k++) Z[k].lerpColors(a.c[k], b.c[k], t);
    const [sonne, oben, horizont, dunst, streu, boden] = Z, nacht = num(2), sturm = smooth(0.55, 1, o), trueb = o * (1 - nacht * 0.7), hell = lerp(1, 0.6, sturm * (1 - nacht * 0.7)), matt = lerp(1, 0.72, sturm); // schwere Wolken: dunkel und bleiern statt milchig
    // Sonnenbahn: morgens Osten (+x), mittags Sueden (+z), abends Westen. Hoechstens 35 Grad hoch, um 16:30 Uhr 30 Grad: den ganzen Tag lange Schatten und Licht von der Seite
    const day = hour > 5.4 && hour < 19.6, p = day ? (hour - 5.4) / 14.2 : (((hour - 19.6 + 24) % 24) / 9.8), w = Math.sin(Math.PI * p), az = day ? 1.76 + 3.4 * (p - 0.5) : Math.PI * (1.12 - 0.86 * p) + 0.35, el = day ? 0.16 + 0.45 * Math.pow(Math.max(0, w), 0.47) : 0.30 + 0.62 * w;
    U.sunDir.value.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    this.hemi.color.lerpColors(oben, horizont, 0.55).lerp(TRUEB.licht, o * 0.6 * (1 - nacht)); this.hemi.groundColor.copy(boden).lerp(TRUEB.boden, o * 0.6 * (1 - nacht)); this.hemi.intensity = lerp(num(1), Math.max(num(1) * 1.72, 2.6), o) * hell;
    this.sun.color.copy(sonne).lerp(TRUEB.sonne, o * 0.6); this.sun.intensity = num(0) * lerp(1, 0.10, smooth(0.1, 0.85, o)); U.sunCol.value.copy(this.sun.color);
    U.skyTop.value.copy(oben).lerp(z1.lerpColors(TRUEB.wolke, TRUEB.blei, sturm), trueb * 0.75).multiplyScalar(matt); U.skyHor.value.copy(horizont).lerp(z1.lerpColors(TRUEB.horizont, TRUEB.horizontBlei, sturm), trueb * 0.75).multiplyScalar(matt);
    U.fogCol.value.copy(dunst).lerp(z1.lerpColors(TRUEB.dunst, TRUEB.dunstBlei, sturm), trueb * 0.7); U.fogSun.value.copy(streu).lerp(U.fogCol.value, o * 0.8); U.fogDen.value = lerp(0.0034, 0.0042, o);
    U.night.value = nacht; U.cloudAmt.value = lerp(0.35, 0.22, o); stelleSterne(nacht, o, hour); stelleHimmel(nacht, o, U.sunDir.value);
  }
  // Schattenkamera stabil um den Blickpunkt fuehren (auf Texel gerastet, damit Schatten nicht flimmern)
  update(dt, focus, range) {
    const W = U.wind.value, zug = dt * 0.0024 * (0.4 + 0.6 * W.z), K = windwucht(W.z, this.ruhig, U.wucht.value), lauf = dt * 0.0389 * (Math.min(K.x, 2.5) / 2.5) ** 0.35, B = U.boe.value; U.time.value += dt; U.windT.value += dt * W.z;
    U.cloudOff.value.x -= W.x * zug; U.cloudOff.value.y -= W.y * zug; B.set((B.x + W.x * lauf) % 1, (B.y + W.y * lauf) % 1); // Wolken, Boeen und Rauch ziehen in dieselbe Richtung
    if (range) this.setShadowRange(Math.round(range / 6) * 6);
    if (focus) this.focus.copy(focus);
    const d = U.sunDir.value, s = this.sun.shadow, texel = this.range * 2 / s.mapSize.x, z = d, x = vx.copy(OBEN).cross(z).normalize(), y = vy.crossVectors(z, x);
    // Tiefenversatz waechst mit der Texelgroesse und mit flacher Sonne: nah haengt der Schatten am Fuss, weit draussen flimmert nichts
    const h = Math.max(0.2, d.y), cot = Math.sqrt(1 - h * h) / h; s.bias = -cl(texel * 2.1 * cot - s.normalBias / h + 0.05, 0.06, 0.6) / (s.camera.far - s.camera.near);
    const f = this.focus, px = Math.round(f.dot(x) / texel) * texel, py = Math.round(f.dot(y) / texel) * texel, pz = f.dot(z);
    const t = this.sun.target.position.set(0, 0, 0).addScaledVector(x, px).addScaledVector(y, py).addScaledVector(z, pz);
    this.sun.position.copy(t).addScaledVector(d, 150); this.sun.target.updateMatrixWorld(); this.sun.updateMatrixWorld();
  }
}
