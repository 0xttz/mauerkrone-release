// Worte der Belagerung: Akte, Orte, große Augenblicke, Befehle unter Druck. Seite v = Verteidiger, a = Angreifer. Gelesen von js/ui/sturmlage.js
// Akte: [Titel, trockener Zusatz], der Zusatz wechselt von Belagerung zu Belagerung
export const AKTE = {
  v: [
    null,
    ['Sie kommen', ['Staub im Feld, Banner darüber. Händler singen normalerweise.', 'Sie haben es nicht eilig. Das ist selten ein gutes Zeichen.']],
    ['Sie schlagen ihr Lager auf', ['Zelte, Feuer, Suppe. Wer kocht, will bleiben.', 'Drüben wird gezimmert. Es wird vermutlich kein Zaun.']],
    ['Sie beschießen die Mauer', ['Köpfe einziehen, Risse zählen.', 'Jeder Stein kommt einzeln. Das macht es nicht besser.']],
    ['Sturm auf die Mauer', ['Leitern umstoßen, Pech bereithalten, Ruhe bewahren. In dieser Reihenfolge.', 'Jetzt zeigt sich, wer beim Bauen gespart hat.']],
    ['Sie brechen ein', ['Alles, was laufen kann, in die Lücke.', 'Die Mauer hat ein Loch. Bitte nicht hindurchsehen, sondern hineinstellen.']],
    ['Es geht um den Burgherrn', ['Letzter Kreis vor der Hauptburg. Hier hört das Ausweichen auf.', 'Der Burgherr zieht selbst blank. Das war nicht der Plan.']],
    ['Abgewehrt', ['Sie laufen. Man sollte ihnen eine Rechnung hinterherschicken.', 'Die Mauer steht. Schief, aber sie steht.']],
    ['Die Burg ist gefallen', ['Morgen wird man wissen, woran es lag. Vermutlich am Tor.']],
  ],
  a: [
    null,
    ['Vor der Burg', ['Noch ist es ein schöner Ausblick.', 'Sie haben uns gesehen. Das Horn war deutlich.']],
    ['Das Lager steht', ['Die Suppe kocht, die Rüstmeister rechnen.', 'Drinnen zählen sie unsere Zelte. Es sind mehr, als ihnen lieb ist.']],
    ['Unsere Steine fliegen', ['Eine Mauer ist auch nur ein sehr sturer Haufen Steine.', 'Immer auf dieselbe Stelle. Mauerwerk ist nachtragend.']],
    ['Unsere Leute stürmen', ['Leitern an die Mauer, Augen auf die Zinnen.', 'Wer oben ankommt, macht Platz für den Nächsten.']],
    ['Wir sind durch', ['Nachsetzen, bevor sie die Lücke zunageln.', 'Der Weg ist frei. Er ist nur etwas uneben.']],
    ['Der Burgherr wehrt sich', ['Er verteidigt sein letztes Zimmer.', 'Noch ein Mann mit Krone. Dann ist Ruhe.']],
    ['Die Burg gehört uns', ['Das Banner steigt. Jemand sollte jetzt die Mauer reparieren.', 'Sie ist leicht beschädigt, aber unsere.']],
    ['Der Angriff ist gescheitert', ['Die Mauer war im Recht. Diesmal.']],
  ],
};
// Orte: Bild, Text (n = Anzahl), Zusatz. Bilder aus js/ui/art, siehe js/ui/hud-bilder.js
export const ORTE = {
  burgherr: { b: 'lord', v: 'Burgherr im Gefecht', a: 'Ihr Burgherr kämpft' }, innen: { b: 'angriff', v: n => (n === 1 ? 'Ein Feind im Hof' : `${n} Feinde im Hof`), a: n => `${n} von uns im Hof` }, torbruch: { b: 'tor:auf', v: 'Tor aufgebrochen', a: 'Das Tor ist offen' }, bresche: { b: 'riss', v: 'Bresche in der Mauer', a: 'Bresche in der Mauer' },
  oben: { b: 'heer', v: n => (n === 1 ? 'Ein Feind auf der Mauer' : `${n} Feinde auf der Mauer`), a: n => `${n} von uns oben` }, ebenhoch: { b: 'belfry', v: 'Ebenhoch legt an', a: 'Ebenhoch an der Mauer' }, leiter: { b: 'leiter', v: n => (n > 1 ? `${n} Leitern stehen` : 'Eine Leiter steht'), a: n => (n > 1 ? `${n} Leitern stehen` : 'Eine Leiter steht') },
  tor: { b: 'tor:zu', v: 'Tor unter Schlägen', a: 'Ihr Tor gibt nach' }, turm: { b: 'b:towerSq', v: 'Turm angeschlagen', a: 'Turm angeschlagen' }, mauer: { b: 'mauer', v: 'Mauer getroffen', a: 'Mauer getroffen' }, geraet: { b: 'catapult', v: 'Feindliches Geschütz', a: 'Unser Geschütz' }, heer: { b: 'gruppe', v: (n, q) => (q?.weit ? `${n} Mann im Anmarsch` : `${n} Mann vor der Burg`), a: n => `${n} von uns im Feld` },
};
// Befehle unter Druck: Name, Erklärung
export const TATEN = {
  flicken: ['Flicken', 'Sechs Mann schließen die Lücke mit einer Notschanze aus Schutt und Holz. Hält nicht ewig, aber heute.'],
  ruf: ['Alle hierher', 'Wer in der Nähe frei ist, lässt alles stehen und hält diese Stelle.'],
  riegel: ['Verrammeln', 'Balken von innen vor das Tor. Hält länger, lässt aber auch die eigenen Leute nicht mehr hinaus.'],
  offen: ['Balken weg', 'Das Tor wird wieder frei.'],
  ausfall: ['Ausfall', 'Ein schneller Trupp verlässt die Burg, zerlegt das Gerät und kommt zurück. Meistens.'],
  sturm: ['Sturm!', 'Das ganze Heer greift an. Es nutzt die nächste Lücke oder setzt Leitern und Widder ein.'],
};
// Große Augenblicke: kurzes Band, einmal je Belagerung und Art
export const AUGENBLICKE = {
  torbruch: { v: ['Das Tor ist auf', 'Leider von der falschen Seite.'], a: ['Das Tor ist auf', 'Hinein, bevor jemand die Reste zumacht.'] },
  bresche: { v: ['Die Mauer ist gebrochen', 'Holz und Leute an die Lücke!'], a: ['Eine Bresche!', 'Der Schutt ist noch warm.'] },
  turm: { v: ['Ein Turm ist gefallen', 'Er war sowieso zu nah am Abgrund.'], a: ['Ein Turm fällt', 'Er hatte die bessere Aussicht. Hatte.'] },
  innen: { v: ['Feinde im Hof', 'Sie suchen vermutlich nicht die Küche.'], a: ['Wir sind im Hof', 'Jetzt zählt jeder Schritt.'] },
  sieg: { v: ['Der Sturm ist abgewehrt', 'Zählt die Leute, dann die Steine.'], a: ['Die Burg ist genommen', 'Hisst das Banner. Und sucht den Schlüssel.'] },
  ende: { v: ['Die Burg ist verloren', 'Man hat uns nicht einmal klopfen gehört.'], a: ['Der Angriff ist abgeschlagen', 'Rückzug ist auch eine Richtung.'] },
};
