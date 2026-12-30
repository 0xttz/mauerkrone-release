// Vom Spiel gelieferte Werte dürfen nie direkt Teil eines Bildpfads werden.
// Die Mappe enthält ausschließlich öffentlich bekannte Orte und Aufträge.
import { LAND } from '../data/landbriefe.js';
import { SEASONS, TPS } from '../data/balance.js';
import { gegnerInfo } from '../data/fraktionen.js';
import { D, LANDSCHAFT, wer } from './menu-daten.js';
import { standort } from './menu-standlage.js';

const MODUS = { eco: 'Friedliche Jahre', trail: 'Der Lange Weg', campaign: 'Kampagne', tutorial: 'Lehrzeit',
  marienburg: 'Die Marienburg', preussen: 'Die Marienburg', skirmish: 'Gefecht', sandbox: 'Freies Bauen', fehde: 'Fehde' };
const GELAENDE = { tal: 'zwei-brueder', gebirge: 'nebeljoch', hochebene: 'tafelstein', flach: 'vier-linden',
  fluss: 'krummes-wasser', furt: 'dreiwasser', see: 'spiegelsee', moor: 'irrlichtfilz', kueste: 'sechs-am-ufer', wald: 'baerenwinkel' };
const ALT = { Hohenfeld: 'plain', 'Hohlweg am Rabenstein': 'pass', 'Höhenrücken von Kammwacht': 'ridge',
  'Moordamm im Bruch': 'causeway', 'Waldschneise am Köhlerforst': 'clearing', 'Gefrorener See am Firnweiher': 'frozen' };
// Die Mehrspielerkarten gehören auch zum freien Bauen. Hier erzählt
// das Gelände die Geschichte, ohne dem alleinigen Spieler Feinde anzukündigen.
const LANDGUT = {
  'zwei-brueder': 'Durch die Enge zwischen den beiden Hängen führt ein einziger Weg. Wer hier eine Mühle baut, hat Kundschaft aus beiden Tälern.',
  'krummes-wasser': 'Der Fluss hat zwei alte Arme zurückgelassen. An jeder Kehre liegt ein neues Stück Weideland.',
  nebeljoch: 'Nur zwei Wege führen um den Berg. Der kürzere steigt steil an, der längere führt an den Tannen vorbei.',
  spiegelsee: 'Über den See ist es ein Katzensprung. Am Ufer entlang dauert der Weg bis zum anderen Dorf einen halben Tag.',
  baerenwinkel: 'Am Rand der Lichtung liegt schon das erste Holz. Hinter den Bäumen verrät nur der Rauch die nächsten Dächer.',
  dreiwasser: 'Drei Flüsse treffen sich an der Furt. Das Korn für die Mühle wächst am Südufer.',
  irrlichtfilz: 'Dicht beieinander liegen die trockenen Inseln. Dazwischen trägt der Boden nur auf den alten Dämmen.',
  tafelstein: 'Das Erz liegt oben auf der Tafel. Jede Fuhre muss die lange Rampe ins Tal hinab.',
  marktinsel: 'Zwischen den Flussarmen liegt ein ganzer Markt. Von beiden Ufern führen Brücken zu den Ständen.',
  kesselgrund: 'Vier hohe Pässe führen aus den Kesseln zum Weiher. Dort ist es selbst im Sommer kühl.',
  'vier-linden': 'Vier Linden geben der Gegend ihren Namen. Von der Mühle aus sieht man alle vier.',
  krebssee: 'Die Straße folgt dem Ufer. Wer auf die kleine Insel will, muss einen Fischer finden.',
  kreuztal: 'Wo sich die Wege aus vier Tälern treffen, hat sich ein Wirt niedergelassen. Das war eine gute Idee.',
  'fuenf-kuppen': 'Auf jeder Kuppe liegen ein paar Häuser. Im Talgrund ist noch Platz für Felder und Weiden.',
  sternmoos: 'Fünf Dämme laufen im Moor zu einem Stern zusammen. Am trockenen Mittelpunkt steht ein einzelnes Haus.',
  seeumgang: 'Von Hof zu Hof führt der Weg einmal um den ganzen See. Auf dem Wasser kommen die Fischer schneller voran.',
  rossgrat: 'Drei Sättel verbinden die Höfe beiderseits des Grats. Aus dem Wald im Süden kommt das Bauholz.',
  'sechs-am-ufer': 'Die einen Höfe schauen aufs Meer, die anderen ins Gebirge. Dazwischen führt die Straße die ganze Küste entlang.',
};
const TEXT = {
  // Vor dem ersten Dialog sind spätere Wendungen und optionale Ziele tabu.
  lehre4: 'Besetze die Anhöhe am Kammstein und lass deine Pioniere Spitzpfähle gegen die Reiter setzen.',
  m01: 'Setze zwei Holzfäller an den Waldrand und lege sechzig Holz für den Dachstuhl bereit. Fülle den Kornspeicher mit hundert Vorräten.',
  m05: 'Geleite die drei Salzzüge durch den Wald. Dreizehn von Richenzas Leuten müssen Marktbrugg heil erreichen.',
  m10: 'Steige bei Nacht am Küchentor über die Steinmauer.',
  f1: 'Lagere achtzig Laibe Käse ein, ziehe zwölf Kerzen und versorge dreißig Menschen.',
  mb1: 'Baue drei Werke rings um die Burg. Entscheide, wann es genug ist, und nimm die Stadt bei St. Nikolai.',
};
const ZEUGE = {
  lehre3: 'burgwart', m01: 'vater', m02: 'raeuberin', m08: 'hiltrud', m10: 'burgwart',
  m11: 'eberwin', m15: 'wagenmeister', w01: 'meinloh', mb1: 'nalubo', mb2: 'posdraupote', mb3: 'kropelto', mb9: 'jagiello',
};
const hole = (buch, id) => typeof id === 'string' && Object.hasOwn(buch, id) ? buch[id] : undefined;
const text = s => typeof s === 'string' ? s.trim() : '';
const reihe = (...teile) => teile.filter(Boolean).join(' · ');
const satz = t => t && !/[.!?…]$/.test(t) ? t + '.' : t;

