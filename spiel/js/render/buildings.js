// Alle Gebaeude der Welt: je Modell, Variante und beweglichem Teil eine Instanzgruppe, alle mit demselben Shader.
// Jedes Bild werden nur die sichtbaren Bauten (samt ihrem Schattenwurf) eingetragen. Dazu Baugerueste, Feldfruechte, Warenstapel und die Dauerquellen fuer Rauch und Feuer.
import * as THREE from '../../lib/three.webgpu.js';
import { sowWheat } from './harvest.js';
import { mitBild, werkstuecke, unterwegs, draussen } from './werkstueck.js';
import { dienstvorrat } from './werkstueck-dienste.js';
import { beetplatz, krautstand, kornstueck, schur } from './werkstueck-hof.js';
import { pflanzen } from './feldbild.js';
import { streifen } from '../sim/reife.js';
import { gewerkVon } from '../sim/gewerk.js';
import { sichtbestand, umschichten } from './lagergriff.js';
import { stapel, fuehren, buchen, umstapeln } from './lagerplatz.js';
import { Mesher, lin } from './kit.js';
import { constructionProgress } from '../sim/construction.js';
import { TPS } from '../data/balance.js';
import { VERZUG, baustand } from './construction-bild.js';
const FEIND = 11; // so nah lässt der Feind keine Zeit zum Zuschauen (wie bei den Mauern)
const HINEIN = 1.8, DRAN = 6, RAEUMEN = 1.6; // Sekunden, bis Gerüst und Böcke eines fertigen Baus weggeräumt sind
import { prepareCrew } from './construction-crew.js';
import { amWerk, baut, besetzt, fuhren, leitern, nochOben, sicher, trupp, vorarbeit } from './construction-gewerke.js';
import { Baumesher, ordne, RANG } from './baurang.js';
import { makeBuildMaterial } from './material.js';
import { LAY } from './kit.js';
import { P } from './palette.js';
import { U } from './atmos.js';
import { MODELS, CROPS, ITEMS } from './models/index.js';
import { FeldSicht } from './feld-sicht.js';
import { DUENN, pack, bauart, schluessel, backe, teileVon, formAuftrag } from './backen.js';
import { TURMFORM, handschrift, formenVon, kleidVon, formVon, plattform, standplatz } from '../data/turmformen.js';
import { FUSS } from './models/burg.js';
import { BLD, WALLS, WALL_BY_K } from '../data/buildings.js';
import { BUILD_SLOPE } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { GOODS, FOODS, LUX, ARMS } from '../data/goods.js';
import { SPOTS } from '../data/spots/index.js';
import { TEAM } from '../data/teams.js';
import { RNG, hash2 } from '../core/rng.js';
import { ANIM, ERSATZ } from '../data/kinds.js';
import { roofOf, blaze } from './fx.js';
import { burningBridge } from './bridge-fire.js';
import { kernVon, kernAuftraege } from './models/kern.js';
import { cutHeight, deckFade } from './torblick.js';
import { bellAge, bellPose } from './chapel-bell.js';
import { HouseDoors } from './house-doors.js';
import { hatWendeltreppe, treppenAchse, TREPPEN_KAMPF } from '../data/treppe.js';
import { wendeltreppeData } from './models/wendeltreppe.js';
import { kurbelwinkel } from './figures/arbeit-griff.js';

// Bei einfachen Diensten gibt es keine Werkstückkette. Nur die Person
// am richtigen Gerät treibt es an, auch beim Laden mitten in der Drehung.
export function geraeteweg(w, b, anim, zeit, r) {
  const ziel = b.on === 0 ? 0 : antrieb(w, b, anim, zeit);
  if (!r) return ziel;
  // Bei Alarm, Feierabend oder Stilllegung stoppt die Arbeit auch mitten
  // im Hub. Das Fass hängt weiterhin am Seil, der Spieß läuft kurz aus.
  const dt = zeit - r.antriebT;
  r.antriebT = zeit;
  if (!(dt >= 0 && dt < 6)) return ziel;
  let d = ziel - r.work;
  if (anim === 'kurbeln') d = Math.atan2(Math.sin(d), Math.cos(d));
  const weg = dt * (anim === 'kurbeln' ? 0.6 : 0.04);
  return Math.abs(d) <= weg ? ziel : r.work + Math.sign(d) * weg;
}

function antrieb(w, b, anim, zeit) {
  for (const id of b.ws || []) {
    const u = w.unit(id);
    if (!u || u.inb !== b.id || u.inside || u.anim !== anim || u.carry) continue;
    const t = Math.max(0, zeit - u.at);
    if (anim === 'kurbeln') return -kurbelwinkel(t / 14);
    if (anim === 'seilziehen') return 0.62 * (1 - Math.cos(t * Math.PI / 56));
    // Der Knecht prüft das Schild auf Spiel. Mit einem vollen
    // Umlauf würde ihm das Gegengewicht durch den Bauch schlagen.
    if (b.t === 'tourney') return 0.10 * Math.sin(t * Math.PI / 12);
    return t / TPS;
  }
  return 0;
}
import { Herde, gatter } from './nachlauf.js';
import { MASSE } from './figures/uebergang.js';
import { CLIPS } from './figures/clips.js';

const JAHR = ['warm', 'warm', 'herbst', 'winter'];
const { sin, cos, min, max, floor, ceil, PI, abs, hypot, atan2 } = Math, EMPTY_MAP = new Map();
const WIRKT = { mill: ['dreschen'], smith: ['schleifen'], armourer: ['schleifen'] }; // Staub und Funken aus dem Regiebuch, siehe werkstatt()
export const STRIDE = 20;                  // iR0 iR1 iR2 (Matrixzeilen), Herrschaftsfarbe rgb + frei, Zustand (Bau, Schaden, Glut, Zufall)
const siteHeight = (height, progress) => max(0.012, progress) * (height + 0.5);
const MASK_H = 20;                         // Bezugshoehe der Bauaussparung im Material
const GEIST = 0.09;

// ---------- Gebackenes auspacken (gerechnet wird in backen.js) ----------
const NAMEN = [['position', 3], ['normal', 4], ['uv', 2], ['color', 4], ['aux', 4]];
class Form {
  constructor(f) { this.f = f; this.tris = f.tris; this.stufen = f.stufen; this.at = {}; NAMEN.forEach(([k, w], i) => { this.at[k] = new THREE.BufferAttribute(f.felder[i], w, k === 'normal'); }); this.index = new THREE.BufferAttribute(f.index, 1);
    if (f.felder[5]) { const b = new THREE.InterleavedBuffer(f.felder[5], RANG); ['rangA', 'rangB', 'rangC'].forEach((k, i) => { this.at[k] = new THREE.InterleavedBufferAttribute(b, 4, i * 4); }); } // Rohbau (baurang.js)
  }
  // Rohfassung mit drei Ecken je Dreieck in der Reihenfolge des Baukastens: fuer Treffer, Brand und Einsturz, erst auf Nachfrage
  get geo() {
    if (this.g) return this.g; const f = this.f, R = f.roh, n = R.length, g = this.g = new THREE.BufferGeometry(); NAMEN.forEach(([k, w], i) => { const d = f.felder[i], r = new d.constructor(n * w); for (let j = 0; j < n; j++) { const o = R[j] * w; for (let c = 0; c < w; c++) r[j * w + c] = d[o + c]; } g.setAttribute(k, new THREE.BufferAttribute(r, w, k === 'normal')); });
    g.userData = { rad: f.rad, h: f.h, y0: f.y0, tris: f.tris }; return g;
  }
}
const siteForm = mesh => new Form(pack(mesh));
const mitGeo = (q, form) => Object.defineProperty(Object.assign(q, { form }), 'geo', { get: () => form.geo });

const NOOP = () => {};
const WARE_KEYS = Object.create(null);

class Group {
  constructor(view, name, form, mat, opts = {}) {
    this.n = 0; this.cap = 0; this.d = null; this._prev = null; this._prevN = -1; this._range = { start: 0, count: 0 }; const g = this.geo = new THREE.InstancedBufferGeometry(); for (const k in form.at) g.setAttribute(k, form.at[k]); g.setIndex(form.index); this.stufen = form.stufen; this.tris = form.tris; this.grow(opts.cap || 8);
    const e = this.mesh = new THREE.Mesh(g, mat); e.name = name; e.frustumCulled = false; e.matrixAutoUpdate = false;
    this.canCast = opts.cast !== false && form.stufen[0] > 0;
    this.cut = !!opts.cut;
    const slot = mat?.userData?._slot;
    e.renderOrder = !this.cut && (slot === 'A' || slot === 'E') ? -2 : 0;
    e.castShadow = this.canCast;
    this._onBeforeShadow = this.canCast ? (R, o, c, licht) => {
      const p = (licht.right - licht.left) / (R.getRenderTarget()?.width || 2048);
      let k = DUENN.length; while (k-- && DUENN[k] > p);
      const count = k < 0 ? Infinity : this.stufen[k];
      // r188 skips zero instances but still submits a draw for zero indices.
      if (count === 0) g.instanceCount = 0;
      else g.setDrawRange(0, count);
    } : NOOP;
    this._onAfterShadow = this.canCast ? () => { g.instanceCount = this.n; g.setDrawRange(0, Infinity); } : NOOP;
    e.onBeforeShadow = this._onBeforeShadow;
    e.onAfterShadow = this._onAfterShadow;
    e.receiveShadow = true; e.visible = false; view.root.add(e); view.groups.push(this);
  }
  grow(cap) {
    const d = new Float32Array(cap * STRIDE); if (this.d) d.set(this.d); this.d = d; this.cap = cap; this._prev = new Float32Array(d.length); this._prevN = -1; const b = this.buf = new THREE.InstancedInterleavedBuffer(d, STRIDE, 1); b.setUsage(THREE.DynamicDrawUsage); b.updateRanges = [this._range]; b.clearUpdateRanges = NOOP;
    for (const [n, s, o] of [['iR0', 4, 0], ['iR1', 4, 4], ['iR2', 4, 8], ['iTeam', 3, 12], ['iState', 4, 16]]) this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(b, s, o));
  }
  slot() { if (this.n >= this.cap) this.grow(this.cap * 2); return this.n++ * STRIDE; }
  // stehend: Drehung nur um y, sy = Hoehenmass
  put(x, y, z, c, s, t, prog, dmg, rnd, sc = 1, sy = 1) { const o = this.slot(), d = this.d; d[o] = c * sc; d[o + 1] = 0; d[o + 2] = s * sc; d[o + 3] = x; d[o + 4] = 0; d[o + 5] = sc * sy; d[o + 6] = 0; d[o + 7] = y; d[o + 8] = -s * sc; d[o + 9] = 0; d[o + 10] = c * sc; d[o + 11] = z; d[o + 12] = t[0]; d[o + 13] = t[1]; d[o + 14] = t[2]; d[o + 16] = prog; d[o + 17] = dmg; d[o + 18] = 0; d[o + 19] = rnd; }
  putM(e, t, prog, dmg, rnd) { const o = this.slot(), d = this.d; d[o] = e[0]; d[o + 1] = e[4]; d[o + 2] = e[8]; d[o + 3] = e[12]; d[o + 4] = e[1]; d[o + 5] = e[5]; d[o + 6] = e[9]; d[o + 7] = e[13]; d[o + 8] = e[2]; d[o + 9] = e[6]; d[o + 10] = e[10]; d[o + 11] = e[14]; d[o + 12] = t[0]; d[o + 13] = t[1]; d[o + 14] = t[2]; d[o + 16] = prog; d[o + 17] = dmg; d[o + 18] = 0; d[o + 19] = rnd; }
  block(rows) { const n = rows.length / STRIDE; while (this.n + n > this.cap) this.grow(this.cap * 2); this.d.set(rows, this.n * STRIDE); this.n += n; }
  flush() {
    const g = this.geo, e = this.mesh, n = this.n; g.instanceCount = n; e.visible = n > 0;
    if (n) {
      const len = n * STRIDE, d = this.d, p = this._prev;
      let same = this._prevN === n;
      if (same) for (let i = 0; i < len; i++) if (d[i] !== p[i]) { same = false; break; }
      if (!same) {
        p.set(d.subarray(0, len)); this._prevN = n;
        this._range.start = 0; this._range.count = len;
        this.buf.needsUpdate = true;
      }
    }
  }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); }
}

// A later build can lower the shared edge of an already levelled plot.
function needsFoundation(w, b) {
  if (b.t !== 'house' && b.t !== 'granary' && b.t !== 'smith') return false;
  if (!w.h || b.w !== 4 || b.d !== 4) return false;
  const stride = w.N + 1, start = b.z * stride + b.x, limit = b.y - 0.025;
  for (let i = 0; i <= 4; i++) {
    const row = start + i * stride;
    if (w.h[row] < limit || w.h[row + 4] < limit || w.h[start + i] < limit || w.h[start + 4 * stride + i] < limit) return true;
  }
  return false;
}

// Local height starts at the foot so the material only darkens the lower stones.
const FOUNDATION_DEPTH = BUILD_SLOPE + 0.05;
function foundationForm() {
  const m = new Mesher();
  // Keep the cap just below the 0.01 levelling tolerance to avoid flicker.
  m.box(0, 0, 0, 3.99, FOUNDATION_DEPTH - 0.012, 3.99, { c: P.rubble, lay: LAY.RUBBLE, taper: 0.025, topO: { c: P.base, lay: LAY.COBBLE } });
  return new Form(pack(m));
}

