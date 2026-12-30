// Alle Stellschrauben der Simulation. 10 Ticks = 1 Sekunde bei einfacher Geschwindigkeit.
export const TPS = 10;                // Ticks je Sekunde
export const WEEK = 240;              // Ticks je Spielwoche (24 s)
export const MONTH = WEEK * 4;        // 96 s
export const SEASON = MONTH * 3;      // 4 min 48 s
export const YEAR = SEASON * 4;       // 19 min 12 s
export const SEASONS = ['Frühling', 'Sommer', 'Herbst', 'Winter'];
export const MONTHS = ['März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember', 'Januar', 'Februar'];
export const GROW = [1.0, 1.15, 1.0, 0.6];     // Wachstum je Jahreszeit
export const SPEEDS = [0, 0.5, 1, 2, 4];

export const TREE_GROW = 2400;        // Ticks vom Setzling bis zum faellbaren Baum
export const SLOT_CAP = 40;           // Stueck je Stapel auf dem Lagerplatz
export const SLOTS_PER_STOCK = 9;
export const BULK = ['wood', 'stone', 'iron', 'pitch'], BULK_KEEP = 3; // Massengut laesst ab dem zweiten Lagerplatz immer drei Stapel frei
export const FOOD_CAP = 240;          // je Kornspeicher, 40 je Speiseart
export const LUX_CAP = 60;            // je Hofkueche
export const ARMS_CAP = 60;           // je Ruestkammer (Summe aller Waffen)

