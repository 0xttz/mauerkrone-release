// Das Tor in der Belagerung: Eichenflügel hinter dem Fallgatter, vier Zustände nach g.hp/g.mhp, Stöße, Bruch, Verrammelung, Reparatur. Vertrag: docs/BELAGERUNG.md, Schnittstelle: js/render/sturm.js
// Jedes Tor ist ein Bausatz aus rund hundert einzelnen Teilen (Bohlen, Bänder, Gitterstäbe, Balken, Fässer). Alle Teile einer Torart stecken in EINEM Netz, ihre Lage steht in einer kleinen Datentextur
// (je Tor eine Zeile, je Teil drei Matrixzeilen). So bricht jedes Teil einzeln und das Ganze kostet doch nur einen Zeichenaufruf je Torart. In Ruhe wird nichts gerechnet und nichts hochgeladen.
// Die Lage folgt allein aus dem Zustand (g.open, g.hp, g.rg, g.br, b.id) und der Zeit seit dem letzten Ereignis: Nach dem Laden liegen dieselben Trümmer an derselben Stelle.
// Torraum: +z zeigt nach außen, x = 0 ist die Mitte der Durchfahrt, y = 0 der Boden. Flügel und Trümmer gehen immer nach innen (-z).
// Aufbau: 1. Maße und Werkstoffe  2. Lagen rechnen  3. Bausatz (Geometrie)  4. Zustand -> Lage  5. Bruch  6. Modul (Bild, Ereignisse, Effekte, Widder)
import { C as MAUER } from './walls.js';
import * as THREE from '../../lib/three.webgpu.js';
import { Fn, attribute, texture, textureLoad, positionGeometry, normalGeometry, normalLocal, normalize, vec3, vec4, ivec2, dot } from '../../lib/three.tsl.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { makeBuildMaterial } from './material.js';
import { U } from './atmos.js';
import { FX } from './fx.js';
import { hash2 } from '../core/rng.js';
import { UNITS } from '../data/units.js';

const { sin, cos, min, max, abs, sqrt, exp, PI, hypot, acos, round } = Math, klemm = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), misch = (a, b, t) => a + (b - a) * t, glatt = (a, b, t) => { t = klemm((t - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- 1. Maße und Werkstoffe ----------
// p Angel (Abstand von der Mitte), n Bohlen je Flügel, zd Ebene der Flügel, hinten = Hofseite, band Höhen der Eisenbänder, r halbe Weite, oben(x) Unterkante des Bogens
// Gatter: g Ebenen (die erste ist die Feindseite), w h Größe, hub Weg nach oben, sx sy Zahl der Stäbe und Riegel. fn Vorderkante des Mauerwerks im Bogen
const bogen = (r, yk, sp) => x => yk + r * sp * sqrt(max(0, 1 - (x / r) ** 2)) - 0.015;
export const ARTEN = {
  gate2: { p: 0.938, n: 5, zd: 0.46, vorn: 1.02, hinten: -2.28, r: 0.95, band: [0.3, 0.98, 1.56], oben: bogen(0.95, 1.62, 0.98), g: [0.72, -1.98], w: 1.92, h: 2.6, hub: 1.84, sx: 6, sy: 5, boden: 0.025 },
  gate1: { p: 0.49, n: 3, zd: 0.77, vorn: 1.28, hinten: -1.28, r: 0.5, band: [0.3, 0.96, 1.52], oben: bogen(0.5, 1.62, 1.12), g: [1.02], w: 1.02, h: 2.16, hub: 1.76, sx: 4, sy: 5, boden: 0.025 },
  gateWood: { p: 0.512, n: 3, zd: 0, vorn: 0.36, hinten: -0.5, r: 0.52, band: [0.32, 1.02, 1.68], oben: () => 2.07, g: [], w: 0, h: 0, hub: 0, sx: 0, sy: 0, boden: 0 },
};
// Bruchstellen je Bohle, gezählt von der Naht zur Angel: [bricht unter diesem Rest, Lücke von, bis]. Links hängt der lose Flügel. Die letzte Bohle an der Angel hält bis zum Schluss
const LUECKEN = { 5: [[[0.35, 0.42, 0.97], [0.24, 0.54, 0.9], [0.35, 1.05, 1.5], [0.35, 1.0, 1.42], [0, 0.8, 1.1]], [[0.35, 0.5, 0.92], [0.31, 0.44, 0.88], [0.14, 1.08, 1.46], [0.2, 0.24, 0.62], [0, 0.8, 1.1]]], 3: [[[0.35, 0.42, 0.98], [0.35, 1.04, 1.52], [0, 0.8, 1.1]], [[0.35, 0.48, 0.94], [0.3, 0.42, 0.86], [0, 0.8, 1.1]]] };
const H = { eiche: MAUER.log, grau: lin('#86745c'), dunkel: MAUER.beam, frisch: lin('#f4dcb2'), faser: lin('#dcbb86'), riss: lin('#3a2a1c'), gatter: lin('#57432f'), quer: lin('#453425'), balken: lin('#7d5c3b'), balkenH: lin('#a37d50') };
const hell = (c, f) => c.map(v => v * f), EISEN = { c: P.iron, lay: LAY.METAL }, NAGEL = { c: lin('#777b86'), lay: LAY.METAL }, FRISCH = { c: H.frisch, lay: LAY.PLAIN, noAO: true }, FASER = { c: H.faser, lay: LAY.TIMBER, noAO: true };
const D = 0.075, G = 8.7; // Dicke der Bohlen; Fallbeschleunigung in Kacheln (passt zur gemeinsamen Uhr T = 0,3 + 0,48·√h)
const rest = g => (g.br ? 0 : g.mhp ? klemm(g.hp / g.mhp) : 1); // Rest der Flügel, ohne die Welt anzufassen (alte Stände kennen mhp nicht)

// ---------- 2. Lagen: Ort (x, y, z), Drehung (Quaternion), Größe (0 = nicht zu sehen), acht Zahlen je Teil ----------
const EINS = [0, 0, 0, 1], qx = a => [sin(a / 2), 0, 0, cos(a / 2)], qy = a => [0, sin(a / 2), 0, cos(a / 2)], qz = a => [0, 0, sin(a / 2), cos(a / 2)];
const mal = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const dreh = (q, x, y, z) => { const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x); return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx]; };
const zwischen = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let u = 1 - t, v = t; if (d < 0.9995) { const w = acos(d), k = 1 / sin(w); u = sin(u * w) * k; v = sin(v * w) * k; } v *= s; const r = [a[0] * u + b[0] * v, a[1] * u + b[1] * v, a[2] * u + b[2] * v, a[3] * u + b[3] * v], l = 1 / hypot(...r); return r.map(k => k * l); };
const nachRichtung = (x, y, z) => { const l = hypot(x, y, z) || 1; x /= l; y /= l; z /= l; if (y < -0.9999) return [1, 0, 0, 0]; const w = 1 + y, k = 1 / hypot(z, x, w); return [z * k, 0, -x * k, w * k]; }; // dreht +y in diese Richtung
const setz = (A, i, x, y, z, q, s = 1) => { const o = i * 8; A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = q[0]; A[o + 4] = q[1]; A[o + 5] = q[2]; A[o + 6] = q[3]; A[o + 7] = s; };
const rahmen = (A, i, F, x, y, z, q, s = 1) => { const v = dreh(F.q, x, y, z); setz(A, i, F.x + v[0], F.y + v[1], F.z + v[2], mal(F.q, q), s); }; // Teil in einem bewegten Rahmen
const stab = (A, i, ax, ay, az, bx, by, bz, s = 1) => setz(A, i, ax, ay, az, nachRichtung(bx - ax, by - ay, bz - az), s); // Stab von a nach b
const weg = (A, i) => { A[i * 8 + 7] = 0; };

// ---------- 3. Bausatz: Geometrie, einmal je Torart und Seite ----------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), kiste = (k, xa, xb, y0, y1, z0, z1, o, skip = '.') => k.box((xa + xb) / 2, y0, (z0 + z1) / 2, abs(xb - xa), y1 - y0, z1 - z0, { ...o, skip });
const tri = (k, a, b, c, o) => k.tri3(V3(...a), V3(...b), V3(...c), o);
// Brett mit schräger Oberkante, Maserung senkrecht
function brett(k, x0, x1, y0, yl, yr, z0, z1, o, ohne = '') {
  const q = (...p) => k.quad(...p.map(a => V3(...a)), o); q([x0, y0, z1], [x1, y0, z1], [x1, yr, z1], [x0, yl, z1]); q([x1, y0, z0], [x0, y0, z0], [x0, yl, z0], [x1, yr, z0]); q([x0, y0, z0], [x0, y0, z1], [x0, yl, z1], [x0, yl, z0]); q([x1, y0, z1], [x1, y0, z0], [x1, yr, z0], [x1, yr, z1]);
  if (!ohne.includes('t')) q([x0, yl, z1], [x1, yr, z1], [x1, yr, z0], [x0, yl, z0]); if (!ohne.includes('b')) q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}
// Bruchkante: helle Zacken über die ganze Dicke, dazu lange Faserrisse auf Vorder- und Rückseite. d = 1 zeigt nach oben, -1 nach unten
function bruchkante(k, x0, x1, y, d, z0, z1, L = 0.15, n = 3) {
  for (let i = 0, a = x0; i < n; i++) { const b = i === n - 1 ? x1 : x0 + (x1 - x0) * (i + 1 + 0.4 * (k.rnd() - 0.5)) / n, h = L * (0.45 + 0.75 * k.rnd()), s = [misch(a, b, 0.25 + 0.5 * k.rnd()), y + d * h, misch(z0, z1, 0.3 + 0.4 * k.rnd())], P4 = [[a, y, z1], [b, y, z1], [b, y, z0], [a, y, z0]], o = { ...FRISCH, c: hell(H.frisch, 0.86 + 0.24 * k.rnd()) }; for (let j = 0; j < 4; j++) d > 0 ? tri(k, P4[j], P4[(j + 1) % 4], s, o) : tri(k, P4[(j + 1) % 4], P4[j], s, o); a = b; }
  for (const v of [1, -1]) { const z = v > 0 ? z1 + 0.003 : z0 - 0.003; for (let i = 0; i < 3; i++) { const a = misch(x0, x1, i / 3 + 0.02), b = misch(x0, x1, (i + 1) / 3 - 0.02), t = [misch(a, b, k.rnd()), y - d * L * (0.5 + 1.1 * k.rnd()), z], o = i === 1 ? FRISCH : FASER; (d > 0) === (v > 0) ? tri(k, [b, y, z], [a, y, z], t, o) : tri(k, [a, y, z], [b, y, z], t, o); } }
}
// abstehender Span: schlanke Pyramide
const span = (k, x, y, z, dx, dy, dz, b, o) => { const s = [x + dx, y + dy, z + dz]; tri(k, [x - b, y, z], [x + b, y, z], s, o); tri(k, [x + b, y, z], [x, y + b * (dy > 0 ? -1 : 1) * 1.6, z], s, o); tri(k, [x, y + b * (dy > 0 ? -1 : 1) * 1.6, z], [x - b, y, z], s, o); };
// Splitterwunde: helles, zerfasertes Feld, zwei dunkle Risse laufen in der Maserung weiter, Späne stehen ab
function wunde(k, L, W) {
  const R = [[-0.5, 0.05], [-0.36, 0.36], [-0.24, 0.15], [-0.05, 0.5], [0.12, 0.2], [0.31, 0.42], [0.5, 0], [0.35, -0.32], [0.2, -0.14], [0.03, -0.5], [-0.17, -0.18], [-0.35, -0.4]].map(([a, b]) => [(a + 0.08 * (k.rnd() - 0.5)) * W, (b + 0.08 * (k.rnd() - 0.5)) * L]); for (let i = 0; i < 12; i++) tri(k, [0, 0, 0.004], [...R[(i + 1) % 12], 0.004], [...R[i], 0.004], i % 3 ? FRISCH : FASER);
  const o = { c: H.riss, lay: LAY.PLAIN, noAO: true }; for (const [x, v] of [[-0.12, 1], [0.1, -1]]) { const a = [x * W, v * L * 0.62, 0.008], b = [(x - 0.045) * W, -v * L * 0.1, 0.008], c = [(x + 0.045) * W, -v * L * 0.04, 0.008], d = [(x + 0.03) * W, -v * L * 0.3, 0.008]; for (const T of [[a, b, c], [b, d, c]]) v > 0 ? tri(k, ...T, o) : tri(k, T[0], T[2], T[1], o); }
  for (let i = 0; i < 8; i++) { const u = k.rnd(), v = i % 2 ? 1 : -1; span(k, W * (u - 0.5) * 0.85, v * L * 0.1 * k.rnd(), 0.004, W * (k.rnd() - 0.5) * 0.7, v * L * (0.12 + 0.22 * k.rnd()), 0.05 + 0.1 * k.rnd(), 0.012 + 0.012 * k.rnd(), { ...FRISCH, c: hell(H.frisch, 0.8 + 0.3 * k.rnd()) }); }
}
// liegender Splitter: Keil mit Grat
const splitter = (k, x, y, z, l, b, a, o) => { const c = cos(a), s = sin(a), f = (u, v, h) => [x + u * c + v * s, y + h, z - u * s + v * c], A = f(-l / 2, 0, 0), B = f(l / 2, 0, 0), C = f(-l * 0.1, b, 0), E = f(l * 0.08, -b, 0), T = f(0, 0, b * 1.1); tri(k, A, C, T, o); tri(k, C, B, T, o); tri(k, B, E, T, o); tri(k, E, A, T, o); };
const nagel = (k, x, y, z, r = 0.02) => { const t = [x, y, z + r * 0.8], q = [[x - r, y - r, z], [x + r, y - r, z], [x + r, y + r, z], [x - r, y + r, z]]; for (let i = 0; i < 4; i++) tri(k, q[i], q[(i + 1) % 4], t, NAGEL); };
// Vierkantstab von 0 bis L auf der y-Achse. za, ze: heller Bruch am Anfang, am Ende (steckt beim heilen Tor im Nachbarstück)
function stange(k, L, t, o, za, ze, zus) { k.box(0, 0, 0, t, L, t, { lay: LAY.TIMBER, ...o, skip: '.' }); const e = t * 0.42; if (za) bruchkante(k, -e, e, 0.002, -1, -e, e, t * 1.7, 2); if (ze) bruchkante(k, -e, e, L - 0.002, 1, -e, e, t * 1.7, 2); zus?.(k); }

