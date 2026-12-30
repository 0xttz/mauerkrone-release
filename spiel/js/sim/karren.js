// Karren untereinander, und Karren als Hindernis: Jeder Karren rollt in Gedanken ein paar Kacheln voraus. Käme er dabei in den Umriss eines anderen, fährt er außen herum, nimmt am Lager einen anderen Platz oder hält.
// Aufruf aus gasse.js, jeden Takt neu gerechnet. Gespeichert wird nur u.kar = { t: hält seit, l: zuletzt gehalten, b: 1 = hinter einem, der lädt, auch in zweiter Reihe, u: zuletzt einen Umweg gesucht, f, w: bis dahin fährt er durch diesen einen hindurch, r: so viele Takte geht er noch rückwärts, v: diesem zuliebe wendet er noch nicht }, darf fehlen. Kein Zufall
import { seg, setAnim } from './move.js';
import { hyp } from './unit.js';
import { halten } from './torweg.js';
import { vorausrollen } from './gasse.js';
import { gehalten, zumLager } from './fuhre.js';
import { HALDE } from '../data/gewerke.js';
import { gelagert } from './gewerk.js';

const { abs, max, min, sin, cos } = Math;
export const NASE = 0.36, HECK = 1.51, SCHRITT = 0.22; // Nase und Heck, gemessen vom Ort des Ochsen; so weit rollt er je gedachtem Schritt
const ENG = 0.58; // so nah dürfen sich zwei Mittellinien kommen
const WEIT = 11, H = 16, SICHT = 7;               // so viele Schritte voraus zählt der andere Karren, so viele rollt er für die Fußgänger (ausweichen.js), knapp zwei Takte je Schritt; weiter weg ist es gleich
const RUHE = 14, FEST = 90, LADEZEIT = 420;            // so oft sucht er einen Umweg; so lange hält er hinter einem, der auch nicht weiterkommt, und hinter einem, der lädt. Danach fährt er durch, damit nie etwas für immer klemmt. Steckt er schon in ihm, wartet er kaum, sondern fährt hinaus
const HOF = { pile: [6, 3.4], put: [4.4, 2.3], spann: [4.4, 2.3] }; // je Art des Halts: so weit davor wartet der Nächste, und so viel Platz braucht der andere zum Wenden. An der Halde ist mehr Raum, am Lager stehen sie dichter
const HINAUS = 2.2;                                   // so weit vom Ladeplatz ist ein Beladener ihm nicht mehr im Weg
const WAGEN = 5, SPERRE = 40;                          // so ungern geht man durch einen stehenden Wagen (nav.voll), und so ungern der Karren, der gerade einen Umweg sucht

