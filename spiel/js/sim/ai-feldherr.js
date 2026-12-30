// Feldherr der KI (Paket S3b): führt Fähnlein im freien Feld. Einmal je KI-Durchgang nach war(S), Aufruf in think() von js/sim/ai.js. Vertrag: docs/SCHLACHT.md, „Was S3 liest und ruft“.
// Wer wen führt: ai-war.js entscheidet, wohin ein Heer zieht. Stößt es im freien Feld auf Feinde, führt der Feldherr seine Fähnlein, bis die Sache entschieden ist, dann bekommt ai-war.js die Leute zurück.
// Leute mit eigener Aufgabe (Leiter, Gerät, Tor, Graben, Mauer, Wachposten) rührt er nicht an. vorrang(S) hält in der Zwischenzeit die Marschbefehle von ai-war.js von den geführten Fähnlein fern.
// Gedächtnis nur in p.brain.fh, reines JSON: { H: { Schlüssel: Heer }, R: { Schlüssel: Takt } }, Befehle nur über S.cmd, kein Zufall. Zahlen: SCHLACHT.FELDHERR.
//   Heer = { st: 'stand' | 'angriff' | 'ab', t seit, k Durchgänge, los 1 = Flügel ist frei, sf Takt der letzten Scheinflucht, finte laufender Versuch, leer Takt ohne Feind, x, z, yaw Stellung, wo 1 = Ziel des Abzugs steht, rl: { Verband: Rolle }, zt: { Verband: Takt } }
//   Rolle: v Vordertreffen, r Reserve, f Flanke, s Schützen
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { View, value, clamp, hyp } from './ai-util.js';
import { nodeOf } from './move.js';
import { polen, zweitesTreffen, entsatz, sammelpunkt } from './ai-polen.js';
import { verband, leute, tauglich, gattung, glieder, stark, seite, brauch } from './verband.js';

const D = T.FELDHERR, { sin, cos, atan2, abs, min, max, round, sign } = Math, wink = d => atan2(sin(d), cos(d));
const FREI = new Set(['move', 'amove', 'patrol']); // wer nur unterwegs ist, hat keine eigene Aufgabe
const kann = (S, k) => { const q = D.KANN[k]; return S.V.skill + (q.mal || 0) * ((q.zug ? S.tr[q.zug] : 0.5) - 0.5) >= q.ab; };
const faul = V => V.ph === 'flieht' || V.ph === 'weicht'; // hört gerade nicht zu

// ---------- Welche Heere gibt es? ----------
// Feldzüge und Trupps aus dem Gedächtnis von ai-war.js, dazu die Leute zu Hause, sobald sie vor der Burg stehen. heim = Weg nach Hause, lager = ein Feldzug, der gerade belagert
const ZUG = new Set(['sammeln', 'marsch', 'lager', 'oeffnen', 'heim']); // „stell“, „los“ und „drin“ gehören dem Sturm
function heere(S, F) {
  const { w, p, B } = S, W = B.w, G = []; if (!W) return [{ k: 'feld', ids: w.units.filter(u => u.pl === p.id && u.mil).map(u => u.id) }];
  for (const z of W.z) if (z.ids.length && ZUG.has(z.st)) G.push({ k: 'z' + z.k, ids: z.P?.hf?.length ? z.ids.filter(id => !z.P.hf.some(h => h.st !== 'aus' && (h.ids.includes(id) || h.bow.includes(id)))) : z.ids, /* der Leiterhaufen (js/sim/ai-belagerung.js) hat seinen eigenen Weg */ zug: z, heim: [p.sx, p.sz], geht: z.st === 'heim', lager: z.st === 'oeffnen' });
  for (const r of W.r) if (r.ids.length) G.push({ k: 'r' + (r.fh ||= F.n = (F.n || 0) + 1), ids: r.ids, trupp: r, heim: [p.sx, p.sz], geht: r.st === 'heim' });
  const drin = u => S.closed && w.nav.inner(w.idx(u.x, u.z)), L = (S.home || []).filter(u => !(u.id in W.post) && !(W.man && u.id in W.man) && !w.ausfall.some(a => a.ids.includes(u.id)) && !drin(u)); if (L.length) G.push({ k: 'haus', ids: L.map(u => u.id), haus: 1 }); return G;
}

