// Anstehen vor Leiter und Treppe, am Fuß wie am Kopf (Schalter MARSCH.REIHE.an). Wer als Nächster antritt, entscheidet enge.js (stau). Hier geht es nur um den Platz: Ohne Gefecht oben hat dort keiner Geduld, und dreißig Mann standen auf derselben Kachel ineinander.
// Wer dem Antritt am nächsten ist, geht ungestört. Jeder Weitere kommt an keinen, der vor ihm dran ist, näher heran als leib. Steht er schon zu nah, rückt er sachte weg, dorthin, wo die Mauerkrone oder der Boden es hergibt.
// Gerufen am Ende von tickLauf (lauf.js), wenn alle ihren Schritt gemacht haben. Kein Zufall, kein Gedächtnis, nur Grundrechenarten und Wurzel.
import { MARSCH } from '../data/marsch.js';
import { UNITS } from '../data/units.js';
import { hyp } from './unit.js';
import { NO_DECK } from './nav.js';
import { setAnim, seg } from './move.js';
import { gefuehrt } from './fluss.js';

const { min, floor } = Math, R = MARSCH.REIHE, WEG = [[1, 0], [0.7, 0.7], [0.7, -0.7], [0, 1], [0, -1]]; // Kosinus und Sinus: geradewegs fort, sonst schräg oder quer
// Kann er von i aus dort stehen? Auf der Mauer nie über eine Kante, am Boden nie in einem Haus oder Tor
const geht = (w, u, i, j) => (u.up ? w.nav.deck[j] > NO_DECK && (j === i || w.nav.deckStep(i, j)) : j === i || w.nav.pass(j, u.pl) && !w.nav.solid[j]);

