// Das gewachsene Dorf im Bild: stellt auf, was js/core/dorfplan.js plant. Neues wächst langsam aus dem Boden, was weichen muss, sinkt zusammen.
// Gezeichnet wird mit den Instanzgruppen der Bauten, meist mit denselben Formen, die dort schon stehen: Liegt an einem Haus im Bild schon ein Holzstoß, kostet dieser hier keinen eigenen Zeichenaufruf.
import * as THREE from '../../lib/three.webgpu.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { U } from './atmos.js';
import { backe, pack } from './backen.js';
import { WUCHS, DING } from '../data/dorfwuchs.js';
import { plane, weicht } from '../core/dorfplan.js';
import { netz } from '../core/pfadbild.js';
import { hash2 } from '../core/rng.js';

const { min, max, sin, cos, hypot, PI } = Math, WEISS = [1, 1, 1], _s = new THREE.Sphere();
const HOLZ = { c: P.woodGrey, lay: LAY.TIMBER }, ERDE = lin('#5b4a35'), SPAN = lin('#b39a6e'), SPANALT = lin('#8d7a58'), STEIN = lin('#9a9284'), STEINALT = lin('#7d776c');

// ---------- Eigene Formen: was es im Beiwerk der Bauten nicht gibt ----------
const huegel = (m, x, z, r, h, c, lay, nu = 9) => m.blob(x, -0.012, z, r, { half: true, sq: h / r, nu, nv: 2, noise: 0.24, c, lay });
// Beet mit Flechtrand: zwei Reihen Kraut und Lauch, im Winter nackte Erde mit ein paar Strünken
function beet(m, voll) {
  for (const z of [-0.29, 0.29]) m.box(0, -0.03, z, 1.36, 0.12, 0.035, { c: P.woodGrey, lay: LAY.WICKER }); for (const x of [-0.68, 0.68]) { m.box(x, -0.03, 0, 0.035, 0.12, 0.58, { c: P.woodGrey, lay: LAY.WICKER }); for (const z of [-0.29, 0.29]) m.cyl(x, -0.03, z, 0.024, 0.02, 0.21, 5, HOLZ); }
  m.box(0, -0.03, 0, 1.33, 0.075, 0.55, { c: ERDE, lay: LAY.SOIL });
  for (const [r, z] of [-0.14, 0.13].entries()) for (let i = 0; i < 7; i++) {
    const x = -0.57 + i * 0.19 + (m.rnd() - 0.5) * 0.05, q = z + (m.rnd() - 0.5) * 0.04; if (!voll) { if (i % 3 === r) m.cyl(x, 0.03, q, 0.016, 0.012, 0.09, 4, { c: lin('#7d7a4c'), lay: LAY.LEAF }); continue; } if (m.rnd() < 0.08) continue; // Lücke in der Reihe
    if (r) m.blob(x, 0.09, q, 0.094 + 0.02 * m.rnd(), { c: i % 2 ? lin('#7d9650') : lin('#91a764'), lay: LAY.LEAF, nu: 7, nv: 4, noise: 0.3, sq: 0.74 }); else for (let k = 0; k < 5; k++) { const a = k * 1.26 + m.rnd(), h = 0.2 + 0.1 * m.rnd(); m.beam(x, 0.03, q, x + cos(a) * 0.085, h, q + sin(a) * 0.075, 0.014, { c: k % 2 ? lin('#6d8f46') : lin('#83a257'), lay: LAY.LEAF, open: true, tw: 0.034 }); }
  }
}
// Späne unter dem Hackklotz und Splitt vom Stein: ein flacher, ausgefranster Fleck mit losen Stücken darauf
function spaene(m) { huegel(m, 0, 0, 0.36, 0.055, SPANALT, LAY.STRAW, 11); huegel(m, 0.13, -0.07, 0.22, 0.095, SPAN, LAY.STRAW); huegel(m, -0.2, 0.13, 0.17, 0.05, SPAN, LAY.STRAW); for (let i = 0; i < 15; i++) { const a = i * 2.4 + m.rnd(), r = 0.1 + 0.34 * m.rnd(), l = 0.035 + 0.04 * m.rnd(), b = m.rnd() * 6, x = cos(a) * r, z = sin(a) * r * 0.85, y = 0.02 + max(0, 0.06 - r * 0.14); m.beam(x - cos(b) * l, y, z - sin(b) * l, x + cos(b) * l, y + 0.022 * m.rnd(), z + sin(b) * l, 0.014, { c: i % 3 ? SPAN : lin('#cdb588'), lay: LAY.PLANKS, open: true, tw: 0.03 }); } }
function splitt(m) { huegel(m, 0, 0, 0.36, 0.04, STEINALT, LAY.SOIL, 11); huegel(m, -0.08, 0.05, 0.22, 0.08, STEINALT, LAY.SOIL); for (let i = 0; i < 17; i++) { const a = i * 2.4 + m.rnd(), q = m.rnd(), r = 0.06 + 0.36 * q, g = 0.028 + 0.045 * m.rnd() * (1.2 - q); m.blob(cos(a) * r, max(0.01, 0.07 - r * 0.16), sin(a) * r * 0.85, g, { c: i % 3 ? STEIN : STEINALT, lay: LAY.PLAIN, nu: 5, nv: 3, flat: true, noise: 0.35, sq: 0.75 }); } }
const EIGEN = { beet: m => beet(m, true), beetkahl: m => beet(m, false), spaene, splitt };
function form(name) {
  let f; if (EIGEN[name]) { const m = new Mesher(); m.groundAO = false; m.seed = 23; EIGEN[name](m); f = pack(m); } else f = backe(['ding', name, 0]).form; const at = {}; [['position', 3], ['normal', 4], ['uv', 2], ['color', 4], ['aux', 4]].forEach(([k, n], i) => { at[k] = new THREE.BufferAttribute(f.felder[i], n, k === 'normal'); }); return { at, index: new THREE.BufferAttribute(f.index, 1), tris: f.tris, stufen: f.stufen };
}
const ERDIG = { beet: 105, beetkahl: 105, misthaufen: 80, spaene: 75, splitt: 75 }; // so weit ist das Gras darunter weg, Tiefe im Pfadkanal des Bodens
const FORMEN = new Map(); // einmal je Seite

