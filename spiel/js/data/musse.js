// Was tut, wer keine Arbeit hat? Reine Daten für js/sim/musse.js: Lagen der Burg, Plätze je Gebäude, Tätigkeiten mit ihrem Gewicht je Lage.
// Neue Tätigkeit: eine Zeile in TUN. Neuer Platz: eine Zeile in PLATZ, seine Art dann bei einer Tätigkeit unter `wo` nennen.
import { SPOTS } from './spots/index.js';
import { FEUER, FEUER_ORDEN } from './spots/burg.js';

// ---------- Lagen ----------
// Bits, damit eine Lage als eine Zahl im Spielstand steht. Bestimmt werden sie in bestimme() (js/sim/musse.js)
export const LAGE = { regen: 1, schnee: 2, nacht: 4, winter: 8, hunger: 16, unmut: 32, zorn: 64, hoch: 128, fest: 256, turnier: 512, kirche: 1024, gefahr: 2048, sucht: 4096, morgen: 8192, mittag: 16384, abend: 32768 };
export const OHNE_GEFOLGE = LAGE.regen | LAGE.nacht | LAGE.gefahr | LAGE.hunger | LAGE.unmut | LAGE.fest | LAGE.turnier;
export const MASS = {
  tableGuests: 4, tableVisit: [45, 80],
  ankommen: [8, 24],                              // Zeit zum Umschauen am Ziel, Teil der Muße dort
  takt: 60,                                       // so oft wird die Lage bestimmt (Ticks): vier Mal je Woche, einmal davon genau zum Wochenbeginn
  weit: 26, nah: 11,                              // so weit von der Burgtür liegen Ziele; nah gilt, solange ein Betrieb Leute sucht
  regen: 0.4, nacht: 0.785, tag0: 5.6, tag1: 19.4,  // Regen ab dieser Stärke; Anteil des Lichttags wie in Stage.hourAt, dazu die Grenzen für eine feste Stunde
  unmut: 40, zorn: 25, hoch: 80,                  // Beliebtheit
  kirche: 120,                                    // so lange nach dem Läuten macht man sich auf den Weg
  morgen: [5.6, 8.4], mittag: [11.3, 13.2], abend: [17, 22.9], // Stunden für die Lagen gleichen Namens. Ohne Tageslauf gibt es keine davon
  neubau: 320, gefahr: 22, wild: 14, sicher: 8,   // so lange lockt ein neuer Bau; Umkreis der Burgtür ohne Feinde, ohne Wölfe und Strolche; Umkreis eines Ziels
};

// ---------- Viertel ----------
// nah: so dicht stehen Nachbarn eines Viertels. Ein Platz gilt, wenn er höchstens `burg` von der Burgtür, höchstens `haus` von einem eigenen Wohnhaus oder an einem Treffbau liegt.
// anger: näher an der Burgtür braucht ein Viertel keinen eigenen Dorfplatz. lockt: um so viel lieber bleibt man im Umkreis `haus` um das eigene Haus. mitte: woran die Mitte hängt, das Erste, was da ist
export const VIERTEL = { nah: 12, hoechstens: 6, burg: 26, haus: 14, anger: 15, lockt: 2.2, treff: ['well', 'fountain', 'inn', 'market', 'chapel', 'church', 'minster', 'abbey', 'kapellenzelt', 'hain', 'maypole', 'stage'], mitte: ['well', 'fountain', 'market', 'inn', 'chapel', 'church'] };
// Runde: Takte je Redezug (eine volle Geste), so weit steht man auseinander, Anteil der Züge mit Gelächter und wie lange es dauert, Anteil der Redner, die weiterreden. Gruß: Takte zum Abschied, Abstand, ab dem man im Vorbeigehen winkt, wie lange, wie viel später der andere antwortet, frühestens wieder.
// allein: so lange wartet einer auf Gesellschaft, warte: wenn schon jemand unterwegs ist, steif: so lange sieht man zu, ohne sich einmal zu strecken, regt: so oft wendet sich, wer zuhört, genug: so lange nach einem Schwatz sucht man keinen neuen
export const RUNDE = { zug: 34, weit: 4, lacht: 0.11, lachen: 24, weiter: 0.35, gruss: 11, vorbei: 3.3, winkt: 11, antwort: 3, wieder: 600, allein: 50, warte: 100, steif: 90, regt: 40, genug: 110 };
// Bank vor dem Haus, örtlich wie PLATZ. sitz: so weit neben der Mitte sitzt man. anteil: so viele Häuser haben eine
export const BANK = { x: -1.25, z: 2.2, lang: 0.7, sitz: 0.2, anteil: 0.72, nicht: { 2: [2] } }; // nicht: je Ausbaustufe Hausformen, bei denen dort etwas steht
// Kirchgang nach der Uhr: [Stunde, Anteil der Freien, höchstens draußen, 1 = der Rest geht hinein, so viele Kacheln Weg geht man dafür]. Ohne Uhr läutet es alle `sonst` Takte. haelt: um so viele Takte länger als der Segen im Vorbeigehen hält der nach der Andacht, denn geläutet wird seltener als früher
export const LAEUTEN = { uhr: [[6.2, 0.4, 8, 1, 30], [12, 0.15, 5, 1, 20], [17, 0.42, 8, 1, 30]], sonst: 480, haelt: 960 };
// Wirtshaus am Abend: Stunden, Gäste je Haus höchstens, Anteil derer, die am nächsten wohnen, und wie viele Kacheln Weg man dafür geht
export const ZECHE = { von: 17.5, bis: 22.2, gaeste: 8, anteil: 0.38, weit: 60, trocken: 6, frueh: 16.2, fern: 20, heim: 22.7, sitzt: 60, wohnt: 30 }; // wohnt: Gerufen wird nur, wer höchstens so viele Kacheln Weg vom Wirtshaus wohnt. trocken: so viele sitzen dort auch ohne Bier. frueh: Wer weiter weg ist als `fern`, geht schon dann los. heim: Ab dann werden die Gäste heimgeschickt; wer bis dahin nicht mehr `sitzt` Takte dort hätte, geht gar nicht erst hin
// Heimweg: Zwischen `um` und `streut` Stunden später liegt jeder im Bett. Wer es weit hat, bricht früher auf, je Kachel Weg `je` Takte (gemessen: bergauf und über Äcker geht es langsamer als auf der Straße). Ab der Stunde `ab` wird gerechnet: Irgendwo hin geht dann nur noch, wer dort wenigstens `lohnt` Takte bliebe und trotzdem rechtzeitig daheim wäre, und ab der Stunde `spaet` nur noch dorthin, wo er höchstens `nah` Kacheln vom Bett ist.
// feuer: Wer nachts vom Burgfeuer aufsteht und weiter als so viele Kacheln vom Bett ist, bleibt bis zum Morgen dort
export const HEIM = { ab: 16, spaet: 17.6, um: 22.7, streut: 0.8, je: 7.5, lohnt: 60, nah: 26, feuer: 4 };
// Mittag: [von, bis]: In dieser Zeit wird nach und nach zu Tisch gerufen. anteil: so viele Freie, davon draußen auf Bank, Holz und Anger (die übrigen essen daheim), je Schub höchstens `zugleich`
export const TISCH = { um: [11.3, 12.4], anteil: 0.8, draussen: 0.58, zugleich: 4 };
// Wo morgens einer vor der Haustür steht und sich reckt (örtlich, neben dem Türweg), und wie viele Takte nach dem Vorigen der Nächste aus demselben Haus kommt
export const MORGENS = { p: [[-0.5, 2.4], [1.02, 2.2]], abstand: 34 };
// Wer eben erst sitzt oder kniet, wird so viele Takte lang nicht wieder weggeholt, und wer nur noch `gleich` Kacheln vor seinem Platz ist, darf sich erst setzen
export const SITZT = { ruhe: 90, gleich: 4 };
// Regen: Wer höchstens `nah` Kacheln entfernt wohnt, geht heim (auch zum Essen), statt sich unterzustellen, bis `anteil` der Freien drinnen ist, ab der Stunde `abend` alle. los: so viele Takte steht man im Freien und unterm Vordach höchstens noch da, bevor man losläuft, damit nicht alle im selben Augenblick rennen. trocken, streut: Takte, nach denen man daheim wieder nach dem Wetter sieht. schub: so viele werden höchstens im selben Takt gerufen
export const REGEN = { nah: 12, anteil: 0.5, abend: 18.5, alle: 0.95, los: [22, 45], trocken: 70, streut: 110, schub: 8 };
export const GREIS = 55; // ab diesem Alter sitzt man gern auf der Bank vor dem Haus

