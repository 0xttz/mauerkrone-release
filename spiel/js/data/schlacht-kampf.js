// Schlacht, Teil Kampf (Paket S1a): Gestalt, Bewegung, Ablauf, Nahkampf, Fernkampf. Gelesen wird alles über SCHLACHT aus js/data/schlacht.js.
// Zeiten in Takten (10 = 1 s), Strecken in Kacheln, Winkel in Grad.
export const KAMPF = {
  // ---------- Gestalt ----------
  ABSTAND: { dicht: 0.8, locker: 1.15 }, GLIED: 0.9, // Abstand der Rotten und der Glieder
  ROSS: 1.5,                         // Reiter brauchen so viel mehr Platz
  BREIT: [3, 14],                    // schmalste und breiteste Front, die von selbst gewählt wird
  FORM: { fuss: 3, reiter: 0.6 }, // Breite = Wurzel(Köpfe × Wert): 30 Spieße stehen 9 breit, 12 Reiter 3 breit und 4 tief. Breiter anzureiten brachte mehr Reiter an den Feind (52 statt 41 %), aber keine Siege, und die Äußeren kamen um die Spießreihe herum, die den Anritt brechen soll
  TIEFE: { schuetzen: 2 },           // Schützen stehen in zwei Gliedern
  STELL: { kurz: 1.5, luecke: 1.5, treffen: 4 }, // Front ziehen: kürzer als kurz setzt nur den Blick, Lücke zwischen Nachbarn, Schützen so weit hinter dem Vordertreffen

  // ---------- Bewegung ----------
  SICHT: 22,                         // so weit sieht ein Verband den Feind
  DREHEN: 14,                        // wer steht, dreht die Front zum Feind, sobald der so nah ist
  FEST: { nah: 5, winkel: 50 },      // eine mit der Maus gezogene Front bleibt dagegen, wie sie ist. Erst wenn ein Feind so nah ist und so schräg steht (Grad), dreht sie sich zu ihm
  MARSCH: 0.92,                      // Anteil am Tempo des Langsamsten
  AUFHOLEN: 1.25,                    // so viel schneller darf einer aufschließen
  ABGEHAENGT: 6,                     // weiter weg vom Platz sucht einer seinen eigenen Weg
  WARTEN: { ab: 0.5, tempo: 0.5, kolonne: { tempo: 0.85, fern: 10, feld: 0 } },   // unter diesem Zusammenhalt geht der Anker im Marsch nur so schnell, bis die Reihe steht. kolonne: einfacher Marsch des Spielers in Kolonne durch eine Engstelle, kein Feind näher als fern Kacheln. Dann bremst der Anker nur auf diesen Anteil (kolonne: 0 = wie sonst). feld 1 = auch in der Feldschlacht, wo sonst die Schlachtreihe zusammenbleiben soll
  ORDNUNG: { frei: 0.3, weit: 1.5, fuehrerlos: 0.8, traege: 0.25 }, // Zusammenhalt = 1 − (mittlerer Abstand vom Platz − frei) / weit, ohne Führer mal fuehrerlos, geglättet mit traege
  VERSPERRT: 2.5,                    // liegt das Ziel so weit hinter dem letzten erreichbaren Fleck, ist der Weg versperrt: Ein Angriff geht dann nach altem Muster gegen Mauer und Tor
  SCHWENK: { faktor: 1.1, schief: 34, langsam: 0.3, nah: 5 }, // der Flügelmann bestimmt die Drehung. Steht die Front schiefer als schief, geht der Anker nur langsam. Ziele näher als nah werden ohne Schwenk angetreten
  KOERPER: { fuss: 0.5, reiter: 0.7, eigene: 0.8 }, // so nah lässt ein Feind niemanden heran. Eigenen Leuten weicht man ab diesem Anteil davon aus
  LEINE: { vorn: 0.9, locker: 1.6, rand: 2.4, zweite: 0.25, aussen: 0.8, frei: 4 }, // so weit darf einer seinen Platz verlassen: erstes Glied, Flügelmann vorn, zweites Glied, Flügelmann weiter hinten, von der Leine. locker = Zuschlag bei zerfallener Ordnung, nur im Angriff
  STAU: 30,                          // so lange steht einer auf dem Weg hinter eigenen Leuten an, dann drückt er sich vorbei
  VORLASSEN: 12,                     // so lange wartet einer, dem Leute eines anderen eigenen Fähnleins im Weg stehen
  WACHE: 18, WACHE_FREI: 50,         // so lange darf einer neben einem Feind oder vorn ohne Gegner nichts tun, dann ist er so lange von der Leine
  RUHE: { nach: 6, pendel: 0.9, // so viele Takte bleibt einer im Gedränge nach dem letzten Schritt zum Gegner stehen, bevor er auf seinen Platz zurückgeht, wenn der näher ist als pendel Kacheln. 0 = sofort, dann pendelte er. Nach einem Hieb gilt das nicht: Sonst lockert sich die Reihe, und auf der Kuppe gewann der Verteidiger 2 statt 5 von 6
    engRoss: 0.6,   // Anteil des Abstands, den ein Reiter hält, während er hinter einem Kameraden ansteht
                                  // gegen Zappeln: Wer steht, bleibt stehen
    stand: 0.15, kampf: 0.4,          // erst ab dieser Abweichung vom Platz geht einer los, im Gedränge später
    front: 14, ringen: 15,           // erst ab diesem Winkel dreht sich die ganze Front nach, im Gedränge folgt sie nur bis dahin
    gegner: 9,                       // wer ringt, bleibt bei seinem Gegner, solange der so nah ist
    gerade: 0.6,                     // Gegner geradeaus gehen vor: so viel zählt jede Kachel zur Seite
    dahinter: 3, folgen: 1,          // so weit hinter eigenen Leuten im Gedränge hält ein Angriff an, so weit bleibt ein Fähnlein hinter einem, das vor ihm marschiert
    gang: 1.3, gehen: 2, laufen: 2.35, // Tempo beim Nachrücken im Gedränge. Laufen erst ab laufen, Gehen erst wieder unter gehen
    wende: 0.45, blick: 0.7,         // Drehung je Takt in Bogenmaß. Kürzere Wege geht einer mit dem Blick nach vorn
    hinten: 0.3,                     // wer in Tor oder Gasse unterwegs einem der Eigenen zu nah kommt, geht so langsam weiter, bis der voraus ist
    weg: 2.5, neben: 1.7,            // so weit darf der Platz wandern, bevor einer den Weg neu sucht. So nah gilt ein Feind als daneben
  },
  PHASE_MIN: 10,                     // ein Abschnitt dauert mindestens so lange, sonst flackern Ton und Karten

  // ---------- Ablauf ----------
  ANLAUF: { weite: 10, weiteRitt: 14, tempo: 1.5, min: 2.5, wucht: 1.4, stoss: 0.35, stossRitt: 0.8, frisch: 20, werfer: 12, bei: 6, geduld: 300 }, // bei: Reiter im gemeinsamen Angriff warten mit dem Anritt, bis ihr Fußvolk so nah am Feind ist, höchstens geduld Takte. Sturm: ab dieser Entfernung im Lauf, Reiter schon früher. Erster Hieb nach min Kacheln Lauf zählt wucht, der Getroffene wird zurückgestoßen. Gilt noch frisch Takte nach dem Aufprall. Schützen mit weniger Reichweite als werfer laufen auf einen einfachen Angriffsbefehl hin auf Wurfweite heran
  KONTAKT: 12, LOESEN: 30,           // so lange nach dem letzten Hieb gilt Berührung. Danach löst sich das Gedränge
  NAHKAMPF: 3,                       // ein Treffer aus größerer Entfernung ist ein Geschoss
  WEICHEN: { weit: 8, tempo: 0.55, fern: 0.85, nah: 6, suche: 6 }, // so weit zurück, Anteil am Tempo. fern gilt, wenn kein Feind näher als nah ist. Steht dort schon ein eigenes Fähnlein, geht es höchstens so oft 1,5 Kacheln weiter
  ANTRITT: { ab: 0.5, mind: 0.3 },   // Wer im Marsch weiter als 60 Grad (Kosinus unter ab) neben der Laufrichtung schaut, geht nur mit diesem Anteil des Tempos los (Kosinus, mindestens mind), bis er sich gedreht hat, das sind 3 bis 5 Takte. Nur zu Fuß (Pferde wenden im Bogen) und nur beim Umsetzen: Im Angriff kostete das Zögern in „Das Aufgebot“ Siege (5 statt 9 von 10). 0 = sofort volles Tempo, auch rückwärts
  ABSETZEN: { schritt: 10, tempo: 1.2, frei: 6, hoechst: 80, warte: 1.2, ross: { schritt: 4, tempo: 0.9, frei: 6, hoechst: 60 }, leicht: { schritt: 2, tempo: 1.28, frei: 7, hoechst: 70 } }, // Befehl „Zurück“ oder Marsch weg vom Feind, mitten im Handgemenge: schritt Takte rückwärts mit dem Gesicht zum Feind, dann kehrt und im Lauf (tempo = Anteil am Tempo des Langsamsten), bis kein Feind näher als frei Kacheln ist, höchstens hoechst Takte. Wer läuft, wehrt sich nicht: Das ist der Preis. Gilt für alle Seiten. warte: Wer im Gedränge hinter seinem Platz stand, wartet, bis der zurückgehende Platz bei ihm ist, höchstens so viele Kacheln, sonst ginge jeder dritte Mann zuerst auf den Feind zu. ross: Reiter treten nur kurz zurück, wenden und reiten davon, sonst ritten sie vier Sekunden rückwärts. leicht: Leichte Reiter (lightcav) und Scheinflucht lösen sich noch rascher zur Kehrtwendung. Der Ritt weg vom Feind zählt nicht als neuer Anritt, und schneller als 0.9 wären sie nach zwei Sekunden schon wieder weit genug weg für einen. Wer aus Angst weicht, geht weiter langsam rückwärts (WEICHEN). 0 = immer nur rückwärts, dann kam niemand los
  FLUCHT: { weit: 24, tempo: 1.2, sicher: 12, nah: 8, weiter: 12 }, // Sammelpunkt so weit hinter der Linie. Kommt der Feind näher als nah, geht es um weiter Kacheln weiter
  VERFOLGEN: { leine: 14, tempo: 1.2 }, // nachsetzen: so weit vom Platz, so schnell
  ZERSCHLAGEN: 0.4,                  // unter diesem Anteil der Sollstärke greift ein Verband von sich aus nicht mehr an

  // ---------- Nahkampf ----------
  WINKEL: { front: 70, ruecken: 120 }, // gemessen an der Blickrichtung des Verbands: bis front von vorn, ab ruecken im Rücken, dazwischen Flanke
  FRONT: { nah: 0.34, fern: 0.4, lauf: 0.8, abwehr: 0.5, pariert: 0.15, ab: 0.5, voll: 12, eng: 0.85, engAbwehr: 0.3 }, // geordnet von vorn: Faktor im Nahkampf, gegen Geschosse, im Lauf. Anteil abgewehrter Hiebe und was davon bleibt. ab = nötiger Zusammenhalt, voll = nötige Kopfzahl, darunter zählt die Ordnung anteilig: Ein versprengtes Häuflein ist keine Mauer. eng = statt nah, wenn Tor oder Gasse die Front auf einer der beiden Seiten schmaler machen: Dort hilft der Nebenmann nicht
  REITER: { nah: 0.45, abwehr: 0.5, lauf: 0.4 }, // Reiter haben keinen Schildwall: Schutz von vorn statt FRONT.nah, FRONT.abwehr und FRONT.lauf. Im Anritt sind sie schwer zu treffen
  FLANKE: 0.8, RUECKEN: 1, FLIEHEND: 1.3,
  SCHULE: 0.5,                       // Schutz und Parade einer Kampfschule zählen in der geordneten Reihe nur zu diesem Teil dazu, sonst wären geschulte Leute im Verband unverwundbar
  SPIESS: { bricht: 0.45, anteil: 0.5, scheu: 0.5, stich: 2, sperre: 80 }, // gesenkte Spieße (Verband steht, mindestens anteil Spießträger, Zusammenhalt ab FRONT.ab): Faktor auf den Anritt, Moralverlust der Reiter je abgeprallten Treffer, Stich gegen Berittene. sperre: höchstens so oft wird ein abgeprallter Anritt gemeldet
  TAKT: 3,                           // so viele Takte schwankt die Pause zwischen zwei Hieben nach oben und unten, sonst stoßen alle im Gleichschritt zu
  LANG: { ab: 1.2, weiter: 0.85, stich: 1 }, // ab dieser Reichweite (Speer, Langspieß) sticht das zweite Glied mit, über den Vordermann hinweg so viel weiter. stich: so viel vom Schaden behält ein solcher Stich je Kachel Reichweite über 1, der Speer also ein Viertel, der Langspieß die Hälfte
  HOEHE: {
    ab: 0.6, oben: 1.15, unten: 0.9,
    feldAb: 0.45, feldObenMax: 1.28, feldUntenMin: 0.78,
    druckAb: 0.45, druckJeMeter: 0.16, druckMax: 1.35,
    hangAb: 0.06, bergaufFuss: 0.85, bergaufLeicht: 1.05, bergaufRitter: 1.45,
    bergaufMinFuss: 0.78, bergaufMinRitter: 0.64,
    bergabPlus: 0.42, bergabMax: 1.10,
    anrittBergaufAb: 0.14, anrittBergaufMal: 0.72, anrittBergabAb: 0.55, anrittBergabPlus: 0.20,
    fernAb: 0.55, fernJeMeter: 1.15, fernMax: 4.5, treffOben: 0.06, treffUnten: 0.07,
  },
  DRUCK: { jeGlied: 0.45, glieder: 5, tempo: 0.52, dicht: 1.2, locker: 0.82, moral: 2.6, schub: 0.68, gang: 0.95, nach: 0.35, loch: 1.4, halten: 1.1 }, // Schieben: Zuschlag je Glied dahinter, höchstens so viele Glieder, höchstens so viele Kacheln je Sekunde, Moralverlust je verlorener Kachel. Die Linie bewegt sich in Schüben dieser Länge mit diesem Tempo. nach: so weit steht die Front vor der Reihe, bis sie nachrückt. loch: Ab dieser Lücke schließt die Reihe auf, wenn niemand mehr schlägt. halten: so weit lässt sich ein Verband, der hält, von seinem Platz weg nach vorn ziehen
  MASSE: { cloth: 1, leather: 1, mail: 1.15, plate: 1.3, pikeman: 1.3, halberdier: 1.25, ross: 2 },
  ABLOESEN: { eng: 0, wund: 0.25, frisch: 0.7, alle: 6 }, // der Vorderste unter wund tauscht mit dem Frischesten seiner Rotte über frisch, höchstens alle so viele Takte. eng 0 = in Tor und Gasse löst sich niemand ab

  // ---------- Fernkampf ----------
  SICHTLINIE: { auge: 1.5, brust: 0.9, luft: 0.3, befehl: 1, rand: 0, eben: 0.8, tor: 0.5, ecke: 1, treppe: 0.35 }, // Jeder Fernkämpfer, ob Spieler, KI oder Räuber, erreicht nur, was er sehen kann: Die Linie vom Auge des Schützen (auge über seinem Stand) zur Brust des Ziels (brust) darf keine Ringmauer und keine Palisade schneiden, die sie um mehr als luft überragt. Die niedrige Mauer deckt nicht. Das gilt auch für alle, die erhöht stehen: Wer auf dem Wehrgang steht, tritt an die Brüstung (Mauerwerk auf seiner Höhe, höchstens eben darüber oder darunter, zählt im Umkreis von rand Kacheln um ihn nicht) und ist von unten zu sehen. Wer dagegen auf der Treppe hinter der Mauer steht, ist gedeckt. rand 0 = wie zuvor: Wer irgendwie erhöht steht, schießt und wird getroffen ohne Prüfung. Steht auf 0: Mit rand 2,2 ist zwar die Treppe hinter der Mauer gedeckt, aber der Sturm des Hauptmanns kommt in der Sturm-Partie (Gerwig, Stufe 1) nicht mehr in den Hof (ohne rand Sieg nach 166 s), und tests/siege-reload.mjs und tests/sturmabbruch.mjs werden rot. Ursache: Die erhöht stehenden Schützen der Verteidiger sehen Angreifer am Mauerfuß nicht mehr, bleiben dadurch länger am Leben, und die erste Welle scheitert. treppe: der schmale Ersatz. Nur ein Ziel, das als erhöht gilt, aber nicht oben auf Wehrgang, Turm oder Torhaus steht (mehr als treppe über oder unter der Plattform seiner Kachel), wird vom Boden aus gerechnet wie eines am Boden: Wer hinter der Mauer die Treppe hochgeht, ist gedeckt. Wer selbst erhöht steht, sieht wie immer; 0 = jeder Erhöhte ist zu treffen. tor: Durch die Durchfahrt eines Tors sieht man, wenn es aufgebrochen ist oder mindestens so weit offen steht (0 bis 1); 0 = ein Tor verdeckt immer. ecke: Auch eine schräg gesetzte Mauer oder Palisade, deren Stücke sich nur an den Ecken berühren, deckt (vorher galten 68 von 400 Linien quer hindurch als frei); 0 = durch den Spalt an der Ecke sieht man. befehl 1 = auch ein ausdrücklicher Angriffsbefehl schießt nicht über die Mauer: Der Schütze sucht ein Schussfeld oder wartet. 0 = wie früher: Gedeckt ist nur, wen ein Wehrgang um 2,2 überragt, und der Angriffsbefehl schießt immer
  FEUER: { davor: 1, eigene: 1.6, oben: 1.5, vor: 4, halt: 2, salve: 0.7, salveTakte: 3, salvePause: 8, salveWeit: 8, salveFlug: 25, salveTreffer: 4, salveMoral: 2 }, // davor: Ist ein einzelner Mann angeklickt und kommt vorher ein anderer Feind näher als Schussweite minus davor, halten die Schützen des Spielers und schießen, 0 = sie laufen an ihm vorbei. kein Ziel so nah an eigenen Leuten, außer der Schütze steht so viel höher. Beim Angriff gehen Schützen von ihrem Ort bis vor Kacheln weiter auf den Feind zu. halt: Schützen des Spielers bleiben im Angriff stehen und schießen, sobald ihr Feind frei zu sehen ist und näher steht als Reichweite minus halbe Frontbreite minus halt Kacheln, auch wenn ihr befohlener Ort dichter am Feind liegt (0 = sie laufen bis an den Ort). Salve löst, wenn dieser Anteil derer geladen hat, die ein Ziel sehen, und gibt so viele Takte frei. Je salveTreffer Treffer binnen salveFlug Takten kosten den Getroffenen salveMoral
  LOCKER: { geschoss: 0.35, nah: 0.8, abwehr: 0.3 }, // lockere Reihe: Schutz gegen Geschosse aus jeder Richtung, dafür schwächer von vorn (statt FRONT.nah und FRONT.abwehr), DRUCK.locker und keine gesenkten Spieße
};
