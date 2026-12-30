// Belagerung im Zustand der Welt: Schutt unter gefallenen Mauern, Torflügel mit eigener Haltbarkeit, frische Wunden und die Lage aus Sicht eines Burgherrn.
// Rein rechnerisch und als JSON speicherbar. Alle Felder dürfen in alten Spielständen fehlen (laden() füllt sie auf). Vertrag und Drehbuch: docs/BELAGERUNG.md
import { BLD, WALL_BY_K } from '../data/buildings.js';
import { plattform, schutthoehe } from '../data/turmformen.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { friede } from './schonzeit.js';
import { SCHLACHT } from '../data/schlacht.js';
import { hash2 } from '../core/rng.js';
import { NO_DECK } from './nav.js';
import { hyp } from './unit.js';
import { nodeOf, setAnim, slide, bleibt, TUT } from './move.js';
import { folgen } from './besatzung.js';
import { heimPlan, torGesperrt } from './heimweg.js';
import { leibwehr } from './leibwehr.js';
import { verbandVon } from './verband.js'; // im Fähnlein trägt der Verband den Befehl, nicht der Mann
import { orderUnits, slotFor, goNode, face, selfDefence } from './army.js';
import { einrichten, werke, bauzug, waffe, merke, waffenOrt, imGehen, ausweichen, punkt, schuttRest, RX, RZ, ZU, WERK } from './flickwerk.js';

// ---------- Schadensstufen, gemeinsam für Simulation und Darstellung ----------
export const STUFEN = [0.8, 0.5, 0.22];  // 0 heil, 1 angeschlagen, 2 aufgerissen, 3 kurz vor dem Fall
export const stufe = f => (f > STUFEN[0] ? 0 : f > STUFEN[1] ? 1 : f > STUFEN[2] ? 2 : 3);
export const FLUEGEL = { gateWood: 240, gate1: 900, gate2: 1500 }; // Haltbarkeit der Torflügel, unabhängig vom Mauerwerk des Torhauses

// ---------- Schutt: w.schutt[i] = Höhe in Hundertsteln, w.schuttK[i] & 3 = 1 Holz, 2 Stein, w.schuttK[i] & 4 = Bruchstelle (genau hier stand die Mauer, der Turm, das Tor oder das Haus), & 8 = dort stand ein Haus, also keine Lücke in der Mauer ----------
const B = t => { t = Math.abs(t); return t < 0.5 ? 0.75 - t * t : t < 1.5 ? 0.5 * (1.5 - t) * (1.5 - t) : 0; }; // quadratischer B-Spline: benachbarte Haufen gehen glatt ineinander über
export const HOCH = 1; // Figuren stehen auf den Schuttbergen, die js/render/bresche.js zeichnet
export function schuttAt(w, x, z) { // Höhe des Schutts über dem Boden an jeder Stelle; w.hAt() rechnet ihn schon mit ein
  if (!HOCH || !w._sn) return 0; const N = w.N, a = x | 0, c = z | 0; if (a < 1 || c < 1 || a >= N - 1 || c >= N - 1 || !w._sm[c * N + a]) return 0;
  const S = w.schutt, fx = x - a - 0.5, fz = z - c - 0.5; let h = 0; for (let j = -1; j < 2; j++) { const k = B(j - fz), o = (c + j) * N + a; if (k) h += k * (S[o - 1] * B(-1 - fx) + S[o] * B(-fx) + S[o + 1] * B(1 - fx)); } return h * 0.01;
}
function maske(w, i) { const N = w.N; for (const m of [0, 1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) { const j = i + m; if (j < 0 || j >= N * N) continue; let v = 0; for (const q of [0, 1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1]) if (w.schutt[j + q]) v = 1; w._sm[j] = v; } }
function setz(w, i, h, k) { h = Math.max(0, Math.min(220, Math.round(h))); const o = w.schutt[i]; if (o === h) return; w.schutt[i] = h; w.schuttK[i] = h ? k || w.schuttK[i] || 2 : 0; w._sn += (h ? 1 : 0) - (o ? 1 : 0); maske(w, i); w.nav.initTile(i); w.nav.refresh(i); }
const frei = (w, i) => !w.wk[i] && !w.occ[i] && w.moat[i] !== 2;
const lege = (w, x, z, h, k, stelle = 0) => { if (!w.inside(x, z, 2)) return; const i = z * w.N + x; if (!frei(w, i) || h < 2) return; const o = w.schuttK[i], m = (k === 2 || h > w.schutt[i] ? k : o & 3) | (stelle ? 4 | (stelle & 8) : o & 12); setz(w, i, Math.max(w.schutt[i] + h * 0.55, h), m); w.schuttK[i] = m; w.trail[i] = Math.max(w.trail[i], 215); };
export function neu(w) { const S = w.N * w.N; w.schutt = new Uint8Array(S); w.schuttK = new Uint8Array(S); w._sm = new Uint8Array(S); w._sn = 0; w.wund = []; w.notbau = []; w.nachbau = []; w.ausfall = []; w.naht = {}; } // leerer Zustand einer neuen Welt
export function laden(w, d) { neu(w); if (d.schutt) { w.schutt = d.schutt; w.schuttK = d.schuttK || new Uint8Array(w.N * w.N).fill(2); for (let i = 0; i < w.schutt.length; i++) if (w.schutt[i]) { w._sn++; maske(w, i); } } w.wund = d.wund || []; w.notbau = d.notbau || []; w.nachbau = d.nachbau || []; w.ausfall = d.ausfall || []; w.naht = d.naht || {}; } // vor dem Aufbau des Wegenetzes aufrufen
export const bruchstelle = (w, x, z, h = 110) => lege(w, x, z, h, 2, 1); // offene Stelle von Anfang an, lässt sich flicken
export function schuttWeg(w, i) { if (w.schutt[i]) { setz(w, i, 0); const x = i % w.N, z = (i / w.N) | 0; w.emit('schutt', { r: [x - 2, z - 2, x + 2, z + 2] }); } } // hier wird gebaut
// Was unter und an einer Kachel war, für das Zurücknehmen: [Naht, Schutt, Art]. Ohne beides null
export const stelleVon = (w, i) => (w.naht[i] || w.schutt[i] ? [w.naht[i] || 0, w.schutt[i], w.schuttK[i]] : null);
export function stelleZurueck(w, i, q) { if (!q) return; if (q[0] && w.wk[i]) w.naht[i] = q[0]; if (q[1] && !w.occ[i] && w.moat[i] !== 2) { setz(w, i, q[1], q[2]); w.schuttK[i] = q[2]; const x = i % w.N, z = (i / w.N) | 0; w.emit('schutt', { r: [x - 2, z - 2, x + 2, z + 2] }); } if (w.wk[i]) w.emit('wall', { x: i % w.N, z: (i / w.N) | 0 }); }
// Eine Mauer entsteht: Steht sie auf einer Bruchstelle oder ersetzt sie ein Bohlwerk, bleibt die geflickte Stelle zu sehen (js/sim/flickwerk.js)
export function nahtMauer(w, i) { const q = w.notbau.find(q => q.i === i), n = w.naht[i] || (q?.p > 0.15 && q.d !== undefined ? q.d + 1 : 0); if (n || (w.schutt[i] && (w.schuttK[i] & 12) === 4)) w.naht[i] = n >= ZU ? n : ZU + (n || 0); }
export function schuttMauer(w, i, k) { // eine Mauerkachel ist gefallen: Haufen auf der Kachel, Ausläufer auf den freien Nachbarn
  const N = w.N, x = i % N, z = (i / N) | 0, h = [0, 26, 64, 116][k] || 60, art = k === 1 ? 1 : 2; lege(w, x, z, h * (0.9 + 0.2 * hash2(x, z, 501)), art, 1);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) lege(w, x + a, z + b, h * (0.2 + 0.24 * hash2(x + a, z + b, 503)), art); w.emit('schutt', { r: [x - 3, z - 3, x + 3, z + 3], neu: 1 });
}
// Aus Stein? Die Bauten der Marienburg haben keine Baukosten und sagen es selbst, die Hauptburg ist es ab der ersten Ausbaustufe
export const massiv = b => { const d = BLD[b.t]; return !!d.massiv || (d.cost?.stone || 0) > 8 || (b.t === 'keep' && b.lvl > 0); };
// Wo stand wirklich etwas? Bei Feldern, Gärten und Weiden nur auf den Kacheln aus walk, bei 'open' und am Gänseteich nirgends
const stand = (w, b, i) => { const d = BLD[b.t], W = d.walk; if (W === 'open' || d.teich) return false; if (!Array.isArray(W)) return true; const [a, c] = w.localTile(b, i); return W.some(r => a >= r[0] && c >= r[1] && a <= r[2] && c <= r[3]); };
export function kern(w, b) { let r = null; for (const i of w.tiles(b)) if (stand(w, b, i)) { const x = i % w.N, z = (i / w.N) | 0; r ||= [x, z, x + 1, z + 1]; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], z); r[2] = Math.max(r[2], x + 1); r[3] = Math.max(r[3], z + 1); } return r; } // [x0, z0, x1, z1] oder null
export function schuttBau(w, b, dir = [0, 0]) { // ein Turm, Tor oder Haus ist eingestürzt; dir = Fallrichtung
  const d = BLD[b.t]; if (d.walk === 'open' || d.teich || Array.isArray(d.walk)) for (const i of w.tiles(b)) if (frei(w, i)) w.trail[i] = Math.max(w.trail[i], 150); // zertrampelter Acker, der langsam wieder zuwächst
  const offen = Array.isArray(d.walk), art0 = d.tower || d.gate ? 1 : 8, stein = massiv(b), H = plattform(b) || 2.2, top = stein ? schutthoehe(b.t, H) : Math.min(58, 16 + H * 9), art = stein ? 2 : 1, R = stein ? 2 : 1;
  for (let z = b.z - R; z < b.z + b.d + R; z++) for (let x = b.x - R; x < b.x + b.w + R; x++) {
    const ex = Math.max(b.x - x, x - b.x - b.w + 1, 0), ez = Math.max(b.z - z, z - b.z - b.d + 1, 0), e = Math.max(ex, ez), q = hash2(x, z, 505); if (e ? offen || d.walk === 'open' || d.teich : !stand(w, b, z * w.N + x)) continue; let h;
    if (!e) { const rand = Math.min(x - b.x, b.x + b.w - 1 - x, z - b.z, b.z + b.d - 1 - z); h = top * (0.74 + 0.13 * Math.min(2, rand)) * (0.84 + 0.32 * q); if (d.gate) { const [lx, lz] = w.localTile(b, z * w.N + x); if (d.gate.pass.some(p => p[0] === lx && p[1] === lz)) h *= 0.42; } }
    else { const ux = x + 0.5 - b.cx, uz = z + 0.5 - b.cz, l = hyp(ux, uz) || 1, k = (ux * dir[0] + uz * dir[1]) / l; h = top * (e === 1 ? 0.34 : 0.13) * (0.5 + 0.9 * q) * (1 + 0.95 * k); if (e === 2 && ex && ez) h *= 0.4; }
    lege(w, x, z, h, art, e ? 0 : art0);
  } w.emit('schutt', { r: [b.x - 4, b.z - 4, b.x + b.w + 4, b.z + b.d + 4], neu: 1 });
}
// wohin kippt es? Zur Seite, von der die meisten Feinde kommen
export function fallrichtung(w, x, z, pl) { let a = 0, b = 0; w.forNear(x, z, 34, u => { if (u.mil && w.foe(u.pl, pl)) { const q = hyp(u.x - x, u.z - z) + 2, k = (UNITS[u.u]?.engine ? 6 : 1) / q; a += (u.x - x) / q * k; b += (u.z - z) / q * k; } }); const l = hyp(a, b); return l > 1e-6 ? [a / l, b / l] : [0, 0]; }

