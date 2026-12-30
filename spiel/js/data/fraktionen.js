// Fraktionswahl: Was man vor Gefecht und freiem Bauen über eine Partei liest, und wer sie als Gegner anführt. Bauweise, Farbe, Wappen und Bauwerk selbst stehen in parteien.js. Reine Daten, ohne DOM.
//   name, wo Kurzname und Gegend für die Karte, fuer = „Du baust für …“, wenn der Name gebeugt wird         satz     ein Satz zum Wesen         wahr     ein verbürgter Satz, damit Eroberung und Gegenwehr nicht zur Kulisse werden
//   eigen    zwei bis drei Besonderheiten, die das Spiel heute wirklich einlöst: { bild, n, d }. bild = Zeichen aus js/ui/art (b:<Bau>, Truppe). Zahlen kommen aus den Spielwerten.
//            modelle = Kennungen in js/render/models, von denen der Satz lebt, bau = Bau aus buildings.js (der Satz nennt den Rang, ab dem man ihn setzen darf), tracht = gebackene Figuren (tracht.js), stoff = Häuser in den Baustoffen der Partei (render/models/bauweise.js). tests/fraktionen.mjs prüft alle vier. Was parteien.js nur plant, steht hier nicht.
//   herr     Burgherr aus lords.js, nach dessen Art die Partei als Gegner spielt         leiter   Kennung in leiter.js: Name, Bildnis, Sätze
//   motto, d, tip   Steckbrief des Gegners
import { BLD } from './buildings.js';
import { SLOT_CAP, SLOTS_PER_STOCK } from './balance.js';
import { PARTEIEN } from './parteien.js';
import { LORDS, aiPlayer } from './lords.js';
import { LEITER } from './leiter.js';

