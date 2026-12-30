// Eine ausgewählte Person behält ihre ID, auch wenn sie den Betrieb wechselt.
import { auswahlbild } from './art/aufgebot.js';
import { h, txt, rem, bild, zeig, neu, knopf, kopf, taste, z0, zk, pz } from './hud-core.js';
import * as K from './hud-info.js';
import { BLD } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { satz } from '../sim/gewerk.js';
import { JOB_KIND } from '../data/kinds.js';
import { person, druck, heute, vorname } from '../sim/person.js';
import { geradeEben } from '../sim/runde.js';
import { taetig, amBau } from './dorfklick.js';
import { bautaetigkeit } from '../render/construction-gewerke.js';
import { menge, reiheVon } from '../data/worte.js';
import { TUT } from '../data/verfolgen.js';

const HANDGRIFF = {
  chop: 'Fällt einen Baum', saw: 'Sägt Holz', hammer: 'Hämmert', dig: 'Gräbt', pick: 'Arbeitet mit der Spitzhacke',
  reap: 'Mäht das Korn', pluck: 'Pflückt', milk: 'Melkt eine Kuh', shear: 'Schert ein Schaf', stir: 'Rührt im Kessel',
  fish: 'Angelt', aim: 'Legt an', sweep: 'Fegt', bless: 'Segnet die Leute', pray: 'Betet', dance: 'Tanzt',
  lute: 'Spielt die Laute', juggle: 'Jongliert', talk: 'Im Gespräch', cheer: 'Jubelt', idle: 'Wartet',
  griff: 'Hat alle Hände voll zu tun', ernten: 'Schneidet und liest auf', heb: 'Hebt etwas auf', setz: 'Setzt etwas ab',
  lachen: 'Lacht', sitzbrot: 'Isst sein Brot', sitzkrug: 'Trinkt einen Schluck', brechen: 'Bricht Gestein', schieben: 'Arbeitet am Ofen', tauchen: 'Taucht etwas ein',
  seilziehen: 'Zieht am Seil', kurbeln: 'Dreht die Kurbel', treten: 'Tritt auf der Stelle', binden: 'Bindet ein Bündel', strecken: 'Streckt den Rücken', pruefen: 'Prüft das Werkstück',
  dreschen: 'Drischt Korn', schoepfen: 'Schöpft', verneigen: 'Verneigt sich', stampfen: 'Stampft', wetzen: 'Wetzt die Klinge', hacken: 'Hackt den Boden', schaben: 'Schabt', schleifen: 'Schleift am Stein',
};
const LAST = { log: 'einen Stamm', milk: 'Milch', bucket: 'einen Eimer', sapling: 'einen Setzling', waste: 'Unrat',
  korb: 'einen leeren Korb', eimer: 'einen leeren Eimer', eimerVoll: 'einen vollen Eimer', kraxe: 'die leere Trage', erz: 'einen Korb Erz', scheite: 'Brennholz', korn: 'einen Sack Korn', teig: 'Teiglinge', glut: 'glühendes Eisen', klinge: 'eine Klinge', stange: 'eine Stange',
  tuch: 'Tuch', waben: 'eine Schüssel Waben', zeidel: 'die Honigkiepe', jochLeer: 'das leere Joch', vlies: 'ein Vlies', haelfte: 'eine Schweinehälfte', sense: 'die Sense', kruege: 'zwei Krüge', kiste: 'eine Kiste',
  leereimer: 'einen leeren Eimer', loescheimer: 'einen leeren Eimer', wassereimer: 'einen Eimer Wasser', pecheimer: 'einen Eimer Pech', kraeuter: 'frische Kräuter', trockenkraut: 'getrocknete Kräuter', pulver: 'eine Schale zerstoßener Kräuter', schale: 'eine leere Schale', trank: 'eine Schale Trank', arznei: 'ihren Arzneikorb', pechfass: 'ein leeres Fass',
  handkorb: 'einen leeren Handkorb', handapfel: 'einen Handkorb Äpfel', handtraube: 'einen Handkorb Trauben', handdolde: 'einen Handkorb Hopfen' };
