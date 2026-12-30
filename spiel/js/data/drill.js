// Fechtboden: Erfahrung, Raenge und Kampfschulen. Alle Zahlen stehen hier; Simulation (js/sim/drill.js), Fechtboden und Hinweise lesen dieselben Werte.
// Texte, Namen und kleine Geschichten: js/data/drill-texte.js. Bewegungen der Schulen: js/render/figures/stile*.js.
import { UNITS } from './units.js';

// ---------- Raenge ----------
// xp = noetige Erfahrung, atk = Faktor auf den ausgeteilten, def = Faktor auf den erlittenen Schaden
export const GRADES = [
  { n: 'Neuling', xp: 0, atk: 1, def: 1, d: 'Weiß, wo vorn ist. Meistens.' },
  { n: 'Erprobt', xp: 24, atk: 1.03, def: 0.98, d: 'Hat gekämpft und kann davon erzählen. Darf eine Schule lernen.' },
  { n: 'Veteran', xp: 100, atk: 1.055, def: 0.965, d: 'Hat sich einen Namen gemacht und trägt ein Abzeichen.' },
  { n: 'Meister', xp: 240, atk: 1.08, def: 0.95, d: 'Beherrscht das Meisterstück seiner Schule. Die Jungen räumen ihm den Platz am Feuer.' },
];
// Erfahrung fuer einen besiegten Gegner, verteilt nach Anteil am Schaden. Unbewaffnete bringen nichts ein
export const XP = { base: 8, hp: 1 / 12, dmg: 1 / 3, engine: 26, taken: 6, practice: 1 / 150, practiceMax: 24 }; // taken: fuer das Ueberstehen der eigenen Lebenskraft an Schaden · practice: je Takt Waffenuebung bei der Kaserne, bis zum ersten Rang
const wert = d => (d.engine ? XP.engine : XP.base + d.hp * XP.hp + Math.max(d.dmg || 0, (d.rdmg || 0) / 2.5) * XP.dmg);
export const XPV = Object.fromEntries(Object.entries(UNITS).map(([t, d]) => [t, Math.round(wert(d) * 10) / 10]));

// ---------- Ausbildung ----------
export const DRILL = {
  open: false,          // erst wenn der Spieler ausbilden kann, tun es auch die Burgherren der KI
  time: 220,            // Takte Unterricht je Mann (22 s)
  near: 9,              // so nah an der Kaserne wird geuebt (Kacheln)
  foe: 15,              // so nah duerfen keine Feinde sein
  practice: 6,          // so viele Neulinge ueben hoechstens gleichzeitig von selbst je Kaserne
  show: 6,              // so viele Erprobte ueben daneben hoechstens mit, zum Zeigen
  rebate: [1, 1, 0.8, 0.6], // Nachlass je Rang: wer etwas kann, lernt billiger und schneller
  again: 2,             // Umlernen kostet so viel mal das Lehrgeld
  keep: 150,            // so viel Gold laesst die Hausschule in der Kasse
};
// Lehrgeld in Gold je Mann
export const FEE = { militia: 4, spearman: 8, archer: 10, xbowman: 18, pikeman: 20, maceman: 18, swordsman: 28, knight: 45, lightcav: 28, halberdier: 26, pavisier: 22, monk: 24, ranger: 30, javelin: 24, axeman: 32, firebug: 30, climber: 34, banner: 40, medic: 30 };

