// Was ein Burgherr nur sagt, wenn es stimmt. Die Sätze ohne Bedingung stehen in js/data/lines.js, ausgesucht wird in js/sim/ai-worte.js.
//   LAGE[wer][anlass] = [[bedingung, Satz]…]   Anlass wie in LINES (bestimmt die Miene), Bedingung: Wörter mit Leerzeichen gelten alle, | heißt oder, ! heißt nicht
//   FEHDE[wer] = [Fehdebrief…]                 kommt mit der Ansage des Angriffs, der Reihe nach. Eine Meldung des Spiels, deshalb mit „du“ wie alle Meldungen
// Merkmale der Lage (berechnet in lage() von ai-worte.js, immer aus der Sicht des Nachbarn auf den Spieler):
//   ohne keine Mauer · holz nur Palisade · stein Steinmauer · offen Ring mit Lücke · tor · turm · einturm genau einer · graben · trocken Mauer ohne Graben
//   leerteller keine Rationen · halb halbe · voll reichliche oder doppelte · wucher drückende Abgaben oder Wucher · milde milde Abgaben oder weniger · streng strenges Regiment · mau Leute wandern ab · froh beliebt
//   arm leere Kasse · reich volle · knapp Speisen für keine fünf Wochen · satt für über zwanzig · halbvoll Speicher halb gefüllt · holzarm · holzer viel Holz geschlagen
//   wenig kaum Truppen · winter herbst sommer fruehling · schnee regen · bruch Steinbruch · markt ohnemarkt · brunnen ohnebrunnen · krank · diebe · fest · baut · brand (nicht vom Sprecher gelegt) · verloren (sein letzter Angriff ist gescheitert) · getroffen (der Spieler hat ihm etwas beschädigt, und es ist noch nicht geflickt)
//   feind freund wie der Spieler zu ihm steht · gegen-gerwig, gegen-eberwin … mit diesem Burgherrn liegt der Sprecher selbst in Fehde
// Regeln: kurz, erwachsen, ohne Anrede nach Geschlecht. Kein Satz darf etwas behaupten, das nicht geprüft ist.
export const LAGE = {
  // ---------- Meinloh reimt, immer ----------
  meinloh: {
    taunt: [
      ['turm', 'Ist das ein Turm? Ist das ein Stall? Herr Meinloh lacht auf jeden Fall.'], ['stein|holz', 'Herr Meinloh sah schon höh’re Mauern. Um Hühnerhöfe. Und bei Bauern.'],
      ['ohne', 'Kein Tor, kein Turm, kein Mauerkranz! Wo zeigt Herr Meinloh seinen Glanz?'], ['wenig stein|holz', 'So wenig Volk auf Eurem Wall? Herr Meinloh singt vor leerem Stall.'],
      ['fest', 'Ihr feiert laut. Man hört es weit. Er wartet noch auf den Bescheid.'], ['reich', 'Man sagt, Ihr habt die Truhen voll. Er fragt sich, was das heißen soll.'],
      ['verloren', 'Das letzte Mal zählt nicht so sehr. Die Sonne kam von vorne her.'], ['arm', 'In Eurer Truhe wohnt die Maus. Herr Meinloh lädt sie gern nach Haus.'], ['getroffen', 'An seinem Bau ist etwas krumm. Herr Meinloh fragt Euch nicht, warum.'],
    ],
    attack: [['tor', 'Er kommt zu Euch durchs größte Tor. Das kleine kommt ihm schäbig vor.'], ['tor', 'Bekränzt das Tor und fegt den Gang! Herr Meinloh kommt. Er bleibt nicht lang.'], ['ohne', 'Herr Meinloh kommt. Er klopft nicht an. Es ist ja keine Tür daran.']],
    siege: [['tor', 'Herr Meinloh lagert vor dem Tor und singt Euch jeden Abend vor.']], winning: [['tor', 'Das Tor ist auf, der Weg ist breit. Wo bleibt der Beifall? Es wird Zeit!']],
    idle: [['regen', 'Es regnet auf sein bestes Kleid. Herr Meinloh tut sich selber leid.'], ['winter', 'Der Schnee steht seinem Bart recht gut. Es fehlt nur noch der Winterhut.'], ['froh', 'Bei Euch wird viel und gern gelacht. Hat er den Witz vielleicht gemacht?']],
  },
  // ---------- Hartnid und Hadmar fallen einander ins Wort ----------
  zwiesel: {
    taunt: [
      ['stein|holz', 'Eure Mauer ist zu niedrig. – Zu dünn. – Zu niedrig und zu dünn! – Jetzt sind wir uns einig. Das ist mir unheimlich.'], ['ohne', 'Die haben gar keine Mauer. – Dann nehme ich die linke Seite. – Wovon?'],
      ['einturm', 'Sie haben nur einen Turm. – Arme Leute. – Oder sie vertragen sich.'], ['wenig', 'Ich zähle eine Handvoll Wachen. – Ich zähle doppelt so viele. – Du zählst die Schatten mit.'],
      ['fest', 'Drüben wird gefeiert. – Wir hatten auch einmal ein Fest. – Zwei. Am selben Tag.'], ['halb', 'Drüben gibt es halbe Rationen. – Bei uns auch. Er isst meine Hälfte.'],
      ['reich', 'Die sind reich. – Dann teilen wir. – Halb und halb? – Zwei zu eins.'], ['graben', 'Da ist ein Graben. – Nach dir.'], ['verloren', 'Letztes Mal lag es am Wetter. – Letztes Mal lagst du im Graben.'], ['getroffen', 'Sie haben uns etwas kaputt gemacht. – Auf deiner Seite. – Auf unserer! – Ach. Jetzt ist es unsere.'],
    ],
    attack: [['tor', 'Ich nehme das linke Tor. – Von wem aus links? – Das merkst du dann.']], retreat: [['graben', 'Das lag an dir. – An mir? Du standest im Graben! – Ich habe ihn geprüft!']], winning: [['tor', 'Das Tor ist auf! – Mein Tor. – Unser Tor. – Ich habe „mein“ gesagt!']],
    idle: [['winter', 'Mein Turm ist wärmer. – Weil du mein Holz verheizt. – Es lag auf der Grenze.'], ['regen', 'Es regnet durch. – Bei dir. – Bei uns! – Seit wann sagen wir „uns“?']],
  },
  // ---------- Ortlieb führt Buch ----------
  ortlieb: {
    taunt: [
      ['stein|holz', 'Eure Mauer, geschätzter Wert: gering. Abnutzung: erheblich.'], ['arm', 'Ich habe Eure Kasse gehört. Es klang hohl.'], ['reich', 'Eure Truhe klingt voll. Ich habe einen Wagen bestellt. Nur zur Sicherheit.'],
      ['ohne', 'Mauern: keine. Das spart Unterhalt. Auch meinen.'], ['wucher', 'Eure Abgaben: beachtlich. Wer hat Euch beraten? Ich suche jemanden.'], ['fest', 'Ein Fest. Posten: Wein, Wild, Musik. Ertrag: keiner. Ich verstehe es nicht, ich schreibe es nur auf.'],
      ['verloren', 'Der letzte Feldzug ist abgeschrieben. Den nächsten stelle ich Euch in Rechnung.'], ['markt', 'Ihr habt einen Markt und keinen Zoll darauf. Ich musste mich kurz festhalten.'], ['getroffen', 'Schaden an meinem Eigentum: festgestellt. Rechnung folgt. Sie verzinst sich bereits.'],
    ],
    winning: [['tor', 'Eingang: ein Tor. Zustand: offen. Sehr schön.']],
    idle: [['regen', 'Regen. Bringt nichts ein.'], ['milde', 'Ihr nehmt kaum Abgaben. Ich habe den Brief beiseitegelegt und mich erst einmal gesetzt.'], ['voll', 'Ihr teilt mehr aus, als Ihr müsst. Ich habe zweimal nachgesehen. Es steht wirklich da.'], ['winter', 'Winter. Kerzen, Holz, Heu: alles teurer. Endlich.']],
  },
  // ---------- Hiltrud: russig und kurz ----------
  hiltrud: {
    taunt: [
      ['holzer', 'Wer Holz stiehlt, lernt Feuer.'], ['tor', 'Große Tore haben Angst. Kleine haben Grund.'], ['holzer', 'Eure Axt hört man bis zur Kohlstatt. Sie war fleißig. Ich auch.'], ['holz', 'Holzmauer. Trocken, hoffe ich.'],
      ['stein', 'Stein brennt nicht. Alles dahinter schon.'], ['ohnebrunnen', 'Kein Brunnen. Ich habe nachgesehen.'], ['brand', 'Rauch bei Euch. Nicht von mir. Diesmal.'], ['schnee', 'Schnee dämpft Schritte. Nur so ein Gedanke.'], ['verloren', 'Einmal gelöscht heißt nicht gelöscht.'], ['getroffen', 'Ihr wart bei mir. Ihr habt Spuren hinterlassen. Ich finde den Weg.'],
    ],
    attack: [['holzer', 'Ihr habt gefällt. Jetzt fällen wir.']], idle: [['winter', 'Kalt heute. Bei uns nicht.'], ['herbst feind', 'Das Laub ist trocken. Das ist kein Wetterbericht.'], ['regen feind', 'Nasses Wetter. Ihr habt Glück.']],
  },
  // ---------- Adelheid: mütterlich enttäuscht ----------
  adelheid: {
    taunt: [
      ['leerteller|halb', 'Eure Leute hatten Hunger. Jetzt sind es meine Leute.'], ['halb', 'Halbe Rationen? Ach, Kind.'], ['mau', 'Einer von Euren Leuten ist jetzt bei mir. Er weint manchmal noch. Aber weniger.'],
      ['leerteller', 'Nichts auf dem Teller? Gar nichts? Ich setze den Kessel auf. Den großen.'], ['wucher', 'So hohe Abgaben. Wofür denn? Ihr wohnt doch schon oben.'], ['krank', 'Bei Euch hustet man bis zu mir herüber. Habt Ihr denn niemanden mit Kräutern?'],
      ['verloren', 'Ihr habt uns ganz schön zugerichtet. Nein, nein. Setzt Euch. Ihr seht auch müde aus.'], ['streng', 'Ihr seid streng mit ihnen. Das war mein Vater auch. Ich bin mit sechs weggelaufen.'], ['getroffen', 'Bei uns ist etwas zu Bruch gegangen. Das wart doch nicht Ihr? … Doch? Ach.'],
    ],
    siege: [['tor', 'Riecht Ihr die Suppe? Das Tor geht auch von innen auf.']],
    idle: [['voll feind', 'Eure Leute werden satt. Das freut mich. Es macht die Sache nur nicht leichter.'], ['froh', 'Bei Euch wird gesungen. Meistens singen sie ja erst bei mir.'], ['winter', 'Haben Eure Kinder warme Strümpfe? Ich lasse schon nähen.'], ['fest feind', 'Ein Fest! Und ich habe nur einen Kuchen gebacken. Ich schicke ihn trotzdem. Nein, doch nicht. Wir haben ja Fehde.']],
  },
  // ---------- Richenza: freundlich, mit Haken ----------
  richenza: {
    taunt: [
      ['arm', 'Eure Kasse ist leer. Ich erwähne es nur, weil ich günstig leihe.'], ['reich', 'Ihr habt gespart. Reizend. Dann lohnt sich der Besuch für uns beide.'], ['ohne', 'Keine Mauer. Ich schätze Nachbarn, die nichts zu verbergen haben.'],
      ['stein', 'Hübsche Mauer. Ich lasse gerade ausrechnen, was sie kostet. Heil und in Stücken.'], ['ohnemarkt', 'Ihr habt keinen Markt. Das ist, als hätte man keinen Mund.'], ['verloren', 'Der letzte Besuch war eine Anzahlung.'], ['wenig', 'So wenige Wachen? Ich kenne jemanden, der welche vermietet. Mich.'], ['getroffen', 'Ihr habt etwas von mir beschädigt. Das gilt als Bestellung.'],
    ],
    winning: [['tor', 'Das Tor gebe ich Euch später zurück. Gegen Pfand.'], ['stein', 'Unterschreiben könnt Ihr gleich hier auf dem Mauerbrocken.']],
    idle: [['markt', 'Auf Eurem Markt gab es heute kein Salz. Das war ich. Nur damit Ihr es wisst.'], ['herbst', 'Schlachtzeit. Jeder braucht Salz, und alle sind auf einmal sehr höflich.'], ['winter', 'Wer im Winter Fleisch hat, hatte im Herbst Salz. Wer im Herbst Salz hatte, kennt mich.']],
  },
  // ---------- Volkmar: Punkt für Punkt ----------
  volkmar: {
    taunt: [
      ['holz', 'Erstens ist Euer Zaun schief. Zweitens gibt es kein Zweitens, es ist schlimm genug.'], ['baut', 'Ihr habt am Sonntag gehämmert. Ich habe es aufgeschrieben. Zweimal, falls ich das Blatt verliere.'], ['stein|holz', 'Unwissenheit schützt nicht. Mauern auch nicht, wie Artikel neun zeigt.'],
      ['wucher', 'Erstens: Eure Abgaben sind Wucher. Zweitens: Das Wort steht im Gesetz. Drittens: Daneben steht die Strafe.'], ['wucher', 'Eure Abgaben beschäftigen mich. Ich komme früher, als ich müsste.'], ['leerteller|halb', 'Wer sein Volk hungern lässt, verwirkt sein Lehen. Artikel einundzwanzig. Ich lese ihn Euch bald vor.'],
      ['streng', 'Strenge ist gut. Eure ist ungenau. Das ist der Unterschied zwischen Recht und Laune.'], ['ohne', 'Punkt eins: Ihr habt keine Mauer. Punkt zwei: Das ist nicht verboten. Punkt drei: Noch nicht.'], ['diebe', 'Diebe in Euren Gassen und kein Gericht. Ich könnte Euch eines leihen.'], ['verloren', 'Der Angriff wurde abgewiesen. Ich habe Berufung eingelegt. Bei mir.'], ['getroffen', 'Sachbeschädigung, Artikel dreiunddreißig. Es gibt einen Zeugen. Mich.'],
    ],
    attack: [['tor', 'Hiermit wird vollstreckt. Bitte bildet hinter dem Tor eine Gasse.'], ['wucher|leerteller', 'Urteil: schuldig. Begründung: Eure Leute. Vollstreckung: unterwegs.']], winning: [['tor', 'Erstens: das Tor. Zweitens: der Hof. Wir liegen im Plan.']], victory: [['tor', 'Der Fall ist geschlossen. Das Tor bitte auch.']],
    idle: [['milde', 'Eure Abgaben: geprüft. Befund: keiner. Ich suche weiter.'], ['milde froh', 'Erstens: Bei Euch ist alles in Ordnung. Zweitens: Das ist verdächtig. Drittens: Ich habe keinen Grund, Euch zu besuchen. Schade.'], ['fest', 'Ein Fest, und niemand hat es angemeldet. Ich habe es nachgetragen.']],
  },
  // ---------- Gerwig sieht zuerst das Mauerwerk ----------
  gerwig: {
    greet: [['stein|holz', 'Eine Mauer sagt mehr als ein Gruß. Eure stottert.']],
    taunt: [
      ['stein', 'Zwei Finger aus dem Lot. Das schmerzt mich mehr als Euch.'], ['stein', 'Wer hat das gemauert? Nein, sagt es nicht. Ich möchte schlafen können.'], ['stein', 'Drei Schuh dick? Das ist keine Mauer, das ist ein Vorhang.'], ['stein', 'Eure Zinnen sind ungleich. Ich bin zwei Klafter zurückgetreten. Es wurde nicht besser.'],
      ['offen', 'Da ist eine Lücke in Eurem Ring. Ich sehe nur noch die Lücke. Macht sie zu, ich bitte Euch.'], ['ohne', 'Gar keine Mauer. Ich war auf alles gefasst. Auf nichts war ich nicht gefasst.'], ['holz', 'Holz. Ihr umgebt Euch mit Holz. Ist das eine Burg oder ein Gemüsegarten?'],
      ['turm', 'Euer Turm steht. Das ist mehr, als ich ihm zugetraut hätte.'], ['bruch', 'Ihr brecht den Stein gegen die Lage. Man hört es am Klang.'], ['verloren stein', 'Sie hat gehalten, Eure Mauer. Ich habe sie in mein Buch geschrieben. Auf die Seite mit den Ausnahmen.'], ['getroffen', 'Eine Schramme. An meinem Bau. Ich habe die halbe Nacht mit der Laterne davor gesessen.'],
    ],
    attack: [['stein', 'Meine Bliden prüfen Euer Mauerwerk. Meidet die Ostseite, da ist es am schlimmsten.'], ['stein', 'Eine Schildmauer von sechs Klaftern stürmt niemand. Eure schon.']], retreat: [['stein', 'Sie hält. Wer hätte das gedacht. Hut ab vor der dritten Lage.']],
    siege: [['stein', 'Während wir warten: Das da oben heißt Binder, das daneben Läufer. Ihr habt nur Läufer.'], ['stein', 'Ich baue hier kurz eine Mauer um Eure Mauer. Zum Vergleich.']], winning: [['stein', 'Seht Ihr den Schutt? Kein Mörtel dazwischen. Kein Mörtel!'], ['stein', 'Eingestürzt. Ich habe kaum geworfen.']],
    plead: [['gegen-eberwin', 'Unter mir klopft es! Eberwin! Kommt und bringt Wasser mit!']],
    idle: [['winter', 'Bei Frost mauert man nicht. Man kann nur dasitzen und die Fugen ansehen. Schön.'], ['regen', 'Regen. Jetzt sieht man, wo das Wasser stehen bleibt. Bei mir nirgends.'], ['stein', 'Ich habe Eure Mauer heute wieder angeschaut. Sie wächst mir ans Herz. Wie ein Splitter.']],
  },
  // ---------- Eberwin murmelt von unten ----------
  eberwin: {
    taunt: [
      ['stein', 'Hohe Mauern. Unten sind sie alle gleich.'], ['graben', 'Wasser. Ihr habt Wasser darum gelegt. Das ist unhöflich.'], ['trocken', 'Kein Graben. Trockener Boden bis unter die Mauer. … Danke.'], ['turm', 'Schwerer Turm. Drückt ganz schön. Ich wollte es nur gesagt haben.'],
      ['ohne', 'Keine Mauer. Worunter soll ich denn dann durch?'], ['bruch', 'Ihr habt ein Loch gegraben und es oben offen gelassen. Warum?'], ['brunnen', 'Euer Brunnen ist tief. Elf Klafter. Ich habe von unten gemessen.'], ['verloren', 'Der Stollen war gut. Nur das Ende nicht.'], ['getroffen', 'Oben ist bei mir etwas kaputt. Unten nicht. Daran habt Ihr nicht gedacht.'],
    ],
    victory: [['turm', 'Behaltet Euren Turm. Er ist jetzt ein Keller.']], plead: [['gegen-gerwig', 'Gerwig gießt mir Wasser in den Schacht. Macht, dass er aufhört.']],
    retreat: [['graben', 'Wasser. Zurück.'], ['stein !graben', 'Stollen zu. Schade. War ein schöner Stollen.']], idle: [['winter', 'Oben friert es. Unten ist immer Herbst.'], ['sommer', 'Zu warm oben. Zu hell. Zu laut. Ich gehe wieder.'], ['fest', 'Ihr tanzt. Man hört es unten. Links ist ein Balken locker.']],
  },
  // ---------- Irmhild spricht leise über das Wetter ----------
  irmhild: {
    taunt: [
      ['halbvoll', 'Eure Speicher sind halb voll. Oder halb leer. Im Februar ist das kein Unterschied mehr.'], ['knapp', 'Eure Speicher sind fast leer. Ich sage es nur, weil der Nordwind es schon weiß.'], ['herbst', 'Die Gänse ziehen. Wer jetzt zählt, zählt richtig.'],
      ['winter', 'Der Weiher trägt seit gestern. Erst habe ich einen Wagen darüber geschickt. Dann zwei.'], ['baut', 'Ihr baut schnell. Der Frost prüft langsam.'], ['verloren', 'Ihr habt standgehalten. Ich habe es in den Kalender geschrieben, neben das nächste Mal.'], ['getroffen', 'An einem meiner Häuser fehlt etwas. Ich lasse es noch offen. Dann vergesse ich es nicht.'],
    ],
    attack: [['winter', 'Heute Nacht fällt Schnee. Und noch etwas.'], ['winter', 'Der Boden ist fest. Man läuft angenehm.']], siege: [['holzarm', 'Euer Rauch wird dünner. Spart Ihr Holz, oder ist es alle?']], retreat: [['!winter', 'Tauwetter. Wir sehen uns wieder.']], losing: [['!winter', 'So früh im Jahr. Das überrascht mich.']], victory: [['winter', 'Nun schneit es. Hört Ihr? Nein. Eben.']],
    idle: [['sommer', 'Ein schöner Sommer. Sie sind immer kürzer, als man denkt.'], ['satt feind', 'Eure Speicher sind voll. Das ist klug. Es dauert dann nur länger.'], ['fruehling', 'Der Schnee ist weg. Er hat nur kurz etwas vergessen.'], ['schnee', 'Es schneit. Setzt Euch ans Fenster. Von hier oben sehe ich, dass Ihr noch steht.']],
  },
};

