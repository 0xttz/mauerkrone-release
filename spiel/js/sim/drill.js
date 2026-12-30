// Kampfschulen im Gefecht: Angriff waehlen, Aufprall, Abwehr, Geschosse mit besonderen Zuegen. Reine Rechnung wie alles in js/sim. Dazu gehoeren drei Nachbarn, alle auch von hier zu holen:
//   drill-rolle.js Erfahrung, Taten, Veteranen, Gefallene      drill-lehre.js Waffenuebung und Unterricht bei der Kaserne      drill-ki.js Ausbildung der KI-Burgherren
// Felder je Einheit (js/sim/unit.js): xp Erfahrung, gr Rang 0..3, sc Schule 0..2, bn Zahl der Angriffe, bt/bi/bv/bk/bo vorgemerkter Angriff (Takt, Ziel, Schaden, 1 Geschoss | 2 Meisterstueck, Geschoss),
//   ri naechster Hieb ist ein Nachstich, np Abwehren, kl Besiegte, kt Besiegte nach Art, nam Name, bei Beiname, tat Geschichte [[Takt, Art, Zusatz]…], dp bezahlte Schule, dl Rest des Unterrichts, sp Uebungspartner, wd Wunden [[Takt, Stelle, Art, Gegner]…]
import { UNITS, MULT } from '../data/units.js';
import { GRADES, IMPACT, PARRIED, school, trained, traits } from '../data/drill.js';
import { NO_DECK } from './nav.js';
import { hyp } from './unit.js';
import { stufe, bleibt } from './move.js';
import { hurt, react, face, shoot, acquire, armorOf, reachOf, swing } from './army.js';
export * from './drill-rolle.js';
export * from './drill-lehre.js';
export * from './drill-ki.js';

const LEER = Object.freeze({}), act = (w, u, a) => { u.anim = a; u.at = w.t; }, SCHILD = new Set(['spearman', 'maceman', 'swordsman', 'knight', 'javelin']), WAFFE = new Set(['hew', 'hew2', 'feat', 'slash', 'stab', 'smash', 'shoot', 'xshoot', 'throw']);
export const attacking = u => WAFFE.has(u.anim);
export const def = u => (u.sc ? trained(u.u, u.sc, u.gr) : UNITS[u.u]);
const zug = u => (u.sc ? traits(u.u, u.sc, u.gr) : LEER), kunst = u => (u.bk & 2 ? school(u.u, u.sc)?.feat.z || LEER : LEER);

