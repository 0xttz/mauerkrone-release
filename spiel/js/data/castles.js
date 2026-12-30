// Burgplaene der zehn Burgherren, je drei: a klein, b mittel, c gross. Koordinaten relativ zur Mittelkachel der Hauptburg (sie deckt -4..4), +z = Front.
// Plan steps: ['wall', type, points, phase] | ['moat', points, phase] | ['b', type, x, z, rotation, phase, { f: shape }?] (upper left tile) |
//   ['guard', Truppe, Zahl, [x, z], Phase] | ['zone', 'town'|'yard'|'court', [x0, z0, x1, z1]]
// Irregular plans use arbitrary slopes and explicit tower silhouettes (docs/BURGEN.md, section 5).
// Regeln: Mauern laufen unter Toren und Tuermen durch (faellt ein Turm weg, bleibt der Ring zu). Phase 1 ist ein geschlossener Ring mit Tor nur aus
// Teilen ohne Rang. Die Quadrate |x|,|z| 7..11 neben der Hauptburg gehoeren dem Startlager; |x| oder |z| = 6 bleibt in jeder Drehung frei.
// Uebersetzt wird das alles von js/sim/castleplan.js.
import { BLD, WALLS } from './buildings.js';
import { marienburg, toreMarienburg } from './preussen/burg.js';

