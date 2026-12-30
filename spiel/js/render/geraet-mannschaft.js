// Mannschaft am Gerät: jeder steht dort, wo seine Aufgabe ist, und tut, was der Takt des Geräts verlangt. Auch an Turmgeschützen.
// Reines Bild: Die Simulation bestimmt, wer zum Gerät gehört, wann es schießt und wo die Leute rechnerisch stehen. Hier rücken sie höchstens ein paar Schritte zu Winde, Vorrat und Abzug, so wie andere Bausteine sie im Gedränge rücken.
// Welche Aufgabe wann dran ist, rechnet geraet-takt.js. Bewegungen: figures/geraet-griffe.js. Einhängen in js/stage.js: beginn() je Bild, stelle() je Mann nach laufe(), m.dienst sagt zeichne(), welche Bewegung gilt.
// Ohne Speichermüll: je Mann und je Gerät ein Merkzettel, sonst nur feste Felder
import { UNITS, MOUNTED } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { ANIM } from '../data/kinds.js';
import { OFF } from '../sim/siege.js';
import { hash2 } from '../core/rng.js';
import { EXTRA, UEBER } from './figures.js';
import { CLIPS } from './figures/clips.js';
import { RAMM } from './figures/geraet-griffe.js';
import { pose, solve } from './figures/rig.js';
import { B, J, LEN } from './figures/gelenke.js';
import { STEIN, spann } from './siege.js';
import { ANKER, HAUFEN, auftrag, balken, bildphase, hebel, ladezeit, traegt } from './geraet-takt.js';

const { sin, cos, PI, min, max, abs, hypot, atan2 } = Math, dreh = a => { a %= 2 * PI; return a > PI ? a - 2 * PI : a < -PI ? a + 2 * PI : a; };
const TEMPO = 2.1, WENDE = 7, NAH = 0.045; // Schritte und Drehung je Sekunde beim Wechsel des Platzes, so nah gilt der Platz als erreicht
// Schnell sind nur Ducken und Abzug, der Rest geht weich über
UEBER[EXTRA.gDuckL] = UEBER[EXTRA.gDuckR] = 0.14; UEBER[EXTRA.gZieh] = 0.10; UEBER[EXTRA.gRamm] = 0.2;
const WINDEN = { catapult: EXTRA.gWinde, trebuchet: EXTRA.gWindeB, mangonel: EXTRA.gWindeM, firebolt: EXTRA.gWindeF, ballista: EXTRA.gWindeT };
const DAUER = id => CLIPS[id].dur, D = Object.fromEntries(['gWinde', 'gHeben', 'gHoch', 'gTief', 'gSpeer', 'gRamm', 'gZieh', 'gDuckL', 'gSchau'].map(k => [k, DAUER(k)]));
// Mitte zwischen den Fäusten je Einzelbild: Dort liegt der Stein
const faeuste = (id, n = 24) => { const A = new Float32Array(n * 3 + 3), F = [B.HAL, B.HAR]; for (let i = 0; i <= n; i++) { const p = pose(), c = CLIPS[id]; (c.roh || c.f)(p, i / n); const m = solve(p); for (const b of F) for (let k = 0; k < 3; k++) { const o = b * 12 + k * 4; A[i * 3 + k] += 0.5 * (m[o] * J[b][0] + m[o + 1] * (J[b][1] - LEN.FAUST) + m[o + 2] * J[b][2] + m[o + 3]); } } return A; };
let HAND = null; const P = [0, 0, 0], lies = (A, u) => { const n = A.length / 3 - 1, x = min(1, max(0, u)) * n, i = min(n - 1, x | 0), t = x - i; for (let k = 0; k < 3; k++) P[k] = A[i * 3 + k] * (1 - t) + A[i * 3 + 3 + k] * t; return P; };
const M = new Float64Array(12), W = [0, 0, 0], O = { x: 0, z: 0, yaw: 0, art: 'steh', u: 0 };
const lege = (S, x, y, z, r, a, b) => { const c = cos(a), s = sin(a), d = cos(b), e = sin(b); M[0] = c * r; M[1] = s * e * r; M[2] = s * d * r; M[3] = x; M[4] = 0; M[5] = d * r; M[6] = -e * r; M[7] = y; M[8] = -s * r; M[9] = c * e * r; M[10] = c * d * r; M[11] = z; S.stueck('brocken', M, undefined, 0.5); };
// Wohin die Abzugleine führt, wenn der Arm unten liegt: Haken am Balken in Gerätekoordinaten
const HAKEN = { catapult: [0, 0.85, -0.63], trebuchet: [0, 0.80, -1.44], mangonel: [0, 0.60, -0.50], firebolt: [0, 0.80, -0.66], ballista: [0, 0.60, -0.60] };
// Wo der Stein zuletzt liegt, damit er aus den Händen dorthin gleitet
const SCHALE = { catapult: [0, 1.149, -0.962], trebuchet: [0.14, 0.28, -0.59], mangonel: [0, 0.875, -0.80] };

