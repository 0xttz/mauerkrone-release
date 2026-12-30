// Alle Worte des Fechtbodens: Namen, Beinamen, Lebenslaeufe und Nachrufe der Veteranen, die Fechtmeisterin Walpurgis, Bewegungen, Handbuch. Reine Daten und kleine Funktionen, ohne DOM, gleiche Eingabe = gleicher Text.
//   nameFuer(id, seed) → 'Eckart vom Berg'      beinameFuer(u) → 'der Sattelräumer'      herkunftSatz(name) → ein Satz dazu, woher er kommt, oder ''
//   GESCHICHTE[art](zusatz, u) → kurzer Satz ohne Datum, fuer Listen mit Datumsspalte. Ohne u immer die erste Fassung
//   satz(u, e, hilfe) → derselbe Eintrag als Satz einer Chronik, mit Zeit, Gegner und (wenn bekannt) Ort. hilfe = { datum: takt => 'Juni 1251', ort: 'im Kreuztal' }, beides darf fehlen. ortsangabe('Kreuztal') → 'im Kreuztal'
//   lebenslauf(u, hilfe) → [{ t, datum, text }], aelteste zuerst      nachruf(f, hilfe) → Text zu einem Eintrag aus p.fallen
//   WALPURGIS → Steckbrief und Sprueche      spruch('kampf.knapp', n, …angaben) → n-te Fassung      urteil(lage, o), hundertUrteil(stand), ausgang(sieger, stufe, n), zuruf(ereignis, n) → passender Spruch
//   rangsatz(rang) → der Satz zum Rang. Von Schulen ist darin erst die Rede, wenn man sie in der Partie lernen kann
//   BEWEGUNGEN, bewegung(id, truppe) → { n, d }      HANDBUCH → bis zu drei Kapitel wie GUIDE in texts.js, ohne das, was laut fechtboden-frei.js noch in Arbeit ist
import { UNITS } from './units.js';
import { GRADES, DRILL, XP, FEE, SCHOOLS, school } from './drill.js';
import { FREI } from './fechtboden-frei.js';

