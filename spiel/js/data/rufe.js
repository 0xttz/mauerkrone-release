// Rufe der Truppen und der Wachen. Das Spiel zeigt diese Texte an, tools/stimmen.mjs nimmt genau diese Texte auf.
//   RUFE[Truppe][Anlass] = [Satz…]   Anlass: select (angeklickt), move (geschickt), attack (Angriff), no (zu oft angeklickt)
//                                    stop (Halt) hat nur, wer dafür eigene Sätze braucht: Alle anderen antworten auf Halt wie auf move
//   ALARM[Meldung] = [Satz…]         ruft die Wache auf der Mauer
//   Die Leute im Dorf stehen in js/data/volk.js
//   Regie davor in eckigen Klammern gilt nur für die Aufnahme und wird nie angezeigt. Ohne Regie gilt die des Anlasses (REGIE).
// Regeln für neue Sätze: kurz, erwachsen, nie „Herr“ oder „Herrin“, denn gespielt wird beides. Kein Scherz, der beim zehnten Mal nervt.
export const REGIE = { select: 'calm, gruff', move: 'firm', attack: 'shouting', no: 'annoyed, low voice', alarm: 'shouting in alarm', stop: 'calm, firm' };
// Lautstärke je Sprecher, 1 = wie aufgenommen. Hier nachregeln, dafür muss nichts neu aufgenommen werden. Schlüssel: Figur, „truppe“ oder „volk“ für alle übrigen
export const PEGEL = { beraterin: 0.9, burgwart: 0.9, vater: 0.9, moench: 0.9, wache: 1, truppe: 0.9, volk: 0.62 };
const r = (select, move, attack, no) => ({ select, move, attack, no });

