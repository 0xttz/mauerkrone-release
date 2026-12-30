// Freie Kamera für den Fotomodus. Tritt als stage.rig an die Stelle der Spielkamera (camera.js) und versteht dieselben Aufrufe, damit Bühne, Klang und Bedienung nichts merken.
//   const k = new FotoKamera(stage, { fenster }); k.an(); … k.aus();   fenster() → { x, y, w, h } des Bildfensters in CSS-Punkten der Leinwand, immer um ihre Mitte
//   k.fass(px, py) merkt sich die Stelle unter dem Zeiger, dann k.dreh(dx, dy), k.schieb(dx, dy); k.fahr(f, px, py), k.schau(dx, dy), k.geh(…), k.scharf(px, py)
// Alles gibt es zweimal: t = wohin, c = geglättet und sichtbar. gier 0 blickt nach +z, neig > 0 nach unten, roll > 0 kippt die Kamera nach links.
// Brennweite in mm Kleinbild, bezogen auf die Bilddiagonale: so wirkt jede Zahl in jedem Format gleich, Hochformat verhält sich wie eine gedrehte Kamera.
import * as THREE from '../../lib/three.webgpu.js';
import { clamp, lerp, smooth, angleLerp } from '../core/math.js';
import { WATER_Y } from '../render/terrain.js';
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';

export const MM = [16, 135], ROLL = 0.79;
const { PI, sin, cos, tan, atan, hypot, max, min, abs, exp, log, floor } = Math, DIAG = 43.27, NAH = 0.4, HOCH = 140, RAND = 8, NEIG = [-1.45, 1.5];
const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _ray = new THREE.Ray();
const offen = b => BLD[b.t]?.walk === 'open' || BLD[b.t]?.flat; // Märkte, Felder, Gärten: da darf man hinein
// Blick, rechts, oben ohne Schräglage
const achsen = o => { const sg = sin(o.gier), cg = cos(o.gier), sn = sin(o.neig), cn = cos(o.neig); return [sg * cn, -sn, cg * cn, -cg, 0, sg, sg * sn, cn, cg * sn]; };
const hinein = (o, A) => { const [fx, fy, fz, rx, , rz, ux, uy, uz] = achsen(o), x = o.x - A.x, y = o.y - A.y, z = o.z - A.z; return [x * rx + z * rz, x * ux + y * uy + z * uz, x * fx + y * fy + z * fz]; };
const heraus = (o, A, [a, b, c]) => { const [fx, fy, fz, rx, , rz, ux, uy, uz] = achsen(o); o.x = A.x + a * rx + b * ux + c * fx; o.y = A.y + b * uy + c * fy; o.z = A.z + a * rz + b * uz + c * fz; };

export class FotoKamera {
  // fein: Schattenkarte in 4096, kostet beim Umschalten einen Ruckler. weit: so weit reichen Schatten bei waagerechtem Blick; wer kurz hält, bekommt sie in der Nähe schärfer
  constructor(stage, { fenster, fein = true, weit = 150 }) {
    this.fein = fein; this.weit = weit; this.stage = stage; this.camera = stage.camera; this.fenster = fenster; this.N = stage.world.N; this.foto = true; /* js/stage.js: gedeckte Türme behalten im Bild ihr Dach */ this.reduced = true; this.wenig = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; this.nach = this.vor = null; this.A = null; this.blitz = null; this.seite = 16 / 9; this.lief = false;
    this.view = { ...stage.rig.view }; this.nahV = { y: 0, dist: 40 };
  }

