// Kameramann: findet Orte in jeder Burg, wie sie gerade dasteht, und stellt die Kamera so, dass man dort auch etwas sieht. Rein, ohne DOM und three.js, in Node prüfbar.
// Nur auf eine Abschrift der Welt anwenden (js/szene/abschrift.js): Die Wegsuche verändert die Wegkarten.
//   anker(k, ort, { me, leute, alpha, oben }) → { x, y, z, vorn, r } oder null      vorn = wohin der Ort schaut (0 = +z, PI/2 = +x), r = Ausdehnung
//     'burg' 'tor' 'dorf' 'dorf:rand' 'feuer' 'herr' 'gegner' 'lager' 'kartentor:0' 'haus:neu' 'mauer:schwach' · '@figur' '@gruppe' (Mitte) '@gruppe:2' (eine daraus) · [x, z, vorn?]
//     'dorf:rand' = wo die Straße das Dorf verlässt, mit Platz für ein Dutzend Leute und, wenn es geht, mit freiem Blick auf das eigene Feuer. vorn zeigt die Straße hinaus
//   blick(k, bild, { me, leute, oben, ziele }) → { pose(u, A?), A0, B0, V, zu, nah }     u 0..1 durch die Einstellung, zu = verdeckter Anteil der Sicht, nah = kleinster Abstand zu einem Darsteller im Bild
//     ziele(u) = Punkte, die zu diesem Zeitpunkt zu sehen sein müssen (sonst nur der Ort selbst), alle(u) = wo überhaupt jemand steht: Da kommt die Kamera nicht zu nahe
//   pose → { x, y, z, gier, neig, mm }     wie FotoKamera: gier 0 blickt nach +z, neig > 0 nach unten, mm Brennweite über die Diagonale des Bildfensters
// oben(x, z) = Oberkante von Bauten und Mauern (BuildingView.top), −9 = nichts. In Tests genügt eine grobe Fassung.
import { BLD } from '../data/buildings.js';
import { FEUER, FEUER_ORDEN } from '../data/spots/burg.js';
const { PI, sin, cos, atan2, hypot, max, min, abs, exp, log, round, floor, sqrt } = Math, TAU = 2 * PI, KEINS = () => -9;
export const lerp = (a, b, t) => a + (b - a) * t, sanft = t => t * t * (3 - 2 * t), kl = (v, a, b) => (v < a ? a : v > b ? b : v), spitz = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
export const lesezeit = s => (s ? 1.2 + s.length * 0.057 : 0); // rund 17 Zeichen je Sekunde, dazu ein Augenblick zum Hinsehen
export const MENSCH = 3.5, TIER = 3, TIERE = new Set(['dog', 'dachshund', 'cat', 'goose', 'chicken', 'pig', 'sheep', 'cow', 'ox', 'horse', 'oxcart', 'crow']); // Mindestabstand der Kamera: Näher sehen die Figuren hölzern aus

