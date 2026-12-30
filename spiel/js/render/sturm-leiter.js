// Sturm auf die Mauer: Leitern (Aufrichten, Durchbiegen, Umstoßen, Liegen), Stürze, Ebenhoch mit Fallbrücke, Mauersteiger mit Wurfhaken, Ordnung im Gedränge auf dem Wehrgang.
// Die Simulation bleibt unberührt. Sie rechnet Kletternde auf einer geraden Linie durch den Stein und lässt Herabgeworfene sofort am Boden stehen, darum bekommt hier jede betroffene Figur ihre eigene Lage im Bild:
// FigureView.lagen (Schlüssel o.id) ersetzt Ort, Blick und Bewegung, gemeldet und beschnitten wird weiter in js/stage.js. Fällt der Baustein aus, zeichnet die Bühne alles wie zuvor.
// Maß an jeder Mauerkante: o = Abstand nach außen ab der Kachelkante (negativ = auf dem Wehrgang), n = Richtung nach außen. Zeiten in Sekunden, Fallbeschleunigung 10 Kacheln/s².
// Aufbau: 1. Maße und Teile  2. Leiter  3. Sturz  4. Ebenhoch  5. Seil des Mauersteigers  6. Modul: Takt, Figuren, Gedränge, Ereignisse, Zeichnen
import { ZINNE } from './masse.js';
import { Vector3 } from '../../lib/three.webgpu.js';
import { LAY, lin } from './kit.js';
import { FX } from './fx.js';
import { EXTRA } from './figures.js';
import { TRITT, haengt, SEILWAND, SEILHAND, STURZ, sturzPhase, sturzBecken } from './figures/clips.js';
import { ANIM } from '../data/kinds.js';
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { NO_DECK } from '../sim/nav.js';
import { hash2 } from '../core/rng.js';
import { ort } from './nachlauf.js';

const KOERPER = { x: 0, y: 0, z: 0 };
const { sin, cos, tan, abs, min, max, sqrt, hypot, atan2, exp, floor, ceil, round, PI } = Math, TAU = PI * 2, G = 10;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = t => { t = cl(t, 0, 1); return t * t * (3 - 2 * t); }, weg = (a, b) => { let d = (b - a) % TAU; if (d > PI) d -= TAU; if (d < -PI) d += TAU; return d; };
const DX = [0, 1, 0, -1], DZ = [1, 0, -1, 0], AUSSEN = 2; // Richtungen und Kantenart wie in walls.js

// ---------- 1. Maße und Teile ----------
const HOLZ = lin('#b8996c'), SPROSSE = lin('#9a7950'), SEIL = { c: lin('#b5a072'), lay: LAY.CLOTH }, HANF = lin('#7a5c36'), EISEN = { c: lin('#3b3d42'), lay: LAY.METAL }, TUCH = { c: [0.94, 0.93, 0.9], lay: LAY.CLOTH, team: 1 };
const STK = 0.81, KOPF = 1.0, WL = 0.195, WO = 0.15; // ein Leiterstück hat drei Sprossen; halbe Breite unten und in der Zinnenlücke
const ton = (m, c, a = 0.8, b = 0.4) => { const f = a + b * m.rnd(), g = (m.rnd() - 0.4) * 0.12; return [c[0] * f * (1 - g), c[1] * f, c[2] * f * (1 + g * 1.5)]; }; // jede Stange verwittert für sich, mal warm, mal grau
// Steckleiter: gleiche Stücke mit Eisenmanschette am Stoß. So bleibt der Sprossenabstand auf jeder Mauer gleich, und die Leiter kann sich durchbiegen
function leiterstueck(m) {
  for (const s of [-1, 1]) { m.beam(s * WL, -0.012, 0, s * WL, STK + 0.012, 0, 0.07, { c: ton(m, HOLZ), lay: LAY.TIMBER }); m.box(s * WL, -0.045, 0, 0.088, 0.09, 0.088, { ...EISEN, skip: '.' }); }
  for (let i = 0; i < 3; i++) { const y = 0.135 + 0.27 * i; m.beam(-WL - 0.045, y, 0.004, WL + 0.045, y, 0.004, 0.046, { c: ton(m, SPROSSE), lay: LAY.TIMBER }); for (const s of [-1, 1]) m.box(s * WL, y - 0.035, 0, 0.082, 0.07, 0.082, { ...SEIL, c: ton(m, SEIL.c), skip: '.' }); }
}
// Stück an der Bruchstelle: ein Holm abgesplittert, eine Sprosse fehlt, eine hängt nur noch an einer Seite
const LATTEN = [[1.9, 1.85, 1.75], [1.5, 1.4, 1.3]]; // Tönung des Balkenmodells aus fx.js
const ROH = lin('#d9bb88');
function leiterbruch(m) {
  const t = { lay: LAY.TIMBER }, spitz = (x, y, h, dx) => m.beam(x, y - 0.03, 0, x + dx, y + h, 0.01, 0.052, { ...t, c: ton(m, ROH), tw: 0.022 });
  m.beam(-WL, -0.012, 0, -WL, STK * 0.72, 0, 0.07, { ...t, c: ton(m, HOLZ) }); spitz(-WL - 0.015, STK * 0.72, 0.2, 0.02); spitz(-WL + 0.018, STK * 0.72, 0.11, -0.02); m.beam(WL, -0.012, 0, WL, STK * 0.38, 0, 0.07, { ...t, c: ton(m, HOLZ) }); spitz(WL + 0.012, STK * 0.38, 0.26, -0.035); spitz(WL - 0.016, STK * 0.38, 0.12, 0.03);
  for (const s of [-1, 1]) m.box(s * WL, -0.045, 0, 0.088, 0.09, 0.088, { ...EISEN, skip: '.' }); m.beam(-WL - 0.045, 0.135, 0.004, WL + 0.045, 0.135, 0.004, 0.046, { c: ton(m, SPROSSE), ...t }); m.beam(-WL - 0.045, 0.405, 0.004, WL * 0.55, 0.27, 0.03, 0.046, { c: ton(m, SPROSSE), ...t }); for (const s of [-1, 1]) m.box(s * WL, 0.1, 0, 0.082, 0.07, 0.082, { ...SEIL, c: ton(m, SEIL.c), skip: '.' }); m.box(-WL, 0.37, 0, 0.082, 0.07, 0.082, { ...SEIL, skip: '.' });
}
// Kopf: nur eine Sprosse, darüber freie Holme, zwischen denen man hindurchsteigt. Haken greifen hinter die Brüstung, Bänder und Wimpel in Herrschaftsfarbe zeigen die Leiter von weitem
function leiterkopf(m) {
  const t = { lay: LAY.TIMBER }; for (const s of [-1, 1]) {
    m.beam(s * WL, -0.012, 0, s * WO, 0.2, 0, 0.07, { ...t, c: ton(m, HOLZ) }); m.beam(s * WO, 0.19, 0, s * WO, KOPF, 0, 0.056, { ...t, c: ton(m, HOLZ) }); m.box(s * WL, -0.045, 0, 0.088, 0.09, 0.088, { ...EISEN, skip: '.' });
    m.beam(s * WO, 0.17, -0.02, s * WO, 0.20, -0.30, 0.035, EISEN); m.beam(s * WO, 0.21, -0.29, s * WO, 0.06, -0.33, 0.032, EISEN); m.box(s * WO, 0.66, 0, 0.078, 0.17, 0.078, { ...TUCH, skip: '.' }); m.box(s * WO, 0.88, 0, 0.078, 0.06, 0.078, { ...TUCH, skip: '.' });
  }
  m.beam(-WL - 0.02, 0.1, 0.004, WL + 0.02, 0.1, 0.004, 0.046, { c: ton(m, SPROSSE), ...t }); const n = 4, x = u => -WO - 0.03 - u * 0.36, h = u => 0.085 * (1 - 0.85 * u), V = (u, k) => new Vector3(x(u), KOPF - 0.12 + k * h(u), 0.01), o = { ...TUCH, noAO: true, sway: p => min(1, max(0, -p.x - WO) / 0.36) * 0.5 };
  for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n; m.quad(V(b, -1), V(a, -1), V(a, 1), V(b, 1), o); m.quad(V(a, -1), V(b, -1), V(b, 1), V(a, 1), o); } // Wimpel am linken Holm
}
// Dunkler Hanf: auf hellem Kalkstein wäre ein helles Seil unsichtbar
const seilstueck = m => { m.push(); m.rotX(PI / 2); for (let i = 0; i < 4; i++) m.cyl(0, i / 4, 0, 1, 1, 0.25, 5, { c: i & 1 ? HANF : HANF.map(v => v * 1.35), lay: LAY.CLOTH, noAO: true, uvR: 1, skip: 't' }); m.pop(); };
// Wurfhaken: drei Krallen, Öse oben, Schaft entlang −y
function wurfhaken(m) {
  m.beam(0, 0.02, 0, 0, -0.17, 0, 0.036, EISEN); m.box(0, -0.02, 0, 0.085, 0.09, 0.085, { ...TUCH, skip: '.' }); { const n = 5, V = (i, s) => new Vector3(0.03 * sin(i * 1.4) + s * 0.055, -0.02 - 0.1 * i, 0.27 + 0.02 * (i & 1)), o = { ...TUCH, noAO: true, sway: p => min(1, max(0, -p.y) / 0.5) * 0.35 }; m.quad(new Vector3(-0.05, 0.03, 0.03), new Vector3(0.05, 0.03, 0.03), V(0, 1), V(0, -1), o); for (let i = 0; i < n; i++) { m.quad(V(i, -1), V(i, 1), V(i + 1, 1), V(i + 1, -1), o); m.quad(V(i, 1), V(i, -1), V(i + 1, -1), V(i + 1, 1), o); } } // Band in Herrschaftsfarbe fällt über die Brüstung nach außen
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5, c = cos(a), s = sin(a); m.beam(0, -0.16, 0, c * 0.1, -0.2, s * 0.1, 0.032, EISEN); m.beam(c * 0.1, -0.205, s * 0.1, c * 0.135, -0.1, s * 0.135, 0.028, { ...EISEN, tw: 0.02 }); } }

// Lagen als 3x4-Matrix, zeilenweise: Spalten x, y, z, Ort
const M4 = new Float64Array(12);
const lage = (xx, xy, xz, yx, yy, yz, zx, zy, zz, px, py, pz) => { M4[0] = xx; M4[1] = yx; M4[2] = zx; M4[3] = px; M4[4] = xy; M4[5] = yy; M4[6] = zy; M4[7] = py; M4[8] = xz; M4[9] = yz; M4[10] = zz; M4[11] = pz; return M4; };
// Lage M4 um die Hochachse durch (px, pz) drehen und versetzen
const dreheLage = (g, px, pz, dx, dy, dz) => { const c = cos(g), s = sin(g); M4[3] -= px; M4[11] -= pz; for (let i = 0; i < 4; i++) { const x = M4[i], z = M4[8 + i]; M4[i] = x * c + z * s; M4[8 + i] = z * c - x * s; } M4[3] += px + dx; M4[7] += dy; M4[11] += pz + dz; return M4; };
// Seil von a nach b (Einheitsstück entlang z), Halbmesser r
function zieh(S, ax, ay, az, bx, by, bz, r) { const x = bx - ax, y = by - ay, z = bz - az, l = hypot(x, y, z) || 1e-4, h = hypot(x, z), ux = h > 1e-4 ? z / h : 1, uz = h > 1e-4 ? -x / h : 0; S.stueck('steigseil', lage(ux * r, 0, uz * r, y * uz / l * r, (z * ux - x * uz) / l * r, -y * ux / l * r, x, y, z, ax, ay, az)); }

// Gezeichnete Mauer (js/render/mauer-wuchs.js): Kante der Kachel i zur Nachbarkachel g hin -> [x, z, nach außen x, z]. Ohne sie gilt das Raster
const W4 = [0, 0, 0, 0], wand = (M, i, g) => { const N = M.w.N, x = i % N, z = (i / N) | 0, a = g % N, b = (g / N) | 0, V = M.st.walls; if (V?.davor) return [...V.davor(x, z, a, b, 0, W4)]; return [(x + a + 1) / 2, (z + b + 1) / 2, a - x, b - z]; };
const krone = (M, x, z) => (M.st.walls?.aufMauer?.(x, z, W4) ? [W4[0], W4[1]] : [x, z]), kachel = (M, x, z) => { const k = M.st.walls?.kachelBei?.(x, z, W4) ?? -1; return k >= 0 ? k : M.w.idx(x, z); }; // Rasterpunkt der Krone im Bild; Mauerkachel unter einem Punkt im Bild
// Kante der Kachel i in Richtung d: Mitte der Außenkante und Höhe der Brüstung in der Zinnenlücke (0 = offene Kante). null = dort geht es weiter
function kante(M, i, d) {
  const w = M.w, N = w.N, x = i % N, z = (i / N) | 0, j = i + DX[d] + DZ[d] * N, D = w.nav.deck; if (D[i] <= NO_DECK || w.nav.deckStep(i, j)) return null; let sims = 0;
  if (w.wk[i]) { const e = (M.st.walls?.cls[i] >> (4 * d)) & 15; if (!e) return null; if (e === AUSSEN) sims = w.wk[i] === 3 ? 0.23 : 0.4; } else { const b = w.bld(w.occ[i]); if (!b || b.t === 'stairs') return null; sims = 0.22; }
  const [kx, kz, nx, nz] = wand(M, i, j); return { d, nx, nz, x: kx, z: kz, sims, deck: D[i], j };
}