  // ---------- Antreten und abtreten ----------
  an() {
    const S = this.stage, k = this.camera, E = S.engine, alt = S.rig, v = alt.view; this.alt = alt; this.lief = true;
    this.merk = { ort: k.position.clone(), lage: k.quaternion.clone(), fov: k.fov, near: k.near, view: k.userData.view, lod: S.flora?.lodScale, schatten: E.atmos.sun.shadow.mapSize.x, voll: S.flora?.material?.userData.voll };
    const g = this.fenster(), h = this._px()[1], f = this._mm() / (2 * tan(k.fov * PI / 360) * g.h / h); // Start mit genau dem Bild, das gerade zu sehen ist
    this.t = { x: k.position.x, y: k.position.y, z: k.position.z, gier: v.yaw, neig: v.pitch, roll: 0, f: clamp(f, ...MM) }; this.F = { x: v.x, y: v.y, z: v.z }; this.anfang = { t: { ...this.t }, F: { ...this.F } }; this.c = { ...this.t }; this.fok = null; this.eile = 12;
    if (this.fein && (E.level === 'high' || E.level === 'ultra')) E.atmos.sun.shadow.mapSize.set(4096, 4096); if (this.merk.voll) this.merk.voll.value = 1;
    S.rig = this; k.userData.view = this.nahV; this.update(0);
  }
  // jaeh: Die Bühne wird schon umgebaut, Rig und Blick gehen uns nichts mehr an
  aus(jaeh) {
    if (!this.lief) return; this.lief = false; const S = this.stage, k = this.camera, m = this.merk; S.engine.atmos.sun.shadow.mapSize.set(m.schatten, m.schatten); if (m.voll) m.voll.value = 0; if (S.flora && m.lod !== undefined && !jaeh) { S.flora.lodScale = m.lod; S.flora._dirty = true; } this.nach = this.vor = this.blitz = null;
    if (jaeh || S.rig !== this) return; S.rig = this.alt; k.userData.view = m.view; k.position.copy(m.ort); k.quaternion.copy(m.lage); k.fov = m.fov; k.near = m.near; k.updateProjectionMatrix(); k.updateMatrixWorld();
  }

  // ---------- Was die Bühne sonst noch ruft: im Fotomodus ohne Wirkung ----------
  pan() { } panPx() { } zoomAt() { } rotate() { } tilt() { } goto() { } follow() { } shake() { }
  ground(px, py) { const r = this._strahl(px, py), g = this._boden(r), n = this.N; if (g) return { x: clamp(g.x, 0, n), y: g.y, z: clamp(g.z, 0, n), hit: g.x >= 0 && g.z >= 0 && g.x <= n && g.z <= n }; const v = this.view, x = clamp(v.x, 0, n), z = clamp(v.z, 0, n); return { x, y: this._h(x, z), z, hit: false }; }

  // ---------- Linse ----------
  _px() { return this.camera.userData.px || [innerWidth, innerHeight]; }
  _mm() { return DIAG / hypot(1, this.seite); } // Bildhöhe in mm
  get brennweite() { return this.t.f; } set brennweite(v) { this.t.f = clamp(v, ...MM); }
  get roll() { return this.t.roll; } set roll(v) { this.t.roll = abs(v) < 0.02 ? 0 : clamp(v, -ROLL, ROLL); }
  get fovFenster() { return 2 * atan(this._mm() / (2 * this.c.f)) * 180 / PI; } // Bildwinkel des Fensters, hoch
  get zoom() { return 0.315 / tan(this.fovFenster * PI / 360); } // 1 = so nah wie die Spielkamera bei gleicher Entfernung

