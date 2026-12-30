// Stuerze zu Fuss: sieben verschiedene Wege zu Boden, sieben verschiedene Endlagen. Welcher es wird, entscheidet stage.js nach der Schlagrichtung (WIRFT).
//   fallA   sackt in die Knie und kippt nach hinten          fallHB  wird umgeworfen und schlaegt lang auf den Ruecken
//   fallHL  knickt nach links weg, liegt gekruemmt da        fallHR  dreht sich im Fallen nach rechts auf den Ruecken
//   fallB   faellt auf die Knie, haelt inne, kippt wie ein Baum   fallVL  stolpert vor und geht ueber den eigenen Schild   fallVR  dreht sich nach vorn rechts, ein Knie angezogen
// Jeder Sturz hat Gewicht: ein Ruck, die Beine geben nach, dann faellt der Koerper beschleunigt (hoechstens mit der Schwerkraft), schlaegt auf und federt einmal nach. Arme und Kopf kommen zuletzt an.
// Am Ende liegt alles auf: Haende und Ellbogen werden am Boden gesucht (amBoden), kein Unterarm steht mehr in die Luft (docs/FECHTBODEN.md, 7.6).
import { CLIPS } from './clips.js';
import { eul, app, inv, add, sub, norm, J, B, K } from './rig.js';
import { schluessel, becken, nach, ankleFloor, knoechel } from './bewegung.js';
import { brust } from './kampf-mass.js';

