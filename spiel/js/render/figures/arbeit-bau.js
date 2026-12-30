// Bewegungen der Bauleute: nageln, mauern, verputzen, Pfosten aufrichten, Leiter steigen und von der Leiter aus arbeiten. Im neuen Körpermaß, Füße weltfest. Wer wo steht, sagt construction-gewerke.js.
// Alle Ziele stehen im Modellraum (Blick nach +z), damit Werkzeug und Wand sich wirklich berühren: WAND ist der Abstand, in dem sich die Figur vor die Arbeit stellt.
// Leiter: Sprossen alle SPROSSE, ein Zyklus steigt HUB (zwei Sprossen). Die Phase kommt aus der Höhe, so bleiben Hände und Füße auf den Sprossen, egal wie schnell jemand steigt.
import { B, K, S, C } from './rig.js';
import { schluessel, knoechel, becken, nach } from './bewegung.js';
import { LAY, lin } from './mesh.js';
import { PROPS, LOADS } from './props.js';

const { sin, cos, PI, max, min } = Math, wrap = u => u - Math.floor(u), sm = (x, a, b) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, misch = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const SPROSSE = 0.2, HUB = 0.4, HOLM = 0.155, WAND = { nagel: 0.34, nagelH: 0.31, setzen: 0.28, putz: 0.31, richten: 0.26 };
// Neigung gegen die Senkrechte: 0 = Leiter an Wand und Gerüst, 1 bis 3 = Dachleiter auf steilem, mittlerem und flachem Dach, 4 = fest ans hohe Gerüst gebunden, fast senkrecht
export const NEIGUNG = [0.17, 0.46, 0.60, 0.78, 0.04], STEIL = 4;
export const MAUER = [0.25, 0.42, 0.62]; // Höhe der Mauerkrone über den Füßen, je eine Fassung
export const BAUZEUG = { nagel: ['hammer'], nagelH: ['hammer'], putz: ['trowel', 'putzbrett'], richten: null, sprosseS: ['tragholz'], sprosseB: ['tragstein'] };
export const BAUWERK = ['nagel', 'nagelH', 'putz', 'richten', 'sprosseS', 'sprosseB', ...MAUER.map((_, i) => 'setzen' + i), ...NEIGUNG.flatMap((_, i) => (i === STEIL ? ['sprosse' + i] : ['sprosse' + i, 'leiter' + i]))];
// Mit der Last zum Fuß der Leiter und oben weiter über das Laufbrett: dieselben Schritte wie mit jeder Last, aber dasselbe Bündel wie auf den Sprossen
export const BAUGANG = { tragS: 'carryS', haltS: 'holdS', tragB: 'carryB', haltB: 'holdB' }; Object.assign(BAUZEUG, { tragS: BAUZEUG.sprosseS, haltS: BAUZEUG.sprosseS, tragB: BAUZEUG.sprosseB, haltB: BAUZEUG.sprosseB });
MAUER.forEach((_, i) => { BAUZEUG['setzen' + i] = ['quader', 'trowel', 'steinstapel']; }); NEIGUNG.forEach((_, i) => { BAUZEUG['sprosse' + i] = null; if (i !== STEIL) BAUZEUG['leiter' + i] = ['hammer', 'schindel']; });