// ---------- Umriss ----------
export const pq = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return hyp(x - ax - dx * t, z - az - dz * t); };
// Abstand zweier Karren: (x, z) = Ochse, y = Richtung der Deichsel
export function abstand(x, z, y, X, Z, Y) {
  if (abs(x - X) > 4 || abs(z - Z) > 4) return 4; const s = sin(y), c = cos(y), S = sin(Y), C = cos(Y);
  const ax = x + s * NASE, az = z + c * NASE, bx = x - s * HECK, bz = z - c * HECK, cx = X + S * NASE, cz = Z + C * NASE, dx = X - S * HECK, dz = Z - C * HECK;
  const q = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px); if (q(ax, az, bx, bz, cx, cz) * q(ax, az, bx, bz, dx, dz) < 0 && q(cx, cz, dx, dz, ax, az) * q(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return min(pq(ax, az, cx, cz, dx, dz), pq(bx, bz, cx, cz, dx, dz), pq(cx, cz, ax, az, bx, bz), pq(dx, dz, ax, az, bx, bz));
}
const richtung = c => (c.qz ? c.qx : c.yaw), kacheln = (w, x, z, y, R = 0.6) => {
  const L = [], ax = x + sin(y) * NASE, az = z + cos(y) * NASE, bx = x - sin(y) * HECK, bz = z - cos(y) * HECK;
  for (let j = Math.floor(min(az, bz) - R); j <= max(az, bz) + R; j++) for (let i = Math.floor(min(ax, bx) - R); i <= max(ax, bx) + R; i++) if (w.inside(i + 0.5, j + 0.5, 1) && pq(i + 0.5, j + 0.5, ax, az, bx, bz) < R) L.push(j * w.N + i);
  return L;
};
const LADET = new Set(['pile', 'put', 'spann']), amWerk = c => !c.path && LADET.has(c.q?.[0]?.[0]);
const da = c => c.kind === 'oxcart' && !c.inside && !c.up && c.hp > 0;

// Steht oder fährt gerade ein Karren näher als r an (x, z)? Nur aus dem Stand der Welt, darum darf die Arbeit (gewerk.js) danach fragen
export const unterWagen = (w, x, z, r) => w.some(x, z, HECK + r, c => da(c) && pq(x, z, ...linie(c)) < r);
const linie = c => { const s = sin(richtung(c)), k = cos(richtung(c)); return [c.x + s * NASE, c.z + k * NASE, c.x - s * HECK, c.z - k * HECK]; };

// ---------- Hindernis für die Wegsuche ----------
// Wer lädt, wartet oder ausgespannt dasteht, belegt seine Kacheln. Aufruf aus belege() in gasse.js, nach jedem Takt und nach dem Laden
export function wagenBelegen(w, karren) {
  const { voll, belegt } = w.nav, M = w.nav.wagen ||= new Map(); M.clear();
  const drauf = (id, x, z, y) => { const L = kacheln(w, x, z, y); M.set(id, L); for (const i of L) { if (!voll[i]) belegt.push(i); voll[i] = max(voll[i], WAGEN); } };
  for (const c of karren) if (da(c) && (c.path ? c.wz > 4 : true)) drauf(c.id, c.x, c.z, richtung(c));
  for (const b of w.blds) if (b.wagen) drauf(-b.id, b.wagen.x, b.wagen.z, b.wagen.a);
}
// Eben zum Stehen gekommen: Wer hier entlang wollte, sucht neu und geht außen herum. Kacheln oder null
export const steht = (w, c) => (c.wz === 1 && amWerk(c) || c.wz === 5 && !!c.path ? kacheln(w, c.x, c.z, richtung(c)) : null);

// ---------- Haltepunkte ----------
// Wo und wie herum wird c halten, um zu laden, und was tut er dort? null = nirgends
function halt(c) {
  if (amWerk(c)) return [c.x, c.z, richtung(c), c.q[0][0]]; const Q = c.q || [], i = Q.findIndex(o => o[0] !== 'go'); if (i < 1 || !LADET.has(Q[i]?.[0])) return null;
  const [, x, z] = Q[i - 1], [vx, vz] = i > 1 ? [Q[i - 2][1], Q[i - 2][2]] : [c.x, c.z]; return [x, z, hyp(x - vx, z - vz) > 0.5 ? Math.atan2(x - vx, z - vz) : richtung(c), Q[i][0]];
}
// Steht dort schon einer, oder ist einer näher daran? Auch ein ausgespannter Wagen zählt
export function vergeben(w, u, x, z, a) {
  const l = hyp(u.x - x, u.z - z); for (const b of w.blds) if (b.wagen && b.id !== u.job && abstand(x, z, a, b.wagen.x, b.wagen.z, b.wagen.a) < ENG + 0.05) return true;
  for (const c of w.units) { if (c === u || !da(c)) continue; if (!c.path && abstand(x, z, a, c.x, c.z, richtung(c)) < ENG + 0.05) return true; const P = halt(c); if (!P || abstand(x, z, a, ...P) >= ENG + 0.05) continue; const e = hyp(c.x - P[0], c.z - P[1]); if (e < l - 0.01 || (e < l + 0.01 && c.id < u.id)) return true; }
  return false;
}
// Stehen zwei an derselben Seite einer Halde? Dann ist nur für einen Platz, über Eck laden beide zugleich
const gleicheSeite = ([x, z, a], [X, Z, A]) => { const s = sin(a) * 1.15, c = cos(a) * 1.15, S = sin(A) * 1.15, C = cos(A) * 1.15; return hyp(x - s - X + S, z - c - Z + C) < HOF.pile[1] && (abs(cos(a - A)) > 0.5 || abstand(x, z, a, X, Z, A) < ENG + 0.05); };
// Ist dieser Ladeplatz verstellt, von einem abgestellten Wagen oder einem, der nichts zu tun hat? auch: oder lädt dort schon einer oder will dorthin
export const besetzt = (w, u, x, z, a, auch) => w.blds.some(b => b.wagen && b.id !== u.job && abstand(x, z, a, b.wagen.x, b.wagen.z, b.wagen.a) < ENG + 0.05) || w.units.some(c => { if (c === u || !da(c)) return false; const P = c.u === 'civ' ? halt(c) : null; return P?.[3] === 'pile' ? auch && gleicheSeite([x, z, a], P) : !c.path && abstand(x, z, a, c.x, c.z, richtung(c)) < ENG + 0.05; });
// Lädt vor dieser Halde gerade keiner, oder will dorthin? Gezählt wird der ganze Hof davor, auch wenn der andere an der Halde nebenan hält
export function hofFrei(w, u, b) { const H = HALDE[b.t]?.halt; if (!H) return true; const L = H.map(([x, z]) => w.toWorld(b, x, z)); return !w.units.some(c => { const P = c !== u && c.u === 'civ' && da(c) ? halt(c) : null; return P?.[3] === 'pile' && L.some(([x, z]) => hyp(P[0] - x, P[1] - z) < HOF.pile[1]); }); }
// Steht u auf einem Platz, den ein anderer gleich braucht, oder kommt einer seinetwegen nicht weiter? zuhause: Er steht vor seinem Posten, da hilft Ausspannen nichts
export const stoert = (w, u, zuhause = false) => w.units.some(c => { if (c === u || !da(c) || !c.path) return false; const l = hyp(c.x - u.x, c.z - u.z); if (l < 3 && c.kar?.l >= w.t - 1 && w.t - c.kar.t > 8 && !zuhause) return true; const P = l < 12 ? halt(c) : null; return !!P && abstand(u.x, u.z, richtung(u), ...P) < ENG; });
// Ist sein Platz am Lager besetzt, nimmt er einen freien an demselben Lager. true = getan
function andererPlatz(w, u) {
  const i = u.q.findIndex(o => o[0] !== 'go'), P = halt(u); if (i < 1 || u.q[i][0] !== 'put' || !P || !vergeben(w, u, ...P)) return false; let s = null, l = 9; for (const q of w.stores(u.pl, 'stock')) { const d = hyp(q.cx - P[0], q.cz - P[1]); if (d < l) { l = d; s = q; } } if (!s) return false;
  const L = zumLager(w, u, s, [u.x, u.z], null, (x, z, a) => vergeben(w, u, x, z, a)); if (!L) return false; u.q.splice(0, i, ...L.slice(0, -1)); u.path = null; return true;
}

// ---------- Begegnen ----------
export const fahrende = () => C;
const C = [], Q = []; // Karren dieses Takts: { c, B: Bahn, n: Zahl der Orte darin, hof: wartet vor dem Ladeplatz, bis dieser weg ist, x, z, y: Ort jetzt }; ausgespannte Wagen
// Erster Schritt, bei dem a in den Umriss käme, der jetzt bei (x, z, y) steht. 0 = nie. Steckt er schon darin, zählt nur, was ihn weiter hineinbringt, und wer zuerst hinausdarf (vor), geht einfach
function trifft(a, x, z, y, vor) { let v = abstand(a.x, a.z, a.y, x, z, y); if (v >= 4) return 0; const innen = v < ENG; if (innen && vor) return 0; for (let k = 1; k < min(a.n, WEIT); k++) { const i = k * 3, d = abstand(a.B[i], a.B[i + 1], a.B[i + 2], x, z, y); if (innen ? d < v - 0.01 : d < ENG) return k; if (innen && d >= ENG) return 0; v = d; } return 0; }
const zugleich = (a, b) => { for (let k = 1; k < min(a.n, b.n, WEIT); k++) { const i = k * 3; if (abstand(a.B[i], a.B[i + 1], a.B[i + 2], b.B[i], b.B[i + 1], b.B[i + 2]) < ENG) return k; } return 0; };
const LANGWEG = 12, strecke = (w, u, p, k) => { let l = 0, x = u.ox, z = u.oz; for (; k < p.length && p[k] < w.nav.S; k++) { const X = p[k] % w.N + 0.5, Z = ((p[k] / w.N) | 0) + 0.5; l += hyp(X - x, Z - z); x = X; z = Z; } return l; }; // so viele Kacheln darf ein Umweg länger sein
// Umweg um das, was bei (x, z, y) steht. Führt auch der mitten hindurch, bleibt es beim alten Weg
const umweg = (w, u, o) => umweg_(w, u, o, 0.95) || umweg_(w, u, o, 0.6); // erst mit reichlich Abstand
function umweg_(w, u, o, R) {
  const nav = w.nav, voll = nav.voll, L = kacheln(w, o.x, o.z, o.y, R);
  for (let i = 0; i < C.length; i++) { const b = C[i]; if (b !== o && b.c !== u && (!b.n || b.c.kar?.l >= w.t - 1) && hyp(b.x - u.ox, b.z - u.oz) < 6) L.push(...kacheln(w, b.x, b.z, b.y, R)); }
  for (let i = 0; i < Q.length; i++) { const b = Q[i]; if (b !== o && b.c !== u && (!b.n || b.c.kar?.l >= w.t - 1) && hyp(b.x - u.ox, b.z - u.oz) < 6) L.push(...kacheln(w, b.x, b.z, b.y, R)); } // und wer sonst noch herumsteht
  const eigen = nav.wagen?.get(u.id) || [], ziel = u.path[u.path.length - 1]; if (ziel >= nav.S) return false; if (L.includes(ziel)) { const [p, q] = u.q || []; if (p?.[0] !== 'go' || q?.[0] !== 'go' || hyp(q[1] - o.x, q[2] - o.z) < 1.5 || R > 0.6) return false; u.q.shift(); u.path = null; return true; } // auf dem Zwischenpunkt steht einer: gleich zum nächsten
  const alt = new Map([...eigen, ...L].map(i => [i, voll[i]])); for (const i of eigen) voll[i] = 0; for (const i of L) voll[i] = SPERRE;
  const a = w.idx(u.ox, u.oz), P = nav.pass(a, u.pl) ? nav.find(a, ziel, u.pl, { civ: 1, ground: true, raw: 1 }) : null, gut = P?.length && !P.some(i => voll[i] === SPERRE), W = gut ? nav.smooth(a, P, u.pl, true) : null; for (const [i, v] of alt) voll[i] = v; if (!W || strecke(w, u, W, 0) > strecke(w, u, u.path, u.pi) + LANGWEG) return false; // einmal ums ganze Viertel? Dann wartet er lieber, bis der andere weg ist
  u.path = W; u.pi = 0; u.ers = 0; if (u.wz < 0) u.wz = 0; const x = u.x, z = u.z; u.x = u.ox; u.z = u.oz; seg(w, u); u.x = x; u.z = z; return true;
}
const nahe = (b, x, z) => min(hyp(b.x - x, b.z - z), hyp(b.x - sin(b.y) * 1.15 - x, b.z - cos(b.y) * 1.15 - z)), will = (b, a) => { const P = b.c.u === 'civ' ? halt(b.c) : null; return !!P && nahe(a, P[0], P[1]) < HOF[P[3]][1]; }; // will b dorthin, wo a gerade steht?
// Hält b den Ladeplatz P besetzt? Wer dort lädt, braucht danach den ganzen Hof zum Wenden. Wer nur dasteht, stört nur auf dem Platz selbst, und wer schon hinausfährt, ist nach ein paar Schritten aus dem Weg
const imHof = (b, P) => { const l = nahe(b, P[0], P[1]), B = b.c.u === 'civ' && P[3] === 'pile' ? halt(b.c) : null; if (l >= HOF[P[3]][1] || B?.[3] === 'pile' && !gleicheSeite(B, P)) return false; if (!b.n) return amWerk(b.c) && b.c.q[0][0] !== 'spann' || abstand(b.x, b.z, b.y, ...P) < ENG + 0.05; return b.c.u !== 'civ' || !halt(b.c) || bleibt(b, P) || l < HINAUS; };
const haeltDort = (b, P) => { const Z = b.c.u === 'civ' ? halt(b.c) : null; return !!Z && Z[3] !== 'spann' && abstand(...Z.slice(0, 3), ...P) < ENG; }; // Durch einen anderen hindurch geht es nur zur Not, und nie, um dann in ihm zu halten: Wer lädt, ist gleich fort
const bleibt = (b, P) => { const Z = b.n && b.c.u === 'civ' && P ? halt(b.c) : null; return !!Z && nahe({ x: Z[0], z: Z[1], y: Z[2] }, P[0], P[1]) < HOF[P[3]][1]; }; // fährt er gerade erst dorthin?
const durch = (w, u, b) => u.kar?.f > w.t && u.kar.w === (b.c?.id || 0) && !(b.n && !(b.c.kar?.l >= w.t - 1) && cos(b.y - richtung(u)) > 0.5) && !(b.n && b.c.id < u.id && b.c.kar?.f > w.t && b.c.kar.w === u.id); // hat lange genug vor ihm gewartet. Haben es beide, fährt nur einer, sonst rollen sie ineinander denselben Weg entlang. Fährt der andere in dieselbe Richtung, lässt er ihn vor
// Steht hier ein Karren, rollt gleich einer darüber, oder will einer genau hier halten? Dann stellt sich niemand hin. Gilt nach begegnen()
export const imKarren = (x, z) => C.some(a => { if (abs(a.x - x) > 5 || abs(a.z - z) > 5) return false; for (let k = 0; k < max(1, a.n); k += 2) { const y = k ? a.B[k * 3 + 2] : a.y, X = k ? a.B[k * 3] : a.x, Z = k ? a.B[k * 3 + 1] : a.z; if (pq(x, z, X + sin(y) * NASE, Z + cos(y) * NASE, X - sin(y) * HECK, Z - cos(y) * HECK) < 0.5) return true; } return false; });
const aufWare = (w, a) => w.units.some(u => { const V = u.u === 'civ' && gelagert(u); return !!V && pq(V.x + sin(V.a) * 0.3, V.z + cos(V.a) * 0.3, a.x + sin(a.y) * NASE, a.z + cos(a.y) * NASE, a.x - sin(a.y) * HECK, a.z - cos(a.y) * HECK) < 0.45; });
export function begegnen(w, karren) {
  C.length = Q.length = 0; for (const c of karren) if (da(c)) C.push({ c, x: c.ox, z: c.oz, y: richtung(c), n: 0, B: null, hof: null }); if (!C.length) return; for (const b of w.blds) if (b.wagen) Q.push({ c: null, x: b.wagen.x, z: b.wagen.z, y: b.wagen.a, n: 0, B: null });
  for (const a of C) { const c = a.c; if (!c.path || c.wait > w.t && c.u !== 'civ') continue; a.B = new Float64Array((H + 1) * 3); a.n = vorausrollen(w, c, a.B, H, SCHRITT); }
  // Am Ladeplatz ist nur für einen Platz, samt Wenden: Der Nächste wartet ein Stück davor, bis der andere weg ist, aber nicht mit dem Wagen über einer abgesetzten Ware: Dann rollt er noch ein Stück weiter
  for (const a of C) { const P = a.n && a.c.u === 'civ' ? halt(a.c) : null, l = P ? hyp(P[0] - a.x, P[1] - a.z) : 9; if (P && l < HOF[P[3]][0] && l > HOF[P[3]][1]) for (const b of C) if (b !== a && (!durch(w, a.c, b) || haeltDort(b, P)) && imHof(b, P) && (!b.n || !will(b, a) || b.c.id < a.c.id)) { if (!(l > HOF[P[3]][1] + 0.6 && aufWare(w, a))) a.hof = b; break; } }
  for (const a of C) {
    const u = a.c, K = u.kar; if (!a.n) continue; let stop = 0, um = null, vor = null; if (K?.r > 0) { halten(u); continue; }
    for (const b of [...C, ...Q]) {
      if (b === a || abs(b.x - a.x) > SICHT || abs(b.z - a.z) > SICHT) continue; if (durch(w, u, b)) { if (abstand(a.x, a.z, a.y, b.x, b.z, b.y) < ENG) K.f = max(K.f, w.t + 8); continue; } // erst ganz hinaus
      const s = trifft(a, b.x, b.z, b.y, b.n && u.id < b.c.id); if (!b.n || b.hof || durch(w, b.c, a)) { if (s) { if (s <= 2) { stop = 1; vor = b; } if (!um || s < um.s) um = { s, b }; } continue; }
      const t = trifft(b, a.x, a.z, a.y, b.c.id < u.id), ich = u.id > b.c.id; // wer später kam, weicht
      if (s && t) { if (ich) { stop = 1; vor ||= b; if (K?.l >= w.t - 1 && w.t - K.t > 12 && !um) um = { s, b }; } else { if (s <= 2) { stop = 1; vor = b; } if (!um || s < um.s) um = { s, b }; } }
      else if (s) { const m = zugleich(a, b); if (s <= 2 || m && m <= 4) { stop = 1; vor = b; } } else if (!t) { const m = zugleich(a, b); if (m && m <= 7 && ich) { stop = 1; vor ||= b; } }
    }
    if (a.hof && !(um && !um.b.n)) { stop = 1; vor = a.hof; um = null; }
    const neu = w.t - (K?.u ?? -999) >= RUHE; if (neu && u.u === 'civ' && (um || stop) && andererPlatz(w, u)) { u.kar = { ...K, u: w.t }; halten(u); continue; }
    if (um && neu && (u.kar = { ...K, u: w.t }, umweg(w, u, um.b))) { halten(u); continue; } if (!stop) continue;
    const k = u.kar ||= {}; const laedt = vor?.c && (!vor.c.path || vor.c.kar?.b && vor.c.kar.l >= w.t - 1 || vor === a.hof && bleibt(vor, halt(u))) ? 1 : 0; if (!(w.t - k.l <= 20) || k.b && !laedt) k.t = w.t; k.b = laedt; k.l = w.t; if (k.v) k.v = 0; const Z = u.u === 'civ' ? halt(u) : null, steckt = vor && abstand(a.x, a.z, a.y, vor.x, vor.z, vor.y) < ENG - 0.15 && !(Z && vor.n && abstand(vor.x, vor.z, vor.y, ...Z) < ENG); /* hielte er dann in ihm, fährt der andere zuerst */ const g = vor?.c?.kar; // geht der andere gerade rückwärts, ist gleich Platz
    if (!(g?.r > 0) && w.t - k.t > (steckt ? 15 : laedt ? LADEZEIT : vor?.c?.id < u.id ? FEST + 25 : FEST)) { k.f = w.t + 60; k.w = vor?.c?.id || 0; continue; } halten(u);
    // Stehen sich zwei gegenüber und keiner kommt vorbei, tritt der Ochse ein paar Schritte zurück: erst der, der weichen soll, sonst der andere
    if (!(k.r > 0) && !(g?.r > 0) && g?.l >= w.t - 1 && w.t - k.t > (u.id > vor.c.id ? 10 : 22) && hinten(w, a)) k.r = ZURUECK;
    else if (!(k.r > 0) && C.some(b => b.c.kar?.v === u.id && b.c.kar.l >= w.t - 1 && w.t - b.c.kar.t > 10) && hinten(w, a)) k.r = ZURUECK; // er wartet selbst, und ein anderer kann seinetwegen nicht wenden
  }
}
const ZURUECK = 26, TRITT = 0.05; // so viele Takte und so weit je Takt geht es rückwärts
// Ist hinter ihm Platz, für Achse und Kasten?
function hinten(w, a, weit = 0.6) { const s = sin(a.y), c = cos(a.y), ok = d => w.inside(a.x - s * d, a.z - c * d, 2) && w.nav.solid[w.idx(a.x - s * d, a.z - c * d)] === 0; if (!ok(HECK + weit) || !ok(HECK)) return false; for (const L of [C, Q]) for (const b of L) if (b !== a) { const d = abstand(a.x - s * weit, a.z - c * weit, a.y, b.x, b.z, b.y); if (d < ENG && d < abstand(a.x, a.z, a.y, b.x, b.z, b.y)) return false; } return true; }
// Er hält ohnehin: Statt zu stehen, geht er rückwärts, gerade wie die Deichsel zeigt. true = getan
export function zurueck(w, u) {
  const k = u.kar; if (!(k?.r > 0)) return false; const y = richtung(u), a = C.find(b => b.c === u); if (!a || !u.path || !hinten(w, a, 0.2)) { k.r = 0; return false; }
  k.r--; k.l = w.t; u.x = u.ox - sin(y) * TRITT; u.z = u.oz - cos(y) * TRITT; u.y = w.hAt(u.x, u.z); u.yaw = u.qx = y; u.qz = 1; u.wz = 0; setAnim(w, u, 'walk'); return true;
}
// Käme einer beim Wenden in einen anderen Karren? (x, z) = Ochse, y = Richtung der Deichsel. Für wendeplan in gasse.js
export function wagenDa(w, u, x, z, y) {
  for (const L of [C, Q]) for (const b of L) { if (b.c === u || abs(b.x - x) > 4 || abs(b.z - z) > 4 || durch(w, u, b)) continue; const v = abstand(u.ox, u.oz, richtung(u), b.x, b.z, b.y); if (v < ENG && (!b.n || u.id < b.c.id)) continue; if (abstand(x, z, y, b.x, b.z, b.y) < min(ENG - 0.04, v - 0.01)) { WER = b.c?.id || 0; return true; } } return false;
}
let WER = 0;
// Dann wartet er mit dem Wenden, bis dort frei ist. false = er wartet schon zu lange
export function wartetBeimWenden(w, u) {
  // Auch beim Wenden gilt die Ladezeit aus begegnen(). Fährt der
  // Vordermann wieder an, braucht er noch Platz zum Ausschwenken.
  const k = u.kar ||= {}, vor = WER && w.unit(WER), laedt = vor && amWerk(vor) ? 1 : 0;
  if (!(w.t - k.l <= 20) || k.b && !laedt) k.t = w.t;
  k.l = w.t; k.v = WER; k.b = laedt;
  if (w.t - k.t > (laedt ? LADEZEIT : FEST)) { k.f = w.t + 60; k.w = WER; return false; }
  gehalten(u); return true;
}
