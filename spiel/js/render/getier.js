// Kinder und Getier zwischen den Häusern: reine Darstellung. Nichts davon steht in der Simulation oder im Spielstand, nichts lässt sich anklicken, w.rng bleibt unberührt.
// Der Bestand liest sich aus der Welt: Häuser bringen Hühner und Kinder, der Kornspeicher eine Katze, der Burgherr seinen Hund, Teich und Graben Gänse. Not, Wetter, Nacht und Gefahr sieht man ihm an.
//
//   const g = new Getier(world, { heightAt, dead });     dead: Liste der Gefallenen (Stage.dead), dort landen später Krähen
//   figs.warm(Getier.ARTEN);                             Figuren vor dem ersten Bild bauen
//   g.draw(add, T, a, view, frustum);  g.n               T = Tick samt Zwischenbild wie in Stage.actors; n = Zahl der gezeichneten Tiere und Kinder
//
// Eigener Takt: ein Schritt je Welttick (10 Hz bei einfachem Tempo), gezeichnet wird zwischen zwei Ständen. In der Pause steht also alles, bei vierfachem Tempo rennt es mit.
// Geführt werden nur Burgen im Bild. Kommt eine ins Bild, sind alle schon bei der Sache statt aus den Türen zu strömen.
import { Sphere } from '../../lib/three.webgpu.js';
import { RNG, hash2 } from '../core/rng.js';
import { ANIM as A } from '../data/kinds.js';
import { SPOTS } from '../data/spots/index.js';
import { FOODS } from '../data/goods.js';
import { modelInfo } from './buildings.js';
import { UEBER } from './figures.js';
import { U } from './atmos.js';
import { zwischen } from '../sim/tageslauf.js';
import { HOF } from '../data/hoefe.js';
import { ACHSE, TAFEL, SITZT } from '../sim/gasse.js';

const { PI, sin, cos, abs, max, min, floor, atan2, hypot, sign } = Math, TAU = PI * 2, _sp = new Sphere();
const MAX = 64, WEIT = 70;                                       // Höchstzahl je Bild, Kameraabstand, ab dem niemand mehr ein Huhn erkennt
const HENNEN = 24, KINDER = 14, BANDE = 5, AUSLAUF = SPOTS.kennel?.herd || [-1, -0.2, 1, 0.8]; // AUSLAUF: Gehege im Zwinger, örtlich x0 z0 x1 z1
const FLUG = { crow: 2.2, heron: 2.0, goose: 1.35 };             // so hoch hebt die Flugbewegung (gallop) die Figur schon von sich aus, siehe figures/beasts.js
const AUSW = [0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.3, -2.3];       // Winkel, in denen ein Tier um ein Hindernis herumprobiert
const kl = (v, a, b) => (v < a ? a : v > b ? b : v), weich = u => { u = kl(u, 0, 1); return u * u * (3 - 2 * u); }, dreh = (a, b, m) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return a + kl(d, -m, m); };

const RIECHT = new Set(['bread', 'meat', 'fish', 'cheese', 'haelfte', 'venison']); // dem läuft ein Hund nach
const PLATZ = { chicken: 0.24, goose: 0.3, cat: 0.3, child: 0.4 }, WEICHT = new Set(['kind', 'gans', 'katze', 'dackel', 'wachhund', 'dorfhund', 'kueken', 'huhn']); // Abstand zu Menschen. Hühner fliehen meist schon vorher (avoidTraffic)
const APPROACH = 2.4, TURNS = [0, 0.65, -0.65, PI, PI + 0.65, PI - 0.65];
const largeMover = u => u.kind === 'knight' || u.kind === 'lightcav' || u.kind === 'horse' || u.kind === 'oxcart';

// Only react to an actual overlap or a path closing on the bird within a few ticks.
function inPath(u, x, z, distance2) {
  const large = largeMover(u), radius = large ? 0.78 : 0.48;
  if (distance2 < radius * radius) return true;
  const vx = u.x - u.ox, vz = u.z - u.oz, dx = x - u.x, dz = z - u.z;
  const speed2 = vx * vx + vz * vz, along = dx * vx + dz * vz, across = dx * vz - dz * vx;
  return speed2 > 0.0004 && along > 0 && along <= speed2 * (large ? 7 : 6) && across * across < radius * radius * speed2;
}

// Spur: die letzten Schritte eines Vordermanns, damit Hund, Gänse und Kinder ihm nachlaufen können, ohne selbst einen Weg zu suchen
class Spur {
  constructor() { this.X = new Float32Array(128); this.Z = new Float32Array(128); this.n = 0; this.i = 0; this.kx = this.kz = 0; this.x = 0; this.z = 0; }
  leer(x, z) { this.n = 0; this.i = 0; this.push(x, z); }
  push(x, z) { this.kx = x; this.kz = z; if (this.n && hypot(x - this.X[this.i], z - this.Z[this.i]) < 0.12) return; this.i = (this.i + 1) & 127; this.X[this.i] = x; this.Z[this.i] = z; if (this.n < 128) this.n++; }
  // Punkt d Kacheln hinter dem Kopf → this.x, this.z; false = so lang ist die Spur noch nicht. Gemessen ab dem Kopf selbst, sonst ruckt der Hintermann von Marke zu Marke
  bei(d) { let x = this.kx, z = this.kz; for (let j = 0; j < this.n; j++) { const q = (this.i - j) & 127, e = hypot(this.X[q] - x, this.Z[q] - z); if (e >= d) { const f = d / max(1e-4, e); this.x = x + (this.X[q] - x) * f; this.z = z + (this.Z[q] - z) * f; return true; } d -= e; x = this.X[q]; z = this.Z[q]; } this.x = x; this.z = z; return false; }
}
class Tier {
  constructor(nr, art, was, x, z, b) {
    this.id = 9e6 + nr; /* 7e6 und 8e6 gehören den Leuten am Ebenhoch (sturm-leiter.js) */ this.art = art; this.was = was; this.b = b; this.sd = hash2(nr, 7, 3); this.gr = art === 'child' ? 0.84 + 0.26 * (this.sd * 7.77 % 1) : art === 'chicken' ? 0.94 + 0.12 * (this.sd * 5.31 % 1) : 1; /* Kinder verschieden groß wie in Stage.actors */ this.x = this.ox = x; this.z = this.oz = z; this.y = this.oy = 0; this.fest = 0; this.yaw = this.oyaw = this.kurs = this.sd * TAU; this.a = this.va = A.idle; this.at = this.vat = 0;
    this.s = ''; this.bis = 0; this.zx = x; this.zz = z; this.hx = x; this.hz = z; this.r = 3; this.f = this.of = this.ff = 0; this.k = 0; this.hand = nr & 1 ? 1 : -1; this.klemmt = 0; this.stand = 0; this.geht = false; this.tot = false; this.haus = null; this.weg = null; this.wi = 0; this.u = 0; this.dauer = 1;
    this.bande = null; this.pause = 0; this.pa = A.idle; this.dx = this.dz = 0; this.ziel = null; this.x0 = this.y0 = this.z0 = this.x1 = this.y1 = this.z1 = 0; this.vor = null;
    this.umgeh = 0; this.umW = 0; this.stX = x; this.stZ = z; this.stT = 0; this.navWeg = null; this.navI = 0;
  }
}
class Hof { constructor(p) { this.p = p; this.id = p ? p.id : 99; this.da = false; this.tiere = []; this.nach = new Map(); this.stand = 0; this.kinder = []; this.renner = []; this.banden = []; this.haus = []; this.reize = []; this.spur = new Spur(); this.zug = null; this.graben = []; this.gefahr = this.nacht = this.nass = this.sturm = this.schnee = false; this.karg = false; this.pop = 60; this.x = this.z = 0; this.frisch = false; } }

// Oberkante eines Gebäudemodells an einem örtlichen Punkt: dort sitzen Katzen und Krähen. Einmal je Modell und Punkt gerechnet
const HOCH = new Map();
function hoehe(b, x, z, bw) {
  const k = (bw || '') + b.t + ':' + b.v + ':' + b.lvl + ':' + x + ':' + z; let y = HOCH.get(k); if (y !== undefined) return y; y = 0; const P = modelInfo(b.t, b.v, b.lvl, bw).geo.attributes.position.array;
  for (let i = 0; i < P.length; i += 9) { const ax = P[i], az = P[i + 2], bx = P[i + 3], bz = P[i + 5], cx = P[i + 6], cz = P[i + 8], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (abs(d) < 1e-9) continue; const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (u < 0 || v < 0 || u + v > 1) continue; const h = u * P[i + 1] + v * P[i + 4] + (1 - u - v) * P[i + 7]; if (h > y) y = h; }
  HOCH.set(k, y); return y;
}

export class Getier {
  static ARTEN = ['chicken', 'goose', 'cat', 'dog', 'dachshund', 'crow', 'heron', 'child'];
  constructor(world, { heightAt, dead } = {}) {
    this.w = world; this.H = heightAt || ((x, z) => world.hAt(x, z)); this.dead = dead || []; this.r = new RNG(((world.map?.seed || 1) * 7919 + 13) >>> 0); this.t = -1; this.n = 0; this.nr = 0; this.o = { team: undefined, tracht: undefined, carry: null, seed: 0, scale: 1, fade: 0, id: 0, style: 0 };
    this.hoefe = world.pl.map(p => new Hof(p)); this.feld = new Hof(null); this.kampf = []; this.gd = 0; this.gl = false; // Feld: Krähen, wo gekämpft wurde
  }

  // ---------- Ein Bild ----------
  draw(add, T, a, view, frustum) {
    this.n = 0; const fern = weich((view.dist - WEIT + 9) / 9); if (fern >= 1) { this.t = -1; return; } const t = floor(T), f = T - t;
    if (this.t < 0 || t < this.t || t - this.t > 80) { this.t = t - 1; for (const h of this.hoefe) this.leere(h); this.leere(this.feld); } if (t - this.t > 5) this.t = t - 5; while (this.t < t) { this.t++; this.takt(view); }
    const o = this.o, H = this.H; for (let k = 0; k <= this.hoefe.length; k++) { const h = k ? this.hoefe[k - 1] : this.feld; if (!h.da) continue; o.tracht = h.p?.partei || undefined; for (const q of h.tiere) { // Tracht: sobald es sie für Kinder gibt, tragen sie, was am Hof getragen wird
      const x = q.ox + (q.x - q.ox) * f, z = q.oz + (q.z - q.oz) * f, blass = max(q.of + (q.f - q.of) * f, fern); if (blass > 0.98) continue; let y = q.fest ? q.oy + (q.y - q.oy) * f : H(x, z); _sp.center.set(x, y + 0.35, z); _sp.radius = 0.8; if (!frustum.intersectsSphere(_sp)) continue; if (this.n >= MAX) return;
      const s = max(0, T - q.at) / 10, F = FLUG[q.art]; if (F) { const d = UEBER[q.a]; if (q.a === A.gallop) y -= F * q.gr * weich(s / d); else if (q.va === A.gallop && s < d) y -= F * q.gr * (1 - weich(s / d)); } // die Flughöhe steckt schon in der Bewegung
      o.seed = q.sd; o.scale = q.gr; o.fade = blass; o.id = q.id; let d = (q.yaw - q.oyaw) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; add(q.art, x, y, z, q.oyaw + d * f, q.a, s, o); this.n++;
    } }
  }
  leere(h) { h.da = false; h.tiere.length = 0; h.nach.clear(); h.kinder.length = 0; h.renner.length = 0; h.banden.length = 0; h.zug = null; }

