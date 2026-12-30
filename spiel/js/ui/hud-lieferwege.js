// Waren liegen im gemeinsamen Vorrat. Jeder Betrieb braucht einen eigenen
// Weg zum passenden Lager, keinen direkten Weg zum Lieferanten.
import { BLD, CATS, MENU } from '../data/buildings.js';
import { GOODS, LOT } from '../data/goods.js';
import { POP_TIP } from '../data/balance.js';
import { fluss, homes, LAGER, LAGERBAU, sperre, ware, warum } from './hud-info.js';

const quellen = {};
for (const t of Object.keys(BLD)) {
  for (const i of BLD[t].job?.rec?.keys() || [0]) {
    for (const g of fluss(t, i).aus) (quellen[g] ||= new Set()).add(t);
  }
}

function zugang(w, b, waren) {
  // Eine neue Wegekarte für Fußgänger würde der Simulation Rechenzeit abziehen.
  // Nur fertige Karten mit Wehrgängen lesen, sonst die unabhängige Bodenkarte.
  const a = w.idx(...w.door(b)), nav = w.nav;
  const boden = nav.dirty || nav.comp.get(w.pl[b.pl].team)?.bad !== 0;
  for (const art of new Set(waren.map(g => GOODS[g].s))) {
    const lager = w.stores(b.pl, art);
    if (!lager.length) {
      const t = LAGERBAU[art];
      const rat = !w.flags.pr && !sperre(w, w.pl[b.pl], t) ? `Bauplan unter „${CATS[BLD[t].cat].n}“.` : '';
      return { art, text: LAGER[art] + ' fehlt', rat };
    }
    if (!lager.some(s => nav.reach(a, w.idx(...w.door(s)), b.pl, boden))) {
      return { art, text: LAGER[art] + ' unerreichbar', rat: 'Prüfe Tore und Durchgänge.' };
    }
  }
}

// Ein einzelner Ansatz reicht zum Anfangen, auch bei Rezepten mit mehreren
// Ansätzen je Gang. Am Lager gilt die bereits eingeplante Abholmenge.
function bedarf(w, b, g) {
  const j = BLD[b.t].job, n = j.k === 'inn' && g === 'ale' ? 1 : (j.rec?.[b.prod || 0] || j.rec?.[0])?.in[g];
  if (!n) return 0;
  for (const id of b.ws) {
    const auftrag = w.unit(id)?.q?.[0];
    if (auftrag?.[0] === 'take' && auftrag[1] === g) return auftrag[2];
  }
  return n;
}

function personal(w, p, b) {
  if (!p.full && p.people >= homes(w, p) && !w.flags.pr && !sperre(w, p, 'house')) return 'Alle Betten sind belegt. Ein Wohnhaus schafft Platz.';
  if (!p.full && p.people < homes(w, p)) {
    if (p.pop < POP_TIP) return `Ab ${POP_TIP} Beliebtheit ziehen Leute zu.`;
    if (!b.prio) return 'Gib der Stelle Vorrang beim nächsten Zuzug.';
  }
  return 'Halte einen anderen Betrieb an, um jemanden freizustellen.';
}

function angebot(w, p, g) {
  const m = w.handel(p.id);
  if (m === null || !GOODS[g].buy || w.room(p.id, g) < LOT) return null;
  const gold = Math.ceil(GOODS[g].buy * LOT * (1 - m));
  return p.gold >= gold ? { g, gold, n: LOT } : null;
}

function bauhinweis(w, p, arten) {
  let grund;
  for (const t of arten || []) {
    const d = BLD[t];
    if (w.flags.pr || !MENU[d.cat]?.includes(t)) continue;
    const s = sperre(w, p, t);
    if (w.unlocked(p.id, t) && !s) return { t, rat: `${d.n} fehlt. Bauplan unter „${CATS[d.cat].n}“.` };
    if (s?.k === 'fehlt') grund = `Für den Bau fehlt ${ware(s.g)} (${d.n}).`;
    else if (s?.k === 'rang' && d.rank <= p.maxRank) grund ||= `${d.n} erst ab Rang ${d.rank}.`;
    else grund ||= `${d.n} hier nicht verfügbar.`;
  }
  return { rat: grund || 'Hier ist kein passender Betrieb verfügbar.' };
}

