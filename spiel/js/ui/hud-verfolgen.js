// Verfolgermodus: einem Dorfbewohner nachgehen und dabei etwas über ihn erfahren. Hier Auswahl, Tasten und Tafel, die Kamera steht in js/render/folge-kamera.js.
//   H.folge.folge(id)   folgen (Knopf, Doppelklick, F)      H.folge.aus()   aufhören, die Kamera kehrt zurück      H.folge.id   wem, 0 = niemandem
//   H.folge.naechster(±1, familie)   der nächste oder vorige aus dem Dorf, mit familie nur die eigenen Leute       H.folge.tag    was heute geschah (Tagesschreiber)
import { h, I, txt, bild, zeig, cls, neu, knopf, kopf, taste, zk, z0 } from './hud-core.js';
import * as K from './hud-info.js';
import { arbeitsplatz, lage, handgriff } from './hud-dorfbewohner.js';
import { taetig, amBau } from './dorfklick.js';
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import { JOB_KIND } from '../data/kinds.js';
import * as BAL from '../data/balance.js';
import { UHR } from '../data/tageslauf.js';
import { beuge } from '../data/person.js';
import { menge, mehrere, reiheVon, wen, bauwer } from '../data/worte.js';
import { WARUM, WOFUER, SONST, ZIEL, DRINNEN, TAG, RUF } from '../data/verfolgen.js';
import { person, druck, heute, angehoerige, istPerson, name, vorname, nachruf, kennung, wer, frisch, sesshaft } from '../sim/person.js';
import { marke } from '../sim/musse.js';
import { satz } from '../sim/gewerk.js';
import { FolgeKamera } from '../render/folge-kamera.js';

const { floor, hypot } = Math, gross = s => s && s[0].toUpperCase() + s.slice(1);
const fuell = (s, u, o = {}) => beuge(s.replace(/\{([wbBnN])\}/g, (_, k) => o[k] ?? ''), u.fem);
const mein = (H, u) => !!u && u.pl === H.me && u.u === 'civ' && istPerson(u) && !u.rm && u.hp > 0;

