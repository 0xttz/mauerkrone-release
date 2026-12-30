// Audienz: Alle paar Minuten steht jemand vor der Hauptburg und will etwas. Wer kommt, was es kostet und was daraus wird, erzählt js/data/audienz.js.
// Zustand je Spieler, reines JSON, entsteht beim ersten Zugriff: p.aud = {
//   n     Takt, ab dem der nächste Besuch kommen darf
//   akt   { id Fall, uid Figur, mit [Begleiter], st 0 unterwegs | 1 wartet, bis Fristende, m Maß der Beträge, t Beginn, da Ankunft, her [x, z], hin [[x, z]…], duck 1 = Feinde, die Frist steht, v Vorgeschichte, s Saat } | null
//   saat  [{ id, t reif ab, m, v: [t, fall, wahl], x gemerkter Wert, f Folgefall, der auf den nächsten Besuchstermin wartet }]
//   log   letzte 30 [t, fall, wahl], wahl −1 = stehen gelassen        post  letzte 20 eingetretene Folgen { t, s, j, v, L gebuchte Posten, x, z }
//   gef   offene Gefallen [[id, t]]        mal  { fall: letzter Besuch }        weg  Gäste auf dem Heimweg        l, tote, tt  Gefallene seit dem letzten Besuch der Witwen
//   ruf   [{ id, t, da, wer, brief }] bestellte Besuche einer Mission, die noch warten        haus  [Figur] Tiere, die bleiben durften und am Feuer liegen
// }
// Missionen rufen ihre Gäste selbst: rufe(w, p, Fall, { da: 1 steht sofort vor der Tür | wer: Figur, die schon dasteht }), Tat { a: 'besuch' } in js/sim/wende.js. Dafür genügt opt.audienz = 'ruf': Es kommt nur, wer gerufen wird.
//   akt.vorort 1 = Karte an einer Figur, die nicht kommt und nicht geht        akt.brief 1 = der Gast kam nicht durch, dieselbe Karte liegt als Brief da        akt.zu [x, z] = dorthin schaut der Gast
// Befehl: { t: 'audienz', id: Kennung der Figur, wahl: Nummer der Antwort }. Was eine Antwort bucht, rechnet rechne() vor, dieselbe Liste zeigt die Oberfläche: Vorschau und Buchung können nicht auseinanderlaufen.
import { BLD } from '../data/buildings.js';
import { GOODS, FOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import * as BAL from '../data/balance.js';
import { FAELLE, SAAT } from '../data/audienz.js';
import { event } from './court.js';
import { honour, spawnCiv, leave, infect } from './people.js';
import { releaseWorker } from './jobs.js';
import { gastspiel } from './fest.js';
import { runEvent, spawnWave } from './events.js';
import { orderUnits } from './army.js';
import { pathTo, step, slide, setAnim, nodeOf } from './move.js';
import { hyp } from './unit.js';
import { run } from './mission.js';

export const TAKT = { erst: [1500, 500], dann: [2900, 1400], frist: 960, mahnt: 240, ereignis: 600, feind: 25, pause: 36000 }; // pause: so lange kommt derselbe Fall nicht wieder
export const STUMM = { bringt: { zuht: -3, pop: [-1, 2, 'Man ließ sie stehen'] } }; // Frist verstrichen
const TIER = new Set(['cow', 'goose', 'dog', 'sheep', 'horse', 'oxcart']), BLEIBT = new Set(['peasant', 'peasantF', 'child', 'farmerF', 'healer', 'bandit', 'poacher']), WEIT = { oxcart: 2.5, horse: 1.6, cow: 1.5 }, FRAU = new Set(['peasantF', 'farmerF', 'dairymaid', 'weaver', 'healer', 'bather', 'lady']);
const kl = (v, a, b) => (v < a ? a : v > b ? b : v), wert = (f, ...a) => (typeof f === 'function' ? f(...a) : f), W = BAL.WEEK;
export const aktiv = w => w.opt.audienz === 'ruf' || (!!w.opt.events && !!(w.opt.audienz ?? !w.mission)); // 'ruf': nur wen eine Mission bestellt, auch ohne Zufallsereignisse

export function hofVon(w, p) { return (p.aud?.mal && p.aud.post ? p.aud : p.aud = { n: w.t + TAKT.erst[0] + w.rng.int(TAKT.erst[1] + 1), akt: null, saat: [], log: [], post: [], gef: [], mal: {}, weg: [], l: p.stats.lost || 0, tote: 0, tt: 0, ...p.aud }); }

// ---------- Lage: was Fälle, Texte und Lose über die Burg wissen dürfen ----------
export const speisen = p => FOODS.reduce((a, g) => a + p.goods[g], 0);
const masz = (w, p) => Math.round(kl(0.7 + p.people / 60 + w.t / BAL.YEAR * 0.15, 0.8, 3) * 100) / 100; // Beträge wachsen mit Ort und Jahr
export function rufVon(p) { // Anteile der letzten Antworten nach Tonfall
  const r = { m: 0, g: 0, h: 0, l: 0, s: 0, n: 0, zahl: { m: 0, g: 0, h: 0, l: 0, s: 0 }, art: 'neu' }; for (const [, id, i] of p.aud?.log || []) { const t = i < 0 ? 's' : FAELLE[id]?.wahl[i]?.ton; if (t) { r.zahl[t]++; r.n++; } }
  if (!r.n) return r; let b = 'm'; for (const t in r.zahl) { r[t] = r.zahl[t] / r.n; if (r.zahl[t] > r.zahl[b]) b = t; } if (r.n >= 3) r.art = r[b] >= 0.42 ? b : 'x'; return r;
}
// Ein harter Ruf wirkt auch zwischen den Audienzen: Wer noch nichts eingesteckt hat, lässt das Stehlen einmal in der Woche lieber wieder sein
function gewissen(w, p) { const r = p.thieves ? rufVon(p) : null; if (r?.art === 'h') for (const u of w.units) if (u.pl === p.id && u.crim === 1 && !u.loot && w.rng.chance(r.h * 0.6)) { releaseWorker(w, u); u.crim = u.crT = u.st2 = 0; } }
export function lage(w, p, s = null) {
  const v = s?.v, zeit = w.time(), hat = (...T) => T.some(t => w.count(p.id, t) > 0);
  return {
    w, p, t: w.t, g: p.goods, gold: p.gold, leute: p.people, krank: p.sick || 0, winter: zeit.season === 3, heide: p.partei === 'prussen', jahreszeit: zeit.season, m: s?.m ?? masz(w, p), hat, platz: g => w.room(p.id, g), v: v ? { t: v[0], fall: v[1], wahl: v[2], wochen: Math.max(1, Math.round((w.t - v[0]) / W)) } : null,
    get speisen() { return speisen(p); }, get knapp() { const je = BAL.RATIONS[p.ration].use * p.people; return je > 0 ? speisen(p) / je : 99; }, // Vorrat in Wochen
    get ruf() { return rufVon(p); }, get heer() { let n = 0; for (const u of w.units) if (u.pl === p.id && u.mil && u.u !== 'lord') n++; return n; },
    get ratten() { let n = 0; for (const r of w.rats) if (r.pl === p.id) n++; return n; }, get unrat() { let n = 0; for (const r of w.waste) if (r.pl === p.id) n++; return n; },
    get schaden() { let n = 0; for (const b of w.blds) if (kaputt(p, b)) n++; for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id && w.whp[i] < w.wallHp(i) * 0.995) n++; return n; },
    raub: w.opt.raids !== false && w.t > Math.max(w.opt.peace || 0, BAL.YEAR * 0.35), tote: p.aud?.tote || 0, ruhe: w.t - (p.aud?.tt || 0), gefallen: id => !!p.aud?.gef.some(q => q[0] === id),
  };
}
const kaputt = (p, b) => b.pl === p.id && b.prog >= 1 && b.burn <= 0 && b.t !== 'hamlet' && b.hp < b.mhp * 0.995;

