// Volk: Zuzug, Beliebtheit, Abgaben, Nahrung, Glaube, Schmutz, Krankheit, Verbrechen, Musse.
import { BLD } from '../data/buildings.js';
import { GOODS, FOODS, LOT } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { SPOTS } from '../data/spots/index.js';
import { pathTo, step, setAnim, nodeOf } from './move.js';
import { GRIFF } from '../data/gewerke.js';
import { OP, go, griffZu, spotWorld, releaseWorker, danger } from './jobs.js';
import { hyp } from './unit.js';
import { musse, umsicht, checkTableVisit } from './musse.js';
import { schreck, feuer, trauer, zeugen, krank, genesen } from './regung.js';
import { woche } from './rat.js';
import { merke, haushalte, gestorben, betten, sesshaft } from './person.js';
import { heim } from './tageslauf.js';
import { gang as imGang } from './gasse.js';

export function spawnCiv(w, p, x, z) {
  const k = w.bld(p.keep); let dx, dz; if (x !== undefined) { dx = x; dz = z; } else if (!k) { const n = w.nav.nearest(p.sx, p.sz, p.id); if (n < 0) return null; dx = n % w.N + 0.5; dz = ((n / w.N) | 0) + 0.5; } else { const [a, b] = w.door(k); dx = a + w.rng.range(-0.8, 0.8); dz = b + w.rng.range(0, 0.6); } const f = w.rng.chance(0.5), kind = f ? 'peasantF' : 'peasant';
  const u = w.addUnit({ u: 'civ', kind, base: kind, pl: p.id, x: dx, z: dz, job: 0, q: [], tree: -1, wait: 0, nm: w.rng.int(4096), fem: f ? 1 : 0, bl: 0, da: w.t }); p.people++; p.idle++; return u;
}
const bettFrei = (w, b) => { let n = 0; for (const u of w.units) if (u.heim === b.id && u.u === 'civ' && u.hp > 0) n++; return n < houseCap(b); };
export const houseCap = b => { const d = BLD[b.t]; return !d.house || b.prog < 1 ? 0 : b.lvl ? d.up[b.lvl - 1].house : d.house; };
const fireSpot = (w, p) => { const k = w.bld(p.keep); if (!k) return [p.sx || w.N / 2, p.sz || w.N / 2]; const [x, z] = w.door(k), dx = x - k.cx, dz = z - k.cz, l = hyp(dx, dz) || 1; return [x + dx / l * 3.2, z + dz / l * 3.2]; };
export { fireSpot };

