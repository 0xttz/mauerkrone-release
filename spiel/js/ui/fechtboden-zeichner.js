// Zeichner: Kaempfer als Federzeichnung wie in einem alten Fechtbuch, gerechnet aus denselben Bewegungen wie die Figuren im Spiel (docs/FECHTBODEN.md 4.4).
//   figur('swordsman', 1, 'hew', 0.36, { w, h, blick, farbe })   → SVG-Text, eine Haltung. u = 0..1, bei Schleifen im Kreis
//   streifen('swordsman', 1, 'hew', { n: 5, … })                 → [{ u, n: 'Aufprall', svg }], Schluesselbilder statt gleicher Abstaende
//   bogen('swordsman', 1, 'hew', { … })                          → SVG-Text, Weg der Waffenspitze als Federzug, deckungsgleich mit figur() bei gleichen w, h, blick
// w, h Groesse in Bildpunkten (120 x 150) · blick 'rechts' | 'links' oder Grad (0 = zum Betrachter, 90 = nach rechts) · farbe Herrschaftsfarbe ('#rrggbb' oder [r, g, b] 0..1)
// ausschnitt: 'brust' nur Kopf und Schultern · boden: false ohne Bodenstrich · bahn: true Weg der Waffe hinter der Figur · titel: Text fuer Vorlesehilfen. Unter 96 px Hoehe wird vereinfacht: weniger Striche, kraeftigere Feder.
//
// So entsteht ein Bild: Haltung loesen, Koerperteile als Ringe an den Knochen in die Bildebene werfen, je Teil eine Flaeche bilden, nach Tiefe ordnen und von hinten nach vorn malen:
// Papiergrund, Lavur (die Lichtkante bleibt frei), Schattenkante, dann die Feder. Die Umrisslinie laeuft nur dort, wo sich Teile nicht ueberdecken, schwillt auf der Schattenseite an und laeuft an den Enden aus.
import { B, J, HAND, pose, solve } from '../render/figures/rig.js';
import { NB } from '../render/figures/gelenke.js';
import { mass, zieh as haltung } from '../render/figures/altmass.js';
import { punkt } from '../render/figures/umrechnen.js';
import { CLIPS } from '../render/figures/clips.js';
import { TROOPS } from '../render/figures/troops.js';
import { BEASTS } from '../render/figures/beasts.js';
import { Q, bakeBeast } from '../render/figures/fauna.js';
import { FECHT, STILE, SCHLAG } from '../render/figures/kampf.js';
import { ANIMS } from '../data/kinds.js';

const { PI, sin, cos, min, max, abs, hypot, round, floor, sqrt } = Math, TAU = PI * 2, D = PI / 180, NK = NB * 12;
const kl = (v, a, b) => v < a ? a : v > b ? b : v, mi = (a, b, t) => a + (b - a) * t;

// ==================== BEWEGUNG FINDEN ====================
// Dieselbe Zuordnung wie bank() in js/render/figures.js: Grundfassung, Bewaffnung, Haltung ohne Schule, Schule
const MENSCH = Object.fromEntries(ANIMS.map(a => [a, a])); Object.assign(MENSCH, { carry: 'carryF', gallop: 'run', fall: 'fallA', dead: 'deadA' });
const REITER = Object.fromEntries(ANIMS.map(a => [a, 'idleKn'])), KARTEN = new Map();
function karte(t, s) {
  const k = t + s; let m = KARTEN.get(k); if (m) return m; const d = TROOPS[t]; m = { ...(d.ride ? REITER : MENSCH), ...d.clips }; m.guard = m.parry = m.flinch = m.block; m.hew = m.hew2 = m.feat = m.slash; m.salute = m.idle; Object.assign(m, FECHT[t], SCHLAG[t], s ? STILE[t]?.[s - 1] : null); KARTEN.set(k, m); return m;
}
const clipVon = (t, s, anim) => { const m = karte(t, s), q = m[anim] ?? m.guard; return CLIPS[Array.isArray(q) ? q[0] : q] || CLIPS[m.guard] || CLIPS.idle; };
const geraet = (t, s, anim) => (s && STILE[t]?.[s - 1]?.props ? STILE[t][s - 1].props[anim] || STILE[t][s - 1].props.alle : null) || [];
let ROSSE = null; const ross = anim => { ROSSE ||= bakeBeast({ bake: (n, l, f) => f }, BEASTS.destrier); return (ROSSE[anim] || ROSSE.idle).row; };
const ALTMASS = mass(J, HAND), setze = (c, u, aus) => { const p = pose(); p.arm = c.arm || 0; c.f(p, u); if (!c.neu) haltung(p, ALTMASS); return solve(p, aus); }; // wie human() in figures.js

// ==================== ZEICHENBRETT ====================
let M = null, R4 = null;                     // Knochen des Menschen und des Rosses
let c0 = 1, s0 = 0, ce = 1, se = 0;          // Blickwinkel
let SX = 100, OX = 0, OY = 0, VW = 0, VH = 0, q = 4; // Massstab: Einheiten je Kachel, Ursprung, Blattgroesse, Einheiten je Bildpunkt
const GRENZE = 11700; let karg = 0;           // Zeichen je Bild; wird es mehr, malt ein weiterer Durchgang mit sparsamerer Feder
let schlicht = false;                        // Reiterbilder: weniger Kleinkram, damit Mann und Ross zusammen nicht mehr wiegen
let LW = 2, stufe = 2, teile = [], saat = 1, F = null;     // Federbreite, Genauigkeit 0..2, Teile, Zufall, Farben
const HOCH = 1.05;                          // Papier streckt: ein Hauch schlanker als im Spiel
const zuf = () => { saat = (saat * 16807) % 2147483647; return saat / 2147483647; };
// Trachten sind am alten Koerper abgemessen; umrechnen.js legt jeden Punkt auf den heutigen, wie beim Netzbau. Das Ross hat sein eigenes Mass
const tf = (b, x, y, z) => { if (M !== R4) [x, y, z] = punkt(b, [x, y, z]); const k = b * 12; return [M[k] * x + M[k + 1] * y + M[k + 2] * z + M[k + 3], M[k + 4] * x + M[k + 5] * y + M[k + 6] * z + M[k + 7], M[k + 8] * x + M[k + 9] * y + M[k + 10] * z + M[k + 11]]; };
const pj = v => { const d = v[2] * c0 - v[0] * s0; return [OX + (v[0] * c0 + v[2] * s0) * SX, OY - (v[1] * ce * HOCH - d * se) * SX, d]; };
const P = (b, x, y, z) => pj(tf(b, x, y, z));
const P2 = (a, b, w, x, y, z) => { if (!w) return P(a, x, y, z); if (w >= 1) return P(b, x, y, z); const u = tf(a, x, y, z), v = tf(b, x, y, z); return pj([mi(u[0], v[0], w), mi(u[1], v[1], w), mi(u[2], v[2], w)]); };
const da = b => { const k = b * 12; return abs(M[k]) + abs(M[k + 1]) + abs(M[k + 2]) > 0.05; };
// Tiefe und Seitenlage einer Knochenachse: 1 = zum Betrachter
const zu = (b, x, y, z) => { const k = b * 12, a = M[k] * x + M[k + 1] * y + M[k + 2] * z, c = M[k + 8] * x + M[k + 9] * y + M[k + 10] * z; return (c * c0 - a * s0) / (hypot(x, y, z) || 1); };
const quer = (b, x, y, z) => { const k = b * 12, a = M[k] * x + M[k + 1] * y + M[k + 2] * z, c = M[k + 8] * x + M[k + 9] * y + M[k + 10] * z; return (a * c0 + c * s0) / (hypot(x, y, z) || 1); };
// Dicke eines Glieds im heutigen Mass: Mittel aus Breite und Tiefe
const dick = (b, x, y, z, r) => { if (M === R4) return r; const a = punkt(b, [x, y, z]), u = punkt(b, [x + r, y, z]), v = punkt(b, [x, y, z + r]); return (hypot(u[0] - a[0], u[1] - a[1], u[2] - a[2]) + hypot(v[0] - a[0], v[1] - a[1], v[2] - a[2])) / 2; };
// Ring um eine Knochenachse: Hoehe y, Halbachsen, Mitte, zweiter Knochen b2 mit Gewicht w
const ring = (b, y, rx, rz, cx = 0, cz = 0, n = 12, b2 = b, w = 0) => { const r = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; r.push(P2(b, b2, w, cx + cos(a) * rx, y, cz + sin(a) * rz)); } return r; };
const kugel = (c, r, n = 12) => { const o = []; for (let i = 0; i < n; i++) o.push([c[0] + cos(i / n * TAU) * r * SX, c[1] + sin(i / n * TAU) * r * SX, c[2]]); return o; };

