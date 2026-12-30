// Fenster über dem Spiel: Pause, Speichern, Laden, Einstellungen, Ende der Partie. Dazu die Bildrate.
import { feldbilanz } from './hud-feldbilanz.js';
import { fass, griffe } from './menu-kit.js';
import { rechnung } from './hud-kapitel.js';
import { h, I, txt, cls, zeig, sty, knopf, sicher, wahl, regler, kopf, z0, z1, taste, zeile } from './hud-core.js';
import * as K from './hud-info.js';
import { linien } from './hud-bild.js';
import { listenButton } from './voice-playback.js';
import { kuer, kuerZeilen, nachwort, schlussreden, urkundenkopf, weiterText } from './hud-urkunde.js';
import { figur } from './hud-melden.js';
import { abrechnung, abrechnungDa, tagebuch } from './buch.js';
import * as BAL from '../data/balance.js';
import { teamHex } from '../data/teams.js';
import { FERTIG, uhr } from './teilen-kit.js';

const spielzeit = t => { const m = Math.round((t || 0) / BAL.TPS / 60); return m < 60 ? `${m} Min.` : `${(m / 60) | 0} Std. ${m % 60} Min.`; }, tag = d => new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
const FAECHER = Array.from({ length: 12 }, (_, i) => 's' + (i + 1));

