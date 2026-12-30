// Spielkern: haelt Welt, Tempo, Auswahl, Bedienmodus, Einstellungen und Spielstaende.
// Laeuft auch ohne Grafik: new Game() genuegt fuer Tests, Oberflaechen-Entwicklung und Kopfrechnen.
// Die Buehne (js/stage.js) wird als `stage` eingehaengt, der Ton (js/audio/audio.js) als `audio`. Beide sind freiwillig.
import { standbrief } from './data/standbrief.js';
import { World } from './sim/world.js';
import { startMission } from './sim/mission.js';
import { zaehlen } from './sim/people.js';
import { prepare } from './data/missions/prep.js';
import { SCHLUESSEL as FIRNGAU_SCHLUESSEL } from './data/missions/wendepunkte.js';
import { erfasseGefolge, erfasseStammburg, speichereKampagnenstand } from './data/stammburg.js';
import * as BAL from './data/balance.js';
import { UNITS } from './data/units.js';
import { BLD } from './data/buildings.js';
import { Taktmesser } from './core/taktmesser.js';
import { Abschrift } from './core/abschrift.js';
import { generalprobe } from './sim/generalprobe.js';
import { bilanz, aktiv as belagert } from './sim/besatzung.js';
import { FERTIG, buehneBelegt } from './ui/teilen-kit.js';
import { leute, verbandVon } from './sim/verband.js';
import { wankt } from './sim/moral.js';
import { WORT } from './data/schlacht.js';
import { SCHLACHT } from './data/schlacht.js';
import { applyFieldTerrain, applyFieldWeather, fieldSightRange } from './data/field-maps.js';
import { initDoktrin, applyFactionOnSpawn } from './sim/field-doktrin.js';
import { spawneStammheer, stammheerNachSchlacht } from './sim/stammheer.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const LS = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* egal */ } } };

const buchVon = M => M && (M.buch || (M.kind === 'marienburg' ? 'buch-marienburg' : null)); // Ablage der Kampagne, in der Notizen weiterleben
const spielerfach = slot => !slot.startsWith('auto') && slot !== 'bauhuette'; // automatische Sicherungen und Rückmeldungen separat behandeln
export const SETTINGS = {
  quality: 'high', scale: 'auto', vol: { master: 0.8, music: 0.55, sfx: 0.8, voice: 0.9, amb: 0.7 }, edge: true, invert: false, rotInvert: false, panSpeed: 1, zoomSpeed: 1, colorblind: false, uiScale: 1, showFps: false, tips: true, speech: false,
  fps: 0, pad: 'auto', daylight: 'cycle', gore: false, autosave: 3, pauseOnBlur: false, confirmRaze: true, shake: true, healthBars: 'hurt', grid: true, szenen: 'neu',
};
const merge = (a, b) => { const o = { ...a }; for (const k in b || {}) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? merge(a[k], b[k]) : b[k]; return o; };

// ---------- Ablage fuer Spielstaende: IndexedDB, sonst Arbeitsspeicher ----------
class Store {
  constructor() { this.mem = new Map(); this.db = null; }
  // Ging die Ablage erst spät auf, wandert nach, was bis dahin nur im Arbeitsspeicher lag
  async nachtragen() { for (const [k, o] of [...this.mem]) try { await this.run(k.slice(0, k.indexOf(':')), 'readwrite', s => s.put(o)); this.mem.delete(k); } catch { return; } }
  open() {
    if (this.ready) return this.ready;
    return this.ready = new Promise(ok => {
      if (typeof indexedDB === 'undefined') return ok(null);
      try { const r = indexedDB.open('mauerkrone', 1), t = setTimeout(() => ok(null), 4000); r.onupgradeneeded = () => { r.result.createObjectStore('saves', { keyPath: 'slot' }); r.result.createObjectStore('misc', { keyPath: 'id' }); }; r.onsuccess = () => { clearTimeout(t); this.db = r.result; ok(this.db); this.nachtragen(); }; r.onerror = r.onblocked = () => { clearTimeout(t); ok(null); }; } catch { ok(null); }
    });
  }
  async run(store, mode, fn) { const db = this.db || await this.open(); if (!db) return undefined; return new Promise((ok, no) => { try { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('Speicher voll')); } catch (e) { no(e); } }); }
  async put(store, o) { const id = store + ':' + (o.slot ?? o.id); if (!(this.db || await this.open())) { this.mem.set(id, o); return 'fluechtig'; } await this.run(store, 'readwrite', s => s.put(o)); return true; }
  async get(store, id) { if (!(this.db || await this.open())) return this.mem.get(store + ':' + id); return this.run(store, 'readonly', s => s.get(id)); }
  async all(store) { if (!(this.db || await this.open())) return [...this.mem.entries()].filter(([k]) => k.startsWith(store + ':')).map(e => e[1]); return this.run(store, 'readonly', s => s.getAll()); }
  async del(store, id) { if (!(this.db || await this.open())) { this.mem.delete(store + ':' + id); return; } await this.run(store, 'readwrite', s => s.delete(id)); }
}
const zip = async s => { if (typeof CompressionStream === 'undefined') return s; const r = new Blob([s]).stream().pipeThrough(new CompressionStream('gzip')); return new Uint8Array(await new Response(r).arrayBuffer()); };
const unzip = async d => { if (typeof d === 'string') return d; return new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); };

