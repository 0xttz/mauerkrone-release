// Fähnlein führen: Karten über dem Pult, Befehle im Auswahlfeld. Alles läuft über game.cmd({ t: 'verband', … }), Wörter und Zahlen kommen aus js/data/schlacht.js.
//   hud.verband.ganz()        Verbände, die ganz in der Auswahl stehen (dann führt das Auswahlfeld Fähnlein statt Einzelner)
//   hud.verband.schluessel()  ändert sich, sobald das Auswahlfeld neu gebaut werden muss
//   links, werte, tafel       füllen das Auswahlfeld (js/ui/hud-wahl.js), kannBilden und bilden = Knopf für lose Leute
// Karte: Wimpel mit Nummer, Gattung, Stärke zu Soll, Bild des Befehls, Moral mit den Marken Wanken, Weichen und Flucht, darunter die Müdigkeit, Wort und Abschnitt.
import { h, I, txt, cls, sty, att, zeig, bild, liste, kopf, zeile, fuss, taste, kbd, knopf, eigen, sicher, kl } from './hud-core.js';
import { visibleArcherTarget, blockedShot } from '../render/archer-focus.js';
import { focusTroops } from './hud-heer.js';
import { gruppen, art } from './hud-info.js';
import { SCHLACHT as T, WORT } from '../data/schlacht.js';
import { stufe, wankt } from '../sim/moral.js';
import { feldherr } from '../sim/bannerfolge.js';
import { leute, glieder, tauglich, gattung, verband, haufen, platz, stark, deploymentSize, feldschlacht, abloesbar } from '../sim/verband.js';
import { NO_DECK } from '../sim/nav.js';
import { hindernis } from '../sim/befolgen.js';
import { warum } from '../render/lagezeichen.js';
import { GRUND, SCHMAL } from '../data/lagezeichen.js';
import { TER } from '../data/terrain.js';
import { UNITS } from '../data/units.js';
import { VERBANDSBILDER } from './verbandsbilder.js';

const { min, ceil, round, hypot } = Math, M = T.MORAL, SCHLAG = 4500, ANTWORT = 900, DOPPELT = 380, VOLL = 7, REIHE = 13; // so lange steht der Ruf auf der Karte (ms), Doppelklick (ms), Karten in voller Größe, höchstens je Reihe
const PAGE_SIZE = 24;
const STUFEN = Object.keys(WORT.stufe), jetzt = () => performance.now(), gross = s => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- Bilder: Leute als Schildchen, Pfeile sagen, was sich ändert ----------
eigen(VERBANDSBILDER);
const BEF = { halten: 'halten', vor: 'vb:vor', sturm: 'vb:sturm', zurueck: 'vb:zurueck' }, PH = { steht: 'halten', marsch: 'vb:vor', anlauf: 'vb:sturm', gedraenge: 'angriff', weicht: 'vb:zurueck', flieht: 'warnung', sammelt: 'vb:bilden' };

// ---------- Was die Karte sagt ----------
const zurueck = V => V.ph === 'weicht' && stufe(V) !== 'weicht'; // vom Spieler zurückgenommen, nicht aus Angst
const wartet = V => !!V.wart && (V.ph === 'steht' || (V.ph === 'marsch' && V.bef === 'halten')); // vor einer verschlossenen Burg, auch schon auf dem Weg zum Warteplatz
// Der Befehl, den der Spieler gab. Vor verschlossener Burg führt die Simulation den Angriff als Halten außer Schussweite und merkt sich das Ziel in V.hin. Ohne diese Zeile leuchtete nach „Angreifen“ der Knopf „Halten“
const loestSich = V => V.bef === 'halten' && !!(V.disengage || V.los); // Marsch mitten aus dem Gedränge: Er wirkt wie „Zurück“ und soll auch so aussehen
const auftragVon = V => (V.wart && V.hin?.[2]) || (loestSich(V) ? 'zurueck' : V.bef);
// „Geh dorthin“ steht in der Simulation als Halten am Ziel. Unterwegs hält aber keiner: Der Knopf „Halten“ leuchtet erst, wenn sie stehen, sonst sah der Marsch aus wie ein verschluckter Befehl
// Rückt die Reihe nach einem Kampf nur auf ihre Plätze nach (das Gedränge hat sich nach LOESEN Takten gelöst, der Platz ist zwei Schritte weit), hält sie weiter
const nachruecken = V => V.pt - V.kt > T.LOESEN && V.pt - V.kt <= T.LOESEN + 2 && hypot(V.zx - V.x, V.zz - V.z) < T.DRUCK.halten + 1;
const unterwegs = V => V.bef === 'halten' && V.ph === 'marsch' && !V.fest && !V.wart && !loestSich(V) && !nachruecken(V);
// Was in der Zustandszeile keinen Platz mehr hat, wird gezählt statt verschwiegen
const weitere = R => { const n = R.reduce((a, q) => a + q[1], 0); return n ? `, ${n} ${n === 1 ? 'weiteres' : 'weitere'}` : ''; };
// Was zuerst gelesen werden muss, wenn mehrere Fähnlein gewählt sind: Wer flieht, geht nicht unter „1 × Marschiert, 1 × Steht“ unter
const DRINGEND = { flieht: 3, weicht: 2, gedraenge: 1 };
const CLOSING_RANKS = 'Rückt ein', ATTACK = 'Angriff';
// The anchor can stop several seconds before the ranks reach their slots.
// Ignore the final stride, detached troops and isolated stragglers.
function standingActivity(world, group) {
  const needed = Math.max(2, ceil(group.n / 6)), slot = [];
  let moving = 0, attacking = 0, eilt = 0;
  for (const id of group.ids) {
    const unit = world.unit(id);
    if (!unit || unit.vb !== group.id || unit.hp <= 0 || unit.rm || unit.lk || unit.crew) continue;
    // Building attacks and wall positions are handed to the soldiers while the anchor stands still.
    if (group.oben) {
      if ((unit.o?.k === 'move' || unit.o?.k === 'amove') && unit.o.n >= world.nav.S && ++moving >= needed) return CLOSING_RANKS;
      continue;
    }
    if (unit.o?.k === 'move' && ++eilt > group.n / 2) return gross(WORT.ph.marsch); // Eilmarsch: Der Anker steht, die Leute laufen
    if (unit.o?.k === 'bld') {
      const target = world.bld(unit.o.id);
      if (target?.hp > 0 && !target.gone && ++attacking > group.n / 2) return ATTACK;
    }
    if (unit.o || unit.up || moving >= needed) continue;
    if (unit.anim !== 'walk' && unit.anim !== 'run' && unit.anim !== 'ride') continue;
    if (unit.tg || (unit.x === unit.ox && unit.z === unit.oz)) continue;
    platz(group, unit.vs, slot);
    if (hypot(unit.x - slot[0], unit.z - slot[1]) > T.ORDNUNG.frei) moving++;
  }
  return moving >= needed ? CLOSING_RANKS : '';
}

