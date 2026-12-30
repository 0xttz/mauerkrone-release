// Wendepunkte: die Fragen, die das Drehbuch schon stellte, und was aus den Antworten wird. Fünf Entscheidungen im Firngau, zwei davon öffnen einen zweiten Weg zum Ziel.
//   FAELLE   Fälle für die Audienz im Format von js/data/audienz.js. Zusätzlich hier: ruf 1 = nur eine Mission bestellt ihn · fest 1 = Beträge gelten, wie sie dastehen, ohne das Maß der Burg ·
//            wo / her als fester Ort · wer.sd, wer.traegt = Aussehen und Last je Person · soweit 1 = kostet höchstens, was da ist · zeigt = Folgen ohne Zahl [{ bild, txt, tip, gut }] · tun = Taten der Missionssprache nach der Antwort · nach 1 = wirkt erst in einem späteren Auftrag ·
//            sieh sets the camera distance after a choice. returnTicks restores the view unless another camera command took over.
//            stumm { wie: n } ohne Antwort gilt Antwort n, { frei: 1 } ohne Antwort bleibt alles beim Alten, dazu tun
//   SAAT     Nachspiele        WENDE   fertige Auslöser und Aufbauten je Mission, in kapitel1 bis kapitel4 nur eingehängt        WORT   Zeilen für Brief und Nachwort, die von einer Antwort abhängen (Feld wenn)
// Gedächtnis: Missionen mit buch: 'buch-firngau' schreiben { a: 'buch', f, n } und lesen { k: 'buch', f, n: 1 }. Je Antwort ein eigener Schlüssel, gesichert wird nur bei Sieg. Ohne Eintrag bleibt überall alles, wie es vorher war.
// Achtung m10: Dort heißt eine Flagge der Mission schon buch (das gestohlene Hauptbuch). In m10 deshalb nur lesen.
import { R, Z, B, U, sag, flagge, um, wenn, nach, alle, eins, gesetzt, sofern, wo } from './kit.js';
import { DREISEITIG } from './burgen.js';
import { LORDS } from '../lords.js';
import { RATIONS, WEEK } from '../balance.js';

// ---------- Kleine Schreibweisen ----------
const war = f => ({ k: 'buch', f, n: 1 }), nie = (...F) => (F.length > 1 ? alle(...F.map(f => nie(f))) : { ...war(F[0]), below: true }); // steht im Buch, steht nicht im Buch
const aus = f => ({ ...gesetzt(f), below: true }), falls = (f, zeile) => ({ ...zeile, wenn: war(f) }), sonst = (F, zeile) => ({ ...zeile, wenn: nie(...F) });
const nur = (f, ...tun) => sofern(nie(f), ...tun); // Taten, die nur mit diesem Eintrag gelten
const merke = (gruppe, f) => gruppe.map(g => ({ a: 'buch', f: g, n: g === f ? 1 : 0 })); // die anderen Schlüssel werden gelöscht: Wer eine Mission noch einmal anders spielt, soll nicht beides getan haben
const besuch = (id, o) => ({ a: 'besuch', id, ...o }), spaeter = (n, ...tun) => ({ a: 'spaeter', n, do: tun }), ziel = (goal, frist, wort) => ({ a: 'ziel', goal, ...(frist ? { frist, wort } : null) }), streich = zeile => ({ a: 'streich', zeile, all: true });
const weg = (k, zeile, txt, o) => Z(k, 'Anderer Weg: ' + txt, { zeile, weg: 1, opt: 1, once: 1, ...o }); // Zeile eines zweiten Weges, zeile = Kennung zum Streichen
const ZAHL = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
export const wochenWort = n => { if (n < 1) return 'keine ganze Woche mehr'; const u = Math.floor(n + 0.05), r = n - u, k = r > 0.6 ? u + 1 : u, z = ZAHL[k] || String(k); return `${r > 0.6 ? 'knapp ' : r > 0.25 ? 'gut ' : ''}${z} ${k === 1 ? 'Woche' : 'Wochen'}`; };

// ---------- p02: Siedlerwagen oder Grenzzoll in der Rauschachklamm, Folgen in p03, m01 und m09 ----------
const P02 = ['p02.wiege', 'p02.kasse'];

// ---------- m01: die Balken der Nordwand, Folge in m03 ----------
const M01 = ['m01.balken', 'm01.wand'], NORDWAND = [[105, 106], [102, 103], [98, 99], [115], [117], [120], [124, 125]].map(L => L.map(x => [x, 94])); // was von der alten Wand noch steht, in der Reihenfolge, in der sie fällt
const ZWEISEITIG = [['wall', 'wall', [[-15, 9], [-15, -11]]], ['wall', 'wall', [[15, -11], [15, 9]]], ...DREISEITIG.filter(s => s[0] !== 'wall')]; // dieselbe Burg ohne Nordseite

// ---------- m04: zu Tisch bei Meinloh ----------
const M04 = ['m04.tanz', 'm04.anstand', 'm04.verrat'], TAFEL = { x: 160, z: 73, r: 7.5 }, HINAUS = { a: 'schick', x: 164, z: 64, r: 26, nach: [144, 120] }, DRIN = { k: 'near', x: 164, z: 63, r: 16.5, n: 1 }; // Burghof von Lautenbruck (Hauptburg 160,64), Sammelplatz außer Bogenweite, irgendjemand von uns noch drinnen
const fehde = [{ a: 'team', who: 1, team: 1 }, flagge('m04.ruhe', 0), streich('m04.gast')]; // die Waffenruhe ist vorbei
const VERRAT = [...fehde, { a: 'fest', pl: 1, n: 0 }, { a: 'tor', who: 1, n: 3 }, { a: 'ai', who: 1, set: { atk: 0.6 } }, ...merke(M04, 'm04.verrat'), spaeter(3, { a: 'ai', who: 1, set: { atk: 1 } }, sag(U, 'Drinnen haben sie ausgeschlafen und das Tor wieder eingehängt. Beides war abzusehen.'))];

