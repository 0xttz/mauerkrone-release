// Wegfindung auf zwei Ebenen: Boden (Knoten 0..N²-1) und Mauerkrone/Turmplattform (Knoten N²..2N²-1).
// Verbindungen zwischen den Ebenen: Treppen, Turmtueren (nur Freunde hinauf, alle hinunter), Leitern, Belagerungstuerme.
import { TER, TER_COST, MAX_SLOPE } from '../data/terrain.js';
import { WALL_MAX } from '../data/balance.js';
import { ENGE } from '../data/schlacht-enge.js';
import { hofart, HOFKOSTEN, ZAUN, AUFSTIEG, STEHT } from '../data/hoefe.js';

export const NO_DECK = -99;
const BUDGET = 9000;   // so viele Knoten darf die Wegsuche je Takt anfassen, der Rest wartet einen Takt
const FLOODS = 2;      // so viele Gebietskarten hoechstens je Takt neu; bis dahin gilt die alte, Wegsuchen warten
const JOIN = 4000;     // so viele Knoten je Takt duerfen Nachzuegler kosten, die sich an den Weg eines Vorausgehenden haengen
// Notbremse je Suche, bewusst groesser als die ganze Karte: Bevor ein Heer sich durch einen Graben schlaegt oder ein Sperrgebiet quert, sucht es zu Recht alles andere ab.
// Ein kleinerer Deckel verliert echte Wege (Widder und Fussvolk standen vor dem Graben). Vor nutzlosen Suchen schuetzen reach(), sealed() und der Merkzettel in breach()
export const CAP = S => ({ walk: S * 1.25 | 0, siege: S * 1.25 | 0 });
const EIMER = 1 << 14, FEIN = 8; // Warteschlange der Wegsuche: so viele Eimer, so viele je Kostenpunkt
const INNER = -9;      // gedachter Fremder, fuer den jedes Tor zu ist
// solid: 0 frei, 1 gesperrt, 2 Tordurchfahrt/Bruecke (nach Zugehoerigkeit), 3 Graben

