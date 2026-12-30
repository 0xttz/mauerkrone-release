// Spieloberfläche: hält alle Teile zusammen, verteilt Ereignisse und Tasten, taktet die Auffrischung.
//   const hud = new Hud(element, game); hud.show(); hud.hide(); hud.update(dt)   Letzteres einmal je Bild
//   hud.highlight('build:woodcutter', 'Hier entlang')   Bedienteil hervorheben, hud.highlight(null) beendet
//   hud.menue = () => …   eigenes Pausenmenü statt des eingebauten; hud.ueber(ereignis) liegt der Zeiger auf der Oberfläche?
//   hud.taste(ereignis)   true = erledigt. Die Bedienung im Gelände (controls.js) reicht jede Taste zuerst hierher; ohne sie hört die Oberfläche selbst
//   game.hudUi            aktueller Größenfaktor, damit das Pausenmenü ihn übernehmen kann
// Der Tastaturplan steht bei tasten().
import './hud-bilder.js';
import { h, I, txt, cls, zeig, neu, kbd, taste, Hinweis, kl } from './hud-core.js';
import { Kopf } from './hud-top.js';
import { Baupult } from './hud-bau.js';
import { Wahl } from './hud-wahl.js';
import { Heerpult } from './hud-heer.js';
import { fieldOpening } from './field-opening.js';
import { vorlaeufig, Ziele, Meldungen, Blase, Gruppen } from './hud-melden.js';
import { Verbaende } from './hud-verband.js';
import { Karte, BEZUG } from './hud-karte.js';
import { Burgprobe } from './hud-burgprobe.js';
import { Buch, REITER } from './hud-buch.js';
import { Fenster } from './hud-menue.js';
import { Lehre } from './hud-lehre.js';
import { Siegel } from './hud-sicherung.js';
import { Sturmlage } from './sturmlage.js';
import { Audienz } from './hud-audienz.js';
import { Untertitel } from './untertitel.js';
import { kosten } from './hud-tips.js';
import { taste as fecht } from './fechtboden-hud.js';
import { tagebuchDa, TASTE } from './buch.js';
import { stand, MON } from '../data/preussen/kalender.js';
import { datumBei, marken } from '../sim/preussen-kalender.js';
import { frag, gespraech } from '../sim/rat.js';
import { FERTIG } from './teilen-kit.js';
import { hat, homes } from './hud-info.js';
import { BLD, WALLS } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { WORT } from '../data/schlacht.js';
import { teamHex } from '../data/teams.js';
import { KapitelTafel } from './hud-kapitel.js';
import { Marken } from './hud-marken.js';
import { Verfolgen } from './hud-verfolgen.js';
import { Feldvorbereitung } from './hud-feldvorbereitung.js';
import * as BAL from '../data/balance.js';

const STUFEN = ['hold', 'defend', 'attack'], EINGABE = 'input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select';
const BEFEHL = { KeyX: 'amove', KeyH: 'stop', KeyU: ['front', 'patrol'], KeyF: ['form', 'reihe'], KeyO: 'sturm', KeyI: 'zurueck', Period: 'feuer', Comma: 'verf', KeyG: ['engine', 'dig'], KeyL: 'ladder', KeyT: ['tunnel', 'dock'], KeyC: 'crew', KeyN: 'reload', KeyZ: 'ignite' };
const ORDER = { amove: 'Ziel für den Vormarsch anklicken', move: 'Ziel anklicken', patrol: 'Umkehrpunkt der Streife anklicken', fill: 'Feindlichen Wassergraben anklicken', dig: 'Geplanten Wassergraben anklicken', ladder: 'Feindliche Mauer anklicken', tunnel: 'Mauer oder Turm anklicken, darunter wird gegraben', dock: 'Mauer anklicken, an der das Ebenhoch anlegt', crew: 'Gerät ohne Mannschaft anklicken', ignite: 'Pechspur anklicken', target: 'Ziel für das Geschütz anklicken', stelle: 'Mauer, Tor oder Turm anklicken: Dort soll es brechen' };