// ---------- Wunden: wo wurde gerade getroffen? Gebündelt je drei Kacheln, verjährt nach 25 Sekunden ----------
export function wunde(w, x, z, pl, by, k, dmg = 0) { const L = w.wund, q = L.find(q => q.pl === pl && q.k === k && Math.abs(q.x - x) < 2.6 && Math.abs(q.z - z) < 2.6); if (q) { q.t = w.t; q.n++; q.d += dmg; q.by = by; q.x += (x - q.x) * 0.3; q.z += (z - q.z) * 0.3; } else { L.push({ x, z, t: w.t, t0: w.t, n: 1, d: dmg, pl, by, k }); if (L.length > 48) L.shift(); } }

// Das Tor ist auf: Wer mit dem Widder davorsteht, zieht ihn zurück und zur Seite, damit der Sturm durchkann. [ax, az] zeigt vom Tor weg
function weiche(w, x, z, ax, az, pl) {
  const da = []; for (const u of w.near(x, z, 5)) if (u.u === 'ram' && u.hp > 0 && !u.o && u.cw?.length && w.foe(u.pl, pl)) {
    let best = -1, bk = 1e9; for (const r of [3, 4, 5, 6.5]) for (const q of [3.5, -3.5, 5, -5]) { const X = (x + ax * r + az * q) | 0, Z = (z + az * r - ax * q) | 0, i = Z * w.N + X; if (!w.inside(X, Z, 3)) continue; let frei = 1; for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) { const j = i + c * w.N + a; if (w.occ[j] || w.wk[j] || w.moat[j] === 2) frei = 0; } if (!frei || da.some(p => hyp(p[0] - X, p[1] - Z) < 3) || !w.nav.reach(w.idx(u.x, u.z), i, u.pl)) continue;
      const k = r * 1.4 + Math.abs(q) + Math.abs((u.x - x) * az - (u.z - z) * ax - q) * 0.5 + w.near(X + 0.5, Z + 0.5, 2).length * 0.4; if (k < bk) { bk = k; best = i; } }
    if (best >= 0) { u.o = { k: 'move', n: best, weich: 1 }; u.path = null; u.stk = 0; da.push([best % w.N, (best / w.N) | 0]); } }
}

// ---------- Torflügel: g.hp / g.mhp, g.br = 1 aufgebrochen, g.rg = Rest der Verrammelung 0..1 ----------
export function torHp(w, b) { const g = b.gate; if (!g) return null; const m = Math.round((FLUEGEL[b.t] || 600) * (w.pl[b.pl]?.guilds.masons ? 1.25 : 1)); if (g.mhp === undefined) { g.mhp = g.hp = m; g.br = 0; g.rg = 0; } else if (g.mhp !== m) { g.hp *= m / g.mhp; g.mhp = m; } return g; } // der Meisterbrief der Steinmetze gilt auch für Flügel, die schon Schaden hatten
export const torHeil = (w, b) => { const g = torHp(w, b); if (!g) return; g.hp = g.mhp; g.rg = 0; if (g.br) { g.br = 0; if (g.cap < 0) g.m = 0; w.nav.reset(); w._br?.clear(); w.emit('tor', { b: b.id, was: 'heil' }); } };
export const torKaputt = b => !!b.gate && b.gate.mhp !== undefined && (b.gate.br || b.gate.hp < b.gate.mhp - 0.5);

// Torflügel und Bauwerk werden getrennt aufgerundet und in einem Auftrag bezahlt.
// Auch für die Vorschau. torHp würde ältere Spielstände schon beim Ansehen verändern.
export function repKosten(b) {
  const tor = torKaputt(b), cost = {};
  if (!tor && b.hp >= b.mhp - 0.5) return cost;
  if (tor) cost.wood = Math.ceil(12 * (1 - b.gate.hp / b.gate.mhp));
  const f = (1 - b.hp / b.mhp) * 0.6;
  for (const [g, n] of Object.entries(BLD[b.t].cost)) {
    if (g !== 'wood' && g !== 'stone') continue;
    const betrag = Math.ceil(n * f);
    if (betrag) cost[g] = (cost[g] || 0) + betrag;
  }
  if (b.t === 'keep') cost.stone = Math.ceil(60 * f);
  return cost;
}

export function hitTor(w, b, dmg, by = -1, e = 0) { // Schlag gegen den Flügel. true = jetzt ist er offen
  const g = torHp(w, b); if (!g || g.br || b.gone) return false; if (g.rg > 0) { const k = Math.min(g.rg, dmg / (g.mhp * 0.45)); g.rg -= k; if (g.rg < 0.01) g.rg = 0; dmg -= k * g.mhp * 0.45; } g.hp -= dmg; b.hitT = w.t; if (by >= 0) b.hitBy = by; wunde(w, b.cx, b.cz, b.pl, by, 'tor', dmg);
  const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][b.rot & 3], u = e && w.unit(e), s = u && (u.x - b.cx) * dx + (u.z - b.cz) * dz < 0 ? -1 : 1, x = b.cx + dx * s * (b.rot & 1 ? b.w : b.d) / 2, z = b.cz + dz * s * (b.rot & 1 ? b.w : b.d) / 2; // Seite, von der gestoßen wird
  if (g.hp > 0) { if (dmg > 18 || e) w.emit('tor', { b: b.id, was: 'stoss', f: g.hp / g.mhp, x, z, dir: [-dx * s, -dz * s], e }); if (b.pl >= 0 && by >= 0) w.alarm(b.pl, b.cx, b.cz); return false; }
  g.hp = 0; g.br = 1; g.rg = 0; g.open = 1; w.nav.reset(); w._br?.clear(); for (const q of w.units) if (q.o?.k === 'bld' && q.o.id === b.id && w.foe(q.pl, b.pl)) { q.o = q.oq.shift() || null; q.path = null; q.stT = null; }
  weiche(w, x, z, dx * s, dz * s, b.pl); w.emit('tor', { b: b.id, was: 'bruch', f: 0, x, z, dir: [-dx * s, -dz * s], e }); w.sfx('gate_break', x, z); if (b.pl >= 0) w.msg(b.pl, 'torBruch', 3, b.cx, b.cz); if (by >= 0) w.msg(by, 'torOffen', 2, b.cx, b.cz); return true;
}

