// Handgriffe an der geflickten Bresche: Balken heben, am Seil ziehen, den Ständer aufrichten. Im neuen Koerpermass.
// Hier stellt nicht die Zeit die Haltung ein, sondern das Werkstueck: js/render/mauer-bau.js (haltung) rechnet aus, wie hoch der Balken gerade ist oder wie weit das Seil gelaufen ist, und gibt das als Phase. So bleiben die Haende am Holz.
import { S, C, wrap } from './rig.js';
import { becken, knoechel } from './bewegung.js';

const cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = v => { v = cl(v); return v * v * (3 - 2 * v); };
export const HEBEN = [0.17, 1.0], hebPhase = h => cl((h - HEBEN[0]) / (HEBEN[1] - HEBEN[0])), hebVor = h => 0.31 - 0.07 * sm((h - 0.75) / 0.25); // Hoehe der Haende unten und oben, dazu ihr Abstand vor der Figur
export const SEILWEG = 0.70; // so viel Seil laeuft je Schleife durch die Haende
export const SEILGRIFF = [0.79, 0.20], SEILSCHRAEG = 0.74; // Mitte zwischen den Haenden: Hoehe und Abstand. Je Hoehe rueckt das Seil um so viel nach vorn

export function bohlwerker(once, loop, gait, gang) {
  // u = Hoehe der Haende: 0 in der Hocke am Boden, 0,5 vor dem Bauch, 1 ueber dem Kopf
  once('bwHeben', 1, 0, (p, u) => {
    const h = HEBEN[0] + (HEBEN[1] - HEBEN[0]) * u, tief = 1 - sm(u / 0.46), hoch = sm((u - 0.55) / 0.45);
    p.fL = knoechel(0.082, 0.045, 0.20); p.fR = knoechel(-0.088, -0.085, -0.38, 0.30 * hoch); p.kL = [0.35 + 0.3 * tief, 0, 1]; p.kR = [-0.45 - 0.3 * tief, 0, 1];
    p.pelR = [0.06 + 0.62 * tief - 0.05 * hoch, 0, 0]; p.pel = [0, 0, -0.03 - 0.095 * tief + 0.025 * hoch]; p.tor = [0.10 + 0.42 * tief - 0.14 * hoch, 0, 0]; p.bru = [0.03 + 0.12 * tief - 0.06 * hoch, 0, 0]; p.nek = [-0.05 * tief, 0, 0]; p.head = [-0.02 - 0.46 * tief - 0.34 * hoch, 0, 0]; p.cape = [0.10 + 0.1 * tief, 0, 0.05];
    becken(p, -0.012 - 0.175 * tief); const z = hebVor(h), x = 0.125 - 0.02 * hoch; p.hL = [x, h, z, 1]; p.hR = [-x, h, z, 1]; p.eL = [0.75, -0.8 + 0.5 * hoch, -0.35]; p.eR = [-0.75, -0.8 + 0.5 * hoch, -0.35]; p.cL = [0.10 * hoch, 0.06]; p.cR = [0.10 * hoch, 0.06];
  }, { neu: 1, n: 22 });
  // Hand ueber Hand am Seil, das schraeg von oben kommt. Der Koerper legt sich in jeden Zug
  loop('bwZug', 1, (p, u) => {
    const ZIEH = 0.62, hand = v => { v = wrap(v); return v < ZIEH ? [0.18 * (1 - 2 * v / ZIEH), 0] : [0.18 * (2 * sm((v - ZIEH) / (1 - ZIEH)) - 1), Math.sin(Math.PI * (v - ZIEH) / (1 - ZIEH))]; }, zug = C(2 * (u - 0.22)), l = hand(u), r = hand(u + 0.5);
    p.fL = knoechel(0.075, 0.120, 0.12); p.fR = knoechel(-0.085, -0.120, -0.55); p.kL = [0.2, 0, 1]; p.kR = [-0.5, 0, 1]; p.pelR = [-0.10 + 0.03 * zug, 0.10 * S(u), 0]; p.pel = [0, 0, -0.055 - 0.018 * zug]; p.tor = [0.06 + 0.04 * zug, -0.17 * S(u), 0.03 * S(u)]; p.bru = [0.03, -0.07 * S(u), 0]; p.nek = [-0.10, 0, 0]; p.head = [-0.30, 0.12 * S(u), 0]; p.cape = [0.08, 0, 0.06];
    becken(p, -0.055 - 0.014 * zug); for (const [k, q, s] of [['hL', l, 1], ['hR', r, -1]]) p[k] = [s * (0.012 + 0.030 * q[1]), SEILGRIFF[0] + q[0], SEILGRIFF[1] + SEILSCHRAEG * q[0] - 0.02 * q[1], 1]; p.eL = [0.9, -0.8, -0.2]; p.eR = [-0.9, -0.8, -0.2]; p.cL = [0.4 * Math.max(0, l[0]), 0.05]; p.cR = [0.4 * Math.max(0, r[0]), 0.05];
  }, { neu: 1, n: 24 });
  // Unter dem Ständer: beide Haende ueber dem Kopf am Holz, kleine Schritte zur Wand hin
  const schritt = gang({ gait: 0.62, anteil: 15 / 24, x: 0.056, heb: 0.026, low: 0.040, bob: 0.006, lean: 0.12, hip: 0.07, tw: 0.02, roll: 0.03, sway: 0.016, arm: 0, spreiz: 0.1 });
  gait('bwRichten', 0.62, (p, u) => { schritt(p, u); p.head = [-0.36, 0, 0]; p.nek = [-0.08, 0, 0]; const b = 0.006 * S(u * 2); p.hL = [0.090, 0.955 + b, 0.115, 1]; p.hR = [-0.090, 0.925 + b, 0.105, 1]; p.eL = [1, -0.25, 0.25]; p.eR = [-1, -0.25, 0.25]; p.cL = [0.14, 0.04]; p.cR = [0.14, 0.04]; }, { neu: 1, n: 24 });
  // Abgestellte Waffen: Nur die Waffen dieser Haltung werden gezeichnet (bresche-leute.js), der Schaft lehnt nach vorn zur Mitte der Pyramide
  once('bwWaffe', 1, 0, p => { p.tr = { at: [0, 0, 0, 1], r: [WAFFE_LEHNT, 0, 0], m: 1, gR: null }; p.tl = { at: [0.10, 0, -0.03, 1], r: [WAFFE_LEHNT, 0, 0], m: 1 }; p.x1 = { of: 'L', p: [0, 0, -0.062] }; p.x2 = { of: 'L', p: [0, 0, -0.062] }; }, { neu: 1, n: 2, arm: 1 });
  once('bwKlinge', 1, 0, p => { p.tr = { at: [0, 0, 0.03, 1], r: [Math.PI - 0.24, 0, 0], m: 1, gR: null }; }, { neu: 1, n: 2, arm: 1 }); // Schwerter lehnen mit der Spitze nach unten
}
export const WAFFE_LEHNT = 0.17;