// ---------- Vorrechnen und buchen ----------
const menge = (g, n, m) => { const v = n * m; return g === 'gold' && v >= 20 ? Math.round(v / 5) * 5 : Math.max(1, Math.round(v)); };
// Liste dessen, was q (Antwort oder Los) genau bewirkt: [{ k, n, … }]. fehlt: { g, n } womit es nicht bezahlbar ist. frei = Los: genommen wird höchstens, was da ist
export function rechne(w, p, q, k, frei = false) {
  const L = [], add = (k, n, x) => { L.push({ k, n, ...x }); }; let fehlt = null;
  for (const [g, v] of Object.entries(wert(q.kostet, k) || {})) { const da = g === 'speise' ? speisen(p) : g === 'gold' ? p.gold : p.goods[g]; let n = menge(g, v, k.m); if (frei || q.soweit) n = Math.min(n, Math.floor(da + 1e-6)); else if (da + 1e-6 < n) fehlt ||= { g, n: Math.ceil(n - da - 1e-6) }; if (n > 0) add(g, -n); }
  if (q.nimmt) add('gefallen', -1, { id: q.nimmt });
  for (const [a, v] of Object.entries(q.bringt || {})) switch (a) {
    case 'gold': add(a, menge(a, v, k.m)); break;
    case 'honour': { const n = v > 0 ? v : -Math.min(-v, Math.floor(p.honour)); if (n) add(a, n); break; }
    case 'pop': add(a, v[0], { wk: v[1], name: v[2] }); break;
    case 'leute': { const n = v > 0 ? v : -Math.min(-v, Math.max(0, p.people - 5)); if (n) add(a, n, q.geht ? { wer: q.geht } : null); const eng = p.people + n - p.homes; if (n > 0 && eng > 0) add('eng', Math.min(eng, n)); break; }
    case 'knechte': for (const u in v) add(a, v[u], { u }); break;
    case 'abgabe': { const auf = kl(p.tax + v, 0, BAL.TAXES.length - 1); if (auf !== p.tax) add(a, auf - p.tax, { auf }); break; }
    case 'ration': { const auf = kl(p.ration + v, 0, BAL.RATIONS.length - 1); if (auf !== p.ration) add(a, auf - p.ration, { auf }); break; }
    case 'heilt': if (k.krank) add(a, k.krank); break; case 'krank': add(a, Math.min(v, Math.max(0, p.people - 2))); break;
    case 'segen': add(a, Math.min(v, p.people)); break; case 'flickt': add(a, k.schaden); break; case 'ratten': add(a, -k.ratten); break; case 'unrat': add(a, -Math.ceil(k.unrat * v)); break;
    case 'gefallen': if (!k.gefallen(v)) add(a, 1, { id: v }); break; case 'ereignis': add(a, 1, { id: v }); break; case 'dieb': if (w.opt.crime) add(a, v); break; case 'loescht': add(a, 1); break;
    case 'raub': { const j = Math.min(4, Math.floor(w.t / BAL.YEAR)); for (const u in v) add(a, v[u] + Math.round(v[u] * j * 0.3), { u }); break; }
    default: if (GOODS[a]) { const n = menge(a, v, k.m), r = Math.floor(w.room(p.id, a) + 1e-6); add(a, Math.min(n, r), r < n ? { voll: n - r } : null); } else { const n = kl(p.virt[a] + v, 0, 100) - p.virt[a]; if (n) add(a, n); }
  }
  for (const z of wert(q.zeigt, k) || []) add('zeigt', 0, z); // was sich nicht als Zahl sagen lässt: { bild, txt, tip, gut: 0 = Preis, 1 = Gewinn }
  return { L, fehlt };
}
const nimm = (p, n) => { let L = FOODS.filter(g => p.goods[g] > 0); while (n > 1e-9 && L.length) { const t = n / L.length; for (const g of L) { const v = Math.min(p.goods[g], t); p.goods[g] -= v; if (p.goods[g] < 1e-9) p.goods[g] = 0; n -= v; } L = L.filter(g => p.goods[g] > 0); } }; // quer durch den Speicher
const einlass = (w, p) => herkunft(w, p, 'tor') || w.door(w.bld(p.keep));
// L aus rechne() ausführen. id: Kennung der Stimmungsfolge, wo: Figur, bei der gezahlt wird, gast: Figuren, die bleiben. Rückgabe: Ort des Geschehens
function buche(w, p, L, id, wo = null, gast = []) {
  const K = w.bld(p.keep), a = p.aud, ort = { x: K.cx, z: K.cz + 5 }, wer = gast.map(i => w.unit(i)).filter(u => u && !TIER.has(u.kind)); let geld = 0, t0 = null;
  // Neue Leute: erst die Gäste selbst, danach kommen sie dort herein, wo der Besuch steht, ohne Besuch durchs Kartentor
  const neuer = () => { const u = wer.shift(); if (u) { u.rm = 1; return [u.x, u.z, u]; } t0 ||= wo ? [wo.x, wo.z] : einlass(w, p); return [t0[0] + w.rng.range(-0.9, 0.9), t0[1] + w.rng.range(-0.9, 0.9), null]; };
  for (const q of L) { const n = q.n; switch (q.k) {
    case 'gold': p.gold = Math.max(0, p.gold + n); geld = 1; if (n > 0) { p.stats.goldIn += n; p.week.gold += n; } break;
    case 'speise': nimm(p, -n); break; case 'honour': honour(w, p, n); break; case 'pop': event(p, 'aud:' + id, n, q.name, q.wk); break; case 'eng': break;
    case 'leute': if (n > 0) for (let i = 0; i < n; i++) { const [x, z, g] = neuer(), u = spawnCiv(w, p, x, z); if (u && g) { u.yaw = g.yaw; u.sd = g.sd; u.fem = g.fem; u.gast = id.split(':')[0]; if (BLEIBT.has(g.kind)) u.kind = u.base = g.kind; } } else for (let i = 0; i < -n; i++) { const F = w.units.filter(u => u.u === 'civ' && u.pl === p.id && !u.leave && !u.rm), M = F.filter(u => !u.job && !u.crim), u = (q.wer && F.find(u => u.base === q.wer)) || (M.length ? M : F)[w.rng.int((M.length ? M : F).length)]; if (u) leave(w, u); } break;
    case 'knechte': { const ids = []; for (let i = 0; i < n; i++) { const [x, z] = neuer(), u = w.addSoldier(q.u, p.id, x, z); ids.push(u.id); if (!i && !wo) { ort.x = x; ort.z = z; } } const [dx, dz] = w.door(K); orderUnits(w, { pl: p.id, ids, o: 'move', x: dx + (dx - K.cx) * 0.7, z: dz + (dz - K.cz) * 0.7, quiet: 1 }); break; }
    case 'abgabe': p.tax = q.auf; break; case 'ration': p.ration = q.auf; break; case 'krank': for (let i = 0; i < n; i++) infect(w, p); break;
    case 'heilt': for (const u of w.units) if (u.u === 'civ' && u.pl === p.id && u.sick) { u.sick = 0; u.hp = u.mhp; w.fx('heal', u.x, u.y + 0.8, u.z); } p.sick = 0; break;
    case 'segen': { let m = n; for (const u of w.units) if (m > 0 && u.u === 'civ' && u.pl === p.id && (!u.bl || w.t - u.bl > W)) { u.bl = w.t; m--; } w.fx('incense', K.cx, K.y + 4, K.cz + 4); w.sfx('bell_church', K.cx, K.cz); break; }
    case 'flickt': for (const b of w.blds) if (kaputt(p, b)) { b.hp = b.mhp; w.fx('build', b.cx, b.y, b.cz, { w: b.w, d: b.d }); } for (let i = 0; i < w.wk.length; i++) if (w.wk[i] && w.wown[i] === p.id && w.whp[i] < w.wallHp(i)) { w.whp[i] = w.wallHp(i); w.emit('wall', { x: i % w.N, z: (i / w.N) | 0 }); } w.sfx('repair', K.cx, K.cz); break;
    case 'ratten': w.rats = w.rats.filter(r => r.pl !== p.id); break; case 'unrat': { let m = -n; w.waste = w.waste.filter(r => r.pl !== p.id || m-- <= 0); break; }
    case 'loescht': for (const b of w.blds) if (b.pl === p.id && b.burn > 0) { b.burn = 0; b.wetT = w.t; w.fx('splash', b.cx, b.y + 1, b.cz); } w.sfx('bell_church', K.cx, K.cz); break;
    case 'gefallen': if (n > 0) a.gef.push([q.id, w.t]); else a.gef = a.gef.filter(g => g[0] !== q.id); break;
    case 'ereignis': runEvent(w, q.id, p); break;
    case 'dieb': for (let i = 0; i < n; i++) { const t = einlass(w, p), u = spawnCiv(w, p, t[0], t[1]); if (u) { u.crim = 1; u.crT = 0; u.kind = 'thief'; } } break;
    case 'raub': case 'zeigt': break;
    default: if (GOODS[q.k]) p.goods[q.k] = Math.max(0, p.goods[q.k] + n); else p.virt[q.k] = kl(p.virt[q.k] + n, 0, 100);
  } }
  const R = L.filter(q => q.k === 'raub'); if (R.length) Object.assign(ort, ueberfall(w, p, Object.fromEntries(R.map(q => [q.u, q.n]))));
  const o = wo || { x: ort.x, z: ort.z, y: K.y }; for (const q of L) if (q.n && (q.k === 'gold' || GOODS[q.k])) w.emit('float', { pl: p.id, x: o.x, z: o.z, y: o.y + 1.6, g: q.k, n: q.n }); if (geld) w.sfx('coin', o.x, o.z); return { x: ort.x, z: ort.z };
}
// Kleiner Überfall auf einen Hof, danach verschwinden sie wieder. Gleiche Bauart wie die Strauchdiebe in events.js
function ueberfall(w, p, units) {
  const ids = spawnWave(w, { pl: -2, units, tgt: p.id, go: 0 }), L = w.blds.filter(b => b.pl === p.id && b.prog >= 1 && !b.att && !['castle', 'mil'].includes(BLD[b.t].cat)), b = L.length ? L[w.rng.int(L.length)] : w.bld(p.keep);
  for (const i of ids) { const u = w.unit(i); u.o = { k: 'bld', id: b.id }; u.oq = [{ k: 'flee' }]; u.til = w.t + 1500; } const u = w.unit(ids[0]); w.msg(p.id, 'wave', 2, u?.x, u?.z); return u ? { x: u.x, z: u.z } : {};
}
function sae(w, a, id, m, v, k) { const Q = SAAT[id]; if (Q) a.saat.push({ id, t: w.t + Q.in[0] * W + w.rng.int((Q.in[1] - Q.in[0]) * W + 1), m, v, ...(Q.merk ? { x: Q.merk(k) } : null) }); }