const PI = Math.PI, { sin, abs, max, min } = Math, cl = t => max(0, min(1, t)), sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Kippen in Richtung hin (0 vorn, PI/2 nach links, -PI/2 nach rechts), dreh = Drehung um die eigene Laengsachse. Aufrecht heben sich hin und -hin auf
const kipp = (k, hin = 0, dreh = 0) => [k, hin, 0, dreh - hin];
// Hand am Boden: Punkt und Ellbogenrichtung im Raum → im Rumpfraum der Endlage
const amBoden = (E, x, y, z, ell) => { const { R, t } = brust(E), i = inv(R); return [add(J[B.BRU], app(i, sub([x, y, z], t))), norm(app(i, ell))]; };
const steht = hin => p => { p.fL = [0.060, 0.045, 0.050, 0, 0.14]; p.fR = [-0.066, 0.045, -0.050, 0, -0.34]; p.kL = [0.22, 0, 1]; p.kR = [-0.45, 0, 1]; p.pel = [0, -0.014, 0]; p.pelR = kipp(0, hin); p.tor = [0.06, -0.04, 0]; p.bru = [0.02, 0, 0]; p.nek = [0, 0, 0]; p.head = [-0.02, 0.05, 0]; p.hL = [0.150, 0.640, 0.140]; p.hR = [-0.150, 0.650, 0.130]; p.eL = [1, -0.6, -0.5]; p.eR = [-1, -0.5, -0.5]; p.lie = 0; p.skirt = 0.92; p.cape = [0.14, 0, 0.06]; p.tr = p.tl = null; };
// Waffe und Schild fallen, prellen einmal auf und bleiben liegen: W = [x, z, Drehung], ab = Augenblick des Loslassens und des Aufschlags
const lege = (x0, W, a, b, hoch, u, liegt) => { const k = cl((u - a) / (b - a)), f = k * k, r = u > b ? 0.024 * abs(sin(PI * min(2, (u - b) / 0.07))) * Math.exp(-12 * (u - b)) : 0; return { k, at: [x0[0] + (W[0] - x0[0]) * k, x0[1] + (hoch - x0[1]) * f + r, x0[2] + (W[1] - x0[2]) * k, 1], r, liegt }; };
function waffen(p, u, o) {
  const w = lege([-0.176, 0.66, 0.11], o.W, 0.14, 0.52, 0.022, u), s = lege([0.10, 0.66, 0.17], o.S, 0.12, 0.50, o.S[3] ?? 0.045, u), l = lege([-0.150, 0.80, -0.05], [-0.50, 0], 0.05, 0.52, 0.024, u);
  p.arm = 1; p.tr = { at: w.at, r: [0.5 + (PI / 2 - 0.5) * w.k - w.r * 6, o.W[2] * w.k, 0.4 * sin(PI * w.k), PI / 2 * w.k], m: 1, gR: null }; p.tl = { at: s.at, r: [(o.S[4] ? 1 : -1) * PI / 2 * s.k + s.r * 5, o.S[2] * s.k, 0.5 * sin(PI * s.k)], m: 1 }; p.x1 = { of: 'L', p: [0, 0, -0.062] };
  p.x2 = { at: l.at, r: [PI / 2 - l.r * 3, 0.12 * l.k, 0, PI / 2 * l.k], m: 1 };
}
// Bein am Boden: Knoechel in Richtung w (0 = nach vorn, im Raum), lang = Anteil der Beinlaenge, y Hoehe, n Neigung des Fusses (-1,1 Zehen oben, 2,8 auf dem Spann), d Drehung, k Knierichtung
const LANG = 0.452, huefte = (E, s) => add(add(J[B.PEL], E.pel), app(eul(E.pelR), sub(J[s > 0 ? B.THL : B.THR], J[B.PEL])));
const bein = (E, s, w, lang, y, n, d, k) => { const h = huefte(E, s), r = Math.sqrt(max(0.001, (LANG * lang) ** 2 - (h[1] - y) ** 2)); return [[h[0] + sin(w) * r, y, h[2] + Math.cos(w) * r, n, d], k]; };
const mix = (a, b, t) => a.map((v, i) => v + ((b[i] ?? 0) - v) * t);
// keys wie bei schluessel(), E = Endlage mit Haenden und Fuessen im Raum (haL, haR = [x, y, z, Ellbogenrichtung], beL, beR = [Richtung, Laenge, Hoehe, Neigung, Drehung, Knie]). arm: 'E' in einem Schluesselbild = Arme wie in der Endlage
// o: beine(p, u) setzt Fuesse und Knie bis zum Aufschlag, ab = von wann bis wann sie in die Endlage gehen, fall = freier Fall des Beckens [von, bis, Hoehe, Hoehe], auf = Aufschlag
function sturz(id, dur, auf, hin, keys, E, o) {
  const end = { ...E }; [end.hL, end.eL] = amBoden(E, ...E.haL); [end.hR, end.eR] = amBoden(E, ...E.haR); const [fL, kL] = bein(E, 1, ...E.beL), [fR, kR] = bein(E, -1, ...E.beR); for (const k of ['haL', 'haR', 'beL', 'beR']) delete end[k];
  const bild = d => { if (d.arm !== 'E') return d; const { arm, ...r } = d; return { hL: end.hL, hR: end.hR, eL: end.eL, eR: end.eR, ...r }; };
  const f = schluessel(steht(hin), [...keys.map(([t, a, d]) => [t, a, bild(d)]), [o.ruhe ?? 0.94, 'h', end]], { vor: {}, ende: end }), los = o.los ?? 0.5;
  CLIPS[id] = { id, dur, hit: auf, loop: false, neu: 1, arm: 0, n: o.n || 28, f: (p, u) => {
    f(p, u); o.beine(p, u); if (o.fall) { const [a, b, y0, y1] = o.fall; if (u > a && u < b) p.pel[1] = y0 + (y1 - y0) * ((u - a) / (b - a)) ** 2; } p.pel[1] += 0.013 * max(0, nach(u, auf, 6, 14)); p.lie = sm(u, auf - 0.34, auf - 0.04); p.skirt = 0.92 + ((o.rock ?? 0.60) - 0.92) * sm(u, auf - 0.3, auf);
    const w = sm(u, ...(o.ab || [auf - 0.16, auf + 0.05])), hub = (o.hub ?? 0.03) * sin(PI * w); p.fL = mix(p.fL, fL, w); p.fR = mix(p.fR, fR, w); p.kL = mix(p.kL, kL, w); p.kR = mix(p.kR, kR, w); p.fL[1] += hub; p.fR[1] += hub * 0.7;
    for (const k of ['fL', 'fR']) { const n = p[k][3]; p[k][1] = max(p[k][1], n > 1.2 ? 0.045 + 0.055 * sin(PI * cl((n - 1.0) / 2.1)) : ankleFloor(n)); } if (u < los) becken(p, p.pel[1], 0.997, 0.002);
    const { R, t } = brust(p), i = inv(R); for (const k of ['hL', 'hR']) { const q = add(t, app(R, sub(p[k], J[B.BRU]))); if (q[1] < 0.026) { q[1] = 0.026; p[k] = add(J[B.BRU], app(i, sub(q, t))); } } // keine Hand unter dem Rasen
    waffen(p, u, o);
  } };
}

