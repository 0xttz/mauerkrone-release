// Regung: Worauf die Leute antworten, gleich ob sie Arbeit haben oder nicht. Feinde in der Nähe, ein brennendes Dach, ein Toter, ein Dieb, das Fieber.
// people.js ruft schreck() und feuer(), jobs.js die Schritte dazu (OP: hide, loesch). Unterbrochen wird wie beim Tageslauf mit Schritten vor der laufenden Arbeit (unterbrich).
// Gespeichert werden p.alarm { t Beginn, x, z Ort des Feindes, pl wessen Leute, bis } und je Person u.pause, u.pauseT, u.alt (Betrieb vor der Krankheit).
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';
import { GOODS } from '../data/goods.js';
import { TER } from '../data/terrain.js';
import { PLATZ } from '../data/musse.js';
import { SCHRECK, BRAND, TRAUER } from '../data/regung.js';
import { verdeckt } from './army.js';
import { hyp } from './unit.js';
import { hatTuer } from '../data/tageslauf.js';
import { leavingHouse } from './house-entry.js';
import { go, shun, releaseWorker, einstellen, eintauchen } from './jobs.js';
import { merke } from './person.js';
import { verwandt } from './runde.js';
import { absteigen } from './fuhre.js';
import { himmel, insHaus, unterbrich, hatDach, erreicht, kommtHin, heim } from './tageslauf.js';

const leer = q => UNITS[q.u]?.engine && !q.cw?.length, wach = u => u.u === 'civ' && u.hp > 0 && !u.rm && !u.leave && !u.sick && !u.crim;
const evadeWait = 12;
const lauf = (x, z, v = 1.35) => ['go', x, z, v], blick = (x, z, X, Z) => Math.atan2(X - x, Z - z);

// ---------- Feinde ----------
// Wer auf dem Weg ist oder angreift, schreckt von weitem. Wer nur in seinem Lager sitzt, auf seiner Mauer steht oder als Wolf durch den Wald streift, erst aus der Nähe
function droht(w, q) {
  if (UNITS[q.u]?.stealth && w.map.ter[w.idx(q.x, q.z)] === TER.FOREST && w.t - (q.sT || -99) >= 40) return 4.5;
  if (UNITS[q.u]?.beast) return SCHRECK.wild; if (q.o || q.tg || q.til > w.t || q.st === 'attack') return SCHRECK.weit;
  const p = w.pl[q.pl]; return p && hyp(q.x - p.sx, q.z - p.sz) > SCHRECK.fern ? SCHRECK.weit : SCHRECK.nah; // ein Heer vor fremden Mauern droht auch, wenn es wartet
}
function kaempft(q) {
  if (!q.mil || q.hp <= 0 || q.rm || q.crew || q.inside || q.under || leer(q)) return false;
  const d = UNITS[q.u];
  return d.dmg || d.rdmg || d.boom;
}
const canSpot = (w, u, enemy, range, distance = hyp(enemy.x - u.x, enemy.z - u.z)) => distance <= range
  && kommtHin(w, enemy, u) && !verdeckt(w, enemy, u);
