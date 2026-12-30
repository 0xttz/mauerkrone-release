// Pferd: Netz. Der Koerper und alles, was er traegt, kommt gebacken aus assets/figuren/ross.mkf (geschrieben von tools/rossbau.mjs), je vier Detailstufen. Gelenke, Loeser und Gangarten stehen in pferd.js.
// Teile: pferd (Reitpferd mit Halfter) · ross + streitzeug (Streitross mit langer Decke, ohne die Haut unter Decke und Sattel), ross1 + streitzeug1 (halbe Decke, freie Maehne), ross2 + streitzeug2 (Satteltuch und Riemen) · schweike + schweikenzeug (kleines Pferd der Prussen, steht unter deren Reitern und denen der Litauer anstelle des Streitrosses).
// Figurenschau: ?fein=0..3 zeigt ueberall nur diese eine Stufe.
import { lin } from './mesh.js';
import { ladePaket, netz, lies } from './netz.js';
import { setzeNetze } from './gebacken.js';
import { ausStoff } from './zuordnen.js';
import { P, J, BEIN } from './pferd.js';
import { STOFF } from './stoffe.js';
import { LEINEN } from './farben.js';
import { kennzeichnen } from './ross-eigen.js';

const TEILE = { 'horse#0': ['pferd'], 'destrier#0': ['ross', 'streitzeug'], 'destrier#1': ['ross1', 'streitzeug1'], 'destrier#2': ['ross2', 'streitzeug2'], 'destrier@prussen': ['schweike', 'schweikenzeug'] };
// Paket holen → { netz(name), grund }. Node (Tests, tools/kunst/f2-mass.mjs) kennt kein fetch auf Dateien und liest das Paket direkt, so messen die Tests das echte Netz. Ohne Datei bleibt das Stricktier unten
export async function tierpaket(datei) {
  if (typeof window === 'undefined' && globalThis.process?.versions?.node) { const fs = await import('node:fs'), zlib = await import('node:zlib'), u = new URL(`../../../assets/figuren/${datei}.mkf`, import.meta.url); if (!fs.existsSync(u)) return { netz: () => null, grund: 2 }; const a = zlib.inflateRawSync(fs.readFileSync(u)), L = lies(a.buffer.slice(a.byteOffset, a.byteOffset + a.length)).netze; return { netz: n => L.find(N => N.name === n) || null, grund: 0 }; }
  await ladePaket(datei).catch(() => null); return { netz, grund: 2 };
}
const { netz: N0, grund } = await tierpaket('ross');

// Netze einer Stufe hintereinander haengen
export function fuege(L) {
  const n = L.reduce((s, N) => s + N.f.length / 8, 0), f = new Float32Array(n * 8), u = new Uint8Array(n * 12), idx = new Uint16Array(L.reduce((s, N) => s + N.idx.length, 0)); let v = 0, i = 0;
  for (const N of L) { f.set(N.f, v * 8); u.set(N.u, v * 12); for (let k = 0; k < N.idx.length; k++) idx[i + k] = N.idx[k] + v; i += N.idx.length; v += N.f.length / 8; } return { f, u, idx };
}
// Decke des Streitrosses im Tuch des Herrn mit hellem Saum. Gebacken ist sie andersherum, so trägt sie weiter der Orden: weiß mit Saum in Herrschaftsfarbe ('destrier@orden#0' bis '#2'). Getauscht wird nur Leinen (nichts anderes am Zeug ist aus Leinen), die Schattierung der Falten bleibt
const bytes = h => lin(h).map(v => Math.sqrt(v) * 255), HERR = bytes('#f4f0e8'), WEISS = bytes('#ffffff'), HELL = bytes(LEINEN.dunkel);
function deckeVomHerrn(N) {
  const u = N.u.slice(); for (let i = 0; i < u.length; i += 12) { if (u[i + 8] !== STOFF.LEINEN || u[i + 7]) continue; const [von, zu] = u[i + 9] ? [HERR, HELL] : [HELL, WEISS]; for (let c = 0; c < 3; c++) u[i + c] = Math.min(255, Math.round(u[i + c] * zu[c] / von[c])); u[i + 9] = 255 - u[i + 9]; } return { ...N, u };
}
const STUFEN = {}; for (const id in TEILE) { const L = TEILE[id].map(N0); if (L.every(Boolean)) STUFEN[id] = [0, 1, 2, 3].map(k => fuege(L.map(N => N.stufen[k]))); }
if (STUFEN['destrier@prussen']) STUFEN['destrier@litauen'] = STUFEN['destrier@prussen'];
for (const i of [0, 1, 2]) if (STUFEN['destrier#' + i]) { STUFEN['destrier@orden#' + i] = STUFEN['destrier#' + i]; STUFEN['destrier#' + i] = STUFEN['destrier#' + i].map(deckeVomHerrn); }
export const fein = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('fein');
for (const id in STUFEN) { const Q = STUFEN[id].map(N => kennzeichnen(ausStoff(N, true))); setzeNetze(id, fein === null ? Q : [Q[+fein]]); }

