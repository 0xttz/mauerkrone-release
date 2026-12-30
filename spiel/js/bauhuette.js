// Bauhütte: die Rückmelde-Taste. Eingabetaste, ⌘F in der Mac-App oder die Feder neben dem Buch halten die Partie an und schlagen ein Blatt auf: links das Bild von genau
// diesem Augenblick (ein Klick kreist eine Stelle ein), rechts ein Textfeld, das schon zuhört. Eingabe schickt ab, Esc verwirft, danach läuft die Partie weiter wie zuvor.
//   window.bauhuette   auf() schlägt das Blatt auf · melde(txt) kurzer Hinweis · offen
//   steht()            fragt js/main.js in jedem Bild: true, solange das Blatt aufliegt. Dann ruht die ganze Bildschleife: keine Bedienung, kein Randscrollen, das Bild dahinter bleibt stehen, die Grafikkarte hat Pause
//   weiter()           ruft js/main.js beim Start: setzt die Partie fort, die vor dem Laden eines neuen Stands gesichert wurde (sessionStorage mk.weiter),
//                      oder stellt mit ?stand=feedback/<id>/stand.json.gz eine Rückmeldung nach (tools/mac/rueckmeldung.mjs)
// Die Schnittstelle /bauhuette/… kommt in der App aus app/Mauerkrone.swift, im Browser aus tools/serve.mjs: stand, ablegen, nur in der App bild und wechsel. Fehlt sie, gibt es weder Feder noch Taste.
// Abgelegt werden bild.jpg, stand.json.gz, vorher.json.gz und nachspiel.json (früherer Stand und alle Befehle seither, js/core/nachspiel.js), lage.json (js/bauhuette-lage.js) und zuletzt kommentar.md: Liegt der da, ist die Rückmeldung vollständig.
import { abnahmeSichtbar } from './ui/entwickler.js';
import { h, I, eigen, kopf } from './ui/hud-core.js';
import { C, F, T, N, S, ic } from './ui/art/pinsel.js';
import { siegel, leinwand } from './ui/menu-malen.js';
import { spielstand } from './core/pruefstand.js';
import { BLD, WALLS } from './data/buildings.js';
import { UNITS } from './data/units.js';
import { horche, lage, was, teil, inWorten, abzug, auspacken, gz, ungz, kurz, datum, nachspiel, TEXTFELD } from './bauhuette-lage.js';

const APP = !!globalThis.__app, EILIG = 20000, SELTEN = 120000, warte = ms => new Promise(ok => setTimeout(ok, ms)), jetzt = () => performance.now(), ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const istWeg = (w, a) => w === true || w === a.txt || (typeof w === 'number' && w >= a.zeit);
const lies = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, schreib = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* dann eben ohne Gedächtnis */ } };
const b64 = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(b instanceof Blob ? b : new Blob([b])); });
const uhr = d => new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(d) + ' Uhr', tag = d => new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long' }).format(d);
const wann = z => { const d = new Date(z), n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(z).setHours(0, 0, 0, 0)) / 864e5); return Number.isNaN(+d) ? '' : (n === 0 ? '' : n === 1 ? 'gestern, ' : tag(d) + ', ') + uhr(d); };
const ARTEN = [['fehler', 'Fehler', 'crack'], ['idee', 'Idee', 'candle'], ['lob', 'Gefällt mir', 'pop']], SPIELART = { skirmish: 'Gefecht', sandbox: 'Freies Bauen', campaign: 'Kampagne', tutorial: 'Lehrzeit', eco: 'Friedliche Jahre', trail: 'Der Lange Weg', sturm: 'Belagerung' };

// ---------- Bilder ----------
// Schreibfeder: Gänsekiel mit angeschnittener Spitze, darunter die Tinte, die sie gerade hinterlässt
eigen({
  schreibfeder: ic(S('M10.6 28.6C13 26.6 14.8 30 17.4 28.4S22 26.8 27.4 28.4', C.blauH, 1.7),
    F('M29.4 2.4C21 2.2 12.6 6.6 9.8 14.2C8.8 17 8.6 19.4 9 21.6C11.6 22.4 14 22.2 16.4 21.2L15.4 19L19.8 19.2C22.2 17.6 24.2 15.4 25.6 12.8L23.2 12L26.8 10.2C28.2 7.8 29 5.2 29.4 2.4Z', C.perg),
    T('M29.4 2.4C21 2.2 12.6 6.6 9.8 14.2C8.8 17 8.6 19.4 9 21.6C13.4 14.8 20 7.8 29.4 2.4Z', C.weiss), T('M9.8 14.2C8.8 17 8.6 19.4 9 21.6C11.6 22.4 14 22.2 16.4 21.2L15.4 19L19.8 19.2C16 17.4 12.6 15.6 9.8 14.2Z', C.rotH, 0.9), T('M9.8 14.2C8.8 17 8.6 19.4 9 21.6C10.2 19.6 11.6 17.6 13 15.8Z', C.rot),
    N('M26 5C18.6 9.6 12.2 16 8.4 23.4', C.pergDD, 1.3), F('M9.4 21.4L7.4 20.4L3.4 28.8L4.2 29.2Z', C.gold), T('M8.4 20.9L7.4 20.4L3.4 28.8Z', C.goldH)),
});
// Der rote Kreis, wie mit dem Rötel gezogen: nicht ganz rund, die Enden laufen aneinander vorbei. Dieselbe Linie im Blatt und im abgelegten Bild (Feld von −1,6 bis 1,6)
const KREIS = 'M' + Array.from({ length: 85 }, (_, i) => { const a = -2.3 + i / 84 * 6.95, r = 0.9 + 0.055 * Math.sin(a * 2 + 0.6) + 0.0022 * i; return `${(Math.cos(a) * r * 1.08).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`; }).join('L'), KREISHOEHE = 0.23;
const wachs = (px, seed = 5) => { const [c, g] = leinwand(px, px, 2); siegel(g, px / 2, px / 2, px / 2 - 2, { seed }); c.className = 'bh-siegel'; c.style.width = c.style.height = px / 16 + 'rem'; return c; };