// ---------- m07: Burga fragt, Folgen in m09, m10 und m13 ----------
const M07 = ['m07.scheune', 'm07.brot', 'm07.tor'];
export const WALD = { scheune: 5, sonst: 4, tor: 3 }; // Waldschützen in m10. Mit zweien gewinnt der Automat 4 von 12 Nächten, mit dreien 9, mit vieren 10, mit fünfen 12
const PARTY_WEEK = 12, RANGER_WEEK = 15.2;
function rangerArrival({ t = wo(PARTY_WEEK) }) {
  const weeks = Math.round(RANGER_WEEK - t / WEEK);
  const when = weeks > 0 ? ` in ${weeks === 1 ? 'einer Woche' : (ZAHL[weeks] || weeks) + ' Wochen'}` : t < wo(RANGER_WEEK) ? ' bald' : '';
  return [{ bild: 'ranger', txt: 'vier Waldschützen' + when, gut: 1, tip: 'Vier von ihnen können schießen. Essen müssen vorerst alle zwölf.' }];
}
const SUPPE = 24; // so viele Speisen kostet der erste Abend in der Scheune, die Karte rechnet ihn mit
// ---------- m12: Mechthild klopft, Folgen in m13 und m14 ----------
export const FEE_GOAL = { zeile: 'm12.a5', txt: 'Artikel fünf: 1200 Gold Gebühr für die Prüfung der Artikel eins bis vier', hint: 'Volkmar kassiert erst, wenn die ersten vier Artikel erfüllt sind. Bis dahin: sparen, und was übrig ist, auf dem Markt verkaufen.' };
const feeText = (txt = FEE_GOAL.txt, hint = FEE_GOAL.hint) => ({ a: 'relabel', zeile: FEE_GOAL.zeile, txt, hint });
const waived = feeText('Artikel fünf: Gebühr erlassen', 'Volkmar verlangt kein Gold mehr.');
const M12 = ['m12.gestanden', 'm12.geschwiegen', 'm12.brief'], FORT = 'ohne:beraterin'; // solange diese Flagge steht, schweigt auch ihr Rat (js/sim/rat.js)
// ---------- m14: Tee ----------
const FIRNEGG = { x: 138, z: 100 }, LABENAU = [132, 202], ERZWANG = [56, 115], QUADERAU = [190, 133], TORE = [[138, 96], [120, 89], [138, 82]],
  VOR = eins({ k: 'near', x: 128, z: 72, r: 30, n: 8 }, { k: 'near', x: 128, z: 72, r: 62, n: 1, u: ['catapult', 'trebuchet', 'firebolt', 'ram', 'belfry'] }), WARTET = 'm14.wartet', wartend = (...tun) => sofern(aus(WARTET), ...tun); // vor dem untersten Tor, die Dorfplätze, Taten nur solange gewartet wird

