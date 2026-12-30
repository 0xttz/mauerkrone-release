// Innere Wendeltreppen in Tuermen und Torhaeusern: Gänsemarsch Stufe um Stufe und echtes 1-gegen-1 mit Hoehenvorteil.
import { UNITS } from '../data/units.js';
import { TREPPEN_KAMPF, hatWendeltreppe, treppenAchse, treppenLage, treppenHoeheP, treppenSeite } from '../data/treppe.js';
import { setAnim, seg, recordEntry } from './move.js';
import { strike, face, settle } from './army.js';

const { abs, hypot, max, min, PI } = Math;

export function inTreppe(w, bId, side = null) {
  const L = [];
  for (const q of w.units) if (!q.rm && q.hp > 0 && q.trb === bId && (side === null || (q.trSide || 0) === side)) L.push(q);
  L.sort((a, b) => a.trp - b.trp || a.id - b.id);
  return L;
}

export function verlasseTreppe(w, u, arrivedTop) {
  u.trb = 0; u.trp = 0; u.trd = 0; u.trSide = 0; u.treppe = 0; u.lift = 0; u.lk = 0;
  if (arrivedTop !== null) u.up = arrivedTop ? 1 : 0;
}

export function kannTreppeBetreten(w, u, b, dir, startP, sideHint = 0) {
  if (!hatWendeltreppe(b) || b.prog < 1 || b.gone || !u.mil) return 'no';
  const ud = UNITS[u.u];
  if (!ud || ud.engine || ud.mount) return 'no';
  const side = sideHint ? (sideHint < 0 ? -1 : 1) : treppenSeite(b, u.x, u.z);
  const entry = startP !== undefined ? startP : dir > 0 ? 0.03 : 0.97;
  for (const q of inTreppe(w, b.id, side)) {
    if (w.foe(u.pl, q.pl)) continue;
    if (abs(q.trp - entry) < TREPPEN_KAMPF.abstand) return 'busy';
  }
  return 'ok';
}

function gleiteZu(u, x, y, z, maxSchritt = 0.42) {
  const dx = x - u.x, dz = z - u.z, dist = hypot(dx, dz);
  if (dist <= maxSchritt) {
    u.x = x; u.y = y; u.z = z;
    return true;
  }
  const f = maxSchritt / dist;
  u.x += dx * f; u.z += dz * f; u.y += (y - u.y) * f;
  u.yaw = Math.atan2(dx, dz);
  return false;
}

export function startTreppe(w, u, b, dir, startP, sideHint = 0) {
  const side = sideHint ? (sideHint < 0 ? -1 : 1) : treppenSeite(b, u.x, u.z);
  u.trb = b.id;
  u.trSide = side;
  u.trp = startP !== undefined ? max(0.02, min(0.98, startP)) : dir > 0 ? 0.03 : 0.97;
  u.trd = dir > 0 ? 1 : -1;
  u.treppe = 1;
  u.lift = 2;
  u.lk = 1;
  u.run = 0;
  const pose = treppenLage(b, u.trp, u.trd, side);
  if (gleiteZu(u, pose.x, pose.y, pose.z, 0.45)) u.yaw = pose.yaw;
}

function schrittMass(b, d, side = 0) {
  const ax = treppenAchse(b, side);
  const arc = hypot(2 * PI * ax.walkR * ax.turns, ax.top);
  return (d.spd * TREPPEN_KAMPF.tempo / 10) / max(1, arc);
}

function aussteigen(w, u, b, arrivedTop) {
  const side = u.trSide || 0;
  const n = u.path?.[u.pi];
  verlasseTreppe(w, u, arrivedTop);
  if (n !== undefined) {
    const S = w.nav.S, i = n % S, free = !arrivedTop && w.nav.solid[i] === 0;
    const tx = i % w.N + 0.5 + (free ? u.off * 0.4 : u.off * 0.25);
    const tz = ((i / w.N) | 0) + 0.5 + (free ? u.of2 * 0.4 : u.of2 * 0.25);
    const ty = arrivedTop ? w.nodeY(n) : w.hAt(tx, tz);
    if (!gleiteZu(u, tx, ty, tz, 0.48)) {
      u.y = ty;
      if (u.mil && arrivedTop) recordEntry(w, u, i, true);
      seg(w, u);
      return;
    }
    if (u.mil && arrivedTop) recordEntry(w, u, i, true);
    u.pi++;
    if (u.pi >= u.path.length) u.path = null;
    else seg(w, u);
    return;
  }
  const ax = treppenAchse(b, side);
  if (arrivedTop) {
    gleiteZu(u, b.cx, b.y + ax.top, b.cz, 0.48);
  } else {
    const tx = b.dx !== undefined && b.dx >= 0 ? b.dx + 0.5 : b.cx;
    const tz = b.dz !== undefined && b.dz >= 0 ? b.dz + 0.5 : b.cz;
    gleiteZu(u, tx, w.hAt(tx, tz), tz, 0.48);
  }
  u.path = null;
  settle(w, u);
}

