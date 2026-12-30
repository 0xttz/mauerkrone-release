// Besuch auf Bestellung: Im freien Bauen ruft der Spieler selbst einen Angriff herbei und bekommt danach eine ehrliche Auswertung. Rein, deterministisch, alles in w.flags.besuch und damit im Spielstand.
//   Befehle   { t: 'visit', k: Größe, gate: Nummer des Kartentors oder -1 (Überraschung), in: Takte bis zum Eintreffen, rep: 1 alle zehn Minuten wieder, nr: 0…8 Zuschläge auf die Kopfzahl } · { t: 'visitOff' }
//   Zustand   an      bestellt: { pl, k, gate, auf: Takt des Eintreffens, rep, nr, ruf: 1 = schon angekündigt }
//             da      unterwegs: { pl, k, gate, nr, rep, t0, ids, kopf, ph: 0 Aufmarsch | 1 Gerät und Schützen gehen vor | 2 Sturm, sturm: Takt der Trommeln, los: Takt des Horns, sam: Sammelplatz, lp und tp: Plätze für Leitern und Ebenhoch, ln: wie viele Leitern schon einen haben, zu: Ring beim Eintreffen, hof, mund, vor: Ausgangsstand, leine: so weit um die Tür der Hauptburg setzen sie Wehrlosen nach, kb: ab diesem Anteil gilt die Hauptburg als genommen,
//                       tot: Gefallene samt Gerät, hin: davon Gerät, im: Angreifer im Hof, eig: eigene Leute dort, halt: so lange halten sie ihn schon, reg: letzter Takt, in dem etwas voranging, mass: woran man das misst, herr: 0 draußen | 1 auf dem Weg hinein | 2 in der Hauptburg | 3 der Spieler führt ihn selbst, oben, drin }
//             nach    der Rest zieht ab: { pl, ids, vor, bis, not, herr }
//             letzte  { k, nr, gate, t0, dauer, kopf, grund: 'tot'|'flucht'|'fest'|'zeit'|'burg', zu, herr: 1 = der Burgherr musste hinein, killed: gefallene Angreifer samt Gerät, geraet: davon Gerät, lost, mauer, mauern, bau: [[Typ, x, z]…], baun, tore (davon), auf: aufgebrochene Tore, die noch stehen, oben, drin: { x, z, t, wie } | null, orte: [{ k, x, z, n, b? }], urteil }
// Gekämpft wird mit den Truppen und Befehlen, die es schon gibt. Hier steht nur das Drehbuch: ankündigen, sammeln, antreten, zählen, abziehen
import { UNITS } from '../data/units.js';
import { BLD } from '../data/buildings.js';
import { BESUCH, RUF, PAUSE, DAUER, STOCKT, MEHRMAX, ABSTAND, JAGD, BEISEIT, VORAN, VERZUG, NAH, GEDULD, HALTEN, HOF, HERR, NOT, aufgebot } from '../data/besuch.js';
import { spawnWave } from './events.js';
import { breach, orderUnits, kill } from './army.js';
import { aufloesen, befehl, bilden, flieht, verband, verbandVon, vorschau } from './verband.js';
import { nodeOf } from './move.js';
import { NO_DECK } from './nav.js';
import { schutzraum } from './dicht.js';
import { hyp } from './unit.js';

const FREMD = -2, no = why => ({ ok: false, why }), R1 = v => Math.round(v * 10) / 10;
const tore = w => (w.map.gates?.length ? w.map.gates : [{ x: 5, z: 5 }]);
const tuer = (w, p) => { const k = w.bld(p.keep); return k ? w.idx(...w.door(k)) : -1; };
const kampf = u => { const d = UNITS[u.u]; return d.engine ? !!u.cw?.length && !u.dock && (!d.ammo || u.ammo > 0) : !u.crew && u.o?.k !== 'flee' && (d.bdmg > 0 || d.rng > 0); }; // wer noch etwas ausrichten kann

// ---------- Befehle ----------
export function besuchCmd(w, p, c) {
  const B = w.flags.besuch; if (c.t === 'visitOff') {
    if (B?.an) { B.an = null; return { ok: true }; } if (B?.da?.rep) { B.da.rep = 0; return { ok: true, rest: 1 }; } return no(B?.da ? 'Die kehren nicht mehr um' : 'Es ist niemand bestellt'); }
  if (!BESUCH[c.k]) return no('Wen denn?'); if (w.mission) return no('In einer Mission kommt der Besuch von allein'); if (w.pl.some(q => q.alive && w.foe(q.id, p.id))) return no('Hier gibt es schon genug Streit'); if (tuer(w, p) < 0) return no('Ohne Hauptburg klopft niemand an'); if (B?.da) return no('Einer nach dem anderen: Der letzte Besuch ist noch da');
  const n = tore(w).length, g = Number.isInteger(c.gate) && c.gate >= 0 && c.gate < n ? c.gate : -1, frist = Number.isFinite(c.in) ? Math.min(72000, Math.max(RUF, Math.round(c.in))) : RUF, an = { pl: p.id, k: c.k, gate: g, auf: w.t + frist, rep: c.rep ? 1 : 0, nr: Number.isInteger(c.nr) ? Math.min(MEHRMAX, Math.max(0, c.nr)) : 0, ruf: 0 };
  w.flags.besuch = { ...(B || {}), an }; return { ok: true, auf: an.auf };
}