const ohneStelle = u => !u.job && !u.crim && !u.sick && !u.leave;

// Was seine Hände im Bild gerade am Bau tun. null = er ist nicht zu sehen oder dort, wo ihn die Rechnung hat
function amWerk(H, u) {
  const S = H.game.stage, m = S?.mem?.get(u.id), q = m?.bau; if (!q || q.heim || S.time - m.t > 0.3) return null;
  const t = q.C.r.nach && q.E[0]?.was === 'warte' ? '' : bautaetigkeit(m) || '', fest = !!amBau(S, u) || q.meister;
  return t || fest ? { tat: t ? t[0].toUpperCase() + t.slice(1) : 'Arbeitet am Bau', bild: 'bauen', bau: true } : null;
}

export function arbeitsplatz(H, u) {
  const am = amBau(H.game.stage, u); if (am && am.pl === H.me) return am; // im Bild ist er dort noch nicht fertig
  const b = u.job && H.w.bld(u.job);
  if (!b || b.pl !== H.me || !b.on || b.gone || b.hp <= 0 || !b.ws?.includes(u.id) || H.game.stage?.geheim?.(b)) return null;
  if (b.site || u.siteJob) return u.siteJob?.id === b.id && b.site?.workers?.includes(u.id) ? b : null;
  return b.prog >= 1 && BLD[b.t]?.w ? b : null;
}

function ohneArbeit(w, p) {
  let frei = 0, ruht = 0, fertig = 0, bau = 0;
  for (const b of w.blds) {
    if (b.pl !== p.id || b.gone || !BLD[b.t].w) continue;
    if (b.prog < 1) { if (b.on) bau++; continue; }
    fertig++;
    if (!b.on) ruht++;
    else if (b.burn <= 0 && !(b.shun > w.t)) frei += Math.max(0, BLD[b.t].w - (b.ws?.length || 0));
  }
  if (frei) return [frei === 1 ? 'Eine Stelle frei' : `${frei} Stellen frei`, 'Die Betriebe stellen ihre Leute selbst ein.'];
  if (ruht) return ['Keine Stelle frei', 'Im Herrschaftsbuch kannst du ruhende Betriebe wieder öffnen.'];
  if (bau) return ['Noch keine Stelle frei', 'Nach dem Richtfest gibt es neue Arbeit.'];
  if (!fertig) return ['Noch kein Betrieb', 'Sobald du den ersten Betrieb baust, finden die Leute selbst zur Arbeit.'];
  return ['Keine Stelle frei', 'Sobald ein Betrieb Leute braucht, stellt er sie selbst ein.'];
}

const PAUSE = new Set(['lachen', 'sitzbrot', 'sitzkrug', 'strecken', 'verneigen']); // tut man überall gleich, in keinem Betrieb ist es Arbeit
export function handgriff(b, a) {
  if (PAUSE.has(a)) return HANDGRIFF[a];
  if (a === 'idle') return b.t === 'guardhouse' ? 'Hält Wache' : 'Wartet';
  if (BLD[b.t].job?.k === 'farm') {
    const g = BLD[b.t].job.crop;
    if (b.ph === 2) return 'Erntet ' + K.ware(g);
    if (g === 'apple') return 'Pflegt die Apfelbäume';
    if (g === 'grape') return 'Pflegt die Reben';
    return b.ph === 0 ? 'Bestellt das Feld' : 'Pflegt das Feld';
  }
  const T = TUT[b.t]; return T?.[a] || (a === 'talk' && HANDGRIFF.talk) || T?.['*'] || HANDGRIFF[a] || 'Bei der Arbeit';
}

