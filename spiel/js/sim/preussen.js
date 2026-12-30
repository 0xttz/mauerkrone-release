// Preußen-Kampagne, Verteiler: Kalender, Fragen mit Antwort und Frist, das Buch der Entscheidungen und die Spielmittel der Kapitel.
// Rein wie die übrige Simulation. Alles steht in w.flags (pr, kal, fragen, buch und je Kapitel ein eigenes Fach) und wird mitgespeichert.
//   Mission: spielmittel: 'hunger' · fragen: { id: { who, txt, wahl: [{ n, d, tun: [Taten], buch }], sonst: Nummer, frist: Takte } }
//   Taten:   { a: 'frage', id } · { a: 'buch', k, v } · { a: 'kalender', ab, tag } · { a: 'mittel', … } geht an das Spielmittel
//   Ziele:   { k: 'datum', ab } · { k: 'buch', b: Schlüssel, v } · { k: 'mittel', f: Feld, n } liest eine Zahl des Spielmittels
//   Befehle: { t: 'antwort', id, wahl } · { t: 'pr', was, … } geht an das Spielmittel
//   weltbild(w, ctx) liefert, was in der Landschaft markiert wird; tafel(w) liefert alles, was die Oberfläche zeigt; abrechnung(w) die Schlusszeilen
import { MEHR, run } from './mission.js';
import { stelle, seit, heute, datumText, ausZahl } from './preussen-kalender.js';
import * as HUNGER from './preussen-hunger.js';
import * as TON from './preussen-ton.js';
import * as GLOCKE from './preussen-glocke.js';

export const MITTEL = { hunger: HUNGER, glocke: GLOCKE, ton: TON };
const mittel = w => MITTEL[w.flags.pr];
for (const k in MITTEL) MEHR.start[k] = (w, m) => { w.flags.pr = k; w.flags.fragen = []; w.flags.buch = Object.fromEntries(Object.entries(w.opt.buch || {}).filter(([q]) => !q.startsWith(`kap${m.kapitel}.`) && !q.endsWith('.stumm'))); /* was in diesem Kapitel entschieden wird, ist noch offen, auch beim zweiten Mal */ const c = w.opt.kalender; if (c) stelle(w, c.ab, c.tag); MITTEL[k].start(w, m); };

Object.assign(MEHR.ziel, {
  datum: (w, c) => [seit(w, c.ab) ? 1 : 0, 1],
  buch: (w, c) => [w.flags.buch?.[c.b] === c.v ? 1 : 0, 1],
  mittel: (w, c) => [mittel(w)?.wert(w, c.f) ?? 0, c.n ?? 1],
});
Object.assign(MEHR.tat, {
  frage: (w, a) => stelleFrage(w, a.id),
  buch: (w, a) => { (w.flags.buch ||= {})[a.k] = a.v; },
  kalender: (w, a) => stelle(w, a.ab, a.tag),
  mittel: (w, a, p) => mittel(w)?.tat(w, a, p),
});

