// Preußen-Kapitel: Tafel mit Datum, Schornsteinen, Lage und Knöpfen, dazu Fragen mit zwei Antworten. Liest nur tafel(w) aus js/sim/preussen.js.
//   naechstes   Überschrift der Anleitung: was jetzt dran ist
//   zeilen      [Name, Wert, Stufe?], Stufe: 'gut' | 'schlecht' oder für Gefahr 'ruhig' | 'wach' | 'knapp'
//   wie         wahlweise: ein Handgriff oder eine Liste, als nummerierte Schritte darunter. [H], [1], [Rechtsklick] werden Tastenkappen
//   knoepfe     { was, n, d, why, wert?, kurz?, ids?, art? }, art: 'zeit' = Vorspulen, steht klein und abgesetzt unter „Zeit überspringen“
//   karte       erklärende Karte in der Bildmitte, siehe js/ui/hud-auftrag.js
//   trupps      [{ n, ids }]: Diese Leute liegen auf der Zifferntaste n. Ein Knopf mit trupp: n trägt die Taste und zeigt, ob sie gewählt sind
//   leiste      Befehle für gewählte Truppen, siehe missionsbefehle() in js/ui/hud-wahl.js
// Alles ausprobieren ohne Missionsdaten: window.__tafelMehr, siehe js/ui/kapitel-daten.js
import { h, txt, zeig, sty, att, cls } from './hud-core.js';
import { abrechnung } from '../sim/preussen.js';
import { portrait } from './art/index.js';
import { mission } from '../data/campaign.js';
import { CAST } from '../data/lines.js';
import { merke } from '../gedaechtnis.js';
import { rem } from './hud-core.js';
import { Schusszeichen } from './hud-schuss.js';
import { tafelVon } from './kapitel-daten.js';
import { Auftragskarte, handgriffe } from './hud-auftrag.js';

const zeit = t => `${Math.floor(t / 600)}:${String(Math.floor(t % 600 / 10)).padStart(2, '0')}`;
// Reihe an Ort und Stelle auffrischen: Was bleibt, wird weder ersetzt noch umgehängt. Sonst ginge ein Klick verloren, wenn zwischen Drücken und Loslassen eine Zahl weiterspringt
function abgleich(kasten, L, name, mach, stell) {
  const alt = new Map((kasten.reihe || []).map(e => [e.name, e])), zahl = {};
  const neu = L.map(q => {
    const n = name(q), k = zahl[n] = (zahl[n] || 0) + 1, id = `${n}#${k}`; // gleiche Namen zählen durch
    const e = alt.get(id) || mach(q);
    alt.delete(id);
    e.name = id;
    stell(e, q);
    return e;
  });
  for (const e of alt.values()) e.remove();
  const da = (kasten.reihe || []).filter(e => neu.includes(e));
  neu.forEach((e, i) => {
    if (da[i] === e) return;
    const j = da.indexOf(e);
    if (j >= 0) da.splice(j, 1);
    if (i < da.length) kasten.insertBefore(e, da[i]); else kasten.append(e);
    da.splice(i, 0, e);
  });
  kasten.reihe = neu;
}

