// Belagerte Besatzung (Marienburg-Kampagne): tägliche Kost, Hunger, Ruhr, Mut und die Danziger Schiffskinder, die den Rückruf überhören.
// Aktiv nur, wenn eine Mission es will: opt.tagebuch (Datum), opt.vorrat (Kost, Ruhr, Mut), opt.schiffskinder: 'axeman' (alle Truppen dieser Art sind Seeleute), opt.mut (Mut zu Beginn).
// Zustand nur in w.flags.bes und an den Figuren (u.sk = Schiffskind, u.tb = hört gerade nicht, u.kr = auf dem Weg in die Firmarie). Reines JSON, Zufall nur über w.rng.
//   w.cmd({ t: 'ration', pl, n })  0 voll, 1 halb, 2 Roggenbrei      w.cmd({ t: 'sold', pl, n })  n Gold je Kopf austeilen
import { UNITS } from '../data/units.js';
import { FOODS } from '../data/goods.js';
import { KAL, stand, tagNr, speise } from '../data/preussen/kalender.js';
import { RATION, BESATZUNG, MUT, SCHIFF, BRAND, KAHN, BETT, HELFER } from '../data/preussen/werte.js';
import { MELD, wahl } from '../data/preussen/texte.js';
import { hyp, pack, unpack } from './unit.js';
import { orderUnits } from './army.js';

const { min, max, round, ceil } = Math, kl = (v, a, b) => max(a, min(b, v)), ICH = 0, HILF = new Set(['lord', 'hound', 'engineer']);
export const hatBesatzung = w => !!w.opt.vorrat;
export const aktiv = w => !!(w.opt.tagebuch || w.opt.vorrat || w.opt.schiffskinder || w.flags.bes);
export const werte = w => (typeof w.opt.vorrat === 'object' && w.opt.vorrat ? { ...BESATZUNG, ...w.opt.vorrat } : BESATZUNG);
export const heute = (w, t = w.t) => stand(w.opt.tagebuch || KAL, t);
const leererTag = () => ({ tot: 0, ruhr: 0, fort: 0, neu: 0, ausf: 0, gut: 0, br: 0, feind: 0 });
export function zustand(w) { return w.flags.bes ||= { v: 1, mut: w.opt.mut ?? werte(w).mut, ration: 0, hunger: 0, kf: 1, ruhr: 0, krank: [], gang: [], tage: [], heute: leererTag(), log: [], tot: [], i: heute(w).i, ass: -1, nacht: -1, fort: 0, genesen: 0, gestorben: 0, gefallen: 0, ausf: 0, gut: 0, br: 0, brT: w.t, k0: w.pl[ICH]?.stats.killed || 0, sk0: 0, skTot: 0, mann0: 0, satt: 1 }; }
const melde = (w, id, lvl, txt, x, z, bild) => w.emit('msg', { pl: ICH, id: 'pr:' + id, lvl, x, z, txt, bild });
const truppe = (w, alle) => w.units.filter(u => u.pl === ICH && u.mil && u.hp > 0 && !u.rm && !UNITS[u.u].engine && u.u !== 'hound' && (alle || u.u !== 'lord'));
export const vorrat = p => FOODS.reduce((a, g) => a + p.goods[g], 0);

// ---------- Mut ----------
export function mut(w, n, grund = '') { const S = zustand(w), alt = S.mut; S.mut = kl(S.mut + n, 0, 100); const d = S.mut - alt; if (!d || !grund) return; const e = S.log.find(q => q[0] === S.i && q[2] === grund); if (e) e[1] = round((e[1] + d) * 10) / 10; else { S.log.push([S.i, round(d * 10) / 10, grund]); if (S.log.length > 60) S.log.shift(); } }

