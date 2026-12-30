import { B } from './figures/gelenke.js';
import { STOFF } from './figures/stoffe.js';
import { CLS } from './figures/mesh.js';

// Ambient occlusion sees the actual depth planes, not the shading normals.
// Curve the broad planes of the cheeks and jaw only on the portrait mesh.
export function refineSkin(mesh) {
  if (!mesh.anchors) return mesh;
  const { f, u, idx } = mesh;
  const { eye, radius, mouth, width } = mesh.anchors;
  // Keep both the edge and its curved midpoint outside the lid, brow
  // and lip bands. A diagonal can cut across the corner of a band.
  function exposed(x, y, z) {
    if (y < 0.804 || y > 0.926 || z < -0.02) return false;
    if (z > eye[2] - 0.003 && Math.abs(Math.abs(x) - eye[0]) < 1.66 * radius + 0.0007 &&
        y > eye[1] - 1.1 * radius - 0.0007 && y < eye[1] + 2.45 * radius + 0.0007) return false;
    return z <= mouth[2] - 0.018 || Math.abs(y - mouth[1]) >= 0.008 || Math.abs(x) >= 1.85 * width;
  }
  const count = f.length / 8, skin = new Uint8Array(count);
  for (let i = 0, j = 0; i < count; i++, j += 12) {
    if (u[j + 4] !== B.HEAD || u[j + 8] !== STOFF.HAUT || u[j + 7] !== CLS.SKIN) continue;
    const k = 8 * i;
    if (exposed(f[k], f[k + 1], f[k + 2])) skin[i] = 1;
  }
  // Keep the open edges at the hairline, seams and ears exactly where
  // they are. Every new vertex must be shared by two adjacent triangles.
  const edges = new Map();
  const edgeKey = (a, b) => Math.min(a, b) * 65536 + Math.max(a, b);
  function visit(a, b) {
    if (!skin[a] || !skin[b] || u[12 * a + 5] !== u[12 * b + 5]) return;
    const key = edgeKey(a, b);
    if (edges.has(key)) {
      edges.set(key, edges.get(key) + 1);
      return;
    }
    const i = 8 * a, j = 8 * b;
    const agreement = f[i + 3] * f[j + 3] + f[i + 4] * f[j + 4] + f[i + 5] * f[j + 5];
    if (agreement < 0.68) return;
    // Leave nearly flat regions alone, even at the closest camera setting.
    const bend = (f[j] - f[i]) * (f[j + 3] - f[i + 3]) +
      (f[j + 1] - f[i + 1]) * (f[j + 4] - f[i + 4]) +
      (f[j + 2] - f[i + 2]) * (f[j + 5] - f[i + 5]);
    if (Math.abs(bend) >= 0.00072 && exposed((f[i] + f[j]) / 2,
      (f[i + 1] + f[j + 1]) / 2, (f[i + 2] + f[j + 2]) / 2)) edges.set(key, 1);
  }
  function squared(i, j) {
    return (f[i] - f[j]) ** 2 + (f[i + 1] - f[j + 1]) ** 2 + (f[i + 2] - f[j + 2]) ** 2;
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    if (skin[a] + skin[b] + skin[c] < 2) continue;
    // Slivers can fold over. Require at least one fifth of the longest
    // side as altitude, and leave all three edges untouched otherwise.
    const x = squared(8 * a, 8 * b), y = squared(8 * a, 8 * c), z = squared(8 * b, 8 * c);
    if (4 * x * y - (x + y - z) ** 2 <= 0.16 * Math.max(x, y, z) ** 2) continue;
    visit(a, b); visit(b, c); visit(c, a);
  }
  let size = count;
  for (const [key, degree] of edges) {
    if (degree === 2) edges.set(key, size++);
    else edges.delete(key);
  }
  if (!edges.size || size > 65536) return mesh;
  const midpoint = (a, b) => skin[a] && skin[b] ? edges.get(edgeKey(a, b)) : 0;
  const triangles = new Uint16Array(idx.length + edges.size * 6);
  let cursor = 0;
  function add(a, b, c) {
    triangles[cursor++] = a; triangles[cursor++] = b; triangles[cursor++] = c;
  }
  // Share each new edge with its neighbour, even on a boundary where
  // only one or two of the edges are eligible for refinement.
  function split(a, b, c, ab, bc) {
    if (bc) { add(ab, b, bc); add(a, ab, c); add(ab, bc, c); }
    else { add(a, ab, c); add(ab, b, c); }
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    if (ab && bc && ca) { add(a, ab, ca); add(ab, b, bc); add(ca, bc, c); add(ab, bc, ca); }
    else if (ab && !ca) split(a, b, c, ab, bc);
    else if (bc && !ab) split(b, c, a, bc, ca);
    else if (ca) split(c, a, b, ca, ab);
    else add(a, b, c);
  }
  const points = new Float32Array(8 * size), layers = new Uint8Array(12 * size);
  points.set(f); layers.set(u);
  for (const [key, index] of edges) {
    const a = key >>> 16, b = key & 65535, i = 8 * a, j = 8 * b, k = 8 * index;
    // Cubic Hermite midpoint using the edge projected onto both tangent planes.
    const x = f[j] - f[i], y = f[j + 1] - f[i + 1], z = f[j + 2] - f[i + 2];
    const left = f[i + 3] * x + f[i + 4] * y + f[i + 5] * z;
    const right = f[j + 3] * x + f[j + 4] * y + f[j + 5] * z;
    const strength = Math.min(0.125, 0.0006 / (Math.abs(left) + Math.abs(right)));
    for (let c = 0; c < 8; c++) points[k + c] = (f[i + c] + f[j + c]) * 0.5;
    const length = Math.hypot(points[k + 3], points[k + 4], points[k + 5]);
    for (let c = 0; c < 3; c++) {
      points[k + c] += strength * (right * f[j + 3 + c] - left * f[i + 3 + c]);
      points[k + c + 3] = length ? points[k + c + 3] / length : f[i + 3 + c];
    }
    for (let c = 0; c < 12; c++) layers[index * 12 + c] = Math.round((u[a * 12 + c] + u[b * 12 + c]) * 0.5);
  }
  return { ...mesh, f: points, u: layers, idx: triangles, n: size, m: triangles.length / 3 };
}
