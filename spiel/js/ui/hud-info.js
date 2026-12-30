// Wissen der Oberfläche: alles Anzeigbare aus Spieldaten und Welt errechnet. Ohne DOM, läuft auch in Node.
import { PARTEIEN } from '../data/parteien.js';
import { torKaputt } from '../sim/bresche.js';
export { repKosten } from '../sim/bresche.js';
import { carrying } from '../sim/litters.js';
import { FRAKTIONEN, gegnerInfo } from '../data/fraktionen.js';
import { BLD, MENU, WALLS, WALL_BY_K } from '../data/buildings.js';
import { GOODS, FOODS, LUX, ARMS, STOCK } from '../data/goods.js';
import { UNITS, STANCE } from '../data/units.js';
import { school } from '../data/drill.js';
import * as BAL from '../data/balance.js';
import { popFactors, houseCap } from '../sim/people.js';
import { drueckt } from '../sim/rat.js';
import { zuWeit } from '../sim/wege.js';
import { tempo } from '../sim/jobs.js';
import { werkzeit } from '../sim/tageslauf.js';
import { wegTakte } from '../sim/gewerk.js';
import { GEWERKE, GRIFF } from '../data/gewerke.js';
import { REIFT } from '../data/gewerke-hof.js';
import { ANWEG } from '../sim/reife.js';
import { SPOTS } from '../data/spots/index.js';
import { TAGWERK } from '../data/tageslauf.js';
import { EVENTS } from '../sim/events.js';
import { taetigkeit } from '../sim/musse.js';
import { JOB_KIND } from '../data/kinds.js';
import { BERUFE } from '../data/person.js';
import { SCHIFF } from '../data/preussen/werte.js';
import { KX, KZ } from '../data/preussen/karten.js';
import { MARIENBURG_TORE } from '../data/castles.js';

const lade = async f => { try { return await import(f); } catch { return {}; } };
const ANFUEHRER = Object.fromEntries(Object.values(FRAKTIONEN).map(F => [F.leiter, gegnerInfo(F.id)]));
export const [TX, LN, LD] = await Promise.all([lade('../data/texts.js'), lade('../data/lines.js'), lade('../data/lords.js').then(m => ({ ...m, LORDS: { ...m.LORDS, ...ANFUEHRER } }))]); // Texte, Sprüche, Burgherren und die Anführer der Parteien

export const LAGER = { stock: 'Lagerplatz', food: 'Kornspeicher', lux: 'Hofküche', arms: 'Rüstkammer', horse: 'Stall' };
export const LAGERBAU = { stock: 'stock', food: 'granary', lux: 'kitchen', arms: 'armoury', horse: 'stable' };
export const RANG = (p, r = p.rank) => BAL.RANKS[kl(r, 1, 8) - 1][p.sex === 'f' ? 'f' : 'm'];
const kl = (v, a, b) => (v < a ? a : v > b ? b : v), W = BAL.WEEK;
export const ding = t => BLD[t] || WALLS[t];
export const ware = g => (g === 'gold' ? 'Gold' : g === 'honour' ? 'Ehre' : GOODS[g]?.n || g);
export const summe = (p, L) => { let s = 0; for (const g of L) s += p.goods[g]; return s; };
export const hat = (p, g) => (g === 'gold' ? p.gold : g === 'honour' ? p.honour : p.goods[g]);

// ---------- Bauen ----------
// Karten je Reihe im Baupult. Zwei Buchstabenreihen der Tastatur liegen wie die zwei Kartenreihen
export const spalten = n => (n > 8 ? Math.ceil(n / 2) : Math.max(4, Math.ceil(n / 2)));
// Karten eines Reiters im Baupult: Das eigene Bauwerk der Partei kommt ans Ende. Wird dadurch die Reihe länger, steht es am Ende der ersten Reihe. So behält jede andere Karte ihre Taste
export const bauReihe = (k, partei) => { const e = PARTEIEN[partei]?.bauwerk, L = MENU[k], n = L.length, sp = spalten(n); if (!e || BLD[e.id]?.cat !== k) return L; const i = spalten(n + 1) > sp ? sp : n; return [...L.slice(0, i), e.id, ...L.slice(i)]; };
// Warum geht es nicht? Gleiche Reihenfolge wie world.canBuild
export function sperre(w, p, t) {
  const d = ding(t); if (!d) return { k: 'weg', txt: '' }; if (d.partei && d.partei !== p.partei) return { k: 'weg', txt: `Das baut nur: ${PARTEIEN[d.partei]?.kurz || d.partei}` }; if (p.locked?.includes(t)) return { k: 'mission', txt: 'In dieser Mission nicht verfügbar' }; if (p.rank < (d.rank || 1)) return { k: 'rang', r: d.rank, txt: d.rank > p.maxRank ? `Rang ${d.rank} ist in dieser Mission nicht erreichbar` : `Erst ab Rang ${RANG(p, d.rank)}` };
  if (d.max && w.count(p.id, t, true) >= d.max) return { k: 'max', txt: d.max === 1 ? 'Davon gibt es schon eins' : `Mehr als ${d.max} sind nicht erlaubt` }; for (const [g, n] of Object.entries(d.cost)) if (hat(p, g) + 1e-6 < n) return { k: 'fehlt', g, txt: `Es fehlt ${ware(g)}: ${Math.ceil(n - hat(p, g))}` }; return null;
}
// Was geht hinein, was kommt heraus (für Karten und Hinweise)
export function fluss(t, i = 0) {
  const d = BLD[t], j = d?.job, E = o => Object.keys(o || {}); if (!j) return { ein: [], aus: [] };
  switch (j.k) { case 'craft': { const r = j.rec[i] || j.rec[0]; return { ein: E(r.in), aus: E(r.out) }; } case 'farm': case 'wood': case 'quarry': case 'fish': return { ein: [], aus: E(j.out) }; case 'herd': return { ein: [], aus: [...E(j.out), ...E(j.by)] }; case 'hunt': return { ein: [], aus: [...E(j.out), ...E(j.by), ...(j.lux ? [j.lux] : [])] }; case 'inn': return { ein: ['ale'], aus: [] }; case 'priest': return { ein: ['candle'], aus: [] }; case 'dance': return { ein: ['robe'], aus: [] }; case 'stable': return { ein: [], aus: ['horse'] }; } return { ein: [], aus: [] };
}
export const erzeugnisse = t => (BLD[t]?.job?.rec?.length > 1 ? BLD[t].job.rec.map((r, i) => ({ i, g: Object.keys(r.out)[0], ein: r.in })) : []);
// Kette: welche Betriebe liefern zu oder nehmen ab
export const kette = t => { const f = fluss(t), S = new Set(); if (!f.ein.length && !f.aus.length) return S; for (const u in BLD) { if (u === t) continue; for (const i of BLD[u].job?.rec ? BLD[u].job.rec.keys() : [0]) { const q = fluss(u, i); if (q.aus.some(g => f.ein.includes(g)) || q.ein.some(g => f.aus.includes(g))) S.add(u); } } if (t === 'quarry' || t === 'ironmine') S.add('oxpost'); if (t === 'oxpost') { S.add('quarry'); S.add('ironmine'); } return S; };

