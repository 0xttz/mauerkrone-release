// Lehrzeit: drei kurze Lernmissionen. Holz und Brot, Volk und Stimmung, Mauer und Bogen.
// wo am Ziel sagt dem Wegweiser (js/ui/wegweiser.js), welche Stelle im Gelände gemeint ist: { nah: 'wald'|'fels'|'au'|'luecke' } · { bei: Gebäude } · { x, z } · { linie: [[x,z],[x,z]] }, n = Aufschrift
import { BLD, WALLS } from '../buildings.js';
import { R, Z, B, U, sag, welle, flagge, weg, rest, schritte, tor, ich, wo, alle, eins, gesetzt, nach, immer, unter, fehlt } from './kit.js';
import { WEILER, DREISEITIG } from './burgen.js';
import { HEERPROBE } from './heerprobe.js';

const nur = (...t) => [...Object.keys(BLD), ...Object.keys(WALLS)].filter(k => !t.includes(k) && !BLD[k]?.unbuildable); // alles andere bleibt im Bauhof gesperrt
const RUHE = { events: false, raids: false, crime: false, illness: false, rats: false, waste: false, fire: false };

const holz = schritte([
  { say: 'Zuerst Holz. Stellt den Holzfäller dicht an den Waldrand. Kurze Wege sparen Schuhe.', z: Z('build', 'Einen Holzfäller am Waldrand bauen', { b: 'woodcutter', n: 1, ui: 'build:woodcutter', kurz: 'Holzfäller wählen, dann dem Pfeil zum Waldrand folgen', wo: { nah: 'wald', n: 'Waldrand' }, hint: 'Der Holzfäller sucht sich selbst einen Baum. Je näher der Wald, desto mehr Holz je Woche.' }) },
  { say: 'Er geht, er hackt, er trägt. Das dauert. Stellt die Zeit schneller, wir müssen ihm nicht dabei zusehen.', braucht: ['woodcutter'], mahn: 'Der Holzfäller ist weg, und ohne ihn fällt hier höchstens das Wetter. Baut ihn wieder an den Waldrand.', z: Z('made', 'Acht Holz schlagen lassen', { g: 'wood', n: 8, ui: 'tempo:3', kurz: 'Doppeltes Tempo', hint: 'Die Leertaste springt zum letzten Ereignis, die Tempoknöpfe oben stellen die Zeit.' }) },
  { say: 'In der Hauptburg ist Platz für zehn. Baut ein Wohnhaus, dann kommen neue Leute von allein. Es ist wie mit Katzen: erst das Dach, dann der Besuch.', z: Z('build', 'Ein Wohnhaus bauen', { b: 'house', n: 1, ui: 'build:house', kurz: 'Ein Wohnhaus nahe der Hauptburg', wo: { bei: 'keep', n: 'Nahe der Hauptburg' }, hint: 'Ein Wohnhaus fasst acht Menschen. Wer keine Arbeit hat, wartet am Burgfeuer.' }) },
  { say: 'Der Apfelvorrat sieht nach viel aus. Für fünfzehn Leute reicht er keine zehn Wochen. Legt zwei Apfelgärten an, ehe jemand nachrechnet.', z: Z('build', 'Zwei Apfelgärten anlegen', { b: 'orchard', n: 2, ui: 'build:orchard', kurz: 'Zwei Gärten in die Nähe des Kornspeichers', wo: { bei: 'granary', n: 'Beim Kornspeicher' }, hint: 'Äpfel wandern in den Kornspeicher. Je kürzer der Weg, desto voller der Teller.' }) },
  { say: 'Jetzt Stein. Der Steinbruch gehört auf die hellen Felsen im Boden. Auf Wiese findet man nur Regenwürmer.', z: Z('build', 'Einen Steinbruch auf den Fels setzen', { b: 'quarry', n: 1, ui: 'build:quarry', kurz: 'Auf das helle Steinvorkommen setzen', wo: { nah: 'fels' }, hint: 'Beim Bauen färbt sich der Umriss grün, sobald genug Fels darunterliegt.' }) },
  { say: 'Der Stein liegt nun dort gut und hier schlecht. Ein Ochsengespann neben dem Bruch bringt ihn her.', z: Z('build', 'Ein Ochsengespann neben den Bruch stellen', { b: 'oxpost', n: 1, ui: 'build:oxpost', kurz: 'Ochsengespann neben den Steinbruch', wo: { bei: 'quarry', n: 'Beim Steinbruch' }, hint: 'Ein Ochse trägt so viel wie vier Steinbrecher und beschwert sich nie.' }) },
  { say: 'Das ist Kuno. Alle unsere Ochsen heißen Kuno, das spart Rufen. Wartet auf seine erste Fuhre. Er kennt den Weg, er denkt nur gern darüber nach.', braucht: ['quarry'], mahn: 'Kuno steht vor einem Loch ohne Steinbruch. Baut den Steinbruch wieder auf die hellen Felsen, sonst holt er Luft.', z: Z('goods', 'Sechs Stein ins Lager bringen', { g: 'stone', n: 6, ui: 'top:stone', kurz: 'Hier steht, was im Lager liegt' }), tun: [{ a: 'goods', of: { bread: 12 } }] },
  { say: 'Holz, Äpfel, Stein. Fehlen noch Leute. Haltet Betten frei, dann kommen sie.', braucht: ['house'], mahn: 'Ohne Wohnhaus schläft der Besuch auf der Wiese, und dann ist er bald kein Besuch mehr. Baut wieder eines.', z: Z('people', 'Sechzehn Menschen beherbergen', { n: 16, ui: 'top:people', kurz: 'Einwohner und freie Betten', hint: 'Hauptburg und Wohnhaus haben zusammen achtzehn Betten. Zufriedene Dörfer wachsen schneller.' }) },
], [sag(B, 'Sechzehn, mindestens. Ich habe zweimal gezählt, weil es so schön war.')]);
holz.trig[0].do.push({ a: 'regel', tax: 2 }); // Abgaben kommen erst im zweiten Lehrstueck dran, bis dahin sollen sie niemanden vertreiben
holz.trig.push(
  immer(unter('food', 19), 3, sag(B, 'Im Kornspeicher hallt es schon. Das Nachbardorf schickt dreißig Äpfel und einen vielsagenden Blick. Eigene Apfelgärten wären billiger als der Blick.'), { a: 'goods', of: { apple: 30 } }),
  immer(alle(eins(fehlt('woodcutter'), fehlt('quarry'), fehlt('oxpost'), fehlt('house')), unter('goods', 12, { g: 'wood' })), 3, sag('vater', 'Alles Holz schon verbaut, Kind? Auf meinem Wagen lagen noch vierundzwanzig Bretter. Erst den Holzfäller, dann den Rest.'), { a: 'goods', of: { wood: 24 } }),
);

