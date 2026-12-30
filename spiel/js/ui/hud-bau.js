// Baupult: Kategorien, Karten mit Bild, Preis und Kürzel, Suche, Werkzeuge. Tasten: B öffnet, dann Ziffer = Kategorie, Buchstabe = Karte.
import { h, I, txt, cls, sty, att, zeig, kopf, taste, beiTastatur } from './hud-core.js';
import { CATS, MENU, BLD, WALLS, WALL_BY_K } from '../data/buildings.js';
import { GOODS, LOT } from '../data/goods.js';
import * as BAL from '../data/balance.js';
import * as K from './hud-info.js';
import { tipBau, bruch } from './hud-tips.js';
import { arms, thumb } from './art/index.js';
import { PARTEIEN } from '../data/parteien.js';
import { TURMFORM, handschrift, turmform } from '../data/turmformen.js';
import { baubild, parteibauten } from './baubild.js';

// Zwei Buchstabenreihen der Tastatur liegen wie die zwei Kartenreihen (spalten in hud-info.js)
export const REIHE = [['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash']];
export const bautaste = code => code === 'KeyP' ? 'Umschalt + ' + taste(code) : taste(code);
const WIRKT = { inn: 'laune4', priest: 'faith', dance: 'honour', cook: 'honour' }; // Betriebe ohne Ware: was dabei herauskommt
const KAT = Object.keys(CATS), falt = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
// Weiche Trennstellen für lange Namen auf schmalen Karten
export const weich = s => s.replace(/([a-zäöüß]{4,})(springolf|mange|graben|zwinger|garten|hütte|hof|schmied|macher|räumer|fängerin|käfig|brunnen|scheune|bühne|platz|lager|haus|mauer|treppe|turm|stämme|bastion|brücke|kessel|ausguck|siederei|gespann|speicher|stube|wache|mast|stock|teich|schütze|aufgebot|spießer)$/i, '$1\u00ad$2');
export const { spalten } = K;

const quelle = Object.fromEntries(MENU.res.flatMap(t => K.fluss(t).aus.map(g => [g, t])));
const sturmtaste = { KeyR: 'ruf', KeyF: 'flicken', KeyT: 'riegel' };

// Bei 0,34 Pech reicht eine Einheit nur für zwei Kacheln.
const preisText = v => v < 1 && v !== 0.5 ? String(v).replace('.', ',') : bruch(v);

