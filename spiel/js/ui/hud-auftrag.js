// Auftragskarte der Kapitel: erklärt in der Bildmitte, was jetzt zu tun ist und mit welchen Handgriffen. Solange sie offen ist, steht die Zeit.
//   tafel(w).karte = { id, titel, text, punkte: [bis zu vier kurze Sätze] }      [H], [Rechtsklick] werden Tastenkappen wie bei wie
// Eine neue id öffnet sie von selbst, jede id höchstens einmal je Partie. Nach dem Laden gilt die gespeicherte Lage als bekannt:
// Erst die nächste id meldet sich wieder. Der Knopf „Auftrag“ im Kopf der Tafel holt die letzte Karte jederzeit zurück.
// Zwischenszenen, Fragen und offene Fenster gehen vor, danach kommt sie. Sie hängt mit Absicht nicht an settings.tips.
import { h, txt, zeig, cls, kbd } from './hud-core.js';

const RUHE = 12; // Takte, die eine neue Karte wartet: Eine Szene, die derselbe Wechsel auslöst, soll zuerst laufen

// „[H] drücken“: Was in Klammern steht, wird eine Tastenkappe
export const kappen = s => String(s).split(/((?:Taste )?\[[^\]]+\])/).map((t, i) => {
  if (!(i % 2)) return t;
  const k = h('kbd.taste', t.slice(t.indexOf('[') + 1, -1));
  return t.startsWith('Taste ') ? h('span.kt-nw', 'Taste ', k) : k; // das Wort bleibt bei seiner Kappe
});
// Nummerierte Handgriffe. Ein einzelner braucht keine Nummer
export const handgriffe = L => L.map(s => h('li' + (L.length > 1 ? '' : '.allein'), h('span', kappen(s))));

export class Auftragskarte {
  constructor(H, kopf) {
    this.H = H;
    this.kopf = kopf; // dort sitzt der Knopf „Auftrag“
    this.neu();
  }

  // Erst wenn ein Kapitel wirklich eine Karte hat
  bauen() {
    this.titel = h('h2');
    this.text = h('p.ak-t');
    this.punkte = h('ol.kt-w');
    const ok = h('button.knopf.haupt', { ui: 'auftrag:zu', click: () => this.zu() }, h('span', 'Verstanden'), kbd('Enter'));
    this.el = h('.ak', { hidden: true }, h('section.ak-b.pergament', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Auftrag' }, this.titel, h('i.trenner'), this.text, this.punkte, h('.ak-f', ok)));
    this.knopf = h('button.ak-k', { hidden: true, ui: 'auftrag', title: 'Den Auftrag noch einmal lesen', click: () => this.auf() }, 'Auftrag');
    this.kopf.append(this.knopf);
    this.H.el.append(this.el);
  }

  neu() {
    this.schliessen();
    this.gezeigt = new Set();
    this.K = null;
    this.wartet = '';
    this.erster = true;
  }

  // Takt der Kapiteltafel
  tick(T) {
    const { game, w } = this.H, K = T?.karte || null;
    if (K && !this.el) this.bauen();
    if (K) this.K = K;
    if (this.el) zeig(this.knopf, !!T && !!this.K);
    // Aus einem Spielstand: Diese Karte hat der Spieler schon gelesen
    if (this.erster && w) { this.erster = false; if (K && w.t > 30) this.gezeigt.add(K.id); }
    if (!K || this.offen || this.gezeigt.has(K.id)) { this.wartet = ''; return; }
    if (this.wartet !== K.id) { this.wartet = K.id; this.seit = w.t; this.zeit = performance.now(); return; }
    if (performance.now() - this.zeit < 600 || (game.speed && w.t - this.seit < RUHE) || !this.frei(T)) return;
    this.auf();
  }

  frei(T) {
    const { H } = this, g = H.game, S = globalThis.szenen;
    return H.an && !T.frage && !H.w.over && !g.szene && !g.busy && !g.paused && !g.mode && !H.offenesFenster && !H.buch?.offen
      && (!S || (S.zustand === 'zu' && !S.warte.length)) && g.stage?.over?.group.visible !== false;
  }

  auf() {
    const { game } = this.H, K = this.K;
    if (!K || this.offen) return;
    this.gezeigt.add(K.id);
    txt(this.titel, K.titel || 'Auftrag');
    txt(this.text, K.text || '');
    zeig(this.text, !!K.text);
    const L = (K.punkte || []).slice(0, 4);
    this.punkte.replaceChildren(...handgriffe(L));
    zeig(this.punkte, L.length > 0);
    this.offen = true;
    this.seitAuf = performance.now();
    this.lief = game.speed > 0;
    if (this.lief) game.setSpeed(0, { manuell: false });
    zeig(this.el, true);
    cls(this.H.el, 'mit-auftrag', true); // blendet das Schild „Pause“ aus
    game.play?.('page');
  }

  zu() {
    const { game } = this.H, weiter = this.offen && this.lief;
    this.schliessen();
    if (weiter && !game.speed) game.setSpeed(game.last || 2);
  }

  schliessen() {
    this.offen = this.lief = false;
    if (!this.el) return;
    zeig(this.el, false);
    cls(this.H.el, 'mit-auftrag', false);
  }

  // Alle Tasten gehören der Karte, solange sie offen ist
  taste(e) {
    if (!this.offen) return false;
    if (performance.now() - this.seitAuf < 450) return true; // der Druck galt noch der Szene davor, nicht der Karte, die eben erst aufging
    if (!e.repeat && ['Enter', 'NumpadEnter', 'Space', 'Escape'].includes(e.code)) this.zu();
    return true;
  }
}
