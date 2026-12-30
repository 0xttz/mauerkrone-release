// Rangabzeichen: was man einer Truppe ansieht, bevor man sie anklickt. Eigene kleine Geometrien am selben Knochengeruest, gezeichnet mit denselben Bildzeilen wie die Figur.
//   Erprobt   schmales helles Tuchband mit dunkler Kante am linken Oberarm, seitlich geknotet
//   Veteran   dazu Schulterknoten mit Eisenspange, Fangschnur ueber der Brust und eine Feder an Hut, Helm oder Gugel (weisse Schwungfeder, dunkle Spitze)
//   Meister   kurzer Schulterumhang in Herrschaftsfarbe mit breiter Goldkante und goldenem Achselstueck, Goldreif am Kopf und ein voller weisser Federbusch
// Die Herrschaftsfarbe bleibt, was sie war: Zeichen sind nur Leinenweiss, Eisen und Gold, das Meistertuch traegt die Farbe seines Herrn.
// Wer keinen Helm hat, bekommt sein eigenes: Moench Stola, Kreuz und Kaeppchen, Heilkundige Kamille am Tuch, Baerenmann goldene Zaehne am Fell, geschlossene Helme Zimier und Wulst.
//   RANG[figur] = [Schluessel 1, 2, 3]      ABZEICHEN[schluessel] = { make(mesher), still }      still = wirft keinen Schatten. Gleiche Teile haben denselben Schluessel.
import { lin, LAY, TAU } from './mesh.js';
import { B } from './rig.js';
import { cl, me, TEAM, vec, onHead } from './body.js';

const PI = Math.PI, { sin, cos, min, max, hypot, atan2 } = Math, kl = v => max(0, min(1, v));
const LEIN = cl('#f3ecd8'), KANTE = cl('#4a3226'), DUNKEL = cl('#33261f'), WEISS = cl('#fffbf2'), GRAU = cl('#e2dbcb');
const EISEN = me('#747a85'), GOLD = me('#f2bb3c'), GOLDT = cl('#e3a92f'), TUCH = TEAM({ c: lin('#d8d2c6') }), BEIN = cl('#efe3c2'), GRUEN = cl('#5d8a3e');
// Die Masse unten gelten fuer den alten Koerper (Schulter 0,127 | 0,680, Kopfgelenk 0,735). Auf den heutigen zieht sie umrechnen.js beim Netzbau, wie Kleidung und Helme
const OBEN = f => f, KOPF = f => f;
const RH = { n: 8, a0: PI / 8, a1: PI / 8 + TAU };
const an = (o, w) => ({ ...o, b2: B.UAL, w, skin: () => [B.TOR, B.UAL, w] }); // am Rumpf, zum Teil vom linken Arm mitgenommen

