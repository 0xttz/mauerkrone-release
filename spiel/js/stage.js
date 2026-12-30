// Buehne: verbindet eine Welt mit allem Sichtbaren. Haelt Kamera, Gelaende, Bauten, Figuren, Effekte und Anzeigen und uebersetzt Weltereignisse in Bilder.
import * as THREE from '../lib/three.webgpu.js';
import { preparePortraits, sceneDetail } from './render/scene-detail.js';
import { Engine } from './render/engine.js';
import { CameraRig } from './render/camera.js';
import { FERTILE } from './data/terrain.js';
import { TerrainView, seasonLook, setSeason } from './render/terrain.js';
import { warmTextures } from './render/laubtex.js';
import { WaterView } from './render/water.js';
import { WallView } from './render/walls.js';
import { flickt, pyramide, unbewaffnet } from './render/bresche-leute.js';
import { vorschau } from './render/mauer-wuchs.js';
import { EXTRA, FigureView, animInfo } from './render/figures.js';
import { raisePike } from './render/pike-guard.js';
import { Zustand } from './render/zustand.js';
import { trachtenFuer, trachtenNach } from './render/figures/trachtwahl.js';
import { firngauTracht, firngauGestalt } from './data/firngau-tracht.js';
import { trachtNach } from './data/tracht.js';
import { trifftNetz } from './ui/dorfklick.js';
import { Weather } from './render/weather.js';
import { Fx } from './render/fx.js';
import { Mannschaft } from './render/geraet-mannschaft.js';
import { versatz } from './render/salve.js';
import { Overlay } from './render/overlay.js';
import { uebergabe } from './render/lagergriff.js';
import { BuildingView, teamRGB } from './render/buildings.js';
import { Heraldik } from './render/heraldik.js';
import { isFieldPatient } from './render/field-litter.js';
import { KapitelView } from './render/kapitel.js';
import { UnratView } from './render/unrat.js';
import { Getier } from './render/getier.js';
import { drawMarkthaendler } from './render/marktstand.js';
import { Tierleben } from './render/tierleben.js';
import { VerbandBild } from './render/verband.js';
import { U } from './render/atmos.js';
import { BLD, WALLS } from './data/buildings.js';
import { plattform, turmform, formVon, wuchs, zugestellt, drinnen } from './data/turmformen.js';
import { UNITS, MOUNTED } from './data/units.js';
import { ANIM } from './data/kinds.js';
import { drawWater } from './render/draw-water.js';
import { drawBaenke } from './render/bank.js';
import { drawAbgestelltUnit } from './render/abgestellt.js';
import { Dorfwuchs } from './render/dorfwuchs.js';
import { drawFeasts } from './render/feast.js';
import { drawCrew, equipBuilder, preparePickup } from './render/construction-crew.js';
import { bauleute } from './render/construction-gewerke.js';
import * as BAL from './data/balance.js';
import { UHR } from './data/tageslauf.js';
import { hash2 } from './core/rng.js';
import { clamp, lerp } from './core/math.js';
import { schuttAt } from './sim/bresche.js';
import { stand } from './data/preussen/kalender.js';
import { liegt } from './sim/preussen-glocke.js';
import { NO_DECK } from './sim/nav.js';
import { laufe, anfang, platz, Herde } from './render/nachlauf.js';
import { MASSE } from './render/figures/uebergang.js';
import { footfall } from './render/footfall.js';
import { lebe } from './render/leben.js';
import { drawTime } from './render/figures/props.js';
import { campBelt, campSidearm, campThrust } from './render/camp-sidearm.js';
import { watchGlance } from './render/watch-glance.js';
import { Lagerleben } from './render/lagerleben.js';
import { handgriff, aufDenKoerper } from './render/handgriff.js';
import { dorfblick } from './render/dorfblick.js';
import { dorfalltag } from './render/dorfalltag.js';
import { hingestellt } from './render/werkstueck.js';
import { fuhrmann, posten, umgespannt } from './render/fuhrmann.js';
import { FeldPionierView } from './render/feld-pionier.js';

const opt = p => import(p).catch(e => { console.warn('Modul fehlt noch: ' + p + ' (' + e.message + ')'); return null; });
const { PI, sin, cos, atan2, max, min, hypot, abs, floor } = Math, _v = new THREE.Vector3(), _ray = new THREE.Raycaster(), _n2 = new THREE.Vector2(), _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sp = new THREE.Sphere();
const lerpA = (a, b, t) => { let d = (b - a) % (2 * PI); if (d > PI) d -= 2 * PI; if (d < -PI) d += 2 * PI; return a + d * t; };
const DICHTE = { low: 0.6, medium: 0.85, high: 1, ultra: 1.15 }; // Teilchenmenge je Grafikstufe
const RANGZ = [undefined, { rank: 1 }, { rank: 2 }, { rank: 3 }]; // Winkel am Lebensbalken gewaehlter Truppen
// Ausschlag des Rammbocks je Phase, dieselbe Kurve wie in js/render/siege.js (widder)
const balken = p => p <= 0 ? 0 : p < 0.05 ? 0.42 * sin(p / 0.05 * PI / 2) : p < 0.55 ? 0.42 - 0.94 * ((q => q * q * (3 - 2 * q))((p - 0.05) / 0.5)) : p < 0.68 ? -0.52 : -0.52 * (1 - ((p - 0.68) / 0.32) ** 1.7);
const GEFUEHRT = new Set(['leiter', 'turm', 'seil', 'halteseil', 'mit', 'sturz', 'liegt', 'auf', 'zurueck']); // Lagen, in denen die Belagerung eine Figur ganz selbst zeigt (sturm-leiter.js)
const BIG = new Set(['cow', 'ox', 'horse', 'oxcart', 'knight', 'lightcav', 'stag']);
// Wer oben auf Mauer oder Turm fällt, kippt längs des Wehrgangs statt durch die Zinnen in die Luft: dreh = Drehung, sx/sz = Schritt weg von der Kante, beides während des Umfallens
function liege(d, w) {
  d.dreh = d.sx = d.sz = 0; if (!d.up || !w.inside(d.x, d.z, 2)) return d; const D = w.nav.deck, y = D[w.idx(d.x, d.z)]; if (y === NO_DECK) return d; const oben = (x, z) => abs(D[w.idx(x, z)] - y) < 0.3, v = d.seed > 0.5 ? 1 : -1; let top = -1, wie = d.yaw; // v: fällt nach vorn oder nach hinten, wie FigureView.add() es auswählt
  for (let k = 0; k < 8; k++) { const a = k * PI / 4, s = sin(a), c = cos(a); let n = 0.3 * cos(a - d.yaw) + (oben(d.x - s * v * 0.35, d.z - c * v * 0.35) ? 0.2 : 0); for (const q of [0.35, 0.65, 0.95]) if (oben(d.x + s * v * q, d.z + c * v * q)) n++; if (n > top) { top = n; wie = a; } }
  for (const e of [1, -1]) { const x = cos(wie) * e, z = -sin(wie) * e; let q = 0; while (q < 0.44 && oben(d.x + x * q, d.z + z * q)) q += 0.04; if (q < 0.44) { d.sx -= x * (0.44 - q); d.sz -= z * (0.44 - q); } }
  d.dreh = lerpA(0, wie - d.yaw, 1); return d;
}

// Wie einer faellt: Der Schlag wirft ihn in seine Richtung, aber nie so wie den Nachbarn, der eben gefallen ist. d.dir zeigt vom Angreifer weg. Auf der Mauer entscheidet liege()
const WIRFT = { hinten: ['fallA', 'fallHB', 'fallHL', 'fallHR', 'fallB'], vorn: ['fallB', 'fallVL', 'fallVR'], links: ['fallHL', 'fallVL'], rechts: ['fallHR', 'fallVR'] };
function sturz(d, tote) {
  if (d.up) return d; let L = WIRFT.hinten.concat(WIRFT.vorn); if (d.dir) { const v = d.dir[0] * sin(d.yaw) + d.dir[1] * cos(d.yaw), l = d.dir[0] * cos(d.yaw) - d.dir[1] * sin(d.yaw); L = abs(v) > 0.6 ? v > 0 ? WIRFT.vorn : WIRFT.hinten : l > 0 ? WIRFT.links : WIRFT.rechts; }
  const weit = a => { let m = 9; for (const q of tote) if (q.art === a && d.t - q.t < 14) m = min(m, hypot(q.x - d.x, q.z - d.z)); return m; }, r = floor(hash2(d.id, 11, 7) * 7), beste = A => { let b = A[0], m = -1; for (let i = 0; i < A.length; i++) { const a = A[(i + r) % A.length], w = min(2.5, weit(a)); if (w > m) { m = w; b = a; } } return [b, m]; };
  let [art, m] = beste(L); if (m < 1.2) [art] = beste(WIRFT.hinten.concat('fallVL', 'fallVR')); d.art = art; // liegt derselbe Sturz zu nah, geht Abwechslung vor Richtung
  d.dreh = (hash2(d.id, 5, 9) - 0.5) * 0.7; d.tempo = 0.92 + 0.16 * hash2(d.id, 2, 13); return d;
}
// Auf der Burgtreppe rechnet die Simulation nur mit Fuß und Kopf der Treppe. Gezeichnet wird auf der Stufe, sonst steckt man bis zur Hüfte darin
const TX = [0, 1, 0, -1], TZ = [1, 0, -1, 0];
function aufStufe(w, x, z, y) {
  // At Bartenstein the winter ford is frozen. Stand above the river bed.
  if (w.flags.g) y = max(BAL.WATER_Y, y);
  if (!w.inside(x, z)) return y; const o = w.occ[w.idx(x, z)], b = o && w.bld(o); if (!b || b.t !== 'stairs' || b.prog < 1) return y; const l = (x - b.cx) * TX[b.rot & 3] + (z - b.cz) * TZ[b.rot & 3]; return max(y, b.y + (b.sh || 3.2) * clamp((0.92 - l) / 1.95, 0, 1)); }
