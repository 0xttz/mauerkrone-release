// Wasser: eine ruhige Flaeche auf y = -0,35 ueber allen nassen Kacheln. Tiefe kommt aus der Gelaendetextur, Fluesse ziehen sichtbar
// talwaerts (Stroemungskarte aus dem Flusslauf berechnet), Ufer bekommen Saum und Schaum, im Winter waechst Eis vom Rand her.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, If, BasicShadowFilter, context, texture, uniform, property, dFdx, dFdy, positionWorld, cameraPosition, vec3, vec4, float, int, mix, smoothstep, clamp, max, min, abs, dot, normalize, exp, pow, sin, fract, length, reflect,
} from '../../lib/three.tsl.js';
import { U, noiseTex, shadowWithClouds, skyColor, hazeAt } from './atmos.js';
import { mattlicht } from './bodenlicht.js';
import { rippleTex } from './groundtex.js';
import { landOf, WATER_Y, TRUEB, SNOW_COL, SEASON, gust } from './terrain.js';
import { liegt } from './jahrdecke.js';
import { Uferspiegel, tropfen } from './uferspiegel.js';
import { clamp as cl } from '../core/math.js';

// Die historischen Karten legen die Fließrichtung fest. Bei der Nogat liegt
// der südliche Eintritt tiefer als der erfundene Rand an ihrer Mündung.
function quelle(L, groups, comp) {
  const { E } = L, id = L.world?.mission?.id;
  if (id === 'mb9' && groups.some(g => g.some(c => c < E))) {
    return groups.find(g => g.some(c => c >= E * (E - 1)));
  }
  // Das begehbare Joch teilt den Pregel in zwei Wasserflächen. Der westliche
  // Abschnitt wird an seinem östlichen Ende gespeist und fließt zum Haff.
  if (id === 'mb1' && L.world.flags?.h?.bruecke && groups.length === 1 && groups[0].some(c => c % E === 0)) {
    const ost = comp.reduce((x, c) => Math.max(x, c % E), 0);
    return comp.filter(c => c % E === ost);
  }
}