export class Bauhuette {
  constructor(game) {
    const altBrief = lies('mk.bauhuette');
    this.game = game; this.offen = false; this.da = false; this.phase = ''; this.fassung = this.neu = null; this.post = []; this.nr = this.malt = this.sperre = 0; this.brief = { seit: Date.now(), ...altBrief, weg: { ...altBrief?.weg }, worte: { ...altBrief?.worte } };
    document.head.append(h('link', { rel: 'stylesheet', href: new URL('../css/bauhuette.css', import.meta.url).href })); this.rand = h('.bh-rand'); this.wink = h('.bh-wink', { hidden: true, role: 'status' }); this.el = h('.bauhuette', { lang: 'de' }, this.rand, this.wink); document.body.append(this.el);
    this.el.addEventListener('mousedown', e => { if (!e.target.closest(TEXTFELD + ', .bh-antwort')) e.preventDefault(); }); // Klicks nehmen dem Textfeld (und damit dem Diktat) nie den Zeiger weg, und dem Spiel nie die Tasten
    horche(game); for (const t of ['keydown', 'keypress', 'keyup']) addEventListener(t, e => this.taste(e), true); for (const t of ['resize', 'focus']) addEventListener(t, () => { this.malt = 2; }); document.addEventListener('visibilitychange', () => { this.malt = 2; if (!document.hidden && this.da) this.frage(); });
    new ResizeObserver(() => this.platz()).observe(this.rand); game.on('start', () => { this.neuWeg = false; this.stecke(); }); game.on('loading', o => { if (o && this.offen) this.zu('still'); }); window.bauhuette = this; this.bereit = this.frage();
  }