export class Hud {
  constructor(root, game) {
    this.game = game; this.root = root; this.an = false; this.warte = []; this.el = h('.hud', { hidden: true, lang: 'de' }); root.append(this.el);
    this.hinweis = new Hinweis(this.el); this.top = new Kopf(this); this.unten = h('.unten'); this.el.append(this.unten); this.bau = new Baupult(this); this.wahl = new Wahl(this); this.heer = new Heerpult(this); this.gruppen = new Gruppen(this); this.verband = new Verbaende(this);
    this.satz = h('.modus', { hidden: true, role: 'status' }); this.el.append(this.satz); this.karte = new Karte(this); this.meld = new Meldungen(this); this.ziele = new Ziele(this); this.blase = new Blase(this); this.buch = new Buch(this); this.fenster = new Fenster(this); this.lehre = new Lehre(this); this.sturm = new Sturmlage(this); this.unter = new Untertitel(this); this.kapitel = new KapitelTafel(this); this.siegel = new Siegel(this); this.el.append(this.hinweis.el);
    this.teile = [this.top, this.bau, this.heer, this.gruppen, this.verband, this.meld, this.ziele, this.blase, this.karte, this.buch, this.fenster, this.lehre, this.unter, this.kapitel, this.sturm, this.siegel];
    this.marken = new Marken(this); this.teile.push(this.marken); // eigener Takt, siehe dort
    this.audienz = new Audienz(this); this.teile.push(this.audienz); // stellt sich selbst mit 300 ms in den Takt darunter
    // Takt in Millisekunden: je Bild kommt höchstens das überfälligste Teil dran
    this.takt = [[this.top, 250], [this.bau, 340], [this.heer, 260], [this.wahl, 200], [this.buch, 500], [this.ziele, 500], [this.karte, 200], [this.meld, 250], [this.blase, 250], [this.gruppen, 420], [this.verband, 250], [this.lehre, 250], [this.sturm, 320], [this.kapitel, 300], [this.fenster, 500], [{ tick: () => this.modus() }, 150], [{ tick: () => this.masz() }, 1000]].map(([t, ms], i) => ({ t, ms, n: i * 17 }));
    this.burgprobe = new Burgprobe(this); this.teile.push(this.burgprobe); this.takt.push({ t: this.burgprobe, ms: 500, n: 230 }); this.folge = new Verfolgen(this); this.teile.push(this.folge); this.takt.push(...this.folge.takt); // einem Dorfbewohner nachgehen
    this.feldvorb = new Feldvorbereitung(this); this.teile.push(this.feldvorb); this.takt.push({ t: this.feldvorb, ms: 250, n: 260 });
    this.zeit = 0; this.bildN = 0; const g = game; g.on('start', () => { this.neu(); this.show(); }); g.on('quit', () => this.hide()); g.on('sel', () => { if (this.w) { this.wahl.sel(); this.gruppen.tick(); this.heer.tick(); } }); g.on('mode', () => { this.bau.mode(); this.modus(); if (this.w && this.wahl.offen) this.wahl.tick(); this.heer.tick(); this.hinweis.hide(); }); g.on('speed', () => { if (this.w) { this.top.mode(); this.stand(); } });
    /* nach einem Gefecht erst die letzten Worte des Gegners lesen lassen */ g.on('end', e => { if (!this.w) return; const w = this.w, s = g.setup?.kind === 'sturm' && this.sturm.schluss(); setTimeout(async () => { if (this.w === w) try { await globalThis.szenen?.abgang(e); } catch (x) { console.error(x); } if (this.w === w) this.abspann(e); }, !g.stage ? 0 : s ? 8200 : e.win && !w.mission ? 5200 : 1800); }); g.on('settings', () => { this.masz(true); this.karte.alt = -1e9; if (this.w) { this.top.krone.style.setProperty('--team', this.farbe(this.me)); if (!g.settings.tips) this.lehre.zeige(null); } }); this.hoer('msg', m => { if (m.id === 'ansage' && this.ratG) { this.ratG.fehde = this.w.t; this.rat(true); } }); this.hoer('goal', e => this.ziel(e)); this.hoer('fallen', e => this.gefallen(e)); this.hoer('week', () => this.rat());
    this.steht = h('.steht-b', { hidden: true }, 'Pause'); this.el.append(this.steht); this.riegel(); this._mass = () => this.masz(true); this.leer = this.zog = false; this._auf = e => { if (e.type === 'keyup' && e.code !== 'Space') return; const l = e.type === 'keyup' && this.leer && !this.zog; this.leer = false; if (l && this.w && !this.offenesFenster) this.meld.springe(); }; this._zieh = () => { this.zog = true; }; this._taste = e => { if (e !== this.gesehen && !e.defaultPrevented && this.taste(e, true)) e.preventDefault(); };
    g.on('start', e => fieldOpening(this, e));
    this.watchCrew();
    this.hoer('cmd', ({ t }) => {
      if (t === 'pionier' || t === 'kriegskasse') { this.feldvorb.tick(); return; }
      if (!['wall', 'build', 'raze', 'undo', 'repair', 'upgrade'].includes(t)) return;
      this.top.tick();
      this.refreshHousing(this.top);
      this.bau.tick();
    });
    new MutationObserver(() => { if (this.an && !this.game.paused) this.masz(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] }); // das Menü setzt --ui beim Schließen zurück
  }
  get w() { return this.game.world; } get p() { return this.game.p; } get me() { return this.game.me; }
  get offenesFenster() { return this.fenster.offen; }
  hoer(ev, f) { this.game.on(ev, a => { if (this.w) f(a); }); }
  farbe(i) { const p = this.w?.pl[i]; return !p ? '#8c8272' : this.game.settings.colorblind ? BEZUG[this.karte.bez(i)] : teamHex(p.color); }
  wappen(p) { return { div: 'plain', a: teamHex(p.color), b: '#ecdfc4', charge: 'tower', c: '#f0e2c2' }; }