// Droht jemandem von Burg pl an dieser Stelle etwas? Mauern dazwischen zählen: Von draußen nahe am Ring stört die Arbeit im Hof nicht
export function bedroht(w, pl, x, z, r = SCHRECK.weit) {
  let found = null;
  w.someNear(x, z, r, q => {
    if (!kaempft(q) || !w.foe(q.pl, pl)) return false;
    const d = hyp(q.x - x, q.z - z);
    if (d > SCHRECK.nah && d > droht(w, q) + r - SCHRECK.weit) return false;
    if (erreicht(w, q, x, z) || (d <= SCHRECK.nah && (UNITS[q.u].rng || w.nav.solid[w.idx(x, z)]) && !verdeckt(w, q, { x, z, y: w.hAt(x, z) }))) {
      found = q; return true;
    }
    return false;
  });
  return found;
}
// A witness warns immediate neighbors on the next check, only while still seeing the threat.
export function schreck(w) {
  const T = w.t, K = w._schreckK ||= []; K.length = 0;
  let maxR = 0;
  for (let i = 0; i < w.units.length; i++) {
    const q = w.units[i];
    if (kaempft(q)) {
      const r = droht(w, q);
      if (r > maxR) maxR = r;
      K.push(q, r);
    }
  }
  const hasK = K.length > 0;
  const sah = [], calls = [];
  for (let ui = 0; ui < w.units.length; ui++) {
    const u = w.units[ui];
    if (u.u !== 'civ' || u.rm || u.leave || u.inside || u.hp <= 0) continue;
    const p = w.pl[u.pl]; if (!p || !p.alive) continue;
    const hit = T - (u.ht || -99) <= 10 && u.hb && w.foe(u.pl, w.unit(u.hb)?.pl ?? u.pl);
    if (hit && u.job && w.bld(u.job)) shun(w, w.bld(u.job));
    let nah = null, nd = 1e9, rot = 0, bestOrd = 1e9;
    if (hasK) {
      w.forNear(u.x, u.z, maxR, q => {
        if (!kaempft(q) || !w.foe(q.pl, u.pl)) return;
        const r = droht(w, q);
        const d = hyp(q.x - u.x, q.z - u.z);
        if (d > r) return;
        if (d < nd || (d === nd && q.id < bestOrd)) {
          if (canSpot(w, u, q, r, d)) { nd = d; nah = q; rot = r; bestOrd = q.id; }
        }
      }, u.pl);
    }
    if (!hit && !nah) {
      if (lostShelter(w, u)) {
        const alarm = p.alarm;
        inDeckung(w, u, alarm?.bis >= T && kommtHin(w, alarm, u) ? alarm : null);
      }
      continue;
    }
    // Waiting for a sortie can outlast the alarm. This is still the first flight.
    const fleeing = u.pause === 'alarm' && (u.pauseT > T || shelterId(u));
    const b = !hit && rot !== SCHRECK.wild && u.job && !fleeing ? w.bld(u.job) : null;
    if (b && hyp(u.x - b.cx, u.z - b.cz) < 14) { const her = T - (b.angst ?? -9999); if (her > 100 && her < SCHRECK.angst) shun(w, b); b.angst = T; } // zweimal kurz nacheinander vom selben Platz verjagt: dann lässt man es dort bleiben
    if (nah && rot === SCHRECK.weit) {
      (sah[u.pl] ||= new Set()).add(nah);
      if (u.pause === 'alarm' && u.pauseT === T + SCHRECK.dauer - 10) calls.push([u, nah]);
    }
    inDeckung(w, u, nah || w.unit(u.hb));
  }
  for (let i = 0; i < calls.length; i++) {
    const [witness, enemy] = calls[i];
    w.forNear(witness.x, witness.z, SCHRECK.nah, u => {
      if (u.pl !== witness.pl || !wach(u) || u.inside || (u.pause === 'alarm' && u.pauseT > T)) return;
      if (kommtHin(w, enemy, u) && !verdeckt(w, witness, u)) inDeckung(w, u, enemy);
    });
  }
  for (let pi = 0; pi < w.pl.length; pi++) {
    const p = w.pl[pi];
    for (const q of sah[p.id] || []) {
      let count = 0;
      for (let ki = 0; ki < K.length; ki += 2) {
        const c = K[ki], r = K[ki + 1];
        if (r !== SCHRECK.weit || !w.foe(c.pl, p.id) || c.pl !== q.pl || hyp(c.x - q.x, c.z - q.z) >= 14 || !kommtHin(w, c, q) || verdeckt(w, c, q)) continue;
        if (++count >= SCHRECK.schar) break;
      }
      if (count < SCHRECK.schar) continue;
      if (!p.alarm) laeute(w, p);
      p.alarm = { t: p.alarm?.t ?? T, x: q.x, z: q.z, pl: q.pl, bis: T + SCHRECK.dauer };
      break;
    }
    if (!p.alarm) continue; if (p.alarm.bis < T) { p.alarm = null; continue; }
    const R = Math.min(SCHRECK.ruf, SCHRECK.weit + (T - p.alarm.t) * SCHRECK.schall);
    w.forNear(p.alarm.x, p.alarm.z, R, u => {
      if (!wach(u) || u.pl !== p.id || u.inside) return;
      if (u.pause === 'alarm' && u.pauseT > T) {
        // Keep waiting between warnings, but let the normal alarm expiry trigger reassessment.
        const order = u.q[0];
        if (order?.[0] === 'do' && order[4] === 'evade' && kommtHin(w, p.alarm, u)) order[2] = evadeWait;
      } else if (kommtHin(w, p.alarm, u)) inDeckung(w, u, p.alarm);
    });
  }
}
// Sturmglocke: die Kirche, sonst die Wachstube, sonst das Horn der Burg
function laeute(w, p) {
  if ((p.seen.glocke || 0) > w.t) return; p.seen.glocke = w.t + SCHRECK.glocke; let b = null, n = 0; for (const c of w.blds) if (c.pl === p.id && c.prog >= 1 && !c.att) { const v = BLD[c.t].faith ? 3 : c.t === 'guardhouse' ? 2 : c.t === 'keep' ? 1 : 0; if (v > n) { n = v; b = c; } } if (b) w.sfx('bell_alarm', b.cx, b.cz, 0.7);
}
// Minimum distance at the destination, squared. Reject a segment that cuts
// through the melee, but let someone already caught in it move away.
function clearance(u, x, z, threats) {
  const dx = x - u.x, dz = z - u.z, length2 = dx * dx + dz * dz;
  let nearest = Infinity;
  for (const enemy of threats) {
    const ex = enemy.x - u.x, ez = enemy.z - u.z;
    const t = Math.min(1, (ex * dx + ez * dz) / (length2 || 1));
    if (t > 0 && (ex - t * dx) ** 2 + (ez - t * dz) ** 2 < SCHRECK.nah ** 2) return -1;
    nearest = Math.min(nearest, (enemy.x - x) ** 2 + (enemy.z - z) ** 2);
  }
  return nearest;
}

