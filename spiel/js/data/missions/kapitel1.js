// Kapitel I, Das Dach: vom Bauplatz zur Burg.
import { R, Z, B, U, sag, welle, flagge, neu, um, wenn, nach, weg, rest, alle, eins, gesetzt, sofern, immer, unter, fehlt, frist, tor, ich, herr, statist, wo, zeit } from './kit.js';
import { RUINE, ZINNWART } from './burgen.js';
import { WENDE, WORT, offeneFehde, geladen, verraten } from './wendepunkte.js'; // Entscheidungen und ihre Folgen

// Zinnwart (224×224): Huegelsporn ueber dem Rauschach-Tal, Strasse von Sueden ueber die Furt. Exakt dieselbe Landschaft in m01 und m03 (stammburg.js Persistenz).
const zinnwart = (season, o = {}) => {
  const { ops: mehr = [], ...rest } = o || {};
  return { gen: { name: 'Zinnwart', size: 224, seed: 48, template: 'hochebene', players: 1, season, sites: 0, camps: 0, wild: 0.4, rich: 0.55, woods: 0.62, only: true, ops: [
    { op: 'start', i: 0, x: 110, z: 108 },
    ...tor(118, 218), ...tor(6, 94),
    { op: 'ridge', pts: [[-4, 14], [76, 10], [156, 16], [228, 12]], w: 20, h: 12 },
    { op: 'river', pts: [[-4, 178], [64, 174], [118, 180], [176, 170], [228, 176]], w: 3.2, fords: [0.52, 0.78] },
    { op: 'flat', x: 118, z: 180, r: 9 },
    { op: 'road', pts: [[118, 217], [118, 180], [116, 152], [113, 136], [111, 124]] },
    { op: 'road', pts: [[7, 94], [48, 96], [72, 98], [90, 104]] },
    { op: 'herd', x: 56, z: 146, n: 6 }, { op: 'herd', x: 164, z: 72, n: 6 }, { op: 'herd', x: 172, z: 148, n: 5 },
    ...mehr], ...rest } };
};

// Zwischenrufe in Zinnwart: n = Wochen bis zum Herbstregen, auf „schwer“ sind es weniger
const rufe = n => [
  um(0, sag(B, n > 24 ? 'Dreißig Wochen, vierundzwanzig Leute. Das ist reichlich, sagt der Kalender. Der Kalender hat noch nie ein Dach gedeckt. Holz zuerst.' : n === 24 ? 'Vierundzwanzig Wochen, vierundzwanzig Leute. Ich mag Zahlen, die sich merken lassen. Holz zuerst, das Dach macht sich nicht aus Äpfeln.' : 'Zwanzig Wochen, vierundzwanzig Leute. Die Zahlen passen nicht zusammen, und das ist schon das Problem. Holz zuerst, das Dach macht sich nicht aus Äpfeln.')),
  um(5, sag('irmhild', 'Irmhild von Firnegg. Von hier oben sieht man Euer Licht. Es brennt recht spät. Ich schicke Decken und ein wenig Käse. Der Winter fragt nicht, wer neu ist.'), { a: 'goods', of: { cheese: 34 } }),
  um(5.6, sag(B, 'Decken von der Gräfin, mit blauem Band verschnürt. Eine sehr aufmerksame Frau. Ich weiß nicht, warum mich friert.')),
  um(9, sag('meinloh', 'Herr Meinloh reitet hier vorbei. Er sieht vier Wände. Oder drei? Er wünscht Euch Glück, er meint es so, und lacht noch bis nach Gerstwang froh.')),
  um(12, { a: 'weather', k: 'storm', t: 420 }),
  um(12.5, { a: 'szene', id: 'm01.regen' }),
  ...WENDE.m01,
  um(n - 8, sag(B, 'Noch acht Wochen. Die Schwalben üben schon den Abflug. Ich finde das voreilig, aber sie haben Erfahrung.')),
  um(n - 3, sag('vater', 'Drei Wochen, Kind. Wenn der Balken liegt, liegt er. Wenn nicht, liegt der Regen.')),
];