// ---------- Kost ----------
// Wie viel braucht die Burg am Tag, wie viele Tage reicht es?
export function bedarf(w, n = zustand(w).ration) { const W = werte(w), p = w.pl[ICH], S = zustand(w), koepfe = truppe(w, 1).length + S.krank.length + (W.volk ? p.people : 0), je = koepfe * W.portion * RATION[n].menge, da = vorrat(p) + (RATION[n].korn ? (p.goods.wheat + p.goods.flour) * W.kornwert : 0); return { koepfe, je, da, tage: je > 0 ? da / je : Infinity }; }
function mahl(w, p, S, W, h) {
  const R = RATION[S.ration], sp = speise(h), G = p.goods, soll = bedarf(w).je; let rest = soll; const nimm = (g, wert = 1) => { const v = min(G[g], rest / wert); if (v > 0) { G[g] = G[g] - v < 1e-4 ? 0 : G[g] - v; rest -= v * wert; } };
  if (R.korn) { nimm('wheat', W.kornwert); nimm('flour', W.kornwert); nimm('bread'); }
  for (const art of [FOODS.filter(g => g !== 'meat' || sp.fleisch), ['meat']]) { let av = art.filter(g => G[g] > 0); while (rest > 1e-4 && av.length) { const k = rest / av.length; for (const g of av) { const v = min(G[g], k); G[g] -= v; if (G[g] < 1e-4) G[g] = 0; rest -= v; } av = av.filter(g => G[g] > 0); } } // ist sonst nichts da, wird auch freitags Fleisch gegessen
  const satt = S.satt = soll > 0 ? R.satt * max(0, 1 - rest / soll) : 1, alt = S.hunger, tief = rest > soll * 0.1 ? 20 : max(alt - W.erholt, R.grenze || 0); S.hunger = satt >= 0.9 ? max(0, alt - W.erholt) : min(tief, alt + (0.9 - satt) * W.hunger);
  const kf = 1 - min(W.schwachMax, max(0, S.hunger - W.knapp) * W.schwach), L = truppe(w); if (kf !== S.kf) { p.mods.atk *= kf / S.kf; S.kf = kf; } // schwache Arme, weniger Ausdauer
  for (const u of L) { const m = round(UNITS[u.u].hp * kf); if (u.mhp !== m) { u.mhp = m; u.hp = min(u.hp, m); } }
  if (alt < W.knapp && S.hunger >= W.knapp) melde(w, 'schwach', 2, MELD.schwach, p.sx, p.sz, 'nahrung'); if (S.hunger > 2 && satt < 0.9) mut(w, max(MUT.hungerMax, S.hunger * MUT.hungertag), 'Hunger'); else if (satt >= 0.9 && S.mut < W.ruhepunkt) mut(w, MUT.satt, 'Satte Bäuche');
  if (S.hunger > W.hungertod) for (const u of L) if (w.rng.chance(W.hungertodP)) stirbt(w, S, u);
  const b = bedarf(w); if (soll > 0) { if (rest > soll * 0.5) melde(w, 'leer', 3, MELD.leer, p.sx, p.sz, 'nahrung'); else if (b.tage < 4) melde(w, 'knapp', 2, MELD.knapp(b.tage), p.sx, p.sz, 'nahrung'); }
  if (W.messe && sp.feiertag) { mut(w, h.wti === 6 ? MUT.messe : MUT.feiertag, h.wti === 6 ? 'Sonntagsmesse' : sp.fest.n); w.sfx('bell_church', p.sx, p.sz); }
  krankheit(w, p, S, W, h, L);
}