// Stroemung: Abstand von der Quelle laengs des Wassers, Gefaelle davon = Fliessrichtung, enge Stellen fliessen schneller
export function flowField(L) {
  const { E, C, h } = L, n = E * E, wet = new Uint8Array(n), dist = new Float32Array(n).fill(-1), out = new Float32Array(n * 2), seen = new Uint8Array(n);
  for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) { const o = j * C + i; wet[j * E + i] = (h[o] + h[o + 1] + h[o + C] + h[o + C + 1]) / 4 < WATER_Y - 0.05 ? 1 : 0; }
  const nb = (i, f) => { const x = i % E, z = (i / E) | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && x + a >= 0 && z + b >= 0 && x + a < E && z + b < E) f(i + b * E + a, a && b ? 1.414 : 1); };
  for (let s = 0; s < n; s++) {
    if (!wet[s] || seen[s]) continue; const comp = [s], rim = []; seen[s] = 1; for (let k = 0; k < comp.length; k++) { const c = comp[k], x = c % E, z = (c / E) | 0; if (!x || !z || x === E - 1 || z === E - 1) rim.push(c); nb(c, q => { if (wet[q] && !seen[q]) { seen[q] = 1; comp.push(q); } }); }
    if (!rim.length || comp.length < 40) continue; // Teiche und Seen ruhen
    // Randstellen zu Muendungen gruppieren; Quelle ist die mit dem hoeheren Umland
    const groups = []; for (const c of rim) { const g = groups.find(g => g.some(q => Math.abs(q % E - c % E) + Math.abs(((q / E) | 0) - ((c / E) | 0)) < 12)); if (g) g.push(c); else groups.push([c]); }
    const high = g => { let a = 0, m = 0; for (const c of g) { const x = c % E, z = (c / E) | 0; for (let b = -14; b <= 14; b += 2) for (let e = -14; e <= 14; e += 2) if (x + e >= 0 && z + b >= 0 && x + e < E && z + b < E) { a += h[(z + b) * C + x + e]; m++; } } return a / m; };
    const start = quelle(L, groups, comp) || groups.sort((a, b) => high(b) - high(a))[0];
    const heap = start.map(c => (dist[c] = 0, c)), buckets = [heap]; // Eimerwarteschlange reicht: Schrittweiten 1 und 1,41
    for (let b = 0; b < buckets.length; b++) for (let k = 0, B = buckets[b] || []; k < B.length; k++) { const c = B[k]; if (((dist[c] * 2) | 0) !== b) continue; nb(c, (q, w) => { const d = dist[c] + w; if (wet[q] && (dist[q] < 0 || d < dist[q] - 1e-3)) { dist[q] = d; (buckets[(d * 2) | 0] ||= []).push(q); } }); }
    const width = []; for (const c of comp) { const b = dist[c] / 3 | 0; width[b] = (width[b] || 0) + 1 / 3; }
    for (const c of comp) { // Gefaelle ueber 7x7 gemittelt
      const x = c % E, z = (c / E) | 0; let gx = 0, gz = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const X = x + a, Z = z + b; if (X < 1 || Z < 1 || X >= E - 1 || Z >= E - 1) continue; const o = Z * E + X; if (!wet[o]) continue; const l = dist[o - 1], r = dist[o + 1], u = dist[o - E], d = dist[o + E]; if (l >= 0 && r >= 0) gx += r - l; if (u >= 0 && d >= 0) gz += d - u; }
      const l = Math.hypot(gx, gz) || 1, w = Math.max(2, width[dist[c] / 3 | 0] || 8), v = cl(6.5 / w, 0.08, 1); out[c * 2] = gx / l * v; out[c * 2 + 1] = gz / l * v;
    }
  }
  // Werte ein Stueck ueber das Ufer ziehen, damit die Filterung am Rand nicht bremst
  for (let p = 0; p < 2; p++) { const c = out.slice(); for (let i = 0; i < n; i++) if (!c[i * 2] && !c[i * 2 + 1]) { let a = 0, b = 0, m = 0; nb(i, q => { if (c[q * 2] || c[q * 2 + 1]) { a += c[q * 2]; b += c[q * 2 + 1]; m++; } }); if (m) { out[i * 2] = a / m; out[i * 2 + 1] = b / m; } } }
  return out;
}

export const flowOf = L => (L._flowV === L.hVersion ? L._flow : (L._flowV = L.hVersion, L._flow = flowField(L))); // einmal rechnen, Wasser und Seerosen teilen sich das Ergebnis

