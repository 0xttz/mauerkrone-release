// Alle kurzen Spieltexte an einem Ort: Meldungen, Gruende, Stimmung, Ereignisse, Ladetipps, Handbuch.
//   MSG[id]    Text oder Funktion(a, spieler) → Text          msgText(m, welt) loest beides auf, auch 'ev:…'
//   WHY[code]  Text, warum ein Betrieb steht                   WHYFIX[code] → was hilft
//   POPN[id]   { n, d, fix } Posten der Stimmung: Name, Erklaerung, Abhilfe (auch 'ev:…')
//   EVT[id]    { n, d, fix, good, txt } Ereignisse aus events.js   txt = 'Name. Beschreibung'
//   TIPS       [Text…] Ladetipps       GUIDE  [{ id, n, icon, txt: [Absatz…], see: [BLD-/Warenkennungen] }]
import { BLD, WALLS } from './buildings.js';
import { GOODS } from './goods.js';
import { UNITS } from './units.js';
import { LORDS } from './lords.js';
import { fehdebrief } from './lagewort.js';
import { LEITER } from './leiter.js';
import { school } from './drill.js';
import { HANDBUCH } from './drill-texte.js';
import { HANDBUCH as AUDIENZ } from './audienz.js';
import * as BAL from './balance.js';

export const nameOf = t => (BLD[t] || WALLS[t] || UNITS[t] || GOODS[t])?.n || String(t);
const wareOf = g => GOODS[g]?.n || nameOf(g); // Kraut und Krautgarten heißen im Rechenteil beide cabbage
export const und = L => (L.length < 2 ? L.join('') : L.slice(0, -1).join(', ') + ' und ' + L[L.length - 1]);
const zahl = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const rang = (r, p) => BAL.RANKS[Math.max(1, Math.min(BAL.RANKS.length, r)) - 1][p?.sex === 'f' ? 'f' : 'm'];

// Größter Drücker auf die Stimmung (rat.js, drueckt) als Wort und als Rat, der zur Lage passt
export const lastName = d => (d.id === 'waste' && d.ratten < 0 ? (d.unrat < -1 ? 'Unrat und Ratten' : 'Ratten') : POPN[d.id]?.n || d.id);
export function abhilfe(d) {
  if (d.id !== 'waste') return POPN[d.id]?.fix || ''; const soll = Math.max(1, Math.ceil(d.leute / BAL.KEHR_LEUTE));
  if (d.unrat < -1) { if (!d.haus) return 'Baue einen Grubenräumer.'; if (d.raeumer < d.haus && d.raeumer < soll) return 'Beim Grubenräumer arbeitet gerade niemand.'; if (d.raeumer < soll) return `Baue noch einen Grubenräumer, einer schafft etwa ${BAL.KEHR_LEUTE} Leute.`; }
  return d.ratten < 0 && !d.faenger ? 'Baue eine Rattenfängerin.' : 'Die Gassen werden schon geräumt, das dauert ein paar Wochen.';
}

