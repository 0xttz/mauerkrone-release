import { B } from './figures/gelenke.js';
import { LAGE } from './figures/stoffstapel.js';

// Blend the upward-facing cut edge under the lip into the outward
// direction of the beard. Keep the moustache and sideburns untouched.
export function combGuardBeard({ f, u }, outfit) {
  if (outfit !== 'guard@volk') return;
  for (let i = 0, k = 0; i < f.length; i += 8, k += 12) {
    if (u[k + 4] !== B.HEAD || u[k + 8] !== LAGE.HAAR) continue;
    const x = f[i], y = f[i + 1], z = f[i + 2];
    if (Math.abs(x) > 0.023 || y < 0.812 || y > 0.835 || z < 0.067) continue;
    const up = f[i + 4];
    if (up < 0.18) continue;
    const blend = Math.min(1, (up - 0.18) / 0.4) * 0.94;
    const nx = f[i + 3] * (1 - blend) + x * 17 * blend;
    const ny = up * (1 - blend) + 0.09 * blend;
    const nz = f[i + 5] * (1 - blend) + blend;
    const length = Math.hypot(nx, ny, nz);
    f[i + 3] = nx / length;
    f[i + 4] = ny / length;
    f[i + 5] = nz / length;
  }
}