// ---------- Was steht im Weg ----------
// Offene Höfe und Felder sind begehbar, dort zählt nur, was wirklich hoch ist
const HOCH = { orchard: 2.6, hopyard: 2.8, vineyard: 1.3, wheat: 1.0, cabbage: 0.5, market: 1.9, stock: 1.7, garden: 1.7, tourney: 1.2 }, HOF = 1.0;
function bauhoehe(k, x, z, oben) {
  const N = k.N; if (x < 0 || z < 0 || x >= N || z >= N) return -9; const i = (z | 0) * N + (x | 0); if (k.wk[i]) return k.top[i] + 0.6; const b = k.occ[i] && k.bld(k.occ[i]); if (!b) return -9; const D = BLD[b.t];
  if (b.t === 'keep' && k.localTile(b, i)[1] >= 6) return b.y + HOF; // Vorhof mit niedrigem Zaun, dort brennt das Feuer
  return (D.walk || D.flat) && k.nav.solid[i] !== 1 ? b.y + (HOCH[b.t] || 0.9) : oben(x, z);
}
// Baumarten wie TREES in js/data/terrain.js: unterste Äste und Halbmesser der Krone bei Größe 1. Unter den Kronen hindurch sieht man, durch den Stamm nicht
const KRONE = [[0.3, 1.25], [2.2, 1.7], [2.4, 1.2], [2.8, 1.3], [2.1, 2], [1.2, 1.3]];
function imBaum(k, x, y, z, rand = 0) {
  const N = k.N, X = x | 0, Z = z | 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const a = X + i, b = Z + j; if (a < 0 || b < 0 || a >= N || b >= N) continue; const n = k.treeAt[b * N + a]; if (n < 0) continue; const T = k.trees[n]; if (!T || T.st === 2) continue;
    const s = (T.s || 1) * (T.g ?? 1), d = hypot(T.x - x, T.z - z), h = y - k.hAt(T.x, T.z), [u, r] = KRONE[T.k] || KRONE[1]; if ((d < 0.28 * s + rand && h < 3 * s) || (d < r * s * (T.k ? 1 : kl(1.15 - h / (7 * s), 0, 1)) + rand && h > u * s && h < 7.2 * s)) return true;
  } return false;
}
export const steckt = (k, x, y, z, oben = KEINS, rand = 0) => y < k.hAt(x, z) + 0.04 || y < bauhoehe(k, x, z, oben) || imBaum(k, x, y, z, rand);
// Anteil der verdeckten Strecke zwischen Auge P und Punkt Z, kräftig gewichtet: 0 = frei. Steckt das Auge selbst in etwas, zählt das voll
export function verdeckt(k, P, Z, oben = KEINS) {
  const l = hypot(P.x - Z.x, P.y - Z.y, P.z - Z.z), n = max(6, round(l / 0.35)); let zu = 0; for (let i = 0; i < n; i++) { const t = i / n * 0.95; if (steckt(k, lerp(P.x, Z.x, t), lerp(P.y, Z.y, t), lerp(P.z, Z.z, t), oben)) { if (!i) return 1; zu++; } } return min(1, zu / n * 5);
}
// Steht etwas dicht vor der Kamera, das nicht hingehört? Ein freier Blick auf das Ziel nützt wenig, wenn daneben ein Baumstamm oder eine Hauswand das halbe Bild füllt. Ganz am Rand darf etwas stehen, das rahmt
function vorbau(k, P, mm, weit, oben) { const b = 19.5 / mm; let v = 0; for (const f of [-0.95, -0.7, -0.45, -0.2, 0, 0.2, 0.45, 0.7, 0.95]) for (const h of [-0.3, 0.12]) for (let l = 0.5; l < weit * 0.8; l += 0.35) if (steckt(k, P.x + (sin(P.gier) - f * cos(P.gier) * b) * l, P.y + (h * 0.45 * b - P.neig) * l, P.z + (cos(P.gier) + f * sin(P.gier) * b) * l, oben)) { v += (1.15 - l / (weit * 0.8)) * (abs(f) > 0.8 ? 0.3 : 1); break; } return v / 18; }
// Hier kann jemand stehen
export const platz = (k, x, z, rand = 0.45) => k.inside(x, z, 2) && k.nav.solid[k.idx(x, z)] === 0 && !k.occ[k.idx(x, z)] && !imBaum(k, x, k.hAt(x, z) + 0.6, z, rand);

