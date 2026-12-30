// Betriebsblatt. Nur lesen, auch während einer Pause und zwischen zwei Volkszählungen.
import { BLD } from '../data/buildings.js';
import { POP_TIP } from '../data/balance.js';
import { fluss, haken, homes, LAGERBAU, schnitt, sperre, ware } from './hud-info.js';
import { lieferweg } from './hud-lieferwege.js';

// Wie tickJobs und assign in sim/jobs.js. Die Baustellen kommen vor den Betrieben.
// p.idle kann nach dem Anhalten bis zur nächsten Zählung noch den alten Stand zeigen.
const RANG = { food: 5, res: 4, town: 3, craft: 2, court: 1, mil: 1, castle: 1 };
const vorrang = (a, b) => (b.prio || 0) - (a.prio || 0);
const belegung = b => (b.ws?.length || 0) / BLD[b.t].w;
const zuerst = (a, b) => vorrang(a, b) || belegung(a) - belegung(b)
  || RANG[BLD[b.t].cat] - RANG[BLD[a.t].cat] || a.id - b.id;

function belegschaft(w, p) {
  let volk = 0, frei = 0, bau = 0, gebunden = 0;
  for (const u of w.units) {
    if (u.u !== 'civ' || u.pl !== p.id || u.leave || u.rm || u.hp <= 0) continue;
    volk++;
    if (u.siteJob) bau++;
    if (u.job || u.sick || u.crim) continue;
    if ((u.inside && u.q?.[0]?.[3] !== 1) || (u.pauseT > w.t && ['feuer', 'alarm', 'braut'].includes(u.pause))) gebunden++;
    else frei++;
  }
  return { volk, frei, bau, gebunden };
}

function arbeitsrat(w, p, { volk, frei, bau, gebunden }, gesucht, ruhend) {
  if (!p.alive) return 'Du kannst keine Betriebe mehr anweisen.';
  if (!volk) return 'Zurzeit gibt es keine Bürger.';
  if (gesucht > frei) {
    const n = gesucht - frei, fehlt = n === 1 ? 'Eine Arbeitskraft fehlt.' : `Es fehlen ${n} Arbeitskräfte.`;
    if (bau >= n) return fehlt + (bau === 1 ? ' Eine Person arbeitet noch am Bau.' : ` ${bau} Leute arbeiten noch am Bau.`);
    if (bau + gebunden >= n) return fehlt + ' Die übrigen Leute sind noch anderweitig beschäftigt.';
    if (!p.keep || (w.opt.vorrat && p.id === 0) || w.flags.pr || p.full) return fehlt + ' Halte weniger dringende Betriebe an.';
    if (p.pop < POP_TIP) return `${fehlt} Erst ab ${POP_TIP} Beliebtheit ziehen Leute zu.`;
    if (volk < homes(w, p)) return fehlt + ' Für Zuzug sind noch Betten frei.';
    const grund = sperre(w, p, 'house');
    if (grund?.k === 'fehlt') return `${fehlt} Für ein Wohnhaus fehlen ${Math.ceil(BLD.house.cost.wood - p.goods.wood)} Holz.`;
    return fehlt + (grund ? ' Alle Betten sind belegt.' : ' Baue ein Wohnhaus für den Zuzug.');
  }
  if (gesucht) return bau ? 'Beim Verteilen der Arbeit gehen Baustellen vor.' : 'Freie Leute treten ihre Stellen von selbst an.';
  const s = frei === 1 ? 'Eine Arbeitskraft ist frei.' : frei ? `${frei} Leute suchen Arbeit.` : '';
  if (ruhend) return [s, ruhend === 1 ? 'Eine Stelle ruht.' : `${ruhend} Stellen ruhen.`].filter(Boolean).join(' ');
  return s || (bau ? 'Ein Teil der Leute arbeitet am Bau.' : '');
}

// Zwei Backhäuser warten auf Mehl, aber nur eines kommt zum Speicher.
// Erst nach der Gegenprobe aus der Gebäudeauswahl die Sprungziele bündeln.
function hindernisse(w, p) {
  const gruppen = new Map();
  for (const q of haken(w, p)) {
    const code = q.l.code;
    if (!['need', 'noway', 'nostore'].includes(code?.k)) { gruppen.set(q.k, q); continue; }
    for (const id of q.ids) {
      const weg = lieferweg(w, p, w.bld(id));
      if (weg?.bereit || (!weg && code.k === 'nostore' && w.stores(p.id, code.a).length)) continue;
      const l = weg ? { ...q.l, txt: weg.text, bild: weg.bild } : q.l;
      const k = q.t + '|' + l.txt;
      if (!gruppen.has(k)) gruppen.set(k, { k, t: q.t, l, weg, ids: [] });
      gruppen.get(k).ids.push(id);
    }
  }
  return gruppen.values();
}

