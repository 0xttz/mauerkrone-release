// Hofpläne (js/data/kern.js) in die Welt legen. Rein, ohne Zufall. Vor dem ersten Takt: Hauptburg drehen und ausbauen, Startlager umstellen, in Belagerungen den ganzen Hof hinstellen.
// Später sucht sich der Rechner seine Bauplätze danach aus. Spieler ohne Burgherrn und die Parteien mit eigener Hauptburg merken von alldem nichts.
//   einrichten(w, pl, id, rot, { frei, ganz }?)   id = Burgplan, rot = seine Drehung, frei(i) = Kachel nicht vom Burgplan verlangt (sonst wie gezeichnet), ganz = Belagerung: eigener Hof, Hauptburg ausgebaut
//   hofBauen(w, pl, id, rot) -> [Typen ohne Platz]   Hof einer Belagerung. Mehr Häuser heißt nicht mehr Leute: In eine belagerte Burg zieht niemand, was über BETTEN hinausgeht, steht leer (p.leer)
//   wunsch(w, p, t) -> { an: [[x, z]…], starr } | null   wohin der Rechner t am liebsten stellt
import { BLD } from '../data/buildings.js';
import { CASTLES } from '../data/castles.js';
import { HOEFE, BURGHOEFE, STUFE } from '../data/kern.js';
import { SPOTS } from '../data/spots/index.js';
import { houseCap } from './people.js';
import { readPlan } from './castleplan.js';
import { rotPt } from './world.js';