// ---------- Lage ----------
// Feinde im freien Feld, zu denen man hinkommt. Wer hinter Mauern sitzt, geht den Feldherrn nichts an
function feinde(S, x, z, von) {
  const { w, p } = S; return w.near(x, z, D.SICHT).filter(u => u.mil && u.hp > 0 && !u.up && !u.crew && !u.under && !u.inside && u.u !== 'wolf' && !UNITS[u.u].engine && w.foe(u.pl, p.id) && w.nav.reach(von, nodeOf(w, u), p.id) && !w.nav.inner(w.idx(u.x, u.z)));
}
// Aus Feinden werden Gegner: jeder Verband einer, lose Leute nach Haufen. id taugt als tg im Befehl
function gegner(w, L, cx, cz) {
  const Z = [], M = new Map(), los = []; for (const u of L) { const V = verband(w, u.vb); if (V) (M.get(V.id) || M.set(V.id, []).get(V.id)).push(u); else los.push(u); }
  for (const [id, us] of M) { const V = verband(w, id); Z.push({ id, V, x: V.mx, z: V.mz, yaw: V.yaw, n: us.length, k: kraft(w, V, us), spiess: V.spiess, fern: V.rw > 0, ross: V.g === 'reiter', breit: V.We * V.ab / 2, ph: V.ph }); }
  while (los.length) { const a = los[0], us = [a]; for (let i = 0; i < us.length; i++) for (let j = los.length - 1; j > 0; j--) if (hyp(los[j].x, los[j].z, us[i].x, us[i].z) < 4) us.push(los.splice(j, 1)[0]); los.shift(); let x = 0, z = 0, sp = 0, fe = 0, ro = 0; for (const u of us) { const d = UNITS[u.u]; x += u.x; z += u.z; if (d.vsMount && !d.rng) sp++; if (d.rng) fe++; if (d.mount) ro++; } const n = us.length; x /= n; z /= n; let b = a, bd = 1e9, breit = 1; for (const u of us) { const q = hyp(u.x, u.z, x, z); if (q < bd) { bd = q; b = u; } breit = max(breit, q); } Z.push({ id: b.id, V: null, x, z, yaw: atan2(cx - x, cz - z), n, k: value(us), spiess: sp / n, fern: fe * 2 > n, ross: ro * 2 > n, breit, ph: us.some(u => w.t - u.at < 20 && u.tg) ? 'gedraenge' : 'steht' }); }
  return Z;
}
// Kraft: Truppenwert mal Moral. Wer flieht, zählt kaum
const kraft = (w, V, us = leute(w, V)) => value(us) * (V.ph === 'flieht' ? 0.15 : 0.4 + 0.6 * min(1, V.mo / 70));

// ---------- Befehle: nur geben, was nicht schon gilt ----------
const gib = (S, V, o, q) => S.cmd({ t: 'verband', o, vb: V.id, ...q }).ok;
function hin(S, V, x, z, yaw, tol = 1.5) { // im Schritt an einen Ort und dort halten
  if (faul(V)) return false; if (V.bef === 'halten' && !V.q.length && hyp(V.zx, V.zz, x, z) < tol && abs(wink(V.zyaw - yaw)) < 0.6) return true; return gib(S, V, 'halten', { x, z, yaw });
}
function auf(S, V, z, bef = 'sturm') { // auf den Gegner z los
  if (faul(V) || V.mo < T.MORAL.weichen) return false; if (V.bef === bef && (V.zg === z.id || (V.ph === 'gedraenge' && V.zg))) return true; return gib(S, V, bef, { tg: z.id });
}
const naechster = (V, Z, f) => { let b = null, bd = 1e9; for (const z of Z) { const q = hyp(V.mx, V.mz, z.x, z.z) + (z.ph === 'flieht' ? D.LAEUFT : 0) + (f ? f(z) : 0); if (q < bd) { bd = q; b = z; } } return b; };

// ---------- Vorrang ----------
// Vor war(S): Solange der Feldherr ein Fähnlein führt, erreichen es die alten Befehle von ai-war.js nicht. feldherr(S) hebt den Filter wieder auf
export function vorrang(S) {
  const { w } = S, H = S.B.fh?.H, led = new Set(); if (H) for (const k in H) for (const id in H[k].rl) led.add(+id); if (!led.size) return; const cmd = S.cmd;
  S.cmd = c => { if (c.t !== 'order' || !c.ids) return cmd.call(S, c); const ids = c.ids.filter(id => !led.has(w.unit(id)?.vb)); return ids.length === c.ids.length ? cmd.call(S, c) : ids.length ? cmd.call(S, { ...c, ids }) : { ok: true }; };
}

export function feldherr(S) {
  delete S.cmd; const { w } = S, F = (S.B.fh ||= { H: {}, R: {} }), G = heere(S, F); for (const k in F.H) if (!G.some(g => g.k === k)) delete F.H[k]; for (const k in F.R) if (F.R[k] < w.t) delete F.R[k]; for (const g of G) heer(S, F, g);
}

