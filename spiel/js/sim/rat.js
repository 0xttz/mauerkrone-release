// Rat zur Lage: sagt dem Burgherrn rechtzeitig, was die Stimmung drückt, was gerade weggefallen ist und was das Volk bald verlangt.
//   drueckt(w, p, L)          was am stärksten auf die Stimmung drückt: { id, … } oder null. Für die Leiste, die Meldung und die Beraterin
//   fehlt(w, p, L)            was am meisten brächte, wenn nichts Einzelnes drückt: Schlüssel eines Satzes der Beraterin oder null
//   woche(w, p, L, alt, sum)  einmal je Woche aus people.js, weekly(): schickt die Meldungen. L = Posten der Stimmung, alt = Stimmung davor, sum = Wochensumme
//   counsel(w, pl, stumm)     dringendster Rat: { who, key, lvl, txt } oder null. Rein lesend. stumm(key, lvl) = wahr überspringt einen Rat, dann kommt die nächste Sorge dran. Wer gerade fehlt (Flagge ohne:beraterin, js/sim/wende.js), rät nichts
//   gespraech()               Gedächtnis eines Ratgebers;  frag(w, pl, G) holt den nächsten Rat, lässt Pausen und wiederholt sich nicht. Gehört der Oberfläche, nicht dem Spielstand
// Gedächtnis je Burg, alles im Spielstand: p.sorge = { hoch: höchste Stimmung seit der letzten Warnung, sinkt: Wochen mit starkem Fall, bier, segen: höchste Punkte seit der letzten Meldung, tisch: Speisearten der Vorwoche, z: { was: wann zuletzt gesagt } }
import { FOODS } from '../data/goods.js';
import { BLD } from '../data/buildings.js';
import { line } from '../data/lines.js';
import * as BAL from '../data/balance.js';
import { zuWeit } from './wege.js';

const { max, round, hypot } = Math, wert = (L, id) => L.find(f => f.id === id)?.v || 0;

// Was in der Hand des Burgherrn liegt. Unrat und Ratten zählen zusammen, die Zahlen braucht der Rat dazu (texts.js, abhilfe)
const LASTEN = ['food', 'tax', 'crowd', 'regime', 'want', 'waste', 'crime', 'sick'];
export function drueckt(w, p, L) {
  let id = null, last = -1.5; for (const k of LASTEN) { const x = wert(L, k) + (k === 'waste' ? wert(L, 'rats') : 0); if (x < last) { last = x; id = k; } }
  if (!id) { last = -0.5; for (const f of L) if (f.v < last) { last = f.v; id = f.id; } if (id === 'rats') id = 'waste'; } // nichts sticht heraus: dann der größte unter den kleinen, auch Ansprüche und Trauer
  return id === 'waste' ? { id, unrat: wert(L, 'waste'), ratten: wert(L, 'rats'), leute: p.people, haus: w.count(p.id, 'nightman'), raeumer: w.staffed(p.id, 'nightman'), faenger: w.staffed(p.id, 'ratter') } : id && { id };
}
export function fehlt(w, p, L) { const zu = t => p.locked?.includes(t), v = id => wert(L, id); return v('variety') < 3 ? 'eintopf' : v('ale') < 3 && !zu('inn') && !zu('brewery') ? 'bier' : v('faith') < 2 && !zu('chapel') ? 'segen' : v('decor') < 2 && !zu('garden') ? 'zierrat' : null; }

