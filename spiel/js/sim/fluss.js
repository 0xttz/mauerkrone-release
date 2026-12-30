// Marsch im Fluss: Wer aufläuft, passt sein Tempo dem Vordermann an, statt Takt für Takt zu stoppen, und geht seitlich vorbei, wo daneben frei ist. Schalter und Zahlen: MARSCH.FLUSS in js/data/marsch.js.
// Einmal je Takt vor den einzelnen Leuten (Anfang von tickArmy). Alle entscheiden nach demselben Stand, erst danach wird gerückt. Rein rechnerisch, kein Zufall.
// Am Mann: flT Takt der letzten Entscheidung, flV Anteil seines Tempos (0 = steht an), flQ seitlicher Schritt je Takt, flW seit wann er steht, flD so lange drückt er sich vorbei, flx/flz Ort im Takt davor, flu/flv Bewegung daraus
import { MARSCH } from '../data/marsch.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { hyp } from './unit.js';
import { setAnim, seg, eigen } from './move.js';
import { aufBahn } from './weg.js';
import { verbandVon, feldschlacht } from './verband.js';

const { abs, min, max, sign } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const frei = (w, x, z, pl) => { if (!w.inside(x, z, 1)) return false; const i = w.idx(x, z); return !w.nav.solid[i] && !w.occ[i] && w.nav.pass(i, pl); };

// Marschiert er gerade über ebene Erde? An Leiter, Treppe und auf der Mauer gilt das Anstehen aus enge.js
function marschiert(w, u) {
  if (!u.path || (u.up && !MARSCH.FLUSS.oben) || u.lk || u.cl || u.crew || u.under || u.tg || u.bt > w.t || UNITS[u.u].engine || u.path[u.pi] === undefined) return false;
  const o = u.o || u.vo; if (o) { if (o.k !== 'move' && !(o.k === 'amove' && MARSCH.FLUSS.sturm)) return false; }
  else { const V = verbandVon(w, u); if (!MARSCH.FLUSS.glied || !V || V.bef !== 'halten' || V.ph !== 'steht' || V.fd <= T.SICHT) return false; }
  const S = w.nav.S; for (let k = u.pi; k < u.path.length && k <= u.pi + 4; k++) if ((u.path[k] >= S) !== !!u.up) return false; return true;
}
const steigtNoch = (w, u) => { for (let k = u.pi; k < u.path.length; k++) if ((u.path[k] >= w.nav.S) !== !!u.up) return true; return false; };

// Eine Wegecke muss keiner auf den Punkt treffen: Liegt die nächste Strecke frei vor ihm, biegt er vorher ab. Sonst wollen alle über dieselbe Stelle
// Freie Gerade zwischen zwei Kacheln: Kosten des Bodens, -1 wenn etwas im Weg steht
function linie(w, a, b, p) {
  const nav = w.nav, N = w.N; let x = a % N, z = (a / N) | 0; const X = b % N, Z = (b / N) | 0, dx = Math.abs(X - x), dz = Math.abs(Z - z), sx = Math.sign(X - x), sz = Math.sign(Z - z); let e = dx - dz, n = dx + dz, c = 0;
  if (dx && dz && dx !== dz && nav.solid[a] === 0) { const side = dx > dz ? sz * N : sx; if (!nav.pass(a + side, p) || !nav.pass(a + sx + sz * N, p)) return -1; }
  while (n-- > 0) {
    let l = 1; if (e > 0) { x += sx; e -= 2 * dz; } else if (e < 0) { z += sz; e += 2 * dx; } else { if (!nav.pass(z * N + x + sx, p) || !nav.pass((z + sz) * N + x, p)) return -1; x += sx; z += sz; e += 2 * dx - 2 * dz; n--; l = Math.SQRT2; }
    const i = z * N + x; if (nav.solid[i] || w.occ[i] || !nav.pass(i, p)) return -1; c += nav.cost[i] * l;
  }
  return c;
}
function ecke(w, u) {
  if (u.bahn && aufBahn(w, u)) return; // auf einer Bahn aus js/sim/weg.js nimmt er die Ecke ohnehin im Bogen
  const F = MARSCH.FLUSS, n = u.path[u.pi], m = u.path[u.pi + 1], nav = w.nav; if (u.up || m === undefined || n >= nav.S || m >= nav.S || nav.solid[n] || nav.solid[m] || w.schuttK[n] || hyp(u.tx - u.x, u.tz - u.z) > F.ecke) return;
  const a = w.idx(u.x, u.z); if (a === m || linie(w, a, m, u.pl) >= 0) { u.pi++; seg(w, u); }
}

