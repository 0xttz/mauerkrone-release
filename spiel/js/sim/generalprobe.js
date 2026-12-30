// Generalprobe: Frisch geladener Code rechnet bis zu zwanzigmal langsamer, bis der Browser ihn übersetzt hat. Das träfe die ersten Takte einer Partie und dann noch einmal den ersten Sturm.
// Deshalb spielt hinter dem Ladebild eine Wegwerfkopie voraus: Alltag, ein Marsch quer durchs Land, ein Scharmützel und der Sturm auf eine kleine Schanze. Die echte Welt merkt davon nichts, ihr Verlauf bleibt derselbe.
//   for (const _ of generalprobe(w)) await bild();      nach jeder Scheibe darf die Seite Luft holen
import { World } from './world.js';
import { orderUnits } from './army.js';

const TRUPP = ['swordsman', 'spearman', 'maceman', 'archer', 'axeman', 'engineer'], RAEUBER = ['bandit', 'bandit', 'poacher'];
function manoever(k) {
  const p = k.pl.find(p => p.alive && !p.ai) || k.pl.find(p => p.alive); if (!p) return; const N = k.N, n = k.nav.nearest(p.sx + (p.sx < N / 2 ? 24 : -24), p.sz + (p.sz < N / 2 ? 24 : -24), p.id, -1, 30); if (n < 0) return; const X = n % N, Z = (n / N) | 0, ids = [], fern = [];
  for (let i = -4; i <= 4; i++) for (const [x, z] of [[X + i, Z - 4], [X + i, Z + 4], [X - 4, Z + i], [X + 4, Z + i]]) if (k.inside(x, z, 3) && !k.canWall(p.id, 'palisade', x, z)) k.setWall(-2, i % 3 ? 'palisade' : 'wall', x, z); // Schanze der Räuber
  for (let i = 0; i < 12; i++) k.addSoldier(RAEUBER[i % 3], -2, X + (i % 4) - 1.5, Z + ((i / 4) | 0) - 1).st = 'attack'; for (let i = 0; i < 24; i++) (i < 18 ? ids : fern).push(k.addSoldier(TRUPP[i % 6], p.id, X - 9 + (i % 6), Z - 8 + ((i / 6) | 0)).id);
  orderUnits(k, { pl: p.id, ids, o: 'amove', x: X, z: Z }); orderUnits(k, { pl: p.id, ids: fern, o: 'move', x: N - p.sx, z: N - p.sz });
}
export function* generalprobe(w, takte = 60, scheibe = 10) {
  const k = World.load(w.save()); k.ai = w.ai; k.over = null; yield 0;
  for (let i = 1; i <= takte; i++) { if (i === scheibe) manoever(k); k.tick(); k.ev.length = 0; if (i % scheibe === 0) yield i; }
}
