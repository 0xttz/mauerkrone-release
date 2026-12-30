// Übersetzt das Regiebuch der Betriebe (js/data/gewerke.js) in die Schrittliste u.q. Geplant wird in PLAN (jobs.js), die Schritte selbst sind die von dort, dazu drin, warte, neben und st von hier.
//
// Der laufende Schritt steht in der Liste selbst: ['do', Bewegung, Resttakte, Blick, k, n], Fortschritt = 1 - Resttakte / n. k = 100 * Rolle + Nummer, ab 4000 siehe ART. Der siebte Eintrag bleibt frei, er kennzeichnet Muße (marke() in musse.js).
//   ['drin', Rest, k, n]                                   unsichtbar im Haus, Feuer holt ihn heraus
//   ['warte', name, Bewegung, höchstens, Blick, k, n]      bis der Kollege etwas in b.st[name] gelegt hat. Läuft die Frist ab, wird neu geplant, dann gilt allein (u.al)
//   ['neben', Bewegung, Rest, Blick, k, n]                 wie do, hört aber auf, sobald es wieder Arbeit gibt
//   ['st', name, n, 1 = aus der Hand]                      Zähler am Betrieb
//   ['treib', …], ['tdreh', …], ['los', …]                 mit einem Tier, siehe vieh.js
//   ['anfang']                                             erstes Planen nach dem Einstellen, mit versatz
// Gespeichert werden b.st, u.dg (Durchgänge), u.nb (letzte Nebenarbeit + 1), u.wa (wartet seit), u.al und u.tw (Lichttag * 8 + Bits, 2 = Mittag gegessen). Alle dürfen fehlen. Kein w.rng, nur hash2.
import { FUHRE, GEWERKE, GRIFF, RAST, WARTEN, SCHLEIFE, VERWEILEN, PLAUSCH } from '../data/gewerke.js';
import { ZWISCHEN } from '../data/kinds.js';
import { GOODS } from '../data/goods.js';
import { TER } from '../data/terrain.js';
import { BLD } from '../data/buildings.js';
import { SEASON } from '../data/balance.js';
import { UHR } from '../data/tageslauf.js';
import { SPOTS } from '../data/spots/index.js';
import { hash2 } from '../core/rng.js';
import { aufBahn, verstellt } from '../core/dorfplan.js';
import { unterWagen } from './karren.js';
import { spotWorld } from './jobs.js';
import { eingang, himmel, beiStunde, zwischen, erreicht } from './tageslauf.js';
import { mitmachen } from './musse.js';
import { setAnim, slide } from './move.js';
import { rastet } from './fuhre.js';
import { hyp } from './unit.js';
import { bereitet, vergeblich, senseWeg } from './ernte.js';

const LANG = 126; // so viele Takte läuft höchstens etwas am Stück
const PLATZDA = 0.4; // näher stehen keine zwei
const DRAUSSEN = 7.4; // Takte je Kachel auf dem Weg außerhalb des Hofs, samt Umwegen
const JE = 0.175; // Kacheln je Takt im Betrieb: slide() mit WALK aus jobs.js
export const ART = { mit: 4000, allein: 5000, neben: 6000, regung: 7000, mahl: 8000, draussen: 9000 };
export const wegTakte = d => Math.max(1, Math.ceil(d / JE - 1e-6)); // auf ganze Takte aufgerundet, auch ein leerer Schritt kostet einen
const JE_BAUWEISE = new Map(); // wird für jeden, der arbeitet, mehrmals je Takt gefragt: einmal nachschlagen genügt
export const gewerkVon = (w, b) => { const s = w.pl[b.pl]?.bauweise; let M = JE_BAUWEISE.get(s); if (!M) JE_BAUWEISE.set(s, M = new Map()); let G = M.get(b.t); if (G === undefined) M.set(b.t, G = GEWERKE[s + ':' + b.t] || GEWERKE[b.t] || null); return G?.rezept?.[b.rez ?? b.prod] || G; };
// Schaltet der Spieler das Erzeugnis um, macht der laufende Durchgang das alte noch fertig: b.rez ist das Rezept, nach dem gerade gearbeitet wird. Gesetzt beim Planen (PLAN.craft)
export const neuesRezept = b => { b.rez = b.prod || 0; };

