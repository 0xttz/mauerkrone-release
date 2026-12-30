// Vortritt im Hof eines Betriebs. Dort gehen die Leute gerade von Platz zu Platz, ohne Wegfindung (OP.in und OP.go in jobs.js), also achten sie hier selbst aufeinander:
// Wer schwer trägt, geht zuerst, sonst der Dienstältere. Der andere bleibt kurz stehen und lässt ihn vorbei. Um den, der steht und arbeitet, geht man im Bogen.
// Gespeichert wird nur u.hw (Takt, seit dem er wartet), darf fehlen. Kein w.rng.
import { GOODS } from '../data/goods.js';
import { slide, setAnim } from './move.js';
import { hyp } from './unit.js';

const NAH = 0.36, VORAUS = 0.62, GEDULD = 14; // Abstand zweier Leute, so weit schaut er voraus, so lange wartet er höchstens
const rang = u => (GOODS[u.carry] ? 2 : u.carry ? 1 : 0), geht = u => u.x !== u.ox || u.z !== u.oz, vor = (a, b) => rang(a) > rang(b) || (rang(a) === rang(b) && a.id < b.id);
// Auf dem schmalen Weg am Westrand des Ackers liegt auf der einen Seite
// das ungemähte Korn. Dort weicht man zur Scheune hin aus, auch nach Drehung.
function feldrand(b, q, dx, dz) {
  if (b.t !== 'wheat' || b.ph !== 2) return 0;
  const a = b.rot * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
  const x = (q.x - b.cx) * c - (q.z - b.cz) * s, seit = dz * c + dx * s;
  return x < -1 && x > -1.65 && Math.abs(seit) > 0.75 ? -Math.sign(seit) : 0;
}
const gleichWeg = q => { const o = q.q[0]; return !o || o[0] !== 'neben' && (o[0] !== 'do' || o[2] <= 6); }; // bricht eben auf oder ist im letzten Griff
// Er wartet. Steht er dem anderen dabei im Weg, tritt er zur Seite, im Zweifel zur Hofmitte
function weiche(w, u, q, b, spd, anim) {
  const l = hyp(q.x - q.ox, q.z - q.oz); if (!l) return setAnim(w, u, 'idle'); const qx = (q.x - q.ox) / l, qz = (q.z - q.oz) / l, ax = u.x - q.x, az = u.z - q.z, s = ax * qz - az * qx; if (ax * qx + az * qz < -0.05 || Math.abs(s) >= NAH) return setAnim(w, u, 'idle');
  const m = (b.cx - q.x) * qz - (b.cz - q.z) * qx, seite = feldrand(b, q, qx, qz) || Math.sign(Math.abs(s) > 0.12 ? s : m || s || 1), v = seite * (NAH + 0.02) - s; slide(w, u, u.x + qz * v, u.z - qx * v, spd * 0.7, undefined, anim);
}
// Ein Schritt auf (x, z) zu, sonst wie slide(). true: angekommen
export function schritt(w, u, b, x, z, spd, y, anim) {
  if (!b?.ws || b.ws.length < 2) return slide(w, u, x, z, spd, y, anim);
  const d = hyp(x - u.x, z - u.z); if (d < 0.12) { u.hw = 0; return slide(w, u, x, z, spd, y, anim); } const dx = (x - u.x) / d, dz = (z - u.z) / d; let steht = null, sq = 9;
  for (const id of b.ws) {
    const q = id !== u.id && w.unit(id); if (!q || q.inside || q.hp <= 0) continue; const ax = q.x - u.x, az = q.z - u.z, l = ax * dx + az * dz, s = ax * dz - az * dx; if (l <= 0.02 || l > VORAUS || Math.abs(s) > NAH || Math.abs(q.y - u.y) > 0.5) continue;
    if (geht(q) && vor(q, u) || gleichWeg(q) && hyp(q.x - x, q.z - z) <= NAH) { // er kommt, oder er steht noch da, wo ich hinwill: ich warte
      // Auf dem gemeinsamen Ausgang wartet der Vordere noch auf seinen
      // nächsten Weg. Die Geduld erst zählen, wenn er wieder losgehen kann.
      if (q.wait > w.t && !q.inb && u.q[0]?.[0] === 'near' && hyp(q.x - x, q.z - z) <= NAH) {
        u.hw = 0; setAnim(w, u, 'idle'); return false;
      }
      const t = u.hw ? w.t - u.hw : 0; if (t > GEDULD * 2) u.hw = 0; else if (t <= GEDULD) { u.hw ||= w.t; weiche(w, u, q, b, spd, anim); return false; }
    }
    // Nach Ablauf der Wartezeit ebenfalls seitlich vorbei. Sonst genügt
    // ein Schritt des Entgegenkommenden, damit beide ineinanderlaufen.
    if (l < sq && (hyp(q.x - x, q.z - z) > NAH || q.q[0]?.[0] === 'in' && u.hw && w.t - u.hw > GEDULD)) { sq = l; steht = [q, s]; }
  }
  if (!steht) return slide(w, u, x, z, spd, y, anim);
  const [q, s] = steht, seite = feldrand(b, q, dx, dz) || (Math.abs(s) > 0.03 ? -Math.sign(s) : ((b.cx - q.x) * dz - (b.cz - q.z) * dx) < 0 ? -1 : 1); // auf der Seite vorbei, auf der er schon ist, sonst zur Hofmitte
  slide(w, u, q.x + dz * seite * (NAH + 0.02), q.z - dx * seite * (NAH + 0.02), spd, undefined, anim); return false;
}