export class WaterView {
  constructor(scene, world, opts = {}) {
    this.scene = scene; this.world = world; this.land = landOf(world); this.opts = opts; const E = this.land.E;
    this.flowData = new Uint8Array(E * E * 4); this.flowTex = new THREE.DataTexture(this.flowData, E, E); this.flowTex.magFilter = this.flowTex.minFilter = THREE.LinearFilter; this.clock = uniform(0); this.spiegel = new Uferspiegel(this.land, world); this.spiegel.update(0);
    this._mats = [this._material(false), this._material(true)]; this._wet = U.wet.value > 0.5 || U.snow.value > 0.01 || SEASON.streu.value > 0.004 ? 1 : 0;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this._mats[this._wet]); this.mesh.name = 'Wasser'; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.matrixAutoUpdate = false; scene.add(this.mesh); this._sig = ''; this._build();
  }
  // nasse Kacheln zeilenweise zu Rechtecken zusammenfassen; aussen vier grosse Streifen fuer Fluesse im Umland
  _build() {
    const L = this.land, { E, C, M, h } = L, moat = this.world.moat, N = L.N, rows = []; this._hv = L.hVersion; let sig = 0;
    const wet = (i, j) => { const x = i - M, z = j - M; if (moat && x >= 0 && z >= 0 && x < N && z < N && moat[z * N + x] === 2) return false; const o = j * C + i; return Math.min(h[o], h[o + 1], h[o + C], h[o + C + 1]) < WATER_Y + 0.05; };
    for (let j = 0; j < E; j++) for (let i = 0; i < E; i++) if (wet(i, j)) { let e = i; while (e < E && wet(e, j)) e++; rows.push([i, j, e, j + 1]); sig = (sig * 31 + i * 7 + j * 131 + e) | 0; i = e; }
    this._moat = this._moatSig(); if (sig === this._sig) return; this._sig = sig;
    const open = new Map(), quads = []; for (const r of rows) { const k = r[0] + ',' + r[2], p = open.get(k); if (p && p[3] === r[1]) p[3] = r[3]; else { const q = r.slice(); open.set(k, q); quads.push(q); } }
    const O = 520, pos = [], add = (a, b, c, d) => pos.push(a, WATER_Y, b, a, WATER_Y, d, c, WATER_Y, d, a, WATER_Y, b, c, WATER_Y, d, c, WATER_Y, b), lo = -M, hi = E - M;
    for (const q of quads) add(q[0] - M, q[1] - M, q[2] - M, q[3] - M); add(lo - O, lo - O, hi + O, lo); add(lo - O, hi, hi + O, hi + O); add(lo - O, lo, lo, hi); add(hi, lo, hi + O, hi);
    const g = new THREE.BufferGeometry(), n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); this.mesh.geometry.dispose(); this.mesh.geometry = g;
    const f = flowOf(L), d = this.flowData, Q = noiseTex.image, S = Q.width, rausch = (u, v) => { const x = ((u % 1) + 1) % 1 * S - 0.5, y = ((v % 1) + 1) % 1 * S - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => Q.data[(((j + q + S) % S) * S + (i + p + S) % S) * 4]; return (at(0, 0) * (1 - a) + at(1, 0) * a) * (1 - b) + (at(0, 1) * (1 - a) + at(1, 1) * a) * b; }; for (let i = 0; i < E * E; i++) { d[i * 4] = 127.5 + f[i * 2] * 127; d[i * 4 + 1] = 127.5 + f[i * 2 + 1] * 127; d[i * 4 + 2] = Math.hypot(f[i * 2], f[i * 2 + 1]) * 255; d[i * 4 + 3] = rausch((i % E - M + 0.5) * 0.011, (((i / E) | 0) - M + 0.5) * 0.011); } this.flowTex.needsUpdate = true;
  }
  _moatSig() { const m = this.world.moat; let s = 0; if (m) for (let i = 0; i < m.length; i++) if (m[i] === 2) s = (s * 31 + i) | 0; return s; }
  _material(wetter = true) {
    const L = this.land, K = L.nodes, m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, metalness: 0 }), rip = texture(rippleTex()), flowT = texture(this.flowTex), T = this.clock, lo = -L.M, hi = L.E - L.M;
    const pN = property('vec3', 'wasserNormal'), pR = property('float', 'wasserRauh'), pE = property('vec3', 'wasserSpiegel');
    m.colorNode = Fn(() => {
      const xz = positionWorld.xz.toVar(), dx = dFdx(xz).toVar(), dy = dFdy(xz).toVar(), toC = cameraPosition.sub(positionWorld).toVar(), dist = length(toC).toVar(), V = toC.div(dist).toVar(), n2 = float(0.5).toVar(), grob = () => n2.assign(texture(noiseTex, xz.mul(0.043).add(0.4)).level(0).r); // grobes Rauschen, gelesen nur in den Zweigen, die es brauchen
      // Match the terrain triangles at the waterline. Bilinear filtering can expose submerged corners.
      const inner = smoothstep(0, 2, min(min(xz.x.sub(lo), xz.y.sub(lo)), min(float(hi).sub(xz.x), float(hi).sub(xz.y)))), dep = mix(float(0.9), float(WATER_Y).sub(K.height(xz)), inner).toVar();
      // Stroemung plus leichte Drift im Wind, zwei versetzte Phasen. Der vierte Kanal der Stroemungskarte verschiebt sie von Ort zu Ort
      const fl = flowT.sample(xz.add(L.M).div(L.E)).toVar(), dir = fl.xy.sub(0.5).mul(2).toVar(), sp = fl.z.toVar(), drift = U.wind.xy.mul(U.wind.z).mul(0.10).mul(sp.oneMinus()), mv = dir.mul(1.15).add(drift).toVar();
      const ph = T.mul(0.22).add(fl.w.mul(0.9)).toVar(), a = fract(ph).toVar(), b = fract(ph.add(0.5)).toVar(), wb = abs(a.sub(0.5)).mul(2).toVar(), R = (s, k) => mix(rip.sample(xz.mul(s).sub(mv.mul(a.mul(k)))).xyz, rip.sample(xz.mul(s).sub(mv.mul(b.mul(k))).add(0.37)).xyz, wb);
      // Boeen rauen das Wasser in ziehenden Bahnen auf (dieselben wie im Gras), dazwischen liegt es fast glatt. Grosse Wellen tragen die Form, kleine das Glitzern
      const bahn = smoothstep(-0.16, 0.24, gust(xz)).mul(U.wind.z.mul(0.5).add(0.5)).toVar(), nahe = smoothstep(150, 35, dist).mul(0.7).add(0.3), flach = smoothstep(0.55, 0.12, dep).mul(sp).toVar();
      const r1 = R(0.115, 0.52).toVar(), r2 = R(0.36, 1.5).toVar(), slope = r1.xy.sub(0.5).mul(bahn.mul(0.30).add(sp.mul(0.22)).add(0.12)).add(r2.xy.sub(0.5).mul(bahn.mul(0.34).add(sp.mul(0.30)).add(flach.mul(0.7)).add(0.05))).mul(nahe).toVar();
      const ice = float(0).toVar();
      if (wetter) {
        const ice0 = smoothstep(0.30, 0.95, U.snow); If(ice0.greaterThan(0), () => { grob(); ice.assign(smoothstep(0.02, 0.20, ice0.mul(2.1).sub(clamp(dep, 0, 1.5).mul(0.70)).sub(sp.mul(0.45)).sub(n2.mul(0.65)).sub(0.12))); slope.mulAssign(ice.mul(-0.94).add(1)); });
        const regen = smoothstep(0.5, 0.9, U.wet).mul(U.snow.oneMinus()).mul(smoothstep(75, 30, dist)).toVar(); If(regen.greaterThan(0.01), () => { slope.addAssign(tropfen(xz, U.time).mul(regen).mul(0.30)); });
      }
      const N = normalize(vec3(slope.x.negate(), 1, slope.y.negate())).toVar();
      // Eigenfarbe: am Rand schimmert der Grund lehmig durch, zur Mitte schluckt das Wasser das Licht
      const deep = smoothstep(0.08, 0.82, dep).toVar(), col = mix(vec3(0.074, 0.064, 0.036), vec3(0.010, 0.018, 0.015), deep).mul(fl.w.mul(0.5).add(0.76)).toVar();
      // Spiegelung: erst der Himmel mit ziehenden Wolken, davor Waldrand, Boeschung und Mauern. Flach betrachtet staerker
      const F = pow(max(dot(N, V), 0).oneMinus(), 3.4).mul(0.88).add(0.10).toVar(), rd = reflect(V.negate(), normalize(vec3(slope.x.mul(-0.8), 1, slope.y.mul(-0.8)))).toVar(), up = vec3(rd.x, max(rd.y, 0.05), rd.z).toVar(), cp = up.xz.div(max(up.y, 0.14)).mul(0.040).add(xz.mul(0.0085)), wolke = smoothstep(0.43, 0.66, texture(noiseTex, cp.add(U.cloudOff.mul(1.3))).r).mul(0.62).mul(U.night.mul(-0.8).add(1));
      const ufer = this.spiegel.strahl(xz, up).toVar(), sky = mix(mix(skyColor(normalize(up)), mix(U.skyHor, U.sunCol, 0.4), wolke), ufer.xyz.mul(r1.z.mul(0.9).add(0.55)), ufer.w.mul(0.76)).mul(F).toVar();
      // Schnelles, flaches Wasser bricht sich in Schlieren laengs der Stroemung (zwei Proben hintereinander ziehen das Muster in die Laenge), tiefe Schnellen tragen Schaumfaeden
      const foam = smoothstep(0.80, 0.93, r2.z.mul(0.65).add(r1.z.mul(0.45))).mul(smoothstep(0.55, 1.0, sp)).mul(0.30).mul(smoothstep(0.1, 0.4, dep)).toVar(), rim = float(1).toVar(), drift2 = float(0).toVar(), rauh = float(0).toVar();
      If(flach.greaterThan(0.06), () => {
        grob();
        const s = 0.31, gx = dx.mul(s).toVar(), gy = dy.mul(s).toVar(), lang = dir.div(max(sp, 0.05)).mul(0.085).toVar(), zug = (q, o) => { const u = xz.mul(s).sub(mv.mul(q.mul(0.9))).add(o).toVar(), P = e => rip.sample(u.add(lang.mul(e))).grad(gx, gy).b; return P(-0.7).add(P(0.7)).mul(0.5); };
        const z = mix(zug(a, 0), zug(b, 0.41), wb); foam.addAssign(smoothstep(0.62, 0.80, z.add(n2.sub(0.5).mul(0.75)).add(r2.z.sub(0.5).mul(0.22)).add(flach.mul(0.05))).mul(smoothstep(0.08, 0.40, flach)).mul(smoothstep(0.04, 0.20, dep)).mul(0.32));
      });
      If(wetter ? dep.lessThan(0.30).or(ice.greaterThan(0)) : dep.lessThan(0.30), () => {
        grob();
        const n1 = texture(noiseTex, xz.mul(0.13)).grad(dx.mul(0.13), dy.mul(0.13)).rg.toVar(), d2 = dep.add(n1.g.sub(0.5).mul(0.10)).add(r2.z.sub(0.5).mul(0.05)).toVar(), lap = sin(dep.mul(30).sub(T.mul(1.05)).add(n1.r.mul(11))).mul(0.5).add(0.5);
        foam.addAssign(smoothstep(0.15, 0.05, d2).mul(smoothstep(-0.02, 0.03, d2)).mul(lap.mul(0.6).add(0.15)).mul(smoothstep(0.52, 0.72, n2.add(sp.mul(0.16)))).mul(0.16)); rim.assign(smoothstep(-0.03, 0.13, d2)); if (wetter) drift2.assign(smoothstep(0.50, 0.68, n1.r.mul(0.6).add(n2.mul(0.5)).add(U.snow.mul(0.05))));
      });
      // Herbstlaub treibt mit der Stroemung, am dichtesten unter den Baeumen am Ufer. In jeder Phase tauchen andere Blaetter auf und gehen wieder unter, keines blendet durchsichtig ein
      const laub = float(0).toVar(), laubF = vec3(0).toVar(); if (wetter) If(SEASON.streu.greaterThan(0.004).and(ice.lessThan(0.5)).and(dist.lessThan(110)), () => {
        grob(); const D = L.decke, k = D.karte(xz.add(n2.sub(0.5).mul(5))).toVar(), d = k.a.mul(0.46).add(0.085).mul(smoothstep(0.30, 0.62, n2).mul(1.1).add(0.2)).mul(SEASON.streu).toVar(), q = (p, o, w) => { const e = D.blaetter(xz.sub(mv.mul(p.sub(0.5).mul(4.6))).add(o), dx, dy, int(0)).toVar(), m = liegt(e.a, d.mul(w)); laubF.assign(mix(laubF, k.rgb.mul(e.rgb.mul(2)), m)); laub.assign(max(laub, m)); };
        q(a, 0, wb.oneMinus()); q(b, 1.7, wb); laub.mulAssign(smoothstep(0.02, 0.10, dep).mul(ice.oneMinus()));
      });
      foam.assign(clamp(foam, 0, 1).mul(wetter ? ice.oneMinus() : float(1))); col.assign(mix(col, vec3(0.40, 0.41, 0.36), foam.mul(0.80))); rauh.assign(mix(bahn.mul(0.05).add(0.10), float(0.6), foam)); sky.mulAssign(foam.mul(-0.7).add(1)); if (wetter) { col.assign(mix(col, laubF, laub)); rauh.assign(mix(rauh, float(0.8), laub)); sky.mulAssign(laub.mul(-0.85).add(1)); }
      // Eis: blasse Platte mit Rissen und Schneewehen
      if (wetter) If(ice.greaterThan(0), () => {
        const riss = (s, o) => rip.sample(xz.mul(s).add(o)).grad(dx.mul(s), dy.mul(s)).a, crack = riss(0.085, 0).mul(0.8).add(riss(0.21, 0.2).mul(0.35)), iceC = mix(mix(vec3(0.42, 0.60, 0.68), vec3(0.30, 0.47, 0.57), deep), vec3(0.86, 0.93, 0.97), clamp(crack, 0, 1).mul(0.6));
        col.assign(mix(col, mix(iceC, SNOW_COL, drift2.mul(0.92)), ice)); rauh.assign(mix(rauh, mix(float(0.34), float(0.85), drift2), ice)); sky.mulAssign(mix(float(1), drift2.oneMinus().mul(0.45), ice));
      });
      const op = float(1).sub(exp(max(dep, 0).mul(-2.3))).mul(0.97).add(F.mul(0.5)).add(foam.mul(0.6)).add(laub).add(smoothstep(TRUEB - 0.40, TRUEB, dep)); // ab hier deckt das Wasser ganz, den Grund darunter zeichnet das Gelaende nicht mehr
      pN.assign(N); pR.assign(rauh); pE.assign(sky); return vec4(col, clamp(max(op, wetter ? ice.mul(0.96) : float(0)), 0, 1).mul(rim));
    })();
    mattlicht(m, { N: pN, rau: pR }); m.contextNode = context({ shadowFilter: BasicShadowFilter }); /* eine Schattenprobe genuegt, auf dunklem Wasser sieht man den weichen Rand nicht */ m.emissiveNode = pE; m.receivedShadowNode = shadowWithClouds;
    m.userData.dunst = () => hazeAt(vec3(positionWorld.x, 0, positionWorld.z)); // der Wasserspiegel liegt ueberall gleich hoch, die Dichte des Dunstes ist damit eine Zahl fuer das ganze Bild
    return m;
  }
  update(dt) {
    const wet = U.wet.value > 0.5 || U.snow.value > 0.01 || SEASON.streu.value > 0.004 ? 1 : 0;
    if (wet !== this._wet) { this._wet = wet; this.mesh.material = this._mats[wet]; }
    this.clock.value = (this.clock.value + dt * (0.75 + 0.3 * U.wind.value.z)) % 4000; this._w = (this._w || 0) + dt; this.spiegel.update(dt);
    if (this._w > 0.6) { this._w = 0; if (this._hv !== this.land.hVersion || this._moat !== this._moatSig()) this._build(); }
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); for (const m of this._mats) m.dispose(); this.flowTex.dispose(); this.spiegel.dispose(); }
}
