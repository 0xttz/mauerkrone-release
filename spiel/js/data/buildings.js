// Alle Gebaeude. s = Grundflaeche [Breite x, Tiefe z] in Kacheln bei Drehung 0 (Tuer zeigt nach +z / Sueden).
// cat: castle | res | food | craft | town | court | mil      rank: noetiger Rang (1 = von Anfang an)
// w: Arbeitskraefte     job: Arbeitsablauf (siehe js/sim/jobs.js)     walk: 'block' (Standard) | 'open' (begehbar) | [[x0,z0,x1,z1],...] nur diese Kacheln sperren
// trade: hier wird gehandelt, Zahl = Preisvorteil, solange jemand dort arbeitet
// need: { dep: Vorkommen, near: 'water', fertile: Anteil }          n Name, d Beschreibung, f Randbemerkung
import { BAUTEN } from './preussen/bauten.js';
import { BAUTEN_KAP } from './preussen/bauten-kap.js';
import { KEHR_LEUTE } from './balance.js';
const T = {}, FUHRE = 16; // so viel lädt der Ochsenkarren
const B = (id, o) => { T[id] = { id, rank: 1, w: 0, hp: 200, cost: {}, walk: 'block', ...o }; };

export const CATS = {
  castle: { n: 'Burg', d: 'Mauern, Tore, Türme und Fallen' },
  res: { n: 'Rohstoffe', d: 'Holz, Stein, Eisen, Pech und Handel' },
  food: { n: 'Nahrung', d: 'Alles, was auf den Tisch kommt' },
  craft: { n: 'Werkstätten', d: 'Waffen, Tuch, Kerzen und Wein' },
  town: { n: 'Stadt', d: 'Häuser, Glaube, Ordnung und Zierrat' },
  court: { n: 'Hof', d: 'Feste, Turniere und Ehre' },
  mil: { n: 'Militär', d: 'Truppen ausheben und Belagerung' },
};

// ---------- Burg ----------
B('keep', { n: 'Hauptburg', cat: 'castle', s: [9, 9], hp: 5000, house: 10, max: 1, unbuildable: true, levels: 3,
  up: [{ rank: 3, cost: { wood: 40, stone: 100, gold: 400 }, house: 16, n: 'Steinerne Hauptburg' }, { rank: 6, cost: { stone: 260, gold: 1600 }, house: 24, n: 'Palastburg' }],
  d: 'Sitz des Burgherrn. Fällt er, ist die Partie verloren. Unbeschäftigte sammeln sich am Burgfeuer.', f: 'Zieht im Winter überall. Das gilt als standesgemäß.' });
