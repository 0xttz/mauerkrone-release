// Kapitel 2: Die Glocke. Bartenstein, um 1264. Du bist die Besatzung. Blatt mit Belegen: docs/KAPITEL-STAND.md. Regeln: js/sim/preussen-glocke.js
import { R, Z, sag, wenn, nach, ich, gesetzt } from '../missions/kit.js';
import { PARTEIEN } from '../parteien.js';
import { karteKap2, BURG2, WERKE2, WEG2, KESSEL, GLOCKE } from './karten-kap2.js';

const BL = 'blinder', RU = 'ruprecht', HE = 'hedwig', PO = 'posdraupote', C = 'chronist62', frage = id => ({ a: 'frage', id }), ziel = (k, txt, o) => ({ a: 'goal', goal: Z(k, txt, o) }), mittel = (was, o) => ({ a: 'mittel', was, ...o }), kam = (x, z, d) => ({ a: 'cam', x, z, d });
const ring = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]];
const werk = W => ({ pl: 1, x: W.x, z: W.z, steps: [['wall', 'palisade', ring(-6, -6, 6, 6), { gap: 0.1 }], ['b', 'lookout', -1, -1, 0], ['b', 'house', -5, 1, 0], ['b', 'brazier', 3, 3, 0]] });

export const KAP2 = {
  id: 'mb2', n: 'Die Glocke', ort: 'bartenstein', kind: 'preussen', kapitel: 2, sub: 'Bartenstein, im vierten Winter der Belagerung, um 1264', spielmittel: 'glocke', standBei: [900, 2900, 4300],
  intro: [
    R(PO, 'Ihren Stärksten, Miligedo, haben wir mit einer List erschlagen. Darauf haben sie dreißig Geiseln vor dem Tor gehängt, unsere Söhne. Zwei waren von meiner Schwester. Seitdem frage ich nicht mehr, wann wir heimgehen.', 'zornig'),
    R(PO, 'Man lernt sie kennen in vier Wintern. Ich weiß, wann sie beten. Siebenmal am Tag läutet es und einmal mitten in der Nacht. Solange es läutet, sind sie da.'),
    R(HE, 'Korn haben wir keins. Die Pferde sind gegessen. Die Häute habe ich zweimal gekocht, beim zweiten Mal war es eher Suppe.', 'besorgt'),
    R(RU, 'Heute Nacht gehen wir. Zwei Gruppen. Ich nach Königsberg. Das ist auch eingeschlossen, ich weiß, aber dort ist noch ein Fluss. Hedwig nach Elbing. Aber wenn die Glocke schweigt, sind sie in einer Stunde hier.'),
    R(BL, 'Ich bleibe. Ich sehe ohnehin nicht, wohin ihr lauft. Sagt mir nur die Zeit, bis ich sie selber weiß.'),
  ],
  outro: [
    R(C, 'Danach gingen die Heiden vorsichtig hinein und fanden einen alten, blinden Bruder am Seil. Sie erschlugen ihn.'),
    R(PO, 'Ich habe das Seil gesehen. Es war an einer Stelle ganz dünn von seinen Händen.'),
    R('schreiberin', 'Item eine Burg, leer. Item eine Glocke. Der Chronist lobt beide Gruppen und vergisst den Namen des Alten. Ich hätte hier gern einen eingetragen.'),
  ],
  map: { gen: karteKap2() },
  players: [
    ich({ fest: true, name: 'Die Besatzung', sex: 'm', color: 5, arms: PARTEIEN.orden.wappen, partei: 'orden', nokeep: true, start: 0, gold: 0, rank: 1, maxRank: 1, people: 0, locked: ['stairs', 'gate1', 'gateWood', 'lookout', 'turret', 'towerSq', 'pit', 'logs', 'brazier', 'oil', 'kennel', 'stock', 'woodcutter', 'forester', 'quarry', 'oxpost', 'ironmine', 'pitchery', 'market', 'granary', 'orchard', 'cabbage', 'dairy', 'hunter', 'fisher', 'piggery', 'wheat', 'mill', 'bakery', 'hopyard', 'brewery', 'inn', 'bowyer', 'shafter', 'tanner', 'smith', 'armourer', 'bees', 'chandler', 'house', 'well', 'healer', 'chapel', 'nightman', 'ratter', 'bridge', 'wall', 'wallLow', 'palisade', 'moat', 'pitchline'] }),
    { name: 'Die Belagerer', sex: 'm', color: 0, arms: PARTEIEN.prussen.wappen, partei: 'prussen', ai: null, team: 1, nokeep: true, start: 99 },
  ],
  opt: { kalender: { ab: '1264-02-05 06:30', tag: 4800 }, peace: 0, events: false, raids: false, crime: false, rats: false, waste: false, illness: false },
  prep: [
    { pl: 0, x: BURG2.x, z: BURG2.z, steps: [['wall', 'palisade', ring(-12, -10, 12, 10)], ['b', 'gateWood', -12, -5, 3], ['b', 'lookout', -11, -9, 0], ['b', 'lookout', -11, 2, 0], ['b', 'chapel', 1, -1, 0], ['b', 'house', -8, -8, 0], ['b', 'house', 4, -8, 0], ['b', 'house', -8, 4, 0], ['b', 'bakery', 6, 4, 0], ['b', 'well', -2, -6, 0],
      ['guard', 'swordsman', 4, [-5, 0], { st: 'hold' }], ['guard', 'axeman', 3, [-5, 2], { st: 'hold' }], ['guard', 'monk', 1, [-3, 3], { st: 'hold' }], ['guard', 'xbowman', 6, [-10, -8], { st: 'hold', up: 1 }], ['guard', 'spearman', 2, [-9, 1], { st: 'hold' }]] },
    ...WERKE2.map(werk),
  ],
  goals: [
    Z('flag', 'Bleibt still bis zur Non', { f: 'non', n: 1, once: 1, hint: 'Legt die Schützen an den hellen Platz am Zaun. Kommt ein Trupp, lasst ihn auf acht Schritt heran und drückt dann „Jetzt!“. Je vier, die liegen bleiben, fehlt nachts eine Streife. Und nicht jeder, der kommt, will kämpfen.' }),
    Z('flag', 'Bringt beide Gruppen fort', { f: 'nie', n: 1, hint: 'Mindestens acht von euch müssen ankommen, auf jedem der beiden Wege mindestens drei. Nach jedem Läuten schauen die Wachen eine halbe Minute zur Burg: dann laufen. Sonst schleichen, von Versteck zu Versteck. Horcht eine Streife, hinlegen, dann geht sie weiter.' }),
  ],
  fragen: {
    kessel: { who: RU, txt: 'Heute tragen sie den großen Kessel vom Westwerk ins Nordwerk. Darin kochen sie, was sie ihren Göttern weihen. Das ist ihnen so ernst wie mir mein Kasten mit den Reliquien. Sieben Mann tragen, und sie streiten sich schon.', frist: 800, sonst: 1, wahl: [
      { n: 'Überfallen', d: 'Schickt Leute durchs Westtor hinaus, zwischen die beiden Werke, bevor er drüben ist. Gelingt es, fehlen nachts zwei Streifen. Es kann Leben kosten.', buch: ['kap2.kessel', 'überfallen'], tun: [sag(RU, 'Dann los. Und wer an den Kessel kommt: nicht hineinfassen, bevor wir zurück sind.', ...KESSEL[1]), kam(82, 83, 62)] },
      { n: 'Ziehen lassen', d: 'Dann wird im Nordwerk gefeiert, und ab der Komplet schläft es seinen Rausch aus.', buch: ['kap2.kessel', 'gelassen'], tun: [sag(HE, 'Sie singen. Man riecht das Fleisch bis hierher. Ich habe den Leuten gesagt, es sei Rauch.', WERKE2[1].x, WERKE2[1].z)] }] },
    verwundete: { who: HE, txt: 'Vier können nicht laufen. Man kann sie tragen, wenn die anderen langsamer gehen. Sie haben gesagt, wir sollen sie dalassen, beim Alten. Sie haben es sehr höflich gesagt.', frist: 700, sonst: 0, wahl: [
      { n: 'Wir tragen sie', d: 'Vier Leute mehr in der Gruppe nach Elbing. Läuft man, ist die Trage langsamer und etwas leichter zu sehen. Beim Schleichen hält sie mit.', buch: ['kap2.verwundete', 'getragen'], tun: [sag(HE, 'Gut. Ich hätte es sonst selbst gemacht, und ich habe einen schlechten Rücken.')] },
      { n: 'Sie bleiben beim Blinden', d: 'Die Gruppen sind schneller. Niemand wird die vier wiedersehen.', buch: ['kap2.verwundete', 'geblieben'], tun: [sag(BL, 'Dann bin ich nicht allein. Einer von ihnen kann zählen, sagt er.')] }] },
    karren: { who: HE, txt: 'Ein Pruße mit einem Karren voll Reisig. Er hat uns gesehen, wir haben ihn gesehen. Er sagt: „Kayat thu?“ Wo willst du hin. Gute Frage.', frist: 300, sonst: 0, wahl: [
      { n: 'Lasst ihn fahren', d: 'Vielleicht redet er. Das kostet zwei Schläge Vorsprung.', buch: ['kap2.karren', 'gefahren'], tun: [mittel('karren', { n: -2 }), sag(HE, 'Er hat uns einen Laib hingelegt, bevor er weiterfuhr. Einen ganzen Laib. Ich habe ihn angestarrt, als wäre er vom Himmel gefallen.')] },
      { n: 'Bindet ihn an den Baum', d: 'Er redet erst, wenn ihn jemand findet. Drei Schläge Vorsprung. Es ist Februar.', buch: ['kap2.karren', 'gebunden'], tun: [mittel('karren', { n: 3 }), sag(HE, 'Wir haben ihm meine Decke umgelegt. Ich sage das nicht, damit es besser klingt.')] }] },
  },
  szenen: [
    { ab: 'anfang', x: 112, z: 112, zeigt: 'Morgengrauen im Schnee, die Burg ohne Rauch und ohne Laut. Kamera langsam über den Zaun: Im Hof liegen sechzehn Leute und halten den Atem an.' },
    { ab: 'nacht', x: GLOCKE[0], z: GLOCKE[1], zeigt: 'Der Blinde tastet nach dem Seil, zählt mit den Lippen und zieht. Draußen drehen sich in drei Werken die Köpfe.' },
    { ab: 'stille', x: GLOCKE[0], z: GLOCKE[1], zeigt: 'Das Seil hängt still. Der Alte sitzt darunter und dreht den Kopf zur Tür, durch die Schnee hereinweht.' },
  ],
  trig: [
    { at: 10, do: [sag(RU, 'Alle hinlegen. Kein Rauch, kein Husten, keine Glocke. Sie sollen glauben, wir seien tot. Es fehlt ja nicht viel.'), kam(106, 107, 48)] },
    wenn(gesetzt('korbKommt'), sag(HE, 'Nur drei, und ein Korb. Wer Hunger hat, wird neugierig. Wer satt ist, auch.')),
    wenn(gesetzt('korb'), sag(HE, 'Brot. Das ist Brot. Keiner geht. Wer geht, den hau ich selber.')),
    wenn({ k: 'all', of: [gesetzt('korbLiegt'), { k: 'mittel', f: 'tot', n: 1, below: true }] }, sag(PO, 'Vier Winter Hunger, und das Brot steht noch da. Da drinnen lebt keiner mehr, sagen die Jungen. Diesmal gehen sie alle auf einmal nachsehen.', WERKE2[0].x, WERKE2[0].z)),
    wenn(gesetzt('korbSchuss'), sag(PO, 'Es sind noch welche drin. Hungrig genug, um auf Brot zu schießen. Heute Nacht steht eine Streife mehr.', WERKE2[0].x, WERKE2[0].z)),
    wenn(gesetzt('non'), { a: 'flag', f: 'x' }, sag(BL, 'Non. Darf ich jetzt? Ich habe den ganzen Tag nicht geläutet. Die Hände wissen gar nicht, wohin.', ...GLOCKE), frage('kessel')),
    nach({ k: 'any', of: [gesetzt('kesselDa'), gesetzt('kesselWeg'), gesetzt('kesselRuhe')] }, 0.1, frage('verwundete')),
    wenn({ k: 'all', of: [gesetzt('komplet'), { k: 'buch', b: 'kap2.kessel', v: 'gelassen' }] }, sag(RU, 'Im Nordwerk schnarchen sie. Geht dort vorbei, aber tretet auf keinen.', WERKE2[1].x, WERKE2[1].z)),
    wenn({ k: 'all', of: [gesetzt('komplet'), gesetzt('kesselDa')] }, sag(RU, 'Zwei Streifen fehlen. Die streiten noch um den Kessel.')),
    wenn(gesetzt('kesselDa'), sag(RU, 'Wir haben ihn. Er ist leer. Im Westwerk schreien sie das Nordwerk an, und das Nordwerk schreit zurück. Alle wieder herein, bevor sie fertig sind.', ...KESSEL[1])),
    wenn(gesetzt('kesselWeg'), sag(RU, 'Der Kessel ist drüben, und wir sind hungriger als vorher. Alle zurück hinter den Zaun.', ...KESSEL[1])),
    wenn(gesetzt('nacht'), { a: 'szene', id: 'mb2.nachtseil' }, ziel('mittel', 'Ruprechts Gruppe zum Weg nach Königsberg', { f: 'koenigsberg', n: 4, once: 1, opt: 1, hint: 'Nach Norden, zwischen Westwerk und Nordwerk hindurch, dann durch den Wald. Zwei Rundgänge kreuzen den Weg. Die Verstecke sind eingezeichnet.' }), ziel('mittel', 'Hedwigs Gruppe zum Weg nach Elbing', { f: 'elbing', n: 4, once: 1, opt: 1, hint: 'Nach Südwesten, zwischen Westwerk und Fluss hindurch. Drei Rundgänge kreuzen den Weg. Die Verstecke sind eingezeichnet.' }), kam(100, 106, 80)),
    wenn(gesetzt('leer'), sag(PO, 'Das Tor stand offen. Drinnen einer am Seil, der nichts sieht. Vier Winter, und sie gehen, ohne etwas zu sagen. Holt die Reiter.', ...GLOCKE)),
    wenn(gesetzt('aus_koenigsberg'), sag(RU, 'Der Wald. Ich habe den ganzen Weg auf die Reliquien eingeredet, leise. Sie haben sich nicht beschwert.', WEG2.koenigsberg.x, WEG2.koenigsberg.z)),
    wenn(gesetzt('aus_elbing'), sag(HE, 'Wir sind durch. Es riecht nach Fisch. Ich habe noch nie etwas so Schönes gerochen.', WEG2.elbing.x, WEG2.elbing.z)),
    wenn({ k: 'all', of: [gesetzt('schlaege'), { k: 'buch', b: 'kap2.verwundete', v: 'getragen' }] }, sag(BL, 'So. Jetzt ist es ruhig. Eins, zwei, drei.', ...GLOCKE)), wenn({ k: 'all', of: [gesetzt('schlaege'), { k: 'buch', b: 'kap2.verwundete', v: 'geblieben' }] }, sag(BL, 'Eins, zwei. Drei, sagt der Junge neben mir. Er zählt für uns beide.', ...GLOCKE)), wenn(gesetzt('schlaege'), kam(GLOCKE[0], GLOCKE[1], 34)),
    wenn(gesetzt('weit'), frage('karren')),
    wenn({ k: 'all', of: [gesetzt('weit'), { k: 'buch', b: 'kap1.hinaus', v: 'durch' }] }, sag(HE, 'In Königsberg sollen sie Leute durchgelassen haben, mitten im Schnee, erzählt man. Die Samländer. Ich habe es nicht geglaubt. Jetzt hoffe ich darauf.')),
    wenn(gesetzt('zwei'), sag(RU, 'Man hört sie nicht mehr. Wir zählen trotzdem mit. Alle drei Stunden bleibt einer stehen und hebt den Finger.')),
    wenn(gesetzt('stilleLeer'), sag(PO, 'Der Alte sitzt noch da und fragt, ob es schon Zeit ist. Niemand von uns hat ihm geantwortet.', ...GLOCKE)),
    // Two rehearsals guarantee at least 17 more strikes. Even losing two to the cart costs at most four arrivals.
    wenn(gesetzt('stille'),
      { a: 'szene', id: 'mb2.letzterschlag', ohne: { k: 'any', of: [
        { k: 'mittel', f: 'uebung', n: 2, below: true },
        { k: 'mittel', f: 'da', n: 10, below: true },
        { k: 'all', of: [{ k: 'mittel', f: 'da', n: 12, below: true }, { k: 'mittel', f: 'karren', n: 3, below: true }] },
      ] } },
      { ...sag(PO, 'Es hat nicht geläutet. Ich stand schon auf der Leiter, bevor ich wusste, warum.'), ohne: gesetzt('mb2.letzterschlag') }),
  ],
  fail: [{ k: 'mittel', f: 'leute', n: 8, below: true, txt: 'Es sind keine acht mehr übrig, die gehen könnten.' }],
  tips: [
    'Zuerst geht nur Hedwigs Gruppe. Ruprecht bleibt beim Blinden, bis der zweimal geübt hat. Solange läutet er zur Zeit von selbst.',
    'Wer den Blinden früh allein lässt, spart Zeit und bezahlt sie später.',
    'Horcht eine Streife, legt euch hin. Dann geht sie weiter.',
    'Geht erst los, wenn die Laterne sich entfernt, und legt euch nie auf einen Rundgang.',
    'Entdeckt? Ins nächste Versteck und hinlegen. Dort findet euch niemand.',
  ],
};
