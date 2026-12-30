// Feuer, Rauch und Nacht der Belagerung. Vertrag: docs/BELAGERUNG.md und Kopf von js/render/sturm.js.
// Keine neuen Lichter: Große Brände leuchten über die Lampen in fx.js. Fackeln, Wachfeuer und brennendes Gerät malen ihren Schein je Bild in eine kleine Lichtkarte (Blick von oben, zwei Etagen: Boden und Wehrgang).
// Alle Stoffe der Welt lesen sie über scene.fogNode mit: Rasen, Quader und Waffenröcke behalten im Schein ihre eigene Farbe, das kostet keinen Zeichenaufruf und keinen Eingriff in fremde Dateien.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, attribute, uniform, varying, varyingProperty, texture, uv, output, diffuseColor, normalWorld, normalLocal, normalGeometry, positionWorld, positionLocal, positionView, positionGeometry, cameraViewMatrix, cameraPosition,
  vec2, vec3, vec4, float, mix, select, smoothstep, step, clamp as tclamp, max as tmax, min as tmin, abs as tabs, dot, cross, mod, normalize, length, exp as texp, pow as tpow, sin as tsin, cos as tcos, sqrt as tsqrt,
} from '../../lib/three.tsl.js';
import { Mesher, LAY } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial, buildTex } from './material.js';
import { U, noiseTex, shadowWithClouds } from './atmos.js';
import { pull, FX, spriteTex, particleFade } from './fx.js';
import { CLIPS } from './figures/clips.js';
import { pose, solve, B as BEIN, J, HAND, NB } from './figures/rig.js';
import { mass, zieh } from './figures/altmass.js';
import { clipAn } from './figures.js';
import { TROOPS } from './figures/troops.js';
import { UNITS } from '../data/units.js';
import { hash2 } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const { sin, cos, min, max, abs, hypot, floor, exp, PI } = Math, floorN = x => x.floor();
const SCHEIN = [1, 0.434, 0.117], W4 = [0, 0, 0, 0]; // #ffb060

// ---------- 1. Lichtkarte: je Zelle Stärke, Höhe und Richtung der Flammen ringsum, alles mit der Stärke gewichtet. Links Lichter am Boden, rechts Lichter auf Mauern und Türmen ----------
const LN = 160, WEITE = [48, 64, 80, 104, 136, 176], F16 = typeof Float16Array === 'function';
class Lichtkarte {
  constructor() {
    const n = LN * LN * 8; this.a = F16 ? new Float16Array(n) : new Float32Array(n); this.b = F16 ? new Uint16Array(this.a.buffer) : new Uint16Array(n); this.n = 0; this.leer = true;
    const t = this.tex = new THREE.DataTexture(this.b, LN * 2, LN, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.mitte = uniform(new THREE.Vector2()); this.breite = uniform(64); this.basis = uniform(0); this.an = uniform(0);
  }
  // hängt sich vor den Dunst: erst kommt der Schein auf die Fläche, dann der Dunst darüber
  vor(dunst) {
    return Fn(() => {
      const n = normalWorld.toVar(), p = positionWorld.toVar(), l = float(0).toVar();
      If(this.an.greaterThan(0.002), () => {
        const m = p.xz.sub(this.mitte).div(this.breite).toVar(), rand = smoothstep(0.5, 0.44, tmax(tabs(m.x), tabs(m.y))), k = tclamp(m.add(0.5), 0.5 / LN, 1 - 0.5 / LN).toVar(), y = p.y.sub(this.basis).toVar();
        for (const [o, um] of [[0, 0.22], [0.5, 0.02]]) { // am Boden greift das Licht etwas um die Figuren herum, oben nicht: Die Außenseite der Mauer bleibt dunkel
          const q = texture(this.tex, vec2(k.x.mul(0.5).add(o), k.y)).level(0).toVar(), i = float(1).div(tmax(q.r, 1e-4)).toVar(), dy = q.g.mul(i).sub(y).toVar(), d = normalize(vec3(q.b.mul(i), dy.add(0.05), q.a.mul(i)));
          const tief = tmax(dy.sub(1.5), 0), hoch = tmax(dy.negate(), 0); l.addAssign(q.r.mul(tclamp(dot(n, d).mul(1 - um).add(um), 0, 1)).div(tief.mul(tief).mul(0.7).add(hoch.mul(hoch).mul(0.55)).add(1)));
        }
        l.assign(l.div(l.mul(0.16).add(1)).mul(rand).mul(this.an)); // viele Fackeln dicht beieinander blenden nicht
      });
      const e = diffuseColor.rgb, gruen = smoothstep(0.05, 0.4, e.g.sub(tmax(e.r, e.b)).div(tmax(e.g, 1e-3))), warm = mix(e, vec3(dot(e, vec3(0.4, 0.45, 0.15))), gruen.mul(0.5).add(0.3)); // Rasen gibt im Feuerschein sein Grün auf, sonst wird er giftgelb. Waffenröcke behalten ihre Farbe
      output.assign(vec4(output.rgb.add(warm.mul(vec3(...SCHEIN)).mul(l)), output.a)); return dunst;
    })();
  }
  // Fenster um den sichtbaren Boden legen, auf Zellen gerastet, damit der Schein beim Fahren nicht schwimmt
  auf(v, an) {
    this.an.value = an; this.n++; if (an < 0.002) { this.zu = true; return false; } this.zu = false; if (!this.leer) this.a.fill(0); this.leer = true;
    const B = this.B = WEITE.find(b => b > v.dist * 1.72) || WEITE.at(-1), t = this.t = B / LN, f = v.dist * 0.18, x = Math.round((v.x + sin(v.yaw) * f) / t) * t, z = Math.round((v.z + cos(v.yaw) * f) / t) * t; this.mitte.value.set(x, z); this.breite.value = B; this.basis.value = this.y = v.y; this.x0 = x - B / 2; this.z0 = z - B / 2; return true;
  }
  lege(x, y, z, r, I, oben) {
    if (this.zu) return; const t = this.t, a = this.a, gx = (x - this.x0) / t - 0.5, gz = (z - this.z0) / t - 0.5, R = r / t, i0 = max(0, Math.ceil(gx - R)), i1 = min(LN - 1, floor(gx + R)), j0 = max(0, Math.ceil(gz - R)), j1 = min(LN - 1, floor(gz + R)), h = y - this.y, rr = 1 / (r * r), o0 = oben ? LN * 4 : 0; if (i0 > i1 || j0 > j1) return; this.leer = false;
    for (let j = j0; j <= j1; j++) for (let i = i0, dz = (gz - j) * t; i <= i1; i++) { const dx = (gx - i) * t, d2 = dx * dx + dz * dz, q = 1 - d2 * rr; if (q <= 0) continue; const w = I * q * q / (1 + 0.8 * d2), o = (j * LN * 2 + i) * 4 + o0; a[o] += w; a[o + 1] += w * h; a[o + 2] += w * dx; a[o + 3] += w * dz; }
  }
  fertig() { if (this.zu) return; if (!F16) { if (this.n % 3) return; const f = THREE.DataUtils.toHalfFloat; for (let i = 0; i < this.a.length; i++) this.b[i] = this.a[i] ? f(this.a[i]) : 0; } this.tex.needsUpdate = true; } // ohne Float16Array wird nur jedes dritte Bild umgerechnet
}
let KARTE = null; const SCHEINE = new WeakMap(); // je Seite eine Karte und je Dunst ein Knoten: Beim nächsten Spiel bleiben übersetzte Stoffe gültig

// ---------- 2. Flammen: ein Netz für alle Fackeln, Feuerwände und Schweife. Zunge und Hof liegen auf einer Fläche, alles Flackern rechnet die Grafikkarte ----------
const FN = 640, ART = { FACKEL: 0, LOHE: 1, HOF: 2, SCHWEIF: 3 };
const glutfarbe = Fn(([T]) => mix(mix(vec3(0.18, 0.026, 0.0), vec3(0.6, 0.085, 0), smoothstep(0.0, 0.30, T)), mix(vec3(1.12, 0.3, 0), vec3(1.7, 0.96, 0.035), smoothstep(0.78, 1.16, T)), smoothstep(0.31, 0.82, T)).mul(U.night.mul(-0.2).add(1)));
function flammenStoff(u) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.lights = false;
  const A = attribute('fA', 'vec4'), B = attribute('fB', 'vec4'), C = attribute('fC', 'vec4'), q = positionGeometry.xy, vQ = varyingProperty('vec4', 'feQ'), vC = varyingProperty('vec4', 'feC'), vS = varyingProperty('vec2', 'feS'); // A Ort + halbe Größe, B Achse + Zufall + 2 × Art, C Kraft, Breite, Höhe der Zunge, Hof
  m.vertexNode = Fn(() => {
    const c = cameraViewMatrix.mul(vec4(A.xyz, 1)).xyz.toVar(), ax = cameraViewMatrix.mul(vec4(B.xyz, 0)).xyz.toVar(), pr = ax.xy.sub(c.xy.mul(ax.z.div(tmin(c.z, -0.01)))).toVar(), pl = tmax(length(pr), 1e-4).toVar(), dr = pr.div(pl).toVar(), art = B.w.mul(0.5).floor().toVar(), schw = step(2.5, art), s = A.w;
    const lang = mix(pl.mul(0.64).add(0.36), pl.mul(C.z), schw), xx = q.x.mul(mix(tmax(float(1), C.y.mul(1.5)), C.y, schw)), yy = mix(mix(float(-0.66), tmax(float(1.34), C.z.mul(1.08)), q.y.mul(0.5).add(0.5)), q.y.sub(1), schw); // die Fläche fasst Zunge und Hof. Steil von oben wird die Flamme kürzer, aber nie platt
    vQ.assign(vec4(select(schw.greaterThan(0.5), q, vec2(xx, yy)), s, B.w.sub(art.mul(2)))); vC.assign(C); vS.assign(vec2(art, particleFade(c.z.negate(), s)));
    return pull(c.add(vec3(dr.mul(yy.mul(s).mul(lang)).add(vec2(dr.y, dr.x.negate()).mul(xx.mul(s))), 0)), select(art.lessThan(0.5), float(0.065), tmax(s.mul(0.4), 0.16)));
  })();
  m.colorNode = Fn(() => {
    const art = vS.x, sd = vQ.w, k = vC.x, x0 = vQ.x.div(tmax(vC.y, 0.01)).toVar(), by = vQ.y.div(tmax(vC.z, 0.01)).toVar(), gr = vQ.z.mul(vC.y), rgb = vec3(0).toVar(), a = float(0).toVar(), t = u.t;
    const bf = gr.mul(0.31).add(0.2).toVar(), nb = texture(noiseTex, vec2(x0.mul(bf).add(sd.mul(5.7)), by.mul(bf.mul(0.9)).sub(t.mul(0.40)).add(sd.mul(3.3)))).level(1).r.toVar(), nc = texture(noiseTex, vec2(x0.mul(bf.mul(0.62)).add(sd.mul(9.1)), by.mul(bf.mul(0.5)).sub(t.mul(0.23)))).level(1).g.toVar();
    If(art.lessThan(1.5), () => {
      const bx = x0.div(smoothstep(-0.06, 0.3, by).mul(0.5).add(0.5)).add(nb.sub(0.5).mul(by).mul(1.2)).toVar(), env = float(1).sub(tpow(tabs(bx), 1.6).mul(by.mul(1.2).add(by.mul(by).mul(2.4)).add(1))).sub(by.mul(0.9)), rim = smoothstep(1.0, 0.74, by).mul(smoothstep(1.35, 1.0, tabs(x0)));
      const T = env.mul(0.95).add(nb.sub(0.5).mul(by.mul(2.6).add(0.35))).add(nc.sub(0.5).mul(by.mul(1.65).add(0.42))).sub(float(1).sub(rim).mul(0.9)).toVar();
      a.assign(smoothstep(-0.08, 0.055, by.sub(bx.mul(bx).mul(0.05))).mul(smoothstep(0, 0.35, T)).mul(rim).mul(smoothstep(0, 0.55, k))); rgb.assign(glutfarbe(T).mul(a));
    }).ElseIf(art.greaterThan(2.5), () => { const v = vQ.y.mul(0.5).add(0.5), x = tabs(vQ.x), kern = texp(x.mul(x).mul(-9)).mul(tpow(v, 1.5)).mul(smoothstep(1.0, 0.9, v)); rgb.assign(mix(vec3(1.3, 0.20, 0.01), vec3(3.0, 1.5, 0.28), tpow(v, 3)).mul(kern).mul(k)); a.assign(kern.mul(0.25).mul(k)); });
    const r = length(vec2(vQ.x, vQ.y.sub(0.34))).toVar(), hof = tpow(tmax(float(1).sub(r), 0), 2.2).mul(0.62).add(texp(r.mul(r).mul(-13)).mul(0.38)).mul(step(art, 2.5)).mul(vC.w).mul(k).toVar(), deckt = a.mul(0.86).toVar(); // der Hof deckt halb: Rein aufaddiert würde er auf Mondblau rosa
    return vec4(rgb.add(vec3(1.0, 0.34, 0.045).mul(hof)), deckt.add(hof.mul(0.5).mul(deckt.oneMinus()))).mul(vS.y);
  })();
  return m;
}
class Flammen {
  constructor(root, u) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.d = new Float32Array(FN * 12); this.buf = new THREE.InstancedInterleavedBuffer(this.d, 12).setUsage(THREE.DynamicDrawUsage); for (const [n, o] of [['fA', 0], ['fB', 4], ['fC', 8]]) g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, o)); g.instanceCount = 0; this.n = 0;
    const e = this.mesh = new THREE.Mesh(g, flammenStoff(u)); e.name = 'feuer-flammen'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.renderOrder = 21; root.add(e);
  }
  // Ort = Fuß der Flamme, s = halbe Größe der Fläche, (ax, ay, az) Achse, b und h = halbe Breite und Höhe der Zunge als Anteil von s, hof = Leuchten ringsum
  put(x, y, z, s, ax, ay, az, sd, art, k, b, h, hof) { if (this.n >= FN || k < 0.01) return; const l = art === ART.SCHWEIF ? 1 : 1 / hypot(ax, ay, az), o = this.n++ * 12, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = ax * l; d[o + 5] = ay * l; d[o + 6] = az * l; d[o + 7] = sd % 1 + art * 2; d[o + 8] = k; d[o + 9] = b; d[o + 10] = h; d[o + 11] = hof; }
  fertig(halt) { const n = this.geo.instanceCount = this.n; this.mesh.visible = n > 0 || halt; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 12); this.buf.needsUpdate = true; } this.n = 0; }
}