// ---------- Flaechen ----------
function huelle(p) { // konvexe Huelle, Umlauf so, dass die Aussennormale (dy, -dx) ist
  const s = p.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), n = s.length; if (n < 3) return s; const h = [], kr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  for (let i = 0; i < n; i++) { while (h.length > 1 && kr(h[h.length - 2], h[h.length - 1], s[i]) <= 0) h.pop(); h.push(s[i]); }
  const l = h.length + 1; for (let i = n - 2; i >= 0; i--) { while (h.length >= l && kr(h[h.length - 2], h[h.length - 1], s[i]) <= 0) h.pop(); h.push(s[i]); } h.pop(); return h;
}
const flaeche = p => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const richtig = p => (flaeche(p) < 0 ? p.slice().reverse() : p);
function dicht(p, st, zuende) { // gleichmaessig neu abtasten
  const n = p.length, m = zuende ? n : n - 1; if (n < 2) return p.map(v => [v[0], v[1]]); let L = 0; const l = []; for (let i = 0; i < m; i++) { const a = p[i], b = p[(i + 1) % n], d = hypot(b[0] - a[0], b[1] - a[1]); l.push(d); L += d; }
  const k = max(zuende ? 8 : 2, min(90, round(L / st))), o = []; let i = 0, s = 0; for (let j = 0; j < (zuende ? k : k + 1); j++) { const z = L * j / k; while (i < m - 1 && s + l[i] < z) s += l[i++]; const a = p[i], b = p[(i + 1) % n], t = l[i] ? kl((z - s) / l[i], 0, 1) : 0; o.push([mi(a[0], b[0], t), mi(a[1], b[1], t)]); } return o;
}
function weich(p, k, zuende) { for (; k > 0; k--) { const n = p.length, o = new Array(n); for (let i = 0; i < n; i++) { if (!zuende && (i === 0 || i === n - 1)) { o[i] = p[i]; continue; } const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n]; o[i] = [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]; } p = o; } return p; }
const innen = (p, x, y) => { let c = false; for (let i = 0, n = p.length, b = p[n - 1]; i < n; i++) { const a = p[i]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; b = a; } return c; };
const kasten = p => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i++) { const x = p[i][0], y = p[i][1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };

// ---------- Pfade: moeglichst wenige Parabelbogen durch eine dichte Punktfolge ----------
let grob = 2.5, tole = 0.42, px = 0, py = 0; const zahl = (a, b) => a + (b < 0 ? '' : ' ') + b;
const start = p => { px = round(p[0]); py = round(p[1]); return 'M' + zahl(px, py); };
function zieh(p) { // haengt an den aktuellen Punkt an
  const n = p.length; if (n < 2) return ''; const tx = new Float64Array(n), ty = new Float64Array(n), tol = tole * grob; let s = '', i = 0; for (let k = 0; k < n; k++) { const a = p[k > 0 ? k - 1 : 0], b = p[k < n - 1 ? k + 1 : n - 1], x = b[0] - a[0], y = b[1] - a[1], l = sqrt(x * x + y * y) || 1; tx[k] = x / l; ty[k] = y / l; }
  while (i < n - 1) {
    let g = i + 1, dreh = 0; for (; g < n; g++) { const w = tx[g - 1] * ty[g] - ty[g - 1] * tx[g]; if ((dreh > 0.12 && w < -0.08) || (dreh < -0.12 && w > 0.08)) break; dreh += w; if (dreh > 1.25 || dreh < -1.25) { if (g === i + 1) g++; break; } } // so weit geht es ohne Wendepunkt und ohne scharfe Ecke
    let j = max(i + 1, min(g - 1, n - 1)), cx = 0, cy = 0, c = false; const ax = p[i][0], ay = p[i][1];
    for (;;) { const dx = p[j][0] - ax, dy = p[j][1] - ay, de = tx[i] * ty[j] - ty[i] * tx[j], len = sqrt(dx * dx + dy * dy); c = false; if (de > 0.03 || de < -0.03) { const k = (dx * ty[j] - dy * tx[j]) / de; if (k > 0 && k < len * 1.6) { c = true; cx = ax + tx[i] * k; cy = ay + ty[i] * k; } }
      if (j === i + 1) break; let gut = true; for (let f = j - i > 5 ? 0.25 : 0.5; f < 0.8 && gut; f += 0.25) { const m = p[round(i + (j - i) * f)]; let d; if (!c) d = abs((m[0] - ax) * dy - (m[1] - ay) * dx) / (len || 1); else { d = 1e9; for (let t = f - 0.1; t < f + 0.11; t += 0.1) { const h = 1 - t, u = h * h * ax + 2 * h * t * cx + t * t * p[j][0] - m[0], v = h * h * ay + 2 * h * t * cy + t * t * p[j][1] - m[1], e = sqrt(u * u + v * v); if (e < d) d = e; } } if (d > tol) gut = false; }
      if (gut) break; j = max(i + 1, i + floor((j - i) * 0.88)); }
    const ex = round(p[j][0]) - px, ey = round(p[j][1]) - py; if (ex || ey) { if (c) s += 'q' + zahl(round(cx) - px, round(cy) - py) + (ex < 0 ? '' : ' ') + zahl(ex, ey); else s += ey === 0 ? 'h' + ex : ex === 0 ? 'v' + ey : 'l' + zahl(ex, ey); px += ex; py += ey; } i = j;
  }
  return s;
}
const hin = p => { const x = round(p[0]) - px, y = round(p[1]) - py; px += x; py += y; return x || y ? 'l' + zahl(x, y) : ''; };
// Federzug: Mittellinie p, Breite je Punkt b(i, t) auf beiden Seiten. Ergebnis ist eine gefuellte Form
function zug(p, b) {
  const n = p.length; if (n < 2) return ''; const l = [], r = []; for (let i = 0; i < n; i++) { const a = p[max(0, i - 1)], c = p[min(n - 1, i + 1)], k = hypot(c[0] - a[0], c[1] - a[1]) || 1, w = b(i, i / (n - 1), (c[1] - a[1]) / k, -(c[0] - a[0]) / k) / 2, x = (c[1] - a[1]) / k * w, y = -(c[0] - a[0]) / k * w; l.push([p[i][0] + x, p[i][1] + y]); r.push([p[i][0] - x, p[i][1] - y]); }
  r.reverse(); return start(l[0]) + zieh(l) + hin(r[0]) + zieh(r) + 'z';
}
const LX = 0.50, LY = 0.866;                  // Richtung zum Schatten: Licht von links oben
// Strich im Inneren (Falten, Haare, Naehte): Punkte, Staerke 0..1
const strich = (p, k = 0.6, o = {}) => {
  if (schlicht && !o.eckig && p.length > 3) { if (hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < SX * 0.02) return ''; p = [p[0], p[p.length >> 1], p[p.length - 1]]; }
  if (p.length < 4 && !o.eckig) { // kurzer Strich: zwei Parabeln, die sich an den Enden treffen
    const a = p[0], b = p[p.length - 1], m = p.length > 2 ? p[1] : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, w = LW * k * 1.1, n = [(b[1] - a[1]) / l * w, -(b[0] - a[0]) / l * w], cx = 2 * m[0] - (a[0] + b[0]) / 2, cy = 2 * m[1] - (a[1] + b[1]) / 2, x = round(a[0]), y = round(a[1]), ex = round(b[0]) - x, ey = round(b[1]) - y;
    const c1 = [round(cx + n[0]) - x, round(cy + n[1]) - y], c2 = [round(cx - n[0]) - x - ex, round(cy - n[1]) - y - ey]; return `M${zahl(x, y)}q${zahl(...c1)}${ex < 0 ? '' : ' '}${zahl(ex, ey)} ${zahl(...c2)}${ex > 0 ? '' : ' '}${zahl(-ex, -ey)}z`;
  }
  const d = weich(dicht(p, max(q * 1.5, SX * 0.012), false), o.eckig ? 0 : 2, false), n = d.length, von = o.von ?? 0.35; return zug(d, (i, t) => LW * k * (o.spitz ? 1.25 * (1 - t) + 0.10 : (von + (1 - von) * sin(min(1, t * 1.6 + 0.15) * PI / 2)) * (t > 0.6 ? 1 - (t - 0.6) / 0.4 * 0.88 : 1)));
};
const tupf = (c, r) => { const x = round(c[0]), y = round(c[1]), a = max(1, round(r)); return `M${zahl(x - a, y)}q${zahl(a, -2 * a)} ${2 * a} 0 ${-a} ${2 * a}-${2 * a} 0z`; };

// ---------- Farben ----------
const hex = v => { if (Array.isArray(v)) return v.map(x => x * 255); const s = String(v).replace('#', ''), l = s.length < 6 ? [...s].map(c => c + c).join('') : s; return [0, 2, 4].map(i => parseInt(l.slice(i, i + 2), 16) || 0); };
const alsHex = v => { const s = v.map(x => kl(round(x), 0, 255).toString(16).padStart(2, '0')).join(''); return '#' + (s[0] === s[1] && s[2] === s[3] && s[4] === s[5] ? s[0] + s[2] + s[4] : s); }, misch = (a, b, t) => a.map((v, i) => mi(v, b[i], t));
export const TINTE = '#362316', PAPIER = '#f8ead2', ZINNOBER = '#a7331d';
// Lavuren: [Farbstoff, Deckung, Deckung im Schatten]. T = Herrschaftsfarbe, M = Lasur (Eisen, Ketten), G = Gold und Messing, L = Ocker (Leder, Holz), B = Umbra, U = dunkles Umbra, D = Dunkelblau, H = Haar und Fell, Z = Feuer, S = Haut, P = blankes Papier, N = Gruen, W = graue Wolle, K = blasser Krapp
const STOFF = {
  M: ['#334d75', .48, .85], G: ['#c37e11', .74, .99],
  L: ['#955528', .68, .90], O: ['#ac6e22', .45, .68],
  B: ['#6a3616', .60, .85], U: ['#331b14', .71, .91],
  S: ['#d88b58', .46, .74], P: ['#936439', .04, .31],
  D: ['#1a3862', .71, .91], Z: ['#c2431f', .81, .95],
  N: ['#456233', .62, .83], W: ['#7f6f5f', .31, .62],
  K: ['#96291b', .66, .90], H: ['#693416', .69, .93],
 };
const FARBEN = new Map();
function farben(farbe, papier) { const k = farbe + '|' + papier; let f = FARBEN.get(k); if (!f) { const p = hex(papier), z = { ...STOFF, T: [farbe, .82, 1] }; f = { p: alsHex(p) }; for (const n in z) { const c = hex(z[n][0]); f[n] = alsHex(misch(p, c, z[n][1])); f[n + 2] = alsHex(misch(p, misch(c, hex(TINTE), 0.22), z[n][2])); } FARBEN.set(k, f); } return f; }

// ---------- Teile ----------
// k Tiefe (groesser = naeher), f Lavur, P Vielecke (bilden zusammen eine Flaeche), i Innenzeichnung (fertige Pfade), o: { roh: Ecken behalten, sch: Schattenbreite, str: Schraffur 0..1, kein: ohne Umriss, glatt: Zahl der Glaettungen, dick: Federstaerke }
const teil = (k, f, P, i = '', o = {}) => { const g = { k, f, P: (Array.isArray(P[0]?.[0]) ? P : [P]).filter(p => p.length > 2), i, ...o }; if (g.P.length) teile.push(g); return g; };
const fuge = (g, b, i) => { g.i += i; return g; };
// Vereinigung mehrerer Flaechen: sichtbare Stuecke der Umrisse zu Schleifen verketten. zwickel = Stellen, an denen ein Umriss in den Nachbarn laeuft
function umriss(V, st0) {
  if (V.length === 1) return { S: V, zwickel: [] }; const st = [], zwickel = [], K = V.map(kasten); V.forEach((p, j) => {
    const n = p.length, sicht = p.map(v => { for (let k = 0; k < V.length; k++) { const b = K[k]; if (k !== j && v[0] > b[0] && v[0] < b[2] && v[1] > b[1] && v[1] < b[3] && innen(V[k], v[0], v[1])) return false; } return true; }); if (sicht.every(v => v)) { st.push({ p, zu: 1 }); return; }
    let a = 0; while (a < n && (sicht[a] || !sicht[(a + 1) % n])) a++; if (a >= n) return; for (let i = 1; i <= n;) { while (i <= n && !sicht[(a + i) % n]) i++; const o = []; while (i <= n && sicht[(a + i) % n]) o.push(p[(a + i++) % n]); if (o.length) { const e = a + i; st.push({ p: o, j, w: [p[(e - 1 + n) % n], p[(e + 1) % n], p[(e + 3) % n]] }); } }
  });
  const S = [], off = st.filter(r => (r.zu ? (S.push(r.p), 0) : 1)), weg = (a, b) => hypot(a[0] - b[0], a[1] - b[1]); while (off.length) { let r = off.shift(), l = r.p.slice(); const an = l[0]; for (;;) { const e = l[l.length - 1]; let m = max(weg(e, an) + 0.01, st0 * 2.6), b = -1; if (r.j !== undefined) off.forEach((q, i) => { const d = weg(e, q.p[0]) * (q.j === r.j ? 2 : 1); if (d < m) { m = d; b = i; } }); const vor = r, nun = b < 0 ? st.find(q => q.p[0] === an) : off.splice(b, 1)[0], k = vor.p.length; if (nun && vor.w && k > 3 && nun.p.length > 2) { const a = [e[0] - vor.p[k - 3][0], e[1] - vor.p[k - 3][1]], c = [nun.p[2][0] - nun.p[0][0], nun.p[2][1] - nun.p[0][1]]; if (a[0] * c[0] + a[1] * c[1] < 0.72 * hypot(...a) * hypot(...c)) zwickel.push(vor.w); } if (b < 0) break; r = nun; l = l.concat(r.p); } if (l.length > 5 && flaeche(l) > 0 || l.length > 14) S.push(l); }
  return { S, zwickel };
}
function male(g) {
  const st = max(q * 1.6, SX * 0.016), W = LW * (g.dick || 1), roh = g.roh, V = g.P.map(p => { const d = dicht(richtig(p), roh ? min(st, SX * 0.010) : st, true); return roh ? d : weich(d, g.glatt ?? 2, true); }), { S, zwickel } = umriss(V, st);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of V) for (const v of p) { x0 = min(x0, v[0]); x1 = max(x1, v[0]); y0 = min(y0, v[1]); y1 = max(y1, v[1]); } const gross = hypot(x1 - x0, y1 - y0) / SX, nuancen = stufe > 0 && !g.voll && gross > (schlicht ? 0.30 : karg > 1 ? 0.14 : stufe > 1 ? 0.095 : 0.16);
  let grund = '', hell = '', dunkel = '', tinte = ''; for (const p of S) {
    const n = p.length, N = p.map((_, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), L = N.map(v => v[0] * LX + v[1] * LY); tole = roh ? 0.35 : 1.15; grund += start(p[0]) + zieh([...p, p[0]]) + 'z'; if (g.kein) continue;
    let a = 0; for (let i = 1; i < n; i++) if (L[i] < L[a]) a = i; let e0 = 0; for (let i = 1; i < n; i++) if (L[i] > L[e0]) e0 = i;
    // Sichel entlang des Umrisses: ab Schwelle, aussen o, innen t
    const sichel = (von, z, grenze, o, t, L) => { let s = ''; for (let i = 0; i < n; i++) if (z * L[(von + i) % n] > grenze) { let e = i; while (e + 1 < n && z * L[(von + e + 1) % n] > grenze) e++; if (e - i > 2) { const v = [], h = []; for (let k = i; k <= e; k++) { const j = (von + k) % n, f = sin((k - i) / (e - i) * PI) ** 0.65 * (0.45 + 0.55 * z * L[j]); v.push([p[j][0] + N[j][0] * o * f, p[j][1] + N[j][1] * o * f]); h.push([p[j][0] - N[j][0] * t * f, p[j][1] - N[j][1] * t * f]); } h.reverse(); s += start(v[0]) + zieh(v) + zieh2(h) + 'z'; } i = e; } return s; };
    if (!nuancen) continue; tole = 1.8; if (!'POS'.includes(g.f) && !(g.f === 'M' && g.m) && gross > (schlicht || karg ? 0.30 : 0.19) && g.frei !== 0) hell += sichel(e0, -1, 0.30, 0, SX * (g.frei ?? 0.011) * 1.29, L); if (g.sch !== 0 && !(g.sch < 0.01) && gross > (karg > 1 ? 0.2 : 0.11)) dunkel += sichel(a, 1, 0.34, 0, SX * (g.sch || 0.018) * 1.25, g.seite ? N.map(v => v[0]) : L);
    tole = 0.7; if (stufe > 1 && g.str && karg < 2) { const T = SX * 0.040 * g.str; for (let k = (zuf() * 3 | 0); k < n; k += schlicht || karg ? 5 : 3) if (N[k][0] > (g.seite ? 0.75 : 0.35) && L[k] > 0.4) { const f = T * (0.6 + 0.7 * zuf()) * L[k], dx = -N[k][0] * 0.62 - 0.55, dy = -N[k][1] * 0.62 - 0.05; tinte += `M${zahl(round(p[k][0]), round(p[k][1]))}l${zahl(round(dx * f), round(dy * f))} ${zahl(round(-dx * f + LW * 0.45), round(-dy * f - LW * 0.45))}z`; } }
  }
  if (stufe > 1 && !g.kein && !roh && gross > 0.12 && karg < 2) for (const z of zwickel) tinte += strich(z, 0.55, { spitz: 1 });
  // Der Umriss liegt als Tintenflaeche mit Rand darunter, die Lavur etwas zum Licht hin versetzt darueber: so schwillt die Linie auf der Schattenseite an
  const c = F[g.f] || g.f, id = nuancen ? marke + (nummer++).toString(36) : '', v = W * 0.40; let i = ''; if (hell) i += `<path fill="${F.p}" d="${nah(hell)}"/>`; if (dunkel) i += `<path fill="${F[g.f + 2] || c}" d="${nah(dunkel)}"/>`; i += g.m || ''; tinte += g.i; if (tinte) i += `<path d="${nah(tinte)}"/>`;
  grund = nah(grund); if (g.kein) return ohne(`<path fill="${c}" d="${grund}"/>${i}`); if (!nuancen) return `<path fill="${c}" d="${grund}"/>${i && ohne(i)}`;
  return `<path id="${id}" stroke-width="${ein(W * 1.15)}" d="${grund}"/>${ohne(`<use href="#${id}" x="${round(-LX * v - 0.2)}" y="${round(-LY * v)}" fill="${c}"/>${i}`)}`;
}
// Teilpfade beginnen relativ zum vorigen (alle sind geschlossen): kuerzere Zahlen
const nah = d => { let x = 0, y = 0, n = 0; return d.replace(/M(-?\d+) ?(-?\d+)/g, (m, a, b) => { a = +a; b = +b; const z = n++ ? 'm' + zahl(a - x, b - y) : m; x = a; y = b; return z; }); };
let marke = 'z', nummer = 0; const ein = v => String(round(v * 10) / 10).replace(/^(-?)0\./, '$1.');
const ohne = x => (x.indexOf('<', 1) < 0 && x.indexOf('stroke') < 0 ? x.replace(' ', ' stroke="none" ') : `<g stroke="none">${x}</g>`);
const zieh2 = h => hin(h[0]) + zieh(h);
const flaech = (f, P, rand = 0) => `<path fill="${F[f] || f}"${rand && stufe ? ` stroke="${TINTE}" stroke-width="${ein(LW * 0.45)}"` : ''} d="${(Array.isArray(P[0][0]) ? P : [P]).map(p => start(p[0]) + (p.length > 12 ? zieh(p) : p.slice(1).map(hin).join('')) + 'z').join('')}"/>`; // farbiges Feld in einem Teil

// ---------- Bausteine ----------
// Kette von Kreisen an Knochen: [Knochen, x, y, z, Radius] → je zwei Nachbarn eine Huelle. Taugt fuer jede Verkuerzung
const kette = R => { const k = R.map(r => kugel(P(r[0], r[1], r[2], r[3]), dick(...r))), o = []; for (let i = 0; i < k.length - 1; i++) o.push(huelle(k[i].concat(k[i + 1]))); return o; };
// Roehre: wie kette, aber mit gerade abgeschnittenen Enden (Stulpe, Aermel, Koecher)
const rohr = (R, an = 1, ab = 0) => { const n = R.length, k = R.map((r, i) => (an && !i || ab && i === n - 1 ? ring(r[0], r[2], r[4], r[4], r[1], r[3]) : kugel(P(r[0], r[1], r[2], r[3]), dick(...r)))), o = []; for (let i = 0; i < n - 1; i++) o.push(huelle(k[i].concat(k[i + 1]))); return o; };
// Ringe [y, rx, rz, cx, cz] an einem Knochen → je zwei Nachbarn eine Huelle
const loft = (b, R, n = 12) => { const k = R.map(r => ring(b, r[0], r[1], r[2] ?? r[1], r[3] || 0, r[4] || 0, n)), o = []; for (let i = 0; i < k.length - 1; i++) o.push(huelle(k[i].concat(k[i + 1]))); return o; };
// dem Betrachter zugewandter Bogen eines Rings, a = halber Oeffnungswinkel in Grad
const vorn = (b, y, rx, rz, cx = 0, cz = 0, a = 88, n = 10) => { const m = Math.atan2(zu(b, 0, 0, 1) / rz, zu(b, 1, 0, 0) / rx), r = []; for (let i = 0; i <= n; i++) { const w = m + (i / n * 2 - 1) * a * D; r.push(P(b, cx + cos(w) * rx, y, cz + sin(w) * rz)); } return r; };
// Zierlinie auf der Vorderseite eines Rings: vier Parabeln, in der Mitte am staerksten
function reif(k, b, y, rx, rz, cx = 0, cz = 0, a = 86) {
  const m = Math.atan2(zu(b, 0, 0, 1) / rz, zu(b, 1, 0, 0) / rx), h = a * D / 2, p = (w, f = 1) => P(b, cx + cos(w) * rx * f, y, cz + sin(w) * rz * f), A = p(m - 2 * h), C = p(m - h, 1 / cos(h)), M = p(m), E = p(m + h, 1 / cos(h)), Z = p(m + 2 * h), l = hypot(Z[0] - A[0], Z[1] - A[1]) || 1, w = LW * k * 1.05, nx = -(Z[1] - A[1]) / l * w, ny = (Z[0] - A[0]) / l * w; let s = start(A);
  const z = (c, e) => { const gx = round(c[0]) - px, gy = round(c[1]) - py, ex = round(e[0]) - px, ey = round(e[1]) - py; px += ex; py += ey; s += 'q' + zahl(gx, gy) + (ex < 0 ? '' : ' ') + zahl(ex, ey); }, v = q => [q[0] + nx, q[1] + ny]; z(C, M); z(E, Z); z(v(E), v(M)); z(v(C), A); return s + 'z';
}
const band = (b, y0, x0, z0, y1, x1, z1, cx = 0, cz = 0, a = 90) => vorn(b, y0, x0, z0, cx, cz, a).concat(vorn(b, y1, x1, z1, cx, cz, a).reverse());
// Glocke (Rock, Kragen, Umhang): oberer und unterer Ring mit gleich vielen Punkten. Der sichtbare Saum wird die Unterkante. v = Paare [unten, oben] entlang des Saums
function glocke(o, u) {
  const n = u.length, mt = q => { let x = 0, y = 0; for (const p of q) { x += p[0]; y += p[1]; } return [x / q.length, y / q.length]; }, mo = mt(o), mu = mt(u); let ax = mu[0] - mo[0], ay = mu[1] - mo[1]; const al = hypot(ax, ay); if (al < SX * 0.03) { ax = 0; ay = 1; } else { ax /= al; ay /= al; } // Fallrichtung im Bild
  const sx = p => p[0] * ay - p[1] * ax, fy = p => p[0] * ax + p[1] * ay; let l = 0, r = 0; for (let i = 1; i < n; i++) { if (sx(u[i]) < sx(u[l])) l = i; if (sx(u[i]) > sx(u[r])) r = i; } const w = s => { const k = []; for (let i = l; ; i = (i + s + n) % n) { k.push(i); if (i === r) break; } return k; }, m = k => k.reduce((a, i) => a + u[i][2] + fy(u[i]) / SX * 0.6, 0) / k.length, a = w(1), b = w(-1), k = m(a) > m(b) ? a : b;
  const h = huelle([...o, u[l], u[r]]), il = h.indexOf(u[l]), ir = h.indexOf(u[r]); let oben = []; if (il >= 0 && ir >= 0) { const g = (a, b) => { const p = []; for (let i = (a + 1) % h.length; i !== b; i = (i + 1) % h.length) p.push(h[i]); return p; }, x = g(ir, il), y = g(il, ir).reverse(); oben = x.length >= y.length ? x : y; }
  return { P: k.map(i => u[i]).concat(oben), v: k.map(i => [u[i], o[i]]) };
}
const zw = (p, t) => [mi(p[0][0], p[1][0], t), mi(p[0][1], p[1][1], t)];
// Falten: vom Saum hoch, ausgeduennt. Saumstreifen: Feld zwischen t0 und t1
const falten = (g, von = 0.03, bis = 0.7, jede = 2, k = 0.6) => { if (!stufe) return ''; let s = ''; for (let i = 1; i < g.v.length - 1; i += jede) { const e = bis * (0.65 + 0.35 * zuf()), a = zw(g.v[i], von), c = zw(g.v[i], e), m = zw(g.v[i], e * 0.5); m[0] += SX * 0.004 * (zuf() - 0.5) * 3; s += strich([a, m, c], k * (0.8 + 0.3 * zuf()), { spitz: 1 }); } return s; };
const streif = (g, t0, t1) => weich(dicht(g.v.map(p => zw(p, t0)), SX * 0.03, false), 1, false).concat(weich(dicht(g.v.map(p => zw(p, t1)), SX * 0.03, false), 1, false).reverse());
// Kettengeflecht: versetzte Reihen kurzer Striche. Jede Reihe ist eine breite, gestrichelte Linie, das kostet kaum Platz
function ringe(P, dichte = 1) {
  if (stufe < 2 || schlicht && dichte !== 1.05) return ''; let y0 = 1e9, y1 = -1e9; for (const p of P) for (const v of p) { y0 = min(y0, v[1]); y1 = max(y1, v[1]); }
  const s = SX * 0.031 / dichte, rand = SX * 0.006; let d = '', z = 0; for (let y = y0 + s * 0.6; y < y1 - rand; y += s * 0.80, z++) {
    const I = []; for (const p of P) { let a = 1e9, e = -1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const u = p[i], v = p[j]; if ((u[1] > y) !== (v[1] > y)) { const x = (v[0] - u[0]) * (y - u[1]) / (v[1] - u[1]) + u[0]; a = min(a, x); e = max(e, x); } } if (e > a) I.push([a + rand, e - rand]); }
    I.sort((a, b) => a[0] - b[0]); let c = null; const zu = () => { if (!c) return; const v = (z % 2 ? 0.5 : 0) * s, x = Math.ceil((c[0] - v) / s) * s + v; if (c[1] > x) d += `M${zahl(round(x), round(y))}h${round(c[1] - x)}`; }; for (const i of I) if (c && i[0] < c[1] + s) c[1] = max(c[1], i[1]); else { zu(); c = i; } zu();
  }
  return d ? `<path fill="none" stroke="${TINTE}" stroke-width="${round(s * 0.34)}" stroke-dasharray="${round(LW * 0.42 * 10) / 10} ${round((s - LW * 0.42) * 10) / 10}" d="${d}"/>` : '';
}

// ==================== TRACHTEN ====================
// Kleidung je Truppe, abgelesen an js/render/figures/troops.js. Stoffe siehe STOFF. rock [Stoff, Saum, Weite, Saumstreifen], aermel [Stoff, Laenge], stiefel Hoehe, gugel [Stoff, auf, Zipfel]
const TR = {
  militia: { top: 'O', rock: ['O', 0.300, 0.66], hose: 'W', stiefel: ['L', 0.14], gugel: ['B', 0], kopf: 'filz', haar: 'kurz', bart: 'kurz', tasche: 1 },
  archer: { top: 'W', rock: ['W', 0.300, 0.68, 'T'], bahn: 'vh', hose: 'M', stiefel: ['L', 0.18], gugel: ['T', 1, 'schwanz'], aermel: ['P', 1], koecher: 1, schaerpe: 'L', hand: 'L' },
  xbowman: { top: 'B', w: 1.05, aermel: ['O', 1], rock: ['B', 0.285, 0.72, 'T'], bahn: 'v', hose: 'M', stiefel: ['L', 0.18], kragen: 'M', kopf: 'eisenhut', haar: 'kurz', bart: 'schnauz', tartsche: 1, bolzen: 1, hand: 'L' },
  pavisier: { top: 'B', w: 1.04, aermel: ['O', 1], rock: ['B', 0.280, 0.74, 'T'], bahn: 'v', hose: 'M', stiefel: ['L', 0.18], kragen: 'M', kopf: 'eisenhut', haar: 'kurz', bart: 'schnauz', pavese: 1, bolzen: 1, hand: 'L' },
  spearman: { top: 'T', aermel: ['M', 1], rock: ['T', 0.285, 0.72, 'G'], bahn: 'h', hose: 'M', stiefel: ['L', 0.18], kragen: 'M', kopf: 'eisenhut', bruenne: 1, bart: 'voll', hand: 'L' },
  pikeman: { top: 'M', ketten: 1, w: 1.10, arm: 1.12, aermel: ['M', 1], rock: ['M', 0.290, 0.66], hose: 'M', schiene: 1, stiefel: ['B', 0.09], kragen: 'M', kopf: 'eisenhut', bruenne: 1, bart: 'schnauz', wappenrock: 1, hand: 'L' },
  halberdier: { top: 'M', ketten: 1, w: 1.10, arm: 1.14, aermel: ['M', 1], rock: ['M', 0.285, 0.70], hose: 'M', schiene: 1, stiefel: ['B', 0.12], kragen: 'M', kopf: 'eisenhut', bruenne: 1, bart: 'voll', wappenrock: 1, hand: 'L' },
  maceman: { top: 'L', w: 1.08, arm: 1.14, aermel: ['W', 0.55], rock: ['B', 0.300, 0.75], bahn: 'h', hose: 'M', stiefel: ['L', 0.20], kopf: 'nasal', haar: 'kurz', bart: 'voll', schulter: 'B', hand: 'L', nieten: 1 },
  swordsman: { top: 'O', w: 1.12, arm: 1.16, aermel: ['M', 1], ketten: 1, rock: ['O', 0.200, 0.85, 'T'], bahn: 'h', hose: 'M', schiene: 1, stiefel: ['B', 0.09], kragen: 'M', kopf: 'topfhelm', schulter: 'M', hand: 'M' },
  lightcav: { top: 'L', w: 1.02, arm: 1.04, aermel: ['O', 1], rock: ['L', 0.300, 0.72, 'T'], bahn: 'h', hose: 'B', stiefel: ['L', 0.20], kopf: 'filz', haar: 'kurz', bart: 'kurz', schaerpe: 'L', speere: 1, hand: 'L' },
  knight: { top: 'T', w: 1.10, arm: 1.14, aermel: ['M', 1], ketten: 1, rock: ['T', 0.270, 0.78], hose: 'M', schiene: 1, stiefel: ['M', 0.09], kragen: 'M', kopf: 'visier', hand: 'M' },
  monk: { top: 'B', w: 1.06, bauch: 0.55, aermel: ['B', 1], weit: 1, rock: ['B', 0.105, 0.90], hose: 'S', barfuss: 1, gugel: ['M', 0], kopf: 'tonsur', bart: 'voll', guertel: 'P', strick: 1 },
  ladder: { top: 'W', aermel: ['O', 0.6], rock: ['W', 0.300, 0.66, 'T'], bahn: 'vh', hose: 'M', stiefel: ['L', 0.17], kopf: 'eisenhut', haar: 'kurz', bart: 'schnauz', hand: 'L' },
  engineer: { top: 'B', aermel: ['P', 0.65], rock: ['B', 0.300, 0.66, 'T'], bahn: 'h', hose: 'M', stiefel: ['L', 0.18], schurz: ['L', 0.21, 1], kopf: 'kranz', bart: 'voll' },
  sapper: { top: 'B', aermel: ['B', 0.7], rock: ['B', 0.300, 0.66, 'T'], bahn: 'h', hose: 'M', stiefel: ['B', 0.22], gugel: ['M', 1, 'spitz'], schurz: ['L', 0.26], bart: 'voll', hand: 'L' },
  ranger: { top: 'N', aermel: ['N', 1], rock: ['N', 0.300, 0.68, 'T'], bahn: 'vh', hose: 'M', stiefel: ['L', 0.22], gugel: ['N', 1, 'spitz'], umhang: ['N', 0.28, 'laub'], koecher: 1, schaerpe: 'L', bart: 'kurz', hand: 'L' },
  javelin: { top: 'P', arm: 1.06, aermel: ['S', 0], rock: ['P', 0.325, 0.95, 'T'], bahn: 'h', hose: 'S', stiefel: ['L', 0.17], kopf: 'binde', haar: 'wild', bart: 'spitz', speere: 1, stulpen: 'L' },
  axeman: { top: 'K', w: 1.14, arm: 1.22, aermel: ['S', 0], rock: ['K', 0.290, 0.78, 'T'], bahn: 'vh', hose: 'M', stiefel: ['H', 0.21], kragen: 'H', kopf: 'baer', bart: 'lang', schaerpe: 'L', stulpen: 'B', hand: 'L' },
  firebug: { top: 'U', aermel: ['U', 0.8], rock: ['U', 0.300, 0.66, 'T'], bahn: 'h', hose: 'U', stiefel: ['L', 0.18], gugel: ['M', 0], schurz: ['L', 0.24, 1], kopf: 'kahl', haar: 'wild', bart: 'spitz', topf: 1, hand: 'L' },
  climber: { top: 'M', w: 0.96, aermel: ['M', 1], rock: ['M', 0.335, 0.55, 'T'], bahn: 'vh', hose: 'U', stiefel: ['B', 0.14], gugel: ['U', 1, 'spitz'], tuch: 'B', seil: 1, schaerpe: 'L', hand: 'L' },
  banner: { top: 'O', w: 1.04, aermel: ['M', 1], rock: ['O', 0.265, 0.82, 'T'], bahn: 'v', hose: 'M', stiefel: ['L', 0.18], kragen: 'M', kopf: 'nasal', haar: 'lang', bart: 'spitz', umhang: ['B', 0.30], hand: 'L' },
  medic: { top: 'P', aermel: ['O', 0.7], rock: ['P', 0.290, 0.75, 'T'], bahn: 'h', hose: 'B', stiefel: ['L', 0.17], gugel: ['N', 0], schurz: ['P', 0.17, 1], kopf: 'kopftuch', bart: 'kurz', ranzen: 1, schaerpe: 'L' },
  lord: { top: 'T', w: 1.08, aermel: ['T', 1], rock: ['T', 0.185, 0.88, 'G'], hose: 'U', stiefel: ['L', 0.20], umhang: ['T', 0.10, 'pelz'], kragen: 'P', kopf: 'krone', haar: 'lang', bart: 'voll', guertel: 'G' },
  bandit: { top: 'L', w: 1.05, aermel: ['P', 0.5], rock: ['L', 0.305, 0.72], hose: 'B', stiefel: ['L', 0.17], kragen: 'H', kopf: 'kopftuch', tuchfarbe: 'M', bart: 'voll', schaerpe: 'B' },
  poacher: { top: 'O', aermel: ['O', 1], rock: ['O', 0.285, 0.78], hose: 'B', stiefel: ['L', 0.20], gugel: ['B', 0], kopf: 'filz', feder: 1, haar: 'lang', bart: 'voll', koecher: 1 },
};