B('stairs', { n: 'Mauertreppe', cat: 'castle', s: [1, 2], hp: 300, cost: { stone: 3 }, d: 'Führt auf die Mauer. Dreht sich beim Bauen von selbst zur Mauer hin.', f: 'Ohne Geländer, dafür mit Aussicht.' });
B('gateWood', { n: 'Palisadentor', cat: 'castle', s: [3, 1], hp: 350, cost: { wood: 10 }, gate: { pass: [[1, 0]], h: 2.6, nah: 0.9 }, top: 2.6, d: 'Einfaches Holztor für Palisaden. Eine Kachel breiter Durchgang.' });
B('gate1', { n: 'Torhaus', cat: 'castle', s: [3, 3], hp: 1300, cost: { stone: 18, wood: 5 }, gate: { pass: [[1, 0], [1, 1], [1, 2]], nah: 0.9 }, top: 4.4, d: 'Steinernes Tor mit Wehrplatte. Öffnet für Freunde, schließt bei Feinden von selbst.' });
B('gate2', { n: 'Großes Torhaus', cat: 'castle', s: [6, 5], hp: 2600, rank: 3, cost: { stone: 42, wood: 10 }, gate: { pass: [[2, 0], [3, 0], [2, 1], [3, 1], [2, 2], [3, 2], [2, 3], [3, 3], [2, 4], [3, 4]], nah: 0.1 }, top: 5.6, d: 'Doppelturmtor mit Fallgatter und zwei Kacheln breiter Durchfahrt.', f: 'Der linke Turm behauptet, er sei älter.' });
B('bridge', { n: 'Zugbrücke', cat: 'castle', s: [2, 4], hp: 500, cost: { wood: 14, iron: 2 }, d: 'Vor ein Tor gesetzt überspannt sie den Graben. Sie hebt und senkt sich mit dem Tor.' });
B('lookout', { n: 'Holzausguck', cat: 'castle', s: [2, 2], hp: 280, cost: { wood: 12 }, top: 5.2, tower: 1, d: 'Hoher Holzturm für ein paar Schützen. Brennt leider ausgezeichnet.' });
B('turret', { n: 'Mauerturm', cat: 'castle', s: [3, 3], hp: 1100, cost: { stone: 16 }, top: 4.6, tower: 1, d: 'Schlanker Turm für den Mauerverlauf. Innentreppe nur für die eigenen Leute.' });
B('towerSq', { n: 'Viereckturm', cat: 'castle', s: [4, 4], hp: 2100, cost: { stone: 34 }, top: 5.8, tower: 2, mount: 1, d: 'Kräftiger Turm. Oben ist Platz für ein Geschütz.' });
B('towerRd', { n: 'Rundturm', cat: 'castle', s: [4, 4], hp: 2900, rank: 3, cost: { stone: 42 }, top: 6.0, tower: 2, mount: 1, d: 'Steine prallen an der Rundung besser ab als am Viereckturm.' });
B('towerGr', { n: 'Große Bastion', cat: 'castle', s: [6, 6], hp: 4800, rank: 5, cost: { stone: 84 }, top: 7.2, tower: 3, mount: 1, d: 'Das Schwergewicht unter den Türmen. Beherbergt Geschütz und halbe Kompanie.' });
B('pit', { n: 'Fallgrube', cat: 'castle', s: [1, 1], hp: 40, cost: { wood: 3 }, walk: 'open', trap: 'pit', d: 'Für Feinde unsichtbar. Verschluckt genau einen feindlichen Soldaten – eigene und verbündete Leute gehen sicher darüber.' });
B('logs', { n: 'Rollstämme', cat: 'castle', s: [3, 1], hp: 60, cost: { wood: 12 }, trap: 'logs', d: 'Auf Befehl rollen die Stämme los, am liebsten bergab.' });
B('brazier', { n: 'Feuerkorb', cat: 'castle', s: [1, 1], hp: 60, cost: { wood: 4 }, walk: 'open', onWall: true, d: 'Schützen in der Nähe verschießen Brandpfeile. Entzündet Pechgräben.' });
B('oil', { n: 'Pechkessel', cat: 'castle', s: [1, 1], hp: 80, cost: { iron: 1, pitch: 2 }, walk: 'open', onWall: 'only', crew: 1, d: 'Steht auf Mauer, Tor oder Turm. Ein Rüstmeister gießt aus, was unten niemand möchte. Jeder Guss kostet 1 Pech.' });
B('kennel', { n: 'Hundezwinger', cat: 'castle', s: [3, 3], hp: 200, cost: { wood: 12, gold: 55 }, trap: 'dogs', d: 'Drei große Hunde mit klarer Meinung zu Fremden. Sie kommen nach einer Weile zurück.' });
B('ballista', { n: 'Turmspringolf', cat: 'castle', s: [2, 2], hp: 200, rank: 2, cost: { wood: 12, iron: 3, gold: 60 }, onTower: true, crew: 1, engine: 'ballista', d: 'Riesenarmbrust für Türme. Trifft Belagerungsgerät schon aus der Ferne.' });
B('mangonel', { n: 'Turmmange', cat: 'castle', s: [2, 2], hp: 220, rank: 3, cost: { wood: 18, stone: 5, gold: 80 }, onTower: true, crew: 2, engine: 'mangonel', d: 'Wirft einen Korb voll Steine auf einen ganzen Haufen Angreifer.' });
// Linienbauten (Mauern je Kachel, siehe WALLS unten): palisade, wallLow, wall, moat, pitchline

// ---------- Rohstoffe ----------
B('stock', { n: 'Lagerplatz', cat: 'res', s: [4, 4], hp: 300, cost: { wood: 4 }, walk: 'open', store: 'stock', d: 'Neun Stapel zu je 40 Stück. Kurze Wege von hier zu den Werkstätten zahlen sich aus.', f: 'Ordnung ist das halbe Lager. Die andere Hälfte ist Holz.' });
B('woodcutter', { n: 'Holzfäller', cat: 'res', s: [3, 3], hp: 150, w: 1, cost: { wood: 4 }, job: { k: 'wood', out: { wood: 8 }, range: 45 }, d: 'Fällt Bäume in der Umgebung und bringt je Baum 8 Holz.' });
B('forester', { n: 'Försterei', cat: 'res', s: [3, 3], hp: 150, w: 1, cost: { wood: 8, gold: 30 }, job: { k: 'plant', range: 11 }, d: 'Pflanzt neue Bäume rund um die Hütte. Sie brauchen etwa vier Minuten bis zur vollen Größe.' });
B('quarry', { n: 'Steinbruch', cat: 'res', s: [5, 5], hp: 400, w: 3, cost: { wood: 14 }, need: { dep: 1 }, job: { k: 'quarry', out: { stone: 1 }, t: 95, pile: 40, carry: 2 }, d: 'Drei Steinbrecher auf einem Steinvorkommen. Mit einem Ochsengespann kommt doppelt so viel Stein im Lager an.' });
B('oxpost', { n: 'Ochsengespann', cat: 'res', s: [3, 2], hp: 150, w: 1, cost: { wood: 6, gold: 20 }, job: { k: 'ox', carry: FUHRE }, d: `Holt Stein und Eisen von Steinbruch und Grube zum Lagerplatz, ${FUHRE} Stück je Fuhre.`, f: 'Der Ochse heißt Kuno. Alle Ochsen heißen Kuno.' });
B('ironmine', { n: 'Eisengrube', cat: 'res', s: [4, 4], hp: 350, w: 3, cost: { wood: 18 }, need: { dep: 2 }, job: { k: 'quarry', out: { iron: 1 }, t: 390, pile: 16, carry: 1 }, d: 'Drei Bergleute fördern Eisen aus einem Erzvorkommen.' });
B('pitchery', { n: 'Pechsiederei', cat: 'res', s: [4, 4], hp: 200, w: 1, cost: { wood: 16 }, need: { dep: 3 }, job: { k: 'craft', rec: [{ in: {}, out: { pitch: 3 }, t: 420 }] }, d: 'Schöpft Pech aus dem Moor. Nützlich für Gräben, Kessel und schlechte Laune beim Gegner.' });
B('market', { n: 'Markt', cat: 'res', s: [5, 5], hp: 250, w: 1, max: 2, cost: { wood: 12 }, walk: 'open', trade: 0, job: { k: 'service', t: 300 }, d: 'Ermöglicht Kauf und Verkauf. Für jede Ware lässt sich eine Automatik einstellen.', f: 'Feilschen ist erlaubt, Kosten erwünscht, Zahlen Pflicht.' });