// ---------- Straße ----------
// Linienzug mit einem Punkt je halber Kachel. bei(s) = Stelle nach s Schritt, dir(s) = Richtung dort
export function linie(P, glatt = 3) {
  for (let r = 0; r < glatt; r++) P = P.map((p, i) => { if (!i || i === P.length - 1) return p; let x = 0, z = 0, n = 0; for (let j = -2; j <= 2; j++) { const q = P[i + j]; if (q) { x += q[0]; z += q[1]; n++; } } return [x / n, z / n]; });
  const R = [P[0]]; let rest = 0.5; for (let i = 1; i < P.length; i++) { let [ax, az] = P[i - 1]; const [bx, bz] = P[i]; let d = hypot(bx - ax, bz - az); while (d >= rest && d > 1e-9) { ax += (bx - ax) * rest / d; az += (bz - az) * rest / d; R.push([ax, az]); d = hypot(bx - ax, bz - az); rest = 0.5; } rest -= d; }
  const n = R.length, L = (n - 1) * 0.5, bei = s => { const f = kl(s * 2, 0, n - 1), i = min(n - 2, floor(f)), t = f - i; return n < 2 ? R[0] : [lerp(R[i][0], R[i + 1][0], t), lerp(R[i][1], R[i + 1][1], t)]; }; return { P: R, L, bei, dir: s => { const a = bei(max(0, s - 1)), b = bei(min(L, s + 1)); return atan2(b[0] - a[0], b[1] - a[1]); } };
}
const MERK = new WeakMap(), merk = (k, key, f) => { const M = MERK.get(k) || MERK.set(k, new Map()).get(k); if (!M.has(key)) M.set(key, f()); return M.get(key); };
// Weg zwischen zwei Stellen, wie ihn ein Mensch ginge
export function weg(k, a, b, me = 0) {
  const nav = k.nav; nav.budget = 1e9; const s = nav.nearest(a.x, a.z, me), e = nav.nearest(b.x, b.z, me, s), P = s >= 0 && e >= 0 && nav.find(s, e, me, { force: 1, raw: 1 }); nav.budget = 1e9; if (!P) return null; return linie([[a.x, a.z], ...P.filter(n => n < nav.S).map(n => [n % k.N + 0.5, ((n / k.N) | 0) + 0.5])]);
}
export const strasse = (k, me = 0, nr = 0) => merk(k, `weg${me}:${nr}`, () => { const K = k.bld(k.pl[me].keep), g = k.map.gates?.[nr]; if (!K || !g) return null; const [x, z] = k.door(K), W = weg(k, { x, z }, g, me); return W && W.L > 12 ? W : null; }); // von der Tür der Hauptburg zum Kartentor

