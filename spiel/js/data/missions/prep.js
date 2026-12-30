// Was vor dem ersten Takt schon steht: Mauern, Tuerme, Doerfer und Besatzungen einer Mission. Rein, ohne DOM.
//   prepare(world, mission)   einmal direkt nach startMission() aufrufen; liefert, was keinen Platz fand (fuer Tests)
//   mission.prep = [{ pl, castle: 'meinloh-a', rot?, phase?, hof?: 1 (Belagerung: eigener Hof und Ausbaustufe, auch für einen Menschen), loch?: [[x,z]…] (nur feste Pläne) } | { pl, x?, z?, steps: […], lauf?: {…} }], jeder Eintrag auch mit wenn: Bedingung der Missionssprache, etwa auf das Buch der Kampagne
// Ohne x,z zaehlen die Koordinaten der Schritte ab der Mitte der Hauptburg, sonst ab diesem Punkt. Schritte (rot 0 = Front nach +z):
//   ['wall', 'wall'|'wallLow'|'palisade', [[x,z]…], { gap, hp }?]   Linienzug; gap = Anteil fehlender Kacheln, hp = Zustand 0..1 (fuer Ruinen)
//   ['b', typ, x, z, rot?, { lvl, hp }?]    Gebaeude, linke obere Kachel     ['near', typ, x, z, n?]   n Stueck auf den naechsten freien Plaetzen
//   ['moat', [[x,z]…]]   gefuellter Graben                                   ['guard', truppe, n, [x,z], { up, st }?]   Posten, up: 1 = auf der Mauerkrone
//   ['streife', truppe, n, [[x,z]…]]   laeuft die Punkte reihum ab          ['zelt', geraet, x, z]   Rüstzelt als Kulisse, niemand baut daran
//   ['hof', burg, rot]   der ganze Hof einer Belagerungsburg (js/data/kern.js)
// Spieler ohne Hauptburg sind dort zu Hause, wo ihr Lager steht (x,z): Wellen mit tgt marschieren dorthin.
// Ein Bauplan aus castles.js wird mit planSteps ins Gelaende gelegt. Was nicht passt, bleibt weg: eine Mission muss auch dann laufen.
import { BLD, WALLS } from '../buildings.js';
import { CASTLES } from '../castles.js';
import { TER } from '../terrain.js';
import { UNITS } from '../units.js';
import { NO_DECK } from '../../sim/nav.js';
import { planSteps, bestRot, tilesOf } from '../../sim/castleplan.js';
import { orderUnits } from '../../sim/army.js';
import { bruchstelle } from '../../sim/bresche.js';
import { starteLauf, aufstellung } from '../../sim/sturmlauf.js';
import { einrichten, hofBauen } from '../../sim/hof.js';
import { ok } from '../../sim/mission.js';
import { pfadeVorlegen } from '../../core/pfadbild.js';
import { spawnCiv, zaehlen } from '../../sim/people.js';
import { haushalte } from '../../sim/person.js';

const wuerfel = (x, z) => { const v = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return v - Math.floor(v); };