// Winziges Netz mit Rang, damit die Grafikkarte das Baumaterial schon beim Laden übersetzt
function probe() { const m = new Baumesher(); m.box(0, 0, 0, 1, 1, 1, { lay: LAY.PLAIN }); m.rang = ordne(m, { geruest: false }).rang; return pack(m); }

function seedForm() {
  const m = new Mesher();
  m.groundAO = false;
  m.scale(1.6, 1, 1);
  m.blob(0, 0, 0, 0.012, { c: lin('#e3bf68'), nu: 4, nv: 2, noise: 0 });
  return new Form(pack(m));
}

const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _sp = new THREE.Sphere(), _m = new THREE.Matrix4(), _r = new THREE.Matrix4(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), NEUTRAL = [0.42, 0.36, 0.27], BANDIT = [0.07, 0.05, 0.045], WHITE = [1, 1, 1];
const RGB = TEAM.map(t => new THREE.Color(t.hex).toArray());
const FAHNE = TEAM.map(t => new THREE.Color(t.fahne).toArray()), fahnenRGB = (w, pl) => (pl < 0 || !w.pl[pl] ? teamRGB(w, pl) : FAHNE[w.pl[pl].color % FAHNE.length]);
export const teamRGB = (w, pl) => (pl === -2 ? BANDIT : pl < 0 || !w.pl[pl] ? NEUTRAL : RGB[w.pl[pl].color % RGB.length]);

// Modelle sind weltunabhaengig und werden nur einmal je Seite gebaut
const CACHE = new Map();
function ablegen(a, key, q) {
  let r; if (a[0] !== 'haus' && a[0] !== 'form') r = new Form(q.form); else { const f = new Form(q.form), P = teileVon(a); r = mitGeo({ key, jahr: q.jahr, anchors: q.anchors, rad: q.form.rad, h: q.form.h, parts: q.teile.map(t => { const p = P[t.i]; return mitGeo({ p, at: q.anchors[p.anchor || p.name] }, new Form(t.form)); }) }, f); }
  if (a[0] === 'form') { r.turm = a[2]; for (const e of r.parts) if (e.p.when === 'dach') { r.h = max(r.h, e.at[0].y + e.form.f.h); r.rad = max(r.rad, e.form.f.rad); } } // turm: Schluessel aus TURMFORM, das Dach zaehlt zur Hoehe
  CACHE.set(key, r); return r;
}
const hole = a => { const k = schluessel(a); return CACHE.get(k) || ablegen(a, k, backe(a)); };
const rohbauAuftrag = (view, b, bw) => { const F = formVon(b); return ['bau', view.auftrag(b, bw), F ? (b.top ?? F.top) / F.top : 1]; };
const model = (type, v = 0, lvl = 0, bw) => hole(['haus', type, v, lvl, bw]);
const dingForm = (name, form) => hole(['ding', name, form]), wareForm = id => hole(['ware', id]);
function fruchtGruppe(view, id, s, v, weit) {
  // Abgeerntete Stangen und Rebstöcke sind bereits klein, Apfelbäume behalten ihre Krone.
  const fern = s || id === 'apple' ? CROPS[id].fern : null, art = weit && fern ? fern : id;
  return view.group('frucht:' + art + s + v, () => {
    const nah = hole(['frucht', id, s, v]);
    if (!fern) return nah;
    const auftrag = ['frucht', fern, s, v];
    if (!weit) { vorbestellen([auftrag]); return nah; }
    // Gröbere Facetten sind breiter. Beim Schatten nicht mehr davon zeichnen
    // als im feinen Modell, besonders bei der kleinen Schattenkarte.
    const f = hole(auftrag);
    return { at: f.at, index: f.index, tris: f.tris, stufen: f.stufen.map((n, i) => min(n, nah.stufen[i])) };
  }, false, { cap: 64, mat: view.matE });
}

// Die drei Varianten wechseln versetzt, beim Heranzoomen jeweils sechs Kacheln
// später. Alle Gärten teilen die Wahl und damit einen Aufruf je Stufe und Variante.
const FERN_AB = [84, 88, 92];
function feldFerne(view) {
  if (view.feldBild === view.frame) return view.feldZoom;
  view.feldBild = view.frame;
  // Die vierte Zeile der Perspektivmatrix mal Sichtmatrix liefert die Blickrichtung.
  // Bodenhöhe am mittleren Wechselpunkt als Näherung für die Höhe des Blickziels.
  const p = _pv.elements, a = view.auge, mitte = FERN_AB[1];
  if (view.blick.closed || -p[7] < 0.4) return view.feldZoom = 0;
  const y = view.world.hAt?.(a.x + p[3] * mitte, a.z + p[11] * mitte) ?? 0;
  const d = (a.y - y) / -p[7];
  let stufe = view.feldZoom || 0;
  while (stufe < FERN_AB.length && d >= FERN_AB[stufe]) stufe++;
  while (stufe && d < FERN_AB[stufe - 1] - 6) stufe--;
  return view.feldZoom = stufe;
}

// Der Werker backt nebenher, was bald gebraucht werden koennte. Ohne ihn (Node, alter Browser, Fehler) entsteht alles beim ersten Gebrauch auf dem Hauptfaden
let werker, bestellt = new Set();
function vorbestellen(L) {
  if (typeof Worker === 'undefined' || werker === null) return;
  L = L.filter(a => { const k = schluessel(a); if (CACHE.has(k) || bestellt.has(k)) return false; bestellt.add(k); return true; }); if (!L.length) return;
  try {
    if (!werker) { werker = new Worker(new URL('./backen.js', import.meta.url), { type: 'module' }); werker.onerror = () => { werker = null; }; werker.onmessage = ({ data: { a, q } }) => { const k = schluessel(a); if (q && !CACHE.has(k)) ablegen(a, k, q); }; }
    werker.postMessage(L);
  } catch { werker = null; }
}
const GEDULD = 8000; // ms, so lange darf der Werker für ein Baunetz brauchen, die erste Fuhre kommt selten früher
const vorziehen = k => { if (werker && !CACHE.has(k)) werker.postMessage({ zuerst: k }); };
// Derselbe Turm ein paar Hände höher oder niedriger (b.top): eigenes Netz mit echten Maßen, damit auch der Einsturz aus der Belagerung richtig zerlegt. Dach, Aufsatz und Brüstungsfelder behalten ihr Maß und rücken nur mit
function gestreckt(q, s) {
  if (abs(s - 1) < 0.004) return q; const key = q.key + '^' + s.toFixed(3); let e = CACHE.get(key); if (e) return e; const f = q.form.f, P = f.felder[0].slice(), N = f.felder[1].slice(), hoch = a => ({ ...a, y: a.y * s }); for (let i = 1; i < P.length; i += 3) P[i] *= s;
  for (let i = 0; i < N.length; i += 4) { const x = N[i], y = N[i + 1] / s, z = N[i + 2], l = 127 / (hypot(x, y, z) || 1); N[i] = x * l; N[i + 1] = y * l; N[i + 2] = z * l; } const F = new Form({ ...f, felder: [P, N, ...f.felder.slice(2)], h: f.h * s, y0: f.y0 * s }); for (const k of ['uv', 'color', 'aux']) F.at[k] = q.form.at[k]; F.index = q.form.index; // alles außer Lage und Normale teilt er sich mit dem Grundnetz
  const anchors = {}; for (const k in q.anchors) anchors[k] = q.anchors[k].map(hoch); e = mitGeo({ ...q, key, plain: undefined, dach: undefined, tuecher: undefined /* js/render/heraldik.js merkt sich hier seine Tücher */, teil: q.teil || q.key, anchors, h: q.h + f.h * (s - 1), parts: q.parts.map(p => mitGeo({ ...p, at: p.at.map(hoch) }, p.form)) }, F); CACHE.set(key, e); return e;
}
// Bauschatten einer Form: Körper samt Dach und geschlossener Brüstung in einem Netz
const FORMTEIL = new Set(['dach', 'feld', 'stutzen']);
function schatten(q) {
  const L = [[q.geo, null]]; for (const e of q.parts) if (e.p.when !== 'stutzen' && FORMTEIL.has(e.p.when)) for (const a of e.at) L.push([e.geo, a]); const g = new THREE.BufferGeometry(), n = L.reduce((s, [G]) => s + G.attributes.position.count, 0);
  for (const k in q.geo.attributes) { const A = q.geo.attributes[k], S = A.itemSize, out = new A.array.constructor(n * S); let o = 0; for (const [G, a] of L) { const B = G.attributes[k].array; out.set(B, o); if (a && (k === 'position' || k === 'normal')) { const c = cos(a.ry || 0), s = sin(a.ry || 0), p = k === 'position'; for (let i = o; i < o + B.length; i += S) { const x = out[i], z = out[i + 2]; out[i] = x * c + z * s + (p ? a.x : 0); out[i + 2] = -x * s + z * c + (p ? a.z : 0); if (p) out[i + 1] += a.y; } } o += B.length; } g.setAttribute(k, new A.constructor(out, S, A.normalized)); } g.computeBoundingSphere(); return g;
}
export const modelInfo = (type, v, lvl, bw) => model(type, v, lvl, bw);

// Spät am Abend geht ein Fenster nach dem anderen aus und vor Sonnenaufgang wieder an: 1 = dunkel. Jedes Haus hat seine Zeit (Zufall r), der Bäcker geht früh zu Bett und steht um drei wieder auf
const ZEIT = { bakery: [20.8, 2.9], inn: [23.8, 5.2], house: [21.9, 4.5] }, WACH = new Set(['guard', 'heal', 'priest']); // Wachstube, Heilerin und Kirche haben immer Licht
function dunkel(b, r, h) {
  const d = BLD[b.t], Z = ZEIT[b.t] || (d.w && d.cat !== 'castle' && d.cat !== 'mil' && !WACH.has(d.job?.k) ? ZEIT.house : null); if (!Z) return 0; const s = b.t === 'house' ? 1.9 : 0.8, von = Z[0] + r * s, auf = Z[1] + (r * 7.3 % 1) * s * 0.5, t = (h - von + 24) % 24, n = (auf - von + 24) % 24;
  return t < n ? min(1, t * 6, (n - t) * 6) : 0;
}

// Nur die eigene Burg. Null bedeutet ein vergebenes Bett, erst hinter der Tür
// zählt der Bewohner. Auch wer ohne festes Bett Unterschlupf findet, ist drin.
function heimkehr(view) {
  const { world: w, me, daheim, schank } = view;
  const neu = view.wohnwelt !== w || view.wohnpartei !== me || w.t < view.wohntakt;
  if (!neu && view.wohntakt === w.t) return false;
  view.wohnwelt = w; view.wohnpartei = me; view.wohntakt = w.t;
  daheim.clear(); schank.clear();
  if (me >= 0 && w.units) for (const u of w.units) {
    if (u.pl !== me || u.u !== 'civ' || u.rm || u.leave || u.hp <= 0) continue;
    if (u.heim && !daheim.has(u.heim)) daheim.set(u.heim, 0);
    if (u.inside) daheim.set(u.inside, (daheim.get(u.inside) || 0) + 1);
    // Nur der laufende Schritt zählt, keine Reservierung auf dem Weg dorthin.
    // musse.js markiert am Tisch die Tätigkeit mit Ort, Sitz und 'schank'.
    const s = u.inb && u.q?.[0];
    if (s && s[0] === 'do' && s[6] === 'schank') {
      const tisch = s[4] - u.inb * 16;
      if (tisch === 0 || tisch === 1) schank.set(u.inb, (schank.get(u.inb) || 0) | 1 << (4 * tisch + s[5]));
    }
  }
  return neu;
}

// Der Wirt ist auch beim Fegen beschäftigt. Es gilt dieselbe Biergrenze
// wie für die Einkehr in musse.js. Beim Nachholen bleiben die Gäste sitzen.
function gaststube(view, b, r) {
  const w = view.world, u = b.ws?.length && w.unit(b.ws[0]);
  const dienst = b.on !== 0 && !(b.burn > 0) && u && u.job === b.id && u.pl === b.pl && u.hp > 0 && !u.rm && !u.leave && !u.inside && !(u.pauseT > w.t);
  r.plaetze = view.schank.get(b.id) || 0;
  const gaeste = r.plaetze || view.daheim.get(b.id);
  r.zapft = !!(dienst && b.ale > 0.1 && (u.inb === b.id || gaeste));
  if (!r.zapft) return dienst && u.inb === b.id ? 0.16 : 0;
  return 0.72 + 0.15 * min(1, b.ale / BLD.inn.job.keep) + (gaeste ? 0.13 : 0);
}

// Der Herd braucht einen Augenblick, bis er zieht. Spielzeit statt Bildzahl,
// auch außerhalb der Kamera. Beim Laden steht das Licht sofort richtig.
function stube(r, ziel, zeit, neu) {
  const dt = zeit - r.stubenzeit;
  r.stubenzeit = zeit;
  if (neu || r.waerme === undefined || dt < 0 || dt > 20) r.waerme = ziel;
  else if (r.waerme < ziel) r.waerme = min(ziel, r.waerme + dt * (0.055 + 0.025 * r.rnd));
  else r.waerme = max(ziel, r.waerme - dt * (0.025 + 0.012 * r.rnd));
}

const STORES = { stock: Object.keys(GOODS).filter(g => GOODS[g].s === 'stock'), food: FOODS, lux: LUX, arms: ARMS.filter(g => g !== 'horse') };