// ---------- Meldungen ----------
export const MSG = {
  // Burg und Kampf
  attack: 'Feinde greifen an!',
  wave: 'Fremde Banner am Horizont. Zum Kirchweihtanz kommen die nicht.',
  ansage: a => { const [wer, n] = Array.isArray(a) ? a : [a, 1], P = LEITER[wer]; return P ? `Fehdebrief von ${P.n}: Das Heer ist unterwegs${P.brief}` : fehdebrief(wer, n); }, // jeder Burgherr schreibt anders: lagewort.js. Die Anführer der Parteien haben ihren eigenen Satz: leiter.js
  gabe: a => `Eine Fuhre ist zu dir unterwegs: ${zahl(a?.[1] || 0)} ${GOODS[a?.[0]]?.n || 'Vorräte'}${LORDS[a?.[2]] || LEITER[a?.[2]] ? ', geschickt von ' + (LORDS[a[2]] || LEITER[a[2]]).n : ''}.`,
  wallFell: 'Ein Stück Mauer ist eingestürzt. Die Lücke hat etwa Feindesbreite.',
  lostBuilding: a => `Verloren: ${nameOf(a)}.`,
  gateLost: 'Der Feind hält dein Torhaus und lässt offen!',
  gateWon: 'Das Torhaus ist unser. Die Flügel stehen offen.',
  torBruch: 'Das Tor ist aufgebrochen! Alles, was laufen kann, in die Durchfahrt!',
  torOffen: 'Das Tor ist offen! Hinein, bevor sie es verrammeln.',
  fire: a => `Es brennt! Betroffen: ${nameOf(a)}.`,
  lordHurt: where => where === 'field' ? 'Du wirst angegriffen! Zieh dich hinter deine Leute zurück.' : 'Du bist verwundet. Zurück hinter die Mauer!',
  vipHurt: a => `${a || 'Ein Gefährte'} ist verwundet! Zurück hinter die Leute.`,
  lordDead: 'Das Banner auf der Hauptburg ist gefallen.',
  // Veteranen und Fechtboden (js/sim/drill.js)
  veteran: a => `${a?.n || 'Jemand'} hat sich einen Namen gemacht: ${nameOf(a?.u)} und jetzt Veteran.`,
  master: a => `${[a?.n, a?.b].filter(Boolean).join(' ') || 'Jemand'} ist Meister. Die Jungen räumen den Platz am Feuer.`,
  herrRang: a => (a > 2 ? 'Du führst die Klinge jetzt wie ein Meister. Das spricht sich bis in die nächste Burg herum.' : 'Du hast dich im Kampf bewährt. Du triffst härter und steckst mehr ein.'),
  veteranLost: a => `${[a?.n, a?.b].filter(Boolean).join(' ') || 'Ein Veteran'} ist gefallen. Heute Abend bleibt ein Becher stehen.`,
  drilled: a => `${school(a?.u, a?.s)?.n || 'Die Schule'} sitzt: Die ersten ${UNITS[a?.u]?.pl || 'Leute'} sind fertig ausgebildet.`,
  // Belagerungsgeraet
  engineReady: a => `Fertig gezimmert: ${nameOf(a)}.`,
  noDock: 'Hier lässt sich nichts anlegen. Gesucht wird ein gerades Stück Mauer ohne Graben davor.',
  docked: 'Das Ebenhoch liegt an der Mauer an. Hinauf!',
  outOfRange: 'Zu weit weg. Das Geschütz muss näher heran.',
  tooClose: 'Zu nah. Das Geschütz wirft im hohen Bogen, nicht auf die eigenen Füße.',
  moatInWay: 'Der Graben hält das Gerät auf. Er muss erst zugeschüttet werden.',
  noAmmo: 'Die Steine sind verschossen. Wähle das Geschütz und lade Stein nach.',
  noPitch: 'Der Pechkessel ist leer, und Pech ist auch keines da.',
  claimed: 'Dieses Gerät hat schon eine Mannschaft.',
  noWay: 'Dorthin führt kein Weg.',
  tunnelWet: 'Wasser im Stollen. Unter einem Graben kommt niemand trocken hindurch.',
  // Volk und Vorraete
  popLow: d => `Die Stimmung ist gekippt. Die Ersten schnüren ihr Bündel.${d ? ` Am meisten drückt: ${lastName(d)}. ${abhilfe(d)}` : ''}`,
  popFalling: d => (d ? `Die Stimmung sinkt. Am meisten drückt: ${lastName(d)}. ${abhilfe(d)}` : 'Die Stimmung sinkt. Ein Blick auf die Gründe lohnt sich.'),
  speiseWeg: a => (a ? `Ausgegangen: ${und(a.weg.map(wareOf))}. Auf dem Tisch ${a.n === 1 ? 'steht noch eine Speise' : `stehen noch ${a.n} Speisen`}, und das merkt man der Stimmung an.` : 'Eine Speise ist ausgegangen.'),
  bierWeg: a => (a ? `${a.p ? `Das Bier reicht nur noch für ${a.p} % der Leute.` : 'Es gibt kein Bier mehr.'} ${{ leer: 'Die Fässer sind leer, es fehlt an Hopfen oder am Brauhaus.', wirt: 'Im Wirtshaus steht niemand am Fass.', weg: 'Im Lager liegt noch welches, aber der Wirt läuft zu lange danach. Ein Lagerplatz neben dem Wirtshaus hilft.', haus: 'Es fehlt ein Wirtshaus.', mehr: `Ein Wirtshaus versorgt ${BAL.INN_COVERS} Kehlen, baue noch eines.` }[a.grund]}` : 'Das Bier wird knapp.'),
  segenWeg: a => (a ? `${a.p ? `Nur noch ${a.p} % der Leute sind gesegnet.` : 'Niemand wird mehr gesegnet.'} ${a.da ? 'Der Priester schafft den Weg nicht mehr zu allen. Eine Kapelle näher an den Häusern hilft.' : 'Es fehlt ein Priester.'}` : 'Der Segen bleibt aus.'),
  ansprueche: n => `${n ? n + ' Leute' : 'Viele Leute'}: Aus dem Dorf wird ein Ort, und ein Ort hat Ansprüche. Bier, Segen und Abwechslung auf dem Teller halten die Stimmung oben.`,
  wunsch: (a, p) => { if (!a) return 'Das Volk wünscht sich ein größeres Gotteshaus.'; const K = a.t === 'church'; return `${a.da ? 'Es sind über' : 'Bald sind es'} ${a.n} Leute, da reicht ${K ? 'eine Kapelle' : 'eine Kirche'} nicht mehr. Das Volk wünscht sich ${K ? 'eine Kirche' : 'ein Münster'}.${a.rang ? ` Bauen darfst du ${K ? 'sie' : 'es'} als ${rang(a.rang, p)}.` : ''}`; },
  starving: 'Der Kornspeicher ist leer. Dein Volk hungert.',
  foodLow: 'Die Vorräte reichen keine drei Wochen mehr.',
  rats: 'Ratten in den Gassen. Sie leben vom Unrat und haben Verwandtschaft eingeladen.',
  sick: da => `Die Ersten liegen mit Fieber. ${da ? 'Die Heilerin ist schon unterwegs. Weniger Unrat hält die Nächsten gesund.' : 'Eine Heilerin wäre jetzt gern gesehen.'}`,
  fieber: 'Das Fieber hat jemanden mitgenommen. Die Nachbarn halten Wache.',
  crimeFirst: da => `Ein Langfinger schleicht durch die Gassen. ${da ? 'Die Wache hält schon Ausschau.' : 'Wachstube und Gericht schaffen Abhilfe.'}`,
  theft: 'In der Kasse fehlt etwas. Der Beutel auch.',
  shunned: a => `${nameOf(a)}: Hier fliegen Pfeile. Bis es wieder ruhig ist, bleibt die Arbeit liegen.`,
  schonBald: 'Die Schonzeit endet bald. Wer noch keine Mauer hat, hat jetzt wenigstens eine Idee.',
  schonEnde: 'Die Schonzeit ist vorbei. Ab heute ist ein Heer vor dem Tor kein Besuch mehr.',
  // Handel, Weiler, Raeuber
  siteWon: a => `${a || 'Der Weiler'} stellt sich unter deinen Schutz und liefert jede Woche.`,
  siteLost: a => `${a || 'Der Weiler'} beliefert jetzt jemand anderen.`,
  cartStuck: 'Eine Fuhre findet keinen Weg zum Lager. Kuno ist ratlos.',
  cartLost: 'Eine Fuhre wurde überfallen. Kuno ist zu Fuß zurück.',
  banditRaid: 'Räuber sind auf Beutezug zu deinen Höfen!',
  campDone: a => `Das Räuberlager ist ausgeräumt. In der Truhe lagen ${zahl(a || 250)} Gold und auffallend viele Löffel.`,
  questDone: q => `Bestellung geliefert: ${zahl(q?.n || 0)} ${wareOf(q?.g)}. Das bringt ${zahl(q?.gold || 0)} Gold und ${zahl(q?.honour || 0)} Ehre.`,
  questLate: 'Eine Bestellung ist verfallen. Der Herzog ist enttäuscht, und zwar schriftlich.',
  // Hof
  feast: 'Das Festmahl ist eröffnet. Bitte nicht alle auf einmal reden.',
  joust: 'Das Turnier beginnt. Die Heilerin hat sich einen guten Platz gesichert.',
  dance: 'In der Kemenate wird getanzt. Sogar der Burgwart wippt.',
  rank: (a, p) => `Von heute an heißt es: ${rang(a || 1, p)}. Verbeugen darf man sich trotzdem noch selbst.`,
  guild: a => `Die Zunft der ${a} hat ihren Meisterbrief erhalten.`,
  unlock: a => `Neu im Bauhof: ${und((Array.isArray(a) ? a : [a]).map(nameOf))}.`,
};