// So viele Kämpfer dieser Art lassen sich im Augenblick ausheben
export const moeglich = (w, p, t) => { const u = UNITS[t]; if (w.canRecruit(p, t)) return 0; let n = (p.mods.limit || 320) - w.units.reduce((a, q) => a + (q.pl === p.id && q.mil ? 1 : 0), 0); n = Math.min(n, Math.floor(p.gold / u.gold), u.merc ? 1e9 : p.idle); for (const g in u.kit) n = Math.min(n, Math.floor(p.goods[g] / u.kit[g])); if (u.honour) n = Math.min(n, Math.floor(p.honour / u.honour)); return Math.max(1, n); };
const NAH = 9, FLEISS = 0.9; // Kacheln vom Betrieb zum Lager, wenn die Wege kurz sind. Ein Zehntel der Arbeitszeit geht für Schwätzchen, Regen und das Bier am Abend drauf
// Feld und Garten je Woche: Umlauf aus Wachsen und Ernten mit den Ketten des Regiebuchs. weg: ein Gang zum Lager, zeit: Anteil des Tages, an dem gearbeitet wird
function feldertrag(w, p, t, b, weg, zeit) {
  const j = BLD[t].job, n = BLD[t].w, voll = Object.values(j.out)[0], G = GEWERKE[p.bauweise + ':' + t] || GEWERKE[t], s = w ? w.time().season : 1, extra = w?.flags?.grow || 1, D = K => gangdauer(p, t, G, K), summe = L => L.reduce((a, r) => a + D(r.kette), 0);
  if (!G.fest) { // Obst, Wein, Hopfen, Kraut: Es wächst, während sie schon wieder pflegt oder das andere Beet bestellt, geerntet wird Stück für Stück
    const wuchs = j.grow / (BAL.GROW[s] * TAGWERK.wuchs * G.wuchs * extra * (b?.hang ? j.hill.k : 1)), U = G.umlauf || 1; return voll * W / (Math.max(wuchs, G.phasen[0] ? summe(G.phasen[0]) / U / zeit : 0) + (summe(G.phasen[2]) / U + voll / j.trip * 2 * weg) / zeit);
  }
  const korn = Math.max(REIFT.kurz, REIFT.korn[n > 1 ? 1 : 0] / extra), saat = D(G.phasen[0][0].kette);
  if (s === 3) return n * j.trip * W / ((G.drusch[n > 1 ? 1 : 0] + 2 * weg) / zeit) * (1 - saat / zeit / BAL.SEASON); // im Winter wird gedroschen, sobald die angefangene Saat im Boden ist
  return voll * W / (korn - ANWEG + (saat / 2 + Math.min(...G.phasen[2].map(r => D(r.kette))) + 2 * weg) / zeit); // die erste Hälfte des Ackers reift zuerst, und wer zuerst vom Lager zurück ist, sät wieder
}
// So viele Takte dauert eine Kette des Regiebuchs vom Tor bis wieder zum Tor
const DAUER = new WeakMap();
function gangdauer(p, t, G, K) {
  let T = DAUER.get(K); if (T) return T; const tor = (SPOTS[p.bauweise + ':' + t] || SPOTS[t]).door, ort = q => (q === 'tor' ? tor : G.platz[q]); let a = 'tor'; T = 0;
  for (const s of [...K, { p: 'tor', t: 0 }]) { if (s.p !== a) { const P = [ort(a), ...(G.weg[a + '>' + s.p] || G.weg[s.p + '>' + a]?.slice().reverse() || []), ort(s.p)]; for (let i = 1; i < P.length; i++) T += wegTakte(Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); a = s.p; } T += s.t ?? GRIFF; }
  DAUER.set(K, T); return T;
}
// Verbrauch und Ertrag je Woche bei voller Belegschaft und kurzen Wegen. Arbeitstempo, Schritt der Leute, Arbeitszeit und Wuchs sind die Werte, mit denen auch die Simulation rechnet
export function proWoche(w, p, t, i = 0, b = null) { // b: das gesetzte Haus, falls es schon steht (Hanglage)
  const d = BLD[t], j = d?.job; if (!j) return null; const G = p.guilds || {}, k = tempo(p, t), ein = {}, aus = {}, n = d.w || 1, zeit = werkzeit(t) * FLEISS, WA = W * zeit, put = (o, g, v) => { o[g] = (o[g] || 0) + v; };
  const weg = NAH / (0.175 * TAGWERK.gehen * (G.carters ? 1.12 : 1)) + 3; // ein Gang, einfach
  switch (j.k) {
    // Er holt jede Zutat und trägt jedes Erzeugnis fort. Liegt beides im selben Lager, nimmt er auf dem Rückweg gleich die nächste mit
    case 'craft': { const r = j.rec[i] || j.rec[0], m = r.batch || 1, E = Object.entries(r.in), A = Object.entries(r.out), wege = 2 * (E.length + A.length) - (E.length && GOODS[E[0][0]].s === GOODS[A.at(-1)[0]].s ? 2 : 1), c = WA / (r.t * m / k + wege * weg + 12) * n * m; for (const [g, v] of E) put(ein, g, v * c); for (const [g, v] of A) put(aus, g, (v + (g === 'bread' && G.bakers ? 2 : 0)) * c); break; }
    case 'wood': put(aus, 'wood', WA / (170 / k + weg * 3.4) * j.out.wood * n); break;
    case 'quarry': { const g = Object.keys(j.out)[0]; put(aus, g, WA / (j.t / k + 3) * n); break; }
    case 'farm': put(aus, Object.keys(j.out)[0], feldertrag(w, p, t, b, weg, zeit)); break;
    case 'herd': { const T = j.t / k + weg * 2 + 70, c = WA / T * n; for (const [g, v] of Object.entries(j.out)) put(aus, g, v * c); for (const [g, v] of Object.entries(j.by || {})) put(aus, g, v * c / j.byEvery * 0.8); break; }
    case 'hunt': { const c = WA / (120 / k + 380); put(aus, 'meat', j.out.meat * c); put(aus, 'hide', c); put(aus, j.lux, c / j.luxEvery); break; }
    case 'fish': put(aus, 'fish', WA / (j.t / k + weg * 4) * j.out.fish); break;
    case 'inn': put(ein, 'ale', BAL.INN_COVERS * BAL.ALE_PER_HEAD * (G.brewers ? 0.7 : 1)); break;
    case 'priest': put(ein, 'candle', d.faith * 2 / 3); break;
    case 'dance': put(ein, 'robe', j.robes / 5); break;
    case 'stable': put(aus, 'horse', WA / (j.t / k + 40)); break;
    default: return null;
  } return { ein, aus };
}
// Wie viele Leute eine Wochenmenge Speisen ernährt
export const satt = (p, n) => Math.floor(n / Math.max(0.05, BAL.RATIONS[p.ration].use || 0.25));

