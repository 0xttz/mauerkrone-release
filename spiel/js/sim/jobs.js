// Arbeitsablaeufe der Zivilisten. Jede Arbeitskraft hat eine Liste einfacher Schritte (u.q), ist sie leer, plant das Gebaeude den naechsten Gang.
import { naechstesLager } from './wege.js';
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { JOB_KIND } from '../data/kinds.js';
import { SPOTS } from '../data/spots/index.js';
import * as BAL from '../data/balance.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { hatTuer, TAGWERK, UHR, GANG } from '../data/tageslauf.js';
import { pathTo, step, slide, setAnim, nodeOf } from './move.js';
import { hyp } from './unit.js';
import { hash2 } from '../core/rng.js';
import { tagwerk, scheune, himmel, zwischen, besuch } from './tageslauf.js';
import { bedroht, drinbleiben, loesch, unsafeResume } from './regung.js';
import { assignBuilders, cancelBuilder, needsBuilder } from './construction-jobs.js';
import { tickSiteWork } from './site-work.js';
import { exitBlocked, throughHouse, vorplatz } from './house-entry.js';
import { gesellig } from './runde.js';
import { hofFrei, stoert, besetzt } from './karren.js';
import { anspannen, ausspannen, spann, haldenplatz, zurHalde, zumLager, seite, abladen, ansetzen, amRand, aufsitzen, eile, griffe, stand, inHaenden, imWeg, losfahren, losgehen, ankommen, nachholen, verschnaufen } from './fuhre.js';
import { FUHRE, HALDE, GRIFF, SCHWER, RICHTMASS, SCHLEIFE } from '../data/gewerke.js';
import { HOLZ, WACHE, HEILERIN, ABLAGE, fach } from '../data/gewerke-dienste.js';
import { gewerkVon, neuesRezept, abgestellt, durchgang, nebenware, nebenher, warteplatz, mittag, saatSteht, reifRuft, druschAus, wegTakte, weg, woBin, hofweg, rolle, drin, warte, st, neben, kette, aussen, abstellen, weile, abseits, gelagert, amSchrittbeginn, amWerk, schrittVon, nebenbei, uferFrei, fangAbbrechen, amUfer, uferEnde, UFERZEIT, ART } from './gewerk.js';
import { ernteplan, hinaus, merke as feldstand } from './ernte.js';
import { reife, stueckFrei, obstReift, kornReift, pflueckbar, pflueckt, ruht, winterruhe, ungesaet, halbeReif } from './reife.js';
import { fahrbar, freierPlatz, verdraengt } from './gasse.js';
import { waehle, melkkuh, weidegang, OPVIEH } from './vieh.js';
import { schritt } from './vortritt.js';
import { dienstweg } from './dienstweg.js';
import { erledigt, kehrplatz } from './einsatz.js';
import { merke, gang as getan, alter, sesshaft } from './person.js';
import { raeumFallweg, haltAn, marke } from './musse.js';
import { merke as baumfaellt, freigeben, schlagbereit, amHolz } from './baumfall.js';

const HP2 = Math.PI / 2, WALK = 1.75, HOF = /^(craft|inn|wood)$/; // HOF: hier wartet man, wo man steht, und geht ums Gerät herum
const BINDET = new Set(['feuer', 'alarm', 'braut', 'trauer']); // wer löscht, sich versteckt, gerade heiratet oder um einen Toten trauert, tritt keine Stelle an. Vom Fest weg geht das
// Niemand geht im Gleichschritt: Jeder hat sein eigenes Tempo, mit einer Last geht es etwas langsamer, mit Erz auf dem Rücken noch mehr, mit Fieber schleppt man sich
const gang = u => (0.94 + 0.14 * u.sd) * (u.sick ? 0.62 : u.kind === 'ironminer' && u.carry ? 0.82 : u.carry && u.carry !== 'kraxe' ? 0.97 : 1.02) * TAGWERK.gehen;
// Alter, die gespeicherte Eigenart sd und der laufende Auftrag bestimmen das
// Tempo. Die Bühne zählt die Schritte aus dem zurückgelegten Weg.
function gehTempo(w, u, innen = false) {
  const normal = innen ? WALK : WALK * gang(u);
  // Im Betrieb sind die Schritte zwischen zwei Handgriffen schon eingerechnet (gewerk.js).
  if (innen && u.job || u.u !== 'civ' || !sesshaft(w, w.pl[u.pl]) || u.sick || u.crim || u.scare > w.t ||
      u.pauseT > w.t || u.siteJob || u.fu || u.kind === 'oxcart' || GANG.dienst.has(u.kind)) return normal;
  const jahre = Math.max(-1, Math.min(1, (36 - alter(w, u)) / 22));
  if (u.job) {
    const last = u.kind !== 'ironminer' && GANG.fracht.has(u.carry);
    return normal * (1 + (u.sd - 0.5 + jahre * 0.35) * GANG.arbeit) * (last ? GANG.schwer : 1);
  }
  const ziel = marke(u)?.[6];
  if (!ziel || ziel === 'unterstand') return normal;
  const v = GANG.gemach.has(ziel) ? GANG.schlendern : GANG.ziel.has(ziel) ? GANG.zielstrebig : GANG.gehen;
  const last = u.carry && u.carry !== 'eimer' && u.carry !== 'leereimer';
  return (v + (u.sd - 0.5 + jahre * 0.25) * GANG.streu) * (last ? GANG.last : 1);
}
const schritte = (w, u) => gang(u) * (w.pl[u.pl]?.guilds.carters ? 1.12 : 1) / 10 / (GOODS[u.carry] ? 0.97 : 1.02); // Kacheln je Takt bei Tempo 1, mal mit, mal ohne Last
export function jobInit(w, b) {
  const j = BLD[b.t].job; b.ws = []; b.act = -99; b.made = {}; b.madeW = {};
  if (j.k === 'farm') { b.grow = 0; b.ph = 0; b.left = 0; } if (j.k === 'quarry') b.pile = 0; if (j.k === 'inn') b.ale = 0; if (j.k === 'stable') b.horses = 0; if (j.k === 'priest') b.candle = 0;
  if (j.k === 'herd') { const r = SPOTS[b.t]?.herd || [-b.w / 4, 0, b.w / 2 - 0.6, b.d / 2 - 0.6]; b.an = Array.from({ length: j.herd }, () => ({ x: w.rng.range(r[0], r[2]), z: w.rng.range(r[1], r[3]), yaw: w.rng.range(0, 6.28), a: 'eat', at: w.t, tx: null, tz: 0, n: w.t + w.rng.int(80) })); }
}
export const spotsOf = b => SPOTS[b.t]?.work?.length ? SPOTS[b.t].work : [[0, BLD[b.t].s[1] / 2 - 0.5, 0, 'hammer']];
const W = (w, b, s) => { const [x, z] = w.toWorld(b, s[0], s[1]); return [x, z, (s[2] || 0) + b.rot * HP2, s[3] || 'idle', b.y + (s[4] || 0)]; };
// Keep travel times stable. The renderer moves the pail under the udder.
const neben_ = (b, a, milking) => {
  const r = SPOTS[b.t]?.herd || [-1, 0, 1, 1], s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  const side = ((r[0] + r[2]) / 2 - a.x) * c - ((r[1] + r[3]) / 2 - a.z) * s < 0 ? -1 : 1;
  const offset = 0.55 * side, forward = milking ? -0.25 : 0.1;
  return [a.x + offset * c + forward * s, a.z - offset * s + forward * c, a.yaw - side * HP2];
};
const go = (x, z) => ['go', x, z], into = (w, b, s) => { const p = W(w, b, s); return ['in', p[0], p[1], p[2], p[4], b.id]; }, act = (a, t) => ['do', a, Math.max(1, Math.round(t))];
// Arbeitet dort schon ein Kollege, oder ist er dorthin unterwegs? Zwei Bergleute standen sonst ineinander
// Hat ein anderer dieses Ziel noch auf seiner Liste? Wer abgezogen wurde, haelt nichts mehr besetzt
const taken = (w, u, id, r) => { const v = r && r !== u.id && w.unit(r); return !!v && !!v.q?.some(s => s[1] === id); };
// Prueft, ob man von der Tuer des Betriebs zu Fuss hinkommt: niemand macht sich zu Zielen jenseits von Mauer oder Fluss auf
const walks = (w, u, b) => { const [x, z] = w.door(b), i = w.idx(x, z), a = w.nav.pass(i, u.pl) ? i : w.nav.nearest(x, z, u.pl); return (X, Z) => a >= 0 && w.nav.reach(a, w.idx(X, Z), u.pl); };
// Wer abgezogen wird, legt zurueck, was er fuer den Betrieb traegt; ungeerntete Frucht bleibt auf dem Feld
// Was er vom Feld holt, nicht was er im Winter in der Scheune drischt
export const vomFeld = u => !u.q.some(o => o[0] === 'do' && o[4] >= ART.mit && o[4] < ART.allein);
const uncut = (b, u) => { if (b.ph === 2 && vomFeld(u) && BLD[b.t].job.k === 'farm') for (const o of u.q) if (o[0] === 'load' && o[1] === BLD[b.t].job.crop) b.left += o[2]; };
function handBack(w, u, b) { uncut(b, u); const K = !u.carry && abgestellt(u); if (K && K.n && GOODS[K.last] && BLD[b.t].job.k === 'quarry') halde(w, b, K.n); const V = gelagert(u); if (V && u.hp > 0) w.give(u.pl, V.last, V.n); if (!(u.hp > 0 && u.cn > 0 && GOODS[u.carry])) return; const s = u.q.find(o => o[0] === 'put' || o[0] === 'kipp' || o[0] === 'stell' || o[0] === 'drop' || o[0] === 'ale' || o[0] === 'store' || o[0] === 'pileup'); if (s?.[0] === 'pileup' || s?.[0] === 'stell') return halde(w, b, u.cn); if (s && (s[0] !== 'drop' || BLD[b.t].job.k === 'craft')) w.give(u.pl, u.carry, u.cn); }
// Person aus allen Bindungen loesen: Pranger, Versteck, Arbeitsliste (Nummern nachruecken), Baum; danach steht sie vor der Tuer
// Lebt er und steht das Haus noch, springt er nicht vor die Tür, sondern geht hinaus. Ist das Haus weg, tritt er aus dem Grundriss heraus. sofort: Er wird gleich anderswo gebraucht
export function releaseWorker(w, u, sofort) {
  if (u.siteJob) return cancelBuilder(w, u);
  if (u.jagdwild) delete u.jagdwild;
  if (u.dev) { const h = w.bld(u.dev); if (h) h.held = Math.max(0, (h.held || 1) - 1); u.dev = 0; } u.inside = 0; const b = w.bld(u.job); if (b && BLD[b.t].job && u.q) { fangAbbrechen(w, b, u); handBack(w, u, b); } if (b?.ws) { const i = b.ws.indexOf(u.id); if (i >= 0) { b.ws.splice(i, 1); b.ws.forEach((id, k) => { const q = w.unit(id); if (q) q.wi = k; }); } }
  if (u.tree >= 0) freigeben(w, u);
  // Ein neuer Auftrag kann im selben Takt beginnen. Ohne Werkstück und
  // Werkzeug darf die alte Arbeitsbewegung nicht weiterlaufen.
  if (u.job && u.hp > 0 && (!u.path || u.carry)) setAnim(w, u, 'idle');
  u.job = 0; u.q = []; u.carry = null; u.cn = 0; u.kind = u.base || 'peasant'; u.path = null; u.wait = uferEnde(w, u); u.inb = 0; if (u.up) return;
  if (w.nav.solid[w.idx(u.x, u.z)] === 1) { const d = b && !b.gone ? w.door(b) : null, geht = !sofort && u.hp > 0 && u.u === 'civ' && w.t >= 3, h = geht ? w.bld(w.occ[w.idx(u.x, u.z)]) : null, t = h && !h.gone ? w.door(h) : null; if (t && w.nav.pass(w.idx(...t), u.pl)) { u.inb = h.id; u.q = [go(...t)]; if (SPOTS[h.t]?.weg) dienstweg(w, u, h, SPOTS[h.t]); return; } if (geht && (!h || h.gone)) { const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0 && verdraengt(w, u, n)) return; } if (d && w.nav.pass(w.idx(d[0], d[1]), u.pl)) { u.x = d[0]; u.z = d[1]; } else { const n = w.nav.nearest(u.x, u.z, u.pl); if (n >= 0) { u.x = n % w.N + 0.5; u.z = ((n / w.N) | 0) + 0.5; } } } u.y = w.hAt(u.x, u.z);
}
// Der Betrieb ist weg oder zu. Wer sich gerade im Haus versteckt, bleibt dort und hat danach keine Arbeit, statt mitten im Überfall vor der Tür zu stehen
export function freistellen(w, u) {
  const h = u.pause === 'alarm' && u.inside && u.q[0]?.[0] === 'hide' ? w.bld(u.inside) : null; if (!h || h.gone) return releaseWorker(w, u);
  const { x, z, y, inb, inside } = u, q = u.q.slice(0, u.q[1]?.[0] === 'in' ? 2 : 1); releaseWorker(w, u); Object.assign(u, { x, z, y, inb, inside, q });
}
// So viel schneller als im Buch geht die Arbeit im Betrieb t von der Hand. Die Oberfläche rechnet mit demselben Wert (proWoche in js/ui/hud-info.js)
export const tempo = (p, t) => { let k = BAL.REGIME[p.regime].work; if (p.guilds?.smiths && (t === 'smith' || t === 'armourer')) k *= 1.25; if (p.guilds?.masons && t === 'quarry') k *= 1.2; return k * (TAGWERK[t] || TAGWERK[BLD[t].job.k] || 1); };
const speedOf = (w, p, b) => tempo(p, b.t);
// Stein auf die Halde. Ab MIN_HAUL lohnt sich die Fuhre, auch wenn vier auf einmal kommen
const halde = (w, b, n) => { const vor = b.pile; b.pile = Math.min(BLD[b.t].job.pile, vor + n); if (vor < MIN_HAUL && b.pile >= MIN_HAUL) b.haulSince = w.t; };
const count = (w, b, g, n) => { b.madeW[g] = (b.madeW[g] || 0) + n; const S = w.pl[b.pl].stats, m = (S.made ||= {}); m[g] = (m[g] || 0) + n; };

// Wo Feinde auf Leute losgehen, geht vorerst keiner mehr hin. Betrieb aus und wieder an hebt das auf.
export function shun(w, b) { b.shunN = w.t < (b.shun || 0) + BAL.SEASON ? Math.min(BAL.SHUN.more, (b.shunN || 0) + 1) : 1; b.shun = w.t + BAL.SHUN.t * b.shunN; for (const id of [...(b.ws || [])]) { const u = w.unit(id); if (u) freistellen(w, u); } b.why = 'danger'; if (!(w.opt.vorrat && b.pl === 0)) w.msg(b.pl, 'shunned', 2, b.cx, b.cz, b.t); }
const shunned = (w, b) => { if (!b.shun) return false; if (w.t < b.shun) return true; if (danger(w, b, b.cx, b.cz, BAL.SHUN.r)) { b.shun = w.t + 100; return true; } if (b.why === 'danger') b.why = ''; if (w.t > b.shun + BAL.SEASON) b.shun = b.shunN = 0; return false; };
// Personal zuteilen (alle 5 Ticks je Spieler)
const PRIO = { food: 5, res: 4, town: 3, craft: 2, court: 1, mil: 1, castle: 1 };
// Lend one worker between tasks. Keep emergency staff, cargo and unfinished
// production orders in place. A blocked workshop must never teleport its staff.
const ESSENTIAL = new Set(['fire', 'heal', 'guard', 'judge', 'ox']);
function spareWorker(w, p) {
  let best, score = Infinity;
  for (const u of w.units) {
    if (u.u !== 'civ' || u.pl !== p.id || !u.job || u.siteJob || u.hp <= 0 || u.rm || u.sick || u.crim || u.leave) continue;
    if (u.up || u.inside || u.path || u.carry || u.cn || u.tree >= 0 || u.pauseT > w.t || u.scare > w.t) continue;
    if (w.nav.solid[w.idx(u.x, u.z)] || u.q.some(order => order[0] !== 'do' && order[0] !== 'neben' && !(order[0] === 'in' && u.q.at(-1)[0] === 'neben'))) continue;
    const b = w.bld(u.job), d = b && BLD[b.t];
    if (!d?.job || b.burn > 0 || ESSENTIAL.has(d.job.k)) continue;
    const cost = (b.prio || 0) * 100 + (b.ws.length === 1 ? 10 : 0) + (PRIO[d.cat] || 0);
    if (cost < score) { best = u; score = cost; }
  }
  return best;
}
export function assign(w, p) {
  const free = p._idle || []; if (!free.length) return; const open = []; for (const b of w.blds) { const d = BLD[b.t]; if (b.pl === p.id && d.w && b.prog >= 1 && b.on && b.ws.length < d.w && b.burn <= 0 && !shunned(w, b)) open.push(b); } if (!open.length) return;
  open.sort((a, b) => (b.prio || 0) - (a.prio || 0) || (a.ws.length / BLD[a.t].w) - (b.ws.length / BLD[b.t].w) || PRIO[BLD[b.t].cat] - PRIO[BLD[a.t].cat] || a.id - b.id);
  for (const b of open) { if (!free.length) break; let bi = 0, bd = 1e9; for (let i = 0; i < free.length; i++) { const d = (free[i].x - b.cx) ** 2 + (free[i].z - b.cz) ** 2; if (d < bd) { bd = d; bi = i; } } einstellen(w, free.splice(bi, 1)[0], b); }
}
// Eine Stelle antreten. Wer nachts im Bett liegt, bleibt liegen und kommt am Morgen
export function einstellen(w, u, b) {
  const bett = u.inside && u.q[0]?.[0] === 'hide' && zwischen(w, 21, 4.6) ? u.q[0] : null;
  const exit = bett && u.q[1]?.[0] === 'in' && hatTuer(w.bld(u.inside)) ? u.q[1] : null;
  if (u.fu) u.fu = null; u.job = b.id; u.wi = b.ws.length; b.ws.push(u.id); u.kind = JOB_KIND[b.t] || 'peasant'; if (b.t === 'stage' && b.ws.some(id => id !== u.id && w.unit(id)?.kind === 'jester')) u.kind = 'minstrel'; merke(w, u, 'stelle', b.t); u.q = []; u.path = null; u.wait = 0; u.carry = null; u.cn = 0;
  if (u.amUfer) u.wait = uferEnde(w, u);
  const s = spotsOf(b), [dx, dz] = w.door(b), G = gewerkVon(w, b); u.wn = 0; if (G) u.dg = u.nb = u.wa = u.al = 0; u.q.push(go(dx, dz), G && (G.rollen || []).some(r => r.versatz) ? ['anfang'] : HOF.test(BLD[b.t].job.k) && G?.neben ? go(dx, dz) /* in der Werkstatt sagt der Plan, wohin zuerst */ : into(w, b, s[b.t === 'stage' ? +(u.kind === 'minstrel') : u.wi % s.length])); u.seit = w.t; if (bett) { if (exit) u.q.unshift(exit); u.q.unshift(bett); u.pause = 'schlaf'; u.pauseT = bett[2]; } else { u.pause = ''; u.pauseT = 0; }
}