function heer(S, F, g) {
  const { w, p } = S, us = g.ids.map(id => w.unit(id)).filter(u => u && tauglich(u) && !u.up && !u.lk && !u.cl && (!u.o || FREI.has(u.o.k))); let H = F.H[g.k]; if (us.length < (H ? T.REST : D.HEER)) { delete F.H[g.k]; return; }
  // Mitte des Heeres ohne die, die davonlaufen
  let cx = 0, cz = 0, n = 0; for (const u of us) { const V = verband(w, u.vb); if (V && V.ph === 'flieht') continue; cx += u.x; cz += u.z; n++; } if (!n) { for (const u of us) { cx += u.x; cz += u.z; } n = us.length; } cx /= n; cz /= n;
  let mitte = us[0], md = 1e9; for (const u of us) { const q = hyp(u.x, u.z, cx, cz); if (q < md) { md = q; mitte = u; } } const L = feinde(S, cx, cz, nodeOf(w, mitte));
  if (!H) { // Anlass: genug Feinde im Feld. Wer gerade abgezogen ist, lässt sich nur noch verteidigen
    if (L.length < D.FEIND || value(L) < value(us) * (g.lager ? D.LAGER : D.ANTEIL)) return; if ((F.R[g.k] || 0) > w.t && !L.some(q => hyp(q.x, q.z, cx, cz) < 10)) return;
    H = F.H[g.k] = { st: 'stand', t: w.t, k: 0, leer: w.t, x: 0, z: 0, yaw: 0, rl: {}, zt: {} };
  }
  if (L.length) H.leer = w.t; else if (w.t - H.leer > D.FERTIG && !(H.st === 'ab' && w.t - H.t < D.ABZUG.min)) { delete F.H[g.k]; return; }
  if (H.k++ % clamp(S.V.react, 1, D.TAKT)) return;
  for (const id in H.rl) { const V = verband(w, +id); if (!V || V.pl !== p.id) { delete H.rl[id]; delete H.zt[id]; } }
  const Z = gegner(w, L, cx, cz), nah = Z.length ? min(...L.map(u => hyp(u.x, u.z, cx, cz))) : 99; let fx = 0, fz = 0, fk = 0; for (const z of Z) { const k = z.ph === 'flieht' ? z.k * 0.3 : z.k; fx += z.x * k; fz += z.z * k; fk += k; } if (fk) { fx /= fk; fz /= fk; } else { fx = cx + sin(H.yaw); fz = cz + cos(H.yaw); }
  const A = { S, H, g, us, L, Z, nah, cx, cz, fx, fz, yaw: atan2(fx - cx, fz - cz), neu: H.k === 1, lose: summe(Z.filter(z => !z.V)) > summe(Z) / 2 }; gliedern(A);
  const Vs = A.Vs = []; for (const id in H.rl) Vs.push(verband(w, +id)); if (!Vs.length) { delete F.H[g.k]; return; } let ek = 0; for (const V of Vs) ek += kraft(w, V); A.q = fk ? ek / fk : 9; A.rolle = r => Vs.filter(V => H.rl[V.id] === r);
  if (A.neu) stellung(A); haltung(A, F);
  if (H.st === 'ab') { delete H.finte; return abzug(A, F); }
  // Ein verlorenes Ziel auch bei leerem Feindbild abmelden. In diesem Durchgang
  // soll der Flügel keinen zweiten Auftrag über den eben erteilten bekommen.
  if (H.finte) {
    A.ritt = verband(w, H.finte.vb);
    if (!A.ritt || H.rl[A.ritt.id] !== 'f' || !wende(A, A.ritt)) delete H.finte;
  }
  if (!Z.length) return; vordertreffen(A); schuetzen(A); reserve(A); fluegel(A);
}