// ---------- 2. Leiter ----------
const HUB = 1.0, AUFSCHLAG = 2.2, OFFEN = 2.45, KIPP = 5; // Aufrichten: ab HUB schwingt sie hoch, bei AUFSCHLAG liegt sie an, ab OFFEN lässt die Simulation klettern. KIPP = Zug der Schwere beim Umfallen
const GRIFF = TRITT * 1.5; // die Simulation jagt die Leute in anderthalb Sekunden hinauf: drei statt zwei Sprossen je Zyklus, sonst zappeln die Arme
const LOS = -0.175; // 10 Grad hinter der Senkrechten lassen die Kletternden los
const hupf = (x, t, h) => (x > 0 && x < t ? 4 * h * (x / t) * (1 - x / t) : 0);
class Leiter {
  constructor(M, l) {
    const w = M.w, N = w.N, i = l.tz * N + l.tx, [kx, kz, nx, nz] = wand(M, i, l.z * N + l.x), hoch = w.wk[i] !== 2; this.raster = { x: (l.x + l.tx + 1) / 2, z: (l.z + l.tz + 1) / 2, nx: l.x - l.tx, nz: l.z - l.tz }; Object.assign(this, { M, id: l.id, i, g: l.z * N + l.x, pl: l.pl, nx, nz, kx, kz, rnd: hash2(l.id, 1, 1), deck: w.nav.deck[i], art: 'auf', t: 0, last: 0, bieg: 0, bv: 0, wank: 0, last_: 0, tritt: 0, seite: 0, bruch: null, om: 0, ab: 0, dreh: 0, dz: 0, sink: 0, x: 0, y: 0, z: 0, laden: 1, zahl: 0, nach: 0, auf: null, s: 0, traf: 0, wucht: 0, bleibt: 20, weg: false, a0: 0, hilfe: null });
    this.T = this.deck + (hoch ? 0.23 : 0.4); let df = 1; for (let k = 0; k < 3; k++) { this.y = M.H(kx + nx * df, kz + nz * df); df = cl((this.T - this.y) * 0.296, 0.45, 1.35); } this.df = df; this.x = kx + nx * df; this.z = kz + nz * df; this.y = M.H(this.x, this.z); const H = this.T - this.y;
    this.a = atan2(df - 0.05, H); this.Sc = hypot(H, df - 0.05);
    // Keep the hook just above the cap and the last full rung under the climber.
    this.Lg = this.Sc + KOPF - 0.13; this.n = max(1, round((this.Lg - KOPF) / STK)); this.k = (this.Lg - KOPF) / (this.n * STK); this.s1 = this.Sc - 0.27 / cos(this.a); this.phi = 0; this.boden = this.winkel(1); this.phi = -this.boden;
  }
  vx() { return this.nx * cos(this.dreh) + this.nz * sin(this.dreh); } vz() { return this.nz * cos(this.dreh) - this.nx * sin(this.dreh); }
  // Wie weit kippt sie, bis sie aufliegt? Winkel gegen die Senkrechte, s = 1 nach außen, −1 zur Mauer hin
  winkel(s) { let a = 1.75; const X = this.vx() * s, Z = this.vz() * s; for (let d = 0.5; d <= this.Lg; d += 0.45) a = min(a, atan2(d, this.M.H(this.x + X * d, this.z + Z * d) + 0.045 - this.y)); return a; }
  form(s) { const S = this.Sc; return s < S ? -sin(PI * s / S) : PI * (s - S) / S; } biege(s) { return this.bieg * this.form(s); }
  // Der Träger legt sie ab, läuft unter die Holme, stemmt sie hoch und hält danach von hinten den Fuß. sek = Sekunden seit dem Anlegen
  helfer(dt, sek) {
    const h = this.hilfe; if (!h) return; if (this.art === 'steht') sek += this.weiter = (this.weiter || 0) + dt; /* die Leiter steht, seine Uhr geht weiter: sonst friert er im Laufschritt ein */ const { M, df, nx, nz } = this, q = abs(this.phi), hin = atan2(-nx, -nz); let o, l = 0, an, yaw = hin; if (this.art !== 'auf' && this.art !== 'steht') { this.hilfe = null; M.flucht(h, nx, nz); return; }
    if (sek < 0.22) { o = 0.5; an = EXTRA.jog; } else if (sek < HUB - 0.05) { const f = sm((sek - 0.22) / (HUB - 0.27)); o = lerp(0.5, df + 1.95, f); l = 0.4 * sin(PI * min(1, f * 1.1)) + 0.02; an = f < 0.97 ? EXTRA.jog : ANIM.push; yaw = f < 0.8 ? hin + PI : hin; }
    else if (sek < AUFSCHLAG - 0.12) { const d = q > 0.02 ? min(1.65, tan(min(q, 1.4))) * (this.phi < 0 ? 1 : 0) : 0; o = df + 0.13 + max(0.12, d) + (q > 1.05 ? 0.17 : 0); an = q > 1.05 ? ANIM.push : EXTRA.stemm; } else if (sek < AUFSCHLAG + 0.9) { const f = sm((sek - AUFSCHLAG + 0.12) / 0.95); o = lerp(df + 0.25, 0.4, f); l = 0.62 * sin(PI * f); an = EXTRA.jog; yaw = f > 0.75 ? hin + PI : hin; } else { o = 0.4; an = ANIM.push; yaw = hin + PI; } h.ph = an === ANIM.push ? 0.12 + 0.03 * sin(M.uhr * 1.9 + h.nr) : -1; // wer die Leiter hält, stemmt mal mehr, mal weniger
    const X = this.kx + nx * o + nz * l * h.seite, Z = this.kz + nz * o - nx * l * h.seite, k = min(1, dt * 14); if (h.X === undefined) { h.X = X; h.Z = Z; h.W = yaw; } h.X += (X - h.X) * k; h.Z += (Z - h.Z) * k; h.Y = M.H(h.X, h.Z); h.W += cl(weg(h.W, yaw) * min(1, dt * 13), -7.5 * dt, 7.5 * dt); if (h.fade > 0) h.fade = max(0, h.fade - dt * 5); if (h.anim !== an) { h.anim = an; h.t = 0; } else h.t += dt;
    if (this.art === 'steht') { h.still = this.zahl ? 0 : (h.still || 0) + dt; if (h.still > 25) { this.hilfe = null; M.flucht(h, nx, nz); } }
  }
  // Punkt auf der Leiter: s entlang der Holme, ab = Abstand vor der Außenseite
  punkt(s, ab, o) { const c = cos(this.phi), e = sin(this.phi), b = this.biege(s) + ab, w = this.wank * this.form(s), X = this.vx(), Z = this.vz(); o.x = this.x + X * (b * c - s * e) - this.nx * this.ab + Z * w; o.y = this.y + 0.03 + s * c + b * e; o.z = this.z + Z * (b * c - s * e) - this.nz * this.ab - X * w; return o; }
  // Aufrichten folgt dem Fortschritt der Simulation (sek = Sekunden seit dem Anlegen): so liegt der Anschlag bei jedem Spieltempo vor dem ersten Kletternden
  heben(sek) {
    const p = cl((sek - HUB) / (AUFSCHLAG - HUB), 0, 1), v = sek < HUB ? -this.boden : -this.boden + 0.13 * sm(sek / HUB), q = sek - AUFSCHLAG; this.phi = p < 1 ? v + (this.a - v) * p * (0.32 + 0.68 * p) : this.a - hupf(q, 0.24, 0.07) - hupf(q - 0.24, 0.12, 0.013);
    this.bieg = q > 0 ? 0.09 * exp(-q * 8) * cos(q * 27) : -0.2 * p * (1 - p); this.laden = 1; if (q >= 0 && this.last < AUFSCHLAG && this.last > 0) this.M.anschlag(this); this.last = max(1e-6, sek); if (sek > OFFEN + 0.15) { this.art = 'steht'; this.phi = this.a; }
  }
  stossen() { this.art = 'kippt'; this.t = 0; this.a0 = this.phi; this.dz = (hash2(this.id, 5, 2) - 0.5) * 0.24; this.boden = this.winkel(1); }
  sacken() { this.art = 'sackt'; this.t = 0; this.om = 0.3; this.boden = this.winkel(-1); } // die Mauer ist weg: sie fällt nach vorn ins Leere
  schritt(dt) { // ab hier frei in Echtzeit
    if (this.bruch) this.bruch.t += dt; this.t += dt; const t = this.t;
    if (this.art === 'steht') { // Die Holme federn: Wer in der Mitte hängt, drückt sie am tiefsten durch, jeder Tritt gibt einen Stoß, und steigt der Letzte ab, schwingt sie leer aus
      const z = min(0.2, 0.062 * this.last_) + 0.02 * this.tritt; for (let n = max(1, ceil(dt / 0.012)), h = dt / n; n > 0; n--) { this.bv += ((z - this.bieg) * 230 - this.bv * 9) * h; this.bieg += this.bv * h; } this.wank += (0.035 * cl(this.seite, -1.2, 1.2) - this.wank) * min(1, dt * 9); }
    else if (this.art === 'kippt') { // der Spieß holt aus und drückt sie ab, einen Herzschlag steht sie senkrecht, dann fällt sie wie ein umgekehrtes Pendel
      this.bieg *= exp(-dt * 6); this.wank *= exp(-dt * 6); if (t < 0.46) this.phi = lerp(this.a0, 0.012, sm((t - 0.16) / 0.3)); else if (t < 0.84) { const q = (t - 0.46) / 0.38; this.phi = 0.012 - 0.055 * q * q + 0.013 * sin(q * 13) * (1 - q * 0.6); this.om = 0.28; } else this.pendel(dt, -1); this.dreh = this.dz * sm((t - 0.6) / 1.5); this.ab = 0.12 * sm((t - 0.7) / 1.2); }
    else if (this.art === 'sackt') this.pendel(dt, 1); else if (this.art === 'liegt') { this.bieg = 0.05 * exp(-t * 7) * cos(t * 34) * this.wucht; if (t > this.bleibt) { this.sink = (t - this.bleibt) / 2.5; if (this.sink > 1) this.weg = true; } }
  }
  // Der Aufschlag bricht die Holme: Das obere Stück springt ab, dreht sich weg und bleibt daneben liegen
  brich() { const h = i => hash2(this.id, i, 61); if (this.n < 2 || h(1) < 0.12) return; this.bruch = { j: 1 + floor(h(2) * (this.n - 0.01)), t: 0, g: (h(3) < 0.5 ? -1 : 1) * (0.16 + 0.5 * h(4)), weit: 0.16 + 0.34 * h(5), quer: (h(6) - 0.5) * 0.5 }; }
  pendel(dt, s) { // s = Fallrichtung (−1 nach außen). Aufschlag mit einem einzigen kleinen Nachsetzen
    for (let n = max(1, ceil(dt / 0.008)), h = dt / n; n > 0; n--) { let a = this.phi * s; this.om += KIPP * sin(max(0.03, a)) * h; a += this.om * h; if (a >= this.boden) { a = this.boden; if (!this.traf) { this.traf = 1; this.brich(); this.M.aufprall(this, s); this.om = -min(1.02, this.om * 0.34); } else if (this.om > 0.25) this.om *= -0.22; else { this.phi = a * s; this.art = 'liegt'; this.t = 0; this.wucht = 1; this.bleibt = 80 + 40 * this.rnd; return; } } this.phi = a * s; }
  }
  zeichne(S, team) {
    const c = cos(this.phi), e = sin(this.phi), X = this.vx(), Z = this.vz(), ux = -X * e, uz = -Z * e, mx = X * c, mz = Z * c, N = this.n, l = STK * this.k, Y = this.y + 0.03 - this.sink * 0.16 + (this.art === 'liegt' ? 0.012 : 0), X0 = this.x - this.nx * this.ab, Z0 = this.z - this.nz * this.ab, br = this.bruch;
    for (let j = 0; j <= N; j++) { const s = j * l, L = j < N ? l : KOPF; if (this.laden < 1 && j / (N + 1) > this.laden) break; const w = this.biege(s), q = (this.biege(s + L) - w) / L, k = 1 / sqrt(1 + q * q), g = q * k, y = j < N ? this.k : 1, v = this.wank * this.form(s), dv = (this.wank * this.form(s + L) - v) / L; // Stück j folgt der Biegelinie
      lage(Z, 0, -X, (ux * k + mx * g + Z * dv) * y, (c * k + e * g) * y, (uz * k + mz * g - X * dv) * y, mx * k - ux * g, e * k - c * g, mz * k - uz * g, X0 + ux * s + mx * w + Z * v, Y + c * s + e * w, Z0 + uz * s + mz * w - X * v); let art = j < N ? 'leiterstueck' : 'leiterkopf';
      if (br) { if (j === br.j - 1) art = 'leiterbruch'; if (j >= br.j) { const f = sm(br.t / 0.42), p = br.j * l; dreheLage(br.g * f, X0 + ux * p, Z0 + uz * p, (ux * br.weit + Z * br.quer) * f, hupf(br.t, 0.36, 0.2) + hupf(br.t - 0.36, 0.16, 0.03), (uz * br.weit - X * br.quer) * f); } }
      S.stueck(art, M4, team, this.rnd); }
  }
}

// ---------- 3. Sturz ----------
// Wege in einem festen Rahmen: e = Fallrichtung, Ursprung am Startpunkt, a = Weg entlang e, q = Weg quer. Das Becken fliegt die Bahn, die Figur dreht sich darum (Bewegungen sturz* in clips.js: Blick entgegen der Fallrichtung).
// Reihenfolge: taumeln, über die Kante kippen, freier Fall, aufschlagen (0,1 s, kein Hüpfen), liegen
const BECK = 0.46, REST = 0.1, KIPPT = 0.21;
class Sturz { // o: id, x, y, z, yaw, size, seed, ex, ez; dazu entweder rand { d Weg bis zum Absprung, q quer, sims } oder v [aus, hoch, quer] und r0 (Drehung schon erreicht)
  constructor(M, o) {
    Object.assign(this, { M, t: 0, art: 'taumel', r: 0, lat: 0, vs: 0, tau: 0, fa: 0, fh: 0, va: 0, vh: 0, fr: 0, ft: 0, T: 1, r1: 0, r2: 0, rand: null }, o); this.sx = o.ez; this.sz = -o.ex; const b = o.seed > 0.5, hoch = o.y - M.H(o.x + o.ex * 1.4, o.z + o.ez * 1.4) > 2.5; this.k = hoch ? (b ? 'sturzR' : 'sturzQ') : b ? 'sturzW' : 'sturzL'; const s = STURZ[this.k]; this.wa = abs(s.a); this.yf = atan2(-o.ex, -o.ez) + (hash2(o.id, 12, 7) - 0.5) * 1.1; this.liegt = this.yf + (s.w ? PI : 0); this.rL = 1 - (hoch ? 0.33 : 0.26) / this.wa;
    if (o.rand) { this.tau = cl(o.rand.d / 1.7, 0.2, 0.42); this.r1 = 0.2 / this.wa; this.r2 = (hoch ? 1.2 : 0.75) / this.wa; } else { this.vs = o.v[2]; this.flug(0, BECK * o.size, o.v[0], o.v[1], o.r0 || 0); }
  }
  flug(a, h, va, vh, r) { // Landestelle suchen: drei Schritte genügen, der Boden ist flach genug
    this.art = 'flug'; this.fa = a; this.fh = this.y + h; this.va = va; this.vh = vh; this.fr = r; this.ft = this.t; let T = 0.7; for (let k = 0; k < 3; k++) { const [x, z] = this.ort(a + va * T, this.lat + this.vs * T); T = (vh + sqrt(max(0.01, vh * vh + 2 * G * (this.fh - this.M.H(x, z) - this.tief(this.rL))))) / G; } this.T = max(0.12, T); if (this.T < 0.45) this.rL = max(r, this.rL - 0.1);
    const [x, z] = this.ort(a + va * this.T, this.lat + this.vs * this.T); this.lx = x; this.lz = z; for (const q of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) if (abs(q) < 1.7 * this.T && this.M.platz(x + this.sx * q, z + this.sz * q, this)) { this.vs += q / this.T; this.lx += this.sx * q; this.lz += this.sz * q; break; } // nicht alle auf denselben Fleck
  }
  ort(a, q) { return [this.x + this.ex * a + this.sx * q, this.z + this.ez * a + this.sz * q]; }
  tief(r) { return this.size * (0.085 + 0.42 * abs(sin((1 - r) * this.wa))); } // Beckenhöhe über dem Boden, wenn die Figur gerade aufkommt
  schritt(dt, r) { // r = Lage im Bild. true = liegt still
    this.t += dt; const t = this.t, S = this.size; let a = 0, y = 0, q = this.lat, p;
    if (this.art === 'taumel') { const T = this.tau, { d, sims, q: quer } = this.rand, L = sims ? 0.46 : 0.4, h = sims ? sims + 0.12 : 0.24; if (t < T) { const f = t / T; a = d * f ** 1.5; y = this.y + BECK * S - 0.03 * sin(PI * f); this.r = this.r1 * f * f; q = quer * sm(f); } else if (t < T + KIPPT) { const f = (t - T) / KIPPT, u = f ** 1.25; a = d + L * f; y = this.y + lerp(BECK * S, h, u); this.r = lerp(this.r1, this.r2, u); q = quer; } else { q = this.lat = quer; this.flug(d + L, h, 1.3 + 0.5 * hash2(this.id, 7, 3), -0.6, this.r2); } }
    if (this.art === 'flug') { const f = t - this.ft; a = this.fa + this.va * f; y = this.fh + this.vh * f - G / 2 * f * f; this.r = lerp(this.fr, this.rL, min(1, f / this.T)); q = this.lat + this.vs * f; if (f >= this.T) { this.art = 'schlag'; this.fa = a; this.lat = q; this.ft = t; p = this.ort(a, q); this.M.dumpf(this, p[0], this.M.H(p[0], p[1]), p[1]); } }
    if (this.art === 'schlag') { const f = min(1, (t - this.ft) / REST), u = f * (2 - f); this.r = lerp(this.rL, 1, u); a = this.fa + 0.1 * u; q = this.lat; p = this.ort(a, q); y = this.M.H(p[0], p[1]) + this.tief(this.r); if (f >= 1) this.art = 'liegt'; }
    p = this.ort(a, q); this.yaw += cl(weg(this.yaw, this.yf) * min(1, dt * (this.art === 'taumel' ? 9 : 14)), -9 * dt, 9 * dt); const b = sturzBecken(this.k, this.r), [vor, hoch] = [b[1] * S, (BECK + b[0]) * S]; r.yaw = this.yaw; r.x = p[0] - sin(this.yaw) * vor; r.z = p[1] - cos(this.yaw) * vor; r.y = y - hoch; r.anim = EXTRA[this.k]; r.ph = min(0.9999, sturzPhase(max(0, this.r))); r.t = t; return this.art === 'liegt';
  }
}

