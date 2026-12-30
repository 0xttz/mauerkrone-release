// Der Stapel wächst dort, wo abgeladen wird. Die Rechnung kennt nur Mengen, auf die neun Stellplätze eines Lagers verteilt sie BuildingView.allocate(). Wer Stein oder Eisen bringt, sucht sich hier den Platz vor sich,
// und was er absetzt, liegt danach genau dort und bleibt, wie es ist: Stein liegt im Lager Quader auf Quader, dieselben wie auf der Halde und auf dem Wagen, zwölf in einer Lage (LAGE).
// Eisen kommt als Erz und liegt lose da. Erst wenn vier Stück beisammen sind und niemand mehr am Stapel steht, liegt dort ein Bündel Barren (ITEMS in models/goods.js).
//
// Über Stein führt fuehren() von Anfang an Buch, über andere Waren, sobald einmal so abgeladen wurde (A.buch): Jeder Platz hat seine Menge u, zusammen genau der Bestand. Alle anderen Waren verteilt allocate wie eh und je.
// Einträge in A = view.alloc.get(partei), A[art]: { s: Haus * 16 + Platz, g: Ware }, mit Buch dazu
//   u   so viele Einheiten liegen hier, höchstens 40
//   a   hier kommt an, was neu ist (ein Platz je Ware)      r   bis zu diesem Takt freigehalten, auch wenn noch nichts darauf liegt
//   o   Seite, von der aus hier abgeladen wird: In jeder Lage kommen erst die hinteren Stücke, dann die vorderen, so reicht er nie über das vordere hinweg. Solche Plätze zeichnet stapel()
//   fest  so viele Bündel sind schon Barren     rund  lag beim ersten Mal schon ein angebrochenes Stück da, wird es weiter als ganzes gezeigt
import { ITEMS } from './models/goods.js';
import { GOODS } from '../data/goods.js';
import { BLD } from '../data/buildings.js';
import { BRUCH } from '../data/gewerke.js';
import { werkform } from './werkstueck.js';
import { hash2 } from '../core/rng.js';