// ==================== DER MENSCH ====================
let d0 = 0, dH = 0, dB = 0, griffe = [];    // Tiefe von Rumpf, Kopf, Becken; Schaefte, an denen Haende liegen: [Tiefe, Punkt a, Punkt b]
const ECK = [[B.SFL, B.SFR], [B.SFR, B.SBR], [B.SBR, B.SBL], [B.SBL, B.SFL]];
const rockpunkt = (a, x, y, z) => { if (y < 0.185) return P2(B.RBL, B.RBR, 0.5 - 0.5 * cos(a), x, y, z); const k = (((a / D - 45) % 360) + 360) % 360, i = floor(k / 90); return P2(ECK[i][0], ECK[i][1], k / 90 - i, x, y, z); };
const rockring = (y, w, weite, f, fo = 1, n = 36) => { const t = max(0, (0.5 - y) / 0.45), e = t ** 0.85 * weite * (0.066 + 0.030 * min(1, t)), rx = 0.098 * (0.4 + 0.6 * w) + 0.036 * f + e, rz = 0.080 + 0.045 * f + e + 0.005 * t, r = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, v = sin(a * 7 + 0.9 + 0.8 * sin(a * 2)), k = 1 + 0.050 * fo * min(1, t * 2) * v; r.push(rockpunkt(a, cos(a) * rx * k, y - 0.007 * fo * v, 0.018 * f + sin(a) * rz * k)); } return r; };

function rumpf(W) {
  const w = W.w || 1, f = W.bauch || 0, z = 0.012 * f, T = B.TOR, R = [[0.470, 0.094 * w + 0.032 * f, 0.078 + 0.04 * f, 0, z * 1.6], [0.505, 0.096 * w + 0.036 * f, 0.078 + 0.045 * f, 0, z * 1.8], [0.565, 0.100 * w + 0.026 * f, 0.081 + 0.036 * f, 0, z * 1.4], [0.640, 0.121 * w + 0.006 * f, 0.090 + 0.01 * f, 0, 0.005], [0.692, 0.130 * w, 0.075, 0, -0.003], [0.722, 0.085 * w, 0.056, 0, -0.003]];
  const q4 = loft(T, R), vz = zu(T, 0, 0, 1); let i = '', m = '';
  if (stufe) { // Falten am Guertel und unter der Achsel
    if (W.ketten && W.top === 'M') m = ringe(q4);
    else if (W.nieten) { for (const [x, y] of [[-0.06, 0.545], [0, 0.545], [0.06, 0.545], [-0.07, 0.60], [0, 0.60], [0.07, 0.60], [-0.07, 0.65], [0.07, 0.65]]) if (vz > 0.1) i += tupf(P(T, x, y, 0.09), SX * 0.0055); for (const y of [0.572, 0.625]) i += reif(0.45, T, y, 0.108 * w, 0.087, 0, 0, 75); }
    else { const n = stufe > 1 ? 4 : 2; for (let k = 0; k < n; k++) { const a = (k / (n - 1) * 2 - 1) * 58, mm = Math.atan2(vz / 0.08, zu(T, 1, 0, 0) / 0.1) + a * D, u = P(T, cos(mm) * 0.094 * w, 0.515, sin(mm) * 0.078 + z), o = P(T, cos(mm) * (0.112 * w), 0.575 + 0.03 * (k % 2), sin(mm) * 0.088 + z); i += strich([u, [mi(u[0], o[0], 0.5) + SX * 0.003, mi(u[1], o[1], 0.5)], o], 0.55, { spitz: 1 }); } }
  }
  if (W.kreuz && vz > 0.05) { const e = (x, y) => P(T, x, y, 0.098 - x * x * 3), k = 0.017; m += flaech('P', [[e(-k, 0.545), e(k, 0.545), e(k, 0.600), e(0.060, 0.600), e(0.060, 0.634), e(k, 0.634), e(k, 0.672), e(-k, 0.672), e(-k, 0.634), e(-0.060, 0.634), e(-0.060, 0.600), e(-k, 0.600)]]); }
  teil(d0 + 0.050, W.top, q4, i, { m, str: 1, sch: 0.026 });
  if (W.wappenrock) { const b = vz > 0 ? 1 : -1, p = a => a.map(([x, y]) => P(T, x, y, b * (0.094 - x * x * 2.2))); teil(d0 + 0.051, 'T', p([[-0.082, 0.50], [0.082, 0.50], [0.086, 0.58], [0.100, 0.655], [0.072, 0.690], [-0.072, 0.690], [-0.100, 0.655], [-0.086, 0.58]]), stufe > 1 ? strich(p([[-0.03, 0.50], [-0.036, 0.56], [-0.05, 0.60]]), 0.5, { spitz: 1 }) + strich(p([[0.04, 0.50], [0.036, 0.56], [0.05, 0.61]]), 0.5, { spitz: 1 }) : '', { str: 0.8 }); }
  if (W.bahn && abs(vz) > 0.15 && W.bahn.includes(vz > 0 ? 'v' : 'h')) { const b = vz > 0 ? 1 : -1, p = (x, y) => P(T, x * w, y, b * ((y < 0.6 ? 0.088 : 0.094) - x * x * 2.2)); teil(d0 + 0.051, 'T', [p(-0.032, 0.50), p(0.032, 0.50), p(0.034, 0.60), p(0.034, 0.690), p(-0.034, 0.690), p(-0.034, 0.60)], '', { glatt: 1, dick: 0.7, sch: 0.008, frei: 0.004 }); }
  if (W.schaerpe) { const e = W.schaerpe === 'L' ? 1 : -1, C = [[-0.118, 0.700, 0.034], [-0.070, 0.668, 0.092], [0.020, 0.585, 0.100], [0.094, 0.505, 0.066]], b = W.schaerpe === 'L' ? 0.013 : 0.020; if (vz > -0.2) teil(d0 + 0.052, W.schaerpe, C.map(p => P(T, e * p[0], p[1] - b, p[2])).concat(C.map(p => P(T, e * p[0], p[1] + b, p[2])).reverse()), '', { glatt: 1, sch: 0.010, dick: 0.8 }); }
  if (W.seil) for (const k of [0, 1]) { const c = []; for (let j = 0; j <= 14; j++) { const t = (j / 14 - 0.02) * TAU; c.push([0.045 + cos(t) * 0.110 - k * 0.016, 0.590 + sin(t) * 0.135, sin(t + 0.5) * 0.118 + (k - 0.5) * 0.02]); } const p = c.map(v => P(T, ...v)); const l = p.filter(v => v[2] > d0 - 0.03); if (l.length > 3) teil(d0 + 0.053 + k * 0.001, 'O', kordel(l, 0.010), '', { sch: 0, dick: 0.8, glatt: 0 }); }
  // Hals
  if (W.kopf !== 'topfhelm' && W.kopf !== 'visier') teil(min(dH, d0) + 0.052, 'S', kette([[T, 0, 0.705, -0.004, 0.036], [B.HEAD, 0, 0.775, 0, 0.036]]), '', { sch: 0.014 });
}
// dickes Band entlang einer Linie als Vieleck
const kordel = (p, r) => { const d = weich(dicht(p, SX * 0.02, false), 1, false), l = [], e = []; for (let i = 0; i < d.length; i++) { const a = d[max(0, i - 1)], b = d[min(d.length - 1, i + 1)], k = hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[1] - a[1]) / k * r * SX, y = -(b[0] - a[0]) / k * r * SX; l.push([d[i][0] + x, d[i][1] + y]); e.push([d[i][0] - x, d[i][1] - y]); } return l.concat(e.reverse()); };

function rock(W) {
  const [f, saum, weite, rand] = W.rock, w = W.w || 1, b = W.bauch || 0, oben = rockring(0.500, w, weite, b, 0), kb = dB + 0.045; let u = rockring(saum, w, weite, b), mitte = null;
  if (saum < 0.2) mitte = rockring(0.255, w, weite, b, 0.5); const g = glocke(mitte || oben, u), g2 = mitte && glocke(oben, mitte);
  teil(dB - 0.115, f === 'P' ? 'P2' : f + 2, huelle(u.concat(mitte || oben)), '', { sch: 0, voll: 1, dick: 0.8 }); // Innenseite hinten
  let i = '', m = ''; if (rand) { m += flaech(rand, [streif(g, 0.012, saum < 0.2 ? 0.20 : 0.11)], 1); } if (f === 'M') m += ringe(g2 ? [g.P, g2.P] : [g.P]); else { i += falten(g, rand ? (saum < 0.2 ? 0.22 : 0.13) : 0.02, g2 ? 1 : 0.8, stufe > 1 ? 3 : 5); if (g2) i += falten(g2, 0, 0.75, 4); }
  teil(kb, f, g2 ? [g.P, g2.P] : g.P, i, { m, str: 1.1, sch: 0.034, glatt: 1, seite: 1 });
  if (W.wappenrock) { const vz = zu(B.PEL, 0, 0, 1) > 0 ? 90 : 270, o = [], n = []; for (let j = 0; j <= 6; j++) { const a = (vz + (j / 6 - 0.5) * 62) * D, t = max(0, (0.5 - 0.225) / 0.45), e = t ** 0.8 * weite * 0.105 + 0.008; n.push(rockpunkt(a, cos(a) * (0.098 + e), 0.225 + (j % 2) * 0.008, sin(a) * (0.082 + e))); o.push(rockpunkt(a, cos(a) * 0.104, 0.5, sin(a) * 0.088)); } const v = n.map((p, j) => [p, o[j]]), h = { v }; teil(kb + 0.001, 'T', n.concat(o.reverse()), falten(h, 0.1, 0.8, 2), { glatt: 1, m: flaech('P', [streif(h, 0.012, 0.09)], 1), str: 0.8 }); }
  { const vz = zu(B.PEL, 0, 0, 1); if (W.bahn && abs(vz) > 0.15 && W.bahn.includes(vz > 0 ? 'v' : 'h')) { const o = [], n = [], yu = saum + (rand ? 0.02 : 0.004), t = (0.5 - yu) / 0.45, e = t ** 0.8 * weite * 0.105 + 0.008, k = 0.4 + 0.6 * w; for (let j = 0; j <= 4; j++) { const a = ((vz > 0 ? 90 : 270) + (j / 4 - 0.5) * 34) * D; n.push(rockpunkt(a, cos(a) * (0.098 * k + e), yu, sin(a) * (0.082 + e))); o.push(rockpunkt(a, cos(a) * 0.104 * k, 0.5, sin(a) * 0.088)); } teil(kb + 0.001, 'T', n.concat(o.reverse()), '', { glatt: 1, dick: 0.7, sch: 0.010, frei: 0.004 }); } } // Farbbahn des Waffenrocks
  if (W.schurz) { const [sf, sh, latz] = W.schurz, o = [], n = []; for (let j = 0; j <= 8; j++) { const a = (90 + (j / 8 - 0.5) * 116) * D, t = (0.5 - max(sh, saum)) / 0.45, e = t ** 0.8 * weite * 0.108 + 0.009; n.push(rockpunkt(a, cos(a) * (0.092 + e), sh - (j % 2) * 0.006, sin(a) * (0.078 + e))); o.push(rockpunkt(a, cos(a) * 0.102, 0.5, sin(a) * 0.086)); }
    if (zu(B.PEL, 0, 0, 1) > -0.35) { const v = n.map((p, j) => [p, o[j]]).filter(p => p[0][2] > dB - 0.06), h = { v }; if (v.length > 3) teil(kb + 0.002, sf, v.map(p => p[0]).concat(v.map(p => p[1]).reverse()), falten(h, 0.03, 0.75, 2), { glatt: 1, str: 0.8 }); if (latz && zu(B.TOR, 0, 0, 1) > 0) { const e = (x, y) => P(B.TOR, x, y, 0.099 - x * x * 2.6); teil(d0 + 0.051, sf, [e(-0.085, 0.50), e(0.085, 0.50), e(0.074, 0.60), e(0.062, 0.655), e(-0.062, 0.655), e(-0.074, 0.60)], W.armbinde && stufe ? strich([e(0, 0.565), e(0.004, 0.60), e(0, 0.64)], 0.8) + strich([e(0, 0.585), e(0.026, 0.612)], 1.3) + strich([e(0, 0.592), e(-0.026, 0.618)], 1.3) + strich([e(0, 0.61), e(0.018, 0.638)], 1.1) : '', { glatt: 1, str: 0.6 }); } } }
  // Guertel
  const gz = 0.018 * b, gb = band(B.TOR, 0.484, 0.104 * (0.4 + 0.6 * w) + 0.040 * b, 0.088 + 0.048 * b, 0.512, 0.102 * (0.4 + 0.6 * w) + 0.040 * b, 0.086 + 0.048 * b, 0, gz); let gi = ''; if (stufe && !W.strick && zu(B.TOR, 0, 0, 1) > 0.1) { const c = P(B.TOR, 0, 0.498, 0.092 + 0.048 * b + gz), r = SX * 0.015; gi = strich([[c[0] - r, c[1] - r], [c[0] + r, c[1] - r], [c[0] + r, c[1] + r], [c[0] - r, c[1] + r], [c[0] - r, c[1] - r]], 0.7, { eckig: 1, von: 0.8 }); }
  teil(d0 + 0.0535, W.guertel || 'L', gb, gi, { glatt: 1, sch: 0.008, dick: 0.8, frei: 0.004 });
  if (W.strick) { const s = [P(B.PEL, -0.050, 0.485, 0.125 + 0.03 * b), P(B.PEL, -0.056, 0.40, 0.150 + 0.03 * b), P(B.PEL, -0.054, 0.29, 0.188)]; teil(d0 + 0.054, 'P', kordel(s, 0.0075), stufe ? tupf(s[1], SX * 0.012) + tupf(s[2], SX * 0.013) : '', { sch: 0, dick: 0.8, glatt: 0 }); }
  if (W.tasche || W.ranzen || W.topf || W.bolzen) { const x = W.tasche ? -0.095 : 0.135, z = W.tasche ? 0.060 : 0.02, c = P(B.PEL, x, 0.43, z), r = W.ranzen ? 0.052 : W.topf ? 0.034 : 0.030, k = c[2] > dB ? kb + 0.004 : dB - 0.05; if (W.ranzen) teil(k, 'L', huelle([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, h]) => P(B.PEL, x, 0.41 + h * 0.056, z + a * 0.060))), strich([P(B.PEL, x, 0.440, z - 0.062), P(B.PEL, x, 0.418, z), P(B.PEL, x, 0.440, z + 0.062)], 0.7), { glatt: 1 }); else if (W.topf) teil(k, 'L', kette([[B.PEL, x, 0.375, z, 0.026], [B.PEL, x, 0.402, z, 0.036], [B.PEL, x, 0.432, z, 0.022]])); else teil(k, 'L', kette([[B.PEL, x, 0.392, z, r * 0.9], [B.PEL, x, 0.440, z, r * 0.62]]), strich([P(B.PEL, x - 0.02, 0.418, z + 0.02), P(B.PEL, x + 0.02, 0.418, z + 0.02)], 0.6)); }
}

function bein(W, s) {
  const [T, S, Fu] = s > 0 ? [B.THL, B.SHL, B.FTL] : [B.THR, B.SHR, B.FTR], x = s * 0.063, k = W.arm > 1.1 ? 1.05 : 1, hf = Array.isArray(W.hose) ? W.hose[s > 0 ? 0 : 1] : W.hose, nah = P(T, x, 0.33, 0)[2] - dB, kk = dB - 0.075 + kl(nah, -0.12, 0.12) * 0.25, [sf, sh] = W.stiefel || ['S', 0];
  const O = [[T, x * 0.80, 0.430, 0, 0.056 * k], [T, x * 0.97, 0.320, 0, 0.047 * k], [T, x, 0.245, 0.003, 0.038 * k], [S, x, 0.185, -0.007, 0.040 * k], [S, x, 0.115, -0.003, 0.030 * k], [S, x, 0.055, 0, 0.0245 * k]]; let i = '';
  if (stufe > 1 && !(W.schiene)) { const kn = P(S, x, 0.232, 0.03), a = quer(S, 0, 0, 1) * SX; i += strich([[kn[0] - a * 0.030, kn[1] - SX * 0.012], [kn[0] - a * 0.004, kn[1] + SX * 0.002], [kn[0] - a * 0.026, kn[1] + SX * 0.012]], 0.45); }
  const K = kette(O); teil(kk, hf, K, i, { sch: 0.020, m: hf === 'M' && W.ketten ? ringe(K, 0.95) : '' });
  if (W.schiene) { const g = kette([[S, x, 0.222, 0.006, 0.040 * k], [S, x, 0.185, -0.004, 0.043 * k], [S, x, 0.115, 0, 0.033 * k], [S, x, 0.062, 0.002, 0.029 * k]]), kn = kugel(P(S, x, 0.240, 0.012), dick(S, x, 0.240, 0.012, 0.043)), v = quer(S, 0, 0, 1); teil(kk + 0.001, 'M', g, stufe > 1 ? strich([P(S, x, 0.205, 0.030), P(S, x, 0.07, 0.022)], 0.4) : '', { frei: 0.016 }); if (stufe) teil(kk + 0.002, 'M', kn, tupf(P(S, x + s * 0.01, 0.240, 0.03 * v), SX * 0.005), { frei: 0.018 }); }
  if (sh > 0.1) { const c = O.filter(r => r[0] === S && r[2] < sh - 0.02).map(r => [r[0], r[1], r[2], r[3], r[4] + 0.005]); c.unshift([S, x, sh, -0.005, (sh > 0.15 ? 0.040 : 0.033) * k + 0.007]); let e = ''; if (stufe) e = reif(0.5, S, sh - 0.020, (sh > 0.15 ? 0.043 : 0.036) * k + 0.004, (sh > 0.15 ? 0.045 : 0.037) * k + 0.004, x, -0.005, 84, 5) + (stufe > 1 && sf !== 'H' ? strich([P(S, x + s * 0.02, 0.10, 0.02), P(S, x, 0.085, 0.03), P(S, x - s * 0.015, 0.09, 0.02)], 0.45) : ''); if (sf === 'H' && stufe) for (let j = 0; j < 6; j++) { const a = P(S, x + (j % 3 - 1) * 0.022, sh - 0.02 - j * 0.017, 0.025); e += strich([a, [a[0] + SX * 0.003, a[1] + SX * 0.022]], 0.5, { spitz: 1 }); } teil(kk + 0.003, sf, rohr(c), e, { sch: 0.016 }); }
  // Schuh mit schmaler Spitze
  const g = teil(kk + (nah > 0 ? 0.006 : 0.005), W.barfuss ? 'S' : sf, kette([[Fu, x, 0.052, 0.000, 0.024], [Fu, x, 0.022, -0.026, 0.021], [Fu, x, 0.019, 0.042, 0.021], [Fu, x + s * 0.004, 0.011, W.barfuss ? 0.080 : 0.106, W.barfuss ? 0.012 : 0.0055]]), '', { sch: 0.012 });
  if (stufe) { if (W.barfuss) g.i += strich([P(Fu, x - s * 0.02, 0.03, 0.03), P(Fu, x, 0.044, 0.035), P(Fu, x + s * 0.022, 0.02, 0.035)], 0.9) + strich([P(Fu, x - s * 0.018, 0.05, -0.01), P(Fu, x + s * 0.022, 0.046, -0.01)], 0.8); else g.i += strich([P(Fu, x + s * 0.004, 0.066, 0.022), P(Fu, x + s * 0.012, 0.045, 0.028), P(Fu, x + s * 0.022, 0.022, 0.010)], 0.5); }
}