// ---------- 4. Ebenhoch ----------
// Die Simulation stellt den Turm unmittelbar vor die Mauer. Im Bild bleibt er ABST davor stehen: so überspannt die Fallbrücke eine Lücke, liegt auf den Zinnen auf und lässt den Wehrgang dahinter frei
const ABST = 0.7, BRUECKE = 1.24, DECK = 3.86, FALL = 1.15, KRACH = 1.7; // die Brücke löst sich FALL Sekunden nach dem Anlegen und schlägt bei KRACH auf (die Simulation öffnet bei 2,45)
const STIEGE = [[0.3, 0, -1.55], [0.3, 0.45, -1.02], [0.3, 1.42, -0.55], [-0.28, 1.42, -0.8], [-0.28, 2.62, -0.48], [0.3, 2.62, -0.86], [0.3, DECK, -0.6]]; // Weg im Turm: Leitern im Zickzack bis auf die Plattform
const PLATZ = [[-0.27, 0.12], [0.24, 0.05], [-0.02, -0.34], [0.33, -0.44], [-0.36, -0.5]]; // Standplätze auf der Plattform, die vordersten zuerst
export { clearBridge } from './walls.js';

// Hinge and plank dimensions from siege.js. A cap on the next wall segment
// may be much taller than the one directly ahead, especially on a bend.
const HINGE = DECK + 0.06, FRONT = 0.47;
export function bridgeAngle(e, walls, deck, lowWall) {
  const x = e.x + e.si * FRONT, z = e.z + e.co * FRONT, y = e.y + HINGE;
  let angle = Infinity;
  for (const block of walls?.blocks || []) {
    const geometry = block.mesh?.geometry, box = geometry?.boundingBox;
    if (!box || box.min.x > x + 1.5 || box.max.x < x - 1.5 || box.min.z > z + 1.5 || box.max.z < z - 1.5) continue;
    const points = geometry.attributes.position.array;
    for (let j = 0; j < points.length; j += 3) {
      if (points[j + 1] < deck + 0.25) continue;
      const dx = points[j] - x, dz = points[j + 2] - z;
      if (abs(dx * e.co - dz * e.si) > 0.54) continue;
      const run = dx * e.si + dz * e.co;
      if (run < 0.15 || run > BRUECKE + 0.04) continue;
      const drop = y - points[j + 1];
      // Leave room for the underside of the planks along their normal.
      angle = min(angle, atan2(drop, run) - Math.asin(0.055 / hypot(drop, run)));
    }
  }
  if (!Number.isFinite(angle)) angle = atan2(y - 0.06 - deck - (lowWall ? 0.45 : ZINNE + 0.12), ABST + 0.13);
  return cl(angle, -0.85, 0.75);
}

class Turm {
  constructor(M, u) { Object.assign(this, { M, id: u.id, u, ab: u.dock ? ABST : 0, f: -PI / 2, tief: 0, nick: 0, nv: 0, sek: 0, letzt: 0, nx: 0, nz: 1, i: -1, l: null, leute: [], leer: 0, offen: false, fertig: false, nr: 0, x: u.x, y: u.y, z: u.z, si: 0, co: 1, D: 99, such: 0, d: { x: 0, y: 0, z: 0, nick: 0, roll: 0, f: -PI / 2 } }); }
  welt(x, y, z, o) { z += y * this.nick; o.x = this.x + x * this.co + z * this.si; o.y = this.y + y - z * this.nick; o.z = this.z - x * this.si + z * this.co; return o; } // Turmrahmen (x quer, z vor) → Welt
  cross(f, lane) {
    const length = (BRUECKE - 0.06) * f;
    this.welt(lane, HINGE + 0.01 - length * sin(this.f), FRONT + length * cos(this.f), P);
  }
  schritt(dt, a) {
    const { M, u } = this, w = M.w, N = w.N, m = M.st.mem.get(u.id), K = ort(u, m, a, m && m.t >= M.st.vorbild, KOERPER); let x = K.x, z = K.z; const y = lerp(u.oy, u.y, a), i = u.dock ? u.dock.i : u.o?.k === 'dock' && u.o.g >= 0 ? u.o.i : -1, g = u.dock ? w.idx(u.x, u.z) : u.o?.g; let D = 99; this.i = i;
    if (i >= 0) { const gx = g % N, gz = (g / N) | 0; D = u.dock ? 0 : hypot(x - gx - 0.5, z - gz - 0.5); const k = this.k = wand(M, i, g); this.nx = k[2]; this.nz = k[3]; } this.D = D; if (M.st.walls?.ort?.(u, x, z, W4)) { x = W4[0]; z = W4[1]; }
    const soll = D < 6 ? (sqrt(D * D + ABST * ABST) - D) * sm((6 - D) / 2) : 0; { const q = soll - this.ab; if (abs(q) > 0.2) this.weich = true; else if (abs(q) < 0.004) this.weich = false; this.ab += this.weich ? q * min(1, dt * 3) : q; } /* auch das letzte Stück weich, sonst ruckt der ganze Turm */ // Bremsweg: auf den letzten Kacheln läuft das Tempo weich gegen null
    const rollt = w.t - (u.mv ?? -99) < 3, br = rollt && D < 4 ? (ABST * ABST / (D * D + ABST * ABST)) ** 1.5 : 0; for (let n = max(1, ceil(dt / 0.02)), h = dt / n; n > 0; n--) { this.nv += ((0.034 * br - this.nick) * 90 - this.nv * 5) * h; this.nick += this.nv * h; }
    const q = this.d; q.x = this.nx * this.ab; q.z = this.nz * this.ab; this.x = x + q.x; this.z = z + q.z; this.y = this.ab > 0.02 ? M.H(this.x, this.z) : y; q.y = this.y - y; q.nick = this.nick; q.roll = -this.ab; const yaw = M.st.mem.get(u.id)?.yaw ?? u.yaw; this.si = sin(yaw); this.co = cos(yaw); this.yaw = yaw;
    if (!u.dock) this.sek = 0; else if (this.l && this.l.up < 1) this.sek = max(0, (this.l.up - 0.04 * (1 - a) - 0.02) / 0.4); else this.sek = max(this.sek + dt, OFFEN);
    const T = i >= 0 ? w.nav.deck[i] : NO_DECK, walls = M.st.walls;
    if (!u.dock || this.sek < FALL || T <= NO_DECK) {
      this.contact = null;
      this.tief = 0.05;
    } else {
      const last = this.contact;
      if (!last || last.i !== i || last.version !== walls?.umbau || abs(this.x - last.x) + abs(this.z - last.z) + abs(this.y - last.y) + abs(yaw - last.yaw) > 0.02) {
        this.tief = bridgeAngle(this, walls, T, w.wk[i] === 2);
        this.contact = { i, version: walls?.umbau, x: this.x, y: this.y, z: this.z, yaw };
      }
    }
    const low = this.tief, p = cl((this.sek - FALL) / (KRACH - FALL), 0, 1), e = this.sek - KRACH;
    this.f = this.fertig ? low : p < 1 ? -PI / 2 + (PI / 2 + low) * (0.1 * p + 0.9 * p ** 2.3) : low - hupf(e, 0.3, 0.122) - hupf(e - 0.3, 0.17, 0.035); if (e >= 0 && !this.offen) { this.offen = true; if (this.letzt > 0) M.krach(this); } if (e > 0.9) this.fertig = true; this.letzt = this.sek; q.f = this.f;
  }
}

// ---------- 5. Seil des Mauersteigers ----------
const WURF = 1.35, LOSL = 0.59, BISS = 1.09; // Abstand beim Wurf; Loslassen und Zubeißen des Hakens in Sekunden nach dem Ausholen
class Seil {
  constructor(M, i, g, pl) { const w = M.w, N = w.N, [kx, kz, nx, nz] = wand(M, i, g); void N; Object.assign(this, { M, i, pl, nx, nz, kx, kz, T: w.nav.deck[i] + (w.wk[i] === 2 ? 0.4 : 0.23), art: 'hand', t: 0, y0: M.H(kx + nx * 0.4, kz + nz * 0.4), H: [{ x: 0, y: 0, z: 0 }], n: 0, hak: { x: 0, y: 0, z: 0, d: 0 }, fall: 0, weg: false, rolle: 1, not: false, tk: 0, r: hash2(i, g, 3) }); }
  o(a, q = 0) { return [this.kx + this.nx * a + this.nz * q, this.kz + this.nz * a - this.nx * q]; }
  schritt(dt) { this.t += dt; if (this.rolle < 1) this.rolle = min(1, this.rolle + dt / 0.26); if (this.not && this.art === 'klettert' && this.tk < this.M.uhr) { this.art = 'haengt'; this.t = 0; } if (this.art === 'haengt' && this.t > 24) { this.art = 'faellt'; this.t = 0; } if (this.art === 'faellt') { this.fall = G / 2 * this.t * this.t; if (this.fall > this.T - this.y0 + 0.3) this.weg = true; } }
  zeichne(S, team) {
    const R = 0.026, sw = 0.05 * sin(this.M.uhr * 1.7 + this.r * 9), H = this.H, h = H[0]; if (this.art === 'hand') return;
    if (this.art === 'flug') { const k = this.hak, x = (h.x + k.x) / 2, y = min(h.y, k.y) * 0.4 + max(h.y, k.y) * 0.6 - 0.25, z = (h.z + k.z) / 2; zieh(S, h.x, h.y, h.z, x, y, z, R); zieh(S, x, y, z, k.x, k.y, k.z, R); zieh(S, h.x, h.y, h.z, h.x + this.nx * 0.2, this.y0 + 0.03, h.z + this.nz * 0.2, R); this.haken(S, team, k.x, k.y, k.z, k.d); return; }
    const f = this.fall, B = this.o(0.06, 0), A = this.o(-0.2, 0), T = this.T + 0.025 - f, U = this.o(0.15 + sw * 0.5, sw), y0 = lerp(T, this.y0 + 0.03, this.rolle * this.rolle); if (T < y0) return; this.haken(S, team, A[0], T, A[1], 0); zieh(S, A[0], T, A[1], B[0], T, B[1], R);
    if (this.art === 'klettert' && this.rolle >= 1 && this.n) { // von oben durch alle Hände bis zum Boden
      for (let i = 1; i < this.n; i++) for (let j = i; j > 0 && H[j].y > H[j - 1].y; j--) { const t = H[j]; H[j] = H[j - 1]; H[j - 1] = t; } zieh(S, B[0], T, B[1], H[0].x, H[0].y, H[0].z, R); for (let i = 1; i < this.n; i++) zieh(S, H[i - 1].x, H[i - 1].y, H[i - 1].z, H[i].x, H[i].y, H[i].z, R);
      const u = H[this.n - 1], oh = (u.x - this.kx) * this.nx + (u.z - this.kz) * this.nz, V = this.o(max(0.15, oh - 0.08) + sw * 0.5, sw), m = [(u.x + V[0]) / 2 + this.nx * 0.05, (u.y + y0) / 2, (u.z + V[1]) / 2 + this.nz * 0.05]; zieh(S, u.x, u.y, u.z, ...m, R); zieh(S, ...m, V[0], y0, V[1], R);
    } else { const m = this.o(0.1, sw * 0.4); zieh(S, B[0], T, B[1], m[0], (T + y0) / 2, m[1], R); zieh(S, m[0], (T + y0) / 2, m[1], U[0], y0, U[1], R); }
  }
  haken(S, team, x, y, z, d) { const c = cos(d), s = sin(d); S.stueck('wurfhaken', lage(this.nz, 0, -this.nx, -this.nx * s, c, -this.nz * s, this.nx * c, s, this.nz * c, x, y, z), team, this.r); }
}

// ---------- 6. Modul ----------
const FB = 0.84, NAH = 0.74; // Anteil des Aufstiegs auf der Leiter (Rest: über die Brüstung); kleinster Abstand zweier Kletternder entlang der Holme
const HIEB = new Set(['slash', 'stab', 'smash']), SCHLAG = { blade: 'slash', thrust: 'stab', blunt: 'smash', axe: 'smash' }, EIGEN = new Set(['mit', 'sturz', 'liegt', 'auf', 'zurueck']); // Lagen, die unabhängig von der Simulation zu Ende laufen
const P = { x: 0, y: 0, z: 0 };
export class Modul {
  constructor(c) {
    const st = this.st = c.stage, w = this.w = c.world, h = c.heightAt; this.g = c.game; this.team = c.team; this.F = st.figs; this.S = st.siege; this.fx = st.fx; this.H = (x, z) => h(x, z) - (w.moat[w.idx(x, z)] === 2 ? 0.6 : 0);
    this.lagen = new Map(); this.R = new Map(); this.L = new Map(); this.unten = []; this.E = new Map(); this.seile = []; this.stuerze = []; this.hin = []; this.oben = []; this.hoch = new Map(); this.zu = new Map(); this.raender = new Map(); this.zellen = new Map(); this.uhr = 0; this.tick = -1; this.vorrat = 1.4; this.nr = 0; this.weg = new Set(); this.alt = new Map(); this.anfang = true; this.fliehend = []; this.fuss = []; this.kippend = []; this.T = w.t; this.o = { team: null, carry: null, seed: 0, scale: 1, fade: 0, id: 0 };
    if (this.S) this.S.welt = w; // Schadensstufen der Geräte
    if (this.S) { this.S.neu('leiterstueck', leiterstueck, 96); this.S.neu('leiterbruch', leiterbruch, 4); this.S.neu('leiterkopf', leiterkopf, 16); this.S.neu('wurfhaken', wurfhaken, 8); this.S.neu('steigseil', seilstueck, 32); }
  }
  dispose() { if (this.F) this.F.lagen = null; if (this.S) { this.S.fremd.delete('ladderUp'); this.S.steuer.clear(); } }
  sicht(an) { this.aus = !an; if (!an) this.dispose(); }