export function mauer(w, pl, k, pts, o = {}) { let n = 0; for (const [x, z] of pts) { const i = w.idx(x, z); if ((o.gap && wuerfel(x, z) < o.gap) || w.canWall(pl, k, x, z, { free: true })) continue; w.setWall(pl, k, x, z); if (o.hp) { w.whp[i] = Math.max(1, Math.round(w.whp[i] * Math.min(1, o.hp * (0.7 + 0.6 * wuerfel(z, x))))); w.emit('wall', { x, z }); } n++; } return n; }
function graben(w, pl, pts) { for (const [x, z] of pts) { if (w.canWall(pl, 'moat', x, z, { free: true })) continue; const i = w.idx(x, z); w.setWall(pl, 'moat', x, z); w.moat[i] = 2; w.dugW[i] = 100; w.nav.refresh(i); w.emit('wall', { x, z }); } }
// Sumpf unter einem festen Bauteil wird trockengelegt (die Karte wird mitgespeichert), alles andere bleibt ein Hindernis. Das Wegenetz erfährt es sofort, sonst kostete die Kachel bis zum nächsten Laden weiter wie Sumpf
function trocken(w, t, x, z, rot) { const [a, b] = w.dims(t, rot); for (let c = z; c < z + b; c++) for (let e = x; e < x + a; e++) { const i = w.idx(e, c); if (w.map.ter[i] === TER.MARSH) { w.map.ter[i] = TER.GRASS; w.map.dep[i] = 0; w.nav.initTile(i); w.nav.refresh(i); } } }
function haus(w, pl, t, x, z, rot, o = {}) {
  if (w.canBuild(pl, t, x, z, rot ?? 0, { free: true }) === 'Zu sumpfig') trocken(w, t, x, z, rot ?? 0); if (w.canBuild(pl, t, x, z, rot ?? 0, { free: true })) return null; const b = w.place(t, pl, x, z, rot ?? w.suggestRot(pl, t, x, z) ?? 0, { free: true, done: true, lvl: o.lvl, form: o.form }); if (b && o.hp) b.hp = Math.round(b.mhp * o.hp); if (b?.gate && o.m !== undefined) { b.gate.m = o.m; if (o.m === 2) b.gate.open = 0; } if (b && o.reserve) { b.reserve = o.reserve; if (o.reserveUnits) b.reserveUnits = [...o.reserveUnits]; } if (b) mannschaft(w, b); return b;
}
// Turmgeschuetze und Pechkessel bekommen gleich ihre Ruestmeister
function mannschaft(w, b) { const n = b.att ? BLD[b.t].crew || 0 : 0; for (let k = 0; k < n; k++) { const e = w.addSoldier('engineer', b.pl, b.cx, b.cz, { exact: 1, up: 1, hu: 1, y: b.y, st: 'hold' }); e.crew = b.id; b.crew.push(e.id); } }
// Strassen bleiben offen: kein Haus darauf und keins so dicht an einer Boeschung, dass das Einebnen den Weg kappt
function amWeg(w, x, z, q, d) {
  let y = 0; for (const [a, b] of [[0, 0], [q, 0], [0, d], [q, d]]) y += w.hAt(x + a, z + b) / 4;
  for (let c = z - 4; c < z + d + 4; c++) for (let b = x - 4; b < x + q + 4; b++) if (w.inside(b, c) && w.map.ter[w.idx(b, c)] === TER.DIRT && ((b >= x && b < x + q && c >= z && c < z + d) || Math.abs(w.hAt(b + 0.5, c + 0.5) - y) > 0.9)) return true; return false;
}
// naechste freie Plaetze, eine Kachel Gasse ringsum
function nahe(w, pl, t, x, z, n = 1) {
  const L = []; for (let r = 0; r < 46 && L.length < n; r++) for (let a = -r; a <= r && L.length < n; a++) for (const [X, Z] of r ? [[x + a, z - r], [x + a, z + r], [x - r, z + a], [x + r, z + a]] : [[x, z]]) {
    if (L.length >= n || w.canBuild(pl, t, X, Z, 0, { free: true })) continue; const [q, d] = w.dims(t, 0); let frei = !amWeg(w, X, Z, q, d); for (let c = Z - 1; c <= Z + d && frei; c++) for (let b = X - 1; b <= X + q; b++) { const i = w.idx(b, c); if (w.occ[i] || w.wk[i] || w.moat[i]) { frei = false; break; } } if (!frei) continue; const b = haus(w, pl, t, X, Z, 0); if (b) L.push(b);
  } return L;
}
function posten(w, pl, u, n, x, z, o = {}) {
  const L = [], D = w.nav.deck, mein = i => (w.wk[i] ? w.wown[i] : w.bld(w.occ[i])?.pl) === pl; if (o.up) for (let r = 0; r < 10 && L.length < n; r++) for (let b = z - r; b <= z + r; b++) for (let a = x - r; a <= x + r; a++) if (L.length < n && Math.max(Math.abs(a - x), Math.abs(b - z)) === r && w.inside(a, b, 2)) { const i = w.idx(a, b); if (D[i] > NO_DECK && mein(i)) L.push(i); }
  const opt = o.vip ? { vip: o.vip, nam: o.nam, ...(o.hp ? { hp: o.hp, mhp: o.hp } : null) } : o.nam ? { nam: o.nam } : null;
  for (let k = 0; k < n; k++) { const i = L.length ? L[k % L.length] : -1; if (i >= 0) w.addSoldier(u, pl, i % w.N + 0.3 + 0.4 * wuerfel(k, i), ((i / w.N) | 0) + 0.3 + 0.4 * wuerfel(i, k), { exact: 1, up: 1, hu: 1, y: D[i], st: o.st || 'hold', ...opt }); else w.addSoldier(u, pl, x + 0.5 + (k % 4) * 0.8, z + 0.5 + ((k / 4) | 0) * 0.8, { st: o.st || 'defend', ...opt }); }
}
// Burgen mit festem Grundriss (CASTLES[id].fest, die Marienburg): Kachel für Kachel wie gezeichnet, ohne Drehen und Ausweichen
function festPlan(w, P, setz, zahl) {
  const k = w.bld(w.pl[P.pl].keep), X = k.x + 4, Z = k.z + 4, S = CASTLES[P.castle].steps, um = L => tilesOf(L).map(([x, z]) => [x + X, z + Z]), auf = t => BLD[t].onTower || t === 'oil';
  for (const b of w.blds.filter(b => b.pl === P.pl && ['stock', 'granary', 'armoury'].includes(b.t))) w.remove(b, 'raze'); // das Startlager steht im Weg, der Plan bringt sein eigenes mit
  const G = S.filter(s => s[0] === 'wall').flatMap(s => um(s[2])), [x0, x1] = [Math.min(...G.map(q => q[0])), Math.max(...G.map(q => q[0]))], [z0, z1] = [Math.min(...G.map(q => q[1])), Math.max(...G.map(q => q[1]))]; if (w.map.dep) for (let z = z0 - 9; z <= z1 + 9; z++) for (let x = x0 - 9; x <= x1 + 9; x++) if (w.inside(x, z, 1)) w.map.dep[w.idx(x, z)] = 0; // keine Stein- und Erzvorkommen mitten in der Burg
  const drin = (x, z) => (x > x0 - 1 && x < x1 + 2 && z > z0 - 1 && z < z1 + 2) || (P.loch || []).some(([a, b]) => Math.hypot(a + X - x, b + Z - z) < 9); for (const t of w.trees) if (t.st !== 2 && drin(t.x, t.z)) w.cutTree(t); if (w.map.props) w.map.props = w.map.props.filter(q => !drin(q.x, q.z)); // im Hof wächst kein Wald, und auf die Bresche hat man freie Sicht
  for (const s of S) if (s[0] === 'wall') mauer(w, P.pl, s[1], um(s[2])); for (const f of [t => BLD[t].top, t => !BLD[t].top && !auf(t), auf]) { for (const s of S) if (s[0] === 'b' && f(s[1])) setz(P.pl, s[1], s[2] + X, s[3] + Z, s[4], { form: 0 }); /* die Marienburg behält ihre eigenen Türme */ }
  for (const s of S) if (s[0] === 'moat') graben(w, P.pl, um(s[1])); for (const [x, z] of P.loch || []) { const i = w.idx(x + X, z + Z); if (w.wk[i]) { w.wk[i] = 0; w.whp[i] = 0; w.wown[i] = -1; w.top[i] = 0; w.nav.refresh(i); bruchstelle(w, x + X, z + Z); } } // offene Stelle in der Mauer
  w.nav.update(); if (P.guard !== false) for (const s of S) if (s[0] === 'guard') posten(w, P.pl, s[1], zahl(Math.max(1, Math.round(s[2] * (P.guard ?? 1)))), s[3][0] + X, s[3][1] + Z, { up: w.wk[w.idx(s[3][0] + X, s[3][1] + Z)] ? 1 : 0 });
}
// Fertige Burgen zeigen eine ausgebaute Hauptburg, und zwar die ihres Bauherrn, auch wenn jemand anders sie verteidigt. Nur fürs Bild (js/render/models/kern.js): Wohnraum, Pracht und Haltbarkeit hängen weiter an b.lvl
function hauptbau(w, P) { const C = CASTLES[P.castle], K = w.bld(w.pl[P.pl].keep); if (!K || C.fest) return; K.kern = C.lord; if ((P.phase || 5) > 3) K.ausbau = C.size ? 2 : 1; }
function plan(w, P, setz, zahl) {
  hauptbau(w, P);
  if ((P.hof || w.pl[P.pl].ai) && !CASTLES[P.castle].fest) { P = { ...P, rot: P.rot ?? bestRot(w, P.pl, P.castle) }; einrichten(w, P.pl, P.castle, P.rot, { ganz: P.hof }); } // Hof des Burgherrn (js/data/kern.js), bevor die Mauern kommen
  if (CASTLES[P.castle]?.fest) return festPlan(w, P, setz, zahl);
  const rot = P.rot ?? bestRot(w, P.pl, P.castle), ph = P.phase || 5; for (const s of planSteps(w, P.pl, P.castle, rot)) { if (s.ph > ph) continue; if (s.k === 'wall') mauer(w, P.pl, s.b, s.pts); else if (s.k === 'b') setz(P.pl, s.b, s.x, s.z, s.rot, { form: s.form }); else if (s.k === 'moat') graben(w, P.pl, s.pts); else if (s.k === 'guard' && P.guard !== false) { w.nav.update(); const n = zahl(Math.max(1, Math.round(s.n * (P.guard ?? 1)))); if (n) posten(w, P.pl, s.u, n, s.x, s.z, { up: s.up }); } }
}
function zelt(w, pl, e, x, z) { trocken(w, 'siegetent', x, z, 0); const why = w.canBuild(pl, 'siegetent', x, z, 0, { free: true }); if (why) return why; const b = w.place('siegetent', pl, x, z, 0, { free: true, done: true }); Object.assign(b, { eng: e, bp: 0, bw: 1e9, by: [] }); } // bw in ferner Zukunft: wird nie abgebaut
function streife(w, pl, u, n, pts) { const [x, z] = pts[0], ids = []; for (let k = 0; k < n; k++) ids.push(w.addSoldier(u, pl, x + 0.5 + (k % 3) * 0.7, z + 0.5 + ((k / 3) | 0) * 0.7).id); orderUnits(w, { pl, ids, o: 'patrol', pts: pts.map(([a, b]) => [a + 0.5, b + 0.5]) }); }
// Schwierigkeit: feindliche Wellen nach Drehbuch werden kleiner oder groesser. Truppen mit fest: 1 (Geleitzug, Helfer) bleiben, wie sie sind, solche mit feind: 1 (falsche Freunde) zaehlen zu den Gegnern. mission.wucht = { 3: 1.3 } legt je Stufe noch etwas drauf
const STAERKE = [1, 0.7, 1, 1.35];
function wellen(w, k) { const eins = L => { for (const a of L || []) { if (['wave', 'units', 'trupp'].includes(a.a) && !a.fest && (a.feind || w.foe(a.a === 'units' ? a.who ?? 0 : a.who ?? -2, 0))) for (const u of Object.keys(a.units)) if (!UNITS[u].engine) a.units[u] = Math.max(1, Math.round(a.units[u] * k)); if (a.goal) eins(a.goal.do); if (a.do) eins(a.do); } }; const M = w.mission; for (const t of M?.trig || []) eins(t.do); for (const g of M?.goals || []) eins(g.do); }

