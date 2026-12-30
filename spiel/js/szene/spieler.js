// Zwischenszenen: Ablauf, Bild, Schrift und Ton. Solange eine läuft, sitzt sie auf dem Gastplatz der Bildschleife (game.gast, js/main.js) und die Partie steht auf ihrem Takt.
// Gespielt wird in einer Abschrift der Welt (abschrift.js), die Kamera stellt der Kameramann (kameramann.js). Aufbau einer Szene: js/data/szenen.js, Regeln: docs/SZENEN.md.
//   const s = new Szenen(game);                       einmal in js/main.js. Hört selbst auf 'szene' (Tat einer Mission), 'start' (Auftakt, Laden mittendrin) und 'frame' (wartende Szenen)
//   await s.spiele('m07.hund', { immer })             → 'gesehen' | 'übersprungen' | 'entfallen' | 'jäh'
//   await s.abgang(ereignis)                          vor der Endetafel, gerufen von js/ui/hud.js
//   s.gelaufen(id)                                    lief diese Szene in dieser Partie? (Nachwort, js/ui/hud-menue.js)
//   s.figuren(missionId)                              Figuren der Szenen, die in dieser Mission noch kommen: Sie laden schon hinter dem Ladebild
//   s.entscheider                                     [{ offen(w, id) → { id, wer, txt, wahl: [{ i, txt, posten: [Text oder Element], fehlt }] } | null, befehl(id, i) → Befehl }]
// Zustände: zu → holt (wartet auf das Aussehen) → vor (Balken fahren ein, der Schleier schließt sich) → spielt → aus (Schleier) → zu
import { UNITS } from '../data/units.js';
import { FOODS } from '../data/goods.js';
import { CAST } from '../data/lines.js';
import * as BAL from '../data/balance.js';
import { SZENEN } from '../data/szenen.js';
import { U } from '../render/atmos.js';
import { FX } from '../render/fx.js';
import { freieBuehne, buehneBelegt, tastenfang, stil } from '../ui/teilen-kit.js';
import { FotoKamera } from '../ui/foto-kamera.js';
import { labor } from '../ui/foto-labor.js';
import { aufheller } from './aufheller.js';
import { ORTE } from '../ui/menu-tafel.js';
import { h, txt, cls } from '../ui/hud-core.js';
import { Abschrift, rulerModel, satzVon, gilt, einsatzVon, dauerVon, folgeVon, folgeszene } from './abschrift.js';
import { anker, lesezeit, spitz, TIERE } from './kameramann.js';
const { min, max, exp, hypot, floor } = Math, LEER = { units: [], bld: 0, wall: null }, STEHT = { speed: 2, paused: true, sel: LEER, hover: null, mode: null, still: true };
const GEDULD = 300, NAH = 45, RUHIG = 60, VOR = 0.75, BLENDE = 0.42, SCHUTZ = 0.6, SCHAERFE = 0.22, BREIT = hypot(1, 2.35); // Takte, die eine Szene auf Ruhe wartet · Umkreis der Hauptburg und Takte ohne Treffer, die als ruhig gelten · Sekunden bis zum ersten Bild · Schleier am Ende · so lange zählt keine Taste · Unschärfe des Hintergrunds · auf sehr breiten Bildschirmen kommt an den Seiten Bild dazu, statt oben und unten etwas abzuschneiden
const OHNE_UNSCHAERFE = new Set(['totale', 'kran']), BUSCH = { saum: 1.9, jungwuchs: 1.6, bush: 1.2, boulder: 1.1, log: 1.1, block: 1.1, reed: 1, hochgras: 0.75 };
// Ein Geräusch trägt die Szene: Regler der Umgebung (js/audio/ambience.js). Schritte im Schnee kommen von selbst dazu, sie hängen an den Füßen im Bild
const KLANG = { schnee: { winter: 1, wind: 0.3 }, wind: { wind: 0.75 }, regen: { rain: 0.75, wind: 0.2 }, feuer: { winter: 0.25, wind: 0.12 }, still: { winter: 0.5 } }, STUMM = { birds: 0, wind: 0.15, water: 0, crowd: 0, night: 0, rain: 0, winter: 0, battle: 0, storm: 0 };
export const KLAENGE = Object.keys(KLANG);

// ---------- Zählzeile ----------
const WORT = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'], zahl = n => WORT[n] || n.toLocaleString('de-DE'); // bis zwölf als Wort, wie in Mechthilds Buch
// Vorrat in Wochen, dieselbe Rechnung wie in der oberen Leiste und in der Audienz: Speisen durch Verbrauch je Woche
export const brotwochen = p => { const je = BAL.RATIONS[p.ration].use * p.people; return je > 0 ? FOODS.reduce((a, g) => a + p.goods[g], 0) / je : Infinity; };
// Platzhalter: {ort} {monat} {jahr} {leute} {brotwochen} {feinde} {soeldner}
export function zaehlzeile(s, w, me, ort) {
  const p = w.pl[me], t = w.time(), b = brotwochen(p), n = b === Infinity ? 0 : floor(b + 1e-6), zaehl = f => w.units.reduce((a, u) => a + (u.mil && u.hp > 0 && u.pl >= 0 && u.pl !== me && !UNITS[u.u]?.engine && f(u) ? 1 : 0), 0);
  if (b === Infinity) s = s.replace(/ für \{brotwochen\} Wochen/, ', solange niemand isst'); // No food consumed with zero rations.
  s = s.replace(/\{(\w+)\}/g, (_, k) => { switch (k) { case 'ort': return ort || w.map.name || ''; case 'monat': return BAL.MONTHS[t.month]; case 'jahr': return String(t.year); case 'leute': return zahl(p.people); case 'brotwochen': return n ? zahl(n) : 'keine'; case 'feinde': return zahl(zaehl(u => w.foe(me, u.pl))); case 'soeldner': return zahl(zaehl(u => !w.foe(me, u.pl))); default: return ''; } });
  return s.replace(/\b(ein|keine) Wochen\b/g, (_, a) => (a === 'ein' ? 'eine Woche' : 'keine ganze Woche')).replace(/(^|[.!?] )([a-zäöü])/g, (_, a, b) => a + b.toUpperCase());
}

