// Belagerungsmeister: führt ein Heer ohne eigene Burg durch alle Akte einer Belagerung.
//   warten → anmarsch → lager → beschuss → sturm → abzug → warten … bis zur letzten Welle (oder ohne Ende)
// Zustand nur in w.flags.lauf (JSON, wird mitgespeichert), Zufall nur über w.rng, gehandelt wird nur über w.cmd wie bei jedem Spieler.
//   starteLauf(w, { von, gegen, a (Richtung, 0 = Süden, gegen den Uhrzeigersinn), stufe 1..4, wellen: [Welle…], endlos, pause, erste })
//   Für einen Spieler ohne Burg: heerCmd (Beschuss, Sturm, Sammeln, Stelle), siehe unten
//   Welle = { ab: Takt (frühestens, freiwillig), a: Richtung in Grad (freiwillig), n: 'Die Vorhut', u: { maceman: 14, … }, g: ['ram', 'catapult', …], leiter: 4, flanke: { u: {…}, leiter: 2 } }
import { SCHLACHT } from '../data/schlacht.js';
import { UNITS, MOUNTED } from '../data/units.js';
import { BLD, WALL_BY_K } from '../data/buildings.js';
import { NO_DECK } from './nav.js';
import { heerWeg } from './heerweg.js';
import { hyp } from './unit.js';
import { turmGefahr } from './siege.js';
import * as BV from './ai-belagerung.js'; // Belagerungsverstand: Kundschaft, Stelle für die Leitern, Haufen, Rückhalt, Aussicht

const { sin, cos, round, max, min, abs, PI } = Math, HILF = new Set(['engineer', 'ladder', 'sapper', 'medic', 'banner']);
const lebt = (w, ids) => ids.map(id => w.unit(id)).filter(u => u && u.hp > 0 && !u.rm), wert = u => { const d = UNITS[u.u]; return d.hp / 40 + (d.rdmg || d.dmg) / 6; };
const befehl = (w, L, us, o, a) => { const ids = us.map(u => u.id ?? u); return ids.length ? w.cmd({ t: 'order', pl: L.von, ids, o, heer: 1, ...a }).ok : false; };
const melde = (w, L, id, lvl, txt, x, z, bild = 'angriff') => w.emit('msg', { pl: L.gegen, id: 'lauf:' + id, lvl, x, z, txt, bild });
const punkt = (w, L, d, s = 0, a = L.a) => { const p = w.pl[L.gegen]; return [p.sx + sin(a) * d + cos(a) * s, p.sz + cos(a) * d - sin(a) * s]; }; // d vor der Burg, s quer dazu
const drin = (w, x, z, m = 6) => [max(m, min(w.N - m, x)), max(m, min(w.N - m, z))];

export function starteLauf(w, o) { w.flags.lauf = { v: 1, von: 1, gegen: 0, a: 0, stufe: 2, wellen: [], endlos: 0, pause: 550, n: 0, st: 'warten', t: w.t, bis: w.t + (o.erste ?? 300), ids: [], bow: [], hilf: [], eng: [], pion: [], fl: [], ziel: {}, v0: 0, sieg: 0, ...o }; const p = w.pl[w.flags.lauf.von]; if (p) { p.gold = Math.max(p.gold, 9000); for (const g of ['wood', 'stone', 'pitch']) p.goods[g] = Math.max(p.goods[g] || 0, 900); p.rank = 8; } return w.flags.lauf; }

// ---------- Kundschaft: von außen auf die Burg geschaut, je Querkachel das erste Hindernis ----------
export function front(w, pl, a, breit = 34, R = 50) {
  const p = w.pl[pl], P = []; for (let s = -breit; s <= breit; s++) {
    let g = 0; for (let d = R; d > 5; d -= 0.5) {
      const x = p.sx + sin(a) * d + cos(a) * s, z = p.sz + cos(a) * d - sin(a) * s; if (!w.inside(x, z, 3)) continue; const i = w.idx(x, z), b = w.occ[i] && w.bld(w.occ[i]); if (w.moat[i] === 2) g = 1;
      if (w.wk[i] && w.friend(w.wown[i], pl)) { P.push({ s, d, i, k: w.wk[i], hp: w.whp[i], g, x: x | 0, z: z | 0 }); break; } if (b && w.friend(b.pl, pl) && (b.gate || BLD[b.t].tower || b.t === 'keep')) { P.push({ s, d, i, b: b.id, tor: b.gate ? 1 : 0, turm: BLD[b.t].tower ? 1 : 0, bergfried: b.t === 'keep' ? 1 : 0, g, x: x | 0, z: z | 0 }); break; }
    }
  } return P;
}
// Angriffsziele: Tor, Stück für die Bresche, Stück für Leitern, Platz für das Ebenhoch
export function ziele(w, L, a = L.a) {
  const P = front(w, L.gegen, a), Z = { tor: 0, br: -1, le: -1, eb: -1 }; if (!P.length) return Z; const T = P.filter(q => q.tor && !w.bld(q.b).gate.br).sort((q, r) => abs(q.s) - abs(r.s))[0], ts = T ? T.s : 99; if (T) Z.tor = T.b;
  const nahT = s => P.some(q => (q.turm || q.tor) && abs(q.s - s) < 2), stueck = (n, ok, wer) => { let b = null, bs = 1e9; for (let k = 0; k + n <= P.length; k++) { const Q = P.slice(k, k + n); if (!Q.every((q, j) => q.k && ok(q) && (!j || (q.s === Q[j - 1].s + 1 && abs(q.d - Q[j - 1].d) < 2.6)))) continue; const m = Q[n >> 1], v = wer(Q, m) + abs(m.s) * 7 + w.rng.next() * 40; if (v < bs) { bs = v; b = m; } } return b; };
  const B = stueck(4, () => true, (Q, m) => Q.reduce((t, q) => t + q.hp, 0) / 4 + (abs(m.s - ts) < 6 ? 400 : 0) + (m.g ? 260 : 0) + (nahT(m.s) ? 60 : 0)) || stueck(2, () => true, Q => Q[0].hp); if (B) Z.br = B.i; const bs = B ? B.s : 99;
  const E = stueck(4, q => q.k > 1, (Q, m) => (m.g ? 900 : 0) + (abs(m.s - bs) < 7 ? 300 : 0) + (abs(m.s - ts) < 6 ? 200 : 0)); if (E) Z.le = E.i; const H = stueck(2, q => q.k === 3 && !q.g, (Q, m) => (E && abs(m.s - E.s) < 3 ? 300 : 0) + (abs(m.s - bs) < 5 ? 300 : 0) + (abs(m.s - ts) < 5 ? 200 : 0) + (nahT(m.s) ? 90 : 0)); if (H) Z.eb = H.i; return Z;
}