// ---------- Nachschlagen: welcher Schritt läuft gerade? ----------
export const kVon = o => (o[0] === 'do' ? (o[6] === undefined ? o[4] : null) : o[0] === 'neben' ? o[4] : o[0] === 'drin' ? o[2] : o[0] === 'warte' || o[0] === 'treib' ? o[5] : null);
const MAHL = [{ a: 'sit' }, { a: 'sitzbrot' }, { a: 'sitzkrug' }, { a: 'idle' }].map(s => ({ ...s, tx: 'Macht Mittag' }));
export function schrittNr(G, k) {
  if (!G || !(k >= 0)) return null; if (k >= ART.draussen) return G.draussen?.[k - ART.draussen] || null; const i = k % 100, r = Math.floor(k / 100) % 10; // Phasen zählen als Zehner: Rolle 1 beim Ernten ist 21
  if (k >= ART.mahl) return MAHL[i] || null; if (k >= ART.regung) return G.regung?.[i] || null; if (k >= ART.neben) return G.neben?.[i] || null; if (k >= ART.allein) return G.allein?.[i] || null;
  if (k >= ART.mit) return Object.values(G.mit || {})[r]?.[i] || null; return (G.phasen ? G.phasen[Math.floor(k / 1000)] : G.rollen)?.[r]?.kette[i] || null;
}
// { s: Schritt, k, f: Fortschritt 0 bis 1, da: er ist schon am Platz und dabei }. Unterwegs zählt der nächste Schritt, auf dem Weg vors Tor keiner
export function schrittVon(w, u) {
  const b = u.job && w.bld(u.job), G = b && gewerkVon(w, b); if (!G) return null;
  for (let i = 0; i < u.q.length; i++) { const o = u.q[i], k = kVon(o); if (o[0] === 'go' || (o[6] !== undefined && o[0] !== 'warte')) return null; if (k == null) continue; const s = schrittNr(G, k); if (!s) return null; const n = o[0] === 'drin' ? o[3] : o[0] === 'do' || o[0] === 'neben' ? o[5] : 0, rest = o[0] === 'drin' ? o[1] : o[2]; return { s, k, f: !n || (o[0] === 'do' && o[1] !== s.a) ? (n ? 1 : 0) : 1 - rest / n, da: !u.q.slice(0, i).some(q => q[0] === 'in' || q[0] === 'near' || q[0] === 'treib') }; }
  return null;
}
// Ein Schritt, in dem die Last wechselt, steht in zwei Teilen in der Liste, dazwischen die Takte des Wechsels: Der Rest zählt alles zusammen. mitten: er ist gerade in diesem Wechsel
const TAUSCH = new Set(['load', 'drop', 'pileup', 'st', 'stell', 'pile', 'store']), mitten = (u, q) => q[2] < (q[5] || 0) && u.q.slice(0, u.q.indexOf(q)).every(o => TAUSCH.has(o[0]));
const restVon = (u, q) => { const i = u.q.indexOf(q), k = kVon(q); if (i && mitten(u, q)) return q[2] + i; for (let j = i + 1; j < u.q.length && j < i + 5; j++) { const o = u.q[j]; if (o[0] === 'do') return kVon(o) === k && o[5] === q[5] ? Math.min(q[5], q[2] + o[2] + j - i - 1) : q[2]; if (!TAUSCH.has(o[0])) break; } return q[2]; };
// Für die Darstellung am Werkstück (js/render/werkstueck.js): der laufende oder nächste Schritt seiner Kette, auch wenn er gerade Mittag macht oder schläft. { k, an: Bewegung, n: Dauer, rest, dran: er ist jetzt dabei } oder null
export function amWerk(u) { const q = u.q.find(o => { const k = kVon(o); return k != null && k < ART.mit; }); if (!q) return null; const drin = q[0] === 'drin'; return { k: kVon(q), an: drin || q[0] === 'warte' ? 'idle' : q[1], n: drin ? q[3] : q[5] || 0, wartet: q[0] === 'warte', rest: drin ? q[1] : q[0] === 'do' ? restVon(u, q) : q[2], dran: u.q[0] === q || (q[0] === 'do' && mitten(u, q)) }; }
// Er schiebt gerade etwas vor sich her zum nächsten Platz (schiebt im Regiebuch). Kommt er von einer Pause dorthin zurück, hat der Schritt schon begonnen, und er geht mit leeren Händen
export function imZug(w, u) { const o = u.q[0]; if (!o || u.carry || !['in', 'do', 'warte'].includes(o[0])) return false; const S = schrittVon(w, u), q = S?.s.schiebt && u.q.find(o => kVon(o) === S.k); return !!q && (o[0] === 'in' || o === q) && (q[0] === 'warte' ? q[3] === q[6] : q[2] === q[5]); }
// Was er abgestellt hat, bis er wiederkommt: { last, n, x, z, a: Blick, mit dem er es wieder aufnimmt, in: so viele Takte arbeitet er vorher noch }
export const abgestellt = u => { const i = u.q.findIndex(o => o[0] === 'load' && o[4] !== undefined), o = u.q[i]; return o && !u.q.slice(0, i).some(q => q[0] === 'drop') ? { last: o[1], n: o[2], x: o[3], z: o[4], a: u.q[i - 1]?.[3], in: u.q.slice(0, i).reduce((n, q) => n + (q[0] === 'do' ? q[2] : 0), 0) } : null; };
// Der Fischer am Ufer: [so viele Takte angelt er schon, ob er jetzt dran ist], null: Er ist damit fertig
export const geangelt = u => { const q = u.q.find(o => o[0] === 'do' && o[1] === 'fish'); return q ? [q[5] - q[2], u.q[0] === q] : null; };
// Holt er noch g, das er zuvor hingelegt hat (die Haut nach dem Fleisch)?
export const holtNoch = (u, g) => u.carry !== g && u.q.some(o => o[0] === 'load' && o[1] === g);
// Nur wenn die Küche Platz hat, behält der Zeidler beim Abladen des Wachses einen Honigtopf.
export const mitHonig = u => u.q.some(o => o[0] === 'kipp' && o[1] === 'honey');
export const bucht = u => u.q[0]?.[0] === 'pileup'; // in diesem Takt kommt sein Stück auf die Halde
// Für Maschinen: Steht er an seinem Platz und arbeitet, auch in der Nebenarbeit?
export const nebenbei = u => u.q[0]?.[0] === 'neben', amPlatz = u => u.q[0]?.[0] === 'do' || nebenbei(u); // nebenbei: nur in der Nebenarbeit
// Alles, was er auf Zuruf hingestellt hat und wieder holt, auch wenn er inzwischen etwas anderes trägt: [{ last, x, z, a }]
export const liegengelassen = u => u.q.flatMap((o, i) => (o[0] === 'load' && o[4] !== undefined && u.carry !== o[1] ? [{ last: o[1], x: o[3], z: o[4], a: u.q[i - 1]?.[3] ?? u.yaw }] : []));
export const auswaerts = u => u.q.some(o => o[4] >= ART.draussen), zumKranken = u => u.q.some(o => o[0] === 'cure'), nochDraussen = (u, i) => u.q.some(o => o[0] === 'do' && o[4] === ART.draussen + i); // hat noch Griffe außerhalb des Hofs vor sich, geht zu einem Kranken, hat den Griff i aus draussen noch vor sich
// Der Träger ohne Karren hat die Steine schon in den Händen, seine Kraxe steht noch neben ihm
export const traegerGriff = u => { const [o, q] = u.q; return o?.[0] !== 'do' ? null : q?.[0] === 'pile' ? 'aufheben' : o[1] === 'setz' && q?.[0] === 'kipp' ? 'kippen' : null; }; // was gleich im Treffer geschieht
export const inDenArmen = u => !!u.carry && u.q.slice(0, 5).some(o => o[0] === 'stell');
// Auch eine abgelegte Rute braucht einen freien Platz am Ufer.
export function uferFrei(w, i) {
  return !w.nav.solid[i] && !w.wk[i] && !w.occ[i] && !w.moat[i] && w.map.ter[i] !== TER.DEEP && w.map.ter[i] !== TER.SHALLOW;
}
// Wird ein laufender Fang abgebrochen, bleibt der Korb bei der Hütte
// verbucht, steht aber am Ufer. Nur der Augenblick des Abbruchs wird
// gespeichert. Auch nach einem Laden gibt es genau eine Rute und einen Korb.
export const UFERZEIT = 16;
export function fangAbbrechen(w, b, u) {
  if (b?.t !== 'fisher' || b.gone || b.fx == null || u.inb || u.carry || !(u.hp > 0) || u.q[0]?.[0] !== 'do' || u.q[0][1] !== 'fish') return;
  if (!uferFrei(w, w.idx(b.fx, b.fz)) || Math.hypot(u.x - b.fx, u.z - b.fz) > 0.1) return;
  b.uferkorb = { id: u.id, seit: w.t, stand: fangstand(u) };
  u.amUfer = b.id;
}
// Wer schon in Deckung ist, im Notfall weichen muss oder weggerufen
// wurde, kehrt nicht zu einem versperrten Platz zurück.
export function amUfer(w, u) {
  const b = u.amUfer && w.bld(u.amUfer), q = b?.uferkorb;
  if (!q || q.id !== u.id || b.gone || b.fx == null || u.inside || u.inb || u.carry || u.leave || u.siteJob || !(u.hp > 0) || u.scare > w.t) return null;
  if (w.t >= q.seit + UFERZEIT || Math.hypot(u.x - b.fx, u.z - b.fz) > 0.1 || !uferFrei(w, w.idx(b.fx, b.fz))) return null;
  return b;
}
export function uferEnde(w, u) {
  const b = u.amUfer && amUfer(w, u);
  return b ? b.uferkorb.seit + UFERZEIT : 0;
}
// Der Fang läuft über alle Würfe des Schritts. Nach dem letzten
// Wurf bleibt der Korb voll, auch wenn schon das Aufheben beginnt.
export function fangstand(u, alpha = 1) {
  const q = u.q.find(o => o[0] === 'do' && o[1] === 'fish');
  if (!q?.[5]) return 1;
  const t = q[5] - q[2] - (u.q[0] === q ? 1 - alpha : 0);
  return Math.min(1, Math.max(0, t / q[5]));
}
// Vor dem Griff liegt das Tier als Einheit auf der Wiese, danach als
// entnommenes Stück beim Jäger. Beides ist unabhängig vom Kamerablick.
export function wildBeimHeben(w, u) {
  const o = u.q[0]?.[0] === 'bag' ? u.q[0] : u.q[1];
  return o?.[0] === 'bag' ? w.unit(o[1]) : u.jagdwild;
}
// Ein Takt zwischen dem Aufnehmen des Wilds auf der Wiese und dem Buchen.
export function wildGegriffen(u) {
  const q = u.q[0];
  return !u.inb && !u.carry && q?.[0] === 'load' && q[1] === 'venison' && q[4] == null;
}
export function handelspartner(w, u) {
  const o = u.q[0];
  const id = o?.[0] === 'kauf' ? o[2] : o?.[6] === 'verkauf' || o?.[6] === 'jahrmarkt' ? o[7] : 0;
  return id ? w.unit(id) : null;
}
export const greifOrt = u => u.q.slice(0, 3).find(o => o[0] === 'do' && o[1] === 'heb')?.[6];
export const gleichInDerHand = u => u.q.slice(0, 3).find(o => o[0] === 'load' || o[0] === 'kauf' || o[0] === 'kipp' || o[0] === 'weile')?.[1] || null; // was er beim laufenden heb aufnimmt
// Für die Darstellung, ohne in der Liste zu lesen: Takte, die der laufende Handgriff a insgesamt dauert (0: steht nicht darin) und noch dauert (0: er tut gerade etwas anderes), und ob a oder das Aufnehmen der Last noch vor ihm liegt
export const griffTakte = (u, a) => (u.q[0]?.[0] === 'do' && u.q[0][1] === a && u.q[0][5]) || 0, restTakte = (u, a) => (u.q[0]?.[0] === 'do' && u.q[0][1] === a ? u.q[0][2] : 0), nochVor = (u, a) => u.q.some(o => o[0] === 'load' || (o[0] === 'do' && o[1] === a));
// Wie oft wird je Last geschnitten oder gepflückt? Fragt js/render/harvest.js. Mit mehreren Rollen teilen sich alle die Schnitte
export function schnitte(w, b, a) { const R = gewerkVon(w, b)?.phasen?.[2]; return R ? R.reduce((n, r) => n + r.kette.filter(s => s.a === a).length, 0) / R.length : 0; }
const FUHRSATZ = o => (o?.[0] === 'spann' ? (o[1] === 2 ? 'Springt vom Wagen' : !o[1] ? 'Spannt Kuno aus' : o[3] > FUHRE.auf ? 'Spannt Kuno an' : 'Steigt auf den Wagen') : o?.[4] && (o[0] === 'pile' || o[0] === 'put') && rastet(o) ? 'Klopft Kuno den Hals' : o?.[4] && o[0] === 'pile' ? 'Lädt auf' : o?.[4] && o[0] === 'put' ? 'Lädt ab' : ''); // js/sim/fuhre.js
export const satz = (w, u) => schrittVon(w, u)?.s.tx || FUHRSATZ(u.q[0]);

