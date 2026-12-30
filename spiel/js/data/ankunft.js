// Ankunft im Eilmarsch: Jeder Mann hat vom Befehl an seinen festen Platz am Ziel. Gelesen in js/sim/ankunft.js. Gemessen mit tools/spur/phasen.mjs, geprüft in tests/ankunft.mjs.
// Strecken in Kacheln, Tempo in Kacheln je Sekunde, Drehung in Bogenmaß je Takt.
export const ANKUNFT = {
  an: 1,               // 0 = wie früher: jeder läuft zu einer Kachelmitte und rückt danach auf den Platz, den das Fähnlein ihm dort gibt
  glied: 1,            // 1 = auch nach einem Marsch im Glied bekommt jeder beim Halten einen festen Platz. 0 = nur nach dem Eilmarsch
  gerade: 16,           // so weit vor seinem Platz geht einer geradeaus darauf zu, wenn der Boden dazwischen frei und kaum schlechter ist
  mehr: 1.1, plus: 0.4, // die Gerade darf höchstens so viel mehr kosten als der Rest des gefundenen Wegs: Kosten × mehr + plus
  neu: 12,              // ist der Erste so nah an seinem Platz, werden die Plätze einmal neu vergeben: Wer vorn läuft, bekommt die vorderen, dann drängt sich keiner durch Stehende
  bremsen: 2.6, sacht: 0.8, // Tempo auf den letzten Schritten: höchstens Restweg × bremsen, aber nie unter sacht
  front: 1.4, schief: 0.6,  // auf dem letzten Stück von front Kacheln dreht er sich schon in die Front, aber höchstens schief weit aus der Laufrichtung
  drehen: 0.45,        // so schnell dreht er sich
  ruhe: 0.3,           // wer steht, geht erst ab dieser Abweichung wieder auf seinen Platz
  platz: 0.6,          // so weit müssen zwei Plätze auseinanderliegen, auch die von zwei Fähnlein
  tiefer: 8,           // sind Plätze versperrt (Haus, Mauer, Wasser), rücken die Leute in höchstens so viele Glieder dahinter zusammen
  ruestung: 3,         // so viel zählt es bei der Verteilung, dass die besser Gerüsteten vorn stehen
};
