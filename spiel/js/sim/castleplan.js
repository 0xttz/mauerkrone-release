// Burgplaene (js/data/castles.js) in eine Welt setzen: drehen, ans Gelaende anpassen, Ring schliessen, in ausfuehrbare Schritte zerlegen.
// Rein, ohne Zufall, aendert die Welt nicht. Darf jederzeit erneut laufen: Vorhandenes wird erkannt, Luecken (auch nach einer Belagerung) werden neu geschlossen.
//
// planSteps(world, pl, id, rot) -> Liste, sortiert nach Phase (1..5) und sinnvoller Reihenfolge. Koordinaten = Weltkacheln, x/z = linke obere Ecke:
//   { k: 'b', b: Typ, ph, x, z, rot, cost, rank, alt?, form? }   Gebaeude, Treppe, Bruecke, Falle, Geschuetz, Kessel. alt: gleich grosser Ersatz ohne Rang, form: Gestalt des Turms oder Tors (docs/BURGEN.md)
//   { k: 'wall', b: 'palisade'|'wallLow'|'wall'|'pitchline', ph, pts: [[x,z], …], cost, rank }   Linienbau, Kachelliste wie cmd 'wall' sie will. Kacheln, auf
//                                                                denen schon ein Turm steht oder der Fels noch zu steil ist, sind enthalten; canWall() siebt sie aus
//   { k: 'moat', b: 'moat', ph, pts, cost, rank }                Graben (wird nur abgesteckt; ausheben mit order o:'dig')
//   { k: 'guard', u: Truppe, n, ph, x, z, up, cost }             Wachposten; up: 1 = oben auf Mauer/Turm (order o:'move', up:1)
//   { k: 'zone', id: 'town'|'yard'|'court', ph: 0, x0, z0, x1, z1 }  Flaeche innerhalb der Mauern (Grenzen einschliesslich)
//   steps.info = { id, rot, extra, lost: [Typen], moved, open, dry, cost }   open: der Ring war nicht zu schliessen; dry: Graben weggelassen, er haette die eigenen Leute ausgesperrt
// stepState(world, pl, schritt) -> { st: 'done'|'ready'|'poor'|'wait'|'rank'|'no', cmd?, cost?, why? }; bei 'ready' ist cmd direkt fuer world.cmd()
// nextStep(world, pl, steps, phase) -> erster offener Schritt bis zu dieser Phase samt Zustand, oder null
// bestRot(world, pl, id) -> 0..3: Front zum wahrscheinlichsten Anmarsch, wenig Verlust am Gelaende
// freeSpot(world, pl, steps, typ) -> [x, z, rot] freier Bauplatz in den Stadtflaechen (Gassen, Tore und Treppen bleiben frei) oder null
import { BLD, WALLS } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { CASTLES } from '../data/castles.js';
import { planformen } from '../data/turmformen.js';
import { TER, MAX_SLOPE, BUILD_SLOPE } from '../data/terrain.js';
import { WALL_MAX, WATER_Y } from '../data/balance.js';
import { abschnitt } from './mauerwuchs.js';
import { ebne } from './ebnen.js';
import { tilesOf } from './burgform.js';
export { tilesOf };

export const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]]; // Blickrichtung je Drehung
const PAD = 15, SEE = 3, PHASES = [1, 2, 3, 4, 5], KIND = { gate: 0, tower: 1, wall: 2, stairs: 3, bridge: 4, mount: 5, onwall: 6, trap: 7, moat: 8, guard: 9 };
const ALT = { towerRd: 'towerSq' }, NO = -99, TOP = 99;
// Form, die ein Schritt verlangt. Fehlt für den Rundturm der Rang, steht dort ein Viereckturm: Hauptturm und Rondell gibt es auch viereckig, alles andere wird der schlichte
export const wunschform = (s, t) => (!s.form || t === s.b || s.form === 'berg' || s.form === 'rondell' ? s.form : 'eck');
const rotPt = (x, z, r) => r === 1 ? [z, -x] : r === 2 ? [-x, -z] : r === 3 ? [-z, x] : [x, z]; // wie world.js
const dims = (t, r) => { const s = BLD[t].s; return r & 1 ? [s[1], s[0]] : [s[0], s[1]]; };
const isAtt = t => BLD[t].onTower || t === 'oil', isGate = b => !!(b && BLD[b.t].gate), isTop = b => !!(b && BLD[b.t].top);
// Ausweichplaetze, nach Abstand sortiert
const NEAR = []; for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) if ((x || z) && Math.abs(x) + Math.abs(z) <= 5) NEAR.push([x, z]); NEAR.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2);

// Kachel vor und hinter dem Durchgang eines Tores
function gateEnds(b) {
  const p = BLD[b.t].gate.pass, s = BLD[b.t].s, c = p[p.length >> 1][0], at = z => { const [x, y] = rotPt(c + 0.5 - s[0] / 2, z + 0.5 - s[1] / 2, b.rot); return [Math.floor(b.x + b.w / 2 + x), Math.floor(b.z + b.d / 2 + y)]; };
  return [at(s[1]), at(-1)];
}
const passAt = (b, x, z) => { const s = BLD[b.t].s, [a, c] = rotPt(x + 0.5 - b.x - b.w / 2, z + 0.5 - b.z - b.d / 2, (4 - b.rot) & 3), lx = Math.floor(a + s[0] / 2), lz = Math.floor(c + s[1] / 2); return BLD[b.t].gate.pass.some(q => q[0] === lx && q[1] === lz); };
// Treppe: [obere Kachel an der Mauer, Antritt am Boden]
const stairEnds = b => { const [dx, dz] = DIR[b.rot], u = [dx < 0 ? b.x + 1 : b.x, dz < 0 ? b.z + 1 : b.z]; return [u, [u[0] + dx, u[1] + dz]]; };
const footOf = b => { const [u] = stairEnds(b), [dx, dz] = DIR[b.rot]; return [u[0] - dx, u[1] - dz]; }; // Mauerkachel, an der sie lehnt
const touch = (g, b) => (Math.min(g.x + g.w, b.x + b.w) > Math.max(g.x, b.x) && (b.z === g.z + g.d || g.z === b.z + b.d)) || (Math.min(g.z + g.d, b.z + b.d) > Math.max(g.z, b.z) && (b.x === g.x + g.w || g.x === b.x + b.w));
// Gebiete faerben: ok(i) = begehbar. Liefert die Zahl der Gebiete, der Rand des Feldes gehoert dazu
function flood(M, lab, ok) {
  const A = M * M, q = new Int32Array(A); lab.fill(0); let L = 0;
  for (let s = 0; s < A; s++) {
    if (lab[s] || !ok(s)) continue; L++; let h = 0, n = 1; q[0] = s; lab[s] = L;
    while (h < n) { const i = q[h++], x = i % M; for (const j of [x < M - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + M < A ? i + M : -1, i - M]) if (j >= 0 && !lab[j] && ok(j)) { lab[j] = L; q[n++] = j; } }
  }
  return L;
}
class Heap {
  constructor() { this.a = []; this.f = []; this.n = 0; }
  push(v, f) { const { a, f: F } = this; let i = this.n++; while (i > 0) { const p = (i - 1) >> 1; if (F[p] <= f) break; a[i] = a[p]; F[i] = F[p]; i = p; } a[i] = v; F[i] = f; }
  pop() { const { a, f: F } = this, r = a[0], n = --this.n; if (n > 0) { const v = a[n], f = F[n]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && F[c + 1] < F[c]) c++; if (F[c] >= f) break; a[i] = a[c]; F[i] = F[c]; i = c; } a[i] = v; F[i] = f; } return r; }
}