export const FAELLE = {
  'm01.balken': {
    ruf: 1, fest: 1, wer: { n: 'Meister Korbinian', kurz: 'Korbinian', ihn: 1, kind: 'quarryman', sd: [0.801], bild: 'vater' }, siegel: 'masons', her: { ab: [-13, -9] }, wo: { ab: [-7.5, -12.5], zu: [-7.5, -15] },
    blick: 'Dein Vater. Er geht an der alten Nordwand entlang und klopft.',
    txt: '„In der Nordwand stecken noch die Balken der alten Halle“, sagt dein Vater. „Eiche, trocken seit vierzig Jahren. Ziehst du sie heraus, hast du das halbe Dach. Eine Nordwand hast du dann nicht mehr.“ Er sagt es, als wäre es ihm gleich, und lässt die Hand am Stein.',
    wahl: [
      { txt: 'Erst das Dach. Reißt sie ab.', kurz: 'die Nordwand abgerissen', ton: 'l', nach: 1, bringt: { wood: 30, stone: 12 }, zeigt: [{ bild: 'raze', txt: 'die Nordwand fällt', gut: 0, tip: 'Zinnwart steht danach nach Norden offen, und zwar nicht nur bis zum Herbst.' }], sieh: 30, returnTicks: 130, dann: 'Der erste Balken kommt heraus, und die Wand seufzt. Dein Vater auch.',
        tun: [...NORDWAND.map((pts, i) => spaeter((i + 1) / 16, { a: 'befehl', c: { t: 'raze', pts }, frei: 1 })), ...merke(M01, 'm01.balken')] },
      { txt: 'Die Wand bleibt. Wir fällen selbst.', kurz: 'die Nordwand stehen lassen', ton: 'g', bringt: { staete: 5 }, dann: 'Er nickt einmal. Bei ihm ist das eine Rede.', tun: merke(M01, 'm01.wand') },
    ],
    stumm: { frei: 1, tun: [sag('vater', 'Keine Antwort heißt bei uns Maurern: stehen lassen. Ich gehe wieder an die Arbeit, Kind.')] },
  },

  'm04.herold': {
    ruf: 1, fest: 1, wer: { n: 'Ein Herold aus Lautenbruck', kurz: 'Herold', ihn: 1, kind: 'minstrel', mit: ['horse'], schild: LORDS.meinloh.arms }, siegel: 'music', her: 'tor', horn: 1,
    blick: 'Ein Herold in Grün und Gold. Die Laute auf seinem Rücken ist größer als er.',
    txt: '„Herr Meinloh bittet Euch zu Tisch! Zwölf Gäste, Wein und frischer Fisch. Die Schwerter bleiben vor dem Haus.“ Der Herold holt Luft für die zweite Strophe. Du sagst schnell, es sei alles verstanden.',
    wahl: [
      { txt: 'Zwölf Gäste, ohne Schwerter. Und wir bringen etwas mit.', kurz: 'die Einladung angenommen', ton: 'm', kostet: { speise: 30 }, zeigt: [{ bild: 'feast', txt: 'Waffenruhe mit Meinloh', gut: 1, tip: 'Solange sie gilt, steht sein Tor offen, und niemand greift an. Auch du nicht.' }], dann: 'Er schreibt „zwölf“ auf und dahinter „hungrig“.',
        tun: [{ a: 'team', who: 1, team: 0 }, flagge('m04.zu'), flagge('m04.ruhe'), sag(U, 'Durchs Südtor, ohne Eile. Und niemand setzt sich auf den Stuhl mit dem Kissen.', 160, 82), ziel(weg('near', 'm04.gast', 'zwölf Leute in den Burghof von Lautenbruck bringen', { ...TAFEL, n: 12, orte: [[TAFEL.x, TAFEL.z]], hint: 'Zwölf Soldaten auswählen und durch sein Südtor in den Hof schicken, es steht offen. Wer nicht kommt, wird wieder ausgeladen.', do: [flagge('m04.tisch'), { a: 'fest', pl: 1, n: 5 }, besuch('m04.tisch', { beim: 1 })] }), 6, 'Bis der Fisch kalt ist')] },
      { txt: 'Sagt ihm, wir kommen später. Und mit Leitern.', kurz: 'die Einladung ausgeschlagen', ton: 'h', zeigt: [{ bild: 'attack', txt: 'es bleibt bei der Fehde', gut: 0 }], dann: 'Er fragt, ob Leitern auch mitessen.' },
    ],
    stumm: { frei: 1, tun: [sag('meinloh', 'Er lud Euch ein, er wartet lang. Nun isst er ohne Euch zum Sang. Der Herold kam allein nach Haus. Dann tragen wir die Fehde aus!')] },
  },
  'm04.tisch': {
    ruf: 1, fest: 1, wer: { n: 'Zu Tisch bei Herrn Meinloh', kurz: 'Meinloh', ihn: 1, kind: 'lord', bild: 'meinloh' }, siegel: 'feast', her: 'tor', blick: 'Herr Meinloh hat den ersten Vers schon hinter sich.',
    txt: 'Der dritte Gang. Meinloh singt, seine Leute klatschen an den falschen Stellen, und das Tor steht offen, damit der Rauch abzieht. Utz sitzt gleich daneben. Er sieht erst das Tor an und dann dich.',
    wahl: [
      { txt: 'Sitzen bleiben und beim Kehrreim mitsingen.', kurz: 'mitgesungen', ton: 'm', zeigt: [{ bild: 'dance', txt: 'Gegenbesuch in acht Wochen', gut: 1, tip: 'Er kommt, sobald bei dir eine Spielmannsbühne steht und die Stimmung stimmt. Dann ist die Fehde vorbei.' }], dann: 'Du kennst den Text nicht. Das merkt keiner, nicht einmal er.',
        tun: [flagge('m04.sang'), spaeter(0.25, sag('meinloh', 'Wer mitsingt, den besucht er gern! Acht Wochen noch, das ist nicht fern. Er braucht ein Brett, auf dem er steht, und Leute, denen’s lustig geht.')),
          ziel(weg('build', 'm04.sang', 'eine Spielmannsbühne für den Gegenbesuch', { b: 'stage', n: 1, hint: 'Im Baupult unter „Hof“.', do: [flagge('m04.buehne')] })), ziel(weg('pop', 'm04.sang', 'zwei Wochen lang über 80 Stimmung', { n: 80, hold: wo(2), hint: 'Milde Abgaben, reichliche Rationen, etwas Zierrat. Er hört bis Lautenbruck, ob bei Euch gelacht wird oder nur höflich geklatscht.', do: [flagge('m04.froh')] }), 8, 'Bis zum Gegenbesuch')] },
      { txt: 'Aufstehen, danken, gehen. Gestürmt wird morgen.', kurz: 'mit Anstand gegangen', ton: 'g', bringt: { honour: 10, triuwe: 5 }, zeigt: [{ bild: 'ladder', txt: 'zwei Leitern, genau lang genug', gut: 1, tip: 'Utz misst beim Essen mit den Augen die Mauer. Auf dem Heimweg geht er einmal außen herum.' }], dann: 'Er begleitet euch bis vor das Tor. Utz geht außen herum und bleibt zweimal stehen, um sich die Schuhe zu binden.', tun: [flagge('m04.geht'), HINAUS, ...merke(M04, 'm04.anstand')] },
      { txt: 'Utz zunicken.', kurz: 'Utz zugenickt', ton: 'l', bringt: { honour: -12, triuwe: -8 }, zeigt: [{ bild: 'gateOpen', txt: 'das Tor steht drei Wochen offen', gut: 1 }, { bild: 'ale', txt: 'die Besatzung ist betrunken', gut: 1 }], dann: 'Das Lied hört mitten im Wort auf. Es war das Wort „Freund“.', tun: [...VERRAT, spaeter(0.1, sag(U, 'Jetzt! Das Tor ist offen, und die da drin treffen heute keine Tür. Holt die anderen nach, ehe einer nüchtern wird.', 112, 66))] },
    ],
    stumm: { wie: 1, tun: [sag(U, 'Ihr habt so lange geschwiegen, dass er es für Anstand hielt. Wir gehen dann.')] },
  },
  'm04.fest': {
    ruf: 1, fest: 1, wer: { n: 'Herr Meinloh zum Gegenbesuch', kurz: 'Meinloh', ihn: 1, kind: 'minstrel', mit: ['lady', 'steward', 'peasantF', 'peasant', 'innkeeper', 'peasantF', 'jester', 'peasant', 'dairymaid', 'peasant', 'peasantF'], bild: 'meinloh' }, siegel: 'dance', her: 'tor', wo: { b: 'stage' }, horn: 1,
    blick: 'Zwölf Leute aus Lautenbruck in ihren guten Schuhen. Der erste stimmt im Gehen die Laute.',
    txt: 'Herr Meinloh steht vor deiner Bühne, bevor sie ihm jemand zeigt. Er prüft sie mit dem linken Fuß, dann mit dem rechten, dann mit der Stimme. Es ist sehr still. Er räuspert sich und sieht dich an.',
    wahl: [{ txt: 'Spielt. Wir klatschen an den richtigen Stellen.', kurz: 'getanzt', ton: 'm', kostet: { speise: 40 }, soweit: 1, geste: 'lute', reigen: 'dance', weile: 330, fx: 'notes', sieh: 24, returnTicks: 130, zeigt: [{ bild: 'dance', txt: 'die Fehde ist vorbei', gut: 1 }], dann: 'Er singt alle einunddreißig Verse. Beim letzten gähnt niemand.', tun: [{ a: 'fest', n: 2 }, ...merke(M04, 'm04.tanz'), spaeter(1.2, flagge('frieden'))] }],
    stumm: { wie: 0 },
  },

  'm07.burga': {
    ruf: 1, fest: 1, wer: { n: 'Burga vom Dornhag', kurz: 'Burga', kind: 'peasantF', mit: ['child', 'poacher', 'bandit', 'peasantF', 'child', 'peasantF', 'peasant', 'peasant', 'peasant', 'peasant', 'peasantF', 'dog'], sd: [0.092, 0.254, 0.324, 0.043, 0.535, 0.306, 0.342, 0.956, 0.043, 0.657, 0.482, 0.122, 0.11], traegt: { 7: 'loot', 8: 'wood' }, bild: 'raeuberin' }, siegel: 'snow', her: 'tor',
    blick: 'Burga vom Dornhag, ohne Axt. Hinter ihr kommen elf Leute aus dem Schnee und zuletzt ein Hund.',
    txt: k => { const je = RATIONS[k.p.ration].use, n = Math.max(0, k.speisen - SUPPE) / (je * (k.leute + 12)), tau = Math.max(1, Math.round(20 - k.t / WEEK)); return `Das Kleinste schläft im Stehen. Burga hat die Axt am Tor abgegeben, ohne dass jemand gefragt hätte. Sie sieht an dir vorbei zum Kornspeicher und rechnet mit. ${!je ? 'Der Vorrat reicht, weil gerade niemand etwas bekommt.' : k.knapp < 1 ? 'Der Vorrat reicht keine ganze Woche mehr, auch ohne sie nicht.' : `Der Vorrat reicht noch ${wochenWort(k.knapp)}, mit zwölf Essern mehr ${n < 1 ? 'nicht einmal eine' : wochenWort(n).replace(/ Wochen?$/, '')}.`} Bis zum Tau ${tau === 1 ? 'ist es noch eine' : `sind es ${ZAHL[tau] || tau}`}.`; },
    wahl: [
      { txt: 'Kommt herein. Die Scheune ist trocken.', kurz: 'in die Scheune geholt', ton: 'm', kostet: { speise: SUPPE }, soweit: 1, bringt: { leute: 12, honour: 10 }, bleibt: 'alle', zeigt: rangerArrival, dann: 'Der Hund liegt am Ofen, bevor du ausgeredet hast.', tun: [...merke(M07, 'm07.scheune'), flagge('m07.drin'), spaeter(1.2, sag(B, 'Sie haben die Löffel zurückgebracht. Alle. Auch die vom letzten Jahr.'))] },
      { txt: 'Brot für den Weg. Ein Dach habe ich nicht.', kurz: 'mit Brot weitergeschickt', ton: 'g', kostet: { speise: 30 }, bringt: { maze: 4 }, dann: 'Sie isst im Stehen. Dann zählt sie ihre Leute, so wie andere Säcke zählen.', tun: merke(M07, 'm07.brot') },
      { txt: 'Bei mir schläft niemand, der mich bestohlen hat.', kurz: 'abgewiesen', ton: 'h', zeigt: [{ bild: 'food', txt: 'kostet heute nichts', gut: 1 }], saat: 'm07.geliehen', dann: 'Sie nickt, als hätte sie darauf gewettet. Der Hund sieht noch einmal zum Feuer.', tun: merke(M07, 'm07.tor') },
    ],
    stumm: { wie: 1, tun: [sag(B, 'Ihr wart beschäftigt. Ich habe ihnen Brot mitgegeben und es unter „Unwetter“ verbucht.')] },
  },

  'm12.mechthild': {
    ruf: 1, fest: 1, frist: 840, wer: { n: 'Mechthild Kerbholz', kurz: 'Mechthild', kind: 'healer', bild: 'beraterin' }, siegel: 'order', her: ['granary'],
    blick: 'Mechthild. Sie hat einen eigenen Schlüssel und in drei Jahren noch nie geklopft.',
    txt: '„Das Siegel hängt schief, weil ich es gehängt habe“, sagt Mechthild. Sie legt die Schenkung von Zinnwart auf den Tisch und daneben einen Zettel über Käse, beides in derselben Schrift. Dann rückt sie die Blätter gerade, damit es ordentlich aussieht.',
    wahl: [
      { txt: 'Wir gehen zu Volkmar. Zu zweit, und bevor er fragt.', kurz: 'mit ihr zu Volkmar gegangen', ton: 'g', bringt: { honour: 12, triuwe: 8 }, zeigt: [{ bild: 'gold', txt: 'keine Gebühr', gut: 1 }, { bild: 'time', txt: 'vier Wochen ohne Mechthild', gut: 0, tip: 'Volkmar behält sie als Zeugin da. So lange führt Utz die Bücher.' }], dann: 'Volkmar liest siebenmal. „Eine Selbstanzeige“, sagt er, „die erste seit elf Jahren.“ Die Schaffnerin behält er trotzdem da.',
        tun: [waived, flagge('m12.frei'), flagge(FORT), ...merke(M12, 'm12.gestanden'), ziel(Z('pop', 'Vier Wochen ohne Mechthild auskommen', { n: 70, hold: wo(4), hint: 'Utz führt so lange die Bücher. Seht ab und zu hinein: Die Stimmung muss vier Wochen am Stück über 70 bleiben.', do: [flagge(FORT, 0)] })),
          spaeter(0.3, sag(U, 'Ich habe jetzt die Bücher. Wir haben viel. Wovon, kann ich nicht lesen.')), spaeter(1, { a: 'regel', ration: 4 }, sag(U, 'Bei den Rationen stand eine Zwei. Ich habe sie also verdoppelt.')), spaeter(2, { a: 'regel', tax: 7 }, sag(U, 'Die Abgaben sind eingesammelt. Vorsichtshalber zweimal. Man grüßt mich heute seltener.')), spaeter(3, sag('volkmar', 'Die Zeugin hat meine Akten umgeräumt. Ungefragt. Ich finde seither alles. Das ist mir unangenehm.'))] },
      { txt: 'Davon weiß niemand, und so bleibt es.', kurz: 'geschwiegen', ton: 'l', zeigt: [{ bild: 'gold', txt: 'die Gebühr bleibt', gut: 0 }], dann: 'Sie zählt weiter. Nach einer Weile fängt sie noch einmal von vorn an.', tun: [feeText(), flagge('m12.stumm'), ...merke(M12, 'm12.geschwiegen')] },
      { txt: 'Dann schreibt ihm noch einen Brief. Einen besseren.', kurz: 'einen zweiten Brief schreiben lassen', ton: 'l', nach: 1, zeigt: [{ bild: 'gold', txt: 'keine Gebühr', gut: 1 }, { bild: 'measure', txt: 'Volkmar misst nach', gut: 0 }], dann: 'Sie schreibt die halbe Nacht. Am Morgen hängt das Siegel kerzengerade. Das ist der einzige Fehler.',
        tun: [feeText('Artikel fünf: Auf Volkmars Antwort warten', 'Mechthild hat den Brief auf den Weg gebracht.'), ...merke(M12, 'm12.brief'), spaeter(0.5, sag('volkmar', 'Ein Brief vom Herzog. Er erlässt Euch die Gebühr. Das Siegel hängt gerade. Ich habe es dreimal gemessen.')), spaeter(1, waived, flagge('m12.frei'))] },
    ],
    stumm: { frei: 1, tun: [feeText(), flagge('m12.stumm'), sag(B, 'Ihr habt zu tun, das sehe ich. Es war auch nichts. Ich zähle dann weiter.')] },
  },

  'm14.tee': {
    ruf: 1, fest: 1, wer: { n: 'Die Kammerfrau aus Firnegg', kurz: 'Kammerfrau', kind: 'lady', traegt: ['apple'], schild: LORDS.irmhild.arms }, siegel: 'season3', her: FIRNEGG,
    blick: 'Eine Dame mit einem Korb, allein, den ganzen Weg herunter. Obenauf liegen Äpfel, darunter klappert Geschirr.',
    txt: '„Gestürmt hat man Firnegg schon oft“, sagt die Kammerfrau und stellt dir eine Tasse hin. „Der Tee ist jedes Mal dabei kalt geworden. Gewartet hat noch niemand. Die Gräfin wüsste gern, wie das ist.“',
    wahl: [
      { txt: 'Dann warte ich.', kurz: 'zum Tee geblieben', ton: 'm', bringt: { maze: 6 }, zeigt: [{ bild: 'time', txt: 'drei Dörfer zwölf Wochen halten', gut: 1, tip: 'Labenau, Erzwang und Quaderau. Sie wird nachsehen lassen, ob du noch wartest. Stürmen darfst du jederzeit doch, nur wird es mit jeder Woche schwerer.' }, { bild: 'hold', txt: 'solange kein Heer vor deiner Burg', gut: 1, tip: 'Es gilt Waffenruhe, bis du mit deinem Heer vor Firnegg aufziehst.' }], dann: 'Sie lächelt zum ersten Mal. Die Tasse nimmt sie nicht wieder mit.',
        tun: [flagge(WARTET), { a: 'ruhe' }, ziel(weg('wochen', 'm14.tee', 'Labenau, Erzwang und Quaderau zwölf Wochen lang halten', { f: 'm14.tee', n: 12, villages: 3, orte: [LABENAU, ERZWANG, QUADERAU], hint: 'Die Wochen zählen nur, solange über allen drei Dörfern ein befreundetes Banner weht. Lasst überall eine Wache stehen, sie schickt jemanden nachsehen. Wer mit dem Heer vor Firnegg aufzieht, wartet nicht mehr.', do: [
          sag('irmhild', 'Zwölf Wochen. Ich war heute dreimal am Fenster. Das ist mir noch nie passiert. Kommt herauf, bevor ich es mir anders überlege.'), { a: 'friede', who: 1 }, flagge('m14.friede'), flagge(WARTET, 0),
          ziel(Z('near', 'Zu Fuß hinauf zur Gräfin', { u: 'lord', x: 96, z: 58, r: 5, n: 1, once: 1, orte: [...TORE, [96, 58]], hint: 'Ihr geht selbst. Wählt Eure Figur und geht durch die drei offenen Tore hinauf. Das unterste liegt im Süden.', do: [flagge('m14.oben')] }))] }))] },
      { txt: 'Er wird auch diesmal kalt.', kurz: 'den Tee kalt werden lassen', ton: 'h', bringt: { staete: 5 }, zeigt: [{ bild: 'attack', txt: 'es wird gestürmt', gut: 0 }], dann: '„Dann ziehe ich mir etwas Warmes an“, sagt sie. „Oben zieht es, wenn die Tore offen sind.“' },
    ],
    stumm: { frei: 1, tun: [sag('irmhild', 'Meine Kammerfrau ist zurück. Sie sagt, man habe bei Euch keine Zeit gehabt. Das ist auch eine Antwort.')] },
  },
};