// ---------- Gliederung ----------
// Einmal zu Beginn, solange der Feind noch weit ist: Vordertreffen, Reserve, Flügel, Schützen. Später nur noch, wer lose dazukommt
function gliedern(A) {
  const { S, H, us, nah, yaw } = A, { w } = S, los = [], M = new Map(); for (const u of us) { const V = verband(w, u.vb); if (!V) los.push(u); else if (!(V.id in H.rl)) (M.get(V.id) || M.set(V.id, []).get(V.id)).push(u); }
  const nimm = (L, rolle) => { if (L.length < T.MIN) return; const r = S.cmd({ t: 'verband', o: 'bilden', ids: L.map(u => u.id), yaw }); if (r.ok) for (const id of r.vb) { H.rl[id] = rolle; art(S, verband(w, id)); } };
  const wer = { fuss: 'v', schuetzen: 's', reiter: kann(S, 'spiesse') ? 'f' : 'v' }, treffen = kann(S, 'treffen');
  if (A.neu && treffen && nah > D.ORDNEN && ![...M.keys()].some(id => faul(verband(w, id)))) {
    const X = { fuss: [], schuetzen: [], reiter: [] }; for (const u of us) X[gattung(u)].push(u); const n = X.fuss.length, R = D.RESERVE, E = D.FLUEGEL, d = u => UNITS[u.u], stoss = u => (d(u).vsMount ? 0 : 1); let r = [], f = [];
    X.fuss.sort((a, b) => stoss(b) - stoss(a) || d(b).spd - d(a).spd || a.id - b.id); // Stoßtruppen zuerst, die Schnellen vorn: Aus ihnen kommen Flügel und Reserve, die Spieße bilden die Front
    const bereit = !A.lose && kann(S, 'reserve'), zweite = bereit && zweitesTreffen(A, X.fuss);
    if (zweite) {
      r = [...zweite]; X.fuss = X.fuss.filter(u => !zweite.has(u));
    } else {
      const geht = !A.lose && kann(S, 'flanke');
      if (geht && (X.reiter.length < T.MIN || n >= E.auch) && n >= E.ab) f = X.fuss.splice(0, clamp(round(n * E.anteil), E.min, T.HOECHST));
      if (bereit && n >= (f.length ? R.nebenFluegel : R.ab)) r = X.fuss.splice(0, clamp(round(n * R.anteil), R.min, T.HOECHST));
    }
    nimm(f, 'f'); nimm(r, 'r');
    if (zweite && H.rl[r[0].vb] === 'r') H.zweites = r[0].vb;
    nimm(X.fuss, 'v'); nimm(X.schuetzen, 's'); nimm(X.reiter, wer.reiter); return;
  }
  for (const [id, L] of M) { const V = verband(w, id); if (L.length * 2 >= V.n) { H.rl[id] = treffen ? wer[V.g] : 'v'; art(S, V); } }
  if (los.length >= T.MIN) for (const g of ['fuss', 'schuetzen', 'reiter']) nimm(los.filter(u => gattung(u) === g), treffen ? (g === 'fuss' && !A.neu && kann(S, 'reserve') ? 'r' : wer[g]) : 'v');
  const rest = los.filter(u => !u.vb && !u.o); if (rest.length && A.Z.length) S.cmd({ t: 'order', ids: rest.map(u => u.id), o: 'amove', x: A.fx, z: A.fz }); // zu wenige für ein Fähnlein: Sie laufen mit
}
// Nachsetzen: Reiter immer, das Fußvolk nur bei hitzigen Herren. Das lässt sich ausnutzen
function art(S, V) { const v = V.g === 'reiter' || (V.g === 'fuss' && S.tr.aggro >= D.HITZIG) ? 1 : 0; if (V.verf !== v) gib(S, V, 'verfolgen', { v }); }
// Wo das Vordertreffen steht. Mit Schützen gleich vor ihnen: Dann schießen sie sofort, und die feindlichen Schützen kommen an sie nicht heran
function stellung(A) {
  const { H, Vs, yaw, nah, cx, cz } = A, sx = sin(yaw), sz = cos(yaw), s = Vs.filter(V => V.g === 'schuetzen'), v = Vs.filter(V => H.rl[V.id] === 'v'), laengs = V => (V.mx - cx) * sx + (V.mz - cz) * sz, tief = v.length ? max(...v.map(V => (glieder(V.n, V.We) - 1) * V.gl)) : 0; let k = v.length ? max(...v.map(V => laengs(V) + tief / 2)) : 0;
  if (s.length && v.length) { k = clamp(s.reduce((a, V) => a + laengs(V), 0) / s.length + D.SCHUETZEN + tief, k - 3, max(k, nah - 8)); } H.x = cx + sx * k; H.z = cz + sz * k;
  const { w } = A.S;
  if (w && typeof w.hAt === 'function' && w.nav?.solid) {
    const baseH = w.hAt(H.x, H.z);
    let bestH = baseH, bx = H.x, bz = H.z;
    for (let dk = -6; dk <= 6; dk++) {
      if (!dk) continue;
      const tx = H.x + sx * dk, tz = H.z + sz * dk;
      if (!w.inside(tx, tz, 2) || w.nav.solid[w.idx(tx, tz)]) continue;
      if (A.L?.some(u => hyp(u.x - tx, u.z - tz) < 7)) continue;
      const th = w.hAt(tx, tz);
      if (th >= baseH + 0.6 && th > bestH + 0.01) { bestH = th; bx = tx; bz = tz; }
    }
    H.x = bx; H.z = bz;
  }
  H.yaw = yaw;
}

// ---------- Haltung ----------
function haltung(A, F) {
  const { S, H, g, Z, Vs, nah, q } = A, { w, tr } = S, setz = st => { if (H.st !== st) { H.st = st; H.t = w.t; H.wo = 0; if (st !== 'angriff') H.los = 0; } }; if (g.geht && H.st !== 'ab') return setz('ab'); if (!Z.length) return;
  const nackt = bloss(A); if (H.st === 'ab') { if (!g.geht && nackt) setz('angriff'); return; }
  const ab = D.AB.grund - D.AB.aggro * (tr.aggro - 0.5), wund = Vs.some(V => faul(V) || V.ph === 'sammelt' || !stark(V)); if (!g.haus && kann(S, 'zurueck') && q < ab && (wund || H.st === 'stand') && !nackt) return setz('ab');
  if (H.st !== 'stand') return; if (!kann(S, 'treffen')) return setz('angriff');
  const mut = D.MUT.grund - D.MUT.aggro * (tr.aggro - 0.5) - (A.rolle('f').length ? D.MUT.fluegel : 0), vorn = A.rolle('v'), fern = Vs.some(V => V.rw > 0 && V.n > 3), alt = w.t - H.t, reihe = vorn.every(V => V.ph !== 'marsch');
  if (Z.some(z => z.ph === 'flieht') && q > mut) return setz('angriff'); // sie laufen: hinterher
  if (q >= ab && A.lose) { setz('angriff'); H.los = 1; return; } // ein Haufen ohne Ordnung hat keine Flanke: alle geschlossen hinein
  if (vorn.some(V => V.ph === 'gedraenge')) { if (q >= mut) setz('angriff'); return; } // sie sind da: Wer steht, bleibt stehen, Flügel und Reserve arbeiten
  if (vorn.length && (vorn.every(V => V.spiess < D.SPIESS) || !Z.some(z => z.ross && z.ph !== 'flieht')) && min(...vorn.map(V => V.fd)) < D.GEGENSTOSS) return setz('angriff'); if (!vorn.length && !A.rolle('r').length) return setz('angriff');
  if (alt > D.GEDULD.grund + D.GEDULD.wait * tr.wait || (!fern && reihe && alt > 40)) { if (q >= mut || (q >= ab && !g.haus && alt > 300)) setz('angriff'); else if (!g.haus && kann(S, 'zurueck')) setz('ab'); else if (!g.haus) setz('angriff'); }
}