// ---------- Befehle unter Druck: flicken, ruf, ausfall, riegel ----------
// Vorschau für die Oberfläche liefert immer { ok, why, … } und verändert nichts; brescheCmd führt aus
const no = why => ({ ok: false, why }), HOLZ = 3, MANN = 160, HAND = [1, 0.9, 0.8], AUSFALL = 8, riegelHolz = b => (b.t === 'gateWood' ? 3 : 6); // Holz und Mann-Ticks je Kachel Notschanze, Leistung des 1. bis 3. Mannes an derselben Kachel
const steht = (w, i, pl) => (w.wk[i] ? w.wown[i] === pl : !!(w.occ[i] && w.bld(w.occ[i])?.pl === pl && (BLD[w.bld(w.occ[i]).t].tower || w.bld(w.occ[i]).gate)));
const kampf = u => !!u.mil && u.hp > 0 && !u.rm && !UNITS[u.u].engine && !u.crew && !u.under && u.u !== 'lord' && u.u !== 'hound' && u.u !== 'engineer' && u.u !== 'ladder' && u.u !== 'medic';
const frei_ = (w, u) => kampf(u) && !(u.up && u.st === 'hold') && !(u.o && (u.o.k === 'flick' || u.o.k === 'dig')) && !w.ausfall.some(a => a.ids.includes(u.id));
// Kürzeste Linie durch die Bruchstellen, die zwei stehende Enden wieder verbindet
export function lueckenlinie(w, pl, x, z) {
  const N = w.N, R4 = [1, -1, N, -N], ok = i => (w.schuttK[i] & 12) === 4 && !w.wk[i] && !w.occ[i] && w.moat[i] !== 2; let s = -1, bd = 60; for (let c = -7; c <= 7; c++) for (let a = -7; a <= 7; a++) { const X = (x | 0) + a, Z = (z | 0) + c; if (!w.inside(X, Z, 3)) continue; const i = Z * N + X, d = a * a + c * c; if (d < bd && ok(i)) { bd = d; s = i; } } if (s < 0) return [];
  const C = new Set([s]), Q = [s]; for (let k = 0; k < Q.length && Q.length < 90; k++) for (const m of [...R4, N + 1, N - 1, -N + 1, -N - 1]) { const j = Q[k] + m; if (!C.has(j) && ok(j)) { C.add(j); Q.push(j); } }
  const E = Q.filter(i => R4.some(m => steht(w, i + m, pl))); if (E.length < 2) return E.length ? E : Q.slice(0, 5); const X = i => i % N, Y = i => (i / N) | 0; let a = E[0], b = E[0], m = -1; for (const p of E) for (const q of E) { const d = (X(p) - X(q)) ** 2 + (Y(p) - Y(q)) ** 2; if (d > m) { m = d; a = p; b = q; } }
  const von = new Map([[a, -1]]), F = [a]; for (let k = 0; k < F.length && !von.has(b); k++) for (const d of R4) { const j = F[k] + d; if (C.has(j) && !von.has(j)) { von.set(j, F[k]); F.push(j); } } if (!von.has(b)) return Q.slice(0, 8); const L = []; for (let i = b; i >= 0; i = von.get(i)) L.push(i); return L;
}
export function flickPlan(w, pl, x, z) {
  const p = w.pl[pl], P = { ok: false, why: '', tiles: [], holz: 0, ids: [] }; if (!p) return { ...P, why: 'Kein Spieler' }; const alle = lueckenlinie(w, pl, x, z), frei = alle.filter(i => !w.notbau.some(q => q.i === i)), alt = !frei.length && !w.units.some(u => u.o?.k === 'flick' && u.pl === pl) ? alle.filter(i => w.notbau.some(q => q.i === i && q.pl === pl)) : [], L = alt.length ? alt : frei; /* alt: angefangen und verlassen, es geht dort weiter und kostet nichts mehr */ if (!L.length) return { ...P, why: w.notbau.some(q => q.pl === pl && hyp(q.i % w.N - x, ((q.i / w.N) | 0) - z) < 8) ? 'Hier wird schon geflickt' : 'Hier gibt es nichts zu flicken' };
  const n = alt.length || Math.min(L.length, Math.floor((p.goods.wood || 0) / HOLZ)); P.tiles = L.slice(0, Math.max(1, n)).map(i => [i % w.N, (i / w.N) | 0]); P.holz = alt.length ? 0 : P.tiles.length * HOLZ; const C = w.units.filter(u => u.pl === pl && frei_(w, u)).map(u => [u, hyp(u.x - x, u.z - z) + (UNITS[u.u].rng ? 12 : 0)]).filter(q => q[1] < 55).sort((a, b) => a[1] - b[1] || a[0].id - b[0].id).slice(0, 6); P.ids = C.map(q => q[0].id);
  if (n < 1) return { ...P, why: 'Es fehlt Holz' }; if (!P.ids.length) return { ...P, why: 'Niemand ist frei' }; return { ...P, ok: true };
}
function calledLadder(w, pl, tile) {
  return w.ladders.some(l => l.k === 'ladder' && l.tz * w.N + l.tx === tile && w.foe(l.pl, pl) && steht(w, tile, pl));
}
export function availableForCall(w, u, ladder) {
  if (!frei_(w, u) || u.st === 'hold' || u.vo || u.o?.nach !== undefined || u.oq?.length || u.tb || (u.tg && w.t - (u.ht || -99) < 20)) return false;
  const group = verbandVon(w, u);
  if (group && (group.fest || group.wart || group.q.length || (group.hin && !u.o))) return false;
  // Only free defenders may be reassigned to ladder slots.
  return !ladder || (!u.o && (!group || (group.ph === 'steht' && !group.ziel && !group.zg)));
}
export function rufPlan(w, pl, x, z) {
  if (!w.pl[pl]) return { ...no('Kein Spieler'), ids: [] };
  const R = SCHLACHT.ENGE.NOTRUF, distance = u => hyp(u.x - x, u.z - z), ladder = calledLadder(w, pl, w.idx(x, z)), nah = [], fern = [];
  for (const u of w.units) if (u.pl === pl && u.mil) { const e = distance(u); if (e > 5 && e < R.weit && availableForCall(w, u, ladder) && (e < R.nah || rueckhalt(w, u))) (e < R.nah ? nah : fern).push(u); }
  nah.sort((a, b) => distance(a) - distance(b) || a.id - b.id); const weg = u => distance(u) / UNITS[u.u].spd; fern.sort((a, b) => weg(a) - weg(b) || a.id - b.id); // aus der Ferne kommt, wer am schnellsten da ist
  // Stehen im Umkreis zu wenige Nahkämpfer, kommt der Rückhalt aus dem Hof dazu, auch von der anderen Seite der Burg. Schützen von fernen Mauern bleiben, wo sie sind
  // Es zählt auch mit, wer schon an der Stelle steht oder dorthin läuft: Mehrfaches Rufen leert nicht den Hof. Wer an einer anderen bedrohten Stelle steht, bleibt dort
  const zaehlt = new Set(nah.filter(nahkampf)); for (const u of w.units) if (u.pl === pl && kampf(u) && nahkampf(u) && u.o?.k !== 'flee') { const q = wohin(w, u); if (hyp(q[0] - x, q[1] - z) < R.stelle) zaehlt.add(u); }
  const fehlt = R.mann - zaehlt.size, dazu = []; let haelt = 0;
  if (fehlt > 0 && fern.length) { const ziel = w.nav.nearest(x, z, pl, -1, 4), O = bedroht(w, pl, x, z); for (const u of fern) { if (dazu.length >= fehlt) break; if (O.length && haeltStelle(w, u, O)) { haelt++; continue; } if (ziel < 0 || w.nav.reach(nodeOf(w, u), ziel, pl)) dazu.push(u); } }
  // Wer schon auf der Mauer steht, kämpft oder schießt von dort. Bei zu vielen fallen die fernsten Schützen heraus
  const L = nah.slice(0, R.zahl); for (let i = L.length - 1; i >= 0 && L.length + dazu.length > R.zahl; i--) if (!nahkampf(L[i])) L.splice(i, 1);
  const ids = [...L, ...dazu].map(u => u.id);
  return ids.length ? { ok: true, why: '', ids, fern: dazu.length } : { ...no(fehlt <= 0 ? 'Dort sind schon genug, oder sie sind unterwegs' : haelt ? 'Die anderen halten selbst eine bedrohte Stelle' : 'Niemand ist frei'), ids };
}
const nahkampf = u => !UNITS[u.u].rng;
// Rückhalt: steht unten, ohne Auftrag und ohne Gegner
export const rueckhalt = (w, u) => { const V = verbandVon(w, u); return nahkampf(u) && u.u !== 'banner' && !u.up && !u.o && !u.tg && (!V || (V.ph === 'steht' && !V.ziel && !V.zg)); };
// Wohin geht dieser Mann? Einzeln trägt er sein Ziel selbst, im Marsch trägt es das Fähnlein. Ohne Ziel: wo er steht
function wohin(w, u) {
  if (u.o?.k === 'move' || u.o?.k === 'amove') return [u.hx, u.hz]; const V = !u.o && verbandVon(w, u); return V && V.ziel ? [V.zx, V.zz] : [u.x, u.z];
}
// Andere Stellen der eigenen Burg, an denen der Feind gerade hereinkommt oder gleich hereinkommen kann
const HALTEN = new Set(['burgherr', 'innen', 'torbruch', 'bresche', 'oben', 'ebenhoch', 'leiter', 'anlauf']);
export function bedroht(w, pl, x, z) { const L = lage(w, pl), r = SCHLACHT.ENGE.NOTRUF.stelle; return L.seite === 'v' ? L.orte.filter(o => HALTEN.has(o.k) && hyp(o.x - x, o.z - z) >= r) : []; }
// Steht der Mann oder die Mitte seines Fähnleins an einer davon? Ein Fähnlein bleibt ganz, es gibt nicht seine Ränder ab
export function haeltStelle(w, u, O) { const r = SCHLACHT.ENGE.NOTRUF.deckt, V = verbandVon(w, u); return O.some(o => hyp(u.x - o.x, u.z - o.z) < r || (V && hyp(V.mx - o.x, V.mz - o.z) < r)); }

