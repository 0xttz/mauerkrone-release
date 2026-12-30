// Gesten der Vierbeiner und das Gleiten der Voegel: was Tiere tun, wenn die Rechnung sie nur stehen oder laufen laesst. Reine Rechnung ohne three.js, gebacken in fauna.js, ausgesucht in js/render/tierleben.js.
// Sie liegen auf Bewegungsnamen, die Tiere sonst nicht brauchen (GESTE). Alle Gesten im Stehen beginnen und enden in der Haltung von idle, Hinlegen endet im Liegen (sleep), Aufstehen beginnt dort.
import { S, K } from './rig.js';

// Rumpf und Haupt, wie Q in fauna.js: fauna.js laedt diese Datei, ein Import zurueck waere ein Ladekreis
const P = { BOD: 0, HED: 3 }, { sin, cos, max, min, PI } = Math, glatt = u => { const t = max(0, min(1, u)); return t * t * (3 - 2 * t); };
export const GESTE = { sichern: 'guard', sichernL: 'parry', sichernR: 'block', schuetteln: 'dance', putzen: 'cheer', hinlegen: 'pray', aufstehen: 'salute', seite: 'ill', waelzen: 'juggle', bocken: 'feat', saugen: 'drink', sprung: 'charge', gleiten: 'charge' };