// ---------- Nahrung ----------
B('granary', { n: 'Kornspeicher', cat: 'food', s: [4, 4], hp: 300, cost: { wood: 8 }, store: 'food', d: 'Fasst 240 Speisen. Von hier isst das ganze Volk.' });
B('orchard', { n: 'Apfelgarten', cat: 'food', s: [7, 7], hp: 160, w: 1, cost: { wood: 7 }, walk: [[0, 0, 2, 2]], job: { k: 'farm', crop: 'apple', out: { apple: 20 }, trip: 5, grow: 620, tend: 1 }, field: { kind: 'apple', cells: 'auto' }, d: 'Neun Apfelbäume, eine Pflückerin. Ernährt bei kurzen Wegen etwa zehn Leute.' });
B('cabbage', { n: 'Krautgarten', cat: 'food', s: [5, 5], hp: 120, w: 1, cost: { wood: 4 }, walk: [[0, 0, 1, 1]], job: { k: 'farm', crop: 'cabbage', out: { cabbage: 12 }, trip: 4, grow: 420, tend: 1 }, field: { kind: 'cabbage' }, d: 'Billig, schnell, zuverlässig. Niemand schreibt Lieder darüber.' });
B('dairy', { n: 'Schwaighof', cat: 'food', s: [8, 7], hp: 180, w: 2, cost: { wood: 14, gold: 20 }, walk: [[0, 0, 3, 2]], job: { k: 'herd', animal: 'cow', herd: 4, out: { cheese: 8 }, by: { hide: 1 }, byEvery: 3, t: 560 }, d: 'Vier Kühe, zwei Leute und erstaunlich viel Käse. Gibt nebenbei Häute.', f: 'Die Milch bleibt im Dorf, die Kuh sowieso.' });
B('hunter', { n: 'Jägerhütte', cat: 'food', s: [3, 3], hp: 150, w: 1, cost: { wood: 6 }, job: { k: 'hunt', out: { meat: 7 }, by: { hide: 1 }, lux: 'venison', luxEvery: 2, range: 60 }, d: 'Jagt Hirsche. Bringt Fleisch, Häute und ab und zu Wildbret für die Hofküche.' });
B('fisher', { n: 'Fischerhütte', cat: 'food', s: [3, 3], hp: 150, w: 1, cost: { wood: 8 }, need: { near: 'water' }, job: { k: 'fish', out: { fish: 7 }, t: 330 }, d: 'Muss nahe am Wasser stehen. Der Fisch beißt das ganze Jahr.' });
B('piggery', { n: 'Schweinehof', cat: 'food', s: [6, 5], hp: 160, w: 1, cost: { wood: 12, gold: 15 }, walk: [[0, 0, 2, 1]], job: { k: 'herd', animal: 'pig', herd: 5, out: { meat: 11 }, by: { hide: 1 }, byEvery: 1, t: 760 }, d: 'Fünf Schweine auf engem Raum. Fleisch und Häute, dafür etwas mehr Schmutz.' });
B('wheat', { n: 'Weizenfeld', cat: 'food', s: [9, 8], hp: 140, w: 2, cost: { wood: 10 }, walk: [[0, 0, 2, 2]], need: { fertile: 0.55 }, job: { k: 'farm', crop: 'wheat', out: { wheat: 14 }, trip: 7, grow: 900, tend: 2 }, field: { kind: 'wheat' }, d: 'Braucht fruchtbaren Boden. Liefert das Korn für die Brotkette: Feld, Mühle, Backhaus.' });
B('mill', { n: 'Windmühle', cat: 'food', s: [4, 4], hp: 220, w: 2, cost: { wood: 18, stone: 4 }, job: { k: 'craft', rec: [{ in: { wheat: 1 }, out: { flour: 1 }, t: 90, batch: 2 }] }, d: 'Mahlt Weizen zu Mehl. Eine Mühle schafft gut die Ernte eines Feldes und beliefert damit drei Backhäuser.' });
B('bakery', { n: 'Backhaus', cat: 'food', s: [4, 4], hp: 200, w: 1, cost: { wood: 10, stone: 2 }, job: { k: 'craft', rec: [{ in: { flour: 1 }, out: { bread: 14 }, t: 250, batch: 2 }] }, d: 'Bäckt aus einem Sack Mehl vierzehn Brote. Ein Backhaus ernährt bei kurzen Wegen rund vierzig Leute.', f: 'Steht um drei Uhr auf. Redet gern darüber.' });
B('hopyard', { n: 'Hopfengarten', cat: 'food', s: [8, 7], hp: 140, w: 1, cost: { wood: 10 }, walk: [[0, 0, 2, 2]], need: { fertile: 0.55 }, job: { k: 'farm', crop: 'hops', out: { hops: 8 }, trip: 4, grow: 980, tend: 1 }, field: { kind: 'hops' }, d: 'Braucht fruchtbaren Boden. Ein Garten versorgt zwei Brauhäuser.' });
B('brewery', { n: 'Brauhaus', cat: 'food', s: [4, 4], hp: 220, w: 1, cost: { wood: 12, stone: 4 }, job: { k: 'craft', rec: [{ in: { hops: 1 }, out: { ale: 4 }, t: 260 }] }, d: 'Macht aus einer Kiepe Hopfen vier Fass Bier. Bei kurzen Wegen reicht ein Brauhaus für fast zwei Wirtshäuser.' });
B('inn', { n: 'Wirtshaus', cat: 'food', s: [5, 4], hp: 260, w: 1, cost: { wood: 18, gold: 60 }, job: { k: 'inn', keep: 12, t: 200 }, d: 'Schenkt Bier aus und hebt die Stimmung. Ein Haus reicht für 32 Kehlen.', f: 'Beschwerden bitte nüchtern einreichen.' });