export const RUFE = {
  militia: r(['Wir sind bereit. So gut es geht.', 'Was sollen wir tun?', 'Der Pflug kann warten.', 'Ja? Wir hören.'], ['Dann mal los.', 'Wir gehen ja schon.', 'Zusammenbleiben, Leute.'], ['Für unsere Höfe!', 'Drauf, alle zusammen!', 'Runter von unserem Land!'], ['Wir haben auch Felder zu bestellen.', 'Das war jetzt oft genug.']),
  spearman: r(['Was befehlt Ihr?', 'Spieße stehen.', 'Wir halten die Reihe.', 'Wo wird es eng?', 'Bereit.'], ['Im Schritt, zusammenbleiben.', 'Verstanden. Wir rücken vor.', 'Spieße hoch und los.', 'Mir nach.'], ['Spieße runter! Vorwärts!', 'Stoßt zu!', 'In die Lücke! Los!', 'Reihe halten! Und drauf!'], ['Ein Befehl genügt.', 'Wir stehen hier. Seht Ihr doch.']),
  pikeman: r(['An uns kommt keiner vorbei.', 'Die Langspieße stehen.', 'Wir hören.', 'Sagt, wo wir stehen sollen.'], ['Langsam, aber wir kommen.', 'Schritt für Schritt.', 'Wir nehmen Stellung.'], ['Spieße senken!', 'Keinen Fuß zurück!', 'Drückt sie zurück!'], ['Das Eisen ist schwer genug.', 'Entscheidet Euch.']),
  maceman: r(['Wen soll es treffen?', 'Der Kolben liegt gut in der Hand.', 'Sagt nur, wohin.', 'Ich warte.'], ['Bin unterwegs.', 'Gut. Dann gehen wir.', 'Aus dem Weg da.'], ['Schlagt sie nieder!', 'Durch die Helme!', 'Drauf und durch!'], ['Reizt mich nicht.', 'Noch einmal, und ich setze mich hin.']),
  swordsman: r(['Mein Schwert ist scharf.', 'Zu Befehl.', 'Wir stehen in Eisen. Was noch?', 'Sprecht.', 'Bereit zum Kampf.'], ['Wir gehen voran.', 'Verstanden.', 'Schilde hoch, Marsch.', 'Dorthin. Gut.'], ['Klingen raus! Vorwärts!', 'Schlagt eine Bresche!', 'Brecht ihre Reihen!', 'Drauf!'], ['Geduld ist auch eine Tugend.', 'Ich habe Euch schon verstanden.']),
  knight: r(['Mein Schwert gehört Euch.', 'Das Pferd ist gesattelt.', 'Ich höre.', 'Wo braucht Ihr mich?', 'Bei meiner Ehre, ich bin bereit.'], ['Aufsitzen. Wir reiten.', 'Ich reite voran.', 'Folgt meinem Banner.', 'Es wird geschehen.'], ['Lanzen runter! Mitten hindurch!', 'Gebt den Pferden die Sporen!', 'Reitet sie nieder!', 'Für Burg und Banner!'], ['Das Pferd wird unruhig. Ich auch.', 'Ich bin Ritter, kein Botenjunge.']),
  lightcav: r(['Die Zügel liegen locker.', 'Speere sind bereit.', 'Wo soll es hin?', 'Schnell und leicht.'], ['Wir traben an.', 'Im Bogen herum.', 'Schon unterwegs.'], ['In die Flanke! Los!', 'Werfen und wenden!', 'Lasst sie nicht zum Stehen kommen!'], ['Der Gaul scharrt schon.', 'Einmal deuten reicht.']),
  halberdier: r(['Hellebarde steht.', 'Wo wird Platz gebraucht?', 'Wir halten das Tor.', 'Nennt die Reihe.'], ['Im festen Schritt.', 'Wir rücken auf.', 'Stangen hoch.'], ['Schlagt eine Gasse!', 'Reißt sie aus dem Sattel!', 'Spitzen vor!'], ['Das Eisen wiegt schwer genug.', 'Redet klar, wir stehen hier.']),
  pavisier: r(['Die Pavese steht.', 'Bolzen liegt auf.', 'Wir haben Deckung.', 'Wo soll die Wand hin?'], ['Schild auf den Rücken, Marsch.', 'Wir setzen um.', 'Langsam, aber sicher.'], ['Pavesen runter! Schuss!', 'Haltet die Stellung und feuert!', 'Durch die Lücke!'], ['Lasst mich in Ruhe spannen.', 'Hinter dem Brett höre ich auch beim ersten Mal.']),
  archer: r(['Der Wind steht gut.', 'Die Sehne ist trocken.', 'Wir haben freie Sicht.', 'Pfeile sind genug da.', 'Zeigt mir das Ziel.'], ['[quiet, focused] Leise jetzt. Mir nach.', 'Wir suchen uns eine gute Stelle.', 'Schon unterwegs.', 'Nehmt die Köcher mit.'], ['Anlegen! Und los!', 'Zielt auf die Vordersten!', 'Lasst fliegen!', 'Pfeile auf die Sehne!'], ['Ihr verderbt mir das Zielen.', 'Einmal rufen reicht.']),
  xbowman: r(['Der Bolzen liegt auf.', 'Gespannt und bereit.', 'Ein Schuss, ein Mann.', 'Wohin damit?'], ['Wir verlegen.', 'Langsam, die Armbrust ist schwer.', 'Verstanden.'], ['Durch die Rüstung!', 'Zielen! Und Schuss!', 'Spannen! Weiter!'], ['Drängt mich nicht beim Spannen.', 'Gleich löst sich hier etwas.']),
  ranger: r(['[quiet, low voice] Ich bin hier. Schon länger.', '[quiet, low voice] Der Wald ist still.', '[quiet, low voice] Was soll ich finden?'], ['[quiet, low voice] Keiner wird uns sehen.', '[quiet, low voice] Durch das Unterholz.', '[quiet, low voice] Bin schon weg.'], ['[quiet, tense] Jetzt.', '[tense] Einer nach dem anderen.', '[tense] Er hört den Pfeil nicht.'], ['[whispering] Leiser. Man hört Euch bis zum Waldrand.', '[annoyed, low voice] Ihr verscheucht das Wild.']),
  javelin: r(['Der Speer liegt gut.', 'Drei Speere, drei Würfe.', 'Wen soll ich treffen?'], ['Leichten Fußes.', 'Wir laufen.', 'Bin gleich dort.'], ['Werft!', 'Ran an sie, dann werfen!', 'Auf die Pferde!'], ['Ich habe nur drei Speere. Und wenig Geduld.', 'Ja. Ja doch.']),
  axeman: r(['Die Axt ist geschliffen.', 'Welches Tor?', 'Holz oder Helm, mir ist es gleich.', 'Sprecht.'], ['Gut.', 'Wir kommen.', 'Dann los.'], ['Schlagt alles klein!', 'Brecht das Tor auf!', 'Vorwärts, ihr Hunde!'], ['Bezahlt mich, dann höre ich öfter.', 'Genug geredet.']),
  climber: r(['[quiet, low voice] Welche Mauer?', '[quiet, low voice] Der Haken ist bereit.', '[quiet, low voice] Hoch ist nur eine Frage der Zeit.'], ['[quiet, low voice] Im Schatten bleiben.', '[quiet, low voice] Leise.', '[quiet, low voice] Ich bin gleich drüben.'], ['[tense, hushed] Über die Mauer!', '[tense, hushed] Erst die Wachen, dann das Tor.', '[tense, hushed] Jetzt, schnell!'], ['[whispering] Wollt Ihr, dass sie uns hören?', '[annoyed, low voice] Ruft doch gleich das ganze Heer.']),
  firebug: r(['Das Pech ist heiß.', 'Was soll brennen?', 'Vorsicht mit dem Topf.'], ['Nicht stolpern. Bloß nicht stolpern.', 'Wir tragen es hin.', 'Macht Platz, das ist heiß.'], ['Feuer! Werft!', 'Steckt es in Brand!', 'Lasst es brennen!'], ['Ich halte hier brennendes Pech. Überlegt es Euch.', 'Der Topf wird langsam schwer.']),
  banner: r(['Das Banner steht.', 'Sie sehen auf uns.', 'Solange es weht, weicht keiner.'], ['Dem Banner nach!', 'Wir tragen es voran.', 'Haltet Euch dicht am Tuch.'], ['Zum Banner! Vorwärts!', 'Seht her und kämpft!', 'Heute weicht hier keiner!'], ['Es ist eine Fahne, kein Wedel.', 'Das Tuch bleibt oben. Auch ohne Zuruf.']),
  monk: r(['[calm, deep] Gott sieht zu.', '[calm, deep] Der Stab ist geweiht.', '[calm, deep] Friede. Oder was Ihr braucht.'], ['[calm, deep] Wir gehen in Frieden.', '[calm, deep] So sei es.', '[calm, deep] Der Weg ist unser Gebet.'], ['Der Herr vergebe uns!', 'Mit Stab und Psalm!', 'Betet, und schlagt zu!'], ['[annoyed, calm] Auch die Geduld eines Klosters endet.', '[annoyed, calm] Ich war gerade beim Vaterunser.']),
  ladder: r(['Die Leiter steht bereit.', 'An welche Mauer?', 'Wir tragen, die anderen klettern.'], ['Anheben und los.', 'Gleichmäßig tragen.', 'Köpfe runter, weiter.'], ['Stellt sie an! Schnell!', 'Zur Mauer! Lauft!', 'Leiter hoch! Hoch!'], ['Sie wird vom Zusehen nicht leichter.', 'Wir haben sie schon in der Hand.']),
  engineer: r(['Das Gerät ist geprüft.', 'Was soll ich bauen?', 'Seile fest, Holz trocken. Es kann losgehen.', 'Gebt mir Holz und ein wenig Zeit.'], ['Vorsichtig damit.', 'Wir richten es neu aus.', 'Schiebt an.'], ['Lasst los!', 'Höher! Noch höher! Schuss!', 'Auf die Mauer zielen!'], ['Gute Arbeit braucht Ruhe.', 'Messen, dann reden.']),
  sapper: r(['Der Boden ist gut.', 'Welche Mauer soll fallen?', 'Wir graben, Ihr wartet.'], ['Lampe an und los.', 'Unten hört uns keiner.', 'Hacken mitnehmen.'], ['Stützen anzünden! Raus hier!', 'Grabt! Grabt!', 'Gleich kommt sie herunter!'], ['Unter Tage hatte ich mehr Ruhe.', 'Der Stollen gräbt sich nicht vom Rufen.']),
  medic: r(['Wer blutet?', 'Leinen und Wein, mehr habe ich nicht.', 'Bringt sie zu mir.'], ['Ich komme.', 'Haltet durch, ich bin gleich da.', 'Macht mir den Weg frei.'], ['Ich flicke. Schlagen müssen andere.', 'Zurück mit den Verwundeten!'], ['Seid Ihr verletzt? Dann wartet.', 'Meine Hände sind voll.']),
  // Der Burgherr ist die Spielfigur selbst: Er nimmt keine Befehle an, er sagt, was er tut, und ruft seine Leute. „lord“ spricht der Burgherr, „lord2“ die Burgherrin, gewählt nach dem Geschlecht des Spielers (js/stimme.js)
  lord: r(['[calm, warm] Ich bin hier.', '[calm, warm] Was steht an?', '[calm, warm] Wo werde ich gebraucht?', '[calm, firm] Ich sehe selbst nach.', '[calm, warm] Ich packe mit an.'], ['Ich gehe selbst.', 'Ich komme.', 'Das sehe ich mir an.', 'Lasst mich durch.'], ['Mir nach!', 'Zu mir! Vorwärts!', 'Ich bin bei euch! Drauf!', 'Haltet stand! Schlagt zu!'], ['[dry, low voice] Ich bin doch schon hier.', '[dry, low voice] Ich weiß, wo ich stehe.']),
};
RUFE.lord.stop = ['Ich bleibe hier.', 'Ich warte hier.']; // „Ich komme.“ passt nicht, wenn er stehen bleiben soll
// Hat die Truppe für diesen Anlass eigene Sätze?
export const hatAnlass = (truppe, anlass) => !!RUFE[truppe]?.[anlass]?.length;
const A = (...L) => L;
export const ALARM = {
  attack: A('Feinde! Feinde vor dem Tor! Alle Mann auf die Mauer!', 'Wir werden angegriffen! Zu den Waffen!', 'Sie kommen! Auf die Mauer, schnell!'),
  wave: A('Fremde Banner auf der Straße!', 'Da kommt ein Heer! Schließt das Tor!', 'Staub im Tal! Das sind keine Händler!'),
  banditRaid: A('Räuber! Räuber im Dorf!', 'Haltet sie auf! Sie plündern!'),
  fire: A('Feuer! Es brennt! Holt Wasser!', 'Das Dach brennt! Eimer her, schnell!'),
  gateLost: A('Das Tor ist gefallen!', 'Sie sind im Tor! Zurück zur Halle!'),
  torBruch: A('Das Tor bricht! Haltet dagegen!', 'Sie sind durch das Tor!'),
  wallFell: A('Die Mauer stürzt ein!', 'Bresche! In die Bresche, alle Mann!'),
  lordHurt: A('Die Herrschaft ist verwundet! Schützt sie!'),
  vipHurt: A('Schützt den Meister! Zurück hinter den Schildwall!'),
};
// „[Regie] Satz“ zerlegen
export const satz = (s, anlass) => { const m = /^\[([^\]]+)\]\s*/.exec(s); return { txt: m ? s.slice(m[0].length) : s, regie: m ? m[1] : REGIE[anlass] }; };

// The two unit IDs with opposite parity keep different voices in the same faction.
export const factionVoices = { frei: ['', '2'], orden: ['2', '4'], polen: ['3', '4'], litauen: ['', '3'], prussen: ['2', '3'], danzig: ['', '4'] };
export function troopVoices(unit, faction, available) {
  const preferred = factionVoices[faction] || factionVoices.frei;
  const pair = preferred.map(suffix => unit + suffix).filter(available);
  if (!pair.some(id => /[34]$/.test(id))) return [unit, unit + '2'].filter(available);
  for (const id of [unit + '2', unit]) if (pair.length < 2 && !pair.includes(id) && available(id)) pair.push(id);
  return pair;
}