// Auch die Besatzung feindlicher Burgen richtet sich nach der Schwierigkeit, sonst waere ein frueher Sturm auf jeder Stufe gleich schwer. Der Lange Weg rechnet nur mit seinem eigenen wache (weg.js), die Belagerungen regeln das ganz selbst (sturm.js)
const BESATZUNG = [1, 0.75, 1, 1.4], burgwacht = (m, st) => m?.kind === 'sturm' ? 1 : m?.kind === 'trail' ? m.wache?.[st] || 1 : (BESATZUNG[st] || 1) * (m?.wache?.[st] || 1); // mission.wache = { 3: 0.8 } nimmt oder gibt je Stufe etwas
const teiler = f => { let rest = 0; return n => { if (f === 1) return n; rest += n * f; const z = Math.floor(rest + 1e-9); rest -= z; return z; }; }; // Bruchteile ueber viele kleine Posten hinweg mitzaehlen
function hausmacht(w, m, st) { // Truppen, die ein Burgherr schon mitbringt
  const f = burgwacht(m, st); if (f === 1) return; for (const p of w.pl) if (p.ai && w.foe(p.id, 0)) { const L = w.units.filter(u => u.pl === p.id && u.mil && !UNITS[u.u].hero), zahl = teiler(Math.abs(f - 1)); for (const u of L) if (zahl(1)) { if (f < 1) { u.hp = 0; u.rm = 1; } else w.addSoldier(u.u, p.id, u.x, u.z); } }
  if (f < 1) { w.units = w.units.filter(u => !u.rm); w.uid = new Map(w.units.map(u => [u.id, u])); w.gridBuild(); }
}

