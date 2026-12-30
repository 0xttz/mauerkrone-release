// Die Bewegungsschicht: Für Leute auf dem Marsch schreibt nur diese Datei, wo sie am Ende eines Takts stehen. Schalter und Zahlen: MARSCH.LAUF in js/data/marsch.js, 0 = js/sim/fluss.js wie früher.
// 1 Anfang des Takts (beginne): wer gehört dazu.
// 2 Wunsch: Die Regeln für Weg (wegSchritt statt step() in move.js), Platz am Ziel (ankunft.js) und Spur im Glied (glied.js) sagen, wohin und wie schnell, und rücken selbst nicht. Verschiebt eine noch nicht umgestellte Regel einen Mann doch, gilt das als Wunsch.
// 3 Alle zusammen (tickLauf, Ende von tickArmy), nach dem Stand des Taktbeginns: wer mitgeht, bleibt in seiner Bahn und reiht sich hinter dem Vordermann ein, nur Fremden und Stehenden weicht er früh aus, dann Drehrate und Beschleunigung, Abstand mit weichem Rand, dann einmal rücken, von vorn nach hinten. Näher als der harte Kern kommt dabei keiner an einen anderen heran.
// Ordnung vor Ausweichen: Jeder behält seinen seitlichen Versatz zum Weg (versetzt), vor einer Engstelle zieht er sich auf ihre Breite zusammen. Die Breite steht in der Karte, eine Regel für einzelne Orte gibt es nicht.
// Wer nicht dazugehört (Gegner, Kämpfende, Leute vor Leiter und Treppe), ist ein Hindernis und wird nicht bewegt.
// Am Mann, alles im Spielstand: u.lf = { T Takt der Zugehörigkeit, v Tempo in Kacheln je Takt, vx/vz Schritt des Takts davor, x/z Blick als Vektor, y der Blickwinkel dazu, q Ausweichen zur Seite, s auf welche Seite und b bis zu welchem Takt er dabei bleibt, w so viele Takte kommt er nicht voran, d bis zu welchem Takt er sich durch Stehende zwängt, p wann ihn zuletzt einer gedrückt hat, r so viele Kacheln hat er unterwegs verloren und holt sie auf, W Wunsch dieses Takts, danach wieder leer }. Ein Fach statt vieler Felder: Der Mann hat schon zweihundert, jeder Griff hinein kostet
// Kein Zufall. Wer zuerst rückt, hängt am Ort, nicht an der Nummer. Nur Grundrechenarten und Wurzel, auch für die Winkel (vektor, winkelVon): So rechnet jeder Rechner gleich.
import { MARSCH } from '../data/marsch.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { hyp } from './unit.js';
import { setAnim, seg, recordEntry } from './move.js';
import { aufBahn, umrundet, voraus, freieGerade } from './weg.js';
import { gefuehrt } from './fluss.js';
import { verbandVon, feldschlacht } from './verband.js';
import { reihen } from './antritt.js';
import { ausweichKraft, umgehe } from './hindernis.js';

const _h = [0, 0];

const { abs, min, max, floor, sign, sqrt, PI } = Math, K = MARSCH.LAUF, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// Blickwinkel → Vektor [sin, cos] und zurück, als Reihen auf ein Achtel des Kreises
export function vektor(yaw) {
  const n = floor(yaw / (PI / 2) + 0.5), a = yaw - n * (PI / 2), q = a * a, s = a * (1 - q / 6 * (1 - q / 20 * (1 - q / 42 * (1 - q / 72 * (1 - q / 110))))), c = 1 - q / 2 * (1 - q / 12 * (1 - q / 30 * (1 - q / 56 * (1 - q / 90 * (1 - q / 132)))));
  const k = ((n % 4) + 4) % 4; return k === 0 ? [s, c] : k === 1 ? [c, -s] : k === 2 ? [-s, -c] : [-c, s];
}
export function winkelVon(x, z) { // wie atan2(x, z)
  const a = abs(x), b = abs(z), g = max(a, b); if (g === 0) return 0; let t = min(a, b) / g, r = 0; t = t / (1 + sqrt(1 + t * t)); t = t / (1 + sqrt(1 + t * t)); const q = t * t; r = 4 * t * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q * (1 / 11 - q / 13))))));
  if (a > b) r = PI / 2 - r; if (z < 0) r = PI - r; return x < 0 ? -r : r;
}
export const dabei = (w, u) => !!u.lf && u.lf.T === w.t;
// Darf ein Mann dort stehen? Haus, Wand und ein geschlossenes Tor sind zu. Auf der Kachel, auf der er schon steht, darf er sich immer rühren, und wen das Tor unter dem Bogen einschließt, der darf hinaus
function offen(w, m, x, z) {
  if (!(x >= 1 && z >= 1 && x < BREIT - 1 && z < BREIT - 1)) return false; const i = (z | 0) * BREIT + (x | 0); if (ZU[i] === 0) return true; const a = TI[m]; if (i === a) return true; const u = U[m]; if (ZU[i] === 2 && w.occ[a] === w.occ[i]) return true; return w.nav.pass(i, u.pl) && torOffen(w, i);
}
const schmal = (x, z) => { const i = (z | 0) * BREIT + (x | 0); return ZU[i - 1] > 0 && ZU[i + 1] > 0 || ZU[i - BREIT] > 0 && ZU[i + BREIT] > 0; }; // Wand links und rechts
function torOffen(w, i) { const b = w.bld(w.occ[i]), g = b && (b.gate || w.bridgeGate(b)); return !g || g.open >= 0.8; }
// Führt sein Weg gleich über Leiter oder Treppe? Dort gilt das Anstehen aus enge.js
const ebenen = (w, u, n) => { if (u.path) for (let k = u.pi; k < u.path.length && k <= u.pi + n; k++) if (u.path[k] >= w.nav.S) return true; return false; };