  // Zeitpunkt als Text und Marken für Zeitachsen (unter gut einem Jahr Jahreszeiten, sonst Jahre)
  datum(t) { if (this.w?.opt.tagebuch) { const s = stand(this.w.opt.tagebuch, t); return `${s.t}. ${MON[s.m - 1]}`; } if (this.w?.flags.kal) return datumBei(this.w, t); const T = t + (this.w?.opt.start || 0); return `${BAL.MONTHS[Math.floor(T % BAL.YEAR / BAL.MONTH)]} ${1250 + Math.floor((T + 2 * BAL.MONTH) / BAL.YEAR)}`; }
  jahresmarken(X) { if (X.length < 2) return []; if (this.w.opt.tagebuch) { const k = this.w.opt.tagebuch, L = []; for (let t = 0; t <= X.at(-1)[0]; t += 7 * k.tag) if (t >= X[0][0]) L.push([t, this.datum(t)]); return L; } if (this.w.flags.kal) return marken(this.w, X[0][0], X.at(-1)[0]); const o = this.w.opt.start || 0, a = X[0][0] + o, b = X.at(-1)[0] + o, kurz = b - a < BAL.YEAR * 1.3, st = kurz ? BAL.SEASON : BAL.YEAR * Math.max(1, Math.ceil((b - a) / BAL.YEAR / 5)), L = []; for (let t = Math.ceil(a / st) * st; t <= b; t += st) L.push([t - o, kurz ? BAL.SEASONS[Math.floor(t % BAL.YEAR / BAL.SEASON)] : String(1250 + Math.round(t / BAL.YEAR))]); return L; }