// Der Fehdebrief: Jeder kündigt an, wie es zu ihm passt. Die Frist von drei Tagen verlangte der Mainzer Landfriede von 1235
export const FEHDE = {
  meinloh: ['Ein Fehdebrief am grünen Band: gereimt, vier Strophen, eine davon über sein Pferd. Herr Meinloh ist schon unterwegs.', 'Herr Meinloh erklärt dir noch einmal die Fehde. Der Reim auf „Niederlage“ ist ausgebessert.', 'Fehdebrief von Meinloh von Lautenbruck, diesmal mit Noten. Er reitet vorneweg.', 'Fehdebrief von Meinloh von Lautenbruck. Dein Name kommt auch darin vor, in Zeile neunzehn.'],
  zwiesel: ['Fehdebrief von der Zwieselburg, zwei Handschriften, zwei Siegel. Oben steht „Wir kommen zusammen“, darunter: „Getrennt“.', 'Von der Zwieselburg kommen zwei Fehdebriefe. Der zweite berichtigt den ersten.', 'Fehdebrief der Zwieselbrüder. Einer hat unterschrieben, der andere hat die Unterschrift durchgestrichen und auch unterschrieben.', 'Fehdebrief von der Zwieselburg. Die zweite Seite widerspricht der ersten, die dritte beiden.'],
  ortlieb: ['Fehdebrief von Vogt Ortlieb samt Kostenaufstellung. Den Botenlohn zahlt der Empfänger. Das Heer ist abgezählt und unterwegs.', 'Vogt Ortlieb mahnt zum zweiten Mal. Die Mahngebühr trägt Waffen.', 'Vogt Ortlieb schickt den alten Fehdebrief noch einmal, nur das Datum ist neu. Pergament ist teuer.', 'Fehdebrief von Vogt Ortlieb. Den Boten sollst du bezahlen, und den Rückweg auch.'],
  hiltrud: ['An deiner Tür steckt ein verkohlter Span mit drei Kerben: Hiltruds Fehdebrief. Drei Kerben heißen: heute.', 'Drei Rauchsäulen über dem Wald. Hiltrud braucht für einen Fehdebrief kein Pergament.', 'Jemand hat einen Sack Holzkohle vor deine Burg gestellt. Unten im Sack liegt Hiltruds Handschuh.', 'Ein Fehdebrief ohne Siegel. Er riecht nach Rauch, das genügt.'],
  adelheid: ['Fehdebrief von Herrin Adelheid, eingeschlagen in ein warmes Tuch. Das halbe Tal ist auf dem Weg hierher und hat Löffel dabei.', 'Herrin Adelheid schreibt, sie komme noch einmal. Du sollst dir bitte keine Umstände machen.', 'Fehdebrief von Herrin Adelheid. Ganz unten steht, wer von deinen Leuten Nüsse nicht verträgt.', 'Fehdebrief von Herrin Adelheid. Sie bedauert das und hat Verbandszeug für beide Seiten eingepackt.'],
  richenza: ['Fehdebrief von Richenza Siederin: vier Seiten, unterschrieben von dir. Du erinnerst dich nur nicht. Ihre Schützen sind unterwegs.', 'Richenza Siederin verlängert die Fehde um ein Jahr. Die Kündigungsfrist war gestern.', 'Fehdebrief von Richenza Siederin, höflich und mit einem Säckchen Salz. Es ist für die Wunden.', 'Fehdebrief von Richenza Siederin. Die Rechnung dafür liegt bei.'],
  volkmar: ['Fehdebrief des Landvogts, mit drei Tagen Frist, wie es das Recht verlangt. Heute ist der dritte.', 'Der Landvogt sagt die Fehde an, zum zweiten Mal, in derselben Schrift, auf die Stunde genau.', 'Fehdebrief des Landvogts, beglaubigt und in dreifacher Ausfertigung. Eine davon sollst du zurückschicken.', 'Fehdebrief des Landvogts, wie vorgeschrieben mit drei Siegeln und einer Abschrift. Die Abschrift ist genauer.'],
  gerwig: ['Fehdebrief von Gerwig von Quaderau. Auf der Rückseite ein Aufriss deiner Burg, die schwachen Stellen rot umrandet. Es ist viel Rot.', 'Gerwig von Quaderau kommt wieder. Er hat die Steine diesmal gewogen.', 'Fehdebrief von Gerwig von Quaderau. Statt eines Siegels hängt ein Senkblei daran.', 'Fehdebrief von Gerwig von Quaderau. Den Rand hat er mit dem Lineal gezogen, zur Sicherheit zweimal.'],
  eberwin: ['Eberwins Fehdebrief lag heute früh im verschlossenen Keller. Niemand weiß, wie er dorthin kam.', 'Unter der Schwelle klopft es. Dreimal kurz. Das ist Eberwins Fehdebrief.', 'Im Regenfass schwimmt ein Holzbrett. Darauf steht: „Wir kommen. E.“', 'Fehdebrief von Eberwin. Er rät, nachts auf den Kellerboden zu hören.'],
  irmhild: ['Fehdebrief von Gräfin Irmhild, sauber gefaltet, schon im Sommer geschrieben. Ihr Heer zieht durch den Schnee heran.', 'Gräfin Irmhild erinnert an ihren letzten Brief. Es liegt wieder Schnee.', 'Fehdebrief von Gräfin Irmhild. Er ist kurz, freundlich und an den Rändern gefroren.', 'Fehdebrief von Gräfin Irmhild. Sie habe Zeit, steht darunter. Viel Zeit.'],
};
export const fehdebrief = (wer, n = 1) => { const L = FEHDE[wer]; return L ? L[(Math.max(1, n) - 1) % L.length] : 'Fehdebrief: Das Heer ist unterwegs, und der Platz für die Zelte ist auch schon ausgesucht.'; };
