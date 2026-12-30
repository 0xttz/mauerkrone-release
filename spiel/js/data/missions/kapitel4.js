// Kapitel IV, Die Krone: ein Artikel zu viel, der Winter vor Marktbrugg und der Weg hinauf nach Firnegg.
import { R, Z, B, U, sag, welle, flagge, neu, um, wenn, alle, eins, gesetzt, sofern, weg, rest, tor, ich, herr, statist, wo, zeit } from './kit.js';
import { FESTE, GRABEN, STADT } from './burgen.js';
import { WENDE, WORT, FUENF, FEE_GOAL, ruht, ohneMechthild } from './wendepunkte.js'; // Entscheidungen und ihre Folgen

const HEERLAGER = [120, 192];                                         // Irmhilds Winterlager vor Marktbrugg (Hauptburg 120,114)
const HOF = [['near', 'house', -14, 12, 2], ['near', 'house', 10, 12, 2], ['near', 'inn', -17, -14, 1], ['near', 'woodcutter', -34, -10, 2], ['near', 'orchard', 32, -8, 2], ['near', 'wheat', 34, 8, 1], ['near', 'mill', 14, -2, 1], ['near', 'bakery', 14, 3, 1]];
const hilfe = (who, units, x, z) => ({ a: 'wave', who, units, x, z, tgt: 1, quiet: 1, fest: 1 }); // alte Gegner kommen als Freunde