const B = BLD, ab = t => (B[t].rank > 1 ? `Ab Rang ${B[t].rank}` : 'Vom ersten Tag an'), mal = (a, b) => ({ 2: 'doppelt', 3: 'dreimal' }[a / b] || `${a / b}-mal`), plaetze = SLOTS_PER_STOCK * SLOT_CAP, pro = v => `${Math.round(v * 100)}\u00a0%`;
export const FRAKTIONEN = {
  orden: {
    name: 'Deutscher Orden', fuer: 'den Deutschen Orden', wo: 'Ordensland Preußen', wahr: 'Das Land nahm der Orden mit dem Schwert. Frei blieb nur, wer Christ wurde.',
    satz: 'Mönche im Harnisch. Der Orden baut in Backstein, lebt nach der Glocke und führt über alles Buch.',
    eigen: [
      { bild: 'b:keep', n: 'Burg aus Backstein', d: 'Konventshaus, Türme, Tore und Ringmauer', modelle: ['orden:keep', 'orden:turret', 'orden:towerSq', 'orden:towerRd', 'orden:gate1', 'orden:gate2'] },
      { bild: 'b:bower', n: B.steinofen.n, d: `${ab('steinofen')}: glühende Steine unter dem Saal, +${B.steinofen.bonus.pop}\u00a0Beliebtheit`, bau: 'steinofen' },
      { bild: 'knight', n: 'Ritterbrüder', d: 'Weißer Mantel, schwarzes Kreuz', tracht: 1 },
    ],
    herr: 'irmhild', leiter: 'winrich', motto: 'Seid willkommen. Gegessen wird um sechs, gekämpft wird danach.',
    d: 'Über dreißig Jahre Hochmeister. Sein Haus führt er nach der Regel, seine Kriege nach dem Kalender, und halb Europa reitet als Gast mit.',
    tip: 'Schließt vor dem Winter Tor und Lücken. Fangt den Widder am Damm ab und greift die Bliden beim Aufbau an.',
  },
  prussen: {
    name: 'Prußen', fuer: 'die Prußen', wo: 'vom Samland bis ins Ermland', wahr: 'Fast alles, was man über sie weiß, haben ihre Gegner aufgeschrieben.',
    satz: 'Bauern, Fischer, Krieger. Sie bauen mit Holz und Erde und fällen keine heilige Eiche.',
    eigen: [
      { bild: 'b:gateWood', n: 'Burg aus Holz und Erde', d: 'Halle unter Stroh, Wall statt Mauer', modelle: ['prussen:keep', 'prussen:turret', 'prussen:towerSq', 'prussen:towerRd', 'prussen:gate1', 'prussen:gate2'] },
      { bild: 'b:garden', n: B.hain.n, d: `${ab('hain')}: +${B.hain.bonus.pop}\u00a0Beliebtheit und ${B.hain.pr}\u00a0Burgpracht`, bau: 'hain' },
      { bild: 'spearman', n: 'Krieger mit Gratschild', d: 'Umhang mit Fibel, kurzer Spieß, Kegelhelm', tracht: 1 },
    ],
    herr: 'hiltrud', leiter: 'herkus', motto: 'Hohe Türme. Von dort seht Ihr den Wald. Er sieht Euch auch.',
    d: 'Vom Orden erzogen, dann sein gefährlichster Gegner. Er kommt aus dem Wald, zündet an, was einzeln steht, und ist weg, ehe die Glocke läutet.',
    tip: 'Brunnen bauen und die Höfe bewachen. Schützen auf der Mauer halten ihn auf Abstand.',
  },
  litauen: {
    name: 'Litauen', wo: 'Trakai, Vilnius und die Rus', wahr: 'Über hundert Jahre hielten sie dem Orden stand. Raubzüge gab es auf beiden Seiten.',
    satz: 'Reiter aus Wald und Moor, die letzten Heiden Europas. Ihr Reich reicht bis Kiew.',
    eigen: [
      { bild: 'b:gateWood', n: 'Blockburg mit Wohnturm', d: 'Blockhäuser auf hohem Fuß aus Feldstein', modelle: ['litauen:keep', 'litauen:turret', 'litauen:towerSq', 'litauen:towerRd', 'litauen:gate1', 'litauen:gate2'] },
      { bild: 'horse', n: B.gestuet.n, d: `${ab('gestuet')}: Pferde ${mal(B.stable.job.t, B.gestuet.job.t)} so schnell, Platz für ${B.gestuet.job.cap}`, bau: 'gestuet' },
      { bild: 'spearman', n: 'Krieger mit Spitzhelm', d: 'Langer Rock, Eisenplättchen, Schild mit Grat', tracht: 1 },
    ],
    herr: 'zwiesel', leiter: 'kestutis', motto: 'Ich melde mich an, bevor ich komme. Das gehört sich so.',
    d: 'Kündigt seinen Besuch an und hält Wort. Sein Bruder Algirdas kommt auch, meistens von der anderen Seite.',
    tip: 'Ohne Reiter schickt er oft zwei Haufen. Siehst du sein Gestüt, halte Spieße an den Flanken bereit.',
  },
  polen: {
    name: 'Polen', wo: 'Krakau und Großpolen', wahr: '1410 siegte der König bei Tannenberg. Die Marienburg bekam er trotzdem nicht.',
    satz: 'Das größte Aufgebot weit und breit. Vor dem Kampf wird die Messe gehört, ganz.',
    eigen: [
      { bild: 'b:keep', n: 'Burg aus Feldstein', d: 'Achteckiger Bergfried, Wehrkrone aus Holz', modelle: ['polen:keep', 'polen:turret', 'polen:towerSq', 'polen:towerRd', 'polen:gate1', 'polen:gate2'] },
      { bild: 'faith', n: B.kapellenzelt.n, d: `${ab('kapellenzelt')}: Segen fürs Volk, ganz ohne Stein`, bau: 'kapellenzelt' },
      { bild: 'knight', n: 'Heer mit Strohbinden', d: 'Damit man im Gedränge die Eigenen erkennt', tracht: 1 },
    ],
    herr: 'adelheid', leiter: 'jagiello', motto: 'Es ist heiß heute. Steht Ihr gern in der Sonne?',
    d: 'Fromm, mild und nie in Eile. Er wartet, bis der Gegner müde ist, und kommt dann mit allen, die er rufen konnte.',
    tip: 'Bindet die erste Reihe im Nahkampf. Sobald die Reserve vorrückt, fallt ihr in die Flanke.',
  },
  danzig: {
    name: 'Danzig', wo: 'an Mottlau und Weichsel', wahr: '1457 half die Stadt, die Marienburg zu kaufen. Bezahlt wurde in Raten.',
    satz: 'Kaufleute, Zünfte und Schiffe. Was die Stadt nicht selbst erkämpft, das bezahlt sie.',
    eigen: [
      { bild: 'b:gate1', n: 'Rathaus statt Burg', d: 'Stufengiebel und Stadtmauer in Backstein', modelle: ['danzig:keep', 'danzig:turret', 'danzig:towerSq', 'danzig:towerRd', 'danzig:gate1', 'danzig:gate2'] },
      { bild: 'b:market', n: B.speicherkran.n, d: `${ab('speicherkran')}, am Wasser: Platz für ${plaetze} Stück, jeder Preis ${pro(B.speicherkran.trade)} besser`, bau: 'speicherkran' },
      { bild: 'xbowman', n: 'Bürger in Waffen', d: 'Brustblech, zwei Kreuze auf dem Schild', tracht: 1 },
    ],
    herr: 'richenza', leiter: 'niederhof', motto: 'Was kostet Eure Burg? Ich frage nur, wir haben Übung darin.',
    d: 'Kein Ritter, kein Schwert, aber eine Kasse. Was der Rat nicht kann, das mietet er, und gemietet wird nur das Beste.',
    tip: 'Seine Armbrüste hinter Schirmwänden kosten Nerven. Schnell heran oder gar nicht.',
  },
};
for (const id in FRAKTIONEN) Object.assign(FRAKTIONEN[id], { id, farbe: PARTEIEN[id].farbe, wappen: PARTEIEN[id].wappen });
export const FRAKTION_IDS = Object.keys(FRAKTIONEN);
// Der bisherige Weg ohne Partei, als eigene Wahl
export const EIGENE = {
  id: 'frei', name: 'Eigenes Banner', fuer: 'dein eigenes Haus', wo: 'aus dem Firngau', wahr: 'Dein Haus, das Firngau und seine zehn Burgherren sind von A bis Z erfunden.',
  satz: 'Dein Haus, deine Farben. Du dienst keinem Orden und keinem König und baust in hellem Stein.',
  eigen: [{ bild: 'b:keep', n: 'Steinerne Burg', d: 'In drei Stufen bis zum Palast' }, { bild: 'b:bannerpole', n: 'Dein eigenes Wappen', d: 'Schild, Figur und Farbe wählst du selbst' }],
};
export const partei = id => (Object.hasOwn(FRAKTIONEN, id || '') ? id : null);

