// Türme und Tore mit Eigenart: ein Baukasten, dessen Teile (Sockel, Wand, Kragsteine, Platte, Zinnen, Hurde, Dach) alle am Rand eines Vielecks entlanglaufen. So passt jede Krone auf jeden Grundriss.
// Maße, Wahl und Handschrift der Bauherren: js/data/turmformen.js. Regeln und Katalog: docs/BURGEN.md. Eingehängt wird über form() in js/render/buildings.js (model()).
// Rahmen wie in burg.js: Ursprung Mitte der Grundfläche auf Bodenhöhe. Turm: +z = Tür (Hof), -z = Feind. Tor: +z = Feldseite. Bis 3,4 über dem Boden bleibt der Schaft an den Andockseiten so breit wie bisher.
// Bedingte Teile (when): 'dach' untere Dachhaut einer Dachseite, viermal gesetzt: Will der Spieler hineinsehen, fehlen die Seiten zur Kamera (die Haube darüber und die Gratsparren bleiben) · 'feld' Brüstung oder Hurde einer Kachel, offen, wo der Wehrgang mit Stufen heraufkommt · 'stutzen' füllt den Zwickel zwischen Mauer und runder Wand, nur wo eine Mauer anstößt
// make(m, v, lvl, bw, mnt): Mit mnt steht ein Geschütz auf der Platte, dann rücken Aufsatz und Kran zur Seite. Alles, was hoch hinausragt, gehört zum festen Netz: So neigt es sich und fällt mit dem Turm
// Aufbau: 1. Grundrisse  2. Mauerwerk  3. Krone  4. Holz und Dach  5. Türme 3x3  6. Türme 4x4  7. Tore  8. form()
import { Vector3 } from '../../../lib/three.webgpu.js';
import { LAY, alsBau } from '../kit.js';
import { LAY_SCALE } from '../textures.js';
import { P } from '../palette.js';
import { hash2 } from '../../core/rng.js';
import { TURMFORM } from '../../data/turmformen.js';
import { S, KAPPE, HOLZ, mix, dim, q4, kiste, seiten, wand, torwand, durchfahrt, bogensteine, sockelstueck, sockel, mauer4, eckquader, gatter, stab, balken, zinne, spalt, bogenfenster, turmtuer, rundbossen, knauf, leiter, fahne, fackel, banner, deckel, steinhaufen, verwittern, lookout } from './burg.js';

const V = (x, y, z) => new Vector3(x, y, z), PI = Math.PI, { sin, cos, min, max, abs, round, hypot, atan2 } = Math;
const EICHE = { c: P.oakLight, lay: LAY.TIMBER }, TRAUF = { c: P.oak, lay: LAY.TIMBER }, FINSTER = { c: P.dark, noAO: true }, BELAG = { c: S.deck, lay: LAY.ASHLAR }, BOHLE = { c: S.board, lay: LAY.PLANKS };
const BRUST = 0.42, ZIN = 0.42, ZD = 0.24, TRAUFE = 1.75; // Brüstung und Zinne samt Deckplatte 0,92 (ZINNE in masse.js); Höhe der Traufe über der Platte

// ---------- 1. Grundrisse: Ecken [x, z] gegen den Uhrzeigersinn von oben, Kante 0 zeigt nach +z. g[i] = 1: Ecke i liegt auf einer Rundung ----------
const eck = (x, z = x) => ({ p: [[-x, z], [x, z], [x, -z], [-x, -z]], g: [0, 0, 0, 0] });
const kreis = (r, n = 22) => ({ p: Array.from({ length: n }, (_, i) => { const a = (i - 0.5) / n * 2 * PI; return [sin(a) * r, cos(a) * r]; }), g: Array(n).fill(1), r });
const halb = (r, v, n = 10) => ({ p: [[-r, v], [r, v], ...Array.from({ length: n + 1 }, (_, i) => { const a = PI / 2 + PI * i / n; return [sin(a) * r, cos(a) * r]; })], g: [0, 0, ...Array(n + 1).fill(1)], r });
const keil = h => ({ p: [[-h, h], [h, h], [h, -0.12 * h], [0, -1.2 * h], [-h, -0.12 * h]], g: [0, 0, 0, 0, 0] });
const lote = G => { const n = G.p.length; return G.p.map((a, i) => { const b = G.p[(i + 1) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(a[1] - b[1]) / l, (b[0] - a[0]) / l]; }); }; // Außenrichtung je Kante
const weiter = (G, e) => { const E = lote(G), n = E.length; return { ...G, r: G.r && G.r + e, p: G.p.map(([x, z], i) => { const a = E[(i + n - 1) % n], b = E[i], d = 1 + a[0] * b[0] + a[1] * b[1]; return [x + (a[0] + b[0]) * e / d, z + (a[1] + b[1]) * e / d]; }) }; }; // Kanten parallel nach außen
const mal = (G, k) => ({ ...G, r: G.r && G.r * k, p: G.p.map(([x, z]) => [x * k, z * k]) });
// jede Kante im eigenen Rahmen: x längs (von außen gesehen nach rechts), +z nach außen, z = 0 auf der Wand
const kanten = (m, G, fn, ohne = []) => { const n = G.p.length; for (let i = 0; i < n; i++) { if (ohne.includes(i)) continue; const a = G.p[i], b = G.p[(i + 1) % n]; m.at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, atan2(a[1] - b[1], b[0] - a[0]), m => fn(m, hypot(b[0] - a[0], b[1] - a[1]), i)); } };
const bogenkante = (G, i) => G.g[i] && G.g[(i + 1) % G.p.length], gerade = G => G.p.map((_, i) => i).filter(i => !bogenkante(G, i)), krumm = G => G.p.map((_, i) => i).filter(i => bogenkante(G, i));

// ---------- 2. Mauerwerk ----------
// Streifen zwischen zwei gleichzahligen Rissen A (unten) und B (oben). o.ohne: Kanten auslassen, o.innen: von innen gesehen. Steinlagen laufen in Weltmaß durch
function band(m, A, y0, B, y1, st, o = {}) {
  const n = A.p.length, s = 1 / LAY_SCALE[st.lay], E = lote(A), q = o.ao === undefined ? st : { ...st, ao: o.ao }; let u = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = A.p[i], b = A.p[j], c = B.p[j], d = B.p[i], u1 = u + hypot(b[0] - a[0], b[1] - a[1]) * s, v0 = y0 * s, v1 = v0 + hypot(y1 - y0, a[0] - d[0], a[1] - d[1]) * s, W = [V(a[0], y0, a[1]), V(b[0], y0, b[1]), V(c[0], y1, c[1]), V(d[0], y1, d[1])];
    if (!o.ohne?.includes(i) && u1 > u + 1e-5) {
      let N = [null, null]; if (A.g[i] || A.g[j]) { const k = (E[i][0] * (a[0] - d[0]) + E[i][1] * (a[1] - d[1])) / ((y1 - y0) || 1e-6), nn = v => { const e = A.g[v] ? E[(v + n - 1) % n] : E[i], f = A.g[v] ? E[v] : E[i], h = V(e[0] + f[0], 0, e[1] + f[1]).normalize(); h.y = k; h.normalize(); return o.innen ? h.negate() : h; }; N = [nn(i), nn(j)]; }
      if (o.innen) { m.tri(W[1], W[0], W[3], [u, v0], [u1, v0], [u1, v1], q, N[1], N[0], N[0]); m.tri(W[1], W[3], W[2], [u, v0], [u1, v1], [u, v1], q, N[1], N[0], N[1]); }
      else { m.tri(W[0], W[1], W[2], [u, v0], [u1, v0], [u1, v1], q, N[0], N[1], N[1]); m.tri(W[0], W[2], W[3], [u, v0], [u1, v1], [u, v1], q, N[0], N[1], N[0]); }
    } u = u1;
  }
}
// waagerechter Ring zwischen äußerem und innerem Riss, unten = 1: Untersicht
const ring = (m, A, B, y, st, unten, ohne = []) => { const n = A.p.length; for (let i = 0; i < n; i++) { if (ohne.includes(i)) continue; const j = (i + 1) % n, [a, b, c, d] = [A.p[i], A.p[j], B.p[j], B.p[i]]; unten ? q4(m, b[0], y, b[1], a[0], y, a[1], d[0], y, d[1], c[0], y, c[1], st) : q4(m, a[0], y, a[1], b[0], y, b[1], c[0], y, c[1], d[0], y, d[1], st); } };
const flaeche = (m, G, y, st, unten) => { const s = 1 / LAY_SCALE[st.lay], [a, ...R] = G.p, u = p => [p[0] * s, p[1] * s]; for (let i = 0; i + 1 < R.length; i++) { const [b, c] = unten ? [R[i + 1], R[i]] : [R[i], R[i + 1]]; m.tri(V(a[0], y, a[1]), V(b[0], y, b[1]), V(c[0], y, c[1]), u(a), u(b), u(c), st); } };
const absatz = (m, G, y, h = 0.11, e = 0.05, st = KAPPE, ohne) => { const A = weiter(G, e); band(m, A, y, A, y + h, st, { ohne }); ring(m, A, G, y + h, st, 0, ohne); ring(m, A, G, y, { ...st, ao: 0.6 }, 1, ohne); }; // vorstehendes Gesims
// Fuß mit Anlauf a bis zur Höhe hs, heller Wasserschlag darüber. Reicht 0,3 unter den Grund
function fuss(m, G, hs, a, K, ohne) { band(m, weiter(G, a * 1.45), -0.3, weiter(G, 0.045), hs, K.sockel, { ohne }); band(m, weiter(G, 0.045), hs, G, hs + 0.05, { c: dim(S.cap, 1.1), lay: LAY.PLAIN }, { ohne }); }
// Wand auf gerader und runder Strecke. Quader bekommen vorstehende Steine, Bretterwände ein Gerippe
function mauer(m, G, y0, y1, st, o = {}) {
  const ohne = o.ohne || [], nb = max(1, round((y1 - y0) / 1.5)), h = (y1 - y0) / nb, quader = st.lay === LAY.ASHLAR && !st.glatt;
  kanten(m, G, (m, L) => { if (quader && L > 0.9) wand(m, -L / 2, L / 2, y0, y1, 0, { ...st, n: round(L * (y1 - y0) * (o.n ?? 0.5)), rand: o.rand ?? 0.34, hoch: o.hoch }); else for (let k = 0; k < nb; k++) q4(m, -L / 2, y0 + h * k, 0, L / 2, y0 + h * k, 0, L / 2, y0 + h * (k + 1), 0, -L / 2, y0 + h * (k + 1), 0, st.lay === LAY.PLANKS ? { ...st, rotUV: true } : { ...st, u0: 0.37 * k, v0: (y0 + h * k) / LAY_SCALE[st.lay] }); }, [...ohne, ...krumm(G)]);
  if (G.g.some(v => v)) { const weg = [...ohne, ...gerade(G)]; for (let k = 0; k < nb; k++) band(m, G, y0 + h * k, G, y0 + h * (k + 1), st, { ohne: weg }); if (quader && G.r) { const ganz = G.g.every(v => v); rundbossen(m, 0, 0, G.r, ganz ? 0 : PI / 2 + 0.2, ganz ? 2 * PI : 1.5 * PI - 0.2, y0 + 0.1, y1 - 0.35, round(G.r * (ganz ? 6 : 3) * (y1 - y0) * 0.62), st.c, o.aus); } }
}
// Eckquader an jeder scharfen Ecke, lang und kurz im Wechsel
function ecksteine(m, G, y0, y1, c = S.cap) {
  const n = G.p.length, E = lote(G), Z = max(1, round((y1 - y0) / 0.3)), h = (y1 - y0) / Z, e = 0.024;
  G.p.forEach((p, i) => {
    const na = E[(i + n - 1) % n], nb = E[i], k = na[0] * nb[0] + na[1] * nb[1]; if (G.g[i] || k > 0.9) return; const u = [-na[1], na[0]].map((v, q) => (q ? -na[0] : na[1])), v = [nb[1], -nb[0]], ec = [p[0] + (na[0] + nb[0]) * e / (1 + k), p[1] + (na[1] + nb[1]) * e / (1 + k)]; // u zeigt zur vorigen, v zur nächsten Ecke
    for (let z = 0; z < Z; z++) { const l = z & 1, a = l ? 0.4 : 0.24, b = l ? 0.24 : 0.4, qa = [p[0] - u[0] * a + na[0] * e, p[1] - u[1] * a + na[1] * e], qb = [p[0] + v[0] * b + nb[0] * e, p[1] + v[1] * b + nb[1] * e], ya = y0 + z * h + 0.008, yb = y0 + (z + 1) * h - 0.008, st = { c: dim(c, 0.95 + 0.17 * m.rnd()), lay: LAY.PLAIN };
      q4(m, qa[0], ya, qa[1], ec[0], ya, ec[1], ec[0], yb, ec[1], qa[0], yb, qa[1], st); q4(m, ec[0], ya, ec[1], qb[0], ya, qb[1], qb[0], yb, qb[1], ec[0], yb, ec[1], st); if (z % 2 === 0) { q4(m, qa[0], yb, qa[1], ec[0], yb, ec[1], p[0], yb, p[1], p[0] - u[0] * a, yb, p[1] - u[1] * a, st); q4(m, ec[0], yb, ec[1], qb[0], yb, qb[1], p[0] + v[0] * b, yb, p[1] + v[1] * b, p[0], yb, p[1], st); } }
  });
}
function kragstein(m, x, z, y0, y1, k, c = S.cap) { const w = 0.075, t = 0.13, q = { c: dim(c, 0.9 + 0.16 * m.rnd()), lay: LAY.PLAIN }, s = { ...q, ao: 0.8 }, e = z + k; q4(m, x - w, y0, z, x + w, y0, z, x + w, y1 - t, e, x - w, y1 - t, e, { ...q, ao: 0.75 }); q4(m, x - w, y1 - t, e, x + w, y1 - t, e, x + w, y1, e, x - w, y1, e, q); q4(m, x - w, y0, z, x - w, y1 - t, e, x - w, y1, e, x - w, y1, z, s); q4(m, x + w, y0, z, x + w, y1, z, x + w, y1, e, x + w, y1 - t, e, s); }
function kragen(m, G, y0, y1, k, o = {}) { kanten(m, G, (m, L) => { const n = max(1, round(L / (o.schritt || 0.44))); for (let i = 0; i < n; i++) kragstein(m, -L / 2 + L * (i + 0.5) / n, 0, y0, y1, k, o.c); }, [...(o.ohne || []), ...krumm(G)]); if (G.r) { const R = krumm(G), ganz = R.length === G.p.length, n = round((ganz ? 2 : 1) * PI * G.r / (o.schritt || 0.46)); for (let i = 0; i < n; i++) m.at(0, 0, 0, (ganz ? 0 : PI / 2) + (ganz ? 2 : 1) * PI * (i + 0.5) / n, m => kragstein(m, 0, G.r - 0.02, y0, y1, k + 0.02, o.c)); } }
// Wehrplatte: Stirn, Belag, Untersicht und ein Gesims auf halber Höhe
function platte(m, G, y0, y1, st, belag = BELAG, o = {}) { band(m, G, y0, G, y1, st, o); flaeche(m, G, y1, belag); flaeche(m, G, y0, { ...st, ao: 0.6 }, 1); if (o.gesims !== 0) absatz(m, G, y0 + (y1 - y0) * 0.55, 0.08, 0.035, KAPPE, o.ohne); }

