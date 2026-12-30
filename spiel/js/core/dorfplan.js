// Was steht in einem gewachsenen Dorf zwischen den Häusern, und wo? Reine Rechnung ohne Bild und ohne w.rng: gleicher Stand, gleiches Dorf, auch nach dem Laden. Regeln und Maße: js/data/dorfwuchs.js
// Ein Ding sucht sich einmal eine Stelle und bleibt dort, bis jemand darauf baut oder ein richtiger Weg hindurchgeht. Dafür merkt sich die Partie je Spieler p.wuchs (im Spielstand rund 40 Zeichen je Ding):
//   D: { Schlüssel: [Name, x, z, Drehung, seit] }     W: { Schlüssel: [frühestens wieder, x, z, wie oft geräumt] }     l: { arm, hunger: [gilt, Mangel in Takten, letzter Wechsel] }     v: Nummer des jüngsten Baus, der schon geprüft ist
//   tickWuchs(w)      Schritt der Rechnung, ruft world.js: je Burg alle vier Sekunden nachsehen, höchstens eine neue Sache
//   plane(w, pl)      was jetzt zu sehen ist: [{ key, name, x, z, ry, K }], K = Kacheln darunter. Ändert nichts. Kennt die Partie noch kein p.wuchs, wird das ganze Dorf gedacht
//   beiseite(w, pl)   wo das Bild einen Unrathaufen zeigt, auf dem schon ein Ding steht: Map Nummer → [x, z]. Die Partie (w.waste) kennt nur den alten Ort
//   weicht(w, q, R)   muss das Ding sofort weg, weil dort gebaut wird oder werden soll? R(x, z) = liegt die Kachel unter der Bauvorschau?
import { WUCHS, DING, LAND, REGELN, LAGEN, ARM, PARTEI, MINUTE } from '../data/dorfwuchs.js';
import { PLATZ, ANGER, DORFPLATZ, LAGE } from '../data/musse.js';
import { SPOTS } from '../data/spots/index.js';
import { GEWERKE, HALDE } from '../data/gewerke.js';
import { ACHSE } from '../sim/gasse.js';
import { BLD } from '../data/buildings.js';
import { SEASON } from '../data/balance.js';
import { TER } from '../data/terrain.js';
import { viertel, bankAm } from '../sim/viertel.js';
import { hash2 } from './rng.js';

const { sin, cos, min, max, abs, floor, ceil, hypot, atan2, PI } = Math, H = PI / 2, NASS = new Set([TER.DEEP, TER.SHALLOW, TER.MARSH]), HART = new Set([TER.DIRT, TER.ROCK]);
const NR = Object.fromEntries(Object.keys(REGELN).map((k, i) => [k, i + 1])), wurf = (b, regel, k = 0) => hash2(b.id * 8 + NR[regel], k, 733), wachse = (b, regel, k) => wurf(b, regel, k) >= WUCHS.leer;
const fern = (b, x, z) => hypot(max(b.x - x, 0, x - b.x - b.w), max(b.z - z, 0, z - b.z - b.d));
// Trennachsen zweier gedrehter Rechtecke, l = Luft dazwischen
const kiste = (x, z, b, t, ry) => ({ x, z, b, t, c: cos(ry), s: sin(ry) });
function schneidet(p, q, l) { const dx = q.x - p.x, dz = q.z - p.z; for (const [ax, az] of [[p.c, -p.s], [p.s, p.c], [q.c, -q.s], [q.s, q.c]]) { const r = k => k.b * abs(k.c * ax - k.s * az) + k.t * abs(k.s * ax + k.c * az); if (abs(dx * ax + dz * az) >= r(p) + r(q) + l) return false; } return true; }

// Steht im Umkreis r um (x, z) ein Ding dieser Burg? Das Einzige, was die Rechnung vom Dorf wissen will: Wer vor vollem Lager seine Ware absetzt, sucht sich einen freien Fleck (abseits in gewerk.js)
export function verstellt(w, pl, x, z, r) { const p = w.pl[pl], D = p?.wuchs?.D; if (!D) return false; for (const key in D) { const [name, X, Z] = D[key]; if (abs(X - x) > 3 || abs(Z - z) > 3) continue; let da = false; stuecke(p, { [key]: D[key] }, (k, n, a, b, ry, ab) => { da ||= ab <= w.t && luftBis(DING[n], a, b, cos(ry), sin(ry), x, z) < r; }); if (da) return true; } return false; }
// Liegt (x, z) näher als r an einer Bahn, auf der ein Ochsenkarren hält oder anfährt? Ohne Ochsenposten nie
export function aufBahn(w, pl, x, z, r) { const p = w.pl[pl], k = p && w.bld(p.keep); return !!k && w.blds.some(b => b.t === 'oxpost' && b.pl === pl) && plaetze(w, p, k).F.some(f => abs(f.x - x) < 4 && abs(f.z - z) < 4 && luftBis(f, f.x, f.z, f.c, f.s, x, z) < r); }
export function weicht(w, q, R) { for (const i of q.K) { if (w.occ[i] || w.wk[i] || w.moat[i] || w.pitch[i]) return true; if (R && R(i % w.N, (i / w.N) | 0)) return true; } return false; }