// Stehen in der Nähe nur Schützen ohne Deckung und ist noch ein gesundes Fähnlein da, das sie überlaufen kann? Dann geht niemand, denn im Abzug schießen sie ihm in den Rücken
function bloss(A) {
  const Z = A.Z.filter(z => z.ph !== 'flieht' && hyp(z.x, z.z, A.cx, A.cz) < D.BLOSS); return Z.length > 0 && Z.every(z => z.fern) && A.Vs.some(V => V.rw === 0 && stark(V) && !faul(V) && V.mo >= D.WIEDER && Z.every(z => V.n * 2 >= z.n));
}

// ---------- Die Treffen ----------
function vordertreffen(A) {
  const { S, H, Z } = A, L = A.rolle('v'), stand = H.st === 'stand'; if (!L.length) return; const rx = -cos(H.yaw), rz = sin(H.yaw);
  if (stand) { // eine Linie: nach Kopfzahl nebeneinander
    const lang = V => V.We * V.ab, s = L.slice().sort((a, b) => a.mx * rx + a.mz * rz - b.mx * rx - b.mz * rz || a.id - b.id); let m = -(s.reduce((a, V) => a + lang(V), 0) + (s.length - 1) * T.STELL.luecke) / 2;
    for (const V of s) { const k = m + lang(V) / 2; m += lang(V) + T.STELL.luecke; if (V.ph !== 'gedraenge' && V.ph !== 'sammelt') hin(S, V, H.x + rx * k, H.z + rz * k, H.yaw); } return;
  }
  const voll = new Map(); for (const V of L) {
    if (faul(V) || (V.ph === 'sammelt' && V.mo < D.WIEDER)) continue; if (V.q.length && V.ph !== 'gedraenge') continue; if (V.ph === 'gedraenge') { if (kann(S, 'abloesen') && V.mo < D.ABLOESEN && A.rolle('v').some(q => q !== V && q.ph === 'gedraenge' && q.mo > V.mo + 10)) { gib(S, V, 'zurueck', hinten(A, 4)); H.rl[V.id] = 'r'; H.zt[V.id] = S.w.t; } else if (V.bef === 'halten') { const z = naechster(V, Z); if (z) auf(S, V, z, 'vor'); } continue; }
    const z = naechster(V, Z, z => (voll.get(z.id) || 0) * 5 + (V.g === 'reiter' ? scheu(S, V, z) : 0)); if (!z) continue; voll.set(z.id, (voll.get(z.id) || 0) + 1);
    if (stark(V)) auf(S, V, z, V.spiess >= D.SPIESS && z.ross ? 'vor' : 'sturm'); else { const h = hinten(A, 2); hin(S, V, h.x, h.z, H.yaw, D.FOLGT); } // zerschlagen: hinter die Linie
  }
}
// Reiter machen um stehende Spieße einen Bogen, wenn der Herr es weiß
const wand = z => z.spiess >= D.SPIESS && z.ph !== 'flieht' && z.ph !== 'weicht';
const scheu = (S, V, z) => (kann(S, 'spiesse') && wand(z) && !(z.V && seite(z.V, V.mx, V.mz)) ? 20 : z.fern ? -8 : 0);
// Mitte des Vordertreffens und ein Ort so weit hinter seinem letzten Glied, seit Kacheln nach rechts
function front(A) {
  if (A.fr) return A.fr; let x = 0, z = 0, n = 0, tief = 0, yaw = A.H.yaw; const L = A.rolle('v').filter(V => V.ph !== 'flieht'), steht = A.H.st === 'stand' && !L.some(V => V.ph === 'gedraenge'); for (const V of L) { x += V.x * V.n; z += V.z * V.n; n += V.n; tief = max(tief, (glieder(V.n, V.We) - 1) * V.gl); } if (!n || steht) { x = steht ? A.H.x : A.cx; z = steht ? A.H.z : A.cz; } else { x /= n; z /= n; }
  if (A.H.st === 'angriff') yaw = atan2(A.fx - x, A.fz - z); return (A.fr = { x, z, yaw, tief, n });
}
function hinten(A, weit, seit = 0) { const f = front(A), k = f.tief + weit; return { x: f.x - sin(f.yaw) * k - cos(f.yaw) * seit, z: f.z - cos(f.yaw) * k + sin(f.yaw) * seit, yaw: f.yaw }; }
function schuetzen(A) {
  const { S, H, Z } = A, L = A.rolle('s'); L.forEach((V, i) => {
    if (faul(V) || V.ph === 'gedraenge' || V.ph === 'sammelt') return; const f = front(A), kern = [...A.rolle('v'), ...A.rolle('r'), ...A.rolle('f')].some(q => !faul(q) && stark(q)); if (!kern && (!f.n || (H.st === 'angriff' && A.q > 0.9))) { const z = naechster(V, Z); if (z) auf(S, V, z, 'vor'); return; } // kein Fußvolk mehr, das angreift: Sie gehen selbst auf Schussweite heran
    const h = hinten(A, D.SCHUETZEN, (i - (L.length - 1) / 2) * (V.We * V.ab + T.STELL.luecke)), weit = hyp(V.zx, V.zz, h.x, h.z), schiesst = V.fd < V.rw - 1; if (V.bef !== 'halten' || (weit > D.FOLGT && (!schiesst || weit > 9 || H.st === 'stand'))) hin(S, V, h.x, h.z, h.yaw);
  });
}
function reserve(A) {
  const { S, H, Z } = A, { w } = S, v = A.rolle('v'), R = D.RESERVE_AB; for (const V of A.rolle('r')) {
    const zweite = H.zweites === V.id && polen(S);
    if (zweite && (V.bef === 'sturm' || V.ph === 'gedraenge')) {
      // Im Anmarsch noch nicht in die Standlinie zurückrufen. Wer einmal gebunden ist, fehlt anderswo.
      if ((V.ph === 'marsch' || V.ph === 'anlauf') && V.zg && V.err && Z.some(z => z.id === V.zg && !faul(z))) continue;
      H.rl[V.id] = 'v'; delete H.zweites; continue;
    }
    if (faul(V) || V.ph === 'gedraenge' || (V.ph === 'sammelt' && V.mo < D.WIEDER) || w.t - (H.zt[V.id] || -999) < 100) continue; let z = null;
    const not = v.find(q => faul(q) || (q.ph === 'gedraenge' && q.mo < R.moral)), s = A.rolle('s').find(q => q.ph === 'gedraenge'), in_flanke = Z.find(z => z.ph !== 'gedraenge' && z.ph !== 'flieht' && v.some(q => q.ph === 'gedraenge' && hyp(z.x, z.z, q.mx, q.mz) < R.flanke && seite(q, z.x, z.z)));
    if (in_flanke) z = in_flanke; else if (not) z = naechster(not, Z); else if (s) z = naechster(s, Z); else if (v.some(q => q.ph === 'gedraenge' && w.t - q.pt > R.zeit) || !v.some(q => !faul(q) && stark(q))) z = naechster(V, Z); // vorn steht es lange auf der Kippe, oder vorn ist niemand mehr
    if (zweite && stark(V)) {
      z = entsatz(A, V, v, z);
      if (z) auf(S, V, z);
      else {
        const h = sammelpunkt(A, V, v, front(A));
        if (h) hin(S, V, h.x, h.z, h.yaw, A.neu ? T.STELL.luecke : D.FOLGT);
      }
      continue;
    }
    if (z && stark(V)) { if (kann(S, 'flanke') && z.ph === 'gedraenge' ? umfassen(S, V, z, Z) : auf(S, V, z)) H.rl[V.id] = 'v'; } else { const h = hinten(A, D.RESERVE.weit + (A.rolle('s').length ? D.SCHUETZEN : 0)); if (V.bef !== 'halten' || hyp(V.zx, V.zz, h.x, h.z) > D.FOLGT) hin(S, V, h.x, h.z, h.yaw); }
  }
}
// Der schnellste freie Verband: Er wartet neben der eigenen Linie, bis der Feind vorn gebunden ist, geht dann neben dessen Flügel und fällt hinein
function fluegel(A) {
  const { S, H, Z } = A, { w } = S, U = D.UMGEHEN, vorn = A.rolle('v').some(V => !faul(V)), seit = max(...A.rolle('v').map(V => (V.ph === 'gedraenge' ? w.t - V.pt : -1)), -1), B = Z.filter(z => !z.fern && z.ph !== 'flieht'), dran = z => z.ph === 'gedraenge' || A.rolle('v').some(V => hyp(V.mx, V.mz, z.x, z.z) < U.vor), ran = seit > U.warten || (B.some(dran) && summe(B.filter(dran)) >= summe(B) * U.gebunden); if (ran) H.los = 1; for (const V of A.rolle('f')) {
    if (V === A.ritt || faul(V) || (V.ph === 'sammelt' && V.mo < D.WIEDER) || scheinflucht(A, V) || (V.q.length && V.ph !== 'gedraenge')) continue;
    if (V.ph === 'gedraenge') { if (V.bef === 'halten') { const z = naechster(V, Z); if (z) auf(S, V, z); } continue; }
    if (!stark(V)) { const h = hinten(A, D.RESERVE.weit); hin(S, V, h.x, h.z, h.yaw, D.FOLGT); continue; }
    const z = naechster(V, Z, z => (z.ph === 'gedraenge' ? -8 : 0) + (z.fern ? -4 : 0)); if (!z) continue;
    if (vorn && z.ph !== 'flieht' && z.ph !== 'weicht' && (!H.los || (V.g === 'reiter' && z.ph !== 'gedraenge' && wand(z) && kann(S, 'spiesse')))) { // solange sein Haupthaufen noch frei ist, geriete der Flügel selbst in die Zange. Reiter warten auch später, bis die Spieße vorn gebunden sind
      const h = hinten(A, 1, seitlich(A, V) * (breit(A) + V.We * V.ab / 2 + U.seit)); hin(S, V, h.x, h.z, h.yaw, 2.5); continue; }
    umfassen(S, V, z, Z);
  }
}
// In die Flanke von z: über einen Punkt neben seinem Flügel, auf der freien Seite. Steht der Verband schon dort, flieht der Feind oder sind es Schützen ohne Spieße, geht es gerade hinein
function umfassen(S, V, z, Z) {
  if (!z.V || z.ph === 'flieht' || z.ph === 'weicht' || (z.fern && z.ph !== 'gedraenge')) return auf(S, V, z); const U = D.UMGEHEN, ross = V.g === 'reiter' && wand(z) && kann(S, 'spiesse'), hi = ross ? U.hinter : 0, sx = sin(z.yaw), sz = cos(z.yaw), ort = s => [z.x - sz * (z.breit + U.neben) * s - sx * hi, z.z + sx * (z.breit + U.neben) * s - sz * hi], eng = s => { const [x, y] = ort(s); return Z.filter(q => q !== z && q.ph !== 'flieht' && hyp(q.x, q.z, x, y) < U.frei).length * 12 + hyp(V.x, V.z, x, y) + (begehbar(S, x, y) ? 0 : 30); };
  const s = eng(1) <= eng(-1) ? 1 : -1, [x, y] = ort(s); if (hyp(V.x, V.z, x, y) < U.nah || (ross ? seite(z.V, V.mx, V.mz) && z.ph === 'gedraenge' : abs(sin(atan2(V.mx - z.x, V.mz - z.z) - z.yaw)) > U.schon) && hyp(V.mx, V.mz, z.x, z.z) < z.breit + 9) return auf(S, V, z); if (!gib(S, V, 'halten', { x, z: y, yaw: atan2(z.x - x, z.z - y) })) return false; return gib(S, V, 'sturm', { tg: z.id, q: 1 });
}
const begehbar = (S, x, z) => S.w.inside(x, z, 2) && !S.w.nav.solid[S.w.idx(x, z)];
const summe = Z => Z.reduce((a, z) => a + z.k, 0), breit = A => A.rolle('v').reduce((a, V) => a + V.We * V.ab, 0) / 2, seitlich = (A, V) => sign((V.mx - A.H.x) * -cos(A.H.yaw) + (V.mz - A.H.z) * sin(A.H.yaw)) || 1;