const { min, max, abs, floor } = Math, LAGER = ['stock', 'granary', 'armoury'], WEIT = 44, BETTEN = 24;
const NAH = []; for (let z = -9; z <= 9; z++) for (let x = -9; x <= 9; x++) NAH.push([x, z]); NAH.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || abs(a[0]) - abs(b[0]) || a[1] - b[1] || a[0] - b[0]); // Ausweichplätze, der nächste zuerst
const herr = (w, pl, id) => CASTLES[id]?.lord || w.pl[pl]?.lord;
// Hofplan einer Burg. Links und rechts werden vertauscht, wenn die Leute dann vom Tor zu Lager und Speicher kürzer laufen
const spiegel = H => { const q = L => L.map(([t, x, z, r = 0, ...o]) => [t, 1 - x - (r & 1 ? BLD[t].s[1] : BLD[t].s[0]), z, r & 1 ? 4 - r : r, ...o]); return { ...H, dreh: H.dreh & 1 ? 4 - H.dreh : H.dreh, lager: q(H.lager), plan: Object.fromEntries(Object.entries(H.plan).map(([t, L]) => [t, L.map(([x, z]) => [-x, z])])) }; };
const MERK = new Map();
// Der gezeichnete Plan zu Fuß: zu = hier geht niemand durch (Mauern, Türme, Hauptburg), weg = Schritte von draußen durch die Tore bis zu dieser Kachel
function netz(P) {
  if (P.netz) return P.netz; const { M, at } = P, zu = new Uint8Array(M * M), weg = new Int16Array(M * M).fill(-1), q = []; for (const i of P.lay.keys()) zu[i] = 1; for (let z = -4; z <= 4; z++) for (let x = -4; x <= 4; x++) zu[at(x, z)] = 1;
  for (const b of P.blds) if (BLD[b.t].walk !== 'open' && b.t !== 'bridge') for (let z = b.z; z < b.z + b.d; z++) for (let x = b.x; x < b.x + b.w; x++) zu[at(x, z)] = 1;
  for (const b of P.blds) if (BLD[b.t].gate) for (const [x, z] of BLD[b.t].gate.pass) { const [u, v] = rotPt(x + 0.5 - BLD[b.t].s[0] / 2, z + 0.5 - BLD[b.t].s[1] / 2, b.rot); zu[at(floor(b.x + b.w / 2 + u), floor(b.z + b.d / 2 + v))] = 0; }
  for (let i = 0; i < M * M; i++) if (P.lab[i] === P.out) { weg[i] = 0; q.push(i); } for (let h = 0; h < q.length; h++) { const i = q[h], x = i % M; for (const j of [x < M - 1 ? i + 1 : -1, x > 0 ? i - 1 : -1, i + M < M * M ? i + M : -1, i - M]) if (j >= 0 && weg[j] < 0 && !zu[j]) { weg[j] = weg[i] + 1; q.push(j); } } return (P.netz = { zu, weg });
}
// Fußweg vom Tor zu erstem Lager und Speicher
function laufweg(P, H) {
  const { weg } = netz(P), zur = t => { const [, x, z, r = 0] = H.lager.find(q => q[0] === t), s = BLD[t].s, o = SPOTS[t].door, [u, v] = rotPt(o[0], o[1], r), X = floor(x + (r & 1 ? s[1] : s[0]) / 2 + u), Z = floor(z + (r & 1 ? s[0] : s[1]) / 2 + v), d = abs(X) < P.Q && abs(Z) < P.Q ? weg[P.at(X, Z)] : -1; return d < 0 ? 200 : d; }; return zur('stock') + zur('granary') * 0.7;
}
// Führt der Weg von der Tür geradeaus zum Feuer? In der Motte steht ringsum ein enger Zaun, dort geht es nur nach vorn
const offen = (P, r) => [5, 6, 7, 8].every(k => { const [x, z] = rotPt(0, k, r); return !netz(P).zu[P.at(x, z)]; });
export function hofplan(id, lord, ganz) {
  const k = id + '/' + lord + (ganz ? '!' : ''); let H = MERK.get(k); if (H !== undefined) return H; H = HOEFE[lord] || null; const P = H && readPlan(id);
  if (H && ganz && BURGHOEFE[id]) H = { ...H, ...BURGHOEFE[id] }; else if (P) { const S = spiegel(H); if (laufweg(P, S) < laufweg(P, H)) H = S; H = { ...H, dreh: [H.dreh, 0, 3, 1, 2].find(r => offen(P, r)) ?? H.dreh }; } MERK.set(k, H); return H;
}
// Rechteck aus dem Hofplan nach Welt: [x, z, rot], K = Hauptburg, R = Drehung der Burg
function rechteck(w, K, R, [t, x, z, r = 0]) { const [a, b] = w.dims(t, r), [p, q] = rotPt(x, z, R), [e, f] = rotPt(x + a - 1, z + b - 1, R); return [K.x + 4 + min(p, e), K.z + 4 + min(q, f), (r + R) & 3]; }
const punkt = (K, R, [x, z]) => { const [a, b] = rotPt(x, z, R); return [K.x + 4.5 + a, K.z + 4.5 + b]; };
const tuer = (w, t, x, z, r) => { const [a, b] = w.dims(t, r), o = SPOTS[t]?.door || [0, BLD[t].s[1] / 2 + 0.5], [p, q] = rotPt(o[0], o[1], r); return [x + a / 2 + p, z + b / 2 + q]; };
// Was der gezeichnete Burgplan braucht: Mauern, Türme, Treppen, dazu die Gassen hinter Toren und vor Treppen
function verlangt(w, K, R, id) {
  const P = readPlan(id), S = new Set(), auf = (x, z) => { const [a, b] = rotPt(x, z, R); S.add(w.idx(K.x + 4 + a, K.z + 4 + b)); }; if (!P) return S;
  for (const s of P.lay.keys()) auf(s % P.M - P.Q, floor(s / P.M) - P.Q);
  for (const b of P.blds) { const V = BLD[b.t].gate ? 6 : b.t === 'stairs' ? 2 : 0; for (let z = b.z - (b.rot & 1 ? 0 : V); z < b.z + b.d + (b.rot & 1 ? 0 : V); z++) for (let x = b.x - (b.rot & 1 ? V : 0); x < b.x + b.w + (b.rot & 1 ? V : 0); x++) auf(x, z); } return S;
}

