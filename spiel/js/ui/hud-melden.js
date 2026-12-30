// Alles, was von selbst erscheint: Aufträge, Meldungen, kurze Zurufe und die Sprechblase.
import { rem, male, h, I, ic, txt, cls, sty, att, zeig, bild, liste, z0, z1, kopf, fuss, zeile, taste, kl, wochen } from './hud-core.js';
import { focusTroops } from './hud-heer.js';
import { postenwache } from './hud-vorposten.js';
import { feldplan } from './hud-feldplan.js';
import { umritt } from './hud-umritt.js';
import { gefechtsziel } from './hud-gefechtsziel.js';
import * as K from './hud-info.js';
import { portrait, arms } from './art/index.js';
import { measure } from '../sim/mission.js';
import { friede, schonUhr, schonTexte } from '../sim/schonzeit.js';
import { einstieg, lehrbau } from './lehrbau.js';
import { litterIds } from '../sim/litters.js';
import { flickPlan } from '../sim/bresche.js';
import { UNITS } from '../data/units.js';
import { WEGFRIST } from '../data/missions/weg.js';
import { meldung as fecht } from './fechtboden-hud.js';
import * as BAL from '../data/balance.js';

const TASTEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0], jetzt = () => performance.now(), DAUER = [6500, 9000, 15000, 26000], MISCH = 25000, MAX = 5;
const HALBE = { kill: 1, closed: 1, flag: 1, bldgone: 1, all: 1, any: 1, site: 1 }; // Ziele ohne sinnvolle Zahl

// ---------- Figuren ----------
export const figur = (H, who) => { const p = typeof who === 'number' ? H.w?.pl[who] : H.w?.pl.find(q => q.ai && (q.lord || q.ai.lord) === who), id = typeof who === 'number' ? p?.ai && (p.lord || p.ai.lord) || (p?.sex === 'f' ? 'spielerin' : 'spieler') : who === 'spieler' && H.p?.sex === 'f' ? 'spielerin' : who, L = K.LD.LORDS?.[id], C = K.LN.CAST?.[id]; return { id: C?.bild || id, n: L?.n || (typeof who === 'number' && who !== H.p?.id && p?.name) || C?.n || p?.name || 'Ein Bote', rolle: C?.rolle, farbe: p ? H.farbe(p.id) : null, p, arms: L?.arms || p?.arms }; };
const MIENE = { greet: 'neutral', taunt: 'froh', attack: 'zornig', retreat: 'besorgt', siege: 'zornig', winning: 'froh', losing: 'besorgt', killed: 'besorgt', victory: 'froh', gift: 'froh', plead: 'besorgt', idle: 'neutral', warn: 'besorgt', alarm: 'besorgt', lob: 'froh' };

// Wer den Schinder straft (straft in lords.js), führt eine Akte über den Spieler: Hier steht, was darin zu lesen ist. Milde Abgaben und volle Teller schieben seinen Besuch hinaus
const urteil = (H, g) => { const L = K.LD.LORDS?.[g.lord || g.ai?.lord], v = g.brain?.w?.akte, er = L?.sex === 'f' ? 'sie' : 'er'; return !L?.straft || !g.alive || H.w.friend(g.id, H.me) || v === undefined ? '' : v > 0.4 ? `schlecht, ${er} kommt früher` : v > 0.12 ? `${er} schreibt mit` : v < -0.45 ? `nichts zu beanstanden, ${er} lässt sich Zeit` : v < -0.15 ? 'ordentlich' : 'noch unentschieden'; };