// ---------- Werkstaetten ----------
B('bowyer', { n: 'Bogner', cat: 'craft', s: [4, 4], hp: 200, w: 1, cost: { wood: 14, gold: 70 }, job: { k: 'craft', rec: [{ in: { wood: 3 }, out: { bow: 1 }, t: 300 }, { in: { wood: 4 }, out: { xbow: 1 }, t: 480 }] }, d: 'Baut wahlweise Bögen oder Armbrüste.' });
B('shafter', { n: 'Schäfter', cat: 'craft', s: [4, 4], hp: 200, w: 1, cost: { wood: 12, gold: 45 }, job: { k: 'craft', rec: [{ in: { wood: 2 }, out: { spear: 1 }, t: 190 }, { in: { wood: 3 }, out: { pike: 1 }, t: 380 }] }, d: 'Fertigt Spieße oder Langspieße.' });
B('tanner', { n: 'Gerberei', cat: 'craft', s: [4, 4], hp: 200, w: 1, cost: { wood: 12, gold: 50 }, job: { k: 'craft', rec: [{ in: { hide: 1 }, out: { leather: 1 }, t: 320 }] }, d: 'Macht aus Häuten Lederharnische. Die Nachbarn riechen den Fortschritt.' });
B('smith', { n: 'Waffenschmied', cat: 'craft', s: [4, 4], hp: 240, w: 1, cost: { wood: 14, stone: 6, gold: 120 }, job: { k: 'craft', rec: [{ in: { iron: 1 }, out: { sword: 1 }, t: 460 }, { in: { iron: 1 }, out: { mace: 1 }, t: 400 }] }, d: 'Schmiedet Schwerter oder Streitkolben aus Eisen.' });
B('armourer', { n: 'Harnischmacher', cat: 'craft', s: [4, 4], hp: 240, w: 1, cost: { wood: 14, stone: 6, gold: 135 }, job: { k: 'craft', rec: [{ in: { iron: 3 }, out: { mail: 2 }, t: 960 }] }, d: 'Fertigt Kettenpanzer für Langspießer, Schwertknechte und Ritter.' });
B('sheep', { n: 'Schäferei', cat: 'craft', s: [7, 7], hp: 160, w: 1, rank: 2, cost: { wood: 12, gold: 40 }, walk: [[0, 0, 2, 1], [5, 0, 6, 1]], job: { k: 'herd', animal: 'sheep', herd: 6, out: { wool: 3 }, t: 560 }, d: 'Sechs Schafe liefern Wolle für die Weberei.' });
B('weaver', { n: 'Weberei', cat: 'craft', s: [4, 4], hp: 200, w: 1, rank: 2, cost: { wood: 14, gold: 100 }, job: { k: 'craft', rec: [{ in: { wool: 2 }, out: { robe: 1 }, t: 520 }] }, d: 'Webt aus Wolle Gewänder. Man braucht sie für Tänze in der Kemenate.' });
B('bees', { n: 'Zeidlerei', cat: 'craft', s: [5, 5], hp: 140, w: 1, cost: { wood: 8, gold: 20 }, walk: [[0, 0, 1, 1]], job: { k: 'craft', rec: [{ in: {}, out: { wax: 2, honey: 1 }, t: 520 }] }, d: 'Bienenkörbe liefern Wachs für Kerzen und Honig für die Hofküche.', f: 'Der Zeidler wird selten gestochen und oft unterbrochen.' });
B('chandler', { n: 'Kerzenzieher', cat: 'craft', s: [4, 4], hp: 180, w: 1, cost: { wood: 10, gold: 50 }, job: { k: 'craft', rec: [{ in: { wax: 1 }, out: { candle: 2 }, t: 300 }] }, d: 'Zieht Kerzen aus Wachs. Sie werden für die Messen gebraucht.' });
B('vineyard', { n: 'Weinberg', cat: 'craft', s: [8, 7], hp: 140, w: 1, rank: 4, cost: { wood: 14, gold: 80 }, walk: [[0, 0, 2, 2]], job: { k: 'farm', crop: 'grape', out: { grape: 8 }, trip: 4, grow: 817, tend: 1, hill: { d: 1, k: 1.2 } }, field: { kind: 'grape' }, d: 'Trauben für die Kelter. Am Hang, ab einem Meter Gefälle unter dem Beet, wachsen sie ein Fünftel schneller.' });
B('winepress', { n: 'Kelter', cat: 'craft', s: [4, 4], hp: 200, w: 1, rank: 4, cost: { wood: 14, stone: 4, gold: 100 }, job: { k: 'craft', rec: [{ in: { grape: 2 }, out: { wine: 1 }, t: 420 }] }, d: 'Presst Trauben zu Wein für die Festtafel.' });

