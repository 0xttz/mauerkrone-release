// Was ein Bau verstellt, bevor er steht: eine Tür, ein Stück Dorf, den eigenen Eingang. Verboten wird nichts, die Vorschau warnt nur (controls.js). Ein zugestelltes Tor lehnt weiter World.gateBlocked ab.
// Rein: liest die Welt, verändert nichts und würfelt nicht. Wird beim Zeigen alle 0,12 Sekunden gefragt, deshalb endet jede Flut nach GROSS Kacheln.
import { BLD } from '../data/buildings.js';
import { SPOTS } from '../data/spots/index.js';
import { MAX_SLOPE } from '../data/terrain.js';
import { WATER_Y } from '../data/balance.js';
import { ebne } from './ebnen.js';

const GROSS = 900, KLEIN = 3; // ab so vielen Kacheln gilt ein Gebiet als draußen; so kleine Winkel stören niemanden
const betritt = t => { const d = BLD[t]; return !!(d.w || d.house || d.store || d.job); };
// Mehrere gleiche Häuser werden gezählt. Bis zu drei Namen stehen alle da, darüber hinaus die ersten zwei und die Zahl der übrigen Gebäude
const MEHRERE = [[/haus$/, 'häuser'], [/hof$/, 'höfe'], [/garten$/, 'gärten'], [/platz$/, 'plätze'], [/bruch$/, 'brüche'], [/feld$/, 'felder'], [/stall$/i, m => (m === 'Stall' ? 'Ställe' : 'ställe')], [/berg$/, 'berge'], [/spann$/, 'spanne'], [/zelt$/, 'zelte'], [/ei$/, 'eien'], [/in$/, 'innen'], [/(macher|speicher|fäller|schäfter|zieher|räumer|bogner|kelter|kammer|brunnen|kammern|münster)$/i, m => m + (/kammer$|kelter$/i.test(m) ? 'n' : '')], [/wache$/, 'wachen'], [/stube$/, 'stuben'], [/schmied$/, 'schmiede'], [/markt$/i, m => (m === 'Markt' ? 'Märkte' : 'märkte')], [/burg$/, 'burgen'], [/^Kloster$/, 'Klöster'], [/e$/, 'en'], [/gericht$/i, m => m + 'e'], [/gestüt$/i, m => m + 'e']];
export const mehrere = n => { const R = MEHRERE.find(([r]) => r.test(n)); return R ? n.replace(R[0], R[1]) : n; };
export const liste = L => {
  const Z = new Map(); for (const n of L) Z.set(n, (Z.get(n) || 0) + 1); const n = [...Z].map(([k, z]) => (z > 1 ? `${z} ${mehrere(k)}` : k)), rest = [...Z.values()].slice(2).reduce((a, b) => a + b, 0);
  return n.length > 3 ? `${n[0]}, ${n[1]} und ${rest} weitere Gebäude` : n.length === 3 ? `${n[0]}, ${n[1]} und ${n[2]}` : n.join(' und ');
};

let marke = null, stand = 0; // Marken je Kachel: welches Gebiet, gültig ab stand

// Am Hang ebnet jeder Bau seinen Platz ein. In einer schmalen Gasse zum Nachbarhaus bleibt dann manchmal eine Böschung, die niemand mehr hinaufkommt: diese Kacheln, auf Probe gerechnet wie in World.level
let probe = null;
function boeschung(w, g) {
  const steil = new Set(), d = BLD[g.t], N = w.N, W = N + 1; if (d.wasser || d.s[0] * d.s[1] <= 1) return steil; let s = 0, n = 0; for (let z = g.z; z <= g.z + g.d; z++) for (let x = g.x; x <= g.x + g.w; x++) { s += w.h[z * W + x]; n++; }
  if (probe?.length !== w.h.length) probe = w.h.slice(); else probe.set(w.h); const h = probe, r = ebne(h, N, g, Math.max(WATER_Y + 0.15, s / n), i => w.occ[i] || w.wk[i]); if (!r) return steil;
  for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) { const i = z * N + x, k = z * W + x; if (w.nav.solid[i] === 0 && Math.max(h[k], h[k + 1], h[k + W], h[k + W + 1]) - Math.min(h[k], h[k + 1], h[k + W], h[k + W + 1]) > MAX_SLOPE) steil.add(i); }
  return steil;
}

