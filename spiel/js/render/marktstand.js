// Echte Markthaendler hinter den vier Staenden eines besetzten Marktes.
// Reine Darstellung ohne Simulation, Spielstand- oder Zufallszustand (analog zu getier.js).
import { ANIM } from '../data/kinds.js';
import { hash2 } from '../core/rng.js';
import { U } from './atmos.js';

const { PI, atan2, hypot } = Math;

// Passend zu den vier Staenden in js/render/models/land.js:market()
// [lokal x, lokal z, Grundblick, Figur-Variante]
const STAENDE = [
  [-1.56, -2.18, 0, 'farmerF'],      // Obststand (Nordwest)
  [1.56, -2.18, 0, 'baker'],         // Bäcker- und Käsestand (Nordost)
  [-2.20, 0.43, PI / 2, 'trader'],   // Tuchstand (West)
  [2.20, 0.53, -PI / 2, 'fisher'],   // Fischstand (Ost)
];

const WEIT = 52;

export function drawMarkthaendler(add, w, T, view, heightAt, mem) {
  if (!w || !view || view.dist > WEIT) return;
  if (U.night.value > 0.45) return;
  const wx = w.flags.wx;
  if (wx && wx.k === 'storm' && (wx.a || 0) > 0.3) return;
  const o = { team: undefined, tracht: undefined, carry: null, seed: 0, scale: 0.98, fade: 0, id: 0, style: 0 };

  for (const b of w.blds) {
    if (b.t !== 'market' || b.prog < 1 || b.on === 0 || b.burn > 0 || !b.ws?.length) continue;
    if (hypot(b.cx - view.x, b.cz - view.z) > 36 + view.dist) continue;
    const p = w.pl[b.pl];
    if (p?.alarm) continue;
    const worker = w.unit(b.ws[0]);
    o.tracht = p?.partei || undefined;

    for (let i = 0; i < STAENDE.length; i++) {
      const [lx, lz, lyaw, kind] = STAENDE[i];
      const [x, z] = w.toWorld(b, lx, lz);
      // Nicht doppelt zeichnen, wenn der simulierte Haupt-Händler direkt hier steht.
      if (worker && !worker.inside && hypot(worker.x - x, worker.z - z) < 0.72) continue;
      let yaw = lyaw + b.rot * (PI / 2);
      let anim = ANIM.idle;
      const seed = hash2(b.id, i + 11, 31);
      // Mit nahen Kunden vor dem Stand ins Gespräch kommen: redet der Kunde, hört der Händler zu.
      const kunde = w.near(x, z, 2.3).find(u => u.u === 'civ' && u.kind !== 'oxcart' && !u.inside && !u.up && u.hp > 0 && u.id !== worker?.id);
      if (kunde) {
        yaw = atan2(kunde.x - x, kunde.z - z);
        const cm = mem?.get(kunde.id);
        anim = cm?.an === 'talk' ? ANIM.idle : ANIM.talk;
      } else {
        const takt = (T / 10 + seed * 17) % 16;
        if (takt < 5.0) anim = ANIM.idle;
        else if (takt < 9.5) anim = ANIM.griff ?? ANIM.pluck;
        else if (takt < 13.0) anim = ANIM.talk;
      }
      o.seed = seed;
      o.scale = 0.94 + seed * 0.1;
      o.id = 88e5 + b.id * 8 + i;
      add(kind, x, heightAt(x, z), z, yaw, anim, T / 10 + seed * 10, o);
    }
  }
}