// ---------- Ruhr und Firmarie ----------
const FIRMARIE = ['mb_westfluegel', 'healer', 'keep'];
export function firmarie(w) { for (const t of FIRMARIE) { const b = w.blds.find(b => b.pl === ICH && b.t === t && b.prog >= 1); if (b) { const [x, z] = w.door(b), n = w.nav.nearest(x, z, ICH, -1, 12); return n < 0 ? [x, z] : [n % w.N + 0.5, ((n / w.N) | 0) + 0.5]; } } const p = w.pl[ICH]; return [p.sx, p.sz + 6]; }
export const imBett = (w, art) => { const S = w.flags.bes; if (!S) return 0; let n = 0; for (const k of S.krank) if (!art || [].concat(art).includes(k.u.u)) n++; return n; };
function buche(S, u, wie) { S.tot.push([u.id, u.u, u.sk ? 1 : 0, S.i, wie, ...(u.nam ? [u.nam] : [])]); if (S.tot.length > 600) S.tot.shift(); if (u.sk) S.skTot++; }
function amBett(w, S, u, wie) { buche(S, u, wie); S.gestorben++; S.heute.ruhr++; w.pl[ICH].stats.lost++; mut(w, MUT.ruhrtoter, 'Tote in der Firmarie'); }
function stirbt(w, S, u) { u.hp = 0; w.emit('die', { u: { id: u.id, kind: u.kind, x: u.x, y: u.y, z: u.z, yaw: u.yaw, pl: u.pl, sex: u.sex, up: u.up, dir: null } }); buche(S, u, 'hunger'); S.verhungert = (S.verhungert || 0) + 1; S.heute.hunger = (S.heute.hunger || 0) + 1; w.pl[ICH].stats.lost++; mut(w, MUT.ruhrtoter, 'Verhungerte'); } // auf der Mauer, nicht in der Firmarie
function krankheit(w, p, S, W, h, L) {
  if (!S.ruhr && !S.ruhrAus && W.ruhrAb && h.i >= tagNr(w.opt.tagebuch, W.ruhrAb)) ausbruch(w, S, 1); const heil = w.staffed(ICH, 'healer') ? W.heiler : 1;
  const bleibt = []; for (const k of S.krank) { if (w.rng.chance((W.ruhrTod + S.hunger * W.ruhrTodHunger) * heil * (S.pflege ?? 1))) amBett(w, S, k.u, 'ruhr'); else if (h.i >= k.bis) gesund(w, S, k.u); else bleibt.push(k); } S.krank = bleibt;
  if (!S.ruhr) return; const P = (W.ruhrP + S.hunger * W.ruhrHunger + (RATION[S.ration].korn ? W.ruhrBrei : 0) + W.ruhrEng * S.krank.length / max(10, L.length)) * S.ruhr * heil, [x, z] = firmarie(w); let n = 0;
  for (const u of L) if (!HILF.has(u.u) && !u.crew && !u.kr && u.hp > 0 && w.t - (u.ht || -999) > 100 && w.rng.chance(P)) { u.kr = 1; delete u.tb; S.gang.push({ id: u.id, t: w.t + 260, bis: h.i + W.ruhrTage[0] + w.rng.int(W.ruhrTage[1] - W.ruhrTage[0] + 1) }); orderUnits(w, { pl: ICH, ids: [u.id], o: 'move', x, z }); n++; S.heute.neu++; mut(w, MUT.ruhr, 'Ruhr'); }
  if (n > 2) melde(w, 'krank', n > 4 ? 2 : 1, MELD.krank(n, S.krank.length + S.gang.length), x, z, 'sick');
}
function ausbruch(w, S, n) { const neu = n && !S.ruhr; S.ruhr = max(0, n); S.ruhrAus = n ? 0 : 1; if (neu) { const [x, z] = firmarie(w); melde(w, 'ruhr', 3, MELD.ruhr, x, z, 'sick'); } }
function gesund(w, S, o) { const u = unpack(o), [x, z] = firmarie(w); Object.assign(u, { x: x + w.rng.range(-0.4, 0.4), z: z + w.rng.range(-0.4, 0.4), up: 0, path: null, o: null, oq: [], tg: 0, anim: 'idle', at: w.t, slot: -1, cl: null, rm: 0, kr: 0, hu: 0, fill: -1, stT: null, lk: 0, pw: 0 }); u.y = w.hAt(u.x, u.z); u.hx = u.ox = u.x; u.oy = u.y; u.hz = u.oz = u.z; u.hp = max(1, u.mhp * 0.6); w.units.push(u); w.uid.set(u.id, u); S.genesen++; }
function insBett(w, S) { const [x, z] = firmarie(w); S.gang = S.gang.filter(g => { const u = w.unit(g.id); if (!u || u.hp <= 0 || u.rm) return false; if (hyp(u.x - x, u.z - z) > 3 && w.t < g.t) { if (!u.o && !u.path) orderUnits(w, { pl: ICH, ids: [u.id], o: 'move', x, z }); return true; } S.krank.push({ bis: g.bis, u: pack(u) }); u.rm = 1; return false; }); }

// ---------- Nachts über die Mauer ----------
function nacht(w, S, W) {
  if (S.mut >= W.schwelle) return; const L = truppe(w).filter(u => !HILF.has(u.u) && !u.crew && !u.kr && u.o?.k !== 'flee' && !inAusfall(w, u)); let n = min(W.fluchtMax, L.length - 1, ceil(L.length * W.flucht * (W.schwelle - S.mut) / W.schwelle)); if (n < 1) return; const k = n, p = w.pl[ICH];
  while (n-- > 0) { const u = L.splice(w.rng.int(L.length), 1)[0]; Object.assign(u, { o: { k: 'flee' }, oq: [], path: null, tg: 0, cl: null, st: 'hold' }); delete u.tb; S.fort++; S.heute.fort++; if (u.sk) S.skFort = (S.skFort || 0) + 1; } melde(w, 'fort', 3, MELD.fort(k), p.sx, p.sz, 'leute');
}