// ---------- Plätze ----------
// Wie in js/data/spots: [x, z, Blick] örtlich zur Gebäudemitte bei Drehung 0, Tür nach +z. max: höchstens so viele (sonst 5). g: Beliebtheit des Orts (sonst 1).
// drin: liegt auf der gesperrten Grundfläche, der Weg führt vom Betretpunkt über `via` dorthin und genauso zurück. haus: dort geht es durch die Tür hinein, von außen ist niemand zu sehen.
// einig: wer dazukommt, macht mit, was die anderen dort schon tun.
const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2, { sin, cos, atan2, PI } = Math; // Blick nach -z, +z, +x, -x
const rund = v => Math.round(v * 100) / 100;
// Halbkreise vor einem Punkt, alle schauen ihn an. L: [Abstand, Anzahl, halber Öffnungswinkel, Versatz]
const bogen = (fx, fz, L) => L.flatMap(([r, n, w, v = 0]) => Array.from({ length: n }, (_, i) => { const a = (n > 1 ? (i / (n - 1) * 2 - 1) * w : 0) + v, x = fx + sin(a) * r, z = fz + cos(a) * r; return [rund(x), rund(z), rund(atan2(fx - x, fz - z))]; }));
// Kreis um die Gebäudemitte
const kreis = (r, n, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 2 * PI; return [rund(sin(a) * r), rund(cos(a) * r), rund((a + PI) % (2 * PI))]; });
// n Leute, die einander ansehen. Die ersten beiden stehen sich gegenüber
const runde = (cx, cz, a0 = 0, R = 0.44) => [0, PI, PI / 2, -PI / 2].map(v => { const x = cx + sin(a0 + v) * R, z = cz + cos(a0 + v) * R; return [rund(x), rund(z), rund(atan2(cx - x, cz - z))]; });
// Reihen vor einer Tür mit Blick nach -z: je Reihe [z, x…]
const reihen = L => L.flatMap(([z, ...X]) => X.map(x => [x, z, N]));
// Zuschauer vor einer Werkstatt, die Mitte bleibt für den Weg des Meisters frei
const schau = (z = 2.75) => [[-0.35, z, N], [1.35, z, N], [-1.0, z + 0.12, N], [1.95, z + 0.1, -2.8], [-0.7, z + 0.85, N]];
const ohne = L => L.map(([x, z, a]) => [x, z, a]);
// Auflauf vor der Burg, alle schauen zur Tür. Die erste Stelle liegt gleich davor, die übrigen dahinter und zu beiden Seiten: Steht vor der Tür die eigene Besatzung, rückt das Volk so weit ab, dass es unter sich ist (sammelplatz in js/sim/musse.js)
// [Abstand der ersten Reihe, Winkel]. Vorn sieben, dahinter sechs, dann noch drei. In Reih und Glied stehen Soldaten, Murrende nicht: Jeder steht ein wenig neben seinem Platz. feuer: Hier brennt es, dort steht keiner
const TOR = [0, 4.9], STELLEN = [[3.7, 0], [4.6, 0], [5.5, 0], [6.6, 0], [8.2, 0], [3.6, -1.2], [3.6, 1.2], [5.0, -1.0], [5.0, 1.0]], schief = ([x, z], i) => { const X = rund(x + 0.17 * sin(i * 5.1 + z)), Z = rund(z + 0.17 * cos(i * 3.7 + x)); return [X, Z, rund(atan2(TOR[0] - X, TOR[1] - Z))]; };
const vorplatz = feuer => [[[1.75, 4, 0.95], [2.55, 5, 0.85], [3.35, 6, 0.8]], ...STELLEN.map(([r, v]) => [[r, 7, 3.1 / r, v], [r + 0.8, 6, 2.6 / (r + 0.8), v], [r + 1.6, 3, 1.05 / (r + 1.6), v]])].map((L, i) => ['burgtor', { p: bogen(...TOR, L).map((q, k) => (i ? schief(q, k) : q)).filter(([x, z]) => (z > 4.7 || Math.abs(x) > 4.7) && (!feuer || Math.hypot(x - feuer[0], z - feuer[1]) > 1.7)), max: 16 }]);
// Am Burgfeuer im Hof: erst fünf auf ihren Hockern, dann zwei im Stehen, alle zum Feuer gewandt. Je Platz [x, z, Weg vom Tor des Hofs aus]. Wo rings ums Feuer Platz ist und wo das Tor sitzt, ist je Bauweise anders, aber in allen drei Ausbaustufen gleich
const amFeuer = L => ['feuer', { p: L.map(([x, z]) => [x, z, rund(atan2(FEUER[0] - x, FEUER[1] - z))]), wege: L.map(q => q.slice(2)), max: 7, drin: 1 }], schwatz = (L, ...via) => ['hof', { p: L, max: 3, drin: 1, via }];
// Prußen, Litauer und Polen haben vorn am Tor dicke Mauern oder Pfosten: Man sitzt hinter dem Feuer und schaut zum Tor. T: Weg durchs Tor in den Hof
const HALB = (...T) => amFeuer([[-1.25, 2.29, ...T], [-1.49, 1.89, ...T], [-1.89, 1.65, ...T, [-1.0, 1.6], [-1.55, 1.25]], [-2.36, 1.61, ...T, [-1.0, 1.6], [-1.55, 1.25], [-2.3, 1.2]], [-2.79, 1.79, ...T, [-1.0, 1.6], [-1.55, 1.25], [-2.3, 1.2], [-2.7, 1.3]], [-0.78, 1.38, ...T], [-2.25, 0.85, ...T, [-1.0, 1.6], [-1.55, 1.15]]]);
const RECHTS = [[1.8, 1.95, 0.95], [2.45, 2.3, -2.4], [2.35, 1.6, -0.4]];
// In der gewöhnlichen Hauptburg und in denen der Burgherren (js/render/models/kern.js) darf in der Mitte eine Treppe stehen: Wer hinter das Feuer will, geht zwischen Feuer und Treppe durch
const GASSE = [[-0.1, 3.3], [-0.98, 3.12], [-1.24, 2.6]];

