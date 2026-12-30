// Haeuser backen: aus den Modellen werden sparsame Zahlenfelder. Reine Rechnung ohne Bildschirm und ohne three.js-Objekte.
// Laeuft als Werker neben dem Spiel (Ende der Datei) und auf dem Hauptfaden, wenn ein Haus gebraucht wird, bevor der Werker so weit ist. Beide Wege ergeben dasselbe.
// Auftrag: ['bau', Auftrag, Höhenmaß] (Rohbau, siehe baurang.js) | ['haus', typ, variante, stufe, bauweise] | ['form', typ, form, bauweise, gewand, geschuetz] | ['ding', name, form] | ['ware', id] | ['frucht', id, stufe, variante]
import { Mesher } from './kit.js';
import { MODELS, CROPS, ITEMS } from './models/index.js';
import { BLD } from '../data/buildings.js';
import { beistellen } from './models/beiwerk.js';
import { ding } from './models/dinge.js';
import { BAUWEISEN, bauweise as satz } from './models/bauweise.js';
import { form as turmform, hatForm } from './models/tuerme.js';
import { Baumesher, ordne, RANG } from './baurang.js';
import { tempo } from './construction-bild.js';

const { max, min } = Math, F16 = globalThis.Float16Array || Float32Array;

// Jede Ecke nur einmal, duenne Dreiecke ans Ende. stufen[i] = Zahl der Indizes, die mindestens so dick sind wie DUENN[i]: Der Schattenwurf laesst weg, was duenner ist als ein Schattenpunkt.
// roh = Reihenfolge aus dem Baukasten (drei je Dreieck), fuer Treffer, Brand und Einsturz
export const DUENN = [0.03, 0.05, 0.08, 0.12];
const WORT = new Float32Array(1), BITS = new Uint32Array(WORT.buffer);
export function pack(b) {
  const n = b.pos.length / 3, P = new Float32Array(b.pos), N = new Int8Array(n * 4), T = new Float32Array(b.uv), C = new F16(n * 4), X = new F16(b.aux); let r2 = 0, h = 0, y0 = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 3, o = i * 4, x = P[a], y = P[a + 1], z = P[a + 2]; for (let k = 0; k < 3; k++) { N[o + k] = max(-127, min(127, Math.round(b.nor[a + k] * 127))); C[o + k] = b.col[a + k]; }
    r2 = max(r2, x * x + z * z); if (y > h) h = y; if (y < y0) y0 = y;
  }
  const A = [P, N, T, C, X], W = [3, 4, 2, 4, 4]; if (b.rang) { A.push(b.rang); W.push(RANG); } let groesse = 1; while (groesse < n * 2) groesse *= 2;
  const fach = new Int32Array(groesse).fill(-1), neu = new Uint32Array(n), erste = new Uint32Array(n); let m = 0;
  const gleich = (p, q) => { for (let k = 0; k < A.length; k++) { const d = A[k], w = W[k]; for (let c = 0; c < w; c++) if (d[p * w + c] !== d[q * w + c]) return false; } return true; };
  for (let i = 0; i < n; i++) {
    let s = 7; for (let c = 0; c < 3; c++) { WORT[0] = P[i * 3 + c]; s = Math.imul(s ^ BITS[0], 0x9e3779b1); s ^= s >>> 15; } s = Math.imul(s ^ (N[i * 4] & 255 | (N[i * 4 + 1] & 255) << 8 | (N[i * 4 + 2] & 255) << 16), 0x85ebca6b); WORT[0] = T[i * 2] + T[i * 2 + 1] * 1.7; s = Math.imul(s ^ BITS[0], 0xc2b2ae35); s ^= s >>> 13;
    let f = s & (groesse - 1), j; while ((j = fach[f]) >= 0 && !gleich(erste[j], i)) f = (f + 1) & (groesse - 1); if (j < 0) { fach[f] = j = m; erste[m++] = i; } neu[i] = j;
  }
  const K = DUENN.length, dn = n / 3, art = new Uint8Array(dn), zahl = new Uint32Array(K + 1), ab = new Uint32Array(K + 1); for (let t = 0; t < dn; t++) {
    const o = t * 9, e = (p, q) => (P[o + p] - P[o + q]) ** 2 + (P[o + p + 1] - P[o + q + 1]) ** 2 + (P[o + p + 2] - P[o + q + 2]) ** 2, x = e(0, 3), y = e(3, 6), z = e(6, 0), dick = Math.sqrt(max(0, 4 * x * y - (x + y - z) ** 2) / (4 * max(x, y, z, 1e-12)));
    let k = 0; while (k < K && dick >= DUENN[k]) k++; art[t] = K - k; zahl[K - k]++;
  }
  for (let k = 1; k <= K; k++) ab[k] = ab[k - 1] + zahl[k - 1]; const stufen = DUENN.map((_, i) => (ab[K - i - 1] + zahl[K - i - 1]) * 3), I = m < 65536 ? Uint16Array : Uint32Array, index = new I(n);
  for (let t = 0; t < dn; t++) { const o = ab[art[t]]++ * 3; for (let c = 0; c < 3; c++) index[o + c] = neu[t * 3 + c]; }
  const knapp = A.map((d, k) => { const w = W[k], r = new d.constructor(m * w); for (let j = 0; j < m; j++) for (let c = 0; c < w; c++) r[j * w + c] = d[erste[j] * w + c]; return r; });
  const form = { felder: knapp, index, roh: new I(neu), stufen, tris: dn, rad: Math.sqrt(r2), h, y0 };
  if (b.joche) form.joche = b.joche; // Bauteilgrenzen in roh, nur bei den zwei Flussbrücken
  return form;
}

