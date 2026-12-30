// Obere Leiste: Zeit, Tempo, Vorräte, Volk, Beliebtheit, Ehre.
import { h, I, ic, txt, cls, sty, att, zeig, bild, z0, z1, zk, vz, pz, wochen, kopf, zeile, fuss, taste, kl } from './hud-core.js';
import * as K from './hud-info.js';
import { goldverlauf } from './hud-gold.js';
import { GOODS, FOODS, LOT } from '../data/goods.js';
import { rankCost } from '../sim/court.js';
import * as BAL from '../data/balance.js';
import { tagebuchDa, TASTE } from './buch.js';
import { stand, speise, datumText, tagText } from '../data/preussen/kalender.js';
import { hatBesatzung, zustand, bedarf } from '../sim/besatzung.js';
import { mutWort, KOST } from '../data/preussen/texte.js';

export const WETTER = { clear: ['Heiter', 'Nichts zu beanstanden. Die Bauern tun es trotzdem.'], rain: ['Regen', 'Brände breiten sich langsamer aus. Die Wäsche bleibt im Haus.'], storm: ['Gewitter', 'Blitze können Holzbauten in Brand setzen.'], snow: ['Schnee', 'Es wächst wenig, dafür löscht es sich leichter.'], fog: ['Nebel', 'Sieht schlimmer aus, als er ist: Felder, Feuer und Pfeile kümmert er nicht.'] };
const WACHS = ['Die Felder wachsen wie gewohnt.', 'Beste Wachszeit: Die Felder reifen schneller.', 'Erntezeit. Die Felder wachsen wie gewohnt.', 'Auf den Feldern wächst es nur gut halb so schnell.'];
const TEMPO = [['Pause', 'tempo0'], ['Halbes Tempo', 'tempo1'], ['Normales Tempo', 'tempo2'], ['Doppeltes Tempo', 'tempo3'], ['Vierfaches Tempo', 'tempo4']];
export const laune = v => (v >= 75 ? 'laune4' : v >= 60 ? 'laune3' : v >= 50 ? 'laune2' : v >= 30 ? 'laune1' : 'laune0');