export const SAAT = {
  'm07.geliehen': { n: 'Zwölf Leute, die du fortgeschickt hast', in: [2, 3], los: [{ kurz: 'geliehen', bild: 'food', txt: 'Im Kornspeicher fehlen zwei Säcke. Am Haken hängt ein Zettel: „Geliehen. B.“ Der Boden ist gefegt.', kostet: { speise: 20 } }] },
};
// ---------- Auslöser und Aufbauten, in den Kapiteln nur eingehängt ----------
const hilfe = (who, units, x, z) => ({ a: 'wave', who, units, x, z, tgt: 1, quiet: 1, fest: 1 }); // alte Gegner kommen als Freunde
const trupp = (who, units, von, nach, o) => ({ a: 'trupp', who, units, ...von, nach, ...o });
export const WENDE = {
  p02wiege: (x = 86, z = 40) => [
    ...merke(P02, 'p02.wiege'),
    { a: 'units', units: { ranger: 3, spearman: 2 }, x, z },
    sag('vater', 'Der Karren steckt fest, aber die Achse ist heil. Fünf handfeste Leute ziehen mit uns weiter.', x, z),
    sag('beraterin', 'Hinten auf den Säcken steht eine Kinderwiege. Ich habe den Namen der Frau aufgeschrieben.', x, z),
  ],
  p02kasse: (x = 86, z = 108) => [
    ...merke(P02, 'p02.kasse'),
    { a: 'units', units: { maceman: 3, xbowman: 2 }, x, z },
    sag(U, 'Das Zollhaus ist auf. Die Gefangenen nehmen lieber unsere Kolben als Ortliebs Zettelwirtschaft.', x, z),
    sag('beraterin', 'Und in der Truhe liegt echtes Silber. Ich notiere es unter „Rückzahlung“, sonst fehlt die Spalte.', x, z),
  ],
  p03start: (x, z) => [
    ...nur('p02.wiege', { a: 'units', units: { ranger: 2 }, x, z }, sag(U, 'Die beiden Waldschützen aus der Klamm kennen jeden Hirschwechsel um den Burghügel.', x, z)),
    ...nur('p02.kasse', { a: 'units', units: { xbowman: 2 }, x, z }, sag('beraterin', 'Die zwei Armbrustschützen vom Pass halten sich dicht bei mir. Sie mögen keine offenen Rechnungen.', x, z)),
  ],
  m01: [
    { at: 10, do: [
      ...nur('p02.wiege', { a: 'goods', of: { wood: 30, bread: 16 } }, sag('beraterin', 'Die Siedler aus der Klamm haben Holz und sechzehn Brote geladen. Das spart zwei Fuhren am ersten Tag.')),
      ...nur('p02.kasse', { a: 'gold', n: 150 }, sag('beraterin', 'Hundertfünfzig Gold aus Ortliebs Zollhaus sind noch im Beutel. Das hilft bis zum ersten Markt.')),
    ] },
    um(2, { ...besuch('m01.balken'), ohne: { k: 'zu', of: NORDWAND.flat(), below: true } }),
  ], // wer die alte Wand schon selbst angerührt hat, wird nicht mehr gefragt
  m03prep: [{ pl: 0, wenn: nie('m01.balken'), steps: DREISEITIG }, { pl: 0, wenn: war('m01.balken'), steps: ZWEISEITIG }, { pl: 0, wenn: war('m01.wand'), steps: [['b', 'turret', -1, -14, 0]] }],
  m04: [
    um(2, { ...besuch('m04.herold'), ohne: eins({ k: 'stat', s: 'killed', n: 1 }, { k: 'kill', who: 1 }) }),
    nach(gesetzt('m04.zu'), 6, ...sofern(gesetzt('m04.tisch'), HINAUS, streich('m04.gast'), sag('meinloh', 'Der Wein ist warm, der Fisch ist kalt, zwölf Stühle warten, leer und alt. Herr Meinloh lädt Euch wieder aus. Das Tor ist zu, er bleibt zu Haus.'), spaeter(0.5, ...fehde))),
    // mit Anstand gegangen: Erst wenn der Letzte draußen ist, gilt die Fehde wieder. Wer drinnen stehen bleibt, hat es sich anders überlegt
    nach(alle(gesetzt('m04.geht'), { ...DRIN, below: true }), 1.2, ...sofern(eins(aus('m04.geht'), DRIN), ...fehde, { a: 'units', units: { ladder: 2 }, x: 144, z: 120 }, sag(U, 'Alle draußen, und er hat noch gewinkt. Hier sind zwei Leitern, genau lang genug. Und hinten im Nordwesten stehen nur Pfähle, Herr, auf dem Ausguck sitzt niemand.', 150, 49), flagge('m04.geht', 0))),
    nach(gesetzt('m04.geht'), 3, ...sofern(aus('m04.geht'), { a: 'honour', n: -12 }, ...VERRAT, sag('meinloh', 'Das Mahl ist aus, der Wein ist leer, und in dem Hof steht noch ein Heer! Herr Meinloh nennt das, mit Verlaub, nicht einen Abschied, sondern Raub.'), flagge('m04.geht', 0))),
    // mitgesungen: Bühne und Stimmung, dann kommt er zum Tanz. Sonst gilt nach acht Wochen wieder die Fehde
    wenn(alle(gesetzt('m04.buehne'), gesetzt('m04.froh')), flagge('m04.kommt'), sag('meinloh', 'Er ist schon unterwegs und singt! Man hört es, wenn der Wind es bringt. Wo geht es hier zum Tanz, sagt an! Er zeigt Euch, was ein Meinloh kann.'), besuch('m04.fest')),
    nach(gesetzt('m04.sang'), 8, ...sofern(gesetzt('m04.kommt'), streich('m04.sang'), ...fehde, sag('meinloh', 'Kein Brett, kein Fest, kein frohes Wort! Herr Meinloh stellt die Laute fort. Nun gilt die Fehde wie vorher. Das Tor ist zu. Es fällt ihm schwer.'))),
  ],
  m07: [
    um(PARTY_WEEK, besuch('m07.burga', { da: gesetzt('m07.hund') })), // hat die Zwischenszene ihren Weg gezeigt, steht sie gleich vor der Tür
    wenn(alle(gesetzt('m07.drin'), { k: 'time', n: wo(RANGER_WEEK) }), { a: 'stelle', gast: 'm07.burga', u: 'ranger', n: 4, do: [sag('raeuberin', 'Wölfe. Vier von uns können schießen. Wir haben es nur noch nie für jemanden getan.')] }),
  ],
  // neun Seile bleiben neun Seile, nur die Bögen hängen am Winter
  m10: (x, z) => [{ a: 'units', units: { climber: 9, ranger: WALD.tor }, x, z }, { a: 'units', units: { ranger: WALD.sonst - WALD.tor }, x, z, ohne: war('m07.tor') }, ...nur('m07.scheune', { a: 'units', units: { ranger: WALD.scheune - WALD.sonst }, x, z }),
    ...sofern(eins(...M07.map(war)), sag('raeuberin', 'Da oben. Kein Licht, kein Lärm, kein Niesen. Im Wald sieht uns niemand, auf der Wiese schon.', x, z)),
    ...nur('m07.scheune', sag('raeuberin', 'Ein Bogen mehr als sonst. Der wollte unbedingt mit, wegen der Scheune. Kein Licht, kein Lärm, kein Niesen. Im Wald sieht uns niemand, auf der Wiese schon.', x, z)),
    ...nur('m07.brot', sag('raeuberin', 'Wir haben gegessen, diesmal selbst bezahlt. Da oben liegt er. Kein Licht, kein Lärm, kein Niesen. Im Wald sieht uns niemand, auf der Wiese schon.', x, z)),
    ...nur('m07.tor', sag('raeuberin', 'Drei Bögen, nicht vier. Der vierte steht nicht gern vor fremden Toren. Ich sage das ohne Groll, ich sage es nur. Kein Licht, kein Lärm, kein Niesen.', x, z))],
  m12: [wenn(alle(...['a1', 'a2', 'a3', 'a4a', 'a4b'].map(f => gesetzt(f))), besuch('m12.mechthild'), feeText('Artikel fünf: Mechthild anhören', 'Mechthild möchte Euch vor der Prüfung etwas sagen.'))],
  m13: [ // Zahltag: Wer kommt, hat einen Grund
    { at: 10, do: nur('m07.scheune', { a: 'units', units: { ranger: 4 }, x: 120, z: 127 }, { a: 'tier', kind: 'dog', x: 122.5, z: 126.5 }, sag('raeuberin', 'Vier Bögen und ein Hund. Diesmal stehen wir auf der Seite vom Tor, auf der es Suppe gibt.', 120, 127)) },
    um(12, ...nur('m12.brief', { a: 'wave', who: 1, units: { pikeman: 6, xbowman: 4, swordsman: 4 }, x: 128, z: 200, go: 0, quiet: 1 }, sag('volkmar', 'Erstens: Der zweite Brief war zu gerade. Zweitens: Ich habe nachgemessen. Drittens: Ich stehe jetzt hier drüben.', 128, 200))),
    um(18, ...nur('m04.tanz', hilfe(2, { maceman: 10, archer: 6, banner: 1 }, 12, 128), sag('meinloh', 'Herr Meinloh kommt, und zwar im Lauf! Er hob sich einen Tanz noch auf.', 14, 128))),
    um(19.8, ...sofern(eins(war('m04.tanz'), war('m04.verrat')), hilfe(2, { maceman: 10, archer: 6, banner: 1 }, 12, 128), sag('meinloh', 'Herr Meinloh kommt, und nicht allein! Er wollt’ schon immer Rettung sein! Wo ist denn hier das größte Tor?', 14, 128))),
    um(21, ...nur('m04.verrat', hilfe(2, { maceman: 5, archer: 3 }, 12, 128), sag('meinloh', 'Herr Meinloh kommt, doch nicht zum Essen. Das letzte Mal ist nicht vergessen.', 14, 128))),
  ],
  m14: [
    um(0.2, besuch('m14.tee')), // vier Wochen zu Fuß den Berg herunter: Sie ist da, bevor das Heer aufbricht
    { if: alle(gesetzt(WARTET), { k: 'sites', n: 3 }), wieder: 10, do: [{ a: 'zaehl', f: 'm14.tee', n: 10 }] }, // die Wochen zählen nur, solange alle drei Dörfer gehalten werden
    // alle drei Wochen lässt sie nachsehen, und jedes Mal hält sie es selbst schlechter aus
    wenn({ k: 'wochen', f: 'm14.tee', n: 2.3 }, ...wartend(sag('irmhild', 'Ich schicke jemanden nach Labenau. Nur um nachzusehen, ob Ihr noch wartet.', ...LABENAU))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 3 }, ...wartend(trupp(1, { swordsman: 4, maceman: 5, archer: 4 }, FIRNEGG, LABENAU))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 5.3 }, ...wartend(sag('irmhild', 'Jetzt Erzwang. Der Tee ist kalt geworden, ich habe neuen aufgesetzt. Das mache ich sonst nie.', ...ERZWANG))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 6 }, ...wartend(trupp(1, { swordsman: 4, maceman: 6, archer: 5 }, FIRNEGG, ERZWANG))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 8.3 }, ...wartend(sag('irmhild', 'Quaderau. Ich will wissen, ob da überhaupt noch jemand steht. Ich habe schlecht geschlafen.', ...QUADERAU))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 9 }, ...wartend(trupp(1, { swordsman: 6, maceman: 8, archer: 6 }, FIRNEGG, QUADERAU))),
    wenn({ k: 'wochen', f: 'm14.tee', n: 11 }, ...wartend(sag('irmhild', 'Ist Euch denn gar nicht langweilig?'))),
    // wer mit Heer oder Geschütz vor Firnegg aufzieht, wird einmal um Abstand gebeten. Bleibt er, ist die Ruhe vorbei und es wird gestürmt wie eh und je
    { if: alle(gesetzt(WARTET), aus('m14.mahnt'), VOR), wieder: 10, do: [flagge('m14.mahnt'), sag('irmhild', 'So nah wartet man nicht. Ich bitte um etwas Abstand, sonst nehme ich es persönlich.', FIRNEGG.x, FIRNEGG.z),
      spaeter(0.5, ...sofern(eins(VOR, aus(WARTET)), sag('irmhild', 'Danke. So ist es besser. Ich hatte die Tasse schon weggestellt.')), ...sofern(eins({ ...VOR, below: true }, aus(WARTET)), sag('irmhild', 'Ihr klopft also doch. Schade. Es war gerade so schön still.'), streich('m14.tee'), { a: 'ruhe', an: 0 }, ...[3, 4].map(pl => ({ a: 'schick', pl, o: 'amove', nach: [128, 67] })), spaeter(0.3, { ...sag('meinloh', 'Nun also doch der Sturm, der Streit! Herr Meinloh war schon längst bereit.', ...LABENAU), ohne: { k: 'time', n: wo(16.5), below: true } }), flagge(WARTET, 0)), flagge('m14.mahnt', 0))] }, // wer schon in den Dörfern saß, stürmt mit
    // die Freunde halten mit, statt allein gegen die Mauer zu rennen
    um(16, ...wartend(trupp(3, { maceman: 12, archer: 8, swordsman: 4, banner: 1 }, { gate: 1 }, LABENAU, { quiet: 1 }), sag('meinloh', 'Er wollte stürmen, doch man ruht! Herr Meinloh kann auch das recht gut. In Labenau, da sitzt er dann und stimmt derweil die Laute an.', ...LABENAU))),
    um(22, ...wartend(trupp(4, { maceman: 10, swordsman: 4, xbowman: 6 }, { gate: 0 }, ERZWANG, { quiet: 1 }), sag('eberwin', 'Erzwang. Kenne ich. Von unten. Ich passe auf.', ...ERZWANG))),
    // der Weg hinauf: drei Tore, an jedem ein Satz
    ...[[U, 'Das erste Tor, und es steht offen. Ich traue ihm trotzdem nicht. Das ist nichts Persönliches.'], ['vater', 'An dieser Stufe habe ich mitgemauert, Kind. Vierzig Jahre ist das her, und ich gehe zum ersten Mal ohne Stein hier hinauf.'], ['irmhild', 'Vorsicht, die letzte Stufe ist höher als die anderen. Das ist auch Absicht.']].map(([wer, txt], i) => [...TORE[i], wer, txt]).map(([x, z, wer, txt]) => wenn(alle(gesetzt('m14.friede'), { k: 'near', u: 'lord', x, z, r: 5, n: 1 }), sag(wer, txt))),
    wenn({ k: 'kill', who: 1 }, streich('m14.tee'), flagge(WARTET, 0)),
    wenn(gesetzt('m14.oben'), ...merke(['m14.gewartet'], 'm14.gewartet')),
  ],
};
// Artikel fünf wartet, bis Mechthild geklopft hat: Wer ehrlich war oder einen besseren Brief hat, zahlt nicht
export const FUENF = { frei: gesetzt('m12.frei'), bed: gold => eins(gesetzt('m12.frei'), alle(gesetzt('m12.stumm'), { k: 'gold', n: gold }, ...['a1', 'a2', 'a3', 'a4a', 'a4b'].map(f => gesetzt(f)))) };
export const ruht = eins(gesetzt('m14.wartet'), gesetzt('m14.friede')), geladen = gesetzt('m04.zu'), verraten = war('m04.verrat'), offeneFehde = { ...eins(gesetzt('m04.ruhe'), verraten), below: true }, ohneMechthild = gesetzt(FORT);