// Persistentes Gefolge und Stammburg Zinnwart aus w.opt (rein deterministisch, ohne localStorage)
function setzeGefolge(w, m, gefolge) {
  if (!gefolge?.units || !m?.id) return;
  const p = w.pl[0];
  if (!p) return;
  if (m.id === 'p02') {
    const startX = p.sx, startZ = p.sz;
    const alt = w.units.filter(u => u.pl === 0 && u.mil && u.u !== 'lord' && u.vip !== 'korbinian' && u.u !== 'medic' && !UNITS[u.u]?.hero && !UNITS[u.u]?.engine);
    for (const u of alt) { u.hp = 0; u.rm = 1; }
    w.units = w.units.filter(u => !u.rm);
    w.uid = new Map(w.units.map(u => [u.id, u]));
    w.gridBuild();
    const minBoden = { spearman: 5, archer: 5, maceman: 3 };
    const liste = { ...minBoden };
    for (const [art, n] of Object.entries(gefolge.units)) {
      if (art === 'lord' || art === 'engineer' || art === 'medic' || !UNITS[art] || UNITS[art].hero || UNITS[art].engine) continue;
      liste[art] = Math.max(liste[art] || 0, n);
    }
    let idx = 0;
    for (const [art, n] of Object.entries(liste)) {
      for (let k = 0; k < n; k++) {
        const dx = -3.2 + (idx % 5) * 1.15;
        const dz = -1.6 + ((idx / 5) | 0) * 1.1;
        w.addSoldier(art, 0, startX + dx, startZ + dz, { st: 'defend' });
        idx++;
      }
    }
    if (!w.units.some(u => u.pl === 0 && u.u === 'medic')) w.addSoldier('medic', 0, startX - 2.6, startZ + 1.4, { st: 'defend' });
    return;
  }
  if (m.id === 'm01') {
    const K = w.bld(p.keep);
    const ox = K ? K.x + 4 : p.sx, oz = K ? K.z + 10 : p.sz + 4;
    if (!w.units.some(u => u.pl === 0 && u.vip === 'korbinian')) {
      w.addSoldier('engineer', 0, ox - 1.5, oz + 0.5, { vip: 'korbinian', nam: 'Meister Korbinian', hp: 220, mhp: 220, st: 'defend' });
    }
    let rest = 8, idx = 0;
    for (const [art, n] of Object.entries(gefolge.units)) {
      if (rest <= 0 || art === 'lord' || art === 'engineer' || art === 'medic' || !UNITS[art] || UNITS[art].hero || UNITS[art].engine) continue;
      const take = Math.min(n, rest);
      for (let k = 0; k < take; k++) {
        const dx = -2.2 + (idx % 4) * 1.25;
        const dz = 1.8 + ((idx / 4) | 0) * 1.15;
        w.addSoldier(art, 0, ox + dx, oz + dz, { st: 'defend' });
        idx++;
      }
      rest -= take;
    }
  }
}

