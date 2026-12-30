// Leben im Glied: Die Rechnung führt jeden Mann auf den Punkt genau, alle gleich schnell und mit gleichem Blick. Gezeigt gehen hier Menschen: jeder mit eigenem Platz, der beim Gehen atmet, mit dem Blick auf dem eigenen Weg und ohne Rucken, wenn die Rechnung ihn für einen Takt anhält.
// Rein: ohne three.js und ohne DOM. Vor laufe() rufen (js/stage.js). B = { mem, figs } der Bühne, für die Schrittphase der Nachbarn, freiwillig. Die Rechnung weiß davon nichts. Was hier entsteht, steht im Gedächtnis m der Bühne:
//   ex, ez  so weit neben seinem gerechneten Ort geht er, Kacheln      blick  wohin sich der Körper dreht      ruhig  weichere Feder, solange die Rechnung stockt, sonst null
//   schritt  Schrittlänge gegen die gewöhnliche, damit Nachbarn im Glied nicht im Gleichtakt gehen (figures.js, o.schritt)
// Wer kämpft, zielt, getroffen wird, klettert oder am Gerät steht, steht genau dort, wo ihn die Rechnung hat.
import { UNITS } from '../data/units.js';
import { MARSCH } from '../data/marsch.js';
import { hash2 } from '../core/rng.js';
import { winkel } from './figures/uebergang.js';
import { verband } from '../sim/verband.js';
import { reachOf } from '../sim/army.js';

const { sin, cos, min, max, abs, sqrt, exp, atan2, PI } = Math, hypot = (a, b) => sqrt(a * a + b * b);
export const LEBEN = {
  an: 1,                        // 0 = jeder steht genau auf dem gerechneten Platz und blickt genau in die gerechnete Richtung
  tiefe: 0.080, breite: 0.058,  // so weit atmet der Platz beim Gehen vor und zurück, zur Seite, Kacheln
  hinten: 0.75, dreht: 0.15,    // im hinteren Glied steht es sich lockerer: um so viel weiter wird der eigene Platz, und so weit dreht sich jeder aus der Reihe, Bogenmaß
  wendet: 0.34,                 // wer ohne Feind in der Nähe steht, blickt, wohin er mag: bis zu so weit neben der Richtung des Fähnleins, Bogenmaß. Er dreht sich auf der Stelle, sein Platz bleibt
  stand: 0.045, blick: 0.055,   // fester eigener Platz im Glied, Kacheln, und eigener Blick, Bogenmaß
  locker: 0.18,                 // „Rührt euch“: Steht das Fähnlein ohne Feind, werden aus den geraden Reihen nach und nach krumme, bis zu so weit neben dem Punkt, Kacheln. Nachbarn rücken gemeinsam, sonst stünde mancher im anderen. Naht ein Feind, steht jeder wieder genau. Ring und Auswahl folgen dem Bild
  geht: 0.55, steht: 0.35,      // Kacheln je Sekunde: ab hier folgt der Körper seinem Weg, darunter dem gerechneten Blick
  weich: 8.2, stocken: 1.2,     // Federhärte, solange die Rechnung stockt (Nachlauf 2/weich Sekunden), und so lange wirkt ein Stocken nach, s
  nah: 2.2,                     // Kacheln: So nah am Gegner steht er genau
  schritt: 0.9,                 // Kacheln: Liegt sein Platz näher, rückt er mit einem Schritt zur Seite oder zurück nach, statt sich umzudrehen
  feind: 10,                    // Kacheln: So nah am Feind bleibt der Blick des Fähnleins, wohin er befohlen ist
  wendig: 1.4,                  // im Gehen dreht er um so viel schneller (MASSE in figures/uebergang.js), statt seitwärts zu rutschen
  takt: 0.12, kuerzer: 0.06,    // Anteil eines Doppelschritts: So nah beieinander gelten zwei als im Gleichschritt, und um so viel ändert einer dann seine Schrittlänge
  rollt: 0.9, auslauf: 0.35,    // Anteil des Tempos, mit dem er über einen Takt Stillstand hinweggeht, und Dauer, in der er den Vorsprung wieder abgibt, s
  frei: 0.7, dicht: 0.36,       // Kacheln: Ist der Nächste weiter weg als frei, atmet der Platz ganz, bei dicht gar nicht mehr
  schicht: { w: 1.3, wy: 1.25, dreh: 1.4, kehr: 0, blick: 0.9 }, // Wen die Bewegungsschicht führt (js/sim/lauf.js), der fährt, bremst und dreht schon in der Rechnung wie ein Körper. Zweimal gedämpft wirkte er träge: so viel härter ist seine Feder (w, wy, dreh), das Losgehen wartet nicht noch einmal auf die Drehung (kehr), und so viel kürzer glättet er Tempo und Blick. Gemessen am Zweig nacht/schicht: 1,7 schlingert um ein Sechstel mehr, bei 1,0 hängt das Bild eine Zwanzigstelsekunde mehr hinterher
  kehrt: 0.3, herum: 4,         // Bogenmaß je Takt: So schnell dreht die Rechnung nur, wer kehrtmacht oder in neue Richtung abbiegt, und so viele Takte danach gilt er noch als einer, der sich umdreht
  los: 0.6,                     // Kacheln je Sekunde: So schnell rutscht niemand im Stand, dann zeigt er den Schritt sofort
};
const GEHT = new Set(['walk', 'run']), RUHIG = new Set(['walk', 'run', 'idle', 'guard']), QUER = new Set(['rueck', 'seitL', 'seitR']);
const glatt = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// Eigenart eines Mannes, fest aus seiner Nummer: Platz, Blick, Rhythmus und wie schnell er einem neuen Blick folgt
const art = id => { const h = k => hash2(id, k, 211); const r = 0.6 + 0.4 * h(1), w = 2 * PI * h(2), f = new Float32Array(10); for (let k = 0; k < 5; k++) { f[k * 2] = 2 * PI * h(5 + k); f[k * 2 + 1] = 2 * PI / (k & 1 ? 6.5 + 4 * h(10 + k) : 3.4 + 2 * h(10 + k)); } /* keiner steht genau auf dem Punkt, sonst liest sich das Glied von weitem als Lineal */ return { x: r * cos(w), z: r * sin(w), b: 2 * h(3) - 1, t: 0.03 + 0.08 * h(4), h: 0.55 + 0.45 * h(16), r: 0.14 + 0.36 * h(17), w: 0.72 + 0.63 * h(18), f }; };
const welle = (a, k, s) => sin(a.f[k * 2] + a.f[k * 2 + 1] * s);