// ---------- Warum ein Betrieb steht ----------
const GRUND = {
  notree: { n: 'Kein fällbarer Baum in Reichweite.', fix: 'Eine Försterei pflanzt nach. Oder der Holzfäller zieht um.' },
  forestfull: { n: 'Ringsum steht der Wald dicht genug.', fix: 'Das ist kein Mangel. Ein Holzfäller in der Nähe schafft Platz.' },
  pilefull: { n: 'Der Abraum liegt bis zum Rand.', fix: 'Ein Ochsengespann neben dem Bruch räumt ihn weg.' },
  nopile: { n: 'Es gibt nichts abzuholen.', fix: 'Der Ochse wartet auf Stein oder Eisen. Er wartet gern.' },
  noway: { n: 'Der Weg ist versperrt.', fix: 'Ein Tor öffnen oder eine Lücke in die Mauer lassen.' },
  nogame: { n: 'Kein Wild in der Nähe.', fix: 'Das Rudel braucht Zeit, um sich zu erholen. Eine Hütte je Rudel genügt.' },
  nowater: { n: 'Kein Wasser in der Nähe.', fix: 'Die Fischerhütte gehört ans Ufer.' },
  danger: { n: 'Hier wurde auf Leute geschossen. Vorerst geht niemand mehr hin.', fix: 'Feinde vertreiben, dann geht die Arbeit von selbst weiter. Wer es eilig hat, schaltet den Betrieb aus und wieder an.' },
  workers: { n: 'Es fehlen Arbeitskräfte.', fix: 'Mehr Wohnhäuser und gute Stimmung bringen neue Leute.' },
  off: { n: 'Der Betrieb ruht auf deinen Befehl.', fix: 'Ein Klick auf „Betrieb“, und alle tun wieder beschäftigt.' },
  building: { n: 'Noch im Bau.', fix: 'Gleich wird das Richtfest gefeiert.' },
  'full:stock': { n: 'Der Lagerplatz ist voll.', fix: 'Einen weiteren Lagerplatz bauen oder etwas verkaufen.' },
  'full:food': { n: 'Der Kornspeicher ist voll.', fix: 'Zweiten Speicher bauen, mehr Rationen austeilen oder verkaufen.' },
  'full:lux': { n: 'Die Hofküche ist bis unters Dach gefüllt.', fix: 'Das ist die Ausrede für ein Festmahl.' },
  'full:arms': { n: 'Die Rüstkammer ist voll.', fix: 'Truppen ausheben, verkaufen oder eine zweite Rüstkammer bauen.' },
  'full:horse': { n: 'Alle Boxen sind belegt.', fix: 'Ritter ausheben. Die Pferde warten schon.' },
  'nostore:stock': { n: 'Es gibt keinen Lagerplatz.', fix: 'Vier Holz und ein ebener Fleck genügen.' },
  'nostore:food': { n: 'Es gibt keinen Kornspeicher.', fix: 'Erst der Speicher, dann die Ernte.' },
  'nostore:lux': { n: 'Es gibt keine Hofküche.', fix: 'Feines wie Honig und Wein lagert nur dort.' },
  'nostore:arms': { n: 'Es gibt keine Rüstkammer.', fix: 'Waffen lagern in der Rüstkammer, nicht hinter der Tür.' },
  ...Object.fromEntries(Object.entries({
    wood: 'Ein Holzfäller oder der Markt hilft.', stone: 'Steinbruch und Ochsengespann bringen Nachschub.', iron: 'Eine Eisengrube oder der Markt hilft.', pitch: 'Pech kommt aus dem Moor.', wheat: 'Weizenfelder brauchen fruchtbaren Boden.', flour: 'Eine Windmühle macht es aus Weizen.',
    hops: 'Der Hopfengarten braucht fruchtbaren Boden.', ale: 'Ein Brauhaus macht es aus Hopfen.', hide: 'Häute kommen von Schwaighof, Schweinehof und Jägerhütte.', wool: 'Eine Schäferei liefert sie.', robe: 'Die Weberei macht sie aus Wolle.', wax: 'Es kommt aus der Zeidlerei.', candle: 'Der Kerzenzieher macht sie aus Wachs.', grape: 'Sie wachsen im Weinberg.',
    apple: 'Ein Apfelgarten liefert sie.', cabbage: 'Ein Krautgarten liefert es.', cheese: 'Ein Schwaighof liefert ihn.', meat: 'Jägerhütte oder Schweinehof liefern es.', fish: 'Eine Fischerhütte liefert ihn.', bread: 'Es kommt aus dem Backhaus.', honey: 'Er kommt aus der Zeidlerei.', venison: 'Der Jäger bringt es ab und zu mit.', wine: 'Die Kelter macht ihn aus Trauben.',
    bow: 'Der Bogner baut sie.', xbow: 'Der Bogner baut sie, wenn man ihn darum bittet.', spear: 'Der Schäfter fertigt sie.', pike: 'Der Schäfter fertigt sie auf Wunsch.', mace: 'Der Waffenschmied fertigt sie auf Wunsch.', sword: 'Der Waffenschmied macht sie aus Eisen.', leather: 'Die Gerberei macht sie aus Häuten.', mail: 'Der Harnischmacher fertigt sie aus Eisen.', horse: 'Pferde züchtet der Stall.',
  }).map(([g, fix]) => ['need:' + g, { n: `Wartet auf ${GOODS[g].n}.`, fix }])),
};
export const WHY = Object.fromEntries(Object.entries(GRUND).map(([k, v]) => [k, v.n]));
export const WHYFIX = Object.fromEntries(Object.entries(GRUND).map(([k, v]) => [k, v.fix]));