const FUEHRT = []; let HEER = -1; // je Takt: Führt der Spieler alle seine Leute selbst (gefuehrt in fluss.js)? Nur beim Heer unter dem Hauptmann muss man jeden einzeln fragen
function gehoert(w, u) {
  if (!u.mil || u.hp <= 0 || u.up || u.tg || u.crew || u.pl < 0) return false; const o = u.o || u.vo; if (o ? o.k !== 'move' : !K.glied || !u.vb) return false;
  if (u.rm || u.lk || u.cl || u.under || u.dock || u.inside || u.bt > w.t || UNITS[u.u].engine || !(FUEHRT[u.pl] || HEER === u.pl && gefuehrt(w, u)) || ebenen(w, u, 1)) return false;
  if (o) return true; const V = verbandVon(w, u); return !!V && V.bef === 'halten' && (V.ph === 'marsch' || V.ph === 'steht') && V.fd > T.SICHT;
}
// Vor tickFluss. Wer dazugehört, für den ruhen fluss.js, apart/ruecke (army.js) und das Anstehen auf ebener Erde (enge.js): Sie lesen flT
export function beginne(w) { if (!K.an || !K.feld && feldschlacht(w)) return; sammle(w); }
function sammle(w) {
  const t = w.t; VOLL = 0; HEER = w.flags.heer?.von ?? -1; for (let p = 0; p < w.pl.length; p++) FUEHRT[p] = !!MARSCH.FLUSS.an && !w.pl[p].ai && w.flags.lauf?.von !== p && HEER !== p; for (const u of w.units) if (gehoert(w, u)) {
    const L = u.lf ||= { T: -1, v: 0, vx: 0, vz: 0, x: 0, z: 1, y: -9, q: 0, s: 0, b: 0, w: 0, d: 0, p: -99, r: 0, W: null };
    if (L.T !== t - 1) { L.vx = u.x - (u.flx ?? u.x); L.vz = u.z - (u.flz ?? u.z); L.v = hyp(L.vx, L.vz); if (L.v > 0.4) L.v = L.vx = L.vz = 0; L.q = L.s = L.b = L.w = L.r = 0; } L.T = u.flT = t; u.flV = 1; L.W = null;
  }
}
// Wohin will er? (x, z) der nächste Punkt, v Kacheln je Takt, rest so weit ist es bis zum Anhalten, blick Vektor, wenn er beim Gehen woanders hinsehen soll
export function wunsch(w, u, x, z, v, rest = Infinity, bx = 0, bz = 0) { let W = u.lf.W; if (!W) { W = u.lf.W = VORRAT[VOLL] ||= [0, 0, 0, 0, 0, 0, 0]; VOLL++; } W[0] = x; W[1] = z; W[2] = v; W[3] = rest; W[4] = bx; W[5] = bz; W[6] = 0; }
const VORRAT = []; let VOLL = 0; // Wünsche gelten nur einen Takt, ihre Fächer werden wiederverwendet: tausend neue je Takt kosten sonst Aufräumzeit
// Eigene Bahn neben dem gemeinsamen Weg: Er behält den seitlichen Versatz, den er gerade hat, statt auf die Linie zurückzudrängen. Wo der Weg enger wird, zieht sich der Versatz auf die Breite der Stelle zusammen, und zwar schon ein Stück davor.
// (x, z) Punkt voraus auf dem Weg, (ex, ez) Richtung des Wegs dort, (ax, az) ein Punkt der Linie, weit so weit reicht dieses Stück noch. Ergebnis in BAHN
const BAHN = [0, 0];
function versetzt(w, u, x, z, ex, ez, ax, az, weit, letzt) {
  BAHN[0] = x; BAHN[1] = z; const nx = ez, nz = -ex; let o = clamp((u.x - ax) * nx + (u.z - az) * nz, -K.bahn, K.bahn); if (letzt) o *= min(1, weit / K.bahnende); if (abs(o) < 0.05) return;
  const s = sign(o); let b = abs(o); for (let d = 0; d <= weit && d <= 2; d += 1) b = min(b, platzQuer(w, u, x + ex * d, z + ez * d, nx * s, nz * s, b) + d * 0.5);
  BAHN[0] = x + nx * s * b; BAHN[1] = z + nz * s * b;
}
// So viel Platz ist dort zur Seite, höchstens b
function platzQuer(w, u, x, z, nx, nz, b) {
  for (let v = 0; ; v += 0.3) { const q = min(v, b) + K.wand, i = w.idx(x + nx * q, z + nz * q); if (!w.nav.pass(i, u.pl)) { const k = nx > 0.5 ? (i % w.N) - x : nx < -0.5 ? x - (i % w.N) - 1 : nz > 0 ? floor(i / w.N) - z : z - floor(i / w.N) - 1; return clamp(k - K.wand, 0, max(0, min(v, b))); } if (v >= b) return b; }
}
// Statt step(): den Knotenpfad lesen, ohne zu rücken. undefined = hier gilt step()
export function wegSchritt(w, u, spd, anim) {
  const S = w.nav.S; if (ebenen(w, u, 1)) { verlasse(u); return undefined; }
  let f = 1; const t = w.map.ter[w.idx(u.x, u.z)]; if (t === TER.SHALLOW) f = 0.55; else if (t === TER.MARSH) f = 0.62; if (w._sn) { const s = w.schutt[w.idx(u.x, u.z)]; if (s > 15) f *= max(0.5, 1 - s / 230); }
  for (;;) {
    const n = u.path[u.pi]; if (n === undefined) { u.path = null; return 'arrived'; } if (n >= S || u.path[u.pi + 1] >= S) { verlasse(u); return undefined; } if (!w.nav.walk(n, u.pl)) { u.path = null; return 'blocked'; }
    if (w.nav.solid[n] === 2 && !torOffen(w, n) && w.occ[w.idx(u.x, u.z)] !== w.occ[n]) { setAnim(w, u, 'idle'); return 'wait'; }
    if (u.lf.w % 5 === K.eng && w.nav.solid[n] !== 2 && !freieGerade(w, u.x, u.z, u.tx, u.tz, 0)) { u.path = null; return 'blocked'; } // Kameraden haben ihn neben die Öffnung an die Wand gedrückt, sein Weg führt von hier durch die Mauer: Er sucht von da, wo er steht, einen neuen. Sonst stünde er für immer an der Ecke
    const bahn = u.bahn && aufBahn(w, u), letzt = u.pi === u.path.length - 1, q = hyp(u.tx - u.x, u.tz - u.z);
    const S0 = !bahn && w.nav.solid[n] === 2 && w.idx(u.x, u.z) === n; // auf der Kachel des Tors steht er schon: Er muss nicht über ihre Mitte
    if (bahn && umrundet(w, u) || S0 && !letzt || q < (letzt ? 0.03 : w.nav.solid[n] ? 0.2 : K.knoten) || letzt && u.lf.w > 4 && (q < K.genug || angestellt(w, u, q))) { recordEntry(w, u, n, false); u.pi++; if (u.pi >= u.path.length) { u.path = null; return 'arrived'; } seg(w, u); continue; }
    const P = bahn && voraus(w, u, spd / 10), k = 2 * u.pi, m = u.pi ? u.path[u.pi - 1] : -1, ax = bahn ? u.bahn[k] : m < 0 ? u.x : m % w.N + 0.5, az = bahn ? u.bahn[k + 1] : m < 0 ? u.z : floor(m / w.N) + 0.5, ex = u.tx - ax, ez = u.tz - az, l = hyp(ex, ez), px = P ? P[0] : u.tx, pz = P ? P[1] : u.tz;
    if (l > 0.2) versetzt(w, u, px, pz, ex / l, ez / l, ax, az, q, letzt || w.nav.solid[u.path[u.pi + 1]] > 0 && !w.nav.solid[n]); /* vor Tor, Rampe und Bruchstelle läuft seine Bahn auf die Mitte zu, sonst ginge er an ihr vorbei und kehrte um */ else { BAHN[0] = px; BAHN[1] = pz; }
    if (!letzt && !w.nav.solid[n] && hyp(BAHN[0] - u.x, BAHN[1] - u.z) < K.knoten) { const m = u.path[u.pi + 1]; if (m < S && w.nav.solid[m] !== 2 && freieGerade(w, u.x, u.z, bahn ? u.bahn[k + 4] : m % w.N + 0.5, bahn ? u.bahn[k + 5] : floor(m / w.N) + 0.5, 0)) { recordEntry(w, u, n, false); u.pi++; seg(w, u); continue; } } // auf seiner Bahn neben dem Wegpunkt angekommen, und das nächste Stück liegt frei vor ihm. Sonst liefe er über den Punkt hinaus und kehrte wieder um
    wunsch(w, u, BAHN[0], BAHN[1], spd / 10 * f, letzt ? q : Infinity); u.lf.W[6] = 1; setAnim(w, u, anim); return 'moving';
  }
}
// Am Ziel steht schon einer, und weiter heran kommt er nicht: Er stellt sich dazu, wo er ist. Je länger er wartet, desto weiter draußen gilt das, sonst hinge der Letzte eines Haufens für immer in der zweiten Reihe. Nicht in einem Tor, und nur, wenn zwischen ihm und dem Ziel keine Wand ist
function angestellt(w, u, q) {
  if (u.lf.w <= K.dazu || q > min(K.dazuweit, K.genug + (u.lf.w - K.dazu) * K.dazuje) || w.nav.solid[w.idx(u.x, u.z)] || !freieGerade(w, u.x, u.z, u.tx, u.tz, 0)) return false;
  for (const m of w.near(u.tx, u.tz, 0.5)) if (m !== u && m.mil && m.hp > 0 && !m.up && !m.path && !(m.lf && m.lf.T === w.t && m.lf.v > 0)) return true; return false;
}
function verlasse(u) { u.lf.T = u.flT = -1; u.lf.W = null; }

