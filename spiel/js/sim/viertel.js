// Viertel: Wo im Dorf ist Leben? Gruppen eigener Häuser und Treffbauten, ihre Mitte, die Dorfplätze und die Bänke am Haus.
// Alles hier folgt aus dem Stand der Welt. viertel() hängt nur an den eigenen Bauten und der Karte, also an p.bver: Was sich dazwischen ändert (Bäume, Pfade, fremde Bauten, Mauern), prüft erst, wer hinwill (frei() in musse.js). Sonst wiche ein geladener Stand ab.
import { VIERTEL, BANK, PLATZ } from '../data/musse.js';
import { TER } from '../data/terrain.js';
import { BLD } from '../data/buildings.js';
import { SPOTS } from '../data/spots/index.js';
import { hash2 } from '../core/rng.js';
import { hyp } from './unit.js';

const { sin, cos, min, max, PI } = Math, TREFF = new Set(VIERTEL.treff), VOR = VIERTEL.mitte;
const tuerVon = (w, b) => { const [x, z] = SPOTS[b.t]?.door || [0, BLD[b.t].s[1] / 2 + 0.5]; return w.toWorld(b, x, z); }; // wo die Tür am Haus sitzt. w.door() weicht aus, wenn davor gebaut wird, und das geschieht auch ohne eigenen Neubau
const fern = (b, x, z) => hyp(max(b.x - x, 0, x - b.x - b.w), max(b.z - z, 0, z - b.z - b.d)); // Abstand zur Grundfläche

// Rückgabe { Q: Viertel, das größte zuerst, gilt(x, z): hier darf ein Platz liegen, platz: Dorfplätze [x, z] }
export function viertel(w, p, k, tuer) {
  const eigen = w.blds.filter(b => b.pl === p.id && b.prog >= 1 && !b.att).sort((a, b) => a.id - b.id), L = eigen.filter(b => b.t === 'house' || TREFF.has(b.t)), Q = [];
  for (const b of L) { // wer an zwei Gruppen grenzt, verbindet sie
    const nah = Q.filter(q => q.L.some(c => hyp(c.cx - b.cx, c.cz - b.cz) <= VIERTEL.nah)), q = nah[0] || { L: [] }; if (!nah.length) Q.push(q); q.L.push(b); for (const r of nah.slice(1)) { q.L.push(...r.L); Q.splice(Q.indexOf(r), 1); }
  }
  for (const q of Q) { q.H = q.L.filter(b => b.t === 'house'); const M = VOR.map(t => q.L.find(b => b.t === t)).find(Boolean), [x, z] = M ? tuerVon(w, M) : [0, 1].map(i => q.H.reduce((s, b) => s + tuerVon(w, b)[i], 0) / q.H.length); q.x = x; q.z = z; }
  Q.sort((a, b) => b.L.length - a.L.length || a.L[0].id - b.L[0].id); Q.length = min(Q.length, VIERTEL.hoechstens);
  const H = L.filter(b => b.t === 'house'), gilt = (x, z) => hyp(x - tuer[0], z - tuer[1]) <= VIERTEL.burg || H.some(b => hyp(b.cx - x, b.cz - z) <= VIERTEL.haus), platz = [];
  for (const q of Q) { if (hyp(q.x - tuer[0], q.z - tuer[1]) < VIERTEL.anger || q.H.length < 2) continue; // vor der Burg liegt schon der Anger
    const soll = q.H.length >= 5 ? 3 : 2, vorher = platz.length; for (const r of [2.6, 3.8, 5.2, 6.8, 8]) for (let i = 0; i < 12 && platz.length - vorher < soll; i++) { const a = i * PI / 6 + q.L[0].id, x = Math.floor(q.x + sin(a) * r) + 0.5, z = Math.floor(q.z + cos(a) * r) + 0.5; if (platz.every(c => hyp(c[0] - x, c[1] - z) > 5) && eben(w, x, z) && eigen.every(b => fern(b, x, z) > 1.3 && hyp(tuerVon(w, b)[0] - x, tuerVon(w, b)[1] - z) > 1.9)) platz.push([x, z]); }
  }
  return { Q, gilt, platz };
}
const NASS = new Set([TER.DEEP, TER.SHALLOW, TER.MARSH, TER.DIRT, TER.ROCK]);
function eben(w, x, z) { for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) if (!w.inside(x + a, z + b, 3) || NASS.has(w.map.ter[w.idx(x + a, z + b)])) return false; return true; }