class Bausatz {
  constructor(art) {
    const A = this.A = ARTEN[art], k = this.k = new Mesher(); this.art = art; k.groundAO = false; k.seed = 31; this.R = []; this.von = [0]; this.heil = 0; this.ganz(A); this.heil = k.pos.length / 3; this.heilTeile = this.R.length; this.kaputt(A); this.bauGeo();
  }
  // Teil anlegen: gezeichnet wird in Torkoordinaten, gemerkt wird die Ruhelage (x, y, z) als Drehpunkt; m = Schwerpunkt über dem Drehpunkt (für den Flug)
  // lokal: das Teil ist schon um den Ursprung gebaut (Stäbe entlang +y)
  teil(x, y, z, m, fn, lokal) { const k = this.k; k.push(); if (!lokal) k.move(-x, -y, -z); fn(k); k.pop(); this.R.push([x, y, z, m]); this.von.push(k.pos.length / 3); return this.R.length - 1; }
  // alles, was am heilen Tor zu sehen ist
  ganz(A) {
    const k = this.k, W = this.W = A.p - 0.004, n = A.n, z0 = A.zd - D / 2, z1 = A.zd + D / 2, B = this.B = [], T = LUECKEN[n]; this.baender = []; this.riegel = []; this.streben = [];
    for (const s of [-1, 1]) { // -1 links, 1 rechts
      const X = u => s * (A.p - u), F = T[s < 0 ? 0 : 1];
      for (let i = 0; i < n; i++) { // i = 0 an der Angel
        const j = n - 1 - i, [ab, l0, l1] = F[j], ua = W * i / n + 0.004, ub = W * (i + 1) / n - 0.004, xa = min(X(ua), X(ub)), xb = max(X(ua), X(ub)), xm = (xa + xb) / 2, h = k.rnd(), dz = 0.012 * (k.rnd() - 0.5), kr = A.g.length ? 0 : 0.07 * k.rnd(), yl = A.oben(xa) - kr, yr = A.oben(xb) - kr, o = { c: hell(h > 0.78 ? H.grau : H.eiche, 0.82 + 0.36 * k.rnd()), lay: LAY.TIMBER }, yu = A.band[0], yo = min(A.band[2], min(yl, yr) - 0.12);
        const q = { s, i, j, x: xm, b: xb - xa, ab, l0, l1, yu, yo, o, xa, xb, yl, yr, dz, top: (yl + yr) / 2, h1: k.rnd() - 0.5, h2: k.rnd() - 0.5, h3: k.rnd() }; B.push(q);
        q.voll = this.teil(xm, A.band[1], A.zd, (q.top + 0.05) / 2 - A.band[1], k => { brett(k, xa, xb, 0.05, yl, yr, z0 + dz, z1 + dz, o); if (!j && s > 0) this.leiste(k, X(W), 0.05, q.top - 0.01, z1 + dz); if (j === 1) this.ring(k, xm, A.band[1] + 0.2, z1 + dz); });
      }
      // Eisenbänder in zwei Stücken: das äußere verbiegt sich oder reißt ab. Dahinter Querriegel und Strebe
      for (let b = 0; b < 3; b++) {
        const y = A.band[b], zf = z1 + 0.004, hb = 0.05, um = W * 0.5, ue = W * 0.93, i0 = this.teil(X(0), y, zf, 0, k => { kiste(k, X(0.012), X(um + 0.01), y - hb, y + hb, zf, zf + 0.022, EISEN); k.cyl(X(0.016), y - 0.085, zf - 0.005, 0.034, 0.034, 0.17, 6, { ...EISEN, bottom: true }); for (const u of [0.2, 0.42]) nagel(k, X(W * u), y, zf + 0.022); });
        const i1 = this.teil(X(um), y, zf, 0, k => { const a = X(um), e = X(ue - 0.09), t = X(ue), z = zf + 0.022, o = EISEN; kiste(k, a, e, y - hb, y + hb, zf, z, o); const p = [[e, y - hb, z], [t, y, z], [e, y + hb, z]]; s < 0 ? tri(k, ...p, o) : tri(k, p[2], p[1], p[0], o); for (const v of [-1, 1]) { const u = [[e, y + v * hb, zf], [e, y + v * hb, z], [t, y, z], [t, y, zf]]; (v > 0) === (s < 0) ? k.quad(...u.map(a => V3(...a)), o) : k.quad(...u.reverse().map(a => V3(...a)), o); } for (const u of [0.6, 0.76]) nagel(k, X(W * u), y, z); });
        this.baender.push({ s, b, i0, i1, um, x1: X(um), y, z: zf, l: ue - um });
        this.riegel.push({ s, b, i: this.teil(X(W * 0.49), y, z0 - 0.03, 0, k => k.beam(X(W * 0.03), y, z0 - 0.028, X(W * 0.95), y, z0 - 0.028, 0.085, { c: H.dunkel, tw: 0.055 })), y, u: W * 0.49, l: W * 0.92 });
      }
      this.streben.push({ s, i: this.teil(X(W * 0.5), 0.94, z0 - 0.03, 0, k => k.beam(X(W * 0.1), 0.4, z0 - 0.026, X(W * 0.9), 1.48, z0 - 0.026, 0.075, { c: hell(H.dunkel, 0.9), tw: 0.05 })), u: W * 0.5, y: 0.94, l: hypot(W * 0.8, 1.08) });
    }
    this.gatter = A.g.map((z, i) => this.gitter(A, z, i));
  }
  leiste(k, x, y0, y1, z) { kiste(k, x - 0.034, x + 0.034, y0, y1, z, z + 0.028, { c: hell(H.dunkel, 0.92), lay: LAY.TIMBER }, 'n'); } // Schlagleiste deckt die Naht
  ring(k, x, y, z) { nagel(k, x, y + 0.055, z, 0.034); for (let i = 0; i < 6; i++) { const a = i * PI / 3, b = (i + 1) * PI / 3; k.beam(x + sin(a) * 0.055, y + cos(a) * 0.055, z + 0.022, x + sin(b) * 0.055, y + cos(b) * 0.055, z + 0.022, 0.018, { ...EISEN, open: true }); } }
  // Fallgatter: Stäbe in drei Stücken (oben bleibt beim Bruch hängen, Mitte, unten mit Spitze), Riegel in zwei Hälften. So kann es sich eindrücken, knicken und stürzen
  gitter(A, z, nr) {
    const Q = { z, nr, S: [], Q: [], ya: A.h - (A.n > 3 ? 0.6 : 0.5), yb: 0.8, kn: 0.8 }, t = 0.082, o = { c: H.gatter }, sx = A.sx, sy = A.sy, k = this.k;
    for (let i = 0; i < sx; i++) { const x = -A.w / 2 + 0.03 + (A.w - 0.06) * i / (sx - 1), m = 1 - abs(2 * x / A.w), ya = Q.ya + (k.rnd() - 0.5) * 0.26 - 0.05 * m, f = 0.84 + 0.3 * k.rnd(), c = hell(o.c, f); Q.S.push({ x, m, ya, c: this.teil(x, 0.1, z, 0.35, k => stange(k, Q.yb - 0.1, t, { c }, 0, 1, k => { k.cyl(0, -0.12, 0, 0.001, 0.056, 0.14, 4, { ...EISEN, skip: 't' }); kiste(k, -0.05, 0.05, 0.015, 0.06, -0.05, 0.05, EISEN); }), 1), b: this.teil(x, Q.yb, z, (ya - Q.yb) / 2, k => stange(k, ya - Q.yb, t, { c }, 1, 1), 1), a: this.teil(x, ya, z, 0, k => stange(k, A.h - ya, t, { c }, 1, 0), 1) }); }
    for (let j = 0; j < sy; j++) { const y = 0.28 + (A.h - 0.4) * j / (sy - 1), eis = j % 2 === 1, L = A.w / 2, c = hell(H.quer, 0.86 + 0.28 * k.rnd()), mk = () => k => stange(k, L, 0.066, { c }, 0, 1, k => { if (eis) kiste(k, -0.024, 0.024, 0.01, L, 0.033, 0.044, EISEN, 'n'); for (let i = 0; i < sx / 2; i++) nagel(k, 0, L - Math.abs(-A.w / 2 + 0.03 + (A.w - 0.06) * i / (sx - 1)) , eis ? 0.044 : 0.033, 0.022); }); Q.Q.push({ y, l: this.teil(-L, y, z + 0.055, L / 2, mk(), 1), r: this.teil(L, y, z + 0.055, L / 2, mk(), 1) }); }
    return Q;
  }
  // alles, was erst mit dem Schaden, dem Bruch oder der Verrammelung erscheint
  kaputt(A) {
    const k = this.k, z0 = A.zd - D / 2, z1 = A.zd + D / 2, F = A.boden;
    for (const q of this.B) {
      const { xa, xb, o, dz, l0, l1, yl, yr } = q;
      q.u = this.teil(q.x, q.yu, A.zd, (l0 + 0.05) / 2 - q.yu, k => { brett(k, xa, xb, 0.05, l0, l0, z0 + dz, z1 + dz, o, 't'); bruchkante(k, xa, xb, l0, 1, z0 + dz, z1 + dz); if (!q.j && q.s > 0) this.leiste(k, xa, 0.05, l0 - 0.05, z1 + dz); });
      q.o1 = this.teil(q.x, q.yo, A.zd, (q.top + l1) / 2 - q.yo, k => { brett(k, xa, xb, l1, yl, yr, z0 + dz, z1 + dz, o, 'b'); bruchkante(k, xa, xb, l1, -1, z0 + dz, z1 + dz); if (!q.j && q.s > 0) this.leiste(k, xa, l1 + 0.06, q.top - 0.01, z1 + dz); if (q.j === 1 && l1 < A.band[1] + 0.12) this.ring(k, q.x, A.band[1] + 0.2, z1 + dz); });
    }
    // Wunden sitzen auf ganzen Bohlen: [Seite, Bohle von der Naht, Höhe, Länge, Breite, sichtbar unter]. Die großen liegen hoch genug, dass sie über dem Widderdach zu sehen sind
    const w5 = [[-1, 0, 1.0, 0.6, 0.26, 0.97], [1, 1, 1.4, 0.62, 0.3, 0.72], [-1, 1, 1.3, 0.6, 0.3, 0.72], [1, 2, 0.62, 0.46, 0.24, 0.5]], w3 = [[-1, 0, 1.14, 0.6, 0.24, 0.97], [1, 1, 1.4, 0.54, 0.22, 0.72], [1, 0, 0.7, 0.5, 0.22, 0.72], [-1, 1, 0.6, 0.44, 0.2, 0.5]];
    this.wunden = (A.n > 3 ? w5 : w3).map(([s, j, y, L, W, ab]) => { const q = this.B.find(q => q.s === s && q.j === j); return { q, y, ab, i: this.teil(q.x, y, z1 + q.dz, 0, k => { k.push(); k.move(q.x, y, z1 + q.dz); k.rotZ(0.16 * (k.rnd() - 0.5)); wunde(k, L, W); k.pop(); }) }; });
    // Splitterhaufen am Fuß des Tors, nach dem Bruch lose Splitter dahinter
    const streu = (k, n, w, d, l, dick) => { for (let i = 0; i < n; i++) { const a = k.rnd() * 6.283, r = sqrt(k.rnd()), h = k.rnd(); splitter(k, cos(a) * r * w, dick * (1 - r) * k.rnd(), sin(a) * r * d, l * (0.5 + 0.9 * k.rnd()), 0.018 + 0.026 * k.rnd(), k.rnd() * 6.283, { c: hell(h > 0.3 ? H.frisch : h > 0.12 ? H.faser : H.eiche, 0.82 + 0.26 * k.rnd()), lay: LAY.PLAIN, noAO: true }); } };
    const zh = (A.g[0] ?? A.zd) + 0.34, wh = A.r * 0.78; this.haufen = this.teil(0, F, zh, 0, k => { k.push(); k.move(0, F, zh); streu(k, 26, wh, 0.2, 0.3, 0.09); for (const [x, z, a, l] of [[-wh * 0.5, 0.05, 0.5, 0.34], [wh * 0.4, -0.02, -0.7, 0.28]]) { k.push(); k.move(x, 0.034, z); k.rotY(a); k.rotZ(PI / 2 - 0.02); k.rotY(PI / 2); brett(k, -0.05, 0.05, -l / 2, l / 2, l / 2, -0.03, 0.03, { c: H.eiche, lay: LAY.TIMBER }); bruchkante(k, -0.05, 0.05, l / 2, 1, -0.03, 0.03, 0.1, 2); k.pop(); } k.pop(); });
    this.streu = [[A.zd - 0.75, A.r * 0.8, 0.55], [A.hinten - 0.9, A.r * 1.25, 0.8]].map(([z, w, d]) => ({ z, i: this.teil(0, 0, z, 0, k => { k.push(); k.move(0, 0, z); streu(k, 24, w, d, 0.24, 0.02); k.pop(); }) }));
    // Wachfackel in der Durchfahrt: nachts leuchtet sie durch Löcher und offene Bögen (Licht und Flamme kommen aus quellen())
    const fx_ = -A.r + (A.g.length ? 0.03 : -0.02), fz = A.zd - (A.n > 3 ? 1.15 : A.g.length ? 0.85 : 0.52); this.fackelOrt = [fx_ + 0.15, 1.5, fz]; this.fackel = this.teil(fx_, 1.2, fz, 0, k => { k.beam(fx_, 1.1, fz, fx_ + 0.13, 1.18, fz, 0.03, EISEN); k.beam(fx_ + 0.07, 1.06, fz, fx_ + 0.15, 1.46, fz, 0.05, { c: H.dunkel }); k.cyl(fx_ + 0.145, 1.4, fz, 0.036, 0.055, 0.09, 6, { ...EISEN, topO: { c: lin('#2b1c12'), lay: LAY.PLAIN } }); });
    // Verrammelung: Querbalken in zwei Hälften, zwei Schrägstützen (ganz oder gebrochen), zwei Fässer voller Steine hinter ihren Füßen
    const breit = A.n > 3, V = this.V = { zq: z0 - 0.055 - 0.075, xs: breit ? 0.46 : 0.24, zs: z0 - (breit ? 1.42 : 1.05), ys: 1.26, L: A.p - 0.015 }; V.ls = hypot(V.ys, V.zs - (z0 - 0.06)); const holz = { c: H.balkenH }, hq = 0.15;
    const quer = s => this.teil(0, 0, 0, V.L / 2, k => { k.box(0, 0, 0, hq, V.L, 0.12, { c: H.balken, lay: LAY.TIMBER, skip: '.' }); bruchkante(k, -hq * 0.46, hq * 0.46, V.L - 0.002, 1, -0.055, 0.055, 0.2, 3); for (const y of [0.1, V.L * 0.66]) kiste(k, -hq / 2 - 0.008, hq / 2 + 0.008, y, y + 0.045, -0.068, 0.068, EISEN); void s; }); V.ql = quer(-1); V.qr = quer(1);
    V.st = [-1, 1].map(s => { const L = V.ls, m = L * (s < 0 ? 0.52 : 0.46); return { s, m, ganz: this.teil(0, 0, 0, L / 2, k => { stange(k, L, 0.125, holz); k.box(0, L - 0.04, 0.02, 0.24, 0.07, 0.16, { c: H.balken, lay: LAY.TIMBER, skip: '.' }); }), u: this.teil(0, 0, 0, m / 2, k => stange(k, m, 0.125, holz, 0, 1)), o: this.teil(0, 0, 0, (L - m) / 2, k => stange(k, L - m, 0.125, holz, 0, 1)), keil: this.teil(0, 0, 0, 0, k => { k.box(0, 0, 0, 0.24, 0.11, 0.17, { c: H.balken, lay: LAY.TIMBER, taper: 0.02, skip: '.' }); }) }; });
    V.fass = [-1, 1].map(s => this.teil(0, 0, 0, 0.24, k => { const r = breit ? 0.23 : 0.175, h = breit ? 0.54 : 0.44; k.barrel(0, 0, 0, r, h, { c: lin('#9a6f43') }); for (let i = 0; i < 4; i++) k.blob(r * 0.42 * cos(i * 1.6 + s), h + 0.005, r * 0.42 * sin(i * 1.6 + s), r * 0.42, { c: lin('#b3a78f'), lay: LAY.ROCK, nu: 6, nv: 4, noise: 0.16 }); })); V.rf = breit ? 0.23 : 0.175; V.hf = breit ? 0.54 : 0.44;
  }
  bauGeo() { // sparsame Puffer wie in buildings.js, dazu die Nummer des Teils an jedem Punkt
    const m = this.k, n = m.pos.length / 3, nor = new Int8Array(n * 4), col = new Float32Array(n * 4), nr = new Float32Array(n), g = this.geo = new THREE.BufferGeometry(); let t = 0; for (let i = 0; i < n; i++) { while (i >= this.von[t + 1]) t++; nr[i] = t; for (let k = 0; k < 3; k++) { nor[i * 4 + k] = max(-127, min(127, round(m.nor[i * 3 + k] * 127))); col[i * 4 + k] = m.col[i * 3 + k]; } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2)); g.setAttribute('color', new THREE.Float16BufferAttribute(col, 4)); g.setAttribute('aux', new THREE.Float16BufferAttribute(m.aux, 4)); g.setAttribute('teil', new THREE.BufferAttribute(nr, 1)); this.n = this.R.length; this.punkte = n; this.k = null;
  }
}
const SAETZE = new Map(), satz = a => { let s = SAETZE.get(a); if (!s) SAETZE.set(a, s = new Bausatz(a)); return s; };

