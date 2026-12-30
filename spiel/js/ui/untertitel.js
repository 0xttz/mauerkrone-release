// Untertitel: Was Truppen, Wachen und Leute im Dorf rufen, steht kurz über dem Pult. Eine Zeile, die jeweils letzte.
import { h, txt, cls } from './hud-core.js';
export class Untertitel {
  constructor(H) { this.wer = h('b'); this.was = h('span'); this.el = h('p.untertitel.weg', { role: 'status', 'aria-live': 'polite' }, this.wer, this.was); H.el.append(this.el); H.hoer('ruf', e => { txt(this.wer, e.n + ': '); txt(this.was, e.txt); cls(this.el, 'weg', false); clearTimeout(this.t); this.t = setTimeout(() => this.neu(), Math.max(1700, e.d * 1000 + 700)); }); }
  neu() { cls(this.el, 'weg', true); }
}
