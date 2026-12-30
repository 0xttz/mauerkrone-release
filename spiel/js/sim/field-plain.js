import { wingCharge } from './field-charge.js';
import { flankArchers } from './field-targets.js';
import { SCHLACHT } from '../data/schlacht.js';
import { UNITS } from '../data/units.js';
import { verband } from './verband.js';

const sideOf = (x, cx = 72) => x >= cx ? 1 : -1;
const lane = (side, offset, cx = 72) => cx + side * offset;

// Once Hartnid pins the west, Hadmar's outside company can pass a stalled
// inner rank to engage a second, visible formation on its right.
function flankTarget(v, infantry, local) {
  if (v.ph !== 'marsch' || v.st !== 1 || v.zg || v.bef !== 'vor') return;
  const distance = u => Math.hypot(u.x - v.mx, u.z - v.mz);
  const inner = infantry.find(f => f.ph === 'gedraenge' && f.mx < v.mx && f.mz > v.mz &&
    Math.hypot(f.mx - v.mx, f.mz - v.mz) < 10);
  if (!inner) return;
  const flank = local.filter(u => u.vb && u.vb !== inner.geg && u.x > v.mx + 4 && u.z > v.mz &&
    distance(u) < SCHLACHT.SICHT && !UNITS[u.u].mount && !UNITS[u.u].rng);
  if (flank.length < SCHLACHT.MIN) return;
  const target = flank.reduce((a, b) => distance(a) <= distance(b) ? a : b);
  if (flank.filter(u => u.vb === target.vb).length >= SCHLACHT.MIN) return target;
}

// The old charge resumes automatically after rallying. Peel off once if
// the pikes are still near and the outside lane is clear.
function rallyFlank(w, v, local, side) {
  if (v.bef !== 'sturm' || w.t - v.apT >= SCHLACHT.MORAL.zweimal) return;
  const x = v.mx + side * SCHLACHT.WEICHEN.weit;
  if (!w.inside(x, v.mz, 4)) return;
  let pikes = 0;
  for (const u of local) {
    const distance = Math.hypot(u.x - v.mx, u.z - v.mz);
    if (distance >= SCHLACHT.SICHT) continue;
    if (side * (u.x - v.mx) >= 0) return;
    if (UNITS[u.u].vsMount && distance < SCHLACHT.MORAL.nah) pikes++;
  }
  if (pikes >= SCHLACHT.REST) return x;
}

// Only free cavalry with enough morale can respond to a new charge.
export function villagePatrol(wing, limit) {
  const distance = v => Math.hypot(v.mx - 72, v.mz - 46);
  return wing.filter(v => v.g === 'reiter' && v.ph !== 'gedraenge' && v.mz < limit && v.mo >= SCHLACHT.MORAL.weichen)
    .sort((a, b) => distance(a) - distance(b))[0];
}

// Beside a line that merely stands, riders can wait. Not when somebody comes
// for them or enemy riders slip past on the outside.
function disturbed(w, v, seen, side) {
  return seen.some(u => {
    const weg = Math.hypot(u.x - v.mx, u.z - v.mz), ph = verband(w, u.vb)?.ph;
    if (ph === 'steht' || ph === 'gedraenge') return false;
    return weg < SCHLACHT.FELDHERR.FELD.FLANKE.nah ||
      UNITS[u.u].mount && weg < SCHLACHT.SICHT && side * (u.x - v.mx) > 0;
  });
}

