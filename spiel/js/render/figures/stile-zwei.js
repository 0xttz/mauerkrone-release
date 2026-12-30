// Kampfstile mit zweihaendiger Waffe: Axtkaempfer und Klosterbruder, dazu Stollengraeber, Bannertraeger und Feldscher.
// Muster und Messlatte: stile-schild.js. FECHT[figur] = Hut, Abwehr, Treffer und Gruss ohne Schule, STILE[figur] = [erste, zweite Schule] wie in js/data/drill.js.
//
// Beide Haende haengen am Schaft, darum fuehrt hier die Waffe: Ein Schluesselbild nennt, wo die rechte Hand ist und wohin Schaft und Schneide zeigen, die Arme folgen.
//   W rechte Hand im Rumpfraum (oder M im Modellraum) · D Richtung des Schafts (Modellraum, zur Klinge) · E Richtung der Schneide · g [rechte, linke Griffstelle auf dem Schaft]
//   s Reichweite des Schafts vom Griff aus [unten, oben] · li / re [x,y,z,Anteil] freie Hand im Rumpfraum, Anteil 0 = am Schaft · fL / fR Fuss [x, z, Drehung, Ferse 0..1, Hub] · sonst wie in rig.js
// schwung() legt durch die Schluesselbilder eine glatte Kurve: Waffen laufen auf Boegen, die Huefte eilt etwas voraus, Umhaenge haengen nach. Fuesse stehen fest und wandern nur in ihren Schritten (tritt).
import { CLIPS } from './clips.js';
import { huten, S, C, PI } from './stil-kit.js';
import { B, eul, mul, app, inv, add, sub, sc, dot, cross, norm, len } from './rig.js';
import { ALT } from './altmass.js';
const J = ALT.J; // gerechnet wird im alten Koerpermass, altmass.js zieht die fertige Haltung auf den heutigen Koerper

const max = Math.max, min = Math.min, sin = Math.sin, cos = Math.cos, cl = (v, a, b) => max(a, min(b, v)), weich = t => { t = cl(t, 0, 1); return t * t * (3 - 2 * t); };
const RUHE = { pel: [0, -0.02, 0], pelR: [0, 0, 0], tor: [0.04, 0, 0], head: [0, 0, 0], W: [-0.05, 0.6, 0.2], D: [0, 1, 0], E: [0, 0, 1], g: [0, -0.12], eL: [0.75, -0.8, -0.2], eR: [-0.75, -0.8, -0.2], li: [0.12, 0.5, 0.12, 0], re: [-0.12, 0.5, 0.12, 0], fL: [0.08, 0.05, 0.2, 0, 0], fR: [-0.08, -0.05, -0.3, 0, 0], cape: [0.12, 0, 0.06], s: [-0.26, 0.36], x: [0, 0, 0, 0] };
const KANAL = Object.keys(RUHE).filter(k => k !== 'D' && k !== 'E');

// Schaft und Schneide <-> Quaternion: so dreht die Waffe ohne Schlenker von einer Lage in die naechste
const quat = (D, E) => { const y = norm(D), z = norm(sub(E, sc(y, dot(E, y)))), x = cross(y, z), t = x[0] + y[1] + z[2]; let q; if (t > 0) { const s = 2 * Math.sqrt(t + 1); q = [s / 4, (y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s]; } else if (x[0] > y[1] && x[0] > z[2]) { const s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [(y[2] - z[1]) / s, s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s]; } else if (y[1] > z[2]) { const s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(z[0] - x[2]) / s, (y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s]; } else { const s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(x[1] - y[0]) / s, (z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4]; } return q; };
const mat = q => { const l = Math.hypot(...q) || 1, [w, x, y, z] = q.map(v => v / l); return [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)]; };
const winkel = R => { const s = cl(-R[5], -1, 1); return Math.abs(s) > 0.99998 ? [s * PI / 2, Math.atan2(s * R[1], R[0]), 0] : [Math.asin(s), Math.atan2(R[2], R[8]), Math.atan2(R[3], R[4])]; }; // Drehmatrix -> Neigung, Drehung, Rollen wie eul()
const rumpf = q => { const Rp = eul(q.pelR), tp = add(J[B.PEL], q.pel), Rt = mul(Rp, eul(q.tor)), tt = add(tp, app(Rp, sub(J[B.TOR], J[B.PEL]))); return { Rp, tp, Rt, tt, aus: v => add(tt, app(Rt, sub(v, J[B.TOR]))), ein: v => add(J[B.TOR], app(inv(Rt), sub(v, tt))) }; };
const ganz = (h, d) => { const q = { ...h, ...d }; if (q.M) { q.W = rumpf(q).ein(q.M); delete q.M; } if (!d || d.D || d.E || !q.q) q.q = quat(q.D, q.E); return q; };

// Der Schaft darf nicht durch Rumpf, Huefte oder Kopf: tiefste Eindringung suchen und die Waffe um dieses Stueck hinausschieben
const HUELLE = [[0.485, 0.735, 0.155, 0.108], [0.29, 0.485, 0.160, 0.138]]; // Rumpf und Rock als Walzen: von, bis, halbe Breite, halbe Tiefe
function frei(R, Rh, th, a, y, [lo, hi]) {
  let m = 0, w = null; for (let i = 0; i <= 14; i++) {
    const v = add(a, sc(y, lo + (hi - lo) * i / 14)), h = app(inv(Rh), sub(v, th)), kx = h[0], ky = h[1] - 0.115, kz = h[2] - 0.004, kl = Math.hypot(kx, ky, kz), kt = 0.128 - kl; if (kt > m) { m = kt; w = app(Rh, sc([kx, ky, kz], 1 / (kl || 1))); }
    for (let n = 0; n < 2; n++) { const [u, o, X, Z] = HUELLE[n], q = n ? add(J[B.PEL], app(inv(R.Rp), sub(v, R.tp))) : R.ein(v); if (q[1] < u || q[1] > o) continue; const e = q[1] > 0.67 ? 1 - (q[1] - 0.67) * 4 : 1, l = Math.hypot(q[0] / (X * e), q[2] / (Z * e)); if (l >= 1) continue; const t = (1 - l) * (Math.abs(q[0]) > Math.abs(q[2]) * 1.6 ? X : Z) * e; if (t > m) { m = t; w = app(n ? R.Rp : R.Rt, norm([q[0] / (X * X), 0, q[2] / (Z * Z)])); } }
  } return w ? sc(w, m) : null;
}
// Haltung in die Figur schreiben. Reicht ein Arm nicht bis an den Schaft, gibt die Waffe nach; reicht ein Bein nicht, hebt sich die Ferse
function setz(p, q, ohne) {
  const R = rumpf(q); p.pel = [...q.pel]; p.pelR = [...q.pelR]; p.tor = [...q.tor]; p.head = [...q.head]; p.eL = [...q.eL]; p.eR = [...q.eR]; p.cape = [...q.cape];
  if (!ohne) {
    const M = mat(q.q), y = [M[1], M[4], M[7]], Rh = mul(R.Rt, eul(q.head)), th = R.aus(J[B.HEAD]); let a = sub(R.aus(q.W), sc(y, q.g[0])); const sL = R.aus(J[B.UAL]), sR = R.aus(J[B.UAR]);
    for (let i = 0; i < 14; i++) { let fest = true; if (i < 11) { const w = frei(R, Rh, th, a, y, q.s); if (w) { a = add(a, sc(w, 0.8)); fest = false; } } for (const [s, g, f] of [[sR, q.g[0], q.re[3]], [sL, q.g[1], q.li[3]]]) { if (f > 0.5) continue; const d = sub(add(a, sc(y, g)), s), l = len(d); if (l > 0.2986) { a = sub(a, sc(d, (l - 0.2985) / l * 0.75)); fest = false; } } if (fest) break; }
    p.tr = { at: [...a, 1], r: winkel(M), m: 1, gR: null }; const hand = (g, f) => { const h = add(a, sc(y, g)), o = R.ein(h); return f[3] > 0 ? [0, 1, 2].map(i => o[i] + (f[i] - o[i]) * f[3]) : o; }; p.hR = hand(q.g[0], q.re); p.hL = hand(q.g[1], q.li);
  } else { p.hR = q.re.slice(0, 3); p.hL = q.li.slice(0, 3); }
  for (const [k, n, T, s] of [['fL', 'kL', B.THL, 1], ['fR', 'kR', B.THR, -1]]) {
    const [x, z, d, h0, hub] = q[k], H = add(R.tp, app(R.Rp, sub(J[T], J[B.PEL]))), ort = h => [x + sin(d) * 0.07 * (1 - cos(h)), 0.052 + hub + 0.078 * sin(h), z + cos(d) * 0.07 * (1 - cos(h))]; let h = h0; for (let i = 0; i < 12 && h < 1.1 && len(sub(ort(h), H)) > 0.3745; i++) h += 0.09;
    p[k] = [...ort(h), h, d]; const w = d * 0.65 + q.pelR[1] * 0.35; p[n] = [sin(w) + s * 0.12 * cos(w), 0, cos(w) - s * 0.12 * sin(w)];
  }
}

