// Bildnisse: gemalte Bueste vor Goldgrund oder in Wappenfarbe. portrait(id, stimmung, { size, crop: 'kopf', color })
// Gesichter: gesicht.js, Gewand und Haar: gewand.js, die Leute selbst: portraits-herren.js und portraits-leute.js
import { svg, r2 } from './pinsel.js';
import { HERREN } from './portraits-herren.js';
import { GEMALT, gemaelde } from './gemalt.js';
import { LEUTE as VOLK } from './portraits-leute.js';
const LEUTE = { ...HERREN, ...VOLK };
// Andere Namen fuer dieselben Leute
const ZWEIT = { berater: 'beraterin', schaffnerin: 'beraterin', mechthild: 'beraterin', wendelin: 'moench', abt: 'moench', kloster: 'moench', burga: 'raeuberin', raeuber: 'raeuberin', bandit: 'raeuberin', bartel: 'kaufmann', haendler: 'kaufmann', markt: 'kaufmann', utz: 'burgwart', waechter: 'burgwart', korbinian: 'vater', baumeister: 'vater', player: 'spieler' };
export const PORTRAITS = ['winrich', 'herkus', 'kestutis', 'jagiello', 'niederhof', 'meinloh', 'zwiesel', 'ortlieb', 'hiltrud', 'adelheid', 'richenza', 'volkmar', 'gerwig', 'eberwin', 'irmhild', 'beraterin', 'herzog', 'moench', 'raeuberin', 'kaufmann', 'spieler', 'spielerin', 'burgwart', 'vater', 'wagenmeister', 'unbekannt'];
const TOPF = new Map(); // fertige Gemaelde, damit wiederkehrende Koepfe nichts kosten
export function portrait(id, mood = 'neutral', o = {}) {
  if (o.color && !(typeof o.color === 'string' && /^#[0-9a-f]{6}$/i.test(o.color))) o = { ...o, color: undefined }; // die Farbe steht in gewand.js roh im Bild
  const s = o.size ?? 240, k = o.crop === 'kopf', g = GEMALT.has(id) ? id : ZWEIT[id]; if (GEMALT.has(g)) return svg(k ? '0 14 200 200' : '0 0 240 300', s, k ? s : r2(s * 1.25), gemaelde(g, k, !k, mood, o.color), { 'data-p': id, 'data-m': mood });
  const w = ZWEIT[id] || id, n = `${w}|${mood}|${o.color || ''}`; let b = TOPF.get(n);
  if (!b) { b = (LEUTE[w] || LEUTE.unbekannt)(mood, o); if (TOPF.size > 47) TOPF.delete(TOPF.keys().next().value); TOPF.set(n, b); }
  return svg(k ? '20 12 200 200' : '0 0 240 300', s, k ? s : r2(s * 1.25), k ? b.replace(/<path data-r[^>]*>/g, '') : b, { 'data-p': id, 'data-m': mood });
}