// Liegt zwischen der erreichbaren Kachel m und dem Ziel eine Mauer, ein geschlossenes Tor oder ein Graben?
const quer = (w, m, x, z, pl) => { const a = m % w.N + 0.5, c = ((m / w.N) | 0) + 0.5, k = Math.ceil(hyp(x - a, z - c) * 3); for (let i = 1; i < k; i++) { const j = w.idx(a + (x - a) * i / k, c + (z - c) * i / k), s = w.nav.solid[j]; if (w.wk[j] || s === 3 || (s === 2 && !w.nav.pass(j, pl))) return true; } return false; };
// naechstes Lager, zu dem man von der Tuer des Betriebs aus kommt; gibt es keins, das naechste ueberhaupt
const lager = (w, pl, kind, b) => naechstesLager(w, pl, kind, b) || w.nearStore(pl, kind, b.cx, b.cz);

const MIN_HAUL = 2;
// An interrupted trip stops reserving its pile as soon as the pickup leaves the queue.
const reserved = (w, q) => q.res && w.unit(q.res)?.q?.some(o => o[0] === 'pile' && o[1] === q.id);
// Was auf der Halde liegt, ohne das, was andere Karren davon noch holen. Liegt danach noch eine ganze Fuhre da, spannt u schon an und stellt sich als Nächster an. Mehr als zwei auf einmal wollen nicht hin
const uebrig = (w, q, u) => { let n = q.pile, k = 0; for (const b of w.blds) if (b.t === 'oxpost' && b.pl === q.pl) for (const id of b.ws) { const c = id !== u.id && w.unit(id), o = c && c.q?.find(o => o[0] === 'pile' && o[1] === q.id); if (o) { n -= o[2] - (c.cn || 0); k++; } } return k > 1 ? 0 : n; };
// Ist an der Halde noch eine Seite frei, fährt er gleich los, sonst so, dass der andere fort ist, wenn er ankommt. Steht er am Lager im Weg, wartet er lieber vor dem Bruch, und wer dem anderen dort im Weg steht, lädt vor ihm
const ladeseite = (w, u, q, auch) => haldenplatz(w, u, q, (x, z, a) => besetzt(w, u, x, z, a, auch));
const gleichFrei = (w, q, u) => { if (ladeseite(w, u, q, 1)) return true; const c = w.unit(q.res), o = c.q[0], l = hyp(q.cx - u.x, q.cz - u.z); if (c !== u && c.path && l < hyp(q.cx - c.x, q.cz - c.z)) return stoert(w, u); return c !== u && !c.path && o?.[0] === 'pile' && c.cn > 0 && (o[3] + RAEUMT <= l / (FUHRE.leer * schritte(w, u)) || stoert(w, u)); };
const RAEUMT = 20; // so viele Takte braucht der Beladene, bis er den Hof verlassen hat

// Seit dem Aufbruch kann das Lager fort, abgeschnitten oder der Eingang
// verlegt sein. Auch nach einem Ausweichweg wird erst vor Ort gebucht.
function amSpeicher(w, u, b, g) {
  const art = GOODS[g].s, stores = w.stores(u.pl, art), from = nodeOf(w, u);
  let nearest = null, distance = Infinity;
  for (const s of stores) {
    if (!u.up && s.t === 'armoury' && u.kind !== 'oxcart' && u.inb === s.id) return s;
    if (!u.up && s.t === 'stock') {
      const rand = hyp(Math.max(0, s.x - u.x, u.x - s.x - s.w), Math.max(0, s.z - u.z, u.z - s.z - s.d));
      if (u.kind === 'oxcart' ? amRand(s, u) : rand < 0.75) return s;
    }
    const [x, z] = w.door(s), d = hyp(x - u.x, z - u.z);
    if (d >= distance || !w.nav.reach(from, w.idx(x, z), u.pl)) continue;
    if (!u.up && s.t === 'armoury') {
      if (u.kind === 'oxcart' ? d < 1.5 : (Math.abs(u.x - s.cx) < s.w / 2 && Math.abs(u.z - s.cz) < s.d / 2 && d < 2.8)) return s;
    } else if (!u.up && d < (u.kind === 'oxcart' ? 1.5 : 1.05)) return s;
    nearest = s; distance = d;
  }
  if (nearest) {
    const L = u.kind === 'oxcart' && zumLager(w, u, nearest, [u.x, u.z], g);
    u.q.unshift(...(L ? L.slice(0, -1) : toStore(w, nearest, u)));
  } else {
    b.why = stores.length ? 'noway' : 'nostore:' + art;
    u.wait = w.t + 25;
    setAnim(w, u, 'idle');
  }
  return null;
}

// Die Bühne braucht die tatsächliche Übergabe. Ein Wechsel der Last allein
// kann auch ein Arbeitsschritt neben dem Lager sein. Kraxe und Karren haben
// ihren eigenen Ablauf mit mehreren Griffen.
function umschlag(w, u, s, g, n) {
  const gefaess = u.q[0][0] === 'kipp' ? u.q[0][1] : null;
  const nebenware = u.q[0][0] === 'put' && u.q[0][1];
  const rest = n > 0 && u.cn > 0.001 && !nebenware ? g : gefaess;
  if (u.kind !== 'oxcart' && gefaess !== 'kraxe')
    w.emit('umschlag', { t: w.t, id: u.id, job: u.job, pl: u.pl, lager: s.id, g, n, rest, x: u.x, z: u.z });
}

const TREATMENT_REACH = 1.1;
function readyForCare(w, patient) {
  if (!patient?.sick || patient.hp <= 0 || patient.rm) return false;
  if (patient.inside) return w.bld(patient.inside)?.burn <= 0;
  return !patient.q.some(o => o[0] === 'hide') && !(patient.inb && patient.q[0]?.[0] === 'in');
}

// Wohin schleppt er sich gerade? Sein Haus, solange er noch nicht darin liegt
const heimwaerts = (w, c) => { const o = !c.inside && c.q.find(o => o[0] === 'hide' && o[3] === 'k'), h = o && w.bld(o[1]); return h && !(h.burn > 0) ? h : null; };
// So viele Takte braucht er noch bis zur Tür, und so viele braucht sie dorthin
const nochBis = (w, c, h) => { const [x, z] = w.door(h); return hyp(c.x - x, c.z - z) * 11.5 / (WALK * gang(c)); }, siebis = (w, u, h) => { const [x, z] = w.door(h); return hyp(u.x - x, u.z - z) * 10.5 / (WALK * gang(u)); };

function checkVisit(w, u) {
  // A fire response or shelter order can precede the visit. Leave that work intact.
  const q = u.q;
  let i = 0;
  while (q[i]?.[0] === 'go' || q[i]?.[0] === 'in' || q[i]?.[0] === 'near' || q[i]?.[1] === 'tuer') i++;
  const treating = i === 0;
  while (q[i]?.[0] === 'do' || q[i]?.[0] === 'load' || q[i]?.[0] === 'drop') i++; // am Bett sind es mehrere Handgriffe
  if (q[i]?.[0] !== 'cure') return;

  // The exit step of besuch identifies the original house, including in old saves.
  const patient = w.unit(q[i][1]), exit = q[i + 1]?.[0] === 'in' ? q[i + 1] : null, house = exit?.[5] || 0;
  if (!treating && house && patient?.sick && patient.hp > 0 && !patient.rm && heimwaerts(w, patient)?.id === house) return; // er ist gleich daheim, dort treffen sie sich
  if (readyForCare(w, patient) && patient.inside === house) {
    if (!treating) return;
    if (house ? u.inb === house : !!u.up === !!patient.up && hyp(u.x - patient.x, u.z - patient.z) < TREATMENT_REACH) return;
  }
  if (patient?.r === u.id) patient.r = 0;
  const rest = q.slice(exit ? i + 2 : i + 1), nimmt = rest.length && !u.carry ? aussen(gewerkVon(w, w.bld(u.job)), 4) : [], steht = q.find(o => o[0] === 'load' && o[1] === 'arznei' && o[4] !== undefined); if (nimmt.length && steht) nimmt[1] = steht; /* dort steht er, bis sie ihn nimmt */ u.q = [...nimmt, ...(house && u.inb === house ? [exit] : []), ...rest]; // den Korb nicht am Bett vergessen
  u.path = null;
}
// Heilerin: Wer daheim liegt, bekommt Besuch am Bett. Wer noch auf dem Heimweg ist, zu dem bricht sie auf, wenn er gleich da ist, bis dahin macht sie ihre Arbeit weiter. Mit dem Korb in der Hand geht sie auch zu einem, der vor ihr ankommt. vor: Takte Spielraum dabei. Schritte bis zur Heilung oder null
function krankenbesuch(w, u, b, vor = 0) {
  const d = BLD[b.t], hin = walks(w, u, b), im = c => (c.inside ? w.bld(c.inside) : heimwaerts(w, c)), geht = c => { if (c.inside) return readyForCare(w, c); const h = heimwaerts(w, c); return h ? c.sick && c.hp > 0 && !c.rm && nochBis(w, c, h) < (u.carry === 'arznei' ? vor + siebis(w, u, h) : HEILERIN.voraus) : c.q.length > 0 && readyForCare(w, c); }, wo = c => (im(c) ? w.door(im(c)) : [c.x, c.z]); let best = null, bd = d.job.range ** 2; for (const c of w.units) if (c.u === 'civ' && c.pl === u.pl && c !== u && c.sick && geht(c) && !taken(w, u, c.id, c.r)) { const e = (c.x - b.cx) ** 2 + (c.z - b.cz) ** 2; if (e < bd && hin(...wo(c))) { bd = e; best = c; } }
  if (!best) return null; best.r = u.id; const h = im(best), G = gewerkVon(w, b); if (h) { const B = besuch(w, h, ['do', 'pour', 45], ['cure', best.id]); if (!best.inside) B.splice(1, 0, ['fn', 'tuer', best.id, h.id]); return B; } if (!G?.draussen) return [['near', best.id, TREATMENT_REACH], ['do', 'pour', 45], ['cure', best.id]];
  const korb = aussen(G, 0); korb[1] = ['drop', 'arznei']; return [['near', best.id, TREATMENT_REACH], ...korb, ...[1, 2, 3, 4].flatMap(i => aussen(G, i)), ['cure', best.id]]; // im Freien sieht man jeden Griff, zusammen dauern sie so lange wie am Bett
}
// Es ist jemand krank geworden: Sie stellt hin, was sie in der Hand hat, holt den Arzneikorb und geht. Danach macht sie dort weiter, wo sie aufgehört hat
function krankenruf(w, u, b) {
  if (!(w.pl[u.pl].sick > 0) || u.pauseT > w.t || u.inb !== b.id || u.inside || u.q.some(o => o[0] === 'cure') || !amSchrittbeginn(u)) return; const G = gewerkVon(w, b); if (!G?.draussen) return; const V = krankenbesuch(w, u, b); if (!V) return;
  const H = abstellen(w, u, []), hier = woBin(w, u, b, G), a = wohin(w, b, G, 'arznei'), heim = [go(...w.door(b)), ...weg(w, u, b, G, 'tor', 'arznei'), ...aussen(G, 6, a)]; if (nebenbei(u)) u.q.shift();
  const weiter = u.q.length ? [...weg(w, u, b, G, 'arznei', hier && hier !== 'tor' ? hier : 'kessel'), ['in', u.x, u.z, u.yaw, u.y, b.id], ...(H?.[1] || [])] : [];
  u.q.unshift(...(H?.[0] || []), ...weg(w, u, b, G, hier, 'arznei'), ...aussen(G, 5, a), ...weg(w, u, b, G, 'arznei', 'tor'), ...V, ['fn', 'kranke'], ...heim, ...weiter); u.path = null; u.wait = 0;
}
// Lässt er die Kurbel los, fällt der Eimer am Seil hinunter, hängt er schon voll am Haken, bleibt er voll: b.st.seil 1 = unten, 2 = voll am Haken. Damit löscht er oder kurbelt danach dort weiter
function amSeil(w, u, b) { const q = b.t === 'well' && !u.carry && amWerk(u), i = q ? q.k % 100 : 9; if (!q || q.k >= 200 || i > 2 || !i && q.rest >= q.n) return; (b.st ||= {}).seil = i < 2 ? 1 : 2; }
// Brennt es, während sie am Brunnen oder an der Wache zugange sind? Dann bleibt alles liegen
function brandruf(w, u, b) {
  // Auch auf dem Heimweg hört er den Brandruf. Wer schon schläft, tritt
  // durch den normalen Ausgang, bevor er sich den Eimer holt.
  if (u.pause === 'schlaf' && u.pauseT > w.t && brand(w, u, b)) {
    u.pauseT = w.t; u.pause = '';
    if (u.inside && u.q[0]?.[0] === 'hide') { u.q[0][2] = w.t; return; }
    if (!u.inb || u.inb === b.id) {
      u.q = u.inb ? [] : [['go', ...w.door(b), 1.35]];
      u.path = null; u.wait = 0;
      if (!u.inb) u.q.push(['do', 'idle', 1]);
      return;
    }
  }
  if (u.pauseT > w.t || u.inside || !u.q.length || u.carry === 'bucket' || u.carry === 'loescheimer' || u.q.some(o => o[1] === 'dowse') || u.q.at(-1)[1] === 'idle' && u.q.at(-1)[4] === undefined /* er hat es schon gesehen */) return; const q = brand(w, u, b); if (!q || !gewerkVon(w, b)) return; u.eim = 0; amSeil(w, u, b); if (u.carry === 'wassereimer' || u.carry === 'leereimer') { u.eim = eimerort(w, u, b); u.carry = u.carry === 'leereimer' ? 'loescheimer' : 'bucket'; } // mit dem, was er gerade in der Hand hat, löscht er
  let n = 0; if (u.inb === b.id) while (u.q[n]?.[0] === 'in') n++; u.q = [...u.q.slice(0, n), ['do', 'idle', b.t === 'well' ? 3 : 9, Math.atan2(q.cx - u.x, q.cz - u.z)]]; u.path = null; u.wait = 0; // bis zum nächsten Halt, damit er nicht quer durchs Gerät rennt
}
// Welcher Eimer ist es? u.eim: der Platz, von dem der Eimer kommt, mit dem er löscht. Fehlt es, ist es der bereitgestellte. So liest es auch js/render/werkstueck-dienste.js
const LOESCHT = new Set(['bucket', 'loescheimer']);
function eimerort(w, u, b) { if (b.t === 'well') return 'haken'; const k = schrittVon(w, u)?.k ?? 0; return Math.floor(k / 100) % 10 === 2 ? (k % 100 < 4 ? 'reihe1' : 'reihe2') : 'eimerplatz'; }
// Der nächste bereitgestellte Eimer, den kein Kollege genommen hat
function freierEimer(w, u, b, G) { const n = G.eimer.length, fort = new Set(b.ws.map(id => w.unit(id)).filter(q => q && q !== u).map(q => (q.carry === 'wassereimer' || q.carry === 'leereimer' ? eimerort(w, q, b) : LOESCHT.has(q.carry) || q.q.some(o => o[1] === 'dowse') ? q.eim || G.eimer[q.wi % n] : 0))); for (let i = 0; i < n; i++) if (!fort.has(G.eimer[(u.wi + i) % n])) return G.eimer[(u.wi + i) % n]; return G.eimer[u.wi % n]; }
// Vor dem brennenden Haus stellt sich jeder neben die anderen, eine Kachel weiter: [x, z]
function loeschstand(w, u, b, von) {
  const [x, z] = w.door(b).slice(0, 2).map(v => Math.floor(v) + 0.5), quer = b.rot % 2 === 1, B = w.units.filter(c => c !== u && c.u === 'civ' && !c.inside && c.hp > 0 && Math.abs(c.x - x) + Math.abs(c.z - z) < 40).map(c => { const i = c.q.findIndex(o => o[1] === 'dowse' && o[2] === b.id), o = i < 0 ? null : c.q.slice(0, i).findLast(o => o[0] === 'in' || o[0] === 'go'); return o ? [o[1], o[2]] : i >= 0 || !c.path ? [c.x, c.z] : null; }).filter(Boolean);
  const q = (quer ? von.cz - z : von.cx - x) < 0 ? -1 : 1; for (const v of [0, q, -q, 2 * q, -2 * q]) { const X = quer ? x : x + v, Z = quer ? z + v : z, i = w.idx(X, Z); if (v && (w.nav.solid[i] || w.occ[i] || w.wk[i])) continue; if (!B.some(p => hyp(p[0] - X, p[1] - Z) < 0.6)) return [X, Z]; } return [x, z];
}
const brand = (w, u, b) => { let best = null, bd = BLD[b.t].job.range ** 2; for (const q of w.blds) if (q.burn > 0 && (q.pl === u.pl || w.friend(q.pl, u.pl))) { const e = (q.cx - b.cx) ** 2 + (q.cz - b.cz) ** 2; if (e < bd) { bd = e; best = q; } } return best; };
// Am Becken oder Bottich: den leeren Eimer eintauchen, voll heraus. Neun Takte wie bisher
export const eintauchen = a => [['do', 'heb', 5, a, null, 9], ['load', 'bucket', 1], ['do', 'heb', 3, a, null, 9]];
// Der nächste Brunnen, an dem gerade ein Platz frei ist: Weg dorthin als Schritte oder null
const SCHOEPFT = [[0.79, 1.16, Math.PI], [-0.79, 1.16, Math.PI], [0.42, 0.66, HP2, 0.06]];
function zumBrunnen(w, u, b) {
  const hin = walks(w, u, b); let best = null, bd = WACHE.weit; for (const q of w.blds) if (q.t === 'well' && q.pl === u.pl && q.prog >= 1 && !(q.burn > 0)) { const [x, z] = w.door(q), e = hyp(x - b.cx, z - b.cz); if (e < bd && hin(x, z)) { bd = e; best = q; } } if (!best) return null;
  const P = SCHOEPFT.map(s => [...w.toWorld(best, s[0], s[1]), s[2] + best.rot * HP2, best.y + (s[3] || 0)]), [x, z, a, y] = P.find(([x, z]) => !w.near(x, z, 0.5).some(c => c !== u && c.u === 'civ' && !c.inside)) || P[0]; return [go(...w.door(best)), ['in', x, z, a, y, best.id]];
}

