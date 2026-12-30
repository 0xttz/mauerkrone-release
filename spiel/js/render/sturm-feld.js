// Schlachtfeld: was vom Kampf bleibt (Gefallene, Schilde, Waffen, Helme, Matsch, Gerätewracks, Banner im Dreck), das Feldlager der Belagerer, die Banner der Eroberer, Jubel und Zurückweichen.
// Reine Anschauung: liest die Welt und verändert sie nie. Modelle und Stoffe: js/render/sturm-feld-modelle.js. Schnittstelle der Bausteine: js/render/sturm.js, Drehbuch: docs/BELAGERUNG.md
// Aufbau: 1. Zertretener Boden  2. Dinge und ihre Bewegung  3. Spuren  4. Belagerungen und Lager  5. Banner  6. Jubel  7. Anschluss an die Bühne
// Für andere Bausteine: feuerstellen [{ id, x, y, z, s, pl }] sind die gerade brennenden Kochfeuer des Lagers; ist der Baustein Feuer da, legt er die Flamme dazu, sonst dieser hier. Gelesen wird baustein('sturm-regie').jubel [{ x, z, pl, bis }] und .akt; fehlt die Regie, erkennt dieser Baustein selbst, wann jemand Grund zum Jubeln hat.
import { hoch } from './masse.js';
import { mastort } from '../data/turmformen.js';
import * as THREE from '../../lib/three.webgpu.js';
import { Topf, Matsch, Tuecher, KLEIN, MITTEL, GROSS, MAST, zeichenVon } from './sturm-feld-modelle.js';
import { U } from './atmos.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { ort } from '../data/preussen/karten.js';
import { takt } from '../data/preussen/kit.js';
import { PARTEIEN } from '../data/parteien.js';
import { teamHex } from '../data/teams.js';
import { TER } from '../data/terrain.js';
import { ANIM } from '../data/kinds.js';
import { NO_DECK } from '../sim/nav.js';
import { schuttAt } from '../sim/bresche.js';
import { hash2 } from '../core/rng.js';
import { clamp, lerp, smooth, TAU } from '../core/math.js';

const { sin, cos, min, max, abs, hypot, floor, sqrt, exp, atan2, PI } = Math;
// Dauer in Sekunden, Mengen in Stück. Alles hat eine Obergrenze und geht nur durch Versinken oder Ausblenden
const LIEGEN = 180, TOTE = 220, WEG_TOTE = 4, FUNDE = 400, FUND_ZEIT = 240, WEG_FUND = 10, FLECKEN = 24, FLECK_ZEIT = 300, WRACKS = 8, WRACK_ZEIT = 180, DRECKBANNER = 6, LAGER = 3, G = 9.5;
const RUHE = 20, PLANEN_ZEIT = 120, ABZUG = 6; // Lager: so lange muss ein Heer stehen, so lange liegen Planen nach einer Flucht, so schnell ist abgebaut
const X = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), S3 = new THREE.Vector3(), Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), WEISS = [1, 1, 1], W4 = [0, 0, 0, 0];
const pick = (a, h) => a[floor(h * a.length) % a.length];

// ---------- 1. Zertretener Boden ----------
// Gras, Blumen und Erde lesen denselben Pfadkanal (js/render/terrain.js). Er wird nur im Bild überschrieben: w.trail gehört der Simulation und lenkt dort Wege
class Tritt {
  constructor(terrain, w) { this.L = terrain?.land; this.w = w; this.K = new Map(); this.v = this.L?.version; this.an = true; }
  // Kreis (x, z) mit Halbmesser r auf Abnutzung v (0..255) bringen, bis zur Zeit bis; mehr = addieren bis zu diesem Wert statt anheben; nass 0..1 = dunkler Boden
  um(x, z, r, v, bis, mehr = 0, nass = 0) { const w = this.w, N = w.N; if (!this.L) return; for (let c = max(1, floor(z - r)); c <= min(N - 2, z + r); c++) for (let a = max(1, floor(x - r)); a <= min(N - 2, x + r); a++) { const d = hypot(a + 0.5 - x, c + 0.5 - z) / (r + 0.35); if (d >= 1) continue; const i = c * N + a; if (w.wk[i] || w.occ[i]) continue; let k = this.K.get(i); if (!k) this.K.set(i, k = { ziel: 0, ist: 0, bis: 0, nass: 0 }); const q = v * (1 - d * d * 0.75); k.ziel = min(235, mehr ? min(mehr, k.ziel + q) : max(k.ziel, q)); k.bis = max(k.bis, bis); k.nass = max(k.nass, nass * (1 - d * d)); } }
  schritt(t, dt) { // vier Mal je Sekunde: weich hin, weich weg
    const L = this.L; if (!L || !this.K.size) return; let neu = false; for (const [i, k] of this.K) { if (t > k.bis) k.ziel *= exp(-dt * 0.12); const o = k.ist; k.ist += clamp(k.ziel - o, -70 * dt, 95 * dt); if (k.ist < 2 && k.ziel < 2) { k.ist = 0; this.eins(i, k); this.K.delete(i); neu = true; } else if (abs(k.ist - o) > 0.4) { this.eins(i, k); neu = true; } } if (neu) L.wTex.needsUpdate = true;
  }
  eins(i, k) { const L = this.L, w = this.w, q = (((i / w.N) | 0) + L.M) * L.E + i % w.N + L.M; L.wQ[q * 4] = max(w.trail[i], L.road ? L.road[q] : 0, this.an ? k.ist : 0); L.wQ[q * 4 + 3] = max((L.shade?.[q] || 0) * 255, this.an ? k.ist * k.nass : 0); }
  nach() { const L = this.L; if (!L || L.version === this.v) return; this.v = L.version; if (!this.K.size) return; for (const [i, k] of this.K) this.eins(i, k); L.wTex.needsUpdate = true; } // das Gelände hat Kacheln neu geschrieben
  zeig(an) { this.an = an; this.v = -1; this.nach(); }
}

// ---------- Was wer verliert ----------
const SCHILD = { maceman: ['rund', 'viertel'], spearman: ['tropfen'], swordsman: ['dreieck'], knight: ['dreieck'], lightcav: ['rund'], xbowman: ['tartsche'], pavisier: ['tartsche'], pikeman: ['rund', 'tropfen'], javelin: ['rund'], banner: ['tropfen'], lord: ['dreieck'] }, SCHILD_ = ['rund', 'viertel', 'tropfen'];
const WAFFE = { archer: ['bogen', 'bogen', 'koecher'], ranger: ['bogen'], poacher: ['bogen'], xbowman: ['armbrust', 'schaft'], pavisier: ['armbrust', 'schaft'], spearman: ['speer', 'schaft'], pikeman: ['schaft', 'speer'], halberdier: ['axt', 'schaft'], maceman: ['kolben', 'schaft'], swordsman: ['schwert'], knight: ['schwert', 'schaft'], lightcav: ['speer', 'koecher'], lord: ['schwert'], axeman: ['axt'], sapper: ['axt'], engineer: ['axt', 'schaft'], militia: ['gabel', 'schaft'], javelin: ['speer', 'speer', 'koecher'] }, WAFFE_ = ['schaft', 'speer'];
const HELM = { spearman: 'spitzhelm', maceman: 'spitzhelm', banner: 'spitzhelm', climber: 'spitzhelm', lightcav: 'spitzhelm', swordsman: 'topfhelm', knight: 'topfhelm' };
const LANG = new Set(['speer', 'schaft', 'gabel']);
// Wrack je Gerät: Balken und Räder, wie sie auseinanderfallen: [Modell, seitlich, längs, Drehung, Fallhöhe]
const WRACK = {
  wurf: [['balkenA', -0.5, 0.1, 1.5, 0.7], ['balkenA', 0.52, -0.15, 1.72, 0.7], ['balkenC', 0.05, 0.55, 0.2, 1.1], ['balkenB', -0.15, -0.6, -0.5, 0.9], ['arm', 0.1, 0.05, 0.9, 2.0], ['balkenB', 0.85, 0.75, 2.4, 1.4], ['rad', -0.95, 0.55, 0.3, 0.4], ['rad', 0.98, -0.62, 1.2, 0.4]],
  dach: [['tafel', -0.55, 0.15, 1.5, 1.2], ['tafel', 0.62, -0.2, 1.75, 1.3], ['balkenA', 0.0, 0.35, 1.45, 0.8], ['balkenC', 0.15, -0.65, 0.3, 1.0], ['balkenB', -0.75, -0.7, 0.7, 0.9], ['balkenB', 0.7, 0.85, 2.0, 1.1], ['rad', -0.98, 0.75, 0.5, 0.35]],
  turm: [['balkenA', -0.6, 0.2, 1.5, 2.4], ['balkenA', 0.6, 0.1, 1.68, 2.6], ['balkenC', 0.0, 0.8, 0.12, 2.0], ['balkenC', 0.1, -0.7, 2.9, 1.6], ['tafel', -0.25, 0.1, 0.4, 3.0], ['balkenB', 0.9, 0.95, 0.9, 1.8], ['rad', -1.05, -0.8, 0.2, 0.4], ['rad', 1.1, -0.5, 1.4, 0.4]],
};
const BAUART = { ram: 'dach', mantlet: 'dach', belfry: 'turm' };
const mensch = k => { const d = UNITS[k]; return d ? !d.engine && !d.beast : false; };
const taste = (x, z, a, b) => hypot(x - a, z - b);