// A trigger alone is not evidence that the scene finished. Old saves only have log entries.
function restoreJournal(w, keep, player) {
  const key = 'szene:';
  const ids = keep?.sceneJournal ?? keep?.log?.filter(m =>
    typeof m.id === 'string' && m.id.startsWith(key) && m.pl === player &&
    (m.a === 'gesehen' || m.a === 'übersprungen')).map(m => m.id.slice(key.length));
  if (!w.mission || !Array.isArray(ids)) return new Set();
  return new Set(ids.filter(id => typeof id === 'string' && id.startsWith(w.mission.id + '.') && w.flags[id]));
}

// The simulation reports the first refusal. Use the same card numbers as the HUD.
function fieldOrderNotice(w, me, c, r) {
  if (w.mission?.id !== 'field' && !w.mission?.feldSchlacht) return r.why;
  const formed = c.t === 'verband';
  const individual = c.t === 'order' && ['move', 'stop', 'amove', 'att'].includes(c.o);
  if (!individual && !(formed && ['vor', 'sturm', 'halten', 'stell', 'zurueck'].includes(c.o))) return r.why;
  // Partial unit orders already carry a numbered reason instead of a generic one.
  if (r.why !== WORT.nein.flieht && r.why !== WORT.nein.wankt && (formed || !r.ok)) return r.why;

  const ids = new Set(formed ? [c.vb].flat() : c.ids.map(id => w.unit(id)?.vb));
  const groups = w.vb.filter(v => v.pl === me && ids.has(v.id));
  const attack = ['vor', 'sturm', 'amove', 'att'].includes(c.o);
  const shaken = [], fallingBack = [], routed = [];
  for (const v of groups) {
    if (v.ph === 'flieht') routed.push(v.nr);
    else if (attack && wankt(v)) {
      if (v.ph === 'weicht' && v.bef !== 'zurueck') fallingBack.push(v.nr);
      else shaken.push(v.nr);
    }
  }
  const refused = shaken.length + fallingBack.length + routed.length;
  // Do not attribute an unrelated rejection (e.g. no path) to morale.
  if (!refused || (formed && refused !== groups.length - (r.n ?? 0))) return r.why;

  const parts = [];
  if (formed && r.ok) parts.push(`${r.n} von ${groups.length} ${r.n === 1 ? 'folgt' : 'folgen'}.`);
  else if (r.ok) parts.push('Nicht alle folgen.');
  else if (refused > 1) parts.push('Niemand folgt.');
  function describe(numbers, singular, plural) {
    if (!numbers.length) return;
    numbers.sort((a, b) => a - b);
    const list = numbers.length >= 3 && numbers.at(-1) - numbers[0] === numbers.length - 1
      ? `${numbers[0]} bis ${numbers.at(-1)}` : new Intl.ListFormat('de').format(numbers.map(String));
    parts.push(`Fähnlein ${list} ${numbers.length === 1 ? singular : plural}.`);
  }
  describe(shaken, 'wankt', 'wanken');
  describe(fallingBack, 'weicht zurück', 'weichen zurück');
  describe(routed, 'flieht', 'fliehen');
  return parts.join(' ');
}

export class Game {
  constructor({ stage = null, audio = null } = {}) {
    this.world = null; this.me = 0; this.speed = 2; this.last = 2; this.paused = false; this.sel = { units: [], bld: 0, wall: null }; this.mode = null; this.hover = null; this.setup = null; this.groups = Array.from({ length: 10 }, () => []);
    this.stage = stage; this.audio = audio; this.store = new Store(); this.fns = new Map(); this.acc = 0; this.alpha = 0; this.simMs = 0; this.log = []; this.autoN = +LS.get('mauerkrone.auto') || 0; this.autoT = 0; this.vor = {}; this.echt = {}; this.busy = false; this.szene = null; // szene: läuft gerade eine Zwischenszene? Dann schweigen die Geräusche der stehenden Partie
    this.manuellePause = false;
    this.sceneJournal = new Set();
    this.pendingSaves = new Map(); this.quickPrompt = null;
    this.takt = null; this.schrift = null; this.bild = null; // Taktmesser der laufenden Partie, Spielstand in Arbeit, letztes Vorschaubild dieser Partie
    let s = null; try { s = JSON.parse(LS.get('mauerkrone.settings') || 'null'); } catch { /* unlesbar */ } this.settings = merge(SETTINGS, s); delete this.settings.backend; // die Grafikschnittstelle wird nie gemerkt, nur je Aufruf erzwungen (?gl)
  }
  // ---------- Ereignisse ----------
  on(ev, fn) { (this.fns.get(ev) || this.fns.set(ev, new Set()).get(ev)).add(fn); return () => this.fns.get(ev)?.delete(fn); }
  emit(ev, a) { const f = this.fns.get(ev); if (f) for (const fn of [...f]) try { fn(a); } catch (e) { console.error('[' + ev + ']', e); } }
  toast(txt, lvl = 2) { if (txt) this.emit('toast', { txt, lvl }); }
  play(id, o) { this.audio?.play?.(id, o); }

