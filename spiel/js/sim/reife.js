// Reife auf Feldern und in Gärten: Jeder Baum, jeder Stock und jeder Streifen Korn hat seine eigene. Was gepflückt oder gemäht ist, wächst sofort wieder nach, während nebenan noch geerntet wird. Geerntet wird nur, was reif ist, und zwar in der Reihenfolge, in der es reif wurde.
// Wie viel ein Garten im Jahr trägt, entscheidet weiter b.grow (jobs.js, tickBuilding). Hier steht nur, wann was wie weit ist, und die Erntenden warten im Ausnahmefall darauf. Beim Weizen bestimmt die Reife selbst, wann gemäht wird.
// b.reif, darf fehlen (alter Spielstand): { v: [0 … 1 je Gruppe oder Streifen, -1 = nicht gesät], p: Bits der Gruppen, die noch gepflückt werden, o: Bits der angebrochenen Stücke (wird sie weggeholt, macht die Nächste dort weiter), l: [Gruppe, so weit ist sie gepflückt, so weit war sie es schon, als sie neu begann], bei zwei Pflückern beide hintereinander }
// Gruppen: was bei einem Schritt der Ernte leer wird, in der Reihenfolge der Ernte (PFLUECKT). Streifen: was der Sämann von einem Platz aus sät (SAAT)
import { PFLUECKT, SAAT, REIFT } from '../data/gewerke-hof.js';
import { SCHLEIFE } from '../data/gewerke.js';
import { BLD } from '../data/buildings.js';
import { SEASON, YEAR } from '../data/balance.js';
import { amWerk, schrittNr } from './gewerk.js';
import { himmel } from './tageslauf.js';

const { max, min, floor, ceil } = Math, GRUPPEN = {}; for (const t in PFLUECKT) GRUPPEN[t] = PFLUECKT[t].flatMap((S, s) => Object.keys(S).map(i => ({ s, i: +i, o: S[i] })));
export const gruppen = t => GRUPPEN[t], KURZ = 0.28; // KURZ: so hoch steht die Wintersaat
const HAST = 530, stueckJe = b => { const j = BLD[b.t].job; return Object.values(j.out)[0] / j.trip; }; // HAST: schneller als in so vielen Takten wird nie etwas reif, auch wenn es eilt. Dann wartet sie lieber einen Augenblick
const gaenge = (w, b) => { const L = []; for (const id of b.ws || []) { const u = w.unit(id), q = u && amWerk(u); if (q && floor(q.k / 1000) === 2) L.push({ s: floor(q.k / 100) % 10, i: q.k % 100, q }); } return L; }; // wer gerade erntet, jeder an seinem Stück
export const angefangen = (K, n) => { const j = K.l ? K.l.findIndex((m, i) => i % 3 === 0 && m === n) : -1; return j < 0 ? null : [K.l[j + 1], K.l[j + 2]]; }; // so weit ist die Gruppe n gepflückt, so weit war sie es schon
const naechstes = b => stueckJe(b) - ceil((b.left || 0) / BLD[b.t].job.trip); // das Stück, das der nächste Gang erntet

// Stand, auch ohne Eintrag
export function reife(w, b) {
  if (b.reif) return b.reif; const G = GRUPPEN[b.t], g = b.grow || 0; if (!G) return { v: SAAT.map(() => (b.ph === 2 ? 1 : b.ph === 1 ? (winterruhe(w) ? min(g, KURZ) : g) : -1)), p: 0 };
  if (b.ph !== 2) return { v: G.map(() => g), p: 0 }; const c = naechstes(b), L = gaenge(w, b); let p = 0; const v = G.map((q, n) => { if (q.s >= c) return 1; if (L.some(l => q.s === l.s && q.i >= l.i)) { p |= 1 << n; return 1; } return 0; }); return { v, p };
}

export const mittel = (w, b) => { const V = reife(w, b).v; return V.reduce((n, v) => n + max(0, v), 0) / V.length; }; // so weit steht das Ganze, für die Tafel

