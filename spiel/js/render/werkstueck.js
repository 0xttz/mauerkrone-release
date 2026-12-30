// Was an einem Betrieb gerade in Arbeit ist: der Block, der aus der Wand kommt und gespalten wird, die Kraxe, die an ihrem Platz steht, das Gezähe, das keiner in der Hand hat, die Halde Stein für Stein.
// Alles folgt aus der Schrittliste der Leute (js/data/gewerke.js, js/sim/gewerk.js): Nichts wird gemerkt oder gespeichert, nach dem Laden liegt jedes Stück, wo es lag, auch nachts und wenn jemand mitten im Handgriff weggerufen wurde.
// Schläge zählen nach der gezeigten Bewegung (CLIPS): Der Riss geht auf, wenn die Haue einschlägt, nicht wenn die Rechnung es meint.
//
// Ein Betrieb steht in BILDER mit einer Funktion (Z, b, G): Z zeichnet in Koordinaten eines Platzes (x links von ihm aus, y hoch, z in Blickrichtung), lage(rolle) sagt, wo in seiner Kette der Mann steht. antrieb: Stellung der beweglichen Teile (when: 'work'), statt der freien Arbeitszeit
import * as THREE from '../../lib/three.webgpu.js';
import { Mesher, LAY, lin } from './kit.js';
import { P } from './palette.js';
import { CLIPS } from './figures/clips.js';
import { kurbelwinkel } from './figures/arbeit-griff.js';
import { ERSATZ } from '../data/kinds.js';
import { BRUCH, GRUBE } from '../data/gewerke.js';
import { HANDWERK } from '../data/gewerke-handwerk.js';
import { gewerkVon, amWerk, abgestellt, ablage, inDenArmen, bucht, nebenbei } from '../sim/gewerk.js';
import { hash2 } from '../core/rng.js';
import { JOB_KIND } from '../data/kinds.js';
import { HANDWERKSBILD, HANDWERKSFORM } from './werkstueck-handwerk.js';
import { DIENSTBILD, DIENSTFORM, abgelegtes } from './werkstueck-dienste.js';
import { HOFBILDER, HOFFORM, HOFSTEHT, hoflast } from './werkstueck-hof.js';

const { sin, cos, min, max, floor, PI } = Math, WEISS = [1, 1, 1], H = PI / 2, klemm = t => max(0, min(1, t)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); };
const tint = (c, k) => c.map(v => v * k), ERZ = ['#8a4a30', '#a9603d'].map(lin), KALK = ['#e6d8b8', '#dccaa2', '#d3c096', '#efe4c8'].map(lin), HOLZ = { c: P.oakLight, lay: LAY.TIMBER }, STAHL = { c: lin('#8d949e'), lay: LAY.METAL }, EISEN = { c: P.iron, lay: LAY.METAL };