  get p() { return this.world ? this.world.pl[this.me] : null; }
  get view() { return this.gast?.davor || this.stage?.rig?.view || { x: this.world?.pl[this.me]?.sx || 0, z: this.world?.pl[this.me]?.sz || 0, dist: 40, yaw: 0, pitch: 0.8 }; }
  get stats() { const e = this.stage?.engine?.stats; return { fps: 0, ms: 0, quality: this.settings.quality, scale: 1, backend: '-', tris: 0, calls: 0, ...(e || {}), sim: +this.simMs.toFixed(2), simMax: +(this.takt?.spitze(600) || 0).toFixed(2), units: this.world?.units.length || 0 }; }
  corners() { return this.stage?.corners?.() || []; }

  // ---------- Partie ----------
  // Misslingt ein Start: halb Aufgebautes wegräumen und Bescheid geben, damit niemand im Ladebild festsitzt. war = Partie davor
  gescheitert(war) { this.emit('loading', null); if (this.world && this.world !== war) this.quit(); else this.emit('fehlstart'); }
  async start(setup) {
    if (this.busy) return false; this.busy = true; const war = this.world;
    try {
      this.emit('loading', { p: 0.05, txt: 'Das Land wird vermessen', setup }); await this.breathe();
      let map = setup.map; if (map && map.gen) { const { generate } = await import('./sim/mapgen.js'); map = generate(map.gen); }
      this.emit('loading', { p: 0.3, txt: 'Die Burgherren ziehen ein' }); await this.breathe();
      const buch = buchVon(setup.mission), notizen = buch && await this.keep(buch), w = new World(map, { players: setup.players || [{ name: 'Burgherr' }], settings: buch ? { ...setup.opt, buch: notizen || { notiz: {}, kapitel: {} } } : setup.opt || {}, seed: setup.opt?.seed });
      if (setup.mission) {
        startMission(w, setup.mission);
        const istFeld = w.mission.id === 'field' || !!w.mission.feldSchlacht;
        if (istFeld) applyFieldTerrain(w, w.mission.battlefield);
        prepare(w, setup.mission);
        if (istFeld) {
          if (w.mission.wetter || w.mission.zeit) applyFieldWeather(w, w.mission.wetter || 'klar', w.mission.zeit || 'mittag');
          if (w.mission.wetter || w.mission.zeit) w.mission.sichtWeite = fieldSightRange(w, SCHLACHT.SICHT);
          if (w.mission.stammheer) {
            const spawned = spawneStammheer(w, w.mission.stammheer, w.mission.karteInfo || {});
            w.mission.stammStartZahl = spawned.unitIds.length;
          }
          if (w.mission.vorbereitung || w.mission.doktrin || w.pl.some(q => q.partei)) initDoktrin(w);
          for (const u of w.units) if (u.mil && w.pl[u.pl]?.partei) applyFactionOnSpawn(w, u, u.pl);
        }
      } // prepare: fertige Burgen, Dörfer und Besatzungen der Mission
      else if (setup.kind === 'sandbox' && setup.burgstart) (await import('./burgstart.js')).uebernehmen(w, setup);
      if (setup.fehde) (await import('./fehde.js')).aufstellen(w, setup.fehde); // Burgduell: die Burg aus dem Brief samt Besatzung und das Heer davor
      for (const p of w.pl) if (p.goods) { zaehlen(w, p); p.stats.built = 0; } // was schon stand, hat niemand errichtet
      this.setup = setup; await this.attach(w); return true;
    } catch (e) { console.error(e); this.toast('Die Partie konnte nicht gestartet werden: ' + e.message, 3); this.gescheitert(war); throw e; } finally { this.busy = false; }
  }
  breathe() { return new Promise(ok => (typeof requestAnimationFrame === 'undefined' ? setTimeout(ok, 0) : requestAnimationFrame(() => setTimeout(ok, 0)))); }
  async attach(w, keep) {
    if (w.pl.some(p => p.ai)) { try { const m = await import('./sim/ai.js'); w.ai = m.aiTick; m.aiStart?.(w); } // Baupläne der Gegner entstehen hinter dem Ladebild, nicht als Ruckler im Spiel
       catch (e) { console.warn('KI fehlt noch:', e.message); } }
    this.quickPrompt = null;
    w.ready(); this.bild = keep?.bild || null; this.world = w; this.me = Math.max(0, w.pl.findIndex(p => !p.ai)); this.acc = 0; this.alpha = 0; this.sel = { units: [], bld: 0, wall: null }; this.mode = null; this.hover = null; this.groups = keep?.groups || Array.from({ length: 10 }, () => []); this.log = keep?.log?.slice() || []; this.autoT = now(); this.wk = w.time().week; this.done = !!w.over;
    this.sceneJournal = restoreJournal(w, keep, this.me);
    this.lichttag();
    this.chronik = null; if (FERTIG.chronik) try { const { Chronik } = await import('./chronik.js'); this.chronik = new Chronik(w, this.me, keep?.chronik, { mitte: this.setup?.fehde ? 1 : this.me }); } catch (e) { console.warn('Chronik:', e.message); } // schreibt mit, wie die Burg wächst (Zeitraffer)
    if (this.stage) { this.emit('loading', { p: 0.5, txt: 'Steine werden gestapelt' }); await this.breathe(); await this.stage.attach(w, this, (p, txt) => this.emit('loading', { p: 0.5 + p * 0.45, txt: p < 1 ? txt : 'Die Turmuhr wird aufgezogen' })); if (keep?.view) this.stage.rig.goto(keep.view.x, keep.view.z, { dist: keep.view.dist, yaw: keep.view.yaw, tilt: keep.view.tilt, secs: 0 }); await this.einlaufen(w); }
    w.messer = this.takt = new Taktmesser(); w.ev.length = 0;
    // Schon beim ersten speed- und start-Ereignis muss P das richtige Tempo kennen.
    if (keep?.speed === 0 && keep.last) this.last = keep.last;
    this.setSpeed(keep?.speed ?? 2, { manuell: keep?.manuellePause === true });
    this.paused = false; this.emit('loading', null); this.emit('start', { setup: this.setup, loaded: !!keep }); this.emit('sel', this.sel); this.emit('mode', null);
  }
  async einlaufen(w) { if (this._probed) return; this._probed = true; try { for (const _ of generalprobe(w)) await this.breathe(); } catch (e) { console.warn('Generalprobe:', e); } } // Code warm rechnen, bevor es ernst wird
  restart() { if (!this.setup?.map) { if (this.setup) this.toast('Diese Karte lässt sich hier nicht von vorn beginnen.', 2); return Promise.resolve(false); } return this.start(this.setup).catch(() => false); }
  quit() { this.sceneJournal.clear(); this.quickPrompt = null; this.schreibe(); const w = this.world; this.world = null; this.mode = null; this.sel = { units: [], bld: 0, wall: null }; if (w) this.stage?.detach?.(); this.setup = null; this.chronik = null; this.emit('quit'); }

