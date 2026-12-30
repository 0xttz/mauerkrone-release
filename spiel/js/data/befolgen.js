// Befehle befolgen: Schalter für Fähnlein, die der Spieler selbst führt. Gelesen in js/sim/befolgen.js, geprüft mit tests/befehl-befolgt.mjs. 0 = altes Verhalten.
export const BEFOLGEN = {
  // Zwei eigene Fähnlein, die ineinander stehen, sahen einander „voraus“ und ließen sich gegenseitig den Vortritt, für immer. Jetzt geht das mit der kleineren Nummer los, das andere folgt. Zahl = so viele Takte wartet eines höchstens hinter einem Kameraden, der selbst nicht weiterkommt
  VORTRITT: 30,
  // Vorrücken und Stürmen auf einen Ort: Vom Weg lässt sich das Fähnlein nur von Feinden abbringen, die sich ihm stellen. nah = so nah am Fähnlein, quer = so weit neben dem Weg, solange sie voraus sind, voraus = so weit voraus, ziel = so nah am befohlenen Ort.
  // ort = nach der Ankunft: Feinde, die dem Ort so nah sind, greift es an, weiter läuft es nicht hinaus.
  // umweg: Der Fußweg zum Feind darf höchstens so viel mal länger sein als die Luftlinie, sonst steht er hinter einer Mauer. Sonst drehte es zu jedem Feind in 22 Kacheln Umkreis ab, auch nach hinten
  ABLENKEN: { nah: 7, quer: 5, voraus: 14, ziel: 7, ort: 12, umweg: 1.6, plus: 3 },
  // Eigene Leute im Gedränge voraus: 1 = das nächste Fähnlein geht mit in den Kampf, statt dahinter stehen zu bleiben
  DAZU: 1,
  // Weg schräg zur Front oder hinter ihr: Jeder dreht sich um und nimmt den nächsten Platz der neuen Front, statt dass die Reihe schwenkt. Ab so viel Grad: neu = beim ersten Schritt nach einem Befehl, sonst = unterwegs (Ecken geht die Reihe im Schwenk) und für Reiter immer, sie reiten den Bogen. kreuz = in der Feldschlacht nicht, wenn sich der Weg mit dem eines eigenen Fähnleins kreuzt, das näher ist als so viele Kacheln.
  // angriff: in der Feldschlacht bei Vorrücken und Stürmen 0 = nie, 1 = immer, 2 = nur beim Aufbruch, 3 = nur unterwegs. Unterwegs und am Feind kostete die Wende dort Siege. ruestung 1 = beim Aufbruch zum Angriff gehen die schwer Gerüsteten nach vorn, sonst stünde nach der Wende das leichte letzte Glied vorn
  KEHRT: { neu: 20, sonst: 24, kreuz: 8, angriff: 2, ruestung: 1 },
  // Vorrücken auf einen Ort weiter als EILMARSCH.ab: jeder geht seinen eigenen Weg. Kommt ein Feind, zu dem ein Weg führt, der Mitte näher als fassen oder einem Einzelnen näher als leib Kacheln, kämpft das Fähnlein wieder als eines. Schützen ziehen weiter im Glied, sonst gälte ihre Feuerart nicht, ebenso wer beim Befehl schon einen Feind näher als frei vor sich hat. Ist nach pause Takten keiner mehr da, geht es locker weiter. 0 = alle ziehen im Glied
  SCHWARM: { fassen: 9, leib: 4, frei: 12, pause: 20 },
  // 1 = ein stehendes Fähnlein Nahkämpfer dreht sich nicht nach Feinden, zu denen kein Weg führt (hinter oder auf der Mauer). Sonst schwenkte es jedem Wächter nach, der dort auf und ab geht, wurde dabei zwischen Häusern zur Kolonne und wieder zur Reihe, und alle liefen umher
  ABGEWANDT: 1,
  // „Geordnet zurück“ auf einen Ort, zu dem es nur über Leitern geht: 1 = einzeln hinüber, 0 = der Befehl verfiel ohne ein Wort
  RUECK_UEBER: 1,
  // Nach dem Sturm sucht jedes Fähnlein seinen eigenen Platz (EIGENER_PLATZ): 1 = nur auf derselben Seite der Mauer wie der befohlene Ort
  SEITE: 1,
  // Schützen, die auf dem Weg anhalten und seit so vielen Takten (nach) kein Ziel haben, gehen weiter und halten so lange (gehen) nicht wieder an.
  // hoechst: So lange halten sie höchstens für einen Feind, zu dem kein kurzer Fußweg führt. Sonst standen sie im Schusswechsel mit den Wächtern hinter der Mauer und kamen nie an den befohlenen Ort
  // dicht: Näher als so viele Kacheln vor der Mauer bleiben sie stehen, auch wenn anderswo ein Weg über Leitern hineinführt. Weiter weg gehen sie den Stürmern nach
  STUMM: { nach: 30, gehen: 60, hoechst: 60, dicht: 3 },
  // Angriff auf ein Haus hinter der Mauer: 1 = nach der Bresche weiter bis ans Haus, 0 = zurück ins Glied und nur bis vor die Tür
  AM_WERK: 1,
  // Eilmarsch: 1 = wer schon da ist, wartet am Ziel, 0 = er läuft zurück in die Mitte der Nachzügler
  VORAUS: 1,
  // Ein Fähnlein unter ZERSCHLAGEN greift nicht von sich aus an. 1 = schickt der Spieler es selbst mit „Vorrücken“ oder „Stürmen“ los, geht es trotzdem. 0 = es nahm den Befehl an und blieb stehen
  WILLE: 1,
  // Ein Schütze auf Mauer oder Turm trifft Leute dicht darunter: 1 = das ist kein Handgemenge. 0 = das Fähnlein galt als „im Gedränge“, solange er schoss, hatte niemanden vor sich und blieb unter dem Turm stehen
  VON_OBEN: 1,
  // „Stürmen“, und der nächste Feind steht dicht hinter der Mauer, näher als SCHLACHT.VERSPERRT: 1 = die Nahkämpfer reißen das Mauerstück davor ein. 0 = der Fleck vor der Mauer galt als angekommen, und das Fähnlein blieb dort trotz Sturmbefehl stehen
  DAHINTER: 1,
  // Vorgerückt, angekommen, dann einem Feind entgegengegangen, und der ist weg: Nach so vielen Takten (nach) ohne Feind in Sicht geht das Fußvolk an den befohlenen Ort zurück, wenn der weiter als ab Kacheln weg ist. Sonst stand es für immer dort, wo der Feind verschwand
  HEIM: { nach: 40, ab: 4 },
  // Angriff oder Vorrücken mit dem ganzen Heer: 1 = Schützen auf Mauer und Turm, die einen Feind in Schussweite haben, bleiben oben. Vorher räumte ein Rahmen über alles mit einem Rechtsklick nach draußen die Mauer, und niemand ging wieder hinauf. Dasselbe gilt für den Rückruf in den eigenen Hof. Sind nur Leute oben gewählt oder geht der Marsch nach draußen, gilt er für alle
  WACHT: 1,
  HOF: 16, // so nah am eigenen Bergfried zählt ein Ziel als Hof, auch wenn der Mauerring offen ist
  // Feind in der Burg, mindestens ab Mann, näher als feind am Burgherrn und zu Fuß bei ihm, ohne Leiter (er selbst höchstens hof vom Bergfried): Freie Nahkämpfer bis weit kommen ihm zu Hilfe, je Feind mal und dazu plus, zusammen höchstens hoechst. Wer näher als dabei ist oder dorthin geht, zählt mit. Nach zurueck Takten ohne Feind gehen die Fähnlein heim. ruf: Abstand der Meldungen. Nur in einer Burg mit Tor. 0 = sie sehen zu, wie er fällt
  LEIBWEHR: { ab: 2, feind: 22, hof: 26, weit: 45, mal: 1.5, plus: 4, hoechst: 30, dabei: 6, zurueck: 100, ruf: 600, schwer: { feind: 12, weit: 18, mal: 1, plus: 2, hoechst: 8 } },
  // In der Feldschlacht gelten nur diese Regeln (1 = alle, 0 = keine). KEHRT: Nach einem Gegenbefehl ist der letzte Mann nach 0,8 statt 7,4 s auf dem neuen Weg, die Reihe bleibt geschlossen.
  // Nicht dabei, weil sie dort schaden: VORTRITT (kreuzende Reihen liefen ineinander), DAZU (die zweite Linie drängte in das Gefecht der ersten, statt sie abzulösen), ABLENKEN (Schützen und Reiter hielten am Ort, statt die Lücke zu nutzen)
  // Ebenfalls nicht: WILLE. Sie kostet in „Das Aufgebot“ (Stufe 3) Siege
  feld: ['KEHRT', 'GRUND'],
};