// ---------- 3. Brandboden: verkohlte Streifen des Pechgrabens, Glutbetten und Brandflecken. Ein Netz auf dem Gelände, die Plätze laufen um ----------
const BN = 150, BG = 6, NB4 = [[0, 1], [1, 0], [0, -1], [-1, 0]];
function bodenStoff(u) {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0, roughness: 0.97 }), roh = attribute('zeit', 'vec4'), Z = varying(roh), M = varying(attribute('form', 'vec4')), p = varying(attribute('lok', 'vec2')); // zeit: Beginn, Ende der Flammen, Leben danach, Dauer der Glut. form: Anschlüsse 0..15 oder -1 = rund, Halbmesser, Zufall, Kraft
  const n1 = texture(noiseTex, positionWorld.xz.mul(0.13).add(M.z)).r.sub(0.5), n2 = texture(noiseTex, positionWorld.xz.mul(0.4).add(M.z)).r.sub(0.5), n3 = texture(noiseTex, positionWorld.xz.mul(0.31).add(M.z).add(vec2(0, u.t.mul(0.0025)))).r, n4 = texture(noiseTex, positionWorld.xz.mul(0.52).sub(M.z)).r, rund = step(M.x, -0.5), ab = u.t.sub(Z.y);
  const lage = Fn(() => { // x = Abstand vom Kern (1 = Rand), y = Schnitt an der Kachelgrenze, damit sich Nachbarn nicht doppelt schwärzen
    const d = length(p).toVar(), s = float(1).toVar(); NB4.forEach(([x, z], k) => { const an = mod(floorN(M.x.div(2 ** k)), 2), l = p.x.mul(x).add(p.y.mul(z)), t = tclamp(l, 0, 0.5); d.assign(mix(d, tmin(d, length(p.sub(vec2(x, z).mul(t)))), an)); s.mulAssign(float(1).sub(an.mul(step(0.5, l)))); });
    return mix(vec2(d.div(0.6), s), vec2(length(p).div(M.y), 1), rund);
  })().toVar(), e = lage.x.add(n1.mul(0.62)).add(n2.mul(0.24)).toVar();
  const heiss = smoothstep(Z.w, 0, ab).toVar(), ader = smoothstep(0.05, 0.0, tabs(n3.sub(0.5))), nest = smoothstep(0.50, 0.68, n4), saum = texp(e.sub(0.9).div(0.11).mul(e.sub(0.9).div(0.11)).negate()), bett = smoothstep(0.85, 0.2, e).mul(ader.mul(0.45).add(nest.mul(0.95)).add(smoothstep(0.55, 0.0, e).mul(0.35))), glut = mix(saum.mul(nest.mul(0.8).add(0.35)), bett, rund).mul(heiss.mul(heiss)).mul(lage.y).toVar();
  m.positionNode = select(u.t.sub(roh.y).greaterThan(roh.z), vec3(0, -9999, 0), positionLocal); m.vertexNode = pull(positionView, 0.15);
  m.colorNode = mix(mix(vec3(0.012, 0.010, 0.009), vec3(0.085, 0.068, 0.054), smoothstep(-0.25, 0.4, n2.add(e.sub(0.7).mul(0.6)))), vec3(0.24, 0.225, 0.21), smoothstep(0.06, 0.24, n2).mul(smoothstep(3, 24, ab)).mul(0.5)); // erst schwarz, dann liegt graue Asche in den Mulden
  m.opacityNode = smoothstep(1.08, 0.7, e).mul(lage.y).mul(smoothstep(0, 1.4, u.t.sub(Z.x))).mul(smoothstep(Z.z, Z.z.mul(0.7), ab)).mul(M.w).mul(0.94);
  m.emissiveNode = mix(vec3(1.0, 0.075, 0.001), vec3(1.9, 0.56, 0.02), heiss.mul(ader.mul(0.5).add(nest.mul(0.4)).add(0.1))).mul(glut).mul(tsin(u.t.mul(6.1).add(positionWorld.x.mul(3)).add(positionWorld.z.mul(2.3))).mul(0.14).add(1.05)); m.receivedShadowNode = shadowWithClouds; return m;
}
class Brandboden {
  constructor(root, H, fx) {
    this.H = H; this.fx = fx; this.k = 0; this.bis = 0; const nv = BN * BG * BG, idx = [], g = this.geo = new THREE.BufferGeometry(); for (let s = 0; s < BN; s++) for (let y = 0; y < BG - 1; y++) for (let x = 0; x < BG - 1; x++) { const a = s * BG * BG + y * BG + x; idx.push(a, a + BG, a + 1, a + 1, a + BG, a + BG + 1); }
    this.at = [['position', 3], ['normal', 3], ['lok', 2], ['zeit', 4], ['form', 4]].map(([n, k]) => { const a = new THREE.BufferAttribute(new Float32Array(nv * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }); this.at[3].array.fill(-9); g.setIndex(idx);
    const e = this.mesh = new THREE.Mesh(g, bodenStoff(fx.u)); e.name = 'feuer-boden'; e.frustumCulled = false; e.receiveShadow = true; e.renderOrder = 3; e.matrixAutoUpdate = false; root.add(e);
  }
  // form = Anschlüsse an die vier Nachbarkacheln oder -1 = rund. brennt = Sekunden bis zum Ende der Flammen
  lege(x, z, r, form, brennt, leben, glut, kraft = 1) {
    const s = this.k++ % BN * BG * BG, [p, n, l, t, f] = this.at, H = this.H, now = this.fx.t, sd = hash2(x * 7 | 0, z * 7 | 0, 5); this.bis = max(this.bis, now + brennt + leben);
    for (let j = 0; j < BG; j++) for (let i = 0; i < BG; i++) { const q = s + j * BG + i, lx = (i / (BG - 1) * 2 - 1) * r, lz = (j / (BG - 1) * 2 - 1) * r, X = x + lx, Y = z + lz, e = 0.2, nx = H(X - e, Y) - H(X + e, Y), nz = H(X, Y - e) - H(X, Y + e), k = 1 / hypot(nx, 2 * e, nz); p.setXYZ(q, X, H(X, Y) + 0.02, Y); n.setXYZ(q, nx * k, 2 * e * k, nz * k); l.setXY(q, lx, lz); t.setXYZW(q, now, now + brennt, leben, glut); f.setXYZW(q, form, form < 0 ? r * 0.92 : 1, sd, kraft); }
    for (const a of this.at) { a.addUpdateRange(s * a.itemSize, BG * BG * a.itemSize); a.needsUpdate = true; }
  }
  fertig(halt) { this.mesh.visible = this.bis > this.fx.t || halt; }
}

// ---------- 4. Kohle: Gerät, das brennt. Es behält seine Teile und Bewegungen aus siege.js, wird aber von oben nach unten schwarz, mit glühendem Saum. Dazu glimmende Balken ----------
const KS = 32, GS = 20; // Zahlen je Instanz hier und in siege.js (dort Matrixzeilen 0..11, Farbe 12..14, Zufall 19)
function kohleStoff(u) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.94 }), [a, b, c, T, O, S, W, D] = ['kR0', 'kR1', 'kR2', 'kT', 'kO', 'kS', 'kW', 'kD'].map(n => attribute(n, 'vec4')); // T Farbe + Zufall, O Standort, S Brand, Höhe, Glut, durchglüht 0/1, W Schnitt unten und oben, Kippwinkel, Fallhöhe, D Fallrichtung, Versatz, Auflösung
  const h = varyingProperty('float', 'koH'), vA = varying(attribute('aux', 'vec4')), pg = varying(positionGeometry), vT = varying(T), vS = varying(S), vW = varying(W), vD = varying(D);
  m.positionNode = Fn(() => {
    const g = vec4(positionGeometry, 1), n = normalGeometry, r = vec3(dot(a, g), dot(b, g), dot(c, g)).sub(O.xyz).toVar(), nn = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)).toVar(), k = vec3(D.y, 0, D.x.negate()), co = tcos(W.z), si = tsin(W.z), dreh = v => v.mul(co).add(cross(k, v).mul(si)).add(k.mul(dot(k, v).mul(co.oneMinus()))); h.assign(r.y);
    r.y.subAssign(tmax(W.x, 0)); r.assign(dreh(r)); nn.assign(dreh(nn)); r.y.assign(tmax(r.y.add(tmax(W.x, 0)).sub(W.w), select(W.w.greaterThan(0.001), float(0.02), float(-9)))); r.x.addAssign(D.x.mul(D.z)); r.z.addAssign(D.y.mul(D.z)); normalLocal.assign(normalize(nn)); return r.add(O.xyz); // was fällt, bleibt am Boden liegen statt darin zu versinken
  })();
  const lay = tmin(vA.x.add(0.5).floor(), 19), tx = texture(buildTex(), uv()).depth(lay.toInt()), nz = texture(noiseTex, pg.xy.mul(0.13).add(pg.zz.mul(vec2(0.09, 0.15))).add(vT.w.mul(3.7))), n2 = texture(noiseTex, pg.xz.mul(0.27).add(pg.yy.mul(vec2(0.21, 0.13))).add(vT.w)).r;
  const x = vS.x.div(0.72), f = h.sub(vS.y.mul(float(1).sub(x.mul(x)))).add(nz.r.sub(0.5).mul(1.7)).add(tx.a.sub(0.5).mul(0.24)).toVar(), k = smoothstep(-0.3, 0.35, f).toVar(), aufl = nz.r.mul(0.55).add(n2.mul(0.45)), grenze = vD.w.mul(0.75).add(0.14), stoff = step(11.5, vA.x).mul(step(vA.x, 12.5));
  const alb = attribute('color', 'vec3').mul(mix(vec3(1), vT.xyz, vA.w)).mul(tx.rgb.mul(2)).mul(mix(float(1), vA.y, 0.45)), kohle = vec3(0.021, 0.018, 0.016).mul(tx.r.mul(tx.r).mul(4)).add(vec3(0.075, 0.07, 0.066).mul(smoothstep(0.5, 0.66, n2)).mul(smoothstep(0.3, 0.9, normalWorld.y))); // Asche auf allem, was oben liegt
  m.colorNode = mix(alb, kohle, k); m.aoNode = vA.y;
  const voll = vS.w.mul(vS.z).mul(n2.mul(1.3).add(0.25)), fl = tsin(u.t.mul(8.3).add(pg.x.mul(5)).add(pg.y.mul(3))).mul(0.18).add(1), saum = smoothstep(0.26, 0.0, tabs(f)), fuge = smoothstep(0.46, 0.2, tx.a).mul(smoothstep(0.42, 0.62, n2)).mul(k), nest = smoothstep(0.58, 0.74, n2).mul(k), rand = smoothstep(0.10, 0.0, aufl.sub(grenze)).mul(step(0.002, vD.w)), glut = saum.mul(0.9).add(fuge.mul(texp(tmax(f, 0).mul(-0.55)).mul(0.9).add(0.35))).add(nest.mul(0.55)).add(rand.mul(2.2)).add(voll).mul(vS.z).mul(fl); // Glut sitzt am Saum, in den Fugen der Bohlen und in ein paar Nestern, der Rest ist schwarz: So bleibt die Form lesbar
  m.emissiveNode = mix(vec3(0.85, 0.055, 0.001), vec3(1.65, 0.43, 0.018), tclamp(glut.mul(0.7), 0, 1)).mul(glut);
  m.maskNode = h.greaterThan(vW.x).and(h.lessThan(vW.y)).and(aufl.greaterThan(grenze).or(vD.w.lessThan(0.002))).and(stoff.lessThan(0.5).or(k.lessThan(0.6)).or(n2.lessThan(0.47))); // Tuch und Häute brennen durch
  m.receivedShadowNode = shadowWithClouds; return m;
}
const packe = m => { const n = m.pos.length / 3, nor = new Int8Array(n * 4), col = new Float32Array(n * 4), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { nor[i * 4 + k] = clamp(Math.round(m.nor[i * 3 + k] * 127), -127, 127); col[i * 4 + k] = m.col[i * 3 + k]; } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2)); g.setAttribute('color', new THREE.Float16BufferAttribute(col, 4)); g.setAttribute('aux', new THREE.Float16BufferAttribute(m.aux, 4)); return g; }; // gleicher Aufbau wie in siege.js, damit ein übersetzter Stoff für alles reicht
function balken(m) { m.groundAO = false; const o = { c: P.oakLight, lay: LAY.TIMBER, noAO: true }; m.beam(-0.5, 0, 0, 0.36, 0, 0, 0.12, { ...o, tw: 0.14 }); for (const [y, z, l] of [[0.028, 0.03, 0.15], [-0.03, -0.03, 0.09], [0.02, -0.035, 0.05]]) m.beam(0.34, y, z, 0.36 + l, y * 0.6, z * 0.7, 0.05, o); m.beam(-0.2, 0.05, 0.02, -0.12, 0.2, 0.09, 0.05, o); }
class Kohle {
  constructor(root, u) { this.root = root; this.mat = kohleStoff(u); this.G = new Map(); const m = new Mesher(); m.seed = 9; balken(m); this.holz = packe(m); this.gruppe('balken', this.holz, 40); }
  gruppe(k, geo, cap = 8) {
    let g = this.G.get(k); if (g) return g; const q = new THREE.InstancedBufferGeometry(); for (const n in geo.attributes) q.setAttribute(n, geo.attributes[n]); q.instanceCount = 0; const e = new THREE.Mesh(q, this.mat); e.name = 'feuer-kohle:' + k; e.frustumCulled = false; e.matrixAutoUpdate = false; e.castShadow = e.receiveShadow = true; this.root.add(e); g = { geo: q, mesh: e, n: 0, cap: 0, d: null, buf: null }; this.G.set(k, g); this.weite(g, cap); return g;
  }
  weite(g, cap) { const d = new Float32Array(cap * KS); if (g.d) d.set(g.d); g.d = d; g.cap = cap; const b = g.buf = new THREE.InstancedInterleavedBuffer(d, KS, 1).setUsage(THREE.DynamicDrawUsage); ['kR0', 'kR1', 'kR2', 'kT', 'kO', 'kS', 'kW', 'kD'].forEach((n, i) => g.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); }
  // r = Feld mit Matrixzeilen und Farbe ab Stelle o (Aufbau wie siege.js)
  put(k, geo, r, o, sd, x, y, z, brand, hoehe, glut, lo = -99, hi = 99, wink = 0, fall = 0, dx = 1, dz = 0, vers = 0, aufl = 0) {
    const g = this.gruppe(k, geo); if (g.n >= g.cap) this.weite(g, g.cap * 2); const i = g.n++ * KS, d = g.d; for (let j = 0; j < 15; j++) d[i + j] = r[o + j]; d[i + 15] = sd; d[i + 16] = x; d[i + 17] = y; d[i + 18] = z; d[i + 20] = brand; d[i + 21] = hoehe; d[i + 22] = glut; d[i + 23] = k === 'balken' ? 1 : 0; d[i + 24] = lo; d[i + 25] = hi; d[i + 26] = wink; d[i + 27] = fall; d[i + 28] = dx; d[i + 29] = dz; d[i + 30] = vers; d[i + 31] = aufl;
  }
  fertig(halt) { for (const g of this.G.values()) { g.geo.instanceCount = g.n; g.mesh.visible = g.n > 0 || halt; if (g.n) { g.buf.clearUpdateRanges(); g.buf.addUpdateRange(0, g.n * KS); g.buf.needsUpdate = true; } g.n = 0; } }
}
// Wo es brennt, je Gerät: [x, y, z, Größe, ab diesem Brand]. Die erste Stelle ist der Anfang: Dachfirst, oberste Bühne, Querbaum
const BRAND = {
  belfry: { h: 4.72, r: 1.05, P: [[0.22, 3.9, -0.3, 0.62, 0], [-0.3, 3.95, 0.1, 1.0, 0.24], [0.35, 3.2, -0.6, 1.0, 0.3], [-0.1, 4.2, -0.35, 1.7, 0.5], [0.75, 2.5, -0.1, 1.0, 0.44], [-0.76, 2.3, -0.4, 1.1, 0.52], [0, 1.9, -0.85, 1.3, 0.58], [-0.5, 0.9, 0.5, 1.1, 0.64], [0.6, 0.6, 0.45, 1.2, 0.68], [0, 0.4, -0.7, 1.3, 0.72], [0.1, 3.1, 0.5, 1.2, 0.6]] },
  ram: { h: 1.9, r: 1.0, P: [[0, 1.8, -1.0, 0.55, 0], [0.05, 1.82, -0.35, 0.85, 0.24], [0.4, 1.45, -1.1, 0.75, 0.34], [-0.42, 1.4, -0.3, 0.8, 0.42], [0, 1.75, 0.25, 1.05, 0.52], [0, 1.2, -1.45, 1.1, 0.6], [0.65, 0.7, -0.5, 1.0, 0.66], [-0.65, 0.7, -0.9, 1.0, 0.7], [0, 1.6, -0.6, 1.4, 0.66]] },
  catapult: { h: 1.55, r: 0.9, P: [[0.05, 1.38, 0.42, 0.5, 0], [-0.32, 1.36, 0.44, 0.7, 0.24], [0.36, 1.0, 0.5, 0.75, 0.36], [0, 0.95, 0.2, 1.05, 0.5], [-0.3, 0.5, -0.45, 0.95, 0.58], [0.35, 0.45, 0.85, 0.95, 0.64], [0, 0.55, 0.3, 1.35, 0.66]] },
  trebuchet: { h: 2.9, r: 1.1, P: [[0.1, 2.68, 0, 0.6, 0], [-0.45, 2.4, 0.2, 0.85, 0.24], [0.5, 1.9, 0.35, 0.9, 0.34], [0, 2.5, 0, 1.3, 0.5], [0.5, 1.1, -0.6, 1.1, 0.56], [-0.5, 0.9, 0.6, 1.1, 0.62], [0, 0.4, -1.1, 1.2, 0.66], [0, 0.6, 0.3, 1.5, 0.68]] },
  mantlet: { h: 1.5, r: 0.7, P: [[0.3, 1.3, 0.1, 0.5, 0], [-0.32, 1.25, 0.12, 0.7, 0.26], [0, 0.8, 0.1, 0.95, 0.45], [0, 0.4, -0.3, 1.0, 0.62]] },
  firebolt: { h: 1.4, r: 0.8, P: [[0, 1.2, 0.1, 0.5, 0], [0.3, 0.9, 0.3, 0.7, 0.28], [-0.3, 0.7, 0, 0.8, 0.45], [0, 0.4, -0.2, 1.1, 0.62]] },
  firecart: { h: 1.2, r: 0.8, P: [[0, 1.0, 0.1, 0.6, 0], [0.15, 0.9, 0.35, 0.95, 0.24], [-0.15, 0.8, -0.3, 1.05, 0.42], [0, 0.6, 0, 1.5, 0.6]] },
};