// ---------- Unrat ----------
// Luft vom Rand eines Dings bis zur Mitte (X, Z) eines Haufens oder Stumpfs
const luftBis = (D, x, z, c, s, X, Z) => { const dx = X - x, dz = Z - z; return hypot(max(0, abs(dx * c - dz * s) - D.b), max(0, abs(dx * s + dz * c) - D.t)); };
// Alle einzelnen Dinge, ein Garten in seine Beete und Zäune zerlegt, auch die, die erst noch wachsen: f(Schlüssel, Name, x, z, Drehung, ab, wievieltes an der Wand)
function stuecke(p, D, f) { const hand = PARTEI[p.bauweise] || {}; for (const key in D) { const [name, x, z, ry, ab] = D[key], land = LAND[name]; if (!land) { f(key, name, x, z, ry, ab, /^wand/.test(key) ? +key.split('.')[1] : undefined); continue; } const c = cos(ry), s = sin(ry); land.teile.forEach(([name, a, b, r, m], k) => { const n = hand[name] ?? name; if (DING[n]) f(`${key}.${k}`, n, x + a * c + b * s, z - a * s + b * c, ry + r, ab + m * MINUTE); }); } }
// Der Haufen rutscht an die nächste freie Stelle. Hängt nur am Stand der Welt. Neue Dinge meiden diese Stelle (boden), deshalb bleibt er dort liegen, solange das Ding steht
export function beiseite(w, pl) {
  const aus = new Map(), p = w.pl[pl], H = w.waste.filter(h => h.pl === pl); if (!p?.wuchs || !H.length) return aus; const L = []; stuecke(p, p.wuchs.D, (key, name, x, z, ry) => L.push([DING[name], x, z, cos(ry), sin(ry)]));
  for (const h of H) {
    const nah = L.filter(q => abs(q[1] - h.x) < 3 && abs(q[2] - h.z) < 3), frei = (x, z, l) => nah.every(q => luftBis(...q, x, z) >= l); if (frei(h.x, h.z, WUCHS.haufen)) continue; const a0 = hash2(h.id, 3, 41) * PI * 2;
    such: for (const l of [WUCHS.haufen, WUCHS.haufen * 0.65]) for (const r of [0.3, 0.55, 0.8, 1.05, 1.3, 1.6]) for (let k = 0; k < 12; k++) { const x = h.x + sin(a0 + k * PI / 6) * r, z = h.z + cos(a0 + k * PI / 6) * r, i = w.idx(x, z); if (w.occ[i] || w.wk[i] || w.moat[i] || w.nav.solid[i] || w.treeAt[i] >= 0 || !frei(x, z, l)) continue; aus.set(h.id, [x, z]); break such; }
  } return aus;
}

// ---------- Wo Leute stehen ----------
// Mußeplätze, Wartende, Arbeitsplätze und Wege der Betriebe außerhalb der Grundflächen, dazu Anger und Dorfplätze. Hängt nur an den Bauten, deshalb gemerkt bis zum nächsten Neubau
// M: Kachel → Punkte. F: Bahnen des Fuhrmanns als Kisten, so lang wie Ochse und Karren mit Anfahrt, denn er kommt von beiden Seiten (haltepunkt in fuhre.js)
const MERK = new WeakMap();
// Wo die Leute eines Betriebs nach dem Regiebuch außerhalb der Grundfläche stehen, sitzen und gehen: Plätze, Mittag, Tiere, Wegecken und alle dreißig Hundertstel ein Punkt dazwischen, örtlich
const WERK = new Map();
function werkplatz(p, b) {
  const key = p.bauweise + ':' + b.t, G = GEWERKE[key] || GEWERKE[b.t]; if (!G) return []; let L = WERK.get(key); if (L) return L; const [bw, bt] = BLD[b.t].s, S = (SPOTS[key] || SPOTS[b.t])?.door || [0, bt / 2 + 0.5]; L = [];
  const dazu = (x, z) => { if ((abs(x) > bw / 2 || abs(z) > bt / 2) && !L.some(q => hypot(q[0] - x, q[1] - z) < 0.15)) L.push([x, z]); };
  for (const R of [G, ...Object.values(G.rezept || {})]) {
    const ort = q => (q === 'tor' ? S : /^mittag\d*$/.test(q) ? R.mittag?.[+q.slice(6) || 0] : R.platz?.[q]); for (const q of [...Object.values(R.platz || {}), ...(R.mittag || []), ...Object.values(R.ziel || {}), ...(R.trog ? [R.trog] : [])]) dazu(q[0], q[1]);
    for (const k in R.weg || {}) { const [a, c] = k.split('>'), W = [ort(a), ...R.weg[k], ort(c)].filter(Boolean); for (let i = 1; i < W.length; i++) { const [x, z] = W[i - 1], [X, Z] = W[i], n = max(1, ceil(hypot(X - x, Z - z) / 0.3)); for (let j = 0; j <= n; j++) dazu(x + (X - x) * j / n, z + (Z - z) * j / n); } }
  }
  WERK.set(key, L); return L;
}
function plaetze(w, p, keep) {
  const alt = MERK.get(p), v = `${p.bver} ${keep.id} ${keep.rot}`; if (alt?.v === v) return alt; const M = new Map(), F = [], bahn = (x, z, a) => F.push(kiste(x, z, WUCHS.gleis, ACHSE + WUCHS.anfahrt, a)), dazu = (x, z) => { const i = w.inside(x, z, 1) ? w.idx(x, z) : -1; if (i >= 0) M.has(i) ? M.get(i).push(x, z) : M.set(i, [x, z]); };
  for (const b of w.blds) if (b.pl === p.id && b.prog >= 1 && !b.att) {
    const S = SPOTS[b.t] || {}, L = [...(S.work || []), ...(S.idle || []), ...(S.pile ? [S.pile] : []), ...werkplatz(p, b)]; for (const [, o] of PLATZ[p.bauweise + ':' + b.t] || PLATZ[b.t] || []) for (const q of o.p) if (q) L.push(q);
    const H = HALDE[b.t], R = b.rot * PI / 2, ochse = b.t === 'oxpost' ? ACHSE : 0; if (H) { L.push(...(H.lade || [])); for (const [x, z, a] of [...H.halt, ...(H.zweit || [])]) { const [X, Z] = w.toWorld(b, x, z); bahn(X - sin(a + R) * ochse, Z - cos(a + R) * ochse, a + R); } } // beim Posten steht dort der Ochse, sonst die Achse
    if (BLD[b.t].store === 'stock') for (const [x, z, a] of [[b.cx, b.z - 0.5, PI / 2], [b.cx, b.z + b.d + 0.5, PI / 2], [b.x - 0.5, b.cz, 0], [b.x + b.w + 0.5, b.cz, 0]]) bahn(x, z, a);
    for (const [x, z] of L) if (typeof x === 'number') { const [X, Z] = w.toWorld(b, x, z); if (fern(b, X, Z) > 0) dazu(X, Z); }
  }
  for (const [a, r] of ANGER.orte) for (const [e, f] of ANGER.p) dazu(...w.toWorld(keep, sin(a) * r + e, cos(a) * r + f));
  for (const [x, z] of viertel(w, p, keep, w.toWorld(keep, ...SPOTS.keep.door)).platz) for (const [e, f] of DORFPLATZ.p) dazu(x + e, z + f);
  const neu = { v, M, F }; MERK.set(p, neu); return neu;
}