function activeIcon(group, status) {
  if (status === ATTACK) return PH.gedraenge;
  if (group.oben && status === CLOSING_RANKS) return PH.marsch;
}

const isField = w => w?.mission?.id === 'field' || !!w?.mission?.feldSchlacht;
function phaseIcon(group, world) {
  if (zurueck(group)) return BEF.zurueck;
  if (unterwegs(group)) return PH.marsch;
  return group.ph === 'marsch' && isField(world) ? BEF[group.bef] : PH[group.ph];
}

const queuedOrder = order => order.b ? ATTACK : WORT.bef[order.bef];

function orderText(group, world, status) {
  const name = status === ATTACK ? ATTACK : WORT.bef[auftragVon(group)];
  if (!group.q.length) return name;
  if (group.q.length === 1 && (group.q[0].b || isField(world))) return name + ', danach ' + queuedOrder(group.q[0]);
  return name + ', dann ' + group.q.length + ' weitere';
}

const shortOrder = { halten: 'Halt', vor: 'Vor', sturm: 'Sturm', zurueck: 'Zurück' };

// A friendly screen only stops a pursuit if the company has no route around it.
function fieldMarch(group, compact) {
  const attack = group.bef === 'vor' || group.bef === 'sturm';
  const screened = group.st === 1 && attack && group.err && group.fd < T.SICHT && stark(group) && !group.opening;
  if (group.st === 2 || screened) return 'Blockiert';
  const next = group.q[0]?.bef;
  if (compact && next) {
    // Compact cards have room for one short pair, or the next order alone.
    if (group.bef === 'halten' && group.fest && group.ziel && next === 'vor') return 'Linie→Vor';
    if (group.fest && group.q[0].fest) return 'Linie +' + group.q.length;
    const current = shortOrder[group.bef], follow = shortOrder[next];
    return (current.length + follow.length <= 8 ? current : '') + '→' + follow;
  }
  if (group.bef === 'halten' && group.fest) return compact || next ? 'Aufstellen' : 'Aufstellen und halten';
  return attack ? WORT.kurz[group.bef] : gross(WORT.ph.marsch);
}

function nextOrder(groups) {
  const first = groups[0].q[0]?.bef;
  if (first && groups.every(v => v.q[0]?.bef === first)) return 'Danach ' + WORT.kurz[first];
  let queued = 0;
  for (const v of groups) if (v.q.length) queued++;
  return queued ? queued + ' mit Folgeauftrag' : '';
}

export function abschnitt(V, kurz, world) {
  if (wartet(V)) return WORT.wart;
  if (isField(world) && V.ph === 'marsch') return fieldMarch(V, kurz);
  if (world && V.ph === 'steht') {
    const activity = standingActivity(world, V);
    if (activity) return activity;
    const next = V.q[0];
    if (!V.oben && next?.assembly && next.arrived != null) return 'Wartet';
    const grund = hindernis(world, V);
    if (grund) return grund[kurz ? 1 : 0];
  }
  return zurueck(V) ? (kurz ? WORT.kurz : WORT.bef).zurueck : gross(WORT.ph[V.ph] || '');
}
const gebeugt = s => s === 'weicht' || s === 'flieht', titel = V => `${WORT.name} ${V.nr}`;
// Breite für ein Glied weniger (um = −1) oder mehr (um = 1). 0 = geht nicht weiter
export function rotten(V, um) { const n = V.n, W = min(V.W, n), r = glieder(n, W), eng = min(T.BREIT[0], n); for (let k = r + um; k >= 1 && k <= n; k += um) { const b = ceil(n / k); if (b < eng) return 0; if (b !== W && glieder(n, b) === k) return min(b, T.HOECHST); } return 0; }

const gebundenHint = 16; // Höchstabstand in Kacheln für den 1-Klick-Knopf „Ablösen“
export const wendeBereit = (w, V) => !!(V.finteT && w.t - V.finteT <= 85 && hypot(V.mx - V.finteX, V.mz - V.finteZ) >= 3.5 && V.ph !== 'gedraenge');
export function abloeseZiel(w, L) {
  if (!w?.vb?.length || !L?.length) return null;
  const frisch = L.filter(V => V && V.g === 'fuss' && V.ph !== 'gedraenge' && V.ph !== 'flieht' && V.ph !== 'weicht' && V.ph !== 'sammelt' && !V.oben && !V.wart && !wankt(V) && V.mo >= 50);
  if (!frisch.length) return null;
  const gewaehlt = new Set(L.map(V => V.id)), pl = frisch[0].pl;
  let best = null, bestMo = Infinity, bestMue = -1, bestDist = Infinity;
  for (const F of w.vb) {
    if (F.pl !== pl || gewaehlt.has(F.id) || !abloesbar(F)) continue;
    if (!(F.mue >= 45 || F.n < F.n0 * 0.75 || F.mo < 55)) continue;
    let d = Infinity;
    for (const V of frisch) d = min(d, hypot(V.mx - F.mx, V.mz - F.mz));
    if (d > gebundenHint) continue;
    if (F.mo < bestMo || (F.mo === bestMo && F.mue > bestMue) || (F.mo === bestMo && F.mue === bestMue && d < bestDist)) {
      best = F; bestMo = F.mo; bestMue = F.mue; bestDist = d;
    }
  }
  return best;
}
function pavisierMehrheit(w, V) {
  let pav = 0, total = 0;
  for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm) { total++; if (UNITS[u.u]?.setzschild) pav++; } }
  return total > 0 && pav * 2 > total;
}

export class Verbaende {
  constructor(H) {
    this.H = H; this.el = h('.vb-karten', { role: 'group', 'aria-label': WORT.name, hidden: true }); this.page = 0;
    this.pages = h('.vb-pages', { role: 'group', 'aria-label': WORT.name, hidden: true });
    H.unten.prepend(this.el, this.pages); this.rufe = new Map(); this._schubT = new Map(); this.zuletzt = [0, 0];
    H.hoer('verband', e => this.ereignis(e)); H.hoer('cmd', c => { this.tick(); if ((c.t === 'order' || c.t === 'verband') && !c.quiet) H.wahl?.tick?.(); }); /* auch nach einem Rechtsklick leuchtet sofort der Knopf, der jetzt gilt */ H.game.on('sel', () => { if (H.w) this.tick(true); });
  }
  neu() { this.page = 0; this.zuletzt = [0, 0]; this.rufe.clear(); this._schubT.clear(); this.tick(); }
  abloeseZiel(L = this.ganz()) { return abloeseZiel(this.H.w, L); }
  get liste() { const { w, me } = this.H; return w.vb.filter(V => V.pl === me && deploymentSize(w, V) > 0).sort((a, b) => a.nr - b.nr); }

