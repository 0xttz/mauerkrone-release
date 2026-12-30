// Bauabschnitte der Ringmauer. An einer Burg wurde über Jahrzehnte gebaut: Alle sechs bis acht Kacheln wechseln Stein, Höhe und Beiwerk.
// Reine Funktion des Orts, der Kartensaat und der Bauweise. Darum braucht der Spielstand kein neues Feld, und Simulation (setWall), Burgplaner (raise) und Bild rechnen dasselbe.
// Gilt nur für die Ringmauer, nicht für niedrige Mauer und Palisade. Regeln: Burgenbuch, Abschnitt 4.
import { hash2 } from '../core/rng.js';

const WEIT = 7, { floor } = Math; // Felder wie auf einem Schachbrett, jede Grenze um höchstens eine Kachel gestreut: Auf geraden Mauern ist ein Abschnitt 6 bis 8 Kacheln lang, also hat jede Gerade ab neun Kacheln eine Naht mit Stufe
export const TIEFER = [-0.25, -0.25, -0.5, -0.5, -0.5]; // Wehrgang der älteren Abschnitte gegenüber den jüngeren. Nie höher als die Bauart, sonst passt das Ebenhoch nicht mehr
const GLATT = new Set(['orden']); // Bauweisen, die ihre Vierecke in einem Zug hochzogen: ein einziger Abschnitt, gleiche Höhe, gerade Flucht. So bleibt auch die Marienburg, wie sie ist
export const glatt = bauweise => GLATT.has(bauweise);
export const QUADER = 0, BRUCH = 1, PUTZ = 2, STOCK = 3; // Haut eines Abschnitts: Quader, Bruchstein, Bruchstein mit Resten von Kalkputz, alte Mauer aus Bruchstein mit zugesetzten Zinnen und später aufgestockt

const grenze = (q, s) => q * WEIT + (hash2(q, 1, s) < 0.5 ? 0 : 1), feld = (v, s) => { const q = floor(v / WEIT); return v < grenze(q, s) ? q - 1 : q; };

// -> { nr, dh: Höhe des Wehrgangs gegenüber der Bauart, haut, ton: [r, g, b] Faktoren der Steinfarbe, hurde: 0|1, strebe: 0|1 }
export function abschnitt(x, z, saat = 0, bauweise = null) {
  if (glatt(bauweise)) return { nr: 0, dh: 0, haut: QUADER, ton: [1, 1, 1], hurde: 0, strebe: 0 };
  const s = (saat % 60013) | 0, sx = s + 21, sz = s + 22, a = feld(x, sx), b = feld(z, sz), alt = (a + b) & 1, h = n => hash2(a, b, s + n), tief = (p, q) => ((p + q) & 1 ? TIEFER[floor(hash2(p, q, s + 13) * 5)] : 0);
  // Nachbarn wechseln sich ab: hier das jüngere Stück, voll hoch und meist hell, daneben das ältere, niedriger und dunkler. Wo sich vier Felder treffen, liegt ein Absatz auf mittlerer Höhe, sonst hätten schräge Mauern dort eine einzelne Zahnlücke
  let dh = tief(a, b); const i = x === grenze(a, sx) ? -1 : x === grenze(a + 1, sx) - 1 ? 1 : 0, j = z === grenze(b, sz) ? -1 : z === grenze(b + 1, sz) - 1 ? 1 : 0; if (i && j) dh = dh / 2 + (tief(a + i, b) + tief(a, b + j)) / 4;
  const v = h(16), haut = alt ? (v < 0.55 ? BRUCH : v < 0.8 ? PUTZ : QUADER) : v < 0.45 ? QUADER : v < 0.78 ? STOCK : PUTZ, art = h(15), g = h(14), w = h(17) - 0.5;
  const hell = haut === PUTZ ? 1.08 + 0.1 * g : alt ? 0.42 + 0.24 * g * g : 1.08 + 0.12 * g, warm = haut === PUTZ ? -0.03 + 0.05 * w : alt ? -0.04 + 0.14 * w : 0.04 + 0.16 * w; // altes Mauerwerk grau und dunkel, junges hell und ocker. Am Spielbild eingestellt: Regenläufer und Sonne schlucken die Hälfte, aus Abstand 80 bleiben 13 Stufen Helligkeit (L*) zwischen Nachbarn
  return { nr: (a & 1023) * 1024 + (b & 1023), dh, haut, ton: [hell * (1 + warm), hell, hell * (1 - 1.5 * warm)], hurde: art < 0.2 ? 1 : 0, strebe: art > 0.2 && art < 0.54 ? 1 : 0 };
}