export class Fenster {
  constructor(H) {
    this.H = H; this.seite = null; this.el = h('.schleier.hud-fenster', { hidden: true, role: 'dialog', 'aria-modal': true, on: { pointerdown: e => { if (e.target === this.el && this.seite && this.seite !== 'ende') this.zu(); } } }); H.el.append(this.el); H.hoer('saved', () => { if (this.seite === 'laden' || this.seite === 'speichern') this.auf(this.seite); }); this.fps = h('.bildrate.zahl', { hidden: true }); H.el.append(this.fps);
    // Bis die Urkunde erscheint, können noch weitere Leute fallen.
    H.hoer('end', e => {
      const mi = H.game.setup?.mission;
      this.kuer = kuerZeilen(H.w, mi);
      this.bilanz ??= feldbilanz(H.w, mi, e);
    });
  }
  neu() { this.kuer = this.bilanz = this.e = null; this.ausEnde = false; this.zu(true); }
  get offen() { return !!this.seite; }
  // Beim Umblättern können die Knöpfe neu entstehen. Auch dann bleibt Tab im offenen Fenster.
  tab = e => {
    if (e.key !== 'Tab' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
    if (e.target !== document.body && !this.H.el.contains(e.target)) return;
    const L = griffe(this.el), i = L.indexOf(document.activeElement);
    e.preventDefault();
    e.stopPropagation();
    fass(e.shiftKey ? (L[i - 1] || L.at(-1)) : (L[i + 1] || L[0]));
  };
  auf(s, ...a) {
    const { game } = this.H;
    if (!this.seite) {
      this.lief = !game.paused;
      game.paused = true;
      this.vorher = document.activeElement;
      document.addEventListener('keydown', this.tab, true);
    }
    this.seite = s;
    const e = this['s_' + s](...a);
    this.el.replaceChildren(e);
    zeig(this.el, true);
    this.el.dataset.seite = s;
    this.H.hinweis.hide();
    const f = e.querySelector('[data-erst], [aria-current="date"]') || griffe(e)[0];
    f?.focus({ preventScroll: true });
    game.play('page');
  }
  zu(still) {
    if (!this.seite) return;
    if (this.seite === 'ende') this.H.game.stimme?.stopReading();
    this.seite = null;
    document.removeEventListener('keydown', this.tab, true);
    zeig(this.el, false);
    this.el.replaceChildren();
    if (this.lief) this.H.game.paused = false;
    const vorher = this.vorher;
    this.vorher = null;
    if (!still) {
      if (this.H.el.contains(vorher)) vorher.focus({ preventScroll: true });
      this.H.game.play('click');
    }
  }
  zurueck() { if (this.seite === 'tagebuch') return this.zu(); if (this.seite === 'pause' || this.seite === 'ende') return this.seite === 'ende' ? this.weiterschauen() : this.zu(); this.auf(this.ausEnde ? 'ende' : 'pause', this.e); }
  rahmen(t, k, ...inhalt) { return h('.tafel.hf' + k, h('.tafel-kopf', h('h2', t), h('button.knopf.bild.klein', { click: () => this.zurueck(), 'aria-label': 'Zurück', tip: () => [kopf('Zurück', { taste: 'Esc' })] }, I('zurueckpfeil', 18))), ...inhalt); }

  s_tagebuch(tag) { return tagebuch(this, tag); }
  s_pause() {
    const { H } = this, { game, w } = H, K1 = (t, b, f, c = '', erst) => h('button.knopf.breit' + c, { click: f, ui: 'pause:' + b, 'data-erst': erst }, I(b, 20), h('span', t)), t = w.time(); const neu = K1('Neu beginnen', 'neustart', null, ''), auf1 = K1('Aufgeben', 'aufgeben', null, '.gefahr'); sicher(neu, () => { this.zu(true); game.restart(); }, 'Wirklich von vorn?'); sicher(auf1, () => { this.zu(true); game.quit(); }, 'Wirklich aufgeben?');
    return h('.tafel.hf.hf-p', h('.hf-l.wortmarke', 'Mauerkrone'), h('p.unterzeile.hf-o', `${game.setup?.mission?.n || w.map.name || 'Freies Spiel'}, ${BAL.SEASONS[t.season]} ${t.year}`), h('.hf-k', K1('Weiter', 'weiter', () => this.zu(), '.haupt', true), K1('Speichern', 'speichern', () => this.auf('speichern')), K1('Laden', 'laden', () => this.auf('laden')), K1('Einstellungen', 'einstellungen', () => this.auf('einstellungen')), h('.trenner'), neu, auf1), h('p.leise.hf-z', `Gespielt: ${spielzeit(w.t)}`));
  }
  // ---------- Spielstände ----------
  s_speichern() {
    const { H } = this, { game, w } = H, t = w.time(), f = h('input.feld', { value: `${game.setup?.mission?.n || w.map.name || 'Burg'}, ${BAL.SEASONS[t.season]} ${t.year}`, maxlength: 60, 'aria-label': 'Name des Spielstands', on: { keydown: e => { if (e.code === 'Enter') neu.click(); } } }), L = h('.staende.rollen'), neu = knopf('Neu ablegen', { bild: 'speichern', cls: '.haupt', ui: 'save:neu', click: async () => { const b = new Set((await game.saves()).map(s => s.slot)), s = FAECHER.find(q => !b.has(q)); if (!s) { H.meld.toast({ txt: 'Alle zwölf Fächer sind voll. Bitte eines überschreiben.', lvl: 2 }); return; } if (await game.save(s, f.value.trim())) H.meld.toast({ txt: 'Spielstand abgelegt', lvl: 1 }); } });
    this.fuelle(L, 'speichern', f); return this.rahmen('Speichern', '.hf-s', h('.hf-n', f, neu), L);
  }
  s_laden() { const L = h('.staende.rollen'); this.fuelle(L, 'laden'); return this.rahmen('Laden', '.hf-s', L); }
  async fuelle(L, art, feld) {
    const { H } = this, { game } = H; L.append(h('p.leise', 'Die Truhe wird geöffnet …')); let S = []; try { S = await game.saves(); } catch { /* leer */ } if (art === 'speichern') S = S.filter(s => FAECHER.includes(s.slot)); L.replaceChildren(...(S.length ? S.map(s => {
      const i = s.info || {}, weg = h('button.knopf.bild.klein.still', { 'aria-label': 'Löschen', tip: () => [kopf('Löschen'), h('p', 'Zweimal klicken, dann ist er fort.')] }, I('trash', 18)), tu = knopf(art === 'laden' ? 'Laden' : 'Überschreiben', { ui: 'save:' + s.slot }); sicher(weg, () => game.removeSave(s.slot)); if (art === 'laden') tu.addEventListener('click', () => { this.zu(true); game.load(s.slot); }); else sicher(tu, async () => { if (await game.save(s.slot, feld.value.trim() || s.name)) H.meld.toast({ txt: 'Spielstand überschrieben', lvl: 1 }); }, 'Sicher?');
      return h('.stand', h('span.stand-b', { style: s.thumb ? { background: `url("${s.thumb}") center / cover` } : null }, !s.thumb && I('krone', 26)), h('.stand-t', h('b', s.name), h('span.leise', [s.slot.startsWith('auto') ? 'Selbsttätig' : s.slot === 'quick' ? 'Schnell abgelegt' : null, i.map, `${BAL.SEASONS[i.season || 0]} ${i.year || ''}`, i.people ? `${i.people} Leute` : null].filter(Boolean).join(', ')), h('span.leise', `${tag(s.date)}, gespielt ${spielzeit(i.t)}`)), tu, weg);
    }) : [h('p.leise', art === 'laden' ? 'Noch keine Spielstände. Die Chronik ist blütenweiß.' : 'Noch nichts abgelegt.')]));
  }
  // ---------- Einstellungen ----------
  s_einstellungen() {
    const { game } = this.H, S = () => game.settings, Z = (t, e, d) => h('label.ez', { tip: d && (() => h('p', d)) }, h('span', t), e), sch = (k, t, d) => { const e = h('input.schalter', { type: 'checkbox', on: { change: () => game.set(k, e.checked) } }); e.checked = !!S()[k]; return Z(t, e, d); }, W = (k, t, L, d) => { const e = wahl(L, v => { game.set(k, v); e.stell(v); }, { name: t }); e.stell(S()[k]); return h('.ez', { tip: d && (() => h('p', d)) }, h('span', t), e); };
    const R = (k, t, a, b, s, d) => { const get = () => (k.includes('.') ? S()[k.split('.')[0]][k.split('.')[1]] : S()[k]), n = Math.round((b - a) / s) + 1, z = h('span.zahl'), v0 = i => a + i * s, zeigW = i => txt(z, Math.round(v0(i) * 100) + ' %'), i0 = Math.round((get() - a) / s), e = regler({ n, wert: i0, name: t, vor: i => { if (i !== null) zeigW(i); }, setz: i => game.set(k, +v0(i).toFixed(2)) }); zeigW(i0); return Z(t, h('span.ez-r', e, z), d); }, B = (t, ...z) => h('section.eb', h('h3', t), ...z);
    return this.rahmen('Einstellungen', '.hf-e', h('.rollen.hf-er', h('.eb-s', B('Bild', W('quality', 'Güte', [['low', 'Sparsam'], ['medium', 'Mittel'], ['high', 'Hoch'], ['ultra', 'Prachtvoll']], 'Wirkt sofort. Bei Ruckeln eine Stufe herunter.'), W('scale', 'Auflösung', [['auto', 'Angepasst'], ['full', 'Voll']], '„Angepasst“ senkt die Auflösung nur dann, wenn es sonst ruckeln würde.'), W('daylight', 'Tageslauf', [['cycle', 'Tag und Nacht'], ['day', 'Immer Tag']]), W('healthBars', 'Lebensbalken', [['hurt', 'Bei Schaden'], ['all', 'Immer']]), sch('grid', 'Raster beim Bauen'), sch('shake', 'Bild bebt bei Einschlägen'), sch('colorblind', 'Farben nach Freund und Feind', 'Eigene blau, Verbündete hellblau, Feinde orange, unabhängig von den Wappenfarben.'), sch('showFps', 'Bildrate zeigen')),
      B('Ton', R('vol.master', 'Gesamt', 0, 1, 0.05), R('vol.music', 'Musik', 0, 1, 0.05), R('vol.sfx', 'Geräusche', 0, 1, 0.05), R('vol.voice', 'Stimmen', 0, 1, 0.05), R('vol.amb', 'Umgebung', 0, 1, 0.05), sch('speech', 'Rechnerstimme, wo Aufnahmen fehlen'))), h('.eb-s', B('Bedienung', R('uiScale', 'Größe der Oberfläche', 0.8, 1.4, 0.05), R('panSpeed', 'Kamera bewegen', 0.4, 2, 0.1), R('zoomSpeed', 'Kamera nähern', 0.4, 2, 0.1), sch('edge', 'Am Bildrand verschieben'), sch('invert', 'Nähern umkehren'), sch('rotInvert', 'Drehen umkehren')), B('Spiel', sch('tips', 'Rat der Schaffnerin', 'Mechthild meldet sich, wenn etwas im Argen liegt. Auch die Lernhilfen gehören dazu.'), sch('confirmRaze', 'Abreißen bestätigen'), sch('pauseOnBlur', 'Pause, wenn das Fenster ruht'), W('autosave', 'Selbsttätig speichern', [[0, 'Nie'], [3, '3 Min.'], [5, '5 Min.'], [10, '10 Min.']])))));
  }
  // ---------- Ende ----------
  ende(e) { this.e = e; this.ausEnde = true; this.H.buch.zu(); this.auf('ende', e); }
  weiterschauen() { this.ausEnde = false; this.zu(); this.H.game.paused = false; }
  s_ende(e = this.e || {}, art) {
    if (abrechnungDa(this.H.w) && art !== 'zahlen') return abrechnung(this, e); // Marienburg: Rechnungsbuch
    const { H } = this, { w, p, game } = H, sieg = !!e.win, mi = game.setup?.mission;
    const stand = this.bilanz ?? feldbilanz(w, mi, e);
    const P = stand?.seiten ?? w.pl.filter(q => q.goods), viele = P.length > 1, field = w.mission?.id === 'field';
    const frieden = mi?.kind === 'eco', furt = mi?.id === 'm15';
    const SP = stand?.spalten ?? [
      ['people', 'Volk', q => Math.max(0, ...q.hist.map(r => r[2]), q.people)],
      ['army', 'Größtes Heer', q => Math.max(0, ...q.hist.map(r => r[5]))],
      ['recruited', 'Ausgehoben', q => q.stats.recruited], ['killed', 'Bezwungen', q => q.stats.killed],
      ['lost', 'Verloren', q => q.stats.lost], ['razed', 'Bauten zerstört', q => q.stats.razed],
      ['built', 'Errichtet', q => q.stats.built], ['goldIn', 'Gold erwirtschaftet', q => q.stats.goldIn],
      ['food', 'Speisen geerntet', q => q.stats.food], ['honour', 'Ehre', q => q.honourAll],
    ].filter(([k]) => !frieden || ['people', 'built', 'goldIn', 'food', 'honour'].includes(k));
    const name = q => (q.id === p.id ? 'Du' : figur(H, q.id).n), tab = viele ? h('table.tabelle.et', h('thead', h('tr', h('th'), ...SP.map(([, n]) => h('th.r', n)))), h('tbody', P.map(q => h('tr' + (q.id === p.id ? '.ich' : ''), h('td', h('i.farb', { style: { background: teamHex(q.color) } }), name(q), !q.alive && h('span.leise', ' gefallen')), ...SP.map(([k, , f]) => { const v = f(q) || 0, best = !field && !furt && P.every(z => (f(z) || 0) <= v) && v > 0 && k !== 'lost'; return h('td.r.zahl' + (best ? '.best' : ''), z0(v)); }))))) : h('.eg', SP.filter(([k]) => !['razed', 'lost', 'killed'].includes(k) || w.t && p.stats[k]).map(([, n, f]) => h('.eg-z', h('b.zahl', z0(f(p) || 0)), h('span.leise', n))));
    const zahlen = h('div', rechnung(w) || tab);
    if (!field && !w.flags.pr && P.some(q => (furt ? q.kurve : q.hist).length > 1)) {
      const reihen = frieden ? [[2, 'Volk'], [4, 'Vorräte'], [3, 'Gold'], [6, 'Ehre']] : [[2, 'Volk'], [5, 'Heer'], [3, 'Gold'], [6, 'Ehre']];
      const ort = h('.eb-ort'), W = wahl(reihen, mal, { name: 'Verlauf' });
      function mal(i) {
        W.stell(i);
        ort.replaceChildren(linien(P.map(q => ({ n: name(q), farbe: teamHex(q.color), werte: furt ? q.kurve : q.hist.map(r => [r[0], r[i]]) })),
          { w: 760, h: viele ? 130 : 170, links: 44, rechts: 56, stufen: 3, xt: t => H.datum(t), xm: H.jahresmarken(furt ? P[0].kurve : p.hist), titel: reihen.find(q => q[0] === i)[1] }));
      }
      mal(furt ? 5 : 2);
      zahlen.append(h('.ev-k', { style: { 'flex-wrap': 'wrap', gap: '.5rem 1rem' } },
        h('b', furt ? 'Heerstärke' : 'Verlauf'), !furt && W,
        viele && h('.ev-l', { style: { 'flex-wrap': 'wrap', gap: '.25rem 1rem' } },
          P.map(q => h('span', h('i', { style: { background: teamHex(q.color) } }), name(q))))), ort);
    }
    const t = stand?.zeit ?? w.time(), datum = w.flags.kal ? H.datum(w.t) : `${BAL.MONTHS[t.month]} ${t.year}`;
    const dauer = stand ? `${uhr(stand.t / BAL.TPS)} Min. · Takt ${z0(stand.t)}`
      : w.t < BAL.TPS * 60 ? 'unter einer Minute' : spielzeit(w.t);
    const grund = stand?.grund || e.why || (!mi && !sieg && !p.alive ? 'Dein Burgherr ist gefallen.' : '');
    const meldung = p.sex === 'f' ? grund.replace(/^Dein Burgherr ist gefallen\./, 'Deine Burgherrin ist gefallen.') : grund;
    const closingLines = sieg && !art ? schlussreden(w, mi) : [];
    const reden = closingLines.length ? nachwort(H, closingLines) : null;
    const inhalt = h('div', { style: { overflow: 'auto', 'min-height': '0', 'overscroll-behavior': 'contain', padding: '.25rem' } },
      meldung && h('p.eu-g', { style: { 'text-align': 'left', 'margin-bottom': '.75rem' } }, meldung), reden, zahlen,
      kuer(this.kuer ?? kuerZeilen(w, mi)));

    // In der Marienburg gehört die Abrechnung direkt unter die Schlussreden.
    // Sonst liegen Zahlen und Nachwort auf zwei Seiten mit gemeinsamer Bedienleiste.
    let wechsel;
    if (reden && !w.flags.pr) {
      zahlen.hidden = true;
      wechsel = h('button.knopf.klein.still', { ui: 'ende:zahlen', click: () => {
        reden.hidden = !reden.hidden;
        zahlen.hidden = !reden.hidden;
        wechsel.textContent = reden.hidden ? 'Zum Nachwort' : 'Zur Bilanz';
        inhalt.scrollTop = 0;
        game.play('page');
      } }, 'Zur Bilanz');
    }
    const fuss = h('.eu-f', { style: { 'flex-wrap': 'wrap', 'align-items': 'center', 'margin-top': '0' } },
      listenButton(game.stimme, closingLines, 'Nachwort anhören'), wechsel,
      art && knopf('Zurück zur Abrechnung', { click: () => this.auf('ende', e) }),
      knopf('Weiter zusehen', { cls: '.still', click: () => this.weiterschauen() }), h('.luft'),
      FERTIG.zeitraffer && game.chronik?.lohnt && knopf('Zeitraffer', { bild: 'sanduhr', ui: 'ende:zeitraffer', tip: () => [kopf('Zeitraffer'), h('p', 'Deine Burg baut sich in einer halben Minute noch einmal auf. Als Film zum Mitnehmen.')], click: () => { this.zu(true); import('./zeitraffer.js').then(m => m.zeitraffer(game)).catch(x => console.error(x)).then(() => { if (this.H.w === w) this.ende(e); }); } }),
      knopf('Noch einmal', { bild: 'neustart', click: () => { this.ausEnde = false; this.zu(true); game.restart(); } }),
      h('button.knopf.haupt', { 'data-erst': true, ui: 'ende:weiter', click: () => {
        this.ausEnde = false; this.zu(true);
        if (w.mission?.stammheer && globalThis.menu) {
          globalThis.menu.stammheer = game.stammheer || w.mission.stammheer;
          globalThis.menu.stammNachbericht = game.stammNachbericht || null;
          globalThis.menu.feldwahl = { ...(globalThis.menu.feldwahl || {}), modus: 'heerzug' };
          game.quit();
          globalThis.menu.open?.('feldschlacht');
          return;
        }
        game.quit();
      } }, w.mission?.stammheer ? 'Zurück ins Heerlager (Fähnlein & Aufstiege)' : field ? 'Zu den Feldschlachten' : weiterText(game.setup, sieg)));
    // Auf kleinen Bildschirmen zuerst den Weißraum verringern. Nur der Inhalt
    // rollt, damit der nächste Brief und die Rückkehr zur Partie erreichbar bleiben.
    const trenner = () => h('hr.trenner', { style: { 'margin-block': 'calc(.125rem + var(--abstand))', 'flex-shrink': '0' } });
    const blatt = h('.pergament.urkunde.hf.hf-u' + (e.draw ? '' : sieg ? '.sieg' : '.aus'),
      { style: { display: 'flex', 'flex-direction': 'column', 'max-height': 'calc(100vh - 4.25rem)', '--abstand': 'clamp(0rem, 5vh - 2.2rem, .5rem)' } },
      urkundenkopf(H, e, datum, dauer), trenner(), inhalt, trenner(), fuss);
    blatt.blatt = taste => {
      const seite = inhalt.clientHeight * 0.85;
      if (taste === 'Home') inhalt.scrollTop = 0;
      if (taste === 'End') inhalt.scrollTop = inhalt.scrollHeight;
      if (taste === 'PageUp' || taste === 'PageDown') inhalt.scrollTop += taste === 'PageUp' ? -seite : seite;
      if (taste === 'ArrowUp' || taste === 'ArrowDown') inhalt.scrollTop += taste === 'ArrowUp' ? -48 : 48;
    };
    return blatt;
  }
  // ---------- Bildrate ----------
  tick() { const { game } = this.H, an = game.settings.showFps; zeig(this.fps, an); if (!an) return; const s = game.stats; txt(this.fps, `${z0(s.fps)} Bilder/s, ${z1(s.ms || 0)} ms, Welt ${z1(s.sim)} ms, ${s.units} Figuren`); }
}
void cls; void sty; void taste; void zeile; void K;