// Bei der Scheinflucht wird der Gegenstoß erst am Wendepunkt befohlen.
// Kein Sturm in die Kette: Er würde auch gegen eine stehen gebliebene Reihe losgehen.
function freieBahn(w, V, x, z) {
  // Mitte und beide Außenreihen prüfen. Flaches Wasser bleibt begehbar und bremst wie bisher.
  const d = hyp(V.x, V.z, x, z) || 1, breit = (V.We - 1) * V.ab / 2;
  for (const k of [0, breit, -breit]) {
    const dx = (z - V.z) * k / d, dz = (V.x - x) * k / d;
    const von = w.idx(V.x + dx, V.z + dz);
    if (!w.inside(V.x + dx, V.z + dz, 1) || !w.inside(x + dx, z + dz, 2) || w.nav.solid[von] ||
        !w.nav.clear(von, w.idx(x + dx, z + dz), V.pl, Infinity)) return false;
  }
  return true;
}
const sichtbar = (w, V, u) => !u.rm && hyp(u.x, u.z, V.x, V.z) < T.SICHT &&
  (!UNITS[u.u].stealth || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST || w.t - (u.sT || -99) < 40);
function bereit(A, V, z) {
  const { w, B } = A.S;
  return z && !z.ross && !faul(z) && !V.q.length && !V.hin && !V.wart && !V.oben &&
    !(A.g.haus && B.alarm > w.t) && stark(V) && V.mo >= D.SCHEINFLUCHT.moral &&
    V.err && hyp(V.x, V.z, z.x, z.z) < T.SICHT && freieBahn(w, V, z.x, z.z) &&
    A.L.some(u => (u.vb || u.id) === z.id && sichtbar(w, V, u));
}
function scheinflucht(A, V) {
  const { S, H, Z } = A, { w } = S, C = D.SCHEINFLUCHT;
  if (H.finte || V.g !== 'reiter' || V.ph !== 'gedraenge' || w.t - V.kt >= T.KONTAKT ||
      w.t - V.pt < C.nach || w.t - (H.sf ?? -Infinity) < C.sperre) return false;
  const b = brauch(w, V.pl, 'scheinflucht');
  const ls = leute(w, V);
  const leicht = ls.length > 0 && ls.filter(u => u.u === 'lightcav').length * 2 > ls.length;
  if (!b && !leicht) return false;
  const weit = b ? b.weit : 12;
  const ziel = V.geg ? Z.find(q => q.id === V.geg) : naechster(V, Z);
  if (!bereit(A, V, ziel)) return false;
  const l = hyp(V.mx, V.mz, ziel.x, ziel.z);
  if (!l) return false;
  const dx = (V.mx - ziel.x) / l, dz = (V.mz - ziel.z) / l;
  const x = V.mx + dx * weit, z = V.mz + dz * weit;
  if (!freieBahn(w, V, x, z) || A.L.some(u => {
    const a = u.x - V.mx, c = u.z - V.mz, hinten = a * dx + c * dz;
    return hinten > T.NAHKAMPF && hinten <= weit && abs(a * dz - c * dx) < V.We * V.ab / 2 && sichtbar(w, V, u);
  })) return false;
  if (!gib(S, V, 'zurueck', { x, z })) return false;
  // d misst den Abstand des Gegners zum Wendepunkt, später zum anreitenden Flügel.
  H.finte = { vb: V.id, tg: ziel.id, x, z, d: l + weit, t: w.t };
  return true;
}