// ---- Schritte ----
// Achtung, Baum! In n Takten fällt er: o[1] der Baum, o[2] die Richtung
const warne = (w, u, o, n) => { const t = w.trees[o[1]]; if (t && t.st !== 2 && o[2] !== undefined) { baumfaellt(w, t, o[2], w.t + n + 1); raeumFallweg(w, u.pl, t, o[2]); } };
const OP = {
  sieh,
  go(w, u, o) {
    u.inside = 0; // wer geht, ist draussen, auch wenn ihn die Arbeit aus dem Haus holt
    if (u.inb && vorplatz(w, u, w.bld(u.inb))) return 0;
    if (u.inb) { const b = w.bld(u.inb); if (b && BLD[b.t].walk === 'block') { const [dx, dz] = w.door(b); if (!schritt(w, u, b, dx, dz, WALK * (o[3] ? o[3] * 1.6 : 1), undefined, o[3] ? 'run' : u.carry ? 'carry' : 'walk')) return 0; } u.inb = 0; u.path = null; }
    if (!u.path) { if (hyp(u.x - o[1], u.z - o[2]) < 0.7) { u.fail = 0; return 1; } const n = w.idx(o[1], o[2]), r = pathTo(w, u, n); if (r === undefined) return 0; if (r === false) { u.fail = (u.fail || 0) + 1; u.wait = w.t + 25; const m = w.nav.nearest(o[1], o[2], u.pl, nodeOf(w, u), 6), b = w.bld(u.job); if (m >= 0 && m !== n && !quer(w, m, o[1], o[2], u.pl)) { o[1] = m % w.N + 0.5; o[2] = ((m / w.N) | 0) + 0.5; return 0; } if (b) b.why = 'noway'; setAnim(w, u, 'idle'); if (u.fail > (u.carry && u.carry !== 'waste' ? 40 : 3)) { u.fail = 0; return -1; } return 0; } }
    const p = w.pl[u.pl], karren = u.kind === 'oxcart', fuhre = u.fu && (karren || GOODS[u.carry]) ? u.fu.p * eile(u) : 1;
    const v = karren || o[3] || u.fu ? (karren ? (!u.job ? 1.35 : u.carry ? FUHRE.beladen : FUHRE.leer) : WALK) * fuhre * gang(u) : gehTempo(w, u);
    const s = step(w, u, v * (p && p.guilds.carters ? 1.12 : 1) * (o[3] || 1), o[3] ? 'run' : u.carry ? 'carry' : 'walk'); if (s === 'arrived') { u.fail = 0; return 1; } return 0;
  },
  // im Haus bleiben, bis die Zeit um und die Luft rein ist (o: Haus, Ende, 1 = nur daheim und jederzeit zur Arbeit zu rufen, 'k' = krank)
  hide(w, u, o) {
    const b = w.bld(o[1]);
    u.path = null;
    if (b && !(b.burn > 0) && !(o[3] === 'k' && !u.sick)) {
      u.inside = b.id;
      setAnim(w, u, 'idle');
      if (w.t < o[2]) return 0;
      // An einer gemeinsamen Tür kommt erst der Vordere ganz heraus.
      if (u.job === b.id && w.t - o[2] < 12 && b.ws.some(id => {
        const q = id !== u.id && w.unit(id);
        return q && !q.inside && hyp(q.x - u.x, q.z - u.z) < 0.35;
      })) return 0;
      if (drinbleiben(w, u, b)) { o[2] = w.t + 20 + u.id % 10; return 0; }
      if (hatTuer(b)) {
        if (exitBlocked(w, u, b)) return 0;
        u.yaw = b.rot * HP2;
      }
    } else if (hatTuer(b) && b.burn > 0 && u.inside === b.id) {
      if (exitBlocked(w, u, b, true)) return 0;
      u.yaw = b.rot * HP2;
    }
    u.inside = 0; u.scare = 0;
    if (u.pause === 'alarm' && !(u.pauseT > w.t)) u.pause = '';
    return 1;
  },
  in(w, u, o) {
    const b = o[5] && w.bld(o[5]), v = gehTempo(w, u, true);
    const passed = hatTuer(b) ? throughHouse(w, u, b, o, v) : null;
    if (!(passed ?? schritt(w, u, b, o[1], o[2], v, o[4], u.carry === 'schub' ? 'push' : u.carry ? 'carry' : 'walk'))) return 0;
    u.yaw = o[3] ?? u.yaw;
    if (o[5]) u.inb = o[5];
    return 1;
  },
  do(w, u, o) {
    if (o[1] === 'fish') { const b = w.bld(u.job); if (b?.uferkorb) delete b.uferkorb; }
    if (o[4] && o[6] !== undefined) gesellig(w, u, o);
    if (o[1] === 'bless' && o[4] && !o[5] && o[6] === undefined && u.kind === 'priest') {
      o[5] = 1;
      const c = w.unit(o[4]), cq = c?.q?.[0];
      if (c && c.u === 'civ' && c.pl === u.pl && c.hp > 0 && !c.siteJob && !(c.scare > w.t) && !c.inside && !c.inb && !c.carry && !c.sick && !c.crim && !c.leave && c.kind !== 'oxcart' && !c.pause && !(cq?.[0] === 'do' && /^(sit|sew|pray|sleep|ill)/.test(cq[1]))) {
        const a = Math.atan2(u.x - c.x, u.z - c.z);
        c.path = null;
        c.yaw = a;
        c.q = [['do', 'verneigen', 16, a], ...(c.q || [])];
      }
    }
    setAnim(w, u, o[1]); if (o[1] === 'chop' && o[2] % 14 === 0 && u.q[1]?.[0] === 'fell') warne(w, u, u.q[1], o[2]); // auch wenn er nach dem Mittag weitermacht
    const b = u.pauseT > w.t ? null : w.bld(u.job); if (b) b.act = w.t; /* beim Bier und auf dem Fest raucht daheim keine Esse */ if (o[3] != null) u.yaw = o[3];
    if (o[1] === 'pour' && b?.t === 'inn' && o[2] === 1) {
      for (const c of w.near(u.x, u.z, 1.8)) {
        if (c === u || c.u !== 'civ' || c.pl !== u.pl || c.inside || b.ws.includes(c.id)) continue;
        const cq = c.q?.[0];
        if (cq?.[0] === 'do' && (cq[1] === 'sit' || cq[1] === 'sitzhorch')) cq[1] = 'sitzkrug';
      }
    }
    if (--o[2] <= 0) return 1; const ph = (w.t - u.at) % 14; if (ph === 7) { const s = { chop: 'chop', saw: 'saw', hammer: 'hammer', pick: 'pick', dig: 'dig', reap: 'scythe', pluck: 'pluck', milk: 'milk', stir: 'stir', knead: 'knead', pour: 'pour', sew: b?.t === 'weaver' ? 'loom' : '', ernten: 'pluck', binden: 'pluck', brechen: 'pick', dreschen: 'hammer', hacken: 'dig', schaben: 'saw', schleifen: 'saw', wetzen: 'saw', treten: 'knead', stampfen: 'knead', schoepfen: 'pour', tauchen: 'pour', schieben: 'stir' }[o[1]]; if (s) w.sfx(b && (b.t === 'smith' || b.t === 'armourer') && s === 'hammer' ? 'anvil' : s, u.x, u.z, 0.5); } return 0; },
  take(w, u, o) {
    const p = w.pl[u.pl], g = o[1], n = o[2], b = w.bld(u.job), s = amSpeicher(w, u, b, g);
    if (!s) return u.q[0] === o ? -1 : 0;
    if (p.goods[g] >= n) {
      p.goods[g] -= n; u.carry = g; u.cn = n; b.why = '';
      umschlag(w, u, s, g, -n);
      return 1;
    }
    b.why = 'need:' + g; setAnim(w, u, 'idle'); u.wait = w.t + 18;
    o[3] = (o[3] || 0) + 1; return o[3] > 22 ? -1 : 0;
  },
  put(w, u, o, schwer) { const g = u.carry, p = w.pl[u.pl], b = w.bld(u.job); if (!g && o[3] > 0) { setAnim(w, u, 'idle'); if (--o[3] > 0) return 0; ankommen(w, u); return 1; } if (!g || !GOODS[g]) { u.carry = null; return 1; }
    const s = amSpeicher(w, u, b, g);
    if (!s) return 0;
    if (o[3] > 0) { // der Fuhrmann lädt Griff für Griff ab, js/sim/fuhre.js
      if (imWeg(w, u, o)) { setAnim(w, u, 'idle'); return 0; } ansetzen(w, u, o, g, u.cn, 0); setAnim(w, u, 'idle'); o[3]--; const i = griffe(1, o[4], o[6]).indexOf(stand(o)); if (i < 0) return 0; const n = inHaenden(u, { laden: false, n: o[4], z: o[6] }, i), v = w.give(u.pl, g, n); u.cn -= v; if (v && b) { count(w, b, g, v); p.week[g] = (p.week[g] || 0) + v; b.why = ''; } if (v) getan(w, u, g, v, u.cn <= 0.001); /* ein Gang, auch wenn er zehnmal zugreift */ if (u.cn <= 0.001) { u.carry = null; u.cn = 0; } return 0;
    }
    const v = w.give(u.pl, g, u.cn); u.cn -= v;
    if (v) {
      getan(w, u, g, v);
      umschlag(w, u, s, g, v);
    }
    if (v && b) { count(w, b, g, v); p.week[g] = (p.week[g] || 0) + v; if (GOODS[g].s === 'food') { p.week.foodIn += v; p.stats.food += v; } } if (u.cn <= 0.001) { u.carry = null; u.cn = 0; if (b) b.why = ''; return 1; } if (o[1]) { u.carry = null; u.cn = 0; return 1; } if (b) b.why = (w.stores(u.pl, GOODS[g].s).length ? 'full:' : 'nostore:') + GOODS[g].s; o[2] = (o[2] || 0) + 1; const S = o[2] > 1 && b && b.t !== 'oxpost' && abseits(w, u); if (S) { const n = schwer || GRIFF, v = Math.ceil(n / 2); u.q.unshift(go(S[0], S[1]), ['do', 'setz', v, S[2], null, n], ['weile', g, u.cn], ['do', 'heb', n - v - 1, S[2], null, n], go(u.x, u.z)); return 0; } if (u.kind === 'oxcart') { setAnim(w, u, 'idle'); u.wait = w.t + 25; return 0; } /* das Gespann bleibt an seinem Platz stehen und dreht keine Runden */ if (o[2] % 3 === 0) { const a = w.rng.next() * 6.283, x = u.x + Math.cos(a) * 1.3, z = u.z + Math.sin(a) * 1.3; if (w.inside(x, z, 2) && !w.nav.solid[w.idx(x, z)]) { u.q.unshift(go(x, z)); return 0; } } else if (o[2] > 1) u.yaw += o[2] % 2 ? 0.9 : -0.7; setAnim(w, u, 'idle'); u.wait = w.t + 25; return 0; }, // o[1]: Nebenware, bei vollem Lager weg damit. o[2]: So oft stand er schon vergebens. Beim zweiten Mal tritt er zur Seite und setzt ab (weile in gewerk.js), ist nirgends Platz, sieht er sich um und geht jedes dritte Mal ein paar Schritte
  load(w, u, o) { if (!o[2] && o[4] !== undefined) { u.carry = gewerkVon(w, w.bld(u.job))?.holMit || null; u.cn = 1; u.q = [o]; return 1; } /* auf der Halde lag nichts mehr */ u.carry = o[1]; u.cn = o[2]; return 1; },
  stell(w, u) { const o = u.q.find(q => q[0] === 'load' && q[4] !== undefined); if (o) o[2] = u.cn; u.carry = null; u.cn = 0; return 1; }, // auf die Kraxe, die neben ihm steht
  kehrt(w, u) { let l = 1.5; for (const s of w.stores(u.pl, 'stock')) for (const [d, a] of [[u.x - s.x, -HP2], [s.x + s.w - u.x, HP2], [u.z - s.z, Math.PI], [s.z + s.d - u.z, 0]]) if (Math.abs(d) < l && u.x > s.x - 1 && u.x < s.x + s.w + 1 && u.z > s.z - 1 && u.z < s.z + s.d + 1) { l = Math.abs(d); u.yaw = a; } setAnim(w, u, 'idle'); return 1; }, // mit dem Rücken zum Lager
  kipp(w, u, o) { const q = ['put', 0, o[2]], kraxe = o[1] === 'kraxe', r = OP.put(w, u, q, kraxe ? SCHWER : GRIFF); o[2] = q[2]; if (kraxe && u.q[2]?.[0] === 'weile') u.q.splice(5, 0, ['kehrt'], ['do', 'setz', SCHWER / 2, null, null, SCHWER]); if (r === 1) { u.carry = o[1]; u.cn = 1; u.q.splice(2, 0, ...verschnaufen(w, u)); } return r; }, // abladen, das Gefäß behält er (Kraxe, Korb, Kiepe, Sack; der Zeidler den Honigtopf). Nur die Kraxe leert er rücklings. War er schneller als nötig, verschnauft er, bevor er zurückgeht
  // An der Halde lädt immer nur einer. Der Nächste wartet mit Abstand bei (x, z), bis der andere seine Kraxe auf dem Rücken hat: ['reihe', höchstens, x, z, Blick]
  reihe(w, u, o) { const b = w.bld(u.job); if (!b || --o[1] <= 0 || !b.ws.some(id => id !== u.id && belaedt(w.unit(id)))) return 1; if (schritt(w, u, b, o[2], o[3], WALK, undefined, 'carry')) { setAnim(w, u, 'idle'); u.yaw = o[4]; } return 0; },
  drop(w, u, o) { const q = o[1] && u.q.find(q => q[0] === 'load' && q[1] === o[1]); if (q) { q[3] = u.x; q[4] = u.z; } u.carry = null; u.cn = 0; return 1; }, // o[1]: das nimmt er gleich hier wieder auf
  achtung(w, u, o) { if (!schlagbereit(w, u, o[1])) return -1; warne(w, u, o, u.q[1]?.[2] || 0); return 1; },
  fell(w, u, o) {
    if (!schlagbereit(w, u, o[1])) return -1;
    const t = w.trees[o[1]], dir = o[2] ?? Math.atan2(t.x - u.x, t.z - u.z);
    w.cutTree(t, 0, dir);
    haltAn(w, t, dir, HOLZ.faellt + 2);
    const stueck = u.q.find(q => q[0] === 'load' && q[1] === 'log');
    if (stueck) stueck[3] = t.id;
    w.sfx('treefall', t.x, t.z); u.tree = -1; return 1;
  },
  sap(w, u, o) {
    if (u.carry !== 'sapling' || hyp(u.x - o[1], u.z - o[2]) > 0.75) return -1;
    const t = w.addTree(o[1], o[2], o[3], 0.06, 0.85 + 0.3 * w.rng.next());
    if (!t) return -1;
    w.emit('tree', { id: t.id, st: 0 }); u.carry = null; u.cn = 0;
    return 1;
  },
  ph(w, u, o) { const b = w.bld(u.job); if (b) { b.ph = o[1]; b.grow = 0; } return 1; },
  pileup(w, u, o) { const b = w.bld(u.job), n = o[1] || 1; halde(w, b, n); getan(w, u, Object.keys(BLD[b.t].job.out)[0], n); if (o[1] && !o[2]) { u.carry = null; u.cn = 0; } return 1; }, // ohne Zahl: alter Ablauf, eins aus der Ferne. o[2]: das Gefäß behält er
  pile(w, u, o) {
    const b = w.bld(o[1]);
    if (o[3] !== undefined && u.kind !== 'oxcart') return -1; // der Karren steht woanders
    if (b && imWeg(w, u, o)) { setAnim(w, u, 'idle'); return 0; }
    const g = Object.keys(BLD[b?.t]?.job?.out || {})[0]; if (o[3] !== undefined && o[3] === o[4]) { const v = Math.min(o[2], b?.pile || 0); o[2] = g === 'stone' && v > 4 ? v - v % 4 : v; ansetzen(w, u, o, g, o[2], 1); } // er hält: Stein in vollen Griffen, der Rest wartet auf die nächste Fuhre
    const e = o[3] === undefined ? 0 : (o[3]--, stand(o)), G = e ? griffe(0, o[4], o[6]) : [0], i = G.indexOf(e);
    if (e) { setAnim(w, u, 'idle'); if (i < 0) return o[3] <= 0 ? 1 : 0; o[5] = 0; if (i && u.cn >= o[2]) return 0; } // laden Griff für Griff, js/sim/fuhre.js
    if (!b || b.pl !== u.pl || b.pile < 1) return i ? 0 : u.q[2]?.[0] === 'do' && abgestellt(u) ? 1 : -1; // der Träger nimmt seine Kraxe leer wieder mit
    const cart = u.job !== b.id;
    let n = Math.min(e ? Math.ceil((o[2] - (i ? u.cn : 0)) / (G.length - i) - 1e-6) : o[2], b.pile);
    if (cart) {
      if (!i && b.res !== u.id && reserved(w, b) && uebrig(w, b, u) < o[2]) return -1; // hat er einmal zugegriffen, lädt er fertig, auch wenn der nächste Karren schon kommt
      if (b.res === u.id || !reserved(w, b)) b.res = e && i < G.length - 1 ? u.id : 0; // zwischen seinen Griffen bleibt die Halde ihm, sonst nimmt ein zweiter Karren den Rest und beide fahren halb leer
      // Two carts loading at different sites can compete for the last space on the same stack.
      let room = w.room(u.pl, g);
      for (const other of w.units) if (other.pl === u.pl && other.kind === 'oxcart' && other.u === 'civ' && other.carry === g) room -= other.cn;
      n = Math.min(n, room);
      if (n < 1 || !naechstesLager(w, u.pl, 'stock', b)) return i ? 0 : -1;
    }
    b.pile -= n;
    if (b.pile < MIN_HAUL) b.haulSince = null;
    else if (cart) b.haulSince = w.t; // A miner carrying a few pieces by hand leaves the cart's turn intact.
    u.cn = (i && u.carry === g ? u.cn : 0) + n; u.carry = g; if (e) o[5] = n; return e ? 0 : 1;
  },
  spann, ...OPVIEH,
  ale(w, u) { const b = w.bld(u.job); b.ale += u.cn; u.carry = null; u.cn = 0; return 1; },
  store(w, u, o) { const b = w.bld(u.job); b[o[1]] = (b[o[1]] || 0) + u.cn; u.carry = null; u.cn = 0; return 1; },
  // zu einer beweglichen Person gehen
  // wer im Haus ist, wird an der Tuer besucht
  near(w, u, o) { const t = w.unit(o[1]); if (!t || t.hp <= 0) return -1; const h = t.inside ? w.bld(t.inside) : null, [tx, tz] = h ? w.door(h) : [t.x, t.z], ziel = h ? w.idx(tx, tz) : nodeOf(w, t); if (hyp(tx - u.x, tz - u.z) < o[2] && !!t.up === !!u.up) { u.path = null; u.yaw = Math.atan2(t.x - u.x, t.z - u.z); return 1; } if (u.inb) return OP.go(w, u, ['go', tx, tz]); if (nodeOf(w, u) === ziel) { u.path = null; slide(w, u, tx, tz, WALK, u.up ? u.y : undefined); return 0; } /* gleiche Kachel, andere Ecke: die letzten Schritte ohne Weg */ if (!u.path || (w.t % 15 === 0 && w.idx(tx, tz) !== u.goal)) { const r = pathTo(w, u, ziel); if (r === false) return -1; if (r === undefined) return 0; } o[3] = (o[3] || 0) + 1; if (o[3] > 500) return -1; step(w, u, WALK * (o[4] || 1), o[4] > 1.2 ? 'run' : 'walk'); return 0; },
  bless(w, u, o) { for (const c of w.near(u.x, u.z, 3.4)) if (c.u === 'civ' && c.pl === u.pl) c.bl = Math.max(c.bl, w.t + (o[1] || 0)); /* der Segen nach der Andacht hält länger vor (LAEUTEN.haelt) */ w.fx('incense', u.x, u.y + 0.8, u.z); return 1; },
  mass(w, u, o) { const b = w.bld(u.job), p = w.pl[u.pl]; let n = o[1]; for (const c of w.units) if (n > 0 && c.u === 'civ' && c.pl === u.pl && (!c.bl || w.t - c.bl > BAL.WEEK)) { c.bl = w.t; n--; } p.virt.triuwe = Math.min(100, p.virt.triuwe + 2 + BLD[b.t].faith * 2.5); p.stats.masses = (p.stats.masses || 0) + 1; w.sfx(b.t === 'minster' ? 'bell_minster' : b.t === 'chapel' ? 'bell_small' : 'bell_church', b.cx, b.cz); w.emit('float', { pl: u.pl, x: b.cx, z: b.cz, y: b.y + 4, txt: 'Messe' }); return 1; },
  cure(w, u, o) { const t = w.unit(o[1]); if (t) { t.sick = 0; t.hp = t.mhp; merke(w, t, 'gesund'); w.fx('heal', t.x, t.y + 0.8, t.z); w.pl[u.pl].virt.milte = Math.min(100, w.pl[u.pl].virt.milte + 0.8); } return 1; },
  sweepw(w, u) {
    const vorher = w.waste.length;
    for (let i = vorher - 1; i >= 0; i--) {
      const h = w.waste[i];
      if (h.pl === u.pl && hyp(h.x - u.x, h.z - u.z) < BAL.KEHR) w.waste.splice(i, 1);
    }
    if (w.waste.length < vorher) { u.carry = 'waste'; u.cn = 1; u.bag = (u.bag || 0) + 1; }
    return 1;
  },
  shoot(w, u, o) { const t = w.unit(o[1]); if (!t || t.rm || t.hunt || t.hp <= 0) return -1; const d = hyp(t.x - u.x, t.z - u.z); w.emit('proj', { id: 'arrow', a: [u.x, u.y + 0.8, u.z], b: [t.x, t.y + 0.4, t.z], t: Math.max(2, d / 2.4) | 0, hit: 'unit' }); w.sfx('bow', u.x, u.z, 0.6); t.hunt = 1; t.stop = w.t + 40; return 1; },
  bag(w, u, o) {
    const t = w.unit(o[1]);
    if (!t || !t.hunt || t.rm || t.hp <= 0 || hyp(t.x - u.x, t.z - u.z) > 1) return -1;
    // Nach der Entnahme bleibt nur das Stück beim Jäger. Auch ein
    // Spielstand mitten im Griff braucht noch die Lage auf der Wiese.
    const { id, kind, sd, x, z, yaw } = t;
    u.jagdwild = { id, kind, sd, x, z, yaw };
    t.rm = 1;
    return 1;
  },
  fn(w, u, o) { return FN[o[1]](w, u, o) ?? 1; },
  loesch(w, u, o) { return loesch(w, u, o); }, // Eimerkette, siehe regung.js
  // Schritte aus dem Regiebuch, siehe gewerk.js
  drin(w, u, o) { return drin(w, u, o); }, st(w, u, o) { return st(w, u, o); },
  warte(w, u, o) { const r = warte(w, u, o); if (r !== -2) return r; const b = w.bld(u.job); if (b) uncut(b, u); u.q = []; u.path = null; u.carry = null; u.cn = 0; u.al = 1; return 0; }, // der Kollege kommt nicht: allein weiter
  weile,
  neben(w, u, o) { return neben(w, u, o, () => { const b = w.bld(u.job); return b && bereit(w, u, b); }); },
  anfang(w, u) { const b = w.bld(u.job); PLAN[BLD[b.t].job.k](w, u, b, BLD[b.t], w.pl[u.pl], 1); return 1; },
};
export const danger = (w, u, x, z, r) => w.some(x, z, r, q => q.mil && w.foe(q.pl, u.pl) && !q.crew && !q.under && !(UNITS[q.u]?.engine && !q.cw?.length)); // herrenloses Geraet schreckt niemanden
const FN = {
  dogs(w, u) { for (let i = w.rats.length - 1; i >= 0; i--) if (w.rats[i].pl === u.pl && hyp(w.rats[i].x - u.x, w.rats[i].z - u.z) < 3.5) w.rats.splice(i, 1); return 1; },
  dowse(w, u, o) { const t = w.bld(o[2]); if (!t) return -1; t.burn -= o[3]; w.fx('splash', t.cx, t.y + 1, t.cz); w.sfx('splash', t.cx, t.cz, 0.5); if (t.burn <= 0) { t.burn = 0; t.wetT = w.t; } return 1; },
  // Sie steht vor seiner Tür und er kommt eben erst: Sie lässt ihn hinein und geht ihm nach
  tuer(w, u, o) { const c = w.unit(o[2]); if (!c?.sick || c.inside || heimwaerts(w, c)?.id !== o[3] || (o[4] = (o[4] || 0) + 1) > 45) return 1; setAnim(w, u, 'idle'); u.yaw = Math.atan2(c.x - u.x, c.z - u.z); return 0; },
  kranke(w, u, o) {
    const b = w.bld(u.job), V = w.pl[u.pl].sick > 0 && b && krankenbesuch(w, u, b, 40); if (V) { u.q.splice(1, 0, ...V, ['fn', 'kranke']); return 1; }
    if ((o[2] = (o[2] || 0) + 1) < 45 && w.pl[u.pl].sick > 0 && w.units.some(c => c.sick && c.pl === u.pl && c.u === 'civ' && !c.inside && c !== u && hyp(c.x - b.cx, c.z - b.cz) < BLD[b.t].job.range)) { setAnim(w, u, 'idle'); return 0; } return 1; // da schleppt sich noch einer heim: Sie wartet mit dem Korb, statt umzukehren
  }, // von einem Bett zum nächsten, ohne erst heimzugehen
  kleid(w, u, o) { if (o[2] && u.kind === 'minstrel') u.festart = u.kind; u.kind = o[2] || (w.bld(u.job)?.t === 'stage' && u.festart) || (u.job ? JOB_KIND[w.bld(u.job)?.t] : 0) || u.base; if (!o[2]) delete u.festart; return 1; }, // Festgewand an und wieder aus
  arrest(w, u, o) { const t = w.unit(o[2]); if (!t || t.crim !== 1) return -1; t.crim = 2; t.q = []; t.path = null; t.carry = null; t.cn = t.loot = t.st2 = 0; t.by = u.id; w.sfx('grunt_m', t.x, t.z, 0.6); w.pl[u.pl].stats.caught = (w.pl[u.pl].stats.caught || 0) + 1; return 1; },
};