// ---------- Tagesschreiber ----------
// Schreibt für jeden im Dorf mit, was seit Sonnenaufgang wirklich geschah. Nur im Speicher: Nach dem Laden bleibt die Summe der Gänge aus dem Spielstand, die einzelnen Zeilen beginnen neu
const STILL = /^(Unterwegs|Wartet|Bei der Arbeit|Am Arbeitsplatz|Geht |Macht sich|Sieht sich um|Vertreibt sich|Will |Sucht |Hat noch|Hat sich versteckt)/, MASZ = 7;
const letzt = u => { const e = u.ch?.[u.ch.length - 1]; return e ? e[0] + e[1] : ''; }; // der jüngste Eintrag im Lebenslauf
export class Tagesschreiber {
  constructor(H) { this.H = H; this.neu(); }
  neu() { this.M = new Map(); this.i = 0; this.w = null; }
  stunde() { const S = this.H.game.stage, w = this.H.w; return S?.hourAt && w.opt.hour === undefined && !w.opt.tagebuch ? S.hourAt(w.t) : S?.hour ?? 12; }
  zettel(u) { const w = this.H.w, k = kennung(u), d = floor((w.t + UHR.versatz) / BAL.SEASON); let z = this.M.get(k); if (!z) this.M.set(k, z = { d, L: [], tag: u.tag?.[0] ?? -1, n: u.tag?.[1] || 0, W: { ...u.tag?.[2] }, ch: letzt(u), sick: !!u.sick, tat: '', da: new Set(), an: !!u.job && !(u.pauseT > w.t && u.pause === 'schlaf') }) /* wer schon arbeitet, fängt nicht jetzt erst an, etwa nach dem Laden */; if (z.d !== d) { z.d = d; z.L = []; z.da = new Set(); z.an = false; z.tat = ''; z.last = 0; z.S = null; } return z; }
  schreibe(z, txt, art = txt) { const l = z.L[z.L.length - 1]; if (l && l.art === art) { l.n++; l.txt = txt; return l; } const e = { h: this.stunde(), txt, art, n: 1, W: {} }; z.L.push(e); if (z.L.length > MASZ) z.L.splice(z.L[0].art === 'anfang' ? 1 : 0, 1); return e; }
  // Was sich den Tag über wiederholt, steht einmal da, mit der Stunde des ersten Mals
  einmal(z, txt, art = txt) { if (z.da.has(art)) return; z.da.add(art); this.schreibe(z, txt, art); }
  // Wer nichts abliefert, hat trotzdem einen Tag: ausgeschenkt, gehandelt, Wasser geschöpft, gesegnet, gepflegt. Aufgeschrieben wird nur, wobei er gesehen wurde
  dienst(u, z) {
    const { w } = this.H, b = arbeitsplatz(this.H, u), J = b && !b.site && BLD[b.t].job; if (!J) return; const q = u.q || [], [op, a] = q[0] || [], F = (k, o) => fuell(TAG[k], u, o), dann = q[1] || [];
    const why = (u.wait > w.t || !q.length) && b.why && !/^full/.test(b.why) && K.warum(b.why); if (why) { if (z.steht === b.why && w.t - z.stehtT > 80) this.einmal(z, /^Wartet/.test(why.txt) ? why.txt : F('steht', { n: why.txt }), 'steht:' + b.why); else if (z.steht !== b.why) { z.steht = b.why; z.stehtT = w.t; } } else if (op) z.steht = '';
    if (J.out || J.rec || J.k === 'ox') return; const eimer = q.find(s => s[0] === 'fn' && s[1] === 'dowse'), c = eimer && w.bld(eimer[2]); if (c) return this.einmal(z, F('brand', { b: wen(c.t) }), 'brand:' + c.id);
    if (GOODS[u.carry]) { if (!z.last && b.t === 'inn') { const e = z.L.find(l => l.art === 'holt') || this.schreibe(z, '', 'holt'); e.W.n = (e.W.n || 0) + u.cn; e.txt = F('holt', { n: menge(u.carry, e.W.n) }); } z.last = 1; } else z.last = 0;
    if (op !== 'do') return; const wem = q.find(s => s[0] === 'cure'), P = wem ? w.unit(wem[1]) : a === 'bless' && dann[0] === 'bless' ? w.unit(u.lastV) : null; if (P && istPerson(P)) { const k = wem ? 'pflege' : 'segen', S = (z.S ||= {})[k] ||= new Set(); if (S.has(P.id)) return; S.add(P.id); const N = (z.N ||= {}); if (S.size === 1) N[k] = []; if (N[k].length < 2) N[k].push(vorname(w, P)); let e = z.L.find(l => l.art === k); if (!e) e = this.schreibe(z, '', k); e.txt = F(k, { n: S.size > 2 ? F('viele', { n: N[k].join(', ') }) : reiheVon(N[k]) }); return; }
    if (a === 'bless' && dann[0] === 'mass') return this.einmal(z, TAG.messe); if (a !== 'idle') { const t = satz(w, u) || handgriff(b, a) /* das Regiebuch weiß es genauer */; if (!STILL.test(t)) this.einmal(z, t); }
  }
  // Mit wem steht er gerade am selben Platz und redet?
  mit(u) { const w = this.H.w, s = marke(u); if (!s?.[4] || u.anim !== 'talk') return null; let best = null, d = 1.7; for (const v of w.near(u.x, u.z, 1.7)) if (v !== u && v.u === 'civ' && v.pl === u.pl && istPerson(v) && !v.inside && marke(v)?.[4] === s[4]) { const q = hypot(v.x - u.x, v.z - u.z); if (q < d) { d = q; best = v; } } return best; }
  sieh(u) {
    const { H } = this, { w } = H, z = this.zettel(u);
    const e = u.ch?.[u.ch.length - 1], neu = letzt(u) !== z.ch && e && e[1] !== 'kennt' && w.t - e[0] < 40; z.ch = letzt(u);
    if (!!u.sick !== z.sick) { z.sick = !!u.sick; if (z.sick || !neu || e[1] !== 'gesund') this.schreibe(z, z.sick ? TAG.krank : TAG.gesund); } // die Genesung steht sonst schon mit eigenem Satz im Lebenslauf
    if (u.crim === 1 && !z.crim) this.schreibe(z, TAG.dieb); z.crim = u.crim;
    const T = u.tag; if (T && (T[0] !== z.tag || T[1] !== z.n)) { const alt = T[0] === z.tag ? z.W : {}, D = Object.entries(T[2]).map(([g, n]) => [g, n - (alt[g] || 0)]).filter(q => q[1] > 0.01); z.tag = T[0]; z.n = T[1]; z.W = { ...T[2] }; if (D.length) { z.an = true; const l = z.L[z.L.length - 1], e = this.schreibe(z, '', 'bringt'); if (e !== l) e.W = {}; for (const [g, n] of D) e.W[g] = (e.W[g] || 0) + n; e.txt = TAG.bringt.replace('{n}', reiheVon(Object.entries(e.W).map(([g, n]) => menge(g, n)))); } }
    if (neu) this.einmal(z, frisch(w, u, e), e[1] === 'brand' ? 'feuer' : e[0] + e[1]);
    if (amBau(H.game.stage, u)) return; // im Bild steht er noch auf dem Dach: Der Feierabend wird erst aufgeschrieben, wenn man ihn sieht
    if (u.pauseT > w.t || !u.job) { const p = gross(K.pause(w, u) || ''); if (p && p !== z.tat && !STILL.test(p) && !(u.pause === 'feuer' && z.da.has('feuer')) && !(u.pause === 'schlaf' && this.stunde() < 12)) { const v = this.mit(u); this.schreibe(z, v ? `${p}, mit ${vorname(w, v)}` : p, p); } else if (p && p === z.tat && u.anim === 'talk') { const l = z.L[z.L.length - 1], v = l?.art === p && this.mit(u); if (v && !l.txt.includes(' mit ')) l.txt = `${p}, mit ${vorname(w, v)}`; } if (p) z.tat = p; return; }
    z.tat = ''; if (u.siteJob) return; const n = z.L.length; this.dienst(u, z); if (!z.an && u.q?.[0]?.[0] === 'do') { z.an = true; if (z.L.length === n) this.schreibe(z, TAG.anfang, 'anfang'); } // einmal am Tag; wer nach einer Pause weitermacht, fängt nicht neu an
  }
  // Je Aufruf ein paar Leute, damit auch ein großes Dorf nie ein Bild kostet
  tick() { const { H } = this, w = H.w; if (!w) return; if (this.w !== w) { this.neu(); this.w = w; } const L = w.units, n = L.length; for (let k = 0, g = 0; k < n && g < 14; k++) { const u = L[this.i = (this.i + 1) % n]; if (mein(H, u)) { g++; this.sieh(u); } } if (this.M.size > 900) for (const k of this.M.keys()) if (!wer(w, k)) this.M.delete(k); }
}

