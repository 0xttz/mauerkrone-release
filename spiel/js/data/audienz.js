// Audienz: wer vor die Hauptburg kommt, was er will, was jede Antwort kostet und bringt und was Wochen später daraus wird. Gerechnet wird in js/sim/audienz.js.
//
// FAELLE[id] = { wer, siegel, her, w, ok, blick, txt, wahl, … }
//   wer     { n Name mit Artikel, kurz fürs Siegel (sonst abgeleitet), kind Figur, mit [Begleiter], bild Porträt | schild Wappen, mz 1 = Mehrzahl, ihn Fürwort für „ihn stehen lassen“ (sonst „sie“) }
//   siegel  Bild im Wachs        her  'tor' Kartentor | 'haus' Haustür im Ort | [Gebäudearten, die erste vorhandene zählt, sonst Haustür]
//   w, ok   Gewicht und Bedingung, beides darf eine Funktion der Lage k sein (siehe lage() in js/sim/audienz.js)
//   blick   was man vom Tor aus sieht, solange der Besuch unterwegs ist        txt  die Bitte, zwei bis vier Sätze
//   folge   1 = kommt nur als Nachspiel (k.v = { t, fall, wahl, wochen } ist die Vorgeschichte)      horn  1 = Fanfare statt Glöckchen
//   stumm   { bringt, saat } was es zusätzlich kostet, niemanden vorzulassen        kirche  1 = braucht Kirche oder Priester, kommt also nicht zu den Prußen
// wahl[i] = { txt Antwort, kurz fürs Hofbuch, ton m mild | g gerecht | h hart | l schlau, kostet, bringt, saat, dann Reaktion, statt/nimmt }
//   statt n + nimmt 'abt'   ersetzt Antwort n, solange der Gefallen des Abts offen ist, und löst ihn ein
//   kostet  { gold, speise (quer durch den Speicher), jede Ware }     wächst mit Ort und Jahr (Maß m), darf eine Funktion der Lage sein
//   bringt  Waren und gold wachsen mit; fest bleiben: milte maze triuwe staete zuht · honour · pop [Punkte, Wochen, Name] · leute · krank · heilt · knechte { typ: n } · abgabe/ration (Stufen)
//           segen (Leute) · flickt · ratten · unrat (Anteil) · gefallen · ereignis (aus events.js) · raub { typ: n } · dieb
//   bleibt  'alle' | 'mit' | 'er': diese Gäste werden zu Einwohnern oder Knechten, statt heimzugehen        geht  Figur, die bei leute < 0 zuerst den Hut nimmt
// SAAT[id] = { n Hinweis im Hofbuch, in [Wochen von, bis], merk(k) → s.x, los: [{ w, ok(k, s), kurz, bild, txt, kostet, bringt, saat } | { w, ok, fall }] }   beim Reifen fällt genau ein Los
const S = (charge, a, c, div = 'plain', b = a) => ({ div, a, b, charge, c });
const HELL = '#f3ead2', GOLD = '#e2b04c', NACHT = '#2b2620';
const krankheit = k => k.w.opt.illness;

