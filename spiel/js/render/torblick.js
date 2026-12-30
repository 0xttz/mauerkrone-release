// Blick ins Torhaus: Wird in einer Durchfahrt gefochten, öffnen sich Dach und Wände über den Leuten, sonst sähe man aus der Spielkamera nur Mauerwerk.
//   const T = new Torblick(stage, w)   T.update(dt) je Bild vor buildings.update   T.dispose()
// Gezeichnet wird der Schnitt in js/render/buildings.js (offen, schnitt), die Simulation merkt davon nichts. Bloßes Durchmarschieren öffnet nichts.
import { BLD } from '../data/buildings.js';
import { UNITS } from '../data/units.js';

const { max, min, exp } = Math, JE = 0.25, HALTEN = 2.5, RAND = 1.2, WUNDE = 40, WEIT = 90, OEFFNEN = 5, SCHLIESSEN = 3; // nachsehen alle JE Sekunden, so lange bleibt es danach offen, Rand um das Tor in Kacheln, ein Hieb gilt so viele Takte, weiter weg lohnt es nicht

const CUT = 0.95;
// The deck must disappear before the cut crosses it, even on a gate without a roof.
export function deckFade(open, height, deck) {
  if (!(open > 0.01)) return 0;
  const end = min(0.3, max(0.01, (height + 0.5 - deck - 0.06) / (height + 0.5 - CUT)));
  return min(1, open / end);
}

export const cutHeight = (height, open) => height + 0.5 + (CUT - height - 0.5) * open;

export class Torblick {
  constructor(stage, w) { this.stage = stage; this.w = w; this.t = 0; this.bis = new Map(); }
  update(dt) {
    const B = this.stage.buildings, O = B?.offen; if (!O) return; this.t -= dt; if (this.t < 0) { this.t = JE; this.sieh(); }
    for (const [id, r] of this.bis) { const b = this.w.bld(id); if (!b) { this.bis.delete(id); O.delete(id); continue; } r.z = max(0, r.z - dt); const z = r.z > 0 ? 1 : 0, v = O.get(id) || 0, n = v + (z - v) * (1 - exp(-dt * (z ? OEFFNEN : SCHLIESSEN))); if (!z && n < 0.02) { O.delete(id); this.bis.delete(id); } else O.set(id, min(1, n)); }
  }
  sieh() {
    const { w } = this, v = this.stage.rig.view, T = w.blds.filter(b => b && b.prog >= 1 && BLD[b.t].gate); if (!T.length || v.dist > WEIT) return;
    const L = w.units.filter(u => u.mil && u.hp > 0 && !u.rm && !u.up && !u.under && !u.inside && !UNITS[u.u].engine);
    for (const b of T) {
      const x0 = (b.x | 0) - RAND, z0 = (b.z | 0) - RAND, x1 = (b.x | 0) + b.w + RAND, z1 = (b.z | 0) + b.d + RAND, hier = L.filter(u => u.x > x0 && u.x < x1 && u.z > z0 && u.z < z1); if (hier.length < 2) continue;
      const drin = hier.filter(u => w.occ[(u.z | 0) * w.N + (u.x | 0)] === b.id); if (drin.length && drin.some(u => hier.some(q => w.foe(u.pl, q.pl))) && hier.some(u => u.ht && w.t - u.ht < WUNDE)) { const r = this.bis.get(b.id); if (r) r.z = HALTEN; else this.bis.set(b.id, { z: HALTEN }); }
    }
  }
  dispose() { this.stage.buildings?.offen?.clear(); this.bis.clear(); }
}