  update(dt, T) {
    const { w, F, S } = this; if (!F || !S || this.aus) return; F.lagen = null; S.fremd.delete('ladderUp'); // bis zum Ende dieser Funktion gilt die Rückfallebene: wirft hier etwas, zeichnet die Bühne wie zuvor
    const a = T - w.t; this.a = a; this.dt = dt; this.ds = max(0, T - this.T) / 10; this.T = T; this.uhr += dt; if (w.t !== this.tick) { this.tick = w.t; this.takt(w); }
    for (const l of w.ladders) { const L = this.L.get(l.id); if (L && L.art === 'auf') L.heben(max(0, (l.up - (l.up < 1 ? 0.04 * (1 - a) : 0) - 0.02) / 0.4) + (l.up >= 1 ? (L.nach += this.ds) : 0)); } for (const L of this.L.values()) { if (L.art === 'steht') L.schritt(dt); L.helfer(this.ds, L.last); }
    for (let i = this.unten.length - 1; i >= 0; i--) { const L = this.unten[i]; L.schritt(dt); if (L.weg) this.unten.splice(i, 1); }
    for (const e of this.E.values()) { e.schritt(dt, a); if (e.ab > 0.005 || e.u.dock || e.f > -1.5) S.steuer.set(e.id, e.d); else S.steuer.delete(e.id); this.leute(e, dt); }
    for (let i = this.fliehend.length - 1; i >= 0; i--) { const h = this.fliehend[i], f = sm(h.zeit / 0.9), X = lerp(h.vx, h.ax, f), Z = lerp(h.vz, h.az, f), v = 2.9 * min(1, h.zeit * 4 + 0.2) * dt; h.zeit += dt; h.X += X * v; h.Z += Z * v; h.Y = this.H(h.X, h.Z); h.W += cl(weg(h.W, atan2(X, Z)) * min(1, dt * 11), -7.5 * dt, 7.5 * dt); if (h.anim !== EXTRA.jog) { h.anim = EXTRA.jog; h.t = 0; } else h.t += dt; h.fade = sm((h.zeit - 2.6) / 1.2); if (h.fade >= 1) this.fliehend.splice(i, 1); }
    for (let i = this.kippend.length - 1; i >= 0; i--) if (this.kippen(this.kippend[i], dt)) this.kippend.splice(i, 1);
    for (const s of this.seile) s.n = 0; this.figurenlage(dt, a); for (let i = this.stuerze.length - 1; i >= 0; i--) this.fallen(this.stuerze[i], i, dt); for (let i = this.seile.length - 1; i >= 0; i--) { this.seile[i].schritt(dt); if (this.seile[i].weg) this.seile.splice(i, 1); } this.betten(dt);
    F.lagen = this.lagen; S.fremd.add('ladderUp'); this.anfang = false;
  }

  // ---------- Takt: einmal je Tick der Simulation ----------
  steigt(u) { const p = u.path, S = this.w.nav.S, n = p ? p[u.pi] : -1; return n >= S && (u.lk === 2 || (u.lk === 1 && !u.up && u.ty - u.sy > 1.6)) ? n - S : -1; } // Mauerkachel, zu der er gerade klettert (lk 1 mit so viel Höhe: seine Leiter war beim Einsteigen schon fort)
  takt(w) {
    const { L, zu, E } = this, S = w.nav.S; zu.clear(); for (const q of L.values()) q.da = false; for (const e of E.values()) { e.l = null; e.da = false; }
    for (const l of w.ladders) { const i = l.tz * w.N + l.tx; if (l.k === 'ladder') { let q = L.get(l.id); if (!q && w.nav.deck[i] > NO_DECK && !this.weg.has(l.id)) { L.set(l.id, q = new Leiter(this, l)); if (l.up < 0.2) q.hilfe = { kind: 'ladder', seed: hash2(l.id, 3, 5), pl: l.pl, seite: q.rnd < 0.5 ? -1 : 1, nr: this.nr++, anim: -1, t: 0, ph: -1, fade: 0, X: undefined, Y: 0, Z: 0, W: 0 }; } if (q) { q.da = true; zu.set(i, q); if (l.up >= 1 && q.art === 'auf' && !q.last) { q.art = 'steht'; q.phi = q.a; q.laden = 1; } } } else if (l.k === 'belfry') { const e = E.get(l.e); if (e) { e.l = l; zu.set(i, e); } } }
    for (const [id, q] of L) if (!q.da) { L.delete(id); this.verlassen(q); if (w.nav.deck[q.i] > NO_DECK) q.stossen(); else q.sacken(); q.helfer(0, 0); this.unten.push(q); this.aufraeumen(); } // ohne Stoß verschwunden: Ist die Mauer weg, fällt sie ins Leere, steht die Mauer noch, kann sie nur nach außen kippen
    const O = this.oben; O.length = 0; for (const u of w.units) {
      if (!u.mil || u.hp <= 0 || u.rm) continue; const d = UNITS[u.u]; if (d.engine) { if (u.u === 'belfry') { let e = E.get(u.id); if (!e) { E.set(u.id, e = new Turm(this, u)); for (const l of w.ladders) if (l.e === u.id) { e.l = l; zu.set(l.tz * w.N + l.tx, e); } if (u.dock && (!e.l || e.l.up >= 1)) { e.letzt = e.sek = 9; e.offen = e.fertig = true; } } e.da = true; this.besatzung(e, w); } continue; } if (u.under || u.inside) continue;
      let r = this.R.get(u.id); if (r && EIGEN.has(r.art)) { r.u = u; this.merke(r, u, w); continue; } const p = u.path, k = u.pi, hat = this.hoch.get(u.id);
      if (r?.art === 'turm' && r.q.th !== undefined && r.v < 0.999) { r.fertig = true; this.hoch.set(u.id, w.t); continue; } // der Turm kippt schon, er ist mit dem letzten Satz drüben
      const ziel = this.steigt(u), auf = ziel >= 0; if (auf || (u.lk === 2 && p && p[k] !== undefined)) { const q = auf ? zu.get(ziel) : r?.q && (r.art === 'leiter' || r.art === 'turm') ? r.q : zu.get(w.idx(u.x, u.z)); if (q) this.lage(u, q instanceof Turm ? 'turm' : 'leiter', q, !auf); else { const L = auf && this.alt.get(ziel); this.lage(u, L ? 'halteseil' : 'los', L || null, !auf); } this.hoch.set(u.id, w.t); continue; }
      if (u.cl && (u.cl.s || hypot(u.x - u.cl.g % w.N - 0.5, u.z - ((u.cl.g / w.N) | 0) - 0.5) < 2.6)) { r = this.lage(u, 'seil', null); if (!r.seil || r.seil.i !== u.cl.i || r.seil.art === 'haengt') { r.seil = new Seil(this, u.cl.i, u.cl.g, u.pl); this.seile.push(r.seil); r.w0 = 0; r.v = 0; } if (u.cl.s) this.hoch.set(u.id, w.t); continue; }
      if (r && r.ab && !u.up && (r.art === 'turm' ? r.v < 1 : r.art === 'leiter' && r.v > 0.01)) { r.fertig = true; continue; } if (r && !r.ab && (r.art === 'leiter' || r.art === 'turm' || r.art === 'seil' || r.art === 'halteseil') && u.up && (r.v < 0.999 || r.spur?.length)) { r.fertig = true; this.hoch.set(u.id, w.t); if (r.spur) this.merke(r, u, w); if (r.v >= 0.999) { r.art = 'zurueck'; r.q = null; } continue; } // im Bild noch unterwegs, die Simulation ist schon oben
      if (u.up) { this.hoch.set(u.id, w.t); if (!u.crew) O.push(this.lage(u, 'oben', null)); else if (r) r.art = 'los'; continue; }
      if (hat !== undefined) { this.hoch.delete(u.id); const m = r || this.st.mem.get(u.id); if (m && !this.st.mem.get(u.id)?.turm && !(p && u.lk) && m.y - u.y > 0.9 && !r?.ross && UNITS[u.u].armor !== 'beast' && !d.mount) { this.abwurf(u, m); continue; } }
      if (p && k + 1 < p.length && p[k + 1] >= S) { const q = zu.get(p[k + 1] - S); if (q && q.g === p[k]) { this.lage(u, 'anlauf', q); continue; } if (q instanceof Turm) { this.lage(u, 'anlauf', q); continue; } }
      if (r && r.art !== 'boden') r.art = 'los';
    }
    for (const [id, e] of E) if (!e.da) { E.delete(id); this.S.steuer.delete(id); } for (const [id, r] of this.R) if (!w.uid.has(id) && !EIGEN.has(r.art)) this.frei(id); for (let k = this.anfang ? 8 : 1; k > 0; k--) this.gedraenge(w); this.amFuss(w); if (this.hoch.size > 600) for (const [id, t] of this.hoch) if (w.t - t > 40) this.hoch.delete(id);
  }
  lage(u, art, q, ab = false) { // Lage anlegen oder umwidmen; der Übergang zwischen zwei Zuständen läuft über einen Rest, der schnell abklingt
    let r = this.R.get(u.id); if (!r) { const m = this.st.mem.get(u.id), k = this.F.kinds[u.kind] || this.F.kinds.peasant, seed = m?.seed ?? u.sd; r = { id: u.id, u, art: '', x: m?.x ?? u.x, y: m?.y ?? u.y, z: m?.z ?? u.z, yaw: m?.yaw ?? u.yaw, anim: -1, t: 0, ph: -1, ex: 0, ey: 0, ez: 0, ew: 0, dx: 0, dz: 0, tx: 0, tz: 0, yt: 0, yan: false, yw: 0, g: null, gt: 0, v: 0, q: null, ab: false, fertig: false, seil: null, w0: 0, at: 0, size: (0.97 + 0.06 * seed) * k.scale, seed, neu: true, px: 0, pz: 0, nachher: 0, ross: !!(k.def.ride || k.def.beast) }; this.R.set(u.id, r); this.lagen.set(u.id, r); }
    r.u = u; if (r.art !== art || r.q !== q || r.ab !== ab) { r.art = art; r.q = q; r.ab = ab; r.neu = true; r.fertig = false; r.at = 0; if (art === 'leiter' || art === 'turm') r.v = u.up ? 1 : 0; if (art === 'oben') { r.dx = r.dz = r.tx = r.tz = 0; } } return r;
  }
  frei(id) { this.R.delete(id); this.lagen.delete(id); }
  flucht(h, nx, nz) { h.zeit = 0; h.vx = nz * h.seite; h.vz = -nx * h.seite; h.ax = nx; h.az = nz; this.fliehend.push(h); } // die Leiter ist weg: der Mann am Fuß macht, dass er fortkommt
  verlassen(L) { // die Leiter geht: wer schon darauf ist, geht mit. Nur wen die Simulation trotzdem weiterklettern lässt, der greift zum Halteseil (nächster Takt)
    this.alt.set(L.i, L); for (const r of this.R.values()) if (r.q === L && !EIGEN.has(r.art)) { if (r.art === 'leiter' && r.v > 0.02 && r.v < FB + 0.3 * (1 - FB) && !(r.u.lk === 2 && r.u.path)) { r.art = 'mit'; r.s = this.aufLeiter(L, r.v); r.spur = []; } else r.art = 'los'; }
  }
  aufLeiter(L, v) { return lerp(0.1, L.s1, min(1, v / FB)); }