// ---------- glatte Kurve durch Schluesselbilder ----------
// Art eines Schluesselbilds: 's' natuerlich, 'x' Aufprall (beschleunigt hinein, dort steht alles), 'd' durchgezogen (hoechste Geschwindigkeit im Treffpunkt), 'h' steht still
const flach = q => { const r = []; for (const k of KANAL) r.push(...q[k]); r.push(...q.q); return r; };
const LAGE = (() => { const o = {}; let i = 0; for (const k of KANAL) { o[k] = [i, RUHE[k].length]; i += RUHE[k].length; } o.q = [i, 4]; return o; })();
const ALLES = Object.keys(LAGE), RUMPF = ['pel', 'pelR', 'tor'], EILT = { pel: 0.035, pelR: 0.045, tor: 0.015 };
function kurve(keys) {
  const T = keys.map(k => k[0]), X = keys.map(k => flach(k[2])), n = T.length, m = X[0].length, qi = LAGE.q[0]; for (let i = 1; i < n; i++) { let d = 0; for (let c = 0; c < 4; c++) d += X[i][qi + c] * X[i - 1][qi + c]; if (d < 0) for (let c = 0; c < 4; c++) X[i][qi + c] *= -1; }
  const A = X.map(() => new Float64Array(m)), Z = X.map(() => new Float64Array(m)); // Steigung hinein, hinaus
  for (let i = 1; i < n - 1; i++) for (let c = 0; c < m; c++) { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], a = (X[i][c] - X[i - 1][c]) / h0, b = (X[i + 1][c] - X[i][c]) / h1, art = keys[i][1]; if (art === 'x') { A[i][c] = a * (keys[i][3] ?? 2.5); continue; } if (art === 'h') continue; if (art === 'd') { A[i][c] = a * 2.1; Z[i][c] = a * b > 0 ? Math.sign(b) * min(Math.abs(a) * 2.1, Math.abs(b) * 2.6) : 0; continue; } if (a * b > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; A[i][c] = Z[i][c] = (w1 + w2) / (w1 / a + w2 / b); } }
  const wert = (u, c0, l) => { let i = 0; while (i < n - 2 && u > T[i + 1]) i++; const h = T[i + 1] - T[i], t = cl((u - T[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t; const r = []; for (let c = c0; c < c0 + l; c++) r.push(X[i][c] * (2 * t3 - 3 * t2 + 1) + Z[i][c] * h * (t3 - 2 * t2 + t) + X[i + 1][c] * (3 * t2 - 2 * t3) + A[i + 1][c] * h * (t3 - t2)); return r; };
  return (u, dur, nur) => { const q = {}, b = weich(min(u, 1 - u) / 0.12); for (const k of nur || ALLES) { const [o, l] = LAGE[k], v = u + (EILT[k] || 0) / dur * b; q[k] = wert(v, o, l); } return q; };
}
// Fuesse: [Fuss 'L'|'R', von, bis, [x, z, Drehung, Ferse], Hub]
function gehe(q, u, T, h) { for (const s of ['L', 'R']) { let f = h['f' + s]; for (const [w, a, b, z, hub = 0.05] of T) if (w === s && u > a) { const n = [z[0], z[1], z[2] ?? f[2], z[3] ?? 0, 0]; if (u >= b) { f = n; continue; } const t = (u - a) / (b - a), e = weich(t); f = f.map((v, i) => v + (n[i] - v) * e); f[4] = hub * sin(PI * t) ** 0.8; f[3] += hub * 4 * sin(PI * min(1, t * 1.6)) * (1 - t); } q['f' + s] = [...f]; } }
// Ganze Drehung um einen Standpunkt: alles dreht starr mit, der Standfuss auf dem Ballen
function dreh(q, w, [x, z]) { if (!w) return; const R = [cos(w), sin(w)], d = (a, b) => [x + (a - x) * R[0] + (b - z) * R[1], z - (a - x) * R[1] + (b - z) * R[0]]; [q.pel[0], q.pel[2]] = d(q.pel[0], q.pel[2]); q.pelR[1] += w; for (const k of ['fL', 'fR']) { [q[k][0], q[k][1]] = d(q[k][0], q[k][1]); q[k][2] += w; } q.q = quat(app(eul([0, w]), app(mat(q.q), [0, 1, 0])), app(eul([0, w]), app(mat(q.q), [0, 0, 1]))); }
// Einmalige Bewegung: beginnt und endet in der Hut H. o: tritt Schritte, nach (q, u) letzte Handgriffe, rund { um, w(u) } ganze Drehung, ohne = unbewaffnet, p (p, q, t) Werkzeug und letzte Knochen, loop. Zeiten in Sekunden
function schwung(id, dur, hit, H, keys, o = {}) {
  const h = ganz(H()), K = [[0, 's', h], ...keys.map(([t, a, d, w]) => [t / dur, a, ganz(h, d), w]), [1, 's', h]], bahn = kurve(K), T = (o.tritt || []).map(([s, a, b, ...r]) => [s, a / dur, b / dur, ...r]);
  const rasch = u => { const q = bahn(u, dur, RUMPF); if (o.rund) q.pelR[1] += o.rund.w(u * dur); return q; };
  const lage = u => { const q = bahn(u, dur); if (T.length) gehe(q, u, T, h); o.nach?.(q, u * dur); if (o.rund) dreh(q, o.rund.w(u * dur), o.rund.um); return q; };
  CLIPS[id] = { id, dur, loop: !!o.loop, n: o.n || cl(Math.round(dur * 26), 16, 40), ...(hit ? { hit: hit / dur } : null), arm: o.ohne ? 0 : 1, f: (p, u) => {
    const q = lage(u), e = 0.03, a = rasch(max(0, u - e)), b = rasch(min(1, u + e * 0.4)), k = weich(min(u, 1 - u) / 0.1) / (1.4 * e * dur), gier = (b.pelR[1] + b.tor[1] - a.pelR[1] - a.tor[1]) * k, vor = (b.pel[2] - a.pel[2]) * k; // Umhang haengt nach
    q.cape[1] += cl(gier * 0.045, -0.45, 0.45); q.cape[0] += cl(Math.abs(gier) * 0.035 + max(0, vor) * 0.25, 0, 0.5); setz(p, q, o.ohne); o.p?.(p, q, u * dur);
  } }; return id;
}
// Schleife: Hut oder Ruhehaltung, G(u) gibt die ganze Haltung zur Phase u
function ruhe(id, dur, G, o = {}) { CLIPS[id] = { id, dur, loop: true, n: o.n || cl(Math.round(dur * 12), 16, 24), arm: o.ohne ? 0 : 1, f: (p, u) => { const q = ganz(G(u)); setz(p, q, o.ohne); o.p?.(p, q, u); } }; huten[id] = CLIPS[id].f; return id; }
const H = d => ({ ...RUHE, ...d });

// ---------- Axtkaempfer A: Zimmermann. Breiter Stand, die Axt steht wie ein Lot vor ihm, jeder Hieb faellt senkrecht auf dieselbe Stelle ----------
const zimmer = (u = 0) => { const b = S(u); return H({ pel: [0, -0.062 + 0.003 * b, -0.005], pelR: [0.05, -0.08, 0], tor: [0.09 + 0.008 * b, 0.04, 0], head: [0.06, 0.04, 0.05], W: [-0.022, 0.665 + 0.003 * b, 0.212], D: [-0.03, 0.93, 0.36], E: [0, -0.36, 0.93], g: [0.035, -0.115], eL: [0.9, -0.7, -0.1], eR: [-0.9, -0.7, -0.1], fL: [0.140, 0.075, 0.38, 0, 0], fR: [-0.145, -0.070, -0.48, 0, 0] }); };
ruhe('gZimmer', 2.8, zimmer);
const kerbe = { pel: [0, -0.105, 0.045], pelR: [0.17, -0.02, 0], tor: [0.34, 0, 0], head: [-0.20, 0, 0], M: [-0.005, 0.485, 0.325], D: [0, -0.03, 1], E: [0, -1, -0.03], g: [-0.125, -0.205] }; // hier sitzt jeder Hieb
const oben = { pel: [0, -0.035, 0.015], pelR: [0.04, -0.03, 0], tor: [-0.05, 0, 0], head: [0.08, 0.02, 0], W: [-0.015, 0.885, 0.195], D: [0, 0.92, 0.38], E: [0, -0.38, 0.92], g: [0.0, -0.10] };
const kerbeLos = { ...kerbe, pel: [0, -0.092, 0.030], tor: [0.29, 0, 0], M: [-0.005, 0.490, 0.305], D: [0, 0.10, 1], E: [0, -1, 0.10] };
const pruefen = { pel: [0.012, -0.070, 0.020], pelR: [0.10, -0.04, 0], tor: [0.20, 0.02, 0.03], head: [0.04, -0.06, 0.20], M: [-0.03, 0.545, 0.285], D: [-0.10, 0.60, 0.80], E: [0, -0.80, 0.60], g: [-0.10, -0.19] }; // Kopf schief: Sitzt der Schnitt?
schwung('hZimmer', 1.45, 0.50, zimmer, [
  [0.31, 's', { pel: [0, -0.016, -0.030], pelR: [-0.03, -0.06, 0], tor: [-0.15, 0, 0], head: [0.14, 0.04, 0], W: [-0.025, 0.925, 0.130], D: [-0.02, 0.62, -0.78], E: [0, 0.86, 0.50], g: [0.05, -0.06] }],
  [0.37, 's', { pel: [0, -0.012, -0.026], pelR: [-0.03, -0.06, 0], tor: [-0.17, 0, 0], head: [0.14, 0.04, 0], W: [-0.025, 0.930, 0.128], D: [-0.02, 0.52, -0.85], E: [0, 0.85, 0.52], g: [0.05, -0.06] }],
  [0.44, 's', oben], [0.50, 'x', kerbe, 1.3], [0.55, 's', { ...kerbe, tor: [0.315, 0, 0], M: [-0.005, 0.490, 0.320], D: [0, 0.02, 1], E: [0, -1, 0.02] }], [0.66, 's', { ...kerbe, tor: [0.33, 0, 0] }], [0.80, 's', kerbeLos], [1.08, 's', pruefen],
], {});
// Radschlag: Die Axt faellt nach hinten unten, geht hinter der Schulter herum und kommt von oben an genau dieselbe Stelle
schwung('iZimmer', 1.45, 0.50, zimmer, [
  [0.13, 's', { pel: [-0.020, -0.075, -0.020], pelR: [0.08, -0.34, 0], tor: [0.12, -0.30, 0], head: [0.02, 0.56, 0], M: [-0.175, 0.500, 0.080], D: [-0.30, -0.62, -0.60], E: [0.20, 0.60, -0.70], g: [0.02, -0.10] }],
  [0.27, 's', { pel: [-0.022, -0.035, -0.035], pelR: [0.0, -0.44, 0], tor: [-0.06, -0.36, 0], head: [0.06, 0.72, 0], W: [-0.130, 0.865, 0.085], D: [-0.25, 0.25, -0.93], E: [-0.1, 0.99, 0.12], g: [0.07, -0.06] }],
  [0.38, 's', { pel: [0, -0.015, -0.010], pelR: [0.0, -0.20, 0], tor: [-0.10, -0.12, 0], head: [0.08, 0.28, 0], W: [-0.040, 0.915, 0.135], D: [-0.05, 0.80, -0.55], E: [0, 0.55, 0.80], g: [0.05, -0.07] }],
  [0.44, 's', oben], [0.50, 'x', kerbe, 1.3], [0.55, 's', { ...kerbe, tor: [0.315, 0, 0], M: [-0.005, 0.490, 0.320], D: [0, 0.02, 1], E: [0, -1, 0.02] }], [0.66, 's', { ...kerbe, tor: [0.33, 0, 0] }], [0.80, 's', kerbeLos], [1.08, 's', { ...pruefen, head: [0.04, 0.10, -0.16] }],
]);
// Abwehr: Der Schaft liegt wie ein Balken ueber der Stirn, die Knie fangen den Hieb auf
schwung('pZimmer', 0.55, 0.12, zimmer, [
  [0.12, 'x', { pel: [0, -0.060, 0.012], pelR: [0.02, -0.06, 0], tor: [0.02, 0, 0], head: [0.06, 0.05, 0], W: [-0.165, 0.880, 0.175], D: [-1, 0.10, 0.02], E: [0, 0.15, 1], g: [0.17, -0.17], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.21, 's', { pel: [0, -0.118, -0.020], pelR: [0.06, -0.06, 0], tor: [0.12, 0, 0], head: [0.10, 0.05, 0], W: [-0.168, 0.835, 0.165], D: [-1, 0.06, 0.02], E: [0, 0.15, 1], g: [0.17, -0.17], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.30, 's', { pel: [0, -0.100, -0.010], tor: [0.10, 0, 0], head: [0.08, 0.05, 0], W: [-0.150, 0.835, 0.180], D: [-0.95, 0.25, 0.10], E: [0, 0.05, 1], g: [0.15, -0.16], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
]);
// Meisterstueck „Spaltaxt“: ein Schritt hinein, auf die Zehen, und dann das ganze Gewicht bis zum Boden durch
schwung('mZimmer', 1.50, 0.60, zimmer, [
  [0.20, 's', { pel: [0, -0.085, -0.015], pelR: [0.10, -0.10, 0], tor: [0.20, 0, 0], head: [-0.02, 0.05, 0], M: [-0.03, 0.47, 0.27], D: [-0.05, 0.30, 0.95], E: [0, -0.95, 0.30], g: [-0.06, -0.17] }],
  [0.42, 's', { pel: [0, 0.018, 0.010], pelR: [-0.06, -0.04, 0], tor: [-0.22, 0, 0], head: [0.16, 0.02, 0], W: [-0.020, 0.935, 0.130], D: [0, 0.50, -0.86], E: [0, 0.98, 0.22], g: [0.03, -0.055], fR: [-0.145, -0.070, -0.48, 0.55, 0] }],
  [0.48, 's', { pel: [0, 0.024, 0.030], pelR: [-0.06, -0.04, 0], tor: [-0.24, 0, 0], head: [0.16, 0.02, 0], W: [-0.020, 0.938, 0.130], D: [0, 0.42, -0.90], E: [0, 0.90, 0.42], g: [0.03, -0.055], fR: [-0.145, -0.070, -0.48, 0.65, 0] }],
  [0.54, 's', { ...oben, pel: [0, -0.050, 0.050], tor: [-0.02, 0, 0], g: [-0.03, -0.13], fR: [-0.145, -0.070, -0.48, 0.6, 0] }],
  [0.60, 'x', { pel: [0, -0.190, 0.090], pelR: [0.34, 0, 0], tor: [0.52, 0, 0], head: [-0.42, 0, 0], M: [-0.005, 0.330, 0.430], D: [0, -0.52, 0.85], E: [0, -0.85, -0.52], g: [-0.13, -0.21], fR: [-0.145, -0.070, -0.48, 0.55, 0] }, 1.3],
  [0.66, 's', { pel: [0, -0.180, 0.085], pelR: [0.33, 0, 0], tor: [0.49, 0, 0], head: [-0.40, 0, 0], M: [-0.005, 0.338, 0.424], D: [0, -0.48, 0.87], E: [0, -0.87, -0.48], g: [-0.13, -0.21], fR: [-0.145, -0.070, -0.48, 0.55, 0] }],
  [0.84, 's', { pel: [0, -0.186, 0.085], pelR: [0.33, 0, 0], tor: [0.51, 0, 0], head: [-0.36, 0, 0.06], M: [-0.005, 0.332, 0.428], D: [0, -0.51, 0.86], E: [0, -0.86, -0.51], g: [-0.13, -0.21], fR: [-0.145, -0.070, -0.48, 0.45, 0] }],
  [1.02, 's', { pel: [0, -0.135, 0.050], pelR: [0.20, 0, 0], tor: [0.36, 0, 0], head: [-0.20, 0, 0], M: [-0.005, 0.460, 0.350], D: [0, 0.10, 0.99], E: [0, -0.99, 0.10], g: [-0.10, -0.19] }], [1.24, 's', { ...pruefen, pel: [0.006, -0.070, 0.010], head: [0.06, 0, 0.14] }],
], { tritt: [['L', 0.36, 0.585, [0.130, 0.215, 0.22], 0.055], ['L', 1.05, 1.36, [0.140, 0.075, 0.38], 0.045]] });
// Getroffen: Es ruettelt ihn durch, die Fuesse bleiben, wo sie sind
schwung('fZimmer', 0.48, 0, zimmer, [
  [0.09, 's', { pel: [0.012, -0.075, -0.040], pelR: [-0.04, -0.26, -0.04], tor: [0.02, -0.26, -0.08], head: [-0.16, 0.10, -0.14], W: [-0.045, 0.640, 0.190], D: [-0.34, 0.90, 0.30], E: [0, -0.30, 0.95] }],
  [0.24, 's', { pel: [0.006, -0.082, -0.022], pelR: [0.06, -0.14, 0], tor: [0.18, -0.06, 0.02], head: [0.10, 0.12, 0.04], W: [-0.030, 0.650, 0.205], D: [-0.12, 0.90, 0.40], E: [0, -0.40, 0.90] }],
]);
// Feierabend: Das Blatt steht am Boden, beide Haende ruhen auf dem Stiel. Ab und zu ein Blick, ob alles im Winkel ist
ruhe('rZimmer', 6, u => { const b = S(u * 3), w = S(u); return H({ pel: [0.010 * w, -0.030 + 0.002 * b, -0.020], pelR: [0.06, 0.02 * w, -0.03 * w], tor: [0.15 + 0.010 * b, 0.03 * w, 0.03 * w], head: [0.02 - 0.10 * max(0, S(u + 0.1)), 0.42 * S(u) * weich(Math.abs(S(u)) * 1.6), 0.12 * max(0, -S(u))], M: [-0.012, 0.610, 0.225], D: [0.02, -0.97, 0.10], E: [0.25, 0.10, 0.96], g: [-0.225, -0.165], eL: [0.95, -0.6, -0.2], eR: [-0.95, -0.6, -0.2], fL: [0.125, 0.040, 0.42, 0, 0], fR: [-0.125, -0.020, -0.46, 0, 0] }); });

// ---------- Axtkaempfer B: Baerenwut. Tief geduckt, der Kopf voraus, die Axt schleppt hinten. Alle Hiebe zusammen ergeben eine liegende Acht ----------
const baer = (u = 0) => { const b = S(u), z = 0.0035 * S(u * 6) + 0.002 * S(u * 9 + 0.3); return H({ pel: [0.016 * b, -0.092 + 0.006 * C(u * 2) + z, 0.010], pelR: [0.12, -0.46 + 0.03 * b, 0.03 * b], tor: [0.36 + 0.02 * C(u * 2) + z * 2, -0.34, -0.02 * b], head: [-0.30 - z * 4, 0.76, 0.05 * b], M: [-0.222 + 0.010 * b + z, 0.465 + z, 0.012], D: [-0.72, 0.02, -0.70], E: [-0.70, 0, 0.72], g: [-0.015, -0.155], eL: [0.6, -0.9, 0.2], eR: [-0.9, 0.1, -0.7], fL: [0.120, 0.135, 0.15, 0, 0], fR: [-0.135, -0.110, -0.95, 0, 0], cape: [0.2, 0, 0.1] }); };
ruhe('gBaer', 1.7, baer, { n: 24 });
// Zwischen den Hieben bebt er: Schultern pumpen, der Kopf ruckt
const beben = (von, bis) => (q, t) => { const k = weich((t - von) / 0.16) * weich((bis - t) / 0.2), a = (t - von) * 2 * PI; q.pel[1] += 0.010 * k * sin(a * 3.2); q.tor[0] -= 0.055 * k * sin(a * 3.2 + 0.7); q.head[0] += 0.05 * k * sin(a * 3.2); q.head[1] += 0.10 * k * sin(a * 5.5); q.head[2] += 0.06 * k * sin(a * 5.5 + 1); };
// Erste Haelfte der Acht: von rechts hinten waagerecht durch, der Schwung reisst ihn mit und traegt die Axt ueber die linke Schulter zurueck
schwung('hBaer', 1.40, 0.40, baer, [
  [0.17, 's', { pel: [-0.030, -0.105, -0.045], pelR: [0.10, -0.72, 0.02], tor: [0.26, -0.62, 0.04], head: [-0.22, 1.18, 0], M: [-0.170, 0.555, -0.160], D: [-0.42, 0.18, -0.90], E: [-0.90, 0, 0.42], g: [0.0, -0.13] }],
  [0.40, 'd', { pel: [0.020, -0.085, 0.085], pelR: [0.12, 0.14, 0], tor: [0.30, 0.20, 0.02], head: [-0.34, -0.10, 0], M: [-0.030, 0.510, 0.350], D: [-0.02, 0.0, 1], E: [1, 0, 0.02], g: [-0.08, -0.17] }],
  [0.52, 's', { pel: [0.034, -0.078, 0.085], pelR: [0.08, 0.52, -0.03], tor: [0.20, 0.52, -0.04], head: [-0.24, -0.66, 0], M: [0.170, 0.560, 0.225], D: [0.93, 0.10, -0.25], E: [-0.25, 0, -0.95], g: [-0.06, -0.16], eR: [-0.7, -0.3, 0.8] }],
  [0.68, 's', { pel: [0.024, -0.058, 0.060], pelR: [0.02, 0.46, -0.04], tor: [0.04, 0.42, -0.05], head: [-0.10, -0.60, 0], W: [0.035, 0.790, 0.215], D: [0.62, 0.55, -0.55], E: [0.2, 0.6, 0.75], g: [-0.04, -0.14], eR: [-0.8, 0.2, 0.7] }],
  [0.90, 's', { pel: [-0.006, -0.045, 0.030], pelR: [0.02, 0.0, 0], tor: [-0.02, -0.06, 0.02], head: [-0.02, 0.12, 0], W: [-0.060, 0.910, 0.150], D: [-0.10, 0.78, -0.62], E: [-0.3, 0.6, 0.75], g: [0.0, -0.10] }],
  [1.12, 's', { pel: [-0.014, -0.075, 0.010], pelR: [0.08, -0.40, 0.02], tor: [0.20, -0.34, 0], head: [-0.16, 0.72, 0], M: [-0.225, 0.600, 0.065], D: [-0.82, 0.38, -0.42], E: [-0.5, -0.2, 0.8], g: [0.0, -0.13] }],
], { tritt: [['R', 0.20, 0.39, [-0.125, 0.175, -0.20], 0.05], ['L', 0.27, 0.44, [0.120, 0.135, 0.62, 0.15], 0], ['R', 0.82, 1.12, [-0.135, -0.110, -0.95], 0.05], ['L', 0.80, 1.05, [0.120, 0.135, 0.15], 0]], nach: beben(1.02, 1.38) });
// Zweite Haelfte: hochreissen, ueber den Kopf nach links, waagerecht zurueck nach rechts und bis hinter die Huefte durch
schwung('iBaer', 1.30, 0.40, baer, [
  [0.12, 's', { pel: [0, -0.050, -0.005], pelR: [0.04, -0.14, 0], tor: [0.02, 0.0, 0.03], head: [-0.06, 0.22, 0], W: [-0.090, 0.880, 0.165], D: [-0.45, 0.70, -0.55], E: [-0.3, 0.45, 0.8], g: [0.0, -0.12] }],
  [0.24, 's', { pel: [0.030, -0.070, -0.010], pelR: [0.08, 0.46, -0.03], tor: [0.12, 0.56, -0.04], head: [-0.16, -0.66, 0], W: [0.020, 0.735, 0.215], D: [0.72, 0.28, -0.60], E: [0.60, 0, 0.75], g: [0.0, -0.13], eR: [-0.8, 0.2, 0.7] }],
  [0.40, 'd', { pel: [-0.010, -0.095, 0.080], pelR: [0.12, -0.12, 0], tor: [0.32, -0.16, 0], head: [-0.36, 0.14, 0], M: [-0.035, 0.500, 0.350], D: [0.04, 0.0, 1], E: [-1, 0, 0.04], g: [-0.06, -0.16] }],
  [0.54, 's', { pel: [-0.030, -0.100, 0.060], pelR: [0.12, -0.66, 0.03], tor: [0.32, -0.46, 0.02], head: [-0.30, 1.02, 0], M: [-0.250, 0.500, 0.175], D: [-0.98, 0.04, -0.20], E: [-0.2, 0, 0.98], g: [-0.02, -0.15] }],
  [0.68, 's', { pel: [-0.030, -0.100, 0.030], pelR: [0.12, -0.72, 0.03], tor: [0.32, -0.52, 0.02], head: [-0.30, 1.14, 0], M: [-0.245, 0.485, -0.020], D: [-0.60, 0.05, -0.80], E: [-0.85, 0, 0.55], g: [-0.01, -0.14] }],
  [0.92, 's', { pel: [-0.008, -0.108, 0.020], pelR: [0.14, -0.52, 0], tor: [0.42, -0.36, 0], head: [-0.40, 0.84, 0.10], M: [-0.225, 0.450, 0.025], D: [-0.72, -0.04, -0.70], E: [-0.70, 0, 0.72] }],
], { tritt: [['L', 0.22, 0.39, [0.125, 0.215, 0.10], 0.05], ['L', 0.80, 1.10, [0.120, 0.135, 0.15], 0.045]], nach: beben(0.62, 1.28) });
// Abwehr: kein Ausweichen, er schlaegt den Hieb mit dem Stiel zur Seite und bruellt hinterher
schwung('pBaer', 0.60, 0.12, baer, [
  [0.12, 'x', { pel: [0.010, -0.060, 0.045], pelR: [0.06, 0.05, 0], tor: [0.10, 0.12, 0], head: [-0.16, 0.06, 0], M: [-0.055, 0.700, 0.265], D: [-0.42, 0.88, 0.22], E: [0.3, -0.1, 0.95], g: [0.09, -0.12] }],
  [0.22, 's', { pel: [0.026, -0.066, 0.040], pelR: [0.06, 0.26, -0.03], tor: [0.10, 0.36, -0.05], head: [-0.20, -0.30, 0], M: [0.075, 0.700, 0.255], D: [0.10, 0.96, 0.22], E: [0.6, -0.2, 0.75], g: [0.09, -0.12], eR: [-0.8, -0.2, 0.5] }],
  [0.36, 's', { pel: [0.008, -0.088, 0.045], pelR: [0.12, -0.08, 0], tor: [0.26, -0.02, 0], head: [-0.46, 0.14, 0.04], M: [-0.090, 0.600, 0.235], D: [-0.60, 0.70, -0.20], E: [-0.2, 0.1, 0.95], g: [0.02, -0.14] }],
]);
// Meisterstueck „Baerentanz“: aufdrehen, dann auf dem linken Ballen einmal ganz herum, die Axt am langen Arm
{ const lang = { pel: [0.045, -0.070, 0.030], pelR: [0.06, -0.10, 0.06], tor: [0.14, -0.30, 0.06], head: [-0.16, 0.62, 0], W: [-0.255, 0.640, 0.115], D: [-0.93, 0.02, -0.36], E: [-0.36, 0, 0.93], g: [-0.13, -0.205], fL: [0.075, 0.075, 0.15, 0.45, 0], fR: [-0.150, -0.080, -0.55, 0.35, 0.055], eR: [-0.9, 0, -0.4], eL: [0.5, -0.6, 0.7] };
schwung('mBaer', 1.50, 0.60, baer, [
  [0.22, 's', { pel: [-0.030, -0.120, -0.030], pelR: [0.12, -0.86, 0.03], tor: [0.32, -0.60, 0.03], head: [-0.26, 1.24, 0], M: [-0.225, 0.480, -0.130], D: [-0.22, 0.05, -0.97], E: [-0.97, 0, 0.22], g: [-0.02, -0.15] }],
  [0.42, 's', { ...lang, D: [-0.72, 0.02, -0.70], E: [-0.70, 0, 0.72] }], [0.60, 's', lang], [0.92, 's', { ...lang, head: [-0.16, 0.50, 0] }],
  [1.12, 's', { pel: [-0.010, -0.125, 0.015], pelR: [0.16, -0.42, 0.05], tor: [0.44, -0.30, 0], head: [-0.42, 0.70, 0], M: [-0.235, 0.450, 0.080], D: [-0.90, -0.02, -0.40], E: [-0.4, 0, 0.9], g: [-0.06, -0.17] }],
  [1.26, 's', { pel: [-0.006, -0.112, 0.012], pelR: [0.14, -0.50, 0], tor: [0.40, -0.36, 0], head: [-0.36, 0.86, -0.10], M: [-0.225, 0.455, 0.020], D: [-0.72, 0.0, -0.70], E: [-0.70, 0, 0.72] }],
], { n: 40, tritt: [['L', 0.26, 0.40, [0.075, 0.075, 0.15, 0.40], 0.02], ['R', 0.34, 0.52, [-0.150, -0.080, -0.55, 0.35], 0.02], ['L', 1.00, 1.14, [0.120, 0.135, 0.15], 0.02], ['R', 0.90, 1.06, [-0.135, -0.110, -0.95], 0]],
  nach: (q, t) => { q.fR[4] += 0.06 * weich((t - 0.34) / 0.12) * weich((1.04 - t) / 0.14); beben(1.08, 1.48)(q, t); }, rund: { um: [0.075, 0.075], w: t => { const a = cl((t - 0.30) / 0.74, 0, 1); return a <= 0 || a >= 1 ? 0 : 2 * PI * (a * a * (3 - 2 * a) * 0.8 + a * 0.2); } } }); }
// Getroffen: Der Schlag wirft ihn herum, dann schiebt er sich mit gesenktem Kopf erst recht nach vorn
schwung('fBaer', 0.45, 0, baer, [
  [0.08, 's', { pel: [-0.024, -0.072, -0.045], pelR: [0.0, -0.72, -0.05], tor: [0.08, -0.50, -0.10], head: [-0.30, 0.84, -0.22], M: [-0.220, 0.520, -0.080], D: [-0.80, 0.25, -0.55], E: [-0.5, 0, 0.8] }],
  [0.24, 's', { pel: [0.010, -0.110, 0.055], pelR: [0.16, -0.32, 0.02], tor: [0.46, -0.24, 0.02], head: [-0.52, 0.56, 0.08], M: [-0.235, 0.450, 0.075], D: [-0.80, 0.0, -0.60], E: [-0.6, 0, 0.8] }],
]);
// In der Burg: Die Axt liegt quer im Nacken, die Arme haengen darueber. Er laesst den Kopf kreisen und tritt von einem Fuss auf den anderen
ruhe('rBaer', 5, u => { const w = S(u), b = S(u * 3); return H({ pel: [0.022 * w, -0.022 - 0.006 * C(u * 2), 0.006], pelR: [-0.02, 0.10 * w, -0.06 * w], tor: [0.06 + 0.012 * b, 0.06 * S(u + 0.1), 0.07 * w], head: [0.10 + 0.10 * C(u * 2), 0.34 * S(u + 0.12), 0.14 * S(u + 0.36)], W: [-0.215, 0.765, -0.070], D: [-1, 0.05 - 0.05 * w, 0.06], E: [0, 0.35, -0.93], g: [0.19, -0.215], eL: [0.9, -0.9, 0.35], eR: [-0.9, -0.9, 0.35], fL: [0.105, 0.030, 0.42, 0.10 * max(0, -w), 0], fR: [-0.105, -0.010, -0.46, 0.10 * max(0, w), 0] }); });

// ---------- Axtkaempfer ohne Schule: Axt schraeg vor der Brust ----------
const axt = (u = 0) => { const b = S(u); return H({ pel: [0.004 * b, -0.045 + 0.003 * b, 0], pelR: [0.05, -0.30, 0], tor: [0.10 + 0.008 * b, -0.10, 0], head: [0, 0.38, 0], W: [-0.100, 0.665 + 0.003 * b, 0.200], D: [-0.50, 0.86, 0.02], E: [-0.30, -0.05, 0.95], g: [0.06, -0.14], eL: [0.8, -0.9, 0], eR: [-1, -0.6, -0.2], fL: [0.100, 0.095, 0.18, 0, 0], fR: [-0.110, -0.090, -0.62, 0, 0] }); };
ruhe('gAxt', 2.2, axt);
schwung('pAxt', 0.55, 0.12, axt, [
  [0.12, 'x', { pel: [0, -0.050, 0.014], pelR: [0.03, -0.14, 0], tor: [0.04, 0, 0], head: [0.04, 0.16, 0], W: [-0.140, 0.830, 0.215], D: [-0.80, 0.58, 0.05], E: [0.1, 0.05, 1], g: [0.13, -0.17], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.22, 's', { pel: [0.004, -0.092, -0.026], pelR: [0.07, -0.20, 0], tor: [0.14, -0.04, 0.03], head: [0.08, 0.26, 0], W: [-0.142, 0.780, 0.185], D: [-0.78, 0.60, 0.02], E: [0.1, 0.05, 1], g: [0.13, -0.17], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
]);
schwung('fAxt', 0.45, 0, axt, [
  [0.08, 's', { pel: [0.010, -0.062, -0.042], pelR: [-0.04, -0.46, -0.03], tor: [-0.02, -0.26, -0.09], head: [-0.16, 0.36, -0.16], W: [-0.120, 0.640, 0.190], D: [-0.64, 0.76, -0.02], E: [-0.2, 0, 0.98] }],
  [0.23, 's', { pel: [0.004, -0.070, -0.018], pelR: [0.07, -0.32, 0], tor: [0.20, -0.12, 0.02], head: [0.10, 0.42, 0.05], W: [-0.100, 0.655, 0.200], D: [-0.52, 0.84, 0.10], E: [-0.30, -0.10, 0.93] }],
]);
// Gruss: Axt hoch vor das Gesicht, dann das Blatt zur Erde, die linke Hand aufs Herz und eine Verbeugung
schwung('sAxt', 2.0, 0, axt, [
  [0.34, 's', { pel: [0, -0.012, 0], pelR: [0, -0.06, 0], tor: [-0.03, 0, 0], head: [0.06, 0.04, 0], W: [-0.030, 0.725, 0.200], D: [-0.02, 1, 0.06], E: [0, -0.06, 1], g: [0.05, -0.10] }],
  [0.58, 's', { pel: [0, -0.012, 0], pelR: [0, -0.06, 0], tor: [-0.04, 0, 0], head: [0.0, 0.04, 0], W: [-0.030, 0.735, 0.200], D: [-0.02, 1, 0.04], E: [0, -0.04, 1], g: [0.05, -0.10], li: [0.10, 0.62, 0.17, 0] }],
  [0.98, 's', { pel: [0, -0.022, -0.012], pelR: [0.06, -0.10, 0], tor: [0.12, -0.02, 0], head: [0.12, 0.08, 0], M: [-0.150, 0.560, 0.200], D: [-0.08, -0.98, 0.16], E: [0, 0.16, 0.98], g: [-0.19, -0.10], li: [0.010, 0.625, 0.118, 1], eL: [1, -0.5, 0] }],
  [1.28, 's', { pel: [0, -0.030, -0.030], pelR: [0.16, -0.10, 0], tor: [0.32, -0.02, 0], head: [0.26, 0.04, 0], M: [-0.150, 0.556, 0.215], D: [-0.08, -0.98, 0.14], E: [0, 0.14, 0.98], g: [-0.19, -0.10], li: [0.010, 0.625, 0.118, 1], eL: [1, -0.5, 0] }],
  [1.52, 's', { pel: [0, -0.020, -0.010], pelR: [0.05, -0.16, 0], tor: [0.10, -0.04, 0], head: [0.04, 0.18, 0], M: [-0.150, 0.590, 0.215], D: [-0.25, -0.85, 0.45], E: [0, 0.45, 0.85], g: [-0.16, -0.12], li: [0.060, 0.590, 0.165, 0.7], eL: [1, -0.5, 0] }],
], { tritt: [['L', 0.10, 0.34, [0.075, 0.030, 0.25], 0.03], ['R', 0.22, 0.44, [-0.075, -0.015, -0.30], 0.03], ['L', 1.50, 1.74, [0.100, 0.095, 0.18], 0.035], ['R', 1.66, 1.90, [-0.110, -0.090, -0.62], 0.035]] });

const STAB = [-0.55, 0.55], SPITZHACKE = [-0.22, 0.33], BANNER = [-0.58, 1.40];
// ---------- Klosterbruder A: Stille Hut. Der Stab steht senkrecht vor dem Koerper, nichts bewegt sich mehr als noetig ----------
const stille = (u = 0) => { const b = S(u); return H({ pel: [0, -0.026 + 0.002 * b, 0], pelR: [0.02, -0.26, 0], tor: [0.05 + 0.007 * b, -0.02, 0], head: [0.10, 0.24, 0], W: [-0.045, 0.705 + 0.002 * b, 0.215], D: [0, 1, 0.02 + 0.004 * b], E: [0, 0, 1], g: [0.085, -0.085], eL: [0.6, -1, -0.1], eR: [-0.6, -1, -0.1], fL: [0.065, 0.070, 0.12, 0, 0], fR: [-0.075, -0.060, -0.55, 0, 0], s: STAB }); };
ruhe('gStille', 3.4, stille);
// Kurzer Stoss mit dem unteren Ende: Die rechte Hand zieht zurueck, die linke schiebt
schwung('hStille', 0.95, 0.30, stille, [
  [0.17, 's', { pel: [-0.004, -0.044, -0.040], pelR: [0.0, -0.40, 0], tor: [-0.02, -0.12, 0], head: [0.08, 0.48, 0], W: [-0.140, 0.690, 0.060], D: [-0.20, 0.66, -0.72], E: [0, 0.5, 0.86], g: [0.08, -0.12] }],
  [0.30, 'x', { pel: [0.006, -0.066, 0.092], pelR: [0.08, -0.50, 0], tor: [0.13, -0.08, 0], head: [-0.04, 0.56, 0], M: [-0.180, 0.590, 0.135], D: [-0.22, 0.16, -0.96], E: [0, 0.97, 0.20], g: [0.05, -0.19] }],
  [0.38, 's', { pel: [0.006, -0.062, 0.080], pelR: [0.07, -0.48, 0], tor: [0.11, -0.09, 0], head: [-0.03, 0.56, 0], M: [-0.182, 0.594, 0.105], D: [-0.23, 0.22, -0.95], E: [0, 0.97, 0.22], g: [0.05, -0.19] }],
  [0.60, 's', { pel: [0, -0.038, 0.020], pelR: [0.03, -0.34, 0], tor: [0.06, -0.06, 0], head: [0.08, 0.36, 0], W: [-0.080, 0.705, 0.190], D: [-0.10, 0.88, -0.45], E: [0, 0.45, 0.88], g: [0.08, -0.10] }],
], { tritt: [['L', 0.15, 0.29, [0.065, 0.165, 0.08], 0.03], ['L', 0.44, 0.72, [0.065, 0.070, 0.12], 0.03]] });
// Klaps mit dem oberen Ende: ueber die rechte Schulter ausholen und dem anderen auf den Helm tippen
schwung('iStille', 1.05, 0.40, stille, [
  [0.22, 's', { pel: [-0.006, -0.022, -0.030], pelR: [0, -0.46, 0], tor: [-0.05, -0.16, 0], head: [0.08, 0.58, 0], W: [-0.120, 0.850, 0.110], D: [-0.22, 0.62, -0.75], E: [0, 0.75, 0.62], g: [0.02, -0.16] }],
  [0.32, 's', { pel: [0.002, -0.030, 0.015], pelR: [0.02, -0.34, 0], tor: [0.0, -0.10, 0], head: [0.04, 0.42, 0], W: [-0.110, 0.840, 0.190], D: [-0.02, 0.92, 0.38], E: [0, -0.38, 0.92], g: [-0.02, -0.20] }],
  [0.40, 'x', { pel: [0.008, -0.052, 0.062], pelR: [0.05, -0.30, 0], tor: [0.15, -0.06, 0], head: [-0.06, 0.34, 0], M: [-0.115, 0.625, 0.235], D: [0.17, 0.16, 0.97], E: [0, -0.98, 0.16], g: [-0.08, -0.27] }, 1.4],
  [0.49, 's', { pel: [0.008, -0.050, 0.058], pelR: [0.05, -0.30, 0], tor: [0.13, -0.06, 0], head: [-0.04, 0.34, 0], M: [-0.115, 0.640, 0.230], D: [0.17, 0.24, 0.95], E: [0, -0.96, 0.24], g: [-0.08, -0.27] }],
  [0.74, 's', { pel: [0.002, -0.034, 0.018], pelR: [0.02, -0.28, 0], tor: [0.06, -0.03, 0], head: [0.10, 0.28, 0], W: [-0.070, 0.745, 0.205], D: [0.04, 0.86, 0.50], E: [0, -0.50, 0.86], g: [0.05, -0.13] }],
], { tritt: [['L', 0.22, 0.39, [0.065, 0.150, 0.08], 0.03], ['L', 0.58, 0.86, [0.065, 0.070, 0.12], 0.03]] });
// Abwehr mit der Stabmitte: zwei Handbreit zur Seite, mehr nicht. Danach ein freundliches Nicken
schwung('pStille', 0.60, 0.11, stille, [
  [0.11, 'x', { pel: [0.010, -0.036, 0.012], pelR: [0.02, -0.12, 0], tor: [0.05, 0.10, 0], head: [0.06, 0.02, 0], W: [0.032, 0.735, 0.235], D: [0.17, 0.98, 0.06], E: [0, -0.05, 1], g: [0.095, -0.095] }],
  [0.19, 's', { pel: [0.006, -0.046, -0.014], pelR: [0.03, -0.14, 0], tor: [0.08, 0.08, 0], head: [0.08, 0.04, 0], W: [0.028, 0.722, 0.208], D: [0.20, 0.98, 0.02], E: [0, 0, 1], g: [0.095, -0.095] }],
  [0.38, 's', { pel: [0.0, -0.034, 0], pelR: [0.02, -0.22, 0], tor: [0.09, 0.0, 0], head: [0.40, 0.18, 0], W: [-0.028, 0.706, 0.213], D: [0.04, 1, 0.02], E: [0, 0, 1] }],
]);
// Meisterstueck „Sanfter Hinweis“: Der Stab dreht sich um die Mitte, das untere Ende kommt von unten herauf. Dann steht er wieder still und die Hand bittet um Verzeihung
schwung('mStille', 1.30, 0.30, stille, [
  [0.11, 's', { pel: [-0.004, -0.060, -0.018], pelR: [0.05, -0.36, 0], tor: [0.12, -0.10, 0], head: [0.02, 0.42, 0], W: [-0.090, 0.735, 0.180], D: [-0.10, 0.98, 0.18], E: [0, -0.2, 0.98], g: [0.12, -0.10] }],
  [0.20, 's', { pel: [0.002, -0.060, 0.030], pelR: [0.03, -0.44, 0], tor: [0.04, -0.12, 0], head: [0.02, 0.52, 0], W: [-0.120, 0.700, 0.160], D: [-0.16, 0.86, -0.48], E: [0, 0.48, 0.86], g: [0.10, -0.13] }],
  [0.30, 'x', { pel: [0.010, -0.034, 0.115], pelR: [-0.02, -0.56, 0], tor: [-0.04, -0.16, 0], head: [-0.04, 0.70, 0], M: [-0.180, 0.555, 0.090], D: [-0.24, -0.33, -0.91], E: [0, 0.94, -0.33], g: [0.06, -0.20] }, 1.5],
  [0.40, 's', { pel: [0.010, -0.032, 0.110], pelR: [-0.02, -0.56, 0], tor: [-0.05, -0.16, 0], head: [-0.04, 0.70, 0], M: [-0.180, 0.550, 0.085], D: [-0.24, -0.37, -0.90], E: [0, 0.92, -0.37], g: [0.06, -0.20] }],
  [0.66, 's', { pel: [0, -0.026, 0.050], pelR: [0.02, -0.30, 0], tor: [0.03, -0.04, 0], head: [0.06, 0.30, 0], W: [-0.105, 0.740, 0.175], D: [-0.05, 0.99, -0.10], E: [0, 0.1, 1], g: [0.10, -0.08] }],
  [0.88, 's', { pel: [0, -0.026, 0.012], pelR: [0.04, -0.14, 0], tor: [0.14, 0, 0], head: [0.32, 0.12, 0], W: [-0.140, 0.720, 0.165], D: [-0.04, 1, 0.0], E: [0, 0, 1], g: [0.09, -0.06], li: [0.018, 0.690, 0.185, 1], eL: [1, -0.8, -0.1] }],
  [1.02, 's', { pel: [0, -0.026, 0.006], pelR: [0.03, -0.18, 0], tor: [0.11, 0, 0], head: [0.24, 0.16, 0], W: [-0.125, 0.725, 0.175], D: [-0.03, 1, 0.0], E: [0, 0, 1], g: [0.095, -0.065], li: [0.018, 0.685, 0.185, 0.85], eL: [1, -0.8, -0.1] }],
], { tritt: [['L', 0.10, 0.28, [0.065, 0.215, 0.05], 0.035], ['L', 0.46, 0.78, [0.065, 0.070, 0.12], 0.035]] });
schwung('fStille', 0.45, 0, stille, [
  [0.08, 's', { pel: [0.006, -0.036, -0.036], pelR: [-0.04, -0.38, -0.02], tor: [-0.02, -0.16, -0.07], head: [-0.14, 0.24, -0.14], W: [-0.065, 0.700, 0.200], D: [-0.16, 0.98, -0.10], E: [0, 0.1, 1] }],
  [0.22, 's', { pel: [0.002, -0.042, -0.012], pelR: [0.05, -0.28, 0], tor: [0.13, -0.04, 0], head: [0.20, 0.26, 0.03], W: [-0.047, 0.702, 0.213], D: [-0.02, 1, 0.06], E: [0, -0.06, 1] }],
]);
// Zwischen den Gebeten: Fuesse zusammen, beide Haende um den aufgestellten Stab gefaltet, die Stirn beinahe am Holz
ruhe('rStille', 6.5, u => { const b = S(u * 3), n = 0.5 - 0.5 * C(u); return H({ pel: [0.004 * S(u), -0.010 + 0.002 * b, -0.010], pelR: [0.03, 0, 0], tor: [0.09 + 0.012 * b + 0.05 * n, 0, 0], head: [0.20 + 0.16 * n, 0.05 * S(u), 0.03 * S(u)], M: [-0.012, 0.735 - 0.012 * n, 0.215], D: [0, 1, -0.03], E: [0, 0.03, 1], g: [0.178, 0.112], eL: [0.9, -1, -0.1], eR: [-0.9, -1, -0.1], fL: [0.050, 0.010, 0.14, 0, 0], fR: [-0.050, 0.004, -0.14, 0, 0], s: STAB }); });

// ---------- Klosterbruder B: Muehlrad. Der Stab liegt ueber der Stirn und kommt nie zur Ruhe ----------
const fluegel = (w, k = 0) => [sin(w), k, cos(w)]; // waagerechte Richtung, w = Drehung nach links
const rad = (u = 0) => { const b = S(u), w = 1.22 + 0.30 * b; return H({ pel: [0.012 * b, -0.058 + 0.005 * C(u * 2), 0], pelR: [0.03, -0.20 + 0.06 * b, 0.02 * b], tor: [0.0, 0.10 * b - 0.04, 0], head: [0.06, 0.22 - 0.12 * b, 0], W: [-0.105 + 0.01 * b, 0.938 + 0.006 * C(u), 0.105 - 0.03 * b], D: fluegel(w, 0.10 + 0.05 * C(u)), E: [0, 1, -0.05], g: [-0.105, 0.105], eL: [1, -0.3, 0.2], eR: [-1, -0.3, 0.2], fL: [0.110, 0.085, 0.28, 0, 0], fR: [-0.115, -0.085, -0.60, 0, 0], cape: [0.15, 0, 0.08], s: STAB }); };
ruhe('gRad', 1.9, rad);
{ const lose = { li: [0.150, 0.720, 0.215, 1], eL: [1, -0.6, 0], re: [-0.12, 0.5, 0.12, 0] };
// Der Fluegel: eine Runde ueber dem Kopf, dann waagerecht von rechts nach links durch
schwung('hRad', 1.45, 0.50, rad, [
  [0.11, 's', { ...lose, pel: [-0.008, -0.045, -0.010], pelR: [0.02, -0.34, 0], tor: [-0.02, -0.14, 0], head: [0.06, 0.42, 0], W: [-0.085, 0.965, 0.070], D: fluegel(2.4, 0.06), E: [0, 1, 0], g: [0.0, 0.10] }],
  [0.23, 's', { ...lose, pel: [-0.020, -0.050, -0.030], pelR: [0.02, -0.56, 0], tor: [-0.03, -0.34, 0], head: [0.06, 0.78, 0], W: [-0.090, 0.965, 0.060], D: fluegel(3.75, 0.06), E: [0, 1, 0], g: [-0.02, -0.10] }],
  [0.29, 's', { pel: [-0.022, -0.072, -0.032], pelR: [0.04, -0.66, 0], tor: [0.02, -0.46, 0], head: [0.10, 0.98, 0], M: [-0.205, 0.840, 0.0], D: fluegel(4.40, -0.40), E: [0, 1, 0.3], g: [-0.10, -0.24], li: [0.10, 0.730, 0.20, 0.6], eL: [1, -0.6, 0] }],
  [0.36, 's', { pel: [-0.024, -0.078, -0.030], pelR: [0.06, -0.72, 0], tor: [0.06, -0.52, 0], head: [-0.02, 1.10, 0], M: [-0.225, 0.690, -0.030], D: fluegel(5.00, -0.06), E: [0, 1, 0], g: [-0.24, -0.42] }],
  [0.50, 'd', { pel: [0.016, -0.082, 0.060], pelR: [0.08, 0.10, 0], tor: [0.16, 0.16, 0], head: [-0.10, -0.06, 0], M: [-0.050, 0.590, 0.320], D: fluegel(6.27, 0.02), E: [0, 1, 0], g: [-0.38, -0.50] }],
  [0.62, 's', { pel: [0.030, -0.080, 0.060], pelR: [0.06, 0.50, 0], tor: [0.10, 0.46, 0], head: [-0.06, -0.62, 0], M: [0.175, 0.620, 0.215], D: fluegel(7.60, 0.12), E: [0, 1, 0], g: [-0.36, -0.50], eR: [-0.7, -0.4, 0.7] }],
  [0.98, 's', { pel: [0.020, -0.060, 0.030], pelR: [0.02, 0.22, 0], tor: [0.0, 0.24, 0], head: [0.02, -0.30, 0], W: [-0.050, 0.880, 0.170], D: fluegel(8.15, 0.16), E: [0, 1, 0], g: [-0.17, 0.03] }],
], { n: 40, tritt: [['R', 0.24, 0.46, [-0.115, 0.110, -0.20], 0.045], ['R', 0.90, 1.24, [-0.115, -0.085, -0.60], 0.045]] });
// Das Rad: rechts am Koerper herum wie ein Muehlrad am Bach, dann von oben herunter
const steil = (a, x = 0) => [x, cos(a), sin(a)];
schwung('iRad', 1.45, 0.50, rad, [
  [0.12, 's', { ...lose, li: [0.140, 0.640, 0.200, 1], pel: [-0.018, -0.060, -0.018], pelR: [0.04, -0.52, 0], tor: [0.02, -0.26, 0], head: [0.04, 0.72, 0], M: [-0.265, 0.660, 0.060], D: steil(2.0, -0.10), E: [0, sin(-2.0), cos(2.0)], g: [0.0, 0.05] }],
  [0.22, 's', { ...lose, li: [0.140, 0.660, 0.200, 1], pel: [-0.022, -0.066, -0.026], pelR: [0.04, -0.60, 0], tor: [0.02, -0.34, 0], head: [0.04, 0.86, 0], M: [-0.275, 0.650, 0.030], D: steil(3.6, -0.10), E: [0, -sin(3.6), cos(3.6)], g: [0.0, -0.10] }],
  [0.33, 's', { pel: [-0.014, -0.040, -0.020], pelR: [0.0, -0.48, 0], tor: [-0.08, -0.26, 0], head: [0.08, 0.70, 0], M: [-0.200, 0.800, 0.080], D: steil(5.15, -0.10), E: [0, -sin(5.15), cos(5.15)], g: [-0.12, -0.31] }],
  [0.42, 's', { pel: [0, -0.030, 0.030], pelR: [0.02, -0.18, 0], tor: [-0.04, -0.06, 0], head: [0.06, 0.22, 0], W: [-0.060, 0.900, 0.175], D: steil(6.45), E: [0, -sin(6.45), cos(6.45)], g: [-0.24, -0.41] }],
  [0.50, 'x', { pel: [0.006, -0.130, 0.085], pelR: [0.20, -0.02, 0], tor: [0.34, 0, 0], head: [-0.26, 0, 0], M: [-0.010, 0.440, 0.360], D: steil(7.92), E: [0, -sin(7.92), cos(7.92)], g: [-0.40, -0.51] }, 1.4],
  [0.57, 's', { pel: [0.006, -0.124, 0.080], pelR: [0.19, -0.02, 0], tor: [0.31, 0, 0], head: [-0.25, 0, 0], M: [-0.010, 0.455, 0.352], D: steil(7.80), E: [0, -sin(7.80), cos(7.80)], g: [-0.40, -0.51] }],
  [0.70, 's', { pel: [0.006, -0.122, 0.074], pelR: [0.18, -0.02, 0], tor: [0.30, 0, 0], head: [-0.22, 0, 0], M: [-0.010, 0.460, 0.345], D: steil(7.82), E: [0, -sin(7.82), cos(7.82)], g: [-0.40, -0.51] }],
  [1.02, 's', { pel: [0.010, -0.060, 0.030], pelR: [0.05, -0.04, 0], tor: [0.06, 0.02, 0], head: [0.0, 0.06, 0], W: [-0.080, 0.800, 0.200], D: [0.62, 0.35, 0.70], E: [-0.2, 0.93, -0.3], g: [-0.18, 0.04] }],
], { n: 40, tritt: [['R', 0.27, 0.49, [-0.105, 0.150, -0.15], 0.05], ['R', 0.78, 1.14, [-0.115, -0.085, -0.60], 0.045]] }); }
schwung('pRad', 0.55, 0.12, rad, [
  [0.12, 'x', { pel: [-0.012, -0.060, 0.020], pelR: [0.04, -0.34, 0], tor: [0.04, -0.20, 0], head: [0.04, 0.46, 0], W: [-0.130, 0.590, 0.235], D: [0.22, 0.97, 0.10], E: [0, -0.1, 1], g: [-0.14, 0.13], eL: [1, -0.3, 0.2], eR: [-1, -0.5, 0] }],
  [0.22, 's', { pel: [-0.020, -0.084, -0.016], pelR: [0.05, -0.42, 0], tor: [0.06, -0.28, 0], head: [0.06, 0.62, 0], W: [-0.150, 0.600, 0.205], D: [0.02, 0.99, 0.08], E: [0, -0.1, 1], g: [-0.14, 0.13], eL: [1, -0.3, 0.2], eR: [-1, -0.5, 0] }],
  [0.38, 's', { pel: [-0.004, -0.062, 0], pelR: [0.03, -0.26, 0], tor: [0.02, -0.10, 0], head: [0.06, 0.32, 0], W: [-0.135, 0.780, 0.185], D: [0.72, 0.62, 0.32], E: [-0.4, 0.7, 0.3], g: [-0.125, 0.12] }],
]);
// Meisterstueck „Grosses Amen“: eine ganze Drehung mit dem Stab am aeussersten Ende, dann aufstampfen und kurz verneigen
{ const lang = { pel: [0.030, -0.070, 0.020], pelR: [0.05, -0.12, 0.04], tor: [0.10, -0.22, 0.04], head: [-0.06, 0.50, 0], W: [-0.195, 0.690, 0.210], D: fluegel(-1.20, -0.02), E: [0, 1, 0], g: [-0.38, -0.51], fL: [0.070, 0.060, 0.18, 0.4, 0], fR: [-0.125, -0.080, -0.50, 0.3, 0.05], eL: [0.6, -0.6, 0.6], eR: [-1, -0.2, -0.3] };
const amen = { pel: [0, -0.050, 0], pelR: [0.04, -0.08, 0], tor: [0.08, 0, 0], head: [0.10, 0.06, 0], W: [-0.040, 0.720, 0.205], D: [0, 1, 0.02], E: [-0.9, 0, 0.4], g: [0.14, -0.04], eL: [0.9, -0.9, 0], eR: [-0.9, -0.9, 0] };
schwung('mRad', 1.50, 0.60, rad, [
  [0.20, 's', { pel: [-0.030, -0.085, -0.020], pelR: [0.06, -0.80, 0], tor: [0.10, -0.52, 0], head: [-0.02, 1.16, 0], M: [-0.235, 0.690, -0.070], D: fluegel(-2.35, 0.06), E: [0, 1, 0], g: [-0.30, -0.46], eL: [0.6, -0.6, 0.6] }],
  [0.40, 's', { ...lang, D: fluegel(-1.75, 0) }], [0.60, 's', lang], [0.95, 's', { ...lang, D: fluegel(-1.05, 0.05) }],
  [1.12, 's', { ...amen, pel: [0, -0.012, 0.010], tor: [-0.04, -0.02, 0], head: [0.02, 0.06, 0], W: [-0.040, 0.830, 0.200], D: [0, 1, 0.0] }],
  [1.20, 'x', { ...amen, pel: [0, -0.078, 0.004], W: [-0.040, 0.770, 0.205] }], [1.31, 's', { ...amen, tor: [0.22, 0, 0], head: [0.34, 0.04, 0], W: [-0.035, 0.800, 0.200] }],
], { n: 40, tritt: [['L', 0.28, 0.42, [0.070, 0.060, 0.18, 0.4], 0.02], ['R', 0.36, 0.50, [-0.125, -0.080, -0.50, 0.3], 0.02], ['L', 1.04, 1.16, [0.110, 0.085, 0.28], 0.015], ['R', 0.96, 1.10, [-0.115, -0.085, -0.60], 0]],
  nach: (q, t) => { q.fR[4] += 0.055 * weich((t - 0.38) / 0.12) * weich((1.08 - t) / 0.14); }, rund: { um: [0.070, 0.060], w: t => { const a = cl((t - 0.41) / 0.67, 0, 1); return a <= 0 || a >= 1 ? 0 : 2 * PI * (a * a * (3 - 2 * a) * 0.8 + a * 0.2); } } }); }
schwung('fRad', 0.45, 0, rad, [
  [0.08, 's', { pel: [0.012, -0.072, -0.040], pelR: [-0.04, -0.34, -0.04], tor: [0.0, -0.22, -0.09], head: [-0.16, 0.20, -0.18], W: [-0.135, 0.780, 0.150], D: [0.90, -0.30, 0.30], E: [0.3, 0.95, 0] }],
  [0.23, 's', { pel: [0.002, -0.088, -0.010], pelR: [0.08, -0.20, 0], tor: [0.18, 0, 0.03], head: [0.14, 0.18, 0.04], W: [-0.130, 0.830, 0.180], D: [0.94, 0.02, 0.34], E: [0, 1, 0] }],
]);
// Pause auf muehlraedisch: Der Stab dreht sich neben ihm weiter, die andere Hand steckt im Strick
ruhe('rRad', 2.6, u => { const a = u * 2 * PI, b = S(u); return H({ pel: [0.014, -0.014 + 0.003 * b, 0], pelR: [0, -0.10, 0.05], tor: [0.02 + 0.01 * b, -0.05, -0.06], head: [0.04, 0.10 - 0.16 * S(u + 0.15), 0.05], M: [-0.285 + 0.008 * C(u), 0.630 + 0.014 * S(u), 0.120 + 0.014 * C(u)], D: [-0.16 * cos(a) - 0.06 * sin(a), cos(a), sin(a)], E: [0.1, -sin(a), cos(a)], g: [0, 0], li: [0.158, 0.505, 0.085, 1], eL: [1, -0.2, -0.7], eR: [-0.9, -0.6, -0.3], fL: [0.085, 0.040, 0.30, 0, 0], fR: [-0.070, -0.010, -0.28, 0, 0], s: STAB }); }, { n: 40 });

// ---------- Klosterbruder ohne Schule: Stab von der rechten Huefte schraeg nach vorn ----------
const stab = (u = 0) => { const b = S(u); return H({ pel: [0, -0.042 + 0.003 * b, 0], pelR: [0.04, -0.46, 0], tor: [0.08 + 0.008 * b, -0.14, 0], head: [0.02, 0.58, 0], M: [-0.175, 0.535 + 0.003 * b, 0.050], D: [0.16, 0.42 + 0.01 * b, 0.90], E: [0, -0.90, 0.42], g: [-0.22, 0.07], eL: [0.7, -1, 0.1], eR: [-1, -0.3, -0.6], fL: [0.085, 0.105, 0.14, 0, 0], fR: [-0.095, -0.090, -0.75, 0, 0], s: STAB }); };
ruhe('gStab', 2.4, stab);
schwung('pStab', 0.55, 0.12, stab, [
  [0.12, 'x', { pel: [0, -0.048, 0.012], pelR: [0.03, -0.20, 0], tor: [0.02, -0.02, 0], head: [0.04, 0.22, 0], W: [-0.150, 0.850, 0.190], D: [0.90, 0.36, 0.24], E: [-0.3, 0.1, 0.9], g: [-0.16, 0.16], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.22, 's', { pel: [0.004, -0.090, -0.024], pelR: [0.06, -0.26, 0], tor: [0.12, -0.04, 0], head: [0.08, 0.30, 0], W: [-0.150, 0.800, 0.175], D: [0.92, 0.32, 0.22], E: [-0.3, 0.1, 0.9], g: [-0.16, 0.16], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
]);
schwung('fStab', 0.45, 0, stab, [
  [0.08, 's', { pel: [0.008, -0.056, -0.040], pelR: [-0.04, -0.62, -0.03], tor: [0.0, -0.26, -0.08], head: [-0.14, 0.60, -0.16], M: [-0.185, 0.540, 0.010], D: [0.02, 0.60, 0.80], E: [0, -0.80, 0.60] }],
  [0.23, 's', { pel: [0.002, -0.064, -0.010], pelR: [0.08, -0.46, 0], tor: [0.18, -0.12, 0.02], head: [0.12, 0.56, 0.04], M: [-0.175, 0.515, 0.050], D: [0.16, 0.34, 0.93], E: [0, -0.93, 0.34] }],
]);
// Gruss: Stab neben sich aufstellen, die linke Hand senkrecht vor die Brust, langsam verneigen
const segen = { pel: [0, -0.014, 0], pelR: [0, -0.04, 0], tor: [0.03, 0, 0], head: [0.04, 0.04, 0], M: [-0.185, 0.660, 0.145], D: [-0.02, 1, 0.0], E: [0, 0, 1], g: [0.10, 0.02], li: [0.012, 0.660, 0.180, 1], eL: [1, -0.75, -0.1], eR: [-0.9, -0.8, -0.3] };
schwung('sStab', 1.95, 0, stab, [
  [0.42, 's', segen], [0.62, 's', { ...segen, pel: [0, -0.012, 0] }], [1.02, 's', { ...segen, pel: [0, -0.018, -0.030], pelR: [0.14, -0.04, 0], tor: [0.30, 0, 0], head: [0.28, 0.02, 0], M: [-0.185, 0.660, 0.175] }], [1.22, 's', { ...segen, pel: [0, -0.018, -0.030], pelR: [0.14, -0.04, 0], tor: [0.31, 0, 0], head: [0.28, 0.02, 0], M: [-0.185, 0.660, 0.175] }], [1.54, 's', { ...segen, head: [0.0, 0.06, 0], li: [0.040, 0.640, 0.185, 0.9] }],
], { tritt: [['L', 0.12, 0.38, [0.060, 0.020, 0.16], 0.03], ['R', 0.24, 0.48, [-0.060, -0.010, -0.18], 0.03], ['L', 1.46, 1.70, [0.085, 0.105, 0.14], 0.035], ['R', 1.62, 1.86, [-0.095, -0.090, -0.75], 0.035]] });

// ---------- Stollengraeber: Spitzhacke halb erhoben, der Ruecken rund vom niedrigen Gang ----------
const hacke = (u = 0) => { const b = S(u); return H({ pel: [0, -0.070 + 0.003 * b, 0], pelR: [0.12, -0.34, 0], tor: [0.26 + 0.01 * b, -0.12, 0], head: [-0.22, 0.42, 0], W: [-0.140, 0.705 + 0.003 * b, 0.130], D: [-0.46, 0.76, -0.46], E: [0, 0.52, 0.86], g: [0.10, -0.11], eL: [0.8, -0.9, 0], eR: [-1, -0.4, 0], fL: [0.115, 0.095, 0.22, 0, 0], fR: [-0.120, -0.085, -0.60, 0, 0], s: SPITZHACKE }); };
ruhe('gHacke', 2.4, hacke);
schwung('pHacke', 0.55, 0.12, hacke, [
  [0.12, 'x', { pel: [0, -0.070, 0.014], pelR: [0.08, -0.12, 0], tor: [0.12, 0, 0], head: [-0.06, 0.12, 0], W: [-0.155, 0.850, 0.185], D: [-0.97, 0.22, 0.06], E: [0.1, 0.1, 1], g: [0.17, -0.15], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.22, 's', { pel: [0.002, -0.120, -0.022], pelR: [0.12, -0.16, 0], tor: [0.24, -0.02, 0], head: [-0.06, 0.18, 0], W: [-0.155, 0.800, 0.170], D: [-0.98, 0.16, 0.04], E: [0.1, 0.1, 1], g: [0.17, -0.15], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
]);
schwung('fHacke', 0.45, 0, hacke, [
  [0.08, 's', { pel: [0.012, -0.076, -0.042], pelR: [0.0, -0.50, -0.04], tor: [0.08, -0.28, -0.10], head: [-0.26, 0.40, -0.18], W: [-0.150, 0.670, 0.120], D: [-0.66, 0.66, -0.35], E: [0, 0.4, 0.9] }],
  [0.23, 's', { pel: [0.002, -0.096, -0.010], pelR: [0.16, -0.34, 0.02], tor: [0.38, -0.14, 0.03], head: [-0.10, 0.44, 0.06], W: [-0.135, 0.700, 0.150], D: [-0.42, 0.80, -0.36], E: [0, 0.42, 0.9] }],
]);
// Gruss unter Tage: zweimal klopfen, dann ein Griff an die Gugel
{ const steht = { pel: [0, -0.030, 0], pelR: [0.06, -0.10, 0], tor: [0.12, 0, 0], head: [0.02, 0.08, 0], M: [-0.110, 0.420, 0.190], D: [-0.10, -0.98, 0.14], E: [0.7, 0, 0.7], g: [-0.10, -0.17], eL: [0.9, -0.8, -0.1], eR: [-0.9, -0.8, -0.2] }, hoch = { ...steht, pel: [0, -0.022, 0], M: [-0.110, 0.500, 0.195] };
schwung('sHacke', 1.95, 0, hacke, [
  [0.30, 's', hoch], [0.42, 'x', steht], [0.56, 's', hoch], [0.68, 'x', steht],
  [1.00, 's', { ...steht, pel: [0, -0.018, 0], pelR: [0.02, -0.06, 0], tor: [0.05, 0, 0], head: [0.02, 0.05, -0.05], li: [0.072, 0.905, 0.112, 1], eL: [1, 0.1, 0.1] }],
  [1.18, 's', { ...steht, pel: [0, -0.026, -0.012], pelR: [0.08, -0.06, 0], tor: [0.17, 0, 0], head: [0.22, 0.05, -0.05], li: [0.072, 0.895, 0.118, 1], eL: [1, 0.1, 0.1] }],
  [1.42, 's', { ...steht, pel: [0, -0.030, 0], tor: [0.10, -0.04, 0], head: [-0.04, 0.16, 0], M: [-0.110, 0.470, 0.200], D: [-0.45, -0.75, 0.45], E: [0.5, 0.2, 0.8], g: [-0.02, -0.14], li: [0.090, 0.700, 0.200, 0.6], eL: [1, -0.5, 0] }],
  [1.68, 's', { W: [-0.135, 0.640, 0.190], D: [-0.90, 0.25, 0.10], E: [0.2, 0.2, 0.95] }],
], { tritt: [['L', 0.06, 0.28, [0.080, 0.040, 0.24], 0.03], ['R', 0.16, 0.34, [-0.080, -0.020, -0.34], 0.03], ['L', 1.44, 1.66, [0.115, 0.095, 0.22], 0.035], ['R', 1.60, 1.84, [-0.120, -0.085, -0.60], 0.035]] }); }

// ---------- Bannertraeger ohne Schule: Stange aufrecht, beide Haende daran ----------
// Das Tuch haengt gegen die Schneide: E zeigt dorthin, wo der Wind herkommt
const fahne = (u = 0) => { const b = S(u), w = 0.10 * S(u + 0.2); return H({ pel: [0, -0.036 + 0.002 * b, 0], pelR: [0.03, -0.30, 0], tor: [0.05 + 0.007 * b, -0.08, 0], head: [0, 0.36, 0], M: [-0.115, 0.600 + 0.002 * b, 0.150], D: [0.03, 0.97, 0.20 + 0.012 * b], E: [0.75 + w, 0, 0.65 - w], g: [-0.12, 0.09], eL: [0.8, -0.9, 0], eR: [-0.9, -0.6, -0.4], fL: [0.085, 0.090, 0.16, 0, 0], fR: [-0.095, -0.075, -0.60, 0, 0], s: BANNER }); };
ruhe('gFahne', 2.6, fahne);
schwung('pFahne', 0.55, 0.12, fahne, [
  [0.12, 'x', { pel: [-0.004, -0.046, 0.012], pelR: [0.03, -0.10, 0], tor: [0.04, 0.06, 0], head: [0.03, 0.06, 0], W: [-0.085, 0.600, 0.215], D: [0.34, 0.92, 0.14], E: [0.7, -0.3, 0.65], g: [-0.13, 0.16] }],
  [0.22, 's', { pel: [0.004, -0.084, -0.022], pelR: [0.06, -0.14, 0], tor: [0.12, 0.04, 0], head: [0.06, 0.12, 0], W: [-0.080, 0.590, 0.195], D: [0.40, 0.90, 0.10], E: [0.7, -0.35, 0.6], g: [-0.13, 0.16] }],
]);
schwung('fFahne', 0.45, 0, fahne, [
  [0.08, 's', { pel: [0.008, -0.046, -0.040], pelR: [-0.04, -0.46, -0.03], tor: [-0.01, -0.22, -0.08], head: [-0.14, 0.36, -0.15], M: [-0.130, 0.590, 0.110], D: [-0.10, 0.99, -0.04] }],
  [0.23, 's', { pel: [0.002, -0.056, -0.012], pelR: [0.07, -0.32, 0], tor: [0.17, -0.08, 0.02], head: [0.10, 0.38, 0.04], M: [-0.115, 0.590, 0.150], D: [0.05, 0.94, 0.33] }],
]);
// Fahnengruss: Das Banner senkt sich bis fast auf die Erde, bleibt einen Atemzug und steigt wieder
schwung('sFahne', 2.0, 0, fahne, [
  [0.26, 's', { pel: [0, -0.012, 0], pelR: [0, -0.20, 0], tor: [-0.02, -0.04, 0], head: [-0.04, 0.24, 0], M: [-0.110, 0.660, 0.150], D: [0.02, 1, 0.02], E: [0.9, 0, 0.4], g: [-0.10, 0.10] }],
  [0.86, 's', { pel: [0, -0.044, -0.030], pelR: [0.10, -0.38, 0], tor: [0.18, -0.12, 0], head: [0.16, 0.42, 0], M: [-0.170, 0.560, 0.040], D: [0.22, -0.02, 0.97], E: [0.6, 0.8, 0], g: [-0.30, -0.02], eR: [-1, -0.3, -0.6] }],
  [1.18, 's', { pel: [0, -0.046, -0.032], pelR: [0.11, -0.38, 0], tor: [0.20, -0.12, 0], head: [0.22, 0.42, 0], M: [-0.170, 0.556, 0.038], D: [0.22, -0.05, 0.97], E: [0.6, 0.8, 0], g: [-0.30, -0.02], eR: [-1, -0.3, -0.6] }],
  [1.72, 's', { pel: [0, -0.020, 0], pelR: [0, -0.28, 0], tor: [0.0, -0.06, 0], head: [-0.04, 0.32, 0], M: [-0.110, 0.630, 0.150], D: [0.02, 1, 0.08] }],
]);

// ---------- Bannertraeger A: Sturmfahne. Weiter Ausfallschritt, die Stange schraeg nach vorn gestossen, das Tuch weht nach hinten ----------
const sturm = (u = 0) => { const b = S(u), w = 0.13 * S(u * 2 + 0.2); return H({ pel: [0, -0.098 + 0.007 * C(u * 2), 0.040 + 0.006 * b], pelR: [0.12, -0.42, 0], tor: [0.16 + 0.012 * b, -0.14, 0], head: [-0.24, 0.54, 0], M: [-0.165, 0.520 + 0.004 * b, 0.015], D: [0.10, 0.62 + 0.016 * b, 0.78], E: [0.86, 0.44 + w, -0.30], g: [-0.24, 0.04], eL: [0.8, -1, 0.1], eR: [-1, -0.2, -0.7], fL: [0.085, 0.190, 0.10, 0, 0], fR: [-0.110, -0.150, -0.80, 0, 0], cape: [0.42 + 0.06 * C(u * 2), 0.05 * b, 0.22], s: BANNER }); };
ruhe('gSturm', 1.6, sturm);
// Stoss mit der goldenen Spitze: Die Stange gleitet zurueck durch die Haende und faehrt gerade hinaus
schwung('hSturm', 1.30, 0.40, sturm, [
  [0.24, 's', { pel: [0, -0.070, -0.050], pelR: [0.06, -0.66, 0], tor: [0.06, -0.26, 0], head: [-0.10, 0.90, 0], M: [-0.185, 0.610, -0.120], D: [0.14, 0.12, 0.98], E: [0.60, 0.80, 0], g: [0.36, 0.63] }],
  [0.40, 'x', { pel: [0.004, -0.118, 0.105], pelR: [0.16, -0.12, 0], tor: [0.22, 0.02, 0], head: [-0.26, 0.10, 0], M: [-0.120, 0.590, 0.250], D: [0.07, 0.03, 1], E: [0.92, 0.40, 0], g: [0.12, 0.36] }],
  [0.50, 's', { pel: [0.004, -0.116, 0.100], pelR: [0.15, -0.14, 0], tor: [0.20, 0, 0], head: [-0.26, 0.14, 0], M: [-0.122, 0.592, 0.225], D: [0.07, 0.05, 1], E: [0.80, 0.60, 0], g: [0.14, 0.38] }],
  [0.80, 's', { pel: [0, -0.094, 0.060], pelR: [0.10, -0.32, 0], tor: [0.12, -0.10, 0], head: [-0.22, 0.42, 0], M: [-0.150, 0.560, 0.090], D: [0.10, 0.36, 0.92], E: [0.70, 0.70, -0.1], g: [-0.06, 0.20] }],
], { tritt: [['L', 0.22, 0.39, [0.085, 0.265, 0.06], 0.05], ['L', 0.64, 0.94, [0.085, 0.190, 0.10], 0.04]] });
// Schwenk: Das Tuch faehrt dem Gegner quer durchs Gesicht, die Stange kommt gleich dahinter
schwung('iSturm', 1.35, 0.40, sturm, [
  [0.20, 's', { pel: [-0.020, -0.060, -0.020], pelR: [0.06, -0.74, 0], tor: [0.04, -0.40, 0], head: [-0.12, 1.06, 0], M: [-0.225, 0.600, 0.010], D: [-0.62, 0.72, 0.30], E: [0.60, 0.40, 0.65], g: [-0.24, 0.05] }],
  [0.40, 'd', { pel: [0.010, -0.090, 0.080], pelR: [0.12, -0.06, 0], tor: [0.18, 0.08, 0], head: [-0.22, 0.02, 0], M: [-0.180, 0.535, 0.110], D: [0.06, 0.26, 0.96], E: [0.96, 0.20, 0], g: [-0.24, 0.03] }],
  [0.56, 's', { pel: [0.028, -0.084, 0.070], pelR: [0.08, 0.36, -0.03], tor: [0.10, 0.40, -0.03], head: [-0.16, -0.50, 0], M: [0.020, 0.575, 0.265], D: [0.74, 0.46, 0.48], E: [0.45, 0.30, -0.75], g: [-0.38, -0.10], eR: [-0.8, -0.4, 0.6] }],
  [0.80, 's', { pel: [0.014, -0.064, 0.050], pelR: [0.04, 0.10, 0], tor: [0.02, 0.12, 0], head: [-0.10, -0.14, 0], W: [-0.010, 0.660, 0.225], D: [0.30, 0.93, 0.15], E: [0.40, 0, -0.90], g: [-0.30, -0.02] }],
  [1.02, 's', { pel: [0, -0.076, 0.035], pelR: [0.07, -0.26, 0], tor: [0.08, -0.06, 0], head: [-0.16, 0.32, 0], M: [-0.130, 0.580, 0.090], D: [0.06, 0.88, 0.46], E: [0.80, 0.20, -0.55] }],
], { tritt: [['L', 0.22, 0.39, [0.095, 0.240, 0.10], 0.045], ['L', 0.74, 1.04, [0.085, 0.190, 0.10], 0.04]] });
schwung('pSturm', 0.55, 0.12, sturm, [
  [0.12, 'x', { pel: [-0.006, -0.080, 0.040], pelR: [0.08, -0.22, 0], tor: [0.08, 0, 0], head: [-0.12, 0.24, 0], M: [-0.090, 0.560, 0.200], D: [0.34, 0.86, 0.38], E: [0.85, -0.10, 0.10], g: [-0.18, 0.12] }],
  [0.22, 's', { pel: [0.004, -0.112, 0.008], pelR: [0.12, -0.24, 0], tor: [0.16, 0, 0], head: [-0.12, 0.26, 0], M: [-0.085, 0.535, 0.170], D: [0.42, 0.84, 0.32], E: [0.85, -0.10, 0.10], g: [-0.18, 0.12] }],
]);
// Meisterstueck „Weithin sichtbar“: hochreissen, dass alle es sehen, dann mit dem ganzen Koerper hinein
schwung('mSturm', 1.40, 0.40, sturm, [
  [0.20, 's', { pel: [0, 0.006, -0.030], pelR: [-0.04, -0.34, 0], tor: [-0.14, -0.08, 0], head: [-0.10, 0.40, 0], W: [-0.105, 0.800, 0.170], D: [-0.12, 0.90, -0.42], E: [0.80, 0.10, 0.50], g: [-0.24, 0.0], fR: [-0.110, -0.150, -0.80, 0.4, 0] }],
  [0.40, 'x', { pel: [0.004, -0.170, 0.120], pelR: [0.20, -0.22, 0], tor: [0.26, -0.04, 0], head: [-0.38, 0.26, 0], M: [-0.140, 0.510, 0.170], D: [0.08, 0.34, 0.94], E: [0.88, 0.40, -0.10], g: [-0.16, 0.12], fR: [-0.110, -0.150, -0.80, 0.55, 0] }],
  [0.52, 's', { pel: [0.004, -0.164, 0.114], pelR: [0.19, -0.24, 0], tor: [0.24, -0.04, 0], head: [-0.38, 0.28, 0], M: [-0.142, 0.514, 0.160], D: [0.08, 0.38, 0.92], E: [0.88, 0.40, -0.10], g: [-0.16, 0.12], fR: [-0.110, -0.150, -0.80, 0.55, 0] }],
  [0.74, 's', { pel: [0.020, -0.090, 0.070], pelR: [0.04, 0.02, -0.04], tor: [-0.02, 0.10, -0.05], head: [-0.24, 0.0, 0], W: [-0.030, 0.740, 0.200], D: [0.42, 0.84, 0.34], E: [0.80, -0.35, 0.10], g: [-0.22, 0.02], fR: [-0.110, -0.150, -0.80, 0.3, 0] }],
  [0.98, 's', { pel: [-0.018, -0.070, 0.050], pelR: [0.04, -0.46, 0.04], tor: [-0.02, -0.20, 0.05], head: [-0.24, 0.64, 0], W: [-0.140, 0.720, 0.150], D: [-0.38, 0.86, 0.34], E: [-0.10, -0.40, 0.90], g: [-0.22, 0.02] }],
], { tritt: [['L', 0.18, 0.385, [0.085, 0.310, 0.05], 0.06], ['L', 0.90, 1.24, [0.085, 0.190, 0.10], 0.05]] });
schwung('fSturm', 0.45, 0, sturm, [
  [0.08, 's', { pel: [0.008, -0.086, -0.016], pelR: [0.02, -0.58, -0.03], tor: [0.02, -0.26, -0.08], head: [-0.30, 0.50, -0.14], M: [-0.180, 0.530, -0.030], D: [-0.04, 0.82, 0.57] }],
  [0.23, 's', { pel: [0.0, -0.112, 0.036], pelR: [0.16, -0.42, 0], tor: [0.26, -0.14, 0.02], head: [-0.24, 0.52, 0.04], M: [-0.165, 0.510, 0.020], D: [0.10, 0.52, 0.85] }],
]);
// Gruss der Sturmfahne: zweimal weit geschwenkt, dann vorwaerts gezeigt
schwung('sSturm', 1.90, 0, sturm, [
  [0.34, 's', { pel: [-0.022, -0.030, -0.010], pelR: [-0.02, -0.40, 0.04], tor: [-0.06, -0.24, 0.06], head: [-0.16, 0.56, 0], W: [-0.140, 0.780, 0.150], D: [-0.56, 0.80, 0.20], E: [-0.60, -0.50, 0.50], g: [-0.24, 0.0] }],
  [0.74, 's', { pel: [0.026, -0.030, 0.0], pelR: [-0.02, 0.04, -0.04], tor: [-0.06, 0.24, -0.06], head: [-0.16, -0.18, 0], W: [-0.010, 0.790, 0.190], D: [0.58, 0.79, 0.20], E: [0.65, -0.50, 0.30], g: [-0.24, 0.0] }],
  [1.12, 's', { pel: [-0.018, -0.028, -0.020], pelR: [-0.04, -0.44, 0.04], tor: [-0.12, -0.22, 0.05], head: [-0.14, 0.60, 0], W: [-0.130, 0.790, 0.130], D: [-0.42, 0.86, -0.28], E: [-0.60, -0.10, 0.75], g: [-0.24, 0.0] }],
  [1.42, 's', { pel: [0.002, -0.128, 0.070], pelR: [0.16, -0.34, 0], tor: [0.20, -0.10, 0], head: [-0.34, 0.42, 0], M: [-0.150, 0.530, 0.090], D: [0.10, 0.44, 0.89], E: [0.85, 0.45, -0.2], g: [-0.22, 0.06] }],
], { tritt: [['L', 0.08, 0.32, [0.095, 0.070, 0.20], 0.03], ['R', 0.18, 0.40, [-0.100, -0.060, -0.50], 0.03], ['L', 1.16, 1.40, [0.085, 0.190, 0.10], 0.05], ['R', 1.22, 1.44, [-0.110, -0.150, -0.80], 0.02]] });
// In der Burg: Banner lang ueber der rechten Schulter, die Linke in die Seite gestemmt, ein Fuss wippt schon
ruhe('rSturm', 4.5, u => { const b = S(u * 3), w = S(u), t = max(0, S(u * 4)) * weich(S(u + 0.1) * 3); return H({ pel: [-0.022, -0.012 + 0.002 * b, 0], pelR: [0, -0.10, 0.06], tor: [0.0 + 0.010 * b, 0.02 + 0.05 * w, -0.06], head: [-0.06, 0.26 * w, 0.02], M: [-0.150, 0.590 + 0.003 * b, 0.150], D: [-0.12, 0.74, -0.66], E: [0.72, 0.50, 0.42], g: [-0.20, 0.0], li: [0.165, 0.500, 0.070, 1], eL: [1, -0.1, -0.6], eR: [-0.7, -1, 0], fL: [0.100, 0.070, 0.38, 0, 0.0], fR: [-0.070, -0.015, -0.30, 0, 0], s: BANNER, x: [t, 0, 0, 0] }); }, { p: (p, q) => { p.fL[3] = -0.32 * q.x[0]; p.fL[1] += 0.012 * q.x[0]; } });

// ---------- Bannertraeger B: Schirmfahne. Die Stange steckt im Boden, beide Haende daran, die Fuesse breit. Hier wird nicht gewichen ----------
const schirm = (u = 0) => { const b = S(u), w = 0.08 * S(u + 0.3); return H({ pel: [0, -0.078 + 0.003 * b, -0.010], pelR: [0.06, -0.06, 0], tor: [0.12 + 0.007 * b, 0, 0], head: [-0.04, 0.05, 0], M: [-0.012, 0.565, 0.250], D: [0, 1, -0.035 + 0.003 * b], E: [0.86 + w, 0, 0.50 - w], g: [-0.005, 0.135], eL: [1, -0.6, 0], eR: [-1, -0.6, 0], fL: [0.165, 0.045, 0.48, 0, 0], fR: [-0.165, 0.010, -0.52, 0, 0], cape: [0.12, 0, 0.05], s: BANNER }); };
ruhe('gSchirm', 3.2, schirm);
const ramme = { pel: [0, -0.100, 0], pelR: [0.10, -0.06, 0], tor: [0.20, 0, 0], head: [-0.14, 0.05, 0], M: [-0.012, 0.565, 0.250], D: [0, 1, -0.03] };
// Stoss mit dem Stangenfuss: herausziehen, das untere Ende vor, und gleich wieder in dasselbe Loch
schwung('hSchirm', 1.35, 0.40, schirm, [
  [0.22, 's', { pel: [-0.006, -0.050, -0.040], pelR: [0.0, -0.26, 0], tor: [-0.02, -0.10, 0], head: [0.02, 0.32, 0], M: [-0.110, 0.690, 0.150], D: [-0.10, 0.95, -0.28], g: [0.05, -0.12] }],
  [0.40, 'x', { pel: [0.004, -0.092, 0.075], pelR: [0.08, -0.36, 0], tor: [0.06, -0.10, 0], head: [-0.08, 0.42, 0], M: [-0.175, 0.630, 0.100], D: [-0.22, 0.44, -0.87], g: [0.0, -0.24] }],
  [0.50, 's', { pel: [0.004, -0.090, 0.068], pelR: [0.08, -0.35, 0], tor: [0.05, -0.10, 0], head: [-0.08, 0.42, 0], M: [-0.172, 0.636, 0.090], D: [-0.22, 0.48, -0.85], g: [0.0, -0.24] }],
  [0.78, 's', { pel: [0, -0.036, -0.006], pelR: [0.0, -0.10, 0], tor: [-0.06, 0, 0], head: [0.04, 0.10, 0], M: [-0.030, 0.720, 0.235], D: [-0.02, 1, -0.04], g: [0.04, 0.02] }],
  [0.90, 'x', ramme],
], { tritt: [['L', 0.22, 0.39, [0.130, 0.165, 0.16], 0.045], ['L', 0.56, 0.86, [0.165, 0.045, 0.48], 0.045]] });
// Schlagbaum: Die Fahne faellt quer nach vorn, dann steht sie wieder
schwung('iSchirm', 1.40, 0.40, schirm, [
  [0.19, 's', { pel: [-0.020, -0.044, -0.024], pelR: [0.0, -0.36, 0.03], tor: [-0.04, -0.20, 0.03], head: [0.0, 0.54, 0], M: [-0.180, 0.640, 0.130], D: [-0.34, 0.90, -0.26], E: [0.50, 0.40, 0.75], g: [-0.20, 0.06] }],
  [0.40, 'x', { pel: [0.010, -0.120, 0.050], pelR: [0.14, 0.04, 0], tor: [0.20, 0.08, 0], head: [-0.20, -0.06, 0], M: [-0.185, 0.535, 0.115], D: [0.14, 0.20, 0.97], E: [0.40, -0.85, 0.10], g: [-0.26, 0.02] }],
  [0.50, 's', { pel: [0.010, -0.114, 0.046], pelR: [0.13, 0.04, 0], tor: [0.18, 0.08, 0], head: [-0.18, -0.06, 0], M: [-0.185, 0.543, 0.110], D: [0.14, 0.26, 0.96], E: [0.40, -0.85, 0.10], g: [-0.26, 0.02] }],
  [0.84, 's', { pel: [0, -0.036, -0.006], pelR: [0.0, -0.06, 0], tor: [-0.06, 0, 0], head: [0.04, 0.06, 0], M: [-0.030, 0.700, 0.235], D: [-0.01, 1, 0.02], E: [0.86, 0, 0.50], g: [0.02, 0.10] }],
  [0.98, 'x', ramme],
], { tritt: [['R', 0.20, 0.38, [-0.130, 0.110, -0.20], 0.045], ['R', 0.56, 0.84, [-0.165, 0.010, -0.52], 0.045]] });
// Abwehr hinter der Stange: Sie bleibt stehen, er legt sich dagegen
schwung('pSchirm', 0.55, 0.12, schirm, [
  [0.12, 'x', { pel: [-0.014, -0.098, 0.028], pelR: [0.10, -0.22, 0], tor: [0.18, -0.06, 0], head: [0.10, 0.26, 0], M: [0.012, 0.585, 0.262], D: [0.11, 0.99, 0.02], g: [0.01, 0.16] }],
  [0.22, 's', { pel: [-0.012, -0.112, 0.006], pelR: [0.10, -0.20, 0], tor: [0.20, -0.06, 0], head: [0.12, 0.26, 0], M: [0.010, 0.585, 0.246], D: [0.13, 0.99, -0.03], g: [0.01, 0.16] }],
]);
// Meisterstueck „Bis hierher“: hoch damit, und dann mit vollem Gewicht in den Boden
schwung('mSchirm', 1.40, 0.40, schirm, [
  [0.24, 's', { pel: [0, 0.016, -0.008], pelR: [-0.04, -0.04, 0], tor: [-0.14, 0, 0], head: [-0.04, 0.04, 0], W: [-0.020, 0.880, 0.170], D: [0, 1, -0.06], g: [0.0, 0.07], fL: [0.165, 0.045, 0.48, 0.35, 0], fR: [-0.165, 0.010, -0.52, 0.35, 0] }],
  [0.40, 'x', { pel: [0, -0.190, 0.010], pelR: [0.18, -0.04, 0], tor: [0.32, 0, 0], head: [-0.34, 0.04, 0], M: [-0.012, 0.520, 0.265], D: [0, 1, 0.0], g: [-0.02, 0.09] }],
  [0.50, 's', { pel: [0, -0.176, 0.006], pelR: [0.17, -0.04, 0], tor: [0.29, 0, 0], head: [-0.34, 0.04, 0], M: [-0.012, 0.525, 0.262], D: [0.02, 1, 0.0], g: [-0.02, 0.09] }],
  [0.72, 's', { pel: [0, -0.170, 0.004], pelR: [0.16, 0.02, 0], tor: [0.26, 0.04, 0], head: [-0.36, 0.44, 0], M: [-0.012, 0.528, 0.260], D: [-0.015, 1, 0.0], E: [0.95, 0, 0.30], g: [-0.02, 0.09] }],
  [1.02, 's', { pel: [0, -0.150, 0.0], pelR: [0.13, -0.06, 0], tor: [0.21, -0.04, 0], head: [-0.30, -0.42, 0], M: [-0.012, 0.540, 0.258], D: [0.004, 1, -0.02], E: [0.80, 0, 0.55], g: [-0.02, 0.10] }],
]);
schwung('fSchirm', 0.45, 0, schirm, [
  [0.08, 's', { pel: [0.010, -0.082, -0.042], pelR: [-0.02, -0.18, -0.03], tor: [0.02, -0.16, -0.07], head: [-0.18, 0.06, -0.14], M: [-0.016, 0.580, 0.235], D: [-0.04, 0.99, -0.07] }],
  [0.22, 's', { pel: [0, -0.096, 0.004], pelR: [0.10, -0.06, 0], tor: [0.20, 0, 0], head: [0.04, 0.08, 0], M: [-0.012, 0.565, 0.252], D: [0.01, 1, -0.02] }],
]);
// Gruss der Schirmfahne: anheben, einmal fest aufsetzen, Kopf neigen
schwung('sSchirm', 1.80, 0, schirm, [
  [0.40, 's', { pel: [0, -0.014, 0], pelR: [0, -0.04, 0], tor: [-0.03, 0, 0], head: [-0.06, 0.04, 0], M: [-0.016, 0.740, 0.225], D: [0, 1, 0], g: [0.02, 0.10] }],
  [0.54, 's', { pel: [0, -0.012, 0], pelR: [0, -0.04, 0], tor: [-0.04, 0, 0], head: [-0.06, 0.04, 0], M: [-0.016, 0.748, 0.225], D: [0, 1, 0], g: [0.02, 0.10] }],
  [0.68, 'x', { pel: [0, -0.060, 0], pelR: [0.05, -0.04, 0], tor: [0.12, 0, 0], head: [-0.02, 0.04, 0], M: [-0.012, 0.600, 0.240], D: [0, 1, 0], g: [0.02, 0.15] }],
  [1.04, 's', { pel: [0, -0.034, -0.014], pelR: [0.08, -0.04, 0], tor: [0.20, 0, 0], head: [0.36, 0.03, 0], M: [-0.012, 0.605, 0.245], D: [0, 1, 0], g: [0.025, 0.155] }],
  [1.26, 's', { pel: [0, -0.036, -0.014], pelR: [0.08, -0.04, 0], tor: [0.20, 0, 0], head: [0.36, 0.03, 0], M: [-0.012, 0.605, 0.245], D: [0, 1, 0], g: [0.025, 0.155] }],
]);
// In der Burg: Banner aufgepflanzt, eine Hand daran, die andere am Guertel, Beine wie zwei Pfosten
ruhe('rSchirm', 6, u => { const b = S(u * 3), w = S(u), t = 0.05 * S(u * 2 + 0.2); return H({ pel: [0.006 * w, -0.030 + 0.002 * b, -0.004], pelR: [0, 0.10, -0.02 * w], tor: [0.02 + 0.009 * b, 0, 0.02 * w], head: [-0.03, 0.36 * S(u) * weich(Math.abs(S(u)) * 1.6), 0], M: [-0.215, 0.715, 0.135], D: [0.01, 1, 0.0], E: [0.80 + t, 0, 0.60 - t], g: [0.135, 0.0], li: [0.150, 0.505, 0.085, 1], eL: [1, -0.2, -0.6], eR: [-0.9, -1, -0.1], fL: [0.140, 0.020, 0.46, 0, 0], fR: [-0.140, 0.0, -0.46, 0, 0], s: BANNER }); });

// ---------- Feldscher ohne Schule: unbewaffnet, eine Hand hebt sich, die andere schuetzt die Tasche ----------
const FREI = { ohne: true }, feld = (u = 0) => { const b = S(u); return H({ pel: [0, -0.052 + 0.003 * b, -0.012], pelR: [0.04, 0.32, 0], tor: [0.12 + 0.008 * b, 0.10, 0], head: [-0.04, -0.38, 0], re: [-0.085, 0.700 + 0.004 * b, 0.250, 1], li: [0.175, 0.490, 0.085, 1], eL: [1, -0.3, -0.6], eR: [-0.6, -1, 0], fL: [0.095, -0.080, 0.62, 0, 0], fR: [-0.090, 0.090, -0.12, 0, 0] }); };
ruhe('gFeld', 2.2, feld, FREI);
const deckung = { pel: [0, -0.110, -0.030], pelR: [0.10, 0.20, 0], tor: [0.30, 0.06, 0], head: [0.24, -0.20, 0], re: [-0.020, 0.900, 0.160, 1], li: [0.050, 0.855, 0.185, 1], eL: [1, -0.2, 0.3], eR: [-1, -0.2, 0.3] };
schwung('pFeld', 0.55, 0.11, feld, [[0.11, 'x', deckung], [0.24, 's', { ...deckung, pel: [0, -0.150, -0.050], tor: [0.36, 0.06, 0] }]], FREI);
schwung('fFeld', 0.48, 0, feld, [
  [0.08, 's', { pel: [0.012, -0.060, -0.052], pelR: [-0.04, 0.12, -0.05], tor: [-0.02, -0.12, -0.10], head: [-0.18, -0.10, -0.20], re: [-0.190, 0.680, 0.150, 1], li: [0.090, 0.600, 0.150, 1] }],
  [0.24, 's', { pel: [0.004, -0.090, -0.030], pelR: [0.10, 0.24, 0], tor: [0.30, 0.04, 0.02], head: [0.14, -0.26, 0.06], re: [0.020, 0.590, 0.145, 1], li: [0.100, 0.560, 0.140, 1] }],
], FREI);
const brust = { pel: [0, -0.014, 0], pelR: [0, 0, 0], tor: [0.03, 0, 0], head: [0.04, 0, 0], re: [0.030, 0.640, 0.125, 1], li: [0.165, 0.430, 0.030, 1], eR: [-1, -0.5, 0], eL: [0.6, -0.5, -0.9] };
schwung('sFeld', 1.70, 0, feld, [[0.40, 's', brust], [0.52, 's', brust], [0.86, 's', { ...brust, pel: [0, -0.020, -0.036], pelR: [0.18, 0, 0], tor: [0.34, 0, 0], head: [0.22, 0, 0], li: [0.200, 0.440, -0.030, 1] }], [1.06, 's', { ...brust, pel: [0, -0.020, -0.036], pelR: [0.18, 0, 0], tor: [0.35, 0, 0], head: [0.22, 0, 0], li: [0.200, 0.440, -0.030, 1] }], [1.36, 's', brust]], { ...FREI, tritt: [['L', 0.10, 0.34, [0.062, -0.005, 0.20], 0.03], ['R', 0.22, 0.44, [-0.062, 0.010, -0.18], 0.03], ['R', 1.24, 1.46, [-0.090, 0.090, -0.12], 0.03], ['L', 1.38, 1.62, [0.095, -0.080, 0.62], 0.03]] });

// ---------- Feldscher A: Wundarzt. Ruhig, gruendlich, kniet sich zu jedem hin ----------
const wund = (u = 0) => { const b = S(u); return H({ pel: [0, -0.026 + 0.002 * b, 0], pelR: [0.02, 0.10, 0], tor: [0.07 + 0.007 * b, 0.02, 0], head: [0.04, -0.10, 0.04], re: [-0.125, 0.585 + 0.003 * b, 0.205, 1], li: [0.125, 0.585 + 0.003 * b, 0.205, 1], eL: [0.8, -1, -0.2], eR: [-0.8, -1, -0.2], fL: [0.080, -0.020, 0.34, 0, 0], fR: [-0.080, 0.055, -0.16, 0, 0] }); };
ruhe('gWund', 3.0, wund, FREI);
schwung('pWund', 0.55, 0.11, wund, [
  [0.11, 'x', { pel: [0.012, -0.050, -0.016], pelR: [0.04, 0.26, 0], tor: [0.10, 0.18, 0], head: [0.10, -0.24, 0.05], re: [-0.020, 0.810, 0.255, 1], li: [0.120, 0.660, 0.190, 1], eR: [-1, -0.6, 0.2] }],
  [0.24, 's', { pel: [0.010, -0.078, -0.034], pelR: [0.06, 0.24, 0], tor: [0.16, 0.18, 0], head: [0.12, -0.22, 0.05], re: [-0.010, 0.780, 0.225, 1], li: [0.115, 0.650, 0.180, 1], eR: [-1, -0.6, 0.2] }],
], FREI);
schwung('fWund', 0.48, 0, wund, [
  [0.08, 's', { pel: [0.010, -0.034, -0.046], pelR: [-0.04, -0.06, -0.04], tor: [-0.02, -0.14, -0.09], head: [-0.16, 0.04, -0.18], re: [-0.180, 0.610, 0.155, 1], li: [0.080, 0.640, 0.170, 1] }],
  [0.24, 's', { pel: [0.004, -0.050, -0.018], pelR: [0.08, 0.06, 0], tor: [0.22, 0, 0], head: [0.16, -0.04, 0.08], re: [-0.010, 0.575, 0.150, 1], li: [0.120, 0.580, 0.180, 1] }],
], FREI);
// Verband: am linken Knie ruht der Arm des Patienten, die Rechte wickelt Runde um Runde, dann wird festgezogen und begutachtet
schwung('vWund', 4.2, 0, () => H({ pel: [0, -0.205, 0.0], pelR: [0.12, 0, 0], tor: [0.32, 0.04, 0], head: [0.26, 0.06, 0], re: [-0.055, 0.590, 0.270, 1], li: [0.070, 0.560, 0.255, 1], eL: [1, -0.5, -0.1], eR: [-1, -0.5, -0.1], fL: [0.085, 0.155, 0.16, 0, 0], fR: [-0.080, -0.200, -0.05, 0, 0] }), [
  [2.45, 's', { re: [-0.055, 0.590, 0.270, 1] }],
  [2.75, 's', { tor: [0.24, 0, 0], head: [0.24, 0, 0], re: [-0.185, 0.640, 0.205, 1], li: [0.180, 0.620, 0.195, 1] }],
  [2.92, 's', { tor: [0.22, 0, 0], head: [0.26, 0, 0], re: [-0.200, 0.650, 0.195, 1], li: [0.195, 0.630, 0.185, 1] }],
  [3.30, 's', { tor: [0.16, 0, 0], head: [0.20, 0.05, 0.22], re: [-0.105, 0.545, 0.180, 1], li: [0.105, 0.540, 0.205, 1] }],
  [3.70, 's', { tor: [0.30, 0.06, 0], head: [0.30, 0.06, -0.08], re: [-0.010, 0.590, 0.285, 1], li: [0.075, 0.560, 0.250, 1] }],
], { ...FREI, loop: true, n: 40, nach: (q, t) => { const k = weich(t / 0.25) * weich((2.45 - t) / 0.3), a = t * 2 * PI / 0.70; q.re[0] += 0.062 * k * (1 - cos(a)) * 0.9; q.re[1] += 0.052 * k * sin(a); q.re[2] += 0.02 * k * cos(a); q.tor[1] += 0.03 * k * sin(a); q.head[1] += 0.03 * k * sin(a); }, p: p => { p.fR = [-0.075, 0.045, -0.215, 1.45, -0.05]; p.kR = [-0.12, -0.35, 1]; } });
// In der Burg: Haende auf dem Ruecken, wippt auf den Fuessen und mustert die Leute, als koennte jeden Moment einer umfallen
ruhe('rWund', 6, u => { const b = S(u * 3), n = weich(S(u + 0.05) * 1.6), w = max(0, -S(u + 0.02)) * max(0, S(u * 4)); return H({ pel: [0, -0.008 + 0.002 * b + 0.012 * w, -0.012 * n], pelR: [0.05 * n, 0.08 * S(u), 0], tor: [0.03 + 0.13 * n + 0.008 * b, 0.06 * S(u), 0], head: [0.08 * n, 0.40 * S(u + 0.04), 0.12 * n], re: [-0.026, 0.480, -0.135, 1], li: [0.030, 0.468, -0.128, 1], eL: [1, 0.1, -0.6], eR: [-1, 0.1, -0.6], fL: [0.070, 0.005, 0.30, 0.38 * w, 0], fR: [-0.070, 0.005, -0.30, 0.38 * w, 0], cape: [0.1, 0, 0.05] }); }, FREI);

// ---------- Feldscher B: Kraeuterkunde. Der Tiegel ist immer in Bewegung, wie sein Besitzer. x = [Neigung, Drehung, Rollen, Guss] ----------
const tiegel = (p, q) => { p.tr = { r: q.x.slice(0, 3), m: 1, gR: 0 }; if (q.x[3] > 0.02) p.x1 = { of: 'R', p: [0, 0.062, 0], r: [-q.x[0]], s: min(1, q.x[3]) }; }, KRAUT = { ohne: true, p: tiegel };
const kraut = (u = 0) => { const b = S(u); return H({ pel: [0.010 * b, -0.064 + 0.005 * C(u * 2), 0.0], pelR: [0.06, 0.22, 0.02 * b], tor: [0.15, 0.06, 0], head: [-0.08, -0.24, 0], re: [-0.150, 0.610 + 0.005 * C(u), 0.170, 1], li: [0.070, 0.670 + 0.005 * b, 0.265, 1], eL: [0.7, -1, 0], eR: [-1, -0.6, -0.3], fL: [0.100, -0.055, 0.45, 0, 0], fR: [-0.095, 0.095, -0.15, 0, 0], x: [0.10 + 0.05 * b, 0, 0.08 * C(u), 0] }); };
ruhe('gKraut', 1.8, kraut, KRAUT);
schwung('pKraut', 0.55, 0.11, kraut, [
  [0.11, 'x', { pel: [-0.020, -0.090, -0.034], pelR: [0.02, -0.26, 0.05], tor: [0.10, -0.24, 0.06], head: [0.10, 0.34, 0.06], re: [-0.235, 0.560, -0.010, 1], li: [0.040, 0.830, 0.225, 1], x: [-0.30, 0, 0.25, 0] }],
  [0.25, 's', { pel: [-0.030, -0.118, -0.050], pelR: [0.06, -0.30, 0.05], tor: [0.18, -0.26, 0.06], head: [0.12, 0.40, 0.06], re: [-0.230, 0.560, -0.020, 1], li: [0.040, 0.790, 0.205, 1], x: [-0.15, 0, 0.15, 0] }],
], KRAUT);
schwung('fKraut', 0.46, 0, kraut, [
  [0.08, 's', { pel: [0.010, -0.068, -0.046], pelR: [-0.04, 0.04, -0.05], tor: [0.0, -0.12, -0.10], head: [-0.20, 0.0, -0.18], re: [-0.215, 0.660, 0.120, 1], li: [0.140, 0.640, 0.200, 1], x: [-0.45, 0, -0.35, 0] }],
  [0.23, 's', { pel: [0.0, -0.092, -0.010], pelR: [0.12, 0.20, 0], tor: [0.28, 0.06, 0], head: [0.06, -0.20, 0.06], re: [-0.060, 0.590, 0.180, 1], li: [0.050, 0.590, 0.190, 1], x: [0.30, 0, 0.12, 0] }],
], KRAUT);
// Gruss: Er hebt den Tiegel wie einen Becher. Getrunken wird nicht, er kennt den Inhalt
schwung('sKraut', 1.80, 0, kraut, [
  [0.42, 's', { pel: [0, -0.012, 0], pelR: [-0.02, 0.06, 0], tor: [-0.05, 0.04, 0], head: [-0.16, -0.06, 0], re: [-0.120, 0.930, 0.150, 1], li: [0.040, 0.640, 0.125, 1], eR: [-1, -0.2, 0.2], eL: [1, -0.5, 0], x: [0.05, 0, 0, 0] }],
  [0.70, 's', { pel: [0, -0.012, 0], pelR: [-0.02, 0.06, 0], tor: [-0.05, 0.04, 0], head: [-0.16, -0.06, 0], re: [-0.120, 0.935, 0.150, 1], li: [0.040, 0.640, 0.125, 1], eR: [-1, -0.2, 0.2], eL: [1, -0.5, 0], x: [0.05, 0, 0.12, 0] }],
  [1.12, 's', { pel: [0, -0.026, -0.024], pelR: [0.12, 0.04, 0], tor: [0.24, 0, 0], head: [0.20, -0.02, 0], re: [-0.120, 0.640, 0.200, 1], li: [0.040, 0.640, 0.125, 1], eL: [1, -0.5, 0], x: [0.10, 0, 0, 0] }],
  [1.28, 's', { pel: [0, -0.026, -0.024], pelR: [0.12, 0.04, 0], tor: [0.24, 0, 0], head: [0.20, -0.02, 0], re: [-0.120, 0.640, 0.200, 1], li: [0.040, 0.640, 0.125, 1], eL: [1, -0.5, 0], x: [0.10, 0, 0, 0] }],
], { ...KRAUT, tritt: [['L', 0.10, 0.34, [0.065, 0.0, 0.24], 0.03], ['R', 0.20, 0.42, [-0.065, 0.010, -0.20], 0.03], ['R', 1.36, 1.56, [-0.095, 0.095, -0.15], 0.03], ['L', 1.48, 1.72, [0.100, -0.055, 0.45], 0.03]] });
// Der Tiegel geht herum: links ein Schluck, rechts ein Schluck, dazwischen einmal kraeftig schwenken
schwung('vKraut', 3.2, 0, kraut, [
  [0.50, 's', { pel: [0.022, -0.050, 0.030], pelR: [0.06, 0.44, -0.03], tor: [0.12, 0.34, -0.03], head: [0.06, 0.0, 0.10], re: [-0.060, 0.690, 0.280, 1], li: [0.110, 0.560, 0.200, 1], x: [0.60, 0.70, 0, 0] }],
  [0.74, 's', { pel: [0.024, -0.050, 0.034], pelR: [0.07, 0.46, -0.03], tor: [0.14, 0.36, -0.03], head: [0.10, 0.0, 0.12], re: [-0.060, 0.705, 0.285, 1], li: [0.110, 0.560, 0.205, 1], x: [1.85, 0.75, 0, 1] }],
  [1.00, 's', { pel: [0.022, -0.050, 0.032], pelR: [0.07, 0.44, -0.03], tor: [0.14, 0.34, -0.03], head: [0.10, 0.0, 0.10], re: [-0.060, 0.700, 0.280, 1], li: [0.110, 0.560, 0.205, 1], x: [1.80, 0.75, 0, 1] }],
  [1.24, 's', { pel: [0.006, -0.040, 0.010], pelR: [0.02, 0.10, 0], tor: [0.04, 0.02, 0], head: [-0.04, -0.06, 0], re: [-0.110, 0.700, 0.215, 1], li: [0.080, 0.600, 0.220, 1], x: [0.30, 0.2, -0.40, 0] }],
  [1.44, 's', { pel: [-0.004, -0.044, 0.006], pelR: [0.02, -0.04, 0], tor: [0.05, -0.04, 0], head: [-0.02, 0.0, 0], re: [-0.150, 0.690, 0.205, 1], li: [0.080, 0.600, 0.215, 1], x: [0.10, 0, 0.45, 0] }],
  [1.80, 's', { pel: [-0.024, -0.052, 0.028], pelR: [0.06, -0.40, 0.03], tor: [0.12, -0.24, 0.03], head: [0.06, 0.0, -0.10], re: [-0.150, 0.680, 0.250, 1], li: [0.060, 0.600, 0.220, 1], x: [0.60, -0.55, 0, 0] }],
  [2.04, 's', { pel: [-0.026, -0.052, 0.030], pelR: [0.07, -0.42, 0.03], tor: [0.14, -0.26, 0.03], head: [0.10, 0.0, -0.12], re: [-0.150, 0.695, 0.255, 1], li: [0.060, 0.600, 0.220, 1], x: [1.85, -0.60, 0, 1] }],
  [2.32, 's', { pel: [-0.024, -0.052, 0.028], pelR: [0.07, -0.40, 0.03], tor: [0.14, -0.24, 0.03], head: [0.10, 0.0, -0.10], re: [-0.150, 0.690, 0.250, 1], li: [0.060, 0.600, 0.220, 1], x: [1.80, -0.60, 0, 1] }],
  [2.66, 's', { pel: [-0.006, -0.050, 0.004], pelR: [0.03, 0.0, 0], tor: [0.08, 0.0, 0], head: [0.0, -0.06, 0], re: [-0.140, 0.640, 0.195, 1], li: [0.070, 0.640, 0.240, 1], x: [0.10, 0, 0.30, 0] }],
], { ...KRAUT, loop: true, n: 40 });
// In der Burg: schwenken, daran riechen, bereuen, zufrieden nicken
{ const da = (u = 0) => H({ pel: [0.012, -0.014, 0], pelR: [0, 0.06, -0.03], tor: [0.04, 0.02, 0.03], head: [0.10, -0.08, 0], re: [-0.105, 0.585, 0.190, 1], li: [0.160, 0.500, 0.080, 1], eL: [1, -0.2, -0.6], eR: [-0.9, -0.9, -0.2], fL: [0.075, 0.010, 0.28, 0, 0], fR: [-0.080, 0.035, -0.32, 0, 0], x: [0.05, 0, 0, 0] });
schwung('rKraut', 6.0, 0, da, [
  [1.90, 's', {}],
  [2.45, 's', { head: [0.14, -0.04, 0], tor: [0.07, 0, 0], re: [-0.030, 0.745, 0.170, 1], x: [-0.12, 0, 0, 0], eR: [-1, -0.7, 0] }], [2.75, 's', { head: [0.18, -0.04, 0], tor: [0.08, 0, 0], re: [-0.028, 0.752, 0.165, 1], x: [-0.15, 0, 0, 0], eR: [-1, -0.7, 0] }],
  [2.98, 's', { pel: [0.012, -0.012, -0.018], tor: [-0.10, 0.06, 0], head: [-0.26, 0.50, -0.10], re: [-0.150, 0.640, 0.240, 1], x: [0.15, 0, 0, 0], eR: [-1, -0.7, 0] }],
  [3.20, 's', { pel: [0.012, -0.012, -0.018], tor: [-0.09, 0.04, 0], head: [-0.22, 0.20, 0.06], re: [-0.150, 0.640, 0.240, 1], x: [0.15, 0, 0, 0], eR: [-1, -0.7, 0] }], [3.40, 's', { pel: [0.012, -0.012, -0.018], tor: [-0.08, 0.05, 0], head: [-0.22, 0.46, -0.06], re: [-0.150, 0.640, 0.240, 1], x: [0.15, 0, 0, 0], eR: [-1, -0.7, 0] }],
  [4.05, 's', { tor: [0.02, 0.02, 0], head: [-0.02, -0.06, 0] }], [4.40, 's', { head: [0.24, -0.06, 0] }], [4.70, 's', { head: [0.04, -0.06, 0] }], [5.0, 's', { head: [0.20, -0.06, 0] }],
], { ...KRAUT, loop: true, n: 40, nach: (q, t) => { const k = weich(t / 0.4) * weich((1.9 - t) / 0.4), a = t * 2 * PI / 0.63; q.re[0] += 0.016 * k * cos(a); q.re[2] += 0.016 * k * sin(a); q.x[0] += 0.22 * k * sin(a); q.x[2] -= 0.22 * k * cos(a); } }); }

// ---------- Hellebardier: langer Schaft mit Blatt, Spitze und Reißhaken ----------
const HELLE = [-0.62, 1.14];
// Rossreißer: tief verankert, die Hellebarde schräg nach vorn gegen Reiter gerichtet
const rossreisser = (u = 0) => { const b = S(u); return H({ pel: [0.004 * b, -0.072 + 0.003 * b, -0.012], pelR: [0.10, -0.44, 0], tor: [0.16 + 0.008 * b, -0.14, 0], head: [-0.14, 0.56, 0], W: [-0.075, 0.565 + 0.003 * b, 0.175], D: [0.05, 0.54 + 0.01 * b, 0.84], E: [0, 0.84, -0.54], g: [-0.14, 0.18], eL: [0.85, -0.9, -0.1], eR: [-1, -0.35, -0.5], fL: [0.105, 0.145, 0.14, 0, 0], fR: [-0.120, -0.125, -0.78, 0, 0], s: HELLE }); };
ruhe('gRossreisser', 2.4, rossreisser);
// Reißhieb: erst hochstechen gegen Ross/Reiter, dann mit dem Haken kraftvoll nach unten reißen
schwung('hRossreisser', 1.25, 0.44, rossreisser, [
  [0.22, 's', { pel: [-0.010, -0.095, -0.055], pelR: [0.08, -0.60, 0], tor: [0.10, -0.24, 0], head: [-0.10, 0.78, 0], W: [-0.095, 0.540, 0.045], D: [0.06, 0.58, 0.81], E: [0, 0.81, -0.58], g: [-0.14, 0.18] }],
  [0.44, 'x', { pel: [0.008, -0.055, 0.090], pelR: [0.06, -0.22, 0], tor: [0.08, 0.02, 0], head: [-0.16, 0.18, 0], M: [-0.055, 0.720, 0.340], D: [0.04, 0.72, 0.69], E: [0, 0.69, -0.72], g: [-0.18, 0.16] }, 1.4],
  [0.64, 'x', { pel: [0.010, -0.145, 0.040], pelR: [0.22, -0.32, 0], tor: [0.34, -0.08, 0], head: [-0.28, 0.36, 0], M: [-0.060, 0.510, 0.210], D: [0.02, 0.24, 0.97], E: [0, 0.97, -0.24], g: [-0.08, 0.22] }, 1.2],
  [0.88, 's', { pel: [0.004, -0.095, 0.005], pelR: [0.12, -0.44, 0], tor: [0.18, -0.14, 0], head: [-0.16, 0.54, 0], W: [-0.075, 0.555, 0.165], D: [0.05, 0.50, 0.86], E: [0, 0.86, -0.50], g: [-0.14, 0.18] }],
], { tritt: [['L', 0.22, 0.43, [0.105, 0.245, 0.10], 0.045], ['L', 0.76, 1.08, [0.105, 0.145, 0.14], 0.04]] });
// Abwehr: den langen Schaft quer vor die Brust gegen den Anritt
schwung('pRossreisser', 0.56, 0.12, rossreisser, [
  [0.12, 'x', { pel: [0, -0.085, 0.018], pelR: [0.06, -0.24, 0], tor: [0.08, 0.0, 0], head: [-0.02, 0.24, 0], W: [-0.130, 0.770, 0.215], D: [-0.90, 0.42, 0.06], E: [0, 0.12, 0.99], g: [0.14, -0.16], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
  [0.24, 's', { pel: [0.004, -0.115, -0.024], pelR: [0.10, -0.28, 0], tor: [0.16, -0.04, 0.02], head: [0.02, 0.30, 0], W: [-0.132, 0.735, 0.195], D: [-0.90, 0.40, 0.05], E: [0, 0.12, 0.99], g: [0.14, -0.16], eL: [1, -0.5, 0.2], eR: [-1, -0.5, 0.2] }],
]);
schwung('fRossreisser', 0.46, 0, rossreisser, [
  [0.09, 's', { pel: [0.008, -0.085, -0.048], pelR: [-0.02, -0.56, -0.03], tor: [0.02, -0.26, -0.08], head: [-0.18, 0.48, -0.16], W: [-0.095, 0.560, 0.140], D: [-0.08, 0.68, 0.72], E: [0, 0.72, -0.68] }],
  [0.24, 's', { pel: [0.004, -0.092, -0.020], pelR: [0.10, -0.44, 0], tor: [0.22, -0.14, 0.02], head: [-0.06, 0.56, 0.04], W: [-0.075, 0.555, 0.168], D: [0.04, 0.54, 0.84], E: [0, 0.84, -0.54] }],
]);
// Meisterstück: tiefer Fallhieb mit langem Zug aus der Hüfte
schwung('mRossreisser', 1.40, 0.52, rossreisser, [
  [0.24, 's', { pel: [-0.014, -0.042, -0.060], pelR: [-0.04, -0.52, 0.03], tor: [-0.18, -0.24, 0], head: [0.14, 0.68, 0], W: [-0.040, 0.920, 0.080], D: [-0.04, 0.64, -0.76], E: [0, 0.76, 0.64], g: [0.04, -0.18] }],
  [0.52, 'x', { pel: [0.008, -0.168, 0.095], pelR: [0.28, -0.10, 0], tor: [0.44, 0.04, 0], head: [-0.38, 0.08, 0], M: [-0.015, 0.440, 0.365], D: [0, -0.22, 0.97], E: [0, -0.97, -0.22], g: [-0.14, -0.22] }, 1.4],
  [0.72, 's', { pel: [0.008, -0.158, 0.075], pelR: [0.26, -0.14, 0], tor: [0.40, 0.0, 0], head: [-0.34, 0.14, 0], M: [-0.020, 0.470, 0.320], D: [0.02, 0.04, 1], E: [0, 0.99, -0.04], g: [-0.12, -0.20] }],
  [1.04, 's', { pel: [0.004, -0.095, 0.010], pelR: [0.12, -0.40, 0], tor: [0.18, -0.12, 0], head: [-0.14, 0.50, 0], W: [-0.070, 0.560, 0.175], D: [0.05, 0.52, 0.85], E: [0, 0.85, -0.52], g: [-0.14, 0.18] }],
], { tritt: [['L', 0.30, 0.50, [0.110, 0.255, 0.12], 0.055], ['L', 0.90, 1.24, [0.105, 0.145, 0.14], 0.045]] });

export const FECHT = {
  axeman: { guard: 'gAxt', smash: 'axeImpact', parry: 'pAxt', flinch: 'fAxt', salute: 'sAxt' },
  halberdier: { guard: 'gZimmer', parry: 'pZimmer', flinch: 'fZimmer', salute: 'sAxt' },
  monk: { guard: 'gStab', parry: 'pStab', flinch: 'fStab', salute: 'sStab' },
  sapper: { guard: 'gHacke', parry: 'pHacke', flinch: 'fHacke', salute: 'sHacke' },
  banner: { guard: 'gFahne', parry: 'pFahne', flinch: 'fFahne', salute: 'sFahne' },
  medic: { guard: 'gFeld', parry: 'pFeld', flinch: 'fFeld', salute: 'sFeld' },
};
export const STILE = {
  axeman: [{ guard: 'gZimmer', idle: 'rZimmer', hew: 'hZimmer', hew2: 'iZimmer', parry: 'pZimmer', feat: 'mZimmer', flinch: 'fZimmer' }, { guard: 'gBaer', idle: 'rBaer', hew: 'hBaer', hew2: 'iBaer', parry: 'pBaer', feat: 'mBaer', flinch: 'fBaer' }],
  halberdier: [
    { guard: 'gZimmer', idle: 'rZimmer', hew: 'hZimmer', hew2: 'iZimmer', parry: 'pZimmer', feat: 'mZimmer', flinch: 'fZimmer' },
    { guard: 'gRossreisser', hew: 'hRossreisser', hew2: 'stabPk', parry: 'pRossreisser', feat: 'mRossreisser', flinch: 'fRossreisser' },
  ],
  monk: [{ guard: 'gStille', idle: 'rStille', hew: 'hStille', hew2: 'iStille', parry: 'pStille', feat: 'mStille', flinch: 'fStille' }, { guard: 'gRad', idle: 'rRad', hew: 'hRad', hew2: 'iRad', parry: 'pRad', feat: 'mRad', flinch: 'fRad' }],
  banner: [{ guard: 'gSturm', idle: 'rSturm', hew: 'hSturm', hew2: 'iSturm', parry: 'pSturm', feat: 'mSturm', flinch: 'fSturm', salute: 'sSturm' }, { guard: 'gSchirm', idle: 'rSchirm', hew: 'hSchirm', hew2: 'iSchirm', parry: 'pSchirm', feat: 'mSchirm', flinch: 'fSchirm', salute: 'sSchirm' }],
  medic: [{ guard: 'gWund', idle: 'rWund', parry: 'pWund', flinch: 'fWund', bless: 'vWund' }, { guard: 'gKraut', idle: 'rKraut', parry: 'pKraut', flinch: 'fKraut', salute: 'sKraut', bless: 'vKraut', props: { guard: ['flask'], idle: ['flask'], parry: ['flask'], flinch: ['flask'], salute: ['flask'], bless: ['flask'] } }],
};
