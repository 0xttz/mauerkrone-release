// Offene Grundstücke in der Wegsuche der Leute: Zäune, Beete, Stapel und Stände stehen im Bild, sperren aber keine Kachel. Hier steht, was ein Fremder meidet und wo es hineingeht.
// Gilt nur für Zivilisten (nav.js, opt.civ). Truppen gehen wie immer, und verboten ist nichts: Bleibt sonst kein Weg, führt er weiter mitten hindurch.
import { SPOTS } from './spots/index.js';
import { BLD } from './buildings.js';

export const HOF = { FREI: 0, ACKER: 1, TOR: 2, VOLL: 3, GASSE: 4, ZIER: 5 };
// Kosten je Kachel (bisher galt für alles Bebaute 1,5), über den Zaun, hinauf auf den Wehrgang, an einem vorbei, der gerade dasteht (einem Schwätzchen geht man aus dem Weg)
export const HOFKOSTEN = [1.5, 1.6, 1.6, 4, 1.5, 2.5], ZAUN = 65, AUFSTIEG = 25, STEHT = 1.6; // hoher Zaunmalus hält Fremde zuverlässig draußen und führt durch das Gatter

const ZAUNT = new Set(['orchard', 'cabbage', 'dairy', 'piggery', 'wheat', 'hopyard', 'sheep', 'bees', 'vineyard', 'gestuet']);
const DOPPELTOR = {
  dairy: [[3, 6], [4, 6]],
  piggery: [[2, 4], [3, 4]],
  gestuet: [[3, 6], [4, 6]],
};
const { VOLL: V, GASSE: G, ACKER: A, TOR, ZIER } = HOF;
const FEST = {
  // Markt: die Zeile vor den hinteren Ständen und die Mitte sind Gassen, links und rechts davon wird gestöbert (models/land.js market)
  market: [V, V, V, V, V, G, G, G, G, G, V, A, G, A, V, V, A, G, A, V, V, A, G, A, V],
};
const T = new Map();
// Art der Kachel (lx, lz) eines Gebäudes bei Drehung 0
export function hofart(t, lx, lz) {
  let L = T.get(t);
  if (L === undefined) {
    const d = BLD[t], [w, h] = d.s; L = null;
    if (t === 'stock') L = new Uint8Array(w * h).fill(V); // neun Stapel dicht an dicht, dazwischen ist kein Durchkommen
    else if (FEST[t]) L = Uint8Array.from(FEST[t]);
    else if (ZAUNT.has(t)) {
      L = new Uint8Array(w * h).fill(A);
      const dt = DOPPELTOR[t];
      if (dt) { for (const [x, z] of dt) if (x >= 0 && x < w && z >= 0 && z < h) L[z * w + x] = TOR; }
      else { const s = SPOTS[t]?.door; if (s) { const x = Math.floor(s[0] + w / 2), z = Math.min(h - 1, Math.floor(s[1] + h / 2)); if (x >= 0 && x < w && z >= 0) L[z * w + x] = TOR; } }
    }
    else if (d.walk === 'open' ? d.s[0] > 1 : Array.isArray(d.walk)) L = new Uint8Array(w * h).fill(ZIER);
    T.set(t, L);
  }
  return L ? L[lz * BLD[t].s[0] + lx] : 0;
}
