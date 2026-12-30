// Die zehn Burgherren: Steckbrief, Wappen, Vorlieben und Stellschrauben der KI. Reihenfolge = Stärke. Reine Daten.
import { UNITS } from './units.js';
import { GOODS } from './goods.js';

// traits 0..1: build Baulust, eco Wirtschaft, aggro Angriffslust, siege Belagerungskunst, raid Störtrupps, defend Wachsamkeit, tax Griff in fremde Taschen,
//   feast Festfreude, wait Geduld (spät, dafür groß und zäh), trade Handel, faith Frömmigkeit, decor Zierrat
// army: Truppenmischungen als Gewichte: guard Mauerwache, harass Störtrupp, field Feldtrupp (Weiler, Räuber, Ausfall), assault Sturmheer
// siege: Mittel gegen eine Burg, liebstes zuerst: tor (Widder), leiter, ebenhoch, mange, blide, stollen, klettern, sturm, brand
// target: weak | near | strong | rich | law (wer sein Volk schindet)      craft: Werkstätten nach Vorliebe      keep: Anteil des Heeres, bei dem der Rückzug beginnt
// Gewohnheiten, an denen man ihn aus der Spielkamera erkennt (js/sim/ai-wesen.js, ai-eco.js):
//   gefolge   Leute, mit denen er ins Tal kommt (Stufe 2). Er zahlt sie aus der eigenen Startkasse
//   masse     so groß wird sein Heer gegen das Übliche: wenige Gute oder viele Schlechte      aufgebot  so viel mehr Volk zieht er dafür von den Feldern ab
//   sold      [höchster Anteil der Söldner am Heer, welche er nimmt, wenn das eigene Volk nicht reicht]
//   spart     wartet lieber auf die gute Rüstung, als in der Not irgendwen zu nehmen
//   schirm    Schirmwände, die sein Heer auch auf Stufe 2 mitbringt      zeit: 'winter' marschiert nur im Winter, 'monat' nur zu Monatsbeginn
//   straft    Gewichte, mit denen er über den Nachbarn urteilt (Abgaben, Rationen, Regiment, Stimmung): Der Schinder bekommt bis zu eile Jahre früher Besuch, der Milde bis zu nachsicht Jahre später
//   anfang    seine ersten Bauten, der Reihe nach      tisch: höchste Ration      lust: Beliebtheit, die ihm genügt, sobald seine Burg halb voll ist      gibt: was er verschenkt, [Ware, Menge]      trotzdem: schenkt auch einem Feind, einmal, bevor er kommt
const L = (o) => ({ sex: 'm', regime: 3, castles: [], ...o, traits: { build: 0.5, eco: 0.5, aggro: 0.5, siege: 0.5, raid: 0.3, defend: 0.5, tax: 0.5, feast: 0.2, wait: 0.5, trade: 0.4, faith: 0.5, decor: 0.4, ...o.traits } });

