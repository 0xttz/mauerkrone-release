// Darbietungen fuer Zwischenszenen und Filme: laenger als eine Spielbewegung, mit Atem, Zoegern und Gewicht. Jede Szene spielt sie wie jede andere Bewegung ab: figs.add(kind, x, y, z, yaw, ANIM.ziehen, sekunden, o).
// Der Blick geht im Ziel genau nach vorn (+z). Die Szene dreht die Figur so, dass dort die Kamera oder das Geschoss steht.
import { B, J, eul, app, add, sub, mul, inv } from './rig.js';
import { schluessel, becken, nach } from './bewegung.js';

const PI = Math.PI, sin = Math.sin, cl = v => v < 0 ? 0 : v > 1 ? 1 : v, cl2 = v => v < -1 ? -1 : v > 1 ? 1 : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Das Schwert in der Scheide an der linken Huefte, Masse der Ordenstracht (tools/figurbau/tracht/waffen.mjs): Mundloch bei MUND, 20 Grad nach hinten geneigt, der Griff ragt 0,053 darueber. Die Scheide haengt am Becken.
const NEIG = 0.349, MUND = [0.118, 0.560, 0.004], AUS = [0, Math.cos(NEIG), Math.sin(NEIG)], HEFT = MUND.map((v, i) => v + AUS[i] * 0.054), gezogen = (d, dx = 0, dz = 0) => HEFT.map((v, i) => v + AUS[i] * d + (i === 0 ? dx : i === 2 ? dz : 0));
// Dieselbe Stelle, um d herausgezogen, aus dem Becken in den Brustraum umgerechnet, in dem Handziele stehen
const steckt = (p, d) => {
  const Rp = eul(p.pelR), tp = add(J[B.PEL], p.pel), Rt = mul(Rp, eul(p.tor)), Rb = mul(Rt, eul(p.bru)), tb = add(add(tp, app(Rp, sub(J[B.TOR], J[B.PEL]))), app(Rt, sub(J[B.BRU], J[B.TOR]))), q = add(tp, app(Rp, sub(gezogen(d), J[B.PEL])));
  const R = mul(inv(Rb), mul(Rp, eul([PI + NEIG, 0, 0]))); return { at: add(J[B.BRU], app(inv(Rb), sub(q, tb))), r: [PI + Math.asin(cl2(R[5])), Math.atan2(-R[2], -R[8]), Math.atan2(-R[3], -R[4])] };
};
// Ein Atemzug: schneller ein, laenger aus
const atem = (s, takt) => { const u = s / takt - Math.floor(s / takt); return u < 0.4 ? sm(u, 0, 0.4) : 1 - sm(u, 0.4, 1); };
const atme = (p, a, k = 1) => { p.bru[0] -= 0.030 * k * a; p.head[0] += 0.018 * k * a; const h = 0.045 * k * a; p.cL = [(p.cL?.[0] || 0) + h, p.cL?.[1] || 0]; p.cR = [(p.cR?.[0] || 0) + h, p.cR?.[1] || 0]; };

