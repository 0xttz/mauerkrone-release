// Kamera fuer die Echtzeitstrategie: weiche Traegheit, Zoom zum Zeiger, sanfte Fahrten, nie unter dem Gelaende.
// Richtungen: yaw 0 blickt nach +z, PI/2 nach +x. view = { x, y, z (Blickpunkt am Boden), dist, yaw, pitch } ist immer der sichtbare, bereits geglaettete Stand.
import * as THREE from '../../lib/three.webgpu.js';
import { clamp, lerp, smooth, angleLerp } from '../core/math.js';

export const LIMITS = { near: 12, far: 110, pitchMin: 0.44, pitchMax: 1.36, fovNear: 38, fovFar: 32 };
const DEG = Math.PI / 180, ease = t => t * t * t * (t * (t * 6 - 15) + 10), keep = (rate, dt) => Math.exp(-rate * dt); // keep: Restanteil nach dt, unabhaengig von der Bildrate
const _d = new THREE.Vector3(), _o = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class CameraRig {
  // opts: N (Kartengroesse), heightAt(x,z), topAt(x,z)? (Oberkante der Bebauung, haelt die Kamera aus Tuermen heraus), x, z, dist, yaw
  constructor(camera, { N = 128, heightAt = () => 0, topAt = null, x = N / 2, z = N / 2, dist = 46, yaw = 0.6 } = {}) {
    this.camera = camera; this.N = N; this.heightAt = heightAt; this.topAt = topAt; this.t = { x, z, dist, yaw, tilt: 0 }; this.c = { ...this.t, y: heightAt(x, z), lift: 0 };
    this.view = { x, y: this.c.y, z, dist, yaw, pitch: 0.8 }; this.ride = null; this.target = null; this.anchor = null; this.trauma = 0; this.time = 0; this.glide = 9; this.reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; // reduced: Bewegung reduzieren (kein Beben, Fahrten werden Schnitte), folgt anfangs der Systemeinstellung
    this.moveId = 0;
    camera.userData.view = this.view; this.update(0);
  }

  // Grundneigung: nah flacher (mitten im Leben), fern steiler (Uebersicht)
  _pitch(dist, tilt) { return clamp(lerp(0.64, 1.0, smooth(LIMITS.near, LIMITS.far, dist)) + tilt, LIMITS.pitchMin, LIMITS.pitchMax); }
  // Kartenrand: je weiter weg, desto mehr Abstand haelt der Blickpunkt vom Rand
  _margin(dist) { return Math.min(this.N * 0.42, 1.5 + dist * 0.17); }
  _bound(p, dist) { const m = this._margin(dist); p.x = clamp(p.x, m, this.N - m); p.z = clamp(p.z, m, this.N - m); return p; }
  // Temporary views can return only while they still own the last camera command.
  _free() { this.moveId++; this.ride = null; }

  // dx > 0 = nach rechts im Bild, dz > 0 = nach vorn (im Bild nach oben), in Kacheln am Boden
  pan(dx, dz) {
    if (!dx && !dz) return; this._free(); this.target = null; this.anchor = null; const s = Math.sin(this.c.yaw), c = Math.cos(this.c.yaw);
    this.t.x += -c * dx + s * dz; this.t.z += s * dx + c * dz; this._bound(this.t, this.t.dist);
  }
  // Ziehen und Trackpad: Verschiebung in Bildpunkten, der Boden klebt am Zeiger
  panPx(px, py) { const [, h] = this._size(), k = 2 * this.c.dist * Math.tan(this.camera.fov * DEG / 2) / h; this.pan(-px * k, py * k / Math.max(0.35, Math.sin(this.view.pitch))); }
  // f < 1 = naeher heran. px, py = Zeiger in CSS-Bildpunkten der Leinwand; der Bodenpunkt darunter bleibt stehen
  zoomAt(f, px, py) {
    if (!(f > 0)) return; this._free(); const old = this.t.dist, d = clamp(old * f, LIMITS.near, LIMITS.far); if (d === old) return;
    if (px === undefined || this.target) { this.t.dist = d; this.anchor = null; return; }
    if (!this.anchor || Math.hypot(px - this.anchor.px, py - this.anchor.py) > 1.5) { const g = this.ground(px, py); this.anchor = g.hit && Math.hypot(g.x - this.c.x, g.z - this.c.z) < this.c.dist * 2.2 ? { px, py, x: g.x, y: g.y, z: g.z } : null; }
    if (this.anchor) { const k = d / old; this.t.x = this.anchor.x + (this.t.x - this.anchor.x) * k; this.t.z = this.anchor.z + (this.t.z - this.anchor.z) * k; }
    this.t.dist = d; this._bound(this.t, d);
  }
  rotate(da) { this._free(); this.anchor = null; this.t.yaw += da; }
  tilt(da) { this._free(); this.anchor = null; const b = this._pitch(this.t.dist, 0), p = clamp(b + this.t.tilt + da, LIMITS.pitchMin, LIMITS.pitchMax); this.t.tilt = p - b; }
  // Sanfte Fahrt. Bei weiten Wegen hebt die Kamera unterwegs ab, damit man sieht, wohin es geht
  goto(x, z, { dist = this.t.dist, yaw = null, tilt = this.t.tilt, secs = null } = {}) {
    this._free(); this.target = null; this.anchor = null; const a = { ...this.c, tilt: this.t.tilt }, b = this._bound({ x, z }, dist = clamp(dist, LIMITS.near, LIMITS.far)), way = Math.hypot(b.x - a.x, b.z - a.z);
    b.dist = dist; b.yaw = yaw ?? this.t.yaw; b.tilt = tilt; const dy = Math.abs(angleLerp(a.yaw, b.yaw, 1) - a.yaw);
    secs ??= clamp(0.45 + way / 75 + Math.abs(Math.log(b.dist / a.dist)) * 0.35 + dy * 0.25, 0.5, 2.4); if (this.reduced || secs <= 0) { Object.assign(this.t, b); Object.assign(this.c, b, { y: this._floor(b.x, b.z, b.dist) }); this.ride = null; return; }
    this.ride = { a, b, t: 0, secs, hop: Math.max(0, Math.min(LIMITS.far * 1.05, way * 0.62) - Math.max(a.dist, b.dist)) };
  }
  // fn liefert { x, z } des Ziels oder null, wenn es verschwunden ist. Verschieben von Hand beendet das Verfolgen
  follow(fn) { this._free(); this.target = fn || null; this.anchor = null; }
  // Erschuetterung 0..1, mit Ort nimmt sie mit der Entfernung ab
  shake(a, x, z) { if (this.reduced) return; if (x !== undefined) a *= 1 - smooth(this.c.dist * 0.5, this.c.dist * 2.2, Math.hypot(x - this.c.x, z - this.c.z)); this.trauma = Math.min(1, this.trauma + a); }

  // Gelaendehoehe unter dem Blickpunkt, geglaettet ueber eine kleine Flaeche: keine Huepfer ueber Boeschungen
  _floor(x, z, dist) { const r = 0.8 + dist * 0.045, h = this.heightAt, n = this.N, f = (a, b) => h(clamp(a, 0, n), clamp(b, 0, n)); return Math.max(-0.4, (f(x, z) * 2 + f(x - r, z) + f(x + r, z) + f(x, z - r) + f(x, z + r)) / 6); }
  _size() { return this.camera.userData.px || [globalThis.innerWidth || 1280, globalThis.innerHeight || 720]; }

  update(dt) {
    dt = Math.min(dt, 0.1); this.time += dt; const t = this.t, c = this.c;
    if (this.target) { const p = this.target(); if (p) { t.x = p.x; t.z = p.z; this._bound(t, t.dist); } else this.target = null; }
    if (this.ride) {
      const r = this.ride; r.t = Math.min(1, r.t + dt / r.secs); const k = ease(r.t), { a, b } = r; c.x = lerp(a.x, b.x, k); c.z = lerp(a.z, b.z, k); c.yaw = angleLerp(a.yaw, b.yaw, k);
      c.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), k)) + r.hop * Math.sin(Math.PI * k) ** 2; c.tilt = lerp(a.tilt, b.tilt, k); Object.assign(t, { x: c.x, z: c.z, dist: clamp(c.dist, LIMITS.near, LIMITS.far), yaw: c.yaw, tilt: c.tilt }); if (r.t >= 1) { Object.assign(t, b); t.yaw = c.yaw; this.ride = null; }
    } else {
      const m = 1 - keep(this.glide, dt), q = 1 - keep(this.glide * 1.15, dt); c.x += (t.x - c.x) * m; c.z += (t.z - c.z) * m; c.dist += (t.dist - c.dist) * m; c.yaw += (t.yaw - c.yaw) * q; c.tilt += (t.tilt - c.tilt) * q;
    }
    c.y += (this._floor(c.x, c.z, c.dist) - c.y) * (dt ? 1 - keep(5, dt) : 1); this._place(dt);
    if (this.anchor && !this.ride) { // Bodenpunkt unter dem Zeiger festhalten, auch wenn sich Neigung und Blickfeld mitaendern
      const a = this.anchor, h = this._plane(a.px, a.py, a.y); if (h) { const ex = a.x - h.x, ez = a.z - h.z, b = this._bound({ x: c.x + ex, z: c.z + ez }, c.dist); c.x = b.x; c.z = b.z; this._place(null); }
      if (Math.abs(t.dist - c.dist) < 0.002 * t.dist) { t.x = c.x; t.z = c.z; this.anchor = null; }
    }
    if (this.trauma > 0) this._quake(dt); this.nach?.(dt); // Rückweg aus der Folgekamera (folge-kamera.js)
  }

  // Kamera aus dem geglaetteten Stand setzen (dt 0 = ohne Uebergang)
  _place(dt) {
    const c = this.c, cam = this.camera, v = this.view; let p = this._pitch(c.dist, c.tilt); const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), n = this.N;
    // Freie Sicht: entlang des Strahls darf kein Huegel (und unter der Kamera kein Turm) hoeher liegen
    let need = 0; for (const [k, gap] of [[1, 2.2], [0.8, 1.6], [0.6, 1.1], [0.4, 0.7], [0.22, 0.35]]) {
      const l = Math.cos(p) * c.dist * k, x = c.x - sy * l, z = c.z - cy * l; if (x < -8 || z < -8 || x > n + 8 || z > n + 8) continue;
      let h = this.heightAt(clamp(x, 0, n), clamp(z, 0, n)); if (k > 0.7 && this.topAt) h = Math.max(h, this.topAt(x, z)); need = Math.max(need, (h + gap - c.y - Math.sin(p) * c.dist * k) / k);
    }
    if (dt !== null) c.lift = lerp(c.lift, need, dt ? 1 - keep(need > c.lift ? 14 : 3, dt) : 1); // schnell hoch, langsam zurueck; null = zweites Setzen im selben Bild
    const y = Math.max(c.y + Math.sin(p) * c.dist + c.lift, this.heightAt(clamp(c.x - sy * Math.cos(p) * c.dist, 0, n), clamp(c.z - cy * Math.cos(p) * c.dist, 0, n)) + 1), l = Math.cos(p) * c.dist; if (c.lift > 0.01) p = Math.atan2(y - c.y, l);
    cam.position.set(c.x - sy * l, y, c.z - cy * l); _e.set(-p, c.yaw + Math.PI, 0); cam.quaternion.setFromEuler(_e);
    const f = lerp(LIMITS.fovNear, LIMITS.fovFar, smooth(LIMITS.near, 60, c.dist)), near = clamp(c.dist * 0.05, 0.5, 5); if (Math.abs(f - cam.fov) > 1e-4 || Math.abs(near - cam.near) > 0.01) { cam.fov = f; cam.near = near; cam.updateProjectionMatrix(); }
    v.x = c.x; v.y = c.y; v.z = c.z; v.dist = c.dist; v.yaw = c.yaw; v.tilt = c.tilt; v.pitch = p; cam.updateMatrixWorld();
  }
  _quake(dt) {
    const a = this.trauma ** 2, s = this.time * 27, w = (i, k) => Math.sin(s * k + i * 2.1) * 0.6 + Math.sin(s * k * 1.83 + i * 5.3) * 0.4, m = a * this.c.dist * 0.007, cam = this.camera;
    cam.position.x += w(1, 1) * m; cam.position.y += Math.abs(w(2, 1.1)) * m; cam.position.z += w(3, 0.93) * m; _e.setFromQuaternion(cam.quaternion); _e.z += w(4, 0.8) * a * 0.014; _e.x += w(5, 1.05) * a * 0.006; cam.quaternion.setFromEuler(_e); cam.updateMatrixWorld();
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
  }

  _ray(px, py) { const [w, h] = this._size(), c = this.camera, k = Math.tan(c.fov * DEG / 2); _o.copy(c.position); return _d.set((px / w * 2 - 1) * k * c.aspect, (1 - py / h * 2) * k, -1).applyQuaternion(c.quaternion).normalize(); }
  _plane(px, py, y) { const d = this._ray(px, py); if (d.y > -0.02) return null; const l = (y - _o.y) / d.y; return { x: _o.x + d.x * l, z: _o.z + d.z * l }; }
  // Bildpunkt -> Gelaende. hit = false, wenn der Zeiger in den Himmel oder ueber den Kartenrand zeigt (dann der naechste sinnvolle Punkt)
  ground(px, py) {
    const d = this._ray(px, py), n = this.N, H = (x, z) => this.heightAt(clamp(x, 0, n), clamp(z, 0, n)), max = this.c.dist * 6 + 60, at = l => ({ x: _o.x + d.x * l, y: _o.y + d.y * l, z: _o.z + d.z * l });
    let a = 0, b = -1, l = Math.max(0.5, (_o.y - 40) / Math.max(0.05, -d.y)); // ueber 40 Einheiten gibt es kein Gelaende: dort nicht suchen
    for (let i = 0; i < 160 && l < max; i++) { const p = at(l), gap = p.y - H(p.x, p.z); if (gap <= 0) { b = l; break; } a = l; l += Math.max(0.12, gap * 0.45); } // Schrittweite nach Abstand zum Boden
    if (b < 0) { const p = d.y < -0.02 ? this._plane(px, py, 0) : at(max * 0.5), x = clamp(p.x, 0, n), z = clamp(p.z, 0, n); return { x, y: H(x, z), z, hit: false }; }
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2, p = at(m); if (p.y > H(p.x, p.z)) a = m; else b = m; }
    const p = at(b), x = clamp(p.x, 0, n), z = clamp(p.z, 0, n); return { x, y: H(x, z), z, hit: p.x === x && p.z === z };
  }
}