// ---------- Ausgangsstand und Bilanz ----------
const verbraucht = t => t === 'pit' || t === 'logs'; // Fallgruben und Rollstämme sind nach Gebrauch weg, das ist kein Verlust
const stand = (w, p) => { const mauer = [], bau = []; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id) mauer.push(i); for (const b of w.blds) if (b.pl === p.id && !b.att && b.t !== 'keep' && !verbraucht(b.t)) bau.push([b.id, b.t, R1(b.cx), R1(b.cz), b.gate?.br ? 1 : 0]); return { lost: p.stats.lost, mauer, bau }; };
function bilanz(w, p, V) {
  const N = w.N, weg = V.mauer.filter(i => !w.wk[i] || w.wown[i] !== p.id), fort = V.bau.filter(b => !w.bld(b[0])), auf = V.bau.filter(b => !b[4] && w.bld(b[0])?.gate?.br), orte = [], frei = new Set(weg);
  for (const i of weg) { if (!frei.has(i)) continue; frei.delete(i); const q = [i]; for (let a = 0; a < q.length; a++) for (const j of [...frei]) if (Math.max(Math.abs(j % N - q[a] % N), Math.abs(((j / N) | 0) - ((q[a] / N) | 0))) < 3) { frei.delete(j); q.push(j); } const m = q[q.length >> 1]; orte.push({ k: 'mauer', x: m % N + 0.5, z: ((m / N) | 0) + 0.5, n: q.length }); } // Gefallenes in Haufen zusammenfassen
  for (const [, t, x, z] of fort) orte.push({ k: BLD[t].gate ? 'tor' : 'bau', x, z, n: 1, b: t }); for (const [, t, x, z] of auf) orte.push({ k: 'tor', x, z, n: 1, b: t, auf: 1 }); const rang = { tor: 0, mauer: 1, bau: 2 }; orte.sort((a, b) => rang[a.k] - rang[b.k] || b.n - a.n);
  return { lost: p.stats.lost - V.lost, mauer: weg.length, mauern: V.mauer.length, bau: fort.slice(0, 24).map(b => b.slice(1, 4)), baun: fort.length, tore: fort.filter(b => BLD[b[1]].gate).length, auf: auf.length, orte: orte.slice(0, 8) };
}
// Wer fällt, ist nur bis zum Ende desselben Taktes noch da. Darum jeden Takt nachsehen, und nur unter den eigenen Leuten des Besuchs: Räuber und Wölfe, die zufällig auch im Land sind, gehören nicht auf seine Rechnung
function zaehl(w, ids, Z) { for (const id of ids) { const u = w.unit(id); if (u && u.hp <= 0 && u.pl === FREMD) { Z.tot++; if (UNITS[u.u].engine) Z.hin++; } } return Z; }
const urteil = L => (L.grund === 'burg' ? 'burg' : L.drin ? 'drin' : L.lost || L.mauer || L.baun || L.auf ? 'schrammen' : 'sauber');

// ---------- Schutzraum ----------
// Der Hof, wie er beim Eintreffen war: zeilenweise als Abschnitte. Bricht die Mauer, gilt er in der Wegsuche nicht mehr als geschützt, darum hier festhalten
function hofVon(w, t) {
  const { innen, lab, marke: L } = schutzraum(w, t); if (!innen) return null; const N = w.N, Z = []; let z0 = -1; for (let z = 0; z < N; z++) { const q = []; let a = -1; for (let x = 0; x <= N; x++) if (x < N && lab[z * N + x] === L) { if (a < 0) a = x; } else if (a >= 0) { q.push(a, x - 1); a = -1; } if (q.length && z0 < 0) z0 = z; if (z0 >= 0) Z.push(q); }
  while (Z.length && !Z.at(-1).length) Z.pop(); return { z0, Z };
}
const imHof = (h, x, z) => { const q = h.Z[(z | 0) - h.z0]; x |= 0; if (q) for (let i = 0; i < q.length; i += 2) if (x >= q[i] && x <= q[i + 1]) return true; return false; };
const abKeep = (k, u) => Math.max(k.x - u.x, u.x - k.x - k.w, k.z - u.z, u.z - k.z - k.d);
const nahAn = (L, x, z) => { let b = null, d = 1e9; for (const q of L) { const e = hyp(q[0] - x, q[1] - z); if (e < d) { d = e; b = q; } } return [b, d]; };
// Alles, was zur Mauer zählt, als Punkte
const werk = (w, p, V) => [...V.mauer.map(i => [i % w.N + 0.5, ((i / w.N) | 0) + 0.5]), ...w.blds.filter(b => b.pl === p.id && !b.att && BLD[b.t].top).map(b => [b.cx, b.cz])];