// ---------- Darf hier etwas stehen? ----------
const kacheln = (w, name, x, z, ry, tu) => { const D = DING[name] || LAND[name], c = cos(ry), s = sin(ry), K = [], n = max(1, ceil(D.b * 2 / 0.45)), m = max(1, ceil(D.t * 2 / 0.45)), ub = D.b + 0.06, ut = D.t + 0.06; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = -ub + 2 * ub * i / n, e = -ut + 2 * ut * j / m, X = x + a * c + e * s, Z = z - a * s + e * c, k = w.idx(X, Z); if (!K.includes(k)) K.push(k); tu?.(X, Z); } return K; };
const schmal = name => (DING[name] || LAND[name]).t <= WUCHS.schmal, tiefer = (w, K, wie) => K.some(i => (w.pfad[i] || 0) > wie);
const amWall = (w, K) => K.some(i => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (w.wk[i + b * w.N + a]) return true; return false; }); // am Fuß der Mauer und unter dem Wehrgang
function boden(w, p, B, { M, F }) {
  const N = w.N, trocken = i => { const x = i % N, z = (i / N) | 0; for (let b = -WUCHS.wasser; b <= WUCHS.wasser; b++) for (let a = -WUCHS.wasser; a <= WUCHS.wasser; a++) if (NASS.has(w.map.ter[(z + b) * N + x + a])) return false; return true; };
  const ruhig = (i, baum) => !w.occ[i] && !w.wk[i] && !w.moat[i] && !w.pitch[i] && !w.map.dep[i] && !w.schutt?.[i] && !HART.has(w.map.ter[i]) && (baum || w.treeAt[i] < 0) && !w.nav.solid[i] && trocken(i);
  let stumpf = null; // Kachel → Baum. Ist einer gefällt, weiß treeAt nichts mehr von ihm, im Bild bleibt der Stumpf. Auch ein lebender Stamm gleich nebenan zählt, sonst steckt das Ding nach dem Fällen darin
  const amStamm = (D, K, x, z, c, s, baum) => { if (!stumpf) { stumpf = new Map(); for (const t of w.trees) if (t.st === 2) { const i = w.idx(t.x, t.z); if (w.treeAt[i] < 0) stumpf.set(i, t); } } for (const i of K) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const j = i + b * N + a, t = stumpf.get(j) || (!baum && w.trees[w.treeAt[j]]); if (t && luftBis(D, x, z, c, s, t.x, t.z) < WUCHS.stamm) return true; } return false; };
  let haufen = null; const unrat = () => { if (!haufen) { const V = beiseite(w, p.id); haufen = w.waste.map(h => V.get(h.id) || [h.x, h.z]); } return haufen; };
  return (name, x, z, ry, baum, steht) => { // darf es hier stehen? steht: Es steht schon da und verträgt mehr
    const D = DING[name] || LAND[name], c = cos(ry), s = sin(ry), y = []; if (!w.inside(x, z, 4)) return false; const K = kacheln(w, name, x, z, ry, (X, Z) => y.push(w.hAt(X, Z))), S = steht ? WUCHS.raeumt : WUCHS.neu;
    if (!K.every(i => ruhig(i, baum)) || tiefer(w, K, S[+schmal(name)]) || (!steht && K.some(i => w.trail[i] > 90))) return false;
    if (!steht && !D.stamm && amStamm(D, K, x, z, c, s, baum)) return false;
    if (!steht && unrat().some(h => luftBis(D, x, z, c, s, h[0], h[1]) < WUCHS.haufen + 0.03)) return false; // was steht, bleibt: Kommt der Haufen später, weicht er im Bild
    if (max(...y) - min(...y) > (LAND[name] ? WUCHS.hangland : WUCHS.hang) + (steht ? 0.1 : 0)) return false;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const L = M.get(w.idx(x, z) + b * N + a); if (L) for (let i = 0; i < L.length; i += 2) { const dx = L[i] - x, dz = L[i + 1] - z, u = max(0, abs(dx * c - dz * s) - D.b), v = max(0, abs(dx * s + dz * c) - D.t); if (hypot(u, v) < WUCHS.musse) return false; } }
    if (F.length) { const o = kiste(x, z, D.b, D.t, ry); if (F.some(f => abs(f.x - x) < 5 && abs(f.z - z) < 5 && schneidet(o, f, 0))) return false; }
    const r = hypot(D.b, D.t); for (const b of B) {
      if (abs(b.cx - x) > 9 + b.w || abs(b.cz - z) > 9 + b.d) continue; const f = fern(b, x, z); if (f > 9) continue; const d = BLD[b.t]; if (b.t === 'keep' && f < WUCHS.burg) return false; if (b.prog < 1 && f - r < WUCHS.bau) return false; if (b.gate && f < WUCHS.tor) return false; if (d.cat === 'castle' && b.w * b.d > 1 && f - min(D.b, D.t) < WUCHS.wehr) return false;
      const T = w.door(b), dx = T[0] - x, dz = T[1] - z, u = max(0, abs(dx * c - dz * s) - D.b), v = max(0, abs(dx * s + dz * c) - D.t); if (hypot(u, v) < WUCHS.tuer - (LAND[name] ? 0 : 0.6) || hypot(dx, dz) < WUCHS.tuer) return false;
      const vx = b.cx + (T[0] - b.cx) * 1.6 - x, vz = b.cz + (T[1] - b.cz) * 1.6 - z; if (hypot(vx, vz) < 1.3) return false; // auch der Schritt vor der Tür bleibt frei
    }
    return !amWall(w, K);
  };
}

