// Bedienung im Gelände: Maus, Trackpad und Tastatur. Auswahl, Befehle, Bauen, Mauern ziehen, Kamera.
//   const c = new Controls(canvas, root, game, stage, { hud, menu });   c.update(dt) je Bild, vor stage.frame
// Maus: links wählen, ziehen = Rahmen, Doppelklick = alle dieser Art · rechts Befehl, ziehen = Front von Flügel zu Flügel (R kehrt sie um) · Alt+Klick = einen Mann aus dem Fähnlein · Mitte oder Alt+Ziehen = drehen · Rad = Zoom
// Trackpad: zwei Finger schieben = Kamera, aufziehen = Zoom, Alt + zwei Finger = drehen, Tippen mit zwei Fingern = Befehl, Aufstellen (Modus 'front') = Front mit einem Finger ziehen oder antippen
import { BLD, WALLS, WALL_BY_K } from '../data/buildings.js';
import { plattform } from '../data/turmformen.js';
import { UNITS, MOUNTED } from '../data/units.js';
import { GOODS } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import { icon } from './art/index.js';
import { dataURL, svg } from './art/pinsel.js';
import { rotPt } from '../sim/world.js'; import { ringZu } from '../sim/wege.js';
import { NO_DECK } from '../sim/nav.js';
import { bauwarnung, mauerwarnung } from '../sim/bauwarnung.js';
import { frontPlan, frontBefehl, vorruecken } from '../render/verband.js';
import { SCHLACHT, WORT as SAGT } from '../data/schlacht.js';
import { canEscort, escortLord, verdeckt } from '../sim/army.js';
import { abloesbar, abloeser, deploymentSize, escortCount, tauglich } from '../sim/verband.js';
import { bleibtOben, inDenHof, obenText } from '../sim/befolgen.js';
import { straightLine, wallPath } from '../sim/burgform.js';
import { reicht } from './wegweiser.js';
import { drawFrontInset } from './front-inset.js';
import { focusTroops } from './hud-heer.js';
import { repText } from './hud-info.js';
import { weilerZiel } from './hud-weiler.js';
import { schonZiel, schonAuftrag, schonKlick } from './schonzeit.js';
import { vorrang, bewohner, schild, amBau, ZIVIL_BAU, imZielRing } from './dorfklick.js';

const { abs, min, max, round, floor, hypot, atan2, exp, PI } = Math;
const FRONT_DRAG = 14;
const SPUR = 4; // so viele Kacheln neben einem vorgezeichneten Umriss gilt noch als angesetzt
const RUHT = 1500; // so lange nach der letzten Bewegung der Maus gilt sie beim Folgen noch als benutzt
const GUARDS = new Set(['pikeman', 'spearman', 'swordsman', 'knight']);

// Verluste kürzen die Auswahl am selben Objekt. Ein Truppruf kann dieselben IDs anders ordnen.
function sameTroops(previous, selection) {
  const ids = selection.units;
  if (!ids.length || ids.length !== previous.units.length) return false;
  if (previous === selection) return true;
  const before = new Set(previous.units);
  return ids.every(id => before.has(id));
}

function fieldLord(game, unit) {
  return (game.world.mission?.id === 'field' || !!game.world.mission?.feldSchlacht) && unit?.u === 'lord' && unit.pl === game.me && unit.hp > 0 && !unit.rm;
}

function guardOrder(game, lord, selected) {
  if (!fieldLord(game, lord) || selected.includes(lord.id)) return;
  // Keep the command intact even on refusal. A rejected escort must never turn into a move.
  const w = game.world, ids = [], ready = [];
  for (const id of selected) {
    const u = w.unit(id);
    if (u?.pl !== game.me || !GUARDS.has(u.u) || u.up || u.inside || !tauglich(u)) continue;
    ids.push(id);
    if (canEscort(w, u)) ready.push(u);
  }
  if (!ids.length) return;
  const n = escortLord(w, lord.id) ? escortCount(w, ready) : 0;
  const count = n === ids.length ? n : `${n} von ${ids.length}`;
  return { k: 'escort', id: lord.id, ids, bild: 'defend', txt: `Burgherrn schützen · ${count}`, schlecht: !n };
}

function activeSubtitle(hud) {
  const el = hud?.unter?.el;
  return el && !el.classList.contains('weg') ? el : null;
}

// A deep formation can extend under several rows of command cards. Find a
// visible gap near the front, using the current HUD size and UI scale.
function frontLabelY(hud, x, width, height, top, bottom, viewport) {
  const gap = 8, limit = viewport - height - gap;
  const above = top - height - 20, below = bottom + 20;
  const targets = [above, below];
  const obstacles = [];
  if (hud) {
    for (const el of [hud.top?.el, hud.steht, hud.ziele?.el, hud.meld?.el, hud.meld?.t, hud.blase?.el, activeSubtitle(hud),
      hud.karte?.el, hud.unten, hud.verband?.el, hud.verband?.pages, hud.gruppen?.el, hud.satz, hud.weiser?.el,
      hud.weiser?.spitze?.firstElementChild]) {
      if (!el || el.hidden) continue;
      const r = el.getBoundingClientRect();
      if (!r.height || !r.width || r.right <= x || r.left >= x + width) continue;
      obstacles.push(r);
      targets.push(r.top - height - gap, r.bottom + gap);
    }
  }
  let best = gap, score = Infinity;
  for (const target of targets) {
    const y = max(gap, min(round(target), limit));
    const inFront = y < bottom && y + height > top;
    let cost = min(abs(y - above), abs(y - below)) + (inFront ? viewport : 0);
    for (const r of obstacles) if (r.top < y + height && r.bottom > y) cost += 3 * viewport;
    if (cost < score) { score = cost; best = y; }
    if (!score) break;
  }
  return best;
}

