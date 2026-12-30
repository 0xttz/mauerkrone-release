// Ausbildung der KI-Burgherren. Handelt nur ueber S.cmd, also nach denselben Regeln und Preisen wie der Spieler
import { DRILL, FEE, SCHOOLS } from '../data/drill.js';
import { quarters } from './drill-lehre.js';

// ---------- Burgherren der KI bilden ebenfalls aus: gleiche Preise, gleiche Regeln. S = Momentaufnahme aus ai-util.js ----------
export function aiDrill(S) {
  const { w, p, B, V, tr } = S; if (!DRILL.open || B.n % 8 || V.skill < 0.3 || B.alarm > w.t || (B.w?.z || []).some(z => z.st === 'sammeln')) return; const frei = p.gold - (B.need || 0) - 260 + V.skill * 120; if (frei < 40) return; const M = {}; for (const u of S.home) if (SCHOOLS[u.u] && u.gr > 0 && !u.sc && !u.crew && !u.o) (M[u.u] ||= []).push(u); let t = '', n = 0; for (const k in M) if (M[k].length > n) { n = M[k].length; t = k; } if (!n || !quarters(w, p.id, p.sx, p.sz)) return;
  B.sch ||= {}; const s = (B.sch[t] ||= SCHOOLS[t].map((q, i) => [q.art === 'wild' ? tr.aggro + tr.raid * 0.4 : tr.defend + tr.wait * 0.4, i]).map(([v, i]) => [v + w.rng.next() * 0.25, i]).sort((a, b) => b[0] - a[0])[0][1] + 1), k = Math.min(n, 2 + Math.round(V.skill * 6), Math.floor(frei * 0.5 / Math.max(1, FEE[t]))); if (k < 1) return; const L = M[t].slice(0, k); if (S.cmd({ t: 'drill', ids: L.map(u => u.id), s }).ok && B.w?.post) for (const u of L) delete B.w.post[u.id];
}