// ---------- 3. Krone ----------
// Ankerplätze je Kachel ringsum: a.s Seite (0 = +z, 1 = +x, 2 = -z, 3 = -x), a.k Kachel längs der Seite von außen gesehen nach rechts, a.art womit gefüllt wird
const felder = (m, name, W, d, y, nimm = () => true) => { for (let s = 0; s < 4; s++) for (let k = 0; k < W; k++) if (nimm(s, k)) m.at(0, 0, 0, s * PI / 2, m => m.anchor(name, k - W / 2 + 0.5, y, d, { ry: s * PI / 2, s, k })); };
const brustfeld = (st, w = 0.45) => k => { kiste(k, -w / 2, w / 2, 0, BRUST, -ZD, 0, { c: st.c, lay: st.lay }, 'bew'); q4(k, -w / 2, BRUST, 0.0, w / 2, BRUST, 0.0, w / 2, BRUST + 0.012, -ZD, -w / 2, BRUST + 0.012, -ZD, KAPPE); };
// Brüstung mit Zinnen. Lücken liegen in Kachelmitte (W je Seite), dort stehen Schützen und münden Mauertreppen. o.offen: die Füllung der Lücken kommt als Teil 'feld' dazu; o.wenige(i, k) lässt Zinnen weg
function zinnen(m, G, W, y, st, o = {}) {
  const q = { c: st.c, lay: st.lay }, E = lote(G), n = G.p.length; kanten(m, G, (m, L, i) => {
    const v = E[(i + n - 1) % n], recht = !bogenkante(G, (i + n - 1) % n) && abs(v[0] * E[i][0] + v[1] * E[i][1]) < 0.05, a0 = -L / 2 + (recht ? ZD : 0), w = o.je?.[i] ?? (n === 4 ? W : max(1, round(L / 1.02))), takt = n === 4 ? 1 : L / w, x0 = -takt * w / 2; // Ecken im rechten Winkel gehören der Kante davor, sonst lägen zwei Flächen aufeinander
    if (!o.offen) { kiste(m, a0, L / 2, y, y + BRUST, -ZD, 0, q, recht ? 'bw' : 'b'); }
    for (let k = 0; k <= w; k++) { const x = x0 + k * takt, a = max(a0, k ? x - 0.28 : -9), b = min(L / 2, k < w ? x + 0.28 : 9); if (b - a < 0.12 || o.wenige?.(i, k)) continue; if (o.offen) kiste(m, a, b, y, y + BRUST, -ZD, 0, q, 'b'); zinne(m, (a + b) / 2, 0, b - a, y + BRUST, ZIN + (k && k < w ? 0 : 0.05), { c: st.c, t: ZD, spalt: k > 0 && k < w }); }
  }, [...(o.ohne || []), ...krumm(G)]);
  if (G.g.some(v => v)) { const I = weiter(G, -ZD), weg = [...gerade(G), ...(o.ohne || [])]; band(m, G, y, G, y + BRUST, q, { ohne: weg }); band(m, I, y, I, y + BRUST, q, { ohne: weg, innen: 1 }); ring(m, G, I, y + BRUST, KAPPE, 0, weg);
    const ganz = G.g.every(v => v), z = o.rund ?? round((ganz ? 2 : 1) * PI * G.r / 1.05), b = o.b || 0.54; for (let i = 0; i < z; i++) { const a = ganz ? 2 * PI * (i + (o.ph ?? 0)) / z : PI / 2 + PI * (i + 0.5) / z; m.at(0, 0, 0, a, m => zinne(m, 0, G.r + 0.004, b, y + BRUST, ZIN, { c: st.c, t: ZD, spalt: b < 0.8 })); } }
}

