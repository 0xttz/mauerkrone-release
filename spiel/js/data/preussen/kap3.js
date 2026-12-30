// Kapitel 3: Ein Haus aus Ton. Nogatufer, April 1276 bis Martini 1280. Du bist Heinrich von Wilnow, der Bauherr. Blatt mit Belegen: docs/KAPITEL-STAND.md. Regeln: js/sim/preussen-ton.js
import { R, Z, sag, wenn, nach, ich, gesetzt } from '../missions/kit.js';
import { PARTEIEN } from '../parteien.js';
import { karteKap3, ORTE3, BAU, HOEFE } from './karten-kap3.js';

const KF = 'kropf', GE = 'geseke', KP = 'kropelto', WI = 'widego', frage = id => ({ a: 'frage', id }), mittel = (was, o) => ({ a: 'mittel', was, ...o }), am = (ab, ...tun) => wenn({ k: 'datum', ab }, ...tun), ziel = (k, txt, o) => ({ a: 'goal', goal: Z(k, txt, o) }), wert = (f, n = 1) => ({ k: 'mittel', f, n }), bei = k => [ORTE3[k].x, ORTE3[k].z], buch = (b, v) => ({ k: 'buch', b, v }), alle = (...of) => ({ k: 'all', of });

export const KAP3 = {
  id: 'mb3', n: 'Ein Haus aus Ton', ort: 'marienburg', kind: 'preussen', kapitel: 3, sub: 'An der Nogat, April 1276 bis Martini 1280', spielmittel: 'ton', standBei: [1500, 5200, 9800],
  intro: [
    R(KP, 'Hier ist eine Furt. Deshalb wohnen wir hier. Letzte Woche kam ein Mann mit einem Seil und hat unsere Häuser vermessen. Er war freundlich. Vor fünf Jahren hat es hier gebrannt, danach fragt man Freundliche nicht, wozu.', 'besorgt'),
    R(KF, 'Item eine Urkunde, gegeben am 27. April 1276. Item eine Stadt. Bisher besteht sie aus einem Pfarrer, ein paar Kaufleuten und Zuversicht. Item ein Haus für den Konvent. Das besteht nur aus Zuversicht.'),
    R(GE, 'Stein gibt es hier keinen. Lehm schon. Lehm ist nichts anderes als Stein, der noch Zeit braucht. Ein Jahr, wenn man es richtig macht.', 'froh'),
    R(KF, 'Und wenn man es falsch macht?'),
    R(GE, 'Auch ein Jahr.'),
  ],
  outro: [
    R('chronist62', 'Da wurde die Burg, die Zantir hieß, an Namen und Ort verwandelt, denn Marienburg nannte man sie seither.'),
    R(KP, 'Mein Enkel sagt, es sei schön. Er ist sechs und kennt es nicht anders. Er heißt Johannes. So haben sie ihn getauft.'),
    R('schreiberin', 'Item ein Haus, vier Flügel geplant, anderthalb gebaut. Mit diesem Haus beginnt mein Buch. Es wird sich herausstellen, dass man es besser etwas teurer gebaut hätte.'),
  ],
  map: { gen: karteKap3() },
  players: [ich({ fest: true, name: 'Heinrich von Wilnow', sex: 'm', color: 5, arms: PARTEIEN.orden.wappen, partei: 'orden', nokeep: true, start: 0, lordAt: { x: 142, z: 118 }, gold: 0, rank: 1, maxRank: 1, people: 0, locked: ['stairs', 'gate1', 'gateWood', 'lookout', 'turret', 'towerSq', 'pit', 'logs', 'brazier', 'oil', 'kennel', 'stock', 'woodcutter', 'forester', 'quarry', 'oxpost', 'ironmine', 'pitchery', 'market', 'granary', 'orchard', 'cabbage', 'dairy', 'hunter', 'fisher', 'piggery', 'wheat', 'mill', 'bakery', 'hopyard', 'brewery', 'inn', 'bowyer', 'shafter', 'tanner', 'smith', 'armourer', 'bees', 'chandler', 'house', 'well', 'healer', 'chapel', 'nightman', 'ratter', 'bridge', 'wall', 'wallLow', 'palisade', 'moat', 'pitchline'] })],
  opt: { kalender: { ab: '1276-04-27', tag: 8.5 }, peace: 0, events: false, raids: false, crime: false, rats: false, waste: false, illness: false },
  tod: 'Der Bauherr ist tot. Der Nachfolger will lieber in Holz bauen.',
  prep: [{ pl: 0, x: 154, z: 112, steps: [['b', 'house', 0, 6, 0], ['b', 'house', 6, 6, 0], ['b', 'house', 12, 6, 0], ['near', 'shrine', 14, 4, 1], ['guard', 'militia', 24, [-4, 2], { st: 'hold' }]] }, { pl: 0, x: ORTE3.ofen.x, z: ORTE3.ofen.z, steps: [['b', 'bakery', -2, -7, 0], ['b', 'bakery', 4, -7, 0], ['b', 'brazier', 2, -9, 0]] }, { pl: 0, x: 175, z: 92, steps: [['near', 'woodcutter', 0, 0, 1]] }, { pl: 0, x: 118, z: 70, steps: [['near', 'stock', 0, 0, 1]] }, { pl: 0, x: 95, z: 81, steps: [['near', 'well', 0, 0, 1]] }, { pl: 0, x: BAU.x, z: BAU.z, steps: HOEFE.map(([x, z]) => ['b', 'house', x - BAU.x, z - BAU.z, 0]) }],
  goals: [
    Z('flag', 'Bring den Konvent bis Martini 1280 unter ein Dach', { f: 'einzugFertig', n: 1, hint: 'Ringmauer, Kapelle, Nordflügel, Pultdächer, in dieser Reihenfolge. Gemauert wird von März bis November, wo deine Leute am Bauplatz stehen und Ziegel liegen.' }),
    Z('mittel', 'Finde guten Ton: Lass drei Gruben proben', { f: 'proben', n: 3, once: 1, opt: 1, hint: 'Schick drei Leute zu jeder Grube. Nach einer Viertelminute wissen sie, ob der Ton taugt. Gestochen wird erst im Winter.' }),
  ],
  fragen: {
    hoefe: { who: KP, txt: 'Fünf Höfe, dreißig Leute. Wir stehen genau dort, wo dein Seil liegt. Man hat uns gesagt, wir dürften bleiben oder gehen. Man hat uns nicht gesagt, wer das entscheidet.', frist: 900, sonst: 1, wahl: [
      { n: 'Abbrechen und umsiedeln', d: 'Der Bau wird gerade und billiger. Kropeltos Leute gehen und mit ihnen alles, was sie über den Fluss wissen.', buch: ['kap3.hoefe', 'umgesiedelt'], tun: [mittel('hoefe', { weg: 1 }), sag(KP, 'Meine Mutter hat die Tür mitgenommen. Nur die Tür. Ich habe sie nicht gefragt, wozu.')] },
      { n: 'Wohnen lassen und darum herum bauen', d: 'Die Ringmauer braucht ein Fünftel mehr Ziegel. Sechs Leute helfen mit, und jemand sagt dir, wann das Wasser kommt.', buch: ['kap3.hoefe', 'geblieben'], tun: [mittel('hoefe', {}), sag(KP, 'Dann wohnen wir also in deiner Burg. Oder du baust auf unserem Hof. Das kommt auf die Seite an, von der man schaut.')] }] },
    recht: { who: KF, txt: 'Ein Siedler und einer von den Prußen streiten um ein Rind. Die Handfeste sagt: Bürger nach Kulmer Recht, Preußen und Slawen vor unser eigenes Gericht. Zwei Gerichte, ein Rind. Es steht im Hof und frisst.', frist: 800, sonst: 1, wahl: [
      { n: 'Ein Gericht für beide', kostet: 10, d: 'Beide Seiten hören zu, und zwei Leute aus der Gegend kommen dazu. Die Stadt hält Euch ihre Handfeste hin, bis Ihr zehn Mark hineinlegt.', buch: ['kap3.recht', 'eins'], tun: [mittel('gold', { n: -10 }), mittel('haende', { n: 2 }), sag(KF, 'Das Rind hat jetzt zwei Besitzer und schaut in beide Richtungen.')] },
      { n: 'Wie es geschrieben steht', d: 'Es kostet nichts. Zwei Leute von drüben kommen nicht mehr zur Arbeit.', buch: ['kap3.recht', 'zwei'], tun: [mittel('haende', { n: -2 }), sag(KF, 'Der Siedler hat gewonnen. Der andere fragte, bei welchem Gericht er eigentlich verloren habe. Darauf hatte keiner eine Antwort.')] }] },
    waise: { who: KF, txt: 'Gestern ist Berthold vom Gerüst gefallen. Er hinterlässt einen Sohn, sieben Jahre, und elf Mark. Jemand muss beide nehmen. Das Geld bleibt fünf Jahre unangetastet, so will es das Gericht.', frist: 800, sonst: 1, wahl: [
      { n: 'Das Haus nimmt beide', d: 'Elf Mark kommen in deine Kasse. Sie gehören dir nicht: Am Ende müssen sie noch da sein.', buch: ['kap3.waise', 'verwahrt'], tun: [mittel('gold', { n: 11 }), sag(GE, 'Der Junge läuft mir am Ofen nach und klopft an die Steine. Er hört es besser als ich.')] },
      { n: 'Zu Verwandten nach Elbing', d: 'Der Junge geht mit dem nächsten Schiff, das Geld auch.', buch: ['kap3.waise', 'fort'], tun: [sag(KF, 'Er hat gefragt, ob sein Vater nachkommt. Der Schiffer hat gesagt: später.')] }] },
    heilige: { who: GE, txt: 'Für das Portal wollt Ihr eine Heilige aus Ton, die Nische ist schon gemauert. Wie groß soll ich das Modell machen? Ich frage lieber vorher. Der Ofen ändert manches.', frist: 700, sonst: 0, wahl: [
      { n: 'Genau so groß wie die Nische', d: 'Was gemessen ist, ist gemessen. Kostet nichts.', buch: ['kap3.heilige', 'genau'], tun: [] },
      { n: 'Ein Zehntel größer', kostet: 6, d: 'Neues Modell, sechs Mark. Ton schwindet im Feuer, sagt man in Elbing.', buch: ['kap3.heilige', 'groß'], tun: [mittel('gold', { n: -6 })] }] },
  },
  szenen: [
    { ab: 'anfang', x: BAU.x, z: BAU.z, zeigt: 'April am Fluss: Ein Mann spannt ein Seil quer durch einen Hof, zwischen Wäsche und Hühnern hindurch. Kropelto hält ihm höflich das andere Ende.' },
    { ab: 'fertig1', x: BAU.x, z: BAU.z, zeigt: 'Der letzte Ziegel schließt den Ring. Die Kamera steigt: Von oben sieht man zum ersten Mal ein Viereck, und was darin steht oder nicht mehr steht.' },
    { ab: 'einzug', x: 134, z: 112, zeigt: 'Regen: Acht Brüder mit Glocke, Bücherkiste und Huhn gehen durch das Tor, das am falschen Platz sitzt.' },
  ],
  trig: [
    { at: 10, do: [sag(GE, 'Drei Gruben. Schickt zu jeder drei Leute und lasst sie probieren. Gestochen wird aber erst, wenn es friert: Der Frost sprengt die Klumpen, sonst springt Euch später der Ziegel.', ...bei('grubeB')), { a: 'cam', x: BAU.x, z: BAU.z, d: 70 }] },
    { at: 120, do: [frage('hoefe')] },
    wenn(alle(gesetzt('grubeA'), gesetzt('grubeB'), gesetzt('grubeC')), sag(GE, 'Natürlich liegt der gute Ton drüben. Er liegt immer drüben. Es gibt eine Furt, und es gibt Schuhe.')),
    am('1276-07-01', sag(KF, 'Bis zum Winter gibt es nichts zu brennen. Hebt das Ufer an und schlagt Holz. Ein Ofen frisst mehr Holz als ein Bischof.', ...bei('ufer'))),
    am('1276-12-01', sag(GE, 'Jetzt! Alle Mann in die Grube. Lehm stechen, auf Haufen werfen, frieren lassen. Je kälter, desto besser. Nur nicht für uns.', ...bei('grubeC'))),
    wenn(alle({ k: 'datum', ab: '1276-12-20' }, buch('kap1.hinaus', 'durch')), mittel('haende', { n: 2 }), sag(KF, 'Zwei Neue sind da, aus Königsberg. Im Hungerwinter hat man sie durch den Ring gehen lassen, da waren sie Kinder. Sie wollen hier etwas aufbauen, sagen sie.')),
    wenn(alle({ k: 'datum', ab: '1277-01-10' }, buch('kap2.karren', 'gefahren')), mittel('haende', { n: 2 }), sag(KF, 'Einer aus Natangen ist da, mit seinem Sohn und einem Karren. Unsere Leute hätten ihn einmal fahren lassen, sagt er. Er hat Brot mitgebracht.')),
    am('1277-03-01', sag(GE, 'Der Frost ist raus, der Lehm ist mürbe. In den Sumpf damit, Wasser drauf und treten. Barfuß. Wer singt, tritt länger.', ...bei('sumpf'))),
    wenn(alle({ k: 'datum', ab: '1279-07-20' }, buch('kap3.waise', 'fort')), sag(KF, 'Aus Elbing schreibt jemand für den Jungen: Er lernt Seiler. Er fragt, ob das Gerüst noch steht.')),
    wenn(gesetzt('fertig1'), { a: 'szene', id: 'mb3.ziegelring' }),
    wenn(gesetzt('flut1277'), sag(KF, 'Das war das Wasser. Es kommt jedes Frühjahr, und jedes Mal tut es überrascht.')),
    am('1277-06-01', sag(GE, 'Streichen! Lehm in die Lade, glatt ziehen, umdrehen, unters Schilfdach. Fünftausend am Tag schafft ein Guter mit drei Helfern. Wir haben keinen Guten.', ...bei('streich'))),
    am('1277-07-10', frage('recht')),
    am('1277-09-01', sag(GE, 'Jetzt der Ofen. Stapeln, zumauern, anzünden, beten. Den ersten Brand verdirbt jeder. Ich sage es vorher, dann ärgert Ihr Euch nur einmal.', ...bei('ofen'))),
    am('1277-10-25', sag(KF, 'Wo schon Mauer steht, gehören vor dem Winter Bretter drauf. Zwanzig Holz. Der Frost nimmt mehr.')),
    wenn(gesetzt('brand1'), sag(GE, 'Hört Ihr das? So klingt ein guter Stein. Und so klingt der Rest. Den Rest werfen wir in den Tümpel, da sieht ihn keiner.', ...bei('ofen'))),
    am('1278-05-10', mittel('unfall'), frage('waise')), wenn(alle({ k: 'datum', ab: '1278-08-01' }, buch('kap3.hoefe', 'geblieben')), sag(KP, 'Störche auf der Mauer. Zwei. Sie haben nicht gefragt, wem sie gehört. Ich mag sie.', BAU.x, BAU.z)), wenn(alle({ k: 'datum', ab: '1278-08-01' }, buch('kap3.hoefe', 'umgesiedelt')), sag(KP, 'Störche auf eurer Mauer. Man sieht sie von dort, wo wir jetzt wohnen. Gefragt haben sie auch keinen.', BAU.x, BAU.z)),
    wenn(alle({ k: 'datum', ab: '1279-01-10' }, buch('kap3.recht', 'eins')), sag(KF, 'Das Rind hat gekalbt. Sie streiten wieder, aber im selben Raum.')), wenn(alle({ k: 'datum', ab: '1279-01-10' }, buch('kap3.recht', 'zwei')), sag(KF, 'Das Rind hat gekalbt. Das Kalb gehört auch dem Siedler. Der andere hat nicht mehr gefragt.')), wenn(alle({ k: 'datum', ab: '1279-07-20' }, buch('kap3.waise', 'verwahrt')), sag(GE, 'Der Junge hat heute zum ersten Mal allein gestrichen. Vierzig Stück, alle schief. Ich habe sie trotzdem in den Ofen getan, ganz nach außen.', ...bei('streich'))),
    nach(wert('schritt', 1), 0.6, sag(KF, 'Das Tor sitzt nicht da, wo es im Plan sitzt. Der Plan ist geduldig, das Tor war schneller.', BAU.x, BAU.z)),
    wenn(wert('schritt', 2), frage('heilige')),
    nach(buch('kap3.heilige', 'genau'), 1, sag(GE, 'Die Heilige ist aus dem Ofen. Sie ist eine Handbreit zu klein und schaut, als hätte sie es gleich gewusst.', ...bei('ofen'))), nach(buch('kap3.heilige', 'groß'), 1, sag(GE, 'Die Heilige ist aus dem Ofen. Sie passt. Ich habe zweimal hingesehen.', ...bei('ofen'))),
    wenn(wert('schritt', 3), sag(GE, 'Nordflügel. In einem Ziegel im ersten Stock steckt der Tritt von einem Reh. Es ist über die nassen Ziegel gelaufen. Ich habe ihn nach außen gedreht.', BAU.x, BAU.z)),
    am('1279-04-01', { a: 'flag', f: 'zantir' }, sag(WI, 'Man sagte mir, die Burg Zantir werde abgetragen. Ich bemerkte es, als mir beim Morgengebet der Regen ins Buch fiel. Die Steine kommen mit dem Schiff. Ich wohne noch hier.', ...bei('anleger')), ziel('flag', 'Hol die alten Ziegel aus Zantir', { f: 'zantirWeg', n: 1, opt: 1, once: 1, hint: 'Leute zum Anleger schicken. Alte Ziegel kommen sofort, neue erst nächstes Jahr.' })),
    wenn(gesetzt('zantirWeg'), sag(WI, 'Heute haben sie das letzte Stück Wand geholt. Es war das, an dem mein Bett stand.', ...bei('anleger'))),
    am('1280-01-15', sag(KF, 'Dieses Jahr zu Martini zieht der Konvent um. Es gibt keinen anderen Ort mehr, an dem er schlafen könnte. Ich sage es nur.')),
    am('1280-08-15', sag(KF, 'Noch ein Vierteljahr. Brüder fragen nach ihren Kammern. Ich habe gesagt: luftig.')),
    wenn(gesetzt('einzug'), { a: 'szene', id: 'mb3.einzug' }, { a: 'cam', x: BAU.x, z: BAU.z, d: 44 }),
  ],
  fail: [{ k: 'all', of: [{ k: 'datum', ab: '1280-11-11' }, { k: 'flag', f: 'dach', n: 1, below: true }], txt: 'Martini 1280. Der Konvent steht im Regen vor einem Haus ohne Dach. Der Landmeister sagt nichts, er schreibt es nur auf.' }],
  tips: ['Ein Ziegel braucht vier Jahreszeiten. Was im Winter nicht gestochen wird, fehlt im nächsten Herbst.', 'Gemauert wird, wann immer Ziegel liegen und es nicht friert. Lass ein paar Leute einfach am Bauplatz stehen.', 'Das Hochwasser nimmt alles, was tief liegt: Lehm, Masse, Rohlinge und einen Teil vom Holz. Gebrannte Ziegel lässt es liegen.'],
};
