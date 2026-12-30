// Salven: Die Rechnung lässt ein ganzes Fähnlein im selben Takt schießen. Im Bild hebt und löst jeder einen Augenblick früher oder später, der Pfeil verlässt die Sehne genau dann, wenn die Hand sie loslässt (sturm-treffer.js, wurf()).
// Er kommt trotzdem auf die Zehntelsekunde an, wann die Rechnung es sagt: Was er später losfliegt, fliegt er kürzer.
import { hash2 } from '../core/rng.js';
import { UNITS } from '../data/units.js';

export const LOS = 0.13; // Sekunden, um die der Letzte später löst als der Erste
export const losVon = (id, takt) => LOS * hash2(id, takt, 5);
// Der Meisterschuss einer Schule heißt 'feat' wie der Meisterhieb. Bei Schützen löst sich dabei derselbe Pfeil
const schuetze = u => { const r = UNITS[u.u]?.rtype; return r === 'arrow' || r === 'bolt'; };
// So viele Sekunden hängt die gezeigte Bewegung hinter dem gemeldeten Beginn her. m.an, m.anT = Bewegung im Bild und ihr Takt
export const versatz = (u, m) => { const a = m.an; return a === 'shoot' || a === 'xshoot' || a === 'feat' && schuetze(u) ? losVon(u.id, m.anT) : a === 'aim' ? 0.09 * hash2(u.id, m.anT, 7) : 0; };