export class Mannschaft {
  constructor(stage) { this.stage = stage; this.leute = new Map(); this.geraete = new Map(); this.T = 0; this.w = null; this.S = null; this.haken(); HAND ||= { halten: faeuste('gHalten'), heben: faeuste('gHeben'), hoch: faeuste('gHoch'), tief: faeuste('gTief') }; }
  // Jede Karte bringt ihre eigene SiegeView mit, auch die Kulisse hinter dem Menü. Die Mannschaft bleibt und hängt sich jedes Mal neu ein
  haken() { const S = this.stage.siege; if (!S || S === this.S) return; this.S = S; S.takt = id => this.phase(id); S.leer = id => this.geraet(id)?.leer || false; }
  beginn(w, T) {
    this.haken();
    if (w !== this.w) { this.leute.clear(); this.geraete.clear(); this.w = w; } this.T = T; this.jetzt = (this.jetzt || 0) + 1;
    if (this.jetzt % 300 === 0) { for (const [id, q] of this.leute) if (this.jetzt - q.seh > 200) this.leute.delete(id); for (const [id, g] of this.geraete) if (this.jetzt - g.seh > 200) this.geraete.delete(id); }
  }
  // Merkzettel eines Geräts, einmal je Bild frisch: Phase, Leute, Lage im Bild
  geraet(id) {
    let g = this.geraete.get(id); if (g && g.bild === this.jetzt) return g; const w = this.w; if (!w) return null; let e = w.unit(id), kind = e?.u, rcd, soll, leute; const turm = !e || !UNITS[kind]?.engine;
    if (!turm) { const d = UNITS[kind]; rcd = d.rcd || d.cd || 0; soll = d.crew || 1; leute = e.cw; } else { e = w.bld(id); kind = e && BLD[e.t]?.engine; if (!kind) return null; rcd = MOUNTED[kind].rcd; soll = BLD[e.t].crew || 1; leute = e.crew; }
    if (!g) this.geraete.set(id, g = { id, e: null, kind, turm, leute: null, n: 0, soll, sh: -1, R: rcd, p: 0, frei: 99, q0: 0, p0: 0, plan: 1, seh: 0, bild: 0, x: 0, y: 0, z: 0, yaw: 0, dreht: 0, faehrt: false, leer: false, steht: 0, haufen: 0, haufenBild: 0, s: 0, dreh0: 0, T: this.T });
    const T = this.T, dt = max(0, T - g.T) / 10; g.bild = g.seh = this.jetzt; g.e = e; g.leute = leute; const n = g.n = leute?.length || 0; g.T = T;
    // Bildphase aus der wirklichen Ladezeit. Fällt mitten im Laden einer aus, läuft sie stetig weiter, nur anders verteilt
    const sh = e.sh ?? -1e9; if (sh !== g.sh) { g.sh = sh; g.R = ladezeit(rcd, soll, e.cd || 0, w.t - sh); g.plan = max(1, n); g.q0 = g.p0 = 0; }
    const q = (T - sh) / (g.R || 1); if (q >= 0 && q < 1) { if (g.plan !== n && n > 0) { g.p0 = this.eben(g, q); g.q0 = q; g.plan = n; } g.p = this.eben(g, q); g.frei = 0; } else { g.p = 0; g.frei = max(0, (T - sh - g.R) / 10); }
    // Lage im Bild
    const m = turm ? null : this.stage.mem.get(id), alt = g.yaw; if (m) { g.dreh0 = (m.seed ?? 0.5) * 5; g.x = m.x; g.y = m.y; g.z = m.z; g.yaw = m.yaw; } else if (turm) { g.x = e.cx; g.y = e.y; g.z = e.cz; g.yaw = this.stage.buildings.richtung(e); } { const st = this.stage.siege?.steuer.get(id); g.s = st?.s ?? balken(g.p); if (st && !turm) { g.x += st.x; g.y += st.y; g.z += st.z; } } g.dreht = dt > 0 ? dreh(g.yaw - alt) / dt : 0; if (abs(g.dreht) > 4) g.dreht = 0;
    g.faehrt = !turm && w.t - (e.mv ?? -99) < 3; g.steht = g.faehrt ? 0 : g.steht + dt; g.leer = e.ammo !== undefined && !turm && UNITS[kind].ammo > 0 && !(e.ammo > 0);
    return g;
  }
  eben(g, q) { const p = bildphase(g.kind, q, g.plan, g.soll); if (g.q0 <= 0) return p; const a = bildphase(g.kind, g.q0, g.plan, g.soll); return a >= 1 ? 1 : min(1, g.p0 + (1 - g.p0) * (p - a) / (1 - a)); }
  phase(id) { const g = this.geraet(id); return g && ANKER[g.kind] ? g.p : -1; }
  // Punkt im Gerät → Welt, mit Hangneigung und Rückstoß, sobald das Gerät einmal gezeichnet ist
  punkt(g, x, y, z) { const L = this.stage.siege?.lagen.get(g.id); if (L) { const b = L.B; W[0] = b[0] * x + b[1] * y + b[2] * z + b[3]; W[1] = b[4] * x + b[5] * y + b[6] * z + b[7]; W[2] = b[8] * x + b[9] * y + b[10] * z + b[11]; } else { const s = sin(g.yaw), c = cos(g.yaw); W[0] = g.x + x * c + z * s; W[1] = g.y + y; W[2] = g.z - x * s + z * c; } return W; }