// Fragen der Preußen-Kapitel (js/sim/preussen.js): dieselben Antworten wie auf ihrer Karte
const FRAGEN = {
  offen(w, id) { const q = w.flags.fragen?.find(q => q.id === id), F = q && w.mission?.fragen?.[id]; return F ? { id, wer: F.who, txt: F.txt, wahl: F.wahl.map((a, i) => ({ i, txt: a.n, posten: a.d ? [a.d] : [] })) } : null; },
  befehl: (id, i) => ({ t: 'antwort', frage: id, wahl: i }),
};

export class Szenen {
  constructor(game) {
    this.game = game; this.zustand = 'zu'; this.warte = []; this.mass = {}; this.hing = null; this.entscheider = [FRAGEN]; this.fehler = []; this.gesehen = new Set(); stil('css/szene.css'); game.keep?.('szenen').then(L => { for (const id of L || []) this.gesehen.add(id); }).catch(() => { }); // ohne Gedächtnis läuft sie eben noch einmal
    game.on('szene', e => this.rufe(e.id)); game.on('frame', () => { if (this.warte.length) this.versuch(); }); game.on('start', e => this.start(e));
    game.on('fehlstart', () => { if (this.hing && game.world === this.hing) game.paused = false; this.hing = null; }); // Laden mitten in der Szene misslungen: Die alte Partie läuft weiter
  }
  get stage() { return this.game.stage; }
  get davor() { return this.kam?.lief ? this.kam.alt.view : null; } // Blick des Spielers: Er gilt weiter, auch für einen Spielstand mitten in der Szene
  figuren(mission) { return [...new Set(Object.keys(SZENEN).filter(id => id.startsWith(mission + '.') && this.will(id)).flatMap(id => [SZENEN[id], ...Object.values(SZENEN[id].folge || {}).map(folgeVon)]).flatMap(Q => Object.values(Q.leute || {}).flatMap(D => rulerModel(D, this.game.p) || D.kinds || D.kind || [])))]; }

  // ---------- Wann ----------
  // Einstellung: beim ersten Mal (Vorgabe), immer, nie. Ruhende Szenen laufen nur gezielt zur Probe oder bei 'immer'.
  will(id) { const wann = this.game.settings.szenen || 'neu'; if (SZENEN[id]?.ruht && this.probe?.id !== id && wann !== 'immer') return false; return this.probe?.id === id || wann === 'immer' || (wann === 'neu' && !this.gesehen.has(id)); }
  // Der Auslöser hat gerufen. Kennungen ohne Eintrag bleiben still, die Anker der Kapitel dürfen vorauseilen
  rufe(id) { const w = this.game.world; if (!SZENEN[id] || !w) return; if (!this.will(id)) { this.blasen(id); return; } this.notiz(id, 'pending'); this.warte.push({ id, t: w.t }); this.versuch(); }
  start({ loaded }) {
    this.warte.length = 0; this.hing = null; const w = this.game.world, M = w?.mission?.id; if (!M) return;
    if (!loaded && w.t === 0) {
      const id = this.finde(M, 'auftakt');
      if (id && this.will(id)) this.spiele(id, { dunkel: true });
      else if (id && this.game.settings.szenen === 'nie' && this.kapitelauftakt(SZENEN[id])) this.blasen(id);
      return;
    }
    for (const id in SZENEN) if (w.flags[id] && (SZENEN[id].platz || 'mitte') === 'mitte' && this.offen(id)) this.rufe(id); // gesichert, während sie lief oder noch wartete: Dann kommt sie jetzt
  }
  finde(M, platz) { const w = this.game.world; return Object.keys(SZENEN).find(id => id.startsWith(M + '.') && SZENEN[id].platz === platz && gilt(SZENEN[id], w)); }
  // The replay queue uses the log. Completed chapter pages outlive its rolling window.
  notiz(id, wie) {
    const g = this.game, key = 'szene:' + id;
    if ((wie === 'gesehen' || wie === 'übersprungen') && g.world.flags[id] && id.startsWith(g.world.mission?.id + '.'))
      g.sceneJournal.add(id);
    const pending = g.log.findIndex(m => m.id === key && m.a === 'pending');
    if (pending >= 0) g.log.splice(pending, 1);
    g.log.push({ k: 'msg', pl: g.me, id: key, lvl: 0, a: wie, t: g.world.t });
  }
  gelaufen(id) { return this.game.sceneJournal.has(id) || this.game.log.some(m => m.id === 'szene:' + id && (m.a === 'gesehen' || m.a === 'übersprungen')); }
  offen(id) {
    const g = this.game, w = g.world, note = g.log.findLast(m => m.id === 'szene:' + id);
    if (g.sceneJournal.has(id)) return false;
    if (note) return note.a === 'pending';
    // Older saves have no pending note. A full log may have lost the completion note.
    const T = w.mission.trig?.find(t => t.done && t.do?.some(a => a.a === 'szene' && a.id === id));
    return T?.at !== undefined ? w.t - T.at <= GEDULD + 10 : g.log.length < 60;
  }
  abgang(e) { const M = this.game.world?.mission?.id, id = M && this.finde(M, e.win ? 'abgang' : 'niederlage'); return id && this.will(id) ? this.spiele(id) : Promise.resolve('entfallen'); }
  versuch() { const q = this.warte[0], g = this.game; if (!q || this.zustand !== 'zu' || !g.world) return; if (g.world.t - q.t > GEDULD || !gilt(SZENEN[q.id], g.world)) { this.warte.shift(); this.blasen(q.id); return; } if (!this.ruhig()) return; this.warte.shift(); this.spiele(q.id); }
  // Nie mitten im Kampf, nie in ein offenes Fenster, nie in einen halben Mauerzug
  ruhig() {
    const g = this.game, w = g.world, H = globalThis.hud, p = g.p; if (!g.speed || g.busy || g.paused || g.gast || g.mode || !this.stage?.rig || this.stage.engine?.lost || buehneBelegt() || globalThis.menu?.isOpen || globalThis.controls?.down || H?.offenesFenster || H?.buch?.offen) return false;
    const nah = (x, z) => hypot(x - p.sx, z - p.sz) < NAH; for (const u of w.units) if (u.hp > 0 && nah(u.x, u.z) && ((u.pl >= 0 && w.t - (u.ht || -999) < RUHIG) || (u.pl === -2 && u.mil && (u.tg || u.anim === 'run')))) return false; // getroffen, oder Wölfe und Räuber rücken an
    return !w.blds.some(b => b.pl >= 0 && w.t - (b.hitT || -999) < RUHIG && nah(b.cx, b.cz));
  }
  // Entfällt die Szene, kommen ihre Sätze als gewöhnliche Sprechblasen: Niemand verpasst den Faden
  kapitelauftakt(Q) { return Q.platz === 'auftakt' && this.game.setup?.kind === 'marienburg'; }
  blasen(id) {
    const Q = SZENEN[id], auftakt = this.kapitelauftakt(Q);
    this.notiz(id, 'blasen');
    if (auftakt || Q.sonst === 'blasen' || (!Q.sonst && (Q.platz || 'mitte') === 'mitte')) this.reden([...Q.bilder, ...this.schlusswort(Q)], auftakt);
  }
  // Include the fallback ending when the question is deferred.
  schlusswort(Q) { return Q.frage && Q.ohne && !this.entscheider.some(E => E.offen(this.game.world, Q.frage)?.wahl?.length) ? Q.ohne : []; }
  reden(L, auftakt = false) { const g = this.game; for (const B of L) { const s = gilt(B, g.world) && satzVon(B, g.world); if (s && B.who) g.emit('say', { who: B.who, txt: s, mood: B.miene, auftakt }); } }

