// Schlacht: alle Stellschrauben für Verbände, Ablauf, Moral und Müdigkeit. Simulation (js/sim/verband.js, moral.js, enge.js, ai-feldherr.js),
// Verbandskarten und Tooltips lesen dieselben Werte. Vertrag: docs/SCHLACHT.md, Abschnitt „Schnittstelle“.
// Zeiten in Takten (10 = 1 s), Strecken in Kacheln, Winkel in Grad, Moral und Müdigkeit 0 bis 100.
// Abgestimmt und gemessen werden die Zahlen mit tests/schlacht.mjs, ausprobiert mit --setz und --waage.
import { KAMPF } from './schlacht-kampf.js';
import { ENGE } from './schlacht-enge.js';
import { FELDHERR } from './schlacht-feldherr.js';

// ---------- Was es gibt: Abschnitte, Befehle, Wörter für die Oberfläche ----------
export const PHASEN = ['steht', 'marsch', 'anlauf', 'gedraenge', 'weicht', 'flieht', 'sammelt'];
export const BEFEHLE = ['halten', 'vor', 'sturm', 'zurueck'];
export const GATTUNGEN = ['fuss', 'schuetzen', 'reiter'];
export const WORT = {
  ph: { steht: 'steht', marsch: 'marschiert', anlauf: 'läuft an', gedraenge: 'im Gedränge', weicht: 'weicht', flieht: 'flieht', sammelt: 'sammelt sich' },
  bef: { halten: 'Halten', vor: 'Vorrücken', sturm: 'Stürmen', zurueck: 'Geordnet zurück' },
  befD: { halten: 'Die Reihe steht, Spieße gesenkt. Mit Ziel: im Schritt dorthin und halten.', vor: 'Im Schritt an den Feind. Die Ordnung bleibt, nach dem Sieg steht der Verband.', sturm: 'Anlauf mit Wucht. Kostet Ordnung und Atem. Vor einer Burg geht es danach von selbst auf den nächsten Feind weiter, auch hinter Mauer und Tor.', zurueck: 'Rückwärts, das Gesicht zum Feind.' },
  kurz: { halten: 'Halten', vor: 'Vorrücken', sturm: 'Stürmen', zurueck: 'Zurück' }, // auf dem Knopf
  feuerD: ['Niemand schießt, bis du es wieder erlaubst.', 'Jeder schießt, sobald er geladen hat.', 'Alle schießen zugleich. Das trifft die Moral härter, dauert aber länger.'],
  verfD: ['Nach dem Sieg bleibt der Verband stehen und ordnet sich.', 'Flieht der Feind, setzen die Leute nach. Er sammelt sich dann schwerer, die eigene Ordnung geht verloren.'],
  reiheD: ['Weniger Treffer durch Geschosse, aber schwach im Gedränge.', 'Schulter an Schulter: stark im Gedränge, leichtes Ziel für Schützen.'],
  breite: { breiter: 'Breiter', tiefer: 'Tiefer', breiterD: 'Ein Glied weniger, dafür eine längere Front. Schwerer zu umfassen.', tieferD: 'Ein Glied mehr hinter jedem Vordermann. Mehr Druck im Gedränge.' },
  tun: { bilden: 'Fähnlein bilden', teilen: 'Teilen', vereinen: 'Vereinen', aufloesen: 'Auflösen', abloesen: 'Ablösen', bildenD: 'Die Leute treten in Reih und Glied, je Waffengattung ein eigenes Fähnlein.', teilenD: 'Der rechte Flügel wird ein eigenes Fähnlein.', vereinenD: 'Alle gewählten Leute kommen in ein Fähnlein.', aufloesenD: 'Jeder kämpft wieder für sich, ohne Ordnung und ohne Halt der Reihe.', abloesenD: 'Schickt dieses frische Fußvolk vor und zieht das bedrängte Fähnlein geordnet aus dem Gedränge.', front: 'Aufstellen', frontD: 'Ziehe die Front mit der linken oder direkt mit der rechten Maustaste. R kehrt die Front um. Beim Ziehen mit Fußvolk und Reitern wechselt F die Stellung der Reiter.', frontZ: 'Front ziehen: von Flügel zu Flügel' },
  ruf: { flanke: 'In der Flanke gefasst!', ruecken: 'Im Rücken gefasst!', stoss: 'Stoß in die Flanke!', banner: 'Das Banner liegt!', schrecken: 'Schwere Verluste!', weicht: 'Es weicht!', flieht: 'Es flieht!', torzu: 'Tor ist zu', toroffen: 'Hinein!', wieder: 'Wieder vor!', loest: 'Wir lösen uns!', gebunden: 'Vom Feind gebunden!', bleibt: 'Bleibt am Feind!', verstaerkt: 'Verstärkung!', schub: 'Drückt vor!', abgeprallt: 'Anritt an Spießen gebrochen!', abgewehrt: 'Abgewehrt!', scheinflucht: 'Wendestoß!', hinterhalt: 'Hinterhalt!' }, // kurz auf der Karte
  wart: 'Tor ist zu', wartD: 'Es führt kein Weg hinein. Das Fähnlein wartet außer Schussweite, bis ein Tor offen ist, eine Bresche klafft oder eine Leiter steht.', // statt des Abschnitts, solange V.wart gilt
  feuer: ['Feuer halten', 'Feuer frei', 'Salve'], reihe: ['Lockere Reihe', 'Dichte Reihe'], verf: ['Stehen bleiben', 'Nachsetzen'],
  stufe: { fest: 'fest', wankt: 'wankt', weicht: 'weicht', flieht: 'flieht' },
  g: { fuss: 'Fußvolk', schuetzen: 'Schützen', reiter: 'Reiter' }, name: 'Fähnlein',
  nein: { flieht: 'Sie fliehen und hören nicht', wankt: 'Die Leute wanken, sie greifen nicht an', zerschlagen: 'Zerschlagen, greift nicht mehr an', keiner: 'Kein Verband gewählt', wenige: 'Zu wenige für ein Fähnlein', wohin: 'Wohin denn?', sicht: 'Kein Feind in Sicht', weg: 'Kein Weg dorthin', mischung: 'Das sind verschiedene Waffengattungen', zuviele: 'Zu viele für ein Fähnlein', ringt: 'Es steht nicht im Gedränge', frisch: 'Zum Ablösen braucht es freies Fußvolk in der Nähe' },
};

