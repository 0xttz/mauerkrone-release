// Weiche Uebergaenge: Koerper mit Masse, Haltungen ohne Sprung, Fuesse, die stehen bleiben, und Schritte statt Drehen auf dem Absatz.
// Rein: ohne three.js und ohne DOM, laeuft in Node (tests/uebergang.mjs). Die Bewegungen selbst stehen in clips.js und aufnahmen.js, hier entsteht nur, was dazwischen liegt.
//
// 1. folge()    Ort und Blick laufen der Rechnung (10 Takte je Sekunde) nach: anfahren, abbremsen, mit begrenztem Tempo drehen.
// 2. Weiche     Haltung einer Figur, solange die gebackenen Einzelbilder nicht genuegen: beim Wechsel der Bewegung, beim Wenden, Anlaufen und Anhalten. Sonst kostet sie nichts.
//      Wechsel  Jedes Gelenk merkt sich, um wie viel es gegen die neue Bewegung verdreht ist, und laesst diesen Rest auslaufen (Rest = zuletzt gezeigte Haltung gegen Ziel). Die neue Bewegung laeuft dabei
//               von Anfang an in vollem Fluss, und auch ein Wechsel mitten im Wechsel beginnt genau dort, wo die Figur gerade steht. Gemischt wird entlang der Knochenkette, Arme und Beine behalten ihre Laenge.
//      Fuesse   Steht ein Fuss, bleibt sein Stuetzpunkt (Ferse, Ballen oder Zehe) in der Welt liegen, egal was der Koerper darueber tut. Das Bein wird nachgerechnet. Hebt ihn die Bewegung ab, schwingt er in ihre
//               Bahn zurueck. Im Stand hebt ihn keine Bewegung ab: Steht er falsch, tritt die Figur um, ein Fuss nach dem anderen, dorthin, wo der Koerper gleich steht.
// 3. Tafel      Fertige Haltungen liegen in einer zweiten Knochentafel (Zeilennummern ab DYN), der Shader liest sie wie die gebackenen (skin.js).
import { BEIN as HORSE_LEGS, P as HORSE, pivotStride, shortStride, sideStride, pivotLegs } from './pferd.js';
import { NB, B, J, LEN } from './gelenke.js';
import { ARMED_MARCH, ARMED_BACKSTEP, FUSS, ankleFloor } from './bewegung.js';
import { umhaengen } from './laute.js';

const { min, max, abs, sin, cos, sqrt, exp, atan2, asin, PI, ceil } = Math, hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c), /* Math.hypot ist um ein Vielfaches langsamer */ NP = NB * 12, ZWEI = 2 * PI;
export const winkel = d => { d %= ZWEI; if (d > PI) d -= ZWEI; else if (d < -PI) d += ZWEI; return d; };
const glatt = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// ---------- 1. Wurzel ----------
// w = Federhaerte beim Gehen (Nachlauf 2/w Sekunden), wy und dreh = Haerte und Hoechsttempo der Drehung in rad/s, kehr = wie sehr das Losgehen wartet, bis der Koerper gewendet hat
export const MASSE = {
  mensch: { w: 15, wy: 12, dreh: 6.2, kehr: 0.55 }, reiter: { w: 13, wy: 8, dreh: 4.2, kehr: 0.5 }, tier: { w: 9, wy: 7, dreh: 3.6, kehr: 0.6 }, vieh: { w: 6, wy: 4.5, dreh: 1.7, kehr: 0.85 }, ratte: { w: 9, wy: 18, dreh: 13, kehr: 0.3 },
  karren: { w: 7, wy: 4, dreh: 1.5, kehr: 0.5 }, geraet: { w: 7, wy: 4.5, dreh: 1.5, kehr: 0.5 }, geschuetz: { w: 9, wy: 7, dreh: 1.6, kehr: 0 },
};
// m = { x, y, z, vx, vy, vz, yaw, vd }, Ziel x, y, z, yaw, dt in Spielsekunden. Aperiodisch gedaempfte Feder, genau gerechnet: gleiche Bahn bei jeder Bildrate und jedem Tempo
export function folge(m, x, y, z, yaw, dt, M) {
  if (!(dt > 0)) return m; let d = winkel(yaw - m.yaw); if (abs(d) > 2.5 && d * m.vd < 0) d -= Math.sign(d) * ZWEI; // einmal angefangen, dreht er in dieser Richtung fertig
  const w = M.w * (1 - M.kehr * glatt((abs(d) - 0.9) / 1.5)), E = exp(-w * dt); // wer sich erst umdrehen muss, kommt langsamer weg
  let e = m.x - x, j = (m.vx + w * e) * dt; m.x = x + (e + j) * E; m.vx = (m.vx - w * j) * E; e = m.y - y; j = (m.vy + w * e) * dt; m.y = y + (e + j) * E; m.vy = (m.vy - w * j) * E; e = m.z - z; j = (m.vz + w * e) * dt; m.z = z + (e + j) * E; m.vz = (m.vz - w * j) * E;
  const n = max(1, ceil(dt * 60 - 1e-6)), h = dt / n, wy = M.wy, D = M.dreh; for (let i = 0; i < n; i++) { m.vd = max(-D, min(D, m.vd + (wy * wy * d - 2 * wy * m.vd) * h)); m.yaw += m.vd * h; d -= m.vd * h; } if (abs(d) < 2e-4 && abs(m.vd) < 2e-3) { m.yaw += d; m.vd = 0; } return m;
}
// Neu ins Bild: so weit hinter der Rechnung und so schnell, als waere sie schon immer gelaufen. vx, vz in Kacheln je Sekunde
export function setze(m, x, y, z, yaw, vx = 0, vy = 0, vz = 0, M = MASSE.mensch) { const s = 2 / M.w; m.x = x - vx * s; m.y = y - vy * s; m.z = z - vz * s; m.vx = vx; m.vy = vy; m.vz = vz; m.yaw = yaw; m.vd = 0; return m; }

// ---------- 2. Tafel der gemischten Haltungen ----------
export const DYN = 1 << 20, JE_LAGE = 32; // eine Lage der Textur = 32 Haltungen: hochgeladen werden nur die benutzten
export class Tafel {
  constructor(plaetze = 1024) { this.n = plaetze; this.d = new Float32Array(plaetze * NP); this.belegt = new Uint8Array(plaetze); this.mask = new Uint32Array(plaetze >> 5); this.tief = 0; this.lagen = new Set(); this.voll = 0; this.sicht = new Array(plaetze).fill(null); }
  nimm() {
    const m = this.mask, b = this.belegt, L = m.length;
    let w = this.tief;
    while (w < L) {
      let free = ~m[w];
      while (free !== 0) {
        const lsb = free & -free, bit = 31 - Math.clz32(lsb), i = (w << 5) + bit;
        m[w] |= lsb;
        if (!b[i]) { b[i] = 1; this.tief = w; return i; }
        free ^= lsb;
      }
      w++;
    }
    this.voll++; return -1;
  }
  gib(i) { const w = i >> 5; this.belegt[i] = 0; this.mask[w] &= ~(1 << (i & 31)); if (w < this.tief) this.tief = w; }
  haltung(i) { return this.sicht[i] ||= this.d.subarray(i * NP, i * NP + NP); }
}

// ---------- Knochenkette ----------
const ELT = new Int8Array(NB).fill(-1), ORT = new Float32Array(NB * 3); for (let b = 0; b < NB; b++) for (let k = 0; k < 3; k++) ORT[b * 3 + k] = J[b]?.[k] || 0;
for (const [a, ...L] of [[B.PEL, B.TOR, B.THL, B.THR, B.SFL, B.SFR, B.SBL, B.SBR], [B.TOR, B.BRU], [B.BRU, B.NEK, B.CLL, B.CLR, B.CP1, B.HND], [B.NEK, B.HEAD], [B.CLL, B.UAL], [B.UAL, B.FAL], [B.FAL, B.HAL], [B.CLR, B.UAR], [B.UAR, B.FAR], [B.FAR, B.HAR], [B.CP1, B.CP2], [B.THL, B.SHL], [B.SHL, B.FTL, B.RBL], [B.THR, B.SHR], [B.SHR, B.FTR, B.RBR]]) for (const b of L) ELT[b] = a;
const RUMPF = [B.PEL, B.TOR, B.BRU, B.NEK, B.HEAD, B.CLL, B.UAL, B.FAL, B.HAL, B.CLR, B.UAR, B.FAR, B.HAR, B.CP1, B.CP2], BEINE = [B.THL, B.SHL, B.FTL, B.THR, B.SHR, B.FTR, B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR], DING = [B.HND, B.TR, B.TL, B.WP, B.WL, B.WH, B.WS, B.X1, B.X2, B.X3, B.WN, B.WA], IST_DING = new Uint8Array(NB); for (const b of DING) IST_DING[b] = 1;
const OBEN = Int8Array.from([...RUMPF, ...DING]), ALLE = Int8Array.from([...RUMPF, ...BEINE, ...DING]), FEST = Int8Array.from(DING.concat(RUMPF));
// Wer sich umdreht, schaut zuerst hin: Kopf, dann Schultern, dann der Rest. Diese Knochen drehen mit der Brust, KOPF dreht noch weiter
const BRUST = Int8Array.from([B.BRU, B.NEK, B.HEAD, B.CLL, B.UAL, B.FAL, B.HAL, B.CLR, B.UAR, B.FAR, B.HAR, B.CP1, B.CP2, ...DING]), KOPF = Int8Array.of(B.NEK, B.HEAD), RUMPF_OBEN = Int8Array.from([B.TOR, ...BRUST]);
// Woran ein Ding haengt: von diesen Knochen an den, dessen Griff ihm am naechsten ist (Schaftachse), sonst am Brustkorb
const HALT = { [B.TR]: [B.HAR, B.HAL], [B.WP]: [B.HAR, B.HAL], [B.WH]: [B.HAR], [B.TL]: [B.HAL, B.HAR], [B.WL]: [B.HAL], [B.WS]: [B.HAL], [B.X1]: [B.TL, B.TR, B.HAR, B.HAL], [B.X2]: [B.X1, B.HAR, B.TR, B.HAL], [B.X3]: [B.HAL, B.HAR, B.TR], [B.WN]: [B.WL, B.WP], [B.WA]: [B.WN, B.HAR, B.WP] };
const leer = (P, o) => P[o] === 0 && P[o + 1] === 0 && P[o + 2] === 0 && P[o + 4] === 0 && P[o + 5] === 0 && P[o + 6] === 0;