// ---------- Warum tut er das? ----------
const zahl = g => [...(g || '')].reduce((a, c) => a + c.charCodeAt(0), 0);
export function warum(H, u, L, b) {
  const { w, p } = H, eins = (S, x = 0) => (Array.isArray(S) ? S[(kennung(u) * 7 + x) % S.length] : S), q = (k, o, x) => fuell(eins(WARUM[k], x), u, o), W = g => GOODS[g]?.n || g, tag = floor((w.t + UHR.versatz) / BAL.SEASON); if (u.u !== 'civ') return q(u.path ? 'befehl' : 'dienst'); if (L.bau && !u.siteJob) return q('bau', { B: bauwer(b.t) }); /* im Bild noch bei den letzten Handgriffen */ if (u.pauseT > w.t && WARUM[u.pause]) return q(u.pause, {}, tag); if (u.sick) return q('krank'); if (u.crim) return q(u.crim === 1 ? 'dieberei' : 'ergriffen'); if (u.leave) return q('fort');
  if (L.bau) { const o = { B: bauwer(b.t) }; return L.holt ? q('bauholt', o) : q('bau', o); } if (L.frei) { const s = marke(u)?.[6]; if (s === 'unterstand') return q('regen'); if (s === 'heim' || u.inside) return q('heim'); return /frei$/.test(L.frei) && !/^Keine|^Noch/.test(L.frei) ? q('stelle', { n: L.frei }) : q('keine'); }
  if (!b) return ''; const voll = u.carry && /^(full|nostore)/.test(b.why || '') && K.warum(b.why); if (voll) return `${voll.txt}. ${voll.rat || ''}`.trim(); if (L.rat) return L.ort?.[0] === 'Im Betrieb' ? `${L.ort[2]}. ${L.rat}` : L.rat; /* der Rat allein hinge in der Luft */ if (L.ort?.[0] === 'Im Betrieb' && !L.rat) return L.ort[2] + '.'; if (/^Holt /.test(L.tat) && GOODS[L.ware]) return q('holt', { w: W(L.ware), B: bauwer(b.t) }, zahl(L.ware) + tag); if (L.ort?.[0] === 'Lieferziel') return `${ZIEL[L.ort[2]] || ZIEL.eigen}. ${q('bringt', {}, zahl(L.ware) + floor(w.t / 600))}`; const k = kennung(u) + floor(w.t / 400), aus = S => fuell(S[k % S.length], u); // alle vierzig Sekunden darf ein anderer Gedanke kommen
  if (/^Am Arb/.test(L.tat)) return aus(SONST.da); if (/^Geht zum Arb/.test(L.tat)) return aus(SONST.hin); if (L.tat === 'Geht zum Baum') return aus(SONST.baum); if (L.tat === 'Holt eine Fuhre ab') return aus(SONST.fuhre); if (/^Wartet/.test(L.tat)) return aus(SONST.ruht); if (L.tat === 'Geht zu den Leuten') return aus(SONST.leute);
  const n = GOODS[L.ware] ? floor(p.goods[L.ware]) : -1; if (n >= 0 && n < 6 && L.ort?.[0] !== 'Im Betrieb' && JOB_KIND[b.t] !== 'priest') return n ? fuell(SONST.knapp[+(n > 1)], u, { n: menge(L.ware, n) }) : fuell(SONST.leer[+mehrere(L.ware)], u, { w: W(L.ware) }); if (n >= 90 && k % 3 === 0) return fuell(SONST.reich, u, { n: menge(L.ware, n) }); return WOFUER[b.t] ? aus(WOFUER[b.t]) : q('werk');
}
const uhr = s => `${floor(((s % 24) + 24) % 24)} Uhr`, WERTIG = new Set(['hochzeit', 'verlust', 'allein', 'soldat', 'heim', 'pranger', 'dieb', 'gesund', 'brand', 'bau']);