// The approach to Lautenbruck's south gate, before the crew comes under fire.
export const ramApproach = alle(
  { k: 'near', u: 'ram', x: 158.5, z: 91, r: 10.8 }, offeneFehde,
  { k: 'near', u: 'engineer', x: 158.5, z: 91, r: 13 },
  { k: 'build', pl: 1, b: 'gate1' }, { k: 'kill', who: 1, below: true },
);

export const KAPITEL1 = [
  {
    id: 'm01', n: 'Vier Wände am Rand des Reiches', buch: 'buch-firngau', ort: 'zinnwart', kind: 'story', sub: 'Zinnwart, Frühling 1251: Aufbau deiner Stammburg',
    intro: [
      R('adelheid', 'Hier oben am Rand meines Gebiets liegt Zinnwart – eine kleine Siedlung, viel Himmel und alte Mauern. Richtet es Euch her. Was Ihr hier baut, bleibt Euer Halt im Tal.'),
      R('vater', 'Achtzehn bist du jetzt, Kind. Deine Mutter hat dir ihr Wappen hinterlassen und keinen Heller. Vom Dienstadel sind wir. Unser Brot hab ich mit der Kelle verdient.', 'besorgt'),
      ...WORT.m01p02,
      R(B, 'Ich zähle acht Leute im Hof und viel Arbeit vor dem Herbstregen. Erst Holz und Nahrung, dann Häuser für vierundzwanzig – den Rest nehmen wir Schritt für Schritt.'),
      R('spieler', 'Vier Wände ohne Dach sind mir lieber als ein Tor, vor dem ein Vogt die Nägel zählt. Fangt an zu sägen.'),
    ],
    outro: [
      R(B, 'Es ist dicht. Ich habe mich zur Probe daruntergestellt und nichts gespürt. Ein seltsames Gefühl.', 'froh'),
      R('herzog', 'Wir hören, Zinnwart habe ein Dach. Wir gratulieren und erinnern an die Dachsteuer. Im Übrigen gehört die alte Mauerkrone des Firngaus dem, der eines Tages den ganzen Gau hinter seinen Mauern bergen kann. Wir nennen das eine Redensart.'),
      R('vater', 'Eine Redensart. Er hat noch nie eine Mauer gebaut, Kind. Du schon.', 'froh'),
      R('spieler', 'Siehst du, Vater? Trocken bis auf die Balken. Und wer einmal für vierundzwanzig gebaut hat, weiß auch beim nächsten Mal, wo er anfängt.'),
    ],
    map: zinnwart(0, { ops: [{ op: 'flat', x: 76, z: 154, r: 7 }, { op: 'clear', x: 76, z: 154, r: 6 }, { op: 'road', pts: [[113, 136], [96, 145], [78, 153]] }, { op: 'prop', k: 'log', x: 74.5, z: 153.5, r: 0.3, s: 1.2 }, { op: 'prop', k: 'log', x: 77.5, z: 155, r: 1.9, s: 1.1 }, { op: 'prop', k: 'boulder', x: 73, z: 156, s: 1.0 }] }),
    players: [ich({ preset: 'poor', gold: 380, goods: { wood: 50, stone: 14 }, food: { apple: 45, cheese: 10 }, people: 8, rank: 1, maxRank: 1 })],
    prep: [{ pl: 0, steps: [...RUINE, ['guard', 'engineer', 1, [-2, 6], { vip: 'korbinian', nam: 'Meister Korbinian', hp: 220 }]] }],
    opt: { events: false, raids: false, crime: false, illness: false, peace: wo(30), start: zeit(1) },
    goals: [
      Z('build', 'Zwei Holzfäller an den Waldrand setzen', { b: 'woodcutter', n: 2, once: 1, ui: 'build:woodcutter', kurz: 'Holzfäller an den Waldrand setzen', wo: { nah: 'wald', n: 'Waldrand vor der Ostmauer' }, hint: 'Zwei Holzfäller bringen das Bauholz doppelt so rasch herein, bevor das Startholz in Häuser fließt.' }),
      Z('goods', 'Sechzig Holz für den Dachstuhl bereitlegen', { g: 'wood', n: 60, wo: { nah: 'wald', n: 'Holzfäller an den Waldrand' }, hint: 'Erst zwei Holzfäller an den Waldrand setzen, bevor das Startholz in Häuser fließt. Frisch gesetzte Bauten kannst du unten rechts zurücknehmen.' }),
      Z('food', 'Hundert Vorräte im Kornspeicher', { n: 100, once: 1, ui: 'build:orchard', kurz: 'Apfel- und Kohlgärten beim Kornspeicher', wo: { bei: 'granary', n: 'Gärten beim Kornspeicher' }, hint: 'Mit jeder neuen Familie steigt der Verbrauch. Lege früh Apfelgärten und Kohlgärten nahe beim Kornspeicher an.' }),
      Z('build', 'Drei Wohnhäuser decken', { b: 'house', n: 3, ui: 'build:house', kurz: 'Wohnhäuser nahe der Hauptburg', wo: { bei: 'keep', n: 'Wohnhäuser nahe der Hauptburg' }, hint: 'Ein Wohnhaus kostet acht Holz und fasst acht Menschen. In der Hauptburg selbst ist Platz für zehn.' }),
      Z('people', 'Vierundzwanzig Menschen beherbergen', { n: 24, ui: 'top:people', hint: 'Neue Leute kommen, solange Betten frei sind. Je besser die Stimmung, desto schneller.' }),
      Z('near', 'Kür: selbst am alten Floßplatz nach Bauholz sehen', { u: 'lord', x: 76, z: 154, r: 7, n: 1, opt: 1, once: 1, wo: { x: 76, z: 154, n: 'Alter Floßplatz' }, hint: 'Wählt Eure Figur am Burgfeuer und folgt dem Südwestpfad zum alten Floßplatz.', do: [{ a: 'goods', of: { wood: 22, cheese: 12 } }, { a: 'honour', n: 10 }, sag('vater', 'Trockene Eiche vom alten Floßplatz, Kind! Kein Wurm drin. Das spart uns drei Wochen an der Säge.', 76, 154)] }),
      Z('pop', 'Kür: die Stimmung auf 80 heben', { n: 80, opt: 1, ui: 'top:pop' }),
    ],
    trig: [
      ...rufe(24),
      immer(alle(fehlt('woodcutter'), unter('goods', 8, { g: 'wood' })), 4, sag('vater', 'Erst die Säge, dann die Stube, Kind! Hier sind sechzehn Bretter von meinem Wagen, stell damit zuerst einen Holzfäller an den Waldrand.'), { a: 'goods', of: { wood: 16 } }),
    ],
    fail: [frist(24, 'Der Herbstregen ist da, und in der Halle könnte man Enten halten. Die Leute sind zu Verwandten gezogen.')],
    tips: ['Lege früh Apfelgärten an. Mit jedem Zuzug steigt der Verbrauch. Am Korb oben siehst du, wie viel die Leute essen und wie viel nachkommt.'],
    hard: { fail: [frist(20, 'Der Herbstregen kam früher als gedacht, und er kam herein.')], trig: rufe(20) },
    leicht: { fail: [frist(30, 'Der Herbstregen ist da, und in der Halle könnte man Enten halten. Die Leute sind zu Verwandten gezogen.')], trig: rufe(30) },
  },
  {
    id: 'm02', n: 'Räuber mit Rechnung', ort: 'immenwang', kind: 'story', sub: 'Immenwang, Sommer 1251: Lager ausräumen, ein Dorf gewinnen',
    intro: [
      R('kaufmann', 'Bartel Grosch, Marktbrugg, Handel aller Art. Immenwang bietet Euch jede Woche eine Fuhre Käse, wenn Ihr die Straße sichert. Bislang kommt nur der Wagen bei uns an.', 'besorgt'),
      R('raeuberin', 'Burga vom Dornhag. Wegzoll zwei Äpfel, Rückweg drei, Feilschen kostet extra. Die Preisliste hängt an der dicken Eiche. Wer lesen kann, ist im Vorteil.', 'froh'),
      R(U, 'Utz Riegel meldet sich aus Gerstwang. Ihr habt eine Burg und kein Tor, ich habe Erfahrung und keine Burg. Reden wir über die Räuber: Man klopft höflich an ihr Lager, und zwar mit Axt und Bogen.'),
      R('spieler', 'Kein Silbergeld fürs Wegezollen mehr – heute ziehen wir selbst vor das Lager, statt auf den nächsten Überfall zu warten.'),
    ],
    outro: [
      R('raeuberin', 'Meine Leute und ich ziehen in den Dornhag zurück. Ihr habt sauber gekämpft und niemanden an den Füßen aufgehängt. Das spricht sich herum. Ihr habt etwas gut.', 'neutral'),
      R(B, 'In der Truhe des dritten Lagers lag Silber. Neue Münzen, in blaues Tuch gewickelt. Strauchdiebe bezahlt man sonst mit Suppe. Ich habe das Tuch aufgehoben.', 'besorgt'),
      R('spieler', 'Dasselbe blaue Band wie an den Beuteln der Freiknechte vor Zinnwart. Jemand bezahlt hier draußen gegen uns, bevor wir überhaupt eine Fahne gehisst haben.'),
    ],
    map: { gen: { name: 'Immenwang', size: 208, seed: 77, template: 'wald', players: 1, season: 1, wild: 0.5, rich: 0.55, woods: 0.78, only: true, ops: [
      { op: 'start', i: 0, x: 86, z: 120 }, ...tor(5, 128), ...tor(202, 112),
      { op: 'hill', x: 42, z: 172, r: 22, h: 6 }, { op: 'hill', x: 176, z: 170, r: 24, h: 6.5 },
      { op: 'road', pts: [[6, 128], [58, 126], [86, 129], [114, 131], [132.6, 133.55], [138, 130], [158, 120], [201, 112]] },
      { op: 'road', pts: [[112, 130], [118, 104], [122, 79]] }, { op: 'road', pts: [[158, 120], [160, 92], [158, 71]] }, { op: 'flat', x: 158, z: 64, r: 9 }, { op: 'clear', x: 158, z: 64, r: 8 },
      { op: 'forest', x: 113, z: 124, r: 3.5, k: 'oak', d: 0.9 }, { op: 'prop', k: 'log', x: 115, z: 128, r: 0.4 },
      { op: 'site', x: 136, z: 128, good: 'cheese', n: 14, name: 'Immenwang' }, { op: 'camp', x: 122, z: 72 }, { op: 'camp', x: 64, z: 62 }, { op: 'herd', x: 116, z: 152, n: 7 }, { op: 'herd', x: 176, z: 148, n: 5 }, { op: 'forest', x: 122, z: 64, r: 14, d: 0.8 }, { op: 'forest', x: 58, z: 56, r: 14, d: 0.8 }] } },
    players: [ich({ preset: 'rich', gold: 520, goods: { wood: 90, stone: 40, bow: 6, spear: 6 }, food: { apple: 60, bread: 30 }, people: 16, rank: 1, maxRank: 2 }), { name: 'Fremde Söldner', sex: 'm', color: 7, ai: null, nokeep: true, start: 99, team: 1 }],
    prep: [{ pl: 0, steps: [['near', 'house', -12, 9, 1], ['near', 'house', 8, 10, 1], ['near', 'woodcutter', -22, -10, 1], ['near', 'orchard', 14, -12, 2], ['wall', 'wall', [[-16, 3], [-16, -14], [16, -14], [16, 3]], { gap: 0.12, hp: 0.8 }], ['b', 'turret', -17, -15, 0], ['b', 'turret', 15, -15, 0], ['b', 'shrine', 26, 8, 0]] },
      { pl: 1, x: 158, z: 64, steps: [['wall', 'wallLow', [[-6, 4], [-6, -3]], { gap: 0.25, hp: 0.5 }], ['wall', 'wallLow', [[-3, -6], [6, -6], [6, 4]], { gap: 0.3, hp: 0.5 }], ['b', 'turret', -7, -7, 0, { hp: 0.45 }]] }],
    opt: { events: false, illness: false, peace: wo(12), start: zeit(1, 1) },
    goals: [
      Z('build', 'Eine Kaserne bauen', { b: 'barracks', n: 1, wo: { bei: 'armoury', n: 'Nahe der Rüstkammer' }, hint: 'Zwölf Holz und zwölf Stein. Waffen kommen aus der Rüstkammer: selbst gefertigt oder auf dem Markt gekauft.' }),
      Z('site', 'Immenwang unter Schutz stellen', { name: 'Immenwang', wo: { x: 136, z: 128, n: 'Dorfplatz Immenwang' }, hint: 'Ein paar Leute auf den Dorfplatz stellen und kurz warten. Danach kommt jede Woche eine Fuhre.', do: [sag(B, 'Immenwang gehört jetzt dazu. Sie haben Bienen, liefern aber Käse. Den Honig, sagen sie, gebe es leider nie.')] }),
      Z('camps', 'Burgas Lager ausräumen', { wo: { x: 122, z: 72, n: 'Burgas Waldlager' }, hint: 'Erst die Wachen, dann die Zelte. Bogenschützen voran, Spießknechte dicht dahinter.', do: [
        sag('raeuberin', 'Schon gut, schon gut! Kein Streit um Zeltstangen. Aber die alte Warte drüben im Nordosten, das sind nicht meine. Die zahlen mit Silber und grüßen nicht. Vor denen fürchtet sich sogar mein Hund.'),
        { a: 'goods', of: { bow: 4, spear: 4 } },
        { a: 'camp', x: 158, z: 64 }, { a: 'units', who: -2, x: 158, z: 68, units: { bandit: 4, poacher: 3 } }, { a: 'trupp', who: -2, units: { axeman: 3, poacher: 2 }, gate: 1, nach: [158, 66], quiet: 1 }, flagge('fremde'),
        neu({ k: 'all', of: [gesetzt('fremde'), { k: 'camps' }], txt: 'Die Alte Warte im Nordosten ausräumen', wo: { x: 158, z: 64, n: 'Alte Warte im Nordosten' }, hint: 'Aus Burgas Vorräten fielen vier Bögen und vier Spieße für den Nachschub ab. Eine neue Söldnerschar rückt gerade durch das Osttor an.' })] }),
      Z('stat', 'Kür: weniger als zwölf eigene Leute verlieren', { s: 'lost', n: 12, below: true, opt: 1, keep: 1 }),
    ],
    trig: [
      um(0, sag(U, 'An der dicken Eiche vor Immenwang kassieren schon vier Strauchdiebe Wegzoll, oben im Wald sitzen zwei Lager. Erst Kaserne, dann Leute, dann Besuch.'), { a: 'units', who: -2, x: 124, z: 131, units: { bandit: 3, poacher: 1 } }),
      um(3.5, sag(B, 'Bogner und Schäfter machen Waffen, der Markt verkauft sie. Das eine dauert, das andere kostet. Ich habe beides aufgeschrieben und beides gefällt mir nicht.')),
      um(7, sag('raeuberin', 'Monatsende. Laut Liste schuldet Ihr mir vier Äpfel und eine Entschuldigung.')),
      um(10.5, sag(U, 'Zehn Leute reichen für ein Lager. Mit acht geht es auch, dann aber mit Geschichten für die Enkel. Von denen, die welche bekommen.')),
      um(14, ...sofern(gesetzt('fremde'), sag('raeuberin', 'Mahnung. Meine Leute kommen die Äpfel selbst holen. Und die Leiter, und den Korb.'), welle(-2, { bandit: 4, poacher: 2 }, { gate: 0, quiet: 1 }))),
      um(19, ...sofern(gesetzt('fremde'), sag(U, 'Ich will nicht drängen. Aber die Räuber haben inzwischen Vorhänge aufgehängt.'))),
      nach({ k: 'site', name: 'Immenwang' }, 2, sag('kaufmann', 'Immenwang ist frei? Dann komme ich ab jetzt über Immenwang. Haltet Ware bereit, ich halte die Hand auf.')),
    ],
    fail: [], tips: ['Vor jedem Lager stehen fünf bis sieben Leute. Zehn eigene mit ein paar Bögen darunter reichen gut.', 'Ein ausgeräumtes Lager bringt Gold. Räuber sparen fleißiger als Bauern.'],
    hard: { opt: { events: false, illness: false, peace: wo(6), start: zeit(1, 1) } },
  },
  {
    id: 'm03', n: 'Herr Meinloh lässt bitten', buch: 'buch-firngau', ort: 'zinnwart', kind: 'story', sub: 'Zinnwart, Herbst 1251: die erste Belagerung hinter Stein',
    intro: [
      R('meinloh', 'Die Fehde ist hiermit erklärt! Herr Meinloh sattelt schon das Pferd. Der Marsch ist lang, das Lied noch mehr. In sieben Wochen reitet er!', 'zornig'),
      R(B, 'Als Ihr bei Vers einunddreißig gegähnt habt, hat er noch mitgelacht. Seit die Wagen aus Immenwang unter Eurem Schutz an seiner Zollstelle vorbeifahren, lacht er seltener.'),
      ...WORT.m03vater,
      R('spieler', 'Am Pass hinter Hofstatt hat er uns schon den Weg verstellt. Diesmal stehen eigene Mauern zwischen uns – wenn wir die Lücke rechtzeitig schließen.'),
    ],
    outro: [
      R('meinloh', 'Herr Meinloh kehrt nicht um aus Not. Er kehrt nur um. Zum Abendbrot. Ihr seid gebeten, mit viel Volk, zu seiner Burg, zu Tanz und Wolk.', 'besorgt'),
      R(U, 'Wolk gibt es nicht, das brauchte er für den Reim. Aber eingeladen sind wir. Er meint: Kommt doch und versucht es selbst.', 'froh'),
      R('vater', 'Drei Treffer im Tor, keiner tiefer als zwei Finger. Mein Lehrmeister hat hier gute Arbeit hinterlassen. Du auch.'),
    ],
    map: zinnwart(2, { ops: [{ op: 'flat', x: 144, z: 160, r: 9 }, { op: 'clear', x: 144, z: 160, r: 8 }, { op: 'road', pts: [[116, 152], [130, 156], [144, 160]] }] }),
    players: [ich({ preset: 'rich', gold: 700, goods: { wood: 110, stone: 100, bow: 10, spear: 10, iron: 2, pitch: 6 }, food: { apple: 80, bread: 60, cheese: 30 }, people: 28, rank: 2, maxRank: 2, troops: { archer: 5, spearman: 4 } }), statist('meinloh', { team: 1 })],
    prep: [...WENDE.m03prep, { pl: 1, x: 144, z: 160, steps: [['zelt', 'ram', -5, -2], ['b', 'stage', 1, -3, 0], ['b', 'bannerpole', -1, 3, 0], ['b', 'bannerpole', 5, 3, 0], ['guard', 'maceman', 3, [0, 4]], ['guard', 'archer', 3, [-3, 3]]] }, { pl: 0, steps: [['b', 'barracks', 7, -11, 0], ['near', 'house', -5, -10, 1], ['near', 'house', 1, -10, 1], ['near', 'house', -9, -9, 1], ['near', 'orchard', 20, -8, 2], ['near', 'woodcutter', -24, -12, 2], ['near', 'cabbage', -24, 6, 1]] }],
    opt: { events: false, illness: false, raids: false, start: zeit(1, 2) },
    goals: [
      Z('closed', 'Den Ring schließen, bevor Meinloh kommt', { once: 1, wo: { nah: 'luecke', n: 'Offene Mauerstelle' }, hint: 'Die offenen Seiten zumauern und im Süden ein Torhaus hineinsetzen. Zur Not tut es eine Palisade.' }),
      Z('build', 'Ein Torhaus bauen', { b: ['gate1', 'gate2'], n: 1, once: 1, wo: { x: 110, z: 120, n: 'Südmauer' } }),
      { ...weg(1, 'letzte', 'fehde'), txt: 'Meinlohs drei Angriffe abwehren',
        // Abgeschlagen ist ein Angriff, wenn von ihm niemand mehr auf der Karte steht. Wochen wie unten bei den Wellen
        teile: [7, 12, 18].map(n => alle({ k: 'time', n: wo(n) + 10 }, { k: 'units', pl: 1, n: 1, below: true })),
        teilruf: ['Meinlohs erster Angriff ist abgeschlagen. Zwei kommen noch.', 'Auch der zweite Angriff ist abgeschlagen. Den letzten bringt er mit Widder.'], hint: 'Schützen auf die Mauer am Tor, Spießknechte dahinter. Gegen den Widder helfen Pechkessel und ein beherzter Ausfall.' },
      Z('bldgone', 'Kür: Meinlohs Bühnenlager am Südhügel ausheben', { who: 1, b: 'stage', opt: 1, once: 1, wo: { x: 144, z: 160, n: 'Meinlohs Feldlager' }, hint: 'Zwischen den Wellen könnt Ihr ausfallen und seine Bühne samt Rüstzelt südöstlich der Straße zerschlagen.', do: [{ a: 'gold', n: 180 }, { a: 'honour', n: 15 }, flagge('buehneWeg'), sag('meinloh', 'Die Bühne! Ach, Ihr groben Leut’! Wo singt Herr Meinloh denn ab heut’?!', 144, 160)] }),
      Z('stat', 'Kür: fünfundzwanzig Gegner aus dem Feld schlagen', { s: 'killed', n: 25, opt: 1 }),
    ],
    trig: [
      um(0, ...WORT.m03utz),
      um(6, { a: 'szene', id: 'm03.tor' }),
      um(7, welle(1, { maceman: 3, archer: 3, spearman: 2 }, { gate: 0 }), sag(U, 'Bewaffnete auf der Südstraße. Einer davon singt.')),
      um(12, welle(1, { maceman: 5, archer: 5, spearman: 4, lightcav: 2 }, { gate: 0 }), sag('meinloh', 'Das erste war nur zum Probieren. Jetzt wird Herr Meinloh Euch verführen, das Tor von innen aufzusperren!')),
      um(16, sag(U, 'Er zimmert etwas. Es hat ein Dach und Räder und einen Balken mit Eisenkopf. Ein Wagen ist es nicht. Ein Pechkessel überm Tor wäre jetzt gemütlich.')),
      um(18, welle(1, { ram: 1, maceman: 5, archer: 4, spearman: 5, pavisier: 2 }, { gate: 0 }), { ...welle(1, { maceman: 3, archer: 2 }, { gate: 0, quiet: 1 }), ohne: gesetzt('buehneWeg') }, { a: 'schick', pl: 1, o: 'amove', nach: [110, 120] }, flagge('letzte'), sag('meinloh', 'Er kommt zu Euch durchs größte Tor. Das kleine kommt ihm schäbig vor.')),
      ...rest(1, 'letzte', 'fehde', 5, sag('meinloh', 'Herr Meinloh zieht für heute heim. Er friert, und ihm fehlt noch ein Reim.')),
    ],
    fail: [], wucht: { 3: 1.12 }, tips: ['Der Widder schert sich nicht um Pfeile. Öffnet kurz das Tor und schickt Spießknechte zu seiner Mannschaft.', 'Ein Feuerkorb auf der Mauer macht aus Pfeilen Brandpfeile.'],
  },
  {
    id: 'm04', n: 'Der Tanz um Lautenbruck', buch: 'buch-firngau', ort: 'lautenbruck', kind: 'story', sub: 'Lautenbruck, Frühling 1252 · Die Fehde beenden',
    intro: [
      R('meinloh', 'Herr Meinloh sitzt in seinem Haus und schaut vom höchsten Fenster raus. Der Putz ist frisch, das Banner neu. Kommt nur herauf! Er bleibt sich treu.', 'froh'),
      R(U, 'Eine Burg nimmt man von oben, von unten oder durch die Tür. Von unten ist nass, von oben ist hoch. Ich habe Rüstmeister dabei, die zimmern Euch einen Widder, und Leitern, falls die Tür klemmt.'),
      R('vater', 'Ich habe Lautenbruck verputzt, Kind. Unter dem Putz ist wenig. Die Südwestecke hält keine zwölf Steine aus. Sag ihm nicht, dass du das von mir hast.'),
      R('spieler', 'Wer mit uns am selben Tisch sitzt, dem reicht am Ende vielleicht ein Handschlag – wenn nicht, hält meine Klinge.'),
    ],
    outro: WORT.m04,
    map: { gen: { name: 'Lautenbruck', size: 224, seed: 9, template: 'fluss', players: 2, season: 0, sites: 2, camps: 0, wild: 0.4, rich: 0.6, woods: 0.55, only: true, ops: [
      { op: 'start', i: 0, x: 60, z: 160 }, { op: 'start', i: 1, x: 160, z: 64 }, ...tor(5, 176), ...tor(218, 44),
      { op: 'hill', x: 34, z: 62, r: 22, h: 6.5 }, { op: 'hill', x: 192, z: 176, r: 24, h: 6.5 },
      { op: 'road', pts: [[6, 176], [38, 172], [86, 168], [124, 166], [146, 134], [156, 98]] }, { op: 'road', pts: [[56, 136], [70, 96], [84, 62]] },
      { op: 'site', x: 124, z: 166, good: 'wood', n: 20, name: 'Gerstwang' }, { op: 'site', x: 84, z: 56, good: 'stone', n: 12, name: 'Lodenried' }, { op: 'herd', x: 42, z: 96, n: 6 }, { op: 'herd', x: 168, z: 138, n: 6 }] } },
    players: [ich({ preset: 'rich', gold: 1500, goods: { wood: 220, stone: 140, iron: 6, pitch: 10, bow: 10, spear: 8, mace: 6, leather: 8 }, food: { apple: 90, bread: 90, cheese: 40 }, people: 34, rank: 2, maxRank: 3, troops: { archer: 10, maceman: 8, spearman: 8, ladder: 4, engineer: 4 } }), herr('meinloh', 1, { start: 1, preset: 'normal', people: 26, team: 1, troops: { archer: 4, maceman: 2 }, castle: 'meinloh-a' })],
    prep: [{ pl: 1, castle: 'meinloh-a', phase: 4, guard: 1.3 }, { pl: 0, steps: [...ZINNWART, ['b', 'siegeyard', -13, -11, 0], ['b', 'shrine', 16, 6, 0], ['near', 'house', 8, 8, 1], ['near', 'woodcutter', -24, -12, 2], ['near', 'orchard', 20, -8, 2], ['near', 'cabbage', -24, 8, 1]] }],
    opt: { events: false, peace: wo(16), start: zeit(2) },
    goals: [
      { ...eins(gesetzt('frieden'), { k: 'kill', who: 1 }), txt: 'Mit Meinloh von Lautenbruck fertigwerden', hint: 'Rüstmeister bauen Widder, Mangen und Ebenhöhen im Feld. Das Tor ist der kurze Weg, die Leiter der stille. Einen dritten kennt nur, wer sich einladen lässt.' },
      Z('sites', 'Kür: Gerstwang und Lodenried unter Schutz stellen', { n: 2, opt: 1, once: 1, hint: 'Beide Dörfer liefern Holz und Stein fürs Belagerungsgerät.' }),
      Z('stat', 'Kür: dabei weniger als dreißig Leute verlieren', { s: 'lost', n: 30, below: true, opt: 1, keep: 1 }),
    ],
    trig: [
      um(0, sag(U, 'Acht Kolben, acht Spieße, zehn Bögen, vier Leitern, vier Rüstmeister. Und ich. Wir können warten und mehr werden, aber er kann das auch.')),
      um(6, ...sofern(geladen, { a: 'trupp', who: 1, units: { maceman: 3, archer: 2 }, x: 156, z: 84, nach: [124, 166], quiet: 1 }, sag(U, 'Meinlohs Knechte ziehen nach Gerstwang ums Bauholz. Wer zuerst auf dem Dorfplatz steht, zimmert schneller.', 124, 166))),
      um(10, ...sofern(geladen, sag('meinloh', 'Herr Meinloh übt den ganzen Tag. Er ficht im Hof, so gut er mag. Wann kommt Ihr denn? Der Braten steht. Er trocknet aus, wenn’s später geht.'))),
      ...WENDE.m04,
      wenn({ k: 'stat', s: 'lost', n: 12 }, ...sofern(verraten, sag(U, 'So wird es ein kurzer Krieg. Zieht die Leute zurück, baut zwei Mangen außer Bogenweite und klopft erst die Schützen von der Mauer. Danach klopfen wir an.'))),
      wenn(ramApproach, { a: 'szene', id: 'm04.widder' }),
      wenn(alle({ k: 'near', x: 160, z: 94, r: 14, n: 6 }, offeneFehde), ...sofern(gesetzt('m04.widder'), sag('meinloh', 'Da seid Ihr ja! Wie ungeniert! Herr Meinloh fühlt sich hofiert.'))),
    ],
    fail: [], tips: ['Der Widder braucht drei Rüstmeister und das Tor. Schützen dahinter halten die Zinnen leer.', 'Mangen zerlegen dünne Mauern aus sicherer Entfernung. Lautenbrucks Mauern sind dünn.'],
  },
];