export function stelleFrage(w, id) { const F = w.mission?.fragen?.[id]; w.flags.fragen ||= []; w.flags.buch ||= {}; /* geht auch in Missionen ohne eigenes Spielmittel */ if (!F || w.flags.fragen.some(q => q.id === id)) return; w.flags.fragen.push({ id, t: w.t, bis: w.t + (F.frist || 900) }); w.emit('frage', { id }); w.sfx('horn_attack'); }
function antworte(w, id, i, selbst) {
  const F = w.mission?.fragen?.[id], k = w.flags.fragen.findIndex(q => q.id === id), A = F?.wahl[i]; if (k < 0 || !A) return { ok: false, why: 'Diese Frage stellt niemand mehr' }; if (A.kostet && (mittel(w).wert(w, 'gold') || 0) < A.kostet) return { ok: false, why: `Es fehlen ${A.kostet} Mark` };
  w.flags.fragen.splice(k, 1); if (A.buch) w.flags.buch[A.buch[0]] = A.buch[1]; if (!selbst) w.flags.buch[id + '.stumm'] = 1; for (const a of A.tun || []) run(w, a); return { ok: true };
}
export function tickPreussen(w) { if (w.over) return; if (w.t % 10 === 5) for (const q of [...w.flags.fragen]) if (w.t >= q.bis) antworte(w, q.id, w.mission.fragen[q.id].sonst ?? 0, false); mittel(w)?.tick(w); if (w.t % 10 === 5) licht(w); }
// Die Sonne der Bühne geht um 5:24 auf und um 19:36 unter, in Preußen geht sie im Januar gegen halb fünf unter. Hier wird die Uhr auf den Lauf der Sonne umgerechnet (54,7 Grad Nord, julianischer Kalender: im 13. Jahrhundert sieben Tage hinter unserem)
export function lichtstunde(z) {
  const d = ausZahl(z), n = (d.monat - 1) * 30.4 + d.tag + 7, neig = -0.409 * Math.cos(2 * Math.PI * (n + 10) / 365.25), bogen = Math.acos(Math.max(-1, Math.min(1, -Math.tan(0.955) * Math.tan(neig)))) * 12 / Math.PI + 0.1, auf = 12 - bogen, ab = 12 + bogen, h = (z - Math.floor(z)) * 24;
  return h >= auf && h <= ab ? 5.4 + (h - auf) / (ab - auf) * 14.2 : (19.6 + ((h - ab + 24) % 24) / (24 - ab + auf) * 9.8) % 24;
}
// Zählt eine Uhr mit, richtet sich das Licht nach ihr: Eine Nacht ist dann auch dunkel
function licht(w) { const k = w.flags.kal; const x = w.flags.wx; if (k && x && !x.lock && (x.k === 'snow' || x.want === 'snow')) { const m = ausZahl(heute(w)).monat; if (m > (w.flags.h ? 2 : 3) && m < 11) Object.assign(x, { k: 'clear', a: 0, want: 'clear' }); } /* Monate vergehen hier in einer halben Minute, ein Schneewetter soll nicht bis in den Mai reichen */ if (k && k.tag > 2500) { w.opt.hour = +lichtstunde(heute(w)).toFixed(2); w.flags.uhr = 1; } else if (w.flags.uhr) { w.flags.uhr = 0; delete w.opt.hour; } }
export function preussenCmd(w, p, c) { if (p.id !== 0) return null; if (c.t === 'antwort' && w.flags.fragen) return antworte(w, c.frage, c.wahl, true); if (c.t === 'pr' && w.flags.pr) return mittel(w).befehl(w, c); return null; }

// ctx = { sel: [gewählte Einheiten] }, damit leiste je Auswahl zeigen kann, was eingerastet ist. Fehlt in Node
export function tafel(w, ctx = { sel: [] }) {
  const M = mittel(w); if (!M && !w.flags.fragen?.length) return null; const T = M?.tafel(w, ctx), q = w.flags.fragen[0], F = q && w.mission.fragen[q.id];
  return { ...(T ? { datum: datumText(w, T.uhr), ...T } : { nurFrage: 1 }), frage: F ? { id: q.id, who: F.who, txt: F.txt, ort: F.ort || null, wahl: F.wahl.map(a => ({ n: a.n, d: a.d })), rest: Math.max(0, q.bis - w.t), sonst: F.sonst ?? 0 } : null };
}
// Was das Kapitel in der Landschaft zeigt: Marken, Wege, Kreise, Zeichen über Figuren. Reines JSON, wird nicht gespeichert.
//   ctx = { bau: Bauart, die gerade gesetzt wird, oder null, bei: { x, z } Mitte der Bauvorschau oder null, sel: [gewählte Einheiten] }
//   → { marken: [{ x, z, n, art: 'ziel' | 'ort' | 'gefahr', r?, id?, pfeil?: auch ohne 'ziel' ein Randpfeil }],
//       wege: [{ pts: [[x, z], …], art: 'streife' | 'weg' | 'feind' | 'moeglich' | 'grenze', n? }],
//       kreise: [{ x, z  oder  id: Einheit, r, art: 'sicht' | 'sicht-nah' | 'wacht' | 'hoer' | 'bau-ok' | 'bau-nein', n? }],
//       zeichen: [{ id: Einheit, z: 'liegt' | 'gesehen' | 'knapp' | 'horcht' | 'schlaeft', wert?: 0..1 }],
//       umriss: [[x, z], …] Kacheln eines Zauns der Reihe nach, die Palisade fährt sie nach (js/ui/controls.js),
//       bauGrund: 'zu weit von der Burg' }   Einwand gegen den Platz ctx.bei, steht am Zeiger   alle Felder optional
// Kapitel ohne eigene Funktion zeigen die Orte ihrer Tafel. Gezeichnet wird in js/ui/hud-marken.js
export function weltbild(w, ctx = { bau: null, bei: null, sel: [] }) {
  const M = mittel(w); if (!M) return null; if (M.weltbild) return M.weltbild(w, ctx) || {};
  return { marken: (M.tafel(w)?.orte || []).map(({ x, z, n }) => ({ x, z, n, art: 'ort' })) };
}
export const abrechnung = w => mittel(w)?.abrechnung(w) || [];
