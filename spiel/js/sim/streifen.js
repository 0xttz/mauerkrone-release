// Streifen: Was Kämpfer tun, wenn gerade niemand etwas von ihnen will. Wölfe ziehen im Rudel umher, Vogelfreie leben in ihrem Lager, der Burgherr geht durch seine Burg.
// army.js, guard(), ruft streife(), sobald kein Ziel in Sicht ist. true = für diesen Takt erledigt. Der Heimplatz bleibt dabei u.hx/u.hz.
// Gespeichert wird nur, was es an jeder Figur schon gibt: u.wt nächste Entscheidung (-1 = eben angekommen), u.wi Vorhaben, u.flee bis wann ein Wolf trabt.
import { LAGER, RUDEL, UMGANG } from '../data/streifen.js';
import { OHNE_GEFOLGE, TUN } from '../data/musse.js';
import { darfMitgehen } from './musse.js';
import { UNITS } from '../data/units.js';
import { rotPt } from './world.js';
import { hyp } from './unit.js';
import { pathTo, step, slide, setAnim, nodeOf } from './move.js';
import { zwischen, himmel } from './tageslauf.js';
import { feuerKacheln, tafelKacheln } from './gasse.js';
import { friede } from './schonzeit.js';

const { sin, cos, PI } = Math, schau = (u, x, z) => { u.yaw = Math.atan2(x - u.x, z - u.z); };
export function streife(w, u, d) { if (d.beast) return u.u === 'wolf' && rudel(w, u); return u.pl === -2 ? lager(w, u) : u.u === 'lord' && umgang(w, u); }
const tut = (w, u, an, n) => { setAnim(w, u, an); u.wt = w.t + n; return true; }, eins = (w, L) => { const [an, lo, hi] = w.rng.weighted(L, e => e[3]); return [an, lo + w.rng.int(hi - lo)]; };
// Losgehen zu einem Punkt oder Knoten. false = da kommt man nicht hin oder ist schon da
function hin(w, u, x, z, max = 4) { if (!w.inside(x, z, 3)) return false; const n = w.nav.nearest(x, z, u.pl, nodeOf(w, u), max); return n >= 0 && n !== nodeOf(w, u) && pathTo(w, u, n) === true && !!u.path?.length; }
// Führt sein Weg durch das offene Feuer vor der Tür (Orden, Danzig) oder durch die Gäste an der Festtafel? Dann noch einmal so, wie Dorfleute gehen, denn die machen einen Bogen darum. Das gilt nur im Frieden: Hat er einen Befehl oder ein Ziel, ist ein Feind nah oder liegt er mit einem Burgherrn im Krieg, geht er seinen geraden Weg. Um die Gäste geht er immer herum, solange ihn niemand bedroht
const frieden = (w, u) => !u.o && !u.tg && (friede(w) || !w.pl.some(q => q.alive && w.foe(q.id, u.pl))) && !gefahr(w, u, u.x, u.z);
function umsFeuer(w, u) {
  if (!u.path || u.up) return; const F = tafelKacheln(w, w.pl[u.pl]); if (frieden(w, u)) for (const i of feuerKacheln(w, w.pl[u.pl])) F.add(i); else if (F.size && (u.o || u.tg || gefahr(w, u, u.x, u.z))) return; if (!F.size) return; let x = u.x, z = u.z; for (const n of u.path.slice(u.pi)) { if (n >= w.nav.S) return; const X = n % w.N + 0.5, Z = ((n / w.N) | 0) + 0.5, l = Math.ceil(hyp(X - x, Z - z) / 0.2) || 1; for (let i = 1; i <= l; i++) if (F.has(w.idx(x + (X - x) * i / l, z + (Z - z) * i / l))) { pathTo(w, u, u.goal, { civ: 1 }); return; } x = X; z = Z; }
}
// Unterwegs. true = noch auf dem Weg oder eben angekommen
function geht(w, u, v, an) { if (!u.path) return false; if (step(w, u, v, an) !== 'moving') { u.path = null; u.wt = -1; } return true; }