export const FAELLE = {
  // ---------- Leute von der Straße ----------
  fluechtlinge: {
    wer: { n: 'Flüchtlinge', mz: 1, kind: 'peasantF', mit: ['peasant', 'child', 'peasant'], schild: S('heron', '#6f6250', HELL) }, siegel: 'people', her: 'tor',
    w: k => 4 + 3 * k.ruf.m, ok: k => k.leute >= 8 && k.leute < 140,
    blick: 'Vier Leute mit drei Bündeln. Sie gehen langsam, aber sie gehen hierher.',
    txt: 'Ihr Dorf steht nicht mehr. Mehr sagen sie nicht, und der Rauch in ihren Kleidern erzählt den Rest. Sie bitten um ein Dach und um Arbeit. Die Reihenfolge ist ihnen gleich.',
    wahl: [
      { txt: 'Rückt zusammen. Vier finden immer noch Platz.', kurz: 'aufgenommen', ton: 'm', bringt: { leute: 4, milte: 6 }, bleibt: 'alle', saat: 'neue', dann: 'Das Kind schläft, noch bevor das Tor wieder zu ist.' },
      { txt: 'Ich gebe euch Brot für den Weg. Betten habe ich keine.', kurz: 'mit Brot weitergeschickt', ton: 'g', kostet: { speise: 10 }, bringt: { milte: 3, maze: 3 }, saat: 'wanderer', dann: 'Sie bedanken sich länger, als das Brot reichen wird.' },
      { txt: 'Wir sind hier schon genug. Zieht weiter.', kurz: 'fortgeschickt', ton: 'h', bringt: { staete: 4, milte: -6, pop: [2, 3, 'Niemand muss zusammenrücken'] }, saat: 'fortgeschickt', dann: 'Sie nicken. Den Satz haben sie heute schon einmal gehört.' },
    ],
  },
  spielmann: {
    wer: { n: 'Der Spielmann', ihn: 1, kind: 'minstrel', schild: S('rose', '#1f8f86', '#f2c14e') }, siegel: 'music', her: 'tor',
    w: 3, ok: k => k.leute >= 8 && k.speisen >= 40,
    blick: 'Einer mit einer Laute. Er übt im Gehen, damit es nachher leichter aussieht.',
    txt: '„Drei Wochen Kost und ein trockenes Bett“, sagt der Spielmann, „dafür jeden Abend Musik.“ Er spielt eine Probe. Von fünf Saiten trifft er vier, die fünfte hebt er sich für festliche Anlässe auf.',
    wahl: [
      { txt: 'Bleib. In der Küche steht noch Eintopf.', kurz: 'aufgenommen', ton: 'm', kostet: { speise: 10 }, bringt: { milte: 4, pop: [2, 4, 'Abends wird gespielt'] }, saat: 'lied_topf', gastspiel: 1, geste: 'verneigen', fx: 'notes', dann: 'Er verbeugt sich vor dir und dann, etwas tiefer, vor dem Eintopf.' },
      { txt: 'Ein Lied am Tor, eine Münze, gute Reise.', kurz: 'mit einer Münze verabschiedet', ton: 'g', kostet: { gold: 8 }, bringt: { maze: 4, pop: [1, 2, 'Ein Lied am Tor'] }, saat: 'lied_muenze', geste: 'lute', weile: 88, fx: 'notes', dann: 'Er spielt das kurze. Es hat nur elf Strophen.' },
      { txt: 'Hier wird gearbeitet und nicht gezupft.', kurz: 'abgewiesen', ton: 'h', bringt: { wood: 12, zuht: 5, milte: -4 }, saat: 'lied_spott', dann: 'Er geht pfeifend, und hinter ihm wird auffällig laut Holz gehackt. Die Melodie ist eingängig, nur die Worte fehlen ihm noch.' },
    ],
  },
  bettler: {
    wer: { n: 'Ein Bettler', ihn: 1, kind: 'nightman', bild: 'unbekannt' }, siegel: 'season3', her: 'tor',
    w: k => 7 + 4 * k.ruf.m, ok: k => k.winter && k.speisen >= 12,
    blick: 'Einer allein, ohne Gepäck. Bei diesem Wetter.',
    txt: 'Er erzählt keine Geschichte und verkauft keine Knöpfe. Er fragt nur, ob an der warmen Wand hinter deiner Küche noch Platz ist. Seine Schuhe sind aus Stroh, und das Stroh ist vom vorletzten Jahr.',
    wahl: [
      { txt: 'Ans Feuer mit ihm. Und bringt ihm meine alten Stiefel.', kurz: 'ans Feuer geholt', ton: 'm', kostet: { speise: 6, gold: 6 }, bringt: { milte: 7 }, saat: 'stiefel', dann: 'Die Stiefel sind ihm zu groß. Dann habe er länger etwas davon, sagt er.' },
      { txt: 'Erst ein Stapel Holz, dann ein Teller Suppe.', kurz: 'gegen Arbeit bewirtet', ton: 'g', kostet: { speise: 4 }, bringt: { wood: 8, maze: 5 }, dann: 'Er hackt langsam und stapelt sehr gerade. Den Teller gibt er gespült zurück.' },
      { txt: 'Vor meiner Tür wird nicht gebettelt.', kurz: 'fortgeschickt', ton: 'h', bringt: { zuht: 4, milte: -7 }, saat: 'schleichweg', dann: 'Er geht. Er nimmt aber den Umweg am Kornspeicher vorbei und sieht sich alles genau an.' },
    ],
  },
  abt: {
    kirche: 1, wer: { n: 'Der Abt', ihn: 1, kind: 'priest', bild: 'moench' }, siegel: 'b:chapel', her: 'tor', horn: 1,
    w: 3, ok: k => k.g.stone >= 22 * k.m,
    blick: 'Der Abt, zu Fuß. Er hat eine Rolle unter dem Arm, und Rollen kosten Geld.',
    txt: 'Der Abt breitet einen Plan auf deinem Tisch aus und beschwert ihn mit deinem Käse. „Das Dach der Kapelle ist dicht“, sagt er. „Es fehlen nur noch die Wände.“ Er dächte da an Stein aus deinem Lager. Der Himmel führe darüber Buch.',
    wahl: [
      { txt: 'Nehmt den Stein. Und hängt mein Wappen nicht zu hoch.', kurz: 'Stein gestiftet', ton: 'm', kostet: { stone: 22 }, bringt: { triuwe: 7, honour: 5, gefallen: 'abt' }, saat: 'weihe', geste: 'bless', dann: 'Er segnet erst dich, dann den Stein und zum Schluss die Ochsen, die ihn ziehen müssen.' },
      { txt: 'Die Hälfte. Den Rest soll die Gemeinde zusammentragen.', kurz: 'die Hälfte gestiftet', ton: 'g', kostet: { stone: 11 }, bringt: { triuwe: 3, maze: 4 }, geste: 'bless', dann: 'Er rechnet nach. Die Kapelle werde demütiger ausfallen, sagt er, und das stehe ihr gut.' },
      { txt: 'Betet vorerst im Freien. Da hört man Euch besser.', kurz: 'abgelehnt', ton: 'h', bringt: { staete: 3, triuwe: -6 }, saat: 'predigt', dann: 'Er lächelt so lange, bis es unbehaglich wird.' },
    ],
  },
  haendler: {
    wer: { n: 'Der Händler', ihn: 1, kind: 'trader', mit: ['oxcart'], bild: 'kaufmann' }, siegel: 'merchants', her: 'tor',
    w: k => 4 + 2 * k.ruf.l, ok: k => k.gold >= 115 * k.m && k.platz('cheese') >= 18,
    blick: 'Ein Händler mit Ochsenkarren. Er winkt schon von weitem. Das ist selten ein gutes Zeichen.',
    txt: '„Ein ganzer Karren Bergkäse, halber Preis, nur heute“, ruft der Händler. Fragst du, warum nur heute, lobt er dein Tor. Fragst du, woher der Käse kommt, lobt er den Ochsen.',
    wahl: [
      { txt: 'Zum halben Preis nehme ich den ganzen Karren.', kurz: 'den ganzen Karren gekauft', ton: 'l', kostet: { gold: 110 }, bringt: { cheese: 26, maze: -4 }, saat: 'ladung', geste: 'cheer', dann: 'Er lädt schneller ab, als du zählen kannst, und hat es danach sehr eilig.' },
      { txt: 'Ich nehme die Laibe, die ich selbst aussuche.', kurz: 'geprüft und gekauft', ton: 'g', kostet: { gold: 65 }, bringt: { cheese: 12, maze: 5 }, dann: 'Die Hälfte bleibt auf dem Karren. Einer der Laibe war dir schon entgegengekommen.' },
      { txt: 'Was so eilig verkauft wird, kaufe ich nicht.', kurz: 'nichts gekauft', ton: 'h', bringt: { staete: 4 }, saat: 'ostwind', dann: 'Er zuckt die Achseln und erkundigt sich nach dem Weg zu deinem Nachbarn.' },
      { statt: 1, nimmt: 'haendler', txt: 'Du bist mir noch etwas schuldig. Ehrliche Ware, bitte.', kurz: 'den Gefallen eingelöst', ton: 'g', kostet: { gold: 85 }, bringt: { cheese: 30, triuwe: 4 }, dann: 'Er seufzt, greift unter die Plane und holt den Käse hervor, den er sonst selbst isst.' },
    ],
  },
  hauptmann: {
    wer: { n: 'Der Söldnerhauptmann', kurz: 'Hauptmann', ihn: 1, kind: 'axeman', mit: ['bandit', 'bandit'], schild: S('sword', NACHT, '#cfd8e0') }, siegel: 'attack', her: 'tor', horn: 1,
    w: k => 4 - 3.5 * k.ruf.h, ok: k => k.t > 2600 && k.gold >= 55 * k.m && k.leute >= 10,
    blick: 'Drei Bewaffnete, gut gelaunt. Das Zweite ist das Beunruhigende.',
    txt: '„Schöne Burg“, sagt der Hauptmann. „Wäre schade, wenn jemand vorbeikäme.“ Für etwas Gold würden seine Leute gern darauf achten, dass niemand vorbeikommt. Er meint damit vor allem seine Leute.',
    wahl: [
      { txt: 'Ich zahle, und ihr achtet bitte woanders.', kurz: 'Schutzgeld gezahlt', ton: 'l', kostet: { gold: 55 }, bringt: { staete: -5, pop: [1, 4, 'Ruhe auf den Straßen'] }, saat: 'gewohnheit', dann: 'Er wiegt den Beutel in der Hand und lobt deine Vernunft. Ein Lob ist das nicht.' },
      { txt: 'Drei von euch stelle ich ein. Ohne den Hauptmann.', kurz: 'drei Söldner angeworben', ton: 'g', kostet: { gold: 90 }, bringt: { knechte: { spearman: 3 }, triuwe: 3 }, bleibt: 'mit', dann: 'Er verkauft dir die drei, die am meisten essen. Das merkst du erst beim Abendbrot.' },
      { txt: 'Das Tor geht nach außen auf. Gute Reise.', kurz: 'abgewiesen', ton: 'h', bringt: { staete: 6 }, saat: 'drohung', dann: '„Ihr hört von uns“, sagt er. Du glaubst ihm aufs Wort.' },
    ],
    stumm: { saat: 'drohung' },
  },
  steuerbote: {
    wer: { n: 'Der Bote des Landesherrn', ihn: 1, kind: 'steward', mit: ['horse'], bild: 'herzog' }, siegel: 'order', her: 'tor', horn: 1,
    w: 4, ok: k => k.t > 4000 && k.gold >= 110 * k.m,
    blick: 'Ein Bote mit Siegeltasche. Das Pferd ist müde, der Brief ist es nicht.',
    txt: 'Der Landesherr grüßt und hat in seiner Kasse ein Loch entdeckt. Es ist so groß, sagt der Bote, dass jeder ein Stück davon bekommt. Deines steht unten rechts und ist dreimal unterstrichen.',
    wahl: [
      { txt: 'Ich zahle. Und ich möchte eine Quittung.', kurz: 'Sondersteuer gezahlt', ton: 'g', kostet: { gold: 110 }, bringt: { triuwe: 7, honour: 7 }, dann: 'Die Quittung ist länger als der Brief.' },
      { txt: 'Die Hälfte jetzt. Über die andere reden wir noch.', kurz: 'die Hälfte gezahlt', ton: 'l', kostet: { gold: 55 }, bringt: { maze: 4, triuwe: 3 }, saat: 'zweitebitte', dann: 'Er notiert „Hälfte“ und dahinter ein Fragezeichen.' },
      { txt: 'Richte aus, das Gold sei unterwegs. Es geht zu Fuß.', kurz: 'vertröstet', ton: 'l', bringt: { staete: 3, triuwe: -6 }, saat: 'zufuss', dann: 'Er schreibt es wörtlich auf. Dann möchte er wissen, wie viele Füße Gold hat.' },
      { statt: 1, nimmt: 'abt', txt: 'Der Abt wird für mich schreiben.', kurz: 'vom Abt freigeschrieben', ton: 'l', bringt: { triuwe: 4, honour: 4 }, dann: 'Der Brief des Abts ist sehr freundlich und hat vierzehn Seiten. Der Landesherr wird nur die erste lesen.' },
    ],
    stumm: { saat: 'zufuss' },
  },
  kraeuterfrau: {
    kirche: 1, wer: { n: 'Die Kräuterfrau', kind: 'healer', schild: S('rose', '#3f7d34', HELL) }, siegel: 'b:healer', her: 'tor',
    w: k => 3 + Math.min(5, k.krank), ok: k => k.leute >= 12 && !k.hat('healer'),
    blick: 'Eine Frau mit einem Korb. Die Hunde bellen nicht. Sonst bellen sie immer.',
    txt: 'Sie kann Fieber senken, Zähne ziehen und Warzen besprechen. Das Wetter auch, aber da sei sie aus der Übung. Sie sucht eine Hütte am Rand des Dorfs, und im Dorf wird schon getuschelt, bevor sie ausgeredet hat.',
    wahl: [
      { txt: 'Die Hütte am Bach ist frei. Fang bei den Kranken an.', kurz: 'aufgenommen', ton: 'm', bringt: { leute: 1, heilt: 1, milte: 6, pop: [-1, 3, 'Getuschel am Bach'] }, bleibt: 'er', saat: 'kraeuter', fx: 'heal', dann: 'Sie stellt den Korb ab. Darin miaut etwas.' },
      { txt: 'Bleib. Aber der Priester sieht jede Woche nach dem Rechten.', kurz: 'unter Aufsicht aufgenommen', ton: 'g', kostet: { gold: 12 }, bringt: { leute: 1, triuwe: 5 }, bleibt: 'er', saat: 'kraeuter', dann: 'Nach der ersten Woche hat der Priester kein Reißen mehr in der Schulter und auch keine Fragen.' },
      { txt: 'Der Korb bleibt hier. Du nicht.', kurz: 'ohne ihren Korb weitergeschickt', ton: 'h', bringt: { heilt: 1, zuht: 3, milte: -6, pop: [2, 2, 'Die Tuschler sind zufrieden'] }, dann: 'Sie geht. Jetzt bellen die Hunde, und im Korb miaut etwas.' },
    ],
  },
  gesellen: {
    wer: { n: 'Drei Wandergesellen', kurz: 'Wandergesellen', mz: 1, kind: 'quarryman', mit: ['shafter', 'carter'], schild: S('trowel', '#b8402a', HELL) }, siegel: 'masons', her: 'tor',
    w: 6, ok: k => k.schaden > 0 && k.speisen >= 16 * k.m,
    blick: 'Drei Gesellen auf der Walz. Sie bleiben vor deiner Burg stehen und schütteln im Takt die Köpfe.',
    txt: 'Sie dürfen nirgends länger als drei Wochen bleiben. „Für das da“, sagt der Älteste und zeigt auf deine Schäden, „reichen uns zwei.“ Bezahlt wird in Essen. So steht es in ihrer Ordnung, gleich nach dem Satz über die Hüte.',
    wahl: [
      { txt: 'Fangt an. Essen gibt es, bis alles gerade ist.', kurz: 'Schäden richten lassen', ton: 'm', kostet: { speise: 14 }, bringt: { flickt: 1, maze: 4, pop: [1, 3, 'Alles wieder gerade'] }, geste: 'hammer', dann: 'Sie arbeiten schweigend. Erst am Abend streiten sie, wer den schöneren Winkel hat.' },
      { txt: 'Richtet alles und haut mir Steine auf Vorrat.', kurz: 'Schäden gerichtet, Vorrat gehauen', ton: 'g', kostet: { speise: 14, gold: 60 }, bringt: { flickt: 1, stone: 14, staete: 5 }, geste: 'hammer', dann: 'Am Ende liegt ein Stapel Quader im Hof. Einer hat ein Gesicht bekommen. Es sieht dir ähnlich.' },
      { txt: 'Die Mauer ist so gewollt.', kurz: 'die Schäden zur Absicht erklärt', ton: 'l', bringt: { staete: 3, maze: -4 }, saat: 'gewollt', dann: 'Der Jüngste zeichnet sie ab. Als Beispiel, sagt er, ohne zu sagen, wofür.' },
    ],
  },
  rattenfaenger: {
    wer: { n: 'Der Rattenfänger', ihn: 1, kind: 'ratcatcher', schild: S('otter', '#4c7a35', '#ecc75c') }, siegel: 'rats', her: 'tor',
    w: 8, ok: k => k.ratten >= 3 || k.unrat >= 7,
    blick: 'Ein Mann mit grünem Hut und einer Flöte. Die Straße hinter ihm ist auffallend leer.',
    txt: '„Ihr habt Ratten“, sagt er, noch bevor er grüßt. „Ich spiele ihnen etwas vor, dann habt Ihr keine mehr.“ Den Lohn nennt er gleich dazu und bittet dich, ihn dir gut zu merken. In der letzten Stadt sei er vergessen worden.',
    wahl: [
      { txt: 'Abgemacht. Hier ist dein Lohn, im Voraus.', kurz: 'im Voraus bezahlt', ton: 'g', kostet: { gold: 28 }, bringt: { ratten: 1, triuwe: 4, maze: 3 }, fx: 'notes', dann: 'Er spielt drei Töne. Unter den Dielen wird gepackt.' },
      { txt: 'Erst die Ratten, dann der Lohn.', kurz: 'den Lohn versprochen', ton: 'l', bringt: { ratten: 1, zuht: 3 }, saat: 'floetenlohn', fx: 'notes', dann: 'Er nickt und fragt beiläufig, wie viele Kinder es im Dorf gibt.' },
      { txt: 'Ich habe eine Katze.', kurz: 'auf die Katze verwiesen', ton: 'h', bringt: { staete: 3, maze: -4 }, saat: 'katze', dann: 'Die Katze hebt den Kopf. Von einer Vereinbarung weiß sie nichts.' },
    ],
  },
  gaukler: {
    wer: { n: 'Der Gaukler mit dem Hund', ihn: 1, kind: 'jester', mit: ['dog'], schild: S('star', '#d23a2c', '#fff6e0', 'pale', '#e9b93c') }, siegel: 'hound', her: 'tor',
    w: 3, ok: k => k.leute >= 12 && !k.winter && k.gold >= 20,
    blick: 'Ein rotes und ein gelbes Hosenbein, daneben ein Hund. Der Hund geht bei Fuß. Der Gaukler nicht immer.',
    txt: 'Der Gaukler schwört, sein Hund könne rechnen. Er fragt ihn nach drei und vier, und der Hund bellt siebenmal. Dann bellt er noch einmal. „Das“, sagt der Gaukler, „ist der Zins.“',
    wahl: [
      { txt: 'Lasst ihn auf dem Dorfplatz auftreten. Ich zahle das Futter.', kurz: 'auftreten lassen', ton: 'm', kostet: { speise: 5, gold: 8 }, bringt: { milte: 4, pop: [2, 3, 'Der Hund, der rechnen kann'] }, saat: 'welpen', geste: 'juggle', dann: 'Am Abend kann das halbe Dorf bis sieben zählen. Und bellen.' },
      { txt: 'Er soll mein Rechnungsbuch prüfen.', kurz: 'die Bücher prüfen lassen', ton: 'g', kostet: { gold: 18 }, bringt: { maze: 4 }, saat: 'pruefung', dann: 'Der Schreiber lacht. Nach der dritten Seite lacht er nicht mehr.' },
      { txt: 'Auftreten dürft ihr. Das Standgeld zahlt ihr im Voraus.', kurz: 'Standgeld verlangt', ton: 'h', bringt: { gold: 26, zuht: 3, milte: -4 }, dann: 'Er zahlt. Der Hund bellt einmal. So viele Leute hier hätten Humor, übersetzt der Gaukler.' },
    ],
  },
  schatz: {
    kirche: 1, wer: { n: 'Ein Alter mit einem Plan', kurz: 'Ein Alter', ihn: 1, kind: 'nightman', schild: S('key', '#5a4632', GOLD) }, siegel: 'dig', her: 'tor',
    w: 3, ok: k => k.gold >= 40 && !k.winter,
    blick: 'Ein alter Mann mit einem Zettel. Alle zehn Schritte bleibt er stehen und zählt nach.',
    txt: '„Genau hier“, flüstert der Alte und zeigt auf deinen Hof, „hat mein Großvater etwas vergraben.“ Was es war, wusste der Großvater am Ende selbst nicht mehr. Dass es sich lohnt, wusste er noch.',
    wahl: [
      { txt: 'Grabt. Aber der Rasen kommt hinterher wieder drauf.', kurz: 'graben lassen', ton: 'm', kostet: { gold: 36 }, bringt: { staete: 3, maze: -3 }, saat: 'grube', geste: 'dig', dann: 'Er zählt noch einmal nach und gräbt dann zwei Schritte weiter links.' },
      { txt: 'Grabt selbst. Was Ihr findet, teilen wir.', kurz: 'den Alten graben lassen', ton: 'g', bringt: { maze: 4 }, saat: 'halbegrube', geste: 'dig', dann: 'Er spuckt in die Hände. Er ist zweiundachtzig und fängt vorsichtshalber klein an.' },
      { txt: 'Gebt mir den Zettel. Den Rest erledigen meine Leute.', kurz: 'den Zettel eingezogen', ton: 'h', bringt: { zuht: 3, milte: -6 }, saat: 'zettel', dann: 'Der Alte streicht ihn glatt, bevor er ihn hergibt. „Das hat Euer Vorgänger auch gesagt“, murmelt er. „Kurz davor.“' },
    ],
  },
  ritter: {
    wer: { n: 'Ein Ritter ohne Pferd', ihn: 1, kind: 'swordsman', schild: S('star', '#8b97a4', '#fff6e0', 'saltire', '#2f68b5') }, siegel: 'swordsman', her: 'tor', horn: 1,
    w: 3, ok: k => k.gold >= 50 * k.m && k.speisen >= 12 && (k.p.rank >= 2 || k.heer > 2),
    blick: 'Ein Ritter zu Fuß. Den Sattel trägt er selbst.',
    txt: 'Das Pferd hat er beim Würfeln verloren und den Knappen beim Wetten auf das Pferd. Die Haltung, sagt er, verliere er nie. Er bietet dir sein Schwert an, für ein Jahr und eine warme Mahlzeit, und sieht sich dabei schon nach der Mahlzeit um.',
    wahl: [
      { txt: 'Setzt Euch. Ihr kämpft für mich, und gewürfelt wird nicht.', kurz: 'in Dienst genommen', ton: 'g', kostet: { gold: 45, speise: 4 }, bringt: { knechte: { swordsman: 1 }, zuht: 4 }, bleibt: 'er', dann: 'Er schwört es bei seiner Ehre. Dann fragt er, ob Mühle auch zählt.' },
      { txt: 'Esst erst einmal. Und erzählt.', kurz: 'bewirtet', ton: 'm', kostet: { speise: 6 }, bringt: { milte: 4, pop: [1, 2, 'Ein Ritter erzählt'] }, saat: 'ritterwort', dann: 'In seiner Geschichte siegt er dreimal. Beim Nachtisch sind es schon fünfmal.' },
      { txt: 'Für den Sattel gebe ich Euch Wegzehrung.', kurz: 'den Sattel abgekauft', ton: 'l', kostet: { gold: 10 }, bringt: { hide: 3, maze: -4 }, dann: 'Er geht leichter davon. Traurig, aber leichter.' },
    ],
  },
  pilger: {
    kirche: 1, wer: { n: 'Die Pilgerschar', kind: 'priest', mit: ['peasant', 'peasantF', 'nightman'], schild: S('fish', '#3b7f9a', HELL) }, siegel: 'faith', her: 'tor',
    w: 3, ok: k => !k.winter && k.leute >= 10 && k.speisen >= 14 * k.m,
    blick: 'Pilger. Sie singen, und zwar jeder das Seine.',
    txt: 'Sie sind auf dem Weg zu einem heiligen Zahn, vier Tagesmärsche weiter. Sie bitten um Stroh für eine Nacht, um Suppe für alle und um Nachsicht mit dem Gesang. Einer von ihnen hat ein Gelübde abgelegt und geht nur noch rückwärts.',
    wahl: [
      { txt: 'Der Hof gehört euch. Die Suppe auch.', kurz: 'beherbergt', ton: 'm', kostet: { speise: 11 }, bringt: { triuwe: 5, milte: 4 }, saat: 'zahn', geste: 'pray', dann: 'Der eine geht rückwärts durchs Tor und grüßt alle, an denen er schon vorbei ist.' },
      { txt: 'Das Stroh ist umsonst. Die Suppe kostet eine Münze.', kurz: 'gegen Bezahlung beherbergt', ton: 'g', bringt: { gold: 14, maze: 4 }, dann: 'Sie zahlen in sehr kleinen Münzen und sehr großen Segenswünschen.' },
      { txt: 'Wer durch mein Tal will, zahlt Zoll. Auch wer rückwärts geht.', kurz: 'Wegzoll verlangt', ton: 'h', bringt: { gold: 32, zuht: 3, triuwe: -7 }, dann: 'Sie zahlen und ziehen weiter. Das Lied hat jetzt eine Strophe über dein Tor.' },
    ],
  },

  // ---------- Leute aus dem Ort ----------
  muellerin: {
    wer: { n: 'Die Müllerin', kind: 'dairymaid', schild: S('wheel', '#2f68b5', HELL) }, siegel: 'b:mill', her: ['mill', 'bakery'],
    w: 8, ok: k => k.p.tax >= 5 && k.leute >= 8,
    blick: 'Die Müllerin. Sie geht schnell und hat ihr Rechenbuch dabei.',
    txt: '„Ich mahle von Sonnenaufgang bis zum Abendläuten“, sagt die Müllerin, „und danach zähle ich an den Fingern ab, was Ihr mir lasst. Gestern bin ich mit einer Hand ausgekommen.“ Sie bittet um Aufschub bis nach der Ernte.',
    wahl: [
      { txt: 'Du bekommst Aufschub. Nach der Ernte zahlst du alles.', kurz: 'Aufschub gewährt', ton: 'g', bringt: { maze: 5, milte: 3, pop: [1, 3, 'Aufschub für die Müllerin'] }, saat: 'aufschub', dann: 'Sie rechnet den Aufschub gleich nach. Er stimmt.' },
      { txt: 'Ich senke die Abgaben. Für alle, ab sofort.', kurz: 'Abgaben gesenkt', ton: 'm', bringt: { abgabe: -1, milte: 5, honour: 4 }, saat: 'wort', geste: 'cheer', dann: 'Damit hat sie nicht gerechnet. Bis sie an der Mühle ist, weiß es das ganze Dorf.' },
      { txt: 'Abgabe ist Abgabe. Auf den Tisch damit.', kurz: 'auf Zahlung bestanden', ton: 'h', bringt: { gold: 46, zuht: 4, maze: -6, pop: [-2, 2, 'Die Müllerin redet, alle hören zu'] }, saat: 'duenn', dann: 'Sie zählt dir die Münzen einzeln hin. Das dauert, und sie sieht dich dabei an.' },
    ],
  },
  kuh: {
    wer: { n: 'Zwei Bauern mit einer Kuh', mz: 1, kind: 'farmer', mit: ['peasant', 'cow'], schild: S('ram', '#3f7d34', HELL, 'quarter', '#c98a2b') }, siegel: 'b:oxpost', her: 'haus',
    w: k => 3 + 2 * k.ruf.g, ok: k => k.leute >= 8,
    blick: 'Zwei Bauern und eine Kuh. Beide halten denselben Strick, und keiner lässt los.',
    txt: 'Der eine hat die Kuh gekauft. Der andere hat sie nie verkauft. Beide haben Zeugen mitgebracht, beide reden zugleich, und die Kuh hat inzwischen angefangen, deinen Rasen zu fressen. Gesucht wird ein Urteil, möglichst vor dem Melken.',
    wahl: [
      { txt: 'Wer gezahlt hat, bekommt sie. Kauf ist Kauf.', kurz: 'dem Käufer zugesprochen', ton: 'g', bringt: { zuht: 5, maze: 3, pop: [-1, 2, 'Ein Nachbar grollt'] }, saat: 'kalb', dann: 'Der eine strahlt. Der andere erklärt der Kuh zum Abschied, dass es nicht an ihr liegt.' },
      { txt: 'Lasst den Strick los. Ich will sehen, wem sie nachläuft.', kurz: 'die Kuh wählen lassen', ton: 'm', bringt: { maze: 5, zuht: -3, pop: [1, 3, 'Ein Urteil zum Weitererzählen'] }, saat: 'kalb', dann: 'Sie läuft keinem von beiden nach, sondern dem Eimer. Den Eimer hält der Alte.' },
      { txt: 'Ich behalte sie. Dann habt ihr nichts mehr zu streiten.', kurz: 'selbst behalten', ton: 'h', bringt: { cheese: 12, zuht: 3, maze: -7, pop: [-2, 3, 'Die Kuh steht auf der Burg'] }, saat: 'kalb', dann: 'Zum ersten Mal an diesem Tag sind die beiden einer Meinung. Du bekommst sie auch zu hören.' },
    ],
  },
  gans: {
    wer: { n: 'Ein Kind mit einer Gans', kurz: 'Kind mit Gans', es: 1, kind: 'child', mit: ['goose'], schild: S('heron', '#4f86c6', '#fff6e0') }, siegel: 'ev:geese', her: 'haus',
    w: 4, ok: k => k.leute >= 8,
    blick: 'Etwas Kleines, gefolgt von etwas Weißem. Das Weiße schimpft.',
    txt: '„Sie wollte raus“, sagt das Kind. „Sie hat es mir gesagt.“ Die Gans gehört dem Burgwart, der sie für Sonntag vorgesehen hat, mit Äpfeln. Er steht schon hinter der Hecke und räuspert sich.',
    wahl: [
      { txt: 'Die Gans ist hiermit begnadigt.', kurz: 'die Gans begnadigt', ton: 'm', kostet: { gold: 5 }, bringt: { milte: 5, zuht: -3, pop: [1, 4, 'Die begnadigte Gans'] }, saat: 'gans', geste: 'cheer', dann: 'Der Burgwart bekommt am Sonntag Fisch. Er nimmt es wie ein Mann, der keinen Fisch mag.' },
      { txt: 'Wer Gänse befreit, darf sie auch hüten. Alle.', kurz: 'zum Gänsehüten verurteilt', ton: 'g', bringt: { zuht: 4, maze: 3 }, saat: 'gaenseschule', geste: 'cheer', dann: 'Du hältst das für eine Strafe. Das Kind nicht.' },
      { txt: 'Gib sie zurück. Sonntag bleibt Sonntag.', kurz: 'die Gans zurückgegeben', ton: 'h', bringt: { staete: 4, milte: -5, pop: [-1, 2, 'Ein Kind schweigt dich an'] }, saat: 'sonntag', dann: 'Das Kind flüstert der Gans noch etwas ins Ohr. Es ist eine lange Nachricht.' },
    ],
  },
  wilddieb: {
    wer: { n: 'Der Wilddieb', ihn: 1, kind: 'forester', mit: ['guard'], schild: S('oak', '#3b6024', '#e3cf9c') }, siegel: 'deer', her: ['guardhouse', 'dungeon', 'court', 'barracks'],
    w: k => 7 - 4 * k.ruf.h, ok: k => k.hat('guardhouse', 'dungeon', 'court', 'stocks', 'cage'),
    blick: 'Die Wache bringt jemanden. Unter seinem Mantel schaut ein Huf hervor.',
    txt: 'Das Reh lag unter seinem Mantel, aber der Mantel war zu kurz. „Ich habe fünf Kinder“, sagt der Wilddieb, „und die stellen jeden Abend dieselbe Frage.“ Die Wache möchte wissen, in welche Zelle er kommt.',
    wahl: [
      { txt: 'In keine. Das Reh bleibt hier, er geht heim.', kurz: 'laufen gelassen', ton: 'm', bringt: { meat: 8, milte: 6, zuht: -5 }, saat: 'schuetze', dann: 'Er geht rückwärts zum Tor, für den Fall, dass du es dir anders überlegst.' },
      { txt: 'Drei Tage Pranger. Danach hütet er mein Wild.', kurz: 'erst Pranger, dann Wildhüter', ton: 'g', bringt: { zuht: 5, maze: 4, milte: -3 }, saat: 'wildhueter', dann: 'Er rechnet drei Tage gegen fünf Kinder. Dann schlägt er ein.' },
      { txt: 'Aus dem Land mit ihm, noch heute. Das Reh kommt in die Küche.', kurz: 'verbannt', ton: 'h', bringt: { meat: 8, zuht: 6, milte: -7, pop: [-1, 3, 'Fünf Kinder ohne Vater'] }, saat: 'waldbande', dann: 'Die Wache führt ihn ab und sieht dabei auf ihre Schuhe.' },
    ],
  },
  zunftfest: {
    wer: { n: 'Der Zunftmeister', ihn: 1, kind: 'guildmaster', schild: S('hammer', '#8a2f1c', GOLD) }, siegel: 'ale', her: ['guild'],
    w: 7, ok: k => k.hat('guild'),
    blick: 'Der Zunftmeister im guten Rock. Es ist Werktag, also will er etwas.',
    txt: '„Siebzig Jahre Zunftlade“, sagt der Zunftmeister feierlich, „oder einundsiebzig, das Buch ist einmal nass geworden.“ Die Meister bitten um einen freien Tag, ein paar Fässer und die Erlaubnis, laut zu sein.',
    wahl: [
      { txt: 'Das Bier stelle ich. Laut seid ihr von allein.', kurz: 'das Fest ausgerichtet', ton: 'm', kostet: { ale: 5, gold: 20 }, bringt: { milte: 5, pop: [3, 3, 'Das Zunftfest'], gefallen: 'zunft' }, saat: 'meisterstueck', geste: 'cheer', fx: 'confetti', dann: 'Er hebt zu einer Dankesrede an. Sie endet, als das erste Fass kommt.' },
      { txt: 'Feiert bis Mitternacht. Das Schankgeld geht an mich.', kurz: 'gegen Schankgeld erlaubt', ton: 'g', bringt: { gold: 18, maze: 5, pop: [1, 3, 'Das Zunftfest'] }, dann: 'Er lässt nachschlagen, wann Mitternacht ist. Die Zunftordnung ist da erfreulich ungenau.' },
      { txt: 'Erst die Arbeit, dann das Fest.', kurz: 'das Fest verschoben', ton: 'h', bringt: { iron: 3, wood: 8, zuht: 5, pop: [-2, 3, 'Das verschobene Fest'] }, dann: 'Am nächsten Morgen liegt die Arbeit einer ganzen Woche in deinem Hof. So schnell war die Zunft noch nie.' },
    ],
  },
  witwen: {
    wer: { n: 'Die Witwen vom Feld', mz: 1, kind: 'peasantF', mit: ['peasantF', 'child'], schild: S('bell', NACHT, '#b3b8bd') }, siegel: 'ev:dead', wachs: 'schwarz', her: 'haus',
    w: 16, ok: k => k.tote >= 3 && k.ruhe > 400,
    blick: 'Zwei Frauen und ein Kind. Sie gehen langsam und sehr gerade. Am Tor nimmt die Wache den Helm ab.',
    txt: 'Sie stellen keine Forderung. Sie nennen nur die Namen der Männer, die nicht vom Feld zurückgekommen sind, einen nach dem anderen, und du kennst sie alle. Das Kind möchte wissen, ob du auch dabei warst.',
    wahl: [
      { txt: 'Ihre Familien essen ab heute an meinem Tisch.', kurz: 'an den Tisch geholt', ton: 'm', kostet: { gold: 30, speise: 10 }, bringt: { triuwe: 8, milte: 4, pop: [2, 5, 'Für die Witwen ist gesorgt'] }, saat: 'soehne', dann: 'Sie bedanken sich nicht. Sie nicken, und das ist mehr.' },
      { txt: 'Auf der Burg gibt es Arbeit und gerechten Lohn.', kurz: 'Arbeit gegeben', ton: 'g', kostet: { gold: 14 }, bringt: { maze: 5, triuwe: 3 }, dann: 'Die eine fängt noch am selben Tag an. „Dann ist er schneller um“, sagt sie.' },
      { txt: 'Auf der Mauer sind Plätze frei. Schickt eure Söhne.', kurz: 'die Söhne eingezogen', ton: 'h', bringt: { knechte: { spearman: 2 }, staete: 3, triuwe: -8, pop: [-3, 3, 'Die Söhne der Witwen'] }, dann: 'Die Wache setzt den Helm erst wieder auf, als die drei außer Sicht sind. Am Abend stehen zwei Jungen am Tor. Die Spieße sind länger als sie.' },
    ],
    stumm: { bringt: { triuwe: -5, pop: [-2, 3, 'Die Witwen vom Feld'] } },
  },
  bruecke: {
    wer: { n: 'Der Dorfälteste', ihn: 1, kind: 'farmer', schild: S('beaver', '#2f8480', HELL) }, siegel: 'b:bridge', her: 'haus',
    w: k => 3 + Math.min(4, k.gold / (600 * k.m)), ok: k => k.gold >= 600 * k.m && k.leute >= 14,
    blick: 'Der Dorfälteste, nass bis zu den Knien. Er ist den kurzen Weg gekommen.',
    txt: '„Den Bach gibt es, seit ich denken kann“, sagt der Dorfälteste und wringt seinen Saum aus, „und eine Brücke gibt es nicht, seit ich denken kann.“ Er habe gehört, auf der Burg liege Gold herum. Eine Brücke läge auch gern herum.',
    wahl: [
      { txt: 'Baut sie aus Stein. Für eure Enkel.', kurz: 'eine Steinbrücke gestiftet', ton: 'm', kostet: { gold: 120, stone: 10 }, bringt: { staete: 7, pop: [3, 5, 'Die steinerne Brücke'] }, saat: 'brueckengeld', geste: 'cheer', dann: 'Er rechnet aus, wie viele Socken das spart. Es ist eine stattliche Zahl.' },
      { txt: 'Holz tut es auch. Balken habe ich.', kurz: 'einen Holzsteg gebaut', ton: 'g', kostet: { wood: 26, gold: 15 }, bringt: { maze: 5, pop: [1, 4, 'Der neue Steg'] }, saat: 'steg', dann: 'Am Abend geht der Erste hinüber, und in der Nacht fällt der Erste hinein. Am Steg lag es nicht.' },
      { txt: 'Eure Väter sind hindurchgewatet. Wer mehr will, baut selbst.', kurz: 'das Dorf bauen lassen', ton: 'h', bringt: { staete: 3, milte: -5, pop: [-2, 3, 'Nasse Füße und Fronarbeit'] }, saat: 'fron', dann: '„Stimmt“, sagt der Dorfälteste. „Und fragt mich, woran sie gestorben sind.“ Am nächsten Morgen fängt das Dorf an zu bauen.' },
      { statt: 0, nimmt: 'zunft', txt: 'Die Zunft ist mir ein Fest schuldig. Sie baut.', kurz: 'von der Zunft bauen lassen', ton: 'l', kostet: { stone: 10 }, bringt: { staete: 7, triuwe: 3, pop: [3, 5, 'Die steinerne Brücke'] }, saat: 'brueckengeld', geste: 'cheer', dann: 'Die Meister bauen gründlich. Unter dem mittleren Bogen ist sogar Platz für ein Fass.' },
    ],
  },
  glocke: {
    kirche: 1, wer: { n: 'Der Küster', ihn: 1, kind: 'priest', schild: S('bell', '#6b3f86', GOLD) }, siegel: 'sfx', her: ['chapel', 'church', 'minster'],
    w: 4, ok: k => k.hat('chapel', 'church', 'minster') && k.gold >= 300 * k.m,
    blick: 'Der Küster. Er trägt einen Kochtopf und eine Kelle, und er wirkt nicht hungrig.',
    txt: '„Zur Messe rufe ich mit dem Kochtopf“, sagt der Küster. „Die Frommen kommen trotzdem, aber sie bringen Löffel mit.“ Das Dorf hat für eine Glocke gesammelt. Bis jetzt reicht es für den Klöppel.',
    wahl: [
      { txt: 'Den Rest gebe ich dazu. Sie soll weit zu hören sein.', kurz: 'eine große Glocke gestiftet', ton: 'm', kostet: { gold: 110 }, bringt: { triuwe: 7, honour: 7, pop: [2, 4, 'Die neue Glocke'] }, saat: 'sturmlaeuten', geste: 'cheer', dann: 'Beim ersten Schlag fallen zwei Krähen vom Dach. Aus Ehrfurcht, sagt der Küster.' },
      { txt: 'Eine kleine. Gott hört gut.', kurz: 'eine kleine Glocke gestiftet', ton: 'g', kostet: { gold: 45 }, bringt: { maze: 4, triuwe: 3 }, dann: 'Sie klingt wie eine Kuh mit guten Manieren. Das Dorf mag sie vom ersten Tag an.' },
      { txt: 'Das Gesammelte kommt in die Mauer. Der Topf klingt gut genug.', kurz: 'die Sammlung vermauert', ton: 'h', bringt: { stone: 8, staete: 4, triuwe: -7, pop: [-1, 2, 'Die Glocke steckt in der Mauer'] }, dann: 'Am Sonntag läutet der Topf etwas lauter als sonst.' },
      { statt: 0, nimmt: 'zunft', txt: 'Die Zunft hat noch eine Rechnung bei mir. Sie gießt.', kurz: 'von der Zunft gießen lassen', ton: 'l', bringt: { triuwe: 7, honour: 5, pop: [2, 4, 'Die neue Glocke'] }, saat: 'sturmlaeuten', geste: 'cheer', dann: 'Auf dem Glockenrand stehen jetzt alle Meister mit Namen. Dein Name steht auch dort, in Klammern.' },
    ],
  },
  forderungen: {
    wer: { n: 'Der Sprecher des Dorfs', ihn: 1, kind: 'smith', mit: ['peasant', 'peasantF', 'farmer'], schild: S('hammer', '#4a4f58', '#e9a14a') }, siegel: 'want', her: 'haus',
    w: 24, ok: k => k.p.pop < 50 && k.leute >= 8 && k.p.ration < 4 && k.p.tax > 0,
    blick: 'Ein ganzer Haufen, vorn der Schmied. Die Mistgabeln haben sie zu Hause gelassen. Noch.',
    txt: 'Der Sprecher hat drei Forderungen in ein Brett geritzt: mehr auf den Teller, weniger in die Truhe und dass ihnen einmal jemand zuhört. „Das Dritte klappt ja gerade“, sagt er. „Von den anderen beiden hätten wir gern eines.“ Hinter ihm stehen alle, die sonst bei der Arbeit wären.',
    wahl: [
      { txt: 'Mehr auf den Teller. Ab heute.', kurz: 'die Rationen erhöht', ton: 'm', bringt: { ration: 1, milte: 5, pop: [2, 4, 'Die erste Zeile ist gestrichen'] }, geste: 'cheer', dann: 'Der Sprecher streicht die erste Zeile durch. Sogar das Brett knarzt zufrieden.' },
      { txt: 'Weniger in die Truhe. Ich senke die Abgaben.', kurz: 'die Abgaben gesenkt', ton: 'g', bringt: { abgabe: -1, maze: 5, pop: [2, 4, 'Die zweite Zeile ist gestrichen'] }, saat: 'wort', geste: 'cheer', dann: 'Er lässt es sich zweimal sagen. Beim zweiten Mal schreibt jemand mit.' },
      { txt: 'Mit einem Brett verhandle ich nicht. An die Arbeit, alle.', kurz: 'an die Arbeit geschickt', ton: 'h', bringt: { wood: 18, zuht: 5, milte: -6, pop: [-2, 3, 'Das Brett am Tor'] }, saat: 'brett', dann: 'Der Sprecher lehnt das Brett ans Tor, gut lesbar, und geht. Bis zum Abend hört man aus dem Wald nur noch Äxte.' },
    ],
    stumm: { saat: 'brett' },
  },
  hunger: {
    wer: { n: 'Eine Mutter', kind: 'peasantF', mit: ['child', 'child'], schild: S('salt', '#8f6a3a', '#f3e0b4') }, siegel: 'food', her: 'haus',
    w: 16, ok: k => k.knapp < 4 && k.leute >= 8 && k.gold >= 20,
    blick: 'Eine Frau mit zwei Kindern. Sie trägt eine leere Schüssel, und sie trägt sie so, dass man es sieht.',
    txt: 'Sie stellt dir eine Schüssel hin. Die Schüssel ist sauber, denn seit vorgestern war nichts darin. „Ich wollte nur, dass Ihr sie einmal seht“, sagt sie.',
    wahl: [
      { txt: 'Kauft Brot, egal zu welchem Preis.', kurz: 'Brot gekauft', ton: 'm', kostet: { gold: 70 }, bringt: { bread: 22, milte: 5 }, dann: 'Am Abend ist die Schüssel schmutzig. Das ist die beste Nachricht des Tages.' },
      { txt: 'Dann bleibt auch mein Teller leer, bis es für alle reicht.', kurz: 'mitgehungert', ton: 'g', bringt: { maze: 7, staete: -3, pop: [2, 3, 'Die Burg hungert mit'] }, dann: 'Die Kinder wollen wissen, wie Hunger auf einer Burg aussieht. Genauso, stellt sich heraus.' },
      { txt: 'Alle hinaus und sammeln. Wer etwas bringt, isst zuerst.', kurz: 'alle zum Sammeln geschickt', ton: 'h', bringt: { cabbage: 9, fish: 7, zuht: 4, milte: -6, pop: [-2, 3, 'Wer nichts bringt, isst zuletzt'] }, dann: 'Bis zum Abend kommt einiges zusammen. Die Schüssel nimmt sie wieder mit. An der Tür dreht sie sie um.' },
      { statt: 0, nimmt: 'muellerin', txt: 'Geh zur Müllerin. Sie schuldet mir noch etwas.', kurz: 'zur Müllerin geschickt', ton: 'l', bringt: { bread: 34, triuwe: 4 }, dann: 'Die Müllerin schließt die hintere Kammer auf. Von der hinteren Kammer hat sie dir nie erzählt.' },
    ],
  },
  brautpaar: {
    kirche: 1, wer: { n: 'Das Brautpaar', es: 1, kind: 'farmerF', mit: ['peasant'], schild: S('rose', '#a83a58', '#fdeede') }, siegel: 'ev:wedding', her: 'haus',
    w: 3, ok: k => k.leute >= 14 && k.p.pop >= 52,
    blick: 'Zwei, die sich an der Hand halten. Er dreht sich bei jedem Schritt um.',
    txt: 'Sie ist von hier. Er ist vor neun Monaten seinem Vogt davongelaufen, und nach Jahr und Tag wäre er frei. Nun wollen sie heiraten, und der Priester hat gefragt, woher der Bräutigam stammt. „Von drüben“, hat der gesagt. Das stimmt sogar. Dem Priester reicht es nicht.',
    wahl: [
      { txt: 'Von drüben kommen viele. Heiratet.', kurz: 'heiraten lassen', ton: 'm', bringt: { leute: 1, milte: 6, zuht: -4, pop: [2, 3, 'Eine Hochzeit mit Herzklopfen'] }, bleibt: 'mit', saat: 'braeutigam', geste: 'cheer', fx: 'confetti', dann: 'Der Priester schreibt „von drüben“ ins Kirchenbuch. Er schreibt es sehr klein.' },
      { txt: 'Ich kaufe ihn frei. Dann muss sich keiner mehr umdrehen.', kurz: 'den Bräutigam freigekauft', ton: 'g', kostet: { gold: 50 }, bringt: { leute: 1, triuwe: 6, honour: 5 }, bleibt: 'mit', geste: 'cheer', fx: 'confetti', dann: 'Er dreht sich trotzdem noch einmal um. Aus Gewohnheit, sagt er, und diesmal lacht er dabei.' },
      { txt: 'Jahr und Tag sind Jahr und Tag. Er geht zurück.', kurz: 'den Bräutigam zurückgeschickt', ton: 'h', bringt: { gold: 24, zuht: 5, milte: -6, pop: [-2, 3, 'Die Braut ohne Bräutigam'] }, saat: 'jahrundtag', dann: 'Sein Vogt schickt Fanggeld und einen Gruß. „Drei Monate haben gefehlt“, sagt die Braut. Sie sagt es zu niemandem.' },
    ],
  },
  knappe: {
    wer: { n: 'Ein Junge mit Holzschwert', ihn: 1, kind: 'child', schild: S('sword', '#2f68b5', '#f6d98a') }, siegel: 'sword', her: 'haus',
    w: 3, ok: k => k.leute >= 10 && (k.heer > 2 || k.hat('barracks', 'stable')),
    blick: 'Ein Junge mit einem Topf auf dem Kopf. Er marschiert.',
    txt: 'Er will Ritter werden. Das Schwert hat er schon, es ist aus Zaunlatte, und den Zaun hat er damit auch schon besiegt. Sein Vater lässt fragen, ob du es ihm ausreden kannst oder ihn gleich behalten willst.',
    wahl: [
      { txt: 'Fang im Stall an. Ritter riechen nach Pferd.', kurz: 'in die Lehre genommen', ton: 'm', kostet: { gold: 10 }, bringt: { zuht: 4, milte: 3 }, saat: 'knappe', geste: 'cheer', dann: 'Er salutiert. Der Topf rutscht ihm über die Augen, aber die Richtung stimmt.' },
      { txt: 'Erst reparierst du den Zaun. Dann reden wir weiter.', kurz: 'erst den Zaun verlangt', ton: 'g', bringt: { maze: 5 }, saat: 'zaunritter', dann: 'Er repariert ihn noch am selben Abend. Es ist jetzt der bestbewachte Zaun im Tal.' },
      { txt: 'Dein Vater braucht dich auf dem Feld.', kurz: 'aufs Feld geschickt', ton: 'h', bringt: { staete: 4, milte: -4 }, saat: 'furchen', dann: 'Er geht. Den Topf trägt er jetzt unter dem Arm.' },
    ],
  },
  bierstreit: {
    wer: { n: 'Der Brauer und der Wirt', kurz: 'Brauer und Wirt', mz: 1, kind: 'brewer', mit: ['innkeeper'], schild: S('grapes', '#dba134', '#4c6f22') }, siegel: 'b:inn', her: ['brewery', 'inn'],
    w: k => 5 + 2 * k.ruf.g, ok: k => k.hat('inn') && k.hat('brewery'),
    blick: 'Der Brauer und der Wirt. Jeder trägt einen Krug, und keiner bietet dem anderen etwas an.',
    txt: '„Er panscht“, sagt der Brauer. „Er braut so“, sagt der Wirt. Beide haben als Beweis einen Krug mitgebracht, und beide Krüge schmecken nach Regen. Irgendwo zwischen Fass und Becher wird dein Bier länger.',
    wahl: [
      { txt: 'Ab heute misst mein Burgwart nach, an beiden Enden.', kurz: 'nachmessen lassen', ton: 'g', kostet: { gold: 12 }, bringt: { ale: 5, zuht: 5 }, dann: 'Der Burgwart nimmt die Aufgabe sehr ernst. Er misst dreimal am Tag, mit dem großen Krug.' },
      { txt: 'Dann trinkt jetzt jeder den Krug des anderen aus.', kurz: 'austrinken lassen', ton: 'm', bringt: { maze: 5, zuht: -3, pop: [2, 2, 'Zwei Krüge vor aller Augen'] }, geste: 'drink', dann: 'Sie trinken, und das Dorf zählt die Schlucke mit. Am nächsten Tag schmeckt das Bier wieder nach Bier.' },
      { txt: 'Dünnes Bier hält die Leute nüchtern. Macht weiter.', kurz: 'Dünnbier geduldet', ton: 'l', bringt: { ale: 9, maze: -5, pop: [-2, 4, 'Das lange Bier'] }, dann: 'Die beiden versöhnen sich auf der Stelle. Das hätte dich warnen können.' },
    ],
  },
  winterholz: {
    wer: { n: 'Die Holzsammler', mz: 1, kind: 'peasant', mit: ['peasantF'], schild: S('oak', '#c3d2df', '#5e3a1e') }, siegel: 'wood', her: 'haus',
    w: 8, ok: k => k.winter && k.leute >= 8 && k.g.wood >= 26 * k.m,
    blick: 'Zwei mit leeren Körben. Ihr Atem kommt vor ihnen an.',
    txt: 'Im Dorf verheizen sie gerade den zweiten Stuhl. Im Herrenwald liegt so viel Fallholz, dass man darüber stolpert, nur ist das Stolpern dort seit hundert Jahren verboten. Sie bitten um eine Ausnahme bis zur Schneeschmelze.',
    wahl: [
      { txt: 'Holt euch das Fallholz und zwei Fuhren aus meinem Lager.', kurz: 'Holz gegeben', ton: 'm', kostet: { wood: 24 }, bringt: { milte: 6, pop: [2, 4, 'Warme Stuben'] }, geste: 'cheer', dann: 'Am Abend raucht jeder Schornstein. Sogar der, von dem man dachte, er sei nur Zierde.' },
      { txt: 'Was liegt, gehört euch. Was steht, gehört mir.', kurz: 'das Fallholz erlaubt', ton: 'g', bringt: { maze: 6 }, dann: 'In dieser Woche fällt im Wald erstaunlich viel um.' },
      { txt: 'Verboten bleibt verboten. Es sei denn, man zahlt.', kurz: 'nur gegen Geld erlaubt', ton: 'h', bringt: { gold: 38, zuht: 3, milte: -7, pop: [-2, 3, 'Kalte Stuben'] }, saat: 'kaltestuben', dann: 'Sie legen zusammen. Es reicht für zwei Körbe, und dann gibt es ja noch einen dritten Stuhl.' },
    ],
  },
  schaefer: {
    wer: { n: 'Der Schäfer', ihn: 1, kind: 'shepherd', mit: ['sheep', 'sheep'], schild: S('ram', '#6b8f3a', HELL) }, siegel: 'wolf', her: ['sheep', 'dairy'],
    w: 3, ok: k => k.t > 3000 && k.leute >= 8 && k.gold >= 28 * k.m,
    blick: 'Der Schäfer und ein Teil der Herde. Der Teil geht sehr dicht bei ihm.',
    txt: '„Am Montag waren es zwanzig“, sagt der Schäfer. „Gestern siebzehn. Ich zähle sie abends zum Einschlafen und schlafe immer schlechter.“ Am Waldrand hat er Spuren gefunden, so groß wie Brotteller.',
    wahl: [
      { txt: 'Du bekommst zwei Hunde und einen Wächter.', kurz: 'Hunde und Wache gestellt', ton: 'g', kostet: { gold: 28 }, bringt: { triuwe: 5 }, saat: 'herde', dann: 'Die Hunde werden der Herde vorgestellt. Die Schafe bleiben höflich.' },
      { txt: 'Treib sie in meinen Hof, bis das vorbei ist.', kurz: 'die Herde aufgenommen', ton: 'm', bringt: { cheese: 5, wool: 2, milte: 4, zuht: -3, pop: [1, 3, 'Schafe im Burghof'] }, dann: 'Siebzehn Schafe stehen im Hof. Eines steht auf der Treppe und lässt niemanden vorbei.' },
      { txt: 'Dann schlachte, was übrig ist, bevor es die Wölfe tun.', kurz: 'die Herde geschlachtet', ton: 'h', bringt: { meat: 14, wool: 3, zuht: 3, milte: -6 }, saat: 'woelfe', dann: '„Das hatten die Wölfe auch vor“, sagt der Schäfer.' },
    ],
  },
  falschgeld: {
    wer: { n: 'Die Marktfrau', kind: 'weaver', schild: S('key', '#a8324a', '#f0cd6b') }, siegel: 'gold', her: ['market'],
    w: k => 4 + 2 * k.ruf.l, ok: k => k.hat('market') && k.gold >= 70 * k.m,
    blick: 'Die Marktfrau mit der Kasse unter dem Arm. Sie hält sie wie ein krankes Huhn.',
    txt: 'Sie legt dir zwei Münzen hin und bittet dich, hineinzubeißen. Die eine hält. Die andere trägt jetzt deinen Zahnabdruck. „Davon habe ich eine halbe Kasse“, sagt sie, „und die Leute fragen schon, ob Euer Gesicht auf der Münze überhaupt noch etwas wert ist.“',
    wahl: [
      { txt: 'Ich tausche alles um. Stück für Stück.', kurz: 'das Falschgeld umgetauscht', ton: 'g', kostet: { gold: 65 }, bringt: { triuwe: 6, honour: 5 }, dann: 'Bis zum Abend stehen sie an. Ein paar der Münzen erkennst du wieder. Du hast sie selbst ausgegeben.' },
      { txt: 'Gebt es weiter. In kleinen Mengen und freundlich.', kurz: 'das Falschgeld weitergegeben', ton: 'l', bringt: { gold: 75, triuwe: -8 }, saat: 'blech', dann: 'Sie macht den Mund auf und wieder zu. Dann verteilt sie die Münzen auf zwei Beutel.' },
      { txt: 'Findet den, der das Zeug macht.', kurz: 'nach dem Fälscher suchen lassen', ton: 'h', kostet: { gold: 18 }, bringt: { zuht: 5 }, saat: 'faelscher', dann: 'Die Wache hält jeden an, der auffällig gute Laune hat.' },
    ],
  },
  kerze: {
    kirche: 1, wer: { n: 'Zwei Betschwestern', kurz: 'Betschwestern', mz: 1, kind: 'bather', mit: ['healer'], schild: S('star', '#24477c', '#f8dc8a') }, siegel: 'candle', her: ['chapel', 'church', 'minster'],
    w: k => 4 + 2 * k.ruf.l, ok: k => k.hat('chapel', 'church', 'minster'),
    blick: 'Zwei Frauen, die im Gehen beten. Sie haben es eilig damit.',
    txt: 'In der Kapelle brennt seit neun Tagen dieselbe Kerze und wird nicht kürzer. Die Betschwestern nennen es ein Wunder. Dass nachts jemand mit einem Korb hineingeht, nennen sie auch ein Wunder, nur ein kleineres.',
    wahl: [
      { txt: 'Läutet die Glocken. Das soll jeder sehen.', kurz: 'das Wunder ausgerufen', ton: 'l', bringt: { honour: 5, maze: -5, pop: [2, 3, 'Das Wunder der Kerze'] }, saat: 'pilgerstrom', geste: 'pray', dann: 'Am Abend steht eine Schlange vor der Kapelle. Ganz hinten wird schon Wachs verkauft.' },
      { txt: 'Heute Nacht setze ich mich selbst dazu.', kurz: 'selbst gewacht', ton: 'g', bringt: { candle: 5, maze: 6 }, dann: 'Lange nach Mitternacht kommt der Korb. Dahinter geht der Kerzenzieher auf Zehenspitzen und erschrickt sehr.' },
      { txt: 'Die Kerze kommt auf meinen Tisch. Dort ist sie sicher.', kurz: 'die Kerze beschlagnahmt', ton: 'h', bringt: { candle: 3, zuht: 3, triuwe: -5 }, saat: 'tischkerze', dann: 'Sie schweigen. Man sieht es ihnen an, und zwar jeder, dem sie begegnen.' },
    ],
  },
  gestank: {
    wer: { n: 'Die Nachbarn vom Backhaus', mz: 1, kind: 'baker', mit: ['peasantF', 'peasant'], schild: S('rose', '#7a8a34', '#f9eede') }, siegel: 'waste', her: ['bakery'],
    w: 8, ok: k => k.unrat >= 6 && k.leute >= 12 && k.hat('bakery'),
    blick: 'Drei Leute mit Tüchern vor dem Gesicht. Räuber sind es nicht, dafür sind sie zu empört.',
    txt: '„Dass wir durch die Nase reden, ist keine Vornehmheit“, sagt der Bäcker. Der Haufen vor seiner Tür sei inzwischen so hoch, dass die Hühner ihn als Aussichtspunkt benutzen. Man bittet um Abhilfe, gern windabwärts.',
    wahl: [
      { txt: 'Alle Karren raus. Bis Samstag ist das weg, auf meine Kosten.', kurz: 'die Gassen räumen lassen', ton: 'm', kostet: { gold: 28 }, bringt: { unrat: 1, maze: 5, pop: [1, 3, 'Frische Luft'] }, geste: 'cheer', dann: 'Die Hühner sind dagegen. Sonst niemand.' },
      { txt: 'Jeder fegt vor seiner eigenen Tür. Ich auch.', kurz: 'alle fegen lassen', ton: 'g', bringt: { unrat: 0.5, zuht: 5 }, geste: 'sweep', dann: 'Du fegst. Zwölf Leute sehen zu und geben Ratschläge.' },
      { txt: 'Das ist Dünger. Ihr tragt ihn auf meine Felder, noch heute.', kurz: 'als Dünger wegtragen lassen', ton: 'h', bringt: { unrat: 0.8, zuht: 4, milte: -5, pop: [-2, 3, 'Mist schleppen für die Burg'] }, saat: 'duenger', dann: 'Sie binden die Tücher fester. Die Hühner ziehen mit um, dem Aussichtspunkt hinterher.' },
    ],
    stumm: { saat: 'haufen' },
  },
  korb: {
    kirche: 1, wer: { n: 'Die Torwache', kind: 'guard', bild: 'burgwart' }, siegel: 'homes', her: 'tor',
    w: k => 2 + 3 * k.ruf.m, ok: k => k.leute >= 15 && k.p.pop >= 60,
    blick: 'Die Torwache kommt selbst. Sie trägt einen Korb, so weit von sich weg, wie ihre Arme reichen.',
    txt: 'Im Korb lag kein Brief, nur ein Kind. Es ist mit der Unterbringung nicht zufrieden und sagt das seit einer Stunde. „Es hat mich angesehen“, berichtet die Wache. „Ich glaube, es hält mich für jemanden.“',
    wahl: [
      { txt: 'Es bleibt auf der Burg. Holt die Amme.', kurz: 'das Kind auf der Burg behalten', ton: 'm', kostet: { gold: 18 }, bringt: { milte: 6, pop: [2, 5, 'Ein Kind auf der Burg'] }, saat: 'mutter', dann: 'Um Mitternacht ist Ruhe. Die Wache sitzt daneben und traut sich nicht, den Arm zu bewegen.' },
      { txt: 'Sucht im Dorf ein gutes Haus. Und eine Ziege dazu.', kurz: 'das Kind ins Dorf gegeben', ton: 'g', kostet: { gold: 10 }, bringt: { maze: 5, triuwe: 3, pop: [1, 4, 'Das siebte Kind im Haus'] }, dann: 'Es melden sich drei Häuser. Das beste hat schon sechs Kinder und merkt das siebte kaum.' },
      { txt: 'Bringt es dem Abt. Der hat Platz und Geduld.', kurz: 'das Kind dem Abt geschickt', ton: 'h', bringt: { staete: 3, milte: -5 }, saat: 'klosterkind', dann: 'Platz hatte der Abt. Die Geduld reichte bis zum zweiten Abend.' },
    ],
  },

  // ---------- Nachspiele: kommen nur, wenn eine frühere Antwort sie ausgelöst hat ----------
  muellerin2: {
    folge: 1, wer: { n: 'Die Müllerin', kind: 'dairymaid', schild: S('wheel', '#2f68b5', HELL) }, siegel: 'b:mill', her: ['mill', 'bakery'],
    blick: 'Die Müllerin, ohne Rechenbuch. Das ist neu.',
    txt: 'Die Ernte ist eingebracht, der Aufschub ist um, und die Müllerin steht wieder vor dir. „Das Rad ist gebrochen“, sagt sie. „Ich kann Euch zahlen oder es richten lassen. Beides geht nicht, ich habe es dreimal gerechnet.“',
    wahl: [
      { txt: 'Dann richte das Rad. Die Schuld ist gestrichen.', kurz: 'die Schuld gestrichen', ton: 'm', bringt: { milte: 6, triuwe: 3, pop: [2, 3, 'Das Mühlrad dreht sich wieder'], gefallen: 'muellerin' }, geste: 'cheer', dann: 'Darauf fällt ihr nichts ein, und das will etwas heißen. Sie umarmt den Burgwart, weil er näher steht.' },
      { txt: 'Mein Zimmermann richtet es. Du zahlst beides ab, in Raten.', kurz: 'Raten vereinbart', ton: 'g', kostet: { wood: 14 }, bringt: { maze: 6 }, saat: 'raten', dann: 'Raten kennt sie. Mit Raten lässt sich rechnen.' },
      { txt: 'Dann nehme ich das Geld in Mehl.', kurz: 'in Mehl eingetrieben', ton: 'h', bringt: { flour: 6, zuht: 4, milte: -5, pop: [-2, 2, 'Die Mühle steht still'] }, dann: 'Die Säcke stehen im Hof. Die Müllerin steht noch eine Weile daneben.' },
    ],
  },
  kuh2: {
    folge: 1, wer: { n: 'Zwei Bauern mit einer Kuh', mz: 1, kind: 'farmer', mit: ['peasant', 'cow'], schild: S('ram', '#3f7d34', HELL, 'quarter', '#c98a2b') }, siegel: 'b:oxpost', her: 'haus',
    blick: 'Zwei Bauern, die du kennst. Und eine Kuh, die du auch kennst.',
    txt: k => ['„Ihr erinnert Euch an die Kuh? Sie hat gekalbt.“ Der Käufer findet, eine Kuh sei gekauft wie gesehen. Der Alte findet, man habe es ihr damals schon angesehen. Zu Hause im Stall steht das Kalb und weiß von nichts.',
      '„Ihr erinnert Euch an die Kuh? Und an den Eimer?“ Sie hat gekalbt, und das Kalb läuft überhaupt niemandem nach. Die beiden hätten gern noch so ein Urteil. Das Dorf hat vorsorglich schon Bänke aufgestellt.',
      '„Ihr erinnert Euch an unsere Kuh?“ Sie hat auf deiner Burg gekalbt, man hört es bis ins Dorf. Die beiden Bauern haben sich darüber versöhnt und verlangen nun gemeinsam das Kalb.'][Math.max(0, k.v?.wahl ?? 0) % 3],
    wahl: [
      { txt: 'Das Kalb steht eine Woche hier und eine Woche dort.', kurz: 'das Kalb geteilt', ton: 'g', bringt: { maze: 6, pop: [1, 4, 'Das geteilte Kalb'] }, dann: 'Das Kalb hat jetzt zwei Ställe und nimmt in beiden zu.' },
      { txt: 'Es gehört dem Dorf. Für die Häuser ohne Milch.', kurz: 'das Kalb dem Dorf geschenkt', ton: 'm', bringt: { milte: 6, honour: 5, pop: [-1, 2, 'Zwei Bauern grollen'] }, dann: 'Die beiden sehen einander an. Dagegen lässt sich schlecht klagen, ohne schlecht dazustehen.' },
      { txt: 'Jetzt zahlt ihr beide. Für meine Zeit.', kurz: 'beide zahlen lassen', ton: 'h', bringt: { gold: 28, zuht: 5, milte: -4 }, dann: 'Sie zahlen. Auf dem Heimweg tragen sie den Eimer zu zweit.' },
    ],
  },
  spielmann2: {
    folge: 1, wer: { n: 'Der Spielmann', ihn: 1, kind: 'minstrel', schild: S('rose', '#1f8f86', '#f2c14e') }, siegel: 'music', her: 'tor',
    blick: 'Der Spielmann, in einem neuen Mantel. Er übt nicht mehr im Gehen.',
    txt: 'Den neuen Mantel hat ein Lied bezahlt, und das Lied handelt von dir. „Ihr klappert darin mit einem leeren Topf“, sagt der Spielmann. „Die Leute lieben den Topf. Für ein wenig Gold fiele mir ein anderer Schluss ein.“',
    wahl: [
      { txt: 'Hier. Und am Ende geht die Sonne auf.', kurz: 'den Schluss gekauft', ton: 'l', kostet: { gold: 35 }, bringt: { honour: 8, staete: -4 }, geste: 'lute', fx: 'notes', dann: 'Er streicht den Topf und setzt eine Nachtigall ein. Sie klappert ein wenig.' },
      { txt: 'Sing es mir vor. Wenn es gut ist, singe ich mit.', kurz: 'mitgesungen', ton: 'm', bringt: { maze: 5, zuht: -3, pop: [2, 4, 'Die Burg lacht über sich selbst'] }, geste: 'lute', fx: 'notes', dann: 'Beim dritten Kehrreim übernimmst du den Topf. Das hat vor dir noch niemand getan.' },
      { txt: 'Du verdienst an mir. Also zahlst du auch Abgaben.', kurz: 'das Lied besteuert', ton: 'h', bringt: { gold: 30, zuht: 4, milte: -5, pop: [-1, 3, 'Das Lied hat eine neue Strophe'] }, dann: 'Er zahlt und geht. Am Tor reimt er schon wieder, diesmal auf „Kasse“.' },
    ],
  },
  haendler2: {
    folge: 1, wer: { n: 'Der Händler', ihn: 1, kind: 'trader', bild: 'kaufmann' }, siegel: 'cheese', her: 'tor',
    blick: 'Der Händler, zu Fuß. Er sieht in jeden Graben.',
    txt: 'Diesmal kommt der Händler ohne Karren. Er suche einen Käse, sagt er, einen ganz bestimmten, und er hat dabei Tränen in den Augen. Der Beutel darin gehöre seiner Mutter.',
    wahl: [
      { txt: 'Hier ist der Beutel. Grüß deine Mutter.', kurz: 'den Beutel zurückgegeben', ton: 'm', kostet: { gold: 80 }, bringt: { triuwe: 7, honour: 5, gefallen: 'haendler' }, geste: 'cheer', dann: 'Er zählt nach. Es fehlt nichts, und nun weint er wirklich.' },
      { txt: 'Halbe-halbe. Finderlohn ist ein alter Brauch.', kurz: 'den Fund geteilt', ton: 'g', kostet: { gold: 40 }, bringt: { maze: 5 }, dann: 'Er schlägt sofort ein. Das macht dich nachdenklich.' },
      { txt: 'Welcher Käse?', kurz: 'von nichts gewusst', ton: 'l', bringt: { staete: 3, triuwe: -7, honour: -4 }, dann: 'Er betrachtet die Rinde auf deinem Tisch. Dann setzt er den Hut auf und geht.' },
    ],
  },
  hauptmann2: {
    folge: 1, wer: { n: 'Der Söldnerhauptmann', kurz: 'Hauptmann', ihn: 1, kind: 'axeman', mit: ['bandit', 'bandit'], schild: S('sword', NACHT, '#cfd8e0') }, siegel: 'attack', her: 'tor', horn: 1,
    blick: 'Der Hauptmann mit zwei Leuten. Er grüßt wie ein Verwandter.',
    txt: '„Ihr habt beim letzten Mal so pünktlich gezahlt“, sagt der Hauptmann, „da dachten wir, das könnte eine Gewohnheit werden.“ Er hat einen Vertrag mitgebracht. Darin steht nur eine Zahl, und sie ist seitdem gewachsen.',
    wahl: [
      { txt: 'Zum letzten Mal.', kurz: 'noch einmal gezahlt', ton: 'l', kostet: { gold: 95 }, bringt: { staete: -6, pop: [1, 4, 'Ruhe auf den Straßen'] }, dann: '„Natürlich“, sagt er. Den Satz kennt er.' },
      { txt: 'Ich lege etwas drauf. Dafür kämpft ihr für mich.', kurz: 'in Dienst genommen', ton: 'g', kostet: { gold: 150 }, bringt: { knechte: { axeman: 2, spearman: 1 }, triuwe: 4 }, bleibt: 'alle', dann: 'Er setzt ein Kreuz unter den Vertrag. Es ist das ordentlichste Kreuz, das du je gesehen hast.' },
      { txt: 'Das Gold steckt inzwischen in der Mauer. Seht selbst.', kurz: 'abgewiesen', ton: 'h', bringt: { staete: 6, honour: 3 }, saat: 'drohung', dann: 'Er sieht hin. Er sieht ziemlich lange hin.' },
    ],
    stumm: { saat: 'drohung' },
  },
  steuer2: {
    folge: 1, wer: { n: 'Der Vogt des Landesherrn', ihn: 1, kind: 'judge', mit: ['horse'], bild: 'herzog' }, siegel: 'order', her: 'tor', horn: 1,
    blick: 'Ein Vogt, in Rot, mit einer sehr dünnen Mappe. Das Pferd ist ausgeruht.',
    txt: k => k.v?.wahl === 1 ? 'Statt eines Boten kommt diesmal ein Vogt. „Über die andere Hälfte wollten wir noch reden“, sagt er, setzt sich und stellt eine Sanduhr auf den Tisch. Es ist eine kleine.'
      : 'Statt eines Boten kommt diesmal ein Vogt, und er hat die Rechnung vom letzten Mal dabei. „Euer Gold ist wohl noch unterwegs“, sagt er. „Ich habe ihm den Weg abgekürzt und hole es ab.“',
    wahl: [
      { txt: 'Hier ist alles, mit Zins.', kurz: 'mit Zins gezahlt', ton: 'g', kostet: k => ({ gold: k.v?.wahl === 1 ? 75 : 140 }), bringt: { triuwe: 5, honour: 5 }, dann: 'Er zählt nach, mit der Ruhe eines Mannes, der nach Tagen bezahlt wird.' },
      { txt: 'Nehmt Vorräte. Davon hat auch der Landesherr länger etwas.', kurz: 'in Vorräten gezahlt', ton: 'l', kostet: { speise: 12, wood: 8 }, bringt: { maze: 5 }, dann: 'Der Vogt kostet vom Käse. Danach wird die Rechnung spürbar freundlicher.' },
      { txt: 'Ich zahle nichts. Sagt ihm das wörtlich.', kurz: 'die Steuer verweigert', ton: 'h', bringt: { staete: 7, triuwe: -7 }, saat: 'ungnade', dann: 'Er wiederholt den Satz leise, um ihn nicht zu verderben. Dann streicht er in seinem Brief das Wort „gnädig“.' },
    ],
    stumm: { saat: 'ungnade' },
  },
  hexe: {
    folge: 1, wer: { n: 'Drei Nachbarn', mz: 1, kind: 'farmer', mit: ['farmerF', 'peasant'], schild: S('coal', '#6b5a44', '#e06a3a') }, siegel: 'b:healer', her: 'haus',
    blick: 'Drei Nachbarn, einer davon mit Eimer. Sie reden leise und nicken laut.',
    txt: '„Seit die Kräuterfrau da ist, wird die Milch sauer“, sagen die drei Nachbarn. Sauer wurde sie vorher auch, jeden Sommer. Aber jetzt gibt es jemanden, der schuld ist, und darauf möchten sie ungern wieder verzichten.',
    wahl: [
      { txt: 'Wer sie anrührt, bekommt es mit mir zu tun.', kurz: 'die Kräuterfrau beschützt', ton: 'm', bringt: { triuwe: 5, honour: 5, pop: [-2, 3, 'Streit um die Kräuterfrau'] }, dann: 'Sie gehen. Einer kommt noch einmal zurück und fragt, ob sie auch etwas gegen Rückenschmerzen hat.' },
      { txt: 'Zeigt mir den Eimer. Vor allen Leuten.', kurz: 'den Eimer geprüft', ton: 'g', bringt: { maze: 6, honour: 3, pop: [-1, 2, 'Ein ungespülter Eimer'] }, dann: 'Der Eimer ist seit Ostern nicht gespült. Das weiß jetzt das ganze Dorf.' },
      { txt: 'Dann soll sie gehen. Dann ist Ruhe.', kurz: 'die Kräuterfrau geopfert', ton: 'h', geht: 'healer', bringt: { leute: -1, milte: -6, triuwe: -4, pop: [2, 3, 'Die Leute haben ihren Willen'] }, dann: 'Sie packt ihren Korb. Am nächsten Morgen ist die Milch sauer.' },
    ],
  },
  vogt: {
    folge: 1, wer: { n: 'Ein Vogt von drüben', ihn: 1, kind: 'steward', mit: ['dog'], schild: S('key', NACHT, GOLD, 'chief', '#cfd8e0') }, siegel: 'eye', her: 'tor', horn: 1,
    blick: 'Ein fremder Vogt mit Spürhund. Im Hof wird es plötzlich sehr ordentlich.',
    txt: 'Der Vogt hat drei Dörfer nach einem entlaufenen Knecht abgesucht und steht nun in deinem. „Mittelgroß, braunes Haar, kann melken“, liest er vor. Hinter ihm gibt sich das halbe Dorf gerade große Mühe, nicht zu melken.',
    wahl: [
      { txt: 'So einen gibt es hier nicht. Fragt, wen Ihr wollt.', kurz: 'den Bräutigam versteckt', ton: 'l', bringt: { milte: 4, triuwe: 4, zuht: -5 }, dann: 'Er fragt elf Leute. Keiner von ihnen hat je eine Kuh gesehen.' },
      { txt: 'Was schuldet er Euch? Ich lege es aus.', kurz: 'den Bräutigam ausgelöst', ton: 'g', kostet: { gold: 60 }, bringt: { triuwe: 6, maze: 3, honour: 3 }, dann: 'Der Vogt quittiert und bleibt zum Essen. Der Bräutigam trägt auf.' },
      { txt: 'Nehmt ihn mit. Kost und Bett stelle ich Euch in Rechnung.', kurz: 'den Bräutigam ausgeliefert', ton: 'h', bringt: { gold: 48, leute: -1, zuht: 5, milte: -7, pop: [-3, 3, 'Der ausgelieferte Bräutigam'] }, dann: 'Er geht, ohne sich umzudrehen. Das braucht er jetzt nicht mehr.' },
    ],
  },
  lohn: {
    folge: 1, wer: { n: 'Der Rattenfänger', ihn: 1, kind: 'ratcatcher', schild: S('otter', '#4c7a35', '#ecc75c') }, siegel: 'rats', her: 'tor',
    blick: 'Der Rattenfänger. Die Kinder laufen ihm schon entgegen.',
    txt: 'Die Ratten sind fort, und der Rattenfänger ist wieder da. Er hat den Hut abgenommen und hält ihn dir hin, mit der Öffnung nach oben. „Ihr erinnert Euch“, sagt er. Es klingt nicht wie eine Frage.',
    wahl: [
      { txt: 'Ich stehe zu meinem Wort. Zähl nach.', kurz: 'den Lohn gezahlt', ton: 'g', kostet: { gold: 36 }, bringt: { triuwe: 7, honour: 4 }, dann: 'Er zählt nicht nach. „Das ist mir noch nie passiert“, sagt er.' },
      { txt: 'Für drei Töne war das viel. Sagen wir die Hälfte.', kurz: 'den halben Lohn gezahlt', ton: 'l', kostet: { gold: 18 }, bringt: { triuwe: -5 }, saat: 'floete', dann: 'Er steckt die Hälfte ein und lässt den Hut, wo er ist.' },
      { txt: 'Ich sehe hier keine einzige Ratte.', kurz: 'den Lohn verweigert', ton: 'h', bringt: { triuwe: -8 }, saat: 'floete', dann: 'Er setzt den Hut wieder auf. Dann holt er die Flöte hervor und prüft, ob sie noch klingt.' },
    ],
    stumm: { saat: 'floete' },
  },
  wunder2: {
    folge: 1, wer: { n: 'Der Kerzenzieher', ihn: 1, kind: 'chandler', schild: S('star', '#8a2f3a', '#f8dc8a') }, siegel: 'candle', her: ['chandler'],
    blick: 'Der Kerzenzieher. Er hat Wachs an den Ärmeln und Ringe unter den Augen.',
    txt: 'Der Kerzenzieher hat schlecht geschlafen, das sieht man. „Ich habe jede Nacht eine neue hingestellt“, sagt er. „Erst zum Spaß, dann aus Angst, und jetzt kommen Leute aus drei Tälern und knien davor.“',
    wahl: [
      { txt: 'Stell noch eine letzte hin. Die darf herunterbrennen.', kurz: 'das Wunder ausklingen lassen', ton: 'm', bringt: { milte: 5, triuwe: -3 }, dann: 'Das Wunder endet leise, an einem Dienstag. Drei Täler seufzen und gehen wieder an die Arbeit.' },
      { txt: 'Sag es ihnen selbst. Am Sonntag, von vorn.', kurz: 'die Wahrheit sagen lassen', ton: 'g', bringt: { triuwe: 7, pop: [-2, 3, 'Das Wunder hatte einen Korb'] }, dann: 'Es wird sehr still. Dann lacht eine alte Frau, und dann lachen die meisten.' },
      { txt: 'Mach weiter. Das Wachs zahle ich.', kurz: 'das Wunder bezahlt', ton: 'l', kostet: { gold: 20 }, bringt: { triuwe: -7 }, saat: 'opferstock', dann: 'Er nickt langsam. Er hatte auf eine andere Antwort gehofft.' },
    ],
  },
  steinkopf: {
    folge: 1, wer: { n: 'Der Alte mit dem Fund', kurz: 'Der Alte', ihn: 1, kind: 'nightman', mit: ['priest', 'child'], schild: S('key', '#5a4632', GOLD) }, siegel: 'dig', her: 'haus',
    blick: 'Der Alte vom Graben, der Priester und ein Kind. Einer von ihnen ist begeistert.',
    txt: 'Im Hof kam ein steinerner Kopf ans Licht. Er hat drei Gesichter, und alle drei sehen nach Regen aus. Der Priester will ihn zerschlagen, der Alte will ihn verkaufen, und die Kinder haben ihm schon einen Hut aufgesetzt.',
    wahl: [
      { txt: 'Mauert ihn ein. Mit den Gesichtern nach innen.', kurz: 'den Steinkopf eingemauert', ton: 'g', bringt: { triuwe: 5, stone: 4, pop: [-1, 2, 'Der Hut ist wieder frei'] }, dann: 'Der Priester atmet auf. Die Maurer schwören, aus der Wand habe jemand geniest.' },
      { txt: 'Verkauft ihn. Weit weg.', kurz: 'den Steinkopf verkauft', ton: 'l', bringt: { gold: 70, triuwe: -5 }, dann: 'Ein Händler nimmt ihn mit. Er fährt los, und es fängt an zu regnen.' },
      { txt: 'Der Hut bleibt auf. Stellt ihn an den Brunnen.', kurz: 'den Steinkopf aufgestellt', ton: 'm', bringt: { milte: 5, triuwe: -3, pop: [2, 5, 'Der Alte mit dem Hut'] }, geste: 'cheer', dann: 'Seitdem weiß das Dorf jeden Morgen, wie das Wetter wird. Schlecht.' },
    ],
  },
  mutter: {
    folge: 1, wer: { n: 'Eine junge Frau', kurz: 'Junge Frau', kind: 'peasantF', schild: S('rose', '#8fa9c4', '#ffffff') }, siegel: 'homes', her: 'tor',
    blick: 'Eine junge Frau, allein. Sie ist schon zweimal am Tor vorbeigegangen.',
    txt: 'Sie sagt erst nichts. Dann sagt sie, sie sei sehr krank gewesen und habe niemanden gehabt, und im Korb habe ein blaues Tuch gelegen. Das Tuch war blau. Das hast du niemandem erzählt.',
    wahl: [
      { txt: 'Das Kind hat auf dich gewartet. Arbeit gibt es hier auch.', kurz: 'Mutter und Kind behalten', ton: 'm', kostet: { gold: 12 }, bringt: { leute: 1, milte: 6, honour: 6 }, bleibt: 'er', dann: 'Das Kind schreit nicht. So hat die Wache es noch nie erlebt.' },
      { txt: 'Nimm es mit. Und nimm das hier für den Weg.', kurz: 'mit dem Kind ziehen lassen', ton: 'g', kostet: { gold: 25 }, bringt: { triuwe: 6, maze: 3, pop: [2, 3, 'Zwei gehen zusammen heim'] }, dann: 'Sie gehen zu zweit durchs Tor. Die Wache sieht ihnen nach, bis es wirklich nichts mehr zu sehen gibt.' },
      { txt: 'Es hat hier alles. Du hast es fortgegeben.', kurz: 'das Kind nicht hergegeben', ton: 'h', bringt: { staete: 4, milte: -8, pop: [-2, 3, 'Die Frau am Tor'] }, saat: 'erstes_wort', dann: 'Sie steht noch drei Tage vor dem Tor. Am vierten liegt nur noch das blaue Tuch da.' },
    ],
  },
};