// Ein Fleck vor der Tür von b, höchstens breit zur Seite und tief nach vorn, nie auf der Schwelle: Dort gehen den ganzen Tag Leute aus und ein. null = kein Platz
function davor(w, b, breit, tief) {
  const [x, z] = w.door(b), ax = x < b.x ? -1 : x > b.x + b.w ? 1 : 0, az = ax ? 0 : z < b.z ? -1 : 1; for (let k = 0; k < 6; k++) { const s = w.rng.range(-breit, breit), v = w.rng.range(0, tief), X = x + az * s + ax * v, Z = z - ax * s + az * v, t = w.idx(X, Z); if (w.inside(X, Z, 2) && !w.nav.solid[t] && !w.occ[t] && !imGang(w, b, t) && !w.some(X, Z, 0.45, q => !q.path && !q.inside)) return [X, Z]; } return null;
}
// Musse: Unbeschaeftigte sitzen am Feuer, gehen ins Wirtshaus, beten oder schwatzen
function leisure(w, u, p) {
  u.pause = ''; u.pauseT = 0;
  if (musse(w, u, p)) return; // was unten steht, gilt nur noch ohne Hauptburg und wo sich gar kein Platz findet
  const r = w.rng.next(), at = (t) => { const L = w.blds.filter(b => b.pl === p.id && b.t === t && b.prog >= 1); return L.length ? L[w.rng.int(L.length)] : null; }; let b, P;
  if (p.feast && p.feast.end > w.t && r < 0.5 && (b = w.bld(p.keep))) { const [x, z] = w.door(b); u.q.push(go(x + w.rng.range(-3, 3), z + w.rng.range(1, 4)), ['do', w.rng.chance(0.5) ? 'dance' : 'drink', 120]); return; }
  if (r < 0.14 && (b = at('inn')) && b.ale > 0.1 && (P = davor(w, b, 1.6, 1.4))) { u.q.push(go(...P), ['do', 'drink', 160]); return; }
  if (r < 0.2 && (b = at('chapel') || at('church')) && (P = davor(w, b, 1.8, 2.2))) { u.q.push(go(...P), ['do', 'pray', 90]); return; }
  if (r < 0.26 && (b = at('stage'))) { const [x, z] = w.door(b); u.q.push(go(x + w.rng.range(-1.8, 1.8), z + w.rng.range(0.4, 1.8)), ['do', 'cheer', 110]); return; }
  if (r < 0.32 && (b = at('garden') || at('fountain') || at('pond'))) { const [x, z] = w.door(b); u.q.push(go(x + w.rng.range(-1, 1), z), ['do', 'talk', 120]); return; }
  const [fx, fz] = fireSpot(w, p), a = u.id * 2.4, R = 1.5 + (u.id % Math.max(5, Math.ceil(p.idle / 5))) * 0.42, x = fx + Math.cos(a) * R, z = fz + Math.sin(a) * R; if (hyp(u.x - x, u.z - z) > 0.9) u.q.push(go(x, z)); u.q.push(['do', w.rng.chance(0.4) ? 'talk' : w.rng.chance(0.4) ? 'sit' : 'idle', 60 + w.rng.int(120), Math.atan2(fx - x, fz - z)]);
}
// Diebe und Gefangene
function crook(w, u, p) {
  if (u.crim === 1) {
    if (u.loot && u.st2 === 1) {
      // Erst den Beutel im Versteck absetzen, dann die Hände frei haben.
      if (u.carry === 'loot') u.q.push(...griffZu('setz', GRIFF, ['drop'], u.yaw));
      u.loot = u.st2 = 0;
      u.q.push(['do', 'sit', 120 + w.rng.int(160)]); return;
    }
    const L = [...w.stores(p.id, 'stock'), ...w.stores(p.id, 'food')], b = L[w.rng.int(L.length)] || w.bld(p.keep); if (!b) return; const [x, z] = w.door(b), H = w.blds.filter(q => q.pl === p.id && q.t === 'house' && hyp(q.cx - x, q.cz - z) > 7), h = H[w.rng.int(H.length)]; let hx = x, hz = z; if (h) [hx, hz] = w.door(h); else for (let k = 0; k < 6 && hx === x; k++) { const a = w.rng.next() * 6.283, X = x + Math.cos(a) * 13, Z = z + Math.sin(a) * 13, n = w.inside(X, Z, 4) ? w.nav.nearest(X, Z, u.pl, nodeOf(w, u), 5) : -1; if (n >= 0) { hx = n % w.N + 0.5; hz = ((n / w.N) | 0) + 0.5; } } // Beute ins Versteck: ein Haus oder ein Gebuesch
    u.q.push(go(x, z), ['do', 'griff', 14 - GRIFF, Math.atan2(b.cx - x, b.cz - z)], ['steal', BLD[b.t].store || 'gold', b.id], go(hx, hz), ['st2']); return;
  }
  // Das Gericht kann auch schließen, während der Angeklagte vor der Treppe wartet.
  if (u.crim === 3 && !w.bld(u.court)?.ws.length) { u.crim = 2; u.court = 0; }
  if (u.crim === 2) {
    let c = null, bd = 1e9;
    for (const b of w.blds) if (b.pl === p.id && b.t === 'court' && b.prog >= 1 && b.ws.length) {
      const e = (b.cx - u.x) ** 2 + (b.cz - u.z) ** 2; if (e < bd) { bd = e; c = b; }
    }
    if (c) {
      const [x, z] = w.door(c), d = w.rng.range(-0.8, 0.8); // nebeneinander vor der Treppe, auch am gedrehten Gericht
      u.q.push(c.rot % 2 ? go(x, z + d) : go(x + d, z), ['court', c.id]);
    } else {
      const k = w.bld(p.keep); if (!k) { u.crim = 0; return; }
      const [x, z] = w.door(k); u.q.push(go(x, z), ['do', 'ill', 90], ['free', 0.6]);
    }
    return;
  }
  if (u.crim === 3) { u.q.push(['do', 'idle', 40]); return; }
  if (u.crim === 4) { const b = w.bld(u.dev); if (!b) { POP.free(w, u, ['free', 0]); return; } const L = SPOTS[b.t]?.work || [[0, 0, 0, 'pilloried']]; let k = 0; while (k < L.length - 1 && w.units.some(c => c !== u && c.crim === 4 && c.dev === b.id && c.seat === k)) k++; u.seat = k; const s = L[k], q = spotWorld(w, b, s), [x, z] = w.door(b), P = BLD[b.t].punish; u.q.push(go(x, z), ['in', q[0], q[1], q[2], q[4]], ...(b.t === 'dungeon' ? [] : [['boo']]), ['do', b.t === 'dungeon' ? 'sit' : 'pilloried', P.t], ['in', x, z, 0], ['free', P.zuht]); }
}
const POP = {
  // Der Gast trägt seine Auslage schon bei der Ankunft. Die Ware wechselt
  // nur einmal und nur zwischen den beiden tatsächlich anwesenden Händen.
  kauf(w, u, o) {
    const m = w.unit(o[2]);
    if (m?.u !== 'gast' || m.kind !== 'trader' || m.leave || m.rm || m.hp <= 0 || m.wait > w.t ||
        u.carry || m.carry !== o[1] || m.q[0]?.[1] !== 'setz' || m.q[0][7] !== u.id || hyp(m.x - u.x, m.z - u.z) > 0.82) return -1;
    u.carry = m.carry; u.cn = 1; m.carry = null; m.cn = 0;
    return 1;
  },
  steal(w, u, o) {
    // Ältere Spielstände enthalten nur die Lagerart. Neu prüfen wir zusätzlich
    // das tatsächlich erreichte Ziel, falls es während des Wegs abgerissen wurde.
    const p = w.pl[u.pl], b = w.bld(o[2]);
    if (o[2] != null) {
      if (!b || b.gone || b.pl !== u.pl || b.prog < 1) return -1;
      const [x, z] = w.door(b);
      if (hyp(u.x - x, u.z - z) > 1) return -1;
    }
    if (o[1] === 'gold') {
      const n = Math.min(12, Math.floor(p.gold));
      if (n <= 0) return -1;
      p.gold -= n;
    } else {
      const L = Object.keys(GOODS).filter(g => GOODS[g].s === o[1] && p.goods[g] >= 3);
      if (!L.length) return -1;
      p.goods[L[w.rng.int(L.length)]] -= 3;
    }
    u.loot = u.st2 = 1;
    u.q.splice(1, 0, ...griffZu('heb', GRIFF, ['load', 'loot', 1], u.yaw));
    merke(w, u, 'dieb'); zeugen(w, u);
    if (!(p.seen.dieb > w.t)) { p.seen.dieb = w.t + BAL.WEEK * 3; w.msg(u.pl, 'theft', 0, u.x, u.z); }
    return 1;
  },
  st2(w, u) { u.st2 = 1; return 1; },
  boo(w, u) { merke(w, u, 'pranger'); w.sfx('boo', u.x, u.z); return 1; }, // das Volk buht am Pranger
  court(w, u, o) {
    const b = w.bld(o[1]); if (!b || !b.ws.length) return -1;
    const [x, z] = spotWorld(w, b, SPOTS.court.work[0]);
    u.yaw = Math.atan2(x - u.x, z - u.z); u.crim = 3; u.court = b.id; return 1;
  },
  free(w, u, o) { const p = w.pl[u.pl]; releaseWorker(w, u); u.crim = 0; u.crT = 0; u.loot = 0; u.st2 = 0; p.virt.zuht = Math.min(100, p.virt.zuht + o[1]); return -1; },
};

