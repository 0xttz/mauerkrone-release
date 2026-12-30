// Meldung, wenn der Gegner in der Feldschlacht seinen Plan ändert: Er bricht ab und sammelt sich, greift wieder an, beschießt an der Furt die wartende Linie oder bläst zum Sturm.
//   const f = feldplan(H)   f() je Bild, sieht alle paar Takte nach. Liest nur w.mission.plan = { p, f, k, b, h } und tut ohne dieses Feld nichts
// Gemeldet wird erst, wenn der Spieler den Gegner sieht: im Bild oder in Sichtweite eigener Leute, nie im Nebel. Kommt das nicht rechtzeitig, bleibt es still. Der Plan beim Start oder nach dem Laden ist keine Meldung.
import { FELDPLAN as F } from '../data/lagezeichen.js';
import { SCHLACHT as S } from '../data/schlacht.js';

const { hypot } = Math;
// Mitte der gegnerischen Fähnlein, die zu sehen sind, sonst null
export function gegnerInSicht(w, me, seen, fog) {
  const da = seen && new Set(seen), eigen = w.units.filter(u => u.pl === me && u.mil && u.hp > 0); let x = 0, z = 0, n = 0;
  for (const V of w.vb) {
    if (!w.foe(me, V.pl) || V.ph === 'flieht') continue;
    const L = V.ids.map(id => w.unit(id)).filter(u => u?.hp > 0 && (!fog || fog[w.idx(u.x, u.z)]));
    if (L.length && (L.some(u => da?.has(u)) || eigen.some(u => hypot(u.x - V.mx, u.z - V.mz) < S.SICHT))) { x += V.mx * V.n; z += V.mz * V.n; n += V.n; }
  }
  return n ? { x: x / n, z: z / n } : null;
}
export function feldplan(H) {
  let welt = null, alt = '', stufe = 0, offen = null, naechster = 0;
  return () => {
    const { w } = H, P = w?.mission?.plan; if (!P?.p) return;
    const jetzt = P.p + ':' + (P.k || 0), s = P.b === undefined ? 0 : P.h ? 2 : 1; // s: 1 = Beschuss, 2 = zum Sturm geblasen
    if (w !== welt || w.t < naechster - F.alle) { welt = w; alt = jetzt; stufe = s; offen = null; naechster = 0; }
    if (w.t < naechster) return; naechster = w.t + F.alle;
    if (jetzt !== alt) { alt = jetzt; offen = F[P.p] ? { t: w.t, p: P.p } : null; stufe = s; } else if (s !== stufe) { stufe = s; if (s) offen = { t: w.t, p: s > 1 ? 'horn' : 'beschuss' }; }
    if (!offen || w.over) return;
    if (w.t - offen.t > F.frist) { offen = null; return; }
    const ort = gegnerInSicht(w, H.me, H.game.stage?.seen, H.karte?.fog); if (!ort) return;
    const [bild, satz, seite] = F[offen.p]; offen = null;
    H.meld.neu1({ id: 'feldplan', lvl: 1, bild, txt: satz + (seite[P.f] || '') + '.', ...ort });
  };
}
