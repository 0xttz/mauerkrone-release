// Kapitel 1: Drei Werke. Die Einschließung Königsbergs, Dezember 1261 bis 1265. Du bist Glande, Hauptmann der Samländer.
// Blatt mit Belegen: docs/KAPITEL-STAND.md. Spielmittel: js/sim/preussen-hunger.js. Karte: karten-kap1.js
import { R, Z, sag, wenn, nach, ich, gesetzt } from '../missions/kit.js';
import { PARTEIEN } from '../parteien.js';
import { karteKap1, BURG, STADT, HOF, WALD, ANLEGER, BRUECKE, DOERFER, PLAETZE } from './karten-kap1.js';

const G = 'gilbirs', T = 'palstock', S = 'berisko', N = 'nalubo', C = 'chronist62', frage = id => ({ a: 'frage', id }), mittel = (was, o) => ({ a: 'mittel', was, ...o }), am = (ab, ...tun) => wenn({ k: 'datum', ab }, ...tun), ziel = (k, txt, o) => ({ a: 'goal', goal: Z(k, txt, o) }), wert = (f, n = 1) => ({ k: 'mittel', f, n });
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]], bei = o => [o.x, o.z], wo = (o, n) => ({ x: o.x, z: o.z, n });
const KUECHEN = [[-14, -9], [-9, -9], [6, -9], [11, -9], [-14, -2], [11, -2], [-14, 5], [11, 5], [-8, 8], [5, 8]];
const HAEUSER = [[-9, -7], [-3, -8], [3, -7], [-10, 0], [5, 0], [-8, 5], [2, 5]];

