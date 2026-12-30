// Wo jemand durch den Schnee geht, bleibt eine getretene Spur und verschneit langsam wieder. Je halbe Einheit ein Wert 0..255 in einer Textur, nur der Wetterboden liest sie (terrain.js).
// Laeuft allein bei Schnee. Gestempelt wird viermal je Sekunde der Weg seit dem letzten Mal, hochgeladen hoechstens dreimal je Sekunde und nur, wenn sich etwas geaendert hat.
import * as THREE from '../../lib/three.webgpu.js';
import { texture } from '../../lib/three.tsl.js';
import { UNITS } from '../data/units.js';
import { hash2 } from '../core/rng.js';

const SCHMAL = 0.30, BREIT = 0.52, SCHWUND = 1.6; // Halbmesser Mann, Pferd und Wagen; Schwund alle 1,6 s ein Punkt: gut sechs Minuten, im Schneefall ein Drittel davon
export class Schneespur {
  constructor(L) {
    this.L = L; this.n = 1; this.data = new Uint8Array(1); this.da = false; this.t = 0; this.weg = 0; this.up = 0; this.wo = new Map(); // die grosse Flaeche entsteht erst mit dem ersten Schnee
    this.tex = this._tex();
  }
  _tex() { const t = new THREE.DataTexture(this.data, this.n, this.n, THREE.RedFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }
  // Vor dem ersten Bild anlegen, danach nur noch fuellen: Ein Wechsel der Textur braechte neue Programme
  anlegen() { const n = this.L.N * 2; this.n = n; this.data = new Uint8Array(n * n); this.tex.dispose(); this.tex = this._tex(); }
  update(dt, world, schnee, faellt) {
    if (schnee < 0.12) { if (this.da) { this.data.fill(0); this.wo.clear(); this.da = false; this.tex.needsUpdate = true; } else if (this.wo.size) this.wo.clear(); return; }
    this.t += dt; this.weg += dt * (faellt ? 3 : 1); this.up += dt; const D = this.data;
    if (this.weg > SCHWUND * 4 && this.da) { this.weg = 0; let rest = false; for (let i = 0; i < D.length; i++) if (D[i]) { D[i] = D[i] > 4 ? D[i] - 4 : 0; rest = true; } this.da = rest; this.neu = true; }
    if (this.t > 0.25) {
      this.t = 0; for (const u of world.units || []) {
        if (u.inside || u.under || u.up || u.hp <= 0) continue; let p = this.wo.get(u.id); if (!p) { this.wo.set(u.id, p = [u.x, u.z, 0]); continue; }
        const dx = u.x - p[0], dz = u.z - p[1], l = Math.hypot(dx, dz); if (l < 0.18) { if (l < 0.02) p[2] = 0; continue; } const D = UNITS[u.u], r = D?.mount || D?.engine ? BREIT : SCHMAL, k = D?.mount || D?.engine ? 120 : 62; if (l < 6) for (let s = 0.25; s <= l; s += 0.35) { // Jeder tritt etwas daneben und nach dem Stehen erst allmaehlich fest: sonst zieht ein Faehnlein ein Rechteck mit gerader Kante
          const n = ++p[2], q = u.id * 31 + n, a = hash2(q, 1, 401) - 0.5, b = hash2(q, 2, 401) - 0.5; this._stempel(p[0] + dx * s / l + a * 0.9, p[1] + dz * s / l + b * 0.9, r * (0.75 + 0.6 * hash2(q, 3, 401)), k * Math.min(1, 0.35 + n / 9) * (0.70 + 0.75 * hash2(q >> 2, 4, 401)));
        } p[0] = u.x; p[1] = u.z;
      }
      if (this.wo.size > 2 * (world.units?.length || 0) + 64) this.wo.clear();
    }
    if (this.neu && this.up > 0.33) { this.up = 0; this.neu = false; this.tex.needsUpdate = true; }
  }
  _stempel(x, z, r, k) { // k = Druck je Tritt
    const n = this.n, D = this.data, u = x * 2 - 0.5, v = z * 2 - 0.5, R = r * 2 + 0.6, j1 = Math.min(n - 1, Math.floor(v + R)), i1 = Math.min(n - 1, Math.floor(u + R));
    for (let j = Math.max(0, Math.ceil(v - R)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(u - R)); i <= i1; i++) { const q = 1 - Math.hypot(i - u, j - v) / R; if (q > 0) { const o = j * n + i; D[o] = Math.min(255, D[o] + k * Math.min(1, q * 1.5)); } }
    this.da = this.neu = true;
  }
  lesen(xz) { return texture(this.tex, xz.div(this.L.N)).level(0).r; } // ausserhalb der Karte haelt der Rand den letzten Wert, dort geht niemand
  dispose() { this.tex.dispose(); }
}