  // ---------- Auswahl ----------
  // Zwischenspeicher: gilt, solange Auswahl, Takt und Verbände dieselben sind
  ganz() {
    const { w, game } = this.H, ids = game.sel.units, G = this._g; if (!w || !w.vb.length || !ids.length) return []; if (G && G.ids === ids && G.t === w.t && G.n === w.vb.length && G.id === w.nid) return G.L;
    const Z = new Map(); for (const id of ids) { const u = w.unit(id); if (u?.vb && u.pl === this.H.me) Z.set(u.vb, (Z.get(u.vb) || 0) + 1); } const L = []; for (const [id, n] of Z) { const V = verband(w, id); if (V && n >= leute(w, V).length) L.push(V); } L.sort((a, b) => a.nr - b.nr);
    this._g = { ids, t: w.t, n: w.vb.length, id: w.nid, L }; return L;
  }
  schluessel() { const L = this.ganz(); return L.length ? '|vb' + L.map(V => V.id) : ''; }
  lose(L = this.ganz()) { const { w, game } = this.H, S = new Set(L.map(V => V.id)); return game.soldiers.filter(id => !S.has(w.unit(id).vb)); }
  waehle(V, dazu) { const { game, w } = this.H; game.select(leute(w, V).map(u => u.id), { add: dazu }); }
  hin(V) { if (this.H.heer?.feld) focusTroops(this.H, leute(this.H.w, V)); else this.H.game.focus(V.mx, V.mz); }