  // ---------- Schnittstelle ----------
  // Alle 20 Sekunden nachsehen, im Hintergrund seltener, und nur, wenn schon die erste Frage beantwortet wurde
  async frage() {
    clearTimeout(this.wecker); let o = null; try { const r = await fetch('/bauhuette/stand?seit=' + this.brief.seit, { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (r.ok) o = await r.json(); } catch { /* keine Bauhütte zu Hause */ }
    if (o?.fassung) { const alt = this.post.length; if (!this.da) this.merke(); this.da = true; this.fassung = o.fassung; this.vollbild = !!o.vollbild; this.neu = o.neu || null; this.alle = (o.antworten || []).filter(a => !istWeg(this.brief.weg[a.id], a)); this.post = this.alle; this.stecke(); this.karten(); if (this.post.length > alt) this.game.play('page'); }
    clearTimeout(this.wecker); if (this.da) this.wecker = setTimeout(() => this.frage(), document.hidden || !document.hasFocus() ? SELTEN : EILIG); return this.da;
  }
  // Neuesten Stand holen: Die App sichert die Partie, holt, lädt neu und macht dort weiter (weiter())
  async wechsel() {
    if (this.wechselt) return; this.wechselt = true; const g = this.game, war = this.offen ? this.war.pause : g.paused; if (this.offen) this.zu('still'); g.paused = true; this.melde(g.world ? 'Ich sichere die Partie und hole den neuesten Stand.' : 'Ein Bote holt den neuesten Stand.', 20000);
    const merker = v => { try { if (v) sessionStorage.setItem('mk.weiter', v); else sessionStorage.removeItem('mk.weiter'); } catch { /* ohne Merker */ } }; if (g.world && !g.world.over && await g.save('auto0', 'Vor dem neuen Stand')) merker('auto0'); // Die App sichert auch selbst, wartet darauf aber nur kurz. So geht auch eine große Burg nicht verloren
    let gut = false; try { gut = (await fetch('/bauhuette/wechsel', { cache: 'no-store' })).ok; } catch { /* unten gemeldet */ } if (gut) await warte(16000); merker(); this.wechselt = false; g.paused = war; this.melde('Der neue Stand ließ sich gerade nicht laden. Es geht mit diesem weiter.');
  }

  // ---------- Feder, Takt, Tasten ----------
  stecke() {
    const b = this.da && document.querySelector('[data-ui="btn:buch"]'); if (!b) return;
    this.feder ||= h('button.knopf.bild.klein.bh-feder', { ui: 'btn:feder', 'aria-label': 'Rückmeldung geben', click: () => this.auf(), tip: () => [kopf('Rückmeldung', { taste: 'Eingabe' }), h('p', 'Die Partie hält an, du sagst, was dir auffällt. Bild und Spielstand gehen mit zur Bauhütte.'), this.neu && h('p.tf', `Ein neuer Stand von ${wann(this.neu.zeit)} liegt bereit.`)] }, I('schreibfeder', 22), h('i.bh-punkt'));
    if (this.feder.nextSibling !== b) b.before(this.feder); this.feder.classList.toggle('neu', !!this.neu);
  }
  steht() {
    const M = window.menu, wo = document.getElementById('ui')?.style.visibility === 'hidden' ? 'fremd' : M?.isOpen ? M.seite?.id || 'menue' : this.game.world && !this.game.busy ? 'partie' : ''; if (wo !== this.wo) { this.wo = wo; this.el.dataset.wo = wo; this.karten(); if (wo === 'start' && this.spaeter) { this.melde(this.spaeter, 9000); this.spaeter = null; } }
    if (!this.offen) return false; const g = this.game, S = g.stage; if (this.malt > 0) { this.malt--; if (S?.world && !g.gast) S.frame(1e-6, S.world === g.world ? g : window.kulisse); } return true; // nach einer neuen Fenstergröße zwei Bilder nachzeichnen, ohne dass Zeit vergeht
  }
  // Steht gerade nichts anderes im Weg, das die Eingabetaste selbst braucht?
  get frei() { const g = this.game, z = document.activeElement, fecht = window.abnahme?.offen && window.menu?.seite?.id === 'fechtboden'; return this.da && ((!!g.world && !window.menu?.isOpen) || fecht) && !g.busy && !window.hud?.kapitel?.karte?.offen && this.wo !== 'fremd' && jetzt() > this.sperre && !z?.closest?.(TEXTFELD + ', .hud-fenster, .buch') && !z?.matches?.('button:focus-visible, input:focus-visible'); }
  taste(e) {
    const runter = e.type === 'keydown', c = e.code === 'NumpadEnter' ? 'Enter' : e.code; if (!this.offen) { if (runter && c === 'Enter' && !e.repeat && !e.isComposing && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && this.frei) { e.preventDefault(); e.stopImmediatePropagation(); this.auf(); } return; }
    e.stopImmediatePropagation(); if (!runter || e.metaKey || e.ctrlKey) return; const { feld, phase } = this, schreibt = e.isComposing || e.keyCode === 229, z = document.activeElement; // schreibt: Diktat oder Eingabehilfe hat den Text noch in der Hand
    if (c === 'Enter') { if (e.shiftKey && phase !== 'bild') return; if (z !== feld && z?.matches?.('.bh-blatt button') && !e.repeat) return; if (!schreibt) e.preventDefault(); if (e.repeat) return; if (phase === 'fragt') this.setze('schreibt'); else if (phase !== 'bild') this.abschicken(); return; }
    if (schreibt) return; if (c === 'Escape') { e.preventDefault(); if (!e.repeat) this.verwerfen(); return; } if (phase === 'sendet') { e.preventDefault(); return; }
    if (c === 'Tab') { e.preventDefault(); const L = [feld, ...this.blatt.querySelectorAll('button')].filter(b => b.getClientRects().length), i = L.indexOf(z); L[(i + (e.shiftKey ? L.length - 1 : 1)) % L.length].focus({ focusVisible: true }); return; }
    if (z !== feld && !(z?.matches?.('.bh-blatt button') && c === 'Space')) feld.focus(); if (phase === 'fragt' && e.key.length === 1) this.setze('schreibt');
  }

  // ---------- Blatt aufschlagen ----------
  async auf() {
    const g = this.game; if (!this.da && !(await this.bereit)) return; if (this.offen) { this.feld.focus(); return; } if (g.busy || this.wechselt) return;
    const nr = ++this.nr, B = window.controls, H = window.hud; this.offen = true; this.phase = 'bild'; this.malt = 0; this.war = { pause: g.paused, fokus: document.activeElement }; g.paused = true; // Die Partie steht, noch bevor irgendetwas gezeichnet wird
    if (g.world) g.prune(); // A selected unit may have fallen since the last selection update.
    const ab = window.abnahme?.kontext?.();
    B?.tasten?.clear(); if (B?.down) B.abbruch(); if (H) H.leer = false; this.zeit = new Date(); this.mass = [innerWidth, innerHeight]; this.kreis = null; this.art = ''; this.fehlt = []; this.stand = null; try { this.lage = lage(g, { app: APP, fassung: this.fassung, fenster: { vollbild: this.vollbild }, ...(ab ? { abnahme: ab } : null) }); } catch (e) { this.lage = {}; this.fehlt.push('Lage: ' + e.message); console.warn('Lage:', e); }
    this.baue(); g.play('page'); this.leise(true); const abEl = window.abnahme?.el; let bild; if (abEl) abEl.style.visibility = 'hidden'; try { bild = await this.knipse(); } finally { if (abEl) abEl.style.visibility = ''; } if (nr !== this.nr || !this.offen) return;
    if (bild) { this.img.src = URL.createObjectURL(bild); try { await this.img.decode(); } catch { this.fehlt.push('Bild: unlesbar'); } if (nr !== this.nr || !this.offen) return; } else this.rahmen.classList.add('leer');
    this.setze('schreibt'); this.schleier.classList.add('da'); this.sichtbar = jetzt(); H?.hinweis?.hide(); // erst jetzt sichtbar: So ist das Blatt nie auf seinem eigenen Bild. Geschrieben werden kann schon vorher
    this.nach = null; if (g.world) setTimeout(() => { if (nr === this.nr) { (this.stand = abzug(g).then(gz)).catch(() => { }); this.nach = nachspiel(g); } }, 260); // der Spielstand entsteht, während jemand schreibt; die Welt steht ja
  }
  // In der App das ganze Fenster samt Oberfläche, im Browser das Gelände mit Ringen und Balken
  async knipse() {
    this.mitUi = false; if (APP) try { const r = await fetch('/bauhuette/bild', { cache: 'no-store', signal: AbortSignal.timeout(1800) }); if (!r.ok) throw new Error('Antwort ' + r.status); const b = await r.blob(); this.mitUi = true; return b; } catch (e) { console.warn('Bild aus der App:', e.message); }
    try { const E = this.game.stage?.engine, [W, H] = this.mass, k = Math.min(devicePixelRatio || 1, Math.sqrt(2.6e6 / (W * H))); if (!E) throw new Error('Grafik fehlt'); return await E.photo({ w: Math.round(W * k), h: Math.round(H * k), blur: 0, ss: 1, type: 'image/jpeg' }); } catch (e) { this.fehlt.push('Bild: ' + e.message); return null; }
  }
  // Musik und Umgebung treten zurück, damit das Mikrofon nur den Sprecher hört
  leise(an) { const g = this.game, v = g.settings.vol; if (g.audio?.volume) for (const [b, k] of [['music', 0.05], ['amb', 0.05], ['sfx', 0.4]]) g.audio.volume(b, an ? v[b] * k : v[b]); }

  baue() {
    const g = this.game, [W, H] = this.mass, alt = lies('mk.entwurf'), entwurf = alt?.txt && Date.now() - alt.zeit < 864e5 ? alt.txt : '', stop = e => e.stopPropagation(), w = g.world, ort = [g.setup?.mission?.n || w?.map.name, w && datum(w)].filter(Boolean).join(', ') || 'Aus dem Hauptmenü';
    this.feld = h('textarea.feld.bh-feld', { placeholder: 'Sprich oder schreib einfach los.', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Deine Rückmeldung', on: { input: () => { schreib('mk.entwurf', { txt: this.feld.value, zeit: Date.now() }); this.zurueck.hidden = true; if (this.phase === 'fragt') this.setze('schreibt'); }, compositionstart: () => { this.diktat = true; }, compositionend: () => { this.diktat = false; } } }); this.diktat = false;
    this.img = h('img', { alt: 'Das Spiel in diesem Augenblick', draggable: 'false' }); this.ring = h('span.bh-kreis', { hidden: true, html: `<svg viewBox="-1.6 -1.6 3.2 3.2" aria-hidden="true"><path d="${KREIS}"/><path d="${KREIS}" pathLength="1"/></svg>`, style: { height: KREISHOEHE * 100 + '%' } });
    const kreise = e => this.kreise(e); this.rahmen = h('.bh-bild', { style: { 'aspect-ratio': `${W} / ${H}` }, on: { pointerdown: kreise, pointermove: kreise, pointerup: kreise, pointercancel: kreise } }, this.img, this.ring); this.unter = h('span');
    this.knoepfe = ARTEN.map(([k, n, b]) => h('button', { click: () => { this.art = this.art === k ? '' : k; this.knoepfe.forEach((q, i) => q.setAttribute('aria-pressed', ARTEN[i][0] === this.art)); g.play('click'); }, 'aria-pressed': 'false', ui: 'bh:' + k }, I(b, 20), h('span', n)));
    this.zurueck = h('button.knopf.still.klein.bh-zurueck', { hidden: !entwurf, click: () => { this.feld.value = entwurf; this.feld.dispatchEvent(new Event('input')); this.feld.focus(); } }, 'Letzten Entwurf zurückholen'); this.fuss = h('footer.bh-fuss');
    this.blatt = h('section.pergament.urkunde.bh-blatt', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Rückmeldung an die Bauhütte', style: { '--bb': Math.min(56, Math.max(30, 25.5 * W / H)).toFixed(1) + 'rem' } },
      h('.bh-links', this.rahmen, h('p.bh-unter', this.unter, this.neu && h('span.bh-neuer', h('i.bh-punkt'), `Neuer Stand, ${wann(this.neu.zeit)}`, h('button.knopf.still.klein', { click: () => this.wechsel() }, 'Jetzt laden')))),
      h('.bh-rechts', h('header', h('h2', 'An die Bauhütte'), h('p.unterzeile', ort)), h('.bh-schrift', this.feld, this.zurueck), h('.wahl.bh-arten', { role: 'group', 'aria-label': 'Worum geht es?' }, this.knoepfe)), this.fuss);
    this.schleier = h('.schleier.bh-schleier', { on: { pointerdown: e => { stop(e); if (e.target === this.schleier && !e.button) this.verwerfen(); }, pointerup: stop, click: stop, dblclick: stop, wheel: e => { stop(e); if (!e.target.closest('textarea')) e.preventDefault(); }, contextmenu: e => { stop(e); if (!e.target.closest('textarea')) e.preventDefault(); } } }, this.blatt);
    this.el.classList.toggle('vorn', !!document.querySelector('#vorhang.fehler')); this.el.append(this.schleier); this.benenne(); this.feld.focus({ preventScroll: true });
  }

  // ---------- Stelle einkreisen ----------
  kreise(e) {
    const r = this.rahmen.getBoundingClientRect(), x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)), K = this.kreis; if (this.phase === 'sendet') return;
    if (e.type === 'pointerdown') { if (e.button) return; this.zug = { x: e.clientX, y: e.clientY, weg: !!K && Math.hypot((x - K.x) * r.width, (y - K.y) * r.height) < r.height * KREISHOEHE / 3.2 }; try { this.rahmen.setPointerCapture(e.pointerId); } catch { /* geht auch so */ } if (this.zug.weg) return; } // noch einmal auf den Kreis: weg damit
    else if (!this.zug) return; else if (e.type === 'pointermove') { if (this.zug.weg && Math.hypot(e.clientX - this.zug.x, e.clientY - this.zug.y) < 5) return; this.zug.weg = false; }
    else { if (this.zug.weg) { this.kreis = null; this.ring.hidden = true; this.game.play('click'); } this.zug = null; this.benenne(); this.feld.focus(); return; }
    this.kreis = { x, y }; const s = this.ring.style; s.left = x * 100 + '%'; s.top = y * 100 + '%'; if (e.type === 'pointerdown') { this.ring.hidden = true; void this.ring.offsetWidth; this.game.play('click'); } this.ring.hidden = false; if (this.phase === 'fragt') this.setze('schreibt');
  }
  // Was liegt unter dem Kreis? Auf dem Bild der App kann das auch ein Bedienteil sein
  benenne() {
    const K = this.kreis; if (K) try {
      const [W, H] = this.mass, px = K.x * W, py = K.y * H, st = this.game.stage, gleich = innerWidth === W && innerHeight === H; K.punkt = [Math.round(px), Math.round(py)]; const z = gleich && this.mitUi && document.elementsFromPoint(px, py).find(e => e.closest('#ui') && e.id !== 'ui' && !e.closest('.bauhuette'));
      if (z) { K.ui = teil(z); K.worte = K.ui.split(' · ').pop(); } else if (gleich && this.game.world && st?.world === this.game.world) { const t = st.pick(px, py), b = st.rig?.ground?.(px, py), o = was(this.game, t); if (b) K.welt = { x: +b.x.toFixed(2), y: +b.y.toFixed(2), z: +b.z.toFixed(2), boden: b.hit !== false }; if (o) { K.was = o; K.worte = o.was + (o.wem ? ` von ${o.wem}` : ''); } }
    } catch (e) { console.warn('Kreis:', e); } this.unter.replaceChildren(...(K ? ['Eingekreist', K.worte ? ': ' : '.', K.worte ? h('b', K.worte) : ''] : ['Ein Klick ins Bild kreist die Stelle ein.']));
  }

  // ---------- Zustände des Blatts ----------
  // bild: wird gerade aufgenommen, noch unsichtbar · schreibt · fragt: wirklich wegwerfen? · sendet · klemmt: ging nicht hinaus, der Text bleibt
  setze(p, grund = '') {
    this.phase = p; const T = t => h('kbd.taste', t), K = (t, art, f) => h('button.knopf' + art, { click: f }, t); this.schleier.dataset.phase = p; if (p === 'schreibt' || p === 'klemmt') this.feld.focus();
    this.fuss.replaceChildren(...(p === 'fragt' ? [h('span.bh-wort', h('b', 'Den Text wegwerfen?')), K(['Weiterschreiben', T('Eingabe')], '', () => this.setze('schreibt')), K(['Wegwerfen', T('Esc')], '.gefahr', () => this.zu('weg'))]
      : [p === 'sendet' ? h('span.bh-wort', 'Wird gesiegelt …') : p === 'klemmt' ? h('span.bh-wort.schlecht', { role: 'alert' }, h('b', 'Das kam nicht an. '), `${grund} Dein Text bleibt hier stehen.`) : h('span.bh-wort.bh-tasten', h('span', T('Eingabe'), 'abschicken'), h('span', T('Umschalt'), T('Eingabe'), 'neue Zeile'), h('span', T('Esc'), 'verwerfen')), K(p === 'klemmt' ? 'Noch einmal' : 'Abschicken', '.haupt', () => this.abschicken())]));
  }
  verwerfen() { if (this.phase === 'sendet') return; if (this.phase !== 'fragt' && this.phase !== 'bild' && this.feld.value.trim()) { this.setze('fragt'); this.game.play('click'); return; } this.zu('weg'); }
  // Leeres Blatt: nicht abschicken, nur zeigen, wo es hingehört
  stups() { const s = this.feld.parentElement; s.classList.remove('stups'); void s.offsetWidth; s.classList.add('stups'); this.feld.focus(); }

  // ---------- Abschicken ----------
  async abschicken() {
    const f = this.feld; if (this.phase === 'sendet' || this.phase === 'bild') return; if (!f.value.trim() && !this.kreis && !this.art) { if (jetzt() - this.sichtbar > 700) this.stups(); return; } const nr = this.nr, s = wachs(84); this.setze('sendet'); this.blatt.querySelector('.bh-siegel')?.remove(); this.blatt.append(s); this.game.play('place_wood');
    if (this.diktat) await Promise.race([new Promise(ok => f.addEventListener('compositionend', ok, { once: true })), warte(1500)]); await warte(200); // Ein Diktat liefert seine letzten Worte erst nach dem Tastendruck
    const txt = f.value.trim(); try { await this.lege(txt); } catch (e) { if (nr !== this.nr) return; console.warn('Rückmeldung:', e); s.remove(); this.setze('klemmt', e.message); this.game.play('deny'); return; } if (nr !== this.nr) return;
    const W = this.brief.worte; W[this.id] = kurz(txt || this.kreis?.worte || ARTEN.find(q => q[0] === this.art)?.[1], 110); for (const k of Object.keys(W).sort().slice(0, -40)) delete W[k]; this.merke(); schreib('mk.entwurf', null); this.zu('ab'); this.melde('Abgeschickt. Weiter geht es.');
  }
  merke() { schreib('mk.bauhuette', this.brief); }
  async lege(txt) {
    const z = this.zeit, p = (v, n = 2) => String(v).padStart(n, '0'), id = this.id = `${z.getFullYear()}${p(z.getMonth() + 1)}${p(z.getDate())}-${p(z.getHours())}${p(z.getMinutes())}${p(z.getSeconds())}`, art = ARTEN.find(a => a[0] === this.art)?.[1] || '', fehlt = [...this.fehlt], D = [], K = this.kreis, w = this.game.world;
    const dazu = async (name, n, f) => { try { D.push({ name, ...(await f()) }); } catch (e) { fehlt.push(`${n}: ${e.message}`); console.warn(n + ':', e); } }; if (this.img.naturalWidth) await dazu('bild.jpg', 'Bild', async () => ({ b64: await this.male() })); if (w) await dazu('stand.json.gz', 'Spielstand', async () => ({ b64: await b64(await (this.stand || abzug(this.game).then(gz))) }));
    const N = w && (this.nach || nachspiel(this.game)); if (N) { await dazu('vorher.json.gz', 'Früherer Spielstand', async () => ({ b64: await b64(await gz(JSON.stringify(N.vorher))) })); D.push({ name: 'nachspiel.json', text: JSON.stringify(N.nach) }); } // der Weg in die Lage: js/core/nachspiel.js
    const kreis = K && { anteil: [+K.x.toFixed(4), +K.y.toFixed(4)], punkt: K.punkt, ui: K.ui, welt: K.welt, was: K.was }, ort = K ? (K.ui ? `Bedienteil ${K.ui}` : inWorten(K.was) || (K.welt ? `${K.welt.x} / ${K.welt.z}` : `${Math.round(K.x * 100)} % von links, ${Math.round(K.y * 100)} % von oben`)) : '';
    const kommentar = F => `# ${art || 'Rückmeldung'}\n\n${txt || '(ohne Worte)'}\n\n---\n\n- Zeit: ${tag(z)} ${z.getFullYear()}, ${uhr(z)}\n${this.lage.abnahme ? `- Abnahme-Station: ${this.lage.abnahme.nr}/${this.lage.abnahme.gesamt} · ${this.lage.abnahme.titel} (${this.lage.abnahme.station})\n` : ''}${ort ? `- Eingekreist: ${ort}\n` : ''}- Partie: ${w ? [SPIELART[this.game.setup?.kind], this.game.setup?.mission?.n || w.map.name, datum(w), `Takt ${w.t}`].filter(Boolean).join(', ') : this.lage.wo || 'keine'}\n- Fassung: ${this.fassung?.id || 'unbekannt'} (${APP ? 'Mac-App' : 'Browser'})\n${F.map(q => `- Fehlt: ${q}\n`).join('')}`;
    // Erst alles, dann ohne das Nachspiel, dann ohne den schweren Spielstand, zur Not nur die Worte
    let grund = ''; for (const ohne of [null, /^(vorher|nachspiel)/, /^(stand|vorher|nachspiel)/, /^(stand|vorher|nachspiel|bild)/]) {
      const weg = D.filter(d => ohne?.test(d.name)); if (ohne && !weg.length) continue; const F = [...fehlt, ...weg.map(d => `${d.name}: ${grund}`)], L = [...D.filter(d => !weg.includes(d)), { name: 'lage.json', text: JSON.stringify({ id, wann: z.toISOString(), art: this.art || undefined, eingekreist: kreis || undefined, fehlt: F.length ? F : undefined, ...this.lage }, null, 1) }, { name: 'kommentar.md', text: kommentar(F) }];
      try { const r = await fetch('/bauhuette/ablegen', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, dateien: L }), signal: AbortSignal.timeout(12000) }); if (r.ok) return; grund = (await r.json().catch(() => null))?.fehler || `Antwort ${r.status}`; } catch (e) { grund = e.name === 'TimeoutError' ? 'keine Antwort' : 'nicht erreichbar'; if (e.name === 'TimeoutError') break; }
    } throw new Error(`Der Briefkasten der Bauhütte klemmt (${grund}).`);
  }
  // Bild fürs Ablegen: höchstens 2,6 Millionen Punkte, der Kreis ist hineingemalt
  async male() {
    const i = this.img, k = Math.min(1, Math.sqrt(2.6e6 / (i.naturalWidth * i.naturalHeight))), [c, g] = leinwand(i.naturalWidth * k, i.naturalHeight * k), K = this.kreis; g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height);
    if (K) { const r = c.height * KREISHOEHE / 3.2, P = new Path2D(KREIS); g.translate(K.x * c.width, K.y * c.height); g.scale(r, r); for (const [f, b] of [['rgba(36,8,3,.62)', 0.3], ['#e23a1f', 0.165]]) { g.strokeStyle = f; g.lineWidth = b; g.stroke(P); } }
    return b64(await new Promise((ok, no) => c.toBlob(b => (b ? ok(b) : no(new Error('ließ sich nicht packen'))), 'image/jpeg', 0.86)));
  }

  // ---------- Zuklappen ----------
  // ab: fliegt zur Feder · weg: verworfen · still: das Spiel braucht den Platz (Laden, neuer Stand), der Text bleibt als Entwurf
  zu(wie) {
    if (!this.offen) return; const g = this.game, s = this.schleier, b = this.blatt, F = window.hud?.fenster, M = window.menu, bild = this.img.src; this.offen = false; this.phase = ''; this.nr++; this.sperre = jetzt() + 450; this.leise(false);
    if (!this.war.pause) { if (M?.isOpen) M.liefSchon = true; else if (F?.offen) F.lief = true; else g.paused = false; } // hat sich inzwischen etwas anderes davorgeschoben, gibt das die Zeit wieder frei
    this.feld.blur(); if (this.war.fokus?.isConnected && this.war.fokus !== document.body) this.war.fokus.focus({ preventScroll: true }); if (wie === 'weg') g.play('close'); s.classList.add('zu'); const fort = () => { s.remove(); if (bild) URL.revokeObjectURL(bild); }; if (ruhig() || !s.classList.contains('da') || wie === 'still') { fort(); return; }
    const r = b.getBoundingClientRect(), z = wie === 'ab' && this.feder?.getClientRects()[0], x = z ? z.left + z.width / 2 - r.left - r.width / 2 : 0, y = z ? z.top + z.height / 2 - r.top - r.height / 2 : 0; s.animate({ backgroundColor: 'rgba(14, 10, 7, 0)' }, { duration: 200, fill: 'forwards' });
    b.animate(z ? { transform: ['none', `translate(${x * 0.12}px, ${y * 0.1 + 6}px) scale(.8) rotate(-1.5deg)`, `translate(${x}px, ${y}px) scale(.03) rotate(9deg)`], opacity: [1, 1, 0.35], offset: [0, 0.3, 1] } : { transform: ['none', wie === 'ab' ? 'translateY(-1.5rem) scale(.98)' : 'translateY(1.5rem) rotate(-.6deg)'], opacity: [1, 0] }, { duration: z ? 340 : 150, easing: z ? 'cubic-bezier(.45,.05,.75,.4)' : 'ease-in', fill: 'forwards' }).onfinish = () => { fort(); if (z) this.feder.animate({ transform: ['none', 'scale(1.28)', 'none'] }, { duration: 200, easing: 'ease-out' }); };
  }

  // ---------- Hinweis und Karten ----------
  melde(txt, ms) { const w = this.wink; w.replaceChildren(I('schreibfeder', 20), h('span', String(txt))); w.hidden = false; clearTimeout(this.winkT); if (!ruhig()) w.animate({ opacity: [0, 1], transform: ['translate(-50%, -.5rem)', 'translate(-50%, 0)'] }, { duration: 150, easing: 'ease-out' }); this.winkT = setTimeout(() => { w.hidden = true; }, ms || 1800 + w.textContent.length * 55); }
  // Rechts oben: die älteste ungelesene Antwort, bleibt bis zum Wegklicken. Einen neuen Stand zeigt nur das Hauptmenü als Karte, im Spiel genügt der Punkt an der Feder
  karten() {
    const a = this.post[0], n = this.wo === 'start' && !this.neuWeg && this.neu, soll = [a && `${a.id}:${a.zeit}:${this.post.length}:${!!this.neu}`, n && n.id, abnahmeSichtbar()].join('|'); if (soll === this.soll) return; this.soll = soll; const kam = a && this.kam !== a.id + a.zeit; if (a) this.kam = a.id + a.zeit;
    const X = f => h('button.bh-x', { click: f, 'aria-label': 'Wegklicken' }, I('close', 18)), laden = art => h('button.knopf.klein' + art, { click: () => this.wechsel(), ui: 'bh:laden' }, 'Jetzt laden'), worte = a && this.brief.worte[a.id];
    const A = a && h('article.pergament.bh-karte' + (kam ? '.kommt' : ''), { 'aria-label': 'Antwort aus der Bauhütte', role: 'status' }, h('header', wachs(34), h('h3', 'Antwort aus der Bauhütte'), X(() => this.gelesen(a))), worte && h('p.bh-zu', `Zu „${worte}“`), h('p.bh-antwort.rollen', a.txt), h('footer', h('span.leise', wann(a.zeit), this.post.length > 1 && `, noch ${this.post.length - 1} ${this.post.length > 2 ? 'weitere' : 'weitere Antwort'}`), this.neu && laden('.haupt')));
    const L = n && (n.neu || []).map(q => String(q).replace(/^Mac: /, '')), N = n && h('article.pergament.bh-karte', { 'aria-label': 'Neuer Stand' }, h('header', h('h3', 'Neues vom Bau'), X(() => { this.neuWeg = true; this.karten(); })), h('p', 'Ein neuer Stand liegt bereit', wann(n.zeit) ? `, ${wann(n.zeit)}.` : '.'), L.length > 0 && h('ul', L.slice(0, 3).map(q => h('li', kurz(q, 110))), L.length > 3 && h('li.leise', L.length > 4 ? `und ${L.length - 3} weitere` : 'und eine weitere')), h('footer', abnahmeSichtbar() && h('button.knopf.klein', { click: () => { try { sessionStorage.setItem('mk.abnahme', '1'); } catch { /* ohne Merker */ } this.wechsel(); } }, 'Abnahme-Rundgang'), laden('.haupt')));
    this.rand.replaceChildren(...[A, N].filter(Boolean)); this.platz();
  }
  gelesen(a) {
    const B = this.brief;
    B.weg[a.id] = a.txt;
    const keys = Object.keys(B.weg);
    if (keys.length > 400) for (const k of keys.sort().slice(0, keys.length - 400)) delete B.weg[k];
    this.alle = (this.alle || []).filter(q => !istWeg(B.weg[q.id], q));
    this.post = this.alle;
    B.seit = this.alle.length ? Math.max(B.seit, Math.min(...this.alle.map(q => q.zeit)) - 1) : Math.max(B.seit, a.zeit + 1000);
    this.merke(); this.karten(); this.game.play('click');
  }
  // Die Meldungen des Spiels rücken unter die Karte
  platz() { const u = document.getElementById('ui'), k = this.wo === 'partie' ? this.rand.offsetHeight : 0; if (u && this.platzWar !== k) { this.platzWar = k; if (k) u.style.setProperty('--bh-platz', `calc(${k}px + .375rem)`); else u.style.removeProperty('--bh-platz'); } }

  // ---------- Nach dem Start ----------
  async weiter() {
    const da = async () => { for (let i = 0; i < 80 && window.menu?.isOpen; i++) await warte(50); return true; }; // erst wenn das Ladebild weg ist, geht in js/main.js der Vorhang auf
    const pfad = new URLSearchParams(location.search).get('stand'); let slot = null; try { slot = sessionStorage.getItem('mk.weiter'); sessionStorage.removeItem('mk.weiter'); } catch { /* ohne Merker */ } if (pfad) { await this.stelleNach(pfad); return da(); } if (!slot) return false;
    if (!(await this.game.load(slot))) { this.spaeter = 'Deine Partie ließ sich nicht fortsetzen. Unter „Laden“ liegt die Sicherung.'; return false; } // gezeigt wird das erst im Hauptmenü
    await da(); this.bereit.then(() => this.melde(`Weiter geht es${wann(this.fassung?.zeit) ? `, jetzt mit dem Stand von ${wann(this.fassung.zeit)}` : ''}.`)); return true;
  }
  // Eine abgelegte Rückmeldung nachstellen: derselbe Takt, dieselbe Kamera, dieselbe Auswahl, derselbe Baumodus. Die Zeit steht, bis jemand sie anstößt
  async stelleNach(pfad) {
    const u = new URL(pfad, location.href), g = this.game; if (u.host !== location.host) throw new Error('Der Spielstand muss vom selben Server kommen'); const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(`Kein Spielstand unter ${pfad}`); const o = spielstand(auspacken(await ungz(await r.arrayBuffer()))), L = o.lage || {}; // ein fremder Stand kommt nie ungeprüft ins Spiel
    if (g.stage) g.stage.quick = true;
    await g.store.put('saves', { ...o, slot: 'bauhuette', speed: 0 }); const ok = await g.load('bauhuette'); await g.removeSave('bauhuette'); if (!ok) throw new Error('Der Spielstand ließ sich nicht laden'); g.last = o.speed || 2; const R = g.stage?.rig, S = L.auswahl || {}, M = L.modus, kennt = (T, k) => typeof k === 'string' && Object.hasOwn(T, k); if (R?.t && Number.isFinite(L.kippung)) { R.t.tilt = R.c.tilt = L.kippung; R.update(0); }
    if (S.units?.length) g.select(S.units); else if (S.bld) g.selectBld(S.bld); else if (S.wall) g.selectWall(...S.wall); if (M?.k === 'build' ? kennt(BLD, M.b) : M?.k === 'wall' ? kennt(WALLS, M.w) : M?.k === 'engine' ? kennt(UNITS, M.e) : ['raze', 'repair', 'order', 'rally'].includes(M?.k)) g.setMode({ ...M });
  }
}
