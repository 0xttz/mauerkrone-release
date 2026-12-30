// Besuch auf Bestellung (Freies Bauen): drei Größen, jede mit Truppe und Gerät. Blatt und Simulation lesen dieselben Zahlen.
// Aufgenommen ist nur, was als Fremder (Spieler −2) nachweislich bis an die Mauer geht; gemessen mit tests/besuch.mjs. Die Blide fehlt, weil sie sich nicht bewegt.
import { UNITS } from './units.js';

// mut: Ist dieser Anteil gefallen, läuft der Rest davon, es sei denn, der Hof gehört ihnen gerade
export const BESUCH = {
  diebe: { n: 'Strauchdiebe', d: 'Ein paar Kerle aus dem Wald. Sie nehmen, was nicht festgemauert ist.', units: { bandit: 7, poacher: 3 }, mut: 0.65 },
  vorhut: { n: 'Vorhut', d: 'Geübte Leute mit Leitern und einem Widder. Sie prüfen, ob das Tor hält, was es verspricht.', units: { maceman: 7, spearman: 7, archer: 7, banner: 1, ladder: 5, ram: 1 }, mut: 0.85 },
  belagerung: { n: 'Belagerung', d: 'Das ganze Programm. Wer das übersteht, darf seine Mauer eine Mauer nennen.', units: { swordsman: 10, maceman: 15, spearman: 14, archer: 16, xbowman: 8, banner: 2, ladder: 5, ram: 1, belfry: 1, catapult: 2 }, mut: 0.88 },
};
export const GROESSEN = Object.keys(BESUCH);

// Zeiten in Takten (10 je Sekunde bei Tempo 1)
export const RUF = 450;        // so lange vor dem Eintreffen am Kartentor sieht man die Banner
export const FRIST = 1200;     // „in zwei Minuten“
export const PAUSE = 6000;     // Wiederholung: alle zehn Minuten
export const DAUER = 3600;     // nach sechs Minuten ziehen sie ab, ob mit oder ohne Erfolg
export const STOCKT = 400;     // so lange geht nichts voran: niemand fällt, nichts bricht, keiner kommt näher. Dann geben sie auf
export const MEHR = 0.25, MEHRMAX = 8; // jede Wiederholung bringt ein Viertel der ersten Kopfzahl mehr
// „Eine Nummer größer“: erst die nächste Truppe, nach der Belagerung dann mehr davon
export const groesser = (k, nr = 0) => { const n = GROESSEN[GROESSEN.indexOf(k) + 1]; return n ? { k: n, nr: 0 } : nr < MEHRMAX ? { k, nr: nr + 1 } : null; };

// Aufmarsch: Mit Gerät sammelt sich das Heer außer Schussweite. Erst die Trommeln: Das Gerät geht vor, kurz danach die Schützen. Dann das Horn: Leitern und Fußvolk treten an, sobald Widder und Ebenhoch an der Mauer sind
export const ABSTAND = 26;     // Kacheln bis zur nächsten Mauer
export const JAGD = 10;        // so weit über das fernste Stück Mauer hinaus (gemessen von der Tür der Hauptburg) setzen sie Wehrlosen nach. Wer weiter flieht, den lassen sie laufen: Sie sind wegen der Burg hier, nicht wegen eines Knechts. 0 = sie jagen ihm nach, so weit er läuft
export const BEISEIT = 3;      // mindestens so viele Kacheln neben der Einbruchsstelle lehnen die Leitern
export const VORAN = { catapult: 0, ram: 0, belfry: 0, xbowman: 50, archer: 80 }; // Takte nach den Trommeln
export const VERZUG = { ladder: 0, swordsman: 0, banner: 20, maceman: 25, spearman: 30 }; // Takte nach dem Horn: Wer schwer trägt, geht zuerst, damit alle zusammen ankommen
export const NAH = 8;          // so weit darf das Ebenhoch beim Horn noch von der Mauer weg sein. Den Rest rollt es, während das Fußvolk anläuft
export const GEDULD = 650;     // länger wartet niemand auf das Gerät

// Wann ist die Burg genommen? Wenn sie den Hof halten: HALTEN Takte in der Überzahl, dann gehört er ihnen. Sind die eigenen Leute dort mehr, läuft die Zeit zurück
export const HALTEN = 400;
export const HOF = 0.06;       // so viele der Köpfe müssen dafür wenigstens im Hof stehen
export const HERR = 4;         // so viele Leute wiegt der Burgherr auf, solange er sich selbst wehrt
// Der Burgherr fällt bei einer Probe nicht. herein: Ab hier geht er in die Hauptburg, tiefer drückt ihn auch kein Pfeil von draußen. gestellt: Haben sie ihn so weit und er steht vor der Mauer, haben sie ihn. burg: Ab hier gilt die Hauptburg als genommen
export const NOT = { herein: 0.5, gestellt: 0.35, burg: 0.25 };

// Truppe eines Besuchs; nr zählt die Wiederholungen. Gerät wächst langsamer als das Fußvolk
export function aufgebot(k, nr = 0) { const f = 1 + MEHR * Math.min(nr, MEHRMAX); return Object.fromEntries(Object.entries(BESUCH[k].units).map(([t, n]) => [t, UNITS[t].engine ? Math.floor(n * (1 + (f - 1) / 2) + 1e-6) : Math.round(n * f)])); }
export const koepfe = units => Object.entries(units).reduce((s, [t, n]) => s + n * (UNITS[t].engine ? UNITS[t].crew : 1), 0); // samt der Leute am Gerät