function entscheide(w, u) {
  const F = MARSCH.FLUSS, v0 = UNITS[u.u].spd / 10, dx = u.tx - u.x, dz = u.tz - u.z, l = hyp(dx, dz), neu = u.flT !== w.t - 1; if (neu) { u.flV = 1; u.flQ = 0; u.flW = 0; }
  if (l < 0.05) { u.flT = w.t; return; }
  const ex = dx / l, ez = dz / l, rx = ez, rz = -ex, N = w._flN ||= [], druck = u.flD > w.t; N.length = 0; let f = 1, vor = null, seite = 0; // (rx, rz) zeigt quer zum Weg
  w.forNear(u.x, u.z, F.sicht, q => {
    N.push(q);
    if (q === u || !q.mil || !!q.up !== !!u.up || abs(q.y - u.y) > 0.8 || q.under || q.crew || !w.friend(q.pl, u.pl)) return; const qx = q.x - u.x, qz = q.z - u.z, a = qx * ex + qz * ez, b = qx * rx + qz * rz, e = hyp(qx, qz);
    const geht = q.path && q.path[q.pi] !== undefined, ql = geht ? hyp(q.tx - q.x, q.tz - q.z) || 1 : 1, hx = geht ? (q.tx - q.x) / ql : 0, hz = geht ? (q.tz - q.z) / ql : 0, gegen = geht && hx * ex + hz * ez < -0.3;
    if (e < F.leib && abs(a) < F.leib * 0.8) seite -= (abs(b) < 0.03 ? (u.id < q.id ? 1 : -1) : sign(b)) * (1 - e / F.leib); // Schulter an Schulter: auseinander
    if (a <= 0.02 || abs(b) >= F.breit) return;
    if (gegen) { seite -= 0.6; return; } // Gegenverkehr: jeder auf seine Seite
    if (geht && -(qx * hx + qz * hz) > 0.02 && u.id < q.id) return; // beide sehen einander vorn: Die kleinere Nummer geht zuerst
    const s = max(0, (q.flu || 0) * ex + (q.flv || 0) * ez) / v0 + (a - F.leib) / F.weich / v0, k = druck ? max(s, F.schleich) : geht ? s : max(s, F.vorbei); if (k < f) { f = k; vor = b; }
  });
  if (vor !== null && f < F.ueberholt && l > F.ecke && !u.up) { // vorn geht es nicht im eigenen Tempo: Ist daneben frei?
    const platz = s => { for (const k of [0.2, 0.7]) { const x = u.x + ex * k + rx * s * F.leib, z = u.z + ez * k + rz * s * F.leib; if (!frei(w, x, z, u.pl)) return false; for (let i = 0; i < N.length; i++) { const q = N[i]; if (q !== u && q.mil && !q.up && hyp(q.x - x, q.z - z) < F.leib * 0.8) return false; } } return true; };
    const s = abs(u.flQ) > 0.01 ? sign(u.flQ) : vor > 0 ? -1 : 1; if (platz(s)) seite += s; else if (platz(-s)) seite -= s;
  }
  u.flQ += clamp(clamp(seite, -1, 1) * F.quer - u.flQ, -F.quer / 4, F.quer / 4);
  // Wer steht, zieht erst wieder an, wenn sich vorn Platz auftut. Wer geht, schleicht lieber, als für einen Takt zu stehen
  if (u.flV > 0) { const v = u.flV + clamp(f - u.flV, -F.bremst, F.zieht); u.flV = f < F.halt ? (v < F.schleich ? 0 : v) : max(F.schleich, v); } else if (f >= F.los) u.flV = F.schleich;
  if (u.flV > 0) u.flW = 0; else { u.flW++; if (u.flW > (steigtNoch(w, u) ? T.ENGE.SCHLANGE.lang : F.geduld) + u.id % 10) { u.flD = w.t + F.durch; u.flV = F.schleich; } }
  u.flT = w.t;
}

