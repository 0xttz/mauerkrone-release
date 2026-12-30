// Eine Mission kann einem Bauwerk vorschreiben, wo es stehen darf. Reine Daten in w.flags.bauzone, gelesen von der Bauprüfung und von der Anzeige:
//   { t: Bauart, kasten: [x0, z0, x1, z1], von, bis: Abstand zum Kasten, unter: Abstand zum nächsten gleichen Bau, nah, weit, dicht: Gründe,
//     sperr: [[x, z, Radius, Grund]], frei: [[x, z, Radius]] Stellen, an denen die Regel nicht gilt }
const hyp = Math.hypot;
// null = erlaubt, sonst der Grund. x, z ist die Mitte des Bauwerks
export function zonenGrund(w, x, z) {
  const q = w.flags?.bauzone; if (!q) return null;
  const [x0, z0, x1, z1] = q.kasten, abstand = (a, b) => hyp(Math.max(x0 - a, 0, a - x1), Math.max(z0 - b, 0, b - z1));
  const freigestellt = (a, b) => q.frei.some(([c, d, r]) => hyp(a - c, b - d) < r);
  if (freigestellt(x, z)) return null;
  const d = abstand(x, z); if (d < q.von) return q.nah; if (d > q.bis) return q.weit;
  const s = q.sperr.find(([a, b, r]) => hyp(a - x, b - z) < r); if (s) return s[3];
  // Was selbst falsch steht (Spielstände von früher), versperrt keinen guten Platz
  const gilt = b => b.pl === 0 && b.t === q.t && !freigestellt(b.cx, b.cz) && abstand(b.cx, b.cz) >= q.von && abstand(b.cx, b.cz) <= q.bis;
  return w.blds.some(b => gilt(b) && hyp(b.cx - x, b.cz - z) < q.unter) ? q.dicht : null;
}