function nachbar(p) {
  const lord = p?.herr || p?.ai?.lord;
  const g = gegnerInfo(p?.partei && p.lord !== lord ? p.partei : lord || p?.lord);
  return g?.bild ? { id: g.bild, n: g.n, arms: p.arms || g.arms } : null;
}
function figur(mi) {
  const werId = hole(ZEUGE, mi.id) || mi.intro?.find(e => e.who && !e.wenn && !e.if)?.who;
  return werId && { ...wer(werId), arms: gegnerInfo(werId)?.arms };
}

function auftrag(mi) {
  if (hole(TEXT, mi.id)) return TEXT[mi.id];
  const ziele = mi.goals?.filter(z => z.txt && !z.aus && !z.hidden && !z.geheim && !z.opt && z.f !== 'nie') || [];
  const zeilen = [];
  for (const z of ziele) {
    if (zeilen.length && (zeilen.length >= 3 || zeilen.join(' ').length + z.txt.length > 146)) break;
    zeilen.push(satz(z.txt));
  }
  return zeilen.join(' ');
}

const ORT = { ford: 'den Fährhof', plain: 'den Wachhof', pass: 'den Wachturm', ridge: 'den Nordhof',
  causeway: 'den Bruchhof', clearing: 'den Forsthof', frozen: 'das Nordufer' };
function feldziel(mi, motiv) {
  const [halten, schlagen] = mi.goals?.[0]?.of || [];
  if (!halten?.hold || !schlagen?.n || !hole(ORT, mi.battlefield)) return auftrag(mi);
  const sued = motiv === 'feld-frozen' ? 'das Südufer' : mi.karteInfo?.ortSued || (motiv === 'feld-ford' ? 'Lodenried' : LAND[motiv].orte[1][2]);
  const zahl = n => ({ 10: 'zehn', 12: 'zwölf' })[n] || n;
  return 'Halte ' + ORT[mi.battlefield] + ' ' + zahl(halten.hold / TPS) + ' Sekunden mit ' + zahl(halten.n) +
    ' Mann oder schlage das gegnerische Heer auf unter ' + schlagen.n + ' Mann. Schütze deinen Burgherrn und ' + sued + '.';
}