  // Ein Mann, gleich nach laufe(): setzt Ort, Blick und Bewegung im Bild. Ohne Gerät gleitet er zurück an seinen gerechneten Platz
  stelle(u, m) {
    const g = u.crew ? this.geraet(u.crew) : null; let q = this.leute.get(u.id); if (!g && !q) return; m.dienst = null; const T = this.T, dt = q ? min(0.2, max(0, T - q.T) / 10) : 0; if (q && T - q.T > 8) { this.leute.delete(u.id); q = null; if (!g) return; }
    const S = this.stage.siege; if (!g || u.anim === 'dead' || m.li) { // abgezogen: der Rest des Versatzes wird gegangen
      if (!q) return;
      const l = hypot(q.dx, q.dz), k = l > 1e-3 ? max(0, 1 - 1.6 * dt / l) : 0; q.T = T; q.seh = this.jetzt; q.dx *= k; q.dz *= k; if (k === 0) { this.leute.delete(u.id); return; } m.x += q.dx; m.z += q.dz; if (m.an === 'idle') this.zeig(m, q, ANIM.walk, T, atan2(-q.dx, -q.dz)); return; }
    const s = sin(g.yaw), c = cos(g.yaw), k = max(0, g.leute.indexOf(u.id)), rx = m.x - g.x, rz = m.z - g.z;
    const neu = !q && !(m.dt < 0.8); // eben erst ins Bild gekommen: Er steht gleich an seinem Platz, statt hinzulaufen
    if (!q) this.leute.set(u.id, q = { x: rx * c - rz * s, z: rx * s + rz * c, yaw: dreh(m.yaw - g.yaw), art: '', ab: T, T, seh: 0, geht: false, g: g.id, dx: 0, dz: 0, stoss: 0, fasst: 0, dienst: { anim: 0, t: 0 }, da: false, sd: hash2(u.id, 7, 3) });
    if (q.g !== g.id) { q.g = g.id; q.x = rx * c - rz * s; q.z = rx * s + rz * c; q.da = false; } q.seh = this.jetzt; q.T = T;
    // Noch auf dem Weg zum Gerät: Das zeigt die Bühne wie immer
    if (!q.da) { q.x = rx * c - rz * s; q.z = rx * s + rz * c; q.yaw = dreh(m.yaw - g.yaw); let nah; if (g.turm) nah = abs(u.y - g.e.y) < 0.3 && hypot(u.x - g.x, u.z - g.z) < 1.3; else { const [ox, oz] = OFF[k % OFF.length], a = sin(g.e.yaw), b = cos(g.e.yaw); nah = hypot(u.x - (g.e.x + ox * b + oz * a), u.z - (g.e.z - ox * a + oz * b)) < 0.5; } if (!nah) { q.dx = q.dz = 0; return; } q.da = true; }
    auftrag(g.kind, g.n, k, g.p, g.frei, g.faehrt, O); if (g.leer && (O.art === 'heben' || O.art === 'halten' || O.art === 'hoch' || O.art === 'tief')) { O.art = 'ruh'; O.x = q.x; O.z = q.z; }
    const brennt = g.e.brand > 0.05 && !g.faehrt && k > 0 && !g.turm; if (brennt) { const [ox, oz] = OFF[k % OFF.length]; O.x = ox * 1.25; O.z = oz * 1.15; O.yaw = atan2(-ox, -oz); O.art = 'loesch'; }
    if (neu) { q.x = O.x; q.z = O.z; q.yaw = O.yaw; }
    // Hingehen: gleichmäßiger Schritt, auf den letzten Zentimetern steht er
    let dx = O.x - q.x, dz = O.z - q.z, l = hypot(dx, dz), geht = l > (q.geht ? 0.012 : NAH); const v = TEMPO * (O.art === 'halten' ? 0.72 : 1) * (1 + 0.8 * max(0, l - 1)), weit = (geht ? v : 0.2) * dt; if (l > 1e-5) { if (weit >= l) { q.x = O.x; q.z = O.z; } else { q.x += dx / l * weit; q.z += dz / l * weit; } } q.geht = geht;
    const ziel = geht && l > 0.22 ? atan2(dx, dz) : O.yaw, d = dreh(ziel - q.yaw); q.yaw = dreh(q.yaw + max(-WENDE * dt, min(WENDE * dt, d * min(1, dt * 14))));
    const fasst = (O.art === 'winde' || O.art === 'sichern' || O.art === 'stuetz') && !geht && g.kind !== 'ram' ? 1 : 0; q.fasst += max(-5 * dt, min(5 * dt, fasst - q.fasst)); const mit = q.fasst > 0 ? q.fasst * (S?.regung.get(g.id)?.z || 0) : 0, X = g.x + q.x * c + (q.z + mit) * s, Z = g.z - q.x * s + (q.z + mit) * c; /* wer das Gestell anfasst, geht mit dem Rückstoß mit */ q.dx = X - m.x; q.dz = Z - m.z; m.x = X; m.z = Z; m.yaw = g.yaw + q.yaw; m.rx = m.rz = m.ry = 0; m.schwung = 0; if (!g.turm && this.stage.world) m.y = this.w.hAt(X, Z);
    const L = this.stage.figs?.lagen?.get(u.id); if (L && L.art === 'boden') { L.x = X; L.y = m.y; L.z = Z; L.yaw = m.yaw; } // am Ebenhoch vor der Mauer führt sturm-leiter.js den Platz, hier stehen sie hinter ihrem Querholz
    if (g.kind === 'catapult' && S && m.sicht > 0 && g.haufenBild !== this.jetzt) { g.haufenBild = this.jetzt; this.vorrat(g, S, dt); } // einmal je Bild, gleich wer von der Mannschaft zu sehen ist oder gerade zuckt
    if (u.anim === 'flinch' && this.w.t - u.at < 6) return; // getroffen: das zeigt die Bühne
    if (q.art !== O.art) { q.art = O.art; q.ab = T; } const t = (T - q.ab) / 10, kreist = !geht && abs(g.dreht) * hypot(q.x, q.z) > 0.12 && O.art !== 'schub'; let anim, zeit = t; const last = O.art === 'halten';
    if (O.art === 'schub') { anim = geht && l > 0.25 ? ANIM.walk : ANIM.push; } else if ((geht && l > 0.02) || kreist) anim = last ? ANIM.carry : ANIM.walk;
    else switch (O.art) {
      case 'sichern':
      case 'winde': // Am gegenüberliegenden Haspelende greift die andere Hand am nächsten Hebel.
        anim = WINDEN[g.kind]; zeit = (hebel(g.kind, g.p) + (g.kind === 'trebuchet' && k === 1 ? 0.5 : 0)) * D.gWinde; break;
      case 'ramm': if (g.p <= 0 && abs(g.s) < 0.02 && g.frei > 4 + 3 * q.sd && k & 1) anim = EXTRA.gRuh; else { anim = EXTRA.gRamm; zeit = D.gRamm * min(1, max(0, (g.s - RAMM.von) / RAMM.weit)); if (q.stoss !== g.sh) { if (g.p > 0 && g.p < 0.12) this.stage.figs?.stoss?.(u.id, 0, -0.45); q.stoss = g.sh; } } break;
      case 'heben': anim = EXTRA.gHeben; zeit = O.u * D.gHeben; break;
      case 'hoch': anim = EXTRA.gHoch; zeit = O.u * D.gHoch; break;
      case 'tief': anim = EXTRA.gTief; zeit = O.u * D.gTief; break;
      case 'speer': anim = g.turm ? EXTRA.gSpeerT : EXTRA.gSpeer; zeit = O.u * D.gSpeer; break;
      case 'zieh': anim = EXTRA.gZieh; zeit = this.seitSchuss(g); break;
      case 'duck': anim = q.x < 0 ? EXTRA.gDuckR : EXTRA.gDuckL; zeit = this.seitSchuss(g) + 0.02; break;
      case 'schau': anim = k & 1 ? EXTRA.gZeig : EXTRA.gSchau; break;
      case 'greif': anim = EXTRA.gGreif; break; case 'halten': anim = EXTRA.gHalten; break; case 'stuetz': anim = EXTRA.gStuetz; break; case 'ruh': anim = EXTRA.gRuh; break;
      case 'loesch': anim = ANIM.pour; break; default: anim = t > 6 + 4 * q.sd ? EXTRA.gRuh : ANIM.idle;
    }
    this.zeig(m, q, anim, zeit); if (!S || m.sicht <= 0) return; if (STEIN[g.kind] && traegt(O.art, O.u) && !(geht && O.art !== 'halten')) this.stein(g, m, O.art, O.u, S); if (O.art === 'greif' && !geht || O.art === 'zieh' && zeit < 0.55) this.leine(g, m, O.art, zeit, S);
  }
  seitSchuss(g) { return max(0, (this.T - g.sh) / 10); }
  zeig(m, q, anim, t, yaw) { q.dienst.anim = anim; q.dienst.t = max(0, t); if (yaw !== undefined) m.yaw += dreh(yaw - m.yaw) * 0.3; m.dienst = q.dienst; }
  // Stein in den Händen, am Ende gleitet er in Schale oder Tasche
  stein(g, m, art, u, S) {
    const p = lies(HAND[art], u), s = sin(m.yaw), c = cos(m.yaw), r = STEIN[g.kind], vor = art === 'halten' || art === 'heben' ? r * 0.35 : 0; let a = m.yaw + 0.7, b = 0.4, x = m.x + p[0] * c + (p[2] + vor) * s, y = m.y + p[1] + r * 0.25, z = m.z - p[0] * s + (p[2] + vor) * c;
    if (art === 'heben' && u < 0.55) y = max(y, m.y + r * 0.8); if (art === 'hoch' || art === 'tief') { const f = min(1, max(0, (u - 0.35) / 0.45)), k = f * f * (3 - 2 * f), q = SCHALE[g.kind], w = this.punkt(g, q[0], q[1], q[2]); x += (w[0] - x) * k; y += (w[1] - y) * k; z += (w[2] - z) * k; a += dreh(g.yaw - a) * k; b += dreh((g.kind === 'catapult' ? 0.41 : 0) + g.dreh0 - b) * k; } // zuletzt liegt er genau so, wie siege.js ihn in der Schale zeichnet
    lege(S, x, y, z, r, a, b);
  }
  // Abzugleine vom Haken zur Hand, sie hängt etwas durch. Nach dem Ruck liegt sie lose am Boden
  leine(g, m, art, t, S) {
    const h = HAKEN[g.kind]; if (!h) return; const s = sin(m.yaw), c = cos(m.yaw), zug = art === 'zieh' ? min(1, t / 0.14) : 0, hx = m.x + (-0.005 - 0.07 * zug) * c + (0.2 - 0.17 * zug) * s, hy = m.y + 0.605 - 0.03 * zug, hz = m.z - (-0.005 - 0.07 * zug) * s + (0.2 - 0.17 * zug) * c, w = this.punkt(g, h[0], h[1], h[2]); let ax = w[0], ay = w[1], az = w[2];
    if (art === 'zieh' && t > 0.1) { const f = min(1, (t - 0.1) / 0.2); ay += (m.y + 0.04 - ay) * f * f; ax += (hx - ax) * 0.35 * f; az += (hz - az) * 0.35 * f; } const mx = (ax + hx) / 2, my = (ay + hy) / 2 - 0.10 * (1 - zug) - 0.05, mz = (az + hz) / 2;
    S.stueck('seil', spann(ax, ay, az, mx, my, mz, 0.011)); S.stueck('seil', spann(mx, my, mz, hx, hy, hz, 0.011));
  }
  // Steine neben der stehenden Mange: so viele, wie der Rest der Ladung hergibt. Fährt sie an, verschwinden sie im Boden
  vorrat(g, S, dt) {
    g.haufen = max(0, min(1, g.haufen + (g.steht > 1.5 && !g.leer ? 0.8 : -2.5) * dt)); if (g.haufen <= 0) return; const n = min(HAUFEN.length, Math.ceil((g.e.ammo ?? 24) / 5)), r = STEIN.catapult;
    const weg = g.p > ANKER.catapult[0] + 0.3 && g.p < 1 ? 1 : 0; for (let i = 0; i < n; i++) { const h = HAUFEN[i], s = sin(g.yaw), c = cos(g.yaw), x = g.x + h[0] * c + h[2] * s, z = g.z - h[0] * s + h[2] * c, k = min(1, max(0, g.haufen * 2 - i * 0.3)); if (k > 0 && !(weg && i === 0 && this.genommen(g))) lege(S, x, this.w.hAt(x, z) + h[1] + r * (0.8 - 1.9 * (1 - k)), z, r, i * 1.9, i * 0.8); }
  }
  genommen(g) { return g.p > 0.64 && g.p < 0.93; }
}