// Getroffen: von welcher Seite kam der Schlag?
const trifft = (w, u) => { const q = u.hb && w.unit(u.hb); if (!q) return 'flinch'; const x = q.x - u.x, z = q.z - u.z, l = x * cos(u.yaw) - z * sin(u.yaw), v = x * sin(u.yaw) + z * cos(u.yaw); return abs(l) < abs(v) * 0.7 ? 'flinch' : l > 0 ? 'flinchL' : 'flinchR'; };
// Zeigt man auf ein verdecktes Stück der Platte (unter Aufsatz oder Obergeschoss), gilt die nächste freie Kachel: dorthin kommen Kessel und Feuerkörbe
function freiOben(w, b, o) { if (!zugestellt(b, ...w.localTile(b, w.idx(o.bx, o.bz)))) return; let best = 1e9, X = o.bx, Z = o.bz; for (const i of w.tiles(b)) if (!zugestellt(b, ...w.localTile(b, i))) { const x = i % w.N + 0.5, z = floor(i / w.N) + 0.5, d = hypot(x - o.bx, z - o.bz); if (d < best) { best = d; X = x; Z = z; } } o.bx = X; o.bz = Z; }
// Hiebe ohne Kampfschule wechseln: nie zweimal hintereinander derselbe
const MELEE_FOOT = new Set(['militia', 'spearman', 'pikeman', 'maceman', 'swordsman']);
const MELEE_POSES = new Set(['slash', 'smash', 'stab', 'hew', 'hew2', 'feat', 'guard', 'parry']);
const HIEBE = { slash: ['slash', 'slash2', 'slash3'], smash: ['smash', 'smash2'], stab: ['stab', 'slash2', 'slash3'] }, schlaegt = (u, alt) => { const L = HIEBE[u.anim].filter(a => a !== alt); return L[floor(hash2(u.id, u.at, 17) * L.length) % L.length]; };

export class Stage {
  static async create(canvas, settings = {}) { const s = new Stage(); s.canvas = canvas; s.engine = await Engine.create(canvas, { quality: settings.quality || 'high', auto: settings.scale !== 'full', backend: settings.backend || 'auto', exposure: 1.35 }); s.scene = s.engine.scene; s.camera = s.engine.camera; s.conf = settings; const [F, S, B] = await Promise.all([opt('./render/flora.js'), opt('./render/siege.js'), opt('./render/sturm.js')]); s.Flora = F?.FloraView; s.Siege = S?.SiegeView; s.Sturm = B?.Sturm; await B?.lade?.(); return s; }
  constructor() { this.world = null; this.parts = []; this.dead = []; this.hour = 9; this.fixed = null; this.time = 0; this.figs = null; this.lastDraw = 0; this.mem = new Map(); this.liegen = 14; this.schlacht = 80; this.maxTote = 160; } // liegen: so lange bleiben Gefallene, in Sekunden. schlacht: wenn Fähnlein kämpfen

  // ---------- Partie auf- und abbauen ----------
  async attach(w, game, progress = () => { }) {
    this.detach(); const nr = this.nr = (this.nr || 0) + 1; this.world = w; this.game = game; const S = this.scene, q = this.engine.level;
    const luft = async () => {
      await new Promise(ok => setTimeout(ok, 0));
      if (nr !== this.nr) throw Object.assign(new Error('Aufbau überholt'), { still: true });
    };
    const step = (p, txt) => { globalThis.__spur?.(txt); progress(p, txt); return luft(); };
    await step(0.02, 'Das Gelände entsteht'); { let t = performance.now(); for (const f of warmTextures()) if (performance.now() - t > 18) { await step(0.02 + 0.1 * f, 'Das Gelände entsteht'); t = performance.now(); } } const pechSichtbar = i => !this.world || !this.world.foe(this.world.moatOwn[i], this.game?.me ?? 0), terrain = this.terrain = new TerrainView(S, w, { quality: q, pitchVisible: pechSichtbar }), H = (x, z) => terrain.heightAt(x, z) + schuttAt(w, x, z); await step(0.15, 'Wasser marsch'); this.water = new WaterView(S, w, { quality: q });
    if (this.Flora) { await step(0.22, 'Der Wald wächst'); this.flora = new this.Flora(S, w, { quality: q, camera: this.camera }); }
    await step(0.38, 'Zimmerleute und Maurer rüsten sich'); const B = this.buildings = new BuildingView(S, w, { hide: b => this.geheim(b) }); B.land = terrain.land; if (this.flora) { this.flora.bauten = B; this.flora.onFell = (x, z, s) => { const y = H(x, z); this.fx?.burst('schwaden', x, y, z, { w: 2.2, d: 2.2, s: 0.9 * s, erde: 4 }); this.fx?.burst('leaves', x, y + 0.6, z, { s: 1.6 * s }); }; } { let t = performance.now(), n = 0; for (const id of B.warm(this.quick ? [...new Set(w.blds.filter(Boolean).map(b => b.t))] : undefined)) { n++; if (performance.now() - t > 18) { await step(0.38 + 0.3 * min(1, n / 95), 'Baumeister zeichnen: ' + (BLD[id]?.n || 'Vorräte')); t = performance.now(); } } }
    this.heraldik = new Heraldik(S, w); await this.heraldik.bereit;
    await step(0.7, 'Mauern werden vermessen'); this.walls = new WallView(S, w, { ohneSchutt: this.Sturm?.hat('bresche'), pitchVisible: pechSichtbar, bau: { sieht: (x, z) => _fr.intersectsSphere(_sp.set(_sp.center.set(x, terrain.heightAt(x, z) + 1.5, z), 3)), staub: (x, y, z, s) => this.fx?.burst('dust', x, y, z, { s: s * 0.7 }) } }); B.walls = this.walls;
    await step(0.76, 'Das Volk zieht ein'); const auftritt = globalThis.szenen?.figuren(w.mission?.id) || []; await trachtenFuer(w, auftritt); if (nr !== this.nr) throw Object.assign(new Error('Aufbau überholt'), { still: true }); await FigureView.vorbereiten(luft);
    this.figs = new FigureView(S, { heightAt: w.flags.g ? (x, z) => max(BAL.WATER_Y, H(x, z)) : H }); this.zustand = new Zustand(w);
    // Die Stufen einer Figur zusammen vorbereiten, zwischen den Arten
    // aber dem Ladefilm Zeit zum Decodieren und Zeichnen lassen.
    const anziehen = async arten => {
      let seit = performance.now();
      for (const art of arten) {
        this.figs.warm([art], !this.quick);
        if (performance.now() - seit > 18) { await luft(); seit = performance.now(); }
      }
    };
    await anziehen(new Set([...w.units.map(u => u.kind), ...auftritt]));
    globalThis.__spur?.('Geräte'); if (this.Siege) this.siege = new this.Siege(S, { heightAt: H }); globalThis.__spur?.('Effekte und Anzeigen');
    this.getier = new Getier(w, { heightAt: H, dead: this.dead }); await anziehen(Getier.ARTEN);
    this.fx = new Fx(S, { heightAt: H, blood: this.conf.gore, density: DICHTE[q] ?? 1 }); this.unrat = new UnratView(S, w, { heightAt: H, mat: this.fx.mat }); this.wuchs = new Dorfwuchs(w, { heightAt: H, land: terrain.land }); this.over = new Overlay(S, { heightAt: H, linie: vorschau }); this.vb = new VerbandBild(this, w, game); this.feldPionier = (w.mission?.id === 'field' || w.mission?.feldSchlacht) ? new FeldPionierView(S, w) : null; this.kapitel = w.flags.h || w.flags.g || w.flags.ton ? new KapitelView(S, w) : null; this.weather = new Weather(S, { heightAt: H, N: w.N, density: this.engine.q?.dense ?? 1, onThunder: d => game.audio?.play?.('thunder', { vol: clamp(1 - d / 160, 0.2, 1) }) });
    const p = w.pl[game.me] || w.pl[0];
    const opening = game.setup?.mission?.openingView ?? { x: p?.sx ?? w.N / 2, z: (p?.sz ?? w.N / 2) + 5, dist: 42, yaw: PI - 0.62 };
    this.rig = new CameraRig(this.camera, { N: w.N, heightAt: H, topAt: (x, z) => B.top(x, z), ...opening });
    if (this.Sturm) this.sturm = new this.Sturm(this, w, game, H); B.aufschlag = b => { this.fx?.burst('dust', b.cx, b.y, b.cz, { w: 1.5, d: 1.5 }); this.shake(0.05, b.cx, b.cz); }; B.staub = (x, y, z, s) => this.fx?.burst('dust', x, y, z, { s }); if (this.terrain.land) this.terrain.land.steht = b => B.traegtAb(b); this.ruhe(); await step(0.86, 'Licht wird gestellt'); this.light(0, true); this.startblick(); this.frame(0, game, true); await luft(); globalThis.__spur?.('Materialien übersetzen'); try { await this.engine.prepare(); } catch (e) { console.warn('Vorab-Übersetzung:', e.message); } await step(1, 'Fertig');
  }
  firngauPortraits() {
    return this.engine?.backend === 'webgpu' && this.engine.level !== 'low' && !!firngauTracht(this.game.world?.mission?.id);
  }
  cancelPortraitLoad() {
    this.portraitLoad?.cancel();
    this.portraitLoad = null;
  }
  // Andere Welt unter der stehenden Bühne (js/szene): alles, was je Bild aus ihr liest. Gelände, Wasser, Wald und Mauern bleiben bei der echten, dort ändert eine Szene nichts. Neue Ansichten bitte hier eintragen
  tausche(Z) {
    if (this.figs?.mat) {
      sceneDetail(this.figs, Z !== this.game.world, this.firngauPortraits(), this.portraitLoad, this.game.szene);
      this.portraitLoad = null;
    }
    this.world = this.buildings.world = Z; for (const k of ['unrat', 'kapitel', 'zustand', 'vb', 'feldPionier']) if (this[k]) { if (k === 'feldPionier') this[k].world = Z; else this[k].w = Z; } this.seen = []; this.gestern = []; this.geister = []; this.nid = undefined; /* andere Leute: Wer eben noch zu sehen war, darf nicht als Geist über seinem Abbild verblassen (nachlauf.js) */ }
  detach() {
    this.cancelPortraitLoad();
    if (this.figs?.portraits) sceneDetail(this.figs, false);
    for (const k of ['sturm', 'terrain', 'water', 'flora', 'buildings', 'heraldik', 'walls', 'figs', 'siege', 'unrat', 'wuchs', 'vb', 'feldPionier', 'fx', 'over', 'weather', 'kapitel']) { try { this[k]?.dispose?.(); } catch (e) { console.warn(k, e.message); } this[k] = null; } this.world = null; this.getier = null; this.dead.length = 0; this.mem.clear(); this.seen = []; this.gestern = []; this.geister = []; this.nid = undefined; }

  settings(s) { const o = this.conf; this.conf = s; if (o.quality !== s.quality) { this.engine.setQuality(s.quality); this.flora?.setQuality?.(this.engine.level); if (this.weather) this.weather.density = this.engine.q?.dense ?? 1; if (this.fx) this.fx.density = DICHTE[this.engine.level] ?? 1; } this.engine.auto = s.scale !== 'full'; if (this.fx) this.fx.blood = !!s.gore; this.ruhe(); }
  // Wackeln und Blitzflackern aus: per Menü oder über die Systemeinstellung „Bewegung reduzieren“
  ruhe() { const r = this.conf.shake === false || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; if (this.rig) this.rig.reduced = r; if (this.weather) this.weather.reduced = r; }