let WELT = null, BREIT = 0, ZU = null; // Kantenlänge der Karte und was darauf fest steht (w.nav.solid), je Takt gesetzt
export function tickLauf(w) { if (!K.an || !K.feld && feldschlacht(w)) return; takt(w); reihen(w); }

// Arbeitsfelder, je Takt neu gefüllt. X, Z Ort zu Taktbeginn, PX, PZ der geplante, OX, OZ der gerade gültige, VX, VZ Schritt des Takts davor, HX, HZ Gehrichtung, V Schritt, WILL gewünschter Schritt
let GROSS = 0, X, Z, PX, PZ, OX, OZ, VX, VZ, HX, HZ, V, WILL, R, KE, QX, QZ, WX, WZ, ZX, ZZ, Y, GIB, TI, REST, EIL, RUHT, KNAPP, ART, NEXT, VON, BIS, NAHE, STAND, KEY, KOPF = new Int32Array(0), NACH = new Int32Array(4096), PA = new Int32Array(4096), PB = new Int32Array(4096), FERN = new Int32Array(256); const U = [];
const FREMD = 0, WEICH = 1, DRIN = 2, FELD = 2; // ART: nicht in der Schicht, steht müßig und macht Platz, in der Schicht. FELD: Kantenlänge einer Zelle im Suchraster
function platzFuer(n) { if (n <= GROSS) return; GROSS = n + 256; const f = () => new Float64Array(GROSS), i = () => new Int32Array(GROSS); X = f(); Z = f(); PX = f(); PZ = f(); OX = f(); OZ = f(); VX = f(); VZ = f(); HX = f(); HZ = f(); V = f(); WILL = f(); R = f(); KE = f(); QX = f(); QZ = f(); WX = f(); WZ = f(); ZX = f(); ZZ = f(); KEY = f(); Y = f(); GIB = f(); REST = f(); TI = i(); EIL = i(); RUHT = i(); KNAPP = i(); ART = i(); NEXT = i(); VON = i(); BIS = i(); NAHE = i(); STAND = i(); }
const doppelt = A => { const B = new Int32Array(A.length * 2); B.set(A); return B; };