export const KAPITEL4 = [
  {
    id: 'm12', n: 'Der Buchstabe des Gesetzes', buch: 'buch-firngau', ort: 'lotrecht', kind: 'story', sub: 'Lotrecht, Sommer 1254: fünf Artikel oder ein Landvogt',
    intro: [
      R('volkmar', 'Ihr wollt den Landfrieden wahren? Dann klären wir zuerst, mit welchem Recht Ihr auf Zinnwart sitzt. Das Siegel an der Schenkung hängt schief. Fünf Artikel sind zu erfüllen. Die Frist läuft seit gestern.', 'neutral'),
      R(B, 'Schief? Es hängt nicht schief. Es hing … Ich habe den Brief ja nur geöffnet. Damals. Können wir bitte einfach seine Artikel erfüllen? Alle? Schnell?', 'besorgt'),
      R('vater', 'Lotrecht heißt die Burg, und lotrecht ist sie. Ich habe nachgemessen und nichts gefunden. Das war kein guter Tag.'),
      R('spieler', 'Als uns in Hofstatt kein Recht mehr blieb, hat diese Feder uns ein Dach verschafft. Prüft die Artikel, Landvogt – unsere Steine sprechen für sich.'),
    ],
    outro: WORT.m12,
    map: { gen: { name: 'Lotrecht', size: 224, seed: 38, template: 'furt', players: 2, season: 1, wild: 0.4, rich: 0.65, woods: 0.5, only: true, ops: [
      { op: 'start', i: 0, x: 68, z: 156 }, { op: 'start', i: 1, x: 170, z: 68 }, { op: 'flat', x: 68, z: 156, r: 32 }, ...tor(5, 174), ...tor(218, 48),
      { op: 'site', x: 68, z: 88, good: 'wax', n: 4, name: 'Seligenwang' }, { op: 'site', x: 156, z: 166, good: 'wool', n: 8, name: 'Lodenried' }, { op: 'site', x: 112, z: 112, good: 'stone', n: 14, name: 'Kienreut' }, { op: 'herd', x: 32, z: 118, n: 6 },
      { op: 'road', pts: [[6, 174], [32, 170]] }, { op: 'road', pts: [[102, 126], [118, 110], [136, 90], [153, 70]] }, { op: 'road', pts: [[186, 62], [217, 48]] }, { op: 'road', pts: [[68, 122], [68, 90]] }, { op: 'road', pts: [[102, 156], [132, 162], [154, 164]] }] } },
    players: [ich({ preset: 'rich', gold: 1100, goods: { wood: 320, stone: 200, iron: 10, pitch: 16, ale: 10, wheat: 20, wax: 8, bow: 8, xbow: 6, spear: 8, sword: 4, mail: 6, leather: 8 }, food: { apple: 90, bread: 120, cheese: 60 }, people: 50, rank: 6, maxRank: 6, troops: { archer: 10, xbowman: 6, pikeman: 6, maceman: 6 } }),
      herr('volkmar', 2, { start: 1, team: 1, castle: 'volkmar-b', people: 44, troops: { xbowman: 6, spearman: 6 } })],
    prep: [{ pl: 1, castle: 'volkmar-b', phase: 5 }, { pl: 1, x: 126, z: 100, steps: [['streife', 'pikeman', 3, [[-14, 16], [10, -10]]], ['streife', 'halberdier', 2, [[-10, 12], [14, -6]]]] }, { pl: 0, steps: [...FESTE, ...GRABEN, ...HOF, ['near', 'shrine', 22, -26, 1]] }],
    opt: { peace: wo(34), start: zeit(4, 1) }, hard: { opt: { peace: wo(52.4) } }, // auch auf „schwer“ (Schonzeit mal 0,65) haelt Volkmar seine eigene Frist ein
    goals: [
      Z('pop', 'Artikel eins: vier Wochen lang mindestens 78 Stimmungspunkte', { n: 78, hold: wo(4), hint: 'Milde Abgaben, reichlich zu essen, volle Krüge. Volkmar misst mit dem Lineal.', do: [flagge('a1')] }),
      Z('cov', 'Artikel zwei: siebzig von hundert Menschen gesegnet', { w: 'faith', n: 70, once: 1, hint: 'Eine Kirche und eine Kapelle, mitten unter den Leuten.', do: [flagge('a2')] }),
      Z('build', 'Artikel drei: eine Kirche', { b: ['church', 'minster'], n: 1, do: [flagge('a3')] }),
      Z('build', 'Artikel vier, Absatz a: ein Gericht', { b: 'court', n: 1, hint: 'Es macht aus Dieben wieder Nachbarn. Manchmal dauert das.', do: [flagge('a4a')] }),
      Z('build', 'Artikel vier, Absatz b: eine Wachstube', { b: 'guardhouse', n: 1, hint: 'Ohne Wachstube kommt niemand vor das Gericht, außer freiwillig.', do: [flagge('a4b')] }),
      // erst pruefen, dann kassieren: sonst waere die Gebuehr mit voller Truhe (leicht) schon am ersten Tag erledigt
      { ...FUENF.bed(1200), ...FEE_GOAL, once: 1, do: sofern(FUENF.frei, { a: 'gold', n: -700 }, sag('volkmar', 'Siebenhundert. Der Rest war zum Zeigen. Quittung folgt in dreifacher Ausfertigung.')) },
    ],
    trig: [
      um(0, sag(B, 'Vierunddreißig Wochen. Artikel eins, Artikel zwei, ich habe schon angefangen zu schwitzen. Das ist die Wärme. Es ist Sommer.')),
      um(4.5, sag(B, 'Kapelle, Gericht, Wachstube, Kirche. Die Kirche frisst Stein wie andere Leute Suppe. Ich würde mit dem Steinbruch anfangen, aber mich fragt er ja nicht. Euch frage ich.')),
      um(10, sag('volkmar', 'Zwischenbescheid: Es fehlt noch einiges. Welches, steht in der Anlage. Die Anlage fehlt ebenfalls.')),
      um(16, sag('vater', 'Volkmars Bote hat unsere Türschwelle gemessen. Sie ist in Ordnung. Er war enttäuscht.')),
      um(22, sag('volkmar', 'Zweiter Zwischenbescheid. Meine Leute üben bereits den Gleichschritt. Rein vorsorglich.', 140, 88)),
      um(28, ...sofern(ohneMechthild, sag(B, 'Noch sechs Wochen. Ich schlafe schlecht. Heute Nacht habe ich von Anlagen geträumt. Sie fehlten alle.'))),
      ...WENDE.m12,
      um(34, sag('volkmar', 'Die Frist ist verstrichen. Viertens entfällt. Fünftens: Ich komme.')),
      um(36, welle(1, { pikeman: 6, xbowman: 6, swordsman: 4 }, { gate: 1 })), um(42, welle(1, { ram: 1, pikeman: 8, xbowman: 8, swordsman: 5, catapult: 1 }, { gate: 1 })),
      wenn({ k: 'kill', who: 1 }, sag('volkmar', 'Ich unterliege. Das ist im Landrecht vorgesehen, aber unter „Verschiedenes“.'), { a: 'win' }),
    ],
    fail: [], tips: ['Volkmar achtet auf den Umgang mit dem Volk. Wer die Artikel erfüllt, spart sich den Krieg.', 'Eine Kirche deckt viel mehr Menschen ab als eine Kapelle, braucht aber Kerzen für die Messe.'],
  },
  {
    id: 'm13', n: 'Die Geduldige', buch: 'buch-firngau', ort: 'marktbrugg', kind: 'story', sub: 'Marktbrugg, Winter 1254 auf 1255: die lange Belagerung',
    intro: [
      R('irmhild', 'Nun ist es so weit. Der ganze Gau sitzt hinter einer Mauer, mit wenig Holz und vielen Kindern. Ich setze mich davor. Ich habe Decken mitgebracht. Diesmal für mich.', 'neutral'),
      R('kaufmann', 'Der Rat übergibt Euch die Schlüssel von Marktbrugg. Das Aufgebot des Bundes untersteht Euch, sobald es eintrifft. Für die Schlüssel hätte ich gern eine Quittung.', 'besorgt'),
      ...WORT.m13mechthild,
      R('spieler', 'Aus einer verschlossenen Stadt sind wir damals geflohen. Heute öffnen wir eine für den ganzen Gau.'),
    ],
    outro: [
      R('meinloh', 'Herr Meinloh singt es Berg und Tal: Sie standen da in großer Zahl, die Feinde von dereinst, vereint. Selbst Hartnid hat mit Hadmar geweint.', 'froh'),
      R('irmhild', 'Alle zusammen. Das hatte ich nicht eingeplant. Ich gehe nach Hause. Man darf mich dort besuchen. Man wird es bereuen, der Weg ist steil.'),
      R('vater', 'Weißt du noch, Kind, wie wir das Dach für vierundzwanzig gedeckt haben? Heute Nacht hat ein ganzer Gau hinter deiner Mauer geschlafen.', 'froh'),
      R('kaufmann', 'Der Bund hat einen Boten zum König geschickt. Wir bitten ihn, Euch das Firngau zu Lehen zu geben. Die Schlüssel behaltet erst mal.', 'froh'),
    ],
    map: { gen: { name: 'Marktbrugg', size: 240, seed: 63, template: 'flach', players: 1, season: 3, wild: 0.25, rich: 0.6, woods: 0.48, only: true, sites: 0, camps: 0, ops: [
      { op: 'start', i: 0, x: 120, z: 114 }, { op: 'flat', x: 120, z: 116, r: 46 },
      { op: 'ridge', pts: [[-4, 14], [60, 12], [180, 10], [244, 16]], w: 18, h: 12 },
      ...tor(120, 234), ...tor(234, 120), ...tor(5, 120),
      { op: 'river', pts: [[-4, 42], [68, 34], [138, 44], [244, 30]], w: 5.4, fords: [0.32, 0.72] },
      { op: 'road', pts: [[120, 233], [119, 178], [120, 144]] }, { op: 'road', pts: [[233, 120], [186, 118], [151, 115]] }, { op: 'road', pts: [[6, 120], [52, 118], [89, 115]] },
      { op: 'clear', x: HEERLAGER[0], z: HEERLAGER[1], r: 16 }, { op: 'flat', x: HEERLAGER[0], z: HEERLAGER[1], r: 15 },
      { op: 'dep', k: 'stone', x: 141, z: 82, r: 5.2 }, { op: 'dep', k: 'iron', x: 101, z: 82, r: 4.3 }, { op: 'dep', k: 'pitch', x: 82, z: 133, r: 4.6 },
      { op: 'road', pts: [[120, 86], [138, 83]] }, { op: 'road', pts: [[120, 86], [103, 83]] }, { op: 'road', pts: [[91, 62], [102, 78]] }] } }, // Gruben abseits: vor dem Haupttor bleibt freies Feld
    players: [ich({ preset: 'rich', gold: 1600, goods: { wood: 260, stone: 220, iron: 12, pitch: 40, ale: 24, wheat: 40, flour: 20, bow: 14, xbow: 10, spear: 10, pike: 6, mace: 6, sword: 4, mail: 10, leather: 14 }, food: { apple: 160, bread: 220, cheese: 120, meat: 60, fish: 40 }, people: 78, rank: 7, maxRank: 7, troops: { archer: 20, xbowman: 10, spearman: 12, pikeman: 8, maceman: 8, engineer: 4 } }),
      statist('irmhild', { team: 1 }), statist('meinloh', { team: 0 }), statist('adelheid', { team: 0 }), statist('hiltrud', { team: 0 }), statist('gerwig', { team: 0 })],
    prep: [{ pl: 0, steps: [...STADT, ['b', 'oil', -1, 27, 0], ['b', 'oil', 2, 27, 0], ['b', 'brazier', -10, 27, 0], ['b', 'brazier', 11, 27, 0], ['near', 'granary', 12, -5, 1], ['near', 'stock', 14, -9, 1], ['near', 'bakery', -12, 3, 1], ['near', 'armoury', 6, -12, 1]] },
      { pl: 1, x: HEERLAGER[0], z: HEERLAGER[1], steps: [['wall', 'palisade', [[-12, 6], [-12, -5], [-3, -5]]], ['wall', 'palisade', [[4, -5], [12, -5], [12, 6]]], ['zelt', 'catapult', -10, -3], ['zelt', 'ram', 8, -3], ['zelt', 'trebuchet', -10, 2], ['zelt', 'mantlet', 8, 2], ['b', 'brazier', -6, 0, 0], ['b', 'brazier', 6, 0, 0], ['b', 'bannerpole', -5, 4, 0], ['b', 'bannerpole', 5, 4, 0], ['guard', 'swordsman', 6, [-5, -2]], ['guard', 'halberdier', 4, [-2, -2]], ['guard', 'pavisier', 4, [2, -4]], ['guard', 'xbowman', 8, [3, -2]], ['guard', 'banner', 1, [0, -3]], ['guard', 'pikeman', 6, [-1, 2]], ['guard', 'lightcav', 3, [8, 4]]] }],
    opt: { raids: false, events: false, start: zeit(4, 2, 9) },
    goals: [
      Z('survive', 'Marktbrugg bis zum Tauwetter halten', { n: wo(22), hint: 'Bögen auf Mauern und Türme, Rüstmeister an die Pechkessel, Vorräte strecken. Bresche? Neue Mauer dahinterziehen.' }),
      { ...weg(1, 'letzte', 'winter'), txt: 'Irmhilds Belagerungsheer vertreiben', wo: { x: HEERLAGER[0], z: HEERLAGER[1] }, hint: 'Ihr Winterlager liegt südlich der Stadt. Wer zu früh hinausgeht, geht allein hinaus.' },
      Z('people', 'Kür: am Ende noch sechzig Leute in der Stadt', { n: 60, opt: 1, keep: 1 }),
    ],
    trig: [
      um(0, sag(U, 'Drei Tore, eine Mauer, achtundsiebzig Leute. Das große Tor im Süden ist meins. Ich habe es mir gewünscht, seit ich fünf war.')),
      um(3, welle(1, { maceman: 6, archer: 6, lightcav: 2 }, { gate: 0 }), sag('irmhild', 'Nur zum Aufwärmen. Euch, nicht mich.')),
      um(5, { a: 'weather', k: 'snow', t: 1800 }), um(7, welle(1, { ram: 1, maceman: 8, swordsman: 3, xbowman: 6, pavisier: 2 }, { gate: 0 }), sag('kaufmann', 'Das ist ein Widder. So einen habe ich ihr verkauft. Es war ein gutes Geschäft, damals.')),
      um(10.5, welle(1, { catapult: 2, pikeman: 5, halberdier: 3, maceman: 6, xbowman: 6 }, { gate: 1 }), sag('gerwig', 'Gerwig hier, auf dem Hügel. Ich schaue nur zu. Sie zielt zu hoch. Falls es jemanden interessiert: Die Ostmauer hält noch achtzehn Treffer.')),
      um(13, sag('irmhild', 'Habt Ihr noch Brot? Ich frage, weil ich noch welches habe.')), um(13.5, welle(1, { climber: 6, ranger: 6 }, { gate: 2 }), sag(U, 'Da klettert jemand im Westen! Mit Haken! Das gehört sich nicht!')),
      um(16, welle(1, { ram: 1, swordsman: 5, maceman: 8, archer: 8, lightcav: 2 }, { gate: 2 })), um(17, { a: 'weather', k: 'snow', t: 900 }, sag(B, 'Drei Suppen am Tag, davon zwei aus derselben. Niemand klagt. Das macht mir am meisten Sorgen.')),
      um(17.8, { a: 'szene', id: 'm13.feuer' }),
      um(19, welle(1, { ram: 2, catapult: 1, swordsman: 6, pikeman: 5, halberdier: 4, pavisier: 3, maceman: 10, xbowman: 6, archer: 8, banner: 1 }, { gate: 0 }), welle(1, { ram: 1, maceman: 6, archer: 5 }, { gate: 1, quiet: 1 }), flagge('letzte'), sag('irmhild', 'Es taut bald. Dann eben heute.')),
      ...WENDE.m13,
      um(20.3, hilfe(3, { maceman: 7, archer: 6, spearman: 6, lightcav: 3 }, 224, 128), sag('adelheid', 'Ich lasse niemanden allein im Schnee stehen. Meine Leute rücken über die Ostfurt vor!', 224, 128)),
      um(20.8, hilfe(4, { ranger: 8, axeman: 6, firebug: 3 }, 28, 176), sag('hiltrud', 'Ihre Geschütze sind aus Holz. Schönes trockenes Holz.', 30, 176)),
      um(21.4, hilfe(5, { swordsman: 6, pikeman: 4, halberdier: 3 }, 210, 176), sag('gerwig', 'Ich konnte nicht mehr zusehen. Sie hat die Südmauer getroffen. Die Südmauer!', 210, 176)),
      ...rest(1, 'letzte', 'winter', 5, sag('irmhild', 'Es taut, und mein Lager steht im Bach. Ich gehe heim und warte dort weiter. Warten kann ich überall.')),
    ],
    fail: [{ k: 'people', n: 30, below: true, txt: 'Zu viele haben die Stadt verlassen. Marktbrugg öffnet die Tore, weil niemand mehr da ist, der sie zuhält.' }],
    wucht: { 1: 0.85, 2: 0.8, 3: 0.8 }, tips: ['Schützen auf Türmen sehen und schießen weiter als auf der Mauer.', 'Im Winter wächst alles nur gut halb so schnell. Jäger, Fischer und der Markt arbeiten wie immer.', 'Ein Loch in der Mauer ist schnell geflickt: einfach neu darüberziehen, solange niemand darin steht.'],
  },
  {
    id: 'm14', n: 'Die Mauerkrone', buch: 'buch-firngau', ort: 'firnegg', kind: 'story', sub: 'Firnegg, Frühling 1255: der letzte steile Weg',
    intro: [
      R('irmhild', 'Ihr seid also doch gekommen. Setzt Euch, wohin Ihr wollt, es ist überall kalt. Die Krone? Die habe ich seit dreißig Jahren. In einer Hutschachtel. Es wollte nie jemand den ganzen Gau. Alle wollten immer nur den Nachbarn.'),
      R('gerwig', 'Wie im Rat des Bundes vereinbart, übernehme ich die Ostseite. Drei Mauerringe, der oberste aus Firngestein. Makellos. Ich habe geweint. Dann habe ich die Geschütze bestellt.', 'froh'),
      R('vater', 'Ich habe an der zweiten Stufe mitgemauert, vor vierzig Jahren. Sie ist gut. Aber hinter dem dritten Turm links haben wir damals Mittag gemacht. Fang dort an.'),
    ],
    outro: [
      ...WORT.m14irmhild,
      ...WORT.m14herzog,
      R('herzog', 'Ich bringe Euch den Lehnbrief des Königs. Auf Bitten des Bundes belehnt er Euch mit dem Fürstentum Firngau. Beim nächsten Hoftag sitzt Ihr unter den Fürsten des Reiches.', 'froh'),
      R('vater', 'Schau, Kind. Das Wappen deiner Mutter neben dem des Königs. Dach ist dicht, Mauer steht, Tor geht auf. Mehr wollte ich nie bauen. Den Rest hast du dazugesetzt.', 'froh'),
      R(B, 'Acht Leute waren wir damals auf Zinnwart. Ich habe eben wieder angefangen zu zählen. Dann hat mir einer Platz gemacht und ich hab mich dazugesetzt.', 'froh'),
      R('spieler', 'Vom zerbrochenen Tor in Hofstatt bis auf diesen Gipfel habt ihr mich getragen. Dieses Siegel gehört keinem allein – es gehört jeder Mauer, die heute steht.', 'froh'),
    ],
    map: { gen: { name: 'Firnegg', size: 256, seed: 139, template: 'gebirge', players: 3, season: 0, wild: 0.4, rich: 0.72, woods: 0.52, only: true, ops: [
      { op: 'start', i: 0, x: 70, z: 188 }, { op: 'start', i: 1, x: 128, z: 66 }, { op: 'start', i: 2, x: 190, z: 186 },
      { op: 'flat', x: 70, z: 188, r: 32 }, { op: 'flat', x: 128, z: 66, r: 36 },
      { op: 'ridge', pts: [[-4, 16], [64, 10], [192, 12], [260, 18]], w: 20, h: 14 },
      ...tor(5, 168), ...tor(132, 250),
      { op: 'site', x: 132, z: 197, good: 'cheese', n: 14, name: 'Labenau' }, { op: 'site', x: 56, z: 110, good: 'iron', n: 5, name: 'Erzwang' }, { op: 'site', x: 190, z: 128, good: 'stone', n: 14, name: 'Quaderau' },
      { op: 'road', pts: [[6, 168], [38, 178]] }, { op: 'road', pts: [[102, 202], [132, 202], [132, 249]] }, { op: 'road', pts: [[132, 202], [166, 194]] }, { op: 'road', pts: [[190, 158], [190, 132]] }, { op: 'road', pts: [[132, 192], [136, 148], [138, 102]] }, { op: 'road', pts: [[58, 148], [56, 114]] }, { op: 'boulder', x: 148, z: 152 }, { op: 'boulder', x: 46, z: 138 }, { op: 'clear', x: 128, z: 122, r: 10 }] } },
    players: [ich({ preset: 'rich', gold: 3600, goods: { wood: 340, stone: 260, iron: 24, pitch: 30, ale: 24, wheat: 40, wax: 8, bow: 14, xbow: 12, spear: 8, pike: 10, mace: 12, sword: 12, mail: 22, leather: 22 }, food: { apple: 120, bread: 200, cheese: 100, meat: 40 }, people: 66, rank: 7, maxRank: 8, honour: 60, troops: { archer: 14, xbowman: 10, pikeman: 8, swordsman: 10, maceman: 10, engineer: 9, ladder: 6, knight: 4 } }),
      herr('irmhild', 3, { start: 1, team: 1, castle: 'irmhild-c', people: 60, preset: 'rich', troops: { archer: 6, xbowman: 8, swordsman: 4 } }), herr('gerwig', 2, { start: 2, team: 0, castle: 'gerwig-a', people: 34, troops: { archer: 4, swordsman: 4 } }), statist('meinloh', { team: 0 }), statist('eberwin', { team: 0 })],
    prep: [{ pl: 1, castle: 'irmhild-c', phase: 5 }, { pl: 2, castle: 'gerwig-a', phase: 5 }, { pl: 2, x: 154, z: 196, steps: [['near', 'shrine', 0, 0, 1]] }, { pl: 0, steps: [...FESTE, ...GRABEN, ...HOF, ['near', 'church', -17, -4, 1], ['near', 'smith', -34, 6, 1]] }],
    opt: { events: false, peace: wo(16), start: zeit(5) },
    goals: [
      { ...eins(gesetzt('m14.oben'), { k: 'kill', who: 1 }), txt: 'Mit Irmhild von Firnegg fertigwerden', orte: [[128, 66]], hint: 'Drei Ringe, drei Tore. Bliden bringen die Mauern zum Reden, Leitern und Ebenhöhen den Rest hinauf. Oder Ihr wartet länger, als sie es kann.', do: [
        { a: 'honour', n: 300 }, sag('irmhild', 'Die Hutschachtel steht im Schrank, zweites Fach. Bitte nicht schütteln.'), sag(B, 'Da ist sie. Kleine Zinnen, kleine Tore. An einer Seite ist sie etwas verbogen. Jetzt müsst Ihr nur noch annehmen.'),
        neu(Z('rank', 'Die Mauerkrone annehmen', { n: 8, ui: ['act:rank', 'top:rank'], hint: 'Im Herrschaftsbuch auf der Seite Hof den höchsten Titel annehmen. Es darf dabei geklatscht werden.' }))] },
      Z('feast', 'Kür: ein Festmahl für den ganzen Gau geben', { n: 1, opt: 1, hint: 'Dafür braucht es eine Hofküche und etwas Feines.' }),
    ],
    trig: [
      um(0, sag(U, 'Neun Leute an der Winde, sechs Leitern, Gerwig im Osten und ganz oben eine alte Dame mit sehr viel Zeit. Ich habe die Stiefel frisch gefettet.')),
      um(4.5, sag('gerwig', 'Meine Bliden stehen. Ich lasse sie noch auskühlen, das Holz arbeitet. Fangt ruhig an, ich höre Euch dann.')),
      um(9, sag('meinloh', 'Herr Meinloh naht mit Sang und Klang! Der Weg herauf ist steil und lang, drum kommt er etwas später.'), sag(B, 'Das hat sich nicht gereimt.')),
      um(16, ...sofern(ruht, { a: 'wave', who: 3, units: { maceman: 12, archer: 8, swordsman: 4, banner: 1 }, gate: 1, tgt: 1, quiet: 1, fest: 1 }, sag('meinloh', 'Jetzt ist er da! Wo wird gesungen? Verzeihung: gestürmt.'))),
      um(12.5, ...sofern(ruht, sag('irmhild', 'Man hört Euch klopfen. Es ist lange her, dass hier jemand geklopft hat. Die meisten haben gleich geschrien.'))),
      um(22, ...sofern(ruht, { a: 'wave', who: 4, units: { maceman: 10, swordsman: 4, xbowman: 6 }, gate: 0, tgt: 1, quiet: 1, fest: 1 }, sag('eberwin', 'Bin auch da. Von oben. Seht Ihr. Ich lerne.'))),
      ...WENDE.m14,
      wenn(alle({ k: 'near', x: 128, z: 100, r: 18, n: 12 }, { ...ruht, below: true }), sag('irmhild', 'Ich habe Tee aufgesetzt. Er wird kalt, bis Ihr oben seid. Das ist Absicht.')),
      um(30, ...sofern(ruht, { a: 'wave', who: 3, units: { maceman: 12, archer: 10 }, gate: 1, tgt: 1, quiet: 1, fest: 1 }, { a: 'wave', who: 4, units: { swordsman: 6, maceman: 8 }, gate: 0, tgt: 1, quiet: 1, fest: 1 })),
    ],
    fail: [], wache: { 3: 0.75 }, tips: ['Drei Ringe heißt dreimal klopfen. Schützen und Schirmwände rücken nach jedem Ring mit vor.', 'Gerwig greift auch ohne Einladung an. Wer gleichzeitig kommt, teilt sich die Pfeile.'],
  },
];