// Heer eines Spielers fertig aufgestellt vor eine Burg stellen (Angreifer im Menüpunkt Belagerung): { von, gegen, a, weit, u, g, leiter }
export function aufstellung(w, o) {
  w.nav.update();
  const L = { von: 0, gegen: 1, a: 0, stufe: 2, ...o }, F = front(w, L.gegen, L.a, 16), P = F.map(q => q.d).sort((a, b) => a - b);
  return stelle(w, L, o, L.a, min(o.weit, (P[P.length >> 1] ?? 99) + 40), BV.kundschaft(w, L.gegen), F);
}
// ---------- Eine Welle aufstellen: breite Front in drei Treffen (Fußvolk, Schützen, Helfer), das Gerät an den Flügeln ----------
function stelle(w, L, W, a, d0, schutz, frontPts) {
  const o = { ids: [], bow: [], hilf: [], eng: [], pion: [] }, k = [0.7, 1, 1.25, 1.55][L.stufe - 1] || 1, von = (x, z) => w.nav.nearest(x, z, L.von, -1, 14), G = W.g || [], bau = W.fertig ? [] : G.filter(e => e === 'trebuchet'), steht = W.fertig ? G.filter(e => e === 'trebuchet') : [], fahr = G.filter(e => e !== 'trebuchet'); // fertig: Bliden stehen schon, sonst zimmern Rüstmeister sie vor Ort
  const plaetze = [], ort = (d, s) => von(...drin(w, ...punkt(w, L, d, s, a)));
  const zahl = Object.entries(W.u || {}).map(([t, n]) => [t, max(1, round(n * (t === 'banner' || t === 'medic' ? 1 : k)))]); if (W.leiter) zahl.push(['ladder', max(2, round(W.leiter * k))]); if (bau.length || W.pion) zahl.push(['engineer', bau.length * UNITS.trebuchet.crew + (W.pion || 0)]);
  let r = 0, breit = 0; for (const T of [zahl.filter(([t]) => !UNITS[t].rng && !HILF.has(t)), zahl.filter(([t]) => UNITS[t].rng), zahl.filter(([t]) => HILF.has(t))]) { // ein Treffen: Blöcke nebeneinander, der größte in der Mitte
    if (!T.length) continue; T.sort((p, q) => q[1] - p[1]); const B = []; T.forEach((q, i) => (i & 1 ? B.unshift(q) : B.push(q))); const br = B.map(([, n]) => max(1, round(Math.sqrt(n * 1.9)))), W1 = br.reduce((t, b) => t + b * 1.05, 0) + (B.length - 1) * 1.7; let s = -W1 / 2, tief = 0; breit = max(breit, W1);
    B.forEach(([t, n], j) => { const b = br[j]; for (let i = 0; i < n; i++) plaetze.push([t, d0 + r + ((i / b) | 0) * 1.05, s + (i % b + 0.5) * 1.05]); s += b * 1.05 + 1.7; tief = max(tief, Math.ceil(n / b)); }); r += tief * 1.05 + 1.6;
  }
  [...steht, ...fahr].forEach((e, j) => {
    const i = j - steht.length, n = i >> 1;
    plaetze.push(i < 0 ? [e, d0 - 5, (j - (steht.length - 1) / 2) * 13]
      : [e, d0 + 2 + (n & 1) * 5.5, (i & 1 ? -1 : 1) * min(27, breit / 2 + 3.4 + (n >> 1) * 5)]);
  });
  const wallMax = UNITS.trebuchet.rng - 0.5;
  const inWallRange = (x, z) => !frontPts?.length || frontPts.some(q => hyp(x - (q.x + 0.5), z - (q.z + 0.5)) <= wallMax);
  const safeTile = (t, i) => {
    const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5;
    if (BV.feuer(schutz, x, z) || turmGefahr(w, L.von, x, z, 2.5)) return false;
    return t !== 'trebuchet' || inWallRange(x, z);
  };
  const findShift = () => {
    const limit = W.weit ?? d0 + 20;
    for (let k = 0; d0 + k <= limit; k++) {
      const belegt = new Set(), chosen = [];
      let allOk = true;
      for (const p of plaetze) {
        const i = ort(p[1] + k, p[2]);
        if (i < 0 || belegt.has(i) || !safeTile(p[0], i)) { allOk = false; break; }
        belegt.add(i); chosen.push(i);
      }
      if (allOk) return chosen;
    }
    // Wenn ein Flügel im Turmfeuer liegt, ganze Reihe auf der nächsten sicheren Tiefe nehmen und nur gefährdete Geschütze seitlich einrücken.
    let best = null, bestBad = 1e9;
    for (let k = 0; d0 + k <= limit; k++) {
      const belegt = new Set(), chosen = [];
      let bad = 0, trebsOut = 0;
      for (const p of plaetze) {
        const [t, d, s] = p;
        let i = ort(d + k, s);
        if (i >= 0 && !belegt.has(i) && safeTile(t, i)) { belegt.add(i); chosen.push(i); continue; }
        if (UNITS[t].engine) {
          const sign = s >= 0 ? -1 : 1;
          let moved = -1;
          for (let step = 2; step <= 26; step += 2) {
            for (const dir of [sign, -sign]) {
              const ns = s + dir * step;
              if (abs(ns) > 30) continue;
              const j = ort(d + k, ns);
              if (j >= 0 && !belegt.has(j) && safeTile(t, j)) { moved = j; break; }
            }
            if (moved >= 0) break;
          }
          if (moved >= 0) { belegt.add(moved); chosen.push(moved); continue; }
        }
        if (i >= 0 && !belegt.has(i)) {
          const x = i % w.N + 0.5, z = ((i / w.N) | 0) + 0.5;
          if (turmGefahr(w, L.von, x, z, 2.5)) bad += 10; else bad += 1;
          if (t === 'trebuchet' && !inWallRange(x, z)) trebsOut++;
          belegt.add(i); chosen.push(i);
        } else { bad += 50; chosen.push(-1); }
      }
      const score = bad + trebsOut * 20;
      if (score < bestBad) { bestBad = score; best = chosen; }
      if (!score) return chosen;
    }
    return best;
  };
  const chosen = schutz ? findShift() : null;
  plaetze.forEach(([t, d, s], idx) => {
    const i = chosen ? chosen[idx] : ort(d, s);
    if (i < 0) return;
    const u = w.addSoldier(t, L.von, i % w.N + 0.5, ((i / w.N) | 0) + 0.5), ud = UNITS[t];
    u.yaw = a + PI; u.st = 'defend';
    if (!ud.engine) {
      (ud.rng ? o.bow : HILF.has(t) ? (t === 'engineer' ? o.pion : o.hilf) : o.ids).push(u.id);
      return;
    }
    u.cw = []; u.ammo = ud.ammo || 0;
    for (let c = 0; c < ud.crew; c++) { const q = w.addSoldier('engineer', L.von, u.x, u.z); q.crew = u.id; u.cw.push(q.id); }
    o.eng.push(u.id);
  });
  o.bau = bau.length; return o;
}
const staerke = (w, L) => lebt(w, [...L.ids, ...L.bow, ...L.fl]).reduce((a, u) => a + wert(u) * (0.4 + 0.6 * u.hp / u.mhp), 0);
const weiter = (w, L, st) => { L.st = st; L.t = w.t; L.i = 0; w.emit('lauf', { st, n: L.n }); };

