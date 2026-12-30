// Kalender der Preußen-Kampagne: julianisch, mit Wochentag und Uhrzeit. Ein Kapitel darf in Abschnitten verschieden schnell laufen und dazwischen springen.
//   w.flags.kal = { d: Tageszahl zu Beginn des Abschnitts (Bruchteil = Uhrzeit), t: Takt des Beginns, tag: Takte je Tag }
//   Mission: opt.kalender = { ab: '1261-12-01' oder '1262-01-21 16:15', tag }      Tat: { a: 'kalender', ab, tag }      Ziel: { k: 'datum', ab: '1262-01-21 16:15' }
const WT = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'], MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
// julianische Tageszahl (Mittag), Montag = 0 nach Rest durch 7
export function tagZahl(s) { const m = /^(\d+)-(\d+)-(\d+)(?: (\d+):(\d+))?$/.exec(s); if (!m) return NaN; const [, J, M, T, h = 0, q = 0] = m.map(Number), a = Math.floor((14 - M) / 12), y = J + 4800 - a, k = M + 12 * a - 3; return T + Math.floor((153 * k + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083 + ((h || 0) + (q || 0) / 60) / 24; }
export function ausZahl(z) {
  const n = Math.floor(z + 1e-9), c = n + 32082, d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153), f = Math.max(0, z - n) * 24;
  const tag = e - Math.floor((153 * m + 2) / 5) + 1, monat = m + 3 - 12 * Math.floor(m / 10), jahr = d - 4800 + Math.floor(m / 10), std = Math.floor(f + 1e-6), min = Math.floor((f - std) * 60 + 1e-3); return { jahr, monat, tag, std, min: Math.max(0, min), wt: WT[n % 7], z };
}
// Neuer Abschnitt ab jetzt. Die alten bleiben in kal.alt stehen, damit Chronik und Verläufe auch frühere Takte richtig datieren
export const abschnitt = (w, d, tag) => { const k = w.flags.kal, alt = k ? [...(k.alt || []), [k.d, k.t, k.tag]].filter(q => q[1] < w.t) : []; w.flags.kal = { d, t: w.t, tag, alt }; };
export const stelle = (w, ab, tag) => abschnitt(w, tagZahl(ab), tag);
export const heute = w => { const k = w.flags.kal; return k ? k.d + (w.t - k.t) / k.tag : NaN; };
// Tageszahl zu einem früheren Takt
export function tagBei(w, t) { const k = w.flags.kal; if (!k) return NaN; const A = [...(k.alt || []), [k.d, k.t, k.tag]]; let i = A.length - 1; while (i > 0 && A[i][1] > t) i--; const [d, t0, tag] = A[i]; return d + (t - t0) / tag; }
export const datumBei = (w, t) => { const d = ausZahl(tagBei(w, t)); return `${d.tag}. ${MON[d.monat - 1]} ${d.jahr}`; };
// Höchstens sechs Marken für eine Zeitachse, ohne zweimal dasselbe zu sagen
export function marken(w, a, b) { const weit = tagBei(w, b) - tagBei(w, a) > 90, L = []; for (let i = 0; i < 6; i++) { const t = a + (b - a) * (i + 0.5) / 6, d = ausZahl(tagBei(w, t)), s = weit ? `${MON[d.monat - 1].slice(0, 3)} ${d.jahr}` : `${d.tag}. ${MON[d.monat - 1]}`; if (L.at(-1)?.[1] !== s) L.push([t, s]); } return L; }
export const seit = (w, ab) => heute(w) + 1e-9 >= tagZahl(ab);
// Jahr, Jahreszeit und Monat für die übrige Simulation (März = 0, Winter = 3, wie World.time)
export function kalenderZeit(w) { const d = ausZahl(heute(w)), m = (d.monat + 9) % 12; return { year: d.jahr, season: Math.floor(m / 3), month: m, week: Math.floor(w.t / 240), f: (m + (d.tag - 1) / 31) / 12 }; }
// uhr: 1 mit Uhrzeit (nur sinnvoll, wenn ein Tag Minuten dauert)
export function datumText(w, uhr) { const h = heute(w); if (!Number.isFinite(h)) return ''; const d = ausZahl(h); return `${d.wt}, ${d.tag}. ${MON[d.monat - 1]} ${d.jahr}` + (uhr ? `, ${d.std}:${String(d.min).padStart(2, '0')} Uhr` : ''); }
