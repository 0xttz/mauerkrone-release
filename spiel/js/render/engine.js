// Grafikmaschine: Renderer, Licht, Schattenbereich, Nachbearbeitung, Aufloesung nach Leistung, Fotos, Geraeteverlust.
//   const engine = await Engine.create(canvas, { quality: 'high' });
//   jedes requestAnimationFrame: if (engine.due(t)) { atmos.set(stunde, { overcast }) -> rig.update(dt) -> weather.update(dt, rig.view) -> engine.render(dt) }
import * as THREE from '../../lib/three.webgpu.js';
import { Atmosphere, U } from './atmos.js';
import { Post, G } from './post.js';
import { Takt } from './takt.js';
import { sparsam } from './hochladen.js';
import { clamp, lerp, smooth } from '../core/math.js';

export const LEVELS = ['low', 'medium', 'high', 'ultra'];
// ratio = Obergrenze fuer das Pixelverhaeltnis, ao = Proben (0 = aus), every = Schattenkarte nur jedes n-te Bild, dense = Dichte von Wetter und Bewuchs
export const QUALITY = {
  low: { ratio: 1, samples: 0, fxaa: true, ao: 0, bloom: false, shadow: 1024, every: 2, dense: 0.35 },
  medium: { ratio: 1.5, samples: 4, fxaa: false, ao: 0, bloom: true, shadow: 2048, every: 1, dense: 0.65 },
  high: { ratio: 2, samples: 4, fxaa: false, ao: 12, bloom: true, shadow: 2048, every: 1, dense: 1 },
  ultra: { ratio: 3, samples: 4, fxaa: false, ao: 24, bloom: true, shadow: 4096, every: 1, dense: 1.3 },
};
export class EngineError extends Error { constructor(code, text, cause) { super(text); this.name = 'EngineError'; this.code = code; this.cause = cause; } }