// Antworten, die gerade zur Wahl stehen: [{ i Nummer in den Daten, W, L, fehlt }]. Ein offener Gefallen tauscht seine Antwort ein
export function antworten(w, p) {
  const a = p.aud?.akt, F = a && FAELLE[a.id]; if (!F || w.over) return []; const k = lage(w, p, a), out = [];
  F.wahl.forEach((q, i) => { if (q.statt !== undefined) return; const e = F.wahl.findIndex(r => r.statt === i && k.gefallen(r.nimmt)), j = e < 0 ? i : e; out.push({ i: j, W: F.wahl[j], ...rechne(w, p, F.wahl[j], k) }); }); return out;
}
export const stummVon = F => F.stumm?.frei || F.stumm?.wie !== undefined ? null : ({ zuht: (F.stumm?.bringt?.zuht ?? 0) + STUMM.bringt.zuht, pop: F.stumm?.bringt?.pop || [STUMM.bringt.pop[0], STUMM.bringt.pop[1], F.wer.es ? 'Man ließ es stehen' : F.wer.ihn ? 'Man ließ ihn stehen' : STUMM.bringt.pop[2]] });

// ---------- Kommen, warten, gehen ----------
const spot = (w, n) => [n % w.N + 0.5, ((n / w.N) | 0) + 0.5];
// Fester Ort eines Falls: { ab: [x, z] } von der Mitte der Hauptburg aus | { x, z } auf der Karte
const ort = (w, p, o) => { const K = w.bld(p.keep); return o.ab ? [K.cx + o.ab[0], K.cz + o.ab[1]] : [o.x, o.z]; };
// Wo betritt der Besuch die Welt? Nächstes Kartentor mit Weg zur Burg, eine Haustür oder ein fester Ort
function herkunft(w, p, her) {
  const K = w.bld(p.keep), [kx, kz] = w.door(K), ziel = w.nav.nearest(kx, kz, p.id); if (ziel < 0) return null;
  if (her?.ab || her?.x !== undefined) { const n = w.nav.nearest(...ort(w, p, her), p.id, ziel, 12); if (n >= 0) return spot(w, n); her = 'tor'; }
  if (her !== 'tor') { const T = Array.isArray(her) ? her : ['house'], tuer = T => w.blds.filter(b => b.pl === p.id && b.prog >= 1 && b.burn <= 0 && T.includes(b.t) && w.nav.reach(w.idx(...w.door(b)), ziel, p.id)); let L = []; for (const t of T) if (!L.length) L = tuer([t]); if (!L.length) L = tuer(['house']); const fern = L.filter(b => hyp(b.cx - K.cx, b.cz - K.cz) > 13); if (fern.length) L = fern; if (L.length) return [...w.door(L[w.rng.int(L.length)])]; }
  let best = null, bd = 1e12; for (const g of w.map.gates || []) { const e = (g.x - K.cx) ** 2 + (g.z - K.cz) ** 2; if (e >= bd) continue; const n = w.nav.nearest(g.x, g.z, p.id, ziel, 12); if (n < 0) continue; bd = e; best = spot(w, n); } return best;
}
// Stellplätze: der Besuch steht neben der Tür und spricht zu ihr hin, so sieht man ihn von der Seite und er steht nicht im Gedränge am Feuer
// wahl.soweit 1 = kostet höchstens, was da ist: Barmherzigkeit scheitert nicht an vier Broten
// wer.sd (nur gerufene Gäste): [0..1 je Person] legt Gesicht, Haar und Farben fest, damit jemand aussieht wie auf seinem Bildnis und in der Zwischenszene. wer.traegt: [Last je Person], etwa ein Korb
// wo (nur gerufene Gäste): { b: Gebäudeart } vor dessen Tür statt vor der Hauptburg | { ab: [x, z], zu: [x, z] } an einem Ort in der Burg, Blick nach zu. Ein großer Zug steht in Dreierreihen, der Hund sitzt vorn. Vor einem Gebäude (der Spielmannsbühne) steht der Erste mit dem Rücken dazu, die anderen in Viererreihen vor ihm: Platz zum Tanzen
function plaetze(w, p, A, wo) {
  const H = w.bld(p.keep), tuer = w.door(H), K = (wo?.b && w.blds.find(b => b.pl === p.id && b.t === wo.b && b.prog >= 1)) || H, [dx, dz] = wo?.ab ? ort(w, p, wo) : w.door(K), [ux, uz] = wo?.ab ? [H.cx + wo.zu[0], H.cz + wo.zu[1]] : [K.cx, K.cz];
  const l = hyp(dx - ux, dz - uz) || 1, fx = Math.round((dx - ux) / l), fz = Math.round((dz - uz) / l), z0 = w.nav.nearest(tuer[0], tuer[1], p.id), frei = (x, z) => { if (!w.inside(x, z, 2)) return false; const i = w.idx(x, z); return !w.nav.solid[i] && !w.occ[i] && w.nav.reach(z0, i, p.id); }; if (z0 < 0) return null;
  const C = wo?.ab ? [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1]] : wo?.b ? [[0, 1.1], [1, 1.1], [0, 2.1], [2, 1.1], [1, 2.4]] : [[2.4, 1.1], [2.6, 2], [1.7, 1.8], [3.4, 1.4], [0, 2], [5.2, 1.6], [5.4, 3.4], [6.8, 2.4], [7.6, 4.2]] /* steht vor der Tür schon das halbe Heer, wartet man daneben */; let best = null, bs = 1e9; for (const s of [1, -1]) for (const [a, b] of C) { const x = dx + fz * a * s + fx * b, z = dz - fx * a * s + fz * b; if (!frei(x, z)) continue; const v = w.near(x, z, 1.3).length * 2 + Math.abs(a - C[0][0]) + Math.abs(b - C[0][1]); if (v < bs - 1e-9) { bs = v; best = [x, z, s]; } }
  if (!best) { const n = wo ? w.nav.nearest(dx, dz, p.id, z0, 8) : z0; best = [...spot(w, n < 0 ? z0 : n), 1]; } const [x, z, s] = best, out = [[x, z]]; let d = 0;
  if (A.length > 5) { for (let i = 1, j = 0; i < A.length; i++) { const hund = TIER.has(A[i]), r = (j / (wo?.b ? 4 : 3)) | 0, a = hund ? -0.85 : wo?.b ? (j % 4 - 1.5) * 1.35 + (r % 2) * 0.4 : 1 + r * 0.95, b = hund ? 0.35 : wo?.b ? 2 + r * 1.35 : (j % 3) * 0.95 - 0.6 + (r % 2) * 0.35; if (!hund) j++; const X = x + fz * a * s + fx * b, Z = z - fx * a * s + fz * b, n = frei(X, Z) ? -1 : w.nav.nearest(X, Z, p.id, z0, 5); out.push(n < 0 ? [X, Z] : spot(w, n)); } return out; }
  for (let i = 1; i < A.length; i++) { d += WEIT[A[i]] || 0.9; let q = null; for (const [a, b] of [[d, i % 2 ? 0.4 : -0.3], [d * 0.8, 1.2], [d * 0.4, 1.5], [0, 0.6 + d]]) { const X = x + fz * a * s + fx * b, Z = z - fx * a * s + fz * b; if (frei(X, Z)) { q = [X, Z]; break; } } out.push(q || [x, z]); } return out;
}
const blick = (w, p, u, zu) => { if (zu) { u.yaw = Math.atan2(zu[0] - u.x, zu[1] - u.z); return; } const [dx, dz] = w.door(w.bld(p.keep)), l = w.unit(p.lordId), n = l && !l.up && hyp(l.x - u.x, l.z - u.z) < 5 && hyp(l.x - u.x, l.z - u.z) > 0.8 ? [l.x, l.z] : [dx, dz]; u.yaw = Math.atan2(n[0] - u.x, n[1] - u.z); }; // zum Burgherrn, wenn er in der Tür steht, sonst zur Tür

