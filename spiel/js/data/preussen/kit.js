// Handwerkszeug für Missionen der Marienburg-Kampagne. Ergänzt js/data/missions/kit.js, liefert reine Daten.
import { KAL, tagNr, taktVon } from './kalender.js';
const machAm = k => (datum, stunde, ...taten) => (typeof stunde === 'object' ? { at: taktVon(k, tagNr(k, datum), 8), do: [stunde, ...taten] } : { at: taktVon(k, tagNr(k, datum), stunde), do: taten });
export const TAG = KAL.tag;                                                             // Takte je Tag
export const takt = (datum, stunde = 8) => taktVon(KAL, tagNr(KAL, datum), stunde);     // Takt seit Beginn (25.7., 6 Uhr)
export const am = machAm(KAL);                                                        // am('26.7.', 21, sag(…), welle(…)) → Auslöser zu Tag und Stunde
export const bisZum = (datum, stunde, txt, k = KAL) => ({ k: 'time', n: taktVon(k, tagNr(k, datum), stunde), txt }); // Niederlage zu Tag und Stunde
export const ausharren = (datum, stunde, o, k = KAL) => ({ k: 'survive', n: taktVon(k, tagNr(k, datum), stunde), ...o }); // Ziel: bis dahin durchhalten
export const mitKalender = k => { k = { ...KAL, ...k }; return { kalender: k, am: machAm(k), bisZum: (d, s, t) => bisZum(d, s, t, k), ausharren: (d, s, o) => ausharren(d, s, o, k) }; }; // eigener Beginn oder eigenes Tempo
// Taten
export const mut = (n, txt) => ({ a: 'mut', n, txt });                                  // Mut der Besatzung ändern, txt = Grund
export const ruhr = (n = 1) => ({ a: 'ruhr', n });                                      // Ruhr beginnt (1), wütet (2), endet (0)
export const aufschub = tage => ({ a: 'aufschub', n: Math.round(tage * TAG) }), pflege = n => ({ a: 'pflege', n }), entschieden = txt => ({ a: 'entschieden', txt }), szene = (id, x, z) => ({ a: 'szene', id, x, z });
export const merke = (f, n = 1) => ({ a: 'buch', f, n });                               // für spätere Kapitel notieren
export const schiffskinder = (n, x, z) => ({ a: 'units', units: { axeman: n }, x, z, sk: 1 });
export const brand = b => ({ a: 'brand', b }), ersetze = (b, durch) => ({ a: 'ersetze', b, durch });
// Bedingungen
export const mutUnter = (n, txt) => ({ k: 'mut', n, below: true, ...(txt ? { txt } : {}) });
export const mutAb = n => ({ k: 'mut', n });
export const zu = (...of) => ({ k: 'zu', of });                                        // auf allen diesen Kacheln steht wieder Mauer oder Notschanze
export const abTag = n => ({ k: 'tag', n });                                           // Tag n der Geschichte hat begonnen
export const buch = (f, n = 1) => ({ k: 'buch', f, n });                               // Notiz aus dieser oder einer früheren Mission
