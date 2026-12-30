// These skirmish calls also occur in scripted dialogue. Remove each exception when that campaign line is approved.
export const withheldCampaignLines = {
  m03: 'meinloh|Er kommt zu Euch durchs größte Tor. Das kleine kommt ihm schäbig vor.',
  m08: 'hiltrud|Riecht Ihr das? Das sind wir.',
};

// Alternate troops keep the same four triggers and number of replies as their unit.
const calls = (tone, refusal, select, move, attack, no) => ({
  select: select.map(text => '[' + tone + '] ' + text), move, attack,
  no: no.map(text => '[' + refusal + '] ' + text),
});

export const troopLines = {
  spearman3: calls('eager', 'offended',
    ['Ich bin schon da!', 'Darf ich nach vorn?', 'Wo soll ich hin?', 'Ich steh fest, versprochen.', 'Wir stehen dicht.'],
    ['Gleich hinter Euch.', 'Wir schließen auf.', 'Ich kenne den Weg.', 'Spieße hoch, Marsch!'],
    ['Die Spitzen vor!', 'Jetzt stoßen! Alle!', 'Lasst keinen durch!', 'Ich geh vor! Kommt!'],
    ['Ich höre Euch doch.', 'Soll ich nun los?']),
  spearman4: calls('gruff', 'weary',
    ['Reihen vollzählig.', 'Wo braucht Ihr die Reihe?', 'Spießknechte. Alle da.', 'Der Schaft hält noch.', 'Vorn ist mein Platz.'],
    ['Gleicher Schritt.', 'Reihe für Reihe.', 'Dicht hinter mir.', 'Wir rücken nach.'],
    ['Spieße vor! Tief halten!', 'Zusammen! Nicht weichen!', 'Schulter an Schulter!', 'Stoßt! Und noch mal!'],
    ['Beim ersten Mal schon.', 'Meine Ohren tun es noch.']),
  archer3: calls('hushed', 'hushed, stern',
    ['Wo bewegt sich was?', 'Ich höre Euch.', 'Lasst mir Platz zum Ziehen.', 'Die Federn liegen glatt.', 'Von hier aus?'],
    ['[hushed] Still, ich gehe vor.', 'Bögen tief. Wir gehen.', 'Ich suche guten Stand.', 'Leise hinter mir her.'],
    ['Zieht! Und löst!', 'Auf den Ersten!', 'Pfeile raus!', 'Noch einen! Schnell!'],
    ['Ihr macht sie scheu.', 'Ich brauch eine ruhige Hand.']),
  archer4: calls('cocky', 'irritated',
    ['Wetten, ich treffe?', 'Welchen soll ich nehmen?', 'Bogen und Köcher bereit.', 'Ich schieße zuerst.', 'Wie weit ist es?'],
    ['Da gefällt es mir besser.', 'Schon so gut wie da.', 'Köcher mit, los!', 'Hier entlang, Schützen.'],
    ['Seht genau hin!', 'Bögen hoch! Schießt!', 'Den da nehme ich!', 'Zieht bis ans Ohr!'],
    ['Lasst mich doch zielen.', 'So treffe ich nichts.']),
  xbowman3: calls('precise', 'dry',
    ['Ein Bolzen liegt bereit.', 'Wie viel Schritt?', 'Auf Euer Zeichen.', 'Die Winde greift.'],
    ['Bolzen mitnehmen.', 'Einer nach dem andern.', 'Mit der Armbrust? Gut.'],
    ['Ruhig halten! Schuss!', 'Nächster Bolzen!', 'Gezielt! Und los!'],
    ['Das kostet Zeit.', 'Ruhe beim Spannen.']),
  xbowman4: calls('proud', 'stern',
    ['Die Armbrust ist gespannt.', 'Wo stellt Ihr uns auf?', 'Wir haben geübt.', 'Schützen zur Stelle.'],
    ['Wir rücken weiter.', 'Nehmt die Winden mit.', 'Dorthin, ihr Schützen.'],
    ['Schützen, legt an!', 'Bolzen auf! Und los!', 'Wieder spannen! Rasch!'],
    ['Noch ein Ruf und die Sehne reißt.', 'Ich seh Euch winken.']),
  maceman3: calls('gentle', 'patient',
    ['Ich bin der mit dem Kolben.', 'Braucht Ihr mich?', 'Ich hab Zeit.', 'Wohin mit dem Ding?'],
    ['Ich pass schon auf.', 'Macht mir eine Gasse.', 'Dann komme ich mit.'],
    ['Deckung! Ich schlage zu!', 'Hoch mit dem Kolben!', 'Macht den Weg frei!'],
    ['Ich hab Euch gehört.', 'Einen Augenblick.']),
  maceman4: calls('hearty', 'grumbling',
    ['Wer braucht eins aufs Eisen?', 'Der Griff sitzt fest.', 'Den hab ich selbst geschmiedet.', 'Wo darf ich ran?'],
    ['Wir sind auf dem Weg.', 'Zur Seite, Leute!', 'Kolben schultern!'],
    ['Haut drauf, bis es klingelt!', 'Auf den Helm!', 'Und noch ein Schlag!'],
    ['Ich bin nicht taub.', 'Gebt mir lieber was zu tun.']),
  swordsman4: calls('steady', 'blunt',
    ['Befehlt.', 'Schwert und Schild bereit.', 'Wir stehen zu Euch.', 'Die Klinge hält.', 'Wer führt die Vorhut?'],
    ['Hinter mir aufreihen.', 'In guter Ordnung.', 'Wie befohlen.', 'Schritt, Leute. Schritt.'],
    ['Die Schilde zusammen!', 'Klingen frei! Auf sie!', 'Haltet die Linie!', 'Mit mir! Voran!'],
    ['Den Befehl kenne ich.', 'Ein Wort reicht.']),
  knight4: calls('proud', 'impatient',
    ['Meine Lanze für Euch.', 'Wer reitet mit?', 'Gebt mir den Vortritt.', 'Die Steigbügel sitzen.', 'Zeigt mir meine Bahn.'],
    ['Gebt den Weg frei.', 'Zügel aufnehmen.', 'Im Trab, mir nach.', 'Ich reite schon.'],
    ['Lanzen einlegen!', 'Im Galopp! Voran!', 'Reitet an meiner Seite!', 'Die Sporen! Los!'],
    ['Mein Pferd scharrt schon.', 'Nun sagt schon, wohin.']),
  axeman4: calls('rough', 'wry',
    ['Die Schneide ist blank.', 'Soll ich was aufmachen?', 'Ein Mann, eine Axt.', 'Wo soll es splittern?'],
    ['Alle Mann mitkommen.', 'Setzt euch in Gang.', 'Bin schon dabei.'],
    ['Äxte raus!', 'Wir hacken uns durch!', 'Schlagt eine Kerbe rein!'],
    ['Rufen könnt Ihr.', 'Ich höre Euch bis zum Hafen.']),
  javelin3: calls('playful', 'impatient',
    ['Drei Speere hab ich.', 'Wer läuft mit mir?', 'Wie weit soll ich werfen?'],
    ['Ich laufe vor.', 'Ich bin schon fort.', 'Kommt, schnelle Füße!'],
    ['Speere hoch! Werfen!', 'Auf mein Zeichen! Jetzt!', 'Hin, werfen, zurück!'],
    ['Die Beine wollen los.', 'Hab ich gehört.']),
};