function abhilfe(w, p, q) {
  const b = w.bld(q.ids[0]), code = q.l.code, weg = q.weg;
  if (!p.alive || !b) return '';
  if (b.burn > 0) return 'Halte den Weg für die Helfer frei. Sie löschen von selbst.';
  if (q.offen) {
    if (!p.people) return '';
    if (q.prio && q.ids.length > 1) return `Vorrang für ${q.prio} von ${q.ids.length} Betrieben.`;
    return q.prio ? 'Dieser Betrieb hat Vorrang bei der Zuteilung.' : 'Hier wird als Nächstes eine Stelle besetzt.';
  }
  if (code?.k === 'danger') return 'Vertreibe die Angreifer, damit die Leute zurückkehren.';
  if (!code) return 'Prüfe am Gebäude die Kosten der Reparatur.';
  if (weg?.kauf) {
    const { n, g, gold } = weg.kauf, bezug = g === code.a ? '' : BLD[weg.t].n + ' · ';
    return `${bezug}Im Handel bekommst du ${n} ${ware(g)} für ${gold} Gold.`;
  }
  if (weg?.ziel && !w.bld(weg.ziel).on) return `${BLD[weg.t].n} wieder einschalten.`;
  const lager = weg?.bild.startsWith('b:') ? weg.bild.slice(2) : code.k === 'nostore' && LAGERBAU[code.a];
  if (lager && !w.count(p.id, lager)) {
    if (w.count(p.id, lager, true)) return `${BLD[lager].n} ist noch im Bau.`;
    const grund = sperre(w, p, lager);
    if (grund) return grund.txt + '.';
    if (w.flags.pr) return '';
    return weg?.rat || `${BLD[lager].n} im Baupult wählen und errichten.`;
  }
  if (code.k === 'pilefull') {
    const g = fluss(b.t).aus[0];
    if (w.room(p.id, g) < 1) return `Schaffe Raum für ${ware(g)} auf dem Lagerplatz.`;
  }
  if (code.k === 'full' && code.a === 'stock' && w.handel(p.id) === null)
    return !w.flags.pr && !sperre(w, p, 'stock') ? 'Baue einen weiteren Lagerplatz.' : 'Verbrauche Vorräte, um Platz zu schaffen.';
  return weg ? weg.rat : code.rat;
}

export function betriebsstand(w, p) {
  const leute = belegschaft(w, p), gruppen = new Map(), stellen = [];
  let besetzt = 0, offen = 0, ruhend = 0, gesucht = 0;
  for (const b of w.blds) {
    const d = BLD[b.t];
    if (b.pl !== p.id || !d.w || b.prog < 1) continue;
    let q = gruppen.get(b.t);
    if (!q) gruppen.set(b.t, q = { t: b.t, ids: [], an: 0, da: 0, prio: 0, aus: {} });
    q.ids.push(b.id);
    if (b.prio > 0) q.prio++;
    for (const [g, n] of Object.entries(schnitt(b))) q.aus[g] = (q.aus[g] || 0) + n;
    if (!b.on) { ruhend += d.w; continue; }
    const da = b.ws?.length || 0, fehlt = d.w - da;
    q.an++; q.da += da; besetzt += da; offen += fehlt;
    if (fehlt > 0 && !(b.burn > 0 || b.shun > w.t)) { stellen.push(b); gesucht += fehlt; }
  }

  // Auch eine halb besetzte Mühle sucht Leute. Der erste Sprung gilt genau
  // dem Betrieb, der bei der nächsten Zuteilung an der Reihe ist.
  const luecken = new Map();
  for (const b of stellen.sort(zuerst)) {
    let q = luecken.get(b.t);
    if (!q) luecken.set(b.t, q = { k: 'stelle|' + b.t, t: b.t, ids: [], offen: 0, prio: 0, l: { bild: 'leute', s: 2 } });
    q.ids.push(b.id); q.offen += BLD[b.t].w - (b.ws?.length || 0);
    if (b.prio > 0) q.prio++;
    q.l.txt = q.offen === 1 ? 'Eine Stelle offen' : `${q.offen} Stellen offen`;
  }
  const dringend = [], sonst = [];
  for (const q of hindernisse(w, p)) {
    if (q.l.bild === 'leute') continue; // ersetzt durch die offenen Stellen oben
    q.ids.sort((a, b) => vorrang(w.bld(a), w.bld(b)));
    if (q.l.s > 2 || q.l.code?.k === 'danger') dringend.push(q);
    else sonst.push(q);
  }
  sonst.sort((a, b) => b.l.s - a.l.s || vorrang(w.bld(a.ids[0]), w.bld(b.ids[0])));
  const hakt = [...dringend, ...luecken.values(), ...sonst];
  // Nur die erste Zeile zeigt die Abhilfe direkt. Im Hinweis gelten dieselben Sperren.
  for (const q of hakt) if (q === hakt[0] || !q.offen) q.hilfe = abhilfe(w, p, q);
  return { gruppen, besetzt, offen, frei: leute.frei, hakt, rat: arbeitsrat(w, p, leute, gesucht, ruhend) };
}