// ---------- Kleine Formen, je einmal gebaut ----------
const [BB, BH, BT] = BRUCH.block, [SB, SH, ST] = BRUCH.stein;
const bruchstueck = (m, b, h, t, c, n) => { m.box(0, 0, 0, b, h - 0.02, t, { c, lay: LAY.PLAIN, bottom: true, skip: '-' }); m.box(0, h - 0.02, 0, b, 0.02, t, { c: tint(c, 1.07), lay: LAY.PLAIN, taper: 0.012 }); for (let i = 0; i < n; i++) m.blob((m.rnd() - 0.5) * b, m.rnd() * h * 0.8, (m.rnd() < 0.5 ? -1 : 1) * t * 0.48, 0.035 + 0.03 * m.rnd(), { c: tint(c, 0.94 + 0.1 * m.rnd()), lay: LAY.PLAIN, nu: 5, nv: 3, noise: 0.3, flat: true, sq: 0.8 }); };
const FORM = {
  roh: m => bruchstueck(m, BB, BH, BT, KALK[0], 7),
  haelfte: m => bruchstueck(m, BB * 0.48, BH, BT * 0.98, KALK[3], 2),
  stein: m => { m.box(0, 0, 0, SB, SH - 0.014, ST, { c: KALK[3], lay: LAY.PLAIN, bottom: true, skip: '-' }); m.box(0, SH - 0.014, 0, SB, 0.014, ST, { c: tint(KALK[3], 1.05), lay: LAY.PLAIN, taper: 0.009 }); },
  riss: m => { const o = { c: lin('#4a3f30'), lay: LAY.PLAIN, noAO: true }; let x = -0.5, y = 0; for (let i = 0; i < 6; i++) { const a = -0.5 + (i + 1) / 6, b = i === 5 ? 0 : 0.05 * (m.rnd() - 0.5); m.beam(x, y, 0, a, b, 0, 0.02, o); x = a; y = b; } }, // Länge 1, wird gestreckt
  keil: m => { m.box(0, 0, 0, 0.026, 0.1, 0.034, { ...STAHL, taper: -0.004 }); m.box(0, 0.1, 0, 0.036, 0.014, 0.042, EISEN); },
  schlegel: m => { m.beam(0, 0, 0, 0, 0.3, 0, 0.024, HOLZ); m.box(0, 0.255, 0, 0.056, 0.058, 0.13, EISEN); },
  haue: m => { m.beam(0, 0, 0, 0, 0.46, 0, 0.026, HOLZ); for (const s of [-1, 1]) m.beam(0, 0.44, 0, 0, 0.40, s * 0.17, 0.024, STAHL); m.box(0, 0.415, 0, 0.034, 0.05, 0.036, EISEN); },
  // Kraxe wie LOADS.kraxe in figures/props.js, dazu der Stock, auf dem sie steht. Ursprung unten in der Mitte des Rahmens, die Trage zeigt nach -z
  kraxe: m => { const o = HOLZ; for (const s of [-1, 1]) { m.beam(s * 0.075, 0, -0.02, s * 0.075, 0.34, -0.004, 0.02, o); m.beam(s * 0.075, 0.052, -0.018, s * 0.075, 0.056, -0.15, 0.018, o); m.beam(s * 0.075, 0.30, 0.004, s * 0.085, 0.06, 0.03, 0.013, { c: lin('#6d4a30'), lay: LAY.CLOTH }); } for (const y of [0.07, 0.19, 0.30]) m.beam(-0.082, y, -0.012, 0.082, y, -0.012, 0.018, o); m.beam(-0.08, 0.055, -0.135, 0.08, 0.055, -0.135, 0.018, o); m.beam(0, 0.2, -0.02, 0, 0, -0.16, 0.016, o); },
  brocken: m => m.blob(0, 0.5, 0, 0.55, { c: ERZ[0], lay: LAY.PLAIN, nu: 6, nv: 4, noise: 0.28, flat: true, sq: 0.78 }), // Größe 1, wird verkleinert
  brocken2: m => m.blob(0, 0.5, 0, 0.55, { c: ERZ[1], lay: LAY.PLAIN, nu: 5, nv: 4, noise: 0.34, flat: true, sq: 0.7 }),
  korb: m => { const o = { c: lin('#b08d56'), lay: LAY.WICKER }; m.cyl(0, 0, 0, 0.082, 0.108, 0.09, 10, { ...o, skip: 't', bottom: true }); m.cyl(0, 0.085, 0, 0.113, 0.113, 0.018, 10, { c: lin('#8d6e40'), lay: LAY.WICKER, topO: { c: lin('#4a3822') } }); },
  // Hunt: Kasten auf vier Rädern, oben offen
  hunt: m => { const k = { c: lin('#7f5e3e'), lay: LAY.PLANKS, rotUV: true }; for (const z of [-0.17, 0.17]) for (const x of [-0.17, 0.17]) { m.push(); m.move(x, 0.07, z); m.rotZ(H); m.cyl(0, -0.02, 0, 0.07, 0.07, 0.04, 10, { c: P.oak, lay: LAY.TIMBER, bottom: true }); m.pop(); } m.box(0, 0.09, 0, 0.32, 0.02, 0.54, { ...k, skip: '-' }); for (const s of [-1, 1]) { m.box(s * 0.165, 0.10, 0, 0.025, 0.21, 0.56, { ...k, skip: '-' }); m.box(0, 0.10, s * 0.27, 0.31, 0.21, 0.025, { ...k, skip: '-' }); m.box(0, 0.095, s * 0.2, 0.37, 0.022, 0.035, EISEN); for (const q of [-1, 1]) m.box(q * 0.182, 0.10, s * 0.2, 0.012, 0.215, 0.035, EISEN); } m.quad(...[[-0.155, 0.112, 0.26], [0.155, 0.112, 0.26], [0.155, 0.112, -0.26], [-0.155, 0.112, -0.26]].map(p => new THREE.Vector3(...p)), { c: lin('#3a2a1c'), lay: LAY.PLANKS }); },
  krug: m => { m.cyl(0, 0, 0, 0.05, 0.075, 0.08, 9, { c: lin('#a86b48'), lay: LAY.PLAIN, skip: 't' }); m.cyl(0, 0.08, 0, 0.075, 0.032, 0.07, 9, { c: lin('#b3744f'), lay: LAY.PLAIN, skip: 't' }); m.cyl(0, 0.15, 0, 0.032, 0.042, 0.03, 9, { c: lin('#a86b48'), lay: LAY.PLAIN, topO: { c: lin('#2c2420') } }); m.beam(0.072, 0.09, 0, 0.045, 0.165, 0, 0.014, { c: lin('#a86b48'), lay: LAY.PLAIN }); },
};

export function werkform(name) { const m = new Mesher(); m.groundAO = false; m.seed = 7; (FORM[name] || HANDWERKSFORM[name] || DIENSTFORM[name] || HOFFORM[name])(m); return m; } // auch für die Ladung auf dem Karren (fuhrmann.js)

