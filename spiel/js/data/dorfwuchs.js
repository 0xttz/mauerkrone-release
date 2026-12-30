// Das gewachsene Dorf: Was sich mit der Zeit zwischen den Häusern ansammelt. Reine Daten für js/core/dorfplan.js (wo steht was?) und js/render/dorfwuchs.js (Bild).
// Nichts davon gibt es in der Rechnung: kein Ding sperrt einen Weg, einen Bauplatz oder einen Blick. Einzige Ausnahme: Wer vor vollem Lager wartet, setzt seine Ware nicht darauf ab. Es folgt allein aus dem Stand der Welt. Im Spielstand steht nur, wo jedes Ding seinen Platz gefunden hat (p.wuchs, siehe js/core/dorfplan.js).
// Neue Sache: eine Zeile in DING, dann bei einer der acht Regeln nennen. Zeiten in Spielminuten, Strecken in Kacheln.
export const MINUTE = 600;

export const WUCHS = {
  schritt: 40, bild: 50, // so oft sieht die Rechnung nach (Takte), höchstens eine neue Sache je Schritt. bild: so oft liest das Bild nach, dazu bei jedem Neubau
  leer: 0.34,            // dieser Anteil der Stellen bleibt leer
  jeBurg: 120, imBild: 160, fern: 80,
  // Zwei Schwellen je Ding, als Tiefe von w.pfad (83 heißt: jede Minute einer): Neu stellt es niemand hin, wo gegangen wird. Was steht, weicht erst einem richtigen Weg. Dazwischen bleibt alles, wie es ist
  // jeweils [breit, schmal]: Was schmal an der Wand lehnt (bis zur halben Tiefe `schmal`), verträgt etwas mehr, denn die Leute gehen in der Mitte der Kachel
  neu: [36, 58], raeumt: [72, 92], schmal: 0.25, laut: 9, // laut: Haustüren in diesem Umkreis machen eine Wand unruhig
  wieder: [4, 20], sucht: 3, rest: 2, // Minuten: verbaut oder zertreten kommt es beim ersten Mal nach 4, danach erst nach 20 wieder, immer an anderer Stelle. sucht: kein Platz gefunden, dann wieder nachsehen. rest: so lange darf ein Zaunstück fern vom Haus auf das nächste warten
  traege: { arm: 2.5, hunger: 1.5 }, nach: 2, // so viele Minuten muss der Mangel anhalten, bis das Dorf es zeigt. Ist genug da, vergeht er doppelt so schnell: Wer sein Holz nur verbaut, gilt nicht als arm. Dann wechseln die Dinge nacheinander, über `nach` Minuten verteilt
  tuer: 1.9, tor: 4.5, wehr: 1.2, burg: 5, bau: 1.1, musse: 0.36, wasser: 1, haufen: 0.42, stamm: 0.3, gleis: 0.5, anfahrt: 0.95, // Abstand zu Türen, Toren, Mauern und Türmen, zur Hauptburg (Hof und Festtafel), zu Baustellen, zu Plätzen, an denen jemand steht, zum Wasser, zur Mitte eines Unrathaufens, zur Mitte eines Stumpfs oder Stamms. gleis: halbe Breite der Bahn, auf der der Ochsenkarren am Posten, an der Halde und am Lager hält, anfahrt: so weit reicht sie über Ochse und Achse hinaus
  hang: 0.17, hangland: 0.36, // größter Höhenunterschied unter einem Ding und unter einem ganzen Garten (jedes Beet darin steht für sich)
  alt: [4, 10],          // so alt gelten Bauten, die schon standen, als die Partie begann
};