// Regelt das Pixelverhaeltnis nach geglaetteter Bilddauer. Reine Rechnung, ohne Browser pruefbar (Attrappe einer Grafikkarte in js/dev/maschine.js).
// Geglaettet wird ueber die letzten 90 Bilder ohne die langsamsten 8 %: einzelne Ruckler aendern nichts. Hoechstens eine Aenderung je 2 s.
// Wirkungslose Schritte nach unten (Rechenlast der Simulation, oder es reicht auch klein nicht fuer mehr Bilder) werden nach vier Sekunden zurueckgenommen: lieber gleich viele Bilder scharf als weich. Gescheiterte Schritte nach oben werden mit wachsender Pause gemerkt.
// target = erlaubte Zeit je Bild. Die Maschine setzt sie nach dem Bildtakt (takt.js): 16,7 ms bei 60 Hz, 20 ms bei 50 Bildern auf einem 100-Hz-Bildschirm
export class Governor {
  constructor({ min = 0.75, max = 2, start = max, target = 1000 / 60 } = {}) { this.target = target; this.limits(min, max); this.ratio = clamp(start, this.min, this.max); this.ms = target; this.buf = new Float32Array(90); this.reset(0); this.up = 0; this.pause = 10000; this.hold = this.eng = this.g0 = this.g1 = this.m0 = 0; this.quiet = 60000; this.vain = 0; this.trial = null; }
  limits(min, max) { this.max = max; this.min = Math.min(min, max); this.ratio = clamp(this.ratio ?? max, this.min, this.max); }
  reset(now, skip = 6) { this.t = now; this.n = 0; this.skip = skip; }
  _to(r, now) { r = clamp(Math.round(r * 50) / 50, this.min, this.max); if (Math.abs(r - this.ratio) < 0.015) return null; this.ratio = r; this.reset(now); return r; }
  _measure() { this.seen = true; const k = Math.min(this.n, 90), tmp = this._tmp ||= new Float32Array(90), a = tmp.subarray(0, k); a.set(this.buf.subarray(0, k)); a.sort(); const m = Math.max(1, Math.floor(k * 0.92)); let s = 0; for (let i = 0; i < m; i++) s += a[i]; this.ms = s / m; }
  // Nach einem vergeblichen Versuch: Lohnt es sich jetzt? g0 und g1 = Grafikzeit damals voll und klein gerechnet, daraus folgt, was klein heute kosten wuerde. Sonst erst, wenn die Bilder laenger dauern als damals (m0), etwa weil die Karte warm wird. Lag es damals nicht an der Karte (g1 klein), genuegt jede deutliche Aenderung
  _lohnt(gpu, now) {
    const T = this.target, m = this.ms / this.m0, karte = this.g1 > T * 0.9; if (!gpu || !this.g1) return false; if (karte && gpu * this.g1 / this.g0 < T * 0.98) return true;
    return now - this.t > 15000 && (m > 1.12 || (!karte && (m < 0.88 || gpu > this.g0 * 1.25)));
  }
  // raw = Abstand zum vorigen Bild, gpu = gemessene Grafikzeit (0 = unbekannt), cpu = Rechenzeit des Zeichnens, act = darf regeln. Liefert das neue Verhaeltnis oder null.
  feed(raw, now, gpu = 0, cpu = 0, act = true) {
    if (!(raw > 0) || raw > 400) { this.reset(now, 12); return null; } // Reiterwechsel oder Haltepunkt
    if (this.skip > 0) { this.skip--; return null; }
    this.buf[this.n++ % 90] = raw; if (this.n % 12 === 0) this._measure();
    if (!act || now - this.t < 2000 || this.n < 24 || this.n % 12) return null;
    const T = this.target, ms = this.ms, own = gpu ? gpu > Math.max(T * 0.68, ms * 0.42) : cpu < ms * 0.7; // own = die Grafikkarte ist der Engpass
    if (ms > T * 1.09) {
      this.eng = now; if (this.trial === 'up') { this.trial = null; if (ms > this.was * 1.03) { this.pause = Math.min(this.pause * 2, 240000); this.up = now + this.pause; return this._to(this.last, now); } } // Versuch nach oben gescheitert
      if (this.trial === 'down') { this.vain = ms > this.was * 0.97 ? this.vain + 1 : 0; if (this.vain >= 2) { this.vain = 0; this.trial = null; this.g1 = gpu; this.hold = now + this.quiet; this.quiet = Math.min(this.quiet * 3, 900000); return this._to(this.origin, now); } } // Hat der letzte Schritt geholfen? Zweimal nein heisst: zurueck, und eine Weile nicht wieder versuchen
      if (own && (now >= this.hold || this._lohnt(gpu, now)) && this.ratio > this.min + 0.01) {
        if (this.trial !== 'down') { this.origin = this.ratio; this.vain = 0; this.g0 = gpu; this.m0 = ms; } this.trial = 'down'; this.was = ms; this.up = Math.max(this.up, now + 6000);
        return this._to(this.ratio * clamp(Math.sqrt(T * 0.95 / (gpu ? Math.min(ms, gpu * 1.15) : ms)), 0.75, 0.95), now);
      }
      if (this.trial === 'down' && this.vain) { this.reset(now, 0); return null; } // weiter hinunter geht es nicht: noch einmal messen, ob der letzte Schritt vergebens war
      this.trial = null; if (own || !gpu) return null; // sonst bremst etwas anderes, und die Karte hat Luft: Dann darf die Schaerfe trotzdem steigen
    } else {
      if (this.trial === 'up' && now - this.t > 5000) { this.trial = null; this.pause = Math.max(10000, this.pause / 2); }
      if (this.trial === 'down') this.trial = null; if (this.hold && now - this.eng > 15000) { this.hold = 0; this.quiet = 60000; } // eine Viertelminute lang ging es: neue Lage, neuer Versuch
    }
    if (this.ratio < this.max && now > this.up && !this.trial) { // mit Messwert vorausrechnen, ohne nach ruhigen 5 s vorsichtig probieren
      const want = gpu ? this.ratio * Math.min(1.3, Math.sqrt(T * 0.78 / gpu)) : now - this.t > 5000 ? this.ratio * 1.08 : 0;
      if (want > this.ratio * 1.03) { this.last = this.ratio; this.was = ms; this.trial = 'up'; return this._to(want, now); }
    }
    return null;
  }
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color(), ICE = new THREE.Color('#c9d8ff'), _shP = new Float64Array(8), _SH_CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

export class Engine {
  // quality: low|medium|high|ultra · auto: dynamische Aufloesung · backend: 'auto' | 'webgl2' (erzwingt den Rueckfall)
  static async create(canvas, opts = {}) { const e = new Engine(canvas, opts); await e._start(); return e; }