export class Modul {
  constructor(c) {
    this.c = c; const w = this.w = c.world, st = this.st = c.stage; this.H = c.heightAt; this.t = 0; this.T = w.t; this.ts = st.time; this.takt = { v: 0, e: 0 }; st.liegen = LIEGEN; st.maxTote = TOTE;
    this.klein = new Topf(c.root, 'funde', KLEIN, FUNDE, {}); this.mittel = new Topf(c.root, 'geraet', MITTEL, 170, { schatten: true }); this.gross = new Topf(c.root, 'lager', GROSS, 48, { tuch: true, schatten: true }); for (const p of [this.klein, this.mittel, this.gross]) p.warm = 3;
    this.matsch = new Matsch(c.root, c.heightAt); this.tuch = new Tuecher(c.root); this.tritt = new Tritt(st.terrain, w);
    this.rege = new Set(); this.faellig = []; this.tode = []; this.flecke = []; this.wracks = []; this.dreckbanner = []; this.geraet = new Map(); this.glut = []; this.lauf = new Int32Array(w.N * w.N).fill(-1e6); this.bel = new Map(); this.lager = []; this.feuerstellen = []; this.asche = []; this.masten = new Map(); this.kap = new Map(); this.breschen = []; this.jub = new Map(); this.gejubelt = new Set(); this.jubelOrte = []; this.lebt = w.pl.map(p => p.alive); this.herr = new Map(); this.leute = [];
    if (w.mission?.id === 'mb9') this.chapterCamps();
    st.figs?.warm?.(['cook', 'peasant'], st.figs.rest);
    // Mitlesen statt nur zuhören: Wird vorgespult (Prüfstand), verwirft die Welt ihre Ereignisse, ehe die Bühne sie sieht. Gefallene und gestürzte Mauern zählen trotzdem
    this.post = []; this.gesehen = new WeakSet(); this.erfasst = new WeakSet(); const emit = w.emit; this.horch = (k, o) => { if (k === 'die' || k === 'mauerfall' || k === 'baufall') { if (o.u) this.erfasst.add(o.u); this.post.push({ k, o, T: w.t }); } return emit.call(w, k, o); }; w.emit = this.horch;
    this.ab = c.game?.on?.('fallen', e => this.gefallen(e.pl, e.by)); // kommt nur beim Spiel an, nicht bei der Bühne
    if (w._sn) for (let i = 0; i < w.schutt.length; i++) if (w.schuttK[i] & 4 && w.schutt[i] > 30 && !w.wk[i]) { const x = i % w.N, z = (i / w.N) | 0; let pl = -1; for (let b = -3; b < 4 && pl < 0; b++) for (let a = -3; a < 4; a++) { const j = i + b * w.N + a; if (w.wown[j] >= 0) { pl = w.wown[j]; break; } } if (pl >= 0) this.bresche(x + 0.5, z + 0.5, pl, -1); } // Breschen aus der Zeit vor dem Laden
  }
  farbe(pl) { return this.c.team(pl); }
  regie() { return this.c.sturm?.baustein?.('sturm-regie') || null; }

  // ---------- 2. Dinge und ihre Bewegung ----------
  // Untergrund an (x, z) für etwas, das bei y liegt: Wehrgang, sonst Boden samt Schutt
  grund(x, z, y) { const w = this.w; if (w.inside(x, z, 1)) { let d = w.nav.deck[w.idx(x, z)]; if (!(d > NO_DECK)) { const k = this.st.walls?.kachelBei?.(x, z, W4) ?? -1; if (k >= 0) d = w.nav.deck[k]; } if (d > NO_DECK && y > d - 1.1) return d; } return this.H(x, z); }
  neig(x, z, y, out) { const H = this.H, e = 0.3; if (abs(H(x, z) - y) > 0.25) return out.set(0, 1, 0); out.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize(); if (out.y < 0.72) out.set(out.x * 0.7, 0.8, out.z * 0.7).normalize(); return out; }
  // Ding anlegen. o: { art, x, z, y?, yaw, kipp (um die Längsachse z), roll (um x), team, dauer, tief (eingesunken), dreck, s }
  ding(topf, o) {
    if (topf.voll) return null; const y = o.y ?? this.grund(o.x, o.z, o.hoehe ?? -99), Q = new THREE.Quaternion().setFromUnitVectors(Y, o.gerade ? Y : this.neig(o.x, o.z, y, X)); Q.multiply(Qa.setFromAxisAngle(Y, o.yaw || 0)); if (o.kipp) Q.multiply(Qa.setFromAxisAngle(X.set(0, 0, 1), o.kipp)); if (o.roll) Q.multiply(Qa.setFromAxisAngle(X.set(1, 0, 0), o.roll));
    const q = { topf, art: o.art, team: o.team || WEISS, z: o.zufall ?? hash2(o.x * 91 | 0, o.z * 83 | 0, 7), k: o.k ?? 1, dreck: o.dreck ?? 0.5, licht: o.licht || 0, x: o.x, y: y - (o.tief || 0), zz: o.z, Q, s: o.s ?? 1, bis: o.dauer ? this.t + o.dauer : 1e9, sinkt: 0, b: null, M: new THREE.Matrix4() }; this.stelle(q); if (!topf.neu(q)) return null; if (o.dauer) this.faellig.push(q); return q;
  }
  stelle(q, dx = 0, dy = 0, dz = 0, Q = q.Q, s = q.s) { q.M.compose(X.set(q.x + dx, q.y + dy, q.zz + dz), Q, S3.set(s, s, s)); }
  weg(q) { if (q.i < 0) return; q.topf.weg(q); this.rege.delete(q); q.tot = 1; }
  // Fallen lassen: ab Zeit t0 aus Höhe h mit echter Schwere, dabei drehend, einmal knapp nachsetzen; art 'schild' trudelt aus wie eine Münze, rolle = Strecke, die es am Ende ausrollt
  fall(q, o) { const h = max(0.02, o.h ?? 0.55); q.b = { t0: this.t + (o.nach || 0), h, tf: sqrt(2 * h / G), dreh: o.dreh ?? 1.6, a: o.achse ?? hash2(q.i, q.x * 7 | 0, 5) * TAU, wx: o.wx || 0, wz: o.wz || 0, art: o.art || '', rolle: o.rolle || 0, staub: o.staub, steht: o.steht }; this.rege.add(q); this.bewege(q); }
  bewege(q) { // false = fertig
    const b = q.b, t = this.t - b.t0; if (b.zelt) return this.bewegeZelt(q, b, t); if (q.sinkt) { const f = (this.t - q.sinkt) / q.dauer; if (f >= 1) { this.weg(q); return false; } this.stelle(q, 0, -q.tiefe * f * f * (3 - 2 * f)); q.topf.melde(q); return true; }
    if (t < 0 && !b.steht) { this.stelle(q, 0, 0, 0, q.Q, 0.0001); q.topf.melde(q); return true; } const f = max(0, t / b.tf); // noch nicht dran: unsichtbar, oder es steht schon da und fällt gleich
    if (f < 1) { Qa.setFromAxisAngle(X.set(cos(b.a), 0, sin(b.a)), b.dreh * (1 - f)); this.stelle(q, b.wx * (f - 1) - (b.rolle ? cos(b.a) * b.rolle : 0), b.h * (1 - f * f), b.wz * (f - 1) - (b.rolle ? sin(b.a) * b.rolle : 0), Qb.copy(Qa).multiply(q.Q)); q.topf.melde(q); return true; }
    if (b.staub) { this.st.fx?.burst('dust', q.x, q.y, q.zz, { s: b.staub }); b.staub = 0; } const n = t - b.tf, hop = min(0.13, b.h * 0.11), u = n / 0.2; let dy = u < 1 ? hop * 4 * u * (1 - u) : 0, ende = 0.22;
    if (b.art === 'schild') { ende = 0.85; const w = 0.32 * exp(-n * 5.2), p = n * 21 + b.a; Qa.setFromAxisAngle(X.set(cos(p), 0, sin(p)), w); dy += w * 0.2; Qb.copy(Qa).multiply(q.Q); if (n < ende) { this.stelle(q, 0, dy, 0, Qb); q.topf.melde(q); return true; } }
    else if (b.rolle) { ende = 0.9; const v = 1 - (1 - min(1, n / ende)) ** 2.4, r = (v - 1) * b.rolle, c = cos(b.a), s = sin(b.a), x = q.x + c * r, z = q.zz + s * r; if (n < ende) { Qa.setFromAxisAngle(X.set(s, 0, -c), -r / 0.13); this.stelle(q, c * r, this.grund(x, z, q.y) - this.grund(q.x, q.zz, q.y) + dy, s * r, Qb.copy(Qa).multiply(q.Q)); q.topf.melde(q); return true; } }
    else if (n < ende) { this.stelle(q, 0, dy); q.topf.melde(q); return true; } this.stelle(q); q.topf.melde(q); return false;
  }
  bewegeZelt(q, b, t) { // auf: 0 → 1 in 0,8 s, ab: zurück, dann weg
    const f = t / b.dauer; if (f < 0) return true; if (b.zelt > 0) { q.k = min(1, f); q.topf.melde(q); if (f < 1) return true; return false; } q.k = max(0.004, 1 - f); if (f >= 1) { this.weg(q); return false; } q.topf.melde(q); return true;
  }
  versinke(q, dauer = WEG_FUND, tiefe) { if (q.tot || q.sinkt) return; q.sinkt = this.t; q.dauer = dauer; q.tiefe = tiefe ?? (q.topf === this.klein ? 0.62 : 1.0); q.b ||= { t0: 0 }; q.b.zelt = 0; this.rege.add(q); }
  // Fallen die Mauer, der Turm oder das Tor unter etwas weg, fällt es mit
  absturz(x0, z0, x1, z1) {
    const in_ = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1; for (const p of [this.klein, this.mittel]) for (const q of p.L) if (in_(q.x, q.zz) && !q.sinkt) { const g = this.H(q.x, q.zz), h = q.y - g; if (h > 0.4) { q.y = g + 0.02; this.fall(q, { h, dreh: 2.6, nach: 0.1 * hash2(q.i, 3, 9) }); } else if (h < -0.5) { q.zu = 1; this.weg(q); } } // tief unter dem Schutt: verschüttet
    for (const d of this.st.dead) if (in_(d.x, d.z)) d.stuetze = null;
  }

