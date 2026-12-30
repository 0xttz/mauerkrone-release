// Hof und Handwerk wechseln mit den Fahrten der Wachen und den Gefechten.
// Gespeichert wird der Name, damit ältere Menübesuche ihre Position behalten.
export const MENUEFILME = [
  'burg', 'dorf', 'pfeil', 'kran', 'klammbach', 'esse',
  'belagerung', 'heimtrieb', 'ausritt', 'vesper', 'widder', 'fang',
  'wirtshaus', 'eilbote', 'koehler', 'erzzug', 'lager',
];

export function naechsterFilm(letzter) {
  return MENUEFILME[(MENUEFILME.indexOf(letzter) + 1) % MENUEFILME.length];
}
