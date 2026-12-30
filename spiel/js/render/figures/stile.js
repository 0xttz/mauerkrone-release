// Alle Kampfstile an einem Ort. FECHT[figur] = Kampfhaltung, Abwehr, Treffer und Gruss ohne Schule, STILE[figur] = [erste Schule, zweite Schule]:
// je { guard, hew, hew2, parry, feat, dazu nach Bedarf idle, walk, run, flinch, salute, shoot, aim … } → Name der Bewegung in CLIPS. props: { bewegung | alle: ['werkzeug'] }
import * as schild from './stile-schild.js';
import * as spiess from './stile-spiess.js';
import * as zwei from './stile-zwei.js';
import * as schuetzen from './stile-schuetzen.js';
import * as ross from './stile-ross.js';
import * as wurf from './stile-wurf.js';
import { CLIPS, gang, GANGART } from './clips.js';
import { J, HAND } from './rig.js';
import { mass, zieh } from './altmass.js';

// Beine und Becken dieser Gangarten kommen aus gang() (clips.js), damit der Standfuss nicht rutscht. Rumpf, Kopf, Haende und Waffe bleiben, wie die Schule sie fuehrt
const M = mass(J, HAND), trab = GANGART.trab, renn = { ...GANGART.renn, gait: 1.50 }, geh = { ...GANGART.walk, gait: 1.06 }, BEINE = {
  wWall: trab, wAusfall: trab, rAusfall: { ...renn, lean: 0.24 }, wZinken: { ...geh, low: 0.022, x: 0.042 }, wTenne: { ...geh, sway: 0.024, roll: 0.056, bob: 0.013, x: 0.040 }, rTenne: renn, rHaufen: { ...renn, lean: 0.26 },
  wNachtschatten: { ...GANGART.schleich, low: 0.085, lean: 0.30, x: 0.044 }, rNachtschatten: { ...renn, low: 0.050, lean: 0.36 }, wKlingentanz: { ...trab, gait: 1.24, anteil: 9 / 24, lean: 0.03, low: 0.018, bob: 0.020, heb: 0.055 }, rKlingentanz: { ...renn, lean: 0.12, bob: 0.022 },
};
if (M) for (const id in BEINE) {
  const c = CLIPS[id], g = gang(BEINE[id]); CLIPS[id] = { ...c, gait: BEINE[id].gait, n: 24, neu: 1, f: (p, u) => {
    c.f(p, u); zieh(p, M); const q = { ...p }; g(q, u); const dy = q.pel.map((v, i) => v - p.pel[i]), rumpf = p.tor.map((v, i) => v + p.pelR[i] - q.pelR[i]); // die Brust behaelt ihre Richtung
    for (const k of ['tr', 'tl', 'x1', 'x2', 'x3']) if (p[k]?.at?.[3]) p[k] = { ...p[k], at: p[k].at.map((v, i) => i < 3 ? v + dy[i] : v) }; for (const k of ['hL', 'hR']) if (p[k]?.[3]) p[k] = p[k].map((v, i) => i < 3 ? v + dy[i] : v); // was im Raum steht, geht mit dem Koerper mit
    for (const k of ['fL', 'fR', 'kL', 'kR', 'pel', 'pelR']) p[k] = q[k]; p.tor = rumpf;
  } };
}

const TEILE = [schild, spiess, zwei, schuetzen, ross, wurf];
export const FECHT = Object.assign({}, ...TEILE.map(t => t.FECHT)), STILE = Object.assign({}, ...TEILE.map(t => t.STILE));
