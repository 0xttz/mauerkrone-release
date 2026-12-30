// Fotomodus, in der Welt „der Hofmaler“: Ablauf, Oberfläche und Eingaben. Die Zeit steht, die Kamera ist frei (foto-kamera.js), Stimmung und Schärfe rechnet foto-labor.js, die Datei baut foto-bild.js.
//   fotomodus(game)   öffnet und erfüllt sich, wenn alles steht; ein zweiter Aufruf schließt
//   stand()           für Prüfläufe: { offen, zustand, kamera, labor, letztes: { name, w, h, bytes, ort } }
// Zustände: öffnet → bereit ⇄ nimmt → zu. Danach ist alles wieder exakt wie vorher, siehe merken_() und abbauen().
import { h, I, taste, txt, cls, zeig, Hinweis, kopf } from './hud-core.js';
import './hud-bilder.js';
import { lesen, merken, bildlauf, ruhig } from './menu-kit.js';
import { stil, sichern, dateiname, IM_FINDER, imFinder, freieBuehne, tastenfang, zeitpunkt, ortVon } from './teilen-kit.js';
import { FotoKamera, MM, ROLL } from './foto-kamera.js';
import { SEASONS } from '../data/balance.js';
import { U } from '../render/atmos.js';

const { max, min, abs, round, hypot, exp, log, PI, sin, cos, acos } = Math, kl = (v, a, b) => (v < a ? a : v > b ? b : v), rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const ABLAGE = 'mauerkrone.foto', JAHR = [0.12, 0.375, 0.63, 0.88], MARKEN = [16, 24, 35, 50, 85, 135];
const WETTER = [['clear', 'Heiter', 'Blauer Himmel, wie bestellt.'], ['rain', 'Regen', 'Glänzende Dächer, nasse Hunde.'], ['storm', 'Gewitter', 'Mit Blitz. Der Blitz hält auf Wunsch still.'], ['snow', 'Schnee', 'Weiße Dächer, rote Nasen.'], ['fog', 'Nebel', 'Schluckt alles, was weiter weg ist.']];
const JAHRE = ['Frisches Grün und erste Blüten.', 'Volles Laub, hohe Wiesen.', 'Gold und Rost in allen Kronen.', 'Kahle Äste, Schnee auf den Dächern.'];
const uhrzeit = s => { const m = round(((s % 24) + 24) % 24 * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} Uhr`; };
const mmZu = f => log(f / MM[0]) / log(MM[1] / MM[0]), zuMm = p => MM[0] * (MM[1] / MM[0]) ** p, WOW = ['alles scharf', 'Ferne weich', 'Umfeld weich', 'nur das Motiv'];

let M = null; // der offene Fotomodus
export function fotomodus(game) { if (M) { const m = M; m.schliessen(); return Promise.resolve(null); } const m = new Fotomodus(game); return m.auf(); }
export const stand = () => ({ offen: !!M, zustand: M?.zustand || 'zu', versteckt: !!M?.weg_, kamera: M?.kam || null, labor: M?.L || null, letztes: M?.letztes || letztes, modus: M });
let letztes = null, nummer = 0;

// ---------- Bausteine ----------
const tipp = (n, satz, t) => () => [kopf(n, { taste: t || null }), satz && h('p', satz)];
const los = () => { const a = document.activeElement; if (a && a !== document.body) a.blur(); }; // nie einen Knopf im Fokus lassen: Die Leertaste gehört dem Auslöser
// Regler 0..1 mit Beschriftung und Wert
function regler({ name, wert = 0, schritt = 0.001, on, tip, art = '' }) {
  const r = h('input.regler', { type: 'range', min: 0, max: 1, step: schritt, 'aria-label': name, tip }), out = h('output.zahl'), kopfz = h('.fk-rk', h('span', name), out), e = h('.fk-regler' + art, kopfz, r);
  r.addEventListener('input', () => { r.style.setProperty('--w', r.value); on(+r.value); }); r.addEventListener('change', los); r.addEventListener('pointerup', los);
  e.setz = (v, text) => { if (document.activeElement !== r || abs(r.value - v) > 0.002) r.value = v; r.style.setProperty('--w', kl(v, 0, 1)); txt(out, text ?? ''); }; e.aus = a => { r.disabled = !!a; cls(e, 'aus', a); }; e.r = r; e.setz(wert); return e;
}
// Eine Reihe von Knöpfen, einer ist gewählt. L: [[wert, kind, name, satz, taste]…]
function reihe(L, on, art, name) { const B = L.map(([w, kind, n, satz, t]) => h('button', { click: () => on(w), 'aria-label': n, role: 'radio', 'aria-checked': 'false', tip: tipp(n, satz, t) }, kind)), e = h('.' + art, { role: 'radiogroup', 'aria-label': name }, B); e.B = B; e.setz = v => L.forEach((q, i) => { const s = q[0] === v ? 'true' : 'false'; if (B[i].getAttribute('aria-checked') !== s) B[i].setAttribute('aria-checked', s); }); return e; }

// Sonnenbogen: oben zieht die Sonne von links nach rechts, unten der Mond zurück. Grenzen wie in render/atmos.js
const TAG = [5.4, 19.6], BX = 88, BY = 48, RX = 74, RT = 39, RN = 13;
const lage = s => { s = ((s % 24) + 24) % 24; if (s > TAG[0] && s < TAG[1]) { const p = (s - TAG[0]) / 14.2 * PI; return [BX - RX * cos(p), BY - RT * sin(p), 1]; } const p = ((s - TAG[1] + 24) % 24) / 9.8 * PI; return [BX + RX * cos(p), BY + RN * sin(p), 0]; };
function sonnenbogen(on) {
  const marke = s => { const [x, y] = lage(s), dx = x - BX, dy = y - BY - (s === 0 ? 0 : 6), l = hypot(dx, dy) || 1; return `<path d="M${(x - dx / l * 3).toFixed(1)} ${(y - dy / l * 3).toFixed(1)}L${(x + dx / l * 3).toFixed(1)} ${(y + dy / l * 3).toFixed(1)}"/>`; };
  const e = h('.fk-bogen', { role: 'slider', 'aria-label': 'Stunde', 'aria-valuemin': 0, 'aria-valuemax': 24, tip: tipp('Sonnenbogen', 'Sonne oder Mond ziehen. Oben ist Tag, unten Nacht. Mit den Tasten Komma und Punkt geht es in Viertelstunden.'), html: `<svg viewBox="0 0 176 66"><defs><linearGradient id="fk-himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0"/><stop offset="1"/></linearGradient><g id="fk-tag"><path d="M0-8.8L2-4.9 6.3-6.3 5-2 8.8 0 5 2 6.3 6.3 2 5 0 8.8-2 5-6.3 6.3-5 2-8.8 0-5-2-6.3-6.3-2-4.9Z" fill="#db992e" stroke="#57321a" stroke-width=".9"/><circle r="5.6" fill="#ffe28b" stroke="#85561c" stroke-width=".8"/><path d="M-4.6-.4Q-4-4.8 0-4.5M-.1 4.5Q4 4 4.4 .6" fill="none" stroke="#fff8de" stroke-width="1.3"/></g>
<g id="fk-nacht"><circle r="6.4" fill="#3f5277" stroke="#28222a" stroke-width=".9"/><path d="M1.9-5.8C-5-3.1-2.8 5 4.4 4Q-.8 8.1-5 3.2C-8.6-2-3-7.5 1.9-5.8Z" fill="#fff3d3"/><path d="M3-4L3.8-1.6 6-.6 3.8 .2 3 2.6 2.2 .2 0-.6 2.2-1.6Z" fill="#ffe28b"/></g></defs>
<path class="himmel" fill="url(#fk-himmel)" d="M${BX - RX} ${BY}A${RX} ${RT} 0 0 1 ${BX + RX} ${BY}Z"/><path class="tag" d="M${BX - RX} ${BY}A${RX} ${RT} 0 0 1 ${BX + RX} ${BY}"/><path class="nacht" d="M${BX + RX} ${BY}A${RX} ${RN} 0 0 1 ${BX - RX} ${BY}"/><path class="land" d="M4 ${BY}H172"/><g class="marken">${[6, 9, 12, 15, 18].map(marke).join('')}</g><g class="stein"><circle class="hof" r="9.5"/><use class="kern" href="#fk-tag" stroke="none"/></g></svg>` });
  const s = e.firstChild, stein = s.querySelector('.stein'), kern = s.querySelector('.kern'), stops = s.querySelectorAll('#fk-himmel stop'); let zieht = false, tags = true;
  const lies = ev => { const r = s.getBoundingClientRect(), k = 176 / r.width, x = (ev.clientX - r.left) * k, y = (ev.clientY - r.top) * k; tags = y < BY + (tags ? 3 : -1); const q = kl((x - BX) / RX, -1, 1), v = tags ? TAG[0] + 14.2 * acos(-q) / PI : (TAG[1] + 9.8 * acos(q) / PI) % 24; on(round(v * 12) / 12 % 24); };
  e.addEventListener('pointerdown', ev => { zieht = true; e.setPointerCapture(ev.pointerId); const r = s.getBoundingClientRect(); tags = (ev.clientY - r.top) * 66 / r.height < BY + 1; lies(ev); }); e.addEventListener('pointermove', ev => { if (zieht) lies(ev); }); for (const t of ['pointerup', 'pointercancel']) e.addEventListener(t, () => { zieht = false; });
  let alt = ''; e.setz = v => { const k = v.toFixed(3); if (k === alt) return; alt = k; const [x, y, tag] = lage(v); stein.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`); kern.setAttribute('href', tag ? '#fk-tag' : '#fk-nacht'); cls(e, 'nachts', !tag); e.setAttribute('aria-valuenow', v.toFixed(2)); e.setAttribute('aria-valuetext', uhrzeit(v)); };
  let farbe = ''; e.himmel = () => { const a = '#' + U.skyTop.value.getHexString(), b = '#' + U.skyHor.value.getHexString(); if (a + b === farbe) return; farbe = a + b; stops[0].setAttribute('stop-color', a); stops[1].setAttribute('stop-color', b); }; return e;
}