const volk = schritte([
  { say: 'Das hier ist die Stimmung. Eine kleine Zahl mit großem Einfluss: Unter fünfzig packen die Leute. Streicht vorerst die Abgaben und teilt reichlicher aus.', z: Z('pop', 'Die Stimmung auf 76 heben', { n: 76, ui: ['tax:2', 'ration:3', 'top:pop'], kurz: 'Keine Abgaben, dazu reichliche Rationen', hint: 'Im Herrschaftsbuch steht jeder Grund einzeln, mit Vorzeichen. Abgaben und Rationen lassen sich dort sofort ändern, die Stimmung zieht einmal in der Woche nach.' }) },
  { say: 'Seht Ihr, das wirkt. Aber jeden Tag Apfel macht auch keine Freunde. Baut Weizen an, auf der satten grünen Au, anderswo wächst nur Enttäuschung.', z: Z('build', 'Ein Weizenfeld auf fruchtbarer Au anlegen', { b: 'wheat', n: 1, ui: 'build:wheat', kurz: 'Auf die satte grüne Au', wo: { nah: 'au' }, hint: 'Weizen und Hopfen brauchen fruchtbaren Boden unter mehr als der Hälfte der Fläche.' }) },
  { say: 'Weizen kann man nicht essen. Man kann es versuchen, aber nur einmal. Er braucht eine Mühle.', z: Z('build', 'Eine Windmühle bauen', { b: 'mill', n: 1, ui: 'build:mill', kurz: 'Mühle in die Nähe des Lagers', wo: { bei: 'stock', n: 'Beim Lagerplatz' } }) },
  { say: 'Und Mehl braucht einen Bäcker. Dann ist Schluss mit Brauchen, versprochen.', z: Z('build', 'Ein Backhaus bauen', { b: 'bakery', n: 1, ui: 'build:bakery', kurz: 'Backhaus zwischen Lager und Speicher', wo: { bei: 'granary', n: 'Beim Kornspeicher' }, hint: 'Eine Mühle versorgt mehrere Backhäuser. Kurze Wege zum Kornspeicher lohnen sich.' }), tun: [flagge('mehl'), { a: 'goods', of: { wheat: 8, flour: 6 } }] },
  { say: 'Der Müller aus Gerstwang hat uns sechs Sack Mehl und etwas Weizen geliehen. Damit geht es schneller.', braucht: ['bakery'], mahn: 'Mehl hätten wir. Es fehlt das Backhaus dazu. Roh hat es schon jemand probiert, der bittet um Eile.', z: Z('made', 'Die ersten acht Brote backen', { g: 'bread', n: 8, ui: 'top:food', kurz: 'Vorrat und Speisearten', hint: 'Zwei Speisearten heben die Stimmung, drei noch mehr.' }), tun: [{ a: 'goods', of: { ale: 12 } }, { a: 'gold', n: 60 }] },
  { who: 'moench', say: 'Bruder Wendelin aus Seligenwang. Ich bringe vierzehn Fässer Bier für die Messe. Es sind zwölf. Baut ein Wirtshaus, ehe ich mich an die übrigen erinnere.', z: Z('cov', 'Der Hälfte der Leute Bier ausschenken', { w: 'ale', n: 50, ui: 'build:inn', kurz: 'Ein Wirtshaus bauen', wo: { bei: 'house', n: 'Mitten im Dorf' }, hint: 'Der Wirt holt das Bier selbst vom Lagerplatz. Abgerechnet wird einmal in der Woche.' }), tun: [{ a: 'goods', of: { stone: 12 } }, { a: 'gold', n: 60 }] },
  { who: 'moench', say: 'Und eine Kapelle, bitte. Nicht wegen des Biers. Nicht nur wegen des Biers.', z: Z('cov', 'Vierzig von hundert Menschen segnen lassen', { w: 'faith', n: 40, ui: 'build:chapel', kurz: 'Eine Kapelle bauen', wo: { bei: 'house', n: 'Mitten im Dorf' }, hint: 'Der Priester geht von Haus zu Haus. Kapellen gehören mitten unter die Leute.' }) },
  { say: 'Brot, Bier und Segen. Mehr hat noch kein Herzog fertiggebracht. Haltet die Stimmung noch eine Woche über achtzig, dann glaube ich es auch.', z: Z('pop', 'Eine Woche lang über 80 Stimmung', { n: 80, hold: wo(1), ui: 'top:pop', kurz: 'Hier steht die Stimmung' }) },
], [sag(B, 'Heute hat mich jemand angelächelt. Ich habe nachgesehen, ob ein Löffel fehlt. Es fehlte keiner.')]);
// Netz fuer alle, die anders gebaut haben als gedacht: Nichts davon kommt, wenn man den Hinweisen folgt
volk.trig.push(
  immer(unter('food', 19), 3, sag(B, 'Der Kornspeicher ist fast leer. Das Nachbardorf leiht uns vierzig Äpfel. Baut noch einen Apfelgarten, sonst leihen wir uns bald auch die Leute.'), { a: 'goods', of: { apple: 40 } }),
  immer(unter('pop', 56), 5, sag(B, 'Die Leute schauen schon nach den Handkarren. Im Herrschaftsbuch: Abgaben auf „Keine“, Rationen auf „Reichliche“. Beides, und zwar bevor jemand packt.')),
  immer(alle(gesetzt('mehl'), unter('goods', 10, { g: 'wood' })), 4, sag(B, 'Kein Holz mehr. Ich habe hinter der Scheune zwanzig Stück gefunden. Fragt nicht nach der Scheune.'), { a: 'goods', of: { wood: 20 } }),
  immer(alle(gesetzt('mehl'), fehlt('inn', 'chapel'), eins(unter('gold', 60), unter('goods', 10, { g: 'stone' }))), 4, sag('moench', 'Die Kasse ist leer, höre ich. Das Kloster gibt sechzig Gold und zwölf Stein für Wirtshaus und Kapelle. Bitte in dieser Reihenfolge, ich bin auch nur ein Mensch.'), { a: 'goods', of: { stone: 12 } }, { a: 'gold', n: 60 }),
  immer(alle(gesetzt('mehl'), unter('goods', 1, { g: 'flour' }), unter('made', 8, { g: 'bread' })), 5, sag(B, 'Das Mehl ist verschwunden, und die Mäuse sehen satt aus. Gerstwang leiht uns noch einmal sechs Sack. Ab jetzt zählt jemand mit. Ich.'), { a: 'goods', of: { flour: 6 } }));