// ---------- Ankunft ----------
const warten = u => (u.u === 'catapult' ? 'hold' : 'defend'); // auf „Verteidigen“ schösse die Mange schon, während sich die anderen noch aufstellen
// Fußvolk nebeneinander, die Schützen dahinter, alle mit Blick zur Burg. Wer für ein Fähnlein nicht reicht, geht einzeln mit
function reihen(w, ids, x, z, dir) {
  const V = bilden(w, FREMD, ids), n = V.reduce((s, V) => s + (V.g === 'schuetzen' ? 0 : V.n), 0), b = Math.max(6, Math.min(24, n * 0.3)) / 2, qx = Math.cos(dir) * b, qz = -Math.sin(dir) * b;
  for (const a of vorschau(w, V, x - qx, z - qz, x + qx, z + qz, dir)) befehl(w, verband(w, a.id), { bef: 'halten', x: a.x, z: a.z, yaw: a.yaw, W: a.W }); const lose = ids.filter(id => !w.unit(id).vb); if (lose.length) orderUnits(w, { pl: FREMD, ids: lose, o: 'amove', x, z, dir });
}
function ankunft(w, B) {
  const a = B.an, p = w.pl[a.pl], k = p && w.bld(p.keep); B.an = null; if (B.nach) aufraeumen(w, B); if (!p?.alive || !k) return;
  const vor = stand(w, p), t = tuer(w, p), ids = spawnWave(w, { pl: FREMD, units: aufgebot(a.k, a.nr), gate: a.gate, tgt: p.id }), alle = []; for (const id of ids) alle.push(id, ...(w.unit(id).cw || [])); if (!ids.length) return;
  const D = B.da = { pl: p.id, k: a.k, gate: a.gate, frei: a.frei || 0, nr: a.nr, rep: a.rep, t0: w.t, ids: alle, kopf: alle.filter(id => !UNITS[w.unit(id).u].engine).length, ph: 2, sturm: w.t, los: w.t, sam: null, bis: 0, zu: 0, hof: hofVon(w, t), mund: null, vor, tot: 0, hin: 0, tv: 0, im: 0, eig: 0, halt: 0, reg: w.t, mass: null, herr: 0, oben: null, drin: null }; D.zu = D.hof ? 1 : 0;
  // Jede Probe beginnt gleich: Der Burgherr tritt ausgeruht an, sonst wäre „Noch einmal“ nach einer Niederlage sofort wieder vorbei. Eine schon beschädigte Hauptburg hält entsprechend weniger aus
  const l = w.unit(p.lordId); if (l) l.hp = l.mhp; D.kb = Math.min(NOT.burg, k.hp / k.mhp * 0.6);
  const S = werk(w, p, vor), von = nodeOf(w, w.unit(ids[0])), weg = w.nav.find(von, t, FREMD, { siege: { moat: 26 }, force: 1 }) || [];
  // Die Leine: Wehrlosen setzen sie nur im Umkreis der Burg nach. Ohne sie lief das halbe Heer einem einzigen Knecht bis in die Kartenecke hinterher, und vor der Mauer ging nichts mehr voran
  if (JAGD) { const [tx, tz] = [t % w.N + 0.5, ((t / w.N) | 0) + 0.5], Q = S.length ? S : w.blds.filter(b => b.pl === p.id && !b.att).map(b => [b.cx, b.cz]); D.leine = Math.round(Q.reduce((m, q) => Math.max(m, hyp(q[0] - tx, q[1] - tz)), 0) + JAGD); for (const id of ids) { const u = w.unit(id); if (u.o?.k === 'amove') u.o.leine = D.leine; } }
  // Steht der Ring schon offen, kommen sie durch die Lücke: die letzte Stelle ihres Weges, an der er noch dicht an der Mauer vorbeiführt
  if (!D.hof) { const P = w.nav.find(von, t, FREMD, { raw: 1, force: 1 }) || []; for (const n of P) if (n < w.nav.S) { const x = n % w.N + 0.5, z = ((n / w.N) | 0) + 0.5; if (nahAn(S, x, z)[1] < 2.3) D.mund = [x, z]; } }
  // Mit Gerät erst sammeln: letzte Stelle auf dem Weg, bis zu der kein Pfeil von der Mauer reicht. Wer auf „Verteidigen“ steht, wartet auf sein Zeichen
  if (ids.some(id => UNITS[w.unit(id).u].engine)) {
    const Z = S.length ? S : [[k.cx, k.cz]]; let m = -1; for (let i = 0; i < weg.length; i++) { const n = weg[i]; if (n >= w.nav.S || nahAn(Z, n % w.N + 0.5, ((n / w.N) | 0) + 0.5)[1] < ABSTAND) break; m = i; }
    const n = weg[m], x = n % w.N + 0.5, z = ((n / w.N) | 0) + 0.5, dir = Math.atan2(k.cx - x, k.cz - z), A = q => ids.filter(id => q(w.unit(id).u)), los = (L, form) => orderUnits(w, { pl: FREMD, ids: L, o: 'move', x, z, form, dir }).ok, schwer = t => UNITS[t].engine || t === 'ladder';
    // Gerät und Leitern stehen vorn, dahinter das Heer in Reih und Glied. Das Ebenhoch rollt für sich, sonst schlichen alle in seinem Schritt
    if (m > 9 && los(A(t => schwer(t) && t !== 'belfry'), 1)) { const T = A(t => t === 'belfry'); if (T.length) los(T, 0); reihen(w, A(t => !schwer(t)), x - Math.sin(dir) * 5, z - Math.cos(dir) * 5, dir); D.ph = 0; D.sam = [x, z]; D.bis = w.t + Math.round(m * 12 / Math.min(...ids.map(id => UNITS[w.unit(id).u].spd || 9))) + 150; }
    for (const id of ids) { const u = w.unit(id); if (D.sam || u.u === 'ladder' || UNITS[u.u].engine) { u.st = warten(u); if (!D.sam) u.o = null; } }
  }
}

