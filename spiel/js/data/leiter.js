// Wer für die fünf Parteien im Gefecht auftritt: Name, Rolle und Sätze. Belege in docs/research/setting/05 und 06 und docs/research/preussen/04, echte Leute, erfundene Worte. lines.js nimmt CAST und LINES von hier auf.
// Sätze wie in lines.js ohne Anrede nach Geschlecht. brief = Schluss des Fehdebriefs nach „Das Heer ist unterwegs“ (texts.js, ansage). beleg = worauf Person und Macken zurückgehen: v verbürgt, e erzählt
export const LEITER = {
  // ---------- Winrich: Gastgeber mit Hausordnung ----------
  winrich: {
    n: 'Winrich von Kniprode', kurz: 'Winrich', titel: 'Hochmeister', bei: 'Hochmeister des Deutschen Ordens', seat: 'Marienburg', beleg: 'v', rolle: 'Hochmeister von 1352 bis 1382. Besucht niemanden, bekommt aber Gäste aus halb Europa.',
    brief: '. Eine Abschrift liegt schon im Archiv.',
    lines: {
      greet: ['Seid willkommen. Gegessen wird um sechs, gekämpft wird danach.', 'Winrich von Kniprode. Ich besuche niemanden. Man besucht mich.'],
      taunt: ['Ich habe Eure Mauer messen lassen: Dicke, Tiefe, Höhe. Es passte alles auf einen kleinen Zettel.', 'Mein Nachfolger? Der ist letztes Jahr gestorben. Der davor auch.', 'Ihr habt einen auffälligen Hut. Bei uns ist das verboten.'],
      attack: ['Das Haus rückt aus. Pünktlich, wie es im Buch steht.', 'Zwei Meister haben am Gerät gebaut. Sie reden nicht miteinander, aber es fährt.'],
      retreat: ['Genug für diesen Feldzug. Die Gäste wollen heim.', 'Wir gehen. Im Buch steht: verschoben.'],
      siege: ['Wir haben Zeit. Der Speicher ist voll, und vorgelesen wird auch im Lager.', 'Erst der Graben, dann der Zaun, dann Ihr.'],
      winning: ['Das Tor ist offen. Bitte die Schuhe abtreten.', 'Schreibt auf: eine Burg, gut erhalten.'],
      losing: ['Das steht so nicht in der Regel.', 'Bringt zuerst die Bücher hinaus. Dann mich.'],
      killed: ['Löscht das Licht. Nein, die Regel sagt, es bleibt an.', 'Dreißig Jahre im Amt. Schreibt das bitte dazu.'],
      victory: ['Ihr bekommt heute die vierfache Portion. Sie ist zum Teilen gedacht.', 'Ihr dürft bleiben. Das Haus hat feste Zeiten.'],
      gift: ['Ein Geschenk des Hauses. Es ist eingetragen.', 'Roggen vom zweiten Boden. Der dritte ist auch voll.'],
      plead: ['Das Haus braucht Gäste mit Schwertern. Für Wein ist gesorgt.', 'Ich bitte selten. Bitte lest den Brief zweimal.'],
      idle: ['Heute ist Fleischtag. Morgen nicht.', 'Einer liest vor, alle schweigen. Ihr solltet das einmal versuchen.', 'Wieder ein Bruder mit einem vierten Pferd. Jetzt haben wir eines mehr im Marstall.'],
    },
  },
  // ---------- Herkus Monte: ruhig, belesen, unversöhnlich ----------
  herkus: {
    n: 'Herkus Monte', kurz: 'Monte', titel: 'Hauptmann', bei: 'Hauptmann der Natanger', seat: 'Natangen', beleg: 'v', rolle: 'Führte ab 1260 die Natanger gegen den Orden, der ihn erzogen hatte.',
    brief: '. Der Brief ist ein Kerbholz. Eine Kerbe fehlt noch.',
    lines: {
      greet: ['Herkus Monte, von den Natangern. Eure Sprache kann ich. Man hat sie mir gründlich beigebracht.', 'Ihr baut auf altem Boden. Tretet leise auf.'],
      taunt: ['Hohe Türme. Von dort seht Ihr den Wald. Er sieht Euch auch.', 'Stein hält lange. Warten auch.', 'Ich kenne Eure Ordnung. Ich weiß, wann bei Euch alle beten.'],
      attack: ['Die letzte Kerbe ist geschnitten.', 'Heute ist der verabredete Tag.', 'Leise jetzt. Und dann alle zugleich.'],
      retreat: ['Zurück unter die Bäume. Dort zählt kein Harnisch.', 'Das Moor trägt uns. Euch nicht.'],
      siege: ['Wir stürmen nicht gern. Wir warten, bis Euer Brot alle ist.', 'Drei Werke um eine Burg. Das reicht meistens.'],
      winning: ['Das Tor ist auf. Wer die Waffen ablegt, geht frei.', 'Nehmt das Eisen mit. Wir haben zu wenig davon.'],
      losing: ['Zu viele Armbrüste. Köpfe unter den Wall!', 'Haltet den Graben, bis die Kinder über den Bach sind.'],
      killed: ['Sucht einen anderen Hauptmann. Heute noch.', 'Das Land war vor uns da.'],
      victory: ['Den Graben schütten wir zu. In zwanzig Jahren steht hier Wald.', 'Es ist vorbei. Heute Abend essen alle an einem Tisch.'],
      gift: ['Met und Fisch. Wer Gast ist, isst mit.', 'Nehmt es. Bei uns hungert keiner allein.'],
      plead: ['Fünf Landschaften, fünf Hauptleute. Heute reicht das nicht. Kommt.', 'Ihr seht den Rauch. Mehr sage ich nicht.'],
      idle: ['Kein Beil in den Hain. Das gilt auch für Gäste.', 'Ich habe Latein gelernt. Es hilft beim Fluchen.', 'Der Bernstein liegt am Strand. Man muss sich nur bücken.'],
    },
  },
  // ---------- Kęstutis: kündigt sich an und hält Wort ----------
  kestutis: {
    n: 'Kęstutis', kurz: 'Kęstutis', titel: 'Fürst', bei: 'Fürst von Trakai', seat: 'Trakai', beleg: 'v', rolle: 'Hielt fast vierzig Jahre lang die Westgrenze Litauens. Entkam 1361 aus der Marienburg, durch die Wand.',
    brief: '. Er kommt am Donnerstag und bittet, das Tor zu schließen.',
    lines: {
      greet: ['Kęstutis, von Trakai. Ich melde mich an, bevor ich komme. Das gehört sich so.', 'Ihr habt mein Wort, dass wir uns wiedersehen.'],
      taunt: ['In so einem Haus war ich schon einmal Gast. Gegangen bin ich durch die Wand.', 'Dicke Mauern. Von innen wirken sie noch dicker.', 'Eure Pferde sind groß. Meine sind schon wieder weg.'],
      attack: ['Ich komme Euch besuchen. Wie versprochen.', 'Geredet haben wir. Jetzt wird geritten.'],
      retreat: ['Dreht um. Sollen sie uns ruhig nachlaufen.', 'Für heute genug gesehen. Mein Bruder deckt den Weg.'],
      siege: ['Erst das Abendessen, dann die Belagerung.', 'Säße ich dort drin, Ihr bekämt sie nie. Ich sitze aber hier draußen.'],
      winning: ['Kommt heraus. Ihr habt mein Wort, und das gilt.', 'Das ging schneller als damals mit den Ziegeln.'],
      losing: ['Holz brennt. Das wissen wir länger als Ihr.', 'Wo bleibt mein Bruder? Er wollte doch von hinten kommen.'],
      killed: ['Diesmal ist die Wand zu dick.', 'Gebt mein Pferd meinem Sohn.'],
      victory: ['Zum Essen schicke ich Euch zwölf Schweine und eine magere Kuh. Mehr war nicht da.', 'Ihr dürft gehen. Durch die Tür, wenn Ihr mögt.'],
      gift: ['Nehmt. Es ist weniger, als ich wollte, und mehr, als Ihr erwartet.', 'Honig, Wachs, Felle. Der Wald war großzügig.'],
      plead: ['Ich habe Freunde bis Kiew. Heute brauche ich einen in der Nähe.', 'Schickt Reiter. Ich erwidere den Besuch.'],
      idle: ['Fünfzig Stuten, und jede weiß es besser.', 'Mein Bruder schweigt wieder. So plant er.', 'Der Fluss friert zu. Dann ist es nicht mehr weit zu Euch.'],
    },
  },
  // ---------- Jagiełło: fromm, mild, nie in Eile ----------
  jagiello: { // derselbe König wie in Kapitel 9, Bildnis und Eintrag in CAST kommen von dort (preussen/leute.js)
    n: 'Władysław Jagiełło', kurz: 'Jagiełło', titel: 'König', bei: 'König von Polen', seat: 'Krakau', beleg: 'v', rolle: 'König seit 1386. Hört die Messe zu Ende, auch wenn draußen schon die Heere stehen.',
    brief: '. Nach der Messe geht es weiter.',
    lines: {
      greet: ['Friede diesem Haus. Setzt Euch, ich trinke nur Wasser.', 'Władysław, König von Polen. Ich habe Zeit mitgebracht.'],
      taunt: ['Ihr wollt mir Schwerter schicken? Danke, zwei habe ich schon.', 'Es ist heiß heute. Steht Ihr gern in der Sonne?', 'Eure Leute sehen müde aus. Meine beten noch.'],
      attack: ['Die Messe ist zu Ende.', 'Bindet Stroh um den Arm, damit wir einander erkennen.'],
      retreat: ['Das Korn steht reif, und die Leute wollen heim.', 'Wir gehen. Verbindet auch die anderen.'],
      siege: ['Lasst sie sitzen. Die Sonne arbeitet für uns.', 'Jeden Morgen eine Messe, jeden Abend ein Feuer. Das kann dauern.'],
      winning: ['Langsam. Wer laufen will, den lasst laufen.', 'Der Adler steht auf Eurem Tor. Er steht dort gut.'],
      losing: ['Wo ist mein Vetter? Natürlich schon im Sattel.', 'Die Kasse ist leer, und das Feld wird es auch.'],
      killed: ['Nehmt mein Fähnchen herunter. Es soll keiner den Mut verlieren.', 'Lest zu Ende. Ich höre noch zu.'],
      victory: ['Begrabt sie mit Ehren. Alle.', 'Ihr behaltet Euer Recht und Eure Bräuche. Schreibt es auf.'],
      gift: ['Für Eure Küche. Fasten könnt Ihr später.', 'Wildbret aus meinem Forst. Gejagt wird bei uns früh.'],
      plead: ['Mein Aufgebot kommt. Es kommt nur langsam. Kommt Ihr schneller?', 'Ich habe viele Fahnen gerufen. Eure fehlt mir.'],
      idle: ['Heute früh sang eine Nachtigall. Ich bin aufgestanden, um sie zu hören.', 'Bitte keine Äpfel. Schon der Geruch.', 'Drei Boten warten draußen. Sie warten auch nach dem Gebet noch.'],
    },
  },
  // ---------- Niederhof: der Rat, die Kasse und die Zünfte ----------
  niederhof: {
    n: 'Reinhold Niederhof', kurz: 'Niederhof', titel: 'Bürgermeister', bei: 'Bürgermeister von Danzig', seat: 'Danzig', beleg: 'v', rolle: 'Einer der Bürgermeister, als die Stadt 1457 half, die Marienburg zu kaufen.',
    brief: '. Unten stehen vier Gegenstimmen.',
    lines: {
      greet: ['Niederhof, Bürgermeister. Der Rat lässt grüßen. Er hat darüber abgestimmt.', 'Danzig handelt mit jedem. Bringt uns bitte nicht davon ab.'],
      taunt: ['Was kostet Eure Burg? Ich frage nur, wir haben Übung darin.', 'Eure Söldner haben bei uns nach Arbeit gefragt.', 'Schöner Turm. Hat er schon einen Käufer?'],
      attack: ['Der Rat hat beschlossen. Gegen vier Stimmen, aber beschlossen.', 'Die Schiffskinder sind unterwegs. Zurückrufen hat keinen Zweck.'],
      retreat: ['Die Zünfte murren. Wir brechen ab.', 'Für heute wird es zu teuer.'],
      siege: ['Wir haben Schiffe, Ihr habt einen Keller. Warten wir es ab.', 'Jeder Tag kostet uns Geld. Euch kostet er Brot.'],
      winning: ['Bitte nichts anzünden. Das ist so gut wie bezahlt.', 'Die Schlüssel, wenn es keine Umstände macht.'],
      losing: ['Bringt die Kasse aufs Schiff!', 'Nicht den Kran! Alles, nur nicht den Kran!'],
      killed: ['Die Bücher gehen an den Rat.', 'Sagt den Zünften, sie bekommen ihre Sitzung.'],
      victory: ['Unterschrieben, gesiegelt, bezahlt. In dieser Reihenfolge.', 'Euer Tor bleibt offen. Für Waren.'],
      gift: ['Ein Rest aus der letzten Ladung. Gute Ware, krummes Fass.', 'Nehmt das Salz. Die Freundschaft rechnen wir später ab.'],
      plead: ['Der Rat bittet um Beistand. Einstimmig, und das will etwas heißen.', 'Schickt Leute. Die Rechnung schickt Ihr mir.'],
      idle: ['Der Hering ist da. Die ganze Stadt riecht nach Geld.', 'Drei Zünfte, vier Meinungen.', 'Der Kran hat heute zwei Mühlsteine gehoben und einen Ratsherrn.'],
    },
  },
};
export const LEITER_CAST = Object.fromEntries(Object.entries(LEITER).map(([id, l]) => [id, { n: l.n, kurz: l.kurz, rolle: l.rolle, beiname: l.bei, seat: l.seat }]));
export const LEITER_LINES = Object.fromEntries(Object.entries(LEITER).map(([id, l]) => [id, l.lines]));