// null oder { txt, tueren: [Gebäude], kacheln: [[x, z]…] }
export function bauwarnung(w, pl, t, x, z, rot = 0) {
  const d = BLD[t]; if (!d || d.gate || d.onTower || d.onWall || t === 'bridge' || t === 'pit') return null;
  const N = w.N, S = N * N, nav = w.nav, [W, D] = w.dims(t, rot), g = { t, pl, x, z, rot, w: W, d: D, cx: x + W / 2, cz: z + D / 2, y: 0, prog: 0, lvl: 0 };
  const steil = w.inside(x, z, 1) && w.inside(x + W, z + D, 1) ? boeschung(w, g) : new Set();
  const drin = i => { const X = i % N, Z = (i / N) | 0; return X >= x && X < x + W && Z >= z && Z < z + D; }, zu = i => (drin(i) ? w.tileRole(g, i).solid === 1 : steil.has(i)), vor = i => nav.pass(i, pl), geht = i => vor(i) && !zu(i);
  const nah = w.blds.filter(b => b.pl === pl && !b.att && betritt(b.t) && !BLD[b.t].gate && Math.abs(b.cx - g.cx) < 34 && Math.abs(b.cz - g.cz) < 34).map(b => { const [a, c] = w.door(b); return { b, i: w.idx(a, c) }; }).filter(q => vor(q.i));

  // Steht es geradewegs vor einer Tür?
  const davor = nah.filter(q => zu(q.i) && BLD[q.b.t].walk !== 'open'); if (davor.length) return { txt: `Achtung, das versperrt den Zugang: ${liste(davor.map(q => BLD[q.b.t].n))}`, tueren: davor.map(q => q.b), kacheln: [] };
  if (t === 'stairs') return null; // über eine Treppe kommt man weiter, einschließen kann sie niemanden

  // Gebiete ringsum, wenn der Bau stünde. Marke > 0 = Nummer des Gebiets
  if (!marke || marke.length !== S) { marke = new Int32Array(S); stand = 0; } if (stand > 2e9) { marke.fill(0); stand = 0; }
  const ab = stand, G = [], D4 = nav.D4, rand = [];
  for (let c = z - 1; c <= z + D; c++) for (let a = x - 1; a <= x + W; a++) if (w.inside(a, c, 1)) { const i = c * N + a; if (geht(i)) rand.push(i); }
  for (const i of steil) for (const e of D4) if (geht(i + e)) rand.push(i + e);
  for (const s of rand) {
    if (marke[s] > ab) continue; const m = ++stand, L = [s]; marke[s] = m; let gross = false;
    for (let k = 0; k < L.length && !gross; k++) for (const e of D4) { const j = L[k] + e; if (marke[j] === m || !geht(j)) continue; if (marke[j] > ab || L.length >= GROSS) { gross = true; break; } marke[j] = m; L.push(j); } // auf ein anderes Gebiet trifft nur, wer schon vorher als groß abgebrochen wurde
    G.push({ m, L, gross });
  }
  if (G.length < 2 && !(G[0] && !G[0].gross)) return eingang(w, g, geht);
  const haupt = G.some(q => q.gross) ? null : G.reduce((a, q) => (q.L.length > a.L.length ? q : a), G[0]);

  // Abgeschnitten ist nur, was bisher über den Bauplatz mit dem Rest verbunden war
  const eltern = new Map(), wurzel = k => { while (eltern.has(k) && eltern.get(k) !== k) k = eltern.get(k); return k; }, eins = (a, b) => { a = wurzel(a); b = wurzel(b); if (a !== b) eltern.set(a, b); };
  const platz = [...steil]; for (let c = z; c < z + D; c++) for (let a = x; a < x + W; a++) platz.push(c * N + a);
  for (const i of platz) { if (!vor(i) || !zu(i)) continue; for (const e of D4) { const j = i + e; if (vor(j)) eins('k' + i, zu(j) ? 'k' + j : marke[j] > ab ? 'g' + marke[j] : 'k' + i); } }
  const draussen = G.filter(q => q.gross || q === haupt).map(q => wurzel('g' + q.m)), ab_ = G.filter(q => !q.gross && q !== haupt && draussen.includes(wurzel('g' + q.m)));
  const M = new Set(ab_.map(q => q.m)), tueren = nah.filter(q => M.has(marke[q.i])).map(q => q.b), kacheln = ab_.filter(q => q.L.length > KLEIN || tueren.length).flatMap(q => q.L).map(i => [i % N, (i / N) | 0]);
  if (tueren.length) return { txt: `Achtung, hier käme niemand mehr hin: ${liste(tueren.map(b => BLD[b.t].n))}`, tueren, kacheln };
  if (kacheln.length) return { txt: 'Achtung, das schließt ein Stück Dorf ein, dort käme niemand mehr hin', tueren, kacheln };
  return eingang(w, g, geht);
}
// Und kommt man zur Tür des neuen Baus selbst?
function eingang(w, g, geht) {
  const d = BLD[g.t]; if (!betritt(g.t) || d.walk === 'open') return null;
  const sp = SPOTS[g.t]?.door || [0, d.s[1] / 2 + 0.5], [a, c] = w.toWorld(g, sp[0], sp[1]); if (w.inside(a, c, 1) && geht(w.idx(a, c)) && !w.nav.eng(w.idx(a, c), 12)) return null;
  return { txt: 'Achtung, der eigene Eingang wäre zugestellt. Drehen hilft', tueren: [], kacheln: [] };
}