// ---------- Plan lesen und vermessen (einmal je Plan, unabhaengig von der Welt) ----------
const cache = new Map();
export function readPlan(id) {
  let P = cache.get(id); if (P) return P; const C = CASTLES[id]; if (!C) return null;
  P = { id, C, r: 0, walls: [], blds: [], moats: [], guards: [], zones: [] };
  for (const s of C.steps) {
    if (s[0] === 'wall') P.walls.push({ k: s[1], ph: s[3], t: tilesOf(s[2]) }); else if (s[0] === 'moat') P.moats.push({ k: 'moat', ph: s[2], t: tilesOf(s[1]) });
    else if (s[0] === 'b') { const [w, d] = isAtt(s[1]) ? [1, 1] : dims(s[1], s[4]); P.blds.push({ o: P.blds.length, t: s[1], x: s[2], z: s[3], rot: s[4] & 3, ph: s[5], w, d, form: s[6]?.f }); }
    else if (s[0] === 'guard') P.guards.push({ u: s[1], n: s[2], x: s[3][0], z: s[3][1], ph: s[4] }); else if (s[0] === 'zone') P.zones.push({ id: s[1], q: s[2] });
  }
  for (const l of [...P.walls, ...P.moats]) for (const [x, z] of l.t) P.r = Math.max(P.r, Math.abs(x), Math.abs(z)); for (const b of P.blds) P.r = Math.max(P.r, -b.x, -b.z, b.x + b.w - 1, b.z + b.d - 1);
  const Q = P.Q = P.r + PAD, M = P.M = 2 * Q + 1, A = M * M, at = P.at = (x, z) => (z + Q) * M + x + Q, first = new Uint8Array(A).fill(9), lab = P.lab = new Int16Array(A);
  P.lay = new Map(); // Kachel -> Nummern der Mauerschritte, die sie bauen
  P.walls.forEach((l, n) => { if (l.k !== 'pitchline') for (const [x, z] of l.t) { const i = at(x, z), L = P.lay.get(i); first[i] = Math.min(first[i], l.ph); if (L) L.push(n); else P.lay.set(i, [n]); } });
  for (const b of P.blds) if (isTop(b)) for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) { const i = at(x, z); first[i] = Math.min(first[i], b.ph); }
  const bar = i => first[i] < 9; P.ends = new Set(); for (const i of P.lay.keys()) if ([1, -1, M, -M].filter(o => bar(i + o)).length < 2) P.ends.add(i); // gewollte freie Enden (Fluegelmauern)
  const nreg = flood(M, lab, i => !bar(i)), core = lab[at(0, 0)]; P.out = lab[0]; P.solo = new Set(); // solo: Mauerkacheln, die schon im Entwurf nichts trennen
  const sees = new Map(), adj = Array.from({ length: nreg + 1 }, () => new Set()), rep = new Int32Array(nreg + 1); for (let i = 0; i < A; i++) if (lab[i] && !rep[lab[i]]) rep[lab[i]] = i;
  for (let i = 0; i < A; i++) if (bar(i)) {
    const x = i % M, s = new Set(); for (let b = -SEE; b <= SEE; b++) for (let a = -SEE; a <= SEE; a++) { const l = x + a >= 0 && x + a < M ? lab[i + a + b * M] : 0; if (l > 0) s.add(l); }
    sees.set(i, s); if (s.size < 2) P.solo.add(i); for (const a of s) for (const b of s) if (a !== b) adj[a].add(b);
  }
  // Schalen von innen nach aussen: Kernhof, dann jeweils alle angrenzenden Hoefe dazu. Jede Schale muss fuer sich dicht sein. ph: ab wann ihre eigenen Mauern im Entwurf stehen
  const by = PHASES.map(ph => { const l = new Int16Array(A); flood(M, l, i => first[i] > ph); return l; }); P.shells = []; let set = new Set([core]);
  for (;;) {
    const own = new Uint8Array(A), dist = new Uint8Array(A).fill(255), src = new Int32Array(A).fill(-1), q = [];
    for (const [i, s] of sees) { let a = 0, b = 0; for (const l of s) if (set.has(l)) a = 1; else b = 1; if (a && b) { own[i] = 1; if (P.lay.has(i)) { dist[i] = 0; src[i] = i; q.push(i); } } }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % M; for (const [o, ok] of [[1, x < M - 1], [-1, x > 0], [M, 1], [-M, 1]]) { const j = i + o; if (ok && j >= 0 && j < A && dist[j] === 255) { dist[j] = dist[i] + 1; src[j] = src[i]; q.push(j); } } }
    P.shells.push({ set, own, dist, src, ph: 1 + by.findIndex(l => { const s = new Set([...set].map(r => l[rep[r]])); return rep.every((i, r) => r < 1 || set.has(r) || !s.has(l[i])); }) || 5 });
    const more = new Set(set); for (const a of set) for (const b of adj[a]) if (b !== P.out) more.add(b); if (more.size === set.size) break; set = more;
  }
  for (const b of P.blds) if (isGate(b)) { const [f, k] = gateEnds(b); b.f = lab[at(...f)]; b.k = lab[at(...k)]; } // welche Hoefe verbindet das Tor?
  P.main = P.blds.filter(b => isGate(b) && b.f === P.out).sort((a, b) => a.ph - b.ph)[0] || null; cache.set(id, P); return P;
}