// Drehmatrizen in Arbeitsfeldern: Restdrehung als Achse mal Winkel und zurueck
const _f = new Float64Array(6), _e = new Float64Array(9), _v = new Float64Array(3), _d = new Float64Array(NB * 9), _pt = new Float64Array(NB * 3), _pd = new Float64Array(NB * 3), _A = new Float32Array(NP), _Z = new Float32Array(NP), _m1 = new Float64Array(9), _m2 = new Float64Array(9), _m3 = new Float64Array(9);
function drehung(x, y, z, E) { const a = sqrt(x * x + y * y + z * z); if (a < 1e-7) { E[0] = E[4] = E[8] = 1; E[1] = E[2] = E[3] = E[5] = E[6] = E[7] = 0; return; } const s = sin(a) / a, c = (1 - cos(a)) / (a * a); E[0] = 1 - c * (y * y + z * z); E[1] = c * x * y - s * z; E[2] = c * x * z + s * y; E[3] = c * x * y + s * z; E[4] = 1 - c * (x * x + z * z); E[5] = c * y * z - s * x; E[6] = c * x * z - s * y; E[7] = c * y * z + s * x; E[8] = 1 - c * (x * x + y * y); }
function achse(E, v) { // Umkehrung, auch nahe einer halben Drehung, immer der kurze Weg
  const t = E[0] + E[4] + E[8]; let w, x, y, z; if (t > 0) { const s = sqrt(t + 1) * 2; w = s / 4; x = (E[7] - E[5]) / s; y = (E[2] - E[6]) / s; z = (E[3] - E[1]) / s; } else if (E[0] > E[4] && E[0] > E[8]) { const s = sqrt(1 + E[0] - E[4] - E[8]) * 2; w = (E[7] - E[5]) / s; x = s / 4; y = (E[1] + E[3]) / s; z = (E[2] + E[6]) / s; } else if (E[4] > E[8]) { const s = sqrt(1 + E[4] - E[0] - E[8]) * 2; w = (E[2] - E[6]) / s; x = (E[1] + E[3]) / s; y = s / 4; z = (E[5] + E[7]) / s; } else { const s = sqrt(1 + E[8] - E[0] - E[4]) * 2; w = (E[3] - E[1]) / s; x = (E[2] + E[6]) / s; y = (E[5] + E[7]) / s; z = s / 4; }
  if (w < 0) { w = -w; x = -x; y = -y; z = -z; } const n = sqrt(x * x + y * y + z * z); if (n < 1e-9) { v[0] = v[1] = v[2] = 0; return; } const a = 2 * atan2(n, w) / n; v[0] = x * a; v[1] = y * a; v[2] = z * a;
}
const mal = (A, B, C) => { const a = A[0], b = A[1], c = A[2], d = A[3], e = A[4], f = A[5], g = A[6], h = A[7], i = A[8], j = B[0], k = B[1], l = B[2], m = B[3], n = B[4], o = B[5], p = B[6], q = B[7], r = B[8]; C[0] = a * j + b * m + c * p; C[1] = a * k + b * n + c * q; C[2] = a * l + b * o + c * r; C[3] = d * j + e * m + f * p; C[4] = d * k + e * n + f * q; C[5] = d * l + e * o + f * r; C[6] = g * j + h * m + i * p; C[7] = g * k + h * n + i * q; C[8] = g * l + h * o + i * r; return C; };
const malT = (A, B, C) => { const a = A[0], b = A[1], c = A[2], d = A[3], e = A[4], f = A[5], g = A[6], h = A[7], i = A[8], j = B[0], k = B[1], l = B[2], m = B[3], n = B[4], o = B[5], p = B[6], q = B[7], r = B[8]; C[0] = a * j + b * k + c * l; C[1] = a * m + b * n + c * o; C[2] = a * p + b * q + c * r; C[3] = d * j + e * k + f * l; C[4] = d * m + e * n + f * o; C[5] = d * p + e * q + f * r; C[6] = g * j + h * k + i * l; C[7] = g * m + h * n + i * o; C[8] = g * p + h * q + i * r; return C; }; // A · B transponiert
const dreh3 = (P, o, M) => { M[0] = P[o]; M[1] = P[o + 1]; M[2] = P[o + 2]; M[3] = P[o + 4]; M[4] = P[o + 5]; M[5] = P[o + 6]; M[6] = P[o + 8]; M[7] = P[o + 9]; M[8] = P[o + 10]; return M; }; // Drehteil eines Knochens
const eins = M => { for (let k = 0; k < 3; k++) { const l = 1 / (sqrt(M[k] * M[k] + M[k + 3] * M[k + 3] + M[k + 6] * M[k + 6]) || 1); M[k] *= l; M[k + 3] *= l; M[k + 6] *= l; } return M; }; // Groesse herausrechnen
const quer = (M, C) => { C[0] = M[0]; C[1] = M[3]; C[2] = M[6]; C[3] = M[1]; C[4] = M[4]; C[5] = M[7]; C[6] = M[2]; C[7] = M[5]; C[8] = M[8]; return C; };
const gelenk = (P, b, G, aus) => { const o = b * 12, i = b * 3, x = G[i], y = G[i + 1], z = G[i + 2]; aus[i] = P[o] * x + P[o + 1] * y + P[o + 2] * z + P[o + 3]; aus[i + 1] = P[o + 4] * x + P[o + 5] * y + P[o + 6] * z + P[o + 7]; aus[i + 2] = P[o + 8] * x + P[o + 9] * y + P[o + 10] * z + P[o + 11]; };
const leg = (P, b, M, x, y, z, G) => { const o = b * 12, i = b * 3, a = G[i], c = G[i + 1], e = G[i + 2]; P[o] = M[0]; P[o + 1] = M[1]; P[o + 2] = M[2]; P[o + 3] = x - (M[0] * a + M[1] * c + M[2] * e); P[o + 4] = M[3]; P[o + 5] = M[4]; P[o + 6] = M[5]; P[o + 7] = y - (M[3] * a + M[4] * c + M[5] * e); P[o + 8] = M[6]; P[o + 9] = M[7]; P[o + 10] = M[8]; P[o + 11] = z - (M[6] * a + M[7] * c + M[8] * e); };

// ---------- 3. Fuesse ----------
const STEHT = 1, SCHWINGT = 0, TRITT = 2, SOHLE = [FUSS.ferse, FUSS.ballen, FUSS.zehe], HOCH = FUSS.hoch, NAH = 0.012, L1 = LEN.THIGH, L2 = LEN.SHANK, BEIN = L1 + L2, FB = [B.FTL, B.FTR], UB = [B.SHL, B.SHR], OB = [B.THL, B.THR], SEITE = [0.05, -0.05];
// heb bis vr: Abstand des gezeigten Fusses vom Fuss der Bewegung (Welt), dazu Drehung und Neigung, jeweils mit Tempo
class Fuss {
  constructor() {
    // Feld für Feld statt mit Object.assign: Das legt V8 als Nachschlagetabelle an, und beine() liest hier je Fuss und Bild einige hundert Mal
    this.heb = 0; this.x = 0; this.y = 0; this.z = 0; this.dreh = 0; this.roll = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.vd = 0; this.vr = 0;
    this.art = STEHT; this.luft = false; this.turnStep = false; this.t = 0; this.T = 0; this.hub = 0; this.px = new Float64Array(3); this.pz = new Float64Array(3); this.ph = new Float64Array(3); this.wx = 0; this.wy = 0; this.wz = 0; this.blick = 0; this.neig = 0; this.tief = 0; // zuletzt gezeigt: Sohlenpunkte, Knoechel, Blick, Neigung, Hoehe der Sohle
    this.ax = 0; this.ay = 0; this.az = 0; this.aq = 0; this.ar = 0; this.nx = 0; this.nz = 0; this.nq = 0; this.zx = 0; this.zy = 0; this.zz = 0; this.zq = 0; this.zr = 0; this.zax = 0; this.zaz = 0; this.zp = 0; this.mx = 0; this.my = 0; this.mz = 0; this.hx = 0; this.hy = 0; this.hz = 0; this.jx = 0; this.jy = 0; this.jz = 0; this.kx = 0; this.ky = 0; this.kz = 1; this.lang = BEIN; this.mehr = 0; // a = Tritt von, n = nach, z = Ziel der Bewegung, m = Knoechel, h = Huefte, j = Knie im Koerperraum, k = Knierichtung
    this.unten = false;
  }
  leer() { this.heb = 0; this.x = 0; this.y = 0; this.z = 0; this.dreh = 0; this.roll = 0; this.vx = 0; this.vy = 0; this.vz = 0; this.vd = 0; this.vr = 0; this.art = STEHT; }
}
class Zustand {
  constructor() { this.platz = -1; this.P = null; this.v = new Float32Array(NB * 3); this.d = new Float32Array(NB * 3); this.elt = new Int8Array(NB); this.alt = new Uint8Array(NB); this.rest = new Float32Array(NP); this.rockR = new Float32Array(72); this.eck = new Float64Array(4); this.F = [new Fuss(), new Fuss()]; this.t = this.dauer = this.ruhe = 0; this.eile = 1; this.sink = this.kopf = this.beug = 0; this.misch = false; this.still = 0;
    this.focus = this.pitch = this.chest = this.pivot = this.step = this.phase = 0; this.aboutFace = this.both = this.blendGait = this.keepGait = this.settle = false; this.laute = this.pike = this.brake = this.stepWeights = this.von = null; this.fahrt = 1; } // alle Felder von Anfang an: eine Form fuer alle
}
// Knoechel ueber dem Fuss, der um die Neigung r abrollt (wie knoechel() in bewegung.js): Weg nach vorn und Hoehe
const stelle = r => r < 0 ? SOHLE[0] : SOHLE[1] + (SOHLE[2] - SOHLE[1]) * glatt((r - 0.02) / 0.48), vor = r => { const s = stelle(r); return s + sin(r) * HOCH - cos(r) * s; }, auf = r => cos(r) * HOCH + sin(r) * stelle(r);
const FREI = 0.055, FREI_JE = 0.30; // so hoch geht ein Fuss, der noch weit neben seiner Bahn ist (Anteil des Abstands, hoechstens FREI): Er wird gesetzt, nicht ueber den Boden gezogen
const SCHUB = 0.3, FAHRT = 1.6; // Kacheln je Sekunde: Ab so viel setzt ein stehendes Streitross die Hufe, und so schnell galoppiert es beim Auslaufen noch in vollen Sprüngen
const RUTSCHT = 24; // Haerte, mit der ein schwingender Fuss in seine Bahn zurueckfindet

const abstand = b => hypot(_pd[b * 3] - _pt[b * 3], _pd[b * 3 + 1] - _pt[b * 3 + 1], _pd[b * 3 + 2] - _pt[b * 3 + 2]); // gezeigt gegen Ziel, nach beginne()
// A pike slides lengthwise through the rear fist when carried into guard.
// Mixing the shaft origin in wrist space instead sweeps it across the palm.
const shaft = B.WP * 12;
const fist = (M, joints, hand, axis) => joints[hand * 3 + axis] - M[hand * 12 + axis * 4 + 1] * LEN.FAUST;
function gripOffset(M, joints, hand) {
  let along = 0, distance = 0, length2 = 0;
  for (let i = 0; i < 3; i++) {
    const d = fist(M, joints, hand, i) - M[shaft + i * 4 + 3];
    const axis = M[shaft + i * 4 + 1];
    along += d * axis;
    length2 += axis * axis;
    distance += d * d;
  }
  // Interpolation between baked rows slightly shortens the axis.
  return length2 > 0.5 && distance - along * along / length2 < 0.02 ** 2 ? along / length2 : null;
}
function startPike(T, A, Z) {
  if (leer(A, shaft) || leer(Z, shaft)) return;
  const from = gripOffset(A, _pd, B.HAR), to = gripOffset(Z, _pt, B.HAR);
  if (from == null || to == null || min(from, to) > -0.20) return;
  const left = gripOffset(A, _pd, B.HAL), next = gripOffset(Z, _pt, B.HAL);
  const held = left != null && left - from > 0.20, hold = next != null && next - to > 0.20;
  if (!held && !hold) return;
  T.pike = from;
  T.both = held && hold;
}
function guidePike(T, Z, P, r) {
  const target = gripOffset(Z, _pt, B.HAR);
  if (target == null) return;
  if (T.both) {
    // When both hands stay closed, they define the shaft axis. Preserve roll.
    const x = fist(P, _pd, B.HAL, 0) - fist(P, _pd, B.HAR, 0);
    const y = fist(P, _pd, B.HAL, 1) - fist(P, _pd, B.HAR, 1);
    const z = fist(P, _pd, B.HAL, 2) - fist(P, _pd, B.HAR, 2);
    const i = shaft, a = P[i + 4] * z - P[i + 8] * y, b = P[i + 8] * x - P[i] * z, c = P[i] * y - P[i + 4] * x;
    const length = hypot(x, y, z), side = hypot(a, b, c);
    if (length > 0.10 && side > 0.05) {
      P[i + 1] = x / length; P[i + 5] = y / length; P[i + 9] = z / length;
      P[i + 2] = a / side; P[i + 6] = b / side; P[i + 10] = c / side;
      P[i] = (y * c - z * b) / (length * side);
      P[i + 4] = (z * a - x * c) / (length * side);
      P[i + 8] = (x * b - y * a) / (length * side);
    }
  }
  const along = target + r * (T.pike - target);
  for (let i = 0; i < 3; i++) P[shaft + i * 4 + 3] = fist(P, _pd, B.HAR, i) - along * P[shaft + i * 4 + 1];
}

