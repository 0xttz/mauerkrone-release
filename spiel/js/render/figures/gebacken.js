// Fertige Netze nach Namen, dazu die Ansichten, die sie zeigen. Eigene Datei ohne Ladekreis: figures.js lädt die Tiere und die Tiere legen ihre Netze hier ab, bevor die erste Ansicht entsteht.
// Bitte nichts importieren, was figures.js, beasts.js, pferd-netz.js oder tier-netz.js braucht. Vorher warteten die Tiere per import() auf figures.js, das auf sie wartete, und das WebKit der Mac-App kam dabei durcheinander.
export const GEBACKEN = new Map(), ANSICHTEN = new Set();
// Namen und Eckenformat stehen in figures.js bei ladeTrachten(). null nimmt ein Netz wieder heraus
export function setzeNetze(id, Q) { if (Q) GEBACKEN.set(id, Q); else GEBACKEN.delete(id); melde([id]); }
export function melde(L) { const ids = new Set(L); for (const v of ANSICHTEN) { if (L.some(id => id.includes('@'))) v.trachten(); for (const g of v.groups) if ((ids.has(g.id) || ids.has(g.def.von)) && g.L) g.open(); } }
