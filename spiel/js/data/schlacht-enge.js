// Schlacht, Teil Enge (Paket S3a): Tor, Gasse, Bresche, Wehrgang, Treppe, Leiter. Gelesen über SCHLACHT.ENGE aus js/data/schlacht.js.
// Strecken in Kacheln, Zeiten in Takten (10 = 1 s). Leib und Rottenabstand stehen in schlacht-kampf.js (KOERPER, ABSTAND).
export const ENGE = {
  // ---------- Tor, Gasse, Bresche ----------
  VORAUS: 2, VORAUS_KAMPF: 1,        // so weit vor dem ersten Glied zählt die Enge schon mit: auf dem Marsch, im Gedränge
  TIEF: 5,                           // schmaler wird er für das, was so weit hinter dem ersten Glied liegt
  RESERVE: 1,                        // wieder breiter wird ein Verband erst, wenn hinter dem letzten Glied noch so viel Platz ist
  AUFFAECHERN: 1.3,                  // und nur, wenn es mindestens so viel mehr Rotten werden: sonst zappelt die Front an jeder Hausecke
  QUER: 0.4,                         // so weit rückt der Verband je Sekunde quer in die Mitte der Engstelle
  VERSATZ: 1.5,                      // aber nie weiter als so weit vom Anker. Reicht das nicht, wird die Front schmaler
  SCHMAL: 6,                         // schmaler als so viele Kacheln heißt Durchfahrt oder Gasse: Dort richtet sich der Verband an den Wänden aus
  AUSRICHTEN: 0.25,                  // höchstens so weit je Sekunde (Bogenmaß)
  GEGEN: 9,                          // kommt ein eigener Verband so nah in derselben Engstelle entgegen, geht jeder auf seiner rechten Seite

  // ---------- Rückzug von Ring zu Ring ----------
  // Wartet ein Heer vor der verschlossenen Burg: so viele Kacheln Luft zur Schussweite der Mauer, höchstens so weit geht es dafür zurück, so viele Leute drängen sich höchstens am Fuß einer Leiter, bevor das nächste Fähnlein folgt. Ab haus Kacheln Abstand geht ein Fähnlein im Glied an ein Haus heran, das es einreißen soll. Helfer und Leitern warten helfer Kacheln hinter der Linie. Einem Ausfall geht das Fußvolk ab ausfall Kacheln entgegen
  VORMAUER: { weicht: 40, vor: 1, rat: 200, wieder: 1200, luft: 1, zurueck: 30, leiter: 6, haus: 7, helfer: 8, ausfall: 20 }, // weicht: Wer beim Warten in den letzten so vielen Takten getroffen wurde und im Schuss steht, geht weiter zurück, 0 = er bleibt stehen. vor: 1 = auch beim Vorrücken mit dem Heer warten Rüstmeister, Leiterträger, Feldscher und Banner hinter den Fähnlein, 0 = sie gehen allein unter die Mauer. rat: So viele Takte nach dem Halt vor der verschlossenen Burg sagt das Spiel einmal, womit man sie öffnet, frühestens nach wieder Takten noch einmal
  LEITERWAHL: { je: 2, hoechst: 40 }, // Wegsuche des Spielers (nicht KI, nicht geführtes Heer): Jeder Mann, der schon über eine Leiter will, macht sie für den nächsten um je Kacheln teurer, höchstens um hoechst. So verteilt sich ein Sturm auf alle angelegten Leitern, statt an der nächstgelegenen anzustehen. 0 = jeder nimmt den kürzesten Weg
  SCHLANGE: { leib: 0.42, stufe: 0.35, lang: 70, eben: 12, oben: 150, fluss: 0.28, durch: 20 }, // Anstehen: so viel Abstand vor Leiter und Treppe, so weit muss der Vordermann auf Leiter oder Treppe voraus sein, bevor der Nächste antritt. Nach lang Takten drückt sich einer auf ebener Erde vorbei, nach eben Takten schon, wenn er nur marschiert (kein Angriff) und sein Weg gar nicht über Leiter oder Treppe führt (0 = auch dann lang). Steht am Kopf von Leiter oder Treppe einer der Eigenen, wartet der Nächste höchstens oben Takte, aber nur, wenn dort gefochten wird. Im selben Fall (einfacher Marsch des Spielers über ebene Erde) wartet nur, wer einen Kameraden näher als fluss Kacheln vor sich hat (0 = wie früher schon ab einer halben Kachel), und wer die Geduld verloren hat, drückt sich durch Takte lang vorbei (0 = wie früher nur einen Takt)
  RUECKHALT: {
    weit: 45,                        // weiter weg von der eigenen Burg gilt freies Feld
    hinter: 5,                       // so weit hinter dem nächsten eigenen Tor wird gesammelt
    halle: 4,                        // im innersten Ring so weit vor der Tür des Bergfrieds
    hinaus: 12,                      // Angreifer in einer fremden Burg sammeln so weit draußen,
    schuss: 20,                      // und immer außer Schussweite der Mauer. Gesucht wird nach Schützen in diesem Umkreis
    platz: 4,                        // Abgeschnittene gehen zurück, solange hinter ihnen so viel frei ist. Sonst stellen sie sich
    zu: 1.2, frei: 1.5,              // versperrt der Feind den Weg (so nah am Pfad, gezählt ab frei Kacheln vom Mann), ist der Verband abgeschnitten
  },

  // ---------- Reserve hinter der Mauer (Burgherr der KI) ----------
  // Bedrohte Stellen: Breschen, aufgebrochene Tore, Leitern und jeder Haufen, der schon drinnen ist. Jeder Feind zählt nur für die nächste Stelle, je weiter weg, desto weniger, ab sicht Kacheln gar nicht.
  // Die Nahkämpfer im Hof teilen sich nach diesem Gewicht auf: mindestens mann je Stelle, rest bleibt als Rückhalt beim Bergfried, solange noch keiner drinnen ist. herr: so viel mehr zählt, wer höchstens nahHerr Kacheln vom Burgherrn steht
  // tief, tiefFern: so weit hinter der Lücke stehen Nahkämpfer und Schützen. zusammen: Stellen in diesem Abstand sind eine. treue: so viele Kacheln darf eine andere Stelle näher liegen, ohne dass einer seine verlässt. hueter: mit weniger Nahkämpfern gibt es gegen ein stärkeres Heer keinen Ausfall mehr
  ABWEHR: { sicht: 34, mann: 3, rest: 0.15, abRest: 40, herr: 3, nahHerr: 14, tief: 4.5, tiefFern: 8, zusammen: 7, haufen: 9, treue: 8, da: 5, traeger: 24, heim: 900, ruf: 40, hueter: 14 },

  // ---------- Unter Beschuss (Burgherr der KI, deckung in js/sim/ai-war.js) ----------
  // ab: erst ab so viel Können (lords.js). Ein Mauerstück gilt frist Takte nach dem letzten Stein als beschossen, stein: so viel Schaden je Treffer macht nur ein Geschütz. Wer höchstens kreis Kacheln daneben oben steht, geht bis weg Kacheln zur Seite, gesucht wird such Kacheln weit, höchstens platz Mann je Kachel
  // sturm: Steht ein Feind oder eine Leiter so nah an der Stelle, bleibt jeder auf seinem Posten. tief: so weit hinter einer beschossenen Lücke wartet die Bereitschaft, solange keiner kommt
  DECKUNG: { ab: 0.6, frist: 260, stein: 40, kreis: 3.5, weg: 6, such: 10, platz: 1, sturm: 13, tief: 11 },

  // ---------- Notruf „Alle hierher“ (rufPlan in js/sim/bresche.js) ----------
  // nah: aus diesem Umkreis kommt jeder, der frei ist, höchstens zahl Leute. Sind darunter weniger als mann Nahkämpfer, kommen aus dem Umkreis weit so viele dazu, wie fehlen: nur wer unten ohne Auftrag und ohne Gegner steht. Mitgezählt wird, wer schon dort steht oder dorthin läuft. stelle: so weit um eine Stelle gehört einer dazu, auf der Sturmtafel und beim Ruf. deckt: Wer so nah an einer anderen bedrohten Stelle steht, deckt sie und wird nicht geholt
  NOTRUF: { nah: 22, zahl: 24, weit: 70, mann: 12, stelle: 7, deckt: 10 },

  // ---------- Heimweg nach dem Ausfall (js/sim/heimweg.js) ----------
  // sperrt: steht ein Feind so nah am Tor, bleibt es zu (wie tickGate). sicht: so weit zählen Feinde, die vor uns am Tor sein könnten. fluegel: Sekunden Vorsprung, den die Letzten brauchen, bis das Tor hinter ihnen wieder zu ist
  // umweg: Ein verriegeltes Tor geht erst auf, wenn der offene Weg so viel länger ist. schlange: So viele Kacheln Umweg wiegt jeder, der am selben Eingang schon ansteht. platz: Abstand der Haufen im Hof. haufen: Wer ohne Fähnlein so nah beisammensteht, geht zusammen. mauer: so weit wird an der Mauer nach einem Sammelplatz gesucht. ruf: so oft wird neu nachgesehen. nach: Wer schon drinnen ist, macht so lange den Weg frei, wie noch einer so nah hinter ihm kommt
  HEIMWEG: { sperrt: 6, sicht: 45, fluegel: 3, umweg: 1.25, schlange: 1, platz: 3.5, haufen: 7, mauer: 26, ruf: 30, nach: 20 },

  // Angreifer der KI nach einem gescheiterten Sturm: So viele Kacheln um die alten Stellen (höchstens merkt) meidet die nächste Welle, sucht dafür bis weit (Bogenmaß) um die Burg herum und nimmt dort bis zu mal so viel Besatzung und plus Punkte in Kauf
  FEHLSCHLAG: { kreis: 13, merkt: 2, weit: 2.4, mal: 2, plus: 10 },

  // ---------- Wehrgang, Treppe, Leiter ----------
  // Leiter umstoßen: Wer sie wegdrücken kann (Spieß, ohne Feind am Fuß jeder) und höchstens weit Kacheln daneben oben steht, drückt je Sekunde mit 1, solange ihm kein Feind auf der Mauer näher als frei ist. Jeder, der gerade auf der Leiter hängt, hält mit last dagegen.
  // Der Überschuss sammelt sich an, ab bis kippt sie. Drückt keiner stark genug, stellt sie sich je Sekunde um zurueck wieder an. Einer allein kippt also nur eine leere Leiter, gegen eine volle braucht es drei bis vier
  STOSS: { weit: 1.7, frei: 1.3, last: 0.5, bis: 5, zurueck: 1 },
  KRONE: {
    notwehr: 1,                      // 1 = wer mit Marschbefehl auf der Mauer ansteht und nicht vorankommt, wehrt sich gegen einen Feind in Reichweite
    sicht: 12,                       // so weit entlang der Mauer sieht man einen Feind oben oder auf der Leiter
    leib: 0.58,                      // so dicht rückt der Nächste auf
    rand: 0.32,                      // so weit bleibt jeder von der Kante weg
    luft: 0.8,                       // diesen Abstand suchen die Wartenden, wenn es sich am Kopf der Leiter staut
    nach: 0.25, ruhe: 15,            // gegen Trippeln: Wer steht, rückt erst nach, wenn so viel Lücke mehr da ist, und macht frühestens nach so vielen Takten Platz
    tempo: 0.8,                      // auf der Mauer wird gegangen, nicht gerannt
    wechsel: 50,                     // steht einer so lange hinter einem Kameraden, der nicht viel frischer ist, lösen sie sich an der Spitze ab
    zugleich: 2,                     // so viele schlagen auf denselben Gegner ein
    leiter: 1.3,                     // so weit unter der Krone ist einer auf der Leiter schon ein Gegner
    greift: 0.8,                     // so tief reicht der Hieb über die Brüstung zu einem auf der Leiter
    schutz: 0.5, abwehr: 0.3,       // oben gilt statt FRONT.nah und FRONT.abwehr: Faktor auf den Hieb, Anteil abgewehrter Hiebe
    steigt: 0.8, brust: 0.9,           // wer auf der Leiter hängt oder so nah an ihrem Kopf steht, wehrt nichts ab und steckt jeden Hieb zu diesem Teil ein
  },
};