// ---------- Kette → Schrittliste ----------
// o: { k0: erste Nummer, Z: Takte, die der ganze Durchgang dauern soll (null: wie im Buch), von: Name des Orts, an dem er steht (null: hier), ort: { name: [x, z, Blick, Höhe] } örtlich, was erst beim Planen feststeht,
//      brunnen: (Schritt) => Weg zum nächsten Brunnen, ware: [g, n], hand: was er mitbringt, hinaus: 1 = danach geht es vors Tor, verzug: Takte Stehen vor dem ersten Schlag, regung: { nach, s, k }, lager: (Last, Menge, holen) => Schritte oder null }
// Rückgabe { L, T: Takte, ende: Ort, hand }
export function kette(w, u, b, G, S, o = {}) {
  const L = [], A = []; let W = 0, name = o.von ?? null, hand = o.hand || null, V = null; const [tx, tz] = w.door(b); let x = name === 'tor' ? tx : u.x, z = name === 'tor' ? tz : u.z;
  const ort = p => { if (p === 'tor') return [tx, tz, null, null]; const q = o.ort?.[p] || G.platz[p]; if (!q) throw new Error(`${b.t}: Platz „${p}“ fehlt`); const [X, Z, a, , y] = spotWorld(w, b, [q[0], q[1], q[2], null, q[3] || 0]); return [X, Z, a, y]; };
  const hin = (X, Z, a, y) => { L.push(['in', X, Z, a, y, b.id]); W += wegTakte(hyp(X - x, Z - z)); x = X; z = Z; };
  const zwischen = p => { const q = G.weg?.[name + '>' + p], r = q ? q : G.weg?.[p + '>' + name]?.slice().reverse(); for (const [a, c, h] of r || []) { const [X, Z] = w.toWorld(b, a, c); hin(X, Z, null, b.y + (h || 0)); } };
  const heraus = () => { if (V) { for (const [X, Z, y = null] of V.slice(0, -1).reverse()) hin(X, Z, null, y); V = null; } };
  const gehe = p => { if (p === name) return; heraus(); if (p === 'drin') { zwischen(p); for (const [X, Z, y = null] of (V = G.drin ? G.drin.map(q => w.toWorld(b, ...q)) : eingang(w, b))) hin(X, Z, null, y); } else { const [X, Z, a, y] = ort(p); zwischen(p); if (hyp(X - x, Z - z) > 0.02) hin(X, Z, a, y); } name = p; };
  const last = ([g, n]) => (g === 'ware' ? [o.ware[0], n ?? o.ware[1]] : [g, n ?? 1]), blick = p => (p === 'drin' || p === 'tor' ? null : ort(p)[2]), eins = q => { L.push(q); W++; };
  const nimmt = s => { const mid = []; if (s.braucht && s.braucht[0][0] !== '#') mid.push(['st', s.braucht[0], -(s.braucht[2] || 1)]); if (s.auf) { const [g, n] = last(s.auf); hand = g; mid.push(['load', g, n]); } return mid; };
  const legt = s => { const mid = []; if (Array.isArray(s.ab)) { mid.push(s.ab[0] === 'st' ? ['st', s.ab[1], s.ab[2] || 1, 1] : [...s.ab]); hand = null; } else if (s.ab && !s.auf) { mid.push(['drop']); hand = null; } return mid; };
  const tu = (s, k, starr) => {
    if (s.p === 'lager') { heraus(); if (name !== 'tor') zwischen('tor'); const q = s.auf ? last(s.auf) : [hand]; const R = o.lager?.(q[0], q[1], !!s.auf); if (!R) throw new Error(`${b.t}: kein Weg zum Lager für ${q[0]}`); L.push(...R, ['go', tx, tz]); hand = s.auf ? q[0] : null; name = 'tor'; x = tx; z = tz; return; } // dieser Weg zählt wie heute nicht zur Zeit im Hof
    let fern = null; if (s.p === 'brunnen') { heraus(); if (name !== 'tor') zwischen('tor'); const R = o.brunnen?.(s); if (!R) throw new Error(`${b.t}: kein Weg zum Brunnen`); L.push(...R); fern = R.at(-1)?.[3] ?? null; name = 'tor'; x = tx; z = tz; } // auch dieser Weg zählt nicht
    else if (s.treib) { const [mx, mz] = ort(s.p), T = G.ziel[s.treib], n = Math.max(1, Math.ceil(hyp(mx - x, mz - z) / (JE * 0.62))); L.push(['treib', o.tier, T.slice(0, 3), [mx, mz], n, k]); W += n; x = mx; z = mz; name = s.p; if (s.rein) eins(['rein', o.tier]); return; } if (s.vieh && s.vieh !== 'frei') eins(s.vieh === 'dreh' ? ['tdreh', o.tier] : s.vieh === 'ruf' ? ['ruf', ...G.trog] : ['los', o.tier, 1]);
    const warten = (a = blick(name) ?? u.yaw) => { if (s.braucht) L.push(['warte', s.braucht[0], s.warte || 'idle', s.braucht[1], a, k, s.braucht[1]]); }; if (s.vorher) warten(); /* er wartet, wo er ist, und geht erst hin, wenn es bereitliegt */ if (s.erst) { L.push(['do', 'idle', s.erst, blick(name) ?? u.yaw]); W += s.erst; } if (s.p && s.p !== 'brunnen') gehe(s.p); const a = fern ?? blick(name) ?? u.yaw; if (!s.vorher) warten(a);
    if (s.a === 'heb' || s.a === 'setz') { const n = s.t || GRIFF, mid = [...legt(s), ...nimmt(s)], v = Math.ceil(n / 2), r = n - v - mid.length; L.push(['do', s.a, v, a, k, n], ...mid); if (r > 0) L.push(['do', s.a, r, a, k, n]); W += v + mid.length + Math.max(0, r); if (s.vieh === 'frei') eins(['los', o.tier, 2]); /* erst jetzt: Bis sie das Joch auf der Schulter hat, gehört die Kuh ihr, und niemand läuft hinein */ return; }
    if (name === 'drin') { const e = nimmt(s); if (s.wird) { const [g, n] = last(s.wird); hand = g; e.push(['load', g, n]); } e.forEach(eins); } // was er drinnen aufnimmt oder verwandelt, sieht niemand
    const q = { s, k, a, t: s.t, drin: name === 'drin', wird: name !== 'drin' && s.wird ? last(s.wird) : null, davor: 0, danach: 0 }; if (q.wird) hand = q.wird[0]; if (starr) { q.n = s.t; W += s.t; } else A.push(q); L.push(q); if (name !== 'drin') { if (Array.isArray(s.ab)) eins(s.ab[0] === 'st' ? ['st', s.ab[1], s.ab[2] || 1] : [...s.ab]); /* er legt dem Kollegen etwas hin, sein Gerät behält er */ for (const m of s.braucht && s.braucht[0][0] !== '#' ? [['st', s.braucht[0], -(s.braucht[2] || 1)]] : []) eins(m); if (s.p === 'brunnen') L.push(['go', tx, tz]); }
  };
  (o.folge || S.map((s, i) => [s, i])).forEach(([s, i]) => { if (s.falls !== undefined && s.falls !== (hand || '')) return; tu(s, (o.k0 || 0) + i); if (o.regung && o.regung.nach === i && !hand) tu(o.regung.s, o.regung.k, 1); });
  const ende = name; if (o.hinaus && name !== 'tor') { heraus(); zwischen('tor'); W += wegTakte(hyp(tx - x, tz - z)); }
  if (A.length) { const v = o.verzug >= 3 ? o.verzug : 0; verteile(A, o.Z == null ? null : Math.round(o.Z) - W - v); if (v && o.Z != null) { A[0].davor = v; W += v; } }
  let T = W; const Q = []; for (const q of L) {
    if (Array.isArray(q)) { Q.push(q); continue; } const { s, k, a, n } = q; if (A.includes(q)) T += n; if (q.davor) Q.push(['do', 'idle', q.davor, a]); if (q.drin) { Q.push(['drin', n, k, n]); continue; } const m = n - q.danach;
    if (q.wird) { const c = SCHLEIFE[s.a] || [m, m >> 1], h = Math.max(1, Math.min(m - 1, Math.max(0, Math.ceil(m / c[0] - 1e-6) - 1) * c[0] + c[1])); Q.push(['do', s.a, h, a, k, m], ['load', ...q.wird], ...(m - h > 1 ? [['do', s.a, m - h - 1, a, k, m]] : [])); } else Q.push(['do', s.a, m, a, k, m]);
    if (q.danach) Q.push(['do', 'idle', q.danach, a, k, q.danach]);
  }
  return { L: Q, T, ende, hand };
}
// Zeitausgleich: Alle Arbeitsschritte zusammen dauern genau frei Takte. Ganze Schleifen bleiben ganze Schleifen, den Rest nimmt der Schritt mit rest. Bleibt dabei weniger als ein Schlag übrig, richtet er sich so lange auf und schaut
function verteile(A, frei) {
  const S = A.reduce((n, q) => n + q.t, 0); if (frei == null) { for (const q of A) q.n = q.t; return; } if (A.every(q => q.s.ganz)) { const c = SCHLEIFE[A[0].s.a][0], N = Math.max(A.length, Math.floor(frei / c)); A.forEach((q, i) => { q.n = c * (Math.floor(N / A.length) + (i < N % A.length ? 1 : 0)); }); const v = frei - N * c; if (v > 0) { A[A.length - 1].danach = v; A[A.length - 1].n += v; } return; }
  const f = Math.max(0, frei) / S, R = A.find(q => q.s.rest) || A.reduce((a, q) => (q.t > a.t ? q : a)), and = A.filter(q => q !== R), rest = () => frei - and.reduce((n, q) => n + q.n, 0);
  for (const q of and) { const c = SCHLEIFE[q.s.a]?.[0]; q.n = c && q.t % c === 0 ? Math.max(1, Math.round(q.t * f / c)) * c : Math.max(6, Math.round(q.t * f)); }
  if (rest() < Math.max(6, 0.6 * R.t * f)) for (const q of and) q.n = Math.max(6, Math.floor(q.t * f)); // so kurz, dass ganze Schleifen nicht aufgehen
  R.n = Math.max(6, rest()); // Bleibt mehr übrig, als man am Stück sehen will, bekommen die anderen Schritte Schleifen dazu, der kürzeste zuerst
  while (R.n > LANG) { let q = null; for (const a of and) if (a.n + (SCHLEIFE[a.s.a]?.[0] || 6) <= LANG && (!q || a.n / a.t < q.n / q.t)) q = a; if (!q) break; const v = SCHLEIFE[q.s.a]?.[0] || 6; q.n += v; R.n -= v; }
  const c = SCHLEIFE[R.s.a]; if (c && !R.drin) { const v = R.n % c[0]; if (v && v <= c[1] + 1 && R.n - v >= c[0]) R.danach = v; }
}