function takt(w) {
  let n = 0, viele = 0, mx = 0, mz = 0; platzFuer(w.units.length); U.length = 0; WELT = w; BREIT = w.N; ZU = w.nav.solid; const t = w.t;
  for (const u of w.units) {
    const L = u.lf; let g = !!L && L.T === t; if (!g && !u.mil || u.hp <= 0 || u.rm || u.up || u.lk || u.cl) continue; if (!g && (u.under || u.crew || u.dock || u.inside || u.pl < 0)) continue; const d = UNITS[u.u]; if (d.engine) continue; const sx = u.x - u.ox, sz = u.z - u.oz, l = hyp(sx, sz);
    if (g && l > 0.7) { verlasse(u); g = false; } // versetzt (Mauerbau, Tor): Das ist kein Schritt
    const i = n++, k = d.mount ? K.reiter : 1; U.push(u); V[i] = WILL[i] = HX[i] = HZ[i] = WX[i] = WZ[i] = 0; KNAPP[i] = 0; EIL[i] = g && K.durch && L.d > t ? 1 : 0; KE[i] = K.kern * k; R[i] = K.rand * k; STAND[i] = 0;
    if (g) { if (l > 1e-6 && !L.W) wunsch(w, u, u.x, u.z, l, l); if (ZU[(u.oz | 0) * BREIT + (u.ox | 0)] && !w.nav.pass((u.oz | 0) * BREIT + (u.ox | 0), u.pl)) hinaus(w, u, L); ART[i] = DRIN; u.x = u.ox; u.z = u.oz; X[i] = u.x; Z[i] = u.z; VX[i] = L.vx; VZ[i] = L.vz; R[i] -= (R[i] - KE[i]) * min(1, L.w / K.klemmt); if (L.w > K.keil && schmal(X[i], Z[i])) KE[i] *= K.quetscht; /* im Gedränge gibt der Rand nach, der Kern erst, wenn sie sich in einer Öffnung von einer Kachel verkeilt haben und seit Sekunden keiner mehr vorankommt */ viele++; mx += u.x; mz += u.z; }
    else { X[i] = u.x; Z[i] = u.z; VX[i] = sx; VZ[i] = sz; ART[i] = !u.path && !u.o && !u.tg && l < 0.02 && !u.bt && !u.run && gefuehrt(w, u) && !verbandVon(w, u) ? WEICH : FREMD; }
    RUHT[i] = g ? L.W ? 0 : 1 : !u.o && !u.tg && !u.bt && l < 0.06 ? 1 : 0; REST[i] = g && L.W ? L.W[3] : 1e9; GIB[i] = g ? L.W ? 0.4 : u.o ? 0.3 : 0.08 : ART[i] === WEICH ? 0.25 : 0; Y[i] = u.y; PX[i] = OX[i] = X[i]; PZ[i] = OZ[i] = Z[i]; TI[i] = (Z[i] | 0) * BREIT + (X[i] | 0);
  }
  if (!viele) { WELT = null; ZU = null; U.length = 0; return; } mx /= viele; mz /= viele;
  // Nachbarn: Suchraster, je Mann eine Liste derer in Sichtweite
  const B = Math.ceil(w.N / FELD); if (KOPF.length !== B * B) KOPF = new Int32Array(B * B); KOPF.fill(-1); const feld = v => clamp(floor(v / FELD), 0, B - 1); for (let i = n - 1; i >= 0; i--) { const c = feld(Z[i]) * B + feld(X[i]); NEXT[i] = KOPF[c]; KOPF[c] = i; }
  let m = 0, p = 0; const S2 = K.sicht * K.sicht, P2 = 0.9 * 0.9 /* näher zählt jeder, weiter weg nur, wer vor ihm ist. Die Nahen stehen vorn in der Liste (bis NAHE) */;
  for (let i = 0; i < n; i++) {
    VON[i] = BIS[i] = NAHE[i] = m; if (ART[i] === FREMD) continue; const x = X[i], z = Z[i], y = Y[i], W = ART[i] === DRIN ? U[i].lf.W : null, weit = W ? K.sicht : 0.9 /* wer steht, muss nicht vorausschauen */, wx = W ? W[0] - x : 0, wz = W ? W[1] - z : 0, ax = abs(wx), az = abs(wz), x0 = feld(x - (wx > 0 && ax > az * 0.4 ? 0.9 : weit)), x1 = feld(x + (wx < 0 && ax > az * 0.4 ? 0.9 : weit)), z0 = feld(z - (wz > 0 && az > ax * 0.4 ? 0.9 : weit)), z1 = feld(z + (wz < 0 && az > ax * 0.4 ? 0.9 : weit)); /* hinter ihm sucht er nur in der Nähe */ let ff = 0;
    for (let a = z0; a <= z1; a++) for (let b = x0; b <= x1; b++) for (let j = KOPF[a * B + b]; j >= 0; j = NEXT[j]) { if (j === i) continue; const dx = X[j] - x, dz = Z[j] - z, e = dx * dx + dz * dz; if (e >= S2 || e >= P2 && wx * dx + wz * dz <= 0 || abs(Y[j] - y) >= 0.8) continue; if (e >= P2) { if (ff === FERN.length) FERN = doppelt(FERN); FERN[ff++] = j; continue; } if (m === NACH.length) NACH = doppelt(NACH); NACH[m++] = j; }
    NAHE[i] = m; while (m + ff > NACH.length) NACH = doppelt(NACH); for (let q = 0; q < ff; q++) NACH[m++] = FERN[q]; BIS[i] = m;
  }
  for (let i = 0; i < n; i++) if (ART[i] === DRIN) plane(w, i);
  // Paare, die sich nach dem Plan zu nahe kommen könnten
  for (let i = 0; i < n; i++) if (ART[i] === DRIN) for (let q = VON[i]; q < NAHE[i]; q++) { const j = NACH[q]; if (ART[j] === DRIN && j < i) continue; const x = PX[j] - PX[i], z = PZ[j] - PZ[i], r = (R[i] + R[j]) / 2 + K.schub; if (x * x + z * z >= r * r) continue; if (p === PA.length) { PA = doppelt(PA); PB = doppelt(PB); } PA[p] = i; PB[p++] = j; }
  // Abstand mit weichem Rand: Wer steht, bleibt stehen, nur Müßige machen Platz. Von zwei Gehenden gibt der Hintere nach, zur Seite beide. Alle Paare einer Runde rechnen mit demselben Stand
  for (let k = 0; k < K.runden; k++) {
    QX.fill(0, 0, n); QZ.fill(0, 0, n); let eng = 0;
    for (let q = 0; q < p; q++) { const a = PA[q], b = PB[q]; let x = PX[b] - PX[a], z = PZ[b] - PZ[a]; const c = kern(a, b), r = max(c, (R[a] + R[b]) / 2 - (KE[a] + KE[b]) / 2 + c), e2 = x * x + z * z; if (e2 >= r * r) continue; const e = sqrt(e2); if (e < c) KNAPP[a] = KNAPP[b] = 1; if (e < 1e-3) { x = 1; z = 0; } else { x /= e; z /= e; } const ga = draengt(b, a) ? K.weicht : gibt(a, x, z), gb = draengt(a, b) ? K.weicht : gibt(b, -x, -z), g = ga + gb; if (!g) continue; const t = (r - e) * K.druck / g; QX[a] -= x * t * ga; QZ[a] -= z * t * ga; QX[b] += x * t * gb; QZ[b] += z * t * gb; eng = 1; }
    if (!eng) break; for (let i = 0; i < n; i++) if (QX[i] || QZ[i]) { const x = PX[i] + QX[i], z = PZ[i] + QZ[i]; if (offen(w, i, x, z)) { PX[i] = x; PZ[i] = z; } else if (offen(w, i, x, PZ[i])) PX[i] = x; else if (offen(w, i, PX[i], z)) PZ[i] = z; }
  }
  ruecke(w, n, mx, mz);
  WELT = null; ZU = null; U.length = 0;
}
// So nah dürfen sich die Mitten zweier Leute kommen. Begegnen sich zwei in einer Engstelle und kommt einer von ihnen nicht voran, drehen sie die Schultern und lassen einander durch: Nur für dieses Paar gilt der kleine Kern, und bis sie aneinander vorbei sind.
// Alle anderen halten Abstand wie sonst. Ohne das verkeilen sich zwei Haufen vor jeder Öffnung für immer, denn zurück geht keiner
function kern(i, j) {
  const k = (KE[i] + KE[j]) / 2; if (EIL[i] && zwaengt(i, j) || EIL[j] && zwaengt(j, i)) return k * K.durch; if (!K.durch || WX[i] * WX[j] + WZ[i] * WZ[j] >= K.gegen) return k; if (!V[i] || !V[j]) return k; const a = X[j] - X[i], b = Z[j] - Z[i];
  if ((ZX[j] - ZX[i]) * a + (ZZ[j] - ZZ[i]) * b >= 0) return k; // beide wollen zum selben Wegpunkt zwischen ihnen: Das ist kein Gegenverkehr
  return U[i].lf.w <= K.stockt && U[j].lf.w <= K.stockt && a * a + b * b >= k * k ? k : k * K.durch;
}
// i steckt seit K.zwaengt Takten zwischen Leuten fest, die nur dastehen oder selbst festsitzen und woandershin wollen: Er dreht die Schultern und geht zwischen ihnen hindurch, K.zwaengtlang Takte lang. Sonst stünde er in einem dichten Haufen, bis der sich von selbst auflöst. Hinter Leuten mit demselben Ziel bleibt er in der Reihe
const zwaengt = (i, j) => RUHT[j] === 1 && (U[i].pl === U[j].pl || WELT.friend(U[i].pl, U[j].pl)) || !!EIL[j] && WX[i] * WX[j] + WZ[i] * WZ[j] < 0.5;
// Vorrang: So viel vom Abstand gibt er her, gesehen in Richtung (x, z) zum anderen
// Er steht, wo er nicht stehen darf, etwa unter einem Tor, das eben zugeht: auf dem schnellsten Weg hinaus, nach vorn oder zurück. Umdrehen kostet Zeit
function hinaus(w, u, L) {
  const x = u.ox, z = u.oz, a = (z | 0) * BREIT + (x | 0), b = w.occ[a], v = UNITS[u.u].spd / 10 * K.eilt; let best = 1e9, X = 0, Z = 0; const [bx, bz] = vektor(u.yaw);
  for (let k = 0; k < 4; k++) { const ex = k === 0 ? 1 : k === 1 ? -1 : 0, ez = k === 2 ? 1 : k === 3 ? -1 : 0; for (let n = 1; n < 6; n++) { const i = a + n * (ex + ez * BREIT); if (w.nav.pass(i, u.pl)) { const d = ex ? abs((x | 0) + (ex > 0 ? n : 1 - n) - x) : abs((z | 0) + (ez > 0 ? n : 1 - n) - z), c = d / v + (1 - ex * bx - ez * bz) * K.wendet; if (c < best) { best = c; X = ex ? x + ex * (d + 0.4) : x; Z = ez ? z + ez * (d + 0.4) : z; } break; } if (ZU[i] !== 2 || w.occ[i] !== b) break; } }
  if (best < 1e9) { wunsch(w, u, X, Z, v); setAnim(w, u, UNITS[u.u].mount ? 'ride' : 'run'); }
}
// a kommt schon eine Weile nicht voran, und b steht nur an seinem Platz: Dann tritt b beiseite und geht danach zurück. Sonst verstopfen die Ersten am Ziel den Ausgang der Gasse für alle, die noch darin stecken
const draengt = (a, b) => V[a] > 0 && !V[b] && ART[b] === DRIN && !WILL[b] && ART[a] === DRIN && U[a].lf.w > K.draengt;
function gibt(i, x, z) { if (!V[i]) return GIB[i]; const k = x * HX[i] + z * HZ[i]; return k > 0.5 ? 1 : k < -0.5 ? 0.15 : 0.6; }

