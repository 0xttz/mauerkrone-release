// Handelsblatt im Herrschaftsbuch. Ware und Platz zählen hier in ganzen Stücken.
import { h, I, txt, cls, att, zeig, bild, z0, z1, pz, kopf, zeile, fuss } from './hud-core.js';
import { LAGER, LAGERBAU, RANG, fluss, hat } from './hud-info.js';
import { kosten, tipBau } from './hud-tips.js';
import { thumb } from './art/index.js';
import { BLD, CATS } from '../data/buildings.js';
import { GOODS, FOODS, LUX, ARMS, STOCK, LOT } from '../data/goods.js';

const GROSS = LOT * 5, VERKAUFSSTART = 100;
const preis = (g, n, v) => n > 0 ? Math.ceil(GOODS[g].buy * n * (1 - v)) : Math.floor(GOODS[g].sell * -n * (1 + v));

function bauhinweis({ w, p }, id) {
  const d = BLD[id];
  if (w.count(p.id, id, true)) return `${d.n} im Bau`;
  if (p.locked?.includes(id) || d.rank > p.maxRank) return `${d.n} in dieser Mission gesperrt`;
  const rang = p.rank < d.rank ? `Ab Rang ${RANG(p, d.rank)} ` : '';
  return `${rang}${d.n} unter „${CATS[d.cat].n}“ bauen`;
}

function auftrag(a) {
  if (!a) return '';
  return [a.min != null && `Nachkaufen unter ${a.min}`, a.max != null && `Verkaufen über ${a.max}`].filter(Boolean).join(' · ');
}