export function reihen(w) {
  if (!R.an) return; const S = w.nav.S, N = w.N, G = new Map(), F = feinde(w);
  for (const u of w.units) {
    const Q = u.path; if (!Q || !u.mil || u.hp <= 0 || u.rm || u.crew || u.tg || u.cl || (u.lk && u.lift) || (u.o || u.vo)?.k !== 'move' || UNITS[u.u].engine || !gefuehrt(w, u)) continue;
    let k = u.pi, f = hyp(u.tx - u.ox, u.tz - u.oz), a = Q[k] % S; const e = min(Q.length - 1, u.pi + (u.up ? R.oben : R.weit)); if ((Q[k] >= S) !== !!u.up) continue;
    while (k < e && (Q[k] >= S) === (Q[k + 1] >= S)) { k++; const b = Q[k] % S; f += hyp(b % N - a % N, floor(b / N) - floor(a / N)); a = b; } if (k >= e) continue; if (k === u.pi) f = hyp(a % N + 0.5 - u.ox, floor(a / N) + 0.5 - u.oz); // bis zur Mitte der Kachel, wie in stau: Sonst hält jede Seite einen anderen für den Ersten, und beide warten
    if (bedraengt(w, u, F)) continue;
    const s = Q[k] + '>' + Q[k + 1]; let L = G.get(s); if (!L) G.set(s, L = [Q[k], Q[k + 1], []]); L[2].push([f, u]);
  }
  for (const [a, n, L] of G.values()) if (L.length > 1) { L.sort((p, q) => p[0] - q[0] || p[1].id - q[1].id); for (let k = 0; k < L.length; k++) { vor(w, L, k, a, n); if (k) stelle(w, L, k); } }
}
// Wer einen Feind auf gleicher Höhe dicht bei sich hat, steht nicht an: Er führt einen Marsch aus und schlägt nicht zurück. In der Reihe gehalten, ließ er sich von zwei Mann auf der Mauer erschlagen, und nach ihm der Nächste. Er drängt weiter wie ohne die Reihe
const feinde = w => { const F = []; if (R.feind) for (const q of w.units) if (q.mil && q.hp > 0 && !q.rm && !q.crew && !UNITS[q.u].engine) F.push(q); return F; };
const bedraengt = (w, u, F) => { for (const q of F) { const a = q.x - u.x, b = q.z - u.z; if (a * a + b * b < R.feind * R.feind && !!q.up === !!u.up && w.foe(u.pl, q.pl)) return true; } return false; };
// Der Vordermann ist weit genug weg, aber er steht: Nach enge.js wartet er bis zu fünfzehn Sekunden auf jeden Kameraden, der dort herumsteht oder quer kommt, und mit ihm die ganze Reihe. Er geht an ihm vorbei. Am Antritt nur, wenn Leiter und Austritt frei sind
function vor(w, L, k, a, n) {
  const u = L[k][1]; if (u.x !== u.ox || u.z !== u.oz || u.bt > w.t) return; if (u.path[u.pi] !== a && hyp(u.tx - u.x, u.tz - u.z) < 0.05) { u.pi++; seg(w, u); } // auf dem Wegpunkt steht er schon, fluss.js lässt ihn dort aber keinen Schritt tun
  const S = w.nav.S, N = w.N, dx = u.tx - u.x, dz = u.tz - u.z, l = hyp(dx, dz); if (l < 0.02 || l > 2.5) return;
  const vMax = min(l, UNITS[u.u].spd / 10 * R.vorbei); let v = 0, x = u.x, z = u.z, j = w.idx(u.x, u.z), cur = j;
  for (const f of [1, 0.5, 0.25]) { const s = vMax * f, tx = u.x + dx / l * s, tz = u.z + dz / l * s, tj = w.idx(tx, tz); if (geht(w, u, cur, tj) && naechster(L, k, tx, tz) >= R.leib) { v = s; x = tx; z = tz; j = tj; break; } }
  if (!v) return;
  if (u.path[u.pi] === a) {
    const i = n % S; for (const q of w.near(i % N + 0.5, floor(i / N) + 0.5, 0.4)) if (q !== u && q.mil && q.hp > 0 && !q.path && !!q.up === n >= S) return;
    for (const q of w.near(u.tx, u.tz, 1.6)) if (q !== u && q.lk && q.lift && q.path && q.hp > 0 && q.path[q.pi] === a) return; // einer kommt entgegen. Ist nur der Vordermann noch darauf, tritt er schon heran und folgt ihm ohne Lücke
  }
  for (const q of w.near(x, z, 0.6)) if (q.mil && q.hp > 0 && !!q.up === !!u.up && w.foe(u.pl, q.pl)) return; // durch einen Feind geht niemand
  u.x = x; u.z = z; u.y = hoehe(w, u, j, u.y); u.vt = w.t; setAnim(w, u, UNITS[u.u].mount ? 'ride' : 'walk');
}
const hoehe = (w, u, j, y) => (u.up ? (j === w.idx(u.ox, u.oz) ? y : w.nav.deck[j]) : w.hAt(u.x, u.z));
// Der kleinste Abstand zu denen, die vor ihm dran sind
function naechster(L, n, x, z) { let e = 81; for (let k = 0; k < n; k++) { const q = L[k][1], a = q.x - x, b = q.z - z, d = a * a + b * b; if (d < e) e = d; } return Math.sqrt(e); }
function stelle(w, L, n) {
  const u = L[n][1], neu = naechster(L, n, u.x, u.z); if (neu >= R.leib) return; const x = u.ox, z = u.oz, alt = naechster(L, n, x, z), i = w.idx(x, z), y = u.oy; if (hyp(u.x - x, u.z - z) > 0.7 || (u.up && !(w.nav.deck[i] > NO_DECK))) return;
  if (alt >= R.leib) { // Erst in diesem Takt zu nah herangetreten: Vorwärtsschritt bis an R.leib heran behalten statt zurückzuschnappen
    const fx = u.x - x, fz = u.z - z;
    for (const f of [0.75, 0.5, 0.25]) { const a = x + fx * f, b = z + fz * f, j = w.idx(a, b); if (geht(w, u, i, j) && naechster(L, n, a, b) >= R.leib) { u.x = a; u.z = b; u.y = hoehe(w, u, j, y); return; } }
  }
  let px = 0, pz = 0; if (alt < R.leib) for (let k = 0; k < n; k++) { const q = L[k][1], a = x - q.x, b = z - q.z, d = hyp(a, b); if (d >= R.leib) continue; if (d < 0.01) px += k % 2 ? 1 : -1; else { px += a / d * (R.leib - d); pz += b / d * (R.leib - d); } }
  const l = hyp(px, pz); let X = x, Z = z; if (l > 0.01) { const s = min(R.ruckt, l); for (const [c, q] of WEG) { const a = x + (px * c - pz * q) / l * s, b = z + (px * q + pz * c) / l * s; if (geht(w, u, i, w.idx(a, b)) && naechster(L, n, a, b) > alt) { X = a; Z = b; break; } } }
  u.x = X; u.z = Z; u.y = hoehe(w, u, w.idx(X, Z), y); if (X === x && Z === z) { u.run = 0; if (!u.bt && !u.lk) setAnim(w, u, 'idle'); }
}