// Tempo, Ausweichen, Drehung eines Mannes → PX, PZ
function plane(w, i) {
  const u = U[i], L = u.lf, W = L.W, t0 = w.t, x0 = X[i], z0 = Z[i]; if (L.y !== u.yaw) { const b = vektor(u.yaw); L.x = b[0]; L.z = b[1]; L.y = u.yaw; }
  if (!W || W[2] < 1e-4) { L.v = 0; L.q = 0; L.w = 0; return; }
  let dx = W[0] - x0, dz = W[1] - z0; const l = hyp(dx, dz); if (l < 1e-4) { L.v = 0; return; } dx /= l; dz /= l; WX[i] = dx; WZ[i] = dz; ZX[i] = W[0]; ZZ[i] = W[1]; const v0 = W[2] * (W[6] ? 1 + K.holt * min(1, L.r) : 1), rx = dz, rz = -dx; let f = 1, s = 0; WILL[i] = W[2]; const fest = L.b > t0 ? L.s : 0; // auf der einmal gewählten Seite bleibt er eine Weile
  for (let n = VON[i]; n < BIS[i]; n++) {
    const j = NACH[n], x = X[j] - x0, z = Z[j] - z0, a = x * dx + z * dz; if (a <= 0.02) continue; const b = x * rx + z * rz, qx = VX[j], qz = VZ[j], fort = qx * dx + qz * dz, geht = qx * qx + qz * qz > 0.0004, da = REST[j] < 1.5 && REST[j] < W[3] - 0.5, mit = geht && !da && fort > 0 && fort * fort > 0.5 * (qx * qx + qz * qz); // da: Er ist gleich an seinem Platz, an ihm muss man vorbei wie an einem Stehenden
    // Vordermann in der eigenen Spur: sein Tempo aufnehmen, bevor man aufläuft
    if (mit && abs(b) < K.breit && a < 1.3) f = min(f, max(0, fort) / v0 + (a - R[i] - 0.06) / K.weich / v0);
    if (mit) continue; // Wer mitgeht, dem weicht man nicht aus: Jeder bleibt in seiner Bahn und reiht sich ein
    // Zeit bis zum Zusammenstoß: Kommt man sich zu nahe, jetzt schon etwas daneben gehen
    const vx = dx * v0 - qx, vz = dz * v0 - qz, v2 = vx * vx + vz * vz, nah = x * vx + z * vz; if (v2 < 1e-5 || nah <= 0) continue; const t = nah / v2, r = (R[i] + R[j]) / 2 + K.saum; if (t > K.voraus) continue; const cx = x - vx * t, cz = z - vz * t, e2 = cx * cx + cz * cz; if (e2 >= r * r) continue;
    const seit = cx * rx + cz * rz; s += (fest || (abs(seit) > 0.04 ? -sign(seit) : 1)) * (1 - sqrt(e2) / r) * (1.3 - t / K.voraus); // genau voreinander: beide nach rechts
  }
  s += ausweichKraft(w, u, x0, z0, dx, dz, rx, rz, v0, fest || 1);
  let soll = clamp(s * 1.5, -1, 1) * K.quer; if (soll) { const b = sign(soll) * 0.35; if (!offen(w, i, x0 + rx * b, z0 + rz * b)) { soll = offen(w, i, x0 - rx * b, z0 - rz * b) && leer(i, x0 - rx * b, z0 - rz * b) ? -soll : 0; L.b = 0; } }
  if (abs(soll) > K.quer * 0.3 && (L.b <= t0 || sign(soll) !== L.s)) { L.s = sign(soll); L.b = t0 + K.seite; }
  L.q += (soll - L.q) * K.sanft; if (abs(L.q) < 0.002) L.q = 0; let q = clamp(L.q, -v0 * 0.7, v0 * 0.7); if (W[3] < 0.3) q *= W[3] / 0.3;
  const g = sqrt(v0 * v0 - q * q); let hx = (dx * g + rx * q) / v0, hz = (dz * g + rz * q) / v0;
  // Drehen: höchstens K.drehen je Takt (Sinus des Winkels). Je weiter er sich noch drehen muss, desto langsamer geht er
  const schief = W[4] || W[5]; drehe(u, schief ? W[4] : hx, schief ? W[5] : hz); const c = schief ? 1 : L.x * hx + L.z * hz, wendig = c > K.gerade ? 1 : (c + 1) / (K.gerade + 1), alt = VX[i] * hx + VZ[i] * hz; if (alt < 0) L.v = 0; // kehrt er um, ist der alte Schwung in einem Takt weg, und er geht los, während er sich noch dreht
  if (c > 0.5 && c < 1 && W[3] > 0.8 && !(c < 0.9 && alt > 0 && alt * alt > 0.8 * (VX[i] * VX[i] + VZ[i] * VZ[i])) && offen(w, i, x0 + L.x * 0.4, z0 + L.z * 0.4)) { hx = L.x; hz = L.z; } // im Bogen gehen, wohin er schaut. Geht er nach einer Kehrt schon richtig, dreht sich nur noch der Körper nach
  const ziel = v0 * min(wendig, max(f, K.schleich)); L.v += clamp(ziel - L.v, -v0 * K.bremst, v0 * K.zieht); const v = V[i] = min(L.v, W[3]); HX[i] = hx; HZ[i] = hz;
  let x = x0 + hx * v, z = z0 + hz * v; if (!offen(w, i, x, z)) { // an der Wand entlang, mindestens mit halbem Schritt, solange sein Ziel seitlich liegt: So kommt er auch um eine Ecke, auf die er fast gerade zugeht
    const a = W[0] - x0, b = W[1] - z0, xs = x0 + sign(a) * min(abs(a), max(abs(hx), 0.5) * v), zs = z0 + sign(b) * min(abs(b), max(abs(hz), 0.5) * v), kx = abs(a) > 0.02 && offen(w, i, xs, z0), kz = abs(b) > 0.02 && offen(w, i, x0, zs);
    x = x0; z = z0; if (kx && (!kz || abs(a) >= abs(b))) { x = xs; HX[i] = sign(a); HZ[i] = 0; } else if (kz) { z = zs; HX[i] = 0; HZ[i] = sign(b); }
  }
  if (!u.up && umgehe(w, u, x, z, _h)) { x = _h[0]; z = _h[1]; }
  PX[i] = x; PZ[i] = z;
}
function leer(i, x, z) { for (let n = VON[i]; n < NAHE[i]; n++) { const j = NACH[n], a = X[j] - x, b = Z[j] - z; if (a * a + b * b < R[i] * R[i]) return false; } return true; }
function drehe(u, x, z) { const L = u.lf;
  const c = L.x * x + L.z * z, s = L.x * z - L.z * x, S = c < 0 ? K.kehrt : K.drehen, C = sqrt(1 - S * S); if (c >= C) { const f = c > 0.9999 ? 1 : K.folgt, a = L.x + (x - L.x) * f, b = L.z + (z - L.z) * f, n = hyp(a, b); L.x = a / n; L.z = b / n; } else { const k = s < 0 ? -S : S, a = L.x * C - L.z * k, b = L.z * C + L.x * k, n = hyp(a, b); L.x = a / n; L.z = b / n; }
  u.yaw = L.y = winkelVon(L.x, L.z);
}