export class Nav {
  constructor(w) {
    this.w = w; const N = this.N = w.N, S = this.S = N * N;
    this.solid = new Uint8Array(S); this.fixed = new Uint8Array(S); this.cost = new Float32Array(S);
    this.deck = new Float32Array(S).fill(NO_DECK); this.dk = new Uint8Array(S); this.hof = new Uint8Array(S); this.voll = new Uint8Array(S); this.belegt = []; // dk: 1 Mauer, 2 Turm/Tor, 3 Treppe; hof: Zaun, Hoftor, Stapel, Gasse (data/hoefe.js); voll: dort steht gerade jemand (world.gridBuild)
    this.sicht = new Uint8Array(S); this.sW = (N >> 3) + 1; this.sB = new Uint16Array(this.sW * this.sW); // Kacheln, die eine Sicht verdecken könnten, und ihre Zahl je Feld von 8 × 8 (freieSicht)
    this.links = new Map(); this.lf = new Uint8Array(S * 2); this.ls = []; this.ver = 1; this.dirty = true; this.stand = 0; // stand: zählt jede geänderte Kachel sofort, nicht erst im nächsten Takt. Nur für Zwischenspeicher, steht nicht im Spielstand
    this.gs = new Float32Array(S * 2); this.from = new Int32Array(S * 2); this.st = new Uint32Array(S * 2); this.stamp = 0; // je Knoten: Kosten, Vorgaenger, Stand (stamp = gesehen, stamp + 1 = erledigt)
    this.hN = new Int32Array(S * 4 + 16); this.hL = new Int32Array(S * 4 + 16); this.hE = new Int32Array(EIMER).fill(-1); this.X = Uint16Array.from({ length: S }, (_, i) => i % N); this.Z = Uint16Array.from({ length: S }, (_, i) => (i / N) | 0);
    this.comp = new Map(); this.chg = []; this.mk = new Uint8Array(S); this.full = true; this.recent = []; this.budget = 0; this.join = 0; this.fl = 9; this.cap = CAP(S);
    this.expanded = 0; this.floods = 0; this.peak = 0; // Zaehler fuer den Taktmesser: Knoten und Gebietskarten insgesamt, groesste Suche des laufenden Takts
    this.D4 = [1, N, -1, -N]; this.DD = [1 + N, N - 1, -1 - N, 1 - N]; this.RING = [1, 1 + N, N, N - 1, -1, -1 - N, -N, 1 - N];
    this.findlinge = new Set();
    // Große Findlinge auf freiem Feld sperren (Straßen, Furten, Bauten und Tore bleiben frei)
    for (const q of w.map.props || []) if (q.k === 'findling' || q.k === 'boulder') {
      const r = q.k === 'findling' && (q.s || 1) >= 1.5 ? 0.45 * q.s : 0, x0 = q.x | 0, z0 = q.z | 0, R = Math.ceil(r);
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const x = x0 + dx, z = z0 + dz; if (x < 1 || z < 1 || x >= N - 1 || z >= N - 1) continue;
        if (r > 0 && Math.hypot(x + 0.5 - q.x, z + 0.5 - q.z) > r) continue;
        if (w.map.gates?.some(g => Math.abs(g.x - x) <= 2 && Math.abs(g.z - z) <= 2)) continue;
        if (w.map.starts?.some(s => Math.abs((s.x ?? s[0]) - x) <= 2 && Math.abs((s.z ?? s[1]) - z) <= 2)) continue;
        this.findlinge.add(z * N + x);
      }
    }
    for (let i = 0; i < S; i++) { this.initTile(i); this.solid[i] = this.fixed[i]; }
  }
  initTile(i) {
    const w = this.w, N = this.N, x = i % N, z = (i / N) | 0, h = w.h, a = h[z * (N + 1) + x], b = h[z * (N + 1) + x + 1], c = h[(z + 1) * (N + 1) + x], d = h[(z + 1) * (N + 1) + x + 1];
    const t = w.map.ter[i], slope = Math.max(a, b, c, d) - Math.min(a, b, c, d);
    // Beim Einebnen am Rand einer Baustelle liegen die Steine noch da.
    // Die Wege müssen vor und nach dem Laden dieselben Hindernisse sehen.
    const stein = this.findlinge.has(i) && t !== TER.DIRT && t !== TER.SHALLOW && !w.occ[i] && !w.wk[i];
    this.fixed[i] = stein || t === TER.DEEP || slope > MAX_SLOPE || x < 1 || z < 1 || x >= N - 1 || z >= N - 1 ? 1 : 0;
    const q = w.flags?.meide; // Sperrgebiete einer Mission, je sechs Werte [x0, z0, x1, z1, Rand, Faktor, …]: Wege führen lieber darum herum, etwa außer Schussweite einer Burg
    let f = 1; if (q) for (let k = 0; k < q.length; k += 6) if (x > q[k] - q[k + 4] && x < q[k + 2] + q[k + 4] && z > q[k + 1] - q[k + 4] && z < q[k + 3] + q[k + 4]) f = Math.max(f, q[k + 5]);
    this.cost[i] = f * TER_COST[t] * (1 + slope * 0.55) * (w.schutt && w.schutt[i] ? 1 + w.schutt[i] / 90 : 1); // ueber Schutt klettert man langsamer
  }
  // Kachel neu bewerten (nach Bau, Abriss, Graben)
  refresh(i) {
    this.stand++; const w = this.w;
    // Beim Einebnen ist der Bauplatz noch frei. Erst jetzt steht fest,
    // ob ein Bau den Findling verdeckt oder ein Abriss ihn wieder freilegt.
    if (this.findlinge.has(i)) {
      const vorher = this.fixed[i];
      this.initTile(i);
      if (vorher !== this.fixed[i]) w._slopeVersion = (w._slopeVersion || 0) + 1;
    }
    let s = this.fixed[i], dk = 0, deck = NO_DECK, hof = 0;
    const id = w.occ[i];
    if (w.moat[i] === 2) s = 3;
    if (w.wk[i]) { s = 1; if (w.wk[i] > 1) { dk = 1; deck = w.top[i]; } }
    if (id) { const b = w.bld(id); if (b) { const r = w.tileRole(b, i); if (r.solid !== undefined) s = r.solid; if (r.deck !== undefined) { dk = r.dk; deck = r.deck; } if (s === 0) hof = hofart(b.t, ...w.localTile(b, i)); } }
    this.hof[i] = hof;
    const v = deck > NO_DECK || w.wk[i] === 1 || w.wk[i] === 3 ? 1 : 0; if (v !== this.sicht[i]) { this.sicht[i] = v; this.sB[((i / this.N) >> 3) * this.sW + ((i % this.N) >> 3)] += v ? 1 : -1; }
    if (s !== this.solid[i]) this.groundChanged = true;
    if (s !== this.solid[i] || dk !== this.dk[i] || Math.fround(deck) !== this.deck[i]) { this.solid[i] = s; this.dk[i] = dk; this.deck[i] = deck; this.dirty = true; if (!this.mk[i]) { this.mk[i] = 1; this.chg.push(i); } }
  }
  // Steht im Rechteck zwischen zwei Kacheln (und eine Kachel darum herum) sicher nichts, was eine Sicht verdeckt? Dann braucht keiner die Linie abzugehen. Nein heißt nur: nachsehen
  freieSicht(x0, z0, x1, z1) {
    const a = Math.max(0, Math.min(x0, x1) - 1) >> 3, b = Math.min(this.N - 1, Math.max(x0, x1) + 1) >> 3, c = Math.max(0, Math.min(z0, z1) - 1) >> 3, d = Math.min(this.N - 1, Math.max(z0, z1) + 1) >> 3, B = this.sB, W = this.sW;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (B[j * W + i]) return false; return true;
  }
  touch() { this.dirty = true; }                      // Verbindungen pruefen
  reset() { this.dirty = true; this.full = true; this.groundChanged = true; this.stand++; }    // Tore, Besitz oder Buendnisse haben sich geaendert
  // einmal je Tick: Verbindungen, Gebiete und Versionszaehler erneuern
  update() {
    this.budget = BUDGET; this.join = JOIN; this.fl = FLOODS; if (this.recent.length) this.recent = [];
    if (this.dirty) this.renew(); while (this.fl > 0) { let c = null; for (const q of this.comp.values()) if (q.ask && (!c || q.ask < c.ask || (q.ask === c.ask && q.p > c.p))) c = q; if (!c) break; c.ask = 0; this.regions(c.p); } // wer am laengsten wartet, kommt zuerst; bei Gleichstand zaehlt die Nummer, denn die Reihenfolge der Karten ist nach dem Laden eine andere
  }
  syncRegions(enginesOnly = false) {
    const full = this.full || this.chg.length > 600;
    if (!enginesOnly) {
      for (const c of this.comp.values()) {
        if (c.ground && c.p !== INNER && !this.groundChanged) continue;
        if (full) c.bad ||= 1;
        else if (!c.bad) for (const i of this.chg) if (!this.patch(c, i)) { c.bad = 1; break; }
      }
    }
    if (this._gcomp && this.groundChanged) {
      for (const c of this._gcomp.values()) {
        if (full) c.bad ||= 1;
        else if (!c.bad) for (const i of this.chg) if (!this.patch(c, i)) { c.bad = 1; break; }
      }
    }
    this.groundChanged = false;
  }
  renew() {
    this.dirty = false; this.ver++;
    this.syncRegions();
    const w = this.w, chg = this.chg; this.chg = []; this.full = false; for (const i of chg) this.mk[i] = 0;
    // Verbindungen auflisten. Meist sind es dieselben wie vorher, dann bleiben die Tabellen und Gebietskarten stehen
    const old = this.ls, L = [], S = this.S, add = (a, b, cost, own = -1, k = 1) => L.push(a, b < S ? b + S : b, cost, own, k);
    for (const b of w.blds) if (b.prog >= 1 && !b.gone) w.structLinks(b, add); for (const l of w.ladders) if (l.up >= 1) { const g = l.z * this.N + l.x, t = l.tz * this.N + l.tx; if (this.deck[t] > NO_DECK) add(g, t, 5, -1, 2); }
    let same = L.length === old.length; for (let k = 0; same && k < L.length; k++) if (L[k] !== old[k]) same = false; if (same) return;
    const lf = this.lf; for (let k = 0; k < old.length; k += 5) { lf[old[k]] = 0; lf[old[k + 1]] = 0; } this.links.clear(); this.ls = L; for (let k = 0; k < L.length; k += 5) this.link(L[k], L[k + 1], L[k + 2], L[k + 3], L[k + 4]);
    for (const c of this.comp.values()) if (!c.ground) c.bad ||= 1;
  }
  // own >= 0: hinauf nur fuer Freunde von own; hinunter fuer alle. k: 1 Tuer/Treppe, 2 Leiter
  link(ground, upper, cost, own, k) {
    this.lf[ground] = 1; this.lf[upper] = 1;
    (this.links.get(ground) || this.links.set(ground, []).get(ground)).push({ to: upper, c: cost, own, k });
    (this.links.get(upper) || this.links.set(upper, []).get(upper)).push({ to: ground, c: cost, own: -1, k, oneway: own >= 0, o2: own });
  }
  // darf Spieler p die Bodenkachel i betreten?
  pass(i, p) {
    const s = this.solid[i]; if (s === 0) return true; if (s !== 2) return false;
    const b = this.w.bld(this.w.occ[i]); if (!b) return true; const g = b.gate || this.w.bridgeGate(b); if (!g) return true; if (p === INNER) return false; if (g.br) return true; // aufgebrochen: jeder kommt durch
    return this.w.friend(b.pl, p) ? g.m !== 2 : g.m === 1;
  }
  walk(n, p) { return n < this.S ? this.pass(n, p) : this.deck[n - this.S] > NO_DECK; }

  // Liegt die Bodenkachel im Schutz einer Mauer? (alle Tore gelten als zu; das groesste Gebiet ist die Aussenwelt)
  inner(i) { const c = this.regions(INNER), l = c.lab[i]; if (!l) return false; if (c.mv !== this.ver) { c.mv = this.ver; c.mx = 0; for (const v of c.n.values()) if (v > c.mx) c.mx = v; } return c.n.get(l) < c.mx * 0.35; }

  // ---- Erreichbarkeit: Zusammenhangsgebiete je Buendnis ----
  // Marke = kleinster Knoten des Gebiets + 1: bleibt nach dem Laden gleich und laesst sich kachelweise nachfuehren. n: Marke -> Zahl der Knoten
  regions(p, ground = false) {
    const team = this.w.pl[p]?.team ?? p;
    let c;
    if (ground) {
      const gm = this._gcomp ||= new Map();
      c = gm.get(team);
      if (!c) { c = { p, ground: true, lab: new Int32Array(this.S), one: [], to: new Map(), bad: 2, n: new Map() }; gm.set(team, c); }
      // A gate or breach can open after update() but before the engines move.
      // A warm map must see the same passage as a new one after loading.
      if (this.groundChanged) this.syncRegions(true);
      if (c.bad) this.flood(c);
      return c;
    }
    c = this.comp.get(team);
    if (!c) { c = { p, ground: p === INNER, lab: new Int32Array(this.S * (p === INNER ? 1 : 2)), one: [], to: new Map(), bad: 2, n: new Map() }; this.comp.set(team, c); }
    if (c.bad) { if (c.bad > 1 || this.fl > 0) { this.fl--; this.flood(c); } else c.ask ||= this.w.t + 1; } return c;
  }
  // vor dem Speichern: alles auf den neuesten Stand; Rueckgabe: fuer wen es Gebietskarten gibt
  settle() {
    this.fl = 99; if (this.dirty) this.renew();
    const saved = [...this.comp.values()].filter(c => !c.ground || c.p === INNER);
    for (const c of saved) if (c.bad) this.flood(c);
    return saved.map(c => c.p).sort((a, b) => a - b);
  }
  // Gebiete neu bestimmen. Statt Kachel fuer Kachel zu fluten, wird der Boden zeilenweise in Streifen freier Kacheln zerlegt, die sich mit den Streifen der Zeile darueber verbinden (dasselbe Ergebnis, ein Bruchteil der Zeit).
  // Arbeitsfeld ist hN: ab 0 je Streifen der Vorgaenger (Wurzel = kleinste Nummer), ab A sein erster Knoten, ab E sein Ende. Wehrgaenge haengen als Streifen von einer Kachel hinten an. Solange gerechnet wird, steht in lab die Nummer des Streifens + 1
  flood(c) {
    const { lab, p } = c, S = this.S, N = this.N, U = this.hN, Z = this.hL, A = S * 1.5 | 0, E = S * 3, L = this.ls, one = this._one ||= []; one.length = 0; this.floods++; lab.fill(0); c.bad = 0; c.ask = 0; c.n.clear(); c.to.clear();
    let n = 0, a = 0; for (let z = 1; z < N - 1; z++) { const e = n; n = this.strips(lab, p, z, a, n); a = e; } const m = n;
    if (!c.ground) { n = this.walks(lab, n); for (let k = 0; k < L.length; k += 5) { const g = lab[L[k]], u = lab[L[k + 1]], own = L[k + 3]; if (g && u) if (own < 0 || this.w.friend(own, p)) this.tie(g - 1, u - 1); else one.push(L[k + 1], L[k]); } } // fremde Tuerme: nur hinunter
    for (let k = 0; k < n; k++) Z[k] = 0; for (let k = 0; k < n; k++) { let r = k; while (U[r] !== r) r = U[r] = U[U[r]]; const l = U[A + r] + 1, s = U[A + k], e = k < m ? U[E + k] : s + 1; Z[r] += e - s; for (let q = s; q < e; q++) lab[q] = l; } for (let k = 0; k < n; k++) if (U[k] === k) c.n.set(U[A + k] + 1, Z[k]);
    const out = c.one; out.length = 0; for (let k = 0; k < one.length; k += 2) { const la = lab[one[k]], lb = lab[one[k + 1]]; if (la !== lb) out.push([la, lb]); }
  }
  tie(x, y) { const U = this.hN; while (U[x] !== x) x = U[x] = U[U[x]]; while (U[y] !== y) y = U[y] = U[U[y]]; if (x < y) U[y] = x; else U[x] = y; }
  strips(lab, p, z, a, n) { // Zeile z ab Nummer n in Streifen zerlegen; a bis n sind die Streifen der Zeile darueber
    const S = this.S, N = this.N, U = this.hN, A = S * 1.5 | 0, E = S * 3, solid = this.solid, e = n, end = (z + 1) * N - 1; let i = z * N + 1;
    while (i < end) {
      if (solid[i] !== 0 && !(solid[i] === 2 && this.pass(i, p))) { i++; continue; } const s = i; do lab[i++] = n + 1; while (i < end && (solid[i] === 0 || (solid[i] === 2 && this.pass(i, p))));
      U[n] = n; U[A + n] = s; U[E + n] = i; while (a < e && U[E + a] <= s - N) a++; for (let k = a; k < e && U[A + k] < i - N; k++) this.tie(k, n); n++;
    } return n;
  }
  walks(lab, n) { const S = this.S, N = this.N, U = this.hN, A = S * 1.5 | 0, deck = this.deck; for (let i = N + 1; i < S; i++) if (deck[i] > NO_DECK) { const j = i + S; U[n] = n; U[A + n] = j; lab[j] = n + 1; if (lab[j - 1] !== 0 && this.deckStep(i, i - 1)) this.tie(lab[j - 1] - 1, n); if (lab[j - N] !== 0 && this.deckStep(i, i - N)) this.tie(lab[j - N] - 1, n); n++; } return n; }
  // eine geaenderte Kachel einpflegen; false = das Gebiet muss ganz neu berechnet werden
  patch(c, i) {
    const lab = c.lab, S = this.S, D4 = this.D4, L = lab[i], on = this.pass(i, c.p);
    if (on && !L) { let m = 0; for (const d of D4) { const q = lab[i + d]; if (q) { if (m && q !== m) return false; m = q; } } if (!m) m = i + 1; else if (i + 1 < m) return false; lab[i] = m; this.zahl(c, m, 1); }
    else if (!on && L) { // bleibt der Rest ohne diese Kachel verbunden? Ring aus acht Nachbarn ansehen
      const R = this.RING; let k = 0, j = 0; for (let d = 0; d < 8; d += 2) if (lab[i + R[d]] === L) { k++; if (lab[i + R[d + 1]] === L && lab[i + R[(d + 2) & 7]] === L) j++; } if (k - j > 1 || (k && L === i + 1)) return false; lab[i] = 0; this.zahl(c, L, -1);
    }
    if (c.ground) return true; const D = this.deck[i] > NO_DECK, K = lab[i + S]; if (!D && !K) return true; if (D && K) return false;
    if (D) { let m = 0; for (const d of D4) { const q = lab[i + d + S]; if (q && this.deckStep(i, i + d)) { if (m && q !== m) return false; m = q; } } if (!m) m = i + S + 1; else if (i + S + 1 < m) return false; lab[i + S] = m; this.zahl(c, m, 1); }
    else { let k = 0; for (const d of D4) if (lab[i + d + S] === K) k++; if (k > 1 || (k && K === i + S + 1)) return false; lab[i + S] = 0; this.zahl(c, K, -1); }
    return true;
  }
  zahl(c, l, d) { const v = (c.n.get(l) || 0) + d; if (v > 0) c.n.set(l, v); else c.n.delete(l); }
  deckStep(i, j) {
    const a = this.deck[i], b = this.deck[j]; if (b <= NO_DECK || a <= NO_DECK) return false;
    return Math.abs(a - b) <= WALL_MAX || this.dk[i] === 2 || this.dk[j] === 2;
  }
  // Einbahnverbindungen (durch fremde Tuerme nur hinunter): welche Gebiete liegen von l aus dahinter? Einmal ausrechnen und bis zur naechsten Karte merken
  beyond(c, l) { let s = c.to.get(l); if (!s) { c.to.set(l, s = new Set([l])); for (const k of s) for (const [x, y] of c.one) if (x === k) s.add(y); } return s; }
  reach(a, b, p, ground = false) { if (ground && (a >= this.S || b >= this.S)) return false; const c = this.regions(p, ground), la = c.lab[a], lb = c.lab[b]; return la !== 0 && lb !== 0 && (la === lb || (c.one.length > 0 && this.beyond(c, la).has(lb))); }
  // Sackgasse? Von Kachel i kommt man zu Fuss auf weniger als n Kacheln (Felsnische, zugebaute Tuer)
  eng(i, n = 24) {
    const q = this._eq ||= new Int32Array(64), s = this.solid; let e = 1; q[0] = i;
    for (let h = 0; h < e; h++) for (const d of this.D4) { const j = q[h] + d; if (s[j] === 1) continue; let k = 0; while (k < e && q[k] !== j) k++; if (k === e) { if (e >= n) return false; q[e++] = j; } }
    return true;
  }
  // naechste freie Kachel um (x,z), optional erreichbar von Knoten `from`
  nearest(x, z, p, from = -1, max = 40, ground = false) {
    const N = this.N; x = Math.max(1, Math.min(N - 2, x | 0)); z = Math.max(1, Math.min(N - 2, z | 0));
    const c = from >= 0 ? this.regions(p, ground) : null, lab = c && c.lab, l0 = c ? lab[from] : 0, B = l0 && c.one.length ? this.beyond(c, l0) : null; if (c && !l0) return -1; const ok = i => (this.solid[i] === 0 || this.pass(i, p)) && (!c || lab[i] === l0 || (B !== null && B.has(lab[i])));
    if (ok(z * N + x)) return z * N + x;
    for (let r = 1; r <= max; r++) {
      let best = -1, bd = 1e9; const t = (xx, zz) => { if (xx < 1 || zz < 1 || xx >= N - 1 || zz >= N - 1) return; const d = (xx - x) ** 2 + (zz - z) ** 2; if (d < bd && ok(zz * N + xx)) { bd = d; best = zz * N + xx; } };
      for (let k = -r; k <= r; k++) { t(x + k, z - r); t(x + k, z + r); t(x - r, z + k); t(x + r, z + k); }
      if (best >= 0) return best;
    }
    return -1;
  }

  // Was kostet es, sich durch die Kachel j zu schlagen? (Belagerungsweg) mode: { moat: Kosten fuer Graben, hook: 1 = Wurfhaken, an Holz haelt keiner }
  breachCost(j, p, mode) {
    const w = this.w; if (this.fixed[j]) return -1; const b = w.occ[j] ? w.bld(w.occ[j]) : null; if (b?.t === 'bridge') return -1; if (w.moat[j] === 2) return mode.moat ?? 26; const k = w.wk[j]; if (k) return w.friend(w.wown[j], p) ? -1 : (mode.hook && k === 1 ? 70 : [0, 5, 9, 15][k]) * (0.35 + 0.65 * Math.min(1, w.whp[j] / [1, 90, 200, 420][k])) + 2;
    if (!b || w.friend(b.pl, p) || b.t === 'hamlet') return -1; return b.gate ? (mode.gate ?? 7) * (0.3 + 0.7 * Math.min(b.hp / b.mhp, b.gate.mhp ? b.gate.hp / b.gate.mhp : 1)) + 1 : 6 + b.hp / 260;
  }

  // ---- A* ----
  dist(a, b) { const N = this.N, S = this.S; if (a >= S) a -= S; if (b >= S) b -= S; const dx = Math.abs(a % N - b % N), dz = Math.abs(((a / N) | 0) - ((b / N) | 0)); return dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx; }
  // liefert Knotenliste (ohne Start), null = kein Weg, undefined = spaeter erneut fragen (Kontingent erschoepft oder Netz gerade im Umbau). „Spaeter“ ist kein Nein: Wer das verwechselt, laesst seinen Befehl fallen
  // opt: siege { moat, gate } Weg durch Hindernisse, raw ungeglaettet, max Knoten, force sofort und ohne Kontingent, civ: Höfe, Stapel und Wehrgang meiden (data/hoefe.js)
  find(a, b, p, opt = {}) {
    const S = this.S, siege = opt.siege || null, frei = opt.force || this.budget > 0, ground = !!opt.ground, civ = !!opt.civ;
    if (ground && (a >= S || b >= S)) return null;
    if (a === b) return [];
    if (siege) return !frei ? undefined : this.sealed(a, b, p, siege, ground) ? null : this.astar(a, b, p, siege, opt.max || this.cap.siege, ground);
    // Ohne Kontingent gibt es auch kein „kein Weg“: Wer daraufhin den Umweg sucht, bekaeme dort „spaeter“. Ausnahme: Er kann sich gleich an einen Weg dieses Takts haengen
    const far = !opt.max && a < S && b < S && this.dist(a, b) > 26, mit = far && this.join > 0 && this.recent.length > 0; if (!frei && !mit) return undefined;
    // In diesem Takt hat sich schon eine Kachel oder ein Tor geaendert: Die Gebietskarte weiss davon noch nichts und wuerde fuer ein eben versperrtes Ziel das ganze Land absuchen lassen
    if (!opt.force && (this.chg.length || this.full)) return undefined; if (!this.reach(a, b, p, ground)) return this.regions(p, ground).bad ? undefined : null; if (this.regions(p, ground).bad && !opt.force) return undefined;
    // Marschieren viele denselben weiten Weg, haengen sie sich an den ersten Pfad dieses Takts, auch wenn der das Kontingent schon verbraucht hat. Leute im Dorf nur dann: Der Weg eines anderen ist oft zwanzig Kacheln länger als der eigene
    if (mit && !(civ && frei)) for (const r of this.recent) if (r.p === p && r.ground === ground && r.civ === civ && this.dist(r.a, a) < 12 && this.dist(r.b, b) < 12) { const e = this.expanded, P = this.splice(a, b, p, r.path, ground, civ); this.join -= this.expanded - e; if (P) return opt.raw ? P : this.smooth(a, P, p, civ); if (this.join <= 0) break; }
    if (!frei) return undefined; const path = this.astar(a, b, p, null, opt.max || this.cap.walk, ground, civ); if (!path) return null; if (far && this.recent.length < 12) this.recent.push({ a, b, p, path, ground, civ });
    return opt.raw ? path : this.smooth(a, path, p, civ);
  }
  // Ist das Ziel eines Sturms von vornherein unerreichbar? Entweder steht dort Eigenes (eine Mauer auf dem alten Marschziel), oder es liegt in einer Tasche, die sich auch mit Gewalt nicht oeffnen laesst.
  // Vom Ziel aus kostet das ein paar Kacheln, vom Heer aus waere es die ganze Karte. false = es lohnt sich zu suchen
  sealed(a, b, p, siege, ground = false, lim = 1200) {
    const S = this.S, st = this.st, D4 = this.D4, seen = this.stamp += 2;
    if (b < S && !(this.pass(b, p) || this.breachCost(b, p, siege) >= 0)) return true;
    const q = this._sq && this._sq.length >= lim + 16 ? this._sq : (this._sq = new Int32Array(Math.max(1280, lim + 16)));
    let len = 1; q[0] = b; st[b] = seen;
    for (let k = 0; k < len; k++) {
      const n = q[k]; if (n === a || len > lim) return false;
      for (let d = 0; d < 4; d++) {
        const j = n + D4[d];
        if (st[j] !== seen && (n < S ? (this.pass(j, p) || this.breachCost(j, p, siege) >= 0) : this.deckStep(n - S, j - S))) {
          st[j] = seen; q[len++] = j;
        }
      }
      if (!ground && this.lf[n]) for (const l of this.links.get(n)) if (st[l.to] !== seen) { st[l.to] = seen; q[len++] = l.to; }
    }
    return true;
  }
  splice(a, b, p, P, ground, civ) {
    const n = P.length, m = Math.min(26, n >> 1), S = this.S; let i = 0, j = n - 1, bi = 1e9, bj = 1e9; for (let k = 0; k < m; k++) { if (P[k] < S) { const d = this.dist(P[k], a) - k * 0.4; if (d < bi) { bi = d; i = k; } } const q = n - 1 - k; if (P[q] < S) { const d = this.dist(P[q], b) - k * 0.4; if (d < bj) { bj = d; j = q; } } }
    if (i >= j) return null; const o = { raw: 1, max: 400, force: 1, ground, civ }, A = this.find(a, P[i], p, o), B = A && this.find(P[j], b, p, o); return B ? [...A, ...P.slice(i + 1, j + 1), ...B] : null;
  }
  // A*. Offene Knoten warten in Eimern statt in einer Halde: je Achtel Kostenpunkt eine Kette (hE Anfang, hN Knoten, hL naechster Eintrag), der vorderste volle Eimer ist dran, darin der juengste zuerst.
  // Das spart gut ein Drittel der Zeit, und ein Weg wird dadurch hoechstens um ein Achtel Kachel laenger
  astar(a, b, p, siege, max, ground, civ) {
    const S = this.S, gs = this.gs, from = this.from, st = this.st, hN = this.hN, hL = this.hL, hE = this.hE, X = this.X, Z = this.Z, cost = this.cost, solid = this.solid, deck = this.deck, lf = this.lf, D4 = this.D4, DD = this.DD, w = this.w, trail = w.trail, occ = w.occ, H = civ ? this.hof : null;
    const seen = this.stamp += 2, done = seen + 1, bi = b >= S ? b - S : b, bx = X[bi], bz = Z[bi], lim = hN.length - 16, f0 = this.dist(a, b) * 0.8 - 2; let hn = 0, cnt = 0, ok = false, cur = EIMER, low = EIMER, top = -1; // 0,8: auf Trampelpfaden sinkt der Schaetzwert unterwegs
    const push = (m, f) => { let q = ((f - f0) * FEIN) | 0; if (q < 0) q = 0; else if (q >= EIMER) q = EIMER - 1; if (q < cur) { cur = q; if (q < low) low = q; } if (q > top) top = q; hN[hn] = m; hL[hn] = hE[q]; hE[q] = hn++; };
    const rel = (m, ng, n) => { const q = st[m]; if (q === done || (q === seen && ng >= gs[m])) return; gs[m] = ng; st[m] = seen; from[m] = n; const i = m >= S ? m - S : m, dx = Math.abs(X[i] - bx), dz = Math.abs(Z[i] - bz); push(m, ng + (dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx) * 1.002); };
    rel(a, 0, -1);
    for (;;) {
      while (cur <= top && hE[cur] < 0) cur++; if (cur > top) break; const k = hE[cur], n = hN[k]; hE[cur] = hL[k];
      if (st[n] === done) continue; st[n] = done; if (n === b) { ok = true; break; } if (++cnt > max || hn > lim) break; const g = gs[n];
      if (n < S) { // Boden: der mit Abstand haeufigste Fall, deshalb ohne Umweg ueber rel(). Billiger als 0,8 (schraeg 1,14) ist kein Schritt, bekannte bessere Wege scheiden so schon vor dem Rechnen aus
        const nx = X[n] - bx, nz = Z[n] - bz; let fr = 0;
        for (let d = 0; d < 4; d++) {
          const j = n + D4[d], s = solid[j], q = st[j]; let c; if (s === 0) { fr |= 1 << d; if (q === done || (q === seen && gs[j] <= g + 0.8)) continue; c = cost[j]; if (trail[j] > 90) c *= 0.88; if (H !== null) { if (occ[j] !== 0) c *= HOFKOSTEN[H[j]]; if (occ[j] !== occ[n] && (H[j] === 1 || H[n] === 1)) c += ZAUN; c += this.voll[j] * STEHT; } else if (occ[j] !== 0) c *= 1.5; }
          else if (s === 2 && this.pass(j, p)) { fr |= 1 << d; if (q === done) continue; c = cost[j] * (trail[j] > 90 ? 0.88 : 1) + 0.2; } else if (siege && q !== done) { c = this.breachCost(j, p, siege); if (c < 0) continue; } else continue;
          const ng = g + c; if (q === seen && ng >= gs[j]) continue; gs[j] = ng; st[j] = seen; from[j] = n; const dx = Math.abs(d === 0 ? nx + 1 : d === 2 ? nx - 1 : nx), dz = Math.abs(d === 1 ? nz + 1 : d === 3 ? nz - 1 : nz); push(j, ng + (dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx) * 1.002);
        }
        for (let d = 0; d < 4; d++) {
          if ((fr >> d & 1) === 0 || (fr >> ((d + 1) & 3) & 1) === 0) continue; const j = n + DD[d], q = st[j]; if (q === done || (q === seen && gs[j] <= g + 1.14)) continue; const s = solid[j]; let c = 1.4142 * cost[j]; if (trail[j] > 90) c *= 0.88; if (s === 0) { if (H !== null) { if (occ[j] !== 0) c *= HOFKOSTEN[H[j]]; if (occ[j] !== occ[n] && (H[j] === 1 || H[j] === 2 || H[n] === 1 || H[n] === 2)) c += ZAUN; c += this.voll[j] * STEHT; } else if (occ[j] !== 0) c *= 1.5; } else if (s === 2 && this.pass(j, p)) c += 0.2; else continue;
          const ng = g + c; if (q === seen && ng >= gs[j]) continue; gs[j] = ng; st[j] = seen; from[j] = n; const dx = Math.abs(d === 0 || d === 3 ? nx + 1 : nx - 1), dz = Math.abs(d < 2 ? nz + 1 : nz - 1); push(j, ng + (dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx) * 1.002);
        }
      } else {
        const i = n - S; let fr = 0; for (let d = 0; d < 4; d++) { const j = i + D4[d]; if (!this.deckStep(i, j)) continue; fr |= 1 << d; rel(j + S, g + 1 + (Math.abs(deck[i] - deck[j]) > WALL_MAX ? 2 : 0), n); }
        for (let d = 0; d < 4; d++) { if (!(fr >> d & 1) || !(fr >> ((d + 1) & 3) & 1)) continue; const j = i + DD[d]; if (this.deckStep(i, j)) rel(j + S, g + 1.4142 + (Math.abs(deck[i] - deck[j]) > WALL_MAX ? 2 : 0), n); }
      }
      if (!ground && lf[n]) for (const l of this.links.get(n)) if ((l.own < 0 || w.friend(l.own, p)) && this.walk(l.to, p)) rel(l.to, g + l.c + (l.k === 2 && n < S ? this.leiterLast(n, p) : 0) + (civ && n < S ? AUFSTIEG : 0), n); // durchs Tor hinaus geht man gerade, nicht über die Ecke
    }
    for (let q = low; q <= top; q++) hE[q] = -1; this.budget -= cnt; this.expanded += cnt; if (cnt > this.peak) this.peak = cnt; if (!ok) return null; const path = []; for (let n = b; n !== a && n >= 0; n = from[n]) path.push(n); path.reverse();
    const c = this._ll; if (c && c.t === w.t && c.p === p) { let v = a; for (const n of path) { if (v < S && n >= S) { if (c.m.has(v)) c.m.set(v, c.m.get(v) + 1); break; } v = n; } } // wer in diesem Takt schon eine Leiter gewählt hat, zählt für den Nächsten mit
    return path;
  }
  // LEITERWAHL: So viel teurer ist die Leiter am Fuß n für einen weiteren Mann des Spielers p, weil schon andere über sie wollen. Gezählt wird einmal je Takt aus den Wegen der Leute, damit ein geladener Spielstand gleich weiterläuft
  leiterLast(n, p) {
    const w = this.w, L = ENGE.LEITERWAHL; if (!L) return 0;
    let c = this._ll; if (!c || c.t !== w.t || c.p !== p) { c = this._ll = { t: w.t, p, m: new Map() }; const S = this.S; for (const l of w.ladders) if (l.pl === p && l.up >= 1) c.m.set(l.z * this.N + l.x, 0); /* nur die eigenen Leitern */ if (c.m.size) for (const u of w.units) { if (u.pl !== p || !u.mil || u.hp <= 0 || !u.path) continue; const Q = u.path; for (let k = Math.max(0, u.pi - 1); k + 1 < Q.length; k++) if (Q[k] < S && Q[k + 1] >= S) { if (c.m.has(Q[k])) c.m.set(Q[k], c.m.get(Q[k]) + 1); break; } } }
    if (c.m.size < 2 && (w.pl[p]?.ai || w.flags.lauf?.von === p || (w.flags.heer?.von === p && w.flags.heer.st !== 'frei'))) return 0;
    return Math.min(L.hoechst, (c.m.get(n) || 0) * L.je);
  }
  // gerade Sicht am Boden? (alle beruehrten Kacheln frei und aehnlich teuer)
  clear(a, b, p, tolerance = 0.12, civ = false) {
    const N = this.N; let x = this.X[a], z = this.Z[a]; const X = this.X[b], Z = this.Z[b], dx = Math.abs(X - x), dz = Math.abs(Z - z), sx = Math.sign(X - x), sz = Math.sign(Z - z); let e = dx - dz, n = dx + dz; const c0 = this.cost[a] + tolerance;
    // The column may be off center. Keep the exit waypoint when
    // turning toward a blocked neighbor could clip the corner.
    if (dx && dz && dx !== dz && this.solid[a] === 0) {
      const side = dx > dz ? sz * N : sx;
      if (!this.pass(a + side, p) || !this.pass(a + sx + sz * N, p)) return false;
    }
    while (n-- > 0) {
      if (e > 0) { x += sx; e -= 2 * dz; } else if (e < 0) { z += sz; e += 2 * dx; } else { if (!this.pass(z * N + x + sx, p) || !this.pass((z + sz) * N + x, p)) return false; x += sx; z += sz; e += 2 * dx - 2 * dz; n--; }
      const i = z * N + x; if (this.solid[i] || this.cost[i] > c0 || this.w.occ[i] || (civ && n > 0 && this.voll[i])) return false;
    }
    return true;
  }
  smooth(a, path, p, civ) {
    const S = this.S, out = []; let cur = a, i = 0;
    while (i < path.length) {
      let k = i; if (cur < S && this.solid[cur] === 0) { let lim = i; while (lim < path.length - 1 && lim < i + 14 && path[lim] < S && !this.solid[path[lim]]) lim++; for (let j = lim; j > i; j--) if (path[j] < S && this.clear(cur, path[j], p, 0.12, civ)) { k = j; break; } }
      out.push(path[k]); cur = path[k]; i = k + 1;
    }
    return out;
  }
}