// ---------- Bausteine ----------
// Schnur: Schlauch entlang P = [[x, y, z, r, rz?], …], weiche Normalen, spitzes Ende, wo r = 0
function schlauch(m, P, o, n = 5) {
  const N = P.length, V = P.map(p => vec(p[0], p[1], p[2])), R = []; let q = vec(1, 0, 0);
  for (let i = 0; i < N; i++) { const t = V[min(N - 1, i + 1)].clone().sub(V[max(0, i - 1)]).normalize(), a = q.clone().addScaledVector(t, -q.dot(t)); if (a.lengthSq() < 1e-6) a.set(0, 0, 1).addScaledVector(t, -t.z); a.normalize(); q = a; const b = t.clone().cross(a), r = P[i][3], s = P[i][4] ?? r; R.push(Array.from({ length: n + 1 }, (_, j) => { const w = j / n * TAU, d = a.clone().multiplyScalar(cos(w) * r).addScaledVector(b, sin(w) * s); return [V[i].clone().add(d), (r > 1e-4 ? d.normalize() : t).clone(), [j / n * 0.25, i * 0.05]]; })); }
  const f = (a, b, c, k) => m.tri(a[0], b[0], c[0], a[2], b[2], c[2], k, a[1], b[1], c[1]);
  for (let i = 0; i < N - 1; i++) { const k = typeof o === 'function' ? o(i) : o; for (let j = 0; j < n; j++) { const a = R[i][j], b = R[i][j + 1], c = R[i + 1][j + 1], d = R[i + 1][j]; if (P[i][3] > 1e-4) f(a, b, c, k); if (P[i + 1][3] > 1e-4) f(a, c, d, k); } }
}
// Feder: Kiel entlang K = [[y, z, halbe Breite], …] (steigt in y, faellt nach -z), zwei Fahnen im Winkel, die Aeste laufen schraeg zur Spitze. farbe(i, seite) → Stoff
function fahne(m, K, farbe, sway, sch = 0.010) {
  const N = K.length, Q = K.map(([y, z, w], i) => { const a = K[max(0, i - 1)], b = K[min(N - 1, i + 1)], ty = b[0] - a[0], tz = b[1] - a[1], l = hypot(ty, tz) || 1; return e => vec(e * w * 0.90, y + tz / l * w * 0.42 + ty / l * sch, z - ty / l * w * 0.42 + tz / l * sch); });
  for (const e of [-1, 1]) for (let i = 0; i < N - 1; i++) { const s = { ...farbe(i, e), sway: sway * (i + 0.5) / N }, a = vec(0, K[i][0], K[i][1]), d = vec(0, K[i + 1][0], K[i + 1][1]), b = Q[i](e), c = Q[i + 1](e); m.quad(a, b, c, d, s); m.quad(d, c, b, a, s); }
}
const matt = (o, k) => ({ ...o, c: o.c.map(v => v * k) });
// Schwungfeder des Veteranen: hell mit dunkler Spitze
const feder = (m, L, w, o = {}) => fahne(m, [[0, 0, 0.1], [0.16, -0.01, 0.75], [0.45, -0.08, 1], [0.74, -0.24, 0.88], [0.96, -0.45, 0.06]].map(([y, z, k]) => [y * L, z * L, k * w]), (i, e) => matt(i === 3 ? o.spitze || DUNKEL : LEIN, e > 0 ? 1 : 0.84), 0.10);
// Straussenfeder des Meisters: breit, gebauscht, die Spitze rollt nach hinten ueber
const busch = (m, L, w, knapp) => fahne(m, [[0, 0, 0.18], [0.22, -0.02, 0.66], [0.47, -0.09, 1.02], [0.71, -0.23, 0.96], [0.87, -0.45, 1.00], [0.87, -0.68, 0.74], [0.74, -0.82, 0.12]].filter((_, i) => !knapp || i !== 1).map(([y, z, k]) => [y * L, z * L, k * w]), (i, e) => matt(i % 2 ? WEISS : GRAU, e > 0 ? 1 : 0.92), 0.13, 0.016);
// Tuch als Netz: ort(u, v) → Punkt, weiche Normalen, stoff(i, j) je Feld, innen(j) = Rueckseite, gewicht(punkt) = Anteil des linken Arms
function netz(m, U, V, ort, stoff, innen, gewicht) {
  const P = V.map(v => U.map(u => ort(u, v))), n = U.length, k = V.length, N = P.map((R, j) => R.map((p, i) => vec(0, 0, 0).crossVectors(P[min(k - 1, j + 1)][i].clone().sub(P[max(0, j - 1)][i]), R[min(n - 1, i + 1)].clone().sub(R[max(0, i - 1)])).normalize())), T = (j, i) => [U[i] * 0.3, V[j] * 0.15];
  for (let j = 0; j < k - 1; j++) for (let i = 0; i < n - 1; i++) { const o = { ...stoff(i, j), b2: B.UAL, w: (q, l) => gewicht(l) }, d = { ...o, ao: 0.6 }, q = [[j, i], [j + 1, i], [j + 1, i + 1], [j, i + 1]]; for (const [a, b, c] of [[0, 1, 2], [0, 2, 3]]) { const t = [q[a], q[b], q[c]], p = t.map(([y, x]) => P[y][x]), g = t.map(([y, x]) => N[y][x]), z = t.map(([y, x]) => T(y, x)); m.tri(p[0], p[1], p[2], z[0], z[1], z[2], o, g[0], g[1], g[2]); if (innen(j)) { const h = p.map((e, x) => e.clone().addScaledVector(g[x], -0.005)); m.tri(h[0], h[2], h[1], z[0], z[2], z[1], d, g[0].clone().negate(), g[2].clone().negate(), g[1].clone().negate()); } } }
}

