// Weltzustand, Bauen, Lager, Befehle, Speichern. Rein rechnerisch: kein DOM, kein three.js, gleicher Startwert = gleicher Verlauf.
import { zonenGrund } from './bauzone.js';
import { RNG } from '../core/rng.js';
import { carrying } from './litters.js';
import { BLD, WALLS, WALL_BY_K } from '../data/buildings.js';
import { GOODS, GOOD_IDS, FOODS, LUX, ARMS, STOCK, LOT } from '../data/goods.js';
import { UNITS, STANCE } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { TER, FERTILE, BUILD_SLOPE } from '../data/terrain.js';
import { PARTEIEN } from '../data/parteien.js';
import { LORDS } from '../data/lords.js';
import { SPOTS } from '../data/spots/index.js';
import { plattform, turmform, wuchs, setzeForm, zugestellt } from '../data/turmformen.js';
import { Nav, NO_DECK } from './nav.js';
import { constructionProgress } from './construction.js';
import { startSite, endSite, advanceSite, cancelBuilder } from './construction-jobs.js';
import { tickJobs, tickBuilding, freistellen, jobInit, vomFeld } from './jobs.js';
import { tickPeople, weekly, spawnCiv, leave } from './people.js';
import { belege, tickGasse, tickWagen, ummauert, verbaut, verdraengt } from './gasse.js';
import { blank, pack, unpack, hyp } from './unit.js';
import { tickArmy, herrLos, orderUnits, tickShots, hurt, soldier } from './army.js';
import { tickSiege, siegeCmd, freeCrew } from './siege.js';
import { tickCourt, courtCmd } from './court.js';
import { tickEvents, eventCmd } from './events.js';
import * as VB from './verband.js';
import * as BR from './bresche.js';
import { leibFrei } from './leibwehr.js';
import { ebne } from './ebnen.js';
import { abschnitt } from './mauerwuchs.js';
import { tickLauf, tickHeer, heerCmd, heerFrei } from './sturmlauf.js';
const EMPTY_STORES = [];
import { tickAudienz, audienzCmd } from './audienz.js';
import './wende.js'; // Taten der Wendepunkte in den Missionen
import { fallgrund } from './ai-belagerung.js';
import { drillCmd } from './drill.js';
import { PH } from '../core/taktmesser.js';
import * as PR from './besatzung.js';
import { weltzeit } from '../data/preussen/kalender.js';
import { kalenderZeit } from './preussen-kalender.js';
import { MELDUNG } from '../data/preussen/namen.js';
import { tickPreussen, preussenCmd } from './preussen.js';
import { endSiteVisits } from './musse.js';
import { merke as baumfaellt, liegende } from './baumfall.js';
import { endHouseVisits } from './regung.js';
import { schonGrund, tickSchonzeit } from './schonzeit.js';
import { tickWuchs } from '../core/dorfplan.js';
import { haushalte, ergaenze, abgang, uebergib, fortgezogen, alsMann, vertreten, merke } from './person.js';
import { tickPionier, pionierCmd, autoStartWennVorrueckt, pfaehleSichern, pfaehleLaden } from './field-pionier.js';
import { tickDoktrin, kriegskasseCmd } from './field-doktrin.js';
import { spawnLordDuoAndGarde, promoteSurvivingLord, tickBergfried, bergfriedCmd } from './bergfried.js';
import { handleCastleDefeat, eroberungCmd, tickEroberung } from './eroberung.js';

const HP2 = Math.PI / 2;
export const rotPt = (x, z, r) => r === 1 ? [z, -x] : r === 2 ? [-x, -z] : r === 3 ? [-z, x] : [x, z];
export const unrotPt = (x, z, r) => rotPt(x, z, (4 - r) & 3);
export const COLORS = ['#2c63ad', '#b5312a', '#2f7d3b', '#d9a21b', '#7a3f98', '#d9702b', '#1f9a96', '#4a4f58', '#c4588a'];
export const COLOR_NAMES = ['Blau', 'Rot', 'Grün', 'Gold', 'Violett', 'Orange', 'Türkis', 'Eisen', 'Rosé'];

// Befehle kommen aus Oberflaeche, KI und Spielstaenden: Zahlen, Punkte und Listen erst pruefen. null = unbrauchbar
const NUM = ['x', 'z', 'n', 'v', 'm', 'i', 'rot', 'dir', 'id', 'tg', 'min', 'max', 'on', 'ok'], fin = Number.isFinite;
function tidy(w, o) {
  if (!o || typeof o !== 'object') return null; const c = { ...o }; for (const k of NUM) { if (c[k] === null || c[k] === undefined) { if (k !== 'min' && k !== 'max') delete c[k]; continue; } if (typeof c[k] === 'boolean') c[k] = c[k] ? 1 : 0; if (!fin(c[k])) return null; }
  if (c.pts !== undefined && c.pts !== null) { if (!Array.isArray(c.pts)) return null; c.pts = c.pts.filter(q => Array.isArray(q) && fin(q[0]) && fin(q[1]) && w.inside(q[0], q[1])).slice(0, 4000); } else delete c.pts;
  if (c.ids !== undefined && c.ids !== null) { if (!Array.isArray(c.ids)) return null; c.ids = [...new Set(c.ids)].filter(fin); } else delete c.ids; if (c.w !== undefined && c.w !== null) { const q = c.w; if (!Array.isArray(q) || !fin(q[0]) || !fin(q[1]) || !w.inside(q[0], q[1])) return null; c.w = [q[0] | 0, q[1] | 0]; } else delete c.w; if (c.b === null) delete c.b; else if (typeof c.b === 'object') return null;
  if (c.x !== undefined && c.z !== undefined && !w.inside(c.x, c.z)) { c.x = Math.max(1, Math.min(w.N - 2, c.x)); c.z = Math.max(1, Math.min(w.N - 2, c.z)); } return c;
}
const leer = u => UNITS[u.u].engine && !u.cw?.length; // verlassenes Geraet bedroht niemanden
const GEMISCHT = -999; // Gitterzelle mit Leuten mehrerer Spieler, siehe gridBuild
// Spuren im Boden. trail ist frisch und vergeht für alle gleich schnell, danach richten sich Wegsuche, Muße, Wache, Förster und Festtafel. pfad ist, was man sieht: Je tiefer ausgetreten, desto mehr wächst je Runde zu, also bleibt ein begangener Weg stehen, und ein verlassener wird wieder Wiese
function verwachse(w, runde) { const { trail, pfad } = w, n = BAL.PFAD.teiler; for (let i = 0; i < trail.length; i++) { if (trail[i] > 0) trail[i]--; if (pfad[i] > (i * 37 + runde) % n) pfad[i]--; } }
export class World {
  constructor(map, opt = {}) {
    if (!map) return;
    this.map = map; this.N = map.N; const S = this.N * this.N;
    this.opt = { crime: true, waste: true, rats: true, illness: true, events: true, fire: true, peace: 0, difficulty: 2, limit: 700, ...(opt.settings || {}) };
    this.t = 0; this.rng = new RNG((opt.seed ?? map.seed ?? 1) >>> 0); this.nid = 1;
    this.h = Float32Array.from(map.h);
    this.occ = new Int32Array(S); this.wk = new Uint8Array(S); this.wown = new Int8Array(S).fill(-1); this.whp = new Uint16Array(S); this.top = new Float32Array(S);
    this.moat = new Uint8Array(S); this.moatOwn = new Int8Array(S).fill(-1); this.pitch = new Uint8Array(S); this.trail = new Uint8Array(S); this.pfad = new Uint8Array(S); this.dugW = new Uint8Array(S);
    this.units = []; this.blds = []; this.uid = new Map(); this.bidm = new Map(); this.trees = []; this.treeAt = new Int32Array(S).fill(-1); this.shots = []; this.ladders = []; this.waste = []; this.rats = []; this.sites = []; this.fires = [];
    this.ev = []; this.pl = []; this.over = null; this.mission = null; this.flags = {}; this.pfaehle = []; BR.neu(this); VB.neu(this);
    for (const t of map.trees || []) this.addTree(t.x, t.z, t.k, t.g ?? 1, t.s ?? 1);
    this.nav = new Nav(this); this.gridInit();
    (opt.players || []).forEach((p, i) => this.addPlayer(p, i));
    for (const s of map.sites || []) this.addSite(s);
    for (const c of map.camps || []) { const b = this.place('camp', -2, Math.round(c.x) - 2, Math.round(c.z) - 2, 0, { free: true }); if (b) b.v = this.rng.int(3); }
    for (const h of map.herds || []) for (let i = 0; i < (h.n || 5); i++) this.addBeast(i === 0 ? 'stag' : 'deer', h.x + this.rng.range(-3, 3), h.z + this.rng.range(-3, 3), { hx: h.x, hz: h.z });
    for (const h of map.packs || []) for (let i = 0; i < (h.n || 3); i++) this.addSoldier('wolf', -2, h.x + this.rng.range(-2, 2), h.z + this.rng.range(-2, 2), { hx: h.x, hz: h.z });
    this.nav.touch(); this.nav.update(); for (const p of this.pl) this.nav.regions(p.id); // Gebietskarten gleich beim Laden, nicht erst im ersten Takt
  }

  // ---------- Grundabfragen ----------
  bld(id) { return this.bidm.get(id); }
  unit(id) { return this.uid.get(id); }
  idx(x, z) { return (z | 0) * this.N + (x | 0); }
  inside(x, z, m = 0) { return x >= m && z >= m && x < this.N - m && z < this.N - m; }
  friend(a, b) { if (a === b) return true; const p = this.pl[a], q = this.pl[b]; return !!(p && q && p.team === q.team); }
  foe(a, b) { if (a === b) return false; if (a === -1 || b === -1) return false; if (a === -2 || b === -2) return true; if (this.pl[a]?.neutral || this.pl[b]?.neutral) return false; if (this.ruhig) return false; return !this.friend(a, b); } // ruhig: Schonzeit, siehe schonzeit.js
  emit(k, o) { if (this.ev.length < 4000) this.ev.push({ k, ...o }); }
  sfx(id, x, z, v) { this.emit('sfx', { id, x, z, v }); }
  fx(id, x, y, z, o) { this.emit('fx', { id, x, y, z, ...o }); }
  msg(pl, id, lvl = 1, x, z, a) { const k = this.flags.pr && MELDUNG[id]; if (k) return this.emit('msg', { pl, id, lvl, x, z, txt: k[0], bild: k[1] }); this.emit('msg', { pl, id, lvl, x, z, a }); }
  // Bodenhoehe, passend zur Dreiecksteilung (Diagonale von (0,0) nach (1,1))
  hAt(x, z) {
    const N = this.N, h = this.h; x = Math.max(0, Math.min(N - 0.001, x)); z = Math.max(0, Math.min(N - 0.001, z)); const xi = x | 0, zi = z | 0, fx = x - xi, fz = z - zi, W = N + 1, a = h[zi * W + xi], b = h[zi * W + xi + 1], c = h[(zi + 1) * W + xi], d = h[(zi + 1) * W + xi + 1];
    return (fx > fz ? a + (b - a) * fx + (d - b) * fz : a + (d - c) * fx + (c - a) * fz) + (this._sn ? BR.schuttAt(this, x, z) : 0); // Schutt gefallener Mauern liegt obenauf
  }
  tileH(i) { const x = i % this.N, z = (i / this.N) | 0, W = this.N + 1, h = this.h; return (h[z * W + x] + h[z * W + x + 1] + h[(z + 1) * W + x] + h[(z + 1) * W + x + 1]) / 4; }
  nodeY(n) { const S = this.N * this.N; if (n >= S) { const d = this.nav.deck[n - S]; return d > NO_DECK ? d : this.tileH(n - S); } const b = this.occ[n] && this.bld(this.occ[n]); return this.hAt(n % this.N + 0.5, ((n / this.N) | 0) + 0.5) + (b && b.t === 'stairs' ? (b.sh || 3.2) * 0.22 : 0); }
  time() { if (this.opt.tagebuch) return weltzeit(this.opt.tagebuch, this.t, Math.floor(this.t / BAL.WEEK)); const k = this.flags?.kal && kalenderZeit(this); if (k) return k; const t = this.t + (this.opt.start || 0), y = Math.floor(t / BAL.YEAR), s = Math.floor(t % BAL.YEAR / BAL.SEASON), m = Math.floor(t % BAL.YEAR / BAL.MONTH); return { year: 1250 + y + (m > 9 ? 1 : 0), season: s, month: m, week: Math.floor(t / BAL.WEEK), f: (t % BAL.YEAR) / BAL.YEAR }; }