export class Kopf {
  constructor(H) {
    this.H = H; const buch = s => () => H.buch.auf(s);
    const A = (ui, b, tip, seite, c = '') => { const v = h('b.zahl.av'), s = h('span.as'), i = I(b, 22), e = h('button.anz' + c, { ui: 'top:' + ui, tip, click: buch(seite), 'aria-label': ui }, i, h('span.at', v, s)); return { e, v, s, i }; };
    this.jahr = h('b'); this.shortDate = h('b.short-date'); this.wo = h('span.as'); this.jz = h('span.bi'); this.wx = h('span.bi');
    this.zeit = h('.anz.zeit', { ui: 'top:zeit', tip: () => this.tipZeit(), tabindex: 0, on: { click: () => { if (tagebuchDa(H.w)) H.fenster.auf('tagebuch'); } } }, this.jz, h('span.at', this.jahr, this.shortDate, this.wo), this.wx);
    this.tempo = TEMPO.map(([n], i) => h('button', { ui: 'tempo:' + i, click: () => H.game.setSpeed(i), 'aria-label': n, html: ic('tempo' + i, 18), tip: () => [kopf(n, { taste: i === 0 ? 'P' : null }), fuss(i ? 'Schneller und langsamer geht auch mit den Tasten + und −.' : 'Bauen und Befehle geben geht auch in der Pause.')] }));
    this.bilanz = goldverlauf(H.game);
    this.gold = A('gold', 'gold', () => this.tipGold(), 'volk', '.agold');
    this.bau = ['wood', 'stone', 'iron', 'pitch'].map(g => Object.assign(A(g, g, () => this.tipWare(g), 'handel', '.kurz'), { g }));
    this.nahrung = A('food', 'nahrung', () => this.tipNahrung(), 'handel'); this.bier = A('ale', 'ale', () => this.tipBier(), 'handel');
    this.volk = A('people', 'leute', () => this.tipVolk(), 'volk'); this.pop = A('pop', 'laune3', () => this.tipPop(), 'volk', '.apop'); this.popB = h('i.lin', h('i'), h('u')); this.pop.e.append(this.popB);
    this.ehre = A('honour', 'honour', () => this.tipEhre(), 'hof', '.aehre'); this.ehreB = h('i.lin.gold', h('i')); this.ehre.e.append(this.ehreB);
    this.krone = h('button.krone', { ui: 'top:rank', click: buch('hof'), tip: () => this.tipEhre(), 'aria-label': 'Rang' });
    this.bTag = h('button.knopf.bild.klein', { ui: 'btn:tagebuch', hidden: true, click: () => H.fenster.auf('tagebuch'), 'aria-label': 'Tagebuch', tip: () => [kopf('Tagebuch', { taste: taste(TASTE) }), h('p', 'Was an diesem Tag geschah, was davon stimmt und wie es bei dir steht.')] }, I('auftrag', 22));
    this.bBuch = h('button.knopf.bild.klein', { ui: 'btn:buch', click: () => H.buch.um(), 'aria-label': 'Herrschaftsbuch',
      tip: () => [kopf(this.bBuch.getAttribute('aria-label'), { taste: taste('KeyV') }),
        h('p', H.buch.feld ? 'Heer, Aufträge und Verlauf.' : 'Volk, Betriebe, Handel, Hof, Heer, Aufträge und Verlauf.')],
    }, I('buch', 22));
    this.bFoto = h('button.knopf.bild.klein', { ui: 'btn:foto', click: () => H.foto(), 'aria-label': 'Fotomodus', tip: () => [kopf('Fotomodus', { taste: taste('KeyK') }), h('p', 'Die Zeit steht still, die Kamera ist frei. Für Bilder zum Herzeigen.')] }, I('staffelei', 22));
    this.bMenu = h('button.knopf.bild.klein', { ui: 'btn:menue', click: () => H.pause(), 'aria-label': 'Menü', tip: () => [kopf('Menü', { taste: 'Esc' }), h('p', 'Pause, Spielstände, Einstellungen.'), H.siegel?.satz() && fuss(H.siegel.satz())] }, I('menue', 22));
    this.vorrat = [h('.grp', this.gold.e), h('.grp', this.bau.map(a => a.e))];
    this.el = h('header.kopf.leiste', { ui: 'top' }, this.krone, this.zeit, h('.tempo', { ui: 'tempo', role: 'group', 'aria-label': 'Tempo' }, this.tempo), this.vorrat, h('.grp.daheim', this.nahrung.e, this.bier.e), h('.grp.daheim', this.volk.e, this.pop.e, this.ehre.e), h('.luft'), this.bFoto, this.bTag, this.bBuch, this.bMenu);
    H.el.append(this.el);
  }
  neu() {
    const { w, p } = this.H;
    // Das Heerpult wechselt erst nach der Kopfleiste. Auch Belagerer haben fieldArmy, brauchen aber Vorräte.
    const feld = p.fieldArmy && !p.keep && !w.flags.pr && (['m15', 'field'].includes(w.mission?.id) || !!w.mission?.feld) && this.H.heer.alle().length > 0;
    att(this.bBuch, 'aria-label', feld ? 'Feldbuch' : 'Herrschaftsbuch');
    for (const gruppe of this.vorrat) zeig(gruppe, !feld);
    this.krone.replaceChildren(h('span.krz')); this.krone._r = 0; this.krone.style.setProperty('--team', this.H.farbe(p.id)); this.tick(); this.mode();
  }
  mode() { this.tempo.forEach((b, i) => { cls(b, 'an', this.H.game.speed === i); att(b, 'aria-pressed', this.H.game.speed === i ? 'true' : 'false'); }); cls(this.el, 'steht', this.H.game.speed === 0); }
  tick() {
    const { w, p } = this.H, t = w.time(), x = w.flags.wx || { k: 'clear', a: 0 }; txt(this.jahr, `${BAL.MONTHS[t.month]} ${t.year}`); txt(this.wo, `${t.week % 4 + 1}. Woche`); bild(this.jz, 'jahr' + t.season, 24); const wx = x.k !== 'clear' && x.a > 0.12 ? x.k : t.season === 1 ? '' : 'clear'; bild(this.wx, wx && 'wetter:' + wx, 22);
    const steuer = K.abgaben(w, p), g = this.gold; txt(g.v, z0(Math.floor(p.gold))); txt(g.s, vz(steuer, z0)); cls(g.s, 'minus', steuer < -0.5); cls(g.s, 'plus', steuer > 0.5); cls(g.e, 'not', p.gold < 20);
    for (const a of this.bau) { txt(a.v, z0(Math.floor(p.goods[a.g]))); cls(a.e, 'leer', p.goods[a.g] < 1); }
    const f = K.kost(p), n = this.nahrung; txt(n.v, z0(Math.floor(f.da))); txt(n.s, f.wochen === Infinity ? 'ohne Ende' : f.wochen > 99 ? '99+ Wo.' : `${f.wochen < 9.95 ? z1(f.wochen) : z0(f.wochen)} Wo.`); cls(n.e, 'not', f.wochen < 3); cls(n.e, 'acht', f.wochen >= 3 && f.wochen < 6);
    txt(this.bier.v, z0(Math.floor(p.goods.ale))); txt(this.bier.s, pz(p.cov.ale)); cls(this.bier.e, 'leer', p.goods.ale < 1 && p.cov.ale <= 0);
    const v = this.volk, beds = K.homes(w, p); txt(v.v, `${p.people}/${beds}`); const zz = K.zuzug(w, p).kurz; txt(v.s, zz && p.idle < 1 ? zz : p.idle === 1 ? '1 frei' : `${p.idle} frei`); cls(v.e, 'not', p.people > beds); cls(v.e, 'acht', !!zz && p.people <= beds);
    const s = this.st = K.stimmung(w, p), q = this.pop; txt(q.v, z0(p.pop)); const la = K.last(w, p, s); txt(q.s, s.d > 0.05 ? `▲ ${z1(s.d)}` : s.d < -0.05 ? `▼ ${z1(-s.d)}${la ? ' ' + la.kurz : ''}` : '± 0'); cls(q.s, 'plus', s.d > 0.05); cls(q.s, 'minus', s.d < -0.05); bild(q.i, laune(p.pop), 26); cls(q.e, 'not', p.pop < 50); cls(q.e, 'acht', p.pop >= 50 && s.dann < 50); sty(this.popB, '--w', kl(p.pop / 100, 0, 1).toFixed(3));
    const c = rankCost(p), zu = c && p.rank < p.maxRank; txt(this.ehre.v, z0(Math.floor(p.honour))); txt(this.ehre.s, zu ? `von ${c}` : 'Ehre'); sty(this.ehreB, '--w', zu ? kl(p.honour / c, 0, 1).toFixed(3) : 1); cls(this.ehre.e, 'bereit', zu && p.honour >= c);
    zeig(this.bTag, tagebuchDa(w)); cls(this.el, 'kal', !!w.opt.tagebuch); if (w.opt.tagebuch) this.kalender(w, p);
    const length = [g, ...this.bau, n, this.bier, v, this.ehre].reduce((sum, a) => sum + a.v.textContent.length, 0);
    cls(this.el, 'large-stocks', length > 24);
    if (this.krone._r !== p.rank) { this.krone._r = p.rank; this.krone.firstChild.innerHTML = ic('rank' + p.rank, 34); }
  }
  // Marienburg: Datum statt Wochen, Tage statt Wochenvorrat, Mut statt Beliebtheit
  kalender(w, p) {
    const s = stand(w.opt.tagebuch, w.t); txt(this.jahr, datumText(s, 1)); txt(this.shortDate, [s.t, s.m, s.j].map(n => String(n).padStart(2, '0')).join('.')); txt(this.wo, tagText(s)); if (!hatBesatzung(w)) return; const b = bedarf(w), S = zustand(w), n = this.nahrung, q = this.pop, g = Math.floor(b.tage);
    txt(n.v, z0(Math.floor(b.da))); txt(n.s, b.tage === Infinity ? 'niemand da' : g > 98 ? '99+ Tage' : g === 1 ? '1 Tag' : `${g} Tage`); cls(n.e, 'not', b.tage < 4); cls(n.e, 'acht', b.tage >= 4 && b.tage < 9); txt(q.v, z0(S.mut)); txt(q.s, 'Mut'); cls(q.s, 'plus', false); cls(q.s, 'minus', false); bild(q.i, laune(S.mut), 26); cls(q.e, 'not', S.mut < 30); cls(q.e, 'acht', S.mut >= 30 && S.mut < 45); sty(this.popB, '--w', kl(S.mut / 100, 0, 1).toFixed(3));
  }
  tipZeit() { if (this.H.w.opt.tagebuch) { const s = stand(this.H.w.opt.tagebuch, this.H.w.t), f = speise(s); return [kopf(datumText(s)), h('p', h('b', tagText(s) + '. '), `Es ist ${Math.floor(s.stunde)} Uhr.${f.fest ? ` ${f.fest.n}.` : ''}`), h('p', f.fast ? 'Fasttag. Kein Fleisch.' : f.fleisch ? 'Heute gibt es Fleisch für die Brüder.' : 'Heute kein Fleisch für die Brüder.'), fuss('Anklicken: Tagebuch aufschlagen.')]; } const { w } = this.H, t = w.time(), x = w.flags.wx || { k: 'clear', a: 0 }, W = WETTER[x.k !== 'clear' && x.a > 0.12 ? x.k : 'clear']; return [kopf(`${BAL.SEASONS[t.season]} ${t.year}`), h('p', WACHS[t.season]), h('p', h('b', W[0] + '. '), W[1]), !w.flags.pr && fuss(`Ein Monat hat vier Wochen, eine Woche dauert bei normalem Tempo ${BAL.WEEK / BAL.TPS} Sekunden. Am Wochenende wird abgerechnet.`)].filter(Boolean); }
  tipGold() {
    const { w, p } = this.H, b = this.bilanz(), a = K.abgaben(w, p);
    // Außerhalb der Burgwirtschaft bleibt der bisherige Hinweis bestehen.
    if (!b) return [kopf('Gold'), zeile(K.abgabeName(p.tax), vz(a, z0) + ' je Woche'), p.last?.gold !== undefined && zeile('Letzte Woche insgesamt', vz(p.last.gold, z0)), fuss('Anklicken: Abgaben im Herrschaftsbuch einstellen.')];
    const aus = [kopf('Gold verfügbar', { rechts: h('b.zahl.tr', z0(Math.floor(p.gold))) })];
    const zahl = n => Math.abs(n - Math.round(n)) < 0.05 ? z0(n) : z1(n);
    const zeige = (name, n, c = '', rund = false) => h('.tz' + c, h('span', name),
      h('b.zahl' + (n > 0.049 ? '.plus' : n < -0.049 ? '.minus' : ''), (rund ? '≈ ' : '') + vz(n, zahl)));
    function saldo(titel, betrag, liste, rund, c = '') {
      const reihen = [...(liste || [])].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
      if (reihen.length === 1 && Math.abs(reihen[0][1] - betrag) < 0.05) {
        aus.push(zeige(titel + ' · ' + reihen[0][0], betrag, c, rund));
        return;
      }
      aus.push(zeige(titel, betrag, reihen.length ? '.summe' : c, rund));
      if (!reihen.length) return;
      let rest = betrag;
      for (const [name, wert] of reihen.slice(0, 3)) { aus.push(zeige(name, wert)); rest -= wert; }
      if (Math.abs(rest) >= 0.05) aus.push(zeige('Übrige Änderungen', rest, '', rund));
    }
    if (b.stand != null) aus.push(zeile('Nach der Abrechnung', (b.rund ? '≈ ' : '') + z0(Math.floor(b.stand))));
    if (b.seit || b.laufend.size) saldo(b.geladen ? 'Seit dem Laden' : b.stand == null ? 'Bisher' : 'Seitdem', b.seit, b.laufend, b.rund);
    if (b.woche) saldo('Letzte Woche', b.woche.saldo, b.woche.liste, b.woche.rund, '.summe');
    if (b.woche?.nachkauf) aus.push(fuss('Nachkauf eingestellt · ' + b.woche.nachkauf));
    if (!p.people) aus.push(fuss('Ohne Einwohner fallen keine Abgaben an.'));
    else {
      const kosten = -BAL.TAXES[p.tax].g * p.people;
      aus.push(zeile(K.abgabeName(p.tax), (a ? '≈ ' : '') + vz(a, zahl), '.summe'),
        fuss(kosten > p.gold ? `Für Geschenke sind ${zahl(kosten)} Gold nötig.` : `Zum Wochenende bei ${p.people} Einwohner${p.people === 1 ? '' : 'n'}.`));
    }
    return [...aus, fuss('Klick zum Einstellen der Abgaben.')];
  }
  tipWare(g) { const { w, p } = this.H, W = (p.last || {})[g] || 0, G = GOODS[g], m = w.handel(p.id); return [kopf(G.n), zeile('Vorrat', z0(Math.floor(p.goods[g]))), zeile('Platz für weitere', z0(w.room(p.id, g))), zeile('Letzte Woche geliefert', '+' + zk(W)), m !== null ? zeile(`${LOT} Stück`, `kaufen ${Math.ceil(G.buy * LOT * (1 - m))}, verkaufen ${Math.floor(G.sell * LOT * (1 + m))}`) : fuss('Mit einem Markt lässt sich handeln.')]; }
  tipNahrung() { if (hatBesatzung(this.H.w)) { const b = bedarf(this.H.w), S = zustand(this.H.w), P = this.H.p; return [kopf('Vorrat der Burg'), h('.tg', FOODS.map(g => h('span.posten' + (P.goods[g] >= 1 ? '' : '.leise'), I(g, 18), z0(Math.floor(P.goods[g])), h('small', GOODS[g].n)))), zeile('Köpfe', b.koepfe), zeile(`Verbrauch, ${KOST[S.ration]}`, `−${zk(b.je)} am Tag`), S.hunger >= 3 && h('p', 'Die Leute hungern und schlagen schwächer zu.'), fuss('Rationen stellst du im Tagebuch ein.')]; } const { p } = this.H, f = K.kost(p), L = p.last || {}, auf = f.wochen === Infinity ? 'Es wird nichts ausgeteilt' : `Reicht noch ${wochen(f.wochen)}`; return [kopf('Nahrung'), h('.tg', FOODS.map(g => h('span.posten' + (p.goods[g] >= 1 ? '' : '.leise'), I(g, 18), z0(Math.floor(p.goods[g])), h('small', GOODS[g].n)))), zeile(K.rationName(p.ration), `−${zk(f.je)} je Woche`), L.foodIn !== undefined && zeile('Letzte Woche geliefert', '+' + zk(L.foodIn)), h('p', h('b', auf + '.'), f.arten > 1 ? ` ${f.arten} Speisearten heben die Laune.` : ' Mehr Abwechslung hebt die Laune.')]; }
  tipBier() {
    const { w, p } = this.H, faktor = p.guilds.brewers ? 0.7 : 1, bedarf = p.people * BAL.ALE_PER_HEAD * faktor;
    // Wie bei der Wochenabrechnung zählt nur das Bier in besetzten Wirtshäusern.
    let haeuser = 0, wirte = 0, bier = 0;
    for (const b of w.blds) if (b.pl === p.id && b.t === 'inn' && b.prog >= 1) {
      haeuser++;
      if (b.ws.length) { wirte++; bier += b.ale; }
    }
    const plaetze = Math.floor(wirte * BAL.INN_COVERS / faktor);
    let hinweis;
    if (!haeuser) hinweis = 'Ohne Wirtshaus bleibt das Bier im Fass.';
    else if (!wirte) hinweis = 'Es fehlt ein Wirt für den Ausschank.';
    else if (plaetze >= p.people && p.cov.ale < 1 && bier < bedarf && p.goods.ale >= 1) hinweis = 'Das Bier im Lager muss erst zum Wirt.';
    else hinweis = `${wirte === 1 ? 'Ein Wirt bedient' : wirte + ' Wirte bedienen'} bis zu ${plaetze} ${plaetze < p.people ? 'der ' + p.people + ' Einwohner' : 'Gäste'}.`;
    return [kopf('Bier'), zeile('Im Lager', z0(Math.floor(p.goods.ale))),
      haeuser > 0 && zeile('Besetzte Wirtshäuser', `${wirte} von ${haeuser}`),
      wirte > 0 && zeile('Zum Ausschank bereit', zk(bier)),
      zeile('Bedarf je Woche', zk(bedarf)), zeile('Zuletzt versorgt', p.last ? pz(p.cov.ale) : '–'),
      h('p', hinweis)];
  }
  tipVolk() { const { w, p } = this.H; return [kopf('Volk'), zeile('Einwohner', p.people), zeile('Wohnraum', K.homes(w, p)), zeile('Ohne Arbeit', p.idle), zeile('Offene Stellen', K.offen(w, p)), p.sick > 0 && zeile('Krank', p.sick), p.thieves > 0 && zeile('Auf Abwegen', p.thieves), h('p', K.zuzug(w, p).satz)]; }
  tipPop() { if (hatBesatzung(this.H.w)) { const S = zustand(this.H.w), L = S.log.slice(-6).reverse(); return [kopf('Mut der Besatzung', { rechts: h('b.zahl.tr', z0(S.mut)) }), h('p', `Die Leute sind ${mutWort(S.mut)}.`), h('.tl', L.map(([, d, g]) => h('.tz', h('span', g), h('b.zahl' + (d > 0 ? '.plus' : '.minus'), vz(d, z1))))), fuss('Unter 30 gehen nachts Leute. Bei null öffnet jemand das Tor.')]; } const { p } = this.H, s = K.stimmung(this.H.w, p), la = K.last(this.H.w, p, s); return [kopf('Beliebtheit', { rechts: h('b.zahl.tr', z0(p.pop)) }), h('.tl', s.L.map(f => h('.tz', h('span', K.posten(f)), h('b.zahl' + (f.v > 0 ? '.plus' : '.minus'), vz(f.v))))), h('.tz.summe', h('span', 'Nächste Woche ', h('small.leise', K.anteil(s))), h('b.zahl' + (s.d >= 0 ? '.plus' : '.minus'), `${vz(s.d, z1)}  auf ${z0(s.dann)}`)), la && h('p', h('b', `Am meisten drückt: ${la.n}. `), la.hilft), fuss('Ab 50 ziehen Leute zu, darunter ziehen sie fort.')]; }
  tipEhre() { const { p } = this.H, c = rankCost(p), L = p.last || {}; return [kopf(K.RANG(p)), zeile('Ehre', z0(Math.floor(p.honour))), L.honour !== undefined && zeile('Letzte Woche', '+' + z1(L.honour)), c && p.rank < p.maxRank ? h('p', p.honour >= c ? h('b', `Du kannst ${K.zumRang(p, p.rank + 1)} aufsteigen.`) : `Für den Rang ${K.RANG(p, p.rank + 1)} braucht es ${c} Ehre.`) : h('p', c ? 'Höher geht es in dieser Partie nicht.' : 'Höher geht es nicht. Nur noch mehr Treppen.')]; }
}