function stelleStammburgWiederHer(w, m, burg) {
  const p = w.pl[0], K = p && w.bld(p.keep);
  if (!K || !burg) return [];
  const fehlt = [], X = K.x + 4, Z = K.z + 4;
  if (burg.keepLvl > (K.lvl || 0)) K.lvl = burg.keepLvl;
  if (burg.keepAusbau > (K.ausbau || 0)) K.ausbau = burg.keepAusbau;

  if (burg.nurHof) {
    // Hofstaat-Übernahme in m09 / m12: nur noch nicht vorhandene Hof-/Handwerksbauten ergänzen
    const schon = new Set(w.blds.filter(b => b.pl === 0 && b.prog >= 1).map(b => b.t));
    for (const [t, dx, dz, rot, lvl, form] of burg.blds || []) {
      if (!BLD[t] || schon.has(t)) continue;
      const gesetztes = haus(w, 0, t, X + dx, Z + dz, rot, { lvl, form }) || nahe(w, 0, t, X + dx, Z + dz, 1)[0];
      if (gesetztes) schon.add(t);
    }
    return fehlt;
  }

  // Vollständige Stammburg Zinnwart (m03): eigene Mauern, Gräben und Bauten Kachel für Kachel wiederherstellen
  const hatEigenLager = (burg.blds || []).some(([t]) => t === 'stock' || t === 'granary');
  if (hatEigenLager) {
    for (const b of w.blds.filter(b => b.pl === 0 && ['stock', 'granary', 'armoury'].includes(b.t))) w.remove(b, 'raze');
  }
  const nachArt = (burg.walls || []).filter(([k]) => WALLS[k] && k !== 'moat');
  for (const [k, dx, dz] of nachArt) mauer(w, 0, k, [[X + dx, Z + dz]]);
  if (burg.moats?.length) graben(w, 0, burg.moats.map(([dx, dz]) => [X + dx, Z + dz]));
  const auf = t => BLD[t]?.onTower || t === 'oil';
  const geordnet = [
    ...(burg.blds || []).filter(([t]) => BLD[t]?.top),
    ...(burg.blds || []).filter(([t]) => BLD[t] && !BLD[t].top && !auf(t)),
    ...(burg.blds || []).filter(([t]) => BLD[t] && auf(t)),
  ];
  for (const [t, dx, dz, rot, lvl, form] of geordnet) {
    if (!haus(w, 0, t, X + dx, Z + dz, rot, { lvl, form })) {
      if (!nahe(w, 0, t, X + dx, Z + dz, 1).length) fehlt.push(`${t} bei ${X + dx},${Z + dz}`);
    }
  }
  // Pflichtbauten für Spielbarkeit in m03 absichern
  const pflicht = m?.id === 'm03' ? [['stock', -8, 1], ['granary', 8, 1], ['armoury', -6, -8], ['barracks', 7, -11]] : [['stock', -8, 1], ['granary', 8, 1]];
  for (const [t, dx, dz] of pflicht) {
    if (!w.blds.some(b => b.pl === 0 && b.t === t && b.prog >= 1)) nahe(w, 0, t, X + dx, Z + dz, 1);
  }
  return fehlt;
}