// ---------- Zustand eines Betriebs ----------
const WARUM = {
  need: g => `Es fehlt ${ware(g)}`, full: k => (k === 'horse' ? 'Der Stall ist voll' : `${LAGER[k]} voll`), nostore: k => `Kein Platz zum Abliefern: ${LAGER[k]} bauen`, notree: 'Kein ausgewachsener Baum in der Nähe', forestfull: 'Der Wald steht dicht, es ist nichts zu tun', pilefull: 'Der Haufen ist voll, die Fuhre fehlt', nopile: 'Es liegt nichts zum Abholen bereit', nogame: 'Kein Wild in Reichweite', nowater: 'Kein Platz am Ufer',
};
// Ein voller Wald ist ein guter Zustand. Eine fehlende Ressource trägt
// dagegen das Kreuz am Warenbild. In der Warenwahl bleibt das Bild frei.
const GRUNDBILD = {
  notree: 'notree', forestfull: 'forestfull', pilefull: 'pilefull', nopile: 'nopile', nogame: 'nogame', nowater: 'nowater',
  noway: 'noway', workers: 'noworker', full: 'full', nostore: 'nostore', danger: 'angriff', building: 'bauen', off: 'aus',
};
export function warum(code) {
  if (!code) return null; const [k, a] = code.split(':'), T = TX.WHY?.[code] ?? TX.WHY?.[k] ?? WARUM[k], t = typeof T === 'function' ? T(a) : T;
  const bild = k === 'need' && Object.hasOwn(GOODS, a) ? 'need:' + a : Object.hasOwn(GRUNDBILD, k) ? GRUNDBILD[k] : 'warnung';
  return { k, a, txt: String(t || code).replace(/\.$/, ''), rat: TX.WHYFIX?.[code] ?? TX.WHYFIX?.[k] ?? '', bild };
}
const ZUM = { stock: 'zum Lagerplatz', food: 'zum Kornspeicher', lux: 'zur Hofküche', arms: 'zur Rüstkammer', horse: 'zum Stall' }, EIN = { stock: 'Ein Lagerplatz', food: 'Ein Kornspeicher', lux: 'Eine Hofküche', arms: 'Eine Rüstkammer', horse: 'Ein Stall' };
const LEISE = { forestfull: 1, nopile: 1, 'full:horse': 1, pilefull: 0 };
// Haben gerade alle frei? Dann steht der Betrieb, ohne dass etwas hakt (u.pause, js/sim/tageslauf.js). Hakt es wirklich, geht das vor
const RUHE = { schlaf: ['Nachtruhe', 'aus'], schenke: ['Feierabend, die Leute sitzen beim Bier', 'b:inn'], wetter: ['Wartet das Unwetter ab', 'storm'], alarm: ['Alle haben sich in Sicherheit gebracht', 'angriff'], feuer: ['Alle helfen beim Löschen', 'feuer'], fest: ['Alle sind auf dem Fest', 'feast'], braut: ['Hier wird heute geheiratet', 'feast'] };
const ruhe = (w, b) => { if (!b.on || !b.ws?.length || (b.why && !LEISE[b.why])) return null; let g = ''; for (const id of b.ws) { const u = w.unit(id), a = u && grund(w, u); if (!a || !RUHE[a]) return null; if (g !== 'schlaf') g = a; } return { s: 1, txt: RUHE[g][0], bild: RUHE[g][1] }; };
// Nur die Tore, die beim Start der Belagerung am Platz des Burgplans stehen.
export function torname(w, b) {
  if (!b.gate || w.mission?.id !== 'mb9' || b.pl !== 0 || !(b.born < 0)) return null;
  for (const [name, schritt] of MARIENBURG_TORE) {
    const [, t, x, z, rot] = schritt;
    if (b.t === t && b.rot === rot && b.x === KX + x && b.z === KZ + z) return name;
  }
  return null;
}
export const brandrest = b => b.t === 'mb_pfaehle' || b.t === 'mb_brandstatt';
// Eine Reparatur betrifft nur den Rest. Das ursprüngliche Bauwerk bleibt zerstört.
export const nurTruemmer = b => brandrest(b) && b.hp >= b.mhp - 0.5 && !(b.burn > 0) && b.prog >= 1;

