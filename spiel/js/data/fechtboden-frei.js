// Was vom Fechtboden im Spiel zu sehen ist. false = in Arbeit: Die Dateien liegen da, aber kein Knopf, keine Taste und kein Satz weist darauf hin, und geladen wird der Bereich auch nicht.
//   uebung, kampf, duell, rolle   Lesezeichen im Fechtboden        partie   Ausbildung in der laufenden Partie (js/ui/fechtboden-hud.js, Lehrzeile der Uebung, Taste I). Rang, Name und Erfahrung eines Mannes sind immer zu sehen: Die bringt der Kampf
// Zum Arbeiten: Adresse mit ?werk=alles oder ?werk=kampf,rolle aufrufen. Freigeben heisst hier true setzen, mehr nicht.
export const FREI = { uebung: true, kampf: false, duell: false, rolle: false, partie: false };
const werk = new URLSearchParams(globalThis.location?.search || '').get('werk');
if (werk) for (const k in FREI) if (werk === 'alles' || werk.split(',').includes(k)) FREI[k] = true;