class Fotomodus {
  constructor(game) { this.game = game; this.stage = game.stage; this.zustand = 'öffnet'; this.tasten = new Set(); this.licht = { stunde: null, wx: null, jahr: null }; this.weg = []; this.zug = null; this.blende = 0; this.daumenN = 0; this.ruhe = 0; this.sicht = ''; this.R = null; }

  // ---------- Öffnen ----------
  async auf() {
    const g = this.game, S = this.stage; if (!g.world || !S?.rig || S.engine.lost) return null; const frei = freieBuehne(g, { ende: () => this.abbauen(true) }); if (!frei) return null; M = this; this.frei = frei; dispatchEvent(new Event('blur')); // Controls soll gehaltene Tasten und Züge vergessen
    try {
      this.weg.push(tastenfang((e, r) => this.taste(e, r)));
      const F = (s, f) => document.fonts?.load(`${s} 40px "${f}"`).catch(() => { }); const [, labor, bild] = await Promise.all([stil('css/foto.css'), import('./foto-labor.js'), import('./foto-bild.js'), F(600, 'Grenze Gotisch'), F(400, 'Alegreya Sans'), F(700, 'Alegreya Sans')]); if (M !== this) return null;
      this.B = bild; const m = { reiter: 'stimmung', stimmung: 'gemalt', staerke: {}, format: 'quer', rahmen: 'ohne', typ: 'jpg', ...lesen(ABLAGE, {}) }; const da = (L, id) => (L.some(q => q.id === id) ? id : L[0].id); this.ST = labor.STIMMUNGEN; m.stimmung = da(this.ST, m.stimmung); m.format = da(bild.FORMATE, m.format); m.rahmen = da(bild.RAHMEN, m.rahmen); this.w = m;
      this.merken_(); this.L = labor.labor(S); this.L.an();
      // Size the photo passes in the first camera update, before the first render.
      S.engine.post.chain(true); this.openFrame = S.engine.frame;
      this.bauen(); this.einpassen(true); this.kam = new FotoKamera(S, { fenster: () => this.R }); this.kam.seite = this.R.w / this.R.h; this.kam.vor = dt => this.vor(dt); this.kam.nach = dt => this.nach(dt); this.kam.an(); this.stimme(); this.zeigen();
      this.weg.push(g.on('frame', () => this.takt())); const on = (t, f, c) => { addEventListener(t, f, c); this.weg.push(() => removeEventListener(t, f, c)); };
      on('keydown', e => { if ((e.metaKey || e.ctrlKey) && (e.key || '').toLowerCase() === 'z') { e.preventDefault(); e.stopImmediatePropagation(); } }, true); // sonst nähme das Spiel mitten im Bild den letzten Bau zurück
      on('resize', () => this.einpassen(true)); on('blur', () => { this.tasten.clear(); this.zug = null; }); this.zustand = 'bereit'; this.el.classList.add('da'); this.erste(); await bildlauf(); return M === this ? this : null;
    } catch (e) { console.error(e); if (M === this) { this.abbauen(false); g.toast(e?.name === 'EngineError' ? e.message : 'Der Hofmaler findet seine Staffelei nicht.', 2); } return null; }
  }