// Ein Griff außerhalb des Hofs: Schritt i aus G.draussen mit Blick a (null: bleibt), n: Takte, wenn nicht wie im Buch
export function aussen(G, i, a = null, n) {
  const s = G.draussen[i], k = ART.draussen + i; if (s.a !== 'heb' && s.a !== 'setz') { n = Math.max(1, Math.round(n ?? s.t)); return [['do', s.a, n, a, k, n]]; }
  const t = s.t || GRIFF, v = Math.ceil(t / 2); return [['do', s.a, v, a, k, t], s.auf ? ['load', ...s.auf] : ['drop'], ['do', s.a, t - v - 1, a, k, t]];
}
// Beginnt gerade ein Schritt seiner Kette? Nur dort lässt man sich wegrufen
export const amSchrittbeginn = u => { const o = u.q[0], k = o && kVon(o); return !o || o[0] === 'neben' || k != null && o[0] === 'do' && o[2] === (o[1] === 'heb' || o[1] === 'setz' ? Math.ceil(o[5] / 2) : o[5]); };

// ---------- Planen ----------
const nah = (w, b, q, x, z) => { const [X, Z] = w.toWorld(b, q[0], q[1]); return hyp(X - x, Z - z) < 0.12; };
export function woBin(w, u, b, G, ort) { for (const T of [ort, G.platz]) for (const p in T || {}) if (T[p] && nah(w, b, T[p], u.x, u.z)) return p; const [x, z] = w.door(b); return hyp(x - u.x, z - u.z) < 0.12 ? 'tor' : null; }
// Welche Rolle übernimmt er? Seine eigene nach u.wi. Hat die gerade ein anderer (nach einer Kündigung rücken die Nummern nach), die nächste freie. wechsel: 1 = nach jedem Durchgang die nächste, wenn sie frei ist
export function rolle(w, u, b, G, R, ph) {
  const n = R.length, von = u.wi + (G.wechsel === 2 ? (u.dg || 0) * (n > 2 ? 1 : 0) + Math.floor(hash2(u.id, (u.dg || 0) >> 2, 17) * n) : G.wechsel ? u.dg || 0 : 0), belegt = new Set(); if (n > 1) for (const id of b.ws) { const q = id !== u.id && w.unit(id); if (q && q.q.length > (G.phasen ? 0 : 3)) for (const o of q.q) { const k = kVon(o); if (k != null && k >= ph * 1000 && k < ph * 1000 + 1000 && k < ART.mit) { belegt.add(Math.floor(k / 100) % 10); break; } } }
  if (ph === 1) R.forEach((r, i) => { if (r.ab > (b.grow || 0)) belegt.add(i); }); // ab: so hoch muss das Feld dafür stehen
  for (let i = 0; i < n; i++) if (!belegt.has((von + i) % n)) return (von + i) % n; return von % n;
}
function geste(u, G) { // höchstens eine Regung je Durchgang, die fällig ist
  const L = (G.regung || []).map((s, i) => ({ s, i })).filter(({ s, i }) => ((u.dg || 0) + Math.floor(hash2(u.id, i, 7) * s.je)) % s.je === 0); if (!L.length) return null; const { s, i } = L[Math.floor(hash2(u.id, u.dg || 0, 11) * L.length)]; return { nach: s.nach, s, k: ART.regung + i };
}
// Nach Nacht, Mittag und voller Halde rücken die Leute zusammen und schlagen bald im selben Takt. Wer dicht hinter einem Kollegen herarbeitet, lässt sich in diesem Durchgang etwas Zeit, wer dicht vor ihm liegt, legt einen Schritt zu, bis alle wieder gleich weit auseinander sind. Im Mittel hebt sich das auf
// Z: so lange dauert ein Durchgang. Rückgabe: Takte mehr oder weniger, höchstens ein Achtel
const noch = u => { let n = 0, x = u.x, z = u.z, da = false; for (const o of u.q) { const k = kVon(o); if (o[0] === 'go' || o[0] === 'neben' || o[6] !== undefined) return -1; if (k != null) { if (k >= ART.mit) return -1; da = true; } if (o[0] === 'in') { n += wegTakte(hyp(o[1] - x, o[2] - z)); x = o[1]; z = o[2]; } else n += o[0] === 'do' ? o[2] : o[0] === 'drin' ? o[1] : o[0] === 'treib' ? o[4] : 1; } return da ? n : -1; };
function versetzt(w, u, b, Z) {
  const soll = Z / Math.max(2, b.ws.length); let v = 0; for (const id of b.ws) { const q = id !== u.id && w.unit(id), r = q ? noch(q) : -1; if (r < 0) continue; const vor = Math.min(Z, r), nach = Z - vor; if (nach <= vor) v += Math.max(0, soll - nach); else v -= Math.max(0, soll - vor); } // nach: so lange ist er schon dran, vor: so bald fängt er neu an
  return Math.round(Math.max(-Z / 8, Math.min(Z / 8, v / 2)));
}
// Ein ganzer Durchgang im Hof. o wie bei kette, dazu ph: Phase des Feldes, stueck: das Stück des Ackers, das dran ist (statt der Rolle nach u.wi), neu: erstes Planen nach dem Einstellen, rolle: diese und keine andere, vor: Schritte davor (Rohstoff holen), dann beginnt es am Tor. null: Für diese Phase steht nichts im Buch
export function durchgang(w, u, b, G, o = {}) {
  if (o.plan) { const { ph, r, R, von, ort } = o.plan, E = kette(w, u, b, o.plan.G, [], { ...o, folge: R, k0: ph * 1000 + r * 100, von, ort, verzug: 0 }); u.al = u.nb = u.wa = 0; u.dg = (u.dg || 0) + 1; return { L: [...(u.inb !== b.id ? [['go', ...w.door(b)]] : []), ...E.L], ende: E.ende, T: E.T, hand: E.hand }; } // Weizenernte, siehe ernte.js
  const ph = o.ph || 0, R = G.phasen ? G.phasen[ph] : G.rollen; if (!R) return null; const al = (u.al || (G.phasen ? ph === 2 : 1) && b.ws.length < R.length) && G.allein, r = o.rolle ?? o.stueck ?? rolle(w, u, b, G, R, ph), K = al ? G.allein : R[r].kette, k0 = al ? ART.allein : ph * 1000 + r * 100;
  const draus = o.vor || u.inb !== b.id, von = draus ? 'tor' : woBin(w, u, b, G, o.ort), reg = o.vor ? null : geste(u, G), z = o.je ? o.je(K.reduce((n, s) => n + (s.ab?.[0] === 'pileup' ? s.ab[1] || 1 : 0), 0)) : o.Z, zf = (G.zeit || 1) * (al ? 1 : R[r].zeit || 1), Z = z == null ? null : Math.round(z * zf) + (G.phasen || al ? 0 : versetzt(w, u, b, z * zf)); // je: Dauer nach der Zahl der Stücke, die dabei entstehen
  const E = kette(w, u, b, G, K, { ...o, k0, Z, von, regung: reg, verzug: b.ws.length > 1 ? Math.floor(u.sd * 7) : 0 }); let Q = E.L; u.al = u.nb = u.wa = 0; u.dg = (u.dg || 0) + 1;
  if (o.neu && !o.vor && !al && R[r].versatz) Q = vorspulen(w, u, b, G, K, k0, Q, R[r].versatz);
  return { L: [...(o.vor || []), ...(draus && !o.vor ? [['go', ...w.door(b)]] : []), ...Q], ende: E.ende, T: E.T, hand: E.hand };
}
// Wer neu anfängt, steigt mitten im Durchgang ein, damit nicht alle dasselbe tun. Was davor läge, gilt als getan, bis zu einer Stelle, an der die Hand leer ist
function vorspulen(w, u, b, G, K, k0, Q, v) {
  let hand = null, x = null, z = 0; const L = Q.map(o => [...o]); while (L.length > 1 && (v > 0 || hand)) { const o = L[0], dauer = o[0] === 'in' ? (x === null ? 6 : wegTakte(hyp(o[1] - x, o[2] - z))) : o[0] === 'do' ? o[2] : 1; if (o[0] === 'do' && !hand && dauer > v) { o[2] -= v; break; } if (o[0] === 'in') { x = o[1]; z = o[2]; } if (o[0] === 'load') hand = o[1]; if (o[0] === 'drop' || o[0] === 'pileup' || o[0] === 'st' && o[3]) hand = null; v -= dauer; L.shift(); }
  const i = L.findIndex(o => { const k = kVon(o); return k != null && k < ART.mit; }); if (i < 0) return Q; const p = K.slice(0, kVon(L[i]) - k0 + 1).reverse().find(s => s.p)?.p; return p ? [...weg(w, u, b, G, 'tor', p), ...L.slice(i)] : L; // vom Tor geradewegs an den Platz
}
// Nur gehen: vom Ort a (null: hier) zum Ort p
export function weg(w, u, b, G, a, p, ort) { return kette(w, u, b, G, [{ p, a: 'idle', t: 1 }], { von: a, ort }).L.filter(o => o[0] === 'in'); }
// Ums Gerät herum: Schritte von dort, wo er im Hof steht, zum Tor oder durch die Tür ins Haus (p: tor, drin). Steht er an keinem Platz (oder kommt er gerade erst, u fehlt), beginnt der Weg ins Haus am Tor. Die Wegpunkte heißen „Platz>drin“, sitzt die Tür bei jeder zweiten Bauform woanders, dort „Platz>drin1“. null: Für diesen Hof steht nichts im Buch
export function hofweg(w, u, b, p) {
  const G = gewerkVon(w, b); const hier = G?.neben && G.rollen && u && woBin(w, u, b, G); if (!G?.neben || !G.rollen && (u || p !== 'drin') /* vom Acker geht es erst zum Tor (raus) und von dort ins Haus */ || p === 'tor' && !hier) return null; const von = hier || 'tor', k = von + '>' + p, W = b.v % 2 && G.weg?.[k + 1] || G.weg?.[k]; if (von === p) return [];
  return [...(u && !hier ? [['in', ...w.door(b), null, null, b.id]] : []), ...weg(w, u || { x: 0, z: 0, yaw: 0 }, b, { ...G, drin: null, weg: W ? { ...G.weg, [k]: W } : G.weg }, von, p)];
}
// Wer mitten aus dem Acker weggeht, tut es durch das, was schon gemäht ist (raus im Regiebuch): Zwischenpunkte vom nächsten Platz bis zum Tor. Rückwärts kommt er so auch wieder hin
export function raus(w, u, b) {
  const G = gewerkVon(w, b); if (!G?.raus) return []; const [x0, z0, x1, z1] = SPOTS[b.t].field, c = Math.cos(b.rot * Math.PI / 2), s = Math.sin(b.rot * Math.PI / 2), lx = (u.x - b.cx) * c - (u.z - b.cz) * s, lz = (u.x - b.cx) * s + (u.z - b.cz) * c; const aus = p => G.weg['tor>' + p].slice().reverse().map(([x, z]) => ['in', ...w.toWorld(b, x, z), null, b.y, b.id]); if (lx < x0 - 0.5) { const q = woBin(w, u, b, G); return G.weg['tor>' + q] ? aus(q) : lz < 0.3 ? aus('tenne') : lz < 2.8 ? aus('puppe') : []; } /* vor der Scheune: um den Erntewagen und die Puppen herum */ if (b.ph !== 2 || lx < x0 || lz < z0 || lx > x1 + 0.3 || lz > z1) return [];
  if (u.q.some(o => { const k = kVon(o); return k != null && k < 1000; })) { const i = Object.keys(G.platz).filter(p => p.startsWith('saat')).reduce((a, p) => (hyp(G.platz[p][0] - lx, G.platz[p][1] - lz) < hyp(G.platz[a][0] - lx, G.platz[a][1] - lz) ? p : a)); return aus(i); } // er sät auf der geräumten Hälfte
  let p = null, n = Infinity; for (const q of G.raus) { const [x, z] = G.platz[q], d = hyp(x - lx, z - lz); if (d < n) { n = d; p = q; } }
  return p ? aus(p) : [];
}
// Griffe vor dem zweiten Gang (Haut, Honig): vom Lager zurück durchs Tor
export function nebenware(w, u, b, G, g, n) { const i = Object.keys(G.mit || {}).indexOf(g); return i < 0 ? null : [['go', ...w.door(b)], ...kette(w, u, b, G, G.mit[g], { k0: ART.mit + i * 100, von: 'tor', ware: [g, n], hinaus: 1 }).L]; }

