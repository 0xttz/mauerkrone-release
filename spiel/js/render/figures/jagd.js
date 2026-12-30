// Vom Sturz bis zum Zerwirktisch bleibt es dasselbe Tier. Die Flanke
// liegt in der Endhaltung von hirsch.js etwas links vom Modellursprung.
import { ANIM } from '../../data/kinds.js';
import { hash2 } from '../../core/rng.js';
import { wildBeimHeben } from '../../sim/gewerk.js';
import { tierwuchs } from './tier-eigen.js';
import { B } from './gelenke.js';
import { eul, mixR } from './rig.js';
import { greife, ort, drehung, setze } from './handziel.js';

const { min, max, sin, cos, atan2, PI } = Math;
const weich = f => { f = min(1, max(0, f)); return f * f * (3 - 2 * f); };
const mix = (x, y, f) => x + (y - x) * f;
const tragmass = 0.62, flanke = 0.16 * 0.76;
const kennung = t => t.sd ?? hash2(t.id, 3, 5);
const groesse = art => art === 'stag' ? 1.14 : 1;

// Beim Sturz den Nachlauf zu Ende führen. Sonst holt der Jäger das Tier
// dort ab, wo es im Spiel liegt, während es im Bild noch weiter weg liegt.
export function fallen(w, m, o, yaw, t) {
  const u = o.erlegt, d = flanke * o.scale * groesse(u.kind);
  const start = m.sturz ||= [m.x, m.z];
  const f = weich(t / 0.8), x = mix(start[0], u.x + d * cos(yaw), f), z = mix(start[1], u.z - d * sin(yaw), f);
  return [x, w.hAt(x, z), z];
}

const brett = [[0.03, 0.274], [0.045, 0.454]];
export function jagdgriff(w, u, m, o, T, wildbret) {
  if (m.an === 'heb' && o.trage === 'meat' && u.inb === u.job && !m.lager) {
    o.jagd = { id: o.id, u, brett: brett[+wildbret], zeit: T - m.anT };
    return;
  }
  if (o.carry !== 'venison' && o.trage !== 'venison') return;
  const holt = m.an === 'heb' && !u.inb, setzt = m.an === 'setz' && u.inb === u.job;
  o.jagd = { id: o.id, u, zeit: T - m.anT, holt, setzt, last: o.carry === 'venison' };
  const t = holt && wildBeimHeben(w, u);
  if (t) {
    const { x, z, yaw } = t, mass = tierwuchs(t.kind, kennung(t)) * groesse(t.kind), d = flanke * mass;
    o.jagd.wiese = { x, y: w.hAt(x + d * cos(yaw), z - d * sin(yaw)), z, yaw, mass };
  }
}

// Durch die Drehung beim Aufstehen gehen die Läufe nach vorne. Erst beim
// Heben wird das Tier allmählich auf die Größe der Traglast gebracht.
export function wildInHand(P, A, x, y, z, yaw, k) {
  if (A.brett) {
    const [X, Z] = A.brett, f = weich((3 - Math.abs(A.zeit - 3)) / 2.8);
    // Beim letzten Schritt vom Fellständer zum Tisch dreht der Körper
    // noch nach. Das Brett bleibt bis zum Griff auf seinem Platz.
    const u = A.u, a = u.yaw - yaw, dx = u.x - x, dz = u.z - z;
    const ziel = [
      (dx * cos(yaw) - dz * sin(yaw) + X * cos(a) + Z * sin(a)) / k - 0.062 * sin(a),
      (u.y - y + 0.502) / k + 0.051,
      (dx * sin(yaw) + dz * cos(yaw) - X * sin(a) + Z * cos(a)) / k - 0.062 * cos(a),
    ];
    for (const i of [-1, 1]) greife(P, i > 0, [ziel[0] + i * 0.105 * cos(a), ziel[1], ziel[2] - i * 0.105 * sin(a)], f);
    setze(P, B.HND, mixR(drehung(P, B.HND), eul([0, a, 0]), f), ort(P, B.HND).map((v, i) => mix(v, ziel[i], f)));
    return;
  }
  const q = A.wiese, t = A.zeit;
  const an = q ? 1 - weich((t - 5) / 4.5) : 0;
  const ab = A.setzt ? weich(t / 4.8) * (1 - weich((t - 5.3) / 4.5)) : 0;
  const c = cos(yaw), s = sin(yaw), hand = ort(P, B.HND);
  let X = x + k * (hand[0] * c + (hand[2] + 0.035) * s), Y = y + k * (hand[1] - 0.022);
  let Z = z + k * ((hand[2] + 0.035) * c - hand[0] * s), a = yaw - PI / 2, mass = tragmass * k;
  if (an) {
    X = mix(X, q.x, an); Y = mix(Y, q.y, an); Z = mix(Z, q.z, an);
    a += atan2(sin(q.yaw - a), cos(q.yaw - a)) * an;
    mass = mix(mass, q.mass, an);
  } else if (ab) {
    const u = A.u;
    X = mix(X, u.x + 0.334 * sin(u.yaw), ab); Y = mix(Y, u.y + 0.502, ab); Z = mix(Z, u.z + 0.334 * cos(u.yaw), ab);
  }
  const f = an ? weich((t - 1.2) / 3.8) * an : ab;
  if (f) for (const i of [-1, 1]) {
    const tx = ((X - x) * c - (Z - z) * s) / k, tz = ((X - x) * s + (Z - z) * c) / k;
    greife(P, i > 0, [tx + 0.097 * i, (Y - y + mass * 0.065) / k, tz - 0.024], f);
  }
  A.ort = [X, Y, Z, a, mass];
}

// Nur in älteren Spielständen fehlt nach der Entnahme die Tierart.
export function zeigeWild(V, u, x, y, z, a, mass, vis) {
  const t = u.jagdwild, art = t?.kind || 'deer', k = groesse(art), seed = t ? kennung(t) : 0.37;
  const r = V.main[art], row = r.k.A[ANIM.dead].row;
  const d = flanke * mass;
  V.put(V.netz(r, null, seed), x + d * cos(a), y, z - d * sin(a), a, row, row, 0,
    mass / k, [1, 1, 1], V.farbe(art, r, null, seed), vis, 0, 0);
}

export function amTisch(Z, u, y, z, vis) {
  (Z.view.ruhe ||= []).push([0, 'wild', ...Z.welt(0, y, z), Z.a - PI / 2, 0, u, tragmass * (Z.mass || 1), vis]);
}

// Der Griff in hebFT liegt bei [0, 0.47, 0.27]. Das Fleischbrett liegt
// 0.051 darunter und 0.062 weiter vorn. Die Tischhöhe bleibt unabhängig
// von der Größe des Jägers fest.
export function fleischbrett(Z, y, nr) {
  const [x, z] = brett[nr], k = Z.mass || 1;
  const p = Z.welt(x, y - (0.47 - 0.051) * k, z - (0.27 + 0.062) * k);
  (Z.view.ruhe ||= []).push([0, 'meat', ...p, Z.a, 0.4, 'hunter', k, 1]);
}