const { max, min, floor, sin, cos, hypot, PI } = Math, WEISS = [1, 1, 1], RAND = 1.5, HAELT = 60, WAECHST = 3; // so tief ins Lager reicht jemand vom Rand aus: nur die vordere Reihe. Takte, die ein Platz freigehalten wird und die ein neues Stück braucht, bis es steht
const _m = new Float32Array(16), klemm = t => max(0, min(1, t)), weich = t => { t = klemm(t); return t * t * (3 - 2 * t); };
// Reihenfolge der zehn Stücke, von der Seite (lx, lz) des Stapels gesehen, auf die er zugeht
const REIHE = new Map(), reihe = (g, o) => { let R = REIHE.get(g + o); if (!R) { const [lx, lz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][o], at = ITEMS[g].at, tief = k => { const p = at(k); return Math.round((p[0] * lx + p[2] * lz) * 10); }; R = []; for (let k = 0; k < 10;) { const y = at(k)[1], L = []; while (k < 10 && at(k)[1] === y) L.push(k++); R.push(...L.sort((a, b) => tief(b) - tief(a) || a - b)); } REIHE.set(g + o, R); } return R; };
// Steine einer Lage: vier nebeneinander, drei hintereinander, mit einem Fingerbreit Luft. Die Lagen liegen quer versetzt aufeinander, abgelegt wird von der Seite o aus erst hinten, dann vorn
const [SB, SH, ST] = BRUCH.stein, LAGE = 12, QUER = SB + 0.012, LAENGS = ST + 0.012, HALB = [2 * QUER, 1.5 * LAENGS], lagen = [0, 1, 2, 3].map(o => { const [lx, lz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][o], L = Array.from({ length: LAGE }, (_, k) => [(k % 4 - 1.5) * QUER, (floor(k / 4) - 1) * LAENGS]); return L.sort((a, b) => Math.round(((b[0] - a[0]) * lx + (b[1] - a[1]) * lz) * 50) || (a[0] - b[0]) * Math.abs(lz) + (a[1] - b[1]) * Math.abs(lx)); });
const steinplatz = (k, o) => { const l = floor(k / LAGE), [x, z] = lagen[o][k % LAGE]; return [x + (l % 2 ? 0.02 : -0.02) + (hash2(k, 3, 1) - 0.5) * 0.008, l * (SH + 0.002), z + (hash2(k, 7, 1) - 0.5) * 0.008, (hash2(k, 9, 2) - 0.5) * 0.05]; };
export const quader = g => g === 'stone'; // bleibt im Lager, wie es gebracht wird
const ganz = v => floor(v + 1e-6), summe = L => L.reduce((n, e) => n + e.u, 0);
function anlegen(A, L, g, menge) { // aus den Stücken von allocate werden Einheiten
  (A.buch ||= new Set()).add(g); A.stand ||= {}; A.stand[g] = menge; const M = L.filter(e => e.g === g); for (const e of M) e.u = (A.map.get(e.s)?.n || 0) * 4; let zu = summe(M) - menge; for (let i = M.length - 1; i >= 0 && zu > 0; i--) { const n = min(zu, M[i].u); M[i].u -= n; zu -= n; }
}
export const buchen = (A, kind, alt, goods) => { if (GOODS.stone.s === kind && goods.stone > 0 && !A.buch?.has('stone')) anlegen(A, alt, 'stone', ganz(goods.stone)); };
// Verteilt den Bestand auf die Plätze einer Ware mit Buch. frei: freie Plätze, davon bleiben rest für andere Waren
export function fuehren(A, alt, g, goods, frei, rest, jetzt) {
  const L = alt.filter(e => e.g === g && frei.has(e.s)), menge = ganz(goods[g]); let d = menge - summe(L); A.stand[g] = menge; const bald = e => e.r > jetzt;
  if (d > 0) for (const e of [...L].sort((p, q) => (q.a || 0) - (p.a || 0))) { if (e === A.rueckt?.von) continue; const n = min(d, 40 - e.u); e.u += n; d -= n; }
  if (d < 0) for (const e of [...L].sort((p, q) => bald(p) - bald(q) || p.u - q.u)) { const n = min(-d, e.u); e.u -= n; d += n; } // geholt wird zuerst von den kleinen Stapeln
  for (const e of L) frei.delete(e.s); if (d > 0) for (const s of [...frei]) { if (d <= 0 || frei.size <= rest) break; const n = min(d, 40); L.push({ s, g, u: n }); frei.delete(s); d -= n; }
  const da = []; for (const e of L) { if (e.u > 0) A.map.set(e.s, e.o === undefined && !quader(g) ? { g, n: Math.ceil(e.u / 4) } : { g, n: Math.ceil(e.u / 4), e }); if (e.u > 0 || bald(e)) da.push(e); else frei.add(e.s); } return da;
}

