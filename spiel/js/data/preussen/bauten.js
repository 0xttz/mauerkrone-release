// Bauten der Marienburg-Kampagne. Werden von js/data/buildings.js eingetragen, stehen in keinem Baumenü und kommen nur über Burgplan oder Mission auf die Karte.
// Maßstab: 3 Meter je Kachel. Grundflächen nach docs/research/preussen/01-burg-und-stadt.md. Drehung immer 0, Vorderseite nach +z (Süden), der Fluss liegt bei -x (Westen).
const nie = { unbuildable: true, cat: 'castle' };
export const BAUTEN = {
  mb_hochschloss: { ...nie, massiv: true, n: 'Hochschloss', s: [17, 20], hp: 14000, d: 'Vier Flügel um einen Hof mit Kreuzgang und Brunnen. Hier schlafen, essen und beten die Brüder. Außen am Chor steht die Muttergottes, acht Meter hoch.' },
  mb_westfluegel: { ...nie, massiv: true, n: 'Großer Remter', s: [7, 32], hp: 6000, d: 'Der größte Saal der Burg, drei dünne Säulen tragen das ganze Gewölbe. Daneben die Firmarie für die Kranken.' },
  mb_nordfluegel: { ...nie, massiv: true, n: 'Nordflügel', s: [10, 6], hp: 4000, d: 'Gästekammern des Mittelschlosses, zur Vorburg hin zugemauert.' },
  mb_ostfluegel: { ...nie, massiv: true, n: 'Gästekammern', s: [6, 32], hp: 5000, house: 24, d: 'Hier wohnten die Kriegsgäste aus halb Europa. 1410 liegen die Verwundeten darin.' },
  mb_danzker: { ...nie, massiv: true, n: 'Danzker', s: [5, 5], hp: 3200, d: 'Abort und Wehrturm in einem, über einen langen Gang erreichbar. Er steht mitten im Graben, aus gutem Grund.' },
  mb_karwan: { ...nie, massiv: true, n: 'Karwan', s: [7, 15], hp: 1800, d: 'Zeughaus und Wagenschuppen. Nach der Schlacht steht er fast leer.' },
  mb_lorenz: { ...nie, massiv: true, n: 'St. Lorenz', s: [5, 8], hp: 1000, d: 'Kapelle für Knechte und Gesinde der Vorburg.' },
  mb_speicher: { ...nie, massiv: true, n: 'Kornspeicher am Fluss', s: [5, 12], hp: 1400, d: 'Vier Böden Roggen, wenn das Jahr gut war.' },
  mb_johannes: { ...nie, massiv: true, n: 'St. Johannes', cat: 'town', s: [6, 12], hp: 2400, d: 'Pfarrkirche der Stadt. Sie blieb stehen, als alles brannte. Der König stellt seine Büchsen hinein.' },
  mb_rathaus: { ...nie, massiv: true, n: 'Rathaus', cat: 'town', s: [5, 6], hp: 1500, d: 'Backstein, deshalb steht es noch.' },
  mb_brandstatt: { ...nie, n: 'Brandstätte', cat: 'town', s: [4, 4], hp: 160, walk: 'open', d: 'Gestern ein Haus. Du hast es anzünden lassen.' },
  // Was in den Höfen steht, seit die Stadt geräumt ist
  mb_wagen: { ...nie, cat: 'town', n: 'Wagen aus der Stadt', s: [3, 4], hp: 90, d: 'Obenauf das Bettzeug, darunter alles, was ein Haus hergibt.' },
  mb_vorrat: { ...nie, cat: 'town', n: 'Vorräte', s: [3, 3], hp: 90, d: 'Roggen, Käse, Butter. Der Keller ist voll, der Rest steht hier und wird bewacht.' },
  mb_lager: { ...nie, cat: 'town', n: 'Notlager', s: [4, 4], hp: 90, d: 'Leute aus der Stadt. Ihr Haus hat gestern noch gestanden.' },
  mb_pferch: { ...nie, cat: 'town', n: 'Pferch', s: [6, 5], hp: 120, d: 'Kühe, Schafe und Schweine aus den Dörfern ringsum, hereingetrieben in sechs Tagen.' },
  mb_bruecke: { ...nie, wasser: 1, n: 'Nogatbrücke', s: [30, 3], hp: 900, d: 'Holz auf Pfählen. Niclas Feyerabend hat vor fünf Jahren Eichen dafür gebracht.' },
  mb_pfaehle: { ...nie, wasser: 1, walk: 'open', n: 'Verkohlte Pfähle', s: [30, 3], hp: 9000, d: 'Was von der Nogatbrücke übrig ist.' },
};
