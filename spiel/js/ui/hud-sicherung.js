// Kleiner Hinweis auf die Sicherung zwischendurch: Ein Wachssiegel drückt sich kurz auf den Menüknopf, hinter dem die Spielstände liegen. Mehr soll davon niemand merken.
import { h, zeig } from './hud-core.js';

const WACHS = `<svg viewBox="0 0 32 32" aria-hidden="true">
  <path d="M16 2Q19 1.7 21.5 4Q29 4 28 11Q31.8 15 29 21Q26 24 24 27Q22 30 16 29Q9 31.7 7 27Q1 23.5 2.4 18Q1 12 4 10Q4.5 5 10 4Z" fill="#b13d24" stroke="#612718" stroke-width="1.5"/>
  <path d="M4.6 13Q6.3 5.5 14.2 4.7Q7.8 7.2 6.2 13.6Z" fill="#eb835a"/>
  <circle cx="16" cy="16" r="11.3" fill="#822b1b" stroke="#632317" stroke-width="1"/>
  <circle cx="16" cy="16" r="10.4" fill="none" stroke="#eb835a" stroke-dasharray=".1 2.62" stroke-width="1.25" stroke-linecap="round"/>
  <path d="M9.6 10H12.8V12.6H14.6V10H17.4V12.6H19.2V10H22.4V14L21.3 15 22.4 22H18V19.6Q16 15.5 14 19.6V22H9.6L10.7 15 9.6 14Z" fill="#ffe8b7"/>
  <path d="M11 15H21" fill="none" stroke="#822b1b" stroke-width="1.1"/>
</svg>`;

export class Siegel {
  constructor(H) {
    this.wann = 0; this.el = h('i.sicher', { hidden: true, html: WACHS }); H.top.bMenu.append(this.el);
    H.hoer('saved', e => { if (!e.auto) return; this.wann = performance.now(); clearTimeout(this.t); this.el.classList.remove('an'); zeig(this.el, true); void this.el.offsetWidth; this.el.classList.add('an'); this.t = setTimeout(() => { this.el.classList.remove('an'); zeig(this.el, false); }, 2600); });
  }
  neu() { this.wann = 0; } // andere Partie, andere Sicherung
  // Satz für das Hinweisfenster des Menüknopfs
  satz() { if (!this.wann) return ''; const m = Math.floor((performance.now() - this.wann) / 60000); return 'Zuletzt von selbst gesichert: ' + (m < 1 ? 'gerade eben.' : m < 2 ? 'vor einer Minute.' : `vor ${m} Minuten.`); }
}