// Welcher Platz nimmt auf, was jemand am Rand bei (x, z) absetzt? (nx, nz) zeigt vom Rand ins Lager, quer: so weit nach links und rechts, menge: so viel muss noch darauf passen. Ein begonnener Stapel geht einem freien Platz vor
// Rückgabe { s, b, i, n: so viele Einheiten liegen dort schon } oder null, wenn die vordere Reihe voll ist oder anderen Waren gehört
export function stellplatz(view, w, pl, g, b, x, z, nx, nz, quer, menge = 1) {
  const kind = GOODS[g]?.s, A = view.alloc.get(pl), L = A?.[kind]; if (!L || !ITEMS[g] || !b) return null; if (!A.buch?.has(g)) anlegen(A, L, g, ganz(w.pl[pl].goods[g])); const r = view.record(b);
  let best = -1, wert = Infinity, e = null, luft = 0; const vorn = []; r.slots.forEach((q, i) => { const s = b.id * 16 + i, da = L.find(k => k.s === s), X = q[0] - x, Z = q[2] - z, tief = X * nx + Z * nz, seit = Math.abs(X * nz - Z * nx); if (tief < 0 || tief > RAND || seit > quer) return; vorn.push([s, da]); if ((da && (da.g !== g || da.u + (da.rund || 0) + menge > 40 || da === A.rueckt?.von)) || A.rueckt?.nach.s === s) return; luft += da ? 40 - da.u : 40; const v = seit - (da ? 5 : 0); if (v < wert) { wert = v; best = i; e = da || null; } });
  if (luft < 16) platzSchaffen(A, L, g, b, r, vorn, w.t);
  if (best < 0) return null; const s = b.id * 16 + best;
  if (!e) { let leer = -L.length; for (const q of w.blds) if (q.pl === pl && q.prog >= 1 && BLD[q.t].store === kind) leer += view.record(q).slots.length; if (leer < 2) return null; L.push(e = { s, g, u: 0 }); } // der letzte leere Platz bleibt für eine Ware, die es noch nicht gibt
  if (e.o === undefined) e.rund = quader(g) ? 0 : (4 - e.u % 4) % 4; for (const k of L) if (k.g === g) k.a = 0; e.a = 1; e.r = w.t + HAELT;
  const n = e.u + e.rund, lx = nx * r.c - nz * r.s, lz = nx * r.s + nz * r.c, q = A.map.get(s); if (quader(g) ? n % LAGE === 0 : e.o === undefined || !n) e.o = Math.abs(lx) > Math.abs(lz) ? (lx > 0 ? 0 : 2) : lz > 0 ? 1 : 3; if (q) q.e = e;
  if (quader(g)) { const at = r.slots[best], [a, b1] = [steinplatz(n, e.o ??= 1), steinplatz(min(39, n + min(4, menge) - 1), e.o)], x = (a[0] + b1[0]) / 2, z = (a[2] + b1[2]) / 2; return { s, b, i: best, n, o: e.o, unten: n < LAGE, halb: (Math.abs(lx) > Math.abs(lz) ? HALB[0] : HALB[1]) + 0.02, mitte: [at[0], at[2]], p: [at[0] + x * r.c + z * r.s, at[2] - x * r.s + z * r.c] }; }
  const k = reihe(g, e.o)[min(9, floor(n / 4))], p = ITEMS[g].at(k), at = r.slots[best]; return { s, b, i: best, n, o: e.o, unten: p[1] < 0.05, p: [at[0] + p[0] * r.c + p[2] * r.s, at[2] - p[0] * r.s + p[2] * r.c] }; // p: dort steht gleich das nächste Stück
}
// Vorn wird es eng: Ein voller Stapel, sonst die kleinste andere Ware, rückt Stück für Stück nach hinten auf einen freien Platz desselben Lagers. Die Hofleute stapeln um, ehe der nächste Karren kommt
function platzSchaffen(A, L, g, b, r, vorn, jetzt) {
  if (A.rueckt || vorn.some(([, e]) => !e)) return; const belegt = new Set(vorn.map(v => v[0])); let nach = -1; for (let i = r.slots.length - 1; i >= 0; i--) { const s = b.id * 16 + i; if (!belegt.has(s) && !L.some(k => k.s === s)) { nach = s; break; } }
  const alle = vorn.map(v => v[1]).filter(e => !e.a && !(e.r > jetzt)), n = e => A.map.get(e.s)?.n || 0, von = alle.find(e => e.g === g && e.u >= 37) || alle.sort((p, q) => n(p) - n(q))[0]; if (nach < 0 || !von) return;
  if (von.u === undefined) von.c = max(1, n(von)); A.rueckt = { kind: GOODS[g].s, t: jetzt, von, nach: von.u === undefined ? { s: nach, g: von.g, c: 0 } : { s: nach, g: von.g, u: 0 } };
}
// Bei jedem Verteilen ein Stück. c: so hoch bleibt der Stapel einer Ware ohne Buch
export function umstapeln(A, kind, L, free) {
  const q = A.rueckt; if (!q || q.kind !== kind) return; const { von, nach } = q, neu = !L.includes(nach); if (!L.includes(von) || von.a || von.r > q.t || !free.has(nach.s) || (neu && ((nach.c || nach.u) || L.some(k => k.s === nach.s)))) { A.rueckt = null; return; }
  if (neu) L.splice(L.indexOf(von), 0, nach); let fertig; if (von.u === undefined) { nach.c++; fertig = --von.c < 1; } else { const n = min(von.u, von.u % 4 || 4); nach.u += n; von.u -= n; fertig = von.u < 1; } if (fertig) { L.splice(L.indexOf(von), 1); delete nach.c; A.rueckt = null; }
}

