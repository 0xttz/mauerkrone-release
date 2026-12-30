// Kapitel 9: Siebenundfünfzig Tage. Die Belagerung der Marienburg, 25. Juli bis 19. September 1410. Du bist Heinrich von Plauen.
// Quellen je Tag stehen in js/data/preussen/tagebuch-1410.js, Hintergrund in docs/research/preussen/03-1410-im-kleinen.md. Ein Tag dauert TAG Takte.
import { R, Z, sag, flagge, neu, wenn, ich, gesetzt, sofern, alle, eins } from '../missions/kit.js';
import { am, takt, TAG, aufschub, pflege, entschieden, szene, merke } from './kit.js';
import { PARTEIEN } from '../parteien.js';
import { marienburgKarte, KX, KZ, ort } from './karten.js';

const S = 'schreiberin', P = 'plauen', wetter = (k, tage) => ({ a: 'weather', k, t: Math.round(tage * TAG) }), mut = (n, txt) => ({ a: 'mut', n, txt }), frage = id => ({ a: 'frage', id }), gute = (g, n) => ({ a: 'goods', of: { [g]: n } });
const LOCH = [[-7, 26], [-7, 27], [-7, 28]];                          // offene Stelle auf der Flussseite, südlich des Brücktors
// Richtungen, vom Palast aus gesehen: Stadt, Ostmauer, Elbinger Straße
const STADT = 8, OSTEN = 92, ELBING = 158;
const WELLEN = [
  { ab: takt('26.7.', 19), a: STADT, n: 'Die Ersten durch die Brandstätte', u: { maceman: 18, swordsman: 8, axeman: 6, archer: 8 }, g: ['ram', 'mantlet', 'catapult'], leiter: 3 },
  { ab: takt('31.7.', 6), a: ELBING, n: 'Litauer von der Elbinger Straße', u: { javelin: 16, spearman: 18, archer: 8 }, g: ['ram', 'mantlet'], leiter: 4 },
  { ab: takt('7.8.', 9), a: STADT, n: 'Büchsen in der Pfarrkirche', u: { maceman: 18, swordsman: 10, xbowman: 7 }, g: ['catapult', 'catapult', 'mantlet', 'mantlet'], leiter: 5 },
  { ab: takt('15.8.', 5), a: OSTEN, n: 'Mariä Himmelfahrt, von Osten', u: { swordsman: 12, maceman: 15, xbowman: 6, banner: 1 }, g: ['trebuchet', 'catapult', 'ram', 'mantlet'], leiter: 5, flanke: { u: { javelin: 12, axeman: 4 }, leiter: 2 } },
  { ab: takt('24.8.', 21), a: ELBING, n: 'Vytautas greift nachts an', u: { javelin: 17, spearman: 15, climber: 5, archer: 6 }, leiter: 6 },
  { ab: takt('2.9.', 7), a: STADT, n: 'Alles, was der König hat', u: { swordsman: 11, maceman: 14, pikeman: 5, xbowman: 6, banner: 1 }, g: ['trebuchet', 'catapult', 'belfry', 'ram', 'mantlet', 'mantlet'], leiter: 5, flanke: { u: { maceman: 8, climber: 3 }, leiter: 2 } },
  { ab: takt('12.9.', 6), a: OSTEN, n: 'Der letzte Versuch', u: { swordsman: 12, maceman: 14, xbowman: 6, banner: 1 }, g: ['trebuchet', 'catapult', 'ram'], leiter: 5 },
];

