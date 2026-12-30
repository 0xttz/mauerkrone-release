// Buehne fuer „Selbst fechten“: setzt einen Zweikampf aus js/sim/drill-duell.js ins Bild. Sie rechnet nichts am Kampf, sie zeigt ihn.
//   const B = new Duellbuehne(R);  R.duell = B;          R ist die Regie (fechtboden-regie.js), sie ruft je Bild B.frame(s, dt)
//   B.farben(a, b)                                       Herrschaftsfarben beider Seiten
//   B.paar(ich, er)                                      beide stehen sich in ihrer Hut gegenueber, noch wird nicht gefochten
//   B.start(duell, { wink })                             laufen lassen. wink: Die Waffe des Gegners blitzt, kurz bevor man abwehren sollte (Lehrling)
//   B.halt(ja)                                           anhalten, weiter · B.traege = 0..1 bremst die Zeit von aussen (erste Fechtstunde), 1 = normal
//   B.hoer = { ereignis(e, lage), bild(lage, dt) }       nach jedem Ereignis, nach jedem Bild
//   B.weg()                                              aufraeumen, Pfahl wieder hinstellen
// Gefuehl entsteht hier aus fuenf Dingen: Anhalten im Aufprall, Zeitlupe, Beben, Funken an der Stelle, an der die Waffe wirklich ist, und dem Schweif der Klinge.
import * as THREE from '../../lib/three.webgpu.js';
import { attribute, varying, vec4 } from '../../lib/three.tsl.js';
import { FX } from '../render/fx.js';
import { NB, B as K, pose, solve } from '../render/figures/rig.js';
import { CLIPS } from '../render/figures/clips.js';
import { TROOPS } from '../render/figures/troops.js';
import { FECHT, STILE } from '../render/figures/stile.js';
import { UNITS } from '../data/units.js';
import { MITTE } from './fechtboden-platz.js';

const { PI, sin, cos, tan, min, max, abs, exp, hypot, sign, random } = Math, kl = (v, a, b) => (v < a ? a : v > b ? b : v), weich = t => t * t * (3 - 2 * t), ruhig = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ---------- Wo ist die Waffe? Aus denselben Bewegungen gerechnet, die auch die Figur zeigt ----------
// Knochen, Hoehe der Spitze auf dem Schaft, Ausladung nach vorn (js/render/figures/troops.js)
const SPITZE = { militia: [K.WP, 0.6], spearman: [K.WP, 0.85], pikeman: [K.WP, 1.75], halberdier: [K.WP, 1.15, 0.14], javelin: [K.WP, 0.57], maceman: [K.WH, 0.3], swordsman: [K.WH, 0.48], climber: [K.WH, 0.21], monk: [K.WP, 0.55], axeman: [K.WP, 0.34, 0.12], banner: [K.WP, 1.45], archer: [K.WL, 0.4], ranger: [K.WL, 0.37], xbowman: [K.WP, 0.26], pavisier: [K.WP, 0.26], firebug: [K.WA, 0.15] };
const HOLZ = new Set(['spearman', 'maceman', 'swordsman', 'javelin', 'pavisier']), HART = new Set(['mail', 'plate']); // traegt einen Schild · Ruestung, auf der es funkt
const TAFEL = new Map(), clipVon = (t, s, anim) => { const k = t + s; let m = TAFEL.get(k); if (!m) { m = { ...TROOPS[t].clips }; m.guard = m.parry = m.flinch = m.block; m.hew = m.hew2 = m.feat = m.slash; Object.assign(m, FECHT[t], s ? STILE[t]?.[s - 1] : null); TAFEL.set(k, m); } const q = m[anim] ?? anim; return CLIPS[Array.isArray(q) ? q[0] : q] || CLIPS.idle; };
const _m = new Float32Array(NB * 12), punkt = (b, y, q, a, o) => { const k = b * 12; for (let i = 0; i < 3; i++) a[o + i] = _m[k + i * 4 + 1] * y + _m[k + i * 4 + 2] * q + _m[k + i * 4 + 3]; };
// a = [Spitze x y z, Mitte der Klinge x y z] im Koerperraum: z nach vorn, x zur linken Seite
function waffe(t, s, anim, zt, a, seite = 1) { const c = clipVon(t, s, anim), p = pose(), [b, y, q = 0] = SPITZE[t] || SPITZE.swordsman; p.arm = c.arm || 0; c.f(p, c.loop ? (zt / c.dur) % 1 : kl(zt / c.dur, 0, 1)); solve(p, _m); const l = min(0.3, y * 0.62); punkt(b, y * seite, q, a, 0); punkt(b, (y - l) * seite, q, a, 3); return a; }
const WEITE = new Map(), _a = new Float32Array(6), _b = new Float32Array(6);
// Reichweite der Waffe genau im Aufprall und welches Ende trifft (Stab)
function aufprall(t, s, anim) { const k = t + s + anim; let w = WEITE.get(k); if (w) return w; const c = clipVon(t, s, anim), h = (c.hit ?? 0.35) * c.dur, g = TROOPS[t].s || 1; waffe(t, s, anim, h, _a); let seite = 1, v = _a[2]; if (t === 'monk') { waffe(t, s, anim, h, _b, -1); if (_b[2] > v) { v = _b[2]; seite = -1; } } w = { hit: h, seite, v: v * g < 0.42 ? 0.72 : v * g }; WEITE.set(k, w); return w; }

