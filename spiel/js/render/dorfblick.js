// Dynamische Blicke im Dorfleben: reine Darstellung ohne Simulation oder w.rng.
// Zivilisten schauen zu Grußpartnern, Gesprächspartnern, vorbeiziehenden Reizen, Kindern/Hunden,
// zur Kirche nach dem Glockenläuten, in den Regen oder kurz zu entgegenkommenden Nachbarn.
import { hash2 } from '../core/rng.js';
import { RUNDE } from '../data/musse.js';
import * as runde from '../sim/runde.js';
import { alter } from '../sim/person.js';
import { SITZT } from '../sim/gasse.js';

const { sin, cos, max, min, floor, hypot } = Math;
const WEIT = 42;
const WEIT2 = WEIT * WEIT;
const _tier = { x: 0, y: 0, z: 0, art: '', was: '' };

const istSichtbar = (q) => q && q.hp > 0 && !q.rm && !q.inside && !q.under;

function vorDemBlick(u, yaw, tx, tz, minDot = -0.15) {
  const dx = tx - u.x, dz = tz - u.z;
  const d = hypot(dx, dz);
  if (d < 0.25) return -1;
  const dot = (dx * sin(yaw) + dz * cos(yaw)) / d;
  return dot >= minDot ? d : -1;
}

function setzeZiel(g, x, y, z) {
  g.x = x;
  g.y = y;
  g.z = z;
  g.maxYaw = 0.54;
  g.chest = 0.28;
  g.nick = 0;
  return true;
}

function einheitsOrt(stage, w, id, out) {
  const pm = stage.mem?.get(id);
  if (pm && pm.sicht > 0) {
    out.x = pm.x;
    out.y = pm.y + 1.32;
    out.z = pm.z;
    return true;
  }
  const u = w.unit(id);
  if (!istSichtbar(u)) return false;
  out.x = u.x;
  out.y = (u.y ?? w.hAt(u.x, u.z)) + 1.32;
  out.z = u.z;
  return true;
}