  // ---------- Merken und zurückstellen ----------
  merken_() {
    const g = this.game, S = this.stage, W = S.weather, f = {}; for (const k of ['rain', 'snow', 'fog', 'overcast', 'wind', 'wet', 'leaves', 'pollen', 'mist', 'next']) f[k] = W?.[k];
    this.alt = { mode: g.mode, over: S.over?.group.visible, wetter: f, schnee: U.snow.value, spiel: g.world.flags.wx || { k: 'clear', a: 0 }, stunde: S.hour }; g.mode = null; if (S.over) S.over.group.visible = false; // ohne emit: Die Bauvorschau soll nachher weitergehen, wo sie war
  }
  abbauen(jaeh) {
    if (this.zustand === 'zu') return; const war = this.zustand; this.zustand = 'zu'; if (M === this) M = null; for (const f of this.weg) try { f(); } catch (e) { console.error(e); } this.weg.length = 0; clearTimeout(this.ersteT); this.el?.remove(); const S = this.stage, g = this.game, a = this.alt;
    try { this.kam?.aus(jaeh); } catch (e) { console.error(e); } try { this.L?.aus(); } catch (e) { console.error(e); } S.engine.gov?.reset(performance.now());
    if (a && !jaeh) { S.setBlick(null); S.light(0, true); const W = S.weather; if (W) { for (const k in a.wetter) if (a.wetter[k] !== undefined) W[k] = a.wetter[k]; W.strikes = []; W.thunder = []; W.flash = 0; W.boltT = 9; W.prev = null; } U.snow.value = a.schnee; S.engine.atmos.set(S.hour, { overcast: W?.overcast ?? 0 }); if (S.over) S.over.group.visible = a.over; g.mode = a.mode; }
    else if (jaeh) { S.blick = null; S.setBlick?.(null); }
    dispatchEvent(new Event('blur')); if (!jaeh) this.frei.zurueck(); if (war !== 'öffnet' && this.w) this.ablegen();
  }
  schliessen() { if (this.zustand === 'nimmt') { this.dannZu = true; return; } this.game.play('page'); this.abbauen(false); }
  ablegen() { merken(ABLAGE, this.w); }