// ---------- Schiffskinder ----------
const inAusfall = (w, u) => w.ausfall.some(a => a.ids.includes(u.id));
export const draussen = (w, u) => { const p = w.pl[u.pl]; return !u.up && (inAusfall(w, u) || (hyp(u.x - p.sx, u.z - p.sz) > 12 && !w.nav.inner(w.idx(u.x, u.z)))); };
const feind = (w, u, r) => { let b = null, bd = 1e9; for (const q of w.near(u.x, u.z, r)) if (q.mil && !q.under && w.foe(q.pl, u.pl)) { const d = hyp(q.x - u.x, q.z - u.z); if (d < bd) { bd = d; b = q; } } return b; };
const hitzig = (w, u) => !!u.sk && draussen(w, u) && (inAusfall(w, u) || !!u.tg || w.t - (u.ht || -999) < 150 || !!feind(w, u, 12));
// Wie orderUnits, nur dass Schiffskinder einen Rückruf überhören können. ruf: 1 = ist auf jeden Fall einer
export function folgen(w, c, ruf) {
  if (!w.flags.bes?.sk0) return orderUnits(w, c); const sk = (c.ids || []).map(id => w.unit(id)).filter(u => u && u.pl === c.pl && u.sk && !u.rm && u.hp > 0); if (!sk.length) return orderUnits(w, c);
  const p = w.pl[c.pl], heim = u => c.o === 'stop' || ((c.o === 'move' || c.o === 'amove') && !c.q && c.x !== undefined && (ruf || hyp(c.x - p.sx, c.z - p.sz) < hyp(u.x - p.sx, u.z - p.sz) - 4)), taub = [];
  for (const u of sk) { if (!heim(u) || !hitzig(w, u)) { delete u.tb; continue; } const r = w.rng.next(); if (r < SCHIFF.sofort) { delete u.tb; continue; } u.tb = { t: w.t, an: r < SCHIFF.sofort + SCHIFF.spaeter ? w.t + SCHIFF.weile[0] + w.rng.int(SCHIFF.weile[1] - SCHIFF.weile[0]) : 0, c: { o: c.o, x: c.x, z: c.z, up: c.up, dir: c.dir } }; taub.push(u); }
  if (!taub.length) return orderUnits(w, c); const T = new Set(taub.map(u => u.id)), ids = c.ids.filter(id => !T.has(id)), r = ids.length ? orderUnits(w, { ...c, ids }) : { ok: true, n: 0 }, x = taub.reduce((a, u) => a + u.x, 0) / taub.length, z = taub.reduce((a, u) => a + u.z, 0) / taub.length; melde(w, 'taub', 2, wahl(MELD.taub, w.t)(taub.length), x, z, 'axeman'); return r.ok ? { ...r, taub: taub.length } : r;
}
function seeleute(w, S) {
  const heim = new Map(), art = w.opt.schiffskinder === true || w.opt.schiffskinder === 1 ? 'axeman' : w.opt.schiffskinder; for (const u of w.units) {
    if (u.pl !== ICH || !u.mil || u.hp <= 0) continue; if (!u.sk) { if (u.u !== art) continue; u.sk = 1; } if (!u.gez) { u.gez = 1; S.sk0++; } if (!draussen(w, u)) { if (u.tb && u.up) delete u.tb; if (!u.tb) continue; }
    u.bf = max(SCHIFF.kraft, u.bfT > w.t ? u.bf : 1); u.bfT = w.t + 14; u.df = min(SCHIFF.schutz, u.dfT > w.t ? u.df : 1); u.dfT = w.t + 14;
    const b = u.tb; if (!b) continue; const f = feind(w, u, SCHIFF.sicht), dt = w.t - b.t; if ((b.an && w.t >= b.an) || dt > SCHIFF.genug || (!f && dt > SCHIFF.ruhe)) { const k = `${b.c.o}|${b.c.x}|${b.c.z}`; (heim.get(k) || heim.set(k, { c: b.c, ids: [] }).get(k)).ids.push(u.id); delete u.tb; } else if (f && !u.o && !u.tg) orderUnits(w, { pl: ICH, ids: [u.id], o: 'att', tg: f.id });
  }
  for (const { c, ids } of heim.values()) orderUnits(w, { ...Object.fromEntries(Object.entries(c).filter(([, v]) => v !== undefined)), pl: ICH, ids });
}