// ---------- Wölfe ----------
// Tagsüber liegt das Rudel an seinem Platz, nachts zieht es weit umher. Wer nachts aufwacht, legt sich nicht gleich wieder hin (satt), sonst verschläft der Führer die Nacht und alle mit ihm. Einer führt, die anderen bleiben bei ihm. Um Häuser machen sie einen Bogen, es sei denn, sie sind ihretwegen gekommen (u.til)
function rudel(w, u) {
  const R = RUDEL, trab = u.flee > w.t; if (geht(w, u, trab ? 2.2 : 0.95, trab ? 'run' : 'walk')) return true; if (u.wt === -1) return tut(w, u, w.rng.chance(0.45) ? 'eat' : 'idle', 8 + w.rng.int(30)); if (w.t < u.wt) return true; // wer ankommt, schnuppert erst einmal
  const jagt = u.til > w.t, nacht = zwischen(w, 20, 5.2), weit = jagt ? R.hof : nacht ? R.nacht : R.tag, r = w.rng.next(), satt = nacht && !jagt && u.wi === 1, schlaeft = n => { u.wi = 1; return tut(w, u, 'sleep', n); }, los = (x, z, m, eile) => hin(w, u, x, z, m) && ((u.flee = eile ? w.t + 45 : 0), true); u.wi = 0; // 1: eben hat er geschlafen
  if (hyp(u.x - u.hx, u.z - u.hz) > weit + 5 && los(u.hx + w.rng.range(-2, 2), u.hz + w.rng.range(-2, 2), 8, 1)) return true;
  let v = u; for (const q of w.near(u.hx, u.hz, weit + 14)) if (q.u === 'wolf' && q.hx === u.hx && q.hz === u.hz && q.id < v.id) v = q; // der Älteste führt
  if (v !== u) { const e = hyp(v.x - u.x, v.z - u.z); if (e > (v.path ? 2.4 : 4.2) && los(v.x + w.rng.range(-1.8, 1.8), v.z + w.rng.range(-1.8, 1.8), 4, e > 6 || v.flee > w.t)) return true; if (v.anim === 'sleep' && r < 0.7 && !satt) return schlaeft(120 + w.rng.int(260)); }
  const ruhe = jagt ? 0.12 : nacht ? 0.2 : 0.6; if (r < ruhe * 0.65 && !satt) return schlaeft(jagt ? 30 : 140 + w.rng.int(320)); if (r < ruhe) return tut(w, u, 'idle', 30 + w.rng.int(70));
  if (nacht && v === u && r > 0.94) { w.sfx('wolf', u.x, u.z, 0.5); return tut(w, u, 'talk', 32); }
  for (let k = 0; k < 4; k++) { const a = w.rng.next() * 2 * PI, q = (0.35 + 0.65 * w.rng.next()) * weit, x = u.hx + sin(a) * q, z = u.hz + cos(a) * q; if (!jagt && w.blds.some(b => b.pl >= 0 && !b.att && hyp(b.cx - x, b.cz - z) < R.abstand)) continue; if (los(x, z, 4, w.rng.chance(jagt ? 0.5 : 0.2))) return true; }
  return tut(w, u, w.rng.chance(0.5) ? 'eat' : 'idle', 40 + w.rng.int(60));
}