// ---------- Stimmung ----------
export const POPN = {
  food: { n: 'Rationen', d: 'Wie voll die Teller sind. Halbe Rationen verärgern, reichliche erfreuen, leere Teller vertreiben die Leute.', fix: 'Mehr Speisen erzeugen oder kaufen, dann die Rationen anheben.' },
  variety: { n: 'Abwechslung', d: 'Jede Speiseart im Speicher zählt. Dreimal am Tag Kraut macht satt, aber nicht froh.', fix: 'Äpfel, Käse, Brot, Fleisch, Fisch und Kraut nebeneinander anbieten.' },
  tax: { n: 'Abgaben', d: 'Was du nimmst, merkt sich das Volk. Was du schenkst, ebenfalls, nur kürzer.', fix: 'Senke sie, oder gleiche den Ärger mit Bier, Kirche und gutem Essen aus.' },
  ale: { n: 'Bier', d: 'Anteil der Leute, für die im Wirtshaus etwas im Krug ist.', fix: `Hopfen, Brauhaus und je ${BAL.INN_COVERS} Köpfe ein Wirtshaus.` },
  faith: { n: 'Glaube', d: 'Anteil der Leute, die in letzter Zeit gesegnet wurden.', fix: 'Eine Kapelle in die Mitte der Häuser, später Kirche und Münster.' },
  want: { n: 'Wunsch des Volkes', d: 'Eine große Gemeinde möchte nicht mehr in der kleinen Kapelle stehen.', fix: 'Eine Kirche bauen, später ein Münster.' },
  claims: { n: 'Ansprüche', d: `Wer in einer Stadt wohnt, will auch Stadt haben. Ab ${BAL.CLAIMS.from} Einwohnern kosten je ${BAL.CLAIMS.per} weitere einen Punkt.`, fix: 'Mit dem Ort mitwachsen: Bier, Glaube, Abwechslung auf dem Teller und etwas Hübsches am Wegesrand.' },
  hope: { n: 'Hoffnung', d: 'Schlimmer wird es nicht mehr, sagt man sich, und rückt zusammen. Je tiefer die Stimmung liegt, desto kräftiger hebt sie das wieder an.', fix: 'Hilft nur aus dem Loch heraus. Oben ankommen musst du selbst.' },
  crowd: { n: 'Enge', d: 'Mehr Menschen als Betten. Man schläft in Schichten.', fix: 'Wohnhäuser bauen oder zu Bürgerhäusern ausbauen.' },
  regime: { n: 'Regiment', d: 'Milde macht beliebt und gemütlich, Strenge macht fleißig und mürrisch.', fix: 'Das Regiment milder stellen, wenn die Stimmung wichtiger ist als die Eile.' },
  waste: { n: 'Unrat', d: 'Haufen in den Gassen. Riecht man, bevor man sie sieht.', fix: `Ein Grubenräumer schafft etwa ${BAL.KEHR_LEUTE} Leute. Wächst der Ort, braucht es noch einen.` },
  rats: { n: 'Ratten', d: 'Sie leben vom Unrat, danach vom Speicher.', fix: 'Eine Rattenfängerin, und vorher weniger Unrat.' },
  crime: { n: 'Diebe', d: 'Jeder freie Langfinger drückt die Stimmung und die Kasse.', fix: 'Wachstube, Gericht und ein Pranger. Zufriedene stehlen seltener.' },
  sick: { n: 'Kranke', d: 'Kranke arbeiten nicht und machen den Übrigen Sorgen.', fix: 'Heilerin und Badehaus, dazu saubere Gassen.' },
  decor: { n: 'Zierrat', d: 'Rosen, Teiche und Maibäume. Unnütz und sehr wirksam.', fix: 'Größere Orte brauchen mehr davon.' },
  bath: { n: 'Badehaus', d: 'Saubere Leute, bessere Laune.', fix: 'Ein Badehaus reicht für 60 Menschen.' },
  bonus: { n: 'Besondere Bauten', d: 'Prächtige Gotteshäuser, Spielleute und das eigene Bauwerk einer Partei heben die Laune dauerhaft.', fix: 'Kirche, Münster und bis zu zwei Spielmannsbühnen.' },
  crown: { n: 'Mauerkrone', d: 'Die höchste Würde des Landes strahlt auf Hof und Stadt ab.', fix: 'Ab dem Fürstenrang dauerhaft verliehen.' },
  pay: { n: 'Ausstehender Heersold', d: 'Ein großes stehendes Heer über dem freien Burggefolge will bezahlt sein, sonst murrt der Tross in den Gassen.', fix: 'Abgaben oder Handel stärken – oder mit höherem Rang das freie Burggefolge vergrößern.' },
  feast: { n: 'Festmahl', d: 'Es wird gerade gefeiert.', fix: 'Nach fünf Wochen darf wieder geladen werden.' },
  'ev:mauerkrone': { n: 'Krönungsfeier', d: 'Die Kanzlei hat gesiegelt, und im Hof wird auf die Mauerkrone angestoßen.', fix: 'Einmaliger Glanz zum Fürstenrang.' },
  'ev:feast': { n: 'Nachklang des Festes', d: 'Alle reden noch vom Festmahl. Manche singen auch.', fix: 'Je mehr Feines auf dem Tisch stand, desto länger.' },
  'ev:dance': { n: 'Nachklang des Tanzes', d: 'In der Kemenate wurde getanzt. Die Schritte werden noch geübt.', fix: 'Drei Gewänder, und es geht von vorn los.' },
  'ev:joust': { n: 'Nachklang des Turniers', d: 'Man spricht über den Sturz des Jahres.', fix: 'Turniere brauchen einen Turnierplatz und 90 Gold.' },
  'ev:fair': { n: 'Jahrmarkt', d: 'Gaukler, Honigkuchen und ein sehr müder Bär aus Holz.', fix: 'Kommt von selbst, gern in größere Orte.' },
  'ev:wedding': { n: 'Hochzeit', d: 'Zwei haben sich getraut, die übrigen haben gegessen.', fix: 'Kommt von selbst.' },
  'ev:minstrels': { n: 'Fahrende Sänger', d: 'Sie singen, bis man sie bezahlt. Danach singen sie weiter.', fix: 'Kommt von selbst.' },
  'ev:geese': { n: 'Gänse', d: 'Der Marktplatz ist besetzt. Die Verhandlungen laufen.', fix: 'Vergeht von selbst. Gänse langweilen sich schnell.' },
  'ev:dead': { n: 'Trauer', d: 'Es gab Tote. Das vergisst niemand über Nacht.', fix: 'Es helfen Heilerin, Badehaus und Mauern, die halten.' },
};