// s: 0 läuft, 1 ruht (gewollt), 2 hakt, 3 schlimm
export function lage(w, b) {
  const R = b.prog >= 1 && !(b.burn > 0) && BLD[b.t].w ? ruhe(w, b) : null; if (R) return R;
  if (b.erobert) return { s: 0, txt: 'Erobert · Entscheidung offen', bild: 'krone' };
  if (b.vogtei) return { s: 0, txt: `${b.vogtei.name} · liefert Tribut`, bild: 'krone' };
  const d = BLD[b.t]; if (b.t === 'siegetent') return { s: 0, txt: `Hier entsteht: ${UNITS[b.eng]?.n || 'ein Gerät'}`, bild: 'bauen', f: Math.min(1, b.bp / (UNITS[b.eng]?.build || 1)) }; if (b.prog < 1) return { s: 0, txt: 'Im Bau', bild: 'bauen', f: b.prog }; if (b.burn > 0) return { s: 3, txt: 'Es brennt', bild: 'feuer', f: b.burn }; if (b.pl === -1 && b.t !== 'hamlet') return { s: 1, txt: 'Steht leer', bild: 'aus' };
  if (d.job || d.w) { if (!b.on) return { s: 1, txt: 'Stillgelegt', bild: 'aus' }; if (b.shun > w.t && b.why === 'danger') { const q = warum('danger'); return { s: 2, txt: q.txt, bild: 'angriff', code: q }; } if (d.w && !(b.ws || []).length) { const p = w.pl[b.pl]; return { s: 2, txt: p && p.idle > 0 ? 'Die Arbeitskraft ist unterwegs' : 'Niemand ist frei zum Arbeiten', bild: p && p.idle > 0 ? 'leute' : 'noworker' }; } const q = warum(b.why); if (q) return { s: LEISE[b.why] ? 1 : 2, txt: q.txt, bild: q.bild, code: q }; const f = zuWeit(w, b); if (f) return { s: 0, txt: `Weiter Weg ${ZUM[f.art]}`, bild: 'b:' + LAGERBAU[f.art], weit: f.n, arg: f.arg, code: { k: 'weit', rat: `${Math.round(f.n)} Kacheln zu Fuß. ${EIN[f.art]} in der Nähe hilft${d.job.k === 'quarry' && !f.fuhre ? ', ein Ochsengespann auch' : ''}.` } }; return { s: 0, txt: b.busy ? 'Arbeitet' : 'Läuft', bild: 'arbeit' }; }
  if (b.gate) {
    const tor = torKaputt(b), bau = b.hp < b.mhp - 0.5;
    if (tor || bau) return {
      s: b.gate.br || b.hp < b.mhp * 0.33 ? 3 : 2, bild: 'reparieren',
      txt: tor && bau ? 'Torbau und Flügel beschädigt' : b.gate.br ? 'Tor aufgebrochen' : tor ? 'Torflügel beschädigt' : 'Torbau beschädigt',
    };
  }
  if (nurTruemmer(b)) return { s: 1, txt: b.t === 'mb_pfaehle' ? 'Brücke abgebrannt' : 'Haus abgebrannt', bild: 'raze' };
  if (b.hp < b.mhp * 0.66 || brandrest(b)) return { s: 2, txt: b.hp < b.mhp * 0.33 ? 'Schwer beschädigt' : 'Beschädigt', bild: 'reparieren' }; return { s: 0, txt: 'In gutem Zustand', bild: 'haken' };
}
// Alles, was hakt: eine Zeile je Ursache und Gebäudeart
export function haken(w, p) { const M = new Map(); for (const b of w.blds) { if (b.pl !== p.id || b.prog < 1 || b.att) continue; const l = lage(w, b); if (l.s < 2 && !l.arg) continue; const k = b.t + '|' + l.txt; let q = M.get(k); if (!q) M.set(k, q = { k, t: b.t, l, ids: [] }); q.ids.push(b.id); if (l.s > q.l.s) q.l = l; } return [...M.values()].sort((a, b) => b.l.s - a.l.s || b.ids.length - a.ids.length); }
export const schnitt = b => { const H = b.hist4 || [], m = {}; if (!H.length) return m; for (const q of H) for (const g in q) m[g] = (m[g] || 0) + q[g]; for (const g in m) m[g] /= H.length; return m; };

export function torZustand(b) {
  const g = b.gate, prozent = (v, m) => !m || v >= m - 0.5 ? '100 %' : Math.min(99, Math.max(1, Math.round(100 * v / m))) + ' %';
  return `Torflügel ${g.br ? 'aufgebrochen' : prozent(g.hp, g.mhp)} · ${b.t === 'gateWood' ? 'Holzbau' : 'Mauerwerk'} ${prozent(b.hp, b.mhp)}`;
}