function spawnVisitors(w, p, party, kinds, places, start) {
  let delay = 0;
  return kinds.map((kind, i) => {
    const [x, z] = places ? places[i] : start.map(v => v + (i ? w.rng.range(-0.3, 0.3) : 0));
    if (i) delay += 7 * (WEIT[kind] || 0.9);
    return w.addUnit({
      u: 'guest', kind, pl: p.id, x, z, fem: FRAU.has(kind) ? 1 : 0, wait: w.t + Math.round(delay),
      ...(party.sd?.[i] !== undefined ? { sd: party.sd[i] } : null),
      ...(party.traegt?.[i] ? { carry: party.traegt[i] } : null),
      ...(places ? { st2: 1 } : null),
    }).id;
  });
}

// A letter has no visitors on the map. Accepting a party still brings its people and pets.
function acceptedParty(w, p, event, visit) {
  const kinds = [event.wer.kind, ...(event.wer.mit || [])];
  const places = plaetze(w, p, kinds, event.wo) || kinds.map(() => visit.hin[0]);
  return spawnVisitors(w, p, event.wer, kinds, places);
}

// Besuch losschicken. Rückgabe false = kein Weg, dann wird es später noch einmal versucht. Auch für Tests und Fotos: beginne(w, p, 'kuh')
export function beginne(w, p, id, s = null, o = {}) {
  const F = FAELLE[id], a = hofVon(w, p); if (a.akt) return false; const neu = { id, uid: 0, mit: [], st: 0, bis: 0, m: s?.m ?? (F.fest ? 1 : masz(w, p)), t: w.t, da: 0, her: null, hin: null, duck: 0, v: s?.v || null, s };
  if (o.wer || o.brief) { const u = o.wer && w.unit(o.wer), q = u ? [u.x, u.z] : w.door(w.bld(p.keep)); if (o.wer && !u) return false; a.akt = { ...neu, uid: u ? u.id : w.nid++, her: q, hin: [q], ...(u ? { vorort: 1 } : { brief: 1 }) }; ankunft(w, p, a.akt); return true; }
  const h = herkunft(w, p, F.her); if (!h) return false; const A = [F.wer.kind, ...(F.wer.mit || [])], hin = plaetze(w, p, A, F.wo); if (!hin) return false;
  const K = w.bld(p.keep), B = F.wo?.b && w.blds.find(b => b.pl === p.id && b.t === F.wo.b && b.prog >= 1), zu = F.wo?.zu ? [K.cx + F.wo.zu[0], K.cz + F.wo.zu[1]] : B ? [B.cx, B.cz] : null, zu0 = B ? [2 * hin[0][0] - B.cx, 2 * hin[0][1] - B.cz] : zu;
  const ids = spawnVisitors(w, p, F.wer, A, o.da ? hin : null, h);
  if (s) a.saat = a.saat.filter(q => q !== s); a.akt = { ...neu, uid: ids[0], mit: ids.slice(1), her: h, hin, ...(zu ? { zu, zu0 } : null) }; if (o.da) { ids.forEach((n, i) => blick(w, p, w.unit(n), i ? zu : zu0)); ankunft(w, p, a.akt); } return true;
}
// Eine Mission bestellt einen Besuch. Ist gerade jemand da, stellt er sich an; findet er keinen Weg, kommt dieselbe Frage nach einer halben Minute als Brief
export function rufe(w, p, id, o = {}) { if (!FAELLE[id] || w.over || p.ai) return false; w.opt.audienz ??= 'ruf'; const a = hofVon(w, p); if (a.akt || !beginne(w, p, id, null, o)) (a.ruf ||= []).push({ ...o, id, t: w.t }); return true; }
function bestellt(w, p, a) { const r = a.ruf[0]; if (beginne(w, p, r.id, null, r.brief || w.t - r.t > 300 ? { brief: 1 } : r)) a.ruf.shift(); }
// Ein Stück gehen: 1 angekommen, 0 unterwegs, −1 kein Weg. Die letzten Schritte ohne Wegsuche genau auf den Platz, sonst stünde das Kind in der Gans
function geh(w, u, x, z, v) {
  if (u.wait > w.t) return 0; if (!u.path) { if (hyp(u.x - x, u.z - z) < 1.6) return slide(w, u, x, z, v) ? 1 : 0; let n = w.idx(x, z); if (u.tr > 2) { const m = w.nav.nearest(x, z, u.pl, nodeOf(w, u), 6); if (m >= 0) n = m; } const r = pathTo(w, u, n); if (r === undefined) return 0; if (r === false) { u.wait = w.t + 40; return ++u.tr > 7 ? -1 : 0; } }
  const r = step(w, u, v, 'walk'); if (r === 'arrived') return hyp(u.x - x, u.z - z) < 1.6 ? 0 : 1; if (r === 'blocked') { u.wait = w.t + 12; if (++u.tr > 60) return -1; } return 0;
}
const gruppe = k => [k.uid, ...k.mit];
function heim(w, a, ids, her, warte) { ids.forEach((id, i) => { const u = w.unit(id); if (!u || u.rm) return; u.st2 = 2; u.path = null; u.tr = 0; u.wait = w.t + warte + i * 7; u.hx = her[0]; u.hz = her[1]; a.weg.push(id); }); }
function schluss(w, a, wahl) { const k = a.akt; a.akt = null; a.mal[k.id] = w.t; if (wahl !== null) { if (k.id === 'witwen') a.tote = 0; a.log.push([w.t, k.id, wahl]); if (a.log.length > 30) a.log.shift(); } a.n = w.t + TAKT.dann[0] + w.rng.int(TAKT.dann[1] + 1); return k; }
// Nicht angekommen: ohne Strafe vergessen, eine Vorgeschichte wartet auf den nächsten Termin
// Einen gerufenen Gast vergisst niemand: Seine Frage kommt als Brief, es sei denn, die Partie ist entschieden
function verfall(w, a) { const k = schluss(w, a, null); delete a.mal[k.id]; if (k.s) a.saat.push(k.s); if (FAELLE[k.id].ruf && !w.over && !k.vorort && !k.brief) (a.ruf ||= []).unshift({ id: k.id, brief: 1, t: w.t }); if (!k.vorort) heim(w, a, gruppe(k), k.her, 0); }

