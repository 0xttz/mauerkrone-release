// Alles, was die Kampfbewegungen ueber clips.js und die Stile hinaus brauchen, in der richtigen Reihenfolge. figures.js und der Zeichner des Fechtbodens laden nur diese Datei.
//   kampf-schlag.js  Hiebe und Stoesse ohne Schule, je Truppe mehrere Fassungen      kampf-wucht.js  groesserer Ausschlag fuer Schulen und Abwehr
//   kampf-schuss.js  Bogen und Armbrust ohne Schule     kampf-sturz.js  Stuerze und Endlagen     kampf-mass.js   Rechnen mit Haltungen (auch fuer kampffolgen.js)
import './stile.js';
import './kampf-wucht.js';
import './kampf-sturz.js';
export { FECHT, STILE } from './stile.js';
import { SCHLAG as NAH } from './kampf-schlag.js';
import { SCHUSS } from './kampf-schuss.js';
export const SCHLAG = { ...NAH, ...SCHUSS }; // gilt nach FECHT und vor den Schulen