// ---------- Meldungen, einmal je Woche ----------
export function woche(w, p, L, alt, sum) {
  if (w.opt.vorrat && p.id === 0) return; // eingeschlossen: hier zählt der Mut (js/sim/besatzung.js)
  const R = BAL.SORGE, W = BAL.WEEK, S = (p.sorge ||= { hoch: alt, sinkt: 0, bier: 0, segen: 0, tisch: [], z: {} }), Z = S.z, ruht = (k, n) => w.t - (Z[k] ?? -1e9) < n * W, sag = (id, lvl, a) => w.msg(p.id, id, lvl, undefined, undefined, a);
  // Früh warnen, solange sich noch etwas tun lässt: beim zweiten starken Fall oder wenn sich viele kleine summieren
  S.hoch = max(S.hoch, p.pop); S.sinkt = sum >= 0 ? 0 : S.sinkt + (sum < -3 ? 1 : 0); const faellt = sum < 0 && (S.sinkt === 2 || S.hoch - p.pop >= R.fall) && !ruht('fall', R.ruhe);
  if (alt >= BAL.POP_TIP && p.pop < BAL.POP_TIP) { sag('popLow', 3, drueckt(w, p, L)); S.hoch = p.pop; Z.fall = w.t; } else if (faellt) { sag('popFalling', 2, drueckt(w, p, L)); S.hoch = p.pop; Z.fall = w.t; }
  if (p.ai || w.flags.pr) return; // Gegner lesen keine Post, und die Kapitel in Preußen haben ihre eigene
  // Was weggefallen ist: eine Speiseart, das Bier, der Segen
  const tisch = FOODS.filter(g => p.goods[g] >= 1), stufe = n => BAL.VARIETY[Math.min(n, BAL.VARIETY.length - 1)], weg = S.tisch.filter(g => !tisch.includes(g) && !ruht('s:' + g, R.wieder)), arm = tisch.length && stufe(tisch.length) < stufe(S.tisch.length); S.tisch = tisch; S.bier = max(S.bier, wert(L, 'ale')); S.segen = max(S.segen, wert(L, 'faith')); if (p.people < R.leute) return;
  if (arm && weg.length) { for (const g of weg) Z['s:' + g] = w.t; return sag('speiseWeg', 1, { weg, n: tisch.length }); }
  if (S.bier - wert(L, 'ale') >= 2 && !ruht('bier', R.wieder)) { S.bier = wert(L, 'ale'); Z.bier = w.t; const H = w.blds.filter(b => b.pl === p.id && b.t === 'inn' && b.prog >= 1), satt = H.some(b => b.ale >= 1) || p.cov.ale * p.people >= H.length * BAL.INN_COVERS * 0.9; return sag('bierWeg', 1, { p: round(p.cov.ale * 100), grund: !H.length ? 'haus' : !H.some(b => b.ws.length) ? 'wirt' : satt ? 'mehr' : p.goods.ale >= 1 && H.some(b => zuWeit(w, b)) ? 'weg' : 'leer' }); }
  if (S.segen - wert(L, 'faith') >= 2 && !ruht('segen', R.wieder)) { S.segen = wert(L, 'faith'); Z.segen = w.t; return sag('segenWeg', 1, { p: round(p.cov.faith * 100), da: w.blds.some(b => b.pl === p.id && b.prog >= 1 && BLD[b.t].faith && b.ws?.length) /* auch Kapellenzelt und Kloster haben einen Priester */ }); }
  // Was kommt: Eine wachsende Stadt will mehr. Je einmal
  if (w.t < 5 * W) return; if (wert(L, 'claims') < 0 && Z.claims === undefined) { Z.claims = w.t; return sag('ansprueche', 1, p.people); }
  for (const [n, t] of BAL.FAITH_WANTS) if (p.people >= n - R.vorher && Z[t] === undefined && !p.locked?.includes(t)) { Z[t] = w.t; if (!w.count(p.id, t, true) && !(t === 'church' && w.count(p.id, 'minster', true))) return sag('wunsch', 1, { t, n, da: p.people >= n, rang: p.rank < (BLD[t].rank || 1) ? BLD[t].rank : 0 }); }
}

