// Vorbereitungs- und Pionierwerke für die freie Feldschlacht. Reine Daten.
export const PIONIER_BUDGET = { 120: 6, 240: 8, 400: 10, 600: 12 };

export const PIONIER_IDS = ['spitzpfaehle', 'erdgraben', 'pechspur', 'schirmwand'];

export const PIONIER_WERKE = {
  spitzpfaehle: {
    id: 'spitzpfaehle',
    n: 'Spitzpfähle',
    kurz: 'Pfähle',
    kosten: 2,
    laenge: 7,
    hp: 140,
    gegenReiterSchaden: 34,
    gegenLeichtSchaden: 26,
    abstand: 1.0,
    d: 'Schräg eingerammte Holzpfähle gegen anstürmende Reiterei. Bricht den Anritt und verwundet Ross und Reiter.',
  },
  erdgraben: {
    id: 'erdgraben',
    n: 'Flacher Graben',
    kurz: 'Graben',
    kosten: 2,
    laenge: 7,
    breite: 1.6,
    tempoFaktor: 0.52,
    deckungFaktor: 0.82,
    d: 'Aufgeworfener Erdwall mit seichtem Graben. Bremst Angreifer ab und schützt eigene Linien dahinter vor Beschuss.',
  },
  pechspur: {
    id: 'pechspur',
    n: 'Pechspur',
    kurz: 'Pechspur',
    kosten: 2,
    laenge: 7,
    d: 'Ausgegossener Pechstreifen am Boden. Kann mit Brandpfeilen oder Brandwerfern zur Feuerwand entzündet werden.',
  },
  schirmwand: {
    id: 'schirmwand',
    n: 'Schirmwände',
    kurz: 'Schirm',
    kosten: 2,
    anzahl: 3,
    abstand: 2.8,
    d: 'Drei fahrbare Holzwände als Deckung für Schützen vor feindlichem Pfeilhagel.',
  },
};

// Geplante Pionierwerke der KI je Feldherr oder Partei, relativ zur eigenen Front (dx von x=72, dz vor/hinter linieZ - 14).
export const AI_PIONIER_STIL = {
  default: [
    { art: 'spitzpfaehle', dx: -10, dz: 6 },
    { art: 'spitzpfaehle', dx: 10, dz: 6 },
    { art: 'erdgraben', dx: 0, dz: 5 },
  ],
  meinloh: [
    { art: 'spitzpfaehle', dx: 0, dz: 4 },
  ],
  zwiesel: [
    { art: 'spitzpfaehle', dx: -12, dz: 6 },
    { art: 'erdgraben', dx: 11, dz: 5 },
    { art: 'pechspur', dx: 0, dz: 8 },
  ],
  ortlieb: [
    { art: 'erdgraben', dx: -9, dz: 5 },
    { art: 'erdgraben', dx: 9, dz: 5 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
  ],
  hiltrud: [
    { art: 'pechspur', dx: -8, dz: 7 },
    { art: 'pechspur', dx: 8, dz: 7 },
    { art: 'spitzpfaehle', dx: 0, dz: 6 },
  ],
  adelheid: [
    { art: 'erdgraben', dx: -8, dz: 5 },
    { art: 'erdgraben', dx: 8, dz: 5 },
    { art: 'schirmwand', dx: 0, dz: 1 },
  ],
  richenza: [
    { art: 'schirmwand', dx: -10, dz: 1 },
    { art: 'schirmwand', dx: 10, dz: 1 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
  ],
  volkmar: [
    { art: 'erdgraben', dx: -9, dz: 6 },
    { art: 'spitzpfaehle', dx: 0, dz: 6 },
    { art: 'erdgraben', dx: 9, dz: 6 },
  ],
  gerwig: [
    { art: 'erdgraben', dx: -8, dz: 5 },
    { art: 'erdgraben', dx: 8, dz: 5 },
    { art: 'schirmwand', dx: 0, dz: 1 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
  ],
  eberwin: [
    { art: 'erdgraben', dx: -10, dz: 6 },
    { art: 'erdgraben', dx: 0, dz: 6 },
    { art: 'erdgraben', dx: 10, dz: 6 },
  ],
  irmhild: [
    { art: 'schirmwand', dx: -11, dz: 2 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
    { art: 'erdgraben', dx: 11, dz: 6 },
    { art: 'pechspur', dx: 0, dz: 9 },
  ],
  orden: [
    { art: 'schirmwand', dx: -9, dz: 2 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
    { art: 'erdgraben', dx: 9, dz: 6 },
  ],
  prussen: [
    { art: 'spitzpfaehle', dx: -12, dz: 7 },
    { art: 'pechspur', dx: 0, dz: 8 },
    { art: 'spitzpfaehle', dx: 12, dz: 7 },
  ],
  litauen: [
    { art: 'spitzpfaehle', dx: -11, dz: 6 },
    { art: 'pechspur', dx: 11, dz: 7 },
  ],
  polen: [
    { art: 'schirmwand', dx: -8, dz: 2 },
    { art: 'spitzpfaehle', dx: 0, dz: 7 },
    { art: 'erdgraben', dx: 8, dz: 6 },
  ],
  danzig: [
    { art: 'schirmwand', dx: -10, dz: 1 },
    { art: 'schirmwand', dx: 10, dz: 1 },
    { art: 'erdgraben', dx: 0, dz: 6 },
  ],
};
