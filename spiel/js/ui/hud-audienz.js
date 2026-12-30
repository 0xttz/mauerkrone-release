// Audienz auf der Oberfläche: Wachssiegel über der Minikarte, Pergament mit Bitte und Antworten, Hofbuch, Zettel mit den Nachspielen.
// Gerechnet wird in js/sim/audienz.js, erzählt in js/data/audienz.js. Hier wird nur gelesen; die Antwort geht als { t: 'audienz', id, wahl } über game.cmd.
//   Siegel   kaltes Siegel im Knopf = niemand da, öffnet das Hofbuch · rotes Siegel = Besuch, der goldene Rand läuft mit der Frist ab. Klick fährt hin und öffnet die Karte, ein Klick auf die Figur auch
//   Tasten   O wie offenes Ohr: hingehen und zuhören, ohne Besuch das Hofbuch, noch einmal schließt · Tab und Pfeile wandern durch die Antworten · Eingabe wählt · Esc schließt nur die Karte
//   Ruf      Gäste, die eine Mission bestellt hat (FAELLE[id].ruf), öffnen ihre Karte selbst, sobald sie vor der Tür stehen und niemand gerade baut, zielt oder belagert wird. Die Kamera bleibt, wo sie ist, außer die Frage stellt sich woanders als daheim (akt.vorort)
//   Szene    Zwischenszenen (game.szenen) können dieselbe Frage im Bild stellen: entscheider liefert Antworten und Posten, geantwortet wird mit demselben Befehl
//   Platz    links über der Minikarte; steht dort schon die Auftragsliste, rückt die Karte daneben. Mit offenem Herrschaftsbuch wandert sie schmal nach rechts. Solange sie da ist, spricht die Sprechblase von rechts
import { h, I, ic, txt, cls, sty, att, zeig, male, rem, z0, vz, wochen, kopf, zeile, fuss, taste, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { portrait, arms } from './art/index.js';
import { FAELLE, SAAT, GEFALLEN, RUF, TON } from '../data/audienz.js';
import { TAKT, antworten, lage, rufVon, stummVon, aktiv } from '../sim/audienz.js';
import { GOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';

const CSS = new URL('../../css/audienz.css', import.meta.url).href; // eigenes Stylesheet, index.html bleibt unberührt
if (typeof document !== 'undefined' && !document.querySelector(`link[href="${CSS}"]`)) document.head.append(h('link', { rel: 'stylesheet', href: CSS }));

const jetzt = () => performance.now(), U = 2 * Math.PI * 29, EINGABE = 'input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, select';
const WORT = ['null', 'einer', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const vor = n => (n < 2 ? 'vor einer Woche' : n < 13 ? `vor ${WORT[n]} Wochen` : n < 40 ? `vor ${WORT[Math.min(12, Math.round(n / 4))]} Monaten` : n < 72 ? 'vor einem Jahr' : `vor ${WORT[Math.min(12, Math.round(n / 48))]} Jahren`);
const rufname = F => F.wer.kurz || F.wer.n.replace(/^(Der|Die|Das|Eine?) /, '').replace(/ (mit|des|vom|von|ohne) .*$/, ''); // passt neben das Siegel
const wort = (F, L) => (typeof F.txt === 'function' ? F.txt(L) : F.txt), gross = s => s.charAt(0).toUpperCase() + s.slice(1), ist = (F, e, m) => (F.wer.mz ? m : e);

// ---------- Siegel aus Wachs ----------
const KLECKS = (() => { let s = ''; for (let i = 0; i < 60; i++) { const a = i / 60 * 2 * Math.PI, r = 25.4 + 1.3 * Math.sin(3 * a + 0.6) + 1 * Math.sin(5 * a + 2.1) + 0.55 * Math.sin(9 * a); s += (i ? 'L' : 'M') + (32 + Math.cos(a) * r).toFixed(1) + ' ' + (32 + Math.sin(a) * r).toFixed(1); } return s + 'Z'; })();
const WACHS = `<svg class="aud-wx" viewBox="0 0 64 64" aria-hidden="true">
  <path d="${KLECKS}" fill="var(--wa)" stroke="var(--wt)" stroke-width="3.4" paint-order="stroke" stroke-linejoin="round"/>
  <path d="M9 33Q10 10 34 8Q16 12 12 32Z" fill="var(--wh)" opacity=".85"/>
  <circle cx="32" cy="32" r="21.4" fill="none" stroke="var(--wh)" stroke-width="2.1" stroke-dasharray=".1 5.5" stroke-linecap="round"/>
  <circle cx="32" cy="32" r="18.5" stroke="var(--wt)" stroke-width="1.8" fill="var(--wd)"/>
  <path d="M47.5 40Q41 52.3 28.5 49.8M21 47L24 48.6" fill="none" stroke="var(--wh)" stroke-width="1.6" stroke-linecap="round" opacity=".8"/>
</svg>`;
const TOENE = { rot: '#b8432c', schwarz: '#5b544c', kalt: '#8a5340' };
const siegel = (bild, wachs = 'rot', gr = 19) => WACHS + `<span class="aud-we">${ic(bild, gr, TOENE[wachs])}</span>`;
// Porträt, wo eines passt, sonst das Standeszeichen am Nagel
const gesicht = (F, gr) => (F.wer.bild ? h('.bildnis.aud-b', { html: rem(portrait(F.wer.bild, 'neutral', { size: gr })) }) : h('.bildnis.aud-b', h('.aud-w', { html: '<svg class="aud-na" viewBox="0 0 40 20" aria-hidden="true"><path d="M6 20Q16 12 20 5Q24 12 34 20" fill="none" stroke="#422819" stroke-width="3"/><path d="M6 19Q16 11 20 4Q24 11 34 19" fill="none" stroke="#d8ad73" stroke-width=".92"/><circle cx="20" cy="5" r="3.5" fill="#9694a0" stroke="#422819" stroke-width="1.4"/><circle cx="19" cy="4" r="1.4" fill="#fff8e4"/></svg>' + rem(arms(F.wer.schild, { size: Math.round(gr * 0.7) })) })));
const schildchen = (F, gr) => h('span.aud-sk', { html: F.wer.bild ? rem(portrait(F.wer.bild, 'neutral', { size: gr, crop: 'kopf' })) : rem(arms(F.wer.schild, { size: Math.round(gr * 0.84) })) });

// ---------- Kosten und Ertrag als kleine Posten ----------
const V = BAL.VIRTUES, tugend = (p, k) => [kopf(V[k].n), h('p', V[k].d), zeile('Im Augenblick', z0(p.virt[k])), fuss('Aus den fünf Tugenden wächst jede Woche Ehre.')];
export function posten(H, q) { // q aus rechne(): { k, n, … }
  const n = q.n, gut = n > 0, M = (b, zahl, wort, tip, plus = gut) => h('span.aud-c' + (plus ? '.plus' : '.minus'), { tip }, I(b, 18), zahl && h('b.zahl', zahl), wort && h('small', wort)), p = H.p;
  if (V[q.k]) return M(q.k, vz(n, z0), V[q.k].n, () => tugend(p, q.k));
  switch (q.k) {
    case 'gold': case 'honour': return M(q.k, vz(n, z0), null, () => [kopf(K.ware(q.k)), zeile('Vorhanden', z0(Math.floor(q.k === 'gold' ? p.gold : p.honour)))]);
    case 'speise': return M('nahrung', vz(n, z0), 'Speisen', () => [kopf('Speisen'), h('p', 'Quer durch den Kornspeicher, von allem etwas.'), zeile('Vorhanden', z0(K.summe(p, K.FOODS)))]);
    case 'pop': return M(gut ? 'laune4' : 'laune1', vz(n), wochen(q.wk), () => [kopf('Stimmung im Volk'), h('p', h('b', q.name)), zeile('Jede Woche', vz(n)), zeile('Dauer', wochen(q.wk))]);
    case 'leute': return M('leute', vz(n, z0), Math.abs(n) === 1 ? 'Einwohner' : 'Leute', () => [kopf(gut ? 'Neue Einwohner' : 'Weniger Einwohner'), zeile('Betten belegt', `${p.people} von ${K.homes(H.w, p)}`)]);
    case 'eng': return M('crowd', null, `${n} ohne Bett`, () => [kopf('Wohnungsnot'), h('p', 'Mehr Menschen als Betten drücken die Stimmung, bis neue Wohnhäuser stehen.')], false);
    case 'knechte': return M(q.u, vz(n, z0), n > 1 ? UNITS[q.u].pl : UNITS[q.u].n, () => [kopf(UNITS[q.u].n), h('p', UNITS[q.u].d)]);
    case 'abgabe': return M('tax', null, K.abgabeName(q.auf), () => [kopf('Abgaben'), zeile('Bisher', K.abgabeName(p.tax)), zeile('Danach', K.abgabeName(q.auf))], n < 0);
    case 'ration': return M('ration', null, K.rationName(q.auf), () => [kopf('Rationen'), zeile('Bisher', K.rationName(p.ration)), zeile('Danach', K.rationName(q.auf))]);
    case 'heilt': return M('b:healer', null, n === 1 ? 'heilt einen Kranken' : `heilt ${n} Kranke`); case 'krank': return M('sick', vz(n, z0), 'Kranke', null, false);
    case 'segen': return M('faith', null, `${n} Leute gesegnet`); case 'flickt': return M('reparieren', null, 'alle Schäden geflickt', () => [kopf('Reparieren'), h('p', n === 1 ? 'Eine Stelle an Mauern und Häusern.' : `${z0(n)} Stellen an Mauern und Häusern.`)]);
    case 'ratten': return M('rats', vz(n, z0), 'Ratten', null, true); case 'unrat': return M('waste', vz(n, z0), 'Unrathaufen', null, true); case 'loescht': return M('feuer', null, 'Brand gelöscht');
    case 'gefallen': return M(GEFALLEN[q.id].bild, null, gut ? `${GEFALLEN[q.id].n} schuldet dir etwas` : 'Gefallen eingelöst', () => [kopf(gut ? 'Ein Gefallen bleibt offen' : 'Ein Gefallen wird eingelöst'), h('p', GEFALLEN[q.id].d)], true);
    case 'zeigt': return M(q.bild, null, q.txt, q.tip && (() => [kopf(gross(q.txt)), h('p', q.tip)]), q.gut !== 0);
    case 'raub': return M(q.u, z0(n), n > 1 ? UNITS[q.u].pl : UNITS[q.u].n, null, false); case 'dieb': return M('crime', null, 'ein Dieb im Dorf', null, false); case 'ereignis': return null;
    default: return M(q.k, vz(n, z0), q.voll ? 'Lager voll' : null, () => [kopf(GOODS[q.k].n), zeile('Vorrat', z0(Math.floor(p.goods[q.k]))), q.voll && h('p', `${q.voll} weitere passen nicht mehr ins Lager.`)]);
  }
}
const reihe = (H, L) => L.map(q => posten(H, q)).filter(Boolean);
// Dieselben Posten in Worten, wo kein Platz für Bilder ist (Zwischenszenen)
const inWorten = q => (q.k === 'zeigt' ? q.txt : q.k === 'eng' ? `${q.n} ohne Bett` : q.k === 'pop' ? `${vz(q.n)} Stimmung` : q.k === 'gefallen' || q.k === 'ereignis' ? null : `${vz(q.n, z0)} ${V[q.k]?.n || { gold: 'Gold', honour: 'Ehre', speise: 'Speisen', leute: 'Leute' }[q.k] || (q.k === 'knechte' ? UNITS[q.u].pl : GOODS[q.k]?.n) || ''}`.trim()), woran = f => `Es ${f.n === 1 ? 'fehlt' : 'fehlen'} ${z0(f.n)} ${f.g === 'speise' ? 'Speisen' : K.ware(f.g)}`;

export class Audienz {
  constructor(H) {
    this.H = H; this.k = null; this.seite = null; this.pingT = 0; this.warten = []; const g = H.game;
    // Siegel und kaltes Siegel sitzen in der Knopfreihe der Minikarte
    this.ruhe = h('button.knopf.bild.klein.kt-k.aud-h', { ui: 'audienz:buch', hidden: true, click: () => (this.seite ? this.zu() : this.auf('hof')), 'aria-label': 'Hofbuch', tip: () => [kopf('Hofbuch', this.vergeben() ? {} : { taste: taste('KeyO') }), h('p', this.neues ? 'Etwas von früher hat ein Nachspiel.' : 'Was du entschieden hast, wer dir etwas schuldet und was noch nachkommt.')] }, h('span.aud-sg.kalt', { html: siegel('book', 'kalt', 14) }), this.punkt = h('i.aud-pt', { hidden: true }));
    this.bogen = h('span.aud-rd', { html: `<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29"/><circle cx="32" cy="32" r="29" stroke-dasharray="${U.toFixed(1)}"/></svg>` }); this.rand = this.bogen.querySelector('circle:last-child'); this.wachs = h('span.aud-sg'); this.name = h('b'); this.wie = h('span');
    this.siegel = h('button.aud-s', { ui: 'audienz', hidden: true, click: () => (this.seite === 'bitte' && !this.vonSelbst ? this.zu() : this.hin()), tip: () => this.tipSiegel() }, h('span.aud-sr', this.bogen, this.wachs), h('span.aud-l', this.name, this.wie)); (H.karte.el.querySelector('.kt-l') || H.el).append(this.ruhe, this.siegel);
    this.weiser = h('i.aud-mk'); // wandert auf der Minikarte mit
    // Karte mit zwei Blättern
    this.tab = [['bitte', 'Audienz', 'voice'], ['hof', 'Hofbuch', 'book']].map(([s, n, b]) => h('button', { ui: 'audienz:' + s, role: 'tab', 'aria-selected': 'false', click: () => this.auf(s) }, I(b, 20), h('span', n))); this.in = h('.aud-i');
    this.karte = h('section.aud-k', { hidden: true, tabindex: '-1', role: 'dialog', 'aria-label': 'Audienz' }, h('.bu-b', { role: 'tablist' }, this.tab, h('button.bu-x', { click: () => this.zu(), 'aria-label': 'Schließen', tip: () => [kopf('Schließen', { taste: 'Esc' })], html: ic('zu', 16) })), h('.bu-p', this.in));
    this.zettel = h('section.aud-n.pergament', { hidden: true, role: 'status', 'aria-label': 'Nachspiel' }); this.zettel.addEventListener('pointerenter', () => { this.halt = true; }); this.zettel.addEventListener('pointerleave', () => { this.halt = false; this.bis = Math.max(this.bis, jetzt() + 3000); });
    this.el = h('.aud', this.zettel, this.karte); H.el.append(this.el); g.on('sel', s => { const u = s?.units.length === 1 && H.w?.unit(s.units[0]); if (u?.u === 'guest' && u.pl === g.me) { g.clearSel(); if (this.k && (u.id === this.k.uid || this.k.mit.includes(u.id))) this.auf('bitte'); } });
    g.on('end', () => this.schluss()); g.on('quit', () => this.schluss()); g.on('start', e => { this.geladen = !!e?.loaded; }); g.on('mode', () => queueMicrotask(() => { if (this.seite) this.platz(); })); /* die Befehlszeile hebt die Karte, dann zählt der Platz neu */ this.eng(); if (H.sturm?.el && globalThis.MutationObserver) new MutationObserver(() => this.eng()).observe(H.sturm.el, { attributes: true, attributeFilter: ['hidden'] }); /* im selben Bild ausweichen, in dem die Sturmlage auftaucht */
    addEventListener('keydown', e => this.tasten(e), true); addEventListener('resize', () => { this.eng(); if (this.seite) this.platz(); });
    queueMicrotask(() => H.takt?.push({ t: this, ms: 300, n: 0 })); // der Takt der Oberfläche entsteht erst nach diesem Teil: hinten anstellen, dann kommt je Bild weiter höchstens ein Teil dran
  }
  // Dieselbe Frage im Bild einer Zwischenszene: { id, wer (CAST), txt, wahl: [{ i, txt, posten: [Text], fehlt: Text }] } oder null, wenn gerade niemand fragt
  get entscheider() {
    return this._e ||= { offen: (w, id) => { const k = w?.pl[this.H.me]?.aud?.akt, F = k && FAELLE[k.id]; if (!F || !k.st || (id && id !== k.id)) return null; const p = w.pl[this.H.me]; return { id: k.id, wer: F.wer.bild || '', txt: wort(F, lage(w, p, k)), wahl: antworten(w, p).map(q => ({ i: q.i, txt: q.W.txt, posten: [...q.L.map(inWorten).filter(Boolean), ...(q.W.saat || q.W.nach ? ['hat ein Nachspiel'] : [])], fehlt: q.fehlt && woran(q.fehlt) })) }; }, befehl: (id, i) => ({ t: 'audienz', id: this.H.p?.aud?.akt?.uid, wahl: i }) };
  }
  neu() { this.returnView = null; const E = (this.H.game.szenen || globalThis.szenen)?.entscheider; if (E && !E.includes(this.entscheider)) E.push(this.entscheider); this.selbst = 0; this.k = null; this.uid = 0; this.zu(true); this.warten = []; zeig(this.zettel, false); this.zettelAn = null; this.neues = 0; const a = this.H.p?.aud; this.postT = a?.post.at(-1)?.t ?? -1; this.gemahnt = !!a?.akt?.st && a.akt.bis - this.H.w.t <= TAKT.mahnt; if (a?.akt) this.begruesst = a.akt.uid; this.tick(); }

  // ---------- Takt ----------
  tick(n = jetzt()) {
    const { H } = this, { w, p, game } = H; if (!w || !p) return; const a = p.aud, k = (!w.over && a?.akt) || null, F = k && FAELLE[k.id]; if ((k?.uid || 0) !== this.uid) this.wechsel(a, k); this.k = k; zeig(this.ruhe, !k && !!((p.keep && aktiv(w)) || a?.log.length)); zeig(this.siegel, !!F); if (!F && this.weiser.isConnected) this.weiser.remove();
    if (F) {
      const u = w.unit(k.uid), rest = k.bis - w.t, eilt = k.st && rest <= TAKT.mahnt && !k.duck; txt(this.name, rufname(F)); txt(this.wie, k.duck ? 'in Deckung' : !k.st ? 'auf dem Weg' : eilt ? ist(F, 'will gehen', 'wollen gehen') : ist(F, 'wartet', 'warten')); male(this.wachs, k.id, () => siegel(F.siegel, F.wachs)); cls(this.wachs, 'schwarz', F.wachs === 'schwarz');
      cls(this.siegel, 'eilt', eilt); cls(this.siegel, 'kommt', !k.st); cls(this.siegel, 'da', !!k.st); att(this.siegel, 'aria-label', `Audienz: ${F.wer.n}`); att(this.rand, 'stroke-dashoffset', (U * (k.st ? 1 - kl(rest / (k.bis - k.da || 1), 0, 1) : 0)).toFixed(1));
      if (k.st && !this.war) { this.war = 1; H.karte.ring?.(k.hin[0][0], k.hin[0][1], 1); if (this.seite === 'bitte') this.mal(); } if (F.ruf && k.st && this.selbst !== k.uid) { if (this.seite === 'bitte') this.selbst = k.uid; else if (!k.duck && !this.seite && !game.paused && !game.mode && !H.bau.scharf && !H.offenesFenster && !H.buch.offen) { this.selbst = k.uid; if (k.vorort) this.hin(); else { this.auf('bitte'); this.vonSelbst = true; } } } /* Siegel und O führen dann erst hin und schließen beim zweiten Mal */ if (eilt && !this.gemahnt) { this.gemahnt = true; H.meld.toast({ txt: `${F.wer.n} ${ist(F, 'tritt', 'treten')} von einem Fuß auf den anderen.`, lvl: 1 }); game.play('bell_small', { vol: 0.5 }); }
      if (u) { if (!this.weiser.isConnected) H.karte.al?.append(this.weiser); sty(this.weiser, 'left', (u.x / w.N * 100).toFixed(1) + '%'); sty(this.weiser, 'top', (u.z / w.N * 100).toFixed(1) + '%'); }
      if (u && k.st && !k.duck && n - this.pingT > 1450) { this.pingT = n; game.stage?.over?.ping?.('warn', u.x, u.z, eilt ? '#ff5a34' : '#ffcf4a', 1.55, { size: 24 }); }
      if (u && !k.st && n - this.pingT > 2700 && this.folge(u)) this.pingT = n; // zählt erst, wenn die Marke wirklich steht: Kommt die Kamera gerade an, ist sie sofort da
    }
    this.eng(); if (this.geladen) { this.geladen = false; if (k?.st && !this.seite) this.auf('bitte'); }
    if (this.returnView && !game.paused) this.restoreView();
    this.nachspiel(a, n); if (this.seite) { zeig(this.tab[0], !!k || !!this.dank); if (this.dank && !game.paused && n > this.dank.bis) this.zu(true); else this.frisch(); this.platz(); } cls(H.el, 'aud-da', !!this.seite || !!this.zettelAn);
  }
  // Jemand kommt oder ist gegangen
  wechsel(a, k) {
    const { H } = this, war = this.k && FAELLE[this.k.id]; this.uid = k?.uid || 0; this.war = k?.st || 0; if (k) { this.gemahnt = k.st && k.bis - H.w.t <= TAKT.mahnt; if (this.dank) this.zu(true); if (this.begruesst !== k.uid) { this.begruesst = k.uid; H.game.play('letter'); H.karte.ring?.(k.her[0], k.her[1], 1); if (!a.log.length && !k.vorort && !k.st) H.meld.toast({ txt: 'Jemand ist auf dem Weg zu dir und will etwas. Das Siegel über der Karte führt dich hin.', lvl: 1 }); } if (this.seite === 'bitte') { this.k = k; this.mal(); } return; }
    if (!war || this.dank) return; const l = a?.log.at(-1); if (l && l[1] === this.k.id && l[2] < 0 && !war.ruf) H.meld.toast({ txt: `${war.wer.n} ${ist(war, 'ist', 'sind')} wieder gegangen. So etwas spricht sich herum.`, lvl: 2 }); if (this.seite === 'bitte') this.zu(true);
  }

  // ---------- Karte auf und zu ----------
  auf(s) { const { H } = this; if (!H.w || (s === 'bitte' && !H.p.aud?.akt)) return; if (!this.seite) this.vorBuch = H.buch.offen; this.dank = null; this.seite = s; this.k = H.p.aud?.akt || null; if (s === 'hof') this.neues = 0; this.mal(); zeig(this.zettel, false); this.zettelAn = null; if (this.karte.hidden) { zeig(this.karte, true); this.karte.classList.remove('neu'); void this.karte.offsetWidth; this.karte.classList.add('neu'); } cls(H.el, 'aud-da', true); this.platz(); H.game.play('page'); H.hinweis.hide(); }
  zu(still) { if (!this.seite) return; this.seite = null; this.vonSelbst = false; this.dank = null; zeig(this.karte, false); this.in.replaceChildren(); cls(this.H.el, 'aud-da', !!this.zettelAn); if (!still) this.H.game.play('click'); }
  // Kamera zum Besuch, so dass er neben der Karte steht; wer noch läuft, wird begleitet, bis man selbst schiebt
  hin() { this.tick(); if (!this.k) return; if (this.seite !== 'bitte') this.auf('bitte'); this.vonSelbst = false; const { H } = this, { w, game } = H, k = this.k, u = k && w.unit(k.uid); if (!u) return; const dist = kl(game.view.dist, 18, 27), q = this.neben(u, dist), R = game.stage?.rig; game.focus(q.x, q.z, { dist, secs: 0.9 }); clearTimeout(this.ft); if (!k.st && R?.follow) this.ft = setTimeout(() => { const v = game.view, z = this.neben(u, dist); if (H.w === w && this.seite && Math.hypot(v.x - z.x, v.z - z.z) < 7) R.follow(() => { const j = w.unit(k.uid); return j && H.p?.aud?.akt === k && !k.st && this.seite ? this.neben(j, dist) : null; }); }, 950); }
  neben(u, dist) { // Blickpunkt, bei dem u in der Mitte der freien Fläche steht. Rechts im Bild = (−cos, sin), nach oben im Bild = (sin, cos)
    const { game } = this.H, c = game.stage?.camera, v = game.view, r = this.karte.getBoundingClientRect(), links = r.width && r.left < innerWidth * 0.3, hoch = 2 * dist * Math.tan((c?.fov || 36) * Math.PI / 360), a = (links ? r.right / innerWidth / 2 : 0) * hoch * (c?.aspect || innerWidth / innerHeight), b = 0.07 * hoch / Math.max(0.5, Math.sin(v.pitch || 0.8)), s = Math.sin(v.yaw), q = Math.cos(v.yaw); return { x: u.x + q * a - s * b, z: u.z - s * a - q * b };
  }
  // Karte links über der Minikarte; träfe sie dort die Auftragsliste, rückt sie daneben. --aud = rechter Rand, danach richten sich die Untertitel
  platz() { const { H } = this, Z = H.ziele.el, e = this.zettelAn ? this.zettel : this.karte, r = e.getBoundingClientRect(); if (!r.height) return; if (e === this.karte) cls(e, 'daneben', !H.buch.offen && !Z.hidden && ((!!this.dank && !!e._cdaneben) || r.top - (e._cdaneben ? r.width * 0.07 : 0) < Z.getBoundingClientRect().bottom + 4)); /* daneben sitzt sie 2,4 rem tiefer, das zählt nicht mit, sonst spränge sie hin und her. Auch die kürzere Antwort bleibt, wo die Frage war */ sty(H.el, '--aud', Math.round(e.getBoundingClientRect().right) + 'px'); }

  // ---------- Blatt 1: die Bitte ----------
  mal() { this.tab.forEach((b, i) => att(b, 'aria-selected', (i ? 'hof' : 'bitte') === this.seite ? 'true' : 'false')); zeig(this.tab[0], !!this.k || !!this.dank); this.A = null; this.in.dataset.blatt = this.seite; if (this.seite === 'hof') this.hofbuch(); else if (this.dank) this.antwort(); else this.bitte(); att(this.karte, 'aria-label', this.seite === 'hof' ? 'Hofbuch' : 'Audienz'); }
  kopfteil(F, unter, ...rest) { const g = gesicht(F, 104), k = !this.dank && this.k; if (k && this.H.w.unit(k.uid)) { g.classList.add('aud-hin'); g.addEventListener('click', () => this.hin()); } return h('.aud-o', g, h('.aud-t', h('h3', F.wer.n), unter && h('.aud-u', unter), rest)); }
  bitte() {
    const { H } = this, { w, p } = H, k = this.k, F = FAELLE[k.id], L = lage(w, p, k); this.st = k.st; const frist = h('span.zahl');
    if (!k.st) { this.weg = h('i.lin', h('i')); this.weit = Math.hypot(k.her[0] - k.hin[0][0], k.her[1] - k.hin[0][1]) || 1; this.in.replaceChildren(this.kopfteil(F, 'auf dem Weg zu dir', h('p.aud-p.aud-bl', F.blick)), h('.aud-wg', I('weiter', 16), this.weg, I('krone', 18)), h('p.aud-f.leise', 'Antworten kannst du, sobald der Besuch vor der Tür steht.')); this.frisch(); return; }
    const v = L.v && FAELLE[L.v.fall], alt = k.brief ? h('span', 'kommt als Brief, der Weg zu dir war versperrt') : v && h('span', `Nachspiel: ${v.wahl[L.v.wahl]?.kurz || 'stehen gelassen'}, ${vor(L.v.wochen)}`); this.A = h('.aud-al', { role: 'group', 'aria-label': 'Antworten' }); this.frist = frist; const S = stummVon(F), W = F.stumm?.wie !== undefined && F.wahl[F.stumm.wie];
    this.in.replaceChildren(this.kopfteil(F, alt, h('p.aud-p', wort(F, L))), this.A, h('.aud-f', h('span.leise', I('sanduhr', 16), frist), !S ? F.wahl.length > 1 && h('span.leise.aud-st', W ? `Ohne Antwort: ${W.kurz}` : 'Ohne Antwort bleibt alles beim Alten') : h('span.leise.aud-st', { tip: () => [kopf('Keine Antwort ist auch eine'), h('p', `„${S.pop[2]}“ drückt die Stimmung ${wochen(S.pop[1])} lang.`), F.stumm?.saat && h('p', 'Und es hätte ein Nachspiel.')] }, 'Ohne Antwort', reihe(H, [{ k: 'pop', n: S.pop[0], wk: S.pop[1], name: S.pop[2] }, { k: 'zuht', n: S.zuht }]).map(e => { e.querySelector('small')?.remove(); return e; }), F.stumm?.saat && I('sanduhr', 14)))); this.frisch();
  }
  frisch() { // Zahlen auf der offenen Karte
    const { w, p } = this.H, k = this.k; if (this.seite === 'hof') { const a = p.aud, key = `${a?.log.length}|${a?.log.at(-1)?.[0]}|${a?.post.length}|${a?.saat.length}|${a?.gef.length}|${Math.floor(w.t / BAL.WEEK)}`; if (key !== this.hk) this.hofbuch(); return; } if (this.dank || !k) return; if (k.st !== this.st) return this.mal();
    if (!k.st) { const u = w.unit(k.uid); if (u) sty(this.weg, '--w', kl(1 - Math.hypot(u.x - k.hin[0][0], u.z - k.hin[0][1]) / this.weit, 0.03, 1).toFixed(3)); return; }
    const n = (k.bis - w.t) / BAL.WEEK, F = FAELLE[k.id]; txt(this.frist, k.duck ? 'Solange gekämpft wird, läuft keine Frist' : n >= 1 ? `${ist(F, 'wartet', 'warten')} noch ${wochen(n)}` : `${ist(F, 'geht', 'gehen')} in ${Math.max(1, Math.ceil((k.bis - w.t) / BAL.TPS))} s`);
    const L = antworten(w, p), key = L.map(q => q.i + ':' + q.L.map(e => e.k + e.n + (e.voll || '') + (e.txt || '')).join() + (q.fehlt ? '!' + q.fehlt.g + q.fehlt.n : '')).join('|'); if (key === this.ak) { if (this.A.childElementCount) return; } this.ak = key; const f = this.A.contains(document.activeElement) ? [...this.A.children].indexOf(document.activeElement) : -1;
    this.A.replaceChildren(...L.map(q => h('button.aud-a', { ui: 'audienz:' + q.i, click: () => this.waehle(q.i), 'aria-disabled': q.fehlt ? 'true' : null }, h('span.aud-q', q.W.txt), h('span.aud-cs', reihe(this.H, q.L), q.fehlt && h('span.aud-c.minus.aud-fe', I('fehlt', 16), h('b', woran(q.fehlt))), (q.W.saat || q.W.nach) && h('span.aud-ns', { tip: () => [kopf('Etwas kommt nach'), h('p', q.W.nach ? 'Diese Antwort hat ein Nachspiel, aber nicht mehr in diesem Auftrag. Das Firngau vergisst wenig.' : 'Diese Antwort hat ein Nachspiel. In ein paar Wochen hörst du davon.')] }, I('sanduhr', 16), 'Nachspiel'))))); if (f >= 0) this.A.children[f]?.focus({ focusVisible: true });
  }
  waehle(i) { const { game, w } = this.H, k = this.k; if (!k) return; const F = FAELLE[k.id], W = F.wahl[i], u = w.unit(k.uid), r = game.cmd({ t: 'audienz', id: k.uid, wahl: i }); if (!r.ok) { this.ak = ''; return; } this.uid = 0; this.k = null; this.dank = { F, W, L: r.posten || [], bis: jetzt() + 3600 + W.dann.length * 55 }; const mit = this.karte.contains(document.activeElement); this.mal(); this.platz(); if (mit) this.fokus(); if (W.sieh && u) this.visit(u, W);
  }

  visit(unit, choice) {
    const { game, w } = this.H, rig = game.stage?.rig;
    const { x, z, dist, yaw } = game.view, target = this.neben(unit, choice.sieh);
    clearTimeout(this.ft);
    game.focus(target.x, target.z, { dist: choice.sieh, secs: 0.9 });
    this.returnView = rig && choice.returnTicks ? { w, rig, moveId: rig.moveId, tick: w.t + choice.returnTicks, x, z, dist, yaw } : null;
  }

  restoreView() {
    const { game, w } = this.H, view = this.returnView;
    if (w !== view.w || w.over || game.stage?.rig !== view.rig || view.rig.moveId !== view.moveId) {
      this.returnView = null;
      return;
    }
    if (w.t < view.tick || view.rig.ride || game.gast) return;
    this.returnView = null;
    game.focus(view.x, view.z, { dist: view.dist, yaw: view.yaw, secs: 1 });
  }
  antwort() { const { F, W, L } = this.dank, H = this.H, gut = h('button.knopf.klein', { click: () => this.zu(), ui: 'audienz:gut' }, 'Gut'); this.in.replaceChildren(this.kopfteil(F, null, h('p.aud-zi', `„${W.txt}“`), h('p.aud-p', W.dann)), h('.aud-f', h('span.aud-cs', reihe(H, L)), (W.saat || W.nach) && h('span.aud-ns', I('sanduhr', 16), 'Davon hörst du noch'), gut)); this.in.onpointerenter = () => { if (this.dank) this.dank.bis = 1e12; }; this.in.onpointerleave = () => { if (this.dank) this.dank.bis = jetzt() + 2500; }; }

  // ---------- Blatt 2: das Hofbuch ----------
  hofbuch() {
    const { H } = this, { w, p } = H, a = { log: [], post: [], saat: [], gef: [], ...p.aud }, r = rufVon(p), R = RUF[r.art];
    this.hk = `${a.log.length}|${a.log.at(-1)?.[0]}|${a.post.length}|${a.saat.length}|${a.gef.length}|${Math.floor(w.t / BAL.WEEK)}`;
    const toene = Object.entries(r.zahl).filter(([, n]) => n);
    // Beim Wochenwechsel und bei neuer Post dieselbe Geschichte offen lassen. Mit dem Blatt verschwindet auch der Lesestand.
    const alt = this.in.querySelector('.aud-hb'), lesen = alt?.lesen || {};
    const fokus = this.in.contains(document.activeElement) && document.activeElement.dataset.ui;
    const Z = hofgeschichten(a, w.t).map(e => eintrag(H, e, lesen));
    const G = a.gef.map(([id]) => GEFALLEN[id] && h('li.aud-g', I(GEFALLEN[id].bild, 22), h('span', h('b', GEFALLEN[id].n), h('span.leise', GEFALLEN[id].d)))).filter(Boolean), wann = s => { const n = (s.t - w.t) / BAL.WEEK; return s.f || n < 3 ? 'bald' : n < 9 ? 'in ein paar Wochen' : 'das dauert noch'; }, N = a.saat.slice().sort((x, y) => x.t - y.t).map(s => SAAT[s.id] && h('li.aud-g', I('sanduhr', 18), h('span', h('span', SAAT[s.id].n), h('small.leise', gross(wann(s)))))).filter(Boolean);
    const rollen = () => [...this.in.querySelectorAll('.rollen:not([hidden])')];
    const oben = rollen().map(e => e.scrollTop), anfang = alt ? this.in.scrollTop : 0;
    const ruf = h('.aud-ruf.rollen', h('.aud-rk', h('h3', R.n), h('.aud-tg', Object.keys(V).map(k => h('span', { tip: () => tugend(p, k) }, I(k, 20), h('b.zahl', z0(p.virt[k])))))), h('p.leise', R.d), toene.length ? h('.aud-tb', { role: 'img', 'aria-label': toene.map(([t, n]) => `${n} mal ${TON[t]}`).join(', ') }, toene.map(([t, n]) => h('span', { 'data-ton': t, style: { '--n': n } }, h('b.zahl', n), ' ' + TON[t]))) : null);
    const blatt = h('.aud-hb.rollen',
      h('.aud-hl', h('.unterzeile', 'Entschieden'), Z.length ? h('ol.aud-li.rollen', Z) : h('p.leise', 'Noch hat niemand vor deiner Tür gestanden. Das kommt.')),
      h('.aud-hr.rollen', h('.unterzeile', 'Offene Gefallen'), G.length ? h('ul.aud-li', G) : h('p.leise', 'Niemand schuldet dir etwas.'), h('.unterzeile', 'Was noch nachkommt'), N.length ? h('ul.aud-li', N) : h('p.leise', 'Im Augenblick nichts, von dem du weißt.')));
    blatt.lesen = lesen;
    this.in.replaceChildren(ruf, blatt);
    if (alt) this.in.scrollTop = anfang;
    else queueMicrotask(() => { if (blatt.isConnected) this.in.scrollTop = 0; }); // erst nach dem Einblenden
    rollen().forEach((e, i) => { e.scrollTop = oben[i] || 0; });
    if (fokus) {
      const knopf = [...blatt.querySelectorAll('button')].find(b => b.dataset.ui === fokus);
      (knopf || this.karte).focus({ preventScroll: true });
    }
  }

  // ---------- Zettel: ein Nachspiel ist eingetroffen ----------
  nachspiel(a, n) {
    const { H } = this; for (const e of a?.post || []) if (e.t > this.postT) { this.postT = e.t; if (SAAT[e.s]?.los[e.j]?.txt) { this.warten.push(e); if (this.seite !== 'hof') this.neues++; } } zeig(this.punkt, this.neues > 0);
    if (this.zettelAn) { if (H.game.paused || H.offenesFenster || H.buch.offen) this.bis = Math.max(this.bis, n + 4000); else if (!this.halt && n > this.bis) this.zettelWeg(); return; } if (!this.warten.length || this.seite || H.offenesFenster || H.buch.offen || (H.sturm?.offen && H.sturm.akt !== 7)) return; const e = this.warten.shift(), l = SAAT[e.s].los[e.j], F = FAELLE[e.v?.[1]], q = F?.wahl[e.v[2]]; this.zettelAn = e; this.bis = n + 7000 + l.txt.length * 62;
    this.zettel.replaceChildren(h('button.aud-nk', { click: () => { H.game.focus(e.x, e.z, { secs: 0.8 }); this.zettelWeg(); }, 'aria-label': 'Hinspringen' }, h('span.aud-nb', I(l.bild, 40)), h('span.aud-nt', h('b.aud-nh', gross(l.kurz)), F && h('small.leise', `${F.wer.n}, ${vor(Math.max(1, Math.round((H.w.t - e.v[0]) / BAL.WEEK)))}: ${q ? q.kurz : 'stehen gelassen'}`), h('span.aud-nx', l.txt), h('span.aud-cs', reihe(H, e.L)))), h('button.m-x', { click: () => this.zettelWeg(), 'aria-label': 'Zettel schließen', html: ic('zu', 12) })); zeig(this.zettel, true); this.zettel.classList.remove('neu'); void this.zettel.offsetWidth; this.zettel.classList.add('neu'); this.platz(); this.neues = Math.max(0, this.neues - 1); H.game.play('letter');
  }
  zettelWeg() { this.zettelAn = null; this.halt = false; zeig(this.zettel, false); cls(this.H.el, 'aud-da', !!this.seite); }
  // Schmal nach rechts wie neben dem Herrschaftsbuch: in Fenstern unter 1280 Punkten und während einer Belagerung, denn dann steht links die Sturmlage
  eng() {
    const eng = innerWidth < 1280 || !!this.H.sturm?.offen, schmal = eng || this.H.buch.offen;
    cls(this.H.el, 'aud-eng', eng);
    if (this.seite === 'hof' && this.hofSchmal !== schmal) {
      // Erst nachdem das HUD die Schriftgröße für das neue Fenster gesetzt hat.
      requestAnimationFrame(() => this.in.querySelector('.aud-z[aria-expanded="true"]')?.scrollIntoView({ block: schmal ? 'start' : 'nearest' }));
    }
    this.hofSchmal = schmal;
  }
  // Partie entschieden oder verlassen: Karte, Zettel und Siegel verschwinden sofort, der Besuch selbst geht in der Simulation heim
  schluss() { this.returnView = null; this.geladen = false; this.warten = []; this.zu(true); this.zettelWeg(); zeig(this.siegel, false); this.weiser.remove(); cls(this.H.el, 'aud-da', false); }
  // Unterwegs läuft eine kleine Marke über der Figur mit, sonst fände man sie nachts, im Nebel und unter Bäumen nicht. Die Bühne kennt die gezeichnete Stelle, die Marke fragt sie bei jedem Bild danach. false = die Figur ist gerade nicht im Bild, dann gibt es nichts zu zeigen
  folge(u) { const S = this.H.game.stage, m = S?.mem?.get?.(u.id), O = S?.over; if (m?.x === undefined || S.time - m.t > 0.4 || !O?.ping) return false; O.ping('eye', m.x, m.z, '#f8d587', 2.3, { size: 22, r: 0.52 }); const q = O.pings?.at(-1); if (q) Object.defineProperties(q, { x: { get: () => m.x }, z: { get: () => m.z } }); return true; }

  tipSiegel() { const k = this.k, F = k && FAELLE[k.id]; if (!F) return null; const n = (k.bis - this.H.w.t) / BAL.WEEK; return [kopf(F.wer.n, this.vergeben() ? {} : { taste: taste('KeyO') }), h('p', k.st ? ist(F, 'Steht vor deiner Tür und will etwas von dir.', 'Stehen vor deiner Tür und wollen etwas von dir.') : F.blick), k.st ? zeile('Geduld', k.duck ? 'steht still' : n >= 1 ? 'noch ' + wochen(n) : 'fast am Ende') : null, fuss('Anklicken: hingehen und zuhören.')]; }

  // ---------- Tasten ----------
  // O heißt für ein gewähltes Fähnlein „Stürmen“ und für ein Heer ohne Burg „Sammeln“ (hud.js): Das geht vor, solange man nicht in der Karte steht
  vergeben() { const { H } = this; return H.heer.an || (H.game.soldiers.length > 0 && !!H.wahl.el.querySelector('[data-ui="cmd:sturm"]:not([hidden])')); }
  tasten(e) {
    const { H } = this, g = H.game; if (!H.an || !H.w || g.paused || H.offenesFenster || e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.target.closest?.(EINGABE)) return; const c = e.code, z = document.activeElement, drin = this.karte.contains(z), fertig = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (c === 'KeyO' && !e.shiftKey && !H.bau.scharf && (drin || !this.vergeben())) { fertig(); if (e.repeat) return; this.tick(); if (this.k && (this.seite !== 'bitte' || this.vonSelbst)) this.hin(); else if (this.seite) { this.zu(); return; } else if (!this.ruhe.hidden) this.auf('hof'); if (this.seite) this.karte.focus({ preventScroll: true }); return; } // Fokus auf die Karte, nicht auf die erste Antwort: ein Druck zu viel darf nichts entscheiden
    if (!this.seite) return;
    if (drin && e.repeat && /^(Space|(Numpad)?Enter)$/.test(c)) { fertig(); return; }
    if (this.seite === 'hof' && drin && c === 'Escape' && !g.mode) {
      const offen = this.in.querySelector('.aud-z[aria-expanded="true"]');
      if (offen) { fertig(); if (!e.repeat) { offen.click(); offen.focus({ focusVisible: true }); } return; }
    }
    if (c === 'Escape') { if (g.mode || (H.buch.offen && !this.vorBuch && !drin)) return; fertig(); this.zu(); return; } if (c === 'Tab' && !H.bau.scharf && (z === this.karte || !H.el.contains(z))) { fertig(); this.fokus(e.shiftKey); return; }
    if (drin && /^Arrow(Up|Down)$/.test(c)) { fertig(); const B = [...this.in.querySelectorAll('button')], i = B.indexOf(z), ab = c === 'ArrowDown'; B[i < 0 ? (ab ? 0 : B.length - 1) : (i + (ab ? 1 : -1) + B.length) % B.length]?.focus({ focusVisible: true }); }
  }
  fokus(letzte) { const B = [...this.in.querySelectorAll('button:not([aria-disabled=true])')]; (letzte ? B.at(-1) : B[0] || this.tab.find(b => !b.hidden))?.focus({ focusVisible: true }); }
}

// Das Hofbuch liest nur die Abschriften. Die letzten 20 Nachrichten können ihre
// Vorgeschichte noch kennen, wenn diese aus den 30 Entscheidungen gefallen ist.
export function hofgeschichten(a, jetzt) {
  const besuche = new Map();
  function besuch(v) {
    if (!Array.isArray(v)) return;
    const [t, id, i] = v, F = FAELLE[id];
    if (!F?.wer || !Number.isInteger(t) || t > jetzt || !Number.isInteger(i) || (i !== -1 && !F.wahl[i])) return;
    const key = [t, id, i].join(':');
    if (!besuche.has(key)) besuche.set(key, { key, t, F, antwort: F.wahl[i], post: [] });
    return besuche.get(key);
  }
  for (const v of a?.log || []) besuch(v);
  for (const e of a?.post || []) {
    if (!Number.isInteger(e?.t) || e.t < 0 || e.t > jetzt || !Number.isInteger(e.j)) continue;
    const los = SAAT[e.s]?.los?.[e.j];
    if (!los?.txt || e.v?.[0] > e.t) continue;
    const eintrag = besuch(e.v);
    if (eintrag) eintrag.post.push({ e, los });
    else if (!e.v) {
      // Eine alte Nachricht ohne Herkunft darf keine Antwort erfinden.
      const key = 'post:' + e.t;
      besuche.set(key, { key, t: e.t, post: [{ e, los }] });
    }
  }
  const liste = [...besuche.values()];
  for (const b of liste) b.post.sort((a, b) => a.e.t - b.e.t);
  return liste.sort((a, b) => b.t - a.t);
}

function eintrag(H, b, lesen) {
  const { F, key, t, antwort, post } = b, id = 'hof-' + key;
  const wer = F?.wer.n || gross(post[0].los.kurz);
  const name = h('span', h('b', wer, F?.folge && h('small.leise', ' Nachspiel')),
    F && h('span', antwort ? gross(antwort.kurz) : 'Ohne Antwort'),
    F && post.map(({ los }) => h('span.aud-fo', '→ ' + gross(los.kurz))));
  const alter = Math.round((H.w.t - t) / BAL.WEEK);
  const datum = t >= 0 && h('small.leise', { tip: alter > 0 && (() => gross(vor(alter)) + '.') }, H.datum(t));
  const titel = h('button.aud-z', { ui: id, 'aria-expanded': 'false', 'aria-controls': id, click: () => {
    // Das HUD verhindert die übliche Fokussierung bei Mausklicks.
    titel.focus({ preventScroll: true });
    const alt = titel.closest('.aud-hb').querySelector('.aud-z[aria-expanded="true"]');
    if (alt) {
      att(alt, 'aria-expanded', 'false');
      alt.nextElementSibling.replaceChildren();
      alt.nextElementSibling.hidden = true;
      lesen.key = null;
      lesen.blick = null;
    }
    if (alt !== titel) auf();
    const schmal = titel.closest('.aud-eng, .buch-da');
    titel.scrollIntoView({ block: schmal && alt !== titel ? 'start' : 'nearest' });
  } }, F ? schildchen(F, 32) : I(post[0].los.bild, 28), name, datum);
  const blatt = h('.aud-geschichte.rollen', { id, hidden: true, role: 'region', 'aria-label': wer });
  function auf() {
    lesen.key = key;
    att(titel, 'aria-expanded', 'true');
    blatt.hidden = false;
    if (F) {
      blatt.append(h('.aud-wer', schildchen(F, 48), h('div', h('h3', wer), t >= 0 && h('span.leise', H.datum(t)))));
      if (!antwort && typeof F.txt === 'string') blatt.append(h('p', F.txt));
      blatt.append(h('p.aud-wort', antwort ? '„' + antwort.txt + '“' : 'Ohne Antwort geblieben.'));
      if (antwort?.dann) blatt.append(h('p', antwort.dann));
    }
    for (const { e, los } of post) blatt.append(nachricht(H, e, los, lesen));
  }
  if (lesen.key === key) auf();
  return h('li', titel, blatt);
}

// Beim Lesen weder heutige Preise noch die möglichen Erträge des Loses einsetzen.
export function hofbetrag(q) {
  if (!Number.isFinite(q?.n)) return;
  const { k, n } = q;
  const name = V[k]?.n || GOODS[k]?.n || { gold: 'Gold', honour: 'Ehre', speise: 'Speisen', leute: 'Einwohner' }[k];
  if (!name) return;
  const zahl = (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('de-DE', { maximumFractionDigits: 10 });
  return zahl + ' ' + name + (q.voll ? ' (Lager voll)' : '');
}

function nachricht(H, e, los, lesen) {
  const { w, game } = H, { x, z, t } = e;
  const betraege = (Array.isArray(e.L) ? e.L : []).map(q => {
    const wort = hofbetrag(q);
    if (wort) return h('span.aud-betrag' + (q.n > 0 ? '.plus' : q.n < 0 ? '.minus' : ''), I(q.k === 'speise' ? 'nahrung' : q.k, 18), h('b.zahl', wort));
    if (!Number.isFinite(q?.n) || !q.n || q.k === 'zeigt') return null;
    if (q.k === 'pop') return h('span.aud-betrag', I(q.n > 0 ? 'laune4' : 'laune1', 18), h('b', vz(q.n) + ' Stimmung für ' + wochen(q.wk)));
    if (q.k === 'flickt') return h('span.aud-betrag', I('reparieren', 18), h('b', q.n === 1 ? 'Eine Stelle geflickt' : q.n + ' Stellen geflickt'));
    if (q.k === 'gefallen' && GEFALLEN[q.id]) return h('span.aud-betrag', I(GEFALLEN[q.id].bild, 18), GEFALLEN[q.id].n + (q.n > 0 ? ' stand in deiner Schuld' : ' löste den Gefallen ein'));
    if (q.k === 'raub' || q.k === 'knechte') return UNITS[q.u] ? posten(H, q) : null;
    return ['eng', 'heilt', 'krank', 'segen', 'ratten', 'unrat', 'loescht', 'dieb'].includes(q.k) ? posten(H, q) : null;
  });
  const ziel = Number.isFinite(x) && Number.isFinite(z) && w.inside(x, z);
  const ort = ziel && h('button.aud-ort', { ui: 'hof-ort:' + t, 'aria-pressed': String(lesen.blick?.t === t), click: () => {
    ort.focus({ preventScroll: true });
    if (lesen.blick?.t === t) {
      const v = lesen.blick;
      game.focus(v.x, v.z, { dist: v.dist, yaw: v.yaw, tilt: v.tilt, secs: 0.8 });
      lesen.blick = null;
    } else {
      const vorher = ort.closest('.aud-geschichte').querySelector('.aud-ort[aria-pressed="true"]');
      if (vorher) { txt(vorher.lastElementChild, 'Hinsehen'); att(vorher, 'aria-pressed', 'false'); }
      lesen.blick = { ...game.view, t };
      game.focus(x, z, { dist: kl(game.view.dist, 18, 27), secs: 0.8 });
    }
    att(ort, 'aria-pressed', String(!!lesen.blick));
    txt(ort.lastElementChild, lesen.blick ? 'Zurück' : 'Hinsehen');
  } }, I('eye', 16), h('span', lesen.blick?.t === t ? 'Zurück' : 'Hinsehen'));
  return h('section.aud-post',
    h('.aud-wer', I(los.bild, 32), h('div', h('h3', gross(los.kurz)), h('span.leise', H.datum(t)))),
    h('p', los.txt), h('.aud-cs', betraege, ort));
}