// ---------- Beraterin und Burgwart ----------
const SATZ = { tax: 'abgaben', crowd: 'betten', regime: 'strenge', crime: 'dieb', sick: 'fieber', 'ev:dead': 'trauer' };
function grund(w, p, weeks) { // Satz zur größten Last. Wachsen nur die Ansprüche, hilft, was noch fehlt
  const L = p.popList || [], d = drueckt(w, p, L); if (!d || d.id === 'claims') return fehlt(w, p, L);
  return d.id === 'waste' ? (d.unrat < -1 || !d.ratten ? 'unrat' : 'ratten') : d.id === 'food' ? (weeks > 3 ? 'rationen' : 'knapp') : d.id === 'want' ? (w.count(p.id, 'church') ? 'muenster' : 'kirche') : SATZ[d.id] || null;
}
// Die Reihenfolge ist die Dringlichkeit. Wer fragt, bekommt eine Sorge nach der anderen und hört auf, sobald eine passt
function* raete(w, pl) {
  const p = w.pl[pl], B = 'beraterin', U = 'burgwart';
  const N = max(1, p.people), food = FOODS.reduce((a, g) => a + p.goods[g], 0), use = BAL.RATIONS[p.ration].use * N, weeks = use ? food / use : 99, n = { burn: 0, mil: 0, foe: 0, wall: 0, top: 0, up: 0, inn: 0, gates: 0 }, age = w.t > 5 * BAL.WEEK, T = w.time();
  for (const b of w.blds) if (b.pl === pl) { if (b.burn > 0) n.burn++; if (b.gate) n.gates++; if (b.t === 'stairs' || (b.gate && b.t !== 'gateWood') || /^t(urret|ower)/.test(b.t)) n.up++; }
  const k = w.bld(p.keep); for (const u of w.units) if (u.mil && u.hp > 0) { if (u.pl === pl) { if (u.u !== 'lord') n.mil++; } else if (k && w.foe(u.pl, pl) && u.u !== 'wolf' && hypot(u.x - k.cx, u.z - k.cz) < 40) n.foe++; }
  for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === pl) { n.wall++; if (w.wk[i] > 1) n.top++; }
  const lord = w.unit(p.lordId), ruh = !w.opt.peace || w.t > w.opt.peace * 0.5, feind = w.pl.some(q => q.alive && w.foe(q.id, pl)) || w.blds.some(b => b.t === 'camp');
  if (lord && lord.hp < lord.mhp * 0.45) yield [U, k && hypot(lord.x - k.cx, lord.z - k.cz) > 45 ? 'fern' : 'verletzt', 3]; if (n.burn) yield [B, 'feuer', 3]; if (n.foe > 3) yield [U, w.t - (p.seen.alarm ?? -999) < 200 ? 'attack' : 'welle', 3]; if (weeks < 1 && N > 6) yield [B, 'hunger', 3];
  // Das Feldheer und die Angreifer vor der Mauer brauchen die Warnungen oben, aber keinen Burgrat.
  const id = w.mission?.id;
  if (!p.keep && pl === 0 && (id === 'field' || id === 'm15' || !!w.mission?.feld || id?.startsWith('sturm-a-'))) return;
  if (p.rank < p.maxRank && p.rank < BAL.RANKS.length && p.honour >= BAL.RANKS[p.rank].need - BAL.RANKS[p.rank - 1].need) yield [B, 'ehre', 1]; // vor den Klagen, sonst erfährt man bei schlechter Laune nie, dass man aufsteigen darf
  // Woran es liegt, zuerst. Und nicht erst, wenn schon gepackt wird
  const g = age && (p.pop < BAL.POP_TIP || p.popSum < -0.4) ? grund(w, p, weeks) : null; if (age && p.pop < BAL.POP_TIP) { if (g) yield [B, g, 2]; yield [B, 'stimmung', 2]; } if (weeks < 3 && N > 6) yield [B, 'knapp', 2]; if (g && p.pop < 80) yield [B, g, p.pop < 62 ? 2 : 1];
  let rats = 0, waste = 0; for (const q of w.rats) if (q.pl === pl) rats++; for (const q of w.waste) if (q.pl === pl) waste++; const da = (t, mit, ohne) => (w.staffed(pl, t) ? mit : ohne); // wer schon jemanden dafür hat, wird später gemahnt
  if (p.sick > da('healer', 3, 1)) yield [B, 'fieber', 2]; if (rats > da('ratter', 6, 1)) yield [B, 'ratten', 2]; if (p.thieves > da('guardhouse', 1, 0)) yield [B, 'dieb', 2]; if (waste > da('nightman', 7, 3)) yield [B, 'unrat', 2]; if (!age) return;
  if (p.goods.wood < 8) yield [B, 'holz', 2]; if (p.people > p.homes || (p.people === p.homes && p.idle < 2)) yield [B, 'betten', 1]; if (feind && ruh && !n.mil) yield [U, 'truppen', 2]; if (feind && ruh && n.wall < 12) yield [U, 'mauerlos', 1]; if (n.top > 14 && !n.up) yield [U, 'treppe', 1]; if (feind && n.wall >= 12 && w.mission?.goals?.some(g => g.k === 'closed' && !g.done)) yield [U, 'offen', 1];
  if (T.season === 2 && weeks < 16 && T.month === 7) yield [B, 'herbst', 1]; if (p.idle === 0) yield [B, 'leute', 1];
  const wl = (k, g) => w.stores(pl, k).length && w.room(pl, g) < 1; if (wl('stock', 'wood') || wl('stock', 'stone')) yield [B, 'voll', 1]; if (wl('food', 'bread')) yield [B, 'speicher', 1]; if (p.gold < 40) yield [B, 'gold', 1]; if (!w.count(pl, 'market', true) && w.t > 4000 && !p.locked?.includes('market')) yield [B, 'markt', 1];
  if (w.sites.some(id => w.bld(id)?.pl === -1) && n.mil > 5) yield [B, 'weiler', 1]; if (p.gold > 6000) yield [B, 'reich', 0]; if (p.pop > 85) yield [B, 'froh', 0]; yield [(w.t / BAL.WEEK | 0) % 5 < 3 ? B : U, 'idle', 0];
}
export function counsel(w, pl = 0, stumm) {
  const p = w.pl[pl]; if (!p?.alive) return null; const r = ((w.t * 7919 + p.people * 31) % 997) / 997; for (const [who, key, lvl] of raete(w, pl)) if (!w.flags['ohne:' + who] && !stumm?.(key, lvl)) return { who, key, lvl, txt: line(who, key, r) }; return null;
}
export const gespraech = () => ({ t: -1e9, z: {} });
export function frag(w, pl, G) { // Wer einen Rat nicht befolgt, hört ihn immer seltener. Bei Gefahr und beim Plaudern gilt das nicht
  if (G.fehde >= 0 && w.t - G.fehde < 600) { G.fehde = -1; (G.z.welle ||= { n: 0 }).t = G.t = w.t; return { who: 'burgwart', key: 'welle', lvl: 3, txt: line('burgwart', 'welle', 0.5) }; } // Fehde angesagt: was jetzt zu tun ist, solange noch Zeit dafür ist
  const P = l => BAL.RAT_PAUSE[l] * BAL.WEEK, r = counsel(w, pl, (k, l) => { const z = G.z[k]; return w.t - G.t < P(l) || (z && w.t - z.t < P(l) * (l ? 3 : 1) * (l === 1 || l === 2 ? 2 ** Math.min(4, z.n - 1) : 1)); });
  if (r) { const z = (G.z[r.key] ||= { n: 0 }); z.n++; z.t = G.t = w.t; } return r;
}