// ---------- Erprobt ----------
// Tuchband: x Armmitte, r Halbmesser, y Mitte, h halbe Hoehe. farbig = die Herrschaftsfarbe bleibt in der Mitte stehen, nur die Kanten sind hell
const binde = s => m => m.on(B.UAL, OBEN(m => {
  const { x = 0.127, r = 0.0435, y = 0.598, h = 0.0165, rand = 0.004 } = s, R = [[y - h - rand, r - 0.001], [y - h + 0.001, r + 0.0030], [y + h - 0.001, r + 0.0045], [y + h + rand, r + 0.0015]];
  m.loft(R.map(([a, q]) => [a, q, q * 1.04, x, 0]), { ...LEIN, n: 7, crease: 0.5, paint: i => s.farbig ? (i === 1 ? TEAM() : LEIN) : i === 1 ? null : KANTE });
  const X = x + r + 0.002; m.ball(X + 0.002, y, 0.010, 0.0075, 0.0135, 0.0115, { ...LEIN, n: 5, nv: 3 });
  for (const [z, l, a] of [[-0.004, 0.046, -0.007], [0.022, 0.038, 0.010]]) { const q = [vec(X + 0.003, y + 0.004, 0.006), vec(X + 0.003, y + 0.002, 0.016), vec(X + 0.007, y - l, z + a + 0.009), vec(X + 0.007, y - l + 0.006, z + a - 0.008)], o = { ...LEIN, sway: (p, l2) => l2.y < y - 0.02 ? 0.10 : 0 }; m.quad(q[3], q[2], q[1], q[0], o); m.quad(q[0], q[1], q[2], q[3], o); }
}), true);

// ---------- Veteran ----------
// Punkt knapp vor Brust oder Kragen: Winkel w in Grad (0 = links, 90 = vorn), Hoehe y
const PROFIL = [[0.500, 0.098, 0.082, 0], [0.565, 0.104, 0.088, 0], [0.636, 0.124, 0.096, 0], [0.640, 0.158, 0.112, 1], [0.692, 0.142, 0.096, 1], [0.728, 0.082, 0.062, 0], [0.752, 0.052, 0.050, 0]];
const brust = (s, w, y, d = 0.008) => { const P = PROFIL.filter(p => s.kr || p[0] !== 0.640), k = p => (p[3] ? s.kr || 0.93 : 1); let i = 0; while (i < P.length - 2 && y > P[i + 1][0]) i++; const a = P[i], b = P[i + 1], t = kl((y - a[0]) / (b[0] - a[0])), W = w * PI / 180; return [cos(W) * (a[1] * k(a) + (b[1] * k(b) - a[1] * k(a)) * t + d), y, sin(W) * (a[2] * k(a) + (b[2] * k(b) - a[2] * k(a)) * t + d)]; };
// Schnur oder Kette ueber der Brust: L = [[Winkel, Hoehe], …]
const schnur = (m, s, L, r, o, w = 0) => schlauch(m, L.map(([a, y]) => [...brust(s, a, y), r]), () => ({ ...o, b2: B.UAL, w: typeof w === 'function' ? (q, l) => w(l) : w }), 3);
// Sitz des Knotens: auf der Schulterplatte (haengt am Arm) oder auf Kragen und blossem Arm
const sitz = s => s.platte ? { p: [0.150 + s.platte * 0.68, 0.694 + 0.054 * 0.74, 0.004], a: 0.76, w: 1 } : { p: [0.133 * (0.5 + 0.5 * (s.kr || 1)), s.kr ? 0.7135 : 0.709, 0.006], a: s.kr ? 0.60 : 0.72, w: s.kr ? 0.42 : 0.75 };
// Rosette aus Tuch mit Metallspange, y zeigt aus der Schulter heraus
const rosette = (m, w, r, metall, tuch, rand) => {
  m.loft([[-0.004, r * 0.9], [0.004, r], [0.011, r * 0.5]], { ...an(tuch, w), n: 10, crease: 0.4, wave: a => 1 + 0.13 * cos(a * 5), paint: i => i ? null : an(rand, w) });
  m.loft([[0.006, r * 0.64], [0.014, r * 0.60], [0.022, 0]], { ...an(metall, w), n: 6, crease: 0.7 });
};
const knoten = s => m => m.on(B.TOR, OBEN(m => {
  const { p, a, w } = sitz(s), r = 0.034; m.push(); m.move(p[0], p[1], p[2]); m.rotZ(-a); rosette(m, w, r, EISEN, LEIN, KANTE); m.pop();
  // Fangschnur in zwei Boegen zur Brust
  const am = q => w * kl((q.x - 0.070) / 0.050); schnur(m, s, [[24, 0.708], [44, 0.680], [64, 0.664], [86, 0.668], [102, 0.704]], 0.0060, EISEN, am);
}), true);

