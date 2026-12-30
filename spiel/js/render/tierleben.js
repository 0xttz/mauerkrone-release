// Leben der Tiere im Bild. Die Rechnung kennt von Kuh, Schaf, Reh und Wolf nur Ort, Blick und eine von vier Bewegungen. Hier bekommt jedes Tier Wuchs, Gangart nach wirklichem Tempo und einen eigenen Tag:
// aesen, sichern, schuetteln, sich putzen, niederlegen, wiederkaeuen, aufstehen. Muettern folgen Kalb, Lamm, Ferkel oder Kitz. Reine Darstellung: nichts steht in der Simulation oder im Spielstand, w.rng bleibt unberuehrt.
//
//   const L = new Tierleben(); const add = L.an(figs, world, T)      einmal je Bild, add ersetzt figs.add und reicht alles ausser Tieren unveraendert durch
//   L.ende(frustum, ansicht, getier)                                 nach allen Figuren, vor figs.end(): Vogelschwaerme (vogelschwarm.js)
//
// Eigener Takt je Tier aus seinem Zufallswert, gezaehlt in Spielzeit: In der Pause steht alles, bei vierfachem Tempo laeuft es mit. Wer liegt, bleibt liegen, auch wenn die Rechnung ihn schon weiterschickt,
// steht dann auf und holt den Weg im eigenen Schritt nach (hoechstens WEIT Kacheln). Erschrickt er, springt er sofort auf.
import { ANIM as A } from '../data/kinds.js';
import { UNITS } from '../data/units.js';
import { GESTE } from './figures/tier-gesten.js';
import { tierwuchs, wurf } from './figures/tier-eigen.js';
import { fallen } from './figures/jagd.js';
import { Schwaerme } from './vogelschwarm.js';
import { U } from './atmos.js';