  // ---------- Zeigen ----------
  show() { if (this.an) return; this.an = true; zeig(this.el, true); addEventListener('resize', this._mass); addEventListener('keydown', this._taste); addEventListener('keyup', this._auf); addEventListener('blur', this._auf); addEventListener('pointerdown', this._zieh, true); this.masz(true); if (this.w && !this.frisch) this.neu(); }
  hide() { if (!this.an) return; this.an = false; this.frisch = false; this.buch.zu(); this.fenster.zu(true); zeig(this.el, false); this.hinweis.hide(); this.leer = false; removeEventListener('resize', this._mass); removeEventListener('keydown', this._taste); removeEventListener('keyup', this._auf); removeEventListener('blur', this._auf); removeEventListener('pointerdown', this._zieh, true); document.documentElement.style.setProperty('--ui', this.game.settings.uiScale || 1); this.ui = 0; }
  neu() { if (!this.w) return; this.frisch = true; this.game.form = 0; if (!this.an) this.show(); for (const t of this.teile) t.neu(); this.wahl.key = ''; this.wahl.sel(); this.modus(); this.stand(); this.ratG = gespraech();  this.schau(); }
  // Größe der Oberfläche: Zielmaß 1512 × 900, dazu der Wunsch aus den Einstellungen, höchstens aber so groß, dass Karte und Pult nebeneinander passen (1240). Das Hauptmenü setzt --ui ebenfalls, deshalb wird nachgesehen
  masz(hart) { if (!this.an) return; const u = Math.min(kl(Math.min(innerWidth / 1512, innerHeight / 900), 0.8, 1.5) * (this.game.settings.uiScale || 1), innerWidth / 1240).toFixed(3),  R = document.documentElement.style; if (this.ui !== u || R.getPropertyValue('--ui') !== u) { this.ui = u; this.game.hudUi = +u; R.setProperty('--ui', u); hart = true; } if (hart) requestAnimationFrame(() => { if (this.an && this.w) { this.karte.masz(); this.karte.tick(true); } }); }
  schau() { const n = performance.now(); this.takt.forEach((q, i) => { q.n = n + i * 17; }); }

  // ---------- Takt ----------
  // Nach dem Aussteigen muss „Gerät besetzen“ sofort per C verfügbar sein.
  // Beim Pausieren zählt der Besatzungsstand genau dieses Takts.
  watchCrew() {
    const refresh = () => {
      if (this.wahl.v?.art !== 'truppen') return;
      if (this.game.sel.units.some(id => {
        const type = this.w.unit(id)?.u;
        return type === 'engineer' || type === 'ram';
      })) this.wahl.tick();
    };
    this.hoer('cmd', ({ t, o }) => { if (t === 'order' && (o === 'leave' || o === 'crew')) refresh(); });
    this.hoer('speed', speed => { if (!speed) refresh(); });
  }
  refreshHousing(updated) {
    const beds = homes(this.w, this.p);
    if (beds === this.beds) return;
    this.beds = beds;
    if (updated !== this.top) this.top.tick();
    if (updated !== this.buch && (this.buch.seite === 'volk' || this.buch.seite === 'betriebe')) this.buch.tick();
    if (this.hinweis.on === this.top.volk.e || this.hinweis.on === this.top.pop.e) this.hinweis.show(this.hinweis.on);
  }
  update() {
    if (!this.an || !this.w) return; const n = performance.now(); let q = null, d = -1; for (const t of this.takt) { const v = n - t.n; if (v > d && v >= 0) { d = v; q = t; } }
    const mode = this.game.mode;
    if (mode?.k === 'wall' && this.wallCount !== (mode.gut?.length || 0)) this.modus();
    if (q) { q.n = n + q.ms; q.t.tick(n); }
    this.refreshHousing(q?.t);
    this.hinweis.tick(n); this.sturm.bild(); this.marken?.wache(); if ((this.bildN++ & 1) === 0) this.karte.bild();
  }