export function repText({ ok, cost, why }) {
  const preis = Object.entries(cost).map(([g, n]) => n + ' ' + ware(g)).join(' · ');
  return [preis || (ok && 'Ohne Material'), why].filter(Boolean).join(' · ');
}
export const abriss = (w, b) => { const k = b.burn > 0 ? 0 : w.t - b.born < BAL.UNDO_TICKS ? 1 : BAL.REFUND * b.hp / b.mhp, c = {}; for (const [g, n] of Object.entries(BLD[b.t].cost)) { const v = Math.floor(n * k + 1e-6); if (v) c[g] = v; } return c; };
// Zusammenhängendes Mauerstück ab einer Kachel (höchstens 900)
export function mauerzug(w, x, z, pl) {
  const N = w.N, i0 = z * N + x, own = w.wown[i0], S = new Set([i0]), q = [i0], arten = {}; let hp = 0, mhp = 0, kap = 0; if (!w.wk[i0]) return null;
  for (let a = 0; a < q.length && q.length < 900; a++) { const i = q[a], d = WALL_BY_K[w.wk[i]], m = w.wallHp(i); arten[d.id] = (arten[d.id] || 0) + 1; hp += Math.min(m, w.whp[i]); mhp += m; if (w.whp[i] < m * 0.99) kap++; for (const j of [i + 1, i - 1, i + N, i - N]) if (!S.has(j) && w.wk[j] && w.wown[j] === own) { S.add(j); q.push(j); } }
  const pts = q.map(i => [i % N, (i / N) | 0]), kost = L => { const c = {}; for (const [a, b] of L) { const i = b * N + a, d = WALL_BY_K[w.wk[i]]; if (!d) continue; const [g, n] = Object.entries(d.cost)[0], f = Math.max(0, 1 - w.whp[i] / w.wallHp(i)); if (f > 0.01) c[g] = (c[g] || 0) + n * f; } for (const g in c) c[g] = Math.ceil(c[g]); return c; };
  return { pts, n: q.length, hp, mhp, kap, arten, own, mein: own === pl, d: WALL_BY_K[w.wk[i0]], h: w.whp[i0], mh: w.wallHp(i0), kost, eins: [[x, z]] };
}

// ---------- Volk ----------
// Namen der Anordnungen als ganze Wendung
export const abgabeName = i => BAL.TAXES[i].n + (i > 1 && i < 8 ? ' Abgaben' : ''), rationName = i => BAL.RATIONS[i].n + ' Rationen', regimentName = i => BAL.REGIME[i].n + 'es Regiment', zumRang = (p, r) => (p.sex === 'f' ? 'zur ' : 'zum ') + RANG(p, r);
// The census runs every ten ticks. Share the HUD's tax scan across frames until a building changes.
const housingCache = new WeakMap();
function housing(w, p) {
  const cached = housingCache.get(p);
  if (cached && cached.version === p.bver && cached.alive === p.alive) return cached;
  let capacity = 0, taxable = 0;
  for (const b of w.blds) if (b.pl === p.id) {
    const beds = houseCap(b);
    if (!beds) continue;
    capacity += beds;
    taxable += beds * (b.t === 'house' ? BLD.house.tax[b.lvl] : 1);
  }
  const result = { version: p.bver, alive: p.alive, capacity, taxFactor: capacity ? taxable / capacity : 1 };
  housingCache.set(p, result);
  return result;
}
export const homes = (w, p) => Math.max(0, housing(w, p).capacity - (p.leer || 0));

export function abgaben(w, p, v = p.tax) { // Gold je Woche, wie in weekly()
  const g = BAL.TAXES[v].g * p.people; return g > 0 ? g * housing(w, p).taxFactor * p.mods.income : p.gold < -g ? 0 : g;
}
export function kost(p, v = p.ration) { const da = summe(p, FOODS), je = BAL.RATIONS[v].use * p.people; return { da, je, wochen: je > 0 ? da / je : Infinity, arten: FOODS.filter(g => p.goods[g] >= 1).length }; }
export const offen = (w, p) => w.blds.reduce((n, b) => n + (b.pl === p.id && b.on && b.prog >= 1 && BLD[b.t].w ? Math.max(0, BLD[b.t].w - (b.ws || []).length) : 0), 0); // Stellen, die in laufenden Betrieben noch frei sind
function withHomes(w, p) {
  const beds = homes(w, p);
  return beds === p.homes ? p : { ...p, homes: beds };
}
// Zuzug je Minute bei einfachem Tempo, mit denselben Werten wie die Simulation
export const proMinute = p => Math.round(600 / BAL.arrival(p.pop) * BAL.zuzug(p.homes - p.people));
// Warum gerade (k)einer zuzieht: kurz für die Leiste, satz für den Hinweis. Und wenn zum Ausheben niemand frei ist: grund für die Tafel (eine Zeile), hilft für die Meldung
export function zuzug(w, player) {
  const p = withHomes(w, player);
  const n = offen(w, p), halt = 'Halte Betriebe an, die du gerade nicht brauchst.', bau = 'Baue Wohnhäuser.';
  if (p.people > p.homes) return { kurz: 'voll', satz: `Es fehlen Betten. ${bau}`, grund: 'Es fehlen Betten', hilft: bau };
  if (p.pop < BAL.POP_TIP) return { kurz: '', satz: 'Bei dieser Stimmung zieht niemand zu. Im Gegenteil.', grund: 'Bei der Laune kommt keiner', hilft: `Erst ab ${BAL.POP_TIP} Stimmung ziehen Leute zu.` };
  if (p.people >= p.homes) return { kurz: 'voll', satz: 'Alle Betten sind belegt. Neue Wohnhäuser bringen neue Leute.', grund: 'Alle Betten sind belegt', hilft: bau };
  if (p.full) return { kurz: 'Land voll', satz: 'Das Land ist voll. Mehr Leute trägt diese Karte nicht.', grund: 'Das Land ist voll', hilft: halt };
  if (p.idle >= BAL.warten(p.homes)) return { kurz: 'wartet', satz: `${p.idle} Leute suchen schon Arbeit. Weitere kommen erst, wenn die ersten welche haben.`, grund: '', hilft: '' };
  return { kurz: '', satz: `Zurzeit ziehen etwa ${proMinute(p)} Leute je Minute zu. Bessere Stimmung und mehr leere Betten bringen mehr.${p.idle < 1 && n ? ' Offene Stellen besetzen sie zuerst.' : ''}`, grund: n ? (n === 1 ? '1 offene Stelle geht vor' : `${n} offene Stellen gehen vor`) : 'Der Nächste ist unterwegs', hilft: n ? halt : '' };
}
// Was von der Summe in einer Woche ankommt, in Worten: sonst geht die Rechnung in der Tafel nicht auf
export const anteil = s => { const n = Math.round(s.sum * 10) / 10, t = `${n < 0 ? '−' : '+'}${String(Math.abs(n)).replace('.', ',')}`; return !n ? '' : Math.abs(n * BAL.POP_RATE) > BAL.POP_MAXSTEP ? `von ${t} kommen höchstens ${BAL.POP_MAXSTEP} an` : `die Hälfte von ${t}`; };
export function stimmung(w, p, o) { const L = popFactors(w, withHomes(w, p), o), sum = L.reduce((a, f) => a + f.v, 0), d = kl(sum * BAL.POP_RATE, -BAL.POP_MAXSTEP, BAL.POP_MAXSTEP); return { L: L.slice().sort((a, b) => b.v - a.v), sum, d, dann: kl(p.pop + d, 0, 100) }; }
// Sinkt die Stimmung: woran es am meisten liegt, als Wort für die Leiste und als Rat für den Hinweis
const LAST = { food: 'Essen', tax: 'Abgaben', crowd: 'Enge', regime: 'Strenge', want: 'Glaube', waste: 'Unrat', crime: 'Diebe', sick: 'Fieber', claims: 'Ansprüche', 'ev:dead': 'Trauer' };
export function last(w, p, s) { const d = s.d < -0.05 ? drueckt(w, p, s.L) : null; return d && { kurz: LAST[d.id] || '', n: TX.lastName(d), hilft: TX.abhilfe(d) }; }
const POSTEN = { food: 'Verpflegung', variety: 'Abwechslung', tax: 'Abgaben', ale: 'Bier', faith: 'Glaube', want: 'Unerfüllter Wunsch', crowd: 'Wohnungsnot', regime: 'Regiment', waste: 'Unrat', rats: 'Ratten', crime: 'Diebe', sick: 'Krankheit', decor: 'Zierrat', bath: 'Badehaus', bonus: 'Besondere Bauten', feast: 'Festmahl', dead: 'Trauer' };
export const posten = f => { const ev = f.id.startsWith('ev:'), k = ev ? f.id.slice(3) : f.id, t = TX.POPN?.[f.id] ?? TX.POPN?.[k]; return (typeof t === 'string' ? t : t?.n) || (ev ? f.n || EVENTS[k]?.n || k : POSTEN[k] || f.n || k); };
export const postenRat = f => { const t = TX.POPN?.[f.id] ?? TX.POPN?.[f.id.replace('ev:', '')]; return typeof t === 'object' && t ? t : null; }; // { n, d, fix }