// When a screen breaks, pull one exposed company diagonally behind its
// neighbour. The other rank keeps firing while the first one moves.
function coveredRetreat(archers, infantry, seen) {
  const close = SCHLACHT.MORAL.unterWeit;
  for (const v of archers) {
    if (v.bef !== 'vor' || v.ph !== 'steht' || v.fd > close || v.mz < 46 + v.rw) continue;
    const pressing = seen.filter(u => u.z > v.mz && !UNITS[u.u].rng && Math.hypot(u.x - v.mx, u.z - v.mz) < close &&
      !infantry.some(f => f.n >= SCHLACHT.MIN && f.mz > v.mz && f.mz < u.z + 1 && Math.abs(f.mx - u.x) < 6));
    if (pressing.length < SCHLACHT.REST) continue;
    const cover = archers.find(a => a !== v && a.feuer && a.ph === 'steht' &&
      pressing.some(u => Math.hypot(u.x - a.mx, u.z - a.mz) < a.rw));
    if (!cover) continue;
    const dx = cover.mx - v.mx;
    const gap = Math.max(0, Math.abs(dx) - v.We * v.ab);
    const step = Math.min(SCHLACHT.WEICHEN.weit, v.rw - v.fd - 1);
    return { rank: v, x: v.mx + Math.sign(dx) * Math.min(gap, 3), z: v.mz - step };
  }
}