export class Verfolgen {
  constructor(H) {
    this.H = H; this.id = 0; this.tag = new Tagesschreiber(H); this.ende = null; const g = H.game;
    this.name = h('h2.vf-n', { tabindex: '-1' }); this.rolle = h('p.vf-r'); this.art = h('p.vf-a'); this.icon = h('span.vf-i', { 'aria-hidden': 'true' });
    this.tat = h('b'); this.warum = h('span'); this.jetzt = h('.vf-j', this.tat, this.warum); this.sorge = h('p'); this.sorgeB = h('.vf-b', h('.unterzeile', 'Was drückt'), this.sorge); this.orte = h('.vf-o'); this.famL = h('p.vf-f'); this.fam = h('.vf-b', h('.unterzeile', 'Familie'), this.famL); this.leben = h('p'); this.lebenB = h('.vf-b', h('.unterzeile', 'Lebenslauf'), this.leben);
    this.liste = h('ol.vf-t'); this.summe = h('span.vf-s'); this.heute = h('.vf-b', h('.unterzeile', 'Heute', this.summe), this.liste);
    const pf = (d, n, c) => h('button.vf-p' + (d < 0 ? '' : '.re'), { ui: 'folge:' + (d < 0 ? 'vor' : 'nach'), 'aria-label': n, tip: () => [kopf(n, { taste: taste(c) }), h('p', 'Mit Umschalt nur in der Familie.')], click: e => this.naechster(d, e.shiftKey) }, I(d < 0 ? 'zurueckpfeil' : 'right', 16));
    this.x = h('button.vf-x', { ui: 'folge:aus', 'aria-label': 'Nicht mehr folgen', tip: () => [kopf('Nicht mehr folgen', { taste: 'Esc' })], click: () => this.aus() }, I('zu', 14));
    this.el = h('section.vf.pergament', { hidden: true, 'aria-label': 'Verfolgte Person', 'data-tipseite': 'links' }, h('.vf-k', this.icon, h('.vf-w', this.name, this.rolle), h('.vf-ps', pf(-1, 'Voriger', 'Comma'), pf(1, 'Nächster', 'Period'), this.x)), h('.vf-in.rollen', this.art, this.jetzt, this.sorgeB, this.orte, this.fam, this.lebenB, this.heute));
    H.el.append(this.el); this.ansage = h('p.nur-vorlesen', { role: 'status', 'aria-live': 'polite' }); H.el.append(this.ansage);
    this.takt = [{ t: this, ms: 260, n: 40 }, { t: this.tag, ms: 110, n: 90 }, { t: { tick: () => { if (this.H.w && this.kam) this.kam.raum.warm(this.H.w); } }, ms: 120, n: 500 }]; // die Umgebung schon vermessen, bevor jemand folgt
    H.hoer('person', e => this.ereignis(e)); g.on('sel', s => this.gewaehlt(s)); g.on('mode', m => { if (this.id && m && /^(build|wall|raze|repair|engine|front)$/.test(m.k)) this.aus(); }); g.on('quit', () => this.fort());
  }
  get an() { return !!this.id; }
  get kam() { const S = this.H.game.stage; if (!S?.scene) return null; if (this._k?.stage !== S) this._k = new FolgeKamera(S, { frei: () => this.fort() }); return this._k; }
  neu() { this.fort(); this.tag.neu(); }
  // Aufräumen ohne Kamerafahrt: Partie zu Ende, oder der Spieler hat die Kamera schon wieder selbst
  fort() { if (!this.id) return; const k = this._k; this.id = 0; this.ende = null; if (k?.lief) k.aus(); this.zeige(false); }
  aus() { if (!this.id) return; this.id = 0; this.ende = null; this._k?.aus(); this.zeige(false); this.H.game.play('close'); }
  // Meldungen und Tafel teilen sich den rechten Rand. Was nicht mehr zwischen Leiste und Tafel passt, wartet, bis Platz ist: zuerst kommen Alarme, dann das Neueste
  platz() {
    const M = this.H.meld, E = M?.el; if (!E?.children) return; if (!this.wacht && globalThis.MutationObserver) { this.wacht = new MutationObserver(() => this.platz()); this.wacht.observe(E, { childList: true }); } const L = [...E.children].filter(e => !e.classList.contains('weg'));
    if (!this.id) { for (const e of L) cls(e, 'wartet', false); return; } const lvl = e => (e.classList.contains('s3') ? 3 : e.classList.contains('s2') ? 2 : 1), frei = this.el.getBoundingClientRect().top - E.getBoundingClientRect().top - 8; let y = 0; for (const e of L) if (e.offsetHeight) e._h = e.offsetHeight + 5;
    for (const e of L.sort((a, b) => lvl(b) - lvl(a))) { const da = !y || y + (e._h || 58) <= frei; if (da) y += e._h || 58; cls(e, 'wartet', !da); }
    const n = performance.now() + 4000; for (const q of M.L) if (q.e._cwartet && q.m.lvl > 1 && q.bis < n) q.bis = n; // Warnungen verfallen nicht ungesehen
  }
  zeige(an) { zeig(this.el, an); cls(this.H.el, 'folgt', an); this.platz(); if (!an) { cls(this.H.el, 'folgt-frei', false); this.H.hinweis.hide(); } }

