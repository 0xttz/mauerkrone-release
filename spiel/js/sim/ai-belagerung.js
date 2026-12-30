// Belagerungsverstand: was ein Heerführer vor der Mauer und ein Burgherr dahinter sehen und was sie daraus machen.
//   Kundschaft  Wer steht wo, was trifft wohin, an welche Mauerstücke kommt man von außen heran?
//   Stelle      die ruhigste Strecke für die Leitern, ein Sammelplatz außer Schussweite davor, der Weg außen herum
//   Haufen      Leiterhaufen: sammeln, Graben zuwerfen, zusammen anlaufen, hinauf. Dazu Haupthaufen und Rückhalt beim Aufrufer
//   Aussicht    Geht hier noch etwas, oder ist es Zeit zu gehen?
//   Burgherr    Leute von ruhigen Mauern an die bedrohte holen, Ausfall nur, wenn das Gerät wirklich schlecht bewacht ist
// Benutzt von ai-war.js (Burgherren) und sturmlauf.js (Belagerungsmeister, Feldhauptmann). Rein und deterministisch: gemerkt wird nur JSON beim Aufrufer, gehandelt nur über w.cmd, Zufall nur über w.rng.
import { UNITS, MOUNTED } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { TER } from '../data/terrain.js';
import { NO_DECK } from './nav.js';
import { hyp } from './unit.js';
import { nodeOf } from './move.js';
import { rangeOf, breach, ringOf } from './army.js';
import { lueckenlinie } from './bresche.js';
import { turmweite } from './siege.js';
import { heerWeg } from './heerweg.js';
import { SCHLACHT } from '../data/schlacht.js';

const { sin, cos, atan2, sqrt, min, max, abs, round, ceil, PI } = Math, HILF = new Set(['engineer', 'ladder', 'sapper', 'medic', 'banner']), VIER = [[0, 1], [1, 0], [-1, 0], [0, -1]];
export const nah = u => { const d = UNITS[u.u]; return !d.rng && !d.engine && !d.beast && !HILF.has(u.u) && u.u !== 'lord'; }, fern = u => !!UNITS[u.u].rng && !UNITS[u.u].engine;
const lebt = (w, ids) => ids.map(id => w.unit(id)).filter(u => u && u.hp > 0 && !u.rm), winkel = a => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
const ruf = (w, von, us, o, a) => { const ids = us.map(u => u.id ?? u); return ids.length ? w.cmd({ t: 'order', pl: von, ids, o, heer: 2, ...a }).ok : false; }; // heer: Befehl des Heerführers, zählt nicht als Eigensinn des Spielers. 2 = Belagerungsdienst, wer ihn bekommt, tritt aus dem Fähnlein (verbandOrder in verband.js)
export const haltung = (w, von, us, s) => { const ids = us.filter(u => u.st !== s).map(u => u.id); if (ids.length) w.cmd({ t: 'stance', pl: von, ids, s }); };

// Kampfwert je Waffe: Wurzel aus Zähigkeit mal Schaden je Sekunde. Zwei Haufen mit gleicher Summe reiben sich auf, egal woraus sie bestehen
const WERT = {}; for (const [t, d] of Object.entries(UNITS)) WERT[t] = d.engine ? 0 : sqrt(d.hp / ({ leather: 0.9, mail: 0.6, plate: 0.5 }[d.armor] || 1) * (d.rng ? d.rdmg / d.rcd * 6 : d.dmg / d.cd * 10)) / 10;
export const kampf = u => (WERT[u.u] || 0) * (0.35 + 0.65 * u.hp / u.mhp), summe = us => us.reduce((s, u) => s + kampf(u), 0);

// ---------- Kundschaft ----------
const SCHWER = { xbowman: 1.3, pavisier: 1.45, ranger: 1.2, javelin: 0.8, firebug: 0.8 }; // wie schwer ein Schütze auf der Mauer wiegt, Bogen = 1
// Sieht Angreifer `von` diese Einheit überhaupt? Waldschützen im Forst bleiben verborgen, bis ein Späher auf 4,5 Kacheln dran ist;
// tiefe Hofreserven am Boden sieht man nicht quer über die ganze Karte, solange noch kein eigener Mann im Vorfeld (38 Kacheln) steht.
export function erspaeht(w, von, u, nahDran = true) {
  if (von < 0 || !w.foe(von, u.pl)) return true;
  const d = UNITS[u.u];
  if (d?.stealth && !(w.t - (u.sT || -99) < 40) && w.map.ter[w.idx(u.x, u.z)] === TER.FOREST) {
    if (!w.near(u.x, u.z, 4.5).some(v => v.pl === von && v.hp > 0 && !v.rm && !v.inside && !v.under)) return false;
  }
  if (!nahDran && !u.up && w.nav.inner(w.idx(u.x, u.z))) return false;
  return true;
}
export function kundschaft(w, pl, von = -1) { // Lagebild der Burg von pl (aus Sicht von `von`, falls >= 0): S Schützen, M Nahkämpfer, T Türme und Tore, G besetzte Geschütze und Kessel
  const p = w.pl[pl], nahDran = von < 0 || !p || w.units.some(v => v.pl === von && v.mil && v.hp > 0 && !v.rm && hyp(v.x - p.sx, v.z - p.sz) <= 44);
  const K = { S: [], M: [], T: [], G: [], w: sicher(w, pl) }; for (const u of w.units) {
    if (!u.mil || u.hp <= 0 || u.rm || u.under || u.crew || !w.friend(u.pl, pl) || !erspaeht(w, von, u, nahDran)) continue; const d = UNITS[u.u]; if (d.engine || d.beast || HILF.has(u.u)) continue;
    if (d.rng) { K.S.push({ x: u.x, z: u.z, r: rangeOf(w, u, d) + 0.8, g: SCHWER[u.u] || 1, up: u.up, u }); } else K.M.push({ x: u.x, z: u.z, up: u.up, u });
  }
  for (const b of w.blds) { if (b.prog < 1 || b.gone || !w.friend(b.pl, pl)) continue; const d = BLD[b.t]; if (d.tower || b.gate) K.T.push(b); else if (b.att && d.crew && b.crew?.length) { const M = MOUNTED[d.engine]; K.G.push(M ? { x: b.cx, z: b.cz, r: turmweite(w, b, M) + 1, r0: M.minRng, g: M.splash ? 3.5 : 2.5, b } : { x: b.cx, z: b.cz, r: 3.4, r0: 0, g: 6, b }); } }
  return K;
}
// Die äußersten Mauer- und Turmpunkte rundum, höchstens 36: Dort kann jederzeit ein Bogen stehen, auch wenn gerade keiner da ist. Einmal je Plan, reines JSON
export function umriss(w, pl) {
  const p = w.pl[pl], N = w.N, R = 46, B = new Map(), nimm = (x, z) => { const a = ((atan2(x - p.sx, z - p.sz) + PI) / PI * 18 | 0) % 36, e = hyp(x - p.sx, z - p.sz), b = B.get(a); if (!b || e > b[2]) B.set(a, [r1(x), r1(z), e]); };
  for (let z = max(1, (p.sz - R) | 0); z < min(N - 1, p.sz + R); z++) for (let x = max(1, (p.sx - R) | 0); x < min(N - 1, p.sx + R); x++) { const i = z * N + x; if (w.wk[i] > 1 && w.friend(w.wown[i], pl)) nimm(x + 0.5, z + 0.5); } for (const b of w.blds) if (w.friend(b.pl, pl) && (b.gate || BLD[b.t].tower)) nimm(b.cx, b.cz); return [...B.values()].map(([x, z]) => [x, z]);
}
// So weit trägt kein Bogen dieser Burg, auch nicht vom höchsten Turm
export const sicher = (w, pl) => 23.5 + (w.pl[pl]?.guilds?.bowmen ? 2 : 0);
// Wie weit vor der äußersten Mauer steht jemand? Negativ heißt dahinter
const davor = (um, p, x, z) => { const a = atan2(x - p.sx, z - p.sz); let b = 9, R = 0; for (const q of um) { const d = abs(winkel(atan2(q[0] - p.sx, q[1] - p.sz) - a)); if (d < b) { b = d; R = hyp(q[0] - p.sx, q[1] - p.sz); } } return hyp(x - p.sx, z - p.sz) - R; };
const zuNah = (um, x, z, d) => { if (!um) return 0; let m = 1e9; for (const q of um) { const a = q[0] - x, b = q[1] - z, e = a * a + b * b; if (e < m) m = e; } return max(0, d - sqrt(m)); }; // wie viele Kacheln fehlen zum sicheren Abstand d von jeder Mauer?
// Beschuss, den jemand am Boden bei (x, z) aushalten muss. Ein Bogenschütze in Reichweite zählt 1, wer im Hof steht, sieht nicht über die Mauer, ist aber schnell oben und zählt halb
export function feuer(K, x, z, rand = 0) { let s = 0; for (const q of K.S) { const a = q.x - x, b = q.z - z, r = q.r + rand; if (a * a + b * b < r * r) s += q.up ? q.g : q.g * 0.5; } for (const q of K.G) { const e = hyp(q.x - x, q.z - z); if (e < q.r + rand && e >= q.r0) s += q.g; } return s; } // rand: so viele Kacheln Abstand sollen es darüber hinaus sein
// Wie gut ist dieses Mauerstück gehalten? Schützen in Reichweite, Leute daneben, Türme und Tore in der Flanke
export function besetzt(K, x, z) { let s = feuer(K, x, z); for (const q of K.M) { const e = hyp(q.x - x, q.z - z); if (q.up ? e < 6 : e < 12) s += q.up ? 2 : 0.4; } for (const b of K.T) if (hyp(b.cx - x, b.cz - z) < 6.5) s += 3; return s; }
// Mauerstücke, an die man von `from` aus herankommt: { i, x, z, nx, nz (nach außen), g Grabenkacheln davor, gd wie weit draußen der Graben beginnt }
export function kranz(w, von, gegen, from, innen = 0) { // innen 1: auch Stücke, vor denen noch eine Mauer steht. Das zählt nur für den, der schon zwischen den Ringen ist, alle anderen liefen erst um die halbe Burg zur Lücke davor
  const N = w.N, p = w.pl[gegen], nav = w.nav, R = 46, out = []; for (let z = max(2, (p.sz - R) | 0); z < min(N - 2, p.sz + R); z++) for (let x = max(2, (p.sx - R) | 0); x < min(N - 2, p.sx + R); x++) {
    const i = z * N + x; if (!(w.wk[i] > 1) || !(nav.deck[i] > NO_DECK) || !w.friend(w.wown[i], gegen)) continue; let b = null;
    const rx = x + 0.5 - p.sx, rz = z + 0.5 - p.sz, e = hyp(rx, rz) || 1; for (const [nx, nz] of VIER) { if (nx * rx + nz * rz < e * -0.25) continue; /* von innen heraus nicht: Liegt draußen eine Bresche, käme man auch vom Zwinger aus an die Rückseite */ let g = 0, gd = 0, k = 1; for (; k < 13; k++) { const X = x + nx * k, Z = z + nz * k; if (!w.inside(X, Z, 2)) break; const j = Z * N + X; if (w.moat[j] === 2) { g++; gd = k; } else if (nav.solid[j]) break; }
      if (k <= gd + 1 || !nav.reach(from, (z + nz * (gd + 1)) * N + x + nx * (gd + 1), von)) continue; /* gemessen wird geradeaus bis hinter das letzte Wasser: Ist der Graben irgendwo am Ring schon zu, käme man über den Streifen unter der Mauer zwar überall hin, aber nur einmal um die halbe Burg */
      if (!innen) { let m = gd + 1; while (m < 24 && w.inside(x + nx * m, z + nz * m, 2) && !w.wk[(z + nz * m) * N + x + nx * m]) m++; if (m < 24 && w.wk[(z + nz * m) * N + x + nx * m]) continue; } if (!b || g < b.g) b = { i, x, z, nx, nz, g, gd }; } if (b) out.push(b);
  } return out.length || innen ? out : kranz(w, von, gegen, from, 1);
}
// Kommt man von oben auf diesem Stück auch wieder hinunter und weiter? Je Gebiet nur einmal gefragt
function abstieg(w, von, ziel) { const m = new Map(), lab = w.nav.regions(von).lab, S = w.nav.S; return i => { const l = lab[i + S]; if (!m.has(l)) m.set(l, w.nav.reach(i + S, ziel, von)); return m.get(l); }; }
const LADDER_DEPTHS = [0, 1, -1, 2, -2];
const LADDER_RADIUS = 6;
const LADDER_SLOTS = 2 * LADDER_RADIUS + 1;
// Strecken für die Leitern, beste zuerst: schwach besetzt, kein Turm in der Flanke, kein Graben, Platz für mehrere Leitern, dahinter eine Treppe. o: { gegen, x, z (woher), n Leitern, weit größter Winkel, lord Knoten, kennt 0..1 Übersicht des Führers }
export function leiterstellen(w, von, K, R, o, depths = [0]) {
  const p = w.pl[o.gegen], M = new Map(R.map(c => [c.i, c])), a0 = atan2(o.x - p.sx, o.z - p.sz), weit = hyp(o.x - p.sx, o.z - p.sz), hinab = abstieg(w, von, o.lord), blind = (1 - (o.kennt ?? 1)) * 26, L = [];
  for (const c of R) {
    const X = c.x + 0.5, Z = c.z + 0.5, da = abs(winkel(atan2(X - p.sx, Z - p.sz) - a0)); if (da > (o.weit ?? 2.2) || (o.meide && hyp(o.meide[0] - X, o.meide[1] - Z) < o.meide[2]) || o.fehl?.some(q => hyp(q[0] - X, q[1] - Z) < q[2])) continue;
    const t = c.nx ? w.N : 1;
    let breit = 1;
    for (const sign of [1, -1]) for (let k = 1; k < 4; k++) {
      const i = c.i + sign * k * t;
      const found = depths.some(depth => {
        const q = M.get(i + depth * (c.nx + c.nz * w.N));
        return q && q.nx === c.nx && q.nz === c.nz;
      });
      if (!found) break;
      breit++;
    }
    if (breit < min(o.n || 2, 4)) continue;
    let s = besetzt(K, X, Z) + (feuer(K, X + c.nx * 6, Z + c.nz * 6) + feuer(K, X + c.nx * 12, Z + c.nz * 12)) * 0.3 + c.g * 2.5 + (7 - breit) * 0.6 + da * weit * 0.06; for (const q of K.T) if (hyp(q.cx - X, q.cz - Z) < 6.3) { s += 7; break; } if (!hinab(c.i)) s += 9; s += w.rng.next() * (2 + blind);
    L.push([s, c]);
  }
  // Prefer a straight approach. Try a stepped frontage if none can fit the party.
  if (!L.length && depths.length === 1) return leiterstellen(w, von, K, R, o, LADDER_DEPTHS);
  return L.sort((a, b) => a[0] - b[0] || a[1].i - b[1].i).slice(0, 40).map(([, c]) => ({ ...c, s: r1(besetzt(K, c.x + 0.5, c.z + 0.5)) }));
}
export const leiterstelle = (w, von, K, R, o) => leiterstellen(w, von, K, R, o)[0] || null;
const r1 = v => round(v * 10) / 10;
// Mauerkacheln für n Leitern rund um die Stelle, mit einer Kachel Abstand, damit ein Spießknecht nicht alle auf einmal umstößt
export function sprossen(w, R, c, n, towers = [], K = null) {
  const occupied = new Set(w.ladders.map(l => l.tz * w.N + l.tx));
  const candidates = [];
  for (const q of R) {
    if (occupied.has(q.i) || q.nx !== c.nx || q.nz !== c.nz) continue;
    const dx = q.x - c.x, dz = q.z - c.z;
    const depth = abs(dx * c.nx + dz * c.nz), offset = dx * c.nz - dz * c.nx;
    if (depth > 2 || abs(offset) > LADDER_RADIUS) continue;
    const tower = towers.some(b => hyp(b.cx - q.x - 0.5, b.cz - q.z - 0.5) < 6.5);
    const risk = K ? besetzt(K, q.x + 0.5, q.z + 0.5) : 0;
    candidates.push({ i: q.i, offset, tower, risk, score: risk + depth + abs(offset) * 0.8 });
  }
  // Do not feed spare carriers into tower fire when two safe approaches are available.
  const clear = candidates.filter(q => !q.tower);
  const pool = clear.length >= 2 ? clear : candidates;
  const safest = Math.min(...pool.map(q => q.risk));
  const safer = pool.filter(q => q.risk <= safest + 3);
  const slots = safer.length >= 2 ? safer : pool;
  slots.sort((a, b) => a.score - b.score || b.i - a.i);
  const selected = [];
  for (const gap of [2, 1]) for (const q of slots) {
    if (selected.length >= n) break;
    if (selected.every(t => abs(q.offset - t.offset) >= gap)) selected.push(q);
  }
  return selected.map(q => q.i);
}
// Platz zum Warten: von (x, z) aus nach außen gehen, bis nichts mehr herüberreicht. weg: was eine Kachel mehr Abstand kostet, gemessen in Bogenschützen
export function warteplatz(w, von, K, from, x, z, dx, dz, d0 = 18, d1 = 36, weg = 0.02) { let b = null, bs = 1e9; for (let d = d0; d <= d1; d += 1.5) { const X = x + dx * d, Z = z + dz * d; if (!w.inside(X, Z, 5)) break; const n = w.nav.nearest(X, Z, von, from, 3); if (n < 0) continue; const s = feuer(K, X, Z, 1) + zuNah(K.um, X, Z, K.w) * 0.7 + (d - d0) * weg; if (s < bs) { bs = s; b = [r1(X), r1(Z)]; } if (s < 0.4) break; } return b; }
// Haltbarkeit einer Mauer von außen nach innen, alle Reihen zusammen. 1e9 = dahinter liegt kein Hof, sondern ein Haus oder ein Turm
export function dicke(w, c) { let s = 0; for (let k = 0; k < 7; k++) { const i = (c.z - c.nz * k) * w.N + c.x - c.nx * k; if (w.wk[i]) s += w.whp[i]; else return w.nav.solid[i] ? 1e9 : s; } return 1e9; }
// Das Stück, das Steine und Widder öffnen sollen: dünn, schwach besetzt, trocken, nicht unter einem Turm und nicht dort, wo die eigenen Leitern stehen. o: { x, z (woher), a Richtung, weit größter Winkel, le Leiterstelle, reich größter Abstand zu fest stehenden Bliden, fest [[x, z]…], mange 1 = Mangen müssen auf 26 Kacheln heran }
export function breschstelle(w, K, R, o) {
  const p = w.pl[o.gegen]; let b = null, bs = 1e9; for (const c of R) {
    const X = c.x + 0.5, Z = c.z + 0.5, da = abs(winkel(atan2(X - p.sx, Z - p.sz) - o.a)); if (da > (o.weit ?? 0.9)) continue; const d = dicke(w, c); if (d > 4000) continue;
    let s = d / 60 + besetzt(K, X, Z) * 0.35 + c.g * 4 + da * 5; for (const q of K.T) if (hyp(q.cx - X, q.cz - Z) < 4.6) { s += 6; break; } if (o.le) { const e = hyp(o.le.x - c.x, o.le.z - c.z); s += e < 9 ? 9 : max(0, e - 30) * 0.2; } if (o.mange) for (const q of K.G) { const e = hyp(q.x - X - c.nx * 26, q.z - Z - c.nz * 26); if (e < q.r && e >= q.r0) s += 5; } if (o.fest) s += o.fest.filter(q => hyp(q[0] - X, q[1] - Z) > 43).length * 8; s += w.rng.next() * 2; if (s < bs) { bs = s; b = c; }
  } return b;
}
// Von welcher Seite? Jede Richtung bis `weit` neben der, aus der das Heer kommt: Wie gut sind dort Leiterstrecke, Tor und dünnste Mauer, was reicht bis ins Lager, wie lang ist der Umweg? Ein Loch von vorhin zählt mehr als alles andere
export function seite(w, L, g, leiter, a0, weit, from) {
  const p = w.pl[L.gegen], K = kundschaft(w, L.gegen, L.von), R = kranz(w, L.von, L.gegen, from), kennt = KENNT[(L.stufe || 2) - 1] ?? 1, wi = (x, z) => atan2(x - p.sx, z - p.sz); if (!R.length) return a0; const ram = g.includes('ram'), rohr = g.some(e => e === 'catapult' || e === 'trebuchet'), S = R.map(c => { const X = c.x + 0.5, Z = c.z + 0.5, s = besetzt(K, X, Z), d = dicke(w, c); return { a: wi(X, Z), l: s + c.g * 2.5, m: d > 4000 ? 99 : d / 60 + s * 0.35 + c.g * 4 }; });
  if (ram) for (const b of w.blds) if (b.gate && !b.gate.br && w.friend(b.pl, L.gegen) && torfrei(w, L.von, from, b)) S.push({ a: wi(b.cx, b.cz), l: 99, m: 8 + besetzt(K, b.cx, b.cz) * 0.35 }); let ba = a0, bs = 1e9;
  for (let k = -8; k <= 8; k++) { const a = a0 + weit * k / 8, r = L.R + 33, x = p.sx + sin(a) * r, z = p.sz + cos(a) * r; if (!w.inside(x, z, 9)) continue; const n = w.nav.nearest(x, z, L.von, from, 5); if (n < 0) continue; let l = 40, m = 40; for (const q of S) { const d = abs(winkel(q.a - a)); if (d < 0.5) { l = min(l, q.l); m = min(m, q.m); } } let s = (leiter ? l : 0) + (ram || rohr ? m * 0.8 : 0) + abs(a - a0) * r * 0.09 + feuer(K, x, z) * 1.5 + w.rng.next() * (2 + (1 - kennt) * 24); if (g.includes('catapult')) s += feuer(K, p.sx + sin(a) * (L.R + 27), p.sz + cos(a) * (L.R + 27)) * 2; if (s < bs) { bs = s; ba = a; } }
  return ba;
}
// Kommt ein Widder bis vor die Durchfahrt? Graben und hochgezogene Brücke halten ihn auf
export const torfrei = (w, von, from, b) => { const P = BLD[b.t].gate.pass, N = w.N; return ringOf(w, { b }).some(i => !w.nav.solid[i] && w.nav.reach(from, i, von) && [1, -1, N, -N].some(k => w.occ[i + k] === b.id && P.some(p => { const l = w.localTile(b, i + k); return p[0] === l[0] && p[1] === l[1]; }))); };
// Außen herum statt quer unter der Mauer entlang: Zwischenpunkte auf einem Bogen, dann der Platz selbst
// Wer weit auseinander steht, geht in eigenen Trupps: Der Mittelpunkt zweier Haufen beiderseits der Burg läge sonst mitten im Hof
const trupps = us => { const T = []; for (const u of us) { const t = T.find(t => hyp(t[0].x - u.x, t[0].z - u.z) < 26); if (t) t.push(u); else T.push([u]); } return T; };
export function marsch(w, von, gegen, us, x, z, o = {}) {
  if (!us.length) return false; const T = trupps(us); if (T.length > 1) return T.map(t => marsch(w, von, gegen, t, x, z, o)).some(Boolean); const p = w.pl[gegen], mx = us.reduce((a, u) => a + u.x, 0) / us.length, mz = us.reduce((a, u) => a + u.z, 0) / us.length, a0 = atan2(mx - p.sx, mz - p.sz), d = winkel(atan2(x - p.sx, z - p.sz) - a0), r0 = hyp(mx - p.sx, mz - p.sz), r = max(o.r || 0, min(r0, hyp(x - p.sx, z - p.sz))), n = abs(d) > 0.5 && r0 > 12 ? ceil(abs(d) / 0.6) - 1 : 0; let q = 0;
  const K = n ? kundschaft(w, gegen) : null, um = n ? o.um || umriss(w, gegen) : null;
  const clearance = n ? K.w + min(5, sqrt(us.length * 0.6)) : 0;
  const waypoint = angle => {
    let best = null, score = 1e9;
    for (let e = r; e < r + 26; e += 2) {
      const x = p.sx + sin(angle) * e, z = p.sz + cos(angle) * e;
      if (!w.inside(x, z, 5)) break;
      const s = feuer(K, x, z) * 0.4 + zuNah(um, x, z, clearance + 2);
      if (s < score - 0.05) { score = s; best = { x, z }; }
      if (s < 0.4) break;
    }
    return best;
  };
  const via = point => {
    if (point && ruf(w, von, us, 'move', { ...point, form: 1, ...(q ? { q: 1 } : {}) })) q = 1;
  };
  for (let k = 1; k <= n; k++) {
    const turn = waypoint(a0 + d * k / (n + 1));
    if (!turn) continue;
    // The turn itself may be safe while the column clips a tower on either side.
    if (o.waitForSignal && n === 1 && w.opt.difficulty !== 1) {
      const exposed = (x, z) => zuNah(um, (x + turn.x) / 2, (z + turn.z) / 2, clearance);
      if (exposed(mx, mz)) via(waypoint(a0 + d / 4));
      via(turn);
      if (exposed(x, z)) via(waypoint(a0 + d * 3 / 4));
    } else via(turn);
  }
  const ok = ruf(w, von, us, 'move', { x, z, ...(o.dir !== undefined ? { dir: o.dir } : {}), form: 1, ...(q ? { q: 1 } : {}) }); if (o.dann) ruf(w, von, us, 'amove', { x: o.dann[0], z: o.dann[1], q: 1 }); return ok;
}