function arm(W, s) {
  const [U, A] = s > 0 ? [B.UAL, B.FAL] : [B.UAR, B.FAR], k = W.arm || 1, w = W.w || 1, x = s * 0.127 * (0.6 + 0.4 * w), [f, len] = W.aermel || [W.top, 1], y0 = len > 0.95 ? 0.400 : 0.680 - 0.29 * len, g = len > 0 ? 0.004 : 0, nackt = 'S';
  const pt = [[U, x * 0.985, 0.690, 0, 0.040 * k + g], [U, x, 0.655, 0, 0.0445 * k + g], [U, x, 0.590, 0, 0.0385 * k + g], [U, x, 0.533, 0, 0.0325 * k + g], [A, x, 0.528, 0, 0.0325 * k + g], [A, x, 0.468, 0, 0.0330 * k + g], [A, x, 0.402, 0, 0.0235 * k + g]];
  const h = P(A, x, 0.378, 0.004), e = P(A, x, 0.53, 0), kU = P(U, x, 0.60, 0)[2], tief = mi(e[2], h[2], 0.6), kopfnah = hypot(h[0] - P(B.HEAD, 0, 0.85, 0)[0], h[1] - P(B.HEAD, 0, 0.85, 0)[1]) < SX * 0.2;
  let kA = tief > d0 + 0.02 ? max(tief, d0 + 0.066) : tief, kO = kU > d0 ? max(kU, d0 + 0.064) : min(kU, d0 - 0.02); if (kopfnah && tief > dH && tief < dH + 0.13) kA = max(kA, dH + 0.02);
  const griff = griffe.map(q => { const vx = q[2][0] - q[1][0], vy = q[2][1] - q[1][1], l = hypot(vx, vy) || 1, t = kl(((h[0] - q[1][0]) * vx + (h[1] - q[1][1]) * vy) / l / l, 0, 1); return { k: q[0], d: hypot(q[1][0] + vx * t - h[0], q[1][1] + vy * t - h[1]) / SX, x: vx / l, y: vy / l }; }).filter(q => q.d < 0.045).sort((a, b) => a.d - b.d)[0];
  const eins = (kA > d0) === (kO > d0) || abs(kA - kO) < 0.03, teilA = pt.filter(r => r[2] >= y0 - 0.001), rest = pt.filter(r => r[2] < y0 - 0.001), i0 = [];
  // Falten am Ellbogen
  let fa = ''; if (stufe > 1 && f !== 'M' && len > 0.5) { const o = P(U, x, 0.60, 0), a = [e[0] - o[0], e[1] - o[1]], l = hypot(...a) || 1, n = [-a[1] / l, a[0] / l], r = SX * 0.030; for (const t of [0.80, 0.98]) { const c = [mi(o[0], e[0], t), mi(o[1], e[1], t)]; fa += strich([[c[0] - n[0] * r, c[1] - n[1] * r], [c[0], c[1] + r * 0.25], [c[0] + n[0] * r * 0.5, c[1] + n[1] * r * 0.5]], 0.5); } }
  const stoff = (kk, R, stf, i = '') => { if (R.length > 1) { const K = kette(R); teil(kk, stf, K, i, { sch: 0.018, m: stf === 'M' && W.ketten ? ringe(K, 1.05) : '' }); } }, knick = R => { const o = R.filter(r => r[0] === U), a = R.filter(r => r[0] === A); return [o, a]; };
  const ruf = (R, stf, i) => { if (R.length < 2) return; if (eins) stoff(max(kA, kO), R, stf, i); else { const [o, a] = knick(R); stoff(kO, o, stf); if (a.length > 1) stoff(kA, a, stf, i); } };
  if (rest.length) { const l = teilA[teilA.length - 1]; rest.unshift([y0 > 0.531 ? U : A, x, min(y0 + 0.012, 0.69), 0, 0.033 * k]); ruf(rest.map(r => [r[0], r[1], r[2], r[3], r[4] - g]), nackt); if (l && len > 0) teilA.push([y0 > 0.531 ? U : A, x, y0, 0, l[4] + 0.003]); }
  if (W.weit) { const M4 = [A, x, 0.44, -0.004, 0.046], N4 = [A, x, 0.408, -0.022, 0.060]; teilA.splice(teilA.length - 1, 1, M4, N4); fa += reif(0.7, A, 0.392, 0.05, 0.055, x, -0.015, 80, 6); }
  if (len > 0) { ruf(teilA, f, fa); if (rest.length && stufe) { const b = y0 > 0.531 ? U : A, kk = eins ? max(kA, kO) : b === U ? kO : kA; teil(kk + 0.001, f, band(b, y0 - 0.008, 0.042 * k, 0.043 * k, y0 + 0.014, 0.044 * k, 0.045 * k, x, 0), '', { glatt: 1, sch: 0.008, dick: 0.8 }); } }
  const kk = eins ? max(kA, kO) : kA;
  if (W.stulpen) teil(kk + 0.002, W.stulpen, rohr([[A, x, 0.460, 0, 0.0365 * k], [A, x, 0.410, 0, 0.030 * k]], 1, 1), stufe ? reif(0.5, A, 0.440, 0.036 * k, 0.037 * k, x, 0, 70, 4) + reif(0.5, A, 0.425, 0.034 * k, 0.035 * k, x, 0, 70, 4) : '', { dick: 0.9 });
  if (W.armbinde) teil((eins ? max(kA, kO) : kO) + 0.002, 'T', band(U, 0.590, 0.046, 0.047, 0.622, 0.049, 0.050, x, 0), '', { glatt: 1, dick: 0.8 });
  if (W.schulter) { const r = 0.055 * k, ks = (kO > d0 ? kO : d0 - 0.015) + 0.003; teil(kO > d0 ? max(ks, eins ? kk + 0.001 : ks) : ks, W.schulter, huelle(ring(U, 0.662, r, r * 1.08, x * 1.08, 0).concat(ring(U, 0.704, r * 0.92, r, x * 1.04, 0), ring(U, 0.732, r * 0.4, r * 0.4, x, 0))), stufe ? reif(0.55, U, 0.678, r, r * 1.08, x * 1.08, 0, 80, 6) + (W.schulter === 'M' ? tupf(P(U, x * 1.08, 0.70, r * 0.9), SX * 0.005) : '') : '', { frei: 0.016, sch: 0.014 }); }
  // Hand: Faust, die Finger liegen quer ueber dem Schaft
  const hk = griff ? max(griff.k, kk) + 0.004 : kk + 0.0045, hf = W.hand || 'S', H = kette([[A, x, 0.404, 0.001, 0.0195 * k], [A, x, 0.380, 0.004, 0.0275 * k], [A, x, 0.360, 0.005, 0.0240 * k]]); let hi = '';
  if (stufe) { const a = P(A, x, 0.40, 0), v = griff ? [griff.x, griff.y] : [-(h[1] - a[1]), h[0] - a[0]].map(z => z / (hypot(h[0] - a[0], h[1] - a[1]) || 1)), r = SX * 0.0125, c = P(A, x, 0.368, 0.004), n = [-v[1], v[0]]; for (const t of [-1, 0, 1]) { const m = [c[0] + v[0] * r * t, c[1] + v[1] * r * t], L = r * (1.45 - abs(t) * 0.35); hi += strich([[m[0] - n[0] * L, m[1] - n[1] * L], [m[0] + v[0] * r * 0.15, m[1] + v[1] * r * 0.15], [m[0] + n[0] * L, m[1] + n[1] * L]], 0.42, { von: 0.6 }); } }
  teil(hk, hf, H, hi, { sch: 0.012, frei: 0.012 });
}

// ---------- Kopf ----------
const GES = [[0.757, 0.028, 0.030, 0.024], [0.775, 0.048, 0.053, 0.015], [0.800, 0.064, 0.073, 0.010], [0.832, 0.076, 0.087, 0.004], [0.865, 0.081, 0.091, 0], [0.905, 0.077, 0.085, -0.004]];
let blickw = 0; // Winkel des Betrachters gegen die Blickrichtung des Kopfes, Grad
const gp = (a, y, rx, rz, cz = 0) => { const w = (90 + kl(a, blickw - 86, blickw + 86)) * D; return P(B.HEAD, cos(w) * rx, y, cz + sin(w) * rz); }; // Punkt auf dem Kopf, verdeckte Winkel rutschen auf den Umriss
function kopf(W) {
  const H = B.HEAD, k = dH + 0.060, fz = zu(H, 0, 0, 1), fx = quer(H, 0, 0, 1), art = W.kopf, voll = art === 'topfhelm' || art === 'visier'; blickw = -Math.atan2(zu(H, 1, 0, 0), fz) / D; const sicht = (a, r = 0) => abs(a - blickw) < 84 + r, fein = stufe > 1;
  if (W.kragen) { const g = glocke(ring(B.TOR, 0.738, 0.064, 0.056, 0, 0, 16), ring(B.TOR, 0.640, 0.160 * (0.5 + 0.5 * (W.w || 1)), 0.114, 0, -0.004, 16)); let i = ''; if (W.kragen === 'H' || W.kragen === 'P') { if (stufe) for (let j = 0; j < g.v.length - 1; j++) for (const t of [0.1, 0.45, 0.75]) { const a = zw(g.v[j], t + 0.08 * zuf()); i += strich([a, [a[0] + SX * 0.004, a[1] + SX * 0.022]], 0.6, { spitz: 1 }); } } teil(max(d0, dH - 0.03) + 0.056, W.kragen, g.P, i, { m: W.kragen === 'M' ? ringe([g.P], 1.05) : '', sch: 0.022, glatt: 1 }); }
  if (W.gugel) { const n = 20, u = ring(B.TOR, 0.634, 0.164, 0.120, 0, -0.004, n).map((p, i) => (i % 2 ? p : [p[0], p[1] - SX * 0.016, p[2]])), g = glocke(ring(B.TOR, 0.745, 0.066, 0.060, 0, -0.004, n), u); teil(max(d0, dH - 0.03) + 0.056, W.gugel[0], g.P, falten(g, 0.12, 0.75, 3), { str: 0.8, sch: 0.022, glatt: 1 }); // Kragen der Gugel mit gezaddeltem Rand
    if (!W.gugel[1]) teil(max(d0, dH - 0.03) + 0.057, W.gugel[0], huelle(ring(B.TOR, 0.728, 0.066, 0.060, 0, -0.012).concat(ring(B.TOR, 0.752, 0.074, 0.070, 0, -0.018))), reif(0.5, B.TOR, 0.738, 0.072, 0.066, 0, -0.016, 75), { sch: 0.012 }); }
  if (voll) return helm(W, k, art);
  // Haar oder Gugel hinter dem Gesicht
  const auf = W.gugel && W.gugel[1], lang = W.haar === 'lang', wild = W.haar === 'wild', G = { x: [] };
  if (auf) { const R = [[0.752, 0.064, 0.062, 0, -0.006], [0.790, 0.088, 0.090, 0, -0.008], [0.840, 0.101, 0.108, 0, -0.008], [0.890, 0.101, 0.110, 0, -0.012], [0.934, 0.080, 0.092, 0, -0.022], [0.966, 0.040, 0.050, 0, -0.038]], L = [huelle(R.flatMap(r => ring(H, ...r)))];
    if (W.gugel[2] === 'schwanz') L.push(...kette([[H, 0, 0.945, -0.105, 0.036], [H, 0, 0.885, -0.128, 0.019], [H, 0, 0.810, -0.152, 0.013]])); else L.push(...kette([[H, 0, 0.945, -0.050, 0.048], [H, 0, 0.995, -0.080, 0.022], [H, 0, 1.022, -0.108, 0.006]])); let i = ''; if (fein) for (const e of [-1, 1]) if (zu(H, e, 0, 0) > -0.2) i += strich([P(H, e * 0.092, 0.80, -0.03), P(H, e * 0.103, 0.86, -0.045), P(H, e * 0.080, 0.925, -0.06)], 0.6, { spitz: 1 }) + strich([P(H, e * 0.096, 0.81, 0.01), P(H, e * 0.108, 0.87, 0.0)], 0.5, { spitz: 1 }); teil(k, W.gugel[0], L, i, { str: 0.9, sch: 0.022 }); }
  else if (!W.bruenne) { const lo = lang ? 0.752 : wild ? 0.775 : 0.795, r = lang ? 1.06 : 1, z = art === 'tonsur' || art === 'kranz'; const R = [[lo, 0.078 * r, 0.076 * r, 0, -0.016], [0.835, 0.0945 * r, 0.098, 0, -0.006], [0.885, 0.0950, 0.099, 0, -0.006], [0.930, 0.077, 0.082, 0, -0.010], [0.955, 0.042, 0.046, 0, -0.012]]; let h = [huelle(R.flatMap(q => ring(H, ...q)))];
    if (wild) { const c = h[0], d = dicht(c, SX * 0.022, true), m = P(H, 0, 0.86, 0); h = [d.map((v, i) => { const l = hypot(v[0] - m[0], v[1] - m[1]) || 1, e = i % 2 ? 1.16 : 0.98; return [m[0] + (v[0] - m[0]) * e, m[1] + (v[1] - m[1]) * e]; })]; } let i = ''; if (stufe && art !== 'filz' && art !== 'kopftuch') i = haare(W, z); teil(k, z && art === 'tonsur' ? 'H' : 'H', h, i, { str: 0.5, sch: 0.018, glatt: wild ? 1 : 2 });
    if (z) teil(k + 0.0002, 'S', huelle(ring(H, 0.915, 0.080, 0.084, 0, -0.006).concat(ring(H, 0.940, 0.058, 0.062, 0, -0.008), ring(H, 0.957, 0.020, 0.022, 0, -0.008))), '', { sch: 0.010 }); }
  if (W.bruenne) { const g = huelle([[0.752, 0.068, 0.068, 0, 0.002], [0.800, 0.092, 0.094, 0, 0], [0.870, 0.098, 0.102, 0, -0.003]].flatMap(r => ring(H, ...r))); teil(k, 'M', g, '', { m: ringe([g], 1.1), sch: 0.018 }); }
  // Gesicht
  if (abs(blickw) < 128) { const w = auf ? 54 : W.bruenne ? 46 : 66, f = [], dicker = auf ? 1.13 : W.bruenne ? 1.09 : 1.02; for (const [y, x, z, c] of GES) if (y > (W.tuch ? 0.80 : 0) || 1) for (let a = -w; a <= w; a += w / 3) f.push(gp(a, y, x * dicker, z * (dicker * 0.5 + 0.5) + (dicker > 1.05 ? 0.004 : 0), c)); const S = [huelle(f)];
    if (abs(fx) > 0.45) S.push(huelle([P(H, 0, 0.866, 0.080), P(H, 0, 0.852, 0.094), P(H, 0, 0.8325, 0.1155), P(H, 0, 0.8235, 0.109), P(H, 0, 0.822, 0.080)])); teil(k + 0.0005, 'S', S, zuege(W, fx, sicht), { sch: 0.012, frei: 0.016, glatt: 1 }); }
  if (W.tuch) { const u = [], o = []; for (let a = -84; a <= 84; a += 24) { o.push(gp(a, 0.838 - 0.004 * abs(a) / 84, 0.0885, 0.0985 + (abs(a) < 13 ? 0.012 : 0))); u.push(gp(a, 0.752, 0.052, 0.052, 0.018)); } teil(k + 0.0012, W.tuch, o.concat(u.reverse()), stufe ? strich([gp(-50, 0.825, 0.088, 0.096), gp(-12, 0.800, 0.080, 0.092), gp(30, 0.795, 0.078, 0.088)], 0.6) + strich([gp(50, 0.822, 0.088, 0.096), gp(20, 0.780, 0.066, 0.078)], 0.5) : '', { glatt: 1, str: 0.5 }); }
  else if (W.bart && abs(blickw) < 125) bart(W, k + 0.001);
  helm(W, k + 0.002, art);
}
function haare(W, rand) { // Straehnen vom Scheitel nach unten
  let s = ''; const n = stufe > 1 ? 9 : 4; for (let i = 0; i < n; i++) { const a = (i / n) * 360 + 14, d = ((a - blickw + 540) % 360) - 180; if (abs(d) > 88 || (abs(((a + 180) % 360) - 180) < 60 && !rand)) continue; const w = (90 + a) * D, p = (y, r, z) => P(B.HEAD, cos(w) * r, y, sin(w) * r * 1.03 + z), u = W.haar === 'lang' ? 0.765 : 0.805; s += strich(rand ? [p(0.905, 0.090, -0.006), p(0.86, 0.098, -0.005), p(u, 0.085, -0.010)] : [p(0.95, 0.045, -0.011), p(0.89, 0.093, -0.006), p(u, 0.085, -0.012)], 0.5, { spitz: 1 }); } return s;
}
function zuege(W, fx, sicht) { // Augen, Brauen, Nase, Mund: wenige sichere Striche
  const H = B.HEAD, e = P(H, 0, 0.853, 0.09); let s = ''; if (!stufe) { for (const o of [-1, 1]) if (sicht(o * -20)) s += tupf(P(H, o * 0.030, 0.852, 0.083), max(q * 0.55, SX * 0.009)); return s; }
  const nah = fx > 0 ? -1 : 1; for (const o of [-1, 1]) { if (!sicht(o * -24, -6)) continue; const z = W.zorn ? 0.004 : 0; s += strich([P(H, o * 0.0165, 0.853, 0.087), P(H, o * 0.030, 0.8580, 0.0845), P(H, o * 0.0445, 0.8515, 0.077)], 0.72, { von: 0.5 }) + tupf(P(H, o * 0.0305, 0.8530, 0.0845), SX * 0.0052) + strich([P(H, o * 0.012, 0.8675 - z, 0.091), P(H, o * 0.031, 0.8765, 0.085), P(H, o * 0.051, 0.8725, 0.073)], 0.85, { von: 0.6 }); if (stufe > 1) s += strich([P(H, o * 0.022, 0.845, 0.085), P(H, o * 0.036, 0.844, 0.081)], 0.32); }
  // Nase: im Profil zeichnet sie der Umriss, sonst ein Zug von der Braue ueber den Ruecken bis unter die Spitze
  if (abs(fx) > 0.86) s += strich([P(H, 0, 0.8225, 0.104), P(H, nah * 0.012, 0.8235, 0.090), P(H, nah * 0.013, 0.834, 0.087)], 0.6); else if (!W.tuch || stufe > 1) s += strich([P(H, nah * -0.007, 0.866, 0.089), P(H, nah * -0.004, 0.848, 0.102), P(H, nah * -0.001, 0.8315, 0.1165), P(H, nah * 0.004, 0.8245, 0.108), P(H, nah * 0.0125, 0.8255, 0.090)], 0.66, { von: 0.35 });
  if (!W.tuch) { s += strich([gp(-15, 0.7985, 0.069, 0.0815), gp(0, 0.7965, 0.069, 0.0835), gp(14, 0.799, 0.069, 0.0815)], 0.6, { von: 0.5 }); if (stufe > 1 && !W.bart) s += strich([gp(-7, 0.786, 0.06, 0.077), gp(6, 0.786, 0.06, 0.077)], 0.35); }
  return s + (e ? '' : '');
}
function bart(W, k) {
  const art = W.bart, L = { kurz: 0.750, voll: 0.722, lang: 0.655, spitz: 0.712 }[art], p = []; let i = ''; if (art === 'schnauz' || art === 'voll' || art === 'lang') i = '';
  if (L) { const g = art === 'spitz', w = g ? 34 : W.gugel?.[1] ? 53 : W.kopf === 'baer' ? 60 : 88, z = [L, art === 'kurz' ? 0.036 : 0.026];
    const aus = [[-w, g ? 0.790 : 0.822, 0.085, 0.090], [-w, 0.790, 0.075, 0.080], [-w * 0.86, 0.768, 0.062, 0.070], [-w * 0.62, mi(0.757, L, 0.30), 0.056, 0.069], [-w * 0.36, mi(0.757, L, 0.70), 0.048, 0.074], [-14, L + 0.008, 0.040, 0.077], [0, L, 0.040, 0.078], [14, L + 0.008, 0.040, 0.077], [w * 0.36, mi(0.757, L, 0.70), 0.048, 0.074], [w * 0.62, mi(0.757, L, 0.30), 0.056, 0.069], [w * 0.86, 0.768, 0.062, 0.070], [w, 0.790, 0.075, 0.080], [w, g ? 0.790 : 0.822, 0.085, 0.090]], inn = [[g ? 20 : 48, g ? 0.786 : 0.806, 0.079, 0.086], [17, 0.788, 0.070, 0.084], [0, 0.7875, 0.070, 0.0855], [-17, 0.788, 0.070, 0.084], [g ? -20 : -48, g ? 0.786 : 0.806, 0.079, 0.086]];
    for (const a of aus.concat(inn)) p.push(gp(a[0], a[1], a[2], a[3], 0.004)); if (stufe) for (const a of stufe > 1 ? [-60, -34, -10, 12, 36, 62] : [-30, 0, 30]) { if (g && abs(a) > 36) continue; i += strich([gp(a, 0.782, 0.074, 0.084, 0.004), gp(a * 0.7, mi(0.770, L, 0.5), 0.058, 0.076, 0.004), gp(a * 0.4, L + 0.012 + z[1] * 0.1, 0.040, 0.074, 0.004)], 0.5, { spitz: 1 }); } teil(k, 'H', p, i, { glatt: 1, sch: 0.010, dick: 0.85, frei: 0.006 }); }
  if (stufe && art !== 'kurz') { const s = [-1, 1].map(o => kl(o * 32, blickw - 80, blickw + 80)).map((a, j) => zug(weich(dicht([gp(j ? 2 : -2, 0.8125, 0.07, 0.094, 0.004), gp(a * 0.55, 0.811, 0.078, 0.092, 0.004), gp(a * 1.25, 0.796, 0.078, 0.086, 0.004)], SX * 0.01, false), 1, false), (n, t) => SX * 0.0125 * sin(min(1, t * 1.15 + 0.35) * PI) + LW * 0.3)); teile.push({ k: k + 0.0001, fertig: `<path fill="${F.H2}" d="${s.join('')}"/>` }); }
}
function helm(W, k, art) {
  const H = B.HEAD, f = W.helm || 'M', fein = stufe > 1, fz = zu(H, 0, 0, 1); let i = '';
  if (art === 'eisenhut') { // Krempe, darueber die Glocke mit Grat
    teil(k, f, huelle(ring(H, 0.872, 0.152, 0.158, 0, -0.006, 18).concat(ring(H, 0.884, 0.150, 0.156, 0, -0.006, 18))), stufe ? reif(0.45, H, 0.884, 0.140, 0.146, 0, -0.006, 84) : '', { sch: 0.014, frei: 0.014 }); for (let a = -2; a <= 2; a++) if (fein) i += tupf(vorn(H, 0.912, 0.101, 0.105, 0, -0.008, 60, 4)[a + 2], SX * 0.0045);
    if (stufe) { const t = [P(H, 0, 0.990, -0.012), P(H, 0, 0.955, 0.070), P(H, 0, 0.905, 0.096)]; i += strich(t, 0.5) + reif(0.5, H, 0.902, 0.102, 0.106, 0, -0.008, 84); } teil(k + 0.001, f, huelle([[0.890, 0.104, 0.108], [0.930, 0.096, 0.100], [0.965, 0.068, 0.071], [0.992, 0.020, 0.022]].flatMap(r => ring(H, r[0], r[1], r[2], 0, -0.008, 14))), i, { str: 0.7, sch: 0.022, frei: 0.018 }); return; }
  if (art === 'nasal') { const R = [[0.862, 0.100, 0.105], [0.890, 0.100, 0.105], [0.930, 0.084, 0.089], [0.968, 0.050, 0.053], [1.004, 0.006, 0.006]]; if (stufe) i += strich([P(H, 0, 1.0, -0.006), P(H, 0, 0.94, 0.074), P(H, 0, 0.885, 0.100)], 0.5) + (fein ? reif(0.5, H, 0.888, 0.101, 0.106, 0, -0.005, 86) : ''); teil(k, f, huelle(R.flatMap(r => ring(H, r[0], r[1], r[2], 0, -0.005, 14))), i, { str: 0.7, sch: 0.022, frei: 0.018, glatt: 1 }); if (stufe) teil(k + 0.0004, 'G', band(H, 0.862, 0.102, 0.107, 0.880, 0.102, 0.107, 0, -0.005, 90), '', { glatt: 1, sch: 0.006, dick: 0.7, frei: 0.003 });
    if (abs(blickw) < 100) teil(k + 0.0005, f, huelle([[-0.010, 0.885], [0.010, 0.885], [0.008, 0.822], [-0.008, 0.822], [0, 0.818]].flatMap(([x, y]) => [P(H, x, y, 0.107), P(H, x, y, 0.100)])), '', { glatt: 1, sch: 0.005, dick: 0.8 }); return; }
  if (art === 'topfhelm') { const R = [[0.744, 0.090, 0.096, 0, 0.004], [0.862, 0.099, 0.106, 0, 0.002], [0.953, 0.086, 0.092, 0, -0.002], [0.966, 0.074, 0.079, 0, -0.002]], p = R.map(r => [r[0], r[2] + r[4]]), e = (x, y) => { let z = 0.1075; if (y > 0.862) z = mi(0.108, 0.091, (y - 0.862) / 0.09); else z = mi(0.100, 0.108, (y - 0.744) / 0.118); return P(H, x, y, z + 0.004 - x * x * 5.5); }; let m = '';
    if (abs(blickw) < 100) { m += flaech('G', [[e(-0.0075, 0.750), e(0.0075, 0.750), e(0.0075, 0.956), e(-0.0075, 0.956)], band(H, 0.838, 0.1, 0.107, 0.862, 0.101, 0.108, 0, 0.003, 88)].slice(0, stufe ? 2 : 1)); for (const o of [-1, 1]) if (abs(o * -30 - blickw) < 82) { const c = [e(o * 0.012, 0.858), e(o * 0.040, 0.857), e(o * 0.062, 0.853)]; i += zug(dicht(c, SX * 0.008, false), () => max(q * 0.9, SX * 0.013)); if (fein) for (const [x, y] of [[0.026, 0.818], [0.044, 0.815], [0.026, 0.795], [0.044, 0.792], [0.035, 0.775]]) i += tupf(e(o * x, y), SX * 0.0048); } if (stufe) i += strich([e(-0.0075, 0.75), e(-0.0075, 0.955)], 0.4, { von: 0.8 }) + strich([e(0.0075, 0.75), e(0.0075, 0.955)], 0.4, { von: 0.8 }); }
    else if (stufe) m += flaech('G', [band(H, 0.838, 0.1, 0.107, 0.862, 0.101, 0.108, 0, 0.003, 88)]); if (stufe) i += reif(0.5, H, 0.864, 0.101, 0.108, 0, 0.002, 86) + reif(0.4, H, 0.838, 0.100, 0.107, 0, 0.002, 86) + reif(0.45, H, 0.950, 0.086, 0.092, 0, -0.002, 84);
    teil(k, f, huelle(R.flatMap(r => ring(H, ...r, 14))), i, { m, str: 0.9, sch: 0.026, frei: 0.018, glatt: 1 }); return p; }
  if (art === 'visier') { // Helm des Ritters mit Sehschlitz, Spange und Helmzier
    const z = [[0.955, -0.012, 0.020], [1.020, -0.032, 0.034], [1.085, -0.072, 0.034], [1.120, -0.125, 0.026], [1.100, -0.175, 0.010]]; const pl = kette(z.map(([y, c, r]) => [H, 0, y, c, r])); let pi = ''; if (stufe) for (const o of [-0.5, 0.1, 0.6]) pi += strich(z.map(([y, c, r]) => { const a = P(H, 0, y, c); return [a[0], a[1] + o * r * SX]; }), 0.5); teil(k - 0.002, 'T', pl, pi, { str: 0.5 });
    const e = (x, y, o = 0) => P(H, x, y, (y > 0.866 ? mi(0.110, 0.072, (y - 0.866) / 0.09) : mi(0.082, 0.110, (y - 0.760) / 0.106)) + 0.003 + o - x * x * 5.5); let m = '';
    if (abs(blickw) < 100) { m += flaech('G', [[e(-0.0085, 0.765), e(0.0085, 0.765), e(0.0085, 0.866), e(0.0065, 0.95), e(-0.0065, 0.95), e(-0.0085, 0.866)]]); for (const o of [-1, 1]) if (abs(o * -30 - blickw) < 82) { i += zug(dicht([e(o * 0.012, 0.857), e(o * 0.040, 0.856), e(o * 0.064, 0.852)], SX * 0.008, false), () => max(q * 0.9, SX * 0.013)); if (fein) for (const [x, y] of [[0.026, 0.822], [0.042, 0.818], [0.030, 0.800], [0.044, 0.797]]) i += tupf(e(o * x, y), SX * 0.0048); } }
    if (stufe) i += reif(0.5, H, 0.880, 0.100, 0.107, 0, 0.003, 86); teil(k, f, huelle([[0.750, 0.074, 0.080, 0, 0.002], [0.800, 0.092, 0.098, 0, 0.004], [0.866, 0.100, 0.108, 0, 0.004], [0.918, 0.090, 0.098, 0, 0], [0.955, 0.056, 0.060, 0, -0.005], [0.978, 0.010, 0.012, 0, -0.008]].flatMap(r => ring(H, ...r, 14))), i, { m, str: 0.9, sch: 0.026, frei: 0.018, glatt: 1 }); return; }
  if (art === 'filz') { const r = 0.168; if (W.feder) teil(k + 0.0015, 'P', kordel([P(H, 0.080, 0.925, 0.02), P(H, 0.105, 1.0, -0.05), P(H, 0.09, 1.045, -0.14)], 0.013), '', { sch: 0.006 }); teil(k, 'L', huelle(ring(H, 0.893, r, r * 1.02, 0, -0.008, 18).concat(ring(H, 0.904, r * 1.01, r * 1.03, 0, -0.008, 18))), stufe ? reif(0.42, H, 0.904, r * 0.93, r * 0.95, 0, -0.008, 80) : '', { sch: 0.014, frei: 0.014 }); teil(k + 0.001, 'L', huelle([[0.902, 0.100, 0.103], [0.940, 0.080, 0.084], [0.975, 0.052, 0.056], [1.000, 0.018, 0.020]].flatMap(v => ring(H, v[0], v[1], v[2], 0, -0.012, 14))), stufe ? reif(0.7, H, 0.920, 0.099, 0.102, 0, -0.010, 86) + strich([P(H, -0.02, 0.985, 0.0), P(H, -0.01, 0.955, 0.055), P(H, 0.0, 0.925, 0.078)], 0.5, { spitz: 1 }) : '', { str: 0.8, sch: 0.020 }); return; }
  if (art === 'kopftuch') { const c = W.tuchfarbe || 'P'; teil(k - 0.0021, c, kette([[H, 0, 0.812, -0.108, 0.018], [H, 0.02, 0.765, -0.128, 0.014], [H, 0.03, 0.725, -0.132, 0.006]])); const p = huelle([[0.880, 0.099, 0.104], [0.925, 0.085, 0.091], [0.957, 0.047, 0.053], [0.968, 0.015, 0.016]].flatMap(r => ring(H, r[0], r[1], r[2], 0, -0.008, 14)).concat(ring(H, 0.84, 0.098, 0.103, 0, -0.008, 16).filter((v, j) => abs((((j / 16 * 360 - 90) + 540) % 360) - 180) > 62))); if (stufe) i = strich([gp(-62, 0.872, 0.099, 0.104), gp(0, 0.888, 0.099, 0.106), gp(62, 0.872, 0.099, 0.104)], 0.7) + strich([gp(-70, 0.90, 0.096, 0.1), gp(-20, 0.925, 0.088, 0.093), gp(20, 0.945, 0.07, 0.074)], 0.45, { spitz: 1 }) + strich([gp(70, 0.89, 0.096, 0.1), gp(40, 0.925, 0.086, 0.092)], 0.45, { spitz: 1 }); teil(k, c, p, i, { str: 0.6, sch: 0.020, glatt: 1 }); return; }
  if (art === 'binde') { teil(k, 'P', band(H, 0.888, 0.099, 0.104, 0.910, 0.095, 0.100, 0, -0.006, 88), '', { glatt: 1, sch: 0.006, dick: 0.85 }); return; }
  if (art === 'krone') {
    // Drei Blattzacken mit verbreiterter Spitze, auf derselben gewölbten
    // Stirnlinie wie die goldene Reifkante. Der Kopf lenkt beide gemeinsam.
    const reif = vorn(H, .902, .102, .107, 0, -.006, 88, 12);
    const rand = vorn(H, .938, .106, .111, 0, -.006, 88, 12);
    const spitzen = rand.map(([x, y, d], j) => [x, y - SX * [0, .009, .044, .009][j % 4], d]);
    const steine = [2, 6, 10].map(j => tupf([reif[j][0], reif[j][1] - SX * .018], SX * .007)).join('');
    teil(k, 'G', reif.concat(spitzen.reverse()), stufe ? steine : '', { roh: 1, sch: .012 });
    return;
  }
  if (art === 'baer') { // Fellhaube mit runden Ohren
    for (const e of [-1, 1]) teil(k - 0.0024, 'H', kugel(P(H, e * 0.086, 0.950, -0.018), dick(H, e * 0.086, 0.950, -0.018, 0.034)), stufe ? strich([P(H, e * 0.080, 0.965, -0.01), P(H, e * 0.094, 0.985, -0.01), P(H, e * 0.108, 0.965, -0.012)], 0.6) : ''); const a = dicht(huelle([[0.888, 0.112, 0.120], [0.925, 0.100, 0.110], [0.955, 0.070, 0.080], [0.978, 0.026, 0.030]].flatMap(r => ring(H, r[0], r[1], r[2], 0, -0.010, 14)).concat(ring(H, 0.80, 0.104, 0.108, 0, -0.012, 16).filter((v, j) => abs((((j / 16 * 360 - 90) + 540) % 360) - 180) > 66), ring(H, 0.765, 0.080, 0.082, 0, -0.016, 16).filter((v, j) => abs((((j / 16 * 360 - 90) + 540) % 360) - 180) > 80))), SX * 0.018, true), c = P(H, 0, 0.88, 0), z = a.map((v, j) => { const l = j % 2 ? 1.09 : 0.99; return [c[0] + (v[0] - c[0]) * l, c[1] + (v[1] - c[1]) * l]; });
    if (stufe) { for (let j = 0; j < (fein ? 22 : 8); j++) { const w = blickw + (zuf() * 2 - 1) * 78, y = 0.82 + zuf() * 0.13; if (abs(w) < 64 && y < 0.905) continue; const r = y > 0.90 ? mi(0.112, 0.06, (y - 0.90) / 0.06) : 0.106, p = gp(w, y, r, r * 1.05, -0.01); i += strich([p, [p[0] + SX * 0.006 * (zuf() - 0.5), p[1] + SX * 0.024]], 0.55, { spitz: 1 }); } }
    const g = teil(k - 0.0002, 'H', z, i, { glatt: 1, str: 0.6, sch: 0.024 }); g.k = k - 0.0019; teil(k, 'H', gpband(0.893, 0.918, 66, 0.112, 0.122), '', { glatt: 1, sch: 0.008 }); return fz; }
}
const gpband = (y0, y1, w, rx, rz) => { const a = [], b = []; for (let i = -w; i <= w; i += w / 4) { a.push(gp(i, y0 + 0.006 * (abs(i) > w * 0.6 ? -1 : 0), rx, rz, -0.01)); b.push(gp(i, y1, rx * 0.97, rz * 0.97, -0.01)); } return a.concat(b.reverse()); };

