// Bauten und Waren im Satz: „das Backhaus mitgebaut“ statt „mitgebaut: Backhaus“. Nur Sprache, keine Spielwerte.
//   wen('bakery') → 'das Backhaus'     bauwer('stock') → 'der Lagerplatz'     menge('hide', 1) → '1 Haut'     mehrere('hide') → true, es heißt also „es fehlen Häute“
import { BLD } from './buildings.js';
import { GOODS } from './goods.js';
import { UNITS } from './units.js';

const DER = 'lookout turret towerSq towerRd brazier oil kennel ballista stock quarry market granary orchard cabbage dairy piggery hopyard vineyard well stocks cage dungeon garden maypole shrine pond fountain bannerpole tourney stable hamlet steinofen speicherkran'.split(' '), DIE = 'keep stairs bridge towerGr pit mangonel forester ironmine pitchery hunter fisher mill tanner sheep weaver bees winepress firewatch chapel church guardhouse kitchen bower stage tithe armoury barracks'.split(' ');
const GESCHLECHT = Object.fromEntries([...DER.map(t => [t, 'm']), ...DIE.map(t => [t, 'f'])]); // alles andere ist sächlich
// Betriebe, die im Baupult nach ihrem Meister heißen, und was sich sonst nicht von selbst beugt: [wen, wer]
const gleich = s => [s, s], EIGENS = {
  house: gleich('ein Wohnhaus'), gate2: gleich('das Große Torhaus'), logs: gleich('die Rollstämme'), hain: ['den Heiligen Hain', 'der Heilige Hain'], woodcutter: gleich('die Holzfällerhütte'), smith: gleich('die Waffenschmiede'), bowyer: gleich('die Werkstatt des Bogners'), shafter: gleich('die Werkstatt des Schäfters'), armourer: gleich('die Werkstatt des Harnischmachers'),
  chandler: gleich('die Werkstatt des Kerzenziehers'), healer: gleich('das Haus der Heilerin'), nightman: gleich('die Hütte des Grubenräumers'), ratter: gleich('die Hütte der Rattenfängerin'),
};
const form = (t, i) => EIGENS[t]?.[i] || `${GESCHLECHT[t] === 'm' ? ['den', 'der'][i] : GESCHLECHT[t] === 'f' ? 'die' : 'das'} ${BLD[t]?.n || 'Haus'}`;
export const wen = t => form(t, 0), bauwer = t => form(t, 1);

const EINS = { hide: 'Haut', robe: 'Gewand', candle: 'Kerze', grape: 'Traube', apple: 'Apfel', bow: 'Bogen', xbow: 'Armbrust', spear: 'Spieß', pike: 'Langspieß', mace: 'Streitkolben', sword: 'Schwert', leather: 'Lederharnisch', mail: 'Kettenpanzer', horse: 'Pferd' }; // was man zählt; der Rest wird gemessen
export const mehrere = g => g in EINS;
export const menge = (g, n) => { const s = n > 0 ? Number(n.toFixed(1)).toLocaleString('de-DE') : ''; return `${s ? s + ' ' : ''}${(s === '1' && EINS[g]) || GOODS[g]?.n || g}`; };
export const reiheVon = L => L.join(', ').replace(/, ([^,]*)$/, ' und $1');
export const alsWas = u => (u === 'militia' ? 'zum Bauernaufgebot' : 'als ' + (UNITS[u]?.n || 'Soldat')); // „als Bogenschütze ausgehoben“