// ---------- Aufträge ----------
// Stand eines Auftrags: Text rechts daneben und Anteil für den Balken (null = kein Balken)
// Küren mit keep zählen erst am Ende: bis dahin steht der Stand da, nicht „erledigt“
export const vorlaeufig = (w, g) => !!(g.opt && g.keep && !w.over);
export function zielstand(w, g) {
  const [a, b] = measure(w, g);
  if (g.k === 'build') {
    const stand = lehrbau(w, g, a, b);
    if (stand) return { ...stand, bau: true };
  }
  // Bei einer Verlustgrenze würde der Balken ausgerechnet beim Verfehlen der Kür voll.
  if (g.k === 'stat' && g.s === 'lost' && g.below)
    return { t: a < b ? `${z0(a)} gefallen` : `${z0(a)} · verfehlt`, f: null };
  if (g.villages && !g.done) {
    const held = measure(w, { k: 'sites', n: g.villages })[0];
    const t = held < g.villages ? `${held} von ${g.villages} Dörfern` : `Woche ${Math.min(b, Math.floor(a) + 1)} von ${b}`;
    return { t, f: kl(a / b, 0, 1) };
  }
  return g.k === 'survive' && !g.done ? { t: `noch ${wochen(Math.ceil((b - a) / BAL.WEEK))}`, f: kl(a / b, 0, 1) } : g.done && !vorlaeufig(w, g) ? { t: '', f: null } : g.hold && g.held ? { t: `noch ${wochen(Math.ceil((g.hold - g.held) / BAL.WEEK))}`, f: kl(g.held / g.hold, 0, 1) } : HALBE[g.k] || b <= 1 ? { t: '', f: null } : { t: `${z0(Math.floor(a))} / ${z0(b)}`, f: kl(a / b, 0, 1) };
}
export const schonTipp = () => [kopf('Schonzeit'), h('p', 'Kein Burgherr darf den anderen angreifen. Halte Abstand zu feindlichen Burgen. Räuber und Wölfe darfst du bekämpfen.'), h('p.leise', `Die Uhr zeigt Spielzeit. Bei normalem Tempo dauert eine Woche ${BAL.WEEK / BAL.TPS} Sekunden.`)];
export class Ziele {
  constructor(H) {
    this.H = H; this.zu = false; this.titel = h('span'); this.pfeil = h('span.bi'); this.zahl = h('span.zahl.zz'); this.kopf = h('button.zi-k', { ui: 'goals', click: () => { this.zu = !this.zu; this.tick(); }, 'aria-expanded': 'true', tip: () => [kopf(this.zu ? 'Aufträge zeigen' : 'Aufträge einklappen'), h('p', 'Alle Einzelheiten stehen im Herrschaftsbuch.')] }, I('auftrag', 18), this.titel, this.zahl, this.pfeil);
    this.liste = h('ol.zi-l'); this.el = h('section.ziele.pergament', { 'aria-label': 'Aufträge', hidden: true }, this.kopf, this.liste); H.el.append(this.el); this.fertig = new Set();
    // Die ganze Liste kommt seltener dran als der Mauszeiger. Nur die Sanduhr beim Sekundenwechsel nachziehen.
    H.hoer('frame', () => {
      if (this.zu || !(H.w.opt.friede > H.w.t)) return;
      const rest = friede(H.w), sekunde = Math.ceil(rest / BAL.TPS);
      if (!rest || sekunde === this.sekunde) return;
      this.sekunde = sekunde;
      this.liste._m?.get('schon')?.stell({ k: 'schon', frist: rest });
    });
    // Schon beim erfolgreichen Handgriff, auch bei angehaltener Zeit.
    H.hoer('cmd', ({ t }) => {
      if (!einstieg(H.w) || !['build', 'wall', 'raze', 'undo', 'power', 'powerAll'].includes(t)) return;
      if (H.w.mission.goals.some(g => g.k === 'build' && !g.done)) this.tick();
    });
  }
  neu() { this.zu = false; this.fertig.clear(); this.liste._m?.clear(); this.liste.replaceChildren(); this.tick(); }
  zeilen() {
    const { w, p, game } = this.H, L = [], M = w.mission; if (M) M.goals.forEach((g, i) => { if (g.aus || (g.weg && g.done && M.goals.some((q, j) => j > i && !q.aus && q.zeile !== g.zeile))) return; L.push({ k: g, g, st: zielstand(w, g), txt: g.txt || 'Auftrag', opt: g.opt, done: g.done && !vorlaeufig(w, g) }); if (g.bis && !g.done) L.push({ k: 'f' + i, frist: Math.max(0, g.bis - w.t), txt: g.hint || g.txt, wort: g.wort }); }); // aus = gestrichen, bis = Zeile mit eigener Frist (js/sim/wende.js). Ein Schritt eines anderen Weges macht dem nächsten Platz, im Herrschaftsbuch bleibt er stehen
    // Auf dem Langen Weg fehlt die gesperrte Baukarte. Nur die erste offene Zielbeschriftung ergänzen.
    if (M && game.setup?.kind === 'trail' && !w.over && p.locked?.includes('merc') && game.settings?.tips !== false) {
      const ziel = L.find(q => q.g?.k === 'kill' && !q.done);
      if (ziel) ziel.txt += ' · ' + WEGFRIST;
    }
    if (M) for (const f of M.fail || []) if (f.k === 'time') L.push({ k: 'frist', frist: Math.max(0, f.n - w.t), txt: f.txt });
    const rest = !M && friede(w);
    if (rest) L.push({ k: 'schon', frist: rest, n: 'Schonzeit', txt: schonTipp });
    if (!M) for (const q of w.pl) if (q.id !== p.id && q.ai) L.push({ k: 'p' + q.id, gegner: q, freund: w.friend(q.id, p.id), done: !q.alive }); for (const q of p.quests || []) L.push({ k: 'q' + q.id, q, a: Math.min(q.n, p.goods[q.g]), b: q.n, frist: Math.max(0, q.t - w.t) }); return L;
  }
  tick() {
    const { H } = this, { w } = H, L = this.zeilen();
    // Ein einzelnes fertiges Haus löst bei Sammelzielen noch kein goal aus.
    // Nur solange die Bauzeile sichtbar ist, die Gebäudeversion vergleichen.
    if (!this.zu && einstieg(w) && L.some(q => q.st?.bau)) {
      this.bauversion = H.p.bver;
      this.bauEnde ??= H.game.on('frame', () => {
        if (H.w && H.p.bver !== this.bauversion) this.tick();
      });
    } else if (this.bauEnde) {
      this.bauEnde();
      this.bauEnde = null;
    }
    zeig(this.el, L.length > 0); if (!L.length) return; const M = w.mission, off = L.filter(q => q.g && !q.opt), n = off.filter(q => q.done).length; txt(this.titel, M ? H.game.setup?.mission?.n || 'Aufträge' : L.some(q => q.gegner) ? 'Burgherren der Gegend' : 'Bestellungen'); txt(this.zahl, M && off.length > 1 ? `${n}/${off.length}` : ''); bild(this.pfeil, this.zu ? 'auf' : 'ab', 14); att(this.kopf, 'aria-expanded', this.zu ? 'false' : 'true'); cls(this.el, 'zugeklappt', this.zu); if (this.zu) return;
    liste(this.liste, L, q => q.k, q => (q.gegner ? this.gegner(q) : q.q ? this.bestellung(q) : q.frist !== undefined ? this.frist(q) : this.ziel(q)), (e, q) => {
      e.stell(q);
      if (q.k === 'schon') gefechtsziel(H, e, q);
    });
  }
  // Ziel mit orte: [[x, z], …]: Ein Klick auf die Zeile sieht hin, der nächste Klick geht zum nächsten Ort
  ziel(q) {
    const H = this.H, O = q.g.orte, s = h('span.siegel'), t = h('span.zi-t', q.txt), z = h('b.zahl'), b = h('i.lin', h('i')), B = q.g.flicke && this.flicker(q.g.flicke);
    const r = h('span.zi-r', t, z);
    const e = h('li.zi' + (O ? '.hin' : ''), { tip: () => [kopf(q.g.txt || q.txt), q.g.hint && h('p', q.g.hint), q.opt && h('p.leise', q.g.weg ? 'Ein anderer Weg zum selben Ziel. Er ist freiwillig.' : 'Kür: bringt Ruhm, ist aber nicht nötig.'), O && fuss(O.length > 1 ? 'Anklicken: hinsehen. Noch einmal: der nächste Ort.' : 'Anklicken: hinsehen.')], on: O ? { click: () => { e.nr = ((e.nr ?? -1) + 1) % O.length; H.game.focus(...O[e.nr]); } } : {} }, s, h('span.zi-m', r, b, B));
    e.stell = q => {
      txt(t, q.txt);
      if (B) { zeig(B, !q.done); if (!q.done) B.stell(); }
      cls(e, 'fertig', !!q.done); cls(e, 'kuer', !!q.opt);
      // Ein Satz zum Bau braucht die ganze Breite unter dem Auftrag.
      if (q.g.k === 'build' && einstieg(H.w)) {
        cls(r, 'zi-r', !q.st.bau); cls(r, 'zi-m', q.st.bau);
      }
      txt(z, q.st.t); zeig(b, q.st.f !== null);
      if (q.st.f !== null) sty(b, '--w', q.st.f.toFixed(3));
      if (q.done && !this.fertig.has(q.k)) { this.fertig.add(q.k); cls(e, 'eben', true); }
    };
    if (q.done) this.fertig.add(q.k);
    return e;
  }
  // Ziel mit flicke: [x, z]: hinsehen und die offene Stelle schließen lassen, ohne erst Leute zu wählen
  flicker([x, z]) {
    const H = this.H, plan = () => flickPlan(H.w, H.me, x, z), los = h('button.knopf.klein', { ui: 'ziel:flicken', click: () => { const P = plan(); if (!P.ok) { H.meld.toast({ txt: P.why, lvl: 1 }); H.game.play('deny'); return; } H.game.focus(x, z, { dist: 30 }); H.game.cmd({ t: 'flicken', x, z }); }, tip: () => { const P = plan(); return [kopf('Flicken'), h('p', 'Die Nächsten in der Nähe schleppen Balken und nageln die Lücke zu.'), !P.ok && h('p.zu', h('b', P.why))]; } }), sieh = h('button.knopf.klein', { ui: 'ziel:zeigen', click: () => H.game.focus(x, z, { dist: 30 }) }, 'Zeigen'), e = h('span.zi-tat', los, sieh);
    e.stell = () => { const P = plan(), baut = !P.ok && H.w.notbau?.some(q => q.pl === H.me); txt(los, baut ? 'Wird geflickt' : P.holz ? `Flicken: ${P.holz} Holz` : 'Flicken'); att(los, 'aria-disabled', P.ok ? null : 'true'); }; return e;
  }
  frist(q) { const z = h('b.zahl'), e = h('li.zi.frist', { tip: () => (typeof q.txt === 'function' ? q.txt() : q.txt) }, I('sanduhr', 18), h('span.zi-m', h('span.zi-r', h('span.zi-t', q.wort || q.n || 'Verbleibende Zeit'), z))); e.stell = q => { const n = q.frist / BAL.WEEK; txt(z, q.k === 'schon' ? schonUhr(q.frist) : n >= 1 ? wochen(n) : `${Math.ceil(q.frist / BAL.TPS)} s`); cls(e, 'knapp', n < 4); }; return e; }
  bestellung(q) { const { game } = this.H, z = h('b.zahl'), b = h('i.lin', h('i')), f = h('span.leise.zahl'), lief = h('button.knopf.klein', { ui: 'quest:liefern', click: () => game.cmd({ t: 'quest', id: q.q.id, ok: 1 }), tip: () => [kopf('Liefern'), h('p', `Bringt ${z0(q.q.gold)} Gold und ${z0(q.q.honour)} Ehre.`)] }, 'Liefern'), e = h('li.zi', { tip: () => [kopf('Bestellung des Herzogs'), h('p', `${z0(q.q.n)} ${K.ware(q.q.g)} für ${z0(q.q.gold)} Gold und ${z0(q.q.honour)} Ehre.`)] }, I(q.q.g, 22), h('span.zi-m', h('span.zi-r', h('span.zi-t', K.ware(q.q.g), ' ', f), z), b), lief); e.stell = q => { txt(z, `${z0(Math.floor(q.a))} / ${z0(q.b)}`); sty(b, '--w', kl(q.a / q.b, 0, 1).toFixed(3)); txt(f, `(${wochen(q.frist / BAL.WEEK)})`); zeig(lief, q.a >= q.b); zeig(z, q.a < q.b); }; return e; }
  gegner(q) { const g = q.gegner, H = this.H, F = figur(H, g.id), w = h('span.wapp', { html: F.arms ? rem(arms(F.arms, { size: 22 })) : '' }), t = h('span.leise'), e = h('li.zi.geg', { tip: () => { const k = w && H.w.bld(g.keep); return [kopf(F.n), K.LD.LORDS?.[F.id]?.motto && h('p.rand', `„${K.LD.LORDS[F.id].motto}“`), K.LD.LORDS?.[F.id]?.bei ? zeile(K.LD.LORDS[F.id].titel, K.LD.LORDS[F.id].bei) : zeile('Rang', K.RANG(g)), k && zeile('Hauptburg', `${Math.round(k.hp / k.mhp * 100)} %`), urteil(H, g) && zeile('Meinung über dich', urteil(H, g)), fuss('Anklicken: zur Burg springen.')]; }, on: { click: () => H.game.focus(g.sx, g.sz) } }, w, h('span.zi-m', h('span.zi-r', h('span.zi-t', F.n), t))); if (!F.arms) { w.style.background = H.farbe(g.id); w.classList.add('leer'); } e.stell = q => { cls(e, 'fertig', !!q.done); txt(t, q.done ? 'besiegt' : q.freund ? 'verbündet' : ''); }; return e; }
}

