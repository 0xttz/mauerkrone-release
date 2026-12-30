// Acht Schritte in vier Paaren. Die Tanzenden blicken einander an und
// gehen beide zuerst nach links, so dass sie um die gemeinsame Mitte wiegen.
import { K, S, C } from './rig.js';
import { becken, knoechel } from './bewegung.js';
import { REIGEN } from '../../data/fest.js';

const { sin, PI, max, pow } = Math;
const weich = t => t * t * (3 - 2 * t);

function boden(p, links = 0, rechts = 0) {
  p.fL = knoechel(0.062, 0.02, 0.18, links);
  p.fR = knoechel(-0.062, -0.02, -0.18, rechts);
  p.kL = [0.22, 0, 1]; p.kR = [-0.26, 0, 1];
  p.eL = [0.55, -1.0, -0.30]; p.eR = [-0.55, -1.0, -0.30];
}

export function festschritte(once, loop) {
  // Warme, schwungvolle Einladungsgeste: Gewicht weich aufs hintere Bein,
  // die rechte Hand oeffnet sich im Bogen zum Gegenueber, dann anmutig aufrichten.
  once('einladen', REIGEN.gruss / 10, undefined, (p, u) => {
    const b = K(u, 0, 0, 0.28, 1, 0.56, 0.88, 0.88, 0, 1, 0);
    const arm = K(u, 0, 0, 0.22, 0.25, 0.58, 1, 0.80, 0.92, 1, 0.25);
    const sch = K(u, 0, 0, 0.35, 1, 0.72, 0.4, 1, 0);
    p.fL = knoechel(0.060, 0.055, 0.22, 0.08 * b);
    p.fR = knoechel(-0.066, -0.045, -0.28, 0);
    p.kL = [0.20, 0, 1]; p.kR = [-0.26, 0, 1];
    p.eL = [0.50, -1.0, -0.35]; p.eR = [-0.62, -1.0, -0.22];
    p.pel = [-0.028 * b, 0, -0.048 * b];
    p.pelR = [0.10 * b, -0.14 * b, -0.04 * b];
    p.tor = [0.28 * b, -0.12 * arm, -0.03 * b];
    p.bru = [0.10 * b - 0.03 * arm, -0.10 * arm, 0.02 * sch];
    p.nek = [-0.08 * b, 0.06 * arm, 0];
    p.head = [-0.14 * b - 0.05 * arm, 0.16 * arm, 0.06 * sch];
    p.cR = [0.05 * arm, 0.10 * arm];
    p.cL = [0.02 * b, 0.04 * b];
    // Rechte Hand gleitet im Bogen nach vorn-aussen auf Brusthoehe, Linke ruht am Guertel/Rock
    p.hR = [-0.155 + 0.015 * arm - 0.035 * sch, 0.495 + 0.165 * arm, 0.085 + 0.195 * arm + 0.025 * b];
    p.hL = [0.135 - 0.025 * b, 0.500 + 0.045 * b, 0.065 + 0.065 * b];
    p.wR = [-0.22 * arm, 0.18 * arm, -0.35 * arm];
    p.wL = [0, 0, 0.12 * b];
    p.cape = [0.16 + 0.10 * b, -0.06 * arm, 0.08 + 0.06 * b];
    p.skirt = 0.62;
    becken(p, -0.014 - 0.042 * b);
  }, { neu: 1, n: 24 });

  // Schlag alle sechs Takte auf natuerlicher Brusthoehe (statt vorm Gesicht).
  // Entspannte tiefe Ellbogen, knackiger Klatsch-Impuls und weites, lockeres Oeffnen im Wiegen.
  loop('klatschen', 1.2, (p, u) => {
    const w = S(u);
    const roh = 0.5 + 0.5 * C(2 * u);
    const auf = pow(roh, 0.72); // weites Oeffnen, knackiger Zusammenstoss bei u=0.25 und 0.75
    const schlag = 1 - auf;
    const x = 0.020 + 0.175 * auf;
    const h = 0.698 - 0.024 * auf + 0.010 * schlag;
    const z = 0.236 - 0.048 * auf;
    boden(p, 0.14 * max(0, -w), 0.14 * max(0, w));
    p.pel = [w * 0.026, 0, -0.006 * auf];
    p.pelR = [0.02, -0.05 * w, 0.036 * w];
    p.tor = [0.04 + 0.035 * schlag, w * 0.075, -0.042 * w];
    p.bru = [0.02 + 0.025 * schlag, w * 0.055, -0.018 * w];
    p.nek = [0.02 * schlag, -0.04 * w, 0.01 * w];
    p.head = [-0.03 + 0.055 * schlag, -0.075 * w, -0.032 * w];
    p.cL = [0.02 * schlag, 0.06 * schlag - 0.03 * auf];
    p.cR = [0.02 * schlag, 0.06 * schlag - 0.03 * auf];
    // Leicht versetzte Handhoehe beim Klatschen wie bei echten Haenden
    p.hL = [x + 0.016 * w, h + 0.010 + 0.008 * w, z];
    p.hR = [-x + 0.016 * w, h - 0.010 - 0.008 * w, z - 0.006];
    p.wL = [0, 0.15 * auf, 0.25 * schlag];
    p.wR = [0, -0.15 * auf, -0.25 * schlag];
    p.cape = [0.10 + 0.03 * schlag, 0.04 * w, 0.06 + 0.03 * auf];
    becken(p, -0.010 - 0.022 * schlag);
  }, { neu: 1, n: 24, hit: 0.25, hits: [0.25, 0.75] });

  // Lebendiger mittelalterlicher Paartanz: weiche, asymmetrische Armfuehrung
  // (eine Hand einladend nach vorn-aussen, die andere locker an Rock/Guertel),
  // federnde Knie, geschmeidige Becken-/Oberkoerper-Gegendrehung und zugewandter Blick.
  once('reigen', REIGEN.schritte / 10, undefined, (p, u) => {
    const i = Math.min(7, Math.floor(8 * u)), t = u * 8 - i;
    const hub = sin(PI * t) ** 2;
    const wiege = S(2 * u);
    const wechsel = S(u); // linke/rechte Hand fuehrt im ersten bzw. zweiten Vierertakt
    const links = i % 4 === 0 || i % 4 === 3;
    const schritt = i % 4, d = 0.122, vor = (i < 4 ? 1 : -1) * 0.042, f = weich(t);
    const l = [f, 1, 1, 1 - f][schritt], r = [0, f, 1 - f, 0][schritt];
    const x = (l + r) * d / 2 + (links ? -1 : 1) * 0.026 * hub;
    const z = (l + r) * vor / 2;
    const neig = 0.20 * hub, hoch = 0.068 * hub;
    boden(p);
    p.fL = knoechel(0.057 + d * l, 0.02 + vor * l, 0.17, links ? neig : 0, links ? hoch : 0);
    p.fR = knoechel(-0.057 + d * r, -0.02 + vor * r, -0.17, links ? 0 : neig, links ? 0 : hoch);
    p.pel = [x, 0, z];
    p.pelR = [0.02, -0.14 * wiege, 0.058 * wiege];
    p.tor = [0.03 - 0.025 * hub, 0.22 * wiege + 0.06 * wechsel, -0.085 * wiege];
    p.bru = [0.02 - 0.025 * hub, 0.14 * wiege + 0.05 * wechsel, -0.032 * wiege];
    p.nek = [-0.02 - 0.02 * hub, -0.12 * wiege, 0.02 * wiege];
    p.head = [-0.02 - 0.035 * hub, -0.22 * wiege - 0.08 * wechsel, 0.055 * wiege + 0.03 * wechsel];
    // Fuehrhand im Bogen leicht angehoben nach vorn-aussen, Begleithand weich an Taille/Rock
    const leadL = 0.5 + 0.5 * wechsel, leadR = 0.5 - 0.5 * wechsel;
    const pulse = 0.025 * hub;
    p.cL = [0.04 * leadL, 0.06 * leadL];
    p.cR = [0.04 * leadR, 0.06 * leadR];
    p.hL = [
      x + 0.128 + 0.028 * leadL + 0.026 * wiege,
      0.515 + 0.145 * leadL + 0.026 * wiege + pulse,
      z + 0.095 + 0.145 * leadL - 0.022 * wiege,
    ];
    p.hR = [
      x - 0.128 - 0.028 * leadR + 0.026 * wiege,
      0.515 + 0.145 * leadR - 0.026 * wiege + pulse,
      z + 0.095 + 0.145 * leadR + 0.022 * wiege,
    ];
    p.eL = [0.46 + 0.14 * leadL, -1.0, -0.34 + 0.10 * leadL];
    p.eR = [-0.46 - 0.14 * leadR, -1.0, -0.34 + 0.10 * leadR];
    p.wL = [-0.18 * leadL, 0.12 * wiege, 0.25 * leadL];
    p.wR = [-0.18 * leadR, 0.12 * wiege, -0.25 * leadR];
    p.cape = [0.18 + 0.09 * hub, 0.10 * wiege, 0.14 + 0.05 * hub];
    p.skirt = 0.62;
    becken(p, -0.032 + 0.026 * hub);
  }, { neu: 1, n: 65 });
}
