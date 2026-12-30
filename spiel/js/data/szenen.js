// Zwischenszenen als Daten. Regeln und Drehbuch: docs/SZENEN.md. Gespielt werden sie von js/szene/spieler.js in einer Abschrift der laufenden Partie.
// Kennung '<mission>.<name>'. Ausgelöst von der Tat { a: 'szene', id } in der Mission. platz: 'auftakt' läuft hinter dem Ladebild an, 'abgang' (Sieg) und 'niederlage' vor der Endetafel.
//   n        Name für Vorleser             ort      Ortsname in der Zählzeile, sonst der Ort der Mission        wenn    Bedingung für Auftakt und Abgang
//   zaehl    Zählzeile oben links: {ort} {monat} {jahr} {leute} {brotwochen} {feinde} {soeldner}. Steht sie an einem Bild, gilt sie ab dort ('' = sie verschwindet)
//   licht    { stunde }  wetter { k, a }  nebel 0..1 (Schwaden über dem Boden; auf Augenhöhe zeichnen sie Kanten, dort lieber 0)  schleier 'schnee' (weiß auf- und abblenden, sonst dunkel)        blende 0..1 Unschärfe des Hintergrunds        flach 1 = ohne Bergkette am Horizont (Preußen)
//   klang    ein Geräusch trägt die Szene: schnee | wind | regen | feuer | still        taten   Taten der Missionssprache, nur in der Kopie
//   buehne   Ort, ab dem alle Plätze zählen: [rechts, hinten], gesehen von jemandem, der im Dorf steht und die Straße hinausblickt        umkreis  so weit bleiben Unbeteiligte weg (6)
//   leute    Darsteller, siehe hol() in js/szene/abschrift.js. sd (0..1) wählt Gesicht, Haar und Farben: Variante = (sd * 13,37 mod 1) * Zahl der Varianten, Palette TINT in js/render/figures/skin.js
//   bilder   [{ art, ort, blick, scharf, fahrt, stell, aus, dauer, who, name, spricht, txt, miene, stimme, tu, taten, sieht, wenn, blende, musik, stark }]
//     art    auge (Augenhöhe) | steh | folge | nah | totale | kran        ort  worauf es ankommt        blick  wohin die Kamera über den Ort hinweg schaut; ohne Angabe steht sie vor dem Ort und sieht ihn an
//     achse  1 = die Leute stellen sich um die Linie Kamera–Ziel statt um die Straße, für Blicke über Schultern hinweg (links im Bild ist dann +)
//     fahrt  vor (Vorgabe) | seit | zurueck | steht        stell  Abweichungen { d, g, h, k, s, zs, mm } oder [Anfang, Ende], siehe ARTEN in js/szene/kameramann.js        aus  1 = die Fahrt läuft aus
//     who    Speaker ID, name overrides the caption ('' hides it), spricht identifies the speaking actor.
//     dauer  Sekunden, nie kürzer als Lesezeit und Aufnahme, ab  Sekunde, in der der Satz erscheint        sieht  Darsteller, die zu sehen sein müssen (sonst: der Ort oder alle), bis 0..1 nur im ersten Teil des Bildes
//     stimme [Sprecher, Wortlaut, ab Sekunde, Name]  ein Satz aus assets/stimmen/verzeichnis.json, höchstens einer je Szene
//     tu     { darsteller: Tat oder [Tat, …] }, Taten siehe tu() in js/szene/abschrift.js        musik  Stimmung, die mit diesem Bild leise einsetzt (stark 0..1)
//   frage    Kennung einer Entscheidung: Das letzte Bild bleibt stehen, die Antworten stehen im unteren Balken. folge { Nummer der Antwort: Bilder oder { leute, wetter, bilder } }
//   ohne     Closing shots when the question must arrive later by letter.
//   sonst    'blasen' | 'still': was geschieht, wenn die Szene entfällt (Vorgabe: mitten in der Mission Sprechblasen, sonst nichts)
import firngauP01 from './missions/opening-p01.js';
import firngauP02 from './missions/opening-p02.js';
import firngauP03 from './missions/opening-p03.js';
import bannerZinnwart from './missions/banner-zinnwart.js';
import firngau01 from './missions/opening-m01.js';
import roofTight from './missions/roof-tight.js';
import firngau02 from './missions/opening-m02.js';
import firngau03 from './missions/opening-m03.js';
import biggestGate from './missions/biggest-gate.js';
import firngau04 from './missions/opening-m04.js';
import thirteenthGuest from './missions/thirteenth-guest.js';
import firngau05 from './missions/opening-m05.js';
import firngau06 from './missions/opening-m06.js';
import firngau07 from './missions/opening-m07.js';
import firngau08 from './missions/opening-m08.js';
import firngau09 from './missions/opening-m09.js';
import fivePastNoon from './missions/five-past-noon.js';
import firngau10 from './missions/opening-m10.js';
import rescue from './missions/rescue.js';
import firngau11 from './missions/opening-m11.js';
import firngau12 from './missions/opening-m12.js';
import firngau13 from './missions/opening-m13.js';
import fourFires from './missions/four-fires.js';
import firngau14 from './missions/opening-m14.js';
import firngau15 from './missions/opening-m15.js';
import fordHome from './missions/ford-home.js';
import opening1 from './preussen/auftakt1.js';
import vespers from './preussen/vesper1.js';
import eastWind from './preussen/ostwind.js';
import opening2 from './preussen/auftakt2.js';
import bellRope from './preussen/nachtseil.js';
import lastStrike from './preussen/letzterschlag.js';
import opening3 from './preussen/auftakt3.js';
import brickRing from './preussen/ziegelring.js';
import moveIn from './preussen/einzug.js';
import opening9 from './preussen/auftakt9.js';
import nightVisitor from './preussen/nachtgast.js';
import nightFire from './preussen/brandnacht.js';
import forestRoad from './preussen/abgang2.js';
import crown from './missions/crown.js';
import key from './preussen/abgang1.js';
import firstRain from './missions/first-rain.js';
import saltRoad from './missions/salt-road.js';
import departure from './preussen/abgang9.js';