export const SCHLACHT = {
  // ---------- Bilden ----------
  HAUS_IM_GLIED: 0, // 1 = ein Fähnlein marschiert im Schritt und im Glied bis vor ein Haus, bevor es zuschlägt. 0 = beim Angriff auf ein Haus rennt jeder selbst hin
  EILMARSCH: { ab: 8, feld: 0, nah: 8 }, // einfacher Marschbefehl des Spielers weiter als ab Kacheln: Jeder läuft für sich zum Platz seines Fähnleins am Ziel, dort tritt es wieder an. feld 1 = auch in der Feldschlacht (Feldmissionen und jede Welt ohne Bergfried). Ist die Hälfte bis auf nah Kacheln heran, liegt der Anker auf dem zugeteilten Platz. EILMARSCH: 0 = immer im Glied marschieren
  // Weniger als MIN lose Leute bilden kein eigenes Fähnlein. Schickt der Spieler sie zusammen mit einem Fähnlein ihrer Gattung los, das höchstens so viele Kacheln weg ist, treten sie dort ein. Vorher gehörten die ersten Rekruten nie dazu. 0 = nie
  EINTRETEN: 25,
  AUTO: 1,                           // 1 = Marsch- und Angriffsbefehle an MIN oder mehr lose Leute einer Gattung bilden von selbst Fähnlein. 0 = nur noch von Hand
  AUTO_FRONT: { ab: 4, haufen: 1 },    // Bildet ein Befehl des Spielers aus losen Leuten Fähnlein und liegt das Ziel weiter als ab Kacheln weg, schauen sie von Anfang an zum Ziel. haufen 1 = jeder Haufen, der für sich steht (Ketten nach AUTO_NAH), wird ein eigenes Fähnlein
  AUTO_FLUEGEL: 1,                   // Jeder Reiterhaufen, der für sich steht, wird sein eigenes Fähnlein
  REITER_VOR: { weit: 24 },          // Reiter des Spielers mit Angriffsbefehl und ohne befohlenes Ziel nehmen zuerst feindliche Reiter (und dann Schützen) an, statt frontal in ungebundene Spießwälle zu reiten
  REITERFEUER: { nah: 16, plus: 45 }, // Schützen des Spielers im Fähnlein zählen einen feindlichen Reiter näher als nah Kacheln bei der Zielwahl um plus höher, sie schießen also zuerst auf ihn statt auf das weiche Ziel dahinter
  ZIEL_TEILEN: { ab: 3 },           // der Spieler schickt mindestens ab Fähnlein auf einen einzelnen Feind: Nur das nächste Fähnlein der Nahkämpfer und alle Schützen nehmen genau dieses Ziel. Die übrigen stürmen an dessen Standort und stellen, wen sie dort vor sich haben, statt sich alle auf einen Haufen zu drängen. 0 = alle auf das eine Ziel
  HIN_LEUTE: 1,                       // Fähnlein des Spielers, die einzeln gegen Mauer und Tor geschickt sind: Der Weg hinein gilt erst als offen, wenn ihn die Mehrheit der Leute hat, nicht nur der Anker. 0 = wie früher: Liegt der Anker schon jenseits der Palisade, ruft das Fähnlein die Leute ins Glied, und sie stehen ohne Weg davor
  STURM_WEITER: { weit: 90, oben: 12, schar: 30, ordnung: 12, ran: 1, merk: 1, feld: 1, dicht: 10 }, // „Stürmen“ des Spielers ohne Ort: Ist in Sicht niemand mehr zu erreichen, geht das Fähnlein von selbst als Angriffsmarsch auf den nächsten Feind im Umkreis von weit Kacheln, auch hinter Mauer und Tor, und danach auf den übernächsten, bis ein neuer Befehl kommt. Feinde oben auf der Mauer zählen um oben Kacheln weiter weg. Fähnlein, die näher als schar Kacheln beieinander stürmen, nehmen denselben Feind. Sitzt er hinter der Mauer und ist der letzte freie Fleck davor weiter als ordnung Kacheln entfernt, rückt das Fähnlein erst geschlossen dorthin. ran 1 = es stellt sich nicht erst außer Schussweite auf. feld 1 = auch in der Feldschlacht. dicht: Steht das Fähnlein so viele Sekunden am selben Fleck vor demselben Feind, und der steht dicht hinter Mauer oder Palisade (näher als VERSPERRT am letzten freien Fleck davor, etwa auf der Treppe gleich dahinter), dann gilt er als hinter der Mauer: Das Fußvolk stürmt sie wie jede andere, statt davor stehen zu bleiben und ihn anzusehen. dicht 0 = es bleibt stehen. 0 = wie früher: Es bleibt nach dem ersten Gefecht stehen
  MAUER_HACKEN: { nah: 6, warten: 8 }, // Rechtsklick des Spielers auf eine feindliche Mauer, und unter den Gewählten ist kein Gerät, das sie öffnet oder überwindet (Leiter, Ebenhoch, Mineur, Widder, Wurfgeschütz): Das Fußvolk schlägt selbst auf dieses Mauerstück ein, bei mehrreihigen Mauern Reihe um Reihe, und rückt danach durch die Lücke auf die Hofseite vor. Ist das Stück gefallen, wartet es höchstens warten Sekunden auf Kameraden an den Nachbarstücken. Bis es im Hof steht, lässt es sich nur von Feinden ablenken, die näher als nah Kacheln sind. 0 = wie früher: Es marschiert hinter die Mauer, notfalls auf weitem Umweg, oder wartet davor auf eine Bresche
  // Ablösen: Rechtsklick mit frischem Fußvolk auf ein ringendes eigenes Fähnlein. Das ringende geht tief Kacheln vom Feind zurück, das frische stürmt an seine Stelle. nah: So weit darf es höchstens entfernt sein. klick: So nah an einem Mann der Reihe zählt auch der Boden. 0 = aus.
  // Gemessen in der Feldschlacht 240 über je 9 und 6 Startwerte: Wer an der Furt nachgebende Fähnlein ablöst, gewinnt 5 statt 2 von 9, auf der Ebene ändert es nichts (3 von 6). Der Preis: Beim Wechsel läuft das alte Fähnlein ungeschützt zurück
  WECHSEL: { tief: 10, nah: 25, klick: 1.2 },
  // weg: Stecken die Gewählten im Gedränge (mindestens der Anteil anteil als Nahkämpfer darin) und liegt der Klick so viele Kacheln hinter ihrer Mitte, vom Feind im Umkreis weit weggemessen, heißt er „Lösen und hierher zurück“ statt „Vorrücken“
  // nochmal: So viele Takte lang heißt ein weiterer Klick auf dieselbe Stelle dasselbe wie der erste
  KLICK_VOR: { nah: 8, weg: 2, anteil: 0.1, weit: 10, nochmal: 80 }, // Rechtsklick des Spielers auf freien Boden, auf dem näher als nah Kacheln ein Feind zu Fuß oder zu Pferd steht: Die Gewählten rücken vor wie mit dem Knopf „Vorrücken“ und stellen den Feind, statt im Marsch in ihn hineinzulaufen. Der Zeiger zeigt es vorher an. 0 = wie früher immer einfacher Marsch
  FRONT_ZURUECK: 2.5,                // Front, die der Spieler im Handgemenge so viele Kacheln hinter die eigene Reihe zieht (vom Feind weg gemessen), ist ein Rückzug auf diese Linie. Näher daran gilt sie als Drehung auf der Stelle
  SCHUETZEN_MAUER: 3,                // Angriff auf ein Ziel hinter der Mauer: Schützen, die höchstens so viele Kacheln über ihre Reichweite hinaus davon weg stehen, schießen sofort und warten nicht mit den anderen vor der Mauer
  LOESEN_RUF: 1,                     // Marschbefehl des Spielers an ein Fähnlein im Handgemenge: Es meldet „Wir lösen uns!“ oder „Vom Feind gebunden!“ auf seiner Karte. 0 = keine Meldung
  HERR_HINTEN: { ab: 4, los: 3, takt: 20, mit: 1, drin: 20, mann: 8 }, // Feldschlacht: Greift der Spieler mit Fähnlein an und hat den Burgherrn mitgewählt, läuft der nicht allein voraus. Er hält sich ab Kacheln hinter dem hintersten dieser Fähnlein und rückt nach, sobald sein Platz mehr als los Kacheln gewandert ist (geprüft alle takt Takte). 0 = er greift mit an wie jeder Einzelne. drin, mann: Vor einer Burg mit losen Leuten kommt er nach, sobald ein Weg offen ist und so viele Eigene bis drin Kacheln um das Ziel stehen und kein Feind mehr. Sind es insgesamt weniger, genügen vier von fünf. mit: Das gilt auch, wenn die Bedienung ihm den Befehl getrennt von den Fähnlein schickt (Knopf „Vorrücken“ mit Klick, Knopf „Stürmen“, Klick auf die Karte); ohne mit lief er dort allein voraus und fiel in 6 von 6 Schlachten. Beim gemeinsamen Marsch ohne Angriff gilt das nicht: Dort folgt er mit dem Banner seinem Fähnlein und kommt an dessen Platz an (js/sim/bannerfolge.js)
  WIEDER_VOR: { mo: 60, merk: 1 },            // ein Fähnlein des Spielers, das mit einem Angriffsbefehl gewichen oder geflohen ist, nimmt ihn wieder auf, sobald es sich gesammelt hat, steht und mindestens diese Moral hat. merk 1 = auch ein Angriffsbefehl, den es wankend oder fliehend abgelehnt hat, gilt als gemerkt. 0 = es wartet hinten auf einen neuen Befehl
  EIGENER_PLATZ: 5,                  // nach dem Sturm rückt jedes Fähnlein des Spielers im Glied auf den befohlenen Ort: Abstand in Kacheln, den es dabei zu den Zielen der anderen eigenen Fähnlein hält. 0 = alle auf denselben Punkt
  DIESSEITS: 1,                      // steht ein Fähnlein dicht hinter einer Mauer, rücken die Plätze, die jenseits der Mauer lägen, auf die Seite des Ankers. 0 = die hinteren Glieder stehen draußen vor der Mauer
  HINEIN: 2,                         // Befehl des Spielers über eine Mauer (Leiter, Treppe, Tor): Wer drüben ankommt, wartet dort, und sobald die Hälfte da ist, rückt der Anker des Fähnleins zu ihnen. 1 = nur beim Marsch, 2 = auch beim Angriffsmarsch, 0 = der Anker bleibt in der Mitte aller Leute liegen und zieht die Angekommenen wieder hinaus
  MAUER_TEILEN: 1,                   // einfacher Marschbefehl des Spielers, bei einigen Fähnlein liegt eine Mauer im Weg: Nur diese gehen einzeln über Leiter und Tor, die anderen marschieren geordnet. 0 = dann gehen alle einzeln
  HAUS_HALT: 1,                      // der Spieler lässt ein Haus, Feld oder Mauerstück abreißen: Ist es gefallen, hält das Fähnlein dort, statt von selbst auf den nächsten Feind in Sicht vorzurücken. 0 = es rückt weiter vor. Räuberlager und Tore bleiben beim Vorrücken
  AUTO_NAH: 6,                       // von selbst bildet nur ein Fähnlein, wer mit MIN Leuten seiner Gattung in Ketten von höchstens so vielen Kacheln beieinander steht. Versprengte bleiben lose, bis sie zusammenstehen. 0 = alle Gewählten, egal wie weit auseinander
  KI: 0,                             // 1 = das gilt auch für Heere des Rechners und Wellen. 0 = vor Burgen führt der Belagerungsverstand (ai-belagerung.js) jeden Mann einzeln, im freien Feld stellt der Feldherr (ai-feldherr.js) die Fähnlein selbst auf
  EINZELN: ['mb1', 'mb2', 'mb3'],    // Kapitel, deren Regeln jeden Mann einzeln zählen (Posten an den Werken, schleichen, bauen): Dort bildet AUTO nichts, von Hand geht es weiter
  MIN: 6, REST: 3, HOECHST: 40,      // ab MIN Leuten gibt es ein Fähnlein, unter REST löst es sich auf, mehr als HOECHST fasst keines
  SOLL: { fuss: 30, schuetzen: 20, reiter: 12 }, // übliche Stärke: so teilt „bilden“ große Haufen auf
  OHNE: ['lord', 'medic', 'engineer', 'ladder', 'sapper', 'climber', 'hound', 'wolf'], // stehen nie im Glied. Gerät und Bedienung ohnehin nicht
  KETTE: 8,                          // so viele Befehle lassen sich mit Umschalt anhängen

  ...KAMPF,                          // Gestalt, Bewegung, Ablauf, Nahkampf, Fernkampf: js/data/schlacht-kampf.js
  ENGE, FELDHERR,                    // js/data/schlacht-enge.js, js/data/schlacht-feldherr.js

  // ---------- Müdigkeit je Takt ----------
  MUEDE: { lauf: 0.09, kampf: 0.05, marsch: 0.008, rast: 0.05, last: { plate: 1.4, mail: 1.25, leather: 1.1, cloth: 1, beast: 1, wood: 1 }, schlag: 300, tempo: 250, moral: 200 }, // alles außer Rast mal Rüstungslast. Wirkung: Schlagkraft × (1 − mue/schlag), Tempo und Druck × (1 − mue/tempo), Moralverluste × (1 + mue/moral)

  // ---------- Moral ----------
  MORAL: {
    mut: { militia: 55, bandit: 55, poacher: 55, archer: 60, firebug: 60, xbowman: 65, javelin: 65, ranger: 65, spearman: 70, axeman: 70, pavisier: 70, lightcav: 72, maceman: 72, pikeman: 78, halberdier: 78, monk: 80, swordsman: 80, banner: 80, knight: 88 }, sonst: 65, // Grundmut je Truppe, der Verband hat den Mittelwert
    rang: 5, ruhig: 3, wild: -2, bannertraeger: 10, // je mittlerem Rang, je Anteil ruhiger oder wilder Schulen, mit einem Söldner „Bannerträger“ im Verband
    tod: 0.55, wunde: 0.3, klein: 12, name: 1.5, // ein Toter kostet tod × 100 / Sollstärke, verlorene Lebenskraft wunde je Prozent des Verbands. Unter klein Köpfen zählt der Einzelne weniger (Wurzel). Fällt ein Mann mit Namen, zählt er so viel mehr
    fernTod: 0.6, sieg: 0.25,          // Tote durch Geschosse zählen weniger. Jeder erschlagene Feind hebt
    fuehrer: 5, banner: 12, bannerAuf: 6, bannerZeit: 50, // nach bannerZeit hebt einer das Banner auf
    flanke: 3, ruecken: 6, anteil: 0.12, // je Sekunde, voll ab Treffern in Höhe dieses Anteils der Stärke
    stoss: 10, stossSperre: 200,       // Flankenstoß: ein anlaufender Verband schlägt in Flanke oder Rücken ein
    schreck: 8, schreckAnteil: 0.1, schreckKlang: 0.8, schreckSperre: 100, // fallen in kurzer Zeit so viele der Sollstärke: einmaliger Schlag. Die Zählung klingt je Sekunde ab
    zermuerbung: 0.05,                 // je Sekunde im Gedränge: auch ein Ringen ohne Tote endet
    unterzahl: 0.5, ueberzahl: 1.5, unterWeit: 8, unterNah: 6,
    uebermacht: 1.5, oben: 3,          // so viel mal mehr Leute als Feinde im Umkreis von unterWeit: Der Verband fasst je Sekunde Mut, weicht nicht und flieht nicht. Sonst liefen dreißig vor den letzten zehn davon
    ruhe: 1, ruheWeit: 10, sammeln1: 3, herr: 0.5, herrWeit: 12,
    panik: 8, jubel: 8, panikWeit: 14, panikSperre: 100, reserve: 10, // flieht ein Nachbar. Höchstens einmal je Sperre. Wer steht und den Feind weiter als reserve weg hat, bleibt ruhig
    angeschlagen: 10, narbe: 0.4, deckelMin: 50, // jedes Weichen senkt den Deckel der Erholung, jeder Tote um diesen Anteil seines Abzugs. Ein zweites Treffen ist darum kürzer
    nah: 14,                           // unter weichen und der Feind so nah (oder unter Beschuss): Der Verband geht zurück, auch wenn er noch nicht im Gedränge steht
    eck: 2, eckZeit: 80, eckMut: 45,   // Fliehende, die nicht weiterkommen, stellen sich und fassen noch einmal so viel Mut
    weichen: 35, flucht: 23, sammeln: 40, wieder: 50, zweimal: 300, wankt: 50, // Schwellen. Zweimal weichen binnen zweimal ist Flucht. Unter wankt zeigt die Karte „wankt“
  },
};