export function tickLauf(w) { // alle 10 Ticks aus World.tick
  const L = w.flags.lauf; if (!L || w.over || L.st === 'aus') return; const V = w.pl[L.gegen], A = w.pl[L.von]; if (!V?.alive || !A) { if (L.st !== 'sieg') { weiter(w, L, 'sieg'); } return; }
  const dt = w.t - L.t, lord = w.unit(V.lordId), Hx = lord ? lord.x : V.sx, Hz = lord ? lord.z : V.sz; L.i = (L.i || 0) + 1; if (L.st !== 'warten') for (const k of ['ids', 'bow', 'hilf', 'eng', 'pion', 'fl']) if (L.i % 3 === 0) L[k] = L[k].filter(id => { const u = w.unit(id); return u && u.hp > 0; });
  if (L.st === 'warten') { if (w.t < L.bis) return; return kommt(w, L); }
  const inf = lebt(w, L.ids), bow = lebt(w, L.bow), eng = lebt(w, L.eng), [lx, lz] = L.lager; const kraft = L.i % 2 ? L.kraft : (L.kraft = staerke(w, L));
  if (L.st !== 'abzug' && L.st !== 'anmarsch' && L.st !== 'sturm' && kraft < L.v0 * 0.17) return abbruch(w, L, 'verlust'); // im Sturm entscheidet BV.aussicht()
  if (L.st === 'anmarsch') {
    const da = inf.filter(u => hyp(u.x - lx, u.z - lz) < 13).length; if (L.i % 6 === 0) befehl(w, L, inf.filter(u => !u.o && hyp(u.x - lx, u.z - lz) > 12), 'amove', { x: lx, z: lz }); if (da < inf.length * 0.75 && dt < 750) return; weiter(w, L, 'lager'); L.ziel = ziele(w, L); plan(w, L, inf, bow, eng); // die Kundschafter sind schon herum, bevor das Lager steht
    // Ditch parties already muster with their screens. Do not scatter that formation.
    if (L.stufe > 1 && L.P.schwach && !L.P.hf.some(h => h.g || h.werk)) shelterCamp(w, L, [...inf, ...bow, ...lebt(w, L.hilf)]);
    if (L.bau) for (let k = 0; k < L.bau; k++) { const p = lebt(w, L.pion).filter(u => !u.crew && !u.o?.id).slice(0, UNITS.trebuchet.crew); for (let q = 0; q < 9; q++) { const [x, z] = drin(w, ...punkt(w, L, L.R + 38 + (q % 3) * 1.5, (k - (L.bau - 1) / 2) * 9 + ((q / 3) | 0) * 3 - 3)); if (p.length === UNITS.trebuchet.crew && w.cmd({ t: 'engine', pl: L.von, ids: p.map(u => u.id), e: 'trebuchet', x, z }).ok) break; } } if (V.ai === null) w.emit('say', { who: A.lord, key: 'siege', pl: L.von }); return;
  }
  // frisch gebaute Bliden gehören zum Geschützpark
  if (L.bau && L.i % 4 === 0) for (const u of w.units) if (u.pl === L.von && u.u === 'trebuchet' && !L.eng.includes(u.id)) L.eng.push(u.id);
  if (!L.P) { L.ziel = ziele(w, L); plan(w, L, inf, bow, eng); } // Spielstand von früher
  else if (L.P.openApproach && L.st !== 'abzug' && !BV.wegFrei(w, L)) plan(w, L, inf, bow, eng);
  if (L.st === 'lager') { if (dt < (L.g.length ? 170 : 90)) return; weiter(w, L, 'beschuss'); BV.aufstellen(w, L, inf, bow, eng); schiess(w, L, eng); if (L.ziel.br >= 0 && (L.bau || eng.some(e => UNITS[e.u].rng))) { const x = L.ziel.br % w.N, z = (L.ziel.br / w.N) | 0; melde(w, L, 'rohr' + L.n, 2, `Ihre Geschütze nehmen die ${BV.ortsname(w, L.gegen, x, z)} aufs Korn.`, x + 0.5, z + 0.5, 'mauer'); } return; }
  // Wellen mit festem Tag (ab): Wer festhängt, räumt das Feld, bevor die nächste fällig ist, sonst läuft das Drehbuch dem Kalender davon
  const naechste = L.wellen[L.n + 1]?.ab; if (naechste && (L.st === 'sturm' || L.st === 'beschuss') && w.t > naechste - 420) { weiter(w, L, 'abzug'); return; }
  if (L.st === 'beschuss') {
    if (L.i % 5 === 0) schiess(w, L, eng); if (L.i % 6 === 0) BV.aufstellen(w, L, inf, bow, eng); const offen = luecke(w, L), rohr = eng.filter(e => UNITS[e.u].rng && e.cw?.length).length + w.blds.filter(b => b.t === 'siegetent' && b.pl === L.von && b.bw < 1e9).length; // Zelte mit bw 1e9 sind Kulisse, dort zimmert niemand
    if (L.i % 3 === 1) BV.abfangen(w, L, inf);
    if (L.stufe > 1) recallPursuit(w, L, inf);
    const g = L.i % 3 === 0 && !offen && BV.aussicht(w, L, [...inf, ...lebt(w, L.fl || [])], bow, eng, dt, offen, rohr); if (g) return abbruch(w, L, g); const z = BV.zeichen(w, L, eng, dt, offen, rohr); if (z === 1) { for (const e of eng) if (e.u === 'ram' || e.u === 'belfry') geraet(w, L, e); rolltMsg(w, L, eng); } if (z > 2) return abbruch(w, L, z === 3 ? 'gasse' : z === 5 ? 'besetzt' : 'verlust'); if (z < 2) return;
    if (!offen) { const g = BV.hoffnung(w, L, [...inf, ...bow, ...lebt(w, L.fl || [])], eng); if (g) return abbruch(w, L, g); } L.warum = offen ? 'offen' : L.P?.leer ? 'leer' : rohr ? 'zeit' : 'ohne'; weiter(w, L, 'sturm'); sturm(w, L, inf, bow, eng, Hx, Hz); return;
  }
  if (L.st === 'sturm') {
    const weg = luecke(w, L), rohr = eng.some(e => UNITS[e.u].rng && e.cw?.length && e.ammo > 0), g = L.i % 3 === 0 && BV.aussicht(w, L, [...inf, ...lebt(w, L.fl || [])], bow, eng, dt, weg, rohr); if (g) return abbruch(w, L, g); stuermt(w, L, inf, bow, eng, Hx, Hz, dt, weg);
    if (dt > 1500 && L.i % 60 === 0) { L.ziel = ziele(w, L); L.mal = (L.mal || 0) + 1; if (L.mal > 2) return abbruch(w, L, 'zeit'); for (const e of eng) if (!e.dock) geraet(w, L, e); } return; // festgefahren: neue Stelle suchen, am Ende heim
  }
  if (L.st === 'abzug') {
    if (L.i === 1) { const us = lebt(w, [...L.ids, ...L.bow, ...L.fl, ...L.hilf, ...L.pion]); for (const e of eng) befehl(w, L, [e], 'leave'); for (const u of w.units) if (u.pl === L.von && u.mil && !UNITS[u.u].engine && !us.includes(u)) us.push(u); const R = new Set(L.P && !L.P.nk ? L.P.rk : []); flieht(us.filter(u => !R.has(u.id))); if (L.wg) { const h = L.wg === 'gasse' && L.P?.hf[0], m = h || us.find(u => !R.has(u.id)); melde(w, L, 'grund' + L.n, h ? 2 : 1, GRUND[L.wg], m?.x, m?.z, h ? 'graben' : 'mauer'); } if (V.ai === null) w.emit('say', { who: A.lord, key: 'retreat', pl: L.von }); L.sieg++; w.flags.abgewehrt = L.sieg; w.emit('abgewehrt', { n: L.sieg, pl: L.gegen }); return; }
    if (L.i === 6) flieht(lebt(w, [...L.ids, ...L.bow]).filter(u => u.o?.k !== 'flee')); /* der Rückhalt geht als Letzter */ if (lebt(w, [...L.ids, ...L.bow]).length > 3 && dt < 500) return; for (const k of ['ids', 'bow', 'hilf', 'pion', 'fl']) L[k] = []; for (const b of [...w.blds]) if (b.t === 'siegetent' && b.pl === L.von) w.remove(b); L.n++; if (!L.endlos && L.n >= L.wellen.length) { weiter(w, L, 'aus'); w.flags.gehalten = 1; return; } weiter(w, L, 'warten'); L.bis = max(w.t + L.pause, L.wellen[L.n % L.wellen.length].ab || 0); melde(w, L, 'pause', 1, `Sie ziehen ab. Atem holen, flicken, zählen. ${w.opt.tagebuch ? (n => `Bis zum nächsten Angriff ${n < 2 ? 'ist es kaum mehr als ein Tag' : `sind es etwa ${n} Tage`}.`)(round((L.bis - w.t) / w.opt.tagebuch.tag)) : `Die nächste Welle kommt in etwa ${round((L.bis - w.t) / 10)} Sekunden.`}`, undefined, undefined, 'mauer');
  }
}
// The camp centre can be safe while the edge of the arriving formation is in tower range.
function shelterCamp(w, L, troops) {
  const scouts = BV.kundschaft(w, L.gegen);
  const taken = new Set(troops.map(u => w.idx(u.hx, u.hz)));
  // Pull the flank back together only if a hit on the front can also catch the archers.
  for (const gun of scouts.G) {
    const splash = MOUNTED[BLD[gun.b.t].engine]?.splash;
    if (!splash) continue;
    const exposed = troops.some(u => {
      const distance = hyp(u.hx - gun.x, u.hz - gun.z);
      return distance >= gun.r0 && distance < gun.r && troops.some(v =>
        UNITS[v.u].rng && v !== u && hyp(v.hx - u.hx, v.hz - u.hz) < splash);
    });
    if (exposed) gun.r += splash;
  }
  for (const u of troops) {
    if (u.tg || u.up || u.oq.length || u.o?.k !== 'amove' || !BV.feuer(scouts, u.hx, u.hz)) continue;
    // Keep an extra tile behind the range of a mounted engine when the formation spreads.
    for (let step = 2; step <= 8; step++) {
      const x = Math.floor(u.hx + sin(L.a) * step) + 0.5;
      const z = Math.floor(u.hz + cos(L.a) * step) + 0.5;
      if (!w.inside(x, z, 2) || BV.feuer(scouts, x, z, 2)) continue;
      const tile = w.nav.nearest(x, z, L.von, w.idx(u.x, u.z), 0);
      if (tile < 0 || w.nav.solid[tile] || taken.has(tile)) continue;
      if (befehl(w, L, [u], 'amove', { x, z })) taken.add(tile);
      break;
    }
  }
}