// Probe eight short rays. Walkable fields count as open ground.
function evade(w, u, threats) {
  let best = null, distance = clearance(u, u.x, u.z, threats);
  for (let i = 0; i < 8; i++) {
    const angle = (i + u.id % 8) * Math.PI / 4;
    const dx = Math.round(Math.cos(angle)), dz = Math.round(Math.sin(angle));
    let x = Math.floor(u.x) + 0.5, z = Math.floor(u.z) + 0.5;
    for (let j = 0; j < (dx && dz ? 4 : 6); j++) {
      if (!frei(w, x + dx, z + dz) || (dx && dz && (!frei(w, x + dx, z) || !frei(w, x, z + dz)))) break;
      x += dx; z += dz;
    }
    if (w.idx(x, z) === w.idx(u.x, u.z)) continue;
    const d = clearance(u, x, z, threats);
    if (d > distance && erreicht(w, u, x, z)) { best = lauf(x, z, 1.45); distance = d; }
  }
  return best;
}

function shelterId(u) {
  const order = u.q[0];
  if (u.pause !== 'alarm' || order?.[0] !== 'go' || !order[4]) return 0;
  // The shelter detour ends with hide and a step back to the door.
  const hide = u.q[order[4] - 2];
  return hide?.[0] === 'hide' ? hide[1] : 0;
}

// A removed house no longer offers a hiding place or a raised sill.
// Keep work and cargo scheduled after the visit, even for sleeping workers.
export function endHouseVisits(w, b) {
  const visit = order => order[0] === 'in' ? order[5] === b.id : order[0] === 'hide' && order[1] === b.id;
  for (const u of w.units) {
    if (u.u !== 'civ') continue;
    if (u.heim === b.id) { u.heim = 0; merke(w, u, 'haus'); }
    if (u.inside === b.id || u.inb === b.id) {
      if (u.inside === b.id) u.inside = 0;
      if (u.inb === b.id) u.inb = 0;
      if (!u.up) u.y = w.hAt(u.x, u.z);
    }
    if (shelterId(u) === b.id) {
      // Preserve the detour length so an interrupted delivery survives the change of shelter.
      inDeckung(w, u, null);
      continue;
    }
    if (!u.q.some(visit)) continue;
    const first = u.q[0];
    u.q = u.q.filter((order, i, queue) => !visit(order) &&
      !(order[0] === 'go' && queue[i + 1]?.[0] === 'in' && visit(queue[i + 1])));
    if (u.q[0] !== first) {
      u.path = null;
      u.wait = 0;
      if (u.pause === 'alarm' || u.pause === 'schlaf' || u.pause === 'wetter' || u.pause === 'schenke') {
        u.pause = '';
        u.pauseT = u.scare = 0;
      }
    }
  }
}