const TOR = [56, 65]; // Mitte der Suedmauer: Hauptburg 56,56
const mauer = schritte([
  { who: 'vater', say: 'Drei Seiten stehen, Kind. Die vierte ist Wiese, und durch Wiesen kommt man bekanntlich ganz gut. Zieh die Ringmauer nach Süden zu.', z: { ...eins({ k: 'walls', n: 88, w: 3 }, { k: 'closed' }), txt: 'Die Ringmauer nach Süden verlängern', ui: 'build:wall', kurz: 'Ringmauer: anfangen, ziehen, loslassen', wo: { linie: [[42, 65], [70, 65]], n: 'Hier fehlt die Mauer' }, hint: 'Die Mauer beginnt am besten genau am Ende der alten. Auch schräge Lücken schließen, sonst schlüpft jemand durch.' } },
  { who: 'vater', say: 'Gerade genug. Jetzt ein Torhaus mitten hinein, sonst sperren wir uns selbst aus. Ist mir einmal passiert. Einmal.', z: Z('build', 'Ein Torhaus in die Südmauer setzen', { b: ['gate1', 'gateWood'], n: 1, ui: 'build:gate1', kurz: 'Mitten auf die Mauer setzen', wo: { x: 56, z: 65, n: 'Tor' }, hint: 'Das Torhaus dreht sich von selbst zur Mauer. Es öffnet für Freunde und schließt vor Feinden.' }), tun: [flagge('ring')] },
  { who: U, say: 'Utz Riegel, Burgwart. Bevor ich „zu“ rufe, muss es auch zu sein. Ringsum, lückenlos. Ich gehe das mit der Hand am Stein ab.', z: Z('closed', 'Den Ring ganz schließen', { ui: 'build:wall', kurz: 'Letzte Lücken schließen', wo: { nah: 'luecke' }, hint: 'Geschlossen heißt: Von außen führt kein Weg mehr zur Tür der Hauptburg, außer durchs Tor.' }), tun: [flagge('zu'), { a: 'goods', of: { stone: 20 } }] },
  { who: U, say: 'Zu! Schöner Klang. Jetzt brauchen wir jemanden für oben. Sechs Bogenschützen aus der Kaserne, bitte. Die Bögen liegen in der Rüstkammer.', z: Z('units', 'Sechs Bogenschützen ausheben', { u: 'archer', n: 6, ui: 'recruit:archer', kurz: 'Kaserne anklicken, Bogenschützen ausheben', hint: 'Jeder Schütze kostet Gold, einen Bogen und einen freien Mann vom Burgfeuer.' }) },
  { who: U, say: 'Nun hinauf mit ihnen. Alle auswählen, dann auf den Wehrgang am Tor klicken. Von oben schießt man weiter und wird seltener gehauen.', z: Z('near', 'Sechs Schützen auf die Mauer am Tor stellen', { b: ['gate1', 'gateWood'], x: TOR[0], z: TOR[1], r: 13, n: 6, up: 1, u: 'archer', ui: 'cmd:move', kurz: 'Schützen wählen, dann Rechtsklick auf die Mauer', wo: { x: TOR[0], z: TOR[1], n: 'Wehrgang am Tor' }, hint: 'Rahmen aufziehen, um mehrere auszuwählen. Auf die Mauer führen Treppen und Türme.' }), tun: [{ a: 'goods', of: { spear: 5 } }] },
  { who: U, say: 'Und fünf Spießknechte hinters Tor. Falls einer der Gäste trotzdem hereinkommt, soll er nicht allein sein.', z: Z('units', 'Fünf Spießknechte ausheben', { u: 'spearman', n: 5, ui: 'recruit:spearman', kurz: 'Spießknechte ausheben' }), tun: [flagge('gaeste'), welle(-2, { bandit: 8, poacher: 2 }, { gate: 0 }), { a: 'wave', who: -2, units: { bandit: 3 }, x: 48, z: 112, quiet: 1 }] },
  { who: U, say: 'Wie bestellt: Strauchdiebe auf der Südstraße. Das Tor schließt von selbst. Lasst sie an die Mauer kommen und haltet die Leute oben.', z: { ...weg(-2, 'gaeste', 'probe'), txt: 'Den Überfall abwehren', ui: 'stance', kurz: 'Oben stehen lassen, Haltung: Stellung halten', hint: 'Schützen auf der Mauer schießen von allein. Wer verletzt ist, darf nach unten. Du selbst hast dir beim Mauern das Knie verdreht und bleibst besser drinnen.' } },
], [sag('vater', 'Sie hält. Ich habe nie daran gezweifelt. Ich habe nur sehr genau hingesehen.')]);
mauer.trig[0].do.push({ a: 'regel', tax: 3, lord: 0.35 }); // angeschlagen: Allein soll er den Überfall nicht schlagen, dafür sind Mauer und Schützen da
mauer.trig.push(
  immer(alle(unter('flag', 1, { f: 'zu' }), eins(unter('goods', 19, { g: 'stone' }), unter('goods', 6, { g: 'wood' }))), 2, sag('vater', 'Der Stein reicht nicht? Meiner hat auch nie gereicht. Ich schicke dir eine Fuhre vom alten Schafstall, dazu etwas Holz. Die Schafe wissen Bescheid.'), { a: 'goods', of: { stone: 25, wood: 10 } }),
  immer(unter('food', 19), 3, sag(U, 'Die Wache hat Hunger und wird davon nicht wachsamer. Ich habe vierzig Brote aufgetrieben. Baut etwas Essbares an, sonst treibe ich nächstes Mal Euch auf.'), { a: 'goods', of: { bread: 40 } }),
  { ...nach(gesetzt('ring'), 3, { ...sag(U, 'Ich war einmal ganz herum, und irgendwo kam ich durch. Meistens steht ein Garten oder ein Lagerplatz in der Mauerlinie. Darüber steigt jeder. Abreißen und zumauern.', ...TOR), ohne: gesetzt('zu') }), every: wo(5), times: 5 },
  ...rest(-2, 'gaeste', 'probe', 3.5, sag(U, 'Der Rest sitzt noch im Gebüsch und traut sich weder vor noch zurück. Das zähle ich als abgewehrt.')));