// ---------- Leiterhaufen ----------
// h = { ids, bow, lad, i, x, z, nx, nz, g, gd, s Besetzung bei der Wahl, sx, sz Sammelplatz, st: 'hin'|'bereit'|'vor'|'nah'|'graben'|'lauf'|'oben'|'aus', t seit wann, nw/um wie oft nebenan oder ganz woanders neu gewählt, wl seit wann sie auf eine Lücke oben warten, voll 1 = umsonst, gp Kacheln der Gasse, gt wer schaufelt, sw Schirmwände, zog 1 = hat sich noch einmal umgesehen, weg wie oft vom Graben zurückgegangen, n0 wie viele sie beim Graben waren, werk 1 = nur schaufeln }
// X = { von, gegen, from Knoten des Lagers, lord Knoten, ziel [x, z] des Burgherrn, kennt, schwach nicht stark genug zum Teilen, mittel Widder oder Geschütz arbeiten noch, offen anderswo führt schon ein Weg hinein }
export function leiterhaufen(w, X, K, R, us, bow, lad, o = {}) {
  // Der Hauptmann sucht zuerst auf der aktuellen Heeresseite. Ohne brauchbaren
  // Sammelplatz oder genügend Platz für Leitern bleibt der ganze Ring als Rückfall offen.
  const H = w.flags.heer;
  if (H && H.von === X.von && H.gegen === X.gegen) {
    const p = w.pl[X.gegen], dx = sin(H.a), dz = cos(H.a);
    const vorn = R.filter(c => {
      const x = c.x + 0.5 - p.sx, z = c.z + 0.5 - p.sz;
      return x * dx + z * dz >= abs(x * dz - z * dx) && c.nx * dx + c.nz * dz >= Math.SQRT1_2;
    });
    if (vorn.length && vorn.length < R.length) {
      const h = leiterhaufen(w, X, K, vorn, us, bow, lad, o);
      if (h) return h;
    }
  }
  let c = null, s = null; for (const q of leiterstellen(w, X.von, K, R, { gegen: X.gegen, lord: X.lord, n: min(4, lad.length), kennt: X.kennt, x: o.x, z: o.z, weit: o.weit, meide: o.meide, fehl: o.fehl })) if ((s = warteplatz(w, X.von, K, X.from, q.x + 0.5, q.z + 0.5, q.nx, q.nz, K.w - 1.5 + q.g, 46, 0.03))) { c = q; break; } if (!c) return null; // Sammelplatz weiter weg als jeder Bogen: Drinnen ziehen sie Leute nach. Ist dort kein Platz, die nächstbeste Stelle. Auch außer Reichweite der Springolfe, wenn es geht: Jeder Schuss nimmt ihnen sonst einen Mann
  return { ids: us.map(u => u.id), bow: bow.map(u => u.id), lad: lad.map(u => u.id), i: c.i, x: c.x, z: c.z, nx: c.nx, nz: c.nz, g: c.g, gd: c.gd, s: c.s, sx: s[0], sz: s[1], st: 'neu', t: w.t, nw: 0 };
}
const spalte = (w, h) => { const [tx, tz] = [-h.nz, h.nx]; return (k, t) => (h.z + h.nz * k + tz * t) * w.N + h.x + h.nx * k + tx * t; }; // k Kacheln vor der Mauer, t daneben
const gasse = (w, h) => { const K = spalte(w, h); for (let t = -4; t <= 4; t++) { let k = 1; while (k <= h.gd + 1 && !w.nav.solid[K(k, t)]) k++; if (k > h.gd + 1) return true; } return false; }; // liegt vor der Stelle eine trockene Gasse? Eine andere irgendwo am Ring hilft nicht
// Diese Kacheln zuschütten und keine anderen: eine Gasse, drei Mann breit, damit sechs zugleich schaufeln können. Reicht das Wasser bis an die Mauer, vier, damit mehr als eine Leiter Platz hat. Steht draußen ein Haus davor, ein Stück daneben
const gassenplan = (w, X, h) => { const K = spalte(w, h), n = w.moat[K(1, 0)] === 2 ? 4 : 3, frei = t => { const i = K(h.gd + 1, t); return !w.nav.solid[i] && w.nav.reach(X.from, i, X.von); }; let b = [], L = []; for (const m of [0, 1, -1, 2, -2, 3, -3, 4, -4]) { const T = Array.from({ length: n }, (_, j) => m + j - 1).filter(frei); if (T.length > b.length) b = T; if (b.length === n) break; } for (const t of b) for (let k = 1; k <= h.gd; k++) if (w.moat[K(k, t)] === 2) L.push(K(k, t)); return L; };
export const vollerLeute = (K, h, mut = 0) => { const s = besetzt(K, h.x + 0.5, h.z + 0.5), n = h.ids.length + h.bow.length; return s > max(15, (mut ? 0.85 : 0.6) * n) && (s > h.s * 1.7 || s > (mut ? 1.8 : 1) * n); }; // dort sind sie verraten, und oben stehen fast so viele wie unten, oder es waren von Anfang an zu viele. mut 1: das ganze Heer ist im Spiel, dann darf es auch schwerer werden
const vorn = (h, d) => ({ x: h.x + 0.5 + h.nx * d, z: h.z + 0.5 + h.nz * d }), leitern = (w, X, h) => w.ladders.filter(l => l.pl === X.von && hyp(l.tx - h.x, l.tz - h.z) < 11);
// Schützen vor die Mauer: in Rotten zu zehn nebeneinander, jede dicht hinter ihrer Schirmwand. Die deckt nur, wer gleich hinter ihr steht, und ein Stein trifft so nicht alle auf einmal. (x, z) Mauerpunkt, (nx, nz) nach außen, n: für wie viele Schützen Platz sein soll
const rankCount = n => max(1, min(3, ceil(n / 10)));
const rankSpacing = 7.5;
export function inRotten(w, von, bow, S, x, z, nx, nz, n = bow.length) {
  const G = rankCount(n), dir = atan2(-nx, -nz), quer = g => (g - (G - 1) / 2) * rankSpacing, m = ceil(bow.length / G), lat = u => (u.z - z) * nx - (u.x - x) * nz, B = bow.slice().sort((a, b) => lat(a) - lat(b) || a.id - b.id), an = (d, s) => ({ x: x + nx * d - nz * s, z: z + nz * d + nx * s, dir }); // 15,5 Kacheln: so weit weg wie möglich, je näher, desto mehr Bögen reichen herüber. Wer kürzer trägt, rückt in schuetzen() nach
  for (let g = 0; g < G; g++) ruf(w, von, B.slice(g * m, (g + 1) * m), 'move', an(15.5, quer(g))); S.forEach((e, k) => ruf(w, von, [e], 'move', an(14.4, quer(k % G) + (k >= G ? 3 : 0))));
}
// A work party with too few screens can trade its exposed flank for a safer one.
// Shift by one group so the diggers still have covering fire at the same range.
function coveringOffset(w, X, h, K, count, screens) {
  const ranks = rankCount(count);
  if (ranks < 2 || screens >= ranks) return 0;
  const edge = (ranks - 1) * rankSpacing / 2;
  const point = (side, depth) => {
    const p = vorn(h, depth);
    return [p.x - h.nz * side, p.z + h.nx * side];
  };
  const risk = side => feuer(K, ...point(side, 15.5), 2);
  const left = risk(-edge), right = risk(edge);
  if (abs(left - right) <= 2) return 0;
  const step = left > right ? rankSpacing : -rankSpacing;
  const flank = step + (step > 0 ? edge : -edge);
  if (risk(flank) >= max(left, right) - 2) return 0;
  for (const depth of [15.5, 14.4]) {
    const [x, z] = point(flank, depth);
    if (!w.inside(x, z, 3) || w.nav.nearest(x, z, X.von, X.from, 0, true) < 0) return 0;
  }
  return step;
}
// A slot stays reserved while a carrier is walking to it. Reuse it if the carrier falls.
function sendLadders(w, X, h, carriers, ready) {
  if (!ready.length) return;
  const taken = new Set(w.ladders.map(l => l.tz * w.N + l.tx));
  for (const u of carriers) if (u.o?.k === 'ladder') taken.add(u.o.i);
  for (const other of X.andere || []) if (other !== h) {
    for (const u of lebt(w, other.lad)) if (u.o?.k === 'ladder') taken.add(u.o.i);
  }
  const approach = h.nz * w.N + h.nx;
  let k = 0;
  const goals = h.lt || [];
  const reachable = i => w.nav.deck[i] > NO_DECK && w.nav.reach(X.from, i + approach, X.von);
  // The chosen frontage can still be flooded even though another lane has opened.
  if (goals.length && !goals.some(reachable) && !reachable(h.i)) {
    const dry = kranz(w, X.von, X.gegen, X.from).filter(q => reachable(q.i));
    const K = kundschaft(w, X.gegen, X.von);
    h.lt = sprossen(w, dry, h, LADDER_SLOTS, K.T, K);
  }
  const slots = h.lt?.some(reachable) ? h.lt : [h.i];
  // A reserve carrier must not follow a fallen one into a newly defended tower flank.
  let intel;
  for (const i of slots) {
    if (taken.has(i) || !reachable(i)) continue;
    if (h.used?.includes(i)) {
      intel ||= kundschaft(w, X.gegen, X.von);
      const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5;
      if (intel.T.some(b => hyp(b.cx - x, b.cz - z) < 6.5) && besetzt(intel, x, z) > 13) continue;
    }
    if (ruf(w, X.von, [ready[k]], 'ladder', { w: [i % w.N, (i / w.N) | 0] })) {
      h.used ||= [];
      if (!h.used.includes(i)) h.used.push(i);
      k++;
    }
    if (k >= ready.length) break;
  }
}
// A newly manned tower can reach the flank of a waiting ladder party.
function avoidTowerFire(w, X, h, infantry) {
  const idle = infantry.filter(u => !u.o && !u.tg && !u.path && !u.up);
  if (!idle.length) return;
  const scouts = kundschaft(w, X.gegen, X.von);
  const archers = scouts.S.filter(q => q.up).map(q => q.u);
  if (!archers.length) return;
  const taken = new Set();
  for (const u of idle) {
    if (!archers.some(a => hyp(a.x - u.x, a.z - u.z) <= rangeOf(w, a, UNITS[a.u], u))) continue;
    for (let step = 2; step <= 8; step++) {
      const x = (u.x | 0) + 0.5 + h.nx * step, z = (u.z | 0) + 0.5 + h.nz * step;
      if (!w.inside(x, z, 2) || hyp(x - h.sx, z - h.sz) > 8 + sqrt(infantry.length) || feuer(scouts, x, z)) continue;
      const tile = w.nav.nearest(x, z, X.von, nodeOf(w, u), 0);
      if (tile < 0 || taken.has(tile)) continue;
      if (ruf(w, X.von, [u], 'move', { x, z, dir: atan2(-h.nx, -h.nz) })) taken.add(tile);
      break;
    }
  }
}
// Geschlossen und im Schritt der Langsamsten bis an den Rand der Bogenweite
function schliessAuf(w, X, h, alle) { const NAH = sicher(w, X.gegen), q = vorn(h, NAH + h.gd * 0.5), dir = atan2(-h.nx, -h.nz); h.vx = r1(q.x); h.vz = r1(q.z); ruf(w, X.von, alle, 'move', { ...q, dir, form: 1 }); lebt(w, h.sw || []).forEach(e => ruf(w, X.von, [e], 'move', { ...vorn(h, NAH - 3 + h.gd * 0.5), dir })); }
export function haufen(w, X, h, los, an) { // einmal je Sekunde. an: gleich ist es so weit, aufschließen. los: das Zeichen zum Sturm ist gegeben
  const us = lebt(w, h.ids), bow = lebt(w, h.bow), lad = lebt(w, h.lad), alle = [...us, ...bow, ...lad], geh = st => { h.st = st; h.t = w.t; }, dt = w.t - h.t; if (h.st === 'aus') return;
  const workDetail = X.waitForSignal && X.workOnly && h.werk;
  // The rally point may be outside bow range but already held by enemy infantry.
  if (h.st === 'neu' && X.waitForSignal && !los && lad.length) {
    const radius = 10;
    const line = w.near(h.sx, h.sz, radius).filter(u => u.mil && u.hp > 0 && !u.up && !u.crew && nah(u) &&
      w.foe(X.von, u.pl) && hyp(u.x - h.sx, u.z - h.sz) < radius);
    if (line.length >= 3) {
      const scouts = kundschaft(w, X.gegen, X.von);
      for (let d = 2; d <= 14; d += 2) {
        const x = h.sx + d * h.nx, z = h.sz + d * h.nz;
        if (!w.inside(x, z, 5) || feuer(scouts, x, z, 1) || scouts.M.some(u => !u.up && hyp(u.x - x, u.z - z) < radius)) continue;
        if (w.nav.nearest(x, z, X.von, X.from, 0) < 0) continue;
        h.sx = x; h.sz = z;
        break;
      }
    }
  }
  if (h.st === 'neu') { haltung(w, X.von, us, 'defend'); haltung(w, X.von, bow, 'hold'); marsch(w, X.von, X.gegen, alle, h.sx, h.sz, { waitForSignal: X.waitForSignal, um: X.um, dir: atan2(-h.nx, -h.nz), r: hyp(h.sx - w.pl[X.gegen].sx, h.sz - w.pl[X.gegen].sz) }); marsch(w, X.von, X.gegen, lebt(w, h.sw || []), h.sx - h.nx * 2, h.sz - h.nz * 2, { um: X.um, dir: atan2(-h.nx, -h.nz), r: hyp(h.sx - w.pl[X.gegen].sx, h.sz - w.pl[X.gegen].sz) }); return geh('hin'); }
  // Only free campaigns report active siege equipment before the signal.
  if (!los && !an && X.mittel && !X.offen && lad.length && (h.st === 'hin' || h.st === 'bereit')) avoidTowerFire(w, X, h, us);
  if (h.st === 'hin') { const da = alle.filter(u => hyp(u.x - h.sx, u.z - h.sz) < 8 + sqrt(alle.length)).length; if (da >= alle.length * 0.7 || (dt > 500 && da > 4) || dt > 900) geh('bereit'); else if (dt % 100 < 10) { const s = alle.filter(u => !u.o && hyp(u.x - h.sx, u.z - h.sz) > 9 + sqrt(alle.length)); if (s.length) marsch(w, X.von, X.gegen, s, h.sx, h.sz, { um: X.um }); } return; }
  if (h.st === 'bereit') { // weit draußen, wo nichts hinreicht. Hat der Verteidiger die Absicht erraten, ziehen sie weiter, solange Zeit ist
    if (!lad.length && !h.werk) return geh('aus'); if (!los && !an && dt % 50 >= 10) return;
    if (!los && !an && (h.um || 0) < 2) { const K = kundschaft(w, X.gegen), s = besetzt(K, h.x + 0.5, h.z + 0.5); if (s > h.s * 2 + 8) { K.um = X.um; const a = (X.andere || []).find(a => a !== h), n = leiterhaufen(w, X, K, kranz(w, X.von, X.gegen, X.from), us, bow, lad, { x: h.sx, z: h.sz, weit: 1.7, meide: a && [a.x, a.z, 14] }); if (n && n.s < s * 0.45 && hyp(n.x - h.x, n.z - h.z) > 9) { for (const k of ['i', 'x', 'z', 'nx', 'nz', 'g', 'gd', 's', 'sx', 'sz']) h[k] = n[k]; h.um = (h.um || 0) + 1; h.gp = null; if (w.pl[X.gegen].ai === null) { const m = wache(K, h.x, h.z); w.emit('msg', { pl: X.gegen, id: 'lenkt:' + h.i, lvl: 2, x: h.x + 0.5, z: h.z + 0.5, bild: 'leiter', txt: `Der Leiterhaufen hat genug gesehen und zieht weiter zur ${ortsname(w, X.gegen, h.x, h.z)}. Dort ${m < 2 ? 'steht' : 'stehen'} gerade ${kopfzahl(m)}.` }); } return geh('neu'); } } }
    // A work party driven off the ditch should not restart under the same concentrated fire.
    if (workDetail && h.weg && !gasse(w, h) && vollerLeute(kundschaft(w, X.gegen), h)) {
      h.voll = 1;
      return geh('aus');
    }
    if (!los && !an) return; if (hyp(h.sx - h.x, h.sz - h.z) < sicher(w, X.gegen) + h.gd + 4) return geh('nah');
    if (!los && X.waitForSignal) {
      // A recessed wall may have towers ahead of it. Keep the staging area until the horn.
      const q = vorn(h, sicher(w, X.gegen) + h.gd * 0.5);
      if (feuer(kundschaft(w, X.gegen), q.x, q.z, sqrt(alle.length * 0.55))) return geh('nah');
    }
    schliessAuf(w, X, h, alle); return geh('vor');
  }
  if (h.st === 'vor') { const da = alle.filter(u => hyp(u.x - h.vx, u.z - h.vz) < 5 + sqrt(alle.length)).length; if (da >= alle.length * 0.75 || dt > 280) geh('nah'); return; }
  if (h.st === 'nah') {
    if (!lad.length && !h.werk) return geh('aus');
    if (!X.offen && h.openSince != null) {
      h.wl += w.t - h.openSince;
      delete h.openSince;
    }
    if (!los) { if (!an && dt > 150) geh('neu'); return; } /* doch noch kein Zeichen: wieder aus der Schussweite */
    // Time spent waiting for the defenders to move is not time with an open breach.
    if (X.wave && h.wl && X.offen) {
      h.openSince ??= w.t;
      if (w.t - h.openSince > 60) geh('aus');
      return;
    }
    if (h.wl && (w.t - h.wl) % 30 >= 10) return;
    const K = kundschaft(w, X.gegen), R = kranz(w, X.von, X.gegen, X.from), s = besetzt(K, h.x + 0.5, h.z + 0.5), zu = !R.some(q => q.i === h.i); /* zu: Dort kommt man nicht mehr heran, etwa weil ein Haus davorsteht */ if ((zu || s > h.s * 1.5 + 5) && h.nw < 1) { h.nw++; const c = leiterstelle(w, X.von, K, R.filter(q => q.nx === h.nx && q.nz === h.nz && hyp(q.x - h.x, q.z - h.z) < 16 && !(X.andere || []).some(a => a !== h && hyp(q.x - a.x, q.z - a.z) < 11)), { gegen: X.gegen, lord: X.lord, n: min(4, lad.length), kennt: X.kennt, x: h.sx, z: h.sz }); if (c && (zu || c.s < min(s * 0.65, max(13, h.s * 1.6)))) { const quer = hyp(c.x - h.x, c.z - h.z); Object.assign(h, { i: c.i, x: c.x, z: c.z, nx: c.nx, nz: c.nz, g: c.g, gd: c.gd, s: c.s, gp: null }); if (quer > 5) { schliessAuf(w, X, h, alle); return geh('vor'); } } } // im letzten Augenblick geht es noch nebenan los, aber nicht um die Ecke: Dort läuft man an der ganzen Mauer entlang. Der Weg dorthin führt außer Bogenweite, nicht schräg durch die Pfeile
    const blocked = vollerLeute(K, h, !X.schwach);
    const relief = blocked && X.frontSize >= s && us.length && lad.length && R.some(q => q.i === h.i && !q.g);
    if (blocked && !relief) { h.wl ||= w.t; const t = w.t - h.wl; if (X.offen && t > 60) return geh('aus'); if (t < (X.mittel && !X.schwach ? 450 : 260)) return; if (X.schwach) { h.voll = 1; return geh('aus'); } } // oben steht alles voller Leute: Sie bleiben außer Bogenweite und binden die dort, bis Widder oder Bresche die anderswohin ziehen. Ist anderswo offen, gehen sie dort mit hinein. Tut sich nichts, lässt eine schwache Welle es bleiben, eine starke geht trotzdem
    h.lt = sprossen(w, R, h, LADDER_SLOTS, K.T, K);
    if (relief) {
      // Launch the column while its shield line is still intact.
      h.nach = 1;
      ruf(w, X.von, us.filter(u => u.o?.k !== 'dig'), 'move', { ...vorn(h, 1.5), form: 1, dir: atan2(-h.nx, -h.nz) });
      sendLadders(w, X, h, lad, lad.filter(u => !u.o || u.o.k === 'move'));
    }
    haltung(w, X.von, us, h.g ? 'defend' : 'attack');
    const screens = lebt(w, h.sw || []);
    const shift = workDetail ? coveringOffset(w, X, h, K, bow.length, screens.length) : 0;
    haltung(w, X.von, bow, 'defend');
    inRotten(w, X.von, bow, screens, h.x + 0.5 - h.nz * shift, h.z + 0.5 + h.nx * shift, h.nx, h.nz);
    if (h.g && w.pl[X.gegen].ai === null) w.emit('msg', { pl: X.gegen, id: 'graben:' + h.i, lvl: 2, x: h.x + 0.5, z: h.z + 0.5, bild: 'leiter', txt: `An der ${ortsname(w, X.gegen, h.x, h.z)} werfen sie den Graben zu. ${h.werk ? 'Die Leitern bleiben vorerst hinten.' : 'Danach kommen die Leitern.'}` }); return geh(h.g ? 'graben' : 'lauf');
  }
  if (h.st === 'graben') { // unter dem Schutz der Schützen eine Gasse durchs Wasser werfen, dann erst die Leitern
    const flott = u => (u.u === 'spearman' || u.u === 'militia' ? 0 : 1), gr = us.filter(u => UNITS[u.u].can?.includes('dig')).sort((a, b) => flott(a) - flott(b) || a.id - b.id), G = h.gp ||= gassenplan(w, X, h), nass = G.filter(i => w.moat[i] === 2), dir = atan2(-h.nx, -h.nz);
    if (gasse(w, h)) { if (!h.werk) haltung(w, X.von, us, 'attack'); geh('lauf'); } /* wer noch schaufelt, macht seine Kachel fertig */ else {
      if (!gr.length || !G.length || dt > 600) return geh('aus'); h.n0 ||= us.length + bow.length; if (dt % 20 < 10 && (h.weg || 0) < (X.schwach ? 2 : 1) && nass.length > G.length / 3 && h.n0 - us.length - bow.length > 4 && vollerLeute(kundschaft(w, X.gegen), h, !X.schwach)) { h.weg = (h.weg || 0) + 1; h.vor = h.n0 = 0; ruf(w, X.von, us.filter(u => u.o), 'stop'); return geh('neu'); } // oben sind sie herbeigerannt, und es kostet: noch einmal hinaus aus dem Pfeilregen, später wieder her. Die Gasse bleibt, wie sie ist
      // The inner bank may be reachable only by walking around the castle.
      const outward = h.nx + h.nz * w.N;
      const reihe = nass.filter(i => w.nav.reach(X.from, i + outward, X.von));
      // A work party only needs the diggers the exposed bank can accommodate.
      const slots = reihe.length * 2 + 1;
      const limit = workDetail ? min(14, slots) : 14;
      let T = lebt(w, h.gt || []);
      if (T.length < min(9, limit)) {
        T = T.concat(gr.filter(u => !T.includes(u)).slice(0, limit - T.length));
        h.gt = T.map(u => u.id);
      }
      const da = T.filter(u => (u.x - h.x - 0.5) * h.nx + (u.z - h.z - 0.5) * h.nz < h.gd + 6), an = da.filter(u => u.o?.k === 'dig').length;
      ruf(w, X.von, T.filter(u => !da.includes(u) && u.o?.k !== 'move'), 'move', { ...vorn(h, h.gd + 2), dir }); ruf(w, X.von, da.filter(u => u.o?.k !== 'dig' && !(u.tg && w.t - u.at < 30)).slice(0, max(0, slots - an)), 'fill', vorn(h, h.gd)); for (const u of gr) if (u.o?.k === 'dig') { u.o.pts = reihe; u.o.no = []; if (!reihe.includes(u.o.i)) u.o.i = -1; }
      if (nass.length <= G.length / 2 && !h.vor && !h.werk) { h.vor = 1; ruf(w, X.von, us.filter(u => !T.includes(u)), 'move', { ...vorn(h, h.gd + 4), dir }); ruf(w, X.von, lad, 'move', { ...vorn(h, h.gd + 6), dir }); } /* halb zu: Jetzt brechen Leitern und Haufen auf, damit keine Sekunde vergeht, wenn die Gasse frei ist */ return;
    }
  }
  // A work party has no ladders. Let the commander receive its success before issuing any assault order.
  if (X.workOnly && h.werk && h.st === 'lauf') return;
  const L = leitern(w, X, h), auf = L.some(l => l.up >= 1);
  if (h.st === 'lauf') {
    if (auf) { geh('oben'); } else {
      if (dt >= 10 && (dt < 20 || dt % 20 < 10)) sendLadders(w, X, h, lad, lad.filter(u => !u.o || (u.o.k === 'move' && dt < 30)));
      if (!h.nach) {
        h.nach = 1;
        // A single ladder only needs a shield party. The rest close up once it is raised.
        const available = us.filter(u => u.o?.k !== 'dig');
        const escort = h.singleFile ? available.sort((a, b) => hyp(a.x - h.x, a.z - h.z) - hyp(b.x - h.x, b.z - h.z) || a.id - b.id).slice(0, 8) : available;
        ruf(w, X.von, escort, 'move', { ...vorn(h, 3.5), dir: atan2(-h.nx, -h.nz) });
      } /* die Schilde zuerst, eine Sekunde später die Leitern: Oben schießen sie auf den Nächsten */ if (!lad.length && !L.length) { h.nach = 0; geh('aus'); } else if (dt > 400) geh('aus'); return;
    }
  }
  if (h.st === 'oben' && auf && lad.length && dt % 30 < 10 && !w.nav.reach(X.from, X.lord, X.von)) { // oben, aber dahinter steht noch ein Ring: mit den übrigen Leitern gleich weiter
    const R = kranz(w, X.von, X.gegen, X.from, 1), hinab = abstieg(w, X.von, X.lord), c = leiterstelle(w, X.von, kundschaft(w, X.gegen), R.filter(q => hinab(q.i) && hyp(q.x - h.x, q.z - h.z) < 34), { gegen: X.gegen, lord: X.lord, n: 1, kennt: X.kennt, x: h.x, z: h.z, weit: 3.2 }); if (c) { Object.assign(h, { i: c.i, x: c.x, z: c.z, nx: c.nx, nz: c.nz, g: c.g, gd: c.gd, s: c.s, nach: 0 }); h.lt = sprossen(w, R, h, LADDER_SLOTS); for (const u of lad) u.o = null; return geh('lauf'); }
  }
  if (h.st === 'oben') {
    h.nach = 0;
    sendLadders(w, X, h, lad, lad.filter(u => !u.o));
    if (!L.length) return geh(lad.length ? 'lauf' : 'aus');
    if (auf) ruf(w, X.von, us.filter(u => (!u.o || u.o.k === 'move') && !(u.tg && w.t - u.at < 30)), 'amove', { x: X.ziel[0], z: X.ziel[1] }); }
}
export const haufenBereit = h => h.st !== 'neu' && h.st !== 'hin' && h.st !== 'vor';