// Bauweise des Bauherrn: Gibt es ein Modell „<bauweise>:<typ>“, ersetzt es das gewoehnliche
export const bauart = (type, bw) => (bw && MODELS[bw + ':' + type] ? bw + ':' + type : type);
// Ohne eigenes Modell traegt das gewoehnliche Haus die Baustoffe der Partei (models/bauweise.js). Bauwerke einer Partei bringen ihre Stoffe selbst mit
const kleid = (id, bw) => bw && !id.includes(':') && !id.startsWith('mb_') && !BLD[id]?.partei && Object.hasOwn(BAUWEISEN, bw) ? BAUWEISEN[bw] : undefined;
const haus = (type, v, lvl, bw) => { const id = bauart(type, bw), M = MODELS[id]; return { id, M, v: v % (M.variants || 1), L: BLD[type]?.levels ? lvl : 0, K: kleid(id, bw) }; };

// Form eines Turms oder Tors (js/data/turmformen.js) in der Bauweise des Bauherrn oder in seinem Gewand { wand, dach, helm }. null: Diese Form hat kein eigenes Modell, dann gilt das Haus der Bauart
const RUECKT = new Set(['berg', 'stumpf']); // sieht mit einem Geschuetz auf der Platte anders aus
export const formAuftrag = (type, form, bw, gewand, mnt) => (hatForm(type, form) ? ['form', type, form, bw, bw ? null : gewand, !!mnt && RUECKT.has(form)] : null);
const partei = bw => (bw && bw !== 'marienburg' ? satz(bw) : undefined);
const turm = (type, form, bw, gewand) => turmform(type, form, { kleid: gewand, bw: partei(bw), basis: bw && MODELS[bw + ':' + type] });