// ---------- Sturm ----------
const setz = (u, o) => { u.o = o; u.oq = []; u.path = u.path && u.lk && u.lift ? [u.path[u.pi]] : null; u.pi = 0; u.tg = 0; u.stk = 0; u.pw = 0; u.fill = -1; return true; }; // wer gerade auf einer Leiter steht, bringt den Tritt noch zu Ende
// Kachel am Fuß einer Mauer, auf der man von draußen stehen kann
const fuss = (w, von, i) => [w.N, -w.N, 1, -1].map(d => i + d).find(j => !w.wk[j] && !w.nav.solid[j] && w.nav.pass(j, FREMD) && w.nav.reach(von, j, FREMD));
// Wo lässt sich etwas anlegen? Mauer mit Wehrgang, an deren Fuß man von draußen stehen kann, jede zweite Kachel. Die nächsten zur Einbruchsstelle zuerst, aber nicht genau dort: Da schlägt das Fußvolk schon zu, und mit der Mauer fiele auch die Leiter
function plaetze(w, D, von, i) {
  const N = w.N, x = i % N, z = (i / N) | 0, L = [], P = []; for (const m of D.vor.mauer) if (w.wk[m] > 1 && w.nav.deck[m] > NO_DECK && fuss(w, von, m) !== undefined) { const d = hyp(m % N - x, ((m / N) | 0) - z); L.push([d < BEISEIT ? d + 99 : d, m]); }
  L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); for (const [, m] of L) { if (P.length > 23) break; if (P.every(k => Math.max(Math.abs(k % N - m % N), Math.abs(((k / N) | 0) - ((m / N) | 0))) > 1)) P.push(m); } return P;
}
// Auftrag je nach Truppe, nr zählt innerhalb der Truppe. false = die Wegsuche hat gerade keine Zeit, gleich noch einmal
function auftrag(w, D, u, t, nr) {
  const G = u.u === 'ladder' || u.u === 'belfry' || u.u === 'catapult' || u.u === 'ram'; if (!G) return setz(u, { k: 'amove', n: t, ...(D.leine ? { leine: D.leine } : null) });
  const h = breach(w, u, t, u.u === 'ram' ? { gate: 2, moat: 90 } : { gate: 80, moat: 80 }); if (!h) return false; const i = h.i, b = i >= 0 && w.occ[i] ? w.bld(w.occ[i]) : null, mauer = i >= 0 && w.wk[i] > 0;
  if (u.u === 'catapult') { if (mauer) return setz(u, { k: 'wall', i }); let q = b, bd = 60; if (!q) for (const e of w.blds) if (e.pl === D.pl && !e.att && (BLD[e.t].top || e.t === 'keep')) { const g = hyp(e.cx - u.x, e.cz - u.z); if (g < bd) { bd = g; q = e; } } return setz(u, q ? { k: 'bld', id: q.id } : { k: 'amove', n: t }); }
  if (u.u === 'ram') return setz(u, mauer ? { k: 'wall', i } : b ? { k: 'bld', id: b.id } : { k: 'amove', n: t });
  // Das Ebenhoch braucht am längsten und bekommt darum den nächsten Platz, die Leitern die übrigen
  if (!D.lp && i >= 0) { D.lp = plaetze(w, D, nodeOf(w, u), i); D.tp = D.lp.splice(0, D.ids.filter(id => w.unit(id)?.u === 'belfry').length); D.ln = 0; } const turm = u.u === 'belfry', p = turm ? D.tp?.[nr] : D.lp?.[D.ln]; if (D.lp && !turm) D.ln++;
  if (p === undefined) return setz(u, { k: 'amove', n: t }); if (turm) return setz(u, { k: 'dock', i: p }); // an Palisaden lehnt nichts
  const g = fuss(w, nodeOf(w, u), p); return setz(u, { k: 'ladder', i: p, goal: t, ...(g === undefined ? null : { g }) }); // der Platz am Mauerfuß ist vergeben, bevor das Fußvolk ihn für sich beansprucht
}
const heim = (w, u) => { if (UNITS[u.u].engine) for (const id of [...(u.cw || [])]) { const q = w.unit(id); if (q) { q.crew = 0; setz(q, { k: 'flee' }); } } else setz(u, { k: 'flee' }); }; // Gerät bleibt ohne Mannschaft stehen
// Marschiert und gewartet wird im Fähnlein, gestürmt nicht: Durch Bresche und über Leitern rennt jeder für sich, im Glied käme das Heer nur im Gänsemarsch hinein
const ausDemGlied = (w, L) => { for (const id of new Set(L.map(u => u.vb))) { const V = verbandVon(w, L.find(u => u.vb === id)); if (V) aufloesen(w, V); } };
function antreten(w, D, k, L) {
  const t = tuer(w, w.pl[D.pl]), Z = {}; for (const u of L) {
    const nr = (Z[u.u] = (Z[u.u] ?? -1) + 1), d = UNITS[u.u], G = d.engine; if (u.crew || u.dock || u.under || (G && !u.cw?.length)) continue;
    // Gerät und Schützen treten mit den Trommeln an, Leitern und Fußvolk erst beim Horn
    if (u.st === warten(u)) { const mit = u.u in VORAN; if (D.ph >= (mit ? 1 : 2) && (!D.sam || w.t - (mit ? D.sturm : D.los) >= ((mit ? VORAN : VERZUG)[u.u] || 0) + (nr % 4) * 6)) { if (u.vb) ausDemGlied(w, L.filter(q => q.vb === u.vb)); if (auftrag(w, D, u, t, nr)) u.st = 'attack'; } continue; } if (u.o || u.tg) continue;
    // Wer fertig ist: Leiterträger ohne Mauer und Leute ohne Gerät gehen heim, der Widder auch, sobald der Weg frei ist. Alle anderen suchen sich das nächste Ziel
    if (u.u === 'ladder' && D.lp && D.ln < D.lp.length) { auftrag(w, D, u, t, nr); continue; } // hier ging es nicht, also die nächste Stelle
    if (u.u === 'engineer' || u.u === 'ladder') heim(w, u); else if (u.u === 'ram') { const h = breach(w, u, t, { gate: 2, moat: 90 }); if (h) { if (h.i < 0) heim(w, u); else auftrag(w, D, u, t, nr); } } else if (G ? u.ammo > 0 : (w.t + u.id) % 60 < 10 && abKeep(k, u) > 2) auftrag(w, D, u, t, nr); else if (G && d.ammo) heim(w, u);
  }
  if (D.ph > 1 && w.ladders.length) hinauf(w, D, L, t);
}
// Vom Mauerstück i aus den Wehrgang entlang zur nächsten Treppe, die im Hof endet: [oben, unten] oder null
function treppe(w, D, i) {
  const N = w.N, S = w.nav.S, Q = [i], da = new Set(Q); for (let a = 0; a < Q.length && a < 300; a++) { const j = Q[a]; for (const l of w.nav.links.get(j + S) || []) if (l.k !== 2 && l.to < S && imHof(D.hof, l.to % N, (l.to / N) | 0)) return [j + S, l.to]; for (const d of [1, -1, N, -N]) if (!da.has(j + d) && w.nav.deckStep(j, j + d)) { da.add(j + d); Q.push(j + d); } } return null;
}
// Klafft schon ein Loch, drängten sich alle dort, und Leitern und Ebenhoch lehnten umsonst. Darum steigt hinauf, wer in der Nähe steht: höchstens zwei zugleich, jeder nur einmal, oben den Wehrgang entlang und über die Treppe in den Hof
function hinauf(w, D, L, t) {
  if (D.hof) for (const l of w.ladders) {
    if (l.pl !== FREMD || l.up < 1) continue; const i = l.tz * w.N + l.tx, n = i + w.nav.S; let da = 0, b = null, bd = 9; for (const u of L) { if (u.o?.n === n) da++; else if (!u.up && !u.tg && u.o?.k === 'amove' && !u.o.auf && u.o.n === t && !u.crew && !UNITS[u.u].engine && !UNITS[u.u].rng) { const q = hyp(u.x - l.x - 0.5, u.z - l.z - 0.5); if (q < bd) { bd = q; b = u; } } }
    const T = b && da < 2 && treppe(w, D, i); if (T) { const [a, ...R] = [n, ...T, t].map(n => ({ k: 'amove', n, auf: 1 })); setz(b, a); b.oq = R; }
  }
}
// Zeit für das Horn? Widder und Ebenhoch sind an der Mauer, kaputt oder ohne Leute, der Weg zur Hauptburg ist schon offen, oder das Warten kostet zu viel
function bereit(w, D, L) {
  if (!D.hof || w.t - D.sturm > GEDULD || D.tot - D.tv >= D.kopf * 0.15) return true; const q = L.find(u => u.st === 'defend' && !u.crew && !UNITS[u.u].engine); if (!q || w.nav.reach(nodeOf(w, q), tuer(w, w.pl[D.pl]), FREMD)) return true;
  return !L.some(u => u.cw?.length && !u.dock && ((u.u === 'ram' && (u.st === 'defend' || u.o) && !(u.sh > D.sturm)) || (u.u === 'belfry' && (u.st === 'defend' || (u.o?.k === 'dock' && hyp(u.o.i % w.N + 0.5 - u.x, ((u.o.i / w.N) | 0) + 0.5 - u.z) > NAH)))));
}
const steht = (w, u) => !u.o && (verbandVon(w, u)?.ph ?? 'steht') === 'steht'; // am Platz und ohne Auftrag
// Geht noch etwas voran? Jemand fällt, etwas bekommt Schaden, es wird gegraben, der Hof wechselt den Herrn, oder das Heer steht im Ganzen näher an der Hauptburg als je zuvor
function voran(w, p, D, k, L) {
  let s = 0, d = 0, g = 0; for (const i of D.vor.mauer) if (w.wk[i]) s += w.whp[i]; for (const b of w.blds) if (b.pl === p.id) s += b.hp + (b.gate?.hp || 0); for (const u of L) if (!u.crew) { d += Math.max(0, abKeep(k, u)); if (u.fill >= 0) g = 1; }
  const M = D.mass, n = D.tot + p.stats.lost; if (!M || n !== M[0] || s < M[1] - 1 || d < M[2] - 2 || D.halt > M[3] || g) D.reg = w.t; D.mass = [n, R1(s), R1(M && n === M[0] ? Math.min(d, M[2]) : d), Math.max(D.halt, M ? M[3] : 0)];
}