// ---------- Stadt ----------
B('house', { n: 'Wohnhaus', cat: 'town', s: [4, 4], hp: 180, cost: { wood: 8 }, house: 8, levels: 3,
  up: [{ rank: 2, cost: { wood: 8, stone: 4, gold: 20 }, house: 12, n: 'Bürgerhaus' }, { rank: 4, cost: { stone: 10, gold: 70 }, house: 16, n: 'Patrizierhaus' }],
  d: 'Wohnraum für 8 Menschen. Lässt sich zum Bürgerhaus (12) und Patrizierhaus (16) ausbauen, deren Bewohner mehr Abgaben zahlen.', tax: [1, 1.15, 1.35] });
B('well', { n: 'Brunnen', cat: 'town', s: [2, 2], hp: 200, w: 1, cost: { stone: 4, wood: 2 }, job: { k: 'fire', range: 26 }, d: 'Der Wasserträger löscht Brände in der Umgebung.' });
B('firewatch', { n: 'Feuerwache', cat: 'town', s: [3, 3], hp: 220, w: 2, rank: 2, cost: { wood: 12, stone: 4, gold: 40 }, job: { k: 'fire', range: 45, fast: true }, d: 'Zwei Löschleute mit Leiter und Eimern. Jeder schafft doppelt so viel wie der Wasserträger vom Brunnen.' });
B('healer', { n: 'Heilerin', cat: 'town', s: [4, 4], hp: 180, w: 1, cost: { wood: 12, gold: 80 }, job: { k: 'heal', range: 40 }, d: 'Behandelt Kranke mit Kräutern, Ruhe und deutlichen Worten.' });
B('bath', { n: 'Badehaus', cat: 'town', s: [4, 4], hp: 240, w: 1, rank: 2, cost: { wood: 14, stone: 8, gold: 80 }, job: { k: 'service', t: 260 }, bonus: { pop: 2, milte: 8 }, covers: 60, d: 'Saubere Leute, bessere Laune: +2 Beliebtheit, solange es für alle reicht (60 je Badehaus). Senkt das Krankheitsrisiko.' });
B('chapel', { n: 'Kapelle', cat: 'town', s: [4, 5], hp: 400, w: 1, cost: { wood: 8, stone: 10, gold: 60 }, job: { k: 'priest', range: 46, mass: 30 }, faith: 1, d: 'Der Priester segnet die Menschen in der Umgebung. Mit Kerzen hält er Messen, die Ehre bringen.' });
B('church', { n: 'Kirche', cat: 'town', s: [6, 8], hp: 1000, w: 2, rank: 3, cost: { wood: 18, stone: 40, gold: 250 }, job: { k: 'priest', range: 64, mass: 70 }, faith: 2, bonus: { pop: 2 }, d: 'Zwei Priester, größerer Umkreis und +2 Beliebtheit.' });
B('minster', { n: 'Münster', cat: 'town', s: [8, 13], hp: 2600, w: 4, rank: 6, cost: { wood: 40, stone: 130, gold: 900 }, job: { k: 'priest', range: 100, mass: 160 }, faith: 3, bonus: { pop: 3 }, d: 'Vier Priester und ein Turm, den man noch aus dem Nachbartal sieht. +3 Beliebtheit.', f: 'Fertigstellung geplant für „bald“.' });
B('nightman', { n: 'Grubenräumer', cat: 'town', s: [3, 3], hp: 150, w: 1, cost: { wood: 7, gold: 10 }, job: { k: 'clean', range: 60 }, d: `Räumt Unrat aus den Gassen. Einer schafft etwa ${KEHR_LEUTE} Leute.`, f: 'Guter Verdienst, kleiner Freundeskreis.' });
B('ratter', { n: 'Rattenfängerin', cat: 'town', s: [3, 3], hp: 150, w: 1, cost: { wood: 7, gold: 25 }, job: { k: 'ratter', range: 60 }, d: 'Hält mit zwei Dackeln die Ratten kurz.' });
B('guardhouse', { n: 'Wachstube', cat: 'town', s: [4, 4], hp: 350, w: 2, rank: 2, cost: { wood: 8, stone: 10, gold: 60 }, job: { k: 'guard', range: 50 }, d: 'Zwei Wächter gehen Streife und ergreifen Diebe.' });
B('court', { n: 'Gericht', cat: 'town', s: [5, 5], hp: 400, w: 1, rank: 2, cost: { wood: 12, stone: 16, gold: 140 }, job: { k: 'judge', t: 260 }, d: 'Der Richter verhandelt ergriffene Diebe. Gerechte Urteile stärken die Zuht.' });
B('stocks', { n: 'Pranger', cat: 'town', s: [2, 2], hp: 120, rank: 2, cost: { wood: 5, gold: 15 }, punish: { t: 700, zuht: 5, fear: 1 }, d: 'Milde, langwierig, lehrreich. Bringt viel Zuht.' });
B('cage', { n: 'Narrenkäfig', cat: 'town', s: [2, 2], hp: 120, rank: 2, cost: { wood: 4, iron: 1, gold: 20 }, punish: { t: 420, zuht: 3, fear: 2 }, d: 'Schneller als der Pranger und etwas peinlicher.' });
B('dungeon', { n: 'Kerker', cat: 'town', s: [3, 3], hp: 700, rank: 3, cost: { stone: 16, iron: 2, gold: 60 }, punish: { t: 520, zuht: 2, fear: 3, cap: 4 }, d: 'Vier Zellen. Feucht, fensterlos, wirkungsvoll.' });
B('guild', { n: 'Zunfthaus', cat: 'town', s: [5, 5], hp: 500, w: 1, max: 1, rank: 3, cost: { wood: 20, stone: 24, gold: 200 }, job: { k: 'service', t: 400 }, d: 'Hier erhalten Zünfte ihren Meisterbrief: dauerhafte Vorteile gegen Ehre und Gold.' });
// Zierrat: pr = Burgpracht-Punkte (abnehmender Ertrag je Art)
B('garden', { n: 'Rosengarten', cat: 'town', s: [3, 3], hp: 60, cost: { gold: 30 }, walk: 'open', decor: 1, pr: 5, d: 'Hebt Stimmung und Burgpracht.' });
B('maypole', { n: 'Maibaum', cat: 'town', s: [2, 2], hp: 80, cost: { wood: 3, gold: 20 }, decor: 1, pr: 4, d: 'An Feiertagen wird getanzt. Bitte nicht vom Nachbardorf stehlen lassen.' });
B('shrine', { n: 'Bildstock', cat: 'town', s: [1, 1], hp: 100, cost: { stone: 2, gold: 12 }, decor: 1, pr: 3, d: 'Kleine Andacht am Wegesrand.' });
B('pond', { n: 'Gänseteich', cat: 'town', teich: true, s: [4, 4], hp: 60, cost: { gold: 50 }, decor: 2, pr: 7, d: 'Fünf Gänse, ein Teich, viel Meinung.' });
B('fountain', { n: 'Marktbrunnen', cat: 'town', s: [3, 3], hp: 300, rank: 3, cost: { stone: 14, gold: 100 }, decor: 2, pr: 10, d: 'Zierbrunnen mit Figur. Plätschert angemessen.' });
B('statue', { n: 'Standbild', cat: 'town', s: [2, 2], hp: 300, rank: 5, cost: { stone: 12, gold: 140 }, decor: 2, pr: 14, d: 'Zeigt den Burgherrn, wie er sich selbst sieht.' });
B('bannerpole', { n: 'Bannermast', cat: 'town', s: [1, 1], hp: 60, cost: { wood: 2, gold: 8 }, decor: 0, pr: 2, d: 'Damit jeder weiß, wem die Gegend gehört.' });