  // ---------- Auf ----------
  async spiele(id, { dunkel = false, immer = false } = {}) {
    const g = this.game, S = this.stage, Q = SZENEN[id]; if (!Q || !g.world || !S?.rig || S.engine?.lost || this.zustand !== 'zu') return 'entfallen'; if (!immer && !this.will(id)) return 'entfallen';
    const w = this.w = g.world, lief = !g.paused, lass = () => { this.zustand = 'zu'; g.szene = null; g.klang?.musikPegel?.(1, 1.5); if (g.world === w) { g.paused = !lief; this.blasen(id); } return 'entfallen'; }; this.zustand = 'holt'; g.szene = this; g.paused = true; g.klang?.musikPegel?.(0, 1); // ab hier steht die Welt auf dem Takt des Auslösers, und ihre Geräusche schweigen
    const da = await Promise.race([stil('css/szene.css'), new Promise(ja => { setTimeout(ja, 1500); })]); if (!da || g.world !== w || this.zustand !== 'holt') return lass(); /* ohne Aussehen keine Szene, und nie bleibt die Partie daran hängen */ g.paused = !lief;
    this.vorher = document.activeElement;
    const frei = freieBuehne(g, { ende: () => this.zurueck('jäh') }); if (!frei) return lass();
    Object.assign(this, { frei, lief, Q, id, dunkel, s: 0, n: 0, nr: -1, bt: 0, acc: 0, alpha: 0, A: null, E: null, B: null, L: [], frage: null, gab: null, folgt: false, ohne: false, redet: null, lang: Infinity, rufBis: 0, offenAb: 0, satz: null, luft: new Map(), mass: { zu: [], nah: [], schnitte: [] }, zustand: 'vor' }); g.stimme?.still?.(); dispatchEvent(new Event('blur')); // Release held keys.
    this.steht = { ...STEHT, world: w, me: g.me, p: g.p, alpha: g.alpha, settings: g.settings, setup: g.setup, umwelt: STUMM, musik: null }; this.t0 = performance.now(); this.bauen(); this.los = tastenfang((e, r) => this.taste(e, r)); g.gast = this; return new Promise(ja => { this.fertig = ja; });
  }
  bauen() {
    this.zeile = h('p.sz-zeile'); this.name = h('b'); this.text = h('span'); this.wort = h('p.sz-wort', { role: 'status' }, this.name, this.text); this.wahl = h('.sz-wahl', { role: 'group', 'aria-label': 'Antworten' });
    this.winkwort = h('span', 'überspringen');
    this.wink = h('button.sz-wink', { click: () => this.weg('übersprungen'), 'aria-keyshortcuts': 'Space Escape' }, h('span.sz-taste', 'Leertaste: '), this.winkwort);
    this.pausewort = h('span');
    this.pause = h('button.sz-pause', { click: () => this.umschalten(), 'aria-keyshortcuts': 'P' }, this.pausewort, h('kbd.sz-taste', 'P'));
    this.schleier = h('.sz-schleier' + (this.dunkel ? '.sofort' : '')); this.oben = h('.sz-oben', this.zeile, this.pause, this.wink); this.unten = h('.sz-unten', this.wort, this.wahl);
    this.el = h('.szene' + (this.Q.schleier === 'schnee' ? '.schnee' : ''), { role: 'dialog', tabindex: -1, 'aria-modal': 'true', 'aria-label': this.Q.n || 'Zwischenszene' }, this.schleier, this.oben, this.unten);
    this.el.addEventListener('pointermove', () => { this.zeigerBis = this.s + 2.5; cls(this.el, 'zeiger', true); });
    this.el.addEventListener('keydown', e => { if (e.code === 'Enter' && e.repeat) e.preventDefault(); });
    document.body.append(this.el);
    this.el.focus?.({ preventScroll: true });
    this.lesepause = false;
    this.sicht = () => this.anhalten(this.lesepause || !!document.hidden);
    document.addEventListener('visibilitychange', this.sicht);
    this.sicht();
    requestAnimationFrame(() => { this.el.classList.add('da'); this.schleier.classList.add('da'); });
  }
  umschalten() {
    if (this.zustand !== 'vor' && this.zustand !== 'spielt') return;
    this.lesepause = !this.lesepause;
    this.sicht();
  }
  // Die Spielwelt ruht schon auf dem Auslöser. Nur den Gast der Bildschleife
  // anhalten, auch im Hintergrund. Eine Lesepause überlebt den Tabwechsel.
  anhalten(halt) {
    if (this.zustand === 'aus') return;
    if (this.frage && halt !== this.halt) {
      if (halt) {
        this.haltAb = performance.now();
        if (this.wahl.contains(document.activeElement)) this.pause.focus({ preventScroll: true });
      } else this.frage.auf += performance.now() - this.haltAb;
      for (const antwort of this.wahl.children) antwort.disabled = halt;
    }
    this.halt = halt;
    this.game.stimme?.szenenpause?.(halt);
    cls(this.el, 'halt', halt);
    txt(this.pausewort, halt ? 'Weiter' : 'Pause');
    this.pause.setAttribute('aria-label', halt ? 'Weiter mit der Szene (Taste P)' : 'Pause für die Szene (Taste P)');
  }
  taste(e, runter) {
    if (!runter || e.repeat || performance.now() - this.t0 < SCHUTZ * 1000) return true; // wirkliche Zeit: Bei zähem Bild läuft die Szenenzeit nach, die Taste muss trotzdem gelten
    if (e.code === 'KeyP' && !e.altKey && !e.shiftKey && !e.isComposing) { this.umschalten(); return true; }
    // Eine Antwort erst mit Enter oder ihrer Ziffer geben. Tab bleibt in
    // der Szene und führt bei offener Frage zuerst zu den Antworten.
    if (e.code === 'Tab') {
      const knoepfe = this.frage && !this.halt ? [...this.wahl.children, this.wink, this.pause] : [this.pause, this.wink], n = knoepfe.length;
      const i = knoepfe.indexOf(document.activeElement);
      knoepfe[i < 0 ? (e.shiftKey ? n - 1 : 0) : (i + (e.shiftKey ? -1 : 1) + n) % n].focus();
      return true;
    }
    if (e.code === 'Space' || e.code === 'Escape') this.weg('übersprungen'); else { const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code), a = d && this.frage?.wahl[d[1] - 1]; if (a) this.antworte(a.i); } return true;
  }
  // Das Bild zwischen den Balken, in Punkten der Leinwand
  fenster() { const [W, H] = this.stage.camera.userData.px || [innerWidth, innerHeight], o = this.oben.offsetHeight || 0, u = this.unten.offsetHeight || 0; return { x: 0, y: o, w: W, h: max(80, H - o - u), W, H }; }

  // Kopie anlegen und unter die Bühne schieben, verdeckt vom Schleier
  tausch() {
    const S = this.stage, g = this.game, t = performance.now(), W = S.weather; this.merk = { schnee: U.snow.value, wx: W && ['kind', 'amount', 'season', 'rain', 'snow', 'fog', 'overcast', 'wind', 'wet', 'leaves', 'pollen', 'mist'].map(k => [k, W[k]]), nebel: W?.force?.mist ?? null, tote: S.dead.slice(), spuren: S.fx?.dec?.at.map(a => a.array.slice()), berge: S.terrain?.range?.visible, druck: S.figs?.druck }; if (S.figs) S.figs.druck = 0.5; /* Figuren auf Augenhöhe in der feinsten Stufe, sonst blendet mitten im Bild eine in die andere über */ if (this.Q.flach && S.terrain?.range) S.terrain.range.visible = false; // Flachland an der Weichsel: keine Bergkette am Horizont
    this.kam = new FotoKamera(S, { fenster: () => this.f || this.fenster(), fein: false, weit: 48 }); this.f = this.fenster(); this.kam.an(); this.kam.eile = 1e4; this.kam.vor = dt => this.fuehre(dt); this.kam.nach = () => this.schaerfe();
    this.stimmung = this.probe?.id === this.id && this.probe.stimmung;
    const licht = !this.stimmung && g.setup?.mission?.kind === 'story' ? aufheller : null;
    this.labor = S.engine.level === 'low' || S.engine.backend === 'webgl2' ? null : labor(S, licht); this.labor?.an();
    if (this.stimmung) this.labor?.setze({ stimmung: this.stimmung, staerke: 0.68 });
    this.abschreiben(this.Q);
    const auftakt = this.kapitelauftakt(this.Q);
    this.lang = this.L.reduce((a, B) => a + (auftakt ? this.bildzeit(B).dauer : dauerVon(B, satzVon(B, this.w))), 0);
    if (W && this.Q.nebel !== undefined) W.set({ mist: this.Q.nebel, now: true }); this.mass.tausch = performance.now() - t; this.zustand = 'spielt'; this.bild(0);
  }
  ortsname() { const M = this.game.setup?.mission; return this.Q.ort || ORTE[M?.ort]?.n || this.w.map.name || M?.n || ''; }
  // Q: Szene oder Folge. Nach einer Antwort entsteht die Kopie neu, dann zeigt sie schon, was gebucht ist
  abschreiben(Q) {
    const S = this.stage, g = this.game, t = performance.now(), P = this.Q, oben = (x, z) => S.buildings.top(x, z), A = this.A = new Abschrift(this.w, Q === P ? P : folgeszene(P, Q), g.me, { oben }); this.mass.abschrift = performance.now() - t; S.tausche(A.k); S.terrain?.setGrid?.(false); S.light(0, true);
    if (Object.keys(A.leute).length) A.zone = { x: A.buehne.x, z: A.buehne.z, r: P.umkreis ?? 6 }; this.leiter = { ...STEHT, paused: false, world: A.k, me: g.me, p: A.k.pl[g.me], alpha: 0, settings: g.settings, audio: g.audio, setup: g.setup, umwelt: { ...STUMM, ...KLANG[P.klang] }, musik: null }; this.L = Q.bilder.filter(B => gilt(B, this.w)); this.acc = 0; this.alpha = 0;
  }

  // Die Bühnenkopie verbraucht Vorräte. Für Bilder und Dialoge gilt wie beim
  // Überspringen der Stand der angehaltenen Partie, nach einer Wahl der neue.
  // ---------- Bilder ----------
  // Für „Beim ersten Mal“ zählen beim Kapitelauftakt auch längere Aufnahmen.
  bildzeit(B) {
    const g = this.game, s = satzVon(B, this.w), ab = einsatzVon(B);
    const reden = s ? (g.stimme?.dauer?.(B.who, s) || (g.settings.speech ? s.length * 0.075 : 0)) + 0.6 : 0;
    return { s, ab, reden, dauer: max(dauerVon(B, s), s ? ab + reden : 0) };
  }
  bild(i) {
    const B = this.L[i], S = this.stage, A = this.A, g = this.game; if (!B) return this.schluss(); this.nr = i; this.B = B; this.bt = 0; this.mass.schnitte.push([+this.s.toFixed(2), +((performance.now() - this.t0) / 1000).toFixed(2), (this.folgt ? 'Folge ' : 'Bild ') + (i + 1)]);
    const { s, ab, reden, dauer } = this.bildzeit(B), C = CAST[B.who]; this.dauer = dauer; this.rufT = B.stimme ? B.stimme[2] ?? 1.4 : null; this.schreibe('', ''); this.satz = s ? { ab, wer: B.name ?? (C?.kurz || C?.n || B.who), id: B.who, s } : null; this.redet = s && B.spricht ? [ab, ab + lesezeit(s)] : null; /* Establish the shot before showing text. */ if (B.zaehl !== undefined || !i) this.zaehle(B.zaehl ?? this.Q.zaehl);
    this.E = A.richte(B, this.dauer); this.folge = null; this.lichte(this.E.strahl, this.E.stehen);
    S.figs?.portraits?.cue(this, s, reden > 0.6 ? reden - 0.6 : lesezeit(s));
    S.mem.clear(); if (S.figs) S.figs.tick += 2; this.kam.fok = null; this.unscharf = !!this.labor && (!!this.stimmung || !OHNE_UNSCHAERFE.has(B.art) && B.blende !== 0); S.engine.photoMode = this.unscharf; // am harten Schnitt beginnt jede Figur neu: kein Übergang aus der Haltung des letzten Bildes
    if (B.musik) { this.leiter.musik = [B.musik, B.stark ?? 0.5]; g.klang?.musikPegel?.(B.stark ?? 0.55, 3, true); } this.mass.zu.push(+this.E.zu.toFixed(2)); this.mass.nah.push(+this.E.nah.toFixed(2));
  }
  // Zählzeile, wie sie in diesem Augenblick in Mechthilds Buch stünde. Nach einer Antwort zählt sie neu: Die Folge steht da, bevor jemand etwas erklärt
  zaehle(s) { s = s ? zaehlzeile(s, this.w, this.game.me, this.ortsname()) : ''; cls(this.zeile, 'neu', this.folgt && !!s && s !== this.zeile._t); txt(this.zeile, s); }
  schreibe(wer, s, leise) { this.leise = !!leise; txt(this.name, wer); if (s) txt(this.text, s); cls(this.wort, 'da', !!s); cls(this.wort, 'leise', !!leise); }
  // Eine Stimme aus dem Hintergrund, mit Untertitel. Es gibt nur Sätze, die schon aufgenommen sind; ohne Ton steht der Satz trotzdem da
  ruf([wer, s, , name]) { const g = this.game, P = this.kam.c; g.stimme?.dran?.(0, () => g.stimme.spiel(wer, s, 0, { vol: 0.9, ort: { x: P.x - Math.sin(P.gier) * 6, z: P.z - Math.cos(P.gier) * 6 } })); if (!satzVon(this.B, this.w)) { this.schreibe(name || 'Im Dorf', s, true); this.rufBis = this.bt + max(lesezeit(s), 2.6); } }
  // Trim only visual props, never simulation trees. Terrain refreshes rebuild instance scales
  // from p.s during a shot, so keep both values cleared until the scene exits.
  lichte(rays, actors) {
    const flora = this.stage.flora, herd = flora?.herd;
    if (!flora?.props || !herd) return;
    for (const prop of flora.props) {
      if (!(herd.sc[prop.i] > 0)) continue;
      const r = (BUSCH[prop.name] || 0.45) * max(0.8, prop.s);
      const blocksView = ([a, b]) => {
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = min(1, max(0, ((prop.x - a.x) * dx + (prop.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        return hypot(a.x + dx * t - prop.x, a.z + dz * t - prop.z) < r + 0.25 + 0.9 * max(0, 1 - t * 2.2);
      };
      if (!actors.some(u => hypot(prop.x - u.x, prop.z - u.z) < r + 0.35) && !rays.some(blocksView)) continue;
      (this.hiddenProps ||= []).push([prop, prop.s]);
      prop.s = herd.sc[prop.i] = 0;
      flora._dirty = true;
    }
  }
  restoreProps() {
    if (!this.hiddenProps) return;
    for (const [prop, scale] of this.hiddenProps) prop.s = scale;
    this.hiddenProps = null;
    const flora = this.stage.flora;
    if (flora) { flora._check(); flora._dirty = true; }
  }
  fuehre(dt) {
    const B = this.B, t = this.kam.t, k = this.A?.k; if (!B || !this.E) return; const o = { me: this.game.me, leute: this.A.leute, alpha: this.alpha }, f = this.f, dy = (f.H - f.y - f.h - f.y) / 2, c = this.stage.camera, V = c.view; if (!V?.enabled || V.fullWidth !== f.W || V.fullHeight !== f.H || Math.abs(V.offsetY - dy) > 0.25) c.setViewOffset(f.W, f.H, 0, dy, f.W, f.H); this.kam.seite = f.w / f.h; // der untere Balken ist höher: Die Bildmitte rückt mit, ohne dass die Kamera kippt
    let A = this.E.A0; if (/^(@|herr)/.test(B.ort)) { const Z = anker(k, B.ort, o); if (Z && (this.folge || hypot(Z.x - A.x, Z.z - A.z) > 0.25)) { const q = this.folge ||= { ...A }, m = 1 - exp(-1.6 * dt), n = 1 - exp(-7 * dt); q.vorn += spitz(q.vorn, Z.vorn) * m; for (const a of ['x', 'y', 'z']) q[a] += (Z[a] - q[a]) * n; A = q; } } // wer geht, wird weich verfolgt, sonst ruckt das Bild an jeder Wegbiegung
    const P = this.E.pose(this.kam.wenig ? 0.6 : this.bt / this.dauer, A);
    for (const a of ['x', 'y', 'z', 'gier', 'neig']) t[a] = P[a];
    // Die Brennweite bezieht sich auf die Diagonale. Im Hochformat den
    // horizontalen Ausschnitt von 16:9 halten, damit beide Sprecher bleiben.
    const seite = this.kam.seite, diagonal = hypot(1, seite);
    t.f = P.mm * min(1, BREIT / diagonal, hypot(1, 9 / 16) * seite / diagonal);
    t.roll = 0;
    const Z = anker(k, B.scharf || (B.ort[0] === '@' ? B.ort : erster(this.A.leute, B.ort)), o) || A;
    this.kam.F = { x: Z.x, y: Z.y + (this.E.tier && !B.scharf ? 0.3 : 0.7), z: Z.z };
  }
  // Keep condensation below the chin. Speakers breathe more often, dogs breathe faster.
  atem() {
    const f = this.stage.fx, A = this.A, c = this.kam.c, a = this.alpha, Z = this.redet; if (!f?.p || !A || U.snow.value < 0.3) return; const redner = Z && this.bt >= Z[0] && this.bt < Z[1] && A.die(this.B.spricht)[0]; for (const L of Object.values(A.leute)) for (const u of [L].flat()) {
      if (!u || u.under || hypot(u.x - c.x, u.z - c.z) > 13) continue; const tier = TIERE.has(u.kind), t = floor(this.s * (tier ? 0.85 : u === redner || u.anim === 'talk' ? 1.5 : u.B || u.anim === 'frieren' ? 0.6 : 0.36) + u.id * 0.37); if (t === this.luft.get(u.id)) continue; this.luft.set(u.id, t); const k = u.kind === 'child' ? 0.68 : 1, sitzt = tier && u.anim === 'sit', vor = tier ? (sitzt ? 0.24 : 0.31) : 0.1 * k, sx = Math.sin(u.yaw), sz = Math.cos(u.yaw), x = u.ox + (u.x - u.ox) * a + sx * vor, y = u.oy + (u.y - u.oy) * a + (tier ? (sitzt ? 0.4 : 0.36) : 0.845 * k), z = u.oz + (u.z - u.oz) * a + sz * vor;
      for (let i = 0; i < 3; i++) { const o = f.p(FX.T.steam, x, y - 0.012 * k, z, sx * (0.2 + 0.1 * i), -0.11, sz * (0.2 + 0.1 * i), 0.7 + 0.2 * i, 0.008, 0.032 + 0.012 * i, FX.C.steam, 0.2); f.F[o + FX.RISE] = -0.02; }
    }
  }
  schaerfe() { if (!this.unscharf || !this.labor) return; const f = this.f, s = this.B.blende ?? this.Q.blende ?? SCHAERFE; this.labor.setze({ fokus: this.kam.fokus, blende: s, brennweite: this.kam.c.f, fenster: [0, f.y / f.H, 1, f.h / f.H] }); }

  // ---------- Ein Bild ----------
  // Geht hier etwas schief, ist die Szene zu Ende und die Partie läuft weiter: Eine kaputte Szene darf nie ein Spiel festhalten
  frame(dt) { try { this.schritt(dt); } catch (e) { console.error('Zwischenszene ' + this.id + ':', e); this.fehler.push(e); this.zurueck('entfallen'); } }
  schritt(dt) {
    const S = this.stage, g = this.game; if (!S.world) return;
    // Beim Anhalten während des Ladens noch das erste Bild unter dem
    // Schleier vorbereiten. Danach bleibt auch die letzte Lippenpose stehen.
    if (this.halt && this.zustand === 'spielt' && !this.offenAb) {
      // Beim Drehen des Geräts nur den Ausschnitt neu zeichnen, ohne
      // die Figuren, die Stimme oder die Abschrift weiterzuschalten.
      const f = this.fenster();
      if (f.W !== this.f.W || f.H !== this.f.H || f.h !== this.f.h || f.y !== this.f.y) {
        this.f = f;
        this.kam.update(0);
        S.engine.render(0);
      }
      return;
    }
    if (this.zustand === 'vor') { // noch das Bild des Spielers. Das Ladebild geht erst nach vier Bildern, so lange bleibt es dunkel
      this.n++; const wartet = this.dunkel && globalThis.menu?.isOpen;
      if (wartet) g.emit('frame', dt); else this.s += dt;
      // „Von vorn“ löst beim Schließen des Ladebilds die Pause der alten Partie.
      // Der Auftakt hält die neue bis zur Rückgabe der Bühne an, auch beim blur.
      if (this.dunkel && g.gast === this) g.paused = true;
      S.frame(wartet ? 0 : dt, this.steht); g.klang?.update(dt, this.steht);
      // Im ersten Nahbild soll die Mimik schon beim Aufblenden da sein.
      // Bei langsamem Netz übernimmt nach kurzer Frist das Spielmodell.
      if (this.Q.bilder[0]?.acting && S.portraitLoad?.pendingFirngau && this.s < 0.65) return;
      if (!wartet && this.n > 2 && this.s >= (this.dunkel ? 0.05 : VOR)) { this.s = 0; this.offenAb = 3; this.tausch(); } return;
    }
    this.f = this.fenster(); const L = this.leiter; if (this.offenAb) { if (!--this.offenAb) this.schleier.classList.remove('da', 'sofort'); dt = 0; } this.s += dt; // die ersten Bilder liegen unter dem Schleier: Da werden Netze und Unschärfe übersetzt, die Uhr läuft noch nicht
    if (this.zustand === 'spielt') {
      if (this.halt) { S.frame(0, L); return; }
      const A = this.A; this.acc += min(dt, 0.25) * 10; for (let n = 0; this.acc >= 1 && n < 4; n++, this.acc--) for (const e of A.takt()) if (e.k !== 'sfx') S.event(e, A.k); else if (!g.klang?.sfx(e, A.k)) g.audio?.play?.(e.id, { x: e.x, z: e.z, vol: (e.v ?? 1) * 0.5 }); if (this.acc >= 1) this.acc = 0.999; this.alpha = L.alpha = min(1, this.acc);
      this.bt += dt; const Z = this.satz; if (Z && this.bt >= Z.ab) { this.satz = null; this.schreibe(Z.wer, Z.s); g.emit('gesagt', { id: Z.id, txt: Z.s }); } if (this.rufT !== null && this.bt >= this.rufT) { this.rufT = null; this.ruf(this.B.stimme); } if (this.rufBis && this.bt > this.rufBis) { this.rufBis = 0; if (this.leise) this.schreibe('', ''); } if (this.zeigerBis && this.s > this.zeigerBis && !this.frage) { this.zeigerBis = 0; cls(this.el, 'zeiger', false); }
      if (this.bt >= this.dauer && !this.frage) { if (this.nr + 1 < this.L.length) this.bild(this.nr + 1); else if (!this.stelleFrage() && !this.ohneFrage()) this.schluss(); }
    } else if (this.zustand === 'aus' && (this.at += dt) > BLENDE) return this.zurueck(this.wie);
    if (this.halt) return; // Auch beim Überspringen das Standbild ausblenden.
    this.atem(); S.frame(dt, L); g.klang?.update(dt, L);
  }

  // ---------- Frage im Bild ----------
  // Das letzte Bild bleibt stehen und lebt weiter, die Antworten stehen im unteren Balken. Ohne Entscheider ist die Szene hier einfach zu Ende
  stelleFrage() {
    const id = this.Q.frage; if (!id || this.folgt || this.zustand !== 'spielt') return false; for (const E of this.entscheider) {
      const q = E.offen(this.w, id); if (!q?.wahl?.length) continue; this.frage = { ...q, E, auf: performance.now() }; if (!satzVon(this.B, this.w)) { const C = CAST[q.wer]; this.schreibe(C?.kurz || C?.n || '', q.txt); }
      this.el.focus?.({ preventScroll: true });
      this.wahl.replaceChildren(...q.wahl.map((a, i) => h('button.sz-antwort', { click: () => this.antworte(a.i), 'aria-disabled': a.fehlt ? 'true' : null, ui: 'szene:' + a.i }, h('kbd', String(i + 1)), h('b', a.txt), h('small', ...[a.fehlt ? [].concat(a.fehlt) : a.posten || []].flat().flatMap((p, j) => (j ? [', ', p] : [p])))))); this.wahl.style.setProperty('--n', q.wahl.length); this.el.classList.add('fragt', 'zeiger'); txt(this.winkwort, 'später entscheiden'); g_play(this.game, 'open', 0.35); return true;
    } return false;
  }
  // Finish the story even when blocked paths delay the question.
  ohneFrage() { const L = this.Q.frage && this.Q.ohne && !this.folgt && !this.ohne ? this.Q.ohne.filter(B => gilt(B, this.w)) : []; this.ohne = true; if (!L.length) return false; const n = this.L.length; this.L = [...this.L, ...L]; this.bild(n); return true; }
  // Die Antwort gilt in der echten Partie: Befehl, genau ein Takt, dann steht sie wieder, und das Folgebild zeigt eine neue Abschrift
  antworte(i) {
    if (this.halt) return;
    const q = this.frage, g = this.game, a = q?.wahl.find(a => a.i === i); if (!a || this.zustand !== 'spielt' || performance.now() - q.auf < 350) return; if (a.fehlt) return void g_play(g, 'deny', 0.6); const r = g.cmd({ quiet: 1, ...q.E.befehl(q.id, i) }); if (!r.ok) { g_play(g, 'deny', 0.6); if (r.why) this.schreibe('', r.why, true); return; }
    this.gab = i; this.frage = null; g_play(g, 'seal', 0.5); g.tick(); if (g.world !== this.w || this.zustand !== 'spielt') return;
    this.el.focus?.({ preventScroll: true });
    this.el.classList.remove('fragt', 'zeiger'); this.wahl.replaceChildren(); txt(this.winkwort, 'überspringen'); const F = folgeVon(this.Q.folge?.[i]); if (!F?.bilder?.length) return this.schluss(); this.folgt = true; this.abschreiben(F); if (this.L.length) this.bild(0); else this.schluss();
  }
  schluss() { this.weg('gesehen'); }
  weg(wie) { if (this.zustand === 'vor') return this.zurueck(wie); if (this.zustand !== 'spielt') return; this.wie = wie; this.zustand = 'aus'; this.at = 0; this.frage = null; this.game.stimme?.still?.(); this.schleier.classList.add('da', 'zu'); }

  // ---------- Zurück ----------
  // Immer ganz, auch wenn gerade geladen wird: Misslingt das Laden, spielt man in der alten Partie weiter. Ort, Abstand, Drehung, Auswahl und Tempo stehen danach wie vorher
  zurueck(wie) {
    const gespielt = this.zustand === 'aus' ? this.s - this.at : this.s;
    if (this.zustand === 'zu' || this.zustand === 'holt') return; const S = this.stage, g = this.game, t = performance.now(), jaeh = wie === 'jäh', c = S.camera, da = !!S.buildings; this.zustand = 'zu'; this.los?.(); if (g.gast === this) g.gast = null; g.szene = null; g.stimme?.still?.(); g.klang?.musikPegel?.(1, 2.5);
    document.removeEventListener?.('visibilitychange', this.sicht);
    this.el.inert = true;
    this.halt = this.lesepause = false;
    this.restoreProps();
    if (this.kam?.lief) { this.labor?.aus(); this.labor = null; if (c.view?.enabled) c.clearViewOffset(); if (da) S.tausche(this.w); this.kam.aus(!da); S.dead.splice(0, S.dead.length, ...this.merk.tote); S.mem.clear(); if (S.figs) { S.figs.tick += 2; S.figs.druck = this.merk.druck; } const D = S.fx?.dec; if (D && this.merk.spuren) D.at.forEach((a, i) => { a.array.set(this.merk.spuren[i]); a.clearUpdateRanges(); a.needsUpdate = true; }); /* Discard footprints from the scene. */ if (da) { if (S.terrain?.range) S.terrain.range.visible = this.merk.berge; S.light(0, true); U.snow.value = this.merk.schnee; const W = S.weather; if (W && this.merk.wx) { W.set({ mist: this.merk.nebel }); for (const [k, v] of this.merk.wx) W[k] = v; } } }
    const failed = wie === 'entfallen';
    const auftakt = this.kapitelauftakt(this.Q);
    const rest = wie === 'übersprungen' || failed ? this.nachrede(auftakt, failed) : [];
    this.A = this.E = this.B = null; dispatchEvent(new Event('blur')); /* Release input before returning, or pause-on-blur stops the game. */ if (jaeh) this.hing = this.lief ? this.w : null; else {
      this.notiz(this.id, failed ? 'blasen' : wie);
      this.frei.zurueck();
      if (this.vorher?.isConnected) this.vorher.focus({ preventScroll: true });
      if (!failed && this.probe?.id !== this.id && !this.gesehen.has(this.id) && (wie === 'gesehen' || (auftakt ? gespielt : this.s) >= this.lang / 2)) { this.gesehen.add(this.id); /* An early accidental skip does not mark the scene as seen. */ g.keep?.('szenen', [...this.gesehen]).catch(() => { }); }
      globalThis.hud?.nachhol?.(performance.now() - this.t0); this.reden(rest, auftakt);
    }
    const el = this.el; el.classList.add('fort'); setTimeout(() => el.remove(), 460); this.mass.zurueck = performance.now() - t; this.mass.sek = +this.s.toFixed(1); this.fertig?.(wie);
  }
  nachrede(auftakt, fehler) {
    if (auftakt && !fehler) {
      // Nach Esc bleibt die ganze Erzählung im Buch unter Aufträge. Die Kapiteltafel
      // hat ihren eigenen ersten Ruf. 1410 steht „Flicken“ nur im letzten Filmsatz.
      // satz wird genau beim gemeinsamen Einsatz von Schrift und Stimme geleert.
      const L = this.nr < 0 ? this.Q.bilder : this.L.slice(this.nr + (this.satz ? 0 : 1));
      return this.w.flags.pr ? [] : L.slice(-1);
    }
    const L = this.nr < 0 ? this.Q.bilder : this.L.slice(this.nr + (this.bt > this.dauer * 0.6 ? 1 : 0));
    return this.folgt || this.ohne ? L : [...L, ...this.schlusswort(this.Q)];
  }
}
const g_play = (g, id, vol) => g.audio?.play?.(id, { vol }), erster = (leute, ort) => { const n = Object.keys(leute)[0]; return n ? '@' + n : ort; }; // ohne Angabe liegt die Schärfe auf dem ersten Darsteller