  // ---------- Oberfläche ----------
  bauen() {
    const B = this.B, w = this.w, K = (bild, n, satz, t, f, c = '') => h('button.knopf.bild.klein' + c, { click: f, 'aria-label': n, tip: tipp(n, satz, t) }, I(bild, 20));
    this.flaeche = h('.foto-flaeche'); this.maske = h('.foto-maske'); this.rahmen = h('canvas.foto-rahmen'); this.ziel = h('.foto-ziel', { html: '<svg viewBox="-20 -20 40 40"><circle r="15" stroke-width="1.25"/><path stroke-width=".85" d="M0-19L2-14 0-9-2-14ZM19 0L14 2 9 0 14-2ZM0 19L-2 14 0 9 2 14ZM-19 0L-14-2-9 0-14 2Z" fill="#e1ae55"/></svg>' }); this.blitz = h('.foto-blitz'); this.stapel = h('.foto-abzuege');
    // Stimmung
    this.daumen = this.ST.map((s, i) => { const c = h('canvas'); return { id: s.id, c, g: c.getContext('2d'), alt: true, e: [s.id, [c, h('span', s.n)], s.n, s.t, String(i + 1)] }; }); this.wStimmung = reihe(this.daumen.map(d => d.e), v => { this.w.stimmung = v; this.stimme(); this.game.play('click'); }, 'fk-stimmungen', 'Bildstimmung');
    this.rStaerke = regler({ name: 'Stärke', on: v => { w.staerke[w.stimmung] = v; this.stimme(); }, tip: tipp('Stärke', 'Wie weit der Hofmaler gehen darf.'), art: '.quer' }); this.satz = h('span.fk-satz'); const pStimmung = h('.fk-seite.stimmung', this.wStimmung, h('.fk-fuss', this.satz, this.rStaerke));
    // Licht
    const zurueck = (was, n) => h('button.fk-zurueck', { hidden: true, click: () => { this.licht[was] = null; if (was === 'wx') this.halten(false); this.leuchte(); if (was === 'jahr') this.einpassen(); }, 'aria-label': n + ' wie in der Partie', tip: tipp('Wie in der Partie', `${n} wieder so, wie es gerade wirklich ist.`) }, I('zurueck', 15)); const gruppe = (n, z, wert, ...k) => h('.fk-gruppe', h('.fk-gk', h('span', n), wert, z), ...k);
    this.bogen = sonnenbogen(v => { this.licht.stunde = v; this.leuchte(); }); this.tStunde = h('b.zahl'); this.zStunde = zurueck('stunde', 'Tageszeit'); this.zWx = zurueck('wx', 'Wetter'); this.zJahr = zurueck('jahr', 'Jahreszeit'); this.tWx = h('b'); this.tJahr = h('b');
    this.wWx = reihe(WETTER.map(([k, n, s]) => [k, I('wetter:' + k, 24), n, s]), k => { const a = this.wxJetzt(); this.licht.wx = { k, a: k === 'clear' ? 0 : a.a > 0.12 ? a.a : 0.75 }; if (k !== 'storm') this.halten(false); this.leuchte(); this.game.play('click'); }, 'fk-bilder', 'Wetter');
    this.rWx = regler({ name: 'Stärke', schritt: 0.125, on: v => { const a = this.wxJetzt(); if (a.k !== 'clear') { this.licht.wx = { k: a.k, a: max(0.125, v) }; this.leuchte(); } }, tip: tipp('Stärke des Wetters', 'Vom Niesel bis zum Wolkenbruch, in acht Stufen.'), art: '.quer' });
    this.sBlitz = h('button.knopf.klein.fk-blitzhalter', { click: () => this.halten(!this.kam.blitz), 'aria-pressed': 'false', tip: tipp('Blitz halten', 'Ein Blitz bleibt stehen, bis man ihn wieder loslässt. Noch einmal, und er schlägt woanders ein.', taste('KeyB')) }, I('wetter:storm', 16), h('span', 'Blitz'));
    this.wJahr = reihe(JAHR.map((f, i) => [i, I('jahr' + i, 26), SEASONS[i], JAHRE[i]]), i => { this.licht.jahr = JAHR[i]; this.leuchte(); this.einpassen(); this.game.play('click'); }, 'fk-bilder', 'Jahreszeit');
    const pLicht = h('.fk-seite.licht', h('.fk-gruppe.stunde', this.bogen, h('.fk-uhr', this.tStunde, this.zStunde)), gruppe('Wetter', this.zWx, this.tWx, this.wWx, h('.fk-zeile', this.rWx, this.sBlitz)), gruppe('Jahreszeit', this.zJahr, this.tJahr, this.wJahr));
    // Linse
    this.rMm = regler({ name: 'Brennweite', on: v => { const f = zuMm(v), n = MARKEN.find(q => abs(log(q / f)) < 0.012); this.kam.brennweite = n || f; }, tip: tipp('Brennweite', 'Klein zeigt viel und macht die Mauern gewaltig. Groß holt Fernes heran.', `${taste('KeyT')} ${taste('KeyG')}`) }); this.rMm.append(h('.fk-marken', MARKEN.map(q => h('button', { style: { '--p': mmZu(q).toFixed(4) }, click: () => { this.kam.brennweite = q; }, 'aria-label': q + ' mm' }, String(q)))));
    this.rBl = regler({ name: 'Schärfe', on: v => { this.blende = v < 0.03 ? 0 : v; }, tip: tipp('Schärfe', 'Links ist alles scharf, rechts nur das Motiv. Ein Klick ins Bild stellt auf eine andere Stelle scharf.', `${taste('KeyN')} ${taste('KeyM')}`) }); this.rBl.append(h('.regler-skala', h('span', 'alles scharf'), h('span', 'nur das Motiv')));
    this.rRo = regler({ name: 'Schräglage', wert: 0.5, on: v => { const r = (v - 0.5) * 2 * ROLL; this.kam.roll = abs(r) < 0.035 ? 0 : r; }, tip: tipp('Schräglage', 'Kippt die Staffelei. In der Mitte rastet sie ein.', `${taste('KeyZ')} ${taste('KeyX')}`), art: '.mitte' }); this.rRo.append(h('.regler-skala', h('span', '45°'), h('span', 'gerade'), h('span', '45°')));
    const pLinse = h('.fk-seite.linse', this.rMm, this.rBl, this.rRo, h('button.knopf.klein.fk-anfang', { click: () => this.ausgang(), tip: tipp('Ausgangsblick', 'Zurück dorthin, wo der Hofmaler angefangen hat.', taste('Digit0')) }, I('zurueck', 18), h('span', 'Ausgangs-', h('br'), 'blick')));
    // Blatt
    const sagF = { quer: 'Für den Bildschirm und die Wand.', kino: 'Breit wie im Lichtspielhaus.', quadrat: 'Passt überall hinein.', hoch: 'Für Türme und Turmherren.', handy: 'Füllt ein ganzes Telefon.' }, sagR = { ohne: 'Nur das Bild.', passepartout: 'Heller Karton mit Schrägschnitt.', gold: 'Geschnitzt, vergoldet, ein wenig zu groß.', urkunde: 'Pergament mit Ort, Jahr und Siegel.' };
    this.wFormat = reihe(B.FORMATE.map(f => [f.id, [h('span.fk-form', { style: { '--b': f.b >= f.h ? 1 : (f.b / f.h).toFixed(3), '--h': f.b >= f.h ? (f.h / f.b).toFixed(3) : 1 } }), h('span', f.n)], `${f.n} ${f.b}:${f.h}`, sagF[f.id]]), v => { w.format = v; this.einpassen(); this.zeigen(); this.game.play('click'); }, 'fk-karten', 'Format');
    this.wRahmen = reihe(B.RAHMEN.map(r => [r.id, [h('span.fk-leiste.' + r.id), h('span', r.n)], r.n, sagR[r.id]]), v => { w.rahmen = v; this.einpassen(); this.zeigen(); this.game.play('click'); }, 'fk-karten', 'Rahmen');
    this.wTyp = h('.wahl.fk-typ', { role: 'group', 'aria-label': 'Dateiart' }, [['jpg', 'JPG', 'Klein und überall lesbar, in höchster Güte.'], ['png', 'PNG', 'Ohne jeden Verlust, dafür mehrfach so groß.']].map(([k, n, s]) => h('button', { data: { typ: k }, click: () => { w.typ = k; this.zeigen(); }, tip: tipp(n, s) }, n))); this.tMass = h('span.fk-mass.zahl');
    const pBlatt = h('.fk-seite.blatt', gruppe('Format', null, null, this.wFormat), gruppe('Rahmen', null, null, this.wRahmen), h('.fk-gruppe.datei', h('.fk-gk', h('span', 'Datei')), this.wTyp, this.tMass));
    this.seiten = { stimmung: pStimmung, licht: pLicht, linse: pLinse, blatt: pBlatt }; this.wReiter = h('.fk-reiter', { role: 'tablist' }, [['stimmung', 'Stimmung', 'Acht Handschriften für dasselbe Bild.'], ['licht', 'Licht', 'Tageszeit, Wetter und Jahreszeit.'], ['linse', 'Linse', 'Brennweite, Schärfe und Schräglage.'], ['blatt', 'Blatt', 'Format, Rahmen und Datei.']].map(([k, n, s]) => h('button', { role: 'tab', data: { r: k }, click: () => { w.reiter = k; this.zeigen(); this.game.play('click'); }, tip: tipp(n, s) }, n))); if (!this.seiten[w.reiter]) w.reiter = 'stimmung';
    this.ausloeser = h('button.fk-ausloeser', { click: () => this.ausloesen(false), 'aria-label': 'Festhalten', tip: tipp('Festhalten', 'Malt das Bild in voller Größe und legt es ab.', taste('Space')) }, I('staffelei', 34));
    this.kasten = h('.foto-kasten.tafel.schlicht', h('.fk-links', h('.titel', 'Der Hofmaler'), this.wReiter), h('.fk-mitte', Object.values(this.seiten)), h('.fk-rechts', this.ausloeser, h('.fk-klein', B.KOPIEREN && K('kopie', 'Kopieren', 'Dasselbe Bild in die Zwischenablage statt in den Ordner.', taste('KeyC'), () => this.ausloesen(true), '.kopie'), K('auge', 'Oberfläche ausblenden', 'Nur noch das Bild. Dieselbe Taste holt alles zurück.', 'Tab', () => this.verstecke()), K('help', 'Handgriffe', 'Maus, Trackpad und Tasten auf einem Zettel.', null, () => this.zettel()), K('zu', 'Schließen', 'Zurück ins Spiel, genau dahin, wo man war.', 'Esc', () => this.schliessen()))));
    this.kasten.addEventListener('pointerup', () => setTimeout(los)); this.kasten.addEventListener('contextmenu', e => e.preventDefault()); this.kasten.addEventListener('wheel', e => { if (e.ctrlKey || !e.target.closest('.rollen')) e.preventDefault(); }, { passive: false });
    this.el = h('.foto', this.flaeche, this.rahmen, this.maske, this.ziel, this.stapel, this.kasten, this.blitz); this.hinweis = new Hinweis(this.el); document.body.append(this.el); this.eingaben();
  }
  // Alles auf den Stand der Werte bringen
  zeigen() {
    const w = this.w, B = this.B; for (const k in this.seiten) zeig(this.seiten[k], k === w.reiter); for (const b of this.wReiter.children) b.setAttribute('aria-selected', b.dataset.r === w.reiter ? 'true' : 'false'); this.wFormat.setz(w.format); this.wRahmen.setz(w.rahmen); for (const b of this.wTyp.children) b.setAttribute('aria-pressed', b.dataset.typ === w.typ ? 'true' : 'false');
    const q = B.blatt(w.format, w.rahmen); txt(this.tMass, `${q.W} × ${q.H}`); this.leuchte(true); this.linse();
  }
  stimme() { const w = this.w, s = this.ST.find(q => q.id === w.stimmung), k = w.staerke[s.id] ?? s.staerke ?? 1, fest = s.id === this.ST[0].id; this.L.setze({ stimmung: s.id, staerke: k }); this.wStimmung.setz(s.id); txt(this.satz, s.t); this.rStaerke.setz(k, fest ? '' : round(k * 100) + ' %'); this.rStaerke.aus(fest); }
  linse() { const k = this.kam; if (!k) return; this.rMm.setz(mmZu(k.brennweite), round(k.brennweite) + ' mm'); this.rBl.setz(this.blende, WOW[this.blende ? min(3, 1 + Math.floor(this.blende * 3)) : 0]); const r = round(k.roll * 180 / PI); this.rRo.setz(0.5 + k.roll / ROLL / 2, r ? `${abs(r)}° ${r > 0 ? 'rechts' : 'links'}` : 'gerade'); this.rRo.r.style.setProperty('--m', 0.5 + k.roll / ROLL / 2); }
  ausgang() { this.kam.zurueck(); this.linse(); }

