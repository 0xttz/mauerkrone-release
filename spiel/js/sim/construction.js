import { BLD } from '../data/buildings.js';

export const constructionTicks = b => Math.max(12, Math.min(70, 10 + b.w * b.d * 1.6));
export function constructionProgress(b, alpha) {
  if (alpha === undefined) return b.prog;
  const fraction = Math.max(0, Math.min(1, alpha));
  if (b.site) return b.site.prevProg + (b.prog - b.site.prevProg) * fraction;
  return Math.min(1, b.prog + fraction / constructionTicks(b));
}

// Placement already paid for the whole site. Transfer stone first, then timber.
export function constructionWork(b, progress = b.prog) {
  if (b.site || b.gone || progress >= 1 || progress < 0) return null;
  const { wood = 0, stone = 0 } = BLD[b.t].cost;
  if (!wood && !stone) return null;
  // Allow roughly 17 ticks for a round trip, with at least one trip per material.
  const trips = Math.min(wood + stone, Math.max(wood && stone ? 2 : 1, Math.floor(constructionTicks(b) / 17)));
  const stoneTrips = !wood ? trips : !stone ? 0 : Math.max(1, Math.min(trips - 1, Math.round(trips * stone / (wood + stone))));
  const time = progress * trips, trip = Math.floor(time), cycle = time - trip;
  const masonry = trip < stoneTrips, material = masonry ? 'stone' : 'wood';
  const total = masonry ? stone : wood, count = masonry ? stoneTrips : trips - stoneTrips, index = masonry ? trip : trip - stoneTrips;
  const before = Math.floor(total * index / count), load = Math.floor(total * (index + 1) / count) - before;
  const pickedUp = time >= trip + 0.1;
  const left = total - before - (pickedUp ? load : 0);
  let phase, local;
  if (time < trip + 0.16) { phase = 'pickup'; local = cycle / 0.16; }
  else if (time < trip + 0.46) { phase = 'carry'; local = (time - (trip + 0.16)) / 0.3; }
  else if (time < trip + 0.62) { phase = 'place'; local = (time - (trip + 0.46)) / 0.16; }
  else { phase = 'return'; local = (time - (trip + 0.62)) / 0.38; }
  return { trip, trips, cycle, phase, local, material, carrying: pickedUp && time < trip + 0.56,
    wood: masonry ? wood : left, stone: masonry ? left : 0, load };
}