// ---------- 5. Rauchsäule: höchstens 40 große Wolken über dem Schwerpunkt der Brände, von hinten nach vorn sortiert ----------
const RN = 40;
function rauchStoff(u) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.lights = false;
  const A = attribute('rA', 'vec4'), B = attribute('rB', 'vec4'), q = positionGeometry.xy, vQ = varyingProperty('vec4', 'raQ'), vB = varyingProperty('vec4', 'raB'); // A Ort + Größe, B Deckung, Drehung, Zufall, Feuerschein von unten
  m.vertexNode = Fn(() => { const c = cameraViewMatrix.mul(vec4(A.xyz, 1)).xyz, co = tcos(B.y), si = tsin(B.y); vQ.assign(vec4(q, co, si)); vB.assign(B); return pull(c.add(vec3(q.mul(A.w), 0)), A.w.mul(0.7)); })();
  m.colorNode = Fn(() => { // dieselben gezupften Ballen wie der Rauch in fx.js, nur groß, langsam und vom Rauschen verformt
    const p = vQ.xy, co = vQ.z, si = vQ.w, o = vec2(co.mul(p.x).sub(si.mul(p.y)), si.mul(p.x).add(co.mul(p.y))), sd = vB.z, n1 = texture(noiseTex, o.mul(0.12).add(vec2(sd.mul(7.1), sd.mul(3.7).sub(u.t.mul(0.006))))).r.sub(0.5).toVar(), n2 = texture(noiseTex, o.mul(0.31).add(vec2(sd.mul(2.9).add(u.t.mul(0.005)), sd.mul(8.3).sub(u.t.mul(0.014))))).r.sub(0.5).toVar();
    const t = texture(spriteTex(), o.add(vec2(n1, n2).mul(0.36)).mul(0.5).add(0.5)).depth(sd.mul(3.99).floor().toInt()).toVar(), dicht = tclamp(t.a.sub(n2.mul(0.5)).sub(0.066).div(0.72), 0, 1).mul(smoothstep(0.35, 1, length(p)).oneMinus()).toVar(), nx = t.g.mul(2).sub(1), ny = t.b.mul(2).sub(1), ax = co.mul(nx).add(si.mul(ny)), ay = co.mul(ny).sub(si.mul(nx)), n = vec3(ax, ay, tsqrt(tmax(float(1).sub(ax.mul(ax)).sub(ay.mul(ay)), 0))).toVar(), oben = dot(n, u.upV).mul(0.5).add(0.5).toVar();
    const licht = u.sun.mul(tclamp(dot(n, u.sunV).mul(0.75).add(0.3), 0, 1).mul(1.5)).add(mix(u.gnd, u.sky, oben)), farbe = vec3(0.0723, 0.0593, 0.0482).mul(t.r).mul(licht).add(vec3(1.0, 0.36, 0.08).mul(vB.w).mul(oben.oneMinus().mul(0.95).add(0.05)).mul(t.r)); // #4a4038, bei Nacht von unten angestrahlt
    const a = dicht.mul(vB.x); return vec4(farbe.mul(a), a);
  })();
  return m;
}
class Saeule {
  constructor(root, u) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); this.d = new Float32Array(RN * 8); this.buf = new THREE.InstancedInterleavedBuffer(this.d, 8).setUsage(THREE.DynamicDrawUsage); g.setAttribute('rA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('rB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.instanceCount = 0;
    const e = this.mesh = new THREE.Mesh(g, rauchStoff(u)); e.name = 'feuer-rauch'; e.frustumCulled = false; e.matrixAutoUpdate = false; e.renderOrder = 22; root.add(e); this.W = []; this.kraft = 0; this.soll = 0; this.acc = 0; this.x = this.y = this.z = 0; this.str = 2;
  }
  // wx, wz = Wind in Kacheln je Sekunde. Neigung 25 bis 35 Grad: Steigen und Wind stehen in festem Verhältnis
  takt(dt, wx, wz, v, cam, nacht) {
    this.kraft = this.soll > this.kraft ? min(this.soll, this.kraft + dt / 8) : max(this.soll, this.kraft - dt / 20); const W = this.W, R = FX.rnd, wl = hypot(wx, wz) || 1, w = clamp(wl, 0.7, 1.5);
    if (this.soll > 0) for (this.acc += dt * 2.7 * this.kraft; this.acc >= 1; this.acc--) if (W.length < RN) { const a = R() * TAU, r = Math.sqrt(R()) * this.str; W.push({ x: this.x + cos(a) * r, y: this.y + 6.2 + R() * 1.8, z: this.z + sin(a) * r, t: 0, L: 13 + R() * 3, s0: 1.9 + R() * 0.5, s1: 5.2 + R() * 1.4, dr: R() * TAU, sp: (R() - 0.5) * 0.12, sd: R(), a: 0.27 + 0.08 * R(), f: 0, fz: 0, s: 2, vx: (R() - 0.5) * 0.35, vz: (R() - 0.5) * 0.35 }); }
    const c = cam.position, D = this.d; let n = 0; for (let i = W.length - 1; i >= 0; i--) { const q = W[i]; q.t += dt; if (q.t > q.L) { W[i] = W[W.length - 1]; W.pop(); continue; } const k = q.t / q.L, st = lerp(2.5, 1.7, k); q.y += st * dt; q.x += (wx / wl * w * (0.9 + 0.5 * k) + q.vx) * dt; q.z += (wz / wl * w * (0.9 + 0.5 * k) + q.vz) * dt; q.dr += q.sp * dt; q.d = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2; }
    W.sort((a, b) => b.d - a.d); for (const q of W) {
      const k = q.t / q.L; q.s = lerp(q.s0, q.s1, 1 - (1 - k) ** 1.6); q.f += (q.fz - q.f) * (dt > 0 ? 1 - exp(-dt * 3) : 1); const s = q.s, a = q.a * smooth(0, 0.14, k) * (1 - smooth(0.62, 1, k)) * min(1, this.kraft * 1.6 + 0.15) * smooth(5, 13, Math.sqrt(q.d) - s) * (1 - 0.74 * q.f);
      if (a < 0.008) continue; const o = n++ * 8; D[o] = q.x; D[o + 1] = q.y; D[o + 2] = q.z; D[o + 3] = s; D[o + 4] = a; D[o + 5] = q.dr; D[o + 6] = q.sd; D[o + 7] = nacht * 0.55 * exp(-(q.y - this.y - 6) * 0.17) * min(1, this.kraft * 1.5);
    }
    this.geo.instanceCount = n; this.sicht = n > 0; if (n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 8); this.buf.needsUpdate = true; }
  }
  // Dreimal je Sekunde: Was liegt aus Sicht der Kamera hinter der Wolke? Vor dem Blickpunkt und über Kämpfenden wird sie dünn, vor Dächern und Wald bleibt sie dicht
  lichten(w, v, c) { for (const q of this.W) { if (q.y > c.y - 1) { q.fz = 0; continue; } const t = (c.y - v.y) / (c.y - q.y), gx = c.x + (q.x - c.x) * t, gz = c.z + (q.z - c.z) * t, r = q.s * t; let f = smooth(9 + v.dist * 0.13, 5 + v.dist * 0.07, hypot(gx - v.x, gz - v.z) - r * 0.4); if (f < 1 && w.inside(gx, gz, 1)) { let n = 0; for (const u of w.near(gx, gz, min(7, r + 1))) if (u.mil && u.hp > 0) n++; f = max(f, smooth(1, 7, n)); } q.fz = f; } }
}