// Auch wer keine Nebenarbeit hat, steht nicht reglos: Er setzt sich, streckt sich, kehrt, und dauert es länger, geht er auf einen Schwatz. u.wn: seit wann er wartet, jobs.js löscht es, sobald es weitergeht
function verweilen(w, u, b) {
  if (u.carry || u.inb !== b.id || u.inside) return false; if (!u.wn) u.wn = u.wa = w.t; if (w.t - u.wa < (u.nb ? WARTEN.pause : WARTEN.steh)) return false;
  if (schwatz(w, u)) return true;
  const L = VERWEILEN.length, i = ((u.nb || 0) + Math.floor(hash2(u.id, w.t, 13) * (L - 1))) % L, [a, t, d] = VERWEILEN[i]; u.nb = i + 1; u.wa = w.t + t - 15; u.q.push(['neben', a, t, u.yaw + d, null, t]); return true;
}
// Zieht es sich hin, geht er auf einen Schwatz, auch wer eine Nebenarbeit hat. UMSONST: Hier heißt Warten, dass es im Dorf nichts zu tun gibt, einen Grund (b.why) melden sie nicht. BLEIBT: Der nächste Karren kommt gleich, sie bleiben am Platz
const UMSONST = new Set(['clean', 'ratter']), BLEIBT = new Set(['quarry', 'ox']);
function schwatz(w, u) {
  if (w.t - u.wn <= PLAUSCH.nach) return false; const S = plausch(w, u); if (S === null) u.wn += 80; /* gleich noch einmal nachsehen */ if (!S) return false; const b = w.bld(u.job); u.q = [...(hofweg(w, u, b, 'tor') || raus(w, u, b)) /* ums Gerät herum hinaus */, ...S]; u.wn = u.wa = w.t; u.nb = 0; return true;
}
// Auf einen Schwatz, aber nur, wo schon einer steht und noch bleibt: Allein wartete er dort genauso. null: keiner da, undefined: nicht die Stunde dafür
function plausch(w, u) {
  const H = himmel(w); if (H.ph < 0 || H.nass || H.schnee || !zwischen(w, 7, 18)) return undefined;
  const n = PLAUSCH.von + Math.floor(hash2(u.id, w.t, 17) * (PLAUSCH.bis - PLAUSCH.von)), S = mitmachen(w, u, w.pl[u.pl], 'schwatz', n), z = S?.find(s => s[0] === 'go'), weg = z ? Math.ceil(hyp(z[1] - u.x, z[2] - u.z) * 7) : 1e9;
  if (weg > PLAUSCH.weg || !w.units.some(c => c !== u && c.pl === u.pl && c.u === 'civ' && !c.path && c.q?.[0]?.[0] === 'do' && c.q[0][2] > weg && c.q[0][6] !== undefined && c.q[0][4] === S.at(-1)[4])) return null; u.pause = 'plausch'; u.pauseT = w.t + n + weg; return S;
}
// Steht dort ein Kollege, oder bleibt er auf seinem Weg dort stehen? X, Z in Weltmaß
const belegt = (w, u, b, X, Z) => b.ws.some(id => { const q = id !== u.id && w.unit(id); return !!q && (q.inb === b.id && !q.inside && q.q[0]?.[0] !== 'in' && hyp(q.x - X, q.z - Z) < PLATZDA || q.q.some((o, i) => o[0] === 'in' && q.q[i + 1]?.[0] !== 'in' && hyp(o[1] - X, o[2] - Z) < PLATZDA)); });
const besetzt = (w, u, b, q) => { const [X, Z] = w.toWorld(b, q[0], q[1]); return belegt(w, u, b, X, Z); };
// Wo wartet er, wenn er in den Hof kommt und es nichts zu tun gibt? Sein Platz einer Nebenarbeit, sonst der nächste freie
export function warteplatz(w, u, b, G) { const n = G.neben.length; for (let i = 0; i < n; i++) { const p = G.neben[(u.wi + i) % n].p; if (p && !besetzt(w, u, b, G.platz[p])) return p; } return G.neben[u.wi % n].p; }

