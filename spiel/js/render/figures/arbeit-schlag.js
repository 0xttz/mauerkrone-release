// Arbeit mit Schlagwerkzeugen: Axt, Spitzhacke, Hammer, Spaten. Im neuen Koerpermass, mit dem Handwerk aus bewegung.js.
// Jeder Schlag hat drei Tempi: ausholen (langsam, das Gewicht geht mit dem Werkzeug), schlagen (schnell: Becken, Rumpf, Schulter, Hand nacheinander), ausklingen (das Werkzeug steckt oder prallt, der Koerper federt nach).
// Takt wie in der Rechnung (jobs.js, army.js): Sie meldet Arbeit alle 14 Takte, beim siebten. dur ist deshalb ein Vielfaches von 1,4 s, der erste Treffer faellt auf 0,7 s. Den Ton spielt bildklang.js bei hit.
//
// Das Werkzeug steht in den Schluesselhaltungen in der WELT (Modellraum der Figur, Blick nach +z): welt = { hand: Stielende, kopf: Punkt, auf den der Stiel zeigt, klinge: Richtung der Schneide }.
// fuehre() rechnet das in den Brustraum um. Zwischen den Haltungen traegt der Rumpf das Werkzeug mit, so entsteht der Bogen, und an den Haltungen sitzt es auf den Zentimeter.
// Solange es steckt, steht es in der Welt fest und die Arme gehen dem Koerper nach: stecke(). Der Kopf schaut dabei auf die Stelle, die getroffen wird: schau().
import { B, J, K, eul, mul, app, inv, add, sub, norm, mixR, pose } from './rig.js';
import { schluessel, becken, nach, knoechel, KETTE } from './bewegung.js';

