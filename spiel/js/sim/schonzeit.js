// Schonzeit im freien Gefecht: Bis opt.friede rührt kein Burgherr den anderen an, auch der Mensch nicht.
// Während die Welt weiterläuft, sind Burgherren dann keine Feinde (World.foe, Merker w.ruhig). Planung, Bauregeln und Befehle kennen sie weiter
// als Gegner. Deshalb weist schonGrund feindliche Befehle mit einem Satz zurück, statt sie still verpuffen zu lassen.
// Missionen und der Lange Weg haben ihre eigenen Fristen (opt.peace) und bleiben, wie sie sind.
import * as BAL from '../data/balance.js';
import { BLD } from '../data/buildings.js';

const hyp = Math.hypot, WK = BAL.WEEK, FREI = new Set(['stop', 'leave', 'crew', 'build']);
export const friede = w => Math.max(0, (w.opt.friede || 0) - w.t); // so viele Takte hält sie noch
// Spielzeit wie im Gefechtsmenü. Auch der letzte gesperrte Takt zeigt noch eine Sekunde.
export function schonUhr(t) {
  const s = Math.ceil(t / BAL.TPS);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} min`;
}
export function schonTexte(t) {
  const rest = `Noch ${schonUhr(t)} Schonzeit`;
  return { kampf: `Kein Angriff · ${rest}`, nah: `Zu nah an der Burg · ${rest}` };
}
const fremd = (w, pl, id) => id >= 0 && !!w.pl[id]?.alive && !w.friend(id, pl);

// Bannkreis um fremde Burgen: so weit ihre Werke reichen und ein Dutzend Schritte darüber hinaus, aber nie über die Mitte zwischen beiden Burgen
function weite(w, q) {
  let r = 12; for (const b of w.blds) if (b.pl === q.id && BLD[b.t].cat === 'castle') r = Math.max(r, hyp(b.cx - q.sx, b.cz - q.sz));
  for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === q.id) r = Math.max(r, hyp(i % w.N - q.sx, ((i / w.N) | 0) - q.sz)); return Math.min(45, r) + 12;
}
export function bann(w, pl, x, z) {
  const p = w.pl[pl]; for (const q of w.pl) { if (!fremd(w, pl, q.id) || !w.bld(q.keep)) continue; const d = hyp(x - q.sx, z - q.sz); if (d < 57 && d < hyp(x - p.sx, z - p.sz) && d < weite(w, q)) return q; } return null;
}

// Warum ein Befehl in der Schonzeit nicht geht, sonst ''
export function schonGrund(w, c) {
  const q = friede(w), pl = c.pl; if (!q) return '';
  const { kampf, nah } = schonTexte(q);
  const dort = (x, z) => x !== undefined && z !== undefined && !!bann(w, pl, x, z);
  switch (c.t) {
    case 'order': { if (FREI.has(c.o)) return ''; const u = c.tg && w.unit(c.tg), b = c.b && w.bld(c.b), i = c.w ? w.idx(c.w[0], c.w[1]) : -1; if ((u && fremd(w, pl, u.pl)) || (b && fremd(w, pl, b.pl)) || (i >= 0 && w.wk[i] && fremd(w, pl, w.wown[i]))) return kampf; return !u && (dort(c.x, c.z) || c.pts?.some(s => dort(s[0], s[1]))) ? nah : ''; }
    case 'rally': case 'engine': return dort(c.x, c.z) ? nah : '';
    case 'ignite': return dort(c.x, c.z) ? kampf : '';
    case 'target': { const u = c.tg && w.unit(c.tg); return u && fremd(w, pl, u.pl) ? kampf : ''; }
    case 'heer': return kampf;
  } return '';
}

// Zwei Wochen vorher und am letzten Tag Bescheid sagen, jeden Takt aus World.tick
export function tickSchonzeit(w) {
  const e = w.opt.friede || 0; if (!e || w.t > e) return; const ende = w.t === e; if (!ende && w.t !== e - 2 * WK) return;
  for (const p of w.pl) if (p.alive && !p.ai) w.msg(p.id, ende ? 'schonEnde' : 'schonBald', ende ? 2 : 1);
}