  // ---------- Zeit ----------
  // Ein erneutes Tempo 0 (etwa mit Minus) ändert den Grund der Pause nicht.
  setSpeed(i, { manuell = this.speed > 0 || this.manuellePause } = {}) {
    i = Math.max(0, Math.min(BAL.SPEEDS.length - 1, i | 0));
    if (i) this.last = i;
    this.manuellePause = i === 0 && manuell;
    this.speed = i; this.emit('speed', i);
  }
  pauseBeiFokusverlust() {
    if (this.settings.pauseOnBlur && this.world && this.speed && !this.paused) this.setSpeed(0, { manuell: false });
  }
  togglePause() { this.setSpeed(this.speed ? 0 : this.last || 2); }
  // Ein Bild: dt in Sekunden. Holt hoechstens so viele Ticks nach, wie in den Rechenrahmen passen, damit ein Ruckler keine Lawine ausloest.
  frame(dt) {
    const w = this.world; if (!w) { this.emit('frame', dt); return; } let n = 0;
    this.heerVorlauf?.pruefe();
    const vorlauf = this.heerVorlauf;
    if (!this.paused && this.speed && !this.busy) {
      this.acc += Math.min(dt, 0.25) * BAL.TPS * BAL.SPEEDS[this.speed]; const t0 = now(), lim = this.speed > 3 ? 11 : 8, halt = this.schrift?.offen && this.schrift.wart++ < 3; // eine angefangene Sicherung darf den Takt bis zu drei Bilder aufhalten: ein Wimpernschlag Ruhe statt eines Rucks, danach wird aufgeholt
      while (this.acc >= 1 && !halt && !this.paused) {
        this.tick(); this.acc--; n++;
        // Das Bild endet am gewählten Ereignis. Keine weiteren 4×-Takte nachholen.
        if (vorlauf) {
          this.heerVorlauf?.pruefe();
          if (vorlauf !== this.heerVorlauf) { this.acc = 0; break; }
        }
        if (now() - t0 > lim) { if (this.acc > 1) this.acc = 1 - 1e-6; break; }
      }
      if (n) this.simMs += ((now() - t0) / n - this.simMs) * 0.08; this.alpha = Math.min(1, this.acc);
      const a = this.setup?.werkprobe ? 0 : this.settings.autosave * 60000, zeit = now() - this.autoT; if (a && zeit > a && (!n || zeit > a + 5000) && !w.over && !this.schrift) { this.autoT = now(); const k = this.autoN++ % 3 + 1; LS.set('mauerkrone.auto', String(this.autoN)); this.save('auto' + k, 'Sicherung').catch(() => { }); } // am liebsten in einem Bild ohne Rechentakt
    }
    if (this.schrift) this.schreibe(n ? 1 : 4); this.drain(); this.emit('frame', dt);
  }
  tick() {
    const w = this.world, losses = (w.mission?.id === 'field' || w.mission?.feldSchlacht) ? this.p.stats : null;
    const before = losses?.lost;
    this.schrift?.festhalten(); w.tick(); this.drain(); if (this.world !== w) return; this.chronik?.takt(w);
    if (w.t % 5 === 0 || losses?.lost !== before) this.prune(); const k = w.time().week; if (k !== this.wk) { this.wk = k; this.emit('week', k); }
  }
  prune() {
    const w = this.world, s = this.sel; let ch = false; if (s.units.length) { const n = s.units.filter(id => { const u = w.unit(id); return u && u.hp > 0 && !u.rm; }); if (n.length !== s.units.length) { s.units = n; ch = true; } }
    if (s.bld && !w.bld(s.bld)) { s.bld = 0; ch = true; } if (s.wall && !w.wk[s.wall[1] * w.N + s.wall[0]]) { s.wall = null; ch = true; } if (ch) this.emit('sel', s);
  }
  // Ereignisse der Welt an Buehne, Ton und Oberflaeche verteilen
  drain() {
    const w = this.world; if (!w || !w.ev.length) return; const list = w.ev; w.ev = []; const S = this.stage, me = this.me;
    for (const e of list) {
      this.chronik?.merke(e, w);
      switch (e.k) {
        case 'sfx': if (!this.szene && !S?.sturm?.ton?.(e) && !this.klang?.sfx(e, w)) this.audio?.play?.(e.id, { x: e.x, z: e.z, vol: e.v }); break;
        case 'msg': if (e.pl === me) { const m = { ...e, t: w.t }; this.log.push(m); if (this.log.length > 200) this.log.shift(); this.emit('msg', m); } break;
        case 'float': if (e.pl === me || e.pl === undefined) this.emit('float', e); break;
        case 'say': this.emit('say', e); break;
        case 'goal': this.emit('goal', e); break;
        case 'fallen': this.emit('fallen', e); break;
        case 'person': if (e.neu && this.sel.units.includes(e.id)) { this.sel = { ...this.sel, units: this.sel.units.map(i => (i === e.id ? e.neu : i)) }; this.emit('sel', this.sel); } this.emit('person', e); break; // Aushebung und Entlassung: derselbe Mensch, neue Nummer (js/sim/person.js)
        case 'szene': this.emit('szene', e); break; // Zwischenszene (js/szene/spieler.js): Wer übernimmt, hält die Partie auf diesem Takt an
        case 'verband': this.emit('verband', e); S?.event?.(e, w); this.klang?.event(e, w); break;
        case 'tor': case 'mauerfall': case 'baufall': this.emit('welt', e); S?.event?.(e, w); break;
        case 'cam': if (!e.frei || this.befahl !== w) this.focus(e.x, e.z, { dist: e.d, secs: 1.4 }); break;
        case 'end': if (!this.done) {
          this.done = true; this.verbuche(e);
          const T = w.pl[me]?.team, win = e.win ?? e.team === T;
          if (w.mission?.stammheer && !w.mission._stammAbgerechnet) {
            w.mission._stammAbgerechnet = 1;
            const kopie = JSON.parse(JSON.stringify(w.mission.stammheer));
            const nachbericht = stammheerNachSchlacht(w, kopie, { ...e, win }, w.pl[1]?.name, w.mission.n);
            this.stammheer = kopie;
            this.stammNachbericht = nachbericht;
            try { this.keep?.('stammheer', kopie)?.catch?.(() => {}); } catch {}
          }
          this.emit('end', { ...e, win });
        } break;
        default: S?.event?.(e, w); this.klang?.event(e, w);
      }
    }
  }