// ---------- Wo steht der Mann in seiner Kette? ----------
export const clip = a => CLIPS[a] || CLIPS[ERSATZ[a]] || null;
const schlaege = (c, t) => { if (!c) return 0; const L = c.dur * 10, h = (c.hit ?? 0.5) * L; return t < h ? 0 : floor((t - h) / L) + 1; };
// { u, i: Nummer des laufenden oder nächsten Schritts, s, t: Takte seit seinem Beginn, n: Dauer, h: Schläge bisher, N: Schläge im ganzen Schritt, seit: Takte seit dem letzten Schlag, los: er ist dabei }. Ohne Mann oder zwischen zwei Durchgängen: i = Länge der Kette
// rolle null: wer gerade daran ist, dann stehen auch k (Nummer im Regiebuch) dabei. ph: Phase eines Feldes
export function lage(w, b, G, rolle, T, ph = 0) {
  const R = G.phasen ? G.phasen[ph] : G.rollen; for (const id of b.ws || []) {
    const u = w.unit(id); if (!u) continue; const q = amWerk(u), r = q && floor(q.k / 100) % 10; if (!q || (rolle !== null && r !== rolle) || (G.phasen && floor(q.k / 1000) !== ph)) continue;
    const i = q.k % 100, k = q.k, s = R[r]?.kette[i]; if (!s) continue; const los = q.dran && u.anim === q.an && q.an === s.a, n = q.n, vor = max(0, n - q.rest); // vor: so viel ist schon getan
    if (q.an !== s.a) return { u, k, i, s, t: n, n, h: 1, N: 1, seit: 99, los: false, dran: q.dran, wartet: q.wartet && (q.rest < q.n ? 2 : 1) }; // wartet 2: er steht schon dort und wartet // schon fertig, er richtet sich nur noch auf
    if (!los) { const h = schlaege(clip(s.a), vor); return { u, k, i, s, t: vor, n, h, N: max(1, schlaege(clip(s.a), n)), seit: 99, los: false, dran: q.dran }; }
    // Meist begann die Bewegung mit dem Schritt. Wurde er unterbrochen, ist davor schon etwas getan (alt), macht er dieselbe Bewegung schon länger, zählt nur, was seither war (weg)
    const lauf = T - u.at, d = vor - 1 - (w.t - u.at), alt = max(0, d), weg = max(0, -d), c = clip(s.a), H0 = x => schlaege(c, x), h = H0(alt) + H0(lauf) - H0(weg), L = c.dur * 10; return { u, k, i, s, t: alt + lauf - weg, n, lauf, h, N: max(h, 1, H0(alt) + H0(max(lauf, n - alt + weg)) - H0(weg)), seit: h ? (lauf - (c.hit ?? 0.5) * L + 1e6 * L) % L : 99, los: true, dran: true };
  }
  return { u: null, k: -1, i: rolle === null ? 99 : R[rolle].kette.length, s: null, t: 0, n: 0, h: 0, N: 1, seit: 99, los: false };
}

// Was in einem Schritt Stück für Stück weitergeht (acht Laibe in drei Stößen): begonnen() zählt die angefangenen Schleifen, teil() die Stücke nach k von N Schleifen, imGriff() die der laufenden. Tisch und Hand rechnen damit aus derselben Quelle
export const begonnen = L => (L.los ? max(1, L.h - schlaege(clip(L.s.a), L.lauf) + floor(L.lauf / (clip(L.s.a).dur * 10)) + 1) : L.h), teil = (zahl, N, k) => Math.round(zahl * max(0, min(N, k)) / N), imGriff = (L, zahl) => { const k = begonnen(L); return L.los ? min(4, teil(zahl, L.N, k) - teil(zahl, L.N, k - 1)) : 0; };

// ---------- Zeichnen im Rahmen eines Platzes ----------
const _m = new Float32Array(16);
class Zeichner {
  constructor() { this.x = this.y = this.z = this.a = 0; }
  fuer(view, form, b, r, T, E) { this.view = view; this.form = form; this.b = b; this.r = r; this.T = T; this.E = E; return this; }
  platz([x, z, a, h]) { const { b, r } = this; this.x = b.cx + x * r.c + z * r.s; this.z = b.cz - x * r.s + z * r.c; this.y = b.y + (h || 0); this.a = a + r.yaw; this.c = cos(this.a); this.s = sin(this.a); return this; }
  frei(x, y, z, a) { this.x = x; this.y = y; this.z = z; this.a = a; this.c = cos(a); this.s = sin(a); return this; }
  welt(x, y, z) { return [this.x + x * this.c + z * this.s, this.y + y, this.z - x * this.s + z * this.c]; }
  // Teil an (x, y, z), Drehung erst um z, dann x, dann y. sx, sy, sz: Maß
  teil(name, x, y, z, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1, zufall = 0) {
    const a = this.a + ry, ca = cos(a), sa = sin(a), cx = cos(rx), sx_ = sin(rx), cz = cos(rz), sz_ = sin(rz), [X, Y, Z] = this.welt(x, y, z), m = _m;
    m[0] = (ca * cz + sa * sx_ * sz_) * sx; m[1] = cx * sz_ * sx; m[2] = (-sa * cz + ca * sx_ * sz_) * sx; m[4] = (-ca * sz_ + sa * sx_ * cz) * sy; m[5] = cx * cz * sy; m[6] = (sa * sz_ + ca * sx_ * cz) * sy; m[8] = sa * cx * sz; m[9] = -sx_ * sz; m[10] = ca * cx * sz; m[12] = X; m[13] = Y; m[14] = Z;
    this.view.group('werk:' + name, () => this.form(name), false, { cap: 16 }).putM(m, WEISS, 1, 0, zufall);
  }
  stoss(x, y, z, s, erz = 0) { const [X, Y, Z] = this.welt(x, y, z); this.E.push({ stoss: 'steinschlag', x: X, y: Y, z: Z, s, erz, dir: [this.s, 0, this.c] }); }
  // Form der Länge 1 (von 0 nach unten) von a nach b gespannt
  seil(name, [ax, ay, az], [bx, by, bz], dick = 1) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; this.teil(name, ax, ay, az, Math.atan2(-dx, -dz), Math.acos(max(-1, min(1, -dy / l))), 0, dick, l, dick); }
  // Dasselbe im Stoff der Figuren, für alles, was von Hand zu Hand geht: name aus LOADS oder TEILE, h: Zielhöhe des Griffs. Der Rahmen ist der Platz, an dem er steht oder stand (FigureView.ruht und stueck)
  last(name, h = 0.1, vis = 1, solange = null) { this.view.ruhe.push([0, name, this.x, this.y, this.z, this.a, h, this.wer, this.mass, vis, solange]); }
  // solange: [Nummer, Bewegung, sonst]: nur, solange dieser Mensch die Bewegung noch zeigt. Der Körper führt sie zu Ende, wenn die Rechnung schon weiter ist (nachlauf.js). sonst gilt, wenn ihn gerade niemand zeichnet. Ein vierter Eintrag 1 kehrt es um: erst, wenn er sie nicht mehr zeigt
  ding(name, x, y, z, ry = 0, s = 1, vis = 1, solange = null) { const [X, Y, Z] = this.welt(x, y, z); this.view.ruhe.push([1, name, X, Y, Z, this.a + ry, s, '', 1, vis, solange]); }
  dampf(nr, x, y, z, s = 1, kind = 'steam') { const [X, Y, ZZ] = this.welt(x, y, z); this.E.push({ id: this.b.id * 32 + 24 + nr, kind, x: X, y: Y, z: ZZ, s }); } // Dampf, solange es gerufen wird. nr: 0 bis 7
  funke(x, y, z, s = 0.6) { const [X, Y, ZZ] = this.welt(x, y, z); this.E.push({ stoss: 'spark', x: X, y: Y, z: ZZ, s }); }
  // Meldet jeden Zähler einmal, wenn er steigt. Bei Sichtwechsel, Laden und Vorspulen wird nichts nachgeholt
  neu(name, wert) { const M = (this.r.werk ||= new Map()), a = M.get(name); M.set(name, [wert, this.T]); return !!a && wert > a[0] && this.T - a[1] < 6 && this.T >= a[1]; }
}

