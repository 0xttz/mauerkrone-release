import * as THREE from 'three/webgpu';
import { animInfo } from './figures.js';

export const grip = 0.63, bearer = grip + 0.207;
export const gripHeight = stride => 0.522 - 0.017 * Math.cos(4 * Math.PI * stride);
const rail = 0.225;

export function makeLitter() {
  const group = new THREE.Group();
  group.name = 'West gate litter';
  function part(geometry, color, x, z) {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }));
    mesh.position.set(x, 0, z);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  for (const side of [-1, 1]) {
    part(new THREE.CylinderGeometry(0.017, 0.018, 1.35, 10).rotateX(Math.PI / 2), 0x906138, side * rail, 0);
    part(new THREE.CylinderGeometry(0.016, 0.016, 0.51, 10).rotateZ(Math.PI / 2), 0x98683d, 0, side * grip);
    for (const end of [-1, 1]) {
      part(new THREE.CylinderGeometry(0.023, 0.023, 0.045, 10).rotateX(Math.PI / 2), 0xc3a372, side * rail, end * grip);
    }
  }
  const sheet = new THREE.PlaneGeometry(rail * 2.4, 1.13, 24, 32).rotateX(-Math.PI / 2);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / rail, z = p.getZ(i);
    const fold = Math.cos(34 * z + 2 * x);
    if (Math.abs(x) <= 1.001) {
      p.setY(i, 0.019 - (1 - x * x) * (0.068 + 0.005 * fold));
    } else {
      const hem = Math.abs(x) > 1.15;
      p.setX(i, Math.sign(x) * (rail + (hem ? 0.026 + 0.004 * fold : 0.02)));
      p.setY(i, hem ? -0.052 + 0.008 * fold : 0.006);
    }
  }
  sheet.computeVertexNormals();
  part(sheet, 0xdbc9a6, 0, 0);
  return group;
}

export function carryLitter(group, world, seconds, add, anim) {
  // Arc into the open lane between Hedwig and the palisade.
  const distance = seconds * 0.42, radius = 8.2, start = -1.17;
  const yaw = start - distance / radius, dx = Math.sin(yaw), dz = Math.cos(yaw);
  const x = 118.47 + radius * (dz - Math.cos(start)), z = 112.91 + radius * (Math.sin(start) - dx);
  const { gait, dur } = animInfo('peasant', 'carry'), stride = distance / gait;
  // Match the palms of the front carry clip. The leading bearer steps backwards.
  const y = world.hAt(x, z) + gripHeight(stride);
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  for (const side of [-1, 1]) {
    const offset = side * bearer, a = x + dx * offset, b = z + dz * offset;
    const seed = side > 0 ? 0.24 : 0.34;
    const time = (10 - side * stride - seed * 7.31) * dur;
    add('peasant', a, world.hAt(a, b), b, yaw + (side > 0 ? Math.PI : 0), anim.carry, time, { seed });
  }
  add('peasant', x - dx * 0.095, y - 0.04, z - dz * 0.095, yaw, anim.sleep, seconds, { seed: 0.44, scale: 0.96 });
}