  // ---------- Figuren: Lage in jedem Bild ----------
  stelle(r, x, y, z, yaw) { if (r.neu && this.anfang) { r.neu = false; r.ex = r.ey = r.ez = r.ew = 0; } if (r.neu) { r.neu = false; r.ex = r.x - x; r.ey = r.y - y; r.ez = r.z - z; r.ew = weg(yaw, r.yaw); if (abs(r.ex) + abs(r.ez) + abs(r.ey) > 7) r.ex = r.ey = r.ez = r.ew = 0; } let k = exp(-this.dt * 7.5); const d = hypot(r.ex, r.ez); if (d * (1 - k) > this.dt * 4.2) k = 1 - this.dt * 4.2 / d; r.x = x + (r.ex *= k); r.z = z + (r.ez *= k); let ky = exp(-this.dt * 7.5); const h = abs(r.ey); if (h * (1 - ky) > this.dt * 2) ky = 1 - this.dt * 2 / h; r.y = y + (r.ey *= ky); k = exp(-this.dt * 8); const soll = yaw + (r.ew *= k); r.yaw = this.anfang ? soll : r.yaw + cl(weg(r.yaw, soll), -7.5 * this.dt, 7.5 * this.dt); }
  ruecken(r, k, m) { // Versatz im Bild nachführen: weich, aber höchstens so schnell, wie einer laufen kann. Rückgabe = Tempo
    k = 1 - exp(-this.dt * k); let X = (r.tx - r.dx) * k, Z = (r.tz - r.dz) * k; const d = hypot(X, Z), v = this.dt > 0 ? d / this.dt : 0; if (v > m) { X *= m / v; Z *= m / v; } r.dx += X; r.dz += Z; return min(v, m);
  }
  zeige(r, anim, ph) { if (r.ross) { r.anim = -1; return; } if (r.anim !== anim) { r.anim = anim; r.at = 0; } else r.at += this.dt; r.t = r.at; r.ph = ph; } // Bewegung mit eigener Uhr, damit der Übergang weich bleibt
  figurenlage(dt, a) {
    const { w, st } = this, ds = this.ds; for (const L of this.L.values()) L.auf = null;
    for (const r of this.R.values()) if (r.art === 'leiter') { const u = r.u, L = r.q, y = lerp(u.oy, u.y, a), f = r.fertig ? (r.ab ? 0 : 1) : u.lk === 2 && u.path ? cl((y - u.sy) / ((r.ab ? this.H(u.tx, u.tz) : u.ty) - u.sy || 1), 0, 1) : r.v; r.f = r.ab && !r.fertig ? 1 - f : f; const nv = this.anfang ? r.f : min(r.ab || r.fertig && !L.s1 || r.s === undefined || r.s >= L.s1 - 0.06 ? 1 : FB, r.v + cl(r.f - r.v, -(r.v > FB ? (1 - FB) / 0.65 : 1.1) * ds, (r.v < FB ? 1.1 : (1 - FB) / 0.65) * ds)); r.v = !r.ab && !this.anfang ? max(r.v, nv) : nv; /* über die Brüstung erst, wenn er auch im Bild oben ist */ (L.auf ||= []).push(r); }
    for (const L of this.L.values()) { const A = L.auf; L.zahl = L.last_ = L.tritt = L.seite = 0; if (!A) continue; A.sort((p, q) => q.v - p.v); let vor = 99; const eng = max(0.5, min(NAH, 3 / A.length)); for (const r of A) { const war = this.anfang || r.auf !== L ? null : r.s; r.auf = L; if (r.ab) { r.s = this.aufLeiter(L, r.v); L.zahl++; continue; } let s = this.aufLeiter(L, r.v) + (r.v > FB ? 0.9 * (r.v - FB) / (1 - FB) : 0); if (s > vor - eng && r.v < FB) { s = max(war ?? 0, vor - eng); } r.s = war === null ? s : war + cl(s - war, 0, 2.4 * ds); vor = r.v >= FB ? 99 : r.s; if (s > 0.25 && r.v < FB) { L.zahl++; const h = sin(PI * min(1, r.s / L.Sc)); L.last_ += h; L.tritt += h * sin(r.s * TAU / 0.27); L.seite += h * sin(r.s * PI / 0.27); } } /* nur nachrücken, kein Jo-Jo nach unten */ }
    for (const r of this.R.values()) {
      const u = r.u, m = st.mem.get(u.id), rund = r.art === 'oben' || r.art === 'boden' || r.art === 'los' || r.art === 'anlauf', da = m && m.t >= st.vorbild, K = rund ? ort(u, m, a, da, KOERPER) : null, x = rund ? K.x : lerp(u.ox, u.x, a), z = rund ? K.z : lerp(u.oz, u.z, a), y = rund ? K.y : lerp(u.oy, u.y, a), yaw = m ? m.yaw : u.yaw, q = r.q; if (r.war !== r.art) { r.war = r.art; r.neu = true; } /* jeder Wechsel der Lage beginnt dort, wo er eben noch stand */ if (rund && da && m.turm) { r.neu = false; r.ex = r.ey = r.ez = r.ew = 0; r.yaw = yaw; } // wer auf eigenen Füßen steht, hat den Körper aus nachlauf.js: Er läuft an, bremst und verblasst im Turm
      switch (r.art) {
        case 'oben': { if (this.anfang) { r.dx = r.tx; r.dz = r.tz; } else this.ruecken(r, 9, 2.4); r.yw = cl(r.yw + (r.yan ? dt : -dt) * 5, 0, 1); const [X, Z] = krone(this, ...(r.zug ? [x + r.dx, z + r.dz] : this.halt(r, x + r.dx, z + r.dz))); this.stelle(r, X, y, Z, yaw + weg(yaw, r.yt) * sm(r.yw)); if (u.anim !== 'idle') { r.anim = -1; r.nachher = 0; } else if (r.g) { r.anim = ANIM[r.g]; r.t = max(0, this.T - r.gt) / 10; r.ph = -1; r.nachher = 0.3; } else if (r.nachher > 0) { this.zeige(r, ANIM.idle, -1); r.nachher -= dt; } else r.anim = -1; break; }
        case 'boden': { const v = this.ruecken(r, 6, 3), X = x + r.dx, Z = z + r.dz; this.stelle(r, X, this.H(X, Z), Z, yaw); if (v > 0.6 && u.anim === 'idle') this.zeige(r, ANIM.walk, -1); else r.anim = -1; if (!r.tx && !r.tz && abs(r.dx) + abs(r.dz) < 0.01 && abs(r.ex) + abs(r.ey) + abs(r.ez) < 0.012) this.frei(u.id); break; }
        case 'los': this.stelle(r, x, y, z, yaw); r.anim = -1; if (abs(r.ex) + abs(r.ey) + abs(r.ez) < 0.012 && abs(r.ew) < 0.05) this.frei(u.id); break;
        case 'anlauf': this.anlauf(r, q, x, y, z, yaw); break;
        case 'leiter': this.klettern(r, q, u, x, y, z); break;
        case 'turm': this.uebergang(r, q, u, x, y, z, a); break;
        case 'halteseil': this.halteseil(r, u, x, y, z); break;
        case 'seil': this.steigen(r, u, x, y, z, yaw, a); break;
        case 'mit': { q.punkt(r.s, 0.17, P); r.x = P.x; r.y = P.y; r.z = P.z; r.yaw = atan2(-q.nx, -q.nz); this.zeige(r, EXTRA.haeng, cl(haengt(q.phi), 0, 1)); if (q.phi < LOS || q.art === 'liegt' || (q.art === 'sackt' && q.phi > 0.75)) this.loslassen(r, q); break; }
        case 'liegt': r.lz -= max(dt, ds); r.anim = ANIM.fall; r.t = 1; r.ph = 0.999; /* dieselbe Haltung, in der der Sturz endet und das Aufrappeln beginnt */ if (r.lz < 0 || (r.lz < 1.3 && (abs(y - r.y) > 1.5 || hypot(x - r.x, z - r.z) > 2.6))) { r.art = 'auf'; r.lz = 0; } break;
        case 'auf': r.lz += max(dt, ds); r.anim = ANIM.fall; r.t = 1; r.ph = cl(1 - r.lz / 1.1, 0, 0.999); if (r.lz >= 1.1) { r.art = 'zurueck'; r.anim = -1; } break; // Umfallen rückwärts gespielt ist ein ordentliches Aufrappeln
        case 'zurueck': this.nachlaufen(r, x, y, z); break;
      }
    }
  }
  anlauf(r, q, x, y, z, yaw) { // kurz vor dem Fuß ausweichen: die Simulation steigt zwischen Leiter und Mauer ein, im Bild geht man davor
    const N = this.w.N, turm = q instanceof Turm, g = turm ? this.w.idx(q.u.x, q.u.z) : q.g, rx = g % N + 0.5, rz = ((g / N) | 0) + 0.5, D = hypot(x - rx, z - rz), nx = q.nx, nz = q.nz, w = sm(1 - D / (turm ? 3.4 : 1.7)), K = turm ? q.k : [q.kx, q.kz], gx = lerp(rx, K[0] + nx * 0.5, w), gz = lerp(rz, K[1] + nz * 0.5, w), soll = turm ? 0.5 + ABST + 1.5 : q.df + 0.24, o = (x - gx) * nx + (z - gz) * nz, l = (x - gx) * nz - (z - gz) * nx, b = max(o, lerp(o, soll - 0.5, w)), s = l * (1 - w) + (turm ? 0.3 * w : 0), X = gx + nx * b + nz * s, Z = gz + nz * b - nx * s; this.stelle(r, X, this.H(X, Z), Z, yaw); r.anim = -1; void y;
  }
  // Wer gestürzt ist, hinkt der Simulation hinterher: sie läuft sofort weiter, im Bild liegt er noch. Ihr Weg wird mitgeschrieben, und er läuft ihn danach im Laufschritt ab, Leitern eingeschlossen. So schwebt niemand auf die Mauer zurück
  merke(r, u, w) {
    const S = r.spur ||= [], n = this.steigt(u), q = n >= 0 ? this.zu.get(n) || this.alt.get(n) : undefined, l = S[S.length - 1]; if (l && (q ? l.q === q : hypot(u.x - l.x, u.z - l.z) < 0.06)) return;
    if (q) { if (q instanceof Turm) q.welt(0.3, 0, -1.7, P); else { P.x = q.x + q.nx * 0.25; P.y = q.y; P.z = q.z + q.nz * 0.25; } while (S.length && !S[S.length - 1].q && hypot(S[S.length - 1].x - P.x, S[S.length - 1].z - P.z) < 1.2) S.pop(); S.push({ x: P.x, y: P.y, z: P.z, q: null }); } S.push({ x: u.x, y: u.y, z: u.z, q: q || null }); if (S.length > 240) S.shift();
  }
  nachlaufen(r, x, y, z) {
    const S = r.spur ||= []; if (hypot(x - r.x, z - r.z) < 1.1 && abs(y - r.y) < 0.35) S.length = 0; let v = 3.7 * max(this.dt, this.ds), X = 0, Z = 0;
    for (;;) {
      const e = S[0]; if (e?.q) { const q = e.q; S.shift(); r.art = q instanceof Turm ? 'turm' : this.L.get(q.id) === q ? 'leiter' : 'halteseil'; r.q = q; r.ab = r.fertig = false; r.neu = true; r.v = 0; return; }
      const tx = e ? e.x : x, ty = e ? e.y : y, tz = e ? e.z : z; if (ty - r.y > 1.2 && r.q instanceof Leiter) { const L = r.q; S.unshift({ x: L.kx + L.nx * 0.5, y: L.y, z: L.kz + L.nz * 0.5, q: null }, { x: tx, y: ty, z: tz, q: L }); r.q = null; continue; } // seine Leiter gibt es nicht mehr
      if (abs(ty - r.y) > 1.2) { r.art = 'los'; r.neu = true; r.spur = null; return; } // es ging durch einen Turm: Die Bühne lässt ihn hier verblassen und dort erscheinen
      X = tx - r.x; Z = tz - r.z; const d = hypot(X, Z, ty - r.y); if (d > v) { /* Treppen kosten Zeit */ r.x += X / d * v; r.z += Z / d * v; r.y = ty - this.H(tx, tz) < 0.12 ? this.H(r.x, r.z) : r.y + (ty - r.y) * v / d; break; } v -= d; r.x = tx; r.y = ty; r.z = tz; if (!e) { r.art = 'los'; r.neu = true; r.spur = null; return; } S.shift();
    }
    r.yaw += cl(weg(r.yaw, atan2(X, Z)) * min(1, this.dt * 12), -7.5 * this.dt, 7.5 * this.dt); this.zeige(r, ANIM.run, -1);
  }
  halteseil(r, u, x, y, z) { // die Leiter ist fort, die Simulation klettert trotzdem weiter: oben hing noch ihr Halteseil, daran ziehen sich die Letzten hinauf
    const L = r.q; let s = r.seil; if (r.neu) { s = this.seile.find(q => q.not && q.i === L.i && q.art !== 'faellt'); if (!s) { this.seile.push(s = new Seil(this, L.i, L.g, u.pl)); s.not = true; s.rolle = 0; } r.seil = s; r.v = 0; r.nr = ++this.nr; } let vor = 9; for (const q of this.R.values()) if (q !== r && q.seil === s && q.art === 'halteseil' && q.nr < r.nr && q.v < vor) vor = q.v;
    const f = r.fertig ? 1 : u.lk && u.path ? cl((y - u.sy) / (u.ty - u.sy || 1), 0, 1) : r.v; s.art = 'klettert'; s.tk = this.uhr; if (s.rolle >= 1) r.v += cl(min(f, vor > 0.9 ? 1 : vor - 0.3) - r.v, 0, 0.95 * this.ds);
    const v = r.v, e = sm(v / 0.06), q = cl((v - 0.8) / 0.2, 0, 1), yo = s.T - 0.36, [X, Z] = s.o(lerp(0.52, SEILWAND - 0.09, e)), Y = lerp(this.H(X, Z), lerp(s.y0 + 0.06, yo, min(1, v / 0.8)), e), [ex, ez] = krone(this, ...(r.fertig ? [x, z] : [u.tx, u.tz]));
    this.stelle(r, lerp(X, ex, q), lerp(Y, L.deck, q) + 0.5 * sin(PI * q), lerp(Z, ez, q), atan2(-s.nx, -s.nz)); if (v < 0.01) this.zeige(r, ANIM.idle, -1); else if (q > 0) this.zeige(r, ANIM.run, -1); else this.zeige(r, EXTRA.seil, (Y / 0.4) % 1); if (q <= 0 && v > 0.03) this.griff(r, s);
  }
  griff(r, s) { const k = r.size, h = s.H[s.n] ||= { x: 0, y: 0, z: 0 }; s.n++; h.x = r.x + sin(r.yaw) * SEILHAND[2] * k; h.y = r.y + SEILHAND[1] * k; h.z = r.z + cos(r.yaw) * SEILHAND[2] * k; return h; } // wo die Hände das Seil halten
  klettern(r, L, u, x, y, z) {
    const v = r.v, steigt = v < FB || (!r.ab && r.s < L.s1 - 0.06), wart = steigt && r.s < 0.1; if (r.wart !== wart) { r.wart = wart; r.neu = true; } /* vom Boden auf die erste Sprosse ist es ein Schritt, kein Satz */ const yw = atan2(-L.nx, -L.nz) + (r.ab && v > 0.95 ? PI : 0); if (steigt) { if (r.s < 0.1) { L.punkt(0.1, 0.17, P); const d = min(0.7, (0.1 - r.s) * 0.8); P.x += L.nx * (0.1 + d); P.z += L.nz * (0.1 + d); P.y = this.H(P.x, P.z); this.stelle(r, P.x, P.y, P.z, yw); this.zeige(r, ANIM.idle, -1); return; } L.punkt(r.s, 0.165, P); if (r.ab) { const q = 0.33 * sm((0.75 - v) / 0.2) * (r.id & 1 ? 1 : -1); P.x += L.nz * q; P.z -= L.nx * q; } this.stelle(r, P.x, P.y, P.z, yw); this.zeige(r, EXTRA.steig, (((r.s / L.k + 0.02) / GRIFF) % 1 + 1) % 1); return; }
    // The target may already be walking along the wall. Clear the gap before turning sideways.
    const q = (v - FB) / (1 - FB), [ex, ez] = krone(this, ...(r.fertig || r.ab ? [x, z] : [u.tx, u.tz]));
    const side = cl((ex - L.kx) * L.nz - (ez - L.kz) * L.nx, -0.3, 0.3) * sm((q - 0.6) / 0.4);
    const yaw = !r.ab && q > 0.6 && hypot(ex - r.x, ez - r.z) > 0.12 ? atan2(ex - r.x, ez - r.z) : yw;
    L.punkt(L.s1, 0.165, P);
    const lift = max(0.33, L.T - L.deck + 0.04);
    this.stelle(r, lerp(P.x, L.kx - L.nx * 0.56, q) + L.nz * side, lerp(P.y, L.deck, q) + lift * sin(PI * q), lerp(P.z, L.kz - L.nz * 0.56, q) - L.nx * side, yaw);
    this.zeige(r, ANIM.run, -1); if (v >= 0.999 && r.fertig) r.v = 1;
  }
  loslassen(r, L) { // Bahngeschwindigkeit der Leiter mitnehmen; seitlich ein wenig weg, damit niemand unter den Holmen landet
    const w = -L.om * (L.phi < 0 ? 1 : -1), s = r.s, vor = L.phi < 0 ? 1 : -1, c = cos(L.phi), e = abs(sin(L.phi)), q = hash2(r.id, 11, 5) < 0.5 ? -1 : 1; this.stuerz(r, { ex: L.nx * vor, ez: L.nz * vor, v: [max(0.5, abs(w) * s * c + 0.35), -abs(w) * s * e, q * (0.8 + 0.45 * hash2(r.id, 3, 9))], r0: 0.12 });
  }

