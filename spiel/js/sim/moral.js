// Moral und Müdigkeit der Verbände. Eine Zahl je Verband (V.mo, 0 bis 100) mit Deckel (V.mo0), dazu V.mue (0 bis 100).
// Diese Datei rechnet nur und fällt ein Urteil. Den Abschnitt wechselt allein js/sim/verband.js. Kein Zufall: Die Schwellen sind fest, damit die Karte nicht lügt.
// Alle Werte: SCHLACHT.MORAL und SCHLACHT.MUEDE in js/data/schlacht.js. Vertrag: docs/SCHLACHT.md, Abschnitt „Schnittstelle“.
// Moral und Müdigkeit wirken nur im Verband (Absprache mit dem Fechtboden). Wer lose kämpft, kennt beides nicht.
import { UNITS } from '../data/units.js';
import { SCHLACHT as T } from '../data/schlacht.js';
import { school } from '../data/drill.js';
import { hyp } from './unit.js';

const M = T.MORAL, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const runter = (V, x) => { V.mo = clamp(V.mo - x * (1 + V.mue / T.MUEDE.moral), 0, 100); }; // Müde verlieren schneller den Mut
const rauf = (V, x) => { if (V.mo < V.mo0) V.mo = Math.min(V.mo0, V.mo + x); };
// Für verband.js: fester Abzug (verlorener Boden, abgeprallter Anritt, Salve) und fester Zuschlag. Die Zahl kommt aus SCHLACHT
export const drueckt = runter, hebt = rauf;
const kopf = V => (V.n0 >= M.klein ? V.n0 : Math.sqrt(V.n0 * M.klein)); // kleine Verbände brechen sonst am ersten Toten

// Startwert und Deckel beim Bilden. L = Leute des Verbands
export function grundmoral(w, L) {
  let m = 0, b = 0; for (const u of L) { const s = u.sc ? school(u.u, u.sc) : null; m += (M.mut[u.u] ?? M.sonst) + M.rang * (u.gr || 0) + (s ? (s.art === 'ruhig' ? M.ruhig : s.art === 'wild' ? M.wild : 0) : 0); if (u.u === 'banner') b = M.bannertraeger; }
  return clamp(m / (L.length || 1) + b, 20, 100);
}
// Weicht der Verband aus Angst (nicht, weil der Spieler ihn zurückgenommen hat), oder steht er kurz davor? Dann greift er nicht an. Dieselbe Marke wie im Urteil unten
export const wankt = V => V.mo < M.weichen || (V.ph === 'weicht' && V.bef !== 'zurueck');
// Für Karten, Banner und Ton: fest, wankt, weicht, flieht. „weicht“ und „flieht“ stehen nur da, wenn der Verband es wirklich tut
export const stufe = V => (V.ph === 'flieht' ? 'flieht' : V.ph === 'weicht' && wankt(V) ? 'weicht' : V.mo < M.wankt ? 'wankt' : 'fest');
// Faktoren aus der Müdigkeit, für Hieb, Tempo und Druck
export const schlagkraft = V => 1 - V.mue / T.MUEDE.schlag;
export const atem = V => 1 - V.mue / T.MUEDE.tempo;

// Je Takt: Müdigkeit nach Abschnitt, alles außer Rast mal Rüstungslast
export function muede(V) {
  const E = T.MUEDE, p = V.ph, d = p === 'anlauf' || p === 'flieht' ? E.lauf : p === 'gedraenge' ? E.kampf : p === 'marsch' || p === 'weicht' ? E.marsch : -E.rast;
  V.mue = clamp(V.mue + (d > 0 ? d * V.last : d), 0, 100);
}

// Sofort bei einem Treffer auf einen Mann des Verbands: verlorene Lebenskraft drückt. seite 0 vorn, 1 Flanke, 2 Rücken. fern = Geschoss
export function getroffen(w, V, u, dmg, seite, fern) {
  if (V.hp0 > 0) runter(V, M.wunde * 100 * Math.min(dmg, u.hp) / V.hp0 * (fern ? M.fernTod : 1));
  if (fern) V.bs = w.t; else { if (seite === 1) V.fl++; else if (seite === 2) V.rk++; }
}
// Sofort bei einem Toten. a = wer ihn erschlug (oder null), fern = durch ein Geschoss
export function tod(w, V, u, a, fern) {
  const x = M.tod * 100 / kopf(V) * (fern ? M.fernTod : 1) * (u.nam ? M.name : 1); runter(V, x); V.mo0 = Math.max(M.deckelMin, V.mo0 - x * M.narbe); V.vz = (V.vz || 0) + 1;
  if (u.id === V.fu) { runter(V, M.fuehrer); V.fu = 0; w.emit('verband', { id: V.id, pl: V.pl, was: 'fuehrer', x: u.x, z: u.z }); }
  if (u.id === V.ba) { runter(V, M.banner); V.ba = 0; V.baT = w.t; w.emit('verband', { id: V.id, pl: V.pl, was: 'banner', x: u.x, z: u.z }); }
}
// Der Verband A hat einen Feind erschlagen
export const sieg = A => rauf(A, M.sieg);
// Flankenstoß: A läuft an und schlägt V in Flanke oder Rücken. true = hat gewirkt (höchstens einmal je Sperre)
export function stoss(w, V, A, seite) {
  if (w.t - V.shT < M.stossSperre) return false; V.shT = w.t; runter(V, M.stoss);
  w.emit('verband', { id: V.id, pl: V.pl, was: 'flankenstoss', x: V.mx, z: V.mz, geg: A.id, seite }); return true;
}
// V flieht: Nachbarn verlieren Mut, Feinde fassen welchen. Reserven, die ruhig stehen, bleiben ruhig. Je Verband höchstens einmal je Sperre, sonst reißt eine Flucht das ganze Heer mit
export function panik(w, V) {
  for (const N of w.vb) {
    if (N === V || N.ph === 'flieht' || hyp(N.mx - V.mx, N.mz - V.mz) > M.panikWeit) continue;
    if (w.foe(N.pl, V.pl)) { rauf(N, M.jubel); continue; } if (!w.friend(N.pl, V.pl)) continue;
    if (w.t - N.paT < M.panikSperre || (N.ph === 'steht' && N.fd > M.reserve)) continue; N.paT = w.t; runter(N, M.panik);
  }
}