export function audienzCmd(w, p, c) {
  if (c.t !== 'audienz') return null; const no = why => ({ ok: false, why }), a = p.aud, k = a?.akt; if (!k || k.uid !== c.id) return no('Die Audienz ist vorbei'); if (!k.st || (!k.brief && !w.unit(k.uid))) return no('Der Besuch ist noch unterwegs');
  const q = Number.isInteger(c.wahl) && antworten(w, p).find(r => r.i === c.wahl); if (!q) return no('Diese Antwort steht nicht zur Wahl'); if (q.fehlt) return no(`Es fehlt ${q.fehlt.g === 'speise' ? 'an Speisen' : w.goodName(q.fehlt.g)}: ${q.fehlt.n}`);
  vollzug(w, p, a, q.W, q.i, q.L); return { ok: true, posten: q.L };
}
// Eine Antwort ausführen: buchen, Nachspiel säen, Geste, Heimweg, zuletzt die Taten der Missionssprache (wahl.tun)
function vollzug(w, p, a, Q, i, L) {
  const k = a.akt, F = FAELLE[k.id], u = w.unit(k.uid) || { x: k.hin[0][0], z: k.hin[0][1], y: w.hAt(...k.hin[0]) };
  const ids = k.brief && F.ruf && Q.bleibt === 'alle' ? acceptedParty(w, p, F, k) : k.vorort || k.brief ? [] : gruppe(k);
  const bleibt = { alle: ids, mit: k.mit, er: [k.uid] }[Q.bleibt] || [], G = lage(w, p, k), v = [w.t, k.id, i]; buche(w, p, L, k.id + ':' + i, { x: u.x, z: u.z, y: u.y }, bleibt); if (Q.saat) sae(w, a, Q.saat, k.m, v, G);
  const tiere = F.ruf && Q.bleibt === 'alle' ? ids.filter(n => TIER.has(w.unit(n)?.kind)) : []; if (tiere.length) { (a.haus ||= []).push(...tiere); for (const n of tiere) { const t = w.unit(n); t.st2 = 4; t.wait = w.t + 20; } } // Burgas Hund bleibt auch
  if (Q.fx) w.fx(Q.fx, u.x, w.hAt(u.x, u.z) + 1.4, u.z); schluss(w, a, i);
  const spielt = Q.gastspiel && ids.includes(u.id) && gastspiel(w, p, u);
  if (!spielt) heim(w, a, ids.filter(n => !tiere.includes(n)), k.her, Q.weile ?? (Q.geste ? 34 : 14)); if (!spielt && Q.geste) for (const i of ids) { const g = w.unit(i); if (g && !g.rm && !TIER.has(g.kind)) { g.anim = i === k.uid || Q.geste === 'cheer' ? Q.geste : Q.reigen || 'talk'; g.at = w.t; } } if (Q.geste === 'cheer') w.sfx('cheer', u.x, u.z, 0.5); if (!spielt && (Q.geste === 'lute' || Q.geste === 'dance')) w.sfx('lute_riff', u.x, u.z);
  for (const t of Q.tun || []) run(w, t);
}

