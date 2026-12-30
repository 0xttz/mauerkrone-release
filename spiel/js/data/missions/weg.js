// Der Lange Weg: zwoelf Gefechte die Serpentine hinauf nach Firnegg. Keine Auftraege, es gilt: wer uebrig bleibt, hat recht.
import { LORDS } from '../lords.js';
import { R, B, U, ich, herr, wo, sag } from './kit.js';

// station(id, Ort, Name, Unterzeile, gen, [[lord, stufe, seite, burg]…], Schonzeit in Wochen, Briefe, { gut, ihr, nach, tips })
//   burg  'b3' = zweiter Bauplan des Burgherrn, fertig bis Bauabschnitt 3: vor jedem Tor steht vom ersten Tag an eine Mauer
//   seite 0 kaempft mit, jede andere Zahl ist eine eigene Partei
//   gut   eigener Anfang, sonst volle Karren und viele Leute, aber wenig Gold (mit 4000 Gold kaufte man in Woche zwei 26 Soeldner und ueberrannte jede Burg)
//   ihr   Anfang der Gegner, sonst karg, ab Koennen 3 ordentlich: die Burg ist schon geschenkt
// Wer hoeher steigt, reist mit besserem Titel und groesserem Tross. Schrauben fuer die Schwierigkeit: stufe, Bauabschnitt, Schonzeit, TROSS
const RANG = { w03: 2, w04: 2, w05: 2, w06: 3, w07: 3, w08: 3, w09: 4, w10: 4, w11: 4, w12: 5 };
const karren = k => ({ goods: { wood: Math.round(150 * k), stone: Math.round(90 * k), iron: Math.round(4 * k), pitch: Math.round(4 * k), ale: Math.round(4 * k) }, food: { apple: Math.round(70 * k), bread: Math.round(50 * k) } }); // zum Bauen reicht es, zum Verkaufen lohnt es nicht
const TROSS = [, { gold: 700, people: 26, ...karren(1) }, { gold: 780, people: 26, ...karren(1.05) }, { gold: 950, people: 30, ...karren(1.15) }, { gold: 1350, people: 44, ...karren(1.4) }, { gold: 1700, people: 60, ...karren(1.75) }];
const WACHE = [0, 0.6, 0.9, 1, 1], TRUPP = [, { archer: 1, spearman: 1 }, { archer: 3, spearman: 3 }, { archer: 3, spearman: 5 }, { xbowman: 4, spearman: 6, swordsman: 2 }]; // Besatzung nach Koennen
export const WEGFRIST = 'Du darfst sofort angreifen. Der Feind wehrt sich, kann aber erst nach der Schonzeit Feldzüge beginnen. Dann darfst du das Söldnerlager bauen.';
const SOLD = `${WEGFRIST} Bis dahin zählen Kaserne, Bogner und Schäfter.`;
const haeuser = id => Math.ceil((TROSS[RANG[id] || 1].people - 10) / 8);
const station = (id, ort, n, sub, gen, feinde, frist, intro, o = {}) => ({
  id, n, sub, kind: 'trail', ort: { n: ort }, map: { gen: { name: ort, players: feinde.length + 1, sites: 3, camps: 1, ...gen } },
  players: [ich({ preset: o.gut || 'rich', start: 0, rank: RANG[id] || 1, locked: ['merc'], ...TROSS[RANG[id] || 1] }), ...feinde.map(([lord, lvl, team, burg], i) => herr(lord, lvl, { team, start: i + 1, preset: o.ihr || (lvl > 2 ? 'normal' : 'poor'), castle: `${lord}-${burg[0]}`, troops: { ...TRUPP[lvl] } }))],
  // Der Tross bringt seine Haeuser mit: ohne sie standen am ersten Tag bis zu 38 Leute ohne Dach da, und die Stimmung stuerzte ab
  prep: [...feinde.map(([lord, lvl, , burg], i) => ({ pl: i + 1, castle: `${lord}-${burg[0]}`, phase: +burg[1], guard: WACHE[lvl] })), { pl: 0, steps: [['near', 'house', -13, 11, haeuser(id) >> 1], ['near', 'house', 11, 12, haeuser(id) - (haeuser(id) >> 1)]] }],
  opt: { peace: wo(frist), start: (gen.season || 0) * 2880 }, intro, outro: o.nach || [], tips: [...(o.tips || []), SOLD],
  // Soeldner kommen erst zum Ende der Schonzeit. Sonst verkaufte man die Vorraete, kaufte 40 bis 70 Axtkaempfer und hatte jede Burg bis Woche zwoelf (tests/spieler/soeldner.mjs)
  trig: [{ at: wo(frist), schonzeit: 1, do: [{ a: 'unlock', of: ['merc'] }, sag(U, 'Söldner vor dem Tor. Sie sagen, sie hätten abgewartet, ob wir so lange durchhalten. Ihr Lager dürfen wir jetzt bauen, bezahlen müssen wir es auch.')] }],
  goals: feinde.flatMap(([lord, , team], i) => (team ? [{ k: 'kill', who: i + 1, txt: `${LORDS[lord].n} bezwingen`, hint: LORDS[lord].tip }] : [])), fail: [],
  wache: { 1: 0.9 }, // auf „leicht“ stehen etwas weniger Leute in den Burgen
  ...(id < 'w04' ? { hard: { opt: { peace: wo(frist / 0.65), start: (gen.season || 0) * 2880 } } } : {}), // die ersten drei Stationen lassen auch auf „schwer“ Zeit fuer eine Mauer
});