// ---------- Hof ----------
B('kitchen', { n: 'Hofküche', cat: 'court', s: [5, 5], hp: 280, w: 1, max: 1, rank: 2, cost: { wood: 14, stone: 10, gold: 80 }, store: 'lux', job: { k: 'cook', t: 300 }, d: 'Lagert Honig, Wildbret und Wein und richtet Festmähler aus. Je mehr Sorten, desto mehr Ehre.' });
B('bower', { n: 'Kemenate', cat: 'court', s: [4, 4], hp: 500, w: 1, max: 1, rank: 3, cost: { wood: 14, stone: 16, gold: 200 }, job: { k: 'dance', robes: 3, t: 900 }, d: 'Heizbares Gemach der Burgherrschaft. Mit drei Gewändern wird zum Tanz geladen, das bringt viel Ehre.' });
B('stage', { n: 'Spielmannsbühne', cat: 'court', s: [4, 4], hp: 160, w: 2, max: 2, rank: 2, cost: { wood: 12, gold: 70 }, job: { k: 'show', t: 600 }, bonus: { pop: 1, feast: 1 }, decor: 1, pr: 4, d: 'Gaukler und Spielleute. +1 Beliebtheit, solange ein Fest läuft +2.', f: 'Zugabe nur gegen Aufpreis.' });
B('tourney', { n: 'Turnierplatz', cat: 'court', s: [12, 7], hp: 300, w: 2, max: 1, rank: 4, cost: { wood: 30, gold: 260 }, walk: [[0, 0, 11, 1], [2, 3, 9, 3]], flat: true, job: { k: 'tourney', t: 1500 }, pr: 12, d: 'Turniere kosten Gold, bringen Ehre und locken Schaulustige.' });
B('tithe', { n: 'Zehntscheune', cat: 'court', s: [5, 5], hp: 350, w: 1, max: 1, rank: 2, cost: { wood: 24, gold: 90 }, job: { k: 'service', t: 400 }, d: 'Verwaltet deine Weiler: Ihre Lieferungen fallen um die Hälfte größer aus.' });