// Stellen an einer Seite des Hauses, dicht an der Grundfläche. seite: 0 vorn (Tür), 1 rechts, 2 hinten, 3 links, örtlich gedacht. Vorderseite des Dings nach außen
// Zuerst die ruhigen Wände: Jede Haustür in der Nähe bringt Leute vorbei. Gezählt werden nur Bauten, die schon standen, sonst zöge mit jedem neuen Nachbarn der Holzstoß um
// weit: Geht um das Haus schon ein Pfad, darf es auch jenseits davon stehen, so viele Kacheln von der Wand, der Reihe nach
function anWand(b, name, seiten, saat, tueren, luft = 0.08, weit = []) {
  const D = DING[name] || LAND[name], L = [], W = b.rot & 1 ? b.d : b.w, T = b.rot & 1 ? b.w : b.d; let nr = 0;
  for (let fort = 0; fort <= weit.length; fort++) for (const s of seiten) { const quer = s & 1, lang = (quer ? T : W) / 2, tief = (quer ? W : T) / 2 + D.t + (fort ? weit[fort - 1] : luft), ry = [0, H, PI, -H][s], u0 = max(0, lang - D.b - 0.1), n = max(1, floor(u0 * 2 / 0.7)); for (let i = 0; i <= n; i++) { const u = -u0 + 2 * u0 * i / n, x = quer ? (s === 1 ? tief : -tief) : u, z = quer ? u : s === 0 ? tief : -tief; L.push([x, z, ry, fort * 9 + seiten.indexOf(s) * 0.45 + hash2(saat, nr++, 611)]); } }
  const c = cos(b.rot * H), e = sin(b.rot * H); const nah = tueren.filter(t => t[2] <= b.id && abs(t[0] - b.cx) < 20 && abs(t[1] - b.cz) < 20); for (const q of L) { const X = b.cx + q[0] * c + q[1] * e, Z = b.cz - q[0] * e + q[1] * c; for (const t of nah) { const d = hypot(t[0] - X, t[1] - Z); if (d < WUCHS.laut) q[3] += (1 - d / WUCHS.laut) * 0.8; } } return L.sort((a, q) => a[3] - q[3]).map(([x, z, ry], i) => [b.cx + x * c + z * e, b.cz - x * e + z * c, ry + b.rot * H + (hash2(saat, i, 97) - 0.5) * 0.1]);
}
// Ringsum eine Mitte, mit der Vorderseite zu ihr (dreh: davon weg)
const rings = (x, z, R, saat, dreh = 0) => R.flatMap((r, k) => Array.from({ length: 10 }, (_, i) => { const a = (i + hash2(saat, k, 53)) * PI / 5, v = hash2(saat, i + k * 10, 59); return [x + sin(a) * r, z + cos(a) * r, a + PI + dreh, k * 0.5 + v]; })).sort((a, b) => a[3] - b[3]);