// Gelten die Regeln dieser Datei für ihn?
export const gefuehrt = (w, u) => !!MARSCH.FLUSS.an && u.pl >= 0 && !w.pl[u.pl]?.ai && eigen(w, u); // ohne die Frage nach der Feldschlacht, die für alle gleich ausfällt (lauf.js stellt sie einmal je Takt)
export const imFluss = (w, u) => gefuehrt(w, u) && !feldschlacht(w);

export function tickFluss(w) {
  const F = MARSCH.FLUSS; if (!F.an || feldschlacht(w)) return; const L = [];
  for (const u of w.units) if (u.mil && u.hp > 0 && !u.rm && imFluss(w, u)) { u.flu = u.x - (u.flx ?? u.x); u.flv = u.z - (u.flz ?? u.z); u.flx = u.x; u.flz = u.z; if (!(u.lf && u.lf.T === w.t) && marschiert(w, u)) L.push(u); }
  for (const u of L) { ecke(w, u); entscheide(w, u); }
  for (const u of L) if (!u.up && u.flV > 0 && abs(u.flQ) > 0.002) { const dx = u.tx - u.x, dz = u.tz - u.z, l = hyp(dx, dz); if (l < 0.3) continue; const k = u.flQ * min(1, l / F.ecke) * u.flV, x = u.x + dz / l * k, z = u.z - dx / l * k; if (frei(w, x, z, u.pl)) { u.x = x; u.z = z; u.y = w.hAt(x, z); } }
  for (const u of L) if (!u.flV && u.flW > F.steht && !u.bt) setAnim(w, u, 'idle');
}

// Gilt für ihn Ruhe? Leute des Spielers ohne Gegner werden im Stehen nicht herumgeschoben. Nur wer wirklich in einem anderen Stehenden steckt, macht Platz
export function still(w, u) {
  const F = MARSCH.FLUSS; const V = verbandVon(w, u); return !u.tg && !u.up && !u.bt && !u.cl && (!V || V.fd > (UNITS[u.u].rng ? T.SICHT : F.feind)) && imFluss(w, u) && !w.someNear(u.x, u.z, F.steckt, q => q !== u && q.mil && !q.up && !q.path && !q.crew);
}
// Oben auf seinem Posten: Wer hinter ihm vorbeigeht, schiebt ihn nicht mit. Sonst trieb ihn das Gedränge Kachel um Kachel den Wehrgang entlang, und der Mann am Leiterkopf stieß die Leiter nie um (tests/mauerruf.mjs).
// Gilt für alle Seiten, auch wenn der Marsch im Fluss aus ist. Steht ein anderer Stehender näher als leib, rücken sie wie bisher auseinander
const postiert = (w, u) => { const F = MARSCH.FLUSS; return !!F.posten && !!u.hu && !u.tg && !u.bt && !u.cl && hyp(u.x - u.hx, u.z - u.hz) < F.posten && !w.someNear(u.x, u.z, F.leib, q => q !== u && q.mil && q.up && !q.path && abs(q.y - u.y) < 0.8); };
// Steht er ohne Auftrag an seinem Platz?
export function ruht(w, u) { if (u.path || u.o || u.run > 0 || hyp(u.x - u.ox, u.z - u.oz) > 0.01) return false; if (u.up) return postiert(w, u); const V = verbandVon(w, u); return (!V || V.ph === 'steht') && still(w, u); }

// Oben auf der Mauer: Wer auf seinem Weg ansteht, wird nicht jeden Takt weitergeschoben, solange ihm keiner im Leib steht
export function dichtgenug(w, u) { const F = MARSCH.FLUSS; return !!F.oben && !!u.path && ((u.o || u.vo)?.k === 'move' || (!!F.sturm && (u.o || u.vo)?.k === 'amove')) && !u.tg && imFluss(w, u) && !w.someNear(u.x, u.z, F.steckt, q => q !== u && q.mil && q.up && abs(q.y - u.y) < 0.8); }