// ---------- 4. Zustand -> Lage ----------
// was unter 35 % bei jedem Schlag stehen bleibt: Ausschlag der Naht nach innen
const bleib = f => (f < 0.35 ? 0.055 + 0.5 * (0.35 - f) : 0), delle = f => (f < 0.35 ? 0.25 + 0.35 * (0.35 - f) : f < 0.7 ? 0.05 + 0.1 * (0.7 - f) : 0), kippen = f => (f < 0.35 ? 0.105 + 0.12 * (0.35 - f) : 0);
// Rahmen eines Flügels: th Öffnung nach innen, fi Schieflage in der Flügelebene um die Angel auf Höhe yp, ab abgesackt, ein nach innen versetzt. Ursprung: Angel auf Höhe yp
const fluegel = (A, s, th, fi = 0, yp = 0, ab = 0, ein = 0) => ({ x: s * A.p, y: yp - ab, z: A.zd - ein, q: mal(qy(s < 0 ? th : -th), qz(fi)), yp, s });
function zeigFluegel(S, A, V, s, F, Z) { // alle Teile eines Flügels in seinem Rahmen. Z: { f, riss(q) 0..1 wie weit hängt eine gebrochene Bohle }
  const hx = s * A.p, dy = -F.yp, L = V.A, f = Z.f, zerf = f < 0.35, ang = f < 0.7;
  for (const q of S.B) if (q.s === s) {
    const ab = f < q.ab, x = q.x - hx, r = ab ? Z.riss(q) : 0; rahmen(L, q.voll, F, x, A.band[1] + dy, 0, zerf && !q.i ? qz(0.012 * s) : EINS, ab ? 0 : 1);
    rahmen(L, q.u, F, x, q.yu + dy, -0.03 * r * q.h3, mal(qx(-0.16 * r * q.h3), qz(0.22 * r * q.h1)), ab ? 1 : 0); // unten bleibt am unteren Band
    rahmen(L, q.o1, F, x + 0.03 * r * q.h1, q.yo + dy - 0.05 * r * q.h3, 0.01 * r, mal(qx(0.13 * r * (q.h2 + 0.25)), qz(r * (q.j === 1 || q.j === 3 ? 0.3 : 0.13) * (q.h1 < 0 ? -1 : 1) * (0.5 + q.h3))), ab ? 1 : 0); // oben hängt es schief am Nagel
  }
  for (const b of S.baender) if (b.s === s) {
    rahmen(L, b.i0, F, b.b === 2 && s < 0 && zerf ? 0.02 : 0, b.y + dy, b.z - A.zd, EINS); let q = EINS; const w = Z.bieg;
    if (s > 0 && b.b === 1 && ang) q = mal(qy(w * (zerf ? 0.95 : 0.62)), qz(w * 0.16)); else if (s < 0 && b.b === 1 && zerf) q = mal(qy(-w * 0.35), qz(-w * 1.12)); else if (s < 0 && b.b === 2 && zerf) q = mal(qy(-w * 0.5), qz(w * 0.12)); else if (s > 0 && b.b === 0 && f < 0.22) q = mal(qy(w * 0.4), qz(w * 0.5));
    rahmen(L, b.i1, F, b.x1 - hx, b.y + dy, b.z - A.zd, q);
  }
  for (const r of S.riegel) if (r.s === s) rahmen(L, r.i, F, -s * r.u, r.y + dy, -D / 2 - 0.03, zerf && s < 0 && r.b === 1 ? qz(-0.16 * Z.bieg) : EINS); for (const r of S.streben) if (r.s === s) rahmen(L, r.i, F, -s * r.u, r.y + dy - (zerf && s < 0 ? 0.2 * Z.bieg : 0), -D / 2 - 0.03, zerf && s < 0 ? qz(-0.5 * Z.bieg) : EINS);
  for (const w of S.wunden) if (w.q.s === s) rahmen(L, w.i, F, w.q.x - hx, w.y + dy, D / 2 + w.q.dz, EINS, f < w.ab && !(f < w.q.ab) ? 1 : 0);
}
// Gatter mit Delle d nach innen (Mitte am stärksten), dy hochgezogen. f: Zustand (krumme, gebrochene Stäbe)
function zeigGatter(S, A, V, G_, f, d, dy, w) {
  const L = V.A, z = G_.z, m = x => (1 - (2 * x / A.w) ** 2) ** 0.8 || 0, hoch = y => (y <= G_.yb ? misch(0.3, 1, klemm((y - 0.1) / (G_.yb - 0.1))) : y < G_.ya ? misch(1, 0.1, (y - G_.yb) / (G_.ya - G_.yb)) : 0.1 * klemm((A.h - y) / 0.5)), t = (x, y) => z - d * m(x) * hoch(y), n = G_.S.length, mi = (n - 1) / 2, zerf = f < 0.35;
  G_.S.forEach((s, i) => {
    const krumm = f < 0.7 ? (i === Math.floor(mi) - 1 ? 0.12 : i === Math.ceil(mi) + 1 ? -0.1 : 0) * w : 0, nah = zerf && abs(i - mi) < 0.8, xk = s.x + krumm, zk = t(s.x, G_.yb) - abs(krumm) * 0.7;
    stab(L, s.a, s.x, s.ya + dy, t(s.x, s.ya), s.x, A.h + dy, z); if (nah) { const u = i < mi ? -1 : 1; stab(L, s.c, s.x, 0.1 + dy, t(s.x, 0.1), s.x + u * 0.16 * w, G_.yb + dy - 0.05, zk - 0.1 * w); if (i === Math.floor(mi)) weg(L, s.b); else stab(L, s.b, s.x + 0.2 * w, G_.yb + dy + 0.12, zk - 0.02, s.x + 0.03 * w, s.ya + dy, t(s.x, s.ya)); } // die mittleren Stäbe sind durch: einer fehlt, einer baumelt
    else if (f < 0.7 && i === Math.ceil(mi)) { stab(L, s.c, s.x, 0.1 + dy - 0.17 * w, t(s.x, 0.1), s.x + 0.05 * w, G_.yb + dy - 0.17 * w, zk - 0.05 * w); stab(L, s.b, s.x - 0.04 * w, G_.yb + dy + 0.2 * w, zk - 0.03 * w, s.x, s.ya + dy + 0.2 * w, t(s.x, s.ya)); } // einer der mittleren ist durch, dazwischen klafft es hell
    else { const an = krumm ? 0.055 * w : 0, u = krumm > 0 ? 1 : -1; stab(L, s.c, s.x, 0.1 + dy, t(s.x, 0.1), xk + u * an, G_.yb + dy - an, zk + an); stab(L, s.b, xk - u * an * 0.6, G_.yb + dy + an, zk, s.x, s.ya + dy, t(s.x, s.ya)); } // krumme Stäbe sind angebrochen, der helle Bruch liegt offen
  });
  G_.Q.forEach((q, j) => { const zz = t(0, q.y) + 0.055, brk = q.y > 0.4 && q.y < 1.2 ? (zerf ? w : f < 0.7 && j % 2 ? 0.55 * w : 0) : 0, l = A.w / 2; stab(L, q.l, -l, q.y + dy, z + 0.055, -0.0, q.y + dy - brk * (0.1 + 0.05 * (j & 1)), zz - brk * 0.08); stab(L, q.r, l, q.y + dy, z + 0.055, 0.0, q.y + dy - brk * (0.16 - 0.06 * (j & 1)), zz - brk * 0.03); });
}
// Verrammelung: v = wie viel davon heil ist (1 … 0), auf = Aufbauzeit in Sekunden, d = Ausschlag der Naht, der sie mitnimmt
function zeigRiegel(S, A, V, v, zeit, d, rest = 1) {
  const L = V.A, R = S.V, F = A.boden, u = i => klemm((zeit - i * 0.16) / 0.3), fall = i => { const k = u(i); return 0.55 * (1 - k * k); }, g = i => (u(i) > 0 ? rest : 0); if (!(v > 0)) { for (const i of [R.ql, R.qr, ...R.fass, ...R.st.flatMap(q => [q.ganz, q.u, q.o, q.keil])]) weg(L, i); return; }
  const kn = v < 0.33 ? 1 : 0, y = 1.12 + fall(0), zq = R.zq, bz = zq - d * 0.8 - kn * 0.17, by = y - kn * 0.13; stab(L, R.ql, -R.L, y + kn * 0.03, zq, -kn * 0.03, by, bz, g(0)); stab(L, R.qr, R.L, y - kn * 0.02, zq, kn * 0.03, by - kn * 0.05, bz + kn * 0.03, g(0));
  R.st.forEach((q, i) => {
    const s = q.s, x = s * R.xs, zf = R.zs, zo = A.zd - D / 2 - 0.09 - d * 0.7, hin = i ? v < 0.33 : v < 0.66, h = fall(i + 1), an = g(i + 1);
    stab(L, q.ganz, x, F + 0.06 + h, zf, x * 0.94, R.ys + h, zo, hin ? 0 : an);
    if (!hin) { weg(L, q.u); weg(L, q.o); } else { const L0 = q.m; stab(L, q.u, x, F + 0.06, zf, x + s * 0.12, F + (i ? 0.16 : 0.3), zf + L0 * 0.96, an); stab(L, q.o, x * 0.94, R.ys - 0.03, zo - 0.03, x * 0.7, R.ys - (i ? 0.72 : 0.62), zo - 0.32, an); } // geknickt: der Fuß liegt, der Kopf hängt am Riegel
    setz(L, q.keil, x, F, zf - 0.11 - (hin ? 0.08 : 0), qy(hin ? 0.5 * s : 0), an);
    const um = i ? v < 0.33 : v < 0.66, xf = s * (A.r - R.rf - 0.05), zb = zf - 0.2 - R.rf, k = g(i + 3); if (!um) setz(L, R.fass[i], xf * 0.86, F + fall(i + 3), zb, qy(i * 1.3), k); else setz(L, R.fass[i], xf - s * 0.05, F + R.rf * 0.97, zb - (i ? 0.34 : 0.12), mal(qy(s * (i ? 1.9 : 0.75)), qx(PI / 2)), k); // umgeworfen, Steine kollern heraus
  });
}