// ---------- Hauptburg ----------
function drehe(w, p, K, rot) {
  const d = (rot - K.rot) & 3; if (!d) return; K.rot = rot; p.bver++; K._dv = -1; K._tp = null; // Tür und Antritte neu suchen. Die Plätze am Feuer merkt sich js/sim/musse.js je Lage der Burg
  for (const u of w.units) { if (u.pl !== p.id || u.up || (u.x - K.cx) ** 2 + (u.z - K.cz) ** 2 > 121) continue; const [a, b] = rotPt(u.x - K.cx, u.z - K.cz, d), n = w.nav.nearest(K.cx + a, K.cz + b, p.id); if (n < 0) continue; u.x = u.ox = n % w.N + 0.5; u.z = u.oz = floor(n / w.N) + 0.5; u.y = u.oy = w.hAt(u.x, u.z); if (u.hx !== undefined) { u.hx = u.x; u.hz = u.z; } u.path = null; } // der Burgherr und seine Leute stehen vor der Tür, also ziehen sie mit um
  w.gridBuild();
}
export function einrichten(w, pl, id, rot, { frei, ganz } = {}) {
  const p = w.pl[pl], K = p && w.bld(p.keep), H = hofplan(id, herr(w, pl, id), ganz); if (!K || !H || p.hofrot !== undefined) return; p.hofrot = rot & 3;
  if (ganz) { const s = STUFE[CASTLES[id]?.size ?? 1]; if (s > K.lvl) { const vor = houseCap(K); K.lvl = s; K.hp = K.mhp = w.maxHp(K); p.bver++; p.leer = houseCap(K) - vor; } }
  drehe(w, p, K, (H.dreh + rot) & 3); const alt = w.blds.filter(b => b.pl === pl && b.born === -1e9 && LAGER.includes(b.t)); if (!alt.length) return;
  const V = frei ? null : verlangt(w, K, rot, id), ok = frei || (i => !V.has(i)), n = {}, [tx, tz] = w.door(K), vor = (x, z, a, b) => { const mx = K.cx + (tx - K.cx) * 1.7, mz = K.cz + (tz - K.cz) * 1.7; return x < mx + 3 && x + a > mx - 3 && z < mz + 3 && z + b > mz - 3; }; // Platz vor der Tür, dort brennt das Feuer
  for (const b of alt) w.remove(b, 'raze'); w.nav.update(); const her = w.idx(tx, tz);
  for (const b of alt) {
    const L = H.lager.filter(q => q[0] === b.t), q = L[n[b.t] = n[b.t] || 0]; n[b.t]++; let gut = null; if (q) {
      const [X, Z, r] = rechteck(w, K, rot, q), [a, c] = w.dims(b.t, r); for (const [dx, dz] of NAH) {
        const x = X + dx, z = Z + dz; if (w.canBuild(pl, b.t, x, z, r, { free: true }) || vor(x, z, a, c)) continue; const [u, v] = tuer(w, b.t, x, z, r), d = w.idx(u, v); if (w.nav.solid[d] || w.nav.eng(d) || !w.nav.reach(her, d, pl)) continue; let s = 0; for (let j = z - 1; j <= z + c && !s; j++) for (let k = x - 1; k <= x + a; k++) { const i = j * w.N + k, in_ = j >= z && j < z + c && k >= x && k < x + a; if (in_ ? !ok(i) : w.occ[i] || w.wk[i]) { if (in_ || dx || dz || w.wk[i]) { s = 1; break; } } } if (!s) { gut = [x, z, r]; break; }
      }
    } gut ||= [b.x, b.z, b.rot]; w.place(b.t, pl, ...gut, { free: true, done: true }); w.nav.update();
  }
}