// b, t: halbe Breite und halbe Tiefe, h: Höhe. fest: wirft einen eigenen Schatten, das kostet je Form einen Zeichenaufruf mehr. stamm: darf an einem Baumstumpf liegen. eigen: Form aus js/render/dorfwuchs.js, sonst aus dem Beiwerk der Bauten (js/render/models/dinge.js)
export const DING = {
  zaunstueck: { b: 0.62, t: 0.07, h: 0.56, fest: 1 }, holzstoss: { b: 0.6, t: 0.2, h: 0.74, fest: 1 }, reisig: { b: 0.5, t: 0.2, h: 0.3 }, beet: { b: 0.72, t: 0.33, h: 0.3, eigen: 1 }, beetkahl: { b: 0.72, t: 0.33, h: 0.15, eigen: 1 },
  bank: { b: 0.48, t: 0.12, h: 0.27 }, trog: { b: 0.46, t: 0.17, h: 0.28 }, misthaufen: { b: 0.5, t: 0.35, h: 0.9 }, karren: { b: 0.8, t: 0.36, h: 0.72, fest: 1 }, schlitten: { b: 0.6, t: 0.24, h: 0.42 },
  spaene: { b: 0.46, t: 0.4, h: 0.14, eigen: 1, stamm: 1 }, splitt: { b: 0.46, t: 0.4, h: 0.16, eigen: 1, stamm: 1 }, fass: { b: 0.29, t: 0.22, h: 0.56 }, bretterstapel: { b: 0.66, t: 0.24, h: 0.24 }, waescheleine: { b: 0.74, t: 0.18, h: 0.98, fest: 1 },
  heuhaufen: { b: 0.48, t: 0.4, h: 0.88, fest: 1 }, garben: { b: 0.3, t: 0.27, h: 0.6 }, saecke: { b: 0.32, t: 0.22, h: 0.36 }, backsteine: { b: 0.36, t: 0.22, h: 0.36 }, balken: { b: 0.72, t: 0.2, h: 0.28 }, netz: { b: 0.78, t: 0.2, h: 1.06, fest: 1 },
};

// Hausgarten: ein Fleck Land am Haus, das Stück für Stück bestellt und eingezäunt wird. teile: [Ding, x, z, Drehung, Minuten], örtlich, Haus bei -z. Der Fleck ist von Anfang an vergeben, sonst passte später der Zaun nicht mehr
const Q = Math.PI / 2;
export const LAND = {
  garten: { b: 1.36, t: 0.98, teile: [['beet', -0.56, -0.5, 0, 0], ['beet', -0.56, 0.32, 0, 2], ['beet', 0.78, -0.12, Q, 4.5], ['zaunstueck', -0.7, 0.9, 0, 6], ['zaunstueck', 0.62, 0.9, 0, 6.8], ['zaunstueck', -1.31, 0.24, Q, 7.6], ['zaunstueck', 1.31, 0.24, Q, 8.4]] },
  garten2: { b: 1.36, t: 0.98, teile: [['beet', 0.56, -0.5, 0, 0], ['beet', 0.56, 0.32, 0, 2.4], ['zaunstueck', 0.7, 0.9, 0, 4], ['zaunstueck', 1.31, 0.24, Q, 5], ['zaunstueck', -0.62, 0.9, 0, 6], ['heuhaufen', -0.72, 0.1, 0, 7.5]] },
};