  // ---------- Befehle ----------
  cmd(c) {
    this.heerVorlauf?.ende();
    const w = this.world; if (!w) return { ok: false, why: '' }; this.schrift?.festhalten();
    const r = w.cmd({ pl: this.me, ...c });
    this.emit('befehl', { c, r, pl: this.me }); // jeder Befehl samt Antwort, auch der stille und der abgelehnte: Mitschrift für das Nachspiel einer Rückmeldung (js/core/nachspiel.js)
    if (r.ok && (c.t === 'order' || c.t === 'verband')) this.befahl = w; // ab jetzt führt der Spieler die Kamera: Fahrten mit frei: 1 entfallen
    if (!c.quiet) this.reportCommand(c, r);
    this.drain(); if (r.ok) this.prune(); return r;
  }
  reportCommand(c, r) {
    if (r.ok) this.emit('cmd', c);
    if (!r.ok || (r.why && (c.t === 'verband' || c.t === 'order'))) {
      this.toast(fieldOrderNotice(this.world, this.me, c, r), r.ok ? 1 : 2);
    }
    if (!r.ok) this.play('deny');
  }

  // ---------- Auswahl und Modus ----------
  // Ein Mann im Verband steht für sein ganzes Fähnlein, auch im Rahmen. einzeln = nur genau diese Leute
  select(ids, { add = false, einzeln = false } = {}) {
    const w = this.world; if (!w) return; ids = [...new Set(ids)].filter(id => w.unit(id)); const ab = ids.length === 1; if (!einzeln && w.vb.length) ids = [...new Set(ids.flatMap(id => { const V = verbandVon(w, w.unit(id)); return V ? leute(w, V).map(u => u.id) : [id]; }))];
    if (add) { const S = new Set(this.sel.units); if ((ab || this.ganzesFaehnlein(ids)) && ids.every(id => S.has(id))) for (const id of ids) S.delete(id); else for (const id of ids) S.add(id); ids = [...S]; }
    this.sel = { units: ids, bld: 0, wall: null }; if (ids.length) { const u = w.unit(ids[0]); if (u.pl === this.me && u.mil) this.emit('pick', u); } this.emit('sel', this.sel);
  }
  ganzesFaehnlein(ids) { const w = this.world, v = w.unit(ids[0])?.vb; return !!v && ids.every(id => w.unit(id).vb === v); }
  selectBld(id) { this.sel = { units: [], bld: id || 0, wall: null }; this.emit('sel', this.sel); }
  selectWall(x, z) { this.sel = { units: [], bld: 0, wall: [x, z] }; this.emit('sel', this.sel); }
  clearSel() { if (this.sel.units.length || this.sel.bld || this.sel.wall) { this.sel = { units: [], bld: 0, wall: null }; this.emit('sel', this.sel); } }
  setMode(m) { this.mode = m || null; this.emit('mode', this.mode); }
  get soldiers() { const w = this.world; return w ? this.sel.units.filter(id => { const u = w.unit(id); return u && u.pl === this.me && u.mil; }) : []; }