// Der nächste Warenwechsel entscheidet, ob die Last zum Betrieb oder ins Lager geht.
// Keine späteren Gänge aus derselben Arbeitsfolge als aktuelle Lieferung ausgeben.
function arbeit(w, u, b) {
  const q = u.q || [], [op, a] = q[0] || [], g = u.carry, j = u.siteJob;
  const pause = K.pause(w, u);
  if (pause) {
    const weg = (op === 'go' || op === 'in') && { schlaf: 'Geht zur Nachtruhe', schenke: 'Hat Feierabend' }[u.pause];
    return { tat: weg || pause };
  }
  if (j) {
    const holen = j.phase === 'fetch' && GOODS[j.material], s = holen && w.bld(j.store);
    const tat = holen ? 'Holt ' + menge(j.material, j.amount) : GOODS[g] ? 'Trägt ' + menge(g, u.cn) : j.arrived != null ? 'Arbeitet am Bau' : 'Geht zur Baustelle';
    const ort = s && s.pl === u.pl && !s.gone ? ['Abholung', 'b:' + s.t, BLD[s.t].n] : null;
    return { tat, ort, bild: g || 'bauen', bau: true, holt: j.phase === 'fetch' };
  }
  const stopp = u.wait > w.t || !q.length || op === 'weile' || (op === 'neben' && q[0][4] == null); // setzt sich so lange hin oder kehrt (VERWEILEN), seine Ware steht neben ihm
  const grund = stopp && K.warum(b.why);
  if (grund?.k === 'need' && GOODS[grund.a] && !g) return { tat: grund.txt, bild: grund.bild, ware: grund.a, rat: grund.rat };
  if (grund) return {
    tat: GOODS[g] ? 'Trägt ' + menge(g, u.cn) : 'Wartet',
    ort: ['Im Betrieb', grund.bild, grund.txt], rat: grund.rat, ware: GOODS[grund.a] ? grund.a : null,
  };
  const regie = satz(w, u); // steht der Handgriff im Regiebuch (js/data/gewerke.js), sagt die Tafel genau das
  if (regie) { const aus = K.fluss(b.t, b.prod).aus[0]; return { tat: regie, ware: aus, bild: GOODS[g] ? g : undefined, ort: aus && ['Erzeugnis', aus, GOODS[aus].n] }; }
  const naechste = q.find(o => !['go', 'in', 'do'].includes(o[0]));
  const holen = !g && (op === 'go' || op === 'take') && naechste?.[0] === 'take';
  const ware = holen ? naechste[1] : g;
  if (GOODS[ware]) {
    const tat = (holen ? 'Holt ' : u.kind === 'oxcart' ? 'Fährt ' : 'Trägt ') + menge(ware, holen ? naechste[2] : u.cn);
    const art = GOODS[ware].s;
    let ort;
    if (K.LAGER[art] && (holen || naechste?.[0] === 'put')) ort = [holen ? 'Abholung' : 'Lieferziel', 'b:' + K.LAGERBAU[art], K.LAGER[art]];
    else if (b.t === 'kitchen' && naechste?.[0] === 'drop') ort = ['Zum Festmahl', 'b:keep', BLD.keep.n];
    else if (['drop', 'store', 'ale'].includes(naechste?.[0])) ort = ['Lieferziel', 'b:' + b.t, BLD[b.t].n];
    return { tat, ort, ware, bild: ware };
  }
  const f = K.fluss(b.t, b.prod), aus = f.aus[0];
  let tat = 'Bei der Arbeit';
  if (g === 'sapling' && op === 'do') tat = 'Pflanzt einen Baum';
  else if (g === 'bucket' && naechste?.[1] === 'dowse') tat = op === 'do' ? 'Löscht den Brand' : 'Bringt Löschwasser';
  else if (LAST[g]) tat = 'Trägt ' + LAST[g];
  else if (op === 'do') tat = handgriff(b, a);
  else if (op === 'near') tat = b.t === 'hunter' ? 'Auf der Jagd' : b.t === 'healer' ? 'Geht zu einem Kranken' : JOB_KIND[b.t] === 'priest' ? 'Geht zu den Leuten' : 'Unterwegs';
  else if (op === 'go' || op === 'in') {
    if (q[0][5] === b.id || q[1]?.[5] === b.id) tat = u.inb === b.id ? 'Am Arbeitsplatz' : 'Geht zum Arbeitsplatz';
    else if (naechste?.[0] === 'pile') tat = 'Holt eine Fuhre ab';
    else if (u.tree >= 0) tat = 'Geht zum Baum';
    else if (b.t === 'guardhouse') tat = 'Geht Streife';
    else tat = 'Unterwegs';
  } else if (stopp) tat = 'Wartet';
  const ort = aus && (b.madeW?.[aus] > 0
    ? ['Wochenertrag des Betriebs', aus, menge(aus, b.madeW[aus])]
    : ['Erzeugnis', aus, GOODS[aus].n]);
  return { tat, ort, ware: aus || f.ein[0] };
}

