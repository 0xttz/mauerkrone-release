// Distant scenery on the Nogat. Use the existing instanced trees and a single static mesh for the villages.
import * as THREE from '../../lib/three.webgpu.js';
import { RNG } from '../core/rng.js';
import { Mesher, lin } from './kit.js';
import { LAY } from './textures.js';

const villages = [[21, -126, 0.3], [137, 356, -0.5], [344, 172, 0.1]];

export function plantFloodplain(land, plant) {
  const random = new RNG(land.seed + 157), species = ['birch', 'beech', 'oak'];
  const grove = (x, z, count, spread) => {
    for (let i = 0; i < count; i++) {
      const px = x + random.range(-spread, spread), pz = z + random.range(-8, 8);
      const y = land.outside(px, pz);
      if (y < 0.3) continue;
      plant(random.pick(species), px, y - 0.3, pz, random.range(0.6, 1.12), random.next());
    }
  };

  // Break up the riverbanks and leave open stretches between the copses.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : land.N, run = land.sides[side < 0 ? 0 : 1].runs[0];
    if (!run) continue;
    for (let d = 60; d < 255; d += random.range(18, 38)) {
      const x = run.c + random.pick([-1, 1]) * random.range(17, 47);
      grove(x, edge + side * d, random.int(7, 13), 14);
    }
  }
  for (const [x, z] of villages) {
    grove(x - 24, z + 6, 14, 15);
    grove(x + 24, z - 8, 10, 12);
  }
}

export function villageMesh() {
  const mesh = new Mesher();
  mesh.krumm = 0;
  const wall = { c: lin('#a48f78') }, brick = { c: lin('#93604a') };
  const thatch = { c: lin('#8f7d54'), lay: LAY.THATCH, gable: wall, ridge: false };
  const tile = { c: lin('#8f4a30'), lay: LAY.TILE, gable: brick, ridge: false };
  // Small settlements set back from the water, with a square brick tower and a steep spire.
  for (const [x, z, yaw] of villages) {
    mesh.at(x, 0, z, yaw, m => {
      m.box(0, 0, 0, 8, 4.5, 4, brick).gable(0, 4.5, 0, 8, 4, 3, tile);
      m.box(-4, 0, 0, 3.2, 9.5, 3.2, brick);
      const shadow = { c: lin('#413630') };
      for (const side of [-1, 1]) for (const offset of [-0.5, 0.5]) {
        m.box(-4 + offset, 7.4, side * 1.6, 0.48, 1.4, 0.06, shadow);
        m.box(-4 + side * 1.6, 7.4, offset, 0.06, 1.4, 0.48, shadow);
      }
      m.cone(-4, 9.5, 0, 2.5, 6, 4, { c: lin('#4f5660'), flat: true, a0: Math.PI / 4, a1: 2.25 * Math.PI });
      for (const [u, v] of [[-13, -3], [-9, 6], [8, 4], [13, -4]]) {
        m.box(u, 0, v, 4.6, 2.6, 3, wall).gable(u, 2.6, v, 4.6, 3, 1.9, thatch);
      }
    });
  }
  return new THREE.Mesh(mesh.toGeometry(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 }));
}