// ---------- Vogelfreie im Lager ----------
// u.wi: 1 bis 5 Platz am Feuer, 6 geht die Runde, 7 holt Holz, 8 bringt es, 9 schläft unter dem Zelt (u.zi: [x, z, Blick])
const RUNDE = 6, HOLZ = 7, TRAGEN = 8, SCHLAF = 9;
function lager(w, u) {
  if (geht(w, u, u.wi === TRAGEN ? 1.15 : 1.35, u.wi === TRAGEN ? 'carry' : 'walk')) return true; if (u.wt !== -1 && w.t < u.wt) return true;
  let b = null; for (const q of w.blds) if (q.t === 'camp' && q.pl === -2 && hyp(q.cx - u.hx, q.cz - u.hz) < 9) { b = q; break; } if (!b) { u.wi = 0; if (u.wt === -1) u.wt = 0; return false; } const F = w.toWorld(b, ...LAGER.feuer);
  if (u.wt === -1) return ankunft(w, u, b, F); if (u.wi === HOLZ) { u.wi = TRAGEN; u.carry = 'log'; if (hin(w, u, F[0] + w.rng.range(-1.5, 1.5), F[1] + 3, 4)) return true; } u.carry = null; // gefällt ist er, jetzt heim damit
  const M = w.near(b.cx, b.cz, 14).filter(q => q !== u && q.pl === -2 && q.mil && !q.o && q.hp > 0), hat = n => M.some(q => q.wi === n), nacht = zwischen(w, 21, 5.4), runde = () => { const a = Math.atan2(u.x - b.cx, u.z - b.cz) + 0.8 + w.rng.next() * 0.4; return hin(w, u, b.cx + sin(a) * LAGER.runde, b.cz + cos(a) * LAGER.runde, 3); };
  if (u.wi === RUNDE && w.rng.chance(0.85) && runde()) return true; u.wi = 0; if (hyp(u.x - b.cx, u.z - b.cz) > LAGER.weit) return hin(w, u, b.cx, b.cz + 4, 6) || tut(w, u, 'idle', 40);
  if (!hat(RUNDE) && w.rng.chance(0.7) && runde()) { u.wi = RUNDE; return true; }
  if (nacht && w.rng.chance(0.65)) for (let i = 0; i < LAGER.schlaf.length; i++) { // vier haben ein Dach über dem Kopf, die übrigen bleiben am Feuer
    const [a, c, r] = LAGER.schlaf[(u.id + i) % LAGER.schlaf.length], [x, z] = w.toWorld(b, a, c); if (M.some(q => q.wi === SCHLAF && q.zi && hyp(q.zi[0] - x, q.zi[1] - z) < 0.3)) continue; u.wi = SCHLAF; u.zi = [x, z, r + b.rot * PI / 2]; if (hyp(u.x - x, u.z - z) < 1.5) { u.wt = -1; return true; } if (hin(w, u, x, z, 2)) return true; u.wi = 0; u.zi = null;
  }
  if (!nacht && !hat(HOLZ) && !hat(TRAGEN) && w.rng.chance(0.2)) { const t = baum(w, u, LAGER.holz); if (t && hin(w, u, t.x, t.z, 2)) { u.wi = HOLZ; return true; } }
  for (let k = 0; k < LAGER.sitz.length; k++) { const i = (u.id + k) % LAGER.sitz.length; if (hat(i + 1)) continue; const [x, z] = w.toWorld(b, ...LAGER.sitz[i]); u.wi = i + 1; if (hyp(u.x - x, u.z - z) < 0.9) { u.wt = -1; return true; } if (hin(w, u, x, z, 1)) return true; } u.wi = 0;
  const c = M.find(q => !q.path && hyp(q.x - u.x, q.z - u.z) < 4) || { x: F[0], z: F[1] }; schau(u, c.x, c.z); return tut(w, u, ...eins(w, LAGER.frei)); // kein Platz mehr: steht dabei und redet
}
function ankunft(w, u, b, F) {
  const s = LAGER.sitz[u.wi - 1]; if (s) { const [x, z] = w.toWorld(b, ...s); if (hyp(u.x - x, u.z - z) < 1.4 && !slide(w, u, x, z, 1.1)) return true; schau(u, F[0], F[1]); return tut(w, u, ...eins(w, LAGER.tun)); }
  if (u.wi === RUNDE) { u.yaw = Math.atan2(u.x - b.cx, u.z - b.cz); return tut(w, u, 'idle', 15 + w.rng.int(45)); } // an jeder Ecke ein Blick hinaus
  if (u.wi === HOLZ) { const t = baum(w, u, 2.2); if (t) { schau(u, t.x, t.z); return tut(w, u, 'chop', 80); } u.wi = 0; return tut(w, u, 'idle', 20); }
  if (u.wi === TRAGEN) { u.carry = null; u.wi = 0; return tut(w, u, 'saw', 70 + w.rng.int(70)); } if (u.wi === SCHLAF && u.zi) { const [x, z, r] = u.zi; if (hyp(u.x - x, u.z - z) < 2 && !slide(w, u, x, z, 0.9)) return true; u.yaw = r; return tut(w, u, 'sleep', 260 + w.rng.int(280)); } u.wi = 0; return tut(w, u, 'idle', 20);
}
function baum(w, u, r) { let best = null, bd = r; const N = w.N, X = u.x | 0, Z = u.z | 0, R = Math.ceil(r); for (let z = Math.max(2, Z - R); z <= Math.min(N - 3, Z + R); z++) for (let x = Math.max(2, X - R); x <= Math.min(N - 3, X + R); x++) { const j = w.treeAt[z * N + x], t = j < 0 ? null : w.trees[j], d = t ? hyp(t.x - u.x, t.z - u.z) : 99; if (d < bd && t.g > 0.6) { bd = d; best = t; } } return best; }