// ---------- Belagerung: der ganze Hof ----------
export function hofBauen(w, pl, id, rot) {
  const p = w.pl[pl], K = p && w.bld(p.keep), H = hofplan(id, herr(w, pl, id), 1), fehlt = []; if (!K || !H?.hof) return fehlt; w.nav.update();
  const N = w.N, x0 = max(1, floor(K.cx) - WEIT), z0 = max(1, floor(K.cz) - WEIT), x1 = min(N - 2, floor(K.cx) + WEIT), z1 = min(N - 2, floor(K.cz) + WEIT), q = new Int32Array(N * N);
  const flut = (los, geht) => { const S = new Uint8Array(N * N); let n = 0; for (const i of los) if (!S[i] && geht(i)) { S[i] = 1; q[n++] = i; } for (let h = 0; h < n; h++) { const i = q[h], x = i % N, z = (i / N) | 0; for (const j of [x < x1 ? i + 1 : -1, x > x0 ? i - 1 : -1, z < z1 ? i + N : -1, z > z0 ? i - N : -1]) if (j >= 0 && !S[j] && geht(j)) { S[j] = 1; q[n++] = j; } } return S; };
  const rand = []; for (let x = x0; x <= x1; x++) rand.push(z0 * N + x, z1 * N + x); for (let z = z0; z <= z1; z++) rand.push(z * N + x0, z * N + x1);
  const wehr = i => w.wk[i] || (w.occ[i] && BLD[w.bld(w.occ[i]).t].top), aus = flut(rand, i => !wehr(i)), weg = i => !w.nav.solid[i] || (w.nav.solid[i] === 2 && !w.moat[i]), [tx, tz] = w.door(K), her = w.idx(tx, tz);
  // offen bleiben müssen: Tore samt Gasse, Treppen, Turmtüren, die Türen aller Häuser und der Platz am Feuer
  const gasse = new Set(), muss = new Set(), tu = (x, z, m) => { const i = w.idx(x, z); gasse.add(i); if (m) muss.add(i); };
  for (const b of w.blds) { if (b.pl !== pl || b.att) continue; const D = BLD[b.t]; if (D.gate) { const [dx, dz] = rotPt(0, 1, b.rot), a = dx ? b.d : b.w; for (let k = 0; k < a; k++) for (let s = 1; s <= 5; s++) tu(dx > 0 ? b.x - s : dx < 0 ? b.x + b.w - 1 + s : b.x + k, dz > 0 ? b.z - s : dz < 0 ? b.z + b.d - 1 + s : b.z + k, k === a >> 1); } else if (b.t === 'stairs') { const [dx, dz] = rotPt(0, 1, b.rot), x = dx > 0 ? b.x + b.w : dx < 0 ? b.x - 1 : b.x, z = dz > 0 ? b.z + b.d : dz < 0 ? b.z - 1 : b.z; tu(x, z, 1); } else if (b.dx >= 0) tu(b.dx, b.dz, 1); else if (!D.top && b.t !== 'keep') { const [x, z] = w.door(b); tu(x, z, 1); } }
  { const mx = K.cx + (tx - K.cx) * 1.7, mz = K.cz + (tz - K.cz) * 1.7; for (let z = floor(mz) - 2; z <= mz + 2; z++) for (let x = floor(mx) - 2; x <= mx + 2; x++) tu(x, z); }
  const hat = {}; for (const b of w.blds) if (b.pl === pl) hat[b.t] = (hat[b.t] || 0) + 1; const rest = H.lager.filter(q => (hat[q[0]] = (hat[q[0]] || 0) - 1) < 0); // was die Startausstattung nicht mitbrachte, etwa die Rüstkammer
  for (const e of [...rest, ...H.hof]) {
    const [t, , , , o] = e, [X, Z, r] = rechteck(w, K, rot, e), [a, c] = w.dims(t, r), da = flut([her], weg); let gut = null;
    for (const [dx, dz] of NAH) {
      const x = X + dx, z = Z + dz, [u, v] = tuer(w, t, x, z, r), d = w.idx(u, v); if (w.canBuild(pl, t, x, z, r, { free: true }) || !da[d]) continue; let s = 0;
      for (let j = z; j < z + c && !s; j++) for (let k = x; k < x + a; k++) if (aus[j * N + k] || gasse.has(j * N + k)) { s = 1; break; } if (s) continue;
      if (dx || dz) for (let j = z - 1; j <= z + c && !s; j++) for (let k = x - 1; k <= x + a; k++) if (w.occ[j * N + k] || w.wk[j * N + k]) { s = 1; break; } if (s) continue; // ausgewichen wird nur mit einer Kachel Gasse ringsum
      if (BLD[t].walk !== 'open') { const jetzt = flut([her], i => weg(i) && !((i % N) >= x && (i % N) < x + a && i / N >= z && i / N < z + c)); if (!jetzt[d]) continue; for (const i of muss) if (da[i] && !jetzt[i]) { s = 1; break; } if (s) continue; } // niemand wird eingemauert
      gut = [x, z, r]; tu(u, v, 1); break;
    } if (!gut) { fehlt.push(t); continue; } w.place(t, pl, ...gut, { free: true, done: true, lvl: o?.lvl || 0 }); w.nav.update();
  }
  let h = 0; for (const b of w.blds) if (b.pl === pl && b.t === 'house') h += houseCap(b); p.leer = (p.leer || 0) + max(0, h - BETTEN); return fehlt;
}

// ---------- Rechner im Gefecht ----------
export function wunsch(w, p, t) {
  const P = p.brain?.plan, K = w.bld(p.keep), H = K && P && hofplan(P.id, p.ai?.lord || p.lord), L = H?.plan?.[t]; if (!L) return null; const R = p.hofrot ?? P.rot;
  const an = L.map(q => punkt(K, R, q)).filter(([x, z]) => w.inside(x, z, 4) && !w.occ[w.idx(x, z)]); return an.length ? { an, starr: H.starr } : null;
}