// ---------- 5. Bruch ----------
// Endlage und Flug der losen Teile, fest aus b.id. Liefert je Teil { i, m, x, y, z, q (Endlage des Schwerpunkts), T, t0, um, rx, rz (Rutschweg) }
function planBruch(S, A, id, hoehe) {
  const E = [], hz = A.hinten, r = A.r, zu = (i, k) => hash2(id & 0xffff, i * 7 + k, 611); let nr = 0;
  const los = (i, dick, L, o = {}) => {
    const n = nr++, h = zu(n, 1), g = (n * 0.618 + zu(0, 9)) % 1, z0 = o.ab ?? A.zd, x0 = S.R[i][0], raus = z0 - hz + 0.35, ein = o.innen && A.n > 3, a = (h - 0.5) * (ein ? 0.8 : 2.4) + (zu(n, 2) > 0.5 ? PI : 0), lz = L / 2 * abs(cos(a)), lx = L / 2 * abs(sin(a));
    const weit = ein ? misch(1.3, 2.1, g) : max(misch(max(1.7, raus), max(3.9, raus + 2.3), g), raus - 0.08 + lz), z = z0 - weit, f = (z0 - hz) / weit, b = r - 0.22, k = ((n * 0.755 + zu(1, 9)) % 1), x = ein ? max(0.02, r - 0.17 - lx) * (k * 2 - 1) : klemm(misch((-b - x0 * (1 - f)) / f, (b - x0 * (1 - f)) / f, k), -1.9, 1.9), v = misch(5, 7, zu(n, 3)), T = klemm(weit / v, 0.34, 0.72), flach = zu(n, 4) > 0.5 ? 1 : -1; // die Flugbahn muss durch den hinteren Bogen passen, dahinter streut es breit
    const [hy, na, nb] = hoehe(x, z), l = hypot(x * 0.5, weit) || 1; E.push({ i, m: S.R[i][3], x, y: hy + dick / 2 + 0.012 * (n % 3), z, q: mal(mal(qx(nb), qz(na)), mal(qy(a), qx(flach * PI / 2 * -1))), T, t0: o.t0 ?? 0.02 + 0.05 * zu(n, 5), um: L < 0.62 && zu(n, 6) > 0.45 ? 1 : 0, rx: 0.3 * x * 0.5 / l, rz: -0.3 * weit / l, h: 0.05 + 0.08 * zu(n, 7), gi: (zu(n, 8) - 0.5) * 0.5 });
  };
  const n = A.n; for (const q of S.B) { const g = q.i < (n > 3 ? 3 : 2); if (!g) { los(q.u, D, q.l0, { t0: 0.01 + 0.03 * q.j, innen: q.j === (q.s > 0 ? 0 : 1) }); los(q.o1, D, q.top - q.l1, { t0: 0.015 + 0.035 * q.j, innen: q.j === 0 && q.s < 0 }); } else if (q.s > 0 && q.i) los(q.u, D, q.l0, { t0: 0.08 }); }
  for (const b of S.baender) if (b.s < 0 || b.b < 2) los(b.i1, 0.03, 0.3); for (const r of S.riegel) los(r.i, 0.075, r.l); for (const s of S.streben) los(s.i, 0.07, s.l);
  for (const g of S.gatter) { g.S.forEach((s, i) => { if (freierStab(g, i)) los(s.b, 0.082, s.ya - g.yb, { t0: 0.05 + 0.2 * g.nr, ab: g.z }); }); g.Q.forEach((q, j) => { if (q.y < g.ya + 0.02) los(j % 2 ? q.l : q.r, 0.07, A.w / 2, { t0: 0.04 + 0.2 * g.nr, ab: g.z }); }); } return E;
}
const freierStab = (g, i) => i > 0 && i < g.S.length - 1 && i % 2 === 0; // jeder zweite innere Gatterstab bricht oben und unten ab und fliegt
const pendel = (t, w, d) => exp(-t * d) * cos(t * w);
function zeigBruch(S, A, V, t) {
  const L = V.A, E = V.plan, n = A.n, raft = n > 3 ? 3 : 2, F0 = A.boden, dreht = V.rnd - 0.5; for (const w of S.wunden) weg(L, w.i);
  // links: der lose Flügel klappt um wie eine Zugbrücke und liegt im Durchgang
  { const k = klemm(t / 0.6) ** 1.75, nach = t > 0.6 ? 0.05 * exp(-(t - 0.6) * 9) * abs(sin((t - 0.6) * 15)) : 0, W = S.W, xc = -A.p + W * raft / n / 2, xe = n > 3 ? -0.3 : -0.16, ke = 1 - (1 - klemm(t / 0.75)) ** 2, F = { x: misch(xc, xe, ke), y: F0 + (D / 2 - 0.004) * k, z: A.zd - (n > 3 ? 0.55 : 0.95) * ke, q: mal(qy(-(0.05 + 0.17 * V.rnd) * k), qx(-(PI / 2 - nach) * k)) };
    for (const q of S.B) if (q.s < 0) { const inn = q.i < raft; if (inn) { const ganz = !q.i; rahmen(L, q.voll, F, q.x - xc, A.band[1], 0, EINS, ganz ? 1 : 0); rahmen(L, q.u, F, q.x - xc, q.yu, 0, qz(0.1 * q.h1), ganz ? 0 : 1); rahmen(L, q.o1, F, q.x - xc + 0.02, q.yo + 0.02, 0, qz(0.16 * q.h2), ganz ? 0 : 1); } else weg(L, q.voll); }
    for (const b of S.baender) if (b.s < 0) rahmen(L, b.i0, F, -A.p - xc, b.y, b.z - A.zd, qz(0.05 * (b.b - 1))); }
  // rechts: schlägt gegen die Wand, federt zurück und hängt schief an einer Angel
  { const auf = t < 0.14 ? misch(0.12, 1.54, sin(t / 0.14 * PI / 2)) : 1.33 + 0.21 * pendel(t - 0.14, 9.5, 3.6), fi = 0.13 * glatt(0.1, 0.34, t) + 0.05 * klemm((t - 0.3) / 0.08) * pendel(max(0, t - 0.3), 11, 4), F = fluegel(A, 1, auf, fi, A.band[2], 0.05 * glatt(0.12, 0.3, t)), hx = A.p, dy = -A.band[2];
    for (const q of S.B) if (q.s > 0) { const ganz = !q.i, da = q.i < raft; rahmen(L, q.voll, F, q.x - hx, A.band[1] + dy, 0, EINS, ganz ? 1 : 0); if (da) { rahmen(L, q.o1, F, q.x - hx, q.yo + dy, 0, qz(-0.1 * q.i), ganz ? 0 : 1); if (ganz) weg(L, q.u); } }
    for (const b of S.baender) if (b.s > 0) { rahmen(L, b.i0, F, 0, b.y + dy, b.z - A.zd, b.b ? EINS : qz(0.2)); if (b.b === 2) rahmen(L, b.i1, F, b.x1 - hx, b.y + dy, b.z - A.zd, mal(qy(0.7), qz(-0.5))); } }
  // Gatter: knickt in der Mitte ein, klappt zusammen, oben bleibt ein gezackter Rest. Das hintere trifft es einen Augenblick später
  for (const g of S.gatter) {
    const tt = max(0, t - g.nr * 0.2), k1 = klemm(tt / 0.15), k2 = klemm((tt - 0.12) / 0.56) ** 1.9, lu = g.yb, lo = g.ya - g.yb, sch = g.nr ? 0.2 : A.n > 3 ? 0.55 : 0.6, xj = 0.05 * (dreht > 0 ? 1 : -1), hy = g.nr ? V.hof - F0 : 0; let D1 = misch(0.1, 0.56, sin(k1 * PI / 2)); D1 = misch(D1, lu + sch, k2);
    const yj = misch(sqrt(max(0.02, lu * lu - min(0.56, 0.56 * k1) ** 2)), F0 + hy + 0.01, k2), ac = misch(-0.78 * sin(k1 * PI / 2), -PI / 2 - 0.02, k2), ab = misch(0.48 * sin(k1 * PI / 2), PI / 2 + 0.035, k2), nach = tt > 0.68 ? 0.09 * exp(-(tt - 0.68) * 9) * abs(sin((tt - 0.68) * 17)) : 0, C = { x: xj * k2, y: yj, z: g.z - D1, q: mal(qy(0.07 * k2 * (dreht > 0 ? 1 : -1)), qx(ac)) }, B = { x: xj * k2 * 1.6, y: yj + 0.062 * k2, z: g.z - D1 + 0.04 * k2, q: mal(qy(-0.09 * k2 * (dreht > 0 ? 1 : -1)), qx(ab - nach)) };
    const mi = (g.S.length - 1) / 2; g.S.forEach((s, i) => { const nah = abs(i - mi) < 0.8; setz(L, s.a, s.x, s.ya, g.z, i % 3 === 1 ? qx(-0.1 * k1) : EINS); if (!i || i === g.S.length - 1) { const u = i ? -1 : 1; stab(L, s.c, s.x, 0.1, g.z, s.x, lu, g.z - 0.05 * k1); setz(L, s.b, s.x, lu, g.z - 0.05 * k1, mal(qx(-0.05 * k1), qz(-0.03 * u * k1)), i ? 0 : 1); return; } rahmen(L, s.c, C, s.x * 0.94, 0.1 - lu, 0, nah ? qz((i < mi ? 0.3 : -0.25) * k1) : EINS); if (!freierStab(g, i)) rahmen(L, s.b, B, s.x * 0.94, 0, 0, nah ? qz((i < mi ? 0.22 : -0.34) * k1) : EINS); });
    const l = A.w / 2; g.Q.forEach((q, j) => { const oben = q.y > g.ya + 0.02; for (const [i, s] of [[q.l, -1], [q.r, 1]]) { if (oben) { const bau = q.y < g.ya + 0.42 && (s > 0) === (dreht > 0); setz(L, i, s * l, q.y, g.z + 0.055, qz(s * PI / 2 + (bau ? s * 0.42 * klemm(tt / 0.25) : 0))); } else if (i !== (j % 2 ? q.l : q.r)) { const inC = q.y < g.yb, W = inC ? C : B; rahmen(L, i, W, s * l * misch(0.99, 0.84, k1), q.y - lu, 0.055, qz(s * PI / 2 + s * 0.05 * ((j & 1) - 0.5))); } } });
  }
  // lose Bohlen, Bänder, Riegel: flacher Wurf auf feste Endlagen, kurzes Nachsetzen, auslaufendes Rutschen
  const A0 = V.A0; for (const e of E) {
    const o = e.i * 8, w = klemm((t - e.t0) / e.T), v = max(0, t - e.t0 - e.T), ru = 1 - (1 - klemm(v / 0.32)) ** 2; let q, x, y, z;
    if (w >= 1 || !A0) { q = v < 0.34 && A0 ? mal(qy(e.gi * (ru - 1)), e.q) : e.q; x = e.x - e.rx * (1 - ru); z = e.z - e.rz * (1 - ru); y = e.y + (v < 0.2 ? 4 * e.h * (v / 0.2) * (1 - v / 0.2) : 0); if (!A0) { x = e.x; z = e.z; y = e.y; } }
    else { const q0 = [A0[o + 3], A0[o + 4], A0[o + 5], A0[o + 6]], c = dreh(q0, 0, e.m, 0), x0 = A0[o] + c[0], y0 = A0[o + 1] + c[1], z0 = A0[o + 2] + c[2], s = w * e.T, vy = (e.y - y0 + 0.5 * G * e.T * e.T) / e.T; x = misch(x0, e.x - e.rx, w); z = misch(z0, e.z - e.rz, w); y = y0 + vy * s - 0.5 * G * s * s; q = zwischen(q0, mal(qy(-e.gi), e.q), w); if (e.um) q = mal(q, qx(-2 * PI * w)); }
    const c = dreh(q, 0, e.m, 0); setz(L, e.i, x - c[0], y - c[1], z - c[2], q);
  }
  setz(L, S.haufen, 0, F0, S.R[S.haufen][2] - 0.06, EINS, misch(max(0.55, V.hauf), 0.72, klemm(t / 0.4))); for (const s of S.streu) setz(L, s.i, 0, s.z < A.hinten ? V.hof : F0 + 0.004, s.z, EINS, glatt(s.z < A.hinten ? 0.4 : 0.2, s.z < A.hinten ? 0.75 : 0.5, t));
}