  // ---------- Licht ----------
  wxJetzt() { const x = this.licht.wx || this.alt.spiel; return x.k !== 'clear' && x.a > 0.12 ? x : { k: 'clear', a: 0 }; }
  jahrJetzt() { return this.licht.jahr === null ? this.game.world.time().season : JAHR.indexOf(this.licht.jahr); }
  leuchte(nurZeigen) {
    const l = this.licht, S = this.stage; if (!nurZeigen) { const v = {}; if (l.stunde !== null) v.stunde = l.stunde; if (l.wx) v.wx = l.wx; if (l.jahr !== null) v.jahr = l.jahr; if (Object.keys(v).length) S.setBlick({ ...v, sofort: true }); else { S.setBlick(null); S.light(0, true); } }
    const x = this.wxJetzt(), s = l.stunde ?? this.alt.stunde, j = this.jahrJetzt(); this.bogen.setz(s); txt(this.tStunde, uhrzeit(s)); this.wWx.setz(x.k); txt(this.tWx, WETTER.find(q => q[0] === x.k)?.[1] || ''); this.rWx.setz(x.k === 'clear' ? 0 : round(x.a * 8) / 8, ''); this.rWx.aus(x.k === 'clear'); this.wJahr.setz(j); txt(this.tJahr, SEASONS[j]); zeig(this.zStunde, l.stunde !== null); zeig(this.zWx, !!l.wx); zeig(this.zJahr, l.jahr !== null); zeig(this.sBlitz, x.k === 'storm'); this.sBlitz.setAttribute('aria-pressed', this.kam?.blitz ? 'true' : 'false');
  }
  halten(an) { if (!this.kam || (!an && !this.kam.blitz)) return; if (an && this.wxJetzt().k !== 'storm') return; this.kam.haltBlitz(an); this.sBlitz.setAttribute('aria-pressed', an ? 'true' : 'false'); }

  // ---------- Bildfenster ----------
  // Das Fenster sitzt immer um die Mitte der Leinwand, der Kasten braucht seinen Platz deshalb oben wie unten
  einpassen(sofort) {
    const [W, H] = this.stage.camera.userData.px || [innerWidth, innerHeight], r = rem(), rand = this.weg_ ? 0 : 0.75 * r, b = this.B.blatt(this.w.format, this.w.rahmen), B = b.bild, unten = this.weg_ ? 0 : this.kasten.offsetHeight + 0.75 * r, cx = B.x + B.w / 2, cy = B.y + B.h / 2;
    const k = max(0.02, min((W / 2 - rand) / max(cx, b.W - cx), (H / 2 - rand) / cy, (H / 2 - rand - unten) / (b.H - cy))); this.blatt = b; this.zielR = { w: B.w * k, h: B.h * k }; if (sofort || !this.R || ruhig()) this.R = { ...this.zielR }; this.R.x = W / 2 - this.R.w / 2; this.R.y = H / 2 - this.R.h / 2; this.rahmenMalen(k); this.setzRahmen();
  }
  rahmenMalen(k) {
    const w = this.w, b = this.blatt, d = min(2, globalThis.devicePixelRatio || 1), c = this.rahmen, worte = this.worte(), key = [w.format, w.rahmen, k.toFixed(4), d, worte.ort, worte.zeit].join('|'); if (key === this.rahmenK) return; this.rahmenK = key; zeig(c, w.rahmen !== 'ohne'); if (w.rahmen === 'ohne') { c.width = c.height = 1; return; }
    c.width = round(b.W * k * d); c.height = round(b.H * k * d); this.B.rahmenMalen(c.getContext('2d'), w.rahmen, b, k * d, worte);
  }
  setzRahmen() { const R = this.R, b = this.blatt, kx = R.w / b.bild.w, ky = R.h / b.bild.h, x = R.x - b.bild.x * kx, y = R.y - b.bild.y * ky; for (const e of [this.maske, this.rahmen]) { const s = e.style; s.left = x + 'px'; s.top = y + 'px'; s.width = b.W * kx + 'px'; s.height = b.H * ky + 'px'; } }
  worte() { const g = this.game, t = g.world.time(); return { ort: ortVon(g), zeit: this.licht.jahr === null ? zeitpunkt(g.world) : `${SEASONS[this.jahrJetzt()]} ${t.year}` }; }
  verstecke(an = !this.weg_) { this.weg_ = an; this.hinweis.hide(); if (an) this.zettel(false); cls(this.el, 'versteckt', an); this.einpassen(); this.zeiger(); }
  zeiger() { clearTimeout(this.zeigerT); cls(this.el, 'ohne-zeiger', false); if (this.weg_) this.zeigerT = setTimeout(() => cls(this.el, 'ohne-zeiger', true), 1600); } // im blanken Bild stört auch der Mauszeiger