// Einmal rücken. Jeder tritt nur auf einen Ort, der von allen anderen, gerückt oder noch nicht, mindestens den harten Kern entfernt ist. Stand er schon zu nah, darf er nicht noch näher.
// Von vorn nach hinten: Steht einer noch im Weg, der selbst weitergeht, rückt erst der. Sonst geht zuerst, wer in seiner Richtung weiter vorn ist
const REIHE = [], VORN = (a, b) => KEY[b] - KEY[a] || X[a] - X[b] || Z[a] - Z[b] || U[a].id - U[b].id;
function ruecke(w, n, mx, mz) {
  const L = REIHE; L.length = 0; for (let i = 0; i < n; i++) {
    if (ART[i] === FREMD) continue; let x = PX[i] - X[i], z = PZ[i] - Z[i]; const v = V[i], grenz = ART[i] === WEICH ? 0.03 : v ? max(v, min(v + K.schub * 0.4, WILL[i] * K.hoechst)) : K.schub, l = hyp(x, z); if (l < 1e-5) continue; if (l > grenz) { x *= grenz / l; z *= grenz / l; }
    if (v) { const f = x * HX[i] + z * HZ[i]; let g = max(f, 0), q = x * HZ[i] - z * HX[i]; const k = KNAPP[i] ? max(K.heraus, g * K.kegel) : 0.012 + g * K.kegel; if (abs(q) > k) q = sign(q) * k; x = HX[i] * g + HZ[i] * q; z = HZ[i] * g - HX[i] * q; } else if (ART[i] === DRIN) U[i].lf.p = w.t; QX[i] = x; QZ[i] = z; STAND[i] = 1; KEY[i] = v ? (X[i] - mx) * HX[i] + (Z[i] - mz) * HZ[i] : -1e9; L.push(i); // niemand geht rückwärts, und zur Seite nur, soweit er auch vorankommt: So schlägt er keine Haken. Nur wer schon in einem anderen steckt, geht auch quer
  }
  L.sort(VORN); for (const i of L) if (STAND[i] === 1) geh(w, i, 0); for (const i of L) if (STAND[i] === 3) tritt(w, i, KURZ); // wer im Kreis aufeinander wartete, noch einmal
  for (let i = 0; i < n; i++) { // Stehen zeigt er erst nach ein paar Takten
    if (ART[i] !== DRIN) continue; const u = U[i], L = u.lf; L.W = null; L.vx = OX[i] - X[i]; L.vz = OZ[i] - Z[i]; if (!WILL[i]) continue; const kam = (OX[i] - X[i]) * HX[i] + (OZ[i] - Z[i]) * HZ[i]; if (kam < V[i] * 0.5) L.v = max(kam, 0); L.r = clamp(L.r + WILL[i] - max(kam, 0), 0, K.verloren);
    if (kam < WILL[i] * 0.2) { L.w++; if (L.w > K.zwaengt && !(L.d > w.t)) L.d = w.t + K.zwaengtlang; if (L.w > K.zeigt && !u.bt) setAnim(w, u, 'idle'); } else L.w = max(0, min(L.w, 2 * K.klemmt) - 2);
  }
}
const GANZ = [1], KURZ = [1, 0.6, 0.3];
// STAND: 1 noch nicht dran, 2 gerade dabei, 3 kam nicht (ganz) durch, 0 fertig
function geh(w, i, tief) {
  STAND[i] = 2; if (tief < 60) { const x = X[i] + QX[i], z = Z[i] + QZ[i]; for (let n = VON[i]; n < NAHE[i]; n++) { const j = NACH[n]; if (STAND[j] !== 1) continue; const a = OX[j] - x, b = OZ[j] - z, k = kern(i, j); if (a * a + b * b < k * k) geh(w, j, tief + 1); } }
  STAND[i] = tritt(w, i, GANZ) ? 0 : 3;
}
function tritt(w, i, F) {
  for (const f of F) { const x = X[i] + QX[i] * f, z = Z[i] + QZ[i] * f; if (passt(w, i, x, z)) { setze(w, i, x, z); return true; } }
  if (F === KURZ && ART[i] === DRIN && U[i].lf.w > 1) { // Schulter an Schulter fest: an dem entlang, der im Weg steht
    let e = 9, nx = 0, nz = 0; const x = X[i], z = Z[i]; for (let n = VON[i]; n < NAHE[i]; n++) { const j = NACH[n], a = OX[j] - x, b = OZ[j] - z, c = a * a + b * b; if (c < e && a * QX[i] + b * QZ[i] > 0) { e = c; nx = a; nz = b; } }
    if (e < 0.25 && e > 1e-6) { const h = (QX[i] * nx + QZ[i] * nz) / e, tx = QX[i] - nx * h, tz = QZ[i] - nz * h, l = sqrt(tx * tx + tz * tz); if (l > 1e-4) { const g = min(max(l, K.schub * 0.4), K.gleitet) / l; for (const f of [1, 0.5]) { const a = x + tx * g * f - nx * 0.02, b = z + tz * g * f - nz * 0.02; if (passt(w, i, a, b)) { setze(w, i, a, b); return true; } } } }
  }
  return false;
}
// Wer frei steht, tritt niemandem in den Kern. Wer schon in einem Knäuel steckt (alte Regeln oder ein Sturz haben mehrere auf einen Fleck gestellt), darf sich darin rühren, solange sein Nächster nicht näher kommt: Sonst sperrte sich ein Haufen gegenseitig ein und stünde für immer ineinander
function passt(w, i, x, z) {
  if (!offen(w, i, x, z)) return false; let alt = 9, neu = 9;
  for (let n = VON[i]; n < NAHE[i]; n++) { const j = NACH[n], a = OX[j] - x, b = OZ[j] - z, e = a * a + b * b, k = kern(i, j), c = OX[j] - X[i], d = OZ[j] - Z[i], f = c * c + d * d; if (f < k * k - 1e-12) { if (f < alt) alt = f; if (e < neu) neu = e; } else if (e < k * k) return false; }
  return neu >= alt - 1e-12;
}
function setze(w, i, x, z) {
  const u = U[i]; if (!u.up && umgehe(w, u, x, z, _h)) { x = _h[0]; z = _h[1]; }
  const l = hyp(x - X[i], z - Z[i]); OX[i] = u.x = x; OZ[i] = u.z = z; u.y = w.hAt(x, z); if (ART[i] !== DRIN) return; if (V[i]) u.run = (u.run || 0) + l; const b = (z | 0) * BREIT + (x | 0); if (b !== TI[i] && w.trail[b] < 200) w.trail[b]++;
}