  // Nächstes sichtbares Kind oder nächster Hund im Umkreis r (allokationsfrei über out)
  nahe(x, z, r, out) {
    let best = null, bd = r * r;
    for (let k = 0; k < this.hoefe.length; k++) {
      const h = this.hoefe[k];
      if (!h.da) continue;
      const L = h.tiere;
      for (let i = 0; i < L.length; i++) {
        const q = L[i];
        if (q.tot || q.s === 'drin' || q.f >= 0.8) continue;
        const art = q.art;
        if (art !== 'child' && art !== 'dog' && art !== 'dachshund') continue;
        const dx = q.x - x, dz = q.z - z, d2 = dx * dx + dz * dz;
        if (d2 < bd) { bd = d2; best = q; }
      }
    }
    if (!best) return null;
    out.x = best.x;
    out.y = best.fest ? best.y : this.H(best.x, best.z);
    out.z = best.z;
    out.art = best.art;
    out.was = best.was;
    return out;
  }

  takt(view) {
    const w = this.w, T = this.t; if (T % 10 === 0) this.schlachtfeld(view);
    for (const h of this.hoefe) {
      const k = h.p.alive !== false && w.bld(h.p.keep); if (!k || hypot(k.cx - view.x, k.cz - view.z) > 34 + view.dist) { if (h.da) this.leere(h); continue; }
      const neu = h.frisch = !h.da; h.da = true; if (neu || (T + h.id * 3) % 10 === 0) this.umschau(h, k); if (neu || (T + h.id * 7) % 20 === 0) this.zaehle(h, k, neu); if (h.zug) this.zug(h);
      const l = w.unit(h.p.lordId); if (l && !l.up && !l.under) h.spur.push(l.x, l.z); for (const B of h.banden) this.spiele(B, h); this.fuehre(h);
    }
    if (this.feld.da) this.fuehre(this.feld);
  }
  fuehre(h) {
    let weg = false; for (const t of h.tiere) { t.ox = t.x; t.oy = t.y; t.oz = t.z; t.oyaw = t.yaw; t.of = t.f; this[t.was](t, h); if (WEICHT.has(t.was)) this.weicht(t); t.yaw = dreh(t.yaw, t.kurs, t.a === A.run || t.a === A.gallop ? 0.7 : 0.42); if (t.f !== t.ff) t.f = t.ff > t.f ? min(t.ff, t.f + 0.25) : max(t.ff, t.f - 0.25); if (t.tot && t.f >= 1) weg = true; }
    if (weg) { for (const [k, t] of h.nach) if (t.tot && t.f >= 1) h.nach.delete(k); h.tiere = h.tiere.filter(t => !(t.tot && t.f >= 1)); }
  }

  // ---------- Lage und Bestand ----------
  umschau(h, k) {
    const w = this.w, x = w.flags.wx || {}, a = x.a || 0; h.nacht = U.night.value > 0.42; h.nass = (x.k === 'rain' || x.k === 'storm') && a > 0.3; h.sturm = x.k === 'storm' && a > 0.3; h.schnee = U.snow.value > 0.45; h.pop = h.p.pop; h.mittag = zwischen(w, 12, 12.7); h.x = k.cx; h.z = k.cz; h.gefahr = this.feind(h, k.cx, k.cz, 24); for (const B of h.banden) B.flucht = !h.gefahr && this.feind(h, B.cx, B.cz, 11);
  }
  // Feinde im Umkreis? Wölfe und Strolche schrecken erst aus der Nähe
  feind(h, x, z, R) { const w = this.w, g = w.gs, W = w.gw, x1 = min(W - 1, (x + R) / g | 0), z1 = min(W - 1, (z + R) / g | 0); for (let j = max(0, (z - R) / g | 0); j <= z1; j++) for (let i = max(0, (x - R) / g | 0); i <= x1; i++) for (const u of w.grid[j * W + i]) if (u.mil && !u.under && !u.crew && w.foe(u.pl, h.id) && hypot(u.x - x, u.z - z) < (u.pl < 0 ? min(R, 15) : R)) return true; return false; }
  zaehle(h, k, erst) {
    const w = this.w, p = h.p, r = this.r; let hennen = 0, kinder = 0, katzen = 0, hunde = 0, teich = 0, glucken = 0; h.stand++; h.haus.length = 0; h.reize.length = 0; let food = 0; for (const g of FOODS) food += p.goods[g]; const karg = h.karg = food < 1, dorf = w.count(p.id, 'house') < 6, reiz = (b, g, rad) => h.reize.push({ x: b.cx, z: b.cz, g, r: rad, b });
    for (const b of w.blds) {
      if (b.pl !== p.id || b.prog < 1 || b.att || hypot(b.cx - k.cx, b.cz - k.cz) > 60) continue;
      if (b.t === 'house') {
        const q = w.toWorld(b, 0.05, 2.45), H = { b, id: b.id, a: this.offen(q[0], q[1]) ? q : w.door(b), i: w.toWorld(b, 0.05, 1.15), v: w.toWorld(b, 0.1, 3.3) }; // geradewegs auf die Haustür zu, daneben steht bei manchen Häusern ein Zaun
        if (!(b.burn > 0)) h.haus.push(H); for (let i = 0, n = dorf ? 3 : 2 + (b.id % 2); i < n && hennen < HENNEN; i++, hennen++) if (!karg || hennen % 3 === 0) this.soll(h, b.id * 16 + i, 'chicken', 'huhn', H, erst);
        if (glucken < 2 && b.id % 3 === 1 && !karg && p.pop > 55 && w.time().season < 2) { glucken++; for (let i = 0; i < 3; i++) { const t = this.soll(h, b.id * 16 + 5 + i, 'chicken', 'kueken', H, erst); t.vor = h.nach.get(b.id * 16) || null; t.gr = 0.44; t.sd = 0.045 + i * 0.004; t.k = i; } } // eine Glucke mit drei Küken, solange es warm und satt ist
        for (let i = 0; i < (b.lvl ? 2 : 1) && kinder < KINDER; i++, kinder++) this.soll(h, b.id * 16 + 10 + i, 'child', 'kind', H, erst); h.reize.push({ x: H.v[0], z: H.v[1], g: 0.7, r: 2.6, b }); if (hunde < 3 && hash2(b.id, 17, 4) < 0.12) { hunde++; this.soll(h, b.id * 16 + 13, 'dog', 'dorfhund', b, erst); }
      } else if (b.t === 'granary') { if (katzen++ < 3) this.soll(h, b.id * 16, 'cat', 'katze', b, erst); const S = { b, id: b.id, a: w.door(b), i: w.toWorld(b, -1.43, 1.95), v: w.toWorld(b, 0.4, 3.5) }; for (let i = 0; i < 2 && hennen < HENNEN; i++, hennen++) if (!karg) this.soll(h, b.id * 16 + 3 + i, 'chicken', 'huhn', S, erst); } // und zwei Hennen, die auf das warten, was beim Abladen herunterfällt
      else if (b.t === 'guardhouse') { if (hunde++ < 3) this.soll(h, b.id * 16, 'dog', 'wachhund', b, erst); }
      else if (b.t === 'kennel') { const n = w.t < (b.cdT || 0) && w.t > b.cdT - 1100 + 5 && this.los(b) ? 0 : 4; for (let i = 0; i < n; i++) this.soll(h, b.id * 16 + i, 'dog', 'zwinger', b, erst).k = i; }
      else if (b.t === 'pond') { reiz(b, 2, 3.2); if (teich++ < 2) for (let i = 0; i < 2; i++) this.soll(h, b.id * 16 + i, 'goose', 'gans', b, erst); }
      else if (b.t === 'fisher') { if (b.fx !== undefined) this.soll(h, b.id * 16, 'heron', 'reiher', b, erst); }
      else if (b.t === 'stocks' || b.t === 'cage') for (let i = 0; i < (b.t === 'stocks' ? 2 : 1); i++) this.soll(h, b.id * 16 + i, 'crow', 'kraehe', b, erst).k = i;
      else if (b.t === 'inn') { reiz(b, 0.8, b.d / 2 + 1.8); if (hunde++ < 3) this.soll(h, b.id * 16, 'dog', 'dorfhund', b, erst); } else if (b.t === 'well') reiz(b, 2.2, 3.4); else if (b.t === 'chapel' || b.t === 'church') reiz(b, 1, b.d / 2 + 2.2); else if (b.t === 'maypole') reiz(b, 7, 3.2); else if (b.t === 'fountain') reiz(b, 4, 3.4); else if (b.t === 'market') reiz(b, 2.5, 3.6); else if (b.t === 'stage') reiz(b, 2, 3.6); else if (b.t === 'garden') reiz(b, 1.2, 2.8); else if (b.t === 'smith' || b.t === 'barracks') reiz(b, 0.8, b.d / 2 + 1.6);
    }
    const [dx, dz] = w.door(k), vx = (dx - k.cx) / 5, vz = (dz - k.cz) / 5; h.reize.push({ x: dx + vx * 6, z: dz + vz * 6, g: 1.4, r: 3.4, b: null }); if (p.lordId && w.unit(p.lordId)) this.soll(h, -1, p.ai ? 'dog' : 'dachshund', 'dackel', null, erst); // die Gegner halten es mit größeren Hunden
    // Gänse im Graben
    if (erst || h.stand % 6 === 0) { h.graben.length = 0; const R = 32, N = w.N; for (let z = max(1, k.cz - R | 0); z < min(N - 1, k.cz + R); z++) for (let x = max(1, k.cx - R | 0); x < min(N - 1, k.cx + R); x++) { const i = z * N + x; if (w.moat[i] === 2 && w.moatOwn[i] === p.id && !w.occ[i]) h.graben.push(i); } }
    if (h.graben.length > 8) for (let i = 0; i < min(4, h.graben.length / 6 | 0); i++) this.soll(h, -20 - i, 'goose', 'graugans', null, erst).k = i;
    const zug = p.events.some(e => e.id === 'geese'); if (zug && !h.zug) this.zugbahn(h, k); if (h.zug) { if (zug) for (let i = 0; i < 9; i++) this.soll(h, -40 - i, 'goose', 'zuggans', null, false).k = i; else if (!h.tiere.some(t => t.was === 'zuggans')) h.zug = null; }
    for (const t of h.tiere) if (t.stand !== h.stand && !t.geht) { t.geht = true; if (t.haus && !t.haus.b.gone && !(t.haus.b.burn > 0)) { if (t.s !== 'drin') { t.s = 'heim'; t.wi = 0; } } else if (t.was !== 'kraehe') { t.ff = 1; t.tot = true; } } // ins Haus, davonfliegen oder verblassen
    h.kinder = h.tiere.filter(t => t.was === 'kind' && !t.geht); h.renner = h.tiere.filter(t => t.was === 'kind' || t.was === 'katze' || t.was === 'dackel' || t.was === 'wachhund'); this.ordne(h); if (erst) for (const t of h.tiere) this.mitten(t, h); void r;
  }
  los(b) { for (const u of this.w.near(b.cx, b.cz, 60)) if (u.kb === b.id) return true; return false; }
  // dieses Tier soll es geben: vorhandenes behalten, sonst neu anlegen
  soll(h, key, art, was, ort, erst) {
    let t = h.nach.get(key); if (t && t.was === was && !t.tot) { t.stand = h.stand; t.geht = false; if (ort?.a && t.s !== 'heim') t.haus = ort; return t; }
    const haus = ort?.a ? ort : null, b = haus ? haus.b : ort, x = haus ? haus.i[0] : b ? b.cx : h.x, z = haus ? haus.i[1] : b ? b.cz : h.z; t = new Tier(this.nr++, art, was, x, z, b ? b.id : 0); t.haus = haus; t.stand = h.stand; t.at = t.vat = this.t; h.nach.set(key, t); h.tiere.push(t);
    if (haus) { t.hx = haus.v[0]; t.hz = haus.v[1]; if (!erst) { t.s = 'raus'; t.wi = 0; t.f = t.of = 1; } } else if (!erst) t.f = t.of = 1; return t;
  }
  // Burg kommt ins Bild: Hühner und Kinder sind längst draußen, jedes an einer anderen Stelle seines Tages
  mitten(t, h) { if (t.was !== 'huhn' && t.was !== 'kind' && t.was !== 'kueken') return; const drin = t.was === 'kind' ? this.stube(h) : this.stall(h, t); if (drin) { t.s = 'drin'; t.f = t.of = t.ff = 1; t.bis = this.t + this.r.int(60); return; } const B = t.bande, x = B ? B.cx : t.hx, z = B ? B.cz : t.hz; if (!this.platz(t, x, z, B ? 2.4 : 2.8)) { t.x = t.hx; t.z = t.hz; } else { t.x = t.zx; t.z = t.zz; } t.ox = t.x; t.oz = t.z; t.s = 'frei'; t.bis = this.t + this.r.int(40); }