export const PLATZ = {
  keep: [amFeuer([[-1.99, 3.43, [-0.1, 3.3]], [-1.5, 3.05, [-0.1, 3.3]], [-2.03, 1.76, ...GASSE, [-1.5, 1.85]], [-2.75, 1.94, ...GASSE, [-1.5, 1.6], [-2.3, 1.42]], [-2.72, 3.29, [-0.1, 3.3], [-1.3, 3.4], [-1.7, 3.74], [-2.4, 3.72]], [-0.98, 2.15, GASSE[0], GASSE[1]], [-3.35, 2.75, [-0.1, 3.3], [-1.3, 3.4], [-1.7, 3.74], [-2.6, 3.72], [-3.3, 3.3]]]), schwatz([[2.15, 2.55, 0.62], [2.62, 3.0, -2.5], [2.95, 2.4, -0.9]], [0.05, 3.65], [1.75, 3.62]),
    ['stube', { p: [[0.9, 2.75, N]], max: 10, haus: 1, via: [[0.15, 3.6]] }], ...vorplatz()],
  house: [['tuer', { p: [[0.72, 2.85, E], [1.48, 2.85, W], [1.1, 3.47, N]], max: 3 }], ['schwelle', { p: [[0.05, 1.72, S]], max: 1, drin: 1, via: [[0.05, 2.4]] }], ['dach', { p: [[-0.17, 1.4, S], [0.4, 1.42, S]], max: 2, drin: 1, via: [[0.05, 2.4], [0.05, 1.75]] }], ['stube', { p: [[0.05, 1.12, N]], max: 6, haus: 1, via: [[0.05, 2.4], [0.05, 1.75]] }], ['bank', { p: [[BANK.x - BANK.sitz, BANK.z, S], [BANK.x + BANK.sitz, BANK.z, S]], max: 2, g: 1.2 }]],
  granary: [['dach', { p: [[-1.5, 1.1, S, 0.42]], max: 1, drin: 1, via: [[-1.43, 2.0]] }], ['laube', { p: [[-1.42, 2.55, N], [-0.55, 2.5, N], [0.5, 2.5, N]], max: 3 }], ['speicher', { p: bogen(-0.9, 1.9, [[1.25, 3, 0.7], [2.0, 5, 0.85], [2.8, 6, 0.8]]), max: 14 }]],
  market: [['stand', { p: [[-0.9, 0.45, W], [0.9, 0.45, E], [-1.8, -0.88, N], [1.8, -0.88, N], [0.82, 1.98, E], [-0.72, 2.05, W]], max: 5 }]],
  well: [['schoepfen', { p: [[-0.79, 1.08, N], [0.79, 1.08, N]], max: 2 }], ['musik', { p: [[0.1, 2.25, S]], max: 1 }], ['brunnen', { p: runde(-2.2, 2.3, 0.8), max: 4 }], ['brunnen', { p: runde(2.4, 2.2, -0.8), max: 4 }]],
  fountain: [['schoepfen', { p: [[-0.95, 1.8, 2.6], [0.95, 1.8, -2.6]], max: 2 }], ['musik', { p: [[0.3, 2.75, S]], max: 1 }], ['brunnen', { p: runde(-2.5, 2.6, 0.8), max: 4 }], ['brunnen', { p: runde(2.5, 2.6, -0.8), max: 4 }]],
  inn: [['schank', { p: [[-1.85, 1.61, N], [-1.3, 1.61, N], [-1.85, 0.93, S], [-1.25, 0.93, S]], max: 4, drin: 1, via: [[-0.4, 1.95]], wege: [null, null, [[-0.45, 1.9], [-0.55, 0.66]], [[-0.45, 1.9], [-0.55, 0.66]]] }], ['schank', { p: [[0.6, 1.76, N], [1.12, 1.74, N], [0.62, 1.08, S], [1.1, 1.06, S]], max: 4, drin: 1, via: [[-0.2, 1.95]], wege: [null, null, [[-0.2, 1.9], [0.0, 0.76]], [[-0.2, 1.9], [0.0, 0.76]]] }],
    ['dach', { p: [[-2.12, 0.16, S]], max: 1, drin: 1, via: [[-0.4, 1.9], [-0.45, 0.64]] }], ['dach', { p: [[1.46, 0.06, S]], max: 1, drin: 1, via: [[-0.4, 1.9], [-0.2, 0.72], [1.36, 0.66]] }], ['schankstube', { p: [[-0.55, 0.1, N]], max: 8, haus: 1, via: [[-0.4, 1.9]] }]],
  chapel: [['andacht', { p: reihen([[3.75, -0.95, 0.1], [4.5, -1.35, -0.42, 0.5], [5.25, -0.95, 0.1, 1.05]]), max: 8 }], ['dach', { p: [[-0.64, 1.42, S], [-0.2, 1.42, S]], max: 2, drin: 1, via: [[-0.42, 2.3]] }], ['gestuehl', { p: [[-0.42, 0.6, N]], max: 14, haus: 1, via: [[-0.42, 2.3]] }]],
  church: [['andacht', { p: reihen([[5.2, -0.5, 0.45], [5.95, -0.95, -0.02, 0.92], [6.7, -0.5, 0.45, 1.4]]), max: 8 }], ['dach', { p: [[0.63, 3.58, S], [-0.63, 3.58, S], [0.42, 3.98, S], [-0.42, 3.98, S]], max: 4, drin: 1, via: [[0, 4.2]] }], ['gestuehl', { p: [[0, 1.2, N]], max: 24, haus: 1, via: [[0, 4.2]] }]],
  minster: [['andacht', { p: reihen([[7.7, -0.5, 0.5], [8.45, -1.0, 0, 1.0], [9.2, -0.5, 0.5, 1.5]]), max: 8 }], ['dach', { p: [[1.42, 6.26, S, 0.17], [-1.42, 6.26, S, 0.17], [2.2, 6.22, S, 0.17], [-2.2, 6.22, S, 0.17]], max: 4, drin: 1, via: [[0.5, 6.7]] }], ['gestuehl', { p: [[0, 3, N]], max: 30, haus: 1, via: [[0, 6.7]] }]],
  abbey: [['andacht', { p: reihen([[5.2, 0.05, 0.95], [5.95, -0.4, 0.5, 1.4]]), max: 5 }], ['gestuehl', { p: [[0.5, 2.2, N]], max: 14, haus: 1, via: [[0.5, 4.2]] }]],
  shrine: [['andacht', { p: [[0.05, 1.1, N], [-0.5, 1.3, 2.75]], max: 2 }]],
  stage: [['parkett', { p: [[-0.9, 0.9, N], [-1.4, 0.9, N], [-0.45, 0.9, N], [1.25, 0.9, N], [1.62, 0.9, N]], max: 5, drin: 1, via: [[0.4, 2.0], [0.36, 1.16]] }], ['parkett', { p: [[-0.9, 1.5, N], [-0.45, 1.5, N], [-1.4, 1.5, N], [1.25, 1.5, N], [1.62, 1.5, N]], max: 5, drin: 1, via: [[0.38, 1.76]] }]],
  garden: [['garten', { p: [[-0.5, 1.95, 2.8], [0.55, 1.95, -2.8], [1.95, 0.35, W], [-1.95, 0.35, E]], max: 4 }]],
  pond: [['garten', { p: [[-0.55, 2.45, N], [0.15, 2.5, N], [2.45, 0.5, W], [-2.45, 0.1, E], [1.5, 2.4, -2.7]], max: 5 }]],
  statue: [['garten', { p: [[-0.42, 1.6, N], [0.5, 1.7, N]], max: 2 }]],
  maypole: [['reigen', { p: kreis(1.62, 5, 0.3), max: 5 }], ['musik', { p: [[0.4, 2.75, N]], max: 1 }]],
  barracks: [['zaun', { p: [[-1.05, 3.6, N], [1.55, 3.6, N], [-1.65, 3.62, N], [2.15, 3.62, N], [-0.5, 3.75, 2.9]], max: 5 }]],
  smith: [['werk', { p: ohne(schau()) }]], armourer: [['werk', { p: ohne(schau()) }]], bowyer: [['werk', { p: ohne(schau()) }]], shafter: [['werk', { p: [[0.3, 2.75, N], [-0.4, 2.8, N], [-1.1, 2.75, N], [2.4, 1.6, W]], max: 4 }]], /* kein Unterstand: In der Halle schwenkt er lange Stangen, und jeder Weg hinein kreuzt seinen */ weaver: [['werk', { p: ohne(schau()) }]], tanner: [['werk', { p: [[-0.4, 2.9, N], [1.4, 2.9, N]], max: 2 }]],
  bakery: [['werk', { p: [[-0.75, 2.6, N], [-1.4, 2.65, N], [0.85, 2.7, N]], max: 3 }]], brewery: [['werk', { p: [[-0.75, 2.7, N], [0.85, 2.7, N], [-1.45, 2.75, N]], max: 3 }]], mill: [['werk', { p: [[-0.95, 2.75, N], [1.0, 2.75, N]], max: 2 }]], woodcutter: [['werk', { p: [[0.75, 2.2, 3.6], [1.4, 2.25, 3.7]], max: 2 }]],
  stock: [['holz', { p: [[2.42, -0.75, E], [2.42, 0.05, E], [3.05, -0.4, W]], max: 3, g: 0.5 }], ['holz', { p: [[-2.42, 0.75, W], [-2.42, 0.0, W], [-3.05, 0.4, E]], max: 3, g: 0.5 }]],
  stocks: [['pranger', { p: bogen(0, 0, [[2.0, 3, 0.55], [2.6, 2, 0.35]]), max: 5 }]], cage: [['pranger', { p: bogen(0, 0, [[2.0, 3, 0.55], [2.6, 2, 0.35]]), max: 5 }]],
  court: [['tuer', { p: [[-0.4, 3.35, E], [0.35, 3.35, W], [0, 3.95, N]], max: 3 }]], guild: [['tuer', { p: [[-0.4, 3.35, E], [0.35, 3.35, W], [0, 3.95, N]], max: 3 }]], tithe: [['tuer', { p: [[-1.2, 3.1, E], [-0.45, 3.1, W]], max: 2 }]],
  tourney: [['tribuene', { p: reihen([[3.95, -3.4, -2.7, -2.0]]), max: 5 }], ['tribuene', { p: reihen([[3.95, 1.4, 2.1, 2.8, 3.5]]), max: 5 }]],
  bath: [['bad', { p: [[0.0, 1.2, N]], max: 5, haus: 1, via: [[0.2, 1.8]] }], ['dach', { p: [[-0.22, 1.55, S], [-0.72, 1.55, S]], max: 2, drin: 1 }]],
  // Eigene Bauwerke der Parteien. „<bauweise>:<typ>“ ersetzt die Zeile oben, wo das Modell der Partei anders steht: Der Palast des Ordens hat keinen Hof, das Feuer brennt vor der Tür
  'orden:keep': [['feuer', { p: [...[0, 1, 3, 4, 6].map(i => SPOTS['orden:keep'].idle[i]), ...[1, 4, 8].map(i => SPOTS['orden:keep'].idle[7 + i])].map(([x, z, a]) => [x, z, a]), max: 7 }], ['tuer', { p: [[2.2, 6.2, 0.6], [2.62, 6.75, -2.5], [2.95, 6.1, -0.9]], max: 3 }],
    ['stube', { p: [[0, 2.6, N]], max: 10, haus: 1, via: [[0, 4.0]] }], ...vorplatz(FEUER_ORDEN)],
  'prussen:keep': [HALB([0, 3.0], [-0.55, 2.5]), schwatz(RECHTS, [0, 3.0], [1.6, 3.02]), ['stube', { p: [[0.6, 1.5, N]], max: 10, haus: 1, via: [[0, 3.2], [0.6, 3.0]] }], ...vorplatz()], // die Treppe zur Halle liegt rechts
  'litauen:keep': [HALB([0, 2.25]), schwatz(RECHTS, [0, 2.25]), ['stube', { p: [[0.95, 3.4, N]], max: 10, haus: 1, via: [[0, 3.4]] }], ...vorplatz()], // die Stube liegt im Torturm
  'polen:keep': [HALB([0, 2.25]), schwatz(RECHTS, [0, 2.25]), ['stube', { p: [[0.5, 0.35, N]], max: 10, haus: 1, via: [[0, 2.25]] }], ...vorplatz()], // quer über den Hof zur Halle
  kapellenzelt: [['andacht', { p: reihen([[3.55, -0.5, 0.5], [4.3, -1.0, 0, 1.0]]), max: 5 }], ['gestuehl', { p: [[0, 0.8, N]], max: 10, haus: 1, via: [[0, 2.4]] }]], hain: [['garten', { p: [[-0.55, 4.0, 2.8], [0.55, 4.0, -2.8], [4.0, 0.4, W], [-4.0, 0.3, E]], max: 4 }], ['andacht', { p: [[0, 4.7, N], [-0.75, 4.85, 2.95], [0.75, 4.85, -2.95]], max: 3 }]],
  gestuet: [['werk', { p: [[-1.1, 4.25, N], [1.35, 4.25, N], [-1.75, 4.3, N], [2.0, 4.3, N]], max: 4 }]], speicherkran: [['werk', { p: [[1.1, 4.3, N], [1.75, 4.35, N], [-1.0, 4.3, N]], max: 3 }]],
  // Torbögen: solange niemand das Tor schließt, steht man darunter trocken
  gate1: [['bogen', { p: [[-0.28, -0.85, E], [0.28, -0.45, W], [-0.28, 0.05, E], [0.28, 0.45, W], [-0.28, 0.95, E]], tor: 1 }]],
  gate2: [['bogen', { p: [[-0.68, -1.85, E], [0.68, -1.6, W], [-0.68, -1.15, E], [0.68, -0.9, W], [-0.2, -1.4, S]], tor: 1 }], ['bogen', { p: [[-0.68, -0.2, E], [0.68, 0.05, W], [-0.68, 0.5, E], [0.68, 0.75, W], [0.1, 0.3, S]], tor: 1 }]],
};
PLATZ['danzig:keep'] = PLATZ['orden:keep']; // auch vor dem Rathaus brennt es vor der Tür
// Wer sonst noch ein Vordach hat: der Ruheplatz aus js/data/spots liegt an der Hauswand und ist in jeder Variante frei
for (const t of ['smith', 'armourer', 'bowyer', 'tanner', 'weaver', 'chandler', 'bakery', 'brewery', 'mill', 'healer', 'guardhouse', 'court', 'guild', 'barracks', 'armoury', 'tithe', 'kitchen', 'stable', 'woodcutter', 'forester', 'hunter', 'fisher', 'oxpost']) /* nicht in der Feuerwache: Dort wäre man den Löschleuten im Weg */ { const L = SPOTS[t]?.idle; if (L?.length) (PLATZ[t] ||= []).push(['dach', { p: L.slice(0, 2).map(([x, z]) => [x, z, S]), max: 2, drin: 1 }]); }
// Freie Plätze ohne Gebäude: Anger rund um die Burg (Winkel, Abstand zur Burgmitte) mit drei Sitzen im Kreis. Geprüft wird erst, wenn jemand hinwill
export const ANGER = { p: [[-0.42, 0, E], [0.42, 0, W], [0, 0.62, N], [0, -0.62, S]], max: 4, g: 0.6, einig: 1, orte: [0.55, -0.55, 1.05, -1.05, 1.57, -1.57, 2.3, -2.3].flatMap((a, i) => [[a, 11.5 + (i % 3) * 1.4], [a + 0.18, 16.5 + (i % 3)]]) };
export const DORFPLATZ = { p: ANGER.p, max: 4, g: 1.1, einig: 1 }; // einer oder zwei je Viertel, siehe js/sim/viertel.js