// ---------- Ruecken: Umhang, Koecher, Tartsche ----------
function ruecken(W) {
  if (W.umhang) { const [f, saum, art] = W.umhang, n = 22, R = (y, rx, rz) => { const r = []; for (let i = 0; i < n; i++) { const a = (182 + i / (n - 1) * 176) * D, v = sin(i * 1.15 + 0.5), k = 1 + (0.72 - y) * 0.11 * v, w = kl((0.52 - y) / 0.16, 0, 1); r.push(P2(B.CP1, B.CP2, w, cos(a) * rx * k, y - v * 0.006, -0.012 + sin(a) * rz * k)); } return r; }, u = R(saum, 0.180, 0.150), m = R(0.45, 0.150, 0.120), o = R(0.700, 0.128, 0.086), g = glocke(m, u), g2 = glocke(o, m), c = P(B.CP1, 0, 0.5, -0.12)[2], hinten = zu(B.CP1, 0, 0, -1) > 0.15, kk = hinten ? max(c, d0) + 0.0555 : min(c, d0 - 0.03) - 0.02; let i = falten(g, 0.03, 1, 2) + falten(g2, 0, 0.8, 2);
    if (art === 'laub' && stufe) for (const h of [g, g2]) for (let j = 0; j < h.v.length; j += 2) for (const t of [0.15, 0.55, 0.9]) { const a = zw(h.v[j], t), r = SX * 0.014; i += strich([[a[0] - r, a[1] - r], [a[0], a[1] + r * 0.6], [a[0] + r, a[1] - r]], 0.55); } teil(kk, f, [g.P, g2.P], i, { glatt: 1, str: 1, sch: 0.028, m: art === 'pelz' ? flaech('P', [streif(g, 0.01, 0.16)]) : '' }); }
  const h = P(B.TOR, -0.045, 0.62, -0.115)[2], hk = zu(B.TOR, 0, 0, -1) > 0 ? d0 + 0.058 : min(h, d0 - 0.025);
  if (W.koecher || W.speere) { const r = (y, x, z) => { const a = -0.32, c = W.speere ? 1 : 1; return [B.TOR, -0.045 + (x * cos(a) - y * sin(a)) * c, 0.63 + x * sin(a) + y * cos(a), z - 0.118]; }; const L = W.speere ? 0.30 : 0.155; let s = ''; for (const [x, z] of [[-0.016, 0.008], [0.014, 0.006], [0, -0.013]]) { const a = P(...r(0.08, x, z)), e = P(...r(L, x * 1.6, z)); s += zug(dicht([a, e], SX * 0.03, false), () => max(LW * 0.6, SX * 0.005)); const v = [e[0] - a[0], e[1] - a[1]], l = hypot(...v) || 1, n = [-v[1] / l, v[0] / l], t = SX * (W.speere ? 0.012 : 0.013); teile.push({ k: hk - 0.0005, fertig: `<path fill="${W.speere ? F.M : x > 0 ? F.T : F.P}" stroke="${TINTE}" stroke-width="${round(LW * 0.5 * 10) / 10}" d="${W.speere ? start([e[0] - n[0] * t, e[1] - n[1] * t]) + 'L' + zahl(round(e[0] + v[0] / l * t * 5), round(e[1] + v[1] / l * t * 5)) + 'L' + zahl(round(e[0] + n[0] * t), round(e[1] + n[1] * t)) + 'z' : start([e[0] - n[0] * t, e[1] - n[1] * t]) + 'L' + zahl(round(e[0] + n[0] * t), round(e[1] + n[1] * t)) + 'L' + zahl(round(e[0] + n[0] * t - v[0] / l * t * 3.6), round(e[1] + n[1] * t - v[1] / l * t * 3.6)) + 'L' + zahl(round(e[0] - n[0] * t - v[0] / l * t * 3.6), round(e[1] - n[1] * t - v[1] / l * t * 3.6)) + 'z'}"/>` }); } teile.push({ k: hk - 0.0008, fertig: `<path d="${s}"/>` }); teil(hk, 'L', huelle([[-0.17, 0.027], [0.09, 0.036]].flatMap(([y, w]) => Array.from({ length: 10 }, (_, i) => P(...r(y, cos(i / 10 * TAU) * w, sin(i / 10 * TAU) * w))))), stufe ? strich([[-0.03, 0.065], [0, 0.058], [0.03, 0.065]].map(([x, y]) => P(...r(y, x, 0.02))), 0.6) : ''); }
  if (W.tartsche) schildplatte(B.TOR, v => [v[0] * -1, 0.56 + v[1], -0.150 - v[2]], [[-0.24, 0.112], [-0.06, 0.122], [0.225, 0.106]], -1, 'tartsche', zu(B.TOR, 0, 0, -1) > 0 ? d0 + 0.0585 : min(P(B.TOR, 0, 0.56, -0.15)[2], d0 - 0.03) - 0.004);
  if (W.pavese) schildplatte(B.TOR, v => [v[0] * -1, 0.50 + v[1], -0.156 - v[2]], [[-0.36, 0.132], [-0.14, 0.145], [0.06, 0.140], [0.27, 0.126]], -1, 'tartsche', zu(B.TOR, 0, 0, -1) > 0 ? d0 + 0.0585 : min(P(B.TOR, 0, 0.50, -0.156)[2], d0 - 0.03) - 0.004);
}

// ---------- Schilde ----------
// Platte aus Querzeilen [y, halbe Breite] wie plateShield in troops.js, at = Lage am Knochen
function schildplatte(b, at, R, rs, art, k) {
  const z = (x, y) => 0.030 - x * x * 2.2 - y * y * 0.10, p = (x, y, d = 0) => P(b, ...at([x, y, z(x, y) + d])), v = zu(b, 0, 0, rs) > 0, um = d => { const o = []; for (const [y, w] of R) o.push(p(w * d, y * d)); const [y, w] = R[R.length - 1]; if (art === 'kite') o.push(p(w * 0.5 * d, (y + 0.018) * d), p(0, (y + 0.024) * d), p(-w * 0.5 * d, (y + 0.018) * d)); for (const [y, w] of R.slice().reverse()) o.push(p(-w * d, y * d)); return o; };
  const a = um(1), dick = um(1).map((_, i, o) => o[i]), hin = []; for (const [y, w] of R) hin.push(p(w, y, -0.020), p(-w, y, -0.020)); let i = '', m = ''; const y0 = R[0][0], y1 = R[R.length - 1][0], br = y => { for (let j = 0; j < R.length - 1; j++) if (y <= R[j + 1][0]) return mi(R[j][1], R[j + 1][1], (y - R[j][0]) / (R[j + 1][0] - R[j][0])); return R[R.length - 1][1]; };
  const feld = (x0, x1, ya, yb, n = 4) => { const l = [], r = []; for (let j = 0; j <= n; j++) { const y = mi(ya, yb, j / n), w = br(y) * 0.93; l.push(p(max(-w, x0), y)); r.push(p(min(w, x1), y)); } return l.concat(r.reverse()); };
  if (v) { const u = y0 * 0.93, o = y1 * 0.95; if (art === 'heater') { const c = 0.008; m = flaech('P', [feld(-1, 0, c, o), feld(0, 1, u, c)]); if (stufe) i += strich([p(0, u), p(0, 0), p(0, o)], 0.45, { von: 0.8 }) + strich([p(-br(c) * 0.93, c), p(0, c), p(br(c) * 0.93, c)], 0.45, { von: 0.8 }); } else { m = flaech('P', [feld(-0.030, 0.030, u, o)]); if (stufe) i += strich([p(-0.030, y0 * 0.72), p(-0.030, 0), p(-0.030, o)], 0.45, { von: 0.8 }) + strich([p(0.030, y0 * 0.72), p(0.030, 0), p(0.030, o)], 0.45, { von: 0.8 }); }
    if (stufe) { const e = um(0.90); i += strich([...e, e[0]], 0.42, { von: 0.8 }); if (stufe > 1) for (const [t, w] of [[0.1, 0.95], [0.45, 0.95], [0.8, 0.95]]) for (const s of [-1, 1]) { const y = mi(y0, y1, t); i += tupf(p(s * br(y) * w, y), SX * 0.0042); } } }
  else if (stufe) { for (const x of [-0.04, 0.012, 0.062]) i += strich([p(x, mi(y0, y1, abs(x) * 5 + 0.12)), p(x, y1 * 0.96)], 0.38); i += strich([p(-0.06, 0.035), p(0, 0.05), p(0.06, 0.035)], 1.6, { von: 0.8 }) + strich([p(-0.06, -0.045), p(0, -0.03), p(0.055, -0.045)], 1.6, { von: 0.8 }); }
  const g = teil(k, v ? 'T' : 'L', [a.length > 3 ? a : huelle(a), huelle(hin.concat(dick))], i, { m, roh: 0, glatt: 1, str: 1, sch: 0.024, dick: 1.12, frei: 0.013 }); if (v && art === 'kite' && stufe) { const c = p(0, 0.035, 0.006), n = p(0, 0.035, 0.026); teil(k + 0.001, 'M', huelle(kugel(c, 0.027).concat(kugel(n, 0.016))), '', { sch: 0.009 }); } return g;
}
function schild(b, art, kA) {
  if (!da(b)) return; const v = zu(b, 0, 0, 1) > 0, c = P(b, 0, 0, 0.03)[2]; let k = v ? max(c, kA + 0.012) : min(c, kA - 0.010); if (k > d0 && k < d0 + 0.06) k = d0 + 0.0605;
  if (art === 'kite') return schildplatte(b, w => [w[0], w[1] + 0.02, w[2] + 0.035], [[-0.27, 0.004], [-0.13, 0.068], [0.02, 0.112], [0.12, 0.112], [0.165, 0.074]], 1, 'kite', k); if (art === 'heater') return schildplatte(b, w => [w[0], w[1] + 0.02, w[2] + 0.035], [[-0.180, 0.006], [-0.145, 0.034], [-0.09, 0.072], [0.0, 0.112], [0.115, 0.118]], 1, 'heater', k);
  // Rundschild
  const r = art, R = (f, z, n = 20) => { const o = []; for (let i = 0; i < n; i++) o.push(P(b, cos(i / n * TAU) * r * f, 0.01 + sin(i / n * TAU) * r * f, z)); return o; }; let i = '', m = ''; const rand = huelle(R(1.02, 0.050).concat(R(1, 0.034))), sp = (a, f, z) => P(b, cos(a) * r * f, 0.01 + sin(a) * r * f, z);
  if (v) { for (let j = 0; j < 6; j += 2) { const a = j / 6 * TAU + 0.26, f = [sp(a, 0.30, 0.080)]; for (let t = 0; t <= 4; t++) f.push(sp(a + t / 4 * TAU / 6, 0.88, 0.058)); m += flaech('P', [f]); } if (stufe) { const e = R(0.88, 0.058); i += strich([...e, e[0]], 0.45, { von: 0.8 }); for (let j = 0; j < 6; j++) { const a = j / 6 * TAU + 0.26; i += strich([sp(a, 0.36, 0.078), sp(a, 0.88, 0.058)], 0.42, { von: 0.7 }); } } }
  else if (stufe) { for (const x of [-0.45, 0.05, 0.5]) i += strich([P(b, x * r, 0.01 - sqrt(1 - x * x) * r * 0.9, 0.034), P(b, x * r, 0.01 + sqrt(1 - x * x) * r * 0.9, 0.034)], 0.38); i += strich([P(b, -r * 0.7, 0.01, 0.034), P(b, 0, 0.02, 0.02), P(b, r * 0.7, 0.01, 0.034)], 1.7, { von: 0.8 }); }
  teil(k, v ? 'T' : 'L', rand, i, { m, str: 0.9, sch: 0.020, dick: 1.12, frei: 0.010 }); if (v) teil(k + 0.001, 'M', huelle(R(0.36, 0.074, 12).concat(R(0.20, 0.098, 10), R(0.06, 0.104, 6))), '', { sch: 0.010 });
}