// Zwischen zwei Nachbarn. dx, dz: Luft zwischen ihnen je Richtung, negativ = sie liegen auf gleicher Höhe
const zurTuer = (e, quer, zu) => (e.rot & 3) === (quer ? (zu > 0 ? 1 : 3) : zu > 0 ? 0 : 2); // zeigt die Tür dorthin? rot 0 = Tür nach +z, 1 = nach +x
function paar(a, b, dx, dz) { const quer = dx > dz, [u, v] = quer ? (a.x < b.x ? [a, b] : [b, a]) : a.z < b.z ? [a, b] : [b, a]; return { quer, u, v, m: quer ? (u.x + u.w + v.x) / 2 : (u.z + u.d + v.z) / 2, e0: quer ? max(a.z, b.z) : max(a.x, b.x), e1: quer ? min(a.z + a.d, b.z + b.d) : min(a.x + a.w, b.x + b.w), ort: (g, q) => (quer ? [g, q] : [q, g]) }; } // g quer zur Lücke, q an ihr entlang
function zwischen(a, b, dx, dz) { const { quer, m, e0, e1, ort } = paar(a, b, dx, dz), q = (e0 + e1) / 2; if (max(dx, dz) < 1.2) return []; return [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1].flatMap(d => [[...ort(m, q + d), quer ? 0 : H], ...(max(dx, dz) > 2 ? [[...ort(m, q + d), quer ? H : 0]] : [])]); }
// Zaun, Stellen als [x, z, Drehung, setzt an einer Hausecke an]: erst auf der Grenze zwischen den Häusern, mit einem Durchgang. Ist es dort zu eng, zu ausgetreten oder liegt eine Tür an, dann in der Flucht der Rückwände quer über die Lücke, sonst an den Enden der Häuserzeile
function zaunplaetze(a, b, dx, dz) {
  const { quer, u, v, m, e0, e1, ort } = paar(a, b, dx, dz), l = DING.zaunstueck.b * 2, S = [], dreh = i => (hash2(a.id, b.id + i, 71) - 0.5) * 0.07;
  if (e1 - e0 > 1 && max(dx, dz) >= 0.9 && !zurTuer(u, quer, 1) && !zurTuer(v, quer, -1)) { const n = max(1, floor((e1 - e0 + 0.3) / l)), auf = n > 2 ? floor(wurf(b, 'zaun', a.id) * n) : -1; for (let k = 0; k < n; k++) if (k !== auf) S.push([...ort(m, (e0 + e1) / 2 + (k - (n - 1) / 2) * l), (quer ? H : 0) + dreh(k), false]); }
  for (const e of [u, v]) { // Rückwand: gegenüber der Tür. Der Zaun setzt an der Hausecke an und läuft in ihrer Flucht weiter, zuerst zum Nachbarn hin
    const r = e.rot & 3, laengs = r & 1, hin = r === 0 || r === 1 ? -1 : 1, c = laengs ? e.cx : e.cz, h = (laengs ? e.w : e.d) / 2, q = c + hin * (h - 0.12), o = laengs ? e.cz : e.cx, half = (laengs ? e.d : e.w) / 2, f = e === u ? b === u ? a : b : e === a ? b : a, zu = Math.sign((laengs ? f.cz : f.cx) - o) || 1;
    for (const s of [zu, -zu]) for (let k = 0; k < 2; k++) { const g = o + s * (half + 0.1 + l * (k + 0.5)); S.push([...(laengs ? [q, g] : [g, q]), (laengs ? H : 0) + dreh(k + 3), !k]); }
  } return S;
}