  // ---------- Karten ----------
  changePage(index) {
    this.page = index;
    this.zuletzt = [0, 0];
    this.tick();
  }
  showPages(list, selected, follow) {
    const narrow = this.H.el.classList.contains('bp-da') || this.H.el.classList.contains('bp-weit');
    this.capacity = narrow ? 18 : PAGE_SIZE;
    const pages = Math.ceil(list.length / this.capacity);
    zeig(this.pages, pages > 1);
    cls(this.el, 'paged', pages > 1);
    if (pages <= 1) { this.page = 0; return; }
    sty(this.el, '--vb-columns', this.capacity / 2);
    this.page = Math.min(this.page, pages - 1);
    if (follow && selected.size) {
      const first = this.page * this.capacity;
      if (!list.slice(first, first + this.capacity).some(v => selected.has(v.id))) {
        const picked = list.findIndex(v => selected.has(v.id));
        if (picked >= 0) this.page = Math.floor(picked / this.capacity);
      }
    }
    const indices = Array.from({ length: pages }, (_, index) => index);
    liste(this.pages, indices, i => i,
      i => h('button.vb-page', { ui: 'vb-page:' + i, click: () => this.changePage(i) }),
      (button, index) => {
        const group = list.slice(index * this.capacity, (index + 1) * this.capacity);
        const label = group.length === 1 ? group[0].nr : group[0].nr + '–' + group.at(-1).nr;
        txt(button, label);
        att(button, 'aria-label', WORT.name + ' ' + label);
        att(button, 'aria-current', index === this.page ? 'page' : null);
        cls(button, 'picked', group.some(v => selected.has(v.id)));
        cls(button, 'danger', group.some(v => gebeugt(stufe(v))));
      });
  }
  tick(follow = false) {
    const { H } = this, { w } = H; if (!w) return;
    const L = this.liste, S = new Set(this.ganz().map(V => V.id)), t = jetzt();
    this.showPages(L, S, follow === true);
    zeig(this.el, L.length > 0); sty(this.el, '--team', H.farbe(H.me)); cls(H.el, 'mit-vb', L.length > 0);
    let index = 0;
    if (L.length || this.el.firstChild) liste(this.el, L, V => V.id, V => this.karte(V.id), (e, V) => {
      const visible = Math.floor(index++ / this.capacity) === this.page;
      zeig(e, visible);
      if (visible) e.stell(V, S.has(V.id), t, L.length > VOLL);
    });
    cls(this.el, 'eng', L.length > VOLL); cls(H.el, 'vb-zwei', L.length > REIHE); if (H.wahl.offen && H.wahl.vbk !== undefined && H.wahl.vbk !== this.schluessel()) H.wahl.sel();
  }
  karte(id) {
    const { H } = this, V0 = () => verband(H.w, id), nr = h('b.vb-nr'), g = h('span.bi'), n = h('b.zahl.vb-n'), soll = h('small.zahl'), f = h('span.bi.vb-f'), b = h('span.bi.vb-b'), mo = h('i.vb-mo', h('i'), [M.wankt, M.weichen, M.flucht].map(v => h('u', { style: { left: v + '%' } }))), at = h('i.vb-at', h('i')), wort = h('b'), ph = h('span');
    const e = h('button.vb', { ui: 'vb:' + id, tip: () => { const V = V0(); return V && this.tip(V); }, click: ev => { const V = V0(), t = jetzt(); if (!V) return; if (!ev.shiftKey && this.zuletzt[1] === id && t - this.zuletzt[0] < DOPPELT) this.hin(V); this.zuletzt = [t, id]; this.waehle(V, ev.shiftKey); } }, h('span.vb-k', nr, h('span.vb-g', g, f), n, soll, b), mo, at, h('span.vb-w', wort, ph));
    e.stell = (V, an, t, eng) => {
      const s = stufe(V), X = {}; let typ = '', k = 0; for (const i of V.ids) { const u = H.w.unit(i); if (u?.vb === id && u.hp > 0) { X[u.u] = (X[u.u] || 0) + 1; if (X[u.u] > k) { k = X[u.u]; typ = u.u; } } }
      const R = this.rufe.get(id); if (R && t - R.t > ANTWORT && ((R.txt === WORT.ruf.loest && (V.st === 2 || !(V.disengage || V.los))) || (R.txt === WORT.ruf.bleibt && H.w.t - V.kt > T.LOESEN))) R.t = -SCHLAG; // gilt nicht mehr: Eigene Leute versperren den Weg, oder es ist schon los oder wieder fest
      const ruf = R && t - R.t < SCHLAG ? (eng && R.kurz || R.txt) : '';
      const ursache = s === 'fest' ? '' : warum(H.w, V), grund = GRUND[ursache] || null, wende = !ruf && !gebeugt(s) && wendeBereit(H.w, V), status = ruf || gebeugt(s) ? '' : grund ? (eng && SCHMAL.grund[ursache]) || grund[1] : wende ? 'Wende bereit' : (eng && V.ph !== 'marsch' && SCHMAL.ph[V.ph]) || abschnitt(V, 1, H.w); // wer wankt, sagt lieber warum als wo
      const strength = deploymentSize(H.w, V);
      txt(nr, V.nr); bild(g, typ || V.g, 24); txt(n, strength); txt(soll, '/' + V.n0); bild(b, activeIcon(V, status) || (zurueck(V) ? BEF.zurueck : V.ph === 'gedraenge' ? PH.gedraenge : unterwegs(V) ? PH.marsch : BEF[auftragVon(V)]), 18); zeig(f, V.g === 'schuetzen' && V.feuer !== 1); bild(f, 'vb:feuer' + V.feuer, 15);
      sty(mo.firstChild, '--w', kl(V.mo / 100, 0, 1).toFixed(3)); sty(at.firstChild, '--w', kl(V.mue / 100, 0, 1).toFixed(3)); for (const q of STUFEN) cls(e, 's-' + q, q === s); cls(e, 'an', an); att(e, 'aria-pressed', String(an));
      if (R && !ruf) this.rufe.delete(id); txt(wort, ruf || (eng && grund && s === 'wankt' ? status || grund[1] : gross(WORT.stufe[s]))); txt(ph, status); cls(e, 'ruft', !!ruf);
      const order = isField(H.w) && !gebeugt(s) ? ', ' + orderText(V, H.w, status) : status ? ', ' + status : '';
      att(e, 'aria-label', `${titel(V)}, ${WORT.g[V.g]}, ${strength} von ${V.n0}, ${WORT.stufe[s]}${order}`);
    }; return e;
  }
  tip(V) {
    const { w } = this.H, s = stufe(V), G = gruppen(w, V.ids), status = abschnitt(V, false, w);
    const wende = wendeBereit(w, V);
    const myY = typeof w.hAt === 'function' ? w.hAt(V.mx, V.mz) : 0;
    let foeVb = V.geg ? verband(w, V.geg) : null;
    if (!foeVb && w.vb) {
      let bd = 20;
      for (const Q of w.vb) { if (!w.foe(V.pl, Q.pl) || !Q.n) continue; const d = hypot(Q.mx - V.mx, Q.mz - V.mz); if (d <= bd) { bd = d; foeVb = Q; } }
    }
    const foeY = foeVb && typeof w.hAt === 'function' ? w.hAt(foeVb.mx, foeVb.mz) : myY;
    let gelaende = '';
    if (foeVb && foeY - myY >= 0.55) gelaende = 'Bergauf im Kampf';
    else if ((foeVb && myY - foeY >= 0.55) || (isField(w) && myY >= 2.2)) gelaende = `Höhenvorteil (+${round((T.HOEHE.oben - 1) * 100)} %)`;
    const tx = Math.floor(V.mx), tz = Math.floor(V.mz), ter = w.map?.ter && tx >= 0 && tz >= 0 && tx < w.N && tz < w.N ? w.map.ter[tz * w.N + tx] : -1;
    const deckung = (V.ph === 'steht' || V.ph === 'sammelt') && pavisierMehrheit(w, V) ? 'Setzschild steht'
      : ter === TER.FOREST && V.g !== 'reiter' ? 'Waldschutz / Hinterhalt' : '';
    const eis = w.mission?.battlefield === 'frozen' && ter === TER.SAND ? 'Eisfläche' : '';
    return [kopf(titel(V), { rechts: h('span.tr.leise', WORT.g[V.g]) }), G.map(q => zeile(art(w, q.u).n, q.ids.length)), zeile('Stärke', `${deploymentSize(w, V)} von ${V.n0}`), zeile('Moral', `${round(V.mo)}, ${WORT.stufe[s]}`), s !== 'fest' && GRUND[warum(w, V)] && zeile('Ursache', GRUND[warum(w, V)][0]), zeile('Müdigkeit', round(V.mue)), zeile('Befehl', orderText(V, w, status)), zeile('Abschnitt', status), wende && zeile('Wendestoß', 'Wende bereit (+40 % Wucht)'), gelaende && zeile('Gelände', gelaende), deckung && zeile('Deckung', deckung), eis && zeile('Boden', eis), wartet(V) && h('p', WORT.wartD), V.g === 'schuetzen' && zeile('Schützen', WORT.feuer[V.feuer]), zeile('Nach dem Sieg', WORT.verf[V.verf]), status === 'Blockiert' && V.g === 'fuss' && T.WECHSEL && fuss('Eigene Leute fechten davor. Rechtsklick auf sie: Dieses Fähnlein löst sie ab.'),
      fuss(`Unter ${M.wankt} wankt es, unter ${M.weichen} weicht es, unter ${M.flucht} flieht es.`), fuss('Doppelklick springt hin. Mit Umschalttaste kommt es zur Auswahl dazu.')];
  }
  // Nur was eine Antwort verlangt, blitzt: rot für Not, golden für einen gelungenen Stoß
  ereignis(e) {
    const { me } = this.H, R = WORT.ruf, not = (id, t) => this.blitz(id, t, 'not', SCHMAL.ruf[e.was]);
    if (e.was === 'flankenstoss') {
      // moral.stoss meldet das getroffene Fähnlein. Der Angreifer steht in geg.
      const hinten = e.seite === 2;
      if (e.pl === me) this.blitz(e.id, hinten ? R.ruecken : R.flanke, 'not', hinten ? 'Rücken!' : 'Flanke!');
      else this.blitz(e.geg, hinten ? 'Stoß in den Rücken!' : R.stoss, 'gut', hinten ? 'Rücken ✓' : 'Flanke ✓');
      return;
    }
    if (e.was === 'scheinflucht') { if (e.pl === me) this.blitz(e.id, R.scheinflucht, 'gut', 'Wende +40%'); return; }
    if (e.was === 'hinterhalt') { if (e.pl === me) this.blitz(e.id, R.hinterhalt, 'gut', 'Hinterhalt!'); return; }
    if (e.was === 'abgeprallt') {
      if (e.pl !== me && e.geg && verband(this.H.w, e.geg)?.pl === me) this.blitz(e.geg, R.abgewehrt, 'gut', 'Abgewehrt!');
      return;
    }
    if (e.was === 'schub') {
      if (e.pl !== me) return;
      const now = jetzt();
      if (now - (this._schubT.get(e.id) || 0) < 4000) return;
      this._schubT.set(e.id, now);
      this.blitz(e.id, R.schub, 'gut', 'Drückt vor!');
      return;
    }
    if (e.pl === me && e.was === 'befehl') { const V = verband(this.H.w, e.id); if (V?.fest && V.bef === 'halten' && V.ziel && !V.disengage && this.H.w.t - V.kt <= T.LOESEN && hypot(V.zx - V.x, V.zz - V.z) <= T.SCHWENK.nah) this.blitz(e.id, R.bleibt, 'not', 'Bleibt!'); return; } // Eine Front, im Gedränge dicht am eigenen Platz gezogen, löst das Fähnlein nicht vom Feind. Ohne ein Wort sah das wie ein verschluckter Befehl aus
    if (e.pl !== me) return; if (e.was === 'toroffen' || e.was === 'wieder' || e.was === 'loest') this.blitz(e.id, R[e.was], 'gut', SCHMAL.ruf[e.was]); else if (e.was === 'gebunden') not(e.id, R.gebunden); else if (e.was === 'verstaerkt') this.blitz(e.id, R.verstaerkt, 'gut', `+${e.n}`); else if (e.was === 'banner' || e.was === 'schrecken' || e.was === 'flieht') not(e.id, R[e.was]); else if (e.was === 'weicht') { const V = verband(this.H.w, e.id); if (V && stufe(V) === 'weicht') not(e.id, R.weicht); }
  }
  blitz(id, t, art, kurz) { const V = verband(this.H.w, id); if (!V || V.pl !== this.H.me) return; this.rufe.set(id, { t: jetzt(), txt: t, kurz }); this.tick(); const e = this.el.querySelector(`[data-ui="vb:${id}"]`); if (!e) return; e.classList.remove('not', 'gut'); void e.offsetWidth; e.classList.add(art); }

