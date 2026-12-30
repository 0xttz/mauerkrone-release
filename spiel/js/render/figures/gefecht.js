// Bewegungen fuer die Schlachtreihe: rueckwaerts und seitwaerts gehen, das Gesicht zum Feind. Sie entstehen aus der Kampfhaltung jeder Truppe und jeder Schule, die Waffe bleibt also, wo sie in der Hut steht.
// Takt wie bei jeder Gangart: gait = Weg je Doppelschritt. Die Richtung steht in weg = [nach links, nach vorn] und gilt gegen die Blickrichtung der Figur.
import { pose } from './rig.js';
import { kopie } from './stil-kit.js';
import { ARMED_BACKSTEP, knoechel, becken, fussbahn } from './bewegung.js';

const min = Math.min, max = Math.max, PI = Math.PI, sign = Math.sign, cl = (v, a, b) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, C = u => Math.cos(2 * PI * u), S = u => Math.sin(2 * PI * u), wrap = u => u - Math.floor(u);

// Ein Fuss: steht von 0 bis anteil in der Welt still, danach schwingt er dem Koerper nach. ort = Mitte seines Weges unter dem Koerper, dreh nach aussen
// setz = Neigung beim Aufsetzen (> 0 Ballen zuerst), ab = Neigung beim Abheben (< 0 ueber die Ferse), knick = Neigung mitten im Schwung
function tritt(o, ort, dreh, u) {
  u = wrap(u); const { gait: g, anteil: a, weg, heb, setz, ab, knick } = o, D = 1 - a, start = g * a / 2, leg = (s, r, h = 0) => knoechel(ort[0] + weg[0] * s, ort[1] + weg[1] * s, dreh, r, h);
  if (u < a) return leg(start - g * u, setz * (1 - sm(u, 0, 0.22 * a)) + ab * sm(u, 0.80 * a, a)); // steht: der Koerper zieht darueber weg
  const q = (u - a) / D, welt = g * sm(q, 0.04, 0.96), r = q < 0.5 ? ab + (knick - ab) * sm(q, 0, 0.5) : knick + (setz - knick) * sm(q, 0.5, 1); return leg(start - g * u + welt, r, heb * (4 * q * (1 - q)) ** 0.8);
}
const ARTEN = {
  rueck: { gait: 0.60, anteil: 0.58, weg: [0, -1], heb: 0.030, setz: 0.36, ab: -0.10, knick: 0.30, vor: 0.045, sway: 0.016, hip: 0.07, roll: 0.035, bob: 0.007, tief: -0.022 },
  seitL: { gait: 0.38, anteil: 0.60, weg: [1, 0], heb: 0.034, setz: 0.04, ab: 0.10, knick: 0.20, vor: 0.072, sway: 0.010, hip: 0.03, roll: 0.030, bob: 0.008, tief: -0.030 },
};
ARTEN.seitR = { ...ARTEN.seitL, weg: [-1, 0] };
export const GEFECHT = Object.keys(ARTEN);

// geste = Kampfhaltung (Eintrag aus CLIPS), art aus GEFECHT, zieh rechnet Bewegungen im alten Mass um
export function weichen(geste, art, zieh) {
  const o = ARTEN[art]; let H = null; const hut = () => { const p = pose(); p.arm = geste.arm || 0; geste.f(p, 0); if (!geste.neu) zieh(p); return p; };
  // Use the same personal lead-foot preference when stepping back from a halt.
  const arm = art === 'rueck' && geste.arm ? ARMED_BACKSTEP : geste.arm || 0;
  return { id: geste.id + art, gait: o.gait, weg: o.weg, dur: o.gait / 1.1, loop: true, n: 20, neu: 1, arm, f: (p, u) => {
    H ||= hut(); const h = kopie(H), v = sign(h.fL[2] - h.fR[2]) || 1, x = f => sign(f[0]) * cl(Math.abs(f[0]), 0.050, 0.085), dl = cl(h.fL[4] || 0, -0.1, 0.5), dr = cl(h.fR[4] || 0, -0.6, 0.1); Object.assign(p, h); // v: 1 = linker Fuss vorn
    p.fL = tritt(o, [x(h.fL), o.vor * v], dl, u); p.fR = tritt(o, [x(h.fR), -o.vor * v], dr, u + 0.5); const m = o.anteil / 2, li = C(u - m), dreh = o.hip * S(u - m) * (o.weg[1] || 1); // li: 1 = Stand auf dem linken Bein
    p.pel = [h.pel[0] + o.sway * li, cl(h.pel[1], -0.10, o.tief), h.pel[2]]; p.pelR = [h.pelR[0], h.pelR[1] + dreh, (h.pelR[2] || 0) + o.roll * li]; p.tor = [h.tor[0] + 0.012 * C(2 * (u - m) - 0.1), h.tor[1] - dreh * 0.8, (h.tor[2] || 0) - o.roll * 1.1 * li]; p.head = [h.head[0] - 0.010 * C(2 * (u - m) - 0.15), h.head[1] - dreh * 0.2, (h.head[2] || 0) + o.roll * 0.1 * li];
    becken(p, p.pel[1] - o.bob * C(2 * (u - m) + 0.5), 0.990, 0.003); const c = h.cape || [0.1, 0, 0.05]; p.cape = [max(0.02, c[0] - 0.05 + 0.03 * C(2 * u)), 0.05 * li - 0.06 * o.weg[0], c[2]];
  } };
}