export function tickTreppe(w, u, d) {
  const b = w.bld(u.trb);
  if (!b || b.gone || b.hp <= 0) {
    verlasseTreppe(w, u, null);
    u.path = null;
    settle(w, u);
    return;
  }
  const side = u.trSide || 0;
  const list = inTreppe(w, b.id, side), idx = list.indexOf(u);
  const below = idx > 0 ? list[idx - 1] : null;
  const above = idx >= 0 && idx + 1 < list.length ? list[idx + 1] : null;
  const stepP = schrittMass(b, d, side);

  // Direktes 1-gegen-1 nur mit den unmittelbaren Nachbarn in der Einerreihe
  let foe = null, fdist = 9;
  for (const nb of [below, above]) {
    if (!nb || !w.foe(u.pl, nb.pl)) continue;
    const dp = abs(nb.trp - u.trp);
    if (dp < fdist) { fdist = dp; foe = nb; }
  }
  if (foe) {
    if (fdist <= TREPPEN_KAMPF.kampfAbstand) {
      face(u, foe.x, foe.z);
      u.tg = foe.id;
      const mult = u.trp > foe.trp + 0.02 ? TREPPEN_KAMPF.hoehenBonusAtk : 1;
      strike(w, u, d, foe, mult);
      return;
    }
    const towards = (foe.trp - u.trp) * u.trd > 0;
    if (towards || u.st !== 'hold') {
      const dir = foe.trp > u.trp ? 1 : -1;
      const goal = foe.trp - dir * TREPPEN_KAMPF.abstand;
      const p = dir > 0 ? min(goal, u.trp + stepP) : max(goal, u.trp - stepP);
      // Prüfen, ob ein Kamerad in dieser Richtung im Weg steht
      const block = dir > 0 ? above : below;
      if (block && !w.foe(u.pl, block.pl) && abs(block.trp - p) < TREPPEN_KAMPF.abstand) {
        face(u, foe.x, foe.z);
        setAnim(w, u, 'guard');
        return;
      }
      u.trp = max(0.01, min(0.99, p));
      const pose = treppenLage(b, u.trp, dir, side);
      u.x = pose.x; u.y = pose.y; u.z = pose.z; u.yaw = pose.yaw;
      setAnim(w, u, 'walk');
      return;
    }
  } else {
    u.tg = 0;
  }

  // Abstand im Gaensemarsch zu eigenen Leuten halten; Gegenverkehr laesst sich langsam vorbeiquetschen
  const ahead = u.trd > 0 ? above : below;
  let speedScale = 1;
  if (ahead && !w.foe(u.pl, ahead.pl)) {
    const gap = abs(ahead.trp - u.trp);
    if (gap < TREPPEN_KAMPF.abstand) {
      if (ahead.trd === -u.trd && !ahead.tg && !u.tg && (u.id < ahead.id || gap >= TREPPEN_KAMPF.abstand * 0.45)) {
        speedScale = 0.5;
      } else {
        const pose = treppenLage(b, u.trp, u.trd, side);
        u.yaw = pose.yaw;
        setAnim(w, u, 'idle');
        return;
      }
    }
  }

  // Erst weich von der Wehrgangspforte / Schwelle zur Wendeltreppe gleiten, statt zu springen
  const curPose = treppenLage(b, u.trp, u.trd, side);
  if (hypot(curPose.x - u.x, curPose.z - u.z) > 0.48 && !foe) {
    gleiteZu(u, curPose.x, curPose.y, curPose.z, 0.42);
    setAnim(w, u, 'walk');
    return;
  }

  u.trp += u.trd * stepP * speedScale;
  const nextNode = u.path?.[u.pi];
  const exitToWall = u.trd < 0 && nextNode !== undefined && nextNode >= w.nav.S && w.bld(w.occ[nextNode - w.nav.S]) !== b;
  const targetMin = exitToWall ? treppenHoeheP(b, w.nodeY(nextNode)) : 0;
  if (u.trp >= 1 || u.trp <= targetMin) {
    aussteigen(w, u, b, u.trp >= 1 || exitToWall);
    return;
  }
  const pose = treppenLage(b, u.trp, u.trd, side);
  if (gleiteZu(u, pose.x, pose.y, pose.z, 0.48)) u.yaw = pose.yaw;
  setAnim(w, u, 'walk');
}
