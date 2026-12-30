// Holt die gebackenen Figuren (assets/figuren/), die eine Partie braucht, und nur die (js/data/tracht.js). Fehlt eine Datei, bleiben die alten Figuren.
//   await trachtenFuer(w, dazu)   vor dem Aufbau: Volk, Aufgebot, die Trachten der Bauherren passend zum Jahr und alles, was schon auf der Karte steht. dazu = Figuren, die erst in einer Zwischenszene auftreten
//   trachtenNach(w)         in jedem Bild: Kommt ein Bauwerk oder eine Truppe dazu, die andere Leute braucht, werden sie nachgeladen. Ein Bauwerk meldet sich beim Setzen, bis jemand darin arbeitet, ist seine Figur da
import { ladeTrachten, setzeNetze } from '../figures.js';
import { trachtDatei, IMMER, PAKETE, FRAU, MANN } from '../../data/tracht.js';
import { firngauTracht } from '../../data/firngau-tracht.js';
import { BLD } from '../../data/buildings.js';
import { UNITS } from '../../data/units.js';
import { JOB_KIND } from '../../data/kinds.js';
import { heute, ausZahl } from '../../sim/preussen-kalender.js';
const DA = new Map(), FEHLT = new Set(); // Datei → Namen ihrer Netze
const DATEI = new Map(Object.entries(PAKETE).flatMap(([d, L]) => L.map(k => [k, d]))), DAZU = { chapel: ['healer'], church: ['healer'], minster: ['healer'], abbey: ['healer'], court: ['lady'], guild: ['lady'], stage: ['minstrel'], camp: ['bandit', 'poacher'], keep: ['lord'] };
// Bauwerk → Dateien der Leute, die dort arbeiten oder ausgehoben werden
const HAUS = new Map(Object.keys(BLD).map(t => [t, [...new Set([JOB_KIND[t], ...(DAZU[t] || []), ...(BLD[t].recruit || []).map(u => UNITS[u].kind)].map(k => DATEI.get(k)).filter(Boolean))]]));
function braucht(w) { const S = new Set(); for (const u of w.units) { const d = DATEI.get(u.kind), q = u.u === 'civ' && DATEI.get((u.fem ? FRAU : MANN)[u.kind]?.[0]); if (d) S.add(d); if (q) S.add(q); } for (const b of w.blds) if (b) for (const d of HAUS.get(b.t) || []) S.add(d); for (const k of w.zeigt || []) { const d = DATEI.get(k); if (d) S.add(d); } return S; }
const lade = (d, ruhig) => ladeTrachten(d, ruhig).then(n => DA.set(d, n), e => { FEHLT.add(d); console.warn('Tracht fehlt: ' + e.message); });
export async function trachtenFuer(w, dazu = []) {
  const z = heute(w), jahr = Number.isFinite(z) ? ausZahl(z).jahr : parseInt(w.opt?.tagebuch?.ab), will = new Set([...IMMER, ...braucht(w), ...dazu.map(k => DATEI.get(k)).filter(Boolean), ...w.pl.map(p => p && trachtDatei(p.partei, jahr)).filter(Boolean)]);
  if (firngauTracht(w.mission?.id)) will.add('firngau');
  FEHLT.clear(); if (!w.neben) for (const [d, namen] of DA) if (!will.has(d)) { for (const n of namen) setzeNetze(n, null); DA.delete(d); }
  await Promise.all([...will].filter(d => !DA.has(d)).map(d => lade(d)));
}
let zuletzt = 0, laeuft = false;
export function trachtenNach(w) {
  const t = performance.now(); if (laeuft || t - zuletzt < 500) return; zuletzt = t; for (const d of braucht(w)) if (!DA.has(d) && !FEHLT.has(d)) { laeuft = true; lade(d, true).then(() => { laeuft = false; }); return; }
}