// ---------- Militaer ----------
B('armoury', { n: 'Rüstkammer', cat: 'mil', s: [4, 4], hp: 400, cost: { wood: 8 }, store: 'arms', d: 'Lagert 60 Waffen und Rüstungen für die Kaserne.' });
B('barracks', { n: 'Kaserne', cat: 'mil', s: [6, 6], hp: 700, max: 2, cost: { wood: 12, stone: 12 }, recruit: ['militia', 'archer', 'xbowman', 'pavisier', 'spearman', 'pikeman', 'halberdier', 'maceman', 'swordsman', 'knight'], d: 'Hebt Truppen aus. Nötig sind Unbeschäftigte, Gold und die passenden Waffen aus der Rüstkammer.' });
B('merc', { n: 'Söldnerlager', cat: 'mil', s: [5, 5], hp: 350, max: 1, cost: { wood: 18, gold: 130 }, recruit: ['ranger', 'javelin', 'axeman', 'firebug', 'climber', 'banner', 'medic', 'lightcav'], d: 'Söldner kosten mehr Gold, bringen dafür ihre Waffen selbst mit und fehlen auf keinem Acker.' });
B('siegeyard', { n: 'Blidenhaus', cat: 'mil', s: [5, 5], hp: 400, max: 1, rank: 2, cost: { wood: 20, gold: 100 }, recruit: ['engineer', 'ladder', 'sapper'], d: 'Bildet Rüstmeister, Leiterträger und Stollengräber aus.' });
B('stable', { n: 'Stall', cat: 'mil', s: [5, 5], hp: 350, w: 1, rank: 4, cost: { wood: 20, gold: 250 }, job: { k: 'stable', cap: 6, t: 900 }, d: 'Züchtet Pferde für Ritter. Platz für sechs Rösser.' });
B('abbey', { n: 'Kloster', cat: 'mil', s: [8, 8], hp: 1600, w: 2, max: 1, rank: 4, cost: { wood: 24, stone: 50, gold: 400 }, recruit: ['monk'], faith: 2, job: { k: 'priest', range: 50, mass: 60 }, bonus: { triuwe: 10 }, d: 'Stellt streitbare Klosterbrüder und segnet die Umgebung.', f: 'Schweigegelübde, ausgenommen Schlachtrufe.' });
B('siegetent', { n: 'Rüstzelt', cat: 'mil', s: [3, 3], hp: 150, unbuildable: true, d: 'Hier zimmern Rüstmeister ein Belagerungsgerät zusammen.' });
B('camp', { n: 'Räuberlager', cat: 'mil', s: [5, 5], hp: 500, unbuildable: true, walk: [[0, 0, 4, 2], [0, 3, 0, 4], [4, 3, 4, 4], [2, 3, 2, 3]], /* vor dem Feuer ist Platz zum Sitzen */ d: 'Neutrales Gesindel. Wer das Lager zerstört, findet eine Truhe.' });
B('hamlet', { n: 'Weiler', cat: 'mil', s: [7, 7], hp: 900, unbuildable: true, walk: [[1, 1, 2, 2], [4, 1, 5, 2], [1, 4, 2, 5]], d: 'Freies Dorf. Stelle Truppen auf den Dorfplatz, dann beliefert es dich jede Woche.' });

