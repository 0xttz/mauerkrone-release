// Gemeinsames Vokabular von Simulation und Darstellung: Figuren (kind), Bewegungen (anim), getragene Gegenstaende (carry).
export const ANIMS = [
  'idle', 'walk', 'run', 'carry',            // stehen, gehen, laufen, gehen mit Last
  'chop', 'saw', 'hammer', 'dig', 'pick',     // Baum faellen, saegen, haemmern (Amboss/Werkbank), graben, hacken (Stein)
  'sow', 'reap', 'pluck', 'milk', 'shear',    // saeen/hacken, mit Sense maehen, Obst/Trauben pfluecken (Arme hoch), hockend melken, scheren
  'stir', 'knead', 'sew', 'fish', 'pour',     // Kessel ruehren, kneten, sitzend naehen/weben, angeln, ausgiessen
  'sit', 'drink', 'talk', 'cheer', 'dance',   // sitzen, trinken, reden, jubeln, tanzen
  'pray', 'bless', 'sweep', 'juggle', 'lute', // knien, segnen, fegen/schaufeln, jonglieren, Laute spielen
  'sleep', 'ill', 'pilloried',                // liegen, krank kauernd, am Pranger
  'aim', 'shoot', 'xload', 'xshoot', 'throw', // Bogen gespannt, Bogenschuss, Armbrust spannen, Armbrustschuss, werfen
  'slash', 'stab', 'smash', 'block',          // Schwerthieb, Stoss, wuchtiger Schlag, parieren
  'push', 'climb', 'ride', 'charge',          // Geraet schieben, klettern, reiten im Schritt, Galopp
  'fall', 'dead',                             // sterben, liegen
  'eat', 'gallop',                            // Tier frisst, Tier rennt
  'guard', 'parry', 'flinch',                 // Kampfhaltung (Hut), Abwehr im Augenblick des Treffers, getroffen werden
  'hew', 'hew2', 'feat', 'salute',            // Angriffe und Meisterstueck eines Kampfstils (js/data/drill.js), Gruss mit der Waffe
  'ziehen', 'deckung', 'mauern',              // Darbietungen fuer Zwischenszenen (js/render/figures/darbietung.js): Kopf heben und Schwert ziehen, vor einem Geschoss ducken, Stein setzen
  'slash2', 'slash3', 'smash2',               // Abwechslung ohne Kampfschule: gleiche Dauer, gleicher Aufprall wie slash und smash
  'flinchL', 'flinchR',                       // getroffen von links, von rechts. 'flinch' gilt von vorn
  'fallA', 'fallHB', 'fallHL', 'fallHR', 'fallB', 'fallVL', 'fallVR', // Stuerze nach Richtung: H nach hinten, V nach vorn, L und R mit Drehung auf die Seite. Alle enden im Liegen
  'rueck', 'seitL', 'seitR',                  // gehen mit dem Gesicht zum Feind: rueckwaerts, nach links, nach rechts (aus Sicht der Figur). Takt aus dem Weg wie bei walk
  'stemmen',                                  // Spiess oder Langspiess gegen Reiter in den Boden gestemmt, wer keinen hat, bleibt in der Hut
  'flucht', 'hinken', 'torkeln', 'jubel',     // rennen mit gesenkter Waffe und Blick zurueck, verwundet gehen, halb bewusstlos gehen, Sieg mit der Waffe
  'frieren',                                  // Standing in the cold, arms crossed and shifting weight between feet
  // Handgriffe des Regiebuchs (docs/tagwerk/LIESMICH.md, Abschnitt 5)
  'griff', 'ernten',                          // aufrecht auf Brusthoehe hantieren, tief gebueckt schneiden und in den Korb legen
  'heb', 'setz',                              // aufnehmen und absetzen, 6 Takte, die Last wechselt in der Mitte. Je Trageart eine Fassung: hebS, hebB, hebF, hebH, hebY, hebA
  'lachen', 'sitzbrot', 'sitzkrug',           // Oberkoerper zurueck, Hand am Bauch; sitzend essen, sitzend trinken
  'brechen', 'schieben', 'tauchen',           // Haue in die Wand und hebeln, langer Stiel vor und zurueck, in ein Gefaess auf Huefthoehe tauchen
  'seilziehen', 'kurbeln', 'treten',          // Hand ueber Hand am Seil, Kurbel drehen, auf der Stelle steigen
  'binden', 'strecken', 'pruefen',            // Buendel knien und zuziehen, sich recken, Werkstueck auf Augenhoehe drehen
  'dreschen', 'schoepfen', 'verneigen',       // Flegel, tief schoepfen, sich verbeugen
  'stampfen', 'wetzen',                       // Stiel auf und ab, Klinge abziehen
  'hacken', 'schaben', 'schleifen',           // neue Namen auf alten Bewegungen: Feld hacken, Zugmesser oder Schabeisen, Werkstueck am Stein
  'einladen', 'reigen', 'klatschen',          // Verbeugung mit ausgestreckter Hand, gemeinsamer Wechselschritt, Beifall
  'schimpfen', 'sitzred', 'sitzhorch', 'sitzwarm', 'sitzklatsch', // wuetend drohen, sitzend reden/zuhoeren/waermen/klatschen
];
// Solange es zu einem Namen noch keine eigene Bewegung in js/render/figures gibt, zeigt die Figur diese. Kommt die neue dazu, gilt sie von selbst
export const ERSATZ = {
  heb: 'knead', setz: 'knead', griff: 'knead', ernten: 'knead', lachen: 'cheer', sitzbrot: 'sit', sitzkrug: 'sit', brechen: 'pick', schieben: 'stir', tauchen: 'knead', seilziehen: 'stir', kurbeln: 'stir', treten: 'knead', binden: 'knead', strecken: 'idle', pruefen: 'idle',
  dreschen: 'hammer', schoepfen: 'knead', verneigen: 'idle', stampfen: 'knead', wetzen: 'griff', hacken: 'hoe', schaben: 'saw', schleifen: 'saw',
  schimpfen: 'cheer', sitzred: 'sit', sitzhorch: 'sit', sitzwarm: 'sit', sitzklatsch: 'sit',
};
export const ANIM = Object.fromEntries(ANIMS.map((a, i) => [a, i]));

