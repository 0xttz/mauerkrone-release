// Marsch und Anlauf: Jeder geht in seiner Haltung. Der eine geht vornüber, die Waffe auf der Schulter, der Schild pendelt tief, der andere geht aufrecht und schaut über die Reihe. Im Anlauf nimmt der eine den Schild vors Gesicht, der andere reißt die Waffe hoch.
// Beine, Schrittlänge und Tempo bleiben bis auf den letzten Millimeter die der Truppe: Kein Fuß rutscht, und die Reihe bleibt Reihe. Dazu das Weichen eines wankenden Haufens: geduckt, Schild hoch, der Blick geht zurück.
import { stelle } from './soldat-haltung.js';
import { WAFFE } from './soldat-reihe.js';

const S = u => Math.sin(2 * Math.PI * u), C = u => Math.cos(2 * Math.PI * u);
// Neue Fassung einer Gangart: v(u) = Verstellung im Schritt (soldat-haltung.js). bein = Umrechnung der Schrittlänge alter Bewegungen
function fassung(CLIPS, id, name, v, { ziehen, bein }, vorab, o = { gang: 1 }) {
  const c = CLIPS[id]; if (!c) return null; CLIPS[id + name] ||= { ...c, id: id + name, neu: 1, gait: c.gait * (c.neu ? 1 : bein), f: (p, u) => { c.f(p, u); if (!c.neu) ziehen(p); vorab?.(p); stelle(p, v(u), o); } }; return id + name;
}
const je = (T, w) => T[w] || T.o || {}, mit = (a, b, f = 1) => { const r = { ...a }; for (const k in b) r[k] = (r[k] || 0) + b[k] * f; return r; };
// [ruhend, im Takt der Tritte (zweimal je Schleife), im Takt der Seiten (einmal)]. Das Gewicht der Waffe kommt etwas nach
const MARSCH = {
  Muede: { k: { n: 0.115, kn: 0.04, r: 0.02, su: -0.105, sd: 0.55, sx: 0.030, sz: -0.015, hs: -0.05, kd: -0.10 }, w: { sp: { wp: 0.62, wy: 0.02, wz: -0.02 }, sf: { wp: 0.66, wy: 0.02, wz: -0.02 } /* der Schaft liegt auf der Schulter */, pk: { wp: 0.18, wy: -0.03 }, sh: { wp: 0.22, wy: -0.03 }, o: { wp: -0.10, wy: -0.02 } }, tritt: { su: 0.012, wp: 0.050, wy: 0.010, n: 0.018, kn: 0.03 }, seite: { sz: 0.026, sd: 0.10, r: 0.035, x: 0.004, wd: 0.05 } },
  Stolz: { k: { n: -0.070, kn: -0.05, su: 0.045, sd: -0.14, sz: 0.008, hs: 0.04, kd: 0.26, d: 0.04 }, w: { sp: { wp: -0.17, wy: 0.02, wz: 0.02 }, sf: { wp: -0.17, wy: 0.02, wz: 0.02 }, pk: { wp: -0.16, wy: 0.03 }, sh: { wp: -0.30, wy: 0.02 }, o: { wp: 0.10, wy: 0.02 } }, tritt: { su: 0.007, wp: 0.030, wy: 0.012 }, seite: { d: 0.050, sz: 0.012, r: -0.025 } },
};
const ANLAUF = {
  Schild: { k: { n: 0.13, kn: 0.04, su: 0.085, sz: 0.030, sk: 0.10, sd: -0.15, hs: 0.16, tief: 0.012 }, w: { sp: { wp: -0.22, wy: -0.02, wz: -0.02 }, sf: { wp: -0.20, wz: -0.02 }, pk: { wp: -0.25 }, sh: { wp: 0.40, wy: 0.04, wz: -0.07 }, o: { wp: 0.1 } }, tritt: { su: 0.010, wp: 0.040, wy: 0.010 }, seite: { sd: 0.06, r: 0.03, wd: 0.05 } },
  Schrei: { k: { n: -0.07, kn: -0.16, su: 0.010, sd: 0.30, sx: 0.030, hs: 0.10, kd: 0.10 }, w: { sp: { wp: 0.55, wy: 0.11, wz: 0.01 }, sf: { wp: 0.60, wy: 0.11 }, pk: { wp: 0.35, wy: 0.05 }, sh: { wp: 0.15, wy: 0.20, wz: -0.02 }, o: { wp: 0.2, wy: 0.05 } }, tritt: { wy: 0.018, wp: 0.070, su: 0.012 }, seite: { d: 0.06, sz: 0.02, r: -0.03, wd: 0.06 } },
};
const vorsGesicht = p => { if (p.tl && p.tl.b == null && !p.hL) { p.hL = [0.095, 0.655, 0.195]; p.eL = [1, -0.7, -0.2]; p.tl = { r: [0.02, 0.32, 0] }; } }; // der Schild pendelt nicht am Arm, er deckt
const takt = (Q, w) => { const k = mit(Q.k, je(Q.w, w)); return u => mit(mit(k, Q.tritt, C(2 * (u - 0.14))), Q.seite, S(u - 0.06)); };
const WEICHT = { k: { tief: 0.018, n: -0.02, kn: 0.10, kd: 0.62, d: 0.16, su: 0.095, sz: -0.005, sk: 0.20, hs: 0.18 }, w: { sp: { wp: 0.35, wy: 0.02, wz: -0.05 }, pk: { wp: 0.45, wy: 0.03, wz: -0.04 }, sf: { wp: 0.45, wy: 0.03, wz: -0.04 }, sh: { wp: 0.60, wz: -0.05 }, th: { wp: 0.2, wy: 0.05 }, o: { wp: -0.1 } }, tritt: { su: 0.010, wp: 0.030 }, seite: { r: 0.04, kd: 0.10 } };