// ---------- Eigene Bauwerke der Parteien (js/data/parteien.js). partei: nur wer sie spielt, darf es bauen. Im Baumenü erst, wenn die Modelle da sind ----------
B('steinofen', { n: 'Remter mit Steinofen', cat: 'court', partei: 'orden', s: [6, 8], hp: 900, max: 1, rank: 2, cost: { wood: 30, stone: 50, gold: 250 }, bonus: { pop: 2 }, d: 'Unter dem Saal glühen Steine. Sie wärmen noch Tage, nachdem das Feuer aus ist. +2 Beliebtheit.' });
B('hain', { n: 'Heiliger Hain', cat: 'town', partei: 'prussen', s: [7, 7], hp: 260, max: 1, cost: { gold: 40 }, walk: 'open', bonus: { pop: 1 }, decor: 2, pr: 10, d: 'Hier fällt niemand einen Baum. +1 Beliebtheit, solange er steht.' });
B('gestuet', { n: 'Gestüt', cat: 'mil', partei: 'litauen', s: [8, 7], hp: 320, w: 2, max: 1, rank: 3, cost: { wood: 24, gold: 200 }, walk: [[0, 0, 3, 2]], job: { k: 'stable', cap: 12, t: 450 }, d: 'Kleine, zähe Pferde, doppelt so viele wie in einem Stall.' });
B('kapellenzelt', { n: 'Kapellenzelt', cat: 'town', partei: 'polen', s: [5, 5], hp: 160, w: 1, max: 1, cost: { wood: 6, gold: 60 }, job: { k: 'priest', range: 46, mass: 30 }, faith: 1, d: 'Ein Altar unter Leinwand, schnell aufgeschlagen. Der Priester segnet die Menschen in der Umgebung, mit Kerzen hält er Messen.' });
B('speicherkran', { n: 'Speicher mit Kran', cat: 'res', partei: 'danzig', s: [6, 7], hp: 420, w: 1, max: 1, rank: 2, cost: { wood: 30, stone: 14, gold: 120 }, need: { near: 'water' }, store: 'stock', trade: 0.1, job: { k: 'service', t: 300 }, d: 'Fünf Böden Ware und ein Kran, der sie hebt. Handelt wie ein Markt, nur ist jeder Preis 10 % besser. Muss nahe am Wasser stehen.' });
for (const id in BAUTEN) B(id, BAUTEN[id]);

for (const id in BAUTEN_KAP) B(id, BAUTEN_KAP[id]);
export const BLD = T;
export const BLD_IDS = Object.keys(T);

// Linienbauten: Kosten je Kachel, Hoehe der begehbaren Krone (0 = nicht begehbar)
export const WALLS = {
  palisade: { id: 'palisade', k: 1, n: 'Palisade', cat: 'castle', rank: 1, h: 2.3, walk: 0, hp: 90, cost: { wood: 0.5 }, d: 'Billiger Holzwall. Nicht begehbar und nicht feuerfest.' },
  wallLow: { id: 'wallLow', k: 2, n: 'Niedrige Mauer', cat: 'castle', rank: 1, h: 1.8, walk: 1, hp: 200, cost: { stone: 0.5 }, d: 'Halbhoch, aber begehbar. Schließt an die Ringmauer an und dient so auch als Aufgang.' },
  wall: { id: 'wall', k: 3, n: 'Ringmauer', cat: 'castle', rank: 1, h: 3.2, walk: 1, hp: 420, cost: { stone: 1 }, d: 'Hohe Mauer mit Wehrgang und Zinnen. Mehrere Reihen halten entsprechend länger.' },
  moat: { id: 'moat', k: 4, n: 'Wassergraben', cat: 'castle', rank: 1, cost: { gold: 1 }, d: 'Nur geplant kostet er wenig. Ausheben müssen ihn Truppen: auswählen und auf den Graben klicken.' },
  pitchline: { id: 'pitchline', k: 5, n: 'Pechgraben', cat: 'castle', rank: 1, cost: { pitch: 0.34 }, d: 'Unsichtbare Pechspur. Brandpfeile verwandeln sie in eine Feuerwand.' },
};
export const WALL_BY_K = Object.fromEntries(Object.values(WALLS).map(w => [w.k, w]));

// Reihenfolge im Baumenue
export const MENU = {
  castle: ['palisade', 'wallLow', 'wall', 'stairs', 'gateWood', 'gate1', 'gate2', 'bridge', 'moat', 'lookout', 'turret', 'towerSq', 'towerRd', 'towerGr', 'ballista', 'mangonel', 'oil', 'brazier', 'pitchline', 'pit', 'logs', 'kennel'],
  res: ['stock', 'woodcutter', 'forester', 'quarry', 'oxpost', 'ironmine', 'pitchery', 'market'],
  food: ['granary', 'orchard', 'cabbage', 'dairy', 'hunter', 'fisher', 'piggery', 'wheat', 'mill', 'bakery', 'hopyard', 'brewery', 'inn'],
  craft: ['bowyer', 'shafter', 'tanner', 'smith', 'armourer', 'bees', 'chandler', 'sheep', 'weaver', 'vineyard', 'winepress'],
  town: ['house', 'chapel', 'church', 'minster', 'well', 'firewatch', 'healer', 'bath', 'nightman', 'ratter', 'guardhouse', 'court', 'stocks', 'cage', 'dungeon', 'guild', 'garden', 'maypole', 'shrine', 'pond', 'bannerpole', 'fountain', 'statue'],
  court: ['kitchen', 'stage', 'tithe', 'bower', 'tourney'],
  mil: ['armoury', 'barracks', 'merc', 'siegeyard', 'stable', 'abbey'],
};
