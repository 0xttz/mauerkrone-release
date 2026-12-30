// Wer spricht im Firngau, und was. Alle Saetze ohne Anrede nach Geschlecht, damit sie fuer Burgherr und Burgherrin passen.
//   CAST[id]          { n, kurz, rolle, bild } Sprecher der Geschichte; bild = Kennung fuer portrait(). Burgherren haben zusaetzlich beiname, seat
//   LINES[wer][anlass] = [Satz…]   Burgherren: greet taunt attack retreat siege winning losing killed victory gift plead idle
//                                  beraterin, burgwart: Kommentare zur Lage. Wann welcher Satz kommt, steht in js/sim/rat.js
//                                  Was nur in einer bestimmten Lage stimmt (Mauern, Rationen, Jahreszeit …), steht mit seiner Bedingung in lagewort.js
//   line(wer, anlass, r)           ein Satz; r = Zahl 0..1 (sonst Zufall). Fuer Burgherren und Berater
//   speaker(id)                    CAST-Eintrag, auch fuer 'spieler', nie leer
import { LEUTE } from './preussen/leute.js';
import { LEUTE_KAP1 } from './preussen/leute-kap1.js';
import { LEUTE_KAP3 } from './preussen/leute-kap3.js';
import { LEUTE_KAP2 } from './preussen/leute-kap2.js';
import { LEITER_CAST, LEITER_LINES } from './leiter.js';

const L = (n, kurz, rolle, o) => ({ n, kurz, rolle, ...o });
export const CAST = {
  // Leute auf deiner Burg
  beraterin: L('Mechthild Kerbholz', 'Mechthild', 'Schaffnerin auf Zinnwart. Kann lesen, rechnen und schweigen, meistens in dieser Reihenfolge.'),
  burgwart: L('Utz Riegel', 'Utz', 'Seit vierzig Jahren Burgwart. Weiß bei jedem Tor, wer auf welcher Seite warten muss.'),
  vater: L('Meister Korbinian', 'Korbinian', 'Maurermeister und dein Vater. Hat das halbe Firngau gebaut und wurde für ein Viertel bezahlt.'),
  // Leute im Firngau
  herzog: L('Herzog Ruprecht der Ferne', 'Herzog Ruprecht', 'Landesherr. Seine Briefe sieht man öfter als ihn.'),
  moench: L('Bruder Wendelin', 'Wendelin', 'Kellermeister von Seligenwang. Betet für alle und zählt den Käse selbst.'),
  raeuberin: L('Burga vom Dornhag', 'Burga', 'Räuberin mit Grundsätzen und einer Preisliste.'),
  kaufmann: L('Bartel Grosch', 'Bartel', 'Händler aus Marktbrugg. Hat alles vorrätig, nur keine Eile.'),
  wagenmeister: L('Der Wagenmeister', 'Wagenmeister', 'Der Junge aus der Wiege auf Zinnwart. Heute führt er die Wagen in Lodenried.'),
  // Burgherren
  meinloh: L('Meinloh von Lautenbruck', 'Meinloh', 'Ritter, Sänger und sein eigener größter Zuhörer.', { beiname: 'der Ruhmredige', seat: 'Lautenbruck' }),
  zwiesel: L('Hartnid und Hadmar von Zwieselburg', 'Hartnid und Hadmar', 'Zwei Brüder, eine Burg, keine gemeinsame Meinung.', { beiname: 'die Brüder', seat: 'Zwieselburg' }),
  ortlieb: L('Vogt Ortlieb von Kargenstein', 'Ortlieb', 'Zählt Zölle, Zinsen und zur Entspannung Nägel.', { beiname: 'der Zinszähler', seat: 'Kargenstein' }),
  hiltrud: L('Hiltrud von der Kohlstatt', 'Hiltrud', 'Herrin der Köhler. Wenig Worte, viel Rauch.', { beiname: 'die Kohlgräfin', seat: 'Kohlstatt' }),
  adelheid: L('Herrin Adelheid von Labenau', 'Adelheid', 'Füttert jeden, der bei Euch hungert.', { beiname: 'die Milde', seat: 'Labenau' }),
  richenza: L('Richenza Siederin', 'Richenza', 'Salzhändlerin. Reicher als der Adel und besser gelaunt.', { beiname: 'die Salzfrau', seat: 'Salzau' }),
  volkmar: L('Landvogt Volkmar von Lotrecht', 'Volkmar', 'Kennt jedes Gesetz und die meisten Ausnahmen, letztere mit Bedauern.', { beiname: 'der Buchstabe', seat: 'Lotrecht' }),
  gerwig: L('Herr Gerwig von Quaderau', 'Gerwig', 'Baut seit elf Jahren an derselben Mauer. Sie ist fast gerade.', { beiname: 'der Mauernarr', seat: 'Quaderau' }),
  eberwin: L('Bergmeister Eberwin von Erzwang', 'Eberwin', 'Wohnt lieber unter als über der Erde.', { beiname: 'der Klopfer', seat: 'Erzwang' }),
  irmhild: L('Gräfin Irmhild von Firnegg', 'Irmhild', 'Freundlich, still und sehr gut darin, auf Euch zu warten.', { beiname: 'die Geduldige', seat: 'Firnegg' }),
  // Anführer der Parteien im Gefecht
  ...LEITER_CAST,
  // Marienburg-Kampagne
  ...LEUTE, ...LEUTE_KAP1, ...LEUTE_KAP2, ...LEUTE_KAP3,
  // Du selbst
  spieler: L('Ihr', 'Ihr', 'Aus einem verarmten Haus des Firngauer Landadels.'), spielerin: L('Ihr', 'Ihr', 'Aus einem verarmten Haus des Firngauer Landadels.'),
};
for (const id in CAST) { CAST[id].id = id; CAST[id].bild ||= id; }
export const speaker = id => CAST[id] || CAST.beraterin;