// Nur dieser Flügel behält den Gegenritt, solange er zum selben Gegner aufschließt.
function wende(A, V) {
  const { S, H, Z } = A, { w } = S, f = H.finte;
  if (V.q.length || V.ph === 'gedraenge' || V.ph === 'flieht') return false;
  const z = Z.find(q => q.id === f.tg), d = z && hyp(V.x, V.z, z.x, z.z);
  const frei = bereit(A, V, z);
  if (!f.ritt && V.bef === 'zurueck' && V.ph === 'weicht') return frei && freieBahn(w, V, f.x, f.z);
  if (w.t - V.kt < T.KONTAKT) return false;
  const geordnet = frei && !V.st && V.zh >= T.WARTEN.ab && (V.ph !== 'sammelt' || V.mo >= D.WIEDER);
  if (f.ritt) {
    if (V.bef !== 'sturm' || (V.zg && V.zg !== f.tg) || (V.ph !== 'marsch' && V.ph !== 'anlauf')) return false;
    if (geordnet && V.zg && d < f.d) { f.d = d; return true; }
    gib(S, V, 'halten');
    return false;
  }
  if (V.bef !== 'zurueck' || !geordnet || hyp(V.x, V.z, f.x, f.z) > T.RUHE.stand) return false;
  // Erst jenseits der Nahkampfreichweite zählt der Vorstoß. Auch ein
  // misslungener Köder kostet den Versuch, sobald der Haltebefehl ankommt.
  const folgt = d < f.d - T.NAHKAMPF && (!z.V || z.ph === 'marsch' || z.ph === 'anlauf');
  const sturm = folgt && V.fd > T.ANLAUF.min && !wand(z);
  const angenommen = sturm ? auf(S, V, z) : gib(S, V, 'halten');
  if (!angenommen) return false;
  H.sf = f.t;
  if (sturm) { f.ritt = 1; f.d = d; }
  return sturm;
}