const WERFER = new Set(['catapult', 'trebuchet']), STOESSER = new Set(['ram', 'firecart', 'axeman']), HELFER = new Set(['engineer', 'medic', 'banner', 'mantlet', 'ladder', 'belfry']);
function turmGefahr(w, me, x, z) {
  for (const b of w.blds) {
    if (b.gone || b.prog < 1 || !w.foe(me, b.pl)) continue;
    const d = BLD[b.t], M = d?.engine && MOUNTED[d.engine];
    if (!M || !b.crew?.some(id => { const q = w.unit(id); return q && q.hp > 0 && q.crew === b.id; })) continue;
    const rng = M.rng + min(4, max(0, ((b.y || 0) - w.hAt(b.cx, b.cz)) * 0.4));
    const dist = hypot(x - b.cx, z - b.cz);
    if (dist >= M.minRng && dist <= rng) return { id: b.id, n: d.n };
  }
  return null;
}
export { straightLine as zug };
const nurZahl = n => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1).replace('.', ','));
const WORT = ['Keine', 'Eine', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'], BELEGT = 'Hier steht schon etwas'; // Antwort von world.canBuild, wenn ein Bau im Weg ist
const GEUEBT = 3, BEFEHLE = 'mauerkrone.befehle', geuebt = () => { try { return +localStorage.getItem(BEFEHLE) || 0; } catch { return GEUEBT; } }; // so viele Befehle mit der rechten Taste, dann hat es jeder heraus

// Steht das Fähnlein im Handgemenge oder ist es gerade dabei, sich zu lösen? Beides zählt, sonst hieße ein zweiter Klick hinter die Reihe schon wieder „Vorrücken“
const imKampf = V => !!V && (V.ph === 'gedraenge' || !!V.disengage || !!V.los || (V.ph === 'weicht' && V.bef === 'zurueck'));
export class Controls {
  constructor(el, root, game, stage, { hud = null, menu = null } = {}) {
    Object.assign(this, { el, root, game, stage, hud, menu }); this.px = -1; this.py = -1; this.innen = false; this.tasten = new Set(); this.down = null; this.alt = 0; this.zuletzt = { t: 0, id: 0 }; this.pad = null; this.padT = 0; this.linie = null; this.gedreht = false; this.zeigT = 0; this.befohlen = geuebt(); this.gemahnt = 0; this.mahnT = -9e9; this.gruppeT = [0, -1]; this.weg = [];
    this.rahmen = document.createElement('div'); this.rahmen.className = 'zugrahmen'; this.rahmen.hidden = true; this.zettel = document.createElement('div'); this.zettel.className = 'zeigerzettel'; this.zettel.hidden = true; root.append(this.rahmen, this.zettel);
    const on = (t, k, f, o) => { t.addEventListener(k, f, o); this.weg.push(() => t.removeEventListener(k, f, o)); };
    const cancelPointer = e => { if (this.down?.pointerId === e.pointerId) this.abbruch(); };
    on(window, 'resize', () => { this._elRect = null; });
    on(el, 'lostpointercapture', cancelPointer);
    on(el, 'pointerdown', e => this.runter(e)); on(window, 'pointermove', e => this.zieht(e)); on(window, 'pointerup', e => this.hoch(e)); on(window, 'pointercancel', cancelPointer); on(el, 'contextmenu', e => e.preventDefault()); on(el, 'wheel', e => this.rad(e), { passive: false });
    on(el, 'pointerenter', () => { this.innen = true; }); on(el, 'pointerleave', () => { this.innen = false; }); on(document.documentElement, 'pointerleave', () => { this.drin = false; }); on(document.documentElement, 'pointerenter', () => { this.drin = true; });
    on(window, 'keydown', e => this.taste(e)); on(window, 'keyup', e => { if (e.code.startsWith('Meta')) this.tasten.clear(); this.tasten.delete(e.code); if (e.code.startsWith('Alt')) e.preventDefault(); }, true); on(window, 'blur', () => { this.tasten.clear(); this.cancelInput(); });
    // Safari meldet Aufziehen und Drehen auf dem Trackpad als eigene Ereignisse
    on(el, 'gesturestart', e => { e.preventDefault(); this.geste = { s: 1, r: 0 }; }, { passive: false }); on(el, 'gesturechange', e => { e.preventDefault(); const g = this.geste; if (!g || !this.rig) return; this.rig.zoomAt(g.s / e.scale, this.px, this.py); if (abs(e.rotation - g.r) > 0.2) this.rig.rotate(-(e.rotation - g.r) * PI / 180); g.s = e.scale; g.r = e.rotation; }, { passive: false }); on(el, 'gestureend', e => { e.preventDefault(); this.geste = null; }, { passive: false });
    this.weg.push(game.on('sel', selection => {
      if (this.targetSelection) {
        if (!sameTroops(this.targetSelection, selection)) {
          // Ein gedrückter Rechtsklick zum Abbrechen darf beim Loslassen keinen Marsch auslösen.
          this.abbruch();
          game.setMode(null);
          return;
        }
        if (this.down?.selection === this.targetSelection) this.down.selection = selection;
        this.targetSelection = selection;
      }
      if ((this.down?.anchor || this.down?.order) && this.down.selection !== selection) this.cancelInput();
    }));
    this.weg.push(game.on('msg', m => { if (m.id === 'schonEnde') this.neu = true; }));
    this.weg.push(game.on('mode', () => this.modusNeu()), game.on('start', () => { this.abbruch(); this.modusNeu(); }), game.on('quit', () => { this.abbruch(); this.zeigText(null); this.rast(false); }), game.on('goal', e => this.erfuellt(e)), game.on('markenziel', m => this.zurMarke(m)));
  }
  dispose() { for (const f of this.weg) f(); this.rast(false); this.rahmen.remove(); this.zettel.remove(); }
  // Rast: Das Menü blendet die Oberfläche aus (.mm-rastet), Ringe und Abzeichen im Gelände treten hier mit zurück
  rast(an) { if (!!this._rast === an) return; this._rast = an; const G = this.stage.over?.group; if (G) G.visible = !an; }
  get rig() { return this.stage.rig; }
  get an() { return !!this.game.world && !this.menu?.isOpen; }
  ort(e) { const r = (this._elRect ||= this.el.getBoundingClientRect()); return [e.clientX - r.left, e.clientY - r.top]; }

  // ---------- Zeiger ----------
  outsideField(e) {
    // Capture redirects the event to the canvas even above a control or outside the window.
    return document.elementFromPoint && document.elementFromPoint(e.clientX, e.clientY) !== this.el;
  }
  runter(e) {
    if (this.down && this.down.pointerId !== e.pointerId) return;
    if (!this.an) return; const [x, y] = this.ort(e); this.px = x; this.py = y; this.innen = true; this.drin = true; document.activeElement?.blur?.(); try { this.el.setPointerCapture(e.pointerId); } catch { /* egal */ }
    const g = this.game, m = g.mode, b = e.button === 0 && e.ctrlKey ? 2 : e.button; this.down = { x, y, X: x, Y: y, b, button: e.button, pointerId: e.pointerId, t: performance.now(), shift: e.shiftKey, art: null, weit: 0 }; const D = this.down;
    if (b !== 0) this.zuletzt = {};
    if (b === 1 || (b === 0 && e.altKey)) { D.art = 'drehen'; return; } if (b === 0 && (this.tasten.has('Space') || this.hud?.leer)) { D.art = 'schieben'; this.leer = false; return; }
    if (g.pionierWerk && g.world?.mission?.vorbereitung) {
      if (b === 2) { g.pionierWerk = null; this.hud?.feldvorb?.tick(); return; }
      if (b === 0 && !m) { D.art = 'pionier'; D.anchor = this.rig?.ground(x, y); return; }
    }
    if (b === 0 && m?.k === 'wall') { const k = this.kachel(); if (k) { D.art = 'mauer'; if (!this.linie) { this.linie = k; D.neu = true; } } return; }
    if (b === 0 && (m?.k === 'raze' || m?.k === 'repair')) { D.art = 'pinsel'; D.pts = new Map(); D.start = this.treffer(true); this.streich(); return; }
    if ((b === 0 && m?.k === 'front') || (b === 2 && !m && g.soldiers.length)) D.anchor = this.rig?.ground(x, y);
    if (b === 0 && m?.k === 'order' && g.soldiers.length) D.order = m;
    if (D.anchor || D.order) D.selection = g.sel;
    if (b === 2 && D.anchor) {
      const hit = this.stage.pick(x, y), unit = hit?.unit && g.world.unit(hit.unit);
      if (unit && unit.pl !== -1 && g.world.foe(g.me, unit.pl)) D.target = unit;
      else if (!D.shift && fieldLord(g, unit) && guardOrder(g, unit, g.soldiers)) D.target = unit;
    }
    if (b === 0 && m?.k === 'front') { D.art = 'front'; return; }
    if (b === 0 && !m && this.gezeigt && D.t - this.gezeigt.t < 200 && hypot(x - this.gezeigt.x, y - this.gezeigt.y) <= 14) D.person = this.gezeigt.id; // Wer unter dem Zeiger mit Namen stand, ist gemeint, auch wenn er inzwischen einen Schritt weiter ist. Ist der Zeiger weitergezogen, gilt der neue Ort
    if (b === 0) D.art = m ? 'klick' : 'wahl'; else if (b === 2) D.art = 'befehl';
  }
  zieht(e) {
    const D = this.down;
    if (D && D.pointerId !== e.pointerId) return;
    const [x, y] = this.ort(e); const dx = x - this.px, dy = y - this.py; this.px = x; this.py = y; this.neu = true; this.drin = true; if (dx || dy) this.regT = performance.now(); if (!D) return;
    // Chorded mouse buttons produce pointermove, not another pointerdown.
    if ((D.b === 0 && e.buttons & 2) || (D.anchor && e.pointerType === 'mouse' && e.buttons !== (D.button === 0 ? 1 : 2))) return this.verwirf();
    if (D.anchor) D.outside = this.outsideField(e);
    D.weit = max(D.weit, hypot(x - D.x, y - D.y));
    if (D.art === 'drehen') { this.rig?.rotate(dx * 0.0062 * (this.game.settings.rotInvert ? -1 : 1)); this.rig?.tilt(dy * 0.0042); return; } if (D.art === 'schieben') { this.rig?.panPx(dx, dy); this.leer = false; return; }
    if (D.art === 'wahl' && D.weit > 5) { D.art = 'rahmen'; this.rahmen.hidden = false; } if (D.art === 'rahmen') this.malRahmen(); if (D.art === 'pinsel') this.streich();
    if (D.art === 'befehl' && D.weit > FRONT_DRAG) { if (this.game.soldiers.length && !this.game.mode) D.richtung = true; else { D.art = 'schieben'; } }
  }
  hoch(e) {
    const D = this.down;
    if (!D || D.pointerId !== e.pointerId) return;
    if (!this.an || e.button !== D.button) return this.abbruch();
    const g = this.game;
    if (D.order && (g.mode !== D.order || g.sel !== D.selection)) return this.abbruch();
    if (D.anchor || D.order) {
      D.outside = this.outsideField(e);
      if (D.outside) { this.innen = false; return this.abbruch(); }
    }
    if (D.order || D.art === 'wahl' || D.art === 'rahmen' || D.art === 'front' || (D.art === 'befehl' && !g.mode && g.soldiers.length)) {
      // The final sample often arrives only on pointerup, especially on a trackpad.
      [this.px, this.py] = this.ort(e);
      D.weit = max(D.weit, hypot(this.px - D.x, this.py - D.y));
      if (D.art === 'wahl' && D.weit > 5) D.art = 'rahmen';
      if (D.art === 'befehl' && D.weit > FRONT_DRAG) D.richtung = true;
      if (D.richtung || D.art === 'front') D.shift = e.shiftKey;
    }
    this.down = null;
    if (this.gebaut && (D.art === 'klick' || D.art === 'wahl') && D.t - this.gebaut.t < 350 && hypot(this.px - this.gebaut.x, this.py - this.gebaut.y) <= 12) return; // zweite Hälfte eines Doppelklicks: baut keinen Zwilling
    switch (D.art) {
      case 'rahmen': { this.rahmen.hidden = true; const L = this.stage.box(D.x, D.y, this.px, this.py, g.me); if (L.length || !D.shift) L.length ? g.select(L, { add: D.shift }) : g.clearSel(); break; }
      case 'pionier': {
        const w = g.world, werk = g.pionierWerk, b = this.rig?.ground(this.px, this.py), a = D.anchor;
        if (!w?.mission?.vorbereitung || !werk || !a || a.hit === false) break;
        if (werk === 'abbau') {
          const werke = w.mission.vorbereitung.werke || [];
          let best = null, bd = 6;
          for (const wk of werke) {
            if (wk.pl !== g.me) continue;
            const mx = (wk.x + (wk.x2 ?? wk.x)) * 0.5, mz = (wk.z + (wk.z2 ?? wk.z)) * 0.5;
            const d = hypot(mx - a.x, mz - a.z);
            if (d < bd) { bd = d; best = wk; }
          }
          if (best) g.cmd({ t: 'pionier', o: 'abbau', id: best.id });
          else g.toast('Kein eigenes Werk nahebei.', 2);
        } else {
          const drag = b && b.hit !== false && hypot(b.x - a.x, b.z - a.z) >= 1.2;
          g.cmd({ t: 'pionier', o: 'bau', art: werk, x: a.x, z: a.z, ...(drag ? { x2: b.x, z2: b.z } : null) });
        }
        break;
      }
      case 'front': if (this.frontSetzen(D) && !D.shift) g.setMode(null); break; case 'drehen': if (D.b === 0 && D.weit < 5 && !g.mode) { const u = g.world.unit(this.treffer(true)?.unit); if (u?.pl === g.me && u.mil) g.select([u.id], { einzeln: true, add: D.shift }); } break;
      case 'wahl': this.klick(D, e.timeStamp); break; case 'klick': this.modusKlick(D); break; case 'mauer': this.mauerHoch(D); break; case 'pinsel': this.pinselHoch(D); break;
      case 'befehl': if (g.mode) { if (this.linie) this.linie = null; else g.setMode(null); } else if (g.soldiers.length) { this.quittiert = false; this.befehl(D); if (this.quittiert) this.uebt(); } else if (g.sel.bld && this.sammeln(D)) { /* Sammelpunkt gesetzt */ } else g.clearSel(); break;
    } this.neu = true;
  }
  cancelInput() {
    const order = this.down?.order;
    this.abbruch();
    if (this.game.mode?.k === 'front' || (order && order === this.game.mode)) this.game.setMode(null);
  }
  abbruch() { if (this.down?.richtung || this.down?.art === 'front') this.clearFront(); this.down = null; this.kehrt = false; this.linie = null; this.rahmen.hidden = true; this.geste = null; }
  verwirf() { this.abbruch(); const m = this.game.mode; if (m?.list) m.list = m.gut = null; this.neu = true; } // angefangenen Zug fallen lassen, das Werkzeug bleibt in der Hand
  malRahmen() { const D = this.down, s = this.rahmen.style; s.left = min(D.x, this.px) + 'px'; s.top = min(D.y, this.py) + 'px'; s.width = abs(D.x - this.px) + 'px'; s.height = abs(D.y - this.py) + 'px'; }

  // Mausrad oder Trackpad? Chrome meldet Trackpads mit wheelDelta = -3 * delta; eine laufende Bewegung behält ihre Deutung
  istPad(e) { const t = performance.now(), w = this.game.settings.pad; if (w === 'pad' || w === 'mouse') return w === 'pad'; if (t - this.padT > 350 || this.pad === null) this.pad = e.deltaMode === 0 && (e.deltaX !== 0 || (e.wheelDeltaY !== undefined ? e.wheelDeltaY === -3 * e.deltaY && abs(e.wheelDeltaY) % 120 !== 0 : abs(e.deltaY) < 40)); this.padT = t; return this.pad; }
  rad(e) {
    e.preventDefault(); const r = this.rig; if (!r || !this.an) return; const [x, y] = this.ort(e), z = this.game.settings.zoomSpeed || 1; this.px = x; this.py = y;
    if (e.ctrlKey) { r.zoomAt(exp(max(-0.4, min(0.4, e.deltaY * 0.0125 * z))), x, y); return; } const pad = this.istPad(e), k = e.deltaMode === 1 ? 30 : 1, dx = e.deltaX * k, dy = e.deltaY * k;
    if (e.altKey) { r.rotate(-(dx || (pad ? 0 : dy)) * 0.004); if (pad) r.tilt(dy * 0.003); return; } if (pad) { const s = this.game.settings.panSpeed || 1; r.panPx(-dx * s, -dy * s); return; }
    r.zoomAt(exp(max(-0.5, min(0.5, dy * 0.00145 * z * (this.game.settings.invert ? -1 : 1)))), x, y);
  }

  // ---------- Treffer unter dem Zeiger ----------
  treffer(jetzt, D = this.down) {
    if (jetzt || !this.game.hover) {
      const m = this.game.mode;
      const hit = this.stage.pick(this.px, this.py, !!m && (m.k === 'raze' ? 'abriss' : m.k === 'wall' || (m.k === 'build' && BLD[m.b].cat === 'castle')));
      // In close ranks a small slip or camera movement can put a different soldier under the pointer.
      const target = D?.target;
      if (!m && target?.hp > 0 && !target.rm && D.weit <= FRONT_DRAG && hit && !hit.wall && !hit.bld &&
          (!hit.unit || (hit.unit !== target.id && target.pl !== this.game.me)) &&
          this.onMap(hit) && this.stage.seen.includes(target)) hit.unit = target.id;
      // Der Ring um einen laufenden Trupp gilt wie der Trupp selbst, sonst ginge der Rechtsklick knapp daneben nur dorthin, wo er eben noch war
      if (hit && !m && !hit.unit && !hit.bld && !hit.wall && this.game.soldiers.length) { const id = this.hud?.marken?.feindBei(this.px, this.py, hit); if (id) hit.unit = id; }
      if (!m) vorrang(this.game.world, this.game.me, hit, b => this.stage.verstellt?.(b, this.px, this.py, hit.fern - 0.3), u => amBau(this.stage, u));
      this.game.hover = hit;
    }
    return this.game.hover;
  }
  onMap(h) {
    const n = this.game.world.N;
    return h.hit !== false && h.x >= 0 && h.z >= 0 && h.x < n && h.z < n;
  }
  kachel() { const g = this.rig?.ground(this.px, this.py); if (!g) return null; const w = this.game.world, N = w.N, h = this.treffer(true); if (h?.wall) return h.wall; return [max(0, min(N - 1, floor(g.x))), max(0, min(N - 1, floor(g.z)))]; }

  update(dt) {
    const g = this.game, w = g.world, r = this.rig; if (!w || !r) return; this.rast(!!this.menu?.isOpen && this.menu.seite?.id === 'pause'); const T = this.tasten, frei = this.an;
    if (w.opt?.friede > w.t && this.innen) {
      const sekunde = Math.ceil((w.opt.friede - w.t) / BAL.TPS);
      if (sekunde !== this.schonSekunde) { this.schonSekunde = sekunde; this.neu = true; }
    }
    if ((!frei || this.hud?.offenesFenster) && (this.down?.anchor || this.down?.order || g.mode?.k === 'front')) this.cancelInput();
    if (frei) {
      const s = r.view.dist * 0.92 * dt * (g.settings.panSpeed || 1) * (T.has('ShiftLeft') || T.has('ShiftRight') ? 1.8 : 1); let x = 0, z = 0; if (T.has('KeyA') || T.has('ArrowLeft')) x--; if (T.has('KeyD') || T.has('ArrowRight')) x++; if (T.has('KeyW') || T.has('ArrowUp')) z++; if (T.has('KeyS') || T.has('ArrowDown')) z--;
      if (g.settings.edge && !r.lief && this.drin && !this.down && document.hasFocus()) { const W = innerWidth, H = innerHeight, q = (this._elRect ||= this.el.getBoundingClientRect()), X = this.px + q.left, Y = this.py + q.top; if (X >= 0 && Y >= 0 && X < W && Y < H) { if (X < 3) x--; else if (X > W - 4) x++; if (Y < 3) z++; else if (Y > H - 4) z--; } }
      if (x || z) { const l = hypot(x, z); r.pan(x / l * s, z / l * s); this.neu = true; } if (T.has('KeyQ')) r.rotate(-1.7 * dt); if (T.has('KeyE')) r.rotate(1.7 * dt); if (T.has('PageUp')) r.tilt(-0.7 * dt); if (T.has('PageDown')) r.tilt(0.7 * dt);
    }
    // Beim Folgen zieht die Welt unter dem ruhenden Zeiger durch. Name, Ring und Umriss gibt es dort nur, solange er wirklich bewegt wird, und noch einen Augenblick danach
    if (r.lief && !this.folgte) this.regT = 0; this.folgte = !!r.lief;
    if (r.lief && !g.mode && !this.down && !(performance.now() - this.regT < RUHT)) { if (g.hover || !this.ruht) { this.ruht = true; g.hover = null; this.bild(null); this.zeigText(null); } this.zeigT = 0; } else this.ruht = false;
    this.zeigT -= dt; if (this.ruht) this.neu = false; else if (this.px >= 0 && (this.innen || this.down) && (this.neu || this.zeigT <= 0) && (!this.down || this.down.art !== 'drehen')) { this.neu = false; this.zeigT = 0.12; this.treffer(true); this.vorschau(); } else if (!this.innen && !this.down && g.hover) { g.hover = null; this.zeigText(null); if (g.mode) g.mode.x = g.mode.list = g.mode.gut = undefined; }
    const F = this.frontWahl();
    if (this.stage.vb) this.stage.vb.plan = F?.single ? null : F;
    this.stage.extra = F?.single ? () => this.drawDirection(F) : null;
    if (F?.single && w.opt?.friede > w.t) {
      const sperre = schonZiel(g, 'order', F);
      this.bild(sperre ? 'forbid' : 'move');
      this.zeigText(sperre || F.txt, !!sperre || F.schlecht);
    } else if (F) this.zeigText(F.txt, F.schlecht, F.single ? null : F);
    else if (this.down?.richtung || this.down?.art === 'front') this.zeigText(null);
  }

  // ---------- Vorschau und Zeigerbild ----------
  // Front ziehen: rechts gedrückt, oder im Modus 'front' mit einem Finger. Ohne Zug steht sie mittig am Zeiger und behält ihre Breite. → Plan oder null
  frontWahl(D = this.down) {
    const g = this.game, w = g.world, mode = g.mode?.k === 'front';
    if (!w || D?.outside || !(mode ? (D ? D.art === 'front' : this.innen) : D?.richtung) || !g.soldiers.length) return null;
    // The camera glides after drawing a preview. Reuse its last hit unless the release moved.
    const samePixel = D?.tip && D.X === this.px && D.Y === this.py;
    const b = !this.down && samePixel ? D.tip : this.rig.ground(this.px, this.py);
    const a = D?.weit > FRONT_DRAG ? D.anchor : b;
    if (D) { D.tip = b; D.X = this.px; D.Y = this.py; }
    if (!a || !b || a.hit === false || b.hit === false) return null;
    const i = floor(a.z) * w.N + floor(a.x), up = !mode && a.x < w.N && w.wk[i] > 1 && w.wown[i] === g.me;
    // Beim Loslassen zählt das Ereignis selbst, auch wenn seit der Vorschau Umschalt gewechselt hat.
    const append = D && !this.down ? D.shift : this.tasten?.has('ShiftLeft') || this.tasten?.has('ShiftRight');
    const plan = up ? null : frontPlan(w, g, a, b, this.kehrt, D?.layout, mode && !append);
    if (plan) plan.append = append;
    if (plan || mode) return plan;
    // A wall or a small party uses the start as its destination and the drag as its heading.
    const sign = this.kehrt ? -1 : 1, dx = sign * (b.x - a.x), dz = sign * (b.z - a.z);
    return { single: true, x: a.x, z: a.z, dir: atan2(dx, dz), length: hypot(dx, dz), up: up ? 1 : undefined };
  }
  drawDirection({ x, z, dir, length }) {
    const overlay = this.stage.over, s = Math.sin(dir), c = Math.cos(dir), tip = max(1.6, length);
    const point = (d, side) => [x + s * d - c * side, z + c * d + s * side];
    overlay.line([[x, z], point(tip, 0)], 'own');
    overlay.line([point(tip - 0.6, -0.5), point(tip, 0), point(tip - 0.6, 0.5)], 'own');
    overlay.marker('move', x, z);
  }
  clearFront() {
    this.kehrt = false;
    if (this.stage.vb) this.stage.vb.plan = null;
    this.stage.extra = null;
    this.zeigText(null);
  }
  frontSetzen(D) {
    const g = this.game, P = this.frontWahl(D), q = D.shift ? 1 : undefined;
    this.clearFront();
    if (!P) { if (g.mode && D.anchor?.hit !== false && D.tip?.hit !== false) { g.toast('Dafür braucht es ein Fähnlein. Wähle Leute aus, die zusammen kämpfen.', 1); g.play('deny'); } return false; }
    const result = P.single
      ? g.cmd({ t: 'order', ids: g.soldiers, o: 'move', x: P.x, z: P.z, dir: P.dir, up: P.up, q, form: g.form ? 1 : undefined })
      : frontBefehl(g, P, q);
    if (result.ok) this.quittung('move', P.cx ?? P.x, P.cz ?? P.z);
    return result.ok;
  }
  modusNeu() {
    if (this.down?.layout) this.abbruch();
    // Umschalt hält den Zielmodus zwischen zwei Befehlen für dieselben Truppen offen.
    const { game } = this, m = game.mode;
    this.targetSelection = (m?.k === 'order' || m?.k === 'front') && (['field', 'm15'].includes(game.world?.mission?.id) || !!game.world?.mission?.feld)
      && game.soldiers.length ? game.sel : null;
    this.linie = null; this.kehrt = false; this.gedreht = !!m?.rot; this.neu = true; this.zeigT = 0; if (!m) this.zeigText(null);
  }
  vorschau() {
    const g = this.game, w = g.world, m = g.mode, h = g.hover; if (!h) return; if (m?.k === 'front' || this.down?.richtung) { this.bild('move'); if (m && !g.soldiers.length) this.zeigText('Erst Leute auswählen', true); return; }
    if (!m) {
      const a = this.absicht(h), hinweis = schonKlick(this, a, a.platz || h);
      if (hinweis) { this.bild(hinweis.bild); this.zeigText(hinweis.txt, hinweis.schlecht); return; }
      const u = !this.down && !g.soldiers.length && bewohner(w, g.me, h.unit); if (u) { if (this.stage.rig.lief && this.stage.rig.id === u.id) { this.bild(a.bild); this.zeigText(null); return; } /* wem man folgt, dessen Name steht auf der Tafel */ this.gezeigt = { id: u.id, t: performance.now(), x: this.px, y: this.py }; this.bild(a.bild); this.zeigText(schild(w, u, amBau(this.stage, u)), 'name'); return; }
      this.bild(a.bild); this.zeigText(this.neuling(a) ? `${this.zweiFinger ? 'Mit zwei Fingern tippen' : 'Rechtsklick'}: ${a.txt || 'Hierher gehen'}` : a.txt || null, a.schlecht); return;
    }
    switch (m.k) {
      case 'build': { this.bild('build'); if (this.amNeubau(m, h)) { m.x = undefined; m.why = ''; this.zeigText(null); break; } const [t, x, z] = this.platz(m, h); Object.assign(m, { x, z, why: t }); const d = BLD[m.b], b = (d.onWall || d.onTower) && this.obenAuf(x, z); m.y = b ?? undefined; const grund = t || this.hud?.marken?.bauGrund; m.rat = grund ? null : this.verstellt(m); if (grund) this.zeigText(grund, true); else if (m.rat) this.zeigText(m.rat.txt, 'achtung'); else this.zeigText(...this.waldweg(m)); break; }
      case 'wall': { this.bild('build'); this.mauerPlan(m); break; }
      case 'raze': case 'repair': {
        this.bild(m.k);
        if (!this.down) {
          const b = h.bld && w.bld(h.bld);
          m.list = b && b.pl === g.me ? this.stage.edge(b) : h.wall && w.wown[h.wall[1] * w.N + h.wall[0]] === g.me ? [h.wall] : null;
          if (b && m.k === 'repair') {
            const r = w.reparatur(g.me, b);
            this.zeigText(BLD[b.t].n + ' · ' + repText(r), !r.ok);
          } else this.zeigText(b ? BLD[b.t].n : h.wall ? this.mauerName(h.wall) : null);
        }
        break;
      }
      case 'order': { const ziel = this.auftrag(m, h), a = schonAuftrag(g, m, ziel) || ziel; this.bild(a.bild || 'attack'); this.zeigText(a.txt, a.schlecht); break; }
      case 'engine': { m.x = h.x; m.z = h.z; const sperre = schonZiel(g, 'engine', h), why = sperre || w.canBuild(g.me, 'siegetent', round(h.x) - 1, round(h.z) - 1, 0, { free: true }), gefahr = !why ? turmGefahr(w, g.me, h.x, h.z) : null; m.gefahrBld = gefahr ? gefahr.id : 0; this.bild(sperre ? 'forbid' : 'build'); m.why = why || ''; this.zeigText(why || (gefahr ? `${UNITS[m.e].n} hier bauen · im Schussfeld (${gefahr.n})` : `${UNITS[m.e].n} hier bauen`), why ? true : gefahr ? 'achtung' : false); break; }
      case 'rally': { const sperre = schonZiel(g, 'rally', h); this.bild(sperre ? 'forbid' : 'move'); this.zeigText(sperre || 'Sammelpunkt setzen', !!sperre); break; }
      default: this.bild('');
    }
  }
  // Schließt der Bau eine Tür oder ein Stück Dorf ein? Erlaubt ist es, aber man soll es vorher wissen
  verstellt(m) { const w = this.game.world, k = `${m.b} ${m.x} ${m.z} ${m.rot || 0} ${w.nav.ver} ${w.blds.length}`; if (this._vk !== k) { this._vk = k; this._vr = bauwarnung(w, this.game.me, m.b, m.x, m.z, m.rot || 0); } return this._vr; }
  obenAuf(x, z) { const w = this.game.world, i = z * w.N + x; return w.wk[i] > 1 ? w.top[i] : w.occ[i] && BLD[w.bld(w.occ[i])?.t]?.top ? w.bld(w.occ[i]).y + plattform(w.bld(w.occ[i])) : null; }
  // Steht der Zeiger noch am eben gesetzten Bau? Dort will niemand gleich den nächsten, also ruhen Vorschau und Zettel, bis er weiterzieht. Bei Großem zählt eine Kachel Rand mit
  amNeubau(m, h) {
    const e = m.eben, b = e && this.game.world.bld(e.id), r = b && max(b.w, b.d) > 2 ? 1 : 0; if (b && (h.bld === b.id || hypot(h.x - e.x, h.z - e.z) < 0.7 || (h.x >= b.x - r && h.x < b.x + b.w + r && h.z >= b.z - r && h.z < b.z + b.d + r))) return true; m.eben = null; return false;
  }
  // Holzfäller: wie weit ist der nächste fällbare Baum? Gleiche Regel wie in js/sim/jobs.js; was der Bau selbst umlegt, zählt nicht
  waldweg(m) {
    const J = BLD[m.b].job; if (J?.k !== 'wood') return [null]; const w = this.game.world, [W, D] = w.dims(m.b, m.rot || 0), { x, z } = m, cx = x + W / 2, cz = z + D / 2; let q = 1e9;
    for (const t of w.trees) if (t.st === 0 && t.g > 0.88 && (t.x < x - 1 || t.x >= x + W + 1 || t.z < z - 1 || t.z >= z + D + 1)) q = min(q, (t.x - cx) ** 2 + (t.z - cz) ** 2);
    const n = round(Math.sqrt(q)); return q >= J.range ** 2 ? ['Kein Baum in Reichweite', 'achtung'] : n > 12 ? [`Weiter Weg zum Wald: ${n} Kacheln`, 'achtung'] : [`Wald: ${n} Kacheln`];
  }
  // Nächster erlaubter Bauplatz am Zeiger: leicht daneben rastet von selbst ein
  platz(m, h) {
    const w = this.game.world, me = this.game.me, d = BLD[m.b], N = w.N, B = h.bld ? w.bld(h.bld) : null, T = d.onTower && B && (B.tw ? w.bld(B.tw) : B);
    if (T && BLD[T.t].mount) { const x = floor(T.cx) - 1, z = floor(T.cz) - 1; m.rot = 0; return [w.canBuild(me, m.b, x, z) || '', x, z]; } // Geschütz rastet auf der Turmmitte ein
    if (d.onWall && h.bx !== undefined) h = { x: h.bx, z: h.bz }; // Punkt auf der Plattform von Tor oder Turm
    if (!this.gedreht) {
      const X = floor(h.x), Z = floor(h.z), nah = f => { for (let z = max(0, Z - 2); z <= min(N - 1, Z + 2); z++) for (let x = max(0, X - 2); x <= min(N - 1, X + 2); x++) f(x, z, z * N + x); }; let k = null, q = 9;
      if (m.b === 'stairs') { // lehnt sich an die nächste Mauer, ohne sie einzureißen; zeigt man auf die Krone, dann auf der Burgseite
        const p = w.pl[me]; nah((x, z, i) => { const r = w.suggestRot(me, m.b, x, z); if (r === null) return; const [W, D] = w.dims(m.b, r), [ox, oz] = rotPt(0, -1, r), a = x + W / 2, b = z + D / 2, e = hypot(a - h.x, b - h.z); if (e < q && !(h.wall && (a - p.sx) * ox + (b - p.sz) * oz < 0) && !w.wk[i] && !w.wk[i + (D - 1) * N + W - 1] && !w.canBuild(me, m.b, x, z, r, { free: true })) { q = e; k = [r, x, z]; } });
        if (k) { m.rot = k[0]; return [w.canBuild(me, m.b, k[1], k[2], k[0]) || '', k[1], k[2]]; } if (h.wall) return ['Auf der Burgseite ist hier kein Platz', X, Z];
      } else if (m.b === 'bridge') { // legt sich vor das nächste eigene Tor, auch wenn man auf das Tor selbst zeigt
        let T = null, e = 6; for (const b of w.blds) if (b.gate && b.pl === me && b.t !== 'bridge') { const q = hypot(max(b.x - h.x, 0, h.x - b.x - b.w), max(b.z - h.z, 0, h.z - b.z - b.d)); if (q < e) { e = q; T = b; } }
        if (T) { m.rot = T.rot & 3; const [W, D] = w.dims(m.b, m.rot), [ox, oz] = rotPt(0, 1, m.rot), x = round(T.cx - W / 2 + ox * (T.w + W) / 2), z = round(T.cz - D / 2 + oz * (T.d + D) / 2); return [w.canBuild(me, m.b, x, z, m.rot) || '', x, z]; }
      } else {
        if (d.gate) nah((x, z, i) => { const e = hypot(x + 0.5 - h.x, z + 0.5 - h.z); if (e < q && w.wk[i] && w.wown[i] === me) { q = e; k = [x, z]; } }); // Tore sitzen mittig in der nächsten Mauer
        const [a, b] = k || [X, Z], s = w.suggestRot(me, m.b, a - (d.s[0] >> 1), b - (d.s[1] >> 1)); if (s !== null) { m.rot = s; if (k) h = s & 1 ? { x: a + 0.5, z: h.z } : { x: h.x, z: b + 0.5 }; }
      }
    }
    const r = m.rot || 0, [W, D] = w.dims(m.b, r), x = round(h.x - W / 2), z = round(h.z - D / 2), t = w.canBuild(me, m.b, x, z, r); if (!t) return ['', x, z];
    for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1], [0, -2], [2, 0], [0, 2], [-2, 0]]) if (max(W, D) > 2 || abs(a) + abs(b) < 2) if (!w.canBuild(me, m.b, x + a, z + b, r)) return ['', x + a, z + b]; return [t, x, z];
  }
  eingesperrt(m, gut) { const w = this.game.world, k = `${m.w} ${gut.length} ${gut[0]} ${gut.at(-1)} ${gut[gut.length >> 1]} ${w.nav.ver} ${w.blds.length}`; if (this._mk !== k) { this._mk = k; this._mr = mauerwarnung(w, this.game.me, gut); } return this._mr; }
  mauerPlan(m) {
    if (this.umzogen && !this.linie && !this.hud?.marken?.umriss) { this.umzogen = false; this.weglegen(); return; } // der Zaun des Kapitels steht: Die Palisade wandert zurück an den Haken
    if (m.ruhe) { if (!this.down && hypot(this.px - m.ruhe[0], this.py - m.ruhe[1]) < 7) { m.list = m.gut = m.sperre = m.ansatz = null; this.zeigText(null); return; } m.ruhe = null; } // eben gezogen und der Zeiger steht noch am Ende: Dort liegt jetzt Mauer, das weiß jeder
    const g = this.game, w = g.world, k = this.kachel(); if (!k) return;
    const shift = this.tasten.has('ShiftLeft') || this.tasten.has('ShiftRight'), a = this.linie || k;
    const straight = shift || WALLS[m.w].k > 3 || g.setup?.mission?.kind === 'tutorial' || /^(lehre\d|m0[1-3])$/.test(w.mission?.id || '') || g.p.bauweise === 'orden';
    let b = k;
    if (this.linie) {
      const dx = abs(b[0] - a[0]), dz = abs(b[1] - a[1]);
      // When retracing a bend, snapping to the axis could miss the far end of the wall.
      const retracing = !straight && this.steht('palisade', a) && this.steht('palisade', b);
      if (!retracing && (shift || min(dx, dz) <= max(dx, dz) * 0.12)) b = dx >= dz ? [b[0], a[1]] : [a[0], b[1]];
    }
    const spur = m.w === 'palisade' && this.nachziehen(this.hud?.marken?.umriss, k);
    const L = spur || (straight ? straightLine(a, b) : wallPath(w, g.me, m.w, a, b));
    const d = WALLS[m.w], [ware, je] = Object.entries(d.cost)[0], p = g.p, da = ware === 'gold' ? p.gold : p.goods[ware], gut = [], schon = [], sperre = []; for (const q of L) { const t = w.canWall(g.me, m.w, q[0], q[1]); if (!t) gut.push(q); else if (this.steht(m.w, q)) schon.push(q); else sperre.push(t); }
    const n = gut.length, geht = min(n, floor(da / je + 1e-6)), ok = new Set(gut.slice(0, geht).map(q => q[0] + ',' + q[1])), S = new Set(schon), boden = sperre.length > 0 && sperre.every(t => t === 'Ungeeigneter Boden' || t === 'Außerhalb'); m.zug = L; m.list = S.size ? L.filter(q => !S.has(q)) : L; m.ok = (x, z) => ok.has(x + ',' + z) && (m.rat ? 0.5 : 1); m.rat = null; m.gut = gut; const feind = sperre.includes('Feinde sind zu nah'); m.sperre = sperre.length ? { n: sperre.length, boden, feind } : null; m.ansatz = null;
    if (!n) { if (L.length === 1 && schon.length) { m.ansatz = a; this.zeigText('Hier ansetzen'); } else if (schon.length === L.length) this.zeigText('Steht schon'); else this.zeigText(L.length === 1 && sperre[0] || 'Hier geht es nicht', true); return; }
    const rat = m.rat = d.k < 5 && geht === n ? this.eingesperrt(m, gut) : null; // Pech sperrt niemanden aus, und was nicht bezahlt ist, steht nicht
    if (geht === n && sperre.length) { this.zeigText(`${n} von ${n + sperre.length} · ${sperre.length} ${feind ? 'gesperrt, Feinde sind zu nah' : boden ? 'ungeeignet' : 'belegt'}${rat ? ' · ' + rat.txt : ''}`, 'achtung'); return; }
    if (spur && !this.linie) { this.zeigText('Hier ansetzen und ringsum ziehen'); return; }
    this.zeigText(`${n > 1 ? n + ' lang · ' : ''}${Math.ceil(n * je - 1e-6)} ${ware === 'gold' ? 'Gold' : GOODS[ware]?.n || ware}${geht < n ? ` (da: ${nurZahl(floor(da))})` : ''}${rat ? ' · ' + rat.txt : ''}`, rat ? 'achtung' : geht < n);
  }
  // Umriss, den ein Kapitel vorzeichnet (weltbild().umriss, Kacheln der Reihe nach): Wer daran ansetzt, fährt ihn nach, auch in einem Zug ringsum.
  // Vor dem Ansetzen zeigt die Vorschau nur den Ansatzpunkt am Zeiger. Wer weiter weg ansetzt, zieht frei wie sonst
  nachziehen(U, k) {
    if (!U?.length) { this.spur = null; return null; }
    const naechste = p => { let i = 0, d = 1e9; U.forEach(([x, z], j) => { const e = hypot(x - p[0], z - p[1]); if (e < d) { d = e; i = j; } }); return [i, d]; };
    if (!this.linie) { this.spur = null; const [i, d] = naechste(k); return d <= SPUR ? [U[i]] : null; }
    if (this.spur?.an !== this.linie) { const [i, d] = naechste(this.linie); this.spur = { an: this.linie, i, da: new Set([i]), gilt: d <= SPUR }; }
    if (!this.spur.gilt) { const [i, d] = naechste(k); if (d > SPUR) return null; this.linie = k; this.spur = { an: k, i, da: new Set([i]), gilt: true }; } // ein verirrter Klick von vorhin zieht keine Mauer quer übers Land
    const S = this.spur, n = U.length;
    const j = naechste(k)[0], v = min(S.i, j), b = max(S.i, j);
    if (b - v <= n / 2) for (let i = v; i <= b; i++) S.da.add(i); else for (let i = 0; i < n; i++) if (i <= v || i >= b) S.da.add(i); // über den Eingang hinweg
    if (j <= SPUR) for (let i = 0; i < j; i++) S.da.add(i); if (n - j <= SPUR) for (let i = j; i < n; i++) S.da.add(i); // das kurze Stück bis zum Eingang ergänzt sich
    S.i = j; return [...S.da].map(i => U[i]);
  }
  // Steht auf der Kachel schon, was gezogen wird (oder Höheres), oder ein eigener Turm, ein eigenes Tor? Dann ist sie kein Hindernis, sondern der Anschluss
  steht(k, [x, z]) { const w = this.game.world, i = z * w.N + x, me = this.game.me, o = w.occ[i] && w.bld(w.occ[i]); return k === 'moat' || k === 'pitchline' ? !!(w.moat[i] || w.pitch[i]) && w.moatOwn[i] === me : o ? o.pl === me && !!(BLD[o.t].gate || BLD[o.t].tower) : w.wown[i] === me && w.wk[i] >= WALLS[k].k; }
  mauerName([x, z]) { const w = this.game.world, d = WALL_BY_K[w.wk[z * w.N + x]]; return d ? d.n : ''; }
  // ton: nichts = ruhige Auskunft, 'achtung' = geht, aber sieh hin, sonst = geht nicht
  zeigText(s, ton, plan) {
    const e = this.zettel; if (!s) { if (!e.hidden) e.hidden = true; this._s = null; return; }
    if (this._s !== s) { this._s = s; e.textContent = s; }
    e.classList.toggle('schlecht', !!ton && ton !== 'achtung' && ton !== 'name'); e.classList.toggle('name', ton === 'name'); e.classList.toggle('achtung', ton === 'achtung'); e.hidden = false;
    const W = this.el.clientWidth, H = this.el.clientHeight;
    let x = this.px + 18, y = this.py + 20;
    if (plan) {
      // Keep the label clear of both wings, even when the drag runs right to left.
      const screen = (a, b) => this.stage.screen(a, this.game.world.hAt(a, b), b);
      let top = H, bottom = 0, outside = false;
      for (const a of plan.A) {
        const [left, right] = [a.p[0], a.p[a.W - 1]];
        for (const [px, pz] of [left, right, a.p.at(-1), a.p[a.W * (a.glieder - 1)], [a.x + Math.sin(a.yaw) * 1.65, a.z + Math.cos(a.yaw) * 1.65]]) {
          const [sx, sy] = screen(px, pz);
          if (sx < 0 || sx > W) outside = true;
          top = min(top, sy); bottom = max(bottom, sy);
        }
      }
      const bar = this.hud?.unten;
      const limit = bar?.offsetHeight ? bar.getBoundingClientRect().top : H;
      if (plan.canDeploy && (outside || bottom > limit || top < 0)) {
        const c = this.inset ??= Object.assign(document.createElement('canvas'), { width: 224, height: 112 });
        if (c.parentElement !== e) e.prepend(c);
        drawFrontInset(c, plan, screen);
      } else if (this.inset?.parentElement) this.inset.remove();
      const w = e.offsetWidth;
      x = max(8, min(round(screen(plan.cx, plan.cz)[0] - w / 2), W - w - 8));
      y = frontLabelY(this.hud, x, w, e.offsetHeight, top, bottom, H);
    } else if (this.hud?.verband?.el.offsetHeight || activeSubtitle(this.hud) || (this.hud?.unten?.offsetHeight && y + e.offsetHeight > this.hud.unten.getBoundingClientRect().top)) {
      // The pointer can still be on the field while its hint covers a card or subtitle, or slides under the panel.
      const { verband: companies, gruppen: squads, unten: panel } = this.hud, w = e.offsetWidth, h = e.offsetHeight;
      x = max(8, min(x, W - w - 8));
      for (const bar of [companies?.el, companies?.pages, squads?.el, activeSubtitle(this.hud), panel]) {
        if (!bar || bar.hidden) continue;
        const r = bar.getBoundingClientRect();
        if (x < r.right && x + w > r.left && y < r.bottom && y + h > r.top) {
          y = frontLabelY(this.hud, x, w, h, this.py, this.py, H);
          break;
        }
      }
    }
    e.style.transform = `translate(${max(8, min(x, W - e.offsetWidth - 8))}px, ${min(y, H - e.offsetHeight - 8)}px)`;
  }
  bild(k) {
    if (this._b === k) return;
    this._b = k;
    if (!k) { this.el.style.cursor = 'default'; return; }
    const fallback = k === 'forbid' ? 'not-allowed' : k === 'build' ? 'crosshair' : 'pointer';
    const id = { climb: 'ladderUp', enter: 'crew', forbid: 'cancel' }[k] || k;
    // The pointer tip stays at (4, 4) for every command. Keep the badge clear of the target.
    const tip = '<path fill="#201b15" d="M4 4V22L9 18L12 24L16.5 22L13.5 16H18Z"/><path fill="#fff5d5" d="M5.5 7.5V19L9.5 15.5L12.8 22L14.5 21L11 14.5H14Z"/>';
    const badge = `<g transform="translate(18 1)">${icon(id, { size: 18, vektor: true })}</g>`;
    this.el.style.cursor = `${dataURL(svg('0 0 36 36', 36, 36, tip + badge))} 4 4, ${fallback}`;
  }

  // ---------- Was passiert beim Rechtsklick? ----------
  // SICHTLINIE: Sind nur Schützen gewählt, und keiner hat vom Boden aus freie Sicht auf diesen Feind am Boden? Dann sagt es der Zeiger, bevor der Befehl ins Leere geht
  keinSchussfeld(S, t) { if (!SCHLACHT.SICHTLINIE?.befehl) return false; const w = this.game.world; let n = 0; for (const id of S) { const u = w.unit(id); if (!u || u.crew) continue; const d = UNITS[u.u]; if (!d.rng || d.engine) return false; if (!verdeckt(w, u, t)) return false; n++; } return n > 0; }
  // Alle Gewählten fliehen: Kein Befehl erreicht sie, also verspricht der Zeiger auch keinen
  taub(S) { const w = this.game.world; if (!S.length || !w.vb?.length) return false; const F = new Set(w.vb.filter(V => V.ph === 'flieht').map(V => V.id)); return F.size > 0 && S.every(id => F.has(w.unit(id)?.vb)); }
  gruppen(ids) { const w = this.game.world, M = new Map(); for (const id of ids) { const u = w.unit(id); if (!u || (u.crew && !UNITS[u.u]?.engine)) continue; const L = M.get(u.u); if (L) L.push(id); else M.set(u.u, [id]); } return M; }
  absicht(h, shift = this.down?.shift ?? (this.tasten?.has('ShiftLeft') || this.tasten?.has('ShiftRight'))) {
    if (!h.unit && !h.wall && !h.bld && !this.onMap(h)) return { k: 'nichts', bild: '' };
    if (this.taub(this.game.soldiers)) return { k: 'taub', bild: 'forbid', txt: SAGT.nein.flieht, schlecht: true };
    return (!shift && this.nochmal(h)) || this.deutung(h, shift);
  }
  // Was der Klick hieße, wenn alle hören. Fliehende bekommen genau diesen Befehl: Die Simulation lehnt ihn ab, merkt sich aber den Angriff für nach dem Sammeln (WIEDER_VOR.merk)
  deutung(h, shift) {
    let b = h.bld && this.game.world.bld(h.bld); const g = this.game, w = g.world, S = g.soldiers, u = h.unit && w.unit(h.unit), own = pl => pl === g.me, foe = pl => pl !== -1 && w.foe(g.me, pl);
    if (!S.length) { if (g.sel.bld) { const q = w.bld(g.sel.bld); if (q && own(q.pl) && BLD[q.t].engine && u && foe(u.pl)) return { k: 'ziel', bild: 'attack', txt: 'Geschütz auf dieses Ziel richten' }; } return { k: 'nichts', bild: '' }; }
    const escort = !shift && guardOrder(g, u, S);
    if (escort) return escort;
    const abl = !shift && u && own(u.pl) && u.vb && this.abloesung(u, S); if (abl) return abl;
    const G = this.gruppen(S), nur = t => G.size === 1 && G.has(t); if (b?.att && own(b.pl) && !(BLD[b.t].crew && G.has('engineer'))) b = w.bld(w.occ[b.z * w.N + b.x]); if (u && u.pl !== -1 && foe(u.pl)) return { k: 'feind', id: u.id, bild: 'attack', txt: `${UNITS[u.u]?.n || 'Feind'} angreifen` + (this.keinSchussfeld(S, u) ? '. Kein Schussfeld, die Mauer deckt ihn' : this.keinWeg(h, S)) };
    if (u && own(u.pl) && UNITS[u.u]?.engine && G.has('engineer') && (u.cw?.length || 0) < UNITS[u.u].crew) return { k: 'geraet', id: u.id, bild: 'enter', txt: `${UNITS[u.u].n} besetzen` };
    if (b?.t === 'hamlet' && !w.flags.pr) return weilerZiel(w, b, g.me);
    if (b?.t === 'stairs' && b.prog >= 1 && !S.every(id => UNITS[w.unit(id)?.u]?.engine)) {
      const [tx, tz] = this.treppenZiel(b);
      if (tx !== undefined && this.erreichbarOben(S, tx, tz)) return { k: 'hinauf', bild: 'climb', txt: 'Auf die Mauer', x: tx, z: tz };
    }
    let platz = null;
    if (b && b.pl !== -1 && foe(b.pl) && !shift && ZIVIL_BAU.has(b.t)) {
      const gp = this.rig?.ground(this.px, this.py) || { x: h.x, z: h.z };
      const feind = this.feindBeiDach(gp);
      if (feind) return { k: 'feind', id: feind.id, bild: 'attack', txt: `${UNITS[feind.u]?.n || 'Feind'} angreifen` + (this.keinSchussfeld(S, feind) ? '. Kein Schussfeld, die Mauer deckt ihn' : this.keinWeg(gp, S)) };
      if (imZielRing(w, gp.x, gp.z)) { b = null; platz = { x: gp.x, z: gp.z }; }
    }
    if (b && b.pl !== -1 && foe(b.pl)) {
      const d = BLD[b.t];
      if (d.top && b.prog >= 1 && !shift && !nur('ladder') && !nur('belfry') && !nur('sapper') && this.nurLeichte(S) && this.erreichbarOben(S, b.cx, b.cz)) {
        return { k: 'hinauf', bild: 'climb', txt: `Auf ${d.gate ? 'das Torhaus' : 'den Turm'}`, x: b.cx, z: b.cz };
      }
      return { k: 'bau', id: b.id, bild: 'attack', txt: nur('sapper') ? 'Stollen darunter graben' : `${d.n} angreifen` + (b.gate && this.nahDabei(S) ? '' : this.keinWeg(this.zugang(b), S, 1, 1)) }; // am Tor schlägt das Fußvolk selbst zu
    }
    if (b && own(b.pl)) { const d = BLD[b.t]; if (d.crew && G.has('engineer')) return { k: 'geschuetz', id: b.id, bild: 'enter', txt: `${d.n} besetzen` }; if (b.t === 'siegetent' && G.has('engineer')) return { k: 'helfen', id: b.id, bild: 'build', txt: 'Beim Bauen helfen' }; if (d.top && b.prog >= 1) return { k: 'hinauf', bild: 'climb', txt: `Auf ${d.gate ? 'das Torhaus' : 'den Turm'}`, x: b.cx, z: b.cz }; }
    if (b?.t === 'hamlet') return { k: 'gehen', bild: 'move', txt: `Nach ${b.name}` };
    if (h.wall) { const i = h.wall[1] * w.N + h.wall[0], o = w.wown[i]; if (w.foe(g.me, o) && !shift && !nur('ladder') && !nur('belfry') && !nur('sapper') && WALL_BY_K[w.wk[i]]?.walk && this.nurLeichte(S) && this.erreichbarOben(S, h.wall[0] + 0.5, h.wall[1] + 0.5)) return { k: 'hinauf', bild: 'climb', txt: 'Auf die Mauer', x: h.wall[0] + 0.5, z: h.wall[1] + 0.5 }; if (w.foe(g.me, o) && !nur('ladder') && !nur('belfry') && !nur('sapper') && !shift) { const los = this.wegVomFeind(h, S); if (los) return { k: 'gehen', bild: 'move', txt: 'Vom Feind lösen, hierher zurück', von: los }; } if (w.foe(g.me, o)) return { k: 'mauer', w: h.wall, bild: 'attack', txt: nur('ladder') ? 'Leiter anlegen' : nur('belfry') ? 'Hier andocken' : nur('sapper') ? 'Stollen darunter graben' : 'Mauer stürmen' }; if (WALL_BY_K[w.wk[i]]?.walk) return { k: 'hinauf', bild: 'climb', txt: 'Auf die Mauer', x: h.wall[0] + 0.5, z: h.wall[1] + 0.5 }; }
    const i = floor(h.z) * w.N + floor(h.x), M = w.moat[i], kann = [...G.keys()].some(t => UNITS[t].can?.includes('dig')); if (M === 1 && w.friend(g.me, w.moatOwn[i]) && kann) return { k: 'graben', bild: 'build', txt: 'Graben ausheben' }; if (M === 2 && w.foe(g.me, w.moatOwn[i]) && kann) return { k: 'zuschuetten', bild: 'build', txt: 'Graben zuschütten' };
    const los = !shift && this.wegVomFeind(h, S); if (los) return { k: 'gehen', bild: 'move', txt: 'Vom Feind lösen, hierher zurück', von: los };
    const reihe = !shift && this.abloesungNah(h, S); if (reihe) return reihe;
    if (!shift && this.ausweichen(h, S)) return { k: 'gehen', bild: 'move', txt: 'Hierher zurück' };
    const hp = platz || h, hatG = this.hatGeraet(S), geschuetz = hatG && turmGefahr(w, g.me, hp.x, hp.z);
    if (this.feindNah(hp, S) && !schonZiel(g, 'order', hp)) return { k: 'vor', bild: 'attack', platz, txt: 'Hierher vorrücken' + (this.keinWeg(hp, S, 1) || (geschuetz ? `, im Schussfeld (${geschuetz.n})` : this.beschossen(hp) ? ', in Schussweite der Mauer' : '')), ...(geschuetz ? { schlecht: 'achtung' } : null) };
    const zu = this.keinWeg(hp, S, 1); return { k: 'gehen', bild: 'move', platz, txt: zu ? 'Hierher gehen' + zu : geschuetz ? `Im Schussfeld (${geschuetz.n})` : this.beschossen(hp) ? 'In Schussweite der Mauer' : undefined, ...(geschuetz && !zu ? { schlecht: 'achtung' } : null) };
  }
  befehl(D) {
    if (D.richtung) return this.frontSetzen(D);
    const g = this.game, h = this.treffer(true, D), S = g.soldiers, q = D.shift ? 1 : undefined;
    if (!h) return; const a = this.absicht(h, D.shift); this.ausfuehren(a, h, S, q);
    this.eben = !q && (a.k === 'gehen' || a.k === 'vor') && !a.platz ? { a, x: h.x, z: h.z, t: g.world.t, w: g.world, wer: new Set(S) } : null;
  }
  // Rechtsklick auf den Randpfeil einer Marke: derselbe Befehl wie ein Rechtsklick auf die Stelle selbst
  zurMarke({ x, z, id }) {
    const w = this.game.world, S = this.game.soldiers, u = id && w.unit(id), h = { x, z, ...(u?.hp > 0 && w.foe(this.game.me, u.pl) ? { unit: id } : null) };
    if (S.length) this.ausfuehren(this.absicht(h, false), h, S);
  }
  quittung(art, x, z) { this.quittiert = true; this.stage.ping(art, x, z); this.game.play(art === 'attack' ? 'order_attack' : 'order_move'); }
  aufteilen(S) {
    const G = this.gruppen(S);
    const nimm = f => { const L = []; for (const [t, ids] of G) if (f(t, UNITS[t])) { L.push(...ids); G.delete(t); } return L; };
    return { nimm, rest: () => [...G.values()].flat() };
  }
  // Zeiger und Rechtsklick teilen die Ziele gleich auf. Nur beim Klick schickt o die Befehle ab.
  angriffsZiele(a, S, o) {
    const w = this.game.world, form = this.game.form ? 1 : undefined, { nimm, rest } = this.aufteilen(S); let r;
    const mitte = (() => { let x = 0, z = 0, n = 0; for (const id of S) { const u = w.unit(id); if (u) { x += u.x; z += u.z; n++; } } return [x / (n || 1), z / (n || 1)]; })(), vor = (x, z, d) => { const l = hypot(mitte[0] - x, mitte[1] - z) || 1, k = min(d, l) / l; return { x: x + (mitte[0] - x) * k, z: z + (mitte[1] - z) * k }; };
    switch (a.k) {
      case 'feind': { const t = w.unit(a.id), H = nimm(k => HELFER.has(k)); r = o(rest(), { o: 'att', tg: a.id }); if (H.length) { const r2 = o(H, { o: 'move', ...vor(t.x, t.z, 9), form }, rest().length > 0); r = rest().length ? r : r2; } return r.ok && [t.x, t.z]; }
      case 'bau': { const b = w.bld(a.id), P = nimm(k => k === 'sapper'), H = nimm(k => HELFER.has(k)), F = rest(); if (P.length && (r = o(P, { o: 'tunnel', b: a.id }, true)).ok === false) r = o(P, { o: 'att', b: a.id }, F.length > 0); if (F.length) r = o(F, { o: 'att', b: a.id }); if (H.length) { const r2 = o(H, { o: 'move', ...vor(b.cx, b.cz, max(b.w, b.d) / 2 + 4), form }, true); r ||= r2; } return r?.ok && [b.cx, b.cz]; }
      case 'mauer': {
        const [x, z] = a.w, L = nimm(k => k === 'ladder'), B = nimm(k => k === 'belfry'), P = nimm(k => k === 'sapper'), W = nimm(k => WERFER.has(k) || STOESSER.has(k)), H = nimm(k => HELFER.has(k)), R = nimm((k, d) => d.rng && !d.engine), E = nimm((k, d) => d.engine), F = rest(), voll = [], nah = []; for (let i = -1; i < L.length + 3; i++) nah.push(i);
        if (L.length) { const [mx, mz] = this.quer(a.w, mitte); L.forEach((id, i) => { const k = i % 2 ? (i + 1) / 2 : -i / 2, p = this.mauerNah(x + mx * k * 2, z + mz * k * 2, a.w); voll.push(o([id], { o: 'ladder', w: p }, i > 0)); }); } if (B.length) voll.push(o(B, { o: 'dock', w: a.w })); if (P.length) voll.push(o(P, { o: 'tunnel', w: a.w })); if (W.length) voll.push(o(W, { o: 'att', w: a.w }));
        if (F.length) {
          const l = hypot(x + 0.5 - mitte[0], z + 0.5 - mitte[1]) || 1, d = 4.5, hinter = { x: x + 0.5 + (x + 0.5 - mitte[0]) / l * d, z: z + 0.5 + (z + 0.5 - mitte[1]) / l * d };
          // MAUER_HACKEN: kein Gerät gewählt, das die Mauer öffnet oder überwindet. Dann schlägt das Fußvolk selbst auf dieses Mauerstück ein und rückt danach durch die Lücke vor,
          // statt davor zu warten oder einen weiten Umweg hinter die Mauer zu laufen.
          const hackt = SCHLACHT.MAUER_HACKEN && !L.length && !B.length && !P.length && !W.length ? o(F, { o: 'att', w: a.w, ...(this.innenseite(a.w, mitte, d) || hinter) }) : null; // x, z: Ist das Stück gefallen, geht es dort hindurch
          voll.push(hackt && (hackt.ok || schonZiel(this.game, 'order', { x: x + 0.5, z: z + 0.5 })) ? hackt : o(F, { o: 'amove', ...hinter, form })); // in der Schonzeit bleibt es bei der einen Absage „Kein Angriff“
        } if (R.length) voll.push(o(R, { o: 'amove', ...vor(x + 0.5, z + 0.5, 11), form }, voll.length > 0)); const Z = [...H, ...E]; if (Z.length) voll.push(o(Z, { o: 'move', ...vor(x + 0.5, z + 0.5, 9), form }, voll.length > 0));
        return voll.some(v => v.ok) && [x + 0.5, z + 0.5];
      }
    }
  }
  // Gemischte Truppen verteilen sich selbst: Leitern an die Mauer, Wurfgeschütze auf die Mauer, der Rest stürmt
  ausfuehren(a, h, S, q) {
    const g = this.game, w = g.world, form = g.form ? 1 : undefined, o = (ids, x, still) => (ids.length ? g.cmd({ t: 'order', ids, q, ...x, ...(still ? { quiet: true } : {}) }) : { ok: true });
    if (a.k === 'taub') return this.ausfuehren(this.deutung(h, !!q), h, S, q); // Die Absage samt Nummer des Fähnleins gibt die Simulation
    if (a.k === 'feind' || a.k === 'bau' || a.k === 'mauer') {
      const ziel = this.angriffsZiele(a, S, o);
      if (ziel) this.quittung('attack', ...ziel);
      return;
    }
    const { nimm, rest } = this.aufteilen(S); let r;
    switch (a.k) {
      case 'escort': {
        const lord = w.unit(a.id);
        const result = g.cmd({ t: 'order', o: 'escort', ids: a.ids, tg: a.id });
        if (result.ok) {
          this.quittung('move', lord.x, lord.z);
          if (!result.why && result.n < a.ids.length) g.toast(`Leibwache · ${result.n} von ${a.ids.length}`, 1);
        }
        break;
      }
      case 'geraet': r = o(nimm(k => k === 'engineer'), { o: 'crew', tg: a.id }); if (r.ok) this.quittung('enter', h.x, h.z); break; case 'geschuetz': r = o(nimm(k => k === 'engineer'), { o: 'crew', b: a.id }); if (r.ok) this.quittung('enter', h.x, h.z); break; case 'helfen': r = o(nimm(k => k === 'engineer'), { o: 'build', b: a.id }); if (r.ok) this.quittung('repair', h.x, h.z); break;
      case 'hinauf': { const E = nimm((k, d) => d.engine); r = o(rest(), { o: 'move', x: a.x, z: a.z, up: 1, form }); if (E.length) o(E, { o: 'move', x: h.x, z: h.z }, true); if (r.ok) this.quittung('climb', a.x, a.z); break; }
      case 'graben': case 'zuschuetten': { const L = nimm((k, d) => d.can?.includes('dig')), R = rest(); r = o(L, { o: a.k === 'graben' ? 'dig' : 'fill', x: floor(h.x), z: floor(h.z) }); if (R.length) o(R, { o: 'move', x: h.x, z: h.z, form }, true); if (r.ok) this.quittung('dig', h.x, h.z); break; }
      case 'abloesen': r = g.cmd({ t: 'verband', o: 'abloesen', vb: a.vb, fuer: a.fuer }); if (r.ok) this.quittung('attack', h.x, h.z); break;
      case 'gehen': { const { x, z } = a.platz || h; r = (a.von && this.zurueck(a.von, x, z, S)) || o(S, { o: 'move', x, z, form }); if (r.ok) this.quittung('move', x, z); break; }
      case 'vor': { const { x, z } = a.platz || h; r = vorruecken(g, x, z, q, form); if (r.ok) this.quittung('attack', x, z); break; }
    }
  }
  quer([x, z]) { const w = this.game.world, i = z * w.N + x, ns = (w.wk[i - w.N] ? 1 : 0) + (w.wk[i + w.N] ? 1 : 0), ew = (w.wk[i - 1] ? 1 : 0) + (w.wk[i + 1] ? 1 : 0); return ns > ew ? [0, 1] : [1, 0]; }
  mauerNah(x, z, sonst) { const w = this.game.world; x = round(x); z = round(z); for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.wk[(z + b) * w.N + x + a] > 1) return [x + a, z + b]; return sonst; }

  // ---------- Neulinge ----------
  // Links wählt aus, Befehle gibt die rechte Taste. Bis die ersten gegeben sind, steht das am Zeiger, und ein Linksklick aufs Ziel kostet nicht gleich die ganze Auswahl
  neuling(a) { return this.befohlen < GEUEBT && this.game.settings.tips !== false && a.k !== 'nichts' && a.k !== 'ziel' && a.k !== 'taub' && this.game.soldiers.length > 0; }
  uebt() { if (this.befohlen >= GEUEBT) return; this.befohlen++; try { localStorage.setItem(BEFEHLE, String(this.befohlen)); } catch { /* dann gilt es bis zum Schließen */ } }
  get zweiFinger() { const p = this.game.settings.pad; return p === 'pad' || (p !== 'mouse' && !!this.pad); }
  vertan(D, h, t) {
    // Nach dem ersten Befehl muss ein Linksklick den Stand am Dorfplatz zeigen.
    if (this.befohlen && h.bld && !h.unit && this.game.world.bld(h.bld)?.t === 'hamlet' && !this.game.world.flags.pr) return false;
    const a = this.absicht(h), wer = h.unit && this.game.world.unit(h.unit); if (wer?.pl === this.game.me) return false; // Wer links auf einen eigenen Mann klickt, will ihn wählen, auch wenn ein Rechtsklick dort „Vorrücken“ hieße
    if (D.shift || a.k === 'escort' || !this.neuling(a) || this.gemahnt > 1 || t - this.mahnT < 4000 || (a.k === 'gehen' && !a.txt && (h.bld || h.wall || h.unit))) return false; // wer gleich noch einmal klickt, meint es so
    const hinweis = schonKlick(this, a, a.platz || h);
    this.gemahnt++; this.mahnT = t; this.game.toast(hinweis?.schlecht ? hinweis.txt : this.zweiFinger ? 'Ein Finger wählt aus, zwei Finger befehlen.' : 'Links wird ausgewählt, rechts befohlen.', 1); return true;
  }

  // ---------- Linksklick ----------
  // Ein stockendes Bild kann die beiden Klicks verzögert oder zusammen ausliefern.
  klick(D, t = performance.now()) {
    const g = this.game, w = g.world, h = this.treffer(true); if (!h || this.vertan(D, h, performance.now())) return; let u = h.unit && w.unit(h.unit);
    const v = D.person && bewohner(w, g.me, D.person), vor = this.stelle; if (v && v.hp > 0 && (!v.inside || amBau(this.stage, v)) && !u?.mil && !h.dahinter) u = v;
    // Zweiter Klick auf dieselbe Stelle: vom Menschen zu seinem Betrieb und zurück
    if (vor && t - vor.t > 380 && hypot(D.x - vor.x, D.y - vor.y) <= 6 && !D.shift) { const b = u && !u.mil && u.pl === g.me && h.bld === (amBau(this.stage, u)?.id || u.job) ? h.bld : 0; if (b && g.sel.units.length === 1 && g.sel.units[0] === u.id) u = null; else if (!u && h.dahinter && g.sel.bld === h.bld) u = bewohner(w, g.me, h.dahinter); }
    this.stelle = { x: D.x, y: D.y, t };
    if (u) {
      const last = this.zuletzt;
      // Moving ranks can put a neighbour under the second click. Separate clicks on distant companies stay independent.
      if (u.pl === g.me && u.mil && last.id && last.selection === g.sel && t >= last.t && t - last.t < 380 &&
          last.shift === D.shift && (last.id === u.id || hypot(D.x - last.x, D.y - last.y) <= 5) &&
          w.unit(last.id)?.u === u.u) {
        const ids = this.stage.box(0, 0, this.el.clientWidth, this.el.clientHeight, g.me).filter(id => w.unit(id)?.u === u.u);
        // The first click selected a whole company. Add only the visible type
        // to the selection that preceded the double click.
        g.select(D.shift && last.before ? [...last.before, ...ids] : ids, { einzeln: true });
        this.zuletzt.id = 0;
        return;
      }
      const before = D.shift && u.pl === g.me ? g.soldiers : null, volk = u.u === 'civ' && u.pl === g.me;
      if (volk && last.volk && t - last.t < 380 && (last.volk === u.id || hypot(D.x - last.x, D.y - last.y) <= 5) && this.hud?.folge?.folge(w.unit(last.volk)?.hp > 0 ? last.volk : u.id)) { this.zuletzt = {}; return; } // Doppelklick: folgen
      g.select([u.id], { add: !!before?.length }); if (u.u === 'civ' && u.pl === g.me) w.cmd({ t: 'kennen', pl: g.me, id: u.id });
      this.zuletzt = { t, volk: volk ? u.id : 0, id: u.pl === g.me && u.mil ? u.id : 0, x: D.x, y: D.y, shift: D.shift, before, selection: g.sel };
      return;
    }
    this.zuletzt.id = 0; if (h.bld) { if (D.shift) return; g.selectBld(h.bld); g.play('select'); return; } if (h.wall && w.wown[h.wall[1] * w.N + h.wall[0]] === g.me) { g.selectWall(...h.wall); return; } if (!D.shift) g.clearSel();
  }
  sammeln(D) { const g = this.game, w = g.world, b = w.bld(g.sel.bld), h = this.treffer(true); if (!b || b.pl !== g.me || !h || D.weit > 14) return false; const d = BLD[b.t]; if (d.engine && h.unit && w.foe(g.me, w.unit(h.unit)?.pl ?? g.me)) { if (g.cmd({ t: 'target', id: b.id, tg: h.unit }).ok) this.quittung('attack', h.x, h.z); return true; } if (d.recruit && !h.bld) { if (g.cmd({ t: 'rally', id: b.id, x: h.x, z: h.z }).ok) this.quittung('rally', h.x, h.z); return true; } return false; }

  // ---------- Klicks in einem Modus ----------
  modusKlick(D) {
    const g = this.game, m = g.mode, h = this.treffer(true); if (!m || !h) return; this.vorschau();
    switch (m.k) {
      case 'build': {
        const da = h.bld && g.world.bld(h.bld); if (da?.pl === g.me && (m.x === undefined || m.why === BELEGT)) { g.setMode(null); g.selectBld(da.id); g.play('select'); return; } if (m.x === undefined) return; // Klick auf einen eigenen Bau meint diesen Bau
        if (m.why) { g.toast(m.why, 2); g.play('deny'); return; } const r = g.cmd({ t: 'build', b: m.b, x: m.x, z: m.z, rot: m.rot || 0 }), b = r.ok && g.world.bld(r.id); this.neu = true; if (!b) break;
        this.stage.ping('repair', b.cx, b.cz); m.eben = { id: b.id, x: h.x, z: h.z }; this.gebaut = { t: D.t, x: this.px, y: this.py }; this.stage.frisch = { w: g.world, id: b.id }; const d = BLD[m.b]; if (d.max === 1 || g.world.has(g.me, d.cost) || this.genug(m.b) || g.world.flags.bauzone?.t === m.b) this.weglegen(); break; // verlangt die Mission nach dem Turm etwas anderes, liegt das Werkzeug nicht im Weg
      }
      case 'order': this.auftragGeben(m, h, D); break;
      case 'engine': { const ids = g.world.units.filter(u => u.pl === g.me && u.u === 'engineer' && !u.crew && (g.sel.units.includes(u.id) || !g.sel.units.some(i => g.world.unit(i)?.u === 'engineer'))).map(u => u.id), r = g.cmd({ t: 'engine', ids, e: m.e, x: h.x, z: h.z }); if (r.ok && !D.shift) g.setMode(null); break; }
      case 'rally': { const r = g.cmd({ t: 'rally', id: m.id, x: h.x, z: h.z }); if (r.ok) { this.quittung('rally', h.x, h.z); g.setMode(null); } break; }
    }
  }
  // Aufträge und Werkzeug: Reicht das Gebaute (auch im Bau) für einen offenen Bauauftrag, oder ist er erfüllt, wandert das Werkzeug von selbst zurück an den Haken
  genug(t) { const g = this.game, w = g.world; return !!w.mission?.goals.some(z => !z.done && z.k === 'build' && [z.b].flat().includes(t) && reicht(w, g.me, z)); }
  erfuellt(e) { const g = this.game, m = g.mode, z = m && g.world?.mission?.goals[e.id]; if (z && ((z.k === 'build' && m.k === 'build' && [z.b].flat().includes(m.b)) || (z.k === 'walls' && m.k === 'wall' && !this.linie))) this.weglegen(); }
  weglegen() { this.game.setMode(null); if (this.hud) this.hud.bauAus = performance.now(); } // von selbst: Ein Esc gleich danach galt noch dem Werkzeug und öffnet kein Menü
  // Auftrag aus der Befehlsleiste: erst Knopf oder Taste, dann ins Gelände klicken
  // Steht das Ziel im Schussfeld feindlicher Schützen auf Mauer oder Turm? Wer dort sein Heer sammelt, verliert es, bevor er den Grund sieht
  // Der Punkt d Kacheln hinter dem Mauerstück auf der Hofseite. Wer schräg oder längs zur Mauer steht, bekäme mit der Blickrichtung allein einen Punkt draußen. null = die Mauer umschließt hier nichts
  innenseite([x, z], mitte, d) {
    const w = this.game.world, N = w.N; let best = null, wert = -Infinity;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let k = 1; while (k < 5 && w.inside(x + dx * k, z + dz * k) && w.wk[(z + dz * k) * N + x + dx * k]) k++; // mehrreihige Mauern
      if (!w.inside(x + dx * k, z + dz * k) || !w.nav.inner((z + dz * k) * N + x + dx * k)) continue;
      const v = dx * (x + 0.5 - mitte[0]) + dz * (z + 0.5 - mitte[1]); if (v > wert) { wert = v; best = { x: x + 0.5 + dx * (k - 1 + d), z: z + 0.5 + dz * (k - 1 + d) }; }
    }
    return best;
  }
  // Freier Boden dicht am Feind: Wer Kämpfer gewählt hat, rückt dorthin vor, statt im Marsch in den Feind zu laufen (KLICK_VOR). In der Schonzeit bleibt ein gesperrter Marsch gesperrt.
  feindNah(h, S) {
    const K = SCHLACHT.KLICK_VOR, w = this.game.world, me = this.game.me; if (!K || !S.some(id => { const u = w.unit(id); return u && u.u !== 'lord' && !UNITS[u.u].engine && !HELFER.has(u.u); })) return false;
    const zuSehen = this.stage?.seen; // nur wen das Bild gerade zeigt: Der Zeiger verrät keinen versteckten Feind
    return w.near(h.x, h.z, K.nah).some(u => u.mil && u.hp > 0 && u.pl !== -1 && u.u !== 'wolf' && w.foe(me, u.pl) && !u.up && !u.inside && !u.under && !UNITS[u.u].engine && hypot(u.x - h.x, u.z - h.z) < K.nah && (!zuSehen || zuSehen.includes(u)));
  }
  // Im Getümmel trifft man den einzelnen Mann schlecht: Es reicht der Boden in seiner Reihe, solange kein Feind näher am Klick steht
  abloesungNah(h, S) {
    const w = this.game.world, me = this.game.me, r = SCHLACHT.WECHSEL?.klick; if (!r) return null; let best = null, d = r;
    for (const u of w.near(h.x, h.z, r)) { if (!u.mil || !(u.hp > 0) || u.up) continue; const q = hypot(u.x - h.x, u.z - h.z); if (q < d) { d = q; best = u; } }
    return best && best.pl === me && best.vb ? this.abloesung(best, S) : null;
  }
  // Frisches Fußvolk gewählt, der Klick trifft ein eigenes Fähnlein im Gedränge: ablösen (SCHLACHT.WECHSEL). Wer selbst schon ringt oder Schützen, Reiter und Lose mitnimmt, meint etwas anderes
  abloesung(u, S) {
    const w = this.game.world, F = w.vb.find(V => V.id === u.vb); if (!F || !abloesbar(F)) return null; const Q = new Map(); for (const id of S) { const q = w.unit(id); if (!q || (q.u === 'banner' && !q.vb)) continue; if (!q.vb || q.vb === F.id) return null; Q.set(q.vb, (Q.get(q.vb) || 0) + 1); }
    const L = w.vb.filter(V => Q.has(V.id)); if (!L.length || L.some(V => V.g !== 'fuss' || Q.get(V.id) < deploymentSize(w, V))) return null; const N = abloeser(F, L); return N && { k: 'abloesen', vb: N.id, fuer: F.id, bild: 'attack', txt: `Fähnlein ${F.nr} ablösen` };
  }
  // Die Gewählten stecken im Gedränge, und der Klick liegt vom Feind aus gesehen hinter ihnen: Das ist ein Rückzug, auch wenn der Feind dem Ort noch nah ist. Sonst hieße „weg hier“ wieder „Vorrücken“
  // Es zählt der Kampf, der dem Klick am nächsten liegt: Ficht das Heer an mehreren Stellen, zeigte die Mitte aller Kämpfenden ins Leere, und hinter jedem dritten Fähnlein hieß derselbe Klick „Vorrücken“
  wegVomFeind(h, S) {
    const K = SCHLACHT.KLICK_VOR, w = this.game.world, me = this.game.me; if (!K?.weg) return false; let n = 0, L = []; const fest = new Map();
    for (const id of S) { const u = w.unit(id); if (!u || UNITS[u.u].engine || HELFER.has(u.u)) continue; n++; if (UNITS[u.u].rng) continue; if (u.vb && !fest.has(u.vb)) fest.set(u.vb, imKampf(w.vb.find(V => V.id === u.vb))); if (u.vb ? fest.get(u.vb) : u.tg && w.near(u.x, u.z, 2.5).some(e => e.id === u.tg)) L.push(u); }
    if (!L.length || L.length < n * K.anteil) return false; const weit = u => hypot(u.x - h.x, u.z - h.z), erster = L.reduce((a, u) => (weit(u) < weit(a) ? u : a)), G = L.filter(u => (erster.vb ? u.vb === erster.vb : !u.vb && hypot(u.x - erster.x, u.z - erster.z) < K.weit)), x = G.reduce((a, u) => a + u.x, 0) / G.length, z = G.reduce((a, u) => a + u.z, 0) / G.length; let fx = 0, fz = 0, f = 0; const zuSehen = this.stage?.seen;
    for (const u of w.near(x, z, K.weit)) if (u.mil && u.hp > 0 && u.pl !== -1 && !u.up && !u.inside && !u.under && w.foe(me, u.pl) && (!zuSehen || zuSehen.includes(u))) { fx += u.x; fz += u.z; f++; }
    if (!f) return false; fx = x - fx / f; fz = z - fz / f; const l = hypot(fx, fz); return l > 0.3 && ((h.x - x) * fx + (h.z - z) * fz) / l > K.weg && !(w.near(h.x, h.z, 1.5).some(u => u.mil && u.hp > 0 && w.foe(me, u.pl) && !u.up)) && { x, z, vb: erster.vb }; // Mitte des Fähnleins, hinter das geklickt wurde
  }
  // Wer ungeduldig noch einmal auf dieselbe Stelle klickt, meint dasselbe. Sonst wechselte der Befehl, weil die Leute inzwischen anders stehen: erst lösen, dann vorrücken, dann wieder lösen
  nochmal(h) {
    const E = this.eben, K = SCHLACHT.KLICK_VOR, g = this.game, w = g.world, S = g.soldiers; if (!E || !K?.nochmal || E.w !== w || w.t - E.t > K.nochmal || h.bld || h.wall || hypot(h.x - E.x, h.z - E.z) > 2 || !S.every(id => E.wer.has(id))) return null; // Gefallene dürfen fehlen, neu darf keiner dabei sein
    const u = h.unit && w.unit(h.unit), rueck = !!E.a.von || E.a.txt === 'Hierher zurück'; if (u && !rueck && (w.foe(g.me, u.pl) || UNITS[u.u]?.engine || u.id === w.pl[g.me]?.lordId)) return null; // Beim Rückzug läuft oft jemand über die Stelle. Sonst gilt, wen man trifft
    if (u && w.foe(g.me, u.pl) && w.t - E.t > K.nochmal / 2) return null;
    return E.a;
  }
  // Rückzug mehrerer Fähnlein: Jedes geht um dieselbe Strecke zurück, die der Klick hinter dem kämpfenden liegt. Als gemeinsamer Marsch rückte sonst die Mitte des ganzen Heers auf den Klick, und auf breiter Front gingen die Fähnlein seitwärts oder sogar vor.
  // von.ziele: Beim wiederholten Klick gelten dieselben Orte. Schützen auf der Mauer bleiben beim Rückruf in den Hof oben
  zurueck(von, x, z, S) {
    const g = this.game, w = g.world, me = g.me, bleibt = inDenHof(w, me, x, z) ? bleibtOben(w, me, S.map(id => w.unit(id)).filter(u => u?.hp > 0)).map(u => u.id) : []; if (bleibt.length) S = S.filter(id => !bleibt.includes(id));
    if (!von.ziele) {
      const je = new Map(), rest = []; for (const id of S) { const u = w.unit(id); if (!u) continue; if (u.vb) { if (!je.has(u.vb)) je.set(u.vb, []); je.get(u.vb).push(id); } else rest.push(id); }
      const V = w.vb.filter(v => je.has(v.id) && v.ph !== 'flieht' && !v.oben); if (V.length < 2) return null; const F = V.find(v => v.id === von.vb), dx = x - (F?.mx ?? von.x), dz = z - (F?.mz ?? von.z); von.ziele = [];
      for (const v of V) { von.ziele.push({ ids: je.get(v.id), ...this.dahin(v, dx, dz, x, z) }); je.delete(v.id); } const los = [...rest, ...[...je.values()].flat()]; if (los.length) von.ziele.push({ ids: los, x, z });
    }
    let gut = null, schlecht = null; for (const q of von.ziele) { const ids = q.ids.filter(id => w.unit(id)?.hp > 0 && S.includes(id)); if (!ids.length) continue; const r = g.cmd({ t: 'order', o: 'move', ids, x: q.x, z: q.z, quiet: true }); if (r.ok) gut ||= r; else schlecht ||= r; }
    const r = gut ? { ok: true, n: von.ziele.length, ...(bleibt.length ? { why: obenText(bleibt.length) } : {}) } : schlecht || { ok: false, why: '' }; g.reportCommand?.({ t: 'order', o: 'move', ids: S, x, z }, r); return r;
  }
  // Das verschobene Ziel eines Fähnleins, so weit es ohne großen Umweg erreichbar ist: nicht jenseits der eigenen Mauer oder des Flusses. Sonst kürzer, zuletzt der Klick selbst
  dahin(v, dx, dz, x, z) {
    const w = this.game.world, k = q => max(1, min(w.N - 2, q)), a = w.nav.nearest(v.mx, v.mz, v.pl, -1, 4), hof = inDenHof(w, v.pl, x, z); if (a < 0) return { x, z };
    for (const f of [1, 0.75, 0.5, 0.25]) { const X = k(v.mx + dx * f), Z = k(v.mz + dz * f), i = w.idx(X, Z); if (!w.nav.pass(i, v.pl) || (hof && !inDenHof(w, v.pl, X, Z))) continue; const p = w.nav.find(a, i, v.pl, { force: 1, raw: 1 }); if (p && p.length <= hypot(dx, dz) * f * 1.8 + 8 && !p.some(n => n >= w.nav.S)) return { x: X, z: Z }; }
    return { x, z };
  }
  // Noch hat keiner den Feind am Hals, aber er ist heran: Schützen vor Reitern, ein Fähnlein vor dem Stoß. Liegt der Klick vom Feind aus hinter den Gewählten, wollen sie weg. „Vorrücken“ schickte sie sonst hinein
  // Die Mitte aller Gewählten allein genügt nicht: Stehen Trupps beiderseits des Feindes (Zange), liegt sie im Leeren. Muss auch nur ein Trupp am Feind vorbei, ist der Klick kein Rückzug
  ausweichen(h, S) {
    const K = SCHLACHT.KLICK_VOR, w = this.game.world, me = this.game.me; if (!K?.weg) return false; let n = 0, x = 0, z = 0, f = 0, fx = 0, fz = 0; const zuSehen = this.stage?.seen;
    for (const u of w.near(h.x, h.z, K.nah)) if (u.mil && u.hp > 0 && u.pl !== -1 && u.u !== 'wolf' && !u.up && !u.inside && !u.under && w.foe(me, u.pl) && (!zuSehen || zuSehen.includes(u))) { const d = hypot(u.x - h.x, u.z - h.z); if (d < 1.5) return false; if (d < K.nah) { fx += u.x; fz += u.z; f++; } }
    if (!f) return false; fx /= f; fz /= f;
    const T = this.trupps(S); for (const t of T) { n += t.n; x += t.x; z += t.z; } if (!n) return false; x /= n; z /= n;
    const ax = x - fx, az = z - fz, l = hypot(ax, az); if (l <= 0.3 || ((h.x - x) * ax + (h.z - z) * az) / l <= K.weg) return false;
    return T.every(t => ((t.x / t.n - fx) * ax + (t.z / t.n - fz) * az) / l > 0.5); // vom Feind aus stehen alle auf derselben Seite wie der Klick
  }
  // Die Gewählten nach Fähnlein, Lose nach Haufen. Summen der Orte und Kopfzahl. Wer flieht, hört nicht und zählt nicht mit
  trupps(S) {
    const w = this.game.world, M = new Map(), lose = [], weg = new Set(w.vb?.filter(V => V.ph === 'flieht').map(V => V.id));
    for (const id of S) {
      const u = w.unit(id); if (!u || u.up || UNITS[u.u].engine || HELFER.has(u.u) || (u.vb && weg.has(u.vb))) continue;
      let t = u.vb ? M.get(u.vb) : lose.find(q => hypot(q.x / q.n - u.x, q.z / q.n - u.z) < SCHLACHT.KLICK_VOR.weit); if (!t) { t = { n: 0, x: 0, z: 0 }; if (u.vb) M.set(u.vb, t); else lose.push(t); }
      t.n++; t.x += u.x; t.z += u.z;
    }
    return [...M.values(), ...lose];
  }
  hatGeraet(S) { const w = this.game.world; return S.some(id => { const u = w.unit(id); return u && UNITS[u.u]?.engine; }); }
  feindBeiDach(gp) {
    const w = this.game.world, me = this.game.me, seen = this.stage?.seen;
    let best = null, bd = 2.6;
    for (const u of w.near(gp.x, gp.z, 3.2)) {
      if (!u.mil || !(u.hp > 0) || u.pl === -1 || u.under || u.inside || !w.foe(me, u.pl)) continue;
      if (seen && !seen.includes(u)) continue;
      const d = hypot(u.x - gp.x, u.z - gp.z);
      if (d < bd) { bd = d; best = u; }
    }
    if (best || !this.stage?.screen) return best;
    let bp = 28;
    for (const u of seen || []) {
      if (!u.mil || !(u.hp > 0) || u.pl === -1 || u.under || u.inside || !w.foe(me, u.pl)) continue;
      const p = this.stage.screen(u.x, (u.y || w.hAt(u.x, u.z)) + 0.9, u.z);
      if (p[2] > 1) continue;
      const d = hypot(p[0] - this.px, p[1] - this.py);
      if (d < bp) { bp = d; best = u; }
    }
    return best;
  }
  beschossen(h) { const w = this.game.world, me = this.game.me; return w.near(h.x, h.z, 20).some(u => u.up && u.mil && u.hp > 0 && u.pl >= 0 && UNITS[u.u].rng && w.foe(me, u.pl) && hypot(u.x - h.x, u.z - h.z) < UNITS[u.u].rng + 1); }
  // Hinter eine geschlossene Mauer geschickt: Der Zeiger sagt vorher, dass die Leute draußen bleiben. auchSchuetzen: Auf Boden und Häuser gilt das auch für Schützen allein. Auf einen Feind schießen sie hinüber, dafür gibt es keinSchussfeld
  treppenZiel(b) {
    const w = this.game.world, D = w.nav.deck;
    for (const i of w.tiles(b)) if (D[i] > NO_DECK) return [i % w.N + 0.5, floor(i / w.N) + 0.5];
    return [];
  }
  nurLeichte(S) { const w = this.game.world; return S.some(id => w.unit(id)) && S.every(id => { const d = UNITS[w.unit(id)?.u]; return d && !d.engine && (d.rng || !(d.bdmg > 1)); }); }
  erreichbarOben(S, x, z) {
    const w = this.game.world; if (!w.inside(x, z)) return false;
    const i = w.idx(x, z); if (!(w.nav.deck[i] > NO_DECK)) return false;
    const ziel = i + w.nav.S;
    return S.some(id => { const u = w.unit(id); return u && u.hp > 0 && !UNITS[u.u]?.engine && w.nav.reach(w.idx(u.x, u.z) + (u.up ? w.nav.S : 0), ziel, this.game.me); });
  }
  keinWeg(h, S, auchSchuetzen, haus) { const w = this.game.world; if (!(auchSchuetzen ? S.some(id => { const u = w.unit(id); return u && !UNITS[u.u].engine; }) : this.nahDabei(S))) return ''; const r = this.hinterMauer(h, haus); return r === 2 ? '. Noch führt kein Weg hinaus' : r ? '. Noch führt kein Weg hinein' : ''; }
  // Wohin die Leute bei einem Haus wollen: vor die Tür, bei einem Tor auf die Hofseite
  zugang(b) { const w = this.game.world, N = w.N, d = w.door(b), i = b.gate ? w.gateEnds(b.t, b.x, b.z, b.rot).flat().find(i => !w.nav.solid[i] && w.nav.inner(i)) : undefined; return i !== undefined ? { x: i % N + 0.5, z: floor(i / N) + 0.5 } : { x: d[0], z: d[1] }; }
  nahDabei(S) { const w = this.game.world; return S.some(id => { const d = UNITS[w.unit(id)?.u]; return d && !d.rng && !d.engine; }); }
  hinterMauer(h, haus) { // zeigt der Zeiger auf etwas Festes, zählt der freie Boden daneben. haus: Kommt man von außen auf VERSPERRT heran, schlägt man es von dort, dieselbe Grenze wie beim Befehl
    const w = this.game.world, u = w.unit(this.game.soldiers[0]), S = w.nav.S; if (!u || !w.pl.some(p => p.alive && w.foe(this.game.me, p.id) && hypot(p.sx - h.x, p.sz - h.z) < 45)) return 0; let i = -1; for (let r = 0; r < 7 && i < 0; r++) for (const [a, b] of [[0, r], [r, 0], [0, -r], [-r, 0]]) { const j = w.idx(h.x + a, h.z + b); if (!w.nav.solid[j]) { i = j; break; } }
    const von = w.idx(u.x, u.z) + (u.up ? S : 0), rein = i >= 0 && w.nav.inner(i), raus = w.nav.inner(von % S); if (i < 0 || (!rein && !raus) || w.nav.reach(von, i, this.game.me)) return 0; const n = haus ? w.nav.nearest(h.x, h.z, this.game.me, von, 3) % S : -1; return n >= 0 && hypot(n % w.N + 0.5 - h.x, floor(n / w.N) + 0.5 - h.z) <= SCHLACHT.VERSPERRT ? 0 : !rein && raus ? 2 : 1;
  }
  auftrag(m, h) {
    const w = this.game.world, me = this.game.me, u = h.unit && w.unit(h.unit), b = h.bld && w.bld(h.bld), M = h.wall || this.mauerNah(floor(h.x), floor(h.z), null), fm = M && w.foe(me, w.wown[M[1] * w.N + M[0]]) ? M : null;
    switch (m.o) {
      case 'amove': return { txt: this.hinterMauer(h) ? 'Burg stürmen' : 'Hierher vorrücken' + (this.beschossen(h) ? ', in Schussweite der Mauer' : ''), bild: 'attack', c: { x: h.x, z: h.z } }; case 'move': return { txt: 'Hierher', bild: 'move', c: { x: h.x, z: h.z } }; case 'patrol': return { txt: 'Streife bis hierher', bild: 'move', c: { x: h.x, z: h.z } }; case 'fill': case 'dig': return { txt: m.o === 'fill' ? 'Graben zuschütten' : 'Graben ausheben', bild: 'build', c: { x: floor(h.x), z: floor(h.z) } };
      case 'ladder': case 'dock': return fm ? { txt: m.o === 'dock' ? 'Hier andocken' : 'Leiter hier anlegen', bild: 'climb', c: { w: fm } } : { txt: 'Eine feindliche Mauer wählen', schlecht: 1, bild: 'forbid' };
      case 'tunnel': return b && w.foe(me, b.pl) ? { txt: `Stollen unter: ${BLD[b.t].n}`, bild: 'attack', c: { b: b.id } } : fm ? { txt: 'Stollen unter diese Mauer', bild: 'attack', c: { w: fm } } : { txt: 'Eine feindliche Mauer oder einen Turm wählen', schlecht: 1, bild: 'forbid' };
      case 'crew': return u && u.pl === me && UNITS[u.u]?.engine ? { txt: `${UNITS[u.u].n} besetzen`, bild: 'enter', c: { tg: u.id } } : b && b.pl === me && BLD[b.t].crew ? { txt: `${BLD[b.t].n} besetzen`, bild: 'enter', c: { b: b.id } } : { txt: 'Ein eigenes Gerät wählen', schlecht: 1, bild: 'forbid' };
      case 'stelle': return b && w.foe(me, b.pl) && (b.gate || BLD[b.t].tower) ? { txt: `Hier soll es brechen: ${BLD[b.t].n}`, bild: 'attack', c: { x: b.cx, z: b.cz } } : fm ? { txt: 'Hier soll die Bresche hin', bild: 'attack', c: { x: fm[0] + 0.5, z: fm[1] + 0.5 } } : { txt: 'Mauer, Tor oder Turm wählen', schlecht: 1, bild: 'forbid' };
      case 'target': return u && w.foe(me, u.pl) ? { txt: 'Auf dieses Ziel schießen', bild: 'attack', c: { tg: u.id } } : { txt: 'Einen Feind wählen', schlecht: 1, bild: 'forbid' }; case 'ignite': return { txt: 'Hier anzünden', bild: 'attack', c: { x: h.x, z: h.z } };
      case 'att': return u && w.foe(me, u.pl) ? { txt: 'Angreifen', bild: 'attack', c: { tg: u.id } } : b && w.foe(me, b.pl) ? { txt: `${BLD[b.t].n} angreifen`, bild: 'attack', c: { b: b.id } } : fm ? { txt: 'Mauer angreifen', bild: 'attack', c: { w: fm } } : { txt: 'Ein Ziel wählen', schlecht: 1, bild: 'forbid' };
    } return { txt: 'Ziel wählen', bild: 'move', c: { x: h.x, z: h.z } };
  }
  auftragGeben(m, h, D) {
    const g = this.game, a = this.auftrag(m, h); if (!a.c) { g.toast(a.txt, 1); g.play('deny'); return; } const { k, o, id, ...mehr } = m; delete mehr.x; delete mehr.z; delete mehr.list; let r; if (o === 'target') r = g.cmd({ t: 'target', id, tg: a.c.tg }); else if (o === 'ignite') r = g.cmd({ t: 'ignite', ...a.c }); else if (o === 'stelle') r = g.cmd({ t: 'heer', o, ...a.c }); else if (o === 'amove') r = vorruecken(g, a.c.x, a.c.z, D.shift ? 1 : undefined, g.form ? 1 : undefined); else r = g.cmd({ t: 'order', ids: g.soldiers, o, ...mehr, ...a.c, q: D.shift ? 1 : undefined, form: g.form ? 1 : undefined });
    if (r.ok) { this.quittung(a.bild === 'attack' ? 'attack' : a.bild === 'climb' ? 'climb' : 'move', h.x, h.z); if (!D.shift) g.setMode(null); } void k;
  }

  // ---------- Mauern ziehen, Abreißen, Reparieren ----------
  // Ziehen und loslassen setzt einen Abschnitt. Nur klicken beginnt einen Streckenzug: jeder weitere Klick setzt ein Stück, Doppelklick oder Rechtsklick beendet
  mauerHoch(D) { const g = this.game, m = g.mode; if (!m || m.k !== 'wall') return; m.ruhe = null; this.mauerPlan(m); const ende = m.zug?.at(-1), sp = m.sperre; if (D.neu && D.weit < 9) return; if (!m.gut?.length) { if (sp && m.zug.length > 1) g.play('deny'); this.linie = null; return; } const mauer = WALLS[m.w].k < 4, offen = mauer && g.setup?.mission?.kind !== 'tutorial' /* dort kommt das Tor als nächster Auftrag */ && !ringZu(g.world, g.me), r = g.cmd({ t: 'wall', k: m.w, pts: m.gut }); if (r.ok && offen && ringZu(g.world, g.me)) g.toast('Der Ring ist zu, aber ohne Tor. So kommt niemand hinein oder hinaus.', 2); if (r.ok) m.ruhe = [this.px, this.py]; if (r.ok && r.short) g.toast(`Für ${r.short} Stück fehlt noch Material.`, 1);
    if (r.ok && sp) g.toast(`${WORT[sp.n] || sp.n} ${sp.n === 1 ? 'Kachel blieb' : 'Kacheln blieben'} frei, dort ${sp.feind ? 'sind Feinde zu nah' : sp.boden ? 'taugt der Boden nicht' : 'steht etwas im Weg'}.`, 1); const doppelt = D.t - (this.mauerT || 0) < 330; this.mauerT = D.t; if (r.ok && this.spur?.gilt) this.umzogen = true; this.linie = r.ok && !D.neu && D.weit < 9 && !doppelt ? ende : null; this.neu = true; }
  // schnelle Bewegungen überspringen Kacheln: der Weg seit dem letzten Mal wird in kleinen Schritten nachgefahren
  streich() { const D = this.down, x = this.px, y = this.py, x0 = D.sx ?? x, y0 = D.sy ?? y, n = min(48, floor(hypot(x - x0, y - y0) / 5)); for (let i = 1; i < n && this.down; i++) { this.px = x0 + (x - x0) * i / n; this.py = y0 + (y - y0) * i / n; this.strich(); } this.px = x; this.py = y; D.sx = x; D.sy = y; if (this.down) this.strich(); }
  strich() { if (!this.game.mode) return this.abbruch(); const D = this.down, g = this.game, w = g.world, h = this.treffer(true); if (h?.wall && w.wown[h.wall[1] * w.N + h.wall[0]] === g.me) { if (!h.bld || D.weit > 8) D.pts.set(h.wall.join(), h.wall); } else if (h) { const x = floor(h.x), z = floor(h.z), i = z * w.N + x; if (g.mode.k === 'raze' && w.moatOwn[i] === g.me && (w.moat[i] === 1 || w.pitch[i])) D.pts.set(x + ',' + z, [x, z]); } g.mode.list = [...D.pts.values()]; }
  pinselHoch(D) {
    const g = this.game, w = g.world, k = g.mode?.k; if (!k) return; g.mode.list = null; if (D.pts.size) { g.cmd({ t: k, pts: [...D.pts.values()] }); return; } const h = this.treffer(true), b = h?.bld && w.bld(h.bld); if (!b && k === 'repair' && h && w.schutt?.[floor(h.z) * w.N + floor(h.x)]) { g.toast('Hier steht nichts mehr. Die Lücke schließt ein neues Stück Mauer.', 1); return; } if (!b || b.pl !== g.me) return;
    if (k === 'raze' && g.settings.confirmRaze && (BLD[b.t].cost.stone > 15 || BLD[b.t].cost.gold > 60) && w.t - b.born > BAL.UNDO_TICKS && !(this.sicher === b.id && performance.now() - this.sicherT < 2600)) { this.sicher = b.id; this.sicherT = performance.now(); g.toast(`${BLD[b.t].n} wirklich abreißen? Noch einmal klicken.`, 2); return; } g.cmd({ t: k, id: b.id });
  }

  // ---------- Tastatur ----------
  taste(e) {
    const g = this.game, c = e.code, f = e.target; if (!g.world || this.menu?.isOpen || e.defaultPrevented || f?.matches?.('input:not([type=range]):not([type=checkbox]),textarea,select')) return; const key = (e.key || '').toLowerCase();
    if (c === 'Escape' && this.down?.anchor) { e.preventDefault(); this.cancelInput(); return; }
    if (c === 'Escape' && g.pionierWerk) { e.preventDefault(); g.pionierWerk = null; this.hud?.feldvorb?.tick(); return; }
    // Esc mitten im Auswahlrahmen verwirft nur den Rahmen. Fragte man erst die Oberfläche, räumte sie die alte Auswahl weg, und das Fähnlein war auch noch verloren
    if (c === 'Escape' && this.down?.art === 'rahmen') { e.preventDefault(); this.verwirf(); return; }
    if (c === 'KeyR' && !e.metaKey && (this.down?.richtung || g.mode?.k === 'front')) { e.preventDefault(); if (!e.repeat) { this.kehrt = !this.kehrt; g.play('click'); } return; }
    if ((e.metaKey || e.ctrlKey) && key === 'z') { e.preventDefault(); if (g.cmd({ t: 'undo' }).ok) g.toast('Zurückgenommen.', 1); return; } if (e.metaKey || e.ctrlKey) return;
    const drag = this.down;
    if (c === 'KeyF' && !e.altKey && !e.isComposing && drag?.weit > FRONT_DRAG &&
        (drag.richtung || drag.art === 'front') && this.frontWahl()?.canDeploy === true) {
      e.preventDefault();
      if (!e.repeat) {
        drag.layout = drag.layout === 'wings' ? 'reserve' : drag.layout === 'reserve' ? undefined : 'wings';
        g.play('click');
      }
      return;
    }
    if (c === 'Backspace' && !g.sel.bld && !g.sel.wall && g.soldiers.length && !this.hud?.offenesFenster) {
      if (f?.isContentEditable) return;
      e.preventDefault();
      if (e.repeat || e.isComposing || drag || e.altKey || e.shiftKey) return;
      // Umschalt lässt den Zielmodus für die nächste Wegmarke offen.
      const m = g.mode;
      const aiming = m?.k === 'front' || (m?.k === 'order' && ['amove', 'move', 'patrol', 'att'].includes(m.o));
      if (m && !aiming) return;
      const result = g.cmd({ t: 'verband', o: 'cancelLast', ids: g.soldiers });
      if (result.ok && !result.why) g.toast('Letzten Folgeauftrag gestrichen.', 1);
      return;
    }
    if (c.startsWith('Alt')) { e.preventDefault(); return; }
    if (this.hud?.taste?.(e)) {
      // Halt, Rückzug und Sturm ersetzen den angefangenen Zug. Beim Loslassen darf keine Front mehr folgen.
      if (drag?.anchor && (c === 'KeyH' || c === 'KeyI' || c === 'KeyO')) this.cancelInput();
      e.preventDefault(); return;
    }
    const m = g.mode, z = /^Digit(\d)$/.exec(c);
    // Ein vom aktiven Baupult freigegebenes P (z. B. Alt oder Texteingabe) nicht doch als Pause auslösen.
    if (c === 'KeyP' && this.hud?.bau?.scharf) return;
    if (z) { e.preventDefault(); if (!e.repeat) this.gruppe(+z[1], e); return; }
    switch (c) {
      case 'Escape': e.preventDefault(); if (this.down && ['mauer', 'pinsel', 'rahmen'].includes(this.down.art)) this.verwirf(); else if (this.linie) { this.linie = null; this.neu = true; } else if (m) g.setMode(null); else if (g.sel.units.length || g.sel.bld || g.sel.wall) g.clearSel(); else this.menu?.open('pause'); return;
      case 'Space': e.preventDefault(); if (!e.repeat) g.togglePause(); return; case 'KeyP': case 'Pause': if (!e.repeat) g.togglePause(); return; case 'Home': case 'KeyH': g.home(); return;
      case 'KeyR': case 'Period': case 'Comma': if (m?.k === 'build') { m.rot = ((m.rot || 0) + (c === 'Comma' || e.shiftKey ? 3 : 1)) & 3; this.gedreht = true; this.neu = true; this.zeigT = 0; g.play('click'); } return;
      case 'KeyC': {
        const units = g.sel.units.map(id => g.world.unit(id)).filter(Boolean);
        if (units.length && this.hud?.heer?.feld && units.every(u => u.pl === g.me && u.mil)) {
          focusTroops(this.hud, units);
        } else if (units.length) {
          const mean = axis => units.reduce((sum, u) => sum + u[axis], 0) / units.length;
          g.focus(mean('x'), mean('z'));
        } else {
          const building = g.world.bld(g.sel.bld);
          if (building) g.focus(building.cx, building.cz);
        }
        return;
      }
      case 'Delete': case 'Backspace': e.preventDefault(); this.weg_(e); return;
      case 'F6': e.preventDefault(); if (!e.repeat) g.quickSave(); return;
      case 'F8': e.preventDefault(); if (!e.repeat) this.lauf?.wechsle(); return; // Probe der Bewegungsschicht (laufschalter.js)
      case 'F9': e.preventDefault(); if (!e.repeat) g.quickLoad('F9'); return;
    }
    if (key === '+' || key === '-') { e.preventDefault(); g.setSpeed(max(1, min(BAL.SPEEDS.length - 1, (g.speed || g.last) + (key === '+' ? 1 : -1)))); return; }
    if (/^(Key[WASDQE]|Arrow|Page|Shift)/.test(c)) { this.tasten.add(c); if (c.startsWith('Arrow') || c.startsWith('Page')) e.preventDefault(); }
  }
  weg_() { const g = this.game, b = g.sel.bld && g.world.bld(g.sel.bld), t = performance.now(); if (g.sel.wall) { g.cmd({ t: 'raze', pts: [g.sel.wall] }); return; } if (!b || b.pl !== g.me) return; if (g.settings.confirmRaze && g.world.t - b.born > BAL.UNDO_TICKS && !(this.sicher === b.id && t - this.sicherT < 2600)) { this.sicher = b.id; this.sicherT = t; g.toast(`${BLD[b.t].n} wirklich abreißen? Noch einmal drücken.`, 2); return; } g.cmd({ t: 'raze', id: b.id }); }
  // Alt+Ziffer legt den Trupp fest, Umschalt+Ziffer nimmt ihn dazu, Ziffer ruft ihn, doppelt springt hin
  gruppe(n, e) {
    const g = this.game, w = g.world, L = g.groups[n]; if (e.altKey) { g.groups[n] = [...g.soldiers]; g.toast(g.groups[n].length ? `Trupp ${n}: ${g.groups[n].length} Mann` : `Trupp ${n} aufgelöst`, 1); g.emit('groups', g.groups); return; } const da = L.filter(id => w.unit(id)?.hp > 0); g.groups[n] = da; if (!da.length) return;
    const t = performance.now(); if (this.gruppeT[1] === n && t - this.gruppeT[0] < 380) { const U = da.map(i => w.unit(i)); g.focus(U.reduce((a, u) => a + u.x, 0) / U.length, U.reduce((a, u) => a + u.z, 0) / U.length); } this.gruppeT = [t, n]; g.select(da, { add: e.shiftKey });
  }
}
