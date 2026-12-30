// Zwei Blicke in denselben Speicher. Die Vorschau liest nur den heutigen Bestand.
import { h, I, txt, cls, zeig, att, neu, knopf, kopf, zeile, fuss } from './hud-core.js';
import { kost, rationName, RANG } from './hud-info.js';
import { FOODS, GOODS, LUX } from '../data/goods.js';
import { BLD } from '../data/buildings.js';
import { RATIONS, TPS } from '../data/balance.js';
import { RATION } from '../data/preussen/werte.js';
import { bedarf, hatBesatzung } from '../sim/besatzung.js';
import { FEAST_WAIT, feastPlan } from '../sim/court.js';

// Halbe Rationen kosten Achtel. Nur die Anzeige rundet, nie der Vergleich mit dem Bedarf.
const zahlen = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 });
const menge = n => n > 0 && n < 0.0005 ? '<0,001' : zahlen.format(n);
const speisen = n => menge(n) + (n === 1 ? ' Speise' : ' Speisen');
const reicht = (n, alle) => n < alle ? `für ${n} von ${alle}` : alle === 1 ? 'für eine Person' : `für alle ${alle}`;
const taeglich = (w, p) => p.id === 0 && hatBesatzung(w);

export function wochenkost(p, i = p.ration, abzug = 0) {
  const { da, je } = kost(p, i), vorrat = Math.max(0, da - abzug);
  // weekly verteilt anteilig. Gezählt wird, wie vielen ganzen Rationen der Vorrat entspricht.
  const koepfe = je ? Math.min(p.people, Math.floor((vorrat + 1e-8) / RATIONS[i].use)) : 0;
  const rest = Math.abs(vorrat - je) < 1e-8 ? 0 : vorrat - je;
  return { vorrat, je, koepfe, fehlt: Math.max(0, -rest), rest: Math.max(0, rest) };
}

function wochenzeile(p, i) {
  if (!p.people) return ['Keine Einwohner', 'Zurzeit keine Ausgabe.'];
  if (!RATIONS[i].use) return ['', 'Nächste Woche wird nichts verteilt.'];
  const q = wochenkost(p, i), knapp = q.koepfe < p.people;
  const bilanz = knapp ? `${menge(q.fehlt)} zu wenig` : `Rest ${menge(q.rest)}`;
  return [`Vorrat ${reicht(q.koepfe, p.people)}`, `Nächste Woche · ${speisen(q.je)} nötig · ${bilanz}`, knapp ? -1 : 0];
}

export function rationen(H, regler) {
  const tag = taeglich(H.w, H.p), lager = h('div'), letzte = h('div.leise');
  // Die Besatzung hat drei Stufen. Die Stellung 0 bedeutet dort Roggenbrei, nicht Nulldiät.
  const name = tag ? i => RATION[2 - i].n : rationName;
  const ist = tag ? () => 2 - (H.w.flags.bes?.ration ?? 0) : () => H.p.ration;
  const r = regler('ration', 'Rationen', tag ? RATION : RATIONS, name, 2, i => {
    const { w, p } = H;
    let zeilen;
    if (tag) {
      // bedarf legt bei alten Spielständen ggf. den Tagesbericht an. Nur auf einer Kopie erlauben.
      const b = bedarf(w.flags.bes ? w : { ...w, flags: { ...w.flags } }, 2 - i);
      const knapp = b.je > b.da, koepfe = knapp ? Math.floor(b.tage * b.koepfe + 1e-8) : b.koepfe;
      const ausgabe = speisen(b.je) + ' am Tag' + (RATION[2 - i].korn ? ' mit Korn und Mehl' : '');
      zeilen = [b.koepfe ? 'Vorrat ' + reicht(koepfe, b.koepfe) : 'Niemand an der Tafel',
        ausgabe + (knapp ? ` · ${menge(b.je - b.da)} zu wenig` : ''), knapp ? -1 : 0];
    } else {
      zeilen = wochenzeile(p, i);
      const waren = FOODS.filter(g => p.goods[g] > 0);
      neu(lager, waren.map(g => g + menge(p.goods[g])).join('|'), () => waren.length
        ? [h('span.leise', 'Im Speicher  '), ...waren.map(g => h('span.posten', { tip: () => GOODS[g].n, role: 'img', 'aria-label': GOODS[g].n + ' ' + menge(p.goods[g]) }, I(g, 18), menge(p.goods[g])))]
        : h('span.leise', 'Der Kornspeicher ist leer.'));
      // Am Wochenwechsel wird erst last abgelegt und dann die neue Ausgabe in week gebucht.
      const lieferung = p.last?.foodIn, verteilt = p.week?.food;
      zeig(letzte, lieferung != null);
      if (lieferung != null) txt(letzte, `Letzte Woche ${menge(lieferung)} geliefert` + (verteilt != null ? ` · zuletzt ${menge(verteilt)} verteilt` : ''));
    }
    att(input, 'aria-valuetext', [name(i), ...zeilen.slice(0, 2)].join('. '));
    return zeilen;
  }, ist);
  const input = r.box.querySelector('input');
  if (!tag) r.box.append(lager, letzte);
  // Bei Roggenbrei setzt besatzungCmd für die Beliebtheit dieselbe Stufe wie bei halber Kost.
  r.stimmung = o => tag && o.ration === 0 ? { ...o, ration: 1 } : o;
  return r;
}

