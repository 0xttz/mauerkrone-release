// Worauf die Leute antworten, in Zahlen. Reine Daten für js/sim/regung.js und js/sim/fest.js. Abstände in Kacheln, Zeiten in Takten (10 je Sekunde).
export const SCHRECK = {
  weit: 12.5, wild: 6.5, nah: 5,        // ab hier läuft man weg: vor Leuten, die angreifen oder unterwegs sind, vor Wölfen, vor jedem anderen Feind
  fern: 30,                             // ein Heer, das so weit von seiner eigenen Burg steht, droht auch, wenn es nur wartet
  angst: 900,                           // wer in dieser Zeit zum zweiten Mal vom selben Arbeitsplatz verjagt wird, meidet ihn
  haus: 45, dauer: 150,                 // so weit läuft man höchstens bis zu einem Haus, so lange wirkt ein Ruf nach
  schar: 3, ruf: 26, schall: 1.5, glocke: 900, // ab drei Feinden schreit man: Der Ruf reicht 26 Kacheln weit, 15 je Sekunde. Die Glocke geht höchstens alle 90 Sekunden
};
export const BRAND = {
  weit: 26, weckt: 14,                  // von hier kommen Helfer, so nah weckt das Geschrei auch Schlafende
  helfer: 6, wasser: 28,                // höchstens so viele tragen Eimer, so weit holt man Wasser
  eimer: 0.05, erde: 0.025,             // was ein Eimer löscht (Wasserträger am Brunnen 0.28, Feuerwache 0.4), was eine Schaufel Erde
  becken: { well: [[-0.79, 1.17, Math.PI], [0.79, 1.17, Math.PI], [1.18, 0.60, -Math.PI / 2], [-1.18, 0.60, Math.PI / 2]] }, // so steht man am Beckenrand des Brunnens und taucht den Eimer ein
  heimweg: 14,                          // so weit trägt man den Eimer danach zurück
};
export const TRAUER = { weit: 5.5, zahl: 7, knien: 3, hier: 2.5 }; // im Umkreis erschrecken bis zu sieben, die nächsten drei knien nieder. Im selben Bau kniet auf der Stelle, wer nicht weiter als hier entfernt ist
