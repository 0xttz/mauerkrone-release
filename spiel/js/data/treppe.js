// Daten und reine Geometrie der inneren Wendeltreppen in Tuermen und Torhaeusern.
// Gilt fuer Simulation und Darstellung ohne Abhaengigkeit zu DOM, three.js oder js/sim.
import { plattform } from './turmformen.js';

const { sin, cos, atan2, hypot, max, min, PI } = Math;

export const TREPPEN_BAU = {
  turret:  { r: 0.84, walkR: 0.52, turns: 1.0,  pier: 0 },
  towerSq: { r: 1.12, walkR: 0.72, turns: 1.25, pier: 0 },
  towerRd: { r: 1.12, walkR: 0.72, turns: 1.25, pier: 0 },
  towerGr: { r: 1.44, walkR: 0.94, turns: 1.5,  pier: 0 },
  gate1:   { r: 0.46, walkR: 0.30, turns: 1.0,  pier: 0.92, pierR: 0.95 },
  gate2:   { r: 0.76, walkR: 0.50, turns: 1.25, pier: 1.62, pierR: 1.35 },
};

export const TREPPEN_KAMPF = {
  hoehenBonusAtk: 1.25, // Hoeherer Kaempfer auf der Treppe teilt mehr aus
  hoehenBonusDef: 0.78, // Hoeherer Kaempfer steckt gegen unteren Gegner weniger ein
  tempo: 0.58,          // Steigtempo bezogen auf Grundgeschwindigkeit
  abstand: 0.16,        // Mindestabstand zweier Leute im Gänsemarsch (normiert 0..1)
  kampfAbstand: 0.24,   // Reichweite fuer 1-gegen-1 auf den Stufen (normiert 0..1)
  zoomNah: 38,          // Kameraabstand, ab dem sich der Schacht beim Heranzoomen oeffnet
};

export const hatWendeltreppe = b => !!(b && TREPPEN_BAU[b.t]);

// Normierte Treppenhoehe (0..1) fuer einen Uebergang zwischen Wehrgang und Turmplattform
export function treppenHoeheP(b, y) {
  const top = plattform(b) || 4;
  return max(0.08, min(0.92, (y - b.y) / top));
}

const rot2 = (x, z, r) => (r === 1 ? [z, -x] : r === 2 ? [-x, -z] : r === 3 ? [-z, x] : [x, z]);
const unrot2 = (x, z, r) => rot2(x, z, (4 - r) & 3);

// Welche Seite (links -1 / rechts +1) eines Doppelturm-Torhauses liegt der Weltkoordinate (wx, wz) am naechsten?
export function treppenSeite(b, wx, wz) {
  const s = b && TREPPEN_BAU[b.t];
  if (!s?.pier) return 0;
  const [lx] = unrot2(wx - b.cx, wz - b.cz, (b.rot || 0) & 3);
  return lx < 0 ? -1 : 1;
}

// Achse, Schachtradius, Gesamthoehe und Antrittswinkel der Wendeltreppe in Bau-Koordinaten
export function treppenAchse(b, sideHint = 0) {
  const s = TREPPEN_BAU[b.t];
  const rot = (b.rot || 0) & 3;
  const top = plattform(b) || 4;
  let dlx = 0, dlz = s.pier ? -2 : 2;
  if (b.dx !== undefined && b.dx >= 0 && b.dz !== undefined && b.dz >= 0) {
    [dlx, dlz] = unrot2(b.dx + 0.5 - b.cx, b.dz + 0.5 - b.cz, rot);
  }
  const side = s.pier ? (sideHint ? (sideHint < 0 ? -1 : 1) : (dlx < -0.1 ? -1 : 1)) : 0;
  const ox = side * s.pier, oz = 0;
  const a0 = atan2(dlx - ox, dlz - oz);
  return { ox, oz, r: s.r, walkR: s.walkR, turns: s.turns, top, a0, pierR: s.pierR || 0, side };
}

// Weltlage (x, y, z, yaw) auf der Wendeltreppe beim Fortschritt p (0 = Schwelle, 1 = Platte)
export function treppenLage(b, p, dir = 1, sideHint = 0) {
  const f = max(0, min(1, p));
  const ax = treppenAchse(b, sideHint);
  const rot = (b.rot || 0) & 3;
  const localA = ax.a0 - f * ax.turns * PI * 2; // im Uhrzeigersinn aufwaerts (rechtsdrehend)
  const lx = ax.ox + sin(localA) * ax.walkR;
  const lz = ax.oz + cos(localA) * ax.walkR;
  const [wx, wz] = rot2(lx, lz, rot);
  const d = dir >= 0 ? 1 : -1;
  const [tx, tz] = rot2(-cos(localA) * d, sin(localA) * d, rot);
  return {
    x: b.cx + wx,
    y: b.y + f * ax.top,
    z: b.cz + wz,
    yaw: atan2(tx, tz),
    ...ax,
  };
}