// ---------- 4. Holz und Dach ----------
const bretter = (m, x0, x1, n, fn) => { for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, k = m.rnd(); fn(a + 0.006, b - 0.006, i, k, { c: dim(k > 0.62 ? S.boardGrey : S.board, 0.82 + 0.34 * m.rnd()), lay: LAY.PLANKS }); } };
const UE = 0.5; // so weit steht die Hurde vor
// ein Stück Hurde vor der Brüstung, Breite x0..x1, Ursprung auf der Plattenkante in Plattenhöhe. fuss: Abstand der Wand darunter
function hurde(m, x0, x1, fussz = 0.32, o = {}) {
  const L = x1 - x0, n = max(2, round(L / 0.25)); bretter(m, x0, x1, n, (a, b, i, k, c) => { const luke = L > 0.7 && i % 4 === 2; kiste(m, a, b, -0.36 - 0.07 * k, (luke ? 0.5 : 0.96) + 0.1 * k, UE - 0.045, UE, c); }); // Unterseiten und Stöße sieht aus der Spielkamera niemand
  bretter(m, x0, x1, max(2, round(L / 0.3)), (a, b, i, k, c) => kiste(m, a, b, -0.07, -0.005 - 0.01 * k, -0.02, UE - 0.05, c, 'bewn')); for (const y of [0.24, 0.84]) stab(m, x0, y, UE - 0.085, x1, y, UE - 0.085, 0.075, EICHE);
  if (o.streben !== 0) for (const x of L > 1.2 ? [x0 + 0.2, x1 - 0.2] : [x0 + 0.06]) { /* am Rand der Kachel: In der Mitte liegt die Pforte vom Wehrgang */ stab(m, x, -0.13, -fussz - 0.1, x, -0.13, UE + 0.05, 0.11, EICHE); stab(m, x, -1.3, -fussz + 0.01, x, -0.2, UE - 0.12, 0.1, EICHE); }
}
const ZELT = [[0, 1], [0.14, 0.8], [1, 0]], KEGEL = [[0, 1], [0.09, 0.83], [1, 0]], HAUBE = 0.46; // Dachlinie: Anteil der Höhe, Anteil der Weite. Unten ausgestellt, wie es Aufschieblinge machen. HAUBE: ab hier bleibt die Haut immer liegen, aus der Spielkamera verdeckt dieses Stück niemanden auf der Platte
const weite = (L, t) => { for (let i = 1; i < L.length; i++) if (t <= L[i][0]) { const [a, b] = [L[i - 1], L[i]]; return b[1] + (a[1] - b[1]) * (b[0] - t) / (b[0] - a[0]); } return 0; };
const hoehe = (L, k) => { for (let i = 1; i < L.length; i++) if (k >= L[i][1]) { const [a, b] = [L[i - 1], L[i]]; return a[0] + (b[0] - a[0]) * (a[1] - k) / (a[1] - b[1]); } return 1; };
// Dachhaut über einem Riss (Traufkante), Traufe auf y, Höhe h. Traufe wellig, Flächen leicht verbeult, Grate mit dunkler Kante
// o.von, o.bis: nur diesen Teil der Höhe (Anteil 0 bis 1)      o.seite: nur diese Kante, dazu Bretter innen (sonst sähe man durch das offene Dach hindurch)
function haut(m, G, y, h, st, L = ZELT, o = {}) {
  const n = G.p.length, s = 1 / LAY_SCALE[st.lay], rund = G.g.every(v => v), T = [0], von = o.von || 0, bis = o.bis ?? 1; for (let i = 1; i < L.length; i++) { const a = L[i - 1][0], b = L[i][0], M = a < HAUBE && b > HAUBE && (von || bis < 1) ? [HAUBE, b] : rund || b - a < 0.3 ? [b] : [(a + b) / 2, b]; T.push(...M); }
  const E = lote(G), R = G.r || hypot(...G.p[0]), W = T.map(t => weite(L, t)), S0 = [0]; for (let r = 1; r < T.length; r++) S0.push(S0[r - 1] + hypot((T[r] - T[r - 1]) * h, (W[r - 1] - W[r]) * R)); const sd = o.saat || 3, nur = o.seite;
  for (let i = 0; i < n; i++) {
    if (nur !== undefined && i !== nur) continue; const a = G.p[i], b = G.p[(i + 1) % n], len = hypot(b[0] - a[0], b[1] - a[1]), nu = rund ? 1 : max(2, round(len / 1.05)), wer = von || nur !== undefined ? 0 : i, u0 = wer * 1.37; // Haube und Seitenstücke: alle vier Seiten gleich verbeult, sonst klafft der Stoß
    const pt = (r, q) => { const t = q / nu, k = W[r], rand = rund ? 0 : (hash2(wer * 31 + q, r, sd) - 0.5) * (r ? 0.035 : 0.05) * (q && q < nu ? 1 : 0.3) * (r === T.length - 1 ? 0 : 1), x = (a[0] + (b[0] - a[0]) * t) * k, z = (a[1] + (b[1] - a[1]) * t) * k; return V(x + E[i][0] * rand * 0.4, y + T[r] * h + rand - (rund || r > 1 ? 0 : 0.03 * sin(PI * t)), z + E[i][1] * rand * 0.4); };
    const uv = (r, q) => [(u0 + (q / nu - 0.5) * len * W[r]) * s, S0[r] * s], nn = (r, j) => { if (!rund) return null; const p = G.p[(j + n) % n], l = hypot(...p), r0 = max(0, r - 1), r1 = min(T.length - 1, r + 1); return V(p[0] / l, (W[r0] - W[r1]) * R / ((T[r1] - T[r0]) * h), p[1] / l).normalize(); };
    for (let r = 0; r + 1 < T.length; r++) for (let q = 0; q < nu; q++) { if (T[r] < von - 1e-6 || T[r + 1] > bis + 1e-6) continue; const A = pt(r, q), B = pt(r, q + 1), C = pt(r + 1, q + 1), D = pt(r + 1, q), N = (rr, qq) => nn(rr, i + qq); m.tri(A, B, C, uv(r, q), uv(r, q + 1), uv(r + 1, q + 1), st, N(r, q), N(r, q + 1), N(r + 1, q + 1)); if (W[r + 1] > 1e-3) m.tri(A, C, D, uv(r, q), uv(r + 1, q + 1), uv(r + 1, q), st, N(r, q), N(r + 1, q + 1), N(r + 1, q)); }
    if (!rund) for (let r = 0; r + 1 < T.length; r++) { if (T[r] < von - 1e-6 || T[r + 1] > bis + 1e-6) continue; const A = pt(r, 0), B = pt(r + 1, 0); m.beam(A.x, A.y + 0.012, A.z, B.x, B.y + 0.012, B.z, 0.075, { c: dim(st.c, 0.72), lay: LAY.PLAIN, open: true, gerade: 1 }); }
  }
  if (von) { const k = weite(L, von), A = mal(G, k), I = mal(G, k * 0.97), yy = y + von * h; band(m, I, yy - 0.09, A, yy + 0.015, TRAUF); return; } // Traufbrett der Haube
  const U = mal(G, 0.985); if (nur === undefined) { band(m, U, y - 0.075, G, y + 0.01, TRAUF); flaeche(m, U, y - 0.075, { ...TRAUF, ao: 0.45 }, 1); return; }
  band(m, U, y - 0.075, G, y + 0.01, TRAUF, { ohne: G.p.map((_, i) => i).filter(i => i !== nur) }); const [a, b] = [U.p[nur], U.p[(nur + 1) % n]], v = y - 0.075, s1 = 1 / LAY_SCALE[LAY.TIMBER]; m.tri(V(b[0], v, b[1]), V(a[0], v, a[1]), V(0, v, 0), [b[0] * s1, b[1] * s1], [a[0] * s1, a[1] * s1], [0, 0], { ...TRAUF, ao: 0.45 });
  const I = { c: dim(S.board, 0.62), lay: LAY.PLANKS, ao: 0.5, rotUV: true }; for (let r = 0; r + 1 < T.length; r++) { if (T[r + 1] > bis + 1e-6) continue; const q = (p, k) => [p[0] * W[k] * 0.965, y + T[k] * h - 0.05, p[1] * W[k] * 0.965], A = q(G.p[(nur + 1) % n], r), B = q(G.p[nur], r), C = q(G.p[nur], r + 1), D = q(G.p[(nur + 1) % n], r + 1); q4(m, ...A, ...B, ...C, ...D, I); }
}
// Dachstuhl auf Eckstielen über einer viereckigen Platte, der immer stehen bleibt: Stiele, Rähm, Gratsparren und unter der Haube ein Wechsel. Sparren und Latten gehören zur Dachseite (sparren) und gehen mit ihr:
// Ein offenes Dach soll aussehen wie ein aufgeschnittenes Modell, nicht wie ein Rohbau. r Stiel, R Traufkante, y0 Platte, tr Traufe, h Dachhöhe
const lage = (R, h) => 0.095 * hypot(1, h * 1.075 / R); // so tief liegt das Holz lotrecht unter der Haut: je steiler das Dach, desto tiefer, sonst sticht es durch
function stuhl(m, r, R, y0, tr, h) {
  const L = ZELT, e = [[-1, 1], [1, 1], [1, -1], [-1, -1]], kh = weite(L, HAUBE) * R, tief = lage(R, h), yh = tr + HAUBE * h - tief - 0.03;
  for (const [x, z] of e) { balken(m, x * r, y0, z * r, x * r, tr - 0.05, z * r, 0.17, EICHE); for (const [a, b] of [[1, 0], [0, 1]]) stab(m, x * r, tr - 0.62, z * r, x * (r - 0.52 * a), tr - 0.1, z * (r - 0.52 * b), 0.09, EICHE); }
  seiten(m, m => { balken(m, -r - 0.16, tr - 0.09, r, r + 0.16, tr - 0.09, r, 0.14, EICHE); balken(m, -kh, yh, kh - 0.03, kh, yh, kh - 0.03, 0.12, EICHE); }); // Rähm und Wechsel
  for (const [x, z] of e) { const q = t => { const k = weite(L, t) * R; return [x * k, tr + t * h - tief - 0.02, z * k]; }; stab(m, ...q(0), ...q(0.14), 0.12, EICHE); stab(m, ...q(0.14), ...q(1), 0.12, EICHE); }
  balken(m, -r, tr - 0.02, 0, r, tr - 0.02, 0, 0.12, EICHE); balken(m, 0, tr - 0.02, -r, 0, tr - 0.02, r, 0.12, EICHE); balken(m, 0, tr, 0, 0, tr + h + 0.06, 0, 0.12, EICHE); knauf(m, 0, tr + h + 0.02, 0, 0.9);
}
// Sparren und Latten der Dachseite +z, Traufe auf 0, bis unter die Haube. lagen: Orte der Sparren als Anteil der halben Traufe
function sparren(m, R, h, lagen) {
  const L = ZELT, tief = lage(R, h), punkt = (x, t) => [x, t * h - tief, weite(L, t) * R]; for (const x of lagen) { const X = x * R, te = min(HAUBE - 0.02, hoehe(L, abs(x))), K = punkt(X, min(te, 0.14)); stab(m, ...punkt(X, 0), ...K, 0.085, EICHE); if (te > 0.14) stab(m, ...K, ...punkt(X, te), 0.085, EICHE); }
  for (const t of [0.03, 0.22, 0.36]) { const k = weite(L, t) * R - 0.02, v = t * h - tief + 0.015; m.beam(-k, v, k, k, v, k, 0.04, { c: P.woodPale, lay: LAY.TIMBER, open: true }); }
}
// Gerippe einer Bretterwand: Eckpfosten, Riegel, Streben
function gerippe(m, G, y0, y1) { kanten(m, G, (m, L) => { balken(m, -L / 2, y0, 0.0, -L / 2, y1, 0.0, 0.2, EICHE); const n = max(1, round((y1 - y0) / 1.3)); for (let i = 0; i <= n; i++) stab(m, -L / 2, y0 + (y1 - y0) * i / n, 0.02, L / 2, y0 + (y1 - y0) * i / n, 0.02, 0.12, EICHE); for (let i = 0; i < n; i++) { const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n; for (const s of [-1, 1]) stab(m, s * (L / 2 - 0.05), a + 0.05, 0.02, s * L * 0.14, b - 0.05, 0.02, 0.09, EICHE); } }); }

// Schaft mit Fuß, Geschossen, Kragsteinen und Platte. o: hs, a (Fuß), G2/ab (Rücksprung auf den Riss G2 in Höhe ab), krag (Ausladung), band [y…] Gesimse, unten: Baustoff bis zum ersten Gesims
function schaft(m, G, T, K, o = {}) {
  const hs = o.hs ?? 0.62, a = o.a ?? 0.15, k = o.krag ?? 0.32, yp = T - 0.42, y1 = k > 0.05 ? T - 0.42 : T - 0.2, ab = o.G2 ? o.ab : 0, st = K.wand, ohne = o.ohne; let y = hs + 0.05; fuss(m, G, hs, a, K, ohne);
  if (ab) { mauer(m, G, y, ab, o.unten || st, { ohne, aus: o.aus }); if (K.eck) ecksteine(m, G, y + 0.03, ab - 0.02, K.eck); const A = weiter(G, 0.04); band(m, A, ab - 0.1, A, ab, KAPPE, { ohne }); ring(m, A, G, ab - 0.1, { ...KAPPE, ao: 0.6 }, 1, ohne); G.p.length === o.G2.p.length ? band(m, A, ab, o.G2, ab + 0.16, KAPPE, { ohne }) : flaeche(m, A, ab, KAPPE); y = ab + (G.p.length === o.G2.p.length ? 0.16 : 0); }
  const O = o.G2 || G; mauer(m, O, y, y1, st, { ohne, hoch: T - 0.95, aus: o.aus, n: o.n }); if (K.eck) ecksteine(m, O, y + 0.03, T - (k > 0.05 ? 0.94 : 0.24), K.eck); if (K.holz) gerippe(m, O, y, y1); for (const b of o.band || []) absatz(m, O, b, 0.11, 0.05, K.holz ? EICHE : KAPPE, ohne);
  const R = weiter(O, k); if (k > 0.05) { if (K.holz) kanten(m, O, (m, L) => { const n = max(1, round(L / 0.8)); for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.08 + (L - 0.16) * i / n; stab(m, x, yp - 0.1, -0.2, x, yp - 0.1, k + 0.02, 0.14, EICHE); stab(m, x, yp - 0.55, 0, x, yp - 0.12, k - 0.04, 0.09, EICHE); } }, ohne); else kragen(m, O, T - 0.94, yp, k - 0.02, { ohne }); }
  platte(m, R, k > 0.05 ? yp : y1, T, K.holz ? EICHE : st, K.holz ? BOHLE : BELAG, { ohne: o.plattenrand === 0 ? ohne : undefined }); return R;
}
const tuer = (m, z, a, K, o = {}) => turmtuer(m, z, a, { dach: K.dach.c, dl: K.dach.lay, ...o });