// ---------- Meldungen ----------
// Fehdebrief und Geschenk kommen von jemandem: Sein Wappen steht davor, und zwei Briefe von zwei Burgherren bleiben zwei Meldungen
const absender = m => (m.id === 'ansage' ? (Array.isArray(m.a) ? m.a[0] : m.a) : m.id === 'gabe' ? m.a?.[2] : '') || '';
const MAX_PLACES = 8;
const samePlace = (a, b) => !['siteWon', 'siteLost', 'wave', 'vorposten'].includes(a.id) || (a.x === b.x && a.z === b.z);
export class Meldungen {
  constructor(H) {
    this.H = H; this.L = []; this.orte = []; this.oi = 0; this.el = h('section.meldungen', { 'aria-live': 'polite', 'aria-label': 'Meldungen', 'data-tipseite': 'links' }); this.t = h('.zurufe', { 'aria-live': 'polite' }); H.el.append(this.el, this.t); this.T = [];
    H.hoer('frame', () => { this.posten?.(); this.plan?.(); this.umritt?.(); });
    H.hoer('msg', m => this.neu1(m)); H.hoer('toast', t => this.toast(t));
    // Nach der Brandnacht kehrt die Spielkamera zum Spieler zurück. Der Ort
    // bleibt wie bei den Angriffen am Pregel über die Meldung erreichbar.
    H.hoer('szene', e => {
      if (e.id !== 'mb9-bruecke' || H.w.mission?.id !== 'mb9') return;
      const b = H.w.blds.find(b => b.t === 'mb_bruecke' && b.burn > 0 && b.hp > 0);
      if (b) this.neu1({ id: e.id, x: b.cx, z: b.cz, lvl: 1, bild: 'feuer', txt: 'Brand an der Nogatbrücke' });
    });
  }
  neu() {
    this.L = []; this.orte = []; this.oi = 0; this.el.replaceChildren(); this.t.replaceChildren(); this.T = [];
    const { game, w, me } = this.H;
    this.posten = postenwache(this.H); this.plan = feldplan(this.H); this.umritt = umritt(this.H);
    if (w?.mission?.id !== 'field' && !w?.mission?.feldSchlacht) return;
    // Keep saved locations available to the bell without replaying alerts.
    for (let i = game.log.length - 1; i >= 0 && this.orte.length < MAX_PLACES; i--) {
      const m = game.log[i];
      if (m?.lvl >= 1 && (m.pl === undefined || m.pl === me) && Number.isFinite(m.x) && Number.isFinite(m.z) && w.inside(m.x, m.z)) {
        this.orte.push({ x: m.x, z: m.z, lvl: m.lvl });
      }
    }
  }
  neu1(m) {
    if ((m.id === 'siteWon' || m.id === 'siteLost') && (this.H.w?.mission?.id === 'field' || this.H.w?.mission?.feldSchlacht)) return; // In der Feldschlacht ist der Hof ein Ziel und kein Weiler, die Tafel zählt ihn
    if (m.id === 'siteLost') for (const q of this.L) if (q.id === 'vorposten' && samePlace(q.m, m)) this.fort(q);
    if (m.id === 'schonEnde') {
      this.H.ziele.tick();
      if (this.H.buch.seite === 'heer') this.H.buch.tick();
      for (const q of this.T) if (q.key === 'schon') q.e.remove();
      this.T = this.T.filter(q => q.key !== 'schon');
      for (const q of this.L) if (q.id === 'schonBald') this.fort(q);
    }
    if (m.id === 'lostBuilding' && m.a === 'mb_bruecke') {
      const brand = this.L.find(q => q.id === 'mb9-bruecke');
      if (brand) this.fort(brand);
    }
    const { H } = this, M = m.txt ? m : K.meldung(m, H.p), t = jetzt(), ort = m.x !== undefined && m.z !== undefined; if (ort && m.lvl >= 1) { this.orte.unshift({ x: m.x, z: m.z, t, lvl: m.lvl }); this.orte.length = Math.min(this.orte.length, MAX_PLACES); this.oi = 0; if (m.lvl >= 2) H.karte.alarm(m.x, m.z, m.lvl); }
    if (m.lvl < 1) return; const von = absender(m), F = von && figur(H, von), alt = this.L.find(q => q.id === m.id && q.von === von && samePlace(q.m, m) && t - q.t < MISCH && !q.weg); if (alt) { alt.n = alt.x.textContent === M.txt ? alt.n + 1 : 1; alt.t = t; alt.bis = t + DAUER[m.lvl]; alt.m = m; txt(alt.x, M.txt); txt(alt.z, `×${alt.n}`); zeig(alt.z, alt.n > 1); if (this.el.firstChild !== alt.e) this.el.prepend(alt.e); return; }
    const x = h('span.m-t', M.txt), z = h('b.marke.rot', { hidden: true }), q = { id: m.id, von, m, n: 1, t, bis: t + DAUER[m.lvl], x, z }, e = q.e = h('.meldung.m.s' + m.lvl, { role: m.lvl > 2 ? 'alert' : 'status' }, h('button.m-k', { 'aria-label': M.txt, click: () => { const n = q.m; if (fecht(H, n)) return; if (n.x !== undefined) H.game.focus(n.x, n.z); if (n.id === 'rank' || n.id === 'guild') H.buch.auf('hof'); if (n.id === 'ev:order') H.buch.auf('auftraege'); if (/^(pop|starving|foodLow|speiseWeg|bierWeg|segenWeg|ansprueche|wunsch)/.test(n.id)) H.buch.auf('volk'); }, on: { contextmenu: ev => { ev.preventDefault(); this.fort(q); } } }, h('span.m-b', F?.arms ? h('span.wapp', { html: rem(arms(F.arms, { size: 28 })) }) : I(M.bild, 26), z), x, ort && h('span.m-o', { html: ic('ort', 16) })), h('button.m-x', { click: () => this.fort(q), 'aria-label': 'Meldung schließen', html: ic('zu', 12) }));
    e.addEventListener('pointerenter', () => { q.halt = true; }); e.addEventListener('pointerleave', () => { q.halt = false; q.bis = Math.max(q.bis, jetzt() + 3000); }); this.L.unshift(q); this.el.prepend(e); const da = this.L.filter(q => !q.weg); if (da.length > MAX) this.fort(da.slice().reverse().sort((a, b) => a.m.lvl - b.m.lvl)[0]);
  }
  fort(q) { if (q.weg) return; q.weg = 1; q.e.classList.add('weg'); setTimeout(() => { q.e.remove(); const i = this.L.indexOf(q); if (i >= 0) this.L.splice(i, 1); }, 180); }
  // Leertaste: reihum zu den letzten Orten
  // Steht gerade ein Feind vor der Burg, führt der Alarm zuerst zu ihm und nicht zum Diebstahl von voriger Woche
  springe() { const S = this.H.sturm, L = S?.offen && S.verteidigt && S.akt > 0 && S.akt < 7 ? S.R : [], t = jetzt(); if (L.length && t - (this.sprung || -1e9) > 8000) { this.sprung = t; S.hin(L[0]); return; } if (!this.orte.length) return this.H.game.home(); const o = this.orte[this.oi % this.orte.length]; this.oi++; this.H.game.focus(o.x, o.z); }
  // Kurzer Zuruf über dem Baupult, gleicher Text zählt nur einmal
  toast({ txt: s, lvl = 2, key }) {
    // Der Zuruf bleibt mehrere Sekunden lang stehen. Die laufende Uhr steht am Zeiger und an der Sanduhr.
    const rest = this.H.w && friede(this.H.w);
    if (rest) {
      const { kampf, nah } = schonTexte(rest);
      if (s === kampf || s === nah) {
        key = 'schon';
        s = s === kampf ? 'In der Schonzeit darfst du andere Burgherren nicht angreifen.' : 'Schonzeit. Wähle ein Ziel weiter weg von der Burg.';
      }
    }
    // Nur die Holzfällerwarnung aus der Bauvorschau an den Vorrat binden.
    const { w, p, game } = this.H, m = game.mode;
    const fehlt = lvl === 2 && !key && m?.k === 'build' && m.b === 'woodcutter'
      && (w?.mission?.id === 'm01' || game.setup?.kind === 'sandbox') && K.sperre(w, p, m.b);
    const holz = fehlt?.g === 'wood' && fehlt.txt === s ? p.goods.wood : null;
    if (holz != null) key = 'holzfaeller';
    const t = jetzt(), a = this.T.find(q => q.s === s || (key && key === q.key));
    if (a) {
      if (holz != null && a.holz == null) { a.e.className = 'zuruf z2'; bild(a.e.firstChild, 'warnung', 18); }
      a.holz = holz;
      if (a.s !== s) { a.s = s; a.e.lastChild.textContent = s; }
      a.bis = t + 2600; a.e.classList.remove('stoss'); void a.e.offsetWidth; a.e.classList.add('stoss'); return;
    }
    const e = h('.zuruf.z' + lvl, I(lvl > 1 ? 'warnung' : 'hinweis', 18), h('span', s));
    this.t.append(e); this.T.push({ s, key, e, holz, bis: t + 2600 + s.length * 22 });
    while (this.T.length > 3) this.T.shift().e.remove();
  }
  // Eine Rücknahme sofort im selben Zuruf quittieren. Reisig ändert nur die Fehlmenge.
  holzstand(zurueck = 0) {
    const q = this.T.find(q => q.holz != null);
    if (!q) return;
    const t = jetzt(), { w, p } = this.H;
    if (t > q.bis) return this.entferneZuruf(q);
    const fehlt = K.sperre(w, p, 'woodcutter');
    if (fehlt) {
      q.holz = fehlt.g === 'wood' ? p.goods.wood : null;
      q.e.lastChild.textContent = q.s = fehlt.txt;
      return;
    }
    if (!zurueck) return this.entferneZuruf(q);
    q.holz = null;
    q.e.lastChild.textContent = q.s = `${zurueck} Holz zurückerhalten.`;
    q.e.className = 'zuruf z1';
    bild(q.e.firstChild, 'hinweis', 18);
    q.bis = t + 2600;
  }
  entferneZuruf(q) { q.e.remove(); this.T.splice(this.T.indexOf(q), 1); }
  tick() {
    const t = jetzt(), steht = this.H.game.paused;
    for (const q of [...this.L]) { if (steht) q.bis += 250; if (!q.halt && !q.weg && t > q.bis) this.fort(q); }
    for (const q of [...this.T]) {
      if (t > q.bis) this.entferneZuruf(q);
      else if (q.holz != null && this.H.p.goods.wood !== q.holz) this.holzstand();
    }
  }
}