export class KapitelTafel {
  constructor(H) {
    this.H = H; this.datum = h('b.kt-d'); this.bild = h('.kt-b'); this.satz = h('p.kt-s'); this.rat = h('p.kt-n'); this.wie = h('ol.kt-w', { hidden: true }); this.zeilen = h('.kt-z'); this.knoepfe = h('.kt-k');
    this.btnWie = h('button.kt-wie-btn', { hidden: true, ui: 'kapitel:wie', title: 'Handgriffe ein- oder ausblenden', 'aria-pressed': 'false', click: () => { this.zeigtWie = !this.zeigtWie; this.anleitungSicht(); } }, 'Wie?');
    this.kopf = h('.kt-h', this.datum, this.btnWie, this.rat, this.wie);
    this.el = h('section.kapitel.pergament.rollen', { 'aria-label': 'Lage', hidden: true }, this.kopf, this.bild, this.satz, this.zeilen, this.knoepfe);
    this.frage = h('section.kfrage.pergament', { role: 'dialog', 'aria-label': 'Entscheidung', hidden: true }); H.el.append(this.el, this.frage); this.karte = new Auftragskarte(H, this.kopf);
    H.game.on('end', e => {
      const w = H.w;
      if (e.win && w?.flags.pr) merke(mission(w.mission?.id), w.flags.buch);
    });
    H.game.on('frame', () => {
      this.schuss?.bild();
      if (this.eilig) { this.eilig = 0; if (H.an && H.w?.flags.pr) this.tick(); }
    });
    H.game.on('msg', m => { if (String(m.id).startsWith('pr:')) this.eilig = 1; }); // Meldung und Tafel sagen im selben Augenblick dasselbe
    H.game.on('cmd', c => {
      if (this.schuss && c.t === 'pr' && c.was === 'jetzt') this.inhalt();
      if (H.w?.mission?.id === 'mb1' && c.t === 'pr' && (c.was === 'zaun' || c.was === 'besatzung')) this.ordered = H.w.flags.h.wk;
    });
  }
  workGuide(goal) {
    const { w, game, buch } = this.H, { h: state, fragen } = w.flags;
    if (game.settings.tips === false || game.paused || buch.offen || w.over || state?.akt !== 1 || fragen.length || this.karte.offen) return null;
    // Wait for the next chapter assessment after issuing an order.
    if (this.ordered || state.wk.filter(work => work.ok).length >= goal.n) return null;
    // Der Ring zeigt genau das Bauteil, das der erste Handgriff nennt
    const schritt = this.ersterGriff || '', teil = /^Baumenü: Holzausguck/.test(schritt) ? 'build:lookout' : /^Baumenü: Palisade/.test(schritt) ? 'build:palisade' : null;
    return teil && game.mode?.[teil === 'build:lookout' ? 'b' : 'w'] !== teil.slice(6) ? teil : null;
  }
  neu() { this.fk = this.kk = this.wk = this.tk = ''; this.abschnitt = undefined; this.zeigtWie = false; this.wieHat = false; this.karte.neu(); this.tick(); if (this.H.w?.flags.pr === 'hunger' || this.H.w?.opt.vorrat) this.H.bau.waehle?.('castle'); }
  tick() { this.inhalt(true); }
  // Ein neues Schusszeichen braucht keine erneute Layoutmessung der Ziele.
  inhalt(positionieren = false) {
    const { H } = this, w = H.w, A = w?.flags.pr || w?.flags.fragen?.length ? tafelVon(w, H.game.sel?.units) : null, T = A?.nurFrage ? null : A; /* Fragen gibt es auch ohne Kapiteltafel */ zeig(this.el, !!T); H.el.classList.toggle('in-kapitel', !!T); H.el.classList.toggle('ohne-bau', !!T && T.art !== 'hunger');
    if (T?.art === 'glocke' && w.flags.g.akt === 1) {
      (this.schuss ??= new Schusszeichen(this)).zeige(T);
    } else if (this.schuss) {
      this.schuss.weg();
      this.schuss = null;
      this.kk = ''; this.knoepfe.reihe = [];
    }
    this.anleitung(T);
    this.trupps(T);
    const ab = T?.karte?.id;
    if (ab && ab !== this.abschnitt) { if (this.abschnitt) H.blase?.vergiss?.(w.t - 20); this.abschnitt = ab; }
    if (positionieren) this.karte.tick(T);
    if (!T) { this.fragen(A?.frage || null); return; }
    if (this.el.dataset.art !== T.art) this.el.dataset.art = T.art;
    txt(this.datum, T.datum); if (T.von) { if (this.bild.children.length !== T.von) this.bild.replaceChildren(...Array.from({ length: T.von }, () => h('i'))); [...this.bild.children].forEach((e, i) => e.classList.toggle('an', i < T.schorn)); this.bild.title = `${T.schorn} von ${T.von}`; this.bild.dataset.art = T.art; } zeig(this.bild, !!T.von); txt(this.rat, T.naechstes || ''); zeig(this.rat, !!T.naechstes); txt(this.satz, T.satz || ''); zeig(this.satz, !!T.satz);
    this.werte(T);
    const kk = JSON.stringify(T.knoepfe) + (T.trupps?.length ? H.game.sel?.units : ''), changed = !this.schuss && kk !== this.kk;
    if (changed) { this.kk = kk; this.taten(T.knoepfe); }
    const z = positionieren && H.ziele?.el; if (z && !z.hidden) sty(this.el, '--oben', `${z.offsetTop + z.offsetHeight + 8}px`); this.fragen(T.frage);
    if (w.mission?.id === 'mb1') {
      if (this.ordered !== w.flags.h.wk) this.ordered = null;
      if (changed || this.griffNeu) { this.griffNeu = false; H.lehre.tick(); } // der Hilfering folgt dem Handgriff sofort
    }
  }
  // Zeilen [Name, Wert, Stufe] und Links zu Orten. Stufe: gut, schlecht oder ruhig, wach, knapp
  werte(T) {
    const O = T.orte || [], ort = e => { const { x, z } = e.ort; this.H.game.focus(x, z); };
    const L = T.zeilen.map(([a, b, t]) => ({ a, b, t: t || '', o: O.find(q => q.n === a) }));
    for (const o of O) if (!T.zeilen.some(z => z[0] === o.n)) L.push({ a: o.n, o, link: 1 });
    abgleich(this.zeilen, L, q => (q.link ? 'link|' : q.o ? 'ort|' : 'wert|') + q.a, q => {
      if (q.link) { const e = h('button.kt-o', { click: () => ort(e) }, `Zeigen: ${q.a}`); return e; }
      const wert = h('b'), e = h('.kt-r', q.o ? h('button.kt-o', { click: () => ort(e), title: 'Hinsehen' }, q.a) : h('span', q.a), wert);
      e.wert = wert;
      return e;
    }, (e, q) => {
      e.ort = q.o;
      if (q.link) return;
      txt(e.wert, q.b);
      for (const t of new Set([e.stufe, q.t])) if (t) cls(e, t, t === q.t);
      e.stufe = q.t;
    });
  }
  // Knöpfe. Vorspulen steht am Ende unter einer eigenen Zeile
  taten(K) {
    const { game } = this.H, zeit = K.filter(k => k.art === 'zeit'), L = K.filter(k => k.art !== 'zeit');
    if (zeit.length) L.push({ kopf: 1 }, ...zeit);
    abgleich(this.knoepfe, L, k => (k.kopf ? 'zeit' : [k.was, k.wert, k.art, k.was === 'waehle' ? k.n.split(',')[0] : ''].join('|')), k => {
      if (k.kopf) return h('p.kt-zeit', 'Zeit überspringen');
      const n = h('span'), d = h('small'), t = k.trupp ? h('kbd.taste', String(k.trupp)) : null, e = h('button.knopf.klein' + (k.art === 'zeit' ? '.zeit' : k.trupp ? '.kt-trupp' : ''), {
        ui: k.was === 'zaun' || k.was === 'besatzung' ? 'chapter:' + k.was : null,
        click: () => (e.k.ids ? game.select(e.k.ids) : game.cmd({ t: 'pr', was: e.k.was, wert: e.k.wert })),
      }, t, n, d);
      Object.assign(e, { n, d });
      return e;
    }, (e, k) => {
      if (k.kopf) return;
      e.k = k;
      txt(e.n, k.n);
      txt(e.d, k.kurz ? '' : k.why || k.d || '');
      zeig(e.d, !k.kurz);
      if (k.trupp) cls(e, 'an', k.ids.length > 0 && k.ids.every(i => game.sel?.units.includes(i)));
      att(e, 'disabled', !!k.why);
      att(e, 'title', k.why || k.d || null);
    });
  }
  // Trupps des Kapitels auf ihre Zifferntasten legen, denn die Handgriffe nennen sie. Nur wenn sich die Einteilung ändert und einmal nach dem Laden:
  // Dazwischen darf der Spieler seine Trupps selbst anders legen
  trupps(T) {
    const L = T?.trupps || [], k = JSON.stringify(L), { game } = this.H;
    if (k === this.tk) return;
    this.tk = k;
    if (!L.length || !game.groups) return;
    for (const { n, ids } of L) game.groups[n] = [...ids];
    game.emit?.('groups', game.groups);
  }
  anleitungSicht() {
    const offen = !!this.wieHat && !!this.zeigtWie;
    this.H.el.classList.toggle('mit-wie', offen);
    zeig(this.wie, offen);
    zeig(this.btnWie, !!this.wieHat);
    this.btnWie.textContent = offen ? 'Weniger' : 'Wie?';
    att(this.btnWie, 'aria-pressed', offen ? 'true' : 'false');
  }
  // Handgriffe unter dem nächsten Schritt. Neu gebaut nur, wenn sich der Wortlaut ändert
  anleitung(T) {
    const L = [T?.wie || []].flat().filter(Boolean), k = JSON.stringify(L);
    this.ersterGriff = L[0] || '';
    this.wieHat = L.length > 0;
    this.anleitungSicht();
    if (k === this.wk) return;
    this.wk = k;
    this.griffNeu = true;
    this.wie.replaceChildren(...handgriffe(L));
  }
  fragen(q) {
    zeig(this.frage, !!q); if (!q) { this.fk = ''; return; } if (this.fk !== q.id) { this.fk = q.id; const C = CAST[q.who] || {}; this.rest = h('span.leise.zahl'); this.frage.replaceChildren(h('span.kf-p', { html: rem(portrait(C.bild || q.who, 'neutral', { size: 84 })) }), h('div', h('b', C.n || q.who), q.ort && h('button.kt-o.kf-o', { click: () => this.H.game.focus(q.ort[0], q.ort[1], { dist: 44 }) }, 'Hinsehen'), h('p', q.txt), h('.kf-w', q.wahl.map((a, i) => h('button.knopf', { click: () => this.H.game.cmd({ t: 'antwort', frage: q.id, wahl: i }) }, h('span', a.n), h('small', a.d)))), this.rest)); this.H.game.play('horn_attack', { vol: 0.4 }); }
    txt(this.rest, `Ohne Antwort in ${zeit(q.rest)}: ${q.wahl[q.sonst].n}`);
  }
}
export const rechnung = w => (w?.flags.pr ? h('.kt-rechnung', h('h3', 'Abrechnung'), ...abrechnung(w).map(t => h('p', t))) : null);