// Kommt überhaupt noch jemand hinein? Dafür braucht es eine Leiter, Gerät mit Leuten, jemanden, der Mauerwerk einreißt, oder einen offenen Weg. Sind nur Schützen übrig, stehen sie sonst ewig vor der Mauer
const aussicht = (w, D, L) => { const t = tuer(w, w.pl[D.pl]); return L.some(u => { const d = UNITS[u.u]; return d.engine ? u.cw?.length > 0 : !u.crew && (u.u === 'ladder' || d.bdmg > 1 || w.nav.reach(nodeOf(w, u), t, FREMD)); }); };

// ---------- Der Burgherr ----------
const drinnen = (w, l, k) => { [l.x, l.z] = w.door(k); l.y = w.hAt(l.x, l.z); l.up = 0; l.inside = k.id; l.q = [['hide']]; l.cd = 9; l.tg = 0; l.path = null; }; // hinter der Tür: unsichtbar, unerreichbar, ohne Arbeit
const heraus = l => { l.inside = 0; l.q = null; l.cd = 0; l.tg = 0; l.path = null; l.hx = l.x; l.hz = l.z; l.hu = 0; };
// Meist steht er vor seiner Tür. Wird es ihm zu viel, geht er hinein, und wer die Burg will, muss den Hof halten. Ein Befehl des Spielers holt ihn wieder heraus. true = sie haben ihn draußen vor der Mauer gestellt
function herr(w, D, k, l) {
  if (D.herr === 2) {
    if (l.o) { heraus(l); D.herr = 3; } else { drinnen(w, l, k); l.hp = Math.max(l.hp, l.mhp * NOT.gestellt); for (const id of D.ids) { const u = w.unit(id); if (u?.o?.k === 'att' && u.o.id === l.id && u.pl === FREMD) setz(u, UNITS[u.u].bdmg > 1 ? { k: 'bld', id: k.id } : { k: 'amove', n: tuer(w, w.pl[D.pl]) }); } return false; } // wer hinter ihm her war, hämmert an die Tür
  }
  if (l.hp >= l.mhp * NOT.herein) return false; const nah = w.near(l.x, l.z, 2.6).some(u => u.pl === FREMD && u.mil);
  if (!l.up && abKeep(k, l) > 6 && !(D.hof && imHof(D.hof, l.x, l.z))) { if (nah) return l.hp < l.mhp * NOT.gestellt; l.hp = l.mhp * NOT.herein; return false; } // draußen. Pfeile allein fangen ihn nicht
  l.hp = Math.max(l.hp, l.mhp * NOT.gestellt); if (D.herr === 3) return false; if (D.herr === 1 && l.o && !l.o.heim) { D.herr = 3; return false; } // der Spieler hat andere Pläne mit ihm
  const [x, z] = w.door(k); if (!l.up && hyp(l.x - x, l.z - z) < 1.7) { D.herr = 2; setz(l, null); drinnen(w, l, k); w.sfx('gate_close', x, z); } else if (D.herr !== 1 || (!l.o && w.t % 20 === 0)) { D.herr = 1; setz(l, { k: 'move', n: w.idx(x, z), heim: 1 }); } return false;
}
// Eigene Leute im Hof. Der Burgherr wiegt mehrere auf, bis er genug hat
const eigene = (w, p, l, da) => { let n = !l.inside && l.hp >= l.mhp * NOT.herein && da(l) ? HERR : 0; for (const u of w.units) if (u.mil && u.pl === p.id && u.hp > 0 && !u.rm && !u.crew && u !== l && u.u !== 'engineer' && u.u !== 'ladder' && !UNITS[u.u].engine && da(u) && !flieht(w, u)) n++; return n; };