// ---------- 5. Türme 3x3 ----------
// Anker 'zeichen': Dort weht das Banner einer Truppe, die unter diesem Dach steht (BuildingView.feldzeichen)
// Dachseite als Teil: Haut, Bretter, Sparren und Latten bis unter die Haube. R halbe Traufe, h Dachhöhe, lagen siehe sparren(). dachanker setzt sie viermal, a.s ist die Seite des Turms (0 = +z, dann gegen den Uhrzeigersinn)
const dachanker = (m, y, h) => { for (let s = 0; s < 4; s++) m.anchor('haut', 0, y, 0, { ry: s * PI / 2, s }); m.anchor('fahne', 0, y + h, 0); m.anchor('zeichen', 0, y + h, 0); };
const dachteil = (R, h, st, lagen) => ({ name: 'haut', when: 'dach', make: k => { haut(k, eck(R), 0, h, st, ZELT, { bis: HAUBE, seite: 0 }); sparren(k, R, h, lagen); } }), haube = (m, G, y, h, st, L) => haut(m, G, y, h, st, L, { von: HAUBE });
const T3 = {
  // Hurde: Bretterkranz mit 0,5 Überstand, oben offen
  hurde: K => ({
    make(m) {
      const T = 4.6, G = eck(1.2), R = schaft(m, G, T, K, { unten: K.unten, G2: G, ab: 2.3 }), H = R.p[1][0];
      seiten(m, (m, r) => { spalt(m, r ? 0 : -0.62, 1.2, 1.2, 0.5); if (r) spalt(m, 0.0, 2.85, 1.2, 0.45); }); tuer(m, 1.2, 0.15, K, { x: 0.28 });
      seiten(m, m => { m.at(0, T, H, 0, m => { hurde(m, H - 0.02, H + UE, 0.32, { streben: 0 }); hurde(m, -H - UE + 0.045, -H + 0.02, 0.32, { streben: 0 }); }); balken(m, H + UE - 0.1, T - 0.4, H + UE - 0.1, H + UE - 0.1, T + 1.12, H + UE - 0.1, 0.13, EICHE); stab(m, H - 0.4, T - 1.3, H - 0.4, H + UE - 0.16, T - 0.2, H + UE - 0.16, 0.12, EICHE); balken(m, H - 0.1, T, H - 0.1, H - 0.1, T + 0.98, H - 0.1, 0.12, EICHE); });
      felder(m, 'feld', 3, H, T); deckel(m, -0.52, T, -0.52); m.anchor('mount', 0, T, 0);
    }, parts: [{ name: 'feld', when: 'feld', make: k => hurde(k, -0.5, 0.5) }],
  }),
  // Zeltdach auf vier Eckstielen
  dach: K => { const T = 4.6, h = 2.85, R = 1.8; return {
    make(m) {
      const G = eck(1.27), O = eck(1.17), H = schaft(m, G, T, K, { G2: O, ab: 2.5, krag: 0.35 }); zinnen(m, H, 3, T, K.krone, { offen: 1 }); felder(m, 'feld', 3, 1.52, T);
      seiten(m, (m, r) => { if (r) { spalt(m, 0, 1.15, 1.27, 0.5); spalt(m, 0, 3.0, 1.17, 0.4); } else bogenfenster(m, -0.35, 2.85, 1.17, 0.28, 0.58, { laden: true }); }); tuer(m, 1.27, 0.15, K, { x: 0.3 });
      stuhl(m, 1.37, R, T, T + TRAUFE, h); haube(m, eck(R), T + TRAUFE, h, K.dach); dachanker(m, T + TRAUFE, h); deckel(m, -0.5, T, 0.5);
    }, parts: [dachteil(R, h, K.dach, [-0.55, 0, 0.55]), { name: 'feld', when: 'feld', make: brustfeld(K.krone) }],
  }; },
  // schlanker und höher, über der Mauer springt der Schaft zurück
  hoch: K => { const T = 6.2, h = 3.55, R = 1.62; return {
    make(m) {
      const G = eck(1.2), O = eck(1.02), H = schaft(m, G, T, K, { G2: O, ab: 3.42, krag: 0.3, band: [4.75] }); zinnen(m, H, 3, T, K.krone, { je: [3, 3, 3, 3] });
      seiten(m, (m, r) => { spalt(m, r ? 0 : -0.62, 1.25, 1.2, 0.5); if (r) spalt(m, 0, 2.45, 1.2, 0.4); if (r & 1) spalt(m, 0, 3.95, 1.02, 0.45); else bogenfenster(m, 0, 3.85, 1.02, 0.28, 0.66, { laden: !r }); }); tuer(m, 1.2, 0.15, K, { x: 0.28 });
      felder(m, 'stutzen', 3, 1.5, 0); stuhl(m, 1.18, R, T, T + TRAUFE, h); haube(m, eck(R), T + TRAUFE, h, K.dach); dachanker(m, T + TRAUFE, h);
    }, parts: [dachteil(R, h, K.dach, [-0.5, 0, 0.5]), { name: 'stutzen', when: 'stutzen', make: k => pfortenbau(k, 3.36, 4.5, -0.52, K) }], // die Pforte vom Wehrgang liegt vor dem Rücksprung
  }; },
  // rund, in der Mitte ein schmaler Aufsatz mit spitzem Kegel
  nadel: K => ({
    make(m) {
      const T = 5.4, G = kreis(1.2, 20), aus = [[0, 0, 2.2]], R = schaft(m, G, T, K, { a: 0.18, krag: 0.36, band: [3.55], aus }); zinnen(m, R, 0, T, K.krone, { rund: 8, ph: 0.5, b: 0.6 });
      for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => { if (i) spalt(m, 0, 1.4 + 0.5 * (i & 1), 1.19, 0.5); }); for (const a of [0.8, 2.3, 3.9, 5.4]) m.at(0, 0, 0, a, m => spalt(m, 0, 4.0, 1.19, 0.4)); tuer(m, 1.13, 0.26, K);
      const r = 0.55, y1 = T + 1.95, A = kreis(r, 14); band(m, A, T, A, y1, K.wand); absatz(m, A, y1 - 0.12, 0.12, 0.07); for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2 + 0.4, m => { const z = r + 0.012; q4(m, -0.08, T + 1.12, z, 0.08, T + 1.12, z, 0.08, T + 1.6, z, -0.08, T + 1.6, z, FINSTER); }); m.at(0, 0, 0, 0.4 + PI / 4, m => { q4(m, -0.2, T, r + 0.016, 0.2, T, r + 0.016, 0.2, T + 0.92, r + 0.016, -0.2, T + 0.92, r + 0.016, { c: P.wood, lay: LAY.PLANKS }); });
      haut(m, kreis(r + 0.27, 14), y1, 2.75, K.dach, KEGEL); knauf(m, 0, y1 + 2.72, 0, 0.8); m.anchor('fahne', 0, y1 + 2.75, 0); felder(m, 'stutzen', 3, 1.5, 0, (s, k) => k !== 1);
    }, parts: [{ name: 'stutzen', when: 'stutzen', make: k => stutzen(k, 3.2, K, 1.32) }],
  }),
  // Schalenturm: halbrund nach außen, zum Hof offen, innen Bretterböden
  schale: K => ({
    make(m) {
      const T = 3.6, r = 1.2, G = halb(r, 1.2), I = weiter(G, -0.32), offen = [0], R = weiter(G, 0.24), Ri = [0]; fuss(m, G, 0.62, 0.15, K, offen); mauer(m, G, 0.67, T - 0.3, K.wand, { ohne: offen, n: 0.45 }); if (K.eck) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) kiste(m, s > 0 ? r - 0.34 : -r - 0.02, s > 0 ? r + 0.02 : -r + 0.34, 0.03 + i * 0.36, 0.38 + i * 0.36, 1.2 - (i & 1 ? 0.4 : 0.24), 1.22, { c: dim(K.eck, 0.94 + 0.18 * m.rnd()), lay: LAY.PLAIN }, '');
      kragen(m, G, T - 0.74, T - 0.3, 0.22, { ohne: offen }); band(m, R, T - 0.3, R, T, K.wand, { ohne: Ri }); ring(m, R, G, T - 0.3, { ...KAPPE, ao: 0.6 }, 1, Ri); band(m, I, -0.1, I, T - 0.06, { ...K.wand, c: dim(K.wand.c, 0.82) }, { ohne: offen, innen: 1, ao: 0.62 });
      flaeche(m, { p: [[-r - 0.24, 1.2], [r + 0.24, 1.2], ...R.p.slice(2)], g: R.g }, T, BOHLE); flaeche(m, G, T - 0.07, { ...BOHLE, ao: 0.4 }, 1); flaeche(m, G, 0.03, { c: P.dirt, lay: LAY.SOIL, noAO: true, ao: 0.7 }); // Boden im Turm festgetreten
      flaeche(m, I, 1.75, BOHLE); flaeche(m, I, 1.68, { ...BOHLE, ao: 0.45 }, 1); for (const y of [1.68, T - 0.12]) balken(m, -r + 0.2, y - 0.02, 1.06, r - 0.2, y - 0.02, 1.06, 0.15, EICHE); leiter(m, 0.42, 0, 1.16, 0.42, 1.8, 0.6, 0.36); leiter(m, -0.45, 1.72, 0.95, -0.45, T + 0.1, 0.45, 0.36);
      zinnen(m, R, 3, T, K.krone, { offen: 1, ohne: [0], rund: 4, je: { 1: 1, [R.p.length - 1]: 1 } }); for (const x of [-1.32, 0, 1.32]) balken(m, x, T - 0.05, 1.12, x, T + 0.62, 1.12, 0.09, EICHE); stab(m, -1.36, T + 0.56, 1.12, 1.36, T + 0.56, 1.12, 0.07, EICHE); stab(m, -1.36, T + 0.3, 1.12, 1.36, T + 0.3, 1.12, 0.05, EICHE);
      for (const a of [-0.95, 0, 0.95]) m.at(0, 0, 0, PI + a, m => { spalt(m, 0, 0.95, r - 0.01, 0.5); spalt(m, 0, 2.2, r - 0.01, 0.45); }); m.logs(-0.5, 0.03, 0.2, 0.7, 3, { r: 0.075 }); m.barrel(0.1, 0.03, -0.55); felder(m, 'stutzen', 3, 1.5, 0, (s, k) => s & 1 ? (s === 1 ? k === 2 : k === 0) : s === 2 && k !== 1);
    }, parts: [{ name: 'stutzen', when: 'stutzen', make: k => stutzen(k, 3.2, K, 0) }],
  }),
};
// Mauerstutzen: schließt den Zwickel zwischen Ringmauer und runder Wand. Ursprung auf der Kachelkante am Boden, h Wehrganghöhe, auf: so hoch steht das Türgehäuse über dem Wehrgang
function stutzen(m, h, K, auf, z0 = -1.3) {
  const z1 = -0.29, w = 0.42, y = h + auf, st = K.wand.lay === LAY.PLANKS ? { c: P.rubble, lay: LAY.RUBBLE } : K.wand; kiste(m, -w - 0.05, w + 0.05, -1.5, 0.56, z0, z1 + 0.05, K.sockel, 'b'); /* reicht tief hinunter: Die Ansicht schiebt ihn auf die echte Mauerhöhe */ kiste(m, -w, w, 0.56, auf ? y : h, z0, z1, { c: st.c, lay: st.lay }, 'bt');
  if (auf) { q4(m, -w - 0.05, y - 0.04, z1 + 0.06, w + 0.05, y - 0.04, z1 + 0.06, w + 0.05, y + 0.42, z0, -w - 0.05, y + 0.42, z0, K.dach); kiste(m, -w - 0.05, w + 0.05, y - 0.1, y - 0.04, z0, z1 + 0.06, KAPPE, 'b'); for (const s of [-1, 1]) { const a = V(s * w, y - 0.04, z1), b = V(s * w, y - 0.04, z0), c = V(s * w, y + 0.4, z0); s > 0 ? m.tri3(a, b, c, st) : m.tri3(b, a, c, st); } } else q4(m, -w, h, z1, w, h, z1, w, h, z0, -w, h, z0, BELAG);
}

