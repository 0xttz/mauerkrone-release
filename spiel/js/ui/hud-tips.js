// Hinweisfenster zu Gebäuden, Mauern, Truppen und Waren. Alle Zahlen stammen aus den Spieldaten.
import { h, I, z0, z1, zk, kopf, zeile, fuss } from './hud-core.js';
import * as K from './hud-info.js';
import { aushebungsrat } from './hud-gefechtsziel.js';
import { BLD, WALLS } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { UNITS } from '../data/units.js';
import { SCHOOLS } from '../data/drill.js';
import { FREI } from '../data/fechtboden-frei.js';
import * as BAL from '../data/balance.js';

// Kosten unter eins (Mauern je Kachel) als Bruch
export const bruch = n => (n >= 1 ? z0(Math.ceil(n - 1e-6)) : { 0.5: '½', 0.34: '⅓', 0.33: '⅓', 0.25: '¼', 0.2: '⅕' }[n] || String(n).replace('.', ','));
// Kosten als Bild + Zahl, Fehlendes rot
export const kosten = (p, c, gr = 18, mul = 1) => Object.entries(c).map(([g, n]) => { const v = n * mul, f = p && K.hat(p, g) + 1e-6 < v; return h('span.posten' + (f ? '.fehlt' : ''), I(g, gr), bruch(mul === 1 ? n : Math.max(1, v))); });
const menge = (o, leer) => { const L = Object.entries(o); return L.length ? L.map(([g, n]) => h('span.posten', I(g, 18), zk(n))) : leer; };
const zu = s => s && h('p.zu', I(s.k === 'fehlt' ? 'fehlt' : 'schloss', 16), h('b', s.txt));