export const LORDS = {
  meinloh: L({
    n: 'Meinloh von Lautenbruck', kurz: 'Meinloh', titel: 'Ritter', bei: 'der Ruhmredige', seat: 'Lautenbruck', color: 2, tier: 1,
    motto: 'Herr Meinloh reitet, Herr Meinloh ficht, und wer ihn kennt, vergisst ihn nicht.', vice: 'Eitelkeit',
    d: 'Dichtet über sich selbst, in der dritten Person und ohne Gnade. Seine Burg ist frisch verputzt und dünnwandig, sein Banner größer als sein Vorrat.',
    tip: 'Er greift am liebsten das stärkste Tor an, weil es besser aussieht. Spießknechte dahinter stellen und zuhören.',
    arms: { div: 'plain', a: '#2e6a39', b: '#d8a421', charge: 'heron', c: '#d8a421' },
    traits: { build: 0.45, eco: 0.35, aggro: 0.95, siege: 0.3, raid: 0.35, defend: 0.3, tax: 0.4, feast: 0.9, wait: 0.1, trade: 0.3, faith: 0.4, decor: 1 },
    pop: 88, target: 'strong', keep: 0.5, siege: ['tor', 'sturm', 'leiter'], craft: ['smith', 'bowyer', 'armourer', 'shafter'], love: ['bannerpole', 'garden', 'maypole', 'shrine'], guilds: ['smiths', 'merchants'],
    army: { guard: { archer: 5, spearman: 1 }, harass: { maceman: 3, archer: 2 }, field: { maceman: 4, archer: 3, knight: 2 }, assault: { maceman: 7, knight: 6, swordsman: 1.5, archer: 1.5, banner: 0.6 } },
    gefolge: { knight: 3 }, masse: 0.75, spart: 1, sold: [0.15, { axeman: 1 }], tisch: 4, lust: 86, gibt: ['ale', 6],
    anfang: ['woodcutter', 'bannerpole', 'orchard', 'house', 'market', 'hunter', 'woodcutter', 'garden', 'cabbage', 'quarry', 'oxpost', 'kitchen'],
    castles: ['meinloh-a', 'meinloh-b', 'meinloh-c'],
  }),
  zwiesel: L({
    n: 'Hartnid und Hadmar von Zwieselburg', kurz: 'Die Zwieselbrüder', titel: 'Die Brüder', bei: 'die Uneinigen', seat: 'Zwieselburg', color: 10, tier: 2, two: 1,
    motto: '„Im Morgengrauen!“ – „Am Abend.“ – „Im Morgengrauen, sagte ich!“', vice: 'Zwietracht',
    d: 'Zwei Brüder, eine Burg, zwei Türme und keine gemeinsame Mahlzeit seit elf Jahren. Sie greifen getrennt an und geben einander getrennt die Schuld.',
    tip: 'Meist kommen zwei Haufen, selten gleichzeitig. Wer den ersten schlägt, erlebt oft, wie der zweite umkehrt. Gefährlich wird es, wenn sie sich ausnahmsweise einig sind.',
    arms: { div: 'pale', a: '#bf6468', b: '#e9e6de', charge: 'tower', c: '#1d1a19' },
    traits: { build: 0.5, eco: 0.45, aggro: 0.75, siege: 0.45, raid: 0.5, defend: 0.45, tax: 0.4, feast: 0.35, wait: 0.25, trade: 0.4, faith: 0.35, decor: 0.3 },
    pop: 96, target: 'near', keep: 0.42, siege: ['leiter', 'tor', 'sturm', 'mange'], craft: ['bowyer', 'shafter', 'smith', 'tanner'], love: ['maypole', 'shrine'], guilds: ['smiths', 'carters'],
    army: { guard: { archer: 5, xbowman: 1, spearman: 1 }, harass: { archer: 3, maceman: 3, lightcav: 1 }, field: { spearman: 3, archer: 4, maceman: 3, lightcav: 1 }, assault: { maceman: 7, archer: 6, spearman: 4, axeman: 1, lightcav: 1.5 } },
    gefolge: { maceman: 2, archer: 2 }, masse: 1.1, sold: [0.2, { axeman: 2, javelin: 1 }], tisch: 3, lust: 80, gibt: ['wheat', 12],
    anfang: ['woodcutter', 'woodcutter', 'house', 'house', 'cabbage', 'cabbage', 'market', 'hunter', 'hunter', 'quarry', 'oxpost'],
    castles: ['zwiesel-a', 'zwiesel-b', 'zwiesel-c'],
  }),
  ortlieb: L({
    n: 'Ortlieb von Kargenstein', kurz: 'Ortlieb', titel: 'Vogt', bei: 'der Zinszähler', seat: 'Kargenstein', color: 7, tier: 3,
    motto: 'Achtzehn Pfennig Wegzoll, zwei für den Staub. Quittung folgt.', vice: 'Geiz',
    d: 'Führt Buch über jeden Nagel und über jeden, der einen Nagel schuldet. Seine Lager sind voll, seine Mauern geflickt, seine Söldner auf Zeit.',
    tip: 'Er rechnet mit. Wird ein Angriff teurer als die Beute, zieht er ab und schreibt die Leitern ab.',
    arms: { div: 'plain', a: '#1d1a19', b: '#d8a421', charge: 'key', c: '#d8a421' },
    traits: { build: 0.4, eco: 0.9, aggro: 0.35, siege: 0.45, raid: 0.25, defend: 0.5, tax: 1, feast: 0.05, wait: 0.4, trade: 1, faith: 0.2, decor: 0.05 },
    pop: 112, target: 'rich', keep: 0.6, siege: ['mange', 'sturm', 'leiter', 'tor'], craft: ['bowyer', 'smith', 'chandler', 'tanner'], love: ['shrine'], guilds: ['merchants', 'masons', 'carters'], merc: 1,
    army: { guard: { archer: 5, xbowman: 2 }, harass: { javelin: 3, axeman: 2, lightcav: 1 }, field: { javelin: 3, axeman: 3, archer: 3, lightcav: 1.5 }, assault: { axeman: 8, javelin: 6, ranger: 3, lightcav: 2, maceman: 2, archer: 2, medic: 0.5 } },
    gefolge: { axeman: 2, javelin: 1 }, masse: 1.35, sold: [0.85, {}], tisch: 2, lust: 66, gibt: ['wheat', 10],
    anfang: ['market', 'woodcutter', 'cabbage', 'stock', 'woodcutter', 'quarry', 'oxpost', 'orchard', 'house', 'dairy'],
    castles: ['ortlieb-a', 'ortlieb-b', 'ortlieb-c'],
  }),
  hiltrud: L({
    n: 'Hiltrud von der Kohlstatt', kurz: 'Hiltrud', titel: 'Frau', bei: 'die Kohlgräfin', seat: 'Kohlstatt', sex: 'f', color: 6, tier: 4,
    motto: 'Wer Holz stiehlt, lernt Feuer.', vice: 'Rachsucht',
    d: 'Schirmt die Köhler im Wald und vergisst nichts, vor allem nicht, wer Brennholz geschlagen hat. Ihre Burg ist aus Holz, ihre Antworten auch.',
    tip: 'Sie zündet an, was einzeln steht, und ist weg, ehe man die Stiefel anhat. Brunnen bauen, Höfe bewachen.',
    arms: { div: 'plain', a: '#94602a', b: '#1d1a19', charge: 'coal', c: '#1d1a19' },
    traits: { build: 0.4, eco: 0.5, aggro: 0.8, siege: 0.15, raid: 1, defend: 0.45, tax: 0.25, feast: 0.3, wait: 0.35, trade: 0.4, faith: 0.15, decor: 0.2 },
    pop: 104, target: 'near', keep: 0.5, siege: ['klettern', 'sturm', 'leiter', 'brand'], craft: ['bowyer', 'tanner', 'smith', 'shafter'], love: ['maypole'], guilds: ['bowmen', 'carters'], merc: 1, wood: 1,
    army: { guard: { archer: 6, ranger: 1 }, harass: { firebug: 3, ranger: 3, axeman: 1, lightcav: 1.5 }, field: { ranger: 3, archer: 4, axeman: 3, lightcav: 1.5 }, assault: { axeman: 6, ranger: 6, archer: 4, lightcav: 2, maceman: 2, climber: 2, firebug: 1 } },
    gefolge: { ranger: 3 }, masse: 0.95, sold: [0.75, {}], tisch: 3, lust: 82, gibt: ['wood', 30],
    anfang: ['woodcutter', 'woodcutter', 'woodcutter', 'hunter', 'house', 'market', 'forester', 'cabbage', 'hunter', 'maypole', 'house'],
    castles: ['hiltrud-a', 'hiltrud-b', 'hiltrud-c'],
  }),
  adelheid: L({
    n: 'Adelheid von Labenau', kurz: 'Adelheid', titel: 'Herrin', bei: 'die Milde', seat: 'Labenau', sex: 'f', color: 3, tier: 5, regime: 1,
    motto: 'Eure Leute hatten Hunger. Jetzt sind es meine Leute.', vice: 'Güte als Waffe',
    d: 'Füttert, heilt und tröstet, bis das halbe Tal bei ihr wohnt. Dann schickt sie das halbe Tal vorbei, um nachzusehen, ob bei Euch alles in Ordnung ist.',
    tip: 'Ihr Heer ist riesig und schlecht gerüstet. Schwertknechte und Pechkessel wirken Wunder.',
    arms: { div: 'chief', a: '#d8a421', b: '#1f4f8f', charge: 'rose', c: '#a5231f' },
    traits: { build: 0.5, eco: 0.85, aggro: 0.3, siege: 0.35, raid: 0.1, defend: 0.6, tax: 0.05, feast: 0.75, wait: 0.95, trade: 0.5, faith: 0.9, decor: 0.9 },
    pop: 150, target: 'law', keep: 0.28, siege: ['leiter', 'mange', 'sturm', 'tor'], craft: ['bowyer', 'shafter', 'shafter', 'tanner'], love: ['garden', 'pond', 'garden', 'shrine', 'fountain'], guilds: ['bakers', 'brewers', 'masons'], merc: 1,
    army: { guard: { archer: 6, spearman: 2 }, harass: { spearman: 4, archer: 3 }, field: { spearman: 5, archer: 5, medic: 0.6 }, assault: { spearman: 9, militia: 9, archer: 4, maceman: 2, medic: 1.2, monk: 2 } },
    gefolge: { spearman: 4, militia: 4 }, masse: 2.6, aufgebot: 1.5, sold: [0.05, {}], tisch: 4, lust: 97, gibt: ['bread', 24], trotzdem: 1, straft: { ration: 5, pop: 4, tax: 1 }, nachsicht: 0.3, eile: 0.1,
    anfang: ['house', 'cabbage', 'orchard', 'woodcutter', 'garden', 'house', 'market', 'cabbage', 'woodcutter', 'chapel', 'dairy'],
    castles: ['adelheid-a', 'adelheid-b', 'adelheid-c'],
  }),
  richenza: L({
    n: 'Richenza Siederin', kurz: 'Richenza', titel: 'Frau', bei: 'die Salzfrau', seat: 'Salzau', sex: 'f', color: 5, tier: 6,
    motto: 'Ein guter Vertrag, Herr. Lest ruhig auch die Rückseite.', vice: 'Berechnung',
    d: 'Bürgerlich, reicher als jeder Graf im Firngau und höflich, solange es sich lohnt. Was sie nicht kaufen kann, mietet sie.',
    tip: 'Ihre Armbrüste hinter Schirmwänden kosten Nerven. Schnell heran oder gar nicht.',
    arms: { div: 'plain', a: '#e9e6de', b: '#1d1a19', charge: 'salt', c: '#1d1a19' },
    traits: { build: 0.65, eco: 1, aggro: 0.4, siege: 0.55, raid: 0.3, defend: 0.7, tax: 0.55, feast: 0.4, wait: 0.84, trade: 1, faith: 0.4, decor: 0.5 },
    pop: 140, target: 'rich', keep: 0.5, siege: ['mange', 'ebenhoch', 'sturm', 'leiter'], craft: ['bowyer', 'tanner', 'smith', 'chandler'], love: ['fountain', 'shrine', 'garden'], guilds: ['merchants', 'bowmen', 'carters'], merc: 1, xbow: 1,
    army: { guard: { xbowman: 5, pavisier: 2, archer: 2 }, harass: { xbowman: 3, axeman: 2 }, field: { xbowman: 4, pavisier: 2, pikeman: 3, axeman: 2 }, assault: { xbowman: 10, pavisier: 4, pikeman: 4, axeman: 4, maceman: 1, medic: 0.6, banner: 0.6 } },
    gefolge: { xbowman: 3 }, masse: 0.85, sold: [0.4, { axeman: 3, javelin: 1 }], schirm: 2, tisch: 3, lust: 78, gibt: ['meat', 20],
    anfang: ['market', 'woodcutter', 'orchard', 'house', 'woodcutter', 'dairy', 'bowyer', 'cabbage', 'quarry', 'oxpost', 'house'],
    castles: ['richenza-a', 'richenza-b', 'richenza-c'],
  }),
  volkmar: L({
    n: 'Volkmar von Lotrecht', kurz: 'Volkmar', titel: 'Landvogt', bei: 'der Buchstabe', seat: 'Lotrecht', color: 4, tier: 7, regime: 4,
    motto: 'Erstens: Ihr habt gefehlt. Zweitens: Ihr wusstet es. Drittens: Ich komme.', vice: 'Starrsinn',
    d: 'Kennt das Landrecht auswendig, auch die gestrichenen Teile. Burg, Hof und Heer sind im rechten Winkel angelegt, seine Nachsicht ebenfalls.',
    tip: 'Er straft, wer sein Volk schindet. Milde Abgaben halten ihn lange fern.',
    arms: { div: 'plain', a: '#7a5488', b: '#e9e6de', charge: 'sword', c: '#e9e6de' },
    traits: { build: 0.75, eco: 0.7, aggro: 0.55, siege: 0.65, raid: 0.2, defend: 0.8, tax: 0.36, feast: 0.1, wait: 0.55, trade: 0.5, faith: 0.7, decor: 0.3 },
    pop: 136, target: 'law', keep: 0.38, siege: ['tor', 'mange', 'ebenhoch', 'leiter', 'sturm'], craft: ['shafter', 'bowyer', 'armourer', 'tanner', 'smith'], love: ['shrine', 'statue'], guilds: ['masons', 'bowmen', 'smiths'], xbow: 1, pike: 1,
    army: { guard: { xbowman: 4, archer: 3, pikeman: 1, halberdier: 1 }, harass: { xbowman: 3, pikeman: 3 }, field: { pikeman: 4, halberdier: 2, xbowman: 4, spearman: 2 }, assault: { pikeman: 7, halberdier: 3, xbowman: 9, swordsman: 3, banner: 0.6 } },
    gefolge: { pikeman: 2, xbowman: 1 }, masse: 0.75, spart: 1, sold: [0, {}], tisch: 2, lust: 74, zeit: 'monat', straft: { tax: 5, regime: 2, ration: 2, pop: 1 }, nachsicht: 0.85, eile: 0.34, gibt: ['wood', 24],
    anfang: ['woodcutter', 'market', 'cabbage', 'house', 'quarry', 'oxpost', 'chapel', 'woodcutter', 'orchard', 'dairy', 'house'],
    castles: ['volkmar-a', 'volkmar-b', 'volkmar-c'],
  }),
  gerwig: L({
    n: 'Gerwig von Quaderau', kurz: 'Gerwig', titel: 'Herr', bei: 'der Mauernarr', seat: 'Quaderau', color: 1, tier: 8,
    motto: 'Zwei Finger aus dem Lot. Das schmerzt mich mehr als Euch.', vice: 'Vollendungswahn',
    d: 'Wohnt seit zwanzig Jahren auf einer Baustelle und nennt es Burg. Begutachtet fremde Mauern erst mit dem Lot und dann mit der Blide.',
    tip: 'Seine Steine fliegen weiter als jeder Pfeil. Die Bliden müssen brennen, ehe sie sich einschießen.',
    arms: { div: 'plain', a: '#a5231f', b: '#e9e6de', charge: 'trowel', c: '#e9e6de' },
    traits: { build: 1, eco: 0.7, aggro: 0.4, siege: 0.9, raid: 0.1, defend: 0.95, tax: 0.5, feast: 0.1, wait: 0.87, trade: 0.5, faith: 0.5, decor: 0.3 },
    pop: 140, target: 'strong', keep: 0.4, siege: ['blide', 'mange', 'sturm', 'tor'], craft: ['smith', 'armourer', 'bowyer', 'shafter'], love: ['statue', 'shrine', 'fountain'], guilds: ['masons', 'smiths', 'carters'],
    army: { guard: { archer: 5, xbowman: 3, pikeman: 1 }, harass: { swordsman: 3, maceman: 3, archer: 1 }, field: { swordsman: 3, archer: 4, pikeman: 2, halberdier: 1.5 }, assault: { swordsman: 10, pikeman: 4, halberdier: 2.5, maceman: 3, archer: 1, banner: 0.6 } },
    gefolge: { swordsman: 2 }, masse: 1, spart: 1, sold: [0.1, { axeman: 1 }], tisch: 3, lust: 87, gibt: ['stone', 24],
    anfang: ['quarry', 'woodcutter', 'oxpost', 'market', 'woodcutter', 'cabbage', 'house', 'orchard', 'quarry', 'dairy'],
    castles: ['gerwig-a', 'gerwig-b', 'gerwig-c'],
  }),
  eberwin: L({
    n: 'Eberwin von Erzwang', kurz: 'Eberwin', titel: 'Bergmeister', bei: 'der Klopfer', seat: 'Erzwang', color: 8, tier: 9,
    motto: 'Hört Ihr etwas? Nein? Gut.', vice: 'Verbissenheit',
    d: 'Ein geadelter Bergmann, der das Tageslicht für eine vorübergehende Erscheinung hält. Redet wenig, klopft viel und kommt gern von unten.',
    tip: 'Seine Stollen scheitern an Wassergräben. Wer keinen hat, sollte mit Besuch im Keller rechnen.',
    arms: { div: 'plain', a: '#2f7f74', b: '#d8a421', charge: 'hammer', c: '#d8a421' },
    traits: { build: 0.7, eco: 0.65, aggro: 0.6, siege: 1, raid: 0.35, defend: 0.7, tax: 0.5, feast: 0.15, wait: 0.5, trade: 0.55, faith: 0.4, decor: 0.1 },
    pop: 144, target: 'weak', keep: 0.32, siege: ['stollen', 'mange', 'ebenhoch', 'sturm'], craft: ['smith', 'armourer', 'smith', 'bowyer', 'tanner'], love: ['shrine'], guilds: ['smiths', 'masons', 'merchants'], iron: 1,
    army: { guard: { archer: 5, xbowman: 3, maceman: 1 }, harass: { maceman: 5, archer: 1 }, field: { maceman: 5, archer: 4 }, assault: { maceman: 12, swordsman: 4, banner: 0.6 } },
    gefolge: { maceman: 3 }, masse: 1.5, aufgebot: 1.2, spart: 1, sold: [0.1, { axeman: 1 }], tisch: 3, lust: 86, gibt: ['iron', 6],
    anfang: ['woodcutter', 'quarry', 'market', 'ironmine', 'oxpost', 'cabbage', 'house', 'woodcutter', 'orchard', 'house'],
    castles: ['eberwin-a', 'eberwin-b', 'eberwin-c'],
  }),
  irmhild: L({
    n: 'Irmhild von Firnegg', kurz: 'Irmhild', titel: 'Gräfin', bei: 'die Geduldige', seat: 'Firnegg', sex: 'f', color: 9, tier: 10,
    motto: 'Der Schnee hat es nicht eilig. Ich auch nicht.', vice: 'Kälte',
    d: 'Wartet, bis der Weiher trägt und die Vorräte des Gegners knapp sind. Dann steht sie mit allem vor dem Tor, was sich ziehen, schieben oder schleudern lässt.',
    tip: 'Sie kommt am liebsten im Winter und bleibt. Vorräte anlegen und den ersten Ring brechen, solange er dünn ist.',
    arms: { div: 'chevron', a: '#8fb0c6', b: '#1f4f8f', charge: 'star', c: '#e9e6de' },
    traits: { build: 0.8, eco: 0.75, aggro: 0.55, siege: 1, raid: 0.4, defend: 0.9, tax: 0.4, feast: 0.3, wait: 1, trade: 0.6, faith: 0.6, decor: 0.5 },
    pop: 156, target: 'weak', keep: 0.25, siege: ['ebenhoch', 'blide', 'mange', 'leiter', 'stollen', 'sturm'], craft: ['smith', 'armourer', 'bowyer', 'tanner', 'shafter'], love: ['fountain', 'shrine', 'statue'], guilds: ['masons', 'bowmen', 'smiths', 'merchants'], xbow: 1,
    army: { guard: { xbowman: 4, pavisier: 1.5, archer: 4, pikeman: 1 }, harass: { swordsman: 2, xbowman: 3 }, field: { swordsman: 3, xbowman: 4, pavisier: 1.5, pikeman: 2 }, assault: { swordsman: 10, xbowman: 8, pavisier: 3, pikeman: 4, maceman: 1, medic: 0.6, banner: 0.6 } },
    gefolge: { swordsman: 1, xbowman: 2 }, masse: 1.3, aufgebot: 1.15, spart: 1, sold: [0.1, { ranger: 1 }], schirm: 1, tisch: 3, lust: 88, zeit: 'winter', gibt: ['candle', 6], trotzdem: 1,
    anfang: ['woodcutter', 'granary', 'cabbage', 'market', 'woodcutter', 'orchard', 'dairy', 'house', 'cabbage', 'quarry', 'oxpost'],
    castles: ['irmhild-a', 'irmhild-b', 'irmhild-c'],
  }),
};
export const LORD_IDS = Object.keys(LORDS);