  // ---------- Je Bild ----------
  vor(dt) {
    const T = this.tasten, k = this.kam, d = (a, b) => (T.has(a) ? 1 : 0) - (T.has(b) ? 1 : 0); if (this.zustand === 'bereit' && T.size) {
      const v = d('KeyW', 'KeyS') + d('ArrowUp', 'ArrowDown'), s = d('KeyD', 'KeyA') + d('ArrowRight', 'ArrowLeft'), o = d('KeyR', 'KeyF'); if (v || s || o) k.geh(kl(v, -1, 1), kl(s, -1, 1), o, dt, T.has('ShiftLeft') || T.has('ShiftRight')); const q = d('KeyQ', 'KeyE'); if (q) k.schau(q * dt * 900, 0);
      const r = d('KeyX', 'KeyZ'); if (r) { this.rollT = kl((this.rollT ?? k.roll) + r * dt * 0.6, -ROLL, ROLL); k.roll = this.rollT; } else this.rollT = undefined; const z = d('KeyT', 'KeyG'); if (z) k.brennweite *= exp(z * dt * 1.1); const n = d('KeyN', 'KeyM'); if (n) this.blende = kl(this.blende + n * dt * 0.6, 0, 1); if (r || z || n) this.linse();
    }
    const lm = k._px().join('x') + '|' + rem() + '|' + this.kasten.offsetHeight; if (this.passt_ !== lm) { this.passt_ = lm; this.einpassen(true); } // Die Maschine übernimmt eine neue Fenstergröße erst nach dem resize-Ereignis
    const R = this.R, Z = this.zielR, [W, H] = k._px(); if (abs(R.w - Z.w) + abs(R.h - Z.h) > 0.05 || abs(R.x + R.w / 2 - W / 2) > 0.5 || abs(R.y + R.h / 2 - H / 2) > 0.5) { const m = 1 - exp(-22 * dt), nah = abs(R.w - Z.w) + abs(R.h - Z.h) < 0.6; R.w = nah ? Z.w : R.w + (Z.w - R.w) * m; R.h = nah ? Z.h : R.h + (Z.h - R.h) * m; R.x = W / 2 - R.w / 2; R.y = H / 2 - R.h / 2; this.setzRahmen(); } k.seite = R.w / R.h;
  }
  nach(dt) {
    const k = this.kam, R = this.R, [W, H] = k._px(); this.L.setze({ fokus: k.fokus, blende: this.blende, brennweite: k.c.f, fenster: [R.x / W, R.y / H, R.w / W, R.h / H], punkt: k.punkt() });
    const [x, y, da] = k.wo(k.F.x, k.F.y, k.F.z), im = da && x > R.x && y > R.y && x < R.x + R.w && y < R.y + R.h; this.zielAlt = (this.zielAlt ?? 9) + dt; cls(this.ziel, 'da', im && (this.zielAlt < 1.2 || this.blende > 0)); cls(this.ziel, 'blass', this.zielAlt >= 1.2); if (im) this.ziel.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    if (this.w.reiter === 'linse' && !this.weg_) { const f = round(k.brennweite); if (f !== this.fAlt) { this.fAlt = f; this.linse(); } }
  }
  // Vorschaubilder erst, wenn das Bild zur Ruhe kommt
  takt() {
    if (this.zustand !== 'bereit') return; const n = performance.now(); this.hinweis.tick(n); if (this.w.reiter === 'licht') this.bogen.himmel(); const c = this.kam.c, l = this.licht, s = [c.x, c.y, c.z].map(v => v.toFixed(1)).join() + [c.gier, c.neig, c.roll].map(v => v.toFixed(2)).join() + c.f.toFixed(0) + l.stunde + l.wx?.k + l.wx?.a + l.jahr + this.w.format + !!this.kam.blitz + round(this.R.w);
    if (s !== this.sicht) { this.sicht = s; this.ruhe = n; for (const d of this.daumen) d.alt = true; }
    // Reading the canvas before the first render forces a second full draw and a GPU sync.
    const frame = this.stage.engine.frame;
    if (frame === this.openFrame || this.weg_ || this.w.reiter !== 'stimmung') return;
    // Fill every slot once even if the camera moves during the first pass.
    if (this.daumenN < this.daumen.length) {
      const thumb = this.daumen[this.daumenN];
      this.daumenMalen(thumb);
      if (!thumb.alt) this.daumenN++;
      return;
    }
    if (n - this.ruhe < 260 || frame % 2) return;
    const stale = this.daumen.find(d => d.alt);
    if (stale) this.daumenMalen(stale);
  }
  daumenMalen(d) { const r = d.c.getBoundingClientRect(), k = min(2, devicePixelRatio || 1), w = round(r.width * k), t = round(r.height * k); if (!w) return; if (d.c.width !== w || d.c.height !== t) { d.c.width = w; d.c.height = t; } d.alt = false; try { this.L.daumen(d.id, d.g, w, t); } catch (e) { if (!this.daumenF) console.warn('Vorschaubild:', e.message); this.daumenF = true; } }