// ---------- Schützen beschäftigen ----------
// Wer oben auf der Mauer niemanden mehr erreicht, rückt in Rotten auf Schussweite an den nächsten Verteidiger heran. Ist oben keiner mehr und der Weg frei, gehen sie den anderen nach
export function schuetzen(w, X, K, us, weg) {
  // A regrouping party must not send its covering archers back into range alone.
  const waiting = new Set((X.andere || []).filter(h => h.weg && ['neu', 'hin', 'bereit', 'vor', 'nah'].includes(h.st)).flatMap(h => h.bow));
  let frei = us.filter(u => !waiting.has(u.id) && !u.o && w.t - (u.sT || -999) > 60 && !(u.tg && w.t - u.at < 40)); if (!frei.length) return; const p = w.pl[X.gegen], oben = K.S.filter(q => q.up).concat(K.M.filter(q => q.up)), a = u => atan2(u.x - p.sx, u.z - p.sz);
  // Once the assault starts, only the assigned escorts need to stay with the ladders.
  const targetCrews = !weg && !oben.length, supporting = targetCrews && X.andere?.length;
  if (supporting && (X.workOnly || !X.andere.some(h => ['graben', 'lauf', 'oben'].includes(h.st)))) return;
  if (targetCrews) {
    for (const q of K.G || []) for (const u of lebt(w, q.b.crew)) if (u.up && u.crew === q.b.id) oben.push(u);
    if (supporting) {
      const escorts = new Set(X.andere.flatMap(h => h.bow));
      frei = frei.filter(u => !escorts.has(u.id) && !u.up && !u.tg && !u.oq.length && u.st === 'defend'
        && oben.some(b => hyp(u.x - b.x, u.z - b.z) < UNITS[u.u].rng * 1.5));
    }
  }
  for (const rng of new Set(frei.map(u => UNITS[u.u].rng))) { const T = frei.filter(u => UNITS[u.u].rng === rng).sort((u, v) => a(u) - a(v) || u.id - v.id); for (let k = 0; k < T.length; k += 8) { // Bogen und Armbrust für sich, jeder auf seine Weite
    const G = T.slice(k, k + 8), mx = G.reduce((s, u) => s + u.x, 0) / G.length, mz = G.reduce((s, u) => s + u.z, 0) / G.length; let b = null, bd = targetCrews ? rng * 1.5 : 46; for (const q of oben) { const e = hyp(q.x - mx, q.z - mz); if (e < bd) { bd = e; b = q; } }
    if (b) {
      const r = rng - 2;
      if (bd <= r + 1) continue;
      const x = b.x + (mx - b.x) / bd * r, z = b.z + (mz - b.z) / bd * r;
      // Do not let a nearby group pull a distant archer around a blocked approach.
      const line = supporting ? G.filter(u => hyp(u.x - b.x, u.z - b.z) < rng * 1.5 && w.nav.clear(nodeOf(w, u), w.idx(x, z), X.von)) : G;
      if (line.length) ruf(w, X.von, line, 'amove', { x, z });
    } else if (weg) ruf(w, X.von, G, 'amove', { x: X.ziel[0], z: X.ziel[1] });
  } }
}