// ---------- Meldungen ----------
const nb = t => BLD[t]?.n || 'Ein Gebäude';
const MELD = {
  wallFell: 'Ein Mauerstück ist gefallen', lostBuilding: a => `Verloren: ${nb(a)}`, campDone: a => `Räuberlager ausgehoben. In der Truhe lagen ${a} Gold`, fire: a => `Feuer: ${nb(a)} brennt`, attack: 'Der Feind greift an', gateLost: 'Ein Tor ist in Feindeshand', gateWon: 'Das Tor ist unser', torBruch: 'Das Tor ist aufgebrochen', torOffen: 'Das Tor ist offen, hinein', siteWon: a => `${a} beliefert jetzt dich`, siteLost: a => `${a} haben wir verloren`, lordDead: 'Der Burgherr ist gefallen', lordHurt: 'Der Burgherr ist in Bedrängnis', vipHurt: a => `${a || 'Gefährte'} ist in Bedrängnis`,
  popLow: 'Die ersten Leute packen ihre Karren', popFalling: 'Die Stimmung im Volk sinkt', speiseWeg: 'Eine Speise ist ausgegangen', bierWeg: 'Das Bier wird knapp', segenWeg: 'Der Segen bleibt aus', ansprueche: 'Der Ort wächst und will mehr', wunsch: 'Das Volk hat einen Wunsch', starving: 'Der Kornspeicher ist leer', foodLow: 'Die Speisen reichen keine drei Wochen mehr', rats: 'Ratten in den Gassen', sick: 'Jemand liegt krank danieder', fieber: 'Jemand ist am Fieber gestorben', crimeFirst: 'Ein Dieb schleicht durch die Gassen', theft: 'Es wurde gestohlen', feast: 'Das Festmahl beginnt', joust: 'Das Turnier ist eröffnet', dance: 'In der Kemenate wird getanzt',
  rank: (a, p) => `Neuer Rang: ${RANG(p, a)}`, guild: a => `Meisterbrief verliehen: ${a}`, noDock: 'Das Ebenhoch findet keine Mauer', docked: 'Das Ebenhoch hat angelegt', outOfRange: 'Das Ziel ist zu weit weg', tooClose: 'Das Ziel ist zu nah', moatInWay: 'Ein Wassergraben ist im Weg', noAmmo: 'Die Steine sind verschossen', claimed: 'Das Gerät ist erobert', noWay: 'Dorthin führt kein Weg', tunnelWet: 'Der Stollen ist abgesoffen', engineReady: a => `Einsatzbereit: ${UNITS[a]?.n || 'Belagerungsgerät'}`, noPitch: 'Dem Kessel fehlt das Pech', banditRaid: 'Räuber sind im Anmarsch', cartStuck: 'Eine Fuhre steckt fest', cartLost: 'Eine Fuhre ist verloren', questDone: 'Auftrag erledigt', questLate: 'Eine Frist ist verstrichen', unlock: a => `Neu im Baumenü: ${(Array.isArray(a) ? a : [a]).map(t => ding(t)?.n || UNITS[t]?.n || t).join(', ')}`, wave: 'Ein fremdes Heer rückt an',
};
const MBILD = {
  leibwehr: 'defend', torrat: 'tor', schonBald: 'sanduhr', schonEnde: 'angriff', wallFell: 'wallFell', lostBuilding: 'raze', campDone: 'claimed', fire: 'feuer', attack: 'angriff',
  gateLost: 'gateOpen', gateWon: 'gateOpen', torBruch: 'gateOpen', torOffen: 'gateOpen', siteWon: 'claimed', siteLost: 'b:hamlet', lordDead: 'lord', herrRang: 'lord', lordHurt: 'lord', vipHurt: 'defend',
  popLow: 'mood1', popFalling: 'trendDown', speiseWeg: 'nahrung', bierWeg: 'ale', segenWeg: 'faith', ansprueche: 'claims', wunsch: 'want', starving: 'bread', foodLow: 'bread',
  rats: 'rats', sick: 'sick', fieber: 'sick', crimeFirst: 'crime', theft: 'crime', feast: 'feast', joust: 'joust', dance: 'dance', rank: 'krone', guild: 'guild',
  noDock: 'dock', docked: 'dock', outOfRange: 'ziel', tooClose: 'ziel', moatInWay: 'b:moat', noAmmo: 'reload', claimed: 'claimed', noWay: 'noway', tunnelWet: 'b:moat',
  engineReady: 'engine', noPitch: 'pitch', banditRaid: 'bandit', cartStuck: 'b:oxpost', cartLost: 'b:oxpost', questDone: 'goal', questLate: 'goal', unlock: 'unlock',
  wave: 'angriff', veteran: 'star', master: 'star', veteranLost: 'star', drilled: 'b:barracks',
};
export function meldung(m, p) {
  const ev = m.id.startsWith('ev:'), k = ev ? m.id.slice(3) : m.id; let T = TX.MSG?.[m.id] ?? (ev ? TX.EVT?.[k] : null); if (T && typeof T === 'object') T = T.txt ?? T.n; T ??= ev ? EVENTS[k]?.n || k : MELD[k] || k; let t; try { t = typeof T === 'function' ? T(m.a, p) : T; } catch { t = typeof MELD[k] === 'function' ? MELD[k](m.a, p) : MELD[k] || k; }
  // Ereignisse tragen im Bilderschatz ihre vollständige Kennung, mitsamt „ev:“.
  const bild = ev ? (Object.hasOwn(EVENTS, k) && m.id) : k === 'rank' && m.a >= 1 && m.a <= 8 ? 'rank' + m.a : MBILD[k];
  return { txt: String(t), bild: bild || 'hinweis' };
}

