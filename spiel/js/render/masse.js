// Gemeinsame Maße am Mauerwerk. Wer Zinnen, Leitern oder das Ebenhoch zeichnet, liest sie von hier.
export const ZINNE = 0.92; // Oberkante der Zinnen über dem Wehrgang der Ringmauer, in Kacheln (mannshoch, docs/KUNST.md). Nur Darstellung

// Türme und Tore dürfen vom Maß ihrer Bauart abweichen. Alles freiwillig, fehlt ein Feld, gilt die Bauart:
//   b.top          Höhe der Plattform über dem Grund statt BLD[b.t].top
//   b.mass         { kx, kz }: Breite und Tiefe des Baukörpers im Verhältnis zur Bauart (1 = wie immer), auch als Halbmesser runder Türme
import { BLD } from '../data/buildings.js';
export const hoch = b => b.top ?? BLD[b.t]?.top ?? 0;
export const skala = b => { const t = BLD[b.t]?.top || 1; return [b.mass?.kx ?? 1, (b.top ?? t) / t, b.mass?.kz ?? b.mass?.kx ?? 1]; };