// ---------- Die acht Regeln ----------
// ab: Minuten, bis das erste, zweite … Stück dasteht. Gezählt wird ab dem Tag, an dem alles beisammen ist, was die Regel braucht (das jüngste der beteiligten Häuser)
export const REGELN = {
  zaun: { luft: 5.5, ab: 1.4, je: 0.5, zahl: 3, jeHaus: 2, nah: 1.5, ecke: 0.8 }, // zwei Nachbarhäuser: Zaun auf der Grenze oder in der Flucht der Rückwände, Stück für Stück, mit einem Durchgang. nah: so dicht am Haus fängt er an. ecke: bis hierhin lehnt ein Stück am Haus und darf allein stehen
  leine: { luft: 6.5, ab: 2.2, anteil: 0.6, weit: [1.2, 2, 3] },                 // zwei Nachbarhäuser: Wäsche dazwischen, auch über Eck, sonst im Hof des jüngeren, bei trockenem Wetter. Höchstens eine je Haus. weit: Abstand zur Wand
  wand: { ab: [0.5, 3, 8], eng: [['reisig', 'holzstoss', 'holzstoss'], ['holzstoss', 'reisig', 'holzstoss'], ['reisig', 'fass', 'holzstoss']], frei: [['reisig', 'holzstoss', 'heuhaufen'], ['holzstoss', 'heuhaufen', 'reisig'], ['reisig', 'bretterstapel', 'holzstoss']] }, // ein Haus: Vorrat an der ruhigen Wand. frei: ohne Nachbarn in 7 Kacheln ist mehr Platz
  garten: { ab: 1.2, bank: 4 },                                                  // ein Haus: Garten, der wächst (LAND). Wo dafür kein Platz ist, wenigstens ein Beet an der Wand. Dazu eine Bank zur Gasse, wenn noch keine vor der Tür steht
  brunnen: { haus: 14, zahl: 2, ab: [0.8, 3.5] },                                // Brunnen mit zwei Häusern ringsum (Abstand zur Hauswand): Trog, dann Bank
  hof: { ab: [1, 6], stall: ['dairy', 'piggery', 'sheep', 'stable', 'oxpost', 'gestuet'], ding: { default: ['misthaufen', 'misthaufen'], stable: ['misthaufen', 'heuhaufen'], oxpost: ['heuhaufen', 'misthaufen'], gestuet: ['misthaufen', 'heuhaufen'] } }, // Viehhof: Misthaufen an der Rückseite
  werk: {                                                                        // Betrieb, in dem gearbeitet wird: Werkstoff und Abfall in Stufen, dazu ein Karren zwischen Lager und Werkstatt. Steht die Arbeit sechs Wochen still, ist alles weggeräumt
    ab: [1, 4, 9], karren: 2.5, weit: 20, lager: ['stock', 'granary', 'speicherkran', 'tithe'],
    ding: {
      woodcutter: ['spaene', 'bretterstapel', 'spaene'], quarry: ['splitt', 'splitt', 'splitt'], ironmine: ['splitt', 'splitt'], bowyer: ['spaene', 'bretterstapel'], shafter: ['spaene', 'bretterstapel', 'spaene'], siegeyard: ['spaene', 'bretterstapel'],
      brewery: ['fass', 'fass'], inn: ['fass', 'fass'], winepress: ['fass', 'fass'], tanner: ['fass', 'reisig'], pitchery: ['holzstoss', 'fass'], bakery: ['reisig', 'holzstoss'], smith: ['holzstoss', 'splitt'], armourer: ['holzstoss'], forester: ['reisig'], kitchen: ['holzstoss', 'fass'],
    },
  },
  baum: { ort: ['well', 'fountain', 'market', 'inn', 'chapel', 'church', 'kapellenzelt', 'hain'], haus: 14, weit: 12, hof: 9, je: 4, ab: 3 }, // großer Baum am Platz oder beim Haus, Nachbarn in der Nähe: Bank darunter. Je vier Häuser eine
};

// ---------- Was die Lage daraus macht ----------
// Der Platz bleibt, nur die Sache wechselt. '' = steht jetzt nicht da. Die Lagen heißen wie in js/data/musse.js, arm: Holz oder Geld sind aus
export const LAGEN = {
  winter: { beet: 'beetkahl', waescheleine: '', karren: 'schlitten' },
  nass: { waescheleine: '' },
  hunger: { beet: 'beetkahl', heuhaufen: '' },                                    // abgeerntet, das Vieh hat das Heu gefressen
  arm: { holzstoss: 'reisig', bretterstapel: '', fass: '', zaunstueck: 'luecke' }, // was brennt, ist verbrannt. luecke: jedes dritte Stück fehlt
  gefahr: { waescheleine: '', karren: '', schlitten: '', heuhaufen: '', fass: '' }, // hereingeholt, was dem Feind nützt
};
export const ARM = { holz: 6, gold: 40 };

// ---------- Hand der Partei ----------
// Nur Formen, die es im Beiwerk schon gibt. Was fehlt, sieht aus wie überall
export const PARTEI = {
  orden: { reisig: 'holzstoss', bretterstapel: 'backsteine', heuhaufen: 'garben', waescheleine: '' }, // Ordnung und Backstein
  prussen: { bretterstapel: 'balken', fass: 'reisig', karren: 'schlitten' },                         // Waldleute
  litauen: { fass: 'garben', bretterstapel: 'balken', reisig: 'heuhaufen' },                         // Pferde brauchen Heu
  polen: { fass: 'saecke', reisig: 'garben' },                                                       // Kornland
  danzig: { heuhaufen: 'netz', reisig: 'fass', bretterstapel: 'saecke' },                            // Hafen und Handel
};