// ---------- Burgherr ----------
// Er geht herum, solange sein Posten am eigenen Burgtor liegt: durch den Hof, zu den Werkstätten, auf die Mauer, zum Fest. Schickt man ihn woandershin, bleibt er dort. Nachts und wenn Feinde nah sind, steht er an seinem Platz
// u.wi: 1 unterwegs oder am Ziel, 2 auf der Mauer, 0 auf seinem Posten. u.zi: [Blickpunkt x, z, Bewegung, Takte, soldatId?] für die Zeit am Ziel
function umgang(w, u) {
  const p = w.pl[u.pl], k = p && w.bld(p.keep); if (!k || w.flags.pr || w.flags.lauf || w.flags.heer || p.ai?.wache || himmel(w).ph < 0 && w.opt.tagebuch) return aus(w, u); const U = UMGANG, [tx, tz] = w.door(k); if (u.hu || hyp(u.hx - tx, u.hz - tz) > U.posten) return aus(w, u);
  const takt = (w.t + u.id) % 10 === 0, spaet = himmel(w).sturm || zwischen(w, 20.8, 5.6); if (takt && (spaet || gefahr(w, u, tx, tz))) aus(w, u); // dann lieber auf dem Posten: guard() bringt ihn hin
  if (!u.wi && takt && !gefahr(w, u, tx, tz)) umsFeuer(w, u); // auf dem Heimweg
  if (!u.wi && (spaet || !takt || gefahr(w, u, tx, tz))) return posten(w, u, k);
  if (u.wi === 1 && !u.up && !spaet && !gefahr(w, u, u.x, u.z)) vertraute(w, u, p);
  else if (u.wi === 2) gefolgeLos(w, u.pl);
  if (u.wi && geht(w, u, U.tempo, 'walk')) return true;
  if (u.wi && u.wt === -1) {
    const [x, z, an, n, sid] = u.zi || [tx, tz, 'idle', 60];
    if (u.wi === 2 && x === null) u.yaw = Math.atan2(u.x - k.cx, u.z - k.cz);
    else schau(u, x, z);
    if (sid) {
      const s = w.unit(sid);
      if (s && s.pl === u.pl && s.hp > 0 && !s.o && !s.tg && !s.up && !s.inside) { schau(u, s.x, s.z); schau(s, u.x, u.z); setAnim(w, s, 'salute'); s.wt = w.t + n; }
    }
    return tut(w, u, an, n);
  }
  if (u.wi && w.t < u.wt) {
    const sid = u.zi?.[4];
    if (sid) {
      const s = w.unit(sid);
      if (s && s.pl === u.pl && s.hp > 0 && !s.o && !s.tg && !s.up && !s.inside) {
        schau(s, u.x, u.z);
        if (w.t - s.at > 18 && s.anim === 'salute') setAnim(w, s, 'talk');
      }
    }
    return true;
  }
  const Z = ziel(w, u, p, k, tx, tz); if (!Z) { u.wi = 0; gefolgeLos(w, u.pl); return false; } umsFeuer(w, u); u.wi = Z.auf ? 2 : 1; u.zi = Z.zi; u.wt = -1; return true;
}
// Die Muße teilt freie Bürger ein. In alten Spielständen stand die
// Kennung noch am Weg selbst, jetzt steht sie am Halt danach.
const folgt = c => c.q?.[0]?.[6] === 'gefolge' || c.q?.[0]?.[0] === 'go' && c.q[1]?.[6] === 'gefolge';
function vertraute(w, l, p) {
  if ((w.t + l.id) % 8 !== 0) return;
  if (p.musse?.l & OHNE_GEFOLGE) return gefolgeLos(w, p.id);
  const gef = [];
  for (const c of w.units) if (folgt(c) && darfMitgehen(w, c, p.id)) gef.push(c);
  const dir = l.yaw + PI;
  gef.forEach((c, idx) => {
    const seite = idx === 0 ? 0.65 : -0.65, tx = l.x + sin(dir + seite) * 1.35, tz = l.z + cos(dir + seite) * 1.35;
    if (!w.inside(tx, tz, 2)) return;
    // Nach jedem Teilweg kurz warten, sonst sucht sich der Begleiter noch
    // vor der nächsten Wegmarke einen neuen Platz. Am Ziel ausreden lassen.
    const alt = c.q[0], a = Math.atan2(l.x - c.x, l.z - c.z);
    const halt = ['do', !l.path && (idx === 0 || l.anim === 'talk') ? 'talk' : 'idle', !l.path && alt?.[0] === 'do' ? alt[2] : TUN.gefolge.dauer[0], a, 0, 0, 'gefolge'];
    const von = nodeOf(w, c), ziel = hyp(c.x - tx, c.z - tz) > 0.75 ? w.nav.nearest(tx, tz, c.pl, von, 3) : von;
    c.path = null;
    c.q = [halt];
    if (ziel < 0 || ziel === von) return; // Auch der Ausweichplatz neben der Wand ist ein gültiger Halt.
    c.q.unshift(['go', tx, tz]);
    if (pathTo(w, c, ziel) === false) c.q = [];
  });
}
function gefolgeLos(w, pl) {
  for (const c of w.units) if (c.u === 'civ' && c.pl === pl && !c.pause && folgt(c)) { c.q = []; c.path = null; }
}
// Vor dem Tor steht er nicht wie sein eigenes Denkmal: Er sieht sich um, trinkt einen Becher und redet mit denen am Feuer. Steht ein Feind im Land, schaut er ihm entgegen
function posten(w, u, k) {
  if (u.path || u.o || hyp(u.x - u.hx, u.z - u.hz) > 1.1) return false; if (w.t < u.wt) return true; const q = feind(w, u, u.x, u.z); if (q) { schau(u, q.x, q.z); return tut(w, u, 'idle', 20); }
  const [an, n] = eins(w, UMGANG.warten), c = an === 'idle' ? null : w.near(u.x, u.z, 4.5).find(c => c.u === 'civ' && !c.path && !c.inside); if (c) schau(u, c.x, c.z); else u.yaw = Math.atan2(u.hx - k.cx, u.hz - k.cz) + w.rng.range(-0.9, 0.9); return tut(w, u, an, n);
}
const aus = (w, u) => { if (u.wi) { u.wi = 0; u.zi = null; u.path = null; u.wt = 0; if (w) gefolgeLos(w, u.pl); } return false; };
const feind = (w, u, x, z) => w.near(x, z, UMGANG.gefahr).find(q => q.mil && w.foe(q.pl, u.pl) && !q.under && !(q.pl < 0 && !q.o && hyp(q.x - x, q.z - z) > 14)), gefahr = (w, u, x, z) => !!feind(w, u, x, z); // Wölfe und Vogelfreie, die nichts vorhaben, erst aus der Nähe
// Wohin als Nächstes? Erst die Auswahl, dann der Weg: der erste, den er wirklich gehen kann
function ziel(w, u, p, k, tx, tz) {
  const U = UMGANG, L = [], drin = w.nav.inner(w.idx(tx, tz)), tafel = tafelKacheln(w, p), gut = (x, z) => w.inside(x, z, 3) && !tafel.has(w.idx(x, z)) && hyp(x - tx, z - tz) <= U.weit && (!drin || w.nav.inner(w.idx(x, z))) && hyp(x - u.x, z - u.z) > 1.6, dazu = (g, x, z, T, bx, bz, auf, sid) => { if (auf !== undefined || gut(x, z)) L.push({ g, x, z, T, bx, bz, auf, sid }); }, A = p.auflauf;
  if (A?.da) { const a = A.a + PI + 0.5; dazu(U.fest[0], A.x + sin(a) * 2.1, A.z + cos(a) * 2.1, U.fest[1], A.x, A.z); }
  for (const b of w.blds) { if (b.pl !== p.id || b === k || b.att || b.burn > 0) continue; const Z = w.t - b.born < 600 && b.w * b.d > 3 ? U.neubau : b.prog >= 1 ? U.ziele[b.t] : null; if (Z) { const [x, z] = w.door(b); dazu(Z[0], x, z, Z[1], b.cx, b.cz); } if (b.t === 'stairs' && b.prog >= 1 && hyp(b.cx - tx, b.cz - tz) < U.weit + 4) { const n = krone(w, b); if (n >= 0) dazu(U.mauer[0], 0, 0, U.mauer[1], null, null, n); } }
  let soldaten = 0;
  for (const q of w.near(tx, tz, U.weit)) {
    if (soldaten >= 3) break;
    if (q === u || q.pl !== p.id || !q.mil || q.hp <= 0 || q.o || q.tg || q.up || q.inside || UNITS[q.u]?.engine) continue;
    const a = Math.atan2(u.x - q.x, u.z - q.z);
    dazu(U.soldat[0], q.x + sin(a) * 1.15, q.z + cos(a) * 1.15, U.soldat[1], q.x, q.z, undefined, q.id);
    soldaten++;
  }
  for (let i = 0; i < 3; i++) { const a = w.rng.next() * 2 * PI, r = 3 + w.rng.next() * 5; dazu(U.hof[0] / 3, tx + sin(a) * r, tz + cos(a) * r, U.hof[1], tx + sin(a + 0.6) * r * 2, tz + cos(a + 0.6) * r * 2); }
  for (let v = 0; v < 4 && L.length; v++) { const q = w.rng.weighted(L, e => e.g); L.splice(L.indexOf(q), 1); const [an, n] = eins(w, q.T); if (q.auf !== undefined ? w.nav.reach(nodeOf(w, u), q.auf, u.pl) && pathTo(w, u, q.auf) === true && u.path?.length : hin(w, u, q.x + (q.sid ? 0 : w.rng.range(-0.7, 0.7)), q.z + (q.sid ? 0 : w.rng.range(-0.7, 0.7)), 2)) return { auf: q.auf !== undefined, zi: q.sid ? [q.bx, q.bz, an, n, q.sid] : [q.bx, q.bz, an, n] }; } return null;
}
// Knoten auf dem Wehrgang am Kopf einer Treppe
function krone(w, b) { const [ox, oz] = rotPt(0, -1, b.rot); for (const i of w.tiles(b)) if (w.localTile(b, i)[1] === 0) { const j = i + ox + oz * w.N; if (w.nav.deck[j] > -99 && w.wk[j] > 1) return j + w.nav.S; } return -1; }