// ---------- Ausfälle, Breschen, Gefallene ----------
function ausfaelle(w, S) { for (const a of w.ausfall) { if (a.pl !== ICH) continue; if (!a.gez) { a.gez = 1; a.hit = 0; a.zz = a.tg; S.ausf++; S.heute.ausf++; } if (a.zz && !w.unit(a.zz)) { a.hit++; a.zz = 0; } if (a.tg !== a.zz && w.unit(a.tg)) a.zz = a.tg; if (a.st === 'heim' && !a.fertig) { a.fertig = 1; if (a.hit) { S.gut++; S.heute.gut++; mut(w, MUT.ausfall, 'Gelungener Ausfall'); } else mut(w, MUT.vergebens, 'Vergeblicher Ausfall'); } } }
function breschen(w, S) { let t = S.brT; for (const q of w.wund) if (q.pl === ICH && q.k === 'bresche' && q.t0 > S.brT) { t = max(t, q.t0); S.br++; S.heute.br++; mut(w, MUT.bresche, 'Die Mauer ist offen'); } S.brT = t; }
// Kammer im Hochschloss, hinter der zweiten Mauer; ohne Hochschloss die Firmarie
function kammer(w) { const b = w.blds.find(b => b.pl === ICH && b.t === 'mb_hochschloss'); if (!b) return firmarie(w); const [x, z] = w.door(b), n = w.nav.nearest(x, z, ICH, -1, 12); return n < 0 ? firmarie(w) : [n % w.N + 0.5, ((n / w.N) | 0) + 0.5]; }
// Heinrich von Plauen hat die Belagerung überlebt, also fällt er auch hier nicht: Er wird ins Hochschloss getragen, und jedes Mal kostet das mehr Mut. Verloren ist die Burg erst, wenn der Mut fort ist. true = gerettet
export function verwundet(w, u) {
  if (u.pl !== ICH || !hatBesatzung(w)) return false; const S = zustand(w); S.wund = (S.wund || 0) + 1; w.flags.verwundet = S.wund; const [x, z] = kammer(w);
  u.hp = round(u.mhp * 0.55); u.o = null; u.oq = []; u.path = null; u.tg = 0; u.up = 0; u.st = 'defend'; u.x = x; u.z = z; u.y = w.hAt(x, z); u.tx = x; u.tz = z;
  u.bett = w.t + BETT * (w.opt.tagebuch?.tag || KAL.tag);
  const H = truppe(w).filter(q => !q.up && !q.crew && !q.kr && !UNITS[q.u].engine).sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z) || a.id - b.id).slice(0, HELFER).map(q => q.id); if (H.length) orderUnits(w, { pl: ICH, ids: H, o: 'amove', x, z, quiet: 1 });
  mut(w, MUT.verwundet + MUT.wiederWund * (S.wund - 1), 'Plauen ist verwundet'); melde(w, 'wund', 3, MELD.wund, u.x, u.z, 'sick'); w.emit('say', { who: 'wachsmut', txt: MELD.wundRede[min(S.wund, MELD.wundRede.length) - 1], x: u.x, z: u.z }); return true;
}
export function gefallen(w, u) { const S = w.flags.bes; if (!S || u.pl !== ICH || u.u === 'lord' || UNITS[u.u].engine) return; buche(S, u, u.o?.k === 'flee' ? 'flucht' : 'kampf'); S.gefallen++; S.heute.tot++; if (hatBesatzung(w) && S.heute.tot * MUT.toter >= MUT.toteAmTag) mut(w, MUT.toter, 'Gefallene'); } // gerufen aus kill() in army.js

// ---------- Feuer an ein Bauwerk legen, Bauwerk austauschen ----------
const merkOrt = (S, b) => { (S.orte ||= {})[b.t] = { x: b.x, z: b.z, rot: b.rot, pl: b.pl }; };
function brennt(w, S) { if (!S.brand?.length) return; const tag = (w.opt.tagebuch || KAL).tag || KAL.tag; S.brand = S.brand.filter(id => { const b = w.bld(id); if (!b) return false; b.burn = min(1, max(b.burn, 0.5) + 0.02); b.hp -= b.mhp * 10 / (tag * BRAND); if (b.hp > 0) return true; w.hitBld(b, 1, -1); return false; }); }
function anzuenden(w, t) { const S = zustand(w); for (const b of w.blds) if (b.t === t) { merkOrt(S, b); (S.brand ||= []).push(b.id); b.burn = 0.5; w.sfx('fire_start', b.cx, b.cz); w.emit('built', { b: b.id }); } }
function ersetze(w, t, durch) { const S = zustand(w), b = w.blds.find(b => b.t === t); if (b) { merkOrt(S, b); w.remove(b, 'raze'); } const o = S.orte?.[t]; if (o) w.place(durch, o.pl, o.x, o.z, o.rot, { free: true, done: true }); }

