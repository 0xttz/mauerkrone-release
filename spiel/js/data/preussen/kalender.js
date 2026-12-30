// Kalender der Marienburg-Kampagne: julianisch, wie man 1410 zählte. Rein, ohne DOM, von Simulation, Oberfläche und Missionen benutzt.
//   opt.tagebuch = { ab: '1410-07-25', tag: 380, stunde: 6, bis: '1410-09-19' }   tag = Takte je Tag, stunde = Uhrzeit beim ersten Takt, bis = letzter Tag, daraus wird „Tag 12 von 57“ (fehlt er bei anderem Beginn: nur „Tag 12“)
export const KAL = { ab: '1410-07-25', tag: 380, stunde: 6, bis: '1410-09-19' };
export const WT = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
export const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const f = Math.floor;

// Laufende Tageszahl und zurück, julianischer Kalender
export const tagzahl = (j, m, t) => { const a = f((14 - m) / 12), y = j + 4800 - a, q = m + 12 * a - 3; return t + f((153 * q + 2) / 5) + 365 * y + f(y / 4) - 32083; };
export const datumVon = n => { const c = n + 32082, d = f((4 * c + 3) / 1461), e = c - f(1461 * d / 4), m = f((5 * e + 2) / 153); return { j: d - 4800 + f(m / 10), m: m + 3 - 12 * f(m / 10), t: e - f((153 * m + 2) / 5) + 1 }; };
export const wochentag = n => WT[((n % 7) + 7) % 7];
const teile = s => s.split('-').map(Number), voll = k => ({ ...KAL, ...(k && k.ab && k.ab !== KAL.ab ? { bis: '' } : {}), ...(k || {}) });

// '26.7.' oder '26.7.1410' → wievielter Tag der Geschichte (0 = erster Tag)
export function tagNr(k, datum) { k = voll(k); const [j, m, t] = teile(k.ab), q = String(datum).split('.').filter(Boolean).map(Number), J = q[2] || (q[1] < m ? j + 1 : j); return tagzahl(J, q[1], q[0]) - tagzahl(j, m, t); }
// Takt, zu dem es am i-ten Tag so spät ist
export const taktVon = (k, i, stunde = 8) => { k = voll(k); return Math.max(10, Math.ceil((i * 24 + stunde - k.stunde) / 24 * k.tag - 1e-6)); };
// Was zeigt der Kalender zum Takt t? { i, nr, von, stunde, j, m, t, n, wt, wti }
export function stand(k, takt) { k = voll(k); const h = k.stunde + takt / k.tag * 24, i = f(h / 24 + 1e-9), n = tagzahl(...teile(k.ab)) + i, d = datumVon(n); return { i, nr: i + 1, von: k.bis ? tagzahl(...teile(k.bis)) - tagzahl(...teile(k.ab)) + 1 : 0, stunde: Math.max(0, h - i * 24), ...d, n, wt: wochentag(n), wti: ((n % 7) + 7) % 7 }; }
export const datumText = (s, kurz) => (kurz ? `${s.wt.slice(0, 2)}, ${s.t}. ${MON[s.m - 1]} ${s.j}` : `${s.wt}, ${s.t}. ${MON[s.m - 1]} ${s.j}`);
export const tagText = s => (s.von ? `Tag ${s.nr} von ${s.von}` : `Tag ${s.nr}`);
// Ersatz für World.time(): dieselben Felder, aber nach dem Datum. Monat 0 = März, Jahreszeit 0 = Frühling
export function weltzeit(k, takt, woche) { const s = stand(k, takt), m = (s.m + 9) % 12, lang = tagzahl(s.m === 12 ? s.j + 1 : s.j, s.m % 12 + 1, 1) - tagzahl(s.j, s.m, 1); return { year: s.j, season: f(m / 3), month: m, week: woche, f: (m + (s.t - 1 + s.stunde / 24) / lang) / 12 }; }

// Feste und Fasten zwischen Jakobi und Quatember. fast: 1 = Fasttag, fest: 1 = Feiertag mit gesungener Messe
export const FESTE = {
  '24.7.': { n: 'Vorabend von St. Jakob', fast: 1 }, '25.7.': { n: 'St. Jakob', fest: 1 }, '26.7.': { n: 'St. Anna' }, '1.8.': { n: 'St. Peter in Ketten' }, '9.8.': { n: 'Vorabend von St. Laurentius', fast: 1 }, '10.8.': { n: 'St. Laurentius', fest: 1 },
  '14.8.': { n: 'Vorabend von Mariä Himmelfahrt', fast: 1 }, '15.8.': { n: 'Mariä Himmelfahrt', fest: 1 }, '23.8.': { n: 'Vorabend von St. Bartholomäus', fast: 1 }, '24.8.': { n: 'St. Bartholomäus', fest: 1 }, '29.8.': { n: 'Enthauptung des Täufers' }, '1.9.': { n: 'St. Ägidius' },
  '8.9.': { n: 'Mariä Geburt', fest: 1 }, '14.9.': { n: 'Kreuzerhöhung', fest: 1 }, '17.9.': { n: 'Quatember', fast: 1 }, '19.9.': { n: 'Quatember', fast: 1 }, '20.9.': { n: 'Quatember', fast: 1 }, '21.9.': { n: 'St. Matthäus', fest: 1 },
};
const FLEISCH = new Set([6, 1, 3]); // sonntags, dienstags, donnerstags
export function speise(s) { const e = FESTE[`${s.t}.${s.m}.`] || null, fast = !!e?.fast || s.wti === 4; return { fest: e, feiertag: !!e?.fest || s.wti === 6, fast, fleisch: FLEISCH.has(s.wti) && !fast }; }