// ---------- Fackelstiele: echtes Holz unter der Flamme, in der Hand, am Gerät und an der Brustwehr ----------
const STIEL = 0.33; // Griff bis Fuß der Flamme
function fackel(m) {
  m.groundAO = false; m.beam(0, -0.22, 0, 0, 0.26, 0, 0.036, { c: P.oakLight, noAO: true }); m.cyl(0, 0.2, 0, 0.026, 0.056, 0.15, 7, { c: P.dark, lay: LAY.CLOTH, noAO: true, skip: 't' });
  for (const [y, r] of [[0.225, 0.042], [0.315, 0.06]]) m.cyl(0, y, 0, r, r + 0.003, 0.02, 7, { c: P.iron, lay: LAY.METAL, noAO: true }); m.blob(0, 0.35, 0, 0.054, { c: [0.3, 0.06, 0.003], lay: LAY.EMBER, nu: 6, nv: 4, noise: 0.25, sq: 0.7 });
}
class Stiele {
  constructor(root, cap = 200) {
    const m = new Mesher(); m.seed = 5; fackel(m); const g = m.toGeometry(), t = new Float32Array(cap * 3).fill(1), s = new Float32Array(cap * 4); for (let i = 0; i < cap; i++) { s[i * 4] = 1; s[i * 4 + 3] = hash2(i, 5, 7); } g.setAttribute('iTeam', new THREE.InstancedBufferAttribute(t, 3)); g.setAttribute('iState', new THREE.InstancedBufferAttribute(s, 4));
    const e = this.mesh = new THREE.InstancedMesh(g, makeBuildMaterial({ instanced: true, bump: 0.02, mask: false }), cap); e.name = 'feuer-fackeln'; e.instanceMatrix.setUsage(THREE.DynamicDrawUsage); e.frustumCulled = false; e.receiveShadow = true; e.count = 0; this.cap = cap; this.n = 0; root.add(e);
  }
  put(x, y, z, ax, ay, az, s) { if (this.n >= this.cap) return; const l = 1 / hypot(ax, ay, az); ax *= l; ay *= l; az *= l; const h = hypot(ay, az) || 1, rx = h, ry = -ax * ay / h, rz = -ax * az / h, e = this.mesh.instanceMatrix.array, o = this.n++ * 16; e[o] = rx * s; e[o + 1] = ry * s; e[o + 2] = rz * s; e[o + 3] = 0; e[o + 4] = ax * s; e[o + 5] = ay * s; e[o + 6] = az * s; e[o + 7] = 0; e[o + 8] = (ry * az - rz * ay) * s; e[o + 9] = (rz * ax - rx * az) * s; e[o + 10] = (rx * ay - ry * ax) * s; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1; }
  fertig(halt) { const n = this.mesh.count = this.n; this.mesh.visible = n > 0 || halt; if (n) { const b = this.mesh.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(0, n * 16); b.needsUpdate = true; } this.n = 0; }
}

