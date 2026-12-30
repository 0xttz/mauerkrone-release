// Kurze Wege zwischen den festen Plätzen eines Betriebs. Die Zwischenpunkte
// werden beim Aufbruch zu gewöhnlichen „in“-Schritten. Auch nach dem Laden,
// auf dem Weg zum Mittag und nach einer Unterbrechung gilt derselbe Grundriss.
import { eingang } from './tageslauf.js';

function platz(w, b, S, x, z, V) {
  const hier = ([X, Z]) => X === x && Z === z;
  for (let i = 0; i < (S.work?.length || 0); i++) if (hier(w.toWorld(b, S.work[i][0], S.work[i][1]))) return String(i);
  for (let i = 0; i < (S.idle?.length || 0); i++) if (hier(w.toWorld(b, S.idle[i][0], S.idle[i][1]))) return 'idle' + i;
  if (hier(w.door(b))) return 'tor';
  return V.some(hier) ? 'drin' : null;
}

export function dienstweg(w, u, b, S) {
  const o = u.q[0], hinein = o[0] === 'in';
  if (hinein ? o[5] !== b.id : u.inb !== b.id || (o[0] !== 'go' && o[0] !== 'near')) return;
  const V = eingang(w, b), von = u.inb === b.id ? platz(w, b, S, u.x, u.z, V) : 'tor';
  if (!von) return;
  const zu = hinein ? platz(w, b, S, o[1], o[2], V) : 'tor';
  if (!zu || von === zu) return;
  const P = S.weg[von + '>' + zu] || S.weg[zu + '>' + von]?.slice().reverse();
  // insHaus geht vom eigenen Hof direkt zur Kammer. Auf dem Weg dorthin
  // gehören die Stufen vor der Schwelle auch dazu, selbst bei leerem „weg“.
  const stufen = zu === 'drin' && o[1] === V.at(-1)[0] && o[2] === V.at(-1)[1]
    && !V.some(([x, z]) => x === u.x && z === u.z);
  if (!P && !stufen) return;
  const L = (P || []).map(([x, z, h = 0]) => ['in', ...w.toWorld(b, x, z), null, b.y + h, b.id]);
  if (stufen)
    for (const [x, z, y = null] of V.slice(0, -1)) L.push(['in', x, z, null, y, b.id]);
  u.q.unshift(...L);
}