export const schluessel = ([was, a, b, c, d, e]) => {
  if (was === 'bau') return 'bau|' + schluessel(a) + (b === 1 ? '' : '^' + b.toFixed(3));
  if (was === 'form') return (c || '') + ':' + a + '@' + b + (d ? '~' + d.wand + '-' + d.dach + '-' + (d.helm || '') : '') + (e ? '+' : ''); if (was !== 'haus') return was + ':' + a + (b ?? '') + (c ?? ''); const q = haus(a, b, c, d);
  return q.id + ':' + q.v + ':' + q.L + (q.K ? '@' + d : '') + (a === 'hamlet' && e ? ':' + e : '');
};
// Rohbau: dasselbe Modell, jedes Teil mit seinem Rang. Bewegliche Teile stehen in Ruhelage mit im Netz, was erst am fertigen Bau hängt (Fahne, Torflügel, Zapfhahn, Mauerstutzen), bleibt draußen
const SPAETER = new Set(['fahne', 'gate', 'schank', 'stutzen']);
// Ruhelage eines beweglichen Teils, wie BuildingView.part sie beim ersten Bild zeigt
const ruhe = (p, a) => { if (p.when !== 'work' || !p.pose) return a; const [x, y, z, rx, ry, rz, sy = 1] = p.pose(0); return { ...a, x: a.x + x, y: a.y + y, z: a.z + z, dreh: [rx, ry + (a.ry || 0), rz], sy }; };
function rohbau([was, a, b, c, d, e], mass = 1) {
  const m = new Baumesher(), F = was === 'form', { M, v, L, K } = F ? { M: turm(a, b, c, d), v: 0, L: 0, K: partei(c) } : haus(a, b, c, d), stufe = F ? 0 : c, [w, t] = BLD[a]?.s || [4, 4]; m.seed = 7; M.make(m, v, stufe, K, e); if (!F) beistellen(m, a, v, L);
  if (mass !== 1) for (let i = 1; i < m.pos.length; i += 3) m.pos[i] *= mass;
  for (const p of M.parts || []) { if (SPAETER.has(p.when)) continue; for (const o of m.anchors[p.anchor || p.name] || []) { const k = new Baumesher(); k.seed = 5; k.groundAO = false; p.make(k, v, stufe, K); m.anfuegen(k, ruhe(p, { ...o, y: o.y * mass }), p.when === 'houseDoor' ? { gewerk: 'tuer' } : p.when === 'work' || p.when === 'wind' ? { anbau: 1 } : {}); } }
  const { wood = 0, stone = 0 } = BLD[a]?.cost || {}, { rang, hoehe, werk, rueck } = ordne(m, { w, d: t, tempo: tempo({ w, d: t, site: { required: { wood, stone } } }) }); m.rang = rang; const form = pack(m); form.hoehe = hoehe; form.werk = werk; form.rueck = rueck; return { form };
}
export function backe([was, a, b, c, d, e]) {
  if (was === 'bau') return rohbau(a, b);
  const m = new Mesher();
  if (was === 'ding') { m.bau = 1; m.krumm = 0; ding(m, a, 0, 0, 0, 11 + b * 37); return { form: pack(m) }; }
  if (was === 'ware') { m.seed = 3; ITEMS[a].make(m); return { form: pack(m) }; }
  if (was === 'frucht') { m.seed = 3 + c; CROPS[a].make(m, b, c); return { form: pack(m) }; }
  const F = was === 'form', { M, v, L, K } = F ? { M: turm(a, b, c, d), v: 0, L: 0, K: partei(c) } : haus(a, b, c, d), stufe = F ? 0 : c; m.seed = 7; M.make(m, v, stufe, K, e); const jahr = F ? undefined : beistellen(m, a, v, L), teile = [];
  (M.parts || []).forEach((p, i) => { if (!m.anchors[p.anchor || p.name]) return; const k = new Mesher(); k.seed = 5; k.groundAO = false; p.make(k, v, stufe, K); teile.push({ i, form: pack(k) }); });
  return { form: pack(m), jahr, anchors: m.anchors, teile };
}
// Die Teile des Modells, teile[].i zaehlt darin (die Bewegung ist eine Funktion und reist nicht mit)
export const teileVon = ([was, a, b, c, d]) => (was === 'form' ? turm(a, b, c, d) : MODELS[bauart(a, d)]).parts || [];

// ---------- Werker: nimmt Auftraege an, die neuesten zuerst, und schickt jedes Stueck sofort ----------
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let L = [], laeuft = false; const kanal = new MessageChannel(); // zwischen zwei Stuecken kurz Luft holen, damit neue Auftraege durchkommen
  kanal.port1.onmessage = () => {
    const a = L.shift(); if (!a) { laeuft = false; return; }
    try { const q = backe(a), T = []; for (const f of [q.form, ...(q.teile || []).map(t => t.form)]) T.push(...f.felder.map(d => d.buffer), f.index.buffer, f.roh.buffer); self.postMessage({ a, q }, T); } catch (e) { self.postMessage({ a, fehler: String(e?.message || e) }); }
    kanal.port2.postMessage(0);
  };
  self.onmessage = ({ data }) => { if (data.zuerst) { const i = L.findIndex(a => schluessel(a) === data.zuerst); if (i > 0) L.unshift(...L.splice(i, 1)); return; } L = data.concat(L); if (!laeuft) { laeuft = true; kanal.port2.postMessage(0); } };
}