  // ---------- 3. Spuren ----------
  tod(u, alter) {
    const w = this.w, mil = mensch(u.kind) && !!UNITS[u.kind], h = i => hash2(u.id, i, 811), nass = this.H(u.x, u.z) < -0.3 && !u.up; this.tode.push({ x: u.x, z: u.z, pl: u.pl, t: this.t - alter, up: u.up }); if (this.tode.length > 700) this.tode.shift(); if (nass || !mil) return;
    if (!u.up) this.tritt.um(u.x, u.z, 1.3, 46, this.t + FLECK_ZEIT - alter, 150, 0.3); if (alter > FUND_ZEIT - WEG_FUND) return;
    const team = this.farbe(u.pl), R = u.dir ? atan2(u.dir[1], u.dir[0]) : h(1) * TAU, wurf = (i, r0, r1) => { const a = R + (h(i) - 0.5) * 2.6, r = lerp(r0, r1, h(i + 1)); return this.wohin(u, cos(a) * r, sin(a) * r); }, frisch = alter < 1.5, los = (q, o) => { if (!q) return; if (frisch) this.fall(q, o); };
    if (h(2) < 0.6) { // Schild: flach, selten auf dem Gesicht, oder er steckt auf dem Rand
      const p = wurf(20, 0.35, 0.95), rand = h(3) < 0.26, art = pick(SCHILD[u.kind] || SCHILD_, h(4)), q = this.fund({ art, ...p, yaw: h(5) * TAU, kipp: rand ? 0.95 + h(6) * 0.45 : (h(6) - 0.5) * 0.16, roll: rand ? 0 : (h(7) < 0.2 ? PI : 0) + (h(8) - 0.5) * 0.14, tief: rand ? -0.1 : h(7) < 0.2 ? -0.055 : 0.004, team, dreck: 0.25 + 0.55 * h(9), dauer: FUND_ZEIT - alter, s: 0.96 + 0.12 * h(10) }); los(q, { h: 0.6 + (p.sturz || 0), nach: 0.22 + 0.2 * h(11), dreh: 2.4, wx: p.x - u.x, wz: p.z - u.z, art: rand ? '' : 'schild' });
    }
    if (h(12) < 0.4) { const p = wurf(24, 0.3, 0.85), art = pick(WAFFE[u.kind] || WAFFE_, h(13)), steckt = LANG.has(art) && h(14) < 0.24, q = this.fund({ art, ...p, yaw: h(15) * TAU, kipp: steckt ? -(0.85 + 0.35 * h(16)) : (h(16) - 0.5) * 0.05, tief: steckt ? -0.52 : 0, team, dreck: 0.2 + 0.4 * h(17), dauer: FUND_ZEIT - alter }); los(q, { h: 0.65 + (p.sturz || 0), nach: 0.15 + 0.2 * h(18), dreh: steckt ? 0.6 : 1.8, wx: p.x - u.x, wz: p.z - u.z }); }
    if (h(19) < 0.15) { const p = wurf(28, 0.55, 1.05), a = atan2(p.z - u.z, p.x - u.x), q = this.fund({ art: HELM[u.kind] || 'eisenhut', ...p, yaw: h(30) * TAU, kipp: (h(31) < 0.5 ? 1 : -1) * (1.1 + 0.5 * h(32)), tief: -0.045, team, dreck: 0.3 * h(33), dauer: FUND_ZEIT - alter }); los(q, { h: 0.8 + (p.sturz || 0), nach: 0.3, dreh: 3, achse: a, rolle: 0.5 }); }
    if (!u.up) { this.morast(u, alter); this.fahne(u); }
  }
  // Landeplatz eines weggeschleuderten Stücks: nicht in Mauern und Häuser; vom Wehrgang darf es hinunterfallen
  wohin(u, dx, dz) { const w = this.w; for (const k of [1, 0.5, 0]) { const x = u.x + dx * k, z = u.z + dz * k; if (!w.inside(x, z, 2)) continue; const i = w.idx(x, z), D = w.nav.deck[i], oben = u.up && u.y > this.H(u.x, u.z) + 0.8; if (oben) { if (D > NO_DECK && abs(D - u.y) < 1) { const q = this.vomRand(x, z, D); return this.st.walls?.aufMauer?.(q.x, q.z, W4) ? { x: W4[0], z: W4[1], y: D } : { ...q, y: D }; } /* auf der gezeichneten Krone (mauer-wuchs.js) */ if (!w.nav.solid[i] && !w.occ[i]) { const g = this.H(x, z); return { x, z, y: g, sturz: u.y - g }; } } else if (!w.nav.solid[i] || !k) return { x, z, y: this.H(x, z) }; } return { x: u.x, z: u.z, y: u.y }; }
  // Auf dem Wehrgang Abstand zur Kante halten, sonst ragt ein Schild außen aus der Brüstung
  vomRand(x, z, y) { const w = this.w, a = floor(x), b = floor(z), eben = (i, j) => w.inside(i, j) && abs(w.nav.deck[j * w.N + i] - y) < 0.5, r = 0.36; if (!eben(a - 1, b)) x = max(x, a + r); if (!eben(a + 1, b)) x = min(x, a + 1 - r); if (!eben(a, b - 1)) z = max(z, b + r); if (!eben(a, b + 1)) z = min(z, b + 1 - r); return { x, z }; }
  fund(o) { this.platz(); return this.ding(this.klein, o); }
  platz() { const p = this.klein; if (p.L.length < FUNDE - 70) return; let n = 0; for (const q of p.L) if (q.sinkt) n++; if (n > 60) return; let a = null; for (const q of p.L) if (!q.sinkt && !q.b && (!a || q.bis < a.bis)) a = q; if (a) { this.versinke(a); if (p.L.length > FUNDE - 30) this.platz2(); } } // wird es eng, geht das Älteste zuerst, und zwar rechtzeitig: es soll versinken, nicht verschwinden
  platz2() { const L = this.klein.L.filter(q => !q.sinkt && !q.b).sort((a, b) => a.bis - b.bis); for (const q of L.slice(0, 6)) this.versinke(q); }
  morast(u, alter) { // ab vier Toten im Umkreis 4 binnen 30 s wird aus der Wiese Matsch
    const t = this.t - alter; let n = 0, x = 0, z = 0; for (let i = this.tode.length - 1; i >= 0; i--) { const d = this.tode[i]; if (abs(t - d.t) > 30 || d.up) continue; if (taste(d.x, d.z, u.x, u.z) < 4) { n++; x += d.x; z += d.z; } } if (n < 4) return; x /= n; z /= n; let f = null; for (const q of this.flecke) if (!q.geht && taste(q.x, q.z, u.x, u.z) < q.r + 1.1) { f = q; break; }
    if (f) { const r = min(2.5, f.r + 0.16); f.bis = t + FLECK_ZEIT; f.ziel = min(1, f.ziel + 0.08); if (r > f.r + 0.01) { f.r = r; f.x += (x - f.x) * 0.12; f.z += (z - f.z) * 0.12; this.matsch.lege(f); this.matsch.neu = true; } this.tritt.um(f.x, f.z, f.r * 1.15, 205, f.bis, 0, 0.75); return; }
    if (this.flecke.length >= FLECKEN) { const a = this.flecke.filter(q => !q.geht).sort((a, b) => a.bis - b.bis)[0]; if (a) a.geht = 1; return; } f = { x, z, r: 1.5 + 0.35 * hash2(u.id, 41, 3), s: hash2(u.id, 43, 3), a: 0.003, ziel: 0.85, bis: t + FLECK_ZEIT }; if (alter > 5) f.a = f.ziel; if (this.matsch.lege(f)) { this.flecke.push(f); this.matsch.neu = true; this.tritt.um(x, z, f.r * 1.15, 200, f.bis, 0, 0.75); }
  }
  fahne(u) { // je 25 Tote einer Seite im Umkreis 10 liegt eines ihrer Banner im Dreck
    if (this.dreckbanner.length >= DRECKBANNER || u.pl < 0) return; let n = 0, m = 0; for (const d of this.tode) if (d.pl === u.pl && this.t - d.t < FUND_ZEIT && taste(d.x, d.z, u.x, u.z) < 10) n++; for (const q of this.dreckbanner) if (q.pl === u.pl && taste(q.x, q.zz, u.x, u.z) < 12) m++; if (n < 25 * (m + 1)) return; this.legeBanner(u.pl, u.x, u.z, hash2(u.id, 51, 3), 1);
  }
  legeBanner(pl, x, z, r, fall) { const q = this.ding(this.mittel, { art: 'banner', x, z, yaw: r * TAU, team: this.farbe(pl), dreck: 0.85, dauer: FUND_ZEIT, tief: 0.01 }); if (!q) return null; q.pl = pl; this.dreckbanner.push(q); if (fall) this.fall(q, { h: 1.1, dreh: 0.9, staub: 0.7 }); this.tritt.um(x, z, 1.3, 90, this.t + FUND_ZEIT, 150); return q; }
  // Gerätewrack: Das Gerät fällt in seine Balken auseinander
  wrack(e, brennt) {
    const f = this.c.sturm?.baustein?.('sturm-feuer'); if (f && (e.kind === 'firecart' || f.Ru.some(r => r.id === e.id))) return; const W = WRACK[BAUART[e.kind] || 'wurf'], team = this.farbe(e.pl), c = cos(e.yaw), s = sin(e.yaw), D = [], gr = e.kind === 'mantlet' ? 0.62 : e.kind === 'trebuchet' || e.kind === 'belfry' ? 1.25 : 1, viele = e.kind === 'mantlet' ? 4 : 8;
    W.slice(0, viele).forEach(([art, a, b, y, h], i) => { const r = hash2(e.id, i, 61), x = e.x + (a * c + b * s) * gr + (r - 0.5) * 0.3, z = e.z + (b * c - a * s) * gr + (hash2(e.id, i, 62) - 0.5) * 0.3; if (!this.w.inside(x, z, 2)) return; const ton = 0.72 + 0.4 * hash2(e.id, i, 63), holz = brennt ? [0.2, 0.17, 0.16] : [ton, ton, ton], auf = i > 1 && i < 6 ? 0.06 + 0.1 * (i % 3) : 0, q = this.ding(this.mittel, { art, x, z, yaw: e.yaw + y + (r - 0.5) * 0.5, kipp: art === 'rad' ? (i % 2 ? 0.42 : 0.05) : (hash2(e.id, i, 64) - 0.5) * 0.3, team: art === 'tafel' ? (brennt ? holz : team) : holz, dreck: 0.35, dauer: WRACK_ZEIT, tief: art === 'rad' && i % 2 ? -0.1 : -auf, s: 0.92 + 0.2 * r }); if (q) { D.push(q); this.fall(q, { h: h * gr, steht: 1, nach: 0.02 + 0.05 * i, dreh: art === 'rad' ? 1.3 : 1.5, staub: i % 3 ? 0 : 0.8, art: art === 'rad' ? 'schild' : '' }); } });
    this.tritt.um(e.x, e.z, 1.9, 120, this.t + WRACK_ZEIT); this.wracks.push(D); if (this.wracks.length > WRACKS) for (const q of this.wracks.shift()) this.versinke(q, 6);
  }
  // Gefallene: am Ende versinken, bei Gedränge die Ältesten früher; wer in der Luft liegt (Mauer weg, Sprosse gebrochen), fällt zu Boden
  gefallene(dt, ds) {
    const D = this.st.dead, jetzt = this.st.time, L = this.st.liegen; void ds; if (!dt) return; // Pause: niemand altert, die Uhr der Toten stellt die Bühne (js/stage.js)
    let n = 0; const drang = D.length - (TOTE - 26); for (let i = 0; i < D.length; i++) {
      const d = D[i]; let a = jetzt - d.t; if (n < drang && a < L - WEG_TOTE && a > 6) { d.t = jetzt - (L - WEG_TOTE); a = L - WEG_TOTE; } if (a > L - WEG_TOTE) n++;
      // Stage owns vertical motion on the grid, including when siege modules are disabled.
      if (d.up) {
        if (d.dreh === undefined && !this.st.figs?.lagen?.has(d.id)) this.aufGang(d);
        d.sink = 0.42 * clamp((a - L + WEG_TOTE) / WEG_TOTE, 0, 1) ** 2;
        continue;
      }
      if (d.yF !== undefined && (d.y !== d.yF || d.x !== d.xF || d.z !== d.zF)) { d.stuetze = null; d.faellt = d.fv = 0; } // ein anderer Baustein hat ihn bewegt (Sturz von der Leiter): neu aufsetzen
      if (d.stuetze == null) { d.stuetze = this.grund(d.x, d.z, d.y); d.boden = d.y; if (d.dreh === undefined) this.aufGang(d); if (d.y > d.stuetze + 0.25) { d.fv = d.fv || 0; d.faellt = 1; } else if (d.y < d.stuetze - 0.1) d.boden = d.y; else d.boden = d.stuetze; }
      if (d.faellt) { d.fv += G * dt; d.boden -= d.fv * dt; if (d.boden <= d.stuetze) { d.boden = d.stuetze; d.faellt = 0; d.fv = 0; this.st.fx?.burst('dust', d.x, d.boden, d.z, { s: 0.6 }); } } if (d.dreh) { const k = clamp(dt * 3.2, 0, abs(d.dreh)) * Math.sign(d.dreh); d.yaw += k; d.dreh = abs(d.dreh - k) < 1e-3 ? 0 : d.dreh - k; } if (d.sx || d.sz) { const k = min(1, dt * 4); d.x += d.sx * k; d.z += d.sz * k; d.sx *= 1 - k; d.sz *= 1 - k; if (abs(d.sx) + abs(d.sz) < 0.004) d.sx = d.sz = 0; } const f = clamp((a - L + WEG_TOTE) / WEG_TOTE, 0, 1); d.y = d.yF = d.boden - 0.42 * f * f; d.xF = d.x; d.zF = d.z;
    }
  }
  // Auf dem Wehrgang fällt man längs und zur Mitte hin, statt über die Kante zu ragen. Der Körper liegt vor oder hinter den Füßen, je nach Fallart
  aufGang(d) {
    const w = this.w, D = w.nav.deck; d.dreh = d.sx = d.sz = 0; if (!w.inside(d.x, d.z, 1) || abs(D[w.idx(d.x, d.z)] - d.y) > 0.5) return; const s = d.seed > 0.5 ? 1 : -1, ok = a => { for (const r of [0.45, 0.85]) { const x = d.x + sin(a) * r * s, z = d.z + cos(a) * r * s; if (!w.inside(x, z, 1) || abs(D[w.idx(x, z)] - d.y) > 0.5) return false; } return true; }, frei = () => { if (ok(d.yaw)) return 0; for (let i = 1; i < 13; i++) for (const q of [i, -i]) if (ok(d.yaw + q * 0.262)) return q * 0.262; return 0; };
    d.dreh = frei(); if (!w.wk[w.idx(d.x, d.z)]) return; const a = d.yaw + d.dreh, px = cos(a), pz = -sin(a), o = (d.x - floor(d.x) - 0.5) * px + (d.z - floor(d.z) - 0.5) * pz, k = clamp(o, -0.08, 0.08) - o; d.sx = k * px; d.sz = k * pz;
  }
  spurenTakt() { // vier Mal je Sekunde
    const t = this.t; for (let i = this.faellig.length - 1; i >= 0; i--) { const q = this.faellig[i]; if (q.tot) { this.faellig[i] = this.faellig[this.faellig.length - 1]; this.faellig.pop(); } else if (t > q.bis - WEG_FUND) this.versinke(q); } this.dreckbanner = this.dreckbanner.filter(q => !q.tot);
    for (let i = this.flecke.length - 1; i >= 0; i--) { const f = this.flecke[i]; if (t > f.bis - 20) f.geht = 1; const z = f.geht ? 0 : f.ziel, o = f.a; f.a += clamp(z - f.a, -0.25 * 0.05, 0.25 * 0.22); if (f.geht && f.a < 0.004) { this.matsch.weg(f); this.flecke.splice(i, 1); this.matsch.neu = true; } else if (abs(f.a - o) > 0.001) this.matsch.staerke(f, f.a); }
    // Belagerungsgerät im Auge behalten: Ist eines weg, liegt da ein Wrack
    const w = this.w; for (const u of w.units) if (u.mil && UNITS[u.u]?.engine && u.hp > 0) { let e = this.geraet.get(u.id); if (!e) this.geraet.set(u.id, e = { id: u.id, kind: u.kind, pl: u.pl }); e.x = u.x; e.z = u.z; e.yaw = u.yaw; e.T = w.t; } for (const [id, e] of this.geraet) if (!w.unit(id)) { this.geraet.delete(id); if (w.t - e.T < 40) this.wrack(e, this.brannte(e)); } this.glut = this.glut.filter(g => t - g.t < 1.5);
  }
  brannte(e) { return e.kind === 'firecart' || this.w.fires.some(f => taste(f.x, f.z, e.x, e.z) < 1.7) || this.glut.some(g => taste(g.x, g.z, e.x, e.z) < 2.4); }