// ---------- Zu Fuß ----------
// Wie weit ist es wirklich? Liegt ein Felsrücken, eine Mauer oder ein Feld dazwischen, sind zwanzig Kacheln Luftlinie leicht sechzig zu Fuß, und niemand geht dafür zur Andacht.
// fuss(w, Kachel, Spieler, r) liefert d(Kachel) in Kacheln Weg, 99 = weiter als r. Behalten wird das Ergebnis nur bis zur nächsten Änderung am Wegenetz (nav.stand)
const EIMER = [0, 1, 2, 3].map(() => new Int32Array(1024)), VOLL = [0, 0, 0, 0]; let FREI = new Uint8Array(1024);
const legt = (k, i) => { let E = EIMER[k]; if (VOLL[k] === E.length) { EIMER[k] = new Int32Array(E.length * 2); EIMER[k].set(E); E = EIMER[k]; } E[VOLL[k]++] = i; };
export function fuss(w, von, pl, r) {
  const F = w._fuss?.ver === w.nav.stand ? w._fuss : (w._fuss = { ver: w.nav.stand, M: new Map() }), key = (von * 256 + r) * 64 + pl + 1, alt = F.M.get(key); if (alt) return alt; if (F.M.size > 150) F.M.delete(F.M.keys().next().value);
  // Ein Rand von einer Kachel ringsum bleibt gesperrt, dann muss beim Ausbreiten niemand nach der Kante fragen
  const N = w.N, n = w.nav, solid = n.solid, B = 2 * r + 3, x0 = von % N - r - 1, z0 = (von / N | 0) - r - 1, D = new Uint8Array(B * B).fill(255), weit = min(250, 2 * r), ax = max(1, -x0), az = max(1, -z0), bx = min(B - 1, N - x0) - 1, bz = min(B - 1, N - z0) - 1;
  if (FREI.length < B * B) FREI = new Uint8Array(B * B); else FREI.fill(0, 0, B * B); const T = FREI; for (let z = az; z <= bz; z++) for (let x = ax, i = (z + z0) * N + x + x0, j = z * B + x; x <= bx; x++, i++, j++) { const s = solid[i]; if (s === 0 || s === 2 && n.pass(i, pl)) T[j] = 1; }
  VOLL.fill(0); D[(r + 1) * B + r + 1] = 0; legt(0, (r + 1) * B + r + 1); for (let c = 0, leer = 0; c <= weit && leer < 4; c++) { // Eimer je Entfernung: halbe Kacheln, gerade 2, schräg 3
    const e = c & 3, g = c + 2, s = c + 3, G = g & 3, S = s & 3; leer = VOLL[e] ? 0 : leer + 1; for (let k = 0; k < VOLL[e]; k++) {
      const i = EIMER[e][k]; if (D[i] !== c) continue; const o = T[i + 1], u = T[i + B], l = T[i - 1], h = T[i - B];
      if (o) { if (D[i + 1] > g) { D[i + 1] = g; legt(G, i + 1); } if (u && D[i + 1 + B] > s && T[i + 1 + B]) { D[i + 1 + B] = s; legt(S, i + 1 + B); } if (h && D[i + 1 - B] > s && T[i + 1 - B]) { D[i + 1 - B] = s; legt(S, i + 1 - B); } }
      if (l) { if (D[i - 1] > g) { D[i - 1] = g; legt(G, i - 1); } if (u && D[i - 1 + B] > s && T[i - 1 + B]) { D[i - 1 + B] = s; legt(S, i - 1 + B); } if (h && D[i - 1 - B] > s && T[i - 1 - B]) { D[i - 1 - B] = s; legt(S, i - 1 - B); } }
      if (u && D[i + B] > g) { D[i + B] = g; legt(G, i + B); } if (h && D[i - B] > g) { D[i - B] = g; legt(G, i - B); }
    } VOLL[e] = 0;
  }
  const f = i => { const x = i % N - x0, z = (i / N | 0) - z0; if (x < 1 || z < 1 || x > B - 2 || z > B - 2) return 99; const v = D[z * B + x]; return v === 255 ? 99 : v / 2; }; F.M.set(key, f); return f;
}