// Keep the formation's wall slots, but put a pusher at the called ladder.
function callWall(w, pl, ids, tile, ladder) {
  const x = tile % w.N, z = (tile / w.N) | 0, top = tile + w.nav.S;
  // Oben zählt der Nahkampf: Spieße und Schwerter nehmen die Plätze an der Stelle, Schützen nur, was übrig bleibt
  const foot = ids.map(id => w.unit(id)).filter(u => !UNITS[u.u].mount && (!ladder || w.nav.reach(nodeOf(w, u), top, pl))).sort((a, b) => nahkampf(b) - nahkampf(a));
  const team = foot.slice(0, 12);
  if (!team.length) return;
  const guard = ladder && foot.find(u => UNITS[u.u].can?.includes('push'));
  if (guard && !team.includes(guard)) team[team.length - 1] = guard;
  const sent = team.map(u => u.id);
  const result = folgen(w, { pl, ids: sent, o: 'move', x, z, up: 1 }, 1);
  if (!result.ok) return;
  if (guard && guard.o?.k === 'move' && guard.o.n !== top) {
    const center = team.find(u => u.o?.k === 'move' && u.o.n === top);
    if (center) {
      [guard.o.n, center.o.n] = [center.o.n, guard.o.n];
      [guard.hx, center.hx] = [center.hx, guard.hx];
      [guard.hz, center.hz] = [center.hz, guard.hz];
    }
  }
  return { sent, delayed: result.taub || 0 };
}
export function ausfallPlan(w, pl, o = {}) {
  const p = w.pl[pl], P = { ok: false, why: '', gate: 0, ids: [], tg: 0 }; if (!p) return { ...P, why: 'Kein Spieler' }; const bx = o.x ?? p.sx, bz = o.z ?? p.sz; let t = o.tg && w.unit(o.tg); if (t && (!w.foe(pl, t.pl) || t.hp <= 0)) t = null; if (!t) { let b = 1e9; for (const u of w.units) if (u.mil && u.hp > 0 && UNITS[u.u].engine && u.u !== 'mantlet' && !u.dock && w.foe(u.pl, pl)) { const q = hyp(u.x - bx, u.z - bz); if (q < b && q < 70) { b = q; t = u; } } } if (!t) return { ...P, why: 'Draußen steht kein Gerät' }; P.tg = t.id;
  let g = o.id ? w.bld(o.id) : null, bs = 1e9; if (!g) for (const b of w.blds) { if (b.pl !== pl || !b.gate || b.gate.br || b.gate.rg > 0 || b.gate.m === 2 || b.prog < 1) continue; if (w.near(b.cx, b.cz, 5 + Math.max(b.w, b.d) / 2).some(u => u.mil && !u.up && w.foe(u.pl, pl) && u.hp > 0)) continue; const s = hyp(b.cx - t.x, b.cz - t.z) + hyp(b.cx - p.sx, b.cz - p.sz) * 0.3; if (s < bs) { bs = s; g = b; } } if (!g?.gate || g.pl !== pl) return { ...P, why: 'Vor jedem Tor steht der Feind' }; P.gate = g.id;
  P.ids = w.units.filter(u => u.pl === pl && frei_(w, u) && !UNITS[u.u].rng && UNITS[u.u].bdmg > 1 && hyp(u.x - g.cx, u.z - g.cz) < 48).map(u => [u, hyp(u.x - g.cx, u.z - g.cz) - UNITS[u.u].spd * 9 - (UNITS[u.u].mount ? 20 : 0)]).sort((a, b) => a[1] - b[1] || a[0].id - b[0].id).slice(0, AUSFALL).map(q => q[0].id); return P.ids.length < 3 ? { ...P, why: 'Zu wenige Nahkämpfer frei' } : { ...P, ok: true };
}
export function brescheCmd(w, p, c) { // null = kein Befehl dieser Datei
  switch (c.t) {
    case 'flicken': { if (c.x === undefined || c.z === undefined) return no('Wo denn?'); const P = flickPlan(w, p.id, c.x, c.z); if (!P.ok) return no(P.why); p.goods.wood -= P.holz; if (P.holz) { for (const [x, z] of P.tiles) w.notbau.push({ i: z * w.N + x, p: 0, pl: p.id, t: w.t }); einrichten(w, w.notbau.slice(-P.tiles.length), P.ids.map(id => w.unit(id))); } else for (const q of w.notbau) if (q.pl === p.id) q.t = w.t; for (const id of P.ids) { const u = w.unit(id); u.o = { k: 'flick', i: -1, tut: gingEben(u) }; u.oq = []; u.path = null; u.tg = 0; } w.sfx('place_wood', c.x, c.z); return { ok: true, n: P.tiles.length, leute: P.ids.length }; }
    case 'ruf': { // an einer Lücke sammeln sich alle dahinter; steht die Mauer noch (Leiter, Ebenhoch), gehen die Nächsten hinauf
      if (c.x === undefined || c.z === undefined) return no('Wohin denn?'); const P = rufPlan(w, p.id, c.x, c.z); if (!P.ok) return no(P.why); let ids = P.ids, oben = 0, taub = 0, bleibt = 0; const N = w.N, D = w.nav.deck; let m = -1, md = 5; for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const k = w.idx(c.x, c.z) + b * N + a; if (D[k] > NO_DECK && steht(w, k, p.id) && a * a + b * b < md) { md = a * a + b * b; m = k; } }
      if (m >= 0) {
        const wall = callWall(w, p.id, ids, m, m === w.idx(c.x, c.z) && calledLadder(w, p.id, m));
        if (wall) { oben = wall.sent.length - wall.delayed; taub += wall.delayed; ids = ids.filter(id => !wall.sent.includes(id)); const n = ids.length; ids = ids.filter(id => { const u = w.unit(id); return !u.up || nahkampf(u); }); bleibt = n - ids.length; } // wer schon oben steht und schießt, muss nicht hinunter in den Hof
      }
      if (ids.length) { const l = hyp(p.sx - c.x, p.sz - c.z) || 1, k = Math.min(3.4, l * 0.5), x = c.x + (p.sx - c.x) / l * k, z = c.z + (p.sz - c.z) / l * k, r = folgen(w, { pl: p.id, ids, o: 'amove', x, z, dir: Math.atan2(c.x - x, c.z - z) }, 1); taub += r.taub || 0; if (!r.ok && !oben) return r; } w.sfx('horn_warn', c.x, c.z); return { ok: true, n: P.ids.length - taub - bleibt, oben, ...(taub ? { taub } : {}) };
    }
    case 'ausfall': { const P = ausfallPlan(w, p.id, c); if (!P.ok) return no(P.why); w.ausfall.push({ pl: p.id, ids: P.ids, gate: P.gate, tg: P.tg, st: 'raus', t: w.t, n0: P.ids.length }); orderUnits(w, { pl: p.id, ids: P.ids, o: 'att', tg: P.tg }); const g = w.bld(P.gate); w.sfx('horn_attack', g.cx, g.cz); return { ok: true, n: P.ids.length }; }
    case 'riegel': { const b = w.bld(c.id), g = b && b.pl === p.id && torHp(w, b); if (!g) return no('Kein Tor von dir'); if (g.br) return no('Erst muss das Tor wieder zu sein'); if (c.on === 0) { if (!(g.rg > 0) && g.m !== 2) return no('Hier ist nichts verrammelt'); g.rg = 0; g.m = 0; w.nav.reset(); return { ok: true }; } if (g.rg > 0) return no('Schon verrammelt'); const h = riegelHolz(b); if ((p.goods.wood || 0) < h) return no(`Es fehlt Holz (${h})`); if (w.near(b.cx, b.cz, Math.max(b.w, b.d) / 2).some(u => u.mil && !u.up && w.foe(u.pl, p.id))) return no('Der Feind steht schon im Tor'); p.goods.wood -= h; g.rg = 1; g.m = 2; g.cap = -1; w.nav.reset(); w.sfx('hammer', b.cx, b.cz); w.sfx('place_wood', b.cx, b.cz); w.emit('tor', { b: b.id, was: 'riegel', f: g.hp / g.mhp, x: b.cx, z: b.cz }); return { ok: true }; }
  } return null;
}
const anKachel = (w, e, u) => { let n = 0; for (const v of w.units) if (v !== u && v.o?.k === 'flick' && (v.o.mit ?? v.o.i) === e.i && v.pl === e.pl) n++; return n; }; // wie viele arbeiten schon dort?
// Der Schutt weicht, während geräumt wird. Nie mehr als vorher, und auf der Linie bleibt genug liegen, dass die Stelle eine Bruchstelle bleibt
function raeume(w, q) {
  const [a, b] = schuttRest(q), x = q.i % w.N, z = (q.i / w.N) | 0, j = q.i + [w.N, 1, -w.N, -1][q.d]; let neu = 0;
  if (w.schutt[q.i] > a) { setz(w, q.i, a); neu = 1; } if (q.h1 && w.schutt[j] > b && !(w.schuttK[j] & 4)) { setz(w, j, b); neu = 1; } if (neu) w.emit('schutt', { r: [x - 2, z - 2, x + 2, z + 2] });
}
const traegtHolz = u => (u.o.w === 'pfosten' || u.o.w === 'strebe') && (u.o.z < 5 || u.o.r === WERK.richten); // oder ist zum Stapel unterwegs oder richtet den Ständer eben auf
// Wer an dieser Kachel arbeitet, wer dabei was tut und wie weit man es sieht
function hand(w, u, q, d) {
  u.path = null; let m = 0; const G = []; for (const v of w.units) if (v.o?.k === 'flick' && v.pl === q.pl) { if (v.id < u.id) m++; if (v.o.da && v.o.i === q.i && (!q.leute || q.leute.includes(v.id))) G.push(v); }
  G.sort((a, b) => a.o.seit - b.o.seit || a.id - b.id); const n = G.length, Tr = n === 1 ? 0 : n === 2 ? 1 : 2, Tk = G.findIndex(traegtHolz), L = G.filter(v => !v.o.al); let k = Math.max(0, G.indexOf(u)); // wer zuerst da war, behält seine Arbeit: Sonst ließe er das Seil los, und der Neue wäre noch unterwegs
  if (Tk >= 0 && Tk !== Tr && Tk < 3) k = Tk === k ? Tr : k === Tr ? Tk : k; // wer schon Holz trägt oder holt, bleibt der Träger, wer neu dazukommt, nimmt seinen Platz ein
  if (L[0] === u) bauzug(w, q, L); if (werke(w, u, q, k, n, m, d.spd) && k < 2) w.sfx('hammer', u.x, u.z, 0.34); if (u.o.ab) ausweichen(w, u); /* auf dem Weg zur Ablage kennt waffe() das Ziel */ if (L[0] === u && w.t % 4 === 0) raeume(w, q);
}
// Ging er im letzten Takt zu Fuß? Das weiß man so nur zwischen zwei Takten: beim Befehl und beim Laden. Geschoben wird man weniger weit
const gingEben = u => (hyp(u.x - u.ox, u.z - u.oz) > 0.05 && !UNITS[u.u].mount && u.lk !== 2 ? TUT.geht : TUT.steht);
export function flickLaden(w) { for (const u of w.units) if (u.o?.k === 'flick') u.o.tut ??= u.o.r || u.o.e > w.t ? TUT.steht : gingEben(u); } // Spielstand von früher. Wer etwas in Händen hat oder bis o.e zugreift, steht
// Nach Weg oder Kampf im selben Takt: Er kam nicht voran und fing etwas anderes an, also steht er. Schritte zählt move.js selbst
const danach = (w, u, x, z) => { if (u.at === w.t && u.x === x && u.z === z) bleibt(u); };
// Ein Kämpfer an der Notschanze (Befehl flick, gerufen aus specialOrder in siege.js)
export function tickFlick(w, u, d, next) {
  const o = u.o, x0 = u.x, z0 = u.z; if (selfDefence(w, u, d)) { danach(w, u, x0, z0); o.da = o.nah = o.r = 0; o.al = 1; o.seit = w.t; o.ab = o.az = o.trag = o.w = o.g = undefined; return; } // Alarm: alles fallen lassen, zur Waffe greifen
  // Zählt seine Lücke schon, ist sie im Bild aber noch nicht fertig (w.nachbau), bleibt er am Werkstück. Gerechnet hilft er derweil schon an der nächsten (o.mit)
  const offen = i => (i >= 0 ? w.notbau.find(q => q.i === i) : null), meins = e => e.leute.includes(u.id); let q = offen(o.i) || w.nachbau.find(e => e.i === o.i && meins(e));
  if (!q) {
    q = w.nachbau.find(meins) || offen(o.mit) || naechste(w, u);
    if (!q) { o.r = 0; o.trag = o.mit = undefined; if (Array.isArray(o.ab) && (o.rt ||= w.t + w.units.filter(v => v.id < u.id && v.pl === u.pl && v.o?.k === 'flick').length * 2) > w.t - 75) { if (o.rt > w.t) { bleibt(u); setAnim(w, u, 'idle'); } else if (!waffe(w, u, d.spd, true, o.an && { i: o.an[0], d: o.an[1] })) return; else o.ab = undefined; if (o.ab) return; } o.ab = undefined; return next(w, u); } // Feierabend: erst die Waffe wieder aufnehmen
    o.i = q.i; if (!o.trag) o.w = undefined; /* für die neue Lücke holt er neues Holz */ if (!q.leute) o.mit = undefined; o.g = undefined; o.bad = 0; o.seit = w.t; o.nah = o.da ? 1 : 0; o.rt = undefined; u.path = null;
  }
  if (q.d === undefined) einrichten(w, w.notbau.filter(e => e.pl === q.pl && e.d === undefined)); // Spielstand von früher: Die Baustelle war noch nicht eingerichtet
  const x = q.i % w.N + 0.5, z = ((q.i / w.N) | 0) + 0.5, r = hyp(x - u.x, z - u.z), innen = (u.x - x) * RX[q.d] + (u.z - z) * RZ[q.d] > 0.5; if (!o.nah && r <= 2.3) o.nah = 1; if (r > (o.nah ? 4.6 : 2.3)) o.nah = o.da = 0;
  // Anmarsch bis an die Innenseite. Wer von draußen kommt, geht den Weg durch die Lücke zu Ende, packt aber schon mit an, sobald er da ist
  if (!o.da) {
    const vor = !o.ab; imGehen(w, u, q); if (vor && o.ab) o.g = undefined; if (o.nah && (innen || o.bad > 20)) { o.da = 1; u.path = null; }
    else {
      if (o.g === undefined || w.nav.solid[o.g]) { o.g = o.nah ? -1 : !o.ab && o.az && w.nav.reach(nodeOf(w, u), w.idx(o.az[0], o.az[1]), u.pl) ? w.idx(o.az[0], o.az[1]) : slotFor(w, u, { i: q.i }, 4); if (!drinnen(w, q, o.g)) { let b = 1e9; for (const s of [0, 0.7, -0.7, 1.5, -1.5]) for (const a of [1.5, 2.3]) { const g = w.idx(...punkt(w, q.i, q.d, s, a)), l = hyp(g % w.N + 0.5 - u.x, ((g / w.N) | 0) + 0.5 - u.z); if (l < b && !w.nav.solid[g] && drinnen(w, q, g) && w.nav.reach(nodeOf(w, u), g, u.pl)) { b = l; o.g = g; } } } if (o.g < 0) { o.g = undefined; if ((o.bad = (o.bad || 0) + 1) > 50) next(w, u); } }
      if (!o.ab && Array.isArray(o.az) && o.g === w.idx(o.az[0], o.az[1]) && hyp(o.az[0] - u.x, o.az[1] - u.z) < 1.5) { const [X, Z] = waffenOrt(o.az); u.path = null; slide(w, u, X, Z, Math.max(1.1, d.spd * 0.9)); ausweichen(w, u); } // die letzten Schritte zur Ablage
      else if (o.g !== undefined) { const e = goNode(w, u, d, o.g, true); danach(w, u, x0, z0); if (e === 'no' && (o.bad = (o.bad || 0) + 5) > 50) next(w, u); else if (e === 'arrived' && r < 3.2) { o.nah = 1; o.bad = 99; } if (w.t - o.seit < 90) ausweichen(w, u); }
      if (!o.nah || u.o !== o) return;
    }
  }
  if (o.an?.[0] !== q.i) o.an = [q.i, q.d]; if (o.al && o.ab && r <= 2.3) o.al = 0; // nach einem Alarm zählt er erst wieder, wenn er die Waffe abgelegt hat und zurück an der Lücke ist
  if (o.da) hand(w, u, q, d); if (o.al) return; if (!q.leute) { zaehle(w, u, q); return; }
  let m = offen(o.mit); if (!m) { m = naechste(w, u); o.mit = m?.i; if (!m) return; const l = hyp(m.i % w.N + 0.5 - u.x, ((m.i / w.N) | 0) + 0.5 - u.z); o.ms = l > 4.6 ? w.t + Math.ceil((l - 2.3) * 10 / Math.max(1.1, d.spd)) : 0; } if (w.t >= o.ms) zaehle(w, u, m); // ist sie weit weg, zählt er erst, wenn er dort sein könnte
}
// Die Lücke, an der er am meisten nützt
function naechste(w, u) { let q = null, b = 1e9; for (const e of w.notbau) if (e.pl === u.pl) { const n = anKachel(w, e, u), s = hyp(e.i % w.N + 0.5 - u.x, ((e.i / w.N) | 0) + 0.5 - u.z) + n * 2.5 - e.p * 2 + (n > 2 ? 99 : 0); if (s < b) { b = s; q = e; } } return q; }
// Ein Takt Arbeit an der Lücke q. Ist sie voll, steht die Notschanze
function zaehle(w, u, q) {
  const o = u.o, x = q.i % w.N, z = (q.i / w.N) | 0; q.t = w.t; if (q.p < 1) { if (q.k !== w.t) { q.k = w.t; q.n = 0; } q.p = Math.min(1, q.p + (HAND[q.n] || 0) / MANN); q.n++; } if (q.p < 1 || w.near(x + 0.5, z + 0.5, 0.7).some(e => e.hp > 0 && (e.x | 0) === x && (e.z | 0) === z && !e.up && w.foe(e.pl, u.pl))) return;
  merke(w, q); w.notbau = w.notbau.filter(e => e !== q); if (!w.canWall(u.pl, 'palisade', x, z, { free: true })) { /* die Notschanze entsteht gerade unter den Augen des Feindes */
    w.setWall(u.pl, 'palisade', x, z); w.whp[q.i] = 130; w.naht[q.i] = q.d + 1; w.emit('wall', { x, z }); w.sfx('place_wood', x + 0.5, z + 0.5); w._br?.clear();
    if (q.z < FERTIG && !nahFeind(w, q)) { const da = i => w.units.filter(v => v.o?.k === 'flick' && v.pl === q.pl && !v.o.al && i(v.o)).sort((a, b) => a.o.seit - b.o.seit || a.id - b.id).slice(0, 3).map(v => v.id); q.leute = da(o => o.i === q.i); if (!q.leute.length) q.leute = da(o => o.mit === q.i); w.nachbau.push(q); if (q.leute.includes(u.id)) return; }
  } if (o.i === q.i) { o.i = -1; o.r = 0; o.trag = undefined; }
}
const FERTIG = 0.985, NACH = 110; // ab diesem Stand sieht die Lücke fertig aus · länger läuft das Bild der Rechnung nie hinterher (Takte)
const nahFeind = (w, q) => w.someNear(q.i % w.N + 0.5, ((q.i / w.N) | 0) + 0.5, 11, e => e.mil && e.hp > 0 && !e.under && w.foe(e.pl, q.pl)); // steht ein Feind nah?
// Die letzten Handgriffe laufen, solange jemand sie tut. Kommt ein Feind nah oder wird die Stelle getroffen, steht sie sofort ganz da
const nachbau = (w, q) => w.wk[q.i] === 1 && q.z < FERTIG && w.t - q.t < NACH && w.whp[q.i] >= 130 && q.leute.some(id => { const u = w.unit(id); return u?.o?.k === 'flick' && u.hp > 0 && !u.o.al && (u.o.i === q.i || u.o.mit === q.i); }) && !(w.t % 5 === 0 && nahFeind(w, q));
const drinnen = (w, q, g) => g >= 0 && g < w.nav.S && (g % w.N - q.i % w.N) * RX[q.d] + (((g / w.N) | 0) - ((q.i / w.N) | 0)) * RZ[q.d] > 0; // liegt die Kachel auf der Innenseite?
// Rückruf nach dem Ausfall, je Fähnlein ein eigener Platz im Hof (heimweg.js). Ist der gewohnte Weg versperrt, erfährt der Spieler je Grund einmal, warum und wo sie stattdessen hingehen
const HEIMTEXT = { feind: 'Vor dem Tor steht der Feind.', riegel: 'Das Tor ist verrammelt.', zu: 'Das Tor ist geschlossen.', versperrt: 'Das Tor ist versperrt.' }, HEIMWARTEN = { feind: 'Die Leute sammeln sich an der Mauer und kommen herein, sobald das Tor frei ist.', riegel: 'Der Ausfall wartet an der Mauer, bis ihr es entriegelt.', zu: 'Der Ausfall wartet an der Mauer, bis ihr es öffnet.', versperrt: 'Der Ausfall wartet an der Mauer auf einen freien Eingang.' };
const warumZu = (w, b) => (!b?.gate ? 'versperrt' : b.gate.rg > 0 ? 'riegel' : b.gate.m === 2 ? 'zu' : torGesperrt(w, b) ? 'feind' : 'versperrt');
function heimruf(w, a, ids) {
  const p = w.pl[a.pl], g = w.bld(a.gate), x = g ? g.cx + (p.sx - g.cx) * 0.35 : p.sx, z = g ? g.cz + (p.sz - g.cz) * 0.35 : p.sz + 6; a.rt = w.t; a.wo ||= {};
  for (const q of heimPlan(w, a.pl, ids, x, z)) {
    const k = q.art === 'mauer' ? 'mauer' : q.ueber ? 'umweg' : '', grund = k && warumZu(w, w.bld(q.tor) || g), m = k + ':' + grund;
    if (k && !a.sag?.includes(m)) { a.sag = `${a.sag || ''} ${m}`; w.emit('msg', { pl: a.pl, id: 'heim' + k, lvl: 2, x: q.ueber?.[0] ?? q.x, z: q.ueber?.[1] ?? q.z, txt: `${HEIMTEXT[grund]} ${k === 'mauer' ? HEIMWARTEN[grund] : 'Der Ausfall kehrt durch einen anderen Eingang heim.'}` }); }
    if (q.art === 'mauer' && a.wo[q.ids[0]]?.art === 'mauer') continue; for (const id of q.ids) a.wo[id] = { art: q.art, x: q.x, z: q.z }; if (q.art === 'spaeter') continue;
    for (const id of q.ids) { const V = verbandVon(w, w.unit(id)); if (V) { V.stb = undefined; V.stw = undefined; } } // ein Rückruf beendet das Weiterstürmen wie ein Befehl des Spielers, sonst zögen sie aus dem Hof gleich wieder los (sturmWeiter in verband.js)
    const hin = [q.ueber, [q.x, q.z]].filter(Boolean).map(([x, z], i) => folgen(w, { pl: a.pl, ids: q.ids, o: 'move', x, z, ...(i ? { q: 1 } : {}) }, 1));
    if (hin.some(r => !r.ok)) for (const id of q.ids) a.wo[id].art = 'spaeter'; // Wer gerade flieht, hört nicht. Ohne neuen Ruf nähme er nach dem Sammeln seinen alten Angriff wieder auf (WIEDER_VOR in verband.js)
  }
}
// Eigener Befehl des Spielers an Leute im Ausfall, draußen, auf dem Heimweg oder beim Warten: Wer ihn bekommt, gehört nicht mehr zum Ausfall, und niemand ruft ihn mehr zurück. Gerufen aus cmd in world.js, vor dem Befehl
export function ausfallFrei(w, c) {
  if (c.heer || w.pl[c.pl]?.ai) return; const F = new Set(c.t === 'verband' ? [c.vb].flat().flatMap(id => verbandVon(w, { vb: id })?.ids || []) : c.ids);
  for (const a of w.ausfall) if (a.pl === c.pl) {
    const n = a.ids.length; a.ids = a.ids.filter(id => !F.has(id)); if (a.st !== 'raus' || a.ids.length === n) continue;
    a.n0 -= n - a.ids.length; if (!a.ids.length) a.st = 'heim'; // Freigegebene zählen nicht als Verluste. Ist keiner mehr dabei, ist der Ausfall vorbei
  }
}
function tickAusfall(w) {
  for (const a of w.ausfall) { a.ids = a.ids.filter(id => { const u = w.unit(id); return u && u.hp > 0 && !u.rm; }); const us = a.ids.map(id => w.unit(id)), p = w.pl[a.pl], g = w.bld(a.gate); if (us.length < (a.st === 'heim' ? 1 : 2) || !p?.alive) { a.aus = 1; continue; } const mx = us.reduce((s, u) => s + u.x, 0) / us.length, mz = us.reduce((s, u) => s + u.z, 0) / us.length;
    const heim = () => { a.st = 'heim'; a.t = w.t; heimruf(w, a, a.ids); };
    if (a.st === 'raus') { const t = w.unit(a.tg); if (!t || t.hp <= 0) { let b = null, bd = 15; for (const u of w.units) if (u.mil && u.hp > 0 && UNITS[u.u].engine && u.u !== 'mantlet' && !u.dock && w.foe(u.pl, a.pl)) { const q = hyp(u.x - mx, u.z - mz); if (q < bd) { bd = q; b = u; } } if (b && w.t - a.t < 450 && us.length > a.n0 * 0.4) { a.tg = b.id; orderUnits(w, { pl: a.pl, ids: a.ids, o: 'att', tg: b.id }); } else heim(); } else if (w.t - a.t > 700 || us.length < a.n0 * 0.35) heim(); }
    else { // Wer vor der Mauer wartet, auch wer noch auf dem Weg dorthin ist, geht hinein, sobald ein Eingang frei wird. Ein Fähnlein trägt einen kurzen Weg am Mann (o), einen langen am Fähnlein (ziel): Beides heißt unterwegs. Der Ausfall des Spielers endet nicht, solange einer wartet
      const geht = u => !!(u.o || verbandVon(w, u)?.ziel), wo = u => a.wo?.[u.id], fern = u => hyp(u.x - wo(u).x, u.z - wo(u).z) > 9, warten = us.filter(u => wo(u) && (wo(u).art === 'spaeter' || (wo(u).art === 'mauer' && (!p.ai || (!geht(u) && !fern(u)))))), lahm = us.filter(u => wo(u) && wo(u).art !== 'mauer' && wo(u).art !== 'spaeter' && !geht(u) && fern(u) && (p.ai || !u.tg)); if (warten.length && !p.ai) a.t = w.t; const ruf = [...warten, ...lahm];
      if (w.t - a.t > (ruf.length ? SCHLACHT.ENGE.ABWEHR.heim : 600) || (!ruf.length && !us.some(geht))) a.aus = 1; else if (ruf.length && w.t - a.rt >= SCHLACHT.ENGE.HEIMWEG.ruf) heimruf(w, a, ruf.map(u => u.id)); } } w.ausfall = w.ausfall.filter(a => !a.aus);
}