export function handel(H) {
  let offen = null, vorteil, marktsperre;
  const gold = h('b.zahl'), stand = h('b'), zeilen = [], gruppen = [];
  const kopfzeile = h('header', h('span', I('gold', 22), gold, 'Gold'),
    h('span', 'Preise für ', h('b', LOT, ' Stück'), ' · mit ', h('kbd.taste', 'Umschalt'), ' ', h('b', GROSS, ' Stück')), stand);

  // Auf dem Lagerplatz hängt der Platz vom angebrochenen Stapel der jeweiligen Ware ab.
  function gruppe(k, waren) {
    const name = LAGER[k], id = LAGERBAU[k], bau = BLD[id];
    const rat = h('b'), material = h('span.baukosten', kosten(null, bau.cost));
    const hinweis = h('.lagerbau', { tip: () => tipBau(H, id) },
      h('span', { style: { background: thumb(id) } }), h('div', rat, material));
    const titel = h('.hd-g', h('h3', name), ...['Vorrat', 'Frei', 'Verkauf', 'Kauf', 'Auto'].map(t => h('span', t)));
    const block = h('section', { 'aria-label': name }, titel, waren.map(reihe), hinweis);
    gruppen.push(() => {
      const { w, p } = H, fehlt = !w.stores(p.id, k).length;
      zeig(hinweis, fehlt);
      if (!fehlt) return;
      txt(rat, bauhinweis(H, id));
      zeig(material, w.unlocked(p.id, id) && !w.count(p.id, id, true));
      Object.entries(bau.cost).forEach(([g, n], i) => cls(material.children[i], 'fehlt', hat(p, g) < n));
    });
    return block;
  }

  function reihe(g) {
    const { n: name, s } = GOODS[g], bestand = h('b.zahl'), platz = h('span.zahl.frei');
    const vorrat = () => Math.floor(H.p.goods[g]), frei = () => Math.floor(H.w.room(H.p.id, g));
    const ware = h('span.hz-n', { tip: () => [
      kopf(name), zeile('Vorrat', z0(vorrat())), zeile('Letzte Woche geliefert', '+' + z1(H.p.last?.[g] || 0)),
      zeile(`Frei für ${name}`, z0(frei())), fuss(`Lagerort · ${LAGER[s]}`),
      fuss('Lieferanten · ' + (Object.values(BLD).filter(b => [0, 1].some(i => fluss(b.id, i).aus.includes(g))).map(b => b.n).join(', ') || 'keine'))
    ] }, I(g, 21), h('span', name));

    function grund(n, da, raum) {
      if (marktsperre) return marktsperre;
      if (n < 0) return da < -n ? `Noch ${-n - da} Stück für den Verkauf nötig` : '';
      if (raum < n) return H.w.stores(H.p.id, s).length
        ? `${LAGER[s]} · Platz für weitere ${n - raum} Stück schaffen` : bauhinweis(H, LAGERBAU[s]);
      const fehlt = preis(g, n, vorteil) - Math.floor(H.p.gold);
      return fehlt > 0 ? `Noch ${z0(fehlt)} Gold nötig` : '';
    }

    function handelstaste(kauf) {
      const n = kauf ? LOT : -LOT, gross = kauf ? GROSS : -GROSS, titel = `${name} ${kauf ? 'kaufen' : 'verkaufen'}`;
      const summe = menge => z0(preis(g, menge, vorteil));
      const knopf = h(kauf ? 'button.hk.kf' : 'button.hk', {
        ui: `trade:${g}:${kauf ? 'buy' : 'sell'}`,
        click: e => {
          const menge = e.shiftKey ? gross : n;
          const stopp = grund(menge, vorrat(), frei());
          if (stopp) H.game.toast(stopp, 2);
          else H.game.cmd({ t: 'trade', g, n: menge });
          tick();
        },
        tip: () => {
          const da = vorrat(), raum = frei(), stopp = grund(n, da, raum), sperre = grund(gross, da, raum);
          const betrag = m => (kauf ? '−' : '+') + summe(m) + ' Gold';
          return [kopf(titel), zeile('Vorrat', z0(da)), zeile(`Frei für ${name}`, z0(raum)),
            zeile(`${LOT} Stück`, betrag(n)), zeile(`${GROSS} mit Umschalt`, betrag(gross)),
            stopp ? h('p.minus', stopp) : sperre && fuss(`Für ${GROSS} Stück · ${sperre}`)];
        }
      }, h('span.zahl'));
      return { knopf, stell(da, raum) {
        const preistext = summe(n), stopp = grund(n, da, raum);
        txt(knopf.firstChild, preistext);
        att(knopf, 'aria-label', `${titel}, ${LOT} Stück für ${preistext} Gold`);
        att(knopf, 'aria-description', stopp || `${da} auf Vorrat, Platz für ${raum} weitere Stück`);
        att(knopf, 'aria-disabled', stopp ? 'true' : null);
      } };
    }

    const vk = handelstaste(false), kf = handelstaste(true);
    const auto = h('button.ha', {
      ui: 'auto:' + g, 'aria-controls': 'handel-auftrag', 'aria-label': `Wochenauftrag für ${name}`,
      click: () => waehle(offen === g ? null : g),
      tip: () => [kopf(`Wochenauftrag für ${name}`), h('p', auftrag(H.p.auto[g]) || 'Grenzen für Kauf und Verkauf setzen.'),
        fuss(marktsperre || `Jede Woche in Schritten zu ${LOT} Stück. Beim Verkauf bleibt mindestens der gesetzte Vorrat übrig.`)]
    }, I('auto', 18), h('span.zahl'));
    const el = h('.hz', ware, bestand, platz, vk.knopf, kf.knopf, auto);
    zeilen.push(() => {
      const da = vorrat(), raum = frei(), a = H.p.auto[g];
      txt(bestand, z0(da)); cls(bestand, 'leise', !da);
      txt(platz, z0(raum)); cls(platz, 'minus', raum < LOT);
      cls(bestand, 'viel', da >= 1000); cls(platz, 'viel', raum >= 1000);
      vk.stell(da, raum); kf.stell(da, raum);
      att(auto, 'aria-expanded', String(offen === g));
      att(auto, 'aria-description', auftrag(a) || 'Kein Auftrag');
      cls(auto, 'an', !!a); cls(auto, 'auf', offen === g);
      txt(auto.lastChild, !a ? '' : a.max == null ? '<' + a.min : a.min == null ? '>' + a.max : `<${a.min}\n>${a.max}`);
      if (offen === g) {
        const stopp = marktsperre || (a?.min > da && grund(LOT, da, raum));
        const preise = `Je ${LOT} Stück · Kauf ${preis(g, LOT, vorteil)} Gold · Verkauf ${preis(g, -LOT, vorteil)} Gold`;
        txt(status, stopp ? (a ? 'Auftrag ruht · ' : '') + stopp : preise);
        cls(status, 'minus', stopp);
      }
    });
    return el;
  }

  // Die vier Tasten bleiben beim Einstellen und beim Wochenwechsel dieselben DOM-Knoten.
  const bildchen = h('span.bi'), ware = h('b'), status = h('span.auftragspreis'), info = h('p');
  const ende = h('button.ende', { click: () => { setze(null, null); kauf.plus.focus({ preventScroll: true }); } }, 'Beenden');
  const zurueck = h('button', { 'aria-label': 'Zurück zur Ware', click: () => waehle(null) }, I('zu', 14));
  function setze(min, max) {
    H.game.cmd({ t: 'auto', g: offen, min, max });
    tick();
  }
  function grenze(k, label) {
    const wert = h('b.zahl');
    const text = h('span', { tip: () => [
      kopf(GOODS[offen].n + ' · ' + label),
      h('p', k === 'max' && H.p.auto[offen]?.max == null ? `Die Verkaufsgrenze beginnt bei ${VERKAUFSSTART} Stück.` : `Um ${LOT} ändern, mit Umschalt um ${GROSS}.`),
      fuss(k === 'min' ? `Unter der Grenze kauft der Händler je ${LOT} Stück nach.` : `Er verkauft nur, wenn nach dem Verkauf von ${LOT} Stück noch mindestens der gesetzte Vorrat bleibt.`)
    ] }, label);
    const taste = richtung => h('button.hk', { click: e => {
      const { min = null, max = null } = H.p.auto[offen] || {};
      const d = richtung * (e.shiftKey ? GROSS : LOT);
      if (k === 'min') setze(Math.max(0, (min ?? 0) + d) || null, max);
      else {
        const ziel = max == null ? VERKAUFSSTART : max + d;
        setze(min, ziel < LOT ? null : ziel);
      }
    } }, richtung < 0 ? '−' : '+');
    const minus = taste(-1), plus = taste(1);
    return { el: h('.st', text, minus, wert, plus), plus, stell(a) {
      const v = a?.[k] ?? 'aus';
      txt(wert, v);
      att(minus, 'aria-disabled', k === 'min' && !a?.min ? 'true' : null);
      for (const t of [minus, plus]) {
        att(t, 'aria-label', `${GOODS[offen].n}, ${k === 'min' ? 'Kaufgrenze' : 'Verkaufsgrenze'} ${t === plus ? 'erhöhen' : 'senken'}`);
        att(t, 'aria-description', k === 'max' && a?.max == null ? `Grenze auf ${VERKAUFSSTART} Stück setzen` : `Derzeit ${v}. Mit Umschalt um ${GROSS} ändern.`);
      }
    } };
  }
  const kauf = grenze('min', 'Nachkaufen unter'), verkauf = grenze('max', 'Verkaufen über');
  const regeln = h('div', h('.hd-w', bildchen, ware, h('.luft'), ende, zurueck), status, kauf.el, verkauf.el);
  const feld = h('.hd-a', { id: 'handel-auftrag' }, h('h3', I('auto', 20), 'Wochenauftrag'), info, regeln);
  function waehle(g) {
    const alt = offen;
    offen = g;
    tick();
    const ziel = g ? feld : el.querySelector(`[data-ui="auto:${alt}"]`);
    (g ? kauf.plus : ziel).focus({ preventScroll: true });
    ziel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  function tick() {
    const { w, p } = H;
    vorteil = w.handel(p.id);
    marktsperre = vorteil === null ? bauhinweis(H, 'market') : '';
    txt(gold, z0(Math.floor(p.gold)));
    const zahl = Object.keys(p.auto).length;
    txt(stand, marktsperre || [vorteil && `${pz(vorteil)} Preisvorteil eingerechnet`, zahl && (zahl === 1 ? '1 Wochenauftrag' : zahl + ' Wochenaufträge')].filter(Boolean).join(' · '));
    cls(stand, 'minus', marktsperre); cls(el, 'ohne', marktsperre);
    for (const f of gruppen) f();
    for (const f of zeilen) f();
    zeig(info, !offen); zeig(regeln, offen);
    if (!offen) {
      txt(info, marktsperre ? 'Aufträge ruhen, bis der Handel möglich ist.' : 'Wähle den Pfeil neben einer Ware. Der Händler kauft nach oder verkauft den Überschuss.');
      return;
    }
    const a = p.auto[offen];
    bild(bildchen, offen, 22); txt(ware, GOODS[offen].n);
    zeig(ende, !!a); att(ende, 'aria-label', `Wochenauftrag für ${GOODS[offen].n} beenden`);
    kauf.stell(a); verkauf.stell(a);
  }

  const el = h('.hd.markt.rollen', h('style', stil), kopfzeile, h('div', gruppe('stock', STOCK)),
    h('div', gruppe('food', FOODS), gruppe('lux', LUX)), h('div', gruppe('arms', ARMS), feld));
  el.addEventListener('keydown', e => {
    // Bei der nativen Tastenaktivierung bleibt Umschalt erhalten, bei button.click() nicht.
    if (e.code === 'Space' || e.code === 'Enter') { e.stopPropagation(); return; }
    const zeile = e.target.closest('.hz');
    if (!zeile || !e.code.startsWith('Arrow') || e.altKey || e.ctrlKey || e.metaKey) return;
    e.stopPropagation();
    e.preventDefault();
    const liste = [...el.querySelectorAll('.hz')], tasten = [...zeile.querySelectorAll('button')];
    const i = liste.indexOf(zeile) + (e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0);
    const j = tasten.indexOf(e.target) + (e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0);
    liste[i]?.querySelectorAll('button')[j]?.focus();
  });
  return { el, tick };
}

// Nur auf dem aufgeschlagenen Handelsblatt. Die Buchseite bleibt der einzige Rollbereich.
const stil = `
.hd.markt {
  --fokus: var(--lasur-dunkel);
  --zeile: clamp(1.875rem, (100cqh - 5rem) / 14, 2.125rem);
  height: auto; min-height: 100%; overflow: visible;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.06fr) minmax(0, 1.13fr);
  grid-template-rows: auto 1fr; gap: .375rem 1rem; padding: 0 .75rem .5rem;
}
.hd.markt > header {
  grid-column: 1 / -1; display: flex; align-items: center; gap: 1.5rem;
  min-height: 2.375rem; font-size: 1rem; border-bottom: 3px double var(--linie);
}
.hd.markt > header > span:first-child { display: flex; gap: .375rem; align-items: center; font-weight: 700; }
.hd.markt > header .zahl { font-size: 1.25rem; }
.hd.markt > header > b { margin-left: auto; color: var(--moos-dunkel); }
.hd.markt > header > b.minus { color: var(--zinnober-dunkel); }
.hd.markt section + section { margin-top: 1rem; }
.hd.markt :is(.hz, .hd-g) {
  grid-template-columns: minmax(0, 1fr) 2.25rem 2.125rem 2.75rem 2.5rem 2.25rem;
  gap: .125rem;
}
.hd.markt .hd-g { height: 1.75rem; border-color: var(--zinnober-dunkel); align-items: center; }
.hd.markt h3 { font-size: 1.1875rem; color: var(--zinnober-dunkel); }
.hd.markt .hd-g span { font-size: .8125rem; text-align: center; font-weight: 700; color: var(--tinte-weich); }
.hd.markt .hz { height: var(--zeile); min-height: 0; max-height: none; }
.hd.markt .hz:is(:hover, :focus-within) { background: var(--mulde); }
.hd.markt .hz > .zahl { padding-right: .25rem; font-size: 1.0625rem; }
.hd.markt .hz > .frei { font-size: .9375rem; font-weight: 500; border-left: 1px solid var(--linie); color: var(--tinte-weich); }
.hd.markt .hz > .frei.minus { color: var(--zinnober-dunkel); font-weight: 700; }
.hd.markt .hz > .viel { font-size: .8125rem; padding-right: .0625rem; }
.hd.markt .hk { font-size: 1rem; }
.hd.markt .hk[aria-disabled=true] { color: #76644b; }
.hd.markt .ha { display: flex; align-items: center; line-height: 1; white-space: pre-line; }
.hd.markt .ha .bi { opacity: .8; }
.hd.markt .ha.auf { box-shadow: inset 0 0 0 1px var(--lasur-dunkel); }
.hd.markt .lagerbau { display: flex; gap: .5rem; align-items: center; margin-top: .375rem; }
.hd.markt .lagerbau > span { flex: none; width: 3.25rem; height: 2.75rem; }
.hd.markt .lagerbau b { font-size: .9375rem; color: var(--zinnober-dunkel); }
.hd.markt .baukosten { display: flex; gap: .5rem; margin-top: .1875rem; font-size: .9375rem; }
.hd.markt .hd-a {
  padding: .5rem .625rem; min-height: 0; margin-top: auto;
  border-top: 1px solid var(--linie); background: rgba(96,68,32,.08);
}
.hd.markt .hd-a h3 { display: flex; gap: .375rem; align-items: center; color: var(--lasur-dunkel); }
.hd.markt .hd-a p { margin-top: .375rem; font-size: 1rem; }
.hd.markt .hd-w { min-height: 2rem; }
.hd.markt .hd-w button { min-width: 1.875rem; height: 1.875rem; }
.hd.markt .hd-w button:hover { background: var(--mulde); }
.hd.markt .ende { font-size: 1rem; font-weight: 700; color: var(--zinnober-dunkel); }
.hd.markt .auftragspreis { display: block; font-size: .9375rem; }
.hd.markt .auftragspreis.minus { font-weight: 700; color: var(--zinnober-dunkel); }
.hd.markt .st > span { font-size: 1rem; }
.hd.markt .hd-w { margin: 0; }
.hd.markt .st { margin-top: .125rem; }
.hd.markt .st .zahl { width: 3rem; }
@container (width < 61rem) {
  .hd.markt { column-gap: .625rem; padding-inline: .5rem; }
  .hd.markt :is(.hz, .hd-g) { grid-template-columns: minmax(0, 1fr) 2.125rem 2rem 2.625rem 2.25rem 2.125rem; gap: .1rem; }
  .hd.markt .hz-n { font-size: .9375rem; }
  .hd.markt h3 { font-size: 1.0625rem; }
  .hd.markt .hd-a { padding-inline: .375rem; }
}
@container (height < 32rem) {
  .hd.markt .hd-g {
    position: sticky; top: 0; z-index: 1;
    background: var(--pergament) var(--bild-pergament) 0 0 / 22.5rem auto;
  }
  .hd.markt .hz button { scroll-margin-block: 1.875rem .25rem; }
  .hd.markt .st { margin-top: 0; }
}
`;