// ---------- Probebau: der Plan im Gelaende. Alle Felder in Plankoordinaten (Mitte = Hauptburg, vor der Drehung) ----------
class Fit {
  constructor(w, pl, id, R, surroundings) {
    const P = this.P = readPlan(id), { M, Q } = P, A = M * M, N = this.N = w.N, S = w.pl[pl], K = w.bld(S.keep); this.w = w; this.pl = pl; this.R = R & 3; this.M = M;
    this.ox = K ? K.x + 4 : Math.floor(S.sx); this.oz = K ? K.z + 4 : Math.floor(S.sz); this.h = w.h.slice();
    this.wi = new Int32Array(A).fill(-1); this.back = new Int32Array(N * N).fill(-1); // Plankachel -> Weltkachel und zurueck
    this.nat = new Uint8Array(A); this.can = new Uint8Array(A);                       // von Natur aus unpassierbar / Mauer moeglich
    this.use = new Int16Array(A); this.wall = new Uint8Array(A); this.wet = new Uint8Array(A); this.lab = new Int16Array(A); // Bauteilnummer, Mauer, Graben (Phase), Gebiet
    this.own = new Uint8Array(A); this.tow = new Uint8Array(A); this.free = new Uint8Array(A); // in der Welt: eigene Mauer oder eigener Turm; Turm oder Tor des Plans; in der Welt begehbar
    this.hold = new Uint8Array(A); this.k = new Uint8Array(A); this.top = new Float32Array(A); // haelt das Gelaende fest, Mauerart, Hoehe des Wehrgangs
    this.parts = []; this.lost = []; this.moved = 0; this.open = false;
    this.add = new Map(); this.hint = new Set();                                       // Kacheln ausserhalb des Entwurfs -> { L: Mauerschritte, d: ab Phase }; Merkzettel aus dem Grundriss
    this.drop = new Set(); this.pal = new Set(); this.ban = new Set();                 // weggelassene Mauer; nur Palisade, weil niemand hinaufkaeme; Tuerme ohne Zugang
    // A row advances in the same world direction for every tile.
    const [dx, dz] = DIR[(this.R + 1) & 3];
    for (let z = -Q, p = 0; z <= Q; z++) {
      let [wx, wz] = this.wt(-Q, z);
      for (let col = 0; col < M; col++, p++, wx += dx, wz += dz) {
        if (wx < 0 || wz < 0 || wx >= N || wz >= N) continue;
        const i = wz * N + wx;
        this.wi[p] = i;
        this.back[i] = p;
      }
    }
    for (let p = 0; p < A; p++) { const i = this.wi[p]; if (i < 0) continue; const b = w.occ[i] && w.bld(w.occ[i]); this.own[p] = w.wk[i] ? w.wown[i] === pl : b && b.pl === pl && BLD[b.t].top ? 1 : 0; this.free[p] = !w.wk[i] && !w.moat[i] && (!w.occ[i] || w.nav.solid[i] !== 1) ? 1 : 0; }
    this.old = w.blds.filter(o => o.pl === pl && (o.t === 'stairs' || BLD[o.t].top)).map(o => { const b = this.fromWorld(o); if (b) b.y = o.y; return b; }).filter(Boolean); this.was = new Map(); // was schon steht, auch je Kachel
    for (const o of this.old) for (const p of this.cells(o)) this.was.set(p, o); this.bare();
    if (surroundings) {
      this.near = surroundings.near;
      this.comp = surroundings.comp;
      this.val = surroundings.val;
      this.visit = surroundings.visit;
    } else this.around();
  }
  // Baugrund wie in der Welt, noch ohne Bauteile
  bare() { const { w, wi } = this; this.use.fill(0); this.tow.fill(0); this.wall.fill(0); this.parts = []; for (let p = 0; p < wi.length; p++) { this.look(p); const i = wi[p], k = i >= 0 && w.wown[i] === this.pl ? w.wk[i] : 0; this.hold[p] = i >= 0 && (w.occ[i] || w.wk[i]) ? 1 : 0; this.k[p] = k; this.top[p] = k > 1 ? w.top[i] : NO; } for (const o of this.old) if (isTop(o)) for (const p of this.cells(o)) this.top[p] = TOP; else o.up = w.nav.deck[wi[this.P.at(...stairEnds(o)[0])]]; }
  wt(x, z) { const [a, b] = rotPt(x, z, this.R); return [this.ox + a, this.oz + b]; }
  xz(p) { return [p % this.M - this.P.Q, ((p / this.M) | 0) - this.P.Q]; }
  // Gebaeude nach Welt: linke obere Ecke und Drehung
  rect(b) { const [a, c] = this.wt(b.x, b.z), [e, f] = this.wt(b.x + b.w - 1, b.z + b.d - 1); return [Math.min(a, e), Math.min(c, f), (b.rot + this.R) & 3]; }
  // Gebaeude der Welt in Plankoordinaten, null ausserhalb des Fensters
  fromWorld(o) { const { back, N } = this, p = back[o.z * N + o.x], q = back[(o.z + o.d - 1) * N + o.x + o.w - 1]; if (p < 0 || q < 0) return null; const [a, c] = this.xz(p), [e, f] = this.xz(q), rot = (o.rot - this.R) & 3, [w, d] = dims(o.t, rot); return { t: o.t, rot, x: Math.min(a, e), z: Math.min(c, f), w, d }; }
  part(p) { return this.use[p] ? this.parts[this.use[p] - 1] : null; }
  *cells(b) { const { at } = this.P; for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) yield at(x, z); }
  some(b, f) { for (const p of this.cells(b)) if (f(p)) return true; return false; }
  slope(h, i) { const o = ((i / this.N) | 0) * (this.N + 1) + i % this.N, a = h[o], b = h[o + 1], c = h[o + this.N + 1], d = h[o + this.N + 2]; return Math.max(a, b, c, d) - Math.min(a, b, c, d); }
  tileH(h, i) { const o = ((i / this.N) | 0) * (this.N + 1) + i % this.N; return (h[o] + h[o + 1] + h[o + this.N + 1] + h[o + this.N + 2]) / 4; }
  look(p) {
    const i = this.wi[p], { N, w } = this; if (i < 0) { this.nat[p] = 1; this.can[p] = 0; return; } const x = i % N, z = (i / N) | 0, T = w.map.ter[i];
    this.nat[p] = T === TER.DEEP || x < 1 || z < 1 || x >= N - 1 || z >= N - 1 || this.slope(this.h, i) > MAX_SLOPE ? 1 : 0;
    this.can[p] = !this.nat[p] && w.inside(x, z, 3) && !w.occ[i] && T !== TER.SHALLOW && !w.moat[i] && !w.pitch[i] && (!w.wk[i] || w.wown[i] === this.pl) ? 1 : 0;
  }
  // Hoehe, auf die ein Bauteil einebnet
  ground(b) { const { N, h } = this, [x, z, rot] = this.rect(b), [a, c] = dims(b.t, rot); let s = 0, n = 0; for (let j = z; j <= z + c; j++) for (let k = x; k <= x + a; k++) { s += h[j * (N + 1) + k]; n++; } return Math.max(WATER_Y + 0.15, s / n); }
  // steiler Fels, den ein Bauteil einebnen koennte
  steep(p) { const i = this.wi[p]; return i >= 0 && !!this.nat[p] && this.w.map.ter[i] !== TER.DEEP && this.w.inside(i % this.N, (i / this.N) | 0, 3); }

  // ----- Umland -----
  // Gebiete ausserhalb des Fensters, die von Natur aus mit der Hauptburg zusammenhaengen. comp je Kachel, val je Gebiet: Groesse plus viel fuer jede Stelle,
  // von der Besuch kommt. Das jenseitige Flussufer zaehlt nicht, ein Talschluss ohne Ausgang nur wenig.
  around() {
    const { N, w, back, M } = this, S = N * N, F = w.nav.fixed, q = new Int32Array(S), near = this.near = new Uint8Array(S), C = this.comp = new Int32Array(S);
    const rim = i => { const p = back[i], x = p % M; return p < 0 || x === 0 || x === M - 1 || p < M || p >= M * M - M; }, fill = (s, ok, set) => { let h = 0, n = 1; q[0] = s; set(s); while (h < n) { const i = q[h++]; for (const j of [i + 1, i - 1, i + N, i - N]) if (ok(j)) { set(j); q[n++] = j; } } return n; };
    fill(this.oz * N + this.ox, j => !F[j] && !near[j], j => { near[j] = 1; });
    this.val = [0]; for (let s = 0; s < S; s++) if (near[s] && !C[s] && rim(s)) { const c = this.val.length; this.val.push(fill(s, j => near[j] && !C[j] && rim(j), j => { C[j] = c; })); }
    this.visit = visitors(w, this.pl).map(([x, z]) => z * N + x).filter(i => near[i]); for (const i of this.visit) if (C[i]) this.val[C[i]] += 1e5;
  }
  bar(p) { return this.wall[p] || this.nat[p] || this.own[p] || this.tow[p]; }
  // Hoefe und Aussenwelt faerben. Was ausserhalb des Fensters zusammenhaengt, bekommt dieselbe Farbe. out = Aussenwelt, leak = Kernhof offen,
  // yard = alles, was vom Kernhof aus durch eigene Tore erreichbar ist, ohne nach draussen zu gehen
  label() {
    const { M, P, lab, comp, val, wi, back } = this, n = flood(M, lab, p => !this.bar(p)), up = Array.from({ length: n + 1 }, (_, i) => i), v = new Float64Array(n + 1), root = l => { while (up[l] !== l) l = up[l]; return l; }, first = new Map();
    for (let k = 0; k < M; k++) for (const p of [k, (M - 1) * M + k, k * M, k * M + M - 1]) {
      const l = root(lab[p]), c = wi[p] >= 0 ? comp[wi[p]] : 0, f = first.get(c); if (!l || !c) continue;
      if (!f) { first.set(c, l); v[l] += val[c]; } else if (root(f) !== l) { v[root(f)] += v[l]; up[l] = root(f); }
    }
    for (const i of this.visit) if (back[i] >= 0 && lab[back[i]]) v[root(lab[back[i]])] += 1e5; for (let p = 0; p < lab.length; p++) if (lab[p]) { lab[p] = root(lab[p]); v[lab[p]] += 0.001; }
    const core = lab[P.at(0, 0)]; this.out = 0; this.leak = v[core] > 1000; for (let l = 1; l <= n; l++) if (l !== core && up[l] === l && v[l] > (this.out ? v[this.out] : 0)) this.out = l;
    const C = this.yard = new Set([core]), G = [...this.parts, ...this.old].filter(isGate).map(b => gateEnds(b).map(q => lab[P.at(...q)])); for (let more = true; more;) { more = false; for (const [a, b] of G) if (a && b && a !== this.out && b !== this.out && C.has(a) !== C.has(b)) { C.add(a); C.add(b); more = true; } } return lab;
  }
  // wie viele Gebiete sieht die Kachel im Umkreis r? 0, wenn keiner unserer Hoefe darunter ist
  splits(p, r) { const { M, lab } = this, s = new Set(), x = p % M; let c = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const l = x + a >= 0 && x + a < M ? lab[p + a + b * M] : 0; if (l) { s.add(l); if (this.yard.has(l)) c = 1; } } return c ? s.size : 0; }

  // ----- Teile setzen -----
  // steht dieses Teil schon (auch als Ersatztyp)?
  stands(b) { const [x, z, rot] = this.rect(b), o = this.w.inside(x, z) && this.w.bld(this.w.occ[z * this.N + x]); return !!o && o.pl === this.pl && o.x === x && o.z === z && o.rot === rot && (o.t === b.t || o.t === ALT[b.t]); }
  fits(b) {
    const { N, h } = this, open = !isTop(b), { Q } = this.P; if (b.x < 1 - Q || b.z < 1 - Q || b.x + b.w >= Q || b.z + b.d >= Q) return false;
    if (this.some(b, p => this.use[p] || this.nat[p] || (open && (this.wall[p] || this.wet[p])))) return false; if (this.stands(b)) return true;
    const [x, z, rot] = this.rect(b), [a, c] = dims(b.t, rot); let lo = 1e9, hi = -1e9; for (let j = z; j <= z + c; j++) for (let k = x; k <= x + a; k++) { const y = h[j * (N + 1) + k]; if (y < lo) lo = y; if (y > hi) hi = y; }
    return hi - lo <= (a * c <= 4 ? 1.6 : BUILD_SLOPE) && !this.w.canBuild(this.pl, b.t, x, z, rot, { free: true });
  }
  level(b) {
    const { N, h, hold, back } = this, [x, z, rot] = this.rect(b), [w, d] = dims(b.t, rot);
    if (w * d <= 1) return null;
    return ebne(h, N, { x, z, w, d }, this.ground(b), i => {
      const p = back[i];
      return p >= 0 ? hold[p] : this.w.occ[i] || this.w.wk[i];
    });
  }
  set(b) {
    const { N, back } = this, C = [...this.cells(b)]; this.parts.push(b); b.n = this.parts.length; for (const p of C) { this.use[p] = b.n; this.tow[p] = isTop(b) ? 1 : 0; this.wall[p] = 0; } if (this.stands(b)) { if (isTop(b)) for (const p of C) this.top[p] = TOP; return b; } for (const p of C) this.hold[p] = 0;
    const r = this.level(b);
    if (r) for (let j = r[1]; j <= r[3]; j++) for (let k = r[0]; k <= r[2]; k++) {
      const p = back[j * N + k];
      if (p >= 0) this.look(p);
    }
    for (const p of C) { this.hold[p] = 1; this.k[p] = 0; this.top[p] = isTop(b) ? TOP : NO; } return b;
  }
  unset(b) { for (const p of this.cells(b)) if (this.use[p] === b.n) this.use[p] = this.tow[p] = 0; this.parts[b.n - 1] = null; b.n = 0; }
  // Platz suchen: erst was schon steht, dann Wunschort, dann nahe Ausweichplaetze. Teile auf der Mauerlinie muessen auf ihr bleiben.
  seat(b0, off) {
    const { lay } = this.P, on = b => { let n = 0; for (const p of this.cells(b)) if (lay.has(p)) n++; return n; }, need = Math.min(2, on(b0)), L = [[0, 0], ...off].map(([a, c]) => ({ ...b0, x: b0.x + a, z: b0.z + c })), old = L.find(b => !this.some(b, p => this.use[p]) && this.stands(b)) || (isGate(b0) && this.adopt(b0)); if (old) return this.set(old);
    const b = L.find(b => on(b) >= need && this.fits(b)); if (b && b !== L[0]) this.moved++; return b ? this.set(b) : null;
  }
  // ein frueher verlegtes Tor wiedererkennen: eigenes Tor gleicher Art, das keinem anderen Tor des Plans entspricht
  adopt(b0) {
    let best = null, bd = 40; for (const o of this.old) if (o.t === b0.t) { const b = { ...b0, ...o }, d = Math.hypot(b.x - b0.x, b.z - b0.z); if (d < bd && !this.some(b, q => this.use[q]) && !this.P.blds.some(q => q.t === b.t && q.x === b.x && q.z === b.z)) { bd = d; best = b; } } return best;
  }
  // statt eines entfallenen Turms oder Tores laeuft die Mauer durch
  refill(b) { for (const p of this.cells(b)) if (this.P.lay.has(p) && this.can[p]) this.wall[p] = 1; }

  // ----- Ablauf -----
  // Erst der Grundriss im Endzustand, dann der Bauablauf Phase fuer Phase, so wie ihn die Welt erleben wird: jeder Turm ebnet Gelaende ein, jede Mauer haelt es fest
  run(quick) {
    this.draft(); if (quick) return this; const plan = this.parts.filter(Boolean), { lost, moved } = this;
    for (let n = 0; n < 9; n++) { this.lost = [...lost]; this.moved = moved; if (!this.build(plan)) break; } // nochmals ohne Tuerme und Wehrgaenge, die niemand erreichen kann
    this.waters(); this.fittings(); return this;
  }
  off(b) { if (BLD[b.t].tower) return NEAR; const o = []; for (let k = 1; k <= 7; k++) o.push(b.rot & 1 ? [0, k] : [k, 0], b.rot & 1 ? [0, -k] : [-k, 0]); return o; }
  draft() {
    const { P } = this; for (const f of [isGate, b => BLD[b.t].tower]) for (const b of P.blds) if (f(b) && !this.seat(b, this.off(b))) this.lost.push(b.t);
    for (const p of P.lay.keys()) if (this.can[p] && !this.use[p]) this.wall[p] = 1; for (let k = P.shells.length - 1; k >= 0; k--) this.close(P.shells[k], k, 5); this.nowhere(); this.gates(5); this.prune(); this.hint = new Set(this.extras());
  }
  extras() { return [...this.add.keys()].filter(p => this.wall[p]); }
  build(plan) {
    const { P } = this, n0 = this.pal.size + this.ban.size; this.h = this.w.h.slice(); this.add.clear(); this.bare();
    for (const ph of PHASES) {
      if (ph < 5 && !P.blds.some(b => b.ph === ph) && !P.walls.some(l => l.ph === ph)) continue; // nichts zu tun
      for (const f of [isGate, b => BLD[b.t].tower]) for (const b of plan) if (b.ph === ph && f(b) && (this.ban.has(b.o) || (!this.seat(b, []) && !this.seat(b, this.off(b))))) this.lost.push(b.t);
      this.soft = this.nat.slice(); let todo = P.blds.filter(b => b.t === 'stairs' && b.ph === ph).map(b => ({ ...b })); for (let n = 0; n < 5; n++) {
        this.raise(ph); for (let k = P.shells.length - 1; k >= 0; k--) if (P.shells[k].ph <= ph) this.close(P.shells[k], k, ph); this.raise(ph); this.gates(ph); if (!this.stairs(ph, todo)) break; todo = []; // eine Treppe kann das Ufer einebnen, an dem der Ring endet
      }
    }
    this.label(); if (this.leak) this.open = true; return this.pal.size + this.ban.size > n0;
  }
  // Mauern hochziehen, die bis Phase ph dran sind
  raise(ph) {
    for (const p of new Set([...this.P.lay.keys(), ...this.add.keys()])) {
      if (this.drop.has(p) || this.use[p] || !this.can[p]) continue; const q = this.pal.has(p) ? Math.min(1, this.kind(p, ph)) : this.kind(p, ph); if (!q) continue; this.wall[p] = 1; if (q <= this.k[p]) continue;
      this.k[p] = q; this.hold[p] = 1; this.top[p] = q > 1 ? this.tileH(this.h, this.wi[p]) + WALLS[q === 2 ? 'wallLow' : 'wall'].h + (q === 3 ? abschnitt(this.wi[p] % this.N, (this.wi[p] / this.N) | 0, this.w.map.seed ?? 0, this.w.pl[this.pl]?.bauweise).dh : 0) : NO;
      if (q > 1) for (const o of [1, -1, this.M, -this.M]) for (const s of [this.part(p + o), this.was.get(p + o)]) if (s && s.t === 'stairs' && this.P.at(...footOf(s)) === p) s.up = this.lift(s, s.y ?? this.ground(s)); // die Treppe waechst mit (world.lean)
    }
  }
  // Schale dicht machen: guenstigster Rundweg um die Hauptburg aus Mauer, Fels, Wasser und wenigen neuen Mauerkacheln
  close(Sh, k, ph) {
    const { P } = this; if (!Sh.own.some((o, p) => o && !this.bar(p))) return; const st = []; for (const b of this.parts) if (isGate(b) && Sh.set.has(b.k) && !Sh.set.has(b.f)) st.push(P.at(b.x + (b.w >> 1), b.z + (b.d >> 1)));
    if (!st.length) for (const [dx, dz] of [...DIR, [1, 1], [-1, 1], [1, -1], [-1, -1]]) { let best = -1, bv = -1e9; for (let p = 0; p < Sh.own.length; p++) if (Sh.own[p] && this.bar(p) && !this.nat[p]) { const [x, z] = this.xz(p), v = x * dx + z * dz; if (v > bv) { bv = v; best = p; } } if (best >= 0 && !st.includes(best)) st.push(best); }
    let L = null; for (const s of st) { const l = this.loop(s, Sh); if (l && (!L || l.c < L.c - 1e-6)) L = l; if (L && isGate(this.part(st[0]))) break; } if (!L) { if (k === 0) this.open = true; return; }
    // neue Kacheln gehoeren dieser und jeder weiteren Phase der Mauer nebenan. Steiler Fels auf dem Weg wird vorgemerkt: ebnet ihn etwas ein, wird nachgemauert
    for (const p of L.path) {
      if (this.nat[p] ? !this.steep(p) || P.lay.has(p) || this.add.has(p) : this.bar(p)) continue; const d = this.nat[p] && this.soft && !this.soft[p] ? ph + 1 : ph; if (d > 5) continue; // beim Mauern dieser Phase noch eben
      if (!this.nat[p]) { this.wall[p] = 1; this.drop.delete(p); } this.add.set(p, { L: [...new Set([...this.layers(p), ...this.like(Sh, p)])], d });
    }
  }
  // welchen Mauerschritten gehoert eine zusaetzliche Kachel? wie die naechste Kachel des Entwurfs
  like(Sh, p) { const s = Sh.src[p]; return s >= 0 ? this.P.lay.get(s) : [this.P.walls.findIndex(l => l.k !== 'pitchline')]; }
  // Rundweg von s nach s, der einen Strahl von der Hauptburg nach rechts ungerade oft kreuzt, also wirklich herumfuehrt
  loop(s, Sh) {
    const { M, P } = this, A = M * M, Q = P.Q, g = new Float32Array(A * 2).fill(1e9), from = new Int32Array(A * 2).fill(-1), done = new Uint8Array(A * 2), H = new Heap(), goal = s + A; g[s] = 0; H.push(s, 0);
    const cost = p => { const [x, z] = this.xz(p), k = Math.max(Math.abs(x), Math.abs(z)); if (k <= 4 || k >= Q) return 1e9; if (this.nat[p]) return 0.15; if (this.bar(p)) return Sh.own[p] ? 0.002 : this.wall[p] || this.use[p] ? 0.5 : 0.02; return this.can[p] ? (this.hint.has(p) ? 0.4 : 1) + 0.06 * Sh.dist[p] + (k <= 6 ? 9 : 0) + (Sh.set.has(P.lab[p]) ? 0.12 : 0) : 1e9; };
    while (H.n) {
      const n = H.pop(); if (done[n]) continue; done[n] = 1; if (n === goal) break; const up = n >= A ? A : 0, p = n - up, x = p % M, z = (p / M) | 0;
      for (const [o, ok] of [[1, x < M - 1], [-1, x > 0], [M, z < M - 1], [-M, z > 0]]) { if (!ok) continue; const q = p + o, c = cost(q); if (c >= 1e9) continue; const flip = z <= Q && ((o === 1 && x === Q - 1) || (o === -1 && x === Q)), m = q + (flip ? A - up : up); if (g[n] + c < g[m]) { g[m] = g[n] + c; from[m] = n; H.push(m, g[m]); } }
    }
    if (g[goal] >= 1e9) return null; const path = []; for (let n = goal; n >= 0; n = from[n]) path.push(n % A); return { path, c: g[goal] };
  }
  // begehbar fuer eigene Leute? Tore und Bruecken offen, Graeben und Gebaeude nicht
  way(p) {
    if (this.nat[p] || this.wall[p]) return false; const u = this.part(p); if (u) return u.t === 'bridge' || BLD[u.t].walk === 'open' || (u.t === 'stairs' && this.P.at(...stairEnds(u)[1]) === p) || (isGate(u) && passAt(u, ...this.xz(p)));
    return !this.wet[p] && !!this.free[p];
  }
  walkFrom(seeds, not = null) {
    const { M } = this, A = M * M, s = new Uint8Array(A), q = new Int32Array(A); let n = 0; const go = p => { if (!s[p] && this.way(p) && !(not && not(p))) { s[p] = 1; q[n++] = p; } }; for (const p of seeds) go(p);
    for (let h = 0; h < n; h++) { const p = q[h], x = p % M; if (x < M - 1) go(p + 1); if (x > 0) go(p - 1); if (p + M < A) go(p + M); if (p >= M) go(p - M); } return s;
  }
  home() { const { at } = this.P, L = []; for (let k = -5; k <= 5; k++) L.push(at(k, 5), at(k, -5), at(5, k), at(-5, k)); return this.walkFrom(L); }
  // Tore, die gegen Fels oder nirgendwohin fuehren, zumauern
  nowhere() { const { P } = this, L = this.label(); for (const b of [...this.parts]) if (isGate(b) && b.f !== b.k && !this.stands(b)) { const [f, k] = gateEnds(b), lf = L[P.at(...f)], lk = L[P.at(...k)]; if (!lf || !lk || lf === lk) { this.unset(b); this.refill(b); this.lost.push(b.t); } } }
  // jede Schale braucht, sobald sie dicht ist, ein Tor, das von draussen erreichbar ist, ohne erst durch die Burg zu laufen; sonst wird es verlegt
  gates(ph) {
    const { P } = this, L = this.label(), { out } = this, core = L[P.at(0, 0)], seeds = []; if (!out || this.leak) return; for (let p = 0; p < L.length; p++) if (L[p] === out) seeds.push(p);
    for (let k = P.shells.length - 1; k >= 0; k--) {
      const Sh = P.shells[k], In = new Uint8Array(L.length); if (Sh.ph > ph) continue; In[core] = 1; for (let p = 0; p < L.length; p++) { const l = L[p]; if (l && l !== out && !In[l] && Sh.set.has(P.lab[p])) In[l] = 1; }
      const W = this.walkFrom(seeds, p => In[L[p]]), good = b => { const [f, a] = gateEnds(b), pf = P.at(...f), pk = P.at(...a); return W[pf] && In[L[pk]] && this.near[this.wi[pk]] && this.way(pk); }; if (this.parts.some(b => isGate(b) && b.ph <= Sh.ph && good(b))) continue;
      const want = P.blds.filter(b => isGate(b) && Sh.set.has(b.k) && !Sh.set.has(b.f)).sort((a, b) => a.ph - b.ph)[0] || P.main; if (want) this.reseat({ ...want, ph: Math.min(want.ph, Sh.ph) }, good);
    }
  }
  reseat(want, good) {
    const { M } = this, C = [], X = want.x + want.w / 2, Z = want.z + want.d / 2, solid = p => this.wall[p] || this.use[p];
    for (let p = 0; p < this.wall.length; p++) if (this.wall[p]) { const [x, z] = this.xz(p); for (let r = 0; r < 4; r++) { const [lx, lz] = DIR[(r + 1) & 3]; if ([-2, -1, 1, 2].every(q => solid(p + lx * q + lz * q * M))) C.push([Math.hypot(x - X, z - Z) + (r === want.rot ? 0 : 5), x, z, r]); } }
    C.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3]); for (const t of want.t === 'gate2' ? ['gate2', 'gate1'] : [want.t]) for (const [, x, z, r] of C) {
      const [w, d] = dims(t, r), b = { ...want, t, rot: r, w, d, x: x - (w >> 1), z: z - (d >> 1) }, hit = new Set(); if (this.some(b, p => { const u = this.part(p); if (u) hit.add(u); return u && (isGate(u) || this.stands(u)); })) continue; // Tuerme duerfen weichen
      for (const u of hit) { this.unset(u); this.refill(u); } if (this.fits(b) && good(b)) { for (const u of hit) this.lost.push(u.t); this.set(b); this.moved++; const k = this.lost.indexOf(t); if (k >= 0) this.lost.splice(k, 1); return true; }
      for (const u of hit) this.set(u);
    } this.open = true; return false;
  }
  // lose Enden und abgehaengte Stuecke weglassen, die im Entwurf keine waren (etwa das Mauerstueck am anderen Ufer)
  prune() {
    const { P, M } = this, O = [1, -1, M, -M], keep = new Uint8Array(M * M), q = []; this.label(); for (let p = M; p < keep.length - M; p++) if (this.wall[p] && this.splits(p, SEE) > 1) { keep[p] = 1; q.push(p); }
    for (const b of this.parts) if (isTop(b)) { const hit = !P.lay.size || this.some(b, p => this.splits(p, SEE) > 1); b.loose = !hit; for (const p of this.cells(b)) { keep[p] = 1; if (hit) q.push(p); } }
    for (let h = 0; h < q.length; h++) for (const o of O) { const p = q[h] + o, b = this.part(p); if (!keep[p] && this.wall[p] && P.solo.has(p)) { keep[p] = 1; q.push(p); } else if (b && b.loose) { b.loose = false; for (const c of this.cells(b)) q.push(c); } }
    for (const b of [...this.parts]) if (b && b.loose && !this.stands(b)) { this.unset(b); this.lost.push(b.t); } const drop = p => { this.wall[p] = 0; this.add.delete(p); this.drop.add(p); }; for (let p = 0; p < keep.length; p++) if (this.wall[p] && !keep[p]) drop(p);
    for (let again = true; again;) { again = false; for (let p = M; p < keep.length - M; p++) if (this.wall[p] && !P.ends.has(p) && O.filter(o => this.wall[p + o] || isTop(this.part(p + o))).length < 2 && !O.some(o => this.nat[p + o] || this.nat[p + o + (Math.abs(o) === 1 ? M : 1)] || this.nat[p + o - (Math.abs(o) === 1 ? M : 1)]) && this.splits(p, 1) < 2) { drop(p); again = true; } }
  }
  // ----- Wehrgang -----
  layers(p) { return this.add.get(p)?.L || this.P.lay.get(p) || []; }
  // hoechste Mauerart einer Kachel nach Phase ph: 0 keine, 1 Palisade, 2 niedrig, 3 hoch
  kind(p, ph = 5) { let k = 0; for (const n of this.layers(p)) { const l = this.P.walls[n], q = WALLS[l.k].k; if (l.ph <= ph && q > k && q < 4) k = q; } return k; }
  // Tuerkachel eines Turms oder Tores, gewaehlt wie world.structLinks: Blickseite zuerst, geschuetzte Hoefe vor der Aussenwelt
  door(b) {
    const { back, wi, w: W } = this, [X, Z, rot] = this.rect(b), [w, d] = dims(b.t, rot), L = [], free = p => p >= 0 && !this.nat[p] && !this.wall[p] && !this.use[p] && !W.occ[wi[p]] && !W.wk[wi[p]] && W.moat[wi[p]] !== 2;
    for (let r = 0; r < 4; r++) { const [dx, dz] = DIR[(rot + (isGate(b) ? r + 2 : r)) & 3], n = dx ? d : w; for (let k = 0; k < n; k++) { const o = (n >> 1) + (k & 1 ? -((k + 1) >> 1) : k >> 1); if (o >= 0 && o < n) L.push(back[(dz ? (dz > 0 ? Z + d : Z - 1) : Z + o) * this.N + (dx ? (dx > 0 ? X + w : X - 1) : X + o)]); } }
    return L.find(p => free(p) && this.lab[p] !== this.out) ?? L.find(free) ?? -1;
  }
  // Hoehe des oberen Treppenabsatzes
  rise(b) { const o = this.stands(b) && this.was.get(this.P.at(b.x, b.z)); return o ? o.up : this.lift(b, this.ground(b)); }
  lift(b, y) { return y + 0.76 * Math.max(1.2, this.top[this.P.at(...footOf(b))] - y); }
  stairAt(p, r, ph) { const [dx, dz] = DIR[r], [a, b] = this.xz(p), x = a + dx, z = b + dz; return { t: 'stairs', rot: r, ph, x: Math.min(x, x + dx), z: Math.min(z, z + dz), w: dx ? 2 : 1, d: dz ? 2 : 1 }; }
  // Treppen der Phase setzen. todo: laut Entwurf; danach bekommt jedes Stueck Wehrgang ohne Aufgang eine eigene, zuletzt (Phase 5) wird es zur Palisade.
  stairs(ph, todo) {
    const { P, M, top } = this, O = [1, -1, M, -M], L = this.label(), inner = p => this.yard.has(L[p]), W = this.home(), n0 = this.parts.length;
    const foot = b => P.at(...footOf(b)), add = b => { b.up = this.rise(b); this.set(b); };
    const ok = b => { const [u, e] = stairEnds(b), pu = P.at(...u), pe = P.at(...e), m = foot(b); return this.wall[m] && top[m] > NO && inner(pe) && W[pe] && O.some(o => pe + o !== pu && this.way(pe + o)) && this.fits(b) && Math.abs(top[m] - this.rise(b)) <= WALL_MAX; };
    const clear = b => !this.some(b, p => O.some(o => { const u = this.part(p + o); return isGate(u) && passAt(u, ...this.xz(p + o)); })); // Durchfahrt frei lassen
    const find = (x, z, lim, test = null, list = null) => {
      let best = null, bd = lim; for (const o of this.old) if (o.t === 'stairs') { const b = { ...o, ph }, d = Math.hypot(b.x - x, b.z - z); if (d < bd && ok(b) && (!test || test(foot(b)))) { best = b; bd = d; } } if (best) return best; // schon gebaute zuerst
      if (list) {
        for (let idx = 0; idx < list.length; idx++) { const p = list[idx]; if (!this.wall[p]) continue; const [a, c] = this.xz(p), d = Math.hypot(a - x, c - z) + (this.kind(p, ph) < this.kind(p) ? 6 : 0); if (d >= bd) continue; for (let r = 0; r < 4; r++) { const b = this.stairAt(p, r, ph); if (ok(b) && clear(b)) { best = b; bd = d; break; } } }
      } else {
        for (let p = 0; p < this.wall.length; p++) if (this.wall[p]) { const [a, c] = this.xz(p), d = Math.hypot(a - x, c - z) + (this.kind(p, ph) < this.kind(p) ? 6 : 0); if (d >= bd || (test && !test(p))) continue; for (let r = 0; r < 4; r++) { const b = this.stairAt(p, r, ph); if (ok(b) && clear(b)) { best = b; bd = d; break; } } }
      }
      return best;
    };
    for (const b of todo) { if (ok(b)) { add(b); continue; } const [x, z] = this.xz(foot(b)), n = find(x, z, 9); if (n) { add(n); this.moved++; } else this.lost.push('stairs'); }
    const seen = new Uint8Array(M * M), walk = W, doors = new Set(), at = p => this.part(p) || this.was.get(p); for (let s = 0; s < seen.length; s++) {
      if (seen[s] || top[s] <= NO) continue; const q = [s]; seen[s] = 1; let acc = false, post = false; for (let h = 0; h < q.length; h++) {
        const p = q[h], u = at(p); if (isTop(u) && !doors.has(u)) { doors.add(u); const d = this.door(u); if (d >= 0 && walk[d]) inner(d) ? acc = true : post = true; }
        for (const o of O) {
          const j = p + o, v = at(j); if (v && v.t === 'stairs' && foot(v) === p && walk[P.at(...stairEnds(v)[1])] && Math.abs(top[p] - v.up) <= WALL_MAX) acc = true;
          if (top[j] > NO && !seen[j] && (top[p] === TOP || top[j] === TOP || Math.abs(top[p] - top[j]) <= WALL_MAX)) { seen[j] = 1; q.push(j); }
        }
      }
      if (acc || (post && !q.some(p => this.wall[p]))) continue;
      const [x, z] = this.xz(q[q.length >> 1]), C = new Set(q), sorted = q.slice().sort((a, b) => a - b);
      const n = find(x, z, 99, p => C.has(p), sorted); if (n) { add(n); this.moved++; } else if (ph === 5) for (const p of q) { const u = this.part(p); if (this.wall[p] || P.lay.has(p)) this.pal.add(p); if (u && !this.stands(u)) this.ban.add(u.o); }
    }
    return this.parts.length > n0;
  }

  // ----- Graeben, Fallen, Geschuetze, Wachen -----
  // nichts absperren, was offen bleiben muss
  waters() {
    const { P, M } = this, L = this.label(), { out, yard } = this, core = L[P.at(0, 0)]; for (const b of P.blds) if (b.t === 'bridge') {
      const g0 = P.blds.find(g => isGate(g) && touch(g, b)), g = g0 && this.parts.find(q => isGate(q) && q.ph === g0.ph && q.f === g0.f && q.k === g0.k && Math.abs(q.x - g0.x) + Math.abs(q.z - g0.z) < 9), n = g && g.t === g0.t && g.rot === g0.rot ? { ...b, x: b.x + g.x - g0.x, z: b.z + g.z - g0.z, g } : null; if (n && this.fits(n)) this.set(n); else this.lost.push('bridge');
    }
    for (const l of P.moats) for (const [x, z] of l.t) { const p = P.at(x, z); if (this.can[p] && !this.use[p] && !this.wall[p] && !this.own[p] && L[p] !== core && (L[p] === out || yard.has(L[p]))) this.wet[p] = l.ph; }
    // vor Toren ohne Bruecke und jenseits der Bruecke bleibt ein Damm stehen
    for (const g of this.parts) if (isGate(g)) { const [dx, dz] = DIR[g.rot], [f] = gateEnds(g), a = this.parts.some(b => b && b.g === g) ? 4 : 0; for (let k = a; k <= a + 7; k++) for (let s = -1; s <= 2; s++) this.wet[P.at(f[0] + dx * k + (dx ? 0 : s), f[1] + dz * k + (dz ? 0 : s))] = 0; }
    // kommt danach niemand mehr vom Rand des Fensters oder der Karte in die Burg, bleibt der Graben weg
    const far = p => { const x = p % M, i = this.wi[p]; return L[p] === out && (x < 1 || p < M || x > M - 2 || p >= M * M - M || !this.w.inside(i % this.N, (i / this.N) | 0, 4)); }, S = []; for (let p = 0; p < L.length; p++) if (far(p)) S.push(p);
    const W = this.walkFrom(S), H = this.home(); if (!this.open && S.length && !W.some((v, p) => v && H[p])) { this.wet.fill(0); this.dry = P.moats.length > 0; }
    if (!this.dry && this.lost.includes('bridge')) this.causeways(S);
  }
  // A map edge can trap the dry strip in front of an unbridged gate.
  causeways(seeds) {
    const { P, M, lab, out, wet } = this;
    const blocked = p => lab[p] !== out || this.part(p)?.t === 'bridge';
    const outside = this.walkFrom(seeds.filter(p => this.comp[this.wi[p]]), blocked);
    for (const g of this.parts) {
      if (!isGate(g) || this.parts.some(b => b?.g === g)) continue;
      const start = P.at(...gateEnds(g)[0]);
      if (lab[start] !== out || outside[start] || !this.way(start)) continue;
      // Reconnect through new moat marks only. Existing water and walls stay intact.
      const prev = new Int32Array(lab.length).fill(-1), queue = [start];
      prev[start] = start;
      for (const p of queue) {
        if (outside[p]) {
          for (let i = p; i !== start; i = prev[i]) wet[i] = 0;
          break;
        }
        for (const j of [p - 1, p + 1, p - M, p + M]) {
          if (prev[j] !== -1 || Math.abs(j % M - p % M) > 1 || blocked(j)) continue;
          if (!wet[j] && !this.way(j)) continue;
          prev[j] = p;
          queue.push(j);
        }
      }
    }
  }
  fittings() {
    const { P } = this, { lab, out, yard } = this, taken = new Set(), armed = new Set(), dry = p => lab[p] === out || yard.has(lab[p]); this.att = []; this.guards = [];
    const host = (x, z) => P.blds.find(b => isTop(b) && x >= b.x && x < b.x + b.w && z >= b.z && z < b.z + b.d), high = (x, z) => (P.lay.get(P.at(x, z)) || []).some(n => { const k = WALLS[P.walls[n].k].k; return k === 2 || k === 3; });
    const deck = (x, z, gun) => { // Platz oben: auf demselben Turm oder Tor, sonst auf dem naechsten Wehrgang
      const h = host(x, z); if (h) { const far = b => Math.abs(b.x - h.x) + Math.abs(b.z - h.z), n = this.parts.filter(b => b && b.t === h.t && b.ph === h.ph && b.rot === h.rot && far(b) <= 8 && !(gun && armed.has(b))).sort((a, b) => far(a) - far(b))[0]; return n ? [n.x + x - h.x, n.z + z - h.z, n] : null; }
      let best = null, bd = 6; for (let c = -5; c <= 5; c++) for (let a = -5; a <= 5; a++) { const p = P.at(x + a, z + c), d = Math.hypot(a, c); if (d < bd && this.wall[p] && this.top[p] > NO && !taken.has(p)) { bd = d; best = [x + a, z + c, null]; } } return best;
    };
    for (const b of P.blds) {
      const D = BLD[b.t]; if (D.top || b.t === 'stairs' || b.t === 'bridge') continue;
      if (D.onTower || D.onWall === 'only' || (D.onWall && (host(b.x, b.z) || high(b.x, b.z)))) { const q = deck(b.x, b.z, D.onTower); if (!q || (D.onTower && !(q[2] && BLD[q[2].t].mount))) { this.lost.push(b.t); continue; } if (D.onTower) armed.add(q[2]); taken.add(P.at(q[0], q[1])); this.att.push({ ...b, x: q[0], z: q[1], on: q[2] }); continue; }
      const L = [[0, 0], ...NEAR.slice(0, 12)].map(([a, c]) => ({ ...b, x: b.x + a, z: b.z + c })), n = L.find(q => this.stands(q) && this.fits(q)) || L.find(q => this.fits(q) && !this.some(q, p => !dry(p))); if (n) this.set(n); else this.lost.push(b.t);
    }
    for (const g of P.guards) {
      const q = host(g.x, g.z) || high(g.x, g.z) ? deck(g.x, g.z) : null; if (q) { this.guards.push({ ...g, x: q[0], z: q[1], up: 1 }); continue; }
      let best = null, bd = 9; for (let c = -6; c <= 6; c++) for (let a = -6; a <= 6; a++) { const p = P.at(g.x + a, g.z + c), d = Math.hypot(a, c); if (d < bd && this.way(p) && !this.use[p] && yard.has(lab[p])) { bd = d; best = [g.x + a, g.z + c]; } } if (best) this.guards.push({ ...g, x: best[0], z: best[1], up: 0 });
    }
  }

  // ----- Ausgabe in Weltkoordinaten -----
  steps() {
    const { P, parts } = this, out = [], sum = {}, push = (o, s) => { out.push([s.ph, o, out.length, s]); for (const [g, n] of Object.entries(s.cost || {})) sum[g] = (sum[g] || 0) + n; }, topPh = p => { const b = this.part(p); return isTop(b) ? b.ph : 9; };
    const line = (o, k, ph, cells) => { if (!cells.length) return; const [g, u] = Object.entries(WALLS[k].cost)[0], n = cells.filter(p => topPh(p) > ph && (this.wall[p] || k === 'moat' || k === 'pitchline')).length; push(o, { k: k === 'moat' ? 'moat' : 'wall', b: k, ph, pts: cells.map(p => this.wt(...this.xz(p))), cost: { [g]: Math.ceil(n * u - 1e-6) }, rank: WALLS[k].rank || 1 }); };
    const bld = (o, b) => { const [x, z, rot] = isAtt(b.t) || b.on ? [...this.wt(b.x, b.z), 0] : this.rect(b), s = { k: 'b', b: b.t, ph: Math.max(b.ph, b.on ? b.on.ph : 0, b.g ? b.g.ph : 0), x, z, rot, cost: { ...BLD[b.t].cost }, rank: BLD[b.t].rank || 1 }; if (ALT[b.t]) s.alt = ALT[b.t]; if (b.form) s.form = b.form; push(o, s); };
    for (const z of P.zones) { const [a, b] = this.wt(z.q[0], z.q[1]), [c, d] = this.wt(z.q[2], z.q[3]); push(-1, { k: 'zone', id: z.id, ph: 0, x0: Math.max(3, Math.min(a, c)), z0: Math.max(3, Math.min(b, d)), x1: Math.min(this.N - 4, Math.max(a, c)), z1: Math.min(this.N - 4, Math.max(b, d)) }); }
    for (const b of parts) if (b) bld(isGate(b) ? KIND.gate : BLD[b.t].tower ? KIND.tower : KIND[b.t] ?? KIND.trap, b); for (const b of this.att) bld(BLD[b.t].onTower ? KIND.mount : KIND.onwall, b);
    // Mauern laufen auch unter Toren und Tuermen durch: stehen die schon, wird die Kachel uebersprungen, fehlen sie, bleibt der Ring trotzdem zu
    // Steiler Fels auf der Linie bleibt in der Liste. Zusatzkacheln, die erst spaeter noetig werden, bekommen einen eigenen Schritt
    const uniq = l => [...new Set(l.t.map(([x, z]) => P.at(x, z)))], has = p => !this.drop.has(p) && ((this.wall[p] && this.can[p]) || topPh(p) < 9 || this.steep(p)), wall = (k, ph, L) => { line(KIND.wall, k, ph, L.filter(p => !this.pal.has(p))); line(KIND.wall, 'palisade', ph, L.filter(p => this.pal.has(p))); }, own = P.walls.map(() => []), more = new Map();
    for (const [p, { L, d }] of this.add) { if (!has(p)) continue; let k = 0; for (const n of L) if (P.walls[n].ph >= d) own[n].push(p); else k = Math.max(k, WALLS[P.walls[n].k].k); if (k) { const q = d * 8 + k; if (more.has(q)) more.get(q).push(p); else more.set(q, [p]); } }
    P.walls.forEach((l, n) => { if (l.k === 'pitchline') line(KIND.trap, l.k, l.ph, uniq(l).filter(p => this.can[p] && !this.wall[p] && !this.use[p] && !this.wet[p] && (this.lab[p] === this.out || this.yard.has(this.lab[p])))); else wall(l.k, l.ph, [...uniq(l).filter(p => has(p) && !this.add.has(p)), ...own[n]]); });
    for (const [q, L] of more) wall(['', 'palisade', 'wallLow', 'wall'][q & 7], q >> 3, L);
    for (const l of P.moats) line(KIND.moat, 'moat', l.ph, uniq(l).filter(p => this.wet[p] === l.ph));
    for (const g of this.guards) { const [x, z] = this.wt(g.x, g.z); push(KIND.guard, { k: 'guard', u: g.u, n: g.n, ph: g.ph, x, z, up: g.up, cost: { gold: UNITS[g.u].gold * g.n }, rank: UNITS[g.u].rank || 1 }); }
    const S = out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(q => q[3]); S.info = { id: P.id, rot: this.R, extra: this.extras().length, lost: this.lost, moved: this.moved, open: this.open, dry: !!this.dry, cost: sum }; return S;
  }
}
export function planSteps(w, pl, id, rot = 0) { return readPlan(id) ? planformen(w, pl, new Fit(w, pl, id, rot).run().steps(), rot) : []; }