  // ---------- Spieler ----------
  addPlayer(p, i) {
    const pre = BAL.START[p.preset || 'normal'] || BAL.START.normal, goods = Object.fromEntries(GOOD_IDS.map(g => [g, 0]));
    const pl = { id: i, name: p.name || 'Burgherr', sex: p.sex || 'm', lord: p.lord || null, partei: p.partei || LORDS[p.lord]?.partei || null, bauweise: p.bauweise || LORDS[p.lord]?.bauweise || PARTEIEN[p.partei || LORDS[p.lord]?.partei]?.bauweise || null, ai: p.ai || null, team: p.team ?? i, color: p.color ?? i, arms: p.arms || null, alive: true, gold: p.gold ?? pre.gold, goods, honour: p.honour ?? 0, honourAll: 0, rank: p.rank || 1, maxRank: p.maxRank || 8,
      virt: { milte: 20, maze: 20, triuwe: 20, staete: 20, zuht: 20 }, pop: BAL.POP_START, popSum: 0, popList: [], people: 0, idle: 0, homes: 0, tax: 4, ration: 2, regime: 3, guilds: {}, auto: {}, mods: { income: p.income ?? 1, atk: 1, ...(p.mods || {}) }, events: [], week: { food: 0, foodIn: 0, gold: 0, ale: 0, honour: 0 }, stats: { killed: 0, lost: 0, razed: 0, built: 0, goldIn: 0, food: 0, recruited: 0, honour: 0, feasts: 0 }, hist: [], undo: [], born: 40, keep: 0, lordId: 0, seen: {}, locked: p.locked || null, bver: 1, near: 0, festive: 0, pr: 0, cov: { ale: 0, faith: 0, bath: 0 }, ...(p.kern ? { kern: p.kern } : null), ...(p.neutral ? { neutral: 1 } : null) }; // kern: wessen Hauptburg hier steht, wenn nicht die des Burgherrn selbst
    if (p.nokeep && p.people === 0) pl.fieldArmy = true;
    this.pl[i] = pl; const s = this.map.starts[p.start ?? i]; pl.sx = p.lordAt?.x ?? s?.x ?? this.N / 2; pl.sz = p.lordAt?.z ?? s?.z ?? this.N / 2; if (!s || p.nokeep) { if (p.lordAt) this.spawnLord(pl, p.lordAt.x, p.lordAt.z); return pl; }
    const kx = Math.round(s.x) - 4, kz = Math.round(s.z) - 4, k = this.place('keep', i, kx, kz, p.rot || 0, { free: true, lvl: p.keepLvl || 0, done: true }); pl.keep = k.id; pl.sx = k.cx; pl.sz = k.cz;
    this.spawnLord(pl, ...this.toWorld(k, 0, 6));
    if (p.stock !== false) { // Startlager neben der Burg
      const spot = (t, ox, oz) => { for (let r = 0; r < 14; r++) for (let a = 0; a < 12; a++) { const x = Math.round(k.cx + ox + Math.cos(a * 0.5236) * r - BLD[t].s[0] / 2), z = Math.round(k.cz + oz + Math.sin(a * 0.5236) * r - BLD[t].s[1] / 2); if (!this.canBuild(i, t, x, z, 0, { free: true })) return this.place(t, i, x, z, 0, { free: true, done: true }); } };
      spot('stock', 8.4, 3); spot('granary', -9, 3); if (pre.armoury) spot('armoury', -9, -4); if (pre.stocks > 1) spot('stock', 8.4, -2); // 8.4: links wie rechts zwei Kacheln Abstand, sonst steht das Lager im Weg eines Osttors
      for (const [g, n] of Object.entries({ ...(p.goods || pre.goods), ...(p.food || pre.food) })) goods[g] = n;
    } else for (const [g, n] of Object.entries(p.goods || {})) goods[g] = n;
    const people = p.people ?? 8; for (let j = 0; j < people; j++) spawnCiv(this, pl); haushalte(this, this.units.filter(u => u.pl === i));
    const mit = []; for (const [u, n] of Object.entries(p.troops || {})) for (let j = 0; j < n; j++) mit.push(this.addSoldier(u, i, k.cx + this.rng.range(-4, 4), k.cz + 6 + this.rng.range(0, 3)).id);
    if (p.faehnlein && mit.length) pl.gefolge = mit; // gebildet wird es in ready(), wenn die Karte steht
    return pl;
  }
  spawnLord(pl, x, z) { spawnLordDuoAndGarde(this, pl, x, z); return this.unit(pl.lordId); }
  addUnit(o) {
    const u = Object.assign(blank(), { id: this.nid++, yaw: this.rng.next() * 6.28, at: this.t, off: this.rng.range(-0.28, 0.28), of2: this.rng.range(-0.28, 0.28), sd: this.rng.next() }, o);
    if (o.y === undefined) u.y = this.hAt(u.x, u.z); u.ox = u.x; u.oy = u.y; u.oz = u.z; this.units.push(u); this.uid.set(u.id, u); const i = ((u.z / this.gs) | 0) * this.gw + ((u.x / this.gs) | 0); if (this.grid[i]) { this.grid[i].push(u); this._eins[i] = GEMISCHT; } if (UNITS[u.u]?.box) this._kasten.push(u); return u;
  }
  addSoldier(t, pl, x, z, o = {}) { const d = UNITS[t]; const n = this.nav.nearest(x, z, pl, -1, 12); if (n >= 0 && !o.exact) { const nx = n % this.N, nz = (n / this.N) | 0; if ((x | 0) !== nx || (z | 0) !== nz) { x = nx + 0.5; z = nz + 0.5; } } return this.addUnit({ u: t, kind: d.kind, pl, x, z, hp: d.hp, mhp: d.hp, mil: 1, st: 'defend', cd: this.rng.int(10), o: null, oq: [], tg: 0, hx: x, hz: z, ...o }); }
  addBeast(kind, x, z, o = {}) { return this.addUnit({ u: 'wild', kind, pl: -1, x, z, hx: x, hz: z, hp: 30, mhp: 30, wt: this.rng.int(80), ...o }); }
  addTree(x, z, k, g = 1, s = 1) { const i = this.idx(x, z); if (this.treeAt[i] >= 0) return null; const t = { id: this.trees.length, x, z, k, g, s, st: 0, r: 0 }; this.trees.push(t); this.treeAt[i] = t.id; return t; }
  cutTree(t, silent, dir) {
    if (!t || t.st === 2) return;
    if (dir === undefined && t.r && this.gefaellt) this.gefaellt = this.gefaellt.filter(([id]) => id !== t.id);
    t.st = 2; t.r = 0; this.treeAt[this.idx(t.x, t.z)] = -1;
    if (!silent) { if (dir !== undefined) baumfaellt(this, t, dir); this.emit('tree', { id: t.id, st: 2, dir, t: this.t }); }
    else this.emit('tree', { id: t.id, st: 3 });
  }
  addSite(s) { const b = this.place('hamlet', -1, Math.round(s.x) - 3, Math.round(s.z) - 3, s.rot || 0, { free: true, done: true }); if (!b) return; b.good = s.good || 'wood'; b.gn = s.n || 10; b.name = s.name || 'Weiler'; b.cap = 0; b.v = ['wood', 'stone', 'cheese', 'wheat'].indexOf(b.good) + 1 || 0; this.sites.push(b.id); }

