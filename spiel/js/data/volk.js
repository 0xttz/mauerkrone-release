// Was die Leute im Dorf sagen: je Beruf zwei Sprecher mit eigenen Worten, dazu Sätze zur Lage. Jeder Bewohner behält seine Stimme (stimmeVon).
//   BERUF[Figur] = [Sprecher A, Sprecher B], jeder [bei der Arbeit, bei der Arbeit, unterwegs, Pause]
//   LAGE.m | LAGE.w[Zustand] = Sätze; jeder Satz gehört einem Teil der Stimmen (gehoert)
//   Zustand: frei (ohne Arbeit), gut, schlecht, hunger, winter, regen, angst, krank, fort (zieht weg)
// Aufgenommen wird mit tools/stimmen.mjs, abgespielt von js/stimme.js. Regeln wie in rufe.js: kurz, erwachsen, nie „Herr“ als Anrede.
export const TUN = ['arbeit', 'arbeit', 'weg', 'pause'];
export const REGIE_VOLK = { arbeit: 'busy', weg: 'casual', pause: 'tired', frei: 'casual', gut: 'content', schlecht: 'worried', hunger: 'weak', winter: 'cold, quiet', regen: 'annoyed', angst: 'panicked', krank: 'sick, weak', fort: 'bitter' };
export const FRAUEN = new Set(['peasantF', 'farmerF', 'dairymaid', 'weaver', 'healer', 'bather', 'ratcatcher', 'lady']);
// Figur, nach der sich die Stimme richtet: Eine Bäckerin spricht wie eine Frau im Dorf, für ihren Beruf gibt es nur Männerstimmen (und umgekehrt)
export const stimmfigur = u => (u.u === 'civ' && FRAUEN.has(u.kind) !== !!u.fem ? (u.fem ? 'peasantF' : 'peasant') : u.kind);
export const MAENNER_N = 10, FRAUEN_N = 6, TEILE = 5;
// Extra unassigned villagers never change the speakers of an existing trade.
export const villageVoices = { m: 12, w: 11 };
export function villagerVoices(kind, id) {
  const original = stimmeVon(kind, id);
  if (BERUF[kind]) return [original];
  const gender = original[0], index = id % villageVoices[gender];
  return index < (gender === 'm' ? MAENNER_N : FRAUEN_N) ? [original] : [gender + index, original];
}
const b = (a, c) => [a, c];
export const BERUF = {
  woodcutter: b(['Achtung, Baum fällt!', 'Noch drei Schläge.', 'Die Axt muss zum Schleifen.', 'Mein Rücken sagt, es reicht.'], ['Der hier ist gerade gewachsen.', 'Esche. Zäh wie meine Schwiegermutter.', 'Schweres Holz heute.', 'Hört Ihr? Kein Vogel mehr.']),
  forester: b(['Der braucht zehn Jahre. Mindestens.', 'Tief genug, sonst holt ihn der Frost.', 'Da vorn ist noch Platz für Jungholz.', 'Wald hat Geduld. Ich auch.'], ['Eine Eichel, ein Dachstuhl.', 'Die Rehe fressen mir die Triebe ab.', 'Ich sehe nach der Schonung.', 'Wer nur schlägt, friert irgendwann.']),
  quarryman: b(['Keil rein, dann schlagen.', 'Der Block löst sich.', 'Vorsicht, der ist noch scharf.', 'Der Staub sitzt mir in der Lunge.'], ['Hier läuft eine Ader.', 'Langsam, sonst bricht er schief.', 'Das wird ein guter Eckstein.', 'Fels vergisst nichts. Meine Hände auch nicht.']),
  ironminer: b(['Rot im Gestein, da ist es.', 'Halt die Lampe höher.', 'Der Korb ist voll.', 'Oben ist es immer so hell.'], ['Noch einen Schritt tiefer.', 'Hört Ihr das Holz knacken?', 'Das gibt gute Klingen.', 'Erst einmal Luft holen.']),
  pitchman: b(['Es zieht Fäden, es ist fertig.', 'Nicht zu heiß werden lassen.', 'Vorsicht, das klebt.', 'Den Geruch wird man nie los.'], ['Rühren, immer rühren.', 'Ein Funke, und wir sind fort.', 'Pech für die Mauer.', 'Meine Frau lässt mich so nicht ins Haus.']),
  carter: b(['Hü! Zieh an!', 'Das Rad eiert schon wieder.', 'Platz da, die Fuhre kommt!', 'Der Ochse braucht Wasser.'], ['Noch ein Sack passt.', 'Festzurren, sonst liegt alles im Dreck.', 'Bergab ist schlimmer als bergauf.', 'Ruhig, mein Alter.']),
  trader: b(['Frisch angekommen, seht es Euch an.', 'Für Euch einen guten Preis.', 'In der Stadt zahlen sie das Doppelte.', 'Heute lief es schleppend.'], ['Das Gewicht stimmt, prüft es nach.', 'Kupfer nehme ich auch.', 'Die Straße war lang und schlecht.', 'Handel ist Warten mit offenen Augen.']),
  farmer: b(['Die Ähren sind voll.', 'Vor dem Regen muss alles rein.', 'Auf dem Feld wartet noch Arbeit.', 'Setz dich. Der Weizen läuft nicht weg.'], ['Der Boden ist gut hier.', 'Furche für Furche.', 'Das Korn muss in die Mühle.', 'Mein Vater hat hier schon gepflügt.']),
  farmerF: b(['Die Äpfel sind reif.', 'Nur die guten in den Korb.', 'Der Korb wird schwer.', 'Einen esse ich selbst, das merkt keiner.'], ['Kohl, so groß wie ein Kopf.', 'Die Schnecken waren schneller.', 'Das kommt in den Speicher.', 'Meine Knie werden nicht jünger.']),
  dairymaid: b(['Ruhig, gleich bist du leer.', 'Heute gibt sie gut Milch.', 'Bloß nichts verschütten.', 'Erst die Kuh, dann ich.'], ['Der Käse muss noch reifen.', 'Halt still, meine Gute.', 'Zwei Laibe für den Speicher.', 'Meine Finger sind ganz steif.']),
  swineherd: b(['Weg vom Zaun, du Vielfraß!', 'Die Sau ist trächtig.', 'Eicheln sind das beste Futter.', 'Klug sind sie. Klüger als mancher.'], ['Immer hungrig, die ganze Bande.', 'Der Trog ist schon wieder leer.', 'Das gibt Speck für den Winter.', 'An den Geruch gewöhnt man sich. Fast.']),
  shepherd: b(['Halt still, gleich ist die Wolle ab.', 'Eins fehlt. Eins fehlt immer.', 'Komm, bei Fuß!', 'Schafe reden wenigstens nicht.'], ['Gute dichte Wolle.', 'Heute Nacht hat ein Wolf geheult.', 'Die Herde muss auf die andere Seite.', 'Hier draußen hat man Zeit zum Denken.']),
  hunter: b(['Frische Fährte.', 'Still jetzt.', 'Ein Hirsch, das reicht für viele.', 'Man wartet mehr, als man schießt.'], ['Der Wind steht falsch.', 'Dort, am Waldrand.', 'Das Fleisch muss schnell in den Speicher.', 'Der Hund hat mehr Verstand als ich.']),
  fisher: b(['Da zuckt etwas.', 'Die Netze sind voll.', 'Frischer Fang!', 'Der Fluss gibt, wann er will.'], ['Hecht. Ein großer.', 'Geduld, Geduld.', 'Solange er frisch ist, riecht er nicht.', 'Das Netz muss geflickt werden.']),
  miller: b(['Der Wind steht gut in den Flügeln.', 'Fein gemahlen, so soll es sein.', 'Mehl für den Bäcker!', 'Ich habe Mehl in den Ohren.'], ['Der Stein läuft heiß.', 'Noch einen Sack auf den Boden.', 'Ich betrüge nicht. Das sagt man nur.', 'Ohne Wind bin ich arbeitslos.']),
  baker: b(['Der Teig muss gehen.', 'Heiß genug. Rein damit.', 'Frisches Brot!', 'Ich bin seit Mitternacht auf.'], ['Riecht Ihr das? Gleich ist es fertig.', 'Mehr Mehl, er klebt noch.', 'Das ist für den Speicher.', 'Wer Brot isst, denkt nie an den Bäcker.']),
  brewer: b(['Der Sud kocht.', 'Hopfen dazu, aber nicht zu viel.', 'Ein Fass für das Wirtshaus.', 'Probieren gehört zum Handwerk.'], ['Das wird ein kräftiges Bier.', 'Erst die Hefe, dann das Warten.', 'Rollen, nicht werfen!', 'Wasser trinke ich lieber nicht.']),
  innkeeper: b(['Setzt Euch, der Krug ist frisch.', 'Wer zahlt die Runde?', 'Das Fass ist gleich leer.', 'Heute sind sie friedlich. Noch.'], ['Einen noch, dann ist Schluss.', 'Die Suppe steht auf dem Feuer.', 'Ich hole Nachschub.', 'Ein Wirt hört alles und sagt nichts.']),
  bowyer: b(['Eibe. Es gibt nichts Besseres.', 'Noch einen Span herunter.', 'Der Bogen geht in die Rüstkammer.', 'Ein guter Bogen braucht Jahre.'], ['Er muss sich gleichmäßig biegen.', 'Hör auf das Holz.', 'Die Sehne kommt zuletzt.', 'Mein Daumen ist wund.']),
  shafter: b(['Gerade muss er sein.', 'Der Schaft ist aus Esche.', 'Spieße für die Knechte.', 'Lang genug, um Abstand zu halten.'], ['Noch einmal glätten.', 'Splitter. Immer Splitter.', 'Die Spitze sitzt fest.', 'So, der ist fertig.']),
  tanner: b(['Die Haut muss weich werden.', 'Gerben braucht Lohe und Zeit.', 'Leder für die Truppe.', 'Die Leute machen einen Bogen um mich.'], ['Schaben, bis nichts mehr dran ist.', 'Dieses Stück ist gut geworden.', 'Es stinkt, ich weiß.', 'Leder hält länger als ein Versprechen.']),
  smith: b(['Schmiede das Eisen, solange es glüht!', 'Mehr Luft auf die Kohlen.', 'Die Klinge kommt in die Rüstkammer.', 'Hört auf zu reden, ich höre sowieso schlecht.'], ['Noch einmal ins Feuer.', 'Hört Ihr den Klang? Der ist gut.', 'Vorsicht, sie ist noch warm.', 'Mein Arm wiegt heute doppelt.']),
  armourer: b(['Ring für Ring.', 'Das Hemd hält einen Hieb aus.', 'Das ist schwer, aber es rettet Leben.', 'Dreißigtausend Ringe. Ich habe gezählt.'], ['Jeder Ring wird vernietet.', 'Die Schulter muss weiter werden.', 'In die Rüstkammer damit.', 'Meine Augen lassen nach.']),
  weaver: b(['Der Faden ist gerissen.', 'Das Schiffchen läuft gut.', 'Wolle für neue Kleider.', 'Man sitzt sich krumm dabei.'], ['Rot färben kostet ein Vermögen.', 'Kette, Schuss, Kette, Schuss.', 'Ein gutes, warmes Tuch.', 'Im Winter friert man wenigstens nicht.']),
  beekeeper: b(['Langsam bewegen, dann stechen sie nicht.', 'Der Korb ist schwer. Guter Honig.', 'Wachs für die Kerzen.', 'Heute nur drei Stiche.'], ['Sie sind unruhig. Es gibt ein Gewitter.', 'Rauch, noch etwas Rauch.', 'Vorsicht, der Honig läuft.', 'Fleißiger als wir alle.']),
  chandler: b(['Eintauchen, warten, eintauchen.', 'Das Wachs darf nicht kochen.', 'Kerzen für die Kapelle.', 'Ohne mich säßet Ihr im Dunkeln.'], ['Der Docht muss mittig sitzen.', 'Schicht um Schicht.', 'Bienenwachs, kein Talg.', 'Abends brennt bei mir selbst kein Licht.']),
  vintner: b(['Die Trauben sind süß geworden.', 'Vorsichtig schneiden.', 'Der Korb muss zur Kelter.', 'Der Hang ist steil, der Wein ist gut.'], ['Noch zwei Wochen Sonne, bitte.', 'Die Reben müssen hochgebunden werden.', 'Nicht zerdrücken, das kommt später.', 'Ich trinke, was ich anbaue.']),
  presser: b(['Treten, bis nichts mehr kommt.', 'Der Saft läuft.', 'Ein Fass für die Hofküche.', 'Meine Füße sind blau bis zum Knie.'], ['Druck auf die Kelter!', 'Das wird ein guter Jahrgang.', 'Stellt es kühl.', 'Ein Becher schadet nicht.']),
  fireman: b(['Eimer weitergeben!', 'Wo brennt es?', 'Der Brunnen ist randvoll.', 'Kein Rauch. So habe ich es gern.'], ['Wasser, schnell!', 'Drauf auf die Glut!', 'Ich drehe noch eine Runde.', 'Stroh auf dem Dach. Ich schlafe schlecht.']),
  healer: b(['Zeigt mir die Zunge.', 'Das brennt gleich ein wenig.', 'Ich muss zu einem Kranken.', 'Gegen Fieber hilft auch Schlaf.'], ['Salbei und Thymian, morgens und abends.', 'Haltet still, sonst dauert es länger.', 'Wer hat nach mir gerufen?', 'Manchen kann ich nur die Hand halten.']),
  bather: b(['Das Wasser ist noch warm.', 'Hinter den Ohren auch!', 'Ich hole frisches Wasser.', 'Die Leute reden im Bad mehr als bei der Beichte.'], ['Einmal schrubben, bitte.', 'Der Zuber ist gleich frei.', 'Mehr Holz unter den Kessel.', 'Sauber macht gute Laune.']),
  priest: b(['Der Friede sei mit Euch.', 'Lasst uns beten.', 'Ich besuche die Kranken.', 'Die Kapelle steht jedem offen.'], ['Gott segne dieses Haus.', 'Habt Vertrauen.', 'Die Glocke ruft.', 'Auch ich zweifle manchmal.']),
  nightman: b(['Einer muss es ja machen.', 'Atmet lieber durch den Mund.', 'Platz, das wollt Ihr nicht abbekommen.', 'Niemand gibt mir die Hand.'], ['Die Grube ist voll.', 'Sauber. Bis morgen.', 'Der Karren muss vor das Dorf.', 'Ohne mich wärt Ihr alle krank.']),
  ratcatcher: b(['Such, mein Kleiner!', 'Da! Unter dem Sack!', 'Hier war doch eben noch eine.', 'Gute Hunde. Brave Hunde.'], ['Drei heute. Fette.', 'Still, ich höre sie nagen.', 'Der Speicher ist als Nächstes dran.', 'Ratten sind schlau. Dackel sind stur.']),
  guard: b(['Weitergehen.', 'Alles ruhig hier.', 'Ich sehe nach dem Rechten.', 'Die Füße tun mir weh.'], ['Was habt Ihr da unter dem Mantel?', 'Augen auf, es wird gestohlen.', 'Noch eine Runde.', 'Nachts ist jeder Schatten verdächtig.']),
  judge: b(['Ruhe im Gericht!', 'Das Urteil ist gesprochen.', 'Der nächste Fall wartet.', 'Recht ist mühsamer als Rache.'], ['Wer hat es gesehen?', 'Schwört Ihr das?', 'Ich habe Akten zu lesen.', 'Alle sind unschuldig, wenn man sie fragt.']),
  guildmaster: b(['Das Siegel kommt zuletzt.', 'So steht es in der Ordnung.', 'Die Meister treffen sich heute.', 'Ohne Zunft pfuscht jeder.'], ['Pfusch wird nicht besiegelt.', 'Erst der Lehrling, dann der Meister.', 'Ich muss die Waage prüfen.', 'Die Kasse stimmt. Diesmal.']),
  cook: b(['Mehr Pfeffer!', 'Der Braten muss gewendet werden.', 'Finger weg vom Topf!', 'In der Küche ist es heißer als in der Hölle.'], ['Rühren, sonst brennt es an.', 'Honig in die Soße.', 'Ich brauche Wild, kein Gemüse.', 'Sie essen schneller, als ich koche.']),
  lady: b(['Der Garten macht sich gut.', 'Wie der Rosmarin duftet.', 'Ein Gang an der Luft tut gut.', 'Ich setze mich einen Augenblick.'], ['Man muss sich bei Hof zu benehmen wissen.', 'Diese Stickerei wird nie fertig.', 'Es wird viel geredet heute.', 'Endlich ein wenig Ruhe.']),
  jester: b(['Lacht, solange es umsonst ist!', 'Drei Bälle, zwei Hände, ein Problem.', 'Wo ist hier das beste Publikum?', 'Lustig sein ist harte Arbeit.'], ['Seht her! Nein, hierher!', 'Noch einmal, mit Absicht.', 'Der Narr darf alles sagen. Fast.', 'Abends bin ich still.']),
  minstrel: b(['Eine Weise aus dem Süden.', 'Hört das Lied vom langen Winter.', 'Die Saiten sind verstimmt.', 'Ein Lied für ein Abendessen.'], ['Dieses kennt Ihr gewiss.', 'Und nun etwas zum Tanzen.', 'Ich ziehe weiter, wenn es taut.', 'Applaus macht nicht satt.']),
  groom: b(['Ruhig, Brauner.', 'Der Huf sieht gut aus.', 'Heu für die Pferde.', 'Pferde sind ehrlicher als Reiter.'], ['Noch einmal bürsten.', 'Der Sattel sitzt.', 'Er muss sich bewegen.', 'Er hat mich heute nur einmal getreten.']),
  steward: b(['Zehn Säcke, einer für die Kammer.', 'Schreibt es auf.', 'Ich komme wegen der Abgaben.', 'Beliebt macht mich das nicht.'], ['Das stimmt nicht mit dem Buch überein.', 'Der Zehnte ist fällig.', 'Ich zähle noch einmal nach.', 'Zahlen lügen nicht. Leute schon.']),
};
export const LAGE = {
  m: {
    frei: ['Gibt es irgendwo Arbeit?', 'Ich wärme mich nur kurz.', 'Zwei gesunde Hände, und keiner braucht sie.', 'Rückt ein Stück, das Feuer reicht für alle.', 'Früher war ich Zimmermann.', 'Morgen findet sich etwas.', 'Hast du das von der Mühle gehört?', 'Setz dich, erzähl etwas.', 'Ich könnte überall anpacken.', 'So ein Feuer hat noch jeden gesellig gemacht.'],
    gut: ['Hier lässt es sich leben.', 'Gott zum Gruß.', 'Ein guter Tag.', 'Man hört wieder Lachen auf der Gasse.', 'Mein Junge lernt jetzt ein Handwerk.', 'Der Speicher ist voll, das beruhigt.', 'Heute Abend gehe ich ins Wirtshaus.', 'Es geht aufwärts mit uns.', 'Grüßt mir Eure Leute.', 'Ich will hier alt werden.'],
    schlecht: ['Die Abgaben drücken.', 'So habe ich mir das nicht vorgestellt.', 'Man wagt ja nichts mehr zu sagen.', 'Der Nachbar packt schon.', 'Arbeit genug, Lohn keiner.', 'Wer hört schon auf uns.', 'Es liegt Ärger in der Luft.', 'Noch ein solcher Monat, und ich gehe.', 'Früher wurde hier gesungen.', 'Oben feiern sie, unten zählen wir Erbsen.'],
    hunger: ['Der Speicher ist leer.', 'Seit gestern nur Wasser.', 'Ich gebe meins den Kindern.', 'Habt Ihr etwas Brot?', 'Der Gürtel hat kein Loch mehr.'],
    winter: ['Mir frieren die Finger ab.', 'Der Schnee liegt bis zur Schwelle.', 'Das Holz muss reichen.', 'Bei der Kälte kracht das Gebälk.', 'Im Frühling wird alles leichter.'],
    regen: ['Bis auf die Haut durchnässt.', 'Das Dach leckt schon wieder.', 'Die Gasse ist ein einziger Morast.', 'Dem Korn tut es gut.', 'Hört das denn nie auf.'],
    angst: ['Lauft! In die Burg!', 'Sie kommen! Weg hier!', 'Holt die Kinder!', 'Schnell, hinter die Mauer!', 'Gott steh uns bei!'],
    krank: ['Mir ist ganz heiß.', 'Holt die Heilerin.', 'Ich muss mich hinlegen.', 'Es sticht in der Brust.', 'Kommt mir nicht zu nah.'],
    fort: ['Hier hält mich nichts mehr.', 'Anderswo ist auch ein Himmel.', 'Ich habe es lange genug versucht.', 'Lebt wohl.', 'Das war einmal ein gutes Dorf.'],
  },
  w: {
    frei: ['Weiß jemand, wer Hilfe braucht?', 'Komm ans Feuer, du frierst ja.', 'Ich kann nähen, kochen und rechnen.', 'Hast du schon gehört, wer heiratet?', 'Ruhe hat man nie lange.'],
    gut: ['Die Kinder schlafen wieder ruhig.', 'Heute riecht es überall nach Brot.', 'So darf es bleiben.', 'Schön, Euch zu sehen.', 'Wir haben sogar etwas zurückgelegt.', 'Meine Schwester zieht auch hierher.'],
    schlecht: ['So kann das nicht weitergehen.', 'Wovon sollen wir das bezahlen?', 'Meine Schwester ist schon fort.', 'Keiner grüßt mehr.', 'Ich habe wieder schlecht geschlafen.', 'Sagt es ihnen oben, uns hören sie nicht.'],
    hunger: ['Die Kinder weinen vor Hunger.', 'Der Topf ist leer.', 'Nur eine Handvoll Mehl, bitte.', 'Ich koche schon Wurzeln.', 'Wie lange noch?'],
    winter: ['Macht die Tür zu, es zieht.', 'Das Waschwasser ist gefroren.', 'Zieh dir etwas über.', 'Wir schlafen alle in einem Bett.', 'Die Tage werden bald länger.'],
    regen: ['Und ich hatte Wäsche draußen.', 'Alles klamm, sogar das Stroh.', 'Zieh die Schuhe aus!', 'Wenigstens ist das Regenfass voll.', 'Komm unter das Dach.'],
    angst: ['Zu Hilfe!', 'Die Kinder! Wo sind die Kinder?', 'Schnell, in die Halle!', 'Sie sind schon im Dorf!', 'Lauf! Dreh dich nicht um!'],
    krank: ['Mir dreht sich alles.', 'Dieses Fieber geht nicht weg.', 'Nur ein Schluck Wasser.', 'Haltet die Kinder fern.', 'Ich kann nicht mehr stehen.'],
    fort: ['Wir gehen. Es reicht.', 'Pack nur das Nötigste ein.', 'Ich werde den Garten vermissen.', 'Vielleicht ist es woanders besser.', 'Dreh dich nicht um.'],
  },
};
// Erste Aufnahmen mit nur einer Frau und einem Mann. Sie springen ein, solange die eigene Stimme eines Bewohners noch nicht aufgenommen ist
export const ERSATZ = {
  frau: { gut: ['Schönes Wetter für die Wäsche.', 'So darf es gern bleiben.', 'Heute gibt es frisches Brot.', 'Die Kinder schlafen wieder ruhig.'], schlecht: ['Das Brot reicht noch bis Sonntag. Danach wird es eng.', 'So kann das nicht weitergehen.', 'Meine Schwester ist schon fortgezogen.'], hunger: ['Meine Kinder haben heute nichts gegessen.', 'Habt Ihr etwas Brot?'], winter: ['Mach die Tür zu, es zieht.', 'Das Holz muss bis zum Frühling reichen.'] },
  mann: { gut: ['Das Korn steht gut dieses Jahr. Gott sei Dank.', 'Gott zum Gruß.', 'Es geht voran, man sieht es.', 'Gute Arbeit, guter Tag.'], schlecht: ['Die Abgaben fressen uns auf.', 'Früher war hier mehr los.', 'Wenn das so weitergeht, packe ich.'], hunger: ['Seit gestern nur Wasser.', 'Der Speicher ist leer. Leer!'], winter: ['Das wird ein langer Winter.', 'Mir frieren die Finger ab.'] },
};
export const REGIE_ERSATZ = { gut: 'friendly', schlecht: 'worried', hunger: 'weak, desperate', winter: 'shivering, quiet' };

// ---------- Wer spricht mit welcher Stimme ----------
const N = Object.keys(BERUF), HER = N.filter(k => !FRAUEN.has(k)), SIE = N.filter(k => FRAUEN.has(k));
export const sprecherVon = (figur, ab) => { const f = FRAUEN.has(figur), n = f ? FRAUEN_N : MAENNER_N, i = (f ? SIE : HER).indexOf(figur); return (f ? 'w' : 'm') + ((ab ? i + (n >> 1) + ((i / n) | 0) : i) % n); };
// Feste Stimme eines Bewohners: m0..m9, w0..w5. Mit Beruf eine der beiden Berufsstimmen, sonst eine beliebige
export const stimmeVon = (figur, id) => (BERUF[figur] ? sprecherVon(figur, id & 1) : FRAUEN.has(figur) ? 'w' + id % FRAUEN_N : 'm' + id % MAENNER_N);
export const gehoert = (s, i) => +s.slice(1) % TEILE === i % TEILE;