// Wer steht an einer Stelle? { wir, sie, kommt }: kampffähige Leute beider Seiten im Umkreis und eigene, die gerade dorthin unterwegs sind
export function kraefte(w, me, x, z) {
  const E = SCHLACHT.ENGE.NOTRUF, K = { wir: 0, sie: 0, kommt: 0 };
  for (const u of w.units) { if (!kampf(u) || u.o?.k === 'flee') continue; const nah = hyp(u.x - x, u.z - z) < E.stelle; if (u.pl !== me) { if (nah && w.foe(u.pl, me)) K.sie++; continue; } if (nah) { K.wir++; continue; } const q = wohin(w, u); if (hyp(q[0] - x, q[1] - z) < E.stelle) K.kommt++; }
  return K;
}

// ---------- Takt ----------
export function tickBresche(w) {
  const t = w.t; if (w.wund.length && t % 10 === 0) w.wund = w.wund.filter(q => t - q.t < 250);
  if (w.nachbau.length) w.nachbau = w.nachbau.filter(q => nachbau(w, q));
  if (t % 10 === 3) leibwehr(w); if (w.ausfall.length && t % 10 === 6) tickAusfall(w); if (w.notbau.length && t % 20 === 0) w.notbau = w.notbau.filter(q => { if (w.wk[q.i] || w.occ[q.i]) return false; if (t - q.t < 260 || w.units.some(u => u.o?.k === 'flick' && u.pl === q.pl)) return true; const p = w.pl[q.pl]; if (p) p.goods.wood += HOLZ; return false; }); // niemand baut mehr daran: Holz zurück
  if (w._sn && t % 40 === 0) { const N = w.N; for (let i = (t / 40) % 4; i < N * N; i += 4) if (w.schutt[i]) { const x = i % N + 0.5, z = ((i / N) | 0) + 0.5; if (w.someNear(x, z, 15, u => u.mil && u.pl >= 0 && u.hp > 0 && w.pl.some(p => p.alive && w.foe(p.id, u.pl) && hyp(p.sx - x, p.sz - z) < 60))) continue; const v = w.schutt[i]; setz(w, i, v > 60 ? v - 2 : v - 1); if (v % 12 === 0 || v < 3) w.emit('schutt', { r: [(x | 0) - 2, (z | 0) - 2, (x | 0) + 2, (z | 0) + 2] }); } } // im Frieden räumen die Leute nach und nach auf
}