  focus(x, z, o = {}) { this.stage?.rig?.goto(x, z, { secs: 0.6, ...o }); }
  home() { const p = this.p; if (p) this.focus(p.sx, p.sz + 4, { secs: 0.5 }); }

  // ---------- Einstellungen ----------
  set(k, v) { const o = k.includes('.') ? { [k.split('.')[0]]: { [k.split('.')[1]]: v } } : { [k]: v }; this.apply(o); }
  // Vorgaben aus der Adresse (vor) gelten nur für diesen Aufruf und werden nicht mitgespeichert, außer man stellt sie selbst um
  apply(o) { this.settings = merge(this.settings, o); const s = { ...this.settings }; delete s.backend; for (const k in this.vor) if (k in o) delete this.vor[k]; else s[k] = this.echt[k]; LS.set('mauerkrone.settings', JSON.stringify(s)); this.stage?.settings?.(this.settings); if (this.audio?.volume) for (const b in this.settings.vol) this.audio.volume(b, this.settings.vol[b]); this.lichttag(); this.emit('settings', this.settings); }
  // „Immer Tag“ gilt auch für die Leute, sonst gingen sie bei Sonnenschein schlafen (js/sim/tageslauf.js)
  lichttag() { const o = this.world?.opt, t = this.settings.daylight === 'day' ? 1 : 0; if (o && !!o.immertag !== !!t) o.immertag = t; }