// A villager keeps a personal line for each situation, including while leaving.
const lines = (frei, gut, schlecht, hunger, winter, regen, angst, krank, fort) => ({
  frei: [frei].flat(), gut: [gut].flat(), schlecht: [schlecht].flat(), hunger: [hunger], winter: [winter],
  regen: [regen], angst: [angst], krank: [krank], fort: [fort],
});

export const villagerLines = {
  w6: lines(
    'Wer nimmt mich in Dienst?', 'Heute darf ich mit an die Tafel.', 'Hier hört mir keiner zu.',
    'Ist noch ein Stück Brot da?', 'Die Zehen sind taub.', 'Mein letztes Kleid ist nass.',
    'Wartet! Nehmt mich mit!', 'Mir ist so heiß und so kalt.', 'Ich gehe zu meiner Schwester.'),
  w7: lines(
    'Wer hilft mir auf dem Markt?', 'Alles verkauft. Bis auf den Korb!', 'Bald zahlt hier keiner mehr.',
    'Nicht mal ein Krümel.', 'Die Äpfel frieren fest.', 'Deckt mir das Mehl ab!',
    'Lasst die Körbe! Lauft!', 'Ich krieg keine Luft.', 'Ich zieh zum nächsten Markt.'),
  w8: lines(
    'Wo kann ich mit anpacken?', 'Hier bleibe ich wohl.', 'Da oben sehen sie uns nicht.',
    'Die Schüssel bleibt wohl leer.', 'Der Nordwind beißt.', 'Her mit dem Tuch. Ihr werdet nass.',
    'Den Kleinen zuerst rein!', 'Ich lege mich kurz hin.', 'Den Heimweg kenn ich.'),
  w9: lines(
    'Die Kleine schläft. Ganz leise.', 'Heute haben alle drei gelacht.', 'Die Kinder wollen fort.',
    'Einen Löffel für die Kleine, bitte.', 'Rückt näher zusammen, Kinder.', 'Schon wieder nasse Windeln.',
    'Wo ist mein Jüngster?', 'Weckt mich, wenn sie schreit.', 'Nehmt euch an die Hand. Wir gehen.'),
  w10: lines(
    'Hier saß früher mein Mann.', ['So gut ging es uns lange nicht.', 'Sogar der Kleine hat jetzt Schuhe.'],
    ['Vier Herren und immer mehr Abgaben.', 'Wir hatten schon bessere Zeiten.'],
    'Weich mir die Kruste ein.', 'Der Winter geht auch vorbei.', 'Mein Knie wusste es gestern schon.',
    'Gebt mir den Stock! Schnell!', 'Helft mir bitte auf die Bank.', 'Noch einmal umziehen. In meinem Alter.'),
  m10: lines(
    ['Die Balken hier sind von mir.', 'Setz dich zu mir auf die Bank.'],
    ['Gutes Holz. Das hält noch lange.', 'Meine Enkel spielen wieder draußen.'],
    ['Keiner hört mehr auf uns Alte.', 'Die halbe Gasse steht schon leer.'],
    'Einen Kanten Brot, wenn ihr habt.', 'Legt noch ein Scheit nach.', 'Die alte Rinne läuft schon über.',
    'Stützt mich! Ich komm nicht mit!', 'Das Herz stolpert wieder.', 'Meinen Hammer nehme ich mit.'),
  m11: lines(
    ['Ich darf schon mit an die Säge.', 'Den Karren zieh ich allein.'],
    ['Heut hab ich meinen Lohn bekommen.', 'Bald reicht es für eigene Stiefel.'],
    ['Der Meister schickt mich heim.', 'Den ganzen Tag umsonst geschuftet.'],
    'Seit gestern nur ein Apfel.', 'Die Finger kleben mir am Eisen.', 'Bis in die Schuhe läuft das rein.',
    'Schnell! Unter das Dach da!', 'Ich zittere am ganzen Leib.', 'Ich finde anderswo einen Meister.'),
};
