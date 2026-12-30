// Wohin geht einer als Nächstes? Liest Weg und Handgriffe, die er noch vor sich hat, und ändert nichts. Die Folgekamera (js/render/folge-kamera.js) weicht damit aus, bevor er hinter einem Haus verschwindet.
//   ausblick(w, u, x, z, v, t, T)   Ort in t Sekunden, wenn er jetzt bei x, z steht und v Kacheln je Sekunde schafft. T = Spieltempo. null = von hier aus nicht vorherzusagen
//   hatVor(u)                       bringt ihn sein nächster Schritt noch von der Stelle?
const { floor, hypot } = Math;
export const hatVor = u => !!u.path || (!!u.q?.length && !u.mil && u.q[0][0] !== 'hide');
export function ausblick(w, u, x, z, v, t, T = 1) {
  const S = w.nav?.S, q = u.q || []; if (!S || u.up || u.mil || (!u.path && !q.length)) return null;
  const hin = (X, Z) => { const d = hypot(X - x, Z - z), k = d > v * t ? v * t / d : 1; x += (X - x) * k; z += (Z - z) * k; t -= d / v; };
  if (u.path) for (let k = u.pi; k < u.path.length && t > 0; k++) { const i = u.path[k] % S; k === u.pi && u.tx ? hin(u.tx, u.tz) : hin(i % w.N + 0.5, floor(i / w.N) + 0.5); }
  for (let k = u.path && q[0]?.[0] === 'go' ? 1 : 0; k < q.length && k < 6 && t > 0; k++) { const [op, a, b] = q[k]; if (op === 'go' || op === 'in') { if (!(a >= 0 && b >= 0)) break; hin(a, b); } else if (op === 'do') t -= (b || 5) / 10 / T; else if (op === 'hide' || op === 'near') break; }
  return [x, z];
}