// ---- Planung je Arbeitsart ----
const idle = (w, u, b, t = 22) => { if (nebenher(w, u, b)) return; const G = HOF.test(BLD[b.t].job.k) && gewerkVon(w, b); if (G?.neben) { if (u.inb !== b.id) u.q.push(go(...w.door(b)), ...weg(w, u, b, G, 'tor', warteplatz(w, u, b, G))); else { setAnim(w, u, 'idle'); u.wait = w.t + t; } return; } /* in der Werkstatt wartet er, wo er steht, und geht nicht quer durchs Gerät */ const S = SPOTS[w.pl[b.pl]?.bauweise + ':' + b.t] || SPOTS[b.t], s = S?.idle?.[u.wi % (S.idle.length || 1)] || spotsOf(b)[u.wi % spotsOf(b).length], p = W(w, b, s); if (hyp(u.x - p[0], u.z - p[1]) > 0.3) u.q.push(...home(w, u, b, s)); else { setAnim(w, u, 'idle'); u.yaw = p[2]; } u.wait = u.q.length ? 0 : w.t + t; };
const home = (w, u, b, s) => u.inb === b.id ? [into(w, b, s)] : [go(...w.door(b)), into(w, b, s)];
const deliver = (w, u, b, g, neben) => { const s = lager(w, u.pl, GOODS[g].s, b); if (!s) return null; return [...toStore(w, s, u), neben ? ['put', 1] : ['put']]; };
const toStore = (w, s, u) => {
  if (BLD[s.t].walk === 'open') return [go(s.x + 0.6 + w.rng.next() * (s.w - 1.2), s.z + 0.6 + w.rng.next() * (s.d - 1.2))];
  if (s.t === 'armoury' && u?.kind !== 'oxcart') return [go(...w.door(s)), ['in', ...w.toWorld(s, 0.51, 1.84), null, null, s.id], ['in', ...w.toWorld(s, 0.51, 0.62), null, null, s.id]];
  return [go(...w.door(s))];
};
const fieldPt = (w, b) => { const f = SPOTS[b.t]?.field || [-b.w / 2 + 1, 0, b.w / 2 - 1, b.d / 2 - 1]; return [w.rng.range(f[0] + 0.3, f[2] - 0.3), w.rng.range(f[1] + 0.3, f[3] - 0.3)]; };
// ---- Regiebuch: Der Hof dazwischen läuft nach js/data/gewerke.js, Rohstoff holen und liefern bleiben, wie sie sind ----
// So lange dauerte derselbe Durchgang bisher: Wege zwischen den Plätzen P (örtlich, 'tor' = Betretpunkt, 'hier' = wo er steht), Arbeit und einzelne Takte. Daran richtet sich der Zeitausgleich
const bisher = (w, u, b, P, arbeit, einzeln) => { const O = P.map(p => (p === 'tor' ? w.door(b) : p === 'hier' ? [u.x, u.z] : w.toWorld(b, p[0], p[1]))); let T = arbeit + einzeln; for (let i = 1; i < O.length; i++) T += wegTakte(hyp(O[i][0] - O[i - 1][0], O[i][1] - O[i - 1][1])); return T; };
const ab = (u, b) => (u.inb === b.id ? 'hier' : 'tor');
// Letzter Teil eines Gangs: am Tor mit dem Fang oder Stamm in der Hand, im Hof verarbeiten, mit der Ware wieder hinaus. null: steht nicht im Buch
const imHof = (w, u, b, sp, T, hand, g, n) => { const G = gewerkVon(w, b); return G && durchgang(w, u, b, G, { vor: [go(...w.door(b))], Z: bisher(w, u, b, ['tor', sp, 'tor'], Math.max(1, Math.round(T)), 2), hand, ware: [g, n], hinaus: 1 })?.L; };
// Zwei Griffe am Lager als Schritt der Kette (p: 'lager')
const amLager = (w, u, b) => (g, n, holen) => { const s = GOODS[g] && lager(w, u.pl, GOODS[g].s, b); return s ? [...toStore(w, s, u), holen ? ['take', g, n] : ['put']] : null; };
// Zweiter Gang mit einer Nebenware: erst aufheben, dann tragen
const mit = (w, u, b, g, n, dl) => { const G = gewerkVon(w, b); return [...((G && nebenware(w, u, b, G, g, n)) || [go(...w.door(b)), ['load', g, n]]), ...dl]; };
// An welchen Tischen sitzt jemand? Nummern aus G.tische
// Der Wirt sieht hin, bevor er einschenkt: Sind die Gäste inzwischen fort (es fing an zu regnen), geht er an den anderen Tisch oder stellt die volle Kanne zurück. b.st.kanne: Dort steht sie noch voll, dann zapft er beim nächsten Mal nicht
const TISCHE = ['tischL', 'tischR'];
const siehtHin = L => L.flatMap((q, i) => (q[0] === 'do' && q[1] === 'pour' && L[i - 1]?.[0] !== 'load' ? [['sieh'], q] : [q])); // vor jedem Einschenken
function sieh(w, u) { // 1: Es sitzt jemand da, 0: Er hat jetzt etwas anderes vor
  const b = w.bld(u.job), o = u.q[1]; if (b?.t !== 'inn' || o?.[1] !== 'pour') return 1; const G = gewerkVon(w, b), r = Math.floor(o[4] / 100), i = o[4] % 100, K = G?.rollen?.[r]?.kette, p = K?.[i]?.p; if (!p) return 1;
  const C = gaeste(w, b, G); if (C.includes(TISCHE.indexOf(p))) return 1; const schon = K.slice(0, i).some(s => s.a === 'pour'), n = C.length && !schon ? C[0] : r, k = G.rollen[n].kette, j = k.findIndex((s, m) => (n === r ? m > i && s.a === 'setz' : s.a === 'pour'));
  u.path = null; u.q = siehtHin(kette(w, u, b, G, n === r ? k.slice(j, j + 1) : k.slice(j), { k0: n * 100 + j, von: p, hand: 'bierkanne' }).L.map(q => (n === r && q[0] === 'drop' ? ['st', 'kanne', 1, 1] : q))); return 0;
}
const ausschank = (b, L, k0) => { if (!b.st?.kanne) return L; const i = L.findIndex(o => o[0] === 'load'); return [...L.slice(0, i), ['load', 'bierkanne', 1], ['st', 'kanne', -1], ...L.slice(i + 1).filter((o, m, Q) => !(o[0] === 'do' && o[4] === k0 + 1) && !(o[0] === 'load' && o[1] === 'bierkanne' && Q[m - 1]?.[4] === k0 + 1))]; };
const gaeste = (w, b, G) => G.tische.map((t, i) => [w.toWorld(b, ...t), i]).filter(([[x, z]]) => w.near(x, z, 1.05).some(c => c.u === 'civ' && !b.ws.includes(c.id) && c.hp > 0 && !c.inside && /^(sit|drink|talk|lachen|eat)/.test(c.anim))).map(q => q[1]);
// Der Haufen, zu dem sich der Weg am meisten lohnt, und wie viele dort beisammen liegen. null: keiner, zu dem er kommt
function unrat(w, u, b) {
  const hin = u.inb ? walks(w, u, b) : (k => (x, z) => w.nav.reach(k, w.idx(x, z), u.pl))(nodeOf(w, u)), H = w.waste.filter(h => h.pl === u.pl && (h.x - u.x) ** 2 + (h.z - u.z) ** 2 < BLD[b.t].job.range ** 2), rund = h => H.reduce((n, q) => n + (hyp(q.x - h.x, q.z - h.z) < BAL.KEHR), 0);
  let best = null, bw = 0; for (const h of H) { const g = rund(h) / (hyp(h.x - u.x, h.z - u.z) + 6); if (g > bw && !taken(w, u, h.id, h.r) && hin(h.x, h.z)) { bw = g; best = h; } } return best && [best, rund(best)];
}
// Die nächste Ratte, zu der sie kommt
function ratte(w, u, b) { const hin = walks(w, u, b); let best = null, bd = 1e9; for (const r of w.rats) if (r.pl === u.pl) { const e = (r.x - u.x) ** 2 + (r.z - u.z) ** 2; if (e < bd && hin(r.x, r.z)) { bd = e; best = r; } } return best; }
const vomHof = (w, u, b) => (u.inb === b.id && hofweg(w, u, b, 'tor')) || []; // ums Gerät herum hinaus
// Könnte er wieder arbeiten? Fragt die Nebenarbeit alle 20 Takte. undefined: das weiß erst PLAN, sie läuft zu Ende
function bereit(w, u, b) {
  const d = BLD[b.t], j = d.job, p = w.pl[u.pl], g = j.k === 'craft' ? null : Object.keys(j.out || {})[0];
  if (j.k === 'craft') { const r = j.rec[b.prod || 0] || j.rec[0]; return w.room(u.pl, Object.keys(r.out)[0]) >= 1 && Object.entries(r.in).every(([g, n]) => p.goods[g] >= n); }
  if ((j.k === 'fish' || j.k === 'hunt' || j.k === 'farm') && !w.stores(u.pl, GOODS[g].s).length) return false; if (j.k === 'fish' || j.k === 'hunt') return b.why !== 'nogame' && b.why !== 'nowater'; // sonst sieht er nach, wenn er mit dem Warten fertig ist
  if (j.k === 'clean') return !!unrat(w, u, b); if (j.k === 'ratter') return !!ratte(w, u, b);
  if (j.k === 'inn') return b.ale > 0.05 && gaeste(w, b, gewerkVon(w, b)).length > 0 || b.ale <= j.keep - 3 && p.goods.ale >= 3;
  if (j.k === 'quarry') return b.pile < j.pile; if (j.k === 'herd') return w.room(u.pl, g) >= 1; if (j.k === 'stable') return (b.horses || 0) < j.cap; if (j.k === 'farm') { const G = gewerkVon(w, b); return b.ph !== 2 || b.left > 0 && (!G?.fest || !!ernteplan(w, u, b, G, () => 0, null)); }
}
// Ohne Karren von Hand: seine Kraxe von ihrem Platz holen, an der Halde beladen, zum Lager und mit der leeren zurück. Zwischen zwei Gängen bleibt sie auf dem Rücken, am Ende kommt sie dorthin, wo sie stand
const holplatz = (w, u, b, G) => G.hol[freierPlatz(w, b, u, G.hol.map(p => G.platz[p]), 0)]; // an der Halde hat jeder seinen Platz, dem anderen stellt er sich nicht auf die Füße
// Schon beim Ankommen zum freien Fach drehen. Die Darstellung verwendet
// nach dem Buchen exakt denselben Platz und dieselbe Blickrichtung.
function einraeumen(w, b, d, was, n) {
  const s = [...spotsOf(b)[0]];
  s[2] = ABLAGE[b.t][fach(b, d, n) - 1][0];
  const platz = into(w, b, s);
  return [go(...w.door(b)), platz, ...griffZu('setz', GRIFF, ['store', was], platz[3])];
}
export const griffZu = (a, t, mid, blick) => { const v = Math.ceil(t / 2); return [['do', a, v, blick, null, t], mid, ['do', a, t - v - 1, blick, null, t]]; }; // null: steht nicht in der Kette, t: so lange dauert der ganze Griff
const wohin = (w, b, G, p) => W(w, b, [...G.platz[p].slice(0, 3), null, 0])[2], betreten = (w, u, b) => (u.inb === b.id ? [] : [go(...w.door(b))]);
const zurTrage = (w, u, b, G, von) => { const [p, ueber] = G.trage[u.wi]; return [...(ueber && von !== p ? weg(w, u, b, G, von, ueber) : []), ...weg(w, u, b, G, ueber && von !== p ? ueber : von, p)]; };
const belaedt = q => !!q && q.hp > 0 && q.q.some(o => o[0] === 'pile' || o[0] === 'stell' || (o[0] === 'load' && o[4] !== undefined && GOODS[o[1]])) && !q.q.some(o => o[0] === 'reihe');
function traegt(w, u, b, G, n, dl) {
  const L = betreten(w, u, b), h = holplatz(w, u, b, G), t = G.trage?.[u.wi]; let von = u.inb === b.id ? woBin(w, u, b, G) : 'tor';
  if (t && u.carry !== G.holMit) { L.push(...zurTrage(w, u, b, G, von), ...griffZu('heb', SCHWER, ['load', G.holMit, 1], wohin(w, b, G, t[0]))); von = t[0]; if (t[1]) { L.push(...weg(w, u, b, G, von, t[1])); von = t[1]; } }
  if (G.anstehen) { const [x, z, a] = W(w, b, [...G.platz[G.anstehen], null, 0]); L.push(['reihe', 160, x, z, a]); }
  L.push(...weg(w, u, b, G, von, h)); if (!G.lade || !HALDE[b.t]?.mitte) return [...L, ...griffZu('heb', SCHWER, ['pile', b.id, n], wohin(w, b, G, h)), ...dl, ...(G.holMit ? [['load', G.holMit, 1]] : [])];
  // Er stellt die Kraxe neben die Halde, hebt die Steine auf, dreht sich um, legt sie darauf und nimmt sie auf den Rücken. Am Lager tritt er rückwärts an die Kante und kippt
  const [x, z] = w.toWorld(b, G.platz[h][0], G.platz[h][1]), [hx, hz] = w.toWorld(b, ...HALDE[b.t].mitte), a = G.lade[G.hol.indexOf(h)] + b.rot * HP2, g = Object.keys(BLD[b.t].job.out)[0];
  return [...L, ...griffZu('setz', SCHWER, ['drop'], a), ...griffZu('heb', GRIFF, ['pile', b.id, n], Math.atan2(hx - x, hz - z)), ...griffZu('setz', GRIFF, ['stell'], a + Math.PI), ...griffZu('heb', SCHWER, ['load', g, 0, x, z], a), ...dl.slice(0, -1), ['kehrt'], ...griffZu('setz', SCHWER, ['kipp', G.holMit], null)];
}
// Ohne Karren immer an dieselbe Stelle des Lagers, auf der Seite des Betriebs: So wächst dort ein Stapel nach dem anderen
const zurKante = (w, u, s, b, g) => { const seit = u.wi % 2 ? -0.5 : 0.5, dx = b.cx - s.cx, dz = b.cz - s.cz, q = v => (v < 0 ? -1 : 1), k = seite(w, u.pl, g), quer = Math.abs(dx) > Math.abs(dz), S = quer ? [[q(dx), 0], [-q(dx), 0], [0, q(dz)], [0, -q(dz)]] : [[0, q(dz)], [0, -q(dz)], [q(dx), 0], [-q(dx), 0]], [x, z] = S[k]; return [go(s.cx + x * (s.w / 2 - 0.5) + (z ? seit : 0), s.cz + z * (s.d / 2 - 0.5) + (x ? seit : 0)), ['put']]; };
const stelltAb = (w, u, b, G) => { const von = u.inb === b.id ? woBin(w, u, b, G) : 'tor', t = G.trage?.[u.wi], p = t ? t[0] : holplatz(w, u, b, G); return [...betreten(w, u, b), ...(t ? zurTrage(w, u, b, G, von) : weg(w, u, b, G, von, p)), ...griffZu('setz', SCHWER, ['drop'], wohin(w, b, G, p))]; };
// Wo steht er beim Fällen? So, dass der Baum von ihm weg und quer zum Heimweg fällt. Liegt dort ein Haus im Weg, geht er so weit um den Stamm herum, bis frei ist, am liebsten so, dass auch die Krone in keinen Hof schlägt
function faellplatz(w, u, t, dx, dz) {
  const a0 = Math.atan2(t.x - dx, t.z - dz), frei = (x, z) => w.inside(x, z, 2) && !w.occ[w.idx(x, z)] && !w.wk[w.idx(x, z)]; let erst = null;
  const L = [1.4, -1.4, 0.7, -0.7, 0, 2.1, -2.1, Math.PI]; if (t.id % 2) [L[0], L[1], L[2], L[3]] = [L[1], L[0], L[3], L[2]]; for (const breit of [1.8, 0]) for (const v of L) { const yaw = a0 + v, s = Math.sin(yaw), c = Math.cos(yaw), x = t.x - s * 0.62, z = t.z - c * 0.62; erst ||= { x, z, yaw }; const j = w.idx(x, z); if (w.nav.solid[j] && j !== w.idx(t.x, t.z)) continue; if ([1.5, 3, 4.5, 6, 7.5].every(d => frei(t.x + s * d, t.z + c * d)) && (!breit || [3, 5, 7.5, 9.5].every(d => frei(t.x + s * d + c * breit, t.z + c * d - s * breit) && frei(t.x + s * d - c * breit, t.z + c * d + s * breit)))) return { x, z, yaw }; } return erst;
}
// Fällen, zur Seite treten, warten, bis er liegt, am Stamm die Äste abschlagen, ein Stück abhauen und schultern
function amStamm(w, b, G, t, x, z, yaw, k) {
  const s = Math.sin(yaw), c = Math.cos(yaw), [dx, dz] = w.door(b), q = (dx - t.x) * c - (dz - t.z) * s < 0 ? -1 : 1, at = (l, r) => [t.x + s * l + c * r * q, t.z + c * l - s * r * q], [ax, az] = at(-0.25, HOLZ.neben - 0.04), [cx, cz] = at(HOLZ.am, HOLZ.neben), seite = Math.atan2(-c * q, s * q);
  const steht = HOLZ.faellt + 1 - wegTakte(hyp(ax - x, az - z)) - wegTakte(hyp(cx - ax, cz - az)); // so lange schaut er zu, dann liegt der Stamm, wenn er dort ankommt
  return [['achtung', t.id, yaw], ...aussen(G, 0, yaw, G.draussen[0].t * 1.52 / k), ['fell', t.id, yaw], ['in', ax, az, yaw], ...aussen(G, 4, yaw, Math.max(4, steht)), ['in', cx, cz, seite], ...aussen(G, 1, seite), ...aussen(G, 2, seite), ...aussen(G, 3, seite)];
}
// Leeres Gefäß an seinen Platz stellen, wenn es gerade niemand braucht
const raeumt = (w, u, b, G) => { const [g, p] = G.gefaess || [], von = u.inb === b.id ? woBin(w, u, b, G) : 'tor'; if (!g || u.carry !== g) return false; u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, von, p), ...griffZu('setz', GRIFF, ['drop'], wohin(w, b, G, p))); return true; };
// Weizen säen: von jedem Platz aus einen Streifen, soweit frei. Allein sät er selbst, zu zweit zieht der andere Erde darüber. Rückgabe: etwas geplant
function saet(w, u, b, G, enter) {
  if (himmel(w).schnee) return false; const leer = ungesaet(b), R = G.phasen[0], geht = (r, id) => { const v = id !== u.id && w.unit(id); return v ? v.q.filter(o => o[0] === 'do' && Math.floor(o[4] / 100) === r && o[6] === undefined).map(o => o[4] % 100) : []; }, saeen = b.ws.flatMap(id => geht(0, id)), eggen = b.ws.flatMap(id => geht(1, id));
  const frei = leer.filter(c => !saeen.includes(c)), r = saeen.length ? 1 : 0, L = r ? (eggen.length ? [] : [...new Set(saeen)]) : frei; if (!L.length || r && b.ph) return false; const K = R[r].kette.map((s, i) => [s, i]).filter(([, i]) => L.includes(i));
  if (b.ph === 2 && u.inb === b.id) { const H = hinaus(b, u, G); if (H.length) { u.q.push(...H.map(([x, z]) => ['in', ...w.toWorld(b, x, z), null, b.y, b.id])); return true; } } // erst an den Rand, nebenan steht vielleicht noch Korn
  const D = durchgang(w, u, b, G, { ph: 0, stueck: r, folge: K, hand: null, Z: null }); u.q.push(...D.L);
  // Auch der Knecht verlässt die eigene Reihe, bevor das Korn hochsteht.
  // Sein Weg läuft parallel zur Saat, eine Reihe näher an der Feldmitte.
  if (b.ph === 2 || r) {
    const [x, z] = G.ein['saat' + L.at(-1)].at(-1);
    u.q.push(['in', ...w.toWorld(b, x, r ? G.platz['egge' + L.at(-1)][1] : z), null, b.y, b.id]);
  }
  return true;
}
// Winter auf dem Hof: Auf dem Acker wächst nichts, gedroschen wird, was seit dem Herbst in der Scheune liegt. Es bringt so viel ein wie das Feld in dieser Zeit (drusch im Regiebuch)
function drischt(w, u, b, G, j, g, enter) {
  const n = Object.keys(G.mit).filter(k => k.startsWith('drusch')), i = b.ws.length > 1 ? u.wi % n.length : (u.dg || 0) % n.length, E = kette(w, u, b, G, G.mit[n[i]], { k0: ART.mit + Object.keys(G.mit).indexOf(n[i]) * 100, von: enter.length ? 'tor' : woBin(w, u, b, G), ware: [g, j.trip], hinaus: 1, Z: G.drusch[b.ws.length > 1 ? 1 : 0] }); u.dg = (u.dg || 0) + 1; u.nb = u.wa = u.al = 0;
  u.q.push(...enter, ...E.L, ...(deliver(w, u, b, g) || []));
}
// Was gerade auf dem Weizenfeld zu tun ist, außer zu pflegen und zu ernten. Rückgabe: etwas geplant
function feld(w, u, b, G, enter) {
  const j = BLD[b.t].job, K = b.korn; b.reif ||= reife(w, b); if (!b.ph && !ungesaet(b).length) { b.ph = 1; b.saat = w.t; if (b.ws.length < 2 && halbeReif(b, 0)) { b.ph = 2; b.grow = 1; b.left = Object.values(j.out)[0]; } } // allein ist die erste Hälfte dann oft schon wieder reif
  const dran = b.ph === 2 && [0, 1].find(h => (K?.v[h] || 0) < 2), reif = b.ph === 2 && dran !== undefined && halbeReif(b, dran);
  if ((!b.ph || b.ph === 2 && (b.ws.length < 2 || !reif)) && saet(w, u, b, G, enter)) return true; // wer allein ist, sät die geräumte Hälfte, bevor er die andere mäht
  if (!reif && (ruht(w, b) || !b.ph && winterruhe(w))) { drischt(w, u, b, G, j, j.crop, enter); return true; }
  if (b.ph) return false; const D = durchgang(w, u, b, G, { ph: 1, hand: null, Z: null }); u.q.push(...D.L); return true; // der andere sät noch
}
// Acker in Stücken (stueck im Regiebuch): Jeder Gang erntet ein Stück, umlauf Beete wechseln sich ab. b.cyc zählt die Ernten. Während er das abgeerntete Beet bestellt (Phase 0), wächst das nächste schon
function stueckfeld(w, u, b, G, d, enter) {
  const j = d.job, g = Object.keys(j.out)[0], voll = j.out[g], je = voll / j.trip, U = G.umlauf || 1;
  // Nach Alarm oder Personalwechsel kann ein reservierter Gang fehlen.
  // Nur eine tatsächlich geschulterte Garbe ist vom Acker verschwunden.
  if (G.fest && b.ph === 2 && b.korn) {
    const offen = b.korn.v.filter(v => v < 2).length;
    const reserviert = b.ws.filter(id => {
      const q = w.unit(id);
      return q && vomFeld(q) && q.q.some(o => o[0] === 'load' && o[1] === g);
    }).length;
    b.left = Math.max(0, offen - reserviert) * j.trip;
  }
  if (b.ph === 2 && b.left <= 0) { if ([...b.ws].some(id => { const q = w.unit(id); return q && (q.carry === g || q !== u && vomFeld(q) && q.q.some(o => o[0] === 'load' && o[1] === g)); }) && !(G.fest && saet(w, u, b, G, enter))) return idle(w, u, b, 10); if (u.q.length) return; b.ph = G.phasen[0] ? 0 : 1; b.grow = 0; b.cyc = (b.cyc || 0) + 1; delete b.st; delete b.korn; }
  if (!b.ph && !G.phasen[0]) b.ph = 1;
  if (G.fest && feld(w, u, b, G, enter)) return; if (b.ph < 2 && himmel(w).schnee) { if (raeumt(w, u, b, G)) return; if (scheune(w, u, b, enter, w.rng.range(50, 90))) { if (!b.ph && u.wi === 0) u.q.push(['fn', 'bestellt']); return; } } // unter Schnee wird nicht gesät
  if (b.ph === 1 && raeumt(w, u, b, G)) return; // zum Pflegen hat er die Hände frei
  const ernte = b.ph === 2, c = ernte && G.stueck ? (b.cyc || 0) % U * je + Math.min(je - 1, Math.floor((voll - b.left) / j.trip)) : 0, stueck = b.ph === 1 || !G.stueck ? undefined : !ernte ? (b.cyc || 0) % U : G.umlauf ? c : stueckFrei(w, b, c), n = ernte ? Math.min(j.trip, b.left) : 0;
  let folge;
  if (ernte && G.stueck && !G.umlauf) {
    if (!pflueckbar(w, b, stueck)) return idle(w, u, b, 10);
    const leer = pflueckt(w, b, stueck);
    if (leer.length) {
      // Nach einem Personalwechsel füllt sich der Handkorb am ersten noch tragenden Baum oder Stock.
      folge = []; let wird;
      for (const [i, s] of G.phasen[2][stueck].kette.entries()) {
        if (leer.includes(i)) { wird ||= s.wird; continue; }
        folge.push([wird ? { ...s, wird } : s, i]); wird = null;
      }
    }
  }
  const plan = ernte && G.fest ? ernteplan(w, u, b, G, () => rolle(w, u, b, G, G.phasen[2], 2), u.inb === b.id ? woBin(w, u, b, G) : 'tor') : null; if (ernte && G.fest && !plan) { if (saet(w, u, b, G, enter)) return; const H = u.inb === b.id ? hinaus(b, u, G) : []; if (H.length) { u.q.push(...H.map(([x, z]) => ['in', ...w.toWorld(b, x, z), null, b.y, b.id])); return; } return idle(w, u, b, 10); } if (ernte) b.left -= n; // der andere ist noch nicht so weit
  const D = durchgang(w, u, b, G, { ph: b.ph, stueck, plan, folge, hand: u.carry, ware: [g, n], hinaus: ernte ? 1 : 0, Z: null }); u.q.push(...D.L); if (!b.ph && u.wi === 0 && !G.fest) u.q.push(['fn', 'bestellt']);
  if (ernte) { const L = deliver(w, u, b, g) || []; if (G.gefaess && L.length) L[L.length - 1] = ['kipp', G.gefaess[0], 0]; u.q.push(...L); }
}
// Der Fischer geht so weit vor, bis seine Schnur ins Wasser reicht, aber nicht hinein
function ansWasser(w, b) {
  const s = Math.sin(b.fy), c = Math.cos(b.fy), H = d => w.hAt(b.fx + s * d, b.fz + c * d) - BAL.WATER_Y; let d = 0; while (d < 2.2 && H(d + 1.1) > -0.06 && H(d + 0.1) > 0.05 && w.inside(b.fx + s * (d + 0.6), b.fz + c * (d + 0.6), 1) && uferFrei(w, w.idx(b.fx + s * (d + 0.1), b.fz + c * (d + 0.1)))) d += 0.1; b.fx += s * d; b.fz += c * d;
}
const PLAN = {
  craft(w, u, b, d, p) {
    const r = d.job.rec[b.prod || 0] || d.job.rec[0], m = r.batch || 1, sp = spotsOf(b), k = speedOf(w, p, b); const ins = Object.entries(r.in), outs = Object.entries(r.out);
    const g0 = outs[0][0]; if (!w.stores(u.pl, GOODS[g0].s).length) { b.why = 'nostore:' + GOODS[g0].s; return idle(w, u, b); } if (w.room(u.pl, g0) < 1) { b.why = 'full:' + GOODS[g0].s; return idle(w, u, b); }
    if (d.job.rec.length > 1) neuesRezept(b); const G = gewerkVon(w, b), einer = ins.length - 1; let k0 = 0; // die letzte Ware bringt er in die Kette mit, sie setzt sie ab
    for (const [g, n] of ins) { if (p.goods[g] < n * m && p.goods[g] < n) { b.why = 'need:' + g; return idle(w, u, b); } const s = lager(w, u.pl, GOODS[g].s, b); if (!s) { b.why = 'nostore:' + GOODS[g].s; return idle(w, u, b); } u.q.push(...toStore(w, s), ['take', g, Math.min(n * m, Math.max(n, Math.floor(p.goods[g] / n) * n))], go(...w.door(b))); if (!G || k0++ < einer) u.q.push(into(w, b, sp[u.wi % sp.length]), ['drop']); }
    b.why = ''; const real = ins.length ? null : m, n = b.ws.length, list = sp.length > n ? sp.filter((_, i) => i % n === u.wi % n) : sp, mm = ins.length ? Math.min(m, Math.max(1, Math.floor(p.goods[ins[0][0]] / ins[0][1]))) : real, T = r.t * mm / k;
    if (G) {
      const g = g0 === 'bread' && p.guilds.bakers ? outs[0][1] + 2 : outs[0][1], P = ['tor', sp[u.wi % sp.length], ...list, 'tor']; if (!ins.length) { P.shift(); P.unshift(ab(u, b)); } const Z = bisher(w, u, b, P, list.length * Math.max(1, Math.round(T / list.length)), ins.length ? 2 : 1);
      const D = durchgang(w, u, b, G, { vor: ins.length ? [...(u.inb === b.id && hofweg(w, u, b, 'tor') || []), ...u.q.splice(0)] : null, Z, hand: ins.length ? ins[einer][0] : null, ware: [g0, g * mm], hinaus: 1, lager: amLager(w, u, b) });
      if (D) { const L = deliver(w, u, b, g0) || [['put']], z = G.zugleich, L2 = z && w.room(u.pl, z) >= 1 && deliver(w, u, b, z, 1); if (L2) { L[L.length - 1] = ['kipp', z, 0]; L.push(...L2); } u.q.push(...D.L, ...L); if (z) return; for (const [g, n] of outs.slice(1)) { const dl = w.room(u.pl, g) >= 1 && deliver(w, u, b, g, 1); if (dl) u.q.push(...mit(w, u, b, g, n * mm, dl)); } return; }
    }
    if (!ins.length) u.q.push(...home(w, u, b, list[0])); for (const s of list) u.q.push(into(w, b, s), act(W(w, b, s)[3], T / list.length));
    for (const [g, n] of outs) { const dl = (g === g0 || w.room(u.pl, g) >= 1) && deliver(w, u, b, g, g !== g0); if (!dl) continue; let q = n * mm; if (g === 'bread' && p.guilds.bakers) q += 2 * mm; u.q.push(['load', g, q], ...dl); }
  },
  wood(w, u, b, d, p) {
    if (w.room(u.pl, 'wood') < 1) { b.why = w.stores(u.pl, 'stock').length ? 'full:stock' : 'nostore:stock'; return idle(w, u, b); }
    const hin = walks(w, u, b), R = d.job.range, N = w.N, treeAt = w.treeAt, trees = w.trees;
    const x0 = Math.max(0, Math.floor(b.cx - R)), x1 = Math.min(N - 1, Math.ceil(b.cx + R)), z0 = Math.max(0, Math.floor(b.cz - R)), z1 = Math.min(N - 1, Math.ceil(b.cz + R));
    let best = null, bd = R * R, bestId = 1e9;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const ti = treeAt[z * N + x]; if (ti < 0) continue; const t = trees[ti];
      if (!t || t.st !== 0 || t.g <= 0.88 || (t.r && w.unit(t.r))) continue;
      const q = (t.x - b.cx) ** 2 + (t.z - b.cz) ** 2;
      if ((q < bd || (q === bd && ti < bestId)) && hin(t.x, t.z)) { bd = q; best = t; bestId = ti; }
    }
    if (!best) { b.why = 'notree'; return idle(w, u, b, 60); }
    b.why = ''; best.r = u.id; u.tree = best.id; const [dx, dz] = w.door(b), k = speedOf(w, p, b), sp = spotsOf(b)[0], G = gewerkVon(w, b), { x, z, yaw } = faellplatz(w, u, best, dx, dz);
    const wald = G?.draussen ? amStamm(w, b, G, best, x, z, yaw, k) : [['do', 'chop', Math.round(60 / k), yaw], ['fell', best.id, yaw], ['do', 'idle', 10], ['do', 'saw', Math.round(45 / k)], ['load', 'log', 1]];
    u.q.push(...(u.inb === b.id && hofweg(w, u, b, 'tor') || []), go(x, z), ['in', x, z, yaw], ...wald, ...(imHof(w, u, b, sp, 55 / k, 'log', 'wood', d.job.out.wood) || [go(dx, dz), into(w, b, sp), ['drop'], act(W(w, b, sp)[3], 55 / k), ['load', 'wood', d.job.out.wood]]), ...(deliver(w, u, b, 'wood') || []));
  },
  plant(w, u, b, d) {
    const R = d.job.range; let n = 0; const treeAt = w.treeAt, N = w.N, x0 = Math.max(0, Math.floor(b.cx - R)), x1 = Math.min(N - 1, Math.ceil(b.cx + R)), z0 = Math.max(0, Math.floor(b.cz - R)), z1 = Math.min(N - 1, Math.ceil(b.cz + R));
    for (let z = z0; z <= z1 && n <= 70; z++) for (let x = x0; x <= x1 && n <= 70; x++) { const ti = treeAt[z * N + x]; if (ti < 0) continue; const t = w.trees[ti]; if (t && t.st === 0 && Math.abs(t.x - b.cx) < R && Math.abs(t.z - b.cz) < R) n++; }
    if (n > 70) { b.why = 'forestfull'; return idle(w, u, b, 60); }
    for (let i = 0; i < 14; i++) { const x = Math.floor(b.cx + w.rng.range(-R, R)) + 0.5, z = Math.floor(b.cz + w.rng.range(-R, R)) + 0.5; if (!w.inside(x, z, 3)) continue; const j = w.idx(x, z), T = w.map.ter[j]; if (w.nav.solid[j] || w.occ[j] || w.treeAt[j] >= 0 || w.map.dep[j] || T === TER.SAND || T === TER.SHALLOW || T === TER.ROCK || w.trail[j] > 60) continue; let nb = 0; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.treeAt[j + a + c * w.N] >= 0 || w.occ[j + a + c * w.N]) nb++; if (nb) continue; b.why = ''; const G = gewerkVon(w, b), D = G && durchgang(w, u, b, G, { Z: bisher(w, u, b, [ab(u, b), spotsOf(b)[0], 'tor'], 25, 1), ware: ['sapling', 1], hinaus: 1 }); const baum = ['sap', x, z, T === TER.FOREST ? 0 : w.rng.int(6)]; if (D) { const [dx, dz] = w.door(b), l = hyp(dx - x, dz - z) || 1, X = x + (dx - x) / l * 0.30, Z = z + (dz - z) / l * 0.30, a = Math.atan2(x - X, z - Z), neben = a - 1.25; u.q.push(...D.L, go(X, Z), ['in', X, Z, neben], ...griffZu('setz', GRIFF, ['drop'], neben), ['do', 'dig', 28, a], ...griffZu('heb', GRIFF, ['load', 'sapling', 1, X, Z], neben), ...griffZu('setz', GRIFF, baum, a)); return; } /* er stellt den Setzling neben sich, gräbt das Loch und setzt ihn hinein */ u.q.push(...home(w, u, b, spotsOf(b)[0]), ['do', 'dig', 25], ['load', 'sapling', 1], go(x, z), ['do', 'dig', 45], baum); return; }
    idle(w, u, b, 40);
  },
  quarry(w, u, b, d, p, neu) {
    const j = d.job, g = Object.keys(j.out)[0], sp = spotsOf(b), G = gewerkVon(w, b); let ox = false; for (const q of w.blds) if (q.t === 'oxpost' && q.pl === u.pl && q.on && q.ws.length && q.why !== 'noway') { ox = true; break; }
    // Was die anderen schon in Arbeit haben, liegt bald auf der Halde. Passt der nächste Durchgang nicht mehr darauf, wird getragen oder gewartet, sonst gingen beim Absetzen Steine verloren
    const hol = G?.last || j.carry, legt = L => L.reduce((n, o) => n + (o[0] === 'pileup' ? o[1] || 1 : 0), 0), je = G?.rollen ? Math.max(...G.rollen.map(r => r.kette.reduce((n, s) => n + (s.ab?.[0] === 'pileup' ? s.ab[1] || 1 : 0), 0))) : 1;
    const voll = b.pile + (G?.rollen ? b.ws.reduce((n, id) => n + legt(w.unit(id)?.q || []), 0) + je : 1) > j.pile;
    if (b.pile >= hol && (!G?.trage || u.wi < G.trage.length) && ((u.wi === 0 && (!ox || b.pile > j.pile * 0.8)) || (!ox && (voll || u.wi === 1 && G?.hol && b.pile >= j.pile * (G.zweiter ?? 0.25))))) { const s = G?.lade && lager(w, u.pl, 'stock', b), dl = w.room(u.pl, g) >= 1 && (s ? zurKante(w, u, s, b, g) : deliver(w, u, b, g)); if (dl) { b.why = ''; if (G?.hol && s) losgehen(w, u, b, s, schritte(w, u), hol, g); u.q.push(...(G?.hol ? traegt(w, u, b, G, hol, dl) : [into(w, b, [...(SPOTS[b.t]?.pile || [0, b.d / 2 - 0.8]), 0]), ['pile', b.id, j.carry], ...dl])); return; } }
    if (u.carry && u.carry === G?.holMit) { u.q.push(...stelltAb(w, u, b, G)); return; } // genug getragen, erst die Kraxe abstellen
    ankommen(w, u, b);
    if (voll) { b.why = w.stores(u.pl, 'stock').length ? (ox ? 'pilefull' : 'full:stock') : 'nostore:stock'; return idle(w, u, b); } b.why = '';
    if (G?.rollen) { u.q.push(...durchgang(w, u, b, G, { neu, ware: [g, 1], lager: amLager(w, u, b), je: n => nachholen(b, n * (Math.round(j.t / speedOf(w, p, b)) + 3) * (G.zeit || 1)) / (G.zeit || 1) }).L); return; } // je Durchgang mehrere Stück. Die Zeit dafür: Arbeit je Stück, dazu die drei Takte, die Weg und Buchung bisher im Mittel kosteten. Wer selbst zum Lager trägt, setzt dabei die Kraxe auf und ab. Was das länger dauert als vorgesehen, holt er bei der Arbeit auf
    const n = u.wi + (w.rng.int(2) ? 3 : 0), s = sp[freierPlatz(w, b, u, sp, n % sp.length)]; u.q.push(...home(w, u, b, s), act(W(w, b, s)[3], j.t / speedOf(w, p, b)), ['pileup']);
  },
  ox(w, u, b, d, p) {
    const reachable = fahrbar(w, w.door(b), u.pl);
    let best = null, store = null, oldest = 0, score = 0, platz = 0, why = 'nopile', warten = 0; const zunft = p.guilds.carters ? 2 : 1, voll = d.job.carry * zunft;
    for (const q of w.blds) {
      if (q.pl !== u.pl || !q.pile || q.pile < MIN_HAUL || BLD[q.t].job?.k !== 'quarry' || reserved(w, q) && !(uebrig(w, q, u) >= voll && (u.kind !== 'oxcart' || gleichFrei(w, q, u) || !(warten = 1)))) continue;
      // Older saves have no timestamp. Keep the usual preference until a load has waited a week.
      q.haulSince ??= w.t;
      const age = w.t - q.haulSince, overdue = age >= BAL.WEEK ? age : 0;
      const value = Math.min(q.pile, 8) / (14 + hyp(q.cx - b.cx, q.cz - b.cz)) * (q.t === 'ironmine' ? 2.2 : 1);
      const hof = overdue > BAL.WEEK * 4 || hofFrei(w, u, q) ? 1 : 0; // zwei Brüche an einem Hof: Wo schon einer lädt, müsste er warten. Zu lange bleibt aber keine Halde liegen
      if (hof < platz || hof === platz && (overdue < oldest || overdue === oldest && value <= score)) continue;
      const door = w.door(q);
      if (!reachable(...door) || (!u.inb && !w.nav.reach(nodeOf(w, u), w.idx(...door), u.pl))) { why = 'noway'; continue; }
      const g = Object.keys(BLD[q.t].job.out)[0];
      if (w.room(u.pl, g) < 1) { why = w.stores(u.pl, 'stock').length ? 'full:stock' : 'nostore:stock'; continue; }
      const s = naechstesLager(w, u.pl, 'stock', q);
      if (!s || !reachable(...w.door(s))) { why = 'noway'; continue; }
      best = q; store = s; oldest = overdue; score = value; platz = hof;
    }
    if (u.kind === 'oxcart' && !b.ws.includes(u.id)) u.kind = 'carter';
    if (b.wagen?.o && u.kind !== 'oxcart') { b.why = ''; if (bedroht(w, u.pl, b.wagen.x, b.wagen.z)) return idle(w, u, b, 30); u.q.push(...aufsitzen(w, b)); return; } // nach einem Alarm steht der Karren noch draußen
    if (u.carry && u.kind === 'oxcart') { const s = naechstesLager(w, u.pl, 'stock', b); if (s) { u.q.push(...(zumLager(w, u, s, [u.x, u.z], u.carry) || [...toStore(w, s), abladen()])); return; } } // gestern wurde nicht alles abgeladen
    if (!best) { b.why = why; if (u.kind !== 'oxcart') return idle(w, u, b, 30); if (!u.wa) u.wa = w.t; if (w.t - u.wa > (warten ? 300 : 100) || stoert(w, u, hyp(u.x - b.cx, u.z - b.cz) < 4)) { u.wa = 0; const L = ausspannen(w, u, b); u.q.push(...L); } else { setAnim(w, u, 'idle'); u.wait = w.t + (warten ? 8 : 20); } return; } // nichts zu holen: ein Weilchen warten, dann ausspannen
    b.why = ''; u.wa = 0; if (u.kind !== 'oxcart') { u.q.push(...anspannen(w, u, b)); return; } best.res = u.id;
    losfahren(w, u, best, store, schritte(w, u), voll, RICHTMASS.karren.menge * zunft);
    u.q.push(...zurHalde(w, u, best, voll, ladeseite(w, u, best, 1) || ladeseite(w, u, best, 0) || undefined), ...(zumLager(w, u, store, [best.cx, best.cz], Object.keys(BLD[best.t].job.out)[0]) || [...toStore(w, store), abladen()]));
  },
  farm(w, u, b, d, p, neu) {
    const j = d.job, g = Object.keys(j.out)[0], k = speedOf(w, p, b), per = j.crop === 'apple' || j.crop === 'grape' || j.crop === 'hops', A = j.crop === 'wheat' ? 'reap' : j.crop === 'cabbage' ? 'ernten' : 'pluck';
    if (!w.stores(u.pl, GOODS[g].s).length) { b.why = 'nostore:' + GOODS[g].s; const G = gewerkVon(w, b); if (G && raeumt(w, u, b, G)) return; return idle(w, u, b); } b.why = ''; const pt = () => { const [x, z] = fieldPt(w, b); return into(w, b, [x, z, w.rng.range(0, 6.28)]); }, enter = u.inb === b.id ? [] : [go(...w.door(b))], G = gewerkVon(w, b);
    if (G?.stueck || G?.fest) return stueckfeld(w, u, b, G, d, enter);
    // Zufällige Stellen auf dem Acker heißen in der Kette feld1, feld2 … Gewürfelt wird so oft wie bisher
    const buch = (n, t, ph, ware, einzeln) => { if (!G?.phasen?.[ph]) return false; const F = Array.from({ length: n }, () => { const [x, z] = fieldPt(w, b); return [x, z, w.rng.range(0, 6.28)]; }), ort = {}; F.forEach((q, i) => { const n = i && G.nah ? G.nah * i : 0, f = SPOTS[b.t]?.field || [-9, -9, 9, 9]; ort['feld' + (i + 1)] = n ? [Math.max(f[0] + 0.3, Math.min(f[2] - 0.3, F[0][0] + (F[0][0] > (f[0] + f[2]) / 2 ? -n : n))), F[0][1], q[2]] : q; }); /* nah: Er arbeitet sich von der ersten Stelle aus durch die Reihe, statt kreuz und quer zu laufen */ const D = durchgang(w, u, b, G, { ph, ort, ware, hinaus: ware ? 1 : 0, Z: t === null ? null : bisher(w, u, b, [ab(u, b), ...F, ...(ware ? ['tor'] : [])], n * Math.max(1, Math.round(t)), einzeln) }); if (!D) return false; u.q.push(...D.L); return true; };
    if (b.ph < 2 && himmel(w).schnee && scheune(w, u, b, enter, b.ph ? w.rng.range(50, 90) : 170 / k)) { if (b.ph === 0 && u.wi === 0) u.q.push(['ph', 1]); return; } // unter Schnee wird nicht gesaet
    if (b.ph === 0 && buch(per ? 1 : 4, 26 / k, 0, null, 0)) { if (u.wi === 0) u.q.push(['ph', 1]); return; }
    if (b.ph === 1 && buch(1, null, 1)) return;
    if (b.ph === 0) { u.q.push(...enter); for (let i = 0; i < (per ? 1 : 4); i++) u.q.push(pt(), act(per ? 'hacken' : 'sow', 26 / k)); if (u.wi === 0) u.q.push(['ph', 1]); else u.wait = 0; return; }
    if (b.ph === 1) { u.q.push(...enter, pt(), act(per ? b.grow > 0.7 ? 'pluck' : 'hacken' : 'sow', w.rng.range(35, 70))); if (w.rng.chance(0.35)) u.q.push(act('idle', 30)); return; }
    if (b.left <= 0) { if ([...b.ws].every(id => { const q = w.unit(id); return !q || q.carry !== g; })) { b.ph = per ? 1 : 0; b.grow = 0; } return idle(w, u, b, 10); }
    const n = Math.min(j.trip, b.left); b.left -= n; if (buch(3, 24 / k, 2, [g, n], 1)) { u.q.push(...(deliver(w, u, b, g) || [])); return; } u.q.push(...enter); for (let i = 0; i < 3; i++) u.q.push(pt(), act(A, 24 / k)); u.q.push(['load', g, n], ...(deliver(w, u, b, g) || []));
  },
  herd(w, u, b, d, p, neu) {
    const j = d.job, g = Object.keys(j.out)[0], k = speedOf(w, p, b), sp = spotsOf(b), G = gewerkVon(w, b), voll = !w.stores(u.pl, GOODS[g].s).length ? 'nostore:' : w.room(u.pl, g) < 1 ? 'full:' : ''; if (voll) { b.why = voll + GOODS[g].s; if (G && raeumt(w, u, b, G)) return; return idle(w, u, b); } b.why = '';
    if (G?.treib || G?.melken) { // ein Tier holen, an seinem Platz daran arbeiten, laufen lassen
      const T = G.melken ? melkkuh(w, u, b) : waehle(w, u, b, G.ziel[G.treib], G.nah);
      if (!T) return idle(w, u, b, 8); // kein freier Melkplatz neben der anderen Magd
      const D = durchgang(w, u, b, G, { neu, tier: T.i, ort: { tier1: T.ort, tier2: T.sitz }, hand: u.carry, ware: [g, j.out[g]], hinaus: 1, Z: bisher(w, u, b, ['tor', [0, 0.4], sp[0], 'tor'], j.t / k, 3) }), L = deliver(w, u, b, g) || []; if (G.gefaess && L.length) L[L.length - 1] = ['kipp', G.gefaess[0], 0]; u.q.push(...D.L, ...L);
    } else {
    const enter = u.inb === b.id ? [] : [go(...w.door(b))], s = sp[u.wi % sp.length], T = [];
    if (G) { for (let i = 0; i < 2; i++) { const a = b.an[w.rng.int(b.an.length)]; a.tx = null; a.n = w.t + 260; a.a = 'idle'; T.push(neben_(b, a, j.animal === 'cow')); } }
    const D = G && durchgang(w, u, b, G, { ort: { tier1: T[0], tier2: T[1] }, ware: [g, j.out[g]], hinaus: 1, lager: amLager(w, u, b), Z: bisher(w, u, b, [ab(u, b), ...T, s, 'tor'], 2 * Math.round(j.t * 0.16 / k) + Math.round(j.t * 0.68 / k), 3) });
    if (D) u.q.push(...D.L, ...(deliver(w, u, b, g) || []));
    else { u.q.push(...enter); for (let i = 0; i < 2; i++) { const a = b.an[w.rng.int(b.an.length)]; a.tx = null; a.n = w.t + 260; a.a = 'idle'; u.q.push(into(w, b, neben_(b, a, j.animal === 'cow')), act(j.animal === 'cow' ? 'milk' : j.animal === 'sheep' ? 'shear' : 'pour', j.t * 0.16 / k)); } u.q.push(['load', j.animal === 'cow' ? 'milk' : j.animal === 'sheep' ? 'wool' : 'bucket', 1], into(w, b, sp[u.wi % sp.length]), ['drop'], act(W(w, b, sp[u.wi % sp.length])[3], j.t * 0.68 / k), ['load', g, j.out[g]], ...(deliver(w, u, b, g) || [])); }
    }
    b.cyc = (b.cyc || 0) + 1; if (j.by && b.cyc % j.byEvery === 0) for (const [h, n] of Object.entries(j.by)) if (w.room(u.pl, h) > 0) { const dl = deliver(w, u, b, h, 1); if (dl) u.q.push(...(G?.mit?.[h] ? mit(w, u, b, h, n, dl) : [...home(w, u, b, sp[0]), ['load', h, n], ...dl])); }
  },
  hunt(w, u, b, d, p) {
    if (u.jagdwild) delete u.jagdwild; // abgebrochener Gang
    const j = d.job; if (!w.stores(u.pl, 'food').length) { b.why = 'nostore:food'; return idle(w, u, b); } const hin = walks(w, u, b); let best = null, bd = j.range ** 2; for (const q of w.units) if (q.u === 'wild' && (q.kind === 'deer' || q.kind === 'stag') && q.hp > 0 && !q.rm && !taken(w, u, q.id, q.r)) { const e = (q.x - b.cx) ** 2 + (q.z - b.cz) ** 2; if (e < bd && hin(q.x, q.z)) { bd = e; best = q; } } if (!best) { b.why = 'nogame'; return idle(w, u, b, 60); }
    b.why = ''; best.r = u.id; b.cyc = (b.cyc || 0) + 1; const sp = spotsOf(b)[0];
    // Nach einer Unterbrechung kann das Wild noch dort liegen. Dann muss er es nur noch holen.
    if (!best.hunt) u.q.push(['near', best.id, 7.5], ['do', 'aim', 12], ['shoot', best.id], ['do', 'idle', 12]);
    u.q.push(['near', best.id, 0.36], ...(gewerkVon(w, b) ? [['do', 'heb', 5, null, null, SCHWER], ['bag', best.id], ['load', 'venison', 1], ['do', 'heb', 3, null, null, SCHWER]] /* die Last wechselt genau, wenn er sie aufnimmt */ : [['do', 'saw', 30], ['bag', best.id], ['load', 'venison', 1]]), ...(imHof(w, u, b, sp, 120 / speedOf(w, p, b), 'venison', 'meat', j.out.meat) || [go(...w.door(b)), into(w, b, sp), ['drop'], act(W(w, b, sp)[3], 120 / speedOf(w, p, b)), ['load', 'meat', j.out.meat]]), ...(deliver(w, u, b, 'meat') || []));
    const ex = (g, n) => { if (w.room(u.pl, g) > 0) { const dl = deliver(w, u, b, g, 1); if (dl) u.q.push(...mit(w, u, b, g, n, dl)); } }; ex('hide', 1); if (j.lux && b.cyc % j.luxEvery === 0) ex(j.lux, 1);
  },
  fish(w, u, b, d, p) {
    if (b.fx !== undefined && !uferFrei(w, w.idx(b.fx, b.fz))) { delete b.fx; delete b.uferkorb; }
    if (b.uferkorb && w.t < b.uferkorb.seit + UFERZEIT) { u.wait = b.uferkorb.seit + UFERZEIT; return; }
    if (!w.stores(u.pl, 'food').length) { b.why = 'nostore:food'; const G = gewerkVon(w, b); if (G && raeumt(w, u, b, G)) return; return idle(w, u, b); } if (b.fx === undefined) { let bd = 1e9; for (let z = b.z - 7; z < b.z + b.d + 7; z++) for (let x = b.x - 7; x < b.x + b.w + 7; x++) { if (!w.inside(x, z, 2)) continue; const i = z * w.N + x; if (!uferFrei(w, i)) continue; for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 3; k++) { if (!w.inside(x + a * k, z + c * k, 0)) break; const T = w.map.ter[i + (a + c * w.N) * k]; if (T === TER.DEEP || T === TER.SHALLOW) { const e = (x - b.cx) ** 2 + (z - b.cz) ** 2 + (k - 1) * 9; if (e < bd) { bd = e; b.fx = x + 0.5 + a * 0.3; b.fz = z + 0.5 + c * 0.3; b.fy = Math.atan2(a, c); } } } } if (b.fx === undefined) { b.why = 'nowater'; return idle(w, u, b, 100); } ansWasser(w, b); }
    b.why = ''; const k = speedOf(w, p, b), sp = spotsOf(b)[0], G = gewerkVon(w, b); if (G) {
      const zeit = Math.max(1, Math.round(d.job.t * 0.78 / k) - 2 * GRIFF - 46), /* Die vier Würfe teilen sich die Angelzeit, auch bei anderer Arbeitsgeschwindigkeit. */ [g0, platz] = G.gefaess, L = deliver(w, u, b, 'fish') || []; if (L.length) L[L.length - 1] = ['kipp', g0, 0];
      // Nach einem Abbruch steht der Korb schon am Ufer. Er gehört bis
      // zum ersten Wurf der Hütte, auch bei erneutem Wechsel auf dem Hinweg.
      const bereit = !!b.uferkorb && !u.carry;
      if (!bereit && u.carry !== g0) u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, u.inb === b.id ? woBin(w, u, b, G) : 'tor', platz), ...griffZu('heb', GRIFF, ['load', g0, 1], wohin(w, b, G, platz)));
      u.q.push(go(b.fx, b.fz), ['in', b.fx, b.fz, b.fy]);
      if (!bereit) u.q.push(...griffZu('setz', GRIFF, ['drop'], b.fy));
      u.q.push(['do', 'fish', zeit, b.fy, null, zeit], ...griffZu('heb', GRIFF, ['load', 'fish', 1, b.fx, b.fz], b.fy), ...imHof(w, u, b, sp, d.job.t * 0.22 / k, 'fish', 'fish', d.job.out.fish), ...L); return;
    }
    u.q.push(go(b.fx, b.fz), ['in', b.fx, b.fz, b.fy], ['do', 'fish', Math.round(d.job.t * 0.78 / k), b.fy], ['load', 'fish', 1], ...(imHof(w, u, b, sp, d.job.t * 0.22 / k, 'fish', 'fish', d.job.out.fish) || [go(...w.door(b)), into(w, b, sp), ['drop'], act(W(w, b, sp)[3], d.job.t * 0.22 / k), ['load', 'fish', d.job.out.fish]]), ...(deliver(w, u, b, 'fish') || []));
  },
  service(w, u, b, d, p, neu) {
    const G = gewerkVon(w, b), D = G && durchgang(w, u, b, G, { neu, lager: amLager(w, u, b) });
    b.why = '';
    if (D) { u.q.push(...D.L); return; }
    const sp = spotsOf(b), i = w.rng.int(sp.length);
    // Ein neuer Auftrag führt zur nächsten Station. Den Kran erst nach
    // vier Doppelzügen verlassen, wenn das Fass wieder unten ist.
    const [x, z] = W(w, b, sp[i]);
    const s = u.x === x && u.z === z ? sp[(i + 1) % sp.length] : sp[i];
    const a = W(w, b, s)[3], zeit = (d.job.t || 200) * w.rng.range(0.3, 0.6);
    const umlauf = a === 'seilziehen' ? 4 * SCHLEIFE.seilziehen[0] : SCHLEIFE[a]?.[0];
    u.q.push(...home(w, u, b, s), act(a, umlauf ? umlauf * Math.max(1, Math.round(zeit / umlauf)) : zeit));
  },
  inn(w, u, b, d, p) {
    const sp = spotsOf(b), G = gewerkVon(w, b), C = G && gaeste(w, b, G), holt = b.ale <= d.job.keep - 3 && p.goods.ale >= (b.ale < 1.5 ? 1 : 3) && (!G || b.ale <= 6 || !C.length || (u.dg || 0) % 3 === 0); // Mit Gästen am Tisch geht er erst nach drei Runden wieder zum Lager, außer das Bier wird knapp
    if (holt) { const s = lager(w, u.pl, 'stock', b); if (s) { b.why = ''; u.dg = (u.dg || 0) + 1; u.q.push(...(u.inb === b.id && hofweg(w, u, b, 'tor') || []), ...toStore(w, s), ['take', 'ale', Math.min(3, p.goods.ale)], go(...w.door(b)), ...(G ? kette(w, u, b, G, G.mit.ale, { k0: ART.mit, von: 'tor', hand: 'ale', ort: { fassplatz: G.fass[Math.min(G.fass.length - 1, Math.ceil(b.ale / 3 - 0.01))] } }).L : [into(w, b, sp[0]), ['ale']])); return; } }
    b.why = b.ale > 0.05 ? '' : 'need:ale'; if (G) { if (b.ale > 0.05 && C.length) { const rolle = C.length > 1 ? 2 : C[0]; u.q.push(...siehtHin(ausschank(b, durchgang(w, u, b, G, { rolle }).L, rolle * 100))); return; } return idle(w, u, b); }
    const s = sp[w.rng.int(sp.length)]; u.q.push(...home(w, u, b, s), act(b.ale > 0.05 ? W(w, b, s)[3] : 'sweep', 60));
  },
  priest(w, u, b, d, p) {
    const j = d.job, need = d.faith * 2; b.why = ''; if (u.wi === 0 && b.candle >= need && w.t - (b.mt || -9999) > BAL.WEEK * 3) { b.mt = w.t; b.candle -= need; const s = spotsOf(b)[0]; u.q.push(...home(w, u, b, s), ['do', 'bless', 120], ['mass', j.mass]); return; }
    if (u.wi === 0 && b.candle < need * 2 && p.goods.candle >= 1) {
      const s = lager(w, u.pl, 'stock', b);
      if (s) {
        const n = Math.min(need * 2, p.goods.candle);
        u.q.push(...toStore(w, s), ['take', 'candle', n], ...einraeumen(w, b, d, 'candle', n));
        return;
      }
    }
    if ((u.round = (u.round || 0) + 1) % 6 === 0) { u.q.push(...home(w, u, b, spotsOf(b)[u.wi % spotsOf(b).length]), ['do', 'pray', 70]); return; } let best = null, bs = -1e9; const R2 = j.range ** 2, seen = u.lastV; for (const c of w.units) if (c.u === 'civ' && c.pl === u.pl && c !== u && c.kind !== 'priest' && c.hp > 0) { const e = (c.x - b.cx) ** 2 + (c.z - b.cz) ** 2; if (e > R2) continue; const age = c.bl ? Math.min(BAL.BLESS_TICKS, w.t - c.bl) : BAL.BLESS_TICKS * 1.2; if (age < BAL.WEEK * 1.5 || (c.vis && c.vis > w.t)) continue; const s = age / 60 - hyp(c.x - u.x, c.z - u.z) * 1.6 - (c.id === seen ? 99 : 0); if (s > bs) { bs = s; best = c; } } if (!best) { u.q.push(...home(w, u, b, spotsOf(b)[u.wi % spotsOf(b).length]), ['do', 'pray', 60]); return; } best.vis = w.t + 160; u.lastV = best.id; u.q.push(['near', best.id, 1.6], ['do', 'bless', 16, null, best.id], ['bless']);
  },
  heal(w, u, b, d) {
    const G = gewerkVon(w, b), V = krankenbesuch(w, u, b, 20), a = G?.draussen && wohin(w, b, G, 'arznei'); if (!V) { if (u.carry === 'arznei') u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, u.inb === b.id ? woBin(w, u, b, G) : 'tor', 'arznei'), ...aussen(G, 6, a)); else PLAN.service(w, u, b, { job: { t: 200 } }); return; }
    if (!G?.draussen || u.carry === 'arznei') { u.q.push(...V, ...(G?.draussen ? [['fn', 'kranke']] : [])); return; }
    u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, u.inb === b.id ? woBin(w, u, b, G) : 'tor', 'arznei'), ...aussen(G, 5, a), ...weg(w, u, b, G, 'arznei', 'tor'), ...V, ['fn', 'kranke']);
  },
  // Grubenräumer: geht dorthin, wo sich der Weg lohnt, und nimmt den ganzen Platz mit. Gewählt wird von da aus, wo er steht: Ist gerade ein Tor zu, macht er auf seiner Seite weiter
  clean(w, u, b) {
    const Q = unrat(w, u, b);
    if (u.carry === 'waste' && (!Q || u.bag >= 5)) {
      // Auch die letzte, kleine Ladung gehört in die Grube.
      const G = gewerkVon(w, b), z = G?.platz.grube;
      u.bag = 0;
      u.q.push(...home(w, u, b, z || spotsOf(b)[0]), ...griffZu('setz', GRIFF, ['drop']), ['do', 'dig', 30 - GRIFF]);
      return;
    }
    if (!Q) return idle(w, u, b, 30);
    const [best, n] = Q, [x, z, a] = kehrplatz(w, u, best, true);
    best.r = u.id;
    const schaufeln = ['do', 'sweep', 14 + 6 * n - GRIFF, a], einsammeln = ['sweepw', best.id];
    u.q.push(...vomHof(w, u, b), go(x, z), ['in', x, z, a]);
    if (u.carry === 'waste') {
      // Die zweite Schaufel braucht beide Hände. Den Eimer neben dem
      // Haufen absetzen und genau dort wieder aufnehmen.
      const neben = a - 0.60; // der Eimer hängt bereits links neben dem Körper
      u.q.push(...griffZu('setz', GRIFF, ['drop', 'waste'], neben), schaufeln,
        ...griffZu('heb', GRIFF, ['load', 'waste', 1], neben), einsammeln);
    } else u.q.push(schaufeln, ...griffZu('heb', GRIFF, einsammeln, a));
  },
  ratter(w, u, b) {
    const best = ratte(w, u, b); if (!best) return idle(w, u, b, 30);
    const [x, z, a] = kehrplatz(w, u, best);
    u.q.push(...vomHof(w, u, b), go(x, z), ['in', x, z, a], ['do', 'sweep', 14], ['fn', 'dogs']);
  },
  guard(w, u, b, d) {
    const hin = walks(w, u, b); let best = null, bd = d.job.range ** 2; for (const c of w.units) if (c.u === 'civ' && c.pl === u.pl && c.crim === 1 && c.loot && !taken(w, u, c.id, c.r)) { const e = (c.x - u.x) ** 2 + (c.z - u.z) ** 2; if (e < bd && hin(c.x, c.z)) { bd = e; best = c; } } if (best) { best.r = u.id; u.q.push(['near', best.id, 1.1, 0, 1.75], ['fn', 'arrest', best.id]); return; }
    const TREFF = new Set(['market', 'inn', 'well', 'fountain', 'keep', 'gate1', 'gate2']);
    const own = w.blds.filter(q => q.pl === u.pl && !q.att && q.prog >= 1 && Math.abs(q.cx - b.cx) < d.job.range && Math.abs(q.cz - b.cz) < d.job.range);
    const ziele = own.filter(q => TREFF.has(q.t)), pool = ziele.length ? ziele : own;
    const q = pool[w.rng.int(pool.length)] || b, [x, z] = w.door(q); u.q.push(go(x, z), ['do', 'idle', 36 + Math.floor(hash2(u.id, w.t, 41) * 19)]);
  },
  judge(w, u, b) {
    const c = w.units.find(q => q.crim === 3 && q.pl === u.pl && q.court === b.id);
    if (!c) return PLAN.service(w, u, b, { job: { t: 160 } });
    const s = spotsOf(b)[0], [x, z] = W(w, b, s), weg = home(w, u, b, s), blick = Math.atan2(c.x - x, c.z - z);
    // Beim Wechsel von der Ansprache zur Verhandlung bleibt der Richter
    // am Pult. Schon die Ankunft richtet ihn auf den Angeklagten aus.
    b.why = '';
    weg.at(-1)[3] = blick;
    u.q.push(...weg, ['do', 'talk', 90, blick], ['fn', 'verdict', c.id]);
  },
  fire(w, u, b, d) {
    const best = brand(w, u, b), G = gewerkVon(w, b), p = G && 'schoepf' + (G.platz['schoepf' + u.wi] ? u.wi : 0), eimer = u.carry === 'bucket' || u.carry === 'loescheimer', e = G && (eimer ? u.eim || G.eimer[u.wi % G.eimer.length] : b.st?.seil === 2 ? 'haken' : freierEimer(w, u, b, G)), hier = G && (u.inb === b.id ? woBin(w, u, b, G) : 'tor'); if (!eimer) u.eim = 0; else if (e === 'haken' && b.st?.seil === 2) delete b.st.seil; // den hat er in der Hand
    if (!best) {
      if (!G) { const s = spotsOf(b)[u.wi % spotsOf(b).length]; u.q.push(...home(w, u, b, s), act(W(w, b, s)[3] === 'hammer' ? 'idle' : W(w, b, s)[3], 40)); return; }
      if (eimer && G.platz[e] && (e === 'haken' || e === 'eimerplatz')) { // der Eimer aus der laufenden Arbeit: Er gießt ihn aus, wo er sonst sein Wasser hinbringt, und stellt ihn leer zurück
        const g = e === 'haken' ? 'linkes' : 'bottich', a = wohin(w, b, G, g), voll = u.carry === 'bucket'; u.q.push(...betreten(w, u, b), ...(voll ? [...weg(w, u, b, G, hier, g), ['do', 'pour', 12, a], ['load', 'loescheimer', 1], ['do', 'pour', 13, a]] : []), ...weg(w, u, b, G, voll ? g : hier, e), ...aussen(G, G.draussen.length - 1, wohin(w, b, G, e))); return;
      }
      if (eimer) { const voll = u.carry === 'bucket' || p === e; u.q.push(...betreten(w, u, b), ...(voll ? [] : [...weg(w, u, b, G, hier, p), ...eintauchen(wohin(w, b, G, p))]), ...weg(w, u, b, G, voll ? hier : p, e), ...aussen(G, 1, wohin(w, b, G, e))); return; } // Es ist gelöscht: Der Eimer kommt zurück an seinen Platz, bei der Feuerwache wieder voll
      if (G.brunnen) { // Was am Seil schon getan ist, tut er nicht noch einmal
        const L = durchgang(w, u, b, G).L, r = Math.floor(L.find(o => o[0] === 'do' && o[4] < ART.mit)[4] / 100), s = r < 2 && b.st?.seil || 0; if (s) delete b.st.seil; u.q.push(...L.filter(o => !(o[0] === 'do' && o[4] >= r * 100 && o[4] < r * 100 + s))); return;
      }
      // Feuerwache: einer holt Wasser, der andere pflegt das Gerät, am nächsten Tag umgekehrt. Ist einer allein, macht er beides im Wechsel. Ohne Brunnen in der Nähe versorgt er die Eimer aus dem Bottich
      const ander = b.ws.map(id => id !== u.id && w.unit(id)).find(Boolean);
      const geraet = (u.wi + (ander ? Math.floor((w.t + UHR.versatz) / BAL.SEASON) : u.dg || 0)) % 2 === 1;
      const Q = geraet ? null : zumBrunnen(w, u, b);
      const rolle = geraet || !Q && LOESCHT.has(ander?.carry) ? 1 : Q ? 0 : 2;
      // Beim Tageswechsel ist der andere mit seinem letzten Durchgang
      // noch unterwegs. Erst nach der Übergabe denselben Eimer nehmen.
      const lauf = ander && amWerk(ander);
      if (lauf && (Math.floor(lauf.k / 100) === 1) === (rolle === 1)) {
        // Bis zur Ablösung vom Rand des Hofs aus Wache halten bzw.
        // den Platz am Schleifstein fegen, ohne den anderen zu kreuzen.
        const hier = u.inb === b.id ? woBin(w, u, b, G) : 'tor', ziel = rolle === 1 ? 'wetz' : 'bank';
        u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, hier, ziel),
          ['do', ziel === 'wetz' ? 'sweep' : 'sit', 28, wohin(w, b, G, ziel)]);
        return;
      }
      u.q.push(...durchgang(w, u, b, G, { rolle, brunnen: () => Q }).L); return;
    }
    const k = d.job.fast ? 0.6 : 0.28; if (!G) { const [x, z] = w.door(best); if (u.carry !== 'bucket') u.q.push(...home(w, u, b, spotsOf(b)[0]), ['do', 'pour', 8], ['load', 'bucket', 1]); u.q.push(go(x, z), ['do', 'pour', 10], ['fn', 'dowse', best.id, k], ['drop']); return; }
    const [x, z] = loeschstand(w, u, best, b); if (!eimer) u.eim = e; if (u.carry !== 'bucket') { const q = eimer ? p : e; u.q.push(...betreten(w, u, b), ...weg(w, u, b, G, hier, q), ...(eimer ? eintauchen(wohin(w, b, G, p)) : aussen(G, 0, wohin(w, b, G, e))), ...weg(w, u, b, G, q, 'tor').slice(0, -1)); } else if (u.inb === b.id) u.q.push(...(hofweg(w, u, b, 'tor') || []));
    { const a = Math.atan2(best.cx - x, best.cz - z); u.q.push(go(x, z), ['do', 'pour', d.job.fast ? 12 : 10, a], ['fn', 'dowse', best.id, k], ['load', 'loescheimer', 1]); /* die Feuerwache läuft sich nicht mehr in den Weg, dafür gießt sie bedächtiger: gleich viele Güsse wie immer */ }
  },
  cook(w, u, b, d, p) {
    const K = w.bld(p.keep), f = p.feast;
    if (!K || !f?.tafel?.length || f.end <= w.t) return PLAN.service(w, u, b, { job: { t: 220 } });
    const s = spotsOf(b)[1], [x, z] = w.door(K);
    b.why = '';
    u.q.push(...home(w, u, b, s), act(s[3], 30), ['fn', 'anrichten', f.end, W(w, b, s)[2]],
      go(x, z), ...griffZu('setz', GRIFF, ['drop'], Math.atan2(K.cx - x, K.cz - z)));
  },
  dance(w, u, b, d, p) { const j = d.job; if ((b.robes || 0) >= j.robes && !p.dance) { b.robes -= j.robes; p.dance = { end: w.t + 420, b: b.id }; w.msg(u.pl, 'dance', 1, b.cx, b.cz); w.sfx('feast', b.cx, b.cz); } if ((b.robes || 0) < j.robes && p.goods.robe >= 1) { const s = lager(w, u.pl, 'stock', b); if (s) { b.why = ''; u.q.push(...toStore(w, s), ['take', 'robe', 1], ...einraeumen(w, b, d, 'robes', 1), ['do', 'sew', 80, W(w, b, spotsOf(b)[0])[2]]); return; } } b.why = (b.robes || 0) < j.robes && !p.dance ? 'need:robe' : ''; const s = spotsOf(b)[w.rng.int(spotsOf(b).length)]; u.q.push(...home(w, u, b, s), act(p.dance ? 'dance' : W(w, b, s)[3], 90)); },
  show(w, u, b) {
    const laute = u.kind === 'minstrel', s = spotsOf(b)[laute ? 1 : 0];
    u.q.push(...home(w, u, b, s), act(laute ? 'lute' : w.rng.chance(0.7) ? 'juggle' : 'dance', 140));
    if (laute && w.rng.chance(0.3)) w.sfx('lute_riff', b.cx, b.cz, 0.6);
  },
  tourney(w, u, b, d, p) {
    const L = spotsOf(b).filter((_, i) => i % b.ws.length === u.wi), s = L[w.rng.int(L.length)];
    const turnier = p.joust?.end > w.t;
    b.why = '';
    u.q.push(...home(w, u, b, s), turnier ? ['do', 'cheer', 50, Math.PI + b.rot * HP2] : act(s[3], 240 * w.rng.range(0.3, 0.6)));
  },
  stable(w, u, b, d, p) {
    const j = d.job, frei = j.cap - (b.horses || 0);
    if (frei <= 0) { b.why = 'full:horse'; return idle(w, u, b, 50); }
    b.why = '';
    // Nur ein Pfleger je freier Box, auch nach Stabwechsel oder Laden.
    if (b.ws.filter(id => id !== u.id && w.unit(id)?.q.some(o => o[0] === 'fn' && o[1] === 'foal')).length >= frei) return idle(w, u, b, 50);
    const L = spotsOf(b).filter((_, i) => i % b.ws.length === u.wi);
    for (let i = 0; i < 4; i++) {
      const s = L[i % L.length];
      u.q.push(...(i ? [into(w, b, s)] : home(w, u, b, s)), act(s[3], j.t / 4 / speedOf(w, p, b)));
    }
    u.q.push(['fn', 'foal']);
  },
};