const sin = Math.sin, cos = Math.cos, PI = Math.PI, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, sm = (x, a, b) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const winkel = m => [Math.asin(cl(-m[5], -1, 1)), Math.atan2(m[2], m[8]), Math.atan2(m[3], m[4])]; // Umkehrung von eul
const Rx = a => [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)], nah = (w, zu) => w + 2 * PI * Math.round((zu - w) / (2 * PI)); // derselbe Winkel, so nah an zu wie moeglich
// Brustkorb einer Haltung: Drehung und Ort des Gelenks BRU im Modellraum (wie solve in rig.js)
const brust = p => { const Rp = eul(p.pelR), Rt = mul(Rp, eul(p.tor)), R = p.bru ? mul(Rt, eul(p.bru)) : Rt; return { R, t: add(add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL]))), app(Rt, sub(J[B.BRU], J[B.TOR]))) }; };
// Werkzeug aus der Welt in den Brustraum: at = Stielende, r = [Neigung, Drehung, 0, Drall]. vor = Winkel der Haltung davor, damit die Kurve nicht den langen Weg herum nimmt
function ausWelt(b, w, vor) {
  const Ri = inv(b.R), d = app(Ri, norm(sub(w.kopf, w.hand))), t = Math.acos(cl(d[1], -1, 1)); let y = Math.atan2(d[0], d[2]), dr = vor ? vor[3] : 0; if (vor) y = nah(y, vor[1]);
  if (w.klinge) { const q = app(inv(eul([t, y, 0])), app(Ri, w.klinge)); dr = Math.atan2(q[0], q[2]); if (vor) dr = nah(dr, vor[3]); } return { at: add(J[B.BRU], app(Ri, sub(w.hand, b.t))), r: [t, y, 0, dr] };
}
// Werkzeug der Haltung (im Brustraum gefuehrt) als Ort und Drehung im Modellraum
const werk = p => { const b = brust(p); return { o: add(b.t, app(b.R, sub(p.tr.at, J[B.BRU]))), R: mul(b.R, eul(p.tr.r)) }; };
// Bewegung aus Schluesselhaltungen wie schluessel(), dazu je Haltung tr.welt (Werkzeug an einer Stelle der Welt) oder tr.rumpf (dieselben Angaben im Rumpfraum: fuer Haltungen, in denen es darauf ankommt, wo die Haende vor dem Koerper liegen).
// o.fertig(p, u) = alles, was nach den Haltungen noch am Koerper geschieht (Becken, Federn): Es gilt schon, wenn die Welt umgerechnet wird
const RUMPFRAUM = { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: J[B.BRU] };
function fuehre(hut, keys, o = {}) {
  let f = null; const voll = K => { const s = schluessel(hut, K, o); return (p, u) => { s(p, u); o.fertig?.(p, u); }; };
  const bau = () => {
    const grob = voll(keys.map(([t, a, d]) => { const e = { ...d }; delete e.tr; return [t, a, e]; })), h = pose(); hut(h, 0); let vor = h.tr.r;
    f = voll(keys.map(([t, a, d]) => { if (!d.tr?.welt && !d.tr?.rumpf) return [t, a, d]; const { welt, rumpf, ...rest } = d.tr; let b = RUMPFRAUM; if (welt) { const q = pose(); grob(q, t); b = brust(q); } const w = ausWelt(b, welt || rumpf, vor); vor = w.r; return [t, a, { ...d, tr: { ...rest, ...w } }]; }));
  };
  return (p, u) => { if (!f) bau(); f(p, u); };
}
// Das Werkzeug steckt: der Punkt k (Werkzeugraum) bleibt, wo er bei fest war, der Schaft dreht um ihn um hebel. achse im Modellraum, sonst die Querachse der Klinge. Ab los zieht es sich in losT frei
const um = (v, a) => { const [x, y, z] = norm(v), c = cos(a), s = sin(a), t = 1 - c; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
function stecke(p, u, fest, { k, von, los, losT, hebel = 0, achse }) {
  if (u < von || u >= los + losT) return; const c = add(fest.o, app(fest.R, k)), R = achse ? mul(um(achse, hebel), fest.R) : mul(fest.R, Rx(hebel)), W = { o: sub(c, app(R, k)), R };
  if (u > los) { const F = werk(p), t = sm(u, los, los + losT); W.o = W.o.map((v, i) => v + (F.o[i] - v) * t); W.R = mixR(W.R, F.R, t); } p.tr = { ...p.tr, at: [...W.o, 1], r: winkel(W.R), m: 1 };
}
// Blick auf einen Punkt der Welt, soweit der Hals reicht. k = Anteil (0 laesst den Kopf, wie er ist)
function schau(p, ziel, k = 1) {
  const b = brust(p), o = add(b.t, app(b.R, [0, 0.20, 0.02])), d = norm(sub(ziel, o)), q = winkel(mul(inv(b.R), eul([Math.asin(cl(-d[1], -1, 1)), Math.atan2(d[0], d[2]), 0]))), h = [cl(q[0], -0.45, 0.70), cl(q[1], -1.15, 1.15), q[2] * 0.4];
  p.head = p.head.map((v, i) => v + (h[i] - v) * k);
}

// Wie weit Ausholen und Nachschwingen von Figur zu Figur und von Schlag zu Schlag auseinanderliegen, als Anteil des Wegs von Treffer zu Treffer (figures.js). Der Treffer selbst bleibt auf seinem Takt
export const EIGEN = 0.09;
// Atem: Brustkorb und Schultern heben sich um a (0 aus, 1 ein)
export { cl, sm, winkel, brust, ausWelt, werk, fuehre, stecke, schau, um };
export const atme = (p, a) => { p.bru[0] -= 0.030 * a; for (const k of ['cL', 'cR']) p[k] = [(p[k]?.[0] || 0) + 0.045 * a, p[k]?.[1] || 0]; };

export function schlagwerk(loop) {
  const N = { neu: 1 }, T = 1.4, sicher = p => { becken(p, p.pel[1], 0.995, 0.002); }, kette = k => Object.fromEntries(Object.entries(KETTE).map(([f, v]) => [f, v * k])); // kette: Vorlauf von Becken und Rumpf, in Zeit so lang wie bei den Hieben (clips.js)

  // ---------- chop: Baum faellen. Der Stamm steht 0,62 vor der Figur. Sie steht seitlich und einen halben Schritt zurueck, die linke Schulter zum Baum. Die Axt kommt schraeg ueber die rechte Schulter, laeuft rechts um den Koerper,
  // beisst vorn rechts in den Stamm, bleibt stecken und wird mit einem Ruck am Stiel geloest ----------
  // 0 bis 0,37 ausholen: das Gewicht geht aufs hintere Bein, die vordere Ferse hebt sich, die rechte Hand liegt am Kopf der Axt, der Koerper streckt sich · 0,37 bis 0,50 Schlag: Fuss auf, Becken, Rumpf, Arme, die rechte Hand rutscht den Stiel hinab
  // 0,50 Treffer · bis 0,59 die Axt steckt, der Koerper sackt nach und federt zurueck · bis 0,66 Stiel anheben, dann mit dem ganzen Gewicht hinunter: frei · bis 0,83 er richtet sich auf, die Axt schwingt zurueck · bis 1 ein Atemzug, die Hand fasst nach
  const HIT = 0.5, SCHNEIDE = [0, 0.362, 0.098], KERBE = [-0.134, 0.340, 0.486]; // Schneide im Werkzeugraum (props.js) und die Stelle im Stamm
  const IM_HOLZ = { hand: [0.015, 0.554, 0.217], kopf: [-0.210, 0.383, 0.442], klinge: [0.778, -0.440, 0.446] };
  const koerperAxt = p => {
    p.fL = knoechel(0.070, -0.030, -0.25); p.fR = knoechel(-0.110, -0.260, -1.00); p.kL = [-0.25, 0, 1]; p.kR = [-0.90, 0, 0.6];
    p.pel = [-0.016, -0.046, -0.145]; p.pelR = [0.06, -0.62, 0]; p.tor = [0.13, -0.10, 0]; p.bru = [0.05, -0.03, 0]; p.nek = [0.05, 0, 0]; p.head = [0.18, 0.70, 0]; p.cL = [0, 0]; p.cR = [0, 0]; p.eL = [1, -0.5, -0.4]; p.eR = [-1, -0.4, -0.5]; p.cape = [0.14, 0, 0.06];
  };
  const hutAxt = p => { koerperAxt(p); p.tr = { ...ausWelt(brust(p), { hand: [0.030, 0.490, -0.010], kopf: [-0.240, 0.360, -0.110], klinge: [0.1, -0.9, 0.3] }), gL: -0.015, gR: 0.215 }; };
  const OBEN = 0.37, LOS = 0.662, ZU = { cL: [0, 0.12], cR: [-0.03, 0.18], eR: [-1, -0.5, -0.2], eL: [1, -0.6, -0.3], kR: [-0.45, 0, 1], tr: { welt: IM_HOLZ, gR: 0.085 } }; // ZU: Arme, Knie und Griff, solange die Axt im Holz ist
  const axt = fuehre(hutAxt, [
    [0.12, '', { pel: [-0.045, -0.050, -0.180], pelR: [0.04, -0.76, 0.02], tor: [0.08, -0.20, -0.01], bru: [0.02, -0.07, -0.01], cL: [0.02, 0.06], cR: [0.05, -0.02], eR: [-0.8, -0.5, -0.6], eL: [0.8, -0.7, 0], tr: { rumpf: { hand: [-0.010, 0.560, 0.150], kopf: [-0.320, 0.470, 0.100], klinge: [0.1, -0.9, 0.3] }, gR: 0.240 }, cape: [0.12, 0.05, 0.06] }],
    [0.24, '', { pel: [-0.066, -0.052, -0.200], pelR: [0.00, -0.88, 0.03], tor: [0.00, -0.30, -0.03], bru: [-0.06, -0.11, -0.03], cL: [0.04, 0.10], cR: [0.12, -0.04], eR: [-0.9, -0.4, -0.4], eL: [0.7, -0.8, 0.1], kR: [-0.95, 0, 0.5], tr: { rumpf: { hand: [-0.030, 0.600, 0.230], kopf: [-0.310, 0.760, 0.070], klinge: [-0.2, 0.3, 0.9] }, gR: 0.262 }, cape: [0.10, 0.08, 0.06] }],
    [OBEN, 'h', { pel: [-0.060, -0.018, -0.190], pelR: [-0.06, -0.92, 0.03], tor: [-0.10, -0.32, -0.05], bru: [-0.14, -0.12, -0.04], cL: [0.06, 0.12], cR: [0.18, -0.08], eR: [-1, -0.2, -0.3], eL: [0.6, -0.8, 0.2], kR: [-0.95, 0, 0.5], tr: { rumpf: { hand: [-0.100, 0.760, 0.160], kopf: [-0.225, 0.975, -0.100], klinge: [-0.36, 0.62, 0.69] }, gR: 0.262 }, cape: [0.08, 0.10, 0.06] }],
    [0.44, '', { pel: [-0.020, -0.044, -0.150], pelR: [0.04, -0.52, 0], tor: [0.10, -0.08, 0.03], bru: [0.02, 0, 0.02], cL: [0.02, 0.10], cR: [0.04, 0.08], eR: [-1, -0.2, -0.3], eL: [0.9, -0.6, -0.1], kR: [-0.60, 0, 0.8], tr: { welt: { hand: [-0.110, 0.660, 0.160], kopf: [-0.440, 0.800, -0.050], klinge: [0.1, -0.5, 0.86] }, gR: 0.165 }, cape: [0.20, 0, 0.10] }],
    [HIT, 'x', { ...ZU, pel: [0.000, -0.050, -0.118], pelR: [0.07, -0.22, 0], tor: [0.13, 0.12, 0.04], bru: [0.05, 0.06, 0.02], cape: [0.28, -0.04, 0.14] }],
    [0.55, 'h', { ...ZU, pel: [0.004, -0.080, -0.098], pelR: [0.10, -0.18, 0], tor: [0.23, 0.15, 0.05], bru: [0.09, 0.07, 0.03], cape: [0.22, -0.04, 0.12] }],
    [0.59, '', { ...ZU, pel: [0.002, -0.062, -0.108], pelR: [0.08, -0.20, 0], tor: [0.16, 0.13, 0.04], bru: [0.06, 0.06, 0.02], cape: [0.16, -0.04, 0.10] }],
    [0.62, 'h', { ...ZU, pel: [0.000, -0.048, -0.104], pelR: [0.07, -0.21, 0], tor: [0.14, 0.13, 0.04], bru: [0.05, 0.06, 0.02], cape: [0.14, -0.04, 0.09] }],
    [LOS, 'x', { ...ZU, pel: [0.004, -0.082, -0.098], pelR: [0.10, -0.18, 0], tor: [0.25, 0.15, 0.05], bru: [0.10, 0.07, 0.03], cape: [0.22, -0.04, 0.12] }],
    [0.75, '', { pel: [-0.006, -0.030, -0.100], pelR: [0.05, -0.30, 0], tor: [0.09, 0.04, 0.02], bru: [0.01, 0.02, 0.01], eR: [-1, -0.4, -0.3], cL: [0.04, 0.06], cR: [0.04, 0.06], kR: [-0.65, 0, 0.85], tr: { welt: { hand: [-0.030, 0.560, 0.030], kopf: [-0.310, 0.480, 0.200], klinge: [0.6, -0.55, 0.58] }, gR: 0.090 }, cape: [0.06, 0.02, 0.06] }],
    [0.835, '', { pel: [-0.050, -0.030, -0.190], pelR: [-0.01, -0.74, 0.01], tor: [0.00, -0.16, 0], bru: [-0.04, -0.06, 0], eR: [-1, -0.4, -0.4], cL: [0.06, 0.04], cR: [0.06, 0], kR: [-0.90, 0, 0.6], tr: { welt: { hand: [-0.135, 0.540, -0.075], kopf: [-0.440, 0.490, -0.190], klinge: [0.3, -0.8, 0.5] }, gR: 0.120 }, cape: [0.04, 0.04, 0.05] }],
    [0.92, '', { pel: [-0.030, -0.042, -0.160], pelR: [0.04, -0.66, 0], tor: [0.10, -0.12, 0], bru: [0.03, -0.04, 0], tr: { welt: { hand: [0.020, 0.500, -0.030], kopf: [-0.260, 0.380, -0.190], klinge: [0.1, -0.9, 0.3] }, gR: 0.190 } }],
  ], {
    vor: kette(0.7), tritte: { fL: [[0.19, 0.29, { roll: 0.12 }, 0], [0.385, 0.455, { roll: 0 }, 0]], fR: [[0.42, 0.50, { roll: 0.26 }, 0], [0.74, 0.84, { roll: 0 }, 0]] },
    fertig: (p, u) => { // der Schlag geht durch den Koerper: Rumpf und Becken federn nach, der Kopf nickt. Luft holen beim Ausholen, ausstossen im Schlag, ein tiefer Atemzug danach
      const r = nach(u, HIT, 3.2, 9); p.tor[0] += 0.03 * r; p.pel[2] += 0.008 * r; atme(p, sm(u, 0.04, 0.34) * (1 - sm(u, 0.40, 0.50)) + 1.2 * sm(u, 0.74, 0.86) * (1 - sm(u, 0.88, 1))); schau(p, KERBE, 1); p.head[0] += 0.06 * nach(u, HIT, 3.6, 8); sicher(p);
    },
  });
  let fest = null;
  loop('chop', T, (p, u) => {
    axt(p, u); fest ||= (() => { const q = pose(); axt(q, HIT); return werk(q); })();
    // am Stiel rucken: erst ein wenig hoch, dann mit dem ganzen Gewicht hinunter, die Schneide hebelt sich aus der Kerbe. Davor zittert der Stiel vom Schlag
    stecke(p, u, fest, { k: SCHNEIDE, von: HIT, los: LOS, losT: 0.08, achse: [-0.69, 0, -0.69], hebel: -0.10 * sm(u, 0.58, 0.62) + 0.34 * sm(u, 0.63, LOS) + 0.035 * nach(u, HIT, 9, 16) });
  }, { ...N, hit: HIT, n: 48 });

  // ---------- hammer: ein Schlag je 14 Takte auf das Werkstueck. Die Bahn trifft waagerecht auf HAMMER_ZIEL, 0,34 hoch und 0,37 vor der Figur (Amboss, Klotz, Bank). hammerM: dort steht ein Meissel oder Keil, getroffen wird sein Kopf 0,13 darueber ----------
  // 0 bis 0,34 ausholen: das Gewicht geht aufs hintere Bein, der Hammer steigt vor dem Gesicht hoch und faellt hinter die Schulter · bis 0,5 Schlag: Becken, Rumpf, Arm, zuletzt das Handgelenk · bis 0,6 prallt er zurueck und tippt nach · bis 0,85 richtet sich der Mann auf, atmet, die Linke rueckt das Werkstueck
  const BAHN = [0, 0.152, 0.049], auf = (v, n) => v.map((q, i) => q + n[i]), mal = (v, k) => v.map(q => q * k), quer = (y, z) => { const n = norm(z), d = y[0] * n[0] + y[1] * n[1] + y[2] * n[2]; return norm(y.map((v, i) => v - d * n[i])); };
  // Werkzeug so halten, dass der Punkt k = [Schaft, Arbeitsseite] auf ziel sitzt: y = Richtung des Schafts, z = Richtung der Arbeitsseite
  const treff = (ziel, k, y, z) => { const n = norm(z), s = quer(y, n), h = auf(auf(ziel, mal(s, -k[0])), mal(n, -k[1])); return { hand: h, kopf: auf(h, mal(s, 0.3)), klinge: n }; };
  const richtung = (a, b) => { const d = norm(sub(b, a)); return [Math.acos(cl(d[1], -1, 1)), Math.atan2(d[0], d[2]), 0]; };
  const haemmern = ({ y, z = 0.37, meissel, zange, k = 0, wieg = 1 }) => {
    const Z = [0, y, z], L = meissel ? [0.024, y - 0.024, z - 0.032] : zange ? [0.105, y + 0.042, z - 0.143] : [0.090, y + 0.055, z - 0.115], spitze = meissel ? [-0.004, y - 0.16, z + 0.015] : zange ? [0.074, y - 0.007, z] : [0, y + 0.004, z + 0.005], hoch = (dy, a) => { const w = treff([0, y + dy, z - dy * 0.5], [0.152, 0.049], [0.22, a, 0.96], [0, -1, a]); return w; };
    const hut = p => {
      p.fL = knoechel(0.082, 0.062, 0.18); p.fR = knoechel(-0.088, -0.082, -0.52); p.kL = [0.24, 0, 1]; p.kR = [-0.40, 0, 1]; p.haengt = 1; p.pel = [0.004, -0.040, -0.012]; p.pelR = [0.15, -0.08, 0]; p.tor = [0.22, -0.02, 0]; p.bru = [0.08, 0, 0]; p.nek = [0.04, 0, 0]; p.head = [0.12, 0.05, 0]; p.cL = [0.00, 0.09]; p.cR = [0.02, 0.02]; p.cape = [0.14, 0, 0.06];
      p.eL = [1.0, -0.26, -0.18]; p.eR = [-1.0, -0.24, -0.18]; p.hL = [...L, 1]; p.tl = { r: richtung(L, spitze), m: 1, gR: 0 }; const b = brust(p); p.tr = { ...ausWelt(b, hoch(0.075, 0.30)), gR: 0 };
    };
    const heb = (h, d, n) => ({ tr: { welt: { hand: h, kopf: auf(h, mal(norm(d), 0.3)), klinge: norm(n) } } }), rueck = v => zange ? [...L, 1] : [L[0] + v[0], L[1] + v[1], L[2] + v[2], 1];
    const f = fuehre(hut, [
      [0.14, '', { pel: [-0.014, -0.042, -0.026], pelR: [0.13, -0.18, 0.01], tor: [0.12, -0.14, -0.01], bru: [0.02, -0.06, 0], cR: [0.05, 0.00], eR: [-1.0, -0.18, -0.20], hL: rueck([0.006, 0.004, -0.008]), ...heb([-0.135, y + 0.23, 0.225], [0.10, 0.62, 0.78], [0, -0.78, 0.62]) }],
      [0.25, '', { pel: [-0.024, -0.044, -0.036], pelR: [0.11, -0.28, 0.02], tor: [0.11, -0.26, -0.03], bru: [0.00, -0.12, -0.02], cR: [0.12, -0.02], cL: [-0.04, 0.13], eR: [-1.0, -0.06, -0.20], hL: rueck([0.006, 0.012, -0.020]), ...heb([-0.185, 0.765 + 0.03 * k, 0.140], [0.05, 0.98, 0.10], [0, -0.10, 1]) }],
      [0.355, 'h', { pel: [-0.028, -0.046, -0.040], pelR: [0.10, -0.32, 0.03], tor: [0.08, -0.32, -0.05], bru: [-0.05, -0.14, -0.03], cR: [0.20, -0.06], cL: [-0.06, 0.15], eR: [-1.0, 0.08, -0.14], hL: rueck([0.006, 0.016, -0.026]), ...heb([-0.190, 0.855 + 0.03 * k, 0.045], [0.10, 0.42 - 0.2 * k, -0.90], [0, 0.90, 0.42]) }],
      [0.445, '', { pel: [-0.004, -0.046, -0.010], pelR: [0.12, -0.10, 0], tor: [0.12, -0.10, 0], bru: [0.02, -0.02, 0], cR: [0.08, 0.05], eR: [-1.0, -0.06, -0.20], hL: rueck([0, 0, 0]), ...heb([-0.135, 0.70, 0.190], [0.12, 0.90, 0.42], [0, -0.42, 0.90]) }],
      [0.5, 'x', { pel: [0.010, -0.066, 0.010], pelR: [0.20, 0.02, 0], tor: [0.28, 0.06, 0], bru: [0.11, 0.04, 0], cR: [0.01, 0.08], eR: [-1.0, -0.18, -0.16], eL: [1.0, -0.22, -0.16], tr: { welt: treff(Z, [0.152, 0.049], [0.22, 0, 1], [0, -1, 0]) } }],
      [0.565, 'h', { pel: [0.010, -0.072, 0.008], pelR: [0.20, 0.02, 0], tor: [0.28, 0.05, 0], bru: [0.12, 0.03, 0], cR: [0.03, 0.07], eR: [-1.0, -0.16, -0.18], tr: { welt: hoch(0.050, 0.26) } }],
      [0.635, 'h', { pel: [0.008, -0.062, 0.004], pelR: [0.18, 0.00, 0], tor: [0.25, 0.03, 0], bru: [0.10, 0.02, 0], eR: [-1.0, -0.20, -0.18], tr: { welt: hoch(0.014, 0.06) } }],
      [0.78, '', { pel: [0.006, -0.042, -0.008], pelR: [0.12, -0.06, 0], tor: [meissel ? 0.21 : 0.15, -0.01, 0], bru: [meissel ? 0.06 : 0.02, 0, 0], cL: [0.00, 0.10], cR: [0.02, 0.03], eR: [-1.0, -0.22, -0.18], hL: rueck([0.004 * wieg, 0.002, -0.004]), tr: { welt: hoch(0.060, 0.24) } }],
    ], { vor: kette(0.75), fertig: (p, u) => { const r = nach(u, 0.5, 3.4, 10); p.tor[0] += 0.026 * r; atme(p, sm(u, 0.05, 0.34) * (1 - sm(u, 0.39, 0.5)) + 0.85 * sm(u, 0.65, 0.84) * (1 - sm(u, 0.86, 1))); schau(p, Z, 0.92); p.head[0] += 0.05 * r; sicher(p); } });
    return (p, u) => { f(p, u); };
  };
  for (const [id, k, wieg] of [['hammer', 0, 1], ['hammer2', 1, -1.5]]) loop(id, T, haemmern({ y: 0.34, k, wieg }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });
  for (const [id, k, wieg] of [['hammerM', 0, 1], ['hammerM2', 1, -1.5]]) loop(id, T, haemmern({ y: 0.47, meissel: 1, k, wieg }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });

  // Die linke Zangenbacke sitzt seitlich vom Hammer. Die Bahn des Ambosses ist
  // 0,38 über dem Hallenboden, das Eisen darauf wird von 0,020 auf 0,012 dünn.
  for (const [id, y, k, wieg] of [['hammerEsse', 0.398, 0, 1], ['hammerEsse2', 0.398, 1, -1.5], ['hammerDraht', 0.364, 0, 1]])
    loop(id, T, haemmern({ y, k, wieg, zange: true }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });
  // Auf dem Rand der Drahtspule, später auf der flacheren Mitte des Geflechts.
  for (const [id, y, z] of [['hammerSpule', 0.532, 0.401], ['hammerKette', 0.491, 0.342]])
    loop(id, T, haemmern({ y, z, meissel: true }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });
  loop('hammerKolben', T, haemmern({ y: 0.416 }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });
  // Auf der Bank liegt die Stange oder das Leder flach, der Bogner setzt hier den Meißel auf.
  // Der Spund sitzt oben auf dem Fass. Alle drei Ziele folgen der Haltung beim Absetzen.
  for (const [id, y, meissel] of [['hammerBank', 0.467], ['hammerBankM', 0.620, 1], ['hammerFass', 0.590]]) loop(id, T, haemmern({ y, z: 0.303, meissel }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });

  // Beil auf dem Zerwirktisch und dem niedrigeren Hackklotz, jeweils bis ins Fleisch.
  for (const [id, y, z] of [['jagdBeil', 0.565, 0.334], ['schweineBeil', 0.408, 0.38]])
    loop(id, T, haemmern({ y, z }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });

  // ---------- brechen: Haue in die Wand. Ausgeholt wird wie beim Faellen ueber die rechte Schulter, die Spitze faehrt 0,33 hoch und 0,48 vor der Figur in den Fels, steckt, und der ganze Mann haengt sich nach hinten an den Stiel, bis der Block nachgibt ----------
  // Gleicher zweihändiger Schwung, aber anderes Blatt und ein tieferer
  // Treffer, wenn die Holzfällerin am liegenden Stamm steht.
  const brechen = (k, holz = false) => {
    const SPITZE = holz ? SCHNEIDE : [0, 0.340, 0.185], WAND = holz ? [0, 0.245, 0.49] : [0, 0.330, 0.480];
    const IM_FELS = holz ? treff(WAND, SPITZE.slice(1), [-0.12, -0.62, 0.78], [0, -0.78, -0.62])
      : treff(WAND, SPITZE.slice(1), [-0.38, -0.80, -0.10], [0.12, -0.28, 0.94]);
    const hebel = holz ? 0.13 : 0.36;
    const GELOEST = (() => { const R = um([1, 0, 0], -hebel), d = v => add(WAND, app(R, sub(v, WAND))); return { hand: d(IM_FELS.hand), kopf: d(IM_FELS.kopf), klinge: app(R, IM_FELS.klinge) }; })(); // so steht der Stiel, wenn der Block nachgibt
    const hut = p => { koerperAxt(p); p.fL = knoechel(0.092, 0.040, -0.05); p.fR = knoechel(-0.115, -0.230, -0.85); p.kL = [0.05, 0, 1]; p.kR = [-0.80, 0, 0.7]; p.haengt = 1; p.pel = [-0.010, -0.050, -0.110]; p.pelR = [0.08, -0.40, 0]; p.tor = [0.18, -0.06, 0]; p.bru = [0.06, 0, 0]; p.tr = { ...ausWelt(brust(p), { hand: [0.070, 0.560, 0.120], kopf: [-0.180, 0.400, 0.170], klinge: [0.40, -0.35, 0.85] }), gL: -0.030, gR: 0.170 }; };
    const FEST = { cL: [0, 0.14], cR: [-0.02, 0.16], eR: [-1, -0.4, -0.2], eL: [1, -0.4, -0.3], tr: { welt: IM_FELS, gR: holz ? 0.052 : 0.120 } };
    const f = fuehre(hut, [
      [0.12, '', { pel: [-0.040, -0.050, -0.150], pelR: [0.04, -0.62, 0.02], tor: [0.08, -0.18, -0.01], bru: [0.02, -0.06, 0], cR: [0.05, 0], tr: { rumpf: { hand: [-0.010, 0.560, 0.170], kopf: [-0.300, 0.480, 0.120], klinge: [0.2, -0.7, 0.6] }, gR: 0.215 } }],
      [0.24, '', { pel: [-0.062, -0.046, -0.175], pelR: [0.00, -0.76, 0.03], tor: [0.00, -0.28, -0.03], bru: [-0.06, -0.10, -0.02], cL: [0.04, 0.10], cR: [0.12, -0.04], eR: [-0.9, -0.4, -0.4], eL: [0.7, -0.8, 0.1], tr: { rumpf: { hand: [-0.030, 0.620, 0.225], kopf: [-0.290, 0.800, 0.080], klinge: [-0.2, 0.3, 0.9] }, gR: 0.235 } }],
      [0.365, 'h', { pel: [-0.058, -0.014 - 0.01 * k, -0.170], pelR: [-0.06, -0.80, 0.03], tor: [-0.12, -0.30, -0.05], bru: [-0.15, -0.12, -0.03], cL: [0.08, 0.12], cR: [0.20, -0.08], eR: [-1, -0.2, -0.3], eL: [0.6, -0.8, 0.2], tr: { rumpf: { hand: [-0.090, 0.785 + 0.02 * k, 0.150], kopf: [-0.200, 0.990, -0.110], klinge: [-0.30, 0.66, 0.69] }, gR: 0.235 } }],
      [0.44, '', { pel: [-0.016, -0.044, -0.092], pelR: [0.05, -0.38, 0], tor: [0.10, -0.06, 0.02], bru: [0.02, 0, 0.01], cL: [0.02, 0.12], cR: [0.04, 0.10], eR: [-1, -0.2, -0.3], eL: [0.9, -0.6, -0.1], tr: { rumpf: { hand: [-0.040, 0.790, 0.215], kopf: [-0.300, 0.935, 0.080], klinge: [0.05, 0.25, 0.95] }, gR: 0.165 } }],
      [0.5, 'x', { ...FEST, pel: [0.006, -0.066, -0.048], pelR: [0.14, 0.02, 0], tor: [0.26, 0.16, 0.02], bru: [0.12, 0.08, 0.01] }],
      [0.545, 'h', { ...FEST, pel: [0.008, -0.082, -0.022], pelR: [0.16, 0.04, 0], tor: [0.30, 0.17, 0.02], bru: [0.13, 0.08, 0.01] }],
      [0.64, 'h', { ...FEST, pel: [-0.004, -0.120, -0.100], pelR: [0.10, -0.04, 0], tor: [0.10, 0.16, 0], bru: [0.00, 0.08, 0], cL: [0, 0.16], cR: [0, 0.18] }],
      [0.70, '', { ...FEST, pel: [-0.004, -0.108, -0.086], pelR: [0.10, -0.04, 0], tor: [0.13, 0.17, 0], bru: [0.04, 0.08, 0], tr: { welt: GELOEST, gR: 0.060 } }],
      [0.775, '', { pel: [-0.008, -0.074, -0.082], pelR: [0.10, -0.12, 0], tor: [0.15, 0.10, 0], bru: [0.03, 0.05, 0], tr: { welt: { hand: [0.100, 0.620, 0.190], kopf: [-0.060, 0.430, 0.200], klinge: [0.25, -0.30, 0.92] }, gR: 0.080 } }],
      [0.86, '', { pel: [-0.018, -0.044, -0.116], pelR: [0.06, -0.36, 0], tor: [0.12, -0.05, 0], bru: [0.02, 0, 0], tr: { welt: { hand: [0.060, 0.585, 0.090], kopf: [-0.190, 0.430, 0.150], klinge: [0.40, -0.35, 0.85] }, gR: 0.160 } }],
    ], { vor: kette(0.7), fertig: (p, u) => { const r = nach(u, 0.5, 3.4, 9); p.tor[0] += 0.03 * r; p.pel[2] += 0.008 * r; atme(p, sm(u, 0.04, 0.32) * (1 - sm(u, 0.40, 0.5)) + 1.1 * sm(u, 0.72, 0.86) * (1 - sm(u, 0.88, 1))); schau(p, WAND, 0.95); p.head[0] += 0.05 * nach(u, 0.5, 3.6, 8); sicher(p); } });
    let fest = null; return (p, u) => {
      // Das Beil fährt bis zum Einschlag beschleunigt hinunter. Im Holz
      // braucht es zum Lösen nur einen kleinen Ruck am Stiel.
      const t = holz ? cl((u - 0.44) / 0.06) : 0;
      f(p, u + 0.03 * (t * t * t - t));
      fest ||= (() => { const q = pose(); f(q, 0.5); return werk(q); })();
      stecke(p, u, fest, { k: SPITZE, von: 0.5, los: 0.685, losT: 0.08, achse: [1, 0, 0], hebel: -(hebel + 0.06) * sm(u, 0.545, 0.64) + 0.06 * sm(u, 0.64, 0.69) + 0.03 * nach(u, 0.5, 9, 16) }); };
  };
  loop('stammHauen', T, brechen(0, true), { ...N, eigen: EIGEN, hit: 0.5, n: 40 });
  loop('spalten', T, haemmern({ y: 0.395 }), { ...N, eigen: EIGEN, hit: 0.5, n: 36 });

  // Das Blatt läuft quer durch den Stamm auf dem Sägebock. Asymmetrischer Sägehub:
  // kraftvoller Druckhub mit Oberkörper-Einsatz, leichterer schnellerer Rückhub.
  loop('bockSaegen', 0.85, (p, u) => {
    const zug = K(u, 0, -0.95, 0.08, -1.0, [0.58, 'i'], 1.0, 0.66, 0.95, [0.94, 'o'], -0.95, 1, -0.95);
    const atem = K(u, 0, 0.82, 0.10, 0.90, 0.58, 0.08, 0.70, 0.22, 0.94, 0.85, 1, 0.82);
    const druck = Math.max(0, zug);
    p.fL = knoechel(0.10, 0.07, 0.20, -0.02 * Math.max(0, -zug));
    p.fR = knoechel(-0.10, -0.09, -0.34, 0.055 * druck);
    p.pel = [0.014, -0.045 - 0.006 * druck, -0.032 + 0.016 * zug];
    p.pelR = [0.15 + 0.025 * zug, -0.04 + 0.06 * zug, 0];
    p.tor = [0.245 + 0.055 * zug, -0.24 + 0.18 * zug, 0.04];
    p.bru = [0.075 + 0.02 * zug, -0.08 + 0.06 * zug, 0];
    p.cL = [0.02, 0.10]; p.cR = [0.045 * druck + 0.01, 0.06 + 0.06 * druck];
    p.tr = { at: [-0.052, 0.556, 0.105 + 0.085 * zug, 1], r: [PI / 2, 0, 0], m: 1, gR: 0 };
    p.hL = [0.125, 0.548, 0.292, 1];
    p.eR = [-0.95, -0.14, -0.45]; p.eL = [0.95, -0.32, -0.22];
    atme(p, atem);
    sicher(p); schau(p, [-0.052, 0.505, 0.30]);
  }, { ...N, eigen: EIGEN, n: 24, hit: 0.25 });
  loop('brechen', T, brechen(0), { ...N, eigen: EIGEN, hit: 0.5, n: 40 }); loop('brechen2', T, brechen(1), { ...N, eigen: EIGEN, hit: 0.5, n: 40 });
}