  constructor(canvas, { quality = 'high', auto = true, backend = 'auto', exposure = 1.35 } = {}) {
    this.canvas = canvas; this.opt = { backend, exposure }; this.auto = auto; this.quality = LEVELS.includes(quality) ? quality : 'high'; this.level = this.quality;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(35, 1.6, 0.5, 2000); this.camera.position.set(0, 40, -40); this.camera.lookAt(0, 0, 0);
    this.atmos = new Atmosphere(this.scene, { shadowSize: QUALITY[this.quality].shadow }); this.scene.userData.engine = this; // Wetter findet so Licht und Stufe
    this.stats = { fps: 0, ms: 0, scale: 1, calls: 0, tris: 0, backend: '-', passes: 0, gpu: 0, cpu: 0, w: 0, h: 0, hz: 60, takt: 1, quality: this.quality }; // hz = Bildschirm, takt = jedes wievielte Bildschirmbild gezeichnet wird
    this.lost = false; this.photoMode = false; this.dof = { focus: null, aperture: 0.5 }; this.maxFps = 0; this.takt = new Takt(); this._ziel = this.takt.ziel; this.range = 0; this.frame = 0; this.losses = 0;
    this.onLost = this.onRestore = this.onError = null; // Rueckrufe: Geraet verloren / wieder da / endgueltiger Fehler
    this._watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (this.renderer) this.resize(); }); // Fenster gezogen, Vollbild, Seitenleiste: die Maschine merkt es selbst
  }

  // auto = false: feste volle Aufloesung der Stufe. Auch mitten im Spiel umschaltbar, wirkt mit dem naechsten Bild
  get auto() { return this._auto; }
  set auto(v) { this._auto = !!v; if (!v && this.gov) this._full = true; }

  // ---- Start und Neustart nach Geraeteverlust ----
  async _start() {
    const gl2 = this.backend === 'webgl2' || this.opt.backend === 'webgl2', r = new THREE.WebGPURenderer({ canvas: this.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', forceWebGL: gl2 });
    let timeout;
    try {
      // A stalled adapter request must not block all remaining recovery attempts.
      if (this.lost) await Promise.race([r.init(), new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('GPU initialization timed out')), 5000);
      })]);
      else await r.init();
    } catch (e) {
      r.dispose().catch(() => {}); // three waits for pending initialization before releasing the device
      const web = typeof navigator !== 'undefined' && !!navigator.gpu;
      throw new EngineError('keine-grafik', 'Dieser Browser stellt keine 3D-Grafik bereit. ' + (web ? 'WebGPU ist vorhanden, liefert aber kein Grafikgerät.' : 'WebGPU und WebGL 2 fehlen oder sind abgeschaltet.') + ' Bitte Browser aktualisieren und Hardwarebeschleunigung einschalten.', e);
    } finally { clearTimeout(timeout); }
    if (this._disposed) { await r.dispose(); return; }
    sparsam(r); r.toneMapping = THREE.AgXToneMapping; r.toneMappingExposure = this.opt.exposure; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.frameAutoUpdate = false; r.setClearColor(0x0b1020, 1);
    this.renderer = r; this.backend = r.backend.isWebGPUBackend ? 'webgpu' : 'webgl2'; this.stats.backend = this.backend; this.compat = r.backend.compatibilityMode === true; // Sparprofil ohne MSAA
    r.onDeviceLost = info => { r._isDeviceLost = true; if (this.renderer === r && !this.lost) this._recover(info); };
    // r188 omits 'destroyed' from onDeviceLost. WebKit can also report it for an unexpected loss.
    r.backend.device?.lost.then(info => {
      if (info.reason === 'destroyed') r.onDeviceLost({ api: 'WebGPU', reason: info.reason, message: info.message, originalEvent: info });
    });
    this._timer = r.backend.hasTimestamp ? new THREE.GPUTimer(r) : null; this._timing = false; this.gpu = 0;
    this._level(); this.resize(true); this._last = 0; this._watch?.observe(this.canvas);
  }
  async _recover(info) {
    this.lost = true; this.losses++; this.onLost?.(info);
    const gl = this.backend === 'webgl2' && this.canvas.getContext('webgl2');
    // Release GL handles before restoration. They are invalid in the restored context.
    this._release();
    if (gl && gl.isContextLost()) await new Promise(resolve => {
      const done = () => { clearTimeout(timeout); this.canvas.removeEventListener('webglcontextrestored', done); resolve(); };
      const timeout = setTimeout(done, 8000);
      this.canvas.addEventListener('webglcontextrestored', done);
    });
    if (this.losses > 1 && this.quality !== 'low') this.quality = LEVELS[LEVELS.indexOf(this.quality) - 1]; // mehrfacher Verlust: meist Speichernot, also sparsamer
    for (let i = 0; i < 4; i++) {
      await new Promise(ok => setTimeout(ok, 200 + i * i * 900));
      if (this._disposed) return;
      if (gl && gl.isContextLost()) continue;
      try { await this._start(); } catch (e) { this._release(); info = e; continue; }
      if (this._disposed) return;
      if (this.renderer._isDeviceLost) { this._release(); continue; }
      this.lost = false; this.onRestore?.(this.backend); return;
    }
    this.onError?.(new EngineError('geraet-verloren', 'Die Grafikkarte antwortet nicht mehr. Bitte die Seite neu laden, der Spielstand bleibt erhalten.', info));
  }

  // ---- Qualitaetsstufe und Groesse ----
  setQuality(q) { if (!LEVELS.includes(q)) return this.level; this.quality = q; if (!this.lost) { this._level(); this.resize(true); } return this.level; }
  _level() {
    const i = LEVELS.indexOf(this.quality); this.level = this.backend === 'webgl2' ? LEVELS[Math.min(1, Math.max(0, i - 1))] : this.quality; // Rueckfall: eine Stufe sparsamer, hoechstens mittel
    const q = this.q = { ...QUALITY[this.level] }; if (this.compat) { q.samples = 0; q.fxaa = true; q.ao = 0; }
    this.stats.quality = this.level; this.atmos.sun.shadow.mapSize.set(q.shadow, q.shadow); this.atmos.sun.shadow.autoUpdate = q.every === 1;
    if (this.post) this.post.set(q); else this.post = new Post(this.renderer, this.scene, this.camera, q);
  }
  // Groesse der Leinwand uebernehmen. Umgestellt wird erst im naechsten render(), direkt vor dem Zeichnen: so gibt es nie ein leeres Bild.
  resize(now = false) {
    const c = this.canvas, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight, dpr = globalThis.devicePixelRatio || 1; if (!now && w === this.w && h === this.h && dpr === this._dpr) return;
    this.w = Math.max(1, w); this.h = Math.max(1, h); this._dpr = dpr; this.base = Math.min(dpr, this.q.ratio); this.camera.aspect = this.w / this.h; this.camera.updateProjectionMatrix(); this.camera.userData.px = [this.w, this.h];
    const top = Math.max(0.75, this.base), min = this._unten(top); if (!this.gov) this.gov = new Governor({ min, max: top, start: this.auto ? Math.min(top, Math.sqrt(5.3e6 / (this.w * this.h))) : top }); else { const full = this.gov.ratio >= this.gov.max; this.gov.limits(min, top); if (full) this.gov.ratio = this.gov.max; this.gov.reset(performance.now()); }
    this._size = true; if (now) this._applySize();
  }
  // Untergrenze der dynamischen Aufloesung. Bei high/ultra und top >= 1,5 bis auf 62 % (mind. 1,0) bzw. ueber die Bildpunktzahl gedeckelt
  _unten(top) { return LEVELS.indexOf(this.level) >= 2 && top >= 1.5 ? Math.max(1.0, Math.min(top * 0.62, Math.sqrt(3.1e6 / (this.w * this.h)))) : 0.75; }
  _applySize() { this._size = false; const top = Math.max(0.75, this.base); this.renderer.setPixelRatio(top); this.renderer.setSize(this.w, this.h, false); this.top = top; this.setRatio(this.gov.ratio); }
  setRatio(r) { this.gov.ratio = r; this.post.setScale(r / this.top); this.stats.scale = +r.toFixed(2); this.stats.w = Math.round(this.w * r); this.stats.h = Math.round(this.h * r); }

  // ---- Schattenbereich: Bodenabdruck des Bildes. Waechst sofort, schrumpft traege, damit Schatten beim Zoomen nicht pumpen ----
  _shadow() {
    const c = this.camera, v = c.userData.view, y = v?.y ?? 0, t = Math.tan(c.fov * Math.PI / 360), o = c.position; _f.set(0, 0, -1).applyQuaternion(c.quaternion);
    const dist = this.dist = v?.dist ?? clamp((o.y - y) / Math.max(0.12, -_f.y), 6, 160), far = v?.far ?? dist * 2.1 + 8; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const P = _shP;
    for (let i = 0; i < 4; i++) { const sc = _SH_CORNERS[i]; _v.set(sc[0] * t * c.aspect, sc[1] * t, -1).applyQuaternion(c.quaternion); const l = _v.y < -0.01 ? Math.min((o.y - y) / -_v.y, far / _v.length()) : far / _v.length(), x = o.x + _v.x * l, z = o.z + _v.z * l; P[i * 2] = x; P[i * 2 + 1] = z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; let need = 0; for (let i = 0; i < 8; i += 2) need = Math.max(need, Math.hypot(P[i] - cx, P[i + 1] - cz)); need = clamp(need + 3, 15, 132);
    if (need > this.range || need < this.range - 10) this.range = Math.ceil(need / 6) * 6; return _v.set(cx, y, cz);
  }

  // ---- Ein Bild ----
  render(dt = 1 / 60) {
    if (this.lost) return; const now = performance.now(), raw = this._last ? now - this._last : 0; this._last = now; this.frame++;
    if (globalThis.devicePixelRatio !== this._dpr) { this.resize(); this.takt.neu(); } if (this._size) this._applySize(); // anderer Bildschirm: auch der Bildtakt misst neu
    const T = this.takt, ziel = T.ziel; if (Math.abs(ziel - this._ziel) > this._ziel * 0.04) this.gov.reset(now); this._ziel = this.gov.target = ziel; // Takt gewechselt: die alten Bildabstaende sagen nichts mehr
    const r = this.gov.feed(raw, now, this.gpu, this.stats.cpu, this.auto); if (r) this.setRatio(r); if (this._full) { this._full = false; this.setRatio(this.gov.max); }
    const timer = !this._timing && this.frame % 6 === 0 ? this._timer : null;
    timer?.begin();
    this._draw(dt);
    if (timer) {
      this._timing = true;
      timer.end().then(t => {
        if (timer !== this._timer) return;
        this._timing = false;
        if (t?.delta > 0) this.gpu = this.gpu ? lerp(this.gpu, t.delta, 0.25) : t.delta;
      }, () => { if (timer === this._timer) this._timer = null; });
    }
    const s = this.stats, i = this.renderer.info.render, cpu = performance.now() - now; s.cpu = +lerp(s.cpu, cpu, 0.1).toFixed(2); s.gpu = +this.gpu.toFixed(2); if (raw > 400 && raw < 5000) s.ms = +raw.toFixed(1); else if (this.gov.seen) s.ms = +this.gov.ms.toFixed(1); s.fps = s.ms ? Math.round(1000 / Math.max(1, s.ms)) : 0; // 0 = noch nicht gemessen
    s.calls = i.drawCalls; s.tris = i.triangles; s.passes = i.frameCalls; s.hz = T.hz; s.takt = T.k;
  }
  _draw(dt, opt) {
    const a = this.atmos, c = this.camera, w = this.scene.userData.weather, sh = a.sun.shadow; c.updateMatrixWorld();
    if (w && Math.abs(w.overcast - a.overcast) > 0.004) a.set(a.hour, { overcast: w.overcast }); // Bewoelkung folgt dem Wetter
    const focus = this._shadow(); a.update(dt, focus, this.range); if (!sh.autoUpdate) sh.needsUpdate = this.frame % this.q.every === 0;
    // Voruebergehende Anpassungen: Dunst skaliert mit dem Kameraabstand (aus der Hoehe bleibt die Karte klar), Blitz hebt Himmels- und Mondlicht
    const den = U.fogDen.value, hi = a.hemi.intensity, si = a.sun.intensity, fl = w?.flash || 0; U.fogDen.value = den * clamp((46 / this.dist) ** 1.6, 0.2, 1.1) * (1 + (w?.fog || 0) * 3.8); G.flash.value = fl * 0.20; _c1.copy(a.hemi.color); _c2.copy(U.fogCol.value); _c3.copy(a.sun.color);
    if (fl > 0.003) { a.hemi.intensity += fl * 1.1; a.hemi.color.lerp(ICE, fl * 0.7); a.sun.intensity += fl * 9.5; a.sun.color.lerp(ICE, Math.min(1, fl)); U.fogCol.value.lerp(ICE, fl * 0.35); } // Blitz: hartes, kaltes Licht mit Schlagschatten
    this.renderer.toneMappingExposure = this.opt.exposure * (1 - 0.22 * U.snow.value * U.night.value); // Schnee bei Nacht blendet sonst
    G.focus.value = this.dof.focus ?? this.dist; G.aperture.value = this.dof.aperture;
    // At ground level the mist planes cut stripes across walls. Fade only those
    // layers at grazing angles, keeping distance fog and elevated views intact.
    const mist = w?.u?.mist, strength = mist?.value;
    if (strength && w.hAt && -_f.y < 0.42) {
      const { x, y, z } = c.position, clearance = y - w.hAt(x, z);
      mist.value *= Math.max(smooth(0.24, 0.42, -_f.y), smooth(2, 4.5, clearance));
    }
    const o = { dist: this.dist, dof: this.photoMode, ...opt }; this.renderer.updateFrame(dt); if (this.post.render(o)) { this.renderer.updateFrame(0); this.post.render(o); }
    if (mist) mist.value = strength;
    U.fogDen.value = den; a.hemi.intensity = hi; a.sun.intensity = si; a.hemi.color.copy(_c1); U.fogCol.value.copy(_c2); a.sun.color.copy(_c3);
  }
  // Bildtakt: bei jedem requestAnimationFrame rufen, mit dessen Zeitstempel. if (!engine.due(t)) return; · fps = fester Wunsch, ohne Angabe entscheidet takt.js nach Bildschirm und Last
  due(now, fps = this.maxFps) { return !this.lost && this.takt.step(now, fps, this.gpu ? this.gpu + this.stats.cpu : 0); }
  // Shader vorab uebersetzen, damit das erste Bild nicht ruckelt
  async prepare() { if (this.lost) return; this.camera.updateMatrixWorld(); this.renderer.updateFrame(0); await this.post.compile(); }

  // ---- Foto: PNG in beliebiger Groesse, mit Tiefenunschaerfe. Alles in einem Zug, die Anzeige flackert nicht ----
  // blur 0 = ueberall scharf (und bis zur halben Leinwandgroesse blitzschnell), focus = Entfernung der Schaerfeebene (null = Blickpunkt), ss = Ueberabtastung
  // Fotomodus: foto = Foto-Kette mit den Reglern, wie sie stehen (blur und focus gelten nicht) · fov = Blickfeld nur fuer dieses Bild · auf(leinwand) nimmt das Bild im selben Takt ab, statt es als Datei zu verpacken
  async photo({ w = 1920, h = 1080, blur = 0.5, focus = null, ss = 1.5, type = 'image/png', fov = null, foto = false, auf = null } = {}) {
    if (this.lost) throw new EngineError('geraet-verloren', 'Gerade ist keine Grafikkarte verfügbar.');
    const max = this.renderer.backend.device?.limits?.maxTextureDimension2D || 4096; w = Math.round(clamp(w, 16, max)); h = Math.round(clamp(h, 16, max)); ss = clamp(Math.min(ss, max / w, max / h), 0.5, 2);
    if (!foto && !blur && w * 2 <= this.canvas.width && h * 2 <= this.canvas.height) return this._thumb(w, h, type);
    const r = this.renderer, c = this.camera, asp = c.aspect, dof = this.dof, dyn = this.stats.scale, winkel = c.fov; let blob;
    try {
      r.setPixelRatio(1); r.setSize(w, h, false); c.aspect = w / h; if (fov) c.fov = fov; c.updateProjectionMatrix(); if (!foto) this.dof = { focus, aperture: blur };
      this._draw(0, { dof: foto || blur > 0, scale: ss }); blob = auf ? auf(this.canvas) : new Promise((ok, no) => this.canvas.toBlob(b => (b ? ok(b) : no(new EngineError('foto', 'Das Foto konnte nicht gespeichert werden.'))), type));
    } finally { this.dof = dof; c.aspect = asp; c.fov = winkel; c.updateProjectionMatrix(); this._applySize(); this.setRatio(dyn); this._draw(0); if (!this.photoMode) this.post.freePhoto(); this.gov.reset(performance.now()); this._last = 0; }
    return blob;
  }
  // Vorschaubild (Spielstand): laufendes Bild mittig beschneiden und verkleinern. Kostet nur ein zusaetzliches Bild statt des Umbaus aller Zwischenziele
  _thumb(w, h, type) {
    const v = this.canvas, o = document.createElement('canvas'), k = Math.min(v.width / w, v.height / h), sw = w * k, sh = h * k; o.width = w; o.height = h; this._draw(0); const g = o.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(v, (v.width - sw) / 2, (v.height - sh) / 2, sw, sh, 0, 0, w, h);
    return new Promise((ok, no) => o.toBlob(b => (b ? ok(b) : no(new EngineError('foto', 'Das Bild konnte nicht gespeichert werden.'))), type, 0.86));
  }
  _release() {
    this._timer = null;
    this.post?.dispose(); this.post = null;
    const renderer = this.renderer;
    this.renderer = null;
    return renderer?.dispose().catch(() => {});
  }
  dispose() { this._disposed = this.lost = true; this._watch?.disconnect(); return this._release(); }
}