const zahl = v => v ?? 0, stand = (d, p) => { d.gang.idle(d).f(p, 0); }, misch = (a, b, t) => a.map((v, i) => zahl(v) + (zahl(b[i]) - zahl(v)) * t);
// Haltung a nach b: k fuer den Rumpf, kv und kh fuer Vorder- und Hinterlaeufe
function zwischen(p, a, b, k, kv, kh) {
  for (const n of ['x', 'y', 'z', 'flex', 'lende', 'kiefer']) p[n] = a[n] + (b[n] - a[n]) * k; for (const n of ['rot', 'neck', 'head', 'tail']) p[n] = misch(a[n], b[n], k);
  p.legs = a.legs.map((f, i) => { const t = i < 2 ? kv : kh, n = Array.from({ length: 9 }, (_, j) => zahl(f[j])), m = Array.from({ length: 9 }, (_, j) => zahl(b.legs[i][j])); return misch(n, m, t); });
  p.pole = b.pole.map((v, i) => { if (!v) return null; const t = i < 2 ? kv : kh; return misch([0, 0, 1], v, t); });
}
// Auf der Seite liegen: die Haltung des Sturzes, aber lebendig. roll dreht den Leib samt Laeufen weiter
function seitlich(d, p, roll, tritt) {
  d.gang.dead(d).f(p, 1); if (!roll && !tritt) return; const cy = d.joints[P.BOD][1] + p.y, cx = p.x, c = cos(roll), s = sin(roll), hoch = d.wide * 0.55 * sin(min(PI, max(0, roll)));
  p.legs.forEach((f, i) => { const x = f[0] - cx, y = f[1] - cy; f[0] = cx + x * c - y * s; f[1] = max(0.012, cy + x * s + y * c + hoch); if (tritt) { f[2] += tritt * 0.12 * d.gr * S(i * 0.31 + roll * 1.7); } }); p.rot[2] += roll; p.y += hoch * 0.5; p.neck[0] += 0.12 * tritt; p.head[0] -= 0.15 * tritt;
}
const Q = {
  // Haupt hoch, alles steht still. seite: schaut nach links (1) oder rechts (-1). Ein Vorderlauf stampft einmal
  sichern: seite => d => ({ dur: 4.2, n: 18, f: (p, u) => { stand(d, p); const w = d.wach || 1, b = S(u * 2), st = K(u, 0, 0, 0.55, 0, 0.61, 1, 0.66, 0, 1, 0), dreh = seite * (0.95 + 0.06 * S(u)); p.y += 0.006 * d.gr; p.rot = [-0.025 * w, 0, 0]; p.neck = [-0.20 * w + 0.012 * b, dreh, 0]; p.head = [0.16 * w + 0.015 * S(u * 2 + 0.2), dreh * 0.30, 0.03 * seite]; p.kiefer = 0; p.tail = [(d.wild ? 0.65 : 0.12) + 0.05 * S(u * 3), 0.10 * S(u * 2), 0.05]; p.legs[1][1] += 0.075 * d.gr * st * (d.wild || 0.4); } }),
  schuetteln: () => d => ({ dur: 1.25, n: 26, once: 1, f: (p, u) => { stand(d, p); const e = sin(PI * u) ** 0.7, q = S(u * 6), r = S(u * 6 - 0.16); p.rot[2] += 0.075 * q * e; p.rot[0] += 0.03 * e; p.neck[0] += 0.16 * e; p.neck[2] = 0.16 * r * e; p.head[2] = 0.42 * S(u * 6 - 0.28) * e; p.head[0] += 0.10 * e; p.tail = [p.tail[0] + 0.2 * e, 0.8 * S(u * 6 - 0.4) * e, 0.2 * e]; } }),
  // Leckt oder zwickt sich in die Flanke
  putzen: () => d => ({ dur: 3.4, n: 26, once: 1, f: (p, u) => { stand(d, p); const e = K(u, 0, 0, 0.22, 1, 0.80, 1, 1, 0), j = S(u * 7) * e; p.rot[1] -= 0.05 * e; p.rot[2] += 0.03 * e; p.neck[0] += 0.34 * e + 0.03 * j; p.neck[1] = (1.50 + 0.05 * j) * e; p.neck[2] = -0.12 * e; p.head[0] += 0.22 * e + 0.07 * j; p.head[1] = 0.62 * e; p.kiefer = 0.10 * max(0, j); p.tail = [p.tail[0], 0.35 * S(u * 3) * e, 0]; } }),
  hinlegen: () => d => ({ dur: 2.4, n: 26, once: 1, f: (p, u) => { const a = d.leer(d), b = d.leer(d); stand(d, a); d.gang.sleep(d).f(b, 0); const kv = glatt(u / 0.45), kh = glatt((u - 0.34) / 0.56), k = 0.42 * kv + 0.58 * kh; zwischen(p, a, b, k, kv, kh); p.rot[0] += 0.24 * kv * (1 - kh); p.neck[0] += 0.10 * sin(PI * u); } }),
  // Hinterhand zuerst, dann stemmen die Vorderlaeufe hoch
  aufstehen: () => d => ({ dur: 1.9, n: 24, once: 1, f: (p, u) => { const a = d.leer(d), b = d.leer(d); stand(d, a); d.gang.sleep(d).f(b, 0); const kh = 1 - glatt(u / 0.50), kv = 1 - glatt((u - 0.36) / 0.52), k = 0.42 * kv + 0.58 * kh; zwischen(p, a, b, k, kv, kh); p.rot[0] += 0.26 * kv * (1 - kh); p.neck[0] -= 0.16 * sin(PI * u); } }),
  seite: () => d => ({ dur: 5, n: 14, f: (p, u) => { seitlich(d, p, 0, 0); p.y += 0.004 * d.gr * S(u); p.neck[0] += 0.03 * S(u); p.tail[1] += 0.25 * max(0, S(u * 2)); p.legs[0][2] += 0.02 * d.gr * max(0, S(u * 2 + 0.3)); } }),
  waelzen: () => d => ({ dur: 3.2, n: 32, once: 1, f: (p, u) => { const r = K(u, 0, 0, 0.22, 1.35, 0.38, 0.95, 0.54, 1.75, 0.70, 1.1, 1, 0); seitlich(d, p, r, sin(PI * u)); } }),
  // Bocksprung der Jungen: alle vier Laeufe steif in der Luft
  bocken: () => d => ({ dur: 1.1, n: 24, once: 1, f: (p, u) => { stand(d, p); const h1 = max(0, sin(PI * (u - 0.10) / 0.36)) * (u > 0.10 && u < 0.46 ? 1 : 0), h2 = (u > 0.52 && u < 0.86 ? sin(PI * (u - 0.52) / 0.34) : 0) * 0.7, h = h1 + h2, duck = 0.05 * d.gr * (K(u, 0, 0, 0.08, 1, 0.14, 0, 0.44, 0, 0.50, 1, 0.55, 0, 0.84, 0, 0.90, 0.8, 1, 0)); p.y += 0.26 * d.gr * h - duck; p.rot = [0.16 * (h1 ? S((u - 0.10) / 0.36 + 0.5) : 0), 0, 0.10 * h1 - 0.08 * h2]; p.lende += 0.25 * h; p.neck[0] -= 0.15 * h; p.tail = [0.9 * h, 0, 0.3 * h]; p.legs.forEach((f, i) => { f[1] += 0.25 * d.gr * h; f[2] += (i < 2 ? 0.04 : -0.05) * d.gr * h; }); } }),
  // Kalb, Lamm, Ferkel am Euter: Kopf schraeg nach oben, stoesst nach, der Schwanz wirbelt
  saugen: () => d => ({ dur: 2.2, n: 20, f: (p, u) => { stand(d, p); const j = max(0, S(u * 2)) ** 3; p.y -= 0.03 * d.gr; p.rot = [0.05, 0, 0]; p.neck = [0.42 - 0.10 * j, 0.30, 0]; p.head = [-0.55 - 0.12 * j, 0.10, 0.25]; p.kiefer = 0.10 * max(0, S(u * 6)); p.z = 0.02 * d.gr * j; p.tail = [0.35, 0.9 * S(u * 5), 0.1]; } }),
};
// Hund und Katze: sitzend mit dem Hinterlauf hinterm Ohr kratzen
const kratzen = d => ({ dur: 2.6, n: 30, once: 1, f: (p, u) => { const a = d.leer(d), b = d.leer(d), e = K(u, 0, 0, 0.16, 1, 0.84, 1, 1, 0), j = S(u * 13) * K(u, 0, 0, 0.18, 0, 0.26, 1, 0.76, 1, 0.82, 0, 1, 0); stand(d, a); (d.gang.sit || d.gang.idle)(d).f(b, 0); zwischen(p, a, b, e, e, e); const h = d.joints[P.HED], hoch = h[1] * 0.60; p.neck = [p.neck[0] + 0.25 * e, 0.35 * e, 0.30 * e]; p.head = [p.head[0], 0.2 * e, 0.45 * e + 0.05 * j]; p.legs[2] = [d.feet[2][0] * (1 + 0.5 * e), max(0, hoch + 0.020 * d.gr * j) * e, (d.feet[2][2]) * (1 - e) + (0.055 * d.gr + 0.02 * d.gr * j) * e, 0.6 * e]; } });
const HUFE = ['sichern', 'sichernL', 'sichernR', 'schuetteln', 'putzen', 'hinlegen', 'aufstehen'];
const bau = { ...Q, sichern: Q.sichern(0), sichernL: Q.sichern(1), sichernR: Q.sichern(-1) }; for (const n of ['schuetteln', 'putzen', 'hinlegen', 'aufstehen', 'seite', 'waelzen', 'bocken', 'saugen']) bau[n] = Q[n]();
// Welche Art kann was? wild: scheues Wild mit steilem Wedel, wach: wie hoch das Haupt geht
const KANN = { cow: [...HUFE, 'bocken', 'saugen'], sheep: [...HUFE, 'bocken', 'saugen'], pig: [...HUFE, 'seite', 'waelzen', 'saugen'], deer: [...HUFE, 'bocken', 'saugen'], stag: HUFE, horse: [...HUFE, 'seite', 'waelzen'], dog: ['schuetteln', 'kratzen', 'seite'], wolf: ['schuetteln', 'sichern'], cat: ['kratzen', 'seite'], ox: ['schuetteln', 'sichern'] }, ART = { deer: { wild: 1, wach: 1.35 }, stag: { wild: 1, wach: 1.35 }, pig: { wach: 0.7 }, sheep: { wach: 1.1 }, horse: { wach: 1.2 } };
// Gesten einer Art → { Bewegungsname: Fassung }, siehe bakeBeast in fauna.js
export function gesten(d, art) { const L = KANN[art], z = {}; if (!L || d.bird || !d.gang) return z; const D = { ...d, ...ART[art], gr: d.joints[P.BOD][1] / 0.52 }; /* gr: Groesse gegen die Kuh */ for (const n of L) { const f = n === 'kratzen' ? kratzen : bau[n]; z[n === 'kratzen' ? GESTE.putzen : GESTE[n]] = () => f(D); } return z; }