const STEIN = { c: lin('#a8a498'), lay: LAY.ASHLAR, us: 0.4 }, BRETT = { c: lin('#b48a58'), lay: LAY.PLANKS, us: 0.4 };
Object.assign(PROPS, {
  putzbrett: m => m.on(B.TL, m => { m.box(0, 0.052, 0, 0.13, 0.010, 0.12, BRETT); m.rod(0, -0.03, 0, 0, 0.055, 0, 0.011, { ...BRETT, n: 5 }); m.blob(0, 0.062, 0, 0.044, { c: lin('#d5cbb5'), lay: LAY.PLAIN, nu: 7, nv: 4, noise: 0.15, sq: 0.5 }); }),
  schindel: m => m.on(B.X1, m => m.box(0, -0.06, 0, 0.085, 0.13, 0.012, BRETT)),
  steinstapel: m => m.on(B.X3, m => { for (const [x, y, z, k] of [[-0.03, 0, 0.055, 1], [0.03, 0, -0.055, 0.94], [0, 0.086, 0.045, 0.9], [0.01, 0.086, -0.06, 0.97], [0, 0.172, 0, 1.05]]) m.box(x, y, z, 0.150 * k, 0.084, 0.100, { ...STEIN, c: STEIN.c.map(v => v * k * 0.96) }); }),
  // Auf der Leiter steht das Bündel steil auf der Schulter, quer käme niemand an den Holmen vorbei
  tragholz: m => m.on(B.TOR, m => { m.move(-0.160, 0.800, -0.035); m.rotX(-1.12); for (let i = 0; i < 5; i++) m.box((i % 2 - 0.5) * 0.064, (i >> 1) * 0.024 - 0.012, 0.03 + (i % 3 - 1) * 0.022, 0.060, 0.022, 0.54, { ...BRETT, c: BRETT.c.map(v => v * (0.82 + i * 0.07)) }); for (const z of [-0.12, 0.17]) m.box(0, -0.016, z, 0.138, 0.080, 0.014, { c: lin('#8f7d58'), lay: LAY.STRAW, us: 0.2 }); }, true),
  tragstein: LOADS.stone.make,
});