// ---------- Meister ----------
// Schulterumhang ueber der linken Schulter: Kragenansatz, Tuch, breite Goldkante. Aussen geht er mit dem Arm, am Hals bleibt er am Rumpf
const umhang = s => m => m.on(B.TOR, OBEN(m => {
  const k = s.kr || 0.9, p = s.platte || 0, ax = max((s.x || 0.127) + (s.r || 0.0435) + 0.018, k * 0.158 + 0.012, p ? 0.150 + p * 1.02 + 0.014 : 0), az = p ? 0.130 : max(0.112 * k + (k > 1.1 ? 0.024 : 0.012), 0.108), h = p ? 0.030 : 0, hem = s.saum || 0.582, D = PI / 180;
  // Zeilen: Hoehe, Halbmesser, vorderer und hinterer Rand in Grad. Der Rand schwingt von der Schliesse zur Seite zurueck
  const Z = [[hem, ax * 1.06, az * 1.06, 50, -66], [hem + 0.028, ax * 1.04, az * 1.04, 58, -72], [0.662 + h * 0.5, ax, az, 71, -82], [0.699 + h, ax * 0.91, az * 0.95, 77, -87], [0.730 + h * 0.6, max(0.106, ax * 0.60), 0.078, 80, -90], [0.753, 0.059, 0.057, 82, -92]];
  const spalten = [0, 0.065, 0.21, 0.36, 0.51, 0.66, 0.81, 0.935, 1];
  netz(m, spalten, [0, 1, 2, 3, 4, 5], (u, v) => { const [y, a, b, vorn, hint] = Z[v], w = (hint + (vorn - hint) * u) * D, f = 1 + (v < 3 ? 0.032 - v * 0.010 : 0) * sin(u * 25); return vec(cos(w) * a * f, y - (v ? 0 : 0.012 * sin(u * PI)), sin(w) * b * f - 0.004); },
    (i, j) => j === 0 || j === 4 || i === 0 || i === 7 ? GOLDT : TUCH, j => j < 2, q => kl((q.x - 0.092) / 0.052) * kl((0.753 + h - q.y) / 0.050) * (1 - (p ? 0.2 : 0.65) * kl((-0.035 - q.z) / 0.050))); // hinten bleibt er am Ruecken, sonst zieht ihn der vorgestreckte Arm vom Kragen
  // goldenes Achselstueck mit Buckel, Schliesse auf der Brust, Kette zur rechten Schulter
  const t = sitz(s), P = p ? [t.p[0] + 0.006, t.p[1] + 0.014, 0] : [ax * 0.775, 0.725, 0]; m.push(); m.move(P[0], P[1], P[2]); m.rotZ(-(p ? 0.70 : 0.62)); m.loft([[-0.008, 0.046, 0.050], [0.005, 0.045, 0.049], [0.012, 0.024, 0.027], [0.022, 0, 0]], { ...an(GOLD, p ? 1 : 0.55), n: 8, crease: 0.5 }); m.pop();
  if (s.schliesse !== 0) { const v = brust(s, 66, 0.692, 0.012); m.push(); m.move(v[0], v[1], v[2]); m.rotY(0.35); m.rotX(PI / 2 - 0.45); m.loft([[-0.004, 0.021], [0.005, 0.019], [0.010, 0]], { ...GOLD, n: 6, crease: 0.6 }); m.pop(); }
  if (s.kette !== 0) schnur(m, s, [[68, 0.686], [88, 0.660], [112, 0.662], [140, 0.700]], 0.0068, GOLD);
}), true);
// Goldreif: R = Ringe [y, rx, rz, z]. Steine und Zacken nach Bedarf
const reif = (m, y, h, a, b, z = -0.005, o = {}) => m.loft([[y, a, b, 0, z], [y + h * 0.5, a + 0.003, b + 0.003, 0, z], [y + h, a + (o.zu ?? -0.004), b + (o.zu ?? -0.004), 0, z]], { ...GOLD, ...RH, crease: 0.4, ...o });
const raute = (m, y, z, w = 0.017, h = 0.021, o = TEAM()) => { const q = [vec(-w, y, z - 0.003), vec(0, y - h, z - 0.002), vec(w, y, z - 0.003), vec(0, y + h, z - 0.002)], t = vec(0, y, z + 0.006); for (let i = 0; i < 4; i++) m.tri3(q[i], q[(i + 1) % 4], t, i < 2 ? o : { ...o, c: o.c.map(v => v * 0.9) }); };
// Feder oder Busch an einer Stelle: Ort, Neigung nach hinten, nach aussen, Drehung
const steck = (m, p, back, out, dreh, fn) => { m.push(); m.move(p[0], p[1], p[2]); m.rotZ(-out); m.rotX(-back); if (dreh) m.rotY(dreh); fn(m); m.pop(); };
const spange = (m, p, metall, r = 0.013) => { m.push(); m.move(p[0], p[1], p[2]); m.rotZ(-PI / 2 + 0.15); m.loft([[-0.006, r * 1.15], [0.004, r], [0.009, 0]], { ...metall, n: 6, crease: 0.6 }); m.pop(); };

