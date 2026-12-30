// Vorsicht: Rüstet der Mensch nebenan auf, hält ein Burgherr mehr Leute, statt auf seinem Gold zu sitzen.
// Boten brauchen ihre Zeit, und wer wenig gelernt hat, nimmt die Nachricht nicht ganz ernst. Untereinander wachsen die Heere der Burgherren schon über ihre Feldzüge (target in ai-war.js).
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { value } from './ai-util.js';

export function vorsicht(S) { // so viele Leute unter Waffen hält er für nötig, Wachen eingerechnet
  const { w, p, B, V, tr } = S, W = B.w; if (w.mission) return 0; // Missionen und der Lange Weg sind einzeln abgestimmt
  if (w.t - (W.vt ?? -1e9) >= 2 * BAL.WEEK) { // alle zwei Wochen kommt jemand herum, der drüben war
    let m = 0; for (const q of w.pl) if (q.alive && !q.ai && w.foe(q.id, p.id)) m = Math.max(m, value(w.units.filter(u => u.pl === q.id && u.mil && u.u !== 'lord' && u.hp > 0 && !u.rm && !UNITS[u.u].beast)));
    const alt = W.vs || 0; W.vt = w.t; W.vs = Math.round(alt + (m - alt) * (m > alt ? 0.35 + 0.4 * V.skill : 0.3));
  }
  if (!W.vs) return 0; const L = S.mine, mittel = L.length > 5 ? Math.max(40, value(L) / L.length) : 55; return Math.round(W.vs * (0.12 + 0.65 * V.skill) * (0.85 + tr.defend * 0.3) / mittel); // hinter Mauern hält einer gegen zwei
}
export const bedroht = S => (S.B.w?.vs || 0) > 900 && vorsicht(S) > S.mine.length * 1.5; // dann lohnt ein Söldnerlager früher als sonst
