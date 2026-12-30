import { B, J } from './figures/gelenke.js';
import { STOFF } from './figures/stoffe.js';

// Die abgewandte Seite entsteht durch Spiegelung um die Körpermitte.
// Die rechte Hand an der Urkunde behält ihren auf die Rolle angepassten Griff.
export function fitDetails(mesh, name, meshes) {
  const grip = meshes.get('griff'), loose = meshes.get('locker'), point = meshes.get('weise');
  if (!grip || !loose || !point || !mesh.anchors) return mesh;
  const father = name === 'peasant@korbinian', steward = name === 'peasantF@mechthild';
  if (!father && !steward && !name.startsWith('lord@jung')) return mesh;
  const sides = steward ? [1] : [1, -1];
  const start = mesh.f.length / 8, count = sides.length * grip.n;
  const outfit = meshes.get('tracht:' + name);
  const total = start + count + (outfit?.n ?? 0);
  if (total > 65536) return mesh;
  const f = new Float32Array(8 * total);
  const u = new Uint8Array(12 * total);
  f.set(mesh.f); u.set(mesh.u);
  const indices = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const k = mesh.idx[i] * 12, b = u[k + 4];
    if (u[k + 8] === STOFF.HAUT && (b === B.HAL || b === B.FAL ||
        (!steward && (b === B.HAR || b === B.FAR)))) continue;
    indices.push(mesh.idx[i], mesh.idx[i + 1], mesh.idx[i + 2]);
  }
  const motion = new Float32Array(count * 3), normals = new Float32Array(count * 4);
  for (const [index, side] of sides.entries()) {
    const to = father || steward ? loose : point;
    const size = father ? 1.035 : name.endsWith('-f') || steward ? 0.925 : 0.98;
    const offset = index * grip.n;
    const mirror = b => side > 0 ? b : b === B.FAL ? B.FAR : B.HAR;
    for (let i = 0; i < grip.n; i++) {
      const v = offset + i, j = 8 * (start + v), k = 12 * (start + v);
      // Auf dem Unterarm enthalten dieselben Attribute die Mimik.
      // Nur am Handknochen liest der Shader daraus die zweite Normale.
      const finger = grip.u[12 * i + 4] === B.HAL;
      for (let c = 0; c < 3; c++) {
        const a = i * 8 + c, sign = c === 0 ? side : 1;
        const origin = J[B.HAL][c];
        f[j + c] = sign * (origin + (grip.f[a] - origin) * size);
        f[j + c + 3] = sign * grip.f[a + 3];
        if (finger) {
          motion[3 * v + c] = sign * size * (to.f[a] - grip.f[a]);
          normals[4 * v + c] = sign * to.f[a + 3];
        }
      }
      if (finger) normals[4 * v + 3] = 1;
      f[j + 6] = grip.f[8 * i + 6]; f[j + 7] = grip.f[8 * i + 7];
      u.set(grip.u.subarray(i * 12, i * 12 + 12), k);
      u[k + 4] = mirror(u[k + 4]); u[k + 5] = mirror(u[k + 5]);
    }
    const base = start + offset;
    for (let i = 0; i < grip.idx.length; i += 3) {
      indices.push(base + grip.idx[i], base + grip.idx[i + (side > 0 ? 1 : 2)], base + grip.idx[i + (side > 0 ? 2 : 1)]);
    }
  }
  if (outfit) {
    const base = start + count;
    f.set(outfit.f, base * 8); u.set(outfit.u, base * 12);
    for (const i of outfit.idx) indices.push(base + i);
  }
  return { ...mesh, f, u, n: total, m: indices.length / 3,
    idx: new Uint16Array(indices), fingers: { start, motion, normals } };
}