// ---------- 6. Modul ----------
const ZAHLEN = 20;
class Schar { // alle sichtbaren Tore einer Art: ein Netz
  constructor(root, art, mat) {
    this.S = satz(art); this.n = 0; const g = this.geo = new THREE.InstancedBufferGeometry(); for (const k in this.S.geo.attributes) g.setAttribute(k, this.S.geo.attributes[k]); g.instanceCount = 0; this.wachse(4);
    const e = this.mesh = new THREE.Mesh(g, mat); e.name = 'tor:' + art; e.frustumCulled = false; e.matrixAutoUpdate = false; e.castShadow = e.receiveShadow = true; root.add(e);
  }
  wachse(cap) { const d = new Float32Array(cap * ZAHLEN); if (this.d) d.set(this.d); this.d = d; this.cap = cap; const b = this.buf = new THREE.InstancedInterleavedBuffer(d, ZAHLEN, 1); b.setUsage(THREE.DynamicDrawUsage); for (const [k, s, o] of [['iR0', 4, 0], ['iR1', 4, 4], ['iR2', 4, 8], ['iTeam', 3, 12], ['iTor', 1, 15], ['iState', 4, 16]]) this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(b, s, o)); }
  fertig(immer) { const n = this.n; this.geo.instanceCount = n; this.mesh.visible = n > 0 || immer; if (!n) return; this.geo.setDrawRange(0, this.voll ? this.S.punkte : this.S.heil); const b = this.buf; b.clearUpdateRanges(); b.addUpdateRange(0, n * ZAHLEN); b.needsUpdate = true; }
}
// Bauwerksmaterial mit eigener Lage je Teil: erst Teil im Torraum, dann das Tor in der Welt
function material(tex) {
  const m = makeBuildMaterial({ rows: true, mask: false }), nr = attribute('teil', 'float'), z = attribute('iTor', 'float'), hol = k => textureLoad(tex, ivec2(nr.mul(3).add(k + 0.5).toInt(), z.add(0.5).toInt()));
  m.positionNode = Fn(() => {
    const g = vec4(positionGeometry, 1), n = normalGeometry, a = hol(0).toVar(), b = hol(1).toVar(), c = hol(2).toVar(), q = vec4(dot(a, g), dot(b, g), dot(c, g), 1).toVar(), v = vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)).toVar(), A = attribute('iR0', 'vec4'), B = attribute('iR1', 'vec4'), C = attribute('iR2', 'vec4');
    normalLocal.assign(normalize(vec3(dot(A.xyz, v), dot(B.xyz, v), dot(C.xyz, v)).add(vec3(0, 1e-5, 0)))); return vec3(dot(A, q), dot(B, q), dot(C, q));
  })(); return m;
}