// ==================== WAFFEN ====================
// Tiefe einer Waffe: liegt sie im Bild ueber Kopf oder Rumpf, entscheidet, ob sie davor oder dahinter laeuft, sonst die Hand
function tiefe(b, y0, y1, z = 0) {
  const K = [P(B.HEAD, 0, 0.95, 0), P(B.HEAD, 0, 0.80, 0), P(B.TOR, 0, 0.66, 0), P(B.TOR, 0, 0.52, 0), P(B.PEL, 0, 0.40, 0)]; let sum = 0, n = 0; for (let i = 0; i <= 14; i++) { const p = P(b, 0, mi(y0, y1, i / 14), z); for (const c of K) { const d = hypot(p[0] - c[0], p[1] - c[1]) / SX; if (d < 0.10) { sum += p[2] - c[2]; n++; } } }
  const h = P(b, 0, 0, 0)[2]; return !n ? h : sum > 0 ? max(h, d0 + 0.068, dH + 0.068) : min(h, d0 - 0.05, dH - 0.02);
}
let ganz = false;                            // Brustbild: Schaefte laufen ungekuerzt aus dem Bild
const imBild = p => { if (ganz) return true; const r = 0.022 * min(VW, VH) + q; return p[0] > r && p[0] < VW - r && p[1] > r && p[1] < VH - q * 2; };
const kappe = (b, y, kurz = 0.30) => { if (imBild(P(b, 0, y, 0))) return y; let a = 0, e = 1; for (let i = 0; i < 9; i++) { const m = (a + e) / 2; if (imBild(P(b, 0, y * m, 0))) a = m; else e = m; } return y * max(a, min(1, kurz / abs(y))); };
// Schaft: gibt die Tiefe und die (vielleicht gekuerzten) Enden zurueck
function schaft(b, y0, y1, r, stoff = 'L', o = {}) {
  y0 = kappe(b, y0, o.min || 0.12); const e = kappe(b, y1 + (o.kopf || 0), 0.34) - (o.kopf || 0), k = tiefe(b, y0, e) + (o.dk || 0), a = P(b, 0, y0, 0), c = P(b, 0, e, 0); if (o.griff !== 0) griffe.push([k, a, c]); if (!stufe && r < 0.02) { teile.push({ k, fertig: `<path d="${zug(dicht([a, c], SX * 0.1, false), () => max(q * 1.25, SX * r * 2.4))}"/>` }); return { k, y0, y1: e, d: e - y1 }; }
  const rr = max(r * 1.08, q * 0.75 / SX), n = [-(c[1] - a[1]), c[0] - a[0]], l = hypot(...n) || 1, x = n[0] / l * rr * SX, y = n[1] / l * rr * SX, u = l < SX * 0.05 ? huelle(kugel(a, rr).concat(kugel(c, rr))) : [[a[0] + x, a[1] + y], [c[0] + x, c[1] + y], [c[0] - x, c[1] - y], [a[0] - x, a[1] - y]]; let i = ''; if (stufe > 1 && l > SX * 0.3 && !o.glatt) for (let j = 0; j < 3; j++) { const t = 0.15 + 0.28 * j + 0.1 * zuf(); i += strich([[mi(a[0], c[0], t), mi(a[1], c[1], t)], [mi(a[0], c[0], t + 0.07), mi(a[1], c[1], t + 0.07)]], 0.35); }
  teil(k, stoff, u, i, { roh: 1, sch: rr * 0.9, frei: rr * 0.7, dick: 0.9 }); return { k, y0, y1: e, d: e - y1 };
}
const ecke = (b, L, k = 1, y = 0) => L.map(([h, z]) => P(b, 0, y + h * k, z * k)); // Umriss in der Klingenebene (y, z)
const quads = (b, L) => L.map(([x, h, z]) => P(b, x, h, z));
// flache Teile kippen nie ganz auf die Kante: mindestens etwas Breite bleibt
function breit(p, w) { const c = p.reduce((a, v) => [a[0] + v[0] / p.length, a[1] + v[1] / p.length], [0, 0]); let L = 0, dx = 1, dy = 0; for (const v of p) { const l = hypot(v[0] - c[0], v[1] - c[1]); if (l > L) { L = l; dx = (v[0] - c[0]) / l; dy = (v[1] - c[1]) / l; } } let W = 0; for (const v of p) W = max(W, abs((v[0] - c[0]) * -dy + (v[1] - c[1]) * dx)); const s = w * SX / (W || 1); if (s <= 1) return p; if (W < 0.4) { return kordel([[c[0] - dx * L, c[1] - dy * L], [c[0] + dx * L, c[1] + dy * L]], w); } return p.map(v => { const n = ((v[0] - c[0]) * -dy + (v[1] - c[1]) * dx) * (s - 1); return [v[0] - dy * n, v[1] + dx * n, v[2]]; }); }
// Querachse einer Waffe im Bild: zeigt sie zum Betrachter, wird sie wie in alten Zeichnungen aufgeklappt. Liefert (x, y) → Bildpunkt
function klappe(b, min0 = 0.7) { const a = P(b, 0, 0, 0), y = P(b, 0, 1, 0), x = P(b, 1, 0, 0), v = [y[0] - a[0], y[1] - a[1]], l = hypot(...v) || 1, n = [-v[1] / l, v[0] / l], w = [x[0] - a[0], x[1] - a[1]], qu = w[0] * n[0] + w[1] * n[1], z = abs(qu) / SX >= min0 ? w : [w[0] + n[0] * ((qu < 0 ? -1 : 1) * min0 * SX - qu), w[1] + n[1] * ((qu < 0 ? -1 : 1) * min0 * SX - qu)]; return (h, k, t = 0) => { const p = P(b, 0, k, t); return [p[0] + z[0] * h, p[1] + z[1] * h, p[2]]; }; }
function schwert(b, L, m = 1) {
  if (!da(b)) return; const k = tiefe(b, 0.05 * m, L * m), z = v => v.map(([y, x]) => [y * m, x * m]); teil(k, 'M', breit(ecke(b, z([[0.040, -0.023], [L * 0.6, -0.0195], [L - 0.055, -0.0165], [L, 0], [L - 0.055, 0.0165], [L * 0.6, 0.0195], [0.040, 0.023]])), 0.0150), stufe ? strich([P(b, 0, 0.06 * m, 0), P(b, 0, L * 0.72 * m, 0)], 0.5) : '', { roh: 1, sch: 0.007, frei: 0.012 });
  teil(k + 0.0005, 'L', kette([[b, 0, -0.050 * m, 0, 0.0115 * m], [b, 0, 0.030 * m, 0, 0.0115 * m]]), '', { sch: 0.006, frei: 0.005 }); griffe.push([k + 0.001, P(b, 0, -0.05, 0), P(b, 0, 0.03, 0)]); teil(k + 0.001, 'G', kette([[b, 0, 0.033 * m, -0.066 * m, 0.010 * m], [b, 0, 0.031 * m, 0, 0.0085 * m], [b, 0, 0.033 * m, 0.066 * m, 0.010 * m]]), '', { sch: 0.006, frei: 0.006 }); teil(k + 0.0011, 'G', kugel(P(b, 0, -0.066 * m, 0), 0.0195 * m), stufe > 1 ? tupf(P(b, 0, -0.066 * m, 0), SX * 0.005) : '', { sch: 0.008, frei: 0.008 });
}
const spitze = (b, y, k, dk, m = 1, stoff = 'M') => teil(dk + 0.0006, stoff, breit(quads(b, [[0, y - 0.016, -0.012], [0, y + 0.030 * m, -0.026 * m], [0, y + 0.135 * m, 0], [0, y + 0.030 * m, 0.026 * m], [0, y - 0.016, 0.012]]), 0.016 * m), stufe ? strich([P(b, 0, y, 0), P(b, 0, y + 0.11 * m, 0)], 0.42) : '', { roh: 1, sch: 0.007, frei: 0.010 });
const wickel = (b, y, r, k, stoff = 'T') => { if (stufe) teil(k + 0.0004, stoff, kette([[b, 0, y - 0.018, 0, r], [b, 0, y + 0.018, 0, r]]), '', { glatt: 1, sch: 0.006, frei: 0.005, dick: 0.8 }); };
// Wimpel am Schaft in Herrschaftsfarbe, weht nach hinten
const wimpel = (b, a, e, L, s) => { if (s && e > s.y1 + 0.02) { a -= e - s.y1; e = s.y1; } const p = [P(b, 0, a, -0.008), P(b, 0, mi(a, e, 0.42), -L * 0.9), P(b, 0, e, -0.008)]; if (abs(flaeche(p)) > SX * SX * 0.0012) teil((s?.k ?? tiefe(b, a, e)) - 0.0004, 'T', p, '', { roh: 1, dick: 0.8, sch: 0.006, frei: 0.004 }); };
function speer(b, y0, y1, r, m = 1) { if (!da(b)) return; const s = schaft(b, y0, y1, r, 'L', { kopf: 0.13 * m }); spitze(b, s.y1, 0, s.k, m); wickel(b, s.y1 - 0.040, r + 0.005, s.k); return s; }
// Fahnentuch: weht vom Schaft nach hinten (-z) und schlaegt zwei Wellen
function tuch(b, k, y0, L, H, n = 6) { const kp = P(B.HEAD, 0, 0.86, 0), rand = p => max(0, q * 3 - p[0], p[0] - VW + q * 3, q * 3 - p[1], p[1] - VH + q * 3) / SX, wert = e => { const m = P(b, 0, y0 + H * 0.4, -e * L * 0.45); return min(0.42, hypot(m[0] - kp[0], m[1] - kp[1]) / SX) - 0.8 * max(rand(P(b, 0, y0, -e * L)), rand(P(b, 0, y0 + H, -e * L))); }, vz = wert(-1) > wert(1) + 0.04 ? -1 : 1; for (let i = 0; i < 6 && max(rand(P(b, 0, y0, -vz * L)), rand(P(b, 0, y0 + H, -vz * L))) > 0.01; i++) L *= 0.87; const w = i => sin(i * 1.25 + 0.4) * 0.024 * i / n, o = [], u = [], m1 = [], m2 = [], pt = (i, h) => P(b, 0.030 * sin(i * 1.3) * (i / n), y0 + h + w(i), -vz * (0.012 + L * i / n)); for (let i = 0; i <= n; i++) { o.push(pt(i, H)); u.push(pt(i, 0)); if (i < n) { m1.push(pt(i, H * 0.345)); m2.push(pt(i, H * 0.655)); } } const e = pt(n - 1.1, H / 2); let i = ''; if (stufe) for (const j of [1, 2.4, 3.7]) i += strich([pt(j, H * 0.96), pt(j + 0.25, H * 0.6), pt(j + 0.1, H * 0.25)], 0.55, { spitz: 1 }) + (stufe > 1 ? strich([pt(j + 0.5, H * 0.05), pt(j + 0.35, H * 0.4)], 0.45, { spitz: 1 }) : ''); teil(k - 0.0004, 'T', o.concat([e], u.slice().reverse()), i, { m: flaech('P', [m1.concat([e], m2.slice().reverse())]) , glatt: 0, str: 0.6, sch: 0.022 }); }
function pfeil(b, L = 0.42, k = null, o = 0) { if (!da(b)) return; const a = P(b, 0, 0, 0), e = P(b, 0, L, 0), kk = k ?? tiefe(b, 0, L), v = [e[0] - a[0], e[1] - a[1]], l = hypot(...v) || 1, n = [-v[1] / l, v[0] / l], t = SX * 0.013, x = v[0] / l * t, y = v[1] / l * t, w = (s, f, g = f) => zahl(round(a[0] + x * s + n[0] * t * f), round(a[1] + y * s + n[1] * t * f)); if (l < SX * 0.03) return; teile.push({ k: kk + 0.002 + o, fertig: `<path d="${zug(dicht([a, e], SX * 0.06, false), () => max(q * 1.1, SX * 0.0085))}${`M${zahl(round(e[0] + x * 3), round(e[1] + y * 3))}L${zahl(round(e[0] - x + n[0] * t * 0.8), round(e[1] - y + n[1] * t * 0.8))} ${zahl(round(e[0] - x - n[0] * t * 0.8), round(e[1] - y - n[1] * t * 0.8))}z`}"/>` + (stufe && l > SX * 0.1 ? `<path fill="${F.P}" stroke="${TINTE}" stroke-width="${round(LW * 0.45 * 10) / 10}" d="M${w(1, 1)}L${w(5.4, 0.8)} ${w(6.2, 0)} ${w(5.4, -0.8)} ${w(1, -1)} ${w(1.8, 0)}z"/>` : '') }); }

const topf = (b, m, k) => { teil(k, 'L', loft(b, [[-0.044, 0.020], [-0.030, 0.034], [-0.006, 0.043], [0.016, 0.036], [0.028, 0.022]].map(v => v.map(z => z * m)), 14), stufe ? reif(0.6, b, 0.006 * m, 0.0435 * m, 0.0435 * m, 0, 0, 86, 6) + reif(0.5, b, -0.004 * m, 0.0435 * m, 0.0435 * m, 0, 0, 86, 6) : '', { sch: 0.016, str: 0.7 }); teil(k + 0.0005, 'L', loft(b, [[0.026 * m, 0.022 * m], [0.038 * m, 0.030 * m]], 14), '', { sch: 0.006 }); teil(k + 0.0006, 'U', huelle(ring(b, 0.039 * m, 0.024 * m, 0.024 * m)), '', { sch: 0 }); };
const flamme = (p, h, k) => { const f = (m, s) => [[-0.30, 0.02], [-0.42, 0.28], [-0.22, 0.52], [-0.26, 0.74], [0.02, 1.05], [0.10, 0.70], [0.34, 0.50], [0.36, 0.22], [0.22, 0]].map(([x, y]) => [p[0] + x * h * m * SX + s * SX, p[1] - y * h * m * SX]); teil(k, 'Z', f(1, 0), '', { glatt: 1, sch: 0, dick: 0.85, voll: 1 }); teil(k + 0.0003, 'G', f(0.62, 0.002), '', { glatt: 1, sch: 0, kein: 1, voll: 1 }); };