// ---------- Takt ----------
const bedroht = (w, p) => { const K = w.bld(p.keep); for (const u of w.near(K.cx, K.cz, TAKT.feind)) if (u.mil && w.foe(u.pl, p.id) && !UNITS[u.u]?.beast) return true; return false; };
export function tickAudienz(w) {
  const an = aktiv(w); if (!an && !w.pl.some(p => p.aud?.haus)) return; for (const p of w.pl) { if (!an) { if (p.aud?.haus && p.alive) tiereAmFeuer(w, p, p.aud); continue; }
    if (p.ai || !p.alive) continue; if (!(w.bld(p.keep)?.prog >= 1)) { if (p.aud?.mal) { if (p.aud.akt) verfall(w, p.aud); gaenge(w, p, p.aud); } continue; } // vor einer eingestürzten Burg wartet niemand, der Besuch kehrt um
    if (!p.aud?.mal && w.t % 10) continue; const a = hofVon(w, p); if (w.over && (a.akt || a.ruf?.length)) { a.ruf = []; if (a.akt) verfall(w, a); } /* die Partie ist entschieden: wer noch wartet, geht ohne Folgen heim */ if (a.akt || a.weg.length) gaenge(w, p, a); if (a.haus?.length) tiereAmFeuer(w, p, a); if (w.t % 10 === 0) puls(w, p, a);
  }
}
function gaenge(w, p, a) {
  const k = a.akt; if (k && !k.vorort) gruppe(k).forEach((id, i) => { const u = w.unit(id); if (!u || u.st2) return; const r = geh(w, u, ...k.hin[i], k.mit.length && w.unit(k.mit[0])?.kind === 'oxcart' ? 1.3 : 1.6); if (!r) return; if (r < 0) { if (i) u.rm = 1; else if (a.akt === k) verfall(w, a); return; } u.st2 = 1; u.path = null; blick(w, p, u, i ? k.zu : k.zu0); setAnim(w, u, 'idle'); if (!i) ankunft(w, p, k); });
  if (a.weg.length) a.weg = a.weg.filter(id => { const u = w.unit(id); if (!u || u.rm) return false; if (geh(w, u, u.hx, u.hz, 1.75)) { u.rm = 1; return false; } return true; });
}
function ankunft(w, p, k) { const F = FAELLE[k.id], K = w.bld(p.keep); k.st = 1; k.da = w.t; k.bis = w.t + (F.frist || TAKT.frist); if (!k.vorort) w.sfx(F.horn && !k.brief ? 'fanfare' : 'bell_small', K.cx, K.cz + 4); }
// Tiere, die bleiben durften, dösen am Burgfeuer und drehen ab und zu eine Runde. st2 3 unterwegs, 4 liegt
function tiereAmFeuer(w, p, a) {
  for (const id of a.haus) { const u = w.unit(id); if (!u || u.wait > w.t) continue; if (u.st2 === 3) { if (geh(w, u, u.hx, u.hz, 1.3)) { u.st2 = 4; u.path = null; u.tr = 0; u.wait = w.t + 150 + w.rng.int(450); setAnim(w, u, w.rng.chance(0.3) ? 'eat' : 'idle'); } continue; } const K = w.bld(p.keep); if (!K) continue; const [dx, dz] = w.door(K), n = w.nav.nearest(dx + w.rng.range(-4, 4), dz + w.rng.range(1, 5), p.id, nodeOf(w, u), 5); if (n < 0) { u.wait = w.t + 200; continue; } [u.hx, u.hz] = spot(w, n); u.st2 = 3; u.tr = 0; }
}
function puls(w, p, a) {
  if (w.over) return; if (w.t % W === 0) gewissen(w, p); // nach dem Ende der Partie reift nichts mehr nach
  if (p.stats.lost > a.l) { a.tote += p.stats.lost - a.l; a.tt = w.t; } a.l = p.stats.lost; if (a.tote && w.t - a.tt > BAL.YEAR) a.tote = 0;
  const feind = bedroht(w, p); if (a.akt) { warten(w, p, a, feind); for (const r of a.ruf || []) r.t = w.t; } reife(w, p, a); if (!a.akt && a.ruf?.length) return bestellt(w, p, a);
  if (!a.akt && w.t >= a.n && !feind && !w.over && w.t - (w.flags.evs?.at(-1)?.[0] ?? -1e9) >= TAKT.ereignis) komm(w, p, a);
}
function warten(w, p, a, feind) {
  const k = a.akt, u = w.unit(k.uid) || (k.brief && { x: k.hin[0][0], z: k.hin[0][1], y: w.hAt(...k.hin[0]) }); if (!u || u.hp <= 0) return verfall(w, a); if (!k.st) { if (w.t - k.t > 4000) verfall(w, a); return; } // unterwegs erschlagen oder verirrt
  k.duck = feind ? 1 : 0; if (feind) k.bis += 10; // im Gefecht läuft keine Frist
  gruppe(k).forEach((id, i) => { const g = w.unit(id); if (!g || g.st2 !== 1) return; const t = w.t - k.da + g.id * 37; setAnim(w, g, TIER.has(g.kind) ? (g.kind !== 'oxcart' && t % 260 < 130 ? 'eat' : 'idle') : feind ? 'ill' : g.carry ? 'idle' : !i ? (t % 160 < 100 ? 'talk' : 'idle') : t % 340 < 60 ? 'talk' : 'idle'); if (!i && w.t % 50 === 0) blick(w, p, g, k.zu0); });
  if (w.t < k.bis) return; const F = FAELLE[k.id], S = stummVon(F), j = F.stumm?.wie;
  if (j !== undefined) vollzug(w, p, a, F.wahl[j], j, rechne(w, p, F.wahl[j], lage(w, p, k), true).L); // ohne Antwort gilt eine der Antworten, bezahlt wird höchstens, was da ist
  else { const L = S ? rechne(w, p, { bringt: { ...F.stumm?.bringt, zuht: S.zuht, pop: S.pop } }, lage(w, p, k)).L : []; buche(w, p, L, k.id + ':stumm', u); schluss(w, a, -1); if (F.stumm?.saat) sae(w, a, F.stumm.saat, k.m, [w.t, k.id, -1], lage(w, p)); if (!k.vorort) heim(w, a, gruppe(k), k.her, 0); }
  for (const t of F.stumm?.tun || []) run(w, t);
}
// Reif gewordene Folgen: eine Nachricht wirkt sofort, ein Folgefall wartet auf den nächsten Besuchstermin. Nie zwei Nachrichten auf einmal
function reife(w, p, a) {
  for (const s of a.saat) {
    if (s.f || w.t < s.t) continue; const Q = SAAT[s.id]; if (!Q) { a.saat = a.saat.filter(q => q !== s); return; } const l = a.post.at(-1); if (l && w.t - l.t < 200) return;
    const k = lage(w, p, s), L = Q.los.map((q, j) => ({ q, j, g: q.ok && !q.ok(k, s) ? 0 : wert(q.w, k, s) ?? 1 })).filter(e => e.g > 0); if (!L.length) { a.saat = a.saat.filter(q => q !== s); return; } const e = w.rng.weighted(L, e => e.g);
    if (e.q.fall) { s.f = e.q.fall; continue; } a.saat = a.saat.filter(q => q !== s); const P = rechne(w, p, e.q, k, true).L, o = buche(w, p, P, s.id + ':' + e.j); if (e.q.saat) sae(w, a, e.q.saat, s.m, s.v, k); a.post.push({ t: w.t, s: s.id, j: e.j, v: s.v, L: P, x: o.x, z: o.z }); if (a.post.length > 20) a.post.shift(); return;
  }
}
// Wer kommt als Nächstes? Zuerst wartende Vorgeschichten, sonst einer, der zur Lage passt und länger nicht da war
export function moeglich(w, p, k = lage(w, p)) { const a = hofVon(w, p), L = []; for (const id in FAELLE) { const F = FAELLE[id]; if (F.folge || (F.kirche && k.heide) || (a.mal[id] !== undefined && w.t - a.mal[id] < TAKT.pause) || (F.ok && !F.ok(k))) continue; const g = wert(F.w, k) ?? 1; if (g > 0) L.push({ id, g }); } return L; }
function komm(w, p, a) {
  const s = a.saat.find(q => q.f && FAELLE[q.f]); let id = s?.f; if (!id && w.opt.audienz === 'ruf') return; if (!id) { const L = moeglich(w, p); if (L.length) id = w.rng.weighted(L, e => e.g).id; } if (!id || !beginne(w, p, id, s)) a.n = w.t + 300 + w.rng.int(200);
}