  // ---------- Bewegung ----------
  offen(x, z) { const w = this.w, N = w.N; if (!(x > 1 && z > 1 && x < N - 1 && z < N - 1)) return false; const i = (z | 0) * N + (x | 0); return w.nav.solid[i] === 0 && w.nav.hof[i] !== HOF.VOLL && w.nav.voll[i] !== TAFEL; } // zwischen Stapeln und Marktständen ist kein Durchkommen, und auf Hausbank und Festtafel spielt niemand
  // Liegt zwischen zwei Punkten ein Zaun? Hinein und hinaus geht es nur durchs Hoftor, wie bei den Leuten (js/data/hoefe.js)
  zaun(x, z, X, Z) { const w = this.w, N = w.N, a = (z | 0) * N + (x | 0), b = (Z | 0) * N + (X | 0); return a !== b && w.occ[a] !== w.occ[b] && (w.nav.hof[a] === HOF.ACKER || w.nav.hof[b] === HOF.ACKER); }
  frei(x, z, X, Z) { const n = Math.ceil(hypot(X - x, Z - z) * 2.5) || 1; let a = x, c = z; for (let i = 1; i <= n; i++) { const p = x + (X - x) * i / n, q = z + (Z - z) * i / n; if (!this.offen(p, q) || this.zaun(a, c, p, q)) return false; a = p; c = q; } return true; }
  // Wer geht oder steht dort? Rückgabe: Einheit, der man zu nah käme, sonst null; this.nx, this.nz = ihr Mittelpunkt (beim Karren Ochse oder Achse), this.nr = so viel Abstand braucht es
  wen(t, x, z) {
    const w = this.w, g = w.gs, W = w.gw, r = 1.9, x0 = max(0, (x - r) / g | 0), x1 = min(W - 1, (x + r) / g | 0), z1 = min(W - 1, (z + r) / g | 0), R = PLATZ[t.art] || 0.36; let best = null, bd = 0;
    for (let j = max(0, (z - r) / g | 0); j <= z1; j++) for (let i = x0; i <= x1; i++) for (const u of w.grid[j * W + i]) {
      if (u.inside || u.under || u.up || u.hp <= 0) continue; const karren = u.kind === 'oxcart', q = karren || u.kind === 'knight' ? R + 0.22 : R;
      if (!karren && !u.path && abs(u.x - x) < 1.2 && abs(u.z - z) < 1.2 && SITZT.has(u.anim)) { const X = u.x + sin(u.yaw) * 0.2, Z = u.z + cos(u.yaw) * 0.2, d = q + 0.16 - hypot(X - x, Z - z); if (d > bd) { bd = d; best = u; this.nx = X; this.nz = Z; this.nr = q + 0.16; } continue; } // wer sitzt, streckt die Beine vor
      for (let h = 0; h <= (karren ? ACHSE : 0); h += ACHSE) { const X = u.x - sin(u.yaw) * h, Z = u.z - cos(u.yaw) * h, d = q - hypot(X - x, Z - z); if (d > bd) { bd = d; best = u; this.nx = X; this.nz = Z; this.nr = q; } }
    } return best;
  }
  // Wer kommt gleich so nah? Ein Kind sieht den, der auf es zuläuft, eine halbe Sekunde vorher. Rückgabe wie wen(), Ort und Abstand gelten für den Augenblick der Begegnung
  naht(t) {
    const w = this.w, g = w.gs, W = w.gw, r = 1.8, x0 = max(0, (t.x - r) / g | 0), x1 = min(W - 1, (t.x + r) / g | 0), z1 = min(W - 1, (t.z + r) / g | 0), R = PLATZ[t.art] || 0.36, tx = t.x - t.ox, tz = t.z - t.oz; let best = null, bk = 6;
    for (let j = max(0, (t.z - r) / g | 0); j <= z1; j++) for (let i = x0; i <= x1; i++) for (const u of w.grid[j * W + i]) {
      const vx = u.x - u.ox - tx, vz = u.z - u.oz - tz, v2 = vx * vx + vz * vz; if (v2 < 0.002 || u.inside || u.under || u.up || u.hp <= 0) continue; const karren = u.kind === 'oxcart', q = karren || u.kind === 'knight' ? R + 0.22 : R;
      for (let h = 0; h <= (karren ? ACHSE : 0); h += ACHSE) { const X = u.x - sin(u.yaw) * h, Z = u.z - cos(u.yaw) * h, dx = X - t.x, dz = Z - t.z, k = -(dx * vx + dz * vz) / v2; if (k <= 0 || k >= bk || hypot(dx + vx * k, dz + vz * k) > q * 0.9) continue; bk = k; best = u; this.nx = X + (u.x - u.ox) * k; this.nz = Z + (u.z - u.oz) * k; this.nr = q; this.nk = k; this.ex = t.x + tx * k; this.ez = t.z + tz * k; }
    } return best;
  }
  // Kommt ein Mensch oder Karren zu nah, macht das Tier einen Satz zur Seite, quer zu dessen Weg. Der Mensch weiß davon nichts
  weicht(t) {
    if (t.f > 0.5 || t.fest || t.s === 'drin' || t.s === 'raus' || t.s === 'heim') return; let u = this.wen(t, t.x, t.z), gleich = false; if (!u && t.art !== 'chicken' && (u = this.naht(t))) gleich = true; if (!u) return;
    let X = (gleich ? this.ex : t.x) - this.nx, Z = (gleich ? this.ez : t.z) - this.nz; const l = hypot(X, Z) || 1, vx = u.x - u.ox, vz = u.z - u.oz, v = hypot(vx, vz), m = min(t.art === 'chicken' ? 0.09 : gleich ? 0.11 : 0.2, (this.nr - l + 0.05) / (gleich ? max(1, this.nk) : 1)); X /= l; Z /= l;
    if (v > 0.03) { const s = sign(X * vz - Z * vx) || t.hand; X = X * 0.45 + vz / v * s; Z = Z * 0.45 - vx / v * s; const q = hypot(X, Z) || 1; X /= q; Z /= q; }
    for (const a of [0, 0.9, -0.9, 1.8, -1.8]) { const c = cos(a), s = sin(a), p = t.x + (X * c + Z * s) * m, q = t.z + (Z * c - X * s) * m; if (!this.offen(p, q) && this.offen(t.x, t.z) || this.zaun(t.x, t.z, p, q)) continue; t.x = p; t.z = q; if (t.a !== A.run && m > 0.06) { this.tu(t, A.walk); t.kurs = atan2(X * c + Z * s, Z * c - X * s); t.bis = min(t.bis, this.t + 6); } return; }
  }
  tu(t, a, neu) { if (t.a !== a || neu) { t.va = t.a; t.vat = t.at; t.a = a; t.at = this.t; } }
  // freier Zielpunkt im Umkreis → t.zx, t.zz
  platz(t, x, z, r, r0 = 0) { for (let i = 0; i < 7; i++) { const a = this.r.next() * TAU, q = r0 + (r - r0) * Math.sqrt(this.r.next()), X = x + sin(a) * q, Z = z + cos(a) * q; if (this.offen(X, Z) && (t.f > 0.5 || this.frei(t.x, t.z, X, Z)) && !this.wen(t, X, Z)) { t.zx = X; t.zz = Z; return true; } } return false; }
  // einen Takt auf (x, z) zu, v in Kacheln je Sekunde. true = da. durch: Hindernisse gelten nicht (Haustür, Spur eines Vordermanns). wie: feste Gangart statt der zum Tempo passenden
  hin(t, x, z, v, durch, wie) {
    const dx = x - t.x, dz = z - t.z, d = hypot(dx, dz), m = v / 10; this.tu(t, wie || (v > (t.was === 'kind' ? 1.45 : t.art === 'goose' ? 1.1 : 1.2) ? A.run : A.walk)); if (d <= m) { if (durch || this.offen(x, z)) { t.x = x; t.z = z; } t.klemmt = 0; t.umgeh = 0; return true; } let a = atan2(dx, dz);
    if (!durch) {
      if (this.t - t.stT >= 16) {
        if (hypot(t.x - t.stX, t.z - t.stZ) < 0.45 && d > 0.5) t.klemmt = max(t.klemmt, 16);
        t.stX = t.x; t.stZ = t.z; t.stT = this.t;
      }
      const L = max(0.34, m * 2.2), q = min(L, d), zu = (p, zz) => !this.offen(p, zz) || this.zaun(t.x, t.z, p, zz) || (this.wen(t, p, zz) !== null && hypot(this.nx - p, this.nz - zz) < hypot(this.nx - t.x, this.nz - t.z)); // weg von jemandem darf man immer
      const direktFrei = !zu(t.x + dx / d * q, t.z + dz / d * q);
      if (t.umgeh > 0 && !direktFrei) {
        if (!zu(t.x + sin(t.umW) * L, t.z + cos(t.umW) * L)) { a = t.umW; t.umgeh--; }
        else { t.umgeh = 0; }
      } else if (direktFrei) {
        t.umgeh = 0; if (t.klemmt > 0) t.klemmt--;
      }
      if (!t.umgeh && !direktFrei) {
        let ok = false;
        for (const s of AUSW) { const c = a + s * t.hand; if (!zu(t.x + sin(c) * L, t.z + cos(c) * L)) { a = c; t.umW = c; t.umgeh = 6; ok = true; break; } }
        t.klemmt++; if (!ok) return false;
      }
    }
    else if (t.was !== 'kueken' && t.s !== 'raus' && this.zaun(t.x, t.z, t.x + sin(a) * m, t.z + cos(a) * m)) { t.klemmt++; return false; }
    t.x += sin(a) * m; t.z += cos(a) * m; t.kurs = a; return false;
  }
  // nächste Einheit im Umkreis; this.gd = Abstand, this.gl = sie bewegt sich. Geht das Gitter der Welt durch, ohne etwas anzulegen
  wer(x, z, r, traffic = false) {
    const w = this.w, g = w.gs, W = w.gw, x0 = max(0, (x - r) / g | 0), x1 = min(W - 1, (x + r) / g | 0), z1 = min(W - 1, (z + r) / g | 0); let best = null, bd = r * r; for (let j = max(0, (z - r) / g | 0); j <= z1; j++) for (let i = x0; i <= x1; i++) { const L = w.grid[j * W + i]; for (let k = 0; k < L.length; k++) { const u = L[k], dx = u.x - x, dz = u.z - z, d = dx * dx + dz * dz; if (d < bd && !u.inside && !u.under && !u.up && u.hp > 0 && (!traffic || inPath(u, x, z, d))) { bd = d; best = u; } } }
    if (best) { this.gd = Math.sqrt(bd); this.gl = abs(best.x - best.ox) + abs(best.z - best.oz) > 0.02; } return best;
  }
  // Tür rein und raus: erst bis vor den Zaun, dann geradewegs zur Haustür
  heim(t, v) {
    const H = t.haus; if (!H) return true; const p = t.wi ? H.i : H.a; if (this.hin(t, p[0], p[1], v, !!t.wi)) { if (t.wi) { t.ff = 1; return true; } t.wi = 1; } else if (!t.wi && hypot(p[0] - t.x, p[1] - t.z) < 0.5) t.wi = 1; if (t.wi && hypot(H.i[0] - t.x, H.i[1] - t.z) < 0.35) t.ff = 1; if (t.klemmt > 40) { t.klemmt = 0; t.ff = 1; return true; } return false;
  }
  raus(t, v) { const H = t.haus; if (!H) return true; if (!t.wi) { t.x = t.ox = H.i[0]; t.z = t.oz = H.i[1]; t.wi = 1; t.ff = 0; } return this.hin(t, H.a[0], H.a[1], v, true); }