export class Modul {
  constructor(c) {
    this.c = c; this.an = true; this.t = 0; this.bild = 0; this.V = new Map(); this.da = []; this.breite = max(...Object.keys(ARTEN).map(a => satz(a).n)) * 3; this.zeilen = 0; this.frei = []; this.tex = texture(this.platz(8)); this.mat = material(this.tex); this.M = {}; for (const a in ARTEN) this.M[a] = new Schar(c.root, a, this.mat);
    this.haken = (b, r, e, a, team, dmg) => this.melde(b, r, team, dmg); c.stage.buildings.torteil = this.haken; this.widder = new Map(); this.vorn = new Map(); this.stoesse = []; this.zuletzt = [];
  }
  platz(n) { const d = new Float32Array(this.breite * n * 4); if (this.daten) d.set(this.daten); this.daten = d; const t = new THREE.DataTexture(d, this.breite, n, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; for (let i = n - 1; i >= this.zeilen; i--) this.frei.push(i); this.zeilen = n; return t; }
  // die Bühne meldet jedes sichtbare Tor (einmal je beweglichem Teil)
  melde(b, r, team, dmg) { const S = this.an && ARTEN[b.t]; if (!S) return false; let V = this.V.get(b.id); if (!V || V.art !== b.t) V = this.neu(b); if (V.bild !== this.bild) { V.frisch = this.bild - V.bild > 45; V.bild = this.bild; V.b = b; V.r = r; V.team = team; V.dmg = dmg; this.da.push(V); } return true; }
  neu(b) {
    const S = satz(b.t), g = b.gate, f = rest(g), alt = this.V.get(b.id); if (alt) this.fort(alt); if (!this.frei.length) { const t = this.tex.value; this.tex.value = this.platz(this.zeilen * 2); t.dispose(); }
    const V = { id: b.id, b, art: b.t, S, A: new Float32Array(S.n * 8), zeile: this.frei.pop(), auf: g.open || 0, f, bl: bleib(f), dl: delle(f), ki: kippen(f), hauf: this.haufenZiel(f), bi: 1, risse: new Map(), br: g.br ? 1 : 0, t0: -1e9, th: -1e9, rg: g.rg || 0, rgM: 1, tr: -1e9, st: [], bild: -1, bis: 1e9, A0: null, A1: null, rnd: hash2(b.id, 77, 5), hof: 0 }; this.V.set(b.id, V); return V;
  }
  fort(V) { this.V.delete(V.id); this.frei.push(V.zeile); }
  haufenZiel(f) { return f < 0.35 ? 1.05 + 0.5 * (0.35 - f) : f < 0.7 ? 0.66 + 0.5 * (0.7 - f) : f < 0.95 ? 0.3 : 0; }
  welt(V, x, y, z) { const { b } = V, c = V.r ? V.r.c : cos(b.rot * PI / 2), s = V.r ? V.r.s : sin(b.rot * PI / 2); return [b.cx + x * c + z * s, b.y + y, b.cz - x * s + z * c]; }
  richt(V, x, z) { const c = V.r ? V.r.c : cos(V.b.rot * PI / 2), s = V.r ? V.r.s : sin(V.b.rot * PI / 2); return [x * c + z * s, z * c - x * s]; }

  // ---------- Ereignisse ----------
  event(e, w) {
    if (!this.an) return; if (e.k === 'tor') {
      const b = w.bld(e.b); if (!b || !ARTEN[b.t]) return; const V = this.V.get(b.id) || this.neu(b), T0 = this.t - klemm((this.c.game?.alpha || 0) * 0.1, 0, 0.1); this.stoesse.push({ x: b.cx, z: b.cz, r: max(b.w, b.d) / 2 + 1.6, t: w.t }); if (this.stoesse.length > 6) this.stoesse.shift();
      if (e.was === 'stoss') this.stoss(V, e, w, T0); else if (e.was === 'bruch') this.bruch(V, e, w, T0); else if (e.was === 'heil') this.heile(V); return;
    }
    if (e.k === 'baufall' && ARTEN[e.b.t]) { // das ganze Torhaus fällt: Flügel und Gatter gehen mit, Staub und Schutt decken sie zu. Den Stoß der Kamera macht der Einsturz
      const V = this.V.get(e.b.id); if (!V || !V.r || V.sturz) return; V.b = { ...V.b, ...e.b, gate: { ...V.b.gate, br: 1, open: 1 } }; V.sturz = this.t + 1.7; V.wach = this.t + 2; if (!V.br) { V.A0 = V.A.slice(); V.br = 1; V.t0 = this.t + 0.3; V.plan = null; } return;
    }
    // Der allgemeine Staub am Gerät und die Späne vor dem Turm gehören zum selben Schlag: hier fliegen sie schon am Flügel
    if (e.k === 'fx' && (e.id === 'dust' || e.id === 'chips') && this.stoesse.some(q => q.t === w.t && abs(q.x - e.x) < q.r && abs(q.z - e.z) < q.r)) return true;
  }
  stoss(V, e, w, T0) {
    const u = e.e && w.unit(e.e), d = UNITS[u?.u], ramme = !!d?.engine, k = ramme ? 1 : klemm(0.6 * sqrt((d?.bdmg || 30) / 75), 0.1, 0.4), f = e.f; // Knechte klopfen nur, erst der Widder lässt alles erzittern
    V.st = V.st.filter(s => T0 - s.t < 0.7); if (V.st.some(s => T0 - s.t < 0.2 && s.k > k)) return; const a = (0.05 + 0.22 * (1 - f)) * k * (V.rg > 0.01 ? 0.35 : 1); V.st.push({ t: T0, a, k }); V.wach = this.t + 1.2; if (u?.u === 'ram') { const R = this.widder.get(e.e); if (R) R.tor = V.id; }
    if (ramme) this.c.stage.shake(0.05 + 0.1 * (1 - f), e.x, e.z); const F = this.c.stage.fx, m = this.welt(V, 0, 1.2, V.S.A.zd); if (F?.sees(m[0], m[1], m[2], 3)) this.stossBild(F, V, f, k);
  }
  bruch(V, e, w, T0) { V.A0 = V.A.slice(); if (!V.A0.some(q => q)) V.A0 = null; V.br = 1; V.t0 = V.A0 ? T0 : -1e9; V.plan = null; V.wach = this.t + 3.5; const F = this.c.stage.fx, m = this.welt(V, 0, 1.2, V.S.A.zd); this.c.stage.shake(0.35, e.x, e.z); F?.later(0.7, () => this.c.stage.shake(0.1, e.x, e.z)); if (F?.sees(m[0], m[1], m[2], 6)) this.bruchBild(F, V); }
  heile(V) { V.A1 = V.A.slice(); V.th = this.t; V.br = 0; V.t0 = -1e9; V.st.length = 0; V.wach = this.t + 1.4; const F = this.c.stage.fx, A = V.S.A, m = this.welt(V, 0, 1, A.zd); if (F?.sees(m[0], m[1], m[2], 4)) for (let i = 0; i < 14; i++) F.later(0.05 * i, () => { const [x, y, z] = this.welt(V, FX.rs(A.r), FX.rr(0.1, 1.6), A.zd + FX.rs(0.2)); F.p(FX.T.dust, x, y, z, FX.rs(0.5), 0.3, FX.rs(0.5), 0.9, 0.12, 0.42, FX.C.dust, 0.3); if (i % 2) FX.bits(F, FX.T.chip, x, y, z, 2, 1.8, 0.08, [H.frisch, H.faser]); }); }

  // ---------- Effekte ----------
  stossBild(F, V, f, k) {
    const { A } = V.S, { T, C, rs, rr, pick } = FX, P0 = (x, y, z) => this.welt(V, x, y, z), n = round((3 + 8 * (1 - f)) * (k < 0.6 ? 0.2 : 1)), vorn = A.g[0] ?? A.zd;
    for (let i = 0; i < n * 2.6; i++) { const inn = i % 5 < 3, [x, y, z] = P0(rs(0.24), rr(0.8, 1.7), inn ? A.zd - 0.08 : vorn + 0.1), [vx, vz] = this.richt(V, rs(1.6), inn ? -rr(1.4, 4.2) : rr(0.9, 3.2)), s = rr(0.085, 0.17), o = F.p(T.chip, x, y, z, vx, inn ? rr(1, 2.6) : rr(2.2, 4.4), vz, rr(0.9, 1.7), s, s * 0.9, pick([H.frisch, H.frisch, H.faser]), 1); F.F[o + FX.SPIN] = rs(15); }
    for (let i = 0; i < n * 0.4; i++) { const inn = i % 5 < 3, [x, y, z] = P0(rs(0.2), rr(0.8, 1.4), inn ? A.zd - 0.1 : vorn + 0.12), [vx, vz] = this.richt(V, rs(1.2), inn ? -rr(1.5, 3.4) : rr(1.2, 2.6)); F.debris('beam', x, y, z, vx, rr(1.4, 2.8), vz, [rr(0.16, 0.32), 0.26, 0.34], [2.2, 2.2, 2.2], rr(2.2, 3.6)); }
    if (k < 0.6) return; for (let i = 0; i < 8; i++) { const [x, y, z] = P0(rs(0.35), rr(0.6, 1.3), vorn + 0.08), [vx, vz] = this.richt(V, rs(0.8), rr(0.3, 1.2)), o = F.p(T.dust, x, y, z, vx, rr(0, 0.4), vz, rr(0.5, 0.9), 0.1, rr(0.3, 0.46), C.dust, 0.3 * F.dry); F.F[o + FX.RISE] = 0.1; }
    F.later(0.1, () => F.run(0.6, (dt, q, r) => { // Staub rieselt aus dem Bogen
      for (r.a += dt * (15 + 19 * (1 - f)) * (1 - 0.6 * q); r.a > 1; r.a--) { const aussen = V.art === 'gate2' && FX.rnd() < 0.36, x0 = rs(A.r * 0.96), [x, y, z] = aussen ? P0(rs(1.15), 4.28 + rs(0.12), rr(1.5, 1.98)) : P0(x0, min(A.oben(x0), 2.6), rr(A.zd + 0.1, A.vorn + 0.06)), o = F.p(T.haze, x, y - 0.03, z, rs(0.1), -0.5, rs(0.1), rr(0.8, 1.5), 0.16, rr(0.5, 0.9), C.stoneS, 0.13 * F.dry); F.F[o + FX.RISE] = -rr(1.2, 2.2); if (FX.rnd() < 0.75) F.p(T.shard, x, y - 0.03, z, rs(0.3), -0.3, rs(0.3), 1.1, rr(0.025, 0.055), 0.02, pick(FX.ROCKS), 1); } }));
  }
  bruchBild(F, V) {
    const { A } = V.S, { T, C, rs, rr, pick } = FX, P0 = (x, y, z) => this.welt(V, x, y, z), hell = C.stone, r = A.r;
    // Staubstoß: durch die Durchfahrt in den Hof, tief am Boden, durchscheinend. Nach gut einer Sekunde ist der Bogen wieder frei
    const tief = A.zd - A.hinten; F.run(0.4, (dt, q, e) => { for (e.a += dt * (60 + 135 * r) * F.density * (1 - 0.6 * q); e.a > 1; e.a--) { const y0 = rr(0.08, 1.4), [x, y, z] = P0(rs(r * 0.7), y0, A.zd - 0.15 - tief * 0.95 * q * FX.rnd()), weit = rr(0.35, 1), [vx, vz] = this.richt(V, rs(0.9), -rr(5.5, 10.5) * weit), o = F.p(T.dust, x, y, z, vx, rr(-0.5, 0.5), vz, weit > 0.72 ? rr(1.2, 2.0) : rr(0.6, 1.0), 0.2, rr(0.5, 0.86), FX.rnd() < 0.6 ? hell : C.dust, rr(0.26, 0.42) * F.dry); F.F[o + FX.RISE] = 0.05; } });
    for (let i = 0; i < 16; i++) { const [x, y, z] = P0(rs(r * 0.8), rr(0.05, 0.9), (A.g[0] ?? A.zd) + 0.12), [vx, vz] = this.richt(V, rs(1.1), rr(1.2, 4)), o = F.p(T.dust, x, y, z, vx, rr(0, 0.5), vz, rr(0.7, 1.2), 0.16, rr(0.42, 0.7), C.dust, 0.34 * F.dry); F.F[o + FX.RISE] = 0.06; }
    for (let i = 0; i < 64; i++) { const inn = i % 5 < 3, [x, y, z] = P0(rs(r * 0.5), rr(0.4, 1.7), inn ? A.zd - 0.12 : (A.g[0] ?? A.zd) + 0.12), [vx, vz] = this.richt(V, rs(1.8), inn ? -rr(2.5, 7.5) : rr(1.5, 4.8)), s = rr(0.08, 0.17), o = F.p(T.chip, x, y, z, vx, rr(0.8, 4), vz, rr(1, 2), s, s * 0.9, pick([H.frisch, H.frisch, H.faser, H.eiche]), 1); F.F[o + FX.SPIN] = rs(16); }
    for (let i = 0; i < 9; i++) { const [x, y, z] = P0(rs(r * 0.5), rr(0.5, 1.5), A.zd + rs(0.1)), [vx, vz] = this.richt(V, rs(1.5), i < 6 ? -rr(2.5, 5.5) : rr(1.4, 3)); F.debris('beam', x, y, z, vx, rr(1, 3), vz, [rr(0.2, 0.42), 0.3, 0.4], i % 3 ? [2.2, 2.2, 2.2] : [1.2, 1.2, 1.2], rr(4, 6.5)); }
    for (let i = 0; i < 12; i++) { const [x, y, z] = P0(rs(0.3), rr(0.7, 1.5), A.zd), o = FX.spark(F, x, y, z, 3.4, C.spark, 0.03), [vx, vz] = this.richt(V, 0, -2); F.F[o + FX.VX] += vx; F.F[o + FX.VZ] += vz; }
    if (V.rg > 0.01) this.riegelFliegt(F, V); F.later(0.62, () => { for (let i = 0; i < 12; i++) { const [x, y, z] = P0(rs(r * 0.9), 0.06, A.zd - rr(0, 1.7)), [vx, vz] = this.richt(V, rs(1.4), -rr(0.2, 1.4)), o = F.p(T.dust, x, y, z, vx, 0.25, vz, rr(0.5, 0.85), 0.12, rr(0.34, 0.5), hell, 0.32 * F.dry); F.F[o + FX.RISE] = 0.05; } });
  }
  riegelStaub(V) { // Balken, Stützen und Fässer setzen nacheinander auf
    const F = this.c.stage.fx, { A } = V.S, R = V.S.V, { rs } = FX; if (!F) return; [[0, 1.1, R.zq], [-R.xs, 0.05, R.zs], [R.xs, 0.05, R.zs], [-A.r + 0.3, 0.05, R.zs - 0.35], [A.r - 0.3, 0.05, R.zs - 0.35]].forEach(([x, y, z], i) => F.later(0.3 + i * 0.16, () => { for (let k = 0; k < 5; k++) { const [X, Y, Z] = this.welt(V, x + rs(0.12), y, z + rs(0.12)), o = F.p(FX.T.dust, X, Y, Z, rs(0.7), 0.15, rs(0.7), 0.7, 0.08, 0.3, FX.C.dust, 0.32); F.F[o + FX.RISE] = 0.05; } }));
  }
  riegelFliegt(F, V) { const { A } = V.S, R = V.S.V, { rs, rr } = FX, P0 = (x, y, z) => this.welt(V, x, y, z), wirf = (x, y, z, l, d, v) => { const p = P0(x, y, z), [vx, vz] = this.richt(V, rs(1), -v); F.debris('beam', ...p, vx, rr(0.8, 2), vz, [l, d, d], [1.5, 1.45, 1.4], rr(5, 7)); }; for (const s of [-1, 1]) { wirf(s * R.L / 2, 1.1, R.zq, R.L, 1.05, rr(3, 4.5)); wirf(s * R.xs, 0.7, A.zd - 0.6, R.ls * 0.55, 0.95, rr(2.5, 4)); wirf(s * R.xs, 0.3, A.zd - 1, R.ls * 0.45, 0.95, rr(2, 3)); for (let i = 0; i < 5; i++) { const p = P0(s * (A.r - 0.3), 0.3, R.zs - 0.3), [vx, vz] = this.richt(V, rs(1.2), -rr(1, 3)); F.debris(i < 2 ? 'rock' : 'beam', ...p, vx, rr(1, 2.6), vz, i < 2 ? [0.1, 0.08, 0.1] : [0.42, 0.3, 0.7], i < 2 ? FX.ROCKS[0] : [1.5, 1.2, 0.95], rr(4, 6)); } } }

  // ---------- Ein Bild ----------
  update(dt, T, view, cam) {
    if (!this.an) { this.da.length = 0; return; } this.t += dt; for (const V of this.V.values()) if (V.sturz && this.t < V.sturz && V.bild !== this.bild) this.da.push(V); this.lenken(T, dt); const n = this.da.length; this.da.forEach((V, i) => { this.zuletzt[i] = V; }); this.zuletzt.length = n; for (const a in this.M) { this.M[a].n = 0; this.M[a].voll = false; } let neu = false;
    for (let i = 0; i < n; i++) { const V = this.da[i]; if (this.lage(V, dt)) { this.schreib(V); neu = true; } this.trage(V); } this.da.length = 0;
    for (const a in this.M) this.M[a].fertig(this.bild < 4); if (neu) this.tex.value.needsUpdate = true; this.bild++; void T; void view; void cam;
    if (this.bild % 90 === 0) for (const [id, V] of this.V) if (!this.c.world.bld(id) && this.t > (V.sturz || 0)) this.fort(V);
  }
  // Schlag: rasch hinein (0,06 s), der Widder drückt kurz nach, dann schwingt es mit 5 Hz aus. Nach außen hält der Anschlag
  schlag(V, was = 'a') { let d = 0; for (const s of V.st) { const t = this.t - s.t; if (t < 0 || t > 0.75) continue; let k = t < 0.06 ? sin(t / 0.06 * PI / 2) : t < 0.11 ? 1 : exp(-(t - 0.11) * 6.2) * cos((t - 0.11) * 31.4); if (k < 0) k *= 0.3; d += k * (was === 'a' ? s.a : s.k * (0.05 + s.a * 0.55) + (t < 0.4 ? 0.012 * sin(t * 95) * (1 - t / 0.4) : 0)); } return d; }
  lage(V, dt) { // Lage aller Teile neu rechnen, falls sich etwas bewegt. true = geändert
    const g = V.b.gate, f = rest(g), S = V.S, A = S.A, t = this.t, rg = g.rg || 0, erst = V.sig === undefined || V.frisch; V.frisch = false; // lange nicht im Bild gewesen: gleich der heutige Zustand, kein verspätetes Auf- und Zugehen
    if (g.br && !V.br) { V.br = 1; V.t0 = -1e9; V.A0 = null; } else if (!g.br && V.br) { if (erst) V.br = 0; else this.heile(V); } if (f > V.f + 0.02 && !g.br && !V.br && !erst && t - V.th > 1) { V.A1 = V.A.slice(); V.th = t; V.wach = t + 1.2; } V.f = f;
    if ((rg > 0) !== (V.rg > 0)) { V.wach = t + 2; if (rg > 0) { V.tr = erst ? -1e9 : t; V.rgM = erst ? 1 : rg; V.ta = -1e9; if (!erst) this.riegelStaub(V); } else if (!V.br) { const F = this.c.stage.fx; if (V.st.some(q => t - q.t < 0.25)) { if (F) this.riegelFliegt(F, V); } else { V.ta = t; V.rgA = V.rg / V.rgM; } } } // zerschlagen fliegt sie davon, abgebaut wird sie weggeräumt
    if (rg > V.rg) { V.rgM = max(V.rgM, rg); V.wach = max(V.wach || 0, t + 0.4); } V.rg = rg;
    const ziel = g.open || 0; if (V.auf !== ziel) { V.auf = erst ? ziel : V.auf < ziel ? min(ziel, V.auf + dt * 0.44) : max(ziel, V.auf - dt * 0.44); V.wach = max(V.wach || 0, t + 0.2); }
    const sig = V.br + ':' + f.toFixed(3) + ':' + rg.toFixed(2); if (sig !== V.sig) { V.sig = sig; V.wach = max(V.wach || 0, t + 0.7); } if (!erst && t > (V.wach || 0) + 0.05) return false;
    const k = erst ? 1 : 1 - exp(-dt * 15), z = V.br ? 0.1 : f; V.bl += (bleib(z) - V.bl) * k; V.dl += (delle(z) - V.dl) * k; V.ki += (kippen(z) - V.ki) * k; V.hauf += (this.haufenZiel(z) - V.hauf) * k; V.bi = f < 0.7 ? V.bi + (1 - V.bi) * k : f < 1 ? 0.2 : 0;
    if (V.br) this.gebrochen(V, t - V.t0); else this.stehend(V, f, rg, t, erst); return true;
  }
  stehend(V, f, rg, t, erst) {
    const { S, A: L } = V, A = S.A, auf = V.auf, zu = 1 - glatt(0.05, 0.86, auf), d = max(-0.02, this.schlag(V)) * zu, W = S.W, th = (1 - zu) * PI / 2 * 0.985, wk = (d + V.bl * zu) / W, ki = V.ki, Z = { f, bieg: V.bi, riss: q => { let r = V.risse.get(q.voll); if (r === undefined) V.risse.set(q.voll, r = erst ? -9 : t); return glatt(0, 0.22, t - r); } };
    if (f > 0.36) V.risse.clear(); zeigFluegel(S, A, V, -1, fluegel(A, -1, th + wk * 1.12, -ki, A.band[0], 0.1 * klemm(ki / 0.105), 0.05 * klemm(ki / 0.105)), Z); zeigFluegel(S, A, V, 1, fluegel(A, 1, th + wk * 0.92), Z);
    const hoch = glatt(0, 0.76, auf) * A.hub; for (const G_ of S.gatter) { const vorn = !G_.nr; zeigGatter(S, A, V, G_, vorn ? f : 1, (vorn ? V.dl + this.schlag(V, 'g') : 0) * (1 - klemm(hoch * 2)), vorn ? hoch : max(hoch, rg > 0 ? A.hub * klemm((t - V.tr) / 0.9) : 0), V.bi); }
    const ab = rg > 0 ? 0 : klemm((t - (V.ta ?? -1e9)) / 0.45); zeigRiegel(S, A, V, rg > 0 ? klemm(rg / V.rgM) : ab < 1 ? V.rgA : 0, rg > 0 ? t - V.tr : 9, max(0, d), 1 - ab); this.licht(V, f < 0.35 || rg > 0); setz(L, S.haufen, 0, A.boden, S.R[S.haufen][2], EINS, V.hauf); for (const s of S.streu) weg(L, s.i);
    if (t - V.th < 1 && V.A1) this.einholen(V, klemm((t - V.th) / 0.85));
  }
  licht(V, an) { const S = V.S, R = S.R[S.fackel]; V.licht = an; setz(V.A, S.fackel, R[0], R[1], R[2], EINS, an ? 1 : 0); }
  // Reparatur: jedes Teil findet nacheinander an seinen Platz zurück. Halbe Bohlen reisen mit und werden erst am Ziel wieder ganz
  einholen(V, u) {
    const L = V.A, B = V.A1, S = V.S, n = S.n; for (let i = 0; i < n; i++) { const o = i * 8, s0 = B[o + 7], s1 = L[o + 7]; if (s0 < 0.01 && s1 < 0.01) continue; const k = glatt(0, 1, (u - 0.28 * hash2(i, 3, 9)) / 0.72); if (k >= 1) continue; if (s0 < 0.01) { L[o + 7] = k > 0.94 ? s1 : 0; continue; } const q = zwischen([B[o + 3], B[o + 4], B[o + 5], B[o + 6]], [L[o + 3], L[o + 4], L[o + 5], L[o + 6]], k), h = 0.35 * sin(k * PI) * min(1, hypot(L[o] - B[o], L[o + 2] - B[o + 2])); setz(L, i, misch(B[o], L[o], k), misch(B[o + 1], L[o + 1], k) + h, misch(B[o + 2], L[o + 2], k), q, s1 < 0.01 ? (i >= S.haufen && k > 0.5 ? s0 * 2 * (1 - k) : s0) : misch(s0, s1, k)); }
  }
  gebrochen(V, t) {
    const { S, A: L } = V, A = S.A; if (!V.plan) { const H0 = this.c.heightAt, hier = (x, z) => { if (z > A.hinten - 0.1) return A.boden; const p = this.welt(V, x, 0, z); return klemm(H0(p[0], p[2]) - V.b.y, -1.2, 1.2) + 0.01; }; V.hof = hier(0, A.hinten - 0.9); V.plan = planBruch(S, A, V.id, (x, z) => { const h = hier(x, z); if (z > A.hinten - 0.5) return [h, 0, 0]; return [h, Math.atan2(hier(x + 0.4, z) - hier(x - 0.4, z), 0.8), -Math.atan2(hier(x, z + 0.4) - hier(x, z - 0.4), 0.8)]; }); }
    if (!V.A0) t = 1e3; else if (t > 3) V.A0 = null; zeigBruch(S, A, V, max(0, t)); zeigRiegel(S, A, V, 0); this.licht(V, true); if (V.sturz) this.nachunten(V);
    if (V.A0 && t < 0.75) { const A0 = V.A0, los = V.lose ||= new Set(V.plan.map(e => e.i)), hin = S.gatter[1], von = hin ? hin.S[0].c : 1e9; for (let i = 0; i < S.n; i++) { if (los.has(i)) continue; const o = i * 8, spaet = i >= von && i < S.heilTeile, k = spaet ? klemm((t - 0.18) / 0.5) ** 2 : klemm(t / 0.08); if (k >= 1 || A0[o + 7] < 0.01 || L[o + 7] < 0.01) continue; const q = zwischen([A0[o + 3], A0[o + 4], A0[o + 5], A0[o + 6]], [L[o + 3], L[o + 4], L[o + 5], L[o + 6]], k); setz(L, i, misch(A0[o], L[o], k), misch(A0[o + 1], L[o + 1], k), misch(A0[o + 2], L[o + 2], k), q, L[o + 7]); } }
  }
  nachunten(V) { const L = V.A, d = max(0, this.t - V.sturz + 1.3), h = 0.5 * G * d * d; for (let i = 0; i < V.S.n; i++) { const o = i * 8 + 1; if (L[o] > 0.12) L[o] = max(-1.5, L[o] - h); } } // was noch hängt, verliert mit dem Mauerwerk den Halt und verschwindet im Schutt
  schreib(V) { // Lagen als Matrixzeilen in die Textur
    const L = V.A, n = V.S.n, d = this.daten; for (let i = 0, a = 0, o = V.zeile * this.breite * 4; i < n; i++, a += 8, o += 12) { const s = L[a + 7]; if (s < 0.001) { for (let k = 0; k < 12; k++) d[o + k] = 0; continue; } const x = L[a + 3], y = L[a + 4], z = L[a + 5], w = L[a + 6]; d[o] = (1 - 2 * (y * y + z * z)) * s; d[o + 1] = 2 * (x * y - w * z) * s; d[o + 2] = 2 * (x * z + w * y) * s; d[o + 3] = L[a]; d[o + 4] = 2 * (x * y + w * z) * s; d[o + 5] = (1 - 2 * (x * x + z * z)) * s; d[o + 6] = 2 * (y * z - w * x) * s; d[o + 7] = L[a + 1]; d[o + 8] = 2 * (x * z - w * y) * s; d[o + 9] = 2 * (y * z + w * x) * s; d[o + 10] = (1 - 2 * (x * x + y * y)) * s; d[o + 11] = L[a + 2]; }
  }
  trage(V) { // sichtbares Tor in den Instanzpuffer
    const M = this.M[V.art]; if (M.n >= M.cap) M.wachse(M.cap * 2); const o = M.n++ * ZAHLEN, d = M.d, { b, r } = V, N = b.hp < b.mhp * 0.9 && this.c.stage.buildings.neigung ? this.c.stage.buildings.neigung(b, r) : null; if (N && N.elements) { const e = N.elements; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) d[o + i * 4 + j] = e[j * 4 + i]; } else { d[o] = r.c; d[o + 1] = 0; d[o + 2] = r.s; d[o + 3] = b.cx; d[o + 4] = 0; d[o + 5] = 1; d[o + 6] = 0; d[o + 7] = b.y; d[o + 8] = -r.s; d[o + 9] = 0; d[o + 10] = r.c; d[o + 11] = b.cz; }
    d[o + 12] = V.team[0]; d[o + 13] = V.team[1]; d[o + 14] = V.team[2]; d[o + 15] = V.zeile; d[o + 16] = 1; d[o + 17] = V.dmg * 0.5; d[o + 18] = 0; d[o + 19] = r.rnd; if (V.f < 1 || V.br || V.rg > 0 || this.t - V.th < 1.2) M.voll = true;
  }
  sicht(an) { this.an = an; if (an) return; for (const a in this.M) this.M[a].mesh.visible = false; for (const id of this.widder.keys()) this.c.stage.siege?.steuer?.delete(id); }
  dispose() { const B = this.c.stage.buildings; if (B && B.torteil === this.haken) B.torteil = null; for (const id of this.widder.keys()) this.c.stage.siege?.steuer?.delete(id); for (const a in this.M) this.M[a].geo.dispose(); this.mat.dispose(); this.tex.value.dispose(); this.V.clear(); }