// Dasselbe für einen Zug Mauer, Palisade oder Graben (L: Kacheln [x, z]): Wer käme zu Fuß nicht mehr zur Hauptburg? Ein geschlossener Ring ohne Tor sperrt den Steinbruch draußen aus, ein Zaun um ein Haus sperrt es ein.
// Wo auf beiden Seiten eine Treppe oder ein Turm steht, geht man darüber. null oder { txt, tueren }
export function mauerwarnung(w, pl, L) {
  const p = w.pl[pl], K = p && w.bld(p.keep); if (!K || !L.length) return null; const N = w.N, S = N * N, nav = w.nav, Z = new Set(L.map(([x, z]) => z * N + x)), [kx, kz] = w.door(K), k = w.idx(kx, kz);
  // Läge ein Stück davon geradewegs auf der Kachel vor einer Haustür oder vor der Hauptburg? Ein offener Hof hat keine Tür, dort zählt, ob man ihn noch erreicht
  const davor = w.blds.filter(b => b.pl === pl && !b.att && !BLD[b.t].gate && (b === K || betritt(b.t) && BLD[b.t].walk !== 'open')).filter(b => { const i = w.idx(...w.door(b)); return Z.has(i) && nav.pass(i, pl); }); if (davor.length) return { txt: `Achtung, das versperrt den Zugang: ${liste(davor.map(b => BLD[b.t].n))}`, tueren: davor };
  // Zu Ende ist ein Zug nur dort, wo er auf etwas trifft: Hängt er frei in der Wiese, sperrt er niemanden aus, und gerechnet wird gar nicht erst
  const geht = i => nav.pass(i, pl) && !Z.has(i); let stoss = 0; for (const i of Z) if (nav.RING.some(d => !Z.has(i + d) && !nav.pass(i + d, pl))) stoss++; if (!stoss && L.length < 8) return null;
  const T = w.blds.filter(b => b.pl === pl && !b.att && betritt(b.t) && !BLD[b.t].gate && b !== K).map(b => { const i = w.idx(...w.door(b)); return { b, i: Z.has(i) && BLD[b.t].walk === 'open' ? [...w.tiles(b)].find(j => nav.pass(j, pl) && !Z.has(j)) ?? i : i }; }).filter(q => !Z.has(q.i) && nav.pass(q.i, pl) && nav.reach(k, q.i, pl)); if (!T.length) return null;
  if (!marke || marke.length !== S) { marke = new Int32Array(S); stand = 0; } if (stand > 2e9) { marke.fill(0); stand = 0; }
  const flut = s => { const m = ++stand, Q = [s]; let auf = false; marke[s] = m; for (let q = 0; q < Q.length; q++) { if (nav.lf[Q[q]]) auf = true; for (const d of nav.D4) { const j = Q[q] + d; if (marke[j] !== m && geht(j)) { marke[j] = m; Q.push(j); } } } return { m, auf }; };
  const heim = flut(k), ab = new Map(), zu = []; for (const q of T) { const m = marke[q.i]; if (m === heim.m) continue; let g = m > heim.m ? ab.get(m) : null; if (!g) ab.set((g = flut(q.i)).m, g); if (!(g.auf && heim.auf)) zu.push(q.b); }
  return zu.length ? { txt: `Achtung, ohne Tor käme niemand mehr hin: ${liste(zu.map(b => BLD[b.t].n))}`, tueren: zu } : null;
}
