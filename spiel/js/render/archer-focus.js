import { trained } from '../data/drill.js';
import { UNITS } from '../data/units.js';
import { rangeOf, reachOf, verdeckt } from '../sim/army.js';
import { flieht, tauglich, zielfrei } from '../sim/verband.js';

// Only the player's explicit focus is shared by the company. Individual targets
// can differ under free fire and can linger briefly after a stop order.
export function visibleArcherTarget(world, stage, group) {
  if (group.g !== 'schuetzen' || !group.zg || group.oben || world.pl[group.pl]?.ai ||
      group.ph === 'weicht' || group.ph === 'flieht') return null;
  const target = world.unit(group.zg);
  if (!tauglich(target) || target.up || target.inside || !world.foe(group.pl, target.pl) ||
      (!group.verf && flieht(world, target)) || !stage?.seen?.includes(target)) return null;
  const model = stage.mem.get(target.id);
  if (!model || model.stube || model.sicht <= 0 || stage.sturm?.verhuellt(model.x, model.z) ||
      stage.dahinter(world, model)) return null;
  return target;
}

// Reuse the combat rules without warming or changing the simulation's cache.
export function blockedShot(world, group, target) {
  if (!group.feuer) return false;
  const query = Object.create(world);
  query._zf = null;
  let inRange = false;
  for (const id of group.ids) {
    const unit = world.unit(id);
    if (!unit || unit.vb !== group.id || unit.hp <= 0 || unit.rm || unit.o || unit.up || unit.lk || unit.crew) continue;
    const type = unit.sc ? trained(unit.u, unit.sc, unit.gr) : UNITS[unit.u];
    if (!type.rng) continue;
    const distance = Math.hypot(unit.x - target.x, unit.z - target.z);
    if (distance > rangeOf(world, unit, type, target)) continue;
    if (distance <= reachOf(type) || (zielfrei(query, unit, target) && !verdeckt(world, unit, target))) return false;
    inRange = true;
  }
  return inRange;
}