export function stuerze() {
  const LIEGT = { cape: [0.10, 0, 0.04] }, LI = PI / 2, VR = -0.65;
  // ---------- nach hinten, Knie zuerst ----------
  sturz('fallA', 1.30, 0.70, 0, [
    [0.07, '', { pel: [0.004, -0.024, -0.035], pelR: kipp(-0.12), tor: [-0.28, 0.12, 0.06], bru: [-0.14, 0.05, 0], head: [0.24, -0.05, 0], hL: [0.235, 0.735, 0.165], hR: [-0.080, 0.700, 0.170], cape: [0.02, 0, 0.02] }],
    [0.22, '', { pel: [0.012, -0.110, -0.030], pelR: kipp(0.02), tor: [0.22, 0.10, 0.08], bru: [0.16, 0, 0.04], head: [0.26, 0.10, 0.08], hL: [0.200, 0.620, 0.150], hR: [-0.030, 0.660, 0.140] }],
    [0.38, 'x', { pel: [0.014, -0.300, -0.060], pelR: kipp(-0.06), tor: [0.30, 0.08, 0.10], bru: [0.16, 0, 0.04], head: [0.34, 0.12, 0.10], hL: [0.220, 0.560, 0.080], hR: [-0.040, 0.655, 0.135] }],
    [0.46, '', { pel: [0.012, -0.312, -0.075], pelR: kipp(-0.20), tor: [0.16, 0.08, 0.08], bru: [0.06, 0, 0.02], head: [0.10, 0.14, 0.06], hL: [0.250, 0.600, 0.060], hR: [-0.050, 0.655, 0.130] }],
    [0.70, 'x', { pel: [0.012, -0.437, -0.165], pelR: kipp(-1.34), tor: [0.10, 0.08, 0.05], bru: [0.06, 0, 0.02], head: [0.40, 0.20, 0.04], hL: [0.330, 0.800, 0.080], hR: [-0.045, 0.655, 0.130] }],
    [0.77, 'h', { arm: 'E', pel: [0.012, -0.437, -0.165], pelR: kipp(-1.53), tor: [-0.02, 0.08, 0.05], bru: [-0.02, 0, 0.02], head: [-0.14, 0.34, 0.02] }],
  ], { pel: [0.012, -0.437, -0.165], pelR: kipp(-1.51), tor: [0, 0.08, 0.05], bru: [0, 0, 0.02], head: [0.02, 0.62, 0.02], haL: [0.330, 0.028, -0.520, [0.3, 0.3, 1]], haR: [-0.050, 0.152, -0.330, [-1, -0.2, 0.2]], beL: [0.24, 0.985, 0.045, -1.15, 0.70, [0.3, 1, 0.2]], beR: [-0.50, 0.70, 0.045, -0.50, -1.20, [-1, 0.45, 0.3]], ...LIEGT },
  { W: [-0.38, 0.06, 0.45], S: [0.42, 0.10, 0.5], fall: [0.46, 0.70, -0.312, -0.437], los: 0.40, ab: [0.46, 0.76], beine: (p, u) => { const n = sm(u, 0.16, 0.38);
    p.fL = [0.060, 0.045 + 0.075 * n, 0.050 - 0.080 * n, 1.05 * n, 0.14]; p.fR = [-0.066, 0.045 + 0.075 * n, -0.050, 1.10 * n, -0.34]; p.kL = [0.25, 0, 1]; p.kR = [-0.35, 0, 1]; } });
  // ---------- umgeworfen: die Fuesse verlieren den Boden, lang auf den Ruecken, Arme ueber dem Kopf ----------
  sturz('fallHB', 1.15, 0.50, 0, [
    [0.06, '', { pel: [0, -0.020, -0.070], pelR: kipp(-0.20), tor: [-0.34, 0.06, 0], bru: [-0.18, 0, 0], head: [0.30, 0, 0], hL: [0.230, 0.800, 0.200], hR: [-0.230, 0.800, 0.200], cape: [0.02, 0, 0.02] }],
    [0.22, '', { pel: [0, -0.060, -0.200], pelR: kipp(-0.62), tor: [-0.06, 0.04, 0], bru: [0.02, 0, 0], head: [0.42, 0, 0], hL: [0.280, 0.860, 0.200], hR: [-0.290, 0.840, 0.200] }],
    [0.50, 'x', { pel: [0, -0.437, -0.330], pelR: kipp(-1.36), tor: [0.10, 0.02, 0], bru: [0.10, 0, 0], head: [0.52, 0, 0], hL: [0.280, 0.960, 0.150], hR: [-0.300, 0.920, 0.170] }],
    [0.58, 'h', { arm: 'E', pel: [0, -0.437, -0.345], pelR: kipp(-1.54), tor: [-0.03, 0.02, 0], bru: [-0.03, 0, 0], head: [-0.16, 0.10, 0] }],
  ], { pel: [0, -0.437, -0.345], pelR: kipp(-1.51), tor: [0, 0.02, 0], bru: [0, 0, 0], head: [0.02, -0.40, 0], haL: [0.230, 0.028, -0.840, [1, 0.2, -0.1]], haR: [-0.360, 0.028, -0.680, [-0.5, 0.2, 0.8]], beL: [0.34, 0.99, 0.045, -1.15, 0.65, [0.3, 1, 0.2]], beR: [-0.22, 0.97, 0.045, -1.15, -0.55, [-0.4, 1, 0.2]], ...LIEGT },
  { W: [-0.46, -0.30, -0.5], S: [0.44, -0.10, -0.6], fall: [0.10, 0.50, -0.030, -0.437], los: 0.12, ruhe: 0.84, ab: [0.38, 0.62], beine: (p, u) => { const a = K(u, 0.10, 0, 0.36, 1), hoch = sin(PI * K(u, 0.10, 0, 0.62, 1));
    p.fL = [0.060 + 0.045 * a, 0.045 + 0.190 * hoch, 0.050 + 0.040 * a, -0.55 * a, 0.14]; p.fR = [-0.066 - 0.040 * a, 0.045 + 0.120 * hoch, -0.050 + 0.130 * a, -0.45 * a, -0.34]; p.kL = [0.20, 0.4 * a, 1]; p.kR = [-0.25, 0.4 * a, 1]; } });
  // ---------- nach links weg: das linke Knie bricht ein, Huefte, Schulter und Kopf schlagen nacheinander auf, gekruemmt auf der Seite ----------
  sturz('fallHL', 1.20, 0.56, LI, [
    [0.07, '', { pel: [0.030, -0.030, 0], pelR: kipp(0.10, LI), tor: [0.06, 0.16, -0.26], bru: [0.04, 0.08, -0.12], head: [0.04, 0.10, 0.22], hL: [0.240, 0.640, 0.120], hR: [-0.160, 0.740, 0.170] }],
    [0.28, '', { pel: [0.090, -0.170, 0.010], pelR: kipp(0.30, LI), tor: [0.26, 0.10, 0.06], bru: [0.16, 0.05, 0.04], head: [0.16, 0.06, 0.12], hL: [0.270, 0.600, 0.100], hR: [-0.120, 0.660, 0.180] }],
    [0.56, 'x', { pel: [0.200, -0.424, 0.010], pelR: kipp(1.10, LI, 0.30), tor: [0.30, 0.06, 0.06], bru: [0.16, 0.10, 0.04], head: [0.10, 0.06, 0.24], hL: [0.220, 0.900, 0.160], hR: [-0.020, 0.660, 0.230] }],
    [0.65, 'h', { arm: 'E', pel: [0.205, -0.424, 0.012], pelR: kipp(1.34, LI, 0.62), tor: [0.30, 0.10, 0], bru: [0.16, 0.12, 0], head: [0.10, 0.10, -0.16] }],
  ], { pel: [0.205, -0.424, 0.012], pelR: kipp(1.32, LI, 0.66), tor: [0.32, 0.10, 0.02], bru: [0.18, 0.12, 0], head: [0.14, 0.12, -0.10], haL: [0.720, 0.028, 0.150, [0.4, 0.5, 1]], haR: [0.360, 0.028, 0.300, [0.2, 0.8, 1]], beL: [-0.62, 0.60, 0.045, 0.85, 0.20, [0.5, 0.06, 1]], beR: [-0.95, 0.72, 0.085, 0.90, 0.10, [0.3, 0.25, 1]], ...LIEGT },
  { W: [-0.34, 0.10, 0.9], S: [0.30, -0.36, 0.7], fall: [0.30, 0.56, -0.180, -0.424], los: 0.34, rock: 0.75, ab: [0.34, 0.66], hub: 0.05, beine: (p, u) => { const n = sm(u, 0.10, 0.34);
    p.fL = [0.060, 0.045 + 0.055 * n, 0.050 - 0.040 * n, 0.80 * n, 0.14]; p.fR = [-0.066, 0.045, -0.050, 0.35 * n, -0.34]; p.kL = [0.55, 0, 1]; p.kR = [-0.35, 0, 1]; } });
  // ---------- nach rechts herumgerissen: dreht sich im Fallen und landet auf dem Ruecken, ein Bein ueber dem anderen ----------
  sturz('fallHR', 1.25, 0.60, -LI, [
    [0.07, '', { pel: [-0.030, -0.028, -0.010], pelR: kipp(0.08, -LI, 0.10), tor: [0, 0.34, 0.24], bru: [0, 0.18, 0.12], head: [0.04, -0.10, -0.22], hL: [0.120, 0.760, 0.220], hR: [-0.250, 0.680, 0.080] }],
    [0.30, '', { pel: [-0.085, -0.110, -0.010], pelR: kipp(0.34, -LI, 0.62), tor: [0.12, 0.28, -0.04], bru: [0.10, 0.10, 0], head: [0.20, 0.10, -0.10], hL: [0.200, 0.800, 0.200], hR: [-0.300, 0.720, 0.020], cape: [0.2, 0.2, 0.1] }],
    [0.60, 'x', { pel: [-0.225, -0.432, -0.020], pelR: kipp(1.30, -LI, 1.22), tor: [0.14, 0.16, -0.04], bru: [0.08, 0.06, 0], head: [0.36, 0.16, -0.06], hL: [0.170, 0.780, 0.180], hR: [-0.300, 0.780, 0.080] }],
    [0.68, 'h', { arm: 'E', pel: [-0.230, -0.437, -0.020], pelR: kipp(1.54, -LI, 1.46), tor: [-0.02, 0.10, 0], bru: [-0.02, 0.02, 0], head: [-0.10, 0.10, 0.04] }],
  ], { pel: [-0.230, -0.437, -0.020], pelR: kipp(1.52, -LI, 1.52), tor: [0, 0.08, 0], bru: [0, 0.02, 0], head: [0.02, 0.50, 0.04], haL: [-0.380, 0.150, -0.010, [0.2, -0.2, -1]], haR: [-0.600, 0.028, 0.330, [0.5, 0.3, 1]], beL: [1.90, 0.90, 0.075, -1.0, 1.30, [0.2, 1, 0.5]], beR: [1.62, 0.985, 0.045, -1.15, 1.75, [0.2, 1, 0.3]], ...LIEGT },
  { W: [0.10, 0.36, -1.1], S: [0.22, -0.42, 0.2], fall: [0.30, 0.60, -0.115, -0.432], los: 0.32, ab: [0.32, 0.70], hub: 0.07, beine: (p, u) => { const n = sm(u, 0.12, 0.34);
    p.fL = [0.060, 0.045, 0.050, 0.45 * n, 0.14 + 0.3 * n]; p.fR = [-0.066, 0.045, -0.050, 0.60 * n, -0.34 + 0.3 * n]; p.kL = [0.35, 0, 1]; p.kR = [-0.35, 0, 1]; } });
  // Knie auf den Boden: die Fuesse kippen dabei ueber den Ballen auf den Spann
  const knie = (a, b, z = 0) => (p, u) => { const n = K(u, a, 0, [b, 'i'], 1), s = sm(u, b, b + 0.12); p.fL = [0.060 - 0.004 * n, 0.045 + 0.02 * sin(PI * n), 0.050 - 0.250 * n + z * n, 1.15 * n + 1.65 * s, 0.14]; p.fR = [-0.066 + 0.008 * n, 0.045 + 0.02 * sin(PI * n), -0.050 - 0.165 * n + z * n, 1.15 * n + 1.65 * s, -0.24]; p.kL = [0.15, -0.35 * n, 1]; p.kR = [-0.20, -0.35 * n, 1]; };
  // ---------- nach vorn: auf die Knie, ein Augenblick aufrecht, dann steif vornueber ----------
  sturz('fallB', 1.45, 0.76, 0, [
    [0.07, '', { pel: [0, -0.030, 0.010], pelR: kipp(0.06), tor: [0.24, -0.06, 0], bru: [0.16, 0, 0], head: [-0.12, 0, 0], hL: [0.060, 0.660, 0.145], hR: [-0.070, 0.640, 0.145] }],
    [0.20, '', { pel: [0, -0.070, 0.012], pelR: kipp(0.12), tor: [0.28, -0.04, 0.02], bru: [0.18, 0, 0], head: [0.22, 0, 0], hL: [0.030, 0.655, 0.135], hR: [-0.040, 0.640, 0.140] }],
    [0.38, 'x', { pel: [0, -0.236, 0.020], pelR: kipp(0.00), tor: [0.10, 0, 0.02], bru: [0.06, 0, 0], head: [0.16, 0, 0], hL: [0.060, 0.620, 0.130], hR: [-0.060, 0.620, 0.140] }],
    [0.50, 'h', { pel: [0, -0.240, 0.014], pelR: kipp(0.04), tor: [-0.02, 0.02, 0.03], bru: [-0.02, 0, 0], head: [-0.10, 0.06, 0.08], hL: [0.170, 0.500, 0.060], hR: [-0.170, 0.500, 0.050] }],
    [0.76, 'x', { pel: [0, -0.425, 0.120], pelR: kipp(1.36), tor: [0.06, 0.04, 0.05], bru: [-0.04, 0, 0], head: [-0.26, 0.45, 0], hL: [0.200, 0.560, 0.060], hR: [-0.215, 0.540, 0.050] }],
    [0.82, 'h', { arm: 'E', pel: [0, -0.442, 0.126], pelR: kipp(1.49), tor: [0.02, 0.05, 0.06], bru: [0.02, 0, 0], head: [-0.06, 0.70, 0] }],
  ], { pel: [0, -0.442, 0.126], pelR: kipp(1.47), tor: [0.02, 0.06, 0.06], bru: [0, 0, 0], head: [-0.10, 0.80, 0], haL: [0.260, 0.026, 0.130, [1, 0.3, 0]], haR: [-0.330, 0.026, 0.170, [-1, 0, -0.2]], beL: [PI - 0.16, 0.985, 0.060, 2.80, 0.30, [0.6, 0, 1]], beR: [PI + 0.12, 0.975, 0.060, 2.80, -0.45, [-0.8, 0.1, 1]], ...LIEGT },
  { W: [-0.42, 0.42, -0.3], S: [0.44, 0.34, 0.6], fall: [0.20, 0.38, -0.070, -0.236], los: 0.30, rock: 0.80, ruhe: 0.92, n: 30, ab: [0.52, 0.78], hub: 0.02, beine: knie(0.16, 0.38) });
  // ---------- ueber den eigenen Schild: zwei Schritte stolpern, der Schild kommt zuerst auf, der Mann haengt darueber ----------
  sturz('fallVL', 1.20, 0.62, 0, [
    [0.07, '', { pel: [0.006, -0.030, 0.030], pelR: kipp(0.16), tor: [0.20, 0.10, 0], bru: [0.10, 0, 0], head: [-0.22, 0, 0], hL: [0.070, 0.660, 0.240], hR: [-0.220, 0.720, 0.060] }],
    [0.26, '', { pel: [0.012, -0.080, 0.170], pelR: kipp(0.44), tor: [0.34, 0.06, 0], bru: [0.16, 0, 0], head: [-0.30, 0, 0], hL: [0.090, 0.640, 0.250], hR: [-0.250, 0.780, 0.140] }],
    [0.62, 'x', { pel: [0.010, -0.405, 0.330], pelR: kipp(1.28), tor: [0.16, 0.02, 0], bru: [0.10, 0, 0], head: [-0.36, -0.20, 0], hL: [0.220, 0.800, 0.130], hR: [-0.240, 0.880, 0.120] }],
    [0.70, 'h', { arm: 'E', pel: [0.010, -0.424, 0.336], pelR: kipp(1.38), tor: [0.10, 0, 0], bru: [0.14, 0, 0], head: [0.06, -0.40, 0] }],
  ], { pel: [0.010, -0.424, 0.336], pelR: kipp(1.36), tor: [0.12, 0, -0.04], bru: [0.16, 0, -0.04], head: [0.04, -0.60, 0], haL: [0.330, 0.026, 0.640, [1, 0.1, -0.2]], haR: [-0.270, 0.026, 0.800, [-1, 0.2, -0.1]], beL: [PI - 0.26, 0.98, 0.060, 2.80, 0.35, [0.8, 0, 1]], beR: [PI + 0.10, 0.985, 0.060, 2.80, -0.35, [-0.8, 0, 1]], ...LIEGT },
  { W: [-0.38, 0.74, -0.7], S: [0.030, 0.560, 0.35, 0.034, 1], fall: [0.26, 0.62, -0.085, -0.405], los: 0.36, rock: 0.80, ruhe: 0.90, ab: [0.44, 0.68], hub: 0.05, beine: (p, u) => { const a = K(u, 0.06, 0, 0.24, 1), b = K(u, 0.24, 0, 0.44, 1), h = sin(PI * a), g = sin(PI * b), k = sm(u, 0.36, 0.52);
    p.fR = [-0.066, 0.045 + 0.050 * h, -0.050 + 0.260 * a, 0.40 * h + 1.1 * k, -0.10]; p.fL = [0.060, 0.045 + 0.030 * g, 0.050 + 0.020 * b, 0.80 * a + 0.30 * g + 0.4 * k, 0.14]; p.kL = [0.15, 0, 1]; p.kR = [-0.20, 0, 1]; } });
  // ---------- nach vorn rechts gedreht: liegt halb auf dem Bauch, ein Knie angezogen, ein Arm unter dem Kopf ----------
  sturz('fallVR', 1.35, 0.68, VR, [
    [0.07, '', { pel: [-0.010, -0.026, 0.010], pelR: kipp(0.08, VR), tor: [0.10, -0.26, 0.16], bru: [0.06, -0.14, 0.08], head: [-0.06, 0.20, -0.14], hL: [0.120, 0.700, 0.180], hR: [-0.140, 0.640, 0.140] }],
    [0.24, '', { pel: [-0.030, -0.130, 0.030], pelR: kipp(0.22, VR, -0.20), tor: [0.30, -0.12, 0.06], bru: [0.18, 0, 0], head: [0.20, 0.06, 0], hL: [0.120, 0.640, 0.200], hR: [-0.100, 0.620, 0.170] }],
    [0.40, 'x', { pel: [-0.060, -0.240, 0.060], pelR: kipp(0.42, VR, -0.30), tor: [0.26, -0.06, 0.02], bru: [0.16, 0, 0], head: [0.06, 0, 0.10], hL: [0.160, 0.700, 0.200], hR: [-0.180, 0.760, 0.180] }],
    [0.68, 'x', { pel: [-0.130, -0.424, 0.150], pelR: kipp(1.30, VR, -0.42), tor: [0.12, 0.02, 0], bru: [0.06, 0, 0], head: [-0.24, -0.20, 0], hL: [0.210, 0.900, 0.130], hR: [-0.180, 0.940, 0.130] }],
    [0.76, 'h', { arm: 'E', pel: [-0.132, -0.434, 0.152], pelR: kipp(1.46, VR, -0.40), tor: [0.04, 0.02, 0], bru: [0.02, 0, 0], head: [-0.02, -0.50, 0.06] }],
  ], { pel: [-0.132, -0.434, 0.152], pelR: kipp(1.44, VR, -0.40), tor: [0.05, 0.02, 0], bru: [0.03, 0, 0], head: [-0.04, -0.62, 0.06], haL: [-0.020, 0.026, 0.600, [1, 0.1, 0.3]], haR: [-0.500, 0.026, 0.620, [-1, 0.2, 0.1]], beL: [PI - 1.15, 0.66, 0.060, 2.6, 0.9, [1, 0.05, 0.6]], beR: [PI + VR + 0.02, 0.985, 0.060, 2.80, -0.75, [-1, 0.1, 0.4]], ...LIEGT },
  { W: [-0.66, 0.12, 0.9], S: [0.40, 0.44, -0.5], fall: [0.24, 0.40, -0.130, -0.240], los: 0.30, rock: 0.80, n: 30, ab: [0.46, 0.74], hub: 0.03, beine: knie(0.14, 0.40, 0.02) });
  for (const [d, f] of [['deadA', 'fallA'], ['deadB', 'fallB']]) CLIPS[d] = { id: d, dur: 1, hit: 0, loop: false, neu: 1, arm: 0, n: 2, f: p => CLIPS[f].f(p, 1) };
}
stuerze();