// ---------- Baustand ----------
// steht (oder liegt) diese Kachel eines Linienbaus schon? Steiler Fels sperrt selbst und zaehlt mit
function laid(w, pl, s, x, z) {
  const i = z * w.N + x; if (w.nav.fixed[i]) return true; if (s.b === 'moat') return w.moat[i] > 0 || w.occ[i] > 0; if (s.b === 'pitchline') return w.pitch[i] > 0;
  const b = w.occ[i] && w.bld(w.occ[i]); return (w.wk[i] >= WALLS[s.b].k && w.wown[i] === pl) || (!!b && b.pl === pl && isTop(b));
}
export function stepState(w, pl, s) {
  if (s.k === 'zone') return { st: 'done' };
  if (s.k === 'guard') { let n = 0; for (const u of w.near(s.x + 0.5, s.z + 0.5, 3.5)) if (u.pl === pl && u.u === s.u && u.hp > 0 && (!s.up || u.up)) n++; return n >= s.n ? { st: 'done' } : { st: 'ready', n: s.n - n }; }
  if (s.pts) {
    const rest = s.pts.filter(([x, z]) => !laid(w, pl, s, x, z)); if (!rest.length) return { st: 'done' }; if (!w.unlocked(pl, s.b)) return { st: 'rank' };
    const pts = rest.filter(([x, z]) => !w.canWall(pl, s.b, x, z)); if (!pts.length) return { st: 'no', why: w.canWall(pl, s.b, ...rest[0]) }; const [g, u] = Object.entries(WALLS[s.b].cost)[0], cost = { [g]: Math.ceil(pts.length * u - 1e-6) }, m = w.has(pl, cost);
    return { st: m ? 'poor' : 'ready', why: m || undefined, cost, cmd: { t: 'wall', pl, k: s.b, pts } }; // cmd geht auch bei 'poor': die Welt baut, so weit es reicht
  }
  const i = s.z * w.N + s.x, D = BLD[s.b], o = w.bld(w.occ[i]), is = b => b && b.pl === pl && (b.t === s.b || b.t === s.alt), a = D.onTower ? w.bld(o?.mnt) : D.onWall ? w.attAt(s.x, s.z) : null;
  if (is(a) || (is(o) && o.x === s.x && o.z === s.z)) return { st: (a || o).prog >= 1 ? 'done' : 'wait' }; const t = w.unlocked(pl, s.b) ? s.b : s.alt && w.unlocked(pl, s.alt) ? s.alt : null; if (!t) return { st: 'rank' };
  if ((D.onTower && (!o || !BLD[o.t].mount || o.prog < 1)) || (D.onWall === 'only' && w.nav.deck[i] < -90) || (s.b === 'bridge' && !w.gateFor(pl, s.x, s.z, ...dims('bridge', s.rot)))) return { st: 'wait' }; // erst Turm, Mauer oder Tor
  const cost = BLD[t].cost, no = w.canBuild(pl, t, s.x, s.z, s.rot, { free: true }); if (no) return { st: 'no', why: no }; const m = w.has(pl, cost); return { st: m ? 'poor' : 'ready', why: m || undefined, cost, cmd: { t: 'build', pl, b: t, x: s.x, z: s.z, rot: s.rot, ...(s.form && { form: wunschform(s, t) }) } };
}
export function nextStep(w, pl, steps, phase = 5) { for (const s of steps) { if (s.ph > phase || s.k === 'zone' || s.k === 'guard') continue; const r = stepState(w, pl, s); if (r.st === 'ready' || r.st === 'poor') return { step: s, ...r }; } return null; }