// ---------- Handwerkszeug ----------
const dims = (t, r) => { const s = BLD[t].onTower || t === 'oil' ? [1, 1] : BLD[t].s; return r & 1 ? [s[1], s[0]] : s; };
const W = (k, ph, pts) => ['wall', k, pts, ph], M = (ph, pts) => ['moat', pts, ph], B = (t, x, z, rot, ph, f) => (f ? ['b', t, x, z, rot, ph, { f }] : ['b', t, x, z, rot, ph]), G = (u, n, x, z, ph) => ['guard', u, n, [x, z], ph], Z = (id, ...q) => ['zone', id, q];
const ring = pts => [...pts, pts[0]], box = (x0, z0, x1, z1) => ring([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
const oct = (x0, z0, x1, z1, c) => ring([[x0 + c, z0], [x1 - c, z0], [x1, z0 + c], [x1, z1 - c], [x1 - c, z1], [x0 + c, z1], [x0, z1 - c], [x0, z0 + c]]);
// Vieleck um d Kacheln nach aussen schieben (Kanten waagerecht, senkrecht oder 45 Grad)
function grow(P, d) {
  const p = P.slice(0, -1), n = p.length, A = p.reduce((s, a, i) => { const b = p[(i + 1) % n]; return s + a[0] * b[1] - b[0] * a[1]; }, 0), E = p.map((a, i) => { const b = p[(i + 1) % n], dx = Math.sign(b[0] - a[0]), dz = Math.sign(b[1] - a[1]), nx = A > 0 ? dz : -dz, nz = A > 0 ? -dx : dx; return [nx, nz, nx * a[0] + nz * a[1] + (nx && nz ? Math.round(d * 1.414) : d)]; });
  return ring(E.map((e, i) => { const f = E[(i + n - 1) % n], q = f[0] * e[1] - e[0] * f[1]; return [Math.round((f[2] * e[1] - e[2] * f[1]) / q), Math.round((f[0] * e[2] - e[0] * f[2]) / q)]; }));
}
// Tor, Bruecke, Treppe in der Mauerlinie L; o = Seite nach draussen, c = Mitte entlang der Mauer
const SIDE = { s: 0, e: 1, n: 2, w: 3 };
const gate = (t, o, L, c, ph, f) => { const r = SIDE[o], [w, d] = dims(t, r), k = t === 'gateWood' ? 0 : 1; return B(t, o === 'e' ? L + k - w + 1 : o === 'w' ? L - k : c - (w >> 1), o === 's' ? L + k - d + 1 : o === 'n' ? L - k : c - (d >> 1), r, ph, f); };
const bridge = (o, L, c, ph) => B('bridge', o === 'e' ? L + 2 : o === 'w' ? L - 5 : c - 1, o === 's' ? L + 2 : o === 'n' ? L - 5 : c - 1, SIDE[o], ph);
const stair = (o, L, c, ph) => o === 's' ? B('stairs', c, L - 2, 2, ph) : o === 'n' ? B('stairs', c, L + 1, 0, ph) : o === 'e' ? B('stairs', L - 2, c, 3, ph) : B('stairs', L + 1, c, 1, ph);
// Turm auf einem Eckpunkt der Mauer, halbe Kachel nach aussen; Tuer zur Hauptburg
const post = (t, x, z, ph, rot, f) => { const [w, d] = BLD[t].s, lo = (v, n) => v - (n >> 1) + (n & 1 ? 0 : v > 0 ? 1 : 0); return B(t, lo(x, w), lo(z, d), rot ?? (Math.abs(x) > Math.abs(z) ? (x > 0 ? 3 : 1) : z > 0 ? 2 : 0), ph, f); };
const pits = (ph, ...p) => p.map(([x, z]) => B('pit', x, z, 0, ph)), poles = (ph, ...p) => p.map(([x, z]) => B('bannerpole', x, z, 0, ph)), fire = (ph, ...p) => p.map(([x, z]) => B('brazier', x, z, 0, ph)), oil = (ph, ...p) => p.map(([x, z]) => B('oil', x, z, 0, ph));
// spiegeln: mx links/rechts, mz vorn/hinten; LR/FB/Q4 liefern Original samt Spiegelbildern
const flat = L => L.flatMap(s => Array.isArray(s[0]) ? s : [s]), mp = (s, f) => s[0] === 'wall' ? [s[0], s[1], s[2].map(f), s[3]] : s[0] === 'moat' ? [s[0], s[1].map(f), s[2]] : [s[0], s[1], s[2], f(s[3]), s[4]];
const mx = s => s[0] === 'b' ? B(s[1], 1 - s[2] - dims(s[1], s[4])[0], s[3], s[4] & 1 ? s[4] ^ 2 : s[4], s[5], s[6]?.f) : s[0] === 'zone' ? Z(s[1], -s[2][2], s[2][1], -s[2][0], s[2][3]) : mp(s, ([x, z]) => [-x, z]);
const mz = s => s[0] === 'b' ? B(s[1], s[2], 1 - s[3] - dims(s[1], s[4])[1], s[4] & 1 ? s[4] : s[4] ^ 2, s[5], s[6]?.f) : s[0] === 'zone' ? Z(s[1], s[2][0], -s[2][3], s[2][2], -s[2][1]) : mp(s, ([x, z]) => [x, -z]);
const LR = (...L) => flat(L).flatMap(s => [s, mx(s)]), FB = (...L) => flat(L).flatMap(s => [s, mz(s)]), Q4 = (...L) => FB(LR(...L)), PT = (...L) => flat(L).flatMap(s => [s, mx(mz(s))]); // PT: punktsymmetrisch

export const CASTLES = {};
// Plan eintragen. r: Reichweite in Kacheln, stone/wood: Richtwerte fuer den vollen Ausbau
function plan(id, n, d, ...L) {
  const steps = flat(L), cost = { stone: 0, wood: 0 }; let r = 0; const pay = (c, k = 1) => { for (const g of ['stone', 'wood']) cost[g] += (c[g] || 0) * k; }, see = (x, z) => { r = Math.max(r, Math.abs(x), Math.abs(z)); };
  for (const s of steps) { if (s[0] === 'wall' || s[0] === 'moat') { const p = s[0] === 'wall' ? s[2] : s[1]; let len = 1; p.forEach(([x, z], i) => { see(x, z); if (i) len += Math.abs(x - p[i - 1][0]) + Math.abs(z - p[i - 1][1]); }); pay(WALLS[s[0] === 'wall' ? s[1] : 'moat'].cost, len); } else if (s[0] === 'b') { const [w, h] = dims(s[1], s[4]); see(s[2], s[3]); see(s[2] + w - 1, s[3] + h - 1); pay(BLD[s[1]].cost); } }
  CASTLES[id] = { lord: id.slice(0, -2), size: 'abc'.indexOf(id.slice(-1)), n, d, r, stone: Math.round(cost.stone), wood: Math.round(cost.wood), steps };
}

// Overlap three offsets to keep a two-tile moat along sloping walls.
const moatBands = (ph, P) => [M(ph, P), M(ph, P.map(([x, z]) => [x, z + Math.sign(z)])), M(ph, P.map(([x, z]) => [x + Math.sign(x), z]))];
const irregular = (id, ...L) => { plan(id, ...L); CASTLES[id].irregular = 1; };

// ---------- Meinloh von Lautenbruck: vorne Pracht, hinten Pfahl ----------
{ const R = ring([[-12, -10], [-12, -3], [-12, 6], [-13, 13], [-10, 15], [7, 15], [15, 10], [15, 2], [13, -10], [11, -17], [1, -18], [-7, -16]]);
  irregular('meinloh-a', 'Der schiefe Ring', 'Von vorn eine Burg, von hinten ein Weidezaun. Herr Meinloh empfiehlt die Vorderseite.',
    W('palisade', 1, R), gate('gate1', 's', 15, -2, 1), poles(1, [-5, 18], [1, 18]), G('archer', 3, -2, 15, 1),
    W('wall', 2, [[-13, 13], [-10, 15], [7, 15], [15, 10]]), post('turret', -8, 15, 2), post('turret', 4, 15, 2), stair('s', 15, -5, 2), stair('s', 15, 1, 2), G('archer', 6, 1, 15, 2),
    post('turret', -13, 13, 3), post('turret', 15, 10, 3), post('lookout', -12, -10, 3), post('lookout', 11, -17, 3), G('archer', 2, 11, -17, 3),
    oil(4, [-2, 16]), poles(4, [-11, 18], [-8, 18], [4, 18], [7, 18]), pits(4, [-4, 21], [-2, 21], [0, 21], [-3, 23], [-1, 23]),
    W('wallLow', 5, [[-13, 13], [-12, 6], [-12, -3], [-12, -10]]), W('wallLow', 5, [[15, 10], [15, 2], [13, -10]]), fire(5, [-6, 15], [2, 15]), G('spearman', 6, -2, 11, 5),
    Z('town', -13, -10, -6, 12), Z('town', 6, -10, 14, 8), Z('town', -8, -16, 9, -6), Z('town', -12, 6, 10, 12)); }
{ const R = ring([[-17, -12], [-14, -15], [14, -15], [17, -12], [17, 13], [-17, 13]]);
  plan('meinloh-b', 'Vorne hui', 'Zwei Türme, ein Turnierhof und sechs Fahnen. Über die Rückseite möchte der Hausherr nicht sprechen.',
    W('palisade', 1, R), gate('gate1', 's', 13, 0, 1), G('archer', 4, 0, 13, 1),
    W('wall', 2, [[-17, 13], [17, 13]]), LR(post('turret', 6, 13, 2), stair('s', 13, 10, 2), G('archer', 4, 3, 13, 2)),
    LR(post('towerSq', 17, 13, 3), W('wallLow', 3, [[17, 13], [17, -12]]), stair('e', 17, -2, 3)),
    W('wallLow', 4, [[-15, 13], [-15, 24], [15, 24], [15, 13]]), gate('gate1', 's', 24, 0, 4), LR(post('turret', 15, 24, 4), post('turret', 7, 24, 4), poles(4, [3, 16], [3, 19], [3, 22]), stair('s', 24, 11, 4)), G('spearman', 8, 0, 18, 4),
    oil(5, [0, 14], [0, 25]), B('ballista', 17, 13, 0, 5), LR(post('lookout', 14, -15, 5), pits(5, [2, 29], [5, 29], [3, 31])), pits(5, [0, 30]), LR(fire(5, [4, 24]), poles(5, [5, 27], [9, 27])), G('knight', 3, 0, 10, 5),
    Z('town', -13, -14, 13, -6), LR(Z('town', 6, -11, 16, 11)), Z('court', -13, 15, 13, 22)); }
{ const F = [[22, 9], [17, 18], [9, 23], [0, 25], [-12, 25], [-20, 19], [-25, 11]], R = ring([[-7, -18], [2, -18], [8, -16], [13, -8], [19, 0], ...F, [-20, 3], [-15, -3], [-15, -11], [-12, -15]]);
  irregular('meinloh-c', 'Die große Bühne', 'Hinten schmal, vorne breit, wie es sich für ein Schauspiel gehört. Der Bühneneingang liegt auf der Rückseite.',
    W('palisade', 1, R), gate('gate1', 'n', -18, -3, 1, 'tor'), G('archer', 4, -3, -18, 1),
    W('wall', 2, F), post('towerSq', 22, 9, 2, 3, 'eck'), stair('s', 25, -1, 2), G('archer', 4, 4, 24, 2), G('archer', 4, -15, 23, 2),
    gate('gate2', 's', 25, -6, 3), post('towerRd', -20, 19, 3, 2, 'berg'), post('turret', 9, 23, 3, 2, 'nadel'), W('wallLow', 3, [[22, 9], [19, 0], [13, -8]]), W('wallLow', 3, [[-25, 11], [-20, 3], [-15, -3]]), G('archer', 3, 14, 20, 3), G('archer', 3, -22, 15, 3), oil(3, [-6, 26]),
    moatBands(4, [[-30, 8], [-30, 15], [-16, 29], [12, 29], [28, 13], [28, 8]]), bridge('s', 25, -6, 4), poles(4, [-10, 20], [-10, 17], [-10, 14], [-10, 11], [-2, 20], [-2, 17], [-2, 14], [-2, 11]), post('towerSq', -25, 11, 4, 1, 'eck'), B('ballista', 22, 9, 0, 4), B('ballista', -25, 11, 0, 4), gate('gateWood', 'w', -15, -7, 4), W('palisade', 4, [[-20, 3], [-27, 0], [-30, -8], [-25, -15], [-16, -19], [-7, -18]]), poles(4, [-10, 33], [-13, 33], [-16, 32], [-3, 33], [0, 33], [3, 32]),
    W('wall', 5, [[22, 9], [19, 0], [13, -8]]), W('wall', 5, [[-25, 11], [-20, 3], [-15, -3]]), fire(5, [-12, 25]), G('knight', 4, -6, 14, 5),
    Z('court', -13, 9, 1, 20), Z('town', 4, 7, 15, 19), Z('town', -21, 7, -14, 18), Z('town', 6, -8, 11, 18), Z('town', -13, -7, -6, 8), Z('town', -10, -15, 6, -6), Z('yard', -27, -12, -17, -4)); }

// ---------- Hartnid und Hadmar von Zwieselburg: alles zweimal, nichts gemeinsam ----------
{ const R = ring([[-17, -13], [1, -13], [1, -17], [17, -17], [17, 13], [-1, 13], [-1, 17], [-17, 17]]);
  plan('zwiesel-a', 'Geteilter Hof', 'Zwei Höfe, zwei Tore, ein Zaun dazwischen. Die Hauptburg gehört beiden, der Schlüssel dem, der früher aufsteht.',
    W('palisade', 1, R), gate('gate1', 's', 17, -9, 1), G('archer', 3, -9, 17, 1),
    gate('gate1', 'n', -17, 9, 2), PT(W('palisade', 2, [[6, 12], [6, 4], [5, 4]]), gate('gateWood', 'e', 6, 8, 2), post('lookout', 17, 13, 2)), G('archer', 3, 9, -17, 2),
    PT(W('wall', 3, [[-17, 17], [-1, 17], [-1, 13], [17, 13]]), post('towerSq', -17, 17, 3), stair('s', 17, -5, 3), stair('s', 13, 9, 3), G('archer', 4, -13, 17, 3)),
    PT(W('wallLow', 4, [[-17, 17], [-17, -13]]), post('turret', -1, 17, 4), oil(4, [-9, 18]), stair('w', -17, 2, 4), pits(4, [-10, 21], [-8, 21], [-9, 23])),
    PT(B('ballista', -17, 17, 0, 5), fire(5, [-6, 17]), pits(5, [-11, 23], [-7, 23]), G('militia', 6, -12, 13, 5)),
    PT(Z('town', -16, -11, -7, 15), Z('town', -5, 6, 5, 11))); }
{ const A = ring([[-15, -15], [13, -15], [13, 13], [-15, 13]]);
  plan('zwiesel-b', 'Zwei Türme, keine Einigung', 'Hartnid baute einen Turm. Hadmar baute denselben, nur eine Handbreit höher. Seitdem wird gemessen.',
    W('palisade', 1, A), gate('gate1', 's', 13, -7, 1), G('archer', 3, -7, 13, 1),
    W('wall', 2, [[-15, 13], [13, 13], [13, -15]]), post('towerSq', -15, 13, 2), stair('s', 13, -11, 2), post('turret', 13, 13, 2), G('archer', 5, -12, 13, 2),
    W('wall', 3, [[4, 13], [4, 25], [25, 25], [25, 3], [13, 3]]), gate('gate1', 's', 25, 14, 3), gate('gate1', 'e', 13, 8, 3), post('towerSq', 25, 25, 3), stair('s', 25, 18, 3), stair('s', 25, 10, 3), G('archer', 5, 21, 25, 3),
    W('wallLow', 4, [[-15, 13], [-15, -15], [13, -15]]), post('turret', 4, 25, 4), post('turret', 25, 3, 4), post('turret', -15, -15, 4), post('turret', 13, -15, 4), stair('w', -15, 0, 4), stair('n', -15, 0, 4), oil(4, [-7, 14], [14, 26]),
    B('ballista', -15, 13, 0, 5), B('ballista', 25, 25, 0, 5), pits(5, [-9, 17], [-7, 18], [-5, 17], [12, 29], [14, 30], [16, 29]), fire(5, [-4, 13], [11, 25]), G('militia', 6, -8, 10, 5), G('militia', 6, 14, 21, 5),
    Z('town', -14, -14, -6, 11), Z('town', -5, -14, 12, -6), Z('town', 6, -5, 12, 7), Z('town', 15, 5, 23, 23), Z('town', 6, 15, 14, 22)); }
{ const L = ring([[-13, 20], [-4, 22], [9, 22], [15, 17], [14, 8], [17, -1], [14, -11], [6, -17], [-5, -17], [-11, -12], [-13, -4]]), N = [[-13, -4], [-21, -8], [-29, -4], [-30, 3], [-30, 13], [-22, 18], [-13, 18]];
  irregular('zwiesel-c', 'Die Ganerbenburg', 'Zwei Burgen, die so tun, als wären sie eine. Am großen Tor hängen zwei Schlösser und zwei Meinungen.',
    W('palisade', 1, L), gate('gate1', 'n', -17, 4, 1), G('archer', 3, 4, -17, 1),
    W('wallLow', 2, N), gate('gate1', 'w', -13, 7, 2), gate('gate1', 's', 18, -18, 2), G('archer', 3, -28, 14, 2), G('archer', 3, -24, 16, 2),
    W('wall', 3, L), gate('gate2', 's', 22, 4, 3), post('towerRd', 15, 17, 3, 3, 'berg'), stair('s', 22, -1, 3), stair('w', -13, 12, 3), G('archer', 4, -8, 21, 3), G('archer', 4, 8, 22, 3), oil(3, [3, 23], [4, 23]),
    W('wall', 4, N), post('towerSq', -30, 3, 4, 1, 'eckdach'), post('towerSq', -13, 20, 4, 2, 'eck'), post('towerSq', 14, -11, 4, 3, 'eck'), moatBands(4, [[-14, 26], [11, 26], [18, 19]]), bridge('s', 22, 4, 4),
    B('mangonel', 14, -11, 0, 5), B('mangonel', -13, 20, 0, 5), oil(5, [-18, 19]), fire(5, [-4, 22], [8, 22], [-24, 17], [-21, -7]), G('militia', 6, -22, 6, 5), G('militia', 6, 2, 15, 5), pits(5, [1, 32], [3, 33], [5, 32], [-19, 23], [-16, 24]),
    Z('town', -11, 6, 12, 19), Z('town', 6, -10, 13, 8), Z('town', -11, -9, -6, 17), Z('town', -8, -14, 9, -6), Z('town', -29, -1, -16, 11), Z('town', -26, 6, -16, 15)); }

// ---------- Ortlieb von Kargenstein: billig, geflickt, gebuehrenpflichtig ----------
{ const R = ring([[5, 14], [-2, 14], [-13, 14], [-16, 6], [-16, -3], [-12, -11], [-4, -16], [5, -15], [12, -10], [15, -2], [10, 7]]), T = [[-2, 14], [-1, 21], [-6, 26], [-16, 26], [-22, 20], [-22, 11], [-16, 6]];
  irregular('ortlieb-a', 'Der Sparzaun', 'Eine Ecke wurde eingespart. Wer hinein will, zahlt am ersten Tor. Wer hinaus will, am zweiten.',
    W('palisade', 1, R), gate('gateWood', 's', 14, -8, 1), G('militia', 4, -8, 11, 1),
    W('palisade', 2, T), gate('gateWood', 's', 26, -12, 2), post('lookout', -22, 20, 2), G('archer', 2, -22, 20, 2),
    post('lookout', 10, 7, 3), post('lookout', -4, -16, 3), G('archer', 2, 10, 7, 3), G('archer', 2, -4, -16, 3),
    W('wallLow', 4, [[5, 14], [-2, 14], [-13, 14]]), post('turret', -2, 14, 4, 2, 'schale'), stair('s', 14, 2, 4), pits(4, [-9, 18], [-11, 19], [-13, 18]), G('archer', 4, -5, 14, 4),
    pits(5, [-10, 29], [-12, 30], [-14, 29]), fire(5, [4, 14]), B('logs', -8, 22, 0, 5), G('militia', 6, -8, 9, 5),
    Z('town', 6, -7, 12, 3), Z('town', -9, -13, 8, -6), Z('town', -13, -9, -6, 10), Z('town', -11, 6, 8, 11)); }
{ const R = ring([[-16, -12], [-8, -12], [-8, -17], [6, -17], [6, -14], [16, -14], [16, 2], [19, 2], [19, 13], [14, 18], [-3, 18], [-3, 15], [-16, 15]]);
  plan('ortlieb-b', 'Flickwerk', 'Jedes Mauerstück hat ein anderer bezahlt. Ortlieb führt Buch darüber, wer noch eines schuldet.',
    W('palisade', 1, R), gate('gate1', 's', 18, 5, 1), G('militia', 5, 5, 14, 1),
    W('wallLow', 2, [[14, 18], [-3, 18], [-3, 15]]), post('turret', -3, 18, 2), stair('s', 18, 9, 2), stair('s', 18, 1, 2), G('archer', 4, 9, 18, 2),
    W('wall', 3, [[-16, 15], [-16, 2]]), post('towerSq', -16, 15, 3), W('wallLow', 3, [[16, -14], [16, 2], [19, 2], [19, 13], [14, 18]]), post('lookout', 6, -17, 3), stair('e', 19, 7, 3), G('archer', 3, 19, 10, 3),
    W('wall', 4, [[-8, -17], [6, -17]]), W('wallLow', 4, [[-16, 15], [-3, 15]]), post('towerSq', 14, 18, 4), post('lookout', -16, -12, 4), post('turret', 16, -14, 4), stair('n', -17, -2, 4), stair('w', -16, 9, 4), oil(4, [5, 19]),
    B('ballista', 14, 18, 0, 5), pits(5, [3, 23], [5, 22], [7, 23], [5, 25]), fire(5, [2, 18]), B('kennel', 9, 13, 0, 5), G('spearman', 6, 5, 14, 5),
    Z('town', -15, -11, -6, 13), Z('town', -7, -15, 5, -6), Z('town', 6, -12, 14, 11), Z('town', -5, 6, 12, 14)); }
{ const M_ = ring([[-18, 9], [-16, 17], [-6, 17], [2, 14], [10, 12], [18, 9], [20, 1], [16, -4], [16, -12], [9, -18], [0, -18], [0, -14], [-9, -14], [-15, -8], [-15, 1], [-18, 4]]), T = [[-16, 17], [-25, 19], [-25, 28], [-15, 30], [-5, 29], [5, 27], [15, 24], [24, 21], [31, 18], [31, 9], [26, 4], [20, 1]];
  irregular('ortlieb-c', 'Die Zollfeste', 'Die Landstraße führt mitten durch den Vorhof. Das ist kein Zufall, sondern ein Geschäftsmodell.',
    W('palisade', 1, M_), gate('gate1', 's', 17, -11, 1), G('militia', 5, -11, 13, 1),
    W('wallLow', 2, M_), W('palisade', 2, T), gate('gate1', 'w', -25, 24, 2), gate('gate1', 'e', 31, 14, 2), stair('s', 17, -8, 2), G('archer', 4, 2, 14, 2),
    W('wallLow', 3, T.slice(2, 8)), post('turret', -5, 29, 3, 2, 'schale'), post('turret', 15, 24, 3, 2, 'schale'), G('archer', 3, 10, 25, 3), G('archer', 3, -15, 30, 3),
    W('wall', 4, M_.slice(1, 6)), post('towerSq', -16, 17, 4, 2, 'eck'), post('towerSq', 10, 12, 4, 2, 'eck'), post('towerSq', 24, 21, 4, 2, 'stumpf'), oil(4, [-26, 24], [32, 14], [-11, 18]), pits(4, [-30, 23], [-31, 25], [-30, 26], [36, 13], [37, 15], [36, 16], [-12, 23], [-10, 24]), stair('e', 16, -8, 4),
    B('ballista', -16, 17, 0, 5), B('ballista', 10, 12, 0, 5), fire(5, [-3, 16], [6, 13], [4, 27]), B('logs', -8, 21, 0, 5), B('logs', -4, 20, 0, 5), pits(5, [-11, 25], [-32, 24]), G('spearman', 8, 2, 21, 5),
    Z('town', -13, -6, -6, 14), Z('town', 6, -10, 14, 9), Z('town', -8, -12, 11, -6), Z('town', -15, 6, 6, 11), Z('town', 2, -16, 8, -6), Z('town', 6, 1, 16, 7), Z('yard', -22, 21, 0, 26), Z('yard', 3, 16, 17, 21), Z('yard', 21, 7, 28, 17), Z('yard', 14, 13, 22, 19)); }

// ---------- Hiltrud von der Kohlstatt: Holz, Pech und ein Funke ----------
{ const R = ring([[-3, -18], [6, -17], [13, -11], [17, -2], [15, 9], [9, 16], [0, 16], [-9, 14], [-16, 7], [-17, -3], [-12, -12]]);
  irregular('hiltrud-a', 'Der Meilerring', 'Rund wie ein Kohlenmeiler und ähnlich schlecht gelaunt. Bitte draußen nicht rauchen.',
    W('palisade', 1, R), gate('gateWood', 's', 16, 5, 1), post('lookout', 0, 16, 1), post('lookout', 9, 16, 1), G('archer', 2, 0, 16, 1), G('archer', 2, 9, 16, 1),
    post('lookout', -16, 7, 2), post('lookout', 17, -2, 2), fire(2, [2, 14], [8, 14]), G('archer', 2, -16, 7, 2), G('archer', 2, 17, -2, 2),
    W('pitchline', 3, [[-21, 3], [-19, 11], [-10, 18], [0, 20], [10, 20], [18, 13], [21, 4]]), post('lookout', -12, -12, 3), post('lookout', 6, -17, 3), G('archer', 2, 6, -17, 3), G('archer', 2, -12, -12, 3),
    B('logs', 1, 18, 0, 4), B('logs', 7, 18, 0, 4), pits(4, [3, 22], [5, 23], [7, 22], [5, 25]), B('kennel', -11, 8, 0, 4), post('lookout', -17, -3, 4),
    pits(5, [1, 23], [9, 23], [2, 25], [8, 25], [4, 27], [6, 27], [11, 22]), B('logs', 12, 17, 0, 5), B('logs', -7, 17, 0, 5), W('pitchline', 5, [[-22, 3], [-20, 12], [-10, 19], [0, 21], [10, 21], [19, 14], [22, 4]]), G('spearman', 6, 3, 11, 5),
    Z('town', -9, -13, 9, -6), Z('town', -13, -8, -6, 6), Z('town', 6, -9, 13, 9), Z('town', -8, 6, 11, 11)); }
{ const R = ring([[-9, -14], [-4, -17], [5, -17], [9, -14], [17, -6], [18, 4], [17, 11], [8, 20], [-8, 20], [-17, 11], [-17, -6]]);
  plan('hiltrud-b', 'Die Motte', 'Ein Hügel, ein Zaun und noch ein Zaun. Der Name hat nichts mit Kleidern zu tun, die Löcher schon.',
    W('palisade', 1, R), gate('gateWood', 's', 20, 0, 1), LR(post('lookout', 8, 20, 1), G('archer', 2, 8, 20, 1)),
    LR(post('lookout', 17, 11, 2), post('lookout', 17, -6, 2), fire(2, [5, 18]), G('archer', 2, 17, 11, 2)),
    W('palisade', 3, box(-6, -6, 6, 6)), gate('gateWood', 's', 6, 0, 3), LR(post('lookout', 6, 6, 3), G('archer', 2, 6, 6, 3)),
    W('palisade', 4, [[-4, 20], [-4, 27], [4, 27], [4, 20]]), gate('gateWood', 's', 27, 0, 4), W('pitchline', 4, [[-21, -4], [-21, 13], [-10, 24], [-5, 24]]), W('pitchline', 4, [[21, -4], [21, 13], [10, 24], [5, 24]]), LR(post('lookout', 4, 27, 4), pits(4, [1, 23], [2, 25])),
    LR(B('logs', 7, 23, 0, 5), post('lookout', 9, -14, 5), fire(5, [15, 8], [15, -4]), pits(5, [1, 30], [3, 31])), B('kennel', -14, 8, 0, 5), G('spearman', 8, 0, 16, 5),
    Z('town', -12, 8, 12, 17), LR(Z('town', 8, -7, 16, 10)), Z('town', -9, -16, 9, -7)); }
{ const I = ring([[-9, 15], [0, 17], [8, 17], [14, 12], [17, 5], [17, -3], [13, -11], [6, -16], [-3, -17], [-12, -12], [-16, -5], [-16, 5]]),
    S = [[-16, -5], [-22, -1], [-25, 6], [-25, 14], [-20, 22], [-10, 27], [0, 28], [11, 26], [21, 21], [28, 13], [30, 5], [30, -4], [27, -13], [21, -19], [13, -23], [4, -23], [-3, -17]];
  irregular('hiltrud-c', 'Schwarzholz', 'Zwischen den beiden Ringen riecht es nach Pech. Wer dort steht, sollte keine Fackel dabeihaben. Hiltrud hat eine.',
    W('palisade', 1, I), gate('gate1', 's', 17, 5, 1, 'tor'), G('archer', 4, 5, 17, 1),
    W('palisade', 2, S), gate('gateWood', 'w', -25, 10, 2), gate('gateWood', 'e', 30, 0, 2), post('lookout', -20, 22, 2), post('lookout', 0, 28, 2), G('archer', 2, -20, 22, 2), G('archer', 2, 0, 28, 2),
    W('wallLow', 3, [[-16, 5], [-9, 15], [0, 17], [8, 17], [14, 12], [17, 5]]), post('turret', -9, 15, 3, 2, 'hurde'), post('turret', 14, 12, 3, 2, 'hurde'), stair('s', 17, 1, 3), post('lookout', 21, 21, 3), post('lookout', 28, 13, 3), G('archer', 4, -9, 15, 3), G('archer', 4, 14, 12, 3),
    W('pitchline', 4, [[-20, 8], [-15, 18], [-4, 22], [9, 22], [18, 17]]), W('wallLow', 4, I), post('towerSq', -16, -5, 4, 1, 'berg'), post('turret', 13, -11, 4, 3, 'hurde'), post('lookout', 21, -19, 4), B('kennel', 21, -11, 0, 4), stair('e', 17, 0, 4), stair('w', -16, 1, 4), fire(4, [2, 17], [17, 3]), oil(4, [5, 18]), G('archer', 4, 13, -11, 4),
    B('mangonel', -16, -5, 0, 5), W('pitchline', 5, [[-21, 9], [-16, 19], [-4, 23], [9, 23], [19, 17]]), B('logs', -6, 19, 0, 5), B('logs', 10, 19, 0, 5), pits(5, [-29, 9], [-31, 11], [-29, 12], [-32, 9], [-31, 13]), fire(5, [-16, 3], [0, -17]), G('spearman', 8, 2, 20, 5),
    Z('town', -8, 6, 10, 12), Z('town', -9, -11, 9, -6), Z('town', 6, -6, 13, 9), Z('town', -13, -6, -6, 5), Z('town', -4, -14, 5, -6), Z('town', -5, 6, 8, 14), Z('town', -11, -9, -6, 8), Z('town', 6, -2, 15, 4), Z('yard', 19, -7, 26, 12), Z('yard', 17, 10, 21, 17), Z('yard', 13, -17, 20, -14)); }

// ---------- Adelheid von Labenau: offene Tore, breite Hoefe ----------
{ const front = [[-15, 11], [-14, 11], [-11, 16], [-10, 18], [10, 18], [11, 16], [13, 10], [16, 10]],
    east = [[16, 10], [18, 10], [18, 5], [17, 0], [17, -10], [12, -10], [12, -13]],
    north = [[12, -13], [11, -17], [3, -17], [-1, -18], [-11, -18], [-11, -13], [-13, -13]],
    west = [[-13, -13], [-13, -8], [-18, -7], [-18, 11], [-15, 11]],
    R = [...front, ...east.slice(1), ...north.slice(1), ...west.slice(1)];
  irregular('adelheid-a', 'Das Spitalkreuz', 'Von oben ein Kreuz, von innen ein Spital. Fallgruben gibt es keine, Adelheid schämt sich schon für den Zaun.',
    W('palisade', 1, R), gate('gate1', 's', 18, 0, 1), G('militia', 6, 0, 14, 1),
    W('wallLow', 2, front), gate('gate1', 'w', -18, 0, 2), stair('s', 18, 7, 2), stair('s', 18, -7, 2), G('archer', 3, 8, 18, 2), G('archer', 3, -8, 18, 2),
    post('turret', 13, 10, 3), post('turret', -14, 11, 3), W('wallLow', 3, east), W('wallLow', 3, west), W('wallLow', 3, north), stair('e', 18, 6, 3), stair('w', -18, 6, 3), G('archer', 2, 13, 10, 3), G('archer', 2, -14, 11, 3),
    post('turret', 12, -13, 4), post('turret', -13, -13, 4), post('turret', 10, 18, 4), post('turret', -10, 18, 4), stair('n', -17, 8, 4), stair('n', -18, -8, 4), G('archer', 2, 12, -13, 4), G('archer', 2, -13, -13, 4),
    fire(5, [6, 18], [18, 9], [-6, 18], [-18, 9]), poles(5, [3, 21], [3, 24], [-3, 21], [-3, 24]), W('wall', 5, front.slice(2, 6)), G('spearman', 12, 0, 13, 5), G('monk', 4, 0, 10, 5),
    Z('town', -12, -17, 12, -6), Z('town', -12, 6, 12, 14), Z('town', 6, -12, 16, 12), Z('town', -16, -12, -6, 12)); }
{ const q = [[4, -22], [9, -17], [9, -9], [17, -9], [22, -4]], R = ring([...q, ...q.map(([x, z]) => [x, -z]).reverse(), ...q.map(([x, z]) => [-x, -z]), ...q.map(([x, z]) => [-x, z]).reverse()]);
  plan('adelheid-b', 'Rosenhag', 'Vier Blütenblätter aus Bruchstein. Die Dornen stehen auf den Türmen und heißen Bogenschützen.',
    W('palisade', 1, R), gate('gate1', 's', 22, 0, 1), G('militia', 6, 0, 18, 1),
    W('wallLow', 2, R), Q4(post('turret', 9, 9, 2)), LR(stair('s', 22, 3, 2), G('archer', 3, 9, 9, 2)),
    LR(post('turret', 9, 17, 3), post('turret', 22, 4, 3), stair('e', 9, 13, 3), stair('n', -9, 13, 3), G('archer', 3, 9, 17, 3)), gate('gate1', 'n', -22, 0, 3),
    W('wall', 4, R), LR(post('turret', 9, -17, 4), post('turret', 22, -4, 4), stair('s', 9, 14, 4), stair('e', 9, -13, 4), G('archer', 3, 9, -17, 4)), oil(4, [0, 23]),
    LR(M(5, [[1, 26], [6, 26], [13, 19], [13, 14], [19, 14], [26, 7], [26, -3]]), M(5, [[1, 27], [6, 27], [14, 19], [14, 15], [19, 15], [27, 7], [27, -3]]), fire(5, [9, 13], [13, 9]), poles(5, [3, 30], [3, 33])), bridge('s', 22, 0, 5), G('spearman', 14, 0, 14, 5), G('monk', 4, 0, 10, 5),
    Z('town', -8, -20, 8, -6), Z('town', -8, 6, 8, 20), LR(Z('town', 6, -8, 20, 8))); }
{ const R = ring([[-25, 11], [-18, 17], [-10, 19], [-1, 19], [7, 15], [14, 10], [22, 2], [26, -8], [23, -17], [14, -21], [9, -20], [1, -17], [-8, -13], [-17, -6], [-23, 2]]), A = [[-10, 19], [-14, 10], [-14, -2], [-17, -6]], E = [[14, 10], [14, -8], [12, -12], [9, -20]];
  irregular('adelheid-c', 'Der Brotlaib', 'Länglich, gut durchgebacken und an zwei Stellen eingeschnitten. Links das Spital, rechts das Badehaus, in der Mitte die Suppe.',
    W('palisade', 1, R), gate('gate1', 's', 19, -5, 1, 'torhaus'), G('militia', 8, -5, 15, 1),
    W('wallLow', 2, R), stair('s', 19, -2, 2), post('turret', 7, 15, 2, 2, 'dach'), G('archer', 3, 3, 17, 2), G('archer', 3, -14, 18, 2), W('wallLow', 2, A), W('wallLow', 2, E), gate('gate1', 'w', -14, 4, 2), gate('gate1', 'e', 14, 1, 2),
    post('towerSq', -18, 17, 3, 2, 'eckdach'), post('turret', 22, 2, 3, 3, 'dach'), G('archer', 4, -18, 17, 3), G('archer', 4, 19, 5, 3), post('turret', 1, -17, 3, 0, 'dach'),
    W('wall', 4, R.slice(0, 12)), post('towerSq', 23, -17, 4, 3, 'eckdach'), post('turret', -17, -6, 4, 1, 'hoch'), post('turret', -25, 11, 4, 1, 'dach'), post('turret', 26, -8, 4, 3, 'dach'), G('archer', 4, 14, -21, 4), G('archer', 4, -21, -1, 4), oil(4, [-5, 20]),
    moatBands(5, [[-25, 17], [-19, 23], [6, 23], [19, 10]]), bridge('s', 19, -5, 5), B('ballista', -18, 17, 0, 5), B('ballista', 23, -17, 0, 5), fire(5, [-9, 19], [1, 18], [18, 6], [25, -5]), poles(5, [-9, 27], [-9, 30], [-1, 27], [-1, 30], [-12, 27], [2, 27]), G('spearman', 16, -5, 13, 5), G('monk', 6, 0, 10, 5),
    Z('town', -9, 6, 5, 14), Z('town', 6, -10, 12, 9), Z('town', -12, -7, -6, 12), Z('town', -4, -14, 10, -6), Z('town', 16, -16, 23, 0), Z('town', -22, 4, -16, 14), Z('town', 4, -17, 9, -6), Z('town', -12, 6, 5, 11), Z('town', 16, -14, 21, 5), Z('yard', -7, 9, 0, 17)); }

// ---------- Richenza Siederin: weiss, sauber, rentabel ----------
{ const A = ring([[-19, 11], [-15, 17], [-5, 17], [4, 15], [13, 11], [14, 6], [14, -4], [12, -11], [5, -16], [-4, -16], [-12, -12], [-18, -5], [-20, 3]]), S = [[13, 11], [21, 9], [29, 3], [32, -5], [28, -13], [20, -15], [12, -11]];
  irregular('richenza-a', 'Das Pfannhaus', 'Links wird gewohnt, rechts wird Salz gesotten, davor läuft die Sole. Zutritt nur mit Lieferschein.',
    W('palisade', 1, A), gate('gate1', 's', 17, -9, 1), G('xbowman', 3, -9, 17, 1),
    W('wall', 2, [[-20, 3], [-19, 11], [-15, 17], [-5, 17], [4, 15], [13, 11]]), post('towerRd', -18, 14, 2, 2, 'rondell'), post('turret', 13, 11, 2, 2, 'mauer'), stair('s', 17, -6, 2), G('xbowman', 4, 0, 16, 2),
    W('wallLow', 3, S), gate('gate1', 'e', 14, 1, 3), post('towerRd', 29, 3, 3, 3, 'rondell'), G('xbowman', 3, 21, 9, 3),
    W('wall', 4, [[-20, 3], [-18, -5], [-12, -12], [-4, -16], [5, -16], [12, -11]]), W('wallLow', 4, [[12, -11], [14, -4], [14, 6], [13, 11]]), W('wall', 4, S.slice(0, 4)), post('turret', -4, -16, 4, 0, 'mauer'), moatBands(4, [[-25, 12], [-16, 21], [2, 21], [5, 18], [12, 18], [16, 14], [24, 14], [32, 6]]), bridge('s', 17, -9, 4), oil(4, [-9, 18]),
    B('ballista', -18, 15, 0, 5), B('ballista', 29, 3, 0, 5), post('turret', 28, -13, 5, 3, 'mauer'), fire(5, [-5, 17], [18, 10]), pits(5, [-11, 25], [-9, 26], [-7, 25]), G('xbowman', 5, 25, 6, 5),
    Z('town', -16, -4, -6, 5), Z('town', -8, -12, 8, -6), Z('town', 6, -10, 11, 9), Z('town', -13, 6, 5, 12), Z('yard', 16, -10, 27, 1), Z('yard', 15, -11, 21, 6)); }
{ const q = [[16, -16], [16, -6], [22, 0], [16, 6], [16, 16], [6, 16], [0, 22], [-6, 16], [-16, 16], [-16, 6], [-22, 0], [-16, -6], [-16, -16], [-6, -16], [0, -22], [6, -16]], R = ring(q);
  plan('richenza-b', 'Der Salzstern', 'Acht Spitzen, keine davon höflich. Vor jedem Tor steht schon der nächste Turm und rechnet ab.',
    W('palisade', 1, R), gate('gate1', 's', 16, -11, 1), G('xbowman', 3, -11, 16, 1),
    W('wall', 2, [[-16, 6], [-16, 16], [-6, 16], [0, 22], [6, 16], [16, 16], [16, 6]]), post('turret', 0, 22, 2), post('towerSq', -16, 16, 2), stair('s', 16, 10, 2), stair('s', 16, -7, 2), G('xbowman', 4, 0, 22, 2), G('xbowman', 3, -16, 16, 2),
    LR(W('wall', 3, [[16, 6], [22, 0], [16, -6]]), post('turret', 22, 0, 3), G('xbowman', 3, 22, 0, 3)), post('towerSq', 16, 16, 3), gate('gate1', 'n', -16, 11, 3), G('xbowman', 3, 16, 16, 3),
    W('wall', 4, R), LR(post('towerSq', 16, -16, 4), stair('e', 16, 9, 4), stair('n', -16, 8, 4)), post('turret', 0, -22, 4), M(4, grow(R, 4)), M(4, grow(R, 5)), bridge('s', 16, -11, 4), bridge('n', -16, 11, 4), oil(4, [-11, 17], [11, -17]),
    LR(B('ballista', 16, 16, 0, 5), fire(5, [3, 19], [19, 3])), B('ballista', -16, -16, 0, 5), B('ballista', 16, -16, 0, 5), pits(5, [-13, 24], [-11, 25], [-9, 24], [-12, 26], [-10, 26]), G('xbowman', 6, 11, 16, 5),
    LR(Z('town', 6, -14, 14, 14)), FB(Z('town', -8, 6, 8, 14)), LR(Z('yard', 15, -3, 18, 3))); }
{ const I = ring([[-23, -6], [-21, -13], [-14, -17], [-8, -18], [-2, -20], [3, -19], [9, -19], [15, -16], [19, -10], [20, -4], [20, 3], [18, 8], [14, 16], [6, 16], [-7, 16], [-14, 14], [-18, 8], [-23, 3]]),
    O = ring([[-29, -15], [-28, -17], [-22, -22], [-10, -23], [-2, -25], [7, -24], [17, -24], [23, -18], [26, -10], [25, -2], [25, 7], [23, 16], [15, 22], [6, 22], [-4, 23], [-14, 23], [-22, 18], [-28, 10], [-28, 2], [-29, 2]]),
    D = ring([[-32, -19], [-24, -26], [-2, -29], [17, -28], [26, -21], [30, -11], [29, 8], [26, 19], [16, 26], [-4, 27], [-15, 27], [-25, 21], [-32, 12]]);
  irregular('richenza-c', 'Die Salzbastion', 'Vier Bastionen, ein Zwinger, ein Graben voll Sole. Belagerer pökeln sich hier auf eigene Rechnung.',
    W('wallLow', 1, I), gate('gate1', 'n', -19, 6, 1), G('xbowman', 3, 6, -19, 1),
    W('wall', 2, I), post('towerSq', -10, 15, 2), post('towerSq', 8, 16, 2), stair('s', 16, -6, 2), stair('s', 16, 5, 2), G('xbowman', 4, -10, 15, 2), G('xbowman', 4, 8, 16, 2),
    gate('gate2', 's', 16, 0, 3), post('turret', -23, -2, 3), post('turret', 20, -2, 3), stair('w', -23, 1, 3), stair('e', 20, 2, 3), G('xbowman', 3, -23, 1, 3), G('xbowman', 3, 20, 2, 3), oil(3, [-1, 17], [0, 17]),
    W('wallLow', 4, O), gate('gate1', 's', 22, 10, 4), post('turret', -28, 10, 4), post('turret', -22, -22, 4), post('turret', 23, -18, 4), post('turret', 23, 16, 4), stair('w', -29, -2, 4), stair('e', 25, 3, 4), M(4, D), M(4, D.map(([x, z]) => [x + Math.sign(x), z + Math.sign(z)])), bridge('s', 22, 10, 4),
    post('towerGr', -18, 8, 5), post('towerGr', 18, 8, 5), post('towerGr', -21, -13, 5), post('towerGr', 15, -16, 5), B('mangonel', -18, 8, 0, 5), B('mangonel', 18, 8, 0, 5), oil(5, [10, 23]), B('ballista', -10, 15, 0, 5), B('ballista', 8, 16, 0, 5),
    pits(5, [-3, 20], [0, 19], [3, 20], [8, 30], [10, 31], [12, 30]), G('xbowman', 8, 0, 13, 5),
    Z('town', -15, -15, 15, -6), Z('town', -13, 6, 13, 13), Z('town', -19, -10, -6, 7), Z('town', 6, -13, 17, 12), Z('yard', -17, -20, -10, -17)); }

// ---------- Volkmar von Lotrecht: rechter Winkel, gerade Zahl ----------
{ const R = box(-12, -13, 18, 12);
  irregular('volkmar-a', 'Paragraf Eins', 'Vier Ecken, acht Türme, neunzig Grad. Paragraf Eins: Es wird nicht schief gebaut.',
    W('wallLow', 1, R), gate('gate1', 's', 12, 8, 1, 'torhaus'), G('spearman', 4, 8, 9, 1),
    post('towerSq', -12, 12, 2, 2, 'eckdach'), post('towerSq', 18, 12, 2, 2, 'eckdach'), stair('s', 12, -7, 2), post('turret', -3, 12, 2, 2, 'dach'), G('xbowman', 3, -1, 12, 2), G('xbowman', 3, -9, 12, 2),
    post('turret', -12, -13, 3, 0, 'dach'), post('turret', 18, -13, 3, 0, 'dach'), post('turret', -12, -1, 3, 1, 'dach'), post('turret', 18, -1, 3, 3, 'dach'), post('turret', 3, -13, 3, 0, 'dach'), G('xbowman', 4, 3, -13, 3),
    W('wall', 4, [[-12, -13], [-12, 12], [18, 12], [18, -13]]), W('wallLow', 4, [[3, 12], [3, 21], [13, 21], [13, 12]]), gate('gate1', 's', 21, 8, 4, 'torhaus'), stair('s', 21, 5, 4), oil(4, [8, 22]), G('xbowman', 4, 11, 21, 4),
    [4, 6, 8, 10, 12].flatMap(x => pits(5, [x, 25], [x, 27], [x, 29])), fire(5, [-6, 12], [-9, 12], [-12, 5], [18, 5]), poles(5, [4, 23], [12, 23]), G('xbowman', 4, 18, 12, 5), G('xbowman', 4, -12, 12, 5), G('spearman', 4, 8, 16, 5),
    Z('town', -10, -11, -6, 10), Z('town', 6, -11, 16, 9), Z('town', -5, -11, 5, -6), Z('town', -5, 6, 5, 10)); }
{ const R = ring([[-14, -21], [-9, -21], [-9, -22], [9, -22], [9, -21], [14, -21], [14, 21], [9, 21], [9, 22], [-9, 22], [-9, 21], [-14, 21]]);
  plan('volkmar-b', 'Paragraf Zwei', 'Vier Tore, vier Brücken, vier Schlösser. Der Schlüsselbund wiegt so viel wie ein Knappe.',
    W('wallLow', 1, R), gate('gate1', 's', 22, 0, 1), G('spearman', 4, 0, 18, 1),
    LR(post('towerSq', 14, 21, 2), stair('s', 22, 8, 2), G('xbowman', 4, 8, 22, 2)), gate('gate1', 'n', -22, 0, 2),
    LR(post('towerSq', 14, -21, 3), gate('gate1', 'e', 14, 0, 3), stair('n', -22, 8, 3), stair('e', 14, 6, 3), stair('e', 14, -6, 3)), W('wall', 3, R),
    M(4, grow(R, 4)), M(4, grow(R, 5)), FB(bridge('s', 22, 0, 4), oil(4, [0, 23])), LR(bridge('e', 14, 0, 4), oil(4, [15, 0])),
    Q4(B('ballista', 14, 21, 0, 5), fire(5, [5, 22], [14, 5]), pits(5, [2, 30], [4, 30], [22, 2], [22, 4])), G('spearman', 6, 0, 18, 5), G('xbowman', 4, 14, 6, 5), G('xbowman', 4, -14, 6, 5),
    LR(Z('town', 6, -20, 13, 20)), FB(Z('town', -5, 6, 5, 19))); }
{ const I = box(-12, -13, 16, 13), O = box(-20, -20, 25, 22);
  irregular('volkmar-c', 'Paragraf Drei', 'Ein Rechteck im anderen, beide im Lot, keines in der Mitte. Absatz vier regelt, von welcher Seite man fallen darf.',
    W('wallLow', 1, I), gate('gate1', 's', 13, 8, 1, 'torhaus'), G('spearman', 4, 8, 10, 1),
    W('wall', 2, I), post('turret', -12, 13, 2, 2, 'dach'), post('turret', 16, 13, 2, 2, 'dach'), post('turret', -2, 13, 2, 2, 'dach'), stair('s', 13, -6, 2), G('xbowman', 4, 3, 13, 2), G('xbowman', 4, -7, 13, 2),
    W('wallLow', 3, O), gate('gate1', 's', 22, -8, 3, 'torhaus'), gate('gate1', 'n', -13, 6, 3, 'torhaus'), post('turret', -12, -13, 3, 0, 'dach'), post('turret', 16, -13, 3, 0, 'dach'), post('turret', -3, -13, 3, 0, 'dach'), post('turret', -12, 0, 3, 1, 'dach'), post('turret', 16, 0, 3, 3, 'dach'), stair('s', 22, 9, 3),
    W('wall', 4, O), post('towerSq', -20, 22, 4, 2, 'eckdach'), post('towerSq', 25, 22, 4, 2, 'eckdach'), post('towerSq', -20, -20, 4, 0, 'eckdach'), post('towerSq', 25, -20, 4, 0, 'eckdach'), post('turret', 4, 22, 4, 2, 'dach'), post('turret', 15, 22, 4, 2, 'dach'), post('turret', -20, 8, 4, 1, 'dach'), post('turret', -20, -6, 4, 1, 'dach'), post('turret', 25, 8, 4, 3, 'dach'), post('turret', 25, -6, 4, 3, 'dach'), post('turret', -8, -20, 4, 0, 'dach'), post('turret', 4, -20, 4, 0, 'dach'), post('turret', 15, -20, 4, 0, 'dach'), W('wallLow', 4, [[-13, 22], [-13, 32], [-3, 32], [-3, 22]]), gate('gate1', 's', 32, -8, 4, 'torhaus'), oil(4, [-8, 33], [8, 14]),
    B('ballista', -20, 22, 0, 5), B('ballista', 25, 22, 0, 5), fire(5, [-15, 22], [10, 22], [20, 22], [-20, 14], [25, 14]), [-12, -10, -8, -6, -4].flatMap(x => pits(5, [x, 35], [x, 37])), G('spearman', 8, 0, 18, 5), G('xbowman', 5, 25, 2, 5), G('xbowman', 5, -20, 1, 5),
    Z('town', -10, -11, -6, 11), Z('town', 6, -11, 14, 11), Z('town', -5, -11, 5, -6), Z('town', -5, 6, 5, 11), Z('town', 18, -18, 23, 20), Z('yard', -11, 15, 14, 20), Z('yard', -11, -18, 14, -15)); }

// ---------- Gerwig von Quaderau: vor allem Mauer ----------
{ const R = ring([[-17, 14], [-17, 7], [-14, -1], [-13, -11], [-9, -15], [2, -13], [4, -14], [10, -14], [11, -8], [11, 14]]);
  irregular('gerwig-a', 'Das Probestück', 'Eine Mauer, drei Steine tief. Der Rest der Burg ist eher als Zubehör gedacht.',
    W('palisade', 1, R), gate('gate1', 's', 15, 4, 1), G('archer', 3, 4, 15, 1),
    W('wall', 2, [[-17, 14], [11, 14]]), W('wall', 2, [[-19, 15], [19, 15]]), post('towerSq', -18, 16, 2, 2), stair('s', 14, -8, 2), G('archer', 4, -8, 15, 2),
    W('wall', 3, [[-19, 16], [19, 16]]), post('towerSq', 18, 14, 3, 2), post('turret', -5, 15, 3), stair('s', 14, 9, 3), G('archer', 4, 10, 15, 3),
    W('wallLow', 4, [[-17, 14], [-17, 7], [-14, -1], [-13, -11], [-9, -15]]), W('wallLow', 4, [[10, -14], [11, -8], [11, 14]]),
    post('lookout', -16, 4, 4), post('lookout', 11, 3, 4), stair('w', -17, 12, 4), stair('e', 11, 10, 4), oil(4, [4, 16], [3, 16]), pits(4, [2, 20], [4, 20], [6, 20], [3, 22], [5, 22]),
    B('ballista', -18, 15, 0, 5), B('mangonel', 18, 15, 0, 5), fire(5, [0, 16], [8, 16], [-11, 16]), G('archer', 6, 0, 15, 5), W('wallLow', 5, [[-9, -15], [2, -13], [4, -14], [10, -14]]),
    Z('town', -16, -2, -6, 12), Z('town', -12, -10, -6, 11), Z('town', -11, -13, 10, -6), Z('town', 6, -9, 10, 12), Z('town', -14, 6, 11, 12)); }
{ const R = ring([[-15, -11], [-10, -16], [10, -16], [15, -11], [15, 14], [-15, 14]]);
  plan('gerwig-b', 'Die Schildmauer', 'Die Mauer ist breiter als die Burg dahinter. Auf Nachfrage zeigt Gerwig den Rest, aber ungern.',
    W('palisade', 1, R), gate('gate1', 's', 15, 0, 1), G('archer', 3, 0, 15, 1),
    W('wall', 2, [[-15, 14], [15, 14]]), W('wall', 2, [[-26, 15], [26, 15]]), LR(post('turret', 6, 15, 2), stair('s', 14, 9, 2), G('archer', 4, 10, 15, 2)),
    W('wall', 3, [[-26, 16], [26, 16]]), LR(post('towerSq', 26, 15, 3, 2), post('towerSq', 15, 15, 3, 2), W('wallLow', 3, [[15, 14], [15, -11], [10, -16]]), G('archer', 3, 21, 15, 3)), W('wallLow', 3, [[-10, -16], [10, -16]]),
    LR(W('wall', 4, [[9, 16], [9, 21], [5, 25], [0, 25]]), stair('e', 15, 2, 4), post('turret', 10, -16, 4)), gate('gate1', 's', 25, 0, 4), oil(4, [0, 16], [0, 26]), LR(post('turret', 9, 22, 4)),
    LR(B('mangonel', 15, 15, 0, 5), B('ballista', 26, 15, 0, 5), fire(5, [4, 16], [12, 16]), pits(5, [2, 30], [4, 31])), pits(5, [0, 30], [0, 32]), G('archer', 8, 0, 16, 5),
    Z('town', -9, -14, 9, -6), LR(Z('town', 6, -10, 13, 11)), Z('town', -5, 6, 5, 11)); }
{ const R = ring([[-15, 14], [-18, 5], [-16, -5], [-10, -13], [-1, -20], [8, -18], [15, -11], [17, -2], [17, 14]]);
  irregular('gerwig-c', 'Der Mauernarr', 'Drei Mauern hintereinander, die vierte liegt schon bereit. Fertig ist hier nur der Mörtel.',
    W('wallLow', 1, R), gate('gate1', 's', 15, 5, 1), G('archer', 3, 5, 15, 1),
    W('wall', 2, [[-30, 14], [21, 14]]), W('wall', 2, [[-30, 15], [21, 15]]), post('towerSq', -16, 15, 2, 2, 'eck'), stair('s', 14, -8, 2), stair('s', 14, 12, 2), G('archer', 4, 0, 15, 2),
    W('wall', 3, [[-30, 16], [21, 16]]), B('turret', -32, 15, 2, 3, 'hoch'), post('towerSq', 22, 15, 3, 2, 'stumpf'), G('archer', 4, -9, 15, 3), G('archer', 3, -24, 15, 3),
    gate('gate1', 'e', 17, 6, 4), W('wallLow', 4, [[22, 14], [28, 6], [28, -4], [23, -11], [15, -11]]), gate('gate1', 'e', 28, 1, 4), oil(4, [5, 16], [4, 16]), pits(4, [2, 21], [4, 22], [6, 21]), post('towerSq', -1, -20, 4, 0, 'eck'),
    B('mangonel', -16, 15, 0, 5), B('mangonel', -1, -20, 0, 5), fire(5, [8, 16], [-10, 16], [18, 16], [-24, 16]), pits(5, [3, 24], [5, 25], [7, 24], [-20, 21], [-18, 22], [-16, 21]), W('wall', 5, [[-15, 14], [-18, 5], [-16, -5]]), W('wall', 5, [[22, 14], [28, 6], [28, -4]]), G('archer', 5, 12, 15, 5),
    Z('town', -14, -5, -6, 11), Z('town', -8, -14, 11, -6), Z('town', 6, -9, 14, 11), Z('town', -12, 6, 14, 12), Z('town', 19, -9, 26, 11), Z('town', -3, -17, 7, -6)); }

// ---------- Eberwin von Erzwang: kleine Tore, tiefe Winkel ----------
{ const F = [[-17, 12], [-11, 18], [-8, 18], [-4, 14], [4, 14], [8, 18], [9, 18], [10, 11]],
    west = [[-17, 12], [-18, 11], [-17, 7], [-14, -1], [-11, -9], [-9, -15]], east = [[10, 11], [12, 6], [12, -3], [10, -9], [9, -15]],
    R = ring([...F, ...east.slice(1), ...west.slice(1).reverse()]);
  irregular('eberwin-a', 'Das Mundloch', 'Das Tor liegt so tief im Winkel wie ein Stollen im Berg. Wer davorsteht, steht schon drin.',
    W('palisade', 1, R), gate('gate1', 's', 14, 0, 1), G('xbowman', 3, 0, 14, 1),
    W('wall', 2, F), post('turret', 9, 18, 2), stair('s', 14, 3, 2), G('xbowman', 3, 9, 18, 2), post('turret', -9, 18, 2), stair('s', 14, -3, 2), G('xbowman', 3, -9, 18, 2),
    W('wallLow', 3, east), post('turret', 10, 10, 3), post('turret', 13, -3, 3), stair('e', 10, -9, 3),
    W('wallLow', 3, west), post('turret', -18, 11, 3), post('turret', -14, -2, 3), stair('w', -16, 4, 3), W('wallLow', 3, [[-9, -15], [9, -15]]), gate('gate1', 'n', -15, 5, 3),
    oil(4, [0, 15], [-5, 15], [5, 15]), pits(4, [0, 18], [-2, 19], [2, 19], [0, 20], [-3, 21], [3, 21]), post('turret', 9, -15, 4), stair('n', -15, 7, 4), post('turret', -9, -15, 4), stair('n', -15, -7, 4), post('towerSq', -3, -15, 4), W('pitchline', 4, [[-6, 22], [6, 22]]), G('pikeman', 4, 0, 11, 4),
    W('wall', 5, east), W('wall', 5, west), fire(5, [7, 17], [12, 2], [-7, 17], [-17, 7]), B('logs', 5, 19, 0, 5), B('logs', -7, 19, 0, 5), B('ballista', -3, -15, 0, 5), G('xbowman', 4, 6, 16, 5), G('xbowman', 4, -6, 16, 5),
    Z('town', -8, -13, 8, -6), Z('town', 6, -10, 11, 11), Z('town', -15, -8, -6, 15), Z('town', -13, 6, 8, 12)); }
{ const R = ring([[-12, -16], [4, -16], [16, -4], [16, 7], [20, 11], [20, 16], [15, 21], [-1, 21], [-6, 16], [-15, 16], [-19, 12], [-19, -9]]);
  plan('eberwin-b', 'Die Halde', 'Gewachsen wie ein Schutthaufen: jedes Jahr eine Ecke mehr. Der nasse Graben hält fremde Stollen fern, die eigenen kennen den Weg.',
    W('palisade', 1, R), gate('gate1', 's', 16, -11, 1), G('xbowman', 3, -11, 16, 1),
    W('wall', 2, [[-19, 12], [-15, 16], [-6, 16], [-1, 21], [15, 21]]), post('towerSq', -1, 21, 2, 2), post('turret', -18, 13, 2), stair('s', 16, -8, 2), stair('s', 21, 5, 2), G('xbowman', 4, -1, 21, 2), G('xbowman', 3, -18, 13, 2),
    W('wallLow', 3, [[15, 21], [20, 16], [20, 11], [16, 7], [16, -4]]), post('towerSq', 15, 21, 3, 2), post('turret', 20, 11, 3), post('turret', 16, -4, 3), stair('e', 16, 1, 3), G('xbowman', 4, 15, 21, 3),
    M(4, grow(R, 4)), M(4, grow(R, 5)), bridge('s', 16, -11, 4), W('wall', 4, [[-19, 12], [-19, -9], [-12, -16], [4, -16], [16, -4]]), post('turret', -19, -9, 4), post('turret', -12, -16, 4), post('turret', 4, -16, 4), stair('w', -19, 2, 4), stair('n', -16, -4, 4), oil(4, [-11, 17]), G('pikeman', 6, -11, 12, 4),
    W('wall', 5, [[15, 21], [20, 16], [20, 11], [16, 7], [16, -4]]), B('ballista', -1, 21, 0, 5), B('mangonel', 15, 21, 0, 5), pits(5, [-13, 24], [-11, 25], [-9, 24], [-12, 26], [-10, 26]), fire(5, [-7, 16], [7, 21], [-19, 4]), B('kennel', 6, 15, 0, 5), G('xbowman', 4, 9, 21, 5),
    Z('town', -17, -8, -6, 13), Z('town', -10, -14, 6, -6), Z('town', 6, -5, 14, 18), Z('town', -5, 6, 5, 18)); }
{ const H = ring([[-8, 17], [2, 17], [5, 13], [14, 13], [20, 5], [18, -5], [12, -13], [5, -19], [-3, -16], [-12, -16], [-19, -8], [-19, 3], [-14, 11]]), V = [[2, 17], [5, 24], [9, 30], [17, 31], [24, 27], [26, 18], [23, 10], [20, 5]], N = [[-19, -8], [-25, -13], [-24, -22], [-15, -27], [-6, -24], [-3, -16]];
  irregular('eberwin-c', 'Der Grat', 'Drei Höfe hintereinander, weil daneben kein Platz war. Das Tor liegt so tief im Winkel, dass man es erst sieht, wenn man schon davorsteht.',
    W('palisade', 1, H), gate('gate1', 's', 17, -3, 1, 'torhaus'), G('xbowman', 3, -3, 17, 1),
    W('wall', 2, [[-14, 11], [-8, 17], [2, 17], [5, 13], [14, 13], [20, 5]]), post('towerSq', -13, 13, 2, 2, 'keil'), stair('s', 17, 0, 2), G('xbowman', 4, -7, 17, 2), G('xbowman', 4, 2, 17, 2),
    W('wallLow', 3, V), gate('gate1', 's', 13, 10, 3), post('towerSq', 17, 31, 3, 2, 'keil'), post('turret', 5, 24, 3, 1, 'hurde'), stair('s', 30, 12, 3), G('xbowman', 4, 17, 31, 3), G('xbowman', 4, 5, 24, 3),
    moatBands(4, [[-18, 15], [-12, 21], [1, 21], [1, 27], [9, 35]]), bridge('s', 17, -3, 4), W('wallLow', 4, H), W('wallLow', 4, N), gate('gate1', 'n', -16, -7, 4), post('turret', 20, 5, 4, 3, 'hurde'), post('turret', -19, -8, 4, 1, 'hurde'), post('towerSq', 12, -13, 4, 3, 'keil'), post('turret', -15, -27, 4, 0, 'hurde'), stair('n', -16, -4, 4), stair('w', -24, -20, 4), oil(4, [-3, 18], [10, 14]), G('pikeman', 6, -3, 13, 4),
    W('wall', 5, V), W('wall', 5, H), B('ballista', -13, 14, 0, 5), B('mangonel', 17, 31, 0, 5), B('ballista', 12, -13, 0, 5), post('turret', 26, 18, 5, 3, 'hurde'), pits(5, [-6, 25], [-4, 26], [-2, 28], [-5, 28]), fire(5, [0, 17], [7, 27], [-16, 7], [25, 23]), G('xbowman', 4, 7, 26, 5),
    Z('town', -14, -10, -6, 7), Z('town', 6, -8, 13, 10), Z('town', -11, -13, 8, -6), Z('town', -10, 6, 7, 11), Z('town', 6, -4, 16, 6), Z('town', -8, 6, 1, 14), Z('town', -16, -8, -6, 3), Z('yard', 9, 16, 21, 26), Z('yard', 6, 16, 23, 21), Z('yard', -18, -23, -10, -18), Z('yard', -22, -20, -17, -14)); }

// ---------- Irmhild von Firnegg: Stufe um Stufe ----------
{ const R = ring([[-13, 11], [-15, 1], [-12, -9], [-5, -16], [4, -22], [11, -18], [14, -9], [15, 1], [12, 13], [2, 13], [-6, 15]]), T = [[-15, 1], [-21, 7], [-21, 16], [-15, 23], [-7, 26], [4, 26], [12, 22], [15, 14], [12, 13]];
  irregular('irmhild-a', 'Die erste Stufe', 'Schmal wie ein Grat. Man steigt hinauf, bekommt nichts zu trinken und steigt wieder hinunter.',
    W('palisade', 1, R), gate('gate1', 's', 13, 7, 1, 'tor'), G('archer', 3, 7, 13, 1),
    W('wall', 2, [[-15, 1], [-13, 11], [-6, 15], [2, 13], [12, 13], [15, 1]]), post('turret', -6, 15, 2, 2, 'nadel'), stair('s', 13, 3, 2), G('archer', 4, -10, 13, 2),
    W('wallLow', 3, T), gate('gate1', 's', 26, -3, 3, 'paar'), post('towerRd', -20, 17, 3, 1, 'rund'), post('turret', 12, 22, 3, 3, 'nadel'), G('archer', 4, 2, 26, 3),
    W('wall', 4, R), post('towerRd', 4, -22, 4, 0, 'berg'), post('towerRd', 13, 11, 4, 2, 'rund'), stair('w', -14, -3, 4), oil(4, [7, 14], [-3, 27]), pits(4, [-5, 31], [-3, 30], [-1, 31], [-4, 33], [-2, 33]),
    W('wall', 5, T.slice(1, 7)), B('ballista', -20, 17, 0, 5), B('ballista', 13, 11, 0, 5), fire(5, [0, 14], [-12, 24], [6, 25]), G('ranger', 4, -10, 20, 5), G('archer', 4, 9, -20, 5),
    Z('town', -11, -7, -6, 10), Z('town', -5, -15, 9, -6), Z('town', 6, -13, 11, 10), Z('town', -8, 6, 10, 10), Z('yard', -19, 9, -16, 16), Z('yard', -12, 17, 8, 21)); }
{ const I = ring([[-13, 8], [-15, -1], [-13, -10], [-7, -18], [2, -21], [10, -18], [14, -9], [14, 4], [9, 12], [1, 14], [-7, 13]]), U = [[-13, -10], [-20, -7], [-23, 1], [-23, 8], [-18, 16], [-9, 20], [1, 21], [11, 19], [19, 13], [22, 4], [21, -6], [16, -14], [10, -18]], O = [[-20, -7], [-28, -4], [-31, 4], [-30, 14], [-25, 22], [-16, 27], [-6, 29], [4, 29], [14, 27], [23, 22], [29, 14], [30, 4], [22, 4]];
  irregular('irmhild-b', 'Das Schneckenhaus', 'Drei Ringe, drei Tore, nie auf derselben Seite. Irmhild hat Zeit für Umwege, Ihr hoffentlich auch.',
    W('palisade', 1, I), gate('gate1', 'e', 14, -3, 1, 'tor'), G('archer', 3, 14, -3, 1),
    W('wall', 2, I), post('turret', 9, 12, 2, 2, 'nadel'), stair('s', 13, -4, 2), G('archer', 4, 1, 14, 2), G('archer', 3, 14, 3, 2),
    W('wallLow', 3, U), gate('gate1', 'w', -23, 4, 3, 'tor'), post('towerRd', 11, 19, 3, 2, 'rund'), post('turret', -18, 16, 3, 1, 'nadel'), stair('s', 20, -4, 3), G('archer', 4, 1, 21, 3),
    W('wall', 4, U), W('wallLow', 4, O), gate('gate1', 's', 29, -3, 4, 'paar'), post('towerRd', 2, -21, 4, 0, 'berg'), post('towerRd', -25, 22, 4, 2, 'rund'), post('turret', 23, 22, 4, 3, 'nadel'), stair('s', 29, 1, 4), oil(4, [-3, 30], [-24, 4]),
    W('wall', 5, [[-30, 14], [-25, 22], [-16, 27], [-6, 29], [4, 29], [14, 27], [23, 22]]), B('ballista', 11, 19, 0, 5), B('ballista', -25, 22, 0, 5), fire(5, [-9, 20], [4, 29], [-16, 27], [19, 13]), pits(5, [-5, 34], [-3, 35], [-1, 34], [-4, 37], [-2, 37], [-26, 8], [-27, 1]), G('ranger', 6, 8, 24, 5), G('spearman', 6, -19, 5, 5),
    Z('town', -10, -15, 8, -6), Z('town', -12, -9, -6, 7), Z('town', 6, -13, 12, 7), Z('town', -6, 6, 7, 11), Z('yard', -21, -5, -17, 9), Z('yard', -14, 15, 7, 18), Z('yard', 16, -6, 19, 9)); }
{ const R = ring([[-10, -22], [10, -22], [15, -17], [15, 13], [-15, 13], [-15, -17]]), U = [[-15, -12], [-21, -12], [-21, 16], [-17, 20], [17, 20], [21, 16], [21, -12], [15, -12]], V = [[-21, -4], [-28, -4], [-28, 21], [-22, 27], [22, 27], [28, 21], [28, -4], [21, -4]];
  plan('irmhild-c', 'Drei Stufen', 'Drei Ringe übereinander wie Schneeränder am Dach. Wer den ersten nimmt, darf sich auf den zweiten freuen.',
    W('palisade', 1, R), gate('gate1', 's', 13, 7, 1), G('archer', 3, 7, 13, 1),
    W('wall', 2, [[-15, 13], [15, 13]]), LR(post('towerSq', 15, 13, 2)), stair('s', 13, -7, 2), W('wallLow', 2, U), gate('gate1', 's', 20, -9, 2), stair('s', 20, 6, 2), post('turret', 0, 20, 2), G('archer', 4, -4, 13, 2), G('archer', 4, 5, 20, 2),
    W('wall', 3, U), W('wallLow', 3, V), gate('gate1', 's', 27, 11, 3), LR(post('turret', 21, 15, 3), post('turret', 28, 20, 3), stair('e', 21, 6, 3), stair('e', 28, 3, 3)), post('turret', 0, 27, 3), stair('s', 27, -10, 3), stair('s', 27, 6, 3), G('archer', 4, -10, 27, 3), G('archer', 4, 16, 27, 3),
    W('wall', 4, R), post('towerRd', 0, -22, 4), LR(post('turret', 21, -12, 4), post('turret', 28, -4, 4), post('turret', 15, -17, 4), post('turret', 28, 8, 4), stair('n', -22, 6, 4), stair('e', 15, 8, 4)), oil(4, [11, 28], [-9, 21], [7, 14]), post('turret', -12, 27, 4),
    W('wall', 5, V), B('mangonel', 0, -22, 0, 5), LR(B('ballista', 15, 13, 0, 5), fire(5, [6, 27], [21, 2], [10, 13]), post('lookout', 22, 27, 5)), pits(5, [9, 32], [11, 31], [13, 32], [10, 34], [12, 34], [-9, 24], [-7, 23], [-11, 23]), B('logs', 6, 23, 0, 5), G('ranger', 8, 11, 23, 5), G('spearman', 8, -9, 17, 5),
    Z('town', -13, -20, 13, -6), LR(Z('town', 6, -15, 13, 11), Z('yard', 23, -2, 26, 18)), Z('town', -5, 6, 5, 11)); }

// ---------- Sonderfall neben den Burgen der Herren: die Marienburg von 1410 auf ihrem Grundriss. Drehung immer 0, der Fluss liegt im Westen ----------
export const MARIENBURG_TORE = toreMarienburg(gate);
plan('hochmeister-c', 'Die Marienburg', 'Backstein, so weit man sieht. Drei Burgen hintereinander, und die letzte hat noch keiner von außen aufgemacht.', ...marienburg({ W, M, B, G, Z, ring, gate, bridge, stair, post, oil, fire, tore: MARIENBURG_TORE }));
Object.assign(CASTLES['hochmeister-c'], { fest: 1, bauweise: 'orden' });