// Mindestbestand und Stückzahl sind in sim/court.js nicht einzeln exportiert.
// Über die Freigabe und die Auswahl entscheidet ausschließlich feastPlan.
const MINDESTVORRAT = 16, JE_SORTE = 2;
const fehlt = (p, g) => `${menge(JE_SORTE - p.goods[g])} ${GOODS[g].n}`;
const oder = liste => liste.length < 2 ? liste[0] : liste.slice(0, -1).join(', ') + ' oder ' + liste.at(-1);

function hindernis(w, p, f, da, fein) {
  if (!w.bld(p.keep)) return f.why;
  if (!w.count(p.id, 'kitchen')) {
    if (w.count(p.id, 'kitchen', true)) return 'Die Hofküche ist noch im Bau.';
    const rang = BLD.kitchen.rank;
    if (p.locked?.includes('kitchen') || rang > p.maxRank) return 'Die Hofküche ist in dieser Partie gesperrt.';
    if (p.rank < rang) return `Die Hofküche kannst du ab Rang ${RANG(p, rang)} bauen.`;
    return f.why;
  }
  if (p.feastT && p.feastT + FEAST_WAIT > w.t) return f.why;
  const mangel = MINDESTVORRAT - da;
  if (mangel > 0) return `${speisen(mangel)} ${mangel === 1 ? 'fehlt' : 'fehlen'} zum Mindestvorrat von ${MINDESTVORRAT}.`;
  return fein || f.why;
}

export function tafelplan(w, p) {
  if (p.feast) {
    const sek = Math.max(1, Math.ceil((p.feast.end - w.t) / TPS));
    return { laeuft: true, ehre: p.feast.h, grund: `Noch ${sek} ${sek === 1 ? 'Sekunde' : 'Sekunden'} bis zum Festende.` };
  }
  const f = feastPlan(w, p);
  const fein = f.kinds.length ? '' : `Die Küche braucht noch ${oder(LUX.map(g => fehlt(p, g)))}.`;
  const grund = p.alive === false ? 'Die Herrschaft ist gefallen.' : f.why && hindernis(w, p, f, kost(p).da, fein);
  const zutaten = [...f.kinds, ...(f.ale ? ['ale'] : [])];
  const waren = zutaten.map(g => [g, JE_SORTE]);
  // Die Küche nimmt die Speisen der Reihe nach, anders als bei der wöchentlichen Ausgabe.
  let offen = f.food;
  for (const g of FOODS) {
    const n = Math.min(offen, p.goods[g]);
    if (n > 0) waren.push([g, n]);
    offen -= n;
    if (offen <= 0) break;
  }
  const danach = wochenkost(p, p.ration, f.food);
  const volkskost = danach.je && !taeglich(w, p) ? ' ' + reicht(danach.koepfe, p.people) : '';
  return { grund, fein, gaeste: f.guests, ehre: f.kinds.length ? f.honour : 0, waren, zutaten, essen: f.food,
    rest: grund ? '' : `Danach bleiben ${speisen(danach.vorrat)}${volkskost}.`,
    mehr: [...LUX, 'ale'].filter(g => !zutaten.includes(g)).map(g => fehlt(p, g)) };
}

export function festmahl(H) {
  const fk = h('.ho-f', { style: { display: 'flex' } }), fw = h('p.ho-w'), fe = h('span.posten.ho-e');
  const fb = knopf('Zu Tisch bitten', { bild: 'feast', ui: 'act:feast',
    click: () => {
      if (H.game.cmd({ t: 'feast' }).ok) { H.hinweis.hide(); H.top.tick(); }
      H.buch.tick();
    },
    tip: () => {
      const q = tafelplan(H.w, H.p);
      if (q.laeuft) return [];
      return [kopf(`Tafel für ${q.gaeste} Gäste`), q.fein !== q.grund && q.fein,
        !q.grund && q.waren.map(([g, n]) => zeile(GOODS[g].n, `−${menge(n)} von ${menge(H.p.goods[g])}`)),
        `Mindestens ${MINDESTVORRAT} Speisen müssen im Speicher liegen. Davon gehen ${q.essen} an die Tafel.`,
        q.ehre > 0 && q.mehr.length > 0 && fuss(`Mehr Ehre mit zusätzlich ${oder(q.mehr)}.`)];
    } });
  function tick() {
    const q = tafelplan(H.w, H.p);
    neu(fe, [q.gaeste, q.ehre].join(), () => [q.gaeste && `${q.gaeste} Gäste  `, q.ehre && [I('honour', 20), '+' + q.ehre]]);
    neu(fk, [q.essen, q.zutaten].join(), () => q.laeuft ? h('b', 'Die Tafel ist gedeckt.') :
      [h('span.posten', I('nahrung', 20), speisen(q.essen)), ...q.zutaten.map(g => h('span.posten', I(g, 20), JE_SORTE + ' ' + GOODS[g].n))]);
    txt(fw, q.grund || q.rest);
    cls(fw, 'leise', q.grund && !q.laeuft);
    att(fb, 'aria-disabled', q.grund ? 'true' : null);
    const kosten = !q.grund && q.waren.map(([g, n]) => menge(n) + ' ' + GOODS[g].n).join(', ');
    att(fb, 'aria-description', q.grund || kosten + '. ' + q.rest);
  }
  return { fk, fw, fe, fb, tick };
}
