const none = Object.freeze([]);
export const litterIds = w => w.flags?.g?.akt === 3 ? litterRoster(w) : none;

// A death in the final escape tick reaches the stage after the act changes.
export function litterRoster(w) {
  const g = w.flags?.g;
  if (!g?.last || w.flags.buch?.['kap2.verwundete'] !== 'getragen') return none;
  // Earlier saves appended the wounded to Hedwig's roster and kept it intact.
  return g.litterIds ?? g.gruppe.elbing.slice(-4);
}

export const carrying = (w, u) => u.u === 'militia' && litterIds(w).includes(u.id);
export const quietSpeed = 1.1;
// Schleichen gilt je Figur (u.leis). g.leise steht nur noch in älteren Spielständen
export const marchSpeed = (w, u) => u?.leis || w.flags.g.leise ? quietSpeed : 1.5;