// ---------- Kopf: je Figur zwei Fassungen, [Veteran, Meister]. hut = im Bezug des schraeg sitzenden Hutes gebaut ----------
const kopf = fn => m => m.on(B.HEAD, KOPF(fn), true), hut = tilt => fn => m => onHead(m, tilt, fn);
// ueblicher Satz: Feder links, Meister Reif mit Stein und Busch. S = Steckplatz, L Laenge
const satz = (rahmen, S, ring, o = {}) => [
  rahmen(m => { spange(m, S, EISEN); steck(m, S, o.back ?? 0.42, o.out ?? 0.30, 0.35, m => feder(m, o.L || 0.170, o.w || 0.030, o.f)); }),
  rahmen(m => { ring(m); spange(m, [S[0] + 0.004, S[1], S[2]], GOLD, 0.016); steck(m, S, o.back3 ?? 0.10, o.out3 ?? 0.20, -0.60, m => busch(m, o.L3 || 0.215, o.r3 || 0.042)); }),
];
const FELT = [-0.12, 0.06], KETTLE = [-0.06, 0], gugel = o => satz(kopf, [0.100, 0.892, 0.004], m => { reif(m, 0.884, 0.026, 0.1030, 0.1120, -0.012, { zu: -0.010 }); raute(m, 0.898, 0.1040); }, o);
const eisenhut = satz(hut(KETTLE), [0.104, 0.018, -0.006], m => reif(m, 0.006, 0.026, 0.1085, 0.1125, 0, { n: 10, a0: 0, a1: TAU, zu: -0.006 })), nasal = satz(kopf, [0.098, 0.892, -0.010], m => { reif(m, 0.876, 0.026, 0.1005, 0.1055, -0.005, { zu: -0.006 }); raute(m, 0.890, 0.1040); });
const stirn = o => satz(kopf, [0.099, 0.906, -0.018], m => { reif(m, 0.889, 0.028, 0.1025, 0.1070, -0.005, { zu: -0.005 }); raute(m, 0.903, 0.1080); }, o);
const kamille = (m, x, y, z, r, mitte = GOLDT) => { m.push(); m.move(x, y, z); m.rotZ(-PI / 2 + 0.35); m.rotY(x * 40); m.loft([[0, r], [0.004, r * 0.35]], { ...LEIN, n: 10, wave: a => 1 + 0.26 * cos(a * 5) }); m.loft([[0.002, r * 0.42], [0.010, 0]], { ...mitte, n: 5, crease: 1.5 }); m.pop(); };
const zweig = (m, x, y, z, a, l) => { m.push(); m.move(x, y, z); m.rotZ(-0.35); m.rotX(a); m.poly([[0, 0, 0], [0.017, l * 0.5, 0.002], [0, l, 0], [-0.017, l * 0.5, 0.002]], GRUEN); m.pop(); };

