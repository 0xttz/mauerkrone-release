// Zeichen über den eigenen Fähnlein im Gelände: Bestätigung eines Befehls, wer mit wem ringt, warum eines wankt oder steht. Gelesen in js/render/lagezeichen.js und js/ui/hud-verband.js.
export const LAGEZEICHEN = {
  befehl: { zeit: 1.2, taub: 2.2 },     // Sekunden: so lange zeigt sich ein angenommener, so lange ein verweigerter Befehl
  // nah: Unter dem ersten Kameraabstand fehlen die Bögen, bis zum zweiten blenden sie ein und werden dicker. Aus der Nähe sieht man die Hiebe selbst, und die Bögen lägen quer über den Leuten
  // arm: Ein Bogen erscheint nur, wenn die Mitte des Fähnleins höchstens so weit von der Berührung weg ist. Steht der Rest des Gegners weit ab, liefe der Strich sonst quer übers Feld ins Leere
  ringen: { alle: 0.5, arm: 7, weit: 14, hoechst: 10, hoehe: 2.1, fern: 105, balken: 48, nah: [18, 34], dick: 0.1, scharf: 1.5, koepfe: 0.25, kraft: { fest: 0.75, wankt: 0.42, weicht: 0.3, flieht: 0.05 } }, // alle: so oft in Sekunden zählen, wer wen schlägt. weit: Banner weiter auseinander verbindet kein Bogen. hoechst: so viele Bögen auf einmal, die nächsten am Blick. fern: ab dieser Kamerahöhe bleibt nur der Balken an der Berührung, so breit in Bildpunkten wie balken. scharf: So deutlich schlägt der Balken aus, wenn einer nachgibt. koepfe: so wenig zählt die bloße Zahl. kraft: So viel traut man einem Gegner zu, dessen Banner fest steht, wankt, weicht oder flieht (0 … 1, wie der eigene Mut)
  umfasst: { ab: 2, nah: 2.4, hoch: 1.9, px: 24 }, // ab so vielen Gegnern in Flanke oder Rücken, höchstens so viele Kacheln vom Getroffenen, erscheint dort das Zeichen, so hoch über dem Boden und so groß
  grund: { klingt: 0.985, ab: 1.5 },    // Moralverlust je Ursache, klingt je Takt ab. Erst ab so viel Verlust nennt das Zeichen eine Ursache
  kette: { luecke: 6, einzeln: 4 },     // Folgebefehle: Ziele teilen sich eine Nummer, wenn zwischen den Fronten höchstens luecke Kacheln liegen. Bis einzeln Fähnlein zeichnet jedes seinen eigenen Weg
  stockt: { nach: 10, alle: 5 },        // Takte: So lange muss ein Fähnlein stocken, bevor das Zeichen erscheint. So oft wird nachgesehen
};
// Ursache: [ganzer Satz, kurz auf der Karte, Zeichen im Gelände (GLYPH in js/render/overlay.js)]
export const GRUND = {
  flanke: ['In der Flanke gefasst', 'Flanke', 'flanke'], ruecken: ['Im Rücken gefasst', 'Rücken', 'ruecken'], unterzahl: ['In der Unterzahl', 'Unterzahl', 'unterzahl'],
  verluste: ['Zu viele Verluste', 'Verluste', 'verluste'], beschuss: ['Unter Beschuss', 'Beschuss', 'beschuss'], banner: ['Das Banner ist gefallen', 'Banner', 'rally'], panik: ['Nachbarn sind geflohen', 'Flucht nebenan', 'panik'],
};
// Auf den schmalen Karten eines großen Heers passen höchstens neun Zeichen: Zustand (ph), Ursache und Zuruf (Ereignis 'verband') in kurz
export const SCHMAL = {
  ph: { gedraenge: 'Ringt' }, grund: { panik: 'Panik' },
  ruf: { banner: 'Banner!', schrecken: 'Verluste!', gebunden: 'Gebunden!', loest: 'Löst sich', wieder: 'Vor!', abgeprallt: 'Abprall!', scheinflucht: 'Scheinflucht!', hinterhalt: 'Hinterhalt!', schub: 'Schub!' },
};
// Der gegnerische Feldherr ändert sichtbar sein Vorgehen (w.mission.plan aus js/sim/field-plan.js, gemeldet von js/ui/hud-feldplan.js). seite: f = -1 oder 1. frist: so viele Takte nach dem Wechsel darf die Meldung noch kommen, wenn der Spieler ihn erst dann sieht
// Feindliche Reiter halten auf den Fürsten oder auf Schützen zu (js/ui/hud-umritt.js). weit: so nah, das sind bei vollem Ritt sechs bis acht Sekunden. stehen: So viele Takte stehen sie schon neben der Linie, dann heißt es, sie sammeln sich an der Flanke. winkel: so genau zeigt ihr Weg auf ihn (Kosinus). koepfe: ab so vielen. pause: je Trupp so viele Takte bis zur nächsten Meldung, eine: so viele zwischen zweien überhaupt, flanken: zwischen zwei Rufen „an der Flanke“, denn oft stehen zwei Trupps zugleich bereit
export const UMRITTRUF = { alle: 5, weit: 30, stehen: 12, winkel: 0.8, koepfe: 4, pause: 350, eine: 50, flanken: 150, gedeckt: 5,
  flanke: ['angriff', 'Reiter sammeln sich an unserer Flanke.'], herr: ['angriff', 'Reiter halten auf deinen Fürsten zu!'], schuetzen: ['angriff', 'Reiter umgehen unsere Linie und halten auf die Schützen zu.'] };
export const FELDPLAN = {
  frist: 150, alle: 5,
  sammeln: ['vb:bilden', 'Der Gegner bricht den Angriff ab und sammelt sich', { '-1': ' im Westen', 1: ' im Osten' }],
  angriff: ['angriff', 'Der Gegner greift wieder an', { '-1': ', von Westen her', 1: ', von Osten her' }],
  beschuss: ['angriff', 'Seine Schützen rücken vor und beschießen unsere Linie', {}], // an der Furt vor dem ersten Sturm (plan.b)
  horn: ['angriff', 'Der Gegner bläst zum Sturm', {}],                                  // danach (plan.h)
};