// Wo gerade gebaut werden soll: Dort macht das Dorf schon Platz, solange die Vorschau darüber steht. Funktion (x, z) → wahr, oder null
function vorschau(game, w) {
  const m = game?.mode; if (!m) return null; if (m.k === 'build' && m.x !== undefined) { const [W, D] = w.dims(m.b, m.rot || 0); return (x, z) => x >= m.x && z >= m.z && x < m.x + W && z < m.z + D; }
  if (m.k === 'wall' && m.list?.length) { const S = new Set(m.list.map(([x, z]) => z * w.N + x)); return (x, z) => S.has(z * w.N + x); } return null;
}

export class Dorfwuchs {
  constructor(w, { heightAt, land }) { this.w = w; this.h = heightAt; this.land = land; this.L = new Map(); this.stand = new Map(); this.gelegt = new Map(); this.dinge = new Map(); this.leger = null; this.an = true; this.n = this.ms = this.k = 0; this.uhr = null; this.G = new Set(); for (const k in DING) if (!FORMEN.has(k)) FORMEN.set(k, form(k)); }
  // Wo etwas steht, entscheidet die Rechnung (tickWuchs). Hier wird nur nachgelesen, je Bild höchstens eine Burg. Beim Laden steht das Dorf schon da
  plane(ziel) {
    const w = this.w, runde = (w.t / WUCHS.bild) | 0; for (const p of w.pl) { const v = `${runde} ${p.bver} ${p.keep}`, k = this.stand.get(p.id) !== v && w.bld(p.keep); if (!k || hypot(k.cx - ziel.x, k.cz - ziel.z) > 130) continue; const erst = !this.stand.has(p.id); this.stand.set(p.id, v); this.nimm(p.id, plane(w, p.id), erst); return; }
    this.wege(ziel);
  }
  // Wege von den Türen für das Bild des Bodens: neu gelegt, wenn sich an den Bauten oder den Dingen etwas ändert, je Bild ein halbes Häppchen
  wege(ziel) {
    const w = this.w, land = this.land; if (!land) return; land.netz ||= new Map(); if (!this.leger) for (const p of w.pl) { const k = w.bld(p.keep), v = `${p.bver} ${this.dinge.get(p.id)}`; if (!k || this.gelegt.get(p.id) === v || hypot(k.cx - ziel.x, k.cz - ziel.z) > 130) continue; const K = new Set(); for (const q of this.L.values()) if (q.pl === p.id && !q.weg) for (const i of q.K) K.add(i); this.leger = { p, v, it: netz(w, p.id, K) }; break; }
    const A = this.leger; if (!A) return; const erst = !this.gelegt.has(A.p.id), t0 = performance.now(); let r; do r = A.it.next(); while (!r.done && (erst || performance.now() - t0 < 0.4)); if (r.done) { land.netz.set(A.p.id, r.value); this.gelegt.set(A.p.id, A.v); this.leger = null; if (erst) { land._pt = 5; land.sofort = true; } }
  }
  nimm(pl, D, erst) {
    const L = this.L, da = new Set();
    for (const q of D) {
      const id = `${pl} ${q.key} ${q.name} ${q.x.toFixed(1)} ${q.z.toFixed(1)}`, alt = L.get(id); da.add(id); if (alt) { alt.weg = false; alt.K = q.K; continue; } const e = DING[q.name], c = cos(q.ry), s = sin(q.ry); let y = 99; for (const a of [-0.8, 0.8]) for (const b of [-0.8, 0.8]) y = min(y, this.h(q.x + a * e.b * c + b * e.t * s, q.z - a * e.b * s + b * e.t * c));
      L.set(id, { ...q, pl, y, c, s, r: hypot(e.b, e.h) + 1, k: erst ? 1 : 0, rnd: hash2(q.x * 10 | 0, q.z * 10 | 0, 3), weg: false });
    }
    for (const [id, q] of L) if (q.pl === pl && !da.has(id)) q.weg = true; let n = 0; for (const q of D) n = (n * 31 + (q.x * 8 | 0) * 97 + (q.z * 8 | 0)) | 0; this.dinge.set(pl, n);
    if (this.land) { const E = this.land.erde = new Map(); for (const q of L.values()) if (!q.weg && ERDIG[q.name]) for (const f of [-0.6, 0, 0.6]) { const i = this.w.idx(q.x + f * DING[q.name].b * q.c, q.z - f * DING[q.name].b * q.s); E.set(i, max(E.get(i) || 0, ERDIG[q.name])); } if (erst) this.land._pt = 5; } // gleich beim nächsten Nachsehen
  }
  // Nach den Bauten aufrufen: füllt deren Gruppen auf. zeit = Bühnenuhr, blick = rig.view
  draw(zeit, view, blick, frustum, game) {
    const t0 = performance.now(), dt = min(0.1, max(0, zeit - (this.uhr ?? zeit))), erst = this.uhr === null, w = this.w, G = this.G; this.uhr = zeit; this.n = 0; if (!this.an) return; this.plane(blick);
    const nah = blick.dist < WUCHS.fern, nacht = U.night.value > 0.5, R = vorschau(game, w); this.k = erst ? +nah : max(0, min(1, this.k + (nah ? dt : -dt) * 3)); G.clear();
    for (const [id, q] of this.L) {
      const fort = q.weg || weicht(w, q, R) || (nacht && q.name === 'waescheleine'); q.k = fort ? max(0, q.k - dt * 2.5) : min(1, q.k + dt * 0.6); if (q.k <= 0) { if (q.weg) this.L.delete(id); continue; }
      if (!this.k || this.n >= WUCHS.imBild) continue; _s.center.set(q.x, q.y + 0.3, q.z); _s.radius = q.r; if (!frustum.intersectsSphere(_s)) continue; // mit Rand, damit am Bildrand kein Schatten springt
      const D = DING[q.name], b = view.byKey.get('ding:' + q.name + 0), g = b?.n && !D.eigen ? b : view.group('wuchs:' + q.name, FORMEN.get(q.name), false, { cast: !!D.fest }), k = q.k * q.k * (3 - 2 * q.k) * this.k, s = 0.7 + 0.3 * k; g.put(q.x, q.y, q.z, q.c, q.s, WEISS, 1, 0, q.rnd, s, max(0.02, k / s)); this.n++;
    }
    this.ms = performance.now() - t0;
  }
  dispose() { this.L.clear(); this.stand.clear(); }
}