const HAUPT = {
  militia: satz(hut(FELT), [0.099, 0.016, -0.014], m => reif(m, 0.006, 0.026, 0.1045, 0.1045, 0, { n: 9, a0: 0, a1: TAU, zu: -0.004 })),
  archer: gugel({ L: 0.180 }), ranger: gugel({ L: 0.215, w: 0.024 }), climber: gugel({ L: 0.140, back: 0.80, L3: 0.155, r3: 0.034, back3: 0.45 }),
  xbowman: eisenhut, pikeman: eisenhut, halberdier: eisenhut, pavisier: eisenhut, spearman: nasal, maceman: nasal, banner: nasal, lightcav: nasal,
  javelin: stirn({ L: 0.175, back: 0.55 }), firebug: stirn({ L: 0.165, f: { spitze: cl('#c4551f') } }),
  // geschlossener Topfhelm: Veteran kurzer Busch oben, Meister Wulst in Gold und Tuch mit hohem Zimier
  swordsman: [
    kopf(m => { m.loft([[0.958, 0.024, 0.024, 0, -0.012], [0.974, 0.020, 0.020, 0, -0.012], [0.980, 0.010, 0.010, 0, -0.012]], { ...EISEN, n: 6 }); for (const [o, d, L] of [[0.30, 0.4, 0.150], [-0.30, -0.4, 0.150]]) steck(m, [0, 0.968, -0.012], 0.30, o, d, m => feder(m, L, 0.028)); }),
    kopf(m => { m.loft([[0.944, 0.0885, 0.0945, 0, -0.002], [0.957, 0.0985, 0.1045, 0, -0.002], [0.969, 0.0780, 0.0830, 0, -0.002]], { n: 10, a0: PI / 10, a1: PI / 10 + TAU, crease: 1.5, paint: (i, j) => (j % 2 ? TEAM() : GOLDT) }); m.loft([[0.962, 0.026, 0.026, 0, -0.012], [0.985, 0.021, 0.021, 0, -0.012]], { ...GOLD, n: 6 }); steck(m, [0, 0.975, -0.012], -0.04, 0.06, -0.75, m => busch(m, 0.250, 0.048)); }),
  ],
  // Ritter: sein Helmbusch in Herrschaftsfarbe bleibt stehen und bekommt beim Meister einen Goldring, die Feder sitzt an der linken Helmseite
  knight: satz(kopf, [0.093, 0.905, -0.012], m => { reif(m, 0.900, 0.026, 0.0975, 0.1055, 0, { zu: -0.012 }); m.loft([[0.966, 0.031, 0.031, 0, -0.012], [0.988, 0.034, 0.034, 0, -0.017]], { ...GOLD, n: 6, crease: 0.5 }); }, { L: 0.185 }),
  // Baerenhaube: Feder hinter dem Ohr, Meister goldene Reisszaehne und Reif, der unter der Schnauze offen bleibt
  axeman: [
    kopf(m => { const S = [0.096, 0.936, -0.030]; spange(m, S, EISEN); steck(m, S, 0.55, 0.42, 0.35, m => feder(m, 0.180, 0.030)); }),
    kopf(m => { m.loft([[0.898, 0.1125, 0.1205, 0, -0.008], [0.912, 0.1155, 0.1235, 0, -0.008], [0.926, 0.1020, 0.1110, 0, -0.009]], { ...GOLD, n: 8, a0: PI / 2 + 0.36, a1: PI / 2 - 0.36 + TAU, crease: 0.4 }); for (const x of [-0.046, -0.026, 0.026, 0.046]) { const z = 0.104 - x * x * 7, l = Math.abs(x) < 0.03 ? 0.034 : 0.026; m.loft([[0.902 - l, 0, 0, x, z + 0.004], [0.902, 0.0075, 0.006, x, z]], { ...GOLD, n: 3 }); } const S = [0.098, 0.930, -0.030]; spange(m, S, GOLD, 0.016); steck(m, S, 0.12, 0.36, -0.60, m => busch(m, 0.215, 0.042)); }),
  ],
  // Heilkundige: Kamille am Kopftuch, Meister ein Kranz mit goldenem Reif
  medic: [
    kopf(m => { for (const [a, l] of [[0.75, 0.070], [-0.95, 0.080], [-0.15, 0.078]]) zweig(m, 0.098, 0.885, -0.004, a, l); kamille(m, 0.104, 0.900, 0.022, 0.030); kamille(m, 0.106, 0.876, -0.016, 0.025); kamille(m, 0.094, 0.924, -0.018, 0.024); }),
    kopf(m => { reif(m, 0.882, 0.022, 0.1025, 0.1075, -0.005, { zu: -0.006 }); for (let i = 0; i < 5; i++) { const a = PI / 2 + (i - 2) * 0.60; m.push(); m.move(cos(a) * 0.106, 0.899, sin(a) * 0.111 - 0.005); m.rotY(PI / 2 - a); m.rotX(PI / 2 - 0.30); m.loft([[0, i % 2 ? 0.023 : 0.027], [0.005, 0.006]], { ...LEIN, n: 7, wave: q => 1 + 0.26 * cos(q * 4) }); m.loft([[0.003, 0.0115], [0.011, 0]], { ...GOLDT, n: 4, crease: 1.5 }); m.pop(); } zweig(m, 0.098, 0.892, -0.030, -0.5, 0.070); }),
  ],
};
// ---------- Moench: Stola statt Federn ----------
const stola = (b, tuch, rand, end) => m => m.on(B.TOR, OBEN(m => {
  const P = [[0.050, 0.752, 0.030], [0.058, 0.722, 0.078], [0.064, 0.688, 0.112], [0.066, 0.642, 0.132], [0.062, 0.510, 0.130], [0.064, 0.440, 0.146]];
  for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const p = P[i], q = P[i + 1], o = { ...(i === 4 ? end : tuch), b2: B.PEL, w: i > 3 ? 0.6 : 0 }, r = { ...rand, b2: B.PEL, w: o.w }, A = (v, k, d = 0) => vec(e * (v[0] + b * k), v[1], v[2] - Math.abs(v[0] + b * k) * 0.22 + 0.014 + d); for (const [k0, k1, f] of [[-1, -0.7, r], [-0.7, 0.7, o], [0.7, 1, r]]) { if (e > 0) m.quad(A(q, k0), A(q, k1), A(p, k1), A(p, k0), f); else m.quad(A(q, k1), A(q, k0), A(p, k0), A(p, k1), f); } }
}), true);
const kreuz = (metall, k) => m => m.on(B.TOR, OBEN(m => { const y = 0.590, z = 0.128; m.box(0, y - 0.030 * k, z, 0.013 * k, 0.058 * k, 0.008, { ...metall, skip: '' }); m.box(0, y + 0.002 * k, z, 0.040 * k, 0.013 * k, 0.009, { ...metall, skip: '' }); for (const e of [-1, 1]) m.rod(0, y + 0.026 * k, z, e * 0.040, 0.712, 0.094, 0.0042, { ...metall, n: 3, cap: '' }); }), true);