// Die Saat geht schon auf: Wer auf demselben Acker noch sät oder eggt, macht den Griff zu Ende und hört auf, sonst stünde er bald mitten im hohen Korn
export function saatSteht(w, b) { for (const id of b.ws) { const u = w.unit(id), alt = o => { const k = kVon(o); return k != null && k < 1000; }; if (!u?.q.some(alt)) continue; let i = u.q.findIndex(alt); if (!i) { if (!u.q.slice(1).some(alt)) continue; i = 1; } u.q.length = i; while (u.q.length > 1 && u.q[u.q.length - 1][0] === 'in') u.q.pop(); } }
// Der Winter ist vorbei, auf dem Acker wartet Arbeit: Wer noch drischt, macht den Griff zu Ende, bindet zusammen, was bis dahin fertig ist, und trägt diesen Teil hinaus. Ware g, voll: so viel wäre es am Ende gewesen
export function druschAus(w, b, G, g, voll) {
  for (const id of b.ws) {
    const u = w.unit(id), nr = o => { const k = o[0] === 'do' ? kVon(o) : null; return k >= ART.mit && k < ART.allein ? k : null; }, i = u && !u.carry && u.inb === b.id ? u.q.findIndex(o => nr(o) !== null) : -1; if (i < 0) continue;
    const K = Object.values(G.mit)[Math.floor(nr(u.q[i]) / 100) % 10], jetzt = nr(u.q[i]) % 100, ende = K.length - 2, z = u.q.findIndex(o => nr(o) !== null && nr(o) % 100 === ende), last = u.q.findIndex(o => o[0] === 'load' && o[1] === g); if (jetzt >= ende - 1 || z < 0 || last < 0 || !u.q.slice(i + 1, z).some(o => nr(o) !== null)) continue; // zuletzt: schon gekürzt
    const alle = K.slice(0, ende).reduce((n, s) => n + s.t, 0), offen = K.slice(jetzt + 1, ende).reduce((n, s) => n + s.t, 0) + K[jetzt].t * u.q[i][2] / Math.max(1, u.q[i][5]), n = Math.round(voll * (1 - offen / alle)), griff = u.q.slice(0, i + 1); griff[i] = [...griff[i]]; griff[i][2] = Math.min(griff[i][2], griff[i][2] % (SCHLEIFE[griff[i][1]]?.[0] || 14) || 1);
    if (n < 1) { u.q = griff; continue; } u.q[last][2] = n; u.q = [...griff, ...weg(w, u, b, G, K[jetzt].p, K[ende].p), ...u.q.slice(z)];
  }
}
// Es ist reif: Wer noch hackt, Reben aufbindet oder die Tenne fegt, macht den Griff zu Ende und kommt zur Ernte
export function reifRuft(w, b) { for (const id of b.ws) { const u = w.unit(id), pflegt = o => { const k = kVon(o); return k >= 1000 && k < 2000; }; if (!u || u.carry || !u.q.some(pflegt)) continue; const i = u.q.findIndex(pflegt); if (u.q[0] === u.q[i]) u.q.length = 1; else if (u.q.slice(0, i).every(o => o[0] === 'in')) u.q.length = 1; } }
// Es gibt gerade nichts zu tun: erst stehen, dann eine Nebenarbeit, nie zweimal dieselbe, nie zwei Leute an derselben und nie dort, wo ein Kollege steht. true = etwas geplant
export function nebenher(w, u, b) {
  const G = gewerkVon(w, b), n = G?.neben?.length; if (!n) return verweilen(w, u, b); if (u.carry || u.inb !== b.id) return false; if (!u.wn) u.wn = w.t; if (!u.wa) u.wa = w.t; if (w.t - u.wa < (u.nb ? WARTEN.pause : WARTEN.steh)) return false;
  if ((b.why || UMSONST.has(BLD[b.t].job.k)) && !BLEIBT.has(BLD[b.t].job.k) && schwatz(w, u)) return true;
  if (b.ws.some(id => { const q = id !== u.id && w.unit(id); return q && q.inb === b.id && !q.inside && q.q[0]?.[0] === 'in'; })) return false; // erst einer, dann der andere, sonst tauschen sie im selben Takt die Plätze und laufen sich entgegen
  const frei = G.neben.map((s, i) => i).filter(i => (n < 2 || i + 1 !== u.nb) && !(b.korn && G.neben[i].a === 'wetzen' && senseWeg(w, u, b, G)) && !b.ws.some(id => id !== u.id && w.unit(id)?.q.some(o => o[0] === 'neben' && o[4] === ART.neben + i)) && !(G.neben[i].p && besetzt(w, u, b, G.platz[G.neben[i].p]))); if (!frei.length) return false;
  const i = frei[Math.floor(hash2(u.id, w.t, 13) * frei.length)], s = G.neben[i]; u.nb = i + 1; u.wa = 0; const a = s.p ? spotWorld(w, b, G.platz[s.p])[2] : u.yaw; u.q.push(...(s.p ? weg(w, u, b, G, woBin(w, u, b, G), s.p) : []), ['neben', s.a, s.t, a, ART.neben + i, s.t]); return true;
}