export function darbietungen(once, loop, hutSh) {
  // ---------- ziehen: Der Ritter steht mit gesenktem Kopf, hebt ihn, blickt geradeaus und zieht das Schwert (5 s) ----------
  // 0 bis 1,3 atmen · 1,3 bis 2,6 Kopf heben · 2,6 bis 3,0 Blick halten · 3,0 bis 3,6 Hand ans Heft, nachgreifen · 3,6 bis 4,4 ziehen und Schritt vor · bis 5 in der Hut stehen
  const D = 5, t = s => s / D, GRIFF = t(3.32), h = {}; hutSh(h, 0);
  const stand = p => {
    p.fL = [0.070, 0.045, 0.012, 0, 0.20]; p.fR = [-0.072, 0.045, -0.014, 0, -0.30]; p.kL = [0.22, 0, 1]; p.kR = [-0.40, 0, 1];
    p.pel = [-0.020, -0.012, 0]; p.pelR = [0.01, -0.05, 0.035]; p.tor = [0.06, 0.02, -0.045]; p.bru = [0.13, 0.01, -0.01]; p.nek = [0.10, 0, 0]; p.head = [0.46, 0.07, 0.03]; p.cL = [-0.05, 0.05]; p.cR = [-0.05, 0.05];
    p.hR = [-0.158, 0.408, 0.040]; p.eR = [-0.6, -0.2, -1]; p.hL = [0.170, 0.495, 0.110]; p.eL = [1, -0.5, -0.5]; p.tl = { r: [0.06, 0.85, 0] }; p.tr = { at: HEFT, r: [PI + NEIG, 0, 0], gR: 0 }; p.cape = [0.08, 0, 0.04];
  };
  const wach = { pel: [-0.006, -0.004, 0], pelR: [0, -0.02, 0.010], tor: [0.00, 0.00, -0.010], bru: [-0.02, 0, 0], nek: [0, 0, 0], head: [-0.02, 0, 0], cL: [0, 0], cR: [0, 0] };
  const ziehen = schluessel(stand, [
    [t(1.30), 'h', {}],
    [t(1.48), 'h', { bru: [0.09, 0.01, -0.01], head: [0.49, 0.07, 0.03] }], // Luft holen, der Kopf zoegert noch
    [t(2.05), '', { ...wach, bru: [0.02, 0, 0], nek: [0.05, 0, 0], head: [0.24, 0.02, 0.01] }],
    [t(2.60), 'h', { ...wach, head: [-0.05, 0, 0] }],
    [t(2.82), 'h', wach],
    [t(3.02), 'h', { ...wach, hR: [-0.150, 0.425, 0.060] }], // der Blick steht, erst jetzt kommt die Hand
    [GRIFF, 'h', { ...wach, pel: [0.004, -0.010, 0.002], pelR: [0.02, 0.10, 0], tor: [0.06, 0.13, 0.02], bru: [0.05, 0.05, 0], head: [-0.09, -0.27, 0], hR: HEFT, eR: [-0.7, -0.3, 0.6], cR: [0, 0.18], hL: [0.172, 0.500, 0.085], tl: { r: [0.06, 1.00, 0] } }],
    [t(3.58), 'h', { ...wach, pel: [0.010, -0.020, 0.000], pelR: [0.03, 0.16, 0], tor: [0.08, 0.17, 0.03], bru: [0.06, 0.07, 0], head: [-0.13, -0.39, 0], eR: [-0.7, -0.2, 0.6], cR: [0, 0.22], hL: [0.170, 0.490, 0.070], tl: { r: [0.10, 1.10, 0] }, tr: { at: gezogen(-0.006), r: [PI + NEIG, 0, 0] } }], // nachgreifen: die Faust drueckt kurz nach unten
    [t(3.86), 'w', { pel: [0.006, -0.018, 0.012], pelR: [0.01, 0.00, 0], tor: [0.02, 0.02, 0], bru: [-0.02, 0.00, 0], nek: [0, 0, 0], head: [-0.02, -0.02, 0], eR: [-1, 0.2, 0.4], cR: [0.12, 0.12], hL: [0.165, 0.520, 0.110], tl: { r: [0.05, 0.90, 0] }, tr: { at: gezogen(0.10, -0.060, 0.190), r: [3.05, 0.02, -0.05] }, cape: [0.10, 0.03, 0.06] }],
    [t(4.10), '', { pel: [0.004, -0.030, 0.004], pelR: [0.03, -0.24, 0], tor: [0.03, -0.12, -0.02], bru: [-0.02, -0.06, 0], nek: [0, 0, 0], head: [-0.02, 0.40, 0], eR: [-1, -0.2, -0.1], cR: [0.08, 0.04], hL: [0.110, 0.620, 0.165], tl: { r: [0.04, 0.62, 0] }, tr: { at: [-0.150, 0.800, 0.230], r: [1.45, -0.30, 0.02] }, cape: [0.20, 0.06, 0.12] }],
    [t(4.38), '', { pel: h.pel, pelR: [0.05, -0.37, 0.01], tor: [0.11, -0.08, 0], bru: [0.04, -0.03, 0], nek: [0, 0, 0], head: [-0.09, 0.45, 0], eR: h.eR, cR: [0, 0], hL: [0.050, 0.700, 0.212], eL: h.eL, tl: { r: [0.04, 0.32, 0.02] }, tr: { at: [-0.186, 0.690, 0.105], r: [0.30, 0.02, 0.05] }, cape: [0.18, 0, 0.09] }],
  ], {
    vor: { pelR: 0.012, pel: 0.008, tor: 0.006 }, ende: { ...Object.fromEntries(['pel', 'pelR', 'tor', 'bru', 'head', 'hL', 'eL', 'eR', 'tl', 'cape'].map(k => [k, h[k]])), nek: [0, 0, 0], cL: [0, 0], cR: [0, 0], tr: { at: h.hR, r: h.tr.r } },
    tritte: { fL: [[t(3.80), t(4.12), { x: 0.066, z: 0.092, dreh: 0.08 }, 0.028]], fR: [[t(4.14), t(4.44), { x: -0.078, z: -0.088, dreh: -0.62 }, 0.024]] },
    nach: (p, u) => {
      const s = u * D;       atme(p, atem(s, 2.6), s < 1.3 ? 1.25 : 0.8 - 0.4 * sm(s, 3.0, 3.4) + 0.5 * sm(s, 4.4, 4.8)); p.pel[0] += 0.0025 * sin(s * 1.9) * (1 - sm(s, 3, 3.4)); p.tr.r = p.tr.r.map((v, i) => v + (i === 0 ? 0.05 * nach(u, t(4.38), 9, 16) : 0)); becken(p, p.pel[1], 0.995, 0.002);
      const zug = s - 3.60, d = zug > 0 ? 0.27 * Math.min(1, zug / 0.24) ** 1.6 : 0, k = sm(s, 3.75, 3.97), w = steckt(p, d); // erst entlang der Scheide, dann frei in die Hut
      if (u < GRIFF) { const n = sm(s, 3.02, 3.32); p.hR = p.hR.map((v, i) => v + (w.at[i] - v) * n); p.tr = { b: B.PEL, p: HEFT, r: [PI + NEIG, 0, 0] }; } // vor dem Griff steckt das Schwert, die Hand ist frei
      else if (k < 1) p.tr = { ...p.tr, at: w.at.map((v, i) => v + (p.tr.at[i] - v) * k), r: w.r.map((v, i) => v + (p.tr.r[i] - v) * k) };
    },
  });
  once('ziehen', D, t(3.86), ziehen, { n: 80, arm: 1, neu: 1 });

  // ---------- deckung: Der Verteidiger schaut hinaus, sieht ein Geschoss kommen, reisst den Schild hoch und duckt sich (3,4 s) ----------
  // 0 bis 0,9 Ausschau · 0,9 bis 1,6 erstarren, dem Geschoss von rechts vorn nachsehen · 1,6 bis 1,95 Schild hoch, ducken · 1,97 Einschlag · 2,7 bis 3,4 ueber den Schildrand spaehen
  const E = 3.4, z = s => s / E, SPIESS = [-0.215, 0.655, 0.115, 1];
  const wacht = p => {
    p.fL = [0.074, 0.045, 0.060, 0, 0.16]; p.fR = [-0.080, 0.045, -0.050, 0, -0.42]; p.kL = [0.25, 0, 1]; p.kR = [-0.45, 0, 1];
    p.pel = [-0.012, -0.014, -0.004]; p.pelR = [0.02, -0.10, 0.02]; p.tor = [0.05, 0.03, -0.02]; p.bru = [0.03, 0.02, 0]; p.nek = [0.03, 0, 0]; p.head = [-0.04, -0.26, 0]; p.cL = [0, 0]; p.cR = [0, 0];
    p.tr = { at: SPIESS, r: [0.03, 0, 0.02], m: 1, gR: 0 }; p.eR = [-0.8, -0.9, -0.3]; p.hL = [0.150, 0.560, 0.150]; p.eL = [1, -0.7, -0.3]; p.tl = { r: [0.03, 0.62, 0] }; p.cape = [0.12, 0, 0.06];
  };
  const geduckt = { pel: [0.004, -0.165, -0.030], pelR: [0.20, -0.16, 0], tor: [0.34, 0.04, 0], bru: [0.20, 0.02, 0], nek: [0.12, 0, 0], head: [0.20, 0.06, 0.04], cL: [0.30, 0.10], cR: [0.26, 0.05], tr: { at: SPIESS, gR: -0.115 }, eR: [-1, -0.3, -0.3], hL: [0.025, 1.005, 0.060], eL: [1, 0.1, 0.1], tl: { r: [-1.52, 0.10, 0] }, cape: [0.34, 0, 0.14] };
  for (const klinge of [0, 1]) once(klinge ? 'deckungK' : 'deckung', E, z(1.97), schluessel(wacht, [ // deckungK: mit Schwert oder Kolben, figures.js waehlt sie selbst
    [z(0.10), 'h', {}],
    [z(0.72), 'h', { pel: [0.010, -0.012, 0.000], pelR: [0.02, -0.06, -0.015], tor: [0.05, 0.05, 0.01], head: [-0.05, 0.24, 0] }], // Blick wandert, Gewicht aufs andere Bein
    [z(0.92), 'h', { pel: [0.010, -0.012, 0.000], pelR: [0.02, -0.06, -0.015], tor: [0.05, 0.05, 0.01], head: [-0.04, 0.20, 0] }],
    [z(1.12), 'h', { pel: [0.004, -0.016, -0.008], pelR: [0.00, -0.16, 0], tor: [-0.02, -0.06, 0], bru: [-0.05, -0.04, 0], nek: [-0.06, 0, 0], head: [-0.24, -0.42, 0.03], cL: [0.10, 0], cR: [0.08, 0], hL: [0.150, 0.575, 0.155] }], // gesehen: der Kopf fliegt herum, der Koerper erstarrt
    [z(1.55), '', { pel: [-0.004, -0.030, -0.022], pelR: [-0.02, -0.12, 0], tor: [-0.07, 0.00, 0], bru: [-0.09, 0.00, 0], nek: [-0.10, 0, 0], head: [-0.36, 0.02, 0], cL: [0.16, 0], cR: [0.12, 0], hL: [0.140, 0.610, 0.175], tl: { r: [-0.06, 0.52, 0] } }],
    [z(1.80), 'x', { ...geduckt, pel: [0.002, -0.120, -0.030], tor: [0.22, 0.04, 0], head: [0.06, 0.04, 0.02], hL: [0.030, 0.990, 0.110], tl: { r: [-1.22, 0.12, 0] } }],
    [z(1.95), 'h', geduckt],
    [z(2.10), 'h', { ...geduckt, pel: [0.002, -0.195, -0.040], tor: [0.40, 0.05, 0.02], head: [0.26, 0.08, 0.06], hL: [0.025, 0.985, 0.050], tl: { r: [-1.66, 0.10, 0.04] } }], // der Einschlag drueckt ihn tiefer
    [z(2.65), 'h', { ...geduckt, pel: [0.004, -0.172, -0.030] }],
    [z(3.08), 'h', { ...geduckt, pel: [0.000, -0.105, -0.016], pelR: [0.12, -0.18, 0], tor: [0.20, -0.02, 0], bru: [0.10, 0, 0], nek: [0, 0, 0], head: [-0.30, 0.14, 0], cL: [0.14, 0.05], cR: [0.12, 0], tr: { at: SPIESS, gR: -0.06 }, hL: [0.075, 0.745, 0.215], tl: { r: [-0.34, 0.34, 0] } }],
  ], {
    vor: { pelR: 0.010, pel: 0.012, tor: 0.006 }, ende: { ...geduckt, pel: [0.000, -0.095, -0.014], pelR: [0.10, -0.18, 0], tor: [0.17, -0.02, 0], bru: [0.08, 0, 0], nek: [0, 0, 0], head: [-0.27, 0.20, 0], cL: [0.08, 0.05], cR: [0.06, 0], tr: { at: SPIESS, gR: -0.05 }, hL: [0.080, 0.730, 0.212], tl: { r: [-0.28, 0.36, 0] } },
    tritte: { fR: [[z(1.40), z(1.66), { z: -0.105, x: -0.088 }, 0.018], [z(1.70), z(1.92), { roll: 0.45 }, 0], [z(2.72), z(3.05), { roll: 0.20 }, 0]] },
    nach: (p, u) => {
      const s = u * E, a = 0.028 * nach(u, z(1.97), 19, 9), b = 0.010 * sm(s, 2.05, 2.2) * (1 - sm(s, 2.6, 2.9)) * sin(s * 47); atme(p, atem(s, s < 1.6 ? 2.4 : 0.9), s < 0.9 ? 1 : 1 - sm(s, 0.9, 1.1) + 0.9 * sm(s, 2.1, 2.5));
      p.tl.r[0] += 3 * a + b; p.hL[1] += 0.4 * a; p.tor[0] += a; p.head[2] += b;
      if (klinge) { const w = sm(s, 1.55, 1.88) * (1 - 0.6 * sm(s, 2.65, 3.08)), c = 0.012 * atem(s, 2.4) * (1 - w); p.tr = { at: [-0.178 + 0.010 * w, 0.520 + 0.010 * w + c, 0.095 - 0.050 * w], r: [0.62 - 0.55 * w + 0.6 * a, 0.05, 0.10 + 0.12 * w], gR: 0 }; p.eR = [-0.8, -0.5, -0.8]; }
      becken(p, p.pel[1], 0.995, 0.002);
    },
  }), { n: 60, arm: 1, neu: 1 });

  // ---------- mauern: Der Maurer hebt einen Stein vom Stapel, setzt ihn auf die Mauer, rueckt ihn zurecht, klopft zweimal und prueft die Flucht (4,8 s, Schleife) ----------
  // Der Stein (X1) kommt vom Stapel rechts vorn (Mitte 0,15 hoch) und bleibt auf der Mauer liegen: Oberkante der Lage darunter auf 0,377, Steinmitte bei x 0,02, z 0,30. Er verschwindet im letzten Augenblick, der naechste liegt dann auf dem Stapel.
  const M = 4.8, q = s => s / M, STAPEL = [-0.130, 0.150, 0.245], LAGE = [0.020, 0.420, 0.300], BREIT = 0.078, WEG = 4.62;
  const misch = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), haende = (o, r) => [1, -1].map(e => [...add(o, app(eul(r), [e * BREIT, -0.012, -0.012])), 1]);
  const guertel = p => { const R = eul(p.pelR); return [add(add(J[B.PEL], p.pel), app(R, sub([-0.118, 0.395, 0.015], J[B.PEL]))), [p.pelR[0] + 0.12, p.pelR[1], p.pelR[2]]]; }; // der Hammer haengt mit dem Kopf in der Schlaufe
  const HOCH = { at: [-0.060, 0.605, 0.130], r: [0.72, -0.08, 0] }, AUF = { at: [-0.012, 0.516, 0.150], r: [1.56, -0.12, 0] }, st = (at, r = [0, 0, 0]) => ({ at, r }), F = [0.095, 0.545, 0.150];
  const steh = p => {
    p.fL = [0.086, 0.045, 0.035, 0, 0.24]; p.fR = [-0.096, 0.045, -0.030, 0, -0.40]; p.kL = [0.35, 0, 1]; p.kR = [-0.45, 0, 1]; p.pel = [-0.010, -0.018, -0.006]; p.pelR = [0.06, -0.14, 0]; p.tor = [0.14, -0.12, 0]; p.bru = [0.08, -0.03, 0]; p.nek = [0.06, 0, 0]; p.head = [0.22, -0.22, 0]; p.cL = [0, 0]; p.cR = [0, 0];
    p.hL = [0.110, 0.440, 0.140, 1]; p.hR = [-0.170, 0.420, 0.090, 1]; p.eL = [1, -0.4, -0.7]; p.eR = [-1, -0.4, -0.7]; p.x1 = st(STAPEL, [0, 0.24, 0]); p.tr = { at: HOCH.at, r: HOCH.r }; p.cape = [0.12, 0, 0.05];
  };
  const tief = { pel: [-0.028, -0.200, -0.052], pelR: [0.34, -0.20, 0], tor: [0.42, -0.12, 0.02], bru: [0.16, -0.05, 0], nek: [0, 0, 0], head: [-0.16, -0.04, 0], cL: [0.02, 0.20], cR: [0.02, 0.20], cape: [0.34, 0, 0.10] };
  const setzt = { pel: [0.006, -0.046, 0.010], pelR: [0.14, 0.02, 0], tor: [0.28, 0.03, 0], bru: [0.12, 0.01, 0], nek: [0.06, 0, 0], head: [0.20, 0.00, 0], cL: [0, 0.16], cR: [0, 0.16], x1: st(LAGE, [0, 0.10, 0]) };
  const klopft = { ...setzt, pel: [-0.004, -0.030, 0.004], pelR: [0.10, -0.06, 0], tor: [0.22, -0.02, 0], x1: st(LAGE, [0, 0, 0]), cR: [0.05, 0.05] };
  loop('mauern', M, schluessel(steh, [
    [q(0.52), 'h', tief],
    [q(0.68), 'h', { ...tief, pel: [-0.026, -0.188, -0.060], tor: [0.38, -0.12, 0.02], cL: [-0.06, 0.20], cR: [-0.06, 0.20], x1: st([-0.130, 0.156, 0.243], [0, 0.22, 0.05]) }], // Gewicht pruefen: erst eine Kante, dann der ganze Stein
    [q(1.22), '', { pel: [-0.004, -0.022, -0.034], pelR: [-0.04, -0.06, 0], tor: [0.00, -0.04, 0], bru: [0.02, 0, 0], nek: [0.04, 0, 0], head: [0.24, 0.02, 0], cL: [-0.10, 0.06], cR: [-0.10, 0.06], x1: st([-0.035, 0.505, 0.195], [0.10, 0.10, 0]), cape: [0.06, 0, 0.05] }],
    [q(1.46), '', { pel: [0.002, -0.026, -0.010], pelR: [0.02, 0.02, 0], tor: [0.12, 0.02, 0], bru: [0.06, 0, 0], head: [0.26, 0.02, 0], x1: st([0.012, 0.512, 0.268], [0.06, 0.12, 0]) }],
    [q(1.80), 'x', setzt],
    [q(1.92), 'h', { ...setzt, pel: [0.006, -0.054, 0.014], tor: [0.31, 0.03, 0] }],
    [q(2.10), 'h', { ...setzt, tor: [0.30, 0.08, 0], x1: st([0.032, 0.420, 0.300], [0, 0.02, 0]) }], // zu weit nach links …
    [q(2.32), 'h', { ...setzt, tor: [0.29, 0.01, 0], x1: st([0.018, 0.420, 0.300], [0, -0.03, 0]), head: [0.22, 0, 0.08] }], // … und zurueck
    [q(2.50), 'h', { ...klopft, x1: st(LAGE) }],
    [q(2.72), '', klopft],
    [q(2.94), 'h', { ...klopft, tor: [0.17, -0.07, -0.02], tr: HOCH }],
    [q(3.08), 'x', { ...klopft, tr: AUF }],
    [q(3.26), 'h', { ...klopft, tor: [0.18, -0.06, -0.02], tr: { at: [-0.050, 0.585, 0.135], r: [0.92, -0.08, 0] } }],
    [q(3.40), 'x', { ...klopft, tr: AUF }],
    [q(3.56), 'h', { ...klopft, tr: { at: [-0.030, 0.545, 0.140], r: [1.30, -0.10, 0] } }],
    [q(3.86), '', { ...klopft, pel: [0.010, -0.050, 0.000], tor: [0.30, 0.04, 0.10], head: [0.10, 0.10, 0.16], cR: [0, 0], hR: [-0.150, 0.445, 0.080, 1], hL: [0.090, 0.480, 0.262, 1] }],
    [q(4.06), 'h', { ...klopft, pel: [0.026, -0.078, 0.006], pelR: [0.16, 0.06, 0.03], tor: [0.36, 0.08, 0.16], bru: [0.14, 0.02, 0.06], nek: [0, 0, 0.06], head: [-0.02, 0.14, 0.24], cR: [0, 0], hR: [-0.140, 0.450, 0.100, 1], hL: [0.125, 0.478, 0.268, 1] }], // ein Auge an der Kante entlang
    [q(4.32), 'h', { ...klopft, pel: [0.024, -0.074, 0.006], pelR: [0.16, 0.05, 0.03], tor: [0.35, 0.07, 0.15], bru: [0.13, 0.02, 0.05], nek: [0, 0, 0.05], head: [0.00, 0.06, 0.20], cR: [0, 0], hR: [-0.140, 0.450, 0.100, 1], hL: [0.135, 0.478, 0.262, 1] }],
  ], {
    vor: { pelR: 0.010, pel: 0.012, tor: 0.006 }, ende: { x1: st(LAGE) }, tritte: { fR: [[q(0.10), q(0.45), { roll: 0.42 }, 0], [q(0.80), q(1.15), { roll: 0 }, 0], [q(3.80), q(4.05), { roll: 0.22 }, 0], [q(4.36), q(4.62), { roll: 0 }, 0]] },
    nach: (p, u) => {
      const s = u * M, o = s < WEG ? p.x1.at : STAPEL, r = s < WEG ? p.x1.r : [0, 0.24, 0], [gl, gr] = haende(o, r), [ga, gw] = guertel(p), k = sm(s, 2.66, 2.92) * (1 - sm(s, 3.58, 3.82)), hand = [...ga, 1];
      const lose = (a, b, x) => [...misch(a.slice(0, 3), b.slice(0, 3), x), 1], ein = sm(s, 0.22, 0.52), F3 = [o[0] + 0.050, o[1] + 0.056, o[2] - 0.010, 1]; // F3: die linke Hand haelt den Stein beim Klopfen von oben
      p.hL = s < 0.52 ? lose(p.hL, gl, ein) : s < 2.34 ? gl : s < 3.62 ? lose(gl, F3, sm(s, 2.34, 2.62)) : s < 4.36 ? lose(F3, p.hL, sm(s, 3.62, 3.90)) : p.hL;
      p.hR = s < 0.52 ? lose(p.hR, gr, ein) : s < 2.36 ? gr : s < 2.70 ? lose(gr, hand, sm(s, 2.36, 2.64)) : s > 3.80 ? lose(hand, p.hR, sm(s, 3.80, 4.02)) : p.hR;
      p.tr = { at: [...misch(ga, p.tr.at, k), 1], r: misch(gw, p.tr.r, k), m: 1, gR: s >= 2.66 && s <= 3.80 ? 0 : null }; p.x1 = { at: [...o, 1], r, m: 1, s: s < WEG - 0.07 ? 1 : 0 };
      const a = nach(u, q(3.08), 26, 22) + nach(u, q(3.40), 26, 22); p.tr.r[0] -= 0.10 * Math.abs(a); p.head[0] += 0.012 * a; atme(p, atem(s, 1.6), 0.6); becken(p, p.pel[1], 0.995, 0.002);
    },
  }), { n: 76, hit: q(3.08), neu: 1 });
}