// Gebackene Knochentafel (ClipBank in skin.js): zuerst die Farbzeile, dann JE_ZEILE Einzelbilder je Texturzeile. Einzelbild r beginnt im Datenfeld bei NP * (JE_ZEILE + r). Zweierpotenz, der Shader rechnet mit Bits. Die Tafel der gemischten Haltungen oben hat ihren eigenen Aufbau (JE_LAGE). Wie viel Platz bleibt: node tests/tafel.mjs
export const JE_ZEILE = 16;
export class Weiche {
  // D = gebackene Knochentafel (Farbzeile zuerst, dann JE_ZEILE Bilder je Zeile), tafel = Ziel der gemischten Haltungen, gemeinsam fuer alle Ansichten
  constructor(D, tafel) { this.D = D; this.tafel = tafel; this.T = []; this.pool = []; this.boden = new Map(); this.strides = new Map(); this.n = 0; this.wachse(4096); this.aktiv = 0; this.px = 1e9; this.fein = 0.0025; this.schraeg = this.stossL = this.stossV = 0; this.mitten = new Map(); }
  wachse(n) { const alt = this.n ? this : null, g = (T, k) => { const a = new T(n); if (alt) a.set(this[k]); this[k] = a; }; g(Int32Array, 'la'); g(Int32Array, 'lb'); g(Float32Array, 'lm'); g(Float32Array, 'lx'); g(Float32Array, 'ly'); g(Float32Array, 'lz'); g(Float32Array, 'lw'); g(Float32Array, 'lg'); this.n = n; }
  hole(a, b, m, aus) { const D = this.D, p = NP * (JE_ZEILE + a), q = NP * (JE_ZEILE + b); if (m <= 0 || a === b) { for (let i = 0; i < NP; i++) aus[i] = D[p + i]; return aus; } for (let i = 0; i < NP; i++) { const v = D[p + i]; aus[i] = v + (D[q + i] - v) * m; } return aus; }
  // Stehen die Fuesse bei dieser Bewegung am Boden? 0 nein, 1 ja, 2 ja, aber die gebackene Bewegung schiebt sie dabei hin und her (Saeen, Armbrust spannen): Dann bleibt die Figur gemischt und tritt statt zu rutschen. Einmal je Bewegung nachgesehen, slope = Liegende
  amBoden(e) {
    let r = this.boden.get(e.row); if (r !== undefined) return r; r = 0; const D = this.D, n = e.n; if (!e.slope) {
      let k = 0, weit = 0; for (let f = 0; f < 2; f++) { let sum = 0; for (let i = 0; i < n; i++) { const o = NP * (JE_ZEILE + e.row + i) + FB[f] * 12, v = NP * (JE_ZEILE + e.row + (i ? i - 1 : e.loop ? n - 1 : 0)) + FB[f] * 12, X = SEITE[f]; let t = 9, w = 9; for (const s of SOHLE) { const h = D[o + 4] * X + D[o + 6] * s + D[o + 7], g = D[v + 4] * X + D[v + 6] * s + D[v + 7]; if (h < t) t = h; if (h < NAH && g < NAH) { const x = (D[o] - D[v]) * X + (D[o + 2] - D[v + 2]) * s + D[o + 3] - D[v + 3], z = (D[o + 8] - D[v + 8]) * X + (D[o + 10] - D[v + 10]) * s + D[o + 11] - D[v + 11]; w = min(w, sqrt(x * x + z * z)); } } if (t < NAH) k++; if (w < 9) { sum += w; if (sum > weit) weit = sum; } else sum = 0; } }
      if (k >= n * 0.5) r = !(e.gait > 0) && weit > 0.014 ? 2 : 1;
    } this.boden.set(e.row, r); return r;
  }
  // Mitte des Weges, den jeder Knoechel unter dem Koerper zuruecklegt: [links x, z, rechts x, z]. Einmal je Bewegung
  mitte(e) {
    let M = this.mitten.get(e.row); if (M !== undefined) return M; this.mitten.set(e.row, M = new Float64Array(4)); const D = this.D;
    for (let f = 0; f < 2; f++) { let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < e.n; i++) { const o = NP * (JE_ZEILE + e.row + i) + FB[f] * 12, x = D[o] * SEITE[f] + D[o + 1] * HOCH + D[o + 3], z = D[o + 8] * SEITE[f] + D[o + 9] * HOCH + D[o + 11]; x0 = min(x0, x); x1 = max(x1, x); z0 = min(z0, z); z1 = max(z1, z); } M[f * 2] = (x0 + x1) / 2; M[f * 2 + 1] = (z0 + z1) / 2; } return M;
  }
  // Gangart so ansetzen, dass ein Fuss stehen bleibt, wo er steht, und der andere gerade erst abhebt: Rueckgabe Phase 0..1
  anschluss(k, e, lauf) {
    const T = this.T[k], P = T ? T.P : this.hole(this.la[k], this.lb[k], this.lm[k], _A), D = this.D, F = _f, n = e.n; for (let f = 0; f < 2; f++) { const o = FB[f] * 12, x = SEITE[f]; for (let r = 0; r < 3; r++) F[f * 3 + r] = P[o + r * 4] * x + P[o + r * 4 + 1] * HOCH + P[o + r * 4 + 3]; } let best = 0, bw = 1e9;
    const steht = (i, f) => { const o = NP * (JE_ZEILE + e.row + i % n) + FB[f] * 12; return min(D[o + 6] * SOHLE[0], D[o + 6] * SOHLE[1], D[o + 6] * SOHLE[2]) + D[o + 4] * SEITE[f] + D[o + 7] < NAH; };
    // Use a personal preference only on entry into a march. Score it alongside
    // both feet so the previous stance and time until landing still matter.
    const back = e.arm === ARMED_BACKSTEP;
    const march = e.arm === ARMED_MARCH || back;
    const preferred = march ? (lauf * 7.31) % 1 : 0;
    for (let i = 0; i < n; i++) {
      let w = ((i * 7 + (lauf | 0)) % 13) * 1e-5;
      for (let f = 0; f < 2; f++) {
        const o = NP * (JE_ZEILE + e.row + i) + FB[f] * 12, x = SEITE[f];
        const dy = D[o + 4] * x + D[o + 5] * HOCH + D[o + 7] - F[f * 3 + 1];
        const dz = D[o + 8] * x + D[o + 9] * HOCH + D[o + 11] - F[f * 3 + 2];
        w += dz * dz + dy * dy * 0.3;
        if (steht(i, f)) {
          if (dz > 0.03) w += 0.01;
          // Finish an ongoing adjustment step instead of lifting the supporting foot too.
          if (back && T && T.F[f].tief > NAH) w += 0.06;
        }
        else { let r = 1; while (r < n && !steht(i + r, f)) r++; w += max(0, 0.24 - r / n) * 0.12; }
      }
      if (march) w += 0.008 * (1 - cos(ZWEI * (i / n - preferred)));
      if (w < bw) { bw = w; best = i; }
    }
    return best / n;
  }
  merke(k, a, b, m, x, y, z, yaw, g) { this.la[k] = a; this.lb[k] = b; this.lm[k] = m; this.lx[k] = x; this.ly[k] = y; this.lz[k] = z; this.lw[k] = yaw; this.lg[k] = g; }
  // Alles loslassen, wenn die Ansicht verschwindet
  ende() { for (let k = 0; k < this.T.length; k++) this.los(k); }
  los(k) { const T = this.T[k]; if (T) { this.tafel.gib(T.platz); T.P = null; T.platz = -1; T.laute = null; this.pool.push(T); this.T[k] = null; this.aktiv--; } }

  // Ein Bild einer Figur. k = Platz im Gedaechtnis, art: 0 Mensch, 1 Reiter (Fuesse im Buegel), 2 Tier; G = Ruhelage der Gelenke (flach); e = Bewegung; neu = Wechsel in diesem Bild, dauer dazu;
  // a, b, m = gebackenes Zielbild; x, y, z, yaw, g = Ort, Blick, Groesse; dt in Spielsekunden; rx, rz, ry = Weg und Drehung, die der Koerper von hier noch vor sich hat; schwung = Beschleunigung nach vorn in Kacheln/s². Rueckgabe: Zeile der gemischten Haltung oder -1
  // fein = so weit darf ein Fuss neben der gebackenen Bewegung stehen (Kacheln), damit die Figur wieder mit ihr laeuft: ein Drittel Geraetepixel, nie weniger als 2,5 mm
  zug(k, art, G, e, neu, dauer, a, b, m, x, y, z, yaw, g, dt, rx, rz, ry, schwung, opponent, laute, nickArg = 0) {
    if (k >= this.n) this.wachse(this.n * 2); let T = this.T[k]; const grund = art === 0 ? this.amBoden(e) : 0, boden = grund > 0, dyaw = winkel(yaw - this.lw[k]), dx = x - this.lx[k], dz = z - this.lz[k];
    this.fein = max(0.0025, min(0.008, 0.33 * g / this.px));
    // A mounted turn can have angular travel but no forward stride.
    const mount = art === 2 && (k & 1) && e.loop && e.n > 1;
    if (mount && e.gait && !this.strides.has(e.row)) {
      for (let i = 0; i < e.n; i++) this.strides.set(e.row + i, e);
    }
    // A slow moving turn or rein-back cannot sustain a trot's suspension phase.
    const speed = mount && dt > 0 ? hypot(dx, dz) / (g * dt) : 0;
    const advance = mount && speed < 1.2 ? (dx * sin(yaw) + dz * cos(yaw)) / g : 0;
    const kehre = mount && dt > 0 && (abs(dyaw) > 0.35 * dt || (e.gait && abs(advance) > 0.04 * dt))
      ? glatt((1.2 - speed) / 0.35) : 0;
    // Steht das Streitross in seiner Haltung (Hieb, Hut), wird aber geschoben oder kommt noch aus dem Anritt, setzt es die Hufe: Es glitt sonst mit vier stehenden Beinen über den Boden
    const haelt = art === 2 && (k & 1) && !e.gait && this.D[NP * (JE_ZEILE + e.row + e.n - 1) + HORSE.BOD * 12 + 5] > 0.9; // nicht im Sturz
    const zug = haelt && dt > 0 ? (dx * sin(yaw) + dz * cos(yaw)) / g : 0;
    const quer = art === 2 && (k & 1) && dt > 0 && (e.gait || haelt) ? (dx * cos(yaw) - dz * sin(yaw)) / g : 0;
    // Wird es noch im Auslaufen zurück oder quer geschoben, ist der letzte Galoppsprung zu Ende: Er liefe sonst rückwärts oder rutschte zur Seite
    const bricht = !!(T && T.brake) && haelt && !neu && (zug < -SCHUB * dt || abs(quer) > max(SCHUB * dt, 0.6 * abs(zug))), laeuft = !!(T && T.brake) && !bricht;
    const schub = zug !== 0 && abs(zug) > (T && T.pivot ? 0.12 : SCHUB) * dt && abs(zug) < 0.4 && !laeuft;
    // Weicht es im Gedränge zur Seite, tritt es über, statt mit den Hufen eines Geradeausgehenden quer zu rutschen
    const seite = abs(quer) > SCHUB * dt && abs(quer) < 0.4 && !laeuft && abs(quer) > 0.35 * abs(dx * sin(yaw) + dz * cos(yaw)) / g ? glatt((3.6 - (abs(quer) / sideStride + abs(dx * sin(yaw) + dz * cos(yaw)) / g / shortStride) / dt) / 0.6) : 0; // schneller als so viele Tritte je Sekunde kommt es nicht nach, dann bleibt es bei seiner Gangart
    const turn = schub ? 1 : max(kehre, seite), weg = schub ? zug : seite ? (dx * sin(yaw) + dz * cos(yaw)) / g : advance;
    const stoss = art < 2 && (this.stossL !== 0 || this.stossV !== 0); // eben getroffen (figures.js, stoss)
    if (!T) {
      if (!neu && !turn && !stoss) { const s = sin(yaw), c = cos(yaw), seit = abs(dx * c - dz * s), lang = abs(dx * s + dz * c), gleit = e.gait > 0 ? (e.weg ? abs((dx * c - dz * s) * e.weg[1] - (dx * s + dz * c) * e.weg[0]) : seit) : max(seit, lang); if (!boden || dt <= 0 || (grund < 2 && abs(dyaw) < 0.14 * dt && gleit < 0.035 * dt) || seit > 0.4 || lang > 0.6) { this.merke(k, a, b, m, x, y, z, yaw, g); return -1; } }
      const p = this.tafel.nimm(); if (p < 0) { this.merke(k, a, b, m, x, y, z, yaw, g); return -1; } T = this.T[k] = this.pool.pop() || new Zustand(); this.aktiv++; T.platz = p; T.P = this.tafel.haltung(p); T.misch = false; T.still = T.ruhe = T.sink = T.kopf = T.beug = 0; this.hole(this.la[k], this.lb[k], this.lm[k], T.P);
      T.focus = T.pitch = T.chest = 0;
      T.pivot = 0; T.brake = null; T.aboutFace = false;
      for (let f = 0; f < 2; f++) { T.F[f].leer(); if (art === 0) this.stand(T.F[f], f, T.P, this.lx[k], this.lz[k], this.lw[k], this.lg[k]); } if (art === 0) this.ecken(T.P, T.eck);
    } else if (dt <= 0 && !neu) { this.merke(k, a, b, m, x, y, z, yaw, g); return DYN + T.platz; } // Pause
    if (neu && art === 2) {
      // FigureView pairs each rider with a mount in the following odd slot.
      // A lance change can reuse the same gallop while a transition is underway.
      const sameGait = this.la[k] >= e.row && this.la[k] < e.row + e.n;
      T.blendGait = (k & 1) !== 0 && e.gait > 0 && (!sameGait || (T.misch && T.blendGait));
      T.keepGait = mount && e.gait && !T.blendGait;
      // Only settle onto an upright pose. Leave falls and recumbent clips alone.
      const last = NP * (JE_ZEILE + e.row + e.n - 1) + HORSE.BOD * 12;
      T.settle = (k & 1) && !e.gait && this.D[last + 5] > 0.9;
      // Der letzte Galoppsprung läuft aus, solange der Körper noch Fahrt hat, auch wenn der Reiter dabei schon zum zweiten Mal zuschlägt
      const lief = T.settle && !T.pivot ? T.brake || null : null;
      T.brake = T.settle && !T.pivot ? lief || this.strides.get(this.la[k]) || null : null;
      if (T.brake) { if (!lief) T.phase = this.la[k] - T.brake.row + this.lm[k]; (T.von ||= new Float32Array(NP)).set(T.P); }
      else if (T.blendGait || T.settle) T.rest.set(T.P);
    }
    const Z = this.hole(a, b, m, _Z), P = T.P; if (neu) { _A.set(P); T.t = 0; T.dauer = dauer; T.misch = true; T.ruhe = T.kopf = T.beug = T.sink = 0; /* stecken schon in der gezeigten Haltung und klingen mit ihr aus */ T.eile = e.flink ? 0.55 : dauer < 0.2 ? 0.8 : 1; /* flink: Vor dem Heben und Absetzen zieht er die Füße schnell nach, sonst ginge er mit weit gespreizten Beinen in die Hocke */ if (art === 2) this.tierBeginn(T, _A, Z, G); else { this.beginne(T, _A, Z, e, art, this.la[k]); T.dauer = max(dauer, min(0.34, 0.58 * max(abstand(B.HAL), abstand(B.HAR)))); } } // wer weit ausholen muss, braucht laenger: Durch das Ueberblenden allein ist keine Hand schneller als zweieinhalb Kacheln je Sekunde
    if (!laute) T.laute = null;
    else if (neu) {
      // Bei einem Ruf mitten im Umhängen die aktuelle Lage übernehmen.
      const von = T.laute?.u ?? +(this.la[k] >= laute.row && this.la[k] < laute.row + laute.n);
      const bis = +(e.row === laute.row);
      T.laute = von === bis ? null : { von, bis, u: von };
      if (T.laute) T.dauer = max(T.dauer, 0.9 * abs(bis - von));
    }
    if (bricht) { T.brake = null; T.misch = true; T.t = 0; T.dauer = 0.2; T.rest.set(P); this.tierBeginn(T, P, Z, G); }
    T.t += dt; T.ruhe += dt; let r = 0; if (T.misch) { const q = T.t / T.dauer; if (q >= 1) T.misch = false; else { r = 1 - q; r = r * r * (3 - 2 * r); } }
    if (art === 2) { if (T.misch) this.tierMische(T, Z, P, G, r); else P.set(Z); } else if (T.misch) this.mische(T, Z, P, r, boden ? OBEN : ALLE); else P.set(Z);
    if (art === 0 && T.misch && T.pike != null) guidePike(T, Z, P, r);
    if (laute && T.laute) {
      const L = T.laute;
      if (T.misch) umhaengen(P, L.u = L.von + (L.bis - L.von) * T.t / T.dauer);
      else T.laute = null;
    }
    if (art === 2 && (T.misch || T.brake)) {
      if (T.blendGait) this.blendLegs(T.rest, Z, P, G, (1 - T.t / T.dauer) ** 2);
      else if (T.keepGait) this.blendLegs(Z, Z, P, G, 0);
      else if (T.settle) {
        // Finish the last stride over the actual braking distance. Interrupted
        // blends already have a partial stride, so start from the displayed legs.
        const stride = T.brake; let rest = e.loop ? r * r : r;
        if (stride) {
          // Kürzere Sprünge bei weniger Fahrt: Der Ausschlag der Beine schrumpft, der Takt bleibt, so steht jeder Huf dort, wo er aufsetzt
          const fahrt = dt > 0 ? abs(zug) / dt : 0; T.fahrt = neu ? 1 : dt > 0 ? T.fahrt + (min(1, max(0.25, fahrt / FAHRT)) - T.fahrt) * (1 - exp(-20 * dt)) : T.fahrt;
          T.phase += zug * stride.n / stride.gait / T.fahrt;
          T.phase -= Math.floor(T.phase / stride.n) * stride.n;
          const i = Math.floor(T.phase);
          this.hole(stride.row + i, stride.row + (i + 1) % stride.n, T.phase - i, T.rest);
          if (r > 0) for (const { b: chain } of HORSE_LEGS) for (const bone of chain) for (let j = bone * 12; j < bone * 12 + 12; j++) T.rest[j] += r * (T.von[j] - T.rest[j]);
          rest = max(rest, T.fahrt);
        }
        this.blendLegs(T.rest, Z, P, G, rest);
        if (stride && !T.misch && dt > 0 && abs(zug) < SCHUB * dt) { T.brake = null; T.misch = true; T.t = 0; T.dauer = 0.2; T.rest.set(P); this.tierBeginn(T, P, Z, G); } // ausgelaufen: Die Beine treten in den Stand
      }
    }
    if (turn || T.pivot) {
      const start = !T.pivot;
      if (start) T.step = (a - e.row + m) / e.n;
      T.pivot = !mount && !haelt ? 0 : T.pivot + max(-dt / 0.16, min(dt / 0.16, turn - T.pivot));
      if (T.pivot) {
        const angle = dyaw / pivotStride;
        const travel = weg / shortStride;
        const aside = quer / sideStride, steps = abs(angle) + abs(travel) + abs(aside);
        if (steps) {
          const weights = T.stepWeights ||= new Float32Array(6);
          const mix = start ? 1 : min(1, dt * 12);
          for (let i = 0; i < 6; i++) {
            const amount = i < 2 ? angle : i < 4 ? travel : aside;
            const target = max(0, i % 2 ? -amount : amount) / steps;
            weights[i] += (target - weights[i]) * mix;
          }
          T.step += min(3.6 * dt, steps);
        }
        pivotLegs(T.step, _A, T.stepWeights);
        this.blendLegs(_A, P, P, G, glatt(T.pivot));
      }
    }
    if (art < 2) { const soll = e.loop && e.hit === undefined && abs(ry) > 0.3 ? max(-0.6, min(0.6, ry * 0.5)) : 0; T.kopf += (soll - T.kopf) * (1 - exp(-13 * dt)); if (abs(T.kopf) < 1.6 * this.fein && soll === 0) T.kopf = 0; if (T.kopf !== 0) { this.voraus(P, BRUST, B.BRU, T.kopf * 0.35); this.voraus(P, KOPF, B.NEK, T.kopf * 0.65); }
      const vorn = boden && abs(schwung) > 0.8 ? max(-0.12, min(0.16, schwung * 0.016)) : 0; T.beug += (vorn - T.beug) * (1 - exp(-12 * dt)); if (abs(T.beug) < 1.2 * this.fein && vorn === 0) T.beug = 0; if (T.beug !== 0) this.neige(P, T.beug); } // wer anlaeuft, legt sich hinein, wer bremst, lehnt sich zurueck
    if (stoss) this.gibNach(P, this.stossL, this.stossV, boden);
    let ruhig = !stoss && !T.misch && !T.pivot && !T.brake && T.kopf === 0 && T.beug === 0; if (boden) { if (!this.beine(T, Z, P, e, neu, x, z, yaw, g, dt, rx, rz, ry, dyaw)) ruhig = false; } else if (art === 0) { for (let f = 0; f < 2; f++) this.stand(T.F[f], f, P, x, z, yaw, g); this.ecken(P, T.eck); }
    if (art < 2 && T.misch) this.rockrest(T, P, neu, r);
    // The previous correction is already part of the pose blended into the new clip.
    if (neu) T.focus = T.pitch = T.chest = 0;
    const gaze = opponent;
    const nickPhase = nickArg || gaze?.nick || 0;
    const nickAmt = nickPhase > 0 && nickPhase < 1 ? 0.22 * sin(PI * nickPhase) : 0;
    if (art === 0 && (gaze || T.focus || T.pitch || T.chest || nickAmt)) {
      let goal = 0, pitchGoal = 0, chestGoal = 0;
      const isCiv = !!gaze && ((gaze.maxYaw !== undefined && gaze.maxYaw !== 0.18) || (gaze.chest || 0) > 0);
      if (gaze) {
        const maxYaw = gaze.maxYaw ?? 0.18;
        const chest = gaze.chest ?? 0;
        const dx = gaze.x - x, dz = gaze.z - z, c = cos(yaw), s = sin(yaw);
        const h = B.HEAD * 12, height = J[B.HEAD][1];
        const side = dx * c - dz * s - g * (P[h + 1] * height + P[h + 3]);
        const ahead = dx * s + dz * c - g * (P[h + 9] * height + P[h + 11]);
        const d2 = side * side + ahead * ahead;
        if (!isCiv) {
          if (ahead > 0.22 && d2 < 9) {
            const error = winkel(atan2(side, ahead) - atan2(P[h + 2], P[h + 10]));
            if (abs(error) > 0.02) goal = max(-maxYaw, min(maxYaw, error * 0.65));
          }
        } else if (d2 > 0.09 && d2 < 2500) {
          const error = winkel(atan2(side, ahead) - atan2(P[h + 2], P[h + 10]));
          if (ahead > -0.25 && abs(error) < 1.85) {
            if (abs(error) > 0.02) goal = max(-maxYaw, min(maxYaw, error * 0.78));
            chestGoal = chest;
            if (gaze.y !== undefined) {
              const hy = y + g * (P[h + 5] * height + P[h + 7]);
              const dy = gaze.y - hy;
              if (abs(dy) > 0.2) pitchGoal = max(-0.26, min(0.26, atan2(-dy, sqrt(d2)) * 0.72));
            }
          }
        }
      }
      const rate = isCiv ? 12 : 27, maxRate = isCiv ? 2.4 : 3;
      const step = (goal - T.focus) * (1 - exp(-rate * dt));
      T.focus += max(-maxRate * dt, min(maxRate * dt, step));
      if (abs(T.focus) < 0.003 && !goal) T.focus = 0;

      const pStep = (pitchGoal - T.pitch) * (1 - exp(-10 * dt));
      T.pitch += max(-2 * dt, min(2 * dt, pStep));
      if (abs(T.pitch) < 0.003 && !pitchGoal) T.pitch = 0;

      const cStep = (chestGoal - T.chest) * (1 - exp(-8 * dt));
      T.chest += max(-2 * dt, min(2 * dt, cStep));
      if (abs(T.chest) < 0.003 && !chestGoal) T.chest = 0;

      // Hold a clear sideways glance, tilt, or nod. Fade small offsets with the normal transition.
      if (abs(T.focus) > 0.05 || abs(T.pitch) > 0.04 || nickAmt > 0.01) ruhig = false;
      if (ruhig && !neu && grund < 2 && !goal && !nickAmt) {
        const f = (2 - T.still) / 3;
        T.focus *= f; T.pitch *= f; T.chest *= f;
      }
      const totalPitch = max(-0.34, min(0.34, T.pitch + nickAmt));
      if (T.focus && T.chest > 0) this.voraus(P, BRUST, B.BRU, T.focus * T.chest);
      if (totalPitch) {
        const n = B.NEK * 12, j = B.NEK * 3;
        this.kippe(P, KOPF, totalPitch,
          P[n + 4] * ORT[j] + P[n + 5] * ORT[j + 1] + P[n + 6] * ORT[j + 2] + P[n + 7],
          P[n + 8] * ORT[j] + P[n + 9] * ORT[j + 1] + P[n + 10] * ORT[j + 2] + P[n + 11]);
      }
      if (T.focus) this.voraus(P, KOPF, B.NEK, T.focus * (1 - T.chest));
    }
    this.merke(k, a, b, m, x, y, z, yaw, g); this.tafel.lagen.add(T.platz >> 5); if (ruhig && !neu && grund < 2) { if (++T.still > 2) { this.los(k); return -1; } } else T.still = 0; return DYN + T.platz;
  }

  // ---------- Wechsel der Bewegung ----------
  beginne(T, A, Z, e, art, previousRow) { // A = zuletzt gezeigt, Z = Ziel im selben Bild
    const v = T.v, d = T.d, E = T.elt; E.set(ELT); for (let i = 0; i < ALLE.length; i++) { gelenk(A, ALLE[i], ORT, _pd); gelenk(Z, ALLE[i], ORT, _pt); }
    T.pike = null;
    // A shield bearer slides one hand along the shaft between rest and guard.
    if (e.spearFrom?.has(previousRow)) {
      T.pike = gripOffset(A, _pd, B.HAR);
      T.both = false;
    } else if (art === 0 && e.arm) startPike(T, A, Z);
    for (let i = 0; i < ALLE.length; i++) {
      const b = ALLE[i], o = b * 12, j = b * 3, ding = IST_DING[b] === 1; v[j] = v[j + 1] = v[j + 2] = d[j] = d[j + 1] = d[j + 2] = 0; T.alt[b] = 0; const fehlt = leer(Z, o), war = !leer(A, o);
      // Rotate a long shaft in model space. Following the turning wrist here
      // can sweep the tip through the ground before the other hand catches it.
      if (b === B.WP && T.pike != null) E[b] = -1;
      else if (ding && b !== B.HND) E[b] = this.halt(b, fehlt ? A : Z, fehlt ? _pd : _pt, e);
      if (fehlt) { if (war && ding && b < B.WP) { const p = E[b]; T.alt[b] = 1; dreh3(A, o, _m1); quer(dreh3(A, p * 12, _m2), _m3); mal(_m3, _m1, _m2); const q = o; for (let k = 0; k < 9; k++) T.rest[q + k] = _m2[k]; const x = _pd[j] - _pd[p * 3], y = _pd[j + 1] - _pd[p * 3 + 1], z = _pd[j + 2] - _pd[p * 3 + 2]; T.rest[q + 9] = _m3[0] * x + _m3[1] * y + _m3[2] * z; T.rest[q + 10] = _m3[3] * x + _m3[4] * y + _m3[5] * z; T.rest[q + 11] = _m3[6] * x + _m3[7] * y + _m3[8] * z; } continue; } // Werkzeug von eben: bleibt in der Hand, bis es verblasst ist
      if (!war) continue; const p = E[b]; eins(dreh3(A, o, _m1)); eins(dreh3(Z, o, _m2)); malT(_m1, _m2, _m3); // Rest im Modellraum
      if (p >= 0) { quer(dreh3(A, p * 12, _m1), _m2); mal(_m2, _m3, _m1); dreh3(Z, p * 12, _m2); mal(_m1, _m2, _m3); } achse(_m3, _v); v[j] = _v[0]; v[j + 1] = _v[1]; v[j + 2] = _v[2];
      if (p < 0) { d[j] = _pd[j] - _pt[j]; d[j + 1] = _pd[j + 1] - _pt[j + 1]; d[j + 2] = _pd[j + 2] - _pt[j + 2]; }
      else if (ding) { const a = p * 12, q = p * 3, x = _pd[j] - _pd[q], y = _pd[j + 1] - _pd[q + 1], z = _pd[j + 2] - _pd[q + 2], X = _pt[j] - _pt[q], Y = _pt[j + 1] - _pt[q + 1], W = _pt[j + 2] - _pt[q + 2]; for (let k = 0; k < 3; k++) d[j + k] = A[a + k] * x + A[a + 4 + k] * y + A[a + 8 + k] * z - Z[a + k] * X - Z[a + 4 + k] * Y - Z[a + 8 + k] * W; }
    }
  }
  halt(b, P, G, e) {
    if (!e.arm && b >= B.WP) return B.BRU; const o = b * 12, x = P[o + 3], y = P[o + 7], z = P[o + 11], n = 1 / (sqrt(P[o + 1] ** 2 + P[o + 5] ** 2 + P[o + 9] ** 2) || 1), ux = P[o + 1] * n, uy = P[o + 5] * n, uz = P[o + 9] * n; let best = B.BRU, bd = b === B.X1 || b === B.WN ? 0.42 : 0.10;
    for (const h of HALT[b] || []) { const q = h * 12; if (leer(P, q)) continue; let X = P[q + 3], Y = P[q + 7], Q = P[q + 11]; if (h === B.HAL || h === B.HAR) { const i = h * 3; X = G[i] - P[q + 1] * LEN.FAUST; Y = G[i + 1] - P[q + 5] * LEN.FAUST; Q = G[i + 2] - P[q + 9] * LEN.FAUST; } X -= x; Y -= y; Q -= z; const s = b === B.X1 || b === B.X2 || b === B.WN || b === B.WA ? 0 : max(-0.7, min(0.9, X * ux + Y * uy + Q * uz)), w = hypot(X - s * ux, Y - s * uy, Q - s * uz); if (w < bd) { bd = w; best = h; } } return best;
  }
  mische(T, Z, P, r, L) {
    const v = T.v, d = T.d, E = T.elt, D = _d, S = Z, PT = _pt, PD = _pd; for (let i = 0; i < L.length; i++) gelenk(Z, L[i], ORT, PT);
    for (let i = 0; i < L.length; i++) {
      const b = L[i], o = b * 12, j = b * 3, q = b * 9, p = E[b];
      if (leer(Z, o)) { for (let k = 0; k < 12; k++) P[o + k] = 0; if (T.alt[b]) { const a = p * 12, h = p * 3, R = T.rest, X = R[o + 9], Y = R[o + 10], W = R[o + 11]; for (let u = 0; u < 3; u++) { const f = P[a + u * 4], s = P[a + u * 4 + 1], c = P[a + u * 4 + 2]; for (let k = 0; k < 3; k++) P[o + u * 4 + k] = f * R[o + k] + s * R[o + 3 + k] + c * R[o + 6 + k]; P[o + u * 4 + 3] = PD[h + u] + f * X + s * Y + c * W; } } for (let k = 0; k < 9; k++) D[q + k] = p < 0 ? (k % 4 ? 0 : 1) : D[p * 9 + k]; PD[j] = P[o + 3]; PD[j + 1] = P[o + 7]; PD[j + 2] = P[o + 11]; continue; }
      let x = v[j] * r, y = v[j + 1] * r, z = v[j + 2] * r; if (p >= 0) { const a = p * 12, X = S[a] * x + S[a + 1] * y + S[a + 2] * z, Y = S[a + 4] * x + S[a + 5] * y + S[a + 6] * z; z = S[a + 8] * x + S[a + 9] * y + S[a + 10] * z; x = X; y = Y; } drehung(x, y, z, _e);
      let c0, c1, c2, c3, c4, c5, c6, c7, c8; if (p < 0) { c0 = _e[0]; c1 = _e[1]; c2 = _e[2]; c3 = _e[3]; c4 = _e[4]; c5 = _e[5]; c6 = _e[6]; c7 = _e[7]; c8 = _e[8]; PD[j] = PT[j] + d[j] * r; PD[j + 1] = PT[j + 1] + d[j + 1] * r; PD[j + 2] = PT[j + 2] + d[j + 2] * r; }
      else {
        const a = p * 9, h = p * 3, d0 = D[a], d1 = D[a + 1], d2 = D[a + 2], d3 = D[a + 3], d4 = D[a + 4], d5 = D[a + 5], d6 = D[a + 6], d7 = D[a + 7], d8 = D[a + 8], X = PT[j] - PT[h], Y = PT[j + 1] - PT[h + 1], W = PT[j + 2] - PT[h + 2];
        c0 = d0 * _e[0] + d1 * _e[3] + d2 * _e[6]; c1 = d0 * _e[1] + d1 * _e[4] + d2 * _e[7]; c2 = d0 * _e[2] + d1 * _e[5] + d2 * _e[8]; c3 = d3 * _e[0] + d4 * _e[3] + d5 * _e[6]; c4 = d3 * _e[1] + d4 * _e[4] + d5 * _e[7]; c5 = d3 * _e[2] + d4 * _e[5] + d5 * _e[8]; c6 = d6 * _e[0] + d7 * _e[3] + d8 * _e[6]; c7 = d6 * _e[1] + d7 * _e[4] + d8 * _e[7]; c8 = d6 * _e[2] + d7 * _e[5] + d8 * _e[8];
        PD[j] = PD[h] + d0 * X + d1 * Y + d2 * W; PD[j + 1] = PD[h + 1] + d3 * X + d4 * Y + d5 * W; PD[j + 2] = PD[h + 2] + d6 * X + d7 * Y + d8 * W;
        if (IST_DING[b] && b !== B.HND) { const u = p * 12, f = d[j] * r, s = d[j + 1] * r, t = d[j + 2] * r; PD[j] += P[u] * f + P[u + 1] * s + P[u + 2] * t; PD[j + 1] += P[u + 4] * f + P[u + 5] * s + P[u + 6] * t; PD[j + 2] += P[u + 8] * f + P[u + 9] * s + P[u + 10] * t; }
      }
      D[q] = c0; D[q + 1] = c1; D[q + 2] = c2; D[q + 3] = c3; D[q + 4] = c4; D[q + 5] = c5; D[q + 6] = c6; D[q + 7] = c7; D[q + 8] = c8; const g0 = ORT[j], g1 = ORT[j + 1], g2 = ORT[j + 2];
      for (let k = 0; k < 3; k++) { const f = Z[o + k], s = Z[o + 4 + k], t = Z[o + 8 + k]; P[o + k] = c0 * f + c1 * s + c2 * t; P[o + 4 + k] = c3 * f + c4 * s + c5 * t; P[o + 8 + k] = c6 * f + c7 * s + c8 * t; }
      P[o + 3] = PD[j] - (P[o] * g0 + P[o + 1] * g1 + P[o + 2] * g2); P[o + 7] = PD[j + 1] - (P[o + 4] * g0 + P[o + 5] * g1 + P[o + 6] * g2); P[o + 11] = PD[j + 2] - (P[o + 8] * g0 + P[o + 9] * g1 + P[o + 10] * g2);
    }
  }
  voraus(P, L, um, a) { const c = cos(a), s = sin(a), u = um * 12, i = um * 3, X = ORT[i], Y = ORT[i + 1], Z = ORT[i + 2], px = P[u] * X + P[u + 1] * Y + P[u + 2] * Z + P[u + 3], pz = P[u + 8] * X + P[u + 9] * Y + P[u + 10] * Z + P[u + 11]; for (let q = 0; q < L.length; q++) { const o = L[q] * 12; for (let k = 0; k < 4; k++) { const e = k === 3, x = P[o + k] - (e ? px : 0), z = P[o + 8 + k] - (e ? pz : 0); P[o + k] = c * x + s * z + (e ? px : 0); P[o + 8 + k] = c * z - s * x + (e ? pz : 0); } } }
  // Rumpf ueber der Taille nach vorn (a > 0), der Kopf haelt zur Haelfte dagegen
  neige(P, a) { const u = B.TOR * 12, i = B.TOR * 3, py = P[u + 4] * ORT[i] + P[u + 5] * ORT[i + 1] + P[u + 6] * ORT[i + 2] + P[u + 7], pz = P[u + 8] * ORT[i] + P[u + 9] * ORT[i + 1] + P[u + 10] * ORT[i + 2] + P[u + 11]; this.kippe(P, RUMPF_OBEN, a, py, pz); const n = B.NEK * 12, j = B.NEK * 3; this.kippe(P, KOPF, -a * 0.5, P[n + 4] * ORT[j] + P[n + 5] * ORT[j + 1] + P[n + 6] * ORT[j + 2] + P[n + 7], P[n + 8] * ORT[j] + P[n + 9] * ORT[j + 1] + P[n + 10] * ORT[j + 2] + P[n + 11]); }
  kippe(P, L, a, py, pz) { const c = cos(a), s = sin(a); for (let q = 0; q < L.length; q++) { const o = L[q] * 12; for (let k = 0; k < 4; k++) { const e = k === 3, y = P[o + 4 + k] - (e ? py : 0), z = P[o + 8 + k] - (e ? pz : 0); P[o + 4 + k] = c * y - s * z + (e ? py : 0); P[o + 8 + k] = s * y + c * z + (e ? pz : 0); } } }
  // Der Schlag faehrt in den Koerper: Rumpf und Waffe kippen um die Taille in Schlagrichtung (l nach links, v nach vorn, Bogenmass), der Kopf bleibt etwas zurueck. Stehen die Fuesse, weicht auch das Becken, die Beine rechnen nach
  gibNach(P, l, v, boden) {
    this.neige(P, v); const u = B.TOR * 12, i = B.TOR * 3, px = P[u] * ORT[i] + P[u + 1] * ORT[i + 1] + P[u + 2] * ORT[i + 2] + P[u + 3], py = P[u + 4] * ORT[i] + P[u + 5] * ORT[i + 1] + P[u + 6] * ORT[i + 2] + P[u + 7], c = cos(l), s = sin(l);
    for (let q = 0; q < RUMPF_OBEN.length; q++) { const o = RUMPF_OBEN[q] * 12; for (let k = 0; k < 4; k++) { const e = k === 3, x = P[o + k] - (e ? px : 0), y = P[o + 4 + k] - (e ? py : 0); P[o + k] = c * x + s * y + (e ? px : 0); P[o + 4 + k] = c * y - s * x + (e ? py : 0); } }
    if (boden) for (let q = 0; q < FEST.length; q++) { const o = FEST[q] * 12; if (leer(P, o)) continue; P[o + 3] += 0.22 * l; P[o + 11] += 0.22 * v; }
  }
  // Tiere: jedes Gelenk fuer sich im Modellraum, die Unterschiede sind klein
  tierBeginn(T, A, Z, G) { const v = T.v, d = T.d; for (let b = 0; b < NB; b++) { const o = b * 12, j = b * 3; v[j] = v[j + 1] = v[j + 2] = d[j] = d[j + 1] = d[j + 2] = 0; if (leer(A, o) || leer(Z, o)) continue; gelenk(A, b, G, _pd); gelenk(Z, b, G, _pt); eins(dreh3(A, o, _m1)); eins(dreh3(Z, o, _m2)); malT(_m1, _m2, _m3); achse(_m3, _v); for (let k = 0; k < 3; k++) { v[j + k] = _v[k]; d[j + k] = _pd[j + k] - _pt[j + k]; } } }
  tierMische(T, Z, P, G, r) { const v = T.v, d = T.d; for (let b = 0; b < NB; b++) { const o = b * 12, j = b * 3; if (leer(Z, o)) { for (let k = 0; k < 12; k++) P[o + k] = 0; continue; } drehung(v[j] * r, v[j + 1] * r, v[j + 2] * r, _e); mal(_e, dreh3(Z, o, _m1), _m2); gelenk(Z, b, G, _pt); leg(P, b, _m2, _pt[j] + d[j] * r, _pt[j + 1] + d[j + 1] * r, _pt[j + 2] + d[j + 2] * r, G); } }

  // A fixed offset from the first gait frame can drive the next hoof strike
  // underground. Ease out of the last displayed pose as the new stride starts.
  // Match the hip or shoulder in proportion to rest height, zero at the sole.
  blendLegs(start, target, pose, joints, weight) {
    for (const { b: chain, v: front } of HORSE_LEGS) {
      for (const bone of chain) {
        const base = bone * 12;
        for (let i = base; i < base + 12; i++) pose[i] = target[i] + weight * (start[i] - target[i]);
      }
      const root = chain[0], body = front ? HORSE.CHE : HORSE.LEN;
      const j = root * 3, x = joints[j], y = joints[j + 1], z = joints[j + 2];
      for (let axis = 0; axis < 12; axis += 4) {
        const a = body * 12 + axis, b = root * 12 + axis;
        const delta = (pose[a] - pose[b]) * x + (pose[a + 1] - pose[b + 1]) * y
          + (pose[a + 2] - pose[b + 2]) * z + pose[a + 3] - pose[b + 3];
        for (const bone of chain) pose[bone * 12 + axis + 1] += delta / y;
      }
    }
  }

  // ---------- Beine ----------
  // Wo steht dieser Fuss gerade in der Welt? Knoechel, Blick, Neigung, Sohle. Hoehen gelten ueber dem Boden der Figur
  stand(F, f, P, x, z, yaw, g) {
    const o = FB[f] * 12, X = SEITE[f], c = cos(yaw), s = sin(yaw), ax = P[o] * X + P[o + 1] * HOCH + P[o + 3], ay = P[o + 4] * X + P[o + 5] * HOCH + P[o + 7], az = P[o + 8] * X + P[o + 9] * HOCH + P[o + 11]; F.wx = x + (ax * c + az * s) * g; F.wy = ay * g; F.wz = z + (az * c - ax * s) * g; F.blick = yaw + atan2(P[o + 2], P[o + 10]); F.neig = -asin(max(-1, min(1, P[o + 6]))); F.tief = 9;
    for (let i = 0; i < 3; i++) { const q = SOHLE[i], u = P[o] * X + P[o + 2] * q + P[o + 3], h = P[o + 4] * X + P[o + 6] * q + P[o + 7], w = P[o + 8] * X + P[o + 10] * q + P[o + 11]; F.px[i] = x + (u * c + w * s) * g; F.pz[i] = z + (w * c - u * s) * g; F.ph[i] = h; if (h < F.tief) F.tief = h; }
    const O = OB[f] * 12, U = UB[f] * 12, H = SEITE[f]; F.kx = P[U] * H + P[U + 1] * J[B.SHL][1] + P[U + 3] - (P[O] * H + P[O + 1] * J[B.THL][1] + P[O + 3]); F.ky = P[U + 4] * H + P[U + 5] * J[B.SHL][1] + P[U + 7] - (P[O + 4] * H + P[O + 5] * J[B.THL][1] + P[O + 7]); F.kz = P[U + 8] * H + P[U + 9] * J[B.SHL][1] + P[U + 11] - (P[O + 8] * H + P[O + 9] * J[B.THL][1] + P[O + 11]);
    const lx = ax - (P[O] * H + P[O + 1] * J[B.THL][1] + P[O + 3]), ly = ay - (P[O + 4] * H + P[O + 5] * J[B.THL][1] + P[O + 7]), lz = az - (P[O + 8] * H + P[O + 9] * J[B.THL][1] + P[O + 11]), l = (F.kx * lx + F.ky * ly + F.kz * lz) / (lx * lx + ly * ly + lz * lz || 1); F.kx -= l * lx; F.ky -= l * ly; F.kz -= l * lz; const n = hypot(F.kx, F.ky, F.kz); if (n > 0.004) { F.kx /= n; F.ky /= n; F.kz /= n; } else { F.kx = P[o + 2]; F.ky = 0; F.kz = P[o + 10]; }
  }
  // Rueckgabe true: beide Fuesse stehen, wie die gebackene Bewegung sie will
  beine(T, Z, P, e, neu, x, z, yaw, g, dt, rx, rz, ry, dyaw) {
    const schraeg = e.gait > 0 ? this.schraeg : 0, WL = e.weg ? e.weg[0] : 0, WV = e.weg ? e.weg[1] : 1, DL = WL * cos(schraeg) + WV * sin(schraeg) - WL, DV = WV * cos(schraeg) - WL * sin(schraeg) - WV, MI = schraeg !== 0 ? this.mitte(e) : null;
    const c = cos(yaw), s = sin(yaw), gang = e.gait > 0, wandert = this.boden.get(e.row) === 2, FF = T.F, fein = this.fein, dreh = 12 * fein; let gut = true, frei = true;
    for (let f = 0; f < 2; f++) {
      const F = FF[f], o = FB[f] * 12, X = SEITE[f]; let ax = Z[o] * X + Z[o + 1] * HOCH + Z[o + 3], az = Z[o + 8] * X + Z[o + 9] * HOCH + Z[o + 11]; if (MI !== null) { const l = (ax - MI[f * 2]) * WL + (az - MI[f * 2 + 1]) * WV; ax += l * DL; az += l * DV; } // der Schritt schwenkt in die Richtung, in die der Koerper geht
      const ay = Z[o + 4] * X + Z[o + 5] * HOCH + Z[o + 7], wx = x + (ax * c + az * s) * g, wy = ay * g, wz = z + (az * c - ax * s) * g, psi = atan2(Z[o + 2], Z[o + 10]), th = -asin(max(-1, min(1, Z[o + 6]))), blick = yaw + psi; let tief = 9;
      const h0 = Z[o + 4] * X + Z[o + 6] * SOHLE[0] + Z[o + 7], h1 = Z[o + 4] * X + Z[o + 6] * SOHLE[1] + Z[o + 7], h2 = Z[o + 4] * X + Z[o + 6] * SOHLE[2] + Z[o + 7]; tief = min(h0, h1, h2); const kontakt = tief < NAH; F.zx = wx; F.zy = wy; F.zz = wz; F.zq = blick; F.zr = th; F.zax = ax; F.zaz = az; F.zp = psi;
      if (neu) { F.heb = 0; F.x = F.wx - wx; F.y = F.wy - wy; F.z = F.wz - wz; F.dreh = winkel(F.blick - blick); F.roll = F.neig - th; F.vx = F.vy = F.vz = F.vd = F.vr = 0; const war = F.tief < NAH + 0.004; if (F.art !== TRITT || gang) { F.t = war ? 0 : 1; if (war) { F.art = kontakt ? STEHT : SCHWINGT; if (!kontakt) F.vy = 1.5; } else if (gang) F.art = SCHWINGT; else this.tritt(F, x, z, yaw, g, rx, rz, ry, max(0.08, min(0.24, 0.03 + 0.32 * hypot(F.x - rx, F.z - rz) / g)), 0.012); // wer es naeher hat, setzt zuerst auf und faengt den Koerper ab
        } }
      if (F.art === STEHT && !kontakt && (gang || tief > 0.02)) { F.art = SCHWINGT; F.t = 0; F.vx = F.vy = F.vz = F.vd = F.vr = 0; if (F.mehr > 0) { F.x = F.wx - wx; F.y = F.wy - wy; F.z = F.wz - wz; F.roll = F.neig - th; } } // war die Ferse schon gehoben, geht es von dort weiter
      if (F.art === SCHWINGT) {
        // Ziel ist die Bahn der Bewegung. Dreht der Koerper noch, setzt der Fuss schon in die neue Richtung vor, dann dreht der Koerper ueber ihm fertig
        const w = RUTSCHT, E = exp(-w * dt), q = gang ? 0.75 * max(-0.8, min(0.8, ry)) : 0, cq = cos(yaw + q), sq = sin(yaw + q), zx = q === 0 ? 0 : (ax * (cq - c) + az * (sq - s)) * g, zz = q === 0 ? 0 : (az * (cq - c) - ax * (sq - s)) * g; let e = F.x - zx, j = (F.vx + w * e) * dt;
        F.x = zx + (e + j) * E; F.vx = (F.vx - w * j) * E; e = F.z - zz; j = (F.vz + w * e) * dt; F.z = zz + (e + j) * E; F.vz = (F.vz - w * j) * E; e = F.dreh - q; j = (F.vd + w * e) * dt; F.dreh = q + (e + j) * E; F.vd = (F.vd - w * j) * E; { const h = F.tief < -0.005 || !kontakt && F.y < 0 && F.tief < 0.022 ? 48 : kontakt ? 34 : w, H = exp(-h * dt); j = (F.vy + h * F.y) * dt; F.y = (F.y + j) * H; F.vy = (F.vy - h * j) * H; } // wer kniete, hebt den Fuss zuerst aus dem Boden, und wer schwingt, schleift ihn nicht
         j = (F.vr + w * F.roll) * dt; F.roll = (F.roll + j) * E; F.vr = (F.vr - w * j) * E;
        F.t += dt; if (F.tief < NAH && (F.t < 0.14 || F.tief < -0.005)) { // erst heben, dann schwingen: solange die Sohle noch am Boden ist, bleibt sie dort
          const u = 1 - max(glatt((F.tief - 0.004) / 0.006), F.tief < -0.005 ? 0 : glatt((F.t - 0.07) / 0.07)), i = th + F.roll > 0.12 ? 2 : 1, Q = blick + F.dreh, l = (cos(th + F.roll) * SOHLE[i] - sin(th + F.roll) * HOCH) * g; F.x += (F.px[i] - wx - sin(Q) * l - F.x) * u; F.z += (F.pz[i] - wz - cos(Q) * l - F.z) * u; F.vx *= 1 - u; F.vz *= 1 - u; }
        if (gang) { const w = hypot(F.x - zx, F.z - zz) / g, soll = w > 0.03 && F.tief > -0.005 && F.vy < 0.2 /* hebt er schon von selbst, genügt das */ ? max(0, min(FREI, FREI_JE * w) - max(0, F.tief - F.heb)) : 0; F.heb += max(-1.2 * dt, min(0.8 * dt, (soll - F.heb) * (1 - exp(-32 * dt)))); } else F.heb = 0;
        if (kontakt && F.heb < 0.012 && (abs(F.y) < 0.006 || F.t > 0.1 && F.tief < 0.008)) F.art = STEHT; // am Boden ist am Boden: von da an wandert er nicht mehr
      } else if (F.art === STEHT) {
        if (F.heb > 0) F.heb = F.heb < 1e-3 ? 0 : F.heb * exp(-32 * dt);
        // Keep the supporting foot flat until its own backward step when kneeling.
        const hold = !gang && th > 1.3 && F.x * F.x + F.z * F.z > 0.05 * 0.05;
        const q = hold ? 1 : exp(-16 * dt); F.roll *= q; F.y *= q; const lim = gang ? 0.55 : 0.80; let d = winkel(F.blick - blick), roll = false; if (abs(d) > lim) { d = Math.sign(d) * (lim + (abs(d) - lim) * exp(-14 * dt)); roll = true; } F.dreh = d; // weiter verdreht sich kein Bein: der Fuss dreht auf dem Ballen mit
        // A narrower contact band keeps a turn on the grounded toe when the ball rises.
        const margin = gang ? 0.008 : 0.004;
        const Q = blick + d, N = th + F.roll, sq = sin(Q), cq = cos(Q), sn = sin(N), cn = cos(N), kx = wx + F.x, kz = wz + F.z; let best = 1e9, bx = 0, bz = 0; const vorn = min(F.ph[0], F.ph[1], F.ph[2]) + margin, jetzt = -sn * (sn > 0 ? SOHLE[2] : SOHLE[0]) + margin; for (let i = 0; i < 3; i++) { if (F.ph[i] > vorn || -sn * SOHLE[i] > jetzt) continue; const l = (cn * SOHLE[i] - sn * HOCH) * g, u = F.px[i] - kx - sq * l, v = F.pz[i] - kz - cq * l, w = u * u + v * v - (roll && i === 1 ? 1 : 0); if (w < best) { best = w; bx = u; bz = v; } } if (best < 1e8) { F.x += bx; F.z += bz; }
        if (!gang && !wandert && F.x * F.x + F.z * F.z < 1.7e-4 && abs(d) < 0.10 && T.ruhe > 0.3) { const k = exp(-5 * dt); F.x *= k; F.z *= k; F.dreh *= k; } // ein Rest unter 13 mm setzt sich von selbst
      }
      if (F.art === TRITT) {
        F.t += dt;
        const q = min(1, F.t / F.T), w0 = F.luft ? 0 : F.unten ? 0.28 : 0.13;
        const w = glatt((q - w0) / ((tief < -0.01 ? 0.72 : F.luft ? 0.74 : 0.88) - w0));
        // At the faster cadence a sharp lift or landing snaps the moving
        // knee straight. Ease both ends of the arc without delaying the next foot.
        const arc = 4 * q * (1 - q), h = F.hub * arc * arc * (2 - arc);
        F.x = F.ax + (F.nx - F.ax) * w - wx; F.z = F.az + (F.nz - F.az) * w - wz; F.y = (F.ay - wy) * (1 - glatt(q)) + h; F.dreh = winkel(F.aq + winkel(F.nq - F.aq) * w - blick);
        // Keep the toe clear while the ankle starts to rise.
        const roll = min(0.30, 6 * F.hub) * sin(PI * q) * (1 - q);
        F.roll = (F.ar - th) * (1 - glatt(q * 1.5)) + (F.turnStep ? roll * arc : roll);
        { const N = th + F.roll, sn = sin(N), low = (wy + F.y) / g - cos(N) * HOCH - sn * (sn > 0 ? SOHLE[2] : SOHLE[0]), b = 0.082 * min(1, 3.2 * q, 3.2 * (1 - q)) - 0.070; if (low < b) F.y += (b - low) * g; } // auch wer aufs Knie geht, zieht die Zehen nicht durch den Boden
        if (q >= 1) { F.art = STEHT; F.y = 0; F.roll = 0; T.ruhe = 0; } else frei = false;
      }
    }
    // Umtreten: im Stand hebt keine Bewegung den Fuss, also tut es die Figur selbst, der schlechtere zuerst
    if (T.aboutFace && (neu || gang || abs(ry) < 0.8)) T.aboutFace = false;
    if (!gang && frei) { const q = yaw + max(-0.75, min(0.75, ry)), cq = cos(q), sq = sin(q); let best = -1, bn = 0; for (let f = 0; f < 2; f++) { const F = FF[f]; if (F.art !== STEHT) { best = -2; break; } const hx = x + rx + (F.zax * cq + F.zaz * sq) * g, hz = z + rz + (F.zaz * cq - F.zax * sq) * g, w = hypot(F.zx + F.x - hx, F.zz + F.z - hz), n = w + 0.10 * abs(winkel(F.zq + F.dreh - q - F.zp)); if (n > bn) { bn = n; best = f; } }
      if (best >= 0 && (bn > 0.05 || (bn > 0.013 && T.ruhe > 0.28))) {
        // On a stationary about-face the second foot needs to land before
        // the hips pass it. Keep the usual step for quarter turns and walks.
        if (abs(ry) > 1.6 && e.arm && e.loop && !wandert && rx * rx + rz * rz < 0.0004) T.aboutFace = true;
        const duration = T.aboutFace ? 0.15 : min(0.32, 0.17 + 0.55 * bn) * T.eile;
        this.tritt(FF[best], x, z, yaw, g, rx, rz, ry, duration, min(0.05, 0.016 + 0.16 * bn), T.aboutFace);
      }
    }
    // Reicht ein Bein nicht bis zu seinem Fuss, hebt sich erst die Ferse ueber dem Ballen, dann sinkt der Koerper ein wenig. Laenger wird kein Bein
    let sink = 0; for (let f = 0; f < 2; f++) {
      const F = FF[f], X = SEITE[f], u = F.x / g, w = F.z / g, hy0 = J[B.THL][1]; F.mx = F.zax + u * c - w * s; F.my = (F.zy + F.y) / g + F.heb; F.mz = F.zaz + u * s + w * c; F.hx = P[0] * X + P[1] * hy0 + P[3]; F.hy = P[4] * X + P[5] * hy0 + P[7] - T.sink; F.hz = P[8] * X + P[9] * hy0 + P[11]; const vorher = F.mehr; F.mehr = 0;
      // Linear ankle motion cuts through the toe's arc while the foot rotates.
      if (F.roll) F.my = max(F.my, ankleFloor(F.zr + F.roll));
      const tx = Z[0] * X + Z[1] * hy0 + Z[3] - F.zax, ty = Z[4] * X + Z[5] * hy0 + Z[7] - F.zy / g, tz = Z[8] * X + Z[9] * hy0 + Z[11] - F.zaz; F.lang = max(BEIN * 0.994, min(BEIN * 0.9995, sqrt(tx * tx + ty * ty + tz * tz)));
      if (F.art === STEHT && (F.hx - F.mx) * sin(F.zp + F.dreh) + (F.hz - F.mz) * cos(F.zp + F.dreh) > 0.03 && hypot(F.hx - F.mx, F.hy - F.my, F.hz - F.mz) > F.lang) { // abrollen wie im Gang: der Stand wandert vom Ballen zur Zehe, der Knoechel geht nach vorn oben
        const N = F.zr + F.roll, Q = F.zp + F.dreh, sq = sin(Q), cq = cos(Q), d0 = vor(N), y0 = F.my - auf(N), ox = F.mx - sq * d0, oz = F.mz - cq * d0; let lo = N, hi = max(N, min(1.2, N + vorher + 9 * dt)); for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2, d = vor(m); if (hypot(F.hx - ox - sq * d, F.hy - y0 - auf(m), F.hz - oz - cq * d) > F.lang) lo = m; else hi = m; } F.mehr = hi - N; const d = vor(hi); F.mx = ox + sq * d; F.my = y0 + auf(hi); F.mz = oz + cq * d;
      }
      const a = F.hx - F.mx, b = F.hz - F.mz, n = F.hy + T.sink - F.my - sqrt(max(0, F.lang * F.lang - a * a - b * b)); if (n > sink) sink = n;
    }
    const tief = T.sink; T.sink += (min(0.045, sink) - T.sink) * (1 - exp(-18 * dt)); if (T.sink < 1e-4) T.sink = 0; if (T.sink > 0) for (let i = 0; i < FEST.length; i++) P[FEST[i] * 12 + 7] -= T.sink; for (let f = 0; f < 2; f++) FF[f].hy -= T.sink - tief;
    for (let f = 0; f < 2; f++) {
      const F = FF[f], n = this.bein(F, f, Z, P, g, dt, dyaw); 
      const Q = F.zq + F.dreh, N = F.zr + F.roll + F.mehr, sq = sin(Q), cq = cos(Q), sn = sin(N), cn = cos(N), ux = x + (F.mx * c + F.mz * s) * g, uz = z + (F.mz * c - F.mx * s) * g; F.wx = ux; F.wy = F.my * g; F.wz = uz; F.blick = Q; F.neig = N; F.tief = 9; const M = N - F.mehr, sm = sin(M), cm = cos(M), kx = F.mehr > 0 ? F.zx + F.x : ux, kz = F.mehr > 0 ? F.zz + F.z : uz; // gemerkt wird der Stand ohne das Abrollen, sonst wanderte er mit der Ferse
      for (let i = 0; i < 3; i++) { const l = (cm * SOHLE[i] - sm * HOCH) * g, h = F.my - cn * HOCH - sn * SOHLE[i]; F.px[i] = kx + sq * l; F.pz[i] = kz + cq * l; F.ph[i] = -sm * SOHLE[i]; if (h < F.tief) F.tief = h; }
      if (n > 0.003 && F.art === STEHT) { F.x = F.wx - F.zx; F.y = F.wy - F.zy; F.z = F.wz - F.zz; F.roll = F.neig - F.zr; if (gang) { F.art = SCHWINGT; F.t = 0; F.vx = F.vz = F.vd = F.vr = 0; F.vy = 1.2; } else this.tritt(F, x, z, yaw, g, rx, rz, ry, 0.20, 0.03); } // zu weit weg: loslassen und nachsetzen
      if (F.art === TRITT || F.art === SCHWINGT && !gang || F.mehr > 0 || abs(F.x) > fein || abs(F.z) > fein || abs(F.y) > fein || abs(F.dreh) > dreh || abs(F.roll) > dreh) gut = false; // was jetzt noch fehlt, sieht niemand
    }
    const haengt = this.rock(Z, P, FF, T, dt); return gut && haengt && schraeg === 0 && (T.sink === 0 || fein > 0.0025 && T.sink < fein) && abs(dyaw) <= 0.14 * dt;
  }
  // Schritt an die Stelle, an der der Fuss gebraucht wird, wenn er ankommt
  tritt(F, x, z, yaw, g, rx, rz, ry, T, hub, turnStep = false) {
    // The remaining turn angle may fall below the cutoff mid-step.
    F.turnStep = turnStep;
    const q = yaw + max(-0.75, min(0.75, ry)), c = cos(q), s = sin(q); F.art = TRITT; F.t = 0; F.T = T; F.hub = hub; F.luft = F.wy > 0.07 * g; F.unten = F.tief < -0.01; F.ax = F.wx; F.ay = F.wy; F.az = F.wz; F.aq = F.blick; F.ar = F.neig; F.x = F.wx - F.zx; F.y = F.wy - F.zy; F.z = F.wz - F.zz; F.dreh = winkel(F.blick - F.zq); F.roll = F.neig - F.zr; /* dieses Bild zeigt ihn noch, wo er war */ F.nx = x + rx + (F.zax * c + F.zaz * s) * g; F.nz = z + rz + (F.zaz * c - F.zax * s) * g; F.nq = q + F.zp; }
  // Zwei Knochen von der Huefte zum Knoechel, das Knie zeigt, wohin es die Bewegung will. Rueckgabe: um wie viel das Bein zu kurz ist
  bein(F, f, Z, P, g, dt, dyaw) {
    const X = SEITE[f], hy0 = J[B.THL][1], ky0 = J[B.SHL][1], U = UB[f] * 12, tx = Z[0] * X + Z[1] * hy0 + Z[3], ty = Z[4] * X + Z[5] * hy0 + Z[7], tz = Z[8] * X + Z[9] * hy0 + Z[11]; let kx = Z[U] * X + Z[U + 1] * ky0 + Z[U + 3] - tx, ky = Z[U + 4] * X + Z[U + 5] * ky0 + Z[U + 7] - ty, kz = Z[U + 8] * X + Z[U + 9] * ky0 + Z[U + 11] - tz; const ax = F.zax - tx, ay = F.zy / g - ty, az = F.zaz - tz, l = (kx * ax + ky * ay + kz * az) / (ax * ax + ay * ay + az * az || 1); kx -= l * ax; ky -= l * ay; kz -= l * az;
    let n = sqrt(kx * kx + ky * ky + kz * kz); if (n > 0.004) { kx /= n; ky /= n; kz /= n; } else { kx = sin(F.zp); ky = 0; kz = cos(F.zp); } { const q = F.dreh * 0.5, c = cos(q), s = sin(q), u = kx * c + kz * s; kz = kz * c - kx * s; kx = u; } // das Knie geht den halben Weg des Fusses mit
    { const c = cos(dyaw), s = sin(dyaw), u = F.kx * c - F.kz * s, w = F.kz * c + F.kx * s, q = 1 - exp(-16 * dt); kx = u + (kx - u) * q; ky = F.ky + (ky - F.ky) * q; kz = w + (kz - w) * q; }
    let dx = F.mx - F.hx, dy = F.my - F.hy, dz = F.mz - F.hz; const D = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, L = max(0.02, min(F.lang, D)); dx /= D; dy /= D; dz /= D; if (D > F.lang + 1e-5) { F.mx = F.hx + dx * L; F.my = F.hy + dy * L; F.mz = F.hz + dz * L; }
    const q = kx * dx + ky * dy + kz * dz; kx -= q * dx; ky -= q * dy; kz -= q * dz; n = sqrt(kx * kx + ky * ky + kz * kz); if (n > 1e-4) { kx /= n; ky /= n; kz /= n; } else { kx = 0; ky = -dz; kz = dy; const m = hypot(ky, kz) || 1; ky /= m; kz /= m; } F.kx = kx; F.ky = ky; F.kz = kz;
    const cw = max(-1, min(1, (L1 * L1 + L * L - L2 * L2) / (2 * L1 * L))), sw = sqrt(1 - cw * cw), jx = F.hx + (dx * cw + kx * sw) * L1, jy = F.hy + (dy * cw + ky * sw) * L1, jz = F.hz + (dz * cw + kz * sw) * L1; F.jx = jx; F.jy = jy; F.jz = jz;
    let hx = -(dy * kz - dz * ky), hy = -(dz * kx - dx * kz), hz = -(dx * ky - dy * kx); const m = 1 / (sqrt(hx * hx + hy * hy + hz * hz) || 1); hx *= m; hy *= m; hz *= m; // Scharnier wie in rig.js
    knochen(hx, hy, hz, (F.hx - jx) / L1, (F.hy - jy) / L1, (F.hz - jz) / L1, _m1); leg(P, OB[f], _m1, F.hx, F.hy, F.hz, ORT); knochen(hx, hy, hz, (jx - F.mx) / L2, (jy - F.my) / L2, (jz - F.mz) / L2, _m1); leg(P, UB[f], _m1, jx, jy, jz, ORT);
    const Q = F.zp + F.dreh, N = F.zr + F.roll + F.mehr, sq = sin(Q), cq = cos(Q), sn = sin(N), cn = cos(N); _m1[0] = cq; _m1[1] = sq * sn; _m1[2] = sq * cn; _m1[3] = 0; _m1[4] = cn; _m1[5] = -sn; _m1[6] = -sq; _m1[7] = cq * sn; _m1[8] = cq * cn; leg(P, FB[f], _m1, F.mx, F.my, F.mz, ORT); return D - F.lang;
  }
  // Die neue Bewegung legt den Rock anders als die alte (rock.js: in der Hocke auf die Schenkel, im Stand gerade herunter). Was die zuletzt gezeigte Lage davon trennt, Form und Ort gegen das Becken, klingt mit dem Wechsel aus. Ohne das spränge der Stoff in einem Bild um
  rockrest(T, P, neu, r) {
    const R = T.rockR; if (neu) for (let i = 0; i < 6; i++) { const o = ROCK[i] * 12; for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < 12; j += 4) v += _A[j + c] * (_A[o + j + k] - (k === 3 ? _A[j + 3] : 0)) - P[j + c] * (P[o + j + k] - (k === 3 ? P[j + 3] : 0)); R[i * 12 + c * 4 + k] = v; } }
    for (let i = 0; i < 6; i++) { const o = ROCK[i] * 12, q = i * 12; for (let k = 0; k < 4; k++) { const a = R[q + k] * r, b = R[q + 4 + k] * r, c = R[q + 8 + k] * r; for (let j = 0; j < 12; j += 4) P[o + j + k] += P[j] * a + P[j + 1] * b + P[j + 2] * c; } }
  }
  // Winkel der vier Rockecken aus den Schenkeln einer Haltung (Regel aus rig.js, solve): die vorderen vor dem vorderen Bein, die hinteren hinter dem hinteren
  ecken(M, E) { const w = f => { const o = OB[f] * 12, x = -M[o + 1], y = -M[o + 5], z = -M[o + 9]; return atan2(M[2] * x + M[6] * y + M[10] * z, -(M[1] * x + M[5] * y + M[9] * z)); }, l = w(0), q = w(1); E[0] = max(l * 0.92, q * 0.46, -0.06); E[1] = max(q * 0.92, l * 0.46, -0.06); E[2] = min(l * 0.92, q * 0.46, 0.10); E[3] = min(q * 0.92, l * 0.46, 0.10); }
  // Rock und Saum gehen mit dem Bein: um denselben Winkel weiter, um den der Schenkel vom gebackenen abweicht (Regel aus rig.js, solve)
  // Schnellt der Schenkel vom Stoff weg, fällt der ihm erst nach, drückt der Schenkel dagegen, geht er sofort mit. Rückgabe true: Er hängt, wo er hingehört
  rock(Z, P, FF, T, dt) {
    const W = _w, E = T.eck, zieh = exp(-18 * dt); let ruhig = true; for (let q = 0; q < 2; q++) { const M = q ? P : Z; for (let f = 0; f < 2; f++) { const o = OB[f] * 12, x = -M[o + 1], y = -M[o + 5], z = -M[o + 9], b = M[1] * x + M[5] * y + M[9] * z; W[q * 4 + f] = atan2(M[2] * x + M[6] * y + M[10] * z, -b); W[q * 4 + 2 + f] = (f ? -1 : 1) * atan2(M[0] * x + M[4] * y + M[8] * z, max(0.35, -b)); } }
    dreh3(Z, 0, _m1); dreh3(P, 0, _m2); const w0 = 0.0135 * abs(W[0] - W[1]), w1 = 0.0135 * abs(W[4] - W[5]);
    for (let i = 0; i < 4; i++) {
      const f = i & 1, b = ECKE[i], o = b * 12, a0 = W[f] * 0.92, b0 = W[1 - f] * 0.46, a1 = W[4 + f] * 0.92, b1 = W[5 - f] * 0.46, soll = i > 1 ? min(a1, b1, 0.10) : max(a1, b1, -0.06), rest = (soll - E[i]) * zieh, ist = E[i] = (i > 1 ? rest > 0 : rest < 0) ? soll - rest : soll, dF = ist - (i > 1 ? min(a0, b0, 0.10) : max(a0, b0, -0.06)), dA = (f ? -1 : 1) * (0.55 * (max(0, W[6 + f]) - max(0, W[2 + f])) - w1 + w0);
      if (abs(ist - soll) > 0.02) ruhig = false;
      // R = Rp(gezeigt) · Rz(dA) · Rx(-dF) · Rp(Ziel)^T · R(Ziel)
      const ca = cos(dA), sa = sin(dA), cf = cos(dF), sf = -sin(dF); _e[0] = ca; _e[1] = -sa * cf; _e[2] = sa * sf; _e[3] = sa; _e[4] = ca * cf; _e[5] = -ca * sf; _e[6] = 0; _e[7] = sf; _e[8] = cf; mal(_m2, _e, _m3); malT(_m3, _m1, _e); mal(_e, dreh3(Z, o, _m3), _m4); const X = ORT[b * 3], Y = ORT[b * 3 + 1], Q = ORT[b * 3 + 2];
      // In Arbeitshaltungen sitzt der Bund versetzt (rock.js): Der Versatz geht mit dem Becken mit
      const u = (Z[o] - Z[0]) * X + (Z[o + 1] - Z[1]) * Y + (Z[o + 2] - Z[2]) * Q + Z[o + 3] - Z[3], v = (Z[o + 4] - Z[4]) * X + (Z[o + 5] - Z[5]) * Y + (Z[o + 6] - Z[6]) * Q + Z[o + 7] - Z[7], w = (Z[o + 8] - Z[8]) * X + (Z[o + 9] - Z[9]) * Y + (Z[o + 10] - Z[10]) * Q + Z[o + 11] - Z[11], a = _m1[0] * u + _m1[3] * v + _m1[6] * w, c = _m1[1] * u + _m1[4] * v + _m1[7] * w, e = _m1[2] * u + _m1[5] * v + _m1[8] * w;
      leg(P, b, _m4, P[0] * X + P[1] * Y + P[2] * Q + P[3] + _m2[0] * a + _m2[1] * c + _m2[2] * e, P[4] * X + P[5] * Y + P[6] * Q + P[7] + _m2[3] * a + _m2[4] * c + _m2[5] * e, P[8] * X + P[9] * Y + P[10] * Q + P[11] + _m2[6] * a + _m2[7] * c + _m2[8] * e, ORT);
    }
    for (let f = 0; f < 2; f++) { const F = FF[f], u = UB[f] * 12, b = f ? B.RBR : B.RBL; malT(dreh3(P, u, _m1), dreh3(Z, u, _m2), _m3); achse(_m3, _v); drehung(_v[0] * 0.6, _v[1] * 0.6, _v[2] * 0.6, _e); mal(_e, dreh3(Z, b * 12, _m1), _m2); const o = b * 12, X = ORT[b * 3], Y = ORT[b * 3 + 1], Q = ORT[b * 3 + 2], ab = i => Z[o + i] * X + Z[o + i + 1] * Y + Z[o + i + 2] * Q + Z[o + i + 3] - Z[u + i] * X - Z[u + i + 1] * Y - Z[u + i + 2] * Q - Z[u + i + 3]; leg(P, b, _m2, F.jx + ab(0), F.jy + ab(4), F.jz + ab(8), ORT); }
    return ruhig;
  }
}
const _w = new Float64Array(8), _m4 = new Float64Array(9), ECKE = Int8Array.of(B.SFL, B.SFR, B.SBL, B.SBR), ROCK = Int8Array.of(B.SFL, B.SFR, B.SBL, B.SBR, B.RBL, B.RBR);
const knochen = (hx, hy, hz, yx, yy, yz, M) => { M[0] = hx; M[3] = hy; M[6] = hz; M[1] = yx; M[4] = yy; M[7] = yz; M[2] = hy * yz - hz * yy; M[5] = hz * yx - hx * yz; M[8] = hx * yy - hy * yx; }; // Spalten: Scharnier, Laengsachse, Scharnier × Laengsachse