// ---------- Heerführer ohne Burg (sturmlauf.js): Plan, Aufstellung, Zeichen, Sturm, Abzug ----------
// L.P = { hf: [Leiterhaufen…], mit: 1 = die Flanke geht mit dem Leiterhaufen, rk: [Rückhalt], um: Umriss der Burg, gl: [Geleit des Widders], wo, wr, wb: Warteplätze von Haupthaufen, Rückhalt (wache: beim Geschütz), Schützen, q: Schwerpunkt, ring: Abstand der äußersten Mauer, ram: Takt, an dem Widder und Ebenhoch losrollten, an: Takt, an dem der Haupthaufen anrückt, nk: Rückhalt ist nachgerückt, hx/ht: das Hindernis, auf das drinnen alle einhauen, schwach: nicht stark genug, um sich zu teilen, leer: drinnen steht kaum noch jemand, vt: seit wann sie auf eine Lücke warten, werk: 1 nur den Graben zuwerfen, 2 dabei, sl: die Leitern, die sie derweil anderswo zeigen }
const KENNT = [0.3, 0.75, 0.95, 1];
export const offenAm = (w, L) => { const Z = L.ziel, t = Z?.tor && w.bld(Z.tor); return !!(Z && ((Z.tor && (!t || t.gate?.br || t.gate?.cap === L.von)) || (Z.br >= 0 && w.wk[Z.br] < 2 && !w.occ[Z.br]))); }; // eine Notschanze aus Brettern zählt nicht als Mauer: da gehen sie durch
export function rahmen(w, L) { const p = w.pl[L.gegen], h = w.unit(p.lordId), k = w.bld(p.keep), z = h ? [h.x, h.z] : [p.sx, p.sz], d = k ? w.door(k) : z, n = h && !h.up ? nodeOf(w, h) : w.nav.nearest(d[0], d[1], L.von, -1, 10); return { von: L.von, gegen: L.gegen, from: w.nav.nearest(L.lager[0], L.lager[1], L.von, -1, 10), lord: n, ziel: z, kennt: KENNT[(L.stufe || 2) - 1] ?? 1, andere: L.P?.hf.filter(h => h.st !== 'aus') || [], um: L.P?.um, schwach: L.P?.schwach, workOnly: L.P?.werk > 1 }; }
export function wegFrei(w, L) { const X = rahmen(w, L), p = w.pl[L.gegen], k = w.bld(p.keep); if (X.from < 0) return false; if (w.nav.reach(X.from, X.lord, L.von)) return true; if (!k) return true; const [x, z] = w.door(k), b = w.nav.nearest(x, z, L.von, -1, 10); return b >= 0 && w.nav.reach(X.from, b, L.von); }
export function planen(w, L, inf, bow, lad, eng) {
  const p = w.pl[L.gegen], X = rahmen(w, L), K = kundschaft(w, L.gegen), R = kranz(w, L.von, L.gegen, X.from), P = L.P = { hf: [], rk: [], ram: 0, nk: 0, um: umriss(w, L.gegen) }, Z = L.ziel, tor = Z.tor && w.bld(Z.tor), [lx, lz] = L.lager; K.um = X.um = P.um;
  const S = inf.slice().sort((a, b) => kampf(b) - kampf(a) || a.id - b.id), rk = S.length > 11 ? S.filter((_, k) => k % 4 === 1) : [], rest = S.filter(u => !rk.includes(u)); P.rk = rk.map(u => u.id); // der Rückhalt: jeder Vierte, quer durch alle Waffen
  const ram = eng.some(e => e.u === 'ram'), zwei = L.bau > 0 || eng.some(e => e.u !== 'mantlet'), stark = summe(inf) > summe(K.M.map(q => q.u)) * 1.2; // reicht es, sich zu teilen? Sonst bleiben alle so nah beisammen, dass einer dem anderen helfen kann
  // Steht noch eine Leiter von vorhin, gehen alle dorthin: Das ist der Weg, den man schon kennt
  const alt = w.ladders.filter(l => l.pl === L.von && l.k === 'ladder' && l.up >= 1).map(l => [besetzt(K, l.tx + 0.5, l.tz + 0.5), l]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id)[0]?.[1], nahe = alt ? R.filter(q => hyp(q.x - alt.tx, q.z - alt.tz) < 14) : [], RL = nahe.length > 3 ? nahe : R;
  if (lad.length) { // die Schnellen mit den Leitern, die Schweren an Tor und Bresche. Eine schwache Welle zersplittert sich nicht, sie geht fast geschlossen mit den Leitern. Rollt ein Widder, bleiben die Leitern in seiner Nähe: Wer als Erster drin ist, soll nicht warten müssen, bis der Haupthaufen um die halbe Burg gelaufen ist
    const flink = (a, b) => UNITS[b.u].spd - UNITS[a.u].spd || a.id - b.id, such0 = (weit, fehl) => leiterhaufen(w, X, K, RL, rest.slice().sort(flink).slice(0, ceil(rest.length * (!zwei ? 1 : stark ? 0.55 : ram ? 0.6 : 0.72))), bow.slice().sort(flink).slice(0, ceil(bow.length * (zwei && stark ? 0.55 : 0.8))), lad, { x: lx, z: lz, weit, fehl }), such = weit => { const h = such0(weit); if (!h || !L.fehl?.length) return h; const alt = L.fehl.find(q => hyp(q[0] - h.x, q[1] - h.z) < q[2]); if (!alt) return h; const F = SCHLACHT.ENGE.FEHLSCHLAG, g = such0(max(weit, F.weit), L.fehl); if (!g || g.s > h.s * F.mal + F.plus) return h; g.statt = [alt[0], alt[1]]; return g; }; /* wo der letzte Sturm liegen blieb, versuchen sie es nicht noch einmal, außer jede andere Stelle ist deutlich stärker besetzt */ let h = such(RL !== R ? 3.2 : !ram ? 1.2 + X.kennt : stark ? 1.35 : 1.1); if (ram && RL === R && (!h || h.s > (h.ids.length + h.bow.length) * 0.7)) { const g = such(1.2 + X.kennt); if (g && (!h || g.s < h.s * 0.6)) h = g; } /* neben dem Widder steht oben alles voll: dann doch weiter weg */ if (h) { P.hf.push(h); const S = eng.filter(e => e.u === 'mantlet' && e.cw?.length); h.sw = S.slice(0, zwei ? S.length >> 1 : S.length).map(e => e.id); } // Schirmwände für die Schützen, die den Leitern Deckung geben
  }
  const f = lebt(w, L.fl || []), fh = lebt(w, L.flh || []); if (f.length && fh.length) { const h0 = P.hf[0], h = leiterhaufen(w, X, K, R, f.filter(u => !fern(u)), f.filter(fern), fh, { x: f[0].x, z: f[0].z, weit: 1.2, meide: h0 && [h0.x, h0.z, 14] }); if (h) { h.fl = 1; if (h.g && h0) { h0.ids.push(...h.ids); h0.bow.push(...h.bow); h0.lad.push(...h.lad); P.mit = 1; } else P.hf.push(h); } } // Steht auch auf der anderen Seite Wasser vor der Mauer, gräbt die Flanke nicht noch einmal, sondern kommt durch dieselbe Gasse
  if (eng.some(e => e.u === 'ram')) { const inH = new Set(P.hf.flatMap(h => h.ids)), G = rest.filter(u => !inH.has(u.id)); P.gl = G.slice(0, min(8, max(6, ceil(G.length * 0.4)))).map(u => u.id); } // die Schwersten gehen hinter dem Widder her
  if (P.hf[0] && eng.some(e => e.u === 'belfry')) { const h = P.hf[0], q = R.filter(c => c.nx === h.nx && c.nz === h.nz && c.g === h.g).map(c => [abs(abs((c.x - h.x) * h.nz) + abs((c.z - h.z) * h.nx) - 6) + abs((c.x - h.x) * h.nx + (c.z - h.z) * h.nz) * 9, c]).sort((a, b) => a[0] - b[0] || a[1].i - b[1].i)[0]; if (q && q[0] < 3) Z.eb = q[1].i; } // das Ebenhoch legt neben den Leitern an, durch dieselbe Gasse
  P.ring = r1(max(L.R, ...R.map(c => hyp(c.x + 0.5 - p.sx, c.z + 0.5 - p.sz)))); if (!Z.b && !Z.wahl) { const rohr = eng.filter(e => UNITS[e.u].rng), c = (rohr.length || L.bau || (!tor && eng.some(e => e.u === 'ram'))) && breschstelle(w, K, R, { gegen: L.gegen, a: L.a, weit: 0.9, le: P.hf[0], mange: rohr.some(e => UNITS[e.u].spd), fest: rohr.filter(e => !UNITS[e.u].spd).map(e => [e.x, e.z]) }); if (c) Z.br = c.i; }
  P.schwach = stark || !L.wellen || (!L.endlos && L.n + 1 >= L.wellen.length) ? 0 : 1; /* die letzte Welle geht in jedem Fall, und der Hauptmann auch: Wenn der Spieler Sturm ruft, wird gestürmt */ P.nur = P.hf[0] && (!ram || RL !== R) ? 1 : 0; P.werk = P.nur && P.hf[0].g > 0 && P.hf[0].g < 5 && !stark && !eng.some(e => e.u === 'belfry') && L.wellen && (L.endlos || L.n + 1 < L.wellen.length) ? 1 : 0; if (P.werk) { const h = P.hf[0]; h.werk = 1; P.sl = h.lad; h.lad = []; P.nur = 0; } return plaetze(w, L, X, K); // werk: zu schwach zum Stürmen, und ein Graben ist im Weg. Dann wirft diese Welle nur die Gasse zu, durch die die nächste kommt. Ihre Leitern zeigt sie derweil mit dem Haupthaufen vor der Front (P.sl): Wohin die Leitern gehen, dorthin laufen die Verteidiger
}
// Wo sie warten: Schwerpunkt q (Tor, Bresche oder, wenn nur Leitern da sind, deren Mauerstück), davor Haupthaufen, Schützen und Rückhalt, alle in Richtung P.a. Ohne Widder geht alles über die Leitern (P.nur), dann wartet auch der Haupthaufen dort
function plaetze(w, L, X, K) {
  const P = L.P, p = w.pl[L.gegen], Z = L.ziel, tor = Z.tor && w.bld(Z.tor), [lx, lz] = L.lager, nur = P.nur && P.hf[0]; P.ni = nur ? nur.i : -1; P.a = nur ? round(atan2(nur.nx, nur.nz) * 1000) / 1000 : L.a; const sx = sin(P.a), cz = cos(P.a), br = Z.br >= 0 ? [Z.br % w.N + 0.5, ((Z.br / w.N) | 0) + 0.5] : null;
  const q = nur ? [nur.x + 0.5, nur.z + 0.5] : tor && lebt(w, L.eng || []).some(e => e.u === 'ram') ? [tor.cx, tor.cz] : br || (tor ? [tor.cx, tor.cz] : [p.sx + sx * L.R, p.sz + cz * L.R]), quer = nur ? 1 : P.hf.length && (P.hf[0].x - p.sx) * cz - (P.hf[0].z - p.sz) * sx < 0 ? -1 : 1; P.q = q.map(r1);
  // A projecting tower can cover the entire gate approach. Use the wider camp search radius for a weak wave with a ram escort.
  const searchDepth = P.schwach && L.stufe > 1 && P.gl?.length ? 48 : 40;
  P.wo = warteplatz(w, L.von, K, X.from, q[0], q[1], sx, cz, K.w - 1.5, searchDepth) || [lx, lz];
  const d = hyp(P.wo[0] - q[0], P.wo[1] - q[1]); P.wb = warteplatz(w, L.von, K, X.from, q[0] - cz * quer * 7, q[1] + sx * quer * 7, sx, cz, d + 3, d + 9) || P.wo; P.wr = warteplatz(w, L.von, K, X.from, q[0] + cz * quer * 9, q[1] - sx * quer * 9, sx, cz, max(d + 6, P.ring + 19 - hyp(q[0] - p.sx, q[1] - p.sz)), d + 20) || [lx, lz]; return P;
}
// Bis zum Zeichen: Haupthaufen, Rückhalt und Schützen warten, wo nichts hinreicht, Schirmwände davor. Wer angegriffen wird, wehrt sich und kehrt zurück (Haltung „Verteidigen“), statt Ausfällen bis unter die Mauer nachzulaufen
export function aufstellen(w, L, inf, bow, eng) {
  const P = L.P; if (!P?.wo) return; if (P.nur && P.hf[0]?.i !== P.ni) { const K = kundschaft(w, L.gegen); K.um = P.um; plaetze(w, L, rahmen(w, L), K); } const a = P.a ?? L.a, inH = new Set(P.hf.filter(h => h.st !== 'aus').flatMap(h => [...h.ids, ...h.bow])), rk = new Set(P.rk), dir = a + PI, hin = (us, o, r, st = 'defend') => { haltung(w, L.von, us, st); marsch(w, L.von, L.gegen, us.filter(u => !u.o && !u.tg && hyp(u.x - o[0], u.z - o[1]) > r), o[0], o[1], { um: P.um, dir, r: hyp(o[0] - w.pl[L.gegen].sx, o[1] - w.pl[L.gegen].sz) }); };
  const gl = geleit(w, L, eng), m = inf.filter(u => !inH.has(u.id) && !rk.has(u.id) && !gl?.has(u.id)), r = inf.filter(u => rk.has(u.id)), b = bow.filter(u => !inH.has(u.id)), NAH = sicher(w, L.gegen), near = P.an && [P.q[0] + sin(a) * NAH, P.q[1] + cos(a) * NAH];
  const ge = near && !(L.wellen && feuer(kundschaft(w, L.gegen), ...near, sqrt(m.length * 0.55))) ? near : P.wo;
  hin(m, ge, 4 + sqrt(m.length)); if (P.sl) hin(lebt(w, P.sl), [ge[0] + sin(a) * 2, ge[1] + cos(a) * 2], 5); /* rollt der Widder oder wackelt die Mauer, rücken sie an den Rand der Schussweite vor: Von weit draußen käme der Haupthaufen eine halbe Minute zu spät */ const wa = r.slice(0, 3 * (P.wz?.length || 0)); hin(r.filter(u => !wa.includes(u)), P.wr, 4 + sqrt(r.length)); hin(b, P.wb, 4 + sqrt(b.length), 'hold'); // Schützen halten Stellung: Mit „Verteidigen“ gingen sie jedem Bogen auf der Mauer bis in dessen Reichweite entgegen
  if (L.i % 12 === 0 || !P.wache) { const alle = eng.filter(e => UNITS[e.u].rng && e.cw?.length && !e.o?.n), fest = alle.filter(e => !UNITS[e.u].spd), G = fest.length ? fest : alle, k = fest.length ? -4 : 7; if (G.length) { const x = G.reduce((s, e) => s + e.x, 0) / G.length + sin(a) * k, z = G.reduce((s, e) => s + e.z, 0) / G.length + cos(a) * k; P.wache = 1; if (!P.nur) { const K = kundschaft(w, L.gegen); for (let m = 0; m < 16; m += 2) { const X = x + sin(a) * m, Z = z + cos(a) * m; if (!w.inside(X, Z, 4)) break; if (feuer(K, X, Z) < 4 && zuNah(P.um, X, Z, NAH) < 0.5) { P.wr = [r1(X), r1(Z)]; break; } } } } P.wz = G.filter(e => hyp(e.x - P.wr[0], e.z - P.wr[1]) > 7).slice(0, 4).map(e => [r1(e.x + sin(a) * 5), r1(e.z + cos(a) * 5)]); } // der Rückhalt bewacht zugleich das Geschütz: vor den Bliden, hinter den Mangen. Wo es dafür zu heiß oder zu weit ist, stehen drei Mann Wache hinter jedem Stück
  wa.forEach((u, k) => { const q = P.wz[(k / 3) | 0]; if (!q) return; const s = (k % 3 - 1) * 2.4, x = q[0] + cos(a) * s, z = q[1] - sin(a) * s; if (!u.o && !u.tg && hyp(u.x - x, u.z - z) > 2) ruf(w, L.von, [u], 'move', { x, z, dir }); });
  if (!P.ram) eng.filter(e => rollt(e) && !e.o).forEach((e, k) => { const s = (k & 1 ? -1 : 1) * (6 + (k >> 1) * 4), x = P.wo[0] + sin(a) * 4 + cos(a) * s, z = P.wo[1] + cos(a) * 4 - sin(a) * s; if (hyp(e.x - x, e.z - z) > 4 && w.inside(x, z, 4)) ruf(w, L.von, [e], 'move', { x, z, dir }); }); // Widder und Ebenhoch warten mitten unter den eigenen Leuten, nicht davor
  const mit = new Set(P.hf.flatMap(h => h.sw || [])), S = eng.filter(e => e.u === 'mantlet' && !e.o && !mit.has(e.id)); S.forEach((e, i) => { const s = (i - (S.length - 1) / 2) * 3.8, x = P.wo[0] - sin(a) * 3 + cos(a) * s, z = P.wo[1] - cos(a) * 3 - sin(a) * s; if (hyp(e.x - x, e.z - z) > 2) ruf(w, L.von, [e], 'move', { x, z, dir }); });
}
// Nachschub: Leiterträger ohne Haufen schließen sich dem nächsten an, der noch steht
function auffuellen(w, L, X) { const P = L.P, H = P.hf.filter(h => h.st !== 'aus'), drin = new Set(P.hf.flatMap(h => h.lad)), N = lebt(w, L.hilf || []).filter(u => u.u === 'ladder' && !u.o && !drin.has(u.id)); if (!N.length || !H.length) return; const h = H.sort((a, b) => a.lad.length - b.lad.length)[0]; h.lad.push(...N.map(u => u.id)); marsch(w, X.von, X.gegen, N, h.sx, h.sz, { um: X.um, r: hyp(h.sx - w.pl[X.gegen].sx, h.sz - w.pl[X.gegen].sz) }); }
export const sammeln = (w, L) => { const X = rahmen(w, L); if (L.i % 5 === 0) auffuellen(w, L, X); for (const h of L.P.hf) haufen(w, X, h, 0); }; // Leiterhaufen an ihren Sammelplatz, ohne Zeichen zum Sturm
export function ohne(P, ids) { const F = new Set(ids), f = L => L.filter(id => !F.has(id)); P.rk = f(P.rk); if (P.gl) P.gl = f(P.gl); if (P.guard) P.guard = f(P.guard); for (const h of P.hf) { h.ids = f(h.ids); h.bow = f(h.bow); h.lad = f(h.lad); for (const k of ['sw', 'gt']) if (h[k]) h[k] = f(h[k]); } } // wer einen eigenen Befehl bekam, gehört zu keinem Haufen mehr
// Fällt die Besatzung aus, schneiden Haupthaufen und Rückhalt ihr den Rückweg ab, solange das nicht unter der Mauer endet
export function abfangen(w, L, inf) {
  const P = L.P, p = w.pl[L.gegen], F = w.units.filter(u => u.mil && u.hp > 0 && !u.up && !u.crew && !UNITS[u.u].engine && w.friend(u.pl, L.gegen) && u.u !== 'lord' && davor(P.um || [], p, u.x, u.z) > 5); if (F.length < 3) return false; const x = F.reduce((s, u) => s + u.x, 0) / F.length, z = F.reduce((s, u) => s + u.z, 0) / F.length; if (feuer(kundschaft(w, L.gegen), x, z) > 9 || (zuNah(P.um, x, z, 13) > 0 && !lebt(w, L.eng || []).some(e => hyp(e.x - x, e.z - z) < 11))) return false; // wer nur vor der eigenen Mauer steht, will gejagt werden
  const ram = P.gl?.length && escortRam(lebt(w, L.eng || []));
  const distantSortie = ram && hyp(x - ram.x, z - ram.z) > ESCORT_RANGE;
  const im = new Set(P.hf.filter(h => h.st !== 'aus').flatMap(h => h.ids));
  const U = inf.filter(u => !(distantSortie && P.gl.includes(u.id)) && hyp(u.x - x, u.z - z) < (im.has(u.id) ? 15 : 44) && !(u.tg && w.t - u.at < 30));
  if (summe(U) < summe(F) * 0.7) return false;
  return ruf(w, L.von, U.filter(u => u.o?.k !== 'amove' && u.o?.k !== 'dig'), 'amove', { x, z });
}
const rollt = e => (e.u === 'ram' || e.u === 'belfry') && e.cw?.length && !e.dock;
const ESCORT_RANGE = 9;
const escortRam = eng => eng.find(e => e.u === 'ram' && rollt(e));
// Ein Ebenhoch, das vor dem Graben steht, öffnet nichts mehr
const taugt = (w, L, e) => { if (!rollt(e)) return false; if (e.u !== 'belfry') return true; const i = L.ziel.eb >= 0 ? L.ziel.eb : L.ziel.le, n = nodeOf(w, e); return i >= 0 && w.nav.deck[i] > NO_DECK && VIER.some(([x, z]) => { const j = i + z * w.N + x; return !w.wk[j] && !w.nav.solid[j] && w.nav.reach(n, j, L.von); }); };
// Das Geleit steht schon beim Warten dicht hinter dem Widder, sonst liefe es ihm hinterher: Ein Ausfall soll erst an ihm vorbei. Rückgabe: die Leute, die dort gebunden sind, null ohne Widder
function geleit(w, L, eng, waiting = false) {
  const P = L.P, e = escortRam(eng);
  if (!e) return null;
  const escort = lebt(w, P.gl || []);
  // When the breach is elsewhere, a small guard stays with the idle ram.
  const G = waiting ? escort.slice(0, 4) : escort;
  if (!G.length) return null;
  const p = w.pl[L.gegen], d = hyp(e.x - p.sx, e.z - p.sz) || 1;
  // A party still heading for the old staging area can miss a turn of the ram.
  const behind = G.some(u => hyp(u.x - e.x, u.z - e.z) > ESCORT_RANGE);
  const gap = behind && (e.o?.k === 'bld' || e.o?.k === 'wall') && hyp(e.x - P.q[0], e.z - P.q[1]) > 15 ? 1.6 : 4.6;
  const nx = (e.x - p.sx) / d, nz = (e.z - p.sz) / d;
  let x = e.x + nx * gap, z = e.z + nz * gap;
  // Once the ram is striking, the escort can guard it from the edge of heavy fire.
  if (L.wellen && w.opt.difficulty !== 1 && L.stufe > 1 && L.st === 'beschuss' && e.sh && w.t - e.sh < UNITS.ram.cd * 2) {
    const scouts = kundschaft(w, L.gegen);
    if (!scouts.M.some(u => !u.up && hyp(u.x - e.x, u.z - e.z) < 8 && davor(P.um, p, u.x, u.z) > 5)) {
      let risk = feuer(scouts, x, z);
      for (let s = gap + 2; risk > 9 && s < 17; s += 2) {
        const tx = e.x + nx * s, tz = e.z + nz * s, next = feuer(scouts, tx, tz);
        if (next >= risk || !w.inside(tx, tz, 2)) continue;
        x = tx; z = tz; risk = next;
      }
    }
  }
  haltung(w, L.von, G, 'defend');
  const returning = G.filter(u => {
    if (u.tg) {
      // Break off a distant pursuit once clear of melee.
      if (u.o?.k !== 'amove' || u.oq?.length) return false;
      const t = w.unit(u.tg);
      return t && hyp(t.x - e.x, t.z - e.z) > ESCORT_RANGE && hyp(t.x - u.x, t.z - u.z) > 2;
    }
    const distance = hyp(u.x - x, u.z - z);
    return distance > 3.2 && !(u.o?.k === 'move' && distance < 7);
  });
  ruf(w, L.von, returning, 'move', { x, z, dir: atan2(p.sx - e.x, p.sz - e.z) });
  return new Set(G.map(u => u.id));
}
// Wie viele Kacheln breit ist das Loch an der gewählten Stelle?
const breite = (w, L) => { const i = L.ziel.br; if (!(i >= 0)) return 9; if (w.wk[i]) return 0; let n = 1; for (const s of [1, w.N]) { let k = 1, m = 0; for (const v of [1, -1]) for (let j = 1; j < 6; j++) { const q = i + s * v * j; if (w.wk[q]) { m = 1; break; } if (w.occ[q] || w.nav.solid[q]) break; k++; } if (m) n = max(n, k); } return n; };
const hauptDa = (w, L) => { const P = L.P, fort = new Set([...P.hf.filter(h => h.st !== 'aus').flatMap(h => h.ids), ...P.rk, ...(P.gl || [])]), M = lebt(w, L.ids).filter(u => !fort.has(u.id)); return M.filter(u => hyp(u.x - P.wo[0], u.z - P.wo[1]) < 16 + sqrt(M.length)).length >= M.length * 0.6; }; // steht der Haupthaufen, wo er warten soll? Zieht der Leiterhaufen um, muss er erst hinterher
// A straight wall beyond the ditch can hide a dry, stepped frontage in the first survey.
// A weaker wave has time for one more look while its carriers are still outside bow range.
function dryApproach(w, X, h) {
  if (!h.g || h.werk || h.dryChecked || (h.um || 0) >= 2 || (h.st !== 'hin' && h.st !== 'bereit')) return false;
  const K = kundschaft(w, X.gegen, X.von);
  if (!vollerLeute(K, h)) return false;
  h.dryChecked = 1;
  const carriers = lebt(w, h.lad), infantry = lebt(w, h.ids), archers = lebt(w, h.bow);
  if (!carriers.length || !infantry.length) return false;
  const risk = besetzt(K, h.x + 0.5, h.z + 0.5);
  const dry = kranz(w, X.von, X.gegen, X.from).filter(q => !q.g && besetzt(K, q.x + 0.5, q.z + 0.5) < risk * 0.45);
  if (!dry.length) return false;
  K.um = X.um;
  const other = X.andere.find(a => a !== h);
  const next = leiterhaufen(w, X, K, dry, infantry, archers, carriers, { x: h.sx, z: h.sz, weit: 1.7, meide: other && [other.x, other.z, 14] });
  if (!next || vollerLeute(K, next)) return false;
  Object.assign(h, next, { um: (h.um || 0) + 1, gp: null });
  return true;
}