// Einheit k auf einem Platz: [x, y, z, Drehung] in Weltkoordinaten. Vier liegen als eine Lage, wo gleich das nächste Stück steht
export function liegeplatz(view, b, i, g, k, o) {
  const r = view.record(b), at = r.slots[i]; if (quader(g)) { const [x, y, z, a] = steinplatz(k, o ?? 1); return [at[0] + x * r.c + z * r.s, at[1] + y, at[2] - x * r.s + z * r.c, a + r.yaw]; }
  const [x, y, z, a = 0] = ITEMS[g].at(reihe(g, o)[min(9, floor(k / 4))]), j = k % 4, w = g === 'iron' ? 0.11 : 0.1, X = x + (j % 2 ? w : -w) * cos(a) + (j > 1 ? 0.085 : -0.085) * sin(a), Z = z - (j % 2 ? w : -w) * sin(a) + (j > 1 ? 0.085 : -0.085) * cos(a);
  return [at[0] + X * r.c + Z * r.s, at[1] + y, at[2] - X * r.s + Z * r.c, a + r.yaw];
}
// Ein Stein, oder das Erz für ein Eisen (drei Brocken). r: Maß
export function einzeln(view, g, x, y, z, a, k, r = 1) {
  if (g !== 'iron') { stueck(view, 'stein', x, y, z, a, r, hash2(k, 5, 3)); return; }
  for (let i = 0; i < 3; i++) { const b = a + i * 2.1 + k; stueck(view, i ? 'brocken' : 'brocken2', x + sin(b) * 0.045, y - 0.01, z + cos(b) * 0.045, b, (0.12 + 0.012 * i) * r, hash2(k, i, 3)); }
}
function stueck(view, name, x, y, z, a, r, rnd) { const m = _m, c = cos(a) * r, s = sin(a) * r; m[0] = c; m[1] = 0; m[2] = -s; m[4] = 0; m[5] = r; m[6] = 0; m[8] = s; m[9] = 0; m[10] = c; m[12] = x; m[13] = y; m[14] = z; view.siteProp('fuhre-' + name, () => werkform(name)).putM(m, WEISS, 1, 0, rnd); }

// Zeichnet den Stapel, auf den gerade abgeladen wird (buildings.js, goods): volle Stücke, das jüngste setzt sich eben, darauf einzeln, was noch kein ganzes ist
// Verteilt wird nur alle drei Takte, gezählt in jedem Bild: Was seither dazukam, liegt schon auf dem Platz mit a, außer es ist noch in der Luft
const jetztDa = (view, b, e, T) => max(0, min(40, e.u + (e.rund || 0) + (e.a ? max(0, ganz(view.world.pl[b.pl].goods[e.g]) - view.alloc.get(b.pl).stand[e.g]) : 0) - schwebt(e.s, T)));
export function stapel(view, b, i, q) {
  const e = q.e, g = q.g, T = view.world.t + (view.alpha || 0), n = jetztDa(view, b, e, T); if (quader(g)) { for (let k = 0; k < n; k++) { const [x, y, z, a] = liegeplatz(view, b, i, g, k, e.o); einzeln(view, g, x, y, z, a, k); } return; }
  let voll = floor(n / 4); if (e.fest === undefined || voll < e.fest) e.fest = voll; else if (voll > e.fest) { const at = view.record(b).slots[i]; if (!view.world.some(at[0], at[2], 2.8, q => q.u === 'civ' && !q.inside && (q.kind === 'oxcart' || hypot(q.x - at[0], q.z - at[2]) < 1.5))) e.fest = voll; } voll = e.fest; // solange jemand am Stapel steht, bleibt das Erz, wie er es hingelegt hat
  if (e.voll === undefined || voll < e.voll || T < e.t) e.voll = e.ab = voll; else if (voll > e.voll) { e.ab = T - e.sah < 6 ? e.voll : voll; e.voll = voll; e.t = T; } e.sah = T;
  const r = view.record(b), at = r.slots[i], I = ITEMS[g], f = weich((T - (e.t ?? -99)) / WAECHST), R = reihe(g, e.o), G = view.heap(g, 0, at, r);
  for (let k = 0; k < voll; k++) { const p = I.at(R[k]), a = (p[3] || 0) + r.yaw, s = k < e.ab ? 1 : 0.72 + 0.28 * f; G.put(at[0] + p[0] * r.c + p[2] * r.s, at[1] + p[1], at[2] - p[0] * r.s + p[2] * r.c, cos(a), sin(a), WEISS, 1, 0, hash2(R[k], at[0] * 10 | 0, 7), s); }
  for (let k = voll * 4; k < n; k++) { const [x, y, z, a] = liegeplatz(view, b, i, g, k, e.o); einzeln(view, g, x, y, z, a, k); }
}