function lostShelter(w, u) {
  const id = shelterId(u);
  if (!id) return false;
  const b = w.bld(id);
  return !b || b.pl !== u.pl || !hatDach(b);
}

function waitingAtGate(w, u) {
  const next = u.path?.[u.pi];
  if (next === undefined || u.up || w.nav.solid[next] !== 2 || w.nav.solid[w.idx(u.x, u.z)] === 2) return false;
  const b = w.bld(w.occ[next]), gate = b && (b.gate || w.bridgeGate(b));
  return gate && gate.w === 0 && gate.open < 0.8;
}

export function inDeckung(w, u, q) {
  const T = w.t, order = u.q[0], alarm = u.pause === 'alarm';
  if (order?.[0] === 'hide' || absteigen(w, u)) return; // vom Ochsenkarren springt er erst ab, beim nächsten Blick läuft er
  // A running order records the length of the detour so a change of destination
  // replaces just that prefix, keeping cargo and the interrupted job intact.
  const running = alarm && order?.[0] === 'go' && order[4];
  const waiting = alarm && order?.[0] === 'do' && order[4] === 'evade';
  if (!running && !waiting && alarm && u.pauseT > T && u.q.some(s => s[0] === 'hide')) return;
  const threats = w.near(u.x, u.z, SCHRECK.weit).filter(e => kaempft(e) && w.foe(e.pl, u.pl) && canSpot(w, u, e, droht(w, e)));
  if (q && !threats.includes(q)) threats.push(q);
  let blocked = false;
  if (running && !lostShelter(w, u)) {
    const required = u.q[1]?.[4] === 'evade' ? 0 : SCHRECK.nah ** 2;
    if (clearance(u, order[1], order[2], threats) >= required && (!u.path || clearance(u, u.tx, u.tz, threats) >= 0)) {
      if (!waitingAtGate(w, u)) return;
      blocked = true;
    }
  }
  const takeCover = s => {
    u.scare = T + 90;
    if (s[0][0] === 'go') s[0][4] = s.length;
    if (running || waiting) { u.q.splice(0, running || 1, ...s); u.path = null; u.wait = 0; }
    else if (u.job || u.crim) unterbrich(w, u, s);
    else { u.q = s; u.path = null; u.wait = 0; u.carry = null; u.cn = 0; }
    u.pause = 'alarm'; u.pauseT = T + SCHRECK.dauer;
  };
  const h = u.inb ? w.bld(u.inb) : null;
  if (h && hatDach(h) && BLD[h.t].walk === 'block') return takeCover(insHaus(w, h, T + 90, 0, h.id));
  let best = null, bd = Infinity;
  for (const b of w.blds) {
    if (b.pl !== u.pl || BLD[b.t].walk !== 'block' || !hatDach(b)) continue;
    const [x, z] = w.door(b), d = hyp(x - u.x, z - u.z);
    if (d > SCHRECK.haus || (running && x === order[1] && z === order[2])) continue;
    const cost = Math.round(d + (q ? Math.max(0, d - hyp(x - q.x, z - q.z)) * 1.5 : 0)) - (b.t === 'keep' ? 8 : 0);
    if (cost > bd || (cost === bd && b.id !== u.heim && b.id !== u.job)) continue;
    // Only switch to a clear approach on this side. Avoid switching between doors behind the same gate.
    if (blocked && !w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), u.pl)) continue;
    if (clearance(u, x, z, threats) >= SCHRECK.nah ** 2 && erreicht(w, u, x, z)) { bd = cost; best = b; }
  }
  if (best) return takeCover(insHaus(w, best, T + 90, 1.45));
  if (blocked) return; // Keep the original route for reopening.
  const run = q && evade(w, u, threats);
  const pause = ['do', 'idle', evadeWait, q ? blick(u.x, u.z, q.x, q.z) : u.yaw, 'evade'];
  takeCover(run ? [run, pause] : [pause]);
}
// OP.hide fragt, wenn die Zeit um ist: Ist die Luft rein, auch dort, wo es hingeht?
export function drinbleiben(w, u, b) {
  if (b.burn > 0) return false; const [x, z] = w.door(b); if (bedroht(w, u.pl, x, z, SCHRECK.weit + 2)) return true; if (u.pause === 'wetter' && himmel(w).sturm) return true;
  const a = w.pl[u.pl]?.alarm; if (a && a.bis > w.t && hyp(a.x - x, a.z - z) < SCHRECK.ruf) return true;
  return unsafeResume(w, u, x, z);
}