  folge(id) {
    const { H } = this, { game } = H, u = H.w?.unit(id), k = this.kam; if (!k || !(mein(H, u) || (u && u.pl === H.me && istPerson(u) && u.hp > 0 && !u.rm))) return false; if (id === this.id && !this.ende) return true; if (game.mode) game.setMode(null); if (H.bau.scharf) H.bau.schaerfe(false); H.buch.zu?.();
    const war = this.id; this.id = id; this.ende = null; this.stumm = true; if (u.u === 'civ') { if (game.sel.units.length !== 1 || game.sel.units[0] !== id) game.select([id]); H.w.cmd({ t: 'kennen', pl: H.me, id }); } this.stumm = false; if (!k.an(id)) { this.id = 0; if (war) this.zeige(false); return false; }
    this.tag.sieh(u); this.zeige(true); this.tick(true); this.el.classList.remove('neu'); void this.el.offsetWidth; this.el.classList.add('neu'); txt(this.ansage, `Du folgst ${name(H.w, u)}.`); game.play('page'); return true;
  }
  // Reihenfolge nach der Nummer: vor und zurück führt immer zu demselben Menschen
  naechster(d, familie) {
    const { H } = this, { w } = H, id = this.id || H.game.sel.units[0], u = w.unit(id) || this.ende?.u; let L; if (familie) { if (!u) return; const S = new Set([u]), Q = [u]; while (Q.length) for (const { u: v } of angehoerige(w, Q.pop())) if (!S.has(v)) { S.add(v); Q.push(v); } L = [...S].filter(v => v === u || mein(H, v)); } else L = w.units.filter(v => mein(H, v)); L.sort((a, b) => kennung(a) - kennung(b)); if (!L.length || (familie && L.length < 2)) { H.game.play('deny'); return; }
    const k = u ? kennung(u) : 0, i = L.findIndex(v => kennung(v) >= k), n = L.length, da = i >= 0 && kennung(L[i]) === k, z = L[(((d > 0 ? (da ? i + 1 : max0(i)) : (i < 0 ? n : i) - 1) % n) + n) % n]; if (z) { if (this.id) this.folge(z.id); else { H.game.select([z.id]); H.game.focus(z.x, z.z); } }
  }
  taste(e) {
    const { H } = this, { game } = H, c = e.code; if (e.altKey || game.mode) return false; const S = game.sel.units, u = S.length === 1 && H.w.unit(S[0]), v = mein(H, u); if (c === 'KeyB' && this.id) { this.aus(); return false; } if (!this.id && !v) return false; if (game.soldiers.length) return false;
    if (c === 'KeyF') { if (this.id && (!v || u.id === this.id)) this.aus(); else this.folge(u.id); return true; } if (c === 'Period' || c === 'Comma') { this.naechster(c === 'Comma' ? -1 : 1, e.shiftKey); return true; } return false;
  }
  // Wer beim Folgen einen anderen anklickt, folgt ihm. Alles andere bekommt sein Pult, die Kamera bleibt bei ihrem Menschen
  gewaehlt(s) { if (!this.id || this.stumm || !this.H.w) return; const u = s.units.length === 1 && this.H.w.unit(s.units[0]); if (u && u.id !== this.id && mein(this.H, u)) return void this.folge(u.id); this.pult(); }
  pult() { const s = this.H.game.sel; cls(this.H.el, 'folgt-frei', !!this.id && !s.bld && !s.wall && (!s.units.length || (s.units.length === 1 && s.units[0] === this.id))); }

