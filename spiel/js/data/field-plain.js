// The two shoulders rise equally far from the front ranks. The village road
// crosses the lower saddle between them, leaving both outer lanes open.
export const PLAIN_MAP = { gen: {
  name: 'Hohenfeld', template: 'flach', size: 144, seed: 1279, season: 2, players: 2,
  sites: 0, camps: 0, wild: 0, woods: 0.16, only: true, drop: ['rivers', 'brooks'],
  ops: [
    { op: 'start', i: 0, x: 72, z: 111 }, { op: 'start', i: 1, x: 72, z: 30 },
    { op: 'gate', x: 51, z: 6 }, { op: 'gate', x: 93, z: 6 },
    { op: 'site', x: 72, z: 46, name: 'Wachhof', good: 'wood', n: 8 },
    { op: 'site', x: 72, z: 127, name: 'Lodenried', good: 'wheat', n: 8 },
    { op: 'flat', x: 72, z: 72, r: 44, y: 1 },
    { op: 'flat', x: 72, z: 72, r: 8, y: 1.8 },
    { op: 'flat', x: 54, z: 72, r: 9, y: 2.8 },
    { op: 'flat', x: 90, z: 72, r: 9, y: 2.8 },
    // Keep the generator's ponds and quarries behind the wings.
    ...[30, 111].flatMap(z => [
      { op: 'lake', x: 33, z, r: 5.6 },
      { op: 'dep', k: 'pitch', x: 33, z: z === 30 ? 16 : 125, r: 4.5 },
      { op: 'dep', k: 'stone', x: 112, z: z - 11, r: 5.5 },
      { op: 'dep', k: 'iron', x: 112, z: z + 11, r: 4.5 },
    ]),
    { op: 'road', pts: [[51, 6], [63, 24], [72, 38], [76, 46], [72, 54], [70, 67], [73, 82], [72, 99], [68, 111], [72, 119], [76, 127], [72, 141]], wob: 0.4 },
    { op: 'road', pts: [[93, 6], [91, 24], [86, 38], [76, 46]], wob: 0.6 },
    { op: 'glatt', pts: [[54, 72], [72, 72], [90, 72]], r: 21, n: 8 },
    ...[51, 93].flatMap(x => [48, 72, 96].map(z => ({ op: 'clear', x, z, r: 25 }))),
    { op: 'forest', x: 38, z: 15, r: 8, k: ['pine', 'larch'] },
    { op: 'forest', x: 39, z: 128, r: 8, k: ['pine', 'beech'] },
    { op: 'forest', x: 25, z: 64, r: 6, k: ['beech', 'oak'] },
    { op: 'forest', x: 119, z: 80, r: 6, k: ['birch', 'spruce'] },
  ],
} };