const { sin, cos, abs, min, max, floor, atan2, hypot, PI } = Math, TAU = PI * 2, G = Object.fromEntries(Object.entries(GESTE).map(([n, a]) => [n, A[a]])), WEIT = 0.7, dreh = d => { d %= TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
const STURZ = new Set(Object.keys(A).filter(k => k.startsWith('fall')).map(k => A[k])); // die Bühne wählt je nach Richtung und Hang einen eigenen Sturz
// Dauer der einmaligen Gesten in Takten, siehe tier-gesten.js
const DAUER = { [G.schuetteln]: 12, [G.putzen]: 34, [G.hinlegen]: 24, [G.aufstehen]: 19, [G.bocken]: 11, [G.waelzen]: 32 };
// lieg: Anteil am Ruhen, den es liegt. seite: liegt gern flach. gang: Tempo, ab dem es trabt und galoppiert. v: sein Schritt beim Nachholen. scheu: Abstand, aus dem es Fremde bemerkt. frisst: weidet auch, wenn die Rechnung es nur stehen laesst
const VIEH = { v: 0.55, lieg: 0.34, scheu: 5 }, WILD = { v: 0.95, lieg: 0.26, scheu: 13, wild: 1, gang: [1.45, 2.7] };
const ART = {
  cow: VIEH, ox: { v: 0.6, lieg: 0, scheu: 0 }, sheep: { v: 0.5, lieg: 0.24, scheu: 6 }, pig: { v: 0.5, lieg: 0.42, seite: 0.6, scheu: 3 }, horse: { v: 0.7, lieg: 0.08, scheu: 0, frisst: 0.55, orts: 1 },
  deer: WILD, stag: { ...WILD, lieg: 0.18 }, wolf: { v: 0.9, lieg: 0, scheu: 0, gang: [1.5, 2.9] }, dog: { hund: 1 }, cat: { hund: 1 }, dachshund: { nur: 1 }, rat: { nur: 1 }, goose: { nur: 1 }, crow: { vogel: 1 }, heron: { vogel: 1 },
};
// Junge: Groesse nach Jahreszeit (Fruehling bis Winter), Platz neben der Mutter
const JUNGE = { cow: [[0.50, 0.57, 0.64, 0.70], 0.62], sheep: [[0.50, 0.60, 0.68, 0.72], 0.40], pig: [[0.42, 0.50, 0.58, 0.66], 0.34], deer: [[0.50, 0.59, 0.66, 0.70], 0.58] };
const zahl = (kind, id, seed) => { const i = (id - 2e6) & 15, herde = id >= 2e6 && id < 4e6; return kind === 'cow' ? +(herde && i === 1) : kind === 'sheep' ? (herde && (i === 0 || i === 3) ? 1 : 0) : kind === 'pig' ? (herde && i === 0 ? 3 : 0) : kind === 'deer' && !herde && wurf(seed, 5) < 0.45 ? 1 : 0; };

export class Tierleben {
  constructor() { this.M = new Map(); this.w = this.F = null; this.T = 0; this.bild = 0; this.geputzt = 0; this.jahr = 1; this.co = { team: undefined, carry: null, seed: 0, scale: 1, fade: 0, id: 0 }; this.add = this.zeige.bind(this); this.vogel = new Schwaerme(); this.wx = 0; }
  an(F, w, T) {
    if (this.w !== w || T < this.T - 1) { this.M.clear(); this.vogel.leer(); } this.F = F; this.w = w; if (floor(T / 50) !== floor(this.T / 50) || !this.bild) { this.jahr = w.time?.().season ?? 1; const x = w.flags?.wx; this.wx = x && (x.k === 'rain' || x.k === 'storm') && x.a > 0.3 ? 1 : 0; } this.T = T; this.bild++;
    if (this.bild - this.geputzt > 600) { this.geputzt = this.bild; for (const [id, m] of this.M) if (this.bild - m.bild > 300) this.M.delete(id); } return this.add;
  }
  ende(frustum, ansicht, getier) { this.vogel.zeichne(this.F, this.w, this.T, ansicht, frustum, getier?.kampf); }

  zeige(kind, x, y, z, yaw, anim, t, o) {
    const P = ART[kind], F = this.F; if (P === undefined || o === undefined || o.id === undefined) { F.add(kind, x, y, z, yaw, anim, t, o); return; }
    const alt = o.scale, seed = o.seed === undefined ? 0.37 : o.seed; o.scale = (P.nur || P.hund || P.vogel ? alt ?? 1 : 1) * tierwuchs(kind, seed);
    if (P.nur) F.add(kind, x, y, z, yaw, anim, t, o);
    else if (P.vogel) F.add(kind, x, y, z, yaw, anim === A.gallop && (t + seed * 9) % 3.4 > 2.0 ? G.gleiten : anim, t, o); // schlaegt ein paarmal, gleitet ein Stueck
    else if (P.hund) this.hund(kind, x, y, z, yaw, anim, t, o, seed);
    else this.tier(kind, P, x, y, z, yaw, anim, t, o, seed);
    o.scale = alt;
  }
  // Hund und Katze fuehrt getier.js. Steht einer laenger, kratzt oder schuettelt er sich, mancher schlaeft flach auf der Seite
  hund(kind, x, y, z, yaw, anim, t, o, seed) {
    if (anim === A.sleep && t > 4 && seed > 0.45) anim = G.seite; else if (anim === A.idle && t > 1.5) { const q = floor((t - 1.5) / 4.5), u = t - 1.5 - q * 4.5, r = wurf(seed, 40 + q); if (r < 0.42 && u < 2.6) { anim = G.putzen; t = u; } else if (r > 0.78 && u < 1.25 && kind === 'dog') { anim = G.schuetteln; t = u; } }
    this.F.add(kind, x, y, z, yaw, anim, t, o);
  }

  tier(kind, P, x, y, z, yaw, anim, t, o, seed) {
    const T = this.T, w = this.w; let m = this.M.get(o.id); if (!m || m.kind !== kind) this.M.set(o.id, m = { kind, x, z, yaw, zx: x, zz: z, T, bild: -9, v: 0, an: -1, anT: 0, ab: T, bis: T + 20 * wurf(seed, 9), n: 10, lieg: 0, liegBis: 0, nach: false, gang: 0, sorge: 0, seite: 0, still: false, blick: T - 9 * seed, schreck: 0, junge: null });
    const neu = m.bild < this.bild - 1, dt = neu ? 0 : min(5, max(0, T - m.T)) / 10; if (neu) { m.x = x; m.z = z; m.yaw = yaw; m.nach = false; m.v = 0; if (m.lieg === 1 || m.lieg === 3) m.lieg = 0; } else if (dt > 0) m.v += (hypot(x - m.zx, z - m.zz) / dt - m.v) * min(1, dt * 7); m.T = T; m.bild = this.bild; m.zx = x; m.zz = z;
    // Tot: erst stuerzen, dann liegen. Der Sturz geschieht, wo man es zuletzt sah
    if (anim === A.dead || STURZ.has(anim)) {
      if (o.erlegt && o.erlegt.id === o.id) {
        if (o.erlegt.rm && T < o.erlegt.stop + 500) return; // im selben Bild auf den Armen des Jägers
        [x, y, z] = fallen(w, m, o, yaw, t);
      } else if (!neu && hypot(x - m.x, z - m.z) < 2.6) { x = m.x; z = m.z; y = w.hAt(x, z); }
      if (anim === A.dead && t < 1) anim = A.fall; m.lieg = 0; this.F.add(kind, x, y, z, yaw, anim, t, o); m.x = x; m.z = z; this.waisen(m, kind, o); m.tot = true; return;
    }
    const flieht = anim === A.gallop || anim === A.flucht || anim === A.run, geht = flieht || anim === A.walk, ruht = anim === A.idle || anim === A.eat; if (!geht && !ruht) { m.x = x; m.z = z; m.lieg = 0; this.F.add(kind, x, y, z, yaw, anim, t, o); return; } // Kampf, Ruf, Schlaf nach dem Willen der Rechnung
    if (P.scheu && T >= m.blick) { m.blick = T + 7 + 5 * seed; this.schau(m, P, seed); }
    const weg = hypot(x - m.x, z - m.z);
    if (m.lieg) { // bleibt, wo es liegt
      if (flieht || m.still && m.lieg === 2 && !P.orts && weg > 0.3) { m.lieg = 0; m.an = -1; m.nach = true; }
      else if (T >= m.ab) {
        if (m.lieg === 1) { m.lieg = 2; m.an = A.sleep; m.anT = T; m.ab = T + 30 + 60 * wurf(seed, m.n += 1); }
        else if (m.lieg === 3) { m.lieg = 0; m.an = -1; m.nach = true; m.bis = T + 15 + 30 * wurf(seed, m.n += 1); if (wurf(seed, m.n += 1) < 0.5 && weg < 0.8) { m.an = G.schuetteln; m.anT = T; m.ab = T + DAUER[G.schuetteln]; } }
        else if (T > m.liegBis || weg > WEIT || m.v > 0.3 || m.sorge || m.still && !P.orts) { m.lieg = 3; m.an = G.aufstehen; m.anT = T; m.ab = T + DAUER[G.aufstehen]; }
        else if (P.seite && m.an === A.sleep && wurf(seed, m.n += 1) < P.seite) { m.an = G.seite; m.anT = T; m.ab = T + 60 + 120 * wurf(seed, m.n += 1); } else if (P.seite && m.an === G.seite && wurf(seed, m.n += 1) < 0.35) { m.an = G.waelzen; m.anT = T; m.ab = T + DAUER[G.waelzen]; } else { m.an = m.an === G.waelzen ? G.seite : A.sleep; m.anT = T; m.ab = T + 30 + 60 * wurf(seed, m.n += 1); }
      }
      else if (m.lieg === 2 && (weg > WEIT || m.v > 0.3 || m.sorge > 1 || m.still && !P.orts)) m.ab = T; // die Rechnung geht los: gleich aufstehen, damit Ring und Pfeil das Tier treffen
      if (m.lieg) { this.F.add(kind, m.x, w.hAt(m.x, m.z), m.z, m.yaw, m.an, (T - m.anT) / 10, o); this.kinder(m, kind, seed, o); return; }
    }
    // Nachholen: im eigenen Schritt dorthin, wo die Rechnung es sieht
    if (m.nach) {
      if (m.an === G.schuetteln && T < m.ab && !flieht) { this.F.add(kind, m.x, w.hAt(m.x, m.z), m.z, m.yaw, m.an, (T - m.anT) / 10, o); this.kinder(m, kind, seed, o); return; }
      const v = (flieht ? max(5.6, m.v + 1.2) : max(P.v * 1.15, min(m.v + (m.sorge ? 1.8 : 0.4 + 0.8 * weg), 3.4))) * dt, r = atan2(x - m.x, z - m.z), d = dreh(r - m.yaw), D = (flieht ? 7 : 2.2) * dt; m.yaw += max(-D, min(D, d)); const s = min(weg, v * max(flieht ? 0.5 : 0.08, cos(d)));
      if (weg - s < 0.03 || weg > 6) { m.nach = false; } else { m.x += sin(r) * s; m.z += cos(r) * s; const q = dt > 0 ? s / dt : m.v; this.F.add(kind, m.x, w.hAt(m.x, m.z), m.z, m.yaw, this.gangart(m, P, q, flieht, seed), t, o); this.kinder(m, kind, seed, o); return; }
    }
    m.x = x; m.z = z; const dy = dreh(yaw - m.yaw), DY = 3 * dt; m.yaw = neu || abs(dy) <= DY ? yaw : m.yaw + max(-DY, min(DY, dy)); yaw = m.yaw;
    if (geht || m.v > 0.3) { m.an = -1; m.bis = T + 12 + 26 * wurf(seed, m.n); this.F.add(kind, x, y, z, yaw, P.gang ? this.gangart(m, P, m.v, flieht, seed) : anim, t, o); this.kinder(m, kind, seed, o); return; }
    // Ruhen: jedes nach seiner Uhr
    if (m.still) m.an = -1; // wird gemolken oder geschoren
    else if (m.sorge) { const s = m.seite > 0 ? G.sichernL : m.seite < 0 ? G.sichernR : G.sichern; if (m.an !== s && (T >= m.ab || m.an !== G.sichern && m.an !== G.sichernL && m.an !== G.sichernR)) { m.an = s; m.anT = T; m.ab = T + 9 + 6 * seed; } }
    else if (T >= m.bis && T >= m.ab) {
      const r = wurf(seed, m.n += 1), nacht = U.night.value > 0.4 ? 1.9 : 1, lieg = P.lieg * nacht * (this.wx ? 0.4 : 1);
      if (r < lieg) { m.lieg = 1; m.liegBis = T + 130 + 260 * wurf(seed, m.n += 1); m.an = G.hinlegen; m.anT = T; m.ab = T + DAUER[G.hinlegen]; }
      else { const q = wurf(seed, m.n += 1); if (q < 0.13) { m.an = G.schuetteln; m.anT = T; m.ab = T + DAUER[G.schuetteln]; } else if (q < 0.30) { m.an = G.putzen; m.anT = T; m.ab = T + DAUER[G.putzen]; } else if (q < (P.wild ? 0.62 : 0.40)) { const s = wurf(seed, m.n += 1); m.an = s < 0.4 ? G.sichern : s < 0.7 ? G.sichernL : G.sichernR; m.anT = T; m.ab = T + 16 + 26 * wurf(seed, m.n += 1); } else if (P.frisst && q < 0.40 + P.frisst) { m.an = A.eat; m.anT = T; m.ab = T + 60 + 110 * wurf(seed, m.n += 1); } else { m.an = P.wild || q < 0.75 ? A.eat : -1; m.anT = T; m.ab = T + 25 + 60 * wurf(seed, m.n += 1); } m.bis = m.ab + 14 + 40 * wurf(seed, m.n += 1); }
    } else if (m.an >= 0 && T >= m.ab) m.an = P.frisst ? A.eat : -1;
    if (m.an >= 0) this.F.add(kind, x, y, z, yaw, m.an, (T - m.anT) / 10, o); else this.F.add(kind, x, y, z, yaw, anim, t, o); this.kinder(m, kind, seed, o);
  }
  // Faellt die Mutter, rennt das Junge davon und verliert sich
  waisen(m, kind, o) {
    if (!m.junge) return; const T = this.T, w = this.w, c = this.co; for (const k of m.junge) { const dt = min(5, max(0, T - k.T)) / 10; k.T = T; k.ab ??= T; const u = (T - k.ab) / 10; if (u > 2.6 || u < 0) continue; const r = atan2(k.x - m.x, k.z - m.z), v = min(4.4, u * 7) * dt; k.yaw += max(-9 * dt, min(9 * dt, dreh(r - k.yaw))); k.x += sin(k.yaw) * v; k.z += cos(k.yaw) * v; c.id = k.id; c.seed = k.seed; c.scale = min(0.73, JUNGE[kind][0][this.jahr & 3] * (0.95 + 0.10 * k.seed)); c.fade = max(o.fade || 0, min(1, (u - 1.4) / 1.1)); this.F.add(kind, k.x, w.hAt(k.x, k.z), k.z, k.yaw, u < 0.25 ? A.run : A.gallop, u, c); }
  }
  // Schritt, Trab oder Galopp nach dem Tempo, das man sieht, mit Spielraum gegen Flackern. Rotwild setzt auf der Flucht dazwischen in hohen Spruengen
  gangart(m, P, v, flieht, seed) {
    if (!P.gang) return v > 1.3 ? A.run : A.walk; const g = m.gang, [a, b] = P.gang; m.gang = v > b + (g === 2 ? -0.35 : 0.1) ? 2 : v > a + (g >= 1 ? -0.25 : 0.1) ? 1 : 0; if (m.gang < 2) return m.gang ? A.run : A.walk;
    return P.wild && wurf(seed, 60 + floor(this.T / 13 + seed * 5)) < 0.55 ? G.sprung : A.gallop;
  }
  // Wer ist in der Naehe? still = ein Mensch arbeitet am Tier. sorge 1 = aufschauen, 2 = gleich weg. seite = wo es herkommt
  schau(m, P, seed) {
    const w = this.w, g = w.gs, W = w.gw; m.still = false; if (!w.grid || !g) return; const R = P.scheu, x0 = max(0, (m.x - R) / g | 0), x1 = min(W - 1, (m.x + R) / g | 0), z1 = min(W - 1, (m.z + R) / g | 0); let bd = R * R, bx = 0, bz = 0, da = false;
    for (let j = max(0, (m.z - R) / g | 0); j <= z1; j++) for (let i = x0; i <= x1; i++) for (const u of w.grid[j * W + i]) {
      if (u.hp <= 0 || u.under || u.inside || u.up || u.u === 'wild') continue; const dx = u.x - m.x, dz = u.z - m.z, d = dx * dx + dz * dz; if (!P.wild && u.u === 'civ' && d < (u.anim === 'milk' || u.anim === 'shear' ? 4 : 1.7)) { m.still = true; continue; }
      if (d < bd && (P.wild || u.u === 'wolf' || u.mil && (UNITS[u.u]?.mount || abs(u.x - u.ox) + abs(u.z - u.oz) > 0.12))) { bd = d; bx = dx; bz = dz; da = true; }
    }
    if (!da) { if (m.sorge && this.T > m.schreck) m.sorge = 0; return; } const q = dreh(atan2(bx, bz) - m.yaw); m.seite = abs(q) < 0.45 ? 0 : Math.sign(q); m.sorge = bd < R * R * 0.4 ? 2 : 1; m.schreck = this.T + 14 + 40 * wurf(seed, 7);
  }

  // ---------- Junge ----------
  kinder(m, kind, seed, o) {
    if (m.junge === null) { const n = JUNGE[kind] ? zahl(kind, o.id, seed) : 0; m.junge = Array.from({ length: n }, (_, j) => ({ j, id: 4e7 + o.id * 4 + j, seed: wurf(seed, 80 + j), x: m.x, z: m.z, yaw: m.yaw, T: -99, an: A.idle, anT: 0, bis: 0, n: 20, r: 1, w: j * 2.1 + 1.3, bei: 0, v: 0 })); }
    const L = m.junge; if (!L.length || m.tot) return; const [G_, R] = JUNGE[kind], T = this.T, w = this.w, c = this.co, F = this.F;
    for (const k of L) {
      const dt = min(5, max(0, T - k.T)) / 10, frisch = T - k.T > 20 || k.T > T; k.T = T; const sm = sin(m.yaw), cm = cos(m.yaw);
      if (T > k.bis) { const q = wurf(k.seed, ++k.n); k.bis = T + 40 + 90 * wurf(k.seed, ++k.n); k.bei = m.lieg || m.v > 0.3 ? 0 : q < 0.34 ? 1 : 0; k.r = 1 + 0.55 * wurf(k.seed, ++k.n); k.w = (k.j % 2 ? -1 : 1) * (1.2 + 1.2 * wurf(k.seed, ++k.n)); }
      // bei = am Euter: neben der Flanke, Blick zum Heck der Mutter. Sonst schraeg hinter ihr
      const s = k.j % 2 ? -1 : 1, lage = k.bei && !m.lieg ? 1 : 0, a = m.yaw + k.w, zx = lage ? m.x + cm * s * R * 0.52 - sm * (0.05 + 0.10 * k.j) : m.x + sin(a) * R * k.r, zz = lage ? m.z - sm * s * R * 0.52 - cm * (0.05 + 0.10 * k.j) : m.z + cos(a) * R * k.r;
      if (frisch) { k.x = zx; k.z = zz; k.yaw = m.yaw; } const d = hypot(zx - k.x, zz - k.z), los = d > (k.v > 0.05 ? 0.05 : lage ? 0.12 : 0.30); let v = 0;
      if (los && dt > 0) { v = min(d / dt, min(6, max(0.45, m.v * 1.05 + (d - 0.3) * 1.6))); const r = atan2(zx - k.x, zz - k.z), q = dreh(r - k.yaw), D = (v > 2 ? 9 : 4.5) * dt; k.yaw += max(-D, min(D, q)); const e = v * dt * max(0.15, cos(q)); k.x += sin(r) * e; k.z += cos(r) * e; k.v = v; } else if (dt > 0) { k.v = 0; if (lage) { const q = dreh(m.yaw + PI * 0.93 * s - k.yaw), D = 3 * dt; k.yaw += max(-D, min(D, q)); } }
      let an, t = (T - k.anT) / 10; if (k.v > 0.05) an = k.v < 0.95 ? A.walk : k.v < 2 ? A.run : A.gallop; else if (lage) an = G.saugen; else if (m.lieg === 2) an = A.sleep; else if (k.an === G.bocken && T - k.anT < DAUER[G.bocken]) an = G.bocken; else if (m.sorge) an = kind !== 'pig' ? G.sichern : A.idle; else { const q = wurf(k.seed, 300 + floor(T / 23)); an = q < 0.22 && kind !== 'pig' ? G.bocken : q < 0.62 ? A.eat : A.idle; if (an === G.bocken && k.an === G.bocken) an = A.idle; }
      if (an !== k.an) { k.an = an; k.anT = T; t = 0; }
      const gr = G_[this.jahr & 3] * (0.95 + 0.10 * k.seed); if (gr > 0.735) continue; c.id = k.id; c.seed = k.seed; c.scale = gr; c.fade = o.fade || 0; F.add(kind, k.x, w.hAt(k.x, k.z), k.z, k.yaw, an, t, c);
    }
  }
}
