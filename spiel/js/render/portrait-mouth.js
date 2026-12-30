import { B } from './figures/gelenke.js';
import { STOFF } from './figures/stoffe.js';

// Some portraits already have a continuous strip of skin across the opening.
export function lipBand(mesh, i, k) {
  const { f, u, anchors: { mouth, width } } = mesh;
  if (u[k + 4] !== B.HEAD || u[k + 8] !== STOFF.HAUT || u[k] >= 136 || f[i + 2] < mouth[2] - 0.016) return false;
  const w = f[i] / width;
  return Math.abs(w) <= 1 && Math.abs(f[i + 1] - mouth[1] + 0.001 * (1 + w * w)) < 0.00025;
}

// Section through the shaded upper edge, throat and tongue. All rows
// coincide at rest, including for listeners sharing the speaker's mesh.
const rows = [
  [0.00066, 75, 43, 35, 100, -0.3],
  [-0.00016, 158, 133, 110, 150, -0.1],
  [-0.00071, 134, 108, 88, 123, -0.3],
  [-0.00093, 53, 24, 21, 85, -0.4],
  [-0.00176, 62, 26, 22, 89, 0],
  [-0.00242, 102, 43, 41, 136, 0.32],
  [-0.00323, 117, 55, 53, 146, 0.21],
  [-0.00528, 77, 32, 29, 100, -0.12],
];

export function mouthInterior(mesh) {
  if (!mesh.anchors) return mesh;
  const { mouth, width } = mesh.anchors;
  const columns = 9, count = rows.length * columns, start = mesh.f.length / 8;
  const f = new Float32Array(mesh.f.length + count * 8);
  const u = new Uint8Array(mesh.u.length + count * 12);
  const idx = new Uint16Array(mesh.idx.length + 6 * (columns - 1) * (rows.length - 1));
  f.set(mesh.f); u.set(mesh.u); idx.set(mesh.idx);
  const mouthDelta = new Float32Array(count * 4);
  let index = mesh.idx.length;
  for (let row = 0; row < rows.length; row++) {
    const [drop, red, green, blue, ao, tilt] = rows[row];
    for (let col = 0; col < columns; col++) {
      const t = 2 * col / (columns - 1) - 1, side = t * t;
      const slot = row * columns + col, v = start + slot;
      // A deep curve folds back on itself in three-quarter views, exposing
      // a vertical cut through the tongue instead of the shaded lip corner.
      const x = t * width * 0.68, z = mouth[2] - 0.0068 - 0.00185 * side;
      const nx = t * 0.44, nz = Math.sqrt(1 - nx * nx - tilt * tilt);
      f.set([x, mouth[1] - 0.00272, z, nx, tilt, nz, x, drop], 8 * v);
      // Taper the incisor line into shadow before the corners, leaving
      // the broader tongue visible across the lower arch.
      const enamel = row === 1 || row === 2;
      const shade = enamel ? (1 - 0.74 * side) * (t === 0 ? 0.91 : 1) : 1 - 0.55 * side;
      u.set([red * shade, green * shade, blue * shade, ao, B.HEAD, 0, 0, 0, STOFF.LEDER, 0, 0, 255], 12 * v);
      // Unfold from behind the lower lip so a barely parted seam stays dark.
      const arch = row === 2 ? 0.00022 * Math.abs(t) + (t === 0 ? 0.00012 : 0) : 0;
      mouthDelta[slot * 4 + 2] = 0.00152 + (drop + arch) * (1 - 0.46 * side);
      if (row && col) {
        const a = v - columns - 1;
        idx.set([a, v - 1, v, a, v, a + 1], index);
        index += 6;
      }
    }
  }
  return { ...mesh, f, u, idx, mouthDelta };
}