// ---------- Wer trägt eine Fackel? ----------
const LEUTE = new Set(['militia', 'archer', 'xbowman', 'pavisier', 'spearman', 'pikeman', 'halberdier', 'maceman', 'swordsman', 'knight', 'lightcav', 'monk', 'javelin', 'axeman', 'medic', 'bandit']); // Leiterträger, Rüstmeister und Banner haben die Hände voll, Schleicher meiden das Licht
const BEIDHAND = new Set(['archer', 'xbowman', 'pavisier', 'pikeman', 'halberdier', 'monk', 'militia', 'axeman']), GEHT = new Set(['idle', 'walk', 'run', 'charge', 'ride', 'gallop', 'hinken', 'torkeln', 'flucht']), LIEGT = new Set(['sturz', 'liegt', 'auf', 'mit']); // im Kampf brauchen sie beide Hände: dann steckt die Fackel neben ihnen im Boden
const LATERNE = { catapult: [[-0.52, 0.72, -0.66]], trebuchet: [[0.74, 0.5, 1.12], [-0.61, 1.22, -0.65]], ram: [[0.7, 0.85, -1.66]], belfry: [[-0.74, 4.05, -0.96], [0.74, 1.1, -1.0]], mantlet: [[0.62, 0.62, -0.5]] }; // Halter am Gerät, damit man es nachts anrücken sieht
const HAND_ = new Map(), _M = new Float32Array(NB * 12);
const ALT = mass(J, HAND), FAUST = [J[BEIN.FAL][0], J[BEIN.FAL][1] - HAND, J[BEIN.FAL][2]]; // Körpermaß wie in figures.js, linke Faust in Ruhe. Sie hängt am Handgelenk
export function handweg(id) { // Weg der linken Faust durch eine Bewegung, je Einzelbild. Dieselben Haltungen, aus denen auch die Knochentextur entsteht
  let h = HAND_.get(id); if (h !== undefined) return h; const c = CLIPS[id]; h = null;
  if (c) { h = new Float32Array(c.n * 3); for (let i = 0; i < c.n; i++) { const p = pose(); p.arm = c.arm || 0; c.f(p, c.loop ? i / c.n : i / (c.n - 1)); if (!c.neu) zieh(p, ALT); solve(p, _M, 0); const o = BEIN.HAL * 12; for (let j = 0; j < 3; j++) h[i * 3 + j] = _M[o + j * 4] * FAUST[0] + _M[o + j * 4 + 1] * FAUST[1] + _M[o + j * 4 + 2] * FAUST[2] + _M[o + j * 4 + 3]; } } HAND_.set(id, h); return h;
}
const flacker = (t, sd) => 1 + 0.12 * sin(t * (50 + 25 * sd) + sd * 40) * sin(t * 7.3 + sd * 90) + 0.06 * sin(t * 3.1 + sd * 17); // 8 bis 12 Hz, jede Flamme mit eigenem Takt