// ---------- Die Wünsche eines Dorfs ----------
// D: was schon steht. Ein Zaunstück sucht den Anschluss an die anderen seiner Gruppe. mit(q): eine dieser Stellen muss auch noch frei sein, sonst wird q nichts (null = egal). haelt(x, z): Steht es dort noch gut, wenn um es herum etwas verschwunden ist?
function wuensche(w, p, B, D) {
  const L = [], hand = PARTEI[p.bauweise] || {}, seit = b => (b.born >= 0 ? b.born : -MINUTE * (WUCHS.alt[0] + (WUCHS.alt[1] - WUCHS.alt[0]) * wurf(b, 'wand', 77))), von = (...b) => max(...b.map(seit));
  const will = (key, name, ab, C, o) => { const n = hand[name] ?? name; if (n && DING[n]) L.push({ key, name: n, ab, C: () => C(n), ...o }); }; // C(name): Stellen der Reihe nach, die beste zuerst
  const tueren = B.map(b => [...w.door(b), b.id]), fertig = B.filter(b => b.pl === p.id && b.prog >= 1 && !b.att), haus = fertig.filter(b => b.t === 'house'), R = REGELN, zaeune = new Map(), leinen = new Map(), nachbar = new Set(), n = (M, b) => M.get(b.id) || 0, plus = (M, ...b) => b.forEach(b => M.set(b.id, n(M, b) + 1));
  // 1 und 2: zwei Nachbarn. Die älteren Paare zuerst, damit ein neues Haus keinem den Zaun nimmt
  for (let j = 1; j < haus.length; j++) for (let i = 0; i < j; i++) {
    const a = haus[i], b = haus[j], dx = max(b.x - a.x - a.w, a.x - b.x - b.w), dz = max(b.z - a.z - a.d, a.z - b.z - b.d), luft = hypot(max(0, dx), max(0, dz)); if (luft < 7) nachbar.add(a.id).add(b.id); if (luft > R.leine.luft) continue; const key = `${a.id}-${b.id}`, ab = von(a, b);
    if (!n(leinen, a) && !n(leinen, b) && wurf(a, 'leine', b.id) < R.leine.anteil) { plus(leinen, a, b); will(`leine${key}`, 'waescheleine', ab + MINUTE * R.leine.ab, m => [...zwischen(a, b, dx, dz), ...anWand(b, m, [2, 1, 3], b.id * 23, tueren, 0.5, R.leine.weit), ...anWand(a, m, [2, 1, 3], a.id * 23, tueren, 0.5, R.leine.weit)]); }
    if (luft > R.zaun.luft || n(zaeune, a) >= R.zaun.jeHaus || n(zaeune, b) >= R.zaun.jeHaus || !wachse(a, 'zaun', b.id)) continue; plus(zaeune, a, b);
    const Z = `zaun${key}`, da = () => Array.from({ length: R.zaun.zahl }, (_, k) => D[`${Z}.${k}`]).filter(Boolean), amHaus = (x, z) => min(fern(a, x, z), fern(b, x, z)); let S = null; const stellen = () => S ||= zaunplaetze(a, b, dx, dz), weit = (q, x, z) => hypot(q[0] - x, q[1] - z), kette = DING.zaunstueck.b * 4 + 0.1; // kette: höchstens ein Durchgang dazwischen
    for (let k = 0; k < R.zaun.zahl; k++) if (!k || da().length) will(`${Z}.${k}`, 'zaunstueck', ab + MINUTE * (R.zaun.ab + k * R.zaun.je), () => { const E = da(), an = q => min(...E.map(e => weit(q, e[1], e[2]))); return E.length ? stellen().filter(q => an(q) <= kette).sort((x, y) => an(x) - an(y)) : k ? [] : stellen().filter(q => amHaus(q[0], q[1]) <= R.zaun.nah); }, { gruppe: Z, mit: q => (q[3] || da().length ? null : stellen().filter(e => e !== q && weit(q, e[0], e[1]) <= kette)), haelt: (x, z) => amHaus(x, z) <= R.zaun.ecke || da().length > 1 }); // erst das eine Stück, dann das nächste daran. Allein steht es höchstens an einer Hausecke, nie in der Wiese
  }
  // 3 und 4: am einzelnen Haus
  for (const b of haus) {
    const allein = !nachbar.has(b.id), S = R.wand[allein ? 'frei' : 'eng'], V = S[floor(wurf(b, 'wand', 50) * S.length)]; V.forEach((name, k) => { if (wachse(b, 'wand', k)) will(`wand${b.id}.${k}`, name, seit(b) + MINUTE * R.wand.ab[k] * (0.8 + 0.4 * wurf(b, 'wand', 60 + k)), n => anWand(b, n, wurf(b, 'wand', 40 + k) < 0.5 ? [2, 1, 3] : [2, 3, 1], b.id * 7 + k, tueren, 0.08, [1.3, 2.3]), { rest: k }); });
    if (wachse(b, 'garten', 0)) { const l = wurf(b, 'garten', 30) < 0.5 ? 'garten' : 'garten2', S = wurf(b, 'garten', 40) < 0.5 ? [2, 1, 3] : [2, 3, 1], C = n => anWand(b, n, S, b.id * 11, tueren, 0.12, [1.35, 2.4, 3.6]); L.push({ key: `garten${b.id}`, name: l, ab: seit(b) + MINUTE * R.garten.ab * (0.8 + 0.4 * wurf(b, 'garten', 60)), C: () => C(l), sonst: ['beet', () => C('beet')] }); }
    if (wachse(b, 'garten', 9) && !bankAm(w, b)) will(`bank${b.id}`, 'bank', seit(b) + MINUTE * R.garten.bank, n => anWand(b, n, [1, 3], b.id * 13, tueren));
  }
  // 5: am Brunnen. 8: großer Baum am Platz
  const nah = (b, weit, zahl) => haus.filter(q => q !== b && fern(q, b.cx, b.cz) - b.w / 2 <= weit).map(seit).sort((x, y) => x - y)[zahl - 1], baeume = new Set(); // seit wann stehen so viele Häuser ringsum
  for (const b of fertig) if (b.t === 'well' || b.t === 'fountain') { const T = nah(b, R.brunnen.haus, R.brunnen.zahl); if (T === undefined) continue; const ab = max(T, seit(b)), r = b.w / 2; will(`brunnen${b.id}.0`, 'trog', ab + MINUTE * R.brunnen.ab[0], () => rings(b.cx, b.cz, [r + 0.55, r + 1, r + 1.6], b.id)); will(`brunnen${b.id}.1`, 'bank', ab + MINUTE * R.brunnen.ab[1], () => rings(b.cx, b.cz, [r + 1.2, r + 1.8, r + 2.5, r + 3.2], b.id + 1)); }
  for (const b of [...fertig.filter(b => R.baum.ort.includes(b.t)), ...haus]) { // erst am Platz, dann am Haus
    if (baeume.size > haus.length / R.baum.je) break; const T = b.t === 'house' ? nah(b, R.baum.haus, 1) : nah(b, R.baum.haus, 2); if (T === undefined || !wachse(b, 'baum', 0)) continue; let best = null, bd = b.t === 'house' ? R.baum.hof : R.baum.weit; const N = w.N, weit = ceil(bd), k = w.bld(p.keep);
    for (let z = max(2, floor(b.cz) - weit); z <= min(N - 3, b.cz + weit); z++) for (let x = max(2, floor(b.cx) - weit); x <= min(N - 3, b.cx + weit); x++) { const j = w.treeAt[z * N + x]; if (j < 0) continue; const t = w.trees[j], d = hypot(t.x - b.cx, t.z - b.cz); if (t.g >= 0.85 && t.st === 0 && d < bd && !baeume.has(j) && fern(k, t.x, t.z) > WUCHS.burg) { bd = d; best = j; } }
    if (best === null) continue; baeume.add(best); const t = w.trees[best], burg = atan2(k.cx - t.x, k.cz - t.z), zu = atan2(b.cx - t.x, b.cz - t.z), frei = a => [0, 1.5, -1.5].every(v => abs(atan2(sin(a - burg - v), cos(a - burg - v))) > 0.75); // dort lehnt schon jemand (LAUFEND.baum in musse.js)
    will(`baum${b.id}`, 'bank', max(T, seit(b)) + MINUTE * R.baum.ab, () => [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2].map(v => zu + v).filter(frei).map(a => [t.x + sin(a) * 0.62, t.z + cos(a) * 0.62, a]), { baum: 1, an: [t.x, t.z] });
  }
  // 6: Viehhof. 7: Betrieb und Fuhre
  const arbeitet = b => { let n = 0; for (const M of [b.madeW, b.made, ...(b.hist4 || [])]) for (const g in M) n += M[g]; return n > 0; }, werkt = [];
  for (const b of fertig) {
    if (R.hof.stall.includes(b.t)) (R.hof.ding[b.t] || R.hof.ding.default).forEach((name, k) => { if (k === 0 || wachse(b, 'hof', k)) will(`hof${b.id}.${k}`, name, seit(b) + MINUTE * R.hof.ab[k], n => anWand(b, n, [2, 1, 3], b.id * 17 + k, tueren, 0.12, [1.3, 2.3])); });
    const V = R.werk.ding[b.t]; if (V && (b.t === 'inn' ? b.ws?.length : arbeitet(b))) { werkt.push(b); V.forEach((name, k) => { if (k === 0 || wachse(b, 'werk', k)) will(`werk${b.id}.${k}`, name, seit(b) + MINUTE * R.werk.ab[k], n => anWand(b, n, wurf(b, 'werk', 40) < 0.5 ? [1, 3, 2] : [3, 1, 2], b.id * 19 + (k >> 1), tueren, 0.08, [1.3, 2.3])); }); }
  }
  for (const s of fertig) if (R.werk.lager.includes(s.t)) {
    const q = werkt.map(b => [hypot(b.cx - s.cx, b.cz - s.cz), b]).filter(e => e[0] <= R.werk.weit).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id)[0]?.[1]; if (!q || !wachse(s, 'werk', q.id)) continue; const A = w.door(s), Z = w.door(q), a = atan2(Z[0] - A[0], Z[1] - A[1]);
    will(`karren${s.id}`, 'karren', von(s, q) + MINUTE * R.werk.karren, () => [0.5, 0.38, 0.62, 0.26, 0.74].flatMap(f => [1.5, -1.5, 2.3, -2.3].map(e => [A[0] + (Z[0] - A[0]) * f + cos(a) * e, A[1] + (Z[1] - A[1]) * f - sin(a) * e, a + H + (hash2(s.id, q.id, 5) - 0.5) * 0.7])));
  }
  return L;
}