// ---------- Vom Mann auf den Stapel ----------
const GLEITET = 3, RUTSCHT = 5, LIEGT = 300; // Takte, bis ein abgesetzter Stein liegt. Von der gekippten Kraxe rutscht er etwas weiter und braucht länger. Ist vorn nirgends Platz, bleibt er so lange am Rand liegen, wo er abgesetzt wurde, dann ist er weggeräumt
// Was jemand gerade ablädt: { w, g, n, S: Platz oder null, gebucht: () => steht es schon im Bestand?, t: Takt des Loslassens oder null, von: k => [x, y, z, Drehung] }. Solange es in der Luft ist, zählt es am Stapel nicht mit
const ABWURF = [];
const schwebt = (s, T) => { let n = 0; for (const q of ABWURF) if (q.S?.s === s && (q.t === null || T - q.t < q.dauer) && q.gebucht()) n += q.n; return n; };
export function abladen(q) { q.dauer ??= GLEITET; q.t = null; q.seit = q.w.t; ABWURF.push(q); return q; }
export const gekippt = q => abladen({ ...q, dauer: q.S && Math.hypot(q.S.p[0] - q.x, q.S.p[1] - q.z) > 0.6 ? RUTSCHT : GLEITET });
export function gleiten(view, w, T) {
  for (let i = ABWURF.length - 1; i >= 0; i--) {
    const q = ABWURF[i], t = q.t === null ? 0 : T - q.t; if (q.w !== w || t < 0 || t >= (q.S ? q.dauer : LIEGT) || (q.t === null && (w.t - q.seit > 30 || w.t < q.seit))) { ABWURF.splice(i, 1); continue; } if (q.t === null) continue;
    for (let k = 0; k < q.n; k++) {
      const [x, y, z, a] = q.von(k); if (!q.S) { einzeln(view, q.g, x, y, z, a, k, klemm((LIEGT - t) / 12)); continue; }
      const [X, Y, Z, A] = liegeplatz(view, q.S.b, q.S.i, q.g, q.S.n + k, q.S.o), f = weich((t - 0.12 * k) / (q.dauer - 0.6)); let d = (A - a) % PI; if (d > PI / 2) d -= PI; if (d < -PI / 2) d += PI; einzeln(view, q.g, x + (X - x) * f, y + (Y - y) * f + 0.05 * sin(PI * f), z + (Z - z) * f, a + d * f, q.S.n + k);
    }
  }
}
export const amBoden = (x, y, z, a) => k => [x + (k % 2 - 0.5) * 0.19 * cos(a) + (k & 4 ? 0.15 * sin(a) : 0), y + (k >> 1 & 1) * 0.097, z - (k % 2 - 0.5) * 0.19 * sin(a) + (k & 4 ? 0.15 * cos(a) : 0), a]; // kleiner Stoß am Rand
// Für die Prüfung: So viele Einheiten liegen zum Takt T auf Platz i, und so viele gleiten eben dorthin
export function zuSehen(view, w, b, i, g, T) { const s = b.id * 16 + i, q = view.alloc.get(b.pl)?.map.get(s), da = q?.g === g ? (q.e ? jetztDa(view, b, q.e, T) : min(40, q.n * 4)) : 0; let n = 0; for (const k of ABWURF) if (k.S?.s === s && k.t !== null && T - k.t < k.dauer) n += k.n; return [da, n]; }