// Während die Steine fliegen: 0 warten, 1 Widder und Ebenhoch rollen los, 2 das Zeichen zum Sturm, 3 die Gasse durch den Graben liegt, 4 der Graben war zu teuer, 5 oben stehen zu viele. Alles soll zugleich an der Mauer sein
export function zeichen(w, L, eng, dt, weg, rohr) {
  const P = L.P, X = rahmen(w, L); X.waitForSignal = !!L.wellen && L.stufe > 1;
  if (X.waitForSignal && P.schwach && !weg && !P.werk) {
    for (const h of P.hf) if (dryApproach(w, X, h)) P.an = P.vt = 0;
  }
  for (const h of P.hf) haufen(w, X, h, 0, !!P.an); if (L.i % 2 === 0) geleit(w, L, eng); const bereit = P.hf.every(haufenBereit), roll = eng.filter(rollt); if (L.i % 3 === 0 || P.leer === undefined) { const K = kundschaft(w, L.gegen); P.leer = summe([...lebt(w, L.ids), ...lebt(w, L.bow), ...lebt(w, L.fl || [])]) > 2.6 * (summe(K.S.map(q => q.u)) + summe(K.M.map(q => q.u)) + K.G.reduce((a, q) => a + min(q.g, 3.5) * WERT.archer, 0)) ? 1 : 0; } /* besetzte Turmgeschütze zählen wie drei Bogenschützen */ /* Drinnen steht kaum noch jemand: Dann wird nicht erst zwei Minuten lang geschossen, sonst füllt sich die Mauer wieder */ const leer = P.leer; if (leer && P.werk === 1) { const h = P.hf[0]; P.werk = 0; h.werk = 0; h.lad = P.sl || []; P.sl = null; P.nur = 1; h.st = 'neu'; } const frist = rohr && !leer ? 1150 : 0, i = L.ziel.br, bricht = i >= 0 && w.wk[i] > 0 && w.whp[i] < w.wallHp(i) * 0.6; const weit = e => hyp(e.x - P.q[0], e.z - P.q[1]), gleich = weg || bricht || (leer ? bereit : roll.length ? P.ram > 0 && roll.some(e => weit(e) < 22) : rohr ? dt >= frist - 120 : bereit); if (gleich) P.an ||= w.t; else if (P.an && w.t - P.an > 200) P.an = 0; /* aufschließen, wenn der Widder noch wenige Sekunden hat, nicht früher: Am Rand der Bogenweite reichen immer noch die Springolfe herüber. Ist die Lücke geflickt, wieder aus der Schussweite */
  if (P.werk > 1) { const h = P.hf[0]; haufen(w, X, h, 1); return h.st === 'lauf' || h.st === 'oben' ? 3 : h.st === 'aus' && h.voll ? 5 : h.st === 'aus' || L.kraft / L.v0 < 0.74 ? 4 : 0; } if (P.werk && !weg && bereit && P.an && w.t - P.an > 60) { P.werk = 2; P.hf[0].werk = 1; return 0; }
  if (weg && dt > 60 && (bereit || dt > 420) && (w.t - P.an > 110 || (breite(w, L) > 1 && w.t - P.an > 50))) return 2; if (roll.length && !P.ram && !weg) { const t = max(...roll.map(e => weit(e) / UNITS[e.u].spd * 10)); if (dt >= frist - t - 60 && (rohr || bereit || dt > 260)) { P.ram = w.t; return 1; } return 0; }
  const nahe = leer || !roll.length || roll.some(e => weit(e) < 15) || w.t - P.ram > 520; if (!weg && bereit && P.hf.some(h => h.st === 'nah')) { // niemand bläst zum Sturm, solange dort, wo die Leitern hinsollen, alles voller Leute steht
    const K = kundschaft(w, L.gegen), zu = P.hf.every(h => h.st === 'aus' || vollerLeute(K, h, !P.schwach)); if (!zu) P.vt = 0; else { P.vt ||= w.t; const t = w.t - P.vt; if (P.schwach) { if (!roll.length && t > 250) return 5; for (const h of P.hf) if (h.st === 'nah') h.st = 'neu'; P.an = 0; return 0; } const neu = P.hf.filter(h => h.st === 'nah' && !h.zog); if (neu.length) { for (const h of neu) { h.zog = 1; h.st = 'neu'; } P.an = 0; return 0; } if (t < (rohr || roll.length ? 600 : 250)) return 0; } } // Eine schwache Welle zieht sich noch einmal aus der Schussweite zurück und versucht es ein zweites Mal, dann heim. Eine starke sieht sich einmal anderswo um und lässt sonst so lange ihr Geschütz arbeiten: Wer dort oben steht, fehlt an der Bresche
  return dt >= frist && ((bereit && nahe && w.t - P.an > 90 && hauptDa(w, L)) || dt > frist + 800 + 500 * max(0, ...P.hf.map(h => h.um || 0))) ? 2 : 0; // wer die Stelle wechselt, bekommt die Zeit für den Weg
}
// Bevor das Horn geht, noch einmal zählen: Wer in der Wartezeit schon so viel verloren hat, dass es drinnen mehr sind als draußen, geht heim, statt den Rest an die Mauer zu schicken
export function hoffnung(w, L, us, eng) { // '' = los, sonst der Grund, es zu lassen
  const K = kundschaft(w, L.gegen), P = L.P, hier = summe(us), dort = summe(K.S.map(q => q.u)) + summe(K.M.map(q => q.u)), H = P.hf.filter(h => h.st !== 'aus'); if (L.kraft / L.v0 <= 0.62 && hier <= dort) return 'verlust';
  return H.length && hier < dort && !eng.some(rollt) && H.every(h => (h.um || 0) > 1 && besetzt(K, h.x + 0.5, h.z + 0.5) > 22) ? 'besetzt' : ''; // wohin sie auch zogen, oben standen schon Leute
}
export function sturmBeginn(w, L, inf, bow, eng, alle) { const P = L.P, a = P.a ?? L.a; P.los = w.t; if (alle) { P.nk = 1; P.guard = []; } const mit = new Set(P.hf.flatMap(h => [...(h.sw || []), ...h.bow])); inRotten(w, L.von, [], eng.filter(e => e.u === 'mantlet' && !mit.has(e.id)), P.q[0], P.q[1], sin(a), cos(a), bow.filter(u => !mit.has(u.id)).length); void inf; } // die Schirmwände sind langsam und fahren zuerst
// Echte begehbare Bresche oder offenes Tor bis ins Burginnere (kein reines Außenmauerloch bei geschlossenen Innenringen)
function brescheDurchgang(w, L) {
  const hw = heerWeg(w, L.von);
  return hw?.offen && (hw.art === 'Bresche' || hw.art === 'Tor') ? [hw.x, hw.z] : null;
}
// Durch die Öffnung: liegt sie auf einer anderen Seite, erst außen herum zum Sammelplatz der Leitern, dann hinauf
function hinein(w, L, X, us, offen = true, durchgang = null, erzwinge = false) {
  const P = L.P, p = w.pl[L.gegen];
  const frei = us.filter(u => (erzwinge ? (!u.up && (!u.o || u.o.k === 'move' || (u.o.k === 'amove' && hyp(u.x - (durchgang?.[0] ?? u.x), u.z - (durchgang?.[1] ?? u.z)) > 6))) : (!u.o || (u.o.k === 'move' && !u.oq.length))) && !(u.tg && w.t - u.at < 30));
  if (!frei.length) return;
  haltung(w, L.von, frei, 'attack');
  const Z = L.ziel, t = Z.tor && w.bld(Z.tor), auf = offenAm(w, L), h = !durchgang && !auf && P.hf.find(h => h.st === 'oben');
  let T = null, S = null; // T: die Öffnung, S: der Platz davor außer Bogenweite
  if (durchgang) {
    T = durchgang;
    const d = hyp(T[0] - p.sx, T[1] - p.sz) || 1, r = sicher(w, L.gegen);
    S = [T[0] + (T[0] - p.sx) / d * r, T[1] + (T[1] - p.sz) / d * r];
  } else if (h) { T = [h.x, h.z]; S = [h.sx, h.sz]; }
  else if (auf && (t || Z.br >= 0)) { T = t ? [t.cx, t.cz] : [Z.br % w.N, (Z.br / w.N) | 0]; const d = hyp(T[0] - p.sx, T[1] - p.sz) || 1, r = sicher(w, L.gegen); S = [T[0] + (T[0] - p.sx) / d * r, T[1] + (T[1] - p.sz) / d * r]; }
  if (!T) { ruf(w, L.von, frei, 'amove', { x: X.ziel[0], z: X.ziel[1] }); return; }
  const a = atan2(T[0] - p.sx, T[1] - p.sz), weit = frei.filter(u => abs(winkel(atan2(u.x - p.sx, u.z - p.sz) - a)) > 0.5 && hyp(u.x - S[0], u.z - S[1]) > 16 && hyp(u.x - T[0], u.z - T[1]) > 14), da = frei.filter(u => !weit.includes(u));
  if (weit.length) marsch(w, L.von, L.gegen, weit, S[0], S[1], { um: P.um, r: hyp(S[0] - p.sx, S[1] - p.sz), ...(offen ? { dann: X.ziel } : {}) });
  if (!offen && !(P.ht > w.t)) { P.ht = w.t + 80; P.hx = null; const v = us.reduce((b, u) => (!b || hyp(u.x - T[0], u.z - T[1]) < hyp(b.x - T[0], b.z - T[1]) ? u : b), null), b = breach(w, v, X.lord, { gate: 3 }); if (b && b.i >= 0 && w.moat[b.i] !== 2) P.hx = w.occ[b.i] ? { b: w.occ[b.i] } : w.wk[b.i] ? { w: [b.i % w.N, (b.i / w.N) | 0] } : null; } // außen ist auf, dahinter steht noch etwas: Alle hauen auf dasselbe Hindernis ein, statt dass jeder für sich um die Burg läuft und eine schwache Stelle sucht
  if (durchgang && offen && da.length) {
    // Schildträger/schwere Nahkämpfer geschlossen durch den Durchgang voran, dann ins Innere nachstoßen.
    const schwer = u => ({ swordsman: 0, spearman: 1, pikeman: 2, maceman: 3 }[u.u] ?? 4);
    const vor = da.slice().sort((x, y) => schwer(x) - schwer(y) || x.id - y.id);
    const draussen = vor.filter(u => hyp(u.x - p.sx, u.z - p.sz) > hyp(T[0] - p.sx, T[1] - p.sz) + 2);
    const drin = vor.filter(u => !draussen.includes(u));
    if (draussen.length) {
      ruf(w, L.von, draussen, 'amove', { x: T[0], z: T[1], form: 1 });
      ruf(w, L.von, draussen, 'amove', { x: X.ziel[0], z: X.ziel[1], q: 1 });
    }
    if (drin.length) ruf(w, L.von, drin, 'amove', { x: X.ziel[0], z: X.ziel[1] });
    return;
  }
  if (offen || !P.hx || !ruf(w, L.von, da, 'att', P.hx)) ruf(w, L.von, da, 'amove', { x: X.ziel[0], z: X.ziel[1] });
}
export const drinnen = (w, L, us) => { const p = w.pl[L.gegen]; return us.filter(u => (u.up && w.nav.deck[w.idx(u.x, u.z)] > NO_DECK) || hyp(u.x - p.sx, u.z - p.sz) < L.R - 3).length; };
export function sturmWeiter(w, L, inf, bow, eng, dt, weg) { // solange der Sturm läuft, einmal je Sekunde. Rückgabe: 'rueckhalt', wenn der Rückhalt eben nachrückt
  const P = L.P, X = rahmen(w, L), roll = eng.filter(rollt), auf = weg || offenAm(w, L), rohr = eng.some(e => UNITS[e.u].rng && e.cw?.length && e.ammo > 0), ra = !auf && P.ram && roll.length ? min(...roll.map(e => hyp(e.x - P.q[0], e.z - P.q[1]))) / 0.95 * 10 : 0; X.offen = auf; X.mittel = roll.length > 0 || (rohr && L.ziel.br >= 0);
  X.wave = !!L.wellen;
  // Only troops close to the last dry approach can replace a lost ram.
  if (X.wave && X.schwach && w.opt.difficulty !== 1 && P.ram && P.gl?.length && !auf && !X.mittel && X.andere.length === 1 && !eng.some(e => e.u === 'ram')) {
    const h = X.andere[0];
    if (h.st === 'nah' && !h.g && !h.werk) {
      const reserve = new Set(P.nk ? P.guard || [] : P.rk);
      const range = sicher(w, L.gegen) + 10;
      const near = u => !reserve.has(u.id) && !u.up && hyp(u.x - h.x, u.z - h.z) <= range;
      X.frontSize = inf.filter(near).length + bow.filter(near).length;
    }
  }
  // Koordinierter Breschen-Durchbruch unter Hauptmann-Automatik: sobald eine echte Bresche oder ein offenes Tor
  // begehbar ist, brechen Sturmhaufen, bisherige Leiter-Begleiter und Rückhalt gebündelt hindurch, statt weiter Leitern anzustellen.
  const playerAssault = !X.wave && L === w.flags.heer && L.st === 'sturm' && w.t > P.los;
  const durchgang = playerAssault ? brescheDurchgang(w, L) : null;
  let brecheNeu = false;
  if (durchgang) {
    for (const h of P.hf) {
      if (h.st !== 'aus' && h.st !== 'oben') {
        h.st = 'aus';
        h.nach = 0;
        const ladFrei = lebt(w, h.lad).filter(u => u.o?.k === 'move' || u.o?.k === 'ladder');
        if (ladFrei.length) ruf(w, L.von, ladFrei, 'stop');
        brecheNeu = true;
      }
    }
    const p = w.pl[L.gegen], d = hyp(durchgang[0] - p.sx, durchgang[1] - p.sz) || 1;
    P.q = durchgang.map(r1);
    P.a = round(atan2(durchgang[0] - p.sx, durchgang[1] - p.sz) * 1000) / 1000;
    if (brecheNeu || !P.brDeck) {
      P.brDeck = 1;
      P.fl = 0;
      const deck = bow.filter(u => !u.up);
      if (deck.length) {
        haltung(w, L.von, deck, 'defend');
        inRotten(w, L.von, deck, eng.filter(e => e.u === 'mantlet' && e.cw?.length), durchgang[0], durchgang[1], (durchgang[0] - p.sx) / d, (durchgang[1] - p.sz) / d);
      }
    }
  } else if (P.brDeck) {
    P.brDeck = 0;
  }
  // Start filling the ditch as the ram approaches.
  for (const h of P.hf) haufen(w, X, h, h.g > 0 || dt >= max(0, min(200, ra - 110)), true);
  if (P.guard?.length && !eng.some(e => UNITS[e.u].rng && e.cw?.length)) P.guard = [];
  const inH = new Set(P.hf.filter(h => h.st !== 'aus').flatMap(h => [...h.ids, ...h.bow]));
  const rk = new Set(P.nk ? P.guard || [] : P.rk), front = offenAm(w, L);
  const dran = roll.some(e => e.u === 'ram' && e.o && hyp(e.x - P.q[0], e.z - P.q[1]) < 14);
  const gl = (L.alle || durchgang) && auf && !dran ? null : geleit(w, L, eng, auf && !dran);
  const haupt = inf.filter(u => !inH.has(u.id) && !rk.has(u.id) && !gl?.has(u.id)), hb = bow.filter(u => !inH.has(u.id));
  if (playerAssault && L.ziel.tor && L.i % 2 === 0) {
    // Support the ram with a small party. A route into the keep takes priority.
    // Never draw a separate party from a marching or fully committed army.
    if (!auf && !P.nk && P.hf.every(haufenBereit) && roll.some(e => e.u === 'ram')) {
      const party = haupt.filter(u => !u.up && !UNITS[u.u].mount).slice(0, 4);
      ruf(w, L.von, party.filter(u => !u.o && !u.oq.length && !u.tg), 'att', { b: L.ziel.tor });
    } else if (weg) {
      ruf(w, L.von, haupt.filter(u => u.o?.k === 'bld' && u.o.id === L.ziel.tor && !u.oq.length && !u.tg), 'stop');
    }
  }
  let ruft = '';
  if (auf) for (const e of roll) if (e.u === 'ram' && (!e.o || e.o.k === 'bld' || e.o.k === 'wall') && hyp(e.x - P.q[0], e.z - P.q[1]) > 14 && hyp(e.x - P.wo[0], e.z - P.wo[1]) > 9) ruf(w, L.von, [e], 'move', { x: P.wo[0], z: P.wo[1] }); /* anderswo ist offen: Ist der Widder noch nicht am Tor, fährt er zurück, statt allein im Feld zu stehen */ if (L.i % 5 === 0 && !durchgang) auffuellen(w, L, X);
  if (dt >= max(0, min(160, ra - 130)) && !P.fl && !durchgang) { P.fl = 1; haltung(w, L.von, hb, 'defend'); inRotten(w, L.von, hb, [], P.q[0], P.q[1], sin(L.P.a ?? L.a), cos(L.P.a ?? L.a)); }
  // After the last ladder falls, a fully committed player assault can still break through on foot.
  const forceEntry = L.alle && !auf && !roll.length && !eng.some(e => UNITS[e.u].rng && e.cw?.length)
    && P.hf.every(h => h.st === 'aus') && !lebt(w, L.hilf).some(u => u.u === 'ladder');
  if (durchgang || L.i % 2 === 0) { if (weg || front || forceEntry || durchgang) hinein(w, L, X, haupt, weg || !!durchgang, durchgang, brecheNeu); else { const z = haupt.filter(u => u.o?.k === 'amove' && !u.up && !(u.tg && w.t - u.at < 30) && hyp(u.x - w.pl[L.gegen].sx, u.z - w.pl[L.gegen].sz) > L.R - 1); if (z.length) { haltung(w, L.von, z, 'defend'); ruf(w, L.von, z, 'move', { x: P.wo[0], z: P.wo[1], dir: (L.P.a ?? L.a) + PI }); } if (roll.length) { const x = P.q[0] + sin((L.P.a ?? L.a)) * 22, y = P.q[1] + cos((L.P.a ?? L.a)) * 22; ruf(w, L.von, haupt.filter(u => !u.o && !u.tg && hyp(u.x - x, u.z - y) > 5 + sqrt(haupt.length)), 'move', { x, z: y, dir: (L.P.a ?? L.a) + PI }); } } if (!weg && !front && !durchgang && !roll.length && dt > 30) { const h = P.hf.find(h => h.st !== 'aus'); if (h) { const s = haupt.filter(u => !u.o && hyp(u.x - h.sx, u.z - h.sz) > 12); if (s.length) marsch(w, L.von, L.gegen, s, h.sx, h.sz, { um: P.um, r: hyp(h.sx - w.pl[L.gegen].sx, h.sz - w.pl[L.gegen].sz) }); } } }
  if (!P.nk && !durchgang && L.i % 3 === 1) { const Q = P.wz || [], r = lebt(w, P.rk).filter(u => u.o?.k !== 'move' && !(u.tg && w.t - u.at < 30) && hyp(u.x - P.wr[0], u.z - P.wr[1]) > 10 && !Q.some(q => hyp(u.x - q[0], u.z - q[1]) < 6)); if (r.length) { haltung(w, L.von, r, 'defend'); marsch(w, L.von, L.gegen, r, P.wr[0], P.wr[1], { um: P.um }); } } // Rückhalt heißt Rückhalt: Wer einem Ausfall nachgelaufen ist, kommt zurück, statt mit in die Bresche zu rennen
  const nach = () => { const K = kundschaft(w, L.gegen); return dt > 500 && summe(inf) > summe(K.M.map(q => q.u)) * 1.1 + summe(K.S.map(q => q.u)) * 0.5; }; // der erste Anlauf ist verpufft, der Weg aber offen und drinnen stehen weniger als draußen
  if (!P.nk && P.rk.length && (durchgang || (dt > 330 && (weg || front) && L.i % 3 === 0 && (drinnen(w, L, inf) > 5 || nach())))) {
    // Keep a small guard by the engines even when the reserve joins the assault.
    const reserve = lebt(w, P.rk);
    const guns = eng.filter(e => UNITS[e.u].rng && e.cw?.length);
    // A battery can share protection instead of tying down most of the reserve.
    const perGun = playerAssault && guns.length > 1 ? 1 : 3;
    const guard = new Set();
    for (const e of guns) {
      const near = u => hyp(e.x - u.x, e.z - u.z);
      const cover = reserve.filter(u => near(u) < 10).sort((a, b) => near(a) - near(b));
      for (const u of cover.slice(0, perGun)) if (guard.size + 1 <= reserve.length * 2 / 3) guard.add(u.id);
    }
    P.nk = 1;
    P.guard = [...guard];
    ruft = 'rueckhalt';
    hinein(w, L, X, reserve.filter(u => !guard.has(u.id)), weg || !!durchgang, durchgang, !!durchgang);
  }
  if (!P.ein && drinnen(w, L, inf) > 3) { P.ein = 1; einbruch(w, L.gegen, inf); } if (L.i % 6 === 2) schuetzen(w, X, kundschaft(w, L.gegen, L.von), bow, weg); return ruft;
}
// Das Tor ist auf, dahinter steht noch ein Ring: Der Widder nimmt sich das nächste Hindernis auf dem Weg zum Burgherrn vor. Führt schon ein Weg hinein, hat er Feierabend
export function naechstesTor(w, L, eng) {
  const Z = L.ziel, t = Z.tor && w.bld(Z.tor), e = eng.find(e => e.u === 'ram' && e.cw?.length); if (!e || (t && !t.gate?.br) || (!t && Z.br >= 0 && w.wk[Z.br])) return; const X = rahmen(w, L), b = w.nav.reach(nodeOf(w, e), X.lord, L.von) ? null : breach(w, e, X.lord, { gate: 2, moat: 90 }); Z.tor = 0; Z.br = -1; if (!b || !(b.i >= 0) || w.moat[b.i] === 2) return; const q = w.occ[b.i] && w.bld(w.occ[b.i]); if (q?.gate) { Z.tor = q.id; L.P.q = [r1(q.cx), r1(q.cz)]; } else if (w.wk[b.i]) Z.br = b.i;
}
// Geht hier noch etwas? '' = ja, sonst der Grund für den Abzug: 'mittel' nichts mehr da, was die Burg öffnet, 'verlust' zu viele gefallen
// zaeh: 1 = ein Feldherr, der seine Leute noch braucht. Darunter hält er länger aus, so beim Hauptmann eines Spielers, der den Sturm selbst befohlen hat
export function aussicht(w, L, inf, bow, eng, dt, weg, rohr, zaeh = 1) {
  const P = L.P, k = L.kraft / L.v0, h = w.unit(w.pl[L.gegen].lordId), K = kundschaft(w, L.gegen, L.von), hier = summe([...inf, ...bow]), dort = summe(K.S.map(q => q.u)) + summe(K.M.map(q => q.u)), drin = drinnen(w, L, inf), raising = w.ladders.some(l => w.friend(l.pl, L.von) && l.up > 0), lad = raising || (P ? P.hf.some(h => h.st !== 'aus' && (h.werk || lebt(w, h.lad).length)) : false);
  if (k < 0.17 && !(weg && hier > dort * 1.2)) return 'verlust'; if (h && h.hp < h.mhp * 0.4 && drin > 3) return ''; if (!weg && !rohr && !lad && !eng.some(e => taugt(w, L, e)) && !offenAm(w, L) && dt > 60) return P?.hf.some(h => h.voll) ? 'besetzt' : 'mittel'; if (drin > 5 && hier > dort * 0.8) return ''; if ((weg || drin > 2) && hier > dort * 1.2) return ''; /* der Weg ist offen und drinnen stehen weniger als draußen: Dann zählen nicht mehr die Toten, sondern die Übrigen */
  const b = P && (P.bi ||= { t: w.t, h: hier, d: dort, h0: hier, d0: dort }); if (b && w.t - b.t >= 120) { b.h0 = b.h; b.d0 = b.d; b.h = r1(hier); b.d = r1(dort); b.t = w.t; } if (b && drin > 2 && k > 0.25 && (b.d0 - dort) > (b.h0 - hier) * 0.9) return ''; // drinnen fallen gerade mehr als draußen: jetzt nicht umkehren
  if (P && k > 0.22 * zaeh && (raising || P.hf.some(h => h.st === 'lauf' && lebt(w, h.lad).some(u => hyp(u.x - h.x, u.z - h.z) < 10)))) return ''; // die Leitern sind fast dran: Wer jetzt umkehrt, hat umsonst geblutet
  return k < 0.36 * zaeh || (k < 0.52 * zaeh && hier < dort * 1.1) ? 'verlust' : '';
}