  // ---------- Was mit ihm geschieht ----------
  ereignis(e) {
    if (!this.id || e.id !== this.id) return; const { H } = this, { w } = H, k = this._k;
    if (e.neu) { this.id = e.neu; k.neueNummer(e.neu); if (e.was === 'soldat') { this.stumm = true; H.game.clearSel(); this.stumm = false; } this.tick(true); this.pult(); txt(this.ansage, e.was === 'soldat' ? 'Zu den Waffen gerufen.' : 'Aus dem Heer entlassen.'); return; }
    const u = this.u, B = H.p.buch, q = B?.[B.length - 1]; if (!u || !q || q.k !== kennung(u)) return this.aus(); const d = H.game.stage?.dead?.find(x => x.id === e.id); this.ende = { u, q, L: angehoerige(w, u).filter(a => a.u.pl === H.me) }; k.halte(d?.x, d?.y, d?.z); this.tick(true); this.pult(); txt(this.ansage, `${q.n}. ${nachruf(w, q)}`);
  }
  ort(titel, b, wort, kn) { return h('.vf-oz', h('.unterzeile', titel), b ? h('button.vf-z', { ui: 'folge:' + kn, 'aria-label': `${wort}: ${BLD[b.t].n}`, tip: () => [kopf(wort), h('p', 'Die Kamera sieht kurz hin und kommt wieder zurück.')], click: () => { const c = this.H.w.bld(b.id); if (c && this.id && !this.ende) { this._k.zeige(c); this.tick(true); } } }, I('b:' + b.t, 20), h('span', BLD[b.t].n)) : h('span.leise', wort)); }
  verwandte(L) { const V = { p: ['Frau', 'Mann'], v: 'Vater', m: 'Mutter', s: 'Sohn', t: 'Tochter' }; return L.map(({ u, art }) => h('button.vf-v', { ui: 'folge:familie', click: () => this.folge(u.id), 'aria-label': `${name(this.H.w, u)} folgen` }, h('span', art === 'p' ? V.p[u.fem ? 0 : 1] : V[art]), vorname(this.H.w, u))); }