// After hiding or evading in the open, check the interrupted walk before resuming.
export function unsafeResume(w, u, x, z) {
  // A builder resumes via siteJob, without a queued walk to the delivery point.
  const next = u.q.slice(1, 4).find(o => o[0] === 'go');
  const job = u.siteJob?.phase === 'carry' ? u.siteJob : null;
  if (!next && !job) return false;
  const tx = next ? next[1] : job.tx, tz = next ? next[2] : job.tz;
  if (bedroht(w, u.pl, tx, tz)) return true;
  return u.pause === 'alarm' && unsafeReturn(w, u.pl, x, z, tx, tz);
}

// Check the direct walk without requesting a path or guessing a detour around obstacles.
function unsafeReturn(w, pl, x, z, endX, endZ) {
  const dx = endX - x, dz = endZ - z, length = hyp(dx, dz);
  if (!length || !w.nav.clear(w.idx(x, z), w.idx(endX, endZ), pl)) return false;
  return w.some(x + dx / 2, z + dz / 2, length / 2 + SCHRECK.weit, q => {
    if (!kaempft(q) || !w.foe(q.pl, pl)) return false;
    const t = ((q.x - x) * dx + (q.z - z) * dz) / (length * length);
    if (t <= 0 || t >= 1) return false;
    const px = x + t * dx, pz = z + t * dz;
    return hyp(q.x - px, q.z - pz) <= droht(w, q) && erreicht(w, q, px, pz);
  });
}