// ---------- Truppen ----------
export const HALTUNG = { hold: { n: STANCE.hold.n, d: 'Bleibt auf dem Fleck und kämpft nur, wer in Reichweite kommt.' }, defend: { n: STANCE.defend.n, d: 'Geht Feinden in der Nähe entgegen und kehrt danach zurück.' }, attack: { n: STANCE.attack.n, d: 'Sucht sich selbst Gegner in weitem Umkreis.' } };
export function gruppen(w, ids) { const M = new Map(); for (const id of ids) { const u = w.unit(id); if (!u) continue; const k = u.u === 'civ' ? 'civ:' + u.kind : u.u; let g = M.get(k); if (!g) M.set(k, g = { k, u: u.u, kind: u.kind, ids: [], hp: 0, mhp: 0, pl: u.pl }); g.ids.push(id); g.hp += Math.max(0, u.hp); g.mhp += u.mhp; } const o = Object.keys(UNITS); return [...M.values()].sort((a, b) => o.indexOf(a.u) - o.indexOf(b.u)); }
const ART = { arrow: 'Pfeil', bolt: 'Bolzen', javelin: 'Wurfspieß', fire: 'Brand', stone: 'Stein', boulder: 'Felsblock', firebolt: 'Brandspeer', blade: 'Klinge', blunt: 'Wucht', thrust: 'Stoß', axe: 'Axt' }, RUEST = { cloth: 'keine', leather: 'Leder', mail: 'Kette', plate: 'Platte', wood: 'Holz', beast: 'Fell' };
export const ruestung = a => RUEST[a] || a;
const rz = v => String(Math.round(v * 10) / 10).replace('.', ',');
export function werte(t, d = UNITS[t]) { // Kennzahlen einer Truppe: [Name, Wert]. d = Fassung mit Kampfschule
  const L = [['Lebenskraft', d.hp], ['Rüstung', ruestung(d.armor)]]; if (d.dmg) L.push(['Nahkampf', `${Math.round(d.dmg)} (${ART[d.type] || '–'})`]); if (d.rng) L.push(['Schuss', `${Math.round(d.rdmg)} (${ART[d.rtype] || '–'})`], ['Reichweite', d.minRng ? `${rz(d.minRng)}–${rz(d.rng)} Kacheln` : `${rz(d.rng)} Kacheln`]); if (d.schild) L.push(['Schild', `−${Math.round((1 - d.schild) * 100)} % von oben`]); if (d.bdmg > 4) L.push(['Gegen Mauern', Math.round(d.bdmg)]); L.push(['Tempo', d.spd ? d.spd >= 3 ? 'sehr schnell' : d.spd >= 2.3 ? 'schnell' : d.spd >= 1.8 ? 'mittel' : d.spd >= 1.2 ? 'langsam' : 'sehr langsam' : 'steht fest']); return L;
}
// Was Burgherren und Vogelfreie ohne Befehl vorhaben (u.wi, js/sim/streifen.js)
const ohneBefehl = u => (u.u === 'lord' ? (u.wi > 1 ? 'schaut von der Mauer ins Land' : 'sieht nach dem Rechten') : u.pl === -2 ? ['sitzt am Feuer', 'geht die Runde', 'macht Holz', 'schleppt Holz', 'schläft'][Math.max(0, u.wi - 5)] : '');
// Truppenart mit dem Namen, den sie in dieser Partie trägt (Danziger Schiffskinder)
export function art(w, t) {
  if (t && t === w.opt.schiffskinder) return { ...UNITS[t], n: SCHIFF.n, pl: SCHIFF.pl, d: SCHIFF.d, v: '' };
  if (t === 'ram') return { ...UNITS[t], d: 'Das Dach hält Pfeile ab. Zum Nachbesetzen einen Rüstmeister wählen, dann Rechtsklick auf den Widder.' };
  if (t === 'ladder') return { ...UNITS[t], d: 'Wähle Nahkämpfer zu Fuß dazu. Bei „Leiter anlegen“ folgen sie den Trägern und steigen auf die Mauer.' };
  return UNITS[t];
}
export const tut = (w, u) => { if (carrying(w, u)) return u.path ? 'wird getragen' : 'ruht auf der Trage'; const o = u.o, d = UNITS[u.u] || {}; if (u.tb) return 'hört den Rückruf nicht'; if (u.kr) return 'geht krank in die Firmarie'; if (u.under) return 'gräbt unter Tage'; if (u.dock) return 'an der Mauer angelegt'; if (u.crew) { const m = w.unit(u.crew) || w.bld(u.crew); return m ? `bedient ${UNITS[m.u]?.n || BLD[m.t]?.n || 'ein Gerät'}` : 'bedient ein Gerät'; }
  if (u.u === 'ram' && !u.cw?.length) return 'ohne Rüstmeister';
  if (u.u === 'ram' && u.cw.length < d.crew) return `Rüstmeister ${u.cw.length}/${d.crew}`;
  if (d.engine && u.cw && u.cw.length < (d.crew || 0)) return u.cw.length ? `Mannschaft unvollständig (${u.cw.length} von ${d.crew})` : 'ohne Mannschaft';
  if (u.tg) return 'im Kampf'; if (!o) return (u.wi > 0 && ohneBefehl(u)) || (u.up ? 'wacht auf der Mauer' : u.sp && !u.path ? 'übt im Kasernenhof' : u.u === 'wolf' ? 'streift umher' : 'wartet'); if (o.k === 'drill') return o.da ? `lernt ${school(u.u, o.s)?.n}` : 'geht zum Unterricht'; return { move: 'unterwegs', amove: 'rückt vor', patrol: 'geht Streife', att: 'greift an', bld: 'greift ein Gebäude an', wall: 'bricht die Mauer', dig: o.dir > 0 ? 'hebt den Graben aus' : 'schüttet den Graben zu', flee: 'auf der Flucht', ladder: 'trägt die Leiter vor', dock: 'fährt an die Mauer', tunnel: 'auf dem Weg zum Stollen', crew: 'übernimmt das Gerät', build: 'baut ein Gerät', ignite: 'legt Feuer' }[o.k] || 'unterwegs'; };