// Wer wen nicht leiden kann (Aufschlag bei der Zielwahl) und wer wen schont
export const GRUDGE = { gerwig: { eberwin: 1.5 }, eberwin: { gerwig: 1.5 }, volkmar: { ortlieb: 1.6 }, adelheid: { hiltrud: 0.6, ortlieb: 1.3 }, hiltrud: { richenza: 1.3, adelheid: 0.5 }, richenza: { ortlieb: 1.3 }, irmhild: { gerwig: 1.2 } };

// Schwierigkeit: sichtbare Aufschläge (income, gold, goods) und Können (pace Aufrufe je Bauentscheidung, react Aufrufe bis zur Gegenwehr, pop/army Größe, men Leute unter Waffen höchstens, solange ein Mensch unter den Feinden ist (Wachen eingerechnet, Rüstmeister für einen Feldzug kommen dazu), skill Truppenmischung und Taktik)
// raid/siege: frühester Tick für den ersten Störtrupp und die erste Belagerung, gap: Pause zwischen Belagerungen
export const AI_LEVELS = [null,
  { n: 'Gemächlich', d: 'Baut bedächtig, zahlt weniger Sold und greift spät und mit kleinen Haufen an.', income: 0.8, gold: 0.8, pace: 5, react: 6, pop: 0.6, army: 0.5, men: 45, skill: 0.25, raid: 9000, siege: 15500, gap: 6200 },
  { n: 'Rechtschaffen', d: 'Spielt nach denselben Regeln wie du, nur ohne Mittagsschlaf.', income: 1, gold: 1, pace: 3, react: 4, pop: 0.8, army: 0.75, men: 65, skill: 0.55, raid: 6800, siege: 11800, gap: 5000 },
  { n: 'Gewieft', d: 'Wirtschaftet zügig, 25 % mehr Einnahmen, größere Heere und passendes Gerät.', income: 1.25, gold: 1.4, pace: 1, react: 2, pop: 1, army: 1, men: 90, skill: 0.85, raid: 5400, siege: 9400, gap: 4200 },
  { n: 'Unerbittlich', d: 'Verschenkt keinen Tag: 45 % mehr Einnahmen, doppeltes Startgold und Belagerungen aus dem Lehrbuch.', income: 1.45, gold: 2, pace: 1, react: 1, pop: 1.15, army: 1.4, men: 130, skill: 1, raid: 4400, siege: 8000, gap: 3500 },
];