FN.bestellt = (w, u) => { const b = w.bld(u.job); if (b && !b.ph) { b.ph = 1; b.saat = w.t; } return 1; };
FN.anrichten = (w, u, o) => {
  const p = w.pl[u.pl], f = p.feast;
  if (!f?.tafel?.length || f.end !== o[2] || f.end <= w.t || !w.bld(p.keep)) return -1;
  // Bereits bezahlt. Der Handgriff trägt ein Gedeck ohne zusätzlichen Warenwert.
  u.q.splice(1, 0, ...griffZu('heb', GRIFF, ['load', f.tafel.shift(), 0], o[3]));
  return 1;
};
FN.foal = (w, u) => {
  const b = w.bld(u.job);
  if ((b.horses || 0) >= BLD[b.t].job.cap) return 1;
  b.horses = (b.horses || 0) + 1; w.pl[u.pl].goods.horse++;
  w.sfx('horse', b.cx, b.cz); return 1;
};
FN.verdict = (w, u, o) => { const c = w.unit(o[2]), p = w.pl[u.pl]; if (!c || c.crim !== 3) return 1; const dev = w.blds.filter(b => b.pl === u.pl && BLD[b.t].punish && b.prog >= 1 && (b.held || 0) < (BLD[b.t].punish.cap || 1)); w.sfx('page', u.x, u.z); if (dev.length) { const b = dev[w.rng.int(dev.length)]; b.held = (b.held || 0) + 1; c.crim = 4; c.dev = b.id; c.q = []; c.path = null; } else { releaseWorker(w, c); c.crim = c.crT = c.loot = c.st2 = 0; p.virt.zuht = Math.min(100, p.virt.zuht + 1); p.gold += 4; w.emit('float', { pl: p.id, x: c.x, z: c.z, y: c.y + 1.4, g: 'gold', n: 4 }); } return 1; };