// Vorbau um eine Pforte, wo der Schaft hinter die Mauerflucht zurückspringt: y0 bis y1 hoch, von z0 bis in die Flucht, Pultdach
function pfortenbau(m, y0, y1, z0, K) { const w = 0.42, z1 = -0.29, st = K.wand; kiste(m, -w, w, y0, y1, z0, z1, { c: st.c, lay: st.lay }, 'bt'); q4(m, -w - 0.05, y1, z1 + 0.06, w + 0.05, y1, z1 + 0.06, w + 0.05, y1 + 0.24, z0, -w - 0.05, y1 + 0.24, z0, K.dach); kiste(m, -w - 0.05, w + 0.05, y1 - 0.07, y1, z0, z1 + 0.06, KAPPE, 'b'); for (const s of [-1, 1]) { const a = V(s * w, y1, z1), b = V(s * w, y1, z0), c = V(s * w, y1 + 0.22, z0); s > 0 ? m.tri3(a, b, c, st) : m.tri3(b, a, c, st); } }

// ---------- 6. Türme 4x4 ----------
// Anker der Lückenfüllungen auf einer runden Brüstung: die Lücken bei 15 und 45 Grad neben den Achsen liegen vor den Kachelmitten. Die Diagonalen gehören zwei Seiten
const rundfelder = (m, r, y) => { for (let s = 0; s < 4; s++) for (let k = 1; k < 4; k++) { const a = s * PI / 2 + (k * 30 - 45) * PI / 180; m.at(0, 0, 0, a, m => m.anchor('feld', 0, y, r, { ry: a, s, k, ...(k === 3 ? { s2: (s + 1) & 3, k2: 0 } : null) })); } };
const schacht = (m, x, y, z, w = 0.2, h = 0.75) => { q4(m, x - w / 2, y, z + 0.014, x + w / 2, y, z + 0.014, x + w / 2, y + h, z + 0.014, x - w / 2, y + h, z + 0.014, FINSTER); kiste(m, x - w / 2 - 0.07, x + w / 2 + 0.07, y - 0.07, y, z, z + 0.07, KAPPE, 'n'); kiste(m, x - w / 2 - 0.07, x + w / 2 + 0.07, y + h, y + h + 0.09, z, z + 0.06, KAPPE, 'n'); };
// Treppenturm an der Hofecke des Bergfrieds, vom Boden an, die Fenster steigen mit der Wendeltreppe. Gewöhnlich endet er mit einer niedrigen Haube über der Tür zur Platte, bei helm offen mit eigenen Zinnen
// mnt: Auf der Platte steht ein Geschütz und braucht den Platz des Aufsatzes. Dann trägt der Treppenturm die Spitze, gleich hoch wie sonst der Aufsatz: So überragt der Hauptturm auch bewehrt alles
const EX = 1.28, ER = 0.72; // Mitte und Halbmesser, bleibt innerhalb der Grundfläche
function treppenturm(m, K, T, mnt, rund) {
  const eckig = K.helm === 'zelt' && !rund, offen = K.helm === 'offen', A = eckig ? eck(ER * 0.9) : kreis(ER, 16), r = eckig ? ER * 0.9 : ER, y1 = T + (mnt ? (offen ? 2.7 : 3.1) : offen ? 1.5 : 1.3), holz = K.holz, g = holz ? EICHE : KAPPE;
  m.at(EX, 0, EX, 0, m => {
    fuss(m, A, 0.95, 0.13, K); mauer(m, A, 1.0, y1, K.wand, { n: 0.3 }); if (holz && eckig) gerippe(m, A, 1.0, y1); else if (K.eck && eckig) ecksteine(m, A, 1.05, y1 - 0.14, K.eck); for (const y of [T - 2.55, T - 0.3]) absatz(m, A, y, 0.1, 0.045, g); absatz(m, A, y1 - 0.13, 0.13, 0.08, g);
    for (const [w, y] of eckig ? [[0, 1.9], [PI / 2, 3.3], [0, 4.7], [PI / 2, 6.1], [0, 7.2]] : [[-0.25, 1.8], [0.5, 2.9], [1.25, 4.0], [2.0, 5.1], [-0.25, 6.0], [0.6, 7.0]]) m.at(0, 0, 0, w, m => schacht(m, 0, y, r - 0.005, 0.12, 0.46)); if (mnt) for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2 + (eckig ? 0 : 0.35), m => schacht(m, 0, T + (offen ? 1.2 : 1.65), r - 0.005, 0.17, 0.62));
    const tuer = m => q4(m, -0.2, T, r + 0.014, 0.2, T, r + 0.014, 0.2, T + 0.94, r + 0.014, -0.2, T + 0.94, r + 0.014, { c: P.wood, lay: LAY.PLANKS }); if (eckig) { m.at(0, 0, 0, PI, tuer); } else m.at(0, 0, 0, PI * 1.25, tuer);
    if (offen) { kragen(m, A, y1 - 0.55, y1 - 0.22, 0.14, { schritt: 0.4 }); const O = weiter(A, 0.17); platte(m, O, y1 - 0.22, y1, K.krone, BELAG, { gesims: 0 }); zinnen(m, O, 0, y1, K.krone, { rund: 6, b: 0.46 }); return; }
    const h = mnt ? 3.5 : 0.85, D = eckig ? eck(r + 0.24) : kreis(r + (mnt ? 0.26 : 0.16), 16); haut(m, D, y1, h, K.dach, eckig ? [[0, 1], [0.1, 0.8], [1, 0]] : mnt ? KEGEL : [[0, 1], [1, 0]]); if (!eckig) knauf(m, 0, y1 + h - 0.03, 0, mnt ? 0.75 : 0.5);
  });
}
// Aufsatz des Hauptturms, Ursprung auf der Platte. helm: kegel (rund, Kegeldach), zelt (viereckig, Zeltdach), offen (rund, zweiter Zinnenkranz)
function aufsatz(k, K) {
  const y1 = 2.55, h = 4.05, holz = K.holz; if (K.helm === 'zelt') {
    const A = eck(0.9); mauer(k, A, 0, y1, K.wand, { n: 0.35 }); if (holz) gerippe(k, A, 0, y1); else if (K.eck) ecksteine(k, A, 0.02, y1 - 0.14, K.eck); absatz(k, A, y1 - 0.13, 0.13, 0.09, holz ? EICHE : KAPPE);
    seiten(k, (k, r) => { for (const x of [-0.36, 0.36]) schacht(k, x, 1.25, 0.9, 0.24, 0.78); if (!r) q4(k, -0.24, 0, 0.915, 0.24, 0, 0.915, 0.24, 0.96, 0.915, -0.24, 0.96, 0.915, { c: P.wood, lay: LAY.PLANKS }); }); haut(k, eck(1.3), y1, h, K.dach, [[0, 1], [0.1, 0.78], [1, 0]]); return;
  }
  const r = 0.98, A = kreis(r, 16); band(k, A, 0, A, y1 / 2, K.wand); band(k, A, y1 / 2, A, y1, K.wand); absatz(k, A, 1.05, 0.1, 0.05); for (let i = 0; i < 6; i++) k.at(0, 0, 0, i * PI / 3 + 0.3, k => schacht(k, 0, 1.38, r - 0.01, 0.17, 0.62)); k.at(0, 0, 0, 0, k => q4(k, -0.24, 0, r + 0.012, 0.24, 0, r + 0.012, 0.24, 0.96, r + 0.012, -0.24, 0.96, r + 0.012, { c: P.wood, lay: LAY.PLANKS }));
  if (K.helm === 'offen') { kragen(k, A, y1 - 0.62, y1 - 0.26, 0.17, { schritt: 0.42 }); const O = weiter(A, 0.2); platte(k, O, y1 - 0.26, y1, K.krone, BELAG, { gesims: 0 }); zinnen(k, O, 0, y1, K.krone, { rund: 7, b: 0.52 }); return; }
  absatz(k, A, y1 - 0.14, 0.14, 0.1); haut(k, kreis(r + 0.36, 16), y1, h, K.dach, KEGEL);
}
function bergkrone(m, T, K, mnt, rund) { treppenturm(m, K, T, mnt, rund); if (!mnt) m.at(0, T, 0, 0, m => aufsatz(m, K)); const x = mnt ? EX : 0; m.anchor('fahne', x, T + (K.helm === 'offen' ? 2.6 : 6.6), x); m.anchor('mount', 0, T, 0); }
const T4 = {
  // Zeltdach auf Eckstielen über dem Viereckturm
  eckdach: K => { const T = 5.8, h = 3.6, R = 2.52; return {
    make(m) {
      const G = eck(1.7), O = eck(1.62), H = schaft(m, G, T, K, { hs: 0.85, a: 0.2, G2: O, ab: 3.05, krag: 0.42 }); zinnen(m, H, 4, T, K.krone);
      seiten(m, (m, r) => { for (const x of [-0.8, 0.8]) spalt(m, x, 1.55, 1.7, 0.5); if (r & 1) { spalt(m, 0, 3.75, 1.62, 0.5); } else for (const x of [-0.62, 0.62]) bogenfenster(m, x, 3.6, 1.62, 0.3, 0.74, { laden: r === 0 }); }); tuer(m, 1.7, 0.2, K);
      stuhl(m, 1.88, R, T, T + TRAUFE, h); haube(m, eck(R), T + TRAUFE, h, K.dach); dachanker(m, T + TRAUFE, h); m.anchor('mount', 0, T, 0); deckel(m, -1.0, T, 1.0); steinhaufen(m, 1.0, T, 1.0, 0.07, 9); for (const s of [-1, 1]) fackel(m, s * 0.62, 1.2, 1.72);
    }, parts: [dachteil(R, h, K.dach, [-0.6, -0.2, 0.2, 0.6])],
  }; },
  // fünfeckig, die Kante zeigt zum Feind: Steine gleiten ab. Vorn Hurde, zum Hof steinerne Brüstung
  keil: K => ({
    make(m) {
      const T = 5.8, G = keil(1.66), R = schaft(m, G, T, K, { hs: 0.85, a: 0.17, krag: 0.2, band: [3.3], unten: K.unten }); zinnen(m, R, 4, T, K.krone, { ohne: [1, 2, 3, 4], je: { 0: 4 } });
      const ue = 0.4, E = lote(R), n = 5; kanten(m, R, (m, L, i) => { const w = (a, b) => { const c = E[a][0] * E[b][0] + E[a][1] * E[b][1]; return ue * Math.tan(Math.acos(min(1, max(-1, c))) / 2); }, xa = -L / 2 - (i === 1 ? 0 : w((i + n - 1) % n, i)), xb = L / 2 + (i === 4 ? 0 : w(i, (i + 1) % n)); m.at(0, T, 0, 0, m => { hurdenzug(m, xa, xb, ue, 0.22, -L / 2, L / 2); if (i === 1 || i === 4) { const x = i === 1 ? xa : xb; kiste(m, x - 0.03, x + 0.03, -0.36, 0.95, -0.02, ue, HOLZ, ''); } }); }, [0]);
      kanten(m, G, (m, L, i) => { if (!i) { for (const x of [-0.8, 0.8]) spalt(m, x, 1.6, 0, 0.5); bogenfenster(m, 0, 3.75, 0, 0.32, 0.74, { laden: true }); return; } spalt(m, 0, 1.5, 0, 0.5); if (i === 2 || i === 3) spalt(m, 0, 3.8, 0, 0.5); }); tuer(m, 1.66, 0.17, K); felder(m, 'stutzen', 4, 2, 0, (s, k) => s === 2 || (s === 1 && k > 1) || (s === 3 && k < 2));
      m.anchor('fahne', -1.5, T, 1.5); m.anchor('mount', 0, T, 0); deckel(m, 1.0, T, 1.0); steinhaufen(m, -1.0, T, 1.0, 0.07, 9);
    }, parts: [{ name: 'stutzen', when: 'stutzen', make: k => stutzen(k, 3.2, K, 1.32, -1.65) }],
  }),
  // unfertig: ausgezackte Mauerkrone, Stangengerüst an den Ecken, in der Mitte der Kran mit dem Tretrad
  stumpf: K => ({
    make(m, v, lvl, bw, mnt) {
      const T = 4.4, h = 1.68, G = eck(h), st = K.wand; fuss(m, G, 0.85, 0.2, K); mauer(m, G, 0.9, T - 0.3, st, { hoch: T - 0.4 }); if (K.eck) ecksteine(m, G, 0.95, T - 0.35, K.eck); platte(m, G, T - 0.3, T, st, BOHLE, { gesims: 0 }); absatz(m, G, 2.6, 0.12, 0.05);
      seiten(m, (m, r) => { for (const x of [-0.8, 0.8]) spalt(m, x, 1.6, h, 0.5); if (r) schacht(m, 0, 3.0, h, 0.34, 0.7); else bogenfenster(m, 0, 3.05, h, 0.3, 0.7); }); tuer(m, h, 0.2, K);
      // Mauerkrone: Ecken schon höher als die Mitte, jede Steinlage springt zurück
      seiten(m, (m, r) => { const L = [0.95, 0.5, 0.75, 0.35][r]; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = 0.62 - i * 0.14, y = T + i * 0.24; if (i * 0.24 > (s > 0 ? L : [0.35, 0.95, 0.5, 0.75][r])) break; const a = s > 0 ? h - w : -h, b = s > 0 ? h : -h + w; kiste(m, a, b, y, y + 0.24, h - 0.4, h, { c: dim(st.c, 0.94 + 0.14 * m.rnd()), lay: st.lay, topO: { c: S.core, lay: LAY.RUBBLE } }, 'b'); } });
      felder(m, 'feld', 4, h, T);
      // Gerüst an zwei Ecken
      const holz = { c: P.woodPale, lay: LAY.TIMBER }; for (const [sx, sz] of [[1, -1], [-1, 1]]) { const X = sx * (h + 0.42), Z = sz * (h + 0.42), a = sx * 1.02, b = sz * 1.02; for (const [x, z] of [[X, Z], [a, Z], [X, b]]) balken(m, x, 0, z, x + 0.03 * sx, T + 0.95 + 0.5 * m.rnd(), z, 0.09, holz); for (const y of [1.5, 2.85, T - 0.05]) { stab(m, X + 0.1 * sx, y, Z, a - 0.12 * sx, y, Z, 0.07, holz); stab(m, X, y, Z + 0.1 * sz, X, y, b - 0.12 * sz, 0.07, holz); if (y > 2) { kiste(m, min(a, X), max(a, X), y + 0.03, y + 0.08, min(Z, sz * h), max(Z, sz * h), { c: P.woodPale, lay: LAY.PLANKS }, ''); kiste(m, min(sx * h, X), max(sx * h, X), y + 0.03, y + 0.08, min(b, sz * h), max(b, sz * h), { c: P.woodPale, lay: LAY.PLANKS }, ''); } } stab(m, X, 0.3, Z, a, 2.8, Z, 0.06, holz); stab(m, X, 1.6, Z, X, 4.2, b, 0.06, holz); }
      for (let i = 0; i < 4; i++) { const x = 0.8, z = 0.92 + 0.24 * (i % 2); kiste(m, x - 0.12, x + 0.12, T + (i > 1 ? 0.2 : 0), T + (i > 1 ? 0.38 : 0.2), z - 0.11, z + 0.11, { c: dim(S.warm, 0.88 + 0.22 * m.rnd()), lay: LAY.PLAIN }); } mnt ? m.at(-1.3, T, -1.3, 0, galgen) : m.at(0, T, 0, 0, kran); m.anchor('mount', 0, T, 0); m.anchor('fahne', 1.45, T, -1.45);
    },
    parts: [{ name: 'feld', when: 'feld', make: k => { for (let i = 0; i < 4; i++) { const x = -0.5 + i * 0.25; kiste(k, x + 0.005, x + 0.245, 0, 0.24 + 0.2 * k.rnd(), -0.4, 0, { c: dim(K.wand.c, 0.92 + 0.16 * k.rnd()), lay: K.wand.lay, topO: { c: S.core, lay: LAY.RUBBLE } }, 'b'); } } }],
  }),
};
// Kran mit Tretrad: Ursprung auf der Platte, der Ausleger zeigt schräg ins Feld
function kran(k) {
  const B = { c: P.woodGrey, lay: LAY.TIMBER }, D = { c: P.oakLight, lay: LAY.TIMBER }, r = 0.86; k.rotY(-PI / 4); for (const x of [-0.42, 0.42]) { balken(k, x, 0.05, -0.95, x, 0.05, 0.95, 0.14, D); for (const z of [-0.6, 0.6]) stab(k, x, 0.05, z, x, r + 0.12, 0.02, 0.1, D); }
  const rad = x => { for (let i = 0; i < 14; i++) { const a = i / 14 * 2 * PI, b = (i + 1) / 14 * 2 * PI; stab(k, x, r + 0.1 + cos(a) * r, sin(a) * r, x, r + 0.1 + cos(b) * r, sin(b) * r, 0.09, B); if (i % 3 === 0) stab(k, x, r + 0.1, 0, x, r + 0.1 + cos(a) * r, sin(a) * r, 0.06, B); } }; rad(-0.3); rad(0.3); for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * 2 * PI, y = r + 0.1 + cos(a) * r * 0.97, z = sin(a) * r * 0.97; kiste(k, -0.3, 0.3, y - 0.02, y + 0.02, z - 0.12, z + 0.12, { c: S.boardGrey, lay: LAY.PLANKS }, ''); } balken(k, -0.6, r + 0.1, 0, 0.6, r + 0.1, 0, 0.13, D);
  balken(k, 0, 0, -0.98, 0, 3.21, -0.98, 0.2, D); for (const s of [-1, 1]) stab(k, s * 0.42, 0.08, -0.45, 0, 1.6, -0.98, 0.11, D); balken(k, 0, 2.55, 0.35, 0, 4.2, -3.0, 0.17, D); stab(k, 0, 1.7, -0.98, 0, 3.68, -1.95, 0.12, D); stab(k, 0, 2.95, -0.98, 0, 2.62, 0.3, 0.09, D); // Mast, Ausleger, Kopfband
  const SEIL = { c: P.linen, lay: LAY.TIMBER }; stab(k, 0, 4.12, -2.94, 0, r + 0.2, -0.05, 0.03, SEIL);
  k.suspended(4.2, () => {
    stab(k, 0, 4.1, -2.95, 0, -1.7, -2.95, 0.03, SEIL); kiste(k, -0.22, 0.22, -2.1, -1.72, -3.14, -2.76, { c: S.warm, lay: LAY.PLAIN }, ''); for (const s of [-1, 1]) stab(k, 0, -1.4, -2.95, s * 0.2, -1.74, -2.95, 0.025, SEIL);
  });
}
// Wippkran in der Ecke, wenn auf der Platte ein Geschütz steht: Mast, Ausleger, Last am Seil
function galgen(k) {
  const D = { c: P.oakLight, lay: LAY.TIMBER }, SEIL = { c: P.linen, lay: LAY.TIMBER }; k.rotY(PI * 1.25); balken(k, 0, 0, 0, 0, 3.4, 0, 0.17, D); for (const [x, z] of [[0.5, 0], [-0.5, 0], [0, -0.5]]) stab(k, x, 0.02, z, 0, 1.2, 0, 0.09, D); balken(k, 0, 2.75, -0.8, 0, 4.2, 1.6, 0.13, D); stab(k, 0, 1.9, 0, 0, 3.45, 0.6, 0.09, D); stab(k, 0, 4.12, 1.44, 0, -1.2, 1.44, 0.03, SEIL); stab(k, 0, 4.1, 1.4, 0, 0.7, 0.1, 0.03, SEIL); kiste(k, -0.2, 0.2, -1.62, -1.25, 1.24, 1.64, { c: S.warm, lay: LAY.PLAIN }, ''); for (const s of [-1, 1]) stab(k, 0, -0.95, 1.44, s * 0.18, -1.27, 1.44, 0.025, SEIL);
}
// gerades Stück Hurde beliebiger Länge vor einer Plattenkante: Stirnbretter xa..xb, Boden und Streben nur ta..tb, ue Überstand
function hurdenzug(m, xa, xb, ue, fussz, ta, tb) {
  bretter(m, xa, xb, max(2, round((xb - xa) / 0.25)), (a, b, i, k, c) => kiste(m, a, b, -0.36 - 0.07 * k, (i % 4 === 2 ? 0.5 : 0.96) + 0.1 * k, ue - 0.045, ue, c)); bretter(m, ta, tb, max(2, round((tb - ta) / 0.3)), (a, b, i, k, c) => kiste(m, a, b, -0.07, -0.005 - 0.01 * k, -0.02, ue - 0.05, c, 'bewn'));
  for (const y of [0.24, 0.84]) stab(m, xa + 0.04, y, ue - 0.085, xb - 0.04, y, ue - 0.085, 0.075, EICHE); const n = max(1, round((tb - ta) / 0.95)); for (let i = 0; i <= n; i++) { const x = ta + 0.12 + (tb - ta - 0.24) * i / n; stab(m, x, -0.13, -fussz - 0.1, x, -0.13, ue + 0.04, 0.11, EICHE); stab(m, x, -1.25, -fussz + 0.01, x, -0.2, ue - 0.12, 0.1, EICHE); }
}
const R4 = {
  // Hauptturm: höher als alles andere, auf der Platte ein Aufsatz mit steilem Helm
  berg: K => ({
    make(m, v, lvl, bw, mnt) {
      const T = 7.8, G = kreis(1.72, 24), O = kreis(1.62, 24), aus = [[0, 0, 2.3]], R = schaft(m, G, T, K, { hs: 0.95, a: 0.22, G2: O, ab: 3.0, krag: 0.46, band: [5.25], aus, unten: K.unten }); zinnen(m, R, 0, T, K.krone, { rund: 12, b: 0.56 });
      for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => { if (i) spalt(m, 0, 1.6, 1.71, 0.55); bogenfenster(m, 0, 3.9, 1.6, 0.3, 0.78, { laden: i === 0 }); }); for (let i = 0; i < 5; i++) m.at(0, 0, 0, 0.7 + i * 1.257, m => spalt(m, 0, 5.75, 1.61, 0.5)); tuer(m, 1.68, 0.26, K); for (const w of [-0.42, 0.3]) m.at(0, 0, 0, w, m => fackel(m, 0, 1.3, 1.72));
      bergkrone(m, T, K, mnt, 1); deckel(m, -1.42, T, -0.1);
    },
  }),
  // breit und niedrig für die Zeit der Büchsen: Mauer mit starkem Anlauf, dicke Brustwehr, Schlüsselscharten
  rondell: K => ({
    make(m) {
      const T = 4.4, st = K.wand, B = kreis(1.84, 26), O = kreis(2.0, 26); for (let i = 0; i < 2; i++) { const f = i / 2, g = (i + 1) / 2, X = t => kreis(2.08 - 0.24 * t, 26); band(m, X(f), -0.3 + 3.0 * f, X(g), -0.3 + 3.0 * g, i ? st : K.unten || st); } absatz(m, B, 2.7, 0.17, 0.09); band(m, B, 2.87, B, T - 0.5, st);
      band(m, B, T - 0.5, O, T - 0.28, { ...KAPPE, c: dim(S.cap, 0.94) }); band(m, O, T - 0.28, O, T, st); flaeche(m, O, T, BELAG); for (let i = 0; i < 12; i++) wehrklotz(m, 2.0, 0.42, T, 0.86, i * PI / 6, 0.165, st); rundfelder(m, 2.0, T);
      for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, m => { if (i) scharte(m, 0, 1.25, 1.98); }); for (let i = 0; i < 4; i++) m.at(0, 0, 0, (i + 0.5) * PI / 2, m => scharte(m, 0, 3.15, 1.83)); tuer(m, 1.9, 0.28, K); m.anchor('fahne', 0, T, -1.5); m.anchor('mount', 0, T, 0); deckel(m, 0.9, T, 0.6); steinhaufen(m, -1.0, T, 0.6, 0.09, 10);
    }, parts: [{ name: 'feld', when: 'feld', make: k => { kiste(k, -0.24, 0.24, 0, 0.34, -0.4, -0.02, { c: K.wand.c, lay: K.wand.lay }, 'bew'); q4(k, -0.24, 0.34, -0.02, 0.24, 0.34, -0.02, 0.24, 0.4, -0.4, -0.24, 0.4, -0.4, KAPPE); } }],
  }),
};
// gemauerter Klotz einer dicken Brustwehr auf dem Kreis r, Tiefe t, Mitte bei Winkel a, halbe Weite w (Bogenmaß): oben nach außen abgeschrägt, Wangen offen für die Büchsen
function wehrklotz(m, r, t, y, h, a, w, st) {
  const n = 3, P = (q, rr, yy) => { const b = a - w + 2 * w * q / n; return V(sin(b) * rr, yy, cos(b) * rr); }, i = r - t, s = 1 / LAY_SCALE[st.lay], u = q => (a - w + 2 * w * q / n) * r * s, N = q => { const b = a - w + 2 * w * q / n; return V(sin(b), 0, cos(b)); };
  for (let q = 0; q < n; q++) { m.tri(P(q, r, y), P(q + 1, r, y), P(q + 1, r, y + h * 0.7), [u(q), y * s], [u(q + 1), y * s], [u(q + 1), (y + h * 0.7) * s], st, N(q), N(q + 1), N(q + 1)); m.tri(P(q, r, y), P(q + 1, r, y + h * 0.7), P(q, r, y + h * 0.7), [u(q), y * s], [u(q + 1), (y + h * 0.7) * s], [u(q), (y + h * 0.7) * s], st, N(q), N(q + 1), N(q)); m.quad(P(q, r + 0.03, y + h * 0.7), P(q + 1, r + 0.03, y + h * 0.7), P(q + 1, i, y + h), P(q, i, y + h), KAPPE); m.quad(P(q + 1, i, y), P(q, i, y), P(q, i, y + h), P(q + 1, i, y + h), st); }
  m.quad(P(0, i, y), P(0, r, y), P(0, r, y + h * 0.7), P(0, i, y + h), st); m.quad(P(n, r, y), P(n, i, y), P(n, i, y + h), P(n, r, y + h * 0.7), st);
}
// Schlüsselscharte: runde Mündung unter schmalem Sehschlitz
const scharte = (m, x, y, z) => { q4(m, x - 0.035, y, z + 0.06, x + 0.035, y, z + 0.06, x + 0.035, y + 0.5, z + 0.06, x - 0.035, y + 0.5, z + 0.06, FINSTER); const R = i => { const a = i / 8 * 2 * PI; return [x + cos(a) * 0.1, y - 0.04 + sin(a) * 0.1]; }; for (let i = 1; i < 7; i++) m.tri3(V(...R(0), z + 0.06), V(...R(i), z + 0.06), V(...R(i + 1), z + 0.06), FINSTER); kiste(m, x - 0.2, x + 0.2, y - 0.22, y + 0.62, z - 0.04, z + 0.05, KAPPE, 'n'); };
// viereckiger Hauptturm für die Bauart towerSq
T4.berg = K => ({
  make(m, v, lvl, bw, mnt) {
    const T = 7.8, G = eck(1.66), O = eck(1.42), R = schaft(m, G, T, K, { hs: 0.95, a: 0.2, G2: O, ab: 4.5, krag: 0.46, band: [5.95], unten: K.unten }); zinnen(m, R, 4, T, K.krone);
    seiten(m, (m, r) => { for (const x of [-0.8, 0.8]) spalt(m, x, 1.6, 1.66, 0.55); if (r) spalt(m, 0, 3.0, 1.66, 0.5); else bogenfenster(m, 0, 3.0, 1.66, 0.3, 0.76, { laden: true }); if (r & 1) spalt(m, 0, 5.05, 1.42, 0.5); else for (const x of r ? [-0.5, 0.5] : [-0.45]) bogenfenster(m, x, 4.95, 1.42, 0.28, 0.7, { laden: !r }); spalt(m, 0, 6.2, 1.42, 0.45); }); tuer(m, 1.66, 0.2, K, { x: -0.16 }); fackel(m, -0.8, 1.3, 1.68);
    bergkrone(m, T, K, mnt); deckel(m, -1.42, T, 1.0); steinhaufen(m, 1.0, T, -1.42, 0.07, 9);
  },
});
// das Rondell auf der Grundfläche des Viereckturms: Die Mauern enden dort weiter außen, außermittige brauchen einen Stutzen
T4.rondell = K => { const M = R4.rondell(K); return { make(m) { M.make(m); felder(m, 'stutzen', 4, 2, 0, (s, k) => k === 0 || k === 3); }, parts: [...M.parts, { name: 'stutzen', when: 'stutzen', make: k => stutzen(k, 3.2, K, 0, -1.25) }] }; };
// ---------- 7. Tore ----------
// Torblock bis zur Wehrplatte. Durchfahrt, Gatter und Grundfläche genau wie gate1 in burg.js, daran hängen Flügel, Widder und Treffer
const TX = 1.38, TZ = 1.28, TT = 4.4, TB = 1.53, TD = 1.5;
function torblock(m, K) {
  const r = 0.5, yk = 1.62, sp = 1.12, hs = 0.6, a = 0.12, yp = 4.0, st = K.wand, q = { c: st.c, lay: st.lay }; sockel(m, TX, TZ, hs, a, { ohne: [0, 2], c: K.sockel.c }); mauer4(m, TX, TZ, hs + 0.05, yp, { ...q, rand: 0.34, hoch: 3.3, ohne: [0, 2], n: 7 });
  for (const f of [0, 2]) m.at(0, 0, 0, f * PI / 2, m => { for (const s of [-1, 1]) sockelstueck(m, s < 0 ? -TX : r, s < 0 ? -r : TX, hs, a, TZ, s < 0, s > 0, { c: K.sockel.c }); torwand(m, -TX, TX, 0, yp, TZ, r, yk, { ...q, spitz: sp, n: 2 }); m.at(0, 0, TZ, 0, m => bogensteine(m, r, yk, 0, 9, 0.21, { spitz: sp, e: 0.06 })); for (const s of [-1, 1]) kiste(m, s * 0.6 - 0.12, s * 0.6 + 0.12, yk - 0.1, yk, TZ, TZ + 0.1, KAPPE, 'n'); });
  durchfahrt(m, r, yk, -TZ, TZ, { ...q, spitz: sp }); if (K.eck) eckquader(m, TX, TZ, hs + 0.08, 3.38, { c: K.eck, sparsam: true }); const G = eck(TX, TZ); kragen(m, G, 3.44, yp, 0.18, { schritt: 0.4 }); m.box(0, yp, 0, TB * 2, TT - yp, TD * 2, { ...q, skip: '.', topO: BELAG }); absatz(m, eck(TB, TD), yp + 0.2, 0.085, 0.035);
  for (const s of [-1, 1]) fackel(m, s * 0.9, 1.05, TZ + 0.02); if (!K.bw) banner(m, 0, 3.4, TZ, 0.62, 0.74, { ab: 0.13 }); seiten(m, m => { for (const x of [-0.5, 0.5]) bogenfenster(m, x, 2.3, TX, 0.28, 0.62, { laden: true }); spalt(m, 0, 1.15, TX); }, [1, 3]); m.anchor('gatter', 0, 1.78, TZ - 0.26);
}
const gatterteil = () => ({ name: 'gatter', when: 'gate', move: [0, -1.76, 0], make: k => gatter(k, 1.02, 2.16) });
const TOR = {
  // zwei Geschosse über den hinteren zwei Dritteln: unten Stein, oben Fachwerk, darüber ein steiles Satteldach mit dem First längs der Mauer. Vorn bleibt der Wehrgang über dem Bogen frei, die Wehrgänge der Mauer führen durch Seitentüren
  torhaus: K => ({
    make(m) {
      torblock(m, K); const y = TT, x = 1.5, z0 = -1.5, z1 = 0.46, y1 = y + 1.12, y2 = y + 2.2, st = K.wand, q = { c: st.c, lay: st.lay }, zm = (z0 + z1) / 2, dz = z1 - z0; kiste(m, -x, x, y, y1, z0, z1, q, 'bt');
      zinnen(m, eck(TB, TD), 3, y, K.krone, { ohne: [1, 2, 3] }); for (const s of [-1, 1]) m.at(0, 0, 0, s * PI / 2, m => { const a = s > 0 ? -TD : z1 - 0.02, b = s > 0 ? -z1 + 0.02 : TD; kiste(m, s > 0 ? a + ZD : a, s > 0 ? b : b - ZD, y, y + BRUST, TB - ZD, TB, { c: K.krone.c, lay: K.krone.lay }, 'b'); zinne(m, (a + b) / 2, TB, 0.5, y + BRUST, ZIN, { c: K.krone.c, t: ZD }); });
      m.at(0, 0, zm, 0, m => { m.timberFrame(0, y1, 0, 2 * x + 0.16, y2 - y1, dz + 0.16, { c: P.plaster, bay: 0.75 }); m.gable(0, y2, 0, 2 * x + 0.16, dz + 0.16, 2.58, { ...K.dach, ov: 0.24, og: 0.16, sag: 0.06, gable: { c: P.plaster, lay: LAY.PLASTER } }); for (const s of [-1, 1]) m.at(s * (x + 0.08), 0, 0, s * PI / 2, m => { m.beam(-dz / 2, y2 + 0.04, 0.02, dz / 2, y2 + 0.04, 0.02, 0.1, TRAUF); m.beam(-dz * 0.27, y2 + 1.22, 0.02, dz * 0.27, y2 + 1.22, 0.02, 0.09, TRAUF); m.beam(0, y2, 0.02, 0, y2 + 2.5, 0.02, 0.09, TRAUF); m.window(-0.26, y2 + 0.4, 0.012, 0.22, 0.34, {}); m.window(0.26, y2 + 0.4, 0.012, 0.22, 0.34, {}); }); });
      for (const s of [-1, 1]) m.at(s * x, 0, 0, s * PI / 2, m => { q4(m, -0.29, y, 0.014, 0.29, y, 0.014, 0.29, y + 1.0, 0.014, -0.29, y + 1.0, 0.014, { ...FINSTER }); for (const e of [-1, 1]) kiste(m, e * 0.35 - 0.06, e * 0.35 + 0.06, y, y + 1.0, 0, 0.06, KAPPE, 'bn'); kiste(m, -0.44, 0.44, y + 1.0, y + 1.1, 0, 0.08, KAPPE, 'n'); }); // Seitentüren am Wehrgang
      m.at(0, 0, z1, 0, m => { q4(m, -0.27, y, 0.014, 0.27, y, 0.014, 0.27, y + 0.95, 0.014, -0.27, y + 0.95, 0.014, { c: P.wood, lay: LAY.PLANKS }); kiste(m, -0.36, 0.36, y + 0.95, y + 1.03, 0, 0.06, KAPPE, 'n'); for (const e of [-1, 1]) schacht(m, e * 0.92, y + 0.36, 0, 0.18, 0.44); }); for (const [zz, ry] of [[z1 + 0.08, 0], [z0 - 0.08, PI]]) m.at(0, 0, zz, ry, m => { for (const e of [-0.95, 0, 0.95]) m.window(e, y1 + 0.42, 0.0, 0.26, 0.36, { shut: e !== 0 }); });
      fahne(m, -1.42, y2 + 2.5, zm, 1.9, 1.05, 0.58, K.tuch); m.anchor('zeichen', 1.42, y2 + 2.48, zm);
    }, parts: [gatterteil()],
  }),
  // zwei Rundtürmchen vor den Ecken der Feldseite, spitze Kegel. Über dem Bogen bleiben drei Kacheln frei
  paar: K => ({
    make(m) {
      torblock(m, K); const y = TT; zinnen(m, eck(TB, TD), 3, y, K.krone, { ohne: [1, 2, 3], wenige: (i, k) => k === 0 || k === 3 }); seiten(m, m => { for (const k of [-0.5, 0.5]) zinne(m, k, TB, 0.56, y + BRUST, ZIN, { c: K.krone.c, t: ZD, spalt: true }); kiste(m, -TD, TD, y, y + BRUST, TB - ZD, TB, { c: K.krone.c, lay: K.krone.lay }, 'b'); }, [1, 3]); kiste(m, -TB + ZD, TB - ZD, y, y + 0.36, -TD, -TD + 0.2, { c: K.krone.c, lay: K.krone.lay }, 'b'); kiste(m, -TB + ZD - 0.02, TB - ZD + 0.02, y + 0.36, y + 0.42, -TD - 0.03, -TD + 0.23, KAPPE, '');
      for (const s of [-1, 1]) m.at(s * 1.5, 0, 1.46, 0, m => { const r = 0.5, A = kreis(r, 14), y1 = 6.15, w = K.wand; band(m, kreis(0.7, 14), -0.3, kreis(0.56, 14), 0.75, K.sockel); band(m, kreis(0.56, 14), 0.75, A, 0.82, KAPPE); for (let i = 0; i < 3; i++) band(m, A, 0.82 + 1.777 * i, A, 0.82 + 1.777 * (i + 1), w); absatz(m, A, 3.3, 0.1, 0.045); absatz(m, A, y1 - 0.16, 0.16, 0.09);
        for (const a of [s * 0.5, s * 1.9, -s * 0.5]) m.at(0, 0, 0, a, m => { for (const h of [1.5, 3.75]) q4(m, -0.035, h, r + 0.01, 0.035, h, r + 0.01, 0.035, h + 0.45, r + 0.01, -0.035, h + 0.45, r + 0.01, FINSTER); schacht(m, 0, 5.05, r - 0.01, 0.15, 0.5); }); haut(m, kreis(r + 0.25, 14), y1, 2.65, K.dach, KEGEL); knauf(m, 0, y1 + 2.62, 0, 0.7); });
      fahne(m, 1.5, 8.7, 1.46, 1.3, 1.0, 0.55, K.tuch); deckel(m, 0.8, y, -0.8); m.barrel(-0.5, y, -1.12, 0.11, 0.3); steinhaufen(m, 0.5, y, -1.12, 0.065, 6);
    }, parts: [gatterteil()],
  }),
};