// Reizsuche alle 4 Takte in m.gb zwischengespeichert.
function sucheReiz(stage, w, u, m, T) {
  const g = m.gb || (m.gb = { x: 0, y: 0, z: 0, maxYaw: 0.54, chest: 0.28, nick: 0, aktiv: false });
  g.aktiv = false;
  const p = w.pl[u.pl];
  if (!p) return g;
  const yaw = m.yaw ?? u.yaw;

  // 2. Gesprächs-/Sozialpartner (defensiver Namespace-Import während paralleler Arbeit)
  const sp = runde.blickPartner?.(w, u);
  if (sp) {
    if (typeof sp === 'object' && sp.x !== undefined && sp.z !== undefined) {
      g.aktiv = setzeZiel(g, sp.x, sp.y !== undefined ? sp.y : (w.hAt(sp.x, sp.z) + 1.32), sp.z);
      return g;
    }
    const id = typeof sp === 'number' ? sp : sp.id;
    if (id !== undefined && id !== u.id && einheitsOrt(stage, w, id, g)) {
      g.maxYaw = 0.54; g.chest = 0.28; g.nick = 0; g.aktiv = true;
      return g;
    }
  }

  // 3. Auffällige lebendige Reize im vorderen Sichtfeld (<= 5.5 Kacheln)
  const sitzt = SITZT.has(m.an) || m.an === 'sit' || m.an === 'sitzwarm';
  const rTier = sitzt && (u.fem || alter(w, u) >= 50) ? 7.0 : 4.5;
  let bestScore = -1, bx = 0, by = 0, bz = 0;

  const pruef = (tx, ty, tz, score, minDot = -0.1) => {
    const d = vorDemBlick(u, yaw, tx, tz, minDot);
    if (d < 0) return;
    const s = score - d * 0.22;
    if (s > bestScore) { bestScore = s; bx = tx; by = ty; bz = tz; }
  };

  // Nahe Einheiten: Burgherr, Soldaten/Reiter in Bewegung, Ochsenkarren, Gaukler/Spielleute, Schmied, Dieb, Passanten
  const nahe = w.near(u.x, u.z, 5.5);
  const block = floor(w.t / 40);
  for (let i = 0; i < nahe.length; i++) {
    const q = nahe[i];
    if (q === u || !istSichtbar(q) || q.up) continue;
    const qy = q.y ?? w.hAt(q.x, q.z);
    if (q.id === p.lordId) {
      pruef(q.x, qy + 1.48, q.z, 5.2, -0.2);
    } else if (q.crim) {
      pruef(q.x, qy + 1.32, q.z, 5.0, -0.15);
    } else if (q.kind === 'oxcart') {
      pruef(q.x, qy + 1.25, q.z, 4.3, -0.1);
    } else if (q.mil && (q.x !== q.ox || q.z !== q.oz)) {
      const reiter = q.kind === 'knight' || q.kind === 'lightcav';
      pruef(q.x, qy + (reiter ? 1.55 : 1.38), q.z, reiter ? 4.8 : 4.2, -0.1);
    } else if (q.u === 'civ') {
      const qm = stage.mem?.get(q.id);
      if (qm?.an === 'juggle') {
        pruef(q.x, qy + 2.25, q.z, 5.1, -0.25);
      } else if (qm?.an === 'lute') {
        pruef(q.x, qy + 1.38, q.z, 4.6, -0.2);
      } else if (q.kind === 'smith' && qm?.an === 'hammer') {
        pruef(q.x, qy + 1.25, q.z, 4.0, -0.15);
      } else if (bestScore < 1.5) {
        const d = vorDemBlick(u, yaw, q.x, q.z, 0.25);
        if (d > 0.35 && d <= 3.2 && hash2(min(u.id, q.id), max(u.id, q.id), block) < 0.34) {
          pruef(q.x, qy + 1.32, q.z, 1.8, 0.25);
        }
      }
    }
  }

  // Spielende Kinder und Hunde aus Getier
  const tier = stage.getier?.nahe?.(u.x, u.z, rTier, _tier);
  if (tier) {
    const ty = tier.y + (tier.art === 'child' ? 0.65 : 0.38);
    pruef(tier.x, ty, tier.z, sitzt ? 4.5 : 3.9, sitzt ? -0.35 : -0.1);
  }

  // Brennendes Gebäude im Sichtfeld (<= 14 Kacheln)
  if (w.blds && bestScore < 4.9) {
    for (let i = 0; i < w.blds.length; i++) {
      const b = w.blds[i];
      if (b.burn > 0 && hypot(b.cx - u.x, b.cz - u.z) <= 14) {
        const d = vorDemBlick(u, yaw, b.cx, b.cz, -0.25);
        if (d > 0) {
          const s = 5.4 - d * 0.08;
          if (s > bestScore) { bestScore = s; bx = b.cx; by = w.hAt(b.cx, b.cz) + 2.6; bz = b.cz; }
        }
      }
    }
  }

  if (bestScore > 0) {
    g.aktiv = setzeZiel(g, bx, by, bz);
    return g;
  }

  // 4. Kirchenglocke kurz nach Läuten
  const seitGlocke = w.t - (p.musse?.kv ?? -999);
  if (seitGlocke >= 0 && seitGlocke < 35 && w.blds && hash2(u.id, floor(p.musse.kv / 10), 19) < 0.65) {
    let bestB = null, bd = 26;
    for (let i = 0; i < w.blds.length; i++) {
      const b = w.blds[i];
      if (b.pl !== p.id || b.prog < 1 || (b.t !== 'church' && b.t !== 'chapel')) continue;
      const d = hypot(b.cx - u.x, b.cz - u.z);
      if (d < bd) { bd = d; bestB = b; }
    }
    if (bestB) {
      g.aktiv = setzeZiel(g, bestB.cx, w.hAt(bestB.cx, bestB.cz) + (bestB.t === 'church' ? 5.2 : 3.6), bestB.cz);
      return g;
    }
  }

  // 4b. Starker Regen: kurzer Blick leicht hoch oder runter
  const wx = w.flags.wx;
  if (wx && (wx.k === 'rain' || wx.k === 'storm') && (wx.a || 0) > 0.35) {
    const slot = floor(T / 45 + hash2(u.id, 3, 29) * 10);
    if (hash2(u.id, slot, 37) < 0.28) {
      const hoch = hash2(u.id, slot, 41) < 0.45;
      g.aktiv = setzeZiel(g, u.x + sin(yaw) * 2.4, m.y + (hoch ? 2.9 : 0.45), u.z + cos(yaw) * 2.4);
      return g;
    }
  }

  return g;
}

export function dorfblick(stage, w, u, m, o, T) {
  o.gaze = null;
  o.nick = 0;
  if (!w || !u || !m || u.u !== 'civ' || u.kind === 'oxcart' || u.inside || u.up || u.hp <= 0) return;

  const cam = stage.camera?.position;
  if (cam) {
    const dx = m.x - cam.x, dy = m.y - cam.y, dz = m.z - cam.z;
    if (dx * dx + dy * dy + dz * dz > WEIT2) return;
  } else if ((stage.rig?.dist || 0) > WEIT) return;

  // 1. Grußpartner (live, damit Nicken weich durchläuft)
  if ((o.gruss === 3 || o.gruss === 4) && u.gz) {
    const g = m.gb || (m.gb = { x: 0, y: 0, z: 0, maxYaw: 0.54, chest: 0.28, nick: 0, aktiv: false });
    if (einheitsOrt(stage, w, u.gz[1], g)) {
      const nick = o.gruss === 4 ? max(0, min(1, (T - u.gz[0]) / RUNDE.winkt)) : 0;
      g.maxYaw = 0.54;
      g.chest = 0.28;
      g.nick = nick;
      g.aktiv = true;
      o.gaze = g;
      o.nick = nick;
      return;
    }
  }

  // Alle 4 Takte neu suchen
  if (m.gbT === undefined || T < m.gbT || T - m.gbT >= 4) {
    m.gbT = floor(T);
    sucheReiz(stage, w, u, m, T);
  }
  if (m.gb?.aktiv) {
    m.gb.nick = 0;
    o.gaze = m.gb;
  }
}