// Call interceptors back when a sortie draws them under the wall. Keep the ram and ladders covered.
function recallPursuit(w, L, inf) {
  const P = L.P, chase = inf.filter(u => u.o?.k === 'amove' && u.tg && !P.gl?.includes(u.id) && !P.hf.some(h => h.ids.includes(u.id)));
  if (!chase.length) return;
  const K = BV.kundschaft(w, L.gegen);
  for (const reserve of [false, true]) {
    const [x, z] = reserve ? P.wr : P.wo, risk = BV.feuer(K, x, z);
    const exposed = chase.filter(u => {
      const t = w.unit(u.tg);
      return P.rk.includes(u.id) === reserve && t && hyp(t.x - u.x, t.z - u.z) > 2
        && hyp(t.x - x, t.z - z) > hyp(u.x - x, u.z - z) && BV.feuer(K, t.x, t.z) > risk;
    });
    befehl(w, L, exposed, 'move', { x, z });
  }
}
const flieht = us => { for (const u of us) { u.o = { k: 'flee' }; u.oq = []; u.path = null; u.tg = 0; u.cl = null; u.st = 'hold'; } };
// Warum sie gehen, damit man es vor dem eigenen Tor auch versteht
const GRUND = { mittel: 'Keine Leiter mehr, kein Gerät, und die Mauer steht. Sie brechen den Sturm ab.', verlust: 'Zu viele liegen vor der Mauer. Sie blasen zum Rückzug.', zeit: 'Sie kommen nicht voran und geben es auf.', besetzt: 'Wohin sie auch zogen, auf der Mauer standen schon Leute. Sie haben genug gesehen und gehen.', gasse: 'Der Graben ist an einer Stelle zugeworfen, mehr wollten sie heute nicht. Die Nächsten kommen trockenen Fußes.' };
function rolltMsg(w, L, eng) { // was da rollt, und worauf zu
  const Z = L.ziel, r = eng.find(e => e.u === 'ram' && e.cw?.length), b = eng.find(e => e.u === 'belfry' && e.cw?.length), t = Z.tor && w.bld(Z.tor), ort = i => BV.ortsname(w, L.gegen, i % w.N, (i / w.N) | 0), i = r ? Z.br : Z.eb; if (!r && !b) return;
  const x = r && t ? t.cx : i % w.N + 0.5, z = r && t ? t.cz : ((i / w.N) | 0) + 0.5; melde(w, L, 'rollt' + L.n, 2, r ? `Der Widder rollt auf ${t ? 'das Tor' : 'die ' + ort(Z.br)} zu.` : `Ein Ebenhoch rollt auf die ${ort(Z.eb)} zu.`, x, z, r ? 'tor' : 'belfry');
}
function abbruch(w, L, g) {
  if ((L.st === 'sturm' || g === 'gasse') && L.P) for (const h of L.P.hf) if (h.g || h.i >= 0) (L.fehl ||= []).push([h.x, h.z, SCHLACHT.ENGE.FEHLSCHLAG.kreis]); // wo dieser Sturm liegen blieb, auch schon am Graben, meidet der nächste
  if (L.fehl) L.fehl = L.fehl.slice(-SCHLACHT.ENGE.FEHLSCHLAG.merkt); L.wg = g; weiter(w, L, 'abzug');
}
// Kundschaft auswerten, Haufen einteilen, Stelle für die Leitern wählen. Wer drinnen sitzt, sieht den Leiterhaufen ziehen und erfährt, wohin
function plan(w, L, inf, bow, eng, wem = L.gegen) {
  // Keep the main force on the open route. A ram or separate flank already splits the assault.
  const ladders = lebt(w, L.hilf).filter(u => u.u === 'ladder');
  const route = L.wellen && ladders.length && !L.fl?.length && !eng.some(e => e.u === 'ram') && BV.rahmen(w, L);
  const open = route && route.from >= 0 && route.lord >= 0 && w.nav.reach(route.from, route.lord, L.von, true);
  const P = BV.planen(w, L, inf, bow, open ? [] : ladders, eng);
  if (open) P.openApproach = true;
  const h = P.hf.find(h => !h.fl); if (!h) return; const n = BV.wache(BV.kundschaft(w, L.gegen), h.x, h.z), wo = BV.ortsname(w, L.gegen, h.x, h.z), da = `Dort ${n < 2 ? 'steht' : 'stehen'} gerade ${BV.kopfzahl(n)}.`;
  w.emit('msg', { pl: wem, id: 'lauf:plan' + L.n, lvl: wem === L.gegen ? 2 : 1, x: h.x + 0.5, z: h.z + 0.5, bild: 'leiter', txt: wem === L.gegen ? (h.statt && !P.werk ? `An der ${BV.ortsname(w, L.gegen, ...h.statt)} sind sie liegen geblieben, das haben sie sich gemerkt. Die Leitern ziehen jetzt ${BV.ortsname(w, L.gegen, ...h.statt) === wo ? 'ein Stück weiter' : `zur ${wo}`}. ${da}` : P.werk ? `Ein Haufen mit Schaufeln zieht zur ${wo}. Die Leitern stehen noch bei den anderen.` : `Ein Haufen mit Leitern löst sich und zieht zur ${wo}. ${da}`) : `Die Leitern gehen an die ${wo}. ${da} Jeder Vierte bleibt als Rückhalt zurück.` });
}
const HIMMEL = a => { const x = sin(a), z = cos(a); return abs(x) > abs(z) ? (x > 0 ? 'Osten' : 'Westen') : z > 0 ? 'Süden' : 'Norden'; };
// Das Mittel zur Burg: Kommt vor lauter Graben oder hochgezogener Brücke kein Widder an ein Tor, bringen sie Leitern mit statt eines Widders, der nur nass wird
function mittel(w, L, W) { if (!W.g?.includes('ram')) return W; const from = w.nav.nearest(L.lager[0], L.lager[1], L.von, -1, 10); return w.blds.some(b => b.gate && !b.gate.br && w.friend(b.pl, L.gegen) && BV.torfrei(w, L.von, from, b)) ? W : { ...W, g: W.g.map(e => (e === 'ram' ? 'mantlet' : e)), leiter: (W.leiter || 0) + 3 }; }
function kommt(w, L) { // nächste Welle erscheint am Feldrand
  if (w.pl[L.gegen].fall) delete w.pl[L.gegen].fall;
  const W0 = L.wellen[L.n % L.wellen.length], runde = (L.n / L.wellen.length) | 0, W = runde ? { ...W0, u: Object.fromEntries(Object.entries(W0.u).map(([t, n]) => [t, round(n * (1 + 0.35 * runde))])), leiter: W0.leiter && W0.leiter + runde * 2 } : W0; if (W.a !== undefined) L.a = W.a * PI / 180; else if (L.n) L.a = (L.a0 ?? 0) + (w.rng.next() - 0.5) * 0.9; L.a0 ??= L.a;
  const tief = () => { const P = front(w, L.gegen, L.a); L.R = P.length ? P.map(q => q.d).sort((a, b) => a - b)[P.length >> 1] : 16; const p = w.pl[L.gegen], K = BV.kundschaft(w, L.gegen); K.um = BV.umriss(w, L.gegen); const o = BV.warteplatz(w, L.von, K, -1, p.sx, p.sz, sin(L.a), cos(L.a), L.R + 31, L.R + 48); L.lager = drin(w, ...(o || punkt(w, L, L.R + 33)), 8); }; tief(); const M = mittel(w, L, W); L.a = BV.seite(w, L, M.g || [], !!M.leiter, L.a, W.a !== undefined ? 0.35 : L.n ? 1.15 : 0.45, w.nav.nearest(L.lager[0], L.lager[1], L.von, -1, 10)); tief(); // die Späher waren vorher da: Jede Welle kommt von der Seite, die gerade am schwächsten ist, die erste ungefähr daher, wo man sie erwartet
  const weit = L.R + 66, a1 = L.a, o = stelle(w, L, M, a1, weit); Object.assign(L, { ids: o.ids, bow: o.bow, hilf: o.hilf, eng: o.eng, pion: o.pion, bau: o.bau, g: M.g || [], fl: [], P: null, wg: '', mal: 0, wn: W.n });
  if (W.flanke) { const f = stelle(w, L, W.flanke, a1 + (w.rng.chance(0.5) ? 1 : -1) * 1.75, weit); L.fl = [...f.ids, ...f.bow]; L.flh = f.hilf; } L.v0 = staerke(w, L); L.kraft = L.v0; weiter(w, L, 'anmarsch'); const n = o.ids.length + o.bow.length + L.fl.length, [mx, mz] = drin(w, ...punkt(w, L, weit, 0, a1)); if (w.pl[L.gegen].ai === null && !L.n) w.emit('say', { who: w.pl[L.von].lord, key: 'attack', pl: L.von }); melde(w, L, 'kommt' + L.n, 3, `${W.n || 'Ein Heer zieht auf'}: ${n} Köpfe${M.g?.some(e => e !== 'mantlet') ? ' und schweres Gerät' : ''}${L.n && abs(L.a - L.a0) > 0.5 ? `, diesmal von ${HIMMEL(L.a)}` : ''}.`, mx, mz); w.sfx('horn_attack', mx, mz);
  const all = lebt(w, [...o.ids, ...o.bow, ...o.hilf, ...o.pion.filter(id => !w.unit(id)?.crew)]); befehl(w, L, all, 'amove', { x: L.lager[0], z: L.lager[1], form: 1 }); for (const e of lebt(w, o.eng)) { const [x, z] = drin(w, ...punkt(w, L, L.R + 31 + w.rng.next() * 3, (w.rng.next() - 0.5) * 22)); befehl(w, L, [e], 'move', { x, z }); }
}
// Führt ein Weg hinein? Zuerst zählt, ob man bis zum Burgherrn durchkommt, gleich ob durch Tor, Bresche oder über eine Leiter von vorhin. Dann, ob wenigstens der äußere Ring offen ist
function luecke(w, L) { const Z = L.ziel, t = Z.tor && w.bld(Z.tor); if (BV.wegFrei(w, L)) return true; if (Z.tor && (!t || t.gate?.br || t.gate?.cap === L.von)) return true; return false; }
function schiess(w, L, eng) {
  const isHeer = L === w.flags.heer;
  for (const e of eng) if (!e.o && UNITS[e.u].rng && e.cw?.length) { // erst die Bresche, dann daneben weiter, dann Turm und Tor. Was nicht fahren kann, nimmt sich nur, was es erreicht
    const i = L.ziel.br, N = w.N, zb = L.ziel.b && w.bld(L.ziel.b), D = UNITS[e.u];
    const schutzKat = isHeer && e.u === 'catapult';
    const sicherZiel = (x, z) => {
      if (!schutzKat) return true;
      const dx = e.x - x, dz = e.z - z, q = hyp(dx, dz);
      if (q <= D.rng) return !turmGefahr(w, L.von, e.x, e.z, 1.5);
      const r = D.rng - 0.5;
      return !turmGefahr(w, L.von, x + dx / q * r, z + dz / q * r, 2);
    };
    const trifft = (x, z) => (D.spd > 0 || hyp(x - e.x, z - e.z) < D.rng) && sicherZiel(x, z);
    let T = zb && !zb.gate?.br && trifft(zb.cx, zb.cz) ? { b: zb.id } : null;
    if (zb && !T && !zb.gate?.br && !schutzKat && L.weit !== zb.id) { L.weit = zb.id; w.msg(L.von, 'outOfRange', 0, e.x, e.z); }
    if (!T && e.u !== 'firebolt') for (const m of [0, 1, -1, N, -N, 2, -2, 2 * N, -2 * N, 3, -3]) if (i >= 0 && w.wk[i + m] && w.friend(w.wown[i + m], L.gegen) && trifft((i + m) % N + 0.5, ((i + m) / N | 0) + 0.5)) { T = { w: [(i + m) % N, ((i + m) / N) | 0] }; break; }
    if (!T || (!zb && e.id % 3 === 0 && w.rng.chance(0.4))) {
      let b = null, bs = 1e9;
      for (const q of w.blds) if (w.friend(q.pl, L.gegen) && (BLD[q.t].tower || q.gate) && trifft(q.cx, q.cz)) { const s = hyp(q.cx - e.x, q.cz - e.z) - (q.mnt ? 9 : 0) + q.hp / q.mhp * 5; if (s < bs) { bs = s; b = q; } }
      if (b) T = { b: b.id };
    }
    if (T) befehl(w, L, [e], 'att', T);
  }
}
function geraet(w, L, e) { if (e.o?.weich) return; const Z = L.ziel; if (e.u === 'ram') { const t = Z.tor && w.bld(Z.tor); if (t && !t.gate.br) befehl(w, L, [e], 'att', { b: t.id }); else if (Z.br >= 0 && w.wk[Z.br]) befehl(w, L, [e], 'att', { w: [Z.br % w.N, (Z.br / w.N) | 0] }); else befehl(w, L, [e], 'leave'); } else if (e.u === 'belfry') { const i = Z.eb >= 0 ? Z.eb : Z.le; if (i >= 0 && w.nav.deck[i] > NO_DECK) befehl(w, L, [e], 'dock', { w: [i % w.N, (i / w.N) | 0] }); else befehl(w, L, [e], 'leave'); } }
function sturm(w, L, inf, bow, eng, x, z, alle) { // das Zeichen: Gerät rollt, Schützen rücken auf Schussweite, die Leiterhaufen laufen an, der Rückhalt bleibt stehen (alle = auch er geht mit)
  if (!L.P) plan(w, L, inf, bow, eng); const P = L.P, zu = !luecke(w, L); for (const e of eng) if ((e.u === 'belfry' || (e.u === 'ram' && zu)) && !(P.ram && e.o)) geraet(w, L, e); /* ist schon offen, bleibt der Widder stehen */ P.ram ||= w.t; BV.sturmBeginn(w, L, inf, bow, eng, alle);
  const hilf = lebt(w, L.hilf).filter(u => u.u !== 'ladder'), pa = P.a ?? L.a, [hx, hz] = drin(w, P.q[0] + sin(pa) * 17, P.q[1] + cos(pa) * 17); befehl(w, L, hilf, 'move', { x: hx, z: hz }); // Banner und Feldscher hinter die Schützen, nicht unter die Mauer
  const fl = P.hf.find(h => h.fl), f = P.mit ? [] : lebt(w, L.fl || []); if (f.length) { if (!fl) befehl(w, L, f, 'amove', { x, z }); melde(w, L, 'flanke' + L.n, 3, 'Sie kommen auch von der anderen Seite!', f[0].x, f[0].z); w.sfx('horn_attack', f[0].x, f[0].z); }
  const t = L.ziel.tor && w.bld(L.ziel.tor), q = L.ziel.br; melde(w, L, 'sturm' + L.n, 3, L.warum === 'offen' ? 'Die Lücke ist offen. Sie stürmen!' : L.warum === 'leer' ? 'Sie haben gezählt, wie wenige oben noch stehen. Sie stürmen, ohne auf ihr Geschütz zu warten!' : 'Sie stürmen die Mauer!', q >= 0 ? q % w.N + 0.5 : t?.cx, q >= 0 ? ((q / w.N) | 0) + 0.5 : t?.cz); w.sfx('horn_attack', L.lager[0], L.lager[1]);
}
function stuermt(w, L, inf, bow, eng, Hx, Hz, dt, weg = luecke(w, L)) { // solange der Sturm läuft: weiterschießen, Haufen führen, Rückhalt nachschicken, Widder zum nächsten Tor
  if (L.i % 5 === 0) schiess(w, L, eng); const fl = lebt(w, L.fl || []); /* die Flanke gehört im Sturm zum Heer */ if (BV.sturmWeiter(w, L, [...inf, ...fl.filter(u => !UNITS[u.u].rng)], [...bow, ...fl.filter(u => UNITS[u.u].rng)], eng, dt, weg) === 'rueckhalt') { const u = lebt(w, L.P.rk)[0]; if (u) { melde(w, L, 'nach' + L.n, 2, 'Drinnen haben sie Fuß gefasst. Jetzt rückt ihr Rückhalt nach.', u.x, u.z); w.sfx('horn_attack', u.x, u.z); } }
  if (L.i % 10 === 5) { BV.naechstesTor(w, L, eng); const zu = !weg && !BV.offenAm(w, L); for (const e of eng) if (!e.o && !e.dock && e.cw?.length && (e.u === 'belfry' || (e.u === 'ram' && zu))) geraet(w, L, e); }
}