  // ---------- Maus und Trackpad ----------
  eingaben() {
    const F = this.flaeche, on = (t, f, o) => F.addEventListener(t, f, o), ort = e => { const r = this.stage.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, bereit = () => this.zustand === 'bereit', E = this.game.settings; this.px = innerWidth / 2; this.py = innerHeight / 2;
    on('contextmenu', e => e.preventDefault()); on('pointerdown', e => { los(); if (!bereit() || this.zug) return; const [x, y] = ort(e); this.px = x; this.py = y; if (this.zettelE) { this.zettel(false); return; } try { F.setPointerCapture(e.pointerId); } catch { /* egal */ } const b = e.button === 0 && e.ctrlKey ? 2 : e.button; this.zug = { x, y, b, t: performance.now(), art: b === 2 ? 'schieb' : e.shiftKey ? 'schau' : 'dreh', los: false }; });
    on('pointermove', e => { const [x, y] = ort(e), z = this.zug, dx = x - this.px, dy = y - this.py; if (this.weg_) this.zeiger(); this.px = x; this.py = y; if (!z || !bereit()) return; if (!z.los) { if (hypot(x - z.x, y - z.y) < 4) { this.px = z.x; this.py = z.y; return; } z.los = true; if (z.art !== 'schau') this.kam.fass(z.x, z.y); this.el.classList.add('zieht'); } if (z.art === 'dreh') this.kam.dreh(dx * (E.rotInvert ? -1 : 1), dy); else this.kam[z.art](dx, dy); });
    on('pointerup', e => { const z = this.zug; if (!z) return; this.zug = null; this.el.classList.remove('zieht'); if (!z.los && z.b === 0 && bereit() && performance.now() - z.t < 600) this.klick(z.x, z.y); void e; }); on('pointercancel', () => { this.zug = null; this.el.classList.remove('zieht'); });
    // Mausrad oder Trackpad? Dieselbe Regel wie in controls.js
    let pad = null, padT = 0; const istPad = e => { const t = performance.now(), w = E.pad; if (w === 'pad' || w === 'mouse') return w === 'pad'; if (t - padT > 350 || pad === null) pad = e.deltaMode === 0 && (e.deltaX !== 0 || (e.wheelDeltaY !== undefined ? e.wheelDeltaY === -3 * e.deltaY && abs(e.wheelDeltaY) % 120 !== 0 : abs(e.deltaY) < 40)); padT = t; return pad; };
    on('wheel', e => { e.preventDefault(); if (!bereit()) return; const [x, y] = ort(e), z = E.zoomSpeed || 1, k = this.kam; this.px = x; this.py = y; if (e.ctrlKey) { k.fahr(exp(kl(e.deltaY * 0.0125 * z, -0.4, 0.4)), x, y); return; } const p = istPad(e), m = e.deltaMode === 1 ? 30 : 1, dx = e.deltaX * m, dy = e.deltaY * m; if (e.altKey) { k.schau(-dx, -dy); return; }
      if (p) { const s = E.panSpeed || 1, n = performance.now(); if (!this.wisch || n - this.wisch > 300) k.fass(x, y); this.wisch = n; k.schieb(-dx * s, -dy * s); return; } k.fahr(exp(kl(dy * 0.0015 * z * (E.invert ? -1 : 1), -0.5, 0.5)), x, y); }, { passive: false });
    let g = null; on('gesturestart', e => { e.preventDefault(); g = { s: 1, r: 0, frei: false }; }, { passive: false }); on('gesturechange', e => { e.preventDefault(); if (!g || !bereit()) return; const [x, y] = ort(e); this.kam.fahr(g.s / e.scale, x || this.px, y || this.py); g.s = e.scale; if (abs(e.rotation) > 7) g.frei = true; if (g.frei) { this.rollG = kl((this.rollG ?? this.kam.roll) + (e.rotation - g.r) * PI / 180, -ROLL, ROLL); this.kam.roll = abs(this.rollG) < 0.035 ? 0 : this.rollG; this.linse(); } g.r = e.rotation; }, { passive: false }); on('gestureend', e => { e.preventDefault(); g = null; this.rollG = undefined; }, { passive: false });
  }
  klick(x, y) { const R = this.R; if (x < R.x || y < R.y || x > R.x + R.w || y > R.y + R.h) return; this.kam.scharf(x, y); this.zielAlt = 0; const z = this.ziel.firstChild; if (!ruhig()) z.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 160, easing: 'ease-out' }); if (!this.blende && !this.sagte) { this.sagte = true; this.zeile('Noch ist alles scharf. Weich wird das Umfeld mit dem Regler „Schärfe“ unter „Linse“ oder mit der Taste ' + taste('KeyN') + '.', 6); } }

  // ---------- Tasten ----------
  taste(e, runter) {
    const c = e.code, T = this.tasten; if (!runter) { T.delete(c); return true; }
    if (this.zustand === 'öffnet' && !e.repeat && (c === 'Escape' || c === 'KeyK')) { this.schliessen(); return true; }
    if (this.zustand !== 'bereit') return true; if (/^(Key[WASDQERFTGNMZX]|Arrow|Shift)/.test(c)) { T.add(c); return true; } if (c === 'Comma' || c === 'Period') { const s = this.licht.stunde ?? this.alt.stunde; this.licht.stunde = (round(s * 4) + (c === 'Comma' ? -1 : 1) + 96) % 96 / 4; this.leuchte(); return true; } if (e.repeat) return true;
    const z = /^Digit(\d)$/.exec(c); if (z) { const n = +z[1]; if (!n) this.ausgang(); else if (this.ST[n - 1]) { this.w.stimmung = this.ST[n - 1].id; this.stimme(); } return true; }
    if (c === 'Space' || c === 'Enter') this.ausloesen(false); else if (c === 'KeyC') this.ausloesen(true); else if (c === 'Tab') this.verstecke(); else if (c === 'KeyB') this.halten(!this.kam.blitz); else if (c === 'Escape') { if (this.zettelE) this.zettel(false); else this.schliessen(); } else if (c === 'KeyK') this.schliessen(); else if (c === 'KeyH' || c === 'Slash' || e.key === '?') this.zettel(); return true;
  }

  // ---------- Worte ----------
  zeile(t, sek) { this.zeileE?.remove(); clearTimeout(this.ersteT); this.zeileE = h('.foto-zeile', t); this.el.append(this.zeileE); this.ersteT = setTimeout(() => { this.zeileE?.classList.add('geht'); this.ersteT = setTimeout(() => this.zeileE?.remove(), 400); }, sek * 1000); }
  erste() { if (lesen(ABLAGE + '.gesehen')) return; merken(ABLAGE + '.gesehen', 1); this.zeile(['Ziehen dreht um die angefasste Stelle', 'Rechtsziehen verschiebt', 'Rad fährt heran', 'Klick stellt scharf', 'Tab blendet aus'].map(t => h('span', t)), 7); }
  zettel(an = !this.zettelE) {
    this.zettelE?.remove(); this.zettelE = null; if (!an) return; this.hinweis.hide(); const K = (...c) => c.map(x => h('kbd.taste', /^(Key|Digit|Comma|Period|Space)/.test(x) ? taste(x) : x)), Z = (k, t) => h('.fz', h('span.fzk', k), h('span', t)), P = (n, ...z) => h('div', h('h3', n), z);
    this.zettelE = h('.foto-zettel.pergament', h('button.fz-zu', { click: () => this.zettel(false), 'aria-label': 'Zettel schließen' }, I('zu', 18)), P('Maus', Z('Ziehen', 'um die angefasste Stelle drehen'), Z('Rechts ziehen', 'verschieben'), Z('Rad', 'heran an die Stelle unter dem Zeiger'), Z('Umschalt + ziehen', 'umsehen'), Z('Klick', 'auf diese Stelle scharf stellen')), P('Trackpad', Z('Zwei Finger', 'verschieben'), Z('Aufziehen', 'heran und zurück'), IM_FINDER && Z('Zwei Finger drehen', 'Schräglage'), Z('Alt + zwei Finger', 'umsehen'), Z('Strg + ziehen', 'verschieben')),
      P('Gehen und schauen', Z(K('KeyW', 'KeyA', 'KeyS', 'KeyD'), 'gehen, mit Umschalt schneller'), Z(K('KeyQ', 'KeyE'), 'drehen'), Z(K('KeyR', 'KeyF'), 'auf und ab'), Z(K('KeyZ', 'KeyX'), 'Schräglage'), Z(K('Digit0'), 'Ausgangsblick')), P('Malen', Z(K('Space'), 'festhalten'), this.B.KOPIEREN && Z(K('KeyC'), 'kopieren'), Z([K('1'), 'bis', K('8')], 'Bildstimmung wählen'), Z(K('KeyT', 'KeyG'), 'Brennweite'), Z(K('KeyN', 'KeyM'), 'weicher, schärfer'), Z(K('Comma', 'Period'), 'Stunde'), Z(K('KeyB'), 'Blitz halten, bei Gewitter'), Z(K('Tab'), 'nur das Bild')));
    this.el.append(this.zettelE);
  }

  // ---------- Festhalten ----------
  async ausloesen(kopie) {
    if (this.zustand !== 'bereit' || (kopie && !this.B.KOPIEREN)) return; this.zustand = 'nimmt'; this.tasten.clear(); this.zug = null; this.hinweis.hide(); const { B, w, stage: S } = this; let ok, no, bild = null, klappt = null; const zusage = new Promise((a, b) => { ok = a; no = b; }); zusage.catch(() => { });
    if (kopie) klappt = B.kopieren(zusage).catch(() => false); // muss noch im Tastendruck gerufen werden, das Bild kommt nach
    cls(this.el, 'nimmt', true); this.klappe(); if (!ruhig()) this.blitz.animate([{ opacity: 0.92 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' }); await bildlauf(); let zettel = null;
    try {
      if (M !== this) return; bild = B.aufnehmen(S, this.L, { format: w.format, rahmen: w.rahmen, fov: this.kam.fovFenster, worte: this.worte() }); if (bild?.then) bild = await bild; if (M !== this) return; zettel = this.abzug(bild.canvas, kopie); const typ = kopie ? 'png' : w.typ, blob = await B.datei(bild.canvas, typ), nr = ++nummer, W = this.worte(), n = dateiname(`${W.ort}, ${W.zeit} (${nr})`, typ);
      if (kopie) { ok(blob); const da = await klappt; if (!da) throw new Error('Die Zwischenablage war gerade zu. Bitte noch einmal versuchen.'); this.letztes = letztes = { name: n, w: bild.w, h: bild.h, bytes: blob.size, ort: 'Zwischenablage', typ: blob.type }; zettel.sag('In der Zwischenablage'); }
      else { const o = await sichern(blob, n); this.letztes = letztes = { name: o.name, w: bild.w, h: bild.h, bytes: blob.size, ort: o.ort, typ: blob.type }; zettel.sag(`Liegt in ${o.ort}`, IM_FINDER && h('button.knopf.klein', { click: () => imFinder() }, 'Im Finder zeigen'), o.name); }
    } catch (e) { console.warn('Foto:', e); no(e); zettel ||= M === this ? this.abzug(null) : null; zettel?.sag(e?.message || 'Das Bild ist nicht trocken geworden. Bitte noch einmal versuchen.', null, null, true); }
    finally { no(new Error('abgebrochen')); if (bild?.canvas) bild.canvas.width = bild.canvas.height = 0; if (M === this) { cls(this.el, 'nimmt', false); this.zustand = 'bereit'; if (this.dannZu) this.schliessen(); } }
  }
  // Zwei kurze Klappen aus Rauschen: auf und zu
  klappe() {
    const a = this.game.audio, x = a?.ctx, ziel = a?.bus?.sfx; if (!x || !ziel) { this.game.play('page'); return; } const t = x.currentTime + 0.005; for (const [d, f, v, l] of [[0, 2600, 0.5, 0.022], [0.075, 1500, 0.65, 0.05]]) { const n = Math.floor(x.sampleRate * l * 2), b = x.createBuffer(1, n, x.sampleRate), D = b.getChannelData(0); for (let i = 0; i < n; i++) D[i] = (Math.random() * 2 - 1) * exp(-i / (x.sampleRate * l * 0.28)); const q = x.createBufferSource(), p = x.createBiquadFilter(), k = x.createGain(); q.buffer = b; p.type = 'bandpass'; p.frequency.value = f; p.Q.value = 0.9; k.gain.value = v; q.connect(p).connect(k).connect(ziel); q.start(t + d); }
  }
  // Der Abzug fliegt aus dem Bildfenster in die Ecke. Höchstens drei liegen übereinander, der Zettel gehört zum obersten
  abzug(bild, kopie) {
    const r = rem(), E = this.stapel, c = h('canvas'), z = h('.fa-text', h('span', kopie ? 'Wird kopiert' : 'Trocknet noch')); for (const a of [...E.querySelectorAll('.fa-text')]) a.remove(); const alte = [...E.querySelectorAll('.fa-blatt')]; while (alte.length > 2) alte.pop().remove(); alte.forEach((e, i) => { e.classList.add('alt'); e.style.setProperty('--dreh', [-4, 5][(i + this.stapelN) % 2 || 0] + 'deg'); }); this.stapelN = (this.stapelN || 0) + 1;
    const blatt = h('button.fa-blatt', { click: () => { const oben = !blatt.classList.contains('alt'); blatt.remove(); if (oben) { z.remove(); E.querySelector('.fa-blatt')?.classList.remove('alt'); } }, 'aria-label': 'Abzug weglegen', tip: tipp('Abzug', 'Anklicken legt ihn beiseite. Die Datei bleibt.') }, c); let ende = null;
    if (bild) { const k = min(13 * r / bild.width, 12 * r / bild.height), d = min(2, devicePixelRatio || 1), w = bild.width * k, t = bild.height * k; c.width = round(w * d); c.height = round(t * d); c.style.width = w + 'px'; c.style.height = t + 'px'; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; let q = bild; for (let s = 2; bild.width / s > c.width * 1.9; s *= 2) { const h2 = document.createElement('canvas'); h2.width = max(1, round(bild.width / s)); h2.height = max(1, round(bild.height / s)); h2.getContext('2d').drawImage(q, 0, 0, h2.width, h2.height); q = h2; } g.drawImage(q, 0, 0, c.width, c.height); E.prepend(blatt); } // in Halbschritten verkleinert, sonst flimmert die Schraffur
    E.append(z); if (bild && !ruhig()) { const a = c.getBoundingClientRect(), m = this.maske.getBoundingClientRect(), k = m.width / a.width; blatt.style.setProperty('--dreh', '3deg'); blatt.animate([{ transform: `translate(${m.left + m.width / 2 - a.left - a.width / 2}px,${m.top + m.height / 2 - a.top - a.height / 2}px) scale(${k}) rotate(0deg)` }, { transform: 'translate(0,0) scale(1) rotate(3deg)' }], { duration: 560, easing: 'cubic-bezier(.3,.05,.2,1)' }); z.animate([{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }], { duration: 700 }); }
    return { sag: (t, knopf, name, schlecht) => { cls(z, 'schlecht', schlecht); z.replaceChildren(...[h('span', t), name && h('small', name), knopf].filter(Boolean)); clearTimeout(ende); if (schlecht && !bild) ende = setTimeout(() => z.remove(), 9000); } };
  }
}