  // ---------- Stürze ----------
  stuerz(r, o) { // r = Lage einer lebenden Figur, sie fällt und rappelt sich danach auf (oder r.tot = Eintrag der Bühne)
    const q = new Sturz(this, { id: r.id, x: r.x, y: r.y, z: r.z, yaw: r.yaw, size: r.size, seed: r.seed, ...o }); r.art = 'sturz'; r.spur ||= []; this.stuerze.push({ q, r, d: r.tot || null }); return q;
  }
  abwurf(u, m) { // die Simulation hat jemanden mit einem Schlag nach unten gesetzt (Mauer weg, Leiter weg): im Bild fällt er dorthin
    const r = this.lage(u, 'sturz', null); r.x = m.x; r.y = m.y; r.z = m.z; let x = u.x - m.x, z = u.z - m.z, d = hypot(x, z); if (d < 0.15) { const a = hash2(u.id, 9, 2) * TAU; x = sin(a); z = cos(a); d = 1; } this.stuerz(r, { ex: x / d, ez: z / d, v: [cl(d / 0.8, 0.5, 2), 0, 0], r0: 0.05 });
  }
  fallen(e, i, dt) { const { q, r } = e; if (!q.schritt(dt, r)) return; this.stuerze.splice(i, 1); if (e.d) { const d = e.d; d.x = r.x; d.y = r.y; d.z = r.z; d.yaw = q.liegt; d.t = e.nass ? this.st.time - this.st.liegen + 2.6 : this.st.time - 1.4; this.lagen.delete(d.id); if (this.R.get(r.id) === r) this.frei(r.id); } else { r.art = 'liegt'; r.yaw = q.liegt; r.anim = ANIM.fall; r.t = 1; r.ph = 0.999; r.lz = 1.8 + 1.3 * hash2(r.id, 4, 4); } } // Übergabe an stage.dead in derselben Lage; die vorgestellte Zeit überspringt dort das Umfallen
  platz(x, z, q) { // liegt dort schon einer oder steht etwas im Weg?
    const w = this.w, i = w.idx(x, z), y = this.H(x, z), nah = (a, b) => hypot(a - x, b - z) < 0.72; if (w.wk[i] || (w.occ[i] && BLD[w.bld(w.occ[i])?.t]?.walk !== 'open')) return false;
    for (const d of this.st.dead) if (abs(d.y - y) < 0.7 && nah(d.x, d.z)) return false; for (const e of this.stuerze) if (e.q !== q && e.q.lx !== undefined && nah(e.q.lx, e.q.lz)) return false; for (const r of this.R.values()) if (r.art === 'liegt' && nah(r.x, r.z)) return false; return true;
  }
  dumpf(q, x, y, z) { const f = this.fx; if (this.w.moat[this.w.idx(x, z)] === 2 || y < -0.42) { f.burst('splash', x, y + 0.2, z, { s: 1.3 }); const e = this.stuerze.find(e => e.q === q); if (e) e.nass = true; this.laut('splash', x, z, 0.7); return; } this.staub(x, y, z, 11, 1.25, 0.62, 0.55, FX.C.dust); this.laut('hit', x, z, 0.55); }
  gefallen(u) { // Ereignis die: true = hier erledigt
    const { w, st } = this, r = this.R.get(u.id), m = st.mem.get(u.id); if (UNITS[u.kind]?.engine) return; const kn = this.F.kinds[u.kind]; if (!kn || kn.def.beast || kn.def.ride) { if (r) this.frei(u.id); return; }
    const p = r || m; if (!p) return; const i = kachel(this, p.x, p.z), deck = w.nav.deck[i], obenauf = u.up && deck > NO_DECK && abs(p.y - deck) < 0.35, luft = !obenauf && p.y - this.H(p.x, p.z) > 0.5; if (!r && !obenauf && !luft) return;
    const seed = r ? r.seed : m.seed, d = { ...u, x: p.x, y: p.y, z: p.z, yaw: p.yaw, t: st.time, team: this.team(u.pl), seed, gr: m?.gr, c: w.pl[u.pl] }; st.dead.push(d); if (st.dead.length > st.maxTote) st.dead.shift();
    const L = { id: u.id, x: p.x, y: p.y, z: p.z, yaw: p.yaw, anim: -1, t: 0, ph: -1, size: kn.scale, seed, art: 'tot', tot: d }, lauf = r && this.stuerze.find(e => e.r === r); if (r?.seil && r.seil.art !== 'haengt') r.seil.art = r.seil.art === 'klettert' ? 'haengt' : 'faellt';
    if (lauf) { this.frei(u.id); lauf.d = d; lauf.r = L; this.lagen.set(u.id, L); return true; } // stirbt im Fallen: derselbe Sturz geht weiter, nur steht er nicht mehr auf
    if (r?.art === 'mit') { this.frei(u.id); L.art = 'mit'; L.s = r.s; L.q = r.q; L.u = r.u; L.anim = r.anim; L.at = 9; this.R.set(u.id, L); this.lagen.set(u.id, L); return true; }
    const am = r && (r.art === 'liegt' || r.art === 'auf'); if (am) { this.frei(u.id); d.t = st.time - 1.4; return true; } const q = r?.q, an = r?.art === 'leiter' && q; if (r) this.frei(u.id);
    if (luft || an) { this.lagen.set(u.id, L); let e = an ? [q.nx, q.nz] : r?.seil ? [r.seil.nx, r.seil.nz] : u.dir || [sin(p.yaw + PI), cos(p.yaw + PI)]; this.stuerz(L, { ex: e[0], ez: e[1], v: [0.9 + 0.5 * hash2(u.id, 2, 2), 0.3, (hash2(u.id, 6, 2) - 0.5) * 0.7], r0: 0.03 }); return true; }
    if (!obenauf) return true; this.vorrat = min(2.4, this.vorrat + 0.4); const k = u.dir && this.vorrat >= 1 ? this.absturz(p.x, p.z, deck, u.dir, u.id) : null;
    if (k) { this.vorrat--; this.lagen.set(u.id, L); this.stuerz(L, { ex: k.nx, ez: k.nz, rand: k.rand }); } else { d.x = u.x; d.z = u.z; this.hinlegen(d, w.idx(u.x, u.z)); } return true;
  }
  absturz(x, z, deck, dir, id) { // freie Kante in Schlagrichtung (60 Grad), Platz dahinter, niemand im Weg
    const w = this.w, i = kachel(this, x, z); let best = null, bc = 0.5; for (let d = 0; d < 4; d++) {
      const k = kante(this, i, d); if (!k) continue; const c = dir[0] * k.nx + dir[1] * k.nz; if (c < bc) continue; const sx = k.nz, sz = -k.nx, D = (k.x - x) * k.nx + (k.z - z) * k.nz, q = k.sims ? (k.x - x) * sx + (k.z - z) * sz : 0; if (abs(q) > 0.55 || D > 1.05) continue;
      const lx = k.x + k.nx * 1.3 + sx * q * 0, lz = k.z + k.nz * 1.3, j = w.idx(lx, lz), frei = n => !w.wk[n] && (!w.occ[n] || BLD[w.bld(w.occ[n])?.t]?.walk === 'open'); if (!w.inside(lx, lz, 1) || !frei(j) || !frei(k.j) || deck - this.H(lx, lz) < 1.3) continue; let zu = false; for (const r of this.oben) if (r.id !== id) { const a = (r.x - x) * k.nx + (r.z - z) * k.nz, b = (r.x - x) * sx + (r.z - z) * sz - q * cl(a / max(0.1, D), 0, 1); if (a > 0.1 && a < D + 0.1 && abs(b) < 0.27) { zu = true; break; } } if (zu) continue;
      bc = c; k.rand = { d: max(0.04, D - (k.sims ? 0.34 : 0.13)), q, sims: k.sims }; best = k; } return best;
  }
  hinlegen(d, i) { // bleibt oben liegen: längs zur Mauer und ganz auf dem Wehrgang, nicht quer durch die Brüstung
    const w = this.w, R = this.rand(i), [a, b] = [R[0] >= 0 || R[2] >= 0, R[1] >= 0 || R[3] >= 0]; let yaw = d.yaw; if (a !== b) { const t = a ? PI / 2 : 0; yaw = abs(weg(d.yaw, t)) < PI / 2 ? t : t + PI; yaw = d.yaw + weg(d.yaw, yaw) * 0.9; } const x = i % w.N, z = (i / w.N) | 0, e = 0.06, lx = this.klemm(d.x - x, R[3] + e, R[1] + e, R[3] >= 0, R[1] >= 0), lz = this.klemm(d.z - z, R[2] + e, R[0] + e, R[2] >= 0, R[0] >= 0); this.hin.push({ d, t: 0, x0: d.x, z0: d.z, y0: d.yaw, x1: x + lx, z1: z + lz, y1: yaw });
  }
  betten(dt) {
    for (let i = this.hin.length - 1; i >= 0; i--) { const h = this.hin[i], f = sm((h.t += dt) / 0.5); h.d.x = lerp(h.x0, h.x1, f); h.d.z = lerp(h.z0, h.z1, f); h.d.yaw = lerp(h.y0, h.y1, f); if (f >= 1) this.hin.splice(i, 1); }
  }

