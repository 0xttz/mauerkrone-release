// Die Bank vor dem Wohnhaus: zwei Kloben, eine Bohle. Wo eine steht, sagt bankAm() in js/sim/viertel.js, dieselbe Funktion, nach der sich die Leute setzen. Gebaut wie die Festtafel (feast.js), gezeichnet mit dem Material der Bauten.
import { Sphere } from '../../lib/three.webgpu.js';
import { Mesher, LAY, lin } from './kit.js';
import { bankAm, sitztAufBank } from '../sim/viertel.js';
import { BANK } from '../data/musse.js';
import { hash2 } from '../core/rng.js';

const HOCH = 0.235, neutral = [1, 1, 1], _s = new Sphere(); // Sitzhöhe der Haltung „sit“
function bohle(art) {
  const m = new Mesher(), holz = { c: lin(art ? '#8d7355' : '#7a644c'), lay: LAY.PLANKS, bottom: true }, L = BANK.lang; m.groundAO = false;
  m.box(0, HOCH - 0.038, 0, L, 0.038, 0.2, holz);
  if (art) for (const s of [-1, 1]) m.cyl(s * (L / 2 - 0.12), -0.12, 0, 0.082, 0.075, HOCH + 0.082, 8, { c: lin('#6a5540'), lay: LAY.TIMBER }); // Hackklötze
  else for (const s of [-1, 1]) for (const z of [-0.07, 0.07]) m.beam(s * (L / 2 - 0.14), HOCH - 0.03, z * 0.6, s * (L / 2 - 0.06), -0.12, z * 1.25, 0.036, { c: lin('#6a5540'), lay: LAY.TIMBER }); // gespreizte Beine
  return m;
}
export function drawBaenke(w, view, frustum) {
  for (const b of view.vis) {
    if (b.t !== 'house' || b.prog < 1) continue; _s.center.set(b.cx, b.y || 0, b.cz); _s.radius = 3.2; if (!frustum.intersectsSphere(_s)) continue;
    const B = bankAm(w, b); if (!B) continue;
    const r = view.rec?.get(b.id); if (r?.nach && !w.some(B.x, B.z, 0.7, u => sitztAufBank(w, u))) continue; // baut das Bild noch, steht dort das Gerüst
    const art = r ? (r.bankArt ??= hash2(b.id, 5, 8) < 0.5 ? 0 : 1) : (hash2(b.id, 5, 8) < 0.5 ? 0 : 1);
    const rnd = r ? (r.bankRnd ??= hash2(b.id, 9, 1)) : hash2(b.id, 9, 1);
    const yaw = B.yaw; let c, s;
    if (r && r.bankYaw === yaw) { c = r.bankC; s = r.bankS; }
    else { c = Math.cos(yaw); s = Math.sin(yaw); if (r) { r.bankYaw = yaw; r.bankC = c; r.bankS = s; } }
    view.siteProp('hausbank' + art, () => bohle(art)).put(B.x, B.y, B.z, c, s, neutral, 1, 0, rnd);
  }
}

// ---------- Wer auf einer Bank sitzt, braucht keinen Hocker ----------
const OHNE = { sit: [], sitzbrot: ['loaf'], sitzkrug: ['mug'] };
export const aufBank = (w, u, an) => (OHNE[an] && sitztAufBank(w, u) ? OHNE[an] : null);