export function bauwerk(loop) {
  const N = { neu: 1 };
  // ---------- Hammer gegen eine stehende Fläche ----------
  // Zwei ungleiche Schläge je Schleife: erst ansetzen, dann durchziehen, danach rückt die linke Hand am Brett weiter. y = Höhe des Nagels
  const hammer = (y, d, o) => {
    const hand = d - 0.055, auf = { at: [-0.035, y - 0.152, hand, 1], r: [0, 0.02, 0], m: 1, gR: 0 }, halb = { at: [-0.110, y - 0.075, hand - 0.105, 1], r: [-0.62, -0.10, 0.06], m: 1, gR: 0 }, weit = { at: [-0.175, y - 0.010, hand - 0.205, 1], r: [-1.05, -0.22, 0.12], m: 1, gR: 0 }, prall = { at: [-0.050, y - 0.135, hand - 0.040, 1], r: [-0.24, 0, 0.02], m: 1, gR: 0 };
    return schluessel(p => {
      p.fL = knoechel(0.075, 0.060, 0.18); p.fR = knoechel(-0.085, -0.075, -0.42); p.kL = [0.30, 0, 1]; p.kR = [-0.45, 0, 1]; p.pel = [0, -0.02, 0]; p.pelR = [0.05, -0.14, 0]; p.tor = [o.neig, -0.06, 0]; p.bru = [0.04, 0, 0]; p.nek = [0.02, 0, 0]; p.head = [o.kopf, 0.14, 0]; p.cL = [0, 0]; p.cR = [0, 0];
      p.eR = [-1, -0.5, -0.4]; p.eL = [1, -0.6, -0.3]; p.hL = [0.085, y - o.links, d - 0.030, 1]; p.tr = prall; p.cape = [0.10, 0, 0.05];
    }, [
      [0.16, 'h', { pel: [-0.010, -0.018, -0.012], pelR: [0.03, -0.22, 0], tor: [o.neig - 0.06, -0.14, -0.02], cR: [0.05, -0.02], tr: halb }],
      [0.29, 'x', { pel: [0.004, -0.024, 0.008], pelR: [0.06, -0.12, 0], tor: [o.neig + 0.03, -0.02, 0], cR: [0, 0.08], tr: auf }],
      [0.36, '', { tr: prall }],
      [0.51, 'h', { pel: [-0.016, -0.010, -0.022], pelR: [0.01, -0.34, 0], tor: [o.neig - 0.12, -0.26, -0.04], bru: [-0.01, -0.06, 0], head: [o.kopf + 0.03, 0.40, 0], cR: [0.10, -0.06], tr: weit }],
      [0.62, 'x', { pel: [0.008, -0.030, 0.014], pelR: [0.08, -0.06, 0], tor: [o.neig + 0.06, 0.04, 0.02], bru: [0.05, 0.02, 0], cR: [0, 0.12], tr: auf }],
      [0.70, 'h', { tr: prall }],
      [0.84, 'h', { pelR: [0.05, -0.10, 0], tor: [o.neig, 0.02, 0], head: [o.kopf - 0.02, -0.10, 0.04], hL: [0.125, y - o.links + 0.05, d - 0.045, 1], tr: { at: [-0.115, y - 0.190, hand - 0.110, 1], r: [0.25, 0, 0.05], m: 1, gR: 0 } }],
    ], { vor: { pelR: 0.05, pel: 0.04, tor: 0.025, bru: 0.012 }, nach: (p, u) => { p.head[0] += 0.03 * nach(u, 0.62, 5, 12); p.tor[0] += 0.02 * nach(u, 0.62, 4, 10); becken(p, p.pel[1], 0.995, 0.002); } });
  };
  const SCHLAG = { ...N, hit: 0.62, hits: [[0.29, 0.6], [0.62, 1]], n: 40 };
  loop('nagel', 1.4, hammer(0.70, WAND.nagel, { neig: 0.16, kopf: 0.10, links: 0.08 }), SCHLAG);
  loop('nagelH', 1.4, hammer(1.00, WAND.nagelH, { neig: -0.02, kopf: -0.42, links: 0.10 }), SCHLAG);

  // ---------- Mauern: Mörtel aufziehen, Stein vom Stapel, setzen, zweimal andrücken ----------
  MAUER.forEach((h, i) => {
    const t = i / 2, neig = 0.88 - 0.56 * t, pelY = -0.125 + 0.095 * t, zh = 0.36, LAGE = [0.01, h + 0.043, zh], STAPEL = [0.255, 0.301, 0.055], griff = (o, r = 0.082) => [o[0] + r, o[1] + 0.012, o[2] - 0.015, 1], K1 = (x, y, z, r) => ({ at: [x, y, z, 1], r, m: 1, gR: 0 });
    const f = schluessel(p => {
      p.fL = knoechel(0.090, 0.035, 0.24); p.fR = knoechel(-0.095, -0.070, -0.40); p.kL = [0.45, 0, 1]; p.kR = [-0.50, 0, 1]; p.pel = [0, pelY, -0.050 + 0.02 * t]; p.pelR = [0.40 * neig, 0, 0]; p.tor = [0.42 * neig, 0, 0]; p.bru = [0.18 * neig, 0, 0]; p.nek = [0, 0, 0]; p.head = [0.16 - 0.30 * neig, 0, 0]; p.cL = [0, 0.05]; p.cR = [0, 0.05];
      p.eL = [1, -0.2, -0.5]; p.eR = [-1, -0.1, -0.5]; p.hL = [0.105, h + 0.035, 0.300, 1]; p.tr = K1(-0.115, h + 0.060, 0.215, [1.62, 0.55, 0]); p.cape = [0.20, 0, 0.08];
    }, [
      [0.08, '', { tr: K1(-0.050, h + 0.052, 0.225, [1.66, 0.10, 0.10]), tor: [0.44 * neig, 0.04, 0] }],
      [0.15, 'h', { tr: K1(0.045, h + 0.056, 0.222, [1.62, -0.35, 0.2]), tor: [0.44 * neig, 0.14, 0], head: [0.16 - 0.30 * neig, 0.06, 0] }],
      [0.26, 'h', { tr: K1(-0.105, h + 0.058, 0.220, [1.62, 0.45, -0.2]), tor: [0.42 * neig, 0.02, 0] }],
      [0.37, 'h', { pel: [0.026, pelY - 0.05 * t - 0.015, -0.040], pelR: [0.34 * neig + 0.08 * t, 0.26, 0.06], tor: [0.42 * neig + 0.16 * t, 0.26, 0.20 + 0.16 * t], head: [0.10, 0.34, 0.06], cL: [-0.04, 0.10], hL: griff(STAPEL), tr: K1(-0.150, h + 0.150, 0.150, [1.10, 0.2, 0]) }],
      [0.47, '', { pel: [0.012, pelY + 0.006, -0.046], pelR: [0.34 * neig, 0.10, 0.02], tor: [0.36 * neig, 0.12, 0.05], hL: griff([0.120, max(h, 0.30) + 0.150, 0.250]), tr: K1(-0.160, h + 0.170, 0.150, [0.9, 0.1, 0]) }],
      [0.57, 'x', { pelR: [0.42 * neig, 0.02, 0], tor: [0.46 * neig, 0.02, 0], cL: [0, 0.14], hL: griff(LAGE), tr: K1(-0.120, h + 0.200, 0.220, [0.5, 0, 0]) }],
      [0.64, 'h', { hL: griff(LAGE), tr: K1(-0.070, h + 0.215, 0.255, [-0.35, 0, 0.1]) }],
      [0.70, 'x', { hL: griff(LAGE), tor: [0.46 * neig, -0.03, 0], cR: [0, 0.12], tr: K1(-0.015, h + 0.146, zh - 0.015, [-0.10, 0, 0.05]) }],
      [0.77, 'h', { hL: griff(LAGE), tr: K1(-0.045, h + 0.200, 0.290, [-0.30, 0, 0.1]) }],
      [0.83, 'x', { hL: griff(LAGE), tor: [0.46 * neig, -0.03, 0], cR: [0, 0.12], tr: K1(-0.010, h + 0.144, zh - 0.015, [-0.08, 0, 0.05]) }],
      [0.90, '', { tr: K1(-0.090, h + 0.110, 0.240, [0.9, 0.3, 0]) }],
    ], { vor: { pelR: 0.02, pel: 0.02, tor: 0.012 }, nach: (p, u) => {
      const o = u < 0.375 ? STAPEL : u < 0.57 ? [p.hL[0] - 0.082, p.hL[1] - 0.012, p.hL[2] + 0.015] : LAGE; p.x1 = { at: [...o, 1], r: [0, u < 0.375 ? 0.10 : 0.10 * (1 - sm(u, 0.42, 0.57)), 0], m: 1, s: sm(u, 0, 0.05) * (1 - sm(u, 0.95, 0.995)) }; p.x3 = { at: [STAPEL[0], 0, STAPEL[2], 1], r: [0, 0.1, 0], m: 1, s: 1 };
      p.head[0] += 0.02 * nach(u, 0.70, 6, 14); becken(p, p.pel[1], 0.995, 0.002);
    } });
    loop('setzen' + i, 2.1, f, { ...N, hit: 0.57, hits: [[0.57, 1], [0.70, 0.5], [0.83, 0.5]], n: 48 });
  });

  // ---------- Verputzen: Die Kelle streicht im Bogen von unten auf, links steht das Brett mit Mörtel ----------
  loop('putz', 1.7, (p, u) => {
    const auf = K(u, 0, 0, 0.16, 0, 0.40, 1, 0.47, 1, 0.68, 0.30, 0.76, 0.30, 1, 0), quer = K(u, 0, -0.6, 0.16, -0.6, 0.40, 1, 0.68, -1, 0.82, -0.8, 1, -0.6), ab = K(u, 0, 1, 0.17, 0, 0.67, 0, 0.84, 1, 1, 1), d = WAND.putz, y = 0.50 + 0.24 * auf;
    p.fL = knoechel(0.085, 0.045, 0.20); p.fR = knoechel(-0.085, -0.060, -0.36); p.kL = [0.35, 0, 1]; p.kR = [-0.40, 0, 1]; p.pel = [0.012 * quer, -0.035 + 0.022 * auf, 0.004]; p.pelR = [0.07, 0.06 * quer, 0]; p.tor = [0.24 - 0.14 * auf, 0.12 * quer, 0.03 * quer]; p.bru = [0.05, 0, 0]; p.head = [0.12 - 0.22 * auf, -0.05 * quer, 0]; becken(p, p.pel[1], 0.995, 0.002);
    p.tr = { at: misch([-0.055 + 0.105 * quer, y - 0.10, d - 0.020 - 0.03 * (1 - auf * 0.4), 1], [0.030, 0.560, 0.190, 1], ab), r: misch([0.06, 0, -0.45 * quer], [0.95, 0.55, 0], ab), m: 1, gR: 0 }; p.eR = [-1, -0.4, -0.4];
    p.tl = { at: [0.115, 0.500 + 0.012 * ab, 0.165, 1], r: [0.05, 0, -0.05], m: 1, gL: 0 }; p.eL = [1, -0.7, -0.4]; p.cape = [0.12, 0, 0.05];
  }, { ...N, hit: 0.40, n: 34 });

  // ---------- Pfosten aufrichten: aus der Hocke unter das Holz, mit gestreckten Armen hochdrücken, nachfassen, dagegenstemmen ----------
  loop('richten', 1.0, (p, u) => {
    const h = sm(u, 0.04, 0.62), ruck = nach(u, 0.62, 3, 7), y = 0.30 + 0.52 * h, z = WAND.richten + 0.05 * (1 - h);
    p.fL = knoechel(0.075, 0.075, 0.12); p.fR = knoechel(-0.080, -0.150 - 0.03 * h, -0.32, 0.30 * h); p.kL = [0.35, 0, 1]; p.kR = [-0.30, 0, 1]; p.pel = [0, -0.17 + 0.145 * h, -0.06 + 0.05 * h + 0.01 * ruck]; p.pelR = [0.34 - 0.22 * h, 0, 0]; p.tor = [0.48 - 0.36 * h, 0, 0]; p.bru = [0.10 - 0.06 * h, 0, 0]; p.head = [-0.34 + 0.06 * h, 0, 0]; becken(p, p.pel[1], 0.995, 0.002);
    p.hL = [0.034, y + 0.055, z, 1]; p.hR = [-0.034, y - 0.055, z, 1]; p.eL = [1, -0.6, -0.2]; p.eR = [-1, -0.6, -0.2]; p.cape = [0.18, 0, 0.06];
  }, { ...N, loop: false, hit: 0.62, n: 24 });

  // ---------- Leiter ----------
  // Erst senkrecht gedacht (Sprossen bei z = HOLM), dann um den Fußpunkt gekippt
  const kipp = (a, v) => { const c = cos(a), s = sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };
  const lehne = (p, a) => { const q = kipp(a, [p.pel[0], 0.525 + p.pel[1], p.pel[2]]); p.pel = [q[0], q[1] - 0.525, q[2]]; p.pelR = [p.pelR[0] + a, p.pelR[1], p.pelR[2]]; for (const k of ['hL', 'hR']) if (p[k]) p[k] = [...kipp(a, p[k]), 1]; for (const k of ['fL', 'fR']) p[k] = [...kipp(a, p[k]), p[k][3] + a * 0.35, p[k][4]]; for (const k of ['kL', 'kR']) p[k] = kipp(a, p[k]); for (const k of ['tr', 'x1']) if (p[k]?.at) p[k] = { ...p[k], at: [...kipp(a, p[k].at), 1], r: [p[k].r[0] + a, p[k].r[1], p[k].r[2] || 0] }; p.head[0] -= a * 0.55; };
  const HALT = 0.62, weg = v => { v = wrap(v); return v < HALT ? -HUB * v : -HUB * HALT + HUB * HALT * sm((v - HALT) / (1 - HALT), 0, 1); }, los = v => { v = wrap(v); return v < HALT ? 0 : -0.045 * sin(PI * (v - HALT) / (1 - HALT)); };
  // fuss: Sohle auf der Sprosse, der Ballen liegt auf, die Ferse hängt frei
  const tritt = (x, y, o, d) => [x, y + 0.045, HOLM - 0.055 + o, 0.10, d];
  const steigen = (a, last) => (p, u) => {
    p.pel = [0.014 * S(u), -0.062 + 0.010 * C(u * 2), -0.050]; p.pelR = [0.05, 0.05 * S(u), 0.05 * S(u)]; p.tor = [0.06, -0.08 * S(u), 0.02 * S(u)]; p.bru = [0.02, 0, 0]; p.head = [-0.30, 0, 0]; p.kL = [0.6, 0.2, 1]; p.kR = [-0.6, 0.2, 1]; p.cape = [0.16, 0, 0.05];
    p.fL = tritt(0.055, 0.2 + weg(u + 0.5), los(u + 0.5), 0.12); p.fR = tritt(-0.055, 0.2 + weg(u), los(u), -0.12); p.hL = [0.095, 1.0 + weg(u), HOLM + los(u), 1]; p.hR = [-0.095, 1.0 + weg(u + 0.5), HOLM + los(u + 0.5), 1]; p.eL = [1, -0.8, 0.1]; p.eR = [-1, -0.8, 0.1];
    lehne(p, a); if (last) { p.hR = [-0.165, 0.90, 0.075]; p.eR = [-0.8, -0.2, 0.5]; p.head[2] = -0.10; p.tor[2] -= 0.05; } // die Rechte hält das Bündel auf der Schulter
  };
  const LEIT = { ...N, n: 28, hit: 0 }; /* hit: die Phase zählt genau, ohne Versatz je Figur */ NEIGUNG.forEach((a, i) => loop('sprosse' + i, 1, steigen(a), LEIT)); loop('sprosseS', 1, steigen(NEIGUNG[0], 1), LEIT); loop('sprosseB', 1, steigen(NEIGUNG[0]), LEIT);
  // Von der Leiter aus: linke Hand am Holm, rechts neben der Leiter nageln, dazwischen legt die Linke die nächste Schindel oder Latte an
  NEIGUNG.forEach((a, i) => { if (i === STEIL) return;
    const d = HOLM + (i ? 0.045 : 0.075), W = (x, y, z, r) => ({ at: [x, y, z, 1], r, m: 1, gR: 0 }), auf = W(-0.215, 0.655, d - 0.050, [0, 0.05, 0.05]), prall = W(-0.215, 0.680, d - 0.085, [-0.25, 0, 0.08]), HAND = [0.105, 0.80, HOLM, 1], NEU = [-0.130, 0.850, d - 0.012, 1];
    const f = schluessel(p => {
      p.pel = [-0.012, -0.055, -0.055]; p.pelR = [0.05, -0.10, 0]; p.tor = [0.10, -0.08, -0.05]; p.bru = [0.03, 0, 0]; p.nek = [0, 0, 0]; p.head = [-0.10, 0.16, -0.04]; p.kL = [0.6, 0.2, 1]; p.kR = [-0.6, 0.2, 1]; p.fL = tritt(0.055, 0.2, 0, 0.14); p.fR = tritt(-0.055, 0, 0, -0.16); p.cL = [0, 0]; p.cR = [0, 0];
      p.hL = HAND; p.eL = [1, -0.7, 0]; p.eR = [-1, -0.5, -0.2]; p.tr = prall; p.cape = [0.14, 0, 0.05];
    }, [
      [0.14, 'h', { tr: W(-0.250, 0.740, d - 0.160, [-0.65, -0.1, 0.12]), tor: [0.06, -0.14, -0.06], cR: [0.05, 0] }],
      [0.26, 'x', { tr: auf, tor: [0.13, -0.04, -0.05] }],
      [0.32, '', { tr: prall }],
      [0.44, 'h', { tr: W(-0.285, 0.800, d - 0.225, [-1.00, -0.2, 0.15]), pelR: [0.04, -0.18, 0], tor: [0.03, -0.22, -0.07], head: [-0.08, 0.30, -0.04], cR: [0.10, -0.03] }],
      [0.54, 'x', { tr: auf, pelR: [0.06, -0.06, 0], tor: [0.15, 0, -0.05], cR: [0, 0.08] }],
      [0.61, 'h', { tr: prall }],
      [0.80, 'h', { tr: W(-0.265, 0.560, d - 0.140, [0.55, 0, 0.1]), pelR: [0.05, -0.02, 0], tor: [0.12, 0.10, -0.12], hL: NEU, cL: [0.02, 0.12], head: [-0.12, 0.10, -0.08] }],
      [0.88, 'h', { tr: W(-0.265, 0.575, d - 0.140, [0.45, 0, 0.1]), tor: [0.12, 0.08, -0.11], hL: NEU, cL: [0, 0.12] }],
    ], { vor: { pelR: 0.03, pel: 0.03, tor: 0.02 }, nach: (p, u) => { p.x1 = { at: [p.hL[0] - 0.055 * sm(u, 0.70, 0.80), p.hL[1], p.hL[2] + 0.014, 1], r: [0, 0, 0.12 * (1 - sm(u, 0.7, 0.82))], m: 1, s: sm(u, 0.62, 0.68) * (1 - sm(u, 0.90, 0.94)) }; p.head[0] += 0.03 * nach(u, 0.54, 5, 12); lehne(p, a); } });
    loop('leiter' + i, 1.6, f, { ...N, hit: 0.54, hits: [[0.26, 0.6], [0.54, 1]], n: 40 });
  });
}