export const LEHRZEIT = [
  {
    id: 'lehre1', n: 'Holz, Brot und ein Dach', ort: 'kienreut', kind: 'tutorial', sub: 'Kienreut, Frühling: die ersten Handgriffe', lehrt: 'Bauen, Lager, Tempo',
    intro: [
      R('vater', 'Kind, ein Haus baut man von unten nach oben. Wer es andersherum versucht, heißt Herzog und schickt mir später die Rechnung zurück.', 'froh'),
      R(B, 'Das ist Kienreut: acht Leute, vierzig Äpfel, sehr viel Wald. Ich bin Mechthild Kerbholz und zähle mit. Bringt das Dorf über den Frühling, dann reden wir über Burgen.'),
    ],
    outro: [R(B, 'Ein Dorf, das morgens aufsteht und abends satt ist. Es gibt Grafen, die das für Zauberei halten.', 'froh'), R('vater', 'Ordentlich. Der Zaun ist schief, aber der war schon vorher schief.')],
    map: { gen: { name: 'Kienreut', size: 112, seed: 31, template: 'wald', players: 1, season: 0, sites: 0, camps: 0, wild: 0.3, rich: 0.6, woods: 0.7, ops: [{ op: 'start', i: 0, x: 56, z: 58 }, { op: 'clear', x: 81.5, z: 56.5, r: 2 }, ...tor(56, 106), ...tor(6, 58), { op: 'road', pts: [[56, 105], [55, 86], [56, 70]] }, { op: 'herd', x: 26, z: 84, n: 5 }, { op: 'prop', k: 'boulder', x: 52, z: 74, s: 1.1 }, { op: 'prop', k: 'log', x: 60, z: 73, r: 0.6 }] } }, // ein einzelner Baum und ein Findling standen genau an der Stelle, die der Wegweiser zeigt
    players: [ich({ preset: 'poor', gold: 220, goods: { wood: 40, stone: 0 }, food: { apple: 40 }, people: 8, maxRank: 1, locked: nur('woodcutter', 'house', 'orchard', 'quarry', 'oxpost', 'stock', 'granary', 'cabbage') })],
    prep: [{ pl: 0, steps: [['b', 'shrine', -6, 13, 0], ['wall', 'palisade', [[-14, 15], [-14, 12], [-10, 12]], { hp: 0.75 }]] }],
    opt: { ...RUHE, start: 0 }, ...holz, fail: [],
    tips: ['Kamera: am Rand schieben, mit zwei Fingern wischen oder WASD. Drehen mit Q und E.', 'Alles, was hier leuchtet, will angeklickt werden.'],
  },
  {
    id: 'lehre2', n: 'Was das Volk will', ort: 'haferschwand', kind: 'tutorial', sub: 'Haferschwand, Sommer: Stimmung, Brot und Bier', lehrt: 'Stimmung, Abgaben, Betriebsketten',
    intro: [
      R(B, 'Haferschwand. Hier gibt es Äpfel zum Frühstück, Äpfel zu Mittag und am Sonntag einen größeren Apfel. Die Leute sind höflich, aber sie schauen schon nach dem Wagen.'),
      R('vater', 'Mauern hält der Mörtel, Kind. Ein Dorf hält die Laune. Beides muss man rühren, sonst wird es hart.'),
    ],
    outro: [R('moench', 'Man singt bei Euch wieder. Nicht schön, aber mit Überzeugung. Ich nehme die leeren Fässer mit und frage nichts.', 'froh'), R(B, 'Merkt Euch die Reihenfolge: erst satt, dann froh, dann viele. Wer hinten anfängt, fängt zweimal an.')],
    map: { gen: { name: 'Haferschwand', size: 128, seed: 12, template: 'flach', players: 1, season: 1, sites: 0, camps: 0, wild: 0, rich: 0.6, woods: 0.6, ops: [{ op: 'start', i: 0, x: 62, z: 62 }, ...tor(6, 66), ...tor(122, 54), { op: 'road', pts: [[7, 66], [34, 65], [52, 70]] }, { op: 'road', pts: [[121, 54], [96, 58], [74, 70]] }, { op: 'herd', x: 34, z: 32, n: 5 }] } },
    players: [ich({ preset: 'normal', gold: 420, goods: { wood: 130, stone: 24 }, food: { apple: 120 }, people: 20, maxRank: 1, locked: nur('woodcutter', 'house', 'orchard', 'cabbage', 'stock', 'granary', 'wheat', 'mill', 'bakery', 'inn', 'chapel', 'quarry', 'oxpost', 'garden', 'maypole', 'well') })],
    prep: [{ pl: 0, steps: [...WEILER, ['near', 'orchard', -20, 4, 1], ['b', 'shrine', 14, 9, 0]] }],
    opt: { ...RUHE, start: 2880 }, ...volk, fail: [{ k: 'pop', n: 30, below: true, txt: 'Haferschwand packt die Karren. Nur der größere Apfel bleibt.' }],
    tips: ['Stimmung rechnet sich wochenweise ab. Nach einer Änderung kurz warten, dann urteilen.'],
  },
  {
    id: 'lehre3', n: 'Die erste Mauer', ort: 'gerstwang', kind: 'tutorial', sub: 'Gerstwang, Herbst: Mauer, Tor und Bogen', lehrt: 'Mauern, Truppen, Verteidigung',
    intro: [
      R('vater', 'Gerstwang hat Gerste, und das hat sich herumgesprochen. Drei Seiten Mauer habe ich gesetzt, dann war das Geld alle. Die vierte ist dein Lehrstück.'),
      R(U, 'Riegel mein Name, Utz Riegel, Burgwart. Ich bewache dieses Tor. Es ist noch nicht da, aber ich bin schon einmal gekommen.', 'froh'),
    ],
    outro: [R(U, 'Abgezogen! Und zwei haben ihre Säcke dagelassen. Das nenne ich Gewinn.', 'froh'), R('vater', 'Eine Mauer, die einmal gehalten hat, steht gleich gerader. Komm, Kind. Der Herzog hat geschrieben. Er zahlt endlich, und zwar nicht mit Geld.')],
    map: { gen: { name: 'Gerstwang', size: 128, seed: 5, template: 'tal', players: 1, season: 2, sites: 0, camps: 0, wild: 0.4, rich: 0.6, woods: 0.6, turn: 0, only: true, ops: [{ op: 'start', i: 0, x: 56, z: 56 }, ...tor(64, 122), ...tor(122, 40), { op: 'road', pts: [[64, 121], [60, 100], [57, 78]] }, { op: 'road', pts: [[121, 40], [96, 46], [76, 52]] }, { op: 'flat', x: 34, z: 92, r: 6 }, { op: 'clear', x: 34, z: 92, r: 5 }, { op: 'prop', k: 'block', x: 32, z: 90, s: 1.1 }, { op: 'prop', k: 'block', x: 36, z: 93, r: 1.4, s: 1.0 }, { op: 'prop', k: 'log', x: 34, z: 95, r: 0.5 }, { op: 'herd', x: 30, z: 96, n: 5 }] } },
    players: [ich({ preset: 'rich', gold: 420, goods: { wood: 90, stone: 100, bow: 8 }, food: { apple: 70, bread: 60, cheese: 20 }, people: 24, maxRank: 1, locked: nur('wall', 'wallLow', 'palisade', 'gate1', 'gateWood', 'stairs', 'turret', 'towerSq', 'barracks', 'armoury', 'stock', 'granary', 'woodcutter', 'quarry', 'oxpost', 'orchard', 'house', 'brazier') })],
    prep: [{ pl: 0, steps: [...DREISEITIG, ['b', 'barracks', 7, -11, 0], ['near', 'house', -12, -10, 1], ['near', 'house', -5, -10, 1], ['near', 'orchard', 20, -8, 1], ['near', 'woodcutter', -24, -12, 1]] }],
    opt: { ...RUHE, start: 5760 }, ...mauer, fail: [],
    tips: ['Mauern lassen sich in einem Zug ziehen. Falsch gesetzt? Innerhalb von zwanzig Sekunden gibt es alles zurück.', 'Schützen sehen von oben weiter, als sie von unten laufen möchten.'],
  },
  HEERPROBE,
];