// ---------- Kampfschulen: je Truppe zwei ----------
// k    Faktoren auf die Werte aus units.js (dmg, cd, spd, rdmg, rcd, bdmg, vsMount, charge)      p  Zuschlaege in Kacheln (rng, reach)
// z    Zuege: parry   Wahrscheinlichkeit, einen Hieb von vorn abzuwehren (es bleibt ein Siebtel)
//             taken   Faktor auf Nahkampfschaden              arrow   Faktor auf Treffer durch Geschosse
//             wall    Minderung je Nebenmann derselben Schule (hoechstens drei)
//             brace   Faktor gegen Reiter, wenn man steht; der Anritt verpufft
//             sweep   [weitere Getroffene, Faktor, 1 = rundum]    stagger  Takte, die der Getroffene aus dem Tritt kommt
//             push    Kacheln, die der Getroffene zurueckweicht   fury     Zuschlag bei schwindender Lebenskraft (voll bei 0)
//             flank   Faktor gegen Gegner, die mit jemand anderem kaempfen      aimed  Faktor fuer den ersten Schuss nach einer Pause
//             pavise  Faktor auf Geschosse beim Nachladen      wood    Faktor gegen Geraet, Tore und Holz
//             twin    Faktor je Geschoss, wenn zwei zugleich fliegen     burst  Faktor auf den Umkreis von Brandtoepfen
//             aura, heals  ersetzen die Werte aus units.js
// blow Takte bis zum Aufprall je Angriff (0,1 s), muss zu den Bewegungen passen: tests/drill.mjs prueft das
// feat Meisterstueck ab Rang Meister: jede = jeder n-te Angriff, nach = 'parry' (unmittelbar nach einer Abwehr), f = Faktor, z = Zuege nur fuer diesen Angriff, immer = wirkt dauernd
export const SCHOOLS = {
  militia: [
    { id: 'zinkenwand', n: 'Zinkenwand', art: 'ruhig', d: 'Gabeln runter, Schulter an Schulter. Allein sieht es albern aus, zu zwanzig nicht mehr.', k: { dmg: 0.95 }, z: { wall: 0.05, brace: 1.6 }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Aufspießen', d: 'Jeder vierte Stoß geht mit dem ganzen Gewicht nach vorn und schiebt den Gegner zurück.', jede: 4, f: 1.4, z: { push: 0.5 } } },
    { id: 'drescher', n: 'Drescher', art: 'wild', d: 'Wie auf der Tenne, nur dass das Korn hier zurückschlägt.', k: { dmg: 1.2, cd: 1.15 }, z: { sweep: [1, 0.3], taken: 1.1 }, blow: { hew: 5, hew2: 5, feat: 6 }, feat: { n: 'Ernteschlag', d: 'Jeder vierte Schlag fegt alle weg, die vor ihm stehen.', jede: 4, f: 1.2, z: { sweep: [3, 0.8], stagger: 4 } } },
  ],
  spearman: [
    { id: 'schildwall', n: 'Schildwall', art: 'ruhig', d: 'Schild an Schild, der Spieß kommt oben drüber. Hinten ist es am gemütlichsten.', k: { dmg: 0.94, spd: 0.93 }, z: { wall: 0.06, arrow: 0.68, brace: 1.35 }, blow: { hew: 3, hew2: 4, feat: 4 }, feat: { n: 'Riegel', d: 'Jeder vierte Stoß stemmt den Gegner einen Schritt zurück.', jede: 4, f: 1.35, z: { push: 0.6, stagger: 3 } } },
    { id: 'ausfall', n: 'Langer Ausfall', art: 'wild', d: 'Ein Schritt mehr als erwartet. Der Rest ist Länge.', k: { dmg: 1.25 }, p: { reach: 0.45 }, z: { taken: 1.08, arrow: 1.1 }, blow: { hew: 4, hew2: 5, feat: 4 }, feat: { n: 'Doppelstoß', d: 'Jeder vierte Angriff sind zwei Stöße in einem Atemzug.', jede: 4, f: 1.8 } },
  ],
  pikeman: [
    { id: 'igel', n: 'Igel', art: 'ruhig', d: 'Schaft in den Boden, Spitze auf Brusthöhe des Pferdes. Dann heißt es warten.', k: { spd: 0.92, dmg: 0.94, vsMount: 1.15 }, z: { taken: 0.86, brace: 1.45 }, blow: { hew: 4, hew2: 5, feat: 5 }, feat: { n: 'Spießgasse', d: 'Jeder dritte Stoß trifft auch den, der dahinter steht.', jede: 3, f: 1.15, z: { sweep: [2, 0.8] } } },
    { id: 'gewalthaufen', n: 'Gewalthaufen', art: 'wild', d: 'Achtzehn Fuß Esche und der feste Vorsatz, geradeaus zu gehen.', k: { spd: 1.14, dmg: 1.12, vsMount: 0.85 }, z: { push: 0.3, taken: 1.06 }, blow: { hew: 4, hew2: 4, feat: 5 }, feat: { n: 'Durchbruch', d: 'Jeder vierte Stoß wirft den Gegner weit zurück und nimmt ihm den Takt.', jede: 4, f: 1.4, z: { push: 0.9, stagger: 5 } } },
  ],
  maceman: [
    { id: 'eisenknacker', n: 'Eisenknacker', art: 'ruhig', d: 'Ausholen, warten, zuschlagen. Ein Schlag, eine Beule, selten zwei.', k: { dmg: 1.32, cd: 1.27 }, z: { stagger: 4 }, blow: { hew: 5, hew2: 6, feat: 7 }, feat: { n: 'Glockenschlag', d: 'Jeder dritte Schlag dröhnt im Helm: Der Gegner steht einen Moment still.', jede: 3, f: 1.3, z: { stagger: 12 } } },
    { id: 'wirbelkolben', n: 'Wirbelkolben', art: 'wild', d: 'Links, rechts, links. Wer mitzählt, hat schon verloren.', k: { dmg: 0.82, cd: 0.72 }, z: { parry: 0.08 }, blow: { hew: 3, hew2: 3, feat: 5 }, feat: { n: 'Trommelwirbel', d: 'Jeder vierte Angriff sind drei Schläge hintereinander.', jede: 4, f: 2.1 } },
  ],
  swordsman: [
    { id: 'schildhut', n: 'Schildhut', art: 'ruhig', d: 'Bleibt hinter dem Schild, bis der andere einen Fehler macht. Macht der andere immer.', k: { dmg: 0.96, cd: 1.03 }, z: { parry: 0.28, arrow: 0.62 }, blow: { hew: 3, hew2: 5, feat: 4 }, feat: { n: 'Nachstich', d: 'Auf jede Abwehr folgt sofort ein Stich in die Lücke.', nach: 'parry', f: 1.35 } },
    { id: 'zornhau', n: 'Zornhau', art: 'wild', d: 'Von der Schulter durch bis zum Knie. Der Schild ist hauptsächlich fürs Wappen da.', k: { dmg: 1.13 }, z: { sweep: [1, 0.24], taken: 1.1, arrow: 1.04 }, blow: { hew: 3, hew2: 4, feat: 6 }, feat: { n: 'Drehhau', d: 'Jeder vierte Hieb geht einmal ganz herum und trifft alle ringsum.', jede: 4, f: 1, z: { sweep: [6, 0.9, 1] } } },
  ],
  knight: [
    { id: 'lanzenstoss', n: 'Lanzenstoß', art: 'wild', d: 'Anlauf ist alles. Danach muss man eben noch einmal wenden.', k: { charge: 1.9, dmg: 0.95 }, z: { push: 0.5 }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Speerbrecher', d: 'Der Anritt fährt durch und trifft auch die beiden dahinter.', jede: 1, anritt: 1, f: 1.15, z: { sweep: [2, 0.7], push: 0.9 } } },
    { id: 'reiterschwert', n: 'Reiterschwert', art: 'ruhig', d: 'Bleibt mitten im Getümmel und arbeitet sich von oben nach unten vor.', k: { cd: 0.92, charge: 0.6, dmg: 1.02 }, z: { parry: 0.1, sweep: [1, 0.12] }, blow: { hew: 4, hew2: 4, feat: 5 }, feat: { n: 'Kreuzhieb', d: 'Jeder vierte Angriff geht nach links und nach rechts.', jede: 4, f: 1.25, z: { sweep: [3, 0.9, 1] } } },
  ],
  lightcav: [
    { id: 'hetzritt', n: 'Hetzritt', art: 'wild', d: 'Vorbei, geworfen, umgedreht. Wer stillsteht, wird umritten.', k: { spd: 1.06, dmg: 1.1 }, z: { flank: 1.3 }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Kehrwurf', d: 'Jeder dritte Angriff nutzt die Lücke in der Rüstung aus der Wendung.', jede: 3, f: 1.3, z: { pierce: 0.4 } } },
    { id: 'wendestoss', n: 'Wendestoß', art: 'ruhig', d: 'Anreiten, stoßen, sauber abwenden. Der Gegner schaut in den Staub.', k: { charge: 1.25, cd: 0.94 }, z: { parry: 0.12, push: 0.4 }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Kehrstoß', d: 'Jeder dritte Stoß wirft den Gegner aus dem Schritt und schafft Raum.', jede: 3, f: 1.35, z: { push: 0.8, stagger: 4 } } },
  ],
  halberdier: [
    { id: 'gassenbrecher', n: 'Gassenbrecher', art: 'wild', d: 'Beil, Haken, Schwung. Vor ihm macht die gegnerische Reihe freiwillig Platz.', k: { dmg: 1.14 }, z: { sweep: [1, 0.35], push: 0.4, taken: 1.06 }, blow: { hew: 5, hew2: 5, feat: 6 }, feat: { n: 'Gassenhau', d: 'Jeder vierte Hieb reißt eine breite Lücke und drängt alle davor zurück.', jede: 4, f: 1.25, z: { sweep: [3, 0.8], push: 0.7 } } },
    { id: 'rossreisser', n: 'Rossreißer', art: 'ruhig', d: 'Ruhig warten, einhaken, reißen. Pferd und Mann finden danach den Boden.', k: { vsMount: 1.3, cd: 0.95 }, z: { brace: 1.35, stagger: 4, parry: 0.14 }, blow: { hew: 5, hew2: 5, feat: 5 }, feat: { n: 'Reiterhaken', d: 'Jeder dritte Stoß hakt ein, nimmt den Takt und bricht durch Eisen.', jede: 3, f: 1.35, z: { stagger: 8, pierce: 0.45 } } },
  ],
  pavisier: [
    { id: 'schildmauer', n: 'Schildmauer', art: 'ruhig', d: 'Hinter der hohen Pavese sitzt jeder Bolzen, als wäre es Schießstand.', k: { rdmg: 1.08 }, z: { arrow: 0.72, aimed: 1.5 }, blow: { shoot: 1, feat: 1 }, feat: { n: 'Standbolzen', d: 'Jeder dritte Bolzen sucht die Naht im Harnisch und stößt zurück.', jede: 3, f: 1.2, z: { pierce: 0.5, push: 0.35 } } },
    { id: 'wechselspanner', n: 'Wechselspanner', art: 'wild', d: 'Ein Griff, ein Klick, der nächste Bolzen liegt schon auf der Säule.', k: { rcd: 0.82 }, p: { rng: 1 }, z: {}, blow: { shoot: 1, feat: 1 }, feat: { n: 'Durchschuss', d: 'Jeder dritte Bolzen schlägt auch noch in den Mann dahinter ein.', jede: 3, f: 1.15, z: { through: 0.7 } } },
  ],
  monk: [
    { id: 'stillehut', n: 'Stille Hut', art: 'ruhig', d: 'Wehrt ab, nickt freundlich und stößt dann zu. Alles sehr andächtig.', k: { dmg: 0.92 }, z: { parry: 0.3, taken: 0.95 }, blow: { hew: 3, hew2: 4, feat: 3 }, feat: { n: 'Sanfter Hinweis', d: 'Nach jeder Abwehr trifft das andere Stabende.', nach: 'parry', f: 1.5, z: { stagger: 4 } } },
    { id: 'muehlrad', n: 'Mühlrad', art: 'wild', d: 'Der Stab kreist, die Kutte auch. Bitte Abstand halten.', k: { cd: 1.1, dmg: 1.02 }, z: { sweep: [2, 0.25], taken: 1.06 }, blow: { hew: 5, hew2: 5, feat: 6 }, feat: { n: 'Großes Amen', d: 'Jeder vierte Schlag räumt den ganzen Kreis ab.', jede: 4, f: 1.2, z: { sweep: [6, 0.9, 1], stagger: 5 } } },
  ],
  archer: [
    { id: 'schnellschuss', n: 'Schnellschuss', art: 'wild', d: 'Drei Pfeile in der Hand, der erste ist schon unterwegs. Gezielt wird grob.', k: { rcd: 0.7, rdmg: 0.9 }, p: { rng: -1.5 }, z: {}, blow: { shoot: 1, feat: 1 }, feat: { n: 'Pfeilregen', d: 'Jeder vierte Schuss sind zwei Pfeile auf einmal.', jede: 4, f: 1, z: { twin: 0.85 } } },
    { id: 'weitschuss', n: 'Weitschuss', art: 'ruhig', d: 'Zieht bis ans Ohr, atmet aus und trifft jemanden, der sich sicher fühlte.', k: { rcd: 1.1, rdmg: 1.18 }, p: { rng: 3 }, z: { aimed: 1.6 }, blow: { shoot: 1, feat: 1 }, feat: { n: 'Kernschuss', d: 'Jeder dritte Pfeil findet die Lücke in der Rüstung.', jede: 3, f: 1.15, z: { pierce: 0.55 } } },
  ],
  xbowman: [
    { id: 'setzschild', n: 'Setzschild', art: 'ruhig', d: 'Schießt, dreht dem Feind den Rücken zu und spannt in aller Ruhe. Auf dem Rücken hängt ein Brett.', k: { rcd: 1.04, spd: 0.9 }, z: { pavise: 0.4 }, blow: { shoot: 1, feat: 1 }, feat: { n: 'Ruhige Hand', d: 'Der erste Bolzen nach einer Pause sitzt besonders fest.', immer: 1, z: { aimed: 1.6 } } },
    { id: 'guertelhaken', n: 'Gürtelhaken', art: 'wild', d: 'Haken einhängen, aufstehen, fertig. Der Rücken meldet sich später.', k: { rcd: 0.76, rdmg: 0.96 }, p: { rng: -1 }, z: {}, blow: { shoot: 1, feat: 1 }, feat: { n: 'Durchschuss', d: 'Jeder dritte Bolzen geht auch noch durch den Zweiten.', jede: 3, f: 1.1, z: { through: 0.7 } } },
  ],
  ranger: [
    { id: 'pirsch', n: 'Pirsch', art: 'ruhig', d: 'Kniet im Laub und wartet, bis das Wild Rüstung trägt.', k: { rcd: 1.05, rdmg: 1.05 }, p: { rng: 1 }, z: { aimed: 1.75, arrow: 0.85 }, blow: { shoot: 1, feat: 1 }, feat: { n: 'Blattschuss', d: 'Jeder dritte Pfeil trifft doppelt so hart.', jede: 3, f: 1.9 } },
    { id: 'laufschuss', n: 'Laufschuss', art: 'wild', d: 'Steht nie lange genug still, um ein Ziel zu sein.', k: { rcd: 0.95, rdmg: 0.92, spd: 1.12 }, p: { rng: -2 }, z: { arrow: 0.8 }, blow: { shoot: 1, feat: 1 }, feat: { n: 'Doppelsehne', d: 'Jeder dritte Schuss sind zwei Pfeile auf einmal.', jede: 3, f: 1, z: { twin: 0.8 } } },
  ],
  javelin: [
    { id: 'anlauf', n: 'Anlauf', art: 'wild', d: 'Drei Schritte, ein Wurf, ein sehr überraschtes Gesicht.', k: { rdmg: 1.41, rcd: 1.24 }, p: { rng: 1.5 }, z: { push: 0.35 }, blow: { throw: 5, hew: 3, hew2: 3, feat: 5 }, feat: { n: 'Durchwurf', d: 'Jeder dritte Speer durchbohrt zwei hintereinander.', jede: 3, f: 1.2, z: { through: 0.8 } } },
    { id: 'doppelwurf', n: 'Doppelwurf', art: 'ruhig', d: 'Einer links, einer rechts. Ausweichen darf man sich aussuchen.', k: { rcd: 0.92 }, z: { twin: 0.63 }, blow: { throw: 4, hew: 3, hew2: 3, feat: 5 }, feat: { n: 'Speerhagel', d: 'Jeder vierte Wurf bringt beide Speere mit voller Wucht.', jede: 4, f: 1, z: { twin: 0.95 } } },
  ],
  axeman: [
    { id: 'zimmermann', n: 'Zimmermann', art: 'ruhig', d: 'Hieb für Hieb an dieselbe Stelle. Tore haben Respekt vor ihm.', k: { bdmg: 1.4, dmg: 1.3, cd: 1.07 }, z: { wood: 1.35 }, blow: { hew: 5, hew2: 5, feat: 6 }, feat: { n: 'Spaltaxt', d: 'Jeder dritte Hieb spaltet auch Rüstungen.', jede: 3, f: 1.15, z: { pierce: 0.7 } } },
    { id: 'baerenwut', n: 'Bärenwut', art: 'wild', d: 'Je mehr Kratzer, desto schlechter die Laune, desto größer der Schwung.', k: {}, z: { fury: 0.4, sweep: [1, 0.2], taken: 1.08 }, blow: { hew: 4, hew2: 4, feat: 6 }, feat: { n: 'Bärentanz', d: 'Jeder vierte Hieb wird zum Kreis.', jede: 4, f: 1.1, z: { sweep: [6, 0.9, 1] } } },
  ],
  firebug: [
    { id: 'hoherbogen', n: 'Hoher Bogen', art: 'ruhig', d: 'Weit weg ist es am schönsten, wenn es brennt.', k: { rcd: 1.06 }, p: { rng: 3 }, z: {}, blow: { throw: 5, feat: 5 }, feat: { n: 'Sonntagswurf', d: 'Jeder dritte Topf fasst mehr und fliegt trotzdem.', jede: 3, f: 1.3, z: { burst: 1.4 } } },
    { id: 'pechregen', n: 'Pechregen', art: 'wild', d: 'Großer Topf, kurzer Weg, warme Füße.', k: { rdmg: 1.15, rcd: 0.92 }, p: { rng: -0.5 }, z: { burst: 1.25 }, blow: { throw: 4, feat: 4 }, feat: { n: 'Zweiter Gang', d: 'Jeder dritte Wurf besteht aus zwei Töpfen.', jede: 3, f: 1, z: { twin: 0.8 } } },
  ],
  climber: [
    { id: 'nachtschatten', n: 'Nachtschatten', art: 'ruhig', d: 'Kommt immer dann, wenn man gerade mit jemand anderem beschäftigt ist.', k: { dmg: 0.93 }, z: { flank: 1.5, arrow: 0.8 }, blow: { hew: 3, hew2: 3, feat: 3 }, feat: { n: 'Kehrseite', d: 'Jeder dritte Stich findet die Lücke im Harnisch.', jede: 3, f: 1.1, z: { pierce: 0.8 } } },
    { id: 'klingentanz', n: 'Klingentanz', art: 'wild', d: 'Zwei Schritte vor, einer zur Seite, und wieder hat der andere danebengehauen.', k: { cd: 0.8, dmg: 0.94 }, z: { parry: 0.18 }, blow: { hew: 2, hew2: 3, feat: 4 }, feat: { n: 'Letzter Schritt', d: 'Nach jedem Ausweichen folgt ein Stich.', nach: 'parry', f: 1.4 } },
  ],
  banner: [
    { id: 'sturmfahne', n: 'Sturmfahne', art: 'wild', d: 'Fahne nach vorn, Stimme auch. Wer sie sieht, läuft schneller und schlägt fester.', k: {}, z: { aura: { r: 9, dmg: 1.37, def: 0.9 } }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Weithin sichtbar', d: 'Das Banner wirkt vier Kacheln weiter.', immer: 1, z: { aura: { r: 13, dmg: 1.37, def: 0.9 } } } },
    { id: 'schirmfahne', n: 'Schirmfahne', art: 'ruhig', d: 'Fahne in den Boden, Füße auch. Hier wird nicht gewichen.', k: { spd: 0.92 }, z: { aura: { r: 9, dmg: 1.12, def: 0.765 } }, blow: { hew: 4, hew2: 4, feat: 4 }, feat: { n: 'Bis hierher', d: 'Das Banner wirkt vier Kacheln weiter.', immer: 1, z: { aura: { r: 13, dmg: 1.12, def: 0.765 } } } },
  ],
  medic: [
    { id: 'wundarzt', n: 'Wundarzt', art: 'ruhig', d: 'Nimmt sich Zeit für jeden. Der Patient meistens auch.', k: {}, z: { heals: { r: 10, hp: 12, share: 0.07, cd: 20 } }, blow: {}, feat: { n: 'Ruhiges Händchen', d: 'Heilt noch einmal um die Hälfte mehr.', immer: 1, z: { heals: { r: 10, hp: 18, share: 0.105, cd: 20 } } } },
    { id: 'kraeuterkunde', n: 'Kräuterkunde', art: 'wild', d: 'Reicht den Tiegel herum. Es riecht streng und hilft trotzdem.', k: { spd: 1.08 }, z: { heals: { r: 13, hp: 3, share: 0.018, cd: 20, n: 3 } }, blow: {}, feat: { n: 'Großer Tiegel', d: 'Versorgt fünf Leute auf einmal.', immer: 1, z: { heals: { r: 13, hp: 3, share: 0.018, cd: 20, n: 5 } } } },
  ],
};
export const TRAINED = Object.keys(SCHOOLS); // Truppen mit Kampfschulen
export const school = (t, s) => (s && SCHOOLS[t] ? SCHOOLS[t][s - 1] || null : null);

// Takte bis zum Aufprall ohne Schule, passend zu den Bewegungen in clips.js
export const IMPACT = { slash: 3, stab: 3, smash: 5, throw: 4, slot: { militia: 5, pikeman: 4, knight: 4, lightcav: 4, halberdier: 5, monk: 5, axeman: 5, sapper: 5, banner: 4, maceman: 5, wolf: 2, hound: 2 } };
// Es bleibt ein Siebtel, wenn ein Hieb abgewehrt wird
export const PARRIED = 0.15;

// ---------- abgeleitete Werte einer Truppe mit Schule ----------
const RUND = new Set(['cd', 'rcd']), DEFS = {};
export function trained(t, s, gr = 0) { // units.js-Eintrag mit eingerechneter Schule, einmal je Art, Schule und Meisterschaft
  const key = t + s + (gr > 2 ? 'm' : ''), h = DEFS[key]; if (h) return h; const S = school(t, s), b = UNITS[t]; if (!S || !b) return b; const d = { ...b };
  for (const [k, f] of Object.entries(S.k || {})) if (b[k] !== undefined) d[k] = RUND.has(k) ? Math.max(5, Math.round(b[k] * f)) : Math.round(b[k] * f * 100) / 100; for (const [k, v] of Object.entries(S.p || {})) d[k] = (b[k] || 0) + v; const z = traits(t, s, gr); if (z.aura) d.aura = z.aura; if (z.heals) d.heals = z.heals; return (DEFS[key] = d);
}
const LEER = Object.freeze({}), ZUG = {};
export function traits(t, s, gr = 0) { // Zuege einer Schule, dauernde Meisterstuecke eingerechnet
  if (!s) return LEER; const key = t + s + (gr > 2 ? 'm' : ''), h = ZUG[key]; if (h) return h; const S = school(t, s); if (!S) return LEER; return (ZUG[key] = gr > 2 && S.feat?.immer ? { ...S.z, ...S.feat.z } : S.z);
}

// ---------- in Worten: Staerken und Schwaechen aus den Zahlen, fuer Karten, Hinweise und Handbuch ----------
const pz = f => `${f > 1 ? '+' : '−'}${Math.round(Math.abs(f - 1) * 100)} %`, kz = v => `${v > 0 ? '+' : '−'}${String(Math.abs(v)).replace('.', ',')}`;
const WORTE = { dmg: ['Schaden im Nahkampf', 1], cd: ['Schlagfolge', -1], spd: ['Marschtempo', 1], rdmg: ['Schaden je Schuss', 1], rcd: ['Schussfolge', -1], bdmg: ['Schaden an Bauwerken', 1], vsMount: ['gegen Reiter', 1], charge: ['Wucht des Anritts', 1] };
// Liste [{ t: Text, v: Wert, gut: true|false }], das Gute zuerst
export function effects(t, s) {
  const S = school(t, s), L = []; if (!S) return L; const add = (gut, txt, v) => L.push({ t: txt, v, gut });
  for (const [k, f] of Object.entries(S.k || {})) { const W = WORTE[k]; if (!W || f === 1) continue; if (W[1] < 0) add(f < 1, W[0], pz(1 / f)); else add(f > 1, W[0], pz(f)); }
  if (S.p?.rng) add(S.p.rng > 0, 'Reichweite', `${kz(S.p.rng)} Kacheln`); if (S.p?.reach) add(S.p.reach > 0, 'Reichweite im Nahkampf', `${kz(S.p.reach)} Kacheln`);
  const z = S.z; if (z.parry) add(true, 'wehrt Hiebe von vorn ab', `${Math.round(z.parry * 100)} %`); if (z.taken) add(z.taken < 1, 'erlittener Nahkampfschaden', pz(z.taken)); if (z.arrow) add(z.arrow < 1, 'Treffer durch Geschosse', pz(z.arrow)); if (z.pavise) add(true, 'Treffer durch Geschosse beim Spannen', pz(z.pavise));
  if (z.wall) add(true, 'weniger Schaden je Nebenmann (bis drei)', `${Math.round(z.wall * 100)} %`); if (z.brace) add(true, 'im Stand gegen Reiter', pz(z.brace)); if (z.sweep) add(true, z.sweep[0] > 1 ? `trifft ${z.sweep[0]} weitere mit` : 'trifft einen weiteren mit', `${Math.round(z.sweep[1] * 100)} %`); if (z.stagger) add(true, 'bringt den Gegner aus dem Tritt', `${String(z.stagger / 10).replace('.', ',')} s`); if (z.push) add(true, 'drängt den Gegner zurück', `${String(z.push).replace('.', ',')} Kacheln`);
  if (z.fury) add(true, 'Schaden bei schwindender Kraft', `bis +${Math.round(z.fury * 100)} %`); if (z.flank) add(true, 'gegen abgelenkte Gegner', pz(z.flank)); if (z.aimed) add(true, 'erster Schuss nach einer Pause', pz(z.aimed)); if (z.wood) add(true, 'gegen Holz und Gerät', pz(z.wood)); if (z.twin) add(true, 'zwei Geschosse auf einmal, je', `${Math.round(z.twin * 100)} %`); if (z.burst) add(true, 'Umkreis des Feuers', pz(z.burst));
  const A = UNITS[t]?.aura, H = UNITS[t]?.heals; if (z.aura) { add(z.aura.dmg >= A.dmg, 'Schlagkraft der Umstehenden', `${pz(z.aura.dmg)} statt ${pz(A.dmg)}`); add(z.aura.def <= A.def, 'Schaden an Umstehenden', `${pz(z.aura.def)} statt ${pz(A.def)}`); } if (z.heals) { const heil = q => (q.hp + 120 * (q.share ?? 0.03)) * (q.n || 1) / q.cd, je = heil(z.heals), alt = heil(H); /* gerechnet fuer einen Mann mit 120 Lebenskraft */ add(je > alt, 'geheilt je Sekunde', `${String(Math.round(je * 100) / 10).replace('.', ',')} statt ${String(Math.round(alt * 100) / 10).replace('.', ',')}`); if (z.heals.n) add(true, 'versorgt gleichzeitig', `${z.heals.n} Leute`); if (z.heals.r > H.r) add(true, 'Umkreis', `${kz(z.heals.r - H.r)} Kacheln`); }
  return L.sort((a, b) => b.gut - a.gut);
}