const WAFFE = {
  militia: () => { const b = B.WP, s = schaft(b, -0.58, 0.40, 0.012, 'L', { kopf: 0.29 }), y = s.y1, F = klappe(b), Z = [], rk = (p, r) => kugel(p, r, 10), arme = [-0.056, 0, 0.056].map(x => (x ? [F(x * 0.2, y - 0.012), F(x * 0.95, y + 0.026), F(x, y + 0.11), F(x * 1.04, y + 0.20)] : [F(0, y - 0.03), F(0, y + 0.03), F(0, y + 0.11), F(0, y + 0.215)]));
    for (const a of arme) for (let i = 0; i < 3; i++) Z.push(huelle(rk(a[i], [0.0125, 0.0105, 0.0085][i]).concat(rk(a[i + 1], [0.0105, 0.0085, 0.0025][i])))); teil(s.k + 0.0006, 'M', Z, '', { sch: 0.004, glatt: 1, dick: 0.9 }); wimpel(b, 0.22, 0.38, 0.24, s); },
  spearman: () => wimpel(B.WP, 0.52, 0.66, 0.18, speer(B.WP, -0.60, 0.72, 0.0115)),
  pikeman: () => wimpel(B.WP, 1.40, 1.58, 0.26, speer(B.WP, -0.62, 1.66, 0.0125, 1.1)),
  halberdier: () => { const b = B.WP; if (!da(b)) return; const s = schaft(b, -0.58, 1.06, 0.0135, 'B', { kopf: 0.24 }), y = s.y1 - 0.14; spitze(b, s.y1, 0, s.k, 1.35); teil(s.k + 0.0005, 'M', kette([[b, 0, y - 0.05, 0, 0.021], [b, 0, y + 0.10, 0, 0.019]]), '', { sch: 0.006 }); teil(s.k + 0.0006, 'M', breit(ecke(b, [[-0.06, 0.012], [-0.09, 0.062], [-0.05, 0.132], [0.03, 0.142], [0.10, 0.118], [0.11, 0.055], [0.06, 0.012]], 1, y), 0.048), stufe ? strich(ecke(b, [[-0.05, 0.118], [0.02, 0.128], [0.09, 0.104]], 1, y), 0.42) : '', { roh: 1, sch: 0.010, frei: 0.010 }); teil(s.k + 0.0004, 'M', breit(ecke(b, [[-0.03, -0.012], [-0.01, -0.055], [0.02, -0.098], [0.005, -0.105], [-0.05, -0.062], [-0.07, -0.012]], 1, y), 0.022), '', { roh: 1, sch: 0.006 }); },
  lightcav: () => { const s = speer(B.WP, -0.36, 0.62, 0.010, 0.88); if (s) wimpel(B.WP, 0.42, 0.54, 0.16, s); },
  javelin: g => { speer(B.WP, -0.36, 0.46, 0.0095, 0.8); if (g.includes('wurfspeer')) speer(B.X3, -0.36, 0.46, 0.0092, 0.8); },
  maceman: () => { const b = B.WH; if (!da(b)) return; const s = schaft(b, -0.075, 0.22, 0.0125, 'B'), K = kette([[b, 0, 0.215, 0, 0.022], [b, 0, 0.250, 0, 0.030], [b, 0, 0.285, 0, 0.020], [b, 0, 0.325, 0, 0.004]]); let i = ''; const c0 = P(b, 0, 0.245, 0), ph = Math.atan2(-zu(b, 1, 0, 0), zu(b, 0, 0, 1)), lang = abs(zu(b, 0, 1, 0)) < 0.8; // Schlagblaetter, zwei davon immer quer zum Blick
    for (let a = 0; a < 6; a++) { const w = a / 6 * TAU + ph, c = cos(w), n = sin(w), L = [[0.016, 0.190], [0.070, 0.234], [0.070, 0.256], [0.016, 0.300]].map(([r, y]) => P(b, c * r, y, n * r)); K.push(huelle(L)); if (stufe && L[1][2] > c0[2] - 0.01 && lang) i += strich([L[0], L[1]], 0.55) + strich([L[1], L[2]], 0.7) + strich([L[2], L[3]], 0.55); } teil(s.k + 0.001, 'M', K, i, { sch: 0.012, glatt: 1 }); },
  swordsman: () => schwert(B.WH, 0.46, 1.04),
  lord: () => schwert(B.WH, 0.41), climber: () => { const b = B.WH; if (!da(b)) return; const k = tiefe(b, 0.04, 0.2); teil(k, 'M', breit(ecke(b, [[0.034, -0.017], [0.15, -0.012], [0.215, 0], [0.15, 0.012], [0.034, 0.017]]), 0.010), stufe ? strich([P(b, 0, 0.05, 0), P(b, 0, 0.16, 0)], 0.42) : '', { roh: 1, sch: 0.006, frei: 0.008 }); teil(k + 0.0005, 'B', kette([[b, 0, -0.040, 0, 0.012], [b, 0, 0.026, 0, 0.011]]), '', { sch: 0.005 }); teil(k + 0.0006, 'M', kette([[b, 0, 0.030, -0.034, 0.0085], [b, 0, 0.030, 0.034, 0.0085]]), '', { sch: 0.004 }); griffe.push([k + 0.001, P(b, 0, -0.05, 0), P(b, 0, 0.03, 0)]); },
  monk: () => { const b = B.WP, s = schaft(b, -0.55, 0.55, 0.0140, 'L', { min: 0.34 }); wimpel(b, 0.30, 0.45, 0.22, s); for (const y of [s.y0 + 0.035, s.y1 - 0.035]) teil(s.k + 0.0005, 'M', kette([[b, 0, y - 0.026, 0, 0.0185], [b, 0, y + 0.026, 0, 0.0185]]), '', { sch: 0.006, frei: 0.006, glatt: 1 }); },
  axeman: () => { const b = B.WP; if (!da(b)) return; const s = schaft(b, -0.26, 0.37, 0.0140, 'B'), y = 0.305, m = 1.5; teil(s.k + 0.0005, 'M', kette([[b, 0, y - 0.020, -0.045, 0.016], [b, 0, y - 0.005, 0.01, 0.021]]), '', { roh: 0, sch: 0.006 }); teil(s.k + 0.0006, 'M', breit(ecke(b, [[-0.022, 0.012], [-0.030, 0.045], [-0.066, 0.082], [-0.030, 0.100], [0.012, 0.103], [0.040, 0.098], [0.064, 0.080], [0.026, 0.045], [0.020, 0.012]], m, y), 0.055), stufe ? strich(ecke(b, [[-0.052, 0.076], [-0.018, 0.090], [0.016, 0.091], [0.050, 0.076]], m, y), 0.42) : '', { roh: 1, sch: 0.012, frei: 0.012 }); },
  banner: () => { const b = B.WP, s = schaft(b, -0.58, 1.36, 0.0135, 'B', { kopf: 0.12 }); spitze(b, s.y1, 0, s.k, 0.85, 'G'); tuch(b, s.k, s.y1 - 0.45, 0.62, 0.42); },
  knight: g => { if (g.includes('reitschwert') || !da(B.WP)) { schwert(B.X3, 0.54, 1.06); return; } const b = B.WP, s = schaft(b, -0.42, 0.90, 0.0145, 'P', { kopf: 0.13, glatt: 1 }); if (stufe) for (let y = 0.02; y < s.y1 - 0.06; y += 0.26) teil(s.k + 0.0002, 'T', [P(b, 0, y, 0), P(b, 0, y + 0.05, 0)].reduce((a, c, i, o) => { const v = [o[1][0] - o[0][0], o[1][1] - o[0][1]], l = hypot(...v) || 1, n = [-v[1] / l * SX * 0.0125, v[0] / l * SX * 0.0125]; return i ? [...a, [c[0] + n[0], c[1] + n[1]], [c[0] - n[0], c[1] - n[1]], a[0]] : [[c[0] - n[0], c[1] - n[1]], [c[0] + n[0], c[1] + n[1]]]; }, []), '', { kein: 1, roh: 1, sch: 0, voll: 1 }); spitze(b, s.y1, 0, s.k, 0.9); teil(s.k + 0.0060, 'M', huelle(ring(b, -0.056, 0.042, 0.042).concat(ring(b, -0.105, 0.018, 0.018))), '', { sch: 0.010 }); const y = s.y1 - 0.17; if (y > 0.3) teil(s.k - 0.0003, 'T', quads(b, [[0, y, -0.01], [0, y + 0.02, -0.17], [0.01, y + 0.065, -0.10], [0, y + 0.12, -0.18], [0, y + 0.13, -0.01]]), '', { roh: 1, sch: 0.010 }); },
  sapper: () => { const b = B.WP, s = schaft(b, -0.22, 0.34, 0.0135); teil(s.k + 0.0005, 'M', kette([[b, 0, 0.290, -0.150, 0.004], [b, 0, 0.320, -0.08, 0.011], [b, 0, 0.328, 0, 0.018], [b, 0, 0.320, 0.08, 0.011], [b, 0, 0.280, 0.165, 0.004]]), '', { sch: 0.007 }); },
  bandit: () => { const b = B.WH; if (!da(b)) return; const k = tiefe(b, 0, 0.3); griffe.push([k, P(b, 0, -0.07, 0), P(b, 0, 0.1, 0)]); let i = ''; if (stufe) for (const [y, a] of [[0.20, 0.5], [0.24, 2.4], [0.28, 4.2], [0.23, 5.4]]) i += strich([P(b, cos(a) * 0.02, y, sin(a) * 0.02), P(b, cos(a) * 0.052, y + 0.006, sin(a) * 0.052)], 1.2, { spitz: 1 }); teil(k, 'L', kette([[b, 0, -0.07, 0, 0.012], [b, 0, 0.10, 0, 0.017], [b, 0, 0.27, 0, 0.031], [b, 0, 0.30, 0, 0.027]]), i, {}); },
  firebug: g => { if (g.includes('pechtopf')) { for (const b of g.includes('pechtopf2') ? [B.X3, B.X1] : [B.X3]) if (da(b)) { const k = P(b, 0, 0, 0)[2] + 0.03; topf(b, 1.9, k); flamme(P(b, 0, 0.074, 0), 0.055, k + 0.001); } } else if (da(B.WP)) { const k = tiefe(B.WP, -0.02, 0.1); griffe.push([k - 0.02, P(B.WP, 0, -0.01, 0), P(B.WP, 0, 0.07, 0)]); const m = tf(B.WP, 0, 0.03, 0); topf(B.WP, 1.15, max(k, P(B.WP, 0, 0.03, 0)[2]) + 0.004); if (m) flamme(P(B.WP, 0, 0.070, 0), 0.060, max(k, P(B.WP, 0, 0.03, 0)[2]) + 0.005); } if (da(B.WA)) { const b = B.WA, s = schaft(b, -0.09, 0.13, 0.0135, 'B'); teil(s.k + 0.0005, 'U', kette([[b, 0, 0.12, 0, 0.020], [b, 0, 0.17, 0, 0.026], [b, 0, 0.19, 0, 0.018]]), '', { sch: 0.006 }); flamme(P(b, 0, 0.18, 0), 0.115, s.k + 0.001); } },
  medic: g => { if (g.includes('flask') && da(B.TR)) { const b = B.TR, k = P(b, 0, 0, 0)[2] + 0.02; topf(b, 1.1, k); } },
  ladder: () => { const b = B.WA; if (!da(b)) return; const k = tiefe(b, -0.5, 0.5), y0 = kappe(b, -1.12, 0.3), y1 = kappe(b, 1.12, 0.3); for (let y = -1; y < 1.05; y += 0.25) if (y > y0 && y < y1) teil(k - 0.0002, 'L', kette([[b, 0, y, -0.105, 0.011], [b, 0, y, 0.105, 0.011]]), '', { sch: 0.005 }); for (const s of [-1, 1]) teil(k + (P(b, 0, 0, s)[2] > P(b, 0, 0, -s)[2] ? 0.0004 : -0.0004), 'L', kette([[b, 0, y0, s * 0.105, 0.0175], [b, 0, y1, s * 0.105, 0.0175]]), '', { sch: 0.008 }); },
};
// Bogen in der linken Hand, Sehne ueber den Nockpunkt WN, Pfeil in WA. S-fuermig geschweift, die Enden weisen nach vorn
function langbogen(H, g) {
  const b = B.WL; if (!da(b)) return; const C = [[-1, -0.062], [-0.72, -0.012], [-0.35, 0.012], [0, 0.006], [0.35, 0.012], [0.72, -0.012], [1, -0.062]].map(([a, z]) => P(b, 0, a * H, z)), k = tiefe(b, -H * 0.8, H * 0.8), d = weich(dicht(C, SX * 0.02, false), 10, false), n = d.length, l = [], r = [];
  for (let i = 0; i < n; i++) { const a = d[max(0, i - 1)], c = d[min(n - 1, i + 1)], v = hypot(c[0] - a[0], c[1] - a[1]) || 1, w = max(q * 0.9, SX * (0.0145 - 0.0085 * abs(i / (n - 1) * 2 - 1) ** 1.5)), x = (c[1] - a[1]) / v * w, y = -(c[0] - a[0]) / v * w; l.push([d[i][0] + x, d[i][1] + y]); r.push([d[i][0] - x, d[i][1] - y]); }
  const N = da(B.WN) ? P(B.WN, 0, 0, 0) : null, e0 = d[0], e1 = d[n - 1]; teile.push({ k: k - 0.0008, fertig: `<path fill="none" stroke="${TINTE}" stroke-width="${round(max(q * 0.45, LW * 0.45) * 10) / 10}" d="M${zahl(round(e0[0]), round(e0[1]))}L${N ? zahl(round(N[0]), round(N[1])) + 'L' : ''}${zahl(round(e1[0]), round(e1[1]))}"/>` });
  teil(k, 'L', l.concat(r.reverse()), '', { roh: 1, sch: 0.006, frei: 0.006 }); wickel(b, 0, 0.016, k, 'B'); griffe.push([k, C[2], C[4]]); pfeil(B.WA, 0.42, null, 0); if (g.includes('zweitpfeil')) pfeil(B.TR, 0.42); if (g.includes('pfeilbund') && da(B.X3)) for (const a of [-0.13, 0.02, 0.16]) { const p = P(B.X3, a * -0.4, -0.13, 0.018), e = P(B.X3, a * -1.6, 0.28, 0.018), kk = P(B.X3, 0, 0, 0)[2] - 0.004; teile.push({ k: kk, fertig: `<path d="${zug(dicht([p, e], SX * 0.08, false), () => max(q * 0.9, SX * 0.0075))}${stufe ? strich([p, [mi(p[0], e[0], 0.17), mi(p[1], e[1], 0.17)]], 1.5) + tupf(e, SX * 0.007) : ''}"/>` }); }
}
WAFFE.archer = g => langbogen(0.40, g); WAFFE.ranger = g => langbogen(0.37, g); WAFFE.poacher = g => langbogen(0.36, g);
WAFFE.xbowman = g => { const b = B.WP; if (!da(b)) return; const k = tiefe(b, -0.13, 0.22), oben = zu(b, 0, 0, -1) > 0, N = da(B.WN) ? P(B.WN, 0, 0, -0.018) : P(b, 0, 0.155, -0.018); // Saeule, Buegel, Sehne, Steigbuegel, Bolzen
  const F = klappe(b, 0.62), bu = [[-0.180, 0.142, 0.0055], [-0.112, 0.188, 0.0105], [0, 0.206, 0.0145], [0.112, 0.188, 0.0105], [0.180, 0.142, 0.0055]].map(([x, y, r]) => kugel(F(x, y, -0.005), r)), Bu = []; for (let i = 0; i < 4; i++) Bu.push(huelle(bu[i].concat(bu[i + 1])));
  teil(k + (oben ? 0.0012 : -0.0012), 'M', Bu, '', { sch: 0.006 }); teil(k, 'L', kette([[b, 0, -0.135, 0.014, 0.022], [b, 0, -0.03, 0.006, 0.0165], [b, 0, 0.215, 0, 0.0145]]), stufe > 1 ? strich([P(b, 0, -0.10, 0.010), P(b, 0, 0.02, 0.0)], 0.4) : '', { sch: 0.008 }); griffe.push([k + 0.001, P(b, 0, -0.12, 0.012), P(b, 0, 0.21, 0)]);
  const st = [[-0.024, 0.212], [-0.026, 0.245], [-0.014, 0.268], [0.014, 0.268], [0.026, 0.245], [0.024, 0.212]].map(([x, y]) => F(x, y)), a = F(-0.178, 0.143), c = F(0.178, 0.143), h = [P(b, 0, -0.02, 0.012), P(b, 0, -0.05, 0.030), P(b, 0, -0.085, 0.040)]; teile.push({ k: k + (oben ? 0.0020 : -0.0004), fertig: `<path fill="none" stroke="${TINTE}" stroke-width="${round(max(q * 0.45, LW * 0.5) * 10) / 10}" d="M${zahl(round(a[0]), round(a[1]))}L${zahl(round(N[0]), round(N[1]))}L${zahl(round(c[0]), round(c[1]))}"/><path d="${strich(st, 1.0, { von: 0.9 })}${strich(h, 1.3, { von: 0.9 })}"/>` });
  if (da(B.WA)) { const p = P(B.WA, 0, 0, -0.040), e = P(B.WA, 0, 0.19, -0.040); teile.push({ k: k + (oben ? 0.0025 : -0.0002), fertig: `<path d="${zug(dicht([p, e], SX * 0.06, false), () => max(q, SX * 0.010))}${tupf(e, SX * 0.008)}"/>` }); }
};
WAFFE.pavisier = WAFFE.xbowman;
WAFFE.engineer = () => { const b = B.TR; if (!da(b)) return; const s = schaft(b, -0.05, 0.27, 0.0125, 'B'); teil(s.k + 0.0005, 'M', kette([[b, 0, 0.265, -0.050, 0.020], [b, 0, 0.265, 0.045, 0.026]]), '', { sch: 0.008 }); };
const SCHILD = { spearman: [B.WS, 'kite'], maceman: [B.WS, 0.122], swordsman: [B.WS, 'heater'], knight: [B.WS, 'heater'], lightcav: [B.WL, 0.098], javelin: [B.WL, 0.102] };
// Weg der Waffe: Punkt auf der Klinge oder Spitze
const ORT = { militia: [B.WP, 0.58], spearman: [B.WP, 0.84], pikeman: [B.WP, 1.4], halberdier: [B.WP, 1.02, 0.14], javelin: [B.WP, 0.56], maceman: [B.WH, 0.27], swordsman: [B.WH, 0.47], lord: [B.WH, 0.41], climber: [B.WH, 0.21], monk: [B.WP, 0.55], axeman: [B.WP, 0.33, 0.13], banner: [B.WP, 1.05], sapper: [B.WP, 0.30, 0.15], bandit: [B.WH, 0.30], archer: [B.FAR, null], ranger: [B.FAR, null], poacher: [B.FAR, null], xbowman: [B.WP, 0.2], pavisier: [B.WP, 0.2], firebug: [B.FAR, null], medic: [B.FAR, null], engineer: [B.FAR, null], ladder: [B.WA, 0.6], lightcav: [B.WP, 0.64], knight: [B.WP, 1.0] };
const ENDE = { ...Object.fromEntries(Object.keys(ORT).map(t => [t, []])), militia: [[B.WP, -0.58, 1], [B.WP, 0.60, 1]], spearman: [[B.WP, -0.60, 1], [B.WP, 0.85, 1]], pikeman: [[B.WP, -0.62, 1], [B.WP, 1.05, 1]], halberdier: [[B.WP, -0.58, 1], [B.WP, 1.28, 1]], javelin: [[B.WP, -0.36, 1], [B.WP, 0.57, 1]], maceman: [[B.WH, 0.32]], swordsman: [[B.WH, 0.49]], lord: [[B.WH, 0.42]], climber: [[B.WH, 0.21]], monk: [[B.WP, -0.55, 1], [B.WP, 0.55, 1]], axeman: [[B.WP, -0.26], [B.WP, 0.41]], banner: [[B.WP, -0.5, 1], [B.WP, 1.25, 1]], sapper: [[B.WP, 0.34]], bandit: [[B.WH, 0.32]], archer: [[B.WL, -0.40], [B.WL, 0.40]], ranger: [[B.WL, -0.37], [B.WL, 0.37]], poacher: [[B.WL, -0.36], [B.WL, 0.36]], xbowman: [[B.WP, 0.26], [B.WP, -0.12]], pavisier: [[B.WP, 0.26], [B.WP, -0.12]], firebug: [[B.WA, 0.34], [B.WP, 0.12], [B.X3, 0.12]], lightcav: [[B.WP, -0.36, 1], [B.WP, 0.72, 1]], knight: [[B.WP, -0.35, 1], [B.WP, 0.75, 1], [B.X3, 0.58]], ladder: [[B.WA, -0.6, 1], [B.WA, 0.6, 1]] };

// Stangenwaffen: Hoehe von Fuss und Spitze am Schaft. stich() sagt, wie weit die Waffe in einer Bewegung nach vorn reicht (weit, in Kacheln vor dem Mann) und um welchen Winkel der Stoss im Aufprall an der Blickrichtung vorbeigeht (dreh). null bei Klingen, Kolben und Beilen
const STANGE = { militia: [-0.58, 0.61], spearman: [-0.60, 0.855], pikeman: [-0.62, 1.81], halberdier: [-0.58, 1.26], javelin: [-0.36, 0.57], lightcav: [-0.36, 0.72], monk: [-0.55, 0.55], banner: [-0.58, 1.47], knight: [-0.42, 1.03] }, STICHE = new Map();
export function stich(t, s, anim) {
  if (!STANGE[t]) return null; const k = `${t}${s}${anim}`; if (STICHE.has(k)) return STICHE.get(k); const c = clipVon(t, s, anim), ende = u => { stelle(t, s, anim, u, c); return da(B.WP) ? STANGE[t].map(y => tf(B.WP, 0, y, 0)) : null; };
  let r = null; const T = ende(c.hit ?? 0.5); if (T) { const i = T[1][2] > T[0][2] ? 1 : 0, dreh = Math.atan2(T[i][0], T[i][2]); let weit = 0; for (let n = 0; n <= 40; n++) { const q = ende(n / 40)?.[i]; if (q && abs(q[0] * cos(dreh) - q[2] * sin(dreh)) < 0.2) weit = max(weit, q[0] * sin(dreh) + q[2] * cos(dreh)); } r = { weit, dreh }; } STICHE.set(k, r); return r;
}

// ==================== DAS ROSS ====================
function pferd() {
  const mein = M, k = 1.12; M = R4; const V = (b, x, y, z, w = 0, b2 = b) => P2(b, b2, w, x * k, y * k, z * k);
  const ke = R => { const c = R.map(r => kugel(V(r[0], r[1], r[2], r[3], r[5] || 0, r[6] ?? r[0]), r[4] * k, 14)), o = []; for (let i = 0; i < c.length - 1; i++) o.push(huelle(c[i].concat(c[i + 1]))); return o; };
  const nah = zu(Q.BOD, 1, 0, 0) > 0 ? 1 : -1, rum = -0.30, stand = V(Q.BOD, 0, 0.56, 0)[2];
  // Beine: ferne zuerst
  for (const [a, b, s, hind] of [[Q.F1L, Q.F2L, 1, 0], [Q.F1R, Q.F2R, -1, 0], [Q.H1L, Q.H2L, 1, 1], [Q.H1R, Q.H2R, -1, 1]]) { const x = s * (hind ? 0.084 : 0.078), z = hind ? -0.265 : 0.255, kk = stand + rum + (s === nah ? 0.02 : -0.05) + (hind ? 0 : 0.002), G = hind ? [[a, x, 0.52, z, 0.098], [a, x, 0.40, z, 0.066], [a, x, 0.29, z, 0.036], [b, x, 0.275, z, 0.036], [b, x, 0.16, z, 0.025], [b, x, 0.075, z, 0.029]] : [[a, x, 0.50, z, 0.080], [a, x, 0.38, z, 0.055], [a, x, 0.265, z, 0.034], [b, x, 0.245, z, 0.034], [b, x, 0.15, z, 0.0235], [b, x, 0.075, z, 0.028]];
    teil(kk, s === nah ? 'H' : 'H2', ke(G.slice(s === nah || !hind ? 0 : 1)), '', { sch: 0.024, frei: 0, voll: s !== nah }); { const h = (y, r, o) => Array.from({ length: 10 }, (_, i) => V(b, x + cos(i / 10 * TAU) * r, y, z + o + sin(i / 10 * TAU) * r));  teil(kk + 0.001, 'U', huelle(h(0.055, 0.031, 0.006).concat(h(0.002, 0.043, 0.016))), '', { glatt: 1 }); } }
  // Schweif
  { const S = [[Q.TA1, 0, 0.655, -0.375, 0.022], [Q.TA1, 0, 0.60, -0.405, 0.032], [Q.TA1, 0, 0.50, -0.430, 0.044], [Q.TA2, 0, 0.36, -0.448, 0.046], [Q.TA2, 0, 0.24, -0.452, 0.026], [Q.TA2, 0, 0.17, -0.440, 0.004]]; let i = ''; if (stufe) for (const o of [-0.6, 0, 0.6]) i += strich(S.map(r => { const c = V(...r.slice(0, 4)); return [c[0] + o * r[4] * SX, c[1]]; }), 0.6); teil(stand + rum - 0.02, 'U', ke(S), i, { sch: 0.014 }); }
  // Rumpf, darueber die Decke
  teil(stand + rum + 0.03, 'H2', huelle(ke([[Q.BOD, 0, 0.590, -0.31, 0.112], [Q.BOD, 0, 0.565, 0, 0.135], [Q.CHE, 0, 0.600, 0.29, 0.105]]).flat()), '', { voll: 1 }); // liegt fast ganz unter der Decke
  const decke = (b, R, dk) => { // R: [x, z, oberer Rand y, Saum y] einmal um das Pferd
    const n = [], o = []; R.forEach(([x, z, h, s], i) => { const nx = R[(i + 1) % R.length]; for (let t = 0; t < 1; t += 0.5) { const l = (i * 2 + t * 2) | 0, zack = l % 2 ? 0.014 : -0.010; o.push(V(b, mi(x, nx[0], t) * 0.72, mi(h, nx[2], t), mi(z, nx[1], t) * 0.99)); n.push(V(b, mi(x, nx[0], t) * 1.14, mi(s, nx[3], t) + zack, mi(z, nx[1], t))); } }); const g = glocke(o, n); teil(stand + rum + dk, 'T', g.P, falten(g, 0.12, 0.85, 2, 0.75), { m: flaech('P', [streif(g, 0.015, 0.10)], 1), glatt: 1, str: 1.2, sch: 0.034, seite: 1 }); return g; };
  const rueck = ke([[Q.BOD, 0, 0.655, -0.345, 0.062], [Q.BOD, 0, 0.655, -0.20, 0.088], [Q.BOD, 0, 0.660, -0.10, 0.082]]);
  teil(stand + rum + 0.0395, 'T', huelle(rueck.flat()), '', { voll: 1 }); decke(Q.BOD, [[0.150, -0.10, 0.690, 0.345], [0.158, -0.27, 0.690, 0.285], [0.110, -0.405, 0.690, 0.262], [-0.110, -0.405, 0.690, 0.262], [-0.158, -0.27, 0.690, 0.285], [-0.150, -0.10, 0.690, 0.345]], 0.040);
  // Hals mit Maehne, Kopf mit Zaum
  const vk = max(stand + rum + 0.045, min(V(Q.NEK, 0, 0.75, 0.36)[2], d0 + 0.045)), hals = ke([[Q.CHE, 0, 0.600, 0.24, 0.118], [Q.NEK, 0, 0.655, 0.295, 0.104], [Q.NEK, 0, 0.735, 0.350, 0.083], [Q.NEK, 0, 0.815, 0.410, 0.064], [Q.HED, 0, 0.880, 0.462, 0.054]]); let mi1 = ''; const MA = [[0.640, 0.165], [0.735, 0.235], [0.810, 0.305], [0.880, 0.372], [0.935, 0.430]]; teil(vk, 'H', hals, mi1, { str: 1, sch: 0.032, frei: 0.018 });
  { const o = [], u = []; MA.forEach(([y, z], i) => { const b = i > 2 ? Q.HED : i ? Q.NEK : Q.CHE; o.push(V(b, 0, y + 0.034, z + 0.004)); u.push(V(b, nah * 0.062, y - 0.062 + (i % 2) * 0.016, z + 0.052)); }); let i = ''; if (stufe) for (let j = 0; j < MA.length; j++) i += strich([o[j], [mi(o[j][0], u[j][0], 0.5) - SX * 0.006, mi(o[j][1], u[j][1], 0.5)], u[j]], 0.7, { spitz: 1 }); teil(vk + 0.001, 'U', o.concat(u.slice().reverse()), i, { sch: 0.010, glatt: 1 }); }
  decke(Q.CHE, [[0.166, 0.125, 0.670, 0.315], [0.166, 0.225, 0.655, 0.275], [0.128, 0.335, 0.640, 0.262], [0.02, 0.405, 0.620, 0.268], [-0.02, 0.405, 0.620, 0.268], [-0.128, 0.335, 0.640, 0.262], [-0.166, 0.225, 0.655, 0.275], [-0.166, 0.125, 0.670, 0.315]], vk - stand - rum + 0.002);
  { const T = 0.80, c = cos(T), s = sin(T), h = (z, y, x = 0) => [x, 0.875 - s * z + c * y, 0.485 + c * z + s * y], K = (z, y, r, x) => [Q.HED, ...h(z, y, x), r], kopf = ke([K(-0.03, 0, 0.056), K(0.045, -0.004, 0.064), K(0.130, -0.004, 0.047), K(0.195, -0.004, 0.0355), K(0.240, -0.002, 0.0375), K(0.262, -0.016, 0.030)]), H = (z, y, x) => V(Q.HED, ...h(z, y, x)); let i = ''; for (const o of [-1, 1]) if (zu(Q.HED, o, 0, 0) > -0.25) { if (stufe) i += tupf(H(0.050, 0.026, o * 0.052), SX * 0.0105) + strich([H(0.030, 0.040, o * 0.050), H(0.052, 0.045, o * 0.052), H(0.078, 0.028, o * 0.048)], 0.7) + strich([H(0.236, 0.016, o * 0.031), H(0.252, 0.014, o * 0.031), H(0.256, 0.002, o * 0.030)], 1.6) + strich([H(0.272, -0.018, o * 0.022), H(0.235, -0.022, o * 0.034), H(0.215, -0.018, o * 0.036)], 0.6); else i += tupf(H(0.050, 0.026, o * 0.052), q * 0.6); }
    teil(vk + 0.004, 'H', kopf, i, { str: 0.7, sch: 0.022, frei: 0.016 }); for (const o of [nah, -nah]) teil(vk + (o === nah ? 0.0045 : 0.0035), 'H', ke([[Q.HED, ...h(-0.040, 0.050, o * 0.026), 0.020], [Q.HED, ...h(-0.062, 0.100, o * 0.034), 0.0155], [Q.HED, ...h(-0.078, 0.142, o * 0.034), 0.003]]), '', { sch: 0.007 });
    if (stufe) { const zr = (z, r, r2) => { const o = []; for (let a = -100; a <= 100; a += 25) o.push(a); return o.map(a => { const w = a * D; return H(z, -0.004 + cos(w) * r2 * 1.02, nah * sin(w) * r * 1.0); }); }; const L = [zr(0.185, 0.040, 0.044), zr(0.022, 0.058, 0.068)], back = [H(0.185, -0.015, nah * 0.041), H(0.10, -0.02, nah * 0.050), H(0.022, -0.02, nah * 0.058)]; for (const l of L) teil(vk + 0.0052, 'T', kordel(l, 0.0062), '', { sch: 0, glatt: 0, dick: 0.7, voll: 1 }); teil(vk + 0.0051, 'T', kordel(back, 0.0058), '', { sch: 0, glatt: 0, dick: 0.7, voll: 1 }); } if (stufe) { const a = H(0.180, -0.030, nah * 0.040), e = V(Q.BOD, nah * 0.05, 0.85, 0.10); teil(vk + 0.006, 'T', kordel([a, [mi(a[0], e[0], 0.5), max(a[1], e[1]) * 0.35 + mi(a[1], e[1], 0.5) * 0.65 + SX * 0.05], e], 0.006), '', { sch: 0, glatt: 0, dick: 0.7, voll: 1 }); } }
  // Sattel mit Boegen
  { const st = stand + rum + 0.050; for (const [z, h, x] of [[-0.118, 0.095, 0.082], [0.082, 0.070, 0.072]]) teil(z < 0 ? st : st + 0.001, 'L', huelle([[-x, 0.690], [x, 0.690], [x * 0.7, 0.700 + h], [-x * 0.7, 0.700 + h]].flatMap(([a, y]) => [V(Q.BOD, a, y, z - 0.010), V(Q.BOD, a, y, z + 0.012)])), '', { sch: 0.012 });  }
  M = mein; return { fern: stand + rum - 0.06, nah: stand + rum + 0.052, naht: nah };
}