  // ---------- Hinweiszeile zum Bedienmodus ----------
  modus() {
    const m = this.game.mode, w = this.w; zeig(this.satz, !!m && !!w); if (!m || !w) return; const p = this.p, K = (c, t) => h('span.mo-t', h('kbd.taste', taste(c)), t); let key = m.k + (m.b || m.w || m.o || m.e || ''), was = '', T = [], n = 0;
    if (m.k === 'build') { was = BLD[m.b].n; T = [['KeyR', 'drehen'], ['Escape', 'fertig']]; } else if (m.k === 'wall') { was = `${WALLS[m.w].n}: ziehen oder Ecke für Ecke klicken`; n = m.gut?.length || 0; if (m.w === 'moat') m.info = 'Wird abgesteckt, Truppen heben ihn aus'; T = [['Umschalt', 'schnurgerade'], ['Escape', 'fertig']]; } else if (m.k === 'raze') { was = 'Abreißen: anklicken oder überstreichen'; T = [['Escape', 'fertig']]; } else if (m.k === 'repair') { was = 'Reparieren: anklicken oder überstreichen'; T = [['Escape', 'fertig']]; }
    else if (m.k === 'rally') { was = 'Sammelpunkt im Gelände anklicken'; T = [['Escape', 'abbrechen']]; } else if (m.k === 'engine') { was = `Bauplatz wählen: ${UNITS[m.e].n}`; T = [['Umschalt', 'mehrere'], ['Escape', 'abbrechen']]; } else if (m.k === 'order') { was = ORDER[m.o] || 'Ziel anklicken'; T = [...(m.o === 'target' || m.o === 'stelle' ? [] : [['Umschalt', 'anhängen']]), ['Escape', 'abbrechen']]; }
    else if (m.k === 'front') { was = WORT.tun.frontZ; T = [['KeyR', 'umdrehen'], ['Umschalt', 'anhängen'], ['Escape', 'abbrechen']]; }
    if (this._mk !== key) { this._mk = key; this.moW = h('b.mo-w', was); this.moN = h('span.mo-n'); this.moY = h('span.mo-y'); this.satz.replaceChildren(this.moW, this.moN, this.moY, ...T.map(([a, b]) => K(a, b))); }
    this.wallCount = n;
    const cost = n > 1 ? WALLS[m.w].cost : null;
    const available = cost && p ? hat(p, Object.keys(cost)[0]) : 0;
    neu(this.moN, n + '|' + available, () => cost ? [h('span.zahl', `${n} Kacheln`), ...kosten(p, cost, 18, n)] : []);
    const y = m.info || ''; txt(this.moY, y); zeig(this.moY, !!y); cls(this.satz, 'nein', !!m.why);
  }
  stand() { zeig(this.steht, this.game.speed === 0); }