  // ---------- Spielstaende ----------
  // Die Sicherung zwischendurch (auto1 bis auto3) darf niemand spüren: Sie entsteht in Scheiben über mehrere Bilder und nimmt das letzte Vorschaubild dieser Partie, statt ein neues zu malen.
  // Text und Chronik beginnen im selben Augenblick, sonst liefen Welt und Zeitraffer auseinander
  // Dieselbe Momentaufnahme fürs leere Fach und die Sicherung. Keine Verweise auf die weiterlaufende Welt behalten.
  standInfo() {
    const w = this.world, p = this.p, S = this.setup, t = w.time(), { pr, kal, h, ton, g, bes, lauf } = w.flags;
    const i = { map: w.map.name, year: t.year, season: t.season, t: w.t, kind: S?.kind || 'skirmish', ref: S?.ref || null };
    if (i.kind !== 'skirmish' && i.kind !== 'sandbox') {
      const offen = w.mission?.goals?.filter(z => !z.done && !z.aus && !z.hidden && !z.geheim && !z.opt && z.txt);
      const ziel = offen?.find(z => z.f !== 'nie') || offen?.[0];
      if (ziel && !w.over) i.auftrag = ziel.txt;
    }
    if (pr && kal) i.tag = kal.d + (w.t - kal.t) / kal.tag; // laufender Abschnitt des julianischen Kalenders
    const eigene = () => w.units.filter(u => u.pl === this.me && u.mil && u.hp > 0 && !u.rm && u.u !== 'lord');
    if (pr === 'hunger' && h) {
      // Montes Reiter gehören nicht zu Glandes Männern. In der Nacht zählt, wer den Wald erreicht.
      const fremd = new Set(h.monte?.ids), maenner = eigene().filter(u => !fremd.has(u.id)).length;
      i.lage = h.akt === 2 && h.nacht ? { maenner, wald: h.nacht.imWald } : { maenner, geduld: Math.round(h.geduld) };
    } else if (pr === 'ton' && ton) {
      i.lage = { mark: Math.round(ton.gold), holz: Math.round(ton.holz), bau: ton.schritt };
    } else if (pr === 'glocke' && g) {
      if (g.akt === 3) i.lage = { argwohn: g.arg, geuebt: g.uebung };
      else if (g.akt === 4) i.lage = { schlaege: g.reihe?.n };
      else i.lage = { leute: eigene().length, besuche: g.np };
    } else if (i.kind === 'marienburg' && w.opt.tagebuch && bes) {
      const b = bilanz(w); // erst nach Anlage der Besatzung lesen
      i.datum = `${b.datum.t}. ${BAL.MONTHS[t.month]} ${t.year}`;
      i.lage = { maenner: b.mann, mut: b.mut };
    } else if (i.kind === 'sturm') {
      const heer = eigene().filter(u => !u.crew && u.u !== 'hound' && UNITS[u.u]);
      const schuetzen = heer.filter(u => !UNITS[u.u].engine && UNITS[u.u].rng).length;
      i.lage = lauf ? { schuetzen, abgewehrt: lauf.sieg } : { schuetzen, geraet: heer.filter(u => UNITS[u.u].engine).length };
    } else if (!pr) {
      i.people = p?.people;
      if (Number.isFinite(p?.gold)) i.gold = Math.floor(p.gold);
    }
    return i;
  }
  async save(slot = 'quick', name = '') {
    if (this.heerVorlauf && !slot.startsWith('auto')) this.heerVorlauf.ende();
    if (this.setup?.werkprobe) { if (!slot.startsWith('auto')) this.toast('Das Probespiel legt keinen Spielstand an.', 1); return false; }
    const w = this.world; if (!w) return false; const auto = slot.startsWith('auto'), p = this.p; if (slot === 'quick' && (p?.alive === false || (w.over && w.over.team !== p?.team))) { this.toast('Diese Partie ist verloren. Der Schnellspeicher bleibt, wie er war, F9 holt ihn zurück.', 2); return false; } const v = { ...this.view }, S = this.setup, sp = this.speed || this.last, grp = this.groups.map(g => [...g]), log = this.log.slice(-60);
    // F6 und die manuellen Fächer merken nur die gewählte Pause. Sonst gilt die bisherige Feldschlachtregel.
    const pause = spielerfach(slot) ? this.manuellePause : w.mission?.id === 'field' && !this.speed;
    const playback = pause ? { speed: 0, last: sp } : { speed: sp };
    const sceneJournal = [...this.sceneJournal];
    // Eine Autosicherung darf weder den Vorlauf abbrechen noch ihn später fortsetzen.
    if (this.heerVorlauf) playback.speed = this.heerVorlauf.basis;
    // Compression, the chronicle and the thumbnail may finish out of order.
    const request = {};
    this.pendingSaves.set(slot, request);
    if (slot === 'quick') this.quickPrompt = null;
    try {
      // A load can replace the active preview while the save is being compressed.
      const info = this.standInfo();
      let thumb = this.bild;
      // The app waits for auto0 on exit, when no more animation frames may run.
      const text = this.abschreiben(w, auto && slot !== 'auto0'), chronik = this.chronik?.sichern?.(w), data = await zip(await text);
      if (!auto && this.world === w) try { thumb = await this.stage?.thumb?.() || null; } catch { /* keep the previous thumbnail */ }
      const o = { slot, name: name || (S?.mission?.n || w.map.name || 'Burg'), date: Date.now(), info, thumb, view: { x: v.x, z: v.z, dist: v.dist, yaw: v.yaw, tilt: v.tilt }, ...playback, groups: grp, log, sceneJournal, setup: plain(S), chronik: await chronik, data };
      if (this.pendingSaves.get(slot) !== request) return false;
      if (!auto && this.world === w) this.bild = thumb;
      const result = await this.store.put('saves', o);
      if (result === 'fluechtig' && !this.gewarnt) { this.gewarnt = true; this.toast('Dieser Browser hebt hier nichts auf. Der Stand gilt nur, bis der Reiter zugeht.', 3); }
      this.emit('saved', { slot, auto }); return result;
    } catch (e) { this.toast('Speichern ging nicht: ' + (e?.message || 'Speicher voll'), 3); return false; }
    finally { if (this.pendingSaves.get(slot) === request) this.pendingSaves.delete(slot); }
  }
  // Text des Spielstands. leise = frame() schreibt ihn nach und nach; kommen keine Bilder mehr (verdecktes Fenster), wird er nach zwei Sekunden am Stück fertig
  abschreiben(w, leise) { if (!leise || !this.stage || this.schrift) return w.save(); return new Promise(ok => { const s = this.schrift = new Abschrift(w); s.fertig = ok; s.frist = setTimeout(() => this.schreibe(), 2000); }); }
  schreibe(ms) { const s = this.schrift; if (!s || s.weiter(ms) === null) return; this.schrift = null; clearTimeout(s.frist); s.fertig(s.text); }
  async saves() {
    const L = (await this.store.all('saves')) || [];
    return L.map(({ data, setup, log, sceneJournal, groups, chronik, ...o }) => {
      // Das Feld liegt technisch im Gefecht. Auch ältere Fächer tragen die Mission im Aufbau.
      return { ...o, ...standbrief(setup) };
    }).sort((a, b) => b.date - a.date);
  }
  async quickSave() {
    if (this.busy || this.gast || this.szene) return false;
    const warned = this.gewarnt;
    const result = await this.save('quick', 'Schnellspeicher');
    if (result === true) this.toast('Gespeichert.', 1);
    else if (result === 'fluechtig' && warned) this.toast('Nur bis zum Schließen gespeichert.', 2);
    return result;
  }
  async quickLoad(key = 'F9') {
    if (this.setup?.werkprobe) { this.toast('Kehre erst mit Esc zur Werkstatt zurück.', 1); return false; }
    const prompt = this.quickPrompt, world = this.world;
    this.quickPrompt = null;
    if (this.busy || this.gast || this.szene || buehneBelegt()) return false;
    if (this.pendingSaves.has('quick')) { this.toast('Der Schnellspeicher wird noch geschrieben.', 1); return false; }
    if (!world || (prompt?.key === key && now() < prompt.until)) return this.load('quick');
    let saved;
    try { saved = await this.store.get('saves', 'quick'); }
    catch { this.toast('Der Schnellspeicher lässt sich nicht lesen.', 3); return false; }
    if (this.world !== world || this.busy || this.gast || this.szene || buehneBelegt() || this.pendingSaves.has('quick')) return false;
    if (!saved) { this.toast('Noch kein Schnellspeicher da. F6 legt einen an.', 1); return false; }
    this.quickPrompt = { key, until: now() + 3200 };
    this.toast(`Schnellspeicher laden? Die laufende Partie geht dabei verloren. Noch einmal ${key} drücken.`, 2);
    return false;
  }
  async load(slot) {
    if (this.setup?.werkprobe) return false;
    if (this.busy) return false; this.busy = true; const war = this.world;
    try {
      const o = await this.store.get('saves', slot); if (!o) { this.toast('Diesen Spielstand gibt es nicht mehr.', 3); return false; }
      // F9 öffnet das Ladebild direkt und erhält daher dieselbe Kennung wie die Galerie.
      const info = { name: o.name, info: o.info, ...standbrief(o.setup) };
      this.emit('loading', { p: 0.1, txt: 'Die Chronik wird aufgeschlagen', info }); await this.breathe();
      const w = World.load(await unzip(o.data)); this.setup = o.setup;
      const manuellePause = spielerfach(slot) && o.speed === 0 && !!o.last;
      await this.attach(w, { view: o.view, speed: o.speed, last: o.last, manuellePause, groups: o.groups, log: o.log, sceneJournal: o.sceneJournal, chronik: o.chronik, bild: o.thumb });
      return true;
    } catch (e) { console.error(e); this.toast('Der Spielstand ließ sich nicht laden: ' + e.message, 3); this.gescheitert(war); return false; } finally { this.busy = false; }
  }
  // Laufende Partie als reines JSON und zurueck: damit geht es nach einem Neuladen der Seite an derselben Stelle weiter (js/fortsetzen.js)
  // Beim Seitenwechsel steht auch ein offenes Menü auf Tempo 0. Nur die Spielerpause darf später ins Speicherfach.
  zustand() { const w = this.world; if (!w || w.over || this.busy) return null; const v = this.view, s = this.setup || {}, basis = this.heerVorlauf?.basis; return { data: w.save(), view: { x: v.x, z: v.z, dist: v.dist, yaw: v.yaw, tilt: v.tilt }, speed: this.paused && !this.gast?.lief ? 0 : basis ?? this.speed, last: basis ?? this.last, ...(this.manuellePause && { manuellePause: true }), groups: this.groups, log: this.log.slice(-60), sceneJournal: [...(this.sceneJournal || [])], bild: this.bild, setup: plain({ ...s, map: s.map?.gen ? s.map : undefined }) }; }
  async weiter(o) {
    if (this.busy) return false; this.busy = true; const war = this.world;
    try { this.emit('loading', { p: 0.1, txt: 'Die Chronik wird aufgeschlagen', setup: o.setup }); await this.breathe(); const w = World.load(o.data); this.setup = o.setup; await this.attach(w, { view: o.view, speed: o.speed, last: o.last || 2, manuellePause: o.manuellePause, groups: o.groups, log: o.log, sceneJournal: o.sceneJournal, bild: o.bild }); return true; }
    catch (e) { console.error(e); this.gescheitert(war); return false; } finally { this.busy = false; }
  }
  async removeSave(slot) { this.pendingSaves.delete(slot); if (slot === 'quick') this.quickPrompt = null; await this.store.del('saves', slot); this.emit('saved', { slot, gone: true }); }
  // Kleinkram, der ueber Partien hinweg bleibt: Kampagnenstand, eigene Karten, Bestwerte
  // Ein früherer Sieg und seine Notizen überdauern eine Niederlage.
  async verbuche(e) {
    const w = this.world, { mission: M, stufe } = this.setup || {}, id = buchVon(M);
    if (!id) return;
    // Nur für die Marienburg, sonst legt bilanz() nach dem Sieg eine Besatzung an.
    const b = belagert(w) ? bilanz(w) : null, B = (await this.keep(id).catch(() => null)) || { notiz: {}, kapitel: {} };
    if (e.win || !B.kapitel[M.id]?.win) B.kapitel[M.id] = { win: !!e.win, stufe: stufe || 2, zahlen: b, wann: Date.now() };
    if (e.win) {
      if (id === 'buch-firngau') {
        // Auch eine Absage ohne eigenen Eintrag ersetzt den früheren Ausgang dieser Mission.
        for (const f of FIRNGAU_SCHLUESSEL) {
          if (!f.startsWith(M.id + '.')) continue;
          if (w.flags.buch?.[f] === undefined) delete B.notiz[f];
          else B.notiz[f] = w.flags.buch[f];
        }
        const gefolge = ['p01', 'p02', 'm01', 'm02', 'm03'].includes(M.id) ? erfasseGefolge(w, this.me) : null;
        const stammburg = (M.id === 'm01' || M.id === 'm03') ? erfasseStammburg(w, this.me) : null;
        if (gefolge) B.gefolge = gefolge;
        if (stammburg) B.stammburg = stammburg;
        speichereKampagnenstand({ missionId: M.id, ort: M.ort, gefolge, stammburg });
      } else Object.assign(B.notiz, w.flags.buch || {});
      B.notiz['sieg:' + M.id] = 1;
    }
    await this.keep(id, B).catch(() => { });
    this.emit('buch', B);
  }
  async keep(id, v) { if (v === undefined) return (await this.store.get('misc', id))?.v; await this.store.put('misc', { id, v }); return v; }
  async kept() { return (await this.store.all('misc')) || []; }

  bench(o) { return this.stage?.bench ? this.stage.bench(o) : Promise.resolve(null); }
}
// Fuer die Ablage taugliche Kopie (ohne Funktionen); Zahlenfelder der Karte bleiben erhalten
function plain(o) { if (o === null || typeof o !== 'object') return typeof o === 'function' ? undefined : o; if (ArrayBuffer.isView(o)) return o.slice(); if (Array.isArray(o)) return o.map(plain); const r = {}; for (const k in o) if (k[0] !== '_' && typeof o[k] !== 'function') r[k] = plain(o[k]); return r; }
export const unitName = u => (u.mil ? UNITS[u.u]?.n : u.kind); export const bldName = b => BLD[b.t]?.n;