// ---------- Angriff: Bewegung waehlen, Schaden berechnen, Aufprall vormerken ----------
// Naechster Angriff { a: Bewegung oder '' fuer die uebliche, n: Takte bis zum Aufprall, f: Faktor }. shot = 1 fuer Geschosse
export function stroke(u, d, shot) {
  const S = u.sc ? school(u.u, u.sc) : null, k = ++u.bn; u.bk = shot ? 1 : 0; if (!S) return { a: '', n: shot ? (d.rtype === 'javelin' || d.rtype === 'fire' ? IMPACT.throw : 0) : IMPACT.slot[u.u] ?? IMPACT[swing[d.type]] ?? 3, f: 1 };
  const F = S.feat, B = S.blow, feat = u.gr > 2 && F && !F.immer && (shot ? B.shoot || B.throw : B.hew) && (F.anritt ? u.run > 4 : F.nach ? u.ri : k % F.jede === 0); if (feat) { u.bk |= 2; u.ri = 0; const n = B.feat ?? B.shoot ?? B.throw; return { a: B.feat ? 'feat' : '', n: shot && n < 2 ? 0 : n, f: F.f || 1 }; }
  if (shot) { const n = B.throw ?? B.shoot ?? 1; return { a: '', n: n < 2 ? 0 : n, f: 1 }; } if (!B.hew) return { a: '', n: IMPACT.slot[u.u] ?? IMPACT[swing[d.type]] ?? 3, f: 1 }; const a = k % 3 === 2 ? 'hew2' : 'hew'; return { a, n: B[a], f: 1 };
}
// Faktor des Angreifers aus Rang und Schule. type = Waffenart
export function edge(w, a, t, type) {
  let f = GRADES[a.gr].atk; if (!a.sc) return f; const z = zug(a), y = kunst(a), T = UNITS[t.u], pi = y.pierce || z.pierce || 0; if (pi) { const m = MULT[type]?.[armorOf(t)] ?? 1; if (m < 1) f *= (m + (1 - m) * pi) / m; }
  if (z.brace && T?.mount && a.run < 0.4) f *= z.brace; if (z.fury) f *= 1 + z.fury * (1 - a.hp / a.mhp); if (z.flank && t.mil && t.tg && t.tg !== a.id) f *= z.flank; if (z.wood && T?.engine) f *= z.wood; if ((a.bk & 1) && z.aimed && w.t - a.sT > 60) f *= z.aimed; return f;
}
export const braced = t => t.sc > 0 && !!zug(t).brace && !t.path; // wer mit gesenktem Spiess steht, nimmt dem Anritt die Wucht
// Takte vom Beginn eines Hiebs, bis er ausgeklungen ist und die Kampfhaltung wieder uebernimmt: lange Schlaege einer Schule duerfen nachschwingen
export const ausklang = u => { const b = u.sc ? school(u.u, u.sc)?.blow[u.anim] : 0; return b ? Math.max(8, b + 6) : 8; };
export function plan(w, u, k, t, v) { u.bt = w.t + Math.max(1, k.n); u.bi = t.id; u.bv = v * k.f; }
// Geschosse: o wie bei shoot(). Bogen und Armbrust loesen sofort, Geworfenes verlaesst die Hand erst nach dem Ausholen
export function release(w, u, k, o, snd) { const z = zug(u), y = kunst(u), tw = y.twin || z.twin, th = y.through || z.through, pu = y.push || z.push, br = y.burst || z.burst; o.dmg *= k.f * (tw || 1); if (br && o.sp) o.sp *= br; if (tw) o.n2 = 1; if (th || pu) o.zg = { th: th || 0, pu: pu || 0 }; o.snd = snd; if (k.n < 1) { fire(w, u, o); u.bk = 0; return; } u.bt = w.t + k.n; u.bi = o.tg; u.bo = o; const t = w.unit(o.tg); if (t) { o.res = o.dmg * (tw ? 2 : 1); t.inc = (t.inc || 0) + o.res; } } // schon beim Ausholen anmelden, sonst zielen alle auf denselben
function fire(w, u, o) { let t = o.tg ? w.unit(o.tg) : null; if (t && o.res) t.inc = Math.max(0, (t.inc || 0) - o.res); if (o.tg && (!t || t.hp <= 0 || t.rm || t.under || t.inside)) { const d = def(u); t = d.rng ? acquire(w, u, d, d.rng) : null; if (!t) return; o.tg = u.tg = t.id; face(u, t.x, t.z); } shoot(w, u, o); if (o.n2) shoot(w, u, o); w.sfx(o.snd, u.x, u.z, 0.5); }
// Aufprall eines vorgemerkten Angriffs
export function land(w, u, d) {
  const id = u.bi, v = u.bv, o = u.bo; u.bt = 0; u.bo = null; if (u.bk & 1) { u.bk = 0; if (o) fire(w, u, o); return; } const t = w.unit(id), z = zug(u), y = kunst(u); u.bk = 0; if (!t || t.hp <= 0 || t.rm || t.under || t.inside) return; const R = reachOf(d); if (hyp(t.x - u.x, t.z - u.z) > R + 0.85 || Math.abs(t.y - u.y) > 1.7) return; // ins Leere
  const sw = y.sweep || z.sweep, st = y.stagger || z.stagger || 0, pu = y.push || z.push || 0; meet(w, u, d, t, v, st, pu, 1); if (!sw) return;
  let n = sw[0]; const s = Math.sin(u.yaw), c = Math.cos(u.yaw); for (const q of w.near(u.x, u.z, R + 0.4)) { if (n < 1) break; if (q === t || (!q.mil && q.u !== 'civ') || !w.foe(u.pl, q.pl) || q.under || q.inside || !!q.up !== !!u.up || Math.abs(q.y - u.y) > 1.2) continue; if (!sw[2] && (q.x - u.x) * s + (q.z - u.z) * c < 0.15) continue; n--; meet(w, u, d, q, v * sw[1], st * 0.5, pu * 0.5, 0); }
}
const vorn = (t, u) => (u.x - t.x) * Math.sin(t.yaw) + (u.z - t.z) * Math.cos(t.yaw) > -0.15;
function meet(w, u, d, t, v, st, pu, first) { // ein Hieb trifft: Abwehr, Deckung, Rueckstoss
  if (first && !t.up) { const i = w.idx(t.x, t.z); if (w.trail[i] < 215) w.trail[i] = Math.min(215, w.trail[i] + 26); } // wo gekämpft wird, wächst kein Gras
  const T = UNITS[t.u], eng = T?.engine, z = zug(t), pl = armorOf(t), metal = pl === 'plate' || pl === 'mail';
  if (z.parry && !eng && !t.bt && vorn(t, u) && w.rng.next() < z.parry) { v *= PARRIED; if (!t.path) { bleibt(t); act(w, t, 'parry'); } t.np++; t.cd = Math.max(2, t.cd - 3); if (t.gr > 2 && school(t.u, t.sc).feat.nach) { t.ri = 1; t.cd = Math.min(t.cd, 2); } w.sfx('clash', t.x, t.z, 0.6); w.fx('hit', (t.x * 2 + u.x) / 3, t.y + 0.75, (t.z * 2 + u.z) / 3); }
  else {
    if (z.taken) v *= z.taken; if (z.wall) v *= 1 - z.wall * mates(w, t); if (st && !eng) { t.cd += Math.round(st); if (t.bt && t.bt - w.t > 1 && st > 4) t.bt = 0; } if (pu && !eng && !T?.mount) shove(w, t, t.x - u.x, t.z - u.z, pu);
    if (!eng && !t.path && !t.bt && t.anim !== 'aim' && v >= t.mhp * 0.035) { bleibt(t); act(w, t, SCHILD.has(t.u) && v < t.mhp * 0.12 && vorn(t, u) ? 'parry' : 'flinch'); } if (first) w.sfx(d.type === 'blunt' ? 'smash' : pl === 'mail' && (w.t + u.id) % 2 ? 'mail' : metal ? 'clash' : 'hit', t.x, t.z, 0.5); if (w.t % 2 || !first) w.fx('hit', t.x, t.y + 0.6, t.z);
  }
  hurt(w, t, v, u.pl, u.id); if (t.hp > 0) react(w, t, u.id); else if (d.beast && u.til) u.til = 1; // satt: der Wolf zieht ab
}
function mates(w, t) { let n = 0; for (const q of w.near(t.x, t.z, 1.4)) if (q !== t && q.u === t.u && q.sc === t.sc && q.pl === t.pl && ++n > 2) break; return n; }
// zurueckdraengen, soweit der Boden (oder die Mauerkrone) reicht
function shove(w, t, dx, dz, s) { if (t.lk && t.path) return; /* wer auf der Leiter oder Treppe ist, haelt sich fest */ const l = hyp(dx, dz) || 1; let x = t.x, z = t.z; for (let k = 0.2; k <= s + 1e-6; k += 0.2) { const X = t.x + dx / l * k, Z = t.z + dz / l * k; if (!w.inside(X, Z, 1)) break; const i = w.idx(X, Z), j = w.idx(x, z); if (i !== j && (t.up ? !w.nav.deckStep(j, i) : w.nav.solid[i])) break; if (t.up && w.nav.deck[i] <= NO_DECK) break; x = X; z = Z; } t.x = x; t.z = z; if (t.up) stufe(t, w.nav.deck[w.idx(x, z)]); else t.y = w.hAt(x, z); }
// Geschoss mit besonderen Zuegen hat getroffen: durchschlagen, zurueckwerfen
export function struck(w, s, t) { const { th, pu } = s.zg, a = w.unit(s.src), dx = a ? t.x - a.x : 0, dz = a ? t.z - a.z : 0, l = hyp(dx, dz) || 1; if (pu && !UNITS[t.u]?.mount && !UNITS[t.u]?.engine) shove(w, t, dx, dz, pu); if (th) for (const q of w.near(t.x + dx / l * 0.9, t.z + dz / l * 0.9, 0.85)) if (q !== t && q.mil && w.foe(s.pl, q.pl) && !q.under && Math.abs(q.y - t.y) < 1.2) { hurt(w, q, s.dmg * th, s.pl, s.src); break; } }
export const missile = t => { const z = zug(t); return (z.arrow || 1) * (z.pavise && t.cd > 8 && !t.path ? z.pavise : 1); }; // Faktor auf Treffer durch Geschosse