  // ---------- Ereignisse ----------
  ziel(e) { this.ziele.tick(); if (e.new) { this.meld.neu1({ id: 'auftrag:neu', lvl: 1, txt: 'Ein neuer Auftrag steht auf der Liste.', bild: 'auftrag' }); return; } const g = this.w.mission?.goals[e.id]; if (g && vorlaeufig(this.w, g)) return; this.meld.neu1({ id: 'auftrag:' + e.id, lvl: 1, txt: `Erledigt: ${g?.txt || 'ein Auftrag'}`, bild: 'haken' }); }
  gefallen(e) { this.ziele.tick(); if (e.pl === this.me) return; const p = this.w.pl[e.pl]; if (p) this.meld.neu1({ id: 'fallen:' + e.pl, lvl: 1, txt: `Geschlagen: ${p.name}. Das Banner wird eingeholt.`, bild: 'krone' }); }
  // Rat der Schaffnerin: höchstens alle zwei Wochen und nie zweimal hintereinander derselbe, dann kommt die nächste Sorge dran. Ist alles gut, plaudert sie alle halbe Jahre
  rat(gleich) { const { game, w } = this; if (!game.settings.tips || !w || w.opt.tagebuch || w.flags.pr || game.setup?.mission?.kind === 'tutorial' || (this.blase.an && !gleich) || this.offenesFenster) return; /* gleich: reiht sich hinter den an, der gerade spricht */ const r = frag(w, this.me, this.ratG); if (r) this.blase.sag({ who: r.who, key: r.key, txt: r.txt, mood: r.lvl > 1 ? 'besorgt' : r.key === 'froh' || r.key === 'reich' ? 'froh' : 'neutral' }); }
  highlight(ui, text, o) { this.lehre.zeige(ui, text, o); }
  // Zeigen und Teilen: Fotomodus, Zeitraffer am Ende der Partie, Ergebnisblatt im Burgduell. Alles erst laden, wenn man es braucht
  foto() { import('./foto.js').then(m => m.fotomodus(this.game)).catch(e => { console.error(e); this.game.toast('Der Hofmaler findet seine Staffelei nicht.', 2); }); }
  // Nach einer Zwischenszene: Blase und Meldungen haben so lange geruht, das Wort geht von vorn los
  nachhol(ms) { const B = this.blase; for (const q of [...this.meld.L, ...this.meld.T]) q.bis += ms; if (!B.an) return; B.bis += ms; this.game.emit('gesagt', { id: B.an.F.id, txt: B.an.s }); }
  abspann(e) { const w = this.w, f = this.game.setup?.fehde; if (!(f ? FERTIG.fehde : FERTIG.zeitraffer)) return this.fenster.ende(e); (f ? import('./fehde-spiel.js') : import('./zeitraffer.js')).then(m => m.abspann(this.game, e)).catch(x => { console.error(x); }).then(fertig => { if (this.w === w && !fertig) this.fenster.ende(e); }); }
  pause() { if (this.menue) return this.menue(); if (this.fenster.offen) this.fenster.zurueck(); else this.fenster.auf('pause'); }