  tick(jetzt) {
    if (!this.id) return; const { H } = this, { w } = H, k = this._k; if (!w || !k?.lief) return this.fort(); this.platz(); const u = this.ende ? this.ende.u : w.unit(this.id); cls(this.el, 'ende', !!this.ende); if (this.ende) { if (jetzt) this.abschied(); return; } if (!u || u.rm || u.hp <= 0) { const n = performance.now(); if (n - (this.fehlt ||= n) > 1000) this.aus(); return; } /* weg, ohne dass es jemand gemeldet hat */ this.fehlt = 0; this.u = u; const P = person(w, u); if (!P) return this.aus(); if (jetzt) this.pult();
    const civ = u.u === 'civ', am = civ && amBau(H.game.stage, u), b = civ && arbeitsplatz(H, u), beruf = civ ? taetig(w, u, am) || (u.fem ? 'Dorfbewohnerin' : 'Dorfbewohner') : UNITS[u.u]?.n || '', L = civ ? lage(H, u, b) : { tat: gross(K.tut(w, u) || 'Im Dienst') };
    txt(this.name, P.name); this.beruf = beruf; txt(this.rolle, `${beruf}, ${P.alter} Jahre`); txt(this.art, P.zug[0]); bild(this.icon, u.crim ? 'crime' : u.sick ? 'sick' : b ? 'b:' + b.t : civ ? 'leute' : u.u, 40);
    const v = civ && !am && this.tag.mit(u), drin = u.inside && civ && !am; txt(this.tat, drin ? DRINNEN[kennung(u) % DRINNEN.length] : v ? `${L.tat}, mit ${vorname(w, v)}` : L.tat); txt(this.warum, warum(H, u, L, b)); zeig(this.warum, !!this.warum.textContent);
    txt(this.sorge, druck(w, u)[0]?.txt || ''); zeig(this.sorgeB, !!this.sorge.textContent); const zeigt = k.zeigt;
    neu(this.orte, `${P.haus?.id || 0}|${b?.id || 0}|${civ}|${zeigt}`, () => [this.ort('Zuhause', P.haus, P.haus ? 'Haus zeigen' : sesshaft(w, H.p) ? 'Noch kein eigenes Bett' : 'Schläft, wo Platz ist', 'haus'), this.ort('Arbeit', b || null, b ? 'Arbeitsplatz zeigen' : civ ? 'Keine Stelle' : 'Beim Heer', 'arbeit')]);
    const A = angehoerige(w, u), tot = P.partner && !P.partner.lebt && !P.partner.fort ? `Verwitwet nach ${P.partner.name}.` : ''; zeig(this.fam, A.length || tot); neu(this.famL, A.map(a => a.u.id + a.art).join() + tot, () => [...this.verwandte(A), tot && h('span.leise', tot)]);
    const E = P.leben.filter(e => WERTIG.has(e.art)).slice(-2), R = E.length ? E : P.leben.filter(e => e.art !== 'kennt').slice(-1); txt(this.leben, [P.seit.txt, P.zug[1], ...R.map(e => e.txt)].join(' ')); zeig(this.lebenB, true);
    const T = heute(w, u), Z = this.tag.M.get(kennung(u))?.L || []; txt(this.summe, T.gaenge ? `${T.gaenge === 1 ? 'ein Gang' : zk(T.gaenge) + ' Gänge'}` : ''); zeig(this.heute, civ || Z.length); neu(this.liste, Z.map(q => q.txt + q.n).join('|') || T.gaenge, () => (Z.length ? Z.slice(-5).map(q => h('li', h('span', uhr(q.h)), q.txt + (q.n > 1 && q.art !== 'bringt' ? `, ${q.n}-mal` : ''))) : [h('li.leise', T.gaenge ? TAG.bisher.replace('{n}', reiheVon(T.waren.map(([g, n]) => menge(g, n)))) : TAG.leer)]));
  }
  abschied() {
    const { H } = this, { w } = H, { u, q, L } = this.ende, tod = q.w === 'tod'; txt(this.name, q.n); txt(this.rolle, `${this.beruf ? this.beruf + ', ' : ''}${q.a} Jahre`); bild(this.icon, tod ? 'ev:dead' : 'leave', 40); txt(this.art, ''); txt(this.tat, tod ? RUF.tod : RUF.fort); txt(this.warum, nachruf(w, q)); zeig(this.warum, true); for (const e of [this.sorgeB, this.lebenB, this.heute]) zeig(e, false);
    zeig(this.fam, true); neu(this.famL, 'ende', () => (L.length ? this.verwandte(L) : [h('span.leise', fuell(RUF.niemand, u))])); neu(this.orte, 'ende', () => [L.length ? knopf('Zu den Angehörigen', { ui: 'folge:erben', click: () => { const v = this.ende?.L.map(a => a.u).find(c => mein(H, w.unit(c.id))); if (v) this.folge(v.id); else H.game.play('deny'); } }) : null, knopf('Zurück zur Burg', { ui: 'folge:zurueck', click: () => this.aus() })].filter(Boolean));
  }
}
const max0 = i => (i < 0 ? 0 : i);
