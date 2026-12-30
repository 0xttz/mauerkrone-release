// Lebende Burg hinter dem Hauptmenü: eigene kleine Welt mit fertiger Burg, Dorf und Leuten. Verhält sich zur Bühne wie eine Partie, hat aber keine Bedienung.
import { World } from './sim/world.js';
import { LORDS } from './data/lords.js';
import { YEAR } from './data/balance.js';
import { ortWaehlen, blick } from './kulisse-orte.js';
import { BLD } from './data/buildings.js';

const O = { free: true, done: true }, { round, cos, sin, abs, PI } = Math;
// nächster erlaubter Bauplatz um (x,z)
export function put(w, pl, t, x, z, rot = 0, lvl) { const [W, D] = w.dims(t, rot); for (let k = 0; k < 26; k++) for (let a = 0; a < (k ? 16 : 1); a++) { const X = round(x - W / 2 + cos(a * 0.3927) * k), Z = round(z - D / 2 + sin(a * 0.3927) * k); if (!w.canBuild(pl, t, X, Z, rot, { free: true })) return w.place(t, pl, X, Z, rot, { ...O, lvl }); } return null; }
export function army(w, pl, u, n, x, z, st = 'defend', cols = 8) { const L = []; for (let i = 0; i < n; i++) { const s = w.addSoldier(u, pl, x + (i % cols) * 0.9 - cols * 0.45, z + ((i / cols) | 0) * 0.9); if (!s) continue; s.st = st; L.push(s.id); } return L; }
// Ringmauer mit Ecktürmen, Torhaus im Süden und Treppen
export function castle(w, pl, r = 15, o = {}) {
  const p = w.pl[pl], cx = round(p.sx), cz = round(p.sz) + 2, k = o.k || 'wall'; p.gold = 4000; p.rank = 8; for (const g in p.goods) p.goods[g] = Math.max(p.goods[g], g === 'horse' ? 0 : 24);
  const T = o.tower || 'towerRd', [tw] = BLD[T].s, q = tw >> 1, G = o.gate || 'gate2', [gw, gd] = BLD[G].s; const gate = w.place(G, pl, cx - (gw >> 1), cz + r - (gd >> 1), 0, O), tw4 = [];
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tw4.push(w.place(T, pl, cx + a * r - q, cz + b * r - q, 0, O)); if (o.mid !== false) for (const [a, b] of [[-1, 0], [1, 0], [0, -1]]) tw4.push(w.place('towerSq', pl, cx + a * r - (BLD.towerSq.s[0] >> 1), cz + b * r - (BLD.towerSq.s[1] >> 1), 0, O));
  for (let i = -r; i <= r; i++) for (const [x, z] of [[cx + i, cz - r], [cx + i, cz + r], [cx - r, cz + i], [cx + r, cz + i]]) if (!w.canWall(pl, k, x, z)) w.setWall(pl, k, x, z);
  if (o.moat) { for (let i = -r - 4; i <= r + 4; i++) for (const j of [3, 4]) for (const [x, z] of [[cx + i, cz - r - j], [cx + i, cz + r + j], [cx - r - j, cz + i], [cx + r + j, cz + i]]) if (abs(x - cx) > 1 || z < cz) if (!w.canWall(pl, 'moat', x, z)) { w.moat[z * w.N + x] = 2; w.moatOwn[z * w.N + x] = pl; w.nav.refresh(z * w.N + x); } w.place('bridge', pl, cx - 1, cz + r + 2, 0, O); }
  for (const [x, z, rot] of [[-r + 3, r - 1, 0], [r - 4, r - 1, 0], [-r + 1, -4, 1], [r - 1, 4, 3]]) { const s = BLD.stairs.s; for (let d = -2; d < 3; d++) { const X = cx + x + (rot & 1 ? 0 : d), Z = cz + z + (rot & 1 ? d : 0) - (rot & 1 ? 0 : s[1] - 1), R = rot === 0 ? 2 : rot === 1 ? 1 : 3; let ok = -1; for (const e of [R, 0, 1, 2, 3]) if (!w.canBuild(pl, 'stairs', X, Z, e, { free: true })) { ok = e; break; } if (ok >= 0) { w.place('stairs', pl, X, Z, ok, O); break; } } }
  w.nav.touch(); w.tick(); return { cx, cz, r, gate, towers: tw4 };
}
export const town = (w, pl, c, L) => L.map(([t, x, z, rot = 0, lvl]) => put(w, pl, t, c.cx + x, c.cz + z, rot, lvl));

const NACHMITTAG = 1220, VORLAUF = 380, FAHRT = 96; // Weltzeit und Vorlauf in Takten, Kamerafahrt in Sekunden