  // ---------- Treffen ----------
  _strahl(px, py) { const [W, H] = this._px(), k = this.camera; _ray.origin.copy(k.position); _v.set(px / W * 2 - 1, 1 - py / H * 2, 0.5).applyMatrix4(k.projectionMatrixInverse).applyQuaternion(k.quaternion).normalize(); _ray.direction.copy(_v); return _ray; }
  _boden(r) { const g = this.stage.terrain.raycast(r); return g ? { x: g.x, y: g.y, z: g.z, t: hypot(g.x - r.origin.x, g.y - r.origin.y, g.z - r.origin.z) } : null; }
  _h(x, z) { return this.stage.terrain.heightAt(x, z); }
  // Was liegt unter dem Zeiger? Punkt im Raum, nicht am Boden dahinter: Figuren, Kronen, Mauern und Bauten zählen mit
  treffer(px, py) {
    const S = this.stage, w = S.world, r = this._strahl(px, py), o = r.origin, d = r.direction, N = w.N, g = this._boden(r), punkt = (t, art) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t, t, art }), fein = 2 * tan(this.camera.fov * PI / 360) / this._px()[1]; let best = g ? { ...g, art: 'boden' } : null, weit = best?.t ?? 400;
    const kugel = (x, y, z, R, art) => { const a = x - o.x, b = y - o.y, c = z - o.z, t = a * d.x + b * d.y + c * d.z; if (t < 0.2 || t > weit) return; if (hypot(a - d.x * t, b - d.y * t, c - d.z * t) < max(R, t * fein * 4)) { weit = t; best = punkt(t, art); } };
    // Bauten und Mauern in kleinen Schritten, dann die Kante genau suchen
    const voll = t => { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (x < 0 || z < 0 || x >= N || z >= N) return 0; const i = (z | 0) * N + (x | 0); if (w.wk[i] && y < w.top[i] + 0.35) return 'mauer'; const b = w.occ[i] && w.bld(w.occ[i]); return b && y < b.y + (offen(b) ? 0.5 : (S.buildings.topOf(b) - b.y) * 0.86) && S.buildings.dicht(b, x, y, z) && 'bau'; };
    for (let t = max(0.05, d.y < 0 ? (o.y - 40) / -d.y : 0.05), drin = voll(t); t < min(weit, 260); t += 0.2) { const k = voll(t); if (drin) { drin = k; continue; } if (k) { let a = t - 0.2, b = t; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (voll(m)) b = m; else a = m; } weit = b; best = punkt(b, k); break; } }
    for (const u of S.seen || []) { const m = S.mem.get(u.id); if (!m) continue; const D = UNITS[u.u]; if (D?.engine) kugel(m.x, m.y + 1, m.z, 1.1, 'figur'); else { kugel(m.x, m.y + 0.75, m.z, 0.26, 'figur'); kugel(m.x, m.y + 0.35, m.z, 0.28, 'figur'); } }
    const H = S.flora?.herd; if (H) for (let i = 0; i < H.n; i++) { const D = H.defs[H.def[i]]; if (D?.tree && H.sc[i] > 0.15 && !H.fall[i]) kugel(H.x[i], H.y[i] + D.h * H.sc[i] * 0.6, H.z[i], D.h * H.sc[i] * 0.22, 'baum'); }
    return best || punkt(400, 'himmel');
  }

  // ---------- Bewegen ----------
  fass(px, py) { const T = this.treffer(px, py), k = clamp(this.view.dist, 4, 60) / T.t; this.eile = 12; return this.A = T.art === 'himmel' ? { x: lerp(this.c.x, T.x, k), y: lerp(this.c.y, T.y, k), z: lerp(this.c.z, T.z, k) } : T; } // am Himmel hängt man sich an einen Punkt auf halbem Weg
  dreh(dx, dy) { const A = this.A; if (!A) return; const t = this.t, L = hinein(t, A); t.gier += dx * 0.005; t.neig = clamp(t.neig + dy * 0.005, ...NEIG); heraus(t, A, L); this._frei(t); }
  // Die angefasste Stelle klebt am Zeiger. Waagerecht geschaut hebt und senkt das die Kamera, von oben gleitet sie über das Land
  schieb(dx, dy) {
    const A = this.A; if (!A) return; const t = this.t, [fx, fy, fz, rx, , rz, ux, uy, uz] = achsen(t), tief = max(1, (A.x - t.x) * fx + (A.y - t.y) * fy + (A.z - t.z) * fz), k = 2 * tief * tan(this.camera.fov * PI / 360) / this._px()[1], cr = cos(t.roll), sr = sin(t.roll), a = -(dx * cr + dy * sr) * k, b = -(dx * sr - dy * cr) * k;
    const m = smooth(0.25, 0.6, t.neig), gx = sin(t.gier) * m + ux * (1 - m), gy = uy * (1 - m), gz = cos(t.gier) * m + uz * (1 - m), q = b / max(0.2, gx * ux + gy * uy + gz * uz); t.x += rx * a + gx * q; t.y += gy * q; t.z += rz * a + gz * q; this._frei(t);
  }
  // f < 1 = heran an die Stelle unter dem Zeiger
  fahr(f, px, py) {
    const n = performance.now(), t = this.t; this.eile = 12; if (!this.fahrt || n - this.fahrt.n > 450 || hypot(px - this.fahrt.px, py - this.fahrt.py) > 3) { this.fass(px, py); this.fahrt = { px, py, A: this.A }; } else this.A = this.fahrt.A; this.fahrt.n = n;
    const A = this.A, d = hypot(t.x - A.x, t.y - A.y, t.z - A.z) || 1e-3, neu = max(NAH, f > 1 ? d + max(d, 1.5) * (f - 1) : d * f), k = f < 1 ? min(1, neu / d) : neu / d; t.x = A.x + (t.x - A.x) * k; t.y = A.y + (t.y - A.y) * k; t.z = A.z + (t.z - A.z) * k; this._frei(t);
  }
  schau(dx, dy) { const t = this.t, k = this.camera.fov * PI / 180 / this._px()[1]; this.A = null; this.eile = 12; t.gier += dx * k; t.neig = clamp(t.neig - dy * k, ...NEIG); }
  geh(vor, seit, hoch, dt, schnell) { const t = this.t, h = t.y - max(this._h(t.x, t.z), WATER_Y), v = clamp(0.9 * h, 1.5, 60) * dt * (schnell ? 3 : 1), l = max(1, hypot(vor, seit)), s = sin(t.gier), c = cos(t.gier); this.A = null; this.eile = 12; t.x += (s * vor - c * seit) / l * v; t.z += (c * vor + s * seit) / l * v; t.y += hoch * v * 0.8; this._frei(t); }
  scharf(px, py) { const T = this.treffer(px, py); this.F = { x: T.x, y: T.y, z: T.z }; return T; }
  zurueck() { Object.assign(this.t, this.anfang.t); this.F = { ...this.anfang.F }; this.A = null; this.eile = 4.5; }

  // Nie im Boden, nie im Turm. Fehlt nur wenig bis auf die Mauerkrone, steigt man hinauf, sonst geht es außen herum
  _bau(x, z) { const B = this.stage.buildings, w = this.stage.world, h = B.top(x, z); if (h < -8.9) return -9; const id = w.occ[(z | 0) * w.N + (x | 0)], b = id && w.bld(id); return b && offen(b) ? -9 : h; }
  _frei(o) {
    const N = this.N; o.x = clamp(o.x, -RAND, N + RAND); o.z = clamp(o.z, -RAND, N + RAND); const h = this._bau(o.x, o.z);
    if (h > -8.9 && o.y < h + 0.3) {
      let bx = 0, bz = 0, bd = 1e9; if (h + 0.3 - o.y >= 1.2) { const X = floor(o.x), Z = floor(o.z); for (let r = 1; r < 16 && (r - 1) ** 2 < bd; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (max(abs(i), abs(j)) !== r) continue; const x = clamp(o.x, X + i + 0.15, X + i + 0.85), z = clamp(o.z, Z + j + 0.15, Z + j + 0.85), d = (x - o.x) ** 2 + (z - o.z) ** 2; if (d < bd && this._bau(x, z) + 0.3 <= o.y) { bd = d; bx = x; bz = z; } } }
      if (bd < 1e9) { o.x = bx; o.z = bz; } else o.y = h + 0.3;
    }
    const e = 0.3, H = (x, z) => this._h(x, z), b = max(H(o.x, o.z), H(o.x - e, o.z), H(o.x + e, o.z), H(o.x, o.z - e), H(o.x, o.z + e), WATER_Y); o.y = clamp(o.y, b + 0.12, b + HOCH); return b;
  }
  // Abstand zur nächsten Bebauung im Umkreis von 3
  _luft(o) { const B = this.stage.buildings, X = floor(o.x), Z = floor(o.z); let d = 3; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const h = B.top(X + i + 0.5, Z + j + 0.5); if (h > -8.9) d = min(d, hypot(o.x - clamp(o.x, X + i, X + i + 1), max(0, o.y - h), o.z - clamp(o.z, Z + j, Z + j + 1))); } return d; }

  // ---------- Ein Bild ----------
  update(dt) {
    if (!this.lief) return; dt = min(dt, 0.1); this.vor?.(dt); const t = this.t, c = this.c, k = this.camera, S = this.stage, m = dt ? (this.wenig ? 1 : 1 - exp(-this.eile * dt)) : 1; // Gefallene bleiben liegen, solange die Zeit steht: Ihre Uhr hält die Bühne an (js/stage.js)
    this._frei(t); if (this.A) { const T = hinein(t, this.A), C = hinein(c, this.A); this._winkel(c, t, m); heraus(c, this.A, C.map((v, i) => v + (T[i] - v) * m)); } else { this._winkel(c, t, m); for (const a of ['x', 'y', 'z']) c[a] += (t[a] - c[a]) * m; }
    c.f = exp(lerp(log(c.f), log(t.f), m)); const boden = this._frei(c), hoch = c.y - boden, g = this.fenster(), [, H] = this._px(), [fx, fy, fz] = achsen(c), fw = tan(this.fovFenster * PI / 360), fov = 2 * atan(fw * H / g.h), z = this.zoom;
    k.position.set(c.x, c.y, c.z); _e.set(-c.neig, c.gier + PI, c.roll); k.quaternion.setFromEuler(_e);
    // Schärfe: der Punkt bleibt scharf, die Ebene fährt weich hinterher
    const nah = this._luft(c), F = this.F, weit = max(0.12, (F.x - c.x) * fx + (F.y - c.y) * fy + (F.z - c.z) * fz); this.fok = this.fok && dt && !this.wenig ? exp(lerp(log(this.fok), log(weit), 1 - exp(-10 * dt))) : weit;
    const near = clamp(0.35 * min(hoch, nah, weit / 2), 0.04, hoch > 25 ? 2 : 0.5), fovG = fov * 180 / PI; if (abs(near / k.near - 1) > 0.05 || abs(fovG - k.fov) > 1e-4) { k.near = near; k.fov = fovG; k.updateProjectionMatrix(); } k.updateMatrixWorld(); this.fokus = max(2 * k.near, this.fok);
    // Zwei Sichten: rig.view für Wiese, Wetter, Wasser und Ton nah am Geschehen, nahV für Schatten und Dunst wie im Spiel aus gleicher Höhe
    _ray.origin.copy(k.position); _ray.direction.set(fx, fy, fz); const gt = this._boden(_ray)?.t ?? 400, r = clamp(min(weit, gt), 4, max(26, 1.2 * hoch)), D = r * z, v = this.view; v.x = c.x + fx * D; v.y = c.y + fy * D; v.z = c.z + fz * D; v.dist = r; v.yaw = c.gier; v.pitch = c.neig;
    const n = this.nahV; n.y = min(this._h(v.x, v.z), c.y - 0.2); n.dist = clamp(hoch / 0.7, 12, 160); if (c.neig - fov / 2 < 0.052) n.far = this.weit; else delete n.far;
    const L = S.flora; if (L && this.merk.lod !== undefined) { const q = this.merk.lod * clamp(z, 1, 5); if (abs(q / L.lodScale - 1) > 0.03) { L.lodScale = q; L._dirty = true; } }
    if (this.blitz) this._blitz(dt); this.nach?.(dt);
  }
  _winkel(c, t, m) { c.gier = angleLerp(c.gier, t.gier, m); c.neig += (t.neig - c.neig) * m; c.roll += (t.roll - c.roll) * m; }

  get punktW() { return this.F; }
  // Bildschirmstelle eines Weltpunkts: [px, py, sichtbar]
  wo(x, y, z) { const [W, H] = this._px(), k = this.camera; _v.set(x, y, z).applyMatrix4(k.matrixWorldInverse); if (_v.z > -k.near) return [0, 0, false]; _v.applyMatrix4(k.projectionMatrix); return [(_v.x + 1) * W / 2, (1 - _v.y) * H / 2, abs(_v.x) < 1 && abs(_v.y) < 1]; }
  // Lage des Schärfepunkts im Bildfenster, 0..1, oder null
  punkt() { const [x, y, da] = this.wo(this.F.x, this.F.y, this.F.z), g = this.fenster(), u = (x - g.x) / g.w, v = (y - g.y) / g.h; return da && u > 0 && v > 0 && u < 1 && v < 1 ? [u, v] : null; }

  // ---------- Ein Blitz, der stehen bleibt ----------
  // Er schlägt vor der Kamera ein, ein Fünftel der Bildbreite neben der Mitte, und wird jedes Bild auf denselben Augenblick zurückgestellt
  haltBlitz(an) {
    const W = this.stage.weather; if (!W || !an) { this.blitz = null; if (W) { W.strikes = []; W.flash = 0; W.boltT = 9; W.thunder = []; W.next = 6; } return; }
    const c = this.c, s = (this.blitzN = (this.blitzN || 0) + 1) % 2 ? 1 : -1, a = c.gier - s * 0.4 * atan(tan(this.fovFenster * PI / 360) * this.seite), d = clamp(75 * this.zoom, 60, 120), x = c.x + sin(a) * d, z = c.z + cos(a) * d, alt = W.view; W.view = { ...(alt || this.view), y: this._h(x, z) + 1 }; W.strike(x, z, 1); W.view = alt; this.blitz = { x, z }; this._blitz(0.016);
  }
  _blitz(dt) { const W = this.stage.weather, d = min(dt, 0.1); if (!W) return; W.strikes = [{ t: d - 0.09, p: 1 }]; W.boltP = 1.6; W.boltT = 0.04 - d; W.thunder = []; W.next = 9; }
}