export function prepare(w, m) {
  const st = w.opt.difficulty, L = st === 1 && m?.leicht; if (L && w.mission) for (const q of ['goals', 'trig', 'fail']) if (L[q]) w.mission[q] = JSON.parse(JSON.stringify(L[q])); // das Gegenstueck zu hard, nur fuer Ziele, Ausloeser und Niederlagen
  const k = (STAERKE[st] || 1) * (m?.wucht?.[st] || 1); if (k !== 1) wellen(w, k);
  const farben = new Set(); for (const p of w.pl) if (typeof p.color === 'number') { for (let n = 0; n < 8 && farben.has(p.color); n++) p.color = (p.color + 1) % 8; farben.add(p.color); } // keine zwei Heere in derselben Farbe
  if (m) hausmacht(w, m, st); const fehlt = [], setz = (pl, t, x, z, ...r) => { if (!haus(w, pl, t, x, z, ...r)) fehlt.push(`${t} bei ${x},${z}: ${w.canBuild(pl, t, x, z, r[0] || 0, { free: true })}`); };
  const stammburg = w.opt.stammburg;
  const ersetztPl0 = !!(stammburg && !stammburg.nurHof && m?.id === 'm03');
  if (ersetztPl0) fehlt.push(...stelleStammburgWiederHer(w, m, stammburg));
  for (const P of m?.prep || []) { if (P.wenn && !ok(w, P.wenn)) continue;
    if (ersetztPl0 && (P.pl ?? 0) === 0) continue;
    const p = w.pl[P.pl ?? 0], k = p && w.bld(p.keep), pl = P.pl ?? 0; if (!p) continue; if (P.castle) { if (k) plan(w, P, setz, w.foe(P.pl, 0) ? teiler(burgwacht(m, st)) : n => n); continue; } const X = Math.round(P.x ?? (k ? k.x + 4 : p.sx)), Z = Math.round(P.z ?? (k ? k.z + 4 : p.sz)); if (!k && P.x !== undefined) { p.sx = X; p.sz = Z; } const rel = L => tilesOf(L).map(([x, z]) => [x + X, z + Z]);
    const S = P.steps || [], lose = s => s[0] === 'hof' || s[0] === 'near' || s[0] === 'guard' || s[0] === 'streife'; // erst das Feste, dann was sich seinen Platz sucht
    for (const [k, a, b, c, d, e] of [...S.filter(s => !lose(s)), ...S.filter(lose)]) {
      if (k === 'wall') mauer(w, pl, WALLS[a] ? a : 'wall', rel(b), c); else if (k === 'moat') graben(w, pl, rel(a)); else if (k === 'b') setz(pl, a, b + X, c + Z, d, e); else if (k === 'zelt') { const why = zelt(w, pl, a, b + X, c + Z); if (why) fehlt.push(`Zelt bei ${b},${c}: ${why}`); } else if (k === 'hof') fehlt.push(...hofBauen(w, pl, a, b)); else if (k === 'near') { const n = (d || 1) - nahe(w, pl, a, b + X, c + Z, d).length; if (n) fehlt.push(`${n} ${a}`); } else if (k === 'guard') { w.nav.update(); posten(w, pl, a, b, c[0] + X, c[1] + Z, d); } else if (k === 'streife') { w.nav.reset(); w.nav.update(); streife(w, pl, a, b, c.map(([x, z]) => [x + X, z + Z])); }
    }
  }
  if (stammburg?.nurHof && (m?.id === 'm09' || m?.id === 'm12')) fehlt.push(...stelleStammburgWiederHer(w, m, stammburg));
  if (w.opt.gefolge) setzeGefolge(w, m, w.opt.gefolge);
  if (m?.heer) aufstellung(w, m.heer);
  for (const P of m?.prep || []) if (P.lauf) starteLauf(w, JSON.parse(JSON.stringify({ von: P.pl ?? 1, stufe: w.opt.difficulty || 2, ...P.lauf }))); // auch je Spieler angebbar
  if (m?.lauf) starteLauf(w, JSON.parse(JSON.stringify(m.lauf))); // Belagerung in Wellen (js/sim/sturmlauf.js)
  w.nav.reset(); w.nav.update();
  for (const p of w.pl) {
    const mp = m?.players?.[p.id], soll = mp?.people;
    if (mp?.nokeep && soll > 0 && p.people === 0) {
      const orte = w.blds.filter(b => b.pl === p.id && b.prog >= 1 && ['house', 'market', 'inn', 'fountain', 'minster', 'church', 'bath', 'bakery', 'stage'].includes(b.t));
      const L = [];
      for (let j = 0; j < soll; j++) {
        let u = null;
        if (orte.length) {
          const b = orte[j % orte.length];
          const [dx, dz] = w.door(b);
          const ox = (wuerfel(j + 1, b.id) - 0.5) * 1.8;
          const oz = (wuerfel(b.id, j + 1) - 0.5) * 1.8;
          const n = w.nav.nearest(dx + ox, dz + oz, p.id, -1, 6);
          u = n >= 0 ? spawnCiv(w, p, (n % w.N) + 0.5, ((n / w.N) | 0) + 0.5) : spawnCiv(w, p);
        } else {
          u = spawnCiv(w, p);
        }
        if (u) L.push(u);
      }
      if (L.length) haushalte(w, L);
      zaehlen(w, p);
    }
  }
  for (const p of w.pl) if (p.keep && w.blds.filter(b => b.pl === p.id && b.prog >= 1).length >= 3) { pfadeVorlegen(w, p.id); w.nav.update(); }
  w.nav.expanded = w.nav.floods = w.nav.peak = 0;
  return fehlt;
}