// Burg mit Dorf, Feldern, Betrieben und Wachen auf der Mauer
export function schauburg(map, { seed = 5, color = 0, menue = false } = {}) {
  const w = new World(map, { seed, players: [{ name: 'Mauerkrone', color, team: 0, keepLvl: 2, people: 48, rank: 8, preset: 'rich' }], settings: { events: false, crime: false, rats: false, waste: false, illness: false, limit: 2000 } });
  // Im Menü beginnt die Arbeit am Nachmittag. Sonne und Schichtwechsel laufen an derselben Uhr.
  if (menue) w.t = NACHMITTAG - VORLAUF;
  const c = castle(w, 0, 16, { gate: 'gate2', tower: 'towerGr' });
  // Nur im Hauptmenü liegt der Markt vor dem Tor. Der Bauplan für die übrigen Schauburgen bleibt gleich.
  const [markt, kaserne, muehle, baeckerei, haus, nachbar] = menue
    ? [['market', 3.5, 25.5], ['barracks', 10, 20, 3], ['mill', -7, 23], ['bakery', 9, 26, 3], ['house', 5, 20], ['house', -12, 21, 1]]
    : [['market', 8, 4, 3], ['barracks', 11, 11, 3], ['mill', -4, 28], ['bakery', 5, 27], ['house', 4, 22], ['house', 11, 22]];
  town(w, 0, c, [['house', -10, -10, 0], ['house', -5, -11, 0], ['house', 10, -10, 3], ['house', 10, -5, 3], ['house', -11, -4, 1], ['church', -9, 5, 1], markt, ['inn', 5, 11, 0], ['well', -4, 10], ['garden', 3, -11], kaserne, ['fountain', 0, 9]]);
  town(w, 0, c, [['wheat', -14, 27], muehle, baeckerei, ['orchard', 16, 27], ['cabbage', 26, 20], ['house', 24, 27, 3], haus, nachbar, ['dairy', -26, 18], ['smith', 24, 8, 3], ['woodcutter', 30, -4], ['hopyard', -28, 6], ['brewery', -25, -3, 1], ['stock', 18, 20]]);
  if (menue) torplatz(w, c);
  else { const A = army(w, 0, 'archer', 14, c.cx, c.cz + 9); army(w, 0, 'pikeman', 8, c.cx, c.cz + 20); w.cmd({ t: 'order', pl: 0, ids: A, o: 'move', x: c.cx - 5.5, z: c.cz + 16.5, up: 1 }); }
  for (const b of w.blds) if (b.grow !== undefined) { b.ph = 1; b.grow = 0.7; } w.ruf = c; return { w, c };
}

// Der Weg von der Furt führt zwischen Mühle und Markt ins Tor. Zwei Posten halten die Durchfahrt frei,
// die Ablösung geht vom Hof zum Mühlplatz und am Markt vorbei wieder hinein.
function torplatz(w, { cx, cz }) {
  const ids = army(w, 0, 'archer', 7, cx, cz + 9);
  w.cmd({ t: 'order', pl: 0, ids, o: 'move', x: cx, z: cz + 17.5, up: 1, dir: 0 });
  for (const s of [-1, 1]) w.addSoldier('pikeman', 0, cx + s * 1.8, cz + 19.6, { st: 'hold', yaw: -s * 0.4 });
  const streife = army(w, 0, 'pikeman', 2, cx + 1, cz + 12, 'defend', 2);
  // Auf der Mühlseite der Straße wenden. Am Markt reicht die hintere Pike sonst ins Obstzelt.
  w.cmd({ t: 'order', pl: 0, ids: streife, o: 'patrol', pts: [[0, 12], [-4, 22], [-2, 26], [-2, 23]].map(([x, z]) => [cx + x, cz + z]) });
  w.rode(cx - 8, cz + 26, cx - 7, cz + 26); // Zwei Kronen verdecken am tiefsten Punkt Mühle und Bergfried.
  for (let z = 19; z <= 31; z++) {
    const x = Math.min(0, round((20 - z) * 0.8));
    for (let i = -2; i <= 1; i++) w.trail[w.idx(cx + x + i, cz + z)] = i === -1 || i === 0 ? 240 : 95;
  }
}

// Der Fuhrmann sucht den Kornspeicher, lädt ab und fährt mit leerem Karren wieder hinaus.
function fuhrwerk(w, c) {
  // Elf Sekunden vor dem ersten Bild an der Furt. Bis der nächste kommt, ist der leere Karren schon jenseits des Flusses.
  if ((w.t - (NACHMITTAG - 110)) % 840 === 0) w.addUnit({ u: 'cart', kind: 'oxcart', pl: 0, x: c.cx - 10.5, z: c.cz + 31.5, hp: 140, mhp: 140, carry: 'cheese', cn: 10, tr: 0, wait: 0 });
}