// ---------- Takt eines Besuchs ----------
function lauf(w, B, D) {
  const p = w.pl[D.pl], k = w.bld(p.keep), l = w.unit(p.lordId); zaehl(w, D.ids, D); if (!p.alive || !k || !l || k.hp < k.mhp * D.kb) return ende(w, B, 'burg'); if (herr(w, D, k, l)) { D.gestellt = 1; return ende(w, B, 'burg'); }
  if (!D.ph) for (const id of D.ids) { const u = w.unit(id); if (u?.u === 'ram' && u.o && u.o.k !== 'move') setz(u, null); } // ein fremder Widder ohne Auftrag sucht sich sonst selbst ein Haus und rollt allein los
  if (w.t % 5) return; const L = []; for (const id of D.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && u.pl === FREMD) L.push(u); }
  const da = u => !u.up && !(u.path && u.lk) && (D.hof ? imHof(D.hof, u.x, u.z) : abKeep(k, u) < 5), oben = u => { const i = w.idx(u.x, u.z); return u.up && w.nav.deck[i] > NO_DECK && (w.wk[i] ? w.wown[i] : w.bld(w.occ[i])?.pl) === p.id; };
  D.im = 0; for (const u of L) { if (u.under || UNITS[u.u].engine || u.o?.k === 'flee') continue; const i = da(u); if (i) D.im++; if (D.drin) continue; if (!D.oben && oben(u)) D.oben = { x: R1(u.x), z: R1(u.z), t: w.t - D.t0 }; else if (i) D.drin = einbruch(w, p, D, u); }
  // Wem gehört der Hof? In der Überzahl läuft ihre Zeit, sonst läuft sie zurück, und ist er leer, dann schnell
  D.eig = D.im ? eigene(w, p, l, da) : 0; const halten = D.im >= Math.max(2, D.kopf * HOF) && D.im > D.eig; D.halt = Math.max(0, D.halt + (halten ? 5 : D.im ? -5 : -15)); if (D.halt >= HALTEN) return ende(w, B, 'burg');
  if (w.t % 10) return; const F = L.filter(kampf); if (!F.length) return ende(w, B, 'tot'); if (w.t - D.t0 >= DAUER) return ende(w, B, 'zeit'); if (F.length <= Math.max(1, D.kopf * (1 - BESUCH[D.k].mut)) && !halten) return ende(w, B, 'flucht');
  const signal = id => { const [x, z] = D.sam || [L[0].x, L[0].z]; w.sfx(id, x, z); };
  if (!D.ph) { const A = L.filter(u => !u.crew); if (w.t < D.bis && L.length > (D.kopf + 1) * 0.9 && (A.filter(u => steht(w, u)).length < A.length * 0.85 || A.some(u => u.u === 'belfry' && u.o && u.cw?.length))) return; D.ph = 1; D.sturm = D.reg = w.t; D.tv = D.tot; D.mass = null; signal('drums_war'); }
  if (D.ph === 1 && bereit(w, D, L)) { D.ph = 2; D.los = w.t; signal('horn'); }
  voran(w, p, D, k, L); if (w.t - D.reg >= (aussicht(w, D, L) ? STOCKT : STOCKT * 0.4)) return ende(w, B, 'fest'); antreten(w, D, k, L);
}
// Wo ist der Erste hereingekommen? Die nächste gefallene Stelle zählt, sonst das offene Tor, sonst kam er über die Mauer
function einbruch(w, p, D, u) {
  const x = u.x, z = u.z, wo = (q, wie) => ({ x: R1(q[0]), z: R1(q[1]), t: w.t - D.t0, wie }), M = D.vor.mauer.filter(i => !w.wk[i]).map(i => [i % w.N + 0.5, ((i / w.N) | 0) + 0.5]), [m, md] = nahAn(M, x, z), [b, bd] = nahAn(D.vor.bau.filter(q => !w.bld(q[0])).map(q => [q[2], q[3], q[1]]), x, z), [g, gd] = nahAn(w.blds.filter(b => b.pl === p.id && b.gate && (b.gate.m === 1 || b.gate.br)).map(b => [b.cx, b.cz, b.gate.br]), x, z);
  if (!D.hof) return D.mund ? wo(D.mund, 'luecke') : wo([x, z], 'luecke'); if (m && md < 5 && md <= bd) return wo(m, 'bresche'); if (b && bd < 6) return wo(b, BLD[b[2]].gate ? 'tor' : 'bresche'); if (g && gd < 6) return wo(g, g[2] ? 'tor' : 'offen'); if (D.oben) return { ...wo([D.oben.x, D.oben.z], 'leiter') }; return m && md < 14 ? wo(m, 'bresche') : wo([x, z], 'bresche');
}