// ---------- Schritte ----------
export function drin(w, u, o) {
  const b = w.bld(u.inb) || w.bld(u.job); u.path = null; if (!b || b.burn > 0) { u.inside = 0; return 1; } u.inside = b.id; setAnim(w, u, 'idle'); b.act = w.t; if (--o[1] <= 0) { u.inside = 0; return 1; } return 0;
}
// 1: liegt bereit, 0: weiter warten, -2: Frist um. Aufgeräumt wird in jobs.js
export function warte(w, u, o) {
  const b = w.bld(u.job); if (b && bereitet(b, o[1]) || (b?.st?.[o[1]] || 0) > 0) return 1; setAnim(w, u, o[2]); if (o[4] != null) u.yaw = o[4]; return --o[3] <= 0 || (o[6] - o[3]) % WARTEN.schau === 0 && vergeblich(w, u, b, gewerkVon(w, b), o[1]) ? -2 : 0;
}
export function st(w, u, o) { const b = w.bld(u.job); if (b) { b.st ||= {}; b.st[o[1]] = Math.max(0, Math.min(20, (b.st[o[1]] || 0) + o[2])); } if (o[3]) { u.carry = null; u.cn = 0; } return 1; }
// arbeit: () => gibt es wieder etwas zu tun?
export function neben(w, u, o, arbeit) {
  setAnim(w, u, o[1]); if (o[3] != null) u.yaw = o[3]; if (--o[2] <= 0) return 1; if ((o[5] - o[2]) % WARTEN.schau === 0 && arbeit()) { u.q = []; u.path = null; } return 0;
}

// Ziel des laufenden Lagergangs, auch für den letzten Schritt vor der Buchung.
export function lagergang(u) {
  const [o, danach] = u.q, q = o?.[0] === 'go' ? danach : o;
  if (q?.[0] === 'take') return { g: q[1], n: -q[2] };
  if (q?.[0] === 'put' || q?.[0] === 'kipp' && q[1] !== 'kraxe') return { g: u.carry, n: u.cn };
}

// Vor vollem Lager: Er tritt mit seiner Ware zur Seite, setzt sie ab, macht es sich daneben bequem und hebt sie wieder auf, sobald Platz ist. ['weile', Ware, Menge, [x, z, Blick], [Nummer, Rest, seit]]. Nummer: was er gerade tut (VERWEILEN), -1: hebt auf
// Die Ware steht so lange im Schritt selbst. So liegt sie auch nachts und nach dem Laden dort, und niemand zählt sie doppelt
export const gelagert = u => { const o = u.job && !u.carry && u.q.length ? u.q.find(q => q[0] === 'weile') : null; return o && o[3] ? { last: o[1], n: o[2], x: o[3][0], z: o[3][1], a: o[3][2] } : null; };
export function weile(w, u, o) {
  if (!o[3]) { o[3] = [u.x, u.z, u.yaw]; o[4] = [Math.floor(hash2(u.id, w.t, 13) * VERWEILEN.length), GRIFF / 2 - 1, w.t]; u.carry = null; u.cn = 0; setAnim(w, u, 'setz'); return 0; }
  const Z = o[4], tu = (a, n, d = 0) => { u.yaw = o[3][2] + d; setAnim(w, u, a); Z[1] = n; };
  const ab = hyp(u.x - o[3][0], u.z - o[3][1]); if (ab > 0.1 && ab < 1.5 && !unterWagen(w, o[3][0], o[3][1], 0.45)) { if (slide(w, u, o[3][0], o[3][1], 0.9)) tu('idle', Math.max(1, Z[1])); return 0; } // ein Karren hat ihn beiseite geschoben: zurück zu seiner Ware, sobald der vorbei ist
  if (Z[0] < 0) { setAnim(w, u, 'heb'); if (--Z[1] > 0) return 0; u.carry = o[1]; u.cn = o[2]; return 1; }
  if ((w.t + u.id) % WARTEN.schau === 0) {
    const s = GOODS[o[1]].s, n = w.room(u.pl, o[1]), b = w.bld(u.job); if (n >= o[2] || n >= 1 && w.t - Z[2] > WARTEN.rest) { Z[0] = -1; tu('heb', GRIFF / 2); return 0; } if (b) b.why = (w.stores(u.pl, s).length ? 'full:' : 'nostore:') + s;
  }
  if (Z[1] > 0) { Z[1]--; return 0; }
  if (w.t - Z[2] > PLAUSCH.nach) { Z[2] = w.t; const S = plausch(w, u), q = !S && abseits(w, u); if (S || q) { u.q.unshift(...(S || [['go', q[0], q[1]], ['do', 'strecken', 24, null]]), ['go', o[3][0], o[3][1]]); return 0; } } // auf einen Schwatz oder ein paar Schritte, die Ware bleibt so lange stehen
  Z[0] = (Z[0] + 1) % VERWEILEN.length; tu(...VERWEILEN[Z[0]]); return 0;
}
// Wohin zur Seite? Ein freier Fleck in der Nähe, an dem keiner steht und nichts abgestellt ist. null: keiner da
export function abseits(w, u) {
  const voll = w.units.filter(c => c !== u && c.pl === u.pl).map(gelagert).filter(Boolean); // nie dort, wo ein Karren hält oder anfährt
  for (let k = 0, a = hash2(u.id, w.t, 19) * 6.283; k < 20; k++, a += 2.4) {
    const r = 1.2 + k * 0.14, x = u.x + Math.cos(a) * r, z = u.z + Math.sin(a) * r; if (!w.inside(x, z, 2)) continue; const i = w.idx(x, z);
    if (w.nav.solid[i] || w.occ[i] || w.moat[i] || w.treeAt[i] >= 0 || voll.some(q => hyp(q.x - x, q.z - z) < 0.9) || unterWagen(w, x, z, 0.7) || aufBahn(w, u.pl, x, z, 0.15) || aufBahn(w, u.pl, x + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3, 0.2) || w.some(x, z, 0.7, c => c !== u && !c.path && !c.inside && !c.under) || !erreicht(w, u, x, z) || verstellt(w, u.pl, x, z, 0.18) || verstellt(w, u.pl, x + Math.sin(a) * 0.3, z + Math.cos(a) * 0.3, 0.2)) continue; return [x, z, a]; // auch vor ihm, wo die Ware liegt, steht kein Holzstoß
  } return null;
}

// ---------- Unterbrechen ----------
// Ein angefangenes Aufheben oder Absetzen macht er noch zu Ende, sonst wechselte die Last später ohne Griff die Hand
const GREIFT = o => o?.[0] === 'do' && (o[1] === 'heb' || o[1] === 'setz'), WECHSEL = new Set(['load', 'drop', 'pileup', 'st', 'stell', 'pile']);
export const mittendrin = u => { const [o, n] = u.q; return GREIFT(o) ? o[2] < Math.ceil((o[5] || 0) / 2) /* hat schon zugegriffen */ : !!o && WECHSEL.has(o[0]) && GREIFT(n); };
// Wer mitten in der Arbeit weggerufen wird, stellt ab, was er in der Hand hat, und nimmt es danach dort wieder auf. In Gefahr fällt es hin. Rückgabe [davor, danach] oder null, wenn er nichts Halbfertiges trägt
// Glühendes Eisen ist kalt, wenn er wiederkommt. Dann legt er es noch einmal in die Glut (die Schritte vom Absetzen bis zum Herausziehen) und macht am alten Platz weiter
function nochmalGluehen(w, u, h) {
  const b = u.inb === u.job && w.bld(u.job), G = b && gewerkVon(w, b), k = u.q.map(kVon).find(k => k != null && k < ART.mit), K = G?.rollen?.[Math.floor(k / 100) % 10]?.kette, p = K && woBin(w, u, b, G), j = p ? K.findIndex(s => s.auf?.[0] === 'glut') : -1; if (j < 0) return null; let i = j; while (i > 0 && K[i].a !== 'setz') i--;
  const E = kette(w, u, b, G, K.slice(i, j + 1), { k0: k - k % 100 + i, von: p, hand: 'stab' }).L, a = u.yaw;
  // Beim Planen steht er noch an der Bank. Der Rückweg beginnt aber erst am Ofen,
  // sonst hält weg() die Bank schon für erreicht, wenn kein Zwischenpunkt nötig ist.
  const ofen = K[j].p, [x, z] = w.toWorld(b, ...G.platz[ofen]);
  return [['do', 'heb', h, a], ['load', 'stab', 1, u.x, u.z], ['do', 'heb', h - 1, a], ...E, ...weg(w, { x, z, yaw: a }, b, G, ofen, p)];
}
// Höhe, auf die er an diesem Platz etwas ablegt
export function ablage(w, b, x, z) { const G = gewerkVon(w, b); return G?.ablage?.[woBin(w, { x, z }, b, G)] || 0.1; }
export function abstellen(w, u, S) {
  const g = u.carry, n = u.cn || 1; if (!u.job || !ZWISCHEN.has(g)) return null; const a = u.yaw, eilt = S.some(s => s[0] === 'loesch' || s[3] && s[0] === 'go'), h = GRIFF / 2;
  return [eilt ? [['drop']] : [['do', 'setz', h, a], ['drop'], ['do', 'setz', h - 1, a]], g === 'glut' && nochmalGluehen(w, u, h) || [['do', 'heb', h, a], ['load', g, n, u.x, u.z], ['do', 'heb', h - 1, a]]]; // load mit [3], [4]: Hier steht es so lange
}