// ---------- Tätigkeiten ----------
// n: was man sieht. wo: Arten von Plätzen. g: Gewicht. wenn: Faktor je Lage (0 = dann nie). dauer: Ticks gesamt. tun: Bewegungen [Name, Ticks von, bis, Gewicht]
// runde: 1 = einer redet, die anderen hören zu, 2 = alle schauen auf dieselbe Sache und einer erklärt sie (js/sim/runde.js). Dann gilt tun nicht. einmal: höchstens einmal am Lichttag
// ab/tun2: ab diesem Platz andere Bewegungen. paar: Gesellschaft zählt. alle: höchstens dieser Anteil der Unbeschäftigten.
// ruf: [Anteil, mindestens, höchstens] so viele werden sofort gerufen, wenn die Lage eintritt. braucht: Bedingung am Gebäude (js/sim/musse.js, BRAUCHT). dann: wie es weitergeht
const NASS = { regen: 0, gefahr: 0 }, STUBE = { nacht: 0.35, regen: 0, schnee: 0.5, gefahr: 0 };
export const TUN = {
  feuer: { n: 'wärmt sich am Feuer', wo: ['feuer'], g: 4.5, wenn: { ...NASS, nacht: 5.5, winter: 2.5, schnee: 2, hunger: 0.5, zorn: 0.3 }, runde: 3, dauer: [340, 640], tun: [['sit', 80, 150, 7], ['sitzbrot', 48, 72, 1.6], ['sitzkrug', 24, 24, 1]], ab: 5, tun2: [['idle', 45, 90, 4], ['talk', 40, 90, 5], ['drink', 60, 110, 3]] },
  schwatz: { n: 'hält einen Schwatz', wo: ['tuer', 'hof', 'brunnen', 'anger'], g: 17, wenn: { ...STUBE, morgen: 0.6, mittag: 0.4, hoch: 1.2, hunger: 0.5, zorn: 0.4 }, paar: 1, runde: 1, dauer: [290, 470] },
  fegen: { n: 'fegt vor der Tür', wo: ['schwelle'], g: 1.8, wenn: { ...NASS, nacht: 0, schnee: 0.5, winter: 1.6 }, alle: 0.15, dauer: [200, 360], tun: [['sweep', 70, 130, 6], ['idle', 14, 28, 2]] },
  naehen: { n: 'näht vor der Haustür', wo: ['schwelle', 'bank'], g: 1.8, wenn: { ...NASS, nacht: 0, winter: 0, schnee: 0, mittag: 0.3 }, alle: 0.15, dauer: [300, 540], tun: [['sew', 110, 200, 6], ['sit', 14, 26, 1]] },
  brotzeit: { n: 'macht Brotzeit', wo: ['holz', 'anger', 'bank'], g: 1.2, wenn: { ...NASS, nacht: 0, hunger: 0, schnee: 0.2, winter: 0.4, mittag: 0 }, paar: 1, runde: 3, dauer: [200, 360], tun: [['sitzbrot', 48, 72, 4], ['sitzkrug', 24, 24, 2], ['sit', 50, 100, 4]] },
  mittag: { n: 'isst sein Brot', wo: ['bank', 'holz', 'anger'], g: 0, plus: { mittag: 60 }, wenn: { ...NASS, hunger: 0, schnee: 0, winter: 0.4 }, einmal: 1, paar: 1, runde: 3, dauer: [250, 380], tun: [['sitzbrot', 48, 96, 6], ['sitzkrug', 24, 48, 3], ['sit', 40, 80, 3]] },
  essen: { n: 'isst daheim zu Mittag', wo: ['stube'], g: 0, plus: { mittag: 60 }, wenn: { gefahr: 0, hunger: 0.4 }, einmal: 1, dauer: [180, 280] },
  bank: { n: 'sitzt in der Sonne', wo: ['bank'], g: 0.5, wenn: { ...NASS, nacht: 0, schnee: 0, winter: 0.4, morgen: 0.5 }, runde: 3, dauer: [380, 640], tun: [['sit', 130, 260, 5], ['sitzkrug', 24, 24, 0.7]] },
  wasser: { n: 'schöpft Wasser', wo: ['schoepfen'], g: 3.6, wenn: { ...NASS, nacht: 0.05, schnee: 0.7, morgen: 3, abend: 1.5 }, alle: 0.2, dauer: [33, 33], tun: [['pour', 33, 33, 1]], dann: 'eimer' },
  einkauf: { n: 'holt etwas zu essen', wo: ['laube'], g: 1.4, wenn: { ...NASS, nacht: 0, hunger: 0 }, alle: 0.2, dauer: [40, 80], tun: [['griff', 24, 48, 2], ['idle', 20, 40, 1]], braucht: 'vorrat', dann: 'korb' },
  markt: { n: 'feilscht auf dem Markt', wo: ['stand'], g: 10, wenn: { ...NASS, nacht: 0, schnee: 0.6, hoch: 1.3, hunger: 0.7, morgen: 1.5, abend: 0.5 }, paar: 1, dauer: [200, 320], tun: [['talk', 34, 68, 5], ['idle', 25, 50, 4], ['griff', 24, 24, 1.6]], braucht: 'offen', dann: 'markt' },
  zuschauen: { n: 'schaut bei der Arbeit zu', wo: ['werk'], g: 7, wenn: { ...NASS, nacht: 0.2, schnee: 0.5, mittag: 0.5 }, paar: 1, runde: 2, dauer: [260, 460], braucht: 'arbeit' },
  baustelle: { n: 'begutachtet den Neubau', wo: ['neubau'], g: 12, wenn: { ...NASS, nacht: 0.4 }, paar: 1, runde: 2, dauer: [110, 210] },
  richtfest: { n: 'feiert die Einweihung', wo: ['richtfest'], g: 0, dauer: [120, 160] }, // nur auf Ruf, wenn ein Bau fertig ist
  rekruten: { n: 'sieht den Rekruten zu', wo: ['zaun'], g: 7, wenn: { ...NASS, nacht: 0 }, paar: 1, runde: 2, dauer: [260, 460], braucht: 'truppe' },
  kirche: { n: 'kniet zum Gebet', wo: ['andacht'], g: 1.6, wenn: { ...NASS, nacht: 0.5, unmut: 1.4, hunger: 1.5 }, dauer: [190, 290], tun: [['pray', 90, 140, 1]], ruf: [0.3, 3, 7] },
  messe: { n: 'ist in der Kirche', wo: ['gestuehl'], g: 0, dauer: [200, 320], ruf: [0.3, 3, 30] }, // wer draußen keinen Platz findet oder bei Regen, geht hinein. Nur auf Ruf der Glocke
  schank: { n: 'sitzt vor dem Wirtshaus', wo: ['schank'], g: 4, wenn: { ...NASS, nacht: 1.3, winter: 0.4, schnee: 0, hoch: 1.4, hunger: 0.4, abend: 2.5, morgen: 0.1 }, paar: 1, runde: 3, dauer: [300, 460], tun: [['sit', 60, 120, 5], ['sitzkrug', 24, 48, 5]], braucht: 'bier' },
  feierabend: { n: 'wartet auf ein frisches Fass', wo: ['schank'], g: 0, plus: { abend: 0.02 }, wenn: { ...NASS, schnee: 0, hunger: 0 }, runde: 3, dauer: [300, 460], tun: [['sit', 60, 130, 1]], braucht: 'offen' }, // das Fass ist leer: Ein paar sitzen trotzdem draußen beisammen (regie)
  schankstube: { n: 'sitzt im Wirtshaus', wo: ['schankstube'], g: 1.2, wenn: { regen: 5, nacht: 5, winter: 2, schnee: 4, gefahr: 1 }, dauer: [160, 320], braucht: 'bier' },
  buehne: { n: 'schaut den Gauklern zu', wo: ['parkett'], g: 7, wenn: { ...NASS, nacht: 0.3, winter: 0.5, hoch: 1.5, fest: 1.5, hunger: 0.3 }, paar: 1, runde: 4, dauer: [260, 480], tun: [['sit', 60, 120, 7], ['sitzkrug', 24, 24, 1]], braucht: 'arbeit' },
  garten: { n: 'geht im Grünen spazieren', wo: ['garten'], g: 4.5, wenn: { ...NASS, nacht: 0.2, winter: 0.3, hoch: 1.3, hunger: 0.4 }, paar: 1, dauer: [260, 460], tun: [['idle', 40, 90, 5], ['talk', 30, 70, 4], ['sit', 60, 110, 2]] },
  wuerfeln: { n: 'würfelt um ein paar Pfennige', wo: ['anger'], g: 3.5, wenn: { ...STUBE, winter: 0.4, schnee: 0, hunger: 0.3, hoch: 1.3 }, paar: 1, runde: 3, dauer: [300, 460], tun: [['sit', 45, 90, 8]], ab: 2, tun2: [['idle', 40, 80, 5], ['talk', 34, 68, 3], ['lachen', 24, 24, 1]] },
  angeln: { n: 'angelt', wo: ['ufer'], g: 2.2, wenn: { gefahr: 0, nacht: 0.1, winter: 0.3, hunger: 2, regen: 0 }, alle: 0.08, dauer: [420, 760], tun: [['fish', 200, 320, 5], ['idle', 20, 40, 1]] },
  nickerchen: { n: 'hält ein Nickerchen', wo: ['baum'], g: 1.6, wenn: { ...NASS, nacht: 0, winter: 0, schnee: 0, unmut: 0.5 }, alle: 0.08, dauer: [380, 680], tun: [['sleep', 260, 420, 1]] },
  bad: { n: 'ist im Badehaus', wo: ['bad'], g: 2, wenn: { gefahr: 0, winter: 1.6 }, alle: 0.1, dauer: [120, 220], braucht: 'arbeit' },
  heim: { n: 'ist zu Hause', wo: ['stube'], g: 0, plus: { nacht: 34, regen: 22, schnee: 9, gefahr: 60 }, dauer: [160, 420] },
  aufstehen: { n: 'ist gerade aufgestanden', wo: ['stube'], g: 0, dauer: [40, 60] }, // hängt sich an die Nacht im eigenen Haus
  verneigen: { n: 'verneigt sich vor der Herrschaft', wo: ['stube'], g: 0, dauer: [24, 40] }, abwenden: { n: 'schaut demonstrativ weg', wo: ['stube'], g: 0, dauer: [40, 40] }, // js/sim/musse.js, herrschaft()
  gefolge: { n: 'begleitet den Burgherrn', wo: ['stube'], g: 0, dauer: [26, 26] }, // auf dem Rundgang, nur in streifen.js
  // Hier zeigt sich die Lage der Burg. Nichts davon rührt an den Zahlen
  unterstand: { n: 'stellt sich unter', wo: ['bogen', 'dach', 'baum'], g: 0, plus: { regen: 46 }, wenn: { gefahr: 0, nacht: 0.1 }, dauer: [360, 700], tun: [['idle', 60, 130, 6], ['talk', 30, 60, 2]], ruf: [0.45, 4, 30] },
  hungern: { n: 'wartet vor dem leeren Speicher', wo: ['speicher'], g: 0, plus: { hunger: 26 }, wenn: { regen: 0.2, nacht: 0.3, gefahr: 0, fest: 0 }, dauer: [220, 420], tun: [['idle', 90, 160, 7], ['sit', 80, 150, 2], ['ill', 60, 110, 1]], ruf: [0.4, 7, 12] },
  murren: { n: 'murrt vor der Burg', wo: ['burgtor'], g: 0, plus: { unmut: 20, zorn: 26 }, wenn: { regen: 0.25, nacht: 0.3, gefahr: 0 }, dauer: [180, 340], tun: [['schimpfen', 18, 34, 5], ['talk', 25, 55, 5], ['idle', 18, 40, 2]], ruf: [0.36, 7, 12] },
  tanz: { n: 'tanzt', wo: ['reigen'], g: 0, plus: { hoch: 14, fest: 10 }, wenn: { ...NASS, nacht: 0.3, hunger: 0, unmut: 0 }, dauer: [180, 340], tun: [['dance', 96, 192, 6], ['cheer', 10, 18, 1]], ruf: [0.22, 3, 5] },
  laute: { n: 'spielt die Laute', wo: ['musik'], g: 0, plus: { hoch: 6, fest: 6 }, wenn: { ...NASS, hunger: 0, unmut: 0 }, dauer: [220, 380], tun: [['lute', 160, 260, 1]], ruf: [0.05, 1, 1] },
  festmahl: { n: 'feiert mit', wo: ['burgtor'], g: 0, plus: { fest: 30 }, wenn: { ...NASS }, dauer: [160, 300], tun: [['dance', 72, 144, 4], ['drink', 50, 90, 4], ['talk', 25, 50, 2], ['cheer', 10, 20, 1]], ruf: [0.45, 4, 12] },
  turnier: { n: 'jubelt beim Turnier', wo: ['tribuene'], g: 0, plus: { turnier: 40 }, wenn: { gefahr: 0 }, dauer: [160, 320], tun: [['cheer', 18, 45, 5], ['idle', 20, 45, 3], ['talk', 20, 40, 1]], ruf: [0.4, 4, 9] },
  pranger: { n: 'gafft am Pranger', wo: ['pranger'], g: 9, wenn: { ...NASS, nacht: 0 }, paar: 1, dauer: [110, 220], tun: [['idle', 30, 70, 4], ['talk', 25, 55, 4], ['schimpfen', 16, 30, 2.5]], braucht: 'gefangen' },
};
// Dasselbe, solange der Mensch noch auf dem Weg dorthin ist. TRAEGT: was er danach heimträgt
export const HIN = {
  gefolge: 'schließt sich dem Burgherrn an',
  feuer: 'sucht sich einen Platz am Feuer', schwatz: 'geht auf einen Schwatz', fegen: 'will vor der Tür fegen', naehen: 'hat noch etwas zu flicken', brotzeit: 'sucht einen Platz für die Brotzeit', wasser: 'geht Wasser holen', mittag: 'sucht sich einen Platz zum Essen', essen: 'geht zum Essen heim', bank: 'setzt sich auf die Bank', richtfest: 'geht zur Einweihung', aufstehen: 'tritt vor die Tür', verneigen: 'verneigt sich vor der Herrschaft', abwenden: 'schaut demonstrativ weg', einkauf: 'holt etwas zu essen', markt: 'geht auf den Markt',
  zuschauen: 'geht den Handwerkern zusehen', baustelle: 'geht den Neubau ansehen', rekruten: 'geht zu den Rekruten', kirche: 'geht zur Andacht', messe: 'geht in die Kirche', schank: 'hat Durst', feierabend: 'sieht nach, ob es Bier gibt', schankstube: 'geht ins Wirtshaus', buehne: 'geht zu den Gauklern', garten: 'geht ins Grüne', wuerfeln: 'sucht jemanden zum Würfeln',
  angeln: 'geht angeln', nickerchen: 'sucht einen Baum mit Schatten', bad: 'geht ins Badehaus', heim: 'geht nach Hause', unterstand: 'sucht ein trockenes Plätzchen', hungern: 'sieht nach, ob noch Korn da ist', murren: 'hat dem Burgherrn etwas zu sagen', tanz: 'geht tanzen', laute: 'stimmt die Laute', festmahl: 'geht feiern', turnier: 'geht zum Turnier', pranger: 'geht zum Pranger',
};
export const TRAEGT = { wasser: 'trägt Wasser heim', einkauf: 'trägt das Essen heim', markt: 'trägt den Einkauf heim' };