  // Startblick: Die Sonne (nachts der Mond) steht schräg hinter der Kamera, 26 bis 50 Grad neben dem Rücken. So zeigen Truppen und Burg ihre helle Seite, und die Schatten bleiben sichtbar. Gedreht wird nur so weit wie nötig
  startblick() { const r = this.rig, s = U.sunDir.value, d = lerpA(0, r.t.yaw - atan2(-s.x, -s.z), 1); r.goto(r.t.x, r.t.z, { yaw: r.t.yaw - d + (d < 0 ? -1 : 1) * clamp(abs(d), 0.45, 0.87), secs: 0 }); }

  // ---------- Licht und Wetter ----------
  // Ein Lichttag dauert eine Jahreszeit: vier Fuenftel hell, ein Fuenftel Mondnacht. Jede Partie beginnt um halb zehn: 651 Takte nach dem Morgengrauen, bei „immer Tag“ sind es 245
  hourAt(t) { const m = this.conf.daylight; let p = ((t + (m === 'day' ? 245 : UHR.versatz)) % BAL.SEASON) / BAL.SEASON; if (m === 'day') return 9 + 7.4 * (0.5 - 0.5 * cos(p * 2 * PI)); return p < 0.8 ? 5.6 + 13.8 * p / 0.8 : (19.4 + 10.2 * (p - 0.8) / 0.2) % 24; }
  hourKal(w) { const s = (stand(w.opt.tagebuch, 0).stunde + (w.t + (this.game?.alpha || 0)) / BAL.SEASON * 24) % 24; return this.conf.daylight === 'day' ? 9 + 7.4 * (0.5 - 0.5 * cos(s / 12 * PI)) : s; } // Marienburg: Ruhiger Tag-Nacht-Takt unabhängig vom schnellen Tagebuch-Kalender
  // Fremder Blick für Fotomodus und Zeitraffer: { stunde, wx: { k, a }, jahr: 0..1, sofort }. Was fehlt, kommt weiter aus der Partie; null = alles wie in der Partie
  setBlick(v) { this.blick = v || null; setSeason(v?.jahr === undefined ? null : { f: v.jahr }); }
  light(dt, now) { const w = this.world, V = this.blick, tm = w.time(), f = V?.jahr ?? tm.f ?? 0.4, jz = V?.jahr === undefined ? tm.season : floor(((V.jahr % 1) + 1) % 1 * 4), x = V?.wx || w.flags.wx || { k: 'clear', a: 0 }, h = V?.stunde ?? this.fixed ?? w.opt.hour ?? (w.opt.tagebuch ? this.hourKal(w) : undefined) ?? this.hourAt(w.t + (this.game?.alpha || 0)); now ||= !!V?.sofort; this.hour = h; const key = x.k + ':' + Math.round((x.a || 0) * 8) + jz; if (key !== this.wxKey || (now && !V)) { this.wxKey = key; this.weather?.set({ kind: x.k, amount: x.k === 'clear' ? 1 : x.a, season: jz, now }); } const L = seasonLook(f), S = max(L.snow, x.k === 'snow' ? 0.35 + 0.55 * (x.a || 0) : 0); U.season.value.setRGB(...L.tint); U.snow.value = now ? S : U.snow.value + (S - U.snow.value) * min(1, dt * (w.flags.pr ? 0.4 : S > U.snow.value ? 0.09 : 0.05)); // Schnee bleibt langsam liegen und taut noch langsamer
    this.engine.atmos.set(h, { overcast: this.weather?.overcast ?? 0 }); }

  // ---------- Weltereignisse ----------
  event(e, w) {
    const F = this.fx; if (!F) return; if (e.k === 'verband') return this.vb?.event(e, w); if (this.sturm?.event(e, w)) return; // Belagerung: js/render/sturm.js. true = dort ganz erledigt
    switch (e.k) {
      case 'umschlag': uebergabe(this.buildings, this.mem.get(e.id), e); break;
      case 'proj': case 'fx':
        if (e.k === 'fx' && e.id === 'build') {
          const b = w.bld(w.occ[w.idx(e.x, e.z)]);
          if (b && b.prog < 1 && b.cx === e.x && b.cz === e.z && b.w === e.w && b.d === e.d) break;
        }
        this.walls.ereignis(e); F.event(e); if (e.id === 'collapse') this.shake(0.16 + 0.03 * max(e.w || 1, e.d || 1), e.x, e.z); else if (e.id === 'explosion') this.shake(0.5, e.x, e.z); else if (e.id === 'stonehit') this.shake(0.14, e.x, e.z); break;
      case 'die': {
        if (isFieldPatient(w, e.u)) { this.kapitel?.fieldLitters?.remove(e.u.id); break; }
        const u = e.u, c = w.pl[u.pl]; if (UNITS[u.kind]?.engine) { F.burst('collapse', u.x, u.y, u.z, { w: 1.6, d: 2, h: 1.4, wood: true }); break; } { const m = this.mem.get(u.id), nah = m && w.t - m.T < 4 && !m.turm, da = nah && abs(m.y - u.y) < 0.85; if (nah && !da) m.doppelt = true; /* starb in dem Augenblick, in dem er durch den Turm ging: oben verblasst er, unten liegt er */ const o = da ? { x: m.x, y: m.y, z: m.z, yaw: m.yaw, vx: u.up ? 0 : m.vx, vz: u.up ? 0 : m.vz } : { vx: 0, vz: 0 }, R = this._w ||= [0, 0, 0, 0];
          if (da && m.stride && m.sicht > 0 && m.deckFade !== 1 && !m.li && !u.up && !this.figs?.lagen?.has(u.id)) o.fallScale = m.stride.scale;
          if (da && u.up && this.walls.kachelBei(m.x, m.z, R) >= 0) { o.x = R[0]; o.z = R[1]; } /* Gefallene auf der Krone merkt sich die Bühne im Raster, liegt() rückt sie auf die gezeichnete Mauer */ this.dead.push(sturz(liege({ ...u, ...o, t: this.time, neu: !da, dauer: w.vb.length ? this.schlacht : 0, team: teamRGB(w, u.pl), seed: m?.seed ?? hash2(u.id, 3, 5), gr: m?.gr, c }, w), this.dead)); } /* er fällt, wo man ihn zuletzt sah, und behält einen Augenblick lang seinen Schwung */ if (this.dead.length > this.maxTote) this.dead.shift(); break; }
      case 'terrain': this.terrain.markDirty(...e.r); this.walls.markArea?.(...e.r); break;
      case 'wall': this.walls.markDirty(e.x, e.z); this.terrain.markDirty(e.x - 1, e.z - 1, e.x + 2, e.z + 2); break;
      case 'built': case 'gone': case 'ready': { const b = e.b && typeof e.b === 'object' ? e.b : w.bld(e.b); if (b) { const x0 = b.x ?? b.cx - b.w / 2, z0 = b.z ?? b.cz - b.d / 2; this.terrain.markDirty(x0 - 1, z0 - 1, x0 + b.w + 1, z0 + b.d + 1); this.walls.markArea?.(x0 - 1, z0 - 1, x0 + b.w + 1, z0 + b.d + 1); } break; }
      case 'tree': if (e.st === 2) this.flora?.fell?.(e.id, e.dir, e.t); else this.flora?.syncTrees?.(); break;
      case 'thunder': this.weather?.strike?.(e.x, e.z); break;
    }
  }
  shake(a, x, z) { if (this.conf.shake !== false) this.rig?.shake(min(0.7, a), x, z); }