  // ---------- Hühner ----------
  stall(h, t) { return h.nacht || h.sturm || (h.nass && t.k % 3 !== 2 && t.id % 3 !== 0); }
  huhn(t, h) {
    const T = this.t, r = this.r; if (t.s === 'drin') { if (t.geht) { t.tot = true; t.f = 1; return; } if (T > t.bis && !this.stall(h, t)) { t.s = 'raus'; t.wi = 0; } return; } if (t.s === 'raus') { if (this.raus(t, 0.7)) { t.s = 'frei'; t.bis = 0; } return; }
    if (t.s === 'heim' || (t.s !== 'flieh' && this.stall(h, t))) { if (t.s !== 'heim') { t.s = 'heim'; t.wi = 0; } if (this.heim(t, h.nass ? 1.5 : 0.8)) { t.s = 'drin'; t.bis = T + 20 + r.int(80); if (t.geht) t.tot = true; } return; }
    if (this.scheuch(t, h)) return;
    if (t.s === 'geh') { if (!this.hin(t, t.zx, t.zz, 0.55) && T < t.bis && t.klemmt < 10) return; t.klemmt = 0; t.s = 'frei'; t.bis = T + 26 * (1 + r.int(3)); this.tu(t, A.eat); return; }
    if (T < t.bis) return; const q = r.next(); if (h.nass) { t.bis = T + 60 + r.int(80); this.tu(t, A.sleep); return; } if (q < 0.22) { t.bis = T + 14 + r.int(26); this.tu(t, A.idle); return; } if (q < 0.32) { t.bis = T + 52; this.tu(t, A.eat); return; }
    const weit = hypot(t.x - t.hx, t.z - t.hz) > t.r; if (this.platz(t, weit ? t.hx : t.x, weit ? t.hz : t.z, weit ? 2.2 : 1.7, 0.4) && !this.besetzt(t, h)) { t.s = 'geh'; t.bis = T + 70; } else t.bis = T + 8;
  }
  besetzt(t, h) {
    const returning = t.was === 'huhn' && t.s === 'settle';
    const dx = t.zx - t.x, dz = t.zz - t.z, length2 = dx * dx + dz * dz;
    for (const c of h.tiere) {
      if (c === t || c.art !== t.art) continue;
      if (abs(c.x - t.zx) < 0.4 && abs(c.z - t.zz) < 0.4) return true;
      // After a dash, the old spot can be free while another hen feeds on the way back.
      if (!returning || c.was !== 'huhn' || c.f >= 0.5) continue;
      const x = c.x - t.x, z = c.z - t.z, along = x * dx + z * dz;
      if (along <= 0 || along >= length2) continue;
      const across = x * dz - z * dx;
      if (across * across < 0.26 * 0.26 * length2) return true;
    }
    return false;
  }
  // Check the whole short step so a free endpoint across a fence cannot lure a bird through it.
  clearStep(t, x, z) {
    for (let i = 1; i <= 5; i++) if (!this.offen(t.x + (x - t.x) * i / 5, t.z + (z - t.z) * i / 5)) return false;
    return true;
  }
  avoidTraffic(t, h) {
    let mover = this.wer(t.x, t.z, APPROACH, true), best = mover ? this.gd ** 2 : APPROACH ** 2;
    for (const c of h.renner) if (c.a === A.run && c.f < 0.5 && !c.fest) {
      const d = (c.x - t.x) ** 2 + (c.z - t.z) ** 2;
      if (d < best && inPath(c, t.x, t.z, d)) { mover = c; best = d; }
    }
    if (!mover) return;
    const vx = mover.x - mover.ox, vz = mover.z - mover.oz, moving = vx * vx + vz * vz > 0.0004;
    const dx = t.x - mover.x, dz = t.z - mover.z;
    // Leave the lane on the nearer side. Split head-on encounters without rolling the RNG.
    const side = Math.sign(dx * vz - dz * vx) || t.hand;
    const angle = moving ? atan2(vz * side, -vx * side) : atan2(dx, dz);
    const length = moving ? (largeMover(mover) ? 1.15 : 0.82) + t.sd * 0.15 : 0.9;
    for (const turn of TURNS) {
      const x = t.x + sin(angle + turn) * length, z = t.z + cos(angle + turn) * length;
      if (!this.clearStep(t, x, z)) continue;
      const blocker = this.wer(t.x + (x - t.x) * 0.7, t.z + (z - t.z) * 0.7, 0.6);
      if (blocker && blocker !== mover) continue;
      t.x0 = t.x; t.z0 = t.z; t.zx = x; t.zz = z;
      t.s = moving ? 'flieh' : 'step'; t.bis = this.t + (moving ? 8 : 13); t.klemmt = 0;
      return;
    }
  }
  scheuch(t, h) {
    const T = this.t, goose = t.was === 'gans';
    if (t.s !== 'flieh' && t.s !== 'step' && (T + t.id) % 2 === 0) this.avoidTraffic(t, h);
    if (t.s === 'flieh' || t.s === 'step') {
      const dash = t.s === 'flieh';
      if (!this.hin(t, t.zx, t.zz, dash ? (goose ? 1.9 : 2.4) : 0.8) && T < t.bis && t.klemmt < 2) return true;
      t.klemmt = 0; t.s = dash ? 'settle' : 'frei'; t.bis = T + 8 + floor(t.sd * 6);
      this.tu(t, goose ? A.talk : A.idle);
      return true;
    }
    if (t.s !== 'settle') return false;
    if (T < t.bis) return true;
    if (t.was === 'kueken') { t.s = 'frei'; return false; }
    // Let a column pass before walking back. A parked mount makes the bird feed here instead.
    t.zx = t.x0; t.zz = t.z0;
    const occupied = this.wer(t.zx, t.zz, APPROACH, true);
    if (occupied && this.gl) { t.bis = T + 6; return true; }
    if (!occupied && this.clearStep(t, t.zx, t.zz) && !this.besetzt(t, h)) {
      t.s = 'geh'; t.bis = T + 35;
    } else {
      t.s = 'frei'; t.bis = T + 30; this.tu(t, A.eat);
    }
    return false;
  }
  // Küken: immer der Henne nach, jedes auf seiner Seite
  kueken(t, h) {
    const m = t.vor; if (!m || m.tot || m.s === 'drin' || t.geht) { if (t.s !== 'drin') { t.ff = 1; if (t.f >= 1) { t.s = 'drin'; if (t.geht) t.tot = true; } } if (m && m.s !== 'drin') { t.x = t.ox = m.x; t.z = t.oz = m.z; } return; } if (t.s === 'drin' || t.s === 'raus') { t.s = 'frei'; t.x = t.ox = m.x; t.z = t.oz = m.z; t.ff = 0; }
    if (this.scheuch(t, h)) return;
    const a = m.yaw + PI + (t.k - 1) * 0.75, R = 0.26 + t.k * 0.05, x = m.x + sin(a) * R, z = m.z + cos(a) * R, d = hypot(x - t.x, z - t.z); if (d > 0.16 || (m.s === 'flieh' && d > 0.05)) { this.hin(t, x, z, min(2.6, 0.5 + d * 3.2), true); return; } if (this.t > t.bis) { t.bis = this.t + 14 + this.r.int(30); this.tu(t, this.r.chance(0.7) ? A.eat : A.idle); t.kurs += this.r.range(-1, 1); }
  }

