// Hauptburg je Burgherr: Wer in der Mitte wohnt, soll man am schwarzen Umriss erkennen, nicht am Baustoff.
//
// Die Bauten liegen in kern-1.js (K1), kern-2.js (K2) und kern-3.js (K3), jede Datei gibt eine Tabelle aus:
//     export const K1 = { zwiesel: (m, stufe) => { … }, … };     Burgherr (js/data/lords.js) -> baut die Stufe in den Baukasten m
// stufe: 0 klein, 1 Stein, 2 voll ausgebaut. Alle drei bauen denselben Gedanken weiter. Rückgabe wird nicht gebraucht.
// Was sich bewegen soll, hängt als Liste an der Funktion: gerwig.teile = [{ name, when: 'wind', axis: 'z', swing: 0.05, make: (k, stufe) => … }], dazu m.anchor(name, x, y, z) im Bau (wie parts in burg.js).
//
// Was jeder Kern einhält (die Simulation und die Leute im Hof verlassen sich darauf):
// - Grundfläche 9 x 9, Ursprung in der Mitte am Boden, alles unter Kopfhöhe bleibt in x und z zwischen -4,45 und 4,45. Sockel reichen bis y = -0,35.
// - Eingang vorn in der Mitte: der Streifen |x| < 0,75 bleibt von z = 4,5 bis zum Hof offen, unter einem Torbogen mindestens 1,75 hoch.
// - Der Hof bleibt frei, wo Leute stehen und gehen: SPOTS.keep in js/data/spots/burg.js, x von -3,75 bis 3,4 und z von 1,2 bis 3,85, am Feuer bei [-2,2, 2,6]. Dazwischen passt eine gerade Treppe in der Achse, |x| < 0,7 und z < 3,05.
// - lagerfeuer(m) aus burg.js setzt Feuerstelle und Anker 'fire', hier auf zwei Drittel der alten Größe, sonst leckt die Flamme an Tor und Palisade. Rauch: m.anchor('smoke', x, y, z, { s: 0.8 }), Fackeln: fackel(m, x, y, z), Fahne: fahne(m, …) oder m.flag(…, { herr: 1 }).
// - Höchstens 14.000 Dreiecke je Stufe.
// Bauhilfen (Mauern, Fenster, Türen, Zinnen, Dächer, Fahnen, Hofmauer, Brunnen) gibt burg.js am Ende schon aus. Bitte dort nichts ein zweites Mal ausgeben, doppelte Namen brechen beim Mischen.
// Ansehen: node tools/kernriss.mjs <burgherr> --ton --bild=/pfad/blatt.png (Umriss oder getöntes Bild ohne Browser, prüft auch die Regeln). In echter Grafik: bauschau.html?m=keep:0:0,keep:0:1,keep:0:2&bw=zwiesel&gap=14&blick=30,46,58
import { alsBau } from '../kit.js';
import { K1 } from './kern-1.js';
import { K2 } from './kern-2.js';
import { K3 } from './kern-3.js';

export const KERNE = { ...K1, ...K2, ...K3 };
// Der Burgherr steht für seine Bauweise: 'zwiesel:keep' findet backen.js wie 'polen:keep', auch im Arbeiter nebenher. 'zwiesel+2:keep' zeigt mindestens Stufe 2
const stufe = (l, a) => Math.min(2, Math.max(a, l || 0));
export const MODELS = alsBau(Object.fromEntries(Object.entries(KERNE).flatMap(([herr, bau]) => [0, 1, 2].map(a => [herr + (a ? '+' + a : '') + ':keep', { make: (m, v, l) => { bau(m, stufe(l, a)); for (const f of m.anchors.fire || []) f.s ??= 0.7; }, parts: (bau.teile || []).map(t => ({ ...t, make: (k, v, l) => { t.make(k, stufe(l, a)); } })) }]))));
// Wessen Kern steht auf dem Platz dieses Spielers? Parteien mit eigener Bauweise behalten ihre Hauptburg, wer keinen Eintrag hat, die gewöhnliche.
// b.kern und b.ausbau setzt js/data/missions/prep.js an fertigen Burgen: Bauherr und Ausbau fürs Bild. Beide dürfen fehlen
export const kernVon = (p, b) => { const h = p && !p.bauweise ? b?.kern || p.kern || p.lord : null; return h && Object.hasOwn(KERNE, h) ? h + (b?.ausbau ? '+' + b.ausbau : '') : null; };
// Alle Ausbaustufen auf Vorrat, damit der Ausbau mitten im Spiel nicht stockt
export const kernAuftraege = L => L.flatMap(p => { const h = kernVon(p); return h ? [0, 1, 2].map(l => ['haus', 'keep', 0, l, h]) : []; });
// Ab welcher Stufe der Kern aus Stein ist und beim Einsturz in Brocken statt in Balken zerfällt (js/render/sturm-einsturz.js). Ohne Eintrag ab 1 wie die gewöhnliche Hauptburg
const STEIN_AB = { gerwig: 0, volkmar: 0, irmhild: 0, eberwin: 0, hiltrud: 3 };
export const steinern = (p, b) => Math.max(b.lvl || 0, b.ausbau || 0) >= (STEIN_AB[kernVon(p, b)?.split('+')[0]] ?? 1);