// ---------- Lage: was passiert gerade an meiner Burg (seite 'v') oder an der, die ich belagere (seite 'a')? ----------
// { phase 0 Ruhe, 1 Heer in Sicht, 2 Lager, 3 Beschuss, 4 Sturm, 5 Einbruch, 6 Entscheidung; seite; eigen, fremd (Kampfkraft); gegner; orte: [{ k, x, z, v 0..1, id?, n?, t }] }
// Orte, das Dringendste zuerst: innen, burgherr, torbruch, bresche, oben, leiter, anlauf (nur Seite v), ebenhoch, tor, turm, mauer, geraet, heer
const RANG = { burgherr: 10, innen: 9, torbruch: 8, bresche: 7.5, oben: 7, ebenhoch: 6, leiter: 5.5, anlauf: 5.2, tor: 5, turm: 4, mauer: 3, geraet: 2, heer: 1 };
const kraft = u => { const d = UNITS[u.u]; return d && !d.engine ? Math.round((d.hp * 0.3 + (d.rdmg || d.dmg || 5) * 2.2) * (0.4 + 0.6 * u.hp / u.mhp)) / 10 : d ? 8 : 0; };
const DREH = { anmarsch: 1, lager: 2, beschuss: 2, sturm: 4 }; // was der Heerführer gerade tut (js/sim/sturmlauf.js), gibt den Akt mindestens vor
const TRUPP = 8, VORFELD = 34; // ab so vielen Köpfen gilt eine ferne Schar ohne Feldzug als Heer

