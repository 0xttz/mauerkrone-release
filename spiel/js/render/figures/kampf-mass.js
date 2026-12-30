// verstaerke(): vergroessert den Abstand einer Haltung von ihrer Hut. Becken, Drehung und Neigung gehen weiter, der Ausfallschritt wird laenger, Haende und Waffe gehen mit dem Koerper mit.
// Rein und ohne clips.js, damit kampffolgen.js es benutzen kann. Haltungen im neuen Mass (altmass.js).
import { eul, mul, app, inv, add, sub, J, B } from './rig.js';
const { tanh, abs, max } = Math;
export const winkel = m => [Math.asin(Math.max(-1, Math.min(1, -m[5]))), Math.atan2(m[2], m[8]), Math.atan2(m[3], m[4])]; // Umkehrung von eul()
// Lage des Brustkorbs im Raum. Eine Waffe, die frei im Raum steht, waehrend die Haende am Rumpf haengen (gR null), geht mit ihm mit, sonst laesst die Faust den Schaft los
export function brust(p) { const Rp = eul(p.pelR), Rt = mul(Rp, eul(p.tor)), R = p.bru ? mul(Rt, eul(p.bru)) : Rt, tt = add(add(J[B.PEL], p.pel), app(Rp, sub(J[B.TOR], J[B.PEL]))); return { R, t: add(tt, app(Rt, sub(J[B.BRU], J[B.TOR]))) }; }
export function mitBrust(p, vor) {
  const t = p.tr; if (!t?.at?.[3] || t.gR != null || t.gL != null || !(p.hR && !p.hR[3])) return false; const nun = brust(p), D = mul(nun.R, inv(vor.R)), r = t.r;
  p.tr = { ...t, at: [...add(nun.t, app(D, sub(t.at.slice(0, 3), vor.t))), 1], r: winkel(mul(D, eul(r))) }; return true;
}
// weich begrenzt: kleine Wege wachsen um k, grosse laufen gegen die Grenze g
const weit = (v, k, g) => { const w = v * k; return abs(w) <= g * 0.6 ? w : Math.sign(w) * (g * 0.6 + g * 0.4 * tanh((abs(w) - g * 0.6) / (g * 0.4))); };
// h = Hut im neuen Mass, o = { weg, tief, dreh, neig, tritt } Faktoren
export function verstaerke(p, h, o) {
  const vor = brust(p);
  const d = [0, 1, 2].map(i => p.pel[i] - h.pel[i]), n = [weit(d[0], o.weg, 0.09), weit(d[1], o.tief, 0.17), d[2] >= 0 ? weit(d[2], o.weg, max(0.21, d[2])) : weit(d[2], o.rueck ?? o.weg, 0.13)], s = n.map((v, i) => v - d[i]);
  p.pel = h.pel.map((v, i) => v + n[i]);
  const w = (k, i, f) => { p[k][i] = h[k][i] + (p[k][i] - h[k][i]) * f; }; w('pelR', 0, o.neig); w('pelR', 1, o.dreh); w('pelR', 2, o.neig); w('tor', 0, o.neig); w('tor', 1, o.dreh); w('tor', 2, o.neig);
  // der Blick bleibt, wohin die Bewegung ihn gerichtet hat
  const gier = (p.pelR[1] - h.pelR[1] + p.tor[1] - h.tor[1]) * (1 - 1 / o.dreh), neig = (p.pelR[0] - h.pelR[0] + p.tor[0] - h.tor[0]) * (1 - 1 / o.neig); p.head[1] -= gier * 0.9; p.head[0] -= neig * 0.7;
  if (p.tr && !p.tr.at && !p.tr.m && p.tr.r && neig > 0) p.tr = { ...p.tr, r: p.tr.r.map((v, i) => i ? v : v - neig * 0.85) }; // die Waffe behaelt ihre Richtung zum Gegner, statt mit dem Ruecken in den Boden zu kippen
  for (const k of ['hL', 'hR']) if (p[k]?.[3]) p[k] = p[k].map((v, i) => i < 3 ? v + s[i] : v);
  const fest = mitBrust(p, vor); for (const k of ['tr', 'tl', 'x1', 'x2', 'x3']) if (p[k]?.at?.[3] && !(fest && k === 'tr')) p[k] = { ...p[k], at: p[k].at.map((v, i) => i < 3 ? v + s[i] : v) };
  for (const f of ['fL', 'fR']) for (const i of [0, 2]) p[f][i] = h[f][i] + weit(p[f][i] - h[f][i], o.tritt ?? 1, 0.36);
  return p;
}