// Kacheln Weg von der Tür des Hauses b zu einer Kachel, 99 = weiter als sechzig. Hin und zurück ist gleich weit, darum genügt je Haus eine Karte für alle, die dorthin wollen
export const bisTuer = (w, b, pl) => { const [x, z] = w.door(b); return fuss(w, w.idx(x, z), pl, 60); };

// ---------- Bank am Haus ----------
// Rechnung und Bild fragen dieselbe Funktion, sonst säße jemand in der Luft. { x, z, y, yaw } oder null: kein Platz dafür
// Gefragt wird in jedem Takt für jedes Haus. Behalten wird die Antwort bis zur nächsten Änderung am Wegenetz; Bäume wachsen und fallen, ohne dass es davon weiß, die zählen immer frisch
export function bankAm(w, b) {
  if (b.t !== 'house' || b.prog < 1 || b.gone) return null; const M = b._bank, ver = w.nav.stand; let R = M?.r; if (!M || M.ver !== ver || M.lvl !== b.lvl || M.rot !== b.rot) { R = bankplatz(w, b); b._bank = { ver, lvl: b.lvl, rot: b.rot, r: R }; } if (!R) return null; for (const i of R.K) if (w.treeAt[i] >= 0) return null; return R;
}
function bankplatz(w, b) {
  if (hash2(b.id, 31, 7) >= BANK.anteil || BANK.nicht[b.lvl || 0]?.includes((b.v || 0) % 12)) return null; const y = [], K = [];
  for (const dx of [-BANK.lang / 2, BANK.lang / 2]) for (const dz of [-0.1, 0.35]) { const [x, z] = w.toWorld(b, BANK.x + dx, BANK.z + dz), i = w.idx(x, z); if (!w.inside(x, z, 1) || w.nav.solid[i] || w.occ[i] || w.wk[i] || w.moat[i]) return null; if (!K.includes(i)) K.push(i); y.push(w.hAt(x, z)); }
  if (max(...y) - min(...y) > 0.14) return null; const [x, z] = w.toWorld(b, BANK.x, BANK.z); return { x, z, y: (max(...y) + min(...y)) / 2, yaw: b.rot * PI / 2, K };
}
// Kacheln unter den Bänken: Die Wegsuche geht darum herum (belege() in gasse.js)
export function bankKacheln(w) { const L = []; for (const b of w.blds) { const B = b.t === 'house' && bankAm(w, b); if (B) L.push(w.idx(B.x, B.z)); } return L; }
// Sitzt er gerade auf einer Bank statt auf einem Hocker? Vor dem Haus, vor dem Wirtshaus, vor der Bühne
const BANKEN = new Set(['bank', 'schank', 'parkett']);
export function sitztAufBank(w, u) { const q = u.q?.[0]; if (!q || q[0] !== 'do' || !(q[4] > 0) || q[6] === undefined) return false; const b = w.bld(q[4] >> 4), P = b && (PLATZ[w.pl[b.pl]?.bauweise + ':' + b.t] || PLATZ[b.t]); return !!P && BANKEN.has(P[q[4] & 15]?.[0]); }
