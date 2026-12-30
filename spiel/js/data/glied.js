// Marsch im Glied: Ein Fähnlein geht auf einer glatten Spur, jeder behält seine Rotte und sein Glied. Gelesen in js/sim/glied.js. Gemessen mit tools/spur (rechnung.mjs, vbtakt.mjs, bild.mjs, phasen.mjs), geprüft in tests/marsch-glied.mjs.
// Strecken in Kacheln, Tempo als Anteil, Zeiten in Takten (10 = 1 s), Drehung in Bogenmaß je Takt.
export const GLIED = {
  an: 1,               // 0 = wie früher: Der Anker geht von Wegpunkt zu Wegpunkt, die Front wird je Sekunde neu vermessen und die Leute neu verteilt
  schritt: 0.5,        // Abstand der Punkte auf der Spur
  glatt: 40,           // so oft wird die Spur geglättet: mehr = weitere Bögen
  mitte: 0.2,          // so stark zieht es die Spur dabei in die Mitte einer Engstelle
  teurer: 0.3,         // die geglättete Spur darf höchstens über so viel teureren Boden führen als der gefundene Weg
  rand: 0.15,          // so weit bleibt ein Mann von Haus und Mauer weg
  eng: 0.5,            // so eng rücken die Rotten in einer Engstelle zusammen, bevor die Front schmaler wird
  trichter: 0.6,       // so schnell rücken sie davor zusammen und danach auseinander, Kacheln je Kachel Weg
  lang: 14,            // breiter wird die Front nur, wenn das weite Stück mindestens so lang ist
  vor: 2.5,            // so weit vor der Engstelle doppeln die Rotten ein
  blick: 1.4,          // so weit voraus auf der Spur zielt jeder: mehr = weichere Bögen
  holt: 0.8,           // Tempo beim Aufholen je Kachel Rückstand, Kacheln je Sekunde
  mehr: 1.18,          // höchstens so viel schneller als sein gewöhnliches Tempo holt einer auf
  sacht: 0.35,         // wer voraus ist, geht mindestens mit diesem Anteil weiter, statt stehen zu bleiben
  warten: 1.5, wenig: 0.6, // hängt der Zweitletzte weiter zurück, wird die Spitze langsamer, aber nie langsamer als dieser Anteil
  folgt: 0.5,          // so langsam geht es hinter einem eigenen Fähnlein her, das dicht voraus marschiert
  verloren: 7,         // wer noch weiter zurück ist, etwa hinter einer Mauer, kommt nach, auf ihn wartet die Spitze nicht
  haengt: 12,          // kommt einer so lange nicht voran, sucht er sich selbst einen Weg zur Spur
  anziehen: 0.12,      // so schnell ändert die Spitze ihr Tempo, Kacheln je Sekunde je Takt
  nah: 6,              // kürzere Wege geht jeder geradewegs auf seinen Platz am Ziel
  schluss: 2.2,        // so weit vor dem Ziel tritt das Fähnlein in seine endgültige Front, dazu der Weg der Flügel
  gerade: 14,          // so weit vor seinem Platz geht einer geradeaus darauf zu, wenn der Boden frei ist
  geduld: 40,          // so lange nach der Spitze gilt der Marsch noch, bis alle stehen
  dauer: 12,           // so lange bleibt einer mindestens beim Gehen oder beim Laufen
  wende: 0.35,         // so schnell dreht sich einer unterwegs
  wieder: 30,          // fand sich keine Spur, wird es nach so vielen Takten wieder versucht
};