// ---------- Lage ----------
// Dieselbe Lage, nach der sich die Leute richten (p.musse.l). Armut und Hunger zeigen sich erst, wenn sie anhalten (WUCHS.traege), und gehen ebenso langsam: Wer baut, hat alle Augenblicke kein Holz
const mangel = { arm: (w, p) => p.goods.wood < ARM.holz || p.gold < ARM.gold, hunger: (w, p) => !!((p.musse?.l || 0) & LAGE.hunger) }, jahr = w => (w.t + (w.opt.start || 0)) % SEASON;
export function lageVon(w, p) { const l = p.musse?.l || 0, x = w.flags.wx || {}, winter = w.time().season === 3, G = p.wuchs?.l; return { winter, spaet: winter && jahr(w) > SEASON / 2, nass: !!(l & (LAGE.regen | LAGE.schnee)) || ((x.k === 'rain' || x.k === 'storm' || x.k === 'snow') && x.a > 0.4), hunger: !!G?.hunger[0], arm: !!G?.arm[0], gefahr: !!(l & LAGE.gefahr) }; }
// Kein Ding wechselt zugleich mit den anderen: h (0 bis 1) sagt, wann es innerhalb von WUCHS.nach an der Reihe ist
function gilt(w, G, S, k, h) { const n = WUCHS.nach * MINUTE * h; if (G[k]) return (w.t >= G[k][2] + n) === !!G[k][0]; if (k === 'winter') return S.winter ? jahr(w) >= n / 2 : w.time().season === 0 && jahr(w) < n / 2; return S[k]; }
function jetzt(w, q, S, G) { // null: das Ding steht gerade nicht da
  let n = q.name; const h = hash2(floor(q.x * 2), floor(q.z * 2), 19); if (S.spaet && q.rest === 1 && n === 'holzstoss' && jahr(w) > SEASON / 2 + WUCHS.nach * MINUTE * h) return null; // im späten Winter geht das Holz zur Neige
  for (const k in LAGEN) if (n in LAGEN[k] && gilt(w, G, S, k, h)) { n = LAGEN[k][n]; if (n === 'luecke') n = hash2(floor(q.x * 2), floor(q.z * 2), 7) < 1 / 3 ? '' : 'zaunstueck'; if (!n) return null; } return n;
}