// ---------- Feierabend ----------
// Aufgehört wird, wo die Hand leer ist und nichts im Ofen oder in der Glut liegt (fest): Niemand lässt den glühenden Stab am Amboss fallen, weil die Sonne untergeht.
// beginnt: Eben fängt er einen Schritt an. bisFrei: Takte, bis er das nächste Mal aufhören kann, 0: jetzt. ab: 1 = der laufende Schritt zählt schon mit, so lange dauert also, was er eben anfängt
export const beginnt = u => { const o = u.q[0]; return !!o && o[0] === 'do' && kVon(o) != null && o[2] === (o[1] === 'heb' || o[1] === 'setz' ? Math.ceil(o[5] / 2) : o[5]) && !u.carry; };
const MITTEN = new Set(['in', 'load', 'drop', 'st', 'pileup', 'fell', 'warte', 'treib', 'tdreh', 'los', 'rein', 'ruf']), halb = g => ZWISCHEN.has(g) || g === 'log'; // dazwischen hört niemand auf. halb: noch keine Ware, auch der Stamm, den der Holzfäller heimträgt
export function bisFrei(w, u, b, ab = 0) {
  const G = gewerkVon(w, b); if (!G?.rollen && !G?.phasen || u.carry && !halb(u.carry)) return 0; let n = 0, x = u.x, z = u.z, hand = !!u.carry;
  for (let i = 0; i < u.q.length; i++) {
    const o = u.q[i], k = kVon(o), s = k != null && (k < ART.neben || k >= ART.draussen) ? schrittNr(G, k) : null, griff = o[1] === 'heb' || o[1] === 'setz', nach = !s && k >= ART.regung && k < ART.mahl ? u.q.slice(i + 1).map(kVon).find(q => q != null && q < ART.neben) : null, vorm = nach != null && !!schrittNr(G, nach)?.fest; // vorm: Er reckt sich nur eben, gleich geht es am Feuer weiter
    if (!hand && !MITTEN.has(o[0]) && !vorm) { if (!s) return n; const neu = o[2] === (griff ? Math.ceil(o[5] / 2) : o[5]); if (!s.fest && (neu && !(ab && !i) || !griff && !schrittNr(G, k + 1)?.fest)) return n; } // mitten im Griff nicht, und ein angefangener Ofen wird auch leer
    if (o[0] === 'in' || o[0] === 'go') { const d = hyp(o[1] - x, o[2] - z); n += o[0] === 'in' ? wegTakte(d) : Math.ceil(d * DRAUSSEN); x = o[1]; z = o[2]; } else n += o[0] === 'do' ? o[2] : o[0] === 'drin' ? o[1] : o[0] === 'treib' ? o[4] : 1;
    if (o[0] === 'load') { if (!halb(o[1])) return n; hand = true; } else if (o[0] === 'drop' || o[0] === 'pileup' || o[0] === 'st' && o[3]) hand = false;
  } return n;
}

// ---------- Mittag ----------
// Er bricht eben zum nächsten Platz auf: Beginnt der Mittag, bevor er dort recht angefangen hat, lohnt es sich nicht mehr, und er setzt sich gleich. Rückgabe: Weg und Anfang in Takten, 0: er ist schon unterwegs oder darf hier nicht unterbrechen
function vorDemWeg(w, u, b, G) {
  if (G.phasen || G.trage || !woBin(w, u, b, G)) return 0; let n = 0, x = u.x, z = u.z; for (const o of u.q) { if (o[0] === 'in') { n += wegTakte(hyp(o[1] - x, o[2] - z)); x = o[1]; z = o[2]; continue; } const k = kVon(o), s = k != null && k < ART.neben ? schrittNr(G, k) : null; return s && !s.fest && o[0] === 'do' ? n + RAST.anfang : 0; } return 0;
}
// Die Belegschaft sitzt zusammen: Der Beginn hängt am Betrieb und am Tag. Unterbrochen wird nur zwischen zwei Schritten, mit leerer Hand und nicht vor einem Schritt mit fest. true = er macht jetzt Mittag
export function mittag(w, u, b) {
  const G = gewerkVon(w, b); if (!G?.mittag || (u.carry && u.carry !== G.holMit) || u.inb !== b.id || u.inside || u.pauseT > w.t || u.scare > w.t) return false; const H = himmel(w); if (H.ph < 0 || H.nass || H.sturm || b.burn > 0) return false;
  const tag = Math.floor((w.t + UHR.versatz) / SEASON), tw = Math.floor((u.tw || 0) / 8) === tag ? u.tw : tag * 8; if (tw & 2) return false; const von = beiStunde(G.mittagUm ?? RAST.von), spiel = Math.max(0, beiStunde(G.mittagUm ? G.mittagUm + 1 : RAST.bis) - von - RAST.mal), ab = von + hash2(b.id, tag, 5) * spiel, o = u.q[0], k = o && kVon(o), gleich = o?.[0] === 'in' && !u.carry && H.ph > ab - 150 ? vorDemWeg(w, u, b, G) : 0;
  const traeger = o && k == null && (o[0] === 'do' && o[1] === 'heb' && o[2] === GRIFF / 2 || o[0] === 'reihe' && woBin(w, u, b, G) === G.anstehen);
  // Wer zum Lager trägt, kommt nur einmal je Gang an der Halde vorbei. Ist der Gang länger als die Mittagszeit, isst er davor oder danach, mit etwas Spiel, falls ihn unterwegs jemand aufhält
  const gang = traeger && u.q.find(q => q[0] === 'go'), runde = gang ? u.fu?.b || 2 * wegTakte(hyp(gang[1] - u.x, gang[2] - u.z)) + 120 : 0, frei = Math.max(0, runde - 140) / 2; if (H.ph < Math.max(von - frei, ab - runde / 2) - gleich || H.ph > ab + 260 + frei) return false; // er isst davor, wenn er sonst noch später käme
  if (u.carry && !traeger) return false; if (o && !traeger && !gleich /* auch der Träger an der Halde, seine Kraxe stellt er so lange ab */ && (k == null || o[0] !== 'do' || o[2] !== (o[1] === 'heb' || o[1] === 'setz' ? Math.ceil(o[5] / 2) : o[5]) || schrittNr(G, k)?.fest)) return false; // nur, wo ein Schritt eben beginnt
  const n = G.mittag.length; let i = u.wi % n, m = 0; while (m < n && besetzt(w, u, b, G.mittag[i])) { i = (i + 1) % n; m++; } if (m >= n) return false; /* sein Platz, sonst der nächste freie, sonst später */ const ort = { sitz: G.mittag[i] }, hier = woBin(w, u, b, G), a = spotWorld(w, b, G.mittag[i])[2], hin = weg(w, u, b, { ...G, weg: { ...G.weg, [hier + '>sitz']: G.weg?.[hier + '>mittag' + i] || G.weg?.[hier + '>mittag'] } }, hier, 'sitz', ort), her = hin.slice(0, -1).reverse(), M = (n, j) => ['do', MAHL[j].a, n, a, ART.mahl + j, n];
  const last = u.carry ? abstellen(w, u, []) : null; u.tw = tw | 2; u.pause = 'mahl'; u.q.unshift(...(last?.[0] || []), ...hin, M(RAST.sitz, 0), M(RAST.brot, 1), M(RAST.krug, 2), M(RAST.auf, 3), ...her, ['in', u.x, u.z, u.yaw, u.y, b.id], ...(last?.[1] || [])); u.pauseT = w.t + RAST.mal + 4 * hin.length; u.path = null; return true;
}