// ---------- Schleifen je Waffe ----------
// Fuss aus einzelnen Auftritten: T = [[von, bis, x, z, dreh], …] in Anteilen der Schleife, z = Mitte des Weges unter dem Koerper. Dazwischen schwingt er, die Ferse setzt zuerst auf
const auftritte = (T, g, heb = 0.03, ab = 0.55, setz = -0.18) => { // Ort in der Welt: der Koerper steht zur Zeit u bei g · u
  const W = T.map(([a, b, x, z, d]) => ({ a, b, x, z: g * (a + b) / 2 + z, d })), n = W.length, neig = (s, u) => setz * (1 - sm(u, s.a, s.a + 0.18 * (s.b - s.a))) + ab * sm(u, s.a + 0.62 * (s.b - s.a), s.b);
  return u => { u = wrap(u); for (const r of [0, 1, -1]) for (const s of W) { const v = u + r; if (v >= s.a && v <= s.b) return knoechel(s.x, s.z - g * v, s.d, neig(s, v)); } // steht
    for (const r of [0, 1]) for (let i = 0; i < n; i++) { const v = u + r, s = W[i], t = i + 1 < n ? W[i + 1] : { ...W[0], a: W[0].a + 1, z: W[0].z + g }; if (v < s.b || v > t.a) continue; const q = (v - s.b) / (t.a - s.b), k = sm(q, 0.04, 0.96), w = q < 0.7 ? ab * (1 - sm(q, 0.1, 0.7)) + setz * 0.3 * sm(q, 0.3, 0.7) : setz * (0.3 + 0.7 * sm(q, 0.7, 1)); return knoechel(s.x + (t.x - s.x) * k, s.z + (t.z - s.z) * k - g * v, s.d + (t.d - s.d) * k, w, heb * (4 * q * (1 - q)) ** 0.7); } };
};
const huegel = (u, a, b, c, d) => sm(u, a, b) * (1 - sm(u, c, d)); // steigt von a bis b, faellt von c bis d
export const WAFFEN = ['O', 'Sh', 'Ow', 'Sp', 'Sf', 'Pk', 'Th', 'Bw', 'Xb', 'Bn', 'Ld', 'Fb', 'Sd']; // O = nichts in der Hand
const STANGE = { Sp: 1, Sf: 1, Pk: 1 }, SCHILD = { Sh: 1, Sp: 1 };
// Waffe gesenkt in der schwingenden Hand, der Schild haengt am Arm. alt = Haltung aus der Laufbewegung der Truppe, wo die Hand nicht frei ist
function gesenkt(s, p, u, alt) {
  const nimm = () => { for (const k of ['aL', 'aR', 'hL', 'hR', 'eL', 'eR', 'tr', 'tl', 'x1', 'x2', 'x3']) p[k] = alt[k]; }, w = C(u);
  if (s === 'O') return; if (s === 'Bn' || s === 'Ld' || s === 'Fb' || s === 'Bw') return nimm();
  if (SCHILD[s]) { p.tl = { r: [0.10, 1.05, 0] }; p.hL = [max(0.150, p.hL[0]), p.hL[1] + 0.03, p.hL[2] * 0.6 + 0.02]; }
  if (s === 'Xb') p.x1 = alt.x1; p.hR = [min(-0.165, p.hR[0]), p.hR[1], p.hR[2]];
  p.tr = STANGE[s] ? { r: [PI / 2 + 0.06 + 0.03 * w, 0.03, 0], m: 1, gR: s === 'Pk' ? 0.10 : 0 } : s === 'Th' || s === 'Sd' || s === 'Xb' ? { r: [PI / 2 + 0.16 + 0.10 * w, 0.06, 0], m: 1, gR: 0 } : { r: [2.42 + 0.22 * w, -0.10, 0.06], gR: 0 };
}