  // ---------- 4. Belagerungen und Lager ----------
  schritte() { const w = this.w, T = w.t, N = w.N, L = this.lauf; for (const u of w.units) if (!u.up && u.hp > 0 && u.u !== 'wild' && u.x > 0 && u.z > 0 && u.x < N && u.z < N) { L[(u.z | 0) * N + (u.x | 0)] = T; if (u.mil && UNITS[u.u]?.engine) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) L[((u.z + b) | 0) * N + ((u.x + a) | 0)] = T; } }
  // The siege is already under way at the start of chapter 9. Rebuild the scene from the chapter clock on load.
  chapterCamps() {
    const end = takt('19.9.', 12), fire = takt('19.9.', 6);
    const camps = [
      { id: 901, at: ort(22, 107), facing: [0, -1], count: 10, leave: end, burn: fire },
      { id: 902, at: ort(68, -56), facing: [-1, 0], count: 8, leave: takt('11.9.', 8), color: new THREE.Color(teamHex(PARTEIEN.litauen.farbe)).toArray() },
      { id: 903, at: ort(-5, 65), facing: [0, -1], count: 6, leave: fire, color: WEISS },
    ];
    for (const { id, at: [x, z], facing, count, leave, burn, color } of camps) {
      if (this.w.t >= leave) continue;
      const layout = this.plan({ k: id }, x, z, facing, count);
      let result = layout.next();
      while (!result.done) result = layout.next();
      if (!result.value) continue;
      const camp = { id, x, z, a: 1, st: 'steht', teile: [], offen: [], leave, burn, color };
      this.lager.push(camp);
      for (const part of result.value.L) {
        if (color && part.art === 'standarte') continue; // Only the king flies the Polish banner.
        this.baue(camp, part, true);
      }
    }
  }
  belagerungen() { // einmal je Sekunde: Wer steht vor wessen Burg?
    const w = this.w, t = this.t, me = this.c.me, akt = this.regie()?.akt?.n; for (const S of this.bel.values()) { S.n = S.x = S.z = S.ger = 0; S.front = 1e9; }
    for (const v of w.pl) { if (!v.alive || !w.bld(v.keep)) continue; for (const u of w.units) { if (!u.mil || u.hp <= 0 || u.pl < 0 || !w.foe(u.pl, v.id)) continue; const d = hypot(u.x - v.sx, u.z - v.sz); if (d > 64) continue; const k = u.pl * 32 + v.id; let S = this.bel.get(k); if (!S) this.bel.set(k, S = { k, a: u.pl, v: v.id, n: 0, x: 0, z: 0, ger: 0, front: 1e9, max: 0, seit: null, zuletzt: 0, lager: null, warte: 0, heiss: -99 }); S.n++; S.x += u.x; S.z += u.z; if (d < S.front) S.front = d; if (UNITS[u.u].engine) S.ger++; } }
    for (const S of this.bel.values()) {
      const ich = S.v === me || S.a === me, steht = (S.n >= 8 || (S.n > 4 && S.ger)) && (S.front < 46 || (ich && akt >= 2)); if (steht) { S.seit ??= t; S.zuletzt = t; S.max = max(S.max, S.n); this.verteidiger(S.v, true); }
      if (S.max > 7 && t - S.heiss < 90 && S.n < S.max * 0.3 && w.pl[S.v].alive) { S.heiss = -99; if (S.ort) this.jubelt(S.ort[0], S.ort[1], S.v, 1); } // Sturm abgewehrt
      if (S.lager && !this.lager.includes(S.lager)) { S.lager = null; S.warte = t + 45; } // überrannt: so schnell schlägt da niemand wieder auf
      if (w.mission?.id !== 'mb9' && S.seit !== null && !S.lager && !S.suche && t - S.seit >= RUHE && t > S.warte && this.lager.length < LAGER && S.n > 4) S.suche = this.suche(S);
      if (S.seit !== null && t - S.zuletzt > 8) { const da = w.units.reduce((n, u) => n + (u.pl === S.a && u.mil && u.hp > 0 ? 1 : 0), 0); if (S.lager) this.raeume(S.lager, da < S.max * 0.45 ? 'flucht' : 'ab'); S.lager = null; S.seit = null; S.suche = null; S.max = 0; this.verteidiger(S.v, false); }
    }
    for (const L of this.lager) this.wacht(L); this.lager = this.lager.filter(L => L.teile.length || L.offen.length);
  }
  // Platz frei? Kein Gebäude, keine Mauer, kein Baum, kein Wasser, kein Schutt, nicht steil, kein Weg, und in den letzten 20 s ist dort niemand gelaufen
  frei(x, z, r) {
    const w = this.w, N = w.N, T = w.t; if (x < r + 4 || z < r + 4 || x > N - r - 4 || z > N - r - 4) return false; 
    for (let c = floor(z - r); c <= z + r; c++) for (let a = floor(x - r); a <= x + r; a++) { const dx = max(a - x, 0, x - a - 1), dz = max(c - z, 0, z - c - 1); if (dx * dx + dz * dz > r * r) continue; const i = c * N + a, k = w.map.ter[i]; if (w.occ[i] || w.wk[i] || w.moat[i] || w.pitch[i] || w.schutt?.[i] || w.nav.solid[i] || w.nav.fixed[i] || w.trail[i] > 120 || T - this.lauf[i] < RUHE * 10 || w.map.dep?.[i]) return false; if (k === TER.DEEP || k === TER.SHALLOW || k === TER.MARSH || k === TER.ROCK || k === TER.DIRT) return false; }
    for (let c = floor(z - r - 1.3); c <= z + r + 1.3; c++) for (let a = floor(x - r - 1.3); a <= x + r + 1.3; a++) { const b = w.treeAt[c * N + a]; if (b >= 0) { const q = w.trees[b]; if (q && q.st !== 2 && taste(q.x, q.z, x, z) < r + 0.55 + 0.6 * (q.g ?? 1)) return false; } }
    const B = this.kram ||= this.buesche(), k = (x >> 2) * 512 + (z >> 2); for (const o of [0, 1, -1, 512, -512, 513, 511, -511, -513]) for (const p of B.get(k + o) || []) if (taste(p.x, p.z, x, z) < r * 0.8 + p.r) return false;
    let lo = 1e9, hi = -1e9; for (let i = 0; i < 9; i++) { const a = i * TAU / 8, q = i < 8 ? r : 0, h = this.H(x + cos(a) * q, z + sin(a) * q); if (h < lo) lo = h; if (h > hi) hi = h; } return lo > -0.1 && hi - lo < 0.18 + r * 0.26; // zuletzt das Teuerste: Gefälle
  }
  buesche() { const R = { bush: 0.9, boulder: 0.75, block: 0.7, ore: 0.7, log: 0.9, stump: 0.4, reed: 0.5 }, B = new Map(); for (const p of this.st.flora?.props || []) if (R[p.name]) { const k = (p.x >> 2) * 512 + (p.z >> 2); if (!B.has(k)) B.set(k, []); B.get(k).push({ x: p.x, z: p.z, r: R[p.name] * p.s }); } return B; } // Büsche, Felsen, Stämme nach Feldern sortiert
  // Lagerplan in eigenen Koordinaten: x quer, z zur Burg. Zwei Feuer, Rundzelt dazwischen, Firstzelte im lockeren Bogen, vorn Schanzpfähle
  *suche(S) {
    const w = this.w, v = w.pl[S.v], x0 = S.x / S.n, z0 = S.z / S.n, l = hypot(v.sx - x0, v.sz - z0) || 1, f = [(v.sx - x0) / l, (v.sz - z0) / l], hand = w.blds.filter(b => b.t === 'siegetent' && b.pl === S.a && taste(b.cx, b.cz, x0, z0) < 28), A = hand.length ? [hand.reduce((a, b) => a + b.cx, 0) / hand.length - f[0] * 6.5, hand.reduce((a, b) => a + b.cz, 0) / hand.length - f[1] * 6.5] : [x0 - f[0] * 10, z0 - f[1] * 10], zahl = min(10, 6 + floor(S.max / 22)); let best = null; this.kram = null;
    for (const k of [0, 3, -3, 6, 10, 14, 19]) for (const s of [0, 5, -5, 10, -10, 15, -15]) { const P = yield* this.plan(S, A[0] - f[0] * k - f[1] * s, A[1] - f[1] * k + f[0] * s, f, zahl), wert = P ? P.zelte - hypot(k, s) * 0.16 : -1; if (P && (!best || wert > best.wert)) best = { ...P, wert }; if (best && best.wert >= zahl - 0.5) return best; yield; } return best;
  }
  *plan(S, cx, cz, f, zahl) { // in kleinen Schritten, damit kein Bild lange rechnet
    const h = i => hash2(S.k, floor(this.t / 7), i + 300), sp = h(0) < 0.5 ? -1 : 1, W = (a, b) => [cx + f[1] * a * sp + f[0] * b, cz - f[0] * a * sp + f[1] * b], L = [], hin = (art, a, b, r, o = {}) => { // sucht rund um die Wunschstelle den nächsten freien Fleck
      for (let i = 0; i < (o.fest ? 1 : 13); i++) { const w = i * 2.4 + h(L.length) * 6, q = i ? 0.55 + 0.16 * i : 0, x = a + cos(w) * q + (h(L.length + 40) - 0.5) * 0.5, z = b + sin(w) * q + (h(L.length + 60) - 0.5) * 0.5, [X0, Z0] = W(x, z); if (L.some(p => taste(p.x, p.z, X0, Z0) < (p.r + r) * 0.93) || !this.frei(X0, Z0, r)) continue; const p = { ...o, art, x: X0, z: Z0, r, yaw: o.yaw === undefined ? h(L.length + 90) * TAU : atan2(f[0], f[1]) + o.yaw }; L.push(p); return p; } return null;
    };
    const F1 = hin('feuer', 2.1, 0.3, 0.95); if (!F1) return null; F1.haupt = 1; const F2 = hin('feuer', -3.7, 0.5, 0.95);
    const nah = p => { let b = F1, d = 1e9; for (const q of [F1, F2]) if (q) { const e = taste(p.x, p.z, q.x, q.z); if (e < d) { d = e; b = q; } } return b; }; hin('pavillon', -0.7, -3.3, 1.62, { zelt: 1 }); hin('standarte', 1.6, -2.7, 0.35);
    let n = 0; for (const [a, b] of [[4.0, -2.9], [-3.6, -3.1], [5.6, -0.6], [-6.3, -1.7], [5.0, 2.4], [-6.7, 1.4], [-4.9, 3.6], [1.0, 3.7], [7.6, -3.1], [-1.9, 3.5]]) { if (n >= zahl) break; if (hin(n % 4 === 2 ? 'zelt1' : n % 4 === 1 ? 'zelt2' : 'zelt0', a, b, 1.28, { zelt: 1 })) n++; yield; } if (n < 4) return null;
    for (const p of L) if (p.zelt) { const q = nah(p); p.yaw = atan2(q.x - p.x, q.z - p.z) + (h(p.x * 3 | 0) - 0.5) * 0.5; }
    hin('staender', 0.4, 1.9, 0.75, { yaw: 0.2 }); hin('staender', -2.2, 2.2, 0.75, { yaw: -0.4 }); for (const [art, a, b] of [['fass', 3.7, -1.2], ['fassliegt', 4.1, -0.7], ['fass', 3.4, -0.75], ['kiste', -2.3, -2.0], ['fass', -5.1, 0.0], ['holz', 3.5, 1.6], ['fass', -4.8, 0.45], ['fassliegt', 0.6, -2.2], ['kiste', 6.6, 0.9]]) { hin(art, a, b, 0.42); yield; }
    const m = 8 + floor(h(7) * 5); for (let i = 0; i < m; i++) { const a = lerp(-6.4, 6.4, i / (m - 1)); if (abs(a - 0.6) < 0.75) continue; hin('pfahl', a, 7.0 - a * a * 0.028, 0.3, { yaw: a * 0.05 * sp, fest: 1 }); } return { S, x: cx, z: cz, f, L, zelte: n };
  }
  schlageAuf(S, P) { // Zelt für Zelt, alle 1,5 bis 2,5 s eines
    const L = { S, a: S.a, v: S.v, x: P.x, z: P.z, f: P.f, st: 'auf', teile: [], offen: [], t0: this.t, id: S.k * 100 + floor(this.t) % 97 }; const rang = p => (p.art === 'feuer' ? (p.haupt ? 0 : 5) : p.art === 'standarte' ? 1 : p.art === 'pavillon' ? 3 : p.zelt ? 2 + taste(p.x, p.z, P.x, P.z) * 0.6 : p.art === 'pfahl' ? 12 : 7); let t = this.t + 1.4, k = this.t + 0.3, i = 0; for (const p of P.L.slice().sort((a, b) => rang(a) - rang(b))) { if (p.zelt) { p.wann = t; t += 1.5 + hash2(L.id, i++, 71); } else { p.wann = k; k += p.art === 'pfahl' ? 0.35 : 1.3; } L.offen.push(p); } L.offen.sort((a, b) => a.wann - b.wann); this.lager.push(L); S.lager = L; return L;
  }
  baue(L, p, ready = false) {
    const team = L.color || this.farbe(L.a), z = hash2(p.x * 31 | 0, p.z * 29 | 0, 5), H = this.H(p.x, p.z); p.t0 = this.t; const nieder = r => { let y = 1e9; for (let i = 0; i < 8; i++) y = min(y, this.H(p.x + cos(i * TAU / 8) * r, p.z + sin(i * TAU / 8) * r)); return y; };
    if (p.art === 'standarte') { p.mast = this.mast('lager' + L.id, p.x, H - 0.05, p.z, { kurz: 0.89, sofort: ready }); this.hisse(p.mast, L.a, ready); p.spur = [0.6, 90]; } else if (p.zelt || p.art === 'feuer' || p.art === 'staender') {
      p.ding = this.ding(this.gross, { art: p.art, x: p.x, z: p.z, y: p.zelt ? min(H, nieder(p.r * 0.8) + 0.06) : H, gerade: p.zelt, yaw: p.yaw, team, zufall: z, k: p.zelt && !ready ? 0.004 : 1, dreck: 0.22, licht: p.zelt ? (z < 0.62 ? 0.55 + 0.45 * z : 0.12) : 0 }); if (!p.ding) return; if (p.zelt) { if (!ready) { p.ding.b = { t0: this.t, zelt: 1, dauer: 0.8 }; this.rege.add(p.ding); this.st.fx?.burst('dust', p.x, H, p.z, { w: 1.6, d: 1.8, s: 0.8 }); } p.spur = [p.r * 0.95, 115]; } else { if (!ready) this.fall(p.ding, { h: 0.35, dreh: 0.12 }); p.spur = p.art === 'feuer' ? [1.75, 165] : [0.9, 100]; }
      if (p.art === 'feuer') { p.feuer = { id: 'lagerfeuer' + L.id + (p.haupt ? 'a' : 'b'), x: p.x, y: H + 0.12, z: p.z, s: p.haupt ? 0.52 : 0.44, pl: L.a }; if (ready) this.feuerstellen.push(p.feuer); else this.spaeter(0.8, () => { if (!p.weg) this.feuerstellen.push(p.feuer); }); }
    } else { p.ding = this.ding(this.mittel, { art: p.art, x: p.x, z: p.z, yaw: p.yaw, team, zufall: z, dreck: 0.2, gerade: p.art === 'pfahl' }); if (!p.ding) return; if (!ready) this.fall(p.ding, { h: 0.45, dreh: p.art === 'pfahl' ? 0.1 : 0.3 }); }
    L.teile.push(p); if (p.spur) this.tritt.um(p.x, p.z, ...p.spur, this.t + 45);
  }
  // Ein Stück abbauen. wie: 'ab' ordentlich, 'flucht' das Tuch fällt in sich zusammen und bleibt liegen
  brich(L, p, wie, nach = 0) {
    if (p.weg) return; p.weg = 1; p.ende = this.t + nach; if (p.feuer) this.spaeter(nach, () => { const f = p.feuer, i = this.feuerstellen.indexOf(f); if (i >= 0) this.feuerstellen.splice(i, 1); this.asche.push({ ...f, bis: this.t + (wie === 'flucht' ? 20 : 5), lang: wie === 'flucht' ? 20 : 5 }); }); if (p.mast) { if (wie === 'flucht') { this.stuerzt(p.mast); this.legeBanner(L.a, p.x, p.z, hash2(L.id, 5, 5), 1); } else this.hisse(p.mast, null); return; } const q = p.ding; if (!q || q.tot) return;
    if (p.zelt) { q.b = { t0: this.t + nach, zelt: -1, dauer: wie === 'flucht' ? 0.55 : 0.8 }; this.rege.add(q); if (wie === 'flucht') { const n = this.ding(this.mittel, { art: 'plane', x: p.x, z: p.z, yaw: p.yaw, team: q.team, dreck: 0.6, dauer: PLANEN_ZEIT + nach, s: p.art === 'pavillon' ? 1.35 : 1 }); if (n) this.fall(n, { h: 0.12, nach: nach + 0.34, dreh: 0.05, staub: 1 }); } }
    else if (wie === 'flucht') { q.bis = this.t + PLANEN_ZEIT * (0.7 + 0.3 * q.z); this.faellig.push(q); } else { this.spaeter(nach, () => this.versinke(q, 0.9, 1.1)); }
  }
  spaeter(s, fn) { (this.termine ||= []).push({ t: this.t + s, fn }); }
  raeume(L, wie) { if (L.st === 'ab' || L.st === 'flucht') return; L.st = wie; L.offen.length = 0; const R = L.teile.filter(p => !p.weg).reverse(), n = R.length; R.forEach((p, i) => this.brich(L, p, wie, wie === 'ab' ? i / max(1, n) * (ABZUG - 0.9) : 0.2 + 2.3 * hash2(L.id, i, 77))); L.endeT = this.t + ABZUG + 1; }
  wacht(L) { // einmal je Sekunde: Läuft wer durchs Zelt, wird gebaut oder ist der Feind da?
    if (this.w.t >= L.leave) this.raeume(L, 'ab');
    const w = this.w, T = w.t; if (L.st === 'ab' || L.st === 'flucht') { if (this.t > L.endeT) L.teile.length = 0; return; } let feind = 0, eigen = 0; for (const u of w.near(L.x, L.z, 7)) if (u.mil && !UNITS[u.u].engine) { if (w.foe(u.pl, L.a)) feind++; else eigen++; } if (feind > 3 && feind > eigen * 1.5) return this.raeume(L, 'flucht');
    for (const p of L.teile) { if (p.weg) continue; const i = w.idx(p.x, p.z); let zu = 0, da = 0; for (let c = -1; c < 2; c++) for (let a = -1; a < 2; a++) { const j = i + c * w.N + a; if (hypot(a, c) > p.r + 0.1) continue; if (w.occ[j] || w.wk[j] || w.schutt?.[j] > 12) zu = 1; if (T - this.lauf[j] < 11) da = 1; } p.stoer = p.zelt && da ? (p.stoer || 0) + 1 : max(0, (p.stoer || 0) - 1); if (zu || p.stoer > 2) this.brich(L, p, 'ab'); } // hier wird gebaut, oder mitten durchs Lager führt neuerdings ein Weg
    if (this.t > (L.nachT || 0)) { L.nachT = this.t + 20; for (const p of L.teile) if (p.spur && !p.weg) this.tritt.um(p.x, p.z, ...p.spur, this.t + 45); } L.teile = L.teile.filter(p => !p.weg || p.ding && !p.ding.tot || this.t < p.ende + 2);
  }
  lagerBild() { for (const L of this.lager) while (L.offen.length && this.t >= L.offen[0].wann) { const p = L.offen.shift(); if (this.frei(p.x, p.z, p.r * 0.9)) this.baue(L, p); if (!L.offen.length && L.st === 'auf') L.st = 'steht'; } for (const S of this.bel.values()) if (S.suche) { const r = S.suche.next(); if (r.done) { S.suche = null; if (r.value) this.schlageAuf(S, r.value); else S.warte = this.t + 6; } } }

  // ---------- 5. Banner ----------
  mast(id, x, y, z, o = {}) { let m = this.masten.get(id); if (m) return m; m = { id, x, y, z, kx: o.kx || 0, kz: o.kz || 0, s: hash2(x * 13 | 0, z * 17 | 0, 3), oben: MAST * (o.kurz || 1), lang: 0, t0: this.t, tuch: null, alt: [], item: null, bld: o.bld || 0 }; m.item = this.tuch.neu({ x, y, z, kx: m.kx, kz: m.kz, gate: m.bld, mast: 1, team: WEISS, s: m.s, lang: 0.001 }); m.ziel = o.kurz || 1; if (o.sofort) m.lang = m.ziel; else if (!o.bld) this.st.fx?.burst('dust', x, y, z, { s: 0.8 }); this.masten.set(id, m); return m; }
  // Banner von pl hissen (null = nur einholen). Das alte sinkt 1,5 s und fällt, dann steigt das neue 3 s in Zügen
  hisse(m, pl, sofort) { if (m.pl === pl) return; m.pl = pl; let d = m.lang < 1 ? 0.45 : 0; if (m.tuch) { const a = m.tuch; m.tuch = null; if (a.item) { a.st = 'ab'; a.t0 = this.t; a.von = a.oben; m.alt.push(a); d = 1.5; } } if (pl === null) { m.raeumt = this.t + d; return; } m.raeumt = 0; m.tuch = { pl, st: sofort ? 'oben' : 'auf', t0: this.t + d, oben: sofort ? m.oben - 0.1 : 0.3, wind: sofort ? 1 : 0, item: null, schwung: 0 }; }
  zug(p) { const Z = [1.3, 1.15, 1.0, 0.95, 0.85, 0.75], G0 = 6, u = clamp(p, 0, 1) * 6, i = min(5, floor(u)), f = min(1, (u - i) / 0.66); let s = 0; for (let k = 0; k < i; k++) s += Z[k]; return [(s + Z[i] * (f * f * (3 - 2 * f))) / G0, f < 1 ? sin(f * PI) : 0]; } // sechs Züge am Seil, dazwischen nachgreifen
  tuecher(dt) {
    const t = this.t; for (const [id, m] of this.masten) {
      const it = m.item; if (m.sturz) { const f = t - m.sturz; for (const q of [it, m.tuch?.item]) if (q) q.y = m.y - 0.5 * G * f * f; if (m.tuch) { m.tuch.wind = max(0, m.tuch.wind - dt * 3); if (m.tuch.item) m.tuch.item.wind = m.tuch.wind; } if (f > 1.1) { if (it) this.tuch.weg(it); if (m.tuch?.item) this.tuch.weg(m.tuch.item); for (const a of m.alt) if (a.item) this.tuch.weg(a.item); this.masten.delete(id); } continue; }
      if (m.raeumt && t > m.raeumt) { m.lang -= dt * 1.8; if (m.lang <= 0 && !m.alt.length) { if (it) this.tuch.weg(it); this.masten.delete(id); continue; } } else m.lang = min(m.ziel, m.lang + dt * 2.6); if (it) { const e = m.lang / m.ziel; it.lang = max(0.001, m.ziel * (e < 1 ? 1 - (1 - e) ** 2 : 1)); const w = e < 1 ? 0 : exp(-(t - m.t0 - 0.4) * 4) * sin((t - m.t0) * 14) * 0.03; it.kx = m.kx + w; }
      const a = m.tuch; if (a && t >= a.t0 - 0.02) {
        if (!a.item) a.item = this.tuch.neu({ x: m.x, y: m.y, z: m.z, kx: m.kx, kz: m.kz, gate: m.bld, team: this.farbe(a.pl), bild: zeichenVon(this.w.pl[a.pl], a.pl), s: hash2(a.pl, m.x | 0, 9), oben: 0.3 });
        if (a.st === 'auf') { const [h, s] = this.zug((t - a.t0) / 3); a.oben = 0.3 + (m.oben - 0.4) * h; a.schwung = max(a.schwung - dt * 1.6, s); if (t - a.t0 >= 3) { a.st = 'oben'; a.tO = t; } } else { a.wind = min(1, a.wind + dt * 2); a.schwung = max(0, a.schwung - dt); } if (a.item) { a.item.oben = a.oben; a.item.wind = smooth(0, 1, a.wind) * clamp(0.55 + 0.45 * U.wind.value.z, 0.6, 1); a.item.schwung = a.schwung; }
      }
      for (let i = m.alt.length - 1; i >= 0; i--) { const o = m.alt[i], f = t - o.t0; if (f < 1.5) { const u = f / 1.5; o.oben = lerp(o.von, min(o.von, 1.75), u * u * (3 - 2 * u)); o.wind = max(0, o.wind - dt * 3.2); } else { const g = f - 1.5; o.oben = max(0, min(o.von, 1.75) - 0.5 * G * 0.7 * g * g); o.wind = 0; if (g > 22) o.item.y = m.y - (g - 22) * 0.09; if (g > 26) { this.tuch.weg(o.item); m.alt.splice(i, 1); continue; } } o.item.oben = o.oben; o.item.wind = smooth(0, 1, o.wind); o.item.schwung = max(0, o.wind); }
    }
  }
  stuerzt(m) { if (m && !m.sturz) m.sturz = this.t; }
  torMast(b, sofort) { const [x, z] = mastort(b); return this.mast('tor' + b.id, x, b.y + hoch(b), z, { bld: b.id, sofort }); } // auf der Ecke zwischen den Kacheln, dort steht niemand
  // Zu Beginn einer Belagerung zeigen die Verteidiger auf jedem Torhaus Flagge, danach wird sie eingeholt
  verteidiger(v, an) { if (!an && [...this.bel.values()].some(S => S.v === v && S.seit !== null)) return; for (const b of this.w.blds) if (b.pl === v && b.gate && b.prog >= 1 && hoch(b)) { const m = this.masten.get('tor' + b.id); if (an && !m) this.hisse(this.torMast(b), b.gate.cap >= 0 ? b.gate.cap : v); else if (!an && m && b.gate.cap < 0) this.hisse(m, null); } }
  tore() { // Wer hält das Torhaus?
    const w = this.w; for (const b of w.blds) { if (!b.gate || !hoch(b) || b.prog < 1) continue; const c = b.gate.cap, alt = this.kap.get(b.id); if (alt === undefined) { this.kap.set(b.id, c); if (c >= 0) this.hisse(this.torMast(b, 1), c, 1); continue; } if (alt === c) continue; this.kap.set(b.id, c); this.hisse(this.torMast(b), c >= 0 ? c : b.pl); if (c >= 0) this.jubelt(b.cx, b.cz, c); }
    for (const m of this.masten.values()) if (m.bld && !w.bld(m.bld)) { if (!m.sturz) { this.stuerzt(m); if (m.pl >= 0) this.spaeter(1.0, () => this.dreckbanner.length < DRECKBANNER && this.legeBanner(m.pl, m.x + 0.6, m.z + 0.8, m.s, 1)); } }
  }
  bresche(x, z, pl, by) { let q = this.breschen.find(q => q.pl === pl && taste(q.x, q.z, x, z) < 3.6); if (q) { q.n++; q.x += (x - q.x) / min(q.n, 6); q.z += (z - q.z) / min(q.n, 6); } else this.breschen.push(q = { x, z, pl, by, n: 1, halt: 0, id: 'bresche' + (this.bn = (this.bn || 0) + 1) }); if (by >= 0) q.by = by; q.t = this.t; if (this.breschen.length > 24) this.breschen.shift(); return q; }
  breschenTakt(dt) { // Genommen ist eine Bresche, wenn Angreifer darin stehen und kein Verteidiger mehr da ist
    const w = this.w; for (let i = this.breschen.length - 1; i >= 0; i--) {
      const q = this.breschen[i], m = this.masten.get(q.id); let a = 0, v = 0, wer = q.by; for (const u of w.near(q.x, q.z, 4.6)) { if (!u.mil || u.hp <= 0 || u.under || UNITS[u.u].engine) continue; if (w.foe(u.pl, q.pl)) { if (!u.up && u.pl >= 0 && taste(u.x, u.z, q.x, q.z) < 2.8) { a++; wer = u.pl; } } else if (q.pl === u.pl || w.friend(u.pl, q.pl)) v++; }
      if (m) { const j = w.idx(m.x, m.z); if (w.wk[j] || w.occ[j]) { this.hisse(m, null); this.breschen.splice(i, 1); continue; } if (v > 1 && !a) { q.halt -= dt; if (q.halt < -2) { this.hisse(m, null); q.halt = 0; } } else q.halt = max(q.halt, 0); continue; }
      if (this.t - q.t > 400) { this.breschen.splice(i, 1); continue; } if (a > 1 && !v) q.halt += dt; else q.halt = 0; if (q.halt < 1.2 || !w.pl[q.pl]) continue; q.halt = 0;
      let bx = q.x, bz = q.z, bh = -9; for (let c = -2; c <= 2; c++) for (let e = -2; e <= 2; e++) { const x = q.x + e * 0.6, z = q.z + c * 0.6, k = w.idx(x, z); if (w.wk[k] || w.occ[k]) continue; const y = schuttAt(w, x, z) - hypot(e, c) * 0.05; if (y > bh) { bh = y; bx = x; bz = z; } } const r = hash2(bx * 9 | 0, bz * 9 | 0, 3); this.hisse(this.mast(q.id, bx, this.H(bx, bz) - 0.06, bz, { kx: (r - 0.5) * 0.14, kz: (hash2(bx * 7 | 0, bz * 5 | 0, 4) - 0.5) * 0.14 }), wer); this.jubelt(bx, bz, wer, 0, q.pl);
    }
  }
  // Ein Burgherr ist gefallen: Genau dort steigt das Banner des Siegers, und über seinen Toren wechselt die Flagge
  gefallen(pl, by) {
    const w = this.w, p = w.pl[pl]; if (!p || this.lebt[pl] === false) return; this.lebt[pl] = false; if (!(by >= 0) || !w.pl[by]) return; const [x, z, y] = this.herr.get(pl) || [p.sx, p.sz, 0], a = hash2(x * 9 | 0, z * 9 | 0, 6) * TAU; let bx = x, bz = z; for (let i = 0; i < 8; i++) { const c = x + cos(a + i * 0.785) * 0.75, d = z + sin(a + i * 0.785) * 0.75, j = w.idx(c, d); if (w.inside(c, d, 2) && !w.nav.solid[j]) { bx = c; bz = d; break; } }
    this.hisse(this.mast('herr' + pl, bx, this.grund(bx, bz, y) - 0.05, bz, { kx: 0.03 }), by); for (const b of w.blds) { const q = this.masten.get('tor' + b.id); if (q && q.pl === pl) this.hisse(q, by); } this.jubelt(x, z, by, 0, pl);
  }

  // ---------- 6. Jubel ----------
  // Sieger im Umkreis reißen die Arme hoch: eine Welle vom Ort weg, jeder für sich, sieben von zehn. Verlierer drehen sich weg und ducken sich hinter den Schild
  jubelt(x, z, pl, weit = 0, gegen = -1, regie = 0) {
    if (!regie && this.regie()?.jubel) return; const t = this.t; if (this.jubelOrte.some(q => q.pl === pl && t - q.t < 5 && taste(q.x, q.z, x, z) < 9)) return; this.jubelOrte.push({ x, z, pl, t }); if (this.jubelOrte.length > 12) this.jubelOrte.shift();
    const w = this.w, T = this.T, R = weit > 1 ? weit : weit ? 20 : 14, n = floor(t * 3); for (const u of w.near(x, z, R)) {
      if (!u.mil || UNITS[u.u].engine || UNITS[u.u].beast || u.crew) continue; const d = taste(u.x, u.z, x, z), h = i => hash2(u.id, n, 900 + i), a = T + (d / 8 + h(1) * 0.6) * 10; if (w.friend(u.pl, pl)) { if (h(2) < 0.7) this.jub.set(u.id, { a, b: a + (3 + 2 * h(3)) * 10, k: 'cheer' }); }
      else if (gegen < 0 || u.pl === gegen || w.friend(u.pl, gegen)) { if (h(2) < 0.85) this.jub.set(u.id, { a, b: a + (1.8 + 1.6 * h(3)) * 10, k: 'block', yaw: atan2(u.x - x, u.z - z) + (h(4) - 0.5) * 1.1 }); if (h(5) < 0.12 && !u.up) this.wirftWeg(u, a); }
    }
  }
  wirftWeg(u, a) { this.spaeter((a - this.T) / 10 + 0.3, () => { const p = this.wohin(u, cos(u.sd * 40) * 0.6, sin(u.sd * 40) * 0.6), q = this.fund({ art: pick(SCHILD[u.kind] || SCHILD_, u.sd), ...p, yaw: u.sd * 30, team: this.farbe(u.pl), dreck: 0.2, dauer: FUND_ZEIT }); if (q) this.fall(q, { h: 0.5, wx: p.x - u.x, wz: p.z - u.z, art: 'schild' }); }); } // im Schreck fallen gelassen
  regieJubel() { const J = this.regie()?.jubel; if (!J?.length) return; for (const q of J) { const k = `${q.pl}:${q.x.toFixed(1)}:${q.z.toFixed(1)}:${Math.round(q.bis ?? 0)}`; if (this.gejubelt.has(k)) continue; this.gejubelt.add(k); if (this.gejubelt.size > 60) this.gejubelt.delete(this.gejubelt.values().next().value); this.jubelt(q.x, q.z, q.pl, q.weit || 0, -1, 1); } }
  geste(u, T) {
    const q = this.jub.get(u.id); if (!q) return; if (T > q.b) { this.jub.delete(u.id); return; } if (T < q.a || u.tg || u.crew || this.w.t - u.ht < 12) return; // wer kämpft, jubelt nicht
    if (q.yaw !== undefined) { const m = this.st.mem.get(u.id); if (m) { let d = (q.yaw - u.yaw) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; const k = min(1, (T - q.a) / 4) * min(1, (q.b - T) / 5); m.blick = u.yaw + d * k; } } // Wunsch an die Bühne: dreht er sich, tritt er dabei um (nachlauf.js)
    return q.k;
  }

  // ---------- 7. Anschluss an die Bühne ----------
  event(e, w) {
    if (e.k === 'die') { this.gesehen.add(e.u); if (!this.erfasst.has(e.u)) this.post.push({ k: 'die', o: e, T: e.wann ?? w.t }); } else if (e.k === 'fallen') this.gefallen(e.pl, e.by);
    else if (e.k === 'fx') { if (e.id === 'collapse' && e.wood && e.w === 1.4 && e.d === 1.4) { let b = null, bd = 1.6; for (const g of this.geraet.values()) { const d = taste(g.x, g.z, e.x, e.z); if (d < bd && !w.unit(g.id)) { bd = d; b = g; } } if (b) { this.geraet.delete(b.id); b.x = e.x; b.z = e.z; this.wrack(b, this.brannte(b)); } } else if (e.id === 'firehit' || e.id === 'explosion' || e.id === 'pitchfire') this.glut.push({ x: e.x, z: e.z, t: this.t }); }
    else if (e.k === 'schutt') { const [a, b, c, d] = e.r; for (const f of this.flecke) if (f.x > a - f.r && f.x < c + f.r && f.z > b - f.r && f.z < d + f.r) this.matsch.lege(f); }
    else if (e.k === 'tor' && e.was === 'bruch') { const b = w.bld(e.b), s = e.e && w.unit(e.e); let by = s ? s.pl : b?.hitBy; if (b && by >= 0) this.jubelt(e.x, e.z, by, 0, b.pl); this.heiss(b?.pl, e.x, e.z); }
    else if (e.k === 'mauertreffer') this.heiss(w.wown[e.i], e.x, e.z); else if (e.k === 'leiter') { const i = e.tz * w.N + e.tx; this.heiss(w.wk[i] ? w.wown[i] : -1, e.tx, e.tz); }
  }
  heiss(v, x, z) { if (!(v >= 0)) return; for (const S of this.bel.values()) if (S.v === v) { S.heiss = this.t; S.ort = [x, z]; } }
  eingang() { // Mitgelesenes abarbeiten
    const L = this.post; if (!L.length) return; this.post = []; const w = this.w; for (const { k, o, T } of L) {
      const alter = max(0, (w.t - T) / 10 - 0.35); if (k === 'die') { const u = o.u; if (u.kind === 'lord') this.herr.set(u.pl, [u.x, u.z, u.y]); if (!this.gesehen.has(u) && alter < this.st.liegen - WEG_TOTE && mensch(u.kind)) { this.st.dead.push({ ...u, t: this.st.time - alter, team: this.farbe(u.pl), seed: hash2(u.id, 3, 5), c: w.pl[u.pl] }); if (this.st.dead.length > TOTE) this.st.dead.shift(); } this.tod(u, alter); }
      else if (k === 'mauerfall') { this.absturz(o.x - 0.1, o.z - 0.1, o.x + 1.1, o.z + 1.1); if (o.wk > 0 && o.pl >= 0) { const q = this.bresche(o.x + 0.5, o.z + 0.5, o.pl, o.by); if (o.by >= 0 && q.n === 1 && alter < 2) this.jubelt(o.x + 0.5, o.z + 0.5, o.by, 0, o.pl); } this.heiss(o.pl, o.x, o.z); }
      else { const b = o.b; this.absturz(b.x - 0.2, b.z - 0.2, b.x + b.w + 0.2, b.z + b.d + 0.2); if (b.pl >= 0 && (BLD[b.t].tower || BLD[b.t].gate)) { this.bresche(b.cx, b.cz, b.pl, o.by); if (o.by >= 0 && alter < 2) this.jubelt(b.cx, b.cz, o.by, 0, b.pl); this.heiss(b.pl, b.cx, b.cz); } }
    }
  }
  update(dt, T, view, cam) {
    void view; void cam; const st = this.st, ds = st.time - this.ts; this.ts = st.time; this.ds = ds; this.T = T; this.t += dt; this.eingang(); this.gefallene(dt, ds); this.tritt.nach(); if (dt > 0) {
      const k = this.takt; k.v += dt; k.e += dt; if (k.v > 0.25) { const d = min(1, k.v); k.v = 0; this.schritte(); this.spurenTakt(); this.tritt.schritt(this.t, d); this.tore(); this.breschenTakt(d); this.regieJubel(); if (this.termine?.length) { const L = this.termine; this.termine = []; for (const q of L) if (this.t >= q.t) q.fn(); else this.termine.push(q); } } if (k.e > 1) { k.e = 0; this.belagerungen(); this.w.pl.forEach(p => { if (p && !p.alive && this.lebt[p.id]) this.gefallen(p.id, p.killer ?? -1); const u = p && this.w.unit(p.lordId); if (u) this.herr.set(p.id, [u.x, u.z, u.y]); }); }
      this.lagerBild(); for (const q of this.rege) if (!this.bewege(q)) { this.rege.delete(q); q.b = null; } this.tuecher(dt);
    }
    this.klein.schick(); this.mittel.schick(); this.gross.schick(); this.matsch.schick(this.flecke); const W = U.wind.value; this.tuch.schick(atan2(W.y, W.x), st.buildings);
  }
  quellen(E) { // gelöschte Kochfeuer schwelen noch ein wenig
    for (const camp of this.lager) if (this.w.t >= camp.burn) {
      for (const p of camp.teile) if (p.zelt && !p.weg) E.push({ id: 'mb9-' + p.x, kind: 'fire', x: p.x, y: p.ding.y + 0.9, z: p.z, s: p.art === 'pavillon' ? 1.8 : 1.2 });
    }
    if (!this.c.sturm?.baustein?.('sturm-feuer')) for (const f of this.feuerstellen) E.push({ id: f.id, kind: 'campfire', x: f.x, y: f.y, z: f.z, s: f.s }); if (this.asche.length) { this.asche = this.asche.filter(f => this.t < f.bis); for (const f of this.asche) E.push({ id: f.id, kind: 'smoulder', x: f.x, y: f.y + 0.25, z: f.z, s: 0.1 + 0.42 * (f.bis - this.t) / f.lang }); }
  }
  // Am Kochfeuer rührt jemand im Kessel: reine Kulisse, verschwindet ins Zelt, sobald der Feind kommt
  figuren(add, o, S, T) { void S; for (const L of this.lager) { if (this.w.t >= L.burn || (L.st !== 'steht' && L.st !== 'auf')) { if (L.koch > 0) L.koch = max(0, L.koch - (this.ds || 0) * 1.6); else continue; } else L.koch = min(1, (L.koch || 0) + (this.ds || 0) * 0.8 * (L.teile.length > 5 ? 1 : 0)); if (!L.koch) continue; let n = 0; for (const p of L.teile) if (p.art === 'feuer' && (n || p.haupt)) { const a = hash2(L.id, 3, 3) * TAU + n * 2, r = 0.66, x = p.x + cos(a) * r, z = p.z + sin(a) * r; o.team = this.farbe(L.a); o.carry = null; o.seed = hash2(L.id, n, 8); o.scale = 0.99; o.fade = 1 - L.koch; o.id = 7.5e6 + L.id * 4 + n; add(n ? 'peasant' : 'cook', x, this.H(x, z), z, atan2(p.x - x, p.z - z), ANIM.stir, T / 10 + n, o); n++; } } }
  sicht(an) { this.tritt.zeig(an); }
  dispose() { this.ab?.(); if (this.w.emit === this.horch) delete this.w.emit; this.st.liegen = 14; this.st.maxTote = 160; for (const p of [this.klein, this.mittel, this.gross, this.matsch, this.tuch]) p.dispose(); }
}
