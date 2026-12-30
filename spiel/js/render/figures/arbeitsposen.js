// Pro Ansicht ausgeliehene Zeilen für ortsabhängige Handgriffe.
// Die reguläre Haltung und der Nachlauf bleiben unverändert.
import { DYN, JE_LAGE } from './uebergang.js';

export class Arbeitsposen {
  constructor(W) { this.W = W; this.zeilen = []; }
  frei() { for (const i of this.zeilen) this.W.tafel.gib(i); this.zeilen.length = 0; }
  bild(a, b, m, bearbeiten) {
    const { tafel } = this.W, i = tafel.nimm();
    if (i < 0) return -1;
    this.zeilen.push(i);
    const P = tafel.haltung(i);
    if (a >= DYN) P.set(tafel.haltung(a - DYN));
    else this.W.hole(a, b, m, P);
    bearbeiten(P);
    tafel.lagen.add(Math.floor(i / JE_LAGE));
    return DYN + i;
  }
}
