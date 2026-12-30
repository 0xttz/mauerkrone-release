// Wer eine Bresche flickt, hat die Waffe abgelegt: dieselbe Figur ohne alles, was sie in Händen hält. Seine Waffe steht so lange in der Pyramide neben der Baustelle (u.o.ab, js/sim/flickwerk.js), genau dieselbe, mit Wimpel und Farbe.
import { B, NB, pose, solve } from './figures/rig.js';
import { EXTRA } from './figures.js';
import { CLIPS } from './figures/clips.js';
import { waffenOrt } from '../sim/flickwerk.js';

const WAFFE = new Set([B.TR, B.TL, B.WP, B.WL, B.WH, B.WN, B.WA, B.WS]);
const teil = ({ f, u, idx }, ist) => { const L = []; for (let i = 0; i < idx.length; i += 3) if (ist(u[idx[i] * 12 + 4])) L.push(idx[i], idx[i + 1], idx[i + 2]); return { f, u, idx: new idx.constructor(L) }; };
function gruppe(view, base, art, ist) { if (!base.L) base.open(); const g = base[art] ||= view.grp(art + ':' + base.id, null, { spaet: 1 }); if (g.source !== base.L || g.fertig !== base.fertig) { g.source = base.L; g.netze(base.L.slice(0, base.fertig + 1).map(s => teil(s.netz, ist))); } return g; }

export const flickt = u => u.o?.k === 'flick' && !!u.o.ab && u.hp > 0;
export function unbewaffnet(view, base) { const g = gruppe(view, base, 'werk', b => !WAFFE.has(b)); g.rang = base.rang; return g; } // outfit für FigureView.add(), wie campSidearm

// Was steht: Stangen und Bogen auf dem Fuß, Klingen auf der Spitze, der Schild daneben auf der Kante. Jedes für sich, denn jedes reicht verschieden tief
const STUECKE = [['stange', new Set([B.WP, B.WL, B.WN]), 'bwWaffe'], ['klinge', new Set([B.WH]), 'bwKlinge'], ['schild', new Set([B.WS]), 'bwWaffe']].map(([id, S, clip]) => ({ id, S, clip, outfit: (view, base) => { const g = gruppe(view, base, id, b => S.has(b)); g.rang = null; return g; } })), RUHE = {};
// So tief reicht ein Stück in seiner Haltung unter den Griff: um so viel wird es angehoben, dann steht es auf dem Boden. null = diese Figur trägt nichts dergleichen
function tiefe(view, base, q) {
  if (!base.L) base.open(); const T = base.tiefe?.von === base.L ? base.tiefe : (base.tiefe = { von: base.L }); if (T[q.id] !== undefined) return T[q.id]; const M = RUHE[q.clip] ||= (() => { const p = pose(), o = new Float32Array(NB * 12); p.arm = 1; CLIPS[q.clip].f(p, 0); return solve(p, o, 0); })();
  const { f, u, idx } = base.L[0].netz; let y = null; for (let i = 0; i < idx.length; i++) { const v = idx[i], b = u[v * 12 + 4]; if (!q.S.has(b)) continue; const k = b * 12 + 4, h = M[k] * f[v * 8] + M[k + 1] * f[v * 8 + 1] + M[k + 2] * f[v * 8 + 2] + M[k + 3]; if (y === null || h < y) y = h; } return T[q.id] = y;
}
// Alle abgestellten Waffen einer Karte. Frisch abgelegte gehen in 0,3 s aus der Hand an ihren Platz
export function pyramide(figs, w, mem, o, farbe, zeit) {
  // Schon auf dem Anmarsch entstehen die Netze ohne Waffe und die Waffen für sich, je Bild eines: So stockt nichts, wenn der Erste ablegt
  for (const u of w.units) if (u.o?.k === 'flick' && !u.o.ab && mem.has(u.id)) { const base = figs.netz(figs.main[u.kind] || figs.main.peasant, w.pl[u.pl]?.partei || undefined, mem.get(u.id).seed); if (!base.L) base.open(); if (base.bereit === base.L) continue; const k = base.warm = base.warmVon === base.L ? base.warm + 1 : 0; base.warmVon = base.L; if (k === 0) unbewaffnet(figs, base); else if (tiefe(figs, base, STUECKE[k - 1]) !== null) STUECKE[k - 1].outfit(figs, base); if (k === STUECKE.length) base.bereit = base.L; break; }
  for (const u of w.units) {
    const m = mem.get(u.id); if (!flickt(u) || !Array.isArray(u.o.ab)) { if (m) m.hielt = true; continue; } const a = u.o.ab, [x, z] = waffenOrt(a); if (m && m.abVon !== a) { m.abVon = a; m.abSeit = m.sicht > 0 && m.hielt ? zeit : -9; m.hielt = false; /* nach dem Laden hat ihn hier noch keiner mit der Waffe gesehen: Sie steht schon */ m.abX = m.x; m.abZ = m.z; m.abW = m.yaw; } // neu abgelegt, oder eben geladen
    const k = m ? Math.max(0, Math.min(1, (zeit - m.abSeit) / 0.3)) : 1, g = k * k * (3 - 2 * k), yaw = Math.atan2(a[0] - x, a[1] - z), X = m ? m.abX + (x - m.abX) * g : x, Z = m ? m.abZ + (z - m.abZ) * g : z; o.team = farbe(w, u.pl); o.tracht = w.pl[u.pl]?.partei || undefined; o.carry = null; o.seed = m?.seed ?? 0.4; o.scale = 0.97 + 0.06 * o.seed; o.fade = 0; o.id = undefined; o.rank = 0; o.style = 0; o.opponent = o.belt = null; o.frei = true;
    const base = figs.netz(figs.main[u.kind] || figs.main.peasant, o.tracht, o.seed), turn = m ? m.abW + Math.atan2(Math.sin(yaw - m.abW), Math.cos(yaw - m.abW)) * g : yaw;
    for (const q of STUECKE) { const t = tiefe(figs, base, q); if (t === null) continue; o.outfit = q.outfit; figs.add(u.kind, X, w.hAt(X, Z) - t * o.scale - 0.015, Z, turn, EXTRA[q.clip], 0, o); } o.outfit = null; o.frei = false;
  }
}