// ---------- Ereignisse ----------
export const EVT = {
  fair: { good: 1, n: 'Jahrmarkt', d: 'Händler haben im Burghof ihre Buden aufgeschlagen. Es riecht nach Honigkuchen, und Standgeld gibt es auch.', fix: '' },
  wedding: { good: 1, n: 'Hochzeit', d: 'Im Dorf wird geheiratet. Die Brautmutter weint, der Brautvater rechnet.', fix: '' },
  harvest: { good: 1, n: 'Reiche Ernte', d: 'Es wächst, als würde es bezahlt. Fünf Wochen lang gedeihen Felder und Gärten schneller.', fix: 'Jetzt lohnt sich Platz im Speicher.' },
  minstrels: { good: 1, n: 'Fahrende Sänger', d: 'Spielleute sind da. Das neue Lied handelt von dir, das zweite zum Glück nicht.', fix: '' },
  veterans: { good: 1, n: 'Versprengte Knechte', d: 'Fünf Kriegsleute ohne Herrn suchen Dienst, Brot und ein trockenes Bett. In dieser Reihenfolge.', fix: 'Sie melden sich am Burgtor.' },
  order: { good: 1, n: 'Bestellung vom Herzog', d: 'Der Hof wünscht eine Lieferung und zahlt mit Gold und Ehre.', fix: 'Die Frist beträgt neun Wochen.' },
  lightning: { n: 'Blitzschlag', d: 'Es hat eingeschlagen, und es brennt.', fix: 'Brunnen in Reichweite retten Dächer.' },
  beetles: { n: 'Kornkäfer', d: 'Im Speicher krabbelt es. Ein guter Teil der Vorräte ist verdorben.', fix: 'Eine Rattenfängerin hält auch Käfer in Schach. Fragt nicht, wie.' },
  drought: { n: 'Dürre', d: 'Fünf Wochen Sonne. Felder und Gärten wachsen nur halb so schnell.', fix: 'Vieh, Fisch und Vorräte überbrücken die Zeit.' },
  sickness: { n: 'Das Fieber geht um', d: 'Mehrere Leute liegen im Bett und meinen es ernst.', fix: 'Heilerin bauen. Ein Badehaus halbiert den nächsten Ausbruch.' },
  rats: { n: 'Rattenplage', d: 'Acht auf einen Schlag, und sie sehen nicht aus, als wollten sie wieder gehen.', fix: 'Rattenfängerin und Grubenräumer.' },
  geese: { n: 'Ausgebrochene Gänse', d: 'Die Gänse halten den Marktplatz. Der Burgwart hat um Verstärkung gebeten.', fix: 'Geduld. Oder Brotkrumen.' },
  wolves: { n: 'Wölfe', d: 'Ein Rudel streicht um deine Höfe.', fix: 'Ein paar Bogenschützen auf Wache genügen.' },
  bandits: { n: 'Strauchdiebe', d: 'Eine Bande hat es auf einen deiner Betriebe abgesehen.', fix: 'Truppen hinschicken, bevor sie wieder verschwunden sind.' },
  thieves: { n: 'Diebesbande', d: 'Drei deiner Leute haben beschlossen, dass ehrliche Arbeit überschätzt wird.', fix: 'Wachstube und Gericht. Der Pranger hilft beim Nachdenken.' },
};
for (const id in EVT) MSG['ev:' + id] = EVT[id].txt = `${EVT[id].n}. ${EVT[id].d}`;

// Fertiger Text zu einer Meldung { id, a, pl } der Welt
export function msgText(m, w) { const t = MSG[m.id]; return typeof t === 'function' ? t(m.a, w?.pl?.[m.pl]) : t || ''; }

// ---------- Ladetipps ----------
export const TIPS = [
  'Kurze Wege sind die halbe Ernte. Werkstätten gehören neben den Lagerplatz, Gärten neben den Kornspeicher.',
  'Ein Ochsengespann neben dem Steinbruch trägt viermal so viel wie ein Steinbrecher und beschwert sich halb so oft.',
  'Alle Ochsen heißen Kuno. Das spart Zeit beim Rufen.',
  'Die Stimmung kippt bei 50. Darüber kommen Leute, darunter gehen sie, und zwar mit den Löffeln.',
  'Jede Speiseart im Speicher hebt die Laune. Schon zwei Äpfel und ein Käse gelten als Speiseplan.',
  'Wer die Abgaben erhöht, sollte vorher das Wirtshaus füllen.',
  'Im Winter wächst alles nur gut halb so schnell. Der Oktober ist ein guter Monat, um das zu bemerken.',
  'Fischer und Schwaighof arbeiten auch bei Schnee. Der Fisch weiß nicht, welcher Monat ist.',
  'Eine Mauer ohne Leute darauf ist nur ein langer, schmaler Umweg.',
  'Bogenschützen auf der Mauer schießen weiter und werden seltener getroffen. Das Verhältnis ist einseitig, und das ist der Sinn.',
  'Ohne Treppe kommt niemand auf die Mauer. Diese Erkenntnis kommt oft zeitgleich mit dem Feind.',
  'Zwei Tore sind bequem. Eines ist sicherer. Keines ist ein Problem.',
  'Das Torhaus öffnet für Freunde und schließt bei Feinden von selbst. Zusehen darf man trotzdem.',
  'Leitern scheitern am Graben. Rammböcke auch. Stollen erst recht.',
  'Einen Graben heben Truppen aus, keine Bauern. Spießknechte nennen das „Ausgleichssport“ mit anderen Worten.',
  'Zwei Reihen Mauer halten doppelt so lange und sehen dreimal so ernst gemeint aus.',
  'Spießknechte halten Reiter auf. Man muss sie nur überreden, stehen zu bleiben.',
  'Armbrüste gehen durch Rüstungen wie der Winter durch die Wollsocke.',
  'Schwertknechte sind langsam. Dafür müssen sie selten zweimal kommen.',
  'Bliden werfen über alles hinweg. Aufgebaut werden sie dort, wo sie stehen bleiben sollen.',
  'Eine Mange hat 24 Schuss. Danach möchte sie Stein, und zwar höflich.',
  'Ein Pechgraben brennt erst, wenn ihn ein Brandpfeil trifft. Bis dahin ist er ein Geheimnis.',
  'Am Feuerkorb werden aus Pfeilen Brandpfeile. Im Winter stehen die Schützen freiwillig dort.',
  'Mauersteiger öffnen Tore von innen. Wer nachts keine Wache stellt, erfährt es beim Frühstück.',
  'Der Feldscher heilt im Feld. Er fragt nicht, ob es weh tut. Er sieht es.',
  'Belagerer müssen auch essen. Volle Speicher sind eine Waffe, die nicht rostet.',
  'Hat der Feind sich an deiner Mauer verausgabt, steht seine eigene Burg meist recht leer da.',
  'Türme sind innen hohl und haben eine Treppe. Sie öffnet nur für die eigenen Leute.',
  'Holzpalisaden brennen. Man sieht es ihnen vorher nicht an.',
  'Ein Brunnen löscht, was in seiner Reichweite brennt. Zwei Brunnen löschen auch den Rest.',
  'Weiler liefern jede Woche. Ein paar Leute auf dem Dorfplatz, und man ist Schutzherr.',
  'Eine Zehntscheune macht aus jeder Weilerfuhre anderthalb.',
  'Räuberlager werden mit der Zeit größer. Früher Besuch spart späteren Ärger.',
  'Ehre wächst aus fünf Tugenden. Am schnellsten aus der, um die man sich bisher nicht gekümmert hat.',
  'Honig, Wildbret und Wein zusammen auf einer Tafel bringen etwa doppelt so viel Ehre wie eines davon allein.',
  'Höhere Abgaben stören weniger, wenn der Priester schon da war.',
  'Kerzen sind für die Messe. Wer sie abends zum Lesen nimmt, bekommt Post von Mechthild Kerbholz.',
  'Bessere Häuser zahlen mehr Abgaben. Bessere Menschen leider nicht zwangsläufig.',
  'Der Markt kauft und verkauft auch allein, wenn man ihm Grenzen setzt. So etwas gelingt sonst selten.',
  'Zu viel Vorrat? Verkaufen. Zu wenig? Kaufen. Beides zugleich nennt man Marktbrugg.',
  'Burgen waren selten grau. Viele waren weiß verputzt und leuchteten weit ins Land. Nachbarn nannten das Angeberei.',
  'Kochendes Pech goss man vermutlich seltener, als die Lieder behaupten. Pech war teuer, Steine lagen herum.',
  'Eine Fehde musste drei Tage vorher angesagt werden. So viel Anstand musste sein.',
  'Eine Kemenate ist schlicht ein Zimmer mit Ofen. Darum wollten auch alle hinein.',
  'Zeidler schuldeten ihrem Herrn oft Dienst mit der Armbrust. Wer mit Bienen arbeitet, erschrickt nicht leicht.',
  'Ein großer Schwaighof zinste dreihundert Käse im Jahr. Das ist fast einer pro Tag, Feiertage abgezogen.',
  'Bis zu hundertfünfzig Fastentage hatte das Jahr. Der Fischer war ein angesehener Mann.',
  'Zwölf Pfennige sind ein Schilling, zwanzig Schillinge ein Pfund. Vogt Ortlieb rechnet das im Schlaf, und zwar jede Nacht.',
  'Ein „Bergfried“ war früher ein rollender Belagerungsturm. Dann ist er stehen geblieben.',
  'Mit angehaltener Zeit lässt sich in Ruhe bauen. Der Feind hält sich daran, was ihn sehr ehrt.',
];