// ---------- Ausrichtung ----------
// Kacheln, von denen Besuch kommt, mit Gewicht: Sitze der Feinde und Kartentore
function visitors(w, pl) {
  const N = w.N, L = [], add = (x, z, v) => L.push([Math.max(1, Math.min(N - 2, x | 0)), Math.max(1, Math.min(N - 2, z | 0)), v]);
  for (const p of w.pl) if (p && p.id !== pl && p.alive && w.foe(p.id, pl)) add(p.sx, p.sz, 1); for (const g of w.map.gates || []) add(g.x, g.z, L.length ? 0.25 : 0.6); return L;
}
// Richtungen, aus denen Besuch kommt: Wege von dort bis zum Ring r um die eigene Burg -> [[dx, dz, Gewicht], …]
export function threats(w, pl, r) {
  const N = w.N, S = w.pl[pl], sx = Math.floor(S.sx), sz = Math.floor(S.sz), F = w.nav.fixed, d = new Int32Array(N * N).fill(-1), q = new Int32Array(N * N), X = [1, 0, -1, 0, 1, -1, -1, 1], Y = [0, 1, 0, -1, 1, 1, -1, -1]; let h = 0, n = 1; q[0] = sz * N + sx; d[q[0]] = 0;
  while (h < n) { const i = q[h++]; for (let k = 0; k < 8; k++) { const j = i + X[k] + Y[k] * N; if (d[j] >= 0 || F[j] || (k > 3 && (F[i + X[k]] || F[i + Y[k] * N]))) continue; d[j] = d[i] + 1; q[n++] = j; } }
  return visitors(w, pl).map(([a, b, v]) => {
    let i = b * N + a; if (d[i] < 0) v *= 0.25; else while (Math.max(Math.abs(a - sx), Math.abs(b - sz)) > r) { let bj = -1, bd = 1e9; for (let k = 0; k < 8; k++) { const j = i + X[k] + Y[k] * N, c = (a + X[k] - sx) ** 2 + (b + Y[k] - sz) ** 2; if (d[j] >= 0 && d[j] < d[i] && c < bd) { bd = c; bj = j; } } if (bj < 0) break; i = bj; a = i % N; b = (i / N) | 0; }
    const l = Math.hypot(a - sx, b - sz) || 1; return [(a - sx) / l, (b - sz) / l, v];
  });
}
export function bestRot(w, pl, id) {
  const P = readPlan(id); if (!P) return 0; const T = threats(w, pl, P.r + 6), sum = T.reduce((a, t) => a + t[2], 0) || 1, worth = t => BLD[t].gate ? 9 : BLD[t].tower ? 3 : 0.3; let best = 0, bv = -1e9;
  // Rotating the square leaves its rim and the outside regions unchanged in world coordinates.
  let surroundings;
  for (let R = 0; R < 4; R++) {
    const f = new Fit(w, pl, id, R, surroundings).run(true);
    if (!surroundings) surroundings = { near: f.near, comp: f.comp, val: f.val, visit: f.visit };
    const [fx, fz] = rotPt(0, 1, R), al = T.reduce((a, t) => a + (t[0] * fx + t[1] * fz) * t[2], 0) / sum, v = 12 * al - f.extras().length * 0.35 - f.moved * 0.5 - (f.open ? 60 : 0) - f.lost.reduce((a, t) => a + worth(t), 0);
    if (v > bv + 1e-6) { bv = v; best = R; }
  }
  return best;
}

