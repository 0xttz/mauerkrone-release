// Zwei Tanzende auf demselben Festplatz. Der Gast verlässt seine Stelle,
// der Zuschauer bleibt am Rand des Halbkreises. Alles nach der Festpause
// (insbesondere die Rückkehr an den Arbeitsplatz) bleibt in der Liste stehen.
import { REIGEN as R } from '../data/fest.js';
import { BLD } from '../data/buildings.js';
import { hyp } from './unit.js';

const DAUER = R.gruss + R.schritte + R.schluss;
const akt = (a, t, yaw) => ['do', a, t, yaw, null, null, 'reigen'];
const dazu = o => o?.[6] === 'reigen';
const zuschauer = u => u?.q?.[0]?.[0] === 'do' && ['talk', 'idle', 'cheer', 'klatschen'].includes(u.q[0][1]);
const bereit = (w, u) => u && !u.rm && u.hp > 0 && !u.leave && !u.inside && !u.sick && !u.crim &&
  !u.carry && !u.siteJob && !(u.scare > w.t) && !(u.wait > w.t);
const frei = (w, x, z) => {
  const i = w.idx(x, z);
  return w.inside(x, z, 3) && !w.nav.solid[i] && !w.wk[i] && !w.moat[i] && w.treeAt[i] < 0 &&
    (!w.occ[i] || BLD[w.bld(w.occ[i])?.t]?.walk === 'open');
};

// Nur über freien Platz zwischen Musikanten und Halbkreis. Keine Abkürzung
// durch Bühne, Baum, Marktstand oder den zweiten Spieler.
export function freieSpur(w, m, b, x, z) {
  const n = Math.ceil(hyp(x - m.x, z - m.z) * 5);
  for (let i = 1; i <= n; i++) {
    const X = m.x + (x - m.x) * i / n, Z = m.z + (z - m.z) * i / n;
    if (!frei(w, X, Z) || Math.abs(w.hAt(X, Z) - m.y) > 0.19) return false;
    if (w.near(X, Z, 0.47).some(u => u !== m && u !== b && !u.inside && !u.rm && u.hp > 0)) return false;
  }
  return true;
}

function einladen(w, A) {
  const publikum = Object.values(A.W).map(id => w.unit(id)).filter(b => bereit(w, b) && b.pause === 'fest' &&
    b.pauseT > w.t && zuschauer(b) && !b.path && hyp(b.x - A.x, b.z - A.z) < 4.5);
  if (!publikum.length) return;
  const musiker = A.G.map(id => w.unit(id)).filter(m => bereit(w, m) && m.kind === 'minstrel' &&
    m.zi && !m.path && m.q[0]?.[0] === 'do' && m.q[0][1] === 'lute' && w.t - m.at >= 24);
  let wert = Infinity, plan;
  for (const m of musiker) for (const b of publikum) {
    const d = hyp(b.x - m.x, b.z - m.z);
    const kosten = d + (m.id === A.zuletzt?.[0] ? 4 : 0) + (b.id === A.zuletzt?.[1] ? 6 : 0);
    if (d < R.abstand || d > 3.4 || kosten >= wert) continue;
    const a = Math.atan2(b.x - m.x, b.z - m.z);
    const x = b.x - R.abstand * Math.sin(a), z = b.z - R.abstand * Math.cos(a);
    if (!freieSpur(w, m, b, x, z)) continue;
    wert = kosten;
    plan = { gast: m.id, ort: b.id, x, z, a, ab: w.t, start: 0 };
  }
  if (!plan) return;
  const { gast, ort, x, z, a } = A.paar = plan;
  const m = w.unit(gast), b = w.unit(ort);
  m.q = [akt('idle', 6, a), ['in', x, z, a, null, null, 'reigen']];
  b.q.unshift(akt('idle', 40, a + Math.PI));
  b.pauseT = Math.max(b.pauseT, w.t + 40 + DAUER);
}

function tanz(w, A, m, b, q) {
  q.start = w.t;
  const a = q.a, r = a + Math.PI;
  m.q = [akt('einladen', R.gruss, a), akt('reigen', R.schritte, a), akt('verneigen', R.schluss, a)];
  b.q.splice(0, 1, akt('idle', R.gruss - 16, r), akt('verneigen', 16, r), akt('reigen', R.schritte, r), akt('verneigen', R.schluss, r));
  A.zuletzt = [m.id, b.id];
  // Ein paar Nachbarn halten den Takt. Wer sitzt oder einen Krug hat, bleibt dabei.
  q.applaus = [];
  for (const id of Object.values(A.W)) {
    const u = w.unit(id);
    if (u === b || !bereit(w, u) || u.pause !== 'fest' || !zuschauer(u) || u.pauseT < w.t + DAUER) continue;
    const yaw = Math.atan2(q.x - u.x, q.z - u.z);
    u.q.unshift(akt('idle', R.gruss, yaw), akt('klatschen', R.schritte + 12, yaw));
    q.applaus.push(id);
    if (q.applaus.length === 3) break;
  }
}

export function abtanzen(w, A) {
  if (!A.paar) return;
  for (const id of [A.paar.gast, A.paar.ort, ...(A.paar.applaus || [])]) {
    const u = w.unit(id);
    if (u?.q) u.q = u.q.filter(o => !dazu(o));
  }
  A.paar = null; A.weiter = w.t + R.pause;
}

// Nach beiden Personenreihen aufrufen, damit beide am nächsten Takt beginnen.
// Der gespeicherte Plan enthält nur Nummern, Orte und Zeiten.
export function reigen(w, A) {
  if (!A.da || (A.id !== 'minstrels' && A.id !== 'spielmann')) return;
  const q = A.paar;
  if (!q) {
    if (w.t % 10 === 9 && w.t >= (A.weiter || A.da + R.auftakt) && A.bis - w.t > 40 + DAUER) einladen(w, A);
    return;
  }
  const m = w.unit(q.gast), b = w.unit(q.ort);
  if (q.start && w.t >= q.start + DAUER || !bereit(w, m) || !bereit(w, b) ||
      b.pause !== 'fest' || !dazu(b.q[0]) || !frei(w, q.x, q.z) || !frei(w, b.x, b.z) ||
      Math.abs(hyp(q.x - b.x, q.z - b.z) - R.abstand) > 0.12) return abtanzen(w, A);
  if (q.start) {
    if (!dazu(m.q[0]) || hyp(q.x - m.x, q.z - m.z) > 0.12) abtanzen(w, A);
    return;
  }
  if (m.q.length && !dazu(m.q[0]) || w.t - q.ab >= 39 || !freieSpur(w, m, b, q.x, q.z)) return abtanzen(w, A);
  if (!m.q.length && hyp(m.x - q.x, m.z - q.z) < 0.07) tanz(w, A, m, b, q);
}
