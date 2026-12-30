// Parteien: Wen man spielt, dessen Bauweise, Tracht, Truppen, Bauwerk und Regel hat man. Gilt in Kampagne, Gefecht und beim freien Bauen. Reine Daten, noch liest sie niemand in der Simulation.
//   bauweise   Kennung für Mauern, Türme, Häuser (js/render/models, Modell „<bauweise>:<typ>“)
//   tracht     { zeit: Trachtdatei } je Zeitstufe, Kennungen und Gruppen: docs/SETTING.md Abschnitt 16.2
//   farbe      Nummer in js/data/teams.js, flaechen = zwei bis drei Flächenfarben der Leute, wappen im Format von js/ui/art/arms.js
//   truppen[]  id, n, pl, basis = Truppe aus units.js, von der Werte und Bewegung kommen, anders = was sich ändert, umriss = woran man sie aus der Spielkamera erkennt
//   bauwerk    id = Eintrag in js/data/buildings.js (dort mit partei:), statt = Bau, dessen Platz es später im Menü einnimmt, s = Grundfläche in Kacheln, wirkung = Ziel, noch nicht alles eingebaut
//   regel      id, n, d = Satz für den Spieler, gegen = was sie kostet oder wie man sie aushebelt
//   stand      v = verbürgt, e = man erzählt, d = von uns dazuerfunden oder vereinfacht; quelle = Datei unter docs/research
// Zahlen in „anders“ sind Startwerte und werden mit den Tests abgeglichen.
export const PARTEIEN = {
  orden: {
    n: 'Der Deutsche Orden', kurz: 'Orden', land: 'Ordensland Preußen', zeit: [1231, 1466], bauweise: 'orden', farbe: 5, flaechen: ['#d8cfb8', '#2b2826', '#8c8578'],
    wappen: { div: 'kreuz', a: '#e9e6de', b: '#1d1a19', charge: '' }, zeichen: { d: 'Schwarzes Kreuz auf Weiß, nur in mittelalterlicher Form. Den weißen Mantel tragen allein die Ritterbrüder, Knechte führen das Kreuz nur auf dem Schild.', stand: 'v', quelle: 'setting/11' },
    tracht: { 1262: 'tracht-1270', 1361: 'tracht-1370', 1410: 'tracht-1410', 1457: 'tracht-1457' },
    truppen: [
      { id: 'ritterbruder', n: 'Ritterbruder', pl: 'Ritterbrüder', basis: 'knight', anders: { hp: 1.1, zahl: 12, sold: 0 }, d: 'Wenige, teuer ausgebildet, kosten keinen Sold. Mehr als ein Dutzend gibt es nicht.', umriss: 'weiße Mantelglocke, darüber die Spitze der Beckenhaube, kurzer Bart', stand: 'v', quelle: 'setting/05, setting/12' },
      { id: 'bremsenschuetze', n: 'Schütze mit Heulbolzen', pl: 'Schützen mit Heulbolzen', basis: 'xbowman', anders: { scheu: 1 }, d: 'Seine Bolzen pfeifen. Pferde in der Nähe scheuen und brechen den Angriff ab.', umriss: 'breite Hutkrempe, brusthoher weißer Schild, Beine nur in Stoff', stand: 'v', quelle: 'setting/05 (Ekdahl: „Bremsen“)' },
    ],
    bauwerk: { id: 'steinofen', n: 'Remter mit Steinofen', statt: 'bower', s: [6, 8], wirkung: 'Glühende Steine unter dem Saal wärmen noch Tage, nachdem das Feuer aus ist. Im Winter sinkt die Stimmung nicht, Gäste bringen Ehre.', stand: 'v', quelle: 'setting/05' },
    regel: { id: 'termine', n: 'Zwei Termine', d: 'Zu Lichtmess und zu Mariä Himmelfahrt ist dein Heer schneller und billiger. Dazwischen rüstet das Haus.', gegen: 'Taut es im Februar, fällt der Zug aus, und die Gäste reisen ab.', stand: 'v', vereinfacht: 1, quelle: 'setting/05' },
    stark: ['Backstein und Gräben', 'jeder zweite oder dritte Mann hat eine Armbrust', 'volle Speicher, genaue Bücher'], schwach: ['sehr wenige Brüder', 'bezahlte Leute gehen, wenn das Geld fehlt', 'Bauern und Städte murren über Abgaben'],
    fair: 'Eroberung mit Zwangstaufe. Freiheit gab es für Prußen nur, solange sie Christen blieben.',
  },
  prussen: {
    n: 'Die Prußen', kurz: 'Prußen', land: 'Samland, Natangen, Ermland, Pogesanien, Barten', zeit: [1200, 1283], bauweise: 'prussen', farbe: 0, flaechen: ['#d9cfb8', '#7f9bb3', '#6b5138'],
    wappen: { div: 'plain', a: '#4d6f8c', charge: 'kerbholz', c: '#e3d5b4' }, zeichen: { d: 'Kein Wappen überliefert. Unser Zeichen ist ein Kerbholz.', stand: 'd', quelle: 'setting/05' },
    tracht: { 1262: 'tracht-1270' },
    truppen: [
      { id: 'keulenreiter', n: 'Keulenreiter', pl: 'Keulenreiter', basis: 'knight', anders: { hp: 0.7, spd: 1.1, typ: 'blunt', gold: 0.6 }, d: 'Vornehme auf kleinen, zähen Pferden, in der Hand ein Kolben aus Bronze.', umriss: 'kleines struppiges Pferd ohne Decke, Kegelhelm, Kolben über der Schulter', stand: 'v', vereinfacht: 1, quelle: 'setting/05 (Grabfunde im Samland)' },
      { id: 'schildtraeger', n: 'Schildträger', pl: 'Schildträger', basis: 'spearman', anders: { deckung: 0.6 }, d: 'Nur Schild und Spieß, mehr verlangten auch die Urkunden bis um 1280 nicht.', umriss: 'aufrechter rechteckiger Schild mit senkrechtem Grat, kein Helm', stand: 'v', quelle: 'setting/11' },
    ],
    bauwerk: { id: 'hain', n: 'Heiliger Hain', statt: 'chapel', s: [7, 7], wirkung: 'Hier fällt niemand einen Baum. Solange er steht, kämpfen deine Leute in seiner Nähe tapferer. Wird er gefällt, trauert das ganze Volk.', stand: 'e', quelle: 'setting/05 (Dusburg, also der Gegner)' },
    regel: { id: 'kerbholz', n: 'Der verabredete Tag', d: 'Du schneidest Kerben ins Holz. Ist die letzte erreicht, stehen alle Weiler im Umland gleichzeitig auf deiner Seite auf.', gegen: 'Wer das Kerbholz findet, kennt den Tag. Danach kämpft jede Landschaft wieder für sich.', stand: 'e', vereinfacht: 1, quelle: 'setting/05' },
    stark: ['Aushungern statt stürmen', 'schnell im Wald und im Moor', 'jeder teilt mit jedem, Hunger trifft spät'], schwach: ['kein Stein, wenig Eisen', 'Angst vor der Armbrust', 'fällt der Hauptmann, geben viele auf'],
    fair: 'Fast alles über sie stammt von ihren Gegnern. Gepflegt und würdig zeigen, keine Felle, keine Hörner.',
  },
  litauen: {
    n: 'Das Großfürstentum Litauen', kurz: 'Litauer', land: 'Aukštaitija, Žemaitija und die Rus', zeit: [1250, 1500], bauweise: 'litauen', farbe: 6, flaechen: ['#8a8d90', '#6f2f2a', '#5a4632'],
    wappen: { div: 'plain', a: '#8e2f25', charge: 'reiter', c: '#e9e6de', c2: '#34598c' }, zeichen: { d: 'Dreißig rote Fahnen mit gerüstetem Reiter, zehn mit den Säulen des Vytautas, so 1410. Wir zeigen den Reiter.', stand: 'v', quelle: 'preussen/03, setting/12' },
    tracht: { 1361: 'tracht-1370', 1410: 'tracht-1410' },
    truppen: [
      { id: 'sulicereiter', n: 'Reiter mit Wurfspießen', pl: 'Reiter mit Wurfspießen', basis: 'javelin', anders: { mount: 1, spd: 1.5, hp: 1.15 }, d: 'Wirft, dreht ab, kommt wieder.', umriss: 'hoher Spitzhelm, rechteckiger Schild mit Grat, zwei kurze Spieße, kleines Pferd', stand: 'v', quelle: 'setting/11' },
      { id: 'tatar', n: 'Tatarischer Bogenreiter', pl: 'Tatarische Bogenreiter', basis: 'archer', anders: { mount: 1, spd: 1.55, zahl: 16 }, d: 'Einige Hundert kamen 1410 mit Vytautas. Im Spiel ein kleiner Trupp.', umriss: 'gekrümmter Bogen, runde Mütze, langer Rock, kein Schild', stand: 'v', vereinfacht: 1, quelle: 'setting/06, setting/12 (Aussehen erschlossen)' },
    ],
    bauwerk: { id: 'gestuet', n: 'Gestüt', statt: 'stable', s: [8, 7], wirkung: 'Züchtet kleine, genügsame Pferde: doppelt so viele wie ein Stall und ohne Eisen.', stand: 'v', vereinfacht: 1, quelle: 'setting/05 (Kęstutis hielt um 1367 fünfzig Stuten bei Kaunas)' },
    regel: { id: 'deckung', n: 'Einer deckt den anderen', d: 'Weicht ein Trupp zurück, wird er schneller, und wer ihn verfolgt, verliert seine Ordnung. Dann kehrst du um.', gegen: 'Wer nicht verfolgt, verliert nichts.', stand: 'e', quelle: 'preussen/03, preussen/06 (ob 1410 geplant, ist strittig)' },
    stark: ['schnell, weit, unberechenbar', 'über gefrorene Flüsse zu Hause', 'viele Verbündete aus der Rus'], schwach: ['Holzburgen brennen', 'schlecht im Mauersturm', 'weniger Rüstung als die Nachbarn'],
    fair: 'Verteidigt sich über hundert Jahre. Raubzüge gab es auf beiden Seiten.',
  },
  polen: {
    n: 'Das Königreich Polen', kurz: 'Polen', land: 'Kleinpolen, Großpolen, Masowien', zeit: [1320, 1500], bauweise: 'polen', farbe: 1, flaechen: ['#8e2f25', '#d8cfb8', '#5a4a3a'],
    wappen: { div: 'plain', a: '#a5231f', charge: 'adler', c: '#e9e6de', c2: '#d8a421', krone: '#d8a421' }, zeichen: { d: 'Weißer gekrönter Adler auf Rot, das große Banner von Krakau 1410.', stand: 'v', quelle: 'preussen/03' },
    tracht: { 1410: 'tracht-1410', 1457: 'tracht-1457' },
    truppen: [
      { id: 'strohbinde', n: 'Ritter mit Strohbinde', pl: 'Ritter mit Strohbinden', basis: 'knight', anders: { charge: 1.15 }, d: 'Gerüstet wie der Gegner. Deshalb das Stroh: damit man im Gedränge die eigenen Leute erkennt.', umriss: 'wie der Ordensritter ohne Mantel, helles Strohband am Arm, Pferd unter Stoffdecke', stand: 'v', quelle: 'preussen/03, setting/12' },
      { id: 'schulze', n: 'Berittener Schulze', pl: 'Berittene Schulzen', basis: 'xbowman', anders: { mount: 1, spd: 1.7, hp: 0.85, gold: 0.7 }, d: 'Dorfschulzen mussten zu Pferd erscheinen, mit Armbrust oder Panzer.', umriss: 'leichter Reiter mit quer liegender Armbrust, Gugel statt Helm, Strohband', stand: 'v', quelle: 'setting/12' },
    ],
    bauwerk: { id: 'kapellenzelt', n: 'Kapellenzelt', statt: 'chapel', s: [5, 5], wirkung: 'Lässt sich auch vor einer fremden Burg aufschlagen. Wer hier die Messe hört, geht mit mehr Mut in den Kampf.', stand: 'v', vereinfacht: 1, quelle: 'preussen/03' },
    regel: { id: 'messe', n: 'Erst die Messe', d: 'Je länger dein Heer vor dem Angriff ruhig steht, desto härter trifft der erste Stoß. Der Gegner wird in der Sonne müde.', gegen: 'Zu lange gewartet, und das Aufgebot will zur Ernte heim.', stand: 'v', vereinfacht: 1, quelle: 'preussen/03' },
    stark: ['größtes Aufgebot', 'starker erster Stoß', 'Verbündete kommen gern'], schwach: ['das Heer geht heim, wenn es zu lange dauert', 'Kriegskasse meist leer', 'wenig eigenes schweres Gerät'],
    fair: 'Hat 1410 gesiegt und die Burg trotzdem nicht bekommen. Kein Heldenlied, auch kein polnisches.',
  },
  danzig: {
    n: 'Die Stadt Danzig', kurz: 'Danzig', land: 'an Mottlau und Weichsel', zeit: [1343, 1466], bauweise: 'danzig', farbe: 7, flaechen: ['#34506f', '#8e2f25', '#8c867b'],
    wappen: { div: 'geteilt', a: '#a5231f', b: '#e9e6de', charge: 'kreuzpaar', c: '#a5231f', c2: '#e9e6de' }, zeichen: { d: 'Banner von 1410: rotes Kreuz auf Weiß über weißem Kreuz auf Rot.', stand: 'v', quelle: 'setting/12' },
    tracht: { 1410: 'tracht-1410', 1457: 'tracht-1457' },
    truppen: [
      { id: 'schiffskind', n: 'Schiffskind', pl: 'Schiffskinder', basis: 'axeman', anders: { dmg: 1.15, gehorsam: 0.5 }, d: 'Seemann mit eigener Rüstung und Axt. Fürchtet nichts und hört schlecht, vor allem den Rückruf.', umriss: 'Axt am langen Stiel über der Schulter, kurzer Rock, kein Mantel', stand: 'v', quelle: 'setting/06, preussen/03' },
    ],
    bauwerk: { id: 'speicherkran', n: 'Speicher mit Kran', statt: 'market', s: [6, 7], wirkung: 'Kauft und verkauft zu besseren Preisen als ein Markt, wenn Wasser in der Nähe ist.', stand: 'd', vereinfacht: 1, quelle: 'Speicher und Seehandel: preussen/04. Der Kran ist noch nicht nachgeschlagen' },
    regel: { id: 'kasse', n: 'Kasse statt Heer', d: 'Du kannst fremde Söldner abwerben und sogar eine Burg kaufen, wenn ihre Besatzung lange keinen Sold gesehen hat.', gegen: 'Jede neue Steuer bringt die Zünfte näher ans Rathaus.', stand: 'v', vereinfacht: 1, quelle: 'preussen/04 (Marienburg 1457)' },
    stark: ['Geld, Schiffe, Handel', 'Söldner in jeder Zahl', 'zäh hinter Mauern'], schwach: ['kein eigener Adel, keine Ritter', 'die eigene Bürgerschaft', 'ohne Fluss nur halb so reich'],
    fair: 'Die Aufständischen von 1454 waren großenteils deutschsprachige Bürger, die sich den polnischen König aussuchten.',
  },
};
for (const id in PARTEIEN) PARTEIEN[id].id = id;
export const PARTEI_IDS = Object.keys(PARTEIEN);
