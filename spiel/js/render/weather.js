// Wetter um die Kamera: Regen mit Spritzern, Schnee, Herbstlaub, Pollen, Nebelschwaden, Gewitter mit Blitz.
// Alle Teilchen sind Instanzen, ihre Lage rechnet der Vertex-Shader aus Zufall und wenigen Uniforms. Zwei Wolken liegen im Sichtkegel (nah und fern), stehen aber fest in der Welt:
// beim Verschieben und Drehen gleitet man hindurch (Versatz `off` wird mitgezaehlt), beim Zoomen wachsen sie mit dem Abstand, das Bild bleibt gleich dicht.
//   const w = new Weather(scene, { heightAt, N, onThunder: (entfernung, staerke, x, z) => … }); w.set({ kind: 'rain', amount: 0.8, season: 2 }); w.update(dt, rig.view);
// Die Maschine (engine.js) liest w.overcast, w.fog und w.flash selbst aus scene.userData.weather.
import * as THREE from '../../lib/three.webgpu.js';
import {
  Fn, uniform, texture, instanceIndex, hash, attribute, positionGeometry, positionWorld, cameraPosition, cameraViewMatrix, uv, varying, vec2, vec3, vec4, float, uint, mix, smoothstep, clamp, max, min, abs, fract, floor, sin, cos, pow, dot, cross, length, normalize, select, mod,
} from '../../lib/three.tsl.js';
import { U, noiseTex } from './atmos.js';
import { gustUV } from './boe.js';
import { blitzHimmel } from './himmel.js';
import { clamp as cl, lerp, smooth } from '../core/math.js';

// Zielwerte je Wetterlage bei amount = 1
const KINDS = {
  clear: { rain: 0, snow: 0, fog: 0, over: 0, wind: 1 }, rain: { rain: 0.75, snow: 0, fog: 0.12, over: 0.85, wind: 1.35 }, storm: { rain: 1, snow: 0, fog: 0.16, over: 1, wind: 2.5 },
  snow: { rain: 0, snow: 1, fog: 0.16, over: 0.7, wind: 0.8 }, fog: { rain: 0, snow: 0, fog: 1, over: 0.6, wind: 0.4 },
};
const MAX = { rain: 9000, splash: 2600, snow: 9000, leaves: 900, pollen: 760, mist: 5 }, SEASON = { spring: 0, summer: 1, autumn: 2, winter: 3 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), RUHIG = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // Systemeinstellung "Bewegung reduzieren"
const rnd = n => hash(instanceIndex.add(uint(n * 7919))), approach = (v, t, rate, dt) => v + (t - v) * (1 - Math.exp(-rate * dt)); // Zufall je Instanz; weiches Annaehern

export class Weather {
  constructor(scene, { heightAt = null, N = 0, onThunder = null, density = null } = {}) { // density: Teilchendichte 0..1.3, null = folgt der Stufe der Maschine
    this.scene = scene; scene.userData.weather = this; this.onThunder = onThunder; this.density = density; this.kind = 'clear'; this.amount = 0; this.season = 1; this.force = {}; // force: leaves/pollen/mist fest vorgeben
    this.rain = this.snow = this.fog = this.overcast = this.flash = this.wet = this.leaves = this.pollen = this.mist = 0; this.wind = 1; this.dir = 0.35; this.time = 0; this.next = 3; this.strikes = []; this.thunder = []; this.prev = null; this.boltT = 9; this.frisch = 5; /* so viele Bilder lang ist jedes Wetter mit einem einzigen Teilchen da: Die Grafikkarte übersetzt alles beim Laden, nicht beim ersten Regen */ this.reduced = RUHIG(); // reduced: Gewitter ohne Flackern, nur ein sanftes Aufhellen
    // gemeinsame Uniforms: Mitte, Ausdehnung und Versatz der Wolke, Bildachsen
    const V = () => uniform(new THREE.Vector3()); this.u = { mid: V(), near: V(), size: V(), sizeN: V(), off: V(), offN: V(), offS: V(), offSN: V(), offL: V(), offP: V(), fall: V(), right: V(), up: V(), dist: uniform(40), px: uniform(0.001), rain: uniform(0), snow: uniform(0), leaves: uniform(0), pollen: uniform(0), mist: uniform(0), area: uniform(64), splash: uniform(new THREE.Vector2()), cell: uniform(new THREE.Vector2()), span: uniform(80), base: uniform(0), n: uniform(1), light: uniform(1), sun: uniform(1), time: uniform(0) };
    this.u.fallTime = uniform(0); this.u.level = uniform(0); this.u.tal = uniform(0); this.u.fegen = uniform(0); /* level: Höhe des Blickpunkts, tal: Anteil Talnebel, fegen: Schneefegen statt Nebel */ this.u.motion = uniform(1); this.u.nebelT = uniform(0); this.u.dick = uniform(1); /* fuer wie viele Schichten eine Nebelschicht steht, siehe update() */ this.u.field = uniform(0.63);
    const t = new THREE.DataTexture(new Uint16Array(1), 1, 1, THREE.RedFormat, THREE.HalfFloatType); t.needsUpdate = true; this.hTex = texture(t); this.group = new THREE.Group(); this.group.name = 'Wetter'; scene.add(this.group);
    if (heightAt) this.heights(heightAt, N); this._rain(); this._splash(); this._snow(); this._leaves(); this._pollen(); this._mist(); this._bolt();
  }

