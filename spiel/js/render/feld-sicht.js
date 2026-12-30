// Apfelbäume, Hopfenstangen und Reben sind Feldfrüchte und gehören zum Bau (r.field in buildings.js), nicht zum Wald. Für die Folgekamera zählen sie trotzdem wie Waldbäume:
// Sie weicht ihnen aus, und was dann noch zwischen ihr und ihrem Menschen hängt, wird zum Schleier.
//   const S = new FeldSicht(view)                    view = BuildingView
//   S.laub(x, z, R), S.natur(x, z, R)                Kronen und Stämme im Umkreis, in derselben Form wie bei den Waldbäumen (folge-raum.js). f = die Pflanze statt der Nummer i
//   S.setze(menge, ziel, staerke)                    diese Pflanzen sollen verblassen. Die gerade bearbeitete Pflanze bleibt kenntlich
//   S.takt(dt)                                       einmal je Bild, blendet weiter
//   S.zeichne(F)                                     nach den festen Zeilen eines Feldes: die blassen Pflanzen einzeln. F.blass = wer dort fehlt, F.blassN zählt mit
import { BLD } from '../data/buildings.js';
const { abs, min, max } = Math;
// Maße der Modelle in models/crops.js. r = Halbmesser, y = Mitte, h = halbe Höhe des Laubs, s = Halbmesser des Stamms, sh = seine Höhe. Je Wuchsstufe (Reihenfolge der Stufen in CROPS, nicht des Wachsens), null = kahl
const APFEL = { r: 0.76, y: 1.27, h: 0.55, s: 0.11, sh: 0.9 }, STANGE = { s: 0.05, sh: 2.7 };
const RANKE = { ...STANGE, r: 0.33, y: 1.45, h: 1.4 }, REBE = { r: 0.38, y: 0.66, h: 0.32 };
export const HOCH = { apple: Array(10).fill(APFEL), hops: [STANGE, { ...STANGE, r: 0.2, y: 0.65, h: 0.6 }, { ...STANGE, r: 0.27, y: 1.25, h: 1.2 }, RANKE, RANKE, RANKE, RANKE, RANKE], grape: [null, { r: 0.3, y: 0.68, h: 0.2 }, REBE, REBE, { r: 0.34, y: 0.67, h: 0.26 }, REBE, REBE, REBE, REBE] };
const REST = 0.1, TEMPO = 3.2; // so viel bleibt vom Laub zu sehen; geblendet wird so schnell wie im Wald (flora.js)

export class FeldSicht {
  constructor(view) { this.view = view; this.blass = new Set(); this.M = new Map(); }
  *pflanzen(x, z, R) {
    const { view: V } = this; for (const b of V.world.blds) {
      const T = b && !b.gone && b.prog >= 1 && HOCH[BLD[b.t].field?.kind]; if (!T || abs(b.cx - x) > R + 5 || abs(b.cz - z) > R + 5) continue; const r = V.record(b), F = r.field || V.plant(b, r);
      for (const p of F.P || []) { const q = T[p.stufe ?? 3]; if (q && abs(p.x - x) < R && abs(p.z - z) < R) yield [p, q, b.y, F]; }
    }
  }
  laub(x, z, R) { const L = []; for (const [p, q, y] of this.pflanzen(x, z, R)) if (q.r) L.push({ f: p, x: p.x, y: y + q.y * p.s, z: p.z, r: q.r * p.s, h: q.h * p.s }); return L; }
  natur(x, z, R) { const L = []; for (const [p, q, y] of this.pflanzen(x, z, R)) if (q.s) L.push({ f: p, x: p.x, y, z: p.z, r: q.s * p.s, h: q.sh * p.s }); return L; }
  setze(M, ziel = null, staerke = 1) {
    this.ziel = ziel; this.staerke = staerke;
    const neu = M || new Set(); for (const p of neu) if (!this.M.has(p)) { const F = p.F; this.M.set(p, 0); (F.blass ||= new Set()).add(p); F.blassN = (F.blassN || 0) + 1; } this.blass = neu;
  }
  takt(dt) {
    for (const [p, a] of this.M) {
      const z = this.blass.has(p) ? p === this.ziel ? this.staerke : 1 : 0;
      const b = z > a ? min(z, a + dt * TEMPO) : max(z, a - dt * TEMPO);
      if (b > 0 || this.blass.has(p)) this.M.set(p, b);
      else { this.M.delete(p); p.F.blass.delete(p); p.F.blassN++; }
    }
  }
  // gruppe(p) = Gruppe für das Netz dieser Pflanze im blassen Material
  zeichne(F, gruppe) { for (const p of F.blass) { if (!p.zeile) continue; const g = gruppe(p), a = this.M.get(p) || 0; g.block(p.zeile); const o = g.n * 20; g.d[o - 4] = -1; g.d[o - 2] = 1 - (1 - REST) * a; } }
}
