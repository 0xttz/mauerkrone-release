// Aufprall im Glied. an bleibt bis zum Ende des ersten Stoßes gesetzt,
// vt ist die letzte Tat, vf die Frist, bis zu der das Pferd vom Platz
// gelöst ist. Der kurze Weg nach dem Hieb gibt keinen neuen Anlauf.
import { SCHLACHT as T } from '../data/schlacht.js';
import { RITT } from '../data/reiterstoss.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { hyp } from './unit.js';
import { setAnim } from './move.js';
import { braced } from './drill.js';
import { hangGrad } from '../data/field-maps.js';

const { sin, cos, abs, min, max, round, sqrt } = Math;
const R = T.KOERPER.reiter, F = T.KOERPER.fuss;
const boden = u => u.mil && !u.up && !u.lk && !u.cl && !u.under && !u.inside && !u.crew && !u.rm;
const imSchlamm = (w, a) => { if (UNITS[a.u]?.lightMount) return false; const ter = w.map.ter[w.idx(a.x, a.z)]; return ter === TER.SHALLOW || ter === TER.MARSH; };
const vor = (w, A) => A.bef === 'sturm' && !A.disengage && (A.ph === 'anlauf' || A.ph === 'gedraenge' && w.t - A.pt < T.ANLAUF.frisch);

// true = Stoß vormerken. Außerhalb des Anritts gegen Fußvolk im Glied
// bleibt der gewöhnliche Rückstoß erhalten. Nur die kurze Freigabe vom
// Platz gehört zum Anritt (die Wache verlängert ihre beim Hieb um 25 Takte).
export function anritt(w, A, a, t) {
  if (A.bef !== 'sturm' || a.o || !t.vb || UNITS[t.u]?.mount) return true;
  if (!vor(w, A) || a.run <= RITT.galopp || a.vf > w.t || !boden(a) || !boden(t) || braced(t) || imSchlamm(w, a)) return false;
  if (cos(a.yaw - A.yaw) < RITT.gerade) return false;
  a.vf = w.t + RITT.dauer;
  return true;
}
export const imStoss = (w, a) => a.vf >= w.t && a.vf - a.vt <= RITT.dauer && a.vf > a.vt;

// Erst wenn der vorgemerkte Hieb tatsächlich trifft. Spieße können sich
// während des Ausholens noch zudrehen, der Reiter kann abgerufen werden.
export function aufprall(w, A, a, V, t, seite, spitzen) {
  if (!vor(w, A) || !V || a.o || !boden(a) || !boden(t) || V.g === 'reiter' || imSchlamm(w, a)) return false;
  if ((!seite && spitzen(V)) || braced(t) || !frei(w, a, t.x, t.z)) return false;
  const gerade = cos(a.yaw - A.yaw);
  if (gerade < RITT.gerade || (t.x - a.x) * sin(A.yaw) + (t.z - a.z) * cos(A.yaw) <= 0) return false;
  const offen = V.g === 'schuetzen' || !V.dicht || V.zh < T.FRONT.ab;
  const gebunden = V.ph === 'gedraenge' && V.geg && V.geg !== A.id && w.t - V.kt < T.KONTAKT;
  const anteil = seite ? (gebunden || offen ? 1 : RITT.flankiert) : (offen ? RITT.offen : RITT.geordnet);
  // Die hinteren Glieder sind eventuell schon mehrere Takte im Schritt.
  const da = UNITS[a.u];
  const grad = !a.up && !t.up ? hangGrad(w, a.x, a.z, t.x - a.x, t.z - a.z) : 0;
  const hangMal = da?.mount && !da.lightMount && grad > T.HOEHE.anrittBergaufAb ? T.HOEHE.anrittBergaufMal : 1;
  const nach = A.ph === 'gedraenge' ? max(0, a.vt - A.pt) : 0;
  a.vt = w.t;
  a.vf = w.t + round(max(0, RITT.dauer - nach) * gerade * anteil * hangMal);
  return a.vf > w.t;
}

function frei(w, u, x, z) {
  if (!w.inside(x, z, 1)) return false;
  const i = w.idx(u.x, u.z), j = w.idx(x, z);
  return !w.nav.solid[i] && (i === j || w.nav.clear(i, j, u.pl, Infinity));
}