// Holzausguck mit Zeltdach auf vier Stielen, sonst wie heute
const AUSGUCK = {
  haube: K => { const T = 5.2, tr = T + 1.62, h = 1.75, R = 1.46; return {
    make(m) { lookout(m, 0, 0, K.bw, 'dach'); stuhl(m, 0.97, R, T, tr, h); haube(m, eck(R), tr, h, K.dach); dachanker(m, tr, h); },
    parts: [dachteil(R, h, K.dach, [-0.45, 0.45])],
  }; },
};

// ---------- 8. Stoffe und Eingang ----------
const WAND = {
  quader: { wand: { c: S.stone, lay: LAY.ASHLAR } }, warm: { wand: { c: mix(P.stone, P.stoneWarm, 0.8), lay: LAY.ASHLAR } }, grau: { wand: { c: mix(P.stone, P.rock, 0.55), lay: LAY.ASHLAR }, eck: P.rock, sockel: { c: P.rock, lay: LAY.RUBBLE } },
  bruch: { wand: { c: P.rubble, lay: LAY.RUBBLE } }, putz: { wand: { c: P.plaster, lay: LAY.PLASTER }, krone: { c: S.stone, lay: LAY.ASHLAR }, eck: P.stoneWarm }, ocker: { wand: { c: P.plasterWarm, lay: LAY.PLASTER }, krone: { c: S.stone, lay: LAY.ASHLAR } },
  holz: { wand: { c: P.wood, lay: LAY.PLANKS }, eck: 0, holz: 1, krone: { c: S.board, lay: LAY.PLANKS } },
};
const DACHSTOFF = { ziegel: { c: P.tile, lay: LAY.TILE, echt: 1 }, schiefer: { c: P.slate, lay: LAY.SLATE, echt: 1 }, schindel: { c: P.shingle, lay: LAY.SHINGLE, echt: 1 } };
function stoffe(k, bw) { const W = WAND[k?.wand] || WAND.quader, ziel = bw?.stoff?.[LAY.ASHLAR]?.lay; return { eck: [LAY.BRICK, LAY.PLANKS, LAY.TIMBER].includes(ziel) ? 0 : S.cap /* Backstein und Bohlen brauchen keine Eckquader */, sockel: { c: S.plinth, lay: LAY.RUBBLE }, krone: W.wand, unten: W.wand.lay === LAY.ASHLAR ? { c: P.rubble, lay: LAY.RUBBLE } : undefined, ...W, ...(ziel ? { wand: { ...W.wand, glatt: 1 } } : null) /* vorstehende Quader gibt es nur in Haustein */, dach: bw ? { ...bw.dach.herr, echt: 1 } : DACHSTOFF[k?.dach] || DACHSTOFF.schindel, helm: k?.helm || 'kegel', zimmer: W.holz || ziel === LAY.PLANKS || ziel === LAY.TIMBER, tuch: bw?.id === 'orden' ? { kreuz: 1 } : undefined, bw }; } // zimmer: Wände aus Holz, dann auch Rahmen und Gesimse
const FORMEN = { turret: T3, towerSq: T4, towerRd: R4, gate1: TOR, lookout: AUSGUCK };
// Modell einer Form im Format von MODELS. null: kein eigenes Modell, dann gilt das der Bauart (mauer, eck, rund, tor). kleid: { wand, dach, helm }, bw: Satz aus bauweise.js, basis: Modell der Bauart in dieser Bauweise
export const hatForm = (t, f) => !!TURMFORM[t]?.[f] && !!FORMEN[t]?.[f];
export function form(t, f, { kleid, bw, basis } = {}) {
  const F = TURMFORM[t]?.[f] && FORMEN[t]?.[f]; if (!F) return null; const K = stoffe(kleid, bw), M = F(K, { t, basis }), holz = make => (K.zimmer ? (m, ...a) => { const n = m.pos.length / 3; make(m, ...a); verholzen(m, n); } : make), make = holz(M.make);
  return alsBau({ [t]: { ...M, parts: [...(M.parts || []).map(p => ({ ...p, make: holz(p.make) })), { name: 'fahne', when: 'fahne', make: k => fahne(k, 0, 0, 0, 2.4, 1.25, 0.68, K.tuch) /* Maße wie an allen Türmen: js/render/heraldik.js malt das Wappen genau darauf */ }], make: (m, ...a) => { make(m, ...a); verwittern(m); } } })[t];
}
// Am Holzturm gibt es über dem Steinfuß keine behauenen Steine: Fensterrahmen, Gesimse und Deckplatten sind Eiche
function verholzen(m, n0) { const e = P.oakLight, { pos: p, aux: x, col: c } = m; for (let t = n0 / 3; t < p.length / 9; t++) { const a = t * 9; if (x[t * 12] !== LAY.PLAIN || x[t * 12 + 3] || c[a] < 0.12 || min(p[a + 1], p[a + 4], p[a + 7]) < 0.95) continue; const k = 0.85 + 0.35 * hash2(t >> 1, 3, 77); for (let v = 0; v < 3; v++) { x[(t * 3 + v) * 4] = LAY.TIMBER; for (let q = 0; q < 3; q++) c[a + v * 3 + q] = e[q] * k; } } }