  // ---------- Widder ----------
  // Wo trifft der Kopf? { nx, nz Richtung vom Ziel zum Widder, ab Weg von seiner Mitte bis zur Trefferstelle, quer seitlicher Versatz zur Tormitte, nah 0..1 wie weit er schon herangerückt ist, d Rest bis zum Standplatz, V Tor }
  trefferstelle(u, x, z, R) {
    const w = this.c.world, b = w.bld(u.o?.k === 'bld' ? u.o.id : R.tor), A = b && ARTEN[b.t]; if (A) {
      R.tor = b.id; const c = cos(b.rot * PI / 2), s = sin(b.rot * PI / 2), dx = x - b.cx, dz = z - b.cz, lx = dx * c - dz * s, lz = dx * s + dz * c, d = lz - (b.rot & 1 ? b.w : b.d) / 2 - 0.5, V = this.V.get(b.id); if (lz < 0 || abs(lx) > 1.7 || d > 2.4) return null;
      const H = this.vorn.get(b.id), h = H !== u.id && w.unit(H) && this.widder.get(H); if (h && h.tor === b.id && this.bild - h.bild < 3) return null; this.vorn.set(b.id, u.id); R.bild = this.bild; // nur einer passt in den Bogen, der zweite bleibt dahinter
      return { nx: s, nz: c, qx: c, qz: -s, ab: lz - (A.g.length ? A.g[0] + 0.085 - (V?.dl || 0) : D / 2 + 0.03 - (V?.bl || 0)) + ((V?.f ?? 1) < 0.35 ? 0.16 : 0), steht: lz - d - (A.g.length ? A.g[0] + 0.085 : D / 2 + 0.03), quer: lx, d, nah: d >= 0 ? 1 - klemm(d / 2.4) : 1 - klemm(-d / 1.6), V, offen: !!b.gate?.br };
    }
    const X = x + sin(u.yaw) * 0.95, Z = z + cos(u.yaw) * 0.95, i = w.inside(X, Z, 1) ? w.idx(X, Z) : -1; if (i < 0 || !w.wk[i] || w.friend(w.wown[i], u.pl)) return null; const tx = i % w.N, tz = (i / w.N) | 0, ex = x - klemm(x, tx, tx + 1), ez = z - klemm(z, tz, tz + 1), q = abs(ex) > abs(ez) ? abs(ex) : abs(ez); if (q > 0.8 || q < 0.1) return null; // Ringmauer: Kopf bis zur Verblendung, das Dach bleibt davor
    let nx = abs(ex) > abs(ez) ? Math.sign(ex) : 0, nz = nx ? 0 : Math.sign(ez); const W = this.c.stage.walls; if (W?.davor) [, , nx, nz] = W.davor(tx, tz, tx + nx, tz + nz, 0, [0, 0, 0, 0]); /* geschwungene Mauer: im Bild steht er schräg zum Raster (mauer-wuchs.js) */ return { nx, nz, qx: nz, qz: -nx, ab: q + 0.08, steht: q + 0.08, quer: 0, d: 0, nah: 1, V: null, offen: false };
  }
  // Rückt ihn vor die Mitte der Durchfahrt, bis der Kopf den Flügel erreicht, und führt den Balken: ausholen nach u.cd, Treffer genau im Tick u.sh, nachdrücken, zurückprallen. Sonst pendelt er frei aus
  lenken(T, dt) {
    const S = this.c.stage.siege, w = this.c.world; if (!S?.steuer) return; const al = klemm(T - w.t); if (this.bild % 15 === 0) { this.rammen = w.units.filter(u => u.u === 'ram'); for (const id of this.widder.keys()) if (!w.unit(id)) { this.widder.delete(id); S.steuer.delete(id); } }
    for (const u of this.rammen || []) {
      let R = this.widder.get(u.id); if (!R) this.widder.set(u.id, R = { k: 0, s: 0, v: 0, st: { x: 0, y: 0, z: 0, nick: 0, roll: 0, s: 0 } }); const x = misch(u.ox, u.x, al), z = misch(u.oz, u.z, al), e = u.sh === undefined ? 99 : (T - u.sh) / 10, cd = max(0, (u.cd || 0) - al) / 10, im = u.o && u.o.k !== 'move' || e < 3, Z = im ? this.trefferstelle(u, x, z, R) : null, st = R.st; let q = null, ruck = 0;
      if (Z) { R.nx = Z.nx; R.nz = Z.nz; R.qx = Z.qx; R.qz = Z.qz; R.quer = Z.quer; R.vor = 1.49 - Z.steht; } R.k += max(-dt * 1.6, min(dt * 1.6, (Z ? Z.nah : 0) - R.k));
      if (Z && !Z.offen && Z.d < 1.7 && Z.d > -0.6) {
        const S0 = Z.ab + R.vor * R.k - 0.94; // Balkenweg, bei dem der Kopf anliegt
        if (Z.d < 0.4 && e < 5) { if (e < 0.11) q = S0 + (Z.V ? max(0, this.schlag(Z.V, 'g')) : 0.03); else q = S0 - (0.4 * (1 - exp(-(e - 0.11) * 6)) + 0.24 * glatt(0.45, 1.3, e)) * (cd < 0.42 ? sin(cd / 0.42 * PI / 2) : 1); ruck = e < 0.8 ? 0.07 * exp(-e * 7) * sin(min(e * 28, PI)) : 0; }
        else { const an = max(0, Z.d) / (UNITS.ram?.spd || 0.95); q = an < 0.42 ? S0 - (S0 + 0.5) * sin(an / 0.42 * PI / 2) : -0.5 * glatt(1.7, 0.7, Z.d); }
        q = klemm(q, -0.8, 0.78);
      }
      if (q !== null) { if (dt > 0) R.v = klemm((q - R.s) / dt, -5, 5); R.s = q; } else if (dt > 0) { R.v += (-9 * R.s - 1.5 * R.v) * dt; R.s = klemm(R.s + R.v * dt, -0.8, 0.8); }
      if (q === null && R.k < 0.002 && abs(R.s) + abs(R.v) < 0.02) { S.steuer.delete(u.id); continue; } const v = R.vor * R.k + ruck, n = -R.quer * R.k; st.x = R.nx * v + R.qx * n; st.z = R.nz * v + R.qz * n; st.roll = -R.vor * R.k; st.s = R.s; S.steuer.set(u.id, st);
    }
  }
  figuren() { const M = this.c.stage.mem, S = this.c.stage.siege; if (!this.an || !S?.steuer) return; for (const [id, R] of this.widder) { const m = S.steuer.has(id) && M.get(id); if (m) { m.x += R.st.x; m.z += R.st.z; } } } // Ring und Lebensbalken wandern mit
  quellen(E) { // Fackelschein in der Durchfahrt: nachts verrät er jedes Loch
    if (!this.an || U.night.value < 0.12) return; for (const V of this.zuletzt) if (V.licht && !V.sturz) { const [x, y, z] = this.welt(V, ...V.S.fackelOrt); E.push({ id: 71e6 + V.id, kind: 'torch', x, y, z, s: 0.3 }); }
  }
}