  // ---------- Ebenhoch: Mannschaft, Leute auf der Plattform, Übergang ----------
  besatzung(e, w) { // die Schiebemannschaft rückt mit dem Turm; oben warten Abbilder der nächsten Angreifer
    const u = e.u; if (e.ab > 0.01) for (const id of u.cw || []) { const c = w.unit(id); if (!c) continue; const r = this.lage(c, 'boden', null); r.tx = e.nx * e.ab; r.tz = e.nz * e.ab; r.schub = w.t; } if (e.i < 0 && !u.dock) return; if (e.leute.length >= 4 || e.such > w.t || (u.dock ? e.sek > KRACH - 0.3 : e.D > 20)) return;
    e.such = w.t + 12; const hat = new Set(e.leute.map(l => l.von)), N = w.near(u.x, u.z, 15).filter(q => q.mil && q.pl === u.pl && !q.up && !q.crew && !hat.has(q.id) && !UNITS[q.u].engine && UNITS[q.u].bdmg > 1 && !UNITS[q.u].mount && !UNITS[q.u].climbs).sort((a, b) => (a.x - u.x) ** 2 + (a.z - u.z) ** 2 - (b.x - u.x) ** 2 - (b.z - u.z) ** 2); for (const q of N.slice(0, 4 - e.leute.length)) this.neuling(e, q, 9);
  }
  neuling(e, q, s, ort) { const k = this.F.kinds[q.kind], seed = this.st.mem.get(q.id)?.seed ?? q.sd; const l = { von: q.id, kind: q.kind, seed, size: (0.97 + 0.06 * seed) * k.scale, s, x: 0, y: DECK, z: 0, yaw: 0, anim: ANIM.idle, t: 0, nr: e.nr++ % 32, X: ort?.x ?? e.x, Y: ort?.y ?? e.y + DECK, Z: ort?.z ?? e.z, W: ort?.yaw ?? e.yaw, ex: 0, ey: 0, ez: 0, fade: ort ? 0 : 1 }; if (s < 9) { e.welt(...STIEGE[0], P); l.ex = ort.x - P.x; l.ey = ort.y - P.y; l.ez = ort.z - P.z; } e.leute.push(l); return l; }
  leute(e, dt) {
    const W = STIEGE.length - 1; let k = 0; e.leer = e.leute.length && e.fertig ? e.leer + dt : 0; if (e.leer > 14) { const l = e.leute[e.leute.length - 1]; if (l) { l.fade += dt / 0.8; if (l.fade >= 1) { e.leute.pop(); e.leer = 12; } } } // kommt niemand mehr nach, leert sich die Plattform wieder
    for (const l of e.leute) { let x, y, z, an, yaw = 0; if (l.fade > 0 && e.leer <= 14) l.fade = max(0, l.fade - dt * 4); if (l.s < W) { const i = floor(l.s), f = l.s - i, A = STIEGE[i], B = STIEGE[i + 1], st = B[1] - A[1] > 0.7; l.s += dt * (st ? 1.05 : 1.5) / hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) * (st ? 1.5 : 1.3); x = lerp(A[0], B[0], f); y = lerp(A[1], B[1], f); z = lerp(A[2], B[2], f); an = st ? EXTRA.steig : ANIM.walk; l.ph = st ? (y / TRITT) % 1 : -1; if (!st) yaw = atan2(B[0] - A[0], B[2] - A[2]); if (l.s >= W) { l.x = x; l.z = z; } }
      else { const p = PLATZ[min(k++, PLATZ.length - 1)], q = 1 - exp(-dt * 3); if (l.s === 9 && !l.da) { l.x = p[0]; l.z = p[1]; } l.da = true; l.x += (p[0] - l.x) * q; l.z += (p[1] - l.z) * q; x = l.x; z = l.z; y = DECK; const los = e.sek > FALL && e.sek < OFFEN + 1.5; an = los && l.nr % 2 ? ANIM.cheer : e.sek > 0 && !los && l.nr % 3 === 0 ? ANIM.block : ANIM.idle; l.ph = -1; }
      if (l.anim !== an) { l.anim = an; l.t = 0; } else l.t += dt; e.welt(x, y, z, P); const c = exp(-dt * 5); l.X = P.x + (l.ex *= c); l.Y = P.y + (l.ey *= c); l.Z = P.z + (l.ez *= c); l.W += cl(weg(l.W, e.yaw + yaw), -7.5 * dt, 7.5 * dt); }
  }
  uebergang(r, e, u, x, y, z, a) { // wer unten in den Turm geht, reiht sich hinten an; über die Brücke läuft dafür der Vorderste von oben. So ist immer jemand zu sehen, und niemand schwebt durch die Bohlen
    const h = lerp(u.oy, u.y, a); r.f = r.fertig ? 1 : u.lk === 2 && u.path ? cl((h - u.sy) / ((r.ab ? this.H(u.tx, u.tz) : u.ty) - u.sy || 1), 0, 1) : r.v; if (r.ab) return this.hinunter(r, e, u, h, a);
    if (r.neu) { let i = e.leute.findIndex(l => l.da && l.von === r.id); if (i < 0) i = e.leute.findIndex(l => l.da && l.kind === u.kind); const l = i >= 0 ? e.leute.splice(i, 1)[0] : null, nr = q => 7e6 + (e.id % 4096) * 32 + q.nr; this.F.uebergib(r.id, e.leute.length < 16 ? nr(this.neuling(e, u, 0, r)) : -r.id); if (l) this.F.uebergib(nr(l), r.id); else { const m = this.st.mem.get(r.id); if (m) m.sicht = 0; } /* steht oben niemand, taucht er aus der Luke auf */ /* der Mann und sein Abbild tauschen die Plätze, jede Haltung bleibt, wo sie ist */ e.leer = 0; r.q0 = l ? [l.x, DECK, l.z] : [0.3, DECK - 0.8, -0.62]; e.welt(...r.q0, P); r.x = P.x; r.y = P.y; r.z = P.z; r.yaw = l?.W ?? e.yaw; r.neu = false; r.ex = r.ey = r.ez = r.ew = 0; r.v = 0; r.nr = ++this.nr; r.reihe = r.nr & 1; r.quer = r.reihe ? 0.21 : -0.21; }
    { let vor = 9; for (const q of this.R.values()) if (q !== r && q.art === 'turm' && q.q === e && !q.ab && q.reihe === r.reihe && (q.nr < r.nr) && q.v < vor) vor = q.v; if (this.anfang) r.v = r.f; r.v += cl(min(r.f, vor > 0.95 ? 1 : vor - 0.2) - r.v, 0, (r.v > 0.72 ? 0.65 : 1.3) * this.ds); /* der Satz von der Brücke auf den Wehrgang dauert so lang wie ein Sprung */ } const v = r.v, kx = e.nx, kz = e.nz, [mx, mz] = e.k, d = this.w.nav.deck[e.i];
    if (v < 0.24) { const f = v / 0.24; e.welt(lerp(r.q0[0], r.quer, f), lerp(r.q0[1], HINGE + 0.01, min(1, f * 1.4)), lerp(r.q0[2], FRONT, f), P); } else if (v < 0.72) { const f = (v - 0.24) / 0.48; e.cross(f, r.quer); } /* von der Plattform, wo der Turm wirklich steht, bis ans Ende der Brücke */ else { const f = (v - 0.72) / 0.28; e.cross(1, r.quer);
      P.x = lerp(P.x, mx - kx * 0.8 - kz * r.quer * 0.7, min(1, f * 1.2));
      P.z = lerp(P.z, mz - kz * 0.8 + kx * r.quer * 0.7, min(1, f * 1.2));
      P.y = lerp(P.y, d, f * f) + 0.16 * sin(PI * min(1, f * 1.3)) * (1 - f); }
    this.stelle(r, P.x, P.y, P.z, atan2(-kx, -kz)); this.zeige(r, ANIM.run, -1);
  }
  hinunter(r, e, u, h, a) { // wer über das Ebenhoch hinab will, läuft über die Brücke zurück und rutscht im Turm die Stiege hinunter
    if (r.neu) r.v = 0; const f = r.fertig || !u.path ? 1 : cl(1 - (h - this.H(u.tx, u.tz)) / (u.sy - this.H(u.tx, u.tz) || 1), 0, 1), i = e.i, [mx, mz] = e.k; r.v = min(1, r.v + cl(f - r.v, 0, 0.75 * this.ds)); const v = r.v; void a; let hin = atan2(e.nx, e.nz);
    if (v < 0.4) { const p = v / 0.4;
      if (p < 0.3) {
        e.cross(1, 0);
        const t = p / 0.3;
        P.x = lerp(mx - e.nx * 0.6, P.x, t);
        P.z = lerp(mz - e.nz * 0.6, P.z, t);
        P.y = lerp(this.w.nav.deck[i], P.y, sm(t)) + 0.12 * sin(PI * t);
      } else if (p < 0.8) e.cross((0.8 - p) / 0.5, 0);
      else {
        const t = (p - 0.8) * 5;
        e.welt(0.3 * t, lerp(HINGE + 0.01, DECK, t), lerp(FRONT, -0.5, t), P);
      }
    } else if (v < 0.95) { const p = (v - 0.4) / 0.55; e.welt(0.3, lerp(DECK, 0, p), lerp(-0.5, -1.0, p), P); hin += PI; } else e.welt(0.3, 0, lerp(-1.0, -1.7, (v - 0.95) / 0.05), P);
    this.stelle(r, P.x, P.y, P.z, hin); if (v >= 0.4 && v < 0.95) this.zeige(r, EXTRA.steig, ((-P.y / TRITT) % 1 + 1) % 1); else this.zeige(r, ANIM.run, -1); if (v >= 1) { r.art = 'los'; r.neu = true; }
  }
  // Zerstört: es knackt, dann kippt der Turm wie ein Baum nach hinten weg, kracht der Länge nach hin und zerbricht. Das Wrack danach zeigt der Baustein Feld
  turmsturz(e, aus) { /* aus: ausgebrannt, dann zerfällt er am Ort (sturm-feuer.js) und kippt nicht */ e.th = 0; e.om = 0.12; e.t = 0; e.auf = 0; { let a = 1.62; for (let d = 1.5; d < 5.6; d += 0.5) a = min(a, atan2(d - 0.9, this.H(e.x - e.si * d, e.z - e.co * d) - e.y)); e.boden = max(1.1, a); } e.q = { x: 0, y: 0, z: 0, nick: 0, roll: 0, f: e.f }; e.team = this.team(e.u.pl); e.rolle = (e.u.roll || 0) - e.ab; if (aus) this.abspringen(e); else this.kippend.push(e); this.S.steuer.delete(e.id); this.E.delete(e.id); const i = e.i, N = this.w.N;
    for (const r of this.R.values()) if (r.q === e && r.art === 'turm' && (r.ab || r.v < 0.42)) { r.spur = []; this.stuerz(r, { ex: -e.si, ez: -e.co, v: [1.3 + hash2(r.id, 2, 1), 0.4, (hash2(r.id, 1, 1) - 0.5) * 2.4], r0: 0.05 }); } if (i >= 0 && this.w.nav.deck[i] > NO_DECK) this.alt.set(i, new Leiter(this, { id: -e.id, tx: i % N, tz: (i / N) | 0, x: i % N + e.nx, z: ((i / N) | 0) + e.nz, pl: e.u.pl })); // wer noch im Turm steckt, geht mit; wen die Simulation weiterklettern lässt, der nimmt danach das Halteseil
    this.staub(e.x, e.y, e.z, 8, 1.2, 0.8, 0.5, FX.C.dust); e.welt(0, 1.6, 0, P); this.fx.burst('chips', P.x, P.y, P.z, { s: 1.6 }); this.st.shake(0.08, e.x, e.z); }
  kippen(e, dt) {
    e.t += dt; if (!e.auf) { for (let n = max(1, ceil(dt / 0.01)), h = dt / n; n > 0; n--) { e.om += 3.6 * sin(e.th + 0.06) * h; e.th += e.om * h; } if (e.th >= e.boden) { e.th = e.boden; e.auf = e.t; this.hinschlag(e); } } else { const q = e.t - e.auf; e.th = e.boden - hupf(q, 0.34, 0.05) - hupf(q - 0.34, 0.16, 0.01); }
    const c = 1 - cos(e.th), q = e.q, sink = e.auf ? max(0, e.t - e.auf - 11) / 3 : 0; q.x = -e.si * 0.98 * c; q.z = -e.co * 0.98 * c; q.y = 0.98 * sin(e.th) - 1.6 * sink; q.nick = -e.th; q.f = e.f; if (e.th > 0.3 && e.leute.length) this.abspringen(e); return sink >= 1; // liegt noch eine Weile da, dann versinkt der Rest
  }
  hinschlag(e) { // der ganze Turm auf einmal: Staub quillt an beiden Längsseiten heraus, Bohlen fliegen
    const f = this.fx, F = FX, X = -e.si, Z = -e.co, c = f.snowy(FX.C.dust, 0.8); for (let k = 0; k < 8; k++) { const d = 0.9 + k * 0.62; for (const s of [-1, 1]) { const x = e.x + X * d + Z * s * 0.75, z = e.z + Z * d - X * s * 0.75, y = this.H(x, z); for (let j = 0; j < 4; j++) { const v = F.rr(1.2, 3.2), o = f.p(F.T.dust, x, y + F.rr(0.05, 0.3), z, Z * s * v + F.rs(0.5), F.rr(0.2, 0.9), -X * s * v + F.rs(0.5), F.rr(1.3, 2.6), 0.4, F.rr(0.9, 1.5), c, 0.52 * f.dry); f.F[o + F.RISE] = 0.1; } if (k % 2) f.debris('beam', x, y + 0.35, z, Z * s * F.rr(0.6, 2.4) + F.rs(0.8), F.rr(1.6, 3.8), -X * s * F.rr(0.6, 2.4) + F.rs(0.8), [F.rr(0.35, 0.95), F.rr(0.6, 1.1), 1], F.pick(F.WOODS), F.rr(5, 9)); } }
    const x = e.x + X * 3, z = e.z + Z * 3; f.burst('chips', x, e.y + 0.9, z, { s: 2.2 }); this.st.shake(0.3, x, z); this.laut('collapse', x, z, 0.8); this.laut('raze', x, z, 1);
  }
  obenauf(e, l) { const b = l.y * sin(e.th), z = l.z - b; l.X = e.x + l.x * e.co + z * e.si; l.Y = e.y + l.y * cos(e.th) + 0.98 * sin(e.th); l.Z = e.z - l.x * e.si + z * e.co; }
  abspringen(e) { for (const l of e.leute) if (l.s >= STIEGE.length - 1) { this.obenauf(e, l); const id = 9e5 + (e.id * 32) % 90000 + l.nr, d = { id, kind: l.kind, x: l.X, y: l.Y, z: l.Z, yaw: l.W, pl: e.u.pl, up: 0, t: this.st.time, team: e.team, seed: l.seed }, L = { id, x: l.X, y: l.Y, z: l.Z, yaw: l.W, anim: -1, t: 0, ph: -1, size: l.size, seed: l.seed, art: 'tot', tot: d }; this.st.dead.push(d); this.lagen.set(id, L); this.stuerz(L, { ex: -e.si, ez: -e.co, v: [1.2 + e.om * 1.4 + hash2(id, 2, 1), -0.2, (hash2(id, 1, 1) - 0.5) * 2.4], r0: 0.05 }); } e.leute.length = 0; }

  // ---------- Mauersteiger ----------
  steigen(r, u, x, y, z, yaw, a) {
    const s = r.seil, c = u.cl, yw = atan2(-s.nx, -s.nz), o = (x - s.kx) * s.nx + (z - s.kz) * s.nz, l = (x - s.kx) * s.nz - (z - s.kz) * s.nx, D = max(0, o - 0.5), dt = this.ds; if (!c && !r.fertig) { if (s.art !== 'haengt') s.art = s.art === 'klettert' ? 'haengt' : 'faellt'; r.art = 'los'; r.neu = true; return; }
    if (!r.w0 && (c?.s || (D < 1.15 && abs(l) < 1))) r.w0 = c?.s && this.anfang ? this.T - 30 : this.T + 4 * hash2(r.id, 8, 8); const t = r.w0 ? (this.T - r.w0) / 10 : -1; // nicht alle im Gleichtakt
    if (t < BISS) { const b = max(o, WURF), q = l * sm(D / 1.6), [X, Z] = s.o(b, q); this.stelle(r, X, this.H(X, Z), Z, t < 0 ? yaw : yaw + weg(yaw, yw) * sm(t / 0.2)); if (t < 0) { if (c?.s) this.zeige(r, ANIM.idle, -1); else r.anim = -1; return; } this.zeige(r, EXTRA.haken, cl(t / 0.95, 0, 0.999)); const h = this.griff(r, s); h.y = r.y + 0.86 * r.size;
      if (t >= LOSL) { if (s.art === 'hand') { s.art = 'flug'; s.v0 = [h.x, h.y + 0.15, h.z]; } const f = (t - LOSL) / (BISS - LOSL), [ex, ez] = s.o(-0.2), k = s.hak; k.x = lerp(s.v0[0], ex, f); k.z = lerp(s.v0[2], ez, f); k.y = lerp(s.v0[1], s.T + 0.03, f) + 4 * 0.75 * f * (1 - f); k.d = 2.6 * (1 - f); } return; }
    if (s.art !== 'klettert' && s.art !== 'haengt') { s.art = 'klettert'; r.v = 0; this.funke(s); } const yo = s.T - 0.36; if (c) { const rest = max(0.05, (s.T - 0.23 - y) / 1.1); r.v = min(0.985, r.v + (1 - r.v) * min(1, dt / rest)); } else r.v = min(1, r.v + dt / 0.36);
    if (!r.fertig) { const e = sm((t - BISS) / 0.2), [X, Z] = s.o(lerp(WURF, SEILWAND - 0.09, e)), Y = lerp(s.y0 + 0.06, yo, r.v + 0.2 * (hash2(r.id, 4, 8) - 0.5) * sin(PI * r.v)); this.stelle(r, X, lerp(this.H(X, Z), Y, e), Z, yw); this.zeige(r, e < 0.5 ? ANIM.run : EXTRA.seil, e < 0.5 ? -1 : (Y / 0.4) % 1); this.griff(r, s); r.oy = r.y; r.v1 = r.v; return; }
    const q = r.v < 1 ? sm((r.v - r.v1) / max(0.01, 1 - r.v1)) : 1, [X, Z] = s.o(SEILWAND - 0.09); s.art = 'haengt'; if (!r.los) { r.los = true; s.t = 0; } this.stelle(r, lerp(X, x, q), lerp(yo, y, q) + 0.5 * sin(PI * q), lerp(Z, z, q), yw); this.zeige(r, ANIM.run, -1); if (r.v >= 1) r.los = false;
  }

  // ---------- Gedränge: nur im Bild ----------
  halt(r, a, b) { const N = this.w.N, i = this.w.idx(a, b), R = this.rand(i), x = i % N, z = (i / N) | 0, X = x + this.klemm(a - x, R[3], R[1], R[3] >= 0, R[1] >= 0) - a - (r.hx ||= 0), Z = z + this.klemm(b - z, R[2], R[0], R[2] >= 0, R[0] >= 0) - b - (r.hz ||= 0), d = hypot(X, Z), k = this.anfang || d <= 3 * this.dt ? 1 : 3 * this.dt / d; r.hx += X * k; r.hz += Z * k; return [a + r.hx, b + r.hz]; } // letzte Sicherung im Bild, weich nachgeführt: nie in der Brustwehr, nie über der Hofkante. Rechnet im Raster, krone() legt den Punkt danach auf die gezeichnete Mauer
  // Freier Rand je Kachel [+z, +x, −z, −x]: 0,12 vor der Brustwehr, 0,1 vor der Hofkante, −1 = dort geht es weiter
  rand(i) {
    let R = this.raender.get(i); if (R) return R; const w = this.w, N = w.N; R = [-1, -1, -1, -1]; if (w.wk[i]) for (let d = 0; d < 4; d++) { const e = (this.st.walls?.cls[i] >> (4 * d)) & 15; R[d] = e === AUSSEN ? 0.33 : e === 1 ? 0.11 : e === 3 ? 0.25 : e === 5 ? 0.12 : -1; }
    else { const b = w.bld(w.occ[i]); if (b && b.t !== 'stairs' && w.nav.deck[i] > NO_DECK) { const x = i % N, z = (i / N) | 0, m = b.t === 'lookout' ? 0.2 : 0.32, L = [z === b.z + b.d - 1, x === b.x + b.w - 1, z === b.z, x === b.x]; for (let d = 0; d < 4; d++) if (L[d] && !w.nav.deckStep(i, i + DX[d] + DZ[d] * N)) R[d] = m; if (b.t === 'towerRd') R.rund = [b.cx, b.cz, 1.76]; } } this.raender.set(i, R); return R;
  }
  klemm(v, lo, hi, a, b) { const L = a ? lo : -9, R = b ? 1 - hi : 9; return L > R ? (L + R) / 2 : cl(v, L, R); }
  gedraenge(w) {
    const O = this.oben, Z = this.zellen, N = w.N, T = w.t; for (const c of Z.values()) c.length = 0; if (Z.size > 900) Z.clear();
    for (const r of O) { const u = r.u; r.i = w.idx(u.x, u.z); r.zug = !!u.path; r.px = u.x + r.tx * (r.zug ? 0.5 : 0.92); r.pz = u.z + r.tz * (r.zug ? 0.5 : 0.92); let c = Z.get(r.i); if (!c) Z.set(r.i, c = []); c.push(r); r.kampf = HIEB.has(u.anim) && T - u.at < 12; r.nahf = null; r.fd = 9; }
    const H = this.hinder(w), iters = O.length > 80 ? 2 : 3; for (let it = 0; it < iters; it++) for (const r of O) {
      const u = r.u; for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++) { const c = Z.get(r.i + dx + dz * N); if (c) for (const q of c) { if (q.id <= r.id) continue; let X = q.px - r.px, Y = q.pz - r.pz, d2 = X * X + Y * Y; if (!it) { const b = hypot(X, Y), foe = w.foe(u.pl, q.u.pl); if (foe && b < 2.2) { if (b < r.fd) { r.fd = b; r.nahf = q; } if (b < q.fd) { q.fd = b; q.nahf = r; } } if (b < 1.6) { if (q.kampf) r.dabei = T; if (r.kampf) q.dabei = T; } } if (d2 > 0.1521 || Math.abs(q.u.y - u.y) > 0.6) continue; let d = sqrt(d2); if (d < 0.01) { const a = (r.id * 7 % 11) * 0.57; X = sin(a) * 0.01; Y = cos(a) * 0.01; d = 0.01; } const k = (0.39 - d) / d * (it ? 0.5 : 0.42), wr = r.zug ? 0.25 : 1, wq = q.zug ? 0.25 : 1; r.px -= X * k * wr; r.pz -= Y * k * wr; q.px += X * k * wq; q.pz += Y * k * wq; } }
      const R = this.rand(r.i), x = r.i % N, z = (r.i / N) | 0; if (!r.zug || it === 2) { let lx = this.klemm(r.px - x, R[3], R[1], R[3] >= 0, R[1] >= 0), lz = this.klemm(r.pz - z, R[2], R[0], R[2] >= 0, R[0] >= 0); if (r.zug) { lx = lerp(r.px - x, lx, 0.6); lz = lerp(r.pz - z, lz, 0.6); } r.px = x + lx; r.pz = z + lz; if (R.rund) { const [cx, cz, m] = R.rund, X = r.px - cx, Y = r.pz - cz, d = hypot(X, Y); if (d > m) { r.px = cx + X / d * m; r.pz = cz + Y / d * m; } } }
      for (const h of H) { const X = r.px - h.x, Y = r.pz - h.z; if (abs(X) + abs(Y) > 2) continue; const o = X * h.nx + Y * h.nz, l = X * h.nz - Y * h.nx; if (o > h.o0 && o < 0.2 && abs(l) < h.b) { const k = h.o0 - o; r.px += h.nx * k; r.pz += h.nz * k; } } // Fallbrücke und Leiterkopf ragen herein
    }
    let kand = 0, akt = 0; for (const r of O) if (r.dabei === T && !r.kampf) { kand++; if (r.g && T - r.gt < 11) akt++; }
    for (const r of O) { const u = r.u; r.tx = cl(r.px - u.x, -0.45, 0.45); r.tz = cl(r.pz - u.z, -0.45, 0.45); const f = r.nahf; r.yan = !!f && u.anim === 'idle' && !r.zug && (r.dabei === T || r.fd < 1.3); if (r.yan) r.yt = atan2(f.px - r.px, f.pz - r.pz); if (r.g && T - r.gt >= (r.g === 'block' ? 12 : 10)) r.g = null;
      if (r.g || !r.yan || akt >= max(1, kand * 0.35)) continue; const D = UNITS[u.u], ansatz = f.kampf && T - f.u.at < 6 && r.fd < 1.25; if (ansatz && (u.id + T) % 3 === 0) { r.g = 'block'; r.gt = T; akt++; } else if (!D.rng && r.fd < 1.7 && hash2(u.id, floor((T + u.id * 5) / 13), 41) < 0.3 && SCHLAG[D.type]) { r.g = SCHLAG[D.type]; r.gt = T; akt++; } }
  }
  hinder(w) { const H = this._hinder ||= []; H.length = 0; for (const L of this.L.values()) if (L.art === 'steht' || L.last > AUFSCHLAG - 0.3) H.push({ ...L.raster, o0: -0.47, b: 0.3 }); for (const e of this.E.values()) if (e.u.dock && e.sek > FALL && e.i >= 0) { const i = e.i, g = w.idx(e.u.x, e.u.z), a = g % w.N - i % w.N, c = ((g / w.N) | 0) - ((i / w.N) | 0); H.push({ x: i % w.N + 0.5 + a * 0.5, z: ((i / w.N) | 0) + 0.5 + c * 0.5, nx: a, nz: c, o0: ABST + 0.03 - BRUECKE * cos(e.tief) - 0.24, b: 0.66 }); } return H; }
  amFuss(w) { // wer am Boden im Weg steht, macht Leiterfuß und Turm frei, und zwar ohne sich dabei auf die Füße zu treten. la, lb = Richtung am Hindernis entlang: so werden Deckungsgleiche getrennt, nicht hinein
    const T = w.t, U = this.fuss, nimm = u => { if (!u.mil || u.up || u.crew || UNITS[u.u].engine) return; let r = this.R.get(u.id); if (r && r.art !== 'boden' && r.art !== 'los' || r?.schub === T) return; r = this.lage(u, 'boden', null); r.schub = T; r.zug = !!u.path; r.px = u.x + r.tx * 0.9; r.pz = u.z + r.tz * 0.9; r.la = r.lb = 0; U.push(r); }; U.length = 0;
    for (const L of this.L.values()) for (const u of w.near(L.x - L.nx * 0.1, L.z - L.nz * 0.1, 1.15)) nimm(u); for (const e of this.E.values()) if (e.ab > 0.3) for (const u of w.near(e.x, e.z, 1.75)) nimm(u);
    for (const e of this.kippend) for (const u of w.near(e.x - e.si * 3.2, e.z - e.co * 3.2, 2.9)) nimm(u); for (let it = 0; it < 4 && U.length; it++) for (let a = 0; a < U.length; a++) { const r = U[a]; if (!r.zug) for (let b = a + 1; b < U.length; b++) { const q = U[b]; if (q.zug) continue; let X = q.px - r.px, Z = q.pz - r.pz, d = hypot(X, Z); if (d > 0.4) continue; const f = 0.4 - d; if (d < 0.15) { const l = q.la || r.la || q.lb || r.lb; X = l ? q.la || r.la : sin(r.id); Z = l ? q.lb || r.lb : cos(r.id); d = 1; } const k = f / d * 0.5; r.px -= X * k; r.pz -= Z * k; q.px += X * k; q.pz += Z * k; }
      for (const L of this.L.values()) { const X = r.px - L.kx, Z = r.pz - L.kz; if (abs(X) + abs(Z) > 3) continue; const o = X * L.nx + Z * L.nz, l = X * L.nz - Z * L.nx; if (o < -0.2 || o > L.df + 0.32 || abs(l) > 0.42) continue; const k = (l > 0.02 || (abs(l) <= 0.02 && r.id & 1) ? 0.45 : -0.45) - l; r.px += L.nz * k; r.pz -= L.nx * k; r.la = L.nx; r.lb = L.nz; }
      for (const e of this.kippend) { const X = r.px - e.x, Z = r.pz - e.z, o = -X * e.si - Z * e.co, l = X * e.co - Z * e.si; if (o < 0.6 || o > 5.9 || abs(l) > 0.92) continue; const k = (l >= 0 ? 0.95 : -0.95) - l; r.px += e.co * k; r.pz -= e.si * k; }
      for (const e of this.E.values()) { if (e.ab < 0.3) continue; const X = r.px - e.x, Z = r.pz - e.z; if (abs(X) + abs(Z) > 3.2) continue; const o = X * e.nx + Z * e.nz, l = X * e.nz - Z * e.nx; if (o < -0.62 || o > 1.22 || abs(l) > 1.05) continue; const s = (l >= 0 ? 1.08 : -1.08) - l, h = 1.26 - o; if (abs(s) < h + 0.25) { r.px += e.nz * s; r.pz -= e.nx * s; r.la = e.nx; r.lb = e.nz; } else { r.px += e.nx * h; r.pz += e.nz * h; r.la = e.nz; r.lb = -e.nx; } } }
    for (const r of U) { r.tx = cl(r.px - r.u.x, -1.6, 1.6); r.tz = cl(r.pz - r.u.z, -1.6, 1.6); } for (const r of this.R.values()) if (r.art === 'boden' && r.schub !== T) r.tx = r.tz = 0;
  }
  aufraeumen() { let n = 0, a = null; for (const L of this.unten) if (L.art === 'liegt' && L.t < L.bleibt) { n++; if (!a || L.t > a.t) a = L; } if (n > 12) a.bleibt = a.t; } // höchstens ein Dutzend liegt herum, die älteste versinkt zuerst
  geste(u) { const r = this.R.get(u.id); return r && r.art === 'oben' && r.g && this.F?.lagen ? r.g : undefined; }

  // ---------- Ereignisse und Effekte ----------
  event(e, w) {
    switch (e.k) {
      case 'die': return this.gefallen(e.u);
      case 'leiter': if (e.was === 'stoss') { let L = this.L.get(e.id); if (!L) for (const q of this.L.values()) if (q.i === e.tz * w.N + e.tx) L = q; if (L) { this.L.delete(L.id); this.weg.add(e.id).add(L.id); L.stossen(); L.helfer(0, 0); this.verlassen(L); this.unten.push(L); this.aufraeumen(); } } break;
      case 'wall': case 'built': case 'ready': case 'gone': this.raender.clear(); break;
      case 'fx': if (e.id === 'collapse') { for (const q of this.E.values()) if (q.u.hp <= 0 && hypot(q.u.x - e.x, q.u.z - e.z) < 0.4) { this.turmsturz(q, this.st.sturm?.baustein('sturm-feuer')?.G.get(q.id)?.russ > 0.6); return true; } } else if (e.id === 'dust' && this.unten.some(L => L.art === 'kippt' && L.t < 0.05 && hypot(L.x - e.x, L.z - e.z) < 1.5)) return true; break; // der Staub gehört zum Aufschlag, nicht zum Stoß
    } void w;
  }
  laut(id, x, z, vol) { this.g?.play?.(id, { x, z, vol }); }
  staub(x, y, z, n, v, s, a, c) { const f = this.fx, F = FX; c = f.snowy(c, 0.8); n = ceil(n * 0.6); a *= 0.66; s *= 1.25; // wenige große, dünne Ballen statt einer Reihe Wattebäusche
    for (let i = 0; i < n; i++) { const w = TAU * (i + F.rnd()) / n, k = v * F.rr(0.5, 1), o = f.p(F.T.dust, x + cos(w) * 0.14 * s, y + 0.08 * s, z + sin(w) * 0.14 * s, cos(w) * k, F.rr(0.15, 0.6) * v * 0.6, sin(w) * k, F.rr(0.8, 1.5), 0.2 * s, F.rr(0.6, 1.0) * s, c, a * f.dry); f.F[o + F.RISE] = 0.08; } }
  anschlag(L) { L.punkt(L.Sc, 0, P); const { x, y, z } = P; this.staub(x, L.T, z, 10, 1.05, 0.7, 0.55, FX.C.stone); this.staub(L.x, L.y, L.z, 8, 0.9, 0.72, 0.5, FX.C.dust); this.fx.burst('chips', x, y, z, { s: 0.6 }); this.st.shake(0.05, L.x, L.z); this.laut('ladder', L.x, L.z, 1); }
  aufprall(L, s) { const X = L.vx() * -s, Z = L.vz() * -s; for (let d = 0.5; d < L.Lg; d += 0.62) { const x = L.x + X * d, z = L.z + Z * d; this.staub(x, this.H(x, z), z, 6, 0.8 + 0.18 * d, 0.68 + 0.08 * d, 0.55, FX.C.dust); } const x = L.x + X * L.Lg * 0.8, z = L.z + Z * L.Lg * 0.8; this.fx.burst('chips', x, this.H(x, z) + 0.1, z, { s: 0.7 }); const b = L.bruch; // am Bruch springen Sprossen heraus
    if (b) { const d = b.j * STK * L.k, x = L.x + X * d, z = L.z + Z * d, y = this.H(x, z) + 0.12; this.fx.burst('chips', x, y, z, { s: 1.3 }); for (let i = 0; i < 5; i++) this.fx.debris('beam', x + FX.rs(0.2), y, z + FX.rs(0.2), X * FX.rr(-0.6, 1.8) + FX.rs(1.5), FX.rr(1.8, 3.8), Z * FX.rr(-0.6, 1.8) + FX.rs(1.5), [FX.rr(0.2, 0.44), 0.32, 0.5], LATTEN[i & 1], FX.rr(12, 20)); }
    this.st.shake(0.08, x, z); this.laut('ladder', x, z, 1); this.laut('raze', x, z, 0.35); }
  krach(e) { const f = this.fx, i = e.i, [mx, mz] = e.k, T = this.w.nav.deck[i] + 0.7; for (const q of [-0.42, 0, 0.42]) { const x = mx - e.nx * 0.1 + e.nz * q, z = mz - e.nz * 0.1 - e.nx * q; this.staub(x, T, z, 8, 1.5, 0.75, 0.52, FX.C.stone); } e.welt(0, DECK, 0.45, P); this.staub(P.x, P.y, P.z, 6, 0.8, 0.5, 0.4, FX.C.dust); for (let k = 0; k < 7; k++) { const q = FX.rs(0.45); f.debris('beam', mx + e.nz * q, T + 0.12, mz - e.nx * q, e.nx * FX.rr(-1.4, 1.8) + FX.rs(0.8), FX.rr(1.4, 3.2), e.nz * FX.rr(-1.4, 1.8) + FX.rs(0.8), [FX.rr(0.14, 0.3), 0.3, 0.6], FX.pick(FX.WOODS), 2.6); } f.burst('chips', mx, T + 0.1, mz, { s: 1.4 }); this.st.shake(0.18, mx, mz); this.laut('ram', mx, mz, 1); this.laut('raze', mx, mz, 0.5); }
  funke(s) { const [x, z] = s.o(-0.05), y = s.T + 0.04, f = this.fx; for (let k = 0; k < 5; k++) FX.spark(f, x, y, z, 1.6, FX.C.pale, 0.03); const o = f.p(FX.T.glint, x, y + 0.05, z, 0, 0, 0, 0.35, 0.1, 0.22, FX.C.pale, 0.9); void o; this.staub(x, y, z, 3, 0.5, 0.35, 0.4, FX.C.stone); this.laut('sword_a', x, z, 0.4); }

  // ---------- Zeichnen: nach allen Figuren der Bühne, Geräteliste ist offen ----------
  figuren(add, o_, S) {
    if (!this.F?.lagen) return; const mem = this.st.mem, o = this.o; for (const r of this.R.values()) { const m = mem.get(r.id); if (m) { m.x = r.x; m.y = r.y; m.z = r.z; m.gier = r.yaw; } } // Balken, Ringe und Mausziel folgen dem Bild
    const mann = (l, id, team, pl) => { o.tracht = this.w.pl[pl]?.partei || undefined; o.team = team; o.seed = l.seed; o.scale = 0.97 + 0.06 * l.seed; o.fade = cl(l.fade, 0, 1); o.id = id; this.ein(add, l, o); };
    for (const e of this.E.values()) { const m = mem.get(e.id), team = this.team(e.u.pl); if (m && this.S.steuer.has(e.id)) { m.x = e.x; m.y = e.y; m.z = e.z; } for (const l of e.leute) mann(l, 7e6 + (e.id % 4096) * 32 + l.nr, team, e.u.pl); }
    for (const e of this.kippend) { const id = -1 - e.id; this.S.steuer.set(id, e.q); S.add('belfry', e.x, e.y, e.z, e.yaw, { id, roll: e.rolle, team: e.team, build: 1, seed: 0.5, dmg: 0.5 }); this.S.steuer.delete(id); for (const l of e.leute) { this.obenauf(e, l); mann(l, 7e6 + (e.id % 4096) * 32 + l.nr, e.team, e.u.pl); } }
    for (const h of this.fliehend) mann(h, 8e6 + h.nr % 4096, this.team(h.pl), h.pl);
    for (const L of this.L.values()) { L.zeichne(S, this.team(L.pl)); if (L.hilfe?.X !== undefined) mann(L.hilfe, 8e6 + L.hilfe.nr % 4096, this.team(L.pl), L.pl); } for (const L of this.unten) L.zeichne(S, this.team(L.pl)); for (const s of this.seile) s.zeichne(S, this.team(s.pl));
  }
  ein(add, l, o) { const q = this.hilf ||= { x: 0, y: 0, z: 0, yaw: 0, anim: 0, t: 0, ph: -1 }; q.x = l.X; q.y = l.Y; q.z = l.Z; q.yaw = l.W; q.anim = l.anim; q.t = l.t; q.ph = l.ph ?? -1; this.lagen.set(o.id, q); add(l.kind, l.X, l.Y, l.Z, l.W, l.anim, l.t, o); this.lagen.delete(o.id); }
}