// ---------- Masse je Figur: x Armmitte, r Armhalbmesser am Band, kr Kragenweite (0 = keiner), platte Halbmesser der Schulterplatte ----------
const MASS = {
  militia: { kr: 1 }, archer: { kr: 1 }, xbowman: { x: 0.1295, kr: 1.02 }, pavisier: { x: 0.1295, kr: 1.03 }, spearman: { kr: 1.04 }, pikeman: { x: 0.132, r: 0.0475, kr: 1.06 }, halberdier: { x: 0.132, r: 0.0475, kr: 1.06 }, maceman: { x: 0.131, r: 0.0480, platte: 0.060 }, swordsman: { x: 0.134, r: 0.0500, platte: 0.066 },
  knight: { x: 0.133, r: 0.0485, kr: 1.08 }, lightcav: { x: 0.130, r: 0.0450, kr: 1.04 }, monk: { x: 0.130, kr: 1.04 }, ranger: { kr: 1.05 }, javelin: { r: 0.0420 }, axeman: { x: 0.134, r: 0.0485, kr: 1.14 }, firebug: { kr: 1 }, climber: { x: 0.125, kr: 1 }, banner: { x: 0.129, kr: 1.03 },
  medic: { kr: 1, r: 0.0445, y: 0.6035, h: 0.0195, rand: 0.011, farbig: 1 }, // fasst die farbige Armbinde der Heilkundigen oben und unten ein
};
export const ABZEICHEN = {}, RANG = {};
for (const id in MASS) {
  const s = MASS[id], K = [s.x || 0.127, s.r || 0.0435, s.y || 0, s.h || 0].map(v => Math.round(v * 250) / 250).join('|'), H = HAUPT[id], moench = id === 'monk', eins = 'rang1:' + K;
  ABZEICHEN[eins] ||= { make: binde(s), still: 1 };
  const zwei = moench ? [binde(s), knoten(s), stola(0.017, LEIN, KANTE, LEIN), kreuz(EISEN, 1)] : [binde(s), knoten(s), H[0]];
  const drei = moench ? [umhang({ ...s, kette: 0, schliesse: 0 }), stola(0.024, LEIN, GOLDT, GOLDT), kreuz(GOLD, 1.35), kopf(m => { m.loft([[0.914, 0.0800, 0.0850, 0, -0.012], [0.924, 0.0800, 0.0850, 0, -0.012], [0.950, 0.056, 0.060, 0, -0.012], [0.965, 0, 0, 0, -0.012]], { ...TUCH, ...RH, crease: 1.1, paint: i => i ? null : GOLDT }); m.ball(0, 0.967, -0.012, 0.009, 0.008, 0.009, { ...GOLD, n: 4, nv: 2 }); })] : [umhang(id === 'medic' ? { ...s, kette: 0 } : s), H[1]];
  const bau = L => m => { for (const f of L) f(m); }; ABZEICHEN['rang2:' + id] = { make: bau(zwei) }; ABZEICHEN['rang3:' + id] = { make: bau(drei) }; RANG[id] = [eins, 'rang2:' + id, 'rang3:' + id];
}