// ==================== DAS BLATT ====================
const BLICK = { rechts: 62, links: -62, vorn: 18 }, KNOCHEN = new Float32Array(NK), TIER = new Float32Array(NK);
const winkel = b => (typeof b === 'number' ? b : BLICK[b] ?? BLICK.rechts);
function optionen(t, s, o) { const w = max(16, round(o.w || (o.h ? o.h * 0.8 : 120))), h = max(16, round(o.h || w * 1.25)), f = o.farbe ? alsHex(hex(o.farbe)) : ZINNOBER; return { w, h, b: winkel(o.blick), f, papier: o.papier || PAPIER, boden: o.boden !== false && o.ausschnitt !== 'brust', brust: o.ausschnitt === 'brust', bahn: !!o.bahn, titel: o.titel || '' }; }
const kamera = b => { c0 = cos(b * D); s0 = sin(b * D); ce = cos(9 * D); se = sin(9 * D); };
const stelle = (t, s, anim, u, c) => { M = setze(c, u, KNOCHEN); if (TROOPS[t].ride) { TIER.fill(0); ross(anim)(u, TIER, 0); R4 = TIER; } };
// Ausschnitt: gilt fuer die ganze Bewegung, damit Schluesselbilder nebeneinander gleich gross sind und auf einer Linie stehen
const RAHMEN = new Map();
function rahmen(t, s, anim, O) {
  const k = `${t}${s}${anim}|${O.b}|${O.w}x${O.h}`; let r = RAHMEN.get(k); if (r) return r; const c = clipVon(t, s, anim), d = TROOPS[t], a = [1e9, 1e9, -1e9, -1e9], v = [1e9, 1e9, -1e9, -1e9]; SX = 1; OX = OY = 0; kamera(O.b); const nimm = (g, p, e) => { g[0] = min(g[0], p[0] - e); g[2] = max(g[2], p[0] + e); g[1] = min(g[1], p[1] - e); g[3] = max(g[3], p[1] + e); };
  const us = c.hit === undefined ? [0, 0.25, 0.5, 0.75] : [0, c.hit * 0.45, c.hit * 0.75, c.hit, mi(c.hit, 1, 0.3), mi(c.hit, 1, 0.65)]; for (const u of us) { stelle(t, s, anim, u, c); nimm(a, P(B.HEAD, 0, 0.90, 0), d.ride ? 0.18 : 0.13); nimm(a, P(B.TOR, 0, 0.6, 0), 0.15); if (d.ride) { const m = M; M = R4; for (const [x, y, z, e, b] of [[0, 0.66, -0.50, 0.12, Q.BOD], [0, 0.70, 0.80, 0.09, Q.HED], [0, 1.02, 0.50, 0.09, Q.HED]]) nimm(a, P(b, x * 1.12, y * 1.12, z * 1.12), e); M = m; } else for (const [b, x, z] of [[B.FTL, 0.063, 0.1], [B.FTR, -0.063, 0.1], [B.FTL, 0.063, -0.03], [B.FTR, -0.063, -0.03]]) nimm(a, P(b, x, 0.02, z), 0.02); for (const [b, x] of [[B.FAL, 0.127], [B.FAR, -0.127]]) nimm(a, P(b, x, 0.37, 0), 0.05);
    for (const [b, y, lang] of ENDE[t]) if (da(b)) { nimm(lang ? v : a, P(b, 0, y, 0), 0.03); if (lang) nimm(a, P(b, 0, kl(y, -0.22, 0.27), 0), 0.03); } }
  // ganze Laenge, wenn Platz ist; sonst bleibt der Mann gross und der Schaft wird im Bild gekuerzt
  const m = 0.045 * min(O.w, O.h) + 1, W = O.w - 2 * m, H = O.h - 2 * m - O.h * 0.03, um = [min(a[0], v[0]), min(a[1], v[1]), max(a[2], v[2]), max(a[3], v[3], 0.02)], eng = min(W / (a[2] - a[0]), H / (max(a[3], 0.02) - a[1])), ganz = min(W / (um[2] - um[0]), H / (um[3] - um[1])), hoch = d.ride ? 1.95 : 1.05, S = min(eng, max(ganz, min(eng, O.h * (O.h < 72 ? 0.84 : d.ride ? 0.66 : 0.70) / hoch))), x0 = ganz >= S - 1e-6 ? um : a;
  let cx = (x0[0] + x0[2]) / 2; if (x0 === a && um[2] > -1e8) { const frei = (W / S - (a[2] - a[0])) / 2, zug = (um[0] + um[2]) / 2 - cx; cx += kl(zug, -frei, frei); } const unten = max(a[3], 0.02); r = { S, x: O.w / 2 - cx * S, y: O.h - m - O.h * 0.03 - unten * S, unten }; if (RAHMEN.size > 400) RAHMEN.clear(); RAHMEN.set(k, r); return r;
}
const streu = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 2147483645) + 1; };
// Brustbild: Kopf und Schultern in der gezeigten Haltung
function brustbild(t, O) { SX = 1; OX = OY = 0; kamera(O.b); const k = P(B.HEAD, 0, 0.86, 0), r = P(B.TOR, 0, 0.64, 0), hut = { knight: 0.16, ranger: 0.05, climber: 0.05, sapper: 0.05 }[t] || 0, S = min(O.h / (0.56 + hut), O.w / 0.46); return { S, x: O.w / 2 - mi(k[0], r[0], 0.45) * S, y: O.h * (0.40 + hut * 0.75) - k[1] * S }; }
function blatt(t, s, anim, O, u = 0) { let r; if (O.brust) { stelle(t, s, anim, u, clipVon(t, s, anim)); r = brustbild(t, O); } else r = rahmen(t, s, anim, O); ganz = O.brust; q = min((TROOPS[t].ride ? 760 : 998) / O.h, 4); grob = min(q, 2.5) < 2.5 ? 2.5 : q; VW = O.w * q; VH = O.h * q; SX = r.S * q; OX = r.x * q; OY = r.y * q; kamera(O.b); { const h = O.h * (O.brust ? 1.8 : 1); stufe = h < 72 ? 0 : h < 170 ? 1 : 2; } LW = max(SX * 0.0080, q * (stufe ? 0.80 : 0.95)); F = farben(O.f, O.papier); saat = streu(t + s + anim); marke = 'z'; nummer = 0; teile = []; return r; }
const huell = (O, x) => `<svg xmlns="http://www.w3.org/2000/svg" width="${O.w}" height="${O.h}" viewBox="0 0 ${round(VW)} ${round(VH)}" fill="${TINTE}" stroke="${TINTE}" stroke-width="${ein(LW * 0.72)}" stroke-linejoin="round" ${O.titel ? `role="img" aria-label="${O.titel.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)}"` : 'aria-hidden="true"'}>${x}</svg>`;

function boden(r, d) { // Bodenstrich: ein Zug unter den Fuessen, Schattenlavur, ein paar Halme
  const y = OY + 0.012 * SX, f = d.ride ? [-0.62, 0.62] : [P(B.FTL, 0.063, 0.02, 0.04)[0], P(B.FTR, -0.063, 0.02, 0.04)[0]].map(x => (x - OX) / SX).sort((a, b) => a - b), a = OX + (f[0] - 0.20) * SX, e = OX + (f[1] + 0.24) * SX, n = 12, z = []; for (let i = 0; i <= n; i++) z.push([mi(a, e, i / n), y + SX * (0.010 * sin(i * 0.9 + 1) + 0.012)]); let s = strich(z, 1.05, { von: 0.15 });
  if (stufe) { const m = mi(a, e, 0.62); s += strich([[m, y + SX * 0.040], [mi(m, e, 0.5), y + SX * 0.036], [e + SX * 0.03, y + SX * 0.042]], 0.7, { von: 0.2 }); for (const [x, l] of [[a + SX * 0.05, 1], [a + SX * 0.065, 0.7], [e - SX * 0.10, 0.8]]) s += strich([[x, y + SX * 0.018], [x + SX * 0.006 * l, y - SX * 0.012 * l], [x + SX * 0.018 * l, y - SX * 0.034 * l]], 0.7, { spitz: 1 }); }
  const c = (a + e) / 2 + SX * 0.03, w = (e - a) * 0.40, o = []; for (let i = 0; i < 16; i++) o.push([c + cos(i / 16 * TAU) * w, y + sin(i / 16 * TAU) * SX * 0.030]); teile.push({ k: -9, fertig: `<path fill="${F.P2}" d="${start(o[0]) + zieh([...o, o[0]])}z"/><path d="${s}"/>` });
}

const LAGER = new Map(), merke = (k, f) => { let v = LAGER.get(k); if (v !== undefined) { LAGER.delete(k); LAGER.set(k, v); return v; } v = f(); LAGER.set(k, v); if (LAGER.size > 360) LAGER.delete(LAGER.keys().next().value); return v; };
const kennung = (a, t, s, anim, u, O) => [a, t, s, anim, u.toFixed(3), O.w, O.h, O.b, O.f, O.papier, +O.boden, +O.bahn, +O.brust, O.titel].join('|');
const truppe = (t, s) => [TR[t] ? t : 'spearman', s === 1 || s === 2 ? s : 0];

export function figur(t, s = 0, anim = 'guard', u = 0, o = {}) {
  [t, s] = truppe(t, s); const O = optionen(t, s, o), c = clipVon(t, s, anim); u = c.loop ? u - floor(u) : kl(u, 0, 1); const key = kennung('f', t, s, anim, u, O);
  return merke(key, () => {
    const W = TR[t], d = TROOPS[t], bahn = O.bahn ? spur(t, s, anim, O) : '', r = blatt(t, s, anim, O, u), g = geraet(t, s, anim); stelle(t, s, anim, u, c); griffe = []; schlicht = !!d.ride; if (schlicht) grob *= 1.25; marke = 'z' + (streu(key) % 1679616).toString(36);
    d0 = P(B.TOR, 0, 0.60, 0)[2]; dH = P(B.HEAD, 0, 0.85, 0)[2]; dB = P(B.PEL, 0, 0.44, 0)[2]; if (O.boden) boden(r, d); let R = null; if (d.ride) R = pferd();
    WAFFE[t]?.(g); const nT = teile.length; for (const e of [-1, 1]) bein(W, e); if (R) for (let i = nT; i < teile.length; i++) teile[i].k = teile[i].k - dB + 0.07 + 0; // Beine im Sattel, siehe unten
    if (R) { const m = teile.splice(nT), nah = R.naht; const je = m.length / 2; m.forEach((x, i) => { const links = i >= je; x.k = ((links ? 1 : -1) === nah ? R.nah : R.fern) + (i % je) * 0.0004; teile.push(x); }); }
    rumpf(W); rock(W); for (const e of [-1, 1]) arm(W, e); if (SCHILD[t]) { const x = 0.127, e = P(B.FAL, x, 0.53, 0)[2], h = P(B.FAL, x, 0.378, 0)[2], tief = mi(e, h, 0.6); schild(SCHILD[t][0], SCHILD[t][1], tief > d0 + 0.02 ? max(tief, d0 + 0.066) : tief); } ruecken(W); kopf(W);
    teile.sort((a, b) => a.k - b.k); sieben(); const start = saat, fein = grob; let x = ''; for (karg = stufe > 1 ? 1 : 0; karg < 4; karg++) { saat = start; nummer = 0; grob = fein * [1, d.ride ? 1.6 : 1.3, 1.7, 2.3][karg]; x = bahn && ohne(bahn); for (const e of teile) x += e.fertig ? ohne(e.fertig) : male(e); if (x.length < GRENZE || karg > 0 && d.ride) break; } karg = 0; teile = []; return huell(O, x);
  });
}

// Teile, die ganz unter einem spaeteren liegen, fallen weg
function sieben() {
  const K = teile.map(g => { if (!g.P) return null; const b = kasten(g.P[0]); for (let i = 1; i < g.P.length; i++) { const c = kasten(g.P[i]); b[0] = min(b[0], c[0]); b[1] = min(b[1], c[1]); b[2] = max(b[2], c[2]); b[3] = max(b[3], c[3]); } return b; }), r = SX * 0.004;
  teile = teile.filter((g, i) => { const a = K[i]; if (!a) return true; if (a[2] < 0 || a[3] < 0 || a[0] > VW || a[1] > VH) return false; const D = []; for (let j = i + 1; j < teile.length; j++) { const b = K[j]; if (b && b[0] < a[2] && b[2] > a[0] && b[1] < a[3] && b[3] > a[1]) D.push(...teile[j].P); } if (!D.length) return true; const zu = v => { for (const d of D) if (innen(d, v[0] + r, v[1]) && innen(d, v[0] - r, v[1])) return true; return false; }; return !(g.P.every(p => p.every(zu)) && g.P.every(p => dicht(p, SX * 0.035, true).every(zu))); });
}

// ---------- Schluesselbilder ----------
const messe = (t, s, anim, us) => { kamera(62); SX = 1; OX = OY = 0; const c = clipVon(t, s, anim), [b, y, z] = ORT[t]; return us.map(u => { stelle(t, s, anim, u, c); const w = da(b) ? b : TROOPS[t].ride ? B.X3 : B.FAR, a = w === B.FAR ? tf(B.FAR, -0.127, 0.37, 0) : tf(w, 0, w === B.X3 ? 0.55 : y, z || 0), h = tf(B.FAR, -0.127, 0.37, 0), l = tf(B.FAL, 0.127, 0.37, 0), k = tf(B.TOR, 0, 0.7, 0); return [...a.map(v => v * 0.6), ...h, ...l.map(v => v * 0.7), ...k.map(v => v * 1.2)]; }); };
const weit = (a, b) => sqrt(a.reduce((q, v, i) => q + (v - b[i]) ** 2, 0));
const PLAN = new Map();
// Waehlt n Zeitpunkte: Hut, Ausholen (groesster Abstand vom Aufprall), Aufprall genau bei hit, Nachschwung (am weitesten von Aufprall und Hut), Hut. Weitere Bilder fuellen die groessten Luecken
function plan(t, s, anim, n) {
  const k = `${t}${s}${anim}${n}`; let r = PLAN.get(k); if (r) return r; const c = clipVon(t, s, anim), wehr = anim === 'parry', schuss = anim === 'shoot' || anim === 'xshoot' || anim === 'throw' || anim === 'feat' && /archer|xbowman|ranger|poacher|javelin|firebug/.test(t);
  if (c.loop) r = Array.from({ length: n }, (_, i) => ({ u: i / n, n: '' })); else {
    const N = 40, us = Array.from({ length: N + 1 }, (_, i) => i / N), h = c.hit ?? 0.5, V = messe(t, s, anim, [...us, h]), H = V.pop(), i0 = us.filter(u => u < h).length, L = { u: h, n: c.hit === undefined ? '' : wehr ? 'Abwehr' : anim === 'flinch' ? 'Treffer' : schuss ? (t === 'javelin' || t === 'firebug' ? 'Wurf' : 'Schuss') : 'Aufprall' };
    let a = -1, am = -1, z = -1, zm = -1; for (let i = 1; i < N; i++) { const u = us[i]; if (u > h * 0.2 && u < h * 0.92) { const w = weit(V[i], H) + 0.35 * weit(V[i], V[0]); if (w > am) { am = w; a = i; } } if (u > h + (1 - h) * 0.12 && u < h + (1 - h) * 0.72) { const w = min(weit(V[i], H), weit(V[i], V[N]) * 1.15); if (w > zm) { zm = w; z = i; } } }
    const A = h * c.dur > 0.12 && a > 0 ? { u: us[a], n: wehr ? 'Anheben' : 'Ausholen' } : null, Z = z > 0 ? { u: us[z], n: schuss && !A ? 'Nachlegen' : 'Nachschwung' } : null, h0 = { u: 0, n: A || !schuss ? 'Hut' : 'Anschlag' }, h1 = { u: 1, n: 'Hut' };
    r = (n <= 1 ? [L] : n === 2 ? [A || h0, L] : n === 3 ? [A ? h0 : h0, A || L, A ? L : Z] : n === 4 ? [h0, A, L, Z] : [h0, A, L, Z, h1]).filter(Boolean); if (n <= 1 && c.hit === undefined) r = [{ u: 0.5, n: '' }];
    while (r.length < n) { let b = -1, m = -1; for (let i = 0; i < r.length - 1; i++) { let l = 0; const p = floor(r[i].u * N), e = Math.ceil(r[i + 1].u * N); for (let j = p; j < e; j++) l += weit(V[j], V[j + 1]); l *= 1 + (e - p) / N; if (e - p > 1 && l > m) { m = l; b = i; } } if (b < 0) break; r.splice(b + 1, 0, { u: (r[b].u + r[b + 1].u) / 2, n: '' }); } if (i0 < 0) r = [];
  }
  PLAN.set(k, r); return r;
}
export function streifen(t, s = 0, anim = 'hew', o = {}) { [t, s] = truppe(t, s); return plan(t, s, anim, kl(round(o.n || 5), 1, 24)).map(e => ({ u: e.u, n: e.n, svg: figur(t, s, anim, e.u, o) })); }

// ---------- Weg der Waffe ----------
// Federzug entlang der Waffenspitze: duenn beim Ausholen, voll im Aufprall, duenn im Auslauf. Setzt den Ausschnitt von figur() voraus, damit beides uebereinander passt
function spur(t, s, anim, O) {
  blatt(t, s, anim, O); const c = clipVon(t, s, anim), h = c.hit ?? 0.5, von = c.loop ? 0 : max(0, h * 0.35), bis = c.loop ? 1 : min(1, h + (1 - h) * 0.42), n = 34, p = [], [b, y, z] = ORT[t], us = []; let reicht = 1; // Anteil: so weit reicht der (im Bild gekuerzte) Schaft
  const ort = u => { stelle(t, s, anim, u === 1 && c.loop ? 0 : u, c); const w = da(b) ? b : TROOPS[t].ride ? B.X3 : B.FAR, l = w === B.X3 ? 0.56 : y; return { w, l }; };
  for (let i = 0; i <= n; i++) { us.push(mi(von, bis, i / n)); if (i % 3 === 0 && y) { const { w, l } = ort(us[i]); if (w !== B.FAR) reicht = min(reicht, kappe(w, l) / l); } } for (const u of us) { const { w, l } = ort(u); p.push(w === B.FAR ? P(B.FAR, -0.127, 0.37, 0) : P(w, 0, l * reicht, (z || 0) * reicht)); }
  const e = weich(p.map(v => [kl(v[0], q * 2, VW - q * 2), kl(v[1], q * 2, VH - q * 2)]), 2, false); let L = 0; const l = [0]; for (let i = 1; i < e.length; i++) l.push(L += hypot(e[i][0] - e[i - 1][0], e[i][1] - e[i - 1][1])); if (L < SX * 0.05) return ''; let ih = 0; us.forEach((u, i) => { if (abs(u - h) < abs(us[ih] - h)) ih = i; }); const th = l[ih] / L, f = dicht(e, max(q * 2, L / 70), false), m = f.length - 1, B0 = SX * 0.030;
  const d = zug(weich(f, 1, false), (i, t) => { const k = c.loop ? sin(t * PI) : t < th ? (t / (th || 1)) ** 1.6 : max(0, 1 - (t - th) / (1 - th || 1)) ** 1.1; return LW * 0.25 + B0 * k * sin(min(1, (min(t, 1 - t) * m + 0.4) / 3) * PI / 2); }), g = e[ih], r = SX * 0.030; let x = `<path fill="${F.G}" d="${d}"/>`; if (!c.loop && c.hit !== undefined) { let k = ''; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.35; k += strich([[g[0] + cos(a) * r * 0.9, g[1] + sin(a) * r * 0.9], [g[0] + cos(a) * r * 2, g[1] + sin(a) * r * 2]], 0.9, { spitz: 1 }); } x += `<path fill="${F.T2}" d="${k}"/>`; } return x;
}
export function bogen(t, s = 0, anim = 'hew', o = {}) { [t, s] = truppe(t, s); const O = optionen(t, s, o); return merke(kennung('b', t, s, anim, 0, O), () => { const x = spur(t, s, anim, O); return huell(O, ohne(x)); }); }