  // ---------- Kinder ----------
  stube(h) { return h.nacht || h.nass || h.gefahr || h.mittag || h.pop < 35; } // mittags wird gegessen
  // höchstens fünf spielen miteinander; ein neues Kind schließt sich an
  // Nachbarskinder spielen miteinander, jede Bande in ihrem Viertel
  ordne(h) {
    const K = h.kinder.slice(), G = []; while (K.length) { const a = K.shift(), L = [a]; for (let i = 0; i < K.length && L.length < BANDE;) { const c = K[i]; if (hypot(c.hx - a.hx, c.hz - a.hz) < 15) { L.push(c); K.splice(i, 1); } else i++; } G.push(L); }
    while (h.banden.length < G.length) h.banden.push({ K: [], m: '', flucht: false, bis: 0, cx: NaN, cz: 0, hx: 0, hz: 0, R: 3, it: 0, alt: null, frei: 0, w: 0, dr: 1, ruhe: 0, spur: new Spur(), ziel: null, wagen: null, fahrt: 0 }); h.banden.length = G.length;
    G.forEach((L, i) => { const B = h.banden[i]; const mitten = B.m === 'fuhre' && B.K.length === L.length && L.every(t => B.K.includes(t)); /* hinter dem Karren tauscht niemand den Platz */ if (!mitten) B.K = L; B.hx = B.hz = 0; L.forEach((t, k) => { t.bande = B; if (!mitten) t.k = k; B.hx += t.hx / L.length; B.hz += t.hz / L.length; }); if (!(B.cx === B.cx)) { B.cx = B.hx; B.cz = B.hz; } }); for (const B of h.banden) if (!B.m) this.neuesSpiel(B, h);
  }
  // Was als Nächstes gespielt wird, hängt am Ort und an der Lage: mit leerem Magen wird mehr gesessen als gerannt
  neuesSpiel(B, h) {
    const r = this.r, T = this.t, n = B.K.length, froh = h.pop > 78; let sum = 0; const L = h.reize; for (const q of L) sum += q.w = q.g / (1 + (hypot(q.x - B.hx, q.z - B.hz) / 9) ** 2); let v = r.next() * sum, Z = L[0]; for (const q of L) { v -= q.w; if (v <= 0) { Z = q; break; } } B.cx = Z.x; B.cz = Z.z; B.R = Z.r; B.ziel = Z.b; B.bis = T + 240 + r.int(260);
    const M = [['fangen', n > 1 ? 5 : 0], ['reigen', n > 2 && Z.b && (Z.b.t === 'maypole' || Z.b.t === 'fountain') ? (froh ? 9 : 5) : 0], ['schlange', n > 2 ? 2 : 0], ['gucken', Z.b && Z.b.t !== 'house' ? 2.2 : 0.3], ['rast', 1.1], ['huehner', h.pop > 45 && !h.karg ? 1.5 : 0]]; if (h.schnee) { M[4][1] = 0.2; M[1][1] *= 0.5; } if (h.karg) { M[0][1] = 0.8; M[1][1] = 0; M[2][1] = 0.4; M[4][1] = 5; } sum = 0; for (const m of M) sum += m[1]; v = r.next() * sum; for (const m of M) { v -= m[1]; if (v <= 0) { B.m = m[0]; break; } }
    if (B.m === 'rast' || B.m === 'gucken') B.bis = T + 150 + r.int(140); if (B.m === 'huehner') B.bis = T + 70 + r.int(70); B.it = r.int(max(1, n)); B.w = r.next() * TAU; B.dr = r.chance(0.5) ? 1 : -1; B.ruhe = T + 60 + r.int(50); B.spur.n = 0; for (const t of B.K) { t.pause = 0; t.bis = 0; t.klemmt = 0; }
  }
  spiele(B, h) {
    if (this.t >= B.bis) this.neuesSpiel(B, h); if (B.m === 'fuhre') { const u = B.wagen; if (!u?.path || u.rm || hypot(u.x - B.hx, u.z - B.hz) > 20) B.bis = min(B.bis, this.t + 1); else B.spur.push(u.x, u.z); }
    else if ((this.t + h.id) % 10 === 0 && this.t > B.fahrt && !B.flucht && B.K.length > 1) { const u = this.w.near(B.cx, B.cz, 7).find(u => u.kind === 'oxcart' && u.path && !u.under && B.K.filter(t => t.s === 'frei' && hypot(t.x - u.x, t.z - u.z) < 6).length > 1); if (u) { B.K.sort((a, b) => hypot(a.x - u.x, a.z - u.z) - hypot(b.x - u.x, b.z - u.z)).forEach((t, i) => { t.k = i; }); B.m = 'fuhre'; B.wagen = u; B.fahrt = this.t + 700; B.bis = this.t + 50 + this.r.int(40); B.spur.leer(u.x, u.z); for (const t of B.K) { t.pause = 0; t.klemmt = 0; } } } if (B.m === 'reigen') { if (this.t > B.ruhe + 22) { B.ruhe = this.t + 70 + this.r.int(60); B.dr = -B.dr; } if (this.t < B.ruhe) B.w += B.dr * 0.052; } }
  kind(t, h) {
    const T = this.t, B = t.bande, drin = this.stube(h) || t.geht || (B !== null && B.flucht); if (t.s === 'drin') { if (t.geht) { t.tot = true; return; } if (!drin && T > t.bis) { t.s = 'raus'; t.wi = 0; } return; } if (t.s === 'raus') { if (this.raus(t, 1.5)) { t.s = 'frei'; t.bis = 0; } return; }
    if (t.s === 'heim' || drin) { if (t.s !== 'heim') { t.s = 'heim'; t.wi = 0; t.klemmt = 0; if (!t.geht) { let bd = 1e9; for (const H of h.haus) { const d = hypot(H.a[0] - t.x, H.a[1] - t.z); if (d < bd) { bd = d; t.haus = H; } } } } if (this.heim(t, h.gefahr || B?.flucht ? 2.8 : h.nass ? 2.3 : 1.5)) { t.s = 'drin'; t.bis = T + 15 + this.r.int(120); if (t.geht) t.tot = true; } return; } // zur nächsten Tür, nicht unbedingt zur eigenen
    if (!B) return; if (T < t.pause) { this.tu(t, t.pa); return; }
    if (hypot(t.x - B.cx, t.z - B.cz) > B.R + 6 && B.m !== 'huehner' && B.m !== 'fuhre') {
      if (t.navWeg && t.navI < t.navWeg.length) {
        const n = t.navWeg[t.navI], N = this.w.N, wx = n % N + 0.5, wz = ((n / N) | 0) + 0.5;
        if (this.hin(t, wx, wz, 1.85, false) || t.klemmt > 12) { t.navI++; t.klemmt = 0; }
        if (t.navI >= t.navWeg.length) t.navWeg = null;
        return;
      }
      this.hin(t, B.cx + (t.k - 2) * 0.5, B.cz + B.R * 0.8, 1.9);
      if (t.klemmt > 10) {
        t.klemmt = 0; t.umgeh = 0;
        const a = this.w.idx(t.x, t.z), b = this.w.nav.nearest(B.cx, B.cz, h.id, a, 6);
        const pf = b >= 0 && this.w.nav.find(a, b, h.id, { civ: 1, max: 250 });
        if (pf?.length) { t.navWeg = pf; t.navI = 0; }
        else { t.pause = T + 18; t.pa = A.idle; }
      }
      return;
    }
    t.navWeg = null; this[B.m](t, B, h);
  }
  fangen(t, B) {
    const T = this.t, r = this.r, K = B.K, it = K[B.it % K.length]; if (!it || it.s !== 'frei') { B.it = r.int(K.length); this.tu(t, A.idle); return; }
    if (t === it) {
      let z = null, bd = 1e9;
      for (const c of K) if (c !== t && c.s === 'frei' && !(c === B.alt && T < B.frei)) {
        const d = hypot(c.x - t.x, c.z - t.z) + (this.frei(t.x, t.z, c.x, c.z) ? 0 : 6);
        if (d < bd) { bd = d; z = c; }
      }
      if (!z) { this.tu(t, A.idle); return; }
      if (hypot(z.x - t.x, z.z - t.z) < 0.46) { B.alt = t; B.frei = T + 45; B.it = K.indexOf(z); z.pause = T + 13; z.pa = A.idle; z.kurs = atan2(t.x - z.x, t.z - z.z); t.pause = T + 8; t.pa = A.cheer; return; }
      this.hin(t, z.x, z.z, 2.35);
      if (t.klemmt > 14) { t.klemmt = 0; t.umgeh = 0; t.pause = T + 10; t.pa = A.idle; B.it = (B.it + 1) % K.length; }
      return;
    }
    const dx = t.x - it.x, dz = t.z - it.z, d = hypot(dx, dz) || 1; if (d > 3.3) { if (T > t.bis) { t.bis = T + 12 + r.int(26); t.pa = r.chance(0.45) ? A.cheer : A.idle; } t.kurs = atan2(-dx, -dz); this.tu(t, t.pa); return; } // außer Reichweite wird gespottet
    if (T > t.bis || t.klemmt > 4) { t.bis = T + 6; t.klemmt = 0; t.umgeh = 0; const a = atan2(dx, dz); let bs = -1e9; for (let k = -4; k < 5; k++) { const c = a + k * 0.45, X = t.x + sin(c) * 1.3, Z = t.z + cos(c) * 1.3, s = -abs(k) * 0.3 - max(0, hypot(X - B.cx, Z - B.cz) - B.R) * 1.6 - (this.offen(X, Z) && this.frei(t.x, t.z, X, Z) ? 0 : 12) + r.next() * 0.5; if (s > bs) { bs = s; t.zx = X; t.zz = Z; } } } this.hin(t, t.zx, t.zz, 2.0 + 0.3 * t.sd);
  }
  reigen(t, B) { const n = B.K.length, a = B.w + t.k / n * TAU, R = B.ziel ? max(B.ziel.w, B.ziel.d) / 2 + 1.35 : 1.1, x = B.cx + sin(a) * R, z = B.cz + cos(a) * R, d = hypot(x - t.x, z - t.z); if (this.t >= B.ruhe && d < 0.5) { this.tu(t, t.k % 2 ? A.dance : A.cheer); t.kurs = atan2(B.cx - t.x, B.cz - t.z); return; } if (d > 0.9) { this.hin(t, x, z, 2.1); return; } this.hin(t, x, z, min(2.4, 1.2 + d * 3), true, A.run); t.kurs = a + B.dr * PI / 2; }
  schlange(t, B) {
    const T = this.t; if (t.k === 0) { if (T > t.bis || t.klemmt > 5 || hypot(t.zx - t.x, t.zz - t.z) < 0.4) { t.klemmt = 0; t.bis = T + 90; if (!this.platz(t, B.cx, B.cz, B.R + 1.6, 1.2)) t.bis = T + 5; } this.hin(t, t.zx, t.zz, 1.75, false, A.run); B.spur.push(t.x, t.z); return; }
    if (!B.spur.bei(t.k * 0.55)) { this.hin(t, B.K[0].x, B.K[0].z, 1.6); return; } const x = B.spur.x, z = B.spur.z, d = hypot(x - t.x, z - t.z); if (d < 0.03) this.tu(t, A.idle); else this.hin(t, x, z, min(2.7, max(1.5, d * 6)), d < 1);
  }
  gucken(t, B) { const T = this.t, b = B.ziel, R = b ? max(b.w, b.d) / 2 + 0.75 : 1.2, g = b ? b.rot * PI / 2 : 0, a = g + (t.k - (B.K.length - 1) / 2) * 0.34, x = B.cx + sin(a) * R, z = B.cz + cos(a) * R; if (hypot(x - t.x, z - t.z) > 0.15 && t.klemmt < 16) { this.hin(t, x, z, 1.6); return; } t.kurs = atan2(B.cx - t.x, B.cz - t.z); if (T > t.bis) { t.bis = T + 24 + this.r.int(50); const q = this.r.next(); t.pa = q < 0.5 ? A.idle : q < 0.72 ? A.cheer : q < 0.9 ? A.talk : A.sit; } this.tu(t, t.pa); }
  // Ein Karren kommt vorbei: Drei laufen hinterher, die Kleinen schauen ihm nach
  fuhre(t, B) {
    const u = B.wagen; if (!u) return; if (t.k > 2) { t.kurs = atan2(u.x - t.x, u.z - t.z); this.tu(t, this.t % 40 < 14 ? A.cheer : A.idle); return; }
    if (!B.spur.bei(1.9 + t.k * 0.5)) { this.hin(t, u.x - sin(u.yaw) * (1.9 + t.k * 0.5), u.z - cos(u.yaw) * (1.9 + t.k * 0.5), 2.5); return; } const s = (t.k - 1) * 0.3, x = B.spur.x + cos(u.yaw) * s, z = B.spur.z - sin(u.yaw) * s, d = hypot(x - t.x, z - t.z); if (d < 0.05) this.tu(t, A.idle); else this.hin(t, x, z, min(2.6, max(1.3, d * 5)), d < 0.8);
  }
  rast(t, B) { const T = this.t, a = t.k / B.K.length * TAU, x = B.cx + sin(a) * 0.55, zz = B.cz + B.R * 0.8 + cos(a) * 0.55; if (hypot(x - t.x, zz - t.z) > 0.15 && t.klemmt < 16) { this.hin(t, x, zz, 1.4); return; } t.kurs = a + PI; if (T > t.bis) { t.bis = T + 40 + this.r.int(70); t.pa = this.r.chance(0.6) ? A.sit : A.talk; } this.tu(t, t.pa); }
  huehner(t, B, h) { const T = this.t; if (!t.ziel || t.ziel.f > 0.5 || T > t.bis || hypot(t.ziel.x - t.x, t.ziel.z - t.z) < 0.7) { let best = null, bd = 1e9; for (const c of h.tiere) if (c.was === 'huhn' && c.f < 0.5) { const d = hypot(c.x - t.x, c.z - t.z) + this.r.next() * 5; if (d < bd) { bd = d; best = c; } } t.ziel = best; t.bis = T + 40; if (!best || bd > 16) { this.fangen(t, B); return; } if (this.r.chance(0.3)) { t.pause = T + 9; t.pa = A.cheer; } } this.hin(t, t.ziel.x, t.ziel.z, 2.2); if (t.klemmt > 14) { t.klemmt = 0; t.ziel = null; } }