// Was die sechs Tage davor in die Höfe gebracht haben: belegt sind Vieh, Käse und Butter aus den Dörfern und die Stadt, die niedergebrannt wurde
const HOF = [
  ['mb_lager', 13, -5], ['mb_lager', 13, 0], ['mb_lager', 33, -3], ['mb_lager', 28, -2], ['mb_vorrat', 21, -21], ['mb_vorrat', 33, -21], ['mb_vorrat', 33, -14], ['mb_wagen', 20, -8], ['mb_wagen', 33, -10], // Mittelschloss
  ['mb_lager', 4, 27], ['mb_lager', 4, 33], ['mb_wagen', 5, 21], ['mb_vorrat', -2, 34], // am Fluss
  ['mb_pferch', 38, 8], ['mb_pferch', 38, 19], ['mb_wagen', 39, 26], ['mb_lager', 34, 14], // unter der Ostmauer
  ['mb_lager', 4, -39], ['mb_lager', 9, -39], ['mb_wagen', 14, -39], ['mb_wagen', 18, -39], ['mb_pferch', 30, -42], ['mb_vorrat', 10, -53], // Vorburg
].map(([t, x, z]) => ['b', t, x, z, 0]);
// Wer wo steht, wenn der Vorhang aufgeht. up: auf Mauer oder Turm
const OBEN = { up: 1 }, POSTEN = [
  ['xbowman', 8, [-7, 14], OBEN], ['xbowman', 6, [-7, 32], OBEN], ['xbowman', 7, [6, 39], OBEN], ['xbowman', 7, [46, 24], OBEN], // Flussmauer, Zwinger, Osten
  ['spearman', 8, [-7, 5], OBEN], ['spearman', 8, [30, 39], OBEN], ['pikeman', 8, [-4, 26]], ['swordsman', 8, [-4, 30]], ['spearman', 8, [0, 26]], ['engineer', 4, [-3, 24]], // an der Bresche
  ['maceman', 8, [36, 33]], ['pikeman', 4, [24, -26]], ['maceman', 4, [0, 18]], ['swordsman', 4, [21, 5]], ['axeman', 30, [1, 10]], ['medic', 2, [30, -3]], // Tore, Schiffskinder im Hof am Fluss, Heiler
].map(q => ['guard', ...q]);