// ---------- Schweif der Klinge: ein Band je Fechter, das hinter der Waffe herzieht und verblasst ----------
const LANG = 34, LEBT = 0.15;
class Schweif {
  constructor(gruppe) {
    const n = LANG * 4, g = this.geo = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.f = new THREE.BufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('aF', this.f);
    const I = []; for (const o of [0, LANG * 2]) for (let i = 0; i < LANG - 1; i++) { const a = o + i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I); const m = this.mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); m.lights = false; const F = varying(attribute('aF', 'vec4')); m.colorNode = vec4(F.xyz.mul(F.w), F.w.mul(0.35)); // leuchtet und deckt ein wenig, so sieht man es auf hellem Holz und vor dunkler Mauer
    this.netz = new THREE.Mesh(g, m); this.netz.frustumCulled = false; this.netz.renderOrder = 21; this.netz.name = 'fechtboden-schweif'; gruppe.add(this.netz); this.L = [[], []]; this.leer = false; this.mal();
  }
  dazu(i, P, farbe, kraft) { const L = this.L[i]; L.push({ P, farbe, kraft, t: 0 }); if (L.length > LANG) L.shift(); }
  frame(ds) { let n = 0; for (const L of this.L) { for (const q of L) q.t += ds; while (L.length && L[0].t > LEBT) L.shift(); n += L.length; } if (n || !this.leer) this.mal(); this.leer = !n; }
  mal() {
    const p = this.p.array, f = this.f.array; for (const i of [0, 1]) { const L = this.L[i], o = i * LANG * 2; for (let k = 0; k < LANG; k++) { const q = L[min(k, L.length - 1)], a = (o + k * 2) * 3, c = (o + k * 2) * 4; if (!q || k >= L.length) { for (let j = 0; j < 6; j++) p[a + j] = q ? q.P[j % 3] : -99; f[c + 3] = f[c + 7] = 0; continue; } for (let j = 0; j < 6; j++) p[a + j] = q.P[j]; const v = max(0, 1 - q.t / LEBT), h = q.kraft * v * v * min(1, k / 3); for (let j = 0; j < 3; j++) f[c + j] = f[c + 4 + j] = q.farbe[j]; f[c + 3] = h; f[c + 7] = 0; } }
    this.p.needsUpdate = this.f.needsUpdate = true;
  }
  leeren() { this.L[0].length = this.L[1].length = 0; this.mal(); this.leer = true; }
  weg() { this.netz.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
const FARBE = [[1.5, 1.46, 1.32], [1.55, 1.12, 0.86]], GOLD = [2.2, 1.45, 0.42];

export class Duellbuehne {
  constructor(R) {
    this.R = R; this.D = null; this.lage = null; this.hoer = {}; this.haelt = false; this.traege = 1; this.stopp = 0; this.lupe = null; this.nah = 1; this.nahSoll = 1; this.zeit = 0; this.F = [R.ich, R.er]; this.v = [{}, {}]; this.wink = null; this.winken = false; this.kx = 0; this.kw = 2.6; this.ab = []; this.puste = 0;
    const P = R.platz; if (R.paar) R.zuZweit?.(false); this.pfahl = P.dinge?.pfahl || null; if (this.pfahl) this.pfahl.visible = false; this.schweif = new Schweif(P.scene); this.saat = R.er.seed; R.er.seed = 0.23; this.klang = null; // zwei Leute, zwei Gesichter
    if (R.klang?.duell) this.klang = R.klang; else import('./fechtboden-klang.js').then(m => { if (!this.fort) { this.klang = new m.FechtKlang(() => R.game.audio); this.klang.bereite(); } }, () => { });
    this.ab.push(R.on('kamera', wie => this.kamera(wie))); this.kamera(R.blick || 'seite');
  }
  farben(a, b) { const P = this.R.world.pl; this.alt ??= [P[0].color, P[1].color]; P[0].color = a; P[1].color = b; }
  weg() { if (this.fort) return; this.fort = true; for (const f of this.ab) f(); this.schweif.weg(); if (this.pfahl) this.pfahl.visible = true; this.R.er.seed = this.saat; if (this.alt) this.R.world.pl[1].color = this.alt[1]; for (const f of this.F) { f.heb = 0; f.vor = 0; } this.R.platz.rig.follow(null); if (this.klang !== this.R.klang) this.klang?.still?.(); this.D = null; if (this.R.duell === this) this.R.duell = null; }

  // ---------- Aufstellung ----------
  paar(ich, er) { this.D = null; this.lage = null; this.lupe = null; this.stopp = 0; this.nahSoll = 1; this.wink = null; this.schweif.leeren(); [ich, er].forEach((o, i) => { const f = this.F[i], neu = f.t !== o.t || f.s !== o.s || f.gr !== o.gr || !f.da; f.t = o.t; f.s = o.s; f.gr = o.gr; f.nam = o.nam || null; f.da = 1; f.heb = 0; f.x = MITTE.x + (i ? 0.92 : -0.92); f.z = MITTE.z; f.yaw = f.blick = i ? -PI / 2 : PI / 2; if (neu || f.anim !== 'guard') f.spiel('guard', i * 0.7); this.v[i] = { stoss: 0, ziel: 0 }; }); this.kwSoll = 1.84; this.kxSoll = 0; }
  start(D, { wink = false } = {}) { this.D = D; this.winken = wink; this.wink = null; this.lupe = null; this.stopp = 0; this.haelt = false; this.traege = 1; this.nahSoll = 1; this.zeit = 0; this.schweif.leeren(); this.v = [{ stoss: 0, ziel: 0 }, { stoss: 0, ziel: 0 }]; for (const f of this.F) f.da = 1; this.R.tempo = this.R.soll = 1; this.lage = D.lage; this.stelle(0); }
  halt(ja) { this.haelt = !!ja; this.R.tempo = ja ? 0 : 1; if (ja) this.klang?.still?.(); }

  // ---------- Kamera: von der Seite, geht sanft mit und haelt beide gross im freien Feld ----------
  kamera(wie) {
    const r = this.R.platz.rig, M = MITTE; this.wie = wie; if (wie === 'seite') r.follow(() => this.blick(1)); else if (wie === 'verfolgen') { r.follow(() => this.blick(0.62)); r.goto(M.x + this.kx, M.z, { y: 0.55, dist: 2.7, yaw: PI - 0.98, pitch: 0.2, fov: 36, secs: 0.8 }); } else if (wie === 'nah') { r.follow(() => ({ x: this.R.ich.x + 0.3, z: M.z, y: 0.56 })); r.goto(this.R.ich.x + 0.3, M.z, { y: 0.56, dist: 2.7, yaw: PI - 0.5, pitch: 0.1, fov: 34, secs: 0.8 }); }
  }
  blick(quer) {
    const f = this.R.frei, W = innerWidth, H = innerHeight, fov = this.R.platz.rig.t.fov * PI / 360, k = 2 * tan(fov), breit = f ? max(0.3, (W - f.l - f.r) / W) : 0.9, hoch = f ? max(0.3, (H - f.o - f.u) / H) : 0.8, lang = max(...this.F.map(q => (q.t === 'pikeman' ? 0.7 : q.t === 'banner' || q.t === 'spearman' ? 0.35 : 0)));
    return { x: MITTE.x + this.kx, z: MITTE.z, y: 0.55, dist: max((this.kw * quer + 1.45 + lang) / (k * (W / H) * breit), (1.5 + lang * 0.5) / (k * hoch), 2.45) * this.nah };
  }

  // ---------- Bild fuer Bild ----------
  zeitlupe(k, halt, aus = 0.3) { const l = this.lupe; if (l && l.t < l.halt && l.k <= k) return; this.lupe = { k: ruhig() ? max(k, 0.5) : k, halt, aus, t: 0 }; }
  frame(s, dt) {
    dt = min(dt, 0.05); const R = this.R; let v = this.traege; if (this.lupe) { const l = this.lupe; l.t += dt; v *= l.t < l.halt ? l.k : l.k + (1 - l.k) * weich(min(1, (l.t - l.halt) / l.aus)); if (l.t >= l.halt + l.aus) this.lupe = null; } if (this.haelt) v = 0; R.tempo = v; let ds = dt * v; if (this.stopp > 0) { this.stopp -= dt; ds = 0; } this.zeit += ds; const D = this.D;
    if (D) { const E = D.schritt(ds); this.lage = D.lage; this.stelle(ds, dt); for (const e of E) { this.ereignis(e); this.hoer.ereignis?.(e, this.lage); } if (!this.D) return; this.begleite(ds); this.hoer.bild?.(this.lage, dt); } else for (const f of this.F) f.zt += dt * (this.haelt ? 0 : 1);
    this.schweif.frame(ds); const w = this.lage && this.D ? this.lage.abstand : 1.84, m = this.lage && this.D ? (this.lage.ich.x + this.lage.er.x) / 2 : 0, g = 1 - exp(-dt * 3.2); this.kw += (max(1.05, w) - this.kw) * g; this.kx += (m - this.kx) * g; this.nah += (this.nahSoll - this.nah) * (1 - exp(-dt * 4)); // was der Kampf an Schritten zuckt, glaettet die Kamera
  }
  stelle(ds) {
    const L = this.lage; [L.ich, L.er].forEach((k, i) => {
      const f = this.F[i], v = this.v[i], dir = i ? -1 : 1, hieb = k.zustand === 'ausholen' || k.zustand === 'laden'; let zu = 0;
      // Ausfallschritt: die Waffe soll den anderen auch wirklich beruehren, wenn es kracht
      if (hieb) { const w = aufprall(f.t, f.s, k.anim); if (k.zustand === 'ausholen' && k.u > 0.5) { const q = kl(L.abstand - w.v - 0.13, -0.4, 0.34); if (L.abstand < w.v + 0.75) zu = q * weich((k.u - 0.5) * 2); v.stoss = zu; v.rest = zu; } } if (!hieb || zu === 0) { if (k.zustand !== 'nachschwung' || k.u > 0.22) v.stoss *= exp(-ds * 7); }
      f.x = MITTE.x + k.x + dir * v.stoss + (v.zuck > 0 ? (v.zuck = max(0, v.zuck - 0.016), sin(v.zuck * 190) * 0.014) : 0); f.z = MITTE.z; f.yaw = f.blick = k.yaw + (k.zustand === 'taumel' ? sin(this.zeit * 11) * 0.24 * (1 - k.u) : 0); if (k.zustand === 'laden' && k.laden > 0.95) f.x += (random() - 0.5) * 0.009;
      // ausser Atem: Die Deckung sinkt, die Schultern pumpen
      if (k.matt && k.zustand === 'hut') { v.keuch = (v.keuch || 0) + ds; f.anim = 'idle'; f.zt = v.keuch * 1.9; } else { v.keuch = 0; f.anim = k.anim; f.zt = k.animT; }
      if (k.zustand === 'sieg') { v.sieg = (v.sieg || 0) + ds; const e = 0.7 + clipVon(f.t, f.s, 'salute').dur; if (v.sieg > e) { f.anim = 'idle'; f.zt = v.sieg - e; } } // gegruesst, dann steht er einfach da
    });
  }
  welt(i, a, o = 0) { const f = this.F[i], g = TROOPS[f.t].s || 1, c = cos(f.yaw), s = sin(f.yaw), x = a[o], z = a[o + 2]; return [f.x + (x * c + z * s) * g, this.R.H(f.x, f.z) + a[o + 1] * g, f.z + (z * c - x * s) * g]; }
  spitze(i, anim, zt) { const f = this.F[i]; waffe(f.t, f.s, anim, zt, _a, aufprall(f.t, f.s, anim).seite); return this.welt(i, _a); }
  // Schweif, Blitz der Waffe, Atemwolken, Glanz bei voller Kampflust
  begleite(ds) {
    const L = this.lage, fx = this.R.platz.fx; [L.ich, L.er].forEach((k, i) => {
      const f = this.F[i], v = this.v[i]; if (k.zustand === 'ausholen' || k.zustand === 'nachschwung') { const w = aufprall(f.t, f.s, k.anim), von = v.anim === k.anim && k.animT >= v.zt ? v.zt : k.animT; if (k.animT > w.hit * 0.42 && von < w.hit + 0.17 && k.animT - von < 0.2) { const n = min(4, max(1, Math.ceil((k.animT - von) / 0.012))); for (let j = 1; j <= n; j++) { const z = von + (k.animT - von) * j / n, P = new Float32Array(6); waffe(f.t, f.s, k.anim, z, _a, w.seite); P.set(this.welt(i, _a, 0), 0); P.set(this.welt(i, _a, 3), 3); const e = v.P ? hypot(P[0] - v.P[0], P[1] - v.P[1], P[2] - v.P[2]) / max(0.004, (k.animT - von) / n) : 0; v.P = P; const kraft = kl((e - 1.6) / 6, 0, 1) * (z > w.hit ? max(0, 1 - (z - w.hit) / 0.17) : 1); this.schweif.dazu(i, P, v.gold ? GOLD : FARBE[i], kraft * (v.gold ? 0.95 : 0.72)); } } v.anim = k.anim; v.zt = k.animT; } else { v.anim = ''; v.P = null; }
      if (k.zustand === 'laden') { v.glut = (v.glut || 0) + ds; if (v.glut > 0.07) { v.glut = 0; const p = this.spitze(i, k.anim, k.animT), s = 0.05 + 0.13 * k.laden; fx.p(FX.T.glow, p[0], p[1], p[2], 0, 0, 0, 0.16, s * 1.5, s * 0.8, FX.C.gold, 0.35 + 0.4 * k.laden); if (k.laden > 0.97 && !v.vollda) { v.vollda = 1; this.glanz(p, 0.34, 0.3); } } } else v.vollda = 0;
      if (k.offen && (v.stern = (v.stern || 0) + ds) > 0.13) { v.stern = 0; const a = this.zeit * 9 + random(); fx.p(FX.T.glint, f.x + cos(a) * 0.2, this.R.H(f.x, f.z) + 1.02 + random() * 0.07, f.z + sin(a) * 0.2, 0, 0.12, 0, 0.42, 0.05, 0.13, FX.C.gold, 1); } // Bloesse: der naechste Treffer zaehlt doppelt
      if (k.matt && L.phase === 'kampf') { v.hauch = (v.hauch ?? 0.2) - ds; if (v.hauch <= 0) { v.hauch = 0.82; const d = i ? -1 : 1; for (let j = 0; j < 3; j++) { const q = fx.p(FX.T.haze, f.x + d * 0.13, this.R.H(f.x, f.z) + 0.83, f.z + 0.02, d * (0.35 + 0.2 * j), 0.05, 0.05, 0.7, 0.05, 0.2 + 0.05 * j, FX.C.white, 0.3); fx.F[q + FX.RISE] = 0.12; } } } else v.hauch = undefined;
      if (!i && k.lust >= 100 && L.phase === 'kampf' && k.zustand === 'hut' && (v.lust = (v.lust || 0) + ds) > 0.5) { v.lust = 0; this.glanz(this.spitze(0, 'guard', k.animT), 0.2, 0.45); }
    });
    // Lehrling: Kurz bevor man die Abwehr druecken sollte, blitzt seine Waffe
    if (this.wink) { const k = L.er; if (k.zustand === 'laden') this.wink.t = 0; else if (k.zustand !== 'ausholen') this.wink = null; else if ((this.wink.t -= ds) <= 0) { this.wink = null; this.glanz(this.spitze(1, k.anim, k.animT), 0.46, 0.26); } }
  }
  glanz(p, s, d) { const fx = this.R.platz.fx; fx.p(FX.T.glint, p[0], p[1], p[2], 0, 0, 0, d, s * 0.35, s, FX.C.gold, 1); fx.p(FX.T.glow, p[0], p[1], p[2], 0, 0, 0, d * 0.8, s * 0.5, s * 0.75, FX.C.gold, 0.5); }

  // ---------- Was geschieht, sieht und hoert man ----------
  ereignis(e) {
    const R = this.R, fx = R.platz.fx, rig = R.platz.rig, a = e.wer === 'er' ? 1 : 0, b = 1 - a, A = this.F[a], G = this.F[b], y = R.H(A.x, A.z), W = kl(e.wucht || 0, 0, 1), staub = (i, s, x = 0) => fx.burst('dust', this.F[i].x + x, y + 0.03, this.F[i].z + 0.03, { s });
    this.ton(e); switch (e.k) {
      case 'ausholen': this.v[a].gold = !!e.meister; this.v[a].hit = e.anim; if (e.meister) { this.zeitlupe(0.4, 0.34, 0.26); this.nahSoll = 0.9; const p = this.spitze(a, e.anim, 0); this.glanz(p, 0.6, 0.45); fx.burst('dust', A.x, y + 0.03, A.z, { s: 0.5 }); } else if (a && this.winken) this.wink = { t: max(0, e.zeit - 0.32) }; break;
      case 'laden': this.v[a].gold = true; break; case 'finte': this.v[a].gold = false; break;
      case 'schritt': staub(a, 0.16, e.dir * (a ? 0.12 : -0.12)); break; case 'rand': staub(a, 0.4); break;
      case 'treffer': { const p = this.kontakt(a, b), hart = HART.has(UNITS[G.t].armor), dir = [a ? 1 : -1, 0, 0]; fx.burst('blood', ...p, { dir }); if (hart) fx.burst('spark', ...p, { s: 0.45 + W * 0.7, dir }); else fx.burst('dust', p[0], p[1] - 0.05, p[2], { s: 0.22 }); if (e.doppelt || e.wuchtig || e.meister) { staub(b, 0.45); fx.p(FX.T.flash, p[0], p[1], p[2] + 0.05, 0, 0, 0, 0.12, 0.2, 0.42, FX.C.gold, 0.9); } this.v[b].zuck = 0.09 + 0.05 * W; this.stopp = max(this.stopp, 0.04 + 0.05 * W); rig.shake(0.2 + 0.32 * W); if (e.meister) this.zeitlupe(0.22, 0.4, 0.4); else if (e.doppelt) this.zeitlupe(0.4, 0.14, 0.24); break; }
      case 'abwehr': { const p = this.kontakt(b, a), dir = [a ? -1 : 1, 0, 0]; if (HOLZ.has(A.t)) { fx.burst('chips', ...p, { s: 0.5 + W * 0.6, dir }); fx.burst('spark', ...p, { s: 0.35, dir }); } else fx.burst('spark', ...p, { s: 0.6 + W * 0.5, dir }); this.v[a].zuck = 0.05; this.stopp = max(this.stopp, 0.035 + 0.03 * W); rig.shake(0.14 + 0.18 * W); break; }
      case 'versatz': { const p = this.kontakt(b, a); fx.burst('spark', ...p, { s: 1.7 }); fx.p(FX.T.flash, p[0], p[1], p[2] + 0.06, 0, 0, 0, 0.16, 0.3, 0.7, FX.C.gold, 1); this.glanz(p, 0.8, 0.4); fx.pulse?.(p[0], p[1] + 0.2, p[2] + 0.5, 7, 0.25); this.stopp = max(this.stopp, 0.075); this.zeitlupe(a ? 0.45 : 0.24, a ? 0.14 : 0.26, 0.34); rig.shake(0.3); break; }
      case 'taumel': staub(a, 0.35); break; case 'daneben': if (e.grund === 'ausgewichen') staub(b, 0.25); this.v[a].stoss *= 0.6; break;
      case 'ausser_atem': this.puste = 0; break; case 'lust_voll': if (!a) this.glanz(this.spitze(0, 'guard', 0), 0.55, 0.6); break;
      case 'ende': if (e.grund === 'tot') { this.stopp = 0.1; this.zeitlupe(0.15, 0.75, 0.7); this.nahSoll = 0.8; const v = e.sieger === 'ich' ? 1 : 0; rig.shake(0.35); const h = clipVon(this.F[v].t, this.F[v].s, 'fall'); R.spaeter((h.hit ?? 0.7) * h.dur, () => { if (this.fort) return; staub(v, 0.9); rig.shake(0.3); }); } else this.nahSoll = 1; break;
    }
    if (e.k === 'treffer' || e.k === 'daneben' || e.k === 'abwehr' || e.k === 'versatz') { const i = e.k === 'treffer' || e.k === 'daneben' ? a : b; if (this.v[i].gold && this.nahSoll < 1 && this.lage.phase !== 'ende') this.nahSoll = 1; }
  }
  // Ort des Aufpralls: dort, wo die Waffe ist, aber nie im leeren Raum zwischen beiden
  kontakt(schlaegt, steht) { const S = this.F[schlaegt], T = this.F[steht], d = sign(T.x - S.x) || 1, an = this.v[schlaegt].hit || 'hew', w = aufprall(S.t, S.s, an), p = this.spitze(schlaegt, an, w.hit), y = this.R.H(T.x, T.z), v = (T.x - S.x) * d; return [S.x + d * kl((p[0] - S.x) * d, min(0.3, v * 0.4), max(0.3, v - 0.12)), y + kl(p[1] - y, 0.3, 0.92), T.z + kl(p[2] - T.z, -0.1, 0.16)]; }
  ton(e) {
    const o = f => ({ t: f.t, s: f.s, x: f.x, z: f.z }), R = this.R, tempo = max(0.12, R.tempo); if (this.klang) { this.klang.duell(e, { ich: o(R.ich), er: o(R.er), tempo }); return; }
    const N = { los: 'glocke', treffer: 'fleisch', abwehr: 'abwehr', versatz: 'abwehr', ausholen: 'schwung' }[e.k]; if (N) R.ton(N, e.wer === 'er' ? R.er : R.ich); // bis der Klang geladen ist
  }
  atem(i) { const f = this.F[i]; this.klang?.spiel?.('atem', { x: f.x, z: f.z, tempo: max(0.3, this.R.tempo), vol: 0.9 }); }
}