export function ladedaten(setup, info, bild) {
  const stand = info?.info, land = info?.land, gen = setup?.map?.gen;
  const id = text(setup?.mission?.id || setup?.ref || land?.ref || stand?.ref);
  const art = text(setup?.kind || land?.kind || stand?.kind);
  const frei = art === 'sandbox', vorlage = D.maps.mapById?.(id);
  // Die Heerprobe bleibt in der Galerie eine Feldschlacht, hat aber einen eigenen Landbrief.
  const feld = id === 'field' || ((setup?.mission?.feldSchlacht || info?.feldschlacht) && !hole(LAND, id));
  const sturm = /^sturm-[av]-/.test(id) && hole(LAND, id);
  const mi = setup?.mission || (hole(LAND, id) && D.camp.mission?.(id));
  const leute = setup?.players || land?.leute || [];
  const gast = leute.slice(1).map(nachbar).filter(Boolean);
  const bewohner = leute[0], sitz = text(setup?.map?.name || gen?.name || stand?.map);
  const gebiet = gen?.template || land?.template;
  const spiel = hole(MODUS, art);
  let motiv, titel, rubrik, ziel, person = gast[0], schilde;
  if (feld) {
    const ort = mi?.battlefield || land?.feld || hole(ALT, sitz);
    motiv = hole(LAND, 'feld-' + ort) ? 'feld-' + ort : 'feld-ford';
    titel = motiv === 'feld-ford' ? 'Lodenried' : mi?.n || sitz;
    const wetter = hole({ regen: 'Regen', nebel: 'Nebel', schnee: 'Schnee', sturm: 'Sturm' }, mi?.wetter);
    const zeit = hole({ morgen: 'Morgengrauen', abend: 'Abend', nacht: 'Nacht' }, mi?.zeit);
    rubrik = reihe('Feldschlacht', mi?.sub?.split(' · ')[0], zeit, wetter);
    ziel = mi && feldziel(mi, motiv);
    if (mi?.eigenePartei && bewohner?.arms) schilde = [bewohner.arms, person?.arms];
  } else if (sturm) {
    motiv = id;
    const angriff = id.startsWith('sturm-a-'), wellen = mi?.goals?.[0]?.n;
    rubrik = reihe('Belagerung', LAND[id].orte[0][2], angriff ? 'Angriff' : 'Verteidigung');
    titel = mi?.n || sitz;
    if (angriff && person) ziel = 'Brich durch die Mauer und bezwinge ' + person.n + '.';
    else if (!angriff && wellen) ziel = (wellen === 99 ? 'Halte stand, solange du kannst.' : 'Wehre alle ' + (wellen === 5 ? 'fünf' : 'drei') + ' Angriffe ab.') +
      ' Schütze deinen Burgherrn und schließe die Breschen zwischen den Wellen.';
    else if (mi) ziel = auftrag(mi);
  } else if (mi && hole(LAND, id)) {
    motiv = id; titel = mi.n; person = figur(mi);
    const ort = mi.sub?.split(/:| · /)[0]?.replace(/, | im /, ' · ');
    const teile = (ort || sitz).split(' · ').filter(t => !titel.includes(t) && !(spiel || '').includes(t));
    rubrik = /^w\d+$/.test(id) ? reihe('Der Lange Weg', mi.map?.gen?.name || sitz) :
      reihe(/^p0[123]$/.test(id) ? 'Prolog' : spiel || hole(MODUS, mi.kind), ...teile);
    ziel = auftrag(mi);
  } else {
    const karte = vorlage?.id || hole(GELAENDE, gebiet);
    const eigen = land?.werkstatt || setup?.werkprobe || (!vorlage && !!setup?.map && !gen);
    motiv = eigen ? 'werkstatt' : frei && hole(LAND, 'frei-' + karte) ? 'frei-' + karte :
      hole(LAND, karte) ? karte : frei ? 'frei' : art ? 'gefecht' : 'firngau';
    titel = sitz || vorlage?.n || hole(LANDSCHAFT, gebiet)?.n || spiel || 'Mauerkrone';
    rubrik = reihe(eigen ? 'Kartenwerkstatt' : spiel !== titel && spiel, SEASONS[gen?.season]);
    ziel = (frei && hole(LANDGUT, id)) || vorlage?.d || hole(LANDSCHAFT, gebiet)?.d;
    if (gast.length > 1) schilde = gast.map(g => g.arms);
    if (!person && bewohner) person = { id: bewohner.sex === 'w' || bewohner.sex === 'f' ? 'spielerin' : 'spieler', n: bewohner.name, arms: bewohner.arms };
  }
  if (info) {
    const ort = standort(info);
    const name = text(info.name);
    rubrik = reihe('Spielstand', ort.ort && !name.includes(ort.ort) && ort.ort, ort.zeit);
    titel = name || titel || ort.titel;
    ziel = satz(text(stand?.auftrag)) || (!titel.includes(ort.titel) ? ort.titel : '');
  }
  if (bild && !setup && !info) {
    motiv = hole({ sturm: 'sturm-a-gerwig-a', wehr: 'sturm-v-gerwig-a', burg: 'firngau' }, bild) || 'firngau';
    rubrik = motiv.startsWith('sturm-') ? 'Belagerung' : 'Im Firngau';
  }
  return { motiv, titel: text(titel) || 'Mauerkrone', rubrik, ziel: text(ziel), person,
    schilde: (schilde || [person?.arms]).filter(Boolean) };
}