export const KAP9 = {
  id: 'mb9', n: 'Siebenundfünfzig Tage', ort: 'marienburg', kind: 'marienburg', kapitel: 9, sub: 'Marienburg, 25. Juli bis 19. September 1410',
  intro: [
    R('jagiello', 'Morgen bin ich selbst in Marienburg. So habe ich es ihren Boten gesagt. Nun stehe ich davor, und die Stadt ist nicht mehr da. Sie haben sie selbst angezündet.'),
    R(S, 'Item das Haus. Item Mauern, drei Ringe. Item an der Flussseite ein Loch, das keiner geflickt hat, weil alle in der Schlacht waren. Item Käse, zweihundertzwanzig Laib.', 'besorgt'),
    R('techwitz', 'Fünfzig waren wir, bis Ihr kamt. Dazu Eure fünfhundert, die Versprengten, und vierhundert Seeleute aus Danzig. Die sind gut. Sie hören nur nicht.'),
    R(P, 'Wie lange reicht das Korn?', 'neutral'),
    R(S, 'Wenn alle satt werden, bis Mariä Himmelfahrt. Wenn keiner satt wird, bis Kreuzerhöhung. Das ist kein Rat. Das ist eine Rechnung.'),
  ],
  outro: [
    R(S, 'Freitag, 19. September. Der König hat sein Lager angezündet und ist fort. Item übrig: zwei lebende Hammel, drei Speckseiten.'),
    R('jagiello', 'Wir dachten, wir belagern sie. Dabei belagerten sie uns.'),
    R(P, 'Im Dezember saß ich bei ihm am Tisch und habe ihm gesagt, wann er hätte gewinnen können. Am Tag nach der Schlacht. In der ersten Nacht, durch das Loch. Und mit fünfzehn Tagen mehr. Er hat lange nichts gegessen.'),
  ],
  map: { gen: marienburgKarte() },
  players: [
    ich({ fest: true, name: 'Heinrich von Plauen', sex: 'm', color: 5, arms: PARTEIEN.orden.wappen, partei: 'orden', bauweise: 'orden', gold: 1400, people: 34, rank: 5, maxRank: 5, stock: true,
      goods: { wood: 160, stone: 140, iron: 14, pitch: 30, ale: 30, wheat: 10, bow: 0, xbow: 10, spear: 8, sword: 2, mail: 4, leather: 8 }, food: { bread: 520, cheese: 220, meat: 340, fish: 80 },
      troops: { swordsman: 6, engineer: 4, medic: 1 }, // alle anderen stehen schon auf ihren Posten, siehe POSTEN
      locked: ['keep', 'quarry', 'ironmine', 'wheat', 'dairy', 'piggery', 'orchard', 'hopyard', 'vineyard', 'sheep', 'tourney', 'minster', 'abbey', 'stage', 'maypole'] }),
    { name: 'Das Heer des Königs', sex: 'm', color: 1, arms: PARTEIEN.polen.wappen, partei: 'polen', bauweise: 'polen', ai: null, team: 1, nokeep: true, start: 99 },
  ],
  opt: { tagebuch: { ab: '1410-07-25', tag: TAG, bis: '1410-09-19' }, vorrat: 1, kahn: 1, mut: 62, schiffskinder: 'axeman', peace: 0, events: false, raids: false, crime: false, rats: false, waste: false },
  hard: { opt: { mut: 56 } }, // grimmig: dazu weniger Gold (menu-partie.js) und stärkere Wellen (prep.js)
  prep: [
    { pl: 0, castle: 'hochmeister-c', loch: LOCH },
    { pl: 0, steps: [['b', 'mb_bruecke', -39, 20, 0], ...HOF, ...POSTEN] },
    { pl: 1, x: KX + 20, z: KZ + 108, lauf: { gegen: 0, wellen: WELLEN, pause: 420, erste: takt('26.7.', 19) }, steps: [
      ['b', 'mb_johannes', 4, -44, 0], ['b', 'mb_rathaus', 14, -28, 0], ...[[-8, -38], [-2, -30], [14, -42], [22, -46], [30, -40], [24, -30], [-6, -20], [6, -18], [20, -18], [32, -26], [0, -50], [16, -52]].map(([x, z]) => ['b', 'mb_brandstatt', x, z, 0]),
      ['zelt', 'trebuchet', -30, 6], ['zelt', 'catapult', 44, -8], ['zelt', 'belfry', 10, 6], ['near', 'bannerpole', -16, 2, 1], ['near', 'bannerpole', 20, 2, 1], ['near', 'brazier', -14, 4, 1], ['near', 'brazier', 18, 4, 1]] },
    { pl: 1, x: KX + 92, z: KZ - 36, steps: [['zelt', 'ram', -4, -3], ['zelt', 'mantlet', 4, -2], ['near', 'bannerpole', 0, -4, 1], ['near', 'brazier', 0, 2, 1]] },
  ],
  goals: [
    Z('flag', 'Halte die Burg bis zum 19. September', { f: 'abzug', n: 1, hint: 'Du musst den König nicht schlagen. Du musst nur noch da sein, wenn er geht.' }),
    Z('flag', 'Schließ das Loch auf der Flussseite', { f: 'loch', n: 1, opt: 1, once: 1, flicke: ort(-7, 27), hint: 'Ein Klick auf Flicken genügt, die Nächsten packen an. Am besten noch in der ersten Nacht.' }),
    Z('all', 'Mindestens zwanzig Schiffskinder kommen lebend heraus', { of: [{ k: 'units', u: 'axeman', n: 20 }, { k: 'flag', f: 'abzug', n: 1 }], opt: 1, // steht erst fest, wenn der König geht
      hint: 'Nicht jeder Ausfall lohnt sich. Und wer sie zurückruft, sollte früh rufen.' }),
    Z('stat', 'Kür: hundertzwanzig Angreifer vor den Mauern niederstrecken', { s: 'killed', n: 120, opt: 1, once: 1, hint: 'Ausfälle gegen Belagerungsgerät und entschlossene Mauerwehr treiben den Blutzoll des Heeres in die Höhe.', do: [mut(8, 'Schwere Verluste beim Feind'), sag('schiffer', 'Hundertzwanzig! Habt Ihr gezählt, Herr? Die Danziger zählen mit Kerben am Beil.')] }),
  ],
  // Drei Zwickmühlen. Jede wirkt sofort und noch einmal später, sonst gilt nach Ablauf der Frist, was überliefert ist. Belege: docs/research/preussen/03-1410-im-kleinen.md
  fragen: {
    angebot: { who: 'techwitz', frist: 520, sonst: 0, txt: 'Der König nimmt heute Gesandte an. Ihr könntet ihm Pommerellen bieten, das Kulmer Land und das Michelauer. Dann hört er vielleicht auf. Oder er hört, wie es um uns steht.', wahl: [
      { n: 'Hinreiten und bieten', d: 'Bringt zwei Tage Ruhe. Die Leute merken sich das.', tun: [flagge('wBieten'), merke('angebot', 1), entschieden('Du reitest hinaus und bietest drei Länder.'), aufschub(2), mut(-4, 'Angebot abgelehnt'), sag('jagiello', 'Er bietet mir Pommerellen, das Kulmer und das Michelauer Land. Ich habe geantwortet: Erst die Burg. Da ist er wieder hineingegangen.')] },
      { n: 'Kein Wort', d: 'Hebt den Mut. Der nächste Angriff kommt pünktlich.', tun: [flagge('wStolz'), merke('angebot', 2), entschieden('Kein Angebot. Du bleibst auf der Mauer.'), mut(4, 'Kein Wort an den König'), sag('haugwitz', 'Sie haben drüben einen Stuhl für Euch hingestellt. Er steht noch da. Die Männer finden das sehr lustig.')] }] },
    kessel: { who: 'wachsmut', frist: 520, sonst: 0, txt: 'Es ist noch ein Kessel Fleisch da. Einer. Ich habe dreißig Kranke, auch Leute aus der Stadt. Auf der Mauer stehen welche seit vorgestern und sehen den Rauch aus der Küche. Beide reicht nicht.', wahl: [
      { n: 'Den Kranken', d: 'Mehr stehen wieder auf. Die Wache geht leer aus.', tun: [flagge('wKranke'), merke('kessel', 1), entschieden('Der letzte Kessel Fleisch geht in die Firmarie.'), pflege(0.4), mut(-5, 'Die Wache ging leer aus'), sag('wachsmut', 'Danke. Sagt der Wache, es sei meine Schuld. Mich mögen sie noch.')] },
      { n: 'Der Mauer', d: 'Hebt den Mut sofort. Mehr Kranke werden sterben.', tun: [flagge('wMauer'), merke('kessel', 2), entschieden('Der letzte Kessel Fleisch geht auf die Mauer.'), pflege(1.8), mut(6, 'Fleisch für die Wache'), sag('wachsmut', 'Gut. Dann schreibe ich mir die Namen schon einmal auf. Leise, damit es oben keiner hört.')] }] },
    klopfen: { who: 'haugwitz', frist: 420, sonst: 0, txt: 'Neumond. Am Schnitztor steht einer und klopft. Er sagt, er sei der Büchsenmeister des Vytautas. Man habe ihm die Zehen abgehauen, damit er nicht wegläuft. Vor drei Tagen hat hier ein Knecht gestanden, dass er uns anzünden sollte.', wahl: [
      { n: 'Tor auf', d: 'Vielleicht ein Meister am Geschütz. Vielleicht der Nächste mit einer Fackel.', tun: [flagge('wAuf'), merke('meister', 1), entschieden('Du lässt das Schnitztor öffnen.'), sag('haugwitz', 'Er ist drin. Er geht wie auf Eiern. Einer von uns trägt ihm die Schuhe nach.')] },
      { n: 'Tor bleibt zu', d: 'Sicher ist sicher. Es klopft noch eine Weile.', tun: [flagge('wZu'), merke('meister', 2), entschieden('Das Schnitztor bleibt zu.'), mut(-2, 'Es hat lange geklopft')] }] },
  },
  // Anker für Zwischenszenen, gleiche Form wie in Kapitel 1 bis 3. Die Flagge setzt szene(…) im Ablauf, dazu meldet die Simulation 'szene'
  szenen: [
    { ab: 'anfang', x: KX + 0, z: KZ + 20, zeigt: 'Rauch über der verbrannten Stadt, drei Lager am Horizont, am Ende der Fahrt das Loch in der eigenen Mauer. Wir sind zu wenige, und eine Tür steht offen.' },
    { ab: 'mb9-klopfen', x: KX + 44, z: KZ - 44, zeigt: 'Neumond, fast nichts zu sehen. Eine Fackel über dem Schnitztor, darunter ein Mann, der nicht richtig stehen kann. Schluss vor der Frage.' },
    { ab: 'mb9-ende', x: KX + 20, z: KZ + 60, zeigt: 'Das Lager des Königs brennt, der Zug wird kleiner. Auf der Mauer jubelt zuerst keiner. Dann setzt sich einer hin.' },
  ],
  trig: [
    { at: 10, do: [szene('mb9-anfang', ...ort(0, 20))] },
    am('25.7.', 8, sag(S, 'Freitag, 25. Juli. Drei Lager. Der König südlich der Stadt, Vytautas an der Elbinger Straße, die Tataren in den Wiesen. Das Feuer in der Stadt raucht noch.'), wetter('clear', 6)),
    am('25.7.', 15, ...sofern(gesetzt('loch'), sag('feyerabend', 'Das Loch zum Fluss. Drei Mann breit. Ich brauche Eichenbalken und Leute, die im Dunkeln nageln können.', ...ort(-5, 27)))),
    am('26.7.', 15, ...sofern(gesetzt('loch'), sag('haugwitz', 'Sie sammeln sich in den Brandruinen. Wenn einer von denen das Loch sieht, sind sie heute Nacht im Hof.')), ...sofern({ k: 'flag', f: 'loch', n: 1, below: true }, sag('haugwitz', 'Sie sammeln sich in den Brandruinen.'))),
    am('26.7.', 23, { a: 'szene', id: 'mb9.brandnacht' }, szene('mb9-bruecke', ...ort(-24, 21)), { a: 'brand', b: 'mb_bruecke' }, flagge('bruecke')),
    am('27.7.', 6, sag('feyerabend', 'Vor fünf Jahren habe ich das Holz für die Brücke gebracht. Gute Eiche. Sie hat die ganze Nacht gebrannt.', ...ort(-24, 21)), { a: 'ersetze', b: 'mb_bruecke', durch: 'mb_pfaehle' }),
    am('27.7.', 14, sag(S, 'Wo die Brücke weg ist, schwimmen jetzt ihre Futterholer ins Werder. Das hat keiner bedacht. Ich schreibe es auf.')),
    am('30.7.', 10, sag('techwitz', 'Boten aus Thorn. Sie fragen, was sie hoffen dürfen. Ich habe gesagt: vier Wochen. Sie haben genickt und sind zum König geritten.')),
    am('2.8.', 7, sag('haugwitz', 'Versprengte am Brücktor. Zwölf Armbruster und ein paar Spieße, seit zwei Wochen im Wald. Sie fragen, ob es Brot gibt.', ...ort(2, 21)), { a: 'units', units: { xbowman: 12, spearman: 8 }, x: KX + 2, z: KZ + 24 }, mut(3)),
    am('3.8.', 8, frage('angebot')),
    am('5.8.', 10, sag(S, 'Danzig handelt mit dem König um Vorrechte. Elbing auch. Elbing schreibt uns zugleich heimlich. Beides unter demselben Datum.')),
    am('10.8.', 12, sag('schiffer', 'Herr, wir sitzen. Wir sitzen seit einer Woche. Lasst uns hinaus, nur kurz.', undefined, undefined)),
    am('12.8.', 13, wetter('clear', 14), sag('wachsmut', 'Vor den Mauern liegen tote Pferde. Es ist heiß. Merkt Euch die Fliegen, Herr. Auf die Fliegen folgt etwas.')),
    am('18.8.', 6, sag('haugwitz', 'Heute Nacht sind Leute durch den Danzker heraufgestiegen. Unsere. Fragt nicht, wie sie riechen. Fragt, ob sie schießen können. Sie können.', ...ort(2, 45)), { a: 'units', units: { xbowman: 10, swordsman: 6 }, x: KX + 21, z: KZ + 11 }, mut(4)),
    am('20.8.', 9, sag('wachsmut', 'Die Ruhr. Elf seit gestern. Kocht das Wasser. Legt sie in die Firmarie, auf die Flussseite, und lasst die Fenster offen.'), { a: 'ruhr', n: 1 }),
    am('22.8.', 20, sag(S, 'Aus Ungarn kommt ein Brief. Hilfe, vielleicht. Plauen lässt auf der Mauer Posaunen blasen, damit es drüben jeder hört.'), mut(8)),
    am('21.8.', 9, frage('kessel')),
    am('27.8.', 10, sag(S, 'Der Arzt Boreschau hat von Plauen hundert Mark genommen und ist zum König gegangen. Sein Knecht gesteht, er sollte die Burg anzünden und nachsehen, wo sie am schwächsten ist. Item: ab heute zwei Mann an jeder Fackel.')),
    am('28.8.', 3, sag('techwitz', 'Ein Kahn unter der Flussmauer. Heinrich Husmann aus Elbing, mit einem Brief seiner Stadt. Unter dem Brief liegen Brote, und unter den Broten vierzehn Mann.', ...ort(-6, 21)), { a: 'units', units: { xbowman: 8, spearman: 6 }, x: KX + 2, z: KZ + 24 }, gute('bread', 90), mut(6)),
    am('29.8.', 9, ...sofern(gesetzt('wMauer'), sag('wachsmut', 'Sechs, die ich aufgegeben hatte, sind heute aufgestanden und wollen auf die Mauer. Ich habe gesagt: erst Schuhe.'), { a: 'units', units: { spearman: 6 }, x: KX + 2, z: KZ + 5 }, mut(4, 'Genesene kehren zurück')),
      ...sofern(gesetzt('wKranke'), sag('wachsmut', 'Der Bäcker aus der Neustadt ist heute Nacht gestorben. Vorher hat er gefragt, ob das Fleisch oben wenigstens geschmeckt hat.'), mut(-4, 'Die Firmarie leert sich'))),
    // Leave one mission check between the scene and the timed question.
    { at: takt('30.8.', 23) - 10, do: [{ a: 'szene', id: 'mb9.nachtgast' }] },
    am('30.8.', 23, szene('mb9-klopfen', ...ort(44, -44)), frage('klopfen')),
    // The question can stay open past dawn. Wait for a choice before resolving it.
    wenn(alle({ k: 'time', n: takt('31.8.', 8) }, eins(gesetzt('wAuf'), gesetzt('wZu'))),
      ...sofern(gesetzt('wZu'), sag('buechsenmeister', 'Bin trotzdem gelaufen. Dauert nur länger. Zeigt mir die Büchse.'), { a: 'units', units: { engineer: 4 }, x: KX + 38, z: KZ - 42 }, flagge('meister'), mut(6, 'Ein Meister am Geschütz')),
      ...sofern(gesetzt('wAuf'), sag('haugwitz', 'Vor dem Tor ist niemand mehr. Da steht nur ein Paar Schuhe, vorn mit Stroh ausgestopft.', ...ort(44, -44)), mut(-3, 'Ein Paar Schuhe vor dem Tor'))),
    am('5.9.', 9, ...sofern(gesetzt('wZu'), sag('buechsenmeister', 'Dieser Fluss. Fließt der nach Litauen? Nein? Schade. Ladet nach.')), ...sofern(gesetzt('wAuf'), sag('haugwitz', 'Drüben schießt seit gestern einer besser als vorher. Das muss nichts heißen, Herr.'), mut(-3, 'Drüben schießt einer gut'))),
    am('8.9.', 9, sag('posilge', 'Aus Livland nahen fünfhundert Mann. Vytautas zieht ihnen entgegen und schließt vierzehn Tage Waffenruhe. Geholfen haben sie niemandem.')),
    am('11.9.', 8, sag(S, 'Die Litauer brechen ihr Lager ab. Ruhr, Verluste, Heimweh. Drüben sagen sie: Verrat. Ich schreibe: abgezogen.'), mut(10)),
    am('14.9.', 10, sag('pfarrer', 'Die Livländer reiten morgen, und ich reite mit. Ein alter Pfarrer, der heim will. Hebt mich bitte zu zweit aufs Pferd. Ich habe schwer gefrühstückt. Dreißigtausend Gulden.'), { a: 'gold', n: -300 }, flagge('pfarrer')),
    am('15.9.', 7, sag('haugwitz', 'Die Leute wollen gehen. Gekochter Roggen seit neun Tagen, und jeden Morgen fehlen drei. Sagt etwas, Herr. Sagt es bald.'), mut(-9, 'Die Leute wollen gehen')),
    am('15.9.', 12, ...sofern(gesetzt('wStolz'), sag('haugwitz', 'Einer hat gerufen: Im August wolltet Ihr drei Länder hergeben. Warum dann nicht dieses eine Haus? Keiner hat gelacht.'), mut(-6, 'Das Angebot vom August')), ...sofern(gesetzt('wBieten'), sag('haugwitz', 'Sie sagen: Er hat dem König nie ein Wort gegönnt. Dann wird er uns auch keins vormachen. Sie hören Euch zu, Herr.'))),
    am('15.9.', 18, sag(P, 'Fünfzehn Tage. Mehr erbitte ich nicht. Danach macht das Tor auf und sagt, ich hätte es befohlen.'), mut(16), { a: 'gold', n: -250 }),
    am('18.9.', 21, sag('haugwitz', 'Drüben wird nicht mehr gehämmert.'), { a: 'heim' }),
    am('19.9.', 6, szene('mb9-ende', ...ort(20, 60)), sag('haugwitz', 'Rauch! Das ganze Lager brennt. Herr, sie gehen. Sie gehen wirklich.', ...ort(20, 60)), wetter('clear', 5)),
    am('19.9.', 12, flagge('abzug')),
    wenn({ k: 'zu', of: LOCH.map(([x, z]) => ort(x, z)) }, sag('feyerabend', 'Zu. Schön ist es nicht. Halten wird es.', ...ort(-5, 27)), flagge('loch'), mut(4)),
    // Jeder abgeschlagene Angriff hebt den Mut
    ...[['haugwitz', 'Sie gehen zurück. Zählt die Leute, und dann zählt sie noch einmal.'], ['techwitz', 'Die Litauer sind fort. Auf der Elbinger Straße liegt ein Widder. Gutes Holz.'], ['haugwitz', 'Sie haben in einer Kirche Büchsen aufgestellt, und die Burg steht noch.'], ['schiffer', 'Mariä Himmelfahrt, und keiner von uns ist oben angekommen. Fast keiner.'], ['haugwitz', 'Bei Nacht sind sie leiser. Besser sind sie nicht.'], ['feyerabend', 'Das war alles, was er hatte. Ich habe jedes Rad gezählt.'], ['haugwitz', 'Das war müde. Habt Ihr das gesehen, Herr? Sie waren müde.']].map(([wer, txt], i) => wenn({ k: 'flag', f: 'abgewehrt', n: i + 1 }, sag(wer, txt), mut(i < 2 ? 9 : 12))),
    wenn({ k: 'mut', n: 25, below: true }, sag(S, 'Der Mut ist fast aufgebraucht. Gold hilft. Eine Messe hilft. Ein gelungener Ausfall hilft am meisten.')),
  ],
  tod: 'Heinrich von Plauen ist gefallen. Am selben Abend steht das Tor offen.',
  fail: [{ k: 'mut', n: 1, below: true, txt: 'Die Besatzung hat das Tor geöffnet. Niemand hat es befohlen.' }],
  tips: ['Ein Ausfall hält das Gerät auf Abstand. Ruf früh zurück, die Seeleute hören schlecht.', 'Halbe Rationen kosten Mut, volle kosten Tage.', 'Gold macht nicht satt, aber es bezahlt den Kahn aus Elbing. Er steht im Tagebuch.', 'Fällt die Ringmauer, bleibt der Zwinger um das Hochschloss.'],
};
void neu;