// ---------- Steinbruch ----------
const KRAXE = Array.from({ length: 4 }, (_, i) => [0, 0.062 + i * (SH + 0.002), -0.085]); // Steine auf der Kraxe, von unten
const STOSS = [[-0.095, 0], [-0.095, 1], [0.095, 0], [0.095, 1]]; // die vier fertigen Steine am Boden: zwei Stöße zu zweien
const haldenplatz = i => { const e = floor(i / 12), j = i % 12, r = hash2(i, 3, 9) - 0.5; return [(1.5 - j % 4) * (ST + 0.018) + r * 0.012, 0.07 + e * SH, (floor(j / 4) - 1) * (SB + 0.022) + r * 0.016, H + r * 0.14]; }; // vier nebeneinander, drei Reihen, dann die nächste Lage
// Vier Steine gleiten aus der Kraxe an ihren Platz, während er sie kippt. von = wo sie eben noch lagen, in Weltkoordinaten
function bruchhalde(Z, b, w) {
  const n = b.pile, T = Z.T, alt = Z.r.stapel; let q = alt; if (!q || q.n !== n) { const kam = q && n > q.n && T - q.T < 6 && T >= q.T; q = Z.r.stapel = { n, ab: kam ? q.n : n, t: T, T, von: null }; if (kam) for (const id of b.ws || []) { const u = w.unit(id); if (u?.anim === 'setz') q.von = [u.x - sin(u.yaw) * 0.2, u.z - cos(u.yaw) * 0.2]; } } q.T = T;
  const f = q.von ? klemm((T - q.t) / 3.5) : 1, dx = q.von ? q.von[0] - Z.x : 0, dz = q.von ? q.von[1] - Z.z : 0, vx = dx * Z.c - dz * Z.s, vz = dx * Z.s + dz * Z.c;
  for (let i = 0; i < n; i++) { let [x, y, z, a] = haldenplatz(i); if (i >= q.ab && f < 1) { const k = weich(f * 1.25 - 0.08 * (i - q.ab)), h = 0.12 + (i - q.ab) * SH; x = vx + (x - vx) * k; z = vz + (z - vz) * k; y = h + (y - h) * k + 0.05 * sin(PI * k); a = H + (a - H) * k; } Z.teil('stein', x, y, z, a, 0, 0, 1, 1, 1, hash2(i, 5, 2)); }
}
function kraxe(Z, x, y, z, ry, n) { Z.teil('kraxe', x, y, z, ry); for (let i = 0; i < n; i++) { const [a, h, c] = KRAXE[i]; Z.teil('stein', x + a * cos(ry) + c * sin(ry), y + h, z - a * sin(ry) + c * cos(ry), ry + (i % 2 ? 0.05 : -0.04), 0, 0, 1, 1, 1, i * 0.2); } }
const HAND = [[0.45, 0.026, 0.135, 0.305], [0.57, 0.075, 0.38, 0.33], [0.69, 0.265, 0.29, 0.21], [0.77, 0.272, 0.18, 0.19], [1, 0.272, 0.18, 0.19]];
export const bahn = f => { let i = 1; while (i < HAND.length - 1 && HAND[i][0] < f) i++; const [a, ...p] = HAND[i - 1], [b, ...q] = HAND[i], k = klemm((f - a) / (b - a)); return p.map((v, j) => v + (q[j] - v) * k); };
function bruchstelle(Z, at, L, name) {
  Z.platz(at); const { wand, absatz, zurueck, kraxe: kr } = BRUCH, { i, t, h, N, seit } = L, mitte = 0.37 - zurueck, jetzt = L.los && L.s?.bild, W0 = wand + BT / 2 + 0.012, W1 = 0.365, yA = absatz + 0.004;
  // Keile: liegen am Absatz, werden einer nach dem anderen in die Fuge gesetzt und fallen heraus, wenn der Block kommt
  const NK = 3, gesetzt = i === 0 ? min(NK, floor(h * NK / N + 1e-6) + (L.los ? 1 : 0)) : i === 1 ? NK : 0, frei = i === 1 && h >= N ? klemm(seit / 2.5) : i === 1 ? 0 : 1;
  for (let j = 0; j < NK; j++) {
    const x = (j - 1) * 0.07, ganz = i === 1 || (i === 0 && floor(h * NK / N + 1e-6) > j), tief = ganz ? (i === 0 && floor(h * NK / N + 1e-6) === j + 1 ? 0.035 + 0.05 * klemm(seit / 0.8) : 0.085) : 0.035;
    if (j < gesetzt && !(i === 1 && frei > 0)) Z.teil('keil', x, absatz - tief, 0.385, 0, 0, (j - 1) * -0.05); else { const f = i === 1 ? frei : 1; Z.teil('keil', x + (0.30 + j * 0.05 - x) * f, (absatz - 0.03) * (1 - f * f) + 0.018 * f, 0.385 + (0.12 + j * 0.05 - 0.385) * f, 0.5 * j * f, H * f, 0); }
  }
  // Riss und Block
  if (i === 1) {
    const los = h / N, y1 = yA + BH + 0.004; if (h > 0 && h < N) { const k = klemm(0.35 + los * 0.9); Z.teil('riss', 0, y1, wand - 0.004, 0, 0, 0, BB * 1.06 * k, 1, 1); if (los > 0.35) for (const s of [-1, 1]) Z.teil('riss', s * BB * 0.52, yA + BH / 2, wand - 0.004, 0, 0, H, BH * k, 1, 1); }
    const vor = h >= N ? 1 : los > 0.5 ? 0.13 * (h - floor(N / 2)) / max(1, N - floor(N / 2)) + (seit < 3 ? 0.03 * (1 - seit / 3) * sin(seit * 3) : 0) : 0; if (vor > 0) { const k = h >= N ? 0.13 + 0.87 * weich(seit / 4) : vor; Z.teil('roh', 0, yA, W0 + (W1 - W0) * k, 0.03 * k, -0.03 * k, 0); }
    if (jetzt && Z.neu(name + 'b', h) && h > 0) Z.stoss(0, 0.34, wand - 0.02, h >= N ? 1.3 : 0.6);
  } else Z.neu(name + 'b', 0);
  if (i === 2) { // Er tritt zurück, der Block kippt über die Kante und schlägt vor ihm auf
    const f = klemm(t / 3.6), g = f * f; Z.teil('roh', 0, max(0, yA * (1 - g)), W1 + (mitte - W1) * weich(f * 1.15), 0.03, -0.55 * sin(PI * min(1, f * 1.02)) * (1 - 0.3 * f), 0); if (Z.neu(name + 'f', f >= 1 ? 1 : 0)) Z.stoss(0, 0.03, mitte, 1.6);
  } else Z.neu(name + 'f', 0);
  if (i === 3) { // Spalten: Riss, zwei Hälften, dann wird aus jeder Hälfte ein Stoß von zwei Steinen
    const p = h / N, weg = p >= 0.45 ? 0.022 + 0.018 * klemm(seit / 1.5) : 0; if (p < 0.45) { Z.teil('roh', 0, 0, mitte, 0.03); if (h) Z.teil('riss', 0, BH + 0.001, mitte, H, 0, 0, BT * 0.96, 0.6, 1); }
    else for (const [s, ab] of [[-1, 0.74], [1, 1]]) if (p >= ab - 1e-6) for (const [x, e] of STOSS) { if (x * s > 0) Z.teil('stein', x * 1.05, e * SH, mitte + 0.008 * s, 0.06 * s * (e ? 1 : -0.6)); } else Z.teil('haelfte', s * (BB * 0.24 + weg), 0, mitte, 0.05 * s + 0.03, 0, -0.05 * s * weg / 0.04);
    if (jetzt && Z.neu(name + 's', h) && h > 0) Z.stoss(0, BH, mitte, 0.75);
  } else Z.neu(name + 's', 0);
  // Aufladen: je Griff zwei Steine. Sie gehen mit der linken Hand vom Boden an den Fuß, dort steht die Kraxe (Stellen und Zeiten der Hand wie in ernten(), figures/arbeit-griff.js)
  let auf = 0; if (i === 4) { const D = clip('ernten').dur * 10; for (let j = 0; j < 4; j++) {
    const nr = floor(j * N / 4) + 1, q = STOSS[[1, 0, 3, 2][j]], oben = j % 2 ? 0 : SH, f = h > nr ? 1 : h === nr ? 0.45 + seit / D : 0; if (f >= 0.80) { auf++; continue; }
    if (f <= 0.45) { Z.teil('stein', q[0] * 1.05, q[1] * SH, mitte + 0.008 * Math.sign(q[0]), 0.06 * Math.sign(q[0]) * (q[1] ? 1 : -0.6)); continue; }
    const [x, y, z] = bahn(f), k = weich((f - 0.45) / 0.14), g = weich((f - 0.68) / 0.12), y0 = q[1] * SH, u = KRAXE[j][1]; Z.teil('stein', q[0] + (x - q[0]) * k + (kr - x) * g, (y0 + (y - 0.07 + oben - y0) * k) * (1 - g) + u * g, (mitte + (z - zurueck - mitte) * k) * (1 - g) + -0.02 * g, 0.4 * sin(PI * k));
  } }
  if (i === 5) auf = 4;
  // Die Kraxe steht an ihrem Platz, solange er sie nicht trägt oder anderswo abgestellt hat
  const c = L.u?.carry, unterwegs = c === 'kraxe' || c === 'stone', da = L.u && abgestellt(L.u); if (!unterwegs && !da && i !== 6) kraxe(Z, kr, 0, -0.105, PI, auf);
  // Gezähe, das gerade keiner führt, lehnt neben der Wand
  if (!(i === 1 && L.los)) Z.teil('haue', -0.43, 0, 0.40, -0.25, 0.30, 0); if (!((i === 0 || i === 3) && L.los)) Z.teil('schlegel', -0.50, 0, 0.36, 0.2, 0.34, 0);
  Z.teil('krug', -0.33, 0, -0.12, name.charCodeAt(0), 0, 0, 0.72, 0.72, 0.72);
}