export const LINES = {
  // ---------- Meinloh: reimt, spricht von sich in der dritten Person ----------
  meinloh: {
    greet: ['Herr Meinloh grüßt, Herr Meinloh lacht, hat Euch ein Lied von sich gebracht.', 'Wer reitet da so stolz vorbei? Herr Meinloh. Und der Fiedler: drei.', 'Ihr kennt ihn nicht? Das ist nicht schlimm. Bald kennt Ihr jeden Vers von ihm.', 'Vernehmt den Namen, merkt ihn gut: Herr Meinloh, groß an Haar und Mut.'],
    taunt: ['Herr Meinloh schrieb ein Lied auf Euch. Vier Zeilen nur, und alle weich.', 'Er hätte gern mit Euch gefochten, doch seine Locken sind geflochten.', 'Herr Meinloh gähnt, Herr Meinloh lacht. Das habt Ihr ganz allein gemacht.'],
    attack: ['Die Fehde ist hiermit erklärt! Herr Meinloh sattelt schon das Pferd.', 'Herr Meinloh reitet, Herr Meinloh ficht, und wer ihn kennt, vergisst ihn nicht.', 'Herr Meinloh zog den Handschuh aus und warf ihn Euch bis vor das Haus.'],
    retreat: ['Herr Meinloh kehrt nicht um aus Not. Er kehrt nur um. Zum Abendbrot.', 'Das war kein Rückzug, merkt Euch das! Herr Meinloh wird nur ungern nass.', 'Zurück, mein Heer, doch mit Figur! Von Flucht ist hier nicht eine Spur.'],
    siege: ['Sein Zelt steht hier im Abendrot, mit Wein und Laute, Speck und Brot.', 'Ergebt Euch gleich, sonst, auf sein Wort, fährt er mit Strophe zwanzig fort.', 'Er lagert hier. Es ist recht schön. Von oben könnt Ihr’s besser sehn.'],
    winning: ['Habt Ihr’s gesehen? Dieser Schwung! Herr Meinloh fühlt sich wieder jung.', 'Herr Meinloh siegt. Er siegt recht gern. Man sieht den Glanz des Helms von fern.', 'Nun sind wir da, nun sind wir drin. Wo stellt man hier die Pferde hin?'],
    losing: ['Das ist nicht höflich, ist nicht fein! Herr Meinloh sollte Sieger sein!', 'Wer hat die Kerle aufgestellt? Herr Meinloh hat sie nicht bestellt!', 'Die Fahnen ab, die Truhen zu! Und wer hat seinen zweiten Schuh?'],
    killed: ['Herr Meinloh fällt, jedoch mit Stil. Im Liede wird daraus nicht viel.', 'Schreibt auf: Er stand bis ganz zum Schluss. Und dass man es auch singen muss.', 'Herr Meinloh legt die Waffen ab. Das letzte Lied wird etwas knapp.'],
    victory: ['Nun singt das Tal von früh bis spat, was Meinloh hier geleistet hat.', 'Er hat gewonnen, Ihr verloren. So klingt’s am schönsten in den Ohren.', 'Er bleibt zum Essen, wenn’s beliebt, und hofft, dass es noch Braten gibt.'],
    gift: ['Herr Meinloh teilt, Herr Meinloh gibt. Und merkt sich, wer ihn dafür liebt.', 'Nehmt diese Fuhre, dankt ihm laut! Am besten, wenn das Volk zuschaut.', 'Ein Fass für Euch, ein Lied dabei. Das Fass ist voll. Das Lied ist frei.'],
    plead: ['Herr Meinloh steht, doch steht er schief. Drum schickt er Euch den kurzen Brief.', 'Er bittet nie. Er sagt es nur: Vom Beistand fehlt noch jede Spur.', 'Kommt schnell! Er hält sie noch in Schach. Das Tor gibt nämlich langsam nach.'],
    idle: ['Herr Meinloh übt den ganzen Tag. Es gibt sogar ein Pferd, das’s mag.', 'Was reimt sich bloß auf „Lautenbruck“? Herr Meinloh denkt. Er denkt mit Druck.', 'Der Helmbusch kommt vom Färber heim. Er ist jetzt grün. Es fehlt der Reim.'],
  },
  // ---------- Hartnid und Hadmar: fallen einander ins Wort ----------
  zwiesel: {
    greet: ['Wir grüßen Euch! – Ich grüße. Er nickt nur. – Ich habe zuerst genickt!', 'Hartnid von Zwieselburg. – Und Hadmar. – Das wollte ich gerade sagen. – Du hast Luft geholt.', 'Zwei Türme, eine Burg. – Meiner ist höher. – Deiner steht auf einem Stein.'],
    taunt: ['Das nennt Ihr eine Burg? – Er nennt seinen Turm auch Turm.', 'Wir sind zu zweit! – Meistens. – Immer! – Mittwochs nicht.', 'Euch besiegt schon einer von uns. – Ich. – Ich!'],
    attack: ['Im Morgengrauen! – Am Abend. – Im Morgengrauen, sagte ich!', 'Wir kommen! – Ich komme. Er sucht seinen Handschuh. – Den hast du an!', 'Zum Angriff! – Auf wen? – Auf die da! – Ach so. Ja. Auf die auch.'],
    retreat: ['Heim! – Endlich ein guter Einfall. – Es war meiner!', 'Wir sind nicht geflohen. – Du bist gerannt. – Vorausgeeilt!', 'Wo willst du hin? – Zum Essen. – Mitten in der Schlacht? – Da ist es noch warm.'],
    siege: ['Mein Zelt steht vorn. – Meines steht trocken.', 'Wir hungern sie aus. – Und was essen wir? – Du hast den Proviant! – Ich habe die Laute.', 'Wir warten, bis sie sich ergeben. – Oder bis wir uns einig sind. – Also auf sie.'],
    winning: ['Wir siegen! – Ich siege. Du bist dabei.', 'Vorwärts! – Rechts herum! – Das ist vorwärts! – Von dir aus!', 'Wir sind drin! – Ich war zuerst drin. – Du bist über mich gestolpert!'],
    losing: ['Sie sind im Hof! – In deinem oder in meinem?', 'Halt du das Tor! – Halt du es! Du hast es offen gelassen!', 'Vater hätte mich vorgeschickt. – Vater hätte zugesperrt.', 'Mein Bruder! – Ich bin noch da! – Jetzt erst recht, und diesmal ohne Streit!'],
    killed: ['Nun liegen wir da. – Ich liege. Du jammerst. – Mein Knie!', 'Wenigstens zusammen. – Rück ein Stück.', 'Wir ergeben uns. – Er ergibt sich. Ich schließe mich an.'],
    victory: ['Gewonnen! – Wer bekommt den Saal? – Wir losen. – Du schummelst.', 'Das war ich. – Das waren wir. – Schreibt: Er war in der Nähe.', 'Jetzt ziehen wir hier ein. – Jeder in einen Turm. – Und dazwischen eine Mauer.'],
    gift: ['Ein Geschenk. – Von mir. – Ich habe es verschnürt. – Das sieht man.', 'Nehmt das Korn. – Es ist sein Korn. – Eben darum.', 'Wir haben etwas übrig. – Seit wann? – Seit du schläfst.'],
    plead: ['Helft uns! – Mir zuerst. – Ich bin der Ältere! – Um eine halbe Stunde!', 'Wir brauchen Beistand. – Nur er. – Schau über die Mauer. – … Wir brauchen Beistand.', 'Schickt Truppen! – Zwei Haufen. Getrennte.'],
    idle: ['Wer hat die Leiter weggeräumt? – Welche? – Die, auf der ich stand.', 'Die Mauer im Hof bleibt. – Sie steht auf meiner Seite! – Dann streich sie auch.', 'Mutter hat geschrieben. – Wem? – Uns. – Dann lies du.', 'Heute haben wir noch nicht gestritten. – Doch. – Nein! – Jetzt.'],
  },
  // ---------- Ortlieb: Buchfuehrung ----------
  ortlieb: {
    greet: ['Ortlieb von Kargenstein. Begrüßung: kostenfrei. Bis morgen.', 'Neue Nachbarschaft. Ich lege ein Blatt an. Soll: Ihr. Haben: ich.', 'Achtzehn Pfennig Wegzoll, zwei für den Staub. Quittung folgt.', 'Ich habe Eure Leute gezählt. Es ging schnell.'],
    taunt: ['Ich würde Euch kaufen, aber dann müsste ich Euch unterhalten.', 'Euer Mut steht auf der falschen Seite des Blattes.', 'Ich habe Euch bewertet. Es passte auf einen Daumennagel.'],
    attack: ['Mahnung, dritte und letzte. Überbringer: bewaffnet.', 'Ich komme zur Pfändung. Haltet Vieh und Hausrat bereit, nach Größe geordnet.', 'Vorgang „Überfall“, Blatt eins. Beginn: gleich. Kosten: Eure.', 'Meine Söldner werden nach Tagen bezahlt. Ich bitte daher um zügige Niederlage.'],
    retreat: ['Verluste übersteigen Ertrag. Abmarsch. Der Rückweg wird Euch berechnet.', 'Abbruch. Die Rechnung geht nicht auf. Ich rechne nach.', 'Ich ziehe ab. Ihr dürft es Sieg nennen, ich nenne es Rundung.'],
    siege: ['Lagergeld je Nacht und Zelt: zu Euren Lasten.', 'Ich warte. Zinsen wachsen auch im Regen.', 'Zwölf Zelte, vierzig Decken, ein Kessel. Ich zähle täglich. Es fehlt ein Löffel.'],
    winning: ['Bitte nichts beschädigen, das gehört ab morgen mir.', 'Die Zahlen sind auf meiner Seite. Dort wohnen sie.', 'Bestandsaufnahme. Bitte stehen bleiben, sonst zähle ich Euch doppelt.'],
    losing: ['Das war nicht veranschlagt.', 'Halt! Für den Hof braucht Ihr eine Betretungsmarke!', 'Nicht die Truhe! Nehmt den Turm, der Turm ist gemietet!'],
    killed: ['Übertrag … auf das nächste Blatt …', 'Wer quittiert mir das?', 'Schlussrechnung. Unterm Strich: ich.'],
    victory: ['Blatt geschlossen. Es war mir ein Geschäft.', 'Ich übernehme Burg, Land und Vieh. Die Schulden behaltet Ihr.', 'Abgehakt.'],
    gift: ['Eine Gabe. Leihweise.', 'Anbei Getreide, zinslos. Fragt nicht, es fällt mir schwer.', 'Nehmt. Ich habe es unter „Verderb“ verbucht.'],
    plead: ['Ich bitte um Stundung. Und um Truppen. Vor allem um Truppen.', 'Kredit auf Beistand. Rückzahlung: eines Tages.', 'Helft mir, und ich streiche den Staub von der Rechnung.'],
    idle: ['Ich habe die Nägel im Nordtor gezählt. Einer zu viel. Ich gehe der Sache nach.', 'Habt Ihr noch das Siegelband vom letzten Brief? Ich hätte es gern zurück.', 'Ich zahle für Licht und sehe trotzdem nichts, was mir gefällt.'],
  },
  // ---------- Hiltrud: russige Sprichwoerter ----------
  hiltrud: {
    greet: ['Kohlstatt. Hiltrud. Mehr braucht Ihr nicht.', 'Der Wald sieht Euch. Ich auch.', 'Bleibt auf dem Weg. Im Wald wohnen meine Leute.'],
    taunt: ['Schöne Dächer. Stroh, oder?', 'Ein Meiler glüht drei Wochen, ehe man Rauch sieht. Ihr habt noch zwei.', 'Ihr schlaft fest. Meine Leute sagen das auch.'],
    attack: ['Riecht Ihr das? Das sind wir.', 'Heute wird es hell.', 'Stellt Wasser bereit. Ich sage es nur einmal.'],
    retreat: ['Glut hält länger als Flamme.', 'Genug. In den Wald. Kein Wort.', 'Rauch zieht ab. Rauch kommt wieder.'],
    siege: ['Wir haben Zeit und Holz.', 'Ihr sitzt drin. Wir sitzen warm.', 'Ein Ring aus Feuern. Zählt sie ruhig.'],
    winning: ['Trocken gebaut. Selber schuld.', 'Bald riecht es hier wie bei uns.', 'Meine Leute frieren heute nicht.'],
    losing: ['Mich, wenn es sein muss. Nicht den Wald.', 'Nasses Holz. Das musste so kommen.', 'Kinder und Alte zum Meiler! Die Übrigen zu mir!'],
    killed: ['Asche ist auch Boden.', 'Der Wald steht noch. Dann ist es gut.', 'Schaut nach dem dritten Meiler. Der war noch nicht fertig.'],
    victory: ['Hier wächst in zehn Jahren Birke.', 'Fertig. Wir gehen heim.', 'Kohle macht keinen Lärm. Merkt Euch das.'],
    gift: ['Holz. Trocken. Für Eure Leute, nicht für Euch.', 'Wer teilt, friert halb so viel.', 'Nehmt. Fragt nicht. Dankt nicht.'],
    plead: ['Allein brennt kein Feuer. Kommt.', 'Ich bitte nicht. Ich sage, wo es brennt.', 'Drei Rauchzeichen. Ihr seht sie. Also.'],
    idle: ['Der Specht klopft. Morgen Regen.', 'Ruß geht nicht ab. Man gewöhnt sich.', 'Hundert Buchen gepflanzt. Eine gefällt. So geht das.', 'Wer viel redet, hat feuchtes Holz.'],
  },
  // ---------- Adelheid: muetterlich enttaeuscht ----------
  adelheid: {
    greet: ['Da seid Ihr ja. Habt Ihr auch gegessen?', 'Adelheid von Labenau. Kommt herein, Ihr seht müde aus. Eure Leute übrigens auch.', 'Ich freue mich so, dass dort oben wieder jemand wohnt. Es zieht, nicht wahr?'],
    taunt: ['Ich bin nicht böse. Ich hatte nur mehr von Euch erwartet.', 'Ich sage ja nichts. Ich sage nur, dass ich nichts sage.', 'Ihr seht müde aus. Auch von hier drüben.'],
    attack: ['Ich tue das wirklich nicht gern. Zieht Euch warm an.', 'Wir kommen vorbei. Mit Suppe. Und mit allen.', 'Es ist zu Eurem Besten. Das sagt man so, aber diesmal stimmt es.', 'Macht bitte auf. Es wäre schade um die schöne Tür.'],
    retreat: ['Kommt, Kinder, nach Hause. Die wollen heute nicht.', 'Nein, nein, ist schon gut. Ich bin nur enttäuscht.', 'Verbindet die Verletzten. Ja, auch die von drüben.'],
    siege: ['Wir bleiben einfach hier, bis Ihr vernünftig werdet.', 'Riecht Ihr die Suppe? Sie reicht auch für Euch.', 'Habt Ihr da drin genug Decken? Ich frage nur.'],
    winning: ['Seht Ihr, so schlimm ist es gar nicht.', 'Vorsicht auf der Treppe. Alle, bitte. Auch Ihr.', 'Eure Leute helfen uns schon beim Tragen. Nehmt es ihnen nicht übel.'],
    losing: ['Das Hospital bleibt offen. Für beide Seiten.', 'Nicht so grob, dort drüben liegen Kranke!', 'Ich hätte Euch doch etwas abgegeben. Ihr hättet nur fragen müssen.'],
    killed: ['Kümmert Euch um die Leute. Der kleine Veit mag keinen Kohl.', 'Nun gut. Aber Ihr lüftet hier jeden Tag.', 'Nicht weinen. Einer muss die Suppe umrühren.'],
    victory: ['So. Und jetzt wird erst einmal gegessen.', 'Ihr dürft bleiben. Im Gesindehaus ist noch ein Bett frei.', 'Ich habe es Euch ja gesagt. Aber das sage ich nicht.'],
    gift: ['Ich habe zu viel gekocht. Für dreihundert Leute.', 'Nehmt das Brot. Und nehmt Euch Zeit beim Essen.', 'Eine Kleinigkeit. Ihr habt so blass über die Mauer geschaut.'],
    plead: ['Ich bitte selten. Meistens bittet man mich. Kommt Ihr bitte?', 'Sie zertreten die Beete. Könntet Ihr einmal herüberschauen?', 'Es geht nicht um mich. Es geht um sechzig Betten.'],
    idle: ['Der Rosmarin steht gut. Ich schicke Euch einen Ableger. Gießen müsst Ihr selbst.', 'Heute haben zwölf Leute Danke gesagt. Einer hat es gemeint. Das reicht.', 'Ihr meldet Euch so selten.'],
  },
  // ---------- Richenza: freundliche Vertragssprache mit Haken ----------
  richenza: {
    greet: ['Richenza Siederin. Kein Titel, nur Ware. Das spart uns beiden die Verbeugung.', 'Ein guter Vertrag. Lest ruhig auch die Rückseite.', 'Nachbarschaft ist auch nur ein Vertrag, den noch niemand gelesen hat.'],
    taunt: ['Ich habe Eure Fehde mitbezahlt. Auf beiden Seiten.', 'Ihr esst Euer Fleisch ungesalzen? Wie mutig.', 'Eure Burg steht bei mir unter „Restbestand“.', 'Ihr habt unterschrieben. Ihr erinnert Euch nur noch nicht.'],
    attack: ['Hiermit nehme ich mein verbrieftes Recht wahr, bei Euch einzufallen. Absatz sieben.', 'Meine Armbrustschützen sind gemietet. Ich möchte sie ungern unbenutzt zurückgeben.', 'Ihr hättet Frieden haben können. Er war sogar im Preis gesenkt.', 'Betrachtet es als Kündigung.'],
    retreat: ['Ich nehme mein Angebot zurück. Vorläufig.', 'Die Miete läuft ab. Alle nach Hause, bitte pünktlich.', 'Ein Fehlgriff. Kommt vor. Ich schreibe ihn jemand anderem auf.'],
    siege: ['Ab heute bekommt Ihr kein Salz mehr. Und auch sonst nichts. Und auch von sonst niemandem.', 'Ich lagere hier zu günstigen Bedingungen.', 'Jeder Tag hier kostet Euch mehr als mich. Das habe ich vorher geprüft.'],
    winning: ['Da wären wir. Wo bewahrt Ihr die Verträge auf?', 'Keine Eile. Der Preis ist jetzt ohnehin ein anderer.', 'Beide Seiten gewinnen. Meine etwas mehr.'],
    losing: ['Verhandeln wir. Ich habe eine Feder, Ihr habt alles andere.', 'Das verstößt gegen alles, was ich je unterschrieben habe!', 'Wartet. Was zahlt man Euch? Ich zahle das Doppelte. Nein? Das Dreifache?'],
    killed: ['Siehe … Rückseite …', 'Jeder Vertrag endet. Das steht in jedem drin. Ganz unten.', 'Gut. Dann gehört Euch jetzt auch alles Kleingeschriebene.'],
    victory: ['Abgeschlossen, besiegelt, eingesalzen.', 'Ich behalte Euch in guter Erinnerung. Und Eure Lagerhäuser.', 'Nehmt es nicht persönlich. Ich tue es auch nicht.'],
    gift: ['Ein Geschenk. Nein, wirklich. Nein, keine Rückseite.', 'Die ersten Fuhren sind frei. Die nächste bestellt Ihr dann schon.', 'Ich lege in Euch etwas an. Enttäuscht mich nicht, ich führe Buch.'],
    plead: ['Mein Angebot: Ihr kommt sofort, und ich frage nicht, was es kostet.', 'Ich bitte um Lieferung von Truppen. Dringend. Bar bezahlt.', 'Wenn ich falle, kostet das Salz morgen das Fünffache. Überlegt es Euch.'],
    idle: ['Salz wird teurer. Fragt nicht, woher ich das weiß. Ich lege es fest.', 'Heute nur drei Verträge. Ein ruhiger Tag.', 'Der Adel hat Ahnen. Ich habe Außenstände.'],
  },
  // ---------- Volkmar: Punkt fuer Punkt ----------
  volkmar: {
    greet: ['Erstens: Ich grüße Euch. Zweitens: Ich beobachte Euch. Drittens: siehe zweitens.', 'Punkt eins, Eure Burg steht. Punkt zwei, sie steht zu weit links. Punkt drei, wir sprechen uns.', 'Nachbarn brauchen Regeln. Ich habe welche mitgebracht. Es sind vierhundertzwölf.'],
    taunt: ['Ich führe eine Liste über Euch. Sie hat jetzt einen Einband.', 'Erstens: Ich habe die Grenzsteine gezählt. Zweitens: Es ist einer zu viel. Drittens: Er steht bei mir.', 'Punkt eins: Ich bin im Recht. Punkt zwei: siehe Punkt eins.'],
    attack: ['Erstens: Ihr habt gefehlt. Zweitens: Ihr wusstet es. Drittens: Ich komme.', 'Fehde, ordnungsgemäß angesagt, besiegelt und verlesen. Wir marschieren in Zweierreihen.', 'Artikel eins: Der Angriff beginnt pünktlich. Artikel zwei: jetzt.'],
    retreat: ['Vertagt.', 'Erstens ziehen wir ab. Zweitens geordnet. Drittens: Wer ist da gerannt?', 'Der Angriff war nicht formgerecht. Er wird wiederholt.'],
    siege: ['Das Lager steht im rechten Winkel. So weit bin ich zufrieden.', 'Ihr habt Frist bis morgen. Morgen verlängere ich sie. Übermorgen nicht.', 'Punkt eins, Umstellung. Punkt zwei, Geduld. Punkt drei, Unterschrift.'],
    winning: ['Bitte schreibt mit: Widerstand zwecklos, Handschrift leserlich.', 'Ordnung kehrt ein. Füße abtreten.', 'Erstens: Wir sind drin. Zweitens: Bitte hintereinander, nicht nebeneinander.'],
    losing: ['Einspruch!', 'Ihr stürmt auf der falschen Seite! Dafür gibt es ein Tor!', 'Artikel vierzig! Artikel vierzig! Liest hier denn niemand?'],
    killed: ['Erstens … zweitens … Schluss.', 'Das Urteil ist rechtens. Leider.', 'Ich gebe es zu Protokoll. Punkt.'],
    victory: ['Der Fall ist geschlossen. Die Fenster bitte auch.', 'Erstens: verloren. Zweitens: Ihr. Drittens: Ihr hättet Artikel eins lesen sollen.', 'Das Recht hat gesiegt. Es war in der Überzahl.'],
    gift: ['Zuwendung nach Artikel zwölf. Sie verpflichtet zu nichts. Das habe ich geprüft.', 'Erstens: für Euch. Zweitens: gern. Drittens: Bitte den Empfang bestätigen.', 'Überschuss ist unordentlich. Nehmt Ihr ihn.'],
    plead: ['Ich beantrage Beistand. Formlos. Ihr seht, wie ernst es ist.', 'Erstens: Hilfe. Zweitens: siehe erstens.', 'Die Vorschrift sieht keine Niederlage vor. Bitte helft, die Vorschrift einzuhalten.'],
    idle: ['Ich habe den Hof fegen lassen. Dann den Besen.', 'Vogt Ortlieb erhebt Zoll auf Nebel. Ich sammle Beweise. Nebel ist schwierig.', 'Heute nichts vorgefallen. Drei Seiten.'],
  },
  // ---------- Gerwig: beurteilt Mauerwerk ----------
  gerwig: {
    greet: ['Gerwig von Quaderau. Ist das Kalkstein? Ist das Euer Ernst?', 'Ihr seid vom Fach, höre ich. Das werden wir sehen.', 'Gerwig. Vom Bau. Ich wollte nur fragen, ob das so bleiben soll.'],
    taunt: ['Ich habe Eure Hauptburg vermessen. Vom Hügel aus. Ich musste mich danach setzen.', 'Ihr baut, als käme morgen Besuch. Nun ja.', 'Ich würde Euch einen Maurer empfehlen. Aber ich mag den Mann.'],
    attack: ['Ich reiße das jetzt ab. Fachlich geboten.', 'Ich komme als Mann vom Bau.', 'Die Wagen sind beladen: Seile, Balken, sechzig Steine. Nur Mörtel habe ich keinen dabei.'],
    retreat: ['Halt, zurück! In meiner Nordwand ist ein Riss!', 'Genug geprüft. Ihr bekommt es schriftlich.', 'Abbruch des Abbruchs. Wir kommen wieder, wenn das Holz trocken ist.'],
    siege: ['Selbst mein Zelt hat Eckquader. Man hat ja Ansprüche.', 'Ich habe das Lager eingemessen. Das Küchenzelt steht einen Fuß zu weit links. Ich schlafe schlecht.', 'Nehmt Euch Zeit. Ein guter Abriss will vorbereitet sein.'],
    winning: ['Drinnen. Von hier sieht man es noch deutlicher.', 'So fällt nur, was schief stand.', 'Vorsicht, Stufe. Die ist auch nicht gerade.'],
    losing: ['Nicht an den Schlussstein! Nicht an den Schlussstein!', 'Kratzt mir nicht die Bossen ab!', 'Meine Mauer hält. Was macht Ihr dann hier drinnen?'],
    killed: ['Nehmt den Kalk vom Nordhang. Nicht den billigen.', 'Wenigstens … steht sie noch.', 'Und keinen Gedenkstein aus Tuff, hört Ihr?'],
    victory: ['Ich lasse den Turm stehen. Als Warnung für Lehrlinge.', 'Abriss beendet. Der Neubau wird teuer, aber gerade.', 'Das Fundament war gar nicht übel. Ich sage es ungern.'],
    gift: ['Behauene Blöcke. Ich konnte nicht länger zusehen.', 'Von meinem Zweitbesten. Das ist eine Ehre.', 'Nehmt den guten Stein. Und mauert ihn gerade, um Himmels willen.'],
    plead: ['Ich bitte ungern. Aber die Fugen sind noch feucht, und da draußen wird gedrängelt.', 'Meine Mauer ist vollkommen. Leider sehen sie das nicht ein.', 'Helft mir. Ihr dürft Euch dafür die Baurisse ansehen. Kurz.'],
    idle: ['Nur noch drei Lagen. Das sage ich seit elf Jahren.', 'Meine Frau sagt, es regnet herein. Ich sage: Aber sieh dir die Schildmauer an.', 'Habt Ihr je eine Fuge gesehen und gedacht: Ja?'],
  },
  // ---------- Eberwin: murmelt und klopft ----------
  eberwin: {
    greet: ['… Eberwin. Ich bin der unter Euch.', 'Hell hier oben. Macht Ihr das absichtlich?', 'Guter Fels, auf dem Ihr sitzt. Bisher.'],
    taunt: ['Hört Ihr etwas? Nein? Gut.', 'Euer Keller ist feucht. Woher ich das weiß? Hm.', 'Klopf. Klopf. … Falsche Wand. Weiter rechts.'],
    attack: ['Setzt Euch hin. Es wackelt gleich.', 'Wir sind fast da. Ihr müsst nichts aufmachen.', 'Drei Schläge, dann Pause. In der Pause würde ich gehen.', 'Schicht fängt an. Unten wie oben.'],
    retreat: ['Wir gehen. Ihr werdet nicht merken, wohin.', 'Schicht ist um.', 'Die Lampen gehen aus. Morgen ist auch noch Nacht.'],
    siege: ['Wir lagern hier. Das Zelt ist nur der Deckel.', 'Stellt eine Schüssel Wasser auf den Boden. Wenn sie zittert, grüße ich.', 'Geduld. Fels hat auch welche.'],
    winning: ['Da ist sie ja, die Luft.', 'Durch.', 'Ein Loch ist nur ein Tor, das keiner bestellt hat.'],
    losing: ['Zu viel Licht. Macht die Klappe zu!', 'Alle nach unten! Weiter unten!', 'Nicht stützen heißt stürzen. Habe ich es nicht gesagt? Ich habe es gemurmelt.'],
    killed: ['Klopf … klopf …', 'Lasst die Lampe an. Für die Nachtschicht.', 'Hm. So sieht das also von oben aus.'],
    victory: ['Oben gehört jetzt auch uns.', 'Alles unten. So gehört sich das.', 'Stille. Schön.'],
    gift: ['Erz. Lag im Weg.', 'Ein Karren Erz. Oben gefahren. Ausnahmsweise.', 'Für Euch. Gerwig sagt Ihr nichts.'],
    plead: ['Über mir laufen welche. Viele. Meine sind es nicht.', 'Klopf klopf klopf. Kurz, kurz, kurz. Das heißt: Kommt.', 'Ich bitte. Laut sogar.'],
    idle: ['Hm. War das der Berg oder Ihr?', 'Gestern die Sonne gesehen. Wird überschätzt.', 'Der Berg redet. Ihr redet nur.'],
  },
  // ---------- Irmhild: ruhige Saetze ueber das Wetter ----------
  irmhild: {
    greet: ['Ein milder Tag. Genießt ihn. Ich tue es auch.', 'Irmhild von Firnegg. Von hier oben sieht man Euer Licht. Es brennt recht spät.', 'Ich schicke Euch Decken. Der Winter fragt nicht, wer neu ist.'],
    taunt: ['Der Schnee hat es nicht eilig. Ich auch nicht.', 'Ich habe heute an Euch gedacht. Es war kein eiliger Gedanke.', 'Geduld hat einen Vorteil: Niemand bemerkt sie.'],
    attack: ['Es wird kälter bei Euch. Ich bringe es mit.', 'Ich mache mich auf den Weg. Langsam. Ihr hört mich erst, wenn es still ist.', 'Ihr habt lange auf mich gewartet. Ihr wusstet es nur nicht.'],
    retreat: ['Auch der Schnee geht. Und auch er kommt zurück.', 'Nein, ich bin nicht verärgert. Ich bin nur noch nicht fertig.', 'Ich gehe wieder. Den Weg kenne ich jetzt.'],
    siege: ['Nehmt Euch Zeit. Ich habe meine mitgebracht.', 'Ich sticke an einem Tuch. Es zeigt Eure Burg. Bisher ist viel Weiß darauf.', 'Wir haben Holz für zwölf Wochen. Und Ihr?'],
    winning: ['Es wird ganz still bei Euch. Das ist schön.', 'Eis hält lange. Dann hält es nicht mehr.', 'Ihr müsst nicht aufmachen. Es ist schon offen.'],
    losing: ['Auch Lawinen beginnen mit einem Schneeball. Gut geworfen.', 'Schließt die Läden. Das zieht vorüber.', 'Das war nicht der Winter, den ich meinte.'],
    killed: ['Frühling. Nun gut.', 'So schmilzt es also. Ich hatte mich immer gefragt.', 'Deckt die Rosen zu, ehe es friert.'],
    victory: ['Ihr wart ein schöner, kurzer Sommer.', 'Geduld ist keine Tugend. Sie ist ein Vorsprung.', 'Ihr könnt jetzt aufhören zu warten.'],
    gift: ['Decken, Kerzen und ein Rat: Zählt das Korn. Zählt es noch einmal.', 'Nehmt es. Im Winter gebe ich immer gern.', 'Für kalte Tage. Es kommen welche. Es kommen immer welche.'],
    plead: ['Schickt jemanden. Bald. Dieses Wort benutze ich sonst nie.', 'Der Schnee reicht mir diesmal bis ans Tor. Es ist kein Schnee.', 'Kommt, solange der Weg offen ist.'],
    idle: ['Nordwind. Er bleibt drei Tage.', 'Die Krähen sitzen tief. Ich habe ihnen etwas hinausgelegt.', 'Ich habe heute aus dem Fenster gesehen. Den ganzen Tag. Es war ein guter Tag.'],
  },

  // ---------- Mechthild Kerbholz: Wirtschaft und Volk ----------
  beraterin: {
    greet: ['Ich habe gezählt, was da ist. Setzt Euch lieber hin.', 'Guten Morgen. Das Dach hält, die Leute auch. Fangen wir an.', 'Feder, Tinte, Kerbholz. Mehr braucht es nicht. Holz wäre allerdings gut.'],
    holz: ['Das Holz geht aus. Ohne Holz bauen wir nur noch Luftschlösser.', 'Noch ein Holzfäller, bitte. Die Leute verfeuern sonst die Bänke.', 'Holz: fast keins. Bäume: genug. Da fehlt nur jemand mit einer Axt.'],
    stein: ['Kein Stein mehr. Euer Vater würde jetzt sehr leise den Kopf schütteln.', 'Ein Steinbruch und ein Ochse, dann reden wir wieder über Mauern.', 'Stein kann man auch kaufen. Man weint nur mehr dabei.'],
    hunger: ['Der Speicher ist leer. Satte Leute nörgeln, hungrige gehen.', 'Heute gab es Suppe aus dem, was gestern Suppe war. Wir brauchen Essen, sofort.', 'Kauft Brot auf dem Markt. Teuer ist besser als leer.'],
    knapp: ['Die Vorräte reichen keine drei Wochen. Ich habe zweimal gezählt. Es wurde nicht mehr.', 'Noch ein Garten oder ein Fischer, sonst wird das Tischgebet länger als das Essen.', 'Drei Wochen Vorrat. Das klingt nach viel, bis man die dritte erreicht.'],
    herbst: ['Der Winter kommt. Er kommt jedes Jahr, und jedes Jahr sind alle überrascht.', 'Es ist Herbst. Was jetzt nicht im Speicher liegt, liegt im Februar auch nicht dort.', 'Zählt mit mir: Köpfe, Wochen, Säcke. Und dann baut noch ein Feld.'],
    stimmung: ['Die Leute grüßen nicht mehr. Schaut auf die Gründe, sie stehen alle da.', 'Senkt die Abgaben oder hebt die Krüge. Eines von beiden, bitte bald.', 'Es wird gepackt. Erst die Löffel, dann die Kinder. Wir sollten handeln.'],
    abgaben: ['Die Abgaben drücken. Ich nehme sie ein, ich sehe die Gesichter dazu.', 'Eine Stufe weniger Abgaben, und man grüßt mich wieder. Das wäre neu.', 'Die Truhe wird voller, die Gassen werden leiser. Mit Bier ließe sich beides haben.'],
    strenge: ['Das Regiment ist streng. Die Leute arbeiten schneller und reden langsamer mit uns.', 'Stellt das Regiment eine Stufe milder. Die Arbeit läuft nicht weg, die Leute schon.'],
    rationen: ['Halbe Teller, halbe Laune. Die Rechnung geht leider auf.', 'Der Speicher gibt mehr her, als auf den Tellern liegt. Das wissen die Leute auch.', 'Teilt wieder ganze Rationen aus. Gespart haben wir jetzt genug, vor allem an Freunden.'],
    bier: ['Hopfen, Brauhaus, Wirtshaus. In dieser Reihenfolge, sonst sitzen alle da und schauen auf leere Krüge.', 'Satt sind sie, aber nüchtern. Ein Wirtshaus mit vollem Fass wirkt Wunder, sogar bei mir.', 'Was der Laune fehlt, ist Bier. Das hat mir niemand gesagt, das haben mir alle gesagt.'],
    eintopf: ['Jeden Tag dasselbe auf dem Teller. Die Leute haben angefangen, ihm Namen zu geben.', 'Noch eine Speise mehr, und der Koch müsste etwas Neues lernen. Das täte beiden Seiten gut.', 'Drei verschiedene Sachen auf dem Tisch, und niemand redet mehr über die Abgaben.'],
    segen: ['Die Leute hätten gern wieder einmal einen Segen. Meiner zählt nicht, ich habe gefragt.', 'Eine Kapelle mitten zwischen die Häuser, bitte. Weit läuft hier niemand für sein Seelenheil.'],
    zierrat: ['Ein Rosengarten hat keinen Nutzen. Genau deshalb hilft er.', 'Etwas Hübsches am Wegesrand, und die Leute schauen dorthin statt zu mir.'],
    kirche: ['Das Volk wünscht sich eine Kirche. Es hat sehr höflich gefragt, dreimal.', 'Sonntags passt nur noch die halbe Gemeinde in die Kapelle. Die andere Hälfte singt draußen, und lauter.'],
    muenster: ['Die Kirche platzt aus den Nähten. Man spricht von einem Münster, und zwar laut.', 'Eine große Stadt will einen hohen Turm. Es ist nicht vernünftig, aber es ist so.'],
    trauer: ['Das Dorf trauert. Dagegen helfen nur Zeit und eine Mauer, die hält.', 'Heute ist es still. Lasst ihnen ein paar Wochen.'],
    froh: ['Es wird gesungen. Falsch, aber freiwillig. Ein gutes Zeichen.', 'Die Leute sind zufrieden. Man könnte die Abgaben ein wenig … ich sage ja nur.', 'Heute hat mich jemand angelächelt. Ich habe nachgesehen, ob etwas fehlt. Es fehlte nichts.'],
    betten: ['Kein Bett mehr frei. Neue Leute kommen erst, wenn neue Häuser stehen.', 'In der Halle schlafen jetzt acht Leute und ein Schaf. Wir brauchen Häuser.', 'Baut Wohnhäuser. Ich teile mein Zimmer bereits mit dem Kerzenvorrat.'],
    leute: ['Am Burgfeuer sitzt niemand mehr. Wer soll das alles machen?', 'Alle haben Arbeit. Das klingt schön, heißt aber: Der nächste Betrieb steht leer.', 'Uns fehlen Hände. Häuser und gute Laune bringen neue.'],
    gold: ['In der Kasse liegen ein paar Münzen und ein Knopf.', 'Ohne Gold keine Söldner, ohne Abgaben kein Gold. Ich lasse das so stehen.', 'Wir sind arm. Ehrlich arm, das ist die teuerste Art.'],
    reich: ['Die Truhe geht nicht mehr zu. Gebt etwas aus, ehe Vogt Ortlieb davon träumt.', 'So viel Gold macht mich nervös. Mauern sind auch eine Art Sparstrumpf.', 'Wir könnten ein Fest geben. Oder einen Turm bauen. Oder beides, nacheinander.'],
    voll: ['Der Lagerplatz ist voll. Kuno steht mit der Fuhre davor und schaut mich an.', 'Kein Platz mehr. Verkaufen oder anbauen, beides ist mir recht.', 'Wir haben zu viel. Dass ich diesen Satz einmal sage.'],
    speicher: ['Der Kornspeicher ist voll. Teilt reichlicher aus, das hebt die Laune.', 'Es passt kein Apfel mehr hinein. Ein zweiter Speicher oder doppelte Teller.'],
    unrat: ['Es riecht. Ein Grubenräumer wäre jetzt sehr beliebt, wenigstens beruflich.', 'Die Gassen sehen aus wie nach einem Fest. Es gab aber keins.', 'Unrat lockt Ratten. Ratten locken Fieber. Fieber lockt niemanden.'],
    ratten: ['Ratten im Speicher. Eine hat mich gegrüßt.', 'Wir brauchen die Rattenfängerin. Ihre Dackel arbeiten für Käserinde.', 'Die Ratten essen inzwischen besser als der Burgwart.'],
    dieb: ['Drei Löffel fehlen. Und der Schrank dazu. Zeit für eine Wachstube.', 'Hier gehen Leute um, die zählen genauso gut wie ich, nur in die andere Richtung.', 'Ein Gericht und ein Pranger, dann hat das Stehlen wieder feste Zeiten.'],
    fieber: ['Das Fieber geht um. Holt eine Heilerin, ehe ich Tee koche. Mein Tee hilft niemandem.', 'Die Kranken brauchen Pflege, die Gesunden brauchen weniger Unrat.', 'Eine Heilerin, bitte. Bruder Wendelin hat nur für alle gebetet.'],
    feuer: ['Es brennt! Eimer, Wasser, Brunnen, in dieser Reihenfolge!', 'Feuer! Und der nächste Brunnen ist … wir haben doch einen Brunnen?', 'Holzhäuser brennen gern gemeinsam. Baut Brunnen dazwischen.'],
    ehre: ['Eure Ehre reicht für den nächsten Rang. Ich habe die Urkunde schon vorgeschrieben.', 'Ein neuer Titel liegt bereit. Er muss nur noch abgeholt werden.', 'Ihr dürft aufsteigen. Zieht Euch dafür etwas anderes an.'],
    fest: ['Die Hofküche ist voll, die Gäste sind hungrig. Wann feiern wir?', 'Honig, Wild und Wein warten. Ein Festmahl bringt Ehre und Kopfschmerzen, beides verdient.'],
    weiler: ['Dort drüben liegt ein Weiler ohne Schutzherrn. Ein paar Leute auf den Dorfplatz genügen.', 'Freie Dörfer liefern gern. Man muss nur einmal freundlich mit Spießen vorbeischauen.'],
    markt: ['Ein Markt, und wir könnten verkaufen, was wir haben, und kaufen, was wir brauchen. Revolutionär, ich weiß.', 'Ohne Markt sitzen wir auf unserem Holz. Wörtlich.'],
    idle: ['Alles ruhig. Ich schreibe das auf, es glaubt mir sonst keiner.', 'Der Burgwart behauptet, sein Knie spüre Regen. Mein Knie spürt den Burgwart.', 'Ich habe die Äpfel nach Größe sortiert. Niemand hat mich darum gebeten.', 'Der Herzog hat wieder geschrieben. Er lobt mich darin. Der Mann hat Geschmack.', 'Kuno hat heute zwei Fuhren mehr gezogen. Ich habe ihm einen Apfel gebucht.'],
    victory: ['Gewonnen. Ich trage es ein, mit der guten Tinte.', 'Das hätten wir. Und jetzt fegt bitte jemand den Hof.'],
    losing: ['Noch ist nicht alles verloren. Ich habe nachgezählt.', 'Es sieht schlecht aus. Aber das tat Zinnwart am ersten Tag auch.'],
  },
  // ---------- Utz Riegel: Mauern und Kampf ----------
  burgwart: {
    greet: ['Utz Riegel, Burgwart. Das Tor ist zu. Also, wenn wir eines hätten.', 'Alles ruhig auf der Mauer. Zumindest auf dem Stück, das steht.'],
    offen: ['Die Mauer hat eine Lücke. Man kommt bequem herein. Ich habe es probiert.', 'Vorne ein Tor, hinten eine Wiese. So wird das nichts mit der Belagerung.', 'Schließt den Ring. Bis dahin bewache ich vor allem die Aussicht.'],
    mauerlos: ['Keine Mauer, kein Tor. Ich bin genau genommen Wiesenwart.', 'Feinde gibt es genug, Mauern keine. Das Verhältnis gefällt mir nicht.'],
    truppen: ['Ich habe das Tor im Griff, die übrige Welt nicht. Wir brauchen Leute.', 'Eine Handvoll Bogenschützen auf der Mauer, und ich schlafe wieder.', 'Wir haben mehr Hühner als Wachen. Die Hühner wissen das.'],
    treppe: ['Schöne Mauer. Und wie kommen wir hinauf? Ich frage für mein Knie.', 'Es fehlt eine Treppe. Oder ein Turm. Oder sehr lange Beine.'],
    welle: ['Staub auf der Straße. Staub kommt nicht von allein.', 'Fremde Banner! Schützen auf die Mauer, Spieße hinters Tor!', 'Da kommen welche. Sie winken nicht.'],
    attack: ['Sie sind da! Tor zu, Köpfe runter, Schützen los!', 'Angriff! Alle auf ihre Plätze! Ja, auch du, Veit!', 'Sie greifen an. Ich habe ihnen gesagt, wir hätten geschlossen.'],
    mauer: ['Die Mauer ist durch! Spieße in die Lücke!', 'Da ist jetzt ein Loch. Stellt jemanden hinein, am besten mehrere.'],
    tor: ['Sie haben mein Tor! Vierzig Jahre, und dann das!', 'Das Torhaus ist verloren. Holt es zurück, da liegt mein Mittagessen.'],
    abgewehrt: ['Sie laufen. Lasst sie laufen, dann erzählen sie es weiter.', 'Abgewehrt. Mein Knie sagt, sie kommen wieder. Es irrt sich selten.', 'Gut gehalten. Jetzt flicken, was wackelt, und Pfeile einsammeln.'],
    gegenzug: ['Die haben sich an uns die Zähne ausgebissen. Jetzt steht deren Burg halb leer.', 'Wenn wir je zurückgehen wollten, dann heute.'],
    fern: ['Es heißt, Ihr seid verwundet. Kommt heim, wir haben nur eine Herrschaft!', 'Umkehren, bitte. Eine Herrschaft mit Löchern hält nicht dicht.'],
    verletzt: ['Zurück hinter die Mauer mit Euch! Wir haben nur eine Herrschaft!', 'Ihr blutet auf mein Pflaster. Bitte hineingehen.'],
    idle: ['Seit heute früh: zwei Kühe, ein Händler, kein Feind. Die Kühe waren verdächtig.', 'Das Tor quietscht. Ich öle es nicht. So höre ich, wer kommt.', 'Mein Vater war Burgwart, mein Großvater auch. Wir sind eine Familie mit Durchzug.', 'Nachts hört man den Fluss. Und den Koch.'],
  },
};
Object.assign(LINES, LEITER_LINES);
export const LORD_KEYS = ['greet', 'taunt', 'attack', 'retreat', 'siege', 'winning', 'losing', 'killed', 'victory', 'gift', 'plead', 'idle'];
export const line = (who, key, r = Math.random()) => { const a = LINES[who]?.[key]; return a?.length ? a[Math.min(a.length - 1, Math.floor(r * a.length))] : ''; };