export const KINDS = {
  // Volk
  civ: ['peasant', 'peasantF', 'child', 'woodcutter', 'forester', 'quarryman', 'ironminer', 'pitchman', 'carter', 'trader', 'farmer', 'farmerF', 'dairymaid', 'swineherd', 'shepherd', 'hunter', 'fisher', 'miller', 'baker', 'brewer', 'innkeeper', 'bowyer', 'shafter', 'tanner', 'smith', 'armourer', 'weaver', 'beekeeper', 'chandler', 'vintner', 'presser', 'fireman', 'healer', 'bather', 'priest', 'nightman', 'ratcatcher', 'guard', 'judge', 'thief', 'guildmaster', 'cook', 'lady', 'courtier', 'jester', 'minstrel', 'groom', 'steward'],
  // Truppen
  mil: ['militia', 'archer', 'xbowman', 'spearman', 'pikeman', 'halberdier', 'pavisier', 'maceman', 'swordsman', 'knight', 'lightcav', 'monk', 'ladder', 'engineer', 'sapper', 'ranger', 'javelin', 'axeman', 'firebug', 'climber', 'banner', 'medic', 'lord', 'bandit', 'poacher'],
  // Tiere
  beast: ['cow', 'ox', 'pig', 'sheep', 'horse', 'deer', 'stag', 'wolf', 'dog', 'dachshund', 'chicken', 'goose', 'cat', 'rat', 'crow', 'heron', 'oxcart', 'karren'],
  // Belagerung (eigene Modelle mit beweglichen Teilen)
  engine: ['catapult', 'trebuchet', 'ram', 'belfry', 'mantlet', 'firebolt', 'firecart', 'ballista', 'mangonel', 'ladderUp'],
};
// getragene Dinge
export const CARRY = ['log', 'wood', 'stone', 'iron', 'pitch', 'wheat', 'flour', 'hops', 'ale', 'hide', 'wool', 'robe', 'wax', 'candle', 'grape', 'apple', 'cabbage', 'cheese', 'meat', 'fish', 'bread', 'honey', 'venison', 'wine', 'bow', 'xbow', 'spear', 'pike', 'mace', 'sword', 'leather', 'mail', 'bucket', 'waste', 'sapling', 'loot', 'milk',
  'korb', 'eimer', 'eimerVoll', 'kraxe', 'erz', 'scheite', 'korn', 'teig', 'glut', 'klinge', 'stange', 'tuch', 'waben', 'zeidel', 'jochLeer', 'vlies', 'haelfte', 'sense', 'kruege', 'kiste', 'schub', 'seil', 'steine',
  'laibe', 'stab', 'kolben', 'dolden', 'fass', 'kiepe', 'maische', 'kanne', 'bierkanne',
  'kalkhaut', 'bloesse', 'leder', 'garn', 'nasstuch', 'rottuch', 'draht', 'geflecht', 'rohling', 'bogenroh', 'armroh', 'wachskiste', 'dochte', 'kerzenreif', 'weinfass',
  'leereimer', 'loescheimer', 'wassereimer', 'pecheimer', 'kraeuter', 'trockenkraut', 'pulver', 'schale', 'trank', 'arznei', 'pechfass', 'schuessel', 'wachshonig', 'handkorb', 'handapfel', 'handtraube', 'handdolde'];