// ---------- Feldhauptmann: dieselben Handgriffe auf Zuruf, für einen Spieler ohne eigene Burg ----------
//   w.cmd({ t: 'heer', o: 'beschuss' | 'sturm' | 'sammeln' | 'stelle', x, z })   Zustand in w.flags.heer (JSON, wird mitgespeichert)
//   Wer zwischendurch einen eigenen Befehl bekommt, handelt auf eigene Faust (frei), bis der nächste Zuruf alle zusammenholt.
const leute = (w, pl) => w.units.filter(u => u.pl === pl && u.mil && u.hp > 0 && !u.rm && u.u !== 'lord' && u.u !== 'hound'), nein = why => ({ ok: false, why });
const feindBurg = (w, pl, x, z) => { let b = null, bd = 130; for (const p of w.pl) if (p.alive && w.foe(pl, p.id) && w.bld(p.keep)) { const q = hyp(p.sx - x, p.sz - z); if (q < bd) { bd = q; b = p; } } return b; };
function rotten(w, H, U = leute(w, H.von)) { const R = { ids: [], bow: [], hilf: [], eng: [], pion: [] }, F = new Set(H.frei); for (const u of U) if (!F.has(u.id) && !u.crew && !u.under) R[UNITS[u.u].engine ? 'eng' : UNITS[u.u].rng ? 'bow' : u.u === 'engineer' ? 'pion' : HILF.has(u.u) ? 'hilf' : 'ids'].push(u.id); return Object.assign(H, R); }
function heer(w, p, U) { // Lagebild: welche Burg, von welcher Seite, wo liegt das Lager?
  const n = U.length; if (!n) return null; const x = U.reduce((a, u) => a + u.x, 0) / n, z = U.reduce((a, u) => a + u.z, 0) / n, V = feindBurg(w, p.id, x, z); if (!V) return null; let H = w.flags.heer; if (H && H.von === p.id && H.gegen === V.id) return H;
  H = { von: p.id, gegen: V.id, a: Math.atan2(x - V.sx, z - V.sz), stufe: 2, n: 0, fl: [], reserve: [], frei: [], ziel: null, offen: 0, st: 'frei', t: w.t, i: 0 }; const P = front(w, V.id, H.a); H.R = P.length ? P.map(q => q.d).sort((a, b) => a - b)[P.length >> 1] : 16; H.lager = drin(w, ...punkt(w, H, H.R + 33), 8); return H;
}
// Once the bombardment has drawn defenders to the ditch, scout along the same wall
// from the party's actual staging area before committing the diggers.
function reviewDitch(w, H) {
  const h = H.P.hf.find(h => h.st === 'bereit' && h.g);
  if (!h || H.P.nur || BV.wegFrei(w, H)) return;
  const carriers = lebt(w, h.lad), fighters = lebt(w, h.ids);
  if (!carriers.length || !fighters.length) return;
  const scouts = BV.kundschaft(w, H.gegen);
  const risk = BV.besetzt(scouts, h.x + 0.5, h.z + 0.5);
  if (risk <= fighters.length) return;
  const context = BV.rahmen(w, H);
  scouts.um = context.um;
  const walls = BV.kranz(w, H.von, H.gegen, context.from);
  const flank = walls.filter(c => c.nx === h.nx && c.nz === h.nz && c.g <= h.g
    && BV.besetzt(scouts, c.x + 0.5, c.z + 0.5) < risk * 0.45);
  if (!flank.length) return;
  const next = BV.leiterhaufen(w, context, scouts, flank, fighters, lebt(w, h.bow), carriers,
    { x: h.sx, z: h.sz, weit: 1.7 });
  if (next) Object.assign(h, next);
}
const belagerungsAngriff = (w, pl) => pl === 0 && /^sturm-a-/.test(w.mission?.id);
export const sturmfaehig = u => !u.rm && !u.crew && !u.under && (BV.nah(u) || BV.fern(u));
export function heerCmd(w, p, c) {
  const U = leute(w, p.id);
  if (c.o === 'sturm' && belagerungsAngriff(w, p.id) && !U.some(sturmfaehig)) return nein('Zum Stürmen fehlen die Leute');
  // Erst prüfen. Auch ein neues Lagebild und die Zufallswahl der Ausweichziele gehören zum angenommenen Befehl.
  const H = heer(w, p, U);
  if (!H) return nein(U.length ? 'Keine feindliche Burg in der Nähe' : 'Es ist niemand mehr da');
  if (c.o === 'stelle') {
    if (c.x === undefined || c.z === undefined) return nein('Wo denn?');
    const b = w.bld(w.occ[w.idx(c.x, c.z)]), bau = b && w.friend(b.pl, H.gegen) && (b.gate || BLD[b.t].tower);
    let i = -1;
    if (!bau) {
      let q = 12;
      for (let z = -3; z < 4; z++) for (let x = -3; x < 4; x++) {
        const k = (c.z | 0) * w.N + (c.x | 0) + z * w.N + x;
        if (w.wk[k] && w.friend(w.wown[k], H.gegen) && x * x + z * z < q) { q = x * x + z * z; i = k; }
      }
      if (i < 0) return nein('Hier steht keine feindliche Mauer');
    }
    const Z = { ...ziele(w, H), b: bau ? b.id : 0 };
    if (bau && b.gate) Z.tor = b.id;
    if (!bau) { Z.wahl = 1; Z.br = i; }
    w.flags.heer = H;
    H.ziel = Z; H.offen = 0; if (H.st !== 'sturm') H.P = null;
    if (H.st !== 'frei') { const e = lebt(w, H.eng).filter(e => UNITS[e.u].rng); for (const u of e) u.o = null; schiess(w, H, e); }
    return { ok: true };
  }
  const R = rotten(w, { von: p.id, frei: [] }, U);
  const ruf = st => { w.flags.heer = Object.assign(H, R, { st, t: w.t, i: 0 }); };
  if (c.o === 'sammeln') {
    const alle = U.filter(u => !u.crew && !u.under && !u.dock), f = alle.filter(u => UNITS[u.u].spd > 0);
    if (!f.length) return nein('Hier läuft niemand mehr');
    ruf('frei'); H.P = null;
    const [x, z] = H.lager;
    befehl(w, H, alle.filter(u => UNITS[u.u].engine), 'stop'); BV.haltung(w, H.von, f, 'defend');
    befehl(w, H, f, 'move', { x, z, dir: H.a + PI }); w.sfx('horn_warn', x, z);
    return { ok: true, n: f.length };
  }
  if (c.o !== 'beschuss' && c.o !== 'sturm') return nein('Unbekannter Zuruf');
  const inf = lebt(w, R.ids), bow = lebt(w, R.bow), eng = lebt(w, R.eng);
  if (c.o === 'beschuss' && !eng.some(e => UNITS[e.u].rng && e.cw?.length)) return nein('Kein Geschütz ist besetzt');
  if (c.o === 'sturm' && !inf.length && !bow.length) return nein('Zum Stürmen fehlen die Leute');
  const noch = c.o === 'sturm' && H.st === 'sturm', Z = H.ziel;
  // Bei neuem Beschuss oder Sturm (ohne expliziten Seitenwechsel per stelle) H.a aus der aktuellen Heeresmitte aktualisieren; H.lager bleibt fürs Rückzugslager erhalten.
  if (!noch && !Z?.wahl && !Z?.b) {
    const mob = [...inf, ...bow];
    if (mob.length) {
      const V = w.pl[H.gegen], mx = mob.reduce((s, u) => s + u.x, 0) / mob.length, mz = mob.reduce((s, u) => s + u.z, 0) / mob.length;
      H.a = Math.atan2(mx - V.sx, mz - V.sz);
      const P = front(w, V.id, H.a);
      if (P.length) H.R = P.map(q => q.d).sort((a, b) => a - b)[P.length >> 1];
    }
  }
  ruf(c.o);
  if (!Z || (!Z.b && !(Z.br >= 0 && w.wk[Z.br])) || (Z.b && !w.bld(Z.b))) H.ziel = { ...ziele(w, H), b: 0, ...(Z && H.offen ? { br: Z.br } : {}) };
  if (c.o === 'beschuss') {
    H.P = null;
    for (const e of eng) if (UNITS[e.u].rng) e.o = null;
    plan(w, H, inf, bow, eng, H.von); BV.aufstellen(w, H, inf, bow, eng); schiess(w, H, eng); w.sfx('horn_warn', ...H.lager);
    return { ok: true };
  }
  const V = w.pl[H.gegen], lord = w.unit(V.lordId);
  if (!H.P) plan(w, H, inf, bow, eng, H.von);
  else if (!noch) reviewDitch(w, H);
  sturm(w, H, inf, bow, eng, lord ? lord.x : V.sx, lord ? lord.z : V.sz, noch); H.alle = noch ? 1 : 0; if (!noch) H.v0 = staerke(w, H); return { ok: true, n: inf.length + bow.length }; // A second call commits the reserve and prevents withdrawal.
}
// Der Hauptmann sieht selbst, wenn es nichts mehr wird: Wer noch steht, geht zurück ins Lager und wartet auf ein neues Wort
function abgeblasen(w, H, g) {
  const F = new Set(H.frei);
  const f = leute(w, H.von).filter(u => !F.has(u.id) && !u.crew && !u.under && !u.dock && UNITS[u.u].spd > 0), [x, z] = H.lager; H.st = 'frei'; H.t = w.t; H.P = null; if (!f.length) return; BV.haltung(w, H.von, f, 'defend'); befehl(w, H, f, 'move', { x, z, dir: H.a + PI }); w.sfx('horn_warn', x, z);
  w.emit('msg', { pl: H.von, id: 'heer:ab', lvl: 3, x, z, bild: 'heer', txt: `Der Sturm ist abgeschlagen. ${{ mittel: 'Keine Leiter mehr, kein Gerät, und die Mauer steht.', besetzt: 'Wo die Leitern hinsollten, stand oben alles voller Leute.' }[g] || 'Zu viele liegen vor der Mauer.'} ${f.length === 1 ? 'Ein Mann geht' : f.length + ' Mann gehen'} ins Lager zurück.` });
}
export function heerFrei(w, c) { // eigener Befehl des Spielers geht vor, und zwar sofort; übernommene Kämpfer zählen nicht als Gefallene
  const H = w.flags.heer;
  if (!H || H.st === 'frei') return;
  const isArr = Array.isArray(c);
  if (!isArr && (H.von !== c?.pl || c?.heer)) return;
  const ids = isArr ? c : (c?.ids || []);
  if (!ids.length) return;
  const vor = staerke(w, H);
  let changed = false;
  for (const id of ids) if (!H.frei.includes(id)) { H.frei.push(id); changed = true; }
  if (!changed) return;
  const F = new Set(H.frei);
  for (const k of ['ids', 'bow', 'hilf', 'pion', 'eng', 'reserve']) if (H[k]) H[k] = H[k].filter(id => !F.has(id));
  if (H.P) BV.ohne(H.P, H.frei);
  const nach = staerke(w, H);
  if (H.v0 > 0) {
    if (vor > 0 && nach <= 0) { H.v0 = 0; H.kraft = 0; H.st = 'frei'; H.t = w.t; H.P = null; }
    else if (vor > 0) { H.v0 *= nach / vor; H.kraft = nach; }
  } else if (vor > 0 && nach <= 0 && !H.eng?.length && !H.hilf?.length && !H.pion?.length) {
    H.st = 'frei'; H.t = w.t; H.P = null;
  }
}
// Vor der nächsten Einteilung zählen nur die bisherigen Rotten, einschließlich Rückhalt.
// Ein zweiter Zuruf schickt den Rückhalt, er gilt nicht für ein ganz neues Heer.
export function heerNachschub(w, pl, ids, x, z) {
  const H = w.flags.heer;
  if (!['sturm', 'beschuss'].includes(H?.st) || H.von !== pl || !belagerungsAngriff(w, pl) || !w.pl[H.gegen]?.alive) return;
  if (lebt(w, H.ids).length || lebt(w, H.bow).length) return;
  const neu = lebt(w, ids);
  if (!neu.some(sturmfaehig)) return;
  H.P = null;
  // Der Beschuss läuft weiter. Für den nächsten Sturm fehlen im alten Plan Leitern und Rückhalt.
  if (H.st === 'beschuss') { rotten(w, H); return; }
  H.st = 'frei'; H.t = w.t; H.alle = 0;
  BV.haltung(w, H.von, neu, 'defend');
  w.emit('msg', { pl: H.von, id: 'heer:ab', lvl: 2, x, z, bild: 'heer', txt: 'Der Sturm ist vorüber. Der Nachschub wartet im Lager auf deinen Befehl.' });
}
// Reinforcements can join an active ladder party, but a disbanded one never takes orders again.
function rallyLadders(w, H, inf, bow) {
  const P = H.P;
  if (!P.hf.length || P.hf.some(h => h.st !== 'aus') || P.retryLadders > w.t) return;
  const castle = w.pl[H.gegen];
  const idle = u => !u.o && !u.tg && !u.up && hyp(u.x - castle.sx, u.z - castle.sz) > P.ring;
  const carriers = lebt(w, H.hilf).filter(u => u.u === 'ladder' && idle(u) && !P.hf.some(h => h.lad.includes(u.id)));
  if (!carriers.length) return;
  const fighters = inf.filter(u => idle(u) && !P.gl?.includes(u.id));
  if (!fighters.length) return;
  const context = BV.rahmen(w, H), scouts = BV.kundschaft(w, H.gegen);
  scouts.um = P.um;
  const walls = BV.kranz(w, H.von, H.gegen, context.from);
  const party = BV.leiterhaufen(w, context, scouts, walls, fighters, bow.filter(idle), carriers,
    { x: H.lager[0], z: H.lager[1], weit: 1.2 + context.kennt });
  if (party) P.hf.push(party);
  else P.retryLadders = w.t + 300;
}
// Nur die Meldung merkt sich den letzten Übergang. Der Weg selbst kommt immer aus der Wegekarte.
const gemeldet = new WeakMap();
function meldeWeg(w, H, bereit) {
  if (H.st !== 'beschuss') return;
  const weg = heerWeg(w, H.von), vor = gemeldet.get(H);
  if (!weg || weg.prueft || weg === vor) return;
  gemeldet.set(H, weg);
  if (vor?.offen === weg.offen || (!vor && (H.i > 1 || !weg.offen))) return;
  const ort = weg.offen ? weg : vor;
  const txt = weg.offen ? 'Der Weg zur Burg ist frei.' + (bereit ? ' Das Heer wartet auf dein Zeichen.' : '') : 'Der Weg zur Burg ist wieder versperrt.';
  w.emit('msg', { pl: H.von, id: 'heer:weg', lvl: 2, x: ort.x, z: ort.z, txt, bild: 'angriff' });
}
export function tickHeer(w) { // alle 10 Ticks aus World.tick
  const H = w.flags.heer;
  if (!H || w.over) return;
  if (H.st === 'frei') { gemeldet.delete(H); return; }
  const V = w.pl[H.gegen]; if (!V?.alive) { H.st = 'frei'; return; } H.i++; if (H.i % 3 === 0) { rotten(w, H); H.frei = H.frei.filter(id => w.unit(id)); }
  if (H.i % 4 === 2) for (const e of lebt(w, H.eng)) if ((e.cw?.length || 0) < UNITS[e.u].crew) { const u = lebt(w, H.pion).filter(u => !u.o && !u.crew).sort((p, q) => hyp(p.x - e.x, p.z - e.z) - hyp(q.x - e.x, q.z - e.z) || p.id - q.id)[0]; if (u) befehl(w, H, [u], 'crew', { tg: e.id }); } // freie Rüstmeister besetzen verwaistes Gerät
  const inf = lebt(w, H.ids), bow = lebt(w, H.bow), eng = lebt(w, H.eng), lord = w.unit(V.lordId);
  // H.offen hält wie bisher den Schwerpunkt für den nächsten Zuruf fest (auch nach einem äußeren Torbruch).
  if (!H.offen && H.i % 4 === 0 && luecke(w, H)) H.offen = 1;
  meldeWeg(w, H, inf.length || bow.length);
  if (!H.P) { H.ziel ||= { ...ziele(w, H), b: 0 }; plan(w, H, inf, bow, eng, H.von); } if (H.frei.length) BV.ohne(H.P, H.frei); if (H.st === 'beschuss') { if (H.i % 5 === 0) schiess(w, H, eng); if (H.i % 6 === 0) BV.aufstellen(w, H, inf, bow, eng); BV.sammeln(w, H); return; }
  const dt = w.t - H.t, weg = luecke(w, H); if (H.i % 3 === 0 && !H.alle && H.v0) { H.kraft = staerke(w, H); const g = BV.aussicht(w, H, inf, bow, eng, dt, weg, eng.some(e => UNITS[e.u].rng && e.cw?.length && e.ammo > 0), 0.75); if (g) return abgeblasen(w, H, g); }
  if (H.alle && !weg && H.i % 3 === 0) rallyLadders(w, H, inf, bow);
  stuermt(w, H, inf, bow, eng, lord ? lord.x : V.sx, lord ? lord.z : V.sz, dt, weg);
}
function zielOrt(w, H) {
  const Z = H.ziel, V = w.pl[H.gegen];
  if (!Z) return null;
  // Z.br ist bei einem Bauziel das Ausweichziel der Geschütze, nicht der Standort des gefallenen Baus.
  const b = w.bld(Z.b || w.occ[Z.br]);
  if (Z.b && !b) return { txt: Z.b === Z.tor ? 'Tor gefallen' : 'Ziel gefallen', f: 0, hp: 0 };
  if (b && (b.gate || BLD[b.t].tower)) {
    const g = b.gate;
    return { x: b.cx, z: b.cz, txt: BLD[b.t].n, f: b.hp / b.mhp, hp: b.hp, mhp: b.mhp,
      fluegel: g ? (g.br ? 0 : (g.hp ?? 1) / (g.mhp ?? 1)) : null };
  }
  if (!(Z.br >= 0)) return null;
  const x = Z.br % w.N + 0.5, z = ((Z.br / w.N) | 0) + 0.5, dx = x - V.sx, dz = z - V.sz;
  const seite = abs(dx) > abs(dz) ? (dx > 0 ? 'Ostmauer' : 'Westmauer') : dz > 0 ? 'Südmauer' : 'Nordmauer';
  const d = WALL_BY_K[w.wk[Z.br]], hp = w.whp[Z.br], mhp = w.wallHp(Z.br);
  if (!d) return { x, z, txt: 'Mauer gefallen', f: 0, hp: 0 };
  if (d.k === 1 && w.schutt[Z.br]) return { x, z, txt: 'Notschanze', hp }; // eigene Stärke, keine gewöhnliche Palisade
  return { x, z, txt: d.k === 1 ? d.n : seite, bauteil: d.k > 1 ? d.n : null, f: min(1, hp / mhp), hp, mhp };
}
export function heerStand(w, pl) {
  const H = w.flags.heer, active = H?.von === pl, plan = active && H.st === 'sturm' ? H.P : null;
  const hasReserve = plan?.rk?.some(id => !H.frei.includes(id) && !plan.guard?.includes(id) && w.unit(id)?.hp > 0);
  const reserve = hasReserve ? (plan.nk ? 'committed' : 'ready') : null;
  const weg = heerWeg(w, pl);
  return { st: active ? H.st : 'frei', gegen: active ? H.gegen : -1, offen: weg?.offen || 0, weg, frei: active ? H.frei.length : 0, seit: active ? w.t - H.t : 0, ziel: active ? zielOrt(w, H) : null, reserve };
}

// für die Oberfläche: wie lange noch bis zur nächsten Welle, welche läuft gerade?
export const laufStand = w => { const L = w.flags.lauf; return L ? { st: L.st, welle: L.n + 1, von: L.endlos ? 0 : L.wellen.length, name: L.wn || '', bis: L.st === 'warten' ? max(0, L.bis - w.t) : 0, rest: L.v0 ? min(1, (L.kraft || 0) / L.v0) : 0, abgewehrt: L.sieg } : null; };