// Dasselbe für mehrere, ohne Tätigkeitswort: „16 im Kampf, 9 in Bereitschaft“
export const mehrere = t => (/^Rüstmeister /.test(t) ? 'unterbesetzt' : /^bedient|^übernim|^Mannschaft/.test(t) ? 'am Gerät' : /^lernt |Unterricht$/.test(t) ? 'im Unterricht' : { 'übt im Kasernenhof': 'beim Üben', 'hört den Rückruf nicht': 'taub für den Rückruf', 'baut ein Gerät': 'beim Gerätebau', 'legt Feuer': 'beim Feuerlegen', 'geht krank in die Firmarie': 'krank auf dem Weg in die Firmarie', wartet: 'in Bereitschaft', 'wacht auf der Mauer': 'auf der Mauer', 'rückt vor': 'im Vormarsch', 'geht Streife': 'auf Streife', 'greift an': 'im Kampf', 'greift ein Gebäude an': 'im Angriff', 'bricht die Mauer': 'an der Mauer', 'hebt den Graben aus': 'am Graben', 'schüttet den Graben zu': 'am Graben', 'trägt die Leiter vor': 'mit der Leiter vorn', 'fährt an die Mauer': 'an der Mauer', 'an der Mauer angelegt': 'an der Mauer', 'gräbt unter Tage': 'im Stollen', 'auf dem Weg zum Stollen': 'am Stollen' }[t] || t);
export const beruf = u => { const q = BERUFE[u.kind] || BERUFE[JOB_KIND[u.jb]] || BERUFE[u.jb]; return q ? q[u.fem ? 1 : 0] : 'Arbeitskraft'; };
// Was jemand aus dem Volk gerade tut, wenn er nicht arbeitet (u.pause in js/sim/tageslauf.js, regung.js, fest.js). Ohne Arbeit weiß es die Muße
const PAUSE = { mahl: 'Macht Mittag', plausch: 'Hält ein Schwätzchen, bis es weitergeht', schlaf: 'Schläft', schenke: 'Sitzt beim Bier', wetter: 'Wartet das Unwetter ab', feuer: 'Hilft beim Löschen', gaffen: 'Schaut in die Flammen', alarm: 'Bringt sich in Sicherheit', fest: 'Feiert mit', braut: 'Heiratet heute', trauer: 'Hält Totenwache', dieb: 'Schimpft einem Dieb nach' };
const grund = (w, u) => (!(u.pauseT > w.t) ? '' : u.pause === 'schenke' && u.inside && w.bld(u.inside)?.t !== 'inn' ? 'schlaf' : u.pause); // nach dem Bier ins Bett
const AUFTRITT = { einladen: 'Bittet zum Tanz', reigen: 'Tanzt zu zweit', klatschen: 'Klatscht im Takt', juggle: 'Jongliert', lute: 'Spielt die Laute' };
export const pause = (w, u) => (u.pause === 'fest' && u.pauseT > w.t && !u.job && u.carry && 'Bringt den Einkauf heim') || ((u.u === 'gast' && !u.leave || u.pause === 'fest' && u.pauseT > w.t) && AUFTRITT[u.anim]) || (u.u === 'gast' ? (u.leave ? 'Zieht weiter' : 'Zu Gast auf dem Fest') : u.pauseT > w.t ? PAUSE[grund(w, u)] || '' : u.job ? '' : taetigkeit(u));
export const BERUF = { peasant: 'Ohne Arbeit', peasantF: 'Ohne Arbeit', thief: 'Dieb', priest: 'Priester', deer: 'Reh', stag: 'Hirsch', oxcart: 'Fuhre' };
export const wertVon = (p, L) => L.reduce((a, g) => a + p.goods[g] * GOODS[g].sell, 0);
export { FOODS, LUX, ARMS, STOCK, houseCap };