function schritt(w, u, x, z) {
  u.x = x; u.z = z; u.y = w.hAt(x, z);
}

// Schnitt des Anritts mit dem Körperkreis. Auch zwischen den Endpunkten
// darf kein Pferd an einem Mann vorbei durch den Kreis schlüpfen.
function spielraum(a, u, s, c) {
  const dx = u.x - a.x, dz = u.z - a.z, v = dx * s + dz * c, q = dx * c - dz * s;
  return v <= 0 || abs(q) >= R ? Infinity : max(0, v - sqrt(R * R - q * q));
}

// Nur der unmittelbare Nachbar weicht, wenn er Platz hat. Keine Kette
// durch die nächsten Glieder. Zuerst zur freien Seite, sonst zurück.
function ausweichen(w, a, t, nah, s, c, weg) {
  const seite = (t.x - a.x) * c - (t.z - a.z) * s;
  const q = seite < 0 ? -RITT.quer : RITT.quer;
  for (const quer of [q, 0, -q]) {
    const vor = sqrt(1 - quer * quer);
    const x = t.x + (vor * s + quer * c) * weg, z = t.z + (vor * c - quer * s) * weg;
    if (!frei(w, t, x, z) || hyp(x - t.ox, z - t.oz) > T.ANLAUF.stoss) continue;
    if (nah.some(u => u !== a && u !== t && (u.x - x) ** 2 + (u.z - z) ** 2 < (UNITS[u.u]?.mount ? R : F) ** 2)) continue;
    schritt(w, t, x, z);
    return true;
  }
  return false;
}

function tritt(w, a, tempo, weichtAus) {
  const rest = a.vf - w.t;
  if (a.bt) {
    // Noch im Hieb nur bis an den Gegner, keine Wirkung vor dem Treffer.
    const t = w.unit(a.bi);
    if (!t || t.hp <= 0 || !boden(t)) return true;
    tempo = min(tempo, max(0, hyp(t.x - a.x, t.z - a.z) - R) / (a.bt - w.t + 1));
  } else {
    if (rest <= 0 || a.cd <= 0 || !(a.vt === w.t || a.run && a.vt === w.t - 1)) return false;
    tempo *= RITT.rest * rest / RITT.dauer;
  }
  const s = sin(a.yaw), c = cos(a.yaw);
  // Die Gitterzellen stammen vom Taktanfang. Etwas weiter suchen,
  // damit auch die schon bewegten Nachbarn und ihr Ausweichraum zählen.
  const nah = w.near(a.x, a.z, 2 * R + 2 * T.ANLAUF.stoss + F).filter(u => u !== a && boden(u));
  let weg = tempo, stau = null;
  for (const u of nah) {
    const platz = spielraum(a, u, s, c);
    if (platz < weg) { weg = platz; stau = u; }
  }
  // Ein Körperkontakt kostet zusätzlich Schwung. Bleibt die Lücke zu, steht das Pferd.
  if (stau && !a.bt && rest > RITT.verlust && weichtAus(w, a, stau) && !braced(stau) && frei(w, a, stau.x, stau.z)) {
    const schub = min(T.ANLAUF.stossRitt / 3, tempo - weg);
    if (ausweichen(w, a, stau, nah, s, c, schub)) {
      weg = tempo;
      for (const u of nah) weg = min(weg, spielraum(a, u, s, c));
      a.vf -= RITT.verlust;
    }
  }
  const x = a.x + s * weg, z = a.z + c * weg;
  if (weg < 0.01 || !frei(w, a, x, z)) return !!a.bt;
  schritt(w, a, x, z);
  if (!a.bt) {
    a.vt = w.t; a.run += weg;
    setAnim(w, a, 'charge');
  }
  return true;
}

export function nachreiten(w, A, a, i, tempo, weichtAus) {
  if (vor(w, A) && tritt(w, a, tempo * T.ANLAUF.tempo / 10, weichtAus)) return true;
  A.an.splice(i, 1);
  if (a.anim === 'charge') setAnim(w, a, 'guard');
  a.vf = a.run = 0;
  return false;
}