// Steckbrief eines Gegners, gleich ob Burgherr (lords.js) oder Partei: dieselben Felder wie in LORDS, bild = Kennung für portrait() und spruch()
export function gegnerInfo(id) {
  const F = FRAKTIONEN[id]; if (!F) return LORDS[id] ? { ...LORDS[id], id, bild: id } : null; const L = LORDS[F.herr], P = LEITER[F.leiter];
  return { ...L, id, partei: id, bild: F.leiter, n: P.n, kurz: P.kurz, titel: '', bei: P.bei, seat: P.seat, sex: 'm', color: F.farbe, arms: F.wappen, motto: F.motto, d: F.d, tip: F.tip, herr: F.herr };
}
// Eintrag für World({ players }): gegner('volkmar', 2) oder gegner('orden', 3). Mit o.partei tritt auch ein Burgherr im Kleid einer Partei an
export function gegner(id, lvl = 2, o = {}) {
  const F = FRAKTIONEN[id]; if (!F) return aiPlayer(id, lvl, o); const P = LEITER[F.leiter];
  return aiPlayer(F.herr, lvl, { name: P.n, sex: 'm', lord: F.leiter, partei: id, color: F.farbe, arms: F.wappen, ...o });
}
// Eintrag für den Spieler: Partei bringt Wappen und Farbe mit, ohne sie bleibt alles beim eigenen Haus
export function spieler(id, ich = {}, o = {}) { const F = FRAKTIONEN[id]; return { name: ich.name || 'Burgherr', sex: ich.sex || 'm', color: F ? F.farbe : ich.color ?? 0, arms: F ? F.wappen : ich.arms || null, ...(F ? { partei: id } : {}), ai: null, ...o }; }