  // ---------- Ein Bild ----------
  frame(dt, game = this.game, quiet) {
    const w = this.world; if (!w) return; const a = game.alpha, sp = game.paused ? 0 : BAL.SPEEDS[game.speed], T = w.t + a; this.vorbild = this.time; this.time += dt; this.light(dt); trachtenNach(w);
    this.rig.update(dt); const view = this.rig.view, cam = this.camera; cam.updateMatrixWorld(); _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv, cam.coordinateSystem);
    this.terrain.update(dt, view); this.water.update(dt * (sp ? 1 : 0.35)); this.flora?.update(dt, view, T); if (this.walls.bauschau) this.walls.bauschau.lage(sp, game.sel?.wall); this.walls.update(); this.unrat.update(dt, T); this.kapitel?.update(a, this.time); const B = this.buildings; B.rate = sp; B.einblick(game, this.rig); B.update(dt, a, cam, true); this.heraldik.update(B);
    this.sturm?.update(dt * (sp ? min(1.6, 0.6 + 0.4 * sp) : 0), T, view, cam); this.feldPionier?.update(dt); this.actors(T, a, w, sp); this.vb.bild(dt, w, game, a, sp); this.fx.tritte?.(w, view, dt * sp); this.fx.emitters(this.sources(B.emit, w)); this.weather.update(dt, view);
    const scene = this.game?.szene;
    if (scene?.zustand === 'vor') this.portraitLoad ??= preparePortraits(this.firngauPortraits(), scene);
    else if (this.portraitLoad) this.cancelPortraitLoad();
    const lightFocus = scene?.kam === this.rig && U.night.value > 0.12 ? this.rig.F : undefined;
    this.fx.update(dt * (sp ? min(1.6, 0.6 + 0.4 * sp) : 0), cam, dt * sp, lightFocus, lightFocus && scene.bt === 0); this.signs(dt, w, game, a);
    if (!quiet) this.engine.render(dt);
  }
  sources(E, w) {
    for (const f of w.fires) E.push({ id: 5e6 + (f.x | 0) * 1000 + (f.z | 0), kind: 'fire', x: f.x, y: f.y ?? w.hAt(f.x, f.z), z: f.z, s: f.k === 'oil' ? 0.7 : 0.95 });
    const n = U.night.value, a = this.game?.alpha || 0; this.buildings.stunde = this.hour; if (n > 0.25) for (const u of w.units) if (u.kind === 'guard' && u.u === 'civ' && !u.inside && u.hp > 0) { const q = this.mem.get(u.id), m = q?.t === this.time ? q : { x: lerp(u.ox, u.x, a), y: lerp(u.oy, u.y, a), z: lerp(u.oz, u.z, a), yaw: u.yaw }; E.push({ id: 72e6 + u.id, kind: 'laterne', x: m.x + cos(m.yaw) * 0.24, y: m.y + 0.5, z: m.z - sin(m.yaw) * 0.24, s: 0.34 * min(1, n * 1.6) }); } // der Nachtwächter trägt sein Licht durchs Dorf, dort, wo man ihn gehen sieht
    this.unrat.quellen(E, w.t); this.sturm?.quellen(E); this.kapitel?.quellen(E); return E;
  }
  // Auf Türmen mit Aufsatz, Dachstuhl, Kran oder rundem Grundriss rückt das Bild die Leute auf die freie Fläche der Platte. Die Simulation bleibt im Kachelraster, der Versatz steht in m.sx und m.sz: Der Körper geht den Weg dorthin (nachlauf.js)
  rueck(w, u, m, b, x, z, oben, T) {
    let nr = -1; if (b?.form && !u.path && !u.crew && zugestellt(b, ...w.localTile(b, w.idx(u.x, u.z)))) oben.set(b.id, nr = (oben.get(b.id) ?? -1) + 1); const q = b && this.buildings.platz(b, x, z, nr), dx = q ? q[0] - x : 0, dz = q ? q[1] - z : 0, k = (T - m.T) / 10, f = k >= 0 && k < 0.8 ? 1 - Math.exp(-k * 8) : 1;
    m.sx += (dx - m.sx) * f; m.sz += (dz - m.sz) * f; if (abs(m.sx) + abs(m.sz) < 0.004) m.sx = m.sz = 0;
  }
  // Keep the head and feet of a fallen guard inside the visible parapet.
  // The deck grid includes the masonry. Use the same free space as for standing guards.
  towerBodyOffset(d, b) {
    if (!b || b.gate || b.mnt || !Number.isFinite(d.yaw) || !Number.isFinite(d.seed)) return null;
    const area = formVon(b)?.platz;
    if (!area?.r || area.kern || area.rund || area.keil) return null;
    const a = d.yaw + (d.dreh || 0), sign = d.seed > 0.5 ? 1 : -1;
    const x = d.x + (d.sx || 0), z = d.z + (d.sz || 0);
    let dx = 0, dz = 0;
    for (const length of [-0.46, 0.86]) {
      const px = x + dx + sign * sin(a) * length, pz = z + dz + sign * cos(a) * length;
      const place = this.buildings.platz(b, px, pz, -1);
      if (!place) return null;
      dx += place[0] - px;
      dz += place[1] - pz;
    }
    return [dx, dz];
  }
  // Check the original grid tile before projecting the body onto a curved wall.
  // Active ladder and tower falls supply their own trajectory through FigureView.
  settleBody(d, dt) {
    const w = this.world, i = w.idx(d.x, d.z), deck = w.nav.deck[i];
    if (deck > NO_DECK && abs(d.y - deck) < 0.02) {
      if (dt > 0 && d.vy) { d.y = deck; d.vy = 0; }
      if (w.occ[i] && d.towerOffset === undefined) d.towerOffset = this.towerBodyOffset(d, w.bld(w.occ[i]));
      return this.buildings.deckFade(w.occ[i]);
    }
    if (dt <= 0) return 0;
    const support = deck > NO_DECK && deck <= d.y ? deck : this.terrain.heightAt(d.x, d.z) + schuttAt(w, d.x, d.z);
    if (d.y <= support) return 0;
    const speed = d.vy || 0;
    d.y = max(support, d.y - dt * (speed + 5 * dt));
    d.vy = d.y > support ? speed + 10 * dt : 0;
    if (!d.vy && speed > 1) this.fx.burst('dust', d.x, support, d.z, { s: 0.6 });
    return 0;
  }
  actors(T, a, w, sp) {
    const M = this.walls, P = this._w ||= [0, 0, 0, 0], insBild = (u, m) => { if (m.turm === 1 || !M.ort(u, m.wx, m.wz, P)) return; m.x = P[0]; m.z = P[1]; if (M.ort(u, m.wx + m.rx, m.wz + m.rz, P)) { m.rx = P[0] - m.x; m.rz = P[1] - m.z; } }; // im Bild steht er auf der geschwungenen Mauer, nicht auf der Kachel (mauer-wuchs.js). Der Körper (m.wx) bleibt im Raster, der nächste Tritt (m.rx) rückt mit
    const F = this.figs, S = this.siege, add = (this.tierleben ||= new Tierleben()).an(F, w, T), o = this._o ||= {}, vor = this.seen || [], engines = this.seen = this.gestern || []; this.gestern = vor; engines.length = 0; F.steht = sp === 0; F.begin(); if (F.steht) F.takt = 0; S?.begin(sp === 0); (this.mannschaft ||= new Mannschaft(this)).beginn(w, T); (this.lager ||= new Lagerleben(this)).beginn(w, T); const oben = this.oben ||= new Map(); oben.clear(); const lang = 1.9 + min(3.4, 0.7 / max(0.12, U.sunDir.value.y)); // tiefe Sonne wirft lange Schatten ins Bild, auch von Figuren am Rand
    const szene = this.game?.szene, tracht = firngauTracht(this.game?.world?.mission?.id, szene?.id);
    const gestalt = u => tracht ? firngauGestalt(u, o, tracht, w.pl[0], szene?.A?.leute) : u.kind;
    const nid = this.nid ?? w.nid, zeichne = (u, m, wie = -1, zeit = 0, schief = 0) => { o.team = teamRGB(w, u.pl); o.tracht = (u.u === 'civ' && trachtNach(u.kind, u.fem)) || w.pl[u.pl]?.partei || undefined; o.carry = u.carry || null; o.seed = m.seed; o.scale = u.kind === 'child' ? 0.84 + 0.26 * (m.seed * 7.77 % 1) : u.mil ? 0.97 + 0.06 * m.seed : 0.92 + 0.13 * (m.seed * 7.77 % 1); o.fade = 1 - m.sicht * (1 - m.deckFade); if (this.rig?.linse) o.fade = max(o.fade, this.rig.linse(u.id, m.x, m.z)); o.id = u.id; o.lage = u.vb ? m.lage : 0; o.style = u.o?.k === 'drill' ? u.o.s : u.sc; o.rank = m.gr = u.gr; o.rx = m.rx; o.rz = m.rz; o.ry = m.ry; o.schwung = m.fest > 0 ? 0 : m.schwung; o.frei = m.turm > 0; o.schritt = m.schritt; o.boden = !u.up && !m.turm ? m.y : undefined;
      let yaw = m.yaw;
      if (wie < 0 && m.dienst) { wie = m.dienst.anim; zeit = m.dienst.t; }
      if (m.stride && wie < 0 && !F.lagen?.has(u.id)) {
        o.scale = m.stride.scale;
        if (m.M === m.stride && (m.an === 'walk' || m.an === 'run')) o.schwung *= m.stride.lean;
        else if (m.M === m.stride && m.an === 'idle') yaw += watchGlance(w, u, m, T, this.camera?.position, o);
      }
      if (wie < 0 && u.u === 'pikeman' && raisePike(w, u, m)) {
        wie = EXTRA.highPike;
        zeit = max(0, T - m.anT) / 10;
      }
      if (u.inb && wie < 0 && !u.carry && !u.inside) {
        const reach = this.buildings.houseDoors?.reach(u, m, T);
        if (reach) [wie, zeit] = reach;
      }
      if (m.drawingWater && wie < 0 && w.unit(u.id) === u) [wie, zeit] = drawWater(this.buildings, u, m, T, o);
      if ((u.siteJob || m.bau) && wie < 0 && w.unit(u.id) === u) {
        const pose = equipBuilder(this.buildings, u, m, T, o);
        if (pose) [wie, zeit] = pose;
      }
      if (wie < 0 && m.an === 'slash' && m.zuck === 'slash' && (m.stepCut === m.anT || m.bindCut === m.anT)) {
        wie = m.stepCut === m.anT ? EXTRA.slashStep : EXTRA.slashBind;
        zeit = max(0, T - m.anT) / 10;
      }
      if ((m.bwx || m.bwz) && !flickt(u)) M.bauschau?.ruecke(m); // eben noch am Werkstück einer Bresche
      const art = gestalt(u); handgriff.view = this.buildings; handgriff(w, u, m, o, T); o.allein = 0; if (u.kind === 'oxcart' && u.job && u.u === 'civ') fuhrmann(this, w, u, m, T, add, o);
      if (u.u === 'civ' && !F.portraits && !szene && !flickt(u)) {
        dorfblick(this, w, u, m, o, T);
        if (wie < 0) {
          const alltag = dorfalltag(w, u, m, o, T, EXTRA, ANIM);
          if (alltag) [wie, zeit] = alltag;
        }
      }
      if (u.u === 'szene') o.outfit = F.portraits?.outfit;
      else if (flickt(u)) { o.outfit = unbewaffnet; const h = M.bauschau.haltung(u, m); o.carry = h.last; o.hart = h.hart; if (h.wie >= 0) { wie = h.wie; zeit = h.zeit; } add(art, m.x, m.y, m.z, h.yaw, wie >= 0 ? wie : ANIM[m.an] ?? 0, wie >= 0 ? zeit : max(0, T - m.anT) / 10, o); o.outfit = null; o.hart = false; return; } // die Hände am Holz: mauer-bau.js
      else if (wie < 0 && u.o?.sidearm) {
        const cut = campThrust(u, m, T);
        if (cut >= 0) {
          wie = m.drawAt === m.cutAt ? EXTRA.hewDraw : ANIM.hew2;
          if (wie === EXTRA.hewDraw && cut < drawTime) o.belt = campBelt(F);
          else o.outfit = campSidearm;
          zeit = cut;
        } else if (u.u === 'archer' && u.o.k === 'bld' && !u.tg && (m.an === 'walk' || m.an === 'run' || m.an === 'idle')) {
          o.belt = campBelt(F);
        }
      }
      // Only follow the opponent already chosen by combat. Never scan the ranks for a face.
      if (u.tg && u.hp > 0 && !u.up && !u.crew && MELEE_FOOT.has(u.u) && MELEE_POSES.has(m.an)
          && !F.portraits && !F.lagen?.has(u.id) && (wie < 0 || wie === EXTRA.slashStep || wie === EXTRA.highPike)) {
        const target = w.unit(u.tg);
        if (target?.hp > 0 && !target.rm && !target.under && !target.inside && w.foe(u.pl, target.pl)) {
          const pose = this.mem.get(target.id);
          // The simulated position can be several frames ahead of the visible opponent.
          if (pose?.sicht > 0 && T - pose.T < 2) o.opponent = pose;
        }
      }
      if (wie >= 0) add(art, m.x, m.y, m.z, m.yaw + schief, wie, zeit, o);
      else add(art, m.x, m.y, m.z, yaw, ANIM[m.an === 'flinch' || HIEBE[m.an] ? m.zuck || m.an : m.an] ?? 0, max(0, (T - m.anT) / 10 - versatz(u, m)), o);
      if (o.auf) aufDenKoerper(this, u, o); o.opponent = null; o.gaze = null; o.nick = 0; o.allein = 0; o.boden = undefined;
      o.outfit = o.belt = o.wz = o.trage = null;
    };
    this.buildings.loadingPoints?.clear();
    for (const u of w.units) {
      if (u.u === 'civ' && u.job && !u.carry) drawAbgestelltUnit(w, u, this.buildings, _fr);
      if (u.siteJob) preparePickup(this.buildings, u);
      const treppeBau = u.trb > 0 ? w.bld(u.trb) : null;
      if (treppeBau) {
        this.buildings.treppeBesetzt.set(treppeBau.id, this.buildings.time);
        if ((u.tg && w.unit(u.tg)?.trb === treppeBau.id) || (u.ht && w.t - u.ht < 30)) this.buildings.treppeStreit.set(treppeBau.id, this.buildings.time);
      }
      const schachtOffen = treppeBau ? this.buildings.schachtOpen(treppeBau.id) : 0;
      const treppeVerdeckt = !!treppeBau && schachtOffen <= 0.15;
      const turm = !treppeBau && u.up ? w.bld(w.occ[w.idx(u.x, u.z)]) : null; if (turm && !u.path) { this.buildings.besetzt.set(turm.id, this.buildings.time); if (turm.pl !== u.pl && w.foe(turm.pl, u.pl)) this.buildings.streit.set(turm.id, this.buildings.time); } // wer nur durchläuft, zählt nicht
      let m = umgespannt(this.mem, u); const innen = !!(u.under || u.inside || treppeVerdeckt) && !this.buildings.gehalten?.has(u.id); /* im Bild deckt er noch das Dach des Hauses, in dem er schon wohnt */ if (innen && !(m && m.sicht > 0)) continue; const x = lerp(u.ox, u.x, a), z = lerp(u.oz, u.z, a), y = aufStufe(w, x, z, lerp(u.oy, u.y, a)), d = u.mil ? UNITS[u.u] : null; _sp.center.set(x, y + 0.6, z); _sp.radius = d?.engine ? 5 : lang; if (!_fr.intersectsSphere(_sp)) { if (!m?.bau) continue; _sp.center.set(m.x, m.y + 0.6, m.z); if (!_fr.intersectsSphere(_sp)) continue; } /* ein Bauleiter steht im Bild woanders als in der Rechnung */
      if (w.flags.g && isFieldPatient(w, u)) {
        // Match picking and selection to the visible litter on the bank.
        // Never draw a standing militia member or an exit ghost.
        if (!innen && !u.rm && u.hp > 0) {
          if (!m) this.mem.set(u.id, m = anfang(u, d, u.sd ?? hash2(u.id, 3, 5), false));
          const litter = this.kapitel?.fieldLitters?.entries.get(u.id);
          m.x = litter?.x ?? x; m.z = litter?.z ?? z;
          m.y = litter && !u.up ? aufStufe(w, m.x, m.z, w.hAt(m.x, m.z)) : y;
          m.sicht = 0; m.t = this.time;
          engines.push(u);
        }
        continue;
      }
      const stube = !!turm?.form && !u.crew && !d?.engine && !this.buildings.kampf(turm) && drinnen(turm, ...w.localTile(turm, w.idx(u.x, u.z))); if (!m) { this.mem.set(u.id, m = anfang(u, d, u.sd ?? hash2(u.id, 3, 5), u.id >= nid)); if (stube || treppeVerdeckt) m.sicht = 0; } let chef; if (u.crew) { const e = w.unit(u.crew), q = e && this.mem.get(e.id); if (q && T - q.T < 3) chef = { u: e, m: q, s: e.u === 'ram' && T - e.sh < 40 ? balken((T - e.sh) / UNITS.ram.cd) : null }; }
      if (m.t < this.vorbild) m.T = -99; // im letzten Bild nicht zu sehen (am Rand, hinter der Kamera): Er steht gleich richtig, statt seinen alten Stand aufzuholen
      m.deckFade = turm?.gate ? this.buildings.deckFade(turm.id) : 0; m.stube = stube; if (stube && m.sicht <= 0) m.T = -99; /* steht im Torhaus hinter der Schießscharte: Tritt er heraus, ist er gleich am richtigen Ort */ if (u.mil && !treppeBau && (turm || m.sx || m.sz)) this.rueck(w, u, m, stube ? null : turm, x, z, oben, T);
      if (u.mil) { const g = u.anim === 'idle' ? this.sturm?.geste(u, T) : 0; m.will = g === 'cheer' ? 'jubel' : g || (u.vb && (q => q !== u.anim && q)(this.vb.haltung(w, u, m))) || this.zustand.zeigt(u, m, max(0, m.dt || 0)); /* Wer im Glied weicht, geht rückwärts, Verwundete hinken, Sieger jubeln: der Wunsch, zeige() entscheidet, wann */
        if (u.anim === 'slash' && u.u === 'swordsman' && !u.sc && !u.up && u.bt > w.t && m.zt !== u.at) {
          const enemy = w.unit(u.bi);
          if (enemy && !enemy.up && enemy.u === 'swordsman' && abs(enemy.y - u.y) < 0.22) {
            const range = hypot(enemy.x - u.x, enemy.z - u.z);
            if ((m.an === 'walk' || m.an === 'run') && range > 1.32) m.stepCut = u.at;
            // Bind only when both fighters have committed to the same impact tick.
            if (range >= 0.84 && range <= 1.04 && !enemy.sc && enemy.anim === 'slash' && enemy.bi === u.id && enemy.bt === u.bt) m.bindCut = u.at;
          }
        }
        footfall(u, m, T, F.lagen?.get(u.id)); lebe(w, u, m, T, this);
      } else if (!innen) platz(w, u, m, this.mem, T); if (m.blick === undefined && M.ort(u, x, z, P)) m.blick = P[2]; laufe(m, u, x, y, z, T, innen || stube, chef, GEFUEHRT.has(F.lagen?.get(u.id)?.art) || !!treppeBau); insBild(u, m); if (treppeBau && schachtOffen < 1) m.sicht = min(m.sicht, schachtOffen); if (u.siteJob || m.bau) bauleute(this.buildings, u, m, T); if (u.mil) { m.dienst = null; this.mannschaft.stelle(u, m); this.lager.stelle(u, m); } m.t = this.time; if ((u.anim === 'flinch' || HIEBE[u.anim]) && m.zt !== u.at) { m.zt = u.at; if (u.anim === 'flinch') m.zuck = u.mil ? trifft(w, u) : 'flinch'; else m.zuck = m.hieb = schlaegt(u, m.hieb); } if (m.deckFade === 1) continue; if (m.sicht <= 0) { if (stube) engines.push(u); continue; } engines.push(u);
      if (d?.engine) { if (S) { const R = d.rcd || d.cd || 40, ph = u.sh === undefined ? 0 : (T - u.sh) / R; S.add(u.kind, m.x, m.y, m.z, m.yaw, { phase: ph < 1 ? max(0, ph) : 0, roll: m.roll, team: teamRGB(w, u.pl), build: 1, seed: m.seed, id: u.id, dock: u.dock ? 1 : 0, h: u.dock ? w.top[u.dock.i] - y : undefined }); } else add('oxcart', m.x, m.y, m.z, m.yaw, 0, 0, o); continue; }
      if (w.flags.g) { // Kapitel 2: totstellen, hinlegen und wieder aufstehen — ruhig bleiben, ohne Zucken
        const l = (u.anim === 'idle' || u.anim === 'guard') && !u.path && (!u.up || w.flags.g.akt === 1) && liegt(w, u);
        if (l) { m.dienst = null; m.will = undefined; m.ex = m.ez = 0; m.blick = undefined; }
        if (l && m.li === undefined) { m.li = w.t < 30 ? 1 : 0; m.art = WIRFT.vorn[floor(m.seed * 97) % 3]; }
        if (m.li !== undefined) m.li = clamp(m.li + (l ? 1.1 : -2) * min(max(0, m.dt), 0.1), 0, 1) || undefined;
        const twist = (m.seed - 0.5) * 2.4;
        const turn = this.kapitel?.fieldLitters?.makeRoom(w, u, m, twist) ?? twist;
        // On the bank one end of the prone body rests on the ice,
        // the other on sloping snow. Support both instead of extending the slope.
        if (m.li && m.y < BAL.WATER_Y + 0.3) {
          const a = m.yaw + turn * m.li + (m.art === 'fallVR' ? -0.65 : 0);
          const dx = 0.5 * sin(a), dz = 0.5 * cos(a);
          const head = max(BAL.WATER_Y, w.hAt(m.x + dx, m.z + dz));
          const feet = max(BAL.WATER_Y, w.hAt(m.x - dx, m.z - dz));
          const edge = min(head, feet) === BAL.WATER_Y ? min(0.08, 0.18 * abs(head - feet)) : 0;
          m.y += m.li * max(0, (head + feet) / 2 + edge - m.y);
        }
        if (m.li) { m.dienst = null; m.will = undefined; zeichne(u, m, ANIM[m.art], m.li * animInfo(u.kind, m.art).dur, turn * m.li); continue; }
      }
      zeichne(u, m);
    }
    // Wer die Karte verlässt oder in etwas anderem aufgeht (Leiterträger), verblasst, statt in einem Bild zu fehlen. Tote und zerbrochenes Gerät haben ihre eigene Szene
    const G = this.geister ||= []; for (const u of vor) if (!UNITS[u.u]?.engine && w.unit(u.id) !== u && !(u.u === 'ladder' && w.ladders.some(l => l.up < 0.25 && hypot(l.x + 0.5 - u.x, l.z + 0.5 - u.z) < 3))) { const m = this.mem.get(u.id); if (m && (u.hp > 0 || m.doppelt) && m.sicht > 0 && G.length < 60 && !G.includes(u)) G.push(u); } for (let i = G.length - 1; i >= 0; i--) { const u = G[i], m = this.mem.get(u.id); if (!m || w.unit(u.id) === u) { G.splice(i, 1); continue; } u.ox = u.x; u.oy = u.y; u.oz = u.z; laufe(m, u, u.x, u.y, u.z, T, true); insBild(u, m); if (m.sicht > 0) zeichne(u, m); else G.splice(i, 1); }
    o.rx = o.rz = o.ry = o.schwung = 0; o.fade = 0; o.frei = false; o.schritt = 1; this.nid = w.nid;
    o.wz = o.trage = o.auf = o.gaze = null; o.bleibt = o.fest = o.lang = o.rueck = o.nick = 0; // was handgriff() dem Letzten gesetzt hat, gilt nicht für Waffenpyramide, Maurer und Kapitelfiguren
    if (w.notbau?.length || this.abgelegt) { this.abgelegt = w.units.some(flickt); pyramide(F, w, this.mem, o, teamRGB, this.time); }
    drawFeasts(w, this.buildings, _fr); drawBaenke(w, this.buildings, _fr); this.wuchs?.draw(this.time, this.buildings, this.rig.view, _fr, this.game);
    posten(this, add, w, T);
    this.buildings.flush();
    drawCrew(this.buildings, add); this.walls.bauschau?.maurer(add, o, ANIM, T);
    this.kapitel?.figuren(add, o, ANIM, T, F); o.tracht = undefined; o.rank = 0; this.buildings.herds(add, a); if (S) { this.buildings.engines((...q) => S.add(...q), a); for (const b of this.buildings.vis) if (b.t === 'siegetent' && b.eng) S.add(b.eng, b.cx, w.hAt(b.cx, b.cz + 2.4), b.cz + 2.4, 0, { build: min(1, (b.bp || 0) / (UNITS[b.eng].build || 1)), phase: 0, team: teamRGB(w, b.pl), seed: 0.5 }); } // Geraet im Bau waechst Balken fuer Balken
    if (this.getier?.w === w) { this.getier.draw(add, T, a, this.rig.view, _fr); drawMarkthaendler(add, w, T, this.rig.view, (x, z) => w.hAt(x, z), this.mem); } // in der Kopie einer Zwischenszene nicht: Dort stellt der Kameramann jeden, der im Bild ist, und danach geht es hier weiter, wo es stand
    if (S) for (const l of w.ladders) if (l.k === 'ladder') { M.davor(l.tx, l.tz, l.x, l.z, 0.5, P); const x = P[0], z = P[1], y = w.hAt(x, z), h = w.top[(l.tz | 0) * w.N + (l.tx | 0)] - y; _sp.center.set(x, y + h * 0.5, z); _sp.radius = max(3, h * 0.5 + lang); if (!_fr.intersectsSphere(_sp)) continue; S.add('ladderUp', x, y, z, Math.atan2(-P[2], -P[3]), { phase: 0, id: l.id, up: l.up < 1 ? min(1, l.up + 0.04 * a) : 1, h, team: teamRGB(w, l.pl), seed: hash2(l.id, 1, 1) }); }
    this.sturm?.figuren(add, o, S, T, a); if (S && w.rolls) for (const r of w.rolls) { const s = r.v * 0.1 * a, x = r.x + r.dx * s, z = r.z + r.dz * s, y = w.hAt(x, z); _sp.center.set(x, y + 0.35, z); _sp.radius = max(2, (r.w || 2) * 0.6 + 1.5); if (!_fr.intersectsSphere(_sp)) continue; S.add('log', x, y, z, Math.atan2(r.dx, r.dz), { roll: (r.r || 0) + s, w: r.w }); }
    const Q = this.ratten ||= new WeakMap(), K = this.klein ||= new Herde(); K.raeume(T); for (const r of w.rats) if (r.x !== undefined) { _sp.center.set(r.x, w.hAt(r.x, r.z) + 0.2, r.z); _sp.radius = 1.5; if (!_fr.intersectsSphere(_sp)) continue; let n = Q.get(r); if (!n) Q.set(r, n = this.rn = (this.rn || 0) + 1); const m = K.tier(n, r.x, 0, r.z, r.yaw || 0, T, MASSE.ratte), an = m.v > 0.25 ? 'run' : 'idle', t = K.zeige(m, an, T), ry = w.hAt(m.x, m.z); o.team = undefined; o.carry = null; o.id = 4e6 + n; o.seed = hash2(n, 7, 1); o.scale = 1; o.fade = 0; o.boden = ry; add('rat', m.x, ry, m.z, m.yaw, ANIM[an], t, o); } o.boden = undefined; // die Rechnung setzt eine Ratte alle Sekunde um: gezeigt wird ein kurzer Sprint
    // Gefallene: umfallen, liegen bleiben, verblassen. Ihre Uhr geht nach stage.time, wird aber mitgestellt: in der Pause steht sie, gefallen wird im Spieltempo, gelegen in echter Zeit
    const ds = this.time - (this.zeit ?? this.time); this.zeit = this.time; const fallDt = sp ? ds * min(1.6, 0.6 + 0.4 * sp) : 0; for (const d of this.dead) d.t += ds * (1 - (this.time - d.t < 2 ? sp : min(1, sp)));
    for (let i = this.dead.length - 1; i >= 0; i--) { const d = this.dead[i], t = this.time - d.t, D = max(this.liegen, d.dauer || 0); if (t > D) { this.dead.splice(i, 1); continue; } o.team = d.team; o.tracht = (d.fem !== undefined && trachtNach(d.kind, d.fem)) || w.pl[d.pl]?.partei || undefined; o.carry = null; o.style = 0; o.rank = d.gr || 0; o.id = d.id; o.seed = d.seed; o.scale = d.fallScale ?? 1; o.fade = clamp(max((t - D + 3) / 3, d.neu ? 1 - t / 0.2 : 0), 0, 1); const q = min(1, max(0, t) / 0.5), k = q * q * (3 - 2 * q), f = 0.13 * (1 - Math.exp(-max(0, t) / 0.13)), L = F.lagen?.get(d.id); /* stürzt gerade von Mauer oder Leiter: seine Bahn kommt aus sturm-leiter.js, die Haltung geht in der des Lebenden weiter */ P[0] = d.x + (d.sx || 0) * k + (d.vx || 0) * f; P[1] = d.z + (d.sz || 0) * k + (d.vz || 0) * f; P[2] = d.yaw + (d.dreh || 0) * k;
      if (d.up && !L) {
        o.fade = max(o.fade, this.settleBody(d, fallDt));
        if (o.fade === 1) continue;
        if (d.towerOffset) { P[0] += d.towerOffset[0] * k; P[1] += d.towerOffset[1] * k; }
        M.liegt(P, k);
      }
      if (!L) { _sp.center.set(P[0], d.y + 0.4, P[1]); _sp.radius = 2.0; if (!_fr.intersectsSphere(_sp)) continue; }
      o.boden = d.up || L ? undefined : d.y;
      add(gestalt(d), P[0], d.y - (d.sink || 0), P[1], P[2], ANIM[d.art || 'fall'], t * (d.tempo || 1), o); } o.boden = undefined; o.rank = 0; // jeder Sturz bleibt in seiner letzten Haltung liegen, in Schlachten länger
    if (this.getier?.w === w) this.tierleben.ende(_fr, this.rig.view, this.getier); // Vogelschwaerme
    hingestellt(this); F.end(); S?.end(); if (this.mem.size > w.units.length + 400) for (const [id, m] of this.mem) if (this.time - m.t > 20) this.mem.delete(id);
  }

  // ---------- Anzeigen: Auswahl, Lebensbalken, Bauvorschau ----------
  // Steht zwischen Kamera und Figur eine Mauer, ein Turm oder ein Tor? Dann bleibt der Balken weg, sonst schwebt er auf dem Stein
  dahinter(w, m) {
    const c = this.camera.position, mx = m.x, my = m.y + 0.9, mz = m.z, X = c.x - mx, Z = c.z - mz, l = Math.hypot(X, Z) || 1, st = (c.y - my) / l, ux = X / l, uz = Z / l;
    const N = w.N, wk = w.wk, top = w.top, occ = w.occ;
    for (let s = 0; s < 9; s += 0.6) { const x = mx + ux * s, z = mz + uz * s; if (x < 0 || z < 0 || x >= N || z >= N) return false; const i = (z | 0) * N + (x | 0); let h = -99; if (wk[i]) h = top[i]; else { const oid = occ[i]; if (oid) { const b = w.bld(oid), bt = b && BLD[b.t].top; if (bt) h = b.y + (b.top ?? bt); } } if (h > my + st * s) return true; } return false;
  }
  signs(dt, w, g, a) {
    const o = this._o;
    const O = this.over, sel = this._selSet ||= new Set(); sel.clear(); for (let i = 0; i < g.sel.units.length; i++) sel.add(g.sel.units[i]); const rel = pl => (pl === g.me ? 'own' : pl === -1 ? 'neutral' : w.friend(pl, g.me) ? 'ally' : 'foe'), all = g.settings?.healthBars === 'all'; O.begin(); if (g.still) { O.end(); O.update(dt, this.camera); return; } // Menühintergrund: keine Abzeichen und Balken
    this.vb.zeichen(dt, w, g, O, g.sel.units); const G = this.vb._g || this.vb.gefasst(g.sel.units); /* zeichen() hat sie eben gezählt */ // ganze Fähnlein tragen Rechteck und Banner statt Ringen und Balken je Mann
    // At overview zoom, keep the selection rings without stacking full bars across the ranks.
    const compact = !all && !G.size && sel.size >= 64 && this.rig.view.dist >= 48, hover = g.hover?.unit;
    for (const u of this.seen) {
      const m = this.mem.get(u.id); if (!m || (m.stube && w.foe(u.pl, g.me)) || this.sturm?.verhuellt(m.x, m.z)) continue;
      const s = sel.has(u.id) && !G.has(u.vb), hov = hover === u.id; if (!s && !hov && !all && (u.vb || !u.mil || u.hp >= u.mhp) && !u.tb && u.u !== 'lord' && !u.vip) { m.ring = 0; const v = u.hp / u.mhp; m.balken = m.balken === undefined || v > m.balken ? v : m.balken + (v - m.balken) * min(1, dt * 7); continue; } // der gewöhnliche Fall in der Schlacht: nichts zu zeigen, nur der Balken läuft im Stillen mit
      const d = UNITS[u.u], patient = isFieldPatient(w, u), r = patient ? 0.9 : d?.engine ? 1.2 : BIG.has(u.kind) ? 0.62 : u.u === 'civ' ? 0.34 : 0.4, h = d?.engine ? 2.6 : BIG.has(u.kind) ? 1.75 : 1.15;
      if ((s || hov) && !(this.rig?.lief && this.rig.id === u.id)) { const q = m.ring = min(1, (m.ring || 0) + dt * 7), e = 1 - (1 - q) ** 3; O.ring(m.x, m.y + 0.03, m.z, r * (1.35 - 0.35 * e), rel(u.pl), hov && !s ? { a: (u.u === 'civ' ? 0.42 : 0.55) * e } : this.vb.geflohen?.has(u.vb) ? { a: 0.45 * e } : q < 1 ? { a: e } : undefined); } else m.ring = 0;
      const voll = u.hp / u.mhp; m.balken = m.balken === undefined || voll > m.balken ? voll : m.balken + (voll - m.balken) * min(1, dt * 7); /* Rings settle, health bars trail damage. */
      const hideFull = compact && s && !hov && u.pl === g.me && !u.vb && u.hp >= u.mhp &&
        !d?.hero && !d?.engine && !patient && !u.tb && !u.gr;
      const flucht = s && !hov && !all && this.vb.geflohen?.has(u.vb); // ein Balken je fliehendem Fähnlein steht am Banner, dreißig einzelne verdecken einander
      if (u.mil && !hideFull && !flucht && (s || hov || u.vip || ((all || (!u.vb && u.hp < u.mhp && w.t - (u.ht || -999) < 60)) && !this.dahinter(w, m)))) O.bar(m.x, m.y + h, m.z, m.balken, rel(u.pl), u.u === 'lord' ? 46 : u.vip ? 36 : d?.engine ? 44 : 26, (s || hov) && u.gr > 0 ? RANGZ[u.gr] : undefined);
      if ((s || hov) && u.mil && !patient && (!u.up || m.stube) && (u.pl === g.me || (u.pl >= 0 && w.friend(u.pl, g.me)))) O.xray(m.x, m.y, m.z, m.yaw, rel(u.pl), BIG.has(u.kind) ? { mounted: true } : undefined);
      if (u.tb && u.pl === g.me) O.badge(m.x, m.y + h + 0.45 + 0.05 * sin(this.time * 5 + u.id), m.z, 'taub', 'warn', 26);
      if (u.u === 'lord' && u.hp > 0) O.badge(m.x, m.y + h + 0.35, m.z, 'crown', rel(u.pl), 22);
      else if (u.vip && u.hp > 0) O.badge(m.x, m.y + h + 0.35, m.z, 'star', rel(u.pl), 20);
    }
    const b = g.sel.bld && w.bld(g.sel.bld); if (b) { O.tiles(this.edge(b), { color: rel(b.pl), a: 0.5 }); if (b.rx !== undefined && b.pl === g.me) { O.marker('rally', b.rx, b.rz, 'own'); O.line([[b.cx, b.cz], [b.rx, b.rz]], 'own'); } const R = this.reach(b); if (R) O.circle(b.cx, b.cz, R, rel(b.pl)); }
    const hb = g.hover?.bld && w.bld(g.hover.bld); if (hb && hb !== b && !g.mode && !(this.rig?.lief && this.rig.view.dist < 14)) O.tiles(this.edge(hb), { color: rel(hb.pl), a: 0.28 });
    for (const q of this.buildings.vis) if (q.hp < q.mhp * 0.995 && q.prog >= 1 && (q === b || q === hb || w.t - (q.hitT || -999) < 80 || all)) O.bar(q.cx, this.buildings.topOf(q) + 0.5, q.cz, q.hp / q.mhp, rel(q.pl), 52);
    const zb = this.rig?.zeigt && w.bld(this.rig.zeigt); if (zb && zb !== b) O.tiles(this.edge(zb), { color: 'own', a: 0.6 }); // „Haus zeigen“ beim Folgen
    if (g.sel.wall) { const [x, z] = g.sel.wall; O.tiles([[x, z]], { color: 'own', a: 0.6, y: this.krone, ort: this.kronort }); }
    this.draft(g, w, O); this.extra?.(O); this.weiser?.(O); this.marken?.(O); this.lichten(g, w); O.end(); O.update(dt, this.camera);
  }
  // Kronen geben frei, worum es gerade geht. Lichtung 0: Bauvorschau, Mauerzug oder der Bau, auf dem der Zeiger einen Augenblick ruht (sonst atmet der Wald bei jeder Mausbewegung), Lichtung 1: der gewählte Bau, sonst der zuletzt gesetzte (frisch: { w, id }, setzt controls.js), damit die neue Hütte im Wald ohne Suchen zu finden ist.
  // Ein Bau bekommt sie nur, wenn ihn die Kronen wirklich verstecken, mehr als ein Viertel von ihm: Sonst kahlte jeder Hofbaum aus, an dessen Haus der Zeiger vorbeikommt. Von weit oben stört der Wald nicht
  lichten(g, w) {
    const F = this.flora; if (!F?.lichte) return; const m = g.mode, nah = this.rig.view.dist < 75, h = nah ? g.hover : null, t = performance.now(), ZU = this._zu ||= [0, 0, 0, 0, false], wald = (x, z) => F.umfeld(x, z, 18)[0] > 0; let q = null;
    const frei = (i, b) => {
      if (!b || !nah) return ZU; const L = (this.deckung ||= [{}, {}])[i], k = min(7, this.buildings.topOf(b) - b.y); if (L.b !== b || t - L.t > 250) { L.an = F.verdeckt(b.cx, b.y, b.cz, b.w, b.d, k) > (L.b === b && L.an ? 0.1 : 0.25); L.b = b; L.t = t; }
      return L.an ? [b.cx, b.y + k * 0.45, b.cz, max(hypot(b.w, b.d) / 2, k * 0.55) + 0.2] : ZU;
    };
    if (h && m?.k === 'build' && m.x !== undefined) { const [W, D] = w.dims(m.b, m.rot || 0), x = m.x + W / 2, z = m.z + D / 2; q = [x, (m.y ?? w.hAt(x, z)) + 1.1, z, hypot(W, D) / 2 + 0.3, wald(x, z), true]; } else if (h && (m?.k === 'engine' || m?.k === 'wall')) q = [h.x, w.hAt(h.x, h.z) + 1, h.z, m.k === 'wall' ? 2.4 : 2.8, wald(h.x, h.z)];
    const id = h?.bld || 0; const U0 = this.unter ||= { id: -1, t: 0 }; if (U0.id !== id) { U0.id = id; U0.t = t; } F.lichte(0, ...(q || frei(0, id && t - U0.t > 120 && w.bld(id)))); const n = this.frisch; F.lichte(1, ...frei(1, w.bld(g.sel.bld) || (n?.w === w && w.bld(n.id))));
  }
  krone = (x, z) => { const w = this.world, i = z * w.N + x; return w.wk[i] ? w.top[i] + (w.wk[i] > 1 ? 0.45 : 0.1) : null; }; // Marken auf einer Mauer liegen oben, sonst stecken sie darin
  kronort = (x, z) => { const P = this._k ||= [0, 0, 0, 0]; return this.walls.aufMauer(x + 0.5, z + 0.5, P) ? [P[0] - 0.5, P[1] - 0.5] : null; }; // und dort, wo die Mauer gezeichnet ist (mauer-wuchs.js)
  edge(b) { const L = []; for (let z = 0; z < b.d; z++) for (let x = 0; x < b.w; x++) if (!x || !z || x === b.w - 1 || z === b.d - 1) L.push([(b.x | 0) + x, (b.z | 0) + z]); return L; }
  reach(b) { const D = BLD[b.t], m = D.engine && MOUNTED[D.engine]; return m ? m.rng + Math.min(4, Math.max(0, ((b.y || 0) - this.world.hAt(b.cx, b.cz)) * 0.4)) : D.job?.range || D.range || 0; }
  // Fruchtbarer Boden im Bild, solange ein Feld gebaut wird: sonst sucht man ihn mit dem Zeiger ab
  acker(g, w) {
    const v = this.rig.view, k = `${v.x >> 2},${v.z >> 2},${v.dist >> 3},${w.blds.length}`; if (this._ak === k) return this._acker; this._ak = k; const N = w.N, R = min(46, 14 + v.dist * 0.55) | 0, L = []; for (let z = max(0, (v.z | 0) - R); z < min(N, v.z + R) && L.length < 2600; z++) for (let x = max(0, (v.x | 0) - R); x < min(N, v.x + R); x++) { const i = z * N + x; if (FERTILE.has(w.map.ter[i]) && !w.occ[i] && !w.wk[i] && !w.moat[i]) L.push([x, z]); } return this._acker = L;
  }
  draft(g, w, O) {
    const m = g.mode, h = g.hover; this.terrain.setGrid(!!m && (m.k === 'build' || m.k === 'wall') && g.settings?.grid !== false); if (!m || m.k !== 'build' || !h || m.x === undefined) { O.ghost(null); }
    if (!m) return; if (m.k === 'engine' && m.gefahrBld) { const b = w.bld(m.gefahrBld), M = b && MOUNTED[BLD[b.t].engine]; if (b && M) O.circle(b.cx, b.cz, M.rng + Math.min(4, Math.max(0, ((b.y || 0) - w.hAt(b.cx, b.cz)) * 0.4)), 'warn'); } if (m.k === 'build' && BLD[m.b]?.need?.fertile) O.tiles(this.acker(g, w), { color: 'good', a: 0.32 }); if (m.k === 'build' && m.x !== undefined) { const [W, D] = w.dims(m.b, m.rot || 0), cx = m.x + W / 2, cz = m.z + D / 2, y = m.y ?? w.hAt(cx, cz); const form = turmform(w, g.me, m.b), tuer = form && BLD[m.b].tower && m.b !== 'lookout' ? w.tuer({ t: m.b, x: m.x, z: m.z, w: W, d: D, rot: m.rot || 0 }) : null; const P = this._w ||= [0, 0, 0, 0], an = BLD[m.b].onWall && this.walls.aufMauer(cx, cz, P); /* Kessel und Feuerkorb auf der gezeichneten Mauer */ O.ghost(this.buildings.ghost(m.b, 0, w.pl[g.me]?.bauweise, form, g.me, wuchs(w, g.me, m.b, form)), an ? P[0] : cx, y, an ? P[1] : cz, tuer ? Math.atan2(tuer[2], tuer[3]) / (PI / 2) : m.rot || 0, m.why ? 0 : m.rat ? 0.5 : 1, { team: teamRGB(w, g.me) }); const L = []; for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) L.push([m.x + x, m.z + z]); O.tiles(L, m.rat && !m.why ? { color: 'warn', pattern: 'dots' } : { ok: !m.why }); if (m.rat && !m.why && m.rat.kacheln.length) O.tiles(m.rat.kacheln.slice(0, 400), { color: 'warn', a: 0.45 }); const J = BLD[m.b], M = J.engine && MOUNTED[J.engine]; const R = M ? M.rng + Math.min(4, Math.max(0, ((m.y ?? y) - w.hAt(cx, cz)) * 0.4)) : J.job?.range || J.range; if (R) O.circle(cx, cz, R, 'own'); }
    if (h && m.k === 'wall' && m.ansatz) { const [x, z] = m.ansatz, [X, Z] = this.kronort(x, z) || m.ansatz; O.ring(X + 0.5, max(w.top[z * w.N + x], w.hAt(x + 0.5, z + 0.5)) + 0.06, Z + 0.5, 0.6, 'free'); } if (m.k === 'wall' && m.list) O.walls(m.list, { k: m.w, ok: m.ok }); if (m.k === 'raze' && m.list) O.tiles(m.list, { ok: false, y: this.krone, ort: this.kronort }); if (m.k === 'repair' && m.list) O.tiles(m.list, { color: 'good', a: 0.8, y: this.krone, ort: this.kronort });
    if (h && m.k === 'rally') O.marker('rally', h.x, h.z, 'own'); if (h && m.k === 'engine') { const x = Math.round(h.x) - 1, z = Math.round(h.z) - 1, L = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) L.push([x + i, z + j]); O.tiles(L, { ok: !m.why }); const d = UNITS[m.e]; if (d?.rng) O.circle(h.x, h.z, d.rng, 'own'); }
  }
  ping(kind, x, z, color) { this.over?.ping(kind, x, z, color); }

  // ---------- Zeigen und Treffen ----------
  ray(px, py) { const [W, H] = this.camera.userData.px || [innerWidth, innerHeight]; _n2.set(px / W * 2 - 1, 1 - py / H * 2); _ray.setFromCamera(_n2, this.camera); return _ray.ray; }
  screen(x, y, z) { const [W, H] = this.camera.userData.px || [innerWidth, innerHeight]; _v.set(x, y, z).project(this.camera); return [(_v.x + 1) * W / 2, (1 - _v.y) * H / 2, _v.z]; }
  screenInto(x, y, z, out) { const [W, H] = this.camera.userData.px || [innerWidth, innerHeight]; _v.set(x, y, z).project(this.camera); out[0] = (_v.x + 1) * W / 2; out[1] = (1 - _v.y) * H / 2; out[2] = _v.z; return out; }
  // Fallgruben sieht nur, wem sie gehören, und seine Verbündeten
  geheim(b) { return BLD[b.t].trap === 'pit' && !!this.world?.foe(b.pl, this.game?.me ?? 0); }
  // Was liegt unter dem Zeiger? { x, z, unit, bld, wall }
  // nurMauer: beim Mauerbau zählen nur Mauern, Tore und Türme, beim Abreißen ('abriss') alles außer der Hauptburg. Sonst fängt der Quader von Hauptburg oder Haus den Strahl ab, obwohl man daneben die Mauer sieht
  pick(px, py, nurMauer) {
    const w = this.world; if (!w) return null; const r = this.ray(px, py), g = this.terrain.raycast(r), out = { x: g ? g.x : 0, z: g ? g.z : 0, y: g ? g.y : 0, hit: !!g, unit: 0, bld: 0, wall: null, nah: 9, fern: 0 }; let best = 1e9;
    const s = this._ps ||= [0, 0, 0], t_ = this._pt ||= [0, 0, 0];
    for (const u of this.seen || []) { const m = this.mem.get(u.id); if (!m || u.hp <= 0) continue; const D = UNITS[u.u], h = D?.engine ? 1.0 : BIG.has(u.kind) ? 0.8 : 0.52; this.screenInto(m.x, m.y + h, m.z, s); this.screenInto(m.x, m.y + h * 2, m.z, t_); const R = max(9, abs(t_[1] - s[1]) * (D?.engine ? 1.3 : 1.05)), d = hypot(s[0] - px, (s[1] - py) * 0.8); if (d < R) { const q = d + s[2] * 4 - (u.mil ? 6 : 0); if (q < best) { best = q; out.unit = u.id; const H = abs(t_[1] - s[1]) * 2 || 1, k = min(1, max(-1, (py - s[1]) / (H / 2))); out.nah = hypot(s[0] - px, s[1] + k * H / 2 - py) / H; const c = this.camera.position; out.fern = hypot(m.x - c.x, m.y + h - c.y, m.z - c.z); } } } // nah: Abstand zum Körper in Figurenhöhen, fern: von der Kamera
    // Strahl durch Bauten und Mauern verfolgen, damit hohe Tuerme am Kopf anklickbar sind
    const N = w.N, P = [0, 0, 0, 0], o = r.origin, d = r.direction, far = g ? hypot(g.x - o.x, g.y - o.y, g.z - o.z) : 260; for (let t = max(0, (o.y - 22) / max(0.05, -d.y)); t < far + 0.3; t += 0.22) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = (z | 0) * N + (x | 0), eigen = k => { const a = w.attAt(k % N, (k / N) | 0); return a && a.pl === this.game?.me ? a : null; }; let q = this.walls.kachelBei(x, z, P), au = q >= 0 && y < w.top[q] + 0.9 && eigen(q); if (q >= 0 && (au || y < w.top[q] + 0.35)) { if (!au) au = eigen(q = this.walls.krone(o, d, q, P)); if (au) out.bld = au.id; out.wall = [q % N, (q / N) | 0]; out.x = P[0]; out.z = P[1]; break; } const b = w.occ[i] && w.bld(w.occ[i]); if (b && !this.geheim(b) && !(nurMauer && (b.t === 'keep' || (nurMauer !== 'abriss' && !BLD[b.t].top)))) { const h = this.buildings.topOf(b) - b.y, solid = BLD[b.t].walk === 'open' || BLD[b.t].flat ? 0.5 : h * 0.86; if (y < b.y + solid && this.buildings.dicht(b, x, y, z)) { const top = plattform(b); let k = b.mnt && y > b.y + (top || h) - 0.4 ? b.mnt : b.id; if (top) { const oben = e => { const s = max(t, (b.y + top + e - o.y) / d.y); out.bx = min(b.x + b.w - 0.01, max(b.x, o.x + d.x * s)); out.bz = min(b.z + b.d - 0.01, max(b.z, o.z + d.z * s)); }; if (y > b.y + top - 0.4) for (let e = 0.9; e > 0; e -= 0.15) { oben(e); const a = w.attAt(out.bx, out.bz); if (a && !a.tw && a.pl === this.game?.me) { k = a.id; break; } } oben(0); if (b.form) freiOben(w, b, out); } out.bld = k; break; } } }
    return out;
  }
  // Steht auf diesem Bildpunkt ein Stück des Baus b vor dem, was weit entfernt ist? Fragt das Netz selbst: Durch das offene Tor einer Schmiede sieht man den Schmied, durch ihr Dach nicht
  verstellt(b, px, py, weit) { const r = this.ray(px, py), o = r.origin, d = r.direction, a = (b.rot || 0) * PI / 2, c = Math.cos(a), s = Math.sin(a), x = o.x - b.cx, z = o.z - b.cz; return trifftNetz(this.buildings.modell(b).geo, x * c - z * s, o.y - b.y, x * s + z * c, d.x * c - d.z * s, d.y, d.x * s + d.z * c, weit, this.buildings.standhoehe(b)); } // was im Bild noch fehlt, verdeckt auch nichts
  // Eigene Truppen im Auswahlrechteck
  box(x0, y0, x1, y1, pl) { const L = [], a = min(x0, x1), b = max(x0, x1), c = min(y0, y1), d = max(y0, y1), s = this._ps ||= [0, 0, 0]; for (const u of this.seen || []) { if (u.pl !== pl || !u.mil) continue; const m = this.mem.get(u.id); if (m) { this.screenInto(m.x, m.y + 0.5, m.z, s); if (s[0] >= a && s[0] <= b && s[1] >= c && s[1] <= d) L.push(u.id); } } return L; }
  corners() { if (!this.rig || !this.world) return []; const [W, H] = this.camera.userData.px || [innerWidth, innerHeight]; return [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => { const g = this.rig.ground(x, y); return [g.x, g.z]; }); }

  // ---------- Leistungstest ----------
  // Fährt drei Blicke ab und misst echte Bildzeiten der laufenden Schleife. Liefert { szenen: [{ n, fps, ms, p95, cpu, gpu, scale, tris, calls, leute }], rat }
  async bench({ secs = 4, onStep, solange = () => true } = {}) {
    if (!this.world || !this.rig) return null; const v = { ...this.rig.view }, E = this.engine, auto = E.auto, raf = () => new Promise(ok => requestAnimationFrame(ok)), gemalt = async () => { const n = E.frame, t = performance.now(); do await raf(); while (E.frame === n && da() && performance.now() - t < 1000); }, out = []; const w0 = this.world, da = () => this.world === w0 && !E.lost && solange(), stopp = () => { this.misst = false; E.auto = auto; if (this.world === w0) this.rig.goto(v.x, v.z, { dist: v.dist, yaw: v.yaw, secs: 0 }); return null; }; this.misst = true; E.auto = false; E.setRatio(E.top); // da(): Partie verlassen, Menü zu oder Grafikkarte weg, dann bricht die Messung ab
    const c = this.world.pl[this.game?.me ?? 0], X = c?.sx ?? v.x, Z = (c?.sz ?? v.z) + 6; for (const [n, d, yaw] of [['Übersicht über das Land', 100, v.yaw], ['Burg und Umland', 46, v.yaw + 0.5], ['Mitten im Getümmel', 16, v.yaw - 0.4]]) {
      onStep?.({ n, p: out.length / 3 }); this.rig.goto(X, Z, { dist: d, yaw, secs: 0 }); for (let i = 0; i < 25; i++) await gemalt(); if (!da()) return stopp(); const L = [], t0 = performance.now(); let t = t0; while (performance.now() - t0 < secs * 1000) { await gemalt(); /* gezählt werden gezeichnete Bilder, nicht Bildschirmbilder: 120 Hz zeigen 60 */ const q = performance.now(); L.push(q - t); t = q; if (!da()) return stopp(); this.rig.rotate(0.0016); } L.sort((a, b) => a - b); const S = E.stats, m = L.reduce((a, b) => a + b, 0) / L.length;
      out.push({ n, fps: +(1000 / m).toFixed(1), ms: +m.toFixed(2), p95: +(L[(L.length * 0.95) | 0] || m).toFixed(2), cpu: S.cpu, gpu: S.gpu, scale: S.scale, w: S.w, h: S.h, tris: S.tris, calls: S.calls, leute: this.world.units.length }); }
    stopp(); const mies = Math.min(...out.map(o => o.fps)), soll = 1000 / E.takt.ziel, L = ['low', 'medium', 'high', 'ultra'], i = L.indexOf(E.quality); onStep?.({ n: 'Fertig', p: 1 });
    return { szenen: out, stufe: E.quality, backend: E.stats.backend, rat: mies < soll * 0.8 && i > 0 ? L[i - 1] : mies > soll * 0.965 && i < 3 && Math.max(...out.map(o => o.gpu || 99)) < 8 ? L[i + 1] : null };
  }

  // ---------- Bilder ----------
  // Anzeigen (Ringe, Balken, Raster) bleiben aus Albumbildern und Spielstandsbildern draussen
  photo(o) { const G = this.over?.group, v = G?.visible; if (G) G.visible = false; try { return this.engine.photo(o); } finally { if (G) G.visible = v; } } // gezeichnet wird vor dem ersten Warten, darum sofort wieder an
  async thumb() { const b = await this.photo({ w: 384, h: 216, blur: 0, ss: 1, type: 'image/jpeg' }); return await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(b); }); }
}
void WALLS; void sin; void floor;