const ALLE = t => ({ burga: t, zug: t, hund: t });

const ruht = sz => ({ ...sz, ruht: 1 });

export const SZENEN = {
  // Die 7 Schlüsselszenen des gestrafften Firngaus bleiben aktiv; übrige Auftakt-/Füllszenen ruhen (mit settings.szenen='immer' weiter prüfbar).
  'p01.auftakt': firngauP01,
  'p02.auftakt': ruht(firngauP02),
  'p03.auftakt': ruht(firngauP03),
  'p03.abgang': ruht(bannerZinnwart),
  'm01.regen': ruht(firstRain),
  'm01.auftakt': ruht(firngau01),
  'm01.abgang': ruht(roofTight),
  'm02.auftakt': ruht(firngau02),
  'm03.auftakt': ruht(firngau03),
  'm03.tor': biggestGate,
  'm04.auftakt': ruht(firngau04),
  'm04.widder': ruht(thirteenthGuest),
  'm05.salzweg': ruht(saltRoad),
  'm05.auftakt': ruht(firngau05),
  'm06.auftakt': ruht(firngau06),
  'm07.auftakt': ruht(firngau07),
  'm08.auftakt': ruht(firngau08),
  'm09.auftakt': ruht(firngau09),
  'm09.verrat': fivePastNoon,
  'm10.ausbruch': rescue,
  'm10.auftakt': ruht(firngau10),
  'm11.auftakt': ruht(firngau11),
  'm12.auftakt': ruht(firngau12),
  'm13.auftakt': ruht(firngau13),
  'm13.feuer': fourFires,
  'm14.abgang': crown,
  'm14.auftakt': ruht(firngau14),
  'm15.auftakt': ruht(firngau15),
  'm15.abgang': ruht(fordHome),
  'mb1.abgang': key,
  'mb1.auftakt': opening1,
  'mb1.vesper': vespers,
  'mb1.ostwind': eastWind,
  'mb2.abgang': forestRoad,
  'mb2.auftakt': opening2,
  'mb2.nachtseil': bellRope,
  'mb2.letzterschlag': lastStrike,
  'mb3.auftakt': opening3,
  'mb3.ziegelring': brickRing,
  'mb3.einzug': moveIn,
  'mb9.abgang': departure,
  'mb9.auftakt': opening9,
  'mb9.nachtgast': nightVisitor,
  'mb9.brandnacht': nightFire,
  // Burgas Leute kommen aus dem Schnee. Zwölf Menschen, ein Hund, eine Frage
  'm07.hund': {
    n: 'Zwölf Leute, ein Hund', platz: 'mitte', buehne: 'dorf:rand', zaehl: '{ort}, im {monat}. {leute} Leute, Vorrat für {brotwochen} Wochen.', licht: { stunde: 19.45, upperTorchScale: 0.25 }, wetter: { k: 'snow', a: 0.55 }, nebel: 0, schleier: 'schnee', klang: 'schnee', musik: null,
    leute: {
      burga: { kind: 'peasantF', sd: 0.092, ort: [0, 0], dreh: 0.05, haltung: 'idle' }, // die junge Frau mit rotem Haar, wie auf ihrem Bildnis. Die Figur bandit trägt Vollbart
      zug: { // Mädchen, Wildschütz, der Bärtige, Mutter, Junge, die Alte, einer mit Sack, einer mit Holz, der Müde, ein Dicker, die Frau beim Müden
        kinds: ['child', 'poacher', 'bandit', 'peasantF', 'child', 'peasantF', 'peasant', 'peasant', 'peasant', 'peasant', 'peasantF'], sd: [0.254, 0.324, 0.043, 0.535, 0.306, 0.342, 0.956, 0.043, 0.657, 0.482, 0.122],
        ort: [[-0.62, 0.72], [-1.75, 0.5], [0.92, 0.72], [-1.12, 0.78], [1.62, 0.3], [1.38, 1.25], [0.12, 1.75], [-2.3, 1.55], [2.1, 1.95], [-1.3, 2.3], [2.5, 2.2]],
        haltung: ['idle', 'idle', 'idle', 'idle', 'frieren', 'frieren', 'idle', 'idle', 'ill', 'frieren', 'idle'], gang: ['walk', 'walk', 'walk', 'walk', 'walk', 'walk', 'walk', 'walk', 'hinken', 'walk', 'walk'],
        traegt: [null, null, null, null, null, null, 'loot', 'wood', null, null, null], dreh: [-1.4, -2.2, -0.35, 1.5, -1.0, -0.5, 0.7, 0.9, -0.5, 0.35, -1.0],
      },
      hund: { kind: 'dog', sd: 0.11, ort: [-0.72, -0.5], dreh: 0.35, haltung: 'sit' },
      mechthild: { kind: 'peasantF', sd: 0.535, ort: [0.62, -2.5, 3.14], versteckt: 1 },
      volk: { wer: 'volk', n: 5, nah: 'dorf:rand', versteckt: 1 },
    },
    bilder: [
      { art: 'auge', ort: 'dorf:rand', blick: 'kartentor:0', scharf: '@burga', dauer: 6.5, stell: [{ d: 6.5, k: 1.0 }, { d: 5.7, k: 0.95 }], stimme: ['mann', 'Das wird ein langer Winter.', 1.9, 'Im Dorf'], tu: { burga: ['geh', 'dorf:rand', 5.6, 'kartentor:0'], zug: ['geh', 'dorf:rand', 5.9, 'kartentor:0', 0.6, 2.4], hund: ['geh', 'dorf:rand', 4.4, 'kartentor:0'] } },
      { art: 'auge', ort: '@burga', blende: 0.12, stell: [{ d: 4.65, mm: 74, h: 0.66, g: -0.29, zs: 0.16 }, { d: 4.12, mm: 91, h: 0.72, g: -0.13, zs: 0.1 }], dauer: 6.5, who: 'raeuberin', name: '', spricht: 'burga', txt: 'Burga. Wir stehlen heute nicht. Wir fragen.', sieht: ['burga'], tu: { burga: [['stell', [0, 0]], [1.8, 'tu', 'talk'], [3.6, 'ruhe']], 'zug:3': [[0.4, 'tu', 'pray']], 'zug:2': [2.2, 'schau', '@burga'] } },
      { art: 'auge', ort: '@hund', dauer: 5, blende: 0.5, stell: [{ g: -0.22, d: 3.3, k: 0.36, h: 0.36, mm: 46 }, { g: -0.14, d: 3.1, k: 0.36, h: 0.36, mm: 46 }], who: 'beraterin', txt: 'Der Hund hat als Einziger noch nichts gesagt. Ihm glaube ich.', tu: { zug: ['ruhe'], 'zug:3': ['tu', 'pray'], hund: ['stell', [-0.3, -1.55]] } },
      { art: 'auge', ort: 'dorf:rand', blick: 'feuer', achse: 1, blende: 0.135, scharf: '@burga', sieht: ['burga'], dauer: 7, aus: 1, stell: [{ d: 6, k: 1.12 }, { d: 5.4, k: 1.12 }], who: 'raeuberin', spricht: 'burga', txt: 'Zwölf Leute, ein Hund, kein Dach. Im Wald ist es zu kalt für schlechte Menschen.', tu: { // Positive offsets point left in this reverse angle.
        burga: ['stell', [0.72, 0.5, 0.42]], hund: ['stell', [-0.38, -0.95, 0]], mechthild: ['stell', [-0.62, -2.6, 3.3]], zug: ['stell', [[0.2, 0.42, 0], [-1.15, 0.35, 0.1], [1.85, 0.15, 0.1], [1.3, -0.4, 0], [1.68, -0.3, 0], [-1.62, -0.15, 0.1], [-0.85, 1.2, 0], [1.5, 1.25, 0.2], [-2.0, 0.55, 0.1], [2.6, 0.8, -0.4], [-2.36, 0.6, 0.2]]], 'zug:8': ['tu', 'idle'],
        volk: [['stell', [[2.7, -3.3], [3.4, -2.8], [-2.3, -3.1], [-3.0, -3.7], [1.7, -4.3]]], ['schau', '@burga']] } },
    ],
    frage: 'm07.burga',
    // Mechthild closes the scene if Burga has to ask by letter.
    ohne: [{ art: 'auge', ort: '@mechthild', dauer: 4.5, blende: 0.12, stell: [{ d: 4.55, mm: 98, g: 0.45, h: 0.72, zs: -0.1 }, { d: 4.45, mm: 104, g: 0.41, h: 0.73, zs: -0.09 }], who: 'beraterin', spricht: 'mechthild', txt: 'Wartet hier. Ich zähle nach, was wir entbehren können.', tu: { burga: ['weg'], zug: ['weg'], hund: ['weg'], mechthild: ['stell', [0.35, -1.7, 3.0]], volk: ['stell', [[-1.9, -3.9, 3.0], [-2.7, -3.4, 2.8], [2.6, -3.5, 3.4], [3.3, -4.1, 3.4], [1.9, -4.6, 3.2]]] } }],
    folge: {
      // Scheune: Sie gehen hinein, der Hund bleibt noch sitzen, sieht uns an und läuft als Letzter hinterher
      0: [{ art: 'auge', ort: 'dorf:rand', blick: 'feuer', achse: 1, blende: 0.135, scharf: '@hund', sieht: ['hund', 'mechthild'], bis: 0.3, dauer: 8, stell: [{ d: 4.9, k: 0.62 }, { d: 4.6, k: 0.62 }], musik: 'peace', stark: 0.5, who: 'beraterin', spricht: 'mechthild', ab: 2.6, txt: 'Zwölf. Und ein Hund. Ich schreibe dreizehn.', tu: {
        mechthild: [['stell', [1.7, -1.4, 2.75]], [2, 'schau', '@hund'], [5.4, 'schau', 'feuer']], burga: [['stell', [-0.5, -1.7]], ['geh', 'feuer', 0, null, 0.6]], zug: [['stell', [[-0.95, -1.55], [-1.7, -0.6], [0.5, -1.0], [0.15, -1.75], [0.35, -1.5], [-1.4, -1.3], [0.75, -0.3], [-0.75, -0.55], [-2.1, 0.2], [-1.25, 0.25], [0.2, -0.35]]], ['geh', 'feuer', 0, null, 0.6]], hund: [['stell', [-0.3, 1.1, 2.7]], [3.9, 'geh', 'feuer', 0, null, 0.6]] } }],
      // Brot: Ein Laib wird gebrochen, dann geht der Zug, der Hund sieht noch zum Feuer
      1: { leute: { mechthild: { kind: 'peasantF', sd: 0.535, ort: [0.12, -0.95, 3.14], traegt: 'bread' } }, bilder: [
        { art: 'auge', ort: '@burga', dauer: 4, sieht: ['burga', 'mechthild'], stell: [{ g: 1.05, d: 3.9, k: 0.85, h: 0.64, mm: 38, zs: 0.34 }, { g: 0.95, d: 3.7, k: 0.85, h: 0.64, mm: 38, zs: 0.34 }], tu: { burga: [['schau', '@mechthild'], [1.2, 'tu', 'eat']], zug: ['stell', [[0.5, 0.66, -0.25], [-1.9, 1.2, 0.2], [0, 2.6, 0.1], [0.75, 1.3, -0.1], [1.15, 1.7, -0.2], [-1.3, 1.5, 0.1], [-1.2, 2.9, 0.1], [-0.7, 1.9, 0.2], [-2.6, 1.7], [-1.9, 2.3, 0.1], [-2.6, 2.6]]], 'zug:0': ['tu', 'eat'], 'zug:4': ['tu', 'eat'], hund: [['stell', [0.94, -0.23, -1.05]], ['schau', '@mechthild'], [2.6, 'tu', 'idle']] } },
        { art: 'auge', ort: 'dorf:rand', blick: 'kartentor:0', scharf: '@hund', dauer: 5, stell: [{ d: 5.4, k: 0.8 }, { d: 5.0, k: 0.8 }], tu: { mechthild: ['weg'], burga: ['geh', 'kartentor:0'], zug: ['geh', 'kartentor:0'], hund: [['stell', [0.42, -0.8]], ['tu', 'idle'], ['schau', 'feuer'], [3.1, 'geh', 'kartentor:0']] } }] },
      // Tor: das erste Bild noch einmal, leer
      2: { wetter: { k: 'snow', a: 1 }, bilder: [{ art: 'auge', ort: 'dorf:rand', blick: 'kartentor:0', dauer: 5.5, stell: [{ d: 6.5, k: 1.0 }, { d: 5.7, k: 0.73 }], tu: ALLE([['spur', 'kartentor:0', 6.4], ['weg']]) }] },
    },
    sonst: 'blasen',
  },
};