// ---------- Takt (aus World.tick) ----------
export function tickBesatzung(w) {
  if (w.t % 10 !== 7) return; const p = w.pl[ICH]; if (!p?.alive || w.over) return; const S = zustand(w), h = heute(w); ausfaelle(w, S); seeleute(w, S); brennt(w, S);
  if (h.i !== S.i) { S.tage[S.i] = tagesblatt(w); S.heute = leererTag(); S.k0 = p.stats.killed; S.i = h.i; w.emit('tag', { i: h.i }); }
  if (!hatBesatzung(w)) return; const W = werte(w); S.mann0 = max(S.mann0, truppe(w).length + S.krank.length); breschen(w, S); if (S.gang.length) insBett(w, S); kahn(w, S, h);
  if (h.stunde >= W.essen && S.ass < h.i) { S.ass = h.i; mahl(w, p, S, W, h); } if (h.stunde >= W.nacht && h.stunde < W.nacht + 3 && S.nacht < h.i) { S.nacht = h.i; nacht(w, S, W); }
}
// Was heute in der eigenen Partie geschah, für das Tagebuch
export function tagesblatt(w) { const S = zustand(w), p = w.pl[ICH]; return { ...S.heute, feind: p.stats.killed - S.k0, mann: truppe(w).length, krank: S.krank.length + S.gang.length, mut: round(S.mut), vorrat: round(vorrat(p)), ration: S.ration, tage: hatBesatzung(w) ? min(999, Math.floor(bedarf(w).tage)) : 0 }; }

// ---------- Kahn aus Elbing ----------
export function kahnStand(w) { // null = gibt es hier nicht
  if (!w.opt.kahn || !hatBesatzung(w)) return null; const S = zustand(w), i = heute(w).i, preis = KAHN.preis + KAHN.mehr * (S.kaehne || 0), warte = S.kahnT === undefined ? 0 : max(0, S.kahnT + KAHN.naechte - i), why = S.kahn !== undefined ? 'Der Kahn ist unterwegs' : warte ? `Husmann fährt erst in ${warte === 1 ? 'einer Nacht' : warte + ' Nächten'} wieder` : w.pl[ICH].gold < preis ? `Es fehlt Gold (${preis})` : '';
  return { ok: !why, why, preis, brot: KAHN.brot, warte };
}
function kahn(w, S, h) { if (S.kahn === undefined || h.i <= S.kahn || h.stunde < KAHN.stunde) return; delete S.kahn; const p = w.pl[ICH]; p.goods.bread += KAHN.brot; mut(w, KAHN.mut, 'Brot aus Elbing'); const [x, z] = [p.sx - 6, p.sz + 20]; melde(w, 'kahn', 1, MELD.kahn[((S.kaehne || 1) - 1) % MELD.kahn.length], x, z, 'bread'); w.sfx('trade', x, z); }

// ---------- Befehle ----------
export function besatzungCmd(w, p, c) { // null = kein Befehl dieser Datei
  if (!hatBesatzung(w) || p.id !== ICH) return null; const S = zustand(w), nein = why => ({ ok: false, why });
  if (c.t === 'ration') { const n = kl((c.n ?? [2, 1, 0, 0, 0][c.v | 0] ?? 0) | 0, 0, RATION.length - 1); if (n === S.ration) return { ok: true, n }; mut(w, (n - S.ration) * (n > S.ration ? MUT.kuerzer : -MUT.mehr), n > S.ration ? 'Kürzere Ration' : 'Mehr zu essen'); S.ration = n; p.ration = n ? 1 : 2; melde(w, 'ration', 1, MELD.ration[n], p.sx, p.sz, 'nahrung'); return { ok: true, n }; }
  if (c.t === 'kahn') { const K = kahnStand(w); if (!K) return null; if (!K.ok) return nein(K.why); p.gold -= K.preis; S.kaehne = (S.kaehne || 0) + 1; S.kahn = S.kahnT = heute(w).i; w.sfx('coins_big', p.sx, p.sz); melde(w, 'kahnLos', 1, MELD.kahnLos, p.sx, p.sz, 'gold'); return { ok: true, gold: -K.preis }; }
  if (c.t === 'sold') { const n = max(1, c.n | 0), k = truppe(w).length + S.krank.length, g = n * k; if (p.gold < g) return nein(`Es fehlt Gold (${g})`); p.gold -= g; const v = min(MUT.soldMax, n * MUT.sold) / (1 + (S.sold || 0) * 0.5); S.sold = (S.sold || 0) + 1; mut(w, v, 'Gold verteilt'); w.sfx('coins_big', p.sx, p.sz); melde(w, 'sold', 1, MELD.sold(g), p.sx, p.sz, 'gold'); return { ok: true, gold: -g }; }
  return null;
}

