// Die Bewegungsschicht (js/sim/lauf.js) zum Vergleich im Spiel aus- und wieder einschalten: ?lauf=0 in der Adresse oder F8. Der Schalter ist MARSCH.LAUF.an, im Code steht er auf 1.
// Er gilt sofort und mitten in der Partie: Beim Einschalten beginnt jeder Mann mit seinem Tempo und Blick von eben, beim Ausschalten gehen alle nach den alten Regeln weiter. Er steht nicht im Spielstand.
// Die Anzeige erscheint erst, wenn jemand den Schalter benutzt.
import { MARSCH } from '../data/marsch.js';

export class Laufschalter {
  constructor(root, game, q = new URLSearchParams()) {
    this.game = game; this.root = root; this.el = null; if (q.has('lauf')) this.setze(q.get('lauf') !== '0');
  }
  get an() { return !!MARSCH.LAUF.an; }
  wechsle() { this.setze(!this.an); this.game.toast?.(this.an ? 'Neue Bewegung ist an.' : 'Neue Bewegung ist aus, es gilt die alte.', 1); }
  setze(an) { MARSCH.LAUF.an = an ? 1 : 0; this.zeig(); }
  zeig() {
    if (!this.el) { const e = this.el = document.createElement('div'); e.className = 'laufschalter'; e.setAttribute('role', 'status'); e.style.cssText = 'position:fixed;left:50%;top:6px;transform:translateX(-50%);z-index:60;pointer-events:none;padding:3px 10px;border-radius:3px;font:600 12px/1.4 sans-serif;color:#eadfc8;background:rgba(21,18,14,.78)'; this.root.append(e); }
    this.el.textContent = `Neue Bewegung: ${this.an ? 'an' : 'aus'} (F8)`; this.el.style.opacity = this.an ? 1 : 0.6;
  }
}