// Auch bei vollem Lager kann gerade jemand am Platz arbeiten. Das Werkstück
// dieser Nebenarbeit steht nicht in der laufenden Produktionskette.
export function nebenarbeit(w, b, a) {
  for (const id of b.ws || []) { const u = w.unit(id); if (u?.inb === b.id && u.anim === a && nebenbei(u)) return u; }
  return null;
}

// ---------- Eisengrube ----------
const brocken = (Z, x, y, z, r, i) => Z.teil(i % 3 ? 'brocken' : 'brocken2', x, y - r * 0.12, z, i * 2.4, 0, 0, r, r * 0.92, r, hash2(i, 4, 6));
// Erzhalde: je Eisen drei Brocken, unten breit, oben schmal
const ERZPLATZ = Array.from({ length: 48 }, (_, i) => { const [von, n, R, y] = i < 24 ? [0, 24, 0.40, 0.05] : i < 38 ? [24, 14, 0.27, 0.13] : [38, 10, 0.15, 0.21], k = i - von, a = k * 2.39996, r = R * Math.sqrt((k + 0.4) / n); return [cos(a) * r, y, sin(a) * r * 0.86, 0.105 + 0.045 * hash2(i, 1, 8)]; });
function erzkorb(Z, x, z, voll) { Z.teil('korb', x, 0, z); for (let i = 0; i < voll; i++) brocken(Z, x + [-0.05, 0.05, 0, 0.01][i], i === 3 ? 0.13 : 0.085, z + [0.025, 0.03, -0.05, 0][i], 0.085, i); }
// Der Haspler kippt zwei Kübel je Eisen. Was er kippt, liegt mit dem Guss da, nicht erst, wenn die Rechnung das Eisen bucht: nach dem ersten ein Brocken, mit dem zweiten alle drei
const gekippt = L => { const i = L.i, guss = L.los && L.h > 0; return !L.u ? 0 : bucht(L.u) ? 3 : i === 2 ? +guss : i > 2 && i < 7 ? 1 : i === 7 ? (guss ? 3 : 1) : 0; };
function erzhalde(Z, b, B) {
  const n = min(48, b.pile * 3 + gekippt(B)), T = Z.T, alt = Z.r.stapel; let q = alt; if (!q || q.n !== n) q = Z.r.stapel = { n, ab: q && n > q.n && T - q.T < 6 && T >= q.T ? q.n : n, t: T, T }; q.T = T; const f = (T - q.t) / 4;
  for (let i = 0; i < n; i++) { const [x, y, z, r] = ERZPLATZ[i], k = i >= q.ab ? weich(f - 0.15 * (i - q.ab)) : 1; if (k > 0) brocken(Z, x * (1 + 0.5 * (1 - k)) - 0.25 * (1 - k), y + 0.22 * (1 - k), z, r, i); } // rollt an seinen Platz
}
const GRUBENBILD = {
  // Haspel nach dem Mann an der Kurbel
  antrieb(w, b, T, r) {
    const G = gewerkVon(w, b), L = lage(w, b, G, 1, T), i = L.i % 5, c = L.u?.carry, W = r.work?.a === undefined ? { a: 0, y: 0, haengt: true } : r.work; if (!L.u) return Object.assign(W, { a: 0, y: 0, haengt: true });
    const D = clip('kurbeln').dur * 10, m = max(1, L.n / D), dreht = (i === 0 || i === 4) && L.i < 10, f = dreht ? klemm(kurbelwinkel(L.t / D) / (2 * PI * m)) : 0; W.y = L.i >= 10 ? 0 : i === 0 ? f : i === 4 ? 1 - f : 1; W.a = dreht && L.los ? kurbelwinkel(L.lauf / D) * (i ? -1 : 1) : 0; W.haengt = !(c === 'eimer' || c === 'eimerVoll') && !abgestellt(L.u); W.voll = i < 2; return W;
  },
  zeichne(Z, b, G, w, T) {
    const P0 = G.platz, A = lage(w, b, G, 0, T), C = lage(w, b, G, 2, T), traegt = L => L.u?.carry === 'erz' || L.u?.carry === 'korb' || !!(L.u && abgestellt(L.u));
    // Hauer: Brocken fallen vor die Wand, kommen in den Korb und auf den Klotz
    Z.platz(P0.wandA); const lose = A.i === 0 ? min(4, floor(4 * A.h / A.N + 1e-6)) : A.i === 1 && A.h < 1 ? 4 : 0; for (let i = 0; i < lose; i++) brocken(Z, [0.02, -0.09, 0.10, 0.0][i], 0, [0.33, 0.37, 0.39, 0.42][i], 0.1 + 0.02 * (i % 2), i + 3);
    if (A.i === 0 && A.los) { if (Z.neu('Ab', A.h) && A.h) Z.stoss(0, 0.34, 0.46, 0.7, 1); } else Z.neu('Ab', 0);
    if (!(A.i === 0 && A.los)) Z.teil('haue', -0.36, 0, 0.32, -0.3, 0.30, 0);
    if (!traegt(A)) { if (A.i <= 2 || A.i >= 7) { Z.platz(P0.korbA); erzkorb(Z, 0, 0.255, A.i === 2 || (A.i === 1 && A.h > 0 && A.seit > 5) ? 4 : 0); } else if (A.i >= 3 && A.i <= 5) { Z.platz(P0.klotzS); erzkorb(Z, 0, 0.255, A.i === 4 ? 2 : 4); } }
    if (A.i === 4) { Z.platz(P0.klotz); brocken(Z, 0, 0.315, 0.37, 0.13 - 0.03 * A.h / A.N, 1); if (A.los && Z.neu('Ak', A.h) && A.h) Z.stoss(0, 0.36, 0.37, 0.5, 1); } else Z.neu('Ak', 0);
    const scheidet = nebenarbeit(w, b, 'hammer');
    if (scheidet && A.i !== 4) brocken(Z.platz(P0.klotz), 0, 0.315, 0.37, 0.12, 1);
    if (!scheidet && !(A.i === 4 && A.los)) { Z.platz(P0.klotz); Z.teil('schlegel', -0.24, 0, 0.34, 0.6, 0.30, 0); }
    // Schlepper: Der Hunt rollt vor ihm in den Berg und hinter ihm wieder heraus, immer eine Armlänge von ihm entfernt
    const u = C.u, am = u && (u.carry === 'schub' || u.carry === 'seil'); let z = P0.gleis[1] - GRUBE.hunt; if (am && u.inb === b.id) { const a = Z.view.alpha || 0, x = u.ox + (u.x - u.ox) * a, y = u.oz + (u.z - u.oz) * a, dx = x - b.cx, dz = y - b.cz; z = min(z, dx * Z.r.s + dz * Z.r.c - GRUBE.hunt); }
    Z.platz([GRUBE.gleis, z, 0]); if (z > -0.3) { Z.teil('hunt', 0, 0.035, 0); const voll = u?.carry === 'seil' || C.i === 2 ? 1 : C.i === 3 ? 1 - C.h / C.N : 0; if (voll > 0.01) for (let i = 0; i < 9; i++) brocken(Z, [-0.09, 0.08, -0.01, 0.09, -0.08, 0.02, -0.06, 0.07, 0][i], 0.10 + 0.13 * voll + (i > 5 ? 0.05 * voll : 0), (floor(i / 2) - 2) * 0.1, 0.13, i + 5); }
    if (!traegt(C) && C.i !== 5) { Z.platz(P0.korbC); erzkorb(Z, 0, 0.255, C.i === 3 ? floor(4 * C.h / C.N + 1e-6) : C.i === 4 ? 4 : 0); }
    erzhalde(Z.platz([...GRUBE.halde, 0]), b, lage(w, b, G, 1, T)); tragkraxe(Z, b, G, w);
  },
};
// ---------- Tafel der Betriebe ----------
// Die Kraxen derer, die ohne Karren zum Lager tragen. Jede steht an ihrem Platz (trage in js/data/gewerke.js), einen Schritt hinter dem, der sie dort abgesetzt hat, bis er sie wieder holt
function tragkraxe(Z, b, G, w) {
  (G.trage || []).forEach(([p], i) => { for (const id of b.ws || []) { const u = w.unit(id); if (u && u.wi === i && !amWerk(u) && (u.carry === G.holMit || u.carry === 'stone' || u.carry === 'iron' || abgestellt(u))) return; } kraxe(Z.platz(G.platz[p]), 0, 0, -0.105, 0, 0); });
}
const BILDER = {
  ...HANDWERKSBILD, ...DIENSTBILD,
  ironmine: GRUBENBILD,
  quarry: { halde: 1, antrieb: () => 0, zeichne(Z, b, G, w, T) { for (const [i, n] of ['A', 'B', 'C'].entries()) bruchstelle(Z, G.platz['wand' + n], lage(w, b, G, i, T), n); bruchhalde(Z.platz([...BRUCH.halde, 0]), b, w);
    tragkraxe(Z, b, G, w);
  } },
};
const formen = {}, Z = new Zeichner();
// Was jemand auf dem Weg abgestellt hat (Mittag, Regen, Feierabend), steht dort, bis er es wieder aufnimmt
const STEHT = { korb: Z => erzkorb(Z, 0, 0.27, 0), erz: Z => erzkorb(Z, 0, 0.27, 4), kraxe: Z => kraxe(Z, 0, 0, -0.105, 0, 0), stone: (Z, n) => kraxe(Z, 0, 0, -0.105, 0, min(4, n)), iron: (Z, n) => { kraxe(Z, 0, 0, -0.105, 0, 0); for (let i = 0; i < min(9, n * 3); i++) brocken(Z, (i % 3 - 1) * 0.055, 0.07 + floor(i / 3) * 0.06, -0.195 + (i % 2 - 0.5) * 0.06, 0.13, i); } };
// In den Werkstätten und überall, wo STEHT nichts Eigenes nennt, ist es dieselbe Last wie in der Hand, dort, wo setz sie hinstellt. Glühendes Eisen wird dabei kalt. kalt: seit wann es liegt, nur fürs Auge
const ERKALTET = [[25, 'glut'], [70, 'stabrot'], [Infinity, 'stab']];
function abstellgut(Z, b, w) {
  if (DIENSTBILD[b.t]) { if (!DIENSTBILD[b.t].draussen || b.t === 'woodcutter') abgelegtes(Z, b, gewerkVon(w, b), w); return; }
  const werk = !!HANDWERK[b.t]; let glut = 0; for (const id of b.ws || []) {
    const u = w.unit(id), o = u && (!u.carry || inDenArmen(u)) && abgestellt(u); if (!o) continue; Z.frei(o.x, werk ? b.y : w.hAt(o.x, o.z), o.z, o.a ?? u.sd * 6);
    const s = HOFBILDER[b.t] ? HOFSTEHT[o.last] : STEHT[o.last] || HOFSTEHT[o.last]; // Erntekorb oder Erzkorb?
    if (!werk && s) { s(Z, o.n, o, u); continue; } const h = ablage(w, b, o.x, o.z); if (o.last !== 'glut' && o.last !== 'stab') { Z.last(hoflast(u, o.last), h); continue; } glut = 1; const t = (Z.r.kalt ??= Z.r.glueht ? Z.T : -Infinity); Z.last(ERKALTET.find(([n]) => Z.T - t <= n)[1], h);
  } if (!glut) Z.r.kalt = undefined; if (werk) Z.r.glueht = (b.ws || []).some(id => w.unit(id)?.carry === 'glut');
}
export const mitBild = (w, b) => { const B = BILDER[b.t] || HOFBILDER[b.t]; return B && gewerkVon(w, b) ? B : null; };
// Jedes Bild je sichtbarem, fertigem Betrieb. form: macht aus einem Mesher die Form einer Gruppe (buildings.js)
export function werkstuecke(view, b, r, T, E, form) {
  const w = view.world, B = mitBild(w, b); if (!B || b.burn > 0.4) return; view.ruhe ||= []; const u = w.unit(b.ws?.[0]); Z.wer = JOB_KIND[b.t]; Z.mass = 0.92 + 0.13 * ((u ? u.sd ?? hash2(u.id, 3, 5) : 0.5) * 7.77 % 1); B.zeichne(Z.fuer(view, bauer(form), b, r, T, E), b, gewerkVon(w, b), w, T); abstellgut(Z, b, w); B.frei?.(Z, b, w);
}