// ---------- Abzug ----------
function ende(w, B, grund) {
  const D = B.da, p = w.pl[D.pl], l = w.unit(p.lordId), k = w.bld(p.keep); B.da = null; const L = B.letzte = { k: D.k, nr: D.nr, gate: D.gate, t0: D.t0, dauer: w.t - D.t0, kopf: D.kopf, grund, zu: D.zu, herr: D.herr === 2 ? 1 : 0, oben: D.oben, drin: D.drin, killed: D.tot, geraet: D.hin, ...bilanz(w, p, D.vor) }; L.urteil = urteil(L);
  if (grund === 'burg' && !L.drin) { const q = D.gestellt && l ? [l.x, l.z] : k ? [k.cx, k.cz] : [p.sx, p.sz]; L.drin = { x: R1(q[0]), z: R1(q[1]), t: L.dauer, wie: D.gestellt ? 'burg' : 'fern' }; }
  ausDemGlied(w, D.ids.map(id => w.unit(id)).filter(u => u?.vb && u.pl === FREMD)); const rest = []; for (const id of D.ids) { const u = w.unit(id); if (!u || u.hp <= 0 || u.rm || u.pl !== FREMD) continue; if (UNITS[u.u].engine) { kill(w, u, -1); continue; } rest.push(id); u.crew = 0; u.st = 'defend'; setz(u, { k: 'flee' }); } // das Gerät bleibt nicht stehen, sonst hielte es jedes Tor geschlossen. Erbeutetes gehört dem Spieler
  B.nach = { pl: D.pl, ids: rest, vor: D.vor, bis: w.t + 900, not: grund === 'burg' ? 1 : 0, kb: D.kb, herr: D.herr === 2 ? 1 : 0 }; if (grund === 'burg') schonen(w, p, D.kb);
  if (D.rep) B.an = { pl: D.pl, k: D.k, gate: D.frei ? -1 : D.gate, auf: Math.max(D.t0 + PAUSE, w.t + RUF + 150), rep: 1, nr: D.nr + 1, ruf: 0 };
}
// Der Burgherr überlebt seinen Besuch, die Hauptburg auch
function schonen(w, p, kb) { const l = w.unit(p.lordId), k = w.bld(p.keep); if (l) l.hp = Math.max(l.hp, l.mhp * NOT.gestellt * 0.8); if (k) { k.hp = Math.max(k.hp, k.mhp * kb * 0.8); k.burn = 0; } }
function nachhut(w, B, N) {
  const p = w.pl[N.pl], l = w.unit(p.lordId), k = w.bld(p.keep), L = B.letzte; if (N.not) schonen(w, p, N.kb); if (L) L.killed += zaehl(w, N.ids, { tot: 0, hin: 0 }).tot;
  if (N.herr && l) { if (l.o || !k || !w.near(l.x, l.z, 9).some(u => u.pl === FREMD)) { heraus(l); N.herr = 0; } else drinnen(w, l, k); } // erst wenn vor der Tür niemand mehr steht, kommt er wieder heraus
  if (w.t % 10) return; if (L) { Object.assign(L, bilanz(w, p, N.vor)); L.urteil = urteil(L); } if (w.t > N.bis || !N.ids.some(id => w.unit(id)?.pl === FREMD)) aufraeumen(w, B);
}
function aufraeumen(w, B) { const N = B.nach, l = w.unit(w.pl[N.pl].lordId); for (const id of N.ids) { const u = w.unit(id); if (u?.pl === FREMD) u.rm = 1; } if (N.herr && l) heraus(l); B.nach = null; const n = w.ladders.length; w.ladders = w.ladders.filter(l => l.pl !== FREMD); if (w.ladders.length !== n) w.nav.touch(); }

// ---------- Takt ----------
export function tickBesuch(w) {
  const B = w.flags.besuch; if (!B) return; const a = B.an;
  if (a) { if (!a.ruf && w.t >= a.auf - RUF) { const G = tore(w); if (a.gate < 0) { a.gate = w.rng.int(G.length); a.frei = 1; } a.ruf = 1; w.msg(a.pl, 'wave', 3, G[a.gate].x, G[a.gate].z); } if (w.t >= a.auf) ankunft(w, B); }
  if (B.da) lauf(w, B, B.da); if (B.nach) nachhut(w, B, B.nach);
}
// Für die Oberfläche: wie viele sind noch da? Rein lesend
export const uebrig = (w, D) => { let n = 0; for (const id of D.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && !UNITS[u.u].engine) n++; } return n; };
