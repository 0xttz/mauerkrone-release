// Handwerkszeug fuer Missionen: kurze Schreibweisen fuer Reden, Ziele, Ausloeser und Lernschritte. Ergebnis sind reine Daten (JSON).
import { WEEK, SEASON, YEAR } from '../balance.js';
import { aiPlayer, LORDS } from '../lords.js';

export const wo = n => Math.round(n * WEEK / 10) * 10;                                    // Wochen -> Ticks
export const zeit = (jahr, jz = 0, n = 0) => jahr * YEAR + jz * SEASON + wo(n);            // Kalenderbeginn: 0 = Fruehling 1250, jz 0..3
export const B = 'beraterin', U = 'burgwart';
export const R = (who, txt, mood) => (mood ? { who, txt, mood } : { who, txt });           // Rede in Brief und Nachwort
export const Z = (k, txt, o) => ({ k, txt, ...o });                                        // Ziel mit Anzeigetext
export const sag = (who, txt, x, z) => (x === undefined ? { a: 'say', who, txt } : { a: 'say', who, txt, x, z });
export const welle = (who, units, o) => ({ a: 'wave', who, units, ...o });
export const flagge = (f, n = 1) => ({ a: 'flag', f, n });
export const neu = goal => ({ a: 'goal', goal });                                          // weiteres Ziel nachreichen
export const um = (n, ...tun) => ({ at: Math.max(10, wo(n)), do: tun });                   // zur Woche n
export const wenn = (bed, ...tun) => ({ if: bed, do: tun });
export const nach = (bed, n, ...tun) => ({ if: bed, after: wo(n), do: tun });              // n Wochen nachdem bed zutraf
export const alle = (...of) => ({ k: 'all', of }), eins = (...of) => ({ k: 'any', of }), gesetzt = (f, n = 1) => ({ k: 'flag', f, n });
// alle fremden Kaempfer von who geschlagen, aber erst, wenn die Flagge f gesetzt ist (sonst gilt das Ziel vor der ersten Welle als erfuellt)
export const weg = (who, f, id) => alle(gesetzt(f), eins({ k: 'clear', who, id }, gesetzt(f + 'Aus')));
// Nachzuegler verstecken sich gern im Wald: Wer n Wochen nach f noch uebrig ist, gibt auf. Gehoert als ...rest(…) in die Ausloeser
export const rest = (who, f, id, n, ...tun) => [nach(gesetzt(f), n, flagge(f + 'Um')), wenn(alle(gesetzt(f + 'Um'), { k: 'clear', who, id, below: true }), ...tun, flagge(f + 'Aus'))];
export const frist = (n, txt) => ({ k: 'time', n: wo(n), txt });                           // Niederlage nach n Wochen, die Oberflaeche zeigt die Restzeit

// Wiederkehrende Ausloeser: feuern, sobald bed zutrifft, und danach fruehestens nach n Wochen wieder
export const immer = (bed, n, ...tun) => ({ if: bed, wieder: wo(n), do: tun });
// ACHTUNG: sofern(bed, ...tun) setzt { ohne: bed } -> Taten entfallen, SOBALD/SOLANGE bed gilt ("außer wenn bed")!
// Fuer neue Missionen lieber den eindeutigen Namen solangeNicht(bed, ...tun) verwenden.
export const sofern = (bed, ...tun) => tun.map(t => ({ ...t, ohne: bed }));
export const solangeNicht = sofern;
export const unter = (k, n, o) => ({ k, n, below: true, ...o }), fehlt = (b, ...mehr) => { const L = [b, ...mehr].map(t => ({ k: 'bldgone', who: 0, b: t })); return L.length > 1 ? eins(...L) : L[0]; };

// Lernschritte: jeder Schritt { say, z: Ziel, who?, tun?: Taten nach Erfuellung, vor?: Taten zu Beginn, braucht?: [Bauten], mahn?: Satz }. Ein erfuelltes Ziel ruft das naechste auf.
// Wer einen Schritt schon vorher erledigt hat, hoert die Anweisung dazu nicht mehr. Reisst jemand ab, was ein Schritt braucht, erinnert der Satz mahn daran.
export function schritte(L, ende = []) {
  const trig = [], an = i => { const s = L[i], T = [sag(s.who || B, s.say, s.x, s.z), ...(s.vor || [])]; if (i && !s.z.hold) { const { txt, hint, ui, kurz, ...bed } = s.z; T[0].ohne = bed; } if (s.braucht) { T.push(flagge('schritt' + i)); trig.push(immer(alle(gesetzt('schritt' + i), fehlt(...s.braucht)), 3, sag(s.who || B, s.mahn))); } return T; };
  const bau = i => { const s = L[i]; return { ...s.z, do: [...(s.braucht ? [flagge('schritt' + i, 0)] : []), ...(s.tun || []), ...(i + 1 < L.length ? [...an(i + 1), neu(bau(i + 1))] : ende)] }; };
  const goals = [bau(0)]; return { goals, trig: [{ at: 10, do: an(0) }, ...trig] };
}

// Ankunftstor am Kartenrand. Wellen erscheinen bis vier Kacheln daneben, deshalb wird der Platz ringsum gleich mit geebnet
export const tor = (x, z) => [{ op: 'flat', x, z, r: 7 }, { op: 'gate', x, z }];

// Spieler. Der Mensch ist immer Nummer 0; Name, Farbe und Wappen traegt das Menue ein
export const ich = o => ({ ai: null, team: 0, ...o });
export const herr = (lord, lvl, o) => aiPlayer(lord, lvl, o);                              // Burgherr mit eigenem Kopf (KI)
// Burgherr nach Drehbuch: ohne Burg und Volk, stellt nur die Truppen seiner Wellen
export const statist = (lord, o) => ({ name: LORDS[lord].n, sex: LORDS[lord].sex, lord, color: LORDS[lord].color, arms: LORDS[lord].arms, ai: null, nokeep: true, start: 99, ...o });
