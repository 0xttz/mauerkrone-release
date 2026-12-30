// Baukasten fuer Kampfstile: Bewegungen entstehen aus ganzen Haltungen (Hut -> Ausholen -> Aufprall -> Nachschwung -> Hut).
// Eine Hut ist eine Funktion (p, u) => void, die eine vollstaendige Kampfhaltung setzt. Alle Folgen eines Stils beginnen und enden in seiner Hut.
//   hut('gSchildhut', 1.6, G)                                   Kampfhaltung als Schleife, G(p, u) mit u = 0..1 fuer das Atmen
//   folge('hSchildhut', 0.8, 0.34, G, [                         einmalige Bewegung: Dauer s, Aufprall als Anteil, Hut, Schluesselbilder
//     [0.18, 's', { hR: […], tor: […] }],                       [Zeit, Ankunft, Abweichungen von der Hut]; was fehlt, steht wie in der Hut
//     [0.34, 'i', { … }], …                                     Ankunft: 's' weich, 'i' beschleunigt (Schlag), 'o' bremst ab, 'l' gleichmaessig, 'b' schwingt ueber
//   ], { nach: (p, u) => … })                                   nach: letzte Handgriffe je Einzelbild (Wippen, Drehung um die eigene Achse …)
// Felder einer Haltung stehen in rig.js bei pose(). Winkel im Bogenmass, Laengen in Kacheln, linke Seite = +x, Blick nach +z.
import { CLIPS } from './clips.js';
import { K, S, C } from './rig.js';

export { K, S, C };
export const PI = Math.PI, A = { arm: 1 };
const EASE = { s: t => t * t * (3 - 2 * t), i: t => t * t * t, o: t => 1 - (1 - t) ** 3, l: t => t, b: t => { const s = 1.6; t -= 1; return t * t * ((s + 1) * t + s) + 1; } };
// Tiefe Abschrift einer Haltung (Zahlen, Listen, einfache Felder). Beim Laden laeuft das einige hunderttausend Mal, structuredClone kostet das Mehrfache
export const kopie = v => { if (v === null || typeof v !== 'object') return v; if (Array.isArray(v)) { const n = v.length, r = new Array(n); for (let i = 0; i < n; i++) r[i] = kopie(v[i]); return r; } const r = {}; for (const k in v) r[k] = kopie(v[k]); return r; };
// Haltungen mischen: Zahlen und Listen gleiten, Werkzeuge feldweise. Fehlt etwas auf einer Seite, gilt die andere
export function misch(a, b, t) {
  if (a === null || a === undefined) return kopie(b); if (b === null || b === undefined) return kopie(a); if (typeof a === 'number') return typeof b === 'number' ? a + (b - a) * t : t < 0.5 ? a : b;
  if (Array.isArray(a)) { const n = Math.max(a.length, b.length), r = []; for (let i = 0; i < n; i++) r.push(misch(a[i] ?? (i < 3 ? 0 : a.length > b.length ? a[i] : b[i]), b[i] ?? (i < 3 ? 0 : a.length > b.length ? a[i] : b[i]), t)); return r; }
  if (typeof a === 'object') { const r = {}; for (const k in a) r[k] = misch(a[k], b[k], t); for (const k in b) if (!(k in a)) r[k] = misch(undefined, b[k], t); return r; } return t < 0.5 ? a : b;
}
const FELD = ['pel', 'pelR', 'tor', 'head', 'aL', 'aR', 'hL', 'hR', 'eL', 'eR', 'fL', 'fR', 'kL', 'kR', 'tr', 'tl', 'x1', 'x2', 'x3', 'cape', 'skirt', 'robe'];
const lege = (p, d) => { for (const k in d) p[k] = k === 'tr' || k === 'tl' ? { ...(p[k] || {}), ...kopie(d[k]) } : kopie(d[k]); };

export const huten = {};
export function hut(id, dur, G, o) { huten[id] = G; CLIPS[id] = { id, dur, loop: true, n: Math.max(16, Math.min(24, Math.round(dur * 12))), f: (p, u) => G(p, u), arm: 1, ...o }; return id; }
export function folge(id, dur, hit, G, keys, o = {}) {
  const f = (p, u) => {
    let i = 0; while (i < keys.length && u > keys[i][0]) i++; const vor = i ? keys[i - 1] : [0, 's', o.von || {}], nun = keys[i] || [1, 's', o.bis || {}], t = (u - vor[0]) / Math.max(1e-6, nun[0] - vor[0]);
    const a = {}, b = {}, basis = { ...p }; for (const k of FELD) basis[k] = kopie(p[k]); G(basis, 0); for (const k of FELD) a[k] = b[k] = basis[k]; /* misch() und lege() lassen ihre Vorlagen heil */ lege(a, vor[2]); lege(b, nun[2]);
    const e = EASE[nun[1]](Math.max(0, Math.min(1, t))); for (const k of FELD) p[k] = misch(a[k], b[k], e); o.nach?.(p, u);
  };
  CLIPS[id] = { id, dur, hit, loop: false, n: Math.max(16, Math.min(26, Math.round(dur * 22))), f, arm: 1, ...(o.n ? { n: o.n } : null) }; return id;
}
// Fuesse: links x,z · rechts x,z · Drehung nach aussen
export const stand = (lx, lz, rx, rz, ly = 0.15, ry = -0.5, l = 0, r = 0) => ({ fL: [lx, 0.052 + l, lz, l * 2, ly], fR: [rx, 0.052 + r, rz, r * 2, ry] });
