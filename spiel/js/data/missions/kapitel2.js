// Kapitel II, Das Tal: Salz, Weiler, Schnee und Feuer.
import { R, Z, B, U, sag, welle, flagge, neu, um, wenn, nach, weg, rest, alle, gesetzt, sofern, tor, ich, herr, statist, wo, zeit } from './kit.js';
import { ZINNWART, DORF } from './burgen.js';
import { WENDE, WORT } from './wendepunkte.js'; // Entscheidungen und ihre Folgen

const BARTEL = [178, 98], ANGER = [36, 44], LEUTE = ['engineer', 'xbowman', 'spearman']; // Ziel des Geleitzugs; Koehlerdorf im Wald; wer im Geleitzug mitgeht

export const KAPITEL2 = [
  {
    id: 'm05', n: 'Das weiße Gold', ort: 'salzau', kind: 'story', sub: 'Salzstraße, Sommer 1252: drei Geleitzüge schützen',
    intro: [
      R('richenza', 'Richenza Siederin. Ich habe Salz, Marktbrugg hat keines, und dazwischen liegt Wald mit Leuten drin. Bringt drei Züge heil hinüber. Ich zahle je Zug. Lest ruhig auch die Rückseite.', 'froh'),
      R(B, 'Ich habe die Rückseite gelesen. Sie ist länger als die Vorderseite und handelt überwiegend von uns.', 'besorgt'),
      R(U, 'Salz auf Karren, Schirmwände drumherum, Schritttempo. Man hört sie eine Stunde, ehe man sie sieht. Die Räuber hören das auch.'),
      R('spieler', 'Drei Züge, drei Hinterhalte. Wir schicken diesmal Späher vor die Karren statt hinterher.'),
    ],
    outro: [
      R('richenza', 'Pünktlich, trocken, fast vollzählig. Eine Freude. Der dritte Zug war übrigens kein Salz. Es waren Bolzen für die Brüder von Zwieselburg. Absatz neun, Rückseite.', 'froh'),
      R(B, 'Wir haben also unseren nächsten Gegner beliefert. Mit Rabatt.', 'zornig'),
      R('richenza', 'Ich nenne keine Kunden. Aber eine Dame aus den Bergen bezahlt seit Jahren alle Seiten zugleich. Sie zahlt pünktlich und friert nie. Das sage ich Euch umsonst. Merkt Euch das Datum.'),
    ],
    map: { gen: { name: 'Salzstraße', size: 192, seed: 23, template: 'wald', players: 1, season: 1, wild: 0.5, rich: 0.6, woods: 0.75, only: true, ops: [
      { op: 'start', i: 0, x: 96, z: 64 }, ...tor(5, 112), ...tor(186, 96), { op: 'road', pts: [[6, 112], [34, 110], [62, 100], [92, 98], [120, 104], [150, 98], [178, 97]] },
      { op: 'road', pts: [[95, 83], [93, 91], [92, 98]] }, { op: 'road', pts: [[62, 100], [65, 114], [66, 122]] },
      { op: 'prop', k: 'boulder', x: 49, z: 99, s: 1.2 }, { op: 'prop', k: 'boulder', x: 53, z: 98, s: 1.0 },
      { op: 'prop', k: 'boulder', x: 133, z: 108, s: 1.2 }, { op: 'prop', k: 'log', x: 137, z: 109, r: 0.5 },
      { op: 'site', x: 66, z: 128, good: 'wood', n: 18, name: 'Tannreut' },
      { op: 'forest', x: 48, z: 96, r: 10, d: 0.75 }, { op: 'forest', x: 134, z: 112, r: 11, d: 0.75 }, { op: 'clear', x: BARTEL[0], z: BARTEL[1], r: 9 }, { op: 'herd', x: 60, z: 40, n: 6 }] } },
    players: [ich({ preset: 'rich', gold: 900, goods: { wood: 160, stone: 90, iron: 4, bow: 10, spear: 8, mace: 4, leather: 6 }, food: { apple: 80, bread: 80, cheese: 40 }, people: 32, rank: 3, maxRank: 3, troops: { archer: 6, spearman: 6 } }),
      statist('richenza', { team: 0 }), { name: 'Bartel Grosch', sex: 'm', color: 3, ai: null, nokeep: true, start: 99, team: 0 }, statist('zwiesel', { team: 3 })],
    prep: [{ pl: 0, steps: [...ZINNWART, ['near', 'shrine', -4, 26, 1], ['b', 'lookout', 30, 33, 0], ['near', 'house', 8, 8, 1], ['near', 'woodcutter', -24, -12, 2], ['near', 'orchard', 20, -8, 2], ['near', 'dairy', -26, 4, 1]] },
      { pl: 2, x: BARTEL[0], z: BARTEL[1], steps: [['near', 'market', -7, -10, 1], ['near', 'stock', 0, -9, 1], ['near', 'house', -8, 6, 1], ['near', 'house', -2, 7, 1], ['near', 'inn', 4, 6, 1], ['guard', 'militia', 2, [-3, -4]]] }], // Handelshof vor den Toren von Marktbrugg
    opt: { events: false, raids: false, illness: false, start: zeit(2, 1) },
    goals: [
      // nur Leute zaehlen: ein Karren, dessen Knechte tot sind, bliebe sonst ewig stehen und die Mission ohne Ausgang
      Z('near', 'Dreizehn von Richenzas Leuten heil nach Marktbrugg bringen', { pl: 1, u: LEUTE, x: BARTEL[0], z: BARTEL[1], r: 11, n: 13, once: 1, wo: { x: BARTEL[0], z: BARTEL[1], n: 'Handelshof Marktbrugg' }, do: [flagge('salz')], hint: 'Drei Züge mit je zwei Karren und sechs bis sieben Leuten. Schickt Truppen voraus: Räuber sitzen gern dort, wo der Wald bis an die Straße reicht.' }),
      { ...weg(3, 'zug3', 'ueberfall'), txt: 'Die letzten Wegelagerer vertreiben', hint: 'Sie tragen Rot und Weiß und streiten beim Angreifen.' },
      Z('site', 'Kür: Tannreut unter Schutz stellen', { name: 'Tannreut', opt: 1, once: 1, do: [{ a: 'goods', of: { wood: 30, bow: 4 } }, sag(U, 'Die Leute in Tannreut kennen jeden Wechsel im Forst. Sie legen uns vier Bögen und geschlagenes Holz bereit.', 66, 128)] }),
    ],
    trig: [
      um(0, sag('richenza', 'Der erste Zug fährt in sechs Wochen los, vom Westtor. Bis dahin dürft Ihr gern nervös sein, das steht Euch.')),
      um(3, sag(U, 'Der Weg zum Westtor ist lang. Schickt die Leute jetzt los, dann stehen sie da, wenn der Zug kommt, und nicht umgekehrt.', 8, 112)),
      um(6, { a: 'wave', who: 1, units: { mantlet: 2, xbowman: 2, spearman: 2 }, gate: 0, tgt: 2, quiet: 1, fest: 1 }, sag('richenza', 'Zug eins ist unterwegs. Bitte nicht erschrecken, wenn es knirscht. Das sind die Räder.', 8, 112)),
      wenn({ k: 'near', pl: 1, x: 40, z: 108, r: 9, n: 3 }, { a: 'wave', who: -2, units: { bandit: 5 }, x: 50, z: 95, go: 0, quiet: 1 }, sag(U, 'Sie kommen aus dem Wald, gleich links der Straße!', 50, 97)),
      nach({ k: 'near', pl: 1, x: BARTEL[0], z: BARTEL[1], r: 11, n: 3 }, 0.5, { a: 'gold', n: 350 }, sag('kaufmann', 'Salz! Echtes Salz! Und kaum Pfeile drin. Hier ist der Anteil, zählt nach, ich bin sonst beleidigt.', BARTEL[0], BARTEL[1])),
      nach({ k: 'near', pl: 1, u: 'mantlet', x: BARTEL[0], z: BARTEL[1], r: 8, n: 1 }, 0.125, { a: 'szene', id: 'm05.salzweg', ohne: { k: 'time', n: wo(25) } }),
      um(14, sag('richenza', 'Zug zwei fährt in zwei Wochen los, wieder vom Westtor. Wer ihn dort abholt, muss ihn unterwegs nicht suchen.', 8, 112)),
      um(16, { a: 'wave', who: 1, units: { mantlet: 2, xbowman: 2, spearman: 2 }, gate: 0, tgt: 2, quiet: 1, fest: 1 }, sag('richenza', 'Zug zwei. Etwas schwerer. Die Räuber haben inzwischen lesen gelernt, fürchte ich.', 8, 112)),
      um(17.5, { a: 'wave', who: -2, units: { bandit: 6, poacher: 3 }, x: 50, z: 94, go: 0, quiet: 1 }), um(19.5, { a: 'wave', who: -2, units: { bandit: 5, poacher: 2 }, x: 135, z: 112, go: 0, quiet: 1 }, sag(U, 'Diesmal warten sie an zwei Stellen. Wie unhöflich.', 135, 112)),
      um(23, { a: 'gold', n: 350 }), um(25, sag('richenza', 'Zug drei fährt in zwei Wochen los. Westtor, frühmorgens, ohne Fragen.', 8, 112)), um(26, sag('zwiesel', 'Der dritte Zug gehört uns! – Wir kaufen ihn doch. – Dann ist es umso billiger!')),
      um(27, { a: 'wave', who: 1, units: { mantlet: 2, xbowman: 3, spearman: 2 }, gate: 0, tgt: 2, quiet: 1, fest: 1 }, sag('richenza', 'Zug drei. Bitte nicht unter die Plane schauen. Es ist nichts darunter, was Euch freut.', 8, 112)),
      um(28.4, { a: 'wave', who: 3, units: { maceman: 4, archer: 3, spearman: 3 }, x: 52, z: 94, go: 0 }), um(30.6, { a: 'wave', who: 3, units: { maceman: 5, archer: 4, axeman: 2 }, x: 136, z: 112, go: 0, quiet: 1 }, sag('zwiesel', 'Jetzt! – Ich sagte: warten! – Du sagtest: jetzt! – Ich sagte: gleich!', 136, 112), flagge('zug3')),
      ...rest(3, 'zug3', 'ueberfall', 4, sag('zwiesel', 'Wir gehen heim. – Wer hat das gesagt? – Du. – Dann gehen wir erst recht heim!')),
    ],
    fail: [{ ...alle(gesetzt('zug3'), { k: 'flag', f: 'salz', below: true }, { k: 'units', pl: 1, u: LEUTE, n: 13, below: true }), txt: 'Zu wenige Wagen haben es geschafft. Richenza hat die Vertragsstrafe schon ausgefüllt, das Datum stand bereits darin.' }],
    wucht: { 3: 1.25 }, tips: ['Holt jeden Zug schon am Westtor ab. Von der Burg bis dorthin brauchen Fußleute fast zwei Wochen.', 'Die Karren warten nicht auf Euch. Truppen vor dem Zug räumen den Weg, Truppen dahinter räumen nur auf.', 'Unter Bäumen sieht man Räuber spät. Ein Bogenschütze am Waldrand sieht sie früher.'],
  },
  {
    id: 'm06', n: 'Fünf Weiler und zwei Brüder', ort: 'zwieselburg', kind: 'story', sub: 'Zwieselburg, Herbst 1252: Weiler sammeln und halten',
    intro: [
      R('zwiesel', 'Alle Weiler am See gehören uns! – Mir. – Uns! – Dir gehört nur das Ufer. – Dann gehört mir auch der Fisch!', 'zornig'),
      R(B, 'Sechs Dörfer liegen rund um den See. Jedes liefert, was es hat, und keines will zu den Brüdern, weil dort jeder Bescheid doppelt kommt, einmal so und einmal andersherum.'),
      R(U, 'Wer fünf davon hält, hat das Tal. Wer sechs hält, hat zu viele Verwandte. Ein paar Mann auf jeden Dorfplatz, und die Brüder rechnen sich den Rest selbst aus. Getrennt.'),
      R('spieler', 'Ein Tal hält nicht mit dem Rechtstitel, sondern mit Leuten auf den Plätzen. Besetzt fünf Dörfer, bevor die Brüder sich einig werden.'),
    ],
    outro: [
      R('zwiesel', 'Wir geben nach. – Ich nicht. – Dann gebe ich für dich mit nach. – Das darfst du gar nicht!', 'besorgt'),
      R(B, 'Die Weiler haben Euch den Schutz des Tals anvertraut. Dafür stellen sie Wachen und liefern Vorräte. Ein Schulze hat mit einem Bierrand gesiegelt. Der hält besser als Wachs.', 'froh'),
    ],
    map: { gen: { name: 'Zwieseler See', size: 192, seed: 64, template: 'see', players: 2, season: 2, wild: 0.5, rich: 0.6, woods: 0.6, only: true, ops: [
      { op: 'start', i: 0, x: 46, z: 128 }, { op: 'start', i: 1, x: 146, z: 58 }, ...tor(5, 150), ...tor(186, 40),
      { op: 'road', pts: [[46, 108], [41, 96]] }, { op: 'road', pts: [[44, 74], [62, 44], [102, 30]] }, { op: 'road', pts: [[68, 138], [92, 154], [136, 132], [160, 108]] },
      { op: 'site', x: 38, z: 84, good: 'cheese', n: 12, name: 'Haferschwand' }, { op: 'site', x: 92, z: 160, good: 'ale', n: 4, name: 'Hopfwang' }, { op: 'site', x: 142, z: 128, good: 'wheat', n: 10, name: 'Gerstwang' }, { op: 'site', x: 66, z: 38, good: 'wood', n: 22, name: 'Kienreut' }, { op: 'site', x: 108, z: 28, good: 'stone', n: 12, name: 'Immenwang' }, { op: 'site', x: 164, z: 104, good: 'iron', n: 4, name: 'Lodenried' },
      { op: 'herd', x: 40, z: 40, n: 7 }, { op: 'herd', x: 150, z: 160, n: 7 }] } },
    players: [ich({ preset: 'rich', gold: 1100, goods: { wood: 200, stone: 140, iron: 6, pitch: 8, bow: 8, spear: 8, mace: 4, leather: 4 }, food: { apple: 80, bread: 90, cheese: 40 }, people: 30, rank: 3, maxRank: 3, troops: { archer: 6, spearman: 6 } }), herr('zwiesel', 2, { start: 1, team: 1, people: 18, castle: 'zwiesel-a' })],
    prep: [{ pl: 1, castle: 'zwiesel-a', phase: 2 }, { pl: 0, steps: [...ZINNWART, ['near', 'house', 8, 8, 1], ['near', 'woodcutter', -24, -12, 1], ['near', 'orchard', 20, -8, 2]] }],
    opt: { peace: wo(20), start: zeit(2, 2) },
    goals: [
      Z('sites', 'Fünf Weiler sechs Wochen lang halten', { n: 5, hold: wo(6), hint: 'Truppen auf den Dorfplatz stellen, bis das eigene Banner weht. Eine kleine Wache lohnt sich, die Brüder kommen nachsehen.' }),
      Z('kill', 'Anderer Weg: die Zwieselburg erobern', { who: 1, opt: 1, once: 1, weg: 1, wo: { x: 146, z: 58, n: 'Zwieselburg' }, hint: 'Fällt die Burg der Brüder, gehört Euch das ganze Tal sofort ohne Wartezeit.', do: [sag(U, 'Die Zwieselburg ist unser! Ohne Burg streiten die Brüder höchstens noch um den Heimweg.'), { a: 'win' }] }),
    ],
    trig: [
      um(0, sag(U, 'Haferschwand liegt gleich im Norden, Hopfwang im Südosten. Fangt mit den nahen an, die laufen am wenigsten weg.')),
      um(5.5, sag(B, 'Die Boten der Brüder waren da. Zwei Boten, zwei Briefe, zwei Drohungen. Sie widersprechen sich, aber beide sind für uns.')),
      wenn({ k: 'sites', n: 2 }, sag('zwiesel', 'Zwei Dörfer für Zinnwart! – Eines davon war deins! – Es war unseres! – Jetzt sagt er unseres.')),
      nach({ k: 'sites', n: 3 }, 1, { a: 'trupp', who: 1, units: { maceman: 4, archer: 2 }, x: 130, z: 52, nach: [66, 38] }, sag('zwiesel', 'Da stehen Fremde auf unserem Dorfplatz! – Auf meinem! – Unsere Leute marschieren schon am Nordufer entlang!', 66, 38)),
      nach({ k: 'sites', n: 5 }, 2, { a: 'trupp', who: 1, units: { maceman: 6, archer: 4, spearman: 2 }, x: 144, z: 76, nach: [142, 128] }, sag('zwiesel', 'Fünf Dörfer! Jetzt kommen wir richtig. – Von der Burg nach Gerstwang. – Das solltest du nicht verraten. – Gerstwang habe ich gar nicht gesagt.', 142, 128)),
      wenn({ k: 'sites', n: 4 }, sag('zwiesel', 'Hier ist Hadmar. Allein. Hartnid schläft. Ich bringe Euch meine Hälfte des Heeres. Es ist die bessere Hälfte. Sagt ihm nichts, er merkt es frühestens am Mittwoch.'), { a: 'units', units: { maceman: 4, archer: 4 }, x: 60, z: 140 }),
      nach({ k: 'sites', n: 4 }, 3, sag('zwiesel', 'Hier ist Hartnid. Wo ist Hadmar? – Hier. – Ach so. Dann ist ja gut. – Moment.')),
    ],
    fail: [], tips: ['Weiler wechseln den Schutzherrn, wenn fremde Truppen allein auf dem Platz stehen. Zwei Spießknechte reichen gegen Spaziergänger, nicht gegen Brüder.'],
  },
  {
    id: 'm07', n: 'Der lange Winter', buch: 'buch-firngau', ort: 'seligenwang', kind: 'story', sub: 'Seligenwang, Winter 1252 auf 1253: über die Kälte kommen',
    intro: [
      R('moench', 'Der Abt sagt, der Herr werde sorgen. Ich bin Kellermeister, ich habe vorsichtshalber nachgesehen. Wir haben elf Rüben und einen Choral.', 'besorgt'),
      R(B, 'Vierzig Leute, acht Wochen bis zum Schnee, zwölf Wochen bis zum Tau. Im Winter wächst alles nur halb so schnell, nur der Hunger nicht. Ich habe die Säcke gezählt. Ich zähle sie heute noch einmal.', 'besorgt'),
      R('irmhild', 'Es wird ein langer Winter. Das spürt man hier oben zuerst. Zählt das Korn. Zählt es noch einmal. Und macht Euch keine Sorgen um mich.'),
      R('spieler', 'Solange ein Korn im Speicher liegt und kein Haus ohne Glut bleibt, geht niemand von diesem Hügel.'),
    ],
    outro: [
      R('moench', 'Der Schnee geht, und wir sind alle noch da. Der Abt spricht von einem Wunder. Ich habe das Wunder gewogen, es waren sechzig Laibe.', 'froh'),
      ...WORT.m07burga,
      R('irmhild', 'Man zeigt mir überall im Tal Eure Schutzbriefe. Ein hübsches Wappen habt Ihr. An Eurer Stelle würde ich gut auf das Siegel aufpassen.'),
    ],
    map: { gen: { name: 'Seligenwang', size: 208, seed: 19, template: 'gebirge', players: 1, season: 2, wild: 0.8, rich: 0.5, woods: 0.72, only: true, ops: [
      { op: 'start', i: 0, x: 104, z: 106 }, ...tor(98, 202), ...tor(202, 74),
      { op: 'ridge', pts: [[-4, 14], [72, 10], [148, 16], [212, 12]], w: 18, h: 12 },
      { op: 'road', pts: [[118, 92], [134, 78], [146, 66]] }, { op: 'flat', x: 148, z: 64, r: 13 }, { op: 'clear', x: 148, z: 64, r: 11 },
      { op: 'road', pts: [[86, 128], [68, 140], [54, 151]] }, { op: 'flat', x: 52, z: 152, r: 7 }, { op: 'clear', x: 52, z: 152, r: 6 },
      { op: 'prop', k: 'log', x: 51.5, z: 151.5, r: 0.4, s: 1.2 }, { op: 'prop', k: 'boulder', x: 53.5, z: 153, s: 1.0 },
      { op: 'herd', x: 64, z: 72, n: 7 }, { op: 'herd', x: 148, z: 146, n: 6 }, { op: 'pack', x: 48, z: 158, n: 3 }] } },
    players: [ich({ preset: 'normal', gold: 420, goods: { wood: 110, stone: 40 }, food: { apple: 60, bread: 40, cheese: 20 }, people: 40, rank: 3, maxRank: 3, troops: { spearman: 4, archer: 3 } }), { name: 'Kloster Seligenwang', sex: 'm', color: 3, ai: null, nokeep: true, start: 99, team: 0 }],
    prep: [{ pl: 0, steps: [...DORF, ['wall', 'palisade', [[-20, 5], [-20, -18], [20, -18], [20, 5]]], ['near', 'cabbage', 18, 4, 1], ['near', 'armoury', -10, -6, 1]] },
      { pl: 1, x: 148, z: 64, steps: [['b', 'church', -4, -4, 0], ['b', 'bees', 3, -2, 0], ['b', 'shrine', -5, 5, 0], ['wall', 'wallLow', [[-9, 7], [-9, -7], [11, -7], [11, 7]], { gap: 0.25 }]] }],
    opt: { events: false, raids: false, peace: wo(30), start: zeit(2, 2, 4) },
    goals: [
      Z('survive', 'Bis zum Tauwetter durchhalten', { n: wo(20), hint: 'Acht Wochen Herbst, zwölf Wochen Winter. Halbe Rationen strecken die Vorräte, drücken aber die Stimmung.' }),
      Z('all', 'Nach dem ersten Schnee sechzig Brote für das Kloster bereithalten', { of: [{ k: 'time', n: wo(8) }, { k: 'goods', g: 'bread', n: 60 }], once: 1, wo: { nah: 'au', n: 'Aue für den Weizenanbau' }, hint: 'Weizenfeld, Mühle, Backhaus, oder ein gut gefüllter Beutel auf dem Markt.', do: [{ a: 'honour', n: 20 }, sag('moench', 'Sechzig Laibe! Behaltet sie. Der Abt wollte nur wissen, ob es so viel Brot noch gibt. Er schläft jetzt besser.')] }),
      Z('near', 'Kür: den eingeschneiten Klosterwagen im Südwestwald bergen', { x: 52, z: 152, r: 7, n: 3, opt: 1, once: 1, wo: { x: 52, z: 152, n: 'Eingeschneiter Wagen' }, hint: 'Im Südwesten bewachen Wölfe den liegengebliebenen Mehlwagen der Brüder. Schickt drei Bewaffnete hin.', do: [{ a: 'goods', of: { flour: 10, wood: 28, candle: 6 } }, { a: 'honour', n: 15 }, sag('moench', 'Unser Mehlwagen! Ich hatte ihn schon unter „Erfroren“ verbucht. Zehn Sack Mehl und trockenes Holz sollen Euer sein.', 52, 152)] }),
      Z('food', 'Kür: einmal 150 Vorräte im Speicher', { n: 150, opt: 1, once: 1 }),
      Z('people', 'Kür: am Ende noch vierzig Leute', { n: 40, opt: 1, keep: 1 }),
    ],
    trig: [
      um(0, sag(B, 'Jäger, Fischer und Kühe kümmern sich wenig um den Kalender. Äpfel schon. Ich wollte es nur gesagt haben.')),
      um(4, { a: 'event', id: 'beetles' }, sag(B, 'Kornkäfer. Ausgerechnet jetzt. Ich habe sie gezählt, dann habe ich mich hingesetzt.')),
      um(8, { a: 'weather', k: 'snow', t: 2400 }, sag('irmhild', 'Da ist er. Hört Ihr, wie still es wird?')),
      um(10, { a: 'event', id: 'wolves' }, sag(U, 'Wölfe am Waldrand. Sie sehen nicht aus, als wollten sie sich nur aufwärmen.')),
      um(12, { a: 'szene', id: 'm07.hund' }),
      ...WENDE.m07,
      um(14, { a: 'event', id: 'beetles' }, sag(B, 'Die Käfer sind zurück. Sie haben Verwandte mitgebracht.')),
      um(15, { a: 'event', id: 'wolves' }), um(16, { a: 'weather', k: 'snow', t: 1200 }, sag(B, 'Die Hälfte ist geschafft. Es ist nur die falsche Hälfte. Die zweite ist immer länger.')),
      um(23, sag('moench', 'Der Schnee ist fort, der Winter also vorbei. Nur der Abt fragt noch jeden Morgen nach den sechzig Broten. Er fragt sehr höflich. Das macht es schlimmer.')),
      um(29, sag(B, 'Mehl, Mühle, Backhaus. Oder der Markt. Mehr Wege zum Brot kenne ich nicht, und ich habe diesen Winter viele gesucht.')),
      um(19, sag('moench', 'Es tropft vom Dach! Ich habe noch nie so gern nasse Füße gehabt.')),
    ],
    fail: [{ k: 'people', n: 26, below: true, txt: 'Zu viele sind fortgezogen. Zurück blieben leere Häuser und eine sehr gründliche Vorratsliste.' }],
    tips: ['Ein Markt macht aus Holz und Stein notfalls Brot.', 'Jägerhütte und Fischerhütte arbeiten im Winter wie immer. Garten und Feld bringen nur gut die Hälfte.'],
    hard: { players: [ich({ preset: 'normal', gold: 260, goods: { wood: 80, stone: 30 }, food: { apple: 40, bread: 30, cheese: 10 }, people: 40, rank: 3, maxRank: 3, troops: { spearman: 4 } }), { name: 'Kloster Seligenwang', sex: 'm', color: 3, ai: null, nokeep: true, start: 99, team: 0 }] },
  },
  {
    id: 'm08', n: 'Fieber und Feuer', ort: 'kohlstatt', kind: 'story', sub: 'Rand der Kohlstatt, Sommer 1253: Seuche und Brandstifter',
    intro: [
      R('hiltrud', 'Dreihundert Buchen. Meine. Euer Siegel auf der Quittung. Wer Holz stiehlt, lernt Feuer.', 'zornig'),
      R(B, 'Wir haben keine dreihundert Buchen. Wir haben nicht einmal dreihundert Stühle. Irgendwer schreibt Quittungen in unserem Namen, und er hat eine schönere Schrift als ich.', 'zornig'),
      R(B, 'Außerdem geht seit gestern das Fieber um. Eines nach dem anderen wäre mir lieber gewesen. Heilerin, Brunnen, Leute an die Eimer.', 'besorgt'),
      R('spieler', 'Wenn uns jemand fremde Siegel stiehlt, reden wir mit den Köhlern, statt ihre Meiler niederzubrennen.'),
    ],
    outro: [
      R('hiltrud', 'Drei Meiler dampfen. Eure Leute gesund, meine auch. Den Schreiber finde ich. Oder Ihr. Wer ihn zuerst hat, lässt etwas übrig.', 'neutral'),
      R(B, 'Ich habe die falsche Quittung studiert. Saubere Zahlen, gestochene Ränder, und unten zwei Pfennig für den Staub. Es gibt im ganzen Gau nur einen, der Staub berechnet.', 'zornig'),
    ],
    map: { gen: { name: 'Am Rand der Kohlstatt', size: 160, seed: 41, template: 'wald', players: 1, season: 1, wild: 0.5, rich: 0.5, woods: 1, only: true, ops: [
      { op: 'start', i: 0, x: 88, z: 88 }, ...tor(154, 96), ...tor(60, 154), { op: 'forest', x: ANGER[0], z: ANGER[1] - 9, r: 12, d: 0.8 }, { op: 'forest', x: ANGER[0] - 11, z: ANGER[1] + 4, r: 10, d: 0.8 }, { op: 'flat', x: ANGER[0], z: ANGER[1], r: 9 }, { op: 'clear', x: ANGER[0], z: ANGER[1], r: 9 }, { op: 'road', pts: [[88, 78], [70, 64], [52, 52], ANGER] }, { op: 'camp', x: 132, z: 132 }, { op: 'clear', x: 132, z: 132, r: 7 }, { op: 'road', pts: [[106, 102], [120, 118], [132, 132]] }, { op: 'herd', x: 122, z: 50, n: 6 }] } },
    players: [ich({ preset: 'rich', gold: 750, goods: { wood: 130, stone: 70, bow: 6, spear: 8 }, food: { apple: 80, bread: 60, cheese: 40 }, people: 44, rank: 4, maxRank: 4, troops: { archer: 6, spearman: 6 } }), statist('hiltrud', { team: 1 })],
    prep: [{ pl: 0, steps: [...DORF, ['near', 'house', 14, -14, 1], ['b', 'barracks', 7, -12, 0], ['wall', 'wall', [[-21, 4], [-21, -18], [21, -18], [21, 4]]], ['b', 'turret', -22, -19, 0], ['b', 'turret', 20, -19, 0]] },
      { pl: 1, x: ANGER[0], z: ANGER[1], steps: [['b', 'house', -9, -6, 0], ['b', 'house', 5, -6, 0], ['b', 'woodcutter', -8, 4, 0], ['b', 'brazier', -2, -2, 0], ['b', 'brazier', 3, -1, 0], ['b', 'brazier', 1, 3, 0]] }],
    opt: { events: false, raids: false, start: zeit(3, 1) },
    goals: [
      Z('build', 'Eine Heilerin ins Dorf holen', { b: 'healer', n: 1, wo: { bei: 'house', n: 'Mitten ins Dorf' }, hint: 'Sie geht von Haus zu Haus. Weniger Unrat und ein Badehaus helfen ihr sehr.' }),
      Z('build', 'Drei Brunnen im Dorf', { b: 'well', n: 3, wo: { bei: 'house', n: 'Zwischen die Häuser' }, hint: 'Brunnen zwischen die Holzhäuser stellen. Eine Feuerwache löscht noch schneller.' }),
      Z('flag', 'Den Streit mit Hiltrud beilegen', { f: 'friede', hint: 'Im Augenblick redet sie nur mit Fackeln. Löscht, haltet durch und wartet auf jemanden, der sie kennt.' }),
      Z('camps', 'Kür: das Brandstifterlager im Südostwald ausheben', { opt: 1, once: 1, wo: { x: 132, z: 132, n: 'Pechlager im Südosten' }, hint: 'Im Südosten hortet eine Schar Pechfässer und geschlagenes Holz.', do: [{ a: 'goods', of: { wood: 35, pitch: 10 } }, sag(U, 'Fünfunddreißig Scheit Holz und zehn Fässer Pech aus dem Versteck geholt. Das wärmt wenigstens unsere eigenen Kessel.', 132, 132)] }),
      Z('people', 'Kür: am Ende noch fünfunddreißig Leute', { n: 35, opt: 1, keep: 1 }),
    ],
    trig: [
      um(0, { a: 'event', id: 'sickness' }, { a: 'units', who: -2, units: { bandit: 3, firebug: 2 }, x: 132, z: 132 }, sag(U, 'Brandstifter mögen keine Zeugen. Stellt nachts ein paar Leute an die Höfe. Und tagsüber auch, die hier haben keine festen Zeiten.')),
      um(3, welle(1, { firebug: 2, ranger: 2 }, { x: 60, z: 56 }), sag('hiltrud', 'Riecht Ihr das? Das sind wir.')), um(3.8, sag(U, 'Die schießen aus dem Gebüsch! Nicht davor stehen bleiben. Alle zusammen, Angriff, mitten hinein, dann ist es kein Gebüsch mehr, sondern ein Gespräch.')),
      um(5, { a: 'event', id: 'rats' }), um(6, sag('adelheid', 'Adelheid von Labenau. Ich höre, bei Euch hustet es. Ich schicke zwei Feldscher und Suppe. Und redet mit Hiltrud. Sie beißt nicht. Sie räuchert nur.'), { a: 'units', units: { medic: 2 }, x: 88, z: 100 },
        neu(Z('near', 'Mit drei Leuten das Köhlerdorf im Nordwesten aufsuchen', { x: ANGER[0], z: ANGER[1], r: 7, n: 3, once: 1, wo: { x: ANGER[0], z: ANGER[1], n: 'Hiltruds Köhlerdorf' }, hint: 'Der Weg führt durch den Wald. Nicht angreifen, nur hingehen. Hiltrud achtet auf so etwas.', do: [
          sag('hiltrud', 'Zu Fuß. Ohne Fackel. Gut. Da, die Quittung. Euer Siegel. Seht selbst.', ANGER[0], ANGER[1]), sag(B, 'Das ist nicht unsere Schrift. Unsere Schrift kann keiner lesen.'),
          { a: 'team', who: 1, team: 0 }, neu({ ...weg(-2, 'brand', 'soeldner'), txt: 'Mit Hiltrud die Brandstifter ohne Lohn vertreiben', hint: 'Sie kommen in zwei Wochen aus Osten und Süden. Hiltruds Waldschützen stehen auf Eurer Seite.' }), flagge('friede'), sag('hiltrud', 'Dann hat uns einer beide verkauft. Seine Söldner stehen schon im Wald, ohne Lohn und mit Pech. Heute löschen wir zusammen.'),
          { a: 'units', who: 1, units: { ranger: 5, axeman: 3 }, x: 78, z: 80 }] }))),
      um(8, { a: 'event', id: 'sickness' }, sag(B, 'Noch mehr Fieber. Ich habe Tee gekocht. Keiner will ihn. Das Fieber auch nicht, hoffe ich.')),
      um(11, ...sofern(gesetzt('friede'), welle(1, { firebug: 3, ranger: 3, axeman: 2 }, { x: 60, z: 60, quiet: 1 }), sag('hiltrud', 'Noch keiner da gewesen. Also noch einmal Feuer. Ich kann das den ganzen Sommer.'))), um(16, { a: 'event', id: 'sickness' }), nach(gesetzt('friede'), 2, { a: 'wave', who: -2, units: { firebug: 3, axeman: 5 }, gate: 0 }, { a: 'wave', who: -2, units: { firebug: 3, axeman: 4, bandit: 4 }, gate: 1, quiet: 1 }, flagge('brand'), sag('hiltrud', 'Da. Zwei Haufen. Den mit dem Pech zuerst.')),
      ...rest(-2, 'brand', 'soeldner', 4.5, sag('hiltrud', 'Der Rest sitzt im Moor und hat kein trockenes Holz mehr. Das kenne ich. Das gibt sich.')),
    ],
    fail: [{ k: 'people', n: 20, below: true, txt: 'Erst das Fieber, dann das Feuer, dann die Stille. Das Dorf ist verlassen.' }],
    tips: ['Hiltrud kommt nach elf Wochen noch einmal mit Pech, falls bis dahin niemand mit ihr geredet hat.', 'Waldschützen sieht man im Wald nur, solange sie schießen. Mit dem Angriffsbefehl hineinzugehen ist gesünder, als davor zu warten.', 'Holzhäuser zünden ihre Nachbarn an. Eine Kachel Abstand und ein Brunnen wirken Wunder.'],
  },
];