// ---------- Handbuch ----------
export const GUIDE = [
  { id: 'anfang', n: 'Der Anfang', icon: 'keep', see: ['keep', 'stock', 'k:truppen', 'k:zeit', 'k:ehre'], txt: [
    'Wähle „Freies Bauen“ und die Sonnenleite. „Burg übernehmen“ bietet vor dem „Spatenstich“ fertige Mauerringe an. Bei mehreren Bauplätzen klicke auf eine Fahne.',
    'Mit W, A, S und D schiebst du die Karte, mit Q und E drehst du sie. Leuchten am Baupult goldene Kürzel, schalte sie dafür mit B aus. Das Mausrad holt den Wald näher heran.',
    'Stelle einen Holzfäller an den Waldrand. Drücke nacheinander B→2→W. Ist „Rohstoffe“ schon offen, genügt B→W. Linksklick setzt die Hütte, Rechtsklick legt das Werkzeug weg.',
    'Danach ein Apfelgarten beim Kornspeicher und Wohnhäuser für den Zuzug. Die Betriebe holen sich ihre Leute selbst vom Burgfeuer.',
    'Drücke Esc bis zur Rast. Suche unter „Einstellungen“ → „Tasten“ nach „Holzfäller“.',
    'In der „Werkstatt“ setzt du mit dem Landschaftspinsel (8) Schilf ans Ufer. Im „Probespiel“ baust du ohne Spielstand. Esc und „Zur Werkstatt“ verwerfen die Probebauten.',
    'Mit „Ablegen“ kommt die Karte in die Mappe. Unter „Eigene“ findest du sie im Freien Bauen wieder, ab zwei Burgplätzen auch im Gefecht.' ] },
  { id: 'volk', n: 'Volk und Stimmung', icon: 'pop', see: ['house', 'inn', 'chapel', 'garden'], txt: [
    'Die Stimmung läuft von 0 bis 100. Jede Woche werden alle Gründe zusammengezählt: gutes Essen, Bier und Segen heben sie, Abgaben, Enge und Unrat drücken sie.',
    'Über 50 ziehen Leute zu, je höher, desto schneller. Unter 50 packen sie, zuerst die Unbeschäftigten.',
    'Abgaben sind kein Fehler. Wer für Bier, Abwechslung und eine Kapelle sorgt, darf auch die Hand aufhalten. Die Übersicht zeigt jeden Posten mit seinem Gewicht und sagt, was hilft.' ] },
  { id: 'essen', n: 'Vom Feld auf den Tisch', icon: 'bread', see: ['orchard', 'cabbage', 'dairy', 'wheat', 'mill', 'bakery', 'fisher'], txt: [
    'Sechs Speisen gibt es: Äpfel, Kraut, Käse, Fleisch, Fisch und Brot. Schon die Vielfalt hebt die Stimmung.',
    'Gärten sind schnell und billig, ernähren aber nur wenige. Die Brotkette aus Weizenfeld, Windmühle und Backhaus braucht fruchtbaren Boden und Geduld, macht dafür ein ganzes Dorf satt. Ein Backhaus reicht bei kurzen Wegen für rund vierzig Leute, eine Mühle für ein bis zwei Felder.',
    'Im Winter wächst alles nur gut halb so schnell. Wer im Herbst drei Monate Vorrat hat, feiert im Winter. Wer ihn nicht hat, zählt Kraut.' ] },
  { id: 'rohstoffe', n: 'Stein, Eisen, Pech und Handel', icon: 'stone', see: ['quarry', 'oxpost', 'ironmine', 'pitchery', 'market'], txt: [
    'Steinbruch und Eisengrube stehen auf Vorkommen im Fels, die Pechsiederei im Moor. Neben jeden Bruch gehört ein Ochsengespann, sonst tragen die Steinbrecher jeden Brocken selbst.',
    'Auf dem Markt lässt sich fast alles kaufen und verkaufen. Überschuss wird zu Gold, Gold wird zu dem, was gerade fehlt.',
    'Für jede Ware kannst du eine untere und eine obere Grenze festlegen. Dann handelt der Markt von selbst.' ] },
  { id: 'mauern', n: 'Mauern, Tore und Türme', icon: 'wall', see: ['wall', 'wallLow', 'palisade', 'stairs', 'gate1', 'turret', 'towerSq'], txt: [
    'Eine Mauer wird als Linie gezogen. Geschlossen ist sie erst, wenn sie an beiden Enden auf Tor, Turm, Fels oder Wasser trifft. Klaffende Lücken findet der Feind schneller als du.',
    'Ins Torhaus passt genau ein Weg. Es öffnet für Freunde und schließt, sobald Feinde nahen. Auf der Wehrplatte ist Platz für Schützen.',
    'Truppen brauchen eine Treppe, um hinaufzukommen. Türme haben ihre eigene. Eine niedrige Mauer schließt an die Ringmauer an und dient ebenfalls als Aufgang.',
    'Palisaden kosten nur Holz und halten Strauchdiebe auf. Gegen ein Heer hilft Stein, am besten in zwei Reihen.' ] },
  { id: 'abwehr', n: 'Eine Belagerung aussitzen', icon: 'defend', see: ['oil', 'brazier', 'moat', 'pitchline', 'ballista', 'pit', 'logs'], txt: [
    'Schützen gehören auf Mauer, Tor und Türme. Dahinter stehen Spießknechte, die Leitern umstoßen und empfangen, wer trotzdem heraufkommt.',
    'Ein Wassergraben hält Leitern, Widder, Ebenhochs und Stollen auf. Ausheben müssen ihn Truppen, also rechtzeitig anfangen.',
    'Der Turmspringolf zerlegt Belagerungsgerät aus der Ferne. Der Pechkessel über dem Tor wirkt auf kurze Entfernung überzeugend. Rollstämme und Fallgruben erledigen den Rest.',
    'Wird es ernst, zeigt links eine Tafel, wo es brennt. Ein Klick springt hin, und direkt am Ort stehen die Notbefehle: Leute rufen, eine Bresche mit Schutt und Holz flicken, das Tor verrammeln, mit einem schnellen Trupp gegen das Gerät ausfallen. Mauern aus Stein wachsen nicht, solange der Feind danebensteht.',
    'Volle Speicher entscheiden lange Belagerungen. Höfe vor der Mauer gehen meist verloren, also baue genug hinter der Mauer oder kaufe rechtzeitig ein.' ] },
  { id: 'truppen', n: 'Truppen und Feldbuch', icon: 'swordsman', keywords: 'Rechtsklick Fähnlein Räuberlager Banditenlager', see: ['k:formation', 'barracks', 'armoury', 'merc', 'archer', 'spearman', 'pikeman', 'maceman', 'swordsman', 'xbowman', 'knight'], txt: [
    'Ziehe mit der linken Maustaste einen Rahmen um deine Leute. Rechtsklick schickt sie zum Ziel. Für ein Fähnlein ziehst du mit der rechten Taste eine Front.',
    'In der Feldschlacht öffnet V das Feldbuch. Darin zeigt 5 dein Heer, 6 die Aufträge und 7 den Verlauf. Schließe das Buch mit V, bevor du mit den Ziffern Truppen rufst.',
    'Die Kaserne macht aus Unbeschäftigten Truppen. Dafür braucht es Gold und die passenden Waffen in der Rüstkammer.',
    'Bogenschützen sind schnell und stark gegen Ungepanzerte. Armbrüste durchschlagen Rüstungen. Spießknechte und Langspießer halten Tore und Reiter auf, Kolbenträger schlagen Lücken, Schwertknechte gehen hindurch.',
    'Gib Bogenschützen mit Rechtsklick auf ein Räuberlager den Befehl zum Angriff. Am Lager ziehen sie ihre Messer.',
    'Söldner kosten nur Gold, davon aber reichlich. Mauersteiger, Axtkämpfer und Brandwerfer öffnen Burgen, die geschlossen bleiben wollten.',
    'Bannerträger und du selbst stärken alle, die in der Nähe kämpfen. Fällst du, ist die Partie verloren. Führe also von vorn, aber nicht von ganz vorn.' ] },
  { id: 'formation', n: 'Feldschlacht und Aufstellung', icon: 'knight', keywords: 'Front ziehen Flügel Reserve Angriffsmarsch Vorrücken Folgeauftrag Rücktaste Leibwache', see: ['k:truppen', 'pikeman', 'knight', 'archer'], txt: [
    'Wähle im Hauptmenü „Feldschlacht“. Bestimme die Größe der Heere, das Schlachtfeld und den Gegner.',
    'Halte mit P die Zeit an. Wähle Fußvolk und Reiter zusammen aus. Ziehe mit der rechten Maustaste eine Linie quer über den Weg, auf dem du den Feind erwartest.',
    'Halte die Maustaste gedrückt. R kehrt die Front um. Drücke F einmal für Reiter auf den Flügeln, zweimal für die Reserve hinter den Schützen und dreimal für die freie Linie.',
    'Prüfe auch die hinteren Reihen. Stehen sie im Fluss, ziehe die Linie weiter vom Ufer weg. Lass die Taste los, wenn alle Platz haben.',
    'Die Leute halten die Linie. Für einen anschließenden Angriffsmarsch drücke X und klicke mit gedrückter Umschalttaste hinter den Feind. Im Pult steht nun „Danach Vorrücken“. P setzt die Schlacht fort.',
    'Du willst doch warten? Wähle die ganzen Fähnlein und streiche mit der Rücktaste den letzten Folgeauftrag. H hält die Leute an und hebt auch den laufenden Befehl auf.',
    'Für eine Leibwache wähle in der freien Feldschlacht einige Nahkämpfer und klicke mit rechts auf deinen Burgherrn.' ] },
  ...HANDBUCH, // Fechtboden, Ränge, Kampfschulen
  { id: 'sturm', n: 'Eine Burg stürmen', icon: 'ram', see: ['siegeyard', 'ladder', 'ram', 'belfry', 'catapult', 'trebuchet', 'mantlet', 'sapper'], txt: [
    'Drei Wege führen in eine Burg: oben drüber, mitten hindurch und unten durch.',
    'Oben drüber: Leiterträger oder ein Ebenhoch an die Mauer, dann alle hinauf. Mauersteiger schaffen es mit dem Wurfhaken.',
    'Mitten hindurch: Der Widder nimmt das Tor, Mangen und Bliden nehmen die Mauer daneben. Rüstmeister bauen das Gerät im Feld, außer Reichweite der Schützen.',
    'Steine reden zuerst, Leitern danach: Wer eine Stelle beschießt, bis sie nachgibt, und dann an mehreren Orten zugleich stürmt, verliert deutlich weniger Leute. Schilde helfen beim Anlaufen gegen Pfeile von oben, auf der Leiter hilft nur Tempo.',
    'Unten durch: Stollengräber untergraben Mauern und Türme, solange kein Wassergraben im Weg ist.',
    'Schirmwände fangen Pfeile ab. Schütze zuerst dein Gerät, dann bringe die Schützen auf den Türmen in Verlegenheit, dann stürme.' ] },
  { id: 'weiler', n: 'Weiler und Räuberlager', icon: 'hamlet', see: ['hamlet', 'camp', 'tithe'], txt: [
    'Weiler sind freie Dörfer. Stelle Truppen auf den Dorfplatz, bis das Banner wechselt. Danach schickt der Weiler jede Woche eine Fuhre zu deinem Lager.',
    'Je mehr Leute dort stehen, desto schneller geht es. Kommt ein anderer mit Truppen, geht es ihm genauso.',
    'Fuhren können überfallen werden. Räuberlager an der Straße sollte man deshalb früh besuchen. Wer sie zerstört, findet eine Truhe.' ] },
  { id: 'ehre', n: 'Ehre, Rang, Feste und Siegel', icon: 'honour', see: ['kitchen', 'bower', 'tourney', 'church', 'court', 'stage'], txt: [
    'Fünf Tugenden bringen jede Woche Ehre. Milte: gib großzügig. Mâze: halte Maß. Triuwe: ehre Kirche und Wort. Staete: baue, was bleibt. Zuht: halte Ordnung.',
    'Mit Ehre steigst du im Rang auf. Jeder Rang gibt neue Gebäude frei, vom Burgvogt bis zum Fürsten.',
    'Festmähler in der Hofküche, Tänze in der Kemenate und Turniere bringen auf einen Schlag viel Ehre. Honig, Wildbret und Wein machen den Unterschied.',
    'Unter „Wappen“ im Hauptmenü gestaltest du deinen Schild und bestimmst die Farbe deines Heeres. Bestandene Aufträge tragen in der Auswahl ein Siegel. Halte den Zeiger darüber, um deine höchste Stufe und die beste Spielzeit zu sehen. Um deinen Schild im Freien Bauen zu führen, wähle „Eigenes Banner“.' ] },
  AUDIENZ, // Bittsteller, Antworten, Hofbuch
  { id: 'ordnung', n: 'Unrat, Diebe, Fieber, Feuer', icon: 'waste', see: ['nightman', 'ratter', 'guardhouse', 'court', 'stocks', 'healer', 'bath', 'well'], txt: [
    'Viele Menschen machen viel Unrat, Unrat zieht Ratten an, Ratten bringen Fieber. Ein Grubenräumer am Anfang der Kette erspart die Heilerin am Ende. Wer fiebert, legt sich daheim ins Bett. Wer kein Bett hat, hustet die Nachbarn an.',
    'Unzufriedene werden eher zu Dieben. Die Wachstube fängt sie, das Gericht verurteilt sie, am Pranger bereuen sie. Alles zusammen stärkt die Zuht.',
    'Holz brennt. Brunnen und Feuerwache löschen, was in ihrer Reichweite liegt, und die Nachbarn greifen zum Eimer, solange kein Feind davorsteht. Dicht gebaute Viertel brennen auch dicht.' ] },
  { id: 'zeit', n: 'Jahreszeiten, Wetter und Spielstände', icon: 'season0', see: ['wheat', 'fisher', 'orchard'], txt: [
    'Ein Jahr hat vier Jahreszeiten. Im Sommer wächst alles etwas schneller, im Winter nur gut halb so schnell.',
    'Abends macht das Volk Feierabend, kehrt ein und geht schlafen. Wach bleiben der Nachtwächter und ab drei Uhr der Bäcker. Was nachts liegen bleibt, holen die Leute am Tag wieder auf.',
    'Regen dämpft Brände, Gewitter legen welche und treiben alle unter die Dächer. Schnee macht alles stiller, aber niemanden satter: Auf dem Acker ruht die Saat, gedroschen wird in der Scheune.',
    'Mit P hältst du die Zeit an und kannst in Ruhe bauen. In einer Zwischenszene hält P auch Bild und Stimme an. Mit einem zweiten Druck beendest du die Lesepause und kannst wieder antworten. Die Leertaste überspringt die Szene.',
    'Willst du morgen weiterbauen? Drücke Esc bis zur Rast und wähle „Speichern“. Auf „Neuer Spielstand“ drückst du Eingabe, tippst einen Namen und bestätigst mit Eingabe.',
    'Unter „Laden“ im Hauptmenü oder bei der Rast steht das jüngste Bild vorn. Wähle mit den Pfeiltasten ein Bild, prüfe rechts die Lage und drücke Eingabe zum Laden.' ] },
  { id: 'zuenfte', n: 'Zünfte', icon: 'guild', see: ['guild'], txt: [
    'Ab dem dritten Rang kannst du ein Zunfthaus errichten und Meisterbriefe verleihen. Jeder kostet Ehre und Gold und wirkt dauerhaft.',
    ...Object.values(BAL.GUILDS).map(g => `${g.n}: ${g.d}`) ] },
  { id: 'nachbarn', n: 'Die Burgherren des Firngaus', icon: 'lord', see: [], txt: [
    'Zehn Herrschaften teilen sich das Firngau, und jede hält sich für die elfte. Sie wirtschaften nach denselben Regeln wie du.',
    'Meinloh kommt immer durchs stärkste Tor, weil es besser aussieht. Die Zwieselburger kommen zu zweit und nie gleichzeitig. Ortlieb zieht ab, sobald der Krieg teurer wird als die Beute. Hiltrud kommt mit Feuer, Adelheid mit Suppe.',
    'Richenza verkauft an alle, auch an deine Feinde. Volkmar hält sich an den Buchstaben. Gerwig baut lieber, als er kämpft. Eberwin gräbt. Und Irmhild wartet auf den Winter.' ] },
];