// ---------- Abzug ----------
// Wer noch Luft hat, geht im Schritt. Wer den Feind am Hals hat, weicht mit dem Gesicht zu ihm. Danach neu rechnen: noch einmal, oder nach Hause
function abzug(A, F) {
  const { S, H, g, Vs, Z, nah, q, cx, cz, fx, fz } = A, { w } = S, C = D.ABZUG;
  if (w.t - H.t > C.min && nah > C.frei) {
    const mo = Vs.reduce((a, V) => a + V.mo * V.n, 0) / Vs.reduce((a, V) => a + V.n, 0); if (!g.geht && Z.length && q >= C.wieder && mo > D.WIEDER) { H.st = 'stand'; H.t = w.t; stellung(A); return; }
    if (g.k !== 'feld') { // ai-war.js rechnet Feldzug und Trupp mit diesem Sollwert als gescheitert und führt die Leute heim
      const v = value(A.us) * 1.05; if (g.zug) g.zug.v0 = max(g.zug.v0, v / S.L.keep); if (g.trupp) g.trupp.v = max(g.trupp.v, v / 0.45); F.R[g.k] = w.t + C.ruhe; delete F.H[g.k]; return;
    }
  }
  let dx = cx - fx, dz = cz - fz; if (g.heim && hyp(cx, cz, g.heim[0], g.heim[1]) > 12) { const l = hyp(dx, dz, 0, 0) || 1, a = g.heim[0] - cx, b = g.heim[1] - cz, m = hyp(a, b, 0, 0) || 1; dx = dx / l + a / m; dz = dz / l + b / m; if (hyp(dx, dz, 0, 0) < 0.3) { dx = cx - fx; dz = cz - fz; } } const l = hyp(dx, dz, 0, 0) || 1;
  if (!H.wo || hyp(cx, cz, H.x, H.z) < 6) { H.x = clamp(cx + dx / l * C.weit, 4, w.N - 5); H.z = clamp(cz + dz / l * C.weit, 4, w.N - 5); H.yaw = atan2(fx - H.x, fz - H.z); H.wo = 1; }
  const rx = -cos(H.yaw), rz = sin(H.yaw); Vs.forEach((V, i) => { if (V.ph === 'flieht') return; const s = (i - (Vs.length - 1) / 2) * 7, x = H.x + rx * s, z = H.z + rz * s; if (V.fd < 6 && V.g !== 'reiter') { if (V.bef !== 'zurueck' && V.ph !== 'weicht') gib(S, V, 'zurueck', { x, z }); } else if (V.ph !== 'weicht' || V.fd > 10) { if (!(V.bef === 'halten' && hyp(V.zx, V.zz, x, z) < 5)) gib(S, V, 'halten', { x, z, yaw: H.yaw }); } });
}

// Nur der Feldherr, ohne Burg und Wirtschaft: für Feldschlachten in Prüfungen und Szenen (p.ai.feld in js/sim/ai.js)
export function feldschlacht(w, p) { p.brain ||= {}; feldherr(new View(w, p)); }