// Unter jedem Kessel dieselbe Regel: Solange jemand bei der Arbeit ist, auch auf dem Weg zum Lager und beim Mittag, brennt es wenigstens klein weiter (GLIMMT). Nach Feierabend sinkt es langsam zusammen. r.heat folgt der Glut weich, hinauf schnell, hinunter in rund einer halben Minute
const KESSEL = new Set(['chandler', 'brewery', 'pitchery', 'healer', 'dairy', 'bath']), GLIMMT = 0.5, imDienst = (w, b) => b.on !== 0 && (b.ws || []).some(id => { const u = w.unit(id); return !!u && !(u.pauseT > w.t && (u.pause === 'schlaf' || u.pause === 'schenke')); });
export const kesselglut = (w, b, T) => (b.burn > 0 ? 0 : max(imDienst(w, b) ? GLIMMT : 0, min(1, max(0, 1 - (T - (b.act ?? -1e6) - 60) / 240)))); // 1: Das Feuer brennt, 0: kalt
export class BuildingView {
  constructor(scene, world, opts = {}) {
    this.scene = scene; this.world = world; this.opts = opts; this.root = new THREE.Group(); this.root.name = 'Gebaeude'; this.root.matrixAutoUpdate = false; scene.add(this.root); this.groups = []; this.byKey = new Map(); this.rec = new Map(); this.time = 0; this.rate = 1; this.emit = []; this.alloc = new Map(); this.allocT = -99; this.fahnen = new Set(); this.besetzt = new Map(); this.streit = new Map(); this.blick = { auf: new Set(), nah: false, plan: 0, mein: () => false, zeigt: 0, seit: 0 }; this.auge = new THREE.Vector3(); this.uhr = 0; /* läuft auch in der Pause */ this.vis = []; this.herde = new Herde(); this.stats = { shown: 0, draws: 0, tris: 0 };
    this.houseDoors = new HouseDoors(); this.feldsicht = new FeldSicht(this);
    this.daheim = new Map(); this.schank = new Map();
    this.treppeBesetzt = new Map(); this.treppeStreit = new Map(); this.matSchachtMap = new Map(); this.treppenFormen = new Map();
    const wet = this._wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0;
    const mk = (slot, opts) => [false, true].map(w => { const m = makeBuildMaterial({ ...opts, wetter: w }); m.userData._slot = slot; return m; });
    this._mats = {
      A: mk('A', { rows: true, mask: false, finster: true, stuben: true }),
      B: mk('B', { rows: true, height: MASK_H, finster: true }),
      C: mk('C', { rows: true, rang: true, finster: true }),
      E: mk('E', { rows: true, mask: false, einfach: true }),
    };
    this.matA = this._mats.A[wet]; this.matB = this._mats.B[wet]; this.matC = this._mats.C[wet]; this.matE = this._mats.E[wet];
    this.abrisse = []; this.nachbauten = []; this.backfrei = 0; this.rohbauten = new Map(); /* Netze der laufenden Baustellen (baurang.js) */ this.offen = new Map(); /* Gebaeude → wie weit aufgeschnitten, 0 bis 1 (js/render/torblick.js) */ this.frisch = 5; // so viele Bilder lang liegt ein Stäubchen Baustelle unter der Erde: Die Grafikkarte übersetzt matB beim Laden, nicht erst beim ersten Bauplatz
  }
  group(key, form, cut, opts) { const k = key + (cut ? '#' : ''); let g = this.byKey.get(k); if (!g) { g = new Group(this, k, typeof form === 'function' ? form() : form, opts?.mat || (cut ? this.matB : this.matA), cut ? { ...opts, cut: true } : opts); this.byKey.set(k, g); } return g; }
  // Carried goods need the final interpolated worker positions from Stage. Only
  // these groups are filled after the ordinary building pass.
  siteProp(name, make) {
    const groups = this.siteLoads ||= new Map();
    if (!groups.has(name)) groups.set(name, this.group('transport-' + name, () => siteForm(make(name))));
    return groups.get(name);
  }
  flushSiteProps() {
    if (!this.siteLoads) return;
    for (const g of this.siteLoads.values()) if (g.n) {
      g.flush();
      this.stats.draws++;
      this.stats.tris += g.n * g.tris;
    }
  }
  // Vor dem ersten Bild (Ladebildschirm) entsteht hier nur, was auf der Karte steht: ein Generator, damit zwischendurch gezeichnet werden kann.
  // Alles, was die Spieler sonst noch bauen koennen, backt derweil der Werker (von den Gegnern hoechstens zwei Bauweisen, jede braucht einige Dutzend MB). Er faengt bei den stehenden Haeusern von hinten an, so treffen sich beide in der Mitte
  *warm(list = Object.keys(MODELS)) {
    const w = this.world, B = w.blds.filter(Boolean), eigen = new Set(w.pl.filter(p => !p.ai).map(p => p.bauweise)), fremd = new Set(w.pl.filter(p => p.ai).map(p => p.bauweise).filter(bw => !eigen.has(bw))), steht = new Set(B.map(b => b.t)), da = new Map(), bald = [], spaeter = [];
    for (const b of B) { const a = this.auftrag(b); da.set(schluessel(a), a); if (b.prog < 1) { const c = rohbauAuftrag(this, b); da.set(schluessel(c), c); } }
    for (const t of list) {
      if (!MODELS[t] || t.includes(':') || t.startsWith('mb_') && !steht.has(t) /* Einzelstuecke der Marienburg nur, wenn sie auf der Karte stehen */ || BLD[t]?.partei && !steht.has(t) && !w.pl.some(p => p.partei === BLD[t].partei)) continue;
      for (const [arten, L] of [[eigen, bald], [[...fremd].slice(0, 2), spaeter]]) for (const bw of arten) for (let v = 0, n = MODELS[bauart(t, bw)].variants || 1; v < n; v++) for (let l = 0; l < (t === 'keep' ? 3 : 1); l++) L.push(['haus', t, v, l, bw]);
    }
    for (const p of w.pl) { const H = handschrift(p), L = p.ai ? spaeter : bald; for (const t in TURMFORM) for (const f of formenVon(H, t)) for (const mnt of [false, true]) { const a = formAuftrag(t, f, p.bauweise, kleidVon(p, f), mnt); if (a && a[5] === mnt) L.push(a); } } // Türme und Tore in der Handschrift jedes Bauherrn
    for (const g in ITEMS) bald.push(['ware', g]); for (const c in CROPS) for (let s = 0; s < CROPS[c].stages; s++) for (let v = 0; v < (CROPS[c].variants || 1); v++) bald.push(['frucht', c, s, v]);
    vorbestellen([...[...da.values()].reverse(), ...bald, ...spaeter, ...kernAuftraege(w.pl)]); for (const a of da.values()) { hole(a); yield a[0] === 'bau' ? a[1][1] : a[1]; }
  }

  // Netz einer Baustelle: backt der Werker, sobald sie abgesteckt ist, auch außerhalb des Bildes. Ohne ihn oder wenn er zu lange braucht, entsteht es hier.
  // rohbauten: Schlüssel → { g: Gruppe oder null, zuletzt: Bild, in dem es zuletzt gebraucht wurde }
  bestelleRohbau(b, r) {
    r.bau ||= rohbauAuftrag(this, b, this.bauweise(b)); const k = r.bauKey ||= schluessel(r.bau); let e = this.rohbauten.get(k);
    if (!e) { this.rohbauten.set(k, e = { g: null, hoehe: null, zuletzt: 0 }); vorbestellen([r.bau]); } e.zuletzt = this.frame; return e;
  }
  rohbau(b, r, geduld = GEDULD) {
    const e = this.bestelleRohbau(b, r); if (e.g) return e.g; if (e.kaputt) return false; const k = r.bauKey; let f = CACHE.get(k);
    if (!f) { // Steht sie im Bild, rückt sie beim Werker nach vorn. Gewartet wird nach der Uhr, nicht nach Bildern, und im Hauptfaden entsteht höchstens ein Netz je halbe Sekunde: Zehn auf einmal gesetzte Baustellen hielten sonst das Spiel an
      const jetzt = performance.now(); if (r.wartet === undefined) { r.wartet = jetzt; vorziehen(k); } if (werker && jetzt - r.wartet < geduld || jetzt < this.backfrei) return null; f = sicher('Baunetz', () => hole(r.bau)); if (!f) { e.kaputt = true; return false; } this.backfrei = performance.now() + (werker ? 500 : 0);
    }
    e.hoehe = f.f.hoehe; e.werk = f.f.werk; e.rueck = f.f.rueck; return e.g = this.group(k, f, false, { mat: this.matC, cap: 2 });
  }
  // Nach der Übergabe braucht das Netz keiner mehr. Ein paar Sekunden Schonfrist, falls gleich das nächste Haus derselben Art beginnt
  rohbauRaeumen() { for (const [k, e] of this.rohbauten) if (this.frame - e.zuletzt > 600) { if (e.g) { e.g.dispose(); this.groups.splice(this.groups.indexOf(e.g), 1); this.byKey.delete(k); } this.rohbauten.delete(k); CACHE.delete(k); bestellt.delete(k); } }
  // Die Rechnung ist fertig, das Bild noch nicht: Es wächst in glaubhaftem Tempo zu Ende (construction-bild.js), solange im Bild jemand daran arbeitet. true = hier wird noch gebaut
  // Sofort fertig da steht der Bau, wenn er nicht im Bild ist, der Feind nahe kommt, er getroffen wird oder brennt, wenn ihn jemand anklickt. Geht ein Bewohner hinein, ist er in zwei Sekunden fertig. Nach dem Laden ohnehin, dann weiß die Ansicht nichts von einem Rückstand
  nachzug(b, r, zeit, w) {
    const s = r.stand, C = this.trupps?.get(b.id); if (s.zeit === zeit && r.nach) return true; const neu = !r.nach; if (neu) { r.nach = zeit; r.stoert = -9; r.gast = Infinity; }
    if (zeit - r.stoert > 0.3 || zeit < r.stoert) { r.stoert = zeit; r.gast = this.besuch(b, C, w); r.feind = w.some?.(b.cx, b.cz, FEIND + max(b.w, b.d) / 2, u => u.mil && u.hp > 0 && w.foe(u.pl, b.pl)); }
    const klick = this.gewaehlt === b.id && !r.wahl; if (this.gewaehlt !== b.id) r.wahl = false;
    const sofort = !r.vis || !r.akte || !C || b.att || b.hp <= 0 || zeit < s.zeit || zeit - s.zeit > 2 || r.feind || b.hp < r.hpBau - 0.5 || b.burn > 0 || klick;
    if (!sofort) { const eile = besetzt(C, zeit) || neu ? r.gast : min(2.4, r.gast); baustand(s, b, 1, zeit, { da: amWerk(C, zeit) ?? false, schlaege: C.schlaege, eile: eile < 90 ? eile : undefined }); if (s.q < 1 || s.p0 < 0.97) return true; }
    if (s.p > 0.5 && b.hp > 0 && r.vis && !r.feind && !(b.burn > 0) && zeit - s.zeit < 2) { this.nachbauten.push({ b, r, x: 0, alt: 0, zeit, seit: zeit, spur: [] }); r.neu = r.hell = zeit; }
    r.stand = r.nach = r.akte = undefined; return false;
  }
  // Sekunden, bis jemand hineingeht, der nicht selbst noch daran baut. Ist er schon drin oder steht darauf, bleibt ein Augenblick (HINEIN), damit das Dach nicht mit einem Schlag zugeht. Wer nur im Hof oder in der offenen Werkstatt seine Arbeit antritt, stört weniger: Dann bleiben höchstens sechs (DRAN)
  besuch(b, C, w) {
    let t = Infinity; for (const u of w.units) { if (u.hp <= 0 || u.under || baut(C, u.id)) continue; if (u.inside === b.id || u.up && w.occ[w.idx(u.x, u.z)] === b.id) return HINEIN; if (u.inb === b.id) t = min(t, DRAN); else if (u.job === b.id && u.path) t = min(t, max(DRAN, (max(abs(u.x - b.cx) - b.w / 2, abs(u.z - b.cz) - b.d / 2, 0)) / 1.9 - 0.5)); } return t;
  }
  // Fertig, aber noch nicht aufgeräumt: Das fertige Haus steht schon da, aus dem Baunetz bleibt nur das Gerüst (Baustand über 1, siehe construction-geruest.js). Ist der Letzte unten, kommt es Etage um Etage herunter, dann verschwinden die Böcke. Nur im Bild, die Rechnung ist längst weiter
  nachbau(zeit, w) {
    for (let i = 0; i < this.nachbauten.length; i++) {
      const N = this.nachbauten[i], { b, r } = N, dt = zeit - N.zeit; N.zeit = zeit; if (b.gone || dt < 0 || dt > 4 || N.x >= 1 && N.alt >= 1 || zeit - N.seit > 14) { this.nachbauten.splice(i--, 1); continue; }
      if (N.x > 0 || !nochOben(this.trupps?.get(b.id)) || zeit - N.seit > 9) N.x = min(1, N.x + dt / RAEUMEN); N.spur.push(zeit, N.x); while (N.spur.length > 2 && N.spur[2] <= zeit - VERZUG) N.spur.splice(0, 2); N.alt = N.spur[0] <= zeit - VERZUG ? N.spur[1] : 0;
      if (!this.rec.get(b.id)?.vis) continue; const g = this.rohbau(b, r); /* r = Eintrag aus der Bauzeit, der fertige Bau kann schon einen neuen haben */ if (g) { g.put(b.cx, b.y, b.cz, r.c, r.s, fahnenRGB(w, b.pl), 1.001 + N.x, 0, r.rnd + 4, 1, r.sy); g.d[g.n * STRIDE - 2] = 1.001 + N.alt; }
      (r.boecke || []).forEach(([g, ort, sy], k) => { const f = 1 - max(0, min(1, (N.x - 0.35 - 0.12 * (k % 3)) / 0.22)); if (f > 0.02) g.put(...ort, 1, sy * f); });
    }
  }
  // Wird dieser schon vergessene Bau im Bild noch abgetragen? Dann bleibt auch sein Hof (terrain.js)
  traegtAb(b) { return this.abrisse.some(A => A.b === b) || !!b.gone && b.hp > 0 && !(b.burn > 0.02) && this.rec.get(b.id)?.vis && this.rec.get(b.id).seen >= this.frame - 1; }
  // Abriss: Was gerade abgerissen wurde (die Rechnung kennt es schon nicht mehr), wird in umgekehrter Folge abgetragen, Dach zuerst, Fundament zuletzt.
  // Zerstörtes gehört der Belagerung (sturm-einsturz.js). Wird auf dem Platz neu gebaut, ist sofort Schluss
  abtragen(zeit, w) {
    for (const r of this.rec.values()) { const b = r.b; if (r.seen !== this.frame - 1 || !b?.gone || b.hp <= 0 || b.burn > 0.02 || !r.vis || b.prog < 1 && !(r.stand?.p > 0.02)) continue; const von = b.prog >= 1 && !r.nach ? 0.93 : r.stand.p; this.abrisse.push({ b, r, von, t0: null, seit: zeit, dauer: min(4, 2.3 + r.q.h * 0.14) * (0.35 + 0.65 * von) }); r.wartet = undefined; }
    for (let i = 0; i < this.abrisse.length; i++) {
      const A = this.abrisse[i], { b, r } = A, oc = w.occ[w.idx(b.cx, b.cz)]; let g; if (oc && !b.att || zeit < A.seit || zeit - A.seit > 6) { this.abrisse.splice(i--, 1); continue; }
      const team = fahnenRGB(w, b.pl); g = this.rohbau(b, r, 1200); if (!g) { this.group(r.q.key, r.q.form).put(b.cx, b.y, b.cz, r.c, r.s, team, 1, 0, r.rnd, 1, r.sy); continue; }
      if (A.t0 === null) A.t0 = zeit; if (zeit - (A.staub ?? -9) > 0.45 && zeit - A.t0 < A.dauer) { A.staub = zeit; const a = b.id * 1.7 + zeit * 2.3; this.staub?.(b.cx + Math.sin(a) * b.w * 0.32, b.y + 0.2, b.cz + Math.cos(a) * b.d * 0.32, 0.8); } const K = this.rohbauten.get(r.bauKey)?.rueck; if (A.x0 === undefined) { A.x0 = 0; if (K) while (A.x0 < 32 && K[A.x0 + 1] > A.von) A.x0++; A.x0 /= 32; } // ein halber Bau beginnt mitten in der Folge
      const P = t => { const x = max(0, min(1, t / A.dauer)); if (!K) return A.von * (1 - x); const q = (A.x0 + (1 - A.x0) * x) * 32, i = min(31, floor(q)); return min(A.von, K[i] + (K[i + 1] - K[i]) * (q - i)); }, t = zeit - A.t0; if (t > A.dauer + VERZUG) { this.abrisse.splice(i--, 1); continue; }
      g.put(b.cx, b.y, b.cz, r.c, r.s, team, P(t), 0, r.rnd + 4, 1, r.sy); g.d[g.n * STRIDE - 2] = max(P(t) + 1e-4, P(t - VERZUG));
    }
  }
  // Wie hoch steht der Bau schon? Feuer und Rauch bleiben darunter
  bauhoehe(b, r) { const H = r.stand && this.rohbauten.get(r.bauKey)?.hoehe; if (!H) return siteHeight(r.q.h, constructionProgress(b, this.alpha)); const x = r.stand.p0 * 32, i = floor(x); return max(0.012, H[i]); }

