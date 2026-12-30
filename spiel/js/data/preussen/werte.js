// Alle Zahlen der Besatzung in der Marienburg-Kampagne. Aktiv mit opt.vorrat = 1; opt.vorrat = { … } überschreibt einzelne davon je Mission, opt.mut den Mut zu Beginn.
export const RATION = [ // menge = Anteil der Portion, satt = wie weit das reicht (1 = genug), grenze = so tief geht der Hunger dabei höchstens
  { id: 'voll', n: 'Volle Ration', menge: 1, satt: 1, d: 'Jeder isst sich satt. Fleisch gibt es für die Brüder nur sonntags, dienstags und donnerstags.' },
  { id: 'halb', n: 'Halbe Ration', menge: 0.5, satt: 0.55, grenze: 6, d: 'Hält den Speicher doppelt so lang. Nach gut einer Woche werden die Arme schwach.' },
  { id: 'brei', n: 'Roggenbrei', menge: 0.35, satt: 0.45, grenze: 9, korn: 1, d: 'Gekochtes Korn und sonst nichts. Schont den Speicher am meisten, füllt aber die Firmarie.' },
];
export const BESATZUNG = {
  portion: 0.24,        // Speisen je Kopf und Tag bei voller Ration: hundert Leute essen 24 Stück am Tag
  essen: 11, nacht: 2,  // Uhrzeit der Mahlzeit; Stunde, in der Leute verschwinden
  kornwert: 2,          // ein Sack Korn ersetzt beim Brei so viele Speisen
  volk: 1,              // Leute ohne Waffen essen mit (statt der wöchentlichen Rechnung)
  // Hunger zählt in Tagen, an denen etwas fehlte
  hunger: 1.15, erholt: 1, knapp: 3, schwach: 0.05, schwachMax: 0.4, hungertod: 10, hungertodP: 0.02,
  // Ruhr: beginnt durch die Tat { a: 'ruhr' } oder von selbst am Tag ruhrAb ('20.8.')
  ruhrAb: '', ruhrP: 0.012, ruhrHunger: 0.004, ruhrBrei: 0.01, ruhrEng: 0.03, ruhrTage: [3, 7], ruhrTod: 0.03, ruhrTodHunger: 0.004, heiler: 0.6,
  // Mut
  mut: 60, schwelle: 30, flucht: 0.06, fluchtMax: 9, ruhepunkt: 55, messe: 1,
};
export const BETT = 3, HELFER = 16; // so viele Tage ist der verwundete Kommandant in der Firmarie sicher, so viele Leute eilen von selbst zu ihm
export const BRAND = 0.3; // so viele Tage brennt ein angezündetes Bauwerk
export const MUT = { ausfall: 6, vergebens: -2, messe: 2, feiertag: 1, toter: -0.22, toteAmTag: -5, ruhr: -0.25, ruhrtoter: -0.8, bresche: -4, verwundet: -9, wiederWund: -3, hungertag: -0.2, hungerMax: -4, satt: 1, kuerzer: -3, mehr: 2, sold: 3, soldMax: 15 };
// Kahn aus Elbing (opt.kahn): Heinrich Husmann bringt nachts Brot über den Fluss. Jede Fahrt wird teurer, dazwischen liegen Nächte
export const KAHN = { preis: 220, mehr: 80, brot: 90, naechte: 4, stunde: 3, mut: 2 };
export const SCHIFF = {
  n: 'Schiffskind', pl: 'Schiffskinder', d: 'Seeleute aus Danzig, mit eigenem Harnisch und Streitaxt. Vor dem Tor ist niemand stärker. Den Rückruf überhören sie gern.',
  kraft: 1.4, schutz: 0.85,          // Schaden und erlittener Schaden vor den Mauern
  sofort: 0.4, spaeter: 0.4,         // Anteil, der gleich hört, und Anteil, der nach einer Weile hört. Der Rest kommt, wenn niemand mehr da ist, den man schlagen kann
  weile: [40, 130], genug: 450, ruhe: 100, sicht: 18,
};