// ---------- 6. Modul ----------
const _o = { x: 0, y: 0, z: 0 }, _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), ZEILE = new Float32Array(16), ASCHE = [0.52, 0.5, 0.47];
const zeile = m => { const e = m.elements; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) ZEILE[i * 4 + j] = e[j * 4 + i]; ZEILE[12] = ZEILE[13] = ZEILE[14] = 1; return ZEILE; }; // Matrix wie in siege.js zeilenweise
export class Modul {
  constructor(c) {
    this.c = c; this.w = c.world; this.stage = c.stage; this.H = c.heightAt; this.t = 0; this.bild = 0; this.lang = 0; this.B = new Map(); this.Z = new Map(); this.fremd = []; this.R = []; this.G = new Map(); this.Ru = []; this.K = new Map(); this.Q = []; this.sch = []; this.fl = 0; this.pn = 0; this.pech = Uint8Array.from(c.world.pitch);
    this.L = KARTE ||= new Lichtkarte(); const D = this.dunst = c.scene.fogNode, u = c.stage.fx.u; if (D) { if (!SCHEINE.has(D)) SCHEINE.set(D, KARTE.vor(D)); c.scene.fogNode = SCHEINE.get(D); }
    this.F = new Flammen(c.root, u); this.S = new Stiele(c.root); this.O = new Brandboden(c.root, this.H, c.stage.fx); this.N = new Kohle(c.root, u); this.A = new Saeule(c.root, u);
  }
  // ---------- Nacht ----------
  traeger(dt, a, nacht) {
    const w = this.w, st = this.stage, G = st.figs, t = this.t, R = this.R; R.length = 0; const stempel = this.bild, v = st.rig.view, weit = max(40, v.dist * 1.35) ** 2, kh = 1 - exp(-dt * 14), kf = 1 - exp(-dt * 7);
    for (const u of w.units) {
      if (!u.mil || u.hp <= 0 || (w.flags.finster && u.pl === 0)) continue; /* wer sich davonschleicht oder tot stellt, trägt kein Licht */ const D = UNITS[u.u]; if (D.engine) { if (LATERNE[u.u] && nacht > 0.35 && (u.x - v.x) ** 2 + (u.z - v.z) ** 2 < weit) this.laterne(u, a, nacht, t); continue; }
      if (!LEUTE.has(u.u) || (!u.licht && ((u.sd * 997) | 0) % 5)) continue; /* u.licht: der Laternenmann einer Streife in Kapitel 2 */ const l = G.lagen?.get(u.id), frei = !u.up && !u.under && !u.inside && u.anim !== 'climb' && !LIEGT.has(l?.art) && nacht > (u.licht ? 0.2 : 0.3 + 0.4 * (u.sd * 61 % 1)); let q = this.B.get(u.id); if (!q) { if (!frei) continue; this.B.set(u.id, q = { k: 0, sd: u.sd * 13.7 % 1, hx: 0.16, hy: 0.52, hz: 0.12, f: 0, fest: 0, an: 1, vx: 0, vz: 0, px: u.x, pz: u.z }); }
      q.n = stempel; q.k += ((frei ? 1 : 0) - q.k) * (1 - exp(-dt * (frei ? 2.2 : 7))); if (!frei && q.k < 0.03) { this.B.delete(u.id); continue; }
      const x = l ? l.x : lerp(u.ox, u.x, a), y = l ? l.y : lerp(u.oy, u.y, a), z = l ? l.z : lerp(u.oz, u.z, a), d2 = (x - v.x) ** 2 + (z - v.z) ** 2; q.x = x; q.z = z; q.d = d2; if (d2 > weit) continue;
      const m = st.mem.get(u.id), yaw = l ? l.yaw : m && st.time - m.t < 0.3 ? m.yaw : u.yaw, c = cos(yaw), s = sin(yaw), g = (TROOPS[u.kind]?.s || 1) * (0.97 + 0.06 * u.sd), sl = G.slot.get(u.id), r = sl === undefined ? null : q.r && G.mem.row[sl] >= q.r.row && G.mem.row[sl] < q.r.row + q.r.n ? q.r : (q.r = clipAn(G.mem.row[sl])), weg = r && handweg(r.id), an = (m && st.time - m.t < 0.3 && m.an) || u.anim; // was die Bühne wirklich zeigt, nicht was die Simulation meldet
      if (weg) { const i = clamp(G.mem.row[sl] - r.row, 0, weg.length / 3 - 1) * 3; q.hx += (weg[i] - q.hx) * kh; q.hy += (weg[i + 1] - q.hy) * kh; q.hz += (weg[i + 2] - q.hz) * kh; }
      if (dt > 0) { const k = min(1, dt * 6), ux = (x - q.px) / dt, uz = (z - q.pz) / dt; if (abs(ux) + abs(uz) < 12) { q.vx += (ux - q.vx) * k; q.vz += (uz - q.vz) * k; } q.px = x; q.pz = z; }
      // beide Hände am Bogen oder Spieß, oder er rastet (lagerleben.js): Fackel in den Boden, bis er weitergeht
      const ab = u.o?.k === 'flick' && Array.isArray(u.o.ab) ? u.o.ab : null; if (ab) { if (q.fest !== 2) { const v = ab[2] * 2.4 + 1.6; q.fest = 2; q.bx = ab[0] + sin(v) * 0.5; q.bz = ab[1] + cos(v) * 0.5; q.by = this.H(q.bx, q.bz) + 0.17; if (q.n0 === undefined) q.f = 1; } } else if (q.fest === 2) q.fest = 0; q.n0 = 1; // wer eine Bresche flickt, braucht beide Hände: Die Fackel steckt bei den abgelegten Waffen im Boden und leuchtet
      if (ab) q.f += (1 - q.f) * kf; else if (!q.fest && (m?.dienst?.rast || BEIDHAND.has(u.u) && !GEHT.has(an))) { q.fest = 1; q.bx = x + 0.36 * c - 0.04 * s; q.bz = z - 0.36 * s - 0.04 * c; q.by = this.H(q.bx, q.bz) + 0.17; } else if (q.fest && (x - q.bx) ** 2 + (z - q.bz) ** 2 > 0.7) q.fest = 0; if (!ab) q.f += (q.fest - q.f) * kf;
      const hx = q.hx * g, hz = q.hz * g, f = q.f; q.gx = x + hx * c + hz * s; q.gy = y + q.hy * g; q.gz = z + hz * c - hx * s; q.ax = (0.24 * c + 0.2 * s) * (1 - f); q.ay = 1; q.az = (0.2 * c - 0.24 * s) * (1 - f); if (f > 0.01) { q.gx = lerp(q.gx, q.bx, f); q.gy = lerp(q.gy, q.by, f); q.gz = lerp(q.gz, q.bz, f); }
      R.push(q);
    }
    for (const [id, q] of this.B) if (q.n !== stempel) { q.k -= dt * 0.35; if (!(q.k > 0)) { this.B.delete(id); continue; } if (q.gx === undefined) continue; if (q.n) { q.n = 0; q.gx = q.x + 0.3; q.gy = this.H(q.gx, q.z) + 0.06; q.gz = q.z; q.ax = 1; q.ay = 0.12; q.az = 0.2; q.vx = q.vz = 0; } R.push(q); } // der Träger ist gefallen: Die Fackel liegt noch einen Augenblick im Gras
    if (R.length > 120) { R.sort((p, q) => p.d - q.d); R.length = 120; } const D = this.dicht ||= new Set(); D.clear();
    for (const q of R) { const z = (q.gx / 1.7 | 0) * 1024 + (q.gz / 1.7 | 0); q.an += ((D.has(z) ? 0.3 : 1) - q.an) * min(1, dt * 2.5); D.add(z); this.zeige(q.gx, q.gy, q.gz, q.ax, q.ay, q.az, q.k, q.sd, q.vx, q.vz, 0, 2.5, 1, q.an); } // je anderthalb Kacheln leuchtet eine Fackel voll, sonst blendet ein dichter Haufen
  }
  // eine Fackel: Stiel, Zunge, Hof und Schein
  zeige(x, y, z, ax, ay, az, k, sd, vx, vz, oben, r, g = 1, anteil = 1) { // anteil: In dichten Haufen teilen sich Nachbarn einen Schein
    const scale = g * min(1, k * 2), l = STIEL * scale / hypot(ax, ay, az), fx = x + ax * l, fy = y + ay * l, fz = z + az * l, W = this.stage.fx, fl = flacker(this.t, sd); this.S.put(x, y, z, ax, ay, az, scale);
    this.F.put(fx, fy, fz, 0.8 * g, W.wx * 0.12 - vx * 0.3, 1, W.wz * 0.12 - vz * 0.3, sd, ART.FACKEL, k * (0.9 + 0.1 * fl), 0.2, 0.68, 0.3 * anteil); this.L.lege(fx, fy + 0.2, fz, r, 3.4 * k * fl * anteil, oben);
  }
  ort(u, a, o) { const e = u.u === 'belfry' ? this.c.sturm?.baustein?.('sturm-leiter')?.E.get(u.id) : null; o.x = e ? e.x : lerp(u.ox, u.x, a); o.y = e ? e.y : lerp(u.oy, u.y, a); o.z = e ? e.z : lerp(u.oz, u.z, a); return o; } // das angelegte Ebenhoch steht im Bild ein Stück vor der Mauer
  laterne(u, a, nacht, t) { if (u.brand > 0.05) return; const { x, y, z } = this.ort(u, a, _o), m = this.stage.mem.get(u.id), yaw = m ? m.yaw : u.yaw, c = cos(yaw), s = sin(yaw), k = smooth(0.35, 0.75, nacht); void t; for (const [i, [lx, ly, lz]] of LATERNE[u.u].entries()) this.zeige(x + lx * c + lz * s, y + ly, z + lz * c - lx * s, 0.12 * Math.sign(lx) * c, 1, -0.12 * Math.sign(lx) * s, k, (u.sd * 7.7 + i * 0.37) % 1, 0, 0, ly > 2.5, 2.4); }
  // Brustwehr: Jede vierte Kachel eines besetzten Abschnitts trägt innen eine Fackel. Von außen stehen die Zinnen dann dunkel vor dem beleuchteten Gang
  zinnen(nacht) {
    const w = this.w, N = w.N, V = this.stage.walls, Z = this.Z; for (const q of Z.values()) q.soll = 0; if (nacht < 0.35 || !V) return;
    for (const u of w.units) { if (!u.mil || !u.up || u.hp <= 0 || u.under) continue; const X = u.x | 0, Y = u.z | 0; for (let z = Y - 2; z <= Y + 2; z++) for (let x = X - 2; x <= X + 2; x++) { if ((x + z) & 3 || x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue; const i = z * N + x; if (w.wk[i] < 2) continue; const c = V.cls[i]; for (let d = 0; d < 4; d++) if (((c >> (4 * d)) & 15) === 2) {
      let q = Z.get(i * 4 + d); if (!q) { const nx = [0, 1, 0, -1][d], nz = [1, 0, -1, 0][d], R = (d + 1) & 3, L = (d + 3) & 3, s = !((c >> (4 * R)) & 15) ? 0.5 : !((c >> (4 * L)) & 15) ? -0.5 : 0; Z.set(i * 4 + d, q = { i, x: x + 0.5 + nx * 0.22 + nz * s, y: w.top[i] + 0.44, z: z + 0.5 + nz * 0.22 - nx * s, ax: -nx * 0.3, az: -nz * 0.3, k: 0, sd: hash2(x, z, 77) }); if (V.aufMauer?.(x + 0.5 + nx * 0.22 + nz * s * 0.98, z + 0.5 + nz * 0.22 - nx * s * 0.98, W4)) { const g = W4[2] * nx + W4[3] * nz < 0 ? 0.3 : -0.3; q.x = W4[0]; q.z = W4[1]; q.ax = W4[2] * g; q.az = W4[3] * g; } } q.soll = 1; } } }
  }
  mauerfackeln(dt, nacht) { const w = this.w; for (const [id, q] of this.Z) { if (w.wk[q.i] < 2 || nacht < 0.12) { this.Z.delete(id); continue; } q.k += (q.soll - q.k) * (1 - exp(-dt * 1.8)); if (!q.soll && q.k < 0.03) { this.Z.delete(id); continue; } this.zeige(q.x, q.y, q.z, q.ax, 1, q.az, q.k, q.sd, 0, 0, 1, 2.7, 1.12); } }

  // ---------- Brennendes Gerät ----------
  geraet(dt, a) {
    const w = this.w, st = this.stage, G = this.G, n = this.bild, nacht = this.L.an.value;
    for (const u of w.units) { const B = BRAND[u.u]; if (!B || u.hp <= 0) continue; let q = G.get(u.id); if (!(u.brand > 0.01) && !q) continue; if (!q) G.set(u.id, q = { id: u.id, typ: u.u, f: Math.fround(u.sd ?? hash2(u.id, 3, 5)), sd: hash2(u.id, 7, 3), b: 0, russ: 0, teile: [], nt: 0 }); const m = st.mem.get(u.id); q.n = n; this.ort(u, a, q); q.yaw = m ? m.yaw : u.yaw; q.b += ((u.brand || 0) - q.b) * (dt > 0 ? 1 - exp(-dt * 4) : 1); q.russ = max(q.russ, q.b); }
    for (const [id, q] of G) {
      if (q.n !== n) { G.delete(id); if (q.russ > 0.6) this.stuerze(q); continue; } if (q.b < 0.015) continue; const B = BRAND[q.typ], c = cos(q.yaw), s = sin(q.yaw), W = st.fx, fl = flacker(this.t, q.sd);
      for (let i = 0; i < B.P.length; i++) { const [lx, ly, lz, gr, ab] = B.P[i], k = i ? smooth(ab - 0.03, ab + 0.16, q.b) : smooth(0, 0.1, q.b); if (k < 0.02) continue; const g = gr * (0.7 + 0.42 * q.b) * (0.6 + 0.4 * k), sd = (q.sd * 5.3 + i * 0.317) % 1; this.F.put(q.x + lx * c + lz * s, q.y + ly - 0.12 * g, q.z + lz * c - lx * s, g, W.wx * 0.22, 1, W.wz * 0.22, sd, ART.LOHE, k, 0.6, 1.6, 0.2); }
      if (q.b < 0.45) { const p = B.P[0]; for (q.qualm = (q.qualm || 0) + dt * 7; q.qualm >= 1; q.qualm--) this.faden(q.x + p[0] * c + p[2] * s, q.y + p[1] + 0.45, q.z + p[2] * c - p[0] * s, 0.7 + q.b); }
      if (nacht > 0.01) { const k = q.b * fl; this.L.lege(q.x, q.y + 1.3, q.z, 2.6 + 4 * q.b, 4.6 * k, false); if (B.h > 2.5) this.L.lege(q.x, q.y + B.h, q.z, 4, 3 * k, true); }
    }
  }
  // Teile, die siege.js eben eingetragen hat, in die eigene Gruppe übernehmen. Wiedererkannt werden sie am Zufallswert des Geräts
  uebernimm(S, q) {
    q.nt = 0; const B = BRAND[q.typ]; for (const [k, g] of S.G) { const d = g.d; for (let i = 0; i < g.n; i++) { const o = i * GS; if (d[o + 19] !== q.f) continue; let t = q.teile[q.nt]; if (!t) t = q.teile[q.nt] = { k: '', geo: null, r: new Float32Array(16) }; t.k = k; t.geo = g.src; for (let j = 0; j < 15; j++) t.r[j] = d[o + j]; q.nt++; d.fill(0, o, o + 12); this.N.put(k, g.src, t.r, 0, q.sd, q.x, q.y, q.z, q.russ, B.h, min(1, q.b * 2.2)); } }
  }
  // Zusammenbruch in 0,8 Sekunden: Der obere Teil kippt und stürzt, die Mitte sackt nach, unten zerfällt der Rest. Übrig bleiben glühende Balken, ein Glutbett und ein Brandfleck
  stuerze(q) {
    const F = this.stage.fx, B = BRAND[q.typ], { x, z } = q, y = this.H(x, z), H = B.h, a = hash2(q.id, 1, 9) * TAU, h = (i, k) => hash2(q.id * 31 + i, k, 11), T = [], n = H > 2.5 ? 10 : H > 1.6 ? 8 : 6;
    for (let i = 0; i < n; i++) { const w = h(i, 1) * TAU, r = B.r * (0.15 + 1.05 * Math.sqrt(h(i, 2))), h0 = H * (0.25 + 0.7 * h(i, 3)), t0 = 0.12 + 0.3 * h(i, 4), auf = Math.sqrt(2 * h0 / 10); T.push({ t0, auf, h0, x0: cos(w) * 0.4, z0: sin(w) * 0.4, x1: cos(w) * r + cos(a) * 0.35, z1: sin(w) * r + sin(a) * 0.35, y1: 0.05 + 0.055 * (i % 3), q0: new THREE.Quaternion().setFromEuler(_e.set(h(i, 5) * 1.2, w, 1.2 + 0.5 * h(i, 6))), q1: new THREE.Quaternion().setFromEuler(_e.set((h(i, 7) - 0.5) * 0.3, h(i, 8) * TAU, (h(i, 9) - 0.5) * 0.34)), l: 0.75 + 0.75 * h(i, 10) * (H > 2.5 ? 1.35 : 1), d: 0.85 + 0.5 * h(i, 11), sd: h(i, 12) }); }
    this.Ru.push({ t: 0, x, y, z, H, r: B.r, dx: cos(a), dz: sin(a), sd: q.sd, id: q.id, teile: q.teile.slice(0, q.nt), T }); if (this.Ru.length > 24) this.Ru.shift(); this.O.lege(x + cos(a) * 0.3, z + sin(a) * 0.3, 1.45 * B.r + 0.35, -1, 0.5, 120, 20, 1);
    this.sch.push({ id: 'glimmt' + q.id, x, y: y + 0.25, z, t: this.t + 0.8, bis: this.t + 34, s: 0.62 }); const rs = FX.rs, rr = FX.rr;
    for (let i = 0; i < 16; i++) FX.spark(F, x + rs(0.4), y + rr(0.2, 0.8) * H, z + rs(0.4), 2.6); F.run(0.75, (dt, k, e) => { for (e.a += dt * 44; e.a > 1; e.a--) { const o = FX.spark(F, x + rs(0.5), y + 0.2 + rr(0, 0.6) * H * (1 - k), z + rs(0.5), 3.4, FX.C.spark, 0.042); F.F[o + FX.LIFE] *= 1.5; if (FX.rnd() < 0.4) FX.ember(F, x + rs(0.6), y + 0.3, z + rs(0.6), 1.3); } });
    F.later(0.62, () => { for (let i = 0; i < 14; i++) { const w = i / 14 * TAU + rs(0.2), v = rr(1.2, 2.4), o = F.p(FX.T.dust, x + cos(w) * 0.5, y + 0.15, z + sin(w) * 0.5, cos(w) * v, rr(0.1, 0.5), sin(w) * v, rr(1.3, 2.4), 0.3, rr(0.7, 1.1), FX.C.sootL, 0.4); F.F[o + FX.RISE] = 0.1; } for (let i = 0; i < 9; i++) FX.flame(F, x + rs(0.5), y, z + rs(0.5), 1.3); this.stage.shake(0.12 + 0.03 * H, x, z); }); F.pulse(x, y + 1.2, z, 40 + 16 * H, 1.3);
  }
  ruinen(dt) { // zeichnen in figuren(), hier nur Licht und Flammen
    for (let i = this.Ru.length - 1; i >= 0; i--) { const r = this.Ru[i]; r.t += dt; if (r.t > 124) { this.Ru.splice(i, 1); continue; } const k = smooth(11, 0.4, r.t) * smooth(0.1, 0.5, r.t), glut = exp(-max(0, r.t - 1) / 8); if (k > 0.02) for (let j = 0; j < 4; j++) { const w = j * 1.7 + r.sd * 6, d = j ? 0.5 * r.r : 0; this.F.put(r.x + cos(w) * d + r.dx * 0.3, r.y, r.z + sin(w) * d + r.dz * 0.3, (0.55 + 0.75 * k) * (j ? 0.8 : 1.1), this.stage.fx.wx * 0.2, 1, this.stage.fx.wz * 0.2, (r.sd + j * 0.29) % 1, ART.LOHE, k, 0.62, 1.35, 0.14); } if (glut > 0.03) { this.F.put(r.x + r.dx * 0.3, r.y + 0.25, r.z + r.dz * 0.3, 1.7 * r.r, 0, 1, 0, r.sd, ART.HOF, glut, 0.1, 0.1, 0.34); this.L.lege(r.x, r.y + 0.9, r.z, 4.4, 5 * glut * flacker(this.t, r.sd), false); } }
  }
  ruine(r) {
    const t = r.t, N = this.N; if (t < 1.35) { const st = r.H > 2.5 ? [0, 0.3, 0.66, 9] : [0, 0.5, 9]; for (let i = 0; i < st.length - 1; i++) { const ob = i === st.length - 2, un = i === 0, k = max(0, t - (ob ? 0 : un ? 0.3 : 0.1)), lo = st[i] * r.H, w = ob ? min(1.72, 1.9 * (k / 0.8) ** 2.1) : (un ? 0.22 : -0.45) * min(1, k / 0.7) ** 2, fall = min(lo + (ob ? 0.1 : 0.55 * (min(st[i + 1], 1.1) * r.H - lo)), 5 * k * k), auf = smooth(ob ? 0.6 : 0.5, ob ? 1.2 : 1.3, t); for (const q of r.teile) N.put(q.k, q.geo, q.r, 0, r.sd, r.x, r.y, r.z, 1, r.H, 1, un ? -9 : lo, st[i + 1] * r.H, w, max(0.002, fall), r.dx, r.dz, ob ? 0.5 * k : 0, auf); } }
    const sinkt = smooth(112, 122, t) * 0.4; for (const b of r.T) { const s = t - b.t0; if (s < 0) continue; const u = min(1, s / b.auf), nach = s > b.auf ? 0.05 * exp(-(s - b.auf) * 9) * abs(sin((s - b.auf) * 17)) : 0; _q.copy(b.q0).slerp(b.q1, u * u); _p.set(r.x + lerp(b.x0, b.x1, u), 0, r.z + lerp(b.z0, b.z1, u)); _p.y = max(this.H(_p.x, _p.z) + b.y1, r.y + b.h0 - 5 * min(s, b.auf) ** 2 * (b.h0 - b.y1) / b.h0) + nach - sinkt; if (u >= 1) _p.y = this.H(_p.x, _p.z) + b.y1 + nach - sinkt; N.put('balken', N.holz, zeile(_m.compose(_p, _q, _s.set(b.l, b.d, b.d))), 0, b.sd, _p.x, _p.y - 9, _p.z, 1, 1, t < 1 ? 1 : exp(-(t - 1) / 3.2)); }
  }

  // ---------- Pechgraben: eine Feuerwand, die läuft. Die Simulation zündet Kachel für Kachel, hier schlägt jede erst hoch auf und brennt dann als Wand ----------
  graben(dt, tick = this.w.t) {
    const w = this.w, K = this.K, F = this.F, fx = this.stage.fx, N = w.N; let neu = null; if (w.fires.length) for (const f of w.fires) if (f.k === 'pitch' && f.i !== undefined && !(K.get(f.i)?.b === f.b)) (neu ||= []).push(f);
    if (neu) for (const f of neu) { let von = null, bd = 1.9; for (const q of K.values()) { if (q.neu === this.bild || tick >= q.endTick) continue; const d = hypot(q.x - f.x, q.z - f.z); if (d < bd) { bd = d; von = q; } } const o = von || neu[0], l = hypot(f.x - o.x, f.z - o.z), P = this.pech, i = f.i; let mask = 0; NB4.forEach(([x, z], k) => { const j = i + z * N + x; if (P[j] || w.pitch[j] || K.has(j)) mask |= 1 << k; }); const dx = l > 0.1 ? (f.x - o.x) / l : mask & 10 ? 1 : 0, dz = l > 0.1 ? (f.z - o.z) / l : mask & 10 ? 0 : 1; K.set(i, { i, b: f.b, x: f.x, z: f.z, y: this.H(f.x, f.z), t: von ? 0 : -min(1.5, l / 3.5), endTick: f.t, dx, dz, mask, sd: hash2(i, 3, 21), neu: this.bild }); } // zündet alles im selben Takt, läuft die Front mit 3,5 Kacheln je Sekunde vom ersten Funken aus
    if (!K.size) return; const wx = fx.wx * 0.32, wz = fx.wz * 0.32; let n = 0;
    for (const [i, q] of K) {
      // The ignition wave uses animation time. The hazard ends in simulation ticks at every speed.
      q.t += dt; if (q.t < 0) continue; n++; const rest = (q.endTick - tick) * 0.1; if (rest < -122) { K.delete(i); continue; } if (!q.an) { q.an = 1; this.O.lege(q.x, q.z, 0.85, q.mask, max(0, rest), 118, 5.5); for (let k = 0; k < 4; k++) FX.spark(fx, q.x + q.dx * 0.4, q.y + 0.3, q.z + q.dz * 0.4, 2.2); } if (rest < -0.6) { if (rest > -15 && !((q.x + q.z | 0) % 3) && (q.qualm = (q.qualm || 0) + dt * 3.2 * (1 + rest / 18)) >= 1) { q.qualm--; this.faden(q.x, q.y + 0.1, q.z, 0.75); } continue; }
      const aus = smooth(0, 2.2, rest); for (let j = 0; j < 3; j++) { const t = q.t - j * 0.12; if (t < 0) continue; const hoch = t < 0.1 ? t * 15 : 1 + 0.5 * exp(-(t - 0.1) * 4.5), sd = (q.sd + j * 0.37) % 1, off = (j - 1) * 0.34, qu = (hash2(i, j, 23) - 0.5) * 0.3; F.put(q.x + q.dx * off - q.dz * qu, q.y - 0.025, q.z + q.dz * off + q.dx * qu, 1.0, wx, 1, wz, sd, ART.LOHE, aus, 0.49 * (0.6 + 0.4 * aus), (1.05 + 0.85 * sd) * hoch * (0.3 + 0.7 * aus), 0.06); } this.L.lege(q.x, q.y + 0.9, q.z, 4.6, 1.7 * aus * flacker(this.t, q.sd), false);
      if ((q.qualm = (q.qualm ?? q.sd) + dt * 0.8 * aus * fx.density) >= 1) { q.qualm--; const o = fx.p(FX.T.soot, q.x + FX.rs(0.4), q.y + 1.5, q.z + FX.rs(0.4), FX.rs(0.15), 1.3, FX.rs(0.15), FX.rr(2.6, 3.8), 0.4, FX.rr(1.2, 1.7), FX.C.soot, 0.3); fx.F[o + FX.RISE] = 1.2; fx.F[o + FX.HEAT] = 0.5; }
    } this.pn = n;
  }

  // Brandpfeile bei Nacht: Schweif von 1,2 Kacheln und ein Schein, der über Mauer und Boden mitläuft. Den Pfeil selbst zeichnet fx.js
  pfeile(dt, nacht) {
    for (const s of this.stage.fx.shots) { const f = s.S.fire; if (!f || s.t < 0) continue; const u = (s.t + dt) / s.T; if (u > 0.99) continue; const x = lerp(s.x0, s.x1, u), y = lerp(s.y0, s.y1, u) + 4 * s.H * u * (1 - u), z = lerp(s.z0, s.z1, u), dx = s.x1 - s.x0, dy = s.y1 - s.y0 + 4 * s.H * (1 - 2 * u), dz = s.z1 - s.z0, l = hypot(dx, dy, dz) || 1, g = clamp(f / 0.24, 1, 1.7), lang = min(0.62 * g, l * u * 0.5), sd = s.roll % 1;
      this.F.put(x, y, z, lang, dx / l, dy / l, dz / l, sd, ART.SCHWEIF, nacht, 0.13 * 0.62 * g / max(0.1, lang), 1, 0); this.F.put(x, y - 0.34 * 0.5 * g, z, 0.5 * g, 0, 1, 0, sd, ART.HOF, nacht, 0.1, 0.1, 0.5); this.L.lege(x, y, z, 2.6, 2.2 * nacht, y > this.H(x, z) + 2.2); }
  }

  // ---------- Brandstellen, Rauchsäule, Asche ----------
  stellen() { // zwei- bis dreimal je Sekunde: Wo brennt es, wie stark, und reicht es für eine gemeinsame Säule?
    const Q = this.Q, w = this.w, A = this.A; Q.length = 0; for (const b of w.blds) if (b.burn > 0.04) Q.push({ x: b.cx, y: b.y, z: b.cz, g: b.burn > 0.45 ? 1.5 : b.burn > 0.12 ? 1 : 0.5, id: b.id, r: max(b.w, b.d) / 2 }); for (const q of this.G.values()) if (q.b > 0.25) Q.push({ x: q.x, y: q.y, z: q.z, g: q.b > 0.6 ? 1.5 : 1, id: 0, r: 1 }); for (const r of this.Ru) if (r.t < 12) Q.push({ x: r.x, y: r.y, z: r.z, g: 0.7, id: 0, r: 1 });
    const C = new Map(); for (const q of this.K.values()) if (q.t > 0 && w.t < q.endTick) { const k = (q.x >> 3) * 512 + (q.z >> 3), c = C.get(k); if (c) { c.x += q.x; c.z += q.z; c.n++; } else C.set(k, { x: q.x, z: q.z, y: q.y, n: 1 }); } for (const c of C.values()) Q.push({ x: c.x / c.n, y: c.y, z: c.z / c.n, g: min(1, c.n / 5), id: 0, r: 1.5 });
    let best = null, bs = 0; for (const p of Q) { let s = 0; for (const q of Q) if (hypot(p.x - q.x, p.z - q.z) < 25) s += q.g; if (s > bs) { bs = s; best = p; } } if (bs < 2.9) { A.soll = 0; return; }
    let x = 0, y = 0, z = 0, s = 0, d = 0; for (const q of Q) if (hypot(best.x - q.x, best.z - q.z) < 25) { x += q.x * q.g; y += q.y * q.g; z += q.z * q.g; s += q.g; } x /= s; y /= s; z /= s; for (const q of Q) if (hypot(best.x - q.x, best.z - q.z) < 25) d += hypot(q.x - x, q.z - z) * q.g; const k = A.kraft > 0.02 ? 0.12 : 1; A.x += (x - A.x) * k; A.y += (y - A.y) * k; A.z += (z - A.z) * k; A.str = clamp(d / s * 0.45, 1, 3.6); A.soll = clamp(0.7 + (bs - 2.9) * 0.12, 0.7, 1);
  }
  asche(dt, v) { // nur wo es brennt: Flocken sinken, Glut steigt. Zusammen 20 bis 40 im Umkreis des Blicks
    let k = 0; const Q = this.Q, F = this.stage.fx, { rnd, rs, rr } = FX; for (const q of Q) if (hypot(q.x - v.x, q.z - v.z) < 30) k += q.g; k = min(1, k / 2.4); if (k < 0.1) return; const wl = hypot(F.wx, F.wz) || 1;
    for (this.fl += dt * 7 * k; this.fl >= 1; this.fl--) { const q = Q[(rnd() * Q.length) | 0], glut = rnd() < 0.42, l = rr(1, glut ? 6 : 20), x = q.x + F.wx / wl * l + rs(glut ? 2.5 : 6), z = q.z + F.wz / wl * l + rs(glut ? 2.5 : 6); if (hypot(x - v.x, z - v.z) > 30) continue; if (glut) { const o = FX.ember(F, x, q.y + rr(1.5, 4), z, 1.1); F.F[o + FX.LIFE] = rr(3, 5); F.F[o + FX.RISE] = rr(0.7, 1.4); } else { const o = F.p(FX.T.leaf, x, q.y + rr(2.5, 6.5), z, rs(0.3), 0, rs(0.3), rr(6, 9), rr(0.03, 0.055), 0.045, ASCHE, 0.92); F.F[o + FX.RISE] = -rr(0.22, 0.4); F.F[o + FX.SPIN] *= 0.4; } }
  }
  faden(x, y, z, s) { const F = this.stage.fx, o = F.p(FX.T.soot, x, y, z, FX.rs(0.06), 0.9, FX.rs(0.06), FX.rr(2.6, 3.4), 0.10 * s, 0.5 * s, FX.C.sootL, 0.4); F.F[o + FX.RISE] = 0.95; F.F[o + FX.HEAT] = 0.25; } // dicht aufeinander folgende kleine Ballen: ein Faden, keine Perlenkette
  schwelt(x, z, r, n, dauer) { for (let i = 0; i < n; i++) { const a = i / n * TAU + hash2(x * 9 | 0, i, 3), d = i ? r * (0.35 + 0.5 * hash2(z * 9 | 0, i, 4)) : 0, X = x + cos(a) * d, Z = z + sin(a) * d; this.sch.push({ id: 'schwelt' + ((X * 50) | 0) + '.' + ((Z * 50) | 0), x: X, y: this.H(X, Z) + 0.1, z: Z, t: this.t + 0.6 + i * 0.7, bis: this.t + dauer * (0.75 + 0.25 * hash2(i, x * 9 | 0, 5)), s: 0.5 + 0.2 * hash2(i, z * 9 | 0, 6) }); } while (this.sch.length > 40) this.sch.shift(); }

  // ---------- Schnittstelle ----------
  event(e) {
    if (this.G.size && (e.k === 'die' || (e.k === 'fx' && e.id === 'collapse'))) for (const [id, q] of this.G) if (q.russ > 0.6 && !(this.w.unit(id)?.hp > 0) && (e.k === 'die' ? e.u.id === id : hypot(q.x - e.x, q.z - e.z) < 1.4)) { this.G.delete(id); this.stuerze(q); return true; } // brennend gefallen: Die übliche Holzwolke entfällt
    if (e.k === 'baufall') {
      const b = e.b;
      for (const q of this.Q) if (q.id === b.id || hypot(q.x - b.cx, q.z - b.cz) < 5 + q.r) {
        this.schwelt(b.cx, b.cz, min(b.w, b.d) / 2 + 0.4, 3 + (b.w > 3 ? 1 : 0), 60);
        // Die Reste der Nogatbrücke schwelen zwischen den Pfählen. Der Fluss trägt kein Glutbett.
        if (b.t !== 'mb_bruecke') this.O.lege(b.cx, b.cz, max(b.w, b.d) * 0.72 + 0.4, -1, 3, 150, 24, 0.85);
        break;
      }
    } else if (e.k === 'mauerfall') { for (const q of this.Q) if (hypot(q.x - e.x, q.z - e.z) < 5 + q.r) { if (!this.sch.some(s => hypot(s.x - e.x, s.z - e.z) < 2.5)) this.schwelt(e.x + 0.5, e.z + 0.5, 0.8, 2, 45); break; } }
  }
  update(dt, T, view, cam) {
    if (this.aus) return; const nacht = U.night.value, a = clamp(T - this.w.t, 0, 1), fx = this.stage.fx; this.t += dt; this.bild++; this.L.auf(view, smooth(0.25, 0.85, nacht) * (1 - 0.5 * U.snow.value)); // Schnee wirft das Licht zurück, dort reicht die Hälfte
    if ((this.lang -= dt) <= 0) { this.lang = 0.35; this.zinnen(nacht); this.stellen(); if (cam && this.A.W.length) this.A.lichten(this.w, view, cam.position); const P = this.pech, p = this.w.pitch; for (let i = 0; i < p.length; i++) P[i] = p[i]; }
    if (nacht > 0.12) this.traeger(dt, a, nacht); else if (this.B.size) this.B.clear(); if (this.Z.size) this.mauerfackeln(dt, nacht); this.geraet(dt, a); if (this.Ru.length) this.ruinen(dt); if (this.w.fires.length || this.K.size) this.graben(dt, T); if (nacht > 0.3 && fx.shots.length) this.pfeile(dt, smooth(0.3, 0.8, nacht));
    this.A.takt(dt, fx.wx, fx.wz, view, cam, nacht); if (dt > 0 && this.Q.length) this.asche(dt, view);
    for (const q of this.fremd) this.L.lege(q[0], q[1], q[2], q[3], q[4] * flacker(this.t, q[5]), q[6]); this.L.fertig(); const halt = this.bild < 5; this.F.fertig(halt); this.S.fertig(halt); this.O.fertig(halt); this.A.mesh.visible = this.A.sicht || halt;
  }
  quellen(E) {
    if (this.aus) return; const X = this.fremd, w = this.w, t = this.t; X.length = 0;
    if (this.K.size) { let n = 0; for (const e of E) { if (e.kind === 'fire' && e.id >= 5e6 && e.id < 6e6) { const q = this.K.get(w.idx(e.x, e.z)); if (q && w.t < q.endTick) { if ((q.i % w.N + ((q.i / w.N) | 0)) % 4 || q.t < 0.2) continue; e.s = 0.5; e.smoke = 0; e.y = q.y; } } E[n++] = e; } E.length = n; } // die Wand zeichnet dieses Modul, nur jede vierte Kachel liefert Licht, Glut und Qualm dazu
    for (const q of this.G.values()) if (q.b > 0.02) { const B = BRAND[q.typ].P, c = cos(q.yaw), s = sin(q.yaw), an = [0, 3, 6, 8]; for (const i of an) { const p = B[i]; if (!p || (i && q.b < p[4] + 0.06)) continue; E.push({ id: 'geraet' + q.id + '.' + i, kind: i ? 'smoulder' : 'fire', x: q.x + p[0] * c + p[2] * s, y: q.y + p[1] + (i ? 0.5 : 0), z: q.z + p[2] * c - p[0] * s, s: p[3] * (i ? 0.7 : 0.45) * (0.75 + 0.5 * q.b), smoke: q.b < 0.25 ? 0 : 0.8 }); } }
    for (let i = this.sch.length - 1; i >= 0; i--) { const q = this.sch[i]; if (t > q.bis) { this.sch.splice(i, 1); continue; } if (t > q.t) E.push({ id: q.id, kind: 'chimney', x: q.x, y: q.y, z: q.z, s: q.s * min(1, (q.bis - t) / 8 + 0.3), c: FX.C.sootL }); }
    const lager = this.c.sturm?.baustein?.('sturm-feld')?.feuerstellen, L = typeof lager === 'function' ? lager.call(this.c.sturm.baustein('sturm-feld')) : lager; if (Array.isArray(L)) for (const [i, f] of L.entries()) if (f && f.x !== undefined) E.push({ id: 'lager' + (f.id ?? i), kind: 'campfire', x: f.x, y: f.y ?? this.H(f.x, f.z), z: f.z, s: f.s ?? 0.6 }); // Holz und Steine legt das Feld, hier kommt die Flamme dazu
    if (this.L.an.value > 0.01) for (const e of E) if (e.kind === 'torch') X.push([e.x, e.y + 0.2, e.z, 2.8, 2.6 * (e.s ?? 0.34) / 0.34, (e.x * 7.3 + e.z * 3.1) % 1, e.y > w.hAt(e.x, e.z) + 2.4]); else if (e.kind === 'campfire') X.push([e.x, e.y + 0.6, e.z, 4.4, 5, (e.x * 7.3) % 1, false]); else if (e.kind === 'kesselfeuer') X.push([e.x, e.y + 0.6, e.z, 4.4, 8.3 * e.s * (e.glut ?? 1), (e.x * 7.3) % 1, false]); else if (e.kind === 'fire' && e.id < 5e6 && e.s < 1.3) X.push([e.x, e.y + 0.4, e.z, 4, 2.6, (e.z * 5.1) % 1, e.y > w.hAt(e.x, e.z) + 2.4]); // Feuerkörbe und Herde: Die sechs Lampen reichen nicht für alle
  }
  figuren(add, o, S) { if (this.aus) return; if (S) for (const q of this.G.values()) if (q.russ > 0.03) this.uebernimm(S, q); for (const r of this.Ru) this.ruine(r); this.N.fertig(this.bild < 5); }
  sicht(an) { this.aus = !an; if (!an) this.L.an.value = 0; }
  dispose() { this.c.scene.fogNode = this.dunst; this.L.an.value = 0; for (const e of [this.F.mesh, this.S.mesh, this.O.mesh, this.A.mesh]) { e.geometry.dispose(); e.material.dispose(); } for (const g of this.N.G.values()) g.geo.dispose(); this.N.mat.dispose(); }
}
