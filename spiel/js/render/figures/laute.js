// Die Laute hängt bei Spielleuten immer am selben Knochen (WL).
// Beim Musizieren in der Freizeit benutzt das lose Instrument TL.
import { B, add, app, eul, mul } from './rig.js';
import { drehung, greife, mix, ort, setze } from './handziel.js';
import { punkt } from './umrechnen.js';

const vorn = [-0.052, 0.634, 0.155], winkel = [-0.07, -0.20, -1.19];
const arm = [-1, -0.12, 1.3];
const hinten = punkt(B.TOR, [0.02, 0.595, -0.150]); // STOW in rig.js
const weich = (u, a, b) => { const t = Math.max(0, Math.min(1, (u - a) / (b - a))); return t * t * (3 - 2 * t); };

// Der Umhang liegt unter der Laute am Rücken an. Der Saum schwingt frei.
// Nur die Kopie der Tracht anfassen, die diese Ansicht tatsächlich zeichnet.
export function spielmannUmhang(netz) {
  const f = netz.f.slice(), u = netz.u.slice();
  for (let k = 4, i = 0; k < u.length; k += 12, i += 8) {
    if (u[k] !== B.CP1 && u[k + 1] !== B.CP1) continue;
    const fest = weich(f[i + 1], 0.39, 0.515);
    f[i + 2] = Math.max(f[i + 2], -0.164 + 0.060 * fest);
    u[k] = B.CP1; u[k + 1] = B.BRU;
    u[k + 2] = Math.round(255 * (0.73 + 0.27 * fest));
  }
  return { f, u, idx: netz.idx };
}

// Lokale y-Achse entlang des Halses, x quer über die Saiten,
// +z vom Schallloch weg. Griffstellen aus luteMesh in props.js.
export function lautenspiel(p, u) {
  const a = u * 2 * Math.PI, schlag = Math.sin(4 * a);
  p.tl = { at: vorn, r: winkel, gL: 0.226 + 0.022 * Math.sin(a) };
  p.hR = add(vorn, app(eul(winkel), [0.036 * schlag, 0.012 + 0.007 * Math.cos(2 * a), 0.034 + 0.007 * schlag * schlag]));
  p.eR = arm;
  p.eL = [0.8, -1, 0.1];
}

// Die rechte Hand greift zuerst den Rand und führt den Korpus an der
// Hüfte vorbei. Erst vor der Brust übernimmt die Linke den Hals.
export function umhaengen(P, u) {
  const f = weich(u, 0.28, 0.84), w = f * Math.PI;
  const x = mix(hinten, vorn, f);
  x[0] -= 0.205 * Math.sin(w);
  x[1] -= 0.035 * Math.sin(w);
  // Erst vom Umhang abheben, dann nach vorn schwenken.
  x[2] = hinten[2] + (vorn[2] - hinten[2]) * (1 - Math.cos(w)) / 2 - 0.045 * Math.sin(w) * (1 - f);
  const R = mul(drehung(P, B.BRU), eul(mix([0, -Math.PI, -0.35], winkel, f)));
  const t = ort(P, B.BRU, x);
  setze(P, B.WL, R, t);
  const frei = 1 - weich(u, 0.84, 1);
  const pol = mix([-1, -0.8, -0.25], arm, weich(f, 0.45, 1));
  greife(P, false, add(t, app(R, [0, -0.045 + 0.055 * f, 0.034])), weich(u, 0, 0.28) * frei, pol);
  greife(P, true, add(t, app(R, [0, 0.218, 0])), weich(u, 0.60, 0.84) * frei);
}