// ---------- Zeilen in Brief und Nachwort, die von einer Antwort abhängen ----------
export const WORT = {
  m01p02: [
    sonst(['p02.wiege', 'p02.kasse'], R(B, 'Acht Leute, ein Karren mit trockenem Mehl und die Urkunde, deren Tinte kaum getrocknet ist. Viel haben wir nicht, außer diesem Hügel.', 'neutral')),
    falls('p02.wiege', R(B, 'Die Familie aus der Klamm hat ihren Karren mit auf den Hügel gezogen, samt Wiege, Brot und trockenen Balken. Wenigstens friert hier draußen noch niemand allein.', 'froh')),
    falls('p02.kasse', R(B, 'Die Knechte aus Ortliebs Zollhaus stehen schon im Hof, und hundertfünfzig Gold aus seiner Kasse liegen trocken in der Truhe. Der Vogt wird zählen lassen, sobald er es merkt.', 'neutral')),
  ],
  m09p02: [
    sonst(['p02.kasse'], R('ortlieb', 'Dazu kommen noch zweiundachtzig Pfennig Torbeschlag aus Hofstatt und eine geplatzte Schreibfeder. Ich habe alles auf Seite elf übertragen.', 'zornig')),
    falls('p02.kasse', R('ortlieb', 'Dazu kommt mein Zollhaus in der Rauschachklamm samt hundertfünfzig Gold Entnahme, zwei aufgebrochenen Riegeln und Zins seit dem Frühjahr!', 'zornig')),
  ],
  m03vater: [
    sonst(['m01.balken', 'm01.wand'], R('vater', 'Drei Seiten stehen, Kind. Er greift immer das größte Tor an, weil es besser aussieht. Also gib ihm ein Tor. Und stell etwas dahinter.')),
    falls('m01.balken', R('vater', 'Zwei Seiten stehen, Kind. Die dritte liegt auf deinem Dach. Er greift immer das größte Tor an, weil es besser aussieht. Also gib ihm ein Tor. Und eine Nordwand, damit er es auch benutzt.', 'besorgt')),
    falls('m01.wand', R('vater', 'Drei Seiten stehen, Kind. Die im Norden habe ich frisch verfugt, weil du sie hast stehen lassen. Sie weiß das. Er greift immer das größte Tor an, weil es besser aussieht. Also gib ihm ein Tor.', 'froh')),
  ],
  m03utz: [...sofern(war('m01.balken'), sag(U, 'Sieben Wochen, ein Tor, achtundvierzig Schritt Mauer. Ich zähle mit und stehe schon einmal dort, wo es hinkommt.')), ...nur('m01.balken', sag(U, 'Sieben Wochen, ein Tor, fünfundsiebzig Schritt Mauer. Im Norden zieht es. Ich zähle mit und stehe schon einmal dort, wo das Tor hinkommt.'))],
  m04: [
    sonst(['m04.tanz', 'm04.verrat'], R('meinloh', 'Herr Meinloh unterliegt mit Stil. Das Lied davon verschweigt nicht viel. Er reicht die Hand, er reicht den Wein, er möcht’ ab heut Eu’r Nachbar sein.', 'froh')),
    falls('m04.tanz', R('meinloh', 'Herr Meinloh tanzte bis um drei. Dann war die Fehde auch vorbei. Er sucht noch seinen linken Schuh und winkt Euch aus dem Graben zu.', 'froh')),
    falls('m04.verrat', R('meinloh', 'Herr Meinloh schweigt. Das fällt ihm schwer. Er lud Euch ein. Er lädt nicht mehr.', 'besorgt')),
    sonst(['m04.verrat'], R(B, 'Seine Kriegskasse stammt von einer Gönnerin, sagt er. Sie habe seine Verse gelobt und nie einen Namen genannt. Das Geld kam mit blauem Band. Ich habe jetzt zwei davon.', 'besorgt')),
    falls('m04.verrat', R(B, 'Gewonnen. Ich trage es ein, ich nehme dafür die andere Tinte. In seiner Truhe lag das Geld einer Gönnerin, mit blauem Band. Ich habe jetzt zwei davon. Fragen konnte ich ihn nicht.', 'besorgt')),
    R('kaufmann', 'Mein erster Wagen ist über die Brücke. Der stand seit Ostern davor. Der Rat von Marktbrugg überträgt Euch das Geleit auf der Salzstraße. Ich hoffe, Ihr habt gute Stiefel.', 'froh'),
  ],
  m07burga: [
    sonst(['m07.brot', 'm07.tor'], R('raeuberin', 'Meine Leute haben bei Euch drei Wochen lang nichts gestohlen. Das war für alle neu. Falls Ihr einmal Seile braucht, viele Seile, wisst Ihr, wo ich wohne.', 'froh')),
    falls('m07.brot', R('raeuberin', 'Das Brot hat neun Tage gereicht. Danach war der Winter noch da. Falls Ihr einmal Seile braucht, viele Seile, fragt höflich. Das habe ich auch getan.', 'neutral')),
    falls('m07.tor', R('raeuberin', 'Wir sind über den Winter gekommen, elf von zwölf. Falls Ihr einmal Seile braucht, viele Seile: Sie kosten jetzt etwas.', 'besorgt')),
  ],
  m09burga: [
    sonst(['m07.brot', 'm07.tor'], R('raeuberin', 'Ihr habt einmal zwölf Leuten eine Scheune gegeben. Ich habe neun Seile, und ich weiß, wo der Kargenstein keine Fenster hat.')),
    falls('m07.brot', R('raeuberin', 'Ihr habt einmal zwölf Leuten Brot gegeben. Das ist mehr als die meisten. Ich habe neun Seile, und ich weiß, wo der Kargenstein keine Fenster hat.')),
    falls('m07.tor', R('raeuberin', 'Ihr habt einmal zwölf Leute vor dem Tor stehen lassen. Das hier ist deshalb kein Gefallen, sondern ein Geschäft. Ich habe neun Seile, und ich weiß, wo der Kargenstein keine Fenster hat.')),
  ],
  m10burga: [
    sonst(['m07.scheune', 'm07.tor'], R('raeuberin', 'Neun Kletterer, vier Bögen, kein Mond. Hinten im Norden, beim Küchentor, steht nachts niemand, weil Ortlieb für die Rückseite nicht zahlt. Rauf, rein, raus. Und keiner singt.')),
    falls('m07.scheune', R('raeuberin', 'Neun Kletterer, fünf Bögen, kein Mond. Hinten im Norden, beim Küchentor, steht nachts niemand, weil Ortlieb für die Rückseite nicht zahlt. Rauf, rein, raus. Und keiner singt.')),
    falls('m07.tor', R('raeuberin', 'Neun Kletterer, drei Bögen, kein Mond. Nach dem vierten fragt Ihr besser nicht. Hinten im Norden, beim Küchentor, steht nachts niemand, weil Ortlieb für die Rückseite nicht zahlt. Rauf, rein, raus. Und keiner singt.')),
  ],
  m12: [
    sonst(['m12.gestanden', 'm12.brief'], R('volkmar', 'Fünftens: Die Urkunde ist falsch. Die Schrift ist die Eurer Schaffnerin. Sechstens: Der Herzog hat seit neun Jahren keinen Brief beantwortet. Siebtens: Wer ein Dach baut, wo keines war, dem gehört das Trockene darunter. Artikel zweihundertzwölf. Die Akte ist geschlossen.', 'neutral')),
    falls('m12.gestanden', R('volkmar', 'Fünftens: Die Urkunde ist falsch. Das stand schon in der Selbstanzeige. Sechstens: Der Herzog hat seit neun Jahren keinen Brief beantwortet. Siebtens: Wer ein Dach baut, wo keines war, dem gehört das Trockene darunter. Artikel zweihundertzwölf. Die Akte ist geschlossen.', 'neutral')),
    falls('m12.brief', R('volkmar', 'Fünftens: Der Herzog hat geantwortet. Das ist seit neun Jahren nicht vorgekommen. Sechstens: Diesmal hängt das Siegel gerade. Siebtens: Wer ein Dach baut, wo keines war, dem gehört das Trockene darunter. Die Akte ist geschlossen. Das Lineal behalte ich in der Hand.', 'neutral')),
    falls('m12.gestanden', R(B, 'Er hat mir eine Kammer mit Tisch gegeben, und ich habe ihm die Akten sortiert. Ich glaube, er war gerührt. Er hat den Stuhl nicht gerade gerückt.', 'froh')),
    R(B, 'Jemand musste doch antworten. Am Anfang waren es nur Quittungen, dann Glückwünsche, dann Zinnwart. Euer Vater hatte seit elf Jahren eine Rechnung offen, und die Burg stand leer. Es hat niemand gemerkt. Auch der Herzog nicht.', 'besorgt'),
    sonst(['m12.brief'], R('irmhild', 'Die Schaffnerin war das also. Wie hübsch. Ich hätte es nicht besser gekonnt, und ich habe es versucht. Es wird ein früher Winter. Schickt Eure Leute lieber nach Marktbrugg, dort sind die Mauern dicker.')),
    falls('m12.brief', R('irmhild', 'Zwei Briefe vom Herzog, und beide von derselben Hand. Wie hübsch. Ich hätte es nicht besser gekonnt, und ich habe es versucht. Es wird ein früher Winter. Schickt Eure Leute lieber nach Marktbrugg, dort sind die Mauern dicker.')),
  ],
  m13mechthild: [
    sonst(['m07.brot', 'm07.tor'], R(B, 'Haferschwand ist hier, Gerstwang, Kienreut, sogar Burga mit dem Hund. Der ganze Gau hinter unseren Mauern. Wisst Ihr noch, was ich … was der Herzog geschrieben hat? Über die Mauerkrone? Es sollte eigentlich nur nett klingen.')),
    { ...R(B, 'Haferschwand ist hier, Gerstwang, Kienreut. Fast der ganze Gau hinter unseren Mauern. Burga fehlt, ich habe zweimal gezählt. Wisst Ihr noch, was ich … was der Herzog geschrieben hat? Über die Mauerkrone? Es sollte eigentlich nur nett klingen.'), wenn: eins(war('m07.brot'), war('m07.tor')) },
  ],
  m14irmhild: [
    sonst(['m14.gewartet'], R('irmhild', 'Es ist gar nicht so schlimm, zu verlieren. Es wird wärmer dabei. Ich glaube, ich mache das jetzt öfter.', 'froh')),
    falls('m14.gewartet', R('irmhild', 'Es ist gar nicht so schlimm, als Erste aufzustehen. Es wird wärmer dabei. Ich glaube, ich mache das jetzt öfter.', 'froh')),
  ],
  m14herzog: [
    sonst(['m12.gestanden', 'm12.brief'], R('herzog', 'Ruprecht mein Name. Die Schenkung von Zinnwart, Schaffnerin, ist Eure Schrift und meine Meinung. Behaltet mein Siegel.', 'froh')),
    falls('m12.gestanden', R('herzog', 'Ruprecht mein Name. Euer Geständnis, Schaffnerin, war seit neun Jahren der erste ehrliche Satz in meiner Kanzlei. Behaltet mein Siegel.', 'froh')),
    falls('m12.brief', R('herzog', 'Ruprecht mein Name. Schaffnerin, ich habe meine beiden Briefe zum ersten Mal gelesen. Der zweite ist besser. Behaltet mein Siegel.', 'froh')),
  ],
};
// Kennungen des Buches
export const SCHLUESSEL = [...P02, ...M01, ...M04, ...M07, ...M12, 'm14.gewartet'];
// Was im Buch zu dieser Mission steht: „mit Meinloh getanzt“. Leer, wenn nichts darin steht. Sonst gelten die Worte der Karte
const KURZ = { 'p02.wiege': 'den Siedlerwagen aus der Klamm geholt', 'p02.kasse': 'Ortliebs Zollhaus am Pass ausgeräumt', 'm04.tanz': 'mit Meinloh getanzt', 'm07.scheune': 'Burgas Leute in die Scheune geholt', 'm07.brot': 'Burga Brot mitgegeben', 'm07.tor': 'Burga abgewiesen', 'm12.gestanden': 'mit Mechthild zu Volkmar gegangen', 'm12.brief': 'Mechthild noch einen Brief schreiben lassen', 'm14.gewartet': 'länger gewartet als die Gräfin' }; for (const id in FAELLE) for (const q of FAELLE[id].wahl) for (const t of q.tun || []) if (t.a === 'buch' && t.n) KURZ[t.f] ||= q.kurz;
export const damals = (id, notiz) => KURZ[SCHLUESSEL.find(f => f.startsWith(id + '.') && notiz?.[f])] || '';