const nimm = (L, n) => L[((n % L.length) + L.length) % L.length], hash = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
const streu = s => { let h = 7; for (const c of String(s)) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return h >>> 0; }, gross = s => s.charAt(0).toUpperCase() + s.slice(1), ZAHL = ['null', 'einen', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'], zahlwort = n => ZAHL[n] || String(n);

// ---------- Raenge ----------
const OHNE_SCHULE = { 1: 'Hat gekämpft und kann davon erzählen.', 3: 'Die Jungen räumen ihm den Platz am Feuer.' };
export const rangsatz = gr => (!FREI.partie && OHNE_SCHULE[gr]) || GRADES[gr].d;

// ---------- Namen ----------
export const VORNAMEN = [
  'Eckart', 'Wigand', 'Dietmar', 'Gerlach', 'Kunz', 'Ulrich', 'Volker', 'Arnulf', 'Lienhard', 'Wolfram', 'Gebhard', 'Ortwin', 'Reinmar', 'Hartwig', 'Burkhart', 'Egino', 'Ludolf', 'Marquard', 'Sigmar', 'Thilo', 'Wernher', 'Walther', 'Berthold', 'Konrad', 'Friedel', 'Matthes', 'Heinz', 'Jost', 'Veit', 'Leupold',
  'Adalbert', 'Albrecht', 'Alram', 'Anshelm', 'Arbogast', 'Balduin', 'Bernger', 'Bernhard', 'Bruno', 'Dankwart', 'Degenhart', 'Diepold', 'Dietrich', 'Eberhard', 'Egbert', 'Egilolf', 'Engelbert', 'Engelhard', 'Erchanger', 'Erlwin', 'Ernst', 'Friedrich', 'Gerhard', 'Gernot', 'Gerold', 'Giselher', 'Goswin', 'Gottfried', 'Gottschalk', 'Gumprecht',
  'Gundolf', 'Günther', 'Hagen', 'Hartmann', 'Heinrich', 'Helmbrecht', 'Helmwig', 'Herbort', 'Heribert', 'Hermann', 'Hildebrand', 'Hiltbold', 'Hugo', 'Ingram', 'Irmfried', 'Isenhart', 'Lambert', 'Landolf', 'Lothar', 'Ludwig', 'Lutz', 'Manegold', 'Meinhard', 'Meinrad', 'Neidhart', 'Notker', 'Odo', 'Ortolf', 'Oswald', 'Otto',
  'Poppo', 'Rapoto', 'Reinhard', 'Reinhold', 'Rudolf', 'Rüdiger', 'Ruland', 'Rumold', 'Seifried', 'Sibot', 'Swigger', 'Tassilo', 'Trutwin', 'Udo', 'Ulmann', 'Volkwin', 'Wachsmut', 'Waldemar', 'Walram', 'Warmund', 'Wezel', 'Wichard', 'Wilhelm', 'Willibald', 'Winrich', 'Wolfger', 'Wolfhart', 'Wulfing', 'Götz', 'Henslin',
];
// Woher einer kommt, was der Vater war oder woran man ihn erkennt, dazu je ein Satz fuer die Stammrolle
const HER = {
  'vom Berg': 'Findet jedes Feld zu flach.', 'aus der Au': 'Hat als Kind gelernt, dass Schuhe trocknen.', 'vom Bach': 'Kann schwimmen, sagt er.', 'aus dem Moos': 'Geht auf festem Boden, als traue er ihm nicht.', 'von der Leiten': 'Ein Bein etwas kräftiger, vom ewigen Schrägstehen.', 'vom Anger': 'Hat dort mit den Gänsen angefangen. Danach war alles leichter.', 'aus dem Winkel': 'Sieben Häuser, ein Brunnen, keine Geheimnisse.', 'von der Furt': 'Trug Reisende über den Fluss, bis einer nicht zahlte.', 'vom Steg': 'Schwindelfrei seit dem vierten Lebensjahr.', 'aus der Senke': 'Kam eines Tages herauf und fand es hell.', 'vom Acker': 'Hat den Pflug gezogen, wenn der Ochse krank war.', 'vom Brunnen': 'Wusste immer als Erster, was im Dorf los ist.',
  'von Haferschwand': 'Isst alles, nur keinen Haferbrei.', 'von Gerstwang': 'Ein guter Ort, um von dort wegzugehen.', 'von Kienreut': 'Riecht im Winter noch nach Harz.', 'von Immenwang': 'Wurde so oft gestochen, dass ihn wenig erschreckt.', 'von Hopfwang': 'Zu Hause wurde gebraut. Er ist trotzdem pünktlich.', 'von Lodenried': 'Die Mutter hat ihm den Mantel gewebt. Er hält noch.', 'von Marktbrugg': 'Handelt um alles, sogar um die Nachtwache.', 'von der Rauschach': 'Redet laut, weil der Fluss es auch tat.', 'von der Halde': 'Schaufeln konnte er schon, das half.', 'aus dem Ried': 'Kennt vierzig Wörter für nass.', 'aus dem Tobel': 'Hat ein Echo als Spielgefährten gehabt.', 'vom Kreuzweg': 'Es kamen viele vorbei. Mit einem ist er gegangen.', 'vom Sandbühl': 'Daheim wuchs nichts, also wuchs er.', 'vom Tannenhang': 'Steht im Sturm wie andere im Schatten.', 'vom letzten Haus': 'Dahinter kommt nur noch Wald, und davor hatte er keine Angst.', 'vom Kirchsteig': 'Wurde jeden Morgen vom Glöckner geweckt und hat ihm verziehen.',
  'Müllersohn': 'Schläft am besten, wenn es klappert.', 'Schmiedsohn': 'Der Vater schlug auf Eisen. Er auch, nur steckt meistens jemand darin.', 'Köhlersohn': 'Nach dem ersten Bad hat ihn die eigene Mutter nicht erkannt.', 'Wirtssohn': 'Hat Schlägereien erst geschlichtet, dann verstanden.', 'Zeidlersohn': 'Macht vor dem Zuschlagen keine hastigen Bewegungen.', 'Küfersohn': 'Prüft jedes Fass, ob es dicht ist. Volle besonders gründlich.', 'Flößersohn': 'Steht auf allem, was schwankt.', 'Hirtensohn': 'Zählt abends die Leute, aus Gewohnheit.', 'Webersohn': 'Kann seine Hemden selbst flicken und muss es auch.', 'Gerbersohn': 'Hat im Quartier lange ein Eck für sich gehabt.', 'Hafnersohn': 'Fasst Krüge vorsichtig an und Gegner nicht.', 'Fährmannssohn': 'Kommt immer auch zurück, bisher.', 'Kesslersohn': 'Hört am Klang, wo eine Rüstung dünn ist.', 'Badersohn': 'Hat Zähne gezogen und fürchtet seither kein Geschrei.', 'Seilersohn': 'Kann rückwärts gehen, tut es aber nur beim Seildrehen.', 'Spielmannssohn': 'Kennt hundert Lieder und singt zum Glück nur drei.', 'Pfaffensohn': 'Über den Vater wird nicht gesprochen. Er kann aber Latein.', 'Wagnersohn': 'Findet, dass alles rund laufen sollte.', 'Bäckersohn': 'Wacht mitten in der Nacht auf. Bekommt darum jede Frühwache.', 'Zimmermannssohn': 'Klopft an jede Leiter, bevor er sie hinaufsteigt.',
  'Krauskopf': 'Der Helm passt erst seit dem dritten Winter.', 'Langbein': 'Beim Rückzug wäre er der Schnellste. Das behält er für sich.', 'Rotbart': 'Der Bart ist braun. Rot war der Großvater.', 'Querkopf': 'Geht nach links, wenn alle nach rechts gehen. Zweimal hatte er recht.', 'Frühauf': 'Steht vor dem Hahn auf. Der Hahn nimmt es übel.', 'Habenichts': 'Besaß einen Löffel und einen festen Willen.', 'Ohnesorg': 'Schläft auch vor der Schlacht.', 'Breitschuh': 'Umwerfen kann man ihn, aber es dauert.', 'Schmalhans': 'Isst für zwei. Man sieht nicht, wohin.', 'Trinkwasser': 'Seine Kameraden mögen ihn. Es bleibt mehr Bier.', 'Wohlgemut': 'Pfeift auf dem Weg hin und auf dem Weg zurück.', 'Kaltwasser': 'Badet im Bach, auch im Februar.', 'Kurzhals': 'Kettenhemden passen ihm bis über die Ohren.', 'Grauauge': 'Sieht weit und sagt es dann allen.', 'Langschläfer': 'Aber wenn er wach ist, ist er wach.', 'Bärenhaut': 'Hat nie erzählt, wie er an das Fell kam.', 'Stoppelbart': 'Rasiert sich vor jedem Kampf und sieht nie so aus.', 'Zaunkönig': 'Der Kleinste in der Reihe und der Lauteste.', 'Stillwasser': 'Hat im ersten Jahr elf Sätze gesagt. Alle stimmten.', 'Hasenohr': 'Hört Reiter, bevor man sie sieht.', 'Schiefhut': 'Man hat es ihm oft gesagt.', 'Hungerleider': 'Kam wegen des Essens und blieb wegen der Leute.',
};
export const HERKUNFT = Object.keys(HER), ANZAHL = VORNAMEN.length * HERKUNFT.length;
export const herkunftSatz = nam => { const q = String(nam || ''), i = q.indexOf(' '); return HER[i < 0 ? q : q.slice(i + 1)] || ''; };
// Reihum mit grossem Schritt durch alle Paare: Innerhalb einer Partie kommt kein voller Name zweimal vor, solange es weniger als ANZAHL Einheiten gab
const ggt = (a, b) => (b ? ggt(b, a % b) : a), SCHRITT = (() => { let n = Math.round(ANZAHL * 0.3819); while (ggt(n, ANZAHL) > 1 || Math.abs(n % VORNAMEN.length - VORNAMEN.length / 2) > VORNAMEN.length * 0.32) n++; return n; })();
export function nameFuer(id, seed = 0) { const i = (((id | 0) * SCHRITT + hash(seed | 0, 3)) % ANZAHL + ANZAHL) % ANZAHL; return `${VORNAMEN[i % VORNAMEN.length]} ${HERKUNFT[(i / VORNAMEN.length) | 0]}`; }

// ---------- Beinamen der Meister ----------
// [Gewicht aus den Taten, Beinamen]: ab 1 kommt eine Regel in Frage; unter den gewichtigsten (und der Schule) entscheidet die Kennung. k = Besiegte nach Art, u = Einheit, T = erlebte Arten von Eintraegen
const mal = (k, n, ...t) => t.reduce((s, q) => s + (k[q] || 0), 0) / n, TATEN = [
  [k => (k.lord ? 99 : 0), ['der Burgherrenschreck', 'der Thronrüttler']],
  [k => mal(k, 2, 'knight'), ['der Sattelräumer', 'der Reiterschreck', 'der Steigbügelhalter']],
  [(k, u) => (u.np || 0) / 13, ['der Undurchlässige', 'der Abweisende', 'der Unberührte']],
  [k => mal(k, 5, 'archer', 'xbowman', 'ranger', 'poacher'), ['der Schützenplager', 'der Pfeilpflücker', 'der Köcherleerer']],
  [k => mal(k, 3, 'wolf'), ['der Wolfsschreck', 'der Pelzhändler']],
  [k => mal(k, 4, 'bandit'), ['der Strauchklopfer', 'der Wegbereiter']],
  [k => mal(k, 2, 'catapult', 'trebuchet', 'ram', 'belfry', 'mantlet', 'firebolt', 'firecart'), ['der Kleinholzmacher', 'der Zerleger']],
  [k => mal(k, 3, 'ladder', 'climber'), ['der Leiterstoßer', 'der Zinnenwart']],
  [k => mal(k, 7, 'spearman', 'pikeman'), ['der Spießknicker', 'der Schaftbrecher']],
  [k => mal(k, 4, 'swordsman'), ['der Plattenklopfer', 'der Klingenbieger']],
  [k => mal(k, 5, 'maceman', 'axeman'), ['der Dickschädel', 'der Beulensammler']],
  [k => mal(k, 8, 'militia'), ['der Gabelsammler', 'der Bauernschreck']],
  [k => mal(k, 2, 'monk'), ['der Unbekehrte', 'der Andachtslose']],
  [k => mal(k, 2, 'firebug'), ['der Funkentreter', 'der Löschmeister']],
  [k => mal(k, 4, 'javelin'), ['der Speersammler', 'der Ausweicher']],
  [k => mal(k, 0.8, 'banner'), ['der Fahnenpflücker', 'der Fahnendieb']],
  [k => mal(k, 0.9, 'medic'), ['der Unhöfliche']],
  [(k, u, T) => (T.has('rival') ? 1.6 : 0), ['der Namensammler', 'der Herausforderer']],
  [(k, u, T) => (T.has('mauer') ? 1.4 : 0), ['der Zinnensteher', 'der Ungebetene']],
  [(k, u, T) => (T.has('knapp') ? 1.05 : 0), ['der Unverwüstliche', 'der Zähe', 'der Löchrige']],
  [(k, u) => (u.kl || 0) / 20, ['der Unermüdliche', 'der Fleißige']],
  [(k, u) => (u.kl > 3 ? 0 : 1.02), ['der Duldsame', 'der Prellbock']],
];
const NACH_SCHULE = {
  zinkenwand: ['der Gabelfeste'], drescher: ['der Drescher'], schildwall: ['der Lückenlose'], ausfall: ['der Langarmige'], igel: ['der Stachlige'], gewalthaufen: ['der Geradeaus'], eisenknacker: ['der Glöckner'], wirbelkolben: ['der Trommler'], schildhut: ['der Gelassene'], zornhau: ['der Zornige'], lanzenstoss: ['der Speerbrecher'], reiterschwert: ['der Sattelfeste'], hetzritt: ['der Windschnelle'], wendestoss: ['der Wendige'], gassenbrecher: ['der Gassenmacher'], rossreisser: ['der Reiterzieher'], schildmauer: ['der Standfeste'], wechselspanner: ['der Schnellspanner'], stillehut: ['der Sanfte'], muehlrad: ['der Kreisende'],
  schnellschuss: ['der Eilige'], weitschuss: ['der Weitsichtige'], setzschild: ['der Breitrückige'], guertelhaken: ['der Krumme'], pirsch: ['der Lautlose'], laufschuss: ['der Flüchtige'], anlauf: ['der Springer'], doppelwurf: ['der Beidhändige'], zimmermann: ['der Spänemacher'], baerenwut: ['der Bär'], hoherbogen: ['der Hochwerfer'], pechregen: ['der Rußige'], nachtschatten: ['der Leise'], klingentanz: ['der Tänzer'], sturmfahne: ['der Laute'], schirmfahne: ['der Standhafte'], wundarzt: ['der Behutsame'], kraeuterkunde: ['der Duftende'],
};
const OHNE_REGEL = ['der Unverdrossene', 'der Beharrliche', 'der Alte', 'der Narbige', 'der Eisenfuß', 'der Bedächtige', 'der Wortkarge', 'der Aufrechte', 'der Immernochda', 'der Verlässliche', 'der Grimmige', 'der Ausgeschlafene'];
export function beinameFuer(u) { // Beiname nach Taten, sonst nach der Schule, sonst nach Gefuehl
  const k = u.kt || {}, T = new Set((u.tat || []).map(e => e[1])), h = hash(u.id | 0, 11); const S = school(u.u, u.sc), M = TATEN.map(([f, L]) => [f(k, u, T), L]).filter(q => q[0] >= 1); if (S) M.push([1.2, NACH_SCHULE[S.id]]); if (M.length < 2) M.push([1, OHNE_REGEL]);
  const best = Math.max(...M.map(q => q[0])); return nimm(nimm(M.filter(q => q[0] >= best * 0.65), h)[1], h >>> 9);
}

// ---------- Wer, womit, was: gebeugte Woerter ----------
const GEGEN = { militia: 'einen Bauern mit Gabel', archer: 'einen Bogenschützen', xbowman: 'einen Armbrustschützen', spearman: 'einen Spießknecht', pikeman: 'einen Langspießer', maceman: 'einen Kolbenträger', swordsman: 'einen Schwertknecht', knight: 'einen Ritter', lightcav: 'einen leichten Reiter', halberdier: 'einen Hellebardier', pavisier: 'einen Pavesenschützen', monk: 'einen Klosterbruder', ladder: 'einen Leiterträger', engineer: 'einen Rüstmeister', sapper: 'einen Stollengräber', ranger: 'einen Waldschützen', javelin: 'einen Speerwerfer', axeman: 'einen Axtkämpfer', firebug: 'einen Brandwerfer', climber: 'einen Mauersteiger', banner: 'einen Bannerträger', medic: 'einen Feldscher', lord: 'einen Burgherrn', bandit: 'einen Strauchdieb', poacher: 'einen Wilderer', wolf: 'einen Wolf', hound: 'einen Wachhund', catapult: 'eine Mange', trebuchet: 'eine Blide', ram: 'einen Widder', belfry: 'ein Ebenhoch', mantlet: 'eine Schirmwand', firebolt: 'einen Feuerspringolf', firecart: 'einen Brandkarren' };
export const gegen = by => GEGEN[by] || (by && !UNITS[by] ? by : 'einen Stärkeren'); // vierter Fall; Namen bleiben, wie sie sind
const HOLZ = { militia: 'den Gabelstiel', spearman: 'den Schildrand', archer: 'den Bogen', xbowman: 'die Armbrust', pikeman: 'den Spieß', maceman: 'den Schildrand', swordsman: 'den Schildrand', knight: 'den Sattelknauf', lightcav: 'den Speerschaft', halberdier: 'den Hellebardenschaft', pavisier: 'den Pavesenrand', monk: 'den Stab', ranger: 'den Bogen', javelin: 'den Schildrand', axeman: 'den Axtstiel', firebug: 'die Kiepe', climber: 'den Messergriff', banner: 'die Fahnenstange', medic: 'den Arzneikasten' };
const LEHRE = { zinkenwand: 'die Zinkenwand', drescher: 'die Schule „Drescher“', schildwall: 'den Schildwall', ausfall: 'den Langen Ausfall', igel: 'die Schule „Igel“', gewalthaufen: 'die Schule „Gewalthaufen“', eisenknacker: 'die Schule „Eisenknacker“', wirbelkolben: 'den Wirbelkolben', schildhut: 'die Schildhut', zornhau: 'den Zornhau', lanzenstoss: 'den Lanzenstoß', reiterschwert: 'das Reiterschwert', hetzritt: 'den Hetzritt', wendestoss: 'den Wendestoß', gassenbrecher: 'den Gassenbrecher', rossreisser: 'den Rossreißer', schildmauer: 'die Schildmauer', wechselspanner: 'den Wechselspanner', stillehut: 'die Stille Hut', muehlrad: 'das Mühlrad', schnellschuss: 'den Schnellschuss', weitschuss: 'den Weitschuss', setzschild: 'die Schule „Setzschild“', guertelhaken: 'die Schule „Gürtelhaken“', pirsch: 'die Pirsch', laufschuss: 'den Laufschuss', anlauf: 'den Wurf mit Anlauf', doppelwurf: 'den Doppelwurf', zimmermann: 'die Schule „Zimmermann“', baerenwut: 'die Bärenwut', hoherbogen: 'den Hohen Bogen', pechregen: 'den Pechregen', nachtschatten: 'die Schule „Nachtschatten“', klingentanz: 'den Klingentanz', sturmfahne: 'die Schule „Sturmfahne“', schirmfahne: 'die Schule „Schirmfahne“', wundarzt: 'die Schule „Wundarzt“', kraeuterkunde: 'die Kräuterkunde' };
const NACH_NAME = Object.fromEntries(Object.values(SCHOOLS).flat().map(S => [S.n, S.id])), lehre = n => LEHRE[NACH_NAME[n]] || (n ? `die Schule „${n}“` : 'eine Kampfschule'), herr = n => (n && n !== 'Burgherr' && n !== 'Burgherrin' ? n : '');
const ORTE = { 'Zwei Brüder': 'bei den Zwei Brüdern', 'Krummes Wasser': 'am Krummen Wasser', Nebeljoch: 'am Nebeljoch', Spiegelsee: 'am Spiegelsee', Bärenwinkel: 'im Bärenwinkel', Dreiwasser: 'in Dreiwasser', Irrlichtfilz: 'im Irrlichtfilz', Tafelstein: 'am Tafelstein', Marktinsel: 'auf der Marktinsel', Kesselgrund: 'im Kesselgrund', 'Vier Linden': 'bei den Vier Linden', Krebssee: 'am Krebssee', Kreuztal: 'im Kreuztal', 'Fünf Kuppen': 'an den Fünf Kuppen', Sternmoos: 'im Sternmoos', Seeumgang: 'am Seeumgang', Rossgrat: 'am Rossgrat', Sonnenleite: 'an der Sonnenleite', Adlerkanzel: 'auf der Adlerkanzel', Inselruh: 'auf Inselruh', Moosgrund: 'im Moosgrund', Talschluss: 'im Talschluss', Fischerbucht: 'in der Fischerbucht', Rauschachtal: 'im Rauschachtal' };
export const ortsangabe = karte => ORTE[karte] || '';

// ---------- Geschichten: Eintraege [Takt, Art, Zusatz] aus der Simulation ----------
// kurz: ohne Datum, fuer Listen. lang: Satz einer Chronik, {Z} = Zeitangabe am Satzanfang, {o} = Ort mit Leerzeichen davor. {n} Zusatz, {w} was er in der Hand hat, {b} Beiname. [Text, Bedingung] gilt nur, wenn sie zutrifft
const reitet = u => !!UNITS[u.u]?.mount, zuFuss = u => !reitet(u), gelehrt = u => u.sc > 0, benannt = u => !!u.bei;
const CHRONIK = {
  name: {
    kurz: ['Machte sich einen Namen.', 'Steht seither mit vollem Namen im Buch.', 'Hieß bis dahin „du da“. Danach nicht mehr.', 'Bekam einen Platz näher am Feuer.', 'Gilt seither als Veteran. Er sagt, er sei bloß übrig geblieben.', 'Auch der Koch kennt ihn jetzt.'],
    lang: ['{Z} machte er sich{o} einen Namen. Bis dahin hieß er „du da“.', '{Z} schrieb ihn der Schreiber{o} zum ersten Mal mit vollem Namen ins Buch.', '{Z} fragte{o} jemand, wer das da vorn eigentlich sei. Seither weiß man es.', '{Z} galt er{o} plötzlich als Veteran. Er selbst sagte, er sei bloß übrig geblieben.', '{Z} bekam er{o} einen Namen und einen Platz näher am Feuer.', '{Z} kannte ihn{o} sogar der Koch. Viel mehr kann ein Kriegsmann nicht erreichen.', '{Z} hörte er{o} auf, einer von vielen zu sein. Der Sold blieb derselbe.'],
  },
  meister: {
    kurz: ['Wurde Meister.', 'Wurde Meister und bekam das Kissen am Feuer.', 'Seither hören die Jungen zu, wenn er schweigt.', 'Es gab nichts mehr, was man ihm beibringen konnte.', ['Zeigte sein Meisterstück. Es wurde erst still, dann laut.', gelehrt]],
    lang: [['{Z} wurde er Meister. Seither ruft man ihn „{b}“, meistens aus sicherer Entfernung.', benannt], ['{Z} nannte ihn zum ersten Mal jemand „{b}“. Er hat nicht widersprochen.', benannt], '{Z} gab es nichts mehr, was man ihm beibringen konnte. Er übt trotzdem jeden Morgen.', '{Z} wurde er Meister und bekam das Kissen am Feuer. Es ist ein kleines Kissen.', '{Z} räumten ihm die Jungen den besten Platz. Er sitzt dort und schweigt, sehr überzeugend.', ['{Z} zeigte er sein Meisterstück. Erst wurde es still, dann laut.', gelehrt]],
  },
  schule: {
    kurz: ['Lernte {n}.', 'Lernte {n}, bis es saß.', 'Kam in die Schule und lernte {n}.', 'Lernte {n}. Walpurgis sagte „ordentlich“.', 'Lernte {n}. Der Muskelkater blieb eine Woche.'],
    lang: ['{Z} lernte er bei der Kaserne {n}. Der Muskelkater blieb eine Woche.', '{Z} kam er in die Schule und lernte {n}. Stillsitzen musste er zum Glück nicht.', '{Z} lernte er {n}. Walpurgis sagte „ordentlich“, und das sagt sie selten.', '{Z} übte er {n}, bis es auch die Nachbarn konnten.', '{Z} lernte er {n}. Das Lehrgeld steht im Buch, die blauen Flecken nicht.'],
    wieder: ['{Z} lernte er um, diesmal {n}. Das Alte vergisst man angeblich nie ganz.', '{Z} entschied er sich anders und lernte {n}. Aus Überzeugung, sagt er. Aus Neugier, sagen die anderen.', '{Z} fing er noch einmal von vorn an und lernte {n}. Das können nicht viele.'],
  },
  lord: {
    kurz: ['Schlug {n}.', 'Besiegte {n}. Er spricht nicht darüber, alle anderen schon.', 'Stand {d} gegenüber und blieb stehen.'],
    lang: ['{Z} schlug er {n}. Er spricht nicht darüber, alle anderen schon.', '{Z} stand er plötzlich vor {d}. Einer von beiden ging wieder.', '{Z} besiegte er {n}. Der Krieg war damit kürzer, das Lied darüber ist lang.', '{Z} begegnete er {d} und war nicht beeindruckt. Das entschied die Sache.'],
  },
  knight: {
    kurz: ['Holte seinen ersten Ritter aus dem Sattel.', 'Besiegte einen Ritter. Das Pferd wirkte erleichtert.', ['Besiegte einen Ritter. Die Sporen hat er behalten.', zuFuss], 'Der erste Ritter. Das Scheppern, sagt er, war das Beste daran.'],
    lang: ['{Z} holte er seinen ersten Ritter aus dem Sattel. Das Pferd wirkte erleichtert.', ['{Z} besiegte er einen Ritter. Die Sporen hat er behalten, reiten kann er bis heute nicht.', zuFuss], ['{Z} traf er auf einen Ritter. Der hatte das Pferd, er hatte die bessere Stunde.', zuFuss], '{Z} lag zum ersten Mal ein Ritter vor ihm. Das Scheppern, sagt er, war das Beste daran.', ['{Z} warf er einen anderen Ritter aus dem Sattel. In diesen Kreisen grüßt man sich trotzdem.', reitet]],
  },
  k5: {
    kurz: ['Fünf Gegner, und keiner davon kam wieder.', 'Schnitt die fünfte Kerbe in {w}.', 'Der fünfte. Er zählt nicht laut, aber er zählt.', 'Fünf Gegner besiegt und noch fast alle Zähne.'],
    lang: ['{Z} waren es fünf Gegner. Keiner davon kam wieder.', '{Z} schnitt er die fünfte Kerbe in {w}.', '{Z} fiel der fünfte. Er zählt nicht laut, aber er zählt.', '{Z} hatte er fünf Gegner besiegt und noch fast alle Zähne.', '{Z} besiegte er den fünften. In der Reihe rückte man ein wenig näher an ihn heran.'],
  },
  k10: {
    kurz: ['Zehn. Er hat aufgehört, Kerben zu schneiden.', 'Der zehnte. Seither zählt der Schreiber.', 'Zehn Gegner. Gefeiert hat er nicht, geschlafen schon.', 'Machte die zehn voll. Man stellt sich jetzt gern hinter ihn.'],
    lang: ['{Z} waren es zehn. Er hörte auf, Kerben in {w} zu schneiden.', '{Z} fiel der zehnte. Das Zählen hat danach der Schreiber übernommen.', '{Z} machte er die zehn voll. Gefeiert hat er nicht, geschlafen schon.', '{Z} besiegte er den zehnten Gegner. Seither stellt man sich gern hinter ihn.', '{Z} fragte ihn ein Neuling, wie viele es seien. Zehn, sagte er, und dass man es nicht zählen solle.'],
  },
  k25: {
    kurz: ['Fünfundzwanzig. Der Platz für Kerben ist aufgebraucht.', 'Fünfundzwanzig. Es gibt Dörfer mit weniger Leuten.', 'Der fünfundzwanzigste. Er wirkte müde, nicht stolz.', 'Fünfundzwanzig. Der Schreiber hat zweimal nachgezählt.'],
    lang: ['{Z} waren es fünfundzwanzig. In {w} passt nichts mehr.', '{Z} fiel der fünfundzwanzigste. Es gibt Dörfer mit weniger Leuten.', '{Z} stand die Zahl fünfundzwanzig im Buch. Der Schreiber hat zweimal nachgezählt.', '{Z} besiegte er den fünfundzwanzigsten. Er wirkte müde, nicht stolz.'],
  },
  rival: {
    kurz: ['Besiegte {n}.', 'Besiegte {n}. Der hatte auch einen Ruf.', 'Traf auf {n}. Das Gespräch war kurz.', 'Schlug {n} und trank an dem Abend nichts.', 'Besiegte {n} und zog hinterher den Hut.'],
    lang: ['{Z} besiegte er {n}. Zwei Namen trafen aufeinander, einer blieb.', '{Z} traf er auf {n}. Man kannte sich vom Hörensagen, und dabei blieb es.', '{Z} besiegte er {n}, einen Mann mit Ruf. Der Ruf ist seither umgezogen.', '{Z} schlug er {n}. An dem Abend trank er nichts.', '{Z} besiegte er {n} und zog hinterher den Hut. Der andere hätte es auch getan.', '{Z} suchte er in der feindlichen Reihe den Besten und fand {n}. Es dauerte eine Weile.', '{Z} ging der Kampf gegen {n} zu seinen Gunsten aus. Er nennt es Glück. Es war keines.'],
  },
  knapp: {
    kurz: ['Gewann mit dem letzten Rest Kraft und behauptet, es sei Absicht gewesen.', 'Blieb stehen, weil zum Umfallen keine Zeit war.', 'Gewann mit mehr Löchern als Hemd.', 'Wurde vom Platz getragen. Er sagt, er sei gegangen.'],
    lang: ['{Z} gewann er mit dem letzten Rest Kraft und behauptet, es sei Absicht gewesen.', '{Z} blieb er nur stehen, weil zum Umfallen keine Zeit war.', '{Z} kam er mit mehr Löchern als Hemd zurück. Das Hemd war neu.', '{Z} trug man ihn nach gewonnenem Kampf vom Platz. Er sagt, er sei gegangen.', '{Z} stand sein Leben auf einem Hieb. Es war seiner.'],
  },
  mauer: {
    kurz: ['Stand auf der feindlichen Mauer.', 'Stand auf der fremden Mauer. Eingeladen war er nicht.', 'Kämpfte zwischen fremden Zinnen. Von der Aussicht weiß er nichts.', 'War oben. Die Mutter hatte ihm das Klettern verboten.'],
    lang: ['{Z} stand er zwischen fremden Zinnen. Eingeladen war er nicht.', '{Z} kämpfte er oben auf der feindlichen Mauer. Von der Aussicht weiß er nichts mehr.', '{Z} stand er auf einer Mauer, die ihm nicht gehörte. Das hat er dann geändert.', '{Z} war er oben auf der Mauer des Feindes. Seine Mutter hatte ihm das Klettern verboten.'],
  },
};
const JAHRESLAUF = { März: 'noch vor der Aussaat', April: 'als die Wege wieder trugen', Mai: 'als alles blühte', Juni: 'kurz vor der Heuernte', Juli: 'mitten in der Heuernte', August: 'mitten in der Kornernte', September: 'zur Obsternte', Oktober: 'zur Weinlese', November: 'um Martini', Dezember: 'kurz vor Weihnachten', Januar: 'im tiefsten Winter', Februar: 'kurz vor Fastnacht' }, TAG = 32;
const WANN = { tag: ['Am selben Tag', 'Noch am selben Abend', 'Noch ehe es dunkel wurde'], monat: ['Noch im selben Monat', 'Wenig später', 'Bald darauf', 'Nicht lange danach'], ohne: ['Eines Tages', 'Danach', 'Später', 'Dann', 'Bald darauf', 'Einmal', 'Etwas später', 'Irgendwann'] };
// Zeitangabe am Satzanfang, mit Blick auf den Eintrag davor: gleicher Tag, gleicher Monat, gleiches Jahr
function zeit(u, e, i, datum) { const L = u.tat || [], v = i > 0 ? L[i - 1] : null; if (v && e[0] - v[0] < TAG) return nimm(WANN.tag, i); if (!datum) return nimm(WANN.ohne, i); const d = datum(e[0]), a = v && datum(v[0]); if (a === d) return nimm(WANN.monat, i); const [m, j] = d.split(' '), s = JAHRESLAUF[m]; return `Im ${v && a.split(' ')[1] === j ? m : d}${s && (hash(u.id | 0, 5) + i) % 4 === 0 && !(i > 3 && datum(L[i - 4][0]).startsWith(m)) ? `, ${s},` : ''}`; }
const passt = (L, u) => L.filter(q => typeof q === 'string' || q[1](u)).map(q => (typeof q === 'string' ? q : q[0]));
function fuelle(s, u, art, n, z = '', o = '') { const h = herr(n), was = art === 'schule' ? lehre(n) : art === 'lord' ? h || 'einen Burgherrn' : n || 'einen Mann mit Namen'; return s.replace('{Z}', z).replace('{o}', o ? ' ' + o : '').replace('{n}', was).replace('{d}', h || 'einem Burgherrn').replace('{w}', HOLZ[u?.u] || 'den Gürtel').replace('{b}', u?.bei || ''); }
const wievielter = (u, e) => { let n = 0; for (const q of u?.tat || []) { if (q === e || (q[0] === e[0] && q[1] === e[1] && q[2] === e[2])) break; if (q[1] === e[1]) n++; } return n; };
const los = (u, art) => hash(u?.id | 0, streu(art));
export const GESCHICHTE = Object.fromEntries(Object.entries(CHRONIK).map(([art, C]) => [art, (n, u, wie = 0) => { const L = passt(C.kurz, u || {}); return fuelle(u ? nimm(L, los(u, art) + wie) : L[0], u, art, n); }]));
export function satz(u, e, hilfe = {}) {
  const [, art, n] = e, C = CHRONIK[art]; if (!C) return ''; const wie = wievielter(u, e), i = Math.max(0, (u.tat || []).findIndex(q => q === e || (q[0] === e[0] && q[1] === e[1] && q[2] === e[2]))), L = passt(wie && C.wieder ? C.wieder : C.lang, u); return fuelle(nimm(L, los(u, art) + wie), u, art, n, zeit(u, e, i, hilfe.datum), i ? '' : hilfe.ort);
}
export const lebenslauf = (u, hilfe = {}) => (u.tat || []).map(e => ({ t: e[0], datum: hilfe.datum ? hilfe.datum(e[0]) : '', text: satz(u, e, hilfe) }));

// ---------- Nachruf ----------
const REST = { militia: 'Die Gabel steht wieder im Stall. Niemand nimmt sie zum Heu.', archer: 'Der Bogen hängt am Haken. Die Sehne hat jemand abgenommen, wie es sich gehört.', xbowman: 'Seine Armbrust lag gespannt neben ihm.', spearman: 'Im Schildwall ist jetzt eine Lücke, und keiner will sie füllen.', pikeman: 'Der Spieß ist zu lang für das Grab. Er steht jetzt daneben.', maceman: 'Den Kolben hebt keiner so leicht auf wie er.', swordsman: 'Das Schwert bekommt der Jüngste. Er hat es lange nur angesehen.', knight: 'Das Pferd kam allein zurück und wartet am Tor.', lightcav: 'Die Wurfspeere lehnen am Zaumzeug. Das Pferd scharrt leise.', halberdier: 'Die Hellebarde steht an der Tür. Keiner hebt sie achtlos auf.', pavisier: 'Die hohe Pavese lehnt noch an der Brustwehr, zerschrammt aber ganz.', monk: 'Die Brüder haben den Stab über die Tür gehängt.', ranger: 'Im Wald ist es stiller. Leise war er ja immer.', javelin: 'Zwei Speere hat er übrig gelassen.', axeman: 'Die Axt steckt noch im Hackklotz, wo er sie gelassen hat.', firebug: 'Zum ersten Mal hat ihm jemand ein Feuer angezündet.', climber: 'Das Seil hängt noch an der Mauer. Es bleibt da.', banner: 'Die Fahne hat den Boden nicht berührt. Dafür haben zwei gesorgt.', medic: 'Er hat vielen geholfen. Für ihn selbst war keiner wie er da.' };
const ENDE = ['Sein Platz am Feuer bleibt eine Woche frei.', 'Walpurgis hat an dem Tag den Unterricht ausfallen lassen.', 'Der Schreiber hat für die Zeile lange gebraucht.', 'Die anderen erzählen jetzt seine Geschichten. Er hat sie besser erzählt.', 'Der Koch hat aus Versehen eine Schale zu viel gefüllt.', 'Man hat auf ihn getrunken und dann lange nichts gesagt.', 'Seine Stiefel stehen noch vor der Tür.', 'Er wäre gegen einen Grabspruch gewesen. Darum steht dort nur der Name.', 'Die Neulinge fragen, wer das war. Es dauert, bis man es erzählt hat.', 'Am Tor hat Utz an dem Abend nicht gleich zugesperrt.', 'Den Würfelbecher hat keiner mehr angerührt.', 'Es war ein ruhiger Morgen, als man ihn heimtrug.', 'Der Wirt hat seine Schulden vom Brett gewischt und nichts gesagt.', 'Der Hund aus der Wachstube wartet noch auf ihn.', 'Geschimpft hat er viel. Jetzt fehlt es.', 'Jemand hat ihm eine Kerze gestiftet und will nicht sagen, wer.', 'Den letzten Käse hatte er am Morgen noch geteilt.', 'Sein Mantel geht an den, der am meisten friert. So hatte er es bestimmt.', 'Auf der dritten Diele links hört man ihn noch.', 'Sein Bett ist gemacht. Er hat es immer gemacht.'];
export function nachruf(f, hilfe = {}) {
  const h = hash(streu(f.n), f.t | 0), z = hilfe.datum ? `im ${hilfe.datum(f.t)} ` : '', wer = f.b ? `${f.n}, ${f.b},` : f.n, g = gegen(f.by), S = school(f.u, f.sc), k = f.kl || 0;
  const A = nimm([`${wer} fiel ${z}im Kampf gegen ${g}.`, `${wer} blieb ${z}auf dem Platz, im Kampf gegen ${g}.`, `${wer} kam ${z}nicht zurück. Er war auf ${g} getroffen.`, `${wer} stand ${z}zum letzten Mal in der Reihe. Es ging gegen ${g}.`], h);
  const B = k < 1 ? ['Besiegt hatte er niemanden. Weggelaufen ist er auch nie.', 'Er hat keinen Gegner gefällt und viele aufgehalten.'] : k < 2 ? ['Einen Gegner hatte er vorher besiegt.', 'Einer war vorher an ihm gescheitert.'] : [`Vorher hatte er ${zahlwort(k)} Gegner besiegt.`, `${gross(zahlwort(k))} Gegner waren vorher an ihm gescheitert.`, `${gross(zahlwort(k))} andere hatten es vorher versucht.`]; if (S) B.push(`Kaum einer beherrschte ${LEHRE[S.id]} wie er.`); if (f.gr > 2) B.push('Die Jungen haben von ihm gelernt, wie man stehen bleibt.');
  return `${A} ${nimm(B, h >>> 3)} ${(h >>> 6) % 3 === 0 && REST[f.u] ? REST[f.u] : nimm(ENDE, h >>> 8)}`;
}

// ---------- Walpurgis ----------
// Jeder Spruch hoechstens 130 Zeichen. Listen sind gleichwertige Fassungen; bei truppe und schule gehoeren die zwei Saetze zusammen: [was sie davon haelt, wann man sie nimmt]
export const WALPURGIS = {
  id: 'walpurgis', n: 'Walpurgis', kurz: 'Walpurgis', amt: 'Fechtmeisterin', titel: 'Walpurgis, Fechtmeisterin',
  d: 'Lehrt mit Schwert und Buckler. Ein Priester hat ihr die sieben Huten gezeigt. Seit dem zweiten Jahr zeigt sie ihm, was er vergessen hat.',
  steckbrief: [['Waffe', 'Schwert und Buckler. Den Buckler hält sie für den wichtigeren Teil.'], ['Gelernt bei', 'einem Priester, der sonntags predigte und werktags focht'], ['Kann nicht leiden', 'Leute, die mit dem Fuß aufstampfen, bevor sie zuschlagen'], ['Schätzt', 'Geduld, gefegte Böden und Leute, die nach einem Treffer „noch einmal“ sagen'], ['Redet', 'wenig. Es ist alles schon im Buch gemalt.']],
  geschichte: 'Das älteste Fechtbuch in deutschen Landen, das noch erhalten ist, zeigt einen Priester, seine Schüler und eine Frau: Walpurgis. Sie ficht darin mit Schwert und Buckler, und es sieht nicht aus, als hätte sie Mitleid. Um 1300 ist das Buch gemalt. Bei uns ist sie also früh dran.',

  gruss: {
    erst: ['Ich bin Walpurgis. Hier lernt man, wo vorn ist. Der Rest ist Übung.', 'Willkommen. Schuhe abklopfen, Mund zu, Augen auf. Mehr brauchst du heute nicht.', 'Ein neues Gesicht. Gut. Stell dich dorthin, wo du alles siehst und niemand dich trifft.'],
    wieder: ['Da bist du ja. Der Boden ist gefegt.', 'Wieder hier? Dann war es beim letzten Mal wohl nicht umsonst.', 'Komm herein. Wir haben ohne dich angefangen, aber noch nicht aufgehört.', 'Wen willst du heute sehen? Sie tun alle so, als wäre es ihnen gleich.', 'Schön, dass du kommst. Einer von denen da hebt sonst den Schild nicht.', 'Du kommst öfter als manche, die hier wohnen.', 'Setz dich nicht. Wer sitzt, lernt nur sitzen.', 'Ich habe die Pfähle erneuert. Frag nicht, wer das war. Er weiß es.'],
    kaserne: ['Aus der Kaserne? Dann zeig, wen du mitgebracht hast.', 'Erst ansehen, dann bezahlen. So kaufe ich auch Fisch.', 'Such in Ruhe aus. Umlernen geht, aber es kostet noch einmal.'],
    verloren: ['Ich habe davon gehört. Fangen wir bei den Füßen an.', 'Verloren? Dann weißt du jetzt, was du üben willst.'],
    abschied: ['Bis bald. Tür zu, es zieht.', 'Geh nur. Ich fege noch.', 'Übt weiter, wenn ich nicht hinsehe. Ich sehe es trotzdem.'],
  },

  // vier Schritte beim ersten Besuch; ziel = worauf gezeigt wird
  einfuehrung: [
    { ziel: 'blatt', t: 'Willkommen. Ich bin Walpurgis. Links wählst du, wen du sehen willst und welche Schule er ficht.' },
    { ziel: 'streifen', t: 'Das ist mein Fechtbuch, Bild für Bild. Zieh am Streifen, und der Kämpfer folgt dir, so langsam du willst.' },
    { ziel: 'zeichen', t: 'Oben die Lesezeichen. Im Schaukampf wird ehrlich verglichen, beim Selbstfechten ehrlich geschwitzt.' },
    { ziel: 'rolle', t: 'In deiner Partie führe ich die Stammrolle. Wer sich bewährt, bekommt dort einen Namen und lernt eine Schule.' },
  ],

  sperre: {
    rolle: ['Die Stammrolle führe ich nur in einer laufenden Partie. Hier draußen hat noch keiner einen Namen.'],
    meister: ['Das Meisterstück zeigt dir nur ein Meister. Ich mache ihn kurz dazu.'],
    handwerk: ['Der lernt keine Kampfschule. Er hat zu tun.'],
    schuetze: ['Der steht lieber weit weg. Sieh ihm in der Übung zu, dort ist er zu Hause.'],
    reiter: ['Zu Pferd kommt keiner die Leiter hoch. Versucht wurde es.'],
    leer: ['Im Augenblick kann hier keiner etwas lernen. Erst kämpfen, dann üben, dann reden wir.'],
  },

  lernen: {
    gut: [(n, g) => `${gross(n === 1 ? 'ein' : zahlwort(n))} Mann, ${g} Gold. ${n === 1 ? 'Er fängt' : 'Sie fangen'} an, sobald du wieder in der Burg bist.`, (n, g) => `${g} Gold, gut angelegt. ${n === 1 ? 'Er geht' : 'Sie gehen'} zur Kaserne, sobald du zurück bist.`],
    spaet: [n => (n === 1 ? 'Einer davon ist noch nicht so weit und bleibt stehen.' : `${gross(zahlwort(n))} davon sind noch nicht so weit und bleiben stehen.`)],
    nein: [w => `Daraus wird nichts: ${w}.`],
    fertig: ['Das sitzt. Jetzt nur noch nicht nachdenken.', 'Gelernt ist gelernt. Verlernen dauert länger, versucht haben es viele.', 'Fertig. Er kann es. Ob er es tut, siehst du im Feld.'],
    um: ['Umlernen? Gut. Aber er wird eine Woche lang beides gleichzeitig machen.', 'Eine Schule zur Zeit. Wer zwei hat, überlegt im falschen Augenblick.'],
  },

  truppe: {
    militia: ['Sie haben Gabeln und guten Willen. Mit zwanzig davon kann man arbeiten.', 'Billig und schnell da. Stell sie nie allein hin, sonst merken sie es.'],
    spearman: ['Ein Spieß kostet wenig und verdirbt jedem Reiter den Tag.', 'Unter dem Schild ist nur Stoff. Gib ihnen die Pferde, nicht die Schwertknechte.'],
    archer: ['Gegen Stoff ein Regen, gegen Platte ein Anklopfen.', 'Auf der Mauer gehören sie nach vorn, auf dem Feld nach hinten.'],
    xbowman: ['Der Bolzen fragt nicht, was die Rüstung gekostet hat.', 'Zwischen zwei Schüssen ist lange Pause. Stell für die Pause jemanden davor.'],
    pikeman: ['Er steht und hält. Für ein Tor gibt es nichts Besseres.', 'Klingen und Pfeile hält sein Kettenhemd auf. Bolzen und Kolben leider nicht.'],
    maceman: ['Eine Klinge rutscht an Platte ab. Ein Kolben hat dieses Problem nicht.', 'Schnell und hart, nur dünn angezogen. Lass ihn nicht im Pfeilregen stehen.'],
    swordsman: ['Eisen von oben bis unten. Pfeile klopfen an, Bolzen kommen herein.', 'Er ist langsam. Aber wenn er da ist, ist er da.'],
    knight: ['Zehn Zentner Meinung im Galopp. Gib ihm Platz zum Anlaufen.', 'Zwischen Spießen wird aus dem Reiter ein Fußgänger. Such ihm ein freies Feld.'],
    lightcav: ['Flink im Sattel, ein Speer im Flug und schon wieder weg. Fangen lässt er sich ungern.', 'Für Flanken, Verfolgung und Scharmützel. Im stehenden Gemenge zieht er gegen Eisen den Kürzeren.'],
    halberdier: ['Haken, Spitze, Beil an einem Schaft. Wer damit trifft, entscheidet die Frage.', 'Gegen Reiter wie gegen Fußvolk eine Wucht. Stell ihn dorthin, wo eine Reihe brechen muss.'],
    pavisier: ['Eine ganze Wand auf dem Rücken und der Bolzen davor. Weniger eilig, dafür kaum zu verdrängen.', 'Auf offenem Feld gegen andere Schützen. Hinter der Pavese spannt er in Ruhe.'],
    monk: ['Er betet vorher für dich und hinterher auch. Dazwischen hat er den Stab.', 'Dem Stab ist es gleich, ob einer Stoff trägt oder Platte. Er selbst trägt leider Stoff.'],
    ranger: ['Im Wald siehst du ihn nicht. Das ist der ganze Plan, und er ist gut.', 'Flink und genau, solange der andere kein Eisen trägt. Schießt er, sieht man ihn auch.'],
    javelin: ['Wirft kurz, aber kräftig. Reiter merken sich das.', 'Er muss nah heran. Wer dort stehen bleibt, hat den zweiten Teil nicht gelernt.'],
    axeman: ['Für Tore, Palisaden und alles, was einmal ein Baum war.', 'Im Handgemenge gut, an Holz unübertroffen. Halt ihn von Rittern fern.'],
    firebug: ['Er freut sich auf die Arbeit. Das macht mir Sorgen.', 'Je dichter sie stehen, desto wärmer wird es. Er selbst sollte Abstand halten.'],
    climber: ['Kommt über die Mauer, sperrt von innen auf und ist es nicht gewesen.', 'Auf offenem Feld verschenkt. An einer schlecht bewachten Mauer sein Gold wert.'],
    banner: ['Schlägt selten zu und entscheidet trotzdem.', 'Stell ihn mitten hinein. Zwei Fahnen am selben Fleck helfen nicht doppelt.'],
    medic: ['Er fragt nicht, wer angefangen hat. Er näht.', 'Nimm ihn mit, aber stell ihn nach hinten. Zurückschlagen ist nicht seine Stärke.'],
  },

  schule: {
    zinkenwand: ['Allein lacht man darüber. In der Reihe lacht keiner mehr.', 'Für viele Bauern Schulter an Schulter und gegen Reiter. Dabei müssen sie stehen bleiben.'],
    drescher: ['Keine Deckung, wenig Ordnung, viel Schwung.', 'Wenn die anderen dicht stehen: Jeder Schlag trifft zwei. Einstecken müssen sie dafür mehr.'],
    schildwall: ['Schild an Schild. Der Held ist immer der Nebenmann.', 'Gegen Pfeile und Reiter. Zum Hinterherlaufen ist er zu langsam.'],
    ausfall: ['Ein Schritt mehr, als der andere erwartet. Dann steht er schon im Spieß.', 'Zum Angreifen, gegen kürzere Waffen. Unter Beschuss die falsche Wahl.'],
    igel: ['Er tut nichts. Das tut er sehr gut.', 'Ins Tor und gegen Reiter. Zum Vorrücken nimm jemand anderen.'],
    gewalthaufen: ['Achtzehn Fuß Esche und kein Rückwärtsgang.', 'Um eine Reihe zu Fuß aufzudrücken. Kommen Reiter, wäre dir der Igel lieber.'],
    eisenknacker: ['Ein Schlag, eine Pause, ein nachdenklicher Gegner.', 'Gegen alles, was einzeln viel aushält. Er schlägt selten, aber es bleibt in Erinnerung.'],
    wirbelkolben: ['Links, rechts, links. Atmen kann er hinterher.', 'Gegen Leute, die wenig aushalten. Für Ritter nimm den Eisenknacker.'],
    schildhut: ['Geduld ist eine Waffe, die nicht rostet.', 'Zum Halten, auch unter Pfeilen. Er schlägt etwas schwächer zu, aber er steht länger.'],
    zornhau: ['Der Hau von oben. Jeder glaubt, er kann ihn.', 'Mitten in den Haufen damit. Vor Armbrüsten ist er ein dankbares Ziel.'],
    lanzenstoss: ['Alles für den ersten Augenblick.', 'Anreiten, durch, wenden. Wer damit stehen bleibt, hat das Pferd umsonst gefüttert.'],
    reiterschwert: ['Der Anritt ist vorbei, die Arbeit fängt an.', 'Wenn zum Anlaufen kein Platz ist und das Getümmel dauert.'],
    hetzritt: ['Vorbei, geworfen, umgedreht. Bis der andere schaut, ist er schon hinter ihm.', 'Wenn das Feld offen ist und die Flanken frei sind. Nie im Stoß stehen bleiben.'],
    wendestoss: ['Nimmt Schwung, stößt kurz zu und wendet sauber ab. Kein unnötiges Risiko.', 'Für wiederholte Anritte und enge Wendungen. Der Stoß schafft selbst wieder Luft.'],
    gassenbrecher: ['Das Eisen geht breit herum und macht Platz. Wer danebensteht, sollte aufpassen.', 'Gegen dichte Reihen zu Fuß. Räumt vorn auf, steckt dafür aber auch etwas mehr ein.'],
    rossreisser: ['Hakt sich fest und zieht den Reiter aus dem Gleichgewicht. Ruhig warten, dann ziehen.', 'Gegen Reiterei und zähe Gegner. Bricht den Takt, bevor der andere durchkommt.'],
    schildmauer: ['Hinter dem Brett hat es keine Eile. Jeder Bolzen sitzt, als wäre es Übung.', 'Im Schusswechsel gegen Bögen und Armbrüste. Der erste Schuss nach einer Pause sitzt fest.'],
    wechselspanner: ['Spannt, legt auf, schießt. Die Bewegung sitzt wie ein Uhrwerk hinter dem Schild.', 'Um Druck zu halten und Reihen auszudünnen. Schießt weiter und öfter als die Schildmauer.'],
    stillehut: ['Abwehren, verzeihen, zustoßen. Die Reihenfolge ist wichtig.', 'Gegen Hiebe von vorn das Beste, was ich lehre. Gegen Pfeile hilft es nicht.'],
    muehlrad: ['Eine Andacht mit erhöhtem Platzbedarf.', 'Wenn er umringt ist. Gegen einen Einzelnen ist das meiste davon Wind.'],
    schnellschuss: ['Viel Holz in der Luft. Etwas davon trifft.', 'Wenn der Feind rasch heran ist und wenig Eisen trägt. Der Schütze muss dafür näher hin.'],
    weitschuss: ['Ausatmen, loslassen und warten, bis es drüben jemand merkt.', 'Auf Türme und Mauern damit. Er schießt seltener, dafür weiter als alle anderen.'],
    setzschild: ['Er dreht dem Feind den Rücken zu, und das ist Absicht.', 'Gegen andere Schützen. Schießt keiner zurück, trägt er das Brett umsonst.'],
    guertelhaken: ['Spannt mit dem ganzen Rücken. Frag ihn abends nicht, wie es geht.', 'Gegen schwere Leute zu Fuß: Die sind langsam, und er ist es nicht mehr.'],
    pirsch: ['Er kann eine Stunde knien. Ich könnte das nicht mehr.', 'Für den ersten Schuss aus dem Versteck. Gönn ihm Pausen, dann wird jeder ein erster.'],
    laufschuss: ['Er steht nie dort, wo der Pfeil ankommt.', 'Zum Ärgern und Verschwinden. Er muss näher heran, und jeder Pfeil wiegt etwas weniger.'],
    anlauf: ['Drei Schritte, und der Speer weiß, wohin.', 'Weiter und härter, dafür seltener. Für den ersten Wurf, bevor es eng wird.'],
    doppelwurf: ['Zwei Speere, zwei Hände, ein Gedanke.', 'Beide zusammen bringen mehr als ein einzelner. Jeder für sich ist deutlich schwächer.'],
    zimmermann: ['Er sieht ein Tor und denkt an Brennholz.', 'Für Tore, Palisaden und Belagerungsgerät. Auch Leute trifft er hart, nur etwas seltener.'],
    baerenwut: ['Er wird nicht müde. Er wird wütend.', 'Für lange Kämpfe im Gedränge. Zieh ihn nicht zurück, wenn er blutet, da fängt er erst an.'],
    hoherbogen: ['Feuer sieht er am liebsten von weitem. Endlich ein Vernünftiger.', 'Wenn zwischen ihm und dem Feind Platz bleiben soll. Er wirft dafür etwas seltener.'],
    pechregen: ['Großer Topf, kurzer Weg. Stell dich nicht daneben.', 'Auf dichte Haufen. Er muss nah heran, also schick jemanden vor.'],
    nachtschatten: ['Er kommt, wenn du gerade woanders hinschaust.', 'Nie allein. Einer beschäftigt den Feind, der andere sticht zu.'],
    klingentanz: ['Er ficht, als wäre irgendwo Musik.', 'Mann gegen Mann und nah dran. Pfeilen kann er nicht davontanzen.'],
    sturmfahne: ['Wo die hingeht, gehen die anderen mit. Frag nicht, warum.', 'Zum Angreifen. Wer um sie steht, schlägt fester zu und ist etwas schwächer gedeckt als sonst.'],
    schirmfahne: ['Sie steht. Also stehen die anderen auch.', 'Zum Halten, am Tor und in der Bresche. Zum Stürmen nimm die andere.'],
    wundarzt: ['Einer nach dem anderen, und jeder ordentlich.', 'Für wenige, starke Leute. Er flickt gründlich, aber immer nur einen zur Zeit.'],
    kraeuterkunde: ['Der Tiegel riecht nach Sumpf und hilft trotzdem.', 'Für große Haufen mit vielen Kratzern. Er versorgt mehrere zugleich, jeden nur ein wenig.'],
  },

  // Urteil unter der Urkunde eines Schaukampfs
  kampf: {
    los: ['Auf mein Zeichen. Das war es.', 'Anfangen. Höflich, bitte.', 'Fechtet. Ich zähle.'],
    klar: ['Das war kein Kampf, das war eine Vorführung.', 'Deutlich. Da brauche ich nicht nachzuzählen.', 'So sieht es aus, wenn einer den Plan hat und der andere den Mut.', 'Schnell vorbei. Der Boden ist kaum schmutzig.', 'Klarer wird es nicht. Such ihm einen Besseren.'],
    knapp: ['Knapper geht es nicht. Morgen geht es andersherum aus.', 'Einer steht noch. Anpusten solltest du ihn nicht.', 'Gewonnen, ja. Aber noch so einen Sieg überlebt er nicht.', 'Das hing an einem Hieb. Frag die Hundert, bevor du daraus etwas lernst.'],
    sonst: ['Ehrlich gewonnen. Billig war es nicht.', 'Der Bessere hat gewonnen, und es hat ihn etwas gekostet.', 'Ordentlich gefochten. Beide haben etwas gelernt, einer davon mehr.', 'So geht es meistens aus: verdient und mit blauen Flecken.'],
    ueberraschung: ['Darauf hätte ich nicht gewettet. Gut, dass ich nicht wette.', 'Sieh an. Genau dafür ficht man es aus, statt nur darüber zu reden.', 'Das stand so nicht im Buch. Ich schreibe es an den Rand.', 'Der Schwächere hat gewonnen. Sag es nicht weiter, sonst werden sie alle frech.'],
    patt: ['Beide liegen. Sauber gearbeitet, auf beiden Seiten, leider.', 'Zwei Sieger, die keiner mehr feiern kann.', 'Keiner steht. Dann fegen wir eben.'],
    zeit: ['Sie stehen noch und sehen sich an. So verliert man keine Fehde und gewinnt auch keine.', 'Genug. Es wird dunkel, und keiner will anfangen.', 'Unentschieden. Beide haben gewartet, dass der andere einen Fehler macht.'],
    teurer: ['Gewonnen hat das Gold. Stell gleiche Preise ein, dann reden wir über das Können.', 'Wer mehr bezahlt, darf auch gewinnen. Beweisen tut es nichts.'],
    billiger: ['Weniger bezahlt und trotzdem gewonnen. Das ist die Sorte, die man sich merkt.', 'Der Schatzmeister wäre gerührt. So billig siegt man selten.'],
    teuerPatt: ['Ungleich bezahlt und trotzdem gleich geendet. Einer von beiden war zu teuer.'],
    mauerHaelt: ['Eine Mauer ist ein gutes Argument.', 'Oben ist oben. Das lernt man am besten von unten.', 'Gehalten. Von unten sieht eine Mauer eben höher aus als von oben.'],
    mauerFaellt: ['Oben angekommen. Merk dir das für deine eigene Mauer.', 'Die Mauer stand. Nur stand am Ende der Falsche darauf.', 'Genommen. Hinauf war schwer, oben bleiben wird nicht leichter.'],
    mauerKnapp: ['Einer hat die Mauer. Allein halten kann er sie nicht.', 'Um eine Handbreit. Auf einer Mauer ist das viel.'],
    hundertKlar: ['Hundertmal gefochten, fast immer dasselbe Ende. Das ist kein Glück mehr.', 'Das ist ein Urteil. Such dir einen anderen Gegner oder eine andere Schule.'],
    hundertOffen: ['Hundert Kämpfe und kein Urteil. Hier entscheidet der Tag, nicht die Truppe.', 'Ausgeglichen. Dann kommt es darauf an, wer besser geführt wird. Das wärst du.'],
    hundertSonst: ['Die Richtung ist klar, sicher ist es nicht.', 'Meistens der eine, manchmal der andere. Verlass dich darauf, aber nicht ganz.'],
  },

  // Selbst fechten. ansage, sieg und niederlage je Stufe; ruf = kurzer Zuruf im Gang
  duell: {
    ansage: {
      lehrling: ['Er holt weit aus. Sieh zu, warte und triff danach.', 'Ein Lehrling. Er vergisst das Atmen. Vergiss du es nicht.', 'Fang ruhig an. Drücken, treffen, zurück in die Hut.'],
      geselle: ['Der hat schon verloren und daraus gelernt. Jetzt lernst du.', 'Er täuscht gern an. Glaub nur der Klinge, nicht der Schulter.', 'Ein Geselle. Wer nur zuschlägt, verliert gegen ihn.'],
      walpurgis: ['Jetzt ich. Du darfst anfangen, es hilft nur nicht.', 'Komm. Ich bin alt genug, um auf deinen Fehler zu warten.', 'Buckler hoch. Ich sage dir hinterher, woran es lag.'],
    },
    ruf: {
      los: ['Fechtet!', 'Los.', 'Zeigt etwas.'],
      treffer: ['Treffer.', 'Sitzt.', 'So.', 'Der zählt.', 'Weiter.'],
      sass: ['Das saß.', 'Sauber in die Blöße.', 'Genau dahin.', 'Den spürt er morgen noch.'],
      doppelt: ['Nachgereist! Genau so.', 'Offen und getroffen.', 'Blöße gesehen, Blöße genutzt.'],
      abwehr: ['Sauber abgewehrt.', 'Gut gedeckt.', 'Dafür ist er da.'],
      versatz: ['Schöner Versatz!', 'Versetzt! Jetzt du.', 'Im richtigen Augenblick.', 'Er taumelt. Nach!'],
      kassiert: ['In die Hut!', 'Der war zu sehen.', 'Schild hoch!', 'Das zählt für ihn.', 'Nicht ärgern. Atmen.'],
      versetzt: ['Er hat versetzt. Deck dich!', 'Das hat er erwartet.'],
      frueh: ['Zu früh.'], spaet: ['Zu spät.'], fern: ['Zu weit weg.', 'Luft getroffen.', 'Näher heran.'], leer: ['Er schlägt ins Leere.', 'Gut ausgewichen.', 'Schritt zur rechten Zeit.'],
      finte: ['Schöne Finte.', 'Er hat es geglaubt.'], atem: ['Atem holen.', 'Du pfeifst. Steh still.', 'Luft! Dann erst schlagen.'], atemEr: ['Er ist außer Atem. Jetzt!', 'Ihm geht die Luft aus.'], bei: ['Wieder bei Atem.'],
      bruch: ['Deckung durchbrochen!', 'Der Arm war müde.'], rand: ['Hinter dir ist Schluss.', 'Nicht in die Ecke!'], bereit: ['Das Meisterstück ist frei.', 'Jetzt darfst du angeben.'], meister: ['Meisterstück!'],
    },
    sieg: {
      lehrling: ['Du behältst den Platz. Ich tue so, als hätte ich nichts anderes erwartet.', 'Gewonnen. Er war Lehrling. Du bist es jetzt ein bisschen weniger.', 'Gut. Nimm den Nächsten, bevor du dich daran gewöhnst.'],
      geselle: ['Den Gesellen geschlagen. Das ist Arbeit, kein Glück.', 'Er geht zum Brunnen und denkt nach. Das ist ein Kompliment.', 'Ordentlich. Und du hast dabei sogar geatmet.'],
      walpurgis: ['Gut. Noch einmal, und diesmal hole ich den anderen Buckler.', 'Du hast gewartet. Endlich wartet einmal jemand. Der Platz gehört dir.', 'Getroffen. Ich schreibe es ins Buch, aber klein.'],
    },
    niederlage: {
      lehrling: ['Der Platz gehört ihm. Der Boden ist gefegt, du liegst weich.', 'Er hat lange ausgeholt. Du hättest dabei einen Apfel essen können.', 'Verloren hat noch jeder hier. Auf der Stelle, auf der du liegst, lag ich auch.'],
      geselle: ['Er hat gewartet, du nicht. Mehr war es nicht.', 'Zu viele Hiebe, zu wenig Luft. Zwei schlagen, dann stehen.', 'Er wusste, was du vorhast. Du hast es ihm mit der Schulter gesagt.'],
      walpurgis: ['Das war gar nicht schlecht. Schlecht war es trotzdem.', 'Du bist weiter gekommen als der Priester am ersten Tag. Sag es ihm nicht.', 'Steh auf. Wir haben den ganzen Winter.'],
    },
    beide: ['Zwei auf einen Streich. Das steht in keinem Buch, nicht einmal in meinem.', 'Beide am Boden. Höflich seid ihr ja.'],
    zeit: ['Die Zeit ist um. Vorsichtig wart ihr beide, das muss man euch lassen.', 'Genug gelauert. Beim nächsten Mal darf auch jemand zuschlagen.'],
    auf: ['Aufgehört ist nicht verloren. Es ist nur auch nicht gewonnen.', 'Gut, Pause. Der Platz läuft nicht weg.'],
    unberuehrt: ['Nicht ein Treffer. Ich habe hingesehen, ich hätte es bemerkt.'],
    lob: ['Du siehst jetzt auf die Schulter und nicht mehr auf die Klinge. Gut.', 'Der Versatz kommt im richtigen Augenblick. Das kann man nicht kaufen.', 'Du atmest. Du glaubst nicht, wie viele das vergessen.', 'Schöne Hut. Aus der kann alles werden.', 'Nach dem Treffer gleich wieder in Deckung. So wird man alt.'],
    tadel: ['Du haust, bis du pfeifst. Drei Hiebe, dann stehen.', 'Der Schild ist nicht fürs Wappen da. Heb ihn.', 'Zu früh abgewehrt ist auch getroffen.', 'Du gehst immer zurück. Irgendwann kommt dort der Zaun.', 'Du schlägst, wo er war. Schlag, wo er sein wird.', 'Mut hast du genug. Leih dir etwas Geduld.'],
  },

  begriffe: [['Hut', 'Die Haltung, aus der man ficht. Jede Hut ist ein Angebot und eine Drohung zugleich.'], ['Zornhau', 'Der schräge Hieb von oben. So schlägt jeder, der zornig ist, nur nicht so gut.'], ['Versatz', 'Abwehr im letzten Augenblick, mit der Klinge statt mit Glück. Danach steht der andere offen.'], ['Blöße', 'Die Stelle, die gerade niemand deckt.'], ['Nachreisen', 'Dem anderen in die Blöße folgen, sobald sein Hieb vorbei ist.'], ['Finte', 'Ein Hieb, der es sich unterwegs anders überlegt.'], ['Vor und Nach', 'Wer im Vor ist, zwingt den anderen zu antworten. Im Nach ist man Gast.'], ['Buckler', 'Kleiner Faustschild. Deckt vor allem die Hand, und die braucht man noch.']],

  rolle: {
    leer: ['Noch hat sich keiner einen Namen gemacht. Das kommt mit dem ersten ernsten Kampf.'],
    veteran: ['Der weiß, wann er stehen bleibt. Das lernt man nicht am Pfahl.', 'Schick ihn nicht dauernd nach vorn. Namen wachsen langsam nach.', 'Er redet wenig vom Krieg. Daran erkennst du die Echten.', 'Gib ihm eine Schule. Für Leute wie ihn nehme ich weniger.'],
    meister: ['Dem bringe ich nichts mehr bei. Ich sehe nur noch zu.', 'Stell die Neulinge neben ihn. Den Rest besorgt das Zusehen.', 'Meister wird man nicht durch Gewinnen. Man wird es durch Wiederkommen.', 'Er grüßt vor jedem Kampf. Auch das ist eine Waffe.'],
    ohneSchule: ['Er ficht gut, nur ohne Handschrift. Das lässt sich ändern.', 'Der ist so weit. Such ihm eine Schule aus, bevor er sich selbst eine ausdenkt.'],
    gefallen: ['Ich kannte seinen Schritt auf den Dielen.', 'Lies den Namen laut. Dafür steht er da.', 'Er hat gut gefochten. Manchmal genügt das nicht.', 'Ich lösche hier nichts. Auf dieser Seite schon gar nicht.', 'Seine Kerben sind noch im dritten Pfahl.'],
    keineGefallenen: ['Kein Name auf dieser Seite. So darf es bleiben.'],
  },
  rang: ['Weiß, wo vorn ist. Mehr verlange ich am ersten Tag nicht.', 'Hat einmal gezittert und ist stehen geblieben. Jetzt kann ich ihn brauchen.', 'Den rufst du beim Namen. Er kommt dann auch.', 'Der zeigt dir sein Meisterstück. Tritt einen Schritt zurück.'],
};

// Holt eine Fassung: spruch('duell.sieg.geselle', 3), spruch('lernen.gut', 0, 8, 224). n beliebige ganze Zahl; unbekannter Anlass → ''
export function spruch(anlass, n = 0, ...a) { let q = WALPURGIS; for (const k of anlass.split('.')) q = q?.[k]; if (Array.isArray(q)) q = nimm(q, n | 0); if (typeof q === 'function') q = q(...a); return typeof q === 'string' ? q : ''; }
// Anlass zum Ausgang eines Schaukampfs. lage = probe() oder R.lage. o = { ort: 'boden' | 'mauer', gold: [a, b] Gesamtpreis je Seite, favorit: 'a' | 'b' wen man vorn gesehen haette }
export function kampfArt(lage, o = {}) {
  const q = s => { const i = s === 'a' ? 0 : 1, L = lage[s]; return lage.rest ? lage.rest[i] : L?.hp0 ? L.hp / L.hp0 * 100 : 0; }, s = lage.sieger, [ga, gb] = o.gold || [1, 1], teuer = Math.max(ga, gb) / Math.max(1e-6, Math.min(ga, gb)) > 1.2;
  if (s !== 'a' && s !== 'b') return teuer ? 'teuerPatt' : q('a') > 0 && q('b') > 0 ? 'zeit' : 'patt'; const r = q(s); if (teuer) return (s === 'a' ? ga : gb) > (s === 'a' ? gb : ga) ? 'teurer' : 'billiger'; if (o.favorit && o.favorit !== s) return 'ueberraschung'; if (o.ort === 'mauer') return r < 15 ? 'mauerKnapp' : s === 'b' ? 'mauerHaelt' : 'mauerFaellt'; return r > 50 ? 'klar' : r < 15 ? 'knapp' : 'sonst';
}
export const urteil = (lage, o = {}) => spruch('kampf.' + kampfArt(lage, o), o.n);
export function hundertUrteil(st, n = 0) { const g = Math.max(1, st.n), v = Math.max(st.a, st.b) / g; return spruch(v >= 0.8 ? 'kampf.hundertKlar' : Math.abs(st.a - st.b) / g <= 0.2 ? 'kampf.hundertOffen' : 'kampf.hundertSonst', n); }
// Ausgang eines Zweikampfs: sieger wie in drill-duell.js ('ich' | 'er' | sonst keiner), stufe = 'lehrling' | 'geselle' | 'walpurgis', grund = 'tot' | 'zeit', treffer = kassierte Treffer
export const ausgang = (sieger, stufe = 'geselle', n = 0, { grund = '', treffer = 1 } = {}) => (sieger === 'ich' ? (treffer ? spruch('duell.sieg.' + stufe, n) : spruch('duell.unberuehrt', n)) : sieger === 'er' ? spruch('duell.niederlage.' + stufe, n) : spruch(grund === 'zeit' ? 'duell.zeit' : 'duell.beide', n));
// Zuruf zu einem Ereignis aus Duell.schritt() → { k: Anlass, t: Text } oder null, wenn sie schweigt
export function zuruf(e, n = 0) {
  const ich = e.wer === 'ich', k = { los: 'los', treffer: ich ? (e.doppelt ? 'doppelt' : e.wuchtig || e.konter ? 'sass' : 'treffer') : 'kassiert', abwehr: ich ? 'abwehr' : '', versatz: ich ? 'versatz' : 'versetzt', daneben: ich ? (e.grund === 'fern' ? 'fern' : '') : e.grund === 'ausgewichen' ? 'leer' : '', taumel: !ich && e.grund === 'deckung' ? 'bruch' : '', finte: ich ? 'finte' : '', ausser_atem: ich ? 'atem' : 'atemEr', bei_atem: ich ? 'bei' : '', meisterstueck: ich ? 'meister' : '', lust_voll: ich ? 'bereit' : '', rand: ich ? 'rand' : '' }[e.k]; return k ? { k, t: spruch('duell.ruf.' + k, n) } : null;
}

// ---------- Bewegungen ----------
// Kennungen wie Regie.moves(). d = ein Satz dazu; je = andere Worte fuer einzelne Truppen
export const BEWEGUNGEN = {
  steh: { n: 'Stehen', d: 'So steht er, wenn nichts los ist. Die meiste Zeit im Krieg ist nichts los.', je: { knight: ['Stehen', 'Der Ritter sitzt, das Pferd steht. Beide halten das für gerecht verteilt.'] } },
  hut: { n: 'Hut', d: 'Die Haltung, aus der alles kommt: der Hieb, die Abwehr und notfalls der Rückzug.' },
  geh: { n: 'Gehen', d: 'So kommt er an und hat noch Luft.', je: { knight: ['Traben', 'Schnell genug, um anzukommen, langsam genug, um dabei auszusehen.'] } },
  renn: { n: 'Rennen', d: 'Alles, was er trägt, rennt mit. Man hört es auch.', je: { knight: ['Anreiten', 'Der Schwung zählt mit. Darum braucht er vorher Platz.'] } },
  schuss: { n: 'Schießen', d: 'Ziehen, zielen, loslassen. Schwer ist nur das Zweite.', je: { xbowman: ['Schießen', 'Einmal abdrücken, lange spannen. Im Spannen zeigt sich der Könner.'], javelin: ['Werfen', 'Der Arm wirft den Speer, die Hüfte wirft den Arm.'], firebug: ['Werfen', 'Anzünden, ausholen, loslassen. Bitte genau in dieser Reihenfolge.'] } },
  werk: { n: 'Arbeiten', d: 'Kein Kämpfer, aber ohne ihn kämpft keiner lange.', je: { ladder: ['Leiter tragen', 'Die Leiter ist lang, der Weg auch. Hinaufsteigen dürfen dann andere.'], engineer: ['Hämmern', 'Erst messen, dann hämmern. Dann stehen drei Leute herum und nicken.'], sapper: ['Graben', 'Nach unten, nach vorn und möglichst nicht darüber reden.'], medic: ['Versorgen', 'Ruhige Hand, wenig Worte. Der andere sagt ohnehin genug.'] } },
  hieb: { n: 'Angreifen', d: 'Der erste Angriff. Achte auf die Füße, sie fangen immer zuerst an.' },
  hieb2: { n: 'Zweiter Angriff', d: 'Kommt von der anderen Seite oder aus der anderen Höhe. Jeder dritte Angriff ist so einer.' },
  meister: { n: 'Meisterstück', d: 'Das zeigt nur ein Meister. Wer es kommen sieht, sollte es sich merken.' },
  abwehr: { n: 'Abwehren', d: 'Der Hieb geht ins Leere oder ins Holz. Beides ist besser als in den Mann.' },
  treffer: { n: 'Getroffen werden', d: 'Gehört dazu. Wer dabei stehen bleibt, hat schon etwas gelernt.' },
  klettern: { n: 'Klettern', d: 'Die Leiter hinauf, eine Hand für die Sprosse, ein Gedanke für den, der oben wartet.', je: { climber: ['Klettern', 'Mit dem Wurfhaken, ganz ohne Leiter. Die Mauer weiß noch nichts davon.'] } },
  gruss: { n: 'Grüßen', d: 'Vor dem Kampf wird gegrüßt. So viel Zeit ist immer.' },
  jubel: { n: 'Jubeln', d: 'Kurz und kräftig. Danach muss jemand aufräumen.' },
  fall: { n: 'Fallen', d: 'Hier steht er danach wieder auf. Im Feld leider nicht.' },
};
export function bewegung(id, t = '') { const B = BEWEGUNGEN[id]; if (!B) return { n: '', d: '' }; const J = B.je?.[t]; return J ? { n: J[0], d: J[1] } : { n: B.n, d: B.d }; }

// ---------- Handbuch: drei Kapitel im Format von GUIDE (texts.js). Zahlen kommen aus drill.js ----------
const pz = f => `${Math.round(Math.abs(f - 1) * 100)} %`, sekunden = Math.round(XP.practiceMax / XP.practice / 100) * 10, uebungsZeit = sekunden >= 120 ? `${Math.round(sekunden / 60)} Minuten` : `${sekunden} Sekunden`, FG = Object.values(FEE), M = GRADES[3];
export const HANDBUCH = [
  { id: 'fechtboden', n: 'Der Fechtboden', icon: 'attack', see: ['barracks', 'swordsman', 'spearman', 'archer'], txt: [
    'Auf dem Fechtboden siehst du deine Truppen aus der Nähe. Jede Bewegung lässt sich einzeln auslösen, anhalten und Bild für Bild durchgehen.',
    'Zu den Kampftruppen gibt es je zwei Kampfschulen, eine ruhige und eine stürmische. Stell beide nebeneinander, dann siehst du den Unterschied besser, als ihn jemand erklären kann.',
    FREI.kampf && 'Im Schaukampf treten zwei Seiten gegeneinander an, auf offenem Boden oder an der Mauer, auf Wunsch zum gleichen Preis. Danach steht auf der Urkunde, warum es so ausging. Ein Kampf kann Zufall sein, hundert sind ein Urteil.',
    FREI.duell && 'Beim Selbstfechten führst du einen einzelnen Kämpfer. Jeder Hieb kostet Atem, Stillstehen bringt ihn zurück. Wer erst im letzten Augenblick abwehrt, versetzt den Hieb: Der Gegner taumelt, und dein nächster Treffer zählt doppelt.',
    `Den Unterricht hält Walpurgis. Sie ficht mit Schwert und Buckler, redet wenig und fegt selbst.${FREI.rolle ? ' In einer laufenden Partie führt sie auch die Stammrolle mit allen, die sich einen Namen gemacht haben.' : ''}` ].filter(Boolean) },
  { id: 'raenge', n: 'Ränge und Veteranen', icon: 'star', see: ['barracks'], txt: [
    `Truppen werden durch Kämpfen besser. Vier Ränge gibt es: ${GRADES[0].n}, ${GRADES[1].n}, ${GRADES[2].n} und ${M.n}. Ein ${M.n} richtet ${pz(M.atk)} mehr Schaden an und steckt ${pz(M.def)} weniger ein.`,
    'Erfahrung bringt jeder Schaden an bewaffneten Gegnern, starke Gegner bringen mehr. Auch wer einsteckt und stehen bleibt, lernt daraus.',
    `Für den ersten Rang genügt die Waffenübung: Wer ohne Auftrag nahe der Kaserne steht, übt von selbst und ist nach rund ${uebungsZeit} erprobt. Wer Stellung hält, übt nicht.`,
    'Man sieht es ihnen an: Erprobte tragen ein helles Tuchband am Arm, Veteranen eine Feder am Kopf, Meister Gold am Kragen und einen weißen Federbusch.',
    `Veteranen bekommen einen Namen, Meister dazu einen Beinamen nach ihren Taten.${FREI.rolle ? ' Was sie erleben, kommt ins Buch. Fällt einer, bleibt sein Name in der Stammrolle stehen.' : ''}` ] },
  FREI.partie && { id: 'kampfschulen', n: 'Kampfschulen', icon: 'guild', see: ['barracks', 'spearman', 'swordsman', 'maceman', 'archer', 'xbowman', 'knight'], txt: [
    `Zu ${Object.keys(SCHOOLS).length} Truppen gibt es je zwei Kampfschulen, eine ruhige und eine stürmische. Keine ist einfach besser als die andere. Was sie kann und was sie kostet, steht auf ihrer Karte.`,
    `Lernen darf, wer mindestens erprobt ist. Der Unterricht findet an der Kaserne statt, dauert ${DRILL.time / 10} Sekunden und kostet je nach Truppe ${Math.min(...FG)} bis ${Math.max(...FG)} Gold je Mann. Veteranen zahlen ${pz(DRILL.rebate[2])} weniger, Meister ${pz(DRILL.rebate[3])}, und beide sind schneller fertig. Stehen Feinde vor der Tür, fällt der Unterricht aus.`,
    'Die ruhige Schule ist meist zum Halten gedacht, die stürmische zum Angreifen. Die Spießknechte im Tor lernen also den Schildwall, und wer hinausgeht, lernt den Langen Ausfall. Umlernen ist erlaubt, das Lehrgeld wird dann noch einmal fällig.',
    `Wer Meister wird, beherrscht das Meisterstück seiner Schule: einen besonderen Angriff, der von selbst kommt, oder eine Gabe, die dauernd wirkt. Ohne Schule kein Meisterstück, also warte mit dem Unterricht nicht zu lange.` ] },
].filter(Boolean);
