// Stehen ohne Feind: Rührt euch. Gewicht von einem Bein aufs andere, auf den Spieß gestützt, Helm gerichtet, Schultern gerollt, ein Wort zum Nebenmann.
// Aus jeder Ruhehaltung einer Waffe (idleSp, idleSh, … in clips.js) werden Stände und Handlungen wie in soldat-reihe.js. Wer seine Waffe aufgestützt hat, bewegt sich um sie herum: Das Schaftende bleibt, wo es steht.
// Spießknecht und Schwertkämpfer haben vier feste Schildhaltungen (idle.waiting). Jede bekommt einen eigenen kleinen Plan, die Zehen bleiben am Ort und der Schild am Brustkorb.
import { spielplan } from './soldat-reihe.js';

const { sin, PI } = Math, cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, huegel = (u, a, b, c, d) => sm(u, a, b) * (1 - sm(u, c, d)), S = u => sin(2 * PI * u);
const MITTE = 0.43; // in diesem Augenblick der alten Ruheschleife steht das Gewicht genau zwischen beiden Beinen
// G links, H rechts belastet, I auf die Waffe gestützt, J breit und schwer, K dem Nebenmann zugewandt
const STAND = {
  G: [{ x: 0.042, pr: 0.115, r: -0.20, py: 0.10, rf: 0.30, kd: 0.10, n: 0.01 }, { sp: { wp: 0.02 }, bw: { wp: 0.10 }, xb: { wp: 0.10 }, th: { wd: 0.10 } }],
  H: [{ x: -0.042, pr: -0.115, r: 0.20, py: -0.14, lf: 0.30, kd: -0.22, n: 0.03 }, { bw: { wp: -0.12, wy: -0.01 }, xb: { wp: -0.12 }, th: { wd: -0.12 }, sh: { wp: -0.15 } }],
  I: [{ x: -0.050, z: 0.012, pr: -0.13, r: 0.08, n: 0.09, py: -0.16, d: -0.08, kd: 0.10, kn: 0.05, lf: 0.34, hs: 0.10 }, { sp: { wy: 0.055 }, sf: { wy: 0.075 }, pk: { wy: 0.085 }, sh: { wp: 0.12, wy: -0.01 }, th: { wp: 0.15, wy: -0.03 }, xb: { wp: -0.20, wy: -0.03 }, bw: { wp: 0.15, wy: -0.02 } }],
  J: [{ n: -0.07, py: 0.16, d: -0.05, kd: 0.05, kn: 0.05, hs: -0.05, su: -0.055, sx: 0.02, z: -0.008, lf: 0.05 }, { sf: { lx: 0.03, rx: 0.03, lz: 0.02 }, pk: { lx: 0.03, rx: 0.03, lz: 0.02 }, bw: { lx: 0.03, rx: 0.025, wy: -0.03 }, xb: { lx: 0.03, rx: 0.03, wy: -0.05, wp: -0.35 }, th: { lx: 0.035, rx: 0.03, wy: -0.06 }, sh: { wp: -0.10 } }],
  K: [{ x: 0.030, py: 0.42, d: 0.26, kd: 0.66, r: -0.06, pr: 0.05, rf: 0.18, n: 0.02, frei: 0 }, { bw: { wp: 0.06 }, xb: { wp: 0.06 }, th: { wp: 0.06 } }],
};
const GESTE = {
  1: ['G', 2.6, u => { const a = huegel(u, 0.05, 0.24, 0.36, 0.52), b = huegel(u, 0.42, 0.60, 0.74, 0.94); return { kd: 0.85 * a - 0.75 * b, d: 0.20 * a - 0.18 * b, kn: -0.05 * a, py: 0.06 * a - 0.05 * b, r: 0.03 * b }; }], // sieht sich in Ruhe um
  2: ['K', 2.4, u => { const n = [0.12, 0.30, 0.62, 0.78].reduce((s, t) => s + huegel(u, t - 0.08, t, t + 0.02, t + 0.10), 0), a = huegel(u, 0.10, 0.26, 0.60, 0.86); return { kn: 0.16 * n, kr: 0.10 * S(u) * a, d: 0.06 * a, n: 0.05 * a, su: 0.05 * n * a, sx: 0.03 * a, hs: 0.10 * n, arm: 0.45 * a + 0.25 * n * a }; }], // redet: nickt und zeigt
  3: ['H', 2.2, u => { const a = huegel(u, 0.06, 0.26, 0.40, 0.58), b = huegel(u, 0.44, 0.58, 0.64, 0.88); return { hs: 0.42 * a - 0.06 * b, n: -0.13 * a + 0.05 * b, kn: -0.24 * a + 0.16 * b, d: 0.10 * S(u) * (a + b), r: -0.05 * a, tief: -0.006 * a + 0.010 * b }; }], // rollt die Schultern, streckt den Rücken
  4: ['J', 2.2, u => { const a = huegel(u, 0.06, 0.32, 0.62, 0.90), w = huegel(u, 0.32, 0.38, 0.42, 0.48) + huegel(u, 0.46, 0.52, 0.56, 0.62); return { helm: a, kn: 0.15 * a, kr: 0.09 * w, n: 0.03 * a, su: 0.045 * a, hs: 0.05 * a }; }], // richtet den Helm, mit Schild am Arm rückt er den Schild zurecht
};
// Mit Schild am Arm und Mann an Mann dreht sich der Rumpf kaum, sonst schlüge der Schild an den Nachbarn: Hier spielen Hüfte, Knie, Schultern und Kopf
const ENG_STAND = {
  G: [{ x: 0.038, pr: 0.095, r: -0.14, py: 0.02, rf: 0.24, kd: 0.10 }, { sp: { wp: 0.05 }, sh: { wp: 0.18 } }],
  H: [{ x: -0.038, pr: -0.095, r: 0.14, py: -0.02, lf: 0.18, kd: -0.26, sz: 0.005 }, { sp: { wp: -0.07 }, sh: { wp: -0.30, wy: 0.01 } }],
  I: [{ x: -0.042, z: -0.006, pr: -0.110, r: 0.08, n: 0.01, kd: 0.12, kn: 0.10, lf: 0.14, hs: 0.06, sz: 0.012 }, { sp: { wy: 0.055, wp: -0.10 }, sh: { wp: -0.50, wy: -0.02 } }],
  J: [{ n: -0.045, kd: -0.10, kn: 0.05, hs: -0.05, su: -0.018, z: -0.006, lf: 0.05 }, { sp: { wp: 0.09 }, sh: { wp: 1.10, wy: 0.03 } }],
  K: [{ x: 0.020, py: 0.03, kd: 0.86, kr: 0.05, r: -0.06, pr: 0.06, rf: 0.18 }, { sp: { wp: 0.02 }, sh: { wp: 1.95, wy: 0.06, wz: 0.01 } }],
};
const eng = Object.fromEntries(Object.entries(GESTE).map(([k, [s, t, f]]) => [k, [s, t, u => { const v = f(u); return { ...v, d: 0.15 * (v.d || 0), py: 0.2 * (v.py || 0), n: 0.5 * (v.n || 0), r: 0.6 * (v.r || 0), su: 0.4 * (v.su || 0), sx: 0, sz: s === 'H' ? 0.012 * Math.min(1, Math.abs(v.n || 0) * 12) : 0 }; }]]));
const FREI = { G: ['GG1HHIJJ4KK2', 'HH3IIJJKKGG1', 'IIJ4JKK2GGH3', 'KK2KG1GHHIIJ', 'JJ4KKGHH3HII'], kurz: ['GG1HHJ4J', 'HHJJ4GG', 'JJ4GG1HH'] };
const WARTET = { Rest: ['GG1HHKK', 'HHKKG1G'], Close: ['IIGGH3H', 'GH3HIII'], Raised: ['KK2GGHH', 'GGHHK2K2'], Loose: ['IIJ4GG1', 'JJGG1II'] };
const ART = { Sf: 'sf', Pk: 'pk', Sh: 'sh', Ow: 'sh', Th: 'th', Bw: 'bw', Xb: 'xb', Bn: 'bn', Fb: 'fb', Ld: 'ld' }, LANG = new Set(['Sf', 'Pk', 'Bw', 'Xb', 'Sh', 'Th']);
// Eigenheit der vier Schildhaltungen, gilt in jedem Stand: vor den Knien, dicht vor der Brust, hoch vor der Schulter, offen an der Seite
const EIGEN = {
  Rest: { su: -0.055, sd: 0.10, sz: 0.012, wp: -0.05 }, Close: { su: 0.030, sd: -0.22, sx: -0.015, sz: 0.026, n: 0.015, wp: 0.03 },
  Raised: { su: 0.075, sd: 0.17, sx: 0.012, wp: -0.10, kn: 0.03 }, Loose: { su: -0.115, sd: 0.62, sx: 0.030, sz: -0.030, n: -0.03, wp: 0.06, eb: 1 },
};
export function ruehrtEuch(CLIPS) {
  const plan = (c, kl, L, x, stand = STAND, geste = GESTE, eigen) => { c.streu = 0.14; c.spiel = spielplan(CLIPS, c.id, p => c.f(p, MITTE), kl, null, { arm: c.arm, stand, geste, plan: L, halt: 1.9, nh: 4, ng: 5, nt: 9, o: x, eigen }); };
  for (const s in ART) { const c = CLIPS['idle' + s]; if (c) plan(c, ART[s], LANG.has(s) ? FREI.G : FREI.kurz, { boden: s === 'Sf' || s === 'Pk' }); }
  for (const s of ['Sp', 'Sh']) for (const id of CLIPS['idle' + s].waiting) plan(CLIPS[id], s === 'Sp' ? 'sp' : 'sh', WARTET[id.slice(6)], { boden: s === 'Sp' }, ENG_STAND, eng, EIGEN[id.slice(6)]);
}