// ---------- Was daraus wird ----------
export const SAAT = {
  neue: { n: 'Die vier Neuen leben sich ein.', in: [6, 12], los: [
    { w: 3, kurz: 'einer war Steinmetz', bild: 'stone', txt: 'Der Stillste der vier Neuen ist Steinmetz. Er hat in seinen freien Stunden aus Bruch wieder Quader gemacht und entschuldigt sich für den Staub.', bringt: { stone: 20, honour: 4 } },
    { w: 2, ok: krankheit, kurz: 'das Fieber kam mit', bild: 'sick', txt: 'Die vier Neuen haben etwas mitgebracht, das in keinem der Bündel war. Zwei liegen mit Fieber, und die Nachbarn husten schon mit.', bringt: { krank: 3 } },
    { w: 2, kurz: 'Brot an jeder Tür', bild: 'bread', txt: 'Die vier Neuen haben ihr erstes Brot gebacken und an jede Tür eines gelegt. Auch an deine. Es ist noch warm.', bringt: { bread: 8, pop: [2, 4, 'Brot von den Neuen'] } }] },
  wanderer: { n: 'Vier Leute sind mit deinem Brot unterwegs.', in: [10, 18], los: [
    { kurz: 'Grüße aus dem Nachbartal', bild: 'bread', txt: 'Ein Fuhrmann bringt einen Laib und einen Gruß. Die vier mit den Bündeln haben im Nachbartal Arbeit gefunden. Das Brot haben sie nicht vergessen.', bringt: { honour: 5, triuwe: 3 } }] },
  fortgeschickt: { n: 'Vier Leute ziehen weiter und erzählen von dir.', in: [8, 16], los: [
    { w: k => 3 - 2 * k.ruf.h, ok: k => k.raub, kurz: 'sie kannten den Weg', bild: 'bandit', txt: 'Zwei von den vieren, die du fortgeschickt hast, haben doch noch Arbeit gefunden. Bei den Strauchdieben. Den Weg zu dir mussten sie nicht lange suchen.', bringt: { raub: { bandit: 4 } } },
    { w: 3, ok: k => krankheit(k) && k.krank < 2, kurz: 'das Fieber blieb draußen', bild: 'sick', txt: 'Im Nachbarort liegt eine ganze Gasse mit Fieber, seit dort vier Leute mit drei Bündeln eingezogen sind. Bei dir hustet niemand. Man sagt jetzt, du hättest das gewusst.', bringt: { staete: 4, honour: 5, pop: [2, 4, 'Das Fieber blieb draußen'] } },
    { w: 2, kurz: 'der Nachbar hat jetzt einen Steinmetz', bild: 'stone', txt: 'Von den vieren, die du fortgeschickt hast, ist einer Steinmetz. Das weißt du, weil dein Nachbar jetzt baut und jedem erzählt, warum.', bringt: { honour: -4 } }] },
  aufschub: { n: 'Die Müllerin hat Aufschub bis nach der Ernte.', in: [7, 12], los: [
    { w: 3, kurz: 'auf den Tag genau gezahlt', bild: 'gold', txt: 'Die Müllerin hat gezahlt, auf den Tag genau und mit etwas Mehl obendrauf. „Damit das aus der Welt ist“, sagt sie.', bringt: { gold: 36, flour: 2, triuwe: 3 } },
    { w: 2, fall: 'muellerin2' }] },
  wort: { n: 'Das Dorf achtet darauf, ob die Abgaben unten bleiben.', in: [7, 9], merk: k => k.p.tax, los: [
    { ok: (k, s) => k.p.tax > (s.x ?? 9), kurz: 'das Versprechen gebrochen', bild: 'tax', txt: 'Du hattest die Abgaben gesenkt und wieder angehoben. Jemand hat beide Tage ans Burgtor geschrieben, mit einem Pfeil dazwischen.', bringt: { triuwe: -6, pop: [-3, 4, 'Ein gebrochenes Versprechen'] } },
    { ok: (k, s) => k.p.tax <= (s.x ?? 9), kurz: 'Wort gehalten', bild: 'triuwe', txt: 'Die Abgaben sind unten geblieben, wie versprochen. Im Dorf hatten sie darauf gewettet. Die meisten haben gewonnen.', bringt: { triuwe: 5, honour: 6 } }] },
  duenn: { n: 'Die Müllerin hat gezahlt und nichts gesagt.', in: [6, 9], los: [
    { w: 1, kurz: 'es knirscht im Brot', bild: 'flour', txt: 'Das Mehl ist neuerdings sehr weiß und knirscht beim Kauen. Die Müllerin nennt es eine neue Mischung.', kostet: { speise: 10 }, bringt: { pop: [-1, 3, 'Es knirscht im Brot'] } },
    { w: 1, kurz: 'sie mahlt es sich von der Seele', bild: 'b:mill', txt: 'Die Müllerin ist dir noch böse, aber sie lässt es am Korn aus. So fein war das Mehl noch nie, und so viel auch nicht.', bringt: { flour: 4 } }] },
  raten: { n: 'Die Müllerin zahlt in Raten.', in: [10, 16], los: [
    { kurz: 'die letzte Rate ist da', bild: 'gold', txt: 'Heute kam die letzte Rate von der Müllerin. Sie hat einen Strich darunter gezogen und dann, weil es so schön war, noch einen.', bringt: { gold: 50, triuwe: 4 } }] },
  kalb: { n: 'Die Kuh wird runder.', in: [10, 16], los: [{ fall: 'kuh2' }] },
  lied_topf: { n: 'Der Spielmann arbeitet an einem Lied über deine Küche.', in: [6, 12], los: [
    { w: 3, kurz: 'ein Lied über den vollen Topf', bild: 'music', txt: 'Im Nachbartal singt man jetzt „Das Haus mit dem vollen Topf“, und gemeint ist deines. Zwei Leute sind dem Lied schon nachgegangen.', bringt: { honour: 9, leute: 2 } },
    { w: 1, kurz: 'er ist einfach geblieben', bild: 'b:stage', txt: 'Die drei Wochen sind um, und der Spielmann sitzt noch immer in der Küche. Er sagt, er suche das letzte Reimwort. Es ist „Suppe“.', kostet: { speise: 8 }, bringt: { pop: [2, 3, 'Der Spielmann ist noch da'] } }] },
  lied_muenze: { n: 'Ein Spielmann trägt deine Münze ins Nachbartal.', in: [7, 12], los: [
    { kurz: 'ein sachliches Lied', bild: 'music', txt: 'Der Spielmann singt im Nachbartal von einer Burg, auf der man ihn höflich und an der Tür bezahlt hat. Es ist ein sehr sachliches Lied.', bringt: { honour: 4, maze: 3 } }] },
  lied_spott: { n: 'Irgendwo sucht jemand ein Reimwort auf dich.', in: [6, 12], los: [
    { w: 2, kurz: 'das Lied vom leeren Topf', bild: 'music', txt: 'Im Nachbartal kommt ein Lied gut an, in dem du vorkommst. Im Kehrreim klappert ein leerer Topf, und alle klappern mit.', bringt: { honour: -4, pop: [-2, 3, 'Das Lied vom leeren Topf'] } },
    { w: k => 2 + 3 * k.ruf.h, kurz: 'Spott als Empfehlung', bild: 'people', txt: 'Im Nachbartal singt man ein Spottlied über eine Burg, auf der sogar die Hähne pünktlich sind. Zwei Handwerker haben gefragt, wo genau das ist. Sie wohnen jetzt bei dir.', bringt: { leute: 2, zuht: 4, honour: 3 } },
    { w: 3, fall: 'spielmann2' }] },
  stiefel: { n: 'Am Feuer sitzt einer in deinen alten Stiefeln.', in: [8, 16], los: [
    { w: 2, kurz: 'ein Beutel für die Stiefel', bild: 'gold', txt: 'Der Mann mit deinen Stiefeln ist weitergezogen. Unter der Bank am Feuer lag ein Beutel, und mit Kohle stand darauf: für die Stiefel.', bringt: { gold: 55, honour: 5 } },
    { w: 2, ok: k => !k.heide, kurz: 'es war der Bruder des Abts', bild: 'faith', txt: 'Der Bettler vom Winter war der Bruder des Abts, auf Bußgang. Im Kloster weiß man jetzt, wie warm die Wand hinter deiner Küche ist.', bringt: { triuwe: 5, gefallen: 'abt' } },
    { w: 1, kurz: 'er ist geblieben', bild: 'people', txt: 'Der Bettler vom Winter ist geblieben. Er schnitzt Löffel, und inzwischen gibt es im Dorf mehr Löffel als Suppe.', bringt: { leute: 1, pop: [1, 3, 'Löffel für alle'] } }] },
  schleichweg: { n: 'Jemand kennt jetzt den Weg zum Kornspeicher.', in: [6, 10], los: [
    { w: k => (k.hat('guardhouse') ? 1 : 3) - k.ruf.h, kurz: 'ein Brett am Speicher ist lose', bild: 'crime', txt: 'Im Kornspeicher fehlt das Beste, und an der Rückwand ist ein Brett lose. Der Bettler, den du fortgeschickt hast, hatte sich den Weg gemerkt.', kostet: { speise: 12 }, bringt: { dieb: 1 } },
    { w: k => (k.hat('guardhouse') ? 3 : 1) + 2 * k.ruf.h, kurz: 'das Brett war schon vorher lose', bild: 'zuht', txt: 'Der Bettler hatte sich den Kornspeicher so genau angesehen, weil dort längst ein Brett lose war. Deine Wache hat dahinter zwei Knechte gefunden, beide sehr satt. Seitdem hält der Vorrat länger.', bringt: { apple: 8, cheese: 5, zuht: 4 } }] },
  weihe: { n: 'Der Abt baut an seiner Kapelle.', in: [10, 16], los: [
    { kurz: 'die Kapelle ist geweiht', bild: 'b:chapel', txt: 'Die Kapelle steht. Zur Weihe hat der Abt das ganze Dorf gesegnet, zweimal sogar, weil der Chor so schön war. Dein Wappen hängt genau auf Augenhöhe.', bringt: { segen: 40, honour: 7 } }] },
  predigt: { n: 'Der Abt schreibt an seiner Sonntagspredigt.', in: [6, 8], los: [
    { w: 1, kurz: 'der Abt predigt im Freien', bild: 'faith', txt: 'Der Abt predigt jetzt wirklich im Freien, und das halbe Tal kommt. Draußen hört man ihn besser, und man kann früher gehen.', bringt: { segen: 30, triuwe: 4, honour: 5 } },
    { w: 1, kurz: 'eine Predigt über dich', bild: 'faith', txt: 'Die Predigt am Sonntag handelte von einem großen Haus und einem Herzen aus Stein. Alle haben sich nach deinem Platz umgedreht.', bringt: { triuwe: -3, pop: [-2, 3, 'Eine Predigt über dich'] } }] },
  ladung: { n: 'Im Kornspeicher liegt sehr günstiger Käse.', in: [6, 8], los: [
    { w: 3, kurz: 'der Käse war nicht allein', bild: 'ev:beetles', txt: 'Der Käse vom Händler war nicht allein. Was darin wohnte, hat sich im ganzen Speicher umgesehen und ist geblieben.', bringt: { ereignis: 'beetles' } },
    { w: 3, kurz: 'ein Beutel im Laib', bild: 'gold', txt: 'In einem der Laibe vom Händler steckte ein Beutel mit Gold. Entweder ist das ein sehr alter Brauch, oder jemand sucht ihn gerade.', bringt: { gold: 80 }, saat: 'beutel' },
    { w: 2, kurz: 'einfach guter Käse', bild: 'cheese', txt: 'Der Käse vom Händler ist gut. Er ist so gut, dass der Burgwart seit Wochen nach dem Haken sucht.', bringt: { pop: [2, 3, 'Wirklich guter Käse'] } }] },
  beutel: { n: 'Jemand vermisst einen Beutel.', in: [6, 10], los: [{ fall: 'haendler2' }] },
  ostwind: { n: 'Dein Nachbar hat günstig Käse gekauft.', in: [6, 9], los: [
    { kurz: 'der Nachbar lüftet', bild: 'cheese', txt: 'Dein Nachbar hat den ganzen Karren Käse gekauft. Seitdem stehen dort drüben alle Fenster offen, und bei Ostwind weiß man auch, warum.', bringt: { honour: 4, pop: [1, 3, 'Gut, dass wir den nicht haben'] } }] },
  gewohnheit: { n: 'Der Hauptmann weiß jetzt, dass du pünktlich zahlst.', in: [8, 13], los: [{ fall: 'hauptmann2' }] },
  drohung: { n: 'Der Hauptmann hat gesagt, du hörst von ihm.', in: [6, 9], los: [
    { w: k => Math.max(0.6, 3.5 - k.heer / 8 - 3 * k.ruf.h), ok: k => k.raub, kurz: 'er hat Wort gehalten', bild: 'bandit', txt: 'Der Hauptmann hat Wort gehalten, man hört von ihm. Seine Leute sind auf dem Weg zu deinen Höfen.', bringt: { raub: { bandit: 5 } } },
    { w: k => 1 + k.heer / 6 + 2 * k.ruf.h, ok: k => k.heer >= 4, kurz: 'er hat die Wachen gezählt', bild: 'staete', txt: 'Der Hauptmann war mit seinen Leuten schon am Waldrand. Dort hat er deine Wachen gezählt, zweimal, und ist wieder umgekehrt.', bringt: { staete: 4, honour: 6 } },
    { w: k => 1.5 + k.ruf.h, kurz: 'zwei seiner Leute sind geblieben', bild: 'spearman', txt: 'Zwei von den Leuten des Hauptmanns stehen vor dem Tor und wollen in deinen Dienst. Wer sich nicht erpressen lässt, sagen sie, der zahlt auch pünktlich.', bringt: { knechte: { spearman: 2 }, staete: 3 } },
    { w: 1, kurz: 'nur Worte', bild: 'voice', txt: 'Vom Hauptmann hat niemand mehr gehört. Drohungen sind eben das Einzige, was er umsonst verteilt.', bringt: { staete: 3 } }] },
  zweitebitte: { n: 'Über die andere Hälfte der Steuer wird noch geredet.', in: [7, 12], los: [
    { w: 3, kurz: 'die andere Hälfte ist vergessen', bild: 'order', txt: 'Der Landesherr hat deine andere Hälfte vergessen. Sein Schreiber hat ihm dabei geholfen, gegen eine kleine Gebühr.', kostet: { gold: 12 }, bringt: { maze: 3 } },
    { w: 2, fall: 'steuer2' }] },
  zufuss: { n: 'Dein Gold ist angeblich zu Fuß unterwegs.', in: [7, 12], los: [
    { w: 4, fall: 'steuer2' },
    { w: 1, kurz: 'das Gold ist „angekommen“', bild: 'order', txt: 'Der Landesherr bestätigt den Eingang deiner Sondersteuer. Jemand in seiner Kanzlei hat sich verzählt, und du wirst ihn nicht darauf hinweisen.', bringt: { honour: 4, staete: 3 } }] },
  ungnade: { n: 'Der Landesherr kennt jetzt deinen Satz. Wörtlich.', in: [7, 12], los: [
    { kurz: 'in Ungnade gefallen', bild: 'order', txt: 'Der Landesherr hat dich bei Tisch nicht erwähnt, und alle haben es bemerkt. Zwei Händler machen seitdem einen Bogen um deine Burg.', kostet: { gold: 50 }, bringt: { honour: -6 } }] },
  kraeuter: { n: 'Die Kräuterfrau richtet ihre Hütte ein.', in: [7, 13], los: [
    { w: 3, kurz: 'Salbe, heimlich geholt', bild: 'b:healer', txt: 'Seit die Kräuterfrau am Bach wohnt, hustet dort niemand mehr. Wer am lautesten getuschelt hat, holt jetzt nach Einbruch der Dunkelheit Salbe.', bringt: { heilt: 1, honour: 4, pop: [2, 4, 'Salbe von der Kräuterfrau'] } },
    { w: (k, s) => (s.v?.[2] === 1 ? 1 : 3), fall: 'hexe' }] },
  floetenlohn: { n: 'Der Rattenfänger merkt sich, wer ihm etwas verspricht.', in: [6, 8], los: [{ fall: 'lohn' }] },
  floete: { n: 'Der Rattenfänger ist noch nicht weitergezogen.', in: [6, 7], los: [
    { w: 2, kurz: 'drei leere Betten', bild: 'people', txt: 'Heute früh zog eine Flöte durchs Dorf, und drei Kinder zogen hinterher. Sie lernen jetzt Musik, sagen die Mütter. Sie sagen es mit schmalen Lippen.', bringt: { leute: -3, pop: [-3, 4, 'Drei leere Betten'] } },
    { w: 2, kurz: 'es war ein Schlaflied', bild: 'music', txt: 'Der Rattenfänger hat die ganze Nacht unter deinem Fenster gespielt. Es war ein Schlaflied. Das Dorf hat bis Mittag verschlafen, und du auch. Mehr ist nicht passiert, und das ist fast unheimlich.', bringt: { zuht: -3, pop: [1, 2, 'Alle haben ausgeschlafen'] } },
    { w: 2, ok: k => k.w.opt.rats, kurz: 'sie sind zurück', bild: 'rats', txt: 'Der Rattenfänger hat noch einmal gespielt, diesmal rückwärts. Die Ratten sind wieder da und haben die Verwandtschaft mitgebracht.', bringt: { ereignis: 'rats' } }] },
  welpen: { n: 'Der rechnende Hund hat im Dorf Bekanntschaft gemacht.', in: [8, 12], los: [
    { kurz: 'fünf Welpen', bild: 'hound', txt: 'Der rechnende Hund ist weitergezogen. Geblieben sind fünf Welpen, die bisher nur bis zwei kommen.', bringt: { milte: 3, pop: [2, 4, 'Fünf Welpen'] } }] },
  pruefung: { n: 'Ein Hund prüft deine Bücher.', in: [6, 8], los: [
    { w: 3, kurz: 'elfmal gebellt', bild: 'gold', txt: 'Der Hund hat elfmal gebellt, im Buch stand acht. Der Schreiber hat den Fehler inzwischen gefunden. Er lag unter seiner Matratze.', bringt: { gold: 65, zuht: 4 } },
    { w: 2, kurz: 'das Buch ist gefressen', bild: 'hound', txt: 'Der Hund hat das Rechnungsbuch gefressen. Der Gaukler sagt, es habe ohnehin nicht gestimmt.', kostet: { gold: 20 }, bringt: { pop: [2, 3, 'Der Hund und das Buch'] } }] },
  grube: { n: 'In deinem Hof wird gegraben.', in: [6, 10], los: [
    { w: 2, kurz: 'ein Topf mit Münzen', bild: 'gold', txt: 'Drei Schritt tief lag ein Topf mit Münzen. Auf jeder ist ein Kaiser, den niemand mehr kennt. Das Gold ist trotzdem freundlich geblieben.', bringt: { gold: 110, honour: 4 } },
    { w: 2, kurz: 'Großvaters Keller', bild: 'ale', txt: 'Der Schatz war ein Keller. Er ist trocken, kühl und schon eingerichtet, mit einer Reihe Fässer. Der Großvater wusste genau, was sich lohnt.', bringt: { ale: 10, pop: [2, 3, 'Großvaters Keller'] } },
    { w: 1, kurz: 'eine zweite Karte', bild: 'map', txt: 'Gefunden wurde eine zweite Karte. Darauf steht: „Nicht hier.“ Der Alte hat erst geweint, dann gelacht und dann um einen Vorschuss gebeten.', bringt: { pop: [2, 3, 'Die zweite Karte'] } },
    { w: 2, fall: 'steinkopf' }] },
  halbegrube: { n: 'Der Alte gräbt noch. Allein.', in: [9, 16], los: [
    { w: 2, kurz: 'die Hälfte vom Schatz', bild: 'gold', txt: 'Der Alte hat etwas gefunden und teilt wie vereinbart. Er teilt so genau, dass er die letzte Münze durchgesägt hat.', bringt: { gold: 80, triuwe: 3 } },
    { w: 2, kurz: 'kein Schatz, aber Wasser', bild: 'b:well', txt: 'Einen Schatz hat der Alte nicht gefunden, aber Wasser. Er habe immer gesagt, dass hier etwas Wertvolles liegt.', bringt: { maze: 3, pop: [2, 4, 'Ein neuer Brunnen'] } }] },
  ritterwort: { n: 'Ein Ritter erzählt unterwegs, wo es gut schmeckt.', in: [9, 16], los: [
    { kurz: 'ein gutes Wort bei Hofe', bild: 'honour', txt: 'Der Ritter ohne Pferd hat wieder eines. Bei Hofe erzählt er, auf deiner Burg habe man ihn erst nach dem Hunger gefragt und dann nach dem Schwert.', bringt: { honour: 9 } }] },
  zahn: { n: 'Die Pilger kommen auf dem Rückweg wieder vorbei.', in: [8, 14], los: [
    { w: 3, kurz: 'ein Splitter vom Zahn', bild: 'faith', txt: 'Die Pilger haben dir etwas mitgebracht, einen Splitter vom heiligen Zahn. Der Bader hält ihn für ein Stück Löffel. Das Dorf hat ihn überstimmt.', bringt: { segen: 25, honour: 5 } },
    { w: 1, ok: krankheit, kurz: 'mehrstimmiger Husten', bild: 'sick', txt: 'Die Pilger waren auf dem Rückweg wieder da. Sie haben im Hof geschlafen, gesungen und gehustet. Das Husten war mehrstimmig.', bringt: { krank: 2, triuwe: 3 } }] },
  schuetze: { n: 'Ein Wilddieb weiß jetzt, dass du nachsichtig bist.', in: [7, 14], los: [
    { w: 3, kurz: 'in deinen Dienst getreten', bild: 'archer', txt: 'Der Wilddieb, den du laufen ließest, steht am Tor, mit Bogen und Schwager. Sie möchten in deinen Dienst. Gezielt wird nur noch auf Befehl.', bringt: { knechte: { archer: 2 } } },
    { w: 2, kurz: 'ein längerer Mantel', bild: 'deer', txt: 'Im Wald fehlen wieder Rehe. Der Wilddieb, den du laufen ließest, hat sich einen längeren Mantel machen lassen.', bringt: { zuht: -4, honour: -3 } }] },
  wildhueter: { n: 'Dein Wildhüter fängt gerade erst an.', in: [6, 12], los: [
    { kurz: 'ein guter Wildhüter', bild: 'meat', txt: 'Dein neuer Wildhüter kennt jeden Schleichweg und jeden, der ihn benutzt. Er muss es ja wissen. Zum Einstand hängt ein Hirsch in deiner Küche.', bringt: { meat: 11, zuht: 4 } }] },
  waldbande: { n: 'Ein Verbannter sitzt im Wald und denkt nach.', in: [8, 14], los: [
    { w: k => 2.5 - 2 * k.ruf.h, ok: k => k.raub, kurz: 'der Verbannte ist zurück', bild: 'poacher', txt: 'Der Verbannte ist zurück, und er hat im Wald Freunde gefunden. Auf Rehe schießen sie nicht mehr.', bringt: { raub: { poacher: 2, bandit: 2 } } },
    { w: k => 2.5 + 2 * k.ruf.h, kurz: 'Ruhe im Herrenwald', bild: 'deer', txt: 'Seit der Wilddieb fort ist, geht niemand mehr mit einem Bogen in deinen Wald. Die Hirsche haben das zuerst gemerkt. Sie kommen jetzt bis an den Zaun, und der Jäger auch.', bringt: { meat: 16, zuht: 3 } },
    { w: 2, kurz: 'drüben wird gut gegessen', bild: 'deer', txt: 'Der Mann, den du verbannt hast, führt jetzt im Nachbartal die Jagd. Man isst dort sehr gut. Seine Kinder hat er nachgeholt, und sie fragen abends nichts mehr.', bringt: { honour: -3 } }] },
  gans: { n: 'Die begnadigte Gans wohnt jetzt im Burghof.', in: [8, 14], los: [
    { w: 3, kurz: 'die Gans schlägt Alarm', bild: 'ev:geese', txt: 'Mitten in der Nacht hat die begnadigte Gans so geschrien, dass ein Dieb seine Leiter vergaß und den Sack auch. Der Burgwart hat ihr persönlich Hafer gebracht.', bringt: { gold: 25, zuht: 5, honour: 5 } },
    { w: 2, ok: k => k.hat('market'), kurz: 'Besuch für die Gans', bild: 'ev:geese', txt: 'Die begnadigte Gans hat Besuch bekommen. Offenbar spricht sich herum, dass man hier alt werden kann.', bringt: { ereignis: 'geese' } }] },
  gaenseschule: { n: 'Ein Kind hütet zur Strafe alle Gänse.', in: [10, 18], los: [
    { kurz: 'Gänse in Zweierreihe', bild: 'ev:geese', txt: 'Das Kind, das zur Strafe Gänse hütet, hat inzwischen zwei Gehilfen und eine Warteliste. Die Gänse gehen in Zweierreihe.', bringt: { zuht: 3, pop: [2, 4, 'Gänse in Zweierreihe'] } }] },
  meisterstueck: { n: 'Die Zunft arbeitet heimlich an etwas.', in: [8, 14], los: [
    { kurz: 'ein Meisterstück', bild: 'smiths', txt: 'Die Zunft bedankt sich für das Fest mit einer Kiste Eisen, einem Stapel Balken und einem Meisterstück, das niemand benutzen darf.', bringt: { iron: 2, wood: 8, honour: 5 } }] },
  soehne: { n: 'Zwei Familien essen an deinem Tisch.', in: [12, 22], los: [
    { kurz: 'zwei Söhne am Tor', bild: 'spearman', txt: 'Zwei Söhne der Witwen sind groß genug für einen Spieß und wollen zu deinen Leuten. Die Helme haben ihre Mütter ausgesucht, eine Nummer zu groß.', bringt: { knechte: { spearman: 2 }, triuwe: 3 } }] },
  brueckengeld: { n: 'Die neue Brücke spricht sich im Tal herum.', in: [8, 14], los: [
    { kurz: 'Brückengeld', bild: 'b:bridge', txt: 'Über die neue Brücke kommen jetzt auch Händler. Sie zahlen Brückengeld und schimpfen laut darüber, kommen aber jede Woche wieder.', bringt: { gold: 85, honour: 4 } }] },
  steg: { n: 'Der Dorfälteste wartet auf das erste Hochwasser.', in: [8, 16], los: [
    { w: 3, kurz: 'der Steg hält', bild: 'fish', txt: 'Der Steg hält. Der Dorfälteste prüft ihn jeden Morgen, indem er sich daraufstellt und angelt.', bringt: { fish: 12, maze: 3 } },
    { w: 2, kurz: 'der Steg ist verreist', bild: 'b:bridge', txt: 'Das Hochwasser hat den Steg ein gutes Stück mitgenommen, bis ins Nachbartal. Dort liegt er jetzt richtig herum und wird gern benutzt.', bringt: { honour: 3, pop: [-1, 3, 'Der Steg ist fort'] } }] },
  fron: { n: 'Das Dorf baut seine Brücke. Ohne ein Wort.', in: [8, 14], los: [
    { w: 3, kurz: 'die Brücke steht', bild: 'b:bridge', txt: 'Die Brücke steht. Das Dorf hat sie ohne dein Gold gebaut und ohne ein gutes Wort über dich. Sie hält, und das Brückengeld landet trotzdem bei dir.', bringt: { gold: 70, staete: 4 } },
    { w: 1, kurz: 'ein Balken mit deinem Namen', bild: 'wood', txt: 'Die Brücke des Dorfs ist ein einzelner Balken. In die Mitte haben sie deinen Namen geschnitzt. Wer hinüberwill, muss auf ihn treten, und es wollen erstaunlich viele hinüber.', bringt: { honour: -4, pop: [2, 3, 'Ein Name zum Drauftreten'] } }] },
  sturmlaeuten: { n: 'Die neue Glocke wartet auf ihre erste Nacht.', in: [9, 18], los: [
    { kurz: 'die Glocke hat gewarnt', bild: 'fire', txt: 'Heute Nacht hat die neue Glocke Sturm geläutet, weil es in einem Strohdach glomm. Bis du am Fenster warst, hatte das Dorf schon gelöscht.', bringt: { loescht: 1, honour: 4, triuwe: 4, pop: [2, 4, 'Die Glocke hat gewarnt'] } }] },
  brett: { n: 'Das Brett mit den Forderungen lehnt noch am Tor.', in: [6, 8], los: [
    { ok: k => k.p.pop >= 55, kurz: 'eine Bank aus dem Brett', bild: 'pop', txt: 'Das Brett vom Tor ist verschwunden. Jemand hat daraus eine Bank gebaut. Man sitzt gut darauf, sagt der Sprecher, und er sitzt oft darauf.', bringt: { pop: [2, 3, 'Aus dem Brett wurde eine Bank'] } },
    { w: k => 1 + k.heer / 6 + 2 * k.ruf.h, ok: k => k.p.pop < 55, kurz: 'das Brett ist umgefallen', bild: 'zuht', txt: 'Das Brett mit den Forderungen ist umgefallen, und niemand hat es wieder aufgestellt. Der Sprecher grüßt jetzt zuerst. Er grüßt sehr genau.', bringt: { zuht: 4, staete: 3 } },
    { w: 2, ok: k => k.p.pop < 55, kurz: 'zwei leere Kammern', bild: 'people', txt: 'Über Nacht sind zwei Leute mit Sack und Pack verschwunden. Das Brett haben sie stehen lassen. Es steht jetzt etwas Neues darauf, und es ist kein Dank.', bringt: { leute: -2, honour: -4 } }] },
  braeutigam: { n: 'Drüben sucht jemand einen Knecht.', in: [6, 10], los: [
    { w: 3, fall: 'vogt' },
    { w: 2, kurz: 'niemand hat gefragt', bild: 'ev:wedding', txt: 'Bis heute hat niemand nach dem Bräutigam gefragt. Er dreht sich auch nicht mehr um, außer nach seiner Frau.', bringt: { honour: 3, pop: [2, 3, 'Ein glücklicher Haushalt'] } }] },
  jahrundtag: { n: 'Eine Braut zählt die Tage.', in: [12, 13], los: [
    { kurz: 'Jahr und Tag sind um', bild: 'ev:wedding', txt: 'Auf den Tag genau nach Jahr und Tag stand der Bräutigam wieder am Tor, mit Blumen in der Hand und Blasen an den Füßen. Geheiratet wurde noch am selben Abend. Dich hat niemand eingeladen.', bringt: { leute: 1, pop: [2, 3, 'Er ist wieder da'] } }] },
  knappe: { n: 'Im Stall lernt ein Junge reiten. Vorerst auf einem Fass.', in: [20, 30], los: [
    { kurz: 'aus dem Topf wurde ein Helm', bild: 'swordsman', txt: 'Der Junge mit dem Topf ist einen Kopf größer und trägt jetzt einen richtigen Helm. Er meldet sich zum Dienst. Das Holzschwert hängt über seinem Bett.', bringt: { knechte: { swordsman: 1 }, honour: 5 } }] },
  zaunritter: { n: 'Ein Junge repariert Zäune. Vorerst nur den eigenen.', in: [9, 16], los: [
    { kurz: 'der Zaunritter', bild: 'repair', txt: 'Der Junge mit dem Holzschwert hat nicht nur seinen Zaun geflickt, sondern auch alles, was ihm danach schief vorkam. Im Dorf heißt er der Zaunritter, und er hört darauf.', bringt: { flickt: 1, pop: [1, 4, 'Der Zaunritter'] } }] },
  kaltestuben: { n: 'Im Dorf verheizen sie den dritten Stuhl.', in: [6, 8], los: [
    { w: 1, ok: krankheit, kurz: 'Fieber in den kalten Stuben', bild: 'sick', txt: 'In den kalten Stuben hat sich das Fieber eingerichtet. Es ist dort der einzige Gast, der gern bleibt.', bringt: { krank: 2 } },
    { w: 2, kurz: 'alle an einem Feuer', bild: 'fire', txt: 'Den dritten Stuhl hat niemand verheizt. Das Dorf sitzt abends jetzt in einer einzigen Stube, an einem Feuer, und erzählt sich Geschichten. Du kommst darin vor.', bringt: { honour: -3, pop: [2, 3, 'Alle an einem Feuer'] } },
    { w: 1, kurz: 'der Herrenwald ist lichter', bild: 'wood', txt: 'Dein Holzlager ist über Nacht lichter geworden. Niemand hat etwas gesehen, und alle haben es warm.', kostet: { wood: 14 }, bringt: { zuht: -3 } }] },
  herde: { n: 'Zwei Hunde passen auf die Herde auf.', in: [7, 12], los: [
    { kurz: 'wieder zwanzig Schafe', bild: 'b:sheep', txt: 'Die Herde ist wieder bei zwanzig. Der Schäfer schickt Wolle und Käse und schläft, wie man hört, schon bei der Vier ein.', bringt: { cheese: 10, wool: 4 } }] },
  woelfe: { n: 'Die Wölfe haben sich an den Weg gewöhnt.', in: [6, 8], los: [
    { w: 1, ok: k => k.raub, kurz: 'die Wölfe kommen näher', bild: 'wolf', txt: 'Die Schafe sind weg, der Hunger der Wölfe ist es nicht. Sie sehen sich jetzt bei deinen Höfen um.', bringt: { ereignis: 'wolves' } },
    { w: 2, kurz: 'die Wölfe sind weitergezogen', bild: 'wolf', txt: 'Ohne Schafe war es den Wölfen bei dir zu langweilig. Sie sind ins Nachbartal gezogen. Dort zählt jetzt ein anderer abends bis siebzehn.', bringt: { staete: 3, honour: 3 } },
    { w: 1, kurz: 'der Schäfer ist fort', bild: 'b:sheep', txt: 'Der Schäfer ist mit seinem Stock und ohne Schafe ins Nachbartal gezogen. Dort gibt es Hunde.', bringt: { leute: -1, honour: -3 } }] },
  blech: { n: 'Das Falschgeld macht seine Runde.', in: [6, 10], los: [
    { w: 1, kurz: 'das Blech ist wieder da', bild: 'gold', txt: 'Die falschen Münzen haben eine Runde durchs Tal gemacht und sind mit den Abgaben wieder bei dir gelandet. Alle auf einmal.', kostet: { gold: 60 }, bringt: { pop: [-2, 3, 'Blech in der Kasse'] } },
    { w: 1, kurz: 'das Blech ist weit gekommen', bild: 'gold', txt: 'Gestern wollte ein Fuhrmann aus dem übernächsten Tal mit deinen falschen Münzen bezahlen. Du hast sehr höflich abgelehnt und ihm geraten, sie weiterzugeben. In kleinen Mengen.', bringt: { maze: -3 } }] },
  faelscher: { n: 'Die Wache sucht jemanden mit guter Laune.', in: [6, 11], los: [
    { w: 1, kurz: 'elf fröhliche Unschuldige', bild: 'crime', txt: 'Die Wache hat elf Leute mit guter Laune verhört. Der Fälscher war nicht dabei, und gute Laune hat seitdem auch keiner mehr.', bringt: { zuht: 3, pop: [-1, 3, 'Verhör wegen guter Laune'] } },
    { w: 3, kurz: 'der Fälscher ist gefasst', bild: 'crime', txt: 'Der Fälscher ist gefasst. Er ist Kesselflicker, sehr begabt und möchte sich bessern. In seinem Keller lag auch echtes Gold.', bringt: { gold: 75, zuht: 4 } }] },
  pilgerstrom: { n: 'Das Wunder spricht sich herum.', in: [6, 10], los: [
    { w: 3, kurz: 'Pilger aus drei Tälern', bild: 'candle', txt: 'Zur Kerze kommen Pilger aus drei Tälern. Sie schlafen im Heu, spenden reichlich und fragen, ob man einmal pusten darf.', bringt: { gold: 80, triuwe: 3 } },
    { w: 2, fall: 'wunder2' }] },
  opferstock: { n: 'Der Opferstock füllt sich.', in: [7, 12], los: [
    { w: 1, kurz: 'der Opferstock ist voll', bild: 'gold', txt: 'Der Opferstock ist voll, und die Kerze ist so lang wie am ersten Tag. Der Kerzenzieher hat seinen Lohn den Armen gegeben. Er sagt nicht, warum.', bringt: { gold: 90 } },
    { w: 1, kurz: 'zwei Kerzen zugleich', bild: 'candle', txt: 'Heute Morgen standen zwei wundersame Kerzen nebeneinander. Der Kerzenzieher hatte vergessen, die alte mitzunehmen. Drei Täler rechnen gerade nach.', bringt: { honour: -8, pop: [-2, 4, 'Zwei Kerzen zugleich'] } }] },
  haufen: { n: 'Der Haufen beim Backhaus wächst.', in: [6, 7], los: [
    { ok: k => k.w.opt.rats, kurz: 'der Haufen hat Beine bekommen', bild: 'rats', txt: 'Der Haufen beim Backhaus, über den niemand reden wollte, hat Beine bekommen. Viele kleine, und hinten hängen Schwänze dran.', bringt: { ereignis: 'rats' } },
    { ok: k => !k.w.opt.rats, kurz: 'die Hühner sind weggezogen', bild: 'waste', txt: 'Vom Haufen beim Backhaus sind jetzt sogar die Hühner weggezogen. Im Dorf gilt das als Urteil.', bringt: { pop: [-2, 3, 'Ein Dorf hält die Luft an'] } }] },
  mutter: { n: 'Das Kind aus dem Korb hat jetzt einen Löffel und eine Meinung.', in: [14, 24], los: [{ fall: 'mutter' }] },
  erstes_wort: { n: 'Auf der Burg lernt jemand sprechen.', in: [12, 20], los: [
    { kurz: 'das erste Wort', bild: 'homes', txt: 'Das Kind aus dem Korb hat sein erstes Wort gesagt. Es war „Tor“. Die Wache hat sich den Helm tief ins Gesicht gezogen und behauptet, es habe hineingeregnet.', bringt: { honour: 6, pop: [2, 4, 'Das erste Wort'] } }] },
  klosterkind: { n: 'Im Kloster ist eine Stimme dazugekommen. Sie schreit.', in: [12, 22], los: [
    { kurz: 'eine neue Stimme im Chor', bild: 'faith', txt: 'Das Kind, das du dem Abt geschickt hast, schreit jede Nacht zur selben Stunde. Der Abt lässt danach die Glocke läuten. Seitdem gilt sein Kloster als besonders fromm.', bringt: { triuwe: 4, honour: 5 } }] },
  katze: { n: 'Die Katze denkt über die Sache mit den Ratten nach.', in: [6, 8], los: [
    { w: 3, kurz: 'sieben Ratten auf der Schwelle', bild: 'rats', txt: 'Heute Morgen lagen sieben Ratten auf deiner Schwelle, der Größe nach geordnet. Die Katze saß daneben und sah dich an wie einen Schuldner.', bringt: { ratten: 1, pop: [1, 3, 'Die Katze arbeitet'] } },
    { w: 2, kurz: 'ein Waffenstillstand im Speicher', bild: 'cheese', txt: 'Die Katze und die Ratten haben sich geeinigt. Sie bekommt die Milch, die Ratten bekommen den Käse, und du bekommst den Rest.', kostet: { speise: 10 }, bringt: { maze: -3 } }] },
  zettel: { n: 'Deine Leute drehen einen alten Zettel hin und her.', in: [6, 10], los: [
    { w: 3, kurz: 'das Kreuz war echt', bild: 'gold', txt: 'Deine Leute haben den Zettel dreimal gedreht und beim vierten Mal gegraben. Das Kreuz war echt, der Topf darunter auch. Der Alte steht jetzt manchmal am Tor und zählt laut bis zehn.', bringt: { gold: 85 } },
    { w: 2, kurz: 'eine Einkaufsliste', bild: 'dig', txt: 'Der Zettel war eine Einkaufsliste: Rüben, Speck, ein Seil. Deine Leute haben trotzdem drei Löcher gegraben, der Ordnung halber.', bringt: { maze: -3, pop: [2, 3, 'Drei Löcher im Burghof'] } }] },
  sonntag: { n: 'Der Burgwart hat Gans gegessen, mit Äpfeln.', in: [6, 9], los: [
    { w: 3, kurz: 'der Burgwart zeigt sich dankbar', bild: 'guard', txt: 'Nach der Gans hat der Burgwart drei Nächte selbst Wache gestanden, aus Dankbarkeit. In der dritten lief ihm ein Einbrecher in die Arme, mitsamt der Beute eines ganzen Jahres.', bringt: { gold: 50, zuht: 4 } },
    { w: 1, ok: k => k.hat('market'), kurz: 'das Gatter steht offen', bild: 'ev:geese', txt: 'Jemand hat den Gänsen gezeigt, wie das Gatter aufgeht. Der Burgwart hat einen Verdacht. Der Verdacht reicht ihm bis zur Hüfte und schweigt ihn an.', bringt: { ereignis: 'geese' } }] },
  furchen: { n: 'Ein Junge pflügt. Sehr gerade.', in: [9, 16], los: [
    { kurz: 'Furchen in Schlachtordnung', bild: 'wheat', txt: 'Der Junge mit dem Holzschwert pflügt jetzt, und er pflügt in Schlachtordnung. Der Ochse hört auf „Vorwärts“. So viel hat dieser Acker noch nie getragen.', bringt: { wheat: 8, cabbage: 8, honour: 3 } }] },
  tischkerze: { n: 'Auf deinem Tisch brennt ein Wunder.', in: [6, 9], los: [
    { w: 1, kurz: 'sie brennt herunter', bild: 'candle', txt: 'Auf deinem Tisch ist die Wunderkerze in zwei Nächten heruntergebrannt wie jede andere. Im Dorf heißt es jetzt, sie habe dich nicht gemocht.', bringt: { honour: -3, pop: [2, 3, 'Die Kerze mochte ihn nicht'] } },
    { w: 1, kurz: 'der Kerzenzieher hat gestanden', bild: 'candle', txt: 'Der Kerzenzieher hat gestanden, und zwar nachts, mit einem Korb, vor deiner Tür. Zur Buße liefert er jetzt Kerzen, diesmal bei Tag.', bringt: { candle: 7, zuht: 4 } }] },
  duenger: { n: 'Auf deinen Feldern riecht es nach Arbeit.', in: [8, 14], los: [
    { kurz: 'Kraut wie Wagenräder', bild: 'cabbage', txt: 'Auf den Feldern, die den ganzen Haufen abbekommen haben, wächst Kraut, so groß wie Wagenräder. Man sieht ihm nicht an, woher es kommt. Der Bäcker sagt es trotzdem jedem.', bringt: { cabbage: 14, wheat: 4 } }] },
  gewollt: { n: 'Ein Bild deiner Mauer ist auf Wanderschaft.', in: [9, 16], los: [
    { w: 1, kurz: 'eine neue Bauweise', bild: 'masons', txt: 'Drei Baumeister aus der Stadt waren da, um deine schiefe Mauer zu bestaunen. Sie halten sie für eine neue Bauweise und haben für jede Zeichnung bezahlt.', bringt: { gold: 55, honour: 5 } },
    { w: 1, kurz: 'ein Bild im Lehrbuch', bild: 'book', txt: 'Deine Mauer steht jetzt im Lehrbuch der Zunft, gut getroffen und mit einem Pfeil. Das Kapitel handelt von Erdbeben.', bringt: { honour: -4, pop: [2, 3, 'Ein Bild im Lehrbuch'] } }] },
};

