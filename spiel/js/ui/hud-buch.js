// Herrschaftsbuch: Volk, Betriebe, Handel, Hof, Heer, Aufträge, Verlauf. Eine Doppelseite je Reiter.
import { h, I, ic, txt, cls, sty, att, zeig, bild, neu, liste, z0, z1, zk, vz, pz, wochen, knopf, regler, wahl, kopf, zeile, fuss, taste, kbd, tip, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { tipWare } from './hud-tips.js';
import { laune } from './hud-top.js';
import { hof, heer, auftraege, verlauf } from './hud-buch2.js';
import { feldbuch, feldziele, imFeld } from './hud-feldbuch.js';
import { linien } from './hud-bild.js';
import { thumb } from './art/index.js';
import { BLD, CATS, MENU } from '../data/buildings.js';
import { GOODS, FOODS, LUX, ARMS, STOCK, LOT } from '../data/goods.js';
import * as BAL from '../data/balance.js';

export const REITER = [['volk', 'Volk', 'leute'], ['betriebe', 'Betriebe', 'arbeit'], ['handel', 'Handel', 'handel'], ['hof', 'Hof', 'krone'], ['heer', 'Heer', 'heer'], ['auftraege', 'Aufträge', 'auftrag'], ['verlauf', 'Verlauf', 'verlauf']];
export const seiten = (l, r) => h('.bu-d', h('.bu-l', l), h('.bu-r', r));
export const titel = (t, ...r) => h('.bu-t', h('h3', t), ...r);

export class Buch {
  constructor(H) {
    this.H = H; this.seite = null; this.tabs = REITER.map(([k, n, b], i) => h('button', { ui: 'buch:' + k, role: 'tab', 'aria-selected': 'false', click: () => this.auf(k), tip: () => [kopf(n, { taste: String(i + 1) })] }, I(b, 20), h('span', n), h('kbd.kz.kat', i + 1)));
    this.in = h('.bu-i'); this.el = h('section.buch', { hidden: true, role: 'dialog', 'aria-label': 'Herrschaftsbuch' }, h('.bu-b', { role: 'tablist' }, this.tabs, h('button.bu-x', { click: () => this.zu(), 'aria-label': 'Schließen', tip: () => [kopf('Schließen', { taste: 'Esc' })], html: ic('zu', 16) })), h('.bu-p', this.in)); H.el.append(this.el);
  }
  neu() {
    this.zu();
    this.feld = imFeld(this.H);
    this.zuletzt = this.feld ? 'heer' : 'volk';
    this.tabs.forEach((b, i) => zeig(b, !this.feld || ['heer', 'auftraege', 'verlauf'].includes(REITER[i][0])));
    att(this.el, 'aria-label', this.feld ? 'Feldbuch' : 'Herrschaftsbuch');
  }
  get offen() { return !!this.seite; }
  um() { if (this.seite) this.zu(); else this.auf(this.zuletzt || 'volk'); }
  auf(s) {
    const { game, w } = this.H;
    if (!w) return;
    const seiten = this.feld ? { heer: feldbuch, auftraege: w.mission.id === 'field' ? feldziele : auftraege, verlauf }
      : { volk, betriebe, handel, hof, heer, auftraege, verlauf };
    if (!seiten[s]) s = 'heer'; // Alte Tastenkürzel für Handel und Volk führen im Feld zum Heer.
    if (s === this.seite) return;
    const war = this.seite;
    this.seite = this.zuletzt = s;
    this.v = seiten[s](this.H, this);
    this.in.replaceChildren(this.v.el); this.in.dataset.seite = s;
    this.tabs.forEach((b, i) => att(b, 'aria-selected', REITER[i][0] === s ? 'true' : 'false'));
    zeig(this.el, true); cls(this.H.el, 'buch-da', true); cls(this.H.top.bBuch, 'an', true); this.v.tick?.();
    if (!war) { this.el.classList.remove('neu'); void this.el.offsetWidth; this.el.classList.add('neu'); }
    game.play('page'); this.H.hinweis.hide();
    if (war) this.H.lehre?.tick(); else this.H.lehre?.weg();
  }
  zu() { if (!this.seite) return; this.seite = null; this.v = null; zeig(this.el, false); cls(this.H.el, 'buch-da', false); this.in.replaceChildren(); cls(this.H.top.bBuch, 'an', false); this.H.game.play('click'); this.H.lehre?.tick(); }
  frisch() { const s = this.seite; if (s) { this.seite = '-'; this.auf(s); } }
  tick() { this.v?.tick?.(); }
}

// ---------- Volk ----------
import { rationen } from './hud-tafel.js';
const GEFUEHL = [[85, 'Man singt auf der Straße. Teils sogar richtig.'], [70, 'Die Leute sind zufrieden.'], [60, 'Man beschwert sich im üblichen Rahmen.'], [50, 'Es wird gemurrt, aber geblieben.'], [30, 'Die Ersten packen ihre Karren.'], [0, 'Es ist auffallend still, und überall stehen Karren.']];
function volk(H) {
  const { game } = H, vor = {}, wert = h('b.zahl.vo-w'), ges = h('span.bi'), wort = h('p.vo-s'), bk = h('.balken.vo-b', { style: { '--marke': 0.5 } }, h('i')), L = h('.vo-l'), leer = h('p.leise', 'Im Augenblick ist allen alles gleich.'), sum = h('b.zahl'), dann = h('b.zahl'), tl = h('small.leise'), sz = h('.vo-z', h('span', 'Nächste Woche ', tl), sum, h('span.leise', 'auf'), dann);
  const reihe = f => { const n = h('span'), b = h('span.balken.schmal.mitte', h('i')), v = h('b.zahl'), e = h('.vz', { tip: () => { const r = K.postenRat(e.f); return [kopf(K.posten(e.f), { rechts: h('b.zahl.tr', vz(e.f.v)) }), e.f.n && h('p', h('b', e.f.n)), r?.d && h('p', r.d), r?.fix && fuss(r.fix)]; } }, n, b, v); e.stell = f => { e.f = f; txt(n, K.posten(f)); sty(b, '--w', kl(f.v / 12, -1, 1).toFixed(3)); cls(b, 'gut', f.v > 0); cls(b, 'schlecht', f.v < 0); txt(v, vz(f.v)); cls(v, 'plus', f.v > 0); cls(v, 'minus', f.v < 0); cls(e, 'vorschau', (f.id in { tax: 1, food: 1, variety: 1, regime: 1 }) && vor[{ tax: 'tax', food: 'ration', variety: 'ration', regime: 'regime' }[f.id]] !== undefined); }; void f; return e; };
  const RG = (k, t, L2, name, null0, zeilen, ist = () => H.p[k]) => { const w0 = h('h3'), rechts = h('span.zahl'), unten = h('span.leise'), S = L2.map((_, i) => h('i' + (i === null0 ? '.null' : ''))), e = regler({ n: L2.length, wert: ist(), ui: k, name: t, vor: i => { if (i === null) delete vor[k]; else vor[k] = i; malen(); }, setz: v => { delete vor[k]; game.cmd({ t: k, v }); malen(); } }), box = h('.rg', { ui: 'box:' + k }, h('.rg-k', w0, rechts), e, h('.rg-t', S), unten); return { box, stell(i = ist()) { e.stell(ist()); txt(w0, name(i)); const [r, u, gut] = zeilen(i); txt(rechts, r); cls(rechts, 'plus', gut > 0); cls(rechts, 'minus', gut < 0); txt(unten, u); cls(box, 'vorschau', vor[k] !== undefined); } }; };
  const tax = RG('tax', 'Abgaben', BAL.TAXES, K.abgabeName, 2, i => { const g = K.abgaben(H.w, H.p, i); return [`${vz(g, z0)} Gold je Woche`, BAL.TAXES[i].p ? `${vz(BAL.TAXES[i].p)} Beliebtheit` : 'ohne Wirkung auf die Beliebtheit', g]; }), ra = rationen(H, RG), re = RG('regime', 'Regiment', BAL.REGIME, K.regimentName, 3, i => { const r = BAL.REGIME[i]; return [`Arbeit ${pz(r.work)}`, r.work === 1 ? 'Alles geht seinen gewohnten Gang.' : `${r.work > 1 ? 'Es wird schneller gearbeitet' : 'Es wird gemächlicher gearbeitet'}, Truppen kämpfen mit ${pz(r.dmg)} Kraft.`, r.work - 1]; });
  const dk = (k, t, b, wie) => { const q = h('span.balken.schmal', h('i')), n = h('b.zahl'), e = h('.dk', { tip: () => [kopf(t), h('p', wie())] }, I(b, 20), h('span', t), q, n); return { e, stell() { const v = H.p.cov[k] || 0; sty(q, '--w', v.toFixed(3)); cls(q, 'gut', v > 0.6); cls(q, 'gold', v > 0.25 && v <= 0.6); cls(q, 'schlecht', v <= 0.25); txt(n, pz(v)); } }; };
  let vn = -1; const vl = h('.vo-v'), D = [dk('ale', 'Bier', 'ale', () => `Ein Wirtshaus reicht für ${BAL.INN_COVERS} Kehlen, solange Bier im Lager liegt.`), dk('faith', 'Glaube', 'faith', () => 'Anteil der Leute, die in den letzten sieben Wochen gesegnet wurden.')], bett = h('b.zahl'), frei = h('b.zahl'), krank = h('b.zahl');
  function malen() { const { w, p } = H, o = { ...vor }, s = K.stimmung(w, p, ra.stimmung(o)); txt(wert, z0(p.pop)); bild(ges, laune(p.pop), 52); txt(wort, GEFUEHL.find(q => p.pop >= q[0])[1]); sty(bk.firstChild.parentNode, '--w', (p.pop / 100).toFixed(3)); cls(bk, 'gut', p.pop >= 60); cls(bk, 'gold', p.pop >= 50 && p.pop < 60); cls(bk, 'schlecht', p.pop < 50); liste(L, s.L, f => f.id, reihe, (e, f) => e.stell(f)); zeig(leer, !s.L.length); txt(sum, vz(s.d, z1)); txt(tl, K.anteil(s)); cls(sum, 'plus', s.d > 0.04); cls(sum, 'minus', s.d < -0.04); txt(dann, z0(s.dann)); cls(sz, 'vorschau', Object.keys(o).length > 0); tax.stell(o.tax ?? p.tax); ra.stell(o.ration); re.stell(o.regime ?? p.regime); D.forEach(q => q.stell()); const beds = K.homes(w, p); txt(bett, `${p.people} von ${beds}`); cls(bett, 'minus', p.people > beds); txt(frei, z0(p.idle)); txt(krank, z0(p.sick || 0)); const X = p.hist, platz = s.L.length < 9 && X.length > 3; zeig(vl, platz); if (platz && vn !== X.length) { vn = X.length; const Y = X.slice(-52); vl.replaceChildren(h('.unterzeile', 'Beliebtheit der letzten Wochen'), linien([{ n: 'Beliebtheit', farbe: '#2c63ad', werte: Y.map(r => [r[0], r[1]]) }], { w: 460, h: 112, min: 0, max: 100, marke: [50, 'Kippt bei 50'], rechts: 78, links: 28, titel: 'Beliebtheit', xt: x => H.datum(x), xm: H.jahresmarken(Y) })); } }
  return { tick: malen, el: seiten([titel('Stimmung im Volk'), h('.vo-k', ges, wert, h('.vo-r', wort, bk)), h('.vo-lk', h('.unterzeile', 'Was dafür und was dagegen spricht')), L, leer, sz, h('p.leise.vo-h', 'Ab 50 ziehen Leute zu. Darunter gehen sie, und die Guten zuerst.'), vl], [titel('Anordnungen'), tax.box, ra.box, re.box, h('.unterzeile.vo-u', 'Versorgung'), ...D.map(q => q.e), h('.vo-g', h('span', I('b:house', 20), 'Betten belegt', bett), h('span', I('idle', 20), 'Ohne Arbeit', frei), h('span', I('sick', 20), 'Krank', krank))]) };
}

// ---------- Betriebe ----------
import { betriebsstand } from './hud-betriebe.js';

const FOLGE = ['food', 'res', 'craft', 'town', 'court', 'mil'];
function betriebe(H) {
  const { game } = H, L = h('.be-l.rollen'), HA = h('.be-h.rollen'), leer = h('p.bu-frei', I('smiths', 112), 'Keine fertigen Betriebe.');
  const besetzt = h('b.zahl'), offen = h('b.zahl'), frei = h('b.zahl'), rat = h('p.be-r'), hakt = titel('Wo es hakt');
  const spalten = '3rem clamp(3.5rem, 25cqi - 10.25rem, 5.25rem) 6.5rem';
  const sprung = e => {
    const ids = e.q.ids;
    e.letzte = ids[(ids.indexOf(e.letzte) + 1) % ids.length];
    const b = H.w.bld(e.letzte);
    if (b && b.pl === H.p.id) { game.selectBld(b.id); game.focus(b.cx, b.cz); }
  };
  function reihe({ t }) {
    const d = BLD[t], ertrag = K.fluss(t).aus.length, anzahl = h('b.zahl'), leute = h('span.zahl');
    const aus = h('span.be-a', { style: { 'flex-wrap': 'wrap', gap: '.25rem' } });
    const vor = I('vorrang', 16), stand = h('small'), schalter = h('input.schalter', { type: 'checkbox', on: { change: schalten } });
    const ort = h('button.be-k', { click: () => sprung(e), style: { gap: '.3125rem' }, tip: () => [
      kopf(d.n), h('p', d.d), e.q.prio > 0 && zeile('Mit Vorrang', e.q.prio), fuss('Der Reihe nach zu den Betrieben springen.')
    ] }, h('span.be-b', { style: { background: thumb(t) } }), anzahl, h('span.be-n', d.n), vor);
    const hebel = h('label', { style: { display: 'flex', 'align-items': 'center', 'justify-content': 'end', gap: '.5rem', cursor: 'pointer' },
      tip: () => [kopf(d.n), h('p', e.zustand), fuss(e.aktion)] }, stand, schalter);
    const e = h('.be-z', { style: { 'grid-template-columns': 'minmax(0, 1fr) ' + spalten } }, ort, leute, aus, hebel);
    function schalten() {
      if (!schalter.isConnected) return;
      if (!H.p.alive) return tick();
      const on = schalter.checked ? 1 : 0;
      // powerAll erfasst auch Baustellen und hebt selbst an schon eingeschalteten
      // Häusern die Gefahrensperre auf. In diesen Fällen nur die betroffenen umstellen.
      const alle = H.w.blds.filter(b => b.pl === H.p.id && b.t === t);
      if (alle.length && alle.every(b => b.prog >= 1 && b.on !== on)) game.cmd({ t: 'powerAll', b: t, on });
      else for (const b of alle) if (b.prog >= 1 && b.on !== on) game.cmd({ t: 'power', id: b.id, on });
      tick();
      if (H.hinweis.on === hebel) H.hinweis.show(hebel);
    }
    e.stell = q => {
      e.q = q;
      const n = q.ids.length, alle = q.an === n, teils = q.an > 0 && !alle, soll = q.an * d.w;
      txt(anzahl, n); zeig(vor, q.prio > 0);
      txt(leute, soll ? `${q.da}/${soll}` : '–'); cls(leute, 'minus', q.da < soll); cls(e, 'ruht', !q.an);
      txt(stand, teils ? `${q.an}/${n} an` : (n > 1 ? 'alle ' : '') + (alle ? 'an' : 'aus'));
      const ziel = n === 1 ? 'Betrieb' : n === 2 ? 'Beide' : 'Alle ' + n;
      const neuOffen = (n - q.an) * d.w;
      e.zustand = n > 1 ? `${q.an} von ${n} eingeschaltet.` : alle ? 'Eingeschaltet.' : 'Stillgelegt.';
      e.aktion = !H.p.alive ? 'Keine Befehle mehr möglich.' : alle
        ? ziel + ' anhalten. ' + (q.da === 1 ? 'Eine Arbeitskraft wird frei.' : q.da ? `${q.da} Arbeitskräfte werden frei.` : '')
        : ziel + ' einschalten. ' + (neuOffen === 1 ? 'Eine Stelle kommt hinzu.' : `${neuOffen} Stellen kommen hinzu.`);
      schalter.checked = alle; schalter.indeterminate = teils; att(schalter, 'disabled', !H.p.alive);
      sty(schalter, 'background-color', teils ? 'var(--gold-dunkel)' : '');
      att(schalter, 'aria-label', `${d.n}. ${e.zustand} ${e.aktion}`);
      const k = Object.entries(q.aus).filter(([, v]) => v > 0.04).sort((a, b) => b[1] - a[1]).slice(0, 2);
      const ersatz = q.karren ? 'per Gespann' : ertrag ? '–' : '';
      neu(aus, k.map(([g, v]) => g + zk(v)).join() || ersatz, () => k.length
        ? k.map(([g, v]) => h('span.posten', I(g, 18), zk(v))) : h('small.leise', ersatz));
    };
    return e;
  }
  function hindernis({ t }) {
    const grund = h('span'), hilfe = h('small', { style: { 'margin-top': '.25rem' } }), z = h('span.marke'), b = h('span.bi');
    const e = h('button.ha-z', { click: () => sprung(e), tip: () => [
      kopf(BLD[t].n), h('p', e.q.l.txt + '.'), e.q.hilfe && h('p', e.q.hilfe), fuss('Zum Gebäude springen.')
    ] }, h('span.be-b', { style: { background: thumb(t) } }, z), h('span.ha-t', h('b', BLD[t].n), grund, hilfe), b);
    e.stell = (q, erste) => {
      e.q = q; txt(grund, q.l.txt); txt(hilfe, erste && q.hilfe || ''); zeig(hilfe, erste && !!q.hilfe);
      txt(z, q.ids.length); zeig(z, q.ids.length > 1); bild(b, q.l.bild, 24); cls(e, 'schlimm', q.l.s > 2);
    };
    return e;
  }
  function tick() {
    const s = betriebsstand(H.w, H.p), zug = s.gruppen.get('oxpost'), reihen = [];
    const listeBauten = [...s.gruppen.values()].sort((a, b) => FOLGE.indexOf(BLD[a.t].cat) - FOLGE.indexOf(BLD[b.t].cat)
      || MENU[BLD[a.t].cat].indexOf(a.t) - MENU[BLD[b.t].cat].indexOf(b.t));
    let kat;
    for (const q of listeBauten) {
      const d = BLD[q.t];
      if (d.cat !== kat) { kat = d.cat; reihen.push({ kopf: kat }); }
      q.karren = d.job?.k === 'quarry' && zug && K.fluss(q.t).aus.some(g => zug.aus[g] > 0.04);
      reihen.push(q);
    }
    liste(L, reihen, q => q.kopf ? '#' + q.kopf : q.t, q => q.kopf ? h('.unterzeile.be-c', CATS[q.kopf].n) : reihe(q), (e, q) => e.stell?.(q));
    liste(HA, s.hakt, q => q.k, hindernis, (e, q) => e.stell(q, q === s.hakt[0]));
    zeig(leer, !reihen.length); zeig(kopfzeile, reihen.length);
    zeig(hakt, s.hakt.length); zeig(HA, s.hakt.length);
    txt(besetzt, z0(s.besetzt)); txt(offen, z0(s.offen)); cls(offen, 'minus', s.offen > 0); txt(frei, z0(s.frei));
    txt(rat, s.rat); zeig(rat, !!s.rat);
  }
  const kopfzeile = h('span.leise.be-ks', { style: { 'grid-template-columns': spalten, 'padding-right': '.375rem' } },
    h('span', 'Besetzt'), h('span', { tip: () => [kopf('Ertrag je Woche'), h('p', 'Durchschnitt der letzten abgerechneten Wochen, auch für inzwischen stillgelegte Betriebe.')] }, 'Ø/Woche'), h('span', 'Betrieb'));
  const zahl = (n, wert) => h('span', h('span.leise', n), wert);
  const el = seiten([titel('Alle Betriebe', kopfzeile), leer, L], [titel('Arbeitskräfte'),
    h('.be-s', zahl('Stellen besetzt', besetzt), zahl('Stellen offen', offen), zahl('Verfügbar', frei)), rat, hakt, HA]);
  sty(el, 'min-height', '0'); // Auf kleinen Bildschirmen rollen nur die beiden Listen.
  return { tick, el };
}

// ---------- Handel ----------
import { handel } from './hud-handel.js';
void kbd; void taste; void tip; void wahl;