// Jahreszeit und Tageszeit gehören zur eigenen kleinen Welt des Hauptmenüs.
const JAHRESZEIT = { winterhof: [.82, 5.32, 16, 'volkmar'], ernte: [.53, 17.65, 27, 'adelheid'], abendtor: [.39, 19.82, 18, 'gerwig'], weide: [.15, 10.1, 21, 'meinloh'] };
function hof(ort, generate) {
  const [jahr, hour, people, herr] = JAHRESZEIT[ort], { color, arms } = LORDS[herr];
  const m = generate({ size: 128, seed: 4711, template: 'tal', players: 1, woods: .74, camps: 0, sites: 0, wild: 0, season: 1,
    ops: [{ op: 'start', i: 0, x: 62, z: 46 }, { op: 'flat', x: 62, z: 74, r: 27, y: 1.65 },
      { op: 'clear', x: 62, z: 73, r: 25, dep: true }, { op: 'ter', k: 'meadow', x: 62, z: 77, r: 24 }] });
  const w = new World(m, { seed: 7, players: [{ name: 'Mauerkrone', team: 0, color, arms, keepLvl: 2, people, rank: 8, preset: 'rich' }],
    settings: { start: round(YEAR * jahr) - VORLAUF, hour, events: false, crime: false, rats: false, waste: false, illness: false, limit: 2000 } });
  const c = castle(w, 0, 16, { gate: 'gate2', tower: 'towerRd' });
  const { cx: X, cz, r } = c, Z = cz + r;
  const ortsbau = (...liste) => town(w, 0, { cx: X, cz: Z }, liste);
  const baum = (x, z, k, s) => w.addTree(X + x, Z + z, k, 1, s);
  const streife = (art, pts) => {
    const [x, z] = pts[pts.length - 1], u = w.addSoldier(art, 0, X + x, Z + z);
    w.cmd({ t: 'order', pl: 0, ids: [u.id], o: 'patrol', pts: pts.map(([x, z]) => [X + x, Z + z]) });
  };
  ortsbau(['house', -10, -26, 0, 1], ['house', -5, -27, 0, 2], ['house', 10, -26, 3, 2],
    ['church', -10, -10, 1], ['inn', 8, -5, 2], ['well', -4, -6], ['fountain', 0, -7]);
  if (ort === 'winterhof') {
    w.flags.wx = { k: 'snow', a: .24, amt: .24, lock: true };
    ortsbau(['market', 9, -12, 3], ['bakery', 10, -21], ['brazier', -3, -4], ['brazier', 4, -4]);
    streife('spearman', [[-5, -9], [-2, -11], [3, -10], [4, -5], [2, -3], [-1, -3]]);
  } else if (ort === 'abendtor') {
    ortsbau(['brazier', -7, 2], ['brazier', -3, 4], ['brazier', 4, 4], ['brazier', 8, 2], ['brazier', 0, -4]);
    for (const s of [-1, 1]) {
      w.addSoldier('spearman', 0, X + s * 1.82, Z + 3.6, { st: 'hold', yaw: -s * .28 });
      const bogen = w.addSoldier('archer', 0, X + s * 6, Z - 5);
      w.cmd({ t: 'order', pl: 0, ids: [bogen.id], o: 'move', x: X + s * 6.5, z: Z + .5, up: 1, dir: 0 });
      baum(s * 10, 6, 2, .88);
      baum(s * 12, 10, 0, 1);
    }
    for (let z = 2; z < 28; z++) for (let i = -2; i < 2; i++) w.trail[w.idx(X + i, Z + z)] = [60, 220, 210, 65][i + 2];
    streife('pikeman', [[0, -2], [-1, 6], [-5, 8], [-8, 4], [-6, 6], [-1, 5]]);
    streife('spearman', [[1, 5], [6, 7], [8, 4], [4, 6], [0, -5]]);
  } else if (ort === 'ernte') {
    ortsbau(['wheat', -10, 12], ['wheat', -.5, 12], ['wheat', 9, 12], ['mill', -3, 5],
      ['house', 6, 6, 0, 0], ['house', 12, 6, 0, 1], ['house', -10, 6, 0, 1], ['bakery', -10, -4]);
    for (const b of w.blds) if (b.t === 'wheat') { b.ph = 2; b.grow = .94; b.left = 14; }
    baum(-15, 16, 2, .89);
    baum(16, 12, 4, .77);
  } else {
    ortsbau(['sheep', 7, 13], ['dairy', -2, 13], ['weaver', 10, 6], ['orchard', -9, 7], ['house', 4, 5, 0, 1], ['house', -12, 15, 1]);
    for (const [x, z, k, s] of [[12, 11, 2, .9], [14, 13, 1, .63], [16, 9, 0, .86], [-6, 17, 4, .89], [2, 8, 2, .61]]) baum(x, z, k, s);
  }
  return { w, c };
}