  // Dasselbe für die Folgekamera und den Zeiger, ohne Stufen: Infinity = steht im Bild fertig da, undefined = nicht im Bild, dann zählt b.prog
  standhoehe(b) {
    const r = this.rec.get(b.id); if (b.prog >= 1 && !(r?.nach && r.b === b)) return Infinity; if (!r?.stand) return undefined; const H = this.rohbauten.get(r.bauKey)?.hoehe; if (!H) return max(0.012, siteHeight(r.q.h, r.stand.p)); const x = max(0, min(32, r.stand.p * 32)), i = min(31, floor(x)); return max(0.012, H[i] + (H[i + 1] - H[i]) * (x - i));
  }
  // Laufbretter, die gerade stehen, als Kästen [x0, y0, z0, x1, y1, z1] im Maß des Modells, je Etage mit ihren Stangen
  geruest(b) {
    const r = this.rec.get(b.id), D = r?.stand && this.rohbauten.get(r.bauKey)?.werk?.decks, p = r?.stand?.p, L = []; if (!D) return null;
    for (const k of D) if (!k.platte && p > k.von - 0.03 && p < k.bis + 0.015) { const [a, c] = k.gx ? [k.x + k.gx * k.innen, k.x + k.gx * k.aussen] : [k.x + k.d0, k.x + k.d1], [e, f] = k.gx ? [k.z + k.d0, k.z + k.d1] : [k.z + k.gz * k.innen, k.z + k.gz * k.aussen]; L.push([min(a, c), k.y - 1.1, min(e, f), max(a, c), k.y + 0.45, max(e, f)]); } return L;
  }
  // An welchem Bau arbeitet dieser Mensch im Bild noch, während ihn die Rechnung schon entlassen hat? null = es gilt die Rechnung
  haeltAn(id) { const b = this.gehalten?.get(id)?.C.b; return b && !b.gone ? b : null; }

  // Welches Netz gehört zu diesem Bauwerk? Erst der Auftrag an den Ofen, dann die Höhe der Platte (b.top)
  auftrag(b, bw = this.bauweise(b)) {
    // Sondervorräte nur für vorhandene Weiler bestellen. Die fünf Grundhöfe bleiben bei ihrer gespeicherten Variante.
    if (b.t === 'hamlet') {
      const v = MODELS.hamlet.vorrat(b);
      return typeof v === 'string' ? ['haus', b.t, 0, 0, bw, v] : ['haus', b.t, v, 0, bw];
    }
    const F = formVon(b), s = F ? (b.top ?? F.top) / F.top : 1; return (F && formAuftrag(b.t, b.form, bw, kleidVon(this.world.pl[b.pl], b.form), b.mnt)) || ['haus', b.t, abs(s - 1) < 0.004 ? b.v || 0 : s > 1 ? 1 : 0, b.lvl || 0, bw]; }
  modell(b, bw = this.bauweise(b)) { const F = formVon(b); return gestreckt(hole(BuildingView.prototype.auftrag.call(this, b, bw)), F ? (b.top ?? F.top) / F.top : 1); } // so ruft es auch tools/burgriss.mjs, mit nichts als Welt und Bauweise

  yawOf(b) {
    if (b.dx !== undefined && b.dx >= 0 && b.dz >= 0 && (b.t.startsWith('tower') || b.t === 'turret')) { const x = b.dx + 0.5 - b.cx, z = b.dz + 0.5 - b.cz; return abs(x) > abs(z) ? (x > 0 ? PI / 2 : -PI / 2) : (z > 0 ? 0 : PI); } return b.rot * PI / 2;
  }
  // Auf der Marienburg wohnt der Hochmeister im Palast, sonst hat der Orden sein Konventshaus
  bauweise(b) { const p = this.world.pl[b.pl], bw = p?.bauweise; if (b.t !== 'keep') return bw; return bw === 'orden' && this.world.blds.some(q => q && q.t.startsWith('mb_')) ? 'marienburg' : bw || kernVon(p, b); } // Hauptburg eines Burgherrn: models/kern.js
  record(b) {
    const bw = this.bauweise(b); let r = this.rec.get(b.id);
    if (r) {
      if (r.stand && r.b === b && b.prog >= 1) return r;
      const spec = b.t === 'hamlet' ? MODELS.hamlet.vorrat(b) : b.form ? b.form : null;
      if (r.bw === bw && r.bt === b.t && r.spec === spec && r.top === b.top && r.mnt === b.mnt && r.lvl === b.lvl && r.rot === b.rot && r.dx === b.dx && r.dz === b.dz && (r.by === b.y || Math.round(r.by * 100) === Math.round(b.y * 100))) return r;
    }
    const alt = r, spec = b.t === 'hamlet' ? MODELS.hamlet.vorrat(b) : b.form ? b.form : null;
    const key = (bw || '') + b.t + (b.t === 'hamlet' ? ':' + spec + ':' : b.form ? b.form + (b.top ?? '') + (b.mnt ? '+' : '') : '') + b.lvl + ':' + b.rot + ':' + (b.dx ?? '') + ',' + (b.dz ?? '') + ':' + b.y.toFixed(2);
    const q = this.modell(b, bw), yaw = this.yawOf(b), c = cos(yaw), s = sin(yaw), W = a => [b.cx + a.x * c + a.z * s, b.y + a.y, b.cz - a.x * s + a.z * c];
    r = { key, bw, bt: b.t, spec, top: b.top, mnt: b.mnt, lvl: b.lvl, rot: b.rot, dx: b.dx, dz: b.dz, by: b.y, q, c, s, yaw, haut: r?.haut || [], offen: 0, an: 0, dock: null, rnd: hash2(b.id, 5, 3), work: r?.work || 0, heat: r?.heat || 0, W, em: [], vis: false, sy: b.t === 'stairs' ? (b.sh || 3.2) / 3.2 : 1, slots: (q.anchors.slot || []).map(W), pile: (q.anchors.pile || []).map(W), field: null, seen: 0, name: q.key, neu: alt?.neu, hell: alt?.hell };
    for (const k of ['smoke', 'fire', 'torch', 'steam', 'fountain', 'flies', 'swarm']) (q.anchors[k] || []).forEach((a, i) => { const [x, y, z] = W(a); r.em.push({ id: b.id * 32 + r.em.length, kind: a.kind || (k === 'fire' ? 'fire' : k), role: k, x, y, z, s: a.s ?? 1, h: a.h, i, r: a.r, dark: a.dark, c: a.c, smoke: a.smoke }); });
    this.rec.set(b.id, r); return r;
  }

