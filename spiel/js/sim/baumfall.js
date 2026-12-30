// Gefällte Bäume, solange sie noch fallen oder liegen: w.gefaellt = [[Baum, Takt, Richtung], …]. Nur, was der Holzfäller fällt: Auf Bauplätzen verschwinden Bäume gleich. Steht im Spielstand und darf dort fehlen.
// Die Rechnung hält damit den Platz frei, js/render/flora.js zeichnet daraus den Fall und setzt ihn nach dem Laden genau dort fort. Dauer und Maße in HOLZ (js/data/gewerke-dienste.js)
import { HOLZ } from '../data/gewerke-dienste.js';
import { KRONE } from '../data/terrain.js';

export const LIEGT = HOLZ.faellt + HOLZ.liegt; // so viele Takte nach dem letzten Schlag ist er weg
export const liegende = w => (w.gefaellt || []).filter(q => w.t - q[1] < LIEGT);
// ab: Takt des letzten Schlags. Schon beim ersten meldet er den Baum an, damit sich dort keiner mehr hinstellt
export function merke(w, t, dir, ab = w.t) { w.gefaellt = liegende(w).filter(q => q[0] !== t.id); w.gefaellt.push([t.id, ab, dir]); }
// Auch eine Baustelle kann den Baum zwischen zwei Schlägen räumen. Die Warnung
// allein ist kein gefällter Stamm, auch nicht nach Speichern und Laden.
export function freigeben(w, u) {
  const t = w.trees[u.tree];
  if (t?.r === u.id) {
    t.r = 0;
    if (w.gefaellt) w.gefaellt = w.gefaellt.filter(([id]) => id !== t.id);
  }
  u.tree = -1;
}

export function schlagbereit(w, u, id) {
  const t = w.trees[id];
  return t && t.st === 0 && t.r === u.id && u.tree === id && !u.up &&
    w.treeAt[w.idx(t.x, t.z)] === id && Math.hypot(u.x - t.x, u.z - t.z) < 0.9;
}

// Nach dem Fällen gehört das abzusägende Stück weiterhin genau zu diesem Stamm.
// Alte Ladeaufträge ohne Nummer gelten nur, wenn dort tatsächlich ein Stamm liegt.
export function amHolz(w, u, id) {
  if (id == null) return !!w.gefaellt?.some(([nr]) => amHolz(w, u, nr));
  const t = w.trees[id];
  if (!t || t.st !== 2 || u.up || w.occ[w.idx(t.x, t.z)] || w.wk[w.idx(t.x, t.z)]) return false;
  const f = w.gefaellt?.find(q => q[0] === id);
  return f && w.t - f[1] < LIEGT && Math.hypot(u.x - t.x, u.z - t.z) < 1.15;
}
// Liegt der Punkt dort, wo der Baum t in Richtung yaw hinfällt? Am Stamm genügt ein schmaler Streifen, weiter oben ist er so breit wie die Krone. rand: Zugabe rundum
export function imFallweg(t, yaw, x, z, rand = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw), dx = x - t.x, dz = z - t.z, l = dx * s + dz * c, q = Math.abs(dx * c - dz * s), [r, ab, bis] = KRONE[t.k] || KRONE[0], g = (t.s || 1) * Math.min(1, t.g || 1), { breit, krone } = HOLZ.fallweg;
  return l > -breit - rand && l < bis * g + 0.5 + rand && q < (l > ab * g - 0.4 ? Math.max(breit, r * g * krone) : breit) + rand;
}
// Wo läuft sein Weg in die Äste oder über den Stamm? Abstand vom Stumpf oder null. weit: so viele Kacheln voraus
export function kreuzt(w, u, t, yaw, weit, rand = 0) {
  if (!u.path) return null; let x = u.x, z = u.z, n = 0;
  for (let i = u.pi; i < u.path.length && n < weit; i++) {
    const k = u.path[i]; if (k >= w.nav.S) return null; const X = k % w.N + 0.5, Z = (k / w.N | 0) + 0.5, d = Math.hypot(X - x, Z - z), m = Math.ceil(d * 2);
    for (let j = 1; j <= m && n < weit; j++, n += d / m) { const a = x + (X - x) * j / m, b = z + (Z - z) * j / m; if (imFallweg(t, yaw, a, b, rand)) return (a - t.x) * Math.sin(yaw) + (b - t.z) * Math.cos(yaw); }
    x = X; z = Z;
  } return null;
}
// Die Kacheln unter allen Bäumen, die gleich fallen oder schon liegen: Die Wegsuche der Leute geht darum herum (belege in gasse.js)
export function kacheln(w, f) {
  if (w.gefaellt?.length) for (const [id, , yaw] of liegende(w)) {
    const t = w.trees[id]; if (!t) continue; const R = KRONE[t.k][2] * (t.s || 1) + 2, X = t.x + Math.sin(yaw) * R / 2, Z = t.z + Math.cos(yaw) * R / 2, r = R / 2 + 3;
    for (let z = Math.max(1, Math.floor(Z - r)); z <= Math.min(w.N - 2, Z + r); z++) for (let x = Math.max(1, Math.floor(X - r)); x <= Math.min(w.N - 2, X + r); x++) if (imFallweg(t, yaw, x + 0.5, z + 0.5)) f(z * w.N + x);
  }
}
export const unterBaum = (w, x, z) => !!w.gefaellt?.length && liegende(w).some(([id, , yaw]) => w.trees[id] && imFallweg(w.trees[id], yaw, x, z, 0.15));
