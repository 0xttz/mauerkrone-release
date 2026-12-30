// Stoß eines Pferdes nach dem Anritt. Zeiten in Takten, Wege in Kacheln.
export const RITT = {
  galopp: 4,         // wie der volle Anritt in strike()
  dauer: 10,         // höchstens eine Sekunde Schub nach dem Treffer
  rest: 0.85,        // Anteil des Anritttempos direkt nach dem Aufprall
  gerade: 0.6,       // Mindestanteil in Anrittrichtung
  flankiert: 0.8,    // freie Flanke, der Gegner ist noch nicht gebunden
  offen: 0.8,        // Schützen oder offene Front
  geordnet: 0.45,    // geschlossene Front ohne gesenkte Spieße
  verlust: 1,        // zusätzlicher Takt pro Körperkontakt mit Verdrängung
  quer: 0.85,        // seitlicher Anteil beim Ausweichen
};