// schub: schiebt etwas vor sich her (geht mit 'push'), seil: zieht etwas am Seil hinter sich her. Beides zeichnet js/render/werkstueck.js. steine: zwei Steine auf den Armen des Fuhrmanns. laibe: Brot, das noch auskühlt. stab, kolben: kaltes Eisen in der Zange, Kopf eines Streitkolbens. dolden: Hopfen im Korb, fass, weinfass: leeres Fass im Brauhaus und in der Kelter, kiepe: leere Rückentrage aus Weide, maische: Eimer mit zertretenen Trauben, kanne, bierkanne: Kanne des Wirts, leer und voll. kalkhaut, bloesse, leder: Haut aus dem Kalk, geschabt, gegerbt. garn, nasstuch, rottuch: Knäuel, gefärbtes Tuch nass und trocken. draht, geflecht: Drahtspule, Kettenhemd in Arbeit. rohling, bogenroh, armroh: Stab, Bogen ohne Sehne, Armbrust ohne Sehne. wachskiste, dochte, kerzenreif: leere Kiste, Reif mit Dochten, mit Kerzen. leereimer, wassereimer: Eimer vom Brunnen, leer und mit Wasser, loescheimer: leer auf dem Rückweg vom Feuer, pecheimer: Eimer mit Pech. kraeuter, trockenkraut: Korb mit frischen und mit trockenen Bunden. pulver, schale, trank: Holzschale mit Zerstoßenem, leer, mit Trank. arznei: Korb der Heilerin mit Flaschen. pechfass: leeres Fass des Pechsieders
// Was nur zwischen zwei Handgriffen getragen wird: leere Gefaesse, Halbfertiges, Geraet. Nie eine Ware (js/data/goods.js), kommt also nie in ein Lager
export const ZWISCHEN = new Set(CARRY.slice(CARRY.indexOf('korb')));
// Beruf -> Figur
export const JOB_KIND = {
  kapellenzelt: 'priest', speicherkran: 'trader',
  woodcutter: 'woodcutter', forester: 'forester', quarry: 'quarryman', oxpost: 'carter', ironmine: 'ironminer', pitchery: 'pitchman', market: 'trader', orchard: 'farmerF', cabbage: 'farmerF', dairy: 'dairymaid', hunter: 'hunter', fisher: 'fisher', piggery: 'swineherd', wheat: 'farmer', mill: 'miller', bakery: 'baker', hopyard: 'farmer', brewery: 'brewer', inn: 'innkeeper',
  bowyer: 'bowyer', shafter: 'shafter', tanner: 'tanner', smith: 'smith', armourer: 'armourer', sheep: 'shepherd', weaver: 'weaver', bees: 'beekeeper', chandler: 'chandler', vineyard: 'vintner', winepress: 'presser', well: 'fireman', firewatch: 'fireman', healer: 'healer', bath: 'bather', chapel: 'priest', church: 'priest', minster: 'priest', abbey: 'priest', nightman: 'nightman', ratter: 'ratcatcher', guardhouse: 'guard', court: 'judge', guild: 'guildmaster',
  kitchen: 'cook', bower: 'lady', stage: 'jester', tourney: 'groom', tithe: 'steward', stable: 'groom', gestuet: 'groom',
};
