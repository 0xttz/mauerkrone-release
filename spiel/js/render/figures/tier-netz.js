// Vieh und Wild: gebackene Netze aus assets/figuren/tiere.mkf (geschrieben von tools/tierbau.mjs), je vier Detailstufen. Gelenke und Gangarten stehen je Art in rind.js, hirsch.js, kleinvieh.js und hunde.js, der Lader ist derselbe wie beim Pferd (pferd-netz.js).
import { FigMesher, CLS, PAT } from './mesh.js';
import { tierpaket, fuege, legeNetz, strich, fein } from './pferd-netz.js';
import { BEIN } from './huftier.js';
import { setzeNetze } from './gebacken.js';
import { grob } from './grob.js';
import { ausStoff, ausForm } from './zuordnen.js';
import { zeichne, haupt, KOEPFE_ZAHL } from './tier-eigen.js';

// Name im Spiel → Netz im Paket. Fellfarbe, Zeichnung, Hoerner und Jungtiere macht das Material (tier-eigen.js, tier-fell.js), nur die Geweihe sind eigene Netze; bunt = Flecken
const TEILE = { 'cow#0': 'kuh', 'cow#1': ['kuh', 'bunt'], ox: 'ochse', deer: 'hirschkuh', ...Object.fromEntries(Array.from({ length: KOEPFE_ZAHL }, (_, i) => ['stag#' + i, 'hirsch'])), 'sheep#0': 'schaf', 'sheep#1': ['schaf', 'halb'], 'sheep#2': ['schaf', 'kahl'], 'pig#0': 'schwein', 'pig#1': ['schwein', 'bunt'], wolf: 'wolf', dog: 'hund', dachshund: 'dackel', cat: 'katze', rat: 'ratte' };
const { netz, grund } = await tierpaket('tiere');
const bunt = N => { const u = N.u.slice(); for (let i = 0; i < u.length; i += 12) if (u[i + 7] === CLS.COW || u[i + 7] === CLS.PIG) u[i + 11] = PAT.PATCH; return { ...N, u }; };
// Geschorenes Schaf: Das Vlies zieht sich zum Körper hin zusammen, Kopf und Läufe bleiben, und die Haut darunter ist heller. halb: nach einigen Wochen, die Wolle wächst nach
const weich = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const schur = (N, k) => { const f = N.f.slice(), u = N.u.slice(); for (let i = 0, n = f.length / 8; i < n; i++) { const o = 8 * i, y = f[o + 1], z = f[o + 2], m = k * weich(0.16, 0.24, y) * (1 - weich(0.20, 0.27, z + (y - 0.40) * 0.5)); f[o] *= 1 - 0.34 * m; f[o + 1] = y + (0.318 - y) * 0.30 * m; f[o + 2] = z * (1 - 0.05 * m); const w = 12 * i, h = m * 0.62; if (m > 0.02) for (let c = 0; c < 3; c++) u[w + c] = Math.round(u[w + c] + ([226, 214, 196][c] - u[w + c]) * h); } return { ...N, f, u }; };
const ARTEN = { bunt, halb: N => schur(N, 0.5), kahl: N => schur(N, 1) };
const STUFEN = {}; for (const id in TEILE) { const [n, art] = [].concat(TEILE[id]), N = netz(n); if (N) STUFEN[id] = N.stufen.map(S => zeichne(n === 'hirsch' ? haupt(S, +id.split('#')[1]) : art ? ARTEN[art](S) : S, n)); }
const wahl = Q => (fein === null ? Q : [Q[+fein]]);
for (const id in STUFEN) setzeNetze(id, wahl(STUFEN[id].map(N => ausStoff(N, true))));

// Bauplan fuer Stellen, die ein Netz selbst zusammensetzen (Stufe 2, in Node die feinste)
export const tiernetz = (id, J) => m => { const N = STUFEN[id]?.[fein === null ? grund : +fein]; if (N) legeNetz(m, N); else strich(m, J, BEIN); };
// Gespann: das gebackene Zugtier und ein gebauter Wagen in einem Netz, der Wagen wird fuer die groben Stufen einmal beim Laden vereinfacht
export function gespann(id, tier, J, wagen) {
  if (!STUFEN[tier]) return; const w = new FigMesher(J); wagen(w); const g = w.toGeometry(), a = g.attributes, W = ausForm({ f: a.position.data.array, u: a.fcol.data.array, idx: g.index.array }, 'tier'); const L = [W]; for (const [ziel, hoch] of [[520, 220], [330, 90], [95, 35]]) L.push(grob(L.at(-1), ziel, hoch)); setzeNetze(id, wahl(STUFEN[tier].map((N, i) => fuege([ausStoff(N, true), L[i]]))));
}
// Voegel baut beasts.js aus Ringen. Im Spiel sind sie fast immer kleiner als 35 Bildpunkte: dort genuegt ein Umriss aus wenigen Dreiecken, das bezahlt die Schwaerme
export function vogelnetz(id, d) { const m = new FigMesher(d.joints); d.make(m, d); const g = m.toGeometry(), a = g.attributes, L = [ausForm({ f: a.position.data.array, u: a.fcol.data.array, idx: g.index.array }, 'tier')]; for (const [ziel, hoch] of [[480, 220], [190, 90], [50, 35]]) L.push(grob(L.at(-1), ziel, hoch)); setzeNetze(id, wahl(L)); return d; }