  // ---------- Befehle ----------
  // Antwort in Klartext: Weigert sich nur ein Teil, sagt game.cmd den Grund trotzdem
  sende(o, x = {}, L = this.ganz()) { return L.length ? this.H.game.cmd({ t: 'verband', o, vb: L.map(V => V.id), ...x }) : { ok: false }; }
  // Mittelpunkt der aktuellen Auswahl (Fähnlein + lose Einheiten), nie veraltete Feindkoordinaten
  auswahlMitte(L, ids) {
    const { w } = this.H; let sx = 0, sz = 0, n = 0;
    for (const V of L) { sx += V.mx; sz += V.mz; n++; }
    for (const id of ids) { const u = w.unit(id); if (u && u.hp > 0) { sx += u.x; sz += u.z; n++; } }
    return n ? [sx / n, sz / n] : [L[0]?.mx || 0, L[0]?.mz || 0];
  }
  // Echtes Sturmziel nahe der Auswahlmitte: nächstes Tor, zugewandte Vorderwand und nächste feindliche Einheit
  sturmZiel(cx, cz, weit) {
    const { w, me } = this.H, N = w.N;
    let feind = null, fd = Infinity;
    for (const u of w.units) {
      if (!u.mil || u.hp <= 0 || u.rm || u.under || u.inside || !w.foe(me, u.pl)) continue;
      const d = hypot(u.x - cx, u.z - cz);
      if (d < fd) { fd = d; feind = u; }
    }
    let tor = null, td = Infinity;
    for (const b of w.blds) {
      if (!b.gate || b.gone || b.prog < 1 || b.gate.br || !w.foe(me, b.pl)) continue;
      const d = hypot(b.cx - cx, b.cz - cz);
      if (d < td && d <= weit) { td = d; tor = b; }
    }
    let mauerDeck = null, mdd = Infinity, mauer = null, md = Infinity;
    for (let i = 0; i < w.wk.length; i++) {
      if (!w.wk[i] || !w.foe(me, w.wown[i])) continue;
      const x = i % N, z = (i / N) | 0, d = hypot(x + 0.5 - cx, z + 0.5 - cz);
      if (d > weit) continue;
      if (d < md) { md = d; mauer = [x, z]; }
      if (d < mdd && w.nav.deck[i] > NO_DECK) { mdd = d; mauerDeck = [x, z]; }
    }
    let ziel = null;
    if (feind && fd <= weit && fd <= Math.min(td, md) + 6) ziel = [feind.x, feind.z];
    else if (tor && td <= md + 6) ziel = [tor.cx, tor.cz];
    else if (mauerDeck) ziel = [mauerDeck[0] + 0.5, mauerDeck[1] + 0.5];
    else if (mauer) ziel = [mauer[0] + 0.5, mauer[1] + 0.5];
    else if (feind) ziel = [feind.x, feind.z];
    return { feind, tor, mauerDeck, mauer, ziel };
  }
  mauerQuer([x, z]) {
    const { w } = this.H, i = z * w.N + x;
    const ns = (w.wk[i - w.N] ? 1 : 0) + (w.wk[i + w.N] ? 1 : 0);
    const ew = (w.wk[i - 1] ? 1 : 0) + (w.wk[i + 1] ? 1 : 0);
    return ns > ew ? [0, 1] : [1, 0];
  }
  mauerLeiter(tx, tz, sonst, belegt = null, fromNode = -1) {
    const { w, me } = this.H, N = w.N;
    tx = round(tx); tz = round(tz);
    const frei = (x, z) => {
      if (!w.inside(x, z)) return false;
      const i = z * N + x;
      if (!(w.wk[i] && w.foe(me, w.wown[i]) && w.nav.deck[i] > NO_DECK) || (belegt && belegt.has(i))) return false;
      if (fromNode >= 0) {
        const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => w.inside(x + a, z + b) && w.nav.reach(fromNode, (z + b) * N + (x + a), me));
        if (!adj) return false;
      }
      return true;
    };
    for (let r = 0; r <= 4; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = tx + dx, z = tz + dz;
        if (frei(x, z)) { if (belegt) belegt.add(z * N + x); return [x, z]; }
      }
    }
    return sonst;
  }
  abstandVor(cx, cz, tx, tz, d) {
    const { w } = this.H, l = hypot(cx - tx, cz - tz) || 1, k = min(d, l) / l;
    return { x: Math.max(1, Math.min(w.N - 2, tx + (cx - tx) * k)), z: Math.max(1, Math.min(w.N - 2, tz + (cz - tz) * k)) };
  }
  // Lose Leute in derselben Auswahl machen sinngemäß mit
  auftrag(bef, ev, gesehen) { // gesehen: Dass ein Feind in Reichweite ist, steht schon fest
    const { game, w } = this.H, L = this.ganz(), q = ev?.shiftKey ? 1 : undefined, A = L[0]; if (!A) return;
    const SW = T.STURM_WEITER, weit = SW && (SW.feld || !feldschlacht(w)) ? SW.weit : T.SICHT;
    if (bef === 'sturm' && !q && !gesehen && !L.some(V => this.feindNah(V, weit))) { game.toast(WORT.nein.sicht, 1); game.play('deny'); return; } // STURM_WEITER: vor einer Burg reicht ein Feind im weiten Umkreis, das Fähnlein geht ihn von selbst an
    const loose = this.lose(L), banners = [], ids = [];
    for (const id of loose) {
      const u = w.unit(id);
      const folgt = u.u === 'banner' ? bef === 'zurueck' || bef === 'sturm' : bef === 'zurueck' && feldherr(w, u);
      if (q && !u.vb && folgt) banners.push(id);
      else ids.push(id);
    }
    if (bef === 'sturm') {
      const [cx, cz] = this.auswahlMitte(L, ids), Z = this.sturmZiel(cx, cz, weit);
      const ladders = [], rams = [], belfries = [], sappers = [], rest = [];
      for (const id of ids) {
        const t = w.unit(id)?.u;
        if (t === 'ladder') ladders.push(id);
        else if (t === 'ram') rams.push(id);
        else if (t === 'belfry') belfries.push(id);
        else if (t === 'sapper') sappers.push(id);
        else rest.push(id);
      }
      const koord = (ladders.length || rams.length || belfries.length || sappers.length) && (Z.tor || Z.mauerDeck || Z.mauer);
      if (koord) {
        const wand = Z.mauerDeck || Z.mauer;
        const abschnitt = (ladders.length || belfries.length) && Z.mauerDeck ? [Z.mauerDeck[0] + 0.5, Z.mauerDeck[1] + 0.5]
          : rams.length && Z.tor ? [Z.tor.cx, Z.tor.cz]
          : wand ? [wand[0] + 0.5, wand[1] + 0.5]
          : [Z.tor.cx, Z.tor.cz];
        const nah = L.filter(V => V.g !== 'schuetzen'), fern = L.filter(V => V.g === 'schuetzen');
        let ok = false;
        if (nah.length) ok = this.sende('sturm', { q, x: abschnitt[0], z: abschnitt[1], ...(banners.length ? { ids: banners } : {}) }, nah).ok || ok;
        if (fern.length) {
          const deckung = this.abstandVor(cx, cz, abschnitt[0], abschnitt[1], 13);
          ok = this.sende('vor', { q, x: deckung.x, z: deckung.z, ...(!nah.length && banners.length ? { ids: banners } : {}) }, fern).ok || ok;
        }
        const mit = L.map(V => V.id);
        if (ladders.length && Z.mauerDeck) {
          const [mx, mz] = this.mauerQuer(Z.mauerDeck), belegt = new Set();
          const u0 = w.unit(ladders[0]), fromNode = u0 ? w.nav.nearest(u0.x, u0.z, this.H.me, -1, 4) : -1;
          ladders.forEach((id, i) => {
            const k = i % 2 ? (i + 1) / 2 : -i / 2;
            const p = this.mauerLeiter(Z.mauerDeck[0] + mx * k * 2, Z.mauerDeck[1] + mz * k * 2, Z.mauerDeck, belegt, fromNode);
            game.cmd({ t: 'order', ids: [id], o: 'ladder', w: p, q, quiet: true, mit });
          });
        }
        if (rams.length) {
          const zielCmd = Z.tor ? { o: 'att', b: Z.tor.id } : { o: 'att', w: wand };
          game.cmd({ t: 'order', ids: rams, ...zielCmd, q, quiet: true, mit });
        }
        if (belfries.length && Z.mauerDeck) game.cmd({ t: 'order', ids: belfries, o: 'dock', w: Z.mauerDeck, q, quiet: true, mit });
        if (sappers.length) {
          const zielCmd = wand ? { o: 'tunnel', w: wand } : { o: 'tunnel', b: Z.tor.id };
          game.cmd({ t: 'order', ids: sappers, ...zielCmd, q, quiet: true, mit });
        }
        if (ok && rest.length) game.cmd({ t: 'order', ids: rest, o: 'amove', x: abschnitt[0], z: abschnitt[1], q, quiet: true, mit });
        this.tick();
        if (ok) this.H.wahl?.tick();
        return;
      }
      const r = this.sende(bef, banners.length ? { q, ids: banners } : { q }, L);
      const ziel = Z.ziel || (A.fd < 99 ? [A.fx, A.fz] : null);
      if (r.ok && ids.length && ziel) game.cmd({ t: 'order', ids, q, quiet: true, mit: L.map(V => V.id), o: 'amove', x: ziel[0], z: ziel[1] });
      this.tick();
      if (r.ok) this.H.wahl?.tick();
      return;
    }
    const r = this.sende(bef, banners.length ? { q, ids: banners } : { q }, L);
    if (r.ok && ids.length) game.cmd({ t: 'order', ids, q, quiet: true, mit: L.map(V => V.id), ...(bef === 'halten' ? { o: 'stop' } : { o: 'move', x: A.zx, z: A.zz }) }); this.tick();
    if (r.ok) this.H.wahl?.tick(); // auch in der Pause leuchtet sofort der Knopf, der jetzt gilt
  }
  // Lose Leute, zum Beispiel gleich nach Beginn der Schlacht: Stürmen und Zurück gibt es auch für sie (Knöpfe in hud-wahl.js), wenn sich aus ihnen ein Fähnlein bilden lässt
  loseGeht() { const { game, w } = this.H; return !!T.AUTO && !T.EINZELN?.includes(w.mission?.id) && !this.ganz().length && this.kannBilden(game.soldiers); }
  auftragLose(bef, ev) {
    const { game, w } = this.H, ids = game.soldiers.slice(), frei = ids.filter(id => this.canDetach(w.unit(id))), SW = T.STURM_WEITER, weit = SW && (SW.feld || !feldschlacht(w)) ? SW.weit : T.SICHT;
    if (bef === 'sturm' && !this.haufen(frei).some(P => this.feindNah(P, weit))) { game.toast(WORT.nein.sicht, 1); game.play('deny'); return; } // erst prüfen, dann bilden: Eine Absage ändert nichts. Gemessen wird, wo die Fähnlein stünden, nicht am Burgherrn oder an einem, der vorausläuft
    const r = game.cmd({ t: 'verband', o: 'bilden', ids: frei, quiet: true }); if (!r.ok) { game.toast(r.why, 2); game.play('deny'); return; }
    game.select(ids, { einzeln: true }); this.auftrag(bef, ev, true);
  }
  // Mitten der Fähnlein, die sich aus diesen Leuten bilden würden, eingeteilt wie in js/sim/verband.js
  haufen(ids) {
    const { w, me } = this.H, G = {}; for (const id of ids) { const u = w.unit(id); (G[gattung(u)] ||= []).push(u); }
    return Object.entries(G).filter(([, A]) => A.length >= T.MIN).flatMap(([g, A]) => haufen(A, g).L.map(L => ({ pl: me, x: L.reduce((a, u) => a + u.x, 0) / L.length, z: L.reduce((a, u) => a + u.z, 0) / L.length })));
  }
  feindNah(V, weit = T.SICHT) { const { w } = this.H; return w.units.some(u => u.mil && u.hp > 0 && !u.rm && w.foe(V.pl, u.pl) && hypot(u.x - V.x, u.z - V.z) < weit); }
  schalte(o, werte, f) { const L = this.ganz().filter(f || (() => true)); if (!L.length) return; const v = werte[(werte.indexOf(L[0][o === 'verfolgen' ? 'verf' : o === 'reihe' ? 'dicht' : 'feuer']) + 1) % werte.length]; this.sende(o, { v }, L); this.tick(); if (o === 'feuer') this.H.wahl.tick(); }
  gestalt(um) { for (const V of this.ganz()) { const v = rotten(V, um); if (v) this.sende('breite', { v }, [V]); } this.tick(); }

  // ---------- Auswahlfeld ----------
  // Name, Zeile darunter und Zustand links. false = keine ganzen Fähnlein, dann schreibt hud-wahl.js selbst
  links(name, unter, zu) {
    const L = this.ganz(), n = this.H.game.sel.units.length; if (!L.length) return n === 1 && this.einer(name, unter, zu); const V = L[0], st = L.map(stufe), arg = STUFEN.findLast(s => st.includes(s)), k = L.reduce((a, q) => a + deploymentSize(this.H.w, q), 0);
    if (L.length === 1 && k === n) {
      txt(name, titel(V)); txt(unter, `${k} von ${V.n0}, ${WORT.g[V.g]}`);
      let status = gebeugt(arg) ? gross(WORT.stufe[arg]) : abschnitt(V, false, this.H.w);
      let icon = activeIcon(V, status) || phaseIcon(V, this.H.w), signal = arg === 'fest' ? 0 : arg === 'wankt' ? 2 : 3;
      let detail = V.q.length ? `Danach ${V.q.length === 1 ? queuedOrder(V.q[0]) : V.q.length + ' weitere Befehle'}` : '';
      if (V.g === 'schuetzen' && !detail && !gebeugt(arg) && V.ph !== 'weicht') {
        const target = visibleArcherTarget(this.H.w, this.H.game.stage, V);
        detail = WORT.feuer[V.feuer];
        if (target && V.ph !== 'gedraenge' && !wartet(V)) {
          status = `Ziel · ${art(this.H.w, target.u).n}`;
          icon = 'angriff';
          if (blockedShot(this.H.w, V, target)) { signal = 2; icon = 'warnung'; detail = status; status = 'Schussbahn blockiert'; }
        }
      }
      zu.stell(signal, icon, status, detail);
      return true;
    }
    const X = {}, D = {}; for (const q of L) { const a = abschnitt(q, false, this.H.w); X[a] = (X[a] || 0) + 1; D[a] = Math.max(D[a] || 0, DRINGEND[q.ph] || 0); } txt(name, `${n} Kämpfer`); txt(unter, `${L.length} ${WORT.name}${k < n ? `, ${n - k} einzeln` : ''}`); const S = Object.entries(X).sort((a, b) => D[b[0]] - D[a[0]] || b[1] - a[1]);
    const field = isField(this.H.w);
    const detail = field ? nextOrder(L) : '';
    const mixed = field && L.some(q => q.bef !== V.bef);
    const icon = X[ATTACK] || L.some(q => q.ph === 'gedraenge') ? PH.gedraenge : mixed ? 'heer' : L.every(unterwegs) ? PH.marsch : BEF[auftragVon(V)];
    zu.stell(arg === 'fest' ? 0 : arg === 'wankt' ? 2 : 3, icon,
      S.length === 1 ? S[0][0] : S.slice(0, X[CLOSING_RANKS] ? 3 : 2).map(([a, z]) => `${z} × ${a}`).join(', ') + weitere(S.slice(X[CLOSING_RANKS] ? 3 : 2)), detail);
    return true;
  }
  // Ein Mann allein gewählt, der im Glied steht: Er tut, was sein Fähnlein tut
  einer(name, unter, zu) { const { w, game } = this.H, u = w.unit(game.sel.units[0]), V = u && !u.o && verband(w, u.vb); if (!V) return false; txt(name, art(w, u.u).n); txt(unter, titel(V)); zu.stell(gebeugt(stufe(V)) ? 3 : 0, phaseIcon(V, w), abschnitt(V, false, w)); return true; }
  // Fremdes Fähnlein: nur, was man ihm ansieht
  fremd(u) { const V = verband(this.H.w, u.vb), s = V && stufe(V); return V ? (gebeugt(s) ? gross(WORT.stufe[s]) : `${abschnitt(V)}, ${WORT.stufe[s]}`) : ''; }
  // Mitte, nur bei einem einzelnen Fähnlein: Moral mit ihren Marken und Müdigkeit, beides mit Namen
  werte(T2) {
    const L = this.ganz(), id = L[0]?.id; if (L.length !== 1 || L[0].n !== this.H.game.sel.units.length) return null; const zeile1 = (t, c, marken) => { const b = h('i.' + c, h('i'), marken.map(v => h('u', { style: { left: v + '%' } }))), z = h('b.zahl'), w = h('span'); return { e: h('.vb-z', h('span.leise', t), b, z, w), b, z, w }; }, mo = zeile1('Moral', 'vb-mo', [M.wankt, M.weichen, M.flucht]), mu = zeile1('Müdigkeit', 'vb-at', []), e = h('.vb-werte', mo.e, mu.e);
    T2.push(() => { const V = verband(this.H.w, id); if (!V) return; const s = stufe(V); sty(mo.b.firstChild, '--w', kl(V.mo / 100, 0, 1).toFixed(3)); txt(mo.z, round(V.mo)); txt(mo.w, WORT.stufe[s]); sty(mu.b.firstChild, '--w', kl(V.mue / 100, 0, 1).toFixed(3)); txt(mu.z, round(V.mue)); for (const q of STUFEN) cls(e, 's-' + q, q === s); }); return e;
  }
  tat(n, b, o) { return h('button.knopf.klein.tat', { ui: o.ui, click: o.click, 'aria-label': n, tip: () => [kopf(n), h('p', o.d)] }, I(b, 18), h('span', n)); }
  // Rechtes Feld: vier Befehle mit Wort, darunter Schalter als Bild, unten Ordnen. mehr = Sonderaufträge der Leute (Graben, Leiter …), merk = Knopf für die Zifferntaste. Entlassen geht erst nach dem Auflösen
  tafel(Tk, L, mehr, merk) {
    const { game } = this.H, K = WORT.kurz, schuetzen = V => V.g === 'schuetzen', dicht = () => +this.ganz().every(V => V.dicht), erster = f => this.ganz().find(f || (() => true)), G = [];
    const haupt = (ui, bef, b, code, f) => { const e = h('button.knopf.klein.vb-h', { ui: 'cmd:' + ui, 'aria-label': K[bef], click: f, tip: () => [kopf(WORT.bef[bef], { taste: taste(code) }), h('p', WORT.befD[bef]), fuss('Mit Umschalttaste: erst nach dem laufenden Befehl.')] }, I(b, 22), h('span', K[bef]), kbd(code)); G.push([e, () => (game.mode?.k === 'order' && game.mode.o === 'amove' ? bef === 'vor' : this.ganz().every(V => (bef === 'zurueck' ? zurueck(V) : auftragVon(V) === bef && !unterwegs(V) && !zurueck(V) && !gebeugt(stufe(V))))), () => cls(e, 'matt', this.ganz().every(V => V.ph === 'flieht' || ((bef === 'vor' || bef === 'sturm') && wankt(V))))]); return e; };
    const klein = (ui, b, code, t, d, f, an, aus) => { const i = h('span.bi'), e = h('button.knopf.bild.klein.bef', { ui: 'cmd:' + ui, click: ev => { if (e.getAttribute('aria-disabled')) return; f(ev); }, tip: () => [kopf(t(), { taste: code && taste(code) }), h('p', d())] }, i, code && kbd(code)); G.push([e, an, () => { bild(i, b(), 22); att(e, 'aria-label', t()); if (aus) att(e, 'aria-disabled', aus() ? 'true' : null); }]); return e; }, B = WORT.breite;
    const ziel = m => game.setMode(game.mode?.k === m.k && game.mode.o === m.o ? null : m), H1 = h('.vb-hs', haupt('stop', 'halten', BEF.halten, 'KeyH', ev => this.auftrag('halten', ev)), haupt('amove', 'vor', BEF.vor, 'KeyX', () => ziel({ k: 'order', o: 'amove' })), haupt('sturm', 'sturm', BEF.sturm, 'KeyO', ev => this.auftrag('sturm', ev)), haupt('zurueck', 'zurueck', BEF.zurueck, 'KeyI', ev => this.auftrag('zurueck', ev)));
    const R = h('.befs.vb-r', klein('front', () => 'vb:front', 'KeyU', () => WORT.tun.front, () => WORT.tun.frontD, () => ziel({ k: 'front' }), () => game.mode?.k === 'front'), L.some(schuetzen) && klein('feuer', () => 'vb:feuer' + (erster(schuetzen)?.feuer ?? 1), 'Period', () => WORT.feuer[erster(schuetzen)?.feuer ?? 1], () => WORT.feuerD[erster(schuetzen)?.feuer ?? 1], () => this.schalte('feuer', [1, 2, 0], schuetzen), () => erster(schuetzen)?.feuer !== 1),
      klein('verf', () => 'vb:verf', 'Comma', () => WORT.verf[erster()?.verf || 0], () => WORT.verfD[erster()?.verf || 0], () => this.schalte('verfolgen', [0, 1]), () => erster()?.verf), klein('reihe', () => 'vb:reihe' + dicht(), 'KeyF', () => WORT.reihe[dicht()], () => WORT.reiheD[dicht()], () => this.schalte('reihe', [1, 0]), () => !dicht()),
      klein('breiter', () => 'vb:breiter', null, () => B.breiter, () => B.breiterD, () => this.gestalt(-1), null, () => !this.ganz().some(V => rotten(V, -1))), klein('tiefer', () => 'vb:tiefer', null, () => B.tiefer, () => B.tieferD, () => this.gestalt(1), null, () => !this.ganz().some(V => rotten(V, 1))), mehr);
    // Both actions regroup the same units. Keep individually selected troops in the next order.
    const W = WORT.tun, action = L.length > 1 ? 'vereinen' : 'teilen';
    const eins = this.tat(W[action], 'vb:' + action, { ui: 'cmd:' + action, d: W[action + 'D'], click: () => this.sende(action) });
    const abloesenBtn = h('button.knopf.klein.tat', {
      ui: 'cmd:abloesen', hidden: true, 'aria-label': W.abloesen,
      click: () => { const cur = this.ganz(), ziel = this.abloeseZiel(cur); if (ziel) { this.sende('abloesen', { fuer: ziel.id }, cur); this.tick(); } },
      tip: () => { const ziel = this.abloeseZiel(this.ganz()); return [kopf(ziel ? `${titel(ziel)} ablösen` : W.abloesen), h('p', W.abloesenD), ziel && zeile('Zustand', `Moral ${round(ziel.mo)}, Müdigkeit ${round(ziel.mue)}, ${deploymentSize(this.H.w, ziel)}/${ziel.n0}`)]; },
    }, I('vb:vor', 18), h('span', W.abloesen));
    const auf = h('button.knopf.bild.klein.vb-o', { ui: 'cmd:aufloesen', 'aria-label': W.aufloesen, tip: () => [kopf(W.aufloesen), h('p', W.aufloesenD)] }, I('entlassen', 18)); sicher(auf, () => this.sende('aufloesen'), '');
    Tk.push(() => {
      for (const [e, an, f] of G) { f?.(); cls(e, 'an', !!an?.()); }
      const z = this.abloeseZiel(this.ganz());
      zeig(abloesenBtn, !!z);
      if (z) att(abloesenBtn, 'aria-label', `${W.abloesen} (${titel(z)})`);
      cls(R, 'viel', [...R.children].filter(e => !e.hidden).length > 6);
    });
    return h('.wt-a.bef-a.vb-t', H1, R, h('.ha.zw', merk, eins, abloesenBtn, auf));
  }
  // Lose Leute: Lohnt sich der Knopf „Fähnlein bilden“?
  canDetach(u) {
    if (!u || u.pl !== this.H.me || !tauglich(u)) return false;
    const V = verband(this.H.w, u.vb);
    return !V || (u.u !== 'banner' && V.ph !== 'flieht' && !wankt(V));
  }
  kannBilden(ids) {
    const counts = {};
    for (const id of ids) {
      const u = this.H.w.unit(id);
      if (!this.canDetach(u)) continue;
      const type = gattung(u);
      counts[type] = (counts[type] || 0) + 1;
      if (counts[type] >= T.MIN) return true;
    }
    return false;
  }
  bilden(ids) { const { w } = this.H, r = this.H.game.cmd({ t: 'verband', o: 'bilden', ids: ids.filter(id => this.canDetach(w.unit(id))) }); if (r.ok) this.H.game.select(ids, { einzeln: true }); this.tick(); return r; }
}