export class Baupult {
  constructor(H) {
    this.H = H; this.kat = 'res'; this.scharf = false; this.suche = ''; this.karten = new Map(); this.partei = ''; this.L = { ...MENU }; const g = H.game;
    this.tabs = KAT.map((k, i) => h('button', { ui: 'cat:' + k, role: 'tab', click: () => { this.waehle(k); H.game.clearSel(); }, 'aria-selected': 'false', tip: () => [kopf(CATS[k].n, { taste: this.kuerzel('Digit' + (i + 1)) }), h('p', CATS[k].d + '.')] }, I('kat:' + k, 20), h('span', CATS[k].n), h('kbd.kz.kat', { 'aria-hidden': 'true' }, i + 1)));
    this.feld = h('input.feld.suchfeld', { ui: 'build:suche', placeholder: 'Alle durchsuchen', 'aria-label': 'Bauten aller Ränge suchen', on: { input: () => this.such(this.feld.value), focus: () => { this.schaerfe(false); H.game.clearSel(); }, keydown: e => { if (e.code === 'Escape') { e.stopPropagation(); this.leer(); } if (e.code === 'Enter') { const e1 = this.gitter.querySelector('.karte:not(.zu)'); if (e1) { e1.click(); this.leer(); } } } } });
    this.reiter = h('.bau-reiter', { role: 'tablist' }, this.tabs, h('label.suche', I('suche', 16), this.feld));
    this.gitter = h('.bau-gitter', { role: 'group', 'aria-label': 'Bauauswahl' });
    const wz = (ui, b, n, code, click, d) => h('button.knopf.bild.klein', { ui: 'tool:' + ui, click, 'aria-label': n, tip: () => [kopf(n, { taste: this.kuerzel(code) }), ...[d()].flat()] }, I(b, 20));
    this.weg = wz('raze', 'raze', 'Abreißen', null, () => g.setMode(g.mode?.k === 'raze' ? null : { k: 'raze' }), () => h('p', `Gebäude und Mauern abtragen. Die Hälfte der Baustoffe kommt zurück, in den ersten ${BAL.UNDO_TICKS / BAL.TPS} Sekunden alles.`));
    this.rep = wz('repair', 'reparieren', 'Reparieren', null, () => g.setMode(g.mode?.k === 'repair' ? null : { k: 'repair' }), () => h('p', 'Beschädigtes anklicken oder Mauern überstreichen. Kostet Holz und Stein, geht nur ohne Feinde in der Nähe.'));
    this.zur = wz('undo', 'zurueck', 'Zurücknehmen', 'Backspace', () => this.rueck(), () => { const u = this.letzter(); return u?.weg ? [h('p', `Abriss (${u.b ? BLD[u.b.t].n : u.W.length ? WALL_BY_K[u.W[0][1]].n : 'Graben'}): steht dann wieder, noch ${Math.ceil((BAL.UNDO_TICKS - (this.H.w.t - u.t)) / BAL.TPS)} Sekunden.`)] : u ? [h('p', `${u.id ? BLD[this.H.w.bld(u.id)?.t]?.n || 'Letzter Bau' : WALLS[u.k].n}: alles zurück, noch ${Math.ceil((BAL.UNDO_TICKS - (this.H.w.t - u.t)) / BAL.TPS)} Sekunden.`)] : h('p', 'Nimmt den letzten Bau oder Abriss zurück, solange der Mörtel noch feucht ist.'); });
    this.pult = h('.pult-t.tafel.schlicht', this.gitter, h('.werkzeug', this.weg, this.rep, this.zur)); this.el = h('section.pult', { 'aria-label': 'Baumenü' }, this.reiter, this.pult); H.unten.append(this.el);
    for (const k of KAT) MENU[k].forEach((t, i) => this.karten.set(t, this.karte(t, i, MENU[k].length)));
    beiTastatur(() => this.tick());
    this.feld.addEventListener('blur', () => this.tick());
  }
  kuerzel(code) {
    const { wahl, sturm, buch, game } = this.H;
    if (!code || this.sucht || wahl?.offen || buch?.offen || game.paused || this.H.offenesFenster) return '';
    if (code === 'Backspace') return !this.scharf && this.letzter() ? taste(code) : '';
    // Bei einer Belagerung haben die gerade verfügbaren Sofortbefehle Vorrang.
    if (sturm?.offen && sturm.verteidigt && sturm.akt && sturm.akt !== 7 && sturm.shortcuts.has(sturmtaste[code])) return '';
    return this.scharf ? bautaste(code) : `${taste('KeyB')} → ${bautaste(code)}`;
  }
  karte(t, i, n) {
    const H = this.H, d = K.ding(t), f = K.fluss(t), sp = spalten(n), code = REIHE[(i / sp) | 0]?.[i % sp], kz = h('kbd.kz');
    const aus = f.aus.length ? f.aus.slice(0, 3) : f.ein.length ? [WIRKT[d.job?.k] || 'laune4'] : [];
    // Bei drei Erzeugnissen ohne Zutaten brauchen die Waren den Platz des Pfeils.
    const pfeil = f.ein.length || (aus.length && aus.length < 3);
    const fl = h('span.fl', f.ein.map(g => I(g, 16)), pfeil ? I('pfeil', 10) : null, aus.map(g => I(g, 16)));
    const preis = Object.entries(d.cost).map(([g, v]) => {
      const text = preisText(v);
      return { g, v, text, el: h('span', I(g, 13), text) };
    });
    const voll = d.max && h('span', { hidden: true }, I('schloss', 13), `${d.max}/${d.max}`);
    const summe = h('span.pr', preis.map(x => x.el), voll);
    // Über zweizeiligen Namen passen drei Preise nur ohne Zwischenraum.
    if (preis.length >= 3) summe.style.rowGap = '0';
    const bild = h('span.kb', { style: { background: thumb(t) } });
    const e = h('button.karte', { ui: 'build:' + t, click: () => this.nimm(t), tip: () => {
      // Der Hinweis zum Lernziel steht direkt über der Karte.
      const ziel = H.lehre?.ziel?.includes(e.dataset.ui) && !H.lehre.wort.hidden;
      att(e, 'data-tipseite', ziel ? 'rechts' : null);
      return tipBau(H, t, this.kuerzel(code));
    }, 'aria-label': d.n, on: { pointerenter: () => this.zeigKette(t), pointerleave: () => this.zeigKette(null) } }, bild, h('span.kn', weich(d.n)), summe, fl, kz, h('span.schl', I('schloss', 14), `Rang ${d.rank}`));
    if (d.partei) { e.classList.add('eigen'); e.append(h('span.kw', { html: arms(PARTEIEN[d.partei].wappen, { size: 18 }), 'aria-hidden': 'true' })); }
    return { t, e, bild, preis, voll, kz, code, sp };
  }
  neu() {
    this.leer();
    this.schaerfe(false);
    this.eigene();
    this.rows = null;
    this.waehle('res');
  }
  // Eigenes Bauwerk der Partei dazulegen oder wegnehmen. In den Preußen-Kapiteln bestimmt die Mission, was gebaut werden darf
  eigene() {
    const { w, p } = this.H, P = w?.flags.pr ? '' : p?.partei || ''; if (P === this.partei) return; this.partei = P;
    for (const k of KAT) { const N = K.bauReihe(k, P), alt = this.L[k]; if (N === alt) continue; for (const t of alt) if (BLD[t]?.partei) this.karten.delete(t); this.L[k] = N; N.forEach((t, i) => this.karten.set(t, this.karte(t, i, N.length))); if (k === this.kat) this.kat = ''; }
  }
  waehle(k) {
    if (this.rows && !this.rows[k].length) return;
    this.kat = k;
    this.feld.value = '';
    this.such('');
  }
  such(s) { this.suche = falt(s.trim()); this.tick(); }
  get gefiltert() { return !!this.suche; }
  results(s) {
    const { p, w } = this.H;
    const cards = w.flags.pr ? this.rows[this.kat] : [...this.karten.keys()];
    return cards.filter(t => {
      if (p.locked?.includes(t)) return false;
      const d = K.ding(t), f = K.fluss(t);
      return s === 'rang ' + d.rank || falt(d.n).includes(s) || falt(d.d).includes(s) || [...f.ein, ...f.aus].some(g => falt(K.ware(g)).startsWith(s));
    }).sort((a, b) => falt(K.ding(b).n).includes(s) - falt(K.ding(a).n).includes(s));
  }
  refresh(w, p) {
    // Keep the full menu for shortcuts. Affordability never changes a card's position.
    const locks = p.locked?.join(',');
    if (!this.rows || this.rank !== p.rank || this.locks !== locks) {
      this.rank = p.rank;
      this.locks = locks;
      this.rows = {};
      for (const [i, k] of KAT.entries()) {
        // The chapter panel exposes only castle works in the first chapter and no build tabs in the next two.
        const visible = !w.flags.pr || (w.flags.pr === 'hunger' && k === 'castle');
        this.rows[k] = visible ? this.L[k].filter(t => w.unlocked(p.id, t)) : [];
        zeig(this.tabs[i], this.rows[k].length);
      }
      this.categories = KAT.filter(k => this.rows[k].length);
      if (!this.rows[this.kat]?.length) this.kat = this.categories[0] || 'res';
    } else if (this.category === this.kat && this.query === this.suche) return;
    this.category = this.kat;
    this.query = this.suche;
    const list = this.gefiltert ? this.results(this.suche) : this.rows[this.kat];
    // The chapter panel has its own fixed three-column layout.
    const count = w.flags.pr || w.opt.vorrat ? this.L[this.kat].length : list.length;
    const sp = this.gefiltert ? Math.max(6, Math.ceil(Math.min(list.length, 24) / 2)) : spalten(count);
    this.gitter.style.setProperty('--sp', sp);
    this.gitter.className = 'bau-gitter' + (sp <= 4 ? ' breit' : sp <= 7 ? ' mittel' : '');
    this.eng = sp > 7 && !w.flags.pr;
    const cards = list.slice(0, 24).map(t => this.karten.get(t).e);
    this.gitter.replaceChildren(...(cards.length ? cards : [h('p.leise.nix', this.gefiltert ? 'Nichts gefunden.' : 'Keine Bauten verfügbar.')]));
  }
  leer() { this.feld.value = ''; if (this.gefiltert) this.such(''); this.suche = ''; if (document.activeElement === this.feld) this.feld.blur(); }
  get sucht() { return document.activeElement === this.feld || this.gefiltert; }
  zeigKette(t) { const S = t ? K.kette(t) : null; if (!S && !this._k) return; this._k = !!S?.size; for (const [u, c] of this.karten) cls(c.e, 'kette', S?.has(u)); }
  nimm(t) { const { H } = this, s = K.sperre(H.w, H.p, t), m = H.game.mode; this.schaerfe(false); if (s && s.k !== 'fehlt') { H.meld.toast({ txt: s.txt, lvl: 2 }); H.game.play('deny'); return; } if ((m?.k === 'build' && m.b === t) || (m?.k === 'wall' && m.w === t)) return H.game.setMode(null); H.game.play('click'); H.game.setMode(WALLS[t] ? { k: 'wall', w: t } : { k: 'build', b: t, rot: 0 }); }
  letzter() { const w = this.H.w, u = this.H.p.undo?.at(-1); return u && w.t - u.t <= BAL.UNDO_TICKS ? u : null; }
  rueck() {
    const { game, meld, p } = this.H;
    if (!this.letzter()) return meld.toast({ txt: 'Es gibt nichts zurückzunehmen', lvl: 1 });
    const vorher = p.goods.wood;
    if (game.cmd({ t: 'undo' }).ok && p.goods.wood > vorher) meld.holzstand(p.goods.wood - vorher);
  }
  schaerfe(on) {
    // Shortcut labels belong to the category, never to the cross-category search results.
    if (on && this.gefiltert) this.leer();
    this.scharf = on;
    cls(this.el, 'scharf', on);
    if (this.rows) this.tick();
  }
  // Aktuelle Bauart (für die Hinweiszeile und die Lernhilfe)
  kategorieVon(t) { return KAT.find(k => this.L[k].includes(t)); }
  mode() { const m = this.H.game.mode, t = m?.k === 'build' ? m.b : m?.k === 'wall' ? m.w : null; for (const [u, c] of this.karten) cls(c.e, 'an', u === t); cls(this.weg, 'an', m?.k === 'raze'); cls(this.rep, 'an', m?.k === 'repair'); if (t && !this.gefiltert) { const k = this.kategorieVon(t); if (k && k !== this.kat) this.waehle(k); } }
  taste(e) { // nur solange das Pult scharf ist
    if (!this.scharf) return false;
    const c = e.code;
    if (/^Digit[1-7]$/.test(c)) {
      const k = KAT[+c[5] - 1];
      if (this.rows[k].length) this.waehle(k);
      else this.schaerfe(false);
      return true;
    }
    if (c === 'Tab') {
      const tabs = this.categories;
      if (tabs.length) this.waehle(tabs[(tabs.indexOf(this.kat) + (e.shiftKey ? tabs.length - 1 : 1)) % tabs.length]);
      return true;
    }
    const t = this.rows[this.kat].find(u => this.karten.get(u).code === c);
    if (t) { this.nimm(t); return true; }
    return /^Key|^Bracket|^Semi|^Quote|^Back/.test(c);
  }
  // Nur im offenen Hinweis nach einem Lieferweg suchen, nie für das ganze Gitter.
  nachschub(g, kosten) {
    const { w, p } = this.H;
    if (g === 'gold') return w.flags.pr || w.opt.vorrat ? '' : 'Abgaben im Herrschaftsbuch unter „Volk“ prüfen.';
    const t = quelle[g];
    if (!t) return '';
    const platz = w.room(p.id, g);
    if (platz < 1) return w.stores(p.id, 'stock').length ? `Im Lager Platz für ${K.ware(g)} schaffen.` : 'Es fehlt ein fertiger Lagerplatz.';
    const m = w.handel(p.id);
    if (m !== null && GOODS[g].buy && platz >= LOT) {
      const gold = Math.ceil(GOODS[g].buy * LOT * (1 - m));
      if (p.gold >= gold + (kosten.gold || 0)) return `Im Handel kosten ${LOT} ${K.ware(g)} ${gold} Gold.`;
    }
    const betriebe = w.blds.filter(b => b.pl === p.id && b.t === t);
    if (betriebe.length) {
      const lage = betriebe.length === 1 && K.lage(w, betriebe[0]);
      return lage && (lage.s || betriebe[0].prog < 1) ? `${BLD[t].n} · ${lage.txt}` : `Nachschub an ${K.ware(g)} · ${BLD[t].n}`;
    }
    if (this.rows.res.includes(t) && !K.sperre(w, p, t)) return `„${BLD[t].n}“ unter „${CATS.res.n}“ wählen.`;
    const u = this.letzter(), b = u?.id && !u.weg && w.bld(u.id);
    return b && b.pl === p.id && !b.burn && u.cost?.[g] ? `„${BLD[b.t].n}“ lässt sich noch zurücknehmen. Das gibt ${u.cost[g]} ${K.ware(g)} zurück.` : '';
  }
  tick() {
    const { w, p } = this.H; if (!w || this.el.hidden) { this.kopfzeile(); return; } this.refresh(w, p); this.kopfzeile();
    const schrift = handschrift(p);
    for (const e of this.gitter.children) {
      const t = e.dataset.ui?.slice(6), c = this.karten.get(t);
      if (!c) continue;
      // Wie im Bauschatten. Nach dem Laden kann ein anderer Bestand dieselbe bver haben.
      if ((TURMFORM[t] || parteibauten.has(t)) && (c.spieler !== p || c.schrift !== schrift || c.bauweise !== p.bauweise || c.bver !== p.bver)) {
        c.spieler = p; c.schrift = schrift; c.bauweise = p.bauweise; c.bver = p.bver;
        baubild(c.bild, w, p.id, t, turmform(w, p.id, t));
      }
      // Bei Materialmangel bleibt die Vorschau bedienbar.
      const s = K.sperre(w, p, t), k = s?.k, zu = s && k !== 'fehlt', folge = zu ? '' : this.kuerzel(c.code);
      cls(e, 'zu', k === 'rang' || k === 'mission');
      cls(e, 'voll', k === 'max');
      cls(e, 'teuer', k === 'fehlt');
      att(e, 'aria-disabled', zu ? 'true' : null);
      if (c.voll) zeig(c.voll, k === 'max');
      // Auf schmalen Karten bleibt die Folge im Hinweis, bis B gedrückt wurde.
      zeig(c.kz, folge && (!this.eng || this.scharf));
      txt(c.kz, folge.replace('Umschalt + ', '⇧'));
      const info = k === 'fehlt' ? ['Nur Vorschau'] : [];
      for (const x of c.preis) {
        const da = K.hat(p, x.g), fehlt = !zu && da + 1e-6 < x.v;
        if (c.voll) zeig(x.el, k !== 'max');
        cls(x.el, 'fehlt', fehlt);
        sty(x.el, 'text-decoration', fehlt ? 'underline' : '');
        info.push(`${x.text} ${K.ware(x.g)}${WALLS[t] ? ' je Kachel' : ''}, Vorrat ${Math.floor(da + 1e-6)}${fehlt ? ', Fehlmenge ' + Math.ceil(x.v - da - 1e-6) : ''}`);
      }
      if (folge) info.push(folge.replace(' → ', ', dann '));
      att(e, 'aria-description', zu ? s.txt : info.join('. '));
    }
    att(this.zur, 'aria-disabled', this.letzter() ? null : 'true');
  }
  kopfzeile() {
    this.tabs.forEach((tab, i) => {
      att(tab, 'aria-selected', KAT[i] === this.kat && !this.gefiltert && !this.H.wahl?.offen ? 'true' : 'false');
      const folge = this.kuerzel('Digit' + (i + 1));
      att(tab, 'aria-description', folge ? folge.replace(' → ', ', dann ') : null);
      zeig(tab.lastChild, folge);
    });
  }
}
