// Wie jede einzelne Pflanze auf Feldern und in Gärten gerade aussieht: Stufe aus CROPS und wie weit sie zur nächsten hin gestreckt ist. Der Stand kommt aus js/sim/reife.js, gemerkt wird hier nichts.
// Pflanzen wachsen nie im Gleichschritt: Innerhalb einer Gruppe oder eines Streifens beginnt eine etwas früher als die andere, und keine springt, sie geht Stufe für Stufe.
import { angefangen, gruppen, reife } from '../sim/reife.js';
import { lage } from './werkstueck.js';
import { kornstand } from './werkstueck-hof.js';

const { max, min, floor } = Math, klemm = t => max(0, min(1, t)), STREU = 0.15, STREUKORN = 0.06, GRENZE = [0, 0.14, 0.34, 0.55, 0.76, 1]; // STREU: Anteil der Zeit, um den die letzte später dran ist als die erste. GRENZE: bei welchem Stand das Korn die nächste Stufe erreicht
// Apfelbäume, Rebstöcke, Hopfen: leer wird eine Pflanze beim Pflücken, Griff für Griff, ein Apfelbaum in zwei Stufen, danach wächst sie wieder voll. Rückgabe: Stufe je Pflanze nach ihrer Nummer
function obst(w, b, G, F, T) {
  const C = F.C, K = reife(w, b), LA = [], bei = s => (LA[s] ??= b.ph === 2 && K.p ? lage(w, b, G, s, T, 2) : {}), A = b.cyc || b.ph === 2 ? C.folge : C.jung, aus = new Map();
  gruppen(b.t).forEach((q, n) => { const v = K.v[n], N = q.o.length, L = bei(q.s), da = !!L.u && L.i >= q.i, l = angefangen(K, n), f = !(K.p >> n & 1) ? 0 : max(da ? (L.i > q.i ? 1 : L.s.a === 'griff' ? min(1, L.t / L.n) : L.h / L.N) : 0, l ? l[0] : 0); // Auch im letzten Bild vor einer Unterbrechung zählt, was die Simulation schon gepflückt hat.
    q.o.forEach((o, k) => { if (f > 0 && (N === 1 || k < floor(N * f + 1e-6))) { aus.set(o, N > 1 || f > 0.99 ? C.leer : C.halb); return; } const g = klemm(v * (1 + STREU) - STREU * (k + 0.5) / N); aus.set(o, v >= 1 ? 3 : A[min(A.length - 1, floor(g * (A.length - 1) + 1e-6))]); }); }); return aus;
}
// Ein Halm mit dem Stand v seines Streifens: [Stufe, Streckung] oder null, wenn noch nichts zu sehen ist
export function halm(C, v, k) {
  if (v >= 1) return [3, 1]; const g = v * (1 + STREUKORN) - STREUKORN * k; if (g <= 0.012) return null; let i = 0; while (i < 4 && g >= GRENZE[i + 1]) i++; const A = C.folge, f = klemm((g - GRENZE[i]) / (GRENZE[i + 1] - GRENZE[i])), h = C.hoehe[A[i]], ab = i ? h : 0; return [A[i], (ab + (C.hoehe[A[i + 1]] - ab) * f) / h];
}
// Rückgabe: [[Pflanze, Stufe, Streckung], …]
export function pflanzen(w, b, G, F, T) {
  const C = F.C, ph = b.ph || 0; if (F.per && gruppen(b.t) && G?.stueck) { const S = obst(w, b, G, F, T); return F.P.map(p => [p, S.get(p.o) ?? 3, 1]); }
  const grow = ph === 2 ? 1 : b.grow || 0; if (!F.korn) return F.P.flatMap(p => { if (F.per) return [[p, ph === 0 ? 0 : ph === 2 ? 3 : C.jung[floor(grow * (C.jung.length - 1))], 1]]; const h = ph ? (C.folge ? halm(C, grow, p.k) : [max(0, min(C.stages - 1, floor(grow * (C.stages - 1) * 1.12 + (p.k - 0.5) * 0.4))), 1]) : null; return h ? [[p, ...h]] : []; });
  const K = reife(w, b), neu = b.korn?.n || [0, 0], steht = ph === 2 ? new Set(kornstand(w, b, G, F, T)) : null, L = []; // neu: diese Hälfte ist geräumt und schon wieder bestellt
  for (const p of F.P) { if (steht && !neu[p.st >> 2] && !steht.has(p)) continue; const v = K.v[p.sa], h = v < 0 ? null : halm(C, v, p.k); if (h) L.push([p, ...h]); } return L;
}
