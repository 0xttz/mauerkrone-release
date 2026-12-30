// Kapitel III, Das Siegel: ein Buendnis mit Quittung, neun Seile in der Nacht und zwei Fronten.
import { R, Z, B, U, sag, welle, flagge, neu, um, wenn, nach, weg, rest, alle, eins, gesetzt, frist, tor, ich, herr, statist, wo, zeit } from './kit.js';
import { FESTE, GRABEN } from './burgen.js';
import { WENDE, WORT } from './wendepunkte.js'; // Entscheidungen und ihre Folgen

const LAGER = [72, 182];                                              // Zelte der Soeldner vor dem Suedtor (Hauptburg 72,144)
export const KERKER = [91, 73], SCHREIBSTUBE = [114, 75], SEIL = [62, 136]; // Kargenstein (Hauptburg 102,82)

export const KAPITEL3 = [
  {
    id: 'm09', n: 'Brief und Siegel', buch: 'buch-firngau', ort: 'labenau', kind: 'story', sub: 'Labenau, Herbst 1253: ein Bündnis mit Kleingedrucktem',
    intro: [
      R('herzog', 'Wir, Ruprecht, Herzog, wünschen Frieden. Vogt Ortlieb bedauert den Schreibfehler mit den Quittungen und stellt Euch zum Trost Söldner vor das Tor. Holt gemeinsam die Dörfer zurück, die zu Frau Adelheid übergelaufen sind. Gesiegelt und gesandet, zwei Pfennig für den Staub.'),
      ...WORT.m09p02,
      R(B, 'Das ist nicht … Ich meine, so schreibt der Herzog sonst nicht. Fragt mich nicht, woher ich das weiß. Fragt mich bitte wirklich nicht.', 'besorgt'),
      R('vater', 'Der Vogt hat mich in sein Lager gebeten, ich soll dort eine Mauer begutachten. In einem Zeltlager. Nun, Arbeit ist Arbeit. Ich nehme das Lot mit.'),
    ],
    outro: [
      R('adelheid', 'Die Dörfer kamen zu mir, weil ich noch Korn hatte. Ihr habt Wachen, ich habe Korn. Teilen wir beides, dann können wir uns Ortliebs Söldner sparen. Setzt Euch. Der Eintopf ist noch heiß.', 'froh'),
      R('ortlieb', 'Der Steinmetz sitzt auf Kargenstein, Kammer vier, mit Seeblick. Kost und Logis werden berechnet. Zahlbar in allem, was Ihr habt.', 'zornig'),
      ...WORT.m09burga,
      R('spieler', 'Seit Hofstatt schleppt dieser Vogt seine Rechnungen hinter uns her. Diesmal zahlen wir nicht mit Gold, sondern holen meinen Vater selbst aus der Kammer.', 'zornig'),
    ],
    map: { gen: { name: 'Labenauer See', size: 240, seed: 72, template: 'see', players: 2, season: 2, wild: 0.5, rich: 0.6, woods: 0.55, only: true, ops: [
      { op: 'start', i: 0, x: 72, z: 144 }, { op: 'start', i: 1, x: 182, z: 72 }, { op: 'flat', x: 72, z: 144, r: 33 },
      { op: 'lake', pts: [[132, 114, 24], [116, 98, 16]], isle: [132, 112, 9] },
      ...tor(76, 234), ...tor(5, 120),
      { op: 'road', pts: [[76, 233], [74, 200], [72, 170]] }, { op: 'road', pts: [[72, 126], [64, 108], [58, 90]] }, { op: 'road', pts: [[6, 120], [36, 122], [62, 130]] }, { op: 'road', pts: [[76, 170], [104, 174], [132, 176], [164, 160], [186, 146]] },
      { op: 'site', x: 58, z: 88, good: 'cheese', n: 14, name: 'Haferschwand' }, { op: 'site', x: 132, z: 176, good: 'wheat', n: 12, name: 'Gerstwang' }, { op: 'site', x: 188, z: 144, good: 'wood', n: 20, name: 'Lodenried' }, { op: 'herd', x: 34, z: 186, n: 6 }, { op: 'flat', x: LAGER[0], z: LAGER[1] + 2, r: 14 }, { op: 'clear', x: LAGER[0], z: LAGER[1], r: 11 }, { op: 'ter', x: LAGER[0] + 7, z: LAGER[1], r: 8, k: 0 }] } },
    players: [ich({ preset: 'rich', gold: 1600, goods: { wood: 240, stone: 160, iron: 10, pitch: 16, ale: 10, wheat: 20, bow: 10, xbow: 4, spear: 8, mace: 6, leather: 8 }, food: { apple: 90, bread: 120, cheese: 60 }, people: 46, rank: 4, maxRank: 4, troops: { archer: 10, spearman: 8, maceman: 6 } }),
      statist('ortlieb', { team: 0 }), herr('adelheid', 1, { start: 1, team: 1, castle: 'adelheid-a', people: 40, troops: { archer: 4 } })],
    prep: [{ pl: 2, castle: 'adelheid-a', phase: 5 }, { pl: 1, x: LAGER[0], z: LAGER[1], steps: [['zelt', 'ram', -9, 3], ['zelt', 'catapult', 7, -2], ['zelt', 'mantlet', -8, 8], ['zelt', 'catapult', 7, 4], ['b', 'bannerpole', 5, -5, 0], ['b', 'bannerpole', -10, -4, 0], ['b', 'brazier', 4, 2, 0]] }, { pl: 0, steps: [...FESTE, ...GRABEN, ['near', 'house', -14, 12, 2], ['near', 'house', 10, 12, 2], ['near', 'inn', -17, -14, 1], ['near', 'chapel', -14, -5, 1], ['near', 'shrine', -10, -24, 1], ['near', 'woodcutter', -34, -10, 2], ['near', 'orchard', 32, -8, 2], ['near', 'wheat', 34, 8, 1], ['near', 'mill', 14, -2, 1], ['near', 'bakery', 14, 3, 1]] }],
    opt: { events: false, peace: wo(60), start: zeit(3, 2) },
    goals: [
      Z('sites', 'Zwei Dörfer am See zurückholen', { n: 2, once: 1, orte: [[58, 88], [132, 176]], hint: 'Haferschwand liegt im Norden, Gerstwang im Südosten. Ein paar Leute auf den Dorfplatz stellen und warten.' }),
      Z('flag', 'Die Rechnung für Ortliebs Söldner klären', { f: 'quitt', wo: { x: LAGER[0], z: LAGER[1] }, hint: 'Für den Sold müsst Ihr kein Gold zurücklegen. Behaltet das Lager vor dem Südtor im Auge.' }),
      Z('stat', 'Kür: weniger als fünfzig Leute verlieren', { s: 'lost', n: 50, below: true, opt: 1, keep: 1 }),
    ],
    trig: [
      { at: 10, do: [{ a: 'wave', who: 1, units: { axeman: 6, javelin: 5, ranger: 4 }, x: LAGER[0], z: LAGER[1], go: 0, quiet: 1, feind: 1 }, sag('ortlieb', 'Söldner, geliehen, nach Köpfen und Tagen berechnet. Bitte nicht zerkratzen. Die Zelte stehen auf Eurem Grund, die Pacht verrechne ich mit der Höflichkeit.', ...LAGER)] },
      um(5, sag(B, 'Ortliebs Leute zählen nachts unsere Fackeln. Sie sagen, das sei für die Abrechnung.')),
      wenn(eins({ k: 'sites', n: 2 }, { k: 'time', n: wo(13) }), flagge('faellig'), sag(U, 'Die Zelte drüben stehen mit der Öffnung zu uns. So zeltet man nicht neben Freunden. Ich habe ein paar Schützen aufs Tor geschickt. Es schadet ja nicht.', ...LAGER)),
      nach(gesetzt('faellig'), 3, { a: 'szene', id: 'm09.verrat' }, { a: 'team', who: 1, team: 2 },
        welle(1, { axeman: 5, maceman: 5, archer: 5 }, { x: LAGER[0], z: LAGER[1] + 8 }), flagge('verrat'), neu({ ...weg(1, 'pfand', 'soeldner'), txt: 'Ortliebs Söldner vom Hof jagen', wo: { x: LAGER[0], z: LAGER[1] }, hint: 'Zugbrücke und Tor schließen sich von selbst. Es kommen noch mehr, mit Widder und Mange.' })),
      wenn(weg(1, 'pfand', 'soeldner'), flagge('quitt')),
      nach(gesetzt('verrat'), 1, sag(B, 'Er hat den Meister. Und unseren zweitbesten Kochtopf. Ich bin sehr ruhig. Ich bin nie so ruhig.')),
      nach(alle(gesetzt('verrat'), { k: 'bldgone', who: 2, b: 'keep', below: true }), 2.4, { a: 'team', who: 2, team: 0 }, { a: 'units', units: { spearman: 10, archer: 8, medic: 2 }, x: 70, z: 112 }, sag('adelheid', 'Kinder, was ist denn das für ein Lärm. Ich schicke Euch Leute und Verbandszeug. Über die Dörfer reden wir nach dem Essen.', 70, 112)),
      nach(alle(gesetzt('verrat'), { k: 'bldgone', who: 2, b: 'keep' }), 3, sag(B, 'Frau Adelheid hätte uns jetzt geholfen. Nur steht ihre Burg nicht mehr. Ich sage das ganz ohne Vorwurf.')),
      nach(gesetzt('verrat'), 5, welle(1, { ram: 1, catapult: 1, axeman: 8, maceman: 6, javelin: 6, ranger: 4 }, { gate: 0 }), flagge('pfand'), sag('ortlieb', 'Die Kosten dieses Angriffs trägt der Verlierer. Bitte lasst das Tor heil, es steht schon auf meiner Liste.')),
      ...rest(1, 'pfand', 'soeldner', 4.5, sag('ortlieb', 'Ich breche ab. Der Tagessatz für Söldner steigt im zweiten Monat, und zwar unverschämt.')),
    ],
    fail: [], wucht: { 1: 0.65 }, tips: ['Wer einem Verbündeten nicht traut, stellt ihm keine Falle. Er stellt nur ein paar Bögen mehr aufs Tor.', 'Ein Wassergraben hält Widder und Leitern auf, solange ihn niemand zuschüttet.'],
  },
  {
    id: 'm10', n: 'Neun Seile', buch: 'buch-firngau', ort: 'kargenstein', kind: 'story', sub: 'Kargenstein, Spätherbst 1253: ein Handstreich bei Nacht',
    intro: [
      ...WORT.m10burga,
      R(B, 'Holt Euren Vater. Und bringt Ortliebs Hauptbuch mit. Darin steht, wer in den letzten drei Jahren wen bezahlt hat. Es liegt in der Zehntscheune. Dort liegt alles, was ihm lieb ist.', 'besorgt'),
      R(U, 'Ich bleibe hier. Ich habe es versucht. Man hört mich.', 'besorgt'),
      R('spieler', 'Kein offener Sturm diesmal. Neun Seile im Schatten, meinen Vater aus dem Turm und das Hauptbuch aus der Scheune.'),
    ],
    outro: [
      R('vater', 'Kammer vier hatte Seeblick, das stimmt. Durch die Fuge. Ich habe ihm aufgeschrieben, wo er nachbessern muss. Er wollte es auf die Rechnung setzen.', 'froh'),
      R(B, 'Das Hauptbuch. Meinlohs Kriegskasse, das Silber der Räuber, Hiltruds Quittungen, die Bolzen der Brüder. Alles aus einer Hand, alles mit blauem Band. Links steht immer nur ein Buchstabe: I.', 'zornig'),
      R('irmhild', 'Ihr wart nachts unterwegs, höre ich. Bei der Kälte. Ihr solltet auf Euch achten. Ich tue es jedenfalls.'),
    ],
    map: { gen: { name: 'Kargenstein', size: 192, seed: 15, template: 'hochebene', players: 2, season: 2, wild: 0.2, rich: 0.4, woods: 0.72, sites: 0, camps: 0, only: true, ops: [
      { op: 'start', i: 0, x: SEIL[0], z: SEIL[1] }, { op: 'start', i: 1, x: 102, z: 82 }, ...tor(96, 186), ...tor(186, 92),
      { op: 'ridge', pts: [[-4, 16], [62, 12], [134, 18], [196, 14]], w: 18, h: 12 },
      { op: 'road', pts: [[96, 185], [99, 128], [102, 104]] }, { op: 'road', pts: [[185, 92], [134, 88], [120, 84]] }, { op: 'forest', x: 70, z: 66, r: 13, d: 0.7 }, { op: 'forest', x: 98, z: 46, r: 13, d: 0.7 }, { op: 'forest', x: 60, z: 110, r: 14, d: 0.75 }, { op: 'boulder', x: 52, z: 94 }, { op: 'boulder', x: 76, z: 48 }] } },
    players: [ich({ nokeep: true, start: 0, preset: 'poor', gold: 0, rank: 4, maxRank: 4 }), { name: 'Vogt Ortlieb von Kargenstein', sex: 'm', lord: 'ortlieb', color: 7, ai: null, team: 1, start: 1, preset: 'normal', people: 14, maxRank: 4, troops: { militia: 4 } },
      { name: 'Nachtwache von Kargenstein', sex: 'm', color: 7, ai: null, nokeep: true, start: 99, team: 1 }],
    prep: [{ pl: 2, x: KERKER[0], z: KERKER[1] + 3 }, { pl: 1, x: 98, z: 130, steps: [['near', 'shrine', 0, 0, 1]] }, { pl: 1, castle: 'ortlieb-b', rot: 0, phase: 4, guard: 0.7 }, // Heimat der Nachtwache ist der Kerker: dorthin laeuft der Alarm
      { pl: 1, steps: [['b', 'gate1', 1, -18, 0], ['near', 'dungeon', -12, -10, 1], ['near', 'tithe', 9, -10, 1], ['near', 'house', -12, 8, 1], ['streife', 'militia', 3, [[-8, 22], [10, 22]]], ['streife', 'militia', 2, [[-6, -8], [7, -8]]], ['streife', 'archer', 2, [[-28, -20], [-28, 16]]], ['streife', 'spearman', 2, [[-24, 34], [24, 34]]]] }],
    opt: { events: false, raids: false, illness: false, crime: false, musik: 'intrigue', hour: 23.2, start: zeit(3, 2, 10) },
    goals: [
      Z('near', 'Drei Leute heimlich zum Kerker bringen', { x: KERKER[0], z: KERKER[1] + 2, r: 3.7, n: 3, once: 1, wo: { x: KERKER[0], z: KERKER[1] + 2 }, hint: 'Umgeht die Burg im Wald und klettert im Norden neben dem Küchentor über die Steinmauer. An Palisaden hält kein Haken. Zwei Streifen laufen ihre Runden, wartet sie ab.', do: [
        { a: 'units', units: { engineer: 1 }, x: KERKER[0], z: KERKER[1] + 2, vip: 'korbinian', nam: 'Meister Korbinian', hp: 220 }, flagge('meister'), sag('vater', 'Ihr habt Euch Zeit gelassen. Ich habe derweil die Fugen geprüft. Er spart am Mörtel. Klettern werde ich übrigens nicht. Ich gehe durchs Küchentor, wie jeder Handwerker. Nehmt mich gleich mit, die Wache kommt nachsehen.', ...KERKER),
        neu(Z('near', 'Das Hauptbuch aus der Zehntscheune holen', { x: SCHREIBSTUBE[0], z: SCHREIBSTUBE[1], r: 3.7, n: 1, once: 1, wo: { x: SCHREIBSTUBE[0], z: SCHREIBSTUBE[1] }, hint: 'Die Zehntscheune steht östlich der Hauptburg.', do: [sag(B, 'Das ist es! Ledereinband, Messingecken, Fettfleck auf Seite eins. Und jetzt nichts wie raus.', ...SCHREIBSTUBE), flagge('buch')] })),
        neu({ ...alle(gesetzt('buch'), { k: 'near', x: SEIL[0], z: SEIL[1], r: 9, n: 3 }, { k: 'near', x: 102, z: 82, r: 25, n: 1, below: true }, { k: 'units', u: 'engineer', n: 1 }), txt: 'Mit dem Meister durchs Küchentor hinaus und zurück zu den Seilen', wo: { x: SEIL[0], z: SEIL[1] }, orte: [[103, 64], SEIL], hint: 'Zwei Kletterer auf das Küchentor im Norden stellen: Wo oben niemand von Ortlieb steht, öffnet es sich von innen. Treffpunkt ist der Waldrand im Südwesten.' })] }),
      Z('units', 'Kür: mit zehn Leuten heimkehren', { n: 10, opt: 1, keep: 1 }),
    ],
    trig: [
      { at: 10, do: WENDE.m10(...SEIL) },
      um(3, sag('ortlieb', 'Wer hat Fackel elf angezündet? Fackel elf ist für Feiertage!')),
      wenn(alle(gesetzt('meister'), { k: 'units', u: 'engineer', n: 1 }), { a: 'szene', id: 'm10.ausbruch', x: KERKER[0], z: KERKER[1] + 2 }),
      nach(gesetzt('meister'), 1, sag('ortlieb', 'Die Zelle ist leer! Das sind acht Pfennig Leerstand! Alarm! Der Alarm geht auf Eure Kosten!'), welle(1, { militia: 5, spearman: 3 }, { x: 102, z: 94, tgt: 2, quiet: 1 })),
      nach(gesetzt('meister'), 1.4, sag('raeuberin', 'Sie laufen alle zum Kerker. Dann laufen wir anderswohin.')),
      nach(gesetzt('buch'), 1, welle(1, { militia: 3, spearman: 2 }, { x: 92, z: 80, quiet: 1 }), sag('raeuberin', 'Jetzt darf gerannt werden!')),
      um(12, sag('raeuberin', 'Der Hahn hat schon einmal geschluckt. Noch vier Wochen, wie Ihr Herrschaften die Zeit so zählt.')),
    ],
    fail: [
      frist(16, 'Es wird hell. Ortlieb steht am Fenster und zählt Euch. Er kommt auf genug.'),
      { ...alle(gesetzt('meister'), { k: 'units', u: 'engineer', n: 1, below: true }), txt: 'Der Meister sitzt wieder in Kammer vier. Diesmal ohne Fuge.' },
      { ...alle({ k: 'time', n: 40 }, { k: 'units', u: ['climber', 'ranger'], n: 1, below: true }), txt: 'Alle erwischt. Ortlieb stellt Kost und Logis in Rechnung, je Kopf und Nase.' },
    ],
    tips: ['Mauersteiger klettern an jeder Steinmauer hoch: auf die Mauerkrone klicken, warten, bis alle oben sind, dann in den Hof hinunter. Oben sollte dabei niemand stehen, der etwas dagegen hat.', 'Ein Tor öffnet sich, sobald eigene Leute auf dem Torhaus stehen und die Wache dort fort ist.'],
  },
  {
    id: 'm11', n: 'Hammer und Kelle', ort: 'quaderau', kind: 'story', sub: 'Zwischen Quaderau und Erzwang, Frühling 1254: zwei Fronten',
    intro: [
      R('gerwig', 'Meister Korbinian ist frei? Dann erwarte ich ihn. Ich habe eine Kuppel, die er sehen muss. Lehnt Ihr ab, sehe ich mir Eure Mauern an, aus zweihundert Schritt.', 'neutral'),
      R('eberwin', 'Gerwigs Mauern drücken auf meinen Berg. Steht im Brief. Ihr steht dazwischen. Hört Ihr das Klopfen?', 'zornig'),
      R(B, 'Beide haben Post bekommen, am selben Tag, mit demselben blauen Band. Dem einen schreibt sie, der andere grabe. Dem anderen, der eine drücke. Und beide wohnen eine Stunde von uns entfernt, nur in entgegengesetzter Richtung.', 'zornig'),
    ],
    outro: [
      R('gerwig', 'Seite einundvierzig, gleicher Tag, gleiche Summe. Man hat uns gegeneinander vermauert. Das ist handwerklich gut gemacht. Ich verzeihe es trotzdem nicht.', 'zornig'),
      R('eberwin', 'Gerwig, wir schwören den Landfrieden. Greift Irmhild dich an, komm ich mit meinen Leuten. Hand drauf. Wasch sie nachher, ist Kohle dran.'),
      R('spieler', 'Schluss mit den Briefen aus fremder Feder. Wer den Frieden im Gebirge will, steht ab heute mit uns auf derselben Seite.'),
      R('vater', 'Eben haben sie noch aufeinander geschossen. Jetzt gründen sie einen Bund und du sollst ihr Aufgebot führen. Kind, der Landvogt will die Schenkung von Zinnwart sehen.', 'besorgt'),
    ],
    map: { gen: { name: 'Zwischen Quaderau und Erzwang', size: 192, seed: 14, template: 'gebirge', players: 3, season: 0, wild: 0.4, rich: 0.75, woods: 0.5, only: true, ops: [
      { op: 'start', i: 0, x: 96, z: 118 }, { op: 'start', i: 1, x: 152, z: 54 }, { op: 'start', i: 2, x: 40, z: 54 }, { op: 'flat', x: 96, z: 118, r: 31 }, ...tor(186, 96), ...tor(5, 96), ...tor(96, 186),
      { op: 'road', pts: [[96, 185], [96, 154], [96, 136]] }, { op: 'road', pts: [[76, 124], [58, 132], [42, 136]] }, { op: 'road', pts: [[116, 124], [134, 132], [148, 136]] }, { op: 'road', pts: [[56, 52], [76, 38], [97, 32], [118, 38], [136, 52]] },
      { op: 'site', x: 97, z: 30, good: 'iron', n: 4, name: 'Kienreut' }, { op: 'site', x: 150, z: 136, good: 'stone', n: 14, name: 'Lodenried' }, { op: 'site', x: 40, z: 136, good: 'wood', n: 22, name: 'Tannreut' }, { op: 'boulder', x: 82, z: 34 }, { op: 'boulder', x: 112, z: 34 }, { op: 'clear', x: 40, z: 98, r: 9 }, { op: 'clear', x: 152, z: 98, r: 9 }] } },
    players: [ich({ preset: 'rich', gold: 2600, goods: { wood: 360, stone: 260, iron: 14, pitch: 24, ale: 14, wheat: 24, bow: 10, xbow: 8, spear: 8, pike: 4, mace: 8, sword: 4, mail: 8, leather: 10 }, food: { apple: 90, bread: 150, cheese: 80 }, people: 54, rank: 5, maxRank: 5, troops: { archer: 12, xbowman: 6, spearman: 8, pikeman: 4, maceman: 6, engineer: 4 } }),
      herr('gerwig', 1, { start: 1, team: 1, castle: 'gerwig-a', people: 36, troops: { archer: 4, swordsman: 3 } }), herr('eberwin', 1, { start: 2, team: 2, castle: 'eberwin-a', people: 36, troops: { archer: 4, maceman: 4 } })],
    prep: [{ pl: 1, castle: 'gerwig-a', phase: 4 }, { pl: 2, castle: 'eberwin-a', phase: 4 }, { pl: 0, steps: [...FESTE, ...GRABEN, ['near', 'house', -14, 12, 2], ['near', 'house', 10, 12, 2], ['near', 'inn', -17, -14, 1], ['near', 'chapel', -14, -5, 1], ['near', 'shrine', -10, 22, 1], ['near', 'woodcutter', -34, -10, 2], ['near', 'woodcutter', -24, 18, 1], ['near', 'orchard', 32, -8, 2], ['near', 'wheat', 34, 8, 1], ['near', 'mill', 14, -2, 1], ['near', 'bakery', 14, 3, 1], ['near', 'smith', -17, -8, 1]] }],
    opt: { peace: wo(20), start: zeit(4) },
    goals: [
      { ...eins({ k: 'kill', who: 1 }, { k: 'kill', who: 2 }), txt: 'Gerwig oder Eberwin bezwingen', orte: [[152, 54], [40, 54]], hint: 'Einer genügt, der andere lässt dann mit sich reden. Eberwins Stollen enden am Wassergraben, Gerwigs Geschütze an einem beherzten Ausfall.' },
      Z('build', 'Kür: zwei weitere Rund- oder Vierecktürme bauen', { b: ['towerSq', 'towerRd'], n: 6, opt: 1 }),
    ],
    trig: [
      um(0, sag(B, 'Bis beide fertig gerüstet sind, haben wir noch etwas Zeit. Sie mögen einander noch weniger als uns. Das ist unsere beste Mauer.')),
      um(5, sag('gerwig', 'Ich habe Eure Südmauer durch das Fernrohr … durch die hohle Hand betrachtet. Zwei Finger. Zwei!')),
      um(7, { a: 'wave', who: 1, units: { spearman: 3 }, x: 106, z: 34, tgt: 2, quiet: 1, fest: 1 }, { a: 'wave', who: 2, units: { spearman: 3 }, x: 90, z: 34, tgt: 1, quiet: 1, fest: 1 }, sag('gerwig', 'Das Eisen bei Kienreut liegt näher an meinen Öfen, Eberwin! Haltet Eure Stollen daraus!', 97, 32)),
      um(8, sag('eberwin', 'Heute Granit. Morgen Lehm. Übermorgen Ihr.')),
      um(11, welle(1, { catapult: 1, swordsman: 3, maceman: 4, archer: 5 }, { gate: 0 }), sag('gerwig', 'Haltet die Leute von der Mauer fern. Ich will nur messen, wie sie fällt.')),
      um(15, welle(2, { maceman: 8, swordsman: 2, xbowman: 4 }, { gate: 1 }), sag('eberwin', 'Oben herum. Ausnahmsweise.')),
      um(21, sag('vater', 'Der eine schickt Steine, der andere Leute. Zusammen hätten sie eine Baustelle. Sagt es ihnen bloß nicht.')),
      um(28, sag(B, 'Es genügt, einen von beiden zu besuchen. Der andere liest dann ganz von selbst noch einmal seinen Brief.')),
      wenn({ k: 'stat', s: 'lost', n: 20 }, sag(U, 'Haltet ein. Wer jetzt einzeln nachläuft, kommt einzeln an. Sammelt dreißig Leute vor dem Tor, nehmt Rüstmeister für zwei Mangen mit, und dann alle auf einmal.')),
      wenn({ k: 'near', x: 152, z: 82, r: 16, n: 8 }, sag('gerwig', 'Nicht die Westecke! Die ist noch nicht verfugt!')),
      wenn({ k: 'near', x: 40, z: 82, r: 16, n: 8 }, sag('eberwin', 'Schritte. Viele. Oben. Wie unhöflich.')),
    ],
    fail: [], wucht: { 1: 0.6, 3: 0.75 }, wache: { 1: 0.6, 2: 0.8, 3: 0.72 }, tips: ['Eberwin und Gerwig bekämpfen auch einander. Wer wartet, sieht oft zu.', 'Mangen brauchen nach vierundzwanzig Würfen neuen Stein. Danach stehen sie nur noch bedeutend herum.'],
  },
];