// Einmal je Sekunde und Verband. L = seine Leute. Liest das Feindbild (V.fd, V.nf), die Treffer in Flanke und Rücken seit dem letzten Mal (V.fl, V.rk) und die Berührung (V.kt).
// → Urteil: '' (bleibt), 'weicht', 'flieht', 'weiter' (flieht weiter, der Feind sitzt im Nacken), 'sammelt' (Flucht zu Ende), 'steht' (hat sich gefangen)
export function tickMoral(w, V, L) {
  const n = L.length || 1, kontakt = w.t - V.kt < T.LOESEN; let m = 0;
  m -= M.flanke * Math.min(1, V.fl / (n * M.anteil)) + M.ruecken * Math.min(1, V.rk / (n * M.anteil)); V.fl = 0; V.rk = 0;
  if (V.nf > n * M.ueberzahl && V.fd < M.unterNah) m -= M.unterzahl; const oben = V.nf > 0 && n >= V.nf * M.uebermacht; if (oben) m += M.oben;
  if (kontakt && V.ph === 'gedraenge') m -= M.zermuerbung;
  if (V.vz > 0) { if (V.vz >= kopf(V) * M.schreckAnteil && w.t - V.vzT > M.schreckSperre) { V.vzT = w.t; m -= M.schreck; w.emit('verband', { id: V.id, pl: V.pl, was: 'schrecken', x: V.mx, z: V.mz }); } V.vz = Math.max(0, V.vz - M.schreckKlang); }
  const beschuss = w.t - (V.bs ?? -9999) < T.LOESEN; if (!kontakt && !beschuss) { if (V.ph === 'sammelt' || (V.ph === 'flieht' && V.fd > T.FLUCHT.sicher)) m += M.sammeln1; else if (V.fd > M.ruheWeit) m += M.ruhe; }
  const p = w.pl[V.pl], herr = p && w.unit(p.lordId); if (herr && hyp(herr.x - V.mx, herr.z - V.mz) < M.herrWeit) m += M.herr;
  if (!V.ba && V.baT && w.t - V.baT > M.bannerZeit && L.length) { const t = L.find(u => u.id !== V.fu) || L[0]; V.ba = t.id; V.baT = 0; m += M.bannerAuf; w.emit('verband', { id: V.id, pl: V.pl, was: 'bannerAuf', x: t.x, z: t.z }); }
  if (!V.fu && L.length) V.fu = (L.find(u => u.vs < V.W && u.id !== V.ba) || L[0]).id; // der Nächste im ersten Glied führt
  if (m < 0) runter(V, -m); else rauf(V, m);
  if (V.ph === 'flieht') { // Solange der Feind nah ist, geht es weiter. Lässt der Kartenrand das nicht zu, stellen sie sich
    if (V.fd > T.FLUCHT.sicher) return V.mo >= M.sammeln ? 'sammelt' : ''; if (oben && V.mo >= M.weichen) return 'sammelt'; const weg = hyp(V.sx - V.mx, V.sz - V.mz);
    if (weg < M.eck && w.t - V.pt > M.eckZeit) { V.mo = Math.max(V.mo, M.eckMut); V.wT = -9999; return 'sammelt'; } return weg < T.FLUCHT.sicher ? 'weiter' : '';
  }
  if (V.mo < M.flucht && !oben) return 'flieht';
  if (V.mo < M.weichen && !oben && V.ph !== 'weicht' && V.ph !== 'sammelt' && (kontakt || beschuss || V.fd < M.nah)) { if (w.t - V.wT < M.zweimal) return 'flieht'; V.wT = w.t; V.wk++; V.mo0 = Math.max(M.deckelMin, V.mo0 - M.angeschlagen); return 'weicht'; }
  if (V.ph === 'sammelt' && V.mo < M.weichen && beschuss && w.t - V.pt > M.eckZeit) return 'flieht'; // wer beim Sammeln beschossen wird, läuft weiter
  if (V.ph === 'sammelt' && V.mo >= M.wieder) return 'steht';
  return '';
}