  // ---------- Felder ----------
  plant(b, r) {
    const f = BLD[b.t].field, sp = SPOTS[b.t]?.field, C = f && CROPS[f.kind]; if (!C || !sp) return (r.field = { n: 0 }); const [x0, z0, x1, z1] = sp, g = new RNG(b.id * 7 + 13), nx = max(1, floor((x1 - x0) / C.dx)), nz = max(1, floor((z1 - z0) / C.dz)), P0 = [], mx = (x1 - x0 - nx * C.dx) / 2, mz = (z1 - z0 - nz * C.dz) / 2;
    const korn = f.kind === 'wheat' && !!gewerkVon(this.world, b)?.fest;
    const beet = f.kind === 'cabbage' && gewerkVon(this.world, b)?.umlauf ? beetplatz() : null; // jede Pflanze an ihrer Stelle im Regiebuch
    for (const [X, Z, o] of beet || []) P0.push({ F: null, stufe: undefined, zeile: null, x: b.cx + X * r.c + Z * r.s, z: b.cz - X * r.s + Z * r.c, a: g.next() * 6.283 + r.yaw, v: g.int(C.variants), k: g.next(), s: g.range(1.10, 1.24), o });
    if (!beet) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + mx + (i + 0.5) * C.dx + g.range(-1, 1) * C.jitter, z = z0 + mz + (j + 0.5) * C.dz + g.range(-1, 1) * C.jitter, a = C.turn ? g.next() * 6.283 : (g.chance(0.5) ? PI : 0); P0.push({ F: null, stufe: undefined, zeile: null, x: b.cx + x * r.c + z * r.s, z: b.cz - x * r.s + z * r.c, a: a + r.yaw, v: g.int(C.variants || 1), k: g.next(), s: g.range(0.92, 1.08), o: j * nx + i, ...(korn ? { ...kornstueck(x, z), sa: streifen(x, z) } : null) }); }
    r.field = { n: P0.length, P: P0, C, beet: !!beet, korn, kind: f.kind, per: f.kind === 'apple' || f.kind === 'grape' || f.kind === 'hops', sig: -1, rows: [], yield: Object.values(BLD[b.t].job.out)[0] }; for (const p of P0) p.F = r.field; return r.field;
  }
  crops(b, r) {
    const F = r.field || this.plant(b, r); if (!F.n) return; const grow = b.grow || 0, ph = b.ph || 0;
    if (b.t === 'wheat' && b.ws?.length) {
      let seeds;
      sowWheat(this.world, b, F, this.alpha || 0, (x, y, z, angle, scale) => {
        seeds ||= this.group('wheat-seed', seedForm, false, { cap: 32, cast: false, mat: this.matE });
        seeds.put(x, y, z, cos(angle), sin(angle), WHITE, 1, 0, 0, scale);
      });
    }
    const G = gewerkVon(this.world, b), T = this.world.t + (this.alpha || 0), S = F.C.stages, stand = F.beet ? krautstand(this.world, b, G, F, T) : null, L = stand ? F.P.flatMap((p, i) => (stand[i] < 0 ? [] : [[p, stand[i], 1]])) : pflanzen(this.world, b, G, F, T);
    let sig = L.length + (F.blassN || 0) * 977; for (const [p, st, sy] of L) sig = (sig * 31 + st * 64 + floor(sy * 24) + p.o * 7) % 1e9;
    if (F.sig !== sig) { // Aussehen des Felds hat sich geaendert: Zeilen neu schreiben
      F.sig = sig; const map = new Map();
      for (const [p, st, sy] of L) { const k = st * 8 + p.v, weg = F.blass?.has(p); let R = weg ? [] : map.get(k); if (!R) map.set(k, R = []); const c = cos(p.a) * p.s, s = sin(p.a) * p.s, y = b.y; p.stufe = st; R.push(c, 0, s, p.x, 0, p.s * sy, 0, y, -s, 0, c, p.z, 1, 1, 1, 0, 1, 0, 0, p.k); if (weg) p.zeile = new Float32Array(R); }
      F.rows = [...map].map(([k, L]) => ({ st: k >> 3, v: k & 7, d: new Float32Array(L), n: L.length / STRIDE, frame: -1, start: 0 }));
      F.zoom = -1;
    }
    const zoom = F.C.fern ? feldFerne(this) : 0;
    if (F.zoom !== zoom) {
      F.zoom = zoom;
      for (const q of F.rows) {
        q.g = fruchtGruppe(this, F.kind, q.st, q.v, q.v < zoom);
        q.frame = -1;
      }
    }
    // Unveränderte Zeilen am selben Platz stehen noch im Instanzpuffer.
    // Nach Kameraschwenk, Gruppenwechsel oder Wachstum wieder vollständig schreiben.
    for (let i = 0; i < F.rows.length; i++) {
      const q = F.rows[i], g = q.g;
      if (q.frame === this.frame - 1 && q.start === g.n) g.n += q.n;
      else { q.start = g.n; g.block(q.d); }
      q.frame = this.frame;
    }
    if (F.blass?.size) this.feldsicht.zeichne(F, p => this.geist('frucht:' + F.kind + p.stufe + p.v, () => hole(['frucht', F.kind, p.stufe, p.v]), true));
  }

  // ---------- Warenstapel: jeder Spieler verteilt seine Vorraete dauerhaft auf Stellplaetze ----------
  allocate() {
    const w = this.world; for (const p of w.pl) {
      const goods = sichtbestand(this, p);
      let A = this.alloc.get(p.id); if (!A) this.alloc.set(p.id, A = { stock: [], food: [], lux: [], arms: [], map: new Map() }); A.map.clear();
      for (const kind in STORES) {
        const free = new Set(), old = A[kind], keep = A[kind] = [];
        for (const b of w.blds) if (b.pl === p.id && BLD[b.t].store === kind && b.prog >= 1) {
          const n = this.record(b).slots.length;
          for (let i = 0; i < n; i++) free.add(b.id * 16 + i);
        }
        if (!free.size) continue; umstapeln(A, kind, old, free); buchen(A, kind, old, goods);
        // Einmal je Sorte und Spieler in Körbe, Fässer oder Ständer umrechnen.
        const need = {}, buch = STORES[kind].filter(g => A.buch?.has(g)); // buch: hier hat schon jemand abgeladen, dann liegt alles, wo es hinkam (lagerplatz.js)
        let missing = 0; for (const g of buch) keep.push(...fuehren(A, old, g, goods, free, STORES[kind].reduce((n, k) => n + (k !== g && goods[k] > 0 && !keep.some(e => e.g === k) ? 1 : 0), 0), w.t));
        for (const g of STORES[kind]) if (goods[g] > 0 && ITEMS[g] && !buch.includes(g)) {
          need[g] = { n: ceil(goods[g] / ITEMS[g].per), placed: false };
          missing++;
        }
        if (!missing) continue;
        const put = e => {
          const q = need[e.g], n = min(e.c || 10, q.n); // c: so hoch bleibt dieser Stapel, der nächste wächst anderswo (lagerplatz.js)
          if (!q.placed) { q.placed = true; missing--; }
          q.n -= n;
          free.delete(e.s);
          keep.push(e);
          A.map.set(e.s, { g: e.g, n });
        };
        // Alte Zusatzstapel bleiben nur, wenn für jede fehlende Sorte ein Platz frei bleibt.
        for (const e of old) {
          const q = need[e.g];
          if (q?.n && (!q.placed || free.size > missing) && free.has(e.s)) put(e);
        }
        const slots = free.values();
        for (const g in need) if (!need[g].placed && free.size) put({ s: slots.next().value, g });
        for (const e of keep) if (e.c && need[e.g]?.n) { const n = min(10 - e.c, need[e.g].n), q = A.map.get(e.s); if (!q) continue; e.c += n; need[e.g].n -= n; q.n += n; } // erst die angefangenen füllen
        for (const g in need) while (need[g].n && free.size) put({ s: slots.next().value, g });
      }
    }
  }
  // Fahnen: Bergfried und Tore immer, dazu so viele weit auseinander stehende Tuerme, dass je Burg etwa vier wehen
  beflaggen() {
    const F = this.fahnen; F.clear(); for (const p of this.world.pl) {
      const fest = [], frei = []; for (const b of this.world.blds) if (b.pl === p.id && b.prog >= 1) { if (b.t === 'keep' || b.t.startsWith('gate')) fest.push(b); else if (b.t.startsWith('tower')) frei.push(b); }
      for (let n = max(1, 4 - fest.length); n > 0 && frei.length; n--) { let k = 0, best = -1; frei.forEach((b, i) => { const d = min(999, ...fest.map(q => hypot(q.cx - b.cx, q.cz - b.cz))); if (d > best) { best = d; k = i; } }); const [b] = frei.splice(k, 1); F.add(b.id); fest.push(b); }
    }
  }
  // Nicht jedes Haus hat alles: Der Zufall des Hauses laesst manches weg. Die Waesche kommt nachts herein
  dinge(b, r, L, team, night) {
    for (let i = 0; i < L.length; i++) { const e = L[i]; if ((r.rnd * 13.7 + i * 0.37) % 1 < 0.12 || (e.name === 'waescheleine' && night > 0.5)) continue; const ry = e.ry + r.yaw, neu = r.neu === undefined ? 1 : max(0, min(1, ((this.world.t + this.alpha) / TPS - r.neu - 0.18 * i) / 0.45)), f = neu * neu * (3 - 2 * neu); if (f < 0.02) continue; if (f === 1 && i === L.length - 1) r.neu = undefined; /* frisch gebaut: Topf und Bäumchen kommen nacheinander, nicht auf einen Schlag */ const k = e._key || (e._key = 'ding:' + e.name + e.form); (this.byKey.get(k) || this.group(k, dingForm(e.name, e.form))).put(b.cx + e.x * r.c + e.z * r.s, b.y + e.y, b.cz - e.x * r.s + e.z * r.c, cos(ry), sin(ry), team, 1, 0, r.rnd, f); }
  }
  goods(b, r, map) {
    for (let i = 0; i < r.slots.length; i++) {
      const s = b.id * 16 + i, e = map.get(s), griff = this.griffBild?.get(s);
      if (e?.e) stapel(this, b, i, e);
      else if (e && ITEMS[e.g]) this.heap(e.g, e.n - (griff?.g === e.g ? griff.weg : 0), r.slots[i], r);
      // Während des Griffs auch am bisher leeren Platz zeichnen.
      // Bei der Abholung ist nur der unbewegte Rest im normalen Stapel.
      if (griff) for (const { matrix, sicht, rnd } of griff.teile) {
        if (sicht <= 0.001) continue;
        if (sicht >= 0.999) this.heap(griff.g, 0, r.slots[i], r).putM(matrix, WHITE, 1, 0, rnd);
        else {
          const g = this.geist('ware:' + griff.g, () => wareForm(griff.g), true);
          g.putM(matrix, WHITE, -1, 0, rnd);
          g.d[g.n * STRIDE - 2] = sicht;
        }
      }
    }
  }
  heap(id, n, at, r) { const I = ITEMS[id], k = WARE_KEYS[id] || (WARE_KEYS[id] = 'ware:' + id), g = this.byKey.get(k) || this.group(k, () => wareForm(id), false, { cap: 32 }); for (let k = 0; k < min(10, n); k++) { const q = I.at(k), ry = (q[3] || 0) + r.yaw; g.put(at[0] + q[0] * r.c + q[2] * r.s, at[1] + q[1], at[2] - q[0] * r.s + q[2] * r.c, cos(ry), sin(ry), WHITE, 1, 0, hash2(k, at[0] * 10 | 0, 7)); } return g; }

  // ---------- Ein Bild ----------
  update(dt, alpha, cam, deferFlush = false) {
    const wet = U.wet.value + U.snow.value > 0.001 ? 1 : 0;
    if (wet !== this._wet) {
      this._wet = wet;
      this.matA = this._mats.A[wet]; this.matB = this._mats.B[wet]; this.matC = this._mats.C[wet]; this.matE = this._mats.E[wet];
      for (const g of this.groups) { const s = g.mesh.material.userData._slot; if (s) { g.mesh.material = this._mats[s][wet]; g.mesh.renderOrder = !g.cut && (s === 'A' || s === 'E') ? -2 : 0; } }
    }
    this.alpha = alpha; this.frustum = _fr; const w = this.world, t = this.time += dt * this.rate, G = this.groups, sun = U.sunDir.value, wind = U.wind.value.z, real = U.time.value; _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv, cam.coordinateSystem);
    this.dt = dt; this.uhr += dt; this.feldsicht.takt(dt); this.auge.copy(cam.position); for (let i = 0; i < G.length; i++) G[i].n = 0; const E = this.emit; E.length = 0; this.vis.length = 0; this.frame = (this.frame || 0) + 1;
    umschichten(this, w.t + alpha);
    if (t - this.allocT > 0.3 || t < this.allocT) { this.allocT = t; this.allocate(); this.beflaggen(); }
    const lx = -sun.x / max(0.12, sun.y), lz = -sun.z / max(0.12, sun.y), slope = hypot(lx, lz), capped = min(3.2, slope), ground = cam.userData.view?.y ?? 0;
    this.houseDoors.update(this);
    const neu = heimkehr(this);
    const B = w.blds, night = U.night.value, winter = U.snow.value > 0.3, zeit = JAHR[w.time().season];
    for (let i = 0; i < B.length; i++) {
      const b = this.walls?.steht(B[i], this.rec) || B[i]; /* Kessel und Feuerkörbe auf der gezeichneten Mauer (mauer-wuchs.js) */ if (this.opts.hide?.(b)) continue; const r = this.record(b), q = r.q, h = q.h; r.seen = this.frame; const rad = hypot(q.rad, h * 0.5) + 0.4;
      _sp.center.set(b.cx, b.y + h * 0.5, b.cz); _sp.radius = rad; let vis = _fr.intersectsSphere(_sp);
      if (!vis) { _sp.center.set(b.cx + lx * h * 0.5, b.y, b.cz + lz * h * 0.5); _sp.radius = q.rad + capped * h * 0.5; vis = _fr.intersectsSphere(_sp); }
      if (!vis && (slope > capped || b.y > ground)) {
        // Low sun or a downhill slope can extend the shadow beyond the sphere. Check the segment against each plane.
        const drop = max(0, b.y - ground), dx = lx * (h + drop), dz = lz * (h + drop);
        _sp.center.set(b.cx, b.y, b.cz);
        vis = true;
        for (const plane of _fr.planes) {
          const n = plane.normal, reach = max(0, n.x * dx - n.y * drop + n.z * dz);
          if (plane.distanceToPoint(_sp.center) + reach < -q.rad) { vis = false; break; }
        }
      }
      r.vis = vis;
      const team = fahnenRGB(w, b.pl), done = b.prog >= 1 && !(r.stand && this.nachzug(b, r, (w.t + alpha) / TPS, w)), dmg = b.hp < b.mhp * 0.93 ? min(1, (1 - b.hp / b.mhp) * 1.15) : 0; if (KESSEL.has(b.t)) { const z = done ? kesselglut(w, b, w.t) : 0, h = dt * this.rate; r.heat = r.glut === undefined ? z : r.heat + max(-0.036 * h, min(0.6 * h * max(0.2, z - r.heat), z - r.heat)); r.glut = 1; } else r.heat += ((b.busy ? 1 : 0) - r.heat) * min(1, dt * this.rate * 0.6);
      const bild = done && mitBild(w, b); if (bild?.antrieb) r.work = bild.antrieb(w, b, w.t + (alpha || 0), r); // js/render/werkstueck.js: Kran und Haspel drehen nur am Menschen
      else if (done && SPOTS[b.t]?.antrieb) r.work = geraeteweg(w, b, SPOTS[b.t].antrieb, w.t + (alpha || 0), r);
      else if (b.on !== 0 && this.rate) {
        if (b.t === 'mill') r.work += dt * (0.35 + 0.65 * wind);
        else if (b.busy) r.work += dt * this.rate;
      }
      r.b = b; if (b.att && this.offen.size && this.deckFade(w.occ[w.idx(b.x, b.z)]) === 1) { r.vis = false; continue; }
      const neig = vis && done && this.neigung ? this.neigung(b, r) : null; // Belagerung: ein angeschlagener Turm neigt sich (Matrix4) oder ist schon im Fallen (false = nicht zeichnen)
      const open = done && neig == null ? this.offen.get(b.id) ?? cam.userData.view?.dachschnitt?.get(b.id) : 0, auf = open > 0.01;
      if (b.gate) { r.cut = auf ? cutHeight(h, open) : Infinity; r.deckFade = auf ? deckFade(open, h, plattform(b)) : 0; }
      const firstSource = E.length;
      const eigen = b.pl === this.me && (b.t === 'house' || b.t === 'inn');
      if (done && eigen) {
        const n = this.daheim.get(b.id);
        const ziel = b.t === 'inn' ? gaststube(this, b, r) : n ? min(1, 0.31 + n * 0.155) : 0;
        stube(r, ziel, w.t + (alpha || 0), neu);
        const ruhe = dunkel(b, r.rnd, this.hofstunde ?? this.stunde ?? 20);
        r.licht = r.waerme * (1 - ruhe);
        if (b.t === 'inn') r.herd = r.zapft ? r.licht : 0;
        else r.herd = max(winter && n !== undefined ? 0.26 : 0, r.waerme * (1 - ruhe * 0.68));
      }
      if (!done && r.nach) this.bestelleRohbau(b, r); else if (!done) { const zeit = (w.t + alpha) / TPS, C = this.trupps?.get(b.id); r.stand = baustand(r.stand, b, alpha, zeit, { vor: b.site && !b.prog ? vorarbeit(w, b) : 0, ...C && { da: amWerk(C, zeit), schlaege: C.schlaege, naechste: C.meister ? fuhren(w, b).naechste : undefined, bleibt: !!C.meister || b.site?.workers.some(i => w.unit(i)?.siteJob?.phase === 'work') } }); this.bestelleRohbau(b, r); if (b.site) { r.akte = b.site; r.hpBau = b.hp; } r.wahl = this.gewaehlt === b.id; }
      else if (b.id === this.gewaehlt && b.pl === this.me && !b.att) this.bestelleRohbau(b, r); // ausgewählt: Der Abriss soll nicht auf sein Netz warten
      this.sources(b, r, E, done, dmg, night, winter); if (bild?.draussen) unterwegs(this, b, r); if (!vis) { if (bild?.weit) draussen(this, b, r, w.t + (alpha || 0), E, siteForm); continue; } this.vis.push(B[i]);
      if (b.t === 'mb_bruecke' && b.burn > 0.02 && done && neig == null) {
        burningBridge(this, b, r, E, firstSource).put(b.cx, b.y, b.cz, r.c, r.s, team, 1, dmg, r.rnd);
        continue;
      }
      const hv = this.land?.hVersion ?? -1;
      if (r.fhv !== hv || r.fy !== b.y) { r.fnd = needsFoundation(w, b); r.fhv = hv; r.fy = b.y; }
      if (r.fnd) this.group('foundation', foundationForm).put(b.cx, b.y - FOUNDATION_DEPTH, b.cz, 1, 0, team, 1, 0, r.rnd);
      if (neig === false) { for (let j = 0; j < q.parts.length; j++) if (q.parts[j].p.when === 'fahne') this.part(b, r, q.parts[j], j, t, wind, real, team, dmg); continue; } if (neig) this.group(q.key, q.form).putM(neig.elements, team, 1, dmg, r.rnd); else if (auf) this.schnitt(q, b.cx, b.y, b.cz, r.c, r.s, team, dmg, b.on === 0 ? r.rnd + 4 : r.rnd, open); else if (done && hatWendeltreppe(b)) {
        const ziel = this.treppenOffen(b) ? 1 : 0, cur = r.schachtOpen || 0;
        r.schachtOpen = ziel > cur ? min(1, cur + dt * 3.2) : max(0, cur - dt * 2.2);
        if (r.schachtOpen > 0.01) this.schacht(b, q, r, team, dmg, b.on === 0 ? r.rnd + 4 : r.rnd, r.schachtOpen);
        else this.group(q.key, q.form).put(b.cx, b.y, b.cz, r.c, r.s, team, 1, dmg, b.on === 0 ? r.rnd + 4 : r.rnd, 1, r.sy);
      } else if (done) this.group(q.key, q.form).put(b.cx, b.y, b.cz, r.c, r.s, team, 1, dmg, b.on === 0 ? r.rnd + 4 : r.rnd, 1, r.sy); /* +4: in einem stillgelegten Haus brennt nachts kein Licht (material.js) */
      else {
        // Stück für Stück: Das Netz trägt die Reihenfolge, hier reist nur der Baustand jetzt und eben noch mit (material.js, opts.rang)
        const { p, p0 } = r.stand, g = this.rohbau(b, r);
        if (g === false) this.group(q.key, q.form, true).put(b.cx, b.y, b.cz, r.c, r.s, team, siteHeight(h, p) / MASK_H, dmg, r.rnd + 4, 1, r.sy); // ohne Baunetz wächst eben das fertige Haus von unten
        else if (g) { g.put(b.cx, b.y, b.cz, r.c, r.s, team, p, dmg, r.rnd + 4, 1, r.sy); g.d[g.n * STRIDE - 2] = p0; }
        if ((b.site || r.nach) && !b.att) { const C = trupp(this, b, r); if (C) C.gesehen = (w.t + alpha) / TPS; } // steht im Bild: ab jetzt wächst sie nur noch unter den Händen der Leute
        sicher('Böcke', () => prepareCrew(this, b, r, b.site || r.nach ? p : constructionProgress(b, alpha), siteForm));
      }
      const kessel = KESSEL.has(b.t);
      if (done && !auf && !(r.schachtOpen > 0.01) && (night > 0.2 || kessel) && !neig) {
        const g = this.group(q.key, q.form);
        const an = r.hell === undefined ? 1 : max(0, min(1, ((w.t + alpha) / TPS - r.hell - 0.3) / 1.4)); if (an === 1) r.hell = undefined; // frisch gebaut: Das Licht geht nicht in einem Bild an
        g.d[(g.n - 1) * STRIDE + 18] = (night <= 0.2 ? 0 : eigen ? 1 + r.licht * an : max(1 - an, dunkel(b, r.rnd, this.stunde ?? 20))) + (kessel ? 4 * Math.round(60 * (1 - r.heat)) : 0); // die Glut unter dem Kessel brennt mit dem Feuer herunter (material.js)
      }
      if (done) {
        if (q.jahr && !neig) this.dinge(b, r, q.jahr[winter ? 'winter' : zeit], team, night);
        for (let j = 0; j < q.parts.length; j++) if (neig && FORMTEIL.has(q.parts[j].p.when)) this.formteil(b, r, q.parts[j], team, dmg, neig); else this.part(b, r, q.parts[j], j, t, wind, real, team, dmg);
        if (BLD[b.t].field) this.crops(b, r); const kind = BLD[b.t].store; if (kind && b.pl >= 0) this.goods(b, r, this.alloc.get(b.pl)?.map || EMPTY_MAP);
        if (bild) { if (vis) werkstuecke(this, b, r, w.t + (alpha || 0), E, siteForm); }
        else if (vis && (b.candle > 0 || b.robes > 0)) dienstvorrat(this, b);
        else if (r.pile.length && b.pile > 0) { const id = b.t === 'ironmine' ? 'iron' : 'stone', n = ceil(b.pile / (ITEMS[id].per || 4)); for (let j = 0; j < r.pile.length; j++) this.heap(id, n - j * 10, r.pile[j], r); }
      }
    }
    this.abtragen((w.t + alpha) / TPS, w); this.nachbau((w.t + alpha) / TPS, w); leitern(this, (w.t + alpha) / TPS);
    if (this.frame % 60 === 0) this.rohbauRaeumen(); if (this.frame % 60 === 0) for (const [id, r] of this.rec) if (r.seen !== this.frame) this.rec.delete(id);
    if (this.frisch && this.rec.size) { this.frisch--; const b = B.find(q => q && this.rec.has(q.id)); if (b) { const q = this.rec.get(b.id).q; this.group(q.key, q.form, true).put(b.cx, b.y - 80, b.cz, 1, 0, WHITE, 0.01, 0, 0, 0.001); this.schnitt(q, b.cx, b.y - 80, b.cz, 1, 0, WHITE, 0, 0, 1, 0.001); this.group('bau|probe', () => new Form(probe()), false, { mat: this.matC, cap: 1 }).put(b.cx, b.y - 80, b.cz, 1, 0, WHITE, 1, 0, 0, 0.001); } }
    if (!deferFlush) this.flush();
  }
  flush() {
    const sh = this.scene?.userData?.engine?.atmos?.sun?.shadow, sc = sh?.camera;
    const texel = sh && sc ? (sc.right - sc.left) / (sh.mapSize?.x || 2048) : -1;
    let k = -1;
    if (texel >= 0) { k = DUENN.length; while (k-- && DUENN[k] > texel); }
    const G = this.groups;
    let d = 0, T = 0;
    for (let i = 0; i < G.length; i++) {
      const g = G[i], e = g.mesh;
      g.flush();
      if (!g.n) continue;
      d++; T += g.n * g.tris;
      if (!g.canCast) {
        e.castShadow = false;
        e.onBeforeShadow = NOOP;
        e.onAfterShadow = NOOP;
      } else if (texel >= 0) {
        const count = k < 0 ? Infinity : g.stufen[k];
        if (count === 0) {
          e.castShadow = false;
          e.onBeforeShadow = NOOP;
          e.onAfterShadow = NOOP;
        } else {
          e.castShadow = true;
          if (count === Infinity) {
            g.geo.setDrawRange(0, Infinity);
            e.onBeforeShadow = NOOP;
            e.onAfterShadow = NOOP;
          } else {
            e.onBeforeShadow = g._onBeforeShadow;
            e.onAfterShadow = g._onAfterShadow;
          }
        }
      }
    }
    this.stats.shown = this.vis.length; this.stats.draws = d; this.stats.tris = T;
  }
  deckFade(id) { return this.offen.size && id ? this.rec.get(id)?.deckFade || 0 : 0; }
  schachtOpen(id) { return id ? this.rec.get(id)?.schachtOpen || 0 : 0; }
  matSchacht(pierX, pierR) {
    const key = `${pierX.toFixed(2)}|${pierR.toFixed(2)}`;
    let m = this.matSchachtMap.get(key);
    if (!m) { m = makeBuildMaterial({ rows: true, height: MASK_H, schacht: true, finster: true, pierX, pierR }); this.matSchachtMap.set(key, m); }
    return m;
  }
  schacht(b, q, r, team, dmg, rnd, open) {
    const ax = treppenAchse(b), yMax = max(0.05, (ax.top - 0.14) / MASK_H);
    const g = this.group(q.key + '~schacht|' + ax.ox.toFixed(2), q.form, false, { mat: this.matSchacht(ax.ox, ax.pierR), cap: 2 });
    g.put(b.cx, b.y, b.cz, r.c, r.s, team, yMax, dmg, rnd, 1, r.sy);
    g.d[g.n * STRIDE - 2] = open;
    const tKey = `${ax.r.toFixed(2)}|${ax.top.toFixed(2)}|${ax.turns.toFixed(2)}|${ax.a0.toFixed(2)}`;
    let tf = this.treppenFormen.get(tKey);
    if (!tf) { tf = new Form(wendeltreppeData(ax.r, ax.top, ax.turns, ax.a0)); this.treppenFormen.set(tKey, tf); }
    const tYaw = ((b.rot || 0) & 3) * PI / 2, tc = cos(tYaw), ts = sin(tYaw);
    const gx = b.cx + ax.ox * tc + ax.oz * ts, gz = b.cz - ax.ox * ts + ax.oz * tc;
    this.group('treppe|' + tKey, tf).put(gx, b.y, gz, tc, ts, team, 1, dmg, rnd);
  }
  treppeKampf(b) { const t = this.treppeStreit.get(b.id); return t !== undefined && this.time - t < 2.0; }
  treppeBelegt(b) { const t = this.treppeBesetzt.get(b.id); return t !== undefined && this.time - t < 1.5; }
  treppenOffen(b) {
    if (this.blick.closed || b.prog < 1 || !hatWendeltreppe(b) || this.offen.has(b.id)) return false;
    return this.treppeKampf(b) || this.blick.auf.has(b.id) || (this.blick.nah && (this.blick.mein(b.pl) || this.treppeBelegt(b)));
  }
  geist(key, form, cast = false) { return this.group(key + '~geist', form, false, { mat: this.matG ||= makeBuildMaterial({ rows: true, height: MASK_H, geist: true, finster: true }), cap: 2, cast }); } // durchscheinend, Deckkraft in Zustand.z
  // The cut and the outline share the same height. A fully open gate keeps its base.
  schnitt(q, x, y, z, c, s, team, dmg, rnd, o, sc = 1) {
    const S = this.matS ||= makeBuildMaterial({ rows: true, height: MASK_H, schnitt: true, finster: true }), h = cutHeight(q.h, o) / MASK_H;
    this.group(q.key + '~schnitt', q.form, false, { mat: S, cap: 2 }).put(x, y, z, c, s, team, h, dmg, rnd, sc); const g = this.geist(q.key, q.form); g.put(x, y, z, c, s, team, h, dmg, rnd, sc); g.d[g.n * STRIDE - 2] = GEIST;
  }
  part(b, r, e, j, t, wind, real, team, dmg) {
    const p = e.p; if (FORMTEIL.has(p.when)) { if (r.deckFade !== 1) this.formteil(b, r, e, team, dmg); return; } if (p.when === 'gate' && r.deckFade === 1 && (b.gate?.open ?? 0) > 0.5) return; /* das hochgezogene Gatter hinge sonst in der Luft */ if (p.when === 'fahne' && (!this.fahnen.has(b.id) || r.deckFade === 1)) return; for (let k = 0; k < e.at.length; k++) {
      const a = e.at[k]; let dx = 0, dy = 0, dz = 0, rx = 0, ry = a.ry || 0, rz = 0, sy = 1;
      if (p.when === 'gate' && this.torteil && this.torteil(b, r, e, a, team, dmg)) continue; // Belagerung zeichnet beschädigte Torflügel selbst (js/render/sturm-tor.js)
      if (p.when === 'schank') {
        if (b.pl !== this.me || !r.zapft) return;
        if (a.platz !== undefined && !(r.plaetze & (1 << a.platz))) continue;
      }
      else if (p.when === 'chapelBell') [dx, dy, rz] = bellPose(bellAge(this.world, b, this.alpha || 0), p.name === 'clapper');
      else if (p.when === 'houseDoor') ry = (p.rechts || p.aussen ? -1 : 1) * this.houseDoors.angle(b.id, this.world.t + (this.alpha || 0));
      else if (p.when === 'gate') { const gt = b.gate || this.world.bridgeGate(b), g = gt ? 1 - gatter(r.gatter ||= { T: -99 }, gt.open, this.world.t + (this.alpha || 0)) : 0; if (r.gatter?.knall) { r.gatter.knall = false; this.aufschlag?.(b); } if (p.pose) [dx, dy, dz, rx, ry, rz] = p.pose(g); else { if (p.move) { dx = p.move[0] * g; dy = p.move[1] * g; dz = p.move[2] * g; } if (p.turn) { rx = p.turn[0] * g; ry = p.turn[1] * g; rz = p.turn[2] * g; } } }
      else if (p.when === 'work' && p.pose) [dx, dy, dz, rx, ry, rz, sy = 1] = p.pose(r.work);
      else if (p.when !== 'fahne') { const v = p.speed || 1; let ang = p.when === 'work' ? r.work * v : p.when === 'wind' ? (b.t === 'mill' ? r.work : 0.35 * real + 0.65 * U.windT.value) * v + r.rnd * 40 : real * v + r.rnd * 40; if (p.swing) ang = sin(ang) * p.swing * (p.when === 'wind' ? min(1.2, 0.4 + 0.6 * wind) : 1); if (p.axis === 'x') rx += ang; else if (p.axis === 'z') rz += ang; else ry += ang; if (p.when === 'aim') { rx = rz = 0; ry = this.richtung(b) - r.yaw; } }
      const x = a.x + dx, y = a.y + dy, z = a.z + dz; _e.set(rx, ry + r.yaw, rz, 'YXZ'); _q.setFromEuler(_e); _m.makeRotationFromQuaternion(_q); const m = _m.elements; m[12] = b.cx + x * r.c + z * r.s; m[13] = b.y + y * r.sy; m[14] = b.cz - x * r.s + z * r.c;
      if (sy !== 1) { m[4] *= sy; m[5] *= sy; m[6] *= sy; } // freies Seil ab dem Anschlag entlang seiner lokalen y-Achse
      const pk = e._key || (e._key = (r.q.teil || r.q.key) + '/' + p.name);
      (this.byKey.get(pk) || this.group(pk, e.form)).putM(m, team, 1, dmg, r.rnd);
    }
  }
  // In welche gedeckten Türme will der Spieler hineinsehen? In den gewählten, den unter dem Zeiger (nicht schon beim Darüberfahren) und die mit gewählten Truppen, aus der Nähe in alle eigenen. Soll ein Geschütz oder Kessel hinauf, auch in leere
  // Sonst bleiben die Dächer zu: Aus der Übersicht soll die Burg nach Burg aussehen, nicht nach Rohbau. Vor einer Kamera mit foto = true (Fotomodus, Filme) immer. g: Partie, rig: Kamera
  einblick(g, rig) {
    this.me = g.me; this.gewaehlt = g.sel?.bld || 0;
    this.hofstunde = g.stage?.hour; // Auch im ersten Bild nach dem Laden, vor Stage.sources().
    const w = this.world, E = this.blick, A = E.auf, m = g.mode, H = g.hover, zu = rig.foto || g.still, bei = (x, z) => (x >= 0 && z >= 0 && x < w.N && z < w.N && w.occ[w.idx(x, z)]) || 0, turm = id => { const b = id && w.bld(id); return b ? (b.att ? bei(b.cx, b.cz) : b.id) : 0; }, mann = id => { const u = id && w.unit(id); return u?.trb ? u.trb : u?.up ? bei(u.x, u.z) : 0; };
    A.clear(); E.closed = !!zu; E.plan = 0; E.nah = !zu && rig.view.dist < (E.nah ? TREPPEN_KAMPF.zoomNah : TREPPEN_KAMPF.zoomNah - 4); E.mein = pl => pl === g.me || (pl >= 0 && w.friend(pl, g.me)); if (zu || !g.sel) return;
    A.add(turm(g.sel.bld)); for (const id of g.sel.units) A.add(mann(id)); const z = m || !H ? 0 : mann(H.unit) || turm(H.bld); if (z !== E.zeigt) { E.zeigt = z; E.seit = this.uhr; } if (this.uhr - E.seit > 0.25) A.add(z);
    if (m?.k === 'build' && m.x !== undefined && (BLD[m.b].onTower || BLD[m.b].onWall)) E.plan = bei(m.x, m.z);
  }
  // Steht das Dach dieses Turms offen? Nur wenn oben jemand ist und man hineinsehen will oder wenn dort gekämpft wird, damit der Spieler seine Leute sieht
  aufgedeckt(b) { const E = this.blick, t = this.besetzt.get(b.id); return E.plan === b.id || this.kampf(b) || ((b.mnt || (t !== undefined && this.time - t < 1.5)) && (E.auf.has(b.id) || (E.nah && E.mein(b.pl)))); }
  kampf(b) { const t = this.streit.get(b.id); return t !== undefined && this.time - t < 1.5; } // Feinde auf der Platte
  // Offen heißt: Die Dachseiten zur Kamera fehlen, die anderen bleiben, wie bei einem aufgeschnittenen Modell. Über einem Geschütz ist die Feldseite immer abgedeckt, von dort schießt es
  dachseiten(b, r) {
    const reveal = !this.blick.closed && this.auge.y > b.y + r.q.anchors.haut[0].y && this.aufgedeckt(b);
    const X = this.auge.x - b.cx, Z = this.auge.z - b.cz, l = hypot(X, Z) || 1, H = r.haut;
    // A tower outside the view skips this pass. Include that time when it returns.
    const dt = r.roofTime === undefined ? this.dt : this.uhr - r.roofTime;
    r.roofTime = this.uhr;
    for (let s = 0; s < 4; s++) {
      const q = r.yaw + s * PI / 2, v = (X * sin(q) + Z * cos(q)) / l, f = H[s], target = (reveal && v > (f < 0.5 ? 0.1 : 0.3)) || (b.mnt && s === 2) ? 0 : 1;
      H[s] = f === undefined ? target : target > f ? min(target, f + dt * 1.6) : max(target, f - dt * 2.4);
    }
  }
  // Teile der Formen aus js/render/models/tuerme.js. schnitt: Bauhöhe während des Baus, neig: Schieflage aus der Belagerung
  // Dachseiten siehe dachseiten(); Brüstungsfelder fehlen, wo der Wehrgang mit Stufen heraufkommt; Mauerstutzen gibt es nur, wo eine Mauer anstößt
  formteil(b, r, e, team, dmg, neig, schnitt) {
    const W = e.p.when, h = e.form.f.h; let f = 1;
    if (W === 'dach') this.dachseiten(b, r);
    if ((W === 'feld' || W === 'stutzen') && (!r.dock || (this.frame + b.id) % 24 === 0)) this.anschluss(b, r);
    for (let k = 0; k < e.at.length; k++) {
      const a = e.at[k]; let hub = 0; if (W === 'dach') { f = r.haut[a.s]; if (f <= 0.001) continue; } else if (W === 'feld') { if (r.offen & (1 << (a.s * 4 + a.k)) || (a.s2 !== undefined && r.offen & (1 << (a.s2 * 4 + a.k2)))) continue; } else if (W === 'stutzen') { const j = a.s * 4 + a.k; if (!(r.an & (1 << j))) continue; hub = r.dock[j]; } // sitzt auf der echten Mauerhöhe
      let cut = 1; if (schnitt !== undefined) { cut = (schnitt - a.y) / MASK_H; if (cut <= 0) continue; cut = min(0.998, cut); } else if (f < 1) cut = min(0.998, f * (h + 0.4) / MASK_H);
      const ry = a.ry || 0, c = cos(ry), s = sin(ry), m = _m.elements; m[0] = c; m[1] = 0; m[2] = -s; m[3] = 0; m[4] = 0; m[5] = 1; m[6] = 0; m[7] = 0; m[8] = s; m[9] = 0; m[10] = c; m[11] = 0; m[12] = a.x; m[13] = a.y + hub; m[14] = a.z; m[15] = 1;
      if (neig) _r.copy(neig); else { const n = _r.elements; n[0] = r.c; n[1] = 0; n[2] = -r.s; n[3] = 0; n[4] = 0; n[5] = 1; n[6] = 0; n[7] = 0; n[8] = r.s; n[9] = 0; n[10] = r.c; n[11] = 0; n[12] = b.cx; n[13] = b.y; n[14] = b.cz; n[15] = 1; } _r.multiply(_m); // Turm mal Teil
      const pk = e._key || (e._key = (r.q.teil || r.q.key) + '/' + e.p.name);
      const gk = cut < 1 ? (e._cutKey || (e._cutKey = pk + '#')) : pk;
      (this.byKey.get(gk) || this.group(pk, e.form, cut < 1)).putM(_r.elements, team, cut, dmg, W === 'feld' ? hash2(b.id, k, 5) : r.rnd);
    }
  }
  // Mauern rings um einen Turm, je Seite und Kachel ein Bit (Seite * 4 + Kachel, im Rahmen des Modells). an: eine Mauer stößt an, offen: ihr Wehrgang führt mit Stufen auf die Platte (wie WALKUP in walls.js), dock: so viel liegt der Wehrgang über den üblichen 3,2
  anschluss(b, r) {
    const w = this.world, N = w.N, q = Math.round(r.yaw / (PI / 2)) & 3, W = b.w, T = b.y + plattform(b), alt = r.offen; r.dock ||= new Float32Array(16); r.offen = r.an = 0;
    for (let s = 0; s < 4; s++) { const d = (s + q) & 3, nx = [0, 1, 0, -1][d], nz = [1, 0, -1, 0][d]; for (let k = 0; k < W; k++) {
      const l = k - W / 2 + 0.5, x = floor(b.cx + nx * (W / 2 + 0.5) + nz * l), z = floor(b.cz + nz * (W / 2 + 0.5) - nx * l); if (x < 0 || z < 0 || x >= N || z >= N) continue; const i = z * N + x, j = s * 4 + k, wk = w.wk[i], o = wk ? null : w.occ[i] && w.bld(w.occ[i]);
      if (wk) { r.an |= 1 << j; r.dock[j] = w.top[i] - b.y - 3.2; if (wk > 1 && abs(T - w.top[i]) <= 1.62) r.offen |= 1 << j; } else if (o && BLD[o.t].top) { if (abs(T - o.y - plattform(o)) <= 1.62) r.offen |= 1 << j; } else if (alt & (1 << j) && w.schuttK?.[i] & 4) r.offen |= 1 << j; // hier stand bis eben die Mauer
    } }
  }
  // Wo sieht man einen, der auf der Platte steht? Laut Simulation in Kachelmitte, im Bild neben Aufsatz, Dachstiel und Zinnen. nr >= 0: der wievielte auf einer verdeckten Kachel
  platz(b, x, z, nr) {
    let F = formVon(b); if (!F && b.t === 'towerRd') F = TURMFORM.towerRd.rund; if (!F) return null; const r = this.rec.get(b.id); if (!r) return null; const dx = x - b.cx, dz = z - b.cz, [a, c] = standplatz(F, dx * r.c - dz * r.s, dx * r.s + dz * r.c, nr, !!b.mnt); return [b.cx + a * r.c + c * r.s, b.cz - a * r.s + c * r.c];
  }
  // Eine Truppe steht unter Dach: Ihr Banner weht dann auf dem First statt mitten durch die Ziegel. null: Dieser Turm hat keins, false: Dort weht schon die Fahne des Burgherrn, oder das Torhaus ist gerade aufgeschnitten (torblick.js) und hat keinen First
  feldzeichen(b) { const r = this.rec.get(b.id), a = r?.q.anchors.zeichen?.[0]; if (r?.deckFade === 1 || a?.y > r?.cut) return false; return !a ? null : this.fahnen.has(b.id) && r.q.anchors.fahne ? false : r.W(a); }
  // Liegt der Punkt noch im Körper des Bauwerks? Über der Platte werden Dach und Helm nach oben schmaler, daneben klickt man auf das Gelände dahinter
  dicht(b, x, y, z) { const F = formVon(b); if (!F) return true; const T = b.y + F.top + 1; if (y < T) return true; return hypot(x - b.cx, z - b.cz) < 0.3 + (b.w / 2 + 0.2) * max(0, 1 - (y - T) / (F.spitze - F.top - 1)); }
  // Steht auf dem Feuerplatz vor der Hauptburg schon ein Bau (alte Spielstände), bleibt das Feuer aus
  freiesFeuer(b, e) { const w = this.world, o = w.inside(e.x, e.z) ? w.occ[w.idx(e.x, e.z)] : 0; return !o || o === b.id; }
  // Ein Impuls beim tatsächlichen Werkzeugkontakt. Die Arbeitsanimation läuft
  // auch zwischen Simulationstakten. Bei Sichtwechsel und Laden nichts nachholen.
  werkstatt(b, r, E) {
    const t = this.world.t + (this.alpha || 0), alt = r.werkT;
    r.werkT = t;
    if (alt === undefined || alt >= t || t - alt > 5 || !b.busy || !this.rate || b.on === 0 || !b.ws?.length) return;
    for (const id of b.ws) {
      const u = this.world.unit(id), art = u && WIRKT[b.t]?.includes(u.anim) ? u.anim : b.t === 'mill' ? 'pour' : b.t === 'bakery' ? 'knead' : 'hammer', clip = CLIPS[art] || CLIPS[ERSATZ[art]];
      if (!u || u.job !== b.id || u.hp <= 0 || u.wait > t || u.pauseT > t || u.inside || u.under || u.at > alt
          || u.anim !== art || u.q[0]?.[0] !== 'do' || u.q[0][1] !== art) continue;
      // Wie in FigureView: Bewegungen ohne festen Treffer (Kneten) beginnen versetzt.
      const offset = clip.hit === undefined ? (u.sd ?? hash2(id, 3, 5)) * 7.31 - 0.4 : -clip.hit;
      const zeit = 10 * clip.dur;
      if (floor((t - u.at) / zeit + offset) === floor((alt - u.at) / zeit + offset)) continue;
      const a = art === 'pour' ? { x: -0.94, y: 0.46, z: 1.7 } : r.q.anchors[art === 'knead' ? 'teig' : 'amboss']?.[0], vorn = WIRKT[b.t]?.includes(art); // Flegel und Schleifstein wirken dort, wo der Mensch hinlangt
      if (!vorn && (!a || a.y > r.cut)) continue;
      const [x, y, z] = vorn ? [u.x + sin(u.yaw) * 0.42, b.y + (art === 'schleifen' ? 0.5 : 0.1), u.z + cos(u.yaw) * 0.42] : r.W(a);
      if (hypot(u.x - x, u.z - z) > 0.6) continue; // kein Schlag auf der Bank beim Anpassen im Hof
      E.push({ kind: art === 'hammer' || art === 'schleifen' ? 'forge' : 'dustwork', werk: b.t, x, y, z });
    }
  }
  // Rauch, Feuer, Fackeln, Dampf. Liste fuer Fx.emitters
  sources(b, r, E, done, dmg, night, winter) {
    if (done && b.pl >= 0 && (b.t === 'smith' || b.t === 'armourer' || b.t === 'mill' || b.t === 'bakery')) {
      if (r.vis && hypot(b.cx - this.auge.x, b.cz - this.auge.z) < 65) this.werkstatt(b, r, E);
      else r.werkT = undefined;
    }
    const schale = r.q.anchors.weihrauch?.[0];
    if (schale && done && r.vis && b.pl >= 0 && b.on !== 0 && b.ws?.length && b.act === this.world.t
        && hypot(b.cx - this.auge.x, b.cz - this.auge.z) < 65) {
      // Nur während des Segens am Portal. Hausbesuche und die Glocke am
      // Ende der Messe laufen unverändert über eigene Spielereignisse.
      for (const id of b.ws) {
        const u = this.world.unit(id);
        if (!u || u.job !== b.id || u.hp <= 0 || u.wait > this.world.t || u.pauseT > this.world.t || u.inside || u.under
            || u.anim !== 'bless' || u.q[0]?.[0] !== 'do' || u.q[0][1] !== 'bless' || u.q[1]?.[0] !== 'mass') continue;
        if (!r.weihrauch) {
          const [x, y, z] = r.W(schale);
          r.weihrauch = { id: b.id * 32 + 18, kind: 'incense', schale: true, x, y, z };
        }
        E.push(r.weihrauch);
        break;
      }
    }
    if (done && b.pl !== -9) for (const e of r.em) {
      if (e.y - b.y > r.cut) continue;
      const live = b.on !== 0 && (b.pl >= 0 || b.t === 'hamlet' || b.t === 'camp'); if (!live) continue; let on = true, s = e.s;
      if (e.role === 'torch' && b.t === 'inn' && b.pl === this.me) {
        if (night > 0.12 && r.licht > 0.04) {
          const laterne = r.laterne ||= { ...e };
          laterne.s = s * (0.32 + 0.74 * r.licht);
          E.push(laterne);
        }
        continue;
      }
      else if (e.role === 'smoke' && (b.t === 'house' || b.t === 'inn') && b.pl === this.me) {
        s *= e.i ? max(0, r.herd - 0.51) * 1.55 : r.herd;
        if (s > 0.12 && !(b.burn > 0)) {
          const rauch = (r.rauch ||= [])[e.i] ||= { ...e };
          rauch.s = s;
          E.push(rauch);
        }
        continue;
      }
      else if (e.role === 'smoke') { const job = BLD[b.t].job; on = job && b.t !== 'house' ? r.heat > 0.12 : winter || night > 0.3 || (r.rnd * 7 + e.i) % 1 < 0.45 || b.t === 'keep'; if (e.kind === 'smoke' && job && BLD[b.t].cat === 'mil') s *= 1.1; }
      else if (e.role === 'fire') on = b.t === 'keep' ? this.freiesFeuer(b, e) : !BLD[b.t].job || r.heat > 0.12 || b.t === 'brazier'; else if (e.role === 'torch') on = night > 0.12; else if (e.role === 'steam') on = r.heat > 0.15; else if (e.role === 'swarm') on = !winter && night < 0.4;
      if (KESSEL.has(b.t) && (e.role === 'fire' || e.role === 'steam' || e.role === 'smoke')) { on = r.heat > 0.02; s *= r.heat; } // weich auf und ab statt an und aus, auch der Lichtschein
      if (b.upperTorchScale !== undefined && e.role === 'torch' && e.y - b.y > 2) s *= b.upperTorchScale;
      if (on) E.push(e.s === s ? e : { ...e, s, glut: r.heat });
    }
    const firstFire = E.length;
    if (b.burn > 0.02) { r.brand = this.time; blaze(b, r.q.dach ||= roofOf(r.q.geo), E); }
    else if (r.brand !== undefined && this.time - r.brand < 14) blaze(b, r.q.dach ||= roofOf(r.q.geo), E, { out: 1 }); // frisch geloescht: es schwelt nach
    else if (dmg > 0.55 && done && BLD[b.t].walk !== 'open') E.push({ id: b.id * 32 + 19, kind: 'smoulder', x: b.cx, y: b.y + r.q.h * 0.55, z: b.cz, s: dmg });
    if (!done && E.length > firstFire) {
      // The construction mask can dip 0.25 below the cut. Keep fire and residual smoke below that edge.
      const ceiling = b.y + max(0, this.bauhoehe(b, r) - 0.25);
      for (let i = firstFire; i < E.length; i++) E[i].y = min(E[i].y, ceiling);
    }
  }

  // ---------- Abfragen ----------
  ghost(type, lvl = 0, bw = this.world.pl.find(p => !p.ai)?.bauweise, form, pl, top) { const q = form ? this.modell({ t: type, v: 0, lvl, form, top, pl }, bw) : model(type, 0, lvl, bw); if (q.turm) return (q.plain ||= schatten(q)); if (!q.plain) { const g = q.plain = new THREE.BufferGeometry(); for (const k in q.geo.attributes) g.setAttribute(k, q.geo.attributes[k]); g.computeBoundingSphere(); } return q.plain; }
  topOf(b) { return b.y + this.modell(b).h; }
  top(x, z) { const w = this.world, N = w.N; if (x < 0 || z < 0 || x >= N || z >= N) return -9; const i = (z | 0) * N + (x | 0), b = w.occ[i] && w.bld(w.occ[i]); return b ? this.topOf(b) : w.wk[i] ? w.top[i] + 0.6 : -9; }
  // Turmgeschuetz: Die Rechnung dreht es zehnmal je Sekunde, gezeigt wird ein schwerer Schwenk
  richtung(b) { return this.herde.tier(b.id, 0, 0, 0, b.yaw || 0, this.world.t + (this.alpha || 0), MASSE.geschuetz).yaw; }
  // Turmgeschuetze fuer die Geraeteansicht
  engines(add, alpha) { const w = this.world; for (const b of this.vis) { const e = BLD[b.t].engine; if (!e || b.prog < 1 || this.rec.get(b.id)?.nach) continue; const R = BLD[b.t].rcd || UNITS[e]?.rcd || 60, ph = b.sh === undefined ? 0 : (w.t + alpha - b.sh) / R; add(e, b.cx, b.y + (FUSS[e] || 0.3), b.cz, this.richtung(b), { phase: ph < 1 ? ph : 0, team: teamRGB(w, b.pl), seed: hash2(b.id, 1, 1), id: b.id }); } }
  // Pferde auf der Koppel des Stalls: feste Plaetze, ab und zu eine Drehung
  paddock(add, b, alpha) {
    const w = this.world, r = this.rec.get(b.id), H = SPOTS[b.t]?.herd; if (!H) return; const T = (w.t + alpha) / 10, n = min(b.t === 'gestuet' ? 8 : 6, b.horses), W = H[2] - H[0], D = H[3] - H[1], k = ceil(n / 2);
    for (let i = 0; i < n; i++) { const h = hash2(b.id, i, 31), x = H[0] + W * ((i % k) + 0.5 + (h - 0.5) * 0.3) / k, z = H[1] + D * (i < k ? 0.24 : 0.78), q = floor(T / 19 + h * 9), yaw = (hash2(q, i, b.id & 63) - 0.5) * 1.5 + (i % 2 ? PI / 2 : -PI / 2); const id = 4e6 + b.id * 16 + i, m = this.herde.tier(id, 0, 0, 0, yaw + r.yaw, T * 10, MASSE.vieh), an = abs(m.vd) > 0.2 ? 'walk' : 'idle'; add('horse', b.cx + x * r.c + z * r.s, b.y, b.cz - x * r.s + z * r.c, m.yaw, ANIM[an], this.herde.zeige(m, an, T * 10) + h * 7, { seed: h, id }); }
  }
  // Weidetiere der Hoefe
  herds(add, alpha) { const w = this.world, KIND = { dairy: 'cow', piggery: 'pig', sheep: 'sheep', oxpost: 'ox', stable: 'horse' }; for (const b of this.vis) { if (this.rec.get(b.id)?.nach) continue; /* noch steht der Zaun nicht */ if ((b.t === 'stable' || b.t === 'gestuet') && b.horses > 0 && b.prog >= 1) this.paddock(add, b, alpha); if (!b.an || b.prog < 1) continue; const r = this.rec.get(b.id), kind = BLD[b.t].herd?.kind || KIND[b.t]; if (!kind) continue; for (let i = 0; i < b.an.length; i++) {
    if (b.an[i].drin) continue; // im Stall
    // Die Rechnung rueckt ein Tier alle vier Takte um 0,16 weiter: dazwischen geht es auf seiner Linie weiter, mit eigenem Gewicht, und dreht sich erst, bevor es losgeht
    const a = b.an[i], id = 2e6 + b.id * 16 + i, T = w.t + alpha; let x = a.x, z = a.z; if (a.lt === w.t && a.ox !== undefined) { x = a.ox + (x - a.ox) * alpha; z = a.oz + (z - a.oz) * alpha; } /* wird getrieben, js/sim/vieh.js */ else if (a.tx !== null && a.a === 'walk') { const dx = a.tx - x, dz = a.tz - z, e = hypot(dx, dz), s = min(max(0, e - 0.11), (a.v || 0.16) / 4 * (w.t % 4 + alpha)); if (e > 0.12) { x += dx / e * s; z += dz / e * s; } }
    const m = this.herde.tier(id, b.cx + x * r.c + z * r.s, b.y, b.cz - x * r.s + z * r.c, (a.tx !== null && a.a === 'walk' ? atan2(a.tx - a.x, a.tz - a.z) : a.yaw) + r.yaw, T, MASSE.vieh), an = m.v > 0.10 || abs(m.vd) > 0.25 ? 'walk' : a.a === 'walk' ? 'idle' : a.a; add(kind, m.x, m.y, m.z, m.yaw, ANIM[an] ?? 0, this.herde.zeige(m, an, T), { seed: hash2(b.id, i, 9), id, fassung: kind === 'sheep' ? schur(w, b, i, T) : undefined });
  } } this.herde.raeume(w.t); }
  dispose() { this.scene.remove(this.root); for (const g of this.groups) g.dispose(); for (const k in this._mats) for (const m of this._mats[k]) m.dispose(); for (const m of this.matSchachtMap.values()) m.dispose(); for (const m of [this.matS, this.matG]) m?.dispose(); }
}
void WALLS; void WALL_BY_K;