// ---------- Sprechblase ----------
export class Blase {
  constructor(H) {
    this.H = H; this.Q = []; this.an = null; this.B = new Map(); this.bild = h('.bildnis.bl-b', { 'aria-hidden': 'true' }); this.name = h('b.bl-n'); this.text = h('p.bl-t'); this.wapp = h('span.wapp', { 'aria-hidden': 'true' });
    const wort = h('.bl-r', { id: 'bl-wort', role: 'status', 'aria-atomic': 'true' }, h('.bl-k', this.wapp, this.name), this.text);
    this.ort = h('button.bl-ort', { hidden: true }, I('ort', 20));
    this.mehr = h('button.bl-m');
    const ziel = e => e.target.closest('button, .bl-b, .bl-r, .blase');
    this.el = h('section.blase.pergament', { hidden: true, role: 'group', 'aria-label': 'Nachricht', 'aria-describedby': wort.id, on: {
      // Beim Ziehen zwischen zwei Knöpfen meldet der Browser einen Klick aufs Pergament.
      pointerdown: e => { this.druck = ziel(e); },
      click: e => {
        if (!this.an || H.game.paused || (e.detail && this.druck !== ziel(e))) return;
        if (e.detail) this.zurueck();
        // Text und Bildnis führen wie bisher zum Ort. Pfeil und Kreuz blättern ohne Kamerafahrt.
        this.weiter(!this.mehr.contains(e.target));
      },
      focusin: e => {
        const von = e.relatedTarget;
        if (H.el.contains(von) && !this.el.contains(von) && !H.fenster.el.contains(von)) this.vorher = von;
      },
      focusout: () => { this.taste = null; },
      keydown: e => this.druecken(e),
      keyup: e => { if (this.taste === e.code) { this.taste = null; e.target.click(); } },
    } }, this.bild, wort, this.ort, this.mehr);
    // Nach einer Szene erreicht Tab den kurzen Hinweis vor dem ganzen Baupult.
    H.el.prepend(this.el); H.hoer('say', e => this.sag(e));
  }
  zurueck() {
    if (this.el.contains(document.activeElement)) {
      if (this.H.el.contains(this.vorher)) this.vorher.focus({ preventScroll: true });
      if (this.el.contains(document.activeElement)) document.activeElement.blur();
    }
    this.vorher = null;
  }
  // Erst beim Loslassen auslösen. Sonst trifft eine gehaltene Taste auch den nächsten Satz
  // oder nach dem Schließen den Knopf, zu dem der Fokus zurückkehrt.
  druecken(e) {
    if (!['Enter', 'NumpadEnter', 'Space'].includes(e.code) || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopPropagation(); e.preventDefault();
    if (!e.repeat) this.taste = e.code;
  }
  knoepfe() {
    const mehr = this.Q.length > 0, wort = mehr ? 'Weiter' : 'Nachricht schließen';
    bild(this.mehr, mehr ? 'weiter' : 'zu', 18);
    att(this.mehr, 'aria-label', wort); att(this.mehr, 'title', wort);
    const hin = mehr ? 'Zum Ort springen und weiter' : 'Zum Ort springen und schließen';
    att(this.ort, 'aria-label', hin); att(this.ort, 'title', hin);
  }
  // Bildnisse schon hinter dem Ladebild malen, sonst stockt das Spiel beim ersten Wort eines Burgherrn
  neu() { this.auftaktAus(); this.Q = []; this.an = this.vorher = this.taste = null; this.zuT = 0; zeig(this.el, false); const { H } = this; for (const who of ['beraterin', ...H.w.pl.filter(p => p.ai?.lord).map(p => p.lord || p.ai.lord)]) { const F = figur(H, who); for (const m of who === 'beraterin' ? ['neutral', 'besorgt'] : ['neutral', 'zornig']) this.bildnis(F, m); } }
  // Weggeklickte und beim Laden verlassene Sätze dürfen nicht in den
  // nächsten hineinsprechen. Einen laufenden Ruf der Wache ausreden lassen.
  auftaktAus() {
    if (!this.an?.auftakt) return;
    const v = this.H.game.stimme;
    if (!v || v.reading) return;
    if (v.redner?.rang === 3) v.still(true);
    else if (v.naechst?.rang === 3) v.sprich('', '');
  }
  bildnis(F, m) { const k = `${F.id}|${m}|${F.farbe || ''}`; let e = this.B.get(k); if (!e) { if (this.B.size > 31) this.B.clear(); const t = document.createElement('div'); t.innerHTML = rem(portrait(F.id, m, { size: 104, crop: 'kopf', ...(F.farbe ? { color: F.farbe } : null) })); this.B.set(k, e = t.firstElementChild); } return e; }
  sag(e) {
    const { H } = this, F = figur(H, e.who), key = e.key || e.id; let s = e.txt; if (!s) { const L = K.LN.LINES?.[F.id]?.[key]; if (!L?.length) return; s = L[((H.w.t / 7) | 0) % L.length]; }
    const q = { F, s, m: e.mood || MIENE[key] || 'neutral', x: e.x, z: e.z, key, w: H.w, t: H.w.t, auftakt: e.auftakt };
    // Wer spricht, spricht aus. Die vier Plätze für Spielhinweise bleiben auch
    // bei „Nie“ frei, vor den noch nicht begonnenen Sätzen des Auftakts.
    if (q.auftakt) this.Q.push(q);
    else {
      const i = this.Q.findIndex(a => a.auftakt), n = i < 0 ? this.Q.length : i;
      this.Q.splice(n, 0, q);
      if (n >= 4) this.Q.shift();
    }
    if (this.an) this.knoepfe();
    else if (!q.auftakt || !H.w.flags.pr || H.w.t >= BAL.TPS) this.weiter();
  }
  // Ein neuer Abschnitt beginnt: Sätze von vorher reden von gestern
  vergiss(vor) {
    this.Q = this.Q.filter(q => q.t >= vor);
    if (this.an && this.an.t < vor) this.weiter(); else if (this.an) this.knoepfe();
  }
  weiter(hin) {
    const { H } = this;
    this.taste = this.druck = null;
    if (hin !== undefined) this.auftaktAus();
    if (hin && this.an && !this.ort.hidden) H.game.focus(this.an.x, this.an.z);
    // Im Kapitel im Schnellgang: Wer über eine Minute gewartet hat, redet von gestern.
    while (this.Q.length && !this.Q[0].auftakt && this.Q[0].w === H.w && H.w.flags.pr && H.w.t - this.Q[0].t > (H.w.flags.pr === 'ton' ? 250 : 700)) this.Q.shift();
    const q = this.an = this.Q.shift() || null;
    if (!q) {
      this.zurueck();
      this.ort.disabled = this.mehr.disabled = true;
      this.el.classList.add('weg'); this.zuT = jetzt() + 200; return;
    }
    const { F } = q, W = !!F.arms && F.id !== 'beraterin', ort = Number.isFinite(q.x) && Number.isFinite(q.z);
    const b = this.bildnis(F, q.m); if (this.bild.firstChild !== b) this.bild.replaceChildren(b);
    male(this.wapp, W ? JSON.stringify(F.arms) : '', () => (W ? rem(arms(F.arms, { size: 20 })) : '')); zeig(this.wapp, W);
    this.el.classList.remove('weg'); this.zuT = 0; zeig(this.el, true);
    txt(this.name, F.n); txt(this.text, q.s);
    this.ort.disabled = this.mehr.disabled = false;
    this.knoepfe();
    if (!ort && document.activeElement === this.ort) this.mehr.focus({ preventScroll: true });
    zeig(this.ort, ort);
    this.el.style.setProperty('--team', F.farbe || 'var(--gold-dunkel)'); this.el.classList.remove('neu'); void this.el.offsetWidth; this.el.classList.add('neu');
    this.bis = jetzt() + 2600 + q.s.length * (H.game.settings.speech ? 84 : 62); H.game.emit('gesagt', { id: F.id, txt: q.s }); this.tick();
  }
  tick() {
    if (this.zuT && jetzt() > this.zuT) { this.zuT = 0; zeig(this.el, false); }
    // Die Kapiteltafel ruft in der ersten Spielsekunde. Auch ohne diesen
    // Ruf darf der Auftakt nicht in der Warteschlange hängen bleiben.
    if (!this.an) {
      if (this.Q.length && this.H.w.t >= BAL.TPS) this.weiter();
      return;
    }
    if (this.H.game.paused || this.H.kapitel?.karte?.offen) { this.bis += 250; return; }
    if (jetzt() <= Math.max(this.bis, this.H.game.redetBis || 0) || this.el.contains(document.activeElement)) return;
    // Bei spätem Dekodieren kann die Aufnahme länger laufen als angekündigt.
    if ((this.an.auftakt || this.Q[0]?.auftakt) && this.H.game.stimme?.redner?.rang === 3) return;
    this.weiter();
  }
}

// ---------- Trupps auf Ziffern ----------
function savedGroups(w, ids) {
  const patients = litterIds(w);
  if (!patients.length) return K.gruppen(w, ids);
  const wounded = ids.filter(id => patients.includes(id));
  if (!wounded.length) return K.gruppen(w, ids);
  const escorts = K.gruppen(w, ids.filter(id => !patients.includes(id)));
  const [group] = K.gruppen(w, wounded);
  return [...escorts, { ...group, icon: 'leben', label: wounded.length === 1 ? 'Verwundeter' : 'Verwundete' }];
}

export class Gruppen {
  constructor(H) { this.H = H; this.el = h('.trupps', { role: 'group', 'aria-label': 'Trupps' }); this.zeit = 0; this.letzte = -1; H.unten.prepend(this.el); }
  neu() { this.letzte = -1; this.tick(); }
  leb(i) { const { w, game } = this.H, L = (game.groups[i] || []).filter(id => { const u = w.unit(id); return u && u.hp > 0; }); if (L.length !== (game.groups[i] || []).length) game.groups[i] = L; return L; }
  tick() { const { H } = this, { w } = H; if (!w) return; const S = new Set(H.game.sel.units), A = []; for (const i of TASTEN) { const L = this.leb(i); if (L.length) A.push({ i, L }); } liste(this.el, A, q => q.i, q => this.chip(q.i), (e, q) => e.stell(q, S)); zeig(this.el, A.length > 0);
    const save = H.wahl.el.querySelector('[data-ui="cmd:gruppe"]');
    if (save && save.disabled !== (A.length === TASTEN.length)) save.disabled = A.length === TASTEN.length;
  }
  chip(i) { const { H } = this, n = h('b.zahl'), b = h('span.bi'), l = h('i.lin.gut', h('i')), e = h('button.trupp', { ui: 'trupp:' + i, click: e => this.ruf(i, e.shiftKey, e.detail === 2), on: { contextmenu: ev => { ev.preventDefault(); this.merke(i); } }, tip: () => { const G = savedGroups(H.w, this.leb(i)); return [kopf(`Trupp ${i}`, { taste: String(i) }), ...G.map(g => zeile(g.label || UNITS[g.u].n, g.ids.length)), fuss('Doppelklick: hinspringen. Mit Umschalttaste: zur Auswahl dazu. Rechtsklick: durch die Auswahl ersetzen.')]; } }, h('kbd', i), b, n, l); e.stell = ({ L }, S) => { const G = savedGroups(H.w, L).sort((a, b) => b.ids.length - a.ids.length); bild(b, G[0]?.icon || G[0]?.u || 'heer', 22); txt(n, L.length); sty(l, '--w', kl(G.reduce((a, g) => a + g.hp, 0) / Math.max(1, G.reduce((a, g) => a + g.mhp, 0)), 0, 1).toFixed(2)); const selected = L.every(id => S.has(id)); cls(e, 'an', selected); att(e, 'aria-pressed', String(selected)); }; return e; }
  ruf(i, dazu, doubleClick = false) {
    const { game } = this.H, ids = this.leb(i), now = jetzt();
    if (!ids.length) return false;
    if (dazu) game.prune();
    const current = game.sel.units;
    if (!dazu && (doubleClick || (this.letzte === i && now - this.zeit < 420)) && current.length === ids.length && ids.every(id => current.includes(id))) this.hin(i);
    else game.select(dazu ? [...game.soldiers, ...ids] : ids, { einzeln: true });
    this.letzte = dazu ? -1 : i; this.zeit = now; return true;
  }
  hin(i) { focusTroops(this.H, this.leb(i).map(id => this.H.w.unit(id))); }
  merke(i) {
    const { game } = this.H;
    // The last selected soldier can die between two selection refreshes.
    game.prune();
    const S = game.soldiers;
    if (!S.length) return;
    if (i === undefined) i = TASTEN.find(n => !this.leb(n).length);
    if (i === undefined) return game.play('deny');
    for (const g of game.groups) for (const id of S) { const k = g.indexOf(id); if (k >= 0) g.splice(k, 1); }
    game.groups[i] = [...S]; this.letzte = -1; this.tick();
    const count = litterIds(game.world).filter(id => S.includes(id)).length;
    let label = S.length === 1 ? 'Ein Kämpfer' : S.length + ' Kämpfer';
    if (count === S.length) label = count === 1 ? 'Ein Verwundeter' : count + ' Verwundete';
    else if (count) label = S.length + ' Leute';
    this.H.meld.toast({ txt: `${label} auf der Taste ${i}`, lvl: 1, key: 'squad' }); game.play('click');
  }
}