// Wie bei der Postenwache: Verborgene verraten sich auch nicht über die Waage oder den Sprungpunkt.
const sichtbar = (w, u, me) => !u.rm && !u.inside && !u.under && (u.pl === me || !UNITS[u.u].stealth ||
  w.t - (u.sT || -99) < 40 || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST);

// Der Umkreis zweier Burgen kann sich überschneiden. Nur ein schon aufgebrochener
// Feldzug gilt für seine Zielburg, eine Dorfstreife auch auf dem Rückweg für keine.
function vorBurg(w, u, v, d, zug) {
  const p = w.pl[u.pl], o = u.o, gruppe = verbandVon(w, u), W = p?.brain?.w;
  if (u.u === 'wolf' || o?.k === 'flee' || gruppe?.ph === 'flieht' || (UNITS[u.u].engine && !u.cw?.length)) return false;
  if (p && friede(w)) return false;
  if (zug) return zug.tg === v.id && zug.st !== 'sammeln' && zug.st !== 'heim' && zug.st !== 'aus';
  const r = W?.r?.find(r => r.ids.includes(u.id));
  if (r) return r.k === 'raub' && r.q === v.id && r.st !== 'heim';
  if (p && !w.bld(p.keep)) return true; // aufgestelltes Feldheer, auch im Stand
  if (u.up) {
    const i = w.idx(u.x, u.z);
    return w.wown[i] === v.id || w.bld(w.occ[i])?.pl === v.id;
  }
  if (o?.k === 'bld') return w.bld(o.id)?.pl === v.id;
  if (o?.k === 'wall' || o?.k === 'dock') return w.wown[o.i] === v.id;
  if (o?.waveUntil > w.t || (UNITS[u.u].engine && w.t - u.sh < 200)) return true;
  // Die bestellte Burgprobe und freie Wellen tragen dasselbe Banner wie die Lagerwache.
  if (!p) {
    if (w.flags.besuch?.da?.ids.includes(u.id)) return true;
    if (o?.k === 'move') return false; // die Bande trägt ihre Beute heim
    if (u.st === 'attack' && !u.lau) return true;
  }
  if (o?.k === 'att') {
    const ziel = w.unit(o.id);
    return ziel?.pl === v.id && (ziel.id === v.lordId || hyp(ziel.x - v.sx, ziel.z - v.sz) <= VORFELD);
  }
  if (W?.post?.[u.id] != null || gruppe?.bef === 'zurueck') return false;
  // Auch ohne Heerführer zählen der Marsch ins Vorfeld und ein dort wartendes Heer.
  const nahe = (x, z) => hyp(x - v.sx, z - v.sz) <= VORFELD;
  if (gruppe?.ziel) return nahe(gruppe.zx, gruppe.zz);
  if (o?.k === 'move' || o?.k === 'amove') {
    const n = (o.nach ?? o.n) % w.nav.S;
    return nahe(n % w.N + 0.5, (n / w.N | 0) + 0.5);
  }
  return !!p && d <= VORFELD && d < hyp(u.x - p.sx, u.z - p.sz);
}