// Offene Gefallen: wer dir etwas schuldet und wobei es hilft
export const GEFALLEN = {
  abt: { n: 'Der Abt', bild: 'faith', d: 'Ein Brief von ihm öffnet beim Landesherrn Türen, auch die zur Kasse.' },
  muellerin: { n: 'Die Müllerin', bild: 'b:mill', d: 'Wenn das Brot knapp wird, hat sie noch eine hintere Kammer.' },
  haendler: { n: 'Der Händler', bild: 'merchants', d: 'Beim nächsten Karren zeigt er dir, was unter der Plane liegt.' },
  zunft: { n: 'Die Zunft', bild: 'smiths', d: 'Für das Fest baut sie dir etwas Großes, und zwar umsonst.' },
};

// Wie man über deinen Hof spricht: ergibt sich aus den letzten Antworten
export const RUF = {
  neu: { n: 'Ein unbeschriebenes Blatt', d: 'Noch weiß das Tal nicht, woran es mit dir ist. Ein paar Audienzen, und es weiß es.' },
  m: { n: 'Ein milder Hof', d: 'Wer nichts hat, nimmt den Weg zu dir gern auf sich.' },
  g: { n: 'Ein gerechter Hof', d: 'Man bekommt bei dir nicht immer recht, aber immer Gehör.' },
  h: { n: 'Ein harter Hof', d: 'Man überlegt es sich zweimal, bevor man bei dir klopft. Diebe überlegen es sich dreimal.' },
  l: { n: 'Ein schlauer Hof', d: 'Nach dem Händedruck zählt man bei dir die Finger.' },
  x: { n: 'Ein launischer Hof', d: 'Die Leute fragen vorher den Burgwart, wie du geschlafen hast.' },
  s: { n: 'Ein stiller Hof', d: 'Man klopft, man wartet, man geht wieder.' },
};
export const TON = { m: 'mild', g: 'gerecht', h: 'hart', l: 'schlau', s: 'ohne Antwort' };