export function tipBau(H, t, tasteName) {
  const { w, p } = H, d = K.ding(t), W = WALLS[t], s = K.sperre(w, p, t), da = BLD[t] ? w.count(p.id, t, true) : 0;
  const knapp = s?.k === 'fehlt', gesperrt = s && !knapp, preis = Object.entries(d.cost);
  const out = [kopf(d.n, { taste: gesperrt ? '' : tasteName })];
  if (gesperrt) {
    out.push(zu(s));
    if (s.k === 'rang' && s.r <= p.maxRank) out.push(fuss('Im Herrschaftsbuch unter „Hof“ mit Ehre aufsteigen.'));
    if (s.k !== 'max') out.push(h('.tk', kosten(null, d.cost), h('small', W ? 'je Kachel' : 'Kosten')));
  } else if (W) {
    // Ein Mauerzug wird zusammen bezahlt und erst am Ende aufgerundet.
    const [[g, n]] = preis, v = K.hat(p, g), k = Math.floor(v / n + 1e-6);
    out.push(zeile(h('span.posten', I(g, 18), K.ware(g) + ' je Kachel'), n.toLocaleString('de-DE')));
    out.push(zeile('Vorrat', `${z0(Math.floor(v))} ${K.ware(g)}`));
    if (k) out.push(zeile('Reicht für', `${z0(k)} ${k === 1 ? 'Kachel' : 'Kacheln'}`));
    else out.push(zu({ k: 'fehlt', txt: `Für die erste Kachel fehlt ${Math.ceil(n - v)} ${K.ware(g)}.` }));
  } else if (preis.length === 1 && !knapp) {
    const [[g, n]] = preis;
    out.push(h('.tz', h('span.posten', I(g, 18), `${d.up ? 'Neubau' : 'Kosten'} ${z0(n)} ${K.ware(g)}`),
      h('span', 'Vorrat ', h('b.zahl', z0(Math.floor(K.hat(p, g) + 1e-6))))));
  } else if (preis.length) {
    const posten = preis.map(([g, n]) => {
      const v = Math.floor(K.hat(p, g) + 1e-6), fehlt = Math.max(0, n - v);
      return h('tr', h('td', h('span.posten', I(g, 16), K.ware(g))), h('td.r.zahl', z0(n)), h('td.r', z0(v)),
        knapp && (fehlt ? h('td.r.zahl.minus', z0(fehlt)) : h('td.r.leise', '–')));
    });
    out.push(h('table.tabelle',
      h('thead', h('tr', h('th', d.up ? 'Neubau' : 'Posten'), h('th.r', 'Kosten'), h('th.r', 'Vorrat'), knapp && h('th.r', 'Fehlt'))),
      h('tbody', posten)));
  }
  if (knapp) {
    for (const [g, n] of preis) {
      if (K.hat(p, g) + 1e-6 >= n) continue;
      const rat = H.bau?.nachschub(g, d.cost);
      if (rat) { out.push(h('p', rat)); break; }
    }
  }
  if (d.up) {
    const ausbau = d.up.filter(u => u.rank <= p.maxRank).map(u => `${u.n} (${u.house} Plätze) ab Rang ${u.rank}`);
    out.push(h('p', ausbau.length ? `Für mehr Platz und höhere Abgaben ein fertiges ${d.n} ausbauen. ${ausbau.join(', ')}.` : 'In dieser Partie ist kein Ausbau möglich.'));
  } else out.push(h('p', d.d));
  if (W) { if (W.h) out.push(zeile('Höhe', W.walk ? 'begehbar' : 'nicht begehbar'), zeile('Haltbarkeit', z0(W.hp * (p.guilds.masons ? 1.25 : 1)))); return out; }
  const q = K.erzeugnisse(t); if (q.length) for (const r of q) { const y = K.proWoche(w, p, t, r.i); out.push(h('.tf2', menge(y.ein), I('pfeil', 14), menge(y.aus), h('small', 'je Woche'))); } else { const y = K.proWoche(w, p, t); if (y) { const E = Object.keys(y.ein).length, A = Object.keys(y.aus).length; out.push(h('.tf2', E ? menge(y.ein) : null, E && A ? I('pfeil', 14) : null, A ? menge(y.aus) : null, h('small', A ? 'je Woche bei kurzen Wegen' : 'Bedarf je Woche'))); const es = Object.entries(y.aus).filter(([g]) => GOODS[g].s === 'food').reduce((a, [, n]) => a + n, 0); if (es) out.push(zeile('Ernährt etwa', `${K.satt(p, es)} Leute`)); } }
  if (d.w) out.push(zeile('Arbeitskräfte', d.w === 1 ? 'eine' : d.w)); if (d.house) out.push(zeile('Wohnraum', `${d.house} Leute`)); if (d.store) out.push(zeile('Lagerraum', d.store === 'stock' ? `${BAL.SLOTS_PER_STOCK} Stapel zu ${BAL.SLOT_CAP}` : `${{ food: BAL.FOOD_CAP, lux: BAL.LUX_CAP, arms: BAL.ARMS_CAP }[d.store]} Stück`)); if (d.cat === 'castle' && !d.trap && d.hp > 100) out.push(zeile('Haltbarkeit', z0(d.hp * (p.guilds.masons ? 1.25 : 1)))); if (d.crew) out.push(zeile('Bedienung', d.crew === 1 ? 'ein Rüstmeister' : `${d.crew} Rüstmeister`)); if (d.covers) out.push(zeile('Reicht für', `${d.covers} Leute`)); if (d.job?.range && !['wood', 'hunt'].includes(d.job.k)) out.push(zeile('Umkreis', `${d.job.range} Kacheln`)); if (d.pr) out.push(zeile('Burgpracht', '+' + d.pr)); if (d.bonus?.pop) out.push(zeile('Beliebtheit', '+' + d.bonus.pop)); if (d.punish) out.push(zeile('Zuht je Urteil', '+' + d.punish.zuht)); if (d.max) out.push(zeile('Vorhanden', `${da} von höchstens ${d.max}`)); else if (da) out.push(zeile('Vorhanden', da));
  if (d.f) out.push(h('p.rand', d.f)); if (d.partei) out.push(fuss('Das baut nur deine Partei.')); return out;
}
// Truppe in der Kaserne: Preis, Ausrüstung mit Bestand, Werte
export function tipTruppe(H, t, o = {}) {
  const { w, p } = H, d = K.art(w, t), why = o.kauf ? w.canRecruit(p, t) : '', out = [kopf(d.n, { taste: o.taste })];
  if (why) {
    const hilfe = aushebungsrat(H, t, why);
    out.push(h('p.zu', I(/Rang|Mission/.test(why) ? 'schloss' : 'fehlt', 16), h('b', hilfe?.fehlt || why)));
    if (hilfe) out.push(h('p', hilfe.rat));
  }
  if (o.kauf) { out.push(h('.tk', kosten(p, { gold: d.gold, ...(d.honour ? { honour: d.honour } : {}) }), Object.entries(d.kit).map(([g, n]) => h('span.posten' + (p.goods[g] < n ? '.fehlt' : ''), I(g, 18), `${n} von ${z0(Math.floor(p.goods[g]))}`)))); } if (o.geraet) out.push(h('.tk', kosten(p, { gold: d.gold, wood: d.wood }), h('span.posten', I('engineer', 18), d.crew)));
  out.push(h('p', d.d), h('.tw', K.werte(t).map(([a, b]) => zeile(a, b)))); if (FREI.partie && o.kauf && SCHOOLS[t] && !p.locked?.includes('drill')) out.push(zeile('Kampfschulen', SCHOOLS[t].map(S => S.n).join(', '))); if (o.kauf && !why) out.push(zeile('Im Augenblick möglich', z0(K.moeglich(w, p, t)))); if (d.vsMount) out.push(fuss('Besonders wirksam gegen Berittene.')); if (d.v) out.push(h('p.rand', d.v)); return out;
}
export function tipWare(H, g) { const { w, p } = H, G = GOODS[g], L = p.last || {}; return [kopf(G.n), zeile('Vorrat', z0(Math.floor(p.goods[g]))), zeile('Letzte Woche geliefert', '+' + z1(L[g] || 0)), G.s !== 'none' && zeile('Freier Platz', z0(w.room(p.id, g))), fuss(`Lagert: ${K.LAGER[G.s] || 'im Stall'}. Hergestellt von: ${Object.values(BLD).filter(b => [0, 1].some(i => K.fluss(b.id, i).aus.includes(g))).map(b => b.n).join(', ') || 'niemandem hier'}.`)]; }