export function lage(w, me) {
  const p = w.pl[me], L = { phase: 0, seite: 'v', eigen: 0, fremd: 0, gegner: -1, orte: [] }; if (!p || !p.alive) return L; let zv = null, zd = 1e9;
  // Verteidiger, wenn Feinde vor der eigenen Burg stehen; sonst Angreifer, wenn eigene Truppen vor einer fremden stehen
  const la = w.flags.lauf, he = w.flags.heer, dreh = la?.gegen === me ? DREH[la.st] || 0 : 0;
  const zuege = new Map(), F = [], ich = [], burg = !!w.bld(p.keep) || !!dreh;
  for (const q of w.pl) for (const z of q.brain?.w?.z || []) for (const id of z.ids) zuege.set(id, z);
  for (const u of w.units) {
    if (!u.mil || u.hp <= 0 || !sichtbar(w, u, me)) continue;
    if (u.pl === me) ich.push(u);
    else if (burg && w.foe(u.pl, me)) {
      const d = hyp(u.x - p.sx, u.z - p.sz);
      if (d < 62 && vorBurg(w, u, p, d, zuege.get(u.id))) F.push(u);
    }
  }
  const feldzug = F.find(u => zuege.has(u.id));
  if (F.length < 5 && !dreh && !F.some(u => UNITS[u.u].engine)) {
    for (const q of w.pl) if (q.alive && w.foe(q.id, me) && w.bld(q.keep)) {
      let n = 0, d = 0;
      for (const u of ich) {
        const e = hyp(u.x - q.sx, u.z - q.sz);
        if (e < 60 && vorBurg(w, u, q, e, zuege.get(u.id))) { n++; d += e; }
      }
      if (n > 4 && d / n < zd) { zd = d / n; zv = q; }
    }
    if (!zv) return L;
    L.seite = 'a';
  }
  const V = zv || p, vp = V.id, A = zv ? ich.filter(u => {
    const d = hyp(u.x - V.sx, u.z - V.sz);
    return d < 62 && vorBurg(w, u, V, d, zuege.get(u.id));
  }) : F;
  L.gegner = zv ? vp : dreh ? la.von : (feldzug || F[0]).pl;
  for (const u of A) L[zv ? 'eigen' : 'fremd'] += kraft(u);
  for (const u of w.units) if (u.mil && u.hp > 0 && w.friend(u.pl, vp) && sichtbar(w, u, me) &&
      hyp(u.x - V.sx, u.z - V.sz) < 62) L[zv ? 'fremd' : 'eigen'] += kraft(u);
  const O = L.orte, add = (k, x, z, v, o) => { const q = O.find(q => q.k === k && hyp(q.x - x, q.z - z) < 5 && !o?.id); if (q) { q.n = (q.n || 1) + 1; q.v = Math.max(q.v, v); q.x += (x - q.x) / q.n; q.z += (z - q.z) / q.n; } else O.push({ k, x, z, v, n: 1, t: w.t, ...o }); };
  for (const b of w.blds) { if (b.pl !== vp || b.gone) continue; const d = BLD[b.t]; if (b.gate) { const g = b.gate; if (g.br) add('torbruch', b.cx, b.cz, 1, { id: b.id }); else if (w.t - (b.hitT ?? -999) < 90 && g.mhp && g.hp < g.mhp) add('tor', b.cx, b.cz, 1 - g.hp / g.mhp, { id: b.id }); } if ((d.tower || b.gate) && w.t - (b.hitT ?? -999) < 90 && b.hp < b.mhp * 0.75) add('turm', b.cx, b.cz, 1 - b.hp / b.mhp, { id: b.id }); }
  for (const q of w.wund) if (q.pl === vp && q.k === 'mauer') add('mauer', q.x, q.z, Math.min(1, q.d / 420)); for (const q of w.wund) if (q.pl === vp && q.k === 'bresche' && w.schutt[w.idx(q.x, q.z)] > 30 && !w.wk[w.idx(q.x, q.z)]) add('bresche', q.x, q.z, 1);
  for (const l of w.ladders) { const i = l.tz * w.N + l.tx; if (w.foe(l.pl, vp) && A.some(u => hyp(u.x - l.tx, u.z - l.tz) < 11) && (w.wown[i] === vp || w.bld(w.occ[i])?.pl === vp)) add(l.k === 'belfry' ? 'ebenhoch' : 'leiter', l.tx + 0.5, l.tz + 0.5, l.up); }
  // Leiterträger im Lauf auf die eigene Mauer: Bis die Leiter steht, bleiben die Sekunden, in denen Leute noch rechtzeitig hinkommen. s: so viele Sekunden sind es noch
  if (L.seite === 'v') for (const u of A) if (u.u === 'ladder' && u.o?.k === 'ladder' && u.o.i >= 0) { const i = u.o.i, x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5; if (!steht(w, i, vp) || O.some(q => q.k === 'leiter' && hyp(q.x - x, q.z - z) < 5)) continue; const s = Math.ceil(hyp(u.x - x, u.z - z) / UNITS.ladder.spd); add('anlauf', x, z, 0.5); const q = O.find(q => q.k === 'anlauf' && hyp(q.x - x, q.z - z) < 7); if (q) q.s = Math.min(q.s ?? 99, s); }
  let front = 1e9, drin = 0; for (const u of A) { const i = w.idx(u.x, u.z), q = hyp(u.x - V.sx, u.z - V.sz); front = Math.min(front, q); if (UNITS[u.u].engine) { if (w.t - (u.sh ?? -999) < 200 && UNITS[u.u].rng) add('geraet', u.x, u.z, 0.5, { id: u.id }); continue; } if (u.up && w.nav.deck[i] > NO_DECK && (w.wown[i] === vp || w.bld(w.occ[i])?.pl === vp)) add('oben', u.x, u.z, 0.8); else if (!u.up && q < 40 && w.nav.inner(i)) { drin++; add('innen', u.x, u.z, 0.9); } }
  const lord = w.unit(V.lordId); if (lord && w.t - (lord.ht || -999) < 60) { const nk = A.some(u => !UNITS[u.u].engine && hyp(u.x - lord.x, u.z - lord.z) < 7); if (nk || lord.hp < lord.mhp * 0.6) add('burgherr', lord.x, lord.z, 1 - lord.hp / lord.mhp, { id: lord.id, nk: +nk }); }/* ein verirrter Pfeil ist noch kein Endkampf */ O.sort((a, b) => RANG[b.k] + b.v - RANG[a.k] - a.v);
  const hat = (...k) => O.some(o => k.includes(o.k)); L.phase = O.some(o => o.k === 'burgherr' && o.nk) ? 6 : hat('innen', 'torbruch', 'bresche') && (drin > 2 || hat('torbruch', 'bresche')) ? 5 : hat('oben', 'leiter', 'ebenhoch', 'tor') ? 4 : hat('mauer', 'turm', 'geraet') ? 3 : front < 46 ? 2 : 1; L.phase = Math.max(L.phase, L.seite === 'v' ? dreh : he?.von === me && he.gegen === vp ? DREH[he.st] || 0 : 0);
  // Ein angekündigter Feldzug kann schon mit fünf sichtbaren Leuten vor der Burg erscheinen.
  if (L.phase < 3 && L.seite === 'v' && !dreh && !feldzug && A.length < TRUPP && front > VORFELD && !A.some(u => UNITS[u.u].engine || u.u === 'ladder')) return { ...L, phase: 0, gegner: -1, orte: [] };
  if (L.phase === 2 && L.seite === 'v' && !dreh && A.length < TRUPP) L.phase = 1; // eine Handvoll Plünderer schlägt kein Lager auf
  if (L.phase < 3 && A.length) { const n = A.length; add('heer', A.reduce((a, u) => a + u.x, 0) / n, A.reduce((a, u) => a + u.z, 0) / n, 0.2, { n, weit: front > 46 }); } return L;
}
void WALL_BY_K;