export function tickBuilding(w, b, d) {
  const j = d.job, G = j.k === 'farm' && gewerkVon(w, b); if (j.k === 'farm') {
    const reif = () => { b.ph = 2; b.grow = 1; b.left = Object.values(j.out)[0]; if (G?.fest) saatSteht(w, b); if (G?.phasen && !G.umlauf) reifRuft(w, b); };
    if (G?.fest) { // Weizen: Gemäht wird, sobald die erste Hälfte reif ist und die zweite es ist, bis er dort ankommt. b.grow ist, wie weit der jüngste Streifen ist
      b.reif ||= reife(w, b); if (b.ws.length && b.ph === 1) { b.grow = Math.max(0, Math.min(...b.reif.v)); if (halbeReif(b, 0) && (b.ws.length < 2 || halbeReif(b, 1, true) || ruht(w, b))) reif(); } kornReift(w, b, G); if (w.t % 10 === 0 && !winterruhe(w)) druschAus(w, b, G, j.crop, j.trip);
    } else {
      const hill = b.hang ? j.hill.k : 1, erst = !b.cyc && !G?.umlauf, rate = BAL.GROW[w.time().season] * hill * (w.flags.grow || 1) * TAGWERK.wuchs * (erst ? G?.wuchsErst || 1 : G?.wuchs || 1) / j.grow; // erst: Beim ersten Mal wächst noch nichts nebenbei nach
      if (b.ws.length && (b.ph === 1 || !b.ph && G?.umlauf > 1)) { b.grow = Math.min(1, b.grow + rate); if (b.grow >= 1 && b.ph) reif(); } if (G?.stueck && !G.umlauf) obstReift(w, b, G, rate);
    }
  }
  if (b.an) weidegang(w, b); if (G?.fest && b.ph === 1 && b.grow > 0.1 && w.t % 10 === 0) saatSteht(w, b);
  if (w.t % BAL.WEEK === 0) { b.made = b.madeW; b.madeW = {}; b.hist4 = [...(b.hist4 || []), b.made].slice(-6); }
}
// Eine neue Baustelle kann auch den Holzfäller selbst von seinem Platz verdrängen.
// Alarm, Mittag und andere eingeschobene Aufträge dürfen dabei zu Ende laufen.
function holzgang(w, u) {
  const [o, danach] = u.q;
  if (o[0] === 'do' && danach?.[0] === 'fell') return schlagbereit(w, u, danach[1]);
  if (u.tree >= 0 && !u.inside && !u.carry && !(u.pauseT > w.t) && (o[0] === 'go' || o[0] === 'in')) {
    const t = w.trees[u.tree];
    return t?.st === 0 && t.r === u.id;
  }
  const alteSaege = o[1] === 'saw' && danach?.[0] === 'load' && danach[1] === 'log';
  if (o[0] === 'do' && (alteSaege || o[4] > ART.draussen && o[4] < ART.draussen + 4) && !u.carry) {
    const stueck = u.q.find(q => q[0] === 'load' && q[1] === 'log' && q[4] == null);
    return amHolz(w, u, stueck?.[3]);
  }
  return o[0] !== 'load' || o[1] !== 'log' || o[4] != null || amHolz(w, u, o[3]);
}
// Ein Bauauftrag kann einen Platz auf dem Hinweg oder mitten im Griff räumen.
function arbeitsplatzFrei(w, u, b) {
  if (b.t === 'woodcutter') return holzgang(w, u);
  if (b.t === 'hunter' && u.jagdwild && u.q[0][0] === 'load' && u.q[0][1] === 'meat') delete u.jagdwild;
  if (b.t === 'hunter' && u.q[0][0] === 'do') {
    const naechster = u.q[1], zielt = naechster?.[0] === 'shoot';
    if (zielt || naechster?.[0] === 'bag') {
      const t = w.unit(naechster[1]);
      if (!t || t.rm || t.hp <= 0 || (zielt ? t.hunt : !t.hunt || hyp(t.x - u.x, t.z - u.z) > 1)) return false;
      u.yaw = Math.atan2(t.x - u.x, t.z - u.z);
    }
  }
  if (b.t === 'forester') {
    if (u.inside || u.pauseT > w.t) return true;
    const ziel = u.q.find(o => o[0] === 'sap');
    if (!ziel) return true;
    const i = w.idx(ziel[1], ziel[2]);
    return !w.occ[i] && !w.wk[i] && !w.moat[i] && w.treeAt[i] < 0;
  }
  if (b.t === 'fisher' && b.fx !== undefined && !u.inb && u.carry !== 'fish') {
    const o = u.q[0];
    if (o[0] === 'do' && o[1] === 'fish' || o[0] === 'load' && o[1] === 'fish' && o[4] != null)
      return uferFrei(w, w.idx(b.fx, b.fz)) && hyp(u.x - b.fx, u.z - b.fz) < 0.75;
    if ((o[0] === 'go' || o[0] === 'in') && o[1] === b.fx && o[2] === b.fz)
      return uferFrei(w, w.idx(b.fx, b.fz));
  }
  return true;
}
export function tickJobs(w) {
  // Wer sich versteckt, bleibt drin; wer nur zu Hause ist (hide mit [3] = 1, siehe musse.js), laesst sich zur Arbeit rufen
  if (w.t % 5 === 0) {
    const byPl = w._idleByPl ||= [];
    for (let i = 0; i < w.pl.length; i++) { const arr = byPl[i] ||= []; arr.length = 0; }
    for (let i = 0; i < w.units.length; i++) {
      const u = w.units[i];
      if (u.u === 'civ' && !u.job && (!u.inside || u.q[0]?.[3] === 1) && !(u.pauseT > w.t && BINDET.has(u.pause)) && !u.leave && !u.crim && !u.sick && !u.rm && u.hp > 0) {
        const p = w.pl[u.pl]; if (p && p.alive) byPl[u.pl].push(u);
      }
    }
    for (let i = 0; i < w.pl.length; i++) {
      const p = w.pl[i]; if (!p.alive) continue;
      p._idle = byPl[i];
      if (!p._idle.length && needsBuilder(w, p)) {
        const donor = spareWorker(w, p);
        if (donor) assignBuilders(w, p, [donor], (w, u) => releaseWorker(w, u, 1));
      } else assignBuilders(w, p, p._idle);
      assign(w, p);
    }
  }
  for (const u of w.units) {
    if (u.amUfer && !amUfer(w, u)) {
      const q = w.bld(u.amUfer)?.uferkorb;
      if (q && u.wait === q.seit + UFERZEIT) u.wait = 0;
      delete u.amUfer;
    }
    if (u.u !== 'civ' || !u.job || u.hp <= 0) continue; if (u.wait > w.t) continue; const b = w.bld(u.job); if (!b) { freistellen(w, u); continue; }
    if (u.siteJob) {
      // A loaded builder can take shelter without surrendering the reserved load.
      // hide clears the alarm before the last step back through the doorway.
      const order = u.q[0];
      if (u.siteJob.phase === 'carry' && order && (u.pause === 'alarm' || (u.inb && order[0] === 'in'))) {
        delete u.siteJob.arrived;
        const r = OP[order[0]](w, u, order);
        if (r === 1 && order[4] === 'evade' && unsafeResume(w, u, u.x, u.z)) order[2] = 12;
        else if (r === 1) {
          if (order[4] === 'evade') { u.pause = ''; u.pauseT = u.scare = 0; }
          u.q.shift(); u.path = null;
        }
        if (r === -1) cancelBuilder(w, u);
      } else tickSiteWork(w, u, b, WALK * gang(u) * (w.pl[u.pl].guilds.carters ? 1.12 : 1));
      // Fire evacuation returns ordinary cargo to stock. Site materials are already paid for.
      if (u.siteJob && u.carry && (b.burn > 0 || (u.inb && w.bld(u.inb)?.burn > 0))) cancelBuilder(w, u, u.q);
      continue;
    }
    const S = SPOTS[b.t], vorher = S?.weg && u.q[0], k = BLD[b.t].job.k;
    tagwerk(w, u, b); if (u.wait > w.t) continue; // Feierabend, Nacht und Unwetter
    if (b.t === 'healer') { checkVisit(w, u); krankenruf(w, u, b); } else if (BLD[b.t].job.k === 'fire' && (w.t + u.id) % 5 === 0) brandruf(w, u, b);
    if ((k === 'fire' || k === 'clean' || k === 'ratter' || k === 'guard' || k === 'priest') && erledigt(w, u, k)) {
      u.q = []; u.path = null; setAnim(w, u, 'idle');
    }
    if (b.t === 'nightman' && u.pause === 'schlaf' && u.q[0]?.[0] === 'hide' && (w.t + u.id) % 20 === 0 && unrat(w, u, b)) {
      u.q[0][2] = w.t; u.pauseT = w.t; u.pause = '';
    }
    if (b.t !== 'healer' || !(w.pl[u.pl].sick > 0)) mittag(w, u, b);
    if (u.pause === 'plausch' && u.pauseT > w.t && (w.t + u.id) % 20 === 0) { const i = u.q.findIndex(o => o[0] === 'weile'), o = u.q[i]; if (o ? w.room(u.pl, o[1]) >= o[2] : bereit(w, u, b)) { u.q = o ? u.q.slice(i - 1) : []; u.path = null; u.pauseT = 0; u.pause = ''; } } // es gibt wieder Arbeit, oder seine Ware hat Platz
    if (!u.q.length) { PLAN[BLD[b.t].job.k](w, u, b, BLD[b.t], w.pl[u.pl]); if (!u.q.length) continue; if (u.wn && !b.why && u.pause !== 'plausch' && !u.q.some(o => o[0] === 'neben')) u.wn = u.wa = u.nb = 0; /* er wartet nicht mehr. Nicht jeder meldet, worauf (Gassen sauber, der andere noch nicht so weit) */ }
    // Nur beim Wechsel des Auftrags. Wer unterwegs genau über seinen
    // Arbeitsplatz läuft, muss dort nicht noch einmal zum Anfang des Wegs.
    if (S?.weg && vorher !== u.q[0]) dienstweg(w, u, b, S);
    const r = arbeitsplatzFrei(w, u, b) ? OP[u.q[0][0]](w, u, u.q[0]) : -1;
    if (r === 1) {
      u.q.shift(); u.path = null;
      if (S?.weg && u.q.length) dienstweg(w, u, b, S);
    } else if (r === -1) {
      if (u.carry && u.q[0][0] === 'go' && ['put', 'kipp'].includes(u.q[1]?.[0])) {
        // Der Weg ist ausgefallen. Mit derselben Last einen neuen Eingang suchen.
        u.q.shift(); u.path = null; u.wait = w.t + 10;
        continue;
      }
      if (b.t === 'oxpost' && u.carry && u.q.some(o => o[0] === 'put')) {
        u.q = [['put']]; u.path = null; u.wait = w.t + 10;
        continue;
      }
      if (b.t === 'healer' && u.carry === 'arznei') { u.q = []; u.path = null; u.wait = w.t + 10; continue; } // der Kranke ist fort, sie trägt den Korb heim
      const V = gelagert(u), i = V ? u.q.findIndex(o => o[0] === 'weile') : 0; if (i > 1) { u.q = u.q.slice(i - 1); u.path = null; u.wait = w.t + 10; continue; } if (V) w.give(u.pl, V.last, V.n); // was er abgestellt hat, holt er wieder; kommt er nicht mehr hin, holt es ein anderer
      uncut(b, u); u.q = []; u.path = null; u.carry = null; u.cn = 0; u.wait = w.t + 10;
      if (u.tree >= 0) freigeben(w, u);
      setAnim(w, u, 'idle');
    }
  }
  for (const b of w.blds) if (b.ph === 2 && b.prog >= 1) { const G = gewerkVon(w, b); if (G?.fest) feldstand(w, b, G); } // nach dem Schritt aller Leute, damit nichts verloren geht, wenn gleich danach einer abgezogen wird
}
export { OP, go, W as spotWorld };