// ---------- Schritt für Schritt ----------
const NEU = () => ({ v: 0, D: {}, W: {}, l: { arm: [0, 0, -1e9], hunger: [0, 0, -1e9] } }), rund = v => Math.round(v * 1000) / 1000;
// alles: das Dorf stand schon, bevor die Partie davon wusste (Beginn, alter Spielstand). Dann entsteht es auf einmal, sonst höchstens eine Sache je Schritt
function schritt(w, p, keep, G, alles) {
  const T = w.t, B = w.blds.filter(b => b && !b.gone && !b.att && (b.pl === p.id || hypot(b.cx - keep.cx, b.cz - keep.cz) < 60)).sort((a, b) => a.id - b.id), M = plaetze(w, p, keep), { D, W } = G, frei = boden(w, p, B, M), L = wuensche(w, p, B, D), soll = new Map(L.map(q => [q.key, q])), neu = B.filter(b => b.id > G.v), runde = (T / WUCHS.schritt) | 0; if (neu.length) G.v = B.at(-1).id;
  for (const k in mangel) { const l = G.l[k], voll = WUCHS.traege[k] * MINUTE; l[1] = max(0, min(voll, l[1] + (mangel[k](w, p) ? 1 : -2) * WUCHS.schritt)); if (l[0] ? l[1] === 0 : l[1] === voll) { l[0] = 1 - l[0]; l[2] = T; } }
  let nr = 0; const kisten = []; for (const key in D) {
    const [name, x, z, ry] = D[key], q = soll.get(key); if (!q || (q.an && hypot(q.an[0] - x, q.an[1] - z) > 1)) { delete D[key]; continue; } // Haus weg, Baum gefällt, Arbeit eingestellt
    const K = kacheln(w, name, x, z, ry), rest = q.haelt && T - D[key][4] > WUCHS.rest * MINUTE && !q.haelt(x, z); if (!rest && !weicht(w, { K }) && !amWall(w, K) /* dort stehen gleich die Maurer mit ihrem Gerüst */ && !tiefer(w, K, WUCHS.raeumt[+schmal(name)]) && (((nr++ + runde) % 8 && !neu.some(b => fern(b, x, z) < 6)) || frei(name, x, z, ry, q.baum, true))) { const e = DING[name] || LAND[name], o = kiste(x, z, e.b, e.t, ry); o.gruppe = q.gruppe; kisten.push(o); continue; }
    const mal = (W[key]?.[3] || 0) + 1; W[key] = [T + MINUTE * (mal > 1 ? WUCHS.wieder[1] : WUCHS.wieder[0]), x, z, mal]; delete D[key]; // verbaut, zertreten oder der letzte Rest eines Zauns: frühestens nach Minuten anderswo
  }
  for (const key in W) if (!soll.has(key) && !w.bld(+/\d+/.exec(key)[0])) delete W[key]; // ruht nur die Arbeit, bleibt gemerkt, wo es schon einmal weichen musste
  const offen = L.filter(q => q.ab <= T && !D[q.key] && !(W[q.key]?.[0] > T)).sort((a, b) => (W[a.key] ? 1 : 0) - (W[b.key] ? 1 : 0) || a.ab - b.ab || (a.key < b.key ? -1 : 1)); // das Älteste zuerst: Neues verdrängt nie, was schon steht
  for (const q of offen) {
    if (kisten.length >= WUCHS.jeBurg) break; const alt = W[q.key], schon = new Map(), eng = r => (q.gruppe && r.gruppe === q.gruppe ? -0.12 : 0.14);
    const geht = (name, c) => { let o = schon.get(c); if (o !== undefined) return o; const [x, z, ry] = c; o = null; if (!(alt?.[3] && hypot(x - alt[1], z - alt[2]) < (LAND[name] ? 2.4 : 0.9)) && frei(name, x, z, ry, q.baum)) { const e = DING[name] || LAND[name]; o = kiste(x, z, e.b, e.t, ry); o.gruppe = q.gruppe; if (kisten.some(r => schneidet(o, r, eng(r)))) o = null; } schon.set(c, o); return o; };
    const passt = (name, c) => { const o = geht(name, c); if (!o) return false; const M = q.mit?.(c); if (M && !M.some(e => { const r = geht(name, e); return r && !schneidet(o, r, eng(r)); })) return false; kisten.push(o); return true; };
    let da = null; for (const [name, C] of [[q.name, () => q.C(q.name)], ...(q.sonst ? [q.sonst] : [])]) { const c = C().find(c => passt(name, c)); if (c) { da = D[q.key] = [name, rund(c[0]), rund(c[1]), rund(c[2]), alles ? Math.round(q.ab) : T]; break; } }
    if (!da) W[q.key] = [T + MINUTE * WUCHS.sucht, alt?.[1] || 0, alt?.[2] || 0, alt?.[3] || 0]; if (!alles) break;
  }
}
const burgVon = (w, p) => p && p.alive !== false && w.pfad && w.bld(p.keep);
export function tickWuchs(w) { for (const p of w.pl) if ((w.t + p.id * 7) % WUCHS.schritt === 13) { const k = burgVon(w, p); if (!k) { if (p.wuchs) delete p.wuchs; continue; } const neu = !p.wuchs; if (neu) p.wuchs = NEU(); schritt(w, p, k, p.wuchs, neu); } }

export function plane(w, pl) {
  const p = w.pl[pl], keep = burgVon(w, p); if (!keep) return []; let G = p.wuchs; if (!G) schritt(w, p, keep, G = NEU(), true); const T = w.t, S = lageVon(w, p), aus = [];
  const stell = (key, name, x, z, ry, ab, rest) => { const n = ab <= T && jetzt(w, { name, x, z, rest }, S, G.l); if (!n) return; const K = kacheln(w, n, x, z, ry); if (!weicht(w, { K })) aus.push({ key, name: n, x, z, ry, ab, K }); };
  stuecke(p, G.D, stell); return aus;
}