// ---------- Missionen: Bedingungen und Taten, gerufen aus mission.js ----------
export function mass(w, c) {
  switch (c.k) {
    case 'mut': return [zustand(w).mut, c.n]; case 'tag': return [heute(w).nr, c.n]; case 'krank': return [imBett(w), c.n]; case 'hunger': return [zustand(w).hunger, c.n]; case 'buch': return [w.flags.buch?.[c.f] ?? w.opt.buch?.notiz?.[c.f] ?? 0, c.n ?? 1];
    case 'zu': { let n = 0; for (const [x, z] of c.of) { const i = w.idx(x, z); if (w.wk[i] && w.friend(w.wown[i], c.pl ?? 0)) n++; } return [n, c.of.length]; } // Mauer oder Notschanze (Palisade)
  } return [0, 1];
}
export function tat(w, a) { switch (a.a) { case 'heim': { const L = w.flags.lauf; if (!L) break; L.wellen.length = Math.min(L.wellen.length, L.n + 1); if (L.st === 'warten') L.st = 'aus'; else if (L.st !== 'aus' && L.st !== 'abzug') Object.assign(L, { st: 'abzug', i: 0, t: w.t }); break; } /* das Heer geht, mitten im Sturm oder aus dem Lager */ case 'mut': mut(w, a.n, a.txt || (a.n > 0 ? 'Gute Nachricht' : 'Schlechte Nachricht')); break; case 'ruhr': ausbruch(w, zustand(w), a.n ?? 1); break; case 'ration': w.cmd({ t: 'ration', pl: ICH, n: a.n }); break; case 'buch': (w.flags.buch ||= {})[a.f] = a.n ?? 1; break; case 'brand': anzuenden(w, a.b); break; case 'ersetze': ersetze(w, a.b, a.durch); break;
  case 'aufschub': { const L = w.flags.lauf, q = L?.wellen[L.st === 'warten' ? L.n : L.n + 1]; if (!q) break; if (q.ab) q.ab += a.n; if (L.st === 'warten') L.bis += a.n; break; } // der nächste Angriff kommt später
  case 'pflege': zustand(w).pflege = a.n; break;                                   // wie viele Kranke sterben, 1 = wie sonst
  case 'entschieden': (zustand(w).wahl ||= []).push([zustand(w).i, a.txt]); break; // steht im Tagebuch auf der eigenen Seite
} }

// ---------- Kennzahlen für Abrechnung und Gedächtnis ----------
export function bilanz(w) {
  const S = zustand(w), p = w.pl[ICH], L = truppe(w), h = heute(w), sk = L.filter(u => u.sk).length + S.krank.filter(k => k.u.sk).length;
  return { tag: h.nr, von: h.von, datum: { j: h.j, m: h.m, t: h.t, wt: h.wt }, mann0: max(S.mann0, L.length), mann: L.length, krank: S.krank.length + S.gang.length, gefallen: S.gefallen, gestorben: S.gestorben, verhungert: S.verhungert || 0, fort: S.fort, genesen: S.genesen, sk0: S.sk0, sk, skTot: S.skTot, ausf: S.ausf, gut: S.gut, br: S.br, mut: round(S.mut), hunger: round(S.hunger * 10) / 10, ration: S.ration, sold: S.sold || 0, vorrat: Object.fromEntries([...FOODS, 'wheat', 'flour'].map(g => [g, Math.floor(p.goods[g])])), gold: Math.floor(p.gold), feind: p.stats.killed, notiz: { ...(w.opt.buch?.notiz || {}), ...(w.flags.buch || {}) } };
}