  // ---------- Katze: liegt auf dem First des Kornspeichers und kommt herunter, sobald es unten raschelt ----------
  steig(t, b) { const w = this.w; for (const L of [[[-0.5, 0.2], [0.3, 0.2], [0.98, 0.25], [2.4, 0.3]], [[-0.5, 0.2], [-1.3, 0.2], [-1.98, 0.25], [-2.45, 0.3]]]) { const e = w.toWorld(b, ...L[3]); if (!this.offen(...e)) continue; return L.map(([x, z], i) => { const [X, Z] = w.toWorld(b, x, z); return [X, i < 3 ? b.y + hoehe(b, x, z, w.pl[b.pl]?.bauweise) : this.H(X, Z), Z]; }); } return null; }
  katze(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; if (!t.weg) { t.weg = this.steig(t, b); if (!t.weg) { const [X, Z] = w.toWorld(b, -1.7, 1.02); t.weg = [[X, b.y + 0.42, Z]]; } [t.x, t.y, t.z] = t.weg[0]; t.ox = t.x; t.oy = t.y; t.oz = t.z; t.fest = 1; t.s = 'oben'; t.kurs = t.yaw = t.oyaw = b.rot * PI / 2 + (t.id & 1 ? PI : 0); }
    if ((T + t.id) % 10 === 0 && (!t.ziel || !w.rats.includes(t.ziel))) this.beute(t, null);
    if (t.s === 'oben') { if (T > t.bis) { t.bis = T + (r.chance(0.7) ? 160 + r.int(300) : 30 + r.int(40)); this.tu(t, t.a === A.sleep ? A.idle : A.sleep); if (t.weg.length > 1 && !h.nass && r.chance(0.3)) { t.s = 'ab'; t.wi = 0; t.u = 0; } } if (t.ziel && t.weg.length > 1) { t.s = 'ab'; t.wi = 0; t.u = 0; } return; }
    if (t.s === 'ab' || t.s === 'auf') { const W = t.weg, d = t.s === 'ab' ? 1 : -1, p = W[t.wi], q = W[t.wi + d]; if (!q) { if (d > 0) { t.s = 'unten'; t.fest = 0; t.bis = T + 200 + r.int(400); } else { t.s = 'oben'; t.bis = 0; } this.tu(t, A.idle); return; } const L = hypot(q[0] - p[0], q[2] - p[2]), sprung = max(t.wi, t.wi + d) === 3; t.u += (sprung ? 0.17 : 0.24 / max(0.24, L)); const u = min(1, t.u); t.x = p[0] + (q[0] - p[0]) * u; t.z = p[2] + (q[2] - p[2]) * u; t.y = p[1] + (q[1] - p[1]) * (sprung ? (d > 0 ? u * u : 1 - (1 - u) * (1 - u)) : u) + (sprung ? 0.5 * sin(PI * u) : 0); t.kurs = atan2(q[0] - p[0], q[2] - p[2]); this.tu(t, A.run); if (u >= 1) { t.wi += d; t.u = 0; } return; }
    if (t.ziel) return this.jagd(t); if (t.s !== 'streif') t.s = 'unten';
    if (T > t.bis || h.nass) { const e = t.weg[3]; if (this.hin(t, e[0], e[2], h.nass ? 2.4 : 1.1) || t.klemmt > 40) { t.klemmt = 0; t.s = 'auf'; t.wi = 3; t.u = 0; t.fest = 1; t.y = t.oy = this.H(t.x, t.z); } return; }
    if (t.s === 'streif') { if (this.hin(t, t.zx, t.zz, 0.9) || t.klemmt > 8) { t.klemmt = 0; t.s = 'unten'; t.pause = T + 30 + r.int(80); this.tu(t, r.chance(0.6) ? A.idle : A.sleep); } return; } if (T > t.pause) { const e = t.weg[3]; if (this.platz(t, e[0], e[2], 5)) t.s = 'streif'; else t.pause = T + 10; }
  }
  // die nächste Ratte. alt = die eben entwischte, dann lieber eine andere, zu der sich ein Anlauf lohnt
  beute(t, alt) { let best = null, bs = 99; for (const q of this.w.rats) { const d = hypot(q.x - t.x, q.z - t.z); if (d > 18 || !this.offen(q.x, q.z)) continue; const s = d + (q === alt ? 40 : alt && d < 1.4 ? 20 : 0); if (s < bs) { bs = s; best = q; } } t.ziel = best; }
  // Anlauf, Hieb, daneben, dumm geschaut. Ist keine andere in der Nähe, zieht sie sich ein Stück zurück und lauert. Gefangen wird nichts: Um Ratten kümmert sich die Simulation
  jagd(t) {
    const T = this.t, r = this.r, q = t.ziel; if (T < t.pause) return; const d = hypot(q.x - t.x, q.z - t.z);
    if (t.s === 'hieb') { t.s = 'schau'; t.pause = T + 6 + r.int(14); this.tu(t, A.idle); return; }
    if (t.s === 'schau') { this.beute(t, q); const n = t.ziel; if (n && n !== q && hypot(n.x - t.x, n.z - t.z) > 1.4) t.s = 'renn'; else if (this.platz(t, q.x, q.z, 3.2, 2)) { t.s = 'schleich'; t.bis = T + 50; } else t.pause = T + 20; return; }
    if (t.s === 'schleich') { if (this.hin(t, t.zx, t.zz, 0.9) || T > t.bis || t.klemmt > 8) { t.klemmt = 0; t.s = 'renn'; t.pause = T + 14 + r.int(40); t.kurs = atan2(q.x - t.x, q.z - t.z); this.tu(t, A.idle); } return; }
    t.s = 'renn'; if (d < 0.5) { this.tu(t, A.slash, true); t.kurs = atan2(q.x - t.x, q.z - t.z); t.s = 'hieb'; t.pause = T + 8; return; }
    this.hin(t, q.x, q.z, 2.9, false, A.run); if (t.klemmt > 12) { t.klemmt = 0; t.hand = -t.hand; t.s = 'schau'; t.pause = T + 10; }
  }

