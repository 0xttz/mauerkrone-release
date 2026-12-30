// Marsch einzelner Soldaten: Wege über offenes Gelände. Gelesen in js/sim/move.js und js/sim/weg.js. Gemessen mit tools/spur (rechnung.mjs, bild.mjs, zeichne.mjs).
export const MARSCH = {
  // Die Wegsuche liefert eine Kette von Kachelmitten und glättet nur über gleich teuren Boden (nav.clear): Am Hang und auf ausgetretener Erde blieb der Weg eine Treppe, jeder Mann schlug je Kachel einen Haken, und alle
  // liefen dieselbe Spur. an 1: Der Weg wird straff gezogen, in Spuren aufgefächert und um die Ecken rund abgelaufen (js/sim/weg.js). 0 = wie früher. alle 1: auch Gegner, Sturmlauf und Hauptmann, 0 nur Soldaten, die der Spieler selbst führt
  GERADE: {
    an: 1, alle: 1,
    voraus: 24, mehr: 1.1, plus: 0.4, zeit: 1.02, // so viele Kacheln weit wird abgekürzt; die Gerade darf höchstens mehr × das abgekürzte Stück + plus kosten (Hang, Feld) und höchstens zeit × so lange dauern (Furt, Moor, Schutt)
    luft: 0.3, // so viel Platz bleibt links und rechts bis zur Hauswand, Kacheln
    breit: 2.2, je: 0.25, // an einer Ecke holt der Äußerste höchstens so weit aus, je Kamerad im Umkreis so viel. Ein Einzelner geht innen
    steht: 1, hoechst: 2.5, sicht: 7, // so viel teurer macht jeder Kamerad, der im Umkreis sicht steht und nicht mitgeht, seine Kachel, höchstens so viel: Man geht um einen wartenden Haufen herum. steht 0 = mitten hindurch
    neu: 5, // wer so viele Takte hinter anderen ansteht, sucht sich von dort einen neuen Weg um sie herum. 0 = er wartet, bis die Geduld zu Ende ist
    bogen: 0.6, tempo: 1.5, // so weit voraus auf seinem Weg blickt ein Mann, Kacheln, dazu tempo × sein Schritt je Takt: der Halbmesser, mit dem er eine Ecke schneidet
  },
  // Marsch im Fluss (js/sim/fluss.js), nur Leute des Spielers auf ebener Erde, nicht in der Feldschlacht. an 0 = wie früher: jeder Takt entweder volles Tempo oder Stillstand
  FLUSS: {
    an: 1, sturm: 0, glied: 1, oben: 1,                   // sturm 1 = auch beim Angriffsmarsch: fließt besser, aber der Sturm auf die Burg dauert im Mittel ein Sechstel länger. oben 1 = auch auf der Mauer, bis kurz vor Leiter und Treppe
    sicht: 1.3, breit: 0.28, leib: 0.42,        // so weit voraus zählt der Vordermann, so weit neben der eigenen Spur, und so viel Abstand hält man
    weich: 6,                                   // in so vielen Takten soll sich eine Lücke schließen: größer = früher und weicher bremsen
    bremst: 0.34, zieht: 0.2,                   // so viel seines Tempos verliert und gewinnt einer höchstens je Takt
    schleich: 0.3, halt: 0.05, los: 0.45,       // langsamer als schleich geht keiner. Unter halt bleibt er stehen, und erst ab los geht er wieder an
    vorbei: 0.65,                               // an Kameraden, die schon angekommen sind, geht er mindestens so schnell vorbei
    ueberholt: 0.75, quer: 0.06,                // unter diesem Anteil sucht er eine Lücke daneben, und so weit rückt er je Takt höchstens zur Seite
    posten: 0.6,                                // wer auf der Mauer so nah an seinem Posten steht, lässt sich von Vorbeigehenden nicht wegschieben. 0 = wie früher
    ecke: 0.7,                                  // so nah an einer Wegecke darf er abbiegen
    geduld: 12, durch: 20,                      // so viele Takte steht er an, dann schleicht er so lange vorbei. Führt der Weg über Leiter oder Treppe, gilt SCHLANGE.lang
    steht: 3, steckt: 0.2, feind: 3, luft: 11,  // nach so vielen Takten Stillstand zeigt er es auch. Wer steht, rückt nur, wenn ein Stehender näher als steckt ist, solange kein Feind näher als feind Kacheln am Fähnlein ist (Schützen: keiner in Sicht, im Feuergefecht halten sie Abstand wie bisher). Wer seinen Platz nicht erreicht, bekommt nur alle zwei × luft Takte einen Schubs statt jeden zweiten Takt
  },
  // Bewegungsschicht (js/sim/lauf.js): Auf dem Marsch am Boden schreibt nur sie, wo einer steht, und löst dort FLUSS ab. an 0 = FLUSS wie bisher. Gemessen mit tools/spur/abstand.mjs, geprüft in tests/abstand.mjs
  LAUF: {
    feld: 0,                                    // 1 = auch in der Feldschlacht, für den Marsch ohne Feind in Sicht. Noch aus: in ganzen Schlachten nicht genug geprüft
    an: 1, glied: 1,                            // glied 1 = auch Fähnlein, die im Glied marschieren oder ohne Feind in Sicht stehen
    kern: 0.28, rand: 0.3, reiter: 1.6,         // näher als kern kommen sich die Mitten zweier Leute nie, auf rand halten sie Abstand, im Gedränge weniger. Reiter um so viel mehr
    sicht: 1.9, voraus: 9, saum: 0.2,           // so weit sieht er andere, so viele Takte voraus rechnet er einen Zusammenstoß, und so viel mehr Abstand nimmt er sich dafür vor
    quer: 0.07, sanft: 0.2,                     // so weit weicht er je Takt höchstens zur Seite, und so schnell baut sich das auf und ab
    breit: 0.26, weich: 6, schleich: 0.6,       // so breit ist die eigene Spur, in so vielen Takten schließt er eine Lücke zum Vordermann, langsamer als dieser Anteil geht er nicht
    zieht: 0.6, bremst: 0.5,                    // so viel seines Tempos gewinnt und verliert er höchstens je Takt
    drehen: 0.42, gerade: 0.3,                  // so weit dreht er sich höchstens je Takt (Sinus des Winkels), und ab diesem Kosinus zwischen Blick und Weg geht er mit vollem Tempo
    folgt: 0.4,                                 // kleinen Abweichungen seines Wegs folgt er je Takt zu diesem Anteil: weniger = ruhiger
    kehrt: 0.47, wendet: 1, eilt: 1.5,         // muss er sich um mehr als ein Viertel drehen, dreht er so schnell. wendet: So viele Takte rechnet er für eine Vierteldrehung, wenn er unter einem schließenden Tor überlegt, ob vorn oder hinten der Ausgang näher ist, und um so viel schneller rennt er dann hinaus
    bahn: 1.2, bahnende: 3, wand: 0.2,          // so weit neben dem gemeinsamen Weg hält er seine eigene Bahn, auf den letzten bahnende Kacheln läuft sie auf sein Ziel zu, und so viel Platz bleibt zur Hauswand
    hoechst: 1.17,                              // Ausweichen und Aufholen zusammen machen seinen Schritt höchstens so viel länger als sein Tempo
    holt: 0.15, verloren: 2,                    // wer aufgehalten wurde, geht um diesen Anteil schneller, bis der Rückstand aufgeholt ist, höchstens so viele Kacheln. Im Mittel ist niemand schneller als sein Tempo
    kegel: 1,                                 // so weit rückt er im Gehen zur Seite, je Kachel, die er vorankommt
    runden: 6, druck: 0.8, schub: 0.12,         // so oft je Takt werden die Abstände ausgeglichen, je Runde dieser Anteil, und so weit rückt einer dabei höchstens
    knoten: 0.3, genug: 0.4,                    // so nah gilt ein Wegpunkt als erreicht, und das Ziel, wenn dort schon einer steht
    dazu: 10, dazuje: 0.05, dazuweit: 2.5,      // steht am Ziel schon einer und kommt er länger als dazu Takte nicht heran, stellt er sich dazu, wo er ist: je weiterem Takt gilt das dazuje Kacheln weiter draußen, höchstens dazuweit
    heraus: 0.05, gleitet: 0.08,                // steckt er in einem anderen, rückt er so weit je Takt quer heraus, und so weit schiebt er sich festsitzend an ihm entlang: ruhig statt mit einem Satz
    keil: 30, quetscht: 0.6,                    // nach so vielen Takten Stillstand zwängt er sich an den anderen vorbei, sein Kern gilt so lange nur zu diesem Anteil
    gegen: -0.2, stockt: 4, durch: 0.35,         // Gegenverkehr: Zeigen die Wege zweier Leute gegeneinander (Kosinus unter gegen) und kommt einer länger als stockt Takte nicht voran, lassen sie sich aneinander vorbei, ihr Kern gilt füreinander nur zu diesem Anteil. durch 0 = nie: Dann verkeilen sich zwei Haufen in einem Tor
    draengt: 4, weicht: 3, eng: 4,              // hängt er länger als draengt Takte fest, treten Stehende seines Wegs beiseite, mit dem Gewicht weicht gegen seines (1). Nach eng Takten, dann alle fünf, sucht er sich einen neuen Weg, wenn seiner durch eine Wand führt
    zwaengt: 12, zwaengtlang: 20,               // steckt er so viele Takte zwischen Leuten fest, die nur dastehen, zwängt er sich so viele Takte lang zwischen ihnen hindurch (Kern durch)
    klemmt: 10, zeigt: 3,                       // kommt er so viele Takte nicht voran, ist sein Rand bis auf den Kern zusammengedrückt. Nach zeigt Takten steht er auch sichtbar
    seite: 8,                                   // so viele Takte bleibt er beim Ausweichen auf derselben Seite
    los: 0.35, heran: 0.1, warte: 10,           // steht er im Glied, geht er erst ab los Kacheln Abstand wieder auf seinen Platz, bis auf heran, und erst, wenn ihn so viele Takte niemand gedrückt hat
  },
  // Anstehen vor Leiter und Treppe (js/sim/antritt.js), nur Leute, die der Spieler selbst führt und die einfach marschieren
  REIHE: {
    an: 1, leib: 0.32, ruckt: 0.08,             // so viel Abstand halten die Wartenden zu denen, die vor ihnen dran sind, und so weit rückt einer je Takt höchstens weg, der zu nah steht
    weit: 5, oben: 40,                          // so viele Wegpunkte vor dem Antritt gehört einer zur Reihe, am Boden und auf der Mauer
    feind: 2,                                   // so nah an einem Feind auf gleicher Höhe steht keiner an, er drängt weiter. 0 = auch dann
    vorbei: 1,                                  // mit diesem Anteil seines Tempos geht er an Kameraden vorbei, die nicht in der Reihe stehen
  },
};