function kaempft(w, u) {
  if (!RUHIG.has(u.anim) || u.bt > w.t || w.t - (u.ht ?? -99) < 8) return true;
  const q = u.tg ? w.unit(u.tg) : null; return !!q && q.hp > 0 && hypot(q.x - u.x, q.z - u.z) < LEBEN.nah;
}
// Geht ein Nachbar gerade im selben Schritt? Dann macht der mit der größeren Nummer etwas kürzere oder längere Schritte, bis es nicht mehr so ist. Einmal angefangen, bleibt er dabei, sonst hinge er zwischen zweien fest
function ungleich(w, u, B, alt) {
  const F = B.figs, a = F?.phase?.(u.id); if (a === undefined) return 1; const k = LEBEN.kuerzer; let eng = LEBEN.takt, f = 1;
  const g = w.gs, W = w.gw, x0 = max(0, (u.x - 1.3) / g | 0), x1 = min(W - 1, (u.x + 1.3) / g | 0), z0 = max(0, (u.z - 1.3) / g | 0), z1 = min(W - 1, (u.z + 1.3) / g | 0), r2 = 1.69;
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const bk = w.grid[j * W + i];
    for (let t = 0; t < bk.length; t++) {
      const q = bk[t]; if (q.hp <= 0 || q.vb !== u.vb || q.id >= u.id || !GEHT.has(q.anim)) continue;
      const dx = q.x - u.x, dz = q.z - u.z; if (dx * dx + dz * dz > r2) continue;
      const b = F.phase(q.id); if (b === undefined) continue; const d = a - b - Math.round(a - b); if (abs(d) >= eng) continue;
      // Verglichen wird, wie weit beide wirklich treten: Große gehen ohnehin weiter als Kleine. Ein fester Zuschlag hob diesen Unterschied manchmal gerade auf, dann hielt er die zwei erst recht im Gleichschritt
      eng = abs(d); const n = B.mem?.get(q.id), s = (n?.schritt || 1) * (n?.stride?.scale || 1), gg = B.mem?.get(u.id)?.stride?.scale || 1, weit = fv => abs(fv * gg - s); f = weit(alt) > 0.8 * k ? alt : (d < 0 ? weit(1 + k) > 0.8 * k : weit(1 - k) <= 0.8 * k) ? 1 + k : 1 - k;
    }
  }
  return f;
}
// Geht ein anderer dicht neben ihm, bleibt für das eigene Atmen kein Platz: Sonst schöbe es zwei Körper ineinander, die in der Rechnung Abstand halten (js/sim/lauf.js). 1 = frei, 0 = Schulter an Schulter
function beengt(w, u, L, dt, neu) {
  if (!MARSCH.LAUF.an || !u.lf || u.lf.T !== w.t && u.lf.T !== w.t - 1) return 1;
  if (L.engT !== w.t) {
    L.engT = w.t; let e = LEBEN.frei, R = LEBEN.frei, r2 = R * R;
    const g = w.gs, W = w.gw, x0 = max(0, (u.x - R) / g | 0), x1 = min(W - 1, (u.x + R) / g | 0), z0 = max(0, (u.z - R) / g | 0), z1 = min(W - 1, (u.z + R) / g | 0);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const bk = w.grid[j * W + i];
      for (let t = 0; t < bk.length; t++) {
        const q = bk[t]; if (q === u || !q.mil || q.hp <= 0 || !!q.up !== !!u.up) continue;
        const dx = q.x - u.x, dz = q.z - u.z, d2 = dx * dx + dz * dz; if (d2 <= r2) e = min(e, sqrt(d2));
      }
    }
    L.engS = max(0, min(1, (e - LEBEN.dicht) / (LEBEN.frei - LEBEN.dicht)));
  }
  L.eng = neu || L.eng === undefined ? L.engS : L.eng + (L.engS - L.eng) * (1 - exp(-dt / 0.2)); return L.eng;
}
// Getroffen: Die Rechnung lässt nur zucken, wer gerade nichts anderes tut. Wer zusticht, zielt, weicht oder den Spieß hält, nahm auch den schwersten Schlag ohne Regung hin. Hier fährt der Stoß in den Körper, gleich welche Bewegung er zeigt:
// Der Rumpf gibt in Schlagrichtung nach und federt zurück, je schwerer der Treffer, desto weiter (figures.js, stoss()). Zuckt oder pariert er ohnehin, kommt nur wenig dazu
export const STOSS = { ab: 0.012, voll: 0.10, klein: 0.28, gezuckt: 0.35 }; // Anteil der Lebenskraft: darunter merkt man nichts, ab voll trifft es ihn ganz; Stärke des kleinsten Stoßes; Anteil, wenn er schon zuckt
const ZUCKT = new Set(['flinch', 'parry']);
export function wucht(anteil) { return anteil < STOSS.ab ? 0 : STOSS.klein + (1 - STOSS.klein) * min(1, (anteil - STOSS.ab) / (STOSS.voll - STOSS.ab)) ** 0.7; }
// Wer war es? Die Rechnung merkt sich den letzten Gegner (u.hb), auch wenn danach Feuer, Pech oder eine Falle trifft. Nur wer ihn von dort erreicht, wo er steht, kommt in Frage: Handwaffe mit etwas Spiel für den Rückstoß, Schützen mit Zugabe für die Höhe
function schlaeger(w, u) { const q = u.hb ? w.unit(u.hb) : null, d = q && UNITS[q.u]; if (!q) return null; const weit = max(d ? reachOf(d) + 1.2 : 2.2, d?.rng ? d.rng * 1.4 + 2 : 0); return hypot(u.x - q.x, u.z - q.z) <= weit ? q : null; }
function getroffen(w, u, m, F, T) {
  const hp = m.hp ?? u.hp, da = m.T !== -99 && abs(T - m.hT) < 8; m.hp = u.hp; m.hT = T; if (!da || !(u.hp < hp) || u.hp <= 0 || w.t - (u.ht ?? -99) > 2) return; /* da: Was er außerhalb des Bildes verlor, stößt ihn nicht nachträglich (stage.js setzt m.T auf -99) */ let k = wucht((hp - u.hp) / u.mhp); if (!k) return; if (ZUCKT.has(u.anim) || ZUCKT.has(m.an)) k *= STOSS.gezuckt;
  const q = schlaeger(w, u), x = q ? u.x - q.x : -sin(u.yaw), z = q ? u.z - q.z : -cos(u.yaw), l = hypot(x, z) || 1, s = sin(m.yaw), c = cos(m.yaw); F.stoss(u.id, k * (x * c - z * s) / l, k * (x * s + z * c) / l);
}
// Ausfall: Im Gedränge schlägt mancher über den Vordermann hinweg oder nach einem, der eben zurückwich. Aus der Hut reicht die Klinge knapp eine Kachel, er hieb also in die Luft und der andere fiel trotzdem.
// Steht der Gegner im Bild weiter weg, tritt er mit dem vorderen Fuß in den Hieb hinein (slashStep, figures/clips.js). Die Bühne wählt sonst eine andere Fassung, darum legt er sie hier fest (stage.js, m.zt)
export const AUSFALL = { ab: 1.12, bis: 1.8, frei: 0.36 }; // Kacheln zwischen den gezeigten Körpern, und so breit muss sein Weg dorthin frei sein
export function ausfall(w, u, m, B) {
  if (u.u !== 'swordsman' || u.anim !== 'slash' || u.sc || u.up || u.bt <= w.t || m.zt === u.at) return; const q = w.unit(u.bi), n = q && B?.mem?.get(q.id); if (!n || q.hp <= 0 || q.up || abs(q.y - u.y) > 0.4) return;
  const dx = n.x - m.x, dz = n.z - m.z, l = hypot(dx, dz); if (l <= AUSFALL.ab || l >= AUSFALL.bis) return;
  const g0 = w.gs, W = w.gw, x0 = max(0, (u.x - 1) / g0 | 0), x1 = min(W - 1, (u.x + 1) / g0 | 0), z0 = max(0, (u.z - 1) / g0 | 0), z1 = min(W - 1, (u.z + 1) / g0 | 0);
  for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
    const bk = w.grid[j * W + i];
    for (let t = 0; t < bk.length; t++) {
      const f = bk[t]; if (f === u || f === q || f.hp <= 0 || !!f.up !== !!u.up) continue;
      const fx = f.x - u.x, fz = f.z - u.z; if (fx * fx + fz * fz > 1) continue;
      const g = B.mem.get(f.id) || f, x = g.x - m.x, z = g.z - m.z, v = (x * dx + z * dz) / l; if (v > 0.1 && v < 0.95 && abs(x * dz - z * dx) / l < AUSFALL.frei) return;
    }
  } // der Vordermann steht im Weg: Er tritt ihm nicht in den Rücken
  m.zt = m.stepCut = u.at; m.zuck = m.hieb = 'slash';
}
export function lebe(w, u, m, T, B) {
  ausfall(w, u, m, B); const d = UNITS[u.u]; if (B?.figs?.stoss && d && !d.beast && !d.engine) getroffen(w, u, m, B.figs, T); if (!LEBEN.an || !d || d.mount || d.beast || d.engine) return;
  const L = m.leben ||= { a: art(u.id), k: 0, s: 0, w: 0, vx: 0, vz: 0, geht: false, h: 0, lo: 0, lp: 0, folgt: false, q: '', qz: -9, takt: -9, v: 0, lang: 0, zog: false, rau: 0, weich: 0, halt: -99, dreht: -99, uy: 0, ging: false, roll: 0, rx: 0, rz: 0, ux: 0, uz: 0, cx: 0, cz: 0, M: { w: 0, wy: 0, dreh: 0, kehr: 0 } }, a = L.a, dt = (T - m.T) / 10, neu = !(dt >= 0 && dt < 0.8);
  const frei = !u.up && !u.lk && !u.cl && !u.crew && !u.under && !u.inside && !m.turm && !m.fest && !m.li, scharf = !frei || kaempft(w, u), schicht = !!u.lf && u.lf.T === w.t && !scharf, S = LEBEN.schicht, geht = GEHT.has(u.anim);
  const vx = (u.x - u.ox) * 10, vz = (u.z - u.oz) * 10, v = hypot(vx, vz);
  // Stockt die Rechnung mitten im Gehen, oder schiebt sie ihn im Stand? Ein sauberes Anfahren und Anhalten zählt nicht
  if (L.takt !== w.t) { const her = w.t - L.takt; /* im schnellen Spiel liegen mehrere Takte zwischen zwei Bildern */ if (her > 0 && her < 5 && abs(winkel(u.yaw - L.uy)) > LEBEN.kehrt * her) L.dreht = w.t; L.uy = u.yaw; L.takt = w.t; const zieht = geht || !!u.path || u.o?.k === 'move' || u.o?.k === 'amove', sprung = abs(v - L.v) > 0.45 * max(v, L.v, 0.5);
    if (zieht && L.lang > 3 && L.v > 0.7 && v < 0.5 * L.v) { const erst = !L.rau; L.rau = min(1, L.rau + 0.5); if (!scharf && erst /* stockt es dauernd, hilft nur die weichere Feder */) { L.roll = 1; L.rx = (L.ux - vx) * LEBEN.rollt; L.rz = (L.uz - vz) * LEBEN.rollt; } else L.roll = 0; } else { L.roll = 0; if (zieht && L.rau > 0 && sprung || !zieht && !L.zog && v > 0.3) L.rau = min(1, L.rau + 0.5); }
    L.lang = zieht && (v > 0.5 || L.lang > 3) ? L.lang + 1 : 0; if (geht) L.halt = -99; else if (L.ging && u.vb) L.halt = T; L.ging = geht; L.zog = zieht; L.v = v; L.ux = vx; L.uz = vz; }
  if (schicht) L.rau = L.roll = 0; // hier stockt nichts: Was die Rechnung zeigt, ist gewollt
  const traeg = schicht ? a.t * S.blick : a.t; if (neu) { L.vx = vx; L.vz = vz; L.rau = 0; } else if (dt > 0) { const k = 1 - exp(-dt / traeg); L.vx += (vx - L.vx) * k; L.vz += (vz - L.vz) * k; L.rau = max(0, L.rau - dt / LEBEN.stocken); }
  const s = hypot(L.vx, L.vz); L.geht = s > (L.geht ? LEBEN.steht : LEBEN.geht);
  if (B && u.vb && L.geht && (w.t + u.id) % 5 === 0 && L.pt !== w.t) { L.pt = w.t; m.schritt = ungleich(w, u, B, m.schritt || 1); } else if (!L.geht || !u.vb) m.schritt = 1;
  // Platz: beim Losgehen wächst das Atmen langsam, beim Anhalten ist es weg, bevor er steht
  const zk = scharf ? 0 : glatt((s - 0.25) / 0.7), zs = scharf || !u.vb ? 0 : geht || neu ? 1 : L.s; /* nach dem Kampf erst wieder beim nächsten Marsch: Ein Schütze rückt nicht zwischen zwei Schüssen */
  const zw = u.vb && m.lage === 1 && !geht ? 1 : 0; const zl = u.vb && !scharf && !geht && u.anim === 'idle' ? 1 : 0, zp = zl && !(verband(w, u.vb)?.fd < LEBEN.feind * 1.6) ? 1 : 0; /* so langsam, dass kein Fuß sichtbar rutscht */ if (neu) { L.k = zk; L.s = zs; L.w = zw; L.lo = zl; L.lp = zp; } else if (dt > 0) { L.lp += (zp - L.lp) * (1 - exp(-dt / (scharf ? 0.08 : zp ? 3.5 : 0.7))); L.lo += (zl - L.lo) * (1 - exp(-dt / (zl ? 1.2 : 0.25))); L.w += (zw - L.w) * (1 - exp(-dt / 0.6)); L.k += (zk - L.k) * (1 - exp(-dt / (scharf ? 0.08 : zk > L.k ? 0.7 : 0.15))); L.s += (zs - L.s) * (1 - exp(-dt / (scharf ? 0.08 : 0.5))); }
  const t = T / 10, sy = sin(u.yaw), cy = cos(u.yaw), st = L.s * LEBEN.stand * (1 + LEBEN.hinten * L.w), vor = L.k * LEBEN.tiefe * (0.6 * welle(a, 0, t) + 0.4 * welle(a, 1, t)) + st * a.z, seit = L.k * LEBEN.breite * (0.6 * welle(a, 2, t) + 0.4 * welle(a, 3, t)) + st * a.x;
  let lv = 0, ls = 0; if (L.lp > 0.01) { const We = max(1, verband(w, u.vb)?.We || 1), r = (u.vs || 0) / We | 0, c = (u.vs || 0) - r * We, p = u.vb * 2.4, A = LEBEN.locker * L.lp; lv = A * (0.62 * sin(c * 0.75 + r * 0.8 + p) + 0.38 * sin(c * 1.7 - r * 0.6 + p * 2)); ls = 0.7 * A * sin(c * 0.6 + r * 1.5 + p * 3); }
  let ex = (vor + lv) * sy + (seit + ls) * cy, ez = (vor + lv) * cy - (seit + ls) * sy; if ((ex || ez) && w.nav.solid[w.idx(u.x + ex * 3, u.z + ez * 3)] && !w.nav.solid[w.idx(u.x, u.z)]) ex = ez = 0; // an der Wand entlang ohne Schlenker hinein
  // Er rollt weiter: Hält ihn die Rechnung für einen Takt an, geht der Körper in seinem Schwung weiter und lässt den Vorsprung danach auslaufen. Er liegt ohnehin ein bis zwei Takte hinter ihr, mehr als eine Handbreit kommt er ihr dabei nicht zuvor
  if (neu || scharf) L.cx = L.cz = L.roll = 0; else if (dt > 0) { if (L.roll) { L.cx += L.rx * dt; L.cz += L.rz * dt; } else if (L.cx || L.cz) { const k = exp(-dt / LEBEN.auslauf); L.cx *= k; L.cz *= k; if (abs(L.cx) + abs(L.cz) < 0.002) L.cx = L.cz = 0; } if ((L.cx || L.cz) && w.nav.solid[w.idx(u.x + L.cx, u.z + L.cz)] && !w.nav.solid[w.idx(u.x, u.z)]) L.cx = L.cz = L.roll = 0; }
  const eng = beengt(w, u, L, dt, neu); m.ex = (ex + L.cx) * eng; m.ez = (ez + L.cz) * eng;
  if (scharf) { m.ruhig = null; L.h = m.yaw; L.q = ''; return; }
  // Blick: Im Gehen schaut er, wohin er geht. Kleine Abweichungen des Wegs glättet er lange, einer Biegung folgt er gleich, jeder etwas anders schnell.
  // Rückt er im Glied nur ein Stück nach, bleibt der Blick, und er tritt zur Seite oder zurück. Was ein Schritt zur Seite ist, sagt der gezeigte Körper, nicht der gerechnete Blick. Vor dem Feind gilt weiter haltung() (verband.js)
  const V = u.vb && geht ? verband(w, u.vb) : null, ruhe = !!V && V.ph !== 'flieht' && !(V.fd < LEBEN.feind), kurz = ruhe && V.ph === 'steht' && !u.o && !u.path && u.hx !== undefined && hypot(u.hx - u.x, u.hz - u.z) < LEBEN.schritt; // Kehrt: Wer sich gerade umdreht, geht für einen Augenblick quer oder rückwärts zu seinem Blick. Das ist kein Weichen und kein Seitschritt, er behält den Gang: Sonst senkte er mitten in der Drehung für 0,4 s den Spieß quer durch die Nachbarn und nahm ihn gleich wieder auf
  if (V && V.ph === 'marsch' && QUER.has(m.will) && T - L.dreht < LEBEN.herum) m.will = u.anim;
  let quer = QUER.has(m.will);
  if (ruhe && (kurz || quer) && s > 0.2) { const sm = sin(m.yaw), cm = cos(m.yaw), l = L.vx * sm + L.vz * cm, q = L.vx * cm - L.vz * sm, wq = L.q[0] === 's' ? 0.8 : 1.2; const art = l > (L.q ? 0.8 : 0.62) * s ? '' : abs(q) > wq * abs(l) ? q > 0 ? 'seitL' : 'seitR' : l < 0 ? 'rueck' : ''; if (art !== L.q && T - L.qz > 3) { L.q = art; L.qz = T; } if (L.q) m.will = L.q; else if (quer) m.will = u.anim; quer = !!L.q; } else if (dt > 0) L.q = '';
  const folgt = L.geht && !quer && (L.lang > 1 || hypot(m.vx, m.vz) > LEBEN.los && L.folgt); if (neu || !(folgt || kurz)) L.h = m.yaw; else if (folgt && dt > 0) { const e = winkel(atan2(L.vx, L.vz) - L.h); L.h += e * (1 - exp(-dt / (abs(e) < 0.22 ? schicht ? 0.35 * S.blick : 0.35 : traeg))); } L.folgt = folgt;
  if (m.blick === undefined) { const eigen = LEBEN.blick * (L.s * a.b * 0.6 + L.k * 0.5 * welle(a, 4, t)) + max(LEBEN.dreht * L.w, LEBEN.wendet * L.lo) * a.b; if (folgt || kurz && quer) m.blick = L.h + eigen; else if (eigen) m.blick = u.yaw + eigen; }
  // Gehen oder laufen zeigt er nach dem Tempo, das man sieht: Die Rechnung wechselt an ihrer Schwelle manchmal in jedem Takt
  { const g = hypot(m.vx, m.vz); if (m.will === 'run' && m.an === 'walk' && g < 1.7 && T - u.at < 6 || m.will === 'walk' && m.an === 'run' && g > 1.9 && T - u.at < 6) m.will = m.an; }
  if (geht && (m.an === 'idle' || m.an === 'guard') && T - m.seit < 4 && T - u.at > 1.1 && hypot(m.vx, m.vz) > LEBEN.los) m.seit = T - 4; // zeige() hält eine Haltung 0,4 s. Wer schon wieder unterwegs ist, rutschte so lange im Stand
  if (neu) L.weich = 0; else if (dt > 0) L.weich += (glatt(L.rau * 1.5) - L.weich) * (1 - exp(-dt / 0.3)); if (L.weich < 0.01) L.weich = 0;
  const aus = T - L.halt >= 0 && T - L.halt < 10 ? a.h : 1; // beim Anhalten im Glied tut der eine seinen letzten Schritt etwas später als der andere
  if (aus < 1 && GEHT.has(m.an) && RUHIG.has(m.will) && hypot(m.vx, m.vz) > a.r) m.will = m.an;
  if (L.weich > 0 || folgt || aus < 1 || a.w !== 1) { const M = m.ruhig = L.M, k = m.M.w > LEBEN.weich ? L.weich : 0; M.w = (m.M.w + (LEBEN.weich - m.M.w) * k) * aus; M.wy = m.M.wy * (folgt ? LEBEN.wendig : 1) * a.w; M.dreh = m.M.dreh * (folgt ? LEBEN.wendig : 1) * a.w; M.kehr = m.M.kehr; } else m.ruhig = null;
  if (schicht) { const erst = !m.ruhig, M = m.ruhig ||= Object.assign(L.M, m.M); M.w *= S.w; M.wy *= S.wy * (erst ? a.w : 1); M.dreh *= S.dreh * (erst ? a.w : 1); M.kehr *= S.kehr; }
}