// ---------- Orte ----------
function umriss(k, me) { // Hüllkasten der eigenen Mauern und der Hauptburg
  let a = 1e9, b = -1e9, c = 1e9, d = -1e9, n = 0; const nimm = (x, z) => { a = min(a, x); b = max(b, x); c = min(c, z); d = max(d, z); n++; }, K = k.bld(k.pl[me].keep); if (K) { nimm(K.x, K.z); nimm(K.x + K.w, K.z + K.d); }
  for (let i = 0; i < k.wk.length; i++) if (k.wk[i] && k.wown[i] === me) { const x = i % k.N, z = (i / k.N) | 0; if (!K || hypot(x - K.cx, z - K.cz) < 40) nimm(x, z); } return n ? { x: (a + b) / 2, z: (c + d) / 2, r: hypot(b - a, d - c) / 2 } : null;
}
const stelle = (k, x, z, vorn, r) => ({ x, z, y: k.hAt(x, z), vorn, r });
// Wo die Straße das Dorf verlässt. Gesucht wird die ganze Straße entlang, von der Tür der Hauptburg bis hinter die letzte Hauswand: Platz für die Leute und die Kamera davor, ebener Boden, freier Blick zurück aufs Feuer. In einem zugebauten Dorf ist das ein Platz weiter innen
const dorfrand = (k, me, nr, oben) => merk(k, `rand${me}:${nr}`, () => {
  const W = strasse(k, me, nr); if (!W) return null; const F = anker(k, 'feuer', { me }), B = k.blds.filter(b => b.pl === me && !b.att && b.t !== 'keep'), wand = ([x, z]) => B.reduce((m, b) => min(m, hypot(max(b.x - x, 0, x - b.x - b.w), max(b.z - z, 0, z - b.z - b.d))), 99); let kante = 8; for (let s = 6; s < min(W.L - 16, 90); s += 0.5) if (wand(W.bei(s)) < 3.5) kante = s;
  let best = null, bw = -1e9; for (let s = 11; s < min(W.L - 12, kante + 8); s += 0.5) {
    const [x, z] = W.bei(s), q = W.bei(s + 7), v = atan2(q[0] - x, q[1] - z), sv = sin(v), cv = cos(v); let frei = 0, n = 0, y = 0, y2 = 0, lanes = 0; for (let h = -6; h <= 6; h++) for (let r = -3; r <= 3; r++) { const w = abs(r) < 3 && abs(h) < 6 ? 1.5 : 0.6, X = x + sv * h - cv * r, Z = z + cv * h + sv * r, H = k.hAt(X, Z); n += w; y += w * H; y2 += w * H * H; if (platz(k, X, Z)) { frei += w; if (abs(r) <= 1) lanes++; } }
    let sicht = 0; if (F) for (const r of [0, -1, 1]) { const X = x + sv * 5.4 - cv * r, Z = z + cv * 5.4 + sv * r; if (!verdeckt(k, { x: X, y: k.hAt(X, Z) + 1.1, z: Z }, { ...F, y: F.y + 1 }, oben)) sicht += r ? 0.3 : 0.4; }
    // Check enough room for both the arriving party and the reverse angle.
    // A clear patch at their feet can still put a trellis between them and the camera.
    const w = 12 * frei / n + 10 * lanes / 39 + 4 * sicht - 4 * sqrt(max(0, y2 / n - (y / n) ** 2)) - (s > kante + 3.5 ? 0.5 : 0.12) * abs(s - kante - 3.5) - 1.2 * abs(k.hAt(q[0], q[1]) - k.hAt(x, z)); if (w > bw) { bw = w; best = { ...stelle(k, x, z, v, 3), s, W, sicht, frei: frei / n, kante }; }
  } return best;
});
export function anker(k, ort, o = {}) {
  const { me = 0, leute = {}, alpha = 0, oben = KEINS } = o; if (Array.isArray(ort)) return stelle(k, ort[0], ort[1], ort[2] ?? atan2(k.N / 2 - ort[0], k.N / 2 - ort[1]), 4);
  if (ort[0] === '@') { // Darsteller. Eine Gruppe steht in ihrer Mitte
    const [n, i] = ort.slice(1).split(':'), L = [leute[n]].flat().filter(u => u && !u.under); if (!L.length) return null; const U = i === undefined ? L : [L[+i] || L[0]], m = U.length; let x = 0, y = 0, z = 0, a = 0, b = 0; for (const u of U) { x += lerp(u.ox, u.x, alpha) / m; y += lerp(u.oy, u.y, alpha) / m; z += lerp(u.oz, u.z, alpha) / m; a += sin(u.yaw); b += cos(u.yaw); } return { x, y, z, vorn: atan2(a, b), r: m > 1 ? 2 : 1 };
  }
  const p = k.pl[me], K = k.bld(p.keep), [art, nr] = ort.split(':'), T = k.map.gates || [], zuhaus = (x, z) => atan2((K?.cx ?? k.N / 2) - x, (K?.cz ?? k.N / 2) - z), tuer = b => { const [x, z] = k.door(b); return stelle(k, x, z, atan2(x - b.cx, z - b.cz), 5); };
  switch (art) {
    case 'kartentor': { const g = T[+nr || 0]; return g ? stelle(k, g.x, g.z, zuhaus(g.x, g.z), 4) : null; }
    case 'burg': { const u = umriss(k, me), t = u && anker(k, 'tor', o); return u ? stelle(k, u.x, u.z, t ? t.vorn : 0, u.r) : null; }
    case 'tor': { // eigenes Tor, das der Straße am nächsten liegt; ohne Tor die Tür der Hauptburg
      const d = b => min(...T.map(g => hypot(g.x - b.cx, g.z - b.cz)), 1e4), b = k.blds.filter(b => b.gate && b.pl === me && b.prog >= 1).sort((a, b) => d(a) - d(b))[0]; if (!K) return null; if (!b) return tuer(K); const s = b.rot & 1 ? (b.cx > K.cx ? PI / 2 : -PI / 2) : b.cz > K.cz ? 0 : PI; return stelle(k, b.cx + sin(s) * (b.d / 2 + 1), b.cz + cos(s) * (b.d / 2 + 1), s, 5); }
    case 'dorf': { if (nr === 'rand') return dorfrand(k, me, 0, oben) || anker(k, 'tor', o); const H = k.blds.filter(b => b.pl === me && b.t === 'house' && b.prog >= 1), n = b => H.reduce((s, q) => s + (hypot(q.cx - b.cx, q.cz - b.cz) < 14 ? 1 : 0), 0); return H.length ? tuer(H.sort((a, b) => n(b) - n(a) || a.id - b.id)[0]) : anker(k, 'tor', o); }
    case 'haus': { const H = k.blds.filter(b => b.pl === me && b.t === 'house' && b.prog >= 1).sort((a, b) => (b.born || 0) - (a.born || 0) || b.id - a.id); return H.length ? tuer(H[0]) : anker(k, 'dorf', o); } // das jüngste Wohnhaus
    case 'feuer': { if (o.feuer) return o.feuer; if (!K) return null; const [x, z] = k.toWorld(K, ...(p.bauweise === 'orden' ? FEUER_ORDEN : FEUER)); return { x, z, y: K.y, vorn: K.rot * PI / 2, r: 1 }; } // Lagerfeuer im Hof der Hauptburg, oder das Wachfeuer, das die Abschrift an die Straße gestellt hat
    case 'mauer': { let j = -1, w = 1e9; for (let i = 0; i < k.wk.length; i++) if (k.wk[i] && k.wown[i] === me) { const x = i % k.N + 0.5, z = ((i / k.N) | 0) + 0.5, v = k.whp[i] / k.wallHp(i) + 0.004 * min(...T.map(g => hypot(g.x - x, g.z - z)), 200); if (v < w) { w = v; j = i; } } if (j < 0) return anker(k, 'tor', o); const x = j % k.N + 0.5, z = ((j / k.N) | 0) + 0.5; return stelle(k, x, z, zuhaus(x, z), 2); } // schwächste Stelle der eigenen Mauer, vorn = nach innen, wo der Maurer steht
    case 'herr': { const u = k.unit(p.lordId); return u ? anker(k, '@herr', { ...o, leute: { herr: u } }) : null; }
    case 'gegner': { const q = k.pl.find(q => q.id !== me && q.team !== p.team && k.bld(q.keep)); return q ? anker(k, 'burg', { ...o, me: q.id }) : null; }
    case 'lager': { const b = k.blds.find(b => (b.t === 'camp' || b.t === 'siegetent') && k.pl[b.pl]?.team !== p.team); return b ? stelle(k, b.cx, b.cz + b.d / 2 + 1, 0, 5) : null; }
  } return null;
}
// Missionen ohne eigene Burg: Schwerpunkt der eigenen Leute, sonst Kartentor, sonst Kartenmitte. Einen Ort gibt es immer
function notanker(k, me) { let x = 0, z = 0, n = 0; for (const u of k.units) if (u.pl === me && u.hp > 0) { x += u.x; z += u.z; n++; } const g = k.map.gates?.[0]; if (n) { x /= n; z /= n; } else { x = g?.x ?? k.N / 2; z = g?.z ?? k.N / 2; } return stelle(k, x, z, atan2(k.N / 2 - x, k.N / 2 - z), 8); }