  // ---------- Hunde ----------
  // Bei Fuß: läuft der Herr, dann ihm nach auf seiner Spur; bleibt er stehen, legt man sich daneben. Auf die Mauer kommt ein Dackel nicht, er wartet unten
  dackel(t, h) {
    const w = this.w, T = this.t, r = this.r, l = w.unit(h.p.lordId); if (!l) { t.ff = 1; return; } t.ff = 0; const d = hypot(l.x - t.x, l.z - t.z), lang = t.art === 'dachshund', eile = lang ? 2.5 : 3.4;
    if (!t.s || d > 22) { t.s = 'sitz'; h.spur.leer(l.x, l.z); if (!this.platz(t, l.x, l.z, 1.2, 0.6)) { t.zx = l.x + 0.7; t.zz = l.z; } t.x = t.ox = t.zx; t.z = t.oz = t.zz; }
    if (l.up || l.under) { if (T > t.bis) { t.bis = T + 60 + r.int(120); this.tu(t, r.chance(0.35) ? A.talk : r.chance(0.5) ? A.idle : A.sleep); } t.kurs = atan2(l.x - t.x, l.z - t.z); return; }
    const lauf = abs(l.x - l.ox) + abs(l.z - l.oz) > 0.02; if (lauf) t.pause = T + 8; if (lauf || d > 2.2) { t.s = 'folg'; h.spur.bei(0.8); const x = h.spur.x, z = h.spur.z, e = hypot(x - t.x, z - t.z); if (e > 0.06) this.hin(t, x, z, kl(e * 3.2, 0.9, eile), e < 2.5); else if (!lauf) this.tu(t, A.idle); if (t.klemmt > 25) { t.klemmt = 0; t.x = x; t.z = z; } return; }
    if (T < t.pause) return; if (t.s === 'folg') { t.s = 'sitz'; t.bis = T + 10 + r.int(20); this.tu(t, A.idle); return; }
    if (t.s === 'geh') { if (this.hin(t, t.zx, t.zz, 0.9) || t.klemmt > 6 || T > t.bis) { t.klemmt = 0; t.s = 'sitz'; t.bis = T + 40 + r.int(60); this.tu(t, r.chance(0.5) ? A.eat : A.idle); } return; }
    if (h.gefahr && (T + t.id) % 40 === 0 && r.chance(0.5)) { this.tu(t, A.talk); t.bis = T + 32; return; } if (T < t.bis) return; const q = r.next(); if (q < 0.42) { t.bis = T + 140 + r.int(220); this.tu(t, A.sleep); } else if (q < 0.6) { t.bis = T + 30 + r.int(50); this.tu(t, A.idle); t.kurs = atan2(l.x - t.x, l.z - t.z); } else if (q < 0.7) { t.bis = T + 32; this.tu(t, A.talk); } else if (this.platz(t, l.x, l.z, 1.7, 0.6)) { t.s = 'geh'; t.bis = T + 50; }
  }
  // Wachstube: döst vor der Tür, geht hin und wieder eine Runde mit und verbellt Diebe
  wachhund(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; if (!t.s) { [t.hx, t.hz] = w.toWorld(b, -1.35, 2.75); if (!this.offen(t.hx, t.hz)) [t.hx, t.hz] = w.door(b); t.x = t.ox = t.hx; t.z = t.oz = t.hz; t.s = 'lieg'; t.ff = 0; } if ((T + t.id) % 10 === 0) { t.ziel = null; for (const u of w.units) if (u.crim === 1 && u.pl === h.id && !u.inside && hypot(u.x - t.x, u.z - t.z) < 7) { t.ziel = u; break; } }
    if (t.ziel) { t.kurs = atan2(t.ziel.x - t.x, t.ziel.z - t.z); this.tu(t, A.talk); t.s = 'lieg'; t.bis = T + 20; return; }
    if (t.s === 'mit') { const g = w.unit(b.ws?.[0]); if (!g || g.inside || T > t.bis) { t.s = 'heimwärts'; return; } const d = hypot(g.x - t.x, g.z - t.z); if (d > 14) { t.s = 'heimwärts'; return; } if (d > 0.9) this.hin(t, g.x, g.z, kl(d * 2, 0.9, 3)); else this.tu(t, A.idle); if (t.klemmt > 20) { t.klemmt = 0; t.hand = -t.hand; } return; }
    if (t.s === 'heimwärts') { if (this.hin(t, t.hx, t.hz, 1.3) || t.klemmt > 60) { if (t.klemmt > 60) { t.x = t.hx; t.z = t.hz; } t.klemmt = 0; t.s = 'lieg'; t.bis = 0; } return; }
    if (T < t.bis) return; const q = r.next(); if (q < 0.22 && !h.nacht && b.ws?.length) { t.s = 'mit'; t.bis = T + 260 + r.int(200); return; } t.bis = T + 120 + r.int(260); this.tu(t, q < 0.75 ? A.sleep : q < 0.92 ? A.idle : A.talk);
  }
  // Dorfhund: liegt vor dem Wirtshaus oder einem Haus. Trägt jemand etwas zu essen vorbei, trottet er ein Stück hinterher
  dorfhund(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; if (!t.s) { [t.hx, t.hz] = w.toWorld(b, b.t === 'inn' ? 2.4 : -0.55, b.d / 2 + (b.t === 'inn' ? 1.1 : 1.3)); if (!this.offen(t.hx, t.hz)) [t.hx, t.hz] = w.door(b); t.x = t.ox = t.hx; t.z = t.oz = t.hz; t.s = 'lieg'; t.ff = 0; }
    if (t.s === 'folg') { const u = t.ziel, d = u ? hypot(u.x - t.x, u.z - t.z) : 99; if (!u?.carry || u.inside || T > t.bis || d > 9 || h.gefahr) { t.s = 'heimwärts'; t.ziel = null; return; } if (d > 1.15) this.hin(t, u.x, u.z, kl(d * 1.7, 0.9, 2.6)); else this.tu(t, A.idle); if (t.klemmt > 20) { t.klemmt = 0; t.hand = -t.hand; } return; }
    if (t.s === 'heimwärts') { if (this.hin(t, t.hx, t.hz, h.nass ? 2.2 : 1.2) || t.klemmt > 60) { if (t.klemmt > 60) { t.x = t.hx; t.z = t.hz; } t.klemmt = 0; t.s = 'lieg'; t.bis = T + 15; this.tu(t, A.idle); } return; }
    if (!h.nacht && !h.nass && (T + t.id) % 10 === 0) { const u = w.near(t.x, t.z, 5).find(u => u.path && RIECHT.has(u.carry) && !u.inside && u.u === 'civ'); if (u && T > t.pause) { t.s = 'folg'; t.ziel = u; t.pause = T + 500; t.bis = T + 60 + r.int(60); return; } }
    if (T < t.bis) return; const q = r.next(); t.bis = T + (q < 0.7 ? 160 + r.int(260) : 32); this.tu(t, q < 0.7 || h.nacht ? A.sleep : q < 0.93 ? A.idle : A.talk); t.kurs = b.rot * PI / 2 + (q - 0.5) * 2;
  }
  zwinger(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; const R = AUSLAUF; if (!t.s) { [t.x, t.z] = w.toWorld(b, R[0] + (R[2] - R[0]) * (t.k + 0.5) / 4, r.range(R[1], R[3])); t.ox = t.x; t.oz = t.z; t.s = 'lieg'; t.gr = 0.94; t.ff = 0; }
    if (t.s === 'geh') { if (this.hin(t, t.zx, t.zz, 0.8, true) || T > t.bis) { t.s = 'lieg'; t.bis = T + 20 + r.int(60); this.tu(t, A.idle); } return; } if (h.gefahr && T % 30 === t.k * 7) { this.tu(t, A.talk); t.bis = T + 24; return; } if (T < t.bis) return; const q = r.next(), muede = w.t < (b.cdT || 0); if (muede || q < 0.45) { t.bis = T + 150 + r.int(260); this.tu(t, A.sleep); } else if (q < 0.55) { t.bis = T + 32; this.tu(t, A.talk); } else { [t.zx, t.zz] = w.toWorld(b, r.range(R[0], R[2]), r.range(R[1], R[3])); t.s = 'geh'; t.bis = T + 40; }
  }