function angabe() {
  const titel = h('.unterzeile'), icon = h('span.bi'), wert = h('b'), el = h('.blk', titel, h('.wert', icon, wert));
  el.stell = q => { zeig(el, q); if (q) { txt(titel, q[0]); bild(icon, q[1], 24); txt(wert, q[2]); } };
  return el;
}

// Alles, was man weiß, als Zettel am Namen: Eigenart, Ankunft, Familie, Zuhause, Lebenslauf, Tageswerk
const DAHEIM = { house: 'Schläft im Wohnhaus.', keep: 'Schläft in der Hauptburg.' };
export const liste = L => L.map(q => q.name).join(', ').replace(/, ([^,]*)$/, ' und $1');
function steckbrief(H, u) {
  const { w } = H, q = person(w, u); if (!q) return []; const e = q.partner, t = heute(w, u), P = h('p', q.zug[1]), Z = [P, h('p.leise', q.seit.txt)];
  const F = [e && (e.lebt && !e.fort ? `Verheiratet mit ${e.name}.` : e.fort ? `${e.name} ist fort.` : `Verwitwet nach ${e.name}.`), q.kinder.length && `${q.kinder.length > 1 ? 'Kinder' : q.kinder[0].fem ? 'Tochter' : 'Sohn'}: ${liste(q.kinder)}.`, q.eltern.length && `Eltern: ${liste(q.eltern)}.`, q.haus ? DAHEIM[q.haus.t] || 'Hat hier ein eigenes Bett.' : ''].filter(Boolean); if (F.length) Z.push(h('p', F.join(' ')));
  for (const l of q.leben.slice(-4)) Z.push(h('p.leise', l.txt)); if (t.gaenge) Z.push(h('p', `Heute ${t.gaenge === 1 ? 'ein Gang' : zk(t.gaenge) + ' Gänge'} mit ${reiheVon(t.waren.map(([g, n]) => menge(g, n)))}.`)); return [kopf(`${q.name}, ${q.alter}`), ...Z];
}

// Was tut er gerade? { tat, ort, bild, ware, rat, bau }. b = arbeitsplatz(H, u)
export function lage(H, u, b = arbeitsplatz(H, u)) {
  const { w, p } = H, am = b && amWerk(H, u); if (am) return am; if (b) return arbeit(w, u, b);
  if (u.u === 'gast' || u.pause === 'fest' && u.pauseT > w.t) return { tat: K.pause(w, u) };
  if (ohneStelle(u)) { const [stellen, rat] = ohneArbeit(w, p), tun = geradeEben(w, u, c => vorname(w, c)) || K.pause(w, u); return { tat: tun ? tun[0].toUpperCase() + tun.slice(1) : 'Wartet auf Arbeit', ort: ['Arbeit im Dorf', 'idle', stellen], rat, frei: stellen }; }
  if (u.sick) return { tat: 'Ist krank', bild: 'sick' }; if (u.crim) return { tat: u.crim === 1 ? 'Auf Diebeszug' : 'Ergriffen', bild: 'crime' }; return { tat: u.leave ? 'Verlässt die Herrschaft' : 'Aus dem Volk' };
}