// Fuer Stellen, die ein Netz selbst zusammensetzen: dieselben Ecken in den Mesher legen (Stufe 2, in Node die feinste). kind = Schluessel in TEILE
const ALT = [0, 12, 12, 0, 4, 13, 13, 13, 13, 8, 12, 12]; // Stoffnummer → alte Lage des Meshers, die ausForm() danach wieder uebersetzt
export const rossnetz = kind => m => {
  const N = (STUFEN[kind] || STUFEN['horse#0'])?.[fein === null ? grund : +fein]; if (N) legeNetz(m, N); else strich(m, J, BEIN);
};
export function legeNetz(m, N) {
  const v = m.v.length;
  for (let i = 0; i < N.f.length / 8; i++) { const [x, y, z, nx, ny, nz, u, w] = N.f.subarray(i * 8, i * 8 + 8), q = N.u.subarray(i * 12, i * 12 + 12); m.v.push({ x, y, z, nx, ny, nz, u, v: w, r: (q[0] / 255) ** 2, g: (q[1] / 255) ** 2, b: (q[2] / 255) ** 2, ao: q[3] / 255, b1: q[4], b2: q[5], w: q[6] / 255, cls: q[7], lay: ALT[q[8]] ?? 0, team: q[9] / 255, sway: q[10] / 255, pat: q[11] }); }
  for (const i of N.idx) m.idx.push(i + v);
}
export function strich(m, J, BEIN) { // Notbehelf ohne Datei: Staebe von Gelenk zu Gelenk
  const o = { c: lin('#5c402d'), lay: 0, n: 5, cap: 'tb' }, stab = (a, b, r, r1) => m.on(a, m => m.rod(...J[a], ...J[b], r, { ...o, r1 }), true);
  m.on(P.BOD, m => { m.push(); m.move(0, 0.59, 0); m.rotX(Math.PI / 2); m.loft([[-0.42, 0.05], [-0.28, 0.13, 0.14], [0, 0.14, 0.15], [0.24, 0.12, 0.15], [0.38, 0.05]], { ...o, n: 8 }); m.pop(); }, true);
  stab(P.NEK, P.NK2, 0.09, 0.06); stab(P.NK2, P.HED, 0.06, 0.045); m.on(P.HED, m => m.rod(...J[P.HED], 0, J[P.HED][1] - 0.220, J[P.HED][2] + 0.185, 0.045, { ...o, r1: 0.025 }), true); stab(P.TA1, P.TA2, 0.02, 0.035); stab(P.TA2, P.TA3, 0.035, 0.03);
  for (const { b } of BEIN) for (let i = 0; i < b.length - 1; i++) stab(b[i], b[i + 1], [0.05, 0.04, 0.025, 0.016, 0.018][i], [0.045, 0.025, 0.016, 0.018, 0.022][i]);
}