  // ---------- Klicks bleiben auf der Oberfläche ----------
  riegel() {
    const E = this.el, halt = e => e.stopPropagation(); for (const t of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'auxclick', 'touchstart', 'touchmove', 'touchend', 'gesturestart', 'gesturechange']) E.addEventListener(t, halt, { passive: true });
    E.addEventListener('mousedown', e => { if (!e.target.closest('input, textarea, select')) e.preventDefault(); }); E.addEventListener('contextmenu', e => { halt(e); if (!e.target.closest(EINGABE)) e.preventDefault(); }); E.addEventListener('wheel', e => { halt(e); if (e.ctrlKey || !e.target.closest('.rollen')) e.preventDefault(); }, { passive: false }); E.addEventListener('dragstart', e => e.preventDefault());
    E.addEventListener('click', e => { const b = e.target.closest('button'); if (b?.getAttribute('aria-disabled') === 'true' && !b.matches('.karte, .wk, .mb')) { e.stopImmediatePropagation(); e.preventDefault(); this.game.play('deny'); } else if (b) this.game.play('click'); }, true); E.addEventListener('keydown', e => { const f = e.target.closest(EINGABE); if (!f) return; halt(e); if (e.code === 'Escape') { e.preventDefault(); this.esc(f, true); } });
  }
  ueber(e) { return this.an && this.el.contains(e.target); }

  // ---------- Tasten ----------
  // B Baupult (dann 1–7 Bereich, Buchstabe = Karte) · V Herrschaftsbuch · M Handel · K Fotomodus · P Pause · Leer letzter Alarm · + − Tempo · 1–9 und 0 Trupp, zweimal = hinspringen, mit Umschalt dazu, mit Alt merken
  // Rück letzten Bau zurücknehmen oder Gewähltes abreißen · Esc schließt das Oberste, zuletzt öffnet es das Menü. Truppen: siehe BEFEHL, J wechselt die Haltung, I öffnet den Fechtboden, sobald FREI.partie an ist (nur ohne gewähltes Fähnlein). Ganze Fähnlein: H halten, X vorrücken, O stürmen, I zurück, U Front aufstellen, Punkt Feuer, Komma nachsetzen, F dichte oder lockere Reihe
  // Leer springt erst beim Loslassen und nur, wenn dabei nicht gezogen wurde: solange hud.leer gilt, darf die Bedienung mit der Maus die Karte schieben
  taste(e, allein) { this.gesehen = e; return this.tasten(e, allein) === true; }
  tasten(e, allein) {
    if (!this.an || !this.w || e.metaKey || e.ctrlKey || e.isComposing || (this.game.paused && !this.fenster.offen)) return; if (this.kapitel?.karte.taste(e)) return true; const c = e.code, fertig = () => true, z = document.activeElement; if (e.target.closest?.(EINGABE)) return;
    if (c === 'Escape') return this.esc(null, allein); if (z && this.el.contains(z) && z !== document.body) { if (z.matches('input.regler') && /^(Arrow|Home|End)/.test(c)) return this.schieb(z, c); if (/^(Space|Enter)$/.test(c) && z.matches('button:focus-visible, input[type=checkbox]:focus-visible')) { z.click(); return fertig(); } } if (this.fenster.offen) { if (c === 'KeyP' && this.fenster.seite === 'pause') { this.fenster.zu(); return fertig(); } const bl = this.fenster.el.firstChild?.blatt; if (bl && !e.repeat) bl(c); return c === 'Tab' ? undefined : fertig(); }
    if (c === 'KeyP' && this.bau.scharf && (e.altKey || e.getModifierState?.('AltGraph') || e.target.isContentEditable || e.key === 'Dead' || e.key === 'Process' || e.keyCode === 229)) return;
    if (e.repeat && !/^Arrow/.test(c)) { if (this.hatTaste(c)) return fertig(); return; } const d = /^(Digit|Numpad)([0-9])$/.exec(c), n = d ? +d[2] : -1;
    if (this.buch.offen) { if (n > 0 && n <= REITER.length && !e.altKey) { this.buch.auf(REITER[n - 1][0]); return fertig(); } if (c === 'KeyV') { this.buch.zu(); return fertig(); } if (c === 'KeyM') { this.buch.auf('handel'); return fertig(); } }
    if (!e.altKey && this.wahl?.missionstaste?.(c)) return fertig(); // Befehle des Kapitels gehen allen anderen vor
    if (this.feldvorb?.taste(e)) return fertig(); // Feldschlacht: Tab öffnet/schließt die historische Schlachtkarte
    if (this.sturm.taste(e)) return fertig(); // Belagerung: Tab dringendster Ort, R alle hierher, ohne Truppen auch F flicken, T Tor verrammeln, X Ausfall
    if (this.heer.an && (this.heer.feld || !(BEFEHL[c] && this.wahl.offen && this.game.soldiers.some(i => this.w.unit(i)?.vb))) && this.heer.taste(e)) return fertig(); // Heer ohne Burg: 1 bis 5 Rotten, B Beschuss, K Sturm, O Sammeln, I Stelle zeigen
    if (this.folge?.taste(e)) return fertig(); // F folgt oder hört auf, Punkt und Komma: der Nächste und der Vorige, mit Umschalt nur die Familie
    if (c === 'KeyB' && this.el.classList.contains('ohne-bau')) return;
    // Beide Kartengitter belegen auch leere Plätze. P allein geht zur Pause, Umschalt+P bleibt die Karte.
    if (this.bau.scharf && !e.altKey && (c !== 'KeyP' || e.shiftKey)) {
      if (c === 'KeyB') { if (this.wahl.v?.karten) { this.game.clearSel(); this.bau.schaerfe(true); } else this.bau.schaerfe(false); return fertig(); }
      if (this.wahl.taste(e) || (!this.wahl.offen && this.bau.taste(e))) return fertig();
    }
    if (n >= 0) { if (e.altKey) this.gruppen.merke(n); else if (!this.gruppen.ruf(n, e.shiftKey)) return; return fertig(); } if (e.altKey) return;
    if (c === 'KeyB') { if (this.wahl.offen && !this.wahl.v?.karten) this.game.clearSel(); this.game.setMode(null); this.bau.schaerfe(true); return fertig(); }
    if (c === TASTE && tagebuchDa(this.w)) { this.fenster.auf('tagebuch'); return fertig(); }
    if (c === 'KeyV') { this.buch.um(); return fertig(); } if (c === 'KeyM') { this.buch.auf('handel'); return fertig(); } if (c === 'KeyK') { this.foto(); return fertig(); } if (c === 'KeyP' || c === 'Pause') { this.game.togglePause(); return fertig(); } if (c === 'Space') { this.leer = true; this.zog = false; return fertig(); } if (c === 'Home') { this.game.home(); return fertig(); }
    if (e.key === '+' || c === 'NumpadAdd') { this.game.setSpeed(this.game.speed ? this.game.speed + 1 : this.game.last || 2); return fertig(); } if (e.key === '-' || c === 'NumpadSubtract') { this.game.setSpeed(Math.max(this.game.speed ? 1 : 0, this.game.speed - 1)); return fertig(); }
    if (c === 'Backspace' || c === 'Delete') { if (this.wahl.weg) this.wahl.weg.click(); else if (!this.game.sel.units.length) this.bau.rueck(); return fertig(); }
    if (c === 'KeyI' && !this.game.soldiers.some(i => this.w.unit(i)?.vb) && fecht(this)) return fertig();
    if (this.game.soldiers.length) { if (c === 'KeyJ') { const u = this.w.unit(this.game.soldiers[0]); this.game.cmd({ t: 'stance', ids: this.game.soldiers, s: STUFEN[(STUFEN.indexOf(u.st) + 1) % 3] }); this.wahl.tick(); return fertig(); } for (const k of [BEFEHL[c]].flat()) { const b = k && this.wahl.el.querySelector(`[data-ui="cmd:${k}"]:not([hidden])`); if (b) { b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: e.shiftKey })); return fertig(); } } } else if (c === 'KeyH') { this.game.home(); return fertig(); }
  }
  hatTaste(c) { return /^(Key[BVMPJK]|Space|Backspace|Delete)$/.test(c) || !!(this.game.soldiers.length && BEFEHL[c]) || !!this.wahl?.belegt?.has(c); }
  schieb(r, c) { const v = +r.value, n = c === 'Home' ? +r.min : c === 'End' ? +r.max : kl(v + (/Left|Down/.test(c) ? -1 : 1), +r.min, +r.max); if (n !== v) { r.value = n; for (const t of ['input', 'change']) r.dispatchEvent(new Event(t, { bubbles: true })); } return true; }
  // Schließt immer nur das Oberste. Bau- und Zielmodus beendet die Bedienung im Gelände selbst (angefangene Mauer zuerst), außer es gibt keine
  esc(inp, allein) {
    const { game, wahl, bau, fenster } = this; if (inp && !fenster.offen) { bau.leer(); inp.blur(); } else if (fenster.offen) fenster.zurueck(); else if (this.buch.offen) this.buch.zu(); else if (game.mode) { if (!allein) return false; game.setMode(null); } else if (bau.scharf) bau.schaerfe(false); else if (bau.sucht) bau.leer(); else if (wahl.geraet) { wahl.geraet = false; wahl.neuAuf(); } else if (this.folge.an) this.folge.aus(); else if (wahl.offen) game.clearSel(); else if (performance.now() - (this.bauAus ?? -1e9) < 1500) this.bauAus = -1e9; /* der Baumodus ging gerade von selbst zu, dieses Esc galt noch ihm */ else this.pause(); return true;
  }
}
void I; void kbd;