// Was seine Leute draußen abgelegt haben, auch wenn der Hof selbst nicht im Bild ist
export function unterwegs(view, b, r) { const w = view.world, B = mitBild(w, b); if (!B?.draussen) return; view.ruhe ||= []; const u = w.unit(b.ws?.[0]); if (!u) return; Z.wer = JOB_KIND[b.t]; Z.mass = 0.92 + 0.13 * ((u.sd ?? hash2(u.id, 3, 5)) * 7.77 % 1); B.draussen(Z.fuer(view, null, b, r, 0, []), b, gewerkVon(w, b), w); }

// Nach den Leuten, solange die Figurenansicht offen ist (js/stage.js): was in den Werkstätten liegt und steht
export const dabei = (mem, S) => { if (!S) return true; const m = mem.get(S[0]); return m ? (m.an === S[1]) !== !!S[3] : S[2]; };
export function hingestellt(stage) { const L = stage.buildings.ruhe, F = stage.figs; if (!L) return; for (const [ding, name, x, y, z, a, h, wer, mass, vis, solange] of L) if (dabei(stage.mem, solange)) ding ? F.stueck(name, x, y, z, a, h, 0.37, vis) : F.ruht(wer, name, h, x, y, z, a, mass, 0.37, vis); L.length = 0; }
const bauer = form => name => (formen[name] ||= form(werkform(name)));
// Der Betrieb ist nicht im Bild, aber wer weit draußen arbeitet, hat dort vielleicht etwas abgestellt: der Setzling des Försters, der Korb des Fischers (weit: 1 in der Tafel)
export function draussen(view, b, r, T, E, form) { abstellgut(Z.fuer(view, bauer(form), b, r, T, E), b, view.world); mitBild(view.world, b).frei?.(Z, b, view.world); }
