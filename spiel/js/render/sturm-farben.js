// Farbe von Splittern, Brocken und Staub nach der Bauweise des Bauherrn. null = Kalkstein, dann gelten die Farben des Bausteins.
//   gestein(w, pl)      Spieler, dem die Mauer oder der Bau gehört(e)
//   gesteinAn(w, i, pl) Kachel einer Mauer; ist sie eben gefallen, zählt der Nachbar
import { lin } from './kit.js';
import { P } from './palette.js';
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), hell = (c, k) => c.map(v => Math.min(1, v * k));
const Z = P.brick, KALK = lin('#d9cdb8'), KALKD = lin('#bcad93'), E = lin('#7a6248');
// Ziegelmehl liegt heller und rötlicher in der Luft als der Stein selbst, ganz rot wäre es Farbe und kein Staub
const ZIEGEL = { ziegel: 1, HELL: hell(mix(Z, KALKD, 0.28), 1.25), ROCKS: [hell(Z, 1.3), hell(P.brickDark, 1.15), hell(P.brickPale, 1.15), hell(Z, 0.95)], KALK: mix(KALK, hell(Z, 1.9), 0.42), KALKD: mix(KALKD, hell(Z, 1.6), 0.5) };
const ERDE = { HELL: hell(E, 1.5), ROCKS: [E, hell(E, 0.75), hell(E, 1.3), hell(E, 1.05)], KALK: mix(KALKD, E, 0.55), KALKD: mix(KALKD, E, 0.7) };
const ART = { orden: ZIEGEL, danzig: ZIEGEL, prussen: ERDE, litauen: ERDE };
export const gestein = (w, pl) => ART[w.pl?.[pl]?.bauweise] || null;
export function gesteinAn(w, i) { for (const d of [0, 1, -1, w.N, -w.N]) if (w.wown[i + d] >= 0) return gestein(w, w.wown[i + d]); return null; }