// Keep each wing on its side of the road. Count sightings, not the contents
// of the player's command queue. The two shoulders are at (54,72) and (90,72).
export function commandPlain(w, army, seen, send) {
  const lord = w.pl[1].lord;
  const mounted = lord === 'meinloh', ranged = lord === 'richenza';
  const active = v => army.includes(v);
  const foot = army.filter(v => v.g === 'fuss');
  const lead = Math.max(46, ...foot.map(v => v.mz));
  // A raid on the village, whichever side it came from, and too few riders on the way there.
  const inVillage = seen.filter(u => Math.hypot(u.x - 72, u.z - 46) < 21).length;
  const alarm = () => inVillage >= SCHLACHT.REST && army.filter(v => v.g === 'reiter' && v.ort &&
    Math.hypot(v.ort[0] - 72, v.ort[1] - 46) < 21).reduce((n, v) => n + v.n, 0) < 2 * inVillage;
  for (const side of [-1, 1]) {
    const wing = w.vb.filter(v => v.pl === 1 && v.id !== w.mission?.plan?.g && sideOf(v.ort?.[0] ?? v.mx) === side);
    const local = seen.filter(u => sideOf(u.x) === side);
    const raiders = local.filter(u => Math.hypot(u.x - 72, u.z - 46) < 21);
    const threatened = raiders.length >= SCHLACHT.REST;
    // IDs run east to west. Assign infantry from the centre out and bows
    // from each hill in. A company falling back still owns its lane.
    const footLine = wing.filter(v => v.g === 'fuss');
    const firingLine = wing.filter(v => v.g === 'schuetzen');
    if (side > 0) footLine.reverse();
    else firingLine.reverse();
    const infantry = footLine.filter(active);
    const archers = firingLine.filter(active);
    const horse = wing.filter(v => v.g === 'reiter' && active(v));
    const charges = [];
    // A force already riding behind the line can reach the farm before
    // cavalry fighting at the front can return. Briefly cover the approach.
    const passing = local.filter(u => UNITS[u.u].mount && u.z < Math.min(76, lead - 4) && side * (u.x - 72) > 21);
    const passingUnit = passing.length >= SCHLACHT.REST || passing.some(u => u.vb && passing.filter(o => o.vb === u.vb).length >= 2 && (verband(w, u.vb)?.n || 0) >= SCHLACHT.REST);
    const sentry = horse.find(v => v.bef === 'halten' && Math.abs(v.ort?.[1] - 46) < 0.1 &&
      (v.ziel || w.t - v.pt < 120));
    const patrol = sentry || ((threatened || passingUnit) && villagePatrol(horse, 90));
    const reinforce = threatened && (!patrol || patrol.n < 2 * raiders.length);
    const front = Math.max(51, ...infantry.map(v => v.mz));
    const second = lord === 'zwiesel' && side > 0 && !threatened && lead < 78 && w.t < 420;
    const screens = ranged && archers.length && !archers.some(v => v.mz > 61 || v.fd < v.rw) && w.t < 420;
    const wait = second || screens;
    const guard = infantry.find(v => v.ort?.[1] < 58) ?? infantry.at(-1);
    // A company on an empty shoulder can reach the village while the
    // rest pin the opposing line. Break off for nearby enemies or a raid at home.
    const openFlank = seen.length >= 2 * SCHLACHT.MIN && local.length * 6 < seen.length;
    const outside = infantry.find(v => v.bef === 'halten' && v.ort?.[1] > 90) ??
      (openFlank && infantry.length > 1 ? infantry.at(-1) : null);
    // Place pikes across the saddle and cover both firing lines. Leave the
    // rear company room to respond to riders approaching the northern farm.
    infantry.forEach(v => {
      const i = footLine.indexOf(v);
      if (reinforce && v === guard && v.mz < 82) return send(v, 'vor', lane(side, 5), 49, 7);
      const x = lane(side, 5 + i * 8);
      if (wait && v.mz < 68) return send(v, 'halten', x, screens ? 66 : 59, 8);
      if (v === outside && !threatened && v.fd > 8) {
        if (v.mz < 94) return send(v, 'halten', lane(side, 18), 102, 8);
        return send(v, 'halten', lane(side, 4), 126, 7);
      }
      if (lord === 'zwiesel' && side > 0 && v.mz < 78 && !threatened && v === infantry.at(-1) &&
          foot.some(f => f.mx < 72 && f.ph === 'gedraenge')) {
        const target = flankTarget(v, infantry, local);
        if (target) return send(v, 'vor', target.x, target.z, 8, target.vb);
      }
      if (v.mz < 78) return send(v, 'vor', x, 84, 8);
      send(v, 'vor', lane(side, 3 + i * 3), 126, 7);
    });
    const withdraw = ranged && coveredRetreat(archers, infantry, seen);
    archers.forEach(v => {
      if (v === withdraw?.rank) return send(v, 'zurueck', withdraw.x, withdraw.z, 8);
      if ((v.bef === 'vor' || (ranged && v.bef === 'zurueck')) && v.fd < v.rw - 1) return;
      // A rear rank on the same axis advances to the same firing distance.
      // Give each company a sector instead of stacking both over one target.
      const i = firingLine.indexOf(v);
      // Add new sectors on the outside. Crossing the road would assign
      // the same company to the other wing in this very command.
      const offset = firingLine.length > 2 ? 4 + 7 * (Math.max(4, firingLine.length) - 1 - i) : 18 - 9 * i;
      const x = lane(side, offset);
      const z = Math.max(ranged ? 65 : 56, front - 6);
      send(v, 'vor', x, infantry.length && front < 106 ? Math.max(v.mz, z) : 121, 8);
    });
    const staging = !mounted && front < 68 && w.t < 420;
    // A blocked column of waiting riders can close the path of the bow line.
    const blocked = staging && horse.length >= 3 && horse.filter(v =>
      v.bef === 'halten' && v.ph === 'marsch' && v.st === 2 && v.ort?.[1] < 58).length >= 3;
    horse.forEach((v, i) => {
      // Keep contact if the raiders cross the centre line inside the village.
      if (!threatened && v.zg && seen.some(u => (u.vb || u.id) === v.zg &&
          Math.hypot(u.x - 72, u.z - 46) < 10 && Math.hypot(u.x - v.mx, u.z - v.mz) < SCHLACHT.SICHT)) return;
      if (v === patrol) {
        const distance = u => Math.hypot(u.x - 72, u.z - 46);
        const target = threatened && raiders.reduce((a, b) => distance(a) <= distance(b) ? a : b);
        if (!target || Math.hypot(target.x - v.mx, target.z - v.mz) > SCHLACHT.SICHT) {
          return send(v, 'halten', lane(side, 10), 46, 4);
        }
        return send(v, 'sturm', target.x, target.z, 4, target.vb || target.id);
      }
      // Even a new staging order cuts short the rally after a repulsed charge.
      if (v.ph === 'sammelt' && v.mo < SCHLACHT.MORAL.wieder) {
        const x = rallyFlank(w, v, local, side);
        if (x !== undefined) send(v, 'zurueck', x, v.mz, 4);
        return;
      }
      // A shattered rear guard can still respond to a raid or a local threat.
      if (v.ph === 'steht' && v.bef === 'halten' && v.n < v.n0 * SCHLACHT.ZERSCHLAGEN &&
          v.fd >= SCHLACHT.SICHT) return;
      const W = SCHLACHT.FELDHERR.FELD.FLANKE;
      // A broad front pushes them further out, or they would ride straight into its end.
      const end = mounted || w.t >= W.bis ? 0 : Math.max(0, ...local.filter(u => !UNITS[u.u].rng && u.z > 76 && u.z < 96 &&
        verband(w, u.vb)?.ph === 'steht').map(u => side * (u.x - 72)));
      const outer = Math.min(W.weit, Math.max(28, end + W.seit)) + i * 4;
      if (staging && v.mz < 63) {
        // Stay in the approach lane once the column starts moving again.
        const spread = blocked || (horse.length >= 3 && v.bef === 'halten' && v.ort?.[1] < 58 && Math.abs(v.ort[0] - lane(side, outer)) < 0.1);
        return send(v, 'halten', lane(side, spread ? outer : 25), 57 - (spread ? 2 : 5) * i, 4);
      }
      // Ride outside the screen first, then turn in on exposed archers.
      const bend = { x: lane(side, outer), z: 86, turn: v.mz < 80 };
      if (mounted && v.mz < 96 && wingCharge(w, v, seen, side, send, bend)) return;
      if (bend.turn) return send(v, 'halten', bend.x, bend.z, 4);
      // Gather beside the enemy's flank in plain sight. The charge follows once
      // the foot has pinned the line for a while, or when riders come for them.
      if (!mounted && !threatened && v.mz < 96 && v.bef === 'halten' && !disturbed(w, v, seen, side) && w.t < W.bis) {
        // Not committed yet: they are the ones who can still turn back for the village.
        if (alarm()) return send(v, 'halten', lane(side, 10), 46, 4);
        if (!(v.ph === 'steht' && w.t - v.pt >= W.hoechst) && !foot.some(f => f.ph === 'gedraenge' && w.t - f.pt >= W.warten)) {
          return send(v, 'halten', bend.x, bend.z, 4);
        }
      }
      const distance = u => Math.hypot(u.x - v.mx, u.z - v.mz);
      const visible = local.filter(u => distance(u) < SCHLACHT.SICHT);
      const targets = visible.filter(u => UNITS[u.u].rng);
      if (targets.length >= SCHLACHT.REST && v.mz < 108) {
        if (v.ph !== 'gedraenge') charges.push({ v, visible, targets, distance });
        return;
      }
      // A pursuit or melee can push the riders behind the turn-in point.
      // Keep their active village order instead of repeating the outside leg.
      const villageX = lane(side, 4), villageZ = 127;
      const advancing = v.bef === 'sturm' && v.ziel && !v.zg && v.ort && Math.hypot(v.ort[0] - villageX, v.ort[1] - villageZ) < 0.1;
      if (v.mz < 96 && !advancing) return send(v, 'halten', lane(side, outer), 103, 4);
      send(v, 'sturm', villageX, villageZ, 4);
    });
    // The outer riders take the exposed end first. A charge follows a whole
    // company, so two different archers in it are still the same objective.
    const taken = new Set();
    charges.sort((a, b) => side * (b.v.mx - a.v.mx));
    for (const { v, visible, targets, distance } of charges) {
      const free = targets.filter(u => !taken.has(u.vb || u.id));
      const choices = free.length >= SCHLACHT.REST ? free : targets;
      const preferred = choices.reduce((a, b) => distance(a) <= distance(b) ? a : b);
      // A clear lane is worth sharing when the other charge would hit braced pikes.
      const target = flankArchers(w, v, visible, targets, preferred);
      const id = target.vb || target.id;
      taken.add(id);
      send(v, 'sturm', target.x, target.z, 4, id);
    }
  }
}