// Rationen: Verbrauch je Kopf und Woche, Wirkung auf Beliebtheit
export const RATIONS = [
  { n: 'Keine', use: 0, p: -7 }, { n: 'Halbe', use: 0.125, p: -3 }, { n: 'Normale', use: 0.25, p: 0 }, { n: 'Reichliche', use: 0.375, p: 4 }, { n: 'Doppelte', use: 0.5, p: 7 },
];
export const VARIETY = [0, 0, 1, 3, 4, 5, 5];  // Wirkung nach Zahl der Speisearten: Die dritte ist meist die erste mit eigener Kette, ab fuenf ist der Tisch voll
// Abgaben: Gold je Kopf und Woche. Jede weitere Stufe ärgert um einen Punkt mehr als die vorige (1, 3, 6, 10, 15, 21), Geschenke freuen genauso (3, 6), und gar keine zu nehmen fällt immerhin auf
export const TAXES = [
  { n: 'Reiche Geschenke', g: -1.0, p: 6 }, { n: 'Geschenke', g: -0.5, p: 3 }, { n: 'Keine', g: 0, p: 1 }, { n: 'Milde', g: 0.5, p: -1 }, { n: 'Mäßige', g: 0.9, p: -3 },
  { n: 'Spürbare', g: 1.3, p: -6 }, { n: 'Hohe', g: 1.7, p: -10 }, { n: 'Drückende', g: 2.2, p: -15 }, { n: 'Wucher', g: 2.8, p: -21 },
];
// Regiment: von mild (-3) bis streng (+3). Beliebtheit, Arbeitstempo, Truppenschaden
export const REGIME = [
  { n: 'Gnädig', p: 4, work: 0.82, dmg: 1.08 }, { n: 'Mild', p: 2, work: 0.92, dmg: 1.04 }, { n: 'Nachsichtig', p: 1, work: 0.97, dmg: 1.02 }, { n: 'Ausgewogen', p: 0, work: 1, dmg: 1 },
  { n: 'Bestimmt', p: -1, work: 1.06, dmg: 0.98 }, { n: 'Streng', p: -3, work: 1.13, dmg: 0.96 }, { n: 'Eisern', p: -5, work: 1.2, dmg: 0.92 },
];
export const POP_START = 72;          // Start-Beliebtheit (0-100)
export const POP_TIP = 50;            // Kipppunkt: darunter wandern Leute ab
export const POP_RATE = 0.5;          // Anteil der Wochensumme, der wirklich ankommt
export const POP_MAXSTEP = 7;         // groesste Aenderung je Woche
export const KOEPFE = 500;            // so viele Leute samt Heer traegt die eigene Burg immer, auch wenn die Karte voll ist: 320 Mann und wer sie ernaehrt
export const IDLE_CAP = 28;           // so viele Unbeschaeftigte warten hoechstens am Burgfeuer
export const FAMILIE = 8;             // Je acht leere Betten kommt beim Zuzug einer mehr mit
export const FAMILIE_MAX = 8;         // aber hoechstens so viele auf einmal
export const zuzug = leer => Math.min(FAMILIE_MAX, Math.ceil(Math.max(0, leer) / FAMILIE)); // Koepfe je Ankunft. Gilt fuer die eigene Burg, bei den Gegnern kommt immer nur einer
export const warten = betten => Math.max(IDLE_CAP, Math.round(betten / 2)); // so viele Leute ohne Arbeit duldet die eigene Burg, bevor keine weiteren kommen
export const arrival = pop => Math.round(Math.max(120, 340 - (pop - 50) * 4.4)); // Ticks bis zum naechsten Zuzug
export const ALE_TIERS = [[0.95, 6], [0.7, 5], [0.45, 3], [0.2, 2], [0.01, 1]];  // Versorgungsgrad -> Punkte
export const INN_COVERS = 32;         // Menschen je Wirtshaus
export const WEIT = { wood: 42, farm: 45, craft: 42, herd: 70, fish: 45, hunt: 45, inn: 45, quarry: 30 }; // so viele Kacheln einfacher Weg zum Lager, und nur noch rund die Hälfte kommt an (gemessen). Dann sagt der Betrieb, dass er weit läuft
export const ALE_PER_HEAD = 0.055;    // Bier je Kopf und Woche
export const FAITH_TIERS = [[0.9, 5], [0.65, 4], [0.4, 3], [0.2, 2], [0.05, 1]]; // das Bauwerk (bonus.pop in buildings.js) zaehlt mehr als die Runde des Priesters
export const BLESS_TICKS = WEEK * 7;  // so lange haelt ein Segen
export const FAITH_WANTS = [[70, 'church', 'Kirche', -1], [150, 'minster', 'Münster', -3]]; // ab dieser Einwohnerzahl erwartet das Volk mehr; eine grosse Stadt nimmt es uebler
export const CROWD = 4;               // je 4 Obdachlose -1 Beliebtheit
export const CLAIMS = { from: 30, per: 15 }; // je 15 Einwohner ueber 30 wachsen die Ansprueche um 1 Punkt
// Schmutz und Verbrechen
export const WASTE_PER_HEAD = 0.02;  // Haufen je Kopf und Woche
export const WASTE_CAP = 6, RAT_CAP = 5, CRIME_CAP = 6;
export const KEHR = 3;                // Umkreis in Kacheln, den ein Grubenraeumer in einem Gang mitnimmt
export const KEHR_LEUTE = 60;         // fuer so viele Leute reicht einer (Faustregel fuer die Hinweise, geprueft in tests/eco.mjs)
export const RATTEN_JE_HAUFEN = 3;    // so viele Ratten ernaehrt ein Unrathaufen, die uebrigen ziehen ab, unter drei Haufen alle
export const SHUN = { t: 480, more: 3, r: 14 }; // Wird ein Arbeiter von Feinden getroffen, meiden alle seinen Betrieb: Ticks (bei Wiederholung bis more-fach), danach erst, wenn im Umkreis r kein Feind mehr steht
export const HOPE = { per: 6, max: 6 }; // unter dem Kipppunkt: +1 und je 6 Punkte Rueckstand +1 mehr, damit man sich wieder hocharbeiten kann
export const SORGE = { fall: 8, ruhe: 3, wieder: 10, vorher: 10, leute: 8 }; // Meldungen zur Stimmung (js/sim/rat.js): Warnung nach so vielen Punkten Fall, Wochen Ruhe danach, Wochen bis dasselbe noch einmal gemeldet wird, so viele Einwohner vor einem neuen Wunsch, ab so vielen Leuten überhaupt
export const RAT_PAUSE = [26, 7, 3, 2]; // Wochen Ruhe vor dem nächsten Rat, je nach Dringlichkeit 0 bis 3; derselbe Rat kommt erst nach der dreifachen Zeit wieder, danach jedes Mal doppelt so spät
export const CRIME_FROM = { people: 28, rank: 2 }; // vorher gibt es weder Diebe noch Wachstuben
export const CRIME_BASE = 0.0035;     // Chance je Kopf und Woche, vom rechten Weg abzukommen
export const FIRE_SPREAD = 0.012;     // Chance je Sekunde und Nachbar
// Ehre: fuenf Tugenden, je 0-100
export const VIRTUES = {
  milte: { n: 'Milte', d: 'Freigebigkeit: Festmähler, reichliche Rationen, Geschenke, Heiler und Badehaus.' },
  maze: { n: 'Mâze', d: 'Das rechte Maß: moderate Abgaben, abwechslungsreiche Kost, saubere Gassen.' },
  triuwe: { n: 'Triuwe', d: 'Treue: gesegnetes Volk, Messen, gehaltene Verträge, gelieferter Beistand.' },
  staete: { n: 'Staete', d: 'Beständigkeit: Burgpracht aus Mauern, Türmen und Zierrat, gewonnene Schlachten.' },
  zuht: { n: 'Zuht', d: 'Anstand: gerechte Richter, wenig Verbrechen, Turniere und Tänze.' },
};
export const HONOUR_PER_WEEK = 0.0065; // Ehre je Tugendpunkt und Woche (alle fuenf auf 100 = 3,25)
export const RANKS = [
  { m: 'Burgmann', f: 'Burgfrau', need: 0, d: 'Ein Anfang mit viel Gegend.' },
  { m: 'Burgvogt', f: 'Burgvögtin', need: 30, d: 'Schaltet frei: Hofküche, Spielmannsbühne, Blidenhaus.' },
  { m: 'Ritter', f: 'Edelfrau', need: 80, d: 'Schaltet frei: Kirche, Zunfthaus, Kemenate, Großes Torhaus, Rundturm.' },
  { m: 'Freiherr', f: 'Freifrau', need: 160, d: 'Schaltet frei: Turnierplatz, Stall mit Rittern, Kloster, Weinberg.' },
  { m: 'Graf', f: 'Gräfin', need: 280, d: 'Schaltet frei: Große Bastion, Standbilder.' },
  { m: 'Markgraf', f: 'Markgräfin', need: 440, d: 'Schaltet frei: Münster, Palastburg.' },
  { m: 'Herzog', f: 'Herzogin', need: 660, d: 'Alle Zünfte gewähren ihren Meisterbrief.' },
  { m: 'Fürst', f: 'Fürstin', need: 950, d: 'Trägt die Mauerkrone: hebt dauerhaft die Beliebtheit, stärkt alle Tugenden und vergrößert das abgabenfreie Burggefolge.' },
];
export const MAUERKRONE = { pop: 3, virt: 12, eventPop: 4, eventWeeks: 6, heerFrei: 20 };
// Stehendes Großheer im freien Spiel: großzügiges abgabenfreies Burggefolge, darüber moderater Tross und Heersold je Woche
export const HEER_UNTERHALT = { frei: 40, rang6: 10, kost: 0.1, sold: 0.4 };
export const HEER_KOST = HEER_UNTERHALT.kost;
export const HEER_SOLD = HEER_UNTERHALT.sold;
export const heerFrei = p => HEER_UNTERHALT.frei + ((p?.rank ?? 1) >= 6 ? HEER_UNTERHALT.rang6 : 0) + ((p?.rank ?? 1) >= 8 ? MAUERKRONE.heerFrei : 0);
// Zuenfte (Zunfthaus): kosten Ehre und Gold, wirken dauerhaft
export const GUILDS = {
  smiths: { n: 'Schmiede', cost: { honour: 25, gold: 200 }, d: 'Schmied und Plattner arbeiten 25 % schneller.' },
  masons: { n: 'Steinmetze', cost: { honour: 25, gold: 200 }, d: 'Mauern und Türme halten 25 % mehr aus und Steinbrüche fördern 20 % mehr.' },
  bakers: { n: 'Bäcker', cost: { honour: 20, gold: 150 }, d: 'Aus jedem Sack Mehl werden zwei Brote mehr.' },
  merchants: { n: 'Kaufleute', cost: { honour: 30, gold: 250 }, d: '15 % bessere Preise beim Kauf und Verkauf.' },
  carters: { n: 'Fuhrleute', cost: { honour: 20, gold: 150 }, d: 'Alle Träger gehen 12 % schneller, Ochsen laden das Doppelte.' },
  bowmen: { n: 'Schützen', cost: { honour: 30, gold: 250 }, d: 'Bogen und Armbrust schießen 2 Kacheln weiter.' },
  brewers: { n: 'Brauer', cost: { honour: 20, gold: 150 }, d: 'Ein Fass reicht für 30 % mehr Kehlen.' },
};
export const START = {
  poor: { n: 'Karg', gold: 300, goods: { wood: 60, stone: 20 }, food: { apple: 40 } },
  normal: { n: 'Ordentlich', gold: 1000, goods: { wood: 120, stone: 60 }, food: { apple: 50, bread: 30 } },
  rich: { n: 'Üppig', armoury: true, stocks: 2, gold: 4000, goods: { wood: 200, stone: 160, iron: 20, pitch: 20, wheat: 20, ale: 15 }, food: { apple: 80, bread: 80, cheese: 40 } },
};
// Deckung gegen Pfeile und Bolzen (1 = keine): Zinnen von unten beschossen, hinter der Schirmwand, hinter einer Mauer, im Wald
export const COVER = { merlon: 0.38, mantlet: 0.25, wall: 0.35, forest: 0.8 };
// Handwaffen gegen Bauwerke: Stein laesst Klingen kalt, Aexte moegen Holz und Tore. Geraet und Stollen zaehlen voll
export const HAND = { stone: 0.4, axeStone: 0.6, axeWood: 1.8, campSidearm: 2 };
export const STEIN = { wall: 0.6 }; // Wirkung von Blide, Mange und Widder auf eine Kachel Steinmauer: rund sechs Blidensteine bis zur Bresche, jeder Treffer ist als Stufe zu sehen. Türme, Tore und Holz bekommen die volle Wucht
export const MINE = { wall: 900, tower: 1300, other: 500 }; // Wucht eines einstuerzenden Stollens gegen Mauer, Turm und Tor, sonstige Bauten
export const ROUND = 0.8; // Rundtuerme lassen Geschosse abgleiten: dieser Anteil des Schadens bleibt
export const WALL_MAX = 1.5;          // groesste Hoehendifferenz zwischen begehbaren Mauerkronen
export const REFUND = 0.5, UNDO_TICKS = 200; // Abriss: halbe Kosten, innerhalb von 20 s volle
export const WATER_Y = -0.35;
// Trampelpfade (w.pfad, nur fürs Bild): So viel zählt ein Schritt auf eine Kachel, höchstens so tief wird sie. Alle `takt` Takte sinkt sie, aber nur mit der Wahrscheinlichkeit Tiefe durch `teiler`.
// Damit hält sich ein Weg bei rund 80 Tiefe je Übertritt und Spielminute: Geht dort jede Minute einer, liegt das Gras, bei zweien ist die Erde nackt. Verlassen ist er nach einer Viertelstunde zur Hälfte zugewachsen. wagen: Der Ochsenkarren drückt mit Hufen und Rädern tiefer, wo er einmal fuhr, stellt niemand mehr etwas hin, und nach der zweiten Fuhre räumt das Dorf ihm die Spur (WUCHS.neu und raeumt in dorfwuchs.js)
export const PFAD = { tritt: 4, wagen: 40, max: 250, takt: 97, teiler: 128 };