export const WEG = [
  station('w01', 'Sängerwiese', 'Ein Gast in Moll', 'Gegen Meinloh, gemächlich', { template: 'flach', size: 128, seed: 21, season: 0 }, [['meinloh', 1, 1, 'a2']], 30, [
    R(U, 'Bindet Euch erst den Stiefel zu. Den Rucksack trag ich bis hinter die erste Burg. Dann seid Ihr dran.'),
    R('meinloh', 'Es naht ein Gast! Herr Meinloh lacht. Er hat ein Lied für ihn gemacht. Es hat nur vierundsechzig Strophen, die besten spielt er vor dem Ofen.', 'froh'),
    R(B, 'Zwölf Burgen bis hinauf nach Firnegg. Dies ist die lauteste. Man gewinnt, indem man nach Strophe drei angreift.')],
  { nach: [
    R('meinloh', 'Verloren hat er. Doch mit Klang!', 'froh'),
    R(U, 'Lasst mir den Rucksack. Jetzt liegt der Riemen grad richtig. Bis zum Zankacker geht’s noch.', 'froh')],
    tips: ['Meinlohs Mauer steht schon. Leitern, Widder und Mangen gibt es im Blidenhaus, und das erst mit dem zweiten Titel. Also zuerst Ehre, dann Leitern.'] }),
  station('w02', 'Zankacker', 'Zwei Meinungen, ein Acker', 'Gegen die Zwieselbrüder, gemächlich', { template: 'tal', size: 128, seed: 34, season: 1 }, [['zwiesel', 1, 1, 'b2']], 26, [
    R('zwiesel', 'Der Acker gehört uns! – Zur Hälfte. – Zur größeren Hälfte! – Es gibt keine größere Hälfte!', 'zornig'),
    R(B, 'Sind sie mehr als ein Dutzend, kommen sie in zwei Haufen, damit keiner dem anderen danken muss. Nehmt sie einzeln, sie tun es selbst auch.')],
  { nach: [
    R('zwiesel', 'Wir geben auf. – Hadmar, gib mir die Hand. – Ich komm allein hoch. – Ich nicht.', 'besorgt')] }),
  station('w03', 'Zollfurt', 'Achtzehn und zwei', 'Gegen Ortlieb, rechtschaffen', { template: 'furt', size: 128, seed: 47, season: 2 }, [['ortlieb', 2, 1, 'b3']], 24, [
    R('ortlieb', 'Betreten der Furt: achtzehn Pfennig. Nasse Füße: zwei Pfennig, wegen Wasserentnahme. Wer mich angreift, zahlt vorher.'),
    R(B, 'Volle Truhen, geflickte Mauern. Er spart überall dort, wo man es von innen nicht sieht. Von außen sieht man es sehr gut. Euer Titel reist übrigens ab hier mit, und er darf ein Blidenhaus bauen.')],
  { ihr: 'normal', nach: [
    R(B, 'Der Vogt ist geschlagen. Unsere Müllerin steht bis an die Knie im Wasser und hält immer noch die zwanzig Pfennig hoch.'),
    R('spieler', 'Steckt sie ein. Gebt mir lieber die Hand. Der Stein da wackelt.')] }),
  station('w04', 'Brudersteg', 'Drei Burgen, kein Frieden', 'Jeder gegen jeden: Meinloh und die Zwieselbrüder', { template: 'fluss', size: 160, seed: 58, season: 0, sites: 4 }, [['meinloh', 1, 1, 'a2'], ['zwiesel', 1, 2, 'a2']], 18, [
    R('meinloh', 'Herr Meinloh stand zuerst am Steg! Die Brüder stehen ihm im Weg. Und Ihr steht auch da, wie er sieht. Er fühlt sich wie im eignen Lied.', 'zornig'),
    R(B, 'Drei Herren, ein Fluss. Wer wartet, bis zwei davon fertig gestritten haben, spart Pfeile. Und lernt neue Wörter.')],
  { nach: [
    R(U, 'Der Steg ist frei. Wen tragen die Brüder da rüber?'),
    R(B, 'Meinlohs Spielmann. Die Laute hat sich Hartnid auf den Rücken gebunden.')] }),
  station('w05', 'Meilerholz', 'Dreihundert Buchen', 'Gegen Hiltrud, rechtschaffen', { template: 'wald', size: 160, seed: 63, season: 2, woods: 0.9 }, [['hiltrud', 2, 1, 'b3']], 22, [
    R('hiltrud', 'Ihr habt sechs Bäume gefällt. Ich kannte zwei davon beim Namen.', 'zornig'),
    R(B, 'Sie kommt mit Pech und ist fort, ehe wir die Eimer gefunden haben. Also: Eimer vorher suchen. Brunnen auch.')],
  { nach: [
    R('hiltrud', 'An der Buche da hat Vater uns Kinder gemessen. Lasst Ihr mir das Stück mit den Kerben?'),
    R(U, 'Halt, nicht spalten! Hiltrud, zeigt mir den obersten Strich. Ich säg eine Handbreit drüber.')],
    tips: ['Holzhäuser mit einer Kachel Abstand brennen einzeln. Das ist besser als gemeinsam.'] }),
  station('w06', 'Schwanenau', 'Zum Essen eingeladen', 'Gegen Adelheid, rechtschaffen', { template: 'see', size: 160, seed: 72, season: 1 }, [['adelheid', 2, 1, 'b3']], 22, [
    R('adelheid', 'Ihr seht müde aus. Eure Leute auch, das haben mir gestern dreißig von ihnen beim Nachtisch erzählt.', 'froh'),
    R(B, 'Höflicher ist noch niemand belagert worden. Haltet das Volk bei Laune, sonst zieht es um. Mit gepackten Körben und unseren Rezepten.')],
  { nach: [
    R('adelheid', 'Also gut. Eure Leute ziehen wieder mit Euch. Wer sitzt denn bei Euch neben dem kleinen Veit?'),
    R(U, 'Ich. Seit der Sängerwiese schiebt er mir den Kohl rüber, wenn er meint, ich seh’s nicht.', 'froh')] }),
  station('w07', 'Salzlände', 'Soll und Haben', 'Mit Meinloh gegen Richenza und Ortlieb', { template: 'kueste', size: 192, seed: 85, season: 1, sites: 5 }, [['richenza', 2, 1, 'b2'], ['ortlieb', 1, 1, 'a2'], ['meinloh', 2, 0, 'b3']], 22, [
    R('richenza', 'Ich habe Eure Schulden gekauft. Alle. Es waren nicht viele, das hat mich gekränkt. Der Vogt hilft mir beim Eintreiben.'),
    R('meinloh', 'Herr Meinloh kämpft an Eurer Seite! Er hat dort Schulden. Doch im Streite ist er so gut wie ausgeglichen. Das Reimwort hierfür ist verblichen.', 'froh')],
  { nach: [
    R('richenza', 'Euren Namen hab ich im Schuldbuch gestrichen. Der da drunter gehört dem Sänger.'),
    R('spieler', 'Meinloh stand mir gegen Euch und den Vogt bei. Streicht seinen auch.')] }),
  station('w08', 'Amtsberg', 'Der Dienstweg', 'Gegen Volkmar, rechtschaffen', { template: 'hochebene', size: 160, seed: 91, season: 2 }, [['volkmar', 2, 1, 'b3']], 20, [
    R('volkmar', 'Eine Fehde ist vierzehn Tage vorher anzumelden. Ihr seid drei Tage zu früh. Oder elf zu spät. In beiden Fällen: schuldig.', 'neutral'),
    R(B, 'Seine Reihen sind gerade, seine Pläne auch. Wer von der Seite kommt, steht nicht im Gesetz. Haltet die Abgaben milde, das verwirrt ihn.')],
  { nach: [
    R('volkmar', 'Hier ist der Schlüssel zum Amtsberg. Wer bezeugt die Übergabe?'),
    R(B, 'Die Müllerin von der Furt. Lasst die Feder liegen, Herr Landvogt. Sie schreibt ihren Namen selbst.')] }),
  station('w09', 'Quaderstein', 'Nur noch eine Reihe', 'Gegen Gerwig, rechtschaffen', { template: 'gebirge', size: 160, seed: 104, season: 1, rich: 0.85 }, [['gerwig', 2, 1, 'b3']], 22, [
    R('gerwig', 'Angreifen? Heute? Der Mörtel ist noch feucht! Kommt in drei Wochen wieder. Bringt ein Lot mit, wir haben etwas zu besprechen.', 'besorgt'),
    R(B, 'Er baut schneller, als andere schießen. Seine Bliden schießen weiter, als andere bauen. Zuerst die Bliden, bitte.')],
  { nach: [
    R('gerwig', 'Ehe Ihr mich abführt, darf ich die Reihe noch fertig mauern?'),
    R('spieler', 'Gebt mir das Lot, Meister. Ihr braucht doch beide Hände.')] }),
  station('w10', 'Stollenried', 'Geräusche im Keller', 'Gegen Eberwin und Hiltrud, rechtschaffen', { template: 'moor', size: 192, seed: 117, season: 2, rich: 0.7 }, [['eberwin', 2, 1, 'a2'], ['hiltrud', 1, 1, 'a2']], 20, [
    R('eberwin', 'Weicher Boden. Gutes Gelände. Für mich.'), R('hiltrud', 'Der gräbt, ich zünde. Jeder, was er kann.', 'zornig'),
    R(B, 'Unten klopft es, oben qualmt es. Gegen den einen hilft ein Wassergraben, gegen die andere ein Brunnen. Am Ende sind wir jedenfalls gut mit Wasser versorgt.')],
  { nach: [
    R(U, 'Hiltrud hat die Fackel hingelegt. Eberwin zählt seine Leute. Still mal. Da unten klopft noch einer.', 'besorgt'),
    R('spieler', 'Klopft zurück, Utz. Er soll wissen, dass wir graben.')] }),
  station('w11', 'Drei Schwellen', 'Alle auf einmal', 'Mit Adelheid gegen drei Verbündete', { template: 'fluss', size: 224, seed: 123, season: 3, sites: 6, camps: 2 }, [['volkmar', 1, 1, 'a2'], ['gerwig', 2, 1, 'b2'], ['richenza', 1, 1, 'a2'], ['adelheid', 3, 0, 'b4']], 22, [
    R('volkmar', 'Es wurde ein Bündnis geschlossen. In dreifacher Ausfertigung, je Verbündetem eine. Euch wurde keine zugestellt, das ist bereits die Kriegserklärung.'),
    R('adelheid', 'Drei gegen einen, das gehört sich nicht. Ich helfe Euch, und ich habe warme Socken dabei. Zieht sie bitte vor der Schlacht an, nicht danach.', 'froh')],
  { nach: [
    R(B, 'Alle drei Banner sind unten. Utz, wo ist der kleine Veit mit Adelheids Korb hin?'),
    R(U, 'Zu Volkmars Leuten. Er teilt die Socken aus. Einer hatte bloß Stroh um die Füße.')] }),
  station('w12', 'Firnegg', 'Der letzte Absatz', 'Gegen Irmhild hinter drei Ringen, und Eberwin', { template: 'gebirge', size: 192, seed: 139, season: 3, rich: 0.65 }, [['irmhild', 2, 1, 'c3'], ['eberwin', 1, 1, 'a2']], 24, [
    R('irmhild', 'Zwölf Burgen seid Ihr gegangen, um bei mir zu frieren. Das ist fast rührend. Nehmt Platz. Ich habe Zeit.'),
    R(B, 'Sie wartet, bis wir hungrig sind. Also werden wir nicht hungrig. Mehr Kriegskunst brauche ich Euch nicht beizubringen.'), R(U, 'Ich trage seit elf Burgen denselben Rucksack. Er war einmal leichter. Bitte gewinnt.', 'besorgt')],
  { nach: [
    R('irmhild', 'Ihr habt gewartet, bis ich ungeduldig wurde. Das ist noch niemandem gelungen.'),
    R(B, 'Zwölf Burgen. Ein Paar Stiefel. Null Quittungen von Ortlieb. Gehen wir nach Hause, es geht ab jetzt nur noch bergab.', 'froh'),
    R('spieler', 'Gebt mir den Rucksack, Utz. Jetzt bin ich dran. Bis zur Sängerwiese.', 'froh')] }),
];