// map = Bewegungstafel einer Truppe ohne Schule. Setzt mehrere Fassungen ein, figures.js wählt nach dem Zufallswert des Mannes
const DREI = new Set(['spearman', 'militia', 'swordsman', 'maceman', 'pikeman', 'halberdier']), ZWEI = new Set(['archer', 'xbowman', 'pavisier', 'axeman', 'javelin']);
// Zweiter Jubel: Er schwenkt die Waffe über dem Kopf und dreht sich zu den anderen um
const SCHWENKT = u => ({ py: 0.30 * S(u + 0.1), d: 0.22 * S(u + 0.05), wd: 0.55 * S(2 * u), wp: -0.18 + 0.30 * C(2 * u), wy: 0.05, kd: 0.35 * S(u), kn: -0.10, su: 0.05 + 0.05 * C(2 * u), sx: 0.03, r: 0.09 * S(2 * u + 0.1), x: 0.018 * S(2 * u), hs: 0.10 });
export function marschiert(CLIPS, id, map, M) {
  if (!DREI.has(id) && !ZWEI.has(id)) return; const w = WAFFE[id] || 'o', alle = DREI.has(id);
  map.walk = [map.walk, ...(alle ? ['Muede', 'Stolz'] : ['Muede']).map(n => fassung(CLIPS, map.walk, n, takt(MARSCH[n], w), M))].filter(Boolean);
  if (alle) { const a = fassung(CLIPS, map.jubel, 'Schwenkt', SCHWENKT, M, undefined, {}); map.jubel = [map.jubel, a]; }
  if (alle) map.run = [map.run, ...['Schild', 'Schrei'].map(n => fassung(CLIPS, map.run, n, takt(ANLAUF[n], w), M, n === 'Schild' ? vorsGesicht : undefined))].filter(Boolean);
}
// Rückwärts mit wankendem Mut, abgeleitet aus dem Weichen der Truppe
export const weichtBang = (CLIPS, rueck, id, M) => fassung(CLIPS, rueck, 'Bang', takt(WEICHT, WAFFE[id] || 'o'), M);