// Das Gefolge: je Stufe etwas kleiner oder größer, bezahlt aus der Startkasse. Reicht sie nicht, kommt er allein
const GEFOLGE = [0, 0.67, 1, 1.34, 1.67], preis = t => UNITS[t].gold + Object.keys(UNITS[t].kit).reduce((s, g) => s + GOODS[g].buy, 0); // die Pferde sind seine eigenen
const zahlbar = (T, kasse) => { const k = Object.entries(T).reduce((s, [t, n]) => s + n * preis(t), 0); return k && k <= kasse * 0.62 ? { troops: T, gold: Math.round(kasse - k) } : { gold: kasse }; };
export function gefolge(lord, lvl, kasse) { const T = {}; for (const [t, n] of Object.entries(LORDS[lord]?.gefolge || {})) T[t] = Math.max(1, Math.round(n * (GEFOLGE[lvl] || 1))); return zahlbar(T, kasse); }
// Dasselbe für den Spieler im Gefecht: genug für ein Fähnlein, zum selben Preis, nach derselben Regel. Sonst stand er in den ersten Minuten als Einziger ohne einen Mann da
export const EIGENES_GEFOLGE = { spearman: 8 };
export const eigenesGefolge = kasse => { const G = zahlbar({ ...EIGENES_GEFOLGE }, kasse); return G.troops ? { ...G, faehnlein: 1 } : G; }; // faehnlein: Es steht vom ersten Augenblick an als Fähnlein da, mit Banner und Karte

// Spieler-Eintrag für World({ players: […] }): Name, Farbe, Wappen und sichtbare Aufschläge der Stufe
export function aiPlayer(lord, lvl = 2, o = {}) {
  const l = LORDS[lord] || LORDS.meinloh, v = AI_LEVELS[lvl] || AI_LEVELS[2], base = { poor: 300, rich: 4000 }[o.preset] ?? 1000;
  return { name: `${l.titel} ${l.n}`, sex: l.sex, lord, color: l.color, arms: l.arms, preset: 'normal', income: v.income, ...(o.troops || o.gold !== undefined ? { gold: Math.round(base * v.gold) } : gefolge(lord, lvl, Math.round(base * v.gold))), ...o, ai: { lord, lvl, ...(o.castle ? { castle: o.castle } : {}) } };
}