// alle Koepfe einer Burg samt Heer: ist die Karte voll, darf jede Burg trotzdem bis zu ihrem Anteil wachsen. Wer selbst spielt, hat immer Platz für BAL.KOEPFE: Ihn bremsen Betten und Stimmung, nicht das Wachstum der Gegner
const hands = (w, p) => w.units.reduce((n, u) => n + (u.pl === p.id ? 1 : 0), 0);
const voll = (w, p) => { const M = w.opt.limit * 1.4; return w.units.length >= M && hands(w, p) >= Math.max(p.ai ? 0 : BAL.KOEPFE, M / Math.max(1, w.pl.filter(q => q.alive).length)) ? 1 : 0; };
// Kartentor, an dem Zuzügler ins Bild kommen: das nächste, von dem aus die Burg zu Fuß erreichbar ist. Steht dort oder vor der Burg der Feind oder ist alles zu, schlüpfen sie wie früher an der Hauptburg herein
export function ankunft(w, p) {
  const k = w.bld(p.keep), G = w.map.gates; if (!k || !G?.length) return null; const [dx, dz] = w.door(k), her = w.nav.nearest(dx, dz, p.id), ich = { pl: p.id }; if (her < 0) return null;
  const g = G.reduce((a, q) => (hyp(q.x - dx, q.z - dz) < hyp(a.x - dx, a.z - dz) ? q : a)); return danger(w, ich, dx, dz, 22) || danger(w, ich, g.x, g.z, 14) || w.nav.nearest(g.x, g.z, p.id, her, 8) < 0 ? null : { g, her };
}
// Zuzug: Bei den Gegnern kommt einer nach dem anderen. Zur eigenen Burg ziehen je nach leeren Betten ganze Familien, zu Fuß über die Straße
function kommen(w, p) {
  if (p.ai) { if (p.people < p.homes && p.idle < BAL.IDLE_CAP) spawnCiv(w, p); return; }
  const n = Math.min(BAL.zuzug(p.homes - p.people), BAL.warten(p.homes) - p.idle), A = n > 0 ? ankunft(w, p) : null, L = [];
  for (let k = 0; k < n; k++) { const i = A ? w.nav.nearest(A.g.x + w.rng.range(-2, 2), A.g.z + w.rng.range(-2, 2), p.id, A.her, 8) : -1, u = i < 0 ? spawnCiv(w, p) : spawnCiv(w, p, i % w.N + 0.5, ((i / w.N) | 0) + 0.5); if (u && i >= 0) u.wait = w.t + k * 7; if (u) L.push(u); }
  haushalte(w, L);
}
// Volkszählung einer Burg: Einwohner, freie Hände, Kranke, Diebe, Wohnraum. Auch einmal vor dem ersten Takt, sonst zeigt die Anzeige anfangs 0 Betten
export function zaehlen(w, p) { let n = 0, idle = 0, sick = 0, thief = 0, bl = 0, all = 0; for (const u of w.units) if (u.u === 'civ' && u.pl === p.id && !u.rm) { all++; if (u.kind === 'priest' || (u.bl && w.t - u.bl < BAL.BLESS_TICKS)) bl++; if (!u.leave) { n++; if (!u.job && !u.sick && !u.crim) idle++; if (u.sick) sick++; if (u.crim === 1) thief++; } } p.people = n; p.idle = idle; p.sick = sick; p.thieves = thief; if (bl && all) p.cov.faith = Math.max(p.cov.faith || 0, bl / all); let h = 0; for (const b of w.blds) if (b.pl === p.id) h += houseCap(b); p.homes = p.leer ? Math.max(0, h - p.leer) : h; } // leer: Häuser einer belagerten Burg, in die niemand mehr zieht (hof.js)
export function tickPeople(w) {
  const T = w.t;
  for (const p of w.pl) {
    if (!p.alive) continue; if (T % 10 === p.id % 10 || T < 2) zaehlen(w, p); if (T % 20 === 11 && p.keep && sesshaft(w, p)) betten(w, p, heim, bettFrei);
    if (T % 60 === p.id && p.goods.wood < 4 && p.people && !(w.count(p.id, 'woodcutter', true) && w.stores(p.id, 'stock').length)) { p.goods.wood++; w.emit('float', { pl: p.id, x: p.sx, z: p.sz + 6, y: w.hAt(p.sx, p.sz + 6) + 1.5, g: 'wood', n: 1 }); } // Reisig sammeln: ohne Holz ginge sonst gar nichts mehr
    if (!p.keep || (w.opt.vorrat && p.id === 0)) continue; /* eingeschlossen: niemand zieht zu, niemand zieht fort (js/sim/besatzung.js) */ if (--p.born <= 0) {
      if (p.pop >= BAL.POP_TIP) { p.born = BAL.arrival(p.pop); p.full = voll(w, p); if (!p.full) kommen(w, p); }
      else { p.born = Math.round(BAL.arrival(100 - p.pop) * 1.2); if (p.people > 4) { let best = null; for (const u of w.units) if (u.u === 'civ' && u.pl === p.id && !u.leave) { if (!best || (!u.job && best.job) || (!!u.job === !!best.job && w.rng.chance(0.1))) best = u; } if (best) leave(w, best); } }
    }
  }
  umsicht(w); // Regen, Hunger, Unmut, Gefahr: der Hof reagiert, auch wenn gerade niemand etwas Neues sucht
  for (const u of w.units) {
    if (u.u !== 'civ' || u.job || u.hp <= 0 || u.rm) continue; const p = w.pl[u.pl]; if (!p) { u.rm = 1; continue; }
    if (u.leave) { if (!u.path) { const g = (w.map.gates || [{ x: 4, z: 4 }]); let b = g[0], bd = 1e9; for (const q of g) { const e = (q.x - u.x) ** 2 + (q.z - u.z) ** 2; if (e < bd) { bd = e; b = q; } } if (bd < 16) { u.rm = 1; continue; } const n = w.nav.nearest(b.x, b.z, u.pl, nodeOf(w, u), 12); if (n < 0) { u.rm = 1; continue; } const r = pathTo(w, u, n); if (r === undefined) { setAnim(w, u, 'idle'); continue; } if (!r) { u.rm = 1; continue; } } if (step(w, u, 1.6, 'walk') === 'arrived') u.rm = 1; continue; }
    checkTableVisit(w, u, p);
    if (u.wait > T) continue;
    if (u.sick && !u.crim) { if (T > u.sick) { u.sick = 0; if (w.rng.chance(0.12)) { const [x, z] = u.inside && w.bld(u.inside) ? w.door(w.bld(u.inside)) : [u.x, u.z]; releaseWorker(w, u); u.hp = 0; u.x = x; u.z = z; u.y = w.hAt(x, z); w.emit('die', { u: { id: u.id, kind: u.kind, x: u.x, y: u.y, z: u.z, yaw: u.yaw, pl: u.pl, fem: u.fem } }); gestorben(w, u, 'fieber'); trauer(w, u); if (!(p.seen.fieber > T)) { p.seen.fieber = T + BAL.WEEK * 4; w.msg(p.id, 'fieber', 2, u.x, u.z); } continue; } merke(w, u, 'gesund'); } else krank(w, u); }
    else if (u.alt) { genesen(w, u); if (u.job) continue; } // wieder auf den Beinen
    // ohne Wachstube plagt Diebe irgendwann das Gewissen
    if (u.crim) { u.crT = (u.crT || 0) + 1; if (u.crim > 1 ? u.crT > 4200 : u.crT > 1900 && !u.loot && !w.staffed(p.id, 'guardhouse')) { POP.free(w, u, ['free', 0]); continue; } }
    if (!u.q.length) { if (u.crim) crook(w, u, p); else leisure(w, u, p); if (!u.q.length) { u.wait = T + 20; continue; } }
    const k = u.q[0][0], r = (POP[k] || OP[k])(w, u, u.q[0]); if (r === 1) { u.q.shift(); u.path = null; } else if (r === -1) { u.q = []; u.path = null; u.carry = null; u.cn = 0; u.wait = T + 15; }
  }
  if (T % 5 === 2) feuer(w);
  if (T % 10 === 5) { // Schreck: Zivilisten laufen vor Feinden davon
    for (const u of w.units) if (u.inside && u.q?.[0]?.[0] !== 'hide' && u.q?.[0]?.[0] !== 'drin') u.inside = 0;
    schreck(w);
    for (const r of w.rats) if (w.rng.chance(0.5)) { const x = r.x + w.rng.range(-0.8, 0.8), z = r.z + w.rng.range(-0.8, 0.8); if (w.inside(x, z, 2) && !w.nav.solid[w.idx(x, z)]) { r.yaw = Math.atan2(x - r.x, z - r.z); r.x = x; r.z = z; } }
  }
}
export function leave(w, u) { releaseWorker(w, u); u.leave = 1; u.crim = 0; u.sick = 0; u.q = []; u.path = null; u.carry = 'loot'; u.kind = u.base; }
const spotNear = (w, b, hin) => { for (let i = 0; i < 12; i++) { const s = w.rng.int(4), x = s < 2 ? b.x + w.rng.next() * b.w : s === 2 ? b.x - 0.6 : b.x + b.w + 0.6, z = s < 2 ? (s ? b.z - 0.6 : b.z + b.d + 0.6) : b.z + w.rng.next() * b.d; if (w.inside(x, z, 2) && !w.nav.solid[w.idx(x, z)] && !w.wk[w.idx(x, z)] && hin({ x, z })) return [x, z]; } return null; }; // hin: Man muss hinkommen, sonst räumt es nie jemand weg