export function dorfbewohner(H, u, hp, zu) {
  const { w, p, game } = H, name = h('h3', { tip: () => steckbrief(H, u) }), rolle = h('.leise'), art = h('p.person-art');
  const icon = h('span.bi', { html: rem(auswahlbild(u, p, H.farbe(u.pl))) });
  const folgen = knopf('Folgen', { bild: 'auge', ui: 'dorf:folgen', cls: '.person-folgen', taste: 'KeyF', tip: () => [kopf('Folgen', { taste: taste('KeyF') }), h('p', 'Die Kamera geht mit, von oben bis auf Augenhöhe. Auch ein Doppelklick genügt.')], click: () => H.folge?.folge(u.id) });
  const links = h('.wl', h('.wb.we', icon), h('.wn', name, rolle, art, hp, zu));
  const ziel = h('.blk'), ort = angabe(), bestand = angabe(), rat = h('p.wd'), sorge = h('b'), drueckt = h('.blk.person-druck', h('.unterzeile', 'Was drückt'), sorge);
  const mitte = h('.wm', ziel, ort, bestand, drueckt, rat, folgen);
  const gewaehlt = () => H.w === w && game.sel.units.length === 1 && game.sel.units[0] === u.id && w.unit(u.id) === u && u.pl === H.me && !u.rm && u.hp > 0;
  function tick() {
    const aktuell = gewaehlt(); zeig(links, aktuell); zeig(mitte, aktuell);
    if (!aktuell) return;
    const b = arbeitsplatz(H, u), am = amBau(game.stage, u), baut = !!am || !!b?.site, frei = !am && ohneStelle(u);
    const wer = person(w, u), beruf = taetig(w, u, am) || (u.fem ? 'Dorfbewohnerin' : 'Dorfbewohner');
    txt(name, wer?.name || beruf); txt(rolle, [frei ? 'Ohne Arbeit' : wer ? beruf : '', wer && wer.alter + ' Jahre'].filter(Boolean).join(', '));
    zeig(art, wer); txt(art, wer?.zug[0] || ''); const D = wer && druck(w, u)[0]; zeig(drueckt, D); txt(sorge, D?.txt || '');
    hp.stell(u.hp, u.mhp);
    const L = lage(H, u, b);
    zu.stell(u.sick ? 2 : 0, L.bild || (b ? 'bauen' : 'leute'), L.tat);
    ort.stell(L.ort);
    const g = L.ware;
    bestand.stell(L.bau ? ['Baufortschritt', 'bauen', pz(am ? Math.min(0.99, game.stage.buildings.rec.get(b.id)?.stand?.q ?? 1) : b.prog)] : g && ['Im Vorrat', g, z0(Math.floor(p.goods[g])) + ' ' + GOODS[g].n]);
    zeig(rat, L.rat); txt(rat, L.rat || '');
    // Nur beim Wechsel der Stelle den Knopf ersetzen. Beim Abliefern bleibt der Tastaturfokus erhalten.
    zeig(ziel, b || frei);
    neu(ziel, b ? b.id + (baut ? 'bau' : '') : frei ? 'buch' : '', () => {
      if (!b && !frei) return [];
      const titel = b ? baut ? 'Baustelle' : 'Arbeitsplatz' : 'Herrschaftsbuch';
      return [h('.unterzeile', titel), knopf(b ? BLD[b.t].n : 'Betriebe', {
        bild: b ? 'b:' + b.t : 'buch', ui: b ? 'dorf:arbeit' : 'dorf:betriebe',
        tip: () => [kopf(b ? baut ? 'Zur Baustelle' : 'Zum Arbeitsplatz' : 'Alle Betriebe ansehen')],
        click: () => {
          if (!gewaehlt() || arbeitsplatz(H, u) !== b) return;
          if (b) { game.selectBld(b.id); game.focus(b.cx, b.cz); }
          else if (ohneStelle(u)) H.buch.auf('betriebe');
        },
      })];
    });
  }
  return { art: 'fremd', el: [links, mitte], tick };
}