  // ---------- Gebaeude ----------
  dims(t, rot) { const s = BLD[t].s; return rot & 1 ? [s[1], s[0]] : [s[0], s[1]]; }
  // Kachel -> oertliche Kachel bei Drehung 0
  localTile(b, i) { const x = i % this.N, z = (i / this.N) | 0, s = BLD[b.t].s, [px, pz] = unrotPt(x + 0.5 - b.cx, z + 0.5 - b.cz, b.rot); return [Math.floor(px + s[0] / 2), Math.floor(pz + s[1] / 2)]; }
  toWorld(b, x, z) { const [px, pz] = rotPt(x, z, b.rot); return [b.cx + px, b.cz + pz]; }
  tileRole(b, i) {
    const d = BLD[b.t], [lx, lz] = this.localTile(b, i);
    if (d.gate) { const p = d.gate.pass.some(q => q[0] === lx && q[1] === lz); return { solid: p ? 2 : 1, dk: 2, deck: b.prog >= 1 ? b.y + plattform(b) : NO_DECK }; }
    if (b.t === 'stairs') return lz === 0 ? { solid: 1, dk: 3, deck: b.y + (b.sh || 3.2) * 0.76 } : { solid: 0 };
    if (b.t === 'bridge') return { solid: 2 };
    if (d.top) return { solid: 1, dk: 2, deck: b.prog >= 1 ? b.y + plattform(b) : NO_DECK };
    if (d.walk === 'open') return { solid: this.nav.fixed[i] };
    if (Array.isArray(d.walk)) return { solid: d.walk.some(r => lx >= r[0] && lz >= r[1] && lx <= r[2] && lz <= r[3]) ? 1 : this.nav.fixed[i] };
    return { solid: 1 };
  }
  bridgeGate(b) { if (b.t !== 'bridge') return null; const g = this.bld(b.gid); return g ? g.gate : null; }
  *tiles(b) { for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) yield z * this.N + x; }
  // Verbindungen fuer Treppen, Tuerme und Tore
  structLinks(b, add) {
    const d = BLD[b.t], N = this.N, S = N * N;
    if (b.t === 'stairs') { let g = -1, u = -1; for (const i of this.tiles(b)) { if (this.localTile(b, i)[1] === 0) u = i; else g = i; } if (g >= 0 && u >= 0) add(g, u + S, 3.4, -1); return; }
    if (!d.top) return;
    const k = this.tuerplatz(b), L = b._tp; if (k < 0) b.dx = b.dz = -1; else { const i = L[k]; b.dx = i % N; b.dz = (i / N) | 0; add(i, L[k + 1] + S, 4 + plattform(b) * 0.5, b.pl); }
  }
  // Tuer eines Turms oder Tors: bevorzugt die Seite, in die das Gebaeude zeigt, sonst die naechste freie; im geschlossenen Ring immer zum Hof. Die Reihenfolge der Plaetze haengt nur am Bauwerk und wird gemerkt, b._tp = [Kachel davor, Kachel im Turm, …]. Ergebnis: Stelle in b._tp, -1 = keine
  tuerplatz(b) {
    const d = BLD[b.t], N = this.N; let L = b._tp; if (!L) { L = b._tp = []; for (let r = 0; r < 4; r++) { const q = (b.rot + (d.gate ? r + 2 : r)) & 3, dx = [0, 1, 0, -1][q], dz = [1, 0, -1, 0][q], n = dx ? b.d : b.w; for (let k = 0; k < n; k++) { const o = Math.floor(n / 2) + (k & 1 ? -(k + 1 >> 1) : k >> 1); if (o < 0 || o >= n) continue; const x = dx ? (dx > 0 ? b.x + b.w : b.x - 1) : b.x + o, z = dz ? (dz > 0 ? b.z + b.d : b.z - 1) : b.z + o; if (this.inside(x, z, 1)) L.push(z * N + x, (z - dz) * N + x - dx); } } }
    for (let inn = 1; inn >= 0; inn--) for (let k = 0; k < L.length; k += 2) { const i = L[k]; if (this.nav.solid[i] === 0 && !this.occ[i] && (!inn || this.nav.inner(i))) return k; } return -1;
  }
  // Dasselbe als [x, z, dx, dz], auch fuer einen Bauschatten { t, x, z, w, d, rot }
  tuer(b) { const k = this.tuerplatz(b), N = this.N; if (k < 0) return null; const i = b._tp[k], j = b._tp[k + 1], x = i % N, z = (i / N) | 0; return [x, z, x - j % N, z - ((j / N) | 0)];
  }
  costOf(t) { return BLD[t] ? BLD[t].cost : WALLS[t].cost; }
  has(pl, cost, mul = 1) { const p = this.pl[pl]; for (const [g, n] of Object.entries(cost)) if ((g === 'gold' ? p.gold : g === 'honour' ? p.honour : p.goods[g]) + 1e-6 < n * mul) return g; return null; }
  pay(pl, cost, mul = 1) { const p = this.pl[pl]; for (const [g, n] of Object.entries(cost)) { const v = Math.ceil(n * mul - 1e-6); if (g === 'gold') p.gold -= v; else if (g === 'honour') p.honour -= v; else p.goods[g] -= v; } }
  refund(pl, cost, mul) { const p = this.pl[pl]; if (!p) return; for (const [g, n] of Object.entries(cost)) { const v = Math.floor(n * mul + 1e-6); if (g === 'gold') p.gold += v; else if (g === 'honour') p.honour += v; else p.goods[g] += v; } }
  goodName(g) { return g === 'gold' ? 'Gold' : g === 'honour' ? 'Ehre' : GOODS[g].n; }
  bleibt(b) { return b.t === 'keep' || b.t === 'hamlet' || (b.t.startsWith('mb_') && BLD[b.t].cat === 'castle'); } // laesst sich nicht abreissen: Hauptburg, Weiler, die Fluegel der Marienburg
  // wie count, aber nur Haeuser, in denen auch jemand arbeitet
  staffed(pl, t) { return this.blds.reduce((n, b) => n + (b.pl === pl && b.t === t && b.prog >= 1 && b.ws?.length ? 1 : 0), 0); }
  count(pl, t, all) {
    const bv = this._bver || 0;
    if (this._cv !== bv) { this._cv = bv; this._cDone = null; this._cAll = null; }
    const M = all ? (this._cAll ||= new Map()) : (this._cDone ||= new Map());
    let byPl = M.get(pl);
    if (!byPl) { byPl = new Map(); M.set(pl, byPl); }
    let n = byPl.get(t);
    if (n === undefined) { n = 0; for (const b of this.blds) if (b.pl === pl && b.t === t && (all || b.prog >= 1)) n++; byPl.set(t, n); }
    return n;
  }
  unlocked(pl, t) { const d = BLD[t] || WALLS[t], p = this.pl[pl]; if (!d || d.unbuildable || (d.partei && d.partei !== p.partei)) return false; if (p.locked && p.locked.includes(t)) return false; return p.rank >= (d.rank || 1); }
  // null = erlaubt, sonst Begruendung
  canBuild(pl, t, x, z, rot = 0, o = {}) {
    const d = BLD[t]; if (!d) return 'Unbekanntes Gebäude'; const p = this.pl[pl]; x |= 0; z |= 0; rot &= 3; if (!p && !o.free) return 'Kein Spieler';
    if (!o.free) {
      if (d.unbuildable) return 'Nicht baubar'; if (d.partei && d.partei !== p.partei) return `Das baut nur: ${PARTEIEN[d.partei]?.kurz || d.partei}`; if (p.locked && p.locked.includes(t)) return 'In dieser Mission nicht verfügbar';
      if (p.rank < d.rank) return `Erst ab Rang ${BAL.RANKS[d.rank - 1][p.sex === 'f' ? 'f' : 'm']}`;
      if (d.max && this.count(pl, t, true) >= d.max) return d.max === 1 ? 'Davon gibt es schon eins' : `Höchstens ${d.max} erlaubt`;
      const m = this.has(pl, d.cost); if (m) return `Es fehlt ${this.goodName(m)}: ${Math.ceil(d.cost[m] - (m === 'gold' ? p.gold : m === 'honour' ? p.honour : p.goods[m]))}`;
    }
    const N = this.N;
    if (d.onTower) { const b = this.bld(this.occ[this.idx(x, z)]); if (!b || !BLD[b.t].mount) return 'Muss auf einen Viereckturm, Rundturm oder eine Bastion'; if (b.pl !== pl) return 'Nicht dein Turm'; if (b.prog < 1) return 'Der Turm ist noch im Bau'; if (b.mnt) return 'Hier steht schon ein Geschütz'; return null; }
    if (d.onWall) { const i = this.idx(x, z), dk = this.nav.deck[i] > NO_DECK; if (!this.inside(x, z, 2)) return 'Außerhalb der Karte'; if (this.attAt(x, z)) return 'Hier steht schon etwas'; const T = dk && this.occ[i] ? this.bld(this.occ[i]) : null; if (T?.form && zugestellt(T, ...this.localTile(T, i))) return 'Hier ist oben kein Platz'; if (dk) { const own = this.wk[i] ? this.wown[i] : this.bld(this.occ[i])?.pl; return own === pl ? null : 'Nicht deine Mauer'; } if (d.onWall === 'only') return 'Muss auf Mauer, Tor oder Turm stehen'; }
    const [w, dd] = this.dims(t, rot); if (x < 3 || z < 3 || x + w > N - 3 || z + dd > N - 3) return 'Zu nah am Kartenrand';
    let lo = 1e9, hi = -1e9, dep = 0, fert = 0, n = w * dd, moat = 0; const castle = d.cat === 'castle' && t !== 'keep', T = this.map.ter;
    if (d.wasser) { for (let zz = z; zz < z + dd; zz++) for (let xx = x; xx < x + w; xx++) { const i = zz * N + xx; if (this.occ[i] || this.wk[i]) return 'Hier steht schon etwas'; } return null; } // Brücken und Pfähle auf festen Karten: über Land, Ufer und tiefes Wasser
    for (let zz = z; zz < z + dd; zz++) for (let xx = x; xx < x + w; xx++) {
      const i = zz * N + xx; if (this.occ[i]) return 'Hier steht schon etwas'; if (this.wk[i]) { if (t === 'stairs' && this.wown[i] === pl) return 'Die Treppe gehört neben die Mauer'; if (!castle || this.wown[i] !== pl || t === 'pit' || t === 'logs' || t === 'stairs') return 'Mauer im Weg'; }
      if (this.moat[i]) { moat++; if (t !== 'bridge') return 'Graben im Weg'; } if (this.pitch[i] && t !== 'bridge') return 'Pechgraben im Weg';
      if (T[i] === TER.DEEP || (T[i] === TER.SHALLOW && t !== 'bridge')) return 'Nicht auf dem Wasser'; if (T[i] === TER.MARSH && !(d.need && d.need.dep === 3)) return 'Zu sumpfig'; if (this.nav.fixed[i]) return 'Zu steil';
      if (d.need && d.need.dep && this.map.dep[i] === d.need.dep) dep++; if (FERTILE.has(T[i])) fert++;
    }
    for (let zz = z; zz <= z + dd; zz++) for (let xx = x; xx <= x + w; xx++) { const h = this.h[zz * (N + 1) + xx]; if (h < lo) lo = h; if (h > hi) hi = h; }
    if (hi - lo > (w * dd <= 4 ? 1.6 : BUILD_SLOPE)) return 'Zu steil';
    if (d.need) {
      if (d.need.dep && dep < n * 0.4) return ['', 'Braucht ein Steinvorkommen', 'Braucht ein Eisenvorkommen', 'Braucht ein Pechmoor'][d.need.dep];
      if (d.need.fertile && fert < n * d.need.fertile) return `Boden nicht fruchtbar genug (${Math.round(fert / n * 100)} %)`;
      if (d.need.near === 'water') { let ok = false; for (let zz = z - 5; zz < z + dd + 5 && !ok; zz++) for (let xx = x - 5; xx < x + w + 5; xx++) if (this.inside(xx, zz)) { const tt = T[zz * N + xx]; if (tt === TER.DEEP || tt === TER.SHALLOW) { ok = true; break; } } if (!ok) return 'Muss nahe am Wasser stehen'; }
    }
    if (t === 'bridge' && !o.free && !this.gateFor(pl, x, z, w, dd)) return 'Muss direkt vor ein eigenes Tor';
    if (!o.free) {
      const cx = x + w / 2, cz = z + dd / 2, F = this.feuerstelle(pl); if (F && Math.abs(F[0] - cx) < w / 2 + 1.4 && Math.abs(F[1] - cz) < dd / 2 + 1.4) return 'Hier brennt das Feuer vor der Hauptburg';
      if (pl === 0 && this.flags?.bauzone?.t === t) { const why = zonenGrund(this, cx, cz); if (why) return why; } // Baustreifen einer Mission
      for (const b of this.blds) if (b.pl >= 0 && this.foe(b.pl, pl) && Math.abs(b.cx - cx) < 13 && Math.abs(b.cz - cz) < 13) return 'Zu nah an feindlichen Gebäuden';
      for (const u of this.near(cx, cz, 7)) if (u.mil && this.foe(u.pl, pl) && u.hp > 0 && u.u !== 'wolf' && !leer(u)) return 'Feinde sind zu nah';
      if (!p.ai && !o.plan) return this.gateBlocked(pl, t, x, z, rot);
    }
    return null;
  }
  // Hauptburgen ohne Hof (Orden, Danzig): Das Feuer brennt vor der Tür, der Platz ringsum bleibt frei
  feuerstelle(pl) { const p = this.pl[pl], S = p && SPOTS[p.bauweise + ':keep'], b = S?.feuer && this.bld(p.keep); return b ? this.toWorld(b, ...S.feuer) : null; }
  // Kacheln unmittelbar vor und hinter dem Durchgang eines Tores: [[davor…], [dahinter…]]
  gateEnds(t, x, z, rot) {
    const s = BLD[t].s, [w, d] = this.dims(t, rot), L = [...new Set(BLD[t].gate.pass.map(q => q[0]))]; return [-1, s[1]].map(lz => L.map(lx => { const [a, c] = rotPt(lx + 0.5 - s[0] / 2, lz + 0.5 - s[1] / 2, rot); return this.idx(x + w / 2 + a, z + d / 2 + c); }));
  }
  // Ein zugestelltes Tor steht offen da und lässt trotzdem niemanden durch: Das merkt man sonst erst, wenn nichts mehr im Lager ankommt
  gateBlocked(pl, t, x, z, rot) {
    const zu = i => this.nav.solid[i] && (this.wk[i] || this.occ[i]); if (BLD[t].gate) { const [a, b] = this.gateEnds(t, x, z, rot); return a.every(zu) || b.every(zu) ? 'Hier käme niemand durchs Tor, davor oder dahinter ist es zugestellt' : null; } if (t === 'bridge' || t === 'pit') return null;
    const [w, d] = this.dims(t, rot), drin = i => { const X = i % this.N, Z = (i / this.N) | 0; return X >= x && X < x + w && Z >= z && Z < z + d; }; for (const b of this.blds) if (b.pl === pl && b.gate && Math.abs(b.cx - x) < 14 && Math.abs(b.cz - z) < 14 && this.gateEnds(b.t, b.x, b.z, b.rot).some(S => S.some(drin) && !S.every(zu) && S.every(i => zu(i) || drin(i)))) return 'Das stünde genau vor dem Tor'; return null;
  }
  gateFor(pl, x, z, w, d) { for (const b of this.blds) { if (b.pl !== pl || !b.gate) continue; const gx = Math.min(b.x + b.w, x + w) - Math.max(b.x, x), gz = Math.min(b.z + b.d, z + d) - Math.max(b.z, z); if ((gx > 0 && (z + d === b.z || z === b.z + b.d)) || (gz > 0 && (x + w === b.x || x === b.x + b.w))) return b; } return null; }
  attAt(x, z) {
    const bv = this._bver || 0;
    if (this._av !== bv) {
      this._av = bv;
      const m = this._am ||= new Map(); m.clear();
      const N = this.N;
      for (const b of this.blds) if (b.att) { const k = b.z * N + b.x; if (!m.has(k)) m.set(k, b); }
    }
    return this._am.get((z | 0) * this.N + (x | 0)) || null;
  }
  // sinnvolle Drehung fuer Tore, Treppen und Tuerme
  suggestRot(pl, t, x, z) {
    const d = BLD[t], N = this.N, wl = (a, b) => this.inside(a, b) && (this.wk[b * N + a] > 0 || (this.occ[b * N + a] && BLD[this.bld(this.occ[b * N + a]).t].top)), K = this.bld(this.pl[pl].keep), kx = K ? K.cx : N / 2, kz = K ? K.cz : N / 2;
    if (t === 'stairs') { // Oberkante (oertlich z=0) zur Mauer
      for (const r of [0, 1, 2, 3]) { const [w, dd] = this.dims(t, r), b = { t, x, z, w, d: dd, rot: r, cx: x + w / 2, cz: z + dd / 2 }; for (let k = 0; k < 2; k++) { const i = (z + (dd > 1 ? k : 0)) * N + x + (w > 1 ? k : 0); if (this.localTile(b, i)[1] === 0) { const [ox, oz] = rotPt(0, -1, r); const a = i % N + ox, c = ((i / N) | 0) + oz; if (this.inside(a, c) && this.wk[c * N + a] > 1) return r; } } } return null;
    }
    if (d.gate) { const [w, dd] = [d.s[0], d.s[1]]; let ew = 0, ns = 0; const m = Math.floor(dd / 2), k = Math.floor(w / 2); if (wl(x - 1, z + m)) ew++; if (wl(x + w, z + m)) ew++; if (wl(x + k, z - 1)) ns++; if (wl(x + k, z + dd)) ns++; for (let q = 0; q < w; q++) if (this.wk[(z + m) * N + x + q]) ew += 0.3; for (let q = 0; q < dd; q++) if (this.wk[(z + q) * N + x + k]) ns += 0.3; const cx = x + w / 2, cz = z + dd / 2; if (ew === ns && !ew) return null; return ew >= ns ? (cz > kz ? 0 : 2) : (cx > kx ? 1 : 3); }
    if (d.tower) { const dx = kx - (x + d.s[0] / 2), dz = kz - (z + d.s[1] / 2); return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 0 : 2); }
    return null;
  }
  place(t, pl, x, z, rot = 0, o = {}) {
    const d = BLD[t], p = this.pl[pl];
    if (d.onTower || (d.onWall && this.nav.deck[this.idx(x, z)] > NO_DECK)) {
      const T = d.onTower ? this.bld(this.occ[this.idx(x, z)]) : null, i = this.idx(x, z), b = { id: this.nid++, t, pl, x: x | 0, z: z | 0, rot: 0, w: 1, d: 1, cx: T ? T.cx : (x | 0) + 0.5, cz: T ? T.cz : (z | 0) + 0.5, y: T ? T.y + plattform(T) : this.nav.deck[i], lvl: 0, hp: d.hp, mhp: d.hp, prog: o.done ? 1 : 0, burn: 0, on: 1, busy: 0, v: 0, att: 1, tw: T ? T.id : 0, crew: [], cd: 0, yaw: 0, ammo: 0, born: o.free ? -1e9 : this.t };
      if (T) T.mnt = b.id; this.blds.push(b); this.bidm.set(b.id, b); this._bver = (this._bver || 0) + 1; this.emit('built', { b: b.id }); return b;
    }
    const [w, dd] = this.dims(t, rot), b = { id: this.nid++, t, pl, x, z, rot, w, d: dd, cx: x + w / 2, cz: z + dd / 2, y: 0, lvl: o.lvl || 0, hp: d.hp, mhp: d.hp, prog: o.done ? 1 : 0, burn: 0, on: 1, busy: 0, v: this.rng.int(12), ws: [], act: -99, why: '', born: o.free ? -1e9 : this.t };
    b.hp = b.mhp = this.maxHp(b); { const f = turmform(this, pl, t, o.form); if (f) setzeForm(b, f, wuchs(this, pl, t, f)); } // Form und Plattformhöhe stehen ab hier fest: data/turmformen.js
    for (const i of this.tiles(b)) { BR.schuttWeg(this, i); if (this.wk[i]) this.clearWall(i, true); }
    this.rode(x - 1, z - 1, x + w, z + dd); /* bis eine Kachel ringsum, sonst stehen Stämme an der Hauswand */ const hl = d.job?.hill; if (hl) { let lo = 1e9, hi = -1e9; for (let zz = z; zz <= z + dd; zz++) for (let xx = x; xx <= x + w; xx++) { const h = this.h[zz * (this.N + 1) + xx]; if (h < lo) lo = h; if (h > hi) hi = h; } if (hi - lo >= hl.d) b.hang = 1; } // vor dem Einebnen messen
    this.level(b); for (const i of this.tiles(b)) this.occ[i] = b.id;
    if (d.gate) b.gate = { m: 0, open: 0, cap: -1, ct: 0 }; if (t === 'bridge') { const g = this.gateFor(pl, x, z, w, dd); b.gid = g ? g.id : 0; b.gate = null; if ([...this.tiles(b)].some(i => this.moat[i])) for (const i of this.tiles(b)) { this.moat[i] = 2; this.moatOwn[i] = pl; this.dugW[i] = 100; } for (const i of this.tiles(b)) this.pitch[i] = 0; }
    if (t === 'stairs') this.lean(b);
    if (d.job) jobInit(this, b); if (d.store === 'stock') b.pile = 0;
    this.blds.push(b); this.bidm.set(b.id, b); this._bver = (this._bver || 0) + 1; if (p) { p.bver++; p.stats.built++; }
    if (d.gate) for (const q of this.blds) if (q.t === 'bridge' && q.pl === pl && !this.bld(q.gid) && this.gateFor(pl, q.x, q.z, q.w, q.d) === b) q.gid = b.id;
    for (const i of this.tiles(b)) this.nav.refresh(i); if (d.gate || t === 'bridge') this.nav.reset(); else if (d.top || t === 'stairs') this.nav.touch();
    // Separate idle residents only if this placement would put them on exactly the same tile.
    let claimed;
    for (const u of this.units) if (!u.up && u.x > x - 0.2 && u.x < x + w + 0.2 && u.z > z - 0.2 && u.z < z + dd + 0.2 && this.nav.solid[this.idx(u.x, u.z)] === 1) {
      let n = this.nav.nearest(u.x, u.z, u.pl);
      if (n < 0) continue;
      if (u.siteJob) cancelBuilder(this, u);
      if (o.manual && u.pl === pl && u.u === 'civ' && !u.job && !u.carry && !u.inside && !u.leave && !u.sick && !u.crim && this.occ[this.idx(u.x, u.z)] === b.id) {
        claimed ||= new Set();
        if (claimed.has(n)) n = this.siteStep(u, n);
        claimed.add(n);
      }
      if (verdraengt(this, u, n)) continue;
      u.x = n % this.N + 0.5; u.z = ((n / this.N) | 0) + 0.5; u.y = this.hAt(u.x, u.z); u.path = null;
    }
    if (this.t) verbaut(this, x, z, x + w, z + dd);
    this.emit('built', { b: b.id }); return b;
  }
  siteStep(u, n) {
    let best = n, distance = Infinity;
    for (const d of this.nav.D4) {
      const i = n + d, x = i % this.N + 0.5, z = (i / this.N | 0) + 0.5;
      if (this.nav.solid[i] || this.occ[i] || this.treeAt[i] >= 0 || this.moat[i] || this.pitch[i] || this.map.ter[i] === TER.SHALLOW) continue;
      const r = (x - u.x) ** 2 + (z - u.z) ** 2;
      if (r >= distance || this.fires.some(f => (f.x - x) ** 2 + (f.z - z) ** 2 < 0.85 ** 2)) continue;
      if (this.units.some(v => !v.up && !v.inside && v.hp > 0 && this.idx(v.x, v.z) === i)) continue;
      best = i; distance = r;
    }
    return best;
  }
  // Haltbarkeit: Grundwert, Ausbaustufe, Meisterbrief der Steinmetze
  maxHp(b) { const d = BLD[b.t]; return Math.round(d.hp * (b.lvl && d.up ? 1 + 0.5 * b.lvl : 1) * (d.cat === 'castle' && !b.att && this.pl[b.pl]?.guilds.masons ? 1.25 : 1)); }
  // Treppe so hoch wie die Mauer, an der sie lehnt; true = hat sich geaendert
  lean(b) { const old = b.sh; b.sh = old || 3.2; const [ox, oz] = rotPt(0, -1, b.rot); for (const i of this.tiles(b)) if (this.localTile(b, i)[1] === 0) { const j = i + ox + oz * this.N; if (this.wk[j] > 1) b.sh = Math.max(1.2, this.top[j] - b.y); } return b.sh !== old; }
  // Gelaende einebnen, Rand weich anschliessen
  level(b) {
    const W = this.N + 1, h = this.h; let s = 0, n = 0; for (let z = b.z; z <= b.z + b.d; z++) for (let x = b.x; x <= b.x + b.w; x++) { s += h[z * W + x]; n++; } b.y = Math.max(BAL.WATER_Y + 0.15, s / n);
    if (BLD[b.t].wasser) { b.y = Math.max(BAL.WATER_Y + 0.4, this.hAt(b.x + 0.5, b.cz), this.hAt(b.x + b.w - 0.5, b.cz)); return; } // Flussbett bleibt, die Bahn liegt auf Uferhöhe
    if (BLD[b.t].s[0] * BLD[b.t].s[1] <= 1) { b.y = this.hAt(b.cx, b.cz); return; }
    const r = ebne(h, this.N, b, b.y, i => this.occ[i] || this.wk[i]);
    if (!r) return;
    for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) {
      const i = z * this.N + x, wasFixed = this.nav.fixed[i];
      this.nav.initTile(i);
      if (this.nav.fixed[i] !== wasFixed) this._slopeVersion = (this._slopeVersion || 0) + 1;
      this.nav.refresh(i);
    }
    this.emit('terrain', { r });
  }
  remove(b, how = 'raze') {
    if (b.gone) return; endSite(this, b); b.gone = 1; const p = this.pl[b.pl]; if (b.t === 'keep' && p) p.kr = b.rot; if (b.horses && p) { p.goods.horse = Math.max(0, p.goods.horse - b.horses); b.horses = 0; } for (const id of [...(b.ws || [])]) { const u = this.unit(id); if (u) freistellen(this, u); } for (const id of b.crew || []) { const u = this.unit(id); if (u) { u.o = null; u.crew = 0; } }
    endSiteVisits(this, b);
    if (!b.att) { for (const i of this.tiles(b)) if (this.occ[i] === b.id) this.occ[i] = 0; for (const i of this.tiles(b)) this.nav.refresh(i); }
    if (b.mnt) { const m = this.bld(b.mnt); if (m) this.remove(m, how); } if (b.tw) { const T = this.bld(b.tw); if (T) T.mnt = 0; }
    if (b.gate) for (const q of this.blds) if (q.t === 'bridge' && q.gid === b.id) q.gid = 0;
    for (const q of [...this.blds]) if (q.att && !q.tw && !q.gone && q.x >= b.x && q.x < b.x + b.w && q.z >= b.z && q.z < b.z + b.d && q !== b) this.remove(q, how);
    this.dropFrom(b.x, b.z, b.w, b.d, how === 'raze' ? 0 : 45); const k = this.blds.indexOf(b); if (k >= 0) this.blds.splice(k, 1); this.bidm.delete(b.id); this._bver = (this._bver || 0) + 1; if (p) p.bver++; if (b.gate || b.t === 'bridge') this.nav.reset(); else this.nav.touch(); const si = this.sites.indexOf(b.id); if (si >= 0) this.sites.splice(si, 1);
    if (b.t === 'house') endHouseVisits(this, b);
    if (BLD[b.t].store && p && how !== 'raze') this.trimStores(p); this.emit('gone', { b: { id: b.id, t: b.t, pl: b.pl, cx: b.cx, cz: b.cz, y: b.y, w: b.w, d: b.d, lvl: b.lvl }, how });
  }
  // Abriss zuruecknehmen: was wegkam, steht wieder da, so heil wie vorher; die Erstattung geht zurueck. Liefert null oder die Absage
  wiederher(pl, u, back) {
    const p = this.pl[pl], g = this.has(pl, u.cost), nein = why => ({ ok: false, why }); if (g) return nein(`${this.goodName(g)} aus dem Abriss ist schon verbaut`);
    if (u.b) {
      const q = u.b, why = this.canBuild(pl, q.t, q.x, q.z, q.rot, { free: true }); if (why) return nein(why); const b = this.place(q.t, pl, q.x, q.z, q.rot, { lvl: q.lvl, done: q.prog >= 1 }); p.stats.built--; Object.assign(b, { hp: Math.min(q.hp, b.mhp), prog: q.prog, born: q.born, on: q.on }); if (q.site) b.site = q.site; if (q.rx !== undefined) { b.rx = q.rx; b.rz = q.rz; } if (q.eng) Object.assign(b, { eng: q.eng, bp: q.bp, bw: this.t, by: [] }); /* Rüstzelt: das angefangene Gerät gehört dazu */
      if (q.ph !== undefined) { b.ph = q.ph; b.grow = q.grow; b.left = q.left; if (q.hang) b.hang = q.hang; if (q.reif) b.reif = q.reif; if (q.cyc) b.cyc = q.cyc; }
      for (const e of p.undo) if (e.id === q.id) e.id = b.id;
    } else {
      const W = u.W.filter(([j]) => !this.occ[j] && !this.wk[j] && !this.moat[j]), G = u.G.filter(([j]) => !this.occ[j] && !this.wk[j] && !this.moat[j] && !this.pitch[j]); if (!W.length && !G.length) return nein('Dort steht inzwischen etwas'); for (const q of W) back(...q);
      for (const [j, m, pi, dug] of G) { this.moat[j] = m; this.pitch[j] = pi; this.dugW[j] = dug; this.moatOwn[j] = pl; this.nav.refresh(j); this.emit('wall', { x: j % this.N, z: (j / this.N) | 0 }); }
    }
    for (const [t, x, z, q] of u.A) {
      if (this.canBuild(pl, t, x, z, 0, { free: true })) continue;
      const b = this.place(t, pl, x, z, 0, { done: !q || q.prog >= 1 });
      if (!q) continue; // Alte Spielstände kennen nur Typ und Ort des fertigen Aufsatzes.
      const { id, ...zustand } = q;
      Object.assign(b, zustand, { hp: Math.min(q.hp, b.mhp) });
      if (b.site) b.ws = []; // Wie beim Hauptbau teilt die Baustelle freie Leute neu ein.
      for (const e of p.undo) if (e.id === id) e.id = b.id;
    }
    this.pay(pl, u.cost); p.undo.splice(p.undo.indexOf(u), 1); return null;
  }
  // Einheiten fallen herunter, wenn unter ihnen etwas einstuerzt
  dropFrom(x, z, w, d, dmg) { for (const u of this.units) if ((u.up || u.trb > 0) && u.x >= x && u.x < x + w && u.z >= z && u.z < z + d) { u.up = 0; u.trb = u.trp = u.trd = u.treppe = u.lift = u.lk = 0; u.path = null; const n = this.nav.nearest(u.x, u.z, u.pl); if (n >= 0 && this.nav.solid[this.idx(u.x, u.z)]) { u.x = n % this.N + 0.5; u.z = ((n / this.N) | 0) + 0.5; } u.y = this.hAt(u.x, u.z); if (dmg) hurt(this, u, dmg, -1); } }

  // ---------- Mauern ----------
  // o.free: ohne Ruecksicht auf Feinde (Kartenaufbau)
  canWall(pl, k, x, z, o = {}) {
    if (!this.inside(x, z, 3)) return 'Außerhalb'; const i = z * this.N + x, T = this.map.ter[i]; if (this.occ[i]) return 'Belegt'; if (this.nav.fixed[i] || T === TER.SHALLOW) return 'Ungeeigneter Boden'; const why = this.wallFree(pl, k, i); if (why || o.free) return why;
    for (const u of this.near(x + 0.5, z + 0.5, 6)) if (u.mil && u.u !== 'wolf' && this.foe(u.pl, pl) && !leer(u)) return 'Feinde sind zu nah';
    for (const b of this.blds) if (b.pl >= 0 && !b.att && BLD[b.t].cat === 'castle' && this.foe(b.pl, pl) && x >= b.x - 5 && x < b.x + b.w + 5 && z >= b.z - 5 && z < b.z + b.d + 5) return 'Zu nah an der feindlichen Burg';
    for (let c = z - 5; c <= z + 5; c++) for (let a = x - 5; a <= x + 5; a++) { const j = c * this.N + a; if (this.inside(a, c) && this.wk[j] && this.pl[this.wown[j]]?.alive && this.foe(this.wown[j], pl)) return 'Zu nah an der feindlichen Burg'; } return null;
  }
  wallFree(pl, k, i) {
    if (k === 'moat') return this.moat[i] || this.wk[i] || this.pitch[i] ? 'Belegt' : null; if (k === 'pitchline') return this.moat[i] || this.wk[i] || this.pitch[i] ? 'Belegt' : null;
    if (this.moat[i] || this.pitch[i]) return 'Graben'; if (this.wk[i] && (this.wown[i] !== pl || this.wk[i] >= WALLS[k].k)) return 'Steht schon'; return null;
  }
  // Direkt an Mauer, Turm und Tor steht kein Baum: Seine Krone würde durch den Wehrgang wachsen, und jeder Angreifer hätte eine Leiter
  rode(x0, z0, x1, z1) {
    // Ein gefällter Stamm steht nicht mehr in treeAt. Beim Räumen des
    // Bauplatzes verschwindet er samt Wegsperre, auch wenn der Bau abbricht.
    if (this.gefaellt?.length) this.gefaellt = this.gefaellt.filter(([id]) => {
      const t = this.trees[id];
      return t && (t.x < x0 || t.z < z0 || t.x >= x1 + 1 || t.z >= z1 + 1);
    });
    for (let z = Math.max(0, z0); z <= Math.min(this.N - 1, z1); z++) for (let x = Math.max(0, x0); x <= Math.min(this.N - 1, x1); x++) {
      const t = this.treeAt[z * this.N + x]; if (t >= 0) this.cutTree(this.trees[t]);
    }
  }
  setWall(pl, k, x, z) {
    const i = z * this.N + x, d = WALLS[k]; if (d.k < 4) this.rode(x - 1, z - 1, x + 1, z + 1); else if (this.treeAt[i] >= 0) this.cutTree(this.trees[this.treeAt[i]]); if (d.k === 2 || d.k === 3) BR.nahtMauer(this, i); if (k !== 'palisade') BR.schuttWeg(this, i); // eine Palisade auf Schutt ist eine Notschanze
    if (k === 'moat') { this.moat[i] = 1; this.moatOwn[i] = pl; this.dugW[i] = 0; } else if (k === 'pitchline') { this.pitch[i] = 1; this.moatOwn[i] = pl; } else { this.wk[i] = d.k; this.wown[i] = pl; this.whp[i] = this.wallHp(i); this.top[i] = this.tileH(i) + d.h + (d.k === 3 ? abschnitt(x, z, this.map.seed ?? 0, this.pl[pl]?.bauweise).dh : 0); this.nav.refresh(i); for (const u of this.near(x + 0.5, z + 0.5, 1)) if (!u.up && (u.x | 0) === x && (u.z | 0) === z) { const n = this.nav.nearest(u.x, u.z, u.pl); if (n >= 0 && n !== i) { u.x = n % this.N + 0.5; u.z = ((n / this.N) | 0) + 0.5; u.path = null; } } }
    this.nav.refresh(i); this.emit('wall', { x, z }); if (this.wk[i] > 1) for (const m of [1, -1, this.N, -this.N]) { const s = this.occ[i + m] && this.bld(this.occ[i + m]); if (s && s.t === 'stairs' && this.lean(s)) { for (const j of this.tiles(s)) this.nav.refresh(j); this.nav.touch(); } }
  }
  wallHp(i) { const d = WALL_BY_K[this.wk[i]]; return d ? Math.round(d.hp * (this.pl[this.wown[i]]?.guilds.masons ? 1.25 : 1)) : 0; }
  unline(j) { this.moat[j] = 0; this.pitch[j] = 0; this.dugW[j] = 0; this.moatOwn[j] = -1; this.nav.refresh(j); this.emit('wall', { x: j % this.N, z: (j / this.N) | 0 }); }
  clearWall(i, silent) { const x = i % this.N, z = (i / this.N) | 0, had = this.wk[i]; delete this.naht[i]; this.wk[i] = 0; this.wown[i] = -1; this.whp[i] = 0; this.nav.refresh(i); this.emit('wall', { x, z }); if (had > 1) { this.dropFrom(x, z, 1, 1, silent ? 0 : 35); for (const b of [...this.blds]) if (b.att && b.x === x && b.z === z) this.remove(b, 'fall'); } }
  hitWall(i, dmg, by = -1) {
    if (!this.wk[i]) return; const x = i % this.N + 0.5, z = ((i / this.N) | 0) + 0.5, d = WALL_BY_K[this.wk[i]], own = this.wown[i], old = this.whp[i], v = old - dmg;
    if (v <= 0) { const dir = BR.fallrichtung(this, x, z, own); this.emit('mauerfall', { x: x | 0, z: z | 0, i, wk: d.k, h: d.h, by, dir, pl: own }); this.fx('collapse', x, this.tileH(i), z, { w: 1, d: 1, h: d.h, wood: d.k === 1 }); this.sfx(d.k === 1 ? 'raze' : 'stone_fall', x, z); this.clearWall(i); BR.schuttMauer(this, i, d.k); BR.wunde(this, x, z, own, by, 'bresche'); if (own >= 0) { this.msg(own, 'wallFell', 2, x, z); if (by >= 0 && this.pl[by]) this.pl[by].stats.razed++; } }
    else { this.whp[i] = v; const m = this.wallHp(i), alt = BR.stufe(old / m), st = BR.stufe(v / m); BR.wunde(this, x, z, own, by, 'mauer', dmg); if (st !== alt) this.emit('wall', { x: x | 0, z: z | 0 }); if (st !== alt || dmg > 30) this.emit('mauertreffer', { x: x | 0, z: z | 0, i, dmg, st, alt, by }); }
  }
  hitBld(b, dmg, by = -1, fire = 0) {
    if (b.gone || b.t === 'hamlet' || (b.t === 'keep' && this.opt.softKeep)) return; const d = BLD[b.t]; if (b.t === 'towerRd') dmg *= BAL.ROUND; b.hp -= dmg; b.hitT = this.t; if (by >= 0) b.hitBy = by;
    if (fire && this.opt.fire && this.flam(b) > 0 && this.rng.chance(fire * this.flam(b))) this.ignite(b);
    if (b.hp <= 0) { const K = BR.kern(this, b); if (K) this.fx('collapse', (K[0] + K[2]) / 2, b.y, (K[1] + K[3]) / 2, { w: K[2] - K[0], d: K[3] - K[1], h: plattform(b) || 2.5, wood: !BR.massiv(b) }); else this.fx('build', b.cx, b.y, b.cz, { w: Math.min(5, b.w), d: Math.min(5, b.d) }); this.sfx(K ? 'collapse' : 'raze', b.cx, b.cz); if (b.pl >= 0) { if (b.t === 'keep') this.emit('msg', { pl: b.pl, id: 'keepLost', lvl: 3, x: b.cx, z: b.cz, txt: 'Die Hauptburg ist eingestürzt! Solange der Burgherr steht, ist nichts verloren: Feinde vertreiben, dann bauen die Leute sie wieder auf.' }); else this.msg(b.pl, 'lostBuilding', 2, b.cx, b.cz, b.t); } if (by >= 0 && this.pl[by]) this.pl[by].stats.razed++; if (b.t === 'camp' && by >= 0 && this.pl[by]) { this.pl[by].gold += 250; this.pl[by].virt.staete = Math.min(100, this.pl[by].virt.staete + 12); this.msg(by, 'campDone', 1, b.cx, b.cz, 250); } const dir = b.att ? [0, 0] : BR.fallrichtung(this, b.cx, b.cz, b.pl); if (!b.att) this.emit('baufall', { b: { id: b.id, t: b.t, pl: b.pl, x: b.x, z: b.z, w: b.w, d: b.d, cx: b.cx, cz: b.cz, y: b.y, rot: b.rot, lvl: b.lvl, v: b.v, dx: b.dx, dz: b.dz, ...(b.form ? { form: b.form } : null), ...(b.top !== undefined ? { top: b.top } : null), ...(b.mass ? { mass: b.mass } : null) }, dir, by }); this.remove(b, 'fall'); if (!b.att) { BR.schuttBau(this, b, dir); if (b.gate || d.tower) BR.wunde(this, b.cx, b.cz, b.pl, by, 'bresche'); } }
    else if (b.pl >= 0 && by >= 0) this.alarm(b.pl, b.cx, b.cz);
  }
  flam(b) { const c = BLD[b.t].cost; if (BLD[b.t].walk === 'open' || b.att) return 0; const s = c.stone || 0, w = c.wood || 0; return b.t === 'keep' ? (b.lvl ? 0 : 0.3) : s >= w * 1.6 ? 0 : s > 0 ? 0.55 : 1; }
  ignite(b, a = 0.15) { if (!this.opt.fire || b.burn > 0 || this.flam(b) <= 0 || (b.wetT && this.t - b.wetT < 300)) return false; b.burn = a; this.sfx('fire_start', b.cx, b.cz); if (b.pl >= 0) this.msg(b.pl, 'fire', 2, b.cx, b.cz, b.t); return true; }
  alarm(pl, x, z) { const p = this.pl[pl]; if (!p) return; if (this.t - (p.seen.alarm || -999) > 150) { p.seen.alarm = this.t; this.msg(pl, 'attack', 3, x, z); } }

  // Preisvorteil auf jeden Handel (Zunft der Kaufleute, besetzter Speicher mit Kran); null = es gibt keinen Ort zum Handeln
  handel(pl) { let da = 0, m = this.pl[pl].guilds.merchants ? 0.15 : 0; for (const b of this.blds) { const v = b.pl === pl && b.prog >= 1 ? BLD[b.t].trade : undefined; if (v === undefined) continue; da = 1; if (b.ws?.length) m += v; } return da ? m : null; }
  // ---------- Lager ----------
  stores(pl, kind) {
    const p = this.pl[pl];
    if (p._sv !== p.bver) {
      p._sv = p.bver;
      const st = p._st = {};
      for (let i = 0; i < this.blds.length; i++) {
        const b = this.blds[i];
        if (b.pl === pl && b.prog >= 1) {
          const sk = BLD[b.t].store;
          if (sk) (st[sk] ||= []).push(b);
        }
      }
    }
    return p._st[kind] || EMPTY_STORES;
  }
  room(pl, g) { // freier Platz fuer eine Ware
    const p = this.pl[pl], k = GOODS[g].s; if (k === 'stock') { let used = 0; for (const s of STOCK) used += Math.ceil(p.goods[s] / BAL.SLOT_CAP); const n = p.goods[g], S = this.stores(pl, 'stock').length * BAL.SLOTS_PER_STOCK; const free = S - used - (BAL.BULK.includes(g) && S > 9 ? BAL.BULK_KEEP : 0); const r = Math.max(0, Math.ceil(n / BAL.SLOT_CAP) * BAL.SLOT_CAP - n) + Math.max(0, free) * BAL.SLOT_CAP; return S ? Math.max(r, 10 - n) : 0; } // zehn Stueck jeder Ware passen immer noch in eine Ecke
    const list = k === 'food' ? FOODS : k === 'lux' ? LUX : ARMS, cap = this.stores(pl, k).length * (k === 'food' ? BAL.FOOD_CAP : k === 'lux' ? BAL.LUX_CAP : BAL.ARMS_CAP); let s = 0; for (const x of list) s += p.goods[x]; return Math.max(0, cap - s);
  }
  cap(pl, k) { const n = this.stores(pl, k).length; return n * (k === 'stock' ? BAL.SLOTS_PER_STOCK * BAL.SLOT_CAP : k === 'food' ? BAL.FOOD_CAP : k === 'lux' ? BAL.LUX_CAP : BAL.ARMS_CAP); }
  give(pl, g, n) { const v = Math.min(n, this.room(pl, g)); if (v > 0) { this.pl[pl].goods[g] += v; } return v; }
  trimStores(p) { for (const k of ['food', 'lux', 'arms']) { const list = k === 'food' ? FOODS : k === 'lux' ? LUX : ARMS, c = this.cap(p.id, k); let s = 0; for (const g of list) s += p.goods[g]; if (s > c) for (const g of list) p.goods[g] = Math.floor(p.goods[g] * c / s); } const S = this.stores(p.id, 'stock').length * BAL.SLOTS_PER_STOCK; let used = 0; for (const g of STOCK) used += Math.ceil(p.goods[g] / BAL.SLOT_CAP); if (used > S) for (const g of STOCK) p.goods[g] = Math.floor(p.goods[g] * S / Math.max(1, used)); }
  nearStore(pl, kind, x, z) { let best = null, bd = 1e9; for (const b of this.stores(pl, kind)) { const d = (b.cx - x) ** 2 + (b.cz - z) ** 2; if (d < bd) { bd = d; best = b; } } return best; }
  // Betretpunkt eines Gebaeudes (freie Kachel an der Tuer)
  door(b) {
    if (b._dv === this.nav.stand) return b._dp; b._dv = this.nav.stand; const sp = SPOTS[b.t]?.door || [0, BLD[b.t].s[1] / 2 + 0.5], [x, z] = this.toWorld(b, sp[0], sp[1]), i = this.inside(x, z, 1) ? this.idx(x, z) : -1;
    if (i >= 0 && !this.nav.solid[i] && !this.nav.eng(i)) return (b._dp = [x, z]);
    let best = null, bd = 1e9; for (let zz = b.z - 1; zz <= b.z + b.d; zz++) for (let xx = b.x - 1; xx <= b.x + b.w; xx++) { if (xx >= b.x && xx < b.x + b.w && zz >= b.z && zz < b.z + b.d) continue; if (!this.inside(xx, zz, 1)) continue; const j = zz * this.N + xx; if (this.nav.solid[j]) continue; let d = (xx + 0.5 - x) ** 2 + (zz + 0.5 - z) ** 2; if (d < bd && this.nav.eng(j)) d += 1e4; if (d < bd) { bd = d; best = [xx + 0.5, zz + 0.5]; } }
    return (b._dp = best || [x, z]);
  }

  // ---------- raeumliches Gitter ----------
  gridInit() {
    this.gs = 6; this.gw = Math.ceil(this.N / this.gs);
    this.grid = Array.from({ length: this.gw * this.gw }, () => []);
    this._gridCounts = new Uint32Array(this.grid.length);
    this._eins = new Int16Array(this.grid.length).fill(GEMISCHT); // je Zelle: wem alle darin gehören, sonst GEMISCHT. Wer Feinde sucht, lässt die Zellen aus, in denen nur eigene Leute stehen
    this._kasten = []; // Geräte, in denen niemand stehen soll (box in js/data/units.js), in der Reihenfolge von units
  }
  gridBuild() {
    // Refill in unit order and trim only the cells that lost occupants.
    const grid = this.grid, counts = this._gridCounts, size = this.gs, width = this.gw, eins = this._eins, kasten = this._kasten;
    counts.fill(0); kasten.length = 0;
    for (const u of this.units) if (u.hp > 0) {
      const i = ((u.z / size) | 0) * width + ((u.x / size) | 0);
      const g = UNITS[u.u]; if (g?.box) kasten.push(u);
      if (grid[i]) { if (g?.engine) eins[i] = GEMISCHT; /* ein Gerät kann mitten im Takt den Besitzer wechseln */ else if (!counts[i]) eins[i] = u.pl; else if (eins[i] !== u.pl) eins[i] = GEMISCHT; grid[i][counts[i]++] = u; }
    }
    for (let i = 0; i < grid.length; i++) if (grid[i].length > counts[i]) grid[i].length = counts[i];
    belege(this);
  }
  near(x, z, r, excludePlayer) {
    const out = [], g = this.gs, W = this.gw, a = Math.max(0, ((x - r) / g) | 0), b = Math.min(W - 1, ((x + r) / g) | 0), c = Math.max(0, ((z - r) / g) | 0), d = Math.min(W - 1, ((z + r) / g) | 0), r2 = r * r;
    if (excludePlayer === undefined) { for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const u of this.grid[j * W + i]) if ((u.x - x) ** 2 + (u.z - z) ** 2 <= r2 && u.hp > 0) out.push(u); return out; }
    const E = this._eins; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (E[j * W + i] !== excludePlayer) for (const u of this.grid[j * W + i]) if (u.pl !== excludePlayer && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2 && u.hp > 0) out.push(u);
    return out;
  }
  // Steht im Umkreis jemand, auf den f zutrifft? Wie near(), nur ohne Liste: Wenn sich ein ganzes Volk nach Feinden umsieht, zaehlt das
  some(x, z, r, f) { const g = this.gs, W = this.gw, a = Math.max(0, ((x - r) / g) | 0), b = Math.min(W - 1, ((x + r) / g) | 0), c = Math.max(0, ((z - r) / g) | 0), d = Math.min(W - 1, ((z + r) / g) | 0), r2 = r * r; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) for (const u of this.grid[j * W + i]) if (f(u) && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2 && u.hp > 0) return true; return false; }
  forNear(x, z, r, fn, ex) {
    const g = this.gs, W = this.gw, a = Math.max(0, ((x - r) / g) | 0), b = Math.min(W - 1, ((x + r) / g) | 0), c = Math.max(0, ((z - r) / g) | 0), d = Math.min(W - 1, ((z + r) / g) | 0), r2 = r * r;
    if (ex === undefined) { for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const bk = this.grid[j * W + i]; for (let k = 0; k < bk.length; k++) { const u = bk[k]; if (u.hp > 0 && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2) fn(u); } } return; }
    const E = this._eins; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const ci = j * W + i; if (E[ci] === ex) continue; const bk = this.grid[ci]; for (let k = 0; k < bk.length; k++) { const u = bk[k]; if (u.pl !== ex && u.hp > 0 && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2) fn(u); } }
  }
  someNear(x, z, r, fn, ex) {
    const g = this.gs, W = this.gw, a = Math.max(0, ((x - r) / g) | 0), b = Math.min(W - 1, ((x + r) / g) | 0), c = Math.max(0, ((z - r) / g) | 0), d = Math.min(W - 1, ((z + r) / g) | 0), r2 = r * r;
    if (ex === undefined) { for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const bk = this.grid[j * W + i]; for (let k = 0; k < bk.length; k++) { const u = bk[k]; if (u.hp > 0 && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2 && fn(u)) return true; } } return false; }
    const E = this._eins; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const ci = j * W + i; if (E[ci] === ex) continue; const bk = this.grid[ci]; for (let k = 0; k < bk.length; k++) { const u = bk[k]; if (u.pl !== ex && u.hp > 0 && (u.x - x) ** 2 + (u.z - z) ** 2 <= r2 && fn(u)) return true; } } return false;
  }

  // ---------- Takt ----------
  // Vor dem ersten Takt rufen: Gebietskarten fuer alle, die unterwegs sein werden (Spieler, Wild, Raeuber). Sonst faellt das im ersten Takt auf einmal an
  ready() { for (const p of [...this.pl.map(p => p.id), -1, -2]) this.nav.regions(p); this.nav.settle(); for (const p of this.pl) if (p.gefolge) { this.cmd({ t: 'verband', o: 'bilden', pl: p.id, ids: p.gefolge, yaw: 0 }); delete p.gefolge; } return this; }
  // messer (js/core/taktmesser.js) schreibt auf Wunsch mit, welcher Abschnitt wie lange dauert. Er gehoert nie zum Spielstand
  tick() {
    if (this.over && this.over.stop) return; this.t++; const t = this.t, M = this.messer; if (M) M.auf(this);
    for (const u of this.units) { u.ox = u.x; u.oy = u.y; u.oz = u.z; } if (M) M.ph(PH.REST);
    this.nav.update(); this._in = 1; if (M) M.ph(PH.WEG);
    if (this.ai) for (const p of this.pl) if (p.alive && p.ai && (t + p.id * 7) % 10 === 0) { this.ai(this, p); if (M) M.ph(PH.KI + p.id); }
    this.ruhig = this.opt.friede > t; tickSchonzeit(this); // ab hier bis zum Ende des Takts sind Burgherren einander gleichgültig
    for (let i = this.blds.length - 1; i >= 0; i--) { const b = this.blds[i]; if (b && !b.gone) this.tickBld(b); } if (M) M.ph(PH.BAU);
    tickJobs(this); if (M) M.ph(PH.ARBEIT);
    tickPeople(this); tickGasse(this); if (M) M.ph(PH.VOLK);
    tickArmy(this); if (M) M.ph(PH.HEER);
    if (this.mission?.id === 'field' || this.mission?.feldSchlacht) { tickPionier(this); tickDoktrin(this); }
    tickSiege(this); BR.tickBresche(this); tickShots(this); tickBergfried(this); if (M) M.ph(PH.GERAET);
    tickCourt(this); tickEvents(this); tickAudienz(this); tickEroberung(this); tickWagen(this); if (this.flags.lauf && t % 10 === 3) tickLauf(this); if (this.flags.heer && t % 10 === 3) tickHeer(this); // Belagerung nach Drehbuch und auf Zuruf
    if (PR.aktiv(this)) PR.tickBesatzung(this); // Kapitel 9: Kalender, Kost, Ruhr, Mut
    if (this.flags.pr || this.flags.fragen?.length) tickPreussen(this); if (M) M.ph(PH.HOF); // Preussen-Kampagne: Kalender, Fragen, eigene Spielmittel
    if (t >= BAL.WEEK) { const p = this.pl[t % BAL.WEEK]; if (p && p.alive) weekly(this, p); } if (M) M.ph(PH.WOCHE); // Wochenabschluss reihum, je Takt ein Spieler
    if (t % BAL.PFAD.takt === 0) verwachse(this, t / BAL.PFAD.takt); tickWuchs(this);
    if (t % 20 === 7) this.growTrees(); // nicht auf der glatten Zehn, dort ist schon genug los
    let dead = false; for (const u of this.units) if (u.hp <= 0 || u.rm) { dead = true; if (u.da >= 0) abgang(this, u); if (u.siteJob) cancelBuilder(this, u); this.uid.delete(u.id); } if (dead) this.units = this.units.filter(u => u.hp > 0 && !u.rm);
    if (t % 50 === 0) for (const p of this.pl) if (p.alive) this.raiseKeep(p);
    if (this.pl.length && t % 10 === 0) this.checkEnd(); this.ruhig = false; this.gridBuild(); this._in = 0; if (M) M.zu(this); // Befehle zwischen den Takten sehen den neuen Stand
  }
  growTrees() { const g = 20 / BAL.TREE_GROW * BAL.GROW[this.time().season]; for (const t of this.trees) if (t.g < 1 && t.st === 0) { t.g = Math.min(1, t.g + g); } }
  tickBld(b) {
    const d = BLD[b.t];
    // Builders may have to cross their own gate after a wall closes around it.
    if (b.gate && (b.site || b.prog >= 1) && this.t % 3 === 0) this.tickGate(b);
    if (b.prog < 1) {
      const ws = b.site?.workers, bauer = ws && ws.length ? ws.slice() : null;
      if (b.site) advanceSite(this, b); else b.prog = constructionProgress(b, 1);
      if (b.prog >= 1) { this._bver = (this._bver || 0) + 1; if (BLD[b.t].top || b.t === 'stairs') this.nav.touch(); if (!b.att) for (const i of this.tiles(b)) this.nav.refresh(i); const p = this.pl[b.pl]; if (p) p.bver++; if (bauer) for (const id of bauer) merke(this, this.unit(id), 'bau', b.t); if (bauer && b.w * b.d >= 9 && !b.att) b.ft = this.t; this.emit('ready', { b: b.id }); }
      return;
    }
    if (b.burn > 0 && this.t % 10 === 0) this.tickFire(b); if (b.gone) return;
    b.busy = this.t - b.act < 12 ? 1 : 0; if (d.job && b.pl >= 0) tickBuilding(this, b, d);
    if (b.t === 'hamlet' && this.t % 10 === 0) this.tickSite(b);
  }
  tickGate(b) {
    const g = b.gate, dk = this.nav.S; let want = g.m === 1 || g.br ? 1 : 0;
    if (g.m === 0 && !g.br) { want = 1; let foe = 1e9, fr = 1e9; for (const u of this.near(b.cx, b.cz, 13)) { if (!u.mil || leer(u)) continue; const q = hyp(u.x - b.cx, u.z - b.cz); if (this.foe(u.pl, b.pl)) { if (!u.up) foe = Math.min(foe, q); } else if (!u.up) fr = Math.min(fr, q); } if (foe < 12) want = fr < 3.4 && foe > 6 ? 1 : 0; }
    g.open += Math.max(-0.12, Math.min(0.12, want - g.open)); if (want !== g.w) { g.w = want; this.sfx(want ? 'gate_open' : 'gate_close', b.cx, b.cz); }
    // Einnahme: Feinde auf der Wehrplatte, kein Verteidiger
    if (this.t % 9 === 0) { const [e, f] = this.onTop(b); if (e >= 0 && !f) { g.ct = Math.min(30, g.ct + 9); if (g.ct >= 30 && g.cap < 0) { g.cap = e; g.m = 1; this.nav.reset(); this.msg(b.pl, 'gateLost', 3, b.cx, b.cz); this.msg(e, 'gateWon', 2, b.cx, b.cz); } } else { g.ct = Math.max(0, g.ct - 9); if (f && g.cap >= 0) { g.cap = -1; g.m = 0; this.nav.reset(); } } }
  }
  // wer steht auf der Wehrplatte? [Feind oder -1, eigene Leute 0/1]
  onTop(b) { let e = -1, f = 0; for (const u of this.near(b.cx, b.cz, Math.max(b.w, b.d))) if (u.up && u.mil && u.x >= b.x && u.x < b.x + b.w && u.z >= b.z && u.z < b.z + b.d) { if (this.foe(u.pl, b.pl)) e = u.pl; else f = 1; } return [e, f]; }
  tickFire(b) {
    if (b.t === 'keep' && (b.ls || b.burn > 0.35)) { b.ls = this.bedraengt(b.cx, b.cz, 14, b.pl) ? 0 : 1; if (b.ls) { b.burn = Math.max(0, b.burn - 0.04); if (this.t % 20 === 0) this.fx('splash', b.cx + this.rng.range(-3, 3), b.y + 2, b.cz + this.rng.range(-3, 3)); if (!b.burn) { b.ls = 0; b.wetT = this.t; } return; } } // Eimerkette: die Burgleute loeschen ihre Hauptburg selbst, solange kein Feind davorsteht
    const f = this.flam(b) || 0.3; b.burn = Math.min(1, b.burn + 0.012 * f * (1 - (this.opt.rain || 0) * 1.6)); if (b.burn <= 0) { b.burn = 0; return; } b.hp -= b.mhp * 0.006 * (0.4 + b.burn);
    if (b.burn > 0.3 && this.rng.chance(BAL.FIRE_SPREAD * b.burn)) for (const q of this.blds) if (q !== b && !q.att && q.burn <= 0 && Math.max(q.x - b.x - b.w, b.x - q.x - q.w, q.z - b.z - b.d, b.z - q.z - q.d) < 3 && this.rng.chance(0.4)) { this.ignite(q); break; }
    if (b.hp <= 0) this.hitBld(b, 1, b.hitBy ?? -1);
  }
  bedraengt(x, z, r, pl) { return this.someNear(x, z, r, u => u.mil && u.u !== 'wolf' && this.foe(u.pl, pl) && !leer(u)); }
  // Hauptburg gefallen, Burgherr lebt: war eine Woche lang kein Feind in der Naehe, stellen die Leute eine neue auf, vorerst aus Holz
  raiseKeep(p) {
    if (!p.keep || this.bld(p.keep) || !this.unit(p.lordId)) return; if (this.bedraengt(p.sx, p.sz, 20, p.id)) { p.kt = 0; return; } if ((p.kt = (p.kt || 0) + 1) < 5) return; const rot = p.kr || 0;
    for (let r = 0; r < 18; r++) for (let a = 0; a < (r ? 16 : 1); a++) { const x = Math.round(p.sx - 4.5 + Math.cos(a * 0.3927) * r), z = Math.round(p.sz - 4.5 + Math.sin(a * 0.3927) * r); if (this.canBuild(p.id, 'keep', x, z, rot, { free: true })) continue; const b = this.place('keep', p.id, x, z, rot, { free: true }); p.keep = b.id; p.sx = b.cx; p.sz = b.cz; p.kt = 0; this.sfx('place_wood', b.cx, b.cz); this.fx('build', b.cx, b.y, b.cz, { w: b.w, d: b.d }); this.emit('msg', { pl: p.id, id: 'keepNew', lvl: 1, x: b.cx, z: b.cz, txt: 'Die Leute stellen eine neue Hauptburg auf. Vorerst aus Holz, dafür mit Frischluft in jedem Saal.' }); return; }
  }
  tickSite(b) {
    const cnt = {}; for (const u of this.near(b.cx, b.cz, 5.5)) if (u.mil && u.pl >= 0) { const T = this.pl[u.pl].team; (cnt[T] ||= { n: 0, p: u.pl }).n++; } const ts = Object.keys(cnt); if (ts.length === 1) { const c = cnt[ts[0]]; if (b.pl < 0 || this.foe(c.p, b.pl)) { b.capBy = c.p; b.cap = Math.min(1, b.cap + 0.02 * Math.min(4, 0.6 + c.n * 0.22)); if (b.cap >= 1) { const old = b.pl; b.pl = c.p; b.cap = 0; this.msg(c.p, 'siteWon', 1, b.cx, b.cz, b.name); if (old >= 0) this.msg(old, 'siteLost', 2, b.cx, b.cz, b.name); this.emit('built', { b: b.id }); this.pl[c.p].virt.staete = Math.min(100, this.pl[c.p].virt.staete + 4); } } else b.cap = Math.max(0, b.cap - 0.05); } else if (!ts.length) b.cap = Math.max(0, b.cap - 0.02);
  }
  checkEnd() {
    for (const p of this.pl) if (p.alive && p.lordId && !this.unit(p.lordId)) {
      if (promoteSurvivingLord(this, p)) continue;
      p.alive = false; this.msg(p.id, 'lordDead', 3); this.emit('fallen', { pl: p.id, by: p.killer ?? -1 });
      if (p.ai && (p.lord || p.ai.lord)) this.emit('say', { who: p.lord || p.ai.lord, key: 'killed', pl: p.id }); /* letzter Satz */
      const weiter = this.mission?.noauto ? true : new Set(this.pl.filter(q => q.alive).map(q => q.team)).size > 1;
      handleCastleDefeat(this, p, weiter);
    }
    if (this.over || this.mission?.noauto) return; const teams = new Set(this.pl.filter(p => p.alive).map(p => p.team)); if (this.pl.length > 1 && new Set(this.pl.map(p => p.team)).size > 1 && teams.size <= 1) { const wt = [...teams][0] ?? -1, fg = fallgrund(this, wt); this.over = { team: wt, t: this.t, ...fg }; this.emit('end', this.over); } else if (this.pl.length && !this.pl.some(p => p.alive && !p.ai) && this.pl.some(p => !p.ai)) { this.over = { team: -1, t: this.t, ...fallgrund(this, -1) }; this.emit('end', this.over); }
  }

  reparaturGefahr(pl, x, z) { return this.near(x, z, 8).some(u => u.mil && this.foe(u.pl, pl) && !leer(u)); }
  // Vorschau und Befehl für ein einzelnes Gebäude. Kosten sind auch bei fehlendem Material sichtbar.
  reparatur(pl, b) {
    if (!b || b.pl !== pl) return { ok: false, why: 'Nicht deins', cost: {} };
    const cost = BR.repKosten(b), nein = why => ({ ok: false, why, cost });
    if (this.reparaturGefahr(pl, b.cx, b.cz)) return nein('Feinde sind zu nah');
    if (b.prog < 1) return nein('Noch im Bau');
    if (b.hp >= b.mhp - 0.5 && !BR.torKaputt(b)) return nein('Nichts zu reparieren');
    if (b.burn > 0) return nein('Erst löschen');
    const m = this.has(pl, cost);
    return m ? nein(`Es fehlt ${this.goodName(m)}`) : { ok: true, cost };
  }

  // ---------- Befehle ----------
  cmd(c) { if (!this._in && this.nav?.dirty) this.nav.update(); const r = this.exec(c); if (r.ok && !this._in) this.gridBuild(); return r; }
  exec(c) {
    c = tidy(this, c); if (!c) return { ok: false, why: 'Unbrauchbarer Befehl' }; const p = this.pl[c.pl]; if (!p || !p.goods) return { ok: false, why: 'Kein Spieler' }; if (!p.alive) return { ok: false, why: 'Gefallen' }; if (!p.ai && this.opt.friede > this.t) { const why = schonGrund(this, c); if (why) return { ok: false, why }; }
    const no = why => ({ ok: false, why }), yes = o => ({ ok: true, ...o }), own = id => { const b = this.bld(id); return b && b.pl === c.pl ? b : null; };
    switch (c.t) {
      case 'build': {
        const rot = c.rot & 3, why = c.x === undefined || c.z === undefined ? 'Wohin damit?' : this.canBuild(c.pl, c.b, c.x, c.z, rot, c.plan ? { plan: 1 } : undefined); if (why) return no(why); /* plan: nach fertigem Bauplan gebaut, dort stehen Tor und Nachbarn fest */ this.pay(c.pl, BLD[c.b].cost); const [W, D] = this.dims(c.b, rot), alt = []; for (let z = c.z | 0; z < (c.z | 0) + D; z++) for (let x = c.x | 0; x < (c.x | 0) + W; x++) { const j = z * this.N + x; if (this.wk[j] || this.schutt[j]) alt.push([j, this.wk[j], this.whp[j], BR.stelleVon(this, j)]); } const b = this.place(c.b, c.pl, c.x | 0, c.z | 0, rot, { form: c.form, manual: !this._in && !p.ai && !c.plan }); startSite(this, b); this.sfx((BLD[c.b].cost.stone || 0) > (BLD[c.b].cost.wood || 0) ? 'place_stone' : 'place_wood', b.cx, b.cz); this.fx('build', b.cx, b.y, b.cz, { w: b.w, d: b.d }); p.undo.push({ t: this.t, id: b.id, cost: BLD[c.b].cost, alt }); if (p.undo.length > 12) p.undo.shift(); return yes({ id: b.id });
      }
      case 'wall': {
        const d = WALLS[c.k]; if (!d) return no('Unbekannt'); if (p.rank < d.rank || (p.locked && p.locked.includes(c.k))) return no('Noch nicht verfügbar'); const pts = [], seen = new Set(); let grund = ''; for (const q of c.pts || []) { const x = q[0] | 0, z = q[1] | 0, i = z * this.N + x; if (seen.has(i)) continue; const why = this.canWall(c.pl, c.k, x, z); if (why) { grund ||= why; continue; } seen.add(i); pts.push([x, z]); } if (!pts.length) return no(grund || 'Hier geht es nicht');
        const [g, u] = Object.entries(d.cost)[0], haveN = g === 'gold' ? p.gold : p.goods[g], n = Math.min(pts.length, Math.floor(haveN / u + 1e-6)); if (n < 1) return no(`Es fehlt ${this.goodName(g)}`); const use = pts.slice(0, n), old = use.map(([x, z]) => this.wk[z * this.N + x]), ohp = use.map(([x, z]) => this.whp[z * this.N + x]), oort = use.map(([x, z]) => BR.stelleVon(this, z * this.N + x)); this.pay(c.pl, { [g]: u * n }); ummauert(this, use, () => { for (const [x, z] of use) this.setWall(c.pl, c.k, x, z); });
        this.sfx(c.k === 'palisade' ? 'place_wood' : 'wall', use[0][0], use[0][1]); p.undo.push({ t: this.t, k: c.k, pts: use, old, ohp, ...(oort.some(q => q) ? { oort } : {}), cost: { [g]: Math.ceil(u * n - 1e-6) } }); if (p.undo.length > 12) p.undo.shift(); return yes({ n, short: pts.length - n });
      }
      case 'undo': { // nur zurueckgeben, was noch steht
        const u = p.undo[p.undo.length - 1]; if (!u || this.t - u.t > BAL.UNDO_TICKS) return no('Nichts zum Zurücknehmen'); const back = (j, k, hp, ort) => { if (this.occ[j] || this.wk[j]) return; if (k) { this.setWall(c.pl, WALL_BY_K[k].id, j % this.N, (j / this.N) | 0); if (hp) this.whp[j] = Math.min(hp, this.whp[j]); } BR.stelleZurueck(this, j, ort); if (k && ort?.[0]) this.whp[j] = hp; }; /* samt Bohlwerk und Schutt, wie es war */ if (u.weg) return this.wiederher(c.pl, u, back) || yes(); if (own(u.id)?.burn > 0) return no('Erst löschen'); p.undo.pop(); let f = 1; if (u.id) { const b = own(u.id); if (!b) return no('Schon weg'); this.remove(b); for (const q of u.alt || []) back(...q); }
        else { let n = 0; u.pts.forEach(([x, z], i) => { const j = z * this.N + x; if (u.k === 'moat' ? this.moat[j] !== 1 || this.moatOwn[j] !== c.pl : u.k === 'pitchline' ? !this.pitch[j] || this.moatOwn[j] !== c.pl : this.wk[j] !== WALLS[u.k].k || this.wown[j] !== c.pl) return; n++; if (u.k === 'moat' || u.k === 'pitchline') this.unline(j); else { this.clearWall(j, true); if (u.old[i] || u.oort?.[i]) back(j, u.old[i], u.ohp?.[i], u.oort?.[i]); } }); if (!n) return no('Schon weg'); f = n / u.pts.length; }
        this.refund(c.pl, u.cost, f); return yes();
      }
      case 'raze': {
        const merk = o => { p.undo.push({ t: this.t, weg: 1, ...o }); if (p.undo.length > 12) p.undo.shift(); }, drauf = f => this.blds.filter(q => q.att && q.pl === c.pl && f(q)).map(q => [q.t, q.x, q.z, {
          id: q.id, prog: q.prog, hp: q.hp, born: q.born, on: q.on, burn: q.burn, hitT: q.hitT, hitBy: q.hitBy,
          cd: q.cd, yaw: q.yaw, ammo: q.ammo, sh: q.sh,
          ...(q.site ? { site: { ...q.site, workers: [], worked: -1, prevProg: q.prog } } : {})
        }]);
        if (c.pts) { let n = 0; const back = {}, W = [], G = [], A = []; for (const q of c.pts) { const j = this.idx(q[0], q[1]); if (this.wk[j] && this.wown[j] === c.pl) { const d = WALL_BY_K[this.wk[j]], [g, u] = Object.entries(d.cost)[0]; back[g] = (back[g] || 0) + u * BAL.REFUND * Math.min(1, this.whp[j] / d.hp); W.push([j, this.wk[j], this.whp[j], BR.stelleVon(this, j)]); A.push(...drauf(a => !a.tw && this.idx(a.x, a.z) === j)); this.clearWall(j, true); n++; } else if (this.moatOwn[j] === c.pl && (this.moat[j] === 1 || this.pitch[j])) { G.push([j, this.moat[j], this.pitch[j], this.dugW[j]]); this.unline(j); n++; } } if (!n) return no('Nichts abzureißen'); this.refund(c.pl, back, 1); for (const g in back) back[g] = Math.floor(back[g] + 1e-6); merk({ W, G, A, cost: back }); this.sfx('raze', c.pts[0][0], c.pts[0][1]); return yes({ n }); }
        const b = own(c.id); if (!b) return no('Nicht deins'); if (this.bleibt(b)) return no('Das bleibt stehen'); const k = b.burn > 0 ? 0 : this.t - b.born < BAL.UNDO_TICKS ? 1 : BAL.REFUND * b.hp / b.mhp; this.refund(c.pl, BLD[b.t].cost, k);
        if (!(b.burn > 0) && !b.att) {
          const q = { id: b.id, t: b.t, x: b.x, z: b.z, rot: b.rot, lvl: b.lvl, hp: b.hp, prog: b.prog, born: b.born, on: b.on, ...(b.site ? { site: { ...b.site, workers: [], worked: -1, prevProg: b.prog } } : {}), ...(b.rx !== undefined ? { rx: b.rx, rz: b.rz } : {}), ...(b.eng ? { eng: b.eng, bp: b.bp } : {}) }, j = BLD[b.t].job;
          if (j?.k === 'farm') {
            q.ph = b.ph; q.grow = b.grow; q.left = b.left; if (b.hang) q.hang = b.hang; if (b.reif) q.reif = structuredClone(b.reif); if (b.cyc) q.cyc = b.cyc;
            // Getragene Ware geht beim Freistellen ins Lager. Nur offene Fuhren der Feldfrucht zählen, keine Löscheimer.
            if (b.ph === 2 || b.ph === 0) for (const id of b.ws) {
              const u = this.unit(id);
              if (u?.job === b.id && vomFeld(u)) q.left += u.q.find(o => o[0] === 'load' && o[1] === j.crop)?.[2] || 0;
            }
            // Beim Weizen kann der zweite Bauer schon säen, während der erste noch schneidet.
            if (q.ph === 0 && q.left > b.left) { q.ph = 2; q.grow = 1; }
          }
          merk({ b: q, A: drauf(q => q.x >= b.x - 1 && q.x < b.x + b.w && q.z >= b.z - 1 && q.z < b.z + b.d && (q.tw === b.id || !q.tw && this.occ[this.idx(q.x, q.z)] === b.id)), cost: Object.fromEntries(Object.entries(BLD[b.t].cost).map(([g, n]) => [g, Math.floor(n * k + 1e-6)])) });
        }
        this.fx('dust', b.cx, b.y, b.cz, { w: b.w, d: b.d }); this.sfx('raze', b.cx, b.cz); this.remove(b);
        if (k === 1) for (const [j, w, hp, ort] of p.undo.find(q => q.id === b.id)?.alt || []) if (!w) { if (!this.wk[j]) BR.stelleZurueck(this, j, ort); } else if (!this.occ[j] && !this.wk[j]) { this.setWall(c.pl, WALL_BY_K[w].id, j % this.N, (j / this.N) | 0); if (hp) this.whp[j] = Math.min(hp, this.whp[j]); BR.stelleZurueck(this, j, ort); } return yes(); // in der Schonfrist kommt wie beim Zurücknehmen auch die überbaute Mauer wieder
      }
      case 'repair': {
        if (c.pts?.some((q, i) => i % 6 === 0 && this.reparaturGefahr(c.pl, q[0], q[1]))) return no('Feinde sind zu nah');
        if (c.pts) { const need = {}, list = new Set(); for (const q of c.pts) { const j = this.idx(q[0], q[1]); if (!this.wk[j] || this.wown[j] !== c.pl || list.has(j)) continue; const d = WALL_BY_K[this.wk[j]], [g, k] = Object.entries(d.cost)[0], f = 1 - this.whp[j] / this.wallHp(j); if (f > 0.01) { need[g] = (need[g] || 0) + f * k; list.add(j); } } if (!list.size) return no('Nichts zu reparieren'); const m = this.has(c.pl, need); if (m) return no(`Es fehlt ${this.goodName(m)}`); this.pay(c.pl, need); for (const j of list) { this.whp[j] = this.wallHp(j); this.emit('wall', { x: j % this.N, z: (j / this.N) | 0 }); } this.sfx('repair', c.pts[0][0], c.pts[0][1]); return yes({ n: list.size }); }
        const b = own(c.id), r = this.reparatur(c.pl, b);
        if (!r.ok) return no(r.why);
        this.pay(c.pl, r.cost); b.hp = b.mhp; BR.torHeil(this, b); this.sfx('repair', b.cx, b.cz); this.fx('build', b.cx, b.y, b.cz, { w: b.w, d: b.d }); return yes();
      }
      case 'power': { const b = own(c.id); if (!b) return no('Nicht deins'); b.on = c.on ? 1 : 0; b.shun = 0; if (!b.on) for (const id of [...(b.ws || [])]) { const u = this.unit(id); if (u) freistellen(this, u); } return yes(); }
      case 'powerAll': { for (const b of this.blds) if (b.pl === c.pl && b.t === c.b) this.cmd({ t: 'power', pl: c.pl, id: b.id, on: c.on }); return yes(); }
      case 'prio': { const b = own(c.id); if (!b) return no('Nicht deins'); b.prio = c.v | 0; return yes(); }
      case 'upgrade': { const b = own(c.id), d = b && BLD[b.t]; if (!b || !d.up || !d.up[b.lvl]) return no('Kein Ausbau möglich'); if (b.prog < 1) return no('Noch im Bau'); const u = d.up[b.lvl]; if (p.rank < u.rank) return no(`Erst ab Rang ${BAL.RANKS[u.rank - 1][p.sex === 'f' ? 'f' : 'm']}`); const m = this.has(c.pl, u.cost); if (m) return no(`Es fehlt ${this.goodName(m)}`); this.pay(c.pl, u.cost); b.lvl++; b.hp = b.mhp = this.maxHp(b); p.bver++; this.fx('build', b.cx, b.y, b.cz, { w: b.w, d: b.d }); this.sfx('upgrade', b.cx, b.cz); this.emit('built', { b: b.id }); return yes(); }
      case 'product': { const b = own(c.id), r = b && BLD[b.t].job?.rec; if (!r || !r[c.i]) return no('Nicht möglich'); b.prod = c.i | 0; return yes(); }
      case 'tax': p.tax = Math.max(0, Math.min(BAL.TAXES.length - 1, c.v | 0)); return yes();
      case 'ration': { const r = PR.besatzungCmd(this, p, c); if (r) return r; } p.ration = Math.max(0, Math.min(BAL.RATIONS.length - 1, c.v | 0)); return yes();
      case 'regime': p.regime = Math.max(0, Math.min(BAL.REGIME.length - 1, c.v | 0)); return yes();
      case 'trade': {
        const m = this.handel(c.pl); if (m === null) return no('Dafür brauchst du einen Markt'); const G = GOODS[c.g]; if (!G || !G.buy) return no('Wird nicht gehandelt'); const n = Math.max(-9999, Math.min(9999, c.n | 0)); if (!n) return no('Wie viel denn?');
        if (n > 0) { const cost = Math.ceil(G.buy * n * (1 - m)); if (p.gold < cost) return no('Es fehlt Gold'); if (this.room(c.pl, c.g) < n) return no('Kein Platz im Lager'); p.gold -= cost; p.goods[c.g] += n; this.sfx('trade', p.sx, p.sz); return yes({ gold: -cost }); }
        const k = -n; if (p.goods[c.g] < k) return no(`Nicht genug ${G.n}`); const get = Math.floor(G.sell * k * (1 + m)); p.goods[c.g] -= k; p.gold += get; p.stats.goldIn += get; p.week.gold += get; this.sfx(get >= 150 ? 'coins_big' : 'coin', p.sx, p.sz); return yes({ gold: get });
      }
      case 'auto': { if (!GOODS[c.g]?.buy) return no('Wird nicht gehandelt'); if (c.min == null && c.max == null) delete p.auto[c.g]; else { const lo = c.min == null ? null : Math.max(0, c.min | 0); p.auto[c.g] = { min: lo, max: c.max == null ? null : Math.max((lo ?? -LOT) + LOT, c.max | 0) }; } return yes(); }
      case 'gate': { const b = own(c.id); if (!b || !b.gate) return no('Kein Tor'); if (b.gate.cap >= 0 && this.onTop(b)[0] >= 0) return no('Das Tor ist in Feindeshand'); b.gate.m = Math.max(0, Math.min(2, c.m | 0)); b.gate.cap = -1; b.gate.ct = 0; if (b.gate.m !== 2) b.gate.rg = 0; this.nav.reset(); return yes(); }
      case 'rally': { const b = own(c.id); if (!b) return no('Nicht deins'); if (c.x === undefined || c.z === undefined) { delete b.rx; delete b.rz; } else { b.rx = c.x; b.rz = c.z; } return yes(); }
      case 'pionier': return pionierCmd(this, p, c);
      case 'kriegskasse': return kriegskasseCmd(this, c.pl);
      case 'verband': {
        if (this.mission?.vorbereitung?.aktiv && c.pl === 0 && Number.isFinite(c.z) && ['vor', 'sturm', 'stell', 'halten'].includes(c.o)) autoStartWennVorrueckt(this, c.pl, c.z);
        if (this.flags.leib) leibFrei(this, c);
        herrLos(this, c);
        if (this.ausfall.length && ['stell', 'halten', 'vor', 'sturm', 'zurueck', 'abloesen'].includes(c.o)) BR.ausfallFrei(this, c);
        const r = VB.verbandCmd(this, p, c);
        if (r.ok && this.flags.heer && ['stell', 'halten', 'vor', 'sturm', 'zurueck', 'abloesen'].includes(c.o)) {
          heerFrei(this, { pl: c.pl, heer: c.heer, ids: [c.vb].flat().flatMap(id => VB.verband(this, id)?.ids || []) });
        }
        return r; // eigener Befehl geht dem Zuruf ans Heer vor
      }
      case 'kennen': { const u = this.unit(c.id); if (!u || u.pl !== c.pl) return no('Niemand da'); merke(this, u, 'kennt'); return yes(); } // jemand hat nach dem Namen gefragt
      case 'recruit': return this.recruit(p, c.u, Math.max(1, Math.min(50, c.n | 0)), c.b);
      case 'order': {
        if (this.mission?.vorbereitung?.aktiv && c.pl === 0 && Number.isFinite(c.z) && (c.o === 'move' || c.o === 'amove' || c.o === 'att')) autoStartWennVorrueckt(this, c.pl, c.z);
        if (this.flags.leib) leibFrei(this, c);
        herrLos(this, c);
        if (this.ausfall.length) BR.ausfallFrei(this, c);
        const H = this.flags.heer;
        const snap = !c.heer && H && H.von === c.pl && H.st !== 'frei' && c.ids?.length
          ? c.ids.map(id => { const u = this.unit(id); return u && [u, u.o, u.oq.length, u.oq[u.oq.length - 1], u.oq.slice(), u.crew, u.cw?.length || 0, u.hinter, u.folgt]; }).filter(Boolean)
          : null;
        const r = PR.folgen(this, c);
        if (r.ok && snap) {
          const accepted = [];
          for (const [u, o, oqLen, oqLast, oqCopy, crew, cwLen, hinter, folgt] of snap) {
            if (u.hp <= 0 || u.rm) continue;
            const changed =
              u.o !== o ||
              u.oq.length !== oqLen ||
              u.oq[u.oq.length - 1] !== oqLast ||
              u.oq.some((item, idx) => item !== oqCopy[idx]) ||
              u.crew !== crew ||
              (u.cw?.length || 0) !== cwLen ||
              u.hinter !== hinter ||
              u.folgt !== folgt ||
              (c.o === 'stop' && !c.q && !u.tb && !u.crew && !u.under && !u.dock && u.pl === c.pl && u.mil && u.o === null && !u.oq.length);
            if (changed) accepted.push(u.id);
          }
          if (accepted.length) heerFrei(this, { pl: c.pl, heer: c.heer, ids: accepted });
        }
        return r;
      }
      case 'heer': return heerCmd(this, p, c);
      case 'stance': if (!STANCE[c.s]) return no('Unbekannte Haltung'); for (const id of c.ids || []) { const u = this.unit(id); if (u && u.pl === c.pl && !carrying(this, u)) u.st = c.s; } return yes();
      case 'disband': { let n = 0; for (const id of c.ids || []) { const u = this.unit(id); if (u && !u.rm && u.pl === c.pl && u.mil && !UNITS[u.u].hero && !u.vip && u.u !== 'hound' && !carrying(this, u)) { if (!UNITS[u.u].engine && !UNITS[u.u].merc && p.people < p.homes) { const c = spawnCiv(this, p, u.x, u.z); if (c && u.da >= 0) uebergib(this, u, c, 'heim'); else if (c) { c.fem = 0; c.kind = c.base = 'peasant'; if (u.nam) c.vor = u.id; merke(this, c, 'heim'); } } if (u.da >= 0) fortgezogen(this, u); /* kein Bett frei */ u.rm = 1; n++; } } return n ? yes({ n }) : no('Niemand gewählt'); }
      case 'cheat': if (this.opt.cheat) { p.gold = Math.max(0, p.gold + (fin(c.gold) ? c.gold : 0)); for (const [g, n] of Object.entries(c.goods || {})) if (g in p.goods && fin(n)) p.goods[g] = Math.max(0, p.goods[g] + n); if (fin(c.honour)) p.honour = Math.max(0, p.honour + c.honour); return yes(); } return no('Nein');
      default: { const r = bergfriedCmd(this, p, c) || eroberungCmd(this, p, c) || BR.brescheCmd(this, p, c) || siegeCmd(this, p, c) || courtCmd(this, p, c) || eventCmd(this, p, c) || drillCmd(this, p, c) || audienzCmd(this, p, c) || PR.besatzungCmd(this, p, c) || preussenCmd(this, p, c); return r || no('Unbekannter Befehl'); }
    }
  }
  recruit(p, t, n, bid) {
    const d = UNITS[t]; if (!d) return { ok: false, why: 'Unbekannt' }; let made = 0, why = '';
    for (let k = 0; k < n; k++) {
      why = this.canRecruit(p, t); if (why) break; let b = bid && this.bld(bid); if (!b || b.pl !== p.id || b.prog < 1 || !BLD[b.t].recruit?.includes(t)) b = this.blds.find(q => q.pl === p.id && q.prog >= 1 && BLD[q.t].recruit?.includes(t));
      let c = d.merc ? null : this.idler(p, b); if (!c && !d.merc) { why = 'Keine Unbeschäftigten'; break; } this.pay(p.id, { gold: d.gold, ...(d.honour ? { honour: d.honour } : {}), ...Object.fromEntries(Object.entries(d.kit).filter(([g]) => g !== 'horse')) }); if (d.kit.horse) { const s = this.blds.find(q => q.pl === p.id && BLD[q.t].job?.k === 'stable' && q.horses > 0); s.horses--; p.goods.horse = Math.max(0, p.goods.horse - 1); }
      const [dx, dz] = this.door(b); if (c) { if (!alsMann(this, c)) c = vertreten(this, c); c.rm = 1; p.people--; p.idle--; } const u = this.addSoldier(t, p.id, dx, dz); if (c) uebergib(this, c, u, 'soldat'); u.st = 'defend'; p.stats.recruited++; made++; const jx = this.rng.range(-1.6, 1.6), jz = this.rng.range(-1.2, 1.2); if (b.rx !== undefined) orderUnits(this, { pl: p.id, ids: [u.id], o: 'move', x: b.rx + jx, z: b.rz + jz, quiet: 1 }); else { const [ox, oz] = rotPt(0, 3.2, b.rot); orderUnits(this, { pl: p.id, ids: [u.id], o: 'move', x: dx + ox * 0.6 + jx, z: dz + oz * 0.6 + jz, quiet: 1 }); }
    }
    return made ? { ok: true, n: made, why } : { ok: false, why };
  }
  // naechster Unbeschaeftigter, in der eigenen Burg Maenner zuerst: Truppen gibt es nur als Maenner
  idler(p, b) { let best = null, bd = 1e12; for (const u of this.units) if (u.u === 'civ' && u.pl === p.id && !u.job && !u.leave && !u.crim && !u.sick && !u.rm && u.hp > 0) { const q = (b ? (u.x - b.cx) ** 2 + (u.z - b.cz) ** 2 : 0) + (u.fem && !p.ai ? (u.fam || u.ch ? 2e6 : 1e6) : 0); if (q < bd) { bd = q; best = u; } } return best; }
  canRecruit(p, t) {
    const d = UNITS[t]; if (!d) return 'Unbekannt'; if (!this.blds.some(q => q.pl === p.id && q.prog >= 1 && BLD[q.t].recruit?.includes(t))) return 'Gebäude fehlt'; if (p.rank < (d.rank || 1)) return `Erst ab Rang ${BAL.RANKS[d.rank - 1][p.sex === 'f' ? 'f' : 'm']}`; if (p.locked && p.locked.includes(t)) return 'In dieser Mission nicht verfügbar'; if (!d.merc && p.idle < 1) return 'Keine Unbeschäftigten'; if (p.gold < d.gold) return 'Es fehlt Gold'; if (d.honour && p.honour < d.honour) return 'Es fehlt Ehre';
    for (const g of Object.keys(d.kit)) if (g === 'horse' ? !this.blds.some(q => q.pl === p.id && BLD[q.t].job?.k === 'stable' && q.horses > 0) : p.goods[g] < 1) return `Es fehlt: ${GOODS[g].n}`; let n = 0; for (const u of this.units) if (u.pl === p.id && u.mil) n++; if (n >= (p.mods.limit || 320)) return 'Heeresgrenze erreicht'; return '';
  }

  // ---------- Speichern ----------
  save() { const g = this.saving(); for (;;) { const r = g.next(); if (r.done) return r.value; } }
  // Derselbe Text in kleinen Schritten, fuer die Sicherung im laufenden Spiel (js/core/abschrift.js). Erst wird alles Veraenderliche abgeschrieben: Solange `true` herauskommt, darf sich die Welt nicht aendern. Bei `false` liegt nur noch Schreibarbeit an
  *saving() {
    const { ter, dep, h, trees: _, ...rest } = this.map, nr = this.nav.settle(), strip = o => { const r = {}; for (const k in o) if (k[0] !== '_') r[k] = o[k]; return r; }, list = L => JSON.stringify(L).slice(1, -1), T = { trees: [], units: [], blds: [], pl: [] }; yield true;
    const { occ, wk, wown, whp, top, moat, moatOwn, pitch, trail, pfad, dugW } = this, A = { h: this.h, occ, wk, wown, whp, top, moat, moatOwn, pitch, trail, pfad, dugW, ...(this._sn ? { schutt: this.schutt, schuttK: this.schuttK } : {}) }, F = { ter, dep, map: h }; for (const k in A) F['a_' + k] = A[k].slice(); // die Karte selbst aendert sich nie
    const frame = JSON.stringify({ v: 1, t: this.t, nid: this.nid, rng: this.rng.s, nv: this.nav.ver, nr, opt: this.opt, flags: this.flags, over: this.over, mission: this.mission, map: { ...rest, ter: '\0ter', dep: '\0dep', h: '\0map', sites: [], packs: [], camps: [] }, a: Object.fromEntries(Object.keys(A).map(k => [k, '\0a_' + k])),
      trees: '\0trees', units: '\0units', blds: '\0blds', pl: '\0pl', shots: this.shots, ladders: this.ladders, fires: this.fires, rolls: this.rolls || [], ...(liegende(this).length ? { gefaellt: liegende(this) } : {}), ...(this.pfaehle?.length ? { pfaehle: pfaehleSichern(this) } : {}), wund: this.wund, notbau: this.notbau, ...(this.nachbau.length ? { nachbau: this.nachbau } : {}), ausfall: this.ausfall, naht: this.naht, waste: this.waste, rats: this.rats, sites: this.sites, slots: [...(this._slots || [])], br: [...(this._br || [])], vb: VB.sichern(this) }); yield true;
    const W = this.trees, g = Float64Array.from(W, t => t.g), st = Uint8Array.from(W, t => t.st); yield true;
    for (let i = 0; i < this.units.length; i += 40) { T.units.push(list(this.units.slice(i, i + 40).map(pack))); yield true; } for (let i = 0; i < this.blds.length; i += 40) { T.blds.push(list(this.blds.slice(i, i + 40).map(strip))); yield true; } for (const p of this.pl) { T.pl.push(list([strip(p)])); yield true; }
    for (let i = 0; i < g.length; i += 300) { const L = []; for (let k = i; k < g.length && k < i + 300; k++) { const t = W[k]; L.push([t.x, t.z, t.k, g[k], t.s, st[k]]); } T.trees.push(list(L)); yield false; }
    for (const k in T) T[k] = '[' + T[k].join(',') + ']'; // Zahlenfelder als Base64, in Stuecken zu 3 x 8192 Bytes: dann laesst es sich ohne Naht aneinanderhaengen
    for (const k in F) { const u = new Uint8Array(F[k].buffer, F[k].byteOffset, F[k].byteLength), L = []; for (let i = 0; i < u.length; i += 24576) { let s = ''; for (let q = i; q < u.length && q < i + 24576; q += 8192) s += String.fromCharCode.apply(null, u.subarray(q, Math.min(q + 8192, i + 24576))); L.push(btoa(s)); yield false; } T[k] = '"' + L.join('') + '"'; }
    return frame.split(/"\\u0000(\w+)"/).map((s, i) => (i & 1 ? T[s] : s)).join('');
  }
  static load(json) {
    const d = typeof json === 'string' ? JSON.parse(json) : json, un = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
    const m = d.map; m.ter = un(m.ter, Uint8Array); m.dep = un(m.dep, Uint8Array); m.h = un(m.h, Float32Array); const w = new World(); w.map = m; w.N = m.N; const S = w.N * w.N; Object.assign(w, { t: d.t, nid: d.nid, opt: d.opt, flags: d.flags, over: d.over, mission: d.mission, rng: new RNG(1), ev: [], shots: d.shots, ladders: d.ladders, waste: d.waste, rats: d.rats, sites: d.sites, fires: d.fires || [], rolls: d.rolls || [], gefaellt: d.gefaellt || [] }); w.rng.s = d.rng;
    const A = { h: Float32Array, occ: Int32Array, wk: Uint8Array, wown: Int8Array, whp: Uint16Array, top: Float32Array, moat: Uint8Array, moatOwn: Int8Array, pitch: Uint8Array, trail: Uint8Array, dugW: Uint8Array }; for (const k in A) w[k] = un(d.a[k], A[k]); w.pfad = d.a.pfad ? un(d.a.pfad, Uint8Array) : w.trail.slice(); /* ältere Stände kennen nur die frischen Spuren */ BR.laden(w, { schutt: d.a.schutt && un(d.a.schutt, Uint8Array), schuttK: d.a.schuttK && un(d.a.schuttK, Uint8Array), wund: d.wund, notbau: d.notbau, nachbau: d.nachbau, ausfall: d.ausfall, naht: d.naht });
    w.treeAt = new Int32Array(S).fill(-1); w.trees = d.trees.map((t, i) => { const o = { id: i, x: t[0], z: t[1], k: t[2], g: t[3], s: t[4], st: t[5], r: 0 }; if (o.st !== 2) w.treeAt[(o.z | 0) * w.N + (o.x | 0)] = i; return o; });
    w.units = d.units.map(unpack); w.blds = d.blds; w.pl = d.pl; w.uid = new Map(w.units.map(u => [u.id, u])); w.bidm = new Map(w.blds.map(b => [b.id, b])); for (const u of w.units) if (u.tree >= 0 && w.trees[u.tree]) w.trees[u.tree].r = u.id; BR.flickLaden(w);
    // Ältere Spielstände: Der Platz des Burgherrn hinter der Linie lag als [x, z] in seiner Heimat u.hz, und nach dem Lösen fehlte sie ganz (geladen wird dann 0, er liefe an den Kartenrand)
    for (const u of w.units) if (u.u === 'lord') { if (Array.isArray(u.hz)) { u.linie = u.hz; u.hz = Math.floor(u.hz[1]) + 0.5; } else if (!u.hz) { u.hx = u.x; u.hz = u.z; } }
    w._slots = new Map(d.slots || []); w._br = new Map(d.br || []); pfaehleLaden(w, d.pfaehle); VB.laden(w, d.vb); w.gridInit(); w.nav = new Nav(w); for (let i = 0; i < S; i++) w.nav.refresh(i); w.nav.update(); w.nav.ver = d.nv || 1; for (const p of d.nr || []) w.nav.regions(p); if (d.nd) w.nav.dirty = true; w.gridBuild(); ergaenze(w); return w; // nd: beim Speichern stand noch eine Wegepruefung aus
  }
}