// ---------- Wochenabrechnung ----------
export function prestige(w, p) { // Burgpracht
  let s = 0, walls = 0; const n = {}; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] >= 2 && w.wown[i] === p.id) walls++; s += Math.min(26, walls * 0.16);
  for (const b of w.blds) if (b.pl === p.id && b.prog >= 1) { const d = BLD[b.t]; let v = d.pr || (b.t === 'keep' ? [8, 22, 42][b.lvl] : d.tower ? 2 + d.tower * 1.5 : d.gate ? 2.5 : d.faith ? [0, 4, 10, 26][d.faith] : b.t === 'house' ? [0, 0.4, 1][b.lvl] : 0); if (!v) continue; const k = (n[b.t] = (n[b.t] || 0) + 1); if (b.t !== 'house') v *= k <= 3 ? 1 : k <= 6 ? 0.5 : k <= 12 ? 0.2 : 0; s += v * (b.hp / b.mhp); }
  return s;
}
export function popFactors(w, p, o = {}) { // Aufschluesselung, auch fuer die Vorschau der Regler
  const L = [], add = (id, v, n) => { if (v) L.push({ id, v: Math.round(v * 10) / 10, n }); }, tax = o.tax ?? p.tax, ration = o.ration ?? p.ration, regime = o.regime ?? p.regime, R = BAL.RATIONS[ration], N = Math.max(1, p.people);
  let food = 0, kinds = 0; for (const g of FOODS) { food += p.goods[g]; if (p.goods[g] >= 1) kinds++; } const need = N * R.use, fed = need > 0 ? Math.min(1, food / need) : 1;
  add('food', R.use === 0 ? R.p : R.p * fed + BAL.RATIONS[0].p * (1 - fed), fed < 1 ? 'Das Essen reicht nicht für alle' : R.n + ' Rationen'); if (R.use > 0 && fed >= 0.99) add('variety', BAL.VARIETY[Math.min(kinds, BAL.VARIETY.length - 1)], `${kinds} Speisearten`);
  const Tx = BAL.TAXES[tax]; add('tax', Tx.g < 0 && p.gold < -Tx.g * N ? BAL.TAXES[2].p : Tx.p, Tx.g < 0 ? Tx.n : Tx.n + ' Abgaben'); add('ale', tier(BAL.ALE_TIERS, p.cov.ale), `${Math.round(p.cov.ale * 100)} % haben Bier`); add('faith', tier(BAL.FAITH_TIERS, p.cov.faith), `${Math.round(p.cov.faith * 100)} % gesegnet`);
  for (const [n, t, nm, v] of BAL.FAITH_WANTS) {
    // A future title can satisfy a demand, but a mission cap or ban cannot.
    if (p.people < n || p.maxRank < BLD[t].rank || p.locked?.includes(t)) continue;
    if (w.count(p.id, t) || (t === 'church' && w.count(p.id, 'minster'))) continue;
    add('want', v, `Das Volk wünscht sich: ${nm}`);
    break;
  }
  add('claims', -Math.max(0, Math.floor((p.people - BAL.CLAIMS.from) / BAL.CLAIMS.per)), 'Ansprüche einer wachsenden Stadt'); const hl = Math.max(0, p.people - p.homes); if (hl) add('crowd', -Math.ceil(hl / BAL.CROWD), `${hl} ohne Dach`); add('regime', BAL.REGIME[regime].p, BAL.REGIME[regime].n + 'es Regiment');
  let ws = 0, rt = 0; for (const h of w.waste) if (h.pl === p.id) ws++; for (const h of w.rats) if (h.pl === p.id) rt++; if (ws > 1) add('waste', -Math.min(BAL.WASTE_CAP, Math.floor(ws / 2)), `${ws} Unrathaufen`); if (rt > 1) add('rats', -Math.min(BAL.RAT_CAP, Math.floor(rt / 3) + 1), `${rt} Ratten`); if (p.thieves) add('crime', -Math.min(BAL.CRIME_CAP, p.thieves), `${p.thieves} Diebe unterwegs`); if (p.sick > 1) add('sick', -Math.min(5, Math.ceil(p.sick / 3)), `${p.sick} Kranke`);
  let dec = 0, bath = 0, bonus = 0; for (const b of w.blds) if (b.pl === p.id && b.prog >= 1) { const d = BLD[b.t]; if (d.decor) dec += d.decor; if (b.t === 'bath' && b.ws.length) bath += d.covers; else if (d.bonus?.pop && (!d.w || b.ws?.length)) bonus += d.bonus.pop + (p.feast && p.feast.end > w.t ? d.bonus.feast || 0 : 0); } add('decor', Math.min(5, Math.floor(dec / (1 + p.people / 40))), 'Zierrat und Gärten'); if (bath) add('bath', 2 * Math.min(1, bath / N), 'Badehaus'); add('bonus', Math.min(6, bonus), 'Besondere Bauten');
  if (p.rank >= 8 && !w.mission?.id?.startsWith('sturm-')) add('crown', BAL.MAUERKRONE.pop, 'Trägt die Mauerkrone');
  if (p.unpaid > 0) add('pay', -Math.min(4, Math.ceil(p.unpaid / 8)), 'Ausstehender Heersold');
  if (p.feast && p.feast.end > w.t) add('feast', 3, 'Festmahl'); for (const e of p.events) add('ev:' + e.id, e.v, e.n); if (p.pop < BAL.POP_TIP) add('hope', Math.min(BAL.HOPE.max, 1 + Math.ceil((BAL.POP_TIP - p.pop) / BAL.HOPE.per)), 'Es kann nur besser werden');
  return L;
}
const tier = (T, c) => { for (const [k, v] of T) if (c >= k) return v; return 0; };
export function heerUnterhalt(w, p) {
  const aktiv = !!(p.keep && !w.mission && !(w.opt.vorrat && p.id === 0)), frei = BAL.heerFrei(p);
  let soldaten = 0;
  for (const u of w.units) if (u.pl === p.id && u.mil && !u.rm && u.hp > 0 && u.u !== 'lord' && !UNITS[u.u]?.engine && !UNITS[u.u]?.beast) soldaten++;
  const ueber = aktiv ? Math.max(0, soldaten - frei) : 0;
  return { aktiv, soldaten, frei, ueber, kost: Math.round(ueber * BAL.HEER_KOST * 100) / 100, sold: Math.round(ueber * BAL.HEER_SOLD * 100) / 100 };
}
export function weekly(w, p) {
  const N = p.people, W = p.week; p.last = W; p.week = { food: 0, foodIn: 0, gold: 0, ale: 0, honour: 0 }; const wk = p.week;
  p.events = p.events.filter(e => (e.w = e.w - 1) >= 0);
  // Bier
  let inns = 0, ale = 0; for (const b of w.blds) if (b.pl === p.id && b.t === 'inn' && b.prog >= 1 && b.ws.length) { inns++; ale += b.ale; } const want = N * BAL.ALE_PER_HEAD * (p.guilds.brewers ? 0.7 : 1), can = Math.min(want, inns * BAL.INN_COVERS * BAL.ALE_PER_HEAD, ale); p.cov.ale = N ? Math.min(1, can / Math.max(0.001, want)) : 0; let left = can; for (const b of w.blds) if (b.pl === p.id && b.t === 'inn' && left > 0) { const v = Math.min(b.ale, left); b.ale -= v; left -= v; } wk.ale = can;
  let bl = 0, n = 0; for (const u of w.units) if (u.u === 'civ' && u.pl === p.id) { n++; if (u.kind === 'priest' || (u.bl && w.t - u.bl < BAL.BLESS_TICKS)) bl++; } p.cov.faith = n ? bl / n : 0;
  let hf = 0, hc = 0; for (const b of w.blds) if (b.pl === p.id) { const c = houseCap(b); hc += c; hf += c * (b.t === 'house' ? BLD.house.tax[b.lvl] : 1); } let g = BAL.TAXES[p.tax].g * N; if (g > 0) g *= (hc ? hf / hc : 1) * p.mods.income; else if (p.gold < -g) { g = 0; }
  const heer = heerUnterhalt(w, p), kasse = Math.max(0, p.gold + g), bezahlt = Math.min(kasse, heer.sold), offen = heer.sold - bezahlt;
  p.unpaid = offen > 1e-6 ? Math.ceil((offen - 1e-6) / Math.max(1, BAL.HEER_SOLD)) : 0;
  const L = p.keep ? popFactors(w, p) : [], sum = L.reduce((a, f) => a + f.v, 0); p.popList = L; p.popSum = Math.round(sum * 10) / 10; const old = p.pop; p.pop = Math.max(0, Math.min(100, p.pop + Math.max(-BAL.POP_MAXSTEP, Math.min(BAL.POP_MAXSTEP, sum * BAL.POP_RATE)))); woche(w, p, L, old, sum); // sagt rechtzeitig, was drückt, fehlt und bald verlangt wird (rat.js)
  // Essen (samt Tross des überzähligen Großheers im freien Spiel)
  const use = (w.opt.vorrat && p.id === 0 ? 0 : BAL.RATIONS[p.ration].use * N) + heer.kost; // mit opt.vorrat isst die Burg täglich: js/sim/besatzung.js
  let av = FOODS.filter(g => p.goods[g] > 0), rest = use; while (rest > 1e-4 && av.length) { const k = rest / av.length; for (const g of av) { const v = Math.min(p.goods[g], k); p.goods[g] -= v; if (p.goods[g] < 1e-4) p.goods[g] = 0; rest -= v; } av = av.filter(g => p.goods[g] > 0); } wk.food = use - rest; const food = FOODS.reduce((a, g) => a + p.goods[g], 0); if (use > 0 && food < use * 3 && N > 6) { const k = food < use ? 3 : 2, z = p.knapp || [0, -1e9]; /* schlimmer: sofort, gleich schlimm: erst nach einer Weile wieder */ if (k > z[0] || w.t - z[1] >= BAL.WEEK * (k > 2 ? 2 : 4)) { p.knapp = [k, w.t]; w.msg(p.id, k > 2 ? 'starving' : 'foodLow', k); } } else if (p.knapp && food >= use * 5) p.knapp = null;
  // Abgaben (bessere Haeuser zahlen mehr) und Heersold
  p.gold = Math.max(0, kasse - bezahlt); if (g > 0) p.stats.goldIn += g; wk.gold = g - bezahlt; if (Math.abs(wk.gold) >= 1) { const k = w.bld(p.keep); if (k) w.emit('float', { pl: p.id, x: k.cx, z: k.cz, y: k.y + 8, g: 'gold', n: Math.round(wk.gold) }); }
  virtues(w, p, L); trade(w, p); filth(w, p); crime(w, p);
  let army = 0; for (const u of w.units) if (u.pl === p.id && u.mil) army++; p.hist.push([w.t, Math.round(p.pop), N, Math.round(p.gold), Math.round(food), army, Math.round(p.honourAll)]); if (p.hist.length > 400) p.hist = p.hist.filter((_, i) => i % 2 === 0);
}
function virtues(w, p, L) {
  const v = p.virt, f = id => L.find(x => x.id === id)?.v || 0, up = (k, g) => { v[k] = Math.max(0, Math.min(100, v[k] * 0.94 + g)); }, fed = f('food') >= 0; p.pr = prestige(w, p); let ws = 0; for (const h of w.waste) if (h.pl === p.id) ws++;
  up('milte', (p.ration >= 4 ? 4 : p.ration === 3 ? 2.4 : p.ration === 2 && fed ? 0.8 : 0) + (p.tax <= 1 ? 2.5 : p.tax === 2 ? 1 : 0) + (w.staffed(p.id, 'healer') ? 1 : 0) + (f('bath') > 1 ? 1.2 : 0));
  up('maze', (p.tax >= 2 && p.tax <= 4 ? 2.6 : p.tax === 5 ? 1 : p.tax >= 7 ? -3 : 0) + Math.min(3, f('variety') * 0.9) + (ws <= 1 ? 1 : ws > 6 ? -1.5 : 0)); up('triuwe', p.cov.faith * 4.2 + (w.staffed(p.id, 'abbey') ? 1 : 0)); up('staete', Math.min(6, p.pr / 26)); up('zuht', (p.thieves ? 0 : 1.6) + (w.staffed(p.id, 'court') ? 1.4 : 0) + (w.staffed(p.id, 'guardhouse') ? 0.8 : 0) + (p.regime >= 1 && p.regime <= 4 ? 0.8 : -0.6));
  const h = (v.milte + v.maze + v.triuwe + v.staete + v.zuht) * BAL.HONOUR_PER_WEEK * (p.pop >= 50 ? 1 : 0.4); honour(w, p, h);
}
export function honour(w, p, n) { p.honour = Math.max(0, p.honour + n); if (n > 0) { p.honourAll += n; p.stats.honour += n; p.week.honour += n; } }
function trade(w, p) { if (w.handel(p.id) === null) return; for (const [g, a] of Object.entries(p.auto)) { let k = 0; if (a.max !== null) while (p.goods[g] - LOT >= a.max && k++ < 8) if (!w.cmd({ t: 'trade', pl: p.id, g, n: -LOT }).ok) break; if (a.min !== null) while (p.goods[g] < a.min && k++ < 8) if (!w.cmd({ t: 'trade', pl: p.id, g, n: LOT }).ok) break; } }
function filth(w, p) {
  const k = w.bld(p.keep), her = k ? w.nav.nearest(...w.door(k), p.id) : -1, hin = q => her < 0 || w.nav.reach(her, w.idx(q.x, q.z), p.id);
  if (her >= 0) for (const L of [w.waste, w.rats]) for (let i = L.length - 1; i >= 0; i--) if (L[i].pl === p.id && w.nav.solid[w.idx(L[i].x, L[i].z)] === 1) L.splice(i, 1); // zugebaut
  if (w.opt.waste && p.people > 12) { p.wa = (p.wa || 0) + p.people * BAL.WASTE_PER_HEAD; for (const b of w.blds) if (b.pl === p.id && (b.t === 'piggery' || b.t === 'tanner')) p.wa += 0.12; while (p.wa >= 1) { p.wa--; const L = w.blds.filter(b => b.pl === p.id && (b.t === 'house' || b.t === 'inn' || b.t === 'market' || b.t === 'piggery' || b.t === 'keep')), b = L[w.rng.int(L.length)], q = b && spotNear(w, b, hin); if (q && w.waste.length < 160) w.waste.push({ id: w.nid++, x: q[0], z: q[1], pl: p.id, t: w.t }); } }
  let ws = [], rt = 0; for (const h of w.waste) if (h.pl === p.id) ws.push(h); for (const r of w.rats) if (r.pl === p.id) rt++; if (w.opt.rats && ws.length > 5 && rt < 16 && w.rng.chance(Math.min(0.8, ws.length * 0.07))) { const h = ws[w.rng.int(ws.length)]; for (let i = 0; i < 3; i++) w.rats.push({ x: h.x + w.rng.range(-0.6, 0.6), z: h.z + w.rng.range(-0.6, 0.6), yaw: 0, pl: p.id }); if (!rt && w.t - (p.rattenT ?? -1e9) >= BAL.SORGE.wieder * BAL.WEEK) { p.rattenT = w.t; w.msg(p.id, 'rats', 1, h.x, h.z); } } else for (let i = w.rats.length - 1, n = Math.min(3, rt - (ws.length < 3 ? 0 : ws.length * BAL.RATTEN_JE_HAUFEN)); i >= 0 && n > 0; i--) if (w.rats[i].pl === p.id) { w.rats.splice(i, 1); n--; } // Ratten leben vom Unrat: Wird geräumt, ziehen sie ab
  if (w.opt.illness && p.people > 20) { const old = ws.filter(h => w.t - h.t > BAL.WEEK * 5).length, bath = w.staffed(p.id, 'bath') ? 0.5 : 1; let c = (old * 0.02 + rt * 0.012 + (p.ration < 2 ? 0.05 : 0) + ((p.sick || 0) - w.units.reduce((n, u) => n + (u.sick && u.inside && u.pl === p.id ? 0.6 : 0), 0)) * 0.05) * bath, k = 0; /* wer daheim im Bett liegt, steckt kaum noch jemanden an */ while (c > 0 && k++ < 6) { if (w.rng.chance(c)) infect(w, p); c -= 0.35; } }
}
export function infect(w, p) { const L = w.units.filter(u => u.u === 'civ' && u.pl === p.id && !u.sick && !u.leave && !u.crim && u.kind !== 'healer'); const u = L[w.rng.int(L.length)]; if (!u) return; u.alt = u.siteJob ? 0 : u.job; releaseWorker(w, u); u.sick = w.t + BAL.WEEK * 5; if ((p.sick = (p.sick || 0) + 1) === 1) w.msg(p.id, 'sick', 2, u.x, u.z, w.staffed(p.id, 'healer') || undefined); }
function crime(w, p) {
  if (!w.opt.crime || p.people < BAL.CRIME_FROM.people || p.rank < BAL.CRIME_FROM.rank) return; const g = w.staffed(p.id, 'guardhouse'), k = BAL.CRIME_BASE * p.people * (p.pop < 50 ? 2 : p.pop > 80 ? 0.6 : 1) * (p.tax >= 6 ? 1.6 : 1) * (g ? 0.7 : 1) * (1 - (p.regime - 3) * 0.12) * (1.2 - p.virt.zuht * 0.006); if ((p.thieves || 0) < 6 && w.rng.chance(Math.min(0.75, k))) { const L = w.units.filter(u => u.u === 'civ' && u.pl === p.id && !u.job && !u.sick && !u.leave && !u.crim), M = L.length ? L : w.units.filter(u => u.u === 'civ' && u.pl === p.id && !u.sick && !u.leave && !u.crim && !['priest', 'guard', 'judge', 'healer', 'nightman'].includes(u.kind)), u = M[w.rng.int(M.length)]; if (!u) return; releaseWorker(w, u); u.crim = 1; u.crT = 0; u.kind = 'thief'; if (!p.seen.crime) { p.seen.crime = 1; w.msg(p.id, 'crimeFirst', 1, u.x, u.z, g || undefined); } }
}