// ---------- Obst, Wein, Hopfen ----------
export const pflueckbar = (w, b, s) => { const K = reife(w, b); return !!(K.o >> s & 1) || GRUPPEN[b.t].every((q, n) => q.s !== s || K.v[n] >= 1); };
// Ein Gang beginnt. Rückgabe: Nummern der Schritte, bei denen nichts mehr hängt
export function pflueckt(w, b, s) { const K = (b.reif ||= reife(w, b)), leer = []; K.o = (K.o || 0) | 1 << s; GRUPPEN[b.t].forEach((q, n) => { if (q.s !== s) return; K.p &= ~(1 << n); if (K.v[n] >= 1) K.p |= 1 << n; else leer.push(q.i); }); return leer; }
// Welches Stück nimmt er sich? c, es sei denn, dort pflückt schon jemand: Dann eines, das liegen blieb
export const stueckFrei = (w, b, c) => { const L = gaenge(w, b), K = reife(w, b); return L.some(l => l.s === c) ? [0, 1, 2, 3].find(s => K.o >> s & 1 && !L.some(l => l.s === s)) ?? c : c; };
// Anteil eines Schritts, so wie das Bild ihn zählt: beim Pflücken Griff für Griff, beim Ablesen (griff) stetig
const griffe = (a, t) => { const [lang, trifft] = SCHLEIFE[a]; return t < trifft ? 0 : floor((t - trifft) / lang) + 1; }, gepflueckt = q => (q.an === 'griff' || !SCHLEIFE[q.an] ? 1 - q.rest / q.n : griffe(q.an, q.n - q.rest + 1) / max(1, griffe(q.an, q.n)));
// Jeden Takt. rate: so viel wächst b.grow gerade je Takt
export function obstReift(w, b, G, rate) {
  const K = (b.reif ||= reife(w, b)), Q = GRUPPEN[b.t]; if (K.p) for (const L of gaenge(w, b)) Q.forEach((q, n) => {
    if (!(K.p >> n & 1) || q.s !== L.s) return; const j = K.l ? K.l.findIndex((m, i) => i % 3 === 0 && m === n) : -1;
    if (q.i < L.i || q.i === L.i && L.q.rest <= 1) { K.p &= ~(1 << n); K.v[n] = 0; if (j >= 0) K.l.splice(j, 3); if (!K.l?.length) K.l = 0; if (!Q.some((o, m) => o.s === q.s && K.p >> m & 1)) K.o &= ~(1 << q.s); }
    else if (q.i === L.i && L.q.dran && L.q.n) { const f = gepflueckt(L.q); if (j < 0) { K.l = [...(K.l || []), n, f, 0]; return; } if (f < K.l[j + 1] - 0.05) K.l[j + 2] = K.l[j + 1]; K.l[j + 1] = max(K.l[j + 1], f); }
  });
  if (!b.ws?.length) return; const c = b.ph === 2 ? naechstes(b) : 0, T = b.ph === 2 ? 0 : (1 - (b.grow || 0)) / rate; // T: so lange dauert es mindestens, bis wieder gepflückt wird
  for (let n = 0; n < Q.length; n++) if (K.v[n] < 1 && !(K.p >> n & 1)) { const bis = Q[n].s < c ? Infinity : T + (Q[n].s - c) * G.gang; K.v[n] = min(1, K.v[n] + max(1 / G.reift, min(1 / HAST, (1 - K.v[n]) / max(1, bis)))); }
}

// ---------- Weizen ----------
export const streifen = (x, z) => { const h = z > 0 ? 1 : 0, i = x < 0.4 ? 0 : x < 2.35 ? 1 : 2; return h * 3 + (h ? 2 - i : i); }; // zu welchem Streifen gehört ein Halm, örtlich
const haelfte = h => [0, 1, 2].map(i => h * 3 + i), bisWinter = w => { if (w.time().season === 3) return 0; if (w.opt.tagebuch || w.flags?.kal) return Infinity; return 3 * SEASON - w.time().f * YEAR; };
// Im Winter und unter Schnee ruht das Korn. Was vor dem Winter nicht mehr reif würde, bleibt als Wintersaat kurz
export const winterruhe = w => w.time().season === 3 || himmel(w).schnee;
const wirdNoch = w => !winterruhe(w) && bisWinter(w) > (1 - KURZ) * REIFT.korn[0] + REIFT.reserve;
const steigt = (w, v) => v >= 0 && v < 1 && !himmel(w).schnee && (v < KURZ - 1e-6 || (v < KURZ + 1e-6 ? wirdNoch(w) : !winterruhe(w)));
export const ruht = (w, b) => !!b.reif && b.reif.v.some(v => v < 1 && (v >= 0 || winterruhe(w))) && !b.reif.v.some(v => steigt(w, v)); // nichts Unreifes kommt gerade weiter. Ein leerer Acker ruht nur im Winter, sonst wird er bestellt
export const ungesaet = b => (b.reif ? [0, 1, 2, 3, 4, 5].filter(c => b.reif.v[c] < 0) : []);
// Kann diese Hälfte gemäht werden, bis er mit der Sense dort ist? spaet: die zweite Hälfte bei zweien, zu der kommt er erst nach der ersten
export const ANWEG = 33; const DANACH = 185;
export const halbeReif = (b, h, spaet = false, bis = spaet ? DANACH : ANWEG) => !b.reif || haelfte(h).every(c => b.reif.v[c] >= 1 - bis / kornZeit(b) - 1e-9);
export const raeume = (b, h) => { const K = b.reif; for (const c of haelfte(h)) K.v[c] = -1; }, kornZeit = b => REIFT.korn[b.ws.length > 1 ? 1 : 0];
export function kornReift(w, b, G) {
  const K = (b.reif ||= reife(w, b)); if (b.ph === 2 && b.korn) for (const h of [0, 1]) if (b.korn.v[h] === 2 && !b.korn.n?.[h]) { (b.korn.n ||= [0, 0])[h] = 1; raeume(b, h); } // die Garbe ist fort, hier kann wieder gesät werden
  for (const id of b.ws || []) { const u = w.unit(id), q = u && u.inb === b.id && amWerk(u), s = q && q.dran && q.k < 1000 && schrittNr(G, q.k); if (s?.a === 'sow' && q.n - q.rest >= q.n * 0.6) { const c = +s.p.slice(4); if (K.v[c] < 0) K.v[c] = 0; } }
  if (!b.ws?.length) return; const f = min(1 / REIFT.kurz, (w.flags.grow || 1) / kornZeit(b));
  for (let c = 0; c < 6; c++) { const v = K.v[c]; if (!steigt(w, v)) continue; const n = min(1, v + f); K.v[c] = v < KURZ && n >= KURZ && !wirdNoch(w) ? KURZ : n; }
}