// ---------- Einstellungen ----------
// Je Art Anfang und Ende der Fahrt: d Abstand, g seitlich ab der Vorderseite, h Höhe des Blickpunkts, n Neigung nach unten, mm Brennweite.
// Auf Augenhöhe zählt statt der Neigung die Höhe der Kamera über ihrem eigenen Boden (k), dazu s = wie weit die Kamera seitlich steht, zs = wie weit der Blickpunkt seitlich wandert
export const ARTEN = {
  auge: (A, o) => (o.tier ? [{ d: 3.3, k: 0.4, h: 0.32, mm: 38 }, { d: 3.1, k: 0.4, h: 0.34, mm: 38 }] : o.B ? [{ d: 5.6, k: 1.1, mm: 34 }, { d: 5, k: 1.1, mm: 34 }] : [{ d: 4.7, k: 0.9, h: 0.7, mm: 35 }, { d: 4.3, k: 0.9, h: 0.72, mm: 35 }]).map(q => ({ g: 0, s: 0, zs: 0, h: 0.9, ...q })),
  steh: () => [{ d: 11, n: 0.2, g: 0.5, h: 1.6, mm: 42 }, { d: 10, n: 0.18, g: 0.44, h: 1.6, mm: 42 }],
  folge: () => [{ d: 7.4, n: 0.17, g: 0.75, h: 0.85, mm: 45 }, { d: 6.4, n: 0.13, g: 0.55, h: 0.85, mm: 45 }],
  nah: () => [{ d: 6.4, n: 0.1, g: 0.5, h: 0.8, mm: 62 }, { d: 5.8, n: 0.08, g: 0.42, h: 0.82, mm: 62 }],
  totale: A => [{ d: max(26, A.r * 2.2), n: 0.56, g: 0.62, h: 1.5, mm: 38 }, { d: max(22, A.r * 1.85), n: 0.42, g: 0.3, h: 2, mm: 38 }],
  kran: () => [{ d: 6.5, n: 0.02, g: 0.55, h: 1.5, mm: 30 }, { d: 17, n: 0.36, g: 0.25, h: 2, mm: 35 }],
};
export const FAHRT = { seit: [{ s: -1.7, zs: -0.5 }, { s: 1.5, zs: 0.45 }], vor: null, steht: 'steht', zurueck: 'zurueck' };
const misch = (a, b, t) => { const q = {}; for (const f in a) q[f] = f === 'd' || f === 'mm' ? exp(lerp(log(a[f]), log(b[f]), t)) : lerp(a[f] || 0, b[f] || 0, t); return q; };
const SUCHE = [0, 0.22, -0.22, 0.44, -0.44, 0.7, -0.7, 1, -1, 1.35, -1.35, 1.75, -1.75, 2.2, -2.2, PI], STEIL = [0, 0.18, 0.4], SEITE = [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.9, -2.9], WEITE = [1, 0.6, 0.3, 0]; // erst zur Seite, dann höher; auf Augenhöhe erst die Fahrt kürzen, dann daneben stellen
export function blick(k, bild, o = {}) {
  const { me = 0, leute = {}, oben = KEINS, ziele = null, alle = ziele } = o, A0 = anker(k, bild.ort, o) || anker(k, 'burg', o) || notanker(k, me), figur = bild.ort[0] === '@' && [leute[bild.ort.slice(1).split(':')[0]]].flat()[0], tier = !!figur && TIERE.has(figur.kind), auge = (bild.art || 'steh') === 'auge';
  // Blick die Straße hinaus: Das Kartentor liegt oft hinter einer Biegung, also zählt die Straße selbst
  let B0 = bild.blick ? anker(k, bild.blick, o) : null; if (B0 && A0.W && /^kartentor/.test(bild.blick)) { const [x, z] = A0.W.bei(A0.s + 7); B0 = stelle(k, x, z, A0.vorn, 3); }
  let S = (ARTEN[bild.art] || ARTEN.steh)(A0, { tier, B: B0 }).map((q, i) => ({ ...q, ...(Array.isArray(FAHRT[bild.fahrt]) ? FAHRT[bild.fahrt][i] : null), ...(Array.isArray(bild.stell) ? bild.stell[i] : bild.stell) })); if (bild.fahrt === 'steht') S = [S[1], S[1]]; else if (bild.fahrt === 'zurueck') S = [S[1], S[0]];
  // A low foreground subject can slip below the frame when the reverse angle looks uphill.
  // Frame its starting mark once, so the camera stays still when the animal runs away.
  const lowFocus = bild.achse && bild.scharf?.startsWith('@') && TIERE.has(leute[bild.scharf.slice(1)]?.kind) ? anker(k, bild.scharf, o) : null;
  const lage = (A, q, V, Y) => { // Kamerastellung. Y = Höhe der Schiene, sonst zählt der Boden unter der Kamera
    if (!auge) { const w = A.vorn + q.g * V.spiegel + V.dreh, l = cos(q.n + V.hoch) * q.d; return { x: A.x + sin(w) * l, y: A.y + q.h + sin(q.n + V.hoch) * q.d, z: A.z + cos(w) * l, gier: w + PI, neig: q.n + V.hoch, mm: q.mm }; }
    const w = (B0 ? atan2(A.x - B0.x, A.z - B0.z) : A.vorn + q.g * V.spiegel) + V.dreh, sw = sin(w), cw = cos(w), s = q.s * V.weit * V.spiegel + V.seit, d = q.d * V.fern, x = A.x + sw * d + cw * s, z = A.z + cw * d - sw * s, boden = max(k.hAt(x, z), k.hAt(x + 0.4, z), k.hAt(x - 0.4, z), k.hAt(x, z + 0.4), k.hAt(x, z - 0.4)), y = Y ?? max(boden + min(q.k, tier ? 0.3 : 0.7), min(boden + q.k, A.y + q.k + 0.2)), zs = q.zs * V.weit * V.spiegel + V.seit * 0.35;
    const Z = B0 ? { x: B0.x, y: B0.y + 0.9, z: B0.z } : { x: A.x + cw * zs, y: A.y + q.h, z: A.z - sw * zs }, l = hypot(Z.x - x, Z.z - z);
    const gier = atan2(Z.x - x, Z.z - z) - (B0 ? (q.g || 0) : 0);
    let neig = B0 ? max(kl(atan2(y - Z.y, l), -0.035, 0.05), atan2(y - A.y - 0.9, hypot(x - A.x, z - A.z)) - 3.2 / q.mm) : kl(atan2(y - Z.y, l), -0.3, 0.4);
    if (lowFocus && B0) {
      const depth = (lowFocus.x - x) * sin(gier) + (lowFocus.z - z) * cos(gier);
      if (depth > 0) neig = max(neig, atan2(y - lowFocus.y, depth) - atan2(6, q.mm));
    }
    return { x, y, z, gier, neig, mm: q.mm };
  };
  const wichtig = B0 && !/^kartentor/.test(bild.blick), punkte = u => ziele?.(u) || [{ x: A0.x, y: A0.y + (auge ? (tier ? 0.35 : 0.8) : S[0].h), z: A0.z }], T = [0, 0.5, 1].map(punkte), N = [0, 0.5, 1].map(u => alle?.(u) || []), D = [0, 1, 2, 3, 4, 5, 6].map(j => alle?.(j / 6) || []);
  const wert = V => {
    let zu = 0, w = 0, nah = 99; [0, 0.5, 1].forEach((u, j) => {
      const P = lage(A0, misch(S[0], S[1], u), V); let v = 0; for (const Z of T[j]) v += verdeckt(k, P, Z, oben) / T[j].length; if (wichtig) v = v * 0.5 + verdeckt(k, P, { x: B0.x, y: B0.y + 1, z: B0.z }, oben) * 0.5; zu += v / 3; if (steckt(k, P.x, P.y - 0.25, P.z, oben, 0.35)) w += 2; w += vorbau(k, P, P.mm, auge ? max(3, hypot(P.x - A0.x, P.z - A0.z)) : S[0].d * 0.9, oben) * 3;
      if (wichtig) for (const Z of N[j]) if (!Z.tier && abs(spitz(atan2(Z.x - P.x, Z.z - P.z), atan2(B0.x - P.x, B0.z - P.z))) < 0.05) w += 0.5; // niemand steht genau vor dem Feuer
    }); D.forEach((L, j) => { const P = lage(A0, misch(S[0], S[1], j / 6), V); for (const Z of L) if (abs(spitz(P.gier, atan2(Z.x - P.x, Z.z - P.z))) < 0.7) nah = min(nah, hypot(P.x - Z.x, P.z - Z.z) + (Z.tier ? MENSCH - TIER : 0)); }); if (auge) w += max(0, MENSCH - nah) * 6; return [w + zu * 4 + mehr(V), zu, nah]; // Es zählt nur, wen man sieht. Wer vorbeigeht, kommt der Kamera irgendwann am nächsten, deshalb hier feiner geschaut
  };
  // mehr: Je weiter weg von dem, was die Szene wollte, desto besser muss die Sicht sein
  const L = [], mehr = V => abs(V.dreh) * 0.45 + V.hoch * 1.5 + abs(V.seit) * 0.12 + (1 - V.weit) * 0.5 + abs(V.fern - 1) * 0.8 + (V.spiegel < 0 ? 0.1 : 0); if (bild.fest) L.push({ dreh: 0, hoch: 0, seit: 0, weit: 1, fern: 1, ...bild.fest }); else if (auge) { for (const fern of [1, 1.15, 1.32]) for (const weit of bild.fahrt === 'seit' ? WEITE : [1]) for (const seit of SEITE) L.push({ dreh: 0, hoch: 0, seit, weit, fern }); if (!B0) for (const dreh of SUCHE.slice(1)) L.push({ dreh, hoch: 0, seit: 0, weit: bild.fahrt === 'seit' ? 0.6 : 1, fern: 1 }); else for (const dreh of [0.12, -0.12, 0.25, -0.25]) for (const seit of [0, 1.2, -1.2]) L.push({ dreh, hoch: 0, seit, weit: 1, fern: 1 }); } else for (const hoch of STEIL) for (const dreh of SUCHE) L.push({ dreh, hoch, seit: 0, weit: 1, fern: 1 });
  for (const q of [...L]) { q.spiegel ??= 1; if (!B0 && !bild.fest && (S[0].g || S[1].g)) L.push({ ...q, spiegel: -1 }); } // von links geht so gut wie von rechts
  let V = L[0], bw = 1e9, zu = 1, nah = 0; for (const q of L) { if (mehr(q) >= bw) continue; const [w, z, n] = wert(q); if (w < bw - 1e-6) { bw = w; V = q; zu = z; nah = n; } }
  const gang = bild.fahrt === 'steht' ? () => 0 : bild.aus ? u => 1 - (1 - u) ** 2 : u => lerp(u, sanft(u), 0.45), von = lage(A0, S[0], V).y, bis = lage(A0, S[1], V).y; // bild.aus: Die Fahrt läuft aus, danach bleibt das Bild stehen (Frage)
  return { A0, B0, zu, nah, tier, auge, V, pose: (u, A = A0) => { const t = gang(kl(u, 0, 1)); return lage(A, misch(S[0], S[1], t), V, auge && A === A0 ? lerp(von, bis, t) : undefined); } }; // Fahrten laufen auf einer Schiene, nicht über jeden Buckel
}