// ---------- Bauplaetze innerhalb der Mauern ----------
// Belegungskarte des Plans: 1 = Bauteil, 2 = freihalten (Treppenantritt, Torgasse, Turmtuer), 3 = Graben, Pech oder Falle
export function planMask(w, steps) {
  const N = w.N, m = new Uint8Array(N * N), set = (x, z, v) => { if (w.inside(x, z) && !m[z * N + x]) m[z * N + x] = v; }, B = steps.filter(s => s.k === 'b' && !isAtt(s.b));
  for (const s of steps) if (s.pts) for (const [x, z] of s.pts) set(x, z, s.k === 'moat' || s.b === 'pitchline' ? 3 : 1); for (const s of B) { const [a, b] = dims(s.b, s.rot); for (let z = s.z; z < s.z + b; z++) for (let x = s.x; x < s.x + a; x++) set(x, z, s.b === 'pit' ? 3 : 1); }
  for (const s of B) {
    const [a, b] = dims(s.b, s.rot), [dx, dz] = DIR[s.rot]; if (BLD[s.b].gate) for (let k = 0; k < (dx ? b : a); k++) for (let q = 1; q <= 3; q++) set(dx ? (dx > 0 ? s.x - q : s.x + a - 1 + q) : s.x + k, dz ? (dz > 0 ? s.z - q : s.z + b - 1 + q) : s.z + k, 2);
    else if (s.b === 'stairs' || BLD[s.b].tower) for (let q = 0; q < 2; q++) set(dx > 0 ? s.x + a + q : dx < 0 ? s.x - 1 - q : s.x + (a >> 1), dz > 0 ? s.z + b + q : dz < 0 ? s.z - 1 - q : s.z + (b >> 1), 2);
  } return m;
}
export function freeSpot(w, pl, steps, t, zone = null) {
  if (!steps.mask) Object.defineProperty(steps, 'mask', { value: planMask(w, steps), configurable: true }); const N = w.N, m = steps.mask, K = w.bld(w.pl[pl].keep), door = K ? w.door(K) : [w.pl[pl].sx, w.pl[pl].sz], from = w.idx(...door);
  const hard = i => m[i] === 1 || w.wk[i] > 0 || (w.nav.solid[i] > 0 && !w.occ[i]), full = i => hard(i) || w.occ[i] > 0; let best = null, bv = -1e9;
  for (const Z of steps) if (Z.k === 'zone' && (zone ? Z.id === zone : Z.id !== 'court')) for (const rot of BLD[t].s[0] === BLD[t].s[1] ? [0] : [0, 1]) {
    const [a, b] = dims(t, rot), rim = []; for (let k = -1; k < a; k++) rim.push([k, -1]); for (let k = -1; k < b; k++) rim.push([a, k]); for (let k = a; k > -1; k--) rim.push([k, b]); for (let k = b; k > -1; k--) rim.push([-1, k]);
    for (let z = Z.z0; z + b - 1 <= Z.z1; z++) for (let x = Z.x0; x + a - 1 <= Z.x1; x++) {
      let ok = true, arcs = 0, edge = 0, hug = 0, free = -1, last = -1, first = 0; const by = new Set(); for (let j = z; j < z + b && ok; j++) for (let k = x; k < x + a; k++) { const i = j * N + k; if (m[i] || w.occ[i] || w.wk[i]) { ok = false; break; } } if (!ok) continue;
      for (const [k, j] of rim) { const i = (z + j) * N + x + k, h = hard(i), f = h || w.occ[i] ? 1 : 0; if (h && ++edge > 2) { ok = false; break; } if (!f) free = i; else if (!h) { hug += 0.5; by.add(w.occ[i]); } if (last < 0) first = f; else if (f !== last) arcs++; last = f; } if (last !== first) arcs++;
      // der freie Rand um den Neubau bleibt ein Stueck: niemand wird eingemauert. Mauern hoechstens mit einer Ecke streifen
      if (!ok || arcs > 2 || by.size > 2 || free < 0 || !w.nav.reach(from, free, pl) || [...by].some(id => { const o = w.bld(id); return o.t === 'keep' || !BLD[o.t].cat || side(w, o, x, z, a, b) < 3; }) || w.canBuild(pl, t, x, z, rot, { free: true })) continue;
      for (const id of by) { const o = w.bld(id); hug += (o.z === z && o.d === b) || (o.x === x && o.w === a) ? 3 : -2; } // Zeilen statt Zickzack, dicht an Mauergasse und Nachbarn, damit keine Restflaechen bleiben
      for (let k = x; k < x + a; k++) for (const j of [z - 2, z + b + 1]) if (full(j * N + k)) hug++; for (let j = z; j < z + b; j++) for (const k of [x - 2, x + a + 1]) if (full(j * N + k)) hug++;
      const v = hug - 0.04 * Math.hypot(x + a / 2 - from % N, z + b / 2 - ((from / N) | 0) + 5); if (v > bv + 1e-6) { bv = v; best = [x, z, rot]; }
    }
  } return best;
}
// freie Kacheln an den Seiten von o, wenn daneben ein Neubau (x, z, a, b) stuende
function side(w, o, x, z, a, b) { let n = 0; const f = (k, j) => { const i = j * w.N + k; if (!w.occ[i] && !w.wk[i] && !w.nav.solid[i] && !(k >= x && j >= z && k < x + a && j < z + b)) n++; }; for (let k = o.x; k < o.x + o.w; k++) { f(k, o.z - 1); f(k, o.z + o.d); } for (let j = o.z; j < o.z + o.d; j++) { f(o.x - 1, j); f(o.x + o.w, j); } return n; }
