// Kamera des Fechtbodens: kreist um einen Punkt auf Brusthoehe, faehrt bis auf Armlaenge heran und bleibt immer ueber dem Boden.
// Gleiche Schnittstelle wie CameraRig (js/render/camera.js), soweit die Buehne sie braucht: update, view, ground, shake, rotate, goto.
import * as THREE from '../../lib/three.webgpu.js';
import { clamp, lerp, angleLerp } from '../core/math.js';

const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _d = new THREE.Vector3(), rest = (k, dt) => Math.exp(-k * dt), weich = t => t * t * t * (t * (t * 6 - 15) + 10);
export const NAH = 1.5, WEIT = 34;
export class FechtKamera {
  // heightAt(x, z) Bodenhoehe, topAt(x, z) Oberkante der Bebauung (haelt die Kamera aus Tuermen heraus)
  constructor(camera, { heightAt = () => 0, topAt = null, x = 0, z = 0, y = 0.55, dist = 5, yaw = Math.PI, pitch = 0.22, fov = 34 } = {}) {
    this.camera = camera; this.heightAt = heightAt; this.topAt = topAt; this.t = { x, z, y, dist, yaw, pitch, fov }; this.c = { ...this.t }; this.view = { x, y: 0, z, dist, yaw, pitch }; this.fahrt = null; this.ziel = null; this.beben = 0; this.uhr = 0; this.zaeh = 8; this.reduced = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; this.nah = NAH; this.weit = WEIT; this.echt = undefined; this.eigen = 1; this.rand = { x: 0, y: 0 }; this.soll = { x: 0, y: 0 };
  }
  an() { this.camera.userData.view = this.view; this.update(0); }
  rotate(da) { this.fahrt = null; this.t.yaw += da; }
  tilt(da) { this.fahrt = null; this.t.pitch = clamp(this.t.pitch + da, -0.08, 1.35); }
  zoom(f) { this.fahrt = null; this.t.dist = clamp(this.t.dist * f, this.nah, this.weit); this.eigen = clamp(this.eigen * f, 0.4, 2.5); } // eigen: gilt, wenn eine Verfolgung den Abstand vorgibt
  // Freies Feld des Bildes { l, o, r, u } in Pixeln: Der Blickpunkt rueckt in seine Mitte, die Perspektive bleibt gerade
  feld(f) { const w = innerWidth, h = innerHeight; this.soll.x = f ? (f.l - f.r) / w : 0; this.soll.y = f ? (f.u - f.o) / h : 0; }
  zoomAt(f) { this.zoom(f); }
  heb(d) { this.t.y = clamp(this.t.y + d, 0.1, 2.4); }
  // Fahrt zu einem neuen Blick; fehlende Angaben bleiben, wie sie sind
  goto(x, z, { y = this.t.y, dist = this.t.dist, yaw = null, pitch = this.t.pitch, fov = this.t.fov, secs = 0.9 } = {}) {
    this.eigen = 1; const b = { x, z, y, dist: clamp(dist, this.nah, this.weit), yaw: yaw ?? this.t.yaw, pitch, fov }; if (this.reduced || secs <= 0) { Object.assign(this.t, b); Object.assign(this.c, b); this.fahrt = null; return; } this.fahrt = { a: { ...this.c }, b, t: 0, secs };
  }
  // fn liefert { x, z, y?, dist? } oder null
  follow(fn) { this.ziel = fn || null; }
  shake(a, x, z) { if (this.reduced) return; if (x !== undefined) a *= 1 - clamp((Math.hypot(x - this.c.x, z - this.c.z) - 2) / 14, 0, 1); this.beben = Math.min(1, this.beben + a); }
  update(dt) { // echt: wirkliche Zeit seit dem letzten Bild, damit die Kamera in der Zeitlupe nicht mit einschlaeft
    dt = Math.min(this.echt ?? dt, 0.1); this.uhr += dt; const t = this.t, c = this.c; if (this.ziel) { const p = this.ziel(); if (p) { t.x = p.x; t.z = p.z; if (p.y !== undefined) t.y = p.y; if (p.dist !== undefined) t.dist = clamp(p.dist * this.eigen, this.nah, this.weit); if (this.fahrt) { const b = this.fahrt.b; b.x = t.x; b.z = t.z; b.y = t.y; if (p.dist !== undefined) b.dist = t.dist; } } } // eine Fahrt endet dort, wo die Figur dann ist
    { const m = 1 - rest(5, dt), q = this.rand, z = this.soll; q.x += (z.x - q.x) * m; q.y += (z.y - q.y) * m; }
    if (this.fahrt) { const f = this.fahrt; f.t = Math.min(1, f.t + dt / f.secs); const k = weich(f.t), { a, b } = f; for (const q of ['x', 'z', 'y', 'pitch', 'fov']) c[q] = lerp(a[q], b[q], k); c.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), k)); c.yaw = angleLerp(a.yaw, b.yaw, k); Object.assign(t, c); if (f.t >= 1) this.fahrt = null; }
    else { const m = 1 - rest(this.zaeh, dt); for (const q in c) c[q] += (t[q] - c[q]) * m; }
    this._setz(dt); if (this.beben > 0) this._wackeln(dt);
  }
  _setz() {
    const c = this.c, cam = this.camera, v = this.view, g = this.heightAt(c.x, c.z), sy = Math.sin(c.yaw), cy = Math.cos(c.yaw); let p = c.pitch; const l = Math.cos(p) * c.dist, x = c.x - sy * l, z = c.z - cy * l; let y = g + c.y + Math.sin(p) * c.dist;
    const boden = this.heightAt(x, z) + 0.12, oben = this.topAt ? this.topAt(x, z) + 0.5 : -99; y = Math.max(y, boden, oben > y && c.dist > 6 ? oben : -99); cam.position.set(x, y, z); p = Math.atan2(y - g - c.y, l); _e.set(-p, c.yaw + Math.PI, 0); cam.quaternion.setFromEuler(_e);
    if (this.rand.x || this.rand.y) { const k = Math.tan(c.fov * Math.PI / 360) * c.dist, r = -this.rand.x * k * cam.aspect, u = -this.rand.y * k; _d.set(r, u, 0).applyQuaternion(cam.quaternion); cam.position.add(_d); cam.position.y = Math.max(cam.position.y, boden); }
    const near = clamp(c.dist * 0.04, 0.05, 0.6); if (Math.abs(c.fov - cam.fov) > 1e-3 || Math.abs(near - cam.near) > 0.004) { cam.fov = c.fov; cam.near = near; cam.updateProjectionMatrix(); } v.x = c.x; v.y = g; v.z = c.z; v.dist = c.dist; v.yaw = c.yaw; v.pitch = p; cam.updateMatrixWorld();
  }
  _wackeln(dt) { const a = this.beben ** 2, s = this.uhr * 31, w = (i, k) => Math.sin(s * k + i * 2.1) * 0.6 + Math.sin(s * k * 1.83 + i * 5.3) * 0.4, m = a * this.c.dist * 0.012, cam = this.camera; cam.position.x += w(1, 1) * m; cam.position.y += Math.abs(w(2, 1.1)) * m; cam.position.z += w(3, 0.93) * m; _e.setFromQuaternion(cam.quaternion); _e.z += w(4, 0.8) * a * 0.016; cam.quaternion.setFromEuler(_e); cam.updateMatrixWorld(); this.beben = Math.max(0, this.beben - dt * 2.2); }
  // Bildpunkt -> Boden (Ebene auf Hoehe der Fuesse)
  ground(px, py) { const [w, h] = this.camera.userData.px || [innerWidth, innerHeight], c = this.camera, k = Math.tan(c.fov * Math.PI / 360), o = c.position; _d.set((px / w * 2 - 1) * k * c.aspect, (1 - py / h * 2) * k, -1).applyQuaternion(c.quaternion).normalize(); const y = this.view.y, l = _d.y < -0.01 ? (y - o.y) / _d.y : 60; return { x: o.x + _d.x * l, y, z: o.z + _d.z * l, hit: _d.y < -0.01 }; }
}