// ---------- Feuer ----------
// Alle fünf Takte: Wer im brennenden Haus ist, muss heraus und greift zum Eimer. Dazu kommen die Nächsten, die übrigen schauen zu
export function feuer(w) {
  for (const b of w.blds) {
    if (!(b.burn > 0) || b.pl < 0 || b.gone) continue; const p = w.pl[b.pl]; if (!p?.alive) continue; const krieg = bedroht(w, b.pl, b.cx, b.cz, 11), N = []; let n = 0;
    for (const u of w.near(b.cx, b.cz, BRAND.weit)) {
      if (!wach(u) || u.pl !== b.pl) continue; const loescht = u.q.some(s => s[0] === 'loesch' && s[1] === b.id), drin = u.inside === b.id || (u.inb === b.id && BLD[b.t].walk === 'block'); if (loescht) { n++; continue; }
      // Preserve the current escape and its return orders unless the shelter itself is on fire.
      if (u.pause === 'alarm' && u.inside !== b.id && u.q.some(s => s[0] === 'hide' || s[4] === 'evade')) continue;
      if (drin || u.job === b.id) { if (u.inside && !drin && hyp(u.x - b.cx, u.z - b.cz) > BRAND.weckt) continue; heraus(w, u, b, krieg); n++; } else if (!krieg && !(u.scare > w.t) && !u.carry && !(u.inside && hyp(u.x - b.cx, u.z - b.cz) > BRAND.weckt) && (!(u.pauseT > w.t) || !u.pause || u.pause === 'schlaf')) N.push(u);
    }
    if (krieg) continue; const soll = Math.min(BRAND.helfer, 3 + ((b.w * b.d) >> 3)), kost = u => hyp(u.x - b.cx, u.z - b.cz) + (u.job ? 9 : 0) + (u.inside ? 5 : 0); let neu = 0; N.sort((a, c) => kost(a) - kost(c) || a.id - c.id);
    for (const u of N) { if (n >= soll || neu > 0) break; if (u.job && (kost(u) > 24 || BLEIBT.has(BLD[w.bld(u.job)?.t]?.job?.k))) continue; hilf(w, u, [['loesch', b.id, n]], 'feuer', 900); n++; neu++; } // einer nach dem anderen, nicht alle im selben Augenblick
    if ((w.t + b.id) % 40 < 5) gaffen(w, b, N);
  }
}
const BLEIBT = new Set(['fire', 'guard', 'heal']); // Löschleute, Wächter und Heilerin haben ihre eigene Pflicht
const hilf = (w, u, S, grund, n) => { if (u.job) unterbrich(w, u, S); else { u.q = S; u.path = null; u.wait = 0; u.carry = null; u.cn = 0; } u.pause = grund; u.pauseT = w.t + n; };
// Heraus aus dem brennenden Haus: erst ins Freie, dann löschen. Steht der Feind davor, nur weg
function heraus(w, u, b, krieg) {
  // Let hide release residents in order, even if the fire check runs this tick.
  if (hatTuer(b) && u.inside === b.id && u.q[0]?.[0] === 'hide') { u.wait = 0; return; }
  if (u.q[0]?.[0] === 'hide' && u.inside === b.id) u.q.shift(); u.inside = 0; if (krieg) { u.pause = ''; const h = u.inb; u.inb = 0; inDeckung(w, u, krieg); if (!u.inb && h) u.inb = h; return; }
  if (u.pause === 'feuer' && u.pauseT > w.t) return; if (u.carry && u.cn > 0 && GOODS[u.carry]) w.give(u.pl, u.carry, u.cn); u.carry = null; u.cn = 0;
  // Finish the outward step before turning towards the well.
  const exit = hatTuer(b) && leavingHouse(u, b) ? u.q.shift() : null;
  const bucket = ['loesch', b.id, u.id % BRAND.helfer];
  hilf(w, u, exit ? [exit, bucket] : [bucket], 'feuer', 900);
}
// Ein Eimer nach dem anderen. o: ['loesch', Haus, Platz in der Kette]
export function loesch(w, u, o) {
  const b = w.bld(o[1]); if (!b || !(b.burn > 0) || bedroht(w, u.pl, u.x, u.z, 9)) { const aus = b && !(b.burn > 0), E = aus && EIMER.has(u.carry) && !u.up && zurueck(w, u, b); if (EIMER.has(u.carry) && !E) { u.carry = null; u.cn = 0; } u.pauseT = w.t + (E ? 200 : 0); u.q.splice(1, 0, ['do', aus ? 'cheer' : 'idle', 14 + u.id % 13], ...(E || [])); return 1; }
  const W = wasser(w, u, b), S = []; u.pauseT = w.t + 300;
  if (!o[3]) { o[3] = 1; merke(w, u, 'brand'); if (u.job === b.id && W && hyp(W[0][0] - b.cx, W[0][1] - b.cz) > 7) { const [x, z] = kette(w, u, b, W, o[2] || 0), a = blick(x, z, b.cx, b.cz); u.q.unshift(lauf(x, z), ['in', x, z, a], ['do', 'dig', 18, a], ['fn', 'dowse', b.id, BRAND.erde]); u.path = null; return 0; } } // wem das Haus gehört, der schlägt erst einmal selbst auf die Flammen ein, ehe er zum Brunnen rennt
  const P = kette(w, u, b, W, o[2] || 0), y = blick(P[0], P[1], b.cx, b.cz);
  if (W && u.carry !== 'bucket') { const [x, z, a] = W[(o[2] || 0) % W.length]; S.push(lauf(x, z), ['in', x, z, a], ...eintauchen(a)); } // Wasser holen
  S.push(lauf(P[0], P[1], 1.25), ['in', P[0], P[1], y], ...(W ? [['do', 'pour', 8, y], ['fn', 'dowse', b.id, BRAND.eimer], ['load', 'loescheimer', 1]] : [['do', 'dig', 16, y], ['fn', 'dowse', b.id, BRAND.erde]])); // ohne Wasser in der Nähe hilft nur Erde
  u.q.unshift(...S); u.path = null; return 0;
}
const EIMER = new Set(['bucket', 'loescheimer']);
// Das Feuer ist aus: Der Eimer kommt dorthin zurück, wo er her ist, wenn es nicht weit ist
function zurueck(w, u, b) {
  const W = wasser(w, u, b), P = W?.[u.id % W.length]; if (!P || hyp(P[0] - u.x, P[1] - u.z) > BRAND.heimweg) return null; return [go(P[0], P[1]), ['in', P[0], P[1], P[2]], ['do', 'setz', 3, P[2]], ['drop'], ['do', 'setz', 2, P[2]]];
}
// Wo gibt es Wasser? Plätze am nächsten Brunnen oder Teich, sonst am Ufer oder Graben: [[x, z, Blick] …] oder null
function wasser(w, u, b) {
  const safe = (x, z) => erreicht(w, u, x, z) && !bedroht(w, u.pl, x, z);
  let best = null, distance = BRAND.wasser;
  for (const source of w.blds) {
    if (source.pl !== u.pl || source.prog < 1 || source.burn > 0 || !['well', 'fountain', 'pond'].includes(source.t)) continue;
    const d = hyp(source.cx - b.cx, source.cz - b.cz);
    if (d >= distance || !erreicht(w, u, ...w.door(source))) continue;
    const spots = [];
    for (const [x, z, angle] of BRAND.becken[source.t] || PLATZ[source.t]?.[0]?.[1].p || []) {
      const [X, Z] = w.toWorld(source, x, z);
      if (frei(w, X, Z) && safe(X, Z)) spots.push([X, Z, (angle || 0) + source.rot * Math.PI / 2]);
    }
    if (!spots.length) {
      const [x, z] = w.door(source);
      if (!safe(x, z)) continue;
      spots.push([x, z, blick(x, z, source.cx, source.cz)]);
    }
    best = spots;
    distance = d;
  }
  if (best) return best;
  const R = 16, N = w.N, ter = w.map.ter, L = [], nass = i => ter[i] === TER.DEEP || ter[i] === TER.SHALLOW || w.moat[i] === 2; for (let z = Math.max(2, b.cz - R | 0); z < Math.min(N - 2, b.cz + R); z++) for (let x = Math.max(2, b.cx - R | 0); x < Math.min(N - 2, b.cx + R); x++) { const i = z * N + x; if (nass(i) || !frei(w, x + 0.5, z + 0.5)) continue; for (const [j, a] of [[1, Math.PI / 2], [-1, -Math.PI / 2], [N, 0], [-N, Math.PI]]) if (nass(i + j)) { L.push([x + 0.5, z + 0.5, a, hyp(x + 0.5 - b.cx, z + 0.5 - b.cz)]); break; } }
  L.sort((p, q) => p[3] - q[3]); const K = []; for (const q of L) { if (K.length > 4) break; if (safe(q[0], q[1])) K.push(q); } return K.length ? K : null;
}
const frei = (w, x, z) => { const i = w.idx(x, z); return w.inside(x, z, 2) && w.nav.solid[i] === 0 && !w.wk[i]; };
// Platz k vor dem brennenden Haus, gut eine Kachel vor der Wand, auf der Seite zum Wasser hin dicht an dicht
function kette(w, u, b, W, k) {
  const m = 1.35, x0 = b.x - m, z0 = b.z - m, x1 = b.x + b.w + m, z1 = b.z + b.d + m, [X, Z] = W ? W[0] : w.door(b), L = [], dazu = (x, z) => { if (frei(w, x, z) && erreicht(w, u, x, z)) L.push([x, z, hyp(x - X, z - Z)]); };
  for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / Math.ceil((x1 - x0) / 1.1)) { dazu(x, z0); dazu(x, z1); } for (let z = z0 + 1.1; z < z1 - 0.5; z += 1.1) { dazu(x0, z); dazu(x1, z); } if (!L.length) { const [x, z] = w.door(b); return [x, z]; } L.sort((p, q) => p[2] - q[2]); return L[k % L.length];
}
// Wer sonst in der Nähe ist, bleibt stehen und schaut in die Flammen
function gaffen(w, b, N) {
  let n = 0; for (const u of N) { if (n > 4) break; if (u.job || u.inside || (u.pauseT > w.t && u.pause)) continue; const d = hyp(u.x - b.cx, u.z - b.cz); if (d > 12) break; const a = blick(b.cx, b.cz, u.x, u.z) + (n % 2 ? 0.25 : -0.25) * n, r = Math.max(b.w, b.d) / 2 + 3 + (n % 3) * 0.6, x = b.cx + Math.sin(a) * r, z = b.cz + Math.cos(a) * r; if (!frei(w, x, z)) continue; const y = blick(x, z, b.cx, b.cz); hilf(w, u, [go(x, z), ['in', x, z, y], ['do', n % 2 ? 'talk' : 'idle', 40 + w.rng.int(50), y]], 'gaffen', 160); n++; }
}