  // Gelaendehoehen als Textur (fuer Spritzer, Laub, Nebel). Danach prueft _sweep je Bild eine Zeile nach: Graeben und Einebnungen kommen binnen weniger Sekunden an
  heights(heightAt, N) {
    const s = N + 1, d = this.hData = new Uint16Array(s * s); this.hAt = heightAt; this.hRow = 0; this.hNew = false; for (let z = 0; z < s; z++) for (let x = 0; x < s; x++) d[z * s + x] = THREE.DataUtils.toHalfFloat(heightAt(x, z));
    const t = new THREE.DataTexture(d, s, s, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const old = this.hTex.value; this.hTex.value = t; old.dispose(); this.u.n.value = s; this.hasH = true;
  }
  _sweep() {
    if (!this.hAt || (this.rain <= 0.012 && this.leaves <= 0.012 && this.pollen <= 0.012 && this.mist <= 0.012 && this.frisch <= 0)) return;
    const s = this.u.n.value, z = this.hRow, d = this.hData; for (let x = 0; x < s; x++) { const v = THREE.DataUtils.toHalfFloat(this.hAt(x, z)); if (v !== d[z * s + x]) { d[z * s + x] = v; this.hNew = true; } }
    if (++this.hRow >= s) { this.hRow = 0; if (this.hNew) { this.hNew = false; this.hTex.value.needsUpdate = true; } }
  }
  _h(xz) { return this.hTex.sample(xz.add(0.5).div(this.u.n)).level(0).r.add(this.u.base); }

  // kind: clear|rain|snow|storm|fog, amount 0..1, season 0..3 (Fruehling, Sommer, Herbst, Winter) oder Name, leaves/pollen/mist: 0..1 fest oder null = selbsttaetig
  set({ kind = this.kind, amount = kind === this.kind ? this.amount || 1 : 1, season, now = false, ...f } = {}) {
    if (KINDS[kind]) this.kind = kind; this.amount = cl(amount, 0, 1); if (season !== undefined) this.season = SEASON[season] ?? season; for (const k of ['leaves', 'pollen', 'mist']) if (k in f) this.force[k] = f[k];
    if (now) { this._ease(99); this._ease(99); this.strikes = []; this.thunder = []; this.flash = 0; this.boltT = 9; } return this; // now: ohne Uebergang (Laden, Tests). Zweimal, weil Dunst und Pollen vom neuen Regenwert abhaengen
  }

  // ---------- Teilchen ----------
  _mesh(geo, mat, n, order = 5) { const m = new THREE.Mesh(geo, mat); m.count = n; m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.castShadow = m.receiveShadow = false; this.group.add(m); return m; }
  _mat(o = {}) { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, ...o }); return m; } // forceSinglePass: sonst zeichnet three.js Durchsichtiges mit zwei Seiten zweimal

  // Wind und Kamera sind in off enthalten. Nur die eigene Sinkgeschwindigkeit (Wolkenhöhen/s)
  // läuft pro Teilchen auf der Uhr, damit sich bei Windwechsel oder Zoom nichts versetzt.
  _cloud(off, offN, sink) {
    const u = this.u, far = mod(instanceIndex, uint(2)).toFloat(), size = mix(u.sizeN, u.size, far).toVar();
    const seed = vec3(rnd(1), rnd(2).sub(fract(u.fallTime.mul(sink))), rnd(3));
    const q = fract(seed.sub(mix(offN, off, far))).sub(0.5).toVar(), p = mix(u.near, u.mid, far).add(q.mul(size));
    const edge = smoothstep(0.39, 0.5, max(abs(q.x), max(abs(q.y), abs(q.z)))).oneMinus();
    return { p, edge, vy: size.y.mul(sink) };
  }

  // Bildhöhe am Ort des Teilchens. Auch bei schmalem Bildwinkel bleibt der Vordergrund frei.
  _depth(p) {
    const u = this.u, z = max(cameraViewMatrix.mul(vec4(p, 1)).z.negate(), 0).toVar(), d = z.div(u.dist).toVar();
    const near = smoothstep(0.23, 0.54, d), far = smoothstep(0.83, 1.48, d);
    const close = smoothstep(6, 12, u.dist).oneMinus().mul(smoothstep(0.5, 1, d).oneMinus());
    return { height: z.mul(u.field), pixel: z.mul(u.px), close, fade: near.mul(mix(1, 0.42, far)).mul(mix(1, 0.18, close)) };
  }

  _rain() {
    // Ein Durchgang reicht für die flachen, beidseitig sichtbaren Tropfen und Flocken.
    const u = this.u, m = this._mat({ forceSinglePass: true }), fade = varying(float(0));
    m.positionNode = Fn(() => {
      const mass = rnd(5).toVar(), c = this._cloud(u.off, u.offN, mass.sub(0.5).mul(0.38)), p = c.p.toVar(), depth = this._depth(p);
      // Schwere Tropfen fallen steiler und ziehen eine längere Spur. Die Spitze folgt der Flugbahn.
      const velocity = u.fall.sub(vec3(0, c.vy, 0)).toVar(), side = cross(velocity, p.sub(cameraPosition)).toVar();
      const exposure = mix(0.013, 0.027, mass).mul(mix(0.7, 1.08, u.rain)).mul(u.motion);
      const trail = velocity.mul(min(exposure, depth.height.mul(0.075).div(length(velocity))));
      const width = max(depth.pixel.mul(2.05), min(depth.height.mul(0.0040), u.dist.mul(0.00095).mul(mass.add(0.55))));
      const boe = texture(noiseTex, p.xz.div(u.dist).mul(0.085).add(vec2(p.y.div(u.dist).mul(0.03), 0)).sub(U.boe.mul(1.6))).level(2).r; // ziehende Bänder: mal rauscht es, mal reißt der Vorhang auf
      fade.assign(c.edge.mul(depth.fade).mul(mix(0.40, 1, rnd(4))).mul(smoothstep(0, 0.16, u.rain)).mul(smoothstep(0.40, 0.60, boe).mul(1.15).add(0.45)));
      return p.add(trail.mul(positionGeometry.y)).add(side.div(max(length(side), 0.0001)).mul(positionGeometry.x).mul(width));
    })();
    const a = smoothstep(0, 1, abs(uv().x.sub(0.5)).mul(2)).oneMinus().mul(smoothstep(0, 0.76, uv().y)).mul(smoothstep(0.78, 1, uv().y).oneMinus());
    m.colorNode = mix(U.fogCol, mix(vec3(0.80, 0.88, 1), vec3(0.60, 0.76, 1.15), U.night), 0.55).mul(u.light); m.opacityNode = a.mul(fade).mul(mix(0.28, 0.38, U.night));
    this.mRain = this._mesh(new THREE.PlaneGeometry(1, 1), m, MAX.rain, 9);
  }

  // Aufschlag: Kreis und zurückspringender Tropfen haben denselben Ort und Zeitpunkt.
  _splash() {
    const u = this.u, m = this._mat({ forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), kind = varying(float(0)), age = varying(float(0)), vis = varying(float(0));
    m.positionNode = Fn(() => {
      const pair = uint(instanceIndex.div(uint(2))).toVar(), up = mod(instanceIndex, uint(2)).toFloat().toVar();
      const c = u.fallTime.mul(hash(pair).mul(1.2).add(2.2)).add(hash(pair.add(uint(7919)))).toVar();
      const f = fract(c).toVar(), s = pair.mul(uint(31)).add(uint(floor(c)).mul(uint(7919))).toVar();
      // Feste Raster in der Welt, damit die Kreise beim Zoomen nicht rutschen.
      const area = select(hash(pair.add(uint(15838))).lessThan(u.splash.y), u.splash.x.mul(2), u.splash.x).toVar();
      const q = fract(vec2(hash(s), hash(s.add(uint(5)))).sub(u.mid.xz.div(area))).sub(0.5).toVar(), w = u.mid.xz.add(q.mul(area)).toVar();
      const p = vec3(w.x, this._h(w).add(0.022), w.y).toVar(), k = pow(u.dist.div(40), 0.72).mul(mix(0.65, 1.25, hash(s.add(uint(11))))).toVar();
      kind.assign(up); age.assign(f);
      vis.assign(smoothstep(1.2, 2.3, length(p.sub(cameraPosition)).div(u.dist)).oneMinus().mul(smoothstep(0.44, 0.5, max(abs(q.x), abs(q.y))).oneMinus()));
      const ring = p.add(vec3(positionGeometry.x, 0, positionGeometry.y).mul(mix(0.045, 0.32, pow(f, 0.58))).mul(k));
      const t = min(1, f.mul(1.8)).toVar(), drift = u.fall.xz.div(u.dist).mul(t.mul(0.36));
      const arc = vec3(drift.x, t.mul(t.oneMinus()).mul(0.54), drift.y);
      const drop = p.add(arc.add(u.right.mul(positionGeometry.x.mul(0.09))).add(u.up.mul(positionGeometry.y.mul(0.13))).mul(k));
      return mix(ring, drop, up);
    })();
    const p = uv().sub(0.5).mul(2), d = length(p), ring = smoothstep(0.28, 0.76, d).mul(smoothstep(0.76, 1, d).oneMinus()).mul(p.y.mul(0.36).add(0.64));
    const drop = smoothstep(0, 1, d).oneMinus().mul(smoothstep(0.16, 0.55, age).oneMinus());
    m.colorNode = mix(U.fogCol, vec3(0.86, 0.93, 1), 0.6).mul(u.light); m.opacityNode = mix(ring.mul(age.oneMinus().pow(2)).mul(0.39), drop.mul(0.52), kind).mul(vis).mul(u.rain);
    this.mSplash = this._mesh(new THREE.PlaneGeometry(1, 1), m, MAX.splash, 8);
  }

  _snow() {
    const u = this.u, m = this._mat({ forceSinglePass: true }), fade = varying(float(0));
    m.positionNode = Fn(() => {
      const mass = rnd(5).toVar(), c = this._cloud(u.offS, u.offSN, mass.sub(0.5).mul(0.045));
      // Dieselben Böen wie im Gras (gustUV in boe.js) heben kleine Gruppen an.
      // Die grobe Mip-Stufe hält den Auftrieb auch beim Überqueren der Karte weich.
      const lift = texture(noiseTex, gustUV(c.p.xz)).level(3).r.sub(0.5).mul(u.motion).mul(2.7);
      const ph = rnd(6).mul(6.283), a = u.fallTime.mul(mix(0.8, 1.85, rnd(7))).add(ph);
      const roll = sin(a).toVar(), turn = cos(u.fallTime.mul(mix(0.6, 1.35, rnd(8))).add(ph)).toVar();
      const sway = vec3(roll, turn.mul(roll).mul(0.28).add(lift), turn).mul(u.dist.mul(mix(0.019, 0.007, mass)));
      const p = c.p.add(sway).toVar(), depth = this._depth(p);
      const size = max(u.dist.mul(mix(0.00155, 0.00365, mass.mul(mass))), depth.pixel.mul(2.45));
      const s = min(size, depth.height.mul(0.009)).mul(mix(1, 0.55, depth.close));
      const x = positionGeometry.x, y = positionGeometry.y.mul(mix(0.52, 0.96, abs(turn)));
      const tilt = roll.mul(0.75), axis = u.right.mul(x.sub(y.mul(tilt))).add(u.up.mul(y.add(x.mul(tilt))));
      fade.assign(c.edge.mul(depth.fade).mul(mix(0.56, 1, rnd(4))).mul(smoothstep(0, 0.12, u.snow)));
      return p.add(axis.mul(s));
    })();
    m.colorNode = mix(vec3(0.93, 0.96, 1), vec3(0.62, 0.76, 1.12), U.night).mul(u.light.mul(1.15)); // nachts im kuehlen Mondton
    m.opacityNode = smoothstep(0.12, 1, length(uv().sub(0.5).mul(2))).oneMinus().mul(fade).mul(0.91);
    this.mSnow = this._mesh(new THREE.PlaneGeometry(1, 1), m, MAX.snow, 9);
  }

  // Fallendes Laub: trudelt vom Wipfel zum Boden, Farben Gold bis Rostrot
  _leaves() {
    const u = this.u, m = this._mat({ alphaTest: 0.02 }), tone = varying(float(0)), lit = varying(float(0)), fade = varying(float(0));
    m.positionNode = Fn(() => {
      const life = fract(rnd(3).sub(u.time.mul(rnd(9).mul(0.045).add(0.055)))).toVar(), q = fract(vec2(rnd(1), rnd(2)).sub(u.offL.xz)).sub(0.5).toVar(), ph = rnd(6).mul(6.283), t = u.time;
      const w = u.mid.xz.add(q.mul(u.span)).add(vec2(sin(t.mul(0.9).add(ph)), cos(t.mul(0.7).add(ph.mul(1.7)))).mul(0.55)).toVar(), y = this._h(w).add(life.mul(rnd(8).mul(5).add(4.5))).add(sin(t.mul(2.1).add(ph)).mul(0.18)).add(0.05), a = t.mul(rnd(7).mul(2.2).add(1.2)).add(ph).toVar(), b = t.mul(rnd(5).mul(1.6).add(0.8)).add(ph.mul(2)).toVar();
      const x = normalize(vec3(cos(a), sin(b).mul(0.75), sin(a))).toVar(), z = normalize(cross(x, vec3(sin(b).mul(0.6), 1, cos(b).mul(0.6)))).toVar(), n = cross(z, x), s = pow(u.dist.div(30), 0.6).mul(0.17).mul(rnd(4).mul(0.5).add(0.75));
      tone.assign(rnd(10)); lit.assign(abs(dot(n, normalize(U.sunDir))).mul(0.75).add(0.35)); fade.assign(smoothstep(0, 0.05, life).mul(smoothstep(1, 0.9, life)).mul(smoothstep(0.5, 0.42, max(abs(q.x), abs(q.y)))));
      return vec3(w.x, y, w.y).add(x.mul(positionGeometry.x).mul(s)).add(z.mul(positionGeometry.y).mul(s.mul(0.62)));
    })();
    const p = uv().sub(0.5).mul(2), shape = smoothstep(1, 0.86, abs(p.y).div(max(float(1).sub(p.x.mul(p.x)), 0.02)).add(p.x.mul(p.x).mul(0.12))), rib = smoothstep(0.02, 0.12, abs(p.y));
    const c = mix(mix(vec3(0.56, 0.31, 0.08), vec3(0.38, 0.13, 0.05), smoothstep(0.35, 0.65, tone)), vec3(0.66, 0.52, 0.16), smoothstep(0.78, 0.85, tone));
    m.colorNode = c.mul(rib.mul(0.3).add(0.75)).mul(U.sunCol.mul(lit).mul(u.sun).add(U.skyHor.mul(0.28))); m.opacityNode = shape.mul(fade);
    this.mLeaves = this._mesh(new THREE.PlaneGeometry(1, 1), m, MAX.leaves, 6);
  }

  // Pollen und Staub im Gegenlicht; in Sommernaechten werden daraus wenige Gluehwuermchen dicht ueber dem Boden
  _pollen() {
    this.u.pollenLimit = uniform(0);
    const u = this.u, m = this._mat({ blending: THREE.AdditiveBlending }), glow = varying(float(0)), night = smoothstep(0.55, 0.9, U.night);
    m.positionNode = Fn(() => {
      const t = u.time, ph = rnd(6).mul(6.283), q = fract(vec2(rnd(1), rnd(2)).sub(u.offP.xz)).sub(0.5).toVar(), w = u.mid.xz.add(q.mul(u.span)).add(vec2(sin(t.mul(0.37).add(ph)), cos(t.mul(0.29).add(ph.mul(1.3)))).mul(1.1)).toVar();
      const y = this._h(w).add(mix(rnd(3).mul(6.5).add(0.3), rnd(3).mul(1.1).add(0.25), night)).add(sin(t.mul(0.53).add(ph.mul(2))).mul(0.35)), p = vec3(w.x, y, w.y).toVar(), v = normalize(p.sub(cameraPosition)), d = length(p.sub(cameraPosition));
      const sun = pow(max(dot(v, normalize(U.sunDir)).mul(0.5).add(0.5), 0), 4).mul(1.9).add(0.10), tw = sin(t.mul(rnd(7).mul(1.5).add(0.6)).add(ph)).mul(0.4).add(0.6), blink = pow(max(sin(t.mul(rnd(8).mul(0.7).add(0.5)).add(ph)), 0), 4).mul(select(rnd(9).lessThan(0.22), 1, 0));
      glow.assign(mix(sun.mul(tw).mul(u.sun).mul(select(rnd(9).lessThan(0.45), 1, 0.12)), blink.mul(1.7), night).mul(smoothstep(0.5, 0.4, max(abs(q.x), abs(q.y)))));
      // Use actual view depth for the cap, even when the camera is closer than the rig distance.
      const size = max(u.dist.mul(mix(0.0027, 0.0044, night)).mul(rnd(4).mul(0.9).add(0.55)), d.mul(u.px).mul(2.2));
      const depth = max(cameraViewMatrix.mul(vec4(p, 1)).z.negate(), 0);
      const diameter = min(mix(size, size.mul(1.5), night), depth.mul(u.pollenLimit.mul(mix(0.6, 0.9, night))));
      return p.add(u.right.mul(positionGeometry.x).add(u.up.mul(positionGeometry.y)).mul(diameter));
    })();
    const d = length(uv().sub(0.5).mul(2)), a = smoothstep(1, 0, d).pow(1.6);
    m.colorNode = mix(U.sunCol.mul(vec3(1, 0.86, 0.56)).mul(0.50), vec3(0.75, 1, 0.28).mul(1.1), night).mul(a).mul(glow).mul(u.pollen); m.opacityNode = float(1);
    this.mPollen = this._mesh(new THREE.PlaneGeometry(1, 1), m, MAX.pollen, 7);
  }

  // Bodennebel: wenige hauchduenne Schichten, die dem Gelaende folgen. Zusammen wirken sie raeumlich, Haeuser und Baeume ragen heraus
  _mist() {
    const u = this.u, m = this._mat(), lay = varying(float(0)), edge = varying(float(0)), wp = positionWorld.xz, L = MAX.mist;
    m.positionNode = Fn(() => {
      const l = instanceIndex.toFloat().mul(u.dick).add(u.dick.sub(1).mul(0.5)).toVar(), q = positionGeometry.xz, w = u.cell.add(q.mul(u.area.mul(1.55))).toVar(), k = pow(u.dist.div(40), 0.45); lay.assign(l.div(L)); const h = this._h(w).toVar(); edge.assign(smoothstep(0.5, 0.36, length(q)).mul(mix(1, smoothstep(2.6, -0.6, h.sub(u.level)).mul(1.5).add(0.25), u.tal)));
      return vec3(w.x, h.add(l.mul(mix(0.40, 0.16, u.fegen)).add(0.18).mul(k)), w.y);
    })();
    // Muster aus groben Mip-Stufen: feine Koernung wuerde durch den Versatz der Schichten zu Streifen verschmieren
    const t = u.nebelT, warp = varying(texture(noiseTex, wp.mul(0.009).sub(vec2(t.mul(0.5), 0))).level(3).rg.sub(0.5)), /* so grob, dass die Ecken des Gitters genuegen: ein Zugriff je Bildpunkt und Schicht weniger */ n1 = texture(noiseTex, wp.mul(0.0145).add(warp.mul(0.16)).add(vec2(t, t.mul(0.4)))).level(2).r, n2 = texture(noiseTex, wp.mul(0.034).sub(vec2(t.mul(0.7), t.mul(1.1))).add(lay.mul(0.05))).level(3.4).r, n = n1.mul(0.64).add(n2.mul(0.36));
    const view = positionWorld.sub(cameraPosition), s = pow(max(dot(normalize(view), normalize(U.sunDir)), 0), 3), near = smoothstep(u.dist.mul(0.25), u.dist.mul(0.7), length(view));
    m.colorNode = mix(mix(U.fogCol, U.fogSun, s.mul(0.6).add(0.16)).mul(mix(1.12, 1.35, lay)), vec3(0.86, 0.90, 0.97).mul(u.light), u.fegen).mul(mix(float(1), float(1.5), U.night.mul(u.fegen.oneMinus()))); m.opacityNode = smoothstep(float(0.56).sub(u.mist.mul(0.20)), float(0.80).sub(u.mist.mul(0.12)), n.sub(lay.mul(0.07))).mul(edge).mul(near).mul(u.mist).mul(float(0.29).sub(lay.mul(0.13))).mul(u.dick); // zusammen hoechstens rund drei Viertel deckend, morgens knapp die Haelfte: Leute bleiben erkennbar
    const g = new THREE.PlaneGeometry(1, 1, 44, 44).rotateX(-Math.PI / 2); this.mMist = this._mesh(g, m, L, 4);
  }

  // Blitz: gezackter Pfad aus Bildschirm-Baendern, nur Sekundenbruchteile sichtbar
  _bolt() {
    const n = 124, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1), u = this.u; g.setIndex(b.index); for (const k of ['position', 'uv']) g.setAttribute(k, b.getAttribute(k)); g.instanceCount = n;
    for (const k of ['pa', 'pb']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } const a = attribute('pa', 'vec4'), e = attribute('pb', 'vec4'), m = this._mat({ blending: THREE.AdditiveBlending }); this.uBolt = uniform(0);
    m.positionNode = Fn(() => { const p = mix(a.xyz, e.xyz, positionGeometry.y.add(0.5)).toVar(), side = normalize(cross(e.xyz.sub(a.xyz), p.sub(cameraPosition))); return p.add(side.mul(positionGeometry.x).mul(a.w).mul(u.dist.mul(0.019))); })();
    const x = float(1).sub(abs(uv().x.sub(0.5)).mul(2)); m.colorNode = vec3(0.62, 0.74, 1).mul(pow(x, 8).mul(11).add(pow(x, 2).mul(0.7))).mul(this.uBolt); m.opacityNode = float(1);
    this.mBolt = new THREE.Mesh(g, m); this.mBolt.frustumCulled = false; this.mBolt.renderOrder = 10; this.mBolt.visible = false; this.group.add(this.mBolt);
  }
  _forge(x, y, z) { // Pfad durch wiederholte Mittelpunktverschiebung: grosse Knicke, dazwischen feines Zittern. Aeste zweigen nach unten ab
    const A = this.mBolt.geometry.getAttribute('pa'), B = this.mBolt.geometry.getAttribute('pb'), R = () => Math.random() - 0.5; let i = 0;
    const path = (a, b, depth, w, amp) => { let p = [a, b]; for (let d = 0; d < depth; d++, amp *= 0.56) { const q = [p[0]]; for (let k = 1; k < p.length; k++) { const [u, v] = [p[k - 1], p[k]]; q.push([(u[0] + v[0]) / 2 + R() * amp, (u[1] + v[1]) / 2 + R() * amp * 0.45, (u[2] + v[2]) / 2 + R() * amp], v); } p = q; } for (let k = 1; k < p.length && i < A.count; k++, i++) { const t = k / p.length; A.setXYZW(i, ...p[k - 1], w * (1 - t * 0.4)); B.setXYZW(i, ...p[k], 1); } return p; };
    const main = path([x + R() * 24, y + 60, z + R() * 24], [x, y, z], 6, 1, 15); for (const [k, L] of [[20, 19], [33, 15], [45, 10]]) { const o = main[k + Math.floor(R() * 8)], a = Math.random() * 6.283; path(o, [o[0] + Math.cos(a) * L * 0.8, Math.max(y + 1, o[1] - L * (0.7 + Math.random() * 0.4)), o[2] + Math.sin(a) * L * 0.8], 4, 0.45, L * 0.32); }
    for (; i < A.count; i++) { A.setXYZW(i, 0, -99, 0, 0); B.setXYZW(i, 0, -99, 0, 0); } A.needsUpdate = B.needsUpdate = true;
  }
  // Blitz ausloesen (auch von aussen, z. B. zum Angriffsbeginn). Meldet den Donner erst, wenn der Schall da ist
  strike(x, z, power = 1) {
    const v = this.view || { x: 0, y: 0, z: 0, dist: 40, yaw: 0 }; if (x === undefined) { const a = v.yaw + (Math.random() - 0.5) * 1.5, r = v.dist * (0.75 + Math.random() * 1.6); x = v.x + Math.sin(a) * r; z = v.z + Math.cos(a) * r; power = 0.55 + Math.random() * 0.45; }
    const far = Math.hypot(x - v.x, z - v.z); this._forge(x, v.y - 1, z); this.boltT = 0; this.boltP = power; const n = this.reduced ? 1 : Math.random() < 0.4 ? 3 : 2; let t = 0; // hoechstens drei Lichtspruenge je Einschlag (Lichtempfindlichkeit)
    for (let i = 0; i < n; i++) { this.strikes.push({ t, p: power * (i ? 0.35 + Math.random() * 0.6 : 1) }); t += 0.05 + Math.random() * 0.13; }
    this.thunder.push({ t: cl(far / 55, 0.12, 3.5), p: power * cl(1.15 - far / 260, 0.35, 1), far, x, z });
  }

  // ---------- Verlauf ----------
  _ease(dt) {
    const k = KINDS[this.kind], a = this.amount, c = this.kind === 'clear' ? 0 : a, r = 0.55, hour = this.scene.userData.engine?.atmos.hour ?? 12, F = this.force, dry = 1 - Math.min(1, this.rain * 2 + this.snow * 2);
    this.rain = approach(this.rain, k.rain * c, r, dt); this.snow = approach(this.snow, k.snow * c, r, dt); this.fog = approach(this.fog, k.fog * c, r * 0.6, dt); this.overcast = approach(this.overcast, k.over * (this.kind === 'clear' ? 0 : 0.35 + 0.65 * a), r * 0.7, dt); this.wind = approach(this.wind, lerp(1, k.wind, this.kind === 'clear' ? 1 : a), r, dt);
    this.wet = approach(this.wet, Math.min(1, k.rain * c * 1.4), this.rain > 0.1 ? 0.16 : 0.035, dt); // wird schnell nass, trocknet langsam
    const dawn = cl(1 - Math.abs(hour - 6.3) / 2.1, 0, 1) ** 0.6, warm = this.season === 1 ? 1 : this.season === 0 ? 0.7 : this.season === 2 ? 0.25 : 0;
    this.leaves = approach(this.leaves, F.leaves ?? (this.season === 2 ? 0.55 + 0.45 * cl(this.wind - 1, 0, 1) : 0), r, dt); this.pollen = approach(this.pollen, F.pollen ?? warm * dry * (1 - this.overcast), r, dt); this.mist = approach(this.mist, F.mist ?? Math.max(dawn * (this.season === 2 ? 0.86 : 0.70) * dry * (1 - this.overcast * 0.5), this.fog, this.snow * cl(0.30 + (this.wind - 0.8) * 0.5, 0, 0.6)), r * 0.5, dt);
  }

  update(dt, view) {
    dt = Math.min(dt, 0.1); const u = this.u, eng = this.scene.userData.engine, v = this.view = view || this.view || { x: 0, y: 0, z: 0, dist: 40, yaw: 0, pitch: 0.8 }, D = v.dist, y = v.y ?? 0; this._ease(dt); this._sweep(); this.time += dt; u.time.value = this.time;
    U.wet.value = this.wet; u.level.value = y; u.tal.value = approach(u.tal.value, this.fog > 0.3 ? 0.25 : 1, 1, dt); u.fegen.value = smooth(0.15, 0.6, this.snow); u.nebelT.value += dt * (0.010 + 0.055 * u.fegen.value * this.wind); U.wind.value.z = this.wind; if (eng?.atmos) eng.atmos.ruhig = this.reduced; const w = this.wind, wx = U.wind.value.x, wz = U.wind.value.y, wl = Math.hypot(wx, wz) || 1, sx = wx / wl, sz = wz / wl;
    // Zwei Wolken auf der Blickachse. Fuer den Versatz zaehlt nur echte Bewegung (Verschieben, Drehen), nicht das Wachsen beim Zoomen: so bleibt das Teilchenbild beim Zoomen stehen
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), cp0 = Math.cos(v.pitch), sp0 = Math.sin(v.pitch), mid = (o, k, d) => o.set(v.x - fx * cp0 * k * d, y + sp0 * k * d, v.z - fz * cp0 * k * d), P = this.prev || { D, a: mid(new THREE.Vector3(), 0.18, D), b: mid(new THREE.Vector3(), 0.60, D) }, A = mid(_a, 0.18, P.D), B = mid(_b, 0.60, P.D), jump = A.distanceTo(P.a) > D * 2;
    const S = u.size.value.set(D * 1.42, D * 1.06, D * 1.42), Q = u.sizeN.value.set(D * 0.80, D * 0.68, D * 0.80), move = (o, from, to, sz, vx, vy, vz) => { const j = jump ? 0 : 1; o.x = (o.x + (to.x - from.x) * j / sz.x - vx * dt / sz.x) % 1; o.y = (o.y + (to.y - from.y) * j / sz.y - vy * dt / sz.y) % 1; o.z = (o.z + (to.z - from.z) * j / sz.z - vz * dt / sz.z) % 1; };
    // Böen nur in den Weg integrieren. Bei reduzierter Bewegung läuft der Niederschlag ruhiger,
    // der Ausgleich der Kamerabewegung bleibt dabei immer vollständig.
    const motion = u.motion.value = this.reduced ? 0.6 : 1;
    const t = u.fallTime.value += dt * motion;
    const gust = this.reduced ? 1 : 1 + 0.14 * Math.sin(t * 1.1) + 0.08 * Math.sin(t * 2.37);
    const slant = Math.max(0, 0.13 + 0.24 * (w - 1)) * gust;
    const g = u.fall.value.set(sx * slant, -0.87, sz * slant).multiplyScalar(D);
    const sv = D * 0.053 * motion, drift = sv * 0.86 * w * gust;
    move(u.off.value, P.a, A, S, g.x * motion, g.y * motion, g.z * motion);
    move(u.offN.value, P.b, B, Q, g.x * motion, g.y * motion, g.z * motion);
    move(u.offS.value, P.a, A, S, sx * drift, -sv, sz * drift);
    move(u.offSN.value, P.b, B, Q, sx * drift, -sv, sz * drift);
    const span = u.span.value = Math.max(26, D * 1.75), sq = this._sq ||= { x: 0, y: 1, z: 0 }; sq.x = sq.z = span; move(u.offL.value, P.a, A, sq, sx * w * 1.5, 0, sz * w * 1.5); move(u.offP.value, P.a, A, sq, sx * w * 0.35, 0, sz * w * 0.35);
    P.D = D; mid(P.a, 0.18, D); mid(P.b, 0.60, D); this.prev = P; u.mid.value.copy(P.a); u.near.value.copy(P.b);
    const sp = Math.sin(v.pitch), cp = Math.cos(v.pitch); u.right.value.set(-fz, 0, fx); u.up.value.set(fx * sp, cp, fz * sp); u.dist.value = D; const cam = eng?.camera, ph = cam?.userData.px?.[1] || 800; u.field.value = 2 * Math.tan((cam?.fov || 35) * Math.PI / 360); u.px.value = u.field.value / ph;
    u.pollenLimit.value = u.px.value * ph * 0.02; // 2% of the viewport height per unit of depth.
    // Blend across each power of two. Keep the mist grid anchored near the view when its spacing changes.
    const width = D * 1.75, grid = 2 ** Math.ceil(Math.log2(width / 1.2)), blend = smooth(0.8, 1.2, width / grid);
    u.splash.value.set(grid, blend); u.area.value = grid * (1 + blend);
    const cell = u.area.value * 1.55 / 44, center = u.cell.value;
    center.x += Math.round((v.x + fx * D * 0.2 - center.x) / cell) * cell;
    center.y += Math.round((v.z + fz * D * 0.2 - center.y) / cell) * cell;
    u.base.value = this.hasH ? 0 : y;
    const night = U.night.value; u.light.value = lerp(1, 0.34, night) + this.flash * 1.4; u.sun.value = lerp(1, 0.16, night) * (1 - this.overcast * 0.65); for (const k of ['rain', 'snow', 'leaves', 'pollen', 'mist']) u[k].value = this[k]; const fein = this.pollen * (1 - smooth(34, 64, D)); u.pollen.value = fein; // Pollen und Gluehwuermchen nur aus der Naehe, von weit oben waeren es Stoerpunkte
    // Nur zeichnen, was man sieht: Instanzzahl folgt Staerke und Qualitaetsstufe
    const q = this.density ?? eng?.q?.dense ?? 1, neu = this.frisch > 0, on = (m, max, a) => { m.visible = a > 0.012 || neu; m.count = Math.max(1, Math.round(max * Math.min(1, a))); };
    on(this.mRain, MAX.rain, this.rain * q); on(this.mSplash, MAX.splash, this.rain > 0.02 ? (0.35 + this.rain * 0.65) * q : 0); on(this.mSnow, MAX.snow, this.snow * q); on(this.mLeaves, MAX.leaves, this.leaves * Math.min(1, q)); on(this.mPollen, MAX.pollen, fein * Math.min(1, q)); on(this.mMist, MAX.mist, this.mist > 0.02 ? 1 : 0); u.dick.value = 1;
    // Jede Schicht bedeckt das ganze Bild und kostet so viel wie alle Figuren einer kleinen Schlacht. Im Morgennebel stehen vier fuer fuenf. Bei Regen und Gewitter liegt nur ein Hauch in der Luft (zusammen rund zwei Prozent Deckung), dafuer genuegt eine mit der Kraft von fuenfen
    if (this.mMist.visible && u.fegen.value <= 0.5 && q >= 0.5) { this.mMist.count = this.mist < 0.17 ? 1 : this.mist < 0.30 ? 3 : 4; u.dick.value = MAX.mist / this.mMist.count; } if (q < 0.5 && this.mMist.visible) this.mMist.count = 3; if (u.fegen.value > 0.5) this.mMist.count = 2; // Schneefegen liegt flach, zwei Lagen reichen
    this._thunder(dt); if (neu) { this.mBolt.visible = true; this.frisch--; }
  }
  _thunder(dt) {
    if (this.kind === 'storm' && this.rain > 0.3) { this.next -= dt; if (this.next <= 0) { this.strike(); this.next = (3.5 + Math.random() * 9) * (1.55 - this.amount * 0.75); } } else this.next = 2.5;
    let f = 0, sw = 0; for (let i = 0; i < this.strikes.length; i++) { const s = this.strikes[i]; s.t -= dt; if (s.t <= 0) f += this.reduced ? s.p * 0.4 * Math.sin(Math.min(1, -s.t / 0.7) * Math.PI) : s.p * Math.exp(s.t * 13); if (s.t > -0.7) this.strikes[sw++] = s; } this.strikes.length = sw; this.flash = Math.min(1.15, f); blitzHimmel(this.flash);
    this.boltT += dt; this.mBolt.visible = this.boltT < 0.42; this.uBolt.value = this.mBolt.visible ? this.boltP * Math.max(this.flash, 0.12) * (1 - this.boltT / 0.42) ** 0.5 : 0;
    let tw = 0; for (let i = 0; i < this.thunder.length; i++) { const t = this.thunder[i]; t.t -= dt; if (t.t <= 0) this.onThunder?.(t.far, t.p, t.x, t.z); else this.thunder[tw++] = t; } this.thunder.length = tw;
  }
  dispose() { this.scene.remove(this.group); this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); this.hTex.value.dispose(); if (this.scene.userData.weather === this) delete this.scene.userData.weather; }
}