export const KAP1 = {
  id: 'mb1', n: 'Drei Werke', ort: 'koenigsberg', kind: 'preussen', kapitel: 1, sub: 'Königsberg, Dezember 1261 bis 1265', spielmittel: 'hunger', standBei: [1800, 4200, 7200], tod: 'Glande ist gefallen.',
  intro: [
    R(C, 'Sie bauten um die Burg drei Werke, so fest, dass niemand hinein noch hinaus kam. Die Brüder aßen das Vieh, dann die Pferde, dann die Häute. Viele verloren dabei die Zähne.'),
    R(N, 'Vor sieben Wintern kamen sie mit einem König und brannten, bis wir uns taufen ließen. Dann bauten sie auf unseren Hügel. Frei ist, wer getauft bleibt, sagen sie. Frei waren wir vorher auch.', 'zornig'),
    R(S, 'Stürmen? Mit Spießen gegen Mauern? Zähl die Schornsteine, Glande. Zehn. Wenn keiner mehr raucht, brauchst du keine Leiter.'),
    R(G, 'Drei Werke ringsum, damit nichts hineinkommt. Dann warten wir. Das können wir, wir sind Fischer.', 'froh'),
    R(T, 'Und wer melkt bei mir zu Hause? Ich frage nur. Ich frage jeden Tag.', 'besorgt'),
  ],
  outro: [
    R(C, 'Wie die Belagerung endete, habe ich nicht aufgeschrieben. Es fiel mir selbst auf, aber erst nach dem Binden. Später unterwarfen sie sich und gaben Geiseln, das steht da.'),
    R(S, 'Sie wollten Söhne als Geiseln. Meiner ist neun. Er hat gefragt, ob es dort Käse gibt.', 'besorgt'),
    R('schreiberin', 'Aufgeschrieben haben das alles nur ihre Gegner. Item eine Belagerung. Item zwei Seiten, davon eine mit Tinte.'),
  ],
  map: { gen: karteKap1() },
  players: [
    ich({ fest: true, name: 'Glande', sex: 'm', color: 0, arms: PARTEIEN.prussen.wappen, partei: 'prussen', nokeep: true, start: 0, lordAt: { x: HOF.x, z: HOF.z + 10 }, gold: 0, rank: 1, maxRank: 1, people: 0,
      locked: ['stairs', 'gate1', 'turret', 'towerSq', 'pit', 'logs', 'oil', 'kennel', 'stock', 'woodcutter', 'forester', 'quarry', 'oxpost', 'ironmine', 'pitchery', 'market', 'granary', 'orchard', 'cabbage', 'dairy', 'hunter', 'fisher', 'piggery', 'wheat', 'mill', 'bakery', 'hopyard', 'brewery', 'inn', 'bowyer', 'shafter', 'tanner', 'smith', 'armourer', 'bees', 'chandler', 'house', 'well', 'healer', 'chapel', 'nightman', 'ratter', 'bridge', 'wall', 'wallLow', 'moat', 'pitchline'] }),
    { name: 'Königsberg', sex: 'm', color: 5, arms: PARTEIEN.orden.wappen, partei: 'orden', ai: null, team: 1, nokeep: true, start: 99 },
    { name: 'Kreuzfahrer vom Rhein', sex: 'm', color: 3, arms: { div: 'plain', a: '#d8a421', charge: 'lion', c: '#1d1a19' }, ai: null, team: 1, nokeep: true, start: 99 },
  ],
  opt: { kalender: { ab: '1261-12-01', tag: 78 }, peace: 0, events: false, raids: false, crime: false, rats: false, waste: false, illness: false },
  prep: [
    { pl: 1, x: BURG.x, z: BURG.z, steps: [
      ['wall', 'wall', ring(-17, -13, 17, 14)], ['b', 'gate1', -1, -14, 2], ['b', 'gate1', -18, -1, 3], ['b', 'gate1', -1, 13, 0], ['b', 'towerSq', -19, -15], ['b', 'towerSq', 16, -15], ['b', 'towerSq', -19, 13], ['b', 'towerSq', 16, 13],
      ['b', 'keep', -4, -4, 0], ...KUECHEN.map(([x, z]) => ['b', 'bakery', x, z, 0]), ['b', 'chapel', -3, 7, 0], ['b', 'well', 7, -4, 0],
      ['guard', 'xbowman', 6, [0, -13], { up: 1 }], ['guard', 'xbowman', 6, [-17, 0], { up: 1 }], ['guard', 'xbowman', 6, [0, 14], { up: 1 }], ['guard', 'xbowman', 6, [17, 0], { up: 1 }], ['guard', 'swordsman', 8, [0, 6], { st: 'hold' }], ['guard', 'spearman', 12, [8, 4], { st: 'hold' }]] },
    { pl: 1, x: STADT.x, z: STADT.z, steps: [['wall', 'palisade', ring(-12, -10, 12, 11), { gap: 0.12 }], ...HAEUSER.map(([x, z]) => ['b', 'house', x, z, 0]), ['guard', 'spearman', 7, [0, 3]], ['guard', 'archer', 4, [2, 1]]] },
    { pl: 0, x: HOF.x, z: HOF.z, steps: [['b', 'stock', -8, -2, 0], ['b', 'granary', 5, -2, 0], ['b', 'house', -2, -9, 0], ['b', 'house', 5, -9, 0], ['b', 'brazier', -5, 4, 0],
      ['guard', 'spearman', 14, [-4, 10]], ['guard', 'javelin', 10, [4, 10]], ['guard', 'archer', 14, [2, 14]], ['guard', 'knight', 10, [-2, 16]]] },
    { pl: 0, x: WALD.x + 8, z: WALD.z - 6, steps: [['near', 'shrine', 0, 0, 1]] },
    // Auf jeder Seite der Burg liegt schon ein Trupp, sonst liefe die Besatzung für West und Süd fast zwei Minuten
    { pl: 0, x: PLAETZE[0].x, z: PLAETZE[0].z, steps: [['guard', 'spearman', 12, [2, -18]]] },
    { pl: 0, x: PLAETZE[1].x, z: PLAETZE[1].z, steps: [['guard', 'spearman', 10, [-17, 4]], ['guard', 'javelin', 5, [-19, 7]]] },
    { pl: 0, x: PLAETZE[2].x, z: PLAETZE[2].z, steps: [['guard', 'spearman', 10, [2, 17]], ['guard', 'javelin', 5, [5, 19]]] },
  ],
  goals: [
    Z('mittel', 'Baue drei Werke rings um die Burg', { f: 'werke', n: 3, once: 1, ui: 'build:lookout', kurz: 'Ausguck setzen, Palisade darum, vier Mann hinein', wo: { x: PLAETZE[0].x + 1, z: PLAETZE[0].z + 1, n: PLAETZE[0].n }, hint: 'Ein Werk ist ein Holzausguck mit Palisade ringsum und vier Mann darin, 26 bis 54 Schritt vor der Mauer. Näher schießen die Armbrüste, weiter weg sieht keiner das Tor. Was fehlt, steht auf der Tafel.' }),
    Z('flag', 'Entscheide, wann es genug ist', { f: 'nie', n: 1, hint: 'Steht die Brücke nach dem ersten Ausfall noch und rauchen höchstens drei Schornsteine, darfst du gehen. Je weniger es sind, desto weniger Söhne nimmt der Orden als Geiseln mit.' }),
    Z('mittel', 'Nimm die Stadt bei St. Nikolai', { f: 'stadt', n: 1, opt: 1, once: 1, wo: wo(STADT, 'Stadt bei St. Nikolai'), hint: 'Sie ist schwach befestigt, und dort wird für die Burg gebacken.' }),
  ],
  fragen: {
    stadt: { who: N, ort: [STADT.x, STADT.z + 5], txt: 'Die Stadt gehört uns. Auf der Straße stehen sechzig Leute, Bäcker, Mägde, Kinder. Treiben wir sie zur Burg, müssen die drinnen das Tor öffnen und haben sechzig Mäuler mehr.', frist: 900, sonst: 1, wahl: [
      { n: 'In die Burg treiben', d: 'Der Vorrat drinnen schwindet schneller. Eure eigenen Leute sehen dabei zu.', buch: ['kap1.stadt', 'getrieben'], tun: [mittel('leute', { k: 'stadt', v: 'getrieben' }), mittel('maul', { n: 60 }), mittel('geduld', { n: -10 }), sag(T, 'Im ersten Herbst haben wir auch welche erschlagen, die nur dastanden. Einen Priester. Irgendwer drüben zählt das mit.')] },
      { n: 'Ziehen lassen', d: 'Sie gehen nach Elbing und erzählen. Wer der Burg zu Hilfe kommt, kommt dann mit mehr Leuten.', buch: ['kap1.stadt', 'frei'], tun: [mittel('leute', { k: 'stadt', v: 'frei' }), mittel('geduld', { n: 6 }), sag(N, 'Sie gehen nach Westen. Ein Kind hat gewinkt. Ich weiß nicht, was ich davon halten soll.')] }] },
    stadt2: { who: N, ort: [STADT.x, STADT.z + 5], txt: 'Die Stadt gehört uns, spät, aber doch. Auf der Straße stehen sechzig Leute, Bäcker, Mägde, Kinder. Treiben wir sie zur Burg, müssen die drinnen das Tor öffnen und haben sechzig Mäuler mehr.', frist: 900, sonst: 1, wahl: [
      { n: 'In die Burg treiben', d: 'Der Vorrat drinnen schwindet schneller. Eure eigenen Leute sehen dabei zu.', buch: ['kap1.stadt', 'getrieben'], tun: [mittel('leute', { k: 'stadt', v: 'getrieben' }), mittel('maul', { n: 60 }), mittel('geduld', { n: -10 }), sag(T, 'Im ersten Herbst haben wir auch welche erschlagen, die nur dastanden. Einen Priester. Irgendwer drüben zählt das mit.')] },
      { n: 'Ziehen lassen', d: 'Sie gehen nach Elbing und erzählen. Von dort fährt jedes Schiff mit einem Boot mehr Geleit.', buch: ['kap1.stadt', 'frei'], tun: [mittel('leute', { k: 'stadt', v: 'frei' }), mittel('geduld', { n: 6 }), { a: 'flag', f: 'elbing' }, sag(N, 'Sie gehen nach Westen. Ein Kind hat gewinkt. Ich weiß nicht, was ich davon halten soll.')] }] },
    hinaus: { who: S, ort: [BURG.x, BURG.z0 - 20], txt: 'Die Burg hat vierzig Leute vor das Nordtor gestellt, die nicht mehr mitessen sollen. Alte, Knechte, Frauen mit Kindern. Sie stehen im Schnee zwischen uns und der Mauer.', frist: 900, sonst: 0, wahl: [
      { n: 'Durchlassen', d: 'Drinnen reicht es länger. Dafür verraten sie, wohin die nächsten zwei Trupps nach Futter laufen.', buch: ['kap1.hinaus', 'durch'], tun: [mittel('leute', { k: 'hinaus', v: 'durch' }), mittel('maul', { n: -40 }), mittel('verrat', { n: 2 }), mittel('geduld', { n: 3 }), sag(S, 'Ein Alter hat mir gesagt, wohin sie als Nächstes laufen. Ohne dass ich gefragt hätte. Er wollte nur sitzen.')] },
      { n: 'Zurückschicken', d: 'Die Burg muss sie wieder aufnehmen und füttern. Deine Männer schlafen schlecht.', buch: ['kap1.hinaus', 'zurück'], tun: [mittel('leute', { k: 'hinaus', v: 'zurück' }), mittel('geduld', { n: -9 })] }] },
    kalgen: { who: G, txt: 'Kreuzfahrer vom Rhein, mit zwei Grafen. Sie greifen morgen früh an, heute ist es ihnen zu dunkel. Wir haben eine Nacht, um zu verschwinden. Und dann?', frist: 700, sonst: 0, wahl: [
      { n: 'Hinterhalt bei Kalgen', d: 'Alle Mann in den Wald bei Kalgen. Am Morgen das Dorf halten, bis die Familien fort sind. Es wird teuer.', buch: ['kap1.kalgen', 'offen'], tun: [sag(T, 'Dann verteidigen wir also mein Haus. Danke. Ich hätte nicht gefragt.')] },
      { n: 'Nur weg', d: 'In den Wald und still sein. Fast alle leben, aber Kalgen brennt.', buch: ['kap1.kalgen', 'geräumt'], tun: [mittel('geduld', { n: -4 }), sag(T, 'Mein Haus steht in Kalgen. Ich sage das nur der Vollständigkeit halber.')] }] },
    wargullo: { who: N, txt: 'Mein Bruder Wargullo, der für den Orden reitet, war nachts am Zaun. „Verfluchter Nalubo, steh auf und flieh!“, hat er gerufen. Ein Suchtrupp kommt nach Quednau, sagt er. Gelogen hat er bisher nur beim Würfeln.', frist: 700, sonst: 1, wahl: [
      { n: 'Zehn Mann nach Quednau', d: 'Du musst sie selbst dorthin schicken, binnen zwei Minuten. So lange fehlen sie im Ring.', buch: ['kap1.wargullo', 'geglaubt'], tun: [{ a: 'flag', f: 'warn' }, ziel('mittel', 'Bring zehn Mann nach Quednau', { f: 'warnZiel', n: 1, opt: 1, wo: { x: DOERFER.quednau[0], z: DOERFER.quednau[1] + 5, n: 'Quednau' } })] },
      { n: 'Das ist eine List', d: 'Alle bleiben, wo sie sind.', buch: ['kap1.wargullo', 'verlacht'], tun: [{ a: 'flag', f: 'keineWarn' }] }] },
    angebot: { who: N, txt: 'Mein Bruder Wargullo war wieder am Zaun, diesmal bei Tag. Der Komtur will reden. Zieht ihr jetzt ab, nimmt er acht Söhne als Geiseln und lässt die Dörfer stehen. Wargullo hat dafür gebürgt, wegen der zehn Spieße in Quednau.', frist: 900, sonst: 1, wahl: [
      { n: 'Annehmen und abziehen', d: 'Die Belagerung endet heute, mit acht Geiseln und ohne weitere Tote. Drinnen wird weiter gekocht.', buch: ['kap1.ende', 'verhandelt'], tun: [mittel('verhandelt')] },
      { n: 'Ablehnen', d: 'Sie werden einen Ausfall wagen, bald. Haltet ihr durch, verlangt der Orden je Schornstein, der noch raucht, drei Söhne mehr. Bei zweien sind es wieder acht.', buch: ['kap1.ende', 'ausgehungert'], tun: [mittel('geduld', { n: -5 }), sag(N, 'Ich habe es ihm gesagt. Er hat nur genickt. Er reitet jetzt nachts wieder allein.')] }] },
    bethen: { who: S, txt: 'Ritter aus Livland sind in Bethen und brennen Hof für Hof nieder. Zehn von unseren Leuten kommen von dort. Ihre Bündel sind geschnürt, sie warten nur, was du sagst.', frist: 800, sonst: 0, wahl: [
      { n: 'Lasst sie gehen', d: 'Zehn Mann weniger im Ring.', buch: ['kap1.bethen', 'gegangen'], tun: [mittel('bethen', { ziehen: 1 }), sag(S, 'Sie haben sich bedankt. Zurückgesehen hat keiner.')] },
      { n: 'Niemand verlässt den Ring', d: 'Sie bleiben. Die Geduld aller leidet schwer, und der Orden verlangt am Ende eine Geisel mehr.', buch: ['kap1.bethen', 'geblieben'], tun: [mittel('bethen', {}), sag(S, 'Sie sind geblieben. Sie sehen jetzt nach Norden statt zur Burg.')] }] },
  },
  // Anker für Zwischenszenen, höchstens drei je Kapitel. ab: Flagge oder 'anfang', dazu Ort und was man sehen soll
  szenen: [
    { ab: 'anfang', x: BURG.x, z: BURG.z, zeigt: 'Dezembermorgen, zehn rauchende Schornsteine über der Burg, davor am Waldrand Glande mit den vier Dorfältesten, einer zählt mit den Fingern.' },
    { ab: 'akt2', x: 44, z: 58, zeigt: 'Abend: Das Lager der Rheinländer entzündet seine Feuer, eines nach dem anderen, und hört nicht auf. Schwenk zu drei kleinen Feuern in den Werken.' },
    { ab: 'ueberfall', x: BRUECKE.x, z: BRUECKE.n[1], zeigt: 'Ostwind: Drei Schiffe voller Leute lösen sich von der Wasserpforte und treiben schräg auf die Brücke zu. Keiner rudert.' },
  ],
  trig: [
    { at: 10, do: [sag(S, 'Drei Seiten der Burg machen wir zu. Auf der vierten laufen sie durch, das ist deine Lücke. Such sie dir aus.', PLAETZE[0].x, PLAETZE[0].z), { a: 'cam', x: PLAETZE[0].x + 3, z: PLAETZE[0].z + 1, d: 54 }] },
    wenn(wert('werke', 3), sag(G, 'Drei Werke. Jetzt suchen sie die Lücke. Wir kennen sie, also stell die Reiter hin.'), mittel('geduld', { n: 5 })),
    am('1261-12-04', sag(S, 'Unser Essen bringen die Wagen aus den Dörfern. Ihr Käse liegt in der Stadt: ein Zaun mit Löchern, elf Mann. Wir sind neunzig. Das geht auf.', ...bei(STADT))),
    am('1261-12-25', sag(C, 'An Christi Geburt sangen die Brüder die Messe, und die draußen hörten zu. Es heißt, einer habe mitgesungen.')),
    wenn({ k: 'all', of: [gesetzt('stadtweg'), { k: 'flag', f: 'akt2', n: 1, below: true }] }, { a: 'flag', f: 'stadtFrueh' }, frage('stadt')), wenn({ k: 'all', of: [gesetzt('stadtweg'), gesetzt('akt3'), { k: 'flag', f: 'stadtFrueh', n: 1, below: true }] }, frage('stadt2')),
    am('1262-01-05', frage('hinaus')),
    wenn({ k: 'all', of: [{ k: 'datum', ab: '1262-01-17' }, { k: 'buch', b: 'kap1.stadt', v: 'frei' }, { k: 'flag', f: 'helme2', n: 1, below: true }] }, { a: 'flag', f: 'helme' }, sag(G, 'Vom Haff her kommen Wagen und Reiter. Mein Vetter hat bis vierzig gezählt, dann kamen noch welche. Die Bäcker haben in Elbing wohl gut erzählt.')),
    am('1262-01-18', { a: 'flag', f: 'helme2' }), wenn({ k: 'all', of: [gesetzt('helme2'), { k: 'flag', f: 'helme', n: 1, below: true }] }, sag(G, 'Vom Haff her kommen Wagen und Reiter. Mein Vetter hat Helme gezählt und ist bei dreißig eingeschlafen.')),
    nach({ k: 'all', of: [gesetzt('helme2'), { k: 'flag', f: 'helme', n: 1, below: true }, { k: 'flag', f: 'akt2', n: 1, below: true }, { k: 'buch', b: 'kap1.stadt', v: 'frei' }] }, 0.1, sag(G, 'Mein Vetter ist wieder wach. Es sind über vierzig. Die Bäcker müssen ihnen unterwegs begegnet sein.')),
    nach(gesetzt('akt2'), 0.5, frage('kalgen')), wenn(gesetzt('akt2'), { a: 'szene', id: 'mb1.vesper' }, ziel('mittel', 'Bring alle in den Wald, bevor es hell wird', { f: 'geraeumt', n: 1, once: 1, wo: wo(WALD, 'Wald'), hint: 'Nie mehr als fünfzehn Mann zugleich in Hörweite, das sind 60 Schritt um die Burg. Wer steht, zählt nicht. In jedem Werk muss jemand am Feuer sitzen, bis die Burg nachgesehen hat. Dann in den Wald hinter Kalgen, über die Westfurt oder den langen Weg über die Ostfurt. Zwanzig Schritt Abstand zum Lager der Kreuzfahrer.' }), { a: 'cam', x: 70, z: 110, d: 80 }),
    nach(gesetzt('akt2'), 1.4, sag(G, 'Neumond, da fängt man Aale. Sehen kann uns keiner, hören schon. Geht in kleinen Haufen. In jedem Werk bleibt einer am Feuer, bis drüben einer mit der Laterne nachgesehen hat.')),
    wenn(gesetzt('morgen'), { a: 'cam', x: DOERFER.kalgen[0], z: DOERFER.kalgen[1], d: 60 }),
    wenn({ k: 'all', of: [gesetzt('morgen'), { k: 'flag', f: 'verschlafen', n: 1, below: true }, { k: 'buch', b: 'kap1.kalgen', v: 'offen' }] }, ziel('flag', 'Halte Kalgen, bis die Familien fort sind', { f: 'familien', n: 1, opt: 1, once: 1, wo: { x: DOERFER.kalgen[0], z: DOERFER.kalgen[1], n: 'Kalgen' }, hint: 'Mindestens acht Mann im Dorf. Danach alle in den Wald.' })),
    wenn(gesetzt('verlust'), sag(C, 'Ein alter Pruße hatte seinen Kopf darauf verwettet, dass an jenem Sonntag die Samländer sterben. Man lachte ihn aus, bis zum Abend. Ich weiß nicht, ob er sich gefreut hat.')),
    wenn(gesetzt('nachtAus'), sag(G, 'Die Rheinländer sind heimgeritten, ihr Brot haben sie dagelassen. Drüben raucht es wieder fast überall. Besetz zwei Werke, mehr brauchen wir an Land nicht.'), ziel('mittel', 'Besetz zwei Werke wieder', { f: 'werke', n: 2, once: 1, hint: 'Zwei stehen meist noch und brauchen nur Leute.' })),
    nach(gesetzt('nachtAus'), 0.7, ziel('mittel', 'Halte die Schiffe auf: mindestens zwei Boote am Anleger', { f: 'boote', n: 2, once: 1, wo: { x: ANLEGER.x, z: ANLEGER.z - 2, n: 'Anleger' }, hint: 'Auf der Tafel: Boot bauen. Vier Mann müssen am Anleger westlich der Burg stehen. So viele Boote wie das Geleit, und das Schiff gehört dir.' }), sag(G, 'Jetzt kommt ihr Brot mit dem Schiff, bei jedem Westwind. Gib mir vier Mann und Holz, dann bau ich Boote. Haben wir so viele Boote wie ihr Geleit, gehört das Schiff uns.', ...bei(ANLEGER))),
    wenn(gesetzt('bohrer1'), sag(G, 'Nachts kommt einer geschwommen und bohrt uns Löcher in die Boote. Den fängst du nicht, ich hab’s versucht. Aber stehen zehn Mann am Anleger, traut er sich nicht heran.', ...bei(ANLEGER))),
    wenn(gesetzt('bohrerWeg'), sag(G, 'Heute Nacht war einer im Wasser, mit einem Bohrer. Zehn Mann haben ihn plätschern hören. Lass sie da stehen.', ...bei(ANLEGER))),
    am('1262-06-10', frage('wargullo')),
    nach(gesetzt('keineWarn'), 3, mittel('quednau', {})),
    wenn(gesetzt('quednauFrei'), sag(N, 'Sie kamen und fanden zehn Spieße statt meiner Kinder. Ich habe einen Bruder, Glande. Ich hatte das vergessen.')),
    wenn({ k: 'all', of: [gesetzt('quednauWeg'), { k: 'buch', b: 'kap1.wargullo', v: 'verlacht' }] }, sag(N, 'Ich bin allein herausgekommen. Quednau gibt es nicht mehr. Er hatte es mir gesagt.')),
    wenn({ k: 'all', of: [gesetzt('quednauWeg'), { k: 'buch', b: 'kap1.wargullo', v: 'geglaubt' }] }, sag(N, 'Ich bin allein herausgekommen. Du hattest mir zehn Mann versprochen. Ich habe nach Süden gesehen, bis es brannte.')),
    wenn({ k: 'all', of: [gesetzt('bohrer3'), { k: 'flag', f: 'bruecke0', n: 1, below: true }] }, { a: 'flag', f: 'bruecke0' }, sag(G, 'Zweimal hat er uns die Boote angebohrt, und gesehen habe ich nur seine Löcher. Ich werfe kein Holz mehr in den Fluss, Glande. Ich lege es quer.', ...bei(ANLEGER))), am('1263-06-01', { a: 'flag', f: 'bruecke0' }),
    wenn({ k: 'all', of: [gesetzt('bohrerMuede'), { k: 'flag', f: 'bruecke0', n: 1, below: true }] }, { a: 'flag', f: 'bruecke0' }, sag(G, 'Zweimal war er jetzt da, und jede Nacht hören zehn Mann aufs Wasser statt auf die Burg. Ich werfe kein Holz mehr in den Fluss, Glande. Ich lege es quer.', ...bei(ANLEGER))),
    wenn(gesetzt('bruecke0'), sag(G, 'Dort ist der Pregel am schmalsten. Ein Turm hier, ein Turm drüben, dazwischen Balken. Dann schwimmt da nur noch, was Flossen hat.', BRUECKE.n[0], BRUECKE.n[1]), ziel('mittel', 'Türme auf beide Pfahlplätze', { f: 'tuerme', n: 2, once: 1, wo: { x: BRUECKE.n[0] + 1, z: BRUECKE.n[1] + 1, n: 'Pfahlplatz Nord' }, hint: 'Je ein Holzausguck am Nord- und am Südufer. Hinüber geht es durch die Westfurt.' }), ziel('mittel', 'Schlag die Brücke über den Pregel', { f: 'bruecke', n: 1, once: 1, wo: { x: BRUECKE.x + 5, z: BRUECKE.n[1] - 2, n: 'Nordufer' }, hint: 'Sechzig Holz, beide Türme und acht Mann am Ufer, dann auf der Tafel „Brücke schlagen“.', do: [ziel('mittel', 'Halte die Brücke gegen den ersten Ausfall', { f: 'ueberstanden', n: 1, once: 1, hint: 'Sie kommen mit dem Ostwind oder über das Eis. Zwanzig Mann an der Brücke, dazu die Reiter.' })] })),
    wenn(gesetzt('bruecke'), sag(G, 'Sie steht. Bei Ostwind treibt alles auf sie zu, was sie da oben losmachen. Und sie werden etwas losmachen. Stell Leute hin.', BRUECKE.n[0], BRUECKE.n[1])),
    nach(gesetzt('bruecke'), 1, mittel('monte'), sag('monte', 'Glande. Neun Reiter, neun Spieße, für eine Weile. Die da drüben haben mich erzogen. Ich verstehe jedes Wort, das sie über die Mauer rufen. Heute rufen sie nach Brot.', 60, 150)),
    // Eighteen river updates after launch, with nine left before the landing.
    nach(gesetzt('ueberfall'), 0.75, { a: 'szene', id: 'mb1.ostwind' }),
    wenn(gesetzt('monteWeg'), sag('monte', 'Ich habe einem Schützen gesagt: Heute schicke ich dich in den Himmel. Er lebt. Mich hat dann ein Knecht getroffen, mit einem Wurfspieß. Ein Knecht. Ich reite heim.')),
    wenn(gesetzt('gehalten'), sag(C, 'Sie fuhren mit dem Wind und zerbrachen die Brücke. So habe ich es geschrieben. Wenn es anders war, hat es mir niemand gesagt.')),
    wenn(gesetzt('brueckeWeg'), sag(C, 'Bruder Gevehard schlug einem den Kopf ab, und der Mann lief noch ein Stück ohne ihn weiter. Ich gebe es wieder, wie man es mir erzählt hat.')),
    wenn(gesetzt('iss3'), sag(S, 'Die Pferde sind gegessen, jetzt kochen sie Häute. Ab heute kommt jeder von ihnen zu Fuß.')),
    nach(gesetzt('genug'), 1.5, frage('bethen')),
    nach(gesetzt('genug'), 0.6, sag(T, 'Der Fluss ist zu, und drüben raucht es kaum noch. Es reicht, wenn du es sagst. Jeder Schornstein, der noch ausgeht, lässt ein paar Söhne mehr zu Hause. Jeder Monat kostet uns ein Dorf.')),
    // Was du getan hast, kommt wieder
    nach({ k: 'buch', b: 'kap1.hinaus', v: 'zurück' }, 0.8, sag(S, 'Man hat ihnen das Tor dann doch wieder aufgemacht. Nach der zweiten Nacht. Es waren nicht mehr alle vierzig.')),
    am('1263-01-06', sag(S, 'Kein Schiff bis März. Was sie jetzt essen, haben sie schon drin. Ich zähle nur noch morgens, da raucht keiner aus Angeberei.')),
    wenn({ k: 'all', of: [{ k: 'mittel', f: 'gekapert', n: 1 }, { k: 'buch', b: 'kap1.stadt', v: 'frei' }] }, sag(G, 'Der Schiffer hat gefragt, ob du der bist, der die Bäcker laufen ließ. Eine davon ist jetzt seine Schwiegertochter. Er war trotzdem wütend wegen des Käses.', ...bei(ANLEGER))),
    nach({ k: 'all', of: [{ k: 'any', of: [gesetzt('gehalten'), gesetzt('brueckeWeg')] }, { k: 'buch', b: 'kap1.stadt', v: 'getrieben' }] }, 0.6, sag(T, 'Unter denen, die zur Brücke kamen, war der Bäcker aus der Stadt. Er hatte eine Schaufel. Wir haben ihn da hineingetrieben, Glande.', BRUECKE.n[0], BRUECKE.n[1])),
    nach({ k: 'all', of: [gesetzt('quednauFrei'), { k: 'buch', b: 'kap1.hinaus', v: 'durch' }] }, 3, sag(N, 'Der Alte, den du im Schnee durchgelassen hast, sitzt in Quednau an meinem Ofen und schnitzt Löffel. Er redet nicht viel. Er hat sechzehn gemacht.', ...bei({ x: DOERFER.quednau[0], z: DOERFER.quednau[1] }))),
    nach({ k: 'all', of: [gesetzt('iss3'), { k: 'buch', b: 'kap1.hinaus', v: 'zurück' }] }, 1, sag(S, 'Ich zähle die Schornsteine und denke an die vierzig, die wir zurückgeschickt haben. Einer hatte rote Handschuhe. Ich suche ihn auf der Mauer. Ich sehe ihn nicht.')),
    nach({ k: 'all', of: [gesetzt('nachtAus'), { k: 'buch', b: 'kap1.kalgen', v: 'gehalten' }] }, 4, sag(T, 'In Kalgen steht mein Haus noch. Schief, aber es steht. Meine Frau sagt, ich soll dir danken. Also.')),
    nach({ k: 'all', of: [gesetzt('nachtAus'), { k: 'any', of: [{ k: 'buch', b: 'kap1.kalgen', v: 'geräumt' }, { k: 'buch', b: 'kap1.kalgen', v: 'verloren' }, { k: 'buch', b: 'kap1.kalgen', v: 'verschlafen' }] }] }, 4, sag(T, 'Ich war in Kalgen. Der Ofen steht noch. Nur der Ofen. Die Katze saß darauf.')),
    nach({ k: 'all', of: [gesetzt('bruecke'), gesetzt('quednauFrei')] }, 0.6, frage('angebot')),
    am('1265-10-10', sag(T, 'Noch ein Monat, dann friert es. Einen Winter halten wir nicht mehr durch, das weißt du.')),
  ],
  fail: [
    { k: 'mittel', f: 'maenner', n: 15, below: true, txt: 'Es sind keine fünfzehn Mann mehr da. Einen Ring kann man das nicht nennen.' },
    { k: 'datum', ab: '1265-11-11', txt: 'November 1265. Drüben raucht es noch, und eure Leute gehen heim, Dorf für Dorf, bevor der Frost kommt.' },
  ],
  tips: ['Futterholer suchen die Lücke im Ring, aber nie zweimal hintereinander denselben Weg. Eine Lücke, die du kennst, ist besser als eine, die du übersiehst.', 'Vier Mann im Werk halten einen Trupp auf, acht schicken ihn meistens heim. Fangen müssen ihn die Reiter.', 'Ostwind heißt: kein Schiff. Dann dürfen die Leute vom Anleger woanders helfen, außer du hast eine Brücke.'],
};
void WALD;