// ---------- Ein Toter ----------
// Wer nah steht, erschrickt; die Nächsten knien nieder. Steht der Mörder noch da, läuft man weg: das macht schreck()
export function trauer(w, t) {
  if (t.u !== 'civ' && t.u !== 'lord') return;
  const r = Math.max(TRAUER.weit, 16);
  const Z = w.near(t.x, t.z, r).filter(u => u !== t && wach(u) && u.pl === t.pl && !u.inside && !(u.scare > w.t) && !(u.pause === 'feuer' && u.pauseT > w.t) && (verwandt(u, t) || hyp(u.x - t.x, u.z - t.z) <= TRAUER.weit))
    .sort((a, b) => (verwandt(a, t) ? 0 : 1) - (verwandt(b, t) ? 0 : 1) || hyp(a.x - t.x, a.z - t.z) - hyp(b.x - t.x, b.z - t.z) || a.id - b.id);
  if (!Z.length || bedroht(w, t.pl, t.x, t.z)) return;
  let k = 0; // so viele knien schon. Fehlt einem der Platz neben dem Toten, kniet der Nächste
  Z.slice(0, TRAUER.zahl).forEach((u, i) => {
    const a = blick(t.x, t.z, u.x, u.z) + (i % 2 ? 0.5 : -0.5) * (i > 1 ? 1 : 0), r = 0.85 + (i % 2) * 0.3, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r, y = blick(u.x, u.z, t.x, t.z), hin = k < TRAUER.knien && frei(w, x, z) && erreicht(w, u, x, z), hier = !hin && k < TRAUER.knien && u.inb > 0 && u.inb === t.inb && hyp(u.x - t.x, u.z - t.z) < TRAUER.hier; if (hin || hier) k++; // im selben Bau, etwa auf den Stufen der Burg, kniet er, wo er steht
    hilf(w, u, hin ? [['do', 'idle', 3 + i * 2, y], go(x, z), ['in', x, z, blick(x, z, t.x, t.z)], ['do', 'pray', 60 + w.rng.int(50)]] : hier ? [['do', 'idle', 3 + i * 2, y], ['do', 'pray', 60 + w.rng.int(50), y]] : [['do', 'idle', 30 + w.rng.int(40), y]], 'trauer', 200);
  });
}