export function gefecht(CLIPS, gang) {
  const lauf = CLIPS.run, SCHWER = { gait: 1.12, anteil: 0.42, auf: -0.06, ab: 0.95, sohle: 0.50, kick: 1.05, heb: 0.045, x: 0.040, dreh: 0.16, low: 0.034, bob: 0.014, lean: 0.17, sway: 0.016, roll: 0.045, hip: 0.10, tw: 0.13, arm: 0.42, el: 0.95, beug: 0.25, spreiz: 0.18, kopf: 0.85, lauf: 1 }, schwer = gang(SCHWER), stapf = (p, u) => { lauf.f(p, u); const q = pose(); schwer(q, u); for (const k of ['pel', 'pelR', 'tor', 'bru', 'nek', 'head', 'fL', 'fR', 'kL', 'kR', 'cape']) p[k] = q[k]; }, // Arme aus dem Lauf, Beine und Rumpf schwer
    legt = (id, o) => { CLIPS[id] = { id, loop: true, neu: 1, ...o }; }, halt = (s, u) => { const p = pose(), c = CLIPS['run' + s]; p.arm = c?.arm || 0; (c || lauf).f(p, u); return p; };
  for (const s of WAFFEN) {
    const arm = s === 'O' ? 0 : 1;
    // Flight loops cover three strides. Heavy troops retain their shorter steps.
    for (const [id, distance, legs] of [['flucht', lauf.gait, lauf.f], ['fluchtS', SCHWER.gait, stapf]]) {
      const base = id + s, variants = STANGE[s] || SCHILD[s] ? [base, base + 'Drive', base + 'Right'] : [base];
      for (const name of variants) legt(name, { gait: distance * 3, dur: distance * 3 / 2.2, n: 48, arm, f: (p, u) => {
        const step = u * 3;
        legs(p, step);
        gesenkt(s, p, step, halt(s, step));
        // Keep the planted feet and stride length identical across all three runs.
        const drive = name === variants[1], right = name === variants[2];
        const glance = drive ? 0 : right ? -huegel(u, 0.06, 0.20, 0.26, 0.40) : huegel(u, 0.34, 0.45, 0.60, 0.74);
        const turn = Math.abs(glance);
        p.tor = [p.tor[0] + (drive ? 0.18 : right ? 0.025 : 0.07) - 0.05 * turn,
          p.tor[1] * (1 - 0.4 * turn) + (right ? 0.24 : 0.34) * glance, p.tor[2]];
        p.bru = [0.04, 0.20 * glance, 0];
        p.nek = [0, 0.24 * glance, 0];
        p.head = [p.head[0] - (drive ? 0.11 : 0.05) - 0.02 * turn, p.head[1] * (1 - turn) + 0.86 * glance, p.head[2] - 0.10 * glance];
        if (drive) {
          // Carry the weight closer with bent elbows and a shorter backswing.
          p.hL[1] += 0.045; p.hL[2] *= 0.74;
          p.hR[1] += 0.035; p.hR[2] *= 0.80;
        }
      } });
      if (variants.length > 1) CLIPS[base].flightVariants = variants;
    }
    // ---------- hinken: das linke Bein traegt kaum. Kurzer Tritt links, der Rumpf faellt hinueber, das rechte Bein holt nach. Die Stange wird zum Stock. Der Schritt ist so lang wie beim Gehen, damit Verwundete in der Truppe mitkommen ----------
    const g = 1.22, hL = fussbahn({ gait: g, anteil: 0.47, x: 0.052, dreh: 0.24, heb: 0.032, auf: -0.12, ab: 0.60, kick: 0.9, weit: -0.02 }), hR = fussbahn({ gait: g, anteil: 0.545, x: 0.046, dreh: 0.14, heb: 0.030, auf: -0.24, ab: 0.95, kick: 1.05, weit: -0.01 }), stock = auftritte([[0, 0.36, -0.235, 0.075, 0]], g, 0.03, 0, 0);
    legt('hinken' + s, { gait: g, dur: g / 1.3, n: 32, arm, f: (p, u) => {
      const r5 = hR(u - 0.455); p.fL = hL(u).slice(0, 5); p.fR = [-r5[0], r5[1], r5[2], r5[3], -r5[4]]; p.kL = [0.12, 0, 1]; p.kR = [-0.15, 0, 1]; const l = huegel(u, -0.06, 0.12, 0.26, 0.44) + sm(u, 0.94, 1.12), r = 1 - l, c = C(u - 0.12); // l: das kranke Bein traegt
      p.pel = [0.030 * l - 0.022 * r, 0, -0.006 - 0.012 * l]; p.pelR = [0.07 + 0.05 * l, -0.10 * c, 0.055 - 0.115 * l]; p.tor = [0.15 + 0.16 * l, 0.12 * c - 0.05, -0.04 - 0.17 * l]; p.bru = [0.07 + 0.06 * l, 0, -0.06 * l]; p.nek = [0.06, 0, 0]; p.head = [-0.16 + 0.10 * l, 0.06 - 0.03 * c, 0.04 + 0.12 * l];
      p.hL = [0.118, 0.452 - 0.012 * l, 0.075]; p.eL = [1, -0.1, -0.7]; p.aR = [0.05 + 0.28 * c, 0.12, 0.25, 0.42 + 0.12 * c]; p.hR = [-0.175, 0.455 + 0.010 * c, 0.020 + 0.055 * c]; p.eR = [-0.6, -0.3, -1]; // die linke Hand haelt den Schenkel
      if (STANGE[s]) { const f = stock(u), z = 0.105, a = Math.atan2(z - f[2], 0.60); p.hR = [-0.215, 0.60 * Math.cos(a) + f[1] - 0.045 + 0.004, z, 1]; p.eR = [-0.8, -0.8, -0.4]; p.tr = { r: [a, 0, 0], m: 1, gR: 0 }; if (s === 'Sp') { p.hL = [0.150, 0.470, 0.060]; p.tl = { r: [0.10, 1.05, 0] }; } } else if (s !== 'O') { const q = { ...p, hL: p.hL.slice(), hR: p.hR.slice() }; gesenkt(s, p, u - 0.12, halt(s, u)); if (s === 'Sh') p.hL = [0.150, 0.470, 0.060]; else if (s !== 'Bn' && s !== 'Ld' && s !== 'Fb' && s !== 'Bw') p.hL = q.hL; }
      becken(p, -0.012 - 0.036 * l, 0.992, 0.003); p.cape = [0.10 + 0.03 * c, 0.05 * l, 0.05];
    } });
    // ---------- torkeln: kaum noch bei Sinnen. Zwei ungleiche Doppelschritte, der Oberkoerper laeuft den Fuessen davon ----------
    const G = 0.92, tL = auftritte([[0, 0.29, 0.060, 0.010, 0.30], [0.47, 0.82, 0.125, -0.010, 0.42]], G, 0.024, 0.45, -0.05), tR = auftritte([[0.24, 0.54, -0.012, 0.020, -0.10], [0.76, 1.06, -0.090, 0.000, -0.36]], G, 0.028, 0.45, -0.05);
    legt('torkeln' + s, { gait: G, dur: G / 0.75, n: 44, arm, f: (p, u) => {
      p.fL = tL(u); p.fR = tR(u); p.kL = [0.22, 0, 1]; p.kR = [-0.22, 0, 1]; const a = S(u - 0.36), b = C(u - 0.62), c = S(2 * u + 0.1); // a: Schwanken zur Seite, b: vor und zurueck
      p.pel = [0.012 + 0.048 * a, 0, 0.014 * b]; p.pelR = [0.10 + 0.07 * b, 0.10 * c, -0.05 * a]; p.tor = [0.20 + 0.16 * b, 0.10 * S(u + 0.2) - 0.08 * c, -0.15 * S(u - 0.44)]; p.bru = [0.10 + 0.05 * b, 0, -0.06 * S(u - 0.48)]; p.nek = [0.10, 0, 0]; p.head = [0.12 + 0.13 * C(u - 0.74), 0.16 * S(u - 0.1), -0.16 * S(u - 0.52)];
      p.hL = [0.060, 0.545 + 0.010 * c, 0.135]; p.eL = [1, -0.3, 0.1]; p.hR = [-0.215 - 0.030 * a, 0.440 + 0.025 * b, 0.050 + 0.050 * C(u - 0.7)]; p.eR = [-0.8, 0, -0.7]; // die Linke presst den Leib
      if (s !== 'O') { const l = p.hL; gesenkt(s, p, u - 0.15, halt(s, u)); if (SCHILD[s]) { p.hL = [0.170, 0.470, 0.070]; p.tl = { r: [0.12, 1.0, 0.1] }; } else if (s !== 'Bn' && s !== 'Ld' && s !== 'Fb' && s !== 'Bw') p.hL = l; if (STANGE[s]) p.tr = { r: [PI / 2 + (s === 'Pk' ? 0.10 : 0.17) + 0.04 * c, 0.10 * a, 0], m: 1, gR: s === 'Pk' ? 0.10 : 0 }; }
      becken(p, -0.050 - 0.012 * c, 0.990, 0.003); p.cape = [0.12, 0.05 * a, 0.05];
    } });
    // ---------- jubel: zweimal stoesst die Waffe in den Himmel, dann ein Ruf in die Reihe ----------
    legt('jubel' + s, { dur: 3.0, n: 40, arm, f: (p, u) => {
      const h = huegel(u, 0.06, 0.16, 0.24, 0.36) + huegel(u, 0.38, 0.48, 0.58, 0.72), tief = huegel(u, 0.00, 0.05, 0.07, 0.14) + 0.7 * huegel(u, 0.30, 0.36, 0.39, 0.46), ruf = huegel(u, 0.74, 0.82, 0.90, 1.0), w = S(u * 2), x = 0.076;
      p.fL = knoechel(x, 0.030, 0.22, 0.34 * h); p.fR = knoechel(-x, -0.034, -0.34, 0.34 * h); p.kL = [0.25, 0, 1]; p.kR = [-0.35, 0, 1]; p.pel = [0.010 * w, 0, -0.004]; p.pelR = [0.02, 0.05 * w, 0.03 * w]; p.tor = [0.05 + 0.08 * tief - 0.13 * h, 0.10 * h + 0.26 * ruf, -0.02 * w]; p.bru = [0.02 - 0.09 * h - 0.06 * ruf, 0.06 * h, 0.04 * h]; p.head = [-0.02 - 0.20 * h - 0.10 * ruf, -0.10 * h + 0.42 * ruf, 0.03 * w]; p.cR = [0.20 * h, 0]; p.cL = [0.06 * h, 0];
      const auf = (t, o) => t.map((v, i) => v + (o[i] - v) * h); p.hR = auf([-0.190, 0.670 - 0.05 * tief, 0.120], [-0.135, 1.015, 0.085]); p.eR = [-1, -0.35 + 0.35 * h, -0.2 + 0.4 * h]; p.hL = auf([0.165, 0.560, 0.120], [0.190, 0.740, 0.150]); p.eL = [1, -0.5, -0.4];
      if (s === 'Sh') { p.hL = auf([0.130, 0.590, 0.150], [0.190, 0.720, 0.140]); p.tl = { r: [0.04, 0.60, 0] }; p.tr = { r: [0.10 - 0.05 * h, 0, 0.10], gR: 0 }; }
      else if (s === 'Ow') p.tr = { r: [0.10 - 0.05 * h, 0, 0.10], gR: 0 }; else if (STANGE[s]) { p.hR = auf([-0.200, 0.640 - 0.04 * tief, 0.115], [-0.160, 0.930, 0.100]); p.tr = { r: [0.03 - 0.04 * h, 0, 0.03 + 0.03 * w], m: 1, gR: 0 }; if (s === 'Sp') p.tl = { r: [0.02, 0.62, 0] }; }
      else if (s === 'Th' || s === 'Sd') { const o = h; p.tr = { at: [-0.010 - 0.02 * o, 0.560 + 0.470 * o - 0.04 * tief, 0.175 - 0.080 * o], r: [0.12 - 0.10 * o, 0, -0.95 - 0.45 * o], gR: -0.125, gL: 0.125 }; p.hL = p.hR = null; p.eR = [-1, -0.4 + 0.3 * h, 0.1]; p.eL = [1, -0.4 + 0.3 * h, 0.1]; }
      else if (s === 'Bw') { [p.hL, p.hR] = [[-p.hR[0], p.hR[1], p.hR[2]], [-p.hL[0], p.hL[1], p.hL[2]]]; [p.eL, p.eR] = [[1, p.eR[1], p.eR[2]], [-1, -0.5, -0.4]]; p.tor[1] *= -1; p.bru[1] *= -1; p.bru[2] *= -1; p.cL = [0.20 * h, 0]; p.cR = [0.06 * h, 0]; p.tl = { r: [0.12, 0.10, 0.05], gR: 0 }; p.x1 = { of: 'L', p: [0, 0.03, -0.075] }; }
      else if (s === 'Xb') { p.tr = { r: [0.20, 0, 0.35], gR: 0 }; p.x1 = { of: 'R', p: [0, 0.155, 0] }; }
      else if (s === 'Bn') { p.tr = { at: [-0.045, 0.60 + 0.17 * h, 0.160], r: [0.04 + 0.04 * w, 0, 0.16 * w], gR: -0.03, gL: 0.115 }; p.hL = p.hR = null; }
      else if (s === 'Ld' || s === 'Fb') { const c = CLIPS['idle' + s], q = pose(); q.arm = 1; c.f(q, 0); for (const k of ['aL', 'aR', 'hL', 'hR', 'eL', 'eR', 'tr', 'tl', 'x1', 'x2']) p[k] = q[k]; p.cL = p.cR = [0.10 * h, 0]; }
      becken(p, -0.012 - 0.050 * tief + 0.016 * h, 0.995, 0.002); p.cape = [0.10 + 0.10 * h, 0.02 * w, 0.06 + 0.05 * h];
    } });
  }
  // ---------- stemmen: gegen Reiter. Das Schaftende steht am hinteren Fuss im Boden, das Gewicht liegt vorn auf dem Knie, die Spitze zeigt auf die Brust des Pferdes ----------
  // neig = Steigung des Schafts, ende = Griffmitte bis Schaftende, gR und gL Griffstellen (null = Hand traegt den Schild)
  const stemmen = (s, neig, ende, gR, gL, o) => legt('stemmen' + s, { dur: 3.4, n: 24, arm: 1, f: (p, u) => {
    const b = S(u), c = S(2 * u + 0.15); p.fL = knoechel(0.075, 0.190, 0.10); p.fR = knoechel(-0.075, -0.205, -0.80); p.kL = [0.20, 0, 1]; p.kR = [-0.50, 0, 1]; p.pel = [0.004, 0, o.pz + 0.004 * b]; p.pelR = [0.16, -0.42, 0]; p.tor = [o.tor + 0.012 * b, -0.02, 0]; p.bru = [0.10 - 0.020 * b, 0.02, 0]; p.nek = [-0.04, 0.04, 0]; p.head = [o.kopf - 0.010 * b, 0.36 + 0.05 * c, 0];
    const E = [-0.115, 0.008, -0.105], d = [gL === null ? -0.05 : 0.09, Math.sin(neig + 0.006 * c), Math.cos(neig)], l = Math.hypot(...d), at = E.map((v, i) => v + d[i] / l * ende); p.tr = { at: [...at, 1], r: [PI / 2 - neig - 0.006 * c, Math.atan2(d[0], d[2]), 0], m: 1, gR, ...(gL === null ? {} : { gL }) }; p.eR = [-1, 0.1, -0.7]; p.eL = [1, -0.4, -0.2];
    if (gL === null) { p.hL = [0.060, 0.700 + 0.004 * b, 0.200]; p.tl = { r: [0.10, 0.34, 0.02] }; } becken(p, o.tief + 0.003 * b, 0.985, 0.003); p.cape = [0.16, 0, 0.05];
  } });
  stemmen('Sp', 0.66, 0.60, 0, null, { pz: 0.030, tor: 0.26, kopf: -0.30, tief: -0.150 }); stemmen('Sf', 0.68, 0.56, -0.10, 0.17, { pz: 0.030, tor: 0.30, kopf: -0.32, tief: -0.150 }); stemmen('Pk', 0.56, 0.62, -0.20, 0.10, { pz: 0.034, tor: 0.42, kopf: -0.44, tief: -0.190 });
}
