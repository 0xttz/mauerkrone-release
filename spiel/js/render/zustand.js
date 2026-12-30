// Was man einem Soldaten ansieht: Die Simulation nennt nur gehen, stehen und Hut. Sein Zustand macht daraus Flucht, Hinken, Torkeln oder den Spieß gegen Reiter. Gezeichnet sind die Bewegungen in figures/gefecht.js.
import { UNITS } from '../data/units.js';
import { animInfo } from './figures.js';

const { hypot, sin, cos, min } = Math, GEHT = new Set(['walk', 'run']), STEHT = new Set(['idle', 'guard']), SPIESS = new Set(['militia', 'spearman', 'pikeman']);
const WUNDE = { hinkt: 0.35, torkelt: 0.15 };                                     // Anteil der Lebenskraft: darunter sieht man es beim Gehen
const TAKT = { hinken: [0, 2.2], torkeln: [0, 1.6], flucht: [0.9, 3] };           // Doppelschritte je Sekunde: schneller würde er trippeln, langsamer schweben. Dann bleibt es beim gewöhnlichen Gang
const REITER = { weit: 9, vorn: 0.5, neu: 3, halten: 12 };                        // so nah (Kacheln) und so weit vorn (Kosinus) muss ein Reiter sein, Liste alle neu Takte, der Spieß bleibt mindestens halten Takte im Boden
const EIGEN = new Set(['flucht', 'hinken', 'torkeln', 'stemmen', 'jubel', 'rueck', 'seitL', 'seitR', 'guard']); // Bewegungen, die erst die Ansicht wählt, sie beginnen beim Wechsel

const WEG = new Map(), weg = (kind, a) => { const k = kind + ' ' + a; let g = WEG.get(k); if (g === undefined) WEG.set(k, g = animInfo(kind, a).gait / (a === 'flucht' ? 3 : 1)); return g; }; // Weg je Doppelschritt, der Fluchtlauf hat drei in einer Schleife
const passt = (kind, a, v) => { const g = weg(kind, a), t = g > 0 ? v / g : 0; return g > 0 && t >= TAKT[a][0] && t <= TAKT[a][1]; };

export class Zustand {
  constructor(w) { this.w = w; this.ross = []; this.seit = -99; }
  // Bewegung, die der Mann zeigt. m = Gedächtnis der Bühne zu dieser Figur, k = Sekunden seit dem letzten Bild
  zeigt(u, m, k) {
    const a = u.anim, d = UNITS[u.u]; if (d.mount || d.beast || d.engine || u.carry) return a;
    if (STEHT.has(a)) return !u.up && SPIESS.has(u.u) && this.stemmt(u, m) ? 'stemmen' : a;
    if (!GEHT.has(a)) return a; const v = hypot(u.x - u.ox, u.z - u.oz) * 10; m.v = m.v === undefined || k > 0.5 ? v : m.v + (v - m.v) * min(1, k * 5); const f = u.hp / u.mhp;
    if (f < WUNDE.torkelt && passt(u.kind, 'torkeln', m.v)) return 'torkeln'; if (f < WUNDE.hinkt && passt(u.kind, 'hinken', m.v)) return 'hinken';
    return u.o?.k === 'flee' && passt(u.kind, 'flucht', m.v) ? 'flucht' : a;
  }
  stemmt(u, m) {
    const w = this.w, t = w.t; if (t - this.seit >= REITER.neu || t < this.seit) { this.seit = t; this.ross.length = 0; for (const q of w.units) if (q.mil && q.hp > 0 && !q.inside && UNITS[q.u]?.mount) this.ross.push(q); }
    if (m.spiess > t) return true; if (m.ohne === t) return false; const s = sin(u.yaw), c = cos(u.yaw); for (const q of this.ross) { const x = q.x - u.x, z = q.z - u.z, l = hypot(x, z); if (l < REITER.weit && x * s + z * c > REITER.vorn * l && w.foe(u.pl, q.pl)) { m.spiess = t + REITER.halten; return true; } } m.ohne = t; return false; // ohne = in diesem Takt schon umgesehen, bis zum nächsten rührt sich keiner
  }
  // Seit wann läuft die gezeigte Bewegung? Wechselt sie, ohne dass die Simulation etwas Neues beginnt, blendet die Figur trotzdem über
  seitWann(u, m, a, T) { if (m.an !== a) { m.vor = m.an; m.an = a; m.ab = T; } return (EIGEN.has(a) || EIGEN.has(m.vor)) && m.ab > u.at ? m.ab : u.at; }
}