// ---------- Worte ----------
export function ortsname(w, pl, x, z) { const V = w.pl[pl], dx = x - V.sx, dz = z - V.sz, bei = (f, d) => w.blds.some(q => q.pl === pl && f(q) && hyp(q.cx - x, q.cz - z) < d); return (abs(dx) > abs(dz) ? (dx > 0 ? 'Ostmauer' : 'Westmauer') : dz > 0 ? 'Südmauer' : 'Nordmauer') + (bei(q => q.gate, 8) ? ' neben dem Tor' : bei(q => BLD[q.t].tower, 5) ? ' am Turm' : ''); }
const ZAHL = ['niemand', 'ein Mann', 'zwei Mann', 'drei Mann', 'vier Mann', 'fünf Mann', 'sechs Mann']; export const kopfzahl = n => ZAHL[n] || `${n} Mann`;
export const wache = (K, x, z) => K.S.filter(q => q.up && hyp(q.x - x, q.z - z) < 9).length + K.M.filter(q => q.up && hyp(q.x - x, q.z - z) < 9).length;

// Wo sie hereinkamen, merkt sich der Angegriffene (p.fall, JSON). Fällt die Burg, steht es auf der Urkunde: Wer verliert, soll wissen, warum
const routes = { ladder: 'über die Leitern an der', belfry: 'über das Ebenhoch an der', gate: 'durch das aufgebrochene Tor in der', breach: 'durch die Bresche in der' };
export function einbruch(w, defender, units) {
  const p = w.pl[defender];
  if (!p) return;
  let first = null;
  for (const u of units) {
    const e = u.entry;
    if (!e || !w.foe(u.pl, defender) || (first && e.t >= first.t)) continue;
    const x = e.i % w.N + 0.5, z = Math.floor(e.i / w.N) + 0.5;
    if (e.owner !== undefined && !w.friend(e.owner, defender)) continue;
    if (e.kind === 'breach' || e.kind === 'gate') {
      const radius = hyp(x - p.sx, z - p.sz);
      // Rubble has no owner. Only count local breaches and troops that moved inside.
      if (e.kind === 'breach' && radius >= 26) continue;
      if (w.idx(u.x, u.z) === e.i || hyp(u.x - p.sx, u.z - p.sz) >= radius) continue;
    }
    first = { ...e, x, z };
  }
  if (!first) return;
  const { kind, x, z } = first;
  const wall = ortsname(w, defender, x, z);
  const place = kind === 'gate' ? wall.replace(/ neben dem Tor$/, '') : wall;
  let txt = `Sie kamen ${routes[kind]} ${place}.`;
  if (kind === 'ladder') {
    const count = wache(kundschaft(w, defender), x, z);
    if (count < 7) txt += ` Dort ${count < 2 ? 'stand' : 'standen'} ${count ? 'nur ' + kopfzahl(count) : 'niemand'}.`;
  }
  p.fall = { t: w.t, txt };
}
export const fallgrund = (w, team) => { const p = w.pl.find(p => !p.ai && !p.alive && p.fall && p.team !== team); return p ? { why: `Dein Burgherr ist gefallen. ${p.fall.txt}` } : null; };