  // ---------- Gänse ----------
  gans(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; if (!t.s) { t.s = 'frei'; t.ff = 0; if (this.platz(t, b.cx, b.cz, 3.1, 2.3)) { t.x = t.zx; t.z = t.zz; } else { [t.x, t.z] = w.door(b); } t.ox = t.x; t.oz = t.z; } if (this.scheuch(t, h)) return;
    if (t.s === 'geh') { if (!this.hin(t, t.zx, t.zz, 0.6) && T < t.bis && t.klemmt < 8) return; t.klemmt = 0; t.s = 'frei'; t.bis = T + 26 * (1 + r.int(3)); this.tu(t, A.eat); return; } if (T < t.bis) return; const q = r.next(); if (h.nacht || q < 0.14) { t.bis = T + 140 + r.int(200); this.tu(t, A.sleep); return; } if (q < 0.36) { t.bis = T + 20 + r.int(40); this.tu(t, A.idle); return; } if (q < 0.44) { t.bis = T + 28; this.tu(t, A.talk); return; } const a = atan2(t.x - b.cx, t.z - b.cz) + r.range(-1.1, 1.1), R = r.range(2.3, 3.2), x = b.cx + sin(a) * R, z = b.cz + cos(a) * R; if (this.offen(x, z)) { t.zx = x; t.zz = z; t.s = 'geh'; t.bis = T + 90; } else t.bis = T + 6;
  }
  // Allow for the tail and bill of two passing birds.
  clearWater(h, bird, x, z) {
    for (const other of h.tiere) {
      if (other === bird || other.was !== 'graugans' || !other.s || other.geht) continue;
      const dx = x - other.x, dz = z - other.z;
      if (dx * dx + dz * dz < 0.43 ** 2) return false;
    }
    return true;
  }
  // Schwimmt im Burggraben: ein Stück voraus zieht der Ganter, die anderen halten Anschluss
  graugans(t, h) {
    const w = this.w, T = this.t, r = this.r, N = w.N, G = h.graben; if (!G.length) { t.ff = 1; return; } const nass = (x, z) => w.moat[(z | 0) * N + (x | 0)] === 2 && !w.occ[(z | 0) * N + (x | 0)], v = t.k ? h.nach.get(-20) : null;
    if (!t.s || !nass(t.x, t.z)) {
      // Reuse the bird's offset on the closest free moat tile near the leader.
      let cx = v?.x, cz = v?.z;
      if (!v?.s || !nass(cx, cz)) {
        const cell = G[r.int(G.length)];
        cx = cell % N + 0.5; cz = floor(cell / N) + 0.5;
      }
      const ox = 0.5 + r.range(-0.25, 0.25), oz = 0.5 + r.range(-0.25, 0.25);
      let best = Infinity;
      for (const cell of G) {
        const x = cell % N + ox, z = floor(cell / N) + oz;
        const distance = (x - cx) ** 2 + (z - cz) ** 2;
        if (distance >= best || !nass(x, z) || !this.clearWater(h, t, x, z)) continue;
        t.x = t.ox = x; t.z = t.oz = z; best = distance;
      }
      if (best === Infinity) { t.ff = 1; return; }
      t.s = 'treib'; t.fest = 1; t.ff = 0; t.y = t.oy = this.spiegel(t.x, t.z);
    }
    if (t.s === 'treib') { this.tu(t, A.idle); const weit = v && hypot(v.x - t.x, v.z - t.z) > 0.9; if (T > t.bis || weit) { for (let k = 0; k < 8; k++) { const a = weit ? atan2(v.x - t.x, v.z - t.z) + r.range(-0.5, 0.5) : t.kurs + r.range(-1.2, 1.2) * (1 + k * 0.3), L = weit ? 0.8 : r.range(1, 2.6), x = t.x + sin(a) * L, z = t.z + cos(a) * L; if (nass(x, z) && nass(t.x + sin(a) * L * 0.5, t.z + cos(a) * L * 0.5)) { t.zx = x; t.zz = z; t.s = 'schwimm'; t.bis = T + 70; break; } } if (t.s === 'treib') t.bis = T + 10; } }
    else {
      const dx = t.zx - t.x, dz = t.zz - t.z, d = hypot(dx, dz), m = h.schnee ? 0.02 : 0.045;
      if (d < m || T > t.bis || !nass(t.x + dx / d * 0.2, t.z + dz / d * 0.2) ||
          !this.clearWater(h, t, t.x + dx / d * m, t.z + dz / d * m)) {
        t.s = 'treib'; t.bis = T + 20 + r.int(h.nacht ? 400 : 90); this.tu(t, A.idle);
      } else {
        t.x += dx / d * m; t.z += dz / d * m; t.kurs = atan2(dx, dz); this.tu(t, A.walk);
      }
    }
    t.y = this.spiegel(t.x, t.z) - 0.085;
  }
  spiegel(x, z) { const w = this.w, N = w.N + 1, X = x | 0, Z = z | 0; let m = 1e9; for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) m = min(m, w.h[kl(Z + j, 0, N - 1) * N + kl(X + i, 0, N - 1)]); return max(m - 0.42, -0.34); }
  // Ausgebrochene Gänse: neun in einer Reihe rund um den Marktplatz, auf den die Meldung zeigt, ohne Markt vor der Hauptburg. Die Bahn wird dorthin gelegt, wo am wenigsten im Weg steht
  zugbahn(h, k) {
    const w = this.w; let best = null, bs = -1e9; const bahn = (X, Z, vx, vz, a, c, plus) => { const P = []; let zu = 0; for (let i = 0; i < 40; i++) { const q = i / 40 * TAU, x = X + vz * -cos(q) * a + vx * sin(q) * c, z = Z + vx * cos(q) * a + vz * sin(q) * c; P.push([x, z]); if (!this.offen(x, z)) zu++; } const g = a + plus - zu * 2.5; if (g > bs) { bs = g; best = P; } }; // Oval um (X, Z), die lange Achse quer zu (vx, vz)
    const davor = (b, tx, tz, D, plus) => { const l = hypot(tx - b.cx, tz - b.cz) || 1, vx = (tx - b.cx) / l, vz = (tz - b.cz) / l; for (const [a, c] of [[4.4, 2.5], [3.5, 2.0], [2.7, 1.6]]) for (const d of D) for (const s of [0, 3.5, -3.5]) bahn(tx + vx * d - vz * s, tz + vz * d + vx * s, vx, vz, a, c, plus - abs(s) * 0.3 - d * 0.2); };
    const [dx, dz] = w.door(k); davor(k, dx, dz, [4.2, 5.8, 7.6], 0); for (const b of w.blds) if (b.t === 'market' && b.pl === h.id && b.prog >= 1) { bahn(b.cx, b.cz, 0, 1, 3.5, 3.5, 20); for (let q = 0; q < 4; q++) davor(b, b.cx + sin(q * PI / 2) * b.w / 2, b.cz + cos(q * PI / 2) * b.d / 2, [2.4, 3.2], 10); }
    const F = w.pl[k.pl]?.auflauf; if (F?.id === 'geese') for (const [a, c] of [[4.4, 2.5], [3.5, 2.0], [2.7, 1.6]]) bahn(F.x, F.z, sin(F.a), cos(F.a), a, c, 40); // wo das Volk ihnen nachläuft (js/sim/fest.js), da ziehen sie auch
    h.zug = { P: best, i: 0, x: best[0][0], z: best[0][1], spur: new Spur(), halt: 0, bis: this.t + 160 }; h.zug.spur.leer(h.zug.x, h.zug.z);
  }
  zug(h) { const Z = h.zug, T = this.t; if (T < Z.halt) return; if (T > Z.bis) { Z.halt = T + 34; Z.bis = T + 200 + this.r.int(160); return; } let m = 0.075; while (m > 0) { const p = Z.P[(Z.i + 1) % Z.P.length], dx = p[0] - Z.x, dz = p[1] - Z.z, d = hypot(dx, dz); if (d <= m) { Z.i = (Z.i + 1) % Z.P.length; Z.x = p[0]; Z.z = p[1]; m -= d; } else { Z.x += dx / d * m; Z.z += dz / d * m; m = 0; } } Z.spur.push(Z.x, Z.z); }
  zuggans(t, h) {
    const Z = h.zug, T = this.t; if (!Z || t.geht) { t.ff = 1; return; } const da = Z.spur.bei(t.k * 0.62), sx = Z.spur.x, sz = Z.spur.z; if (!t.s) { if (!da) return; t.s = 'zieh'; t.x = t.ox = sx; t.z = t.oz = sz; t.ff = 0; t.dx = t.dz = 0; } const u = this.wer(t.x, t.z, 1.2); if (u) { const d = max(0.15, this.gd), q = (1.25 - d) * 0.42; t.dx += (t.x - u.x) / d * q; t.dz += (t.z - u.z) / d * q; if (this.gl && T > t.bis) { t.bis = T + 9; t.pause = T + 40; } } // ausweichen, fauchen, wieder einreihen
    t.dx *= 0.88; t.dz *= 0.88; const x = sx + t.dx, z = sz + t.dz, d = hypot(x - t.x, z - t.z); if (T < Z.halt && d < 0.12) { this.tu(t, (T + t.k * 5) % 34 < 17 ? A.talk : A.idle); return; } if (d > 0.015) t.u = T; this.hin(t, x, z, kl(d * 9, 0.3, T < t.bis ? 2.3 : 1.5), true, T < t.bis ? A.run : T - t.u > 3 ? A.idle : A.walk);
  }

  // ---------- Vögel, die fliegen: Reiher und Krähen ----------
  flieg(t, x, y, z, v, dann) { t.x0 = t.x; t.y0 = t.fest ? t.y : this.H(t.x, t.z); t.z0 = t.z; t.x1 = x; t.y1 = y; t.z1 = z; t.u = 0; t.dauer = max(8, hypot(x - t.x, z - t.z) / v * 10); t.fest = 1; t.y = t.oy = t.y0; t.s = 'flug'; t.pa = dann; t.kurs = atan2(x - t.x, z - t.z); this.tu(t, A.gallop); }
  // true, solange es in der Luft ist. Steigt schnell, gleitet lang aus
  luft(t) { if (t.s !== 'flug') return false; t.u = min(1, t.u + 1 / t.dauer); const u = t.u, k = u * u * (3 - 2 * u) * 0.35 + u * 0.65; t.x = t.x0 + (t.x1 - t.x0) * k; t.z = t.z0 + (t.z1 - t.z0) * k; t.y = t.y0 + (t.y1 - t.y0) * weich(u) + sin(PI * u) * min(4.5, 0.8 + t.dauer * 0.05); if (u >= 1) { t.s = t.pa; t.bis = this.t + 10; this.tu(t, A.idle); return false; } return true; }
  // Der Reiher steht im flachen Wasser nahe dem Angelplatz, am liebsten am offenen Ufer: unter Bäumen sieht man ihn nicht
  reiher(t, h) {
    const w = this.w, T = this.t, r = this.r, b = w.bld(t.b); if (!b) return; if (!t.s) { t.s = 'fern'; t.bis = T + (t.f ? r.int(60) : 0); t.f = t.of = 1; t.ff = 1; const N = w.N; let wald = 99; for (let i = 0; i < 80 && wald > 0; i++) { const a = r.next() * TAU, d = r.range(1.8, 6), x = b.fx + sin(a) * d, z = b.fz + cos(a) * d; if (!w.inside(x, z, 5)) continue; const y = this.H(x, z), y2 = this.H(x + sin(b.fy) * 1.2, z + cos(b.fy) * 1.2); if (y > -0.62 && y < 0.1 && y2 < -0.3 && !w.occ[(z | 0) * N + (x | 0)]) { let n = 0; for (let v = -3; v < 4; v++) for (let q = -3; q < 4; q++) if (w.treeAt[((z | 0) + v) * N + (x | 0) + q] >= 0) n++; if (n < wald) { wald = n; t.hx = x; t.hz = z; t.r = 1; } } } if (t.r !== 1) { t.tot = true; return; } if (h.frisch) { t.x = t.ox = t.hx; t.z = t.oz = t.hz; t.y = t.oy = max(this.H(t.hx, t.hz), -0.42); t.fest = 1; t.s = 'steh'; t.f = t.of = t.ff = 0; } }
    if (this.luft(t)) return; if (t.s === 'fern') { if (T < t.bis || h.sturm) return; const a = r.next() * TAU; t.x = t.ox = t.hx + sin(a) * 13; t.z = t.oz = t.hz + cos(a) * 13; t.y = t.oy = this.H(t.hx, t.hz) + 6; t.fest = 1; t.ff = 0; this.flieg(t, t.hx, max(this.H(t.hx, t.hz), -0.42), t.hz, 3.2, 'steh'); return; }
    if ((T + t.id) % 3 === 0 && this.wer(t.x, t.z, 1.9) && this.gl) { const a = r.next() * TAU; t.ff = 0; this.flieg(t, t.x + sin(a) * 14, t.y + 6, t.z + cos(a) * 14, 3.4, 'fort'); return; } if (t.s === 'fort') { t.ff = 1; t.s = 'fern'; t.bis = T + 250 + r.int(350); return; }
    if (T < t.bis) return; const q = r.next(); if (q < 0.6) { t.bis = T + 80 + r.int(160); this.tu(t, A.idle); if (r.chance(0.3)) t.kurs += r.range(-0.9, 0.9); } else { t.bis = T + 26; this.tu(t, A.eat); } // stehen, stehen, zustoßen
  }
  // Auf Pranger und Käfig und wo zuletzt gekämpft wurde
  kraehe(t, h) {
    const w = this.w, T = this.t, r = this.r, b = t.b ? w.bld(t.b) : null, Q = t.ziel; if (!t.s) { if (b) { const [lx, lz] = b.t === 'stocks' ? [t.k ? -0.46 : 0.42, 0.12] : [0.4, -0.38], [X, Z] = w.toWorld(b, lx, lz); t.hx = X; t.hz = Z; t.dz = b.y + hoehe(b, lx, lz, w.pl[b.pl]?.bauweise); t.r = 0; } t.s = 'fern'; t.f = t.of = t.ff = 1; t.bis = T + r.int(160); if (b && h.frisch) { t.x = t.ox = t.hx; t.z = t.oz = t.hz; t.y = t.oy = t.dz; t.fest = 1; t.s = 'hock'; t.f = t.of = t.ff = 0; } }
    if (this.luft(t)) return; const oben = !!b; if (t.s === 'fort') { t.ff = 1; t.s = 'fern'; t.bis = T + (t.geht ? 9e9 : 160 + r.int(300)); if (t.geht) t.tot = true; return; }
    if (t.s === 'fern') { if (t.geht) { t.tot = true; return; } if (T < t.bis || h.nacht || (h.sturm && oben)) return; if (!oben) { if (this.wer(Q.x, Q.z, 2.6)) { t.bis = T + 30; return; } if (!this.platz(t, Q.x, Q.z, 1.7)) { t.bis = T + 20; return; } t.hx = t.zx; t.hz = t.zz; t.dz = this.H(t.hx, t.hz); } const a = r.next() * TAU; t.x = t.ox = t.hx + sin(a) * 12; t.z = t.oz = t.hz + cos(a) * 12; t.y = t.oy = t.dz + 6; t.fest = 1; t.ff = 0; this.flieg(t, t.hx, t.dz, t.hz, 4, 'hock'); return; }
    if (t.geht || h.nacht || ((T + t.id) % 2 === 0 && this.wer(t.x, t.z, oben ? 0.95 : 1.8) && (this.gl || !oben) && !(oben && this.gd < 0.6 && !this.gl))) { const a = r.next() * TAU; this.flieg(t, t.x + sin(a) * 13, t.y + 6, t.z + cos(a) * 13, 4.4, 'fort'); return; }
    if (t.s === 'huepf') { if (this.hin(t, t.zx, t.zz, 0.6) || T > t.bis) { t.s = 'hock'; t.bis = T + 26 * (1 + r.int(3)); this.tu(t, A.eat); } t.y = this.H(t.x, t.z); return; } if (T < t.bis) return; const q = r.next(); if (!oben && q < 0.6 && this.platz(t, t.x, t.z, 1.1, 0.3)) { t.s = 'huepf'; t.bis = T + 30; return; } t.bis = T + 24 + r.int(oben ? 90 : 30); this.tu(t, q < 0.75 ? A.idle : A.talk); if (oben && r.chance(0.3)) t.kurs += r.range(-1.4, 1.4);
  }
  schlachtfeld(view) {
    const T = this.t, L = this.kampf, h = this.feld, w = this.w; for (const d of this.dead) { if (d.pl === -1 || d.kind === 'chicken') continue; let q = null; for (const c of L) if (hypot(c.x - d.x, c.z - d.z) < 5) { q = c; break; } if (!q) { if (L.length >= 6) continue; L.push(q = { x: d.x, z: d.z, t: T, id: ++this.nr, n: 0, wer: 0 }); } q.t = T; if (q.wer !== d.id) { q.wer = d.id; q.n++; } }
    for (let i = L.length - 1; i >= 0; i--) if (T - L[i].t > 600 || T < L[i].t) L.splice(i, 1); h.nacht = U.night.value > 0.42; const da = L.length > 0 || h.tiere.length > 0; if (!da) { if (h.da) this.leere(h); return; } if (!h.da) { h.da = true; h.stand = 9; }
    h.stand++; let n = 0; for (const q of L) { if (hypot(q.x - view.x, q.z - view.z) > 60) continue; for (let i = 0; i < min(3, q.n) && n < 8; i++, n++) { const t = this.soll(h, q.id * 8 + i, 'crow', 'kraehe', null, false); t.ziel = q; } } for (const t of h.tiere) if (t.stand !== h.stand) t.geht = true; void w;
  }
}