function quelle(w, p, g) {
  const arten = quellen[g];
  let beste, hindernis;
  for (const b of w.blds) {
    if (b.pl !== p.id || b.gone || !arten?.has(b.t)) continue;
    const f = fluss(b.t, b.prod);
    if (!f.aus.includes(g)) continue;
    const name = BLD[b.t].n;
    if (b.prog < 1 || b.burn > 0 || b.shun > w.t || b.why === 'noway') {
      hindernis ||= name + (b.prog < 1 ? ' im Bau' : b.burn > 0 ? ' brennt' : b.shun > w.t ? ' in Gefahr' : ' unerreichbar');
      continue;
    }
    const weg = zugang(w, b, [g, f.aus[0], ...f.ein]);
    if (weg) { hindernis ||= `${name} · ${weg.text}`; continue; }
    const grund = warum(b.why);
    const unterwegs = b.ws?.some(id => {
      const u = w.unit(id);
      return u?.carry === g && u.q?.some(o => o[0] === 'put');
    });
    let rang = 0, rat = '', weiter;
    if (!b.on) { rang = 4; rat = name + ' stillgelegt'; }
    else if (!b.ws?.length) { rang = 3; rat = name + ' unbesetzt'; }
    else if (unterwegs) rat = ware(g) + ' auf dem Weg ins Lager.';
    else if (grund?.k === 'need') {
      if (p.goods[grund.a] < bedarf(w, b, grund.a)) {
        rang = 1; weiter = grund.a; rat = `${name} wartet auf ${ware(weiter)}.`;
      }
    } else if (grund) { rang = 2; rat = `${name} · ${grund.txt}`; }
    if (!beste || rang < beste.rang) beste = { rang, ziel: b.id, t: b.t, rat, weiter, unterwegs };
    if (!rang) break;
  }
  return beste || (hindernis ? { rat: hindernis } : bauhinweis(w, p, arten));
}

export function lieferweg(w, p, b) {
  if (b.pl !== p.id || b.prog < 1 || !b.on || b.burn > 0 || b.shun > w.t) return null;
  if (!b.ws?.length) {
    if (w.idler(p)) return null;
    return { bild: 'leute', text: 'Keine freie Arbeitskraft', rat: personal(w, p, b) };
  }
  const grund = warum(b.why);
  if (!grund || !['need', 'noway', 'nostore'].includes(grund.k)) return null;
  const f = fluss(b.t, b.prod);
  const weg = zugang(w, b, [...f.aus.slice(0, 1), ...f.ein]);
  if (weg) return { bild: 'b:' + LAGERBAU[weg.art], text: weg.text, rat: weg.rat };
  if (grund.k !== 'need') return null;
  const g = grund.a, n = bedarf(w, b, g);
  if (!n) return null;
  if (g === 'ale' && b.ale > 0.05) return { bild: g, text: 'Bier im Ausschank', bereit: true };
  const aus = f.aus[0];
  if (aus && w.room(p.id, aus) < 1) return { bild: aus, text: LAGER[GOODS[aus].s] + ' voll', rat: 'Schaffe Platz zum Abliefern.' };
  if (p.goods[g] >= n) return { bild: g, text: 'Bereit zur Abholung', bereit: true };

  // Erst weiter zurückgehen, wenn der vorhandene Zulieferer tatsächlich wartet.
  const q = quelle(w, p, g), vor = q.weiter && quelle(w, p, q.weiter);
  const ein = q.t && fluss(q.t).ein[0];
  const rat = [q.rat, vor?.rat, !q.t && w.handel(p.id) === null && 'Kein Markt für den Zukauf.'].filter(Boolean).join(' ');
  const kauf = q.unterwegs || vor?.unterwegs ? null : (vor && angebot(w, p, q.weiter)) || angebot(w, p, g);
  const text = n > 1 ? `Noch ${Math.ceil(n - p.goods[g])} ${ware(g)} nötig` : grund.txt;
  return { bild: g, text, rat, ziel: q.ziel, feld: vor?.ziel, t: q.t, ein, kauf };
}