// ---------- Burgherr hinter der Mauer ----------
// Wo drückt der Feind? Sechzehn Richtungen, je Richtung Schwerpunkt und Gewicht: Leitern und Gerät zählen mehr als Köpfe, wer weit draußen steht, weniger
export function brennpunkte(w, pl, feinde, geraet, r) {
  const p = w.pl[pl], B = Array.from({ length: 16 }, () => ({ x: 0, z: 0, g: 0 })), her = (x, z, g) => { const e = hyp(x - p.sx, z - p.sz), k = g * (e < r + 24 ? 1 : max(0, 1 - (e - r - 24) / 22)); if (k <= 0) return; const b = B[((atan2(x - p.sx, z - p.sz) + PI) / PI * 8 | 0) % 16]; b.x += x * k; b.z += z * k; b.g += k; };
  for (const u of feinde) if (u.o?.k !== 'flee') her(u.x, u.z, u.u === 'ladder' ? 4 : UNITS[u.u].rng ? 0.5 : HILF.has(u.u) ? 0 : 1); for (const e of geraet) if (e.cw?.length || e.dock) her(e.x, e.z, e.u === 'belfry' ? 10 : e.u === 'ram' ? 6 : 0); for (const l of w.ladders) if (w.foe(l.pl, pl)) her(l.tx + 0.5, l.tz + 0.5, 12); for (const q of w.wund) if (q.pl === pl && q.k === 'bresche') her(q.x, q.z, 8);
  return B.filter(b => b.g > 2).map(b => ({ x: b.x / b.g, z: b.z / b.g, g: b.g })).sort((a, b) => b.g - a.g);
}
// Wo kommen sie herein, und wie schwer wiegt jede Stelle? Alle offenen Breschen und Tore, stehende Leitern, Leiterträger kurz vor der Mauer, dazu jeder Haufen, der schon drinnen ist.
// feinde: wer in Sicht ist, drin: wer davon im Ring oder auf der eigenen Mauer steht. Rückgabe [{ k, x, z, g }], schwerste zuerst. k: 'bresche' | 'tor' | 'leiter' | 'innen'
export function stellen(w, pl, feinde, drin) {
  const A = SCHLACHT.ENGE.ABWEHR, p = w.pl[pl], l = w.unit(p.lordId), P = [], dazu = (k, x, z, r = A.zusammen) => { if (!P.some(q => hyp(q.x - x, q.z - z) < r)) P.push({ k, x, z, g: 0 }); };
  const H = []; for (const u of drin) { const h = H.find(h => hyp(h.x / h.n - u.x, h.z / h.n - u.z) < A.haufen); if (h) { h.x += u.x; h.z += u.z; h.n++; h.o += u.up ? 1 : 0; } else H.push({ x: u.x, z: u.z, n: 1, o: u.up ? 1 : 0 }); }
  for (const h of H) dazu(h.o * 2 > h.n ? 'leiter' : 'innen', h.x / h.n, h.z / h.n, 0);
  for (const q of w.wund) if (q.pl === pl && q.k === 'bresche' && lueckenlinie(w, pl, q.x, q.z).length) dazu('bresche', q.x, q.z);
  for (const b of w.blds) if (b.pl === pl && b.gate?.br && !b.gone) dazu('tor', b.cx, b.cz);
  for (const q of w.ladders) if (w.foe(q.pl, pl) && (w.wown[q.tz * w.N + q.tx] === pl || w.bld(w.occ[q.tz * w.N + q.tx])?.pl === pl)) dazu('leiter', q.tx + 0.5, q.tz + 0.5);
  for (const u of feinde) if (u.u === 'ladder' && u.o?.k === 'ladder' && u.o.i >= 0) { const x = u.o.i % w.N + 0.5, z = ((u.o.i / w.N) | 0) + 0.5; if (w.wown[u.o.i] === pl && hyp(u.x - x, u.z - z) < A.traeger) dazu('leiter', x, z); }
  for (const u of feinde) { if (u.o?.k === 'flee' || HILF.has(u.u) || UNITS[u.u].engine) continue; let b = null, bd = A.sicht; for (const q of P) { const e = hyp(q.x - u.x, q.z - u.z); if (e < bd) { bd = e; b = q; } } if (b) b.g += kampf(u) * (1 - bd / A.sicht); }
  if (l) for (const q of P) if (q.k === 'innen' && hyp(q.x - l.x, q.z - l.z) < A.nahHerr) q.g *= A.herr;
  return P.sort((a, b) => b.g - a.g || a.x - b.x || a.z - b.z);
}
// Reserve auf die Stellen verteilen. L = freie Nahkämpfer, fest = Leute, die gerade fechten (zählen dort mit, wo sie stehen), M = { Mann: 'x/z' } vom letzten Mal, wird fortgeschrieben. Rückgabe [[Stelle, [Leute…]]…], dazu null als Stelle für den Rückhalt
export function aufteilen(P, L, fest, M) {
  const A = SCHLACHT.ENGE.ABWEHR, key = q => round(q.x) + '/' + round(q.z), n = L.length + fest.length, innen = P.some(q => q.k === 'innen'), rest = !innen && n > A.abRest ? round(n * A.rest) : 0, G = P.reduce((s, q) => s + q.g, 0) || 1;
  const Q = P.map(q => ({ q, k: key(q), soll: max(A.mann, round((n - rest) * q.g / G)), us: [] })); let zuviel = Q.reduce((s, q) => s + q.soll, 0) - (n - rest); for (const q of Q) while (zuviel > 0 && q.soll > A.mann) { q.soll--; zuviel--; } while (zuviel > 0 && Q.length > 1) { const k = Q.findLastIndex(q => q.q.k !== 'innen'); zuviel -= Q.splice(k, 1)[0].soll; } /* zu wenige für alle: die leichtesten Stellen fallen weg, Eingedrungene zuletzt, dort hilft nur noch der Rückhalt */ if (innen && zuviel < 0) Q[0].soll -= zuviel; /* sind sie schon drinnen, geht auch der letzte Übrige mit */
  for (const u of fest) { let b = null, bd = A.haufen; for (const q of Q) { const e = hyp(q.q.x - u.x, q.q.z - u.z); if (e < bd) { bd = e; b = q; } } if (b) b.soll--; }
  const E = []; for (const u of L) for (const q of Q) E.push([hyp(q.q.x - u.x, q.q.z - u.z) - (M[u.id] === q.k ? A.treue : 0), u, q]); E.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id); const weg = new Set();
  for (const [, u, q] of E) if (!weg.has(u.id) && q.us.length < q.soll) { weg.add(u.id); q.us.push(u); } for (const id in M) delete M[id]; for (const q of Q) for (const u of q.us) M[u.id] = q.k;
  return [...Q.map(q => [q.q, q.us]), [null, L.filter(u => !weg.has(u.id))]];
}
// Wo steht der Burgherr bei Gefahr? Hinter dem Bergfried, dem Feind abgewandt – auch dann, wenn der Mauerring noch eine Baulücke hat (z. B. Gerwig)!
// feinde: Schützen darunter zählen mit ihrer Reichweite, drin: Karte des Burghofs, geschlossen: true wenn Mauerring geschlossen
export function zuflucht(w, pl, B, feinde = [], drin = null, geschlossen = true) {
  const p = w.pl[pl], k = w.bld(p.keep), l = w.unit(p.lordId), g = B.reduce((s, b) => s + b.g, 0); if (!k || !l || l.up || !(g > 0)) return null;
  const a = atan2(k.cx - B.reduce((s, b) => s + b.x * b.g, 0) / g, k.cz - B.reduce((s, b) => s + b.z * b.g, 0) / g), h = max(k.w, k.d) / 2 + 2, from = nodeOf(w, l), K = B.map(b => [b.x, b.z]), S = feinde.filter(fern).map(u => ({ x: u.x, z: u.z, r: rangeOf(w, u, UNITS[u.u]) + 1 }));
  for (const nurInnen of geschlossen ? [true, false] : [false]) {
    let b = null, bf = 1e9;
    for (const da of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.8, -1.8, 2.25, -2.25, PI]) for (const e of [h, h + 1.5, h + 3]) {
      const x = k.cx + sin(a + da) * e, z = k.cz + cos(a + da) * e, n = w.nav.nearest(x, z, pl, from, 2);
      if (!(n >= 0 && n < w.nav.S && (!nurInnen || w.nav.inner(n) || drin?.[n]) && K.every(q => hyp(q[0] - x, q[1] - z) > 10))) continue;
      const pt = [n % w.N + 0.5, ((n / w.N) | 0) + 0.5], f = S.reduce((s, q) => s + (hyp(q.x - pt[0], q.z - pt[1]) < q.r ? 1 : 0), 0);
      if (!f) return pt;
      if (f < bf) { bf = f; b = pt; }
    }
    if (b) return b; // der erste Platz, den kein Schütze erreicht, sonst der, den die wenigsten erreichen
  }
  return null;
}
// Schützen vom ruhigen Wehrgang an den bedrohten holen. L = Leute, die umziehen dürfen, Q = Plätze oben [[x, z]…], Rückgabe: [[Platz, [Leute…]]…]. Auf jeder Seite, die gerade nichts sieht, bleibt eine Wache, aber höchstens jeder achte Mann
export function verlegen(w, pl, L, Q, B) {
  if (!B.length || !Q.length) return []; const p = w.pl[pl], sieht = (x, z) => B.reduce((s, b) => s + b.g * max(0, 1 - hyp(b.x - x, b.z - z) / 34), 0), P = Q.map(q => ({ q, n: 0, g: sieht(q[0], q[1]) })).filter(q => q.g > 0.5); if (!P.length) return [];
  let oben = 0, wach = 0; for (const u of w.units) if (u.pl === pl && u.mil && u.up && fern(u)) { oben++; let b = null, bd = 9; for (const q of P) { const e = hyp(q.q[0] - u.x, q.q[1] - u.z); if (e < bd) { bd = e; b = q; } } if (b) b.n++; }
  const seite = [0, 0, 0, 0], out = new Map(), frei = L.map(u => [u, sieht(u.x, u.z)]).sort((a, b) => a[1] - b[1] || a[0].id - b[0].id), summeG = P.reduce((s, q) => s + q.g, 0), n = L.length + P.reduce((s, q) => s + q.n, 0);
  for (const [u, g] of frei) { if (u.up && B.some(b => b.g > 3 && hyp(b.x - u.x, b.z - u.z) < 19 + sqrt(b.g)) && g > summeG / P.length * 0.5) continue; const dx = u.x - p.sx, dz = u.z - p.sz, k = abs(dx) > abs(dz) ? (dx > 0 ? 0 : 1) : dz > 0 ? 2 : 3; if (u.up && !seite[k] && wach < oben >> 3) { seite[k] = 1; wach++; continue; } let b = null, bs = 0; for (const q of P) { const s = (min(9, n * q.g / summeG) - q.n) - hyp(q.q[0] - u.x, q.q[1] - u.z) * 0.03; if (s > bs) { bs = s; b = q; } } if (!b) continue; b.n++; (out.get(b) || out.set(b, []).get(b)).push(u); }
  return [...out].map(([q, us]) => [q.q, us]);
}
// Lohnt ein Ausfall? Wer dem Trupp in den Arm fallen kann, bis das Gerät liegt, zählt voll, wer weiter weg steht, weniger. Rückgabe: { e, alle } oder null
const NUTZEN = { trebuchet: 3, catapult: 2, firebolt: 1.8, belfry: 2.6, ram: 1.8, firecart: 1 };
export function ausfallziel(w, pl, geraet, mel, kuehn = 0.5, draussen = null) { // draussen: das ganze Heer in Sicht. Mit allen Nahkämpfern hinaus geht nur, wer ihm doppelt überlegen ist
  const tore = w.blds.filter(b => b.pl === pl && b.gate && b.prog >= 1 && !b.gate.br && !(b.gate.rg > 0)); if (!tore.length || mel.length < 3) return null; const T = mel.map(kampf).sort((a, b) => b - a), trupp = T.slice(0, 8).reduce((a, b) => a + b, 0) * 0.85, ganz = T.reduce((a, b) => a + b, 0), alle = draussen ? summe(draussen) : 1e9; let r = null, bs = 0;
  for (const e of geraet) {
    if (e.dock || e.hp <= 0 || !NUTZEN[e.u] || !e.cw?.length) continue; let weg = 99, t = null; for (const g of tore) { const d = hyp(g.cx - e.x, g.cz - e.z); if (d < weg) { weg = d; t = g; } } if (weg > 44) continue; let deck = 0; const dx = e.x - t.cx, dz = e.z - t.cz, l2 = dx * dx + dz * dz || 1; for (const u of w.near((e.x + t.cx) / 2, (e.z + t.cz) / 2, weg / 2 + 26)) if (u.mil && w.foe(u.pl, pl) && !u.crew && !u.under && u.o?.k !== 'flee') { const k = max(0, min(1, ((u.x - t.cx) * dx + (u.z - t.cz) * dz) / l2)), q = hyp(u.x - t.cx - dx * k, u.z - t.cz - dz * k); deck += kampf(u) * (q < 9 ? 1 : max(0, 1 - (q - 9) / (14 + weg * 0.4))); } // gezählt wird, wer am Weg vom Tor zum Gerät steht. Je weiter hinaus, desto mehr Leute kommen dazwischen
    const klein = deck < trupp * (0.32 + kuehn * 0.22), gross = !klein && weg < 26 && alle * 2.1 < ganz; /* alle miteinander nur so weit, wie die eigenen Bögen noch reichen */ if (!klein && !gross) continue; const s = NUTZEN[e.u] * (1 - deck / (klein ? trupp : ganz)) - weg * 0.02; if (s > bs) { bs = s; r = { e, alle: gross ? 1 : 0 }; }
  } return r;
}