// ---------- Ein Dieb ----------
// Wer es sieht, dreht sich um und schimpft. Festhalten muss ihn die Wache
export function zeugen(w, d) {
  const Z = w.near(d.x, d.z, 4.5).filter(u => u !== d && wach(u) && u.pl === d.pl && !u.inside && !u.carry && !(u.pauseT > w.t)).slice(0, 3); if (!Z.length) return; w.sfx('boo', d.x, d.z, 0.4);
  for (const u of Z) { const y = blick(u.x, u.z, d.x, d.z); hilf(w, u, [['do', 'schimpfen', 18 + w.rng.int(14), y], ['do', 'talk', 20 + w.rng.int(20), y]], 'dieb', 60); }
}

// ---------- Das Fieber ----------
// Wer krank wird, geht heim und bleibt liegen. Nur wer kein Dach hat, kauert, wo er ist
export function krank(w, u) {
  if (u.q.length) return; u.pause = ''; u.pauseT = 0; const h = heim(w, u); u.q = h ? insHaus(w, h, u.sick + 5, 0, u.inb) : [['do', 'ill', 60]]; for (const s of u.q) if (s[0] === 'hide') s[3] = 'k'; u.path = null;
}
// Wieder gesund: Die alte Stelle ist seine. Wer dort am kürzesten ist, war die Vertretung und sucht sich etwas anderes
export function genesen(w, u) {
  const b = w.bld(u.alt), seit = u.seit; u.alt = 0; u.inside = 0; u.q = []; u.path = null; if (!b || b.pl !== u.pl || !b.on || b.prog < 1 || !b.ws || b.burn > 0) return;
  if (b.ws.length >= BLD[b.t].w) { const v = b.ws.map(id => w.unit(id)).reduce((a, c) => (c && (!a || c.seit > a.seit) ? c : a), null); if (!v || v.seit <= seit) return; releaseWorker(w, v); } einstellen(w, u, b); u.seit = seit;
}