export class Kulisse {
  constructor(stage, settings) { this.stage = stage; this.settings = settings; this.world = null; this.me = 0; this.speed = 2; this.paused = false; this.alpha = 0; this.acc = 0; this.sel = { units: [], bld: 0, wall: null }; this.hover = null; this.mode = null; this.t = 0; this.audio = null; this.still = true; }
  // weg(): wird die Kulisse nicht mehr gebraucht, weil inzwischen eine Partie lädt?
  async auf(progress, weg = () => false) {
    const { ort, merken } = ortWaehlen(this.ort);
    const { generate } = await import('./sim/mapgen.js');
    const markt = ort === 'muehle';
    if (markt && !this.map) this.map = generate({ size: 128, seed: 4711, template: 'tal', players: 1, woods: 0.7, camps: 0, sites: 1, season: 1 });
    // Beim ersten Blick vom Tor her feilschen zwei Kunden an den Ständen.
    const { w, c } = markt ? schauburg(this.map, { menue: true, seed: 8 }) : hof(ort, generate);
    for (let i = 0; i < VORLAUF; i++) { if (markt) fuhrwerk(w, c); w.tick(); w.ev.length = 0; }
    this.c = c; this.gesch = { ...this.settings, healthBars: 'hurt', daylight: 'cycle' };
    if (weg()) return;
    await this.stage.attach(w, this, progress);
    if (weg()) return;
    if (this.stage.figs) this.stage.figs.rest = false; // nichts auf Vorrat: Beim Spielstart entsteht die Bühne neu
    this.ort = ort; merken?.(); this.world = w; this.t = this.acc = this.alpha = 0; this.stage.fixed = null;
    // Nur dieser Blick darf flacher als die Spielkamera werden. Der Leistungstest behält seine eigenen Fahrten.
    const r = this.stage.rig, normal = r.update;
    r.update = dt => this.stage.misst ? normal.call(r, dt) : this.kamera(r);
    this.los = () => { r.update = normal; };
    this.kamera(r);
  }

  // Vom Mühlplatz langsam über die Zinnen und zurück. Das Tor bleibt im freien Teil neben dem Wegweiser.
  kamera(r) {
    if (this.ort !== 'muehle') return blick(this.ort, this.c.gate, this.stage.camera, r, this.t * 2 * PI / FAHRT);
    const k = this.stage.camera, g = this.c.gate, a = this.t * 2 * PI / FAHRT - 2.45;
    const hub = (1 + cos(a)) / 2, x = -7 - 7 * hub - 0.9 * sin(a), z = 21 + 10 * hub, y = 3.2 + 11 * hub;
    const d = Math.hypot(x, z), fov = 39 - 3 * hub, h = 2 * Math.tan(fov * PI / 360);
    // Der Wegweiser belegt rund 0,62 Bildhöhen. Am Torbogen messen, damit er sich auch beim Heben kaum verschiebt.
    const rand = Math.min(0.44, 0.62 / k.aspect);
    const yaw = PI + Math.atan2(x, z) + Math.atan((rand * 0.5 + 0.024) * k.aspect * h);
    const pitch = Math.atan2(y, d) - Math.atan((0.20 + 0.025 * hub) * h);
    k.position.set(g.cx + x, g.y + y, g.z + g.d + z);
    k.rotation.set(-pitch, yaw + PI, 0, 'YXZ');
    if (k.fov !== fov || k.near !== 0.5) { k.fov = fov; k.near = 0.5; k.updateProjectionMatrix(); }
    Object.assign(r.view, { x: k.position.x + sin(yaw) * d, y: g.y, z: k.position.z + cos(yaw) * d, dist: d, yaw, pitch });
  }

  frame(dt) {
    const w = this.world; if (!w) return;
    if (!this.stage.rig.reduced && !this.stage.misst) this.t = (this.t + dt) % FAHRT;
    this.acc += Math.min(dt, 0.2) * 10; let n = 0;
    while (this.acc >= 1 && n++ < 3) { if (this.ort === 'muehle') fuhrwerk(w, this.c); w.tick(); this.acc--; }
    this.alpha = Math.min(1, this.acc);
    const L = w.ev; w.ev = []; for (const e of L) if (['fx', 'proj', 'die', 'terrain', 'wall', 'built', 'gone', 'ready', 'tree'].includes(e.k)) this.stage.event(e, w);
  }
  ab() { this.los?.(); this.los = null; this.world = null; }
}