// Kapitel im Handbuch, Form wie GUIDE in js/data/texts.js
export const HANDBUCH = { id: 'audienz', n: 'Audienz und Hofbuch', icon: 'order', see: ['keep', 'chapel', 'market', 'guardhouse', 'guild'], txt: [
  'Alle paar Minuten steht jemand vor deiner Hauptburg und will etwas. Über der Minikarte erscheint dann ein Siegel. Ein Klick darauf oder die Taste O führt dich hin und zeigt, worum es geht.',
  'Unter jeder Antwort steht, was sie kostet und was sie bringt. Eine Sanduhr heißt: Das hat ein Nachspiel, und zwar erst in ein paar Wochen. Das Spiel läuft weiter, während du überlegst. Wer gar nicht antwortet, hat auch geantwortet.',
  'Milde bringt Leute, gute Laune und Ehre und kostet Gold und Vorräte. Härte füllt Kasse, Lager und Wehrgang und drückt auf die Stimmung. Gerechtigkeit liegt dazwischen, und Schläue geht oft gut. Eine Zeit lang.',
  'Das Hofbuch merkt sich, was du entschieden hast, wer dir einen Gefallen schuldet und was noch nachkommt. Daraus entsteht dein Ruf, und der Ruf entscheidet mit, wer als Nächstes klopft. Wartet gerade niemand, öffnet die Taste O das Hofbuch. Ist ein Fähnlein gewählt, heißt O Stürmen, dann hilft das Siegel.' ] };