// ---------- Schauplatz: Ordensland Preußen ----------
// Was nur dort oder nur in bestimmten Jahren galt. ab und bis sind Jahre, partei verweist auf js/data/parteien.js.
// stand: v = verbürgt, e = man erzählt, d = von uns abgeleitet oder vereinfacht. quelle nennt, woher es stammt. Steht dort ein Pfad, liegt der Nachweis in docs/research, sonst ist er nur mitgeteilt und dort nicht hinterlegt.
// Die Simulation fragt über brauch(w, pl, id) in js/sim/verband.js. Eingebaut ist nur die Scheinflucht (js/sim/ai-feldherr.js), der Code kennt keine Partei beim Namen.
export const ZEIT = { land: 'Ordensland Preußen', von: 1262, bis: 1460, vorgabe: 1410 };
export const BRAUCH = {
  schar:        { n: 'Dichte Schar', ab: 1262, bis: 1399, g: 'reiter', d: 'Reiter reiten als tiefe, dichte Schar an, ohne genaue Spitze.', form: { breit: 5 }, stand: 'd', quelle: 'Goliński 2001: die Säule mit Spitze ist schriftlich erst ab dem 15. Jahrhundert belegt' },
  spitzhaufen:  { n: 'Spitzhaufen', ab: 1400, bis: 1460, g: 'reiter', d: 'Vorn schmal, dahinter eine tiefe Säule. Die Besten stehen in der Spitze und außen, das Banner gleich dahinter.', form: { spitze: [3, 5, 7], breit: 5, banner: 4 }, stand: 'v', quelle: 'Goliński 2001 nach Nadolski 1990. Die Gliederzahlen für 40 Reiter sind von uns abgeleitet' },
  zweitbanner:  { n: 'Banner der Knechte', ab: 1262, bis: 1460, partei: 'orden', d: 'Hinter der Linie hält ein zweites Banner. Geworfene Reiter sammeln sich dort.', stand: 'e', quelle: 'Gewohnheiten des Ordens, nur aus zweiter Hand gelesen' },
  gaeste:       { n: 'Kriegsgäste', ab: 1262, bis: 1410, partei: 'orden', d: 'Starker Anritt, wenig Zucht: Sie setzen gern ohne Befehl nach.', zucht: 0.4, stand: 'v', quelle: 'Ekdahl 2010, Brief an den Hochmeister nach 1410' },
  scheinflucht: { n: 'Scheinflucht', ab: 1262, bis: 1422, partei: ['prussen', 'litauen'], g: 'reiter', d: 'Ein Banner weicht schnell und geordnet, kehrt nach kurzer Strecke um und fällt über die Verfolger her.', weit: 14, stand: 'v', quelle: 'Prußen bei Löbau 1263: docs/research/setting/05-orden-prussen.md. Litauer 1410, ob geplant, ist strittig: docs/research/setting/06-marienburg-story.md, Ekdahl 2010' },
  moor:         { n: 'Sumpf und Wald', ab: 1262, bis: 1422, partei: ['prussen', 'litauen'], d: 'In Sumpf und Wald verlieren sie keine Ordnung. Schwere Reiter haben dort keine Wucht.', stand: 'd', quelle: 'Durben 1260, abgeleitet. Schlacht: docs/research/setting/05-orden-prussen.md' },
  spannhilfe:   { n: 'Armbrust mit Spannhilfe', ab: 1300, bis: 1460, d: 'Mehr Wucht, langsamer gespannt.', stand: 'v', quelle: 'Ekdahl 1998, als Auszug gelesen' },
  stahlbogen:   { n: 'Stahlbogen', ab: 1400, bis: 1460, d: 'Die stärkste Armbrust. Mit der Winde gespannt kommt ein Bolzen auf sechs bis sieben Pfeile.', stand: 'v', quelle: 'Ekdahl 1998, als Auszug gelesen. Stahl am Bogen ist seit dem 14. Jahrhundert bezeugt: docs/research/tracht-1420.md' },
  heulbolzen:   { n: 'Pfeifende Bolzen', ab: 1262, bis: 1460, partei: 'orden', d: 'Sie sollen erschrecken, nicht töten.', stand: 'v', quelle: 'Ekdahl 1998: docs/research/setting/05-orden-prussen.md' },
  setzschild:   { n: 'Setzschild', ab: 1380, bis: 1460, g: 'schuetzen', d: 'Wer steht, lädt hinter dem Schild. Auf dem Marsch schützt er nicht.', steht: 30, faktor: 0.5, stand: 'v', quelle: 'Weißer Setzschild mit Kreuz um 1380: docs/research/setting/11-ausruestung-1250-1380.md. Der Faktor ist von uns gesetzt' },
  rotte:        { n: 'Rotte mit Rottmeister', ab: 1454, bis: 1460, g: 'schuetzen', d: 'Zehn bis fünfzehn Mann, vorn die Schildträger, dahinter die Armbruster. Fällt der Rottmeister, sinkt der Halt.', koepfe: [10, 15], schilde: 3, stand: 'd', quelle: 'Historisches Lexikon Bayerns zu böhmischen Söldnern. Die Übertragung auf Preußen ist nicht geprüft' },
  wagenburg:    { n: 'Wagenburg', ab: 1420, bis: 1460, d: 'Wagen mit Ketten verbunden, dahinter Schützen. Reiter kommen nicht hinein, Geworfene sammeln sich darin.', stand: 'v', quelle: 'Wagenburg bei Dirschau: docs/research/preussen/04-verkauf-und-stadtkrieg.md. Sammelpunkt: Konitz 1454 und Schwetzin 1462, aus Wikipedia' },
  lotbuechse:   { n: 'Lotbüchse', ab: 1362, bis: 1460, d: 'Vor allem Lärm: erschreckt Leute und Pferde, trifft schlecht, versagt bei Regen.', schreck: 2, stand: 'v', quelle: 'Ekdahl 1998 (vor Kauen 1362). Tannenberg 1410: ohne Wirkung. Noch 1460 an der Nogat: docs/research/preussen/04-verkauf-und-stadtkrieg.md. Die Wirkung auf Pferde ist abgeleitet' },
  buechse:      { n: 'Büchse', ab: 1420, bis: 1460, d: 'Steht fest in Wagenburg oder Schanze. Handbüchsen bleiben selten.', schreck: 2, stand: 'v', quelle: 'Dreizehnjähriger Krieg 1454 bis 1466, aus Wikipedia' },
};
// Verluste als Richtwert für die Prüfungen (gemessen über je 40 Spiegelgefechte, kein Quellenbefund): Anteil der Leute, die weg sind, wenn ein Fähnlein zum ersten Mal weicht, wenn es flieht, und beim Sieger am Ende
export const RICHTWERT = { weichen: [0.2, 0.45], flucht: [0.2, 0.5], sieger: [0.1, 0.4] };
