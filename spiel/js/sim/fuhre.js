// Das Ochsengespann: Wo der Karren hält, in einigen Griffen laden und abladen, morgens anspannen, abends ausspannen. Den Weg fährt js/sim/gasse.js, zu sehen ist der Fuhrmann in js/render/fuhrmann.js.
//
// Solange er fährt, ist der Fuhrmann der Karren (u.kind 'oxcart', u.x und u.z sind der Ochse, u.qx die Deichsel). Ausgespannt steht der Karren am Posten in b.wagen = { x, z, a, g?, n?, o? } und der Mann ist wieder ein Mann ('carter'). o = 1: Bei Alarm ist er unterwegs abgesprungen, der Karren steht mit Kuno davor dort, wo er gerade war (absteigen, aufsitzen).
//   ['pile', Halde, höchstens, Rest, n, erst, k]   laden. Jeder Griff nimmt gleich viel, die Halde sinkt, wenn er es aufhebt
//   ['put', 0, Versuche, Rest, n, 0, k]            abladen, das Lager steigt, wenn er sie absetzt. Passt nicht alles hinein, geht es weiter wie bei jedem, der vor einem vollen Lager steht
//   ['spann', 1 = anspannen, 2 = Alarm: nur abspringen, Rest, n]    Anspannen: Kuno kommt aus dem Stand und tritt rückwärts in die Deichsel, dann steigt er auf. Ausspannen: absteigen, dann geht Kuno nach vorn heraus und in den Stand
// n (Takte im Ganzen) und k (Griffe) stehen fest, sobald er hält. Was n länger ist als die Griffe, verschnauft er nach dem letzten. Ohne Rest (alte Spielstände) wechselt alles in einem Takt, ohne k sagt n, wie viele Griffe es sind. erst: so viele hat er beim Laden zuletzt aufgehoben.
//
// Die Fuhre hat ihre Zeit: u.fu = { t: Beginn, L: Kacheln zu Fuß, v: Kacheln je Takt zu Fuß bei Tempo 1, p: Gang des Ochsen (1 = wie in js/data/gewerke.js, mehr, wenn er sonst zu spät käme), b: Takte, die sie dauern soll, r: Vorsprung aus der letzten, y und z: Takte der letzten Hin- und Rückfahrt bei p 1, o: Betrieb und Lager dazu, k: seit wann er zurückfährt, h: siehe gehalten(), voll: Ladung im Richtmaß, erst: 1 = er kommt vom Posten }. Darf fehlen.
import { FUHRE, HALDE, RICHTMASS } from '../data/gewerke.js';
import { fussweg } from './wege.js';
import { ACHSE } from './gasse.js';
import { setAnim } from './move.js';
import { abstand } from './karren.js';
import { hyp } from './unit.js';

const { sin, cos, max, min, ceil } = Math, HP = Math.PI / 2;
const JE = 2 * (FUHRE.griff + FUHRE.dreh), HALT = FUHRE.ab + FUHRE.auf - FUHRE.dreh; // hin und zurück, und was dazukommt
export const takte = (g, n) => HALT + JE * max(1, min(FUHRE.bis, ceil(n / (FUHRE.hand[g] || 4) - 1e-6))); // so lange hält er für n Stück
const wieOft = (n, z) => z || max(1, Math.round((n - HALT) / JE));
export const griffe = (k, n, z) => Array.from({ length: wieOft(n, z) }, (_, i) => FUHRE.ab + FUHRE.griff / 2 + (FUHRE.griff + FUHRE.dreh) * (2 * i + (k ? 1 : 0))); // Takte, in denen er etwas aufhebt (k 0) oder absetzt (k 1), n: Dauer des ganzen Halts, z: Zahl der Griffe
export const griffzeit = (n, z) => HALT + JE * wieOft(n, z); // ohne das Verschnaufen
// ---------- Die Zeit einer Fuhre ----------
// So viele Takte darf es dauern, n Stück über L Kacheln zu holen (RICHTMASS). v: Kacheln je Takt bei Tempo 1, art: 'karren' oder 'traeger', voll: so viel gilt als eine Ladung
export const soll = (R, L, v, n, voll) => (2 * L / (R.tempo * v) + R.halt) * max(1, n / voll);
// Der Karren fährt los. n: So viel kann er laden. Er geht, wie es die Zeit erlaubt: Auf weiten Wegen lässt er sich Zeit, kommt er sonst zu spät, geht es flotter
export function losfahren(w, u, b, s, v, n, voll) {
  const L = fussweg(w, b, s), o = b.id * 1e4 + s.id, alt = u.fu, z = alt?.o === o && alt.z || (L + 7) / (FUHRE.beladen * v), B = soll(RICHTMASS.karren, L, v, n, voll), r = alt?.r || 0;
  const fahrt = z + (alt?.o === o && alt.y || (L + 7) / (FUHRE.leer * v)), frei = B + r - 2 * takte('stone', n) - 30; u.fu = { t: w.t, L, v, o, z: alt?.o === o ? alt.z : 0, y: alt?.o === o ? alt.y : 0, p: frei > 0 ? max(FUHRE.gemach, min(FUHRE.flott, fahrt / frei)) : FUHRE.flott, b: B, r, voll, erst: alt ? 0 : 1, ...(alt?.h > 0 ? { h: alt.h } : {}) };
}
// Hat ihn unterwegs ein anderer Karren aufgehalten, treibt er den Ochsen danach etwas an, bis die Zeit wieder herein ist. u.fu.h: Takte, die noch fehlen (darf fehlen)
export const gehalten = u => { if (u.fu && u.u === 'civ') u.fu.h = min(FUHRE.nachholen, (u.fu.h || 0) + 1); };
export const eile = u => { const h = u.kind === 'oxcart' && u.fu.h; if (!(h > 0)) return 1; const k = max(1, FUHRE.eile / u.fu.p); u.fu.h = max(0, h - (k - 1)); return k; };
const RUECK = 90; // so viel Vorsprung oder Rückstand nimmt er höchstens in die nächste Fuhre mit
const bleibt = (n0, zeit) => Math.round(max(n0, min(n0 + FUHRE.weile, zeit)));
// Er hält: Jetzt steht fest, wie viel es ist, wie oft er zugreifen muss und wie lange er Zeit hat. laden: an der Halde, sonst am Lager
export function ansetzen(w, u, o, g, n, laden) {
  if (!o[4] || o[3] !== o[4]) return; const n0 = takte(g, n), F = u.fu; let d = n0; o[6] = (n0 - HALT) / JE; o[5] ||= 0;
  if (F && laden) {
    const heim = (F.z || (F.L + 7) / (FUHRE.beladen * F.v)) / F.p; F.b = soll(RICHTMASS.karren, F.L, F.v, n, F.voll); if (F.erst) F.t = w.t - Math.round(F.b / 2); else F.y = (w.t - F.t) * F.p; // Kommt er vom Posten, zählt nur der Heimweg
    d = bleibt(n0, (F.b + F.r - (w.t - F.t) - heim) / 2); F.k = w.t + d;
  } else if (F?.k) { F.z = (w.t - F.k) * F.p; d = bleibt(n0, F.b + F.r - (w.t - F.t)); F.k = 0; }
  o[3] = o[4] = d;
}
export const rastet = o => o[6] > 0 && o[3] > FUHRE.auf && o[4] - o[3] >= griffzeit(0, o[6]) - FUHRE.auf; // alles liegt, er hat noch etwas Zeit
export const stand = o => (o[4] ? o[4] - o[3] : 0); // so viele Takte ist er schon dabei

// Wer ohne Karren trägt, führt dasselbe Buch, ankommen() rechnet bei beiden ab: u.fu = { t: Beginn des Gangs oder 0, b: Takte, die er dauern soll, r: Vorsprung aus den letzten, p: Gang mit der Last, heim: Takte für den leeren Rückweg, hof: 1 = der Gang begann im Hof, nicht am Lager }
export function losgehen(w, u, b, s, v, n, g) {
  ankommen(w, u, b); const R = RICHTMASS.traeger, L = fussweg(w, b, s), r = u.fu?.r || 0, B = soll(R, L, v, n, R.menge[g]), hin = L / (R.tempo * v), luft = B + r - 2 * hin - KRAXE; // so viel bleibt neben Weg und Handgriffen
  u.fu = { t: w.t, b: B, r, p: luft > 0 ? max(FUHRE.gemach, hin / (hin + luft)) : 1, heim: max(1, L - 1.5) / (R.tempo * v), hof: u.inb === b.id ? 1 : 0 }; // zurück geht es vom Rand des Lagers, nicht aus der Mitte
}
const KRAXE = 62; // Takte, um die Kraxe zu beladen und zu kippen, samt den Wegen im Hof
// Er ist zurück. Vorsprung behält er und lässt sich beim nächsten Gang mehr Zeit. Was ein Träger länger gebraucht hat, holt die ganze Belegschaft bei der Arbeit auf (b.fr, darf fehlen). Lag die Nacht oder ein Alarm dazwischen, zählt der Gang nicht
export function ankommen(w, u, b) {
  const F = u.fu; if (!F?.t) return; const hof = b && u.inb === b.id ? 1 : 0, v = F.b - (w.t - F.t) + (b ? (hof - F.hof) * F.heim : 0); F.t = 0; if (v < -300) return; /* Gezählt wird von Hof zu Hof oder von Lager zu Lager. Der erste Gang beginnt im Hof und endet am Lager, dort fehlt der Rückweg noch, nach dem letzten kommt er dazu */ F.r = max(-2 * RUECK, min(RUECK, F.r + v)); if (b && F.r < 0) { b.fr = max(-600, (b.fr || 0) + F.r); F.r = 0; }
}
// Was übrig ist, verschnauft er am Lager, ehe er zurückgeht: Er streckt sich, steht einen Augenblick, streckt sich noch einmal
export function verschnaufen(w, u) {
  const F = u.fu, S = []; let v = F?.t ? min(FUHRE.weile, Math.round(F.b + F.r - (w.t - F.t) - F.hof * F.heim)) : 0; if (v < 6) return S;
  if (v < 34) return [['do', 'idle', v, null]]; while (v > 0) { const n = S.length % 2 ? min(v, 32) : min(v, 24); S.push(['do', S.length % 2 || n < 24 ? 'idle' : 'strecken', n, null]); v -= n; } return S;
}
// Ein Durchgang bei der Arbeit soll Z Takte dauern: höchstens ein Viertel weniger, bis der Rückstand vom Tragen aufgeholt ist
export function nachholen(b, Z) { if (!b.fr) return Z; const v = max(-Z / 4, b.fr); b.fr -= v; return Z + v; }

// Für js/render/fuhrmann.js: der laufende Schritt, wenn er lädt oder ablädt ({ laden, ziel: Halde, soll, e: Takte dabei }), wohin er als Nächstes fährt, und wie weit das An- oder Ausspannen ist
const lade = o => (o && (o[0] === 'pile' || o[0] === 'put') && o[4] ? { laden: o[0] === 'pile', ziel: o[0] === 'pile' ? o[1] : 0, soll: o[2], e: stand(o), n: o[4], erst: o[5], z: o[6], halt: o[7] || 0 } : null);
export const laedt = u => lade(u.q?.[0]);
// Mitten im Griff macht niemand Feierabend: Erst liegen die Steine, und er sitzt oder steht wieder am Wagen
export const imGriff = u => { const o = u.q?.[0]; return !!o && ((o[0] === 'pile' || o[0] === 'put') && o[3] > 0 || o[0] === 'spann' && u.kind === 'oxcart'); };
export const danach = u => (u.q?.[0]?.[0] === 'go' ? lade(u.q[1]) : null);

// Wie viele Stück hat er im Griff i in den Händen? Gebucht wird beim Laden, wenn er sie aufhebt, beim Abladen, wenn er sie absetzt. Hier steht, was dazwischen gilt
export const inHaenden = (u, D, i) => (D.laden ? D.erst ?? 0 : ceil((u.cn || 0) / max(1, wieOft(D.n, D.z) - i) - 1e-6));
// Solange er lädt, ist zwischen Wagen und Ziel kein Durchgang: Dort steht er, bückt sich und dreht sich um. Für js/sim/gasse.js wie zwei Leute, die dort stehen, der zweite am Ziel. naht: Er hält gleich hier, wer da herumsteht oder sitzt, macht schon einmal Platz
export function ladeplatz(w, u) {
  if (!u.qz) return null; let D = laedt(u), vx = u.x, vz = u.z, a = u.qx, naht = false; if (!D) { const o = u.q?.[0]; D = danach(u); if (!D || hyp(o[1] - u.x, o[2] - u.z) > 4) return null; naht = true; if (hyp(o[1] - u.x, o[2] - u.z) > 0.8) a = Math.atan2(o[1] - u.x, o[2] - u.z); vx = o[1]; vz = o[2]; }
  const x = vx - sin(a) * ACHSE, z = vz - cos(a) * ACHSE; let zx, zz, l = 9;
  if (D.laden) { const b = w.bld(D.ziel), H = b && HALDE[b.t]; if (!H?.mitte) return null; [zx, zz] = w.toWorld(b, ...H.mitte); }
  else { for (const s of w.stores(u.pl, 'stock')) { const X = max(s.x, min(s.x + s.w, x)), Z = max(s.z, min(s.z + s.d, z)), d = hyp(X - x, Z - z); if (d < l) { l = d; zx = X; zz = Z; } } if (l > 2) return null; }
  const q = (zx - x) * cos(a) - (zz - z) * sin(a) < 0 ? -1 : 1, ort = r => { const px = x + q * r * cos(a), pz = z - q * r * sin(a); return { x: px, z: pz, ox: px, oz: pz }; }; return { ...ort(0.62), hinten: ort(1.05), naht };
}
// Steht noch jemand dort, wo er sich gleich bückt? Dann wartet er einen Augenblick, die Leute gehen schon beiseite (abseits in js/sim/gasse.js). Länger als zwei Sekunden wartet er nicht. o[7]: Takte, die er wartet
export function imWeg(w, u, o) {
  if (!o[4] || o[3] !== o[4] || (o[7] || 0) >= 20) return false; const M = ladeplatz(w, u); if (!M || ![M, M.hinten].some(m => w.some(m.x, m.z, 0.42, q => q !== u && q.u === 'civ' && !q.inside && !q.up && q.hp > 0))) return false; o[7] = (o[7] || 0) + 1; return true;
}
const frei = (w, u, x, z) => w.inside(x, z, 1) && w.nav.pass(w.idx(x, z), u.pl);
// Längs neben einem Ziel halten: Die Achse steht bei (ax, az), der Ochse davor in Richtung a. Beide brauchen Platz, auch davor und dahinter, damit er nicht rangieren muss
// Gewählt wird, was ohne Kehrtwende zu erreichen ist
function haltepunkt(w, u, L, zu, gern = 5, belegt = null) { // zu: dorthin geht es danach weiter. gern: so viele Kacheln Umweg ist ein Platz wert, der weiter vorn in der Liste steht
  let best = null, bs = Infinity; for (const [i, [ax, az, a]] of L.entries()) for (const d of [a, a + Math.PI]) {
    const s = sin(d), c = cos(d), ox = Math.floor(ax + s * ACHSE) + 0.5, oz = Math.floor(az + c * ACHSE) + 0.5; const bahn = v => [-ACHSE - 1.4, -ACHSE - 0.6, -ACHSE, -0.5, 0, 0.9].every(h => frei(w, u, ox + s * h + c * v, oz + c * h - s * v)), eng = !bahn(0) || !bahn(1) && !bahn(-1); // zwei Kacheln breit, sonst kommt er mit dem Wagen nicht mehr herum
    if (eng || belegt?.(ox, oz, d)) continue;
    const vx = ox - s * 2.4, vz = oz - c * 2.4, l = hyp(vx - u.x, vz - u.z), dreh = l < 0.5 ? (u.qz ? 1 - sin(u.qx) * s - cos(u.qx) * c : 0) : 1 - ((vx - u.x) * s + (vz - u.z) * c) / l, k = l + dreh * 6 + hyp(ax - ox + s * ACHSE, az - oz + c * ACHSE) * 4 + i * gern + (zu ? 4 * (1 - ((zu[0] - ox) * s + (zu[1] - oz) * c) / (hyp(zu[0] - ox, zu[1] - oz) || 1)) : 0); if (k < bs) { bs = k; best = { x: ox, z: oz, vx, vz, a: d }; }
  } return best;
}
const dorthin = (u, P) => [...(hyp(P.vx - u.x, P.vz - u.z) > 1.5 ? [['go', P.vx, P.vz]] : []), ['go', P.x, P.z]];
// Wo hält er an der Halde? belegt(x, z, a): Dort steht oder kommt schon einer, dann geht es an die andere Seite. null = nirgends
export function haldenplatz(w, u, b, belegt = null) { const H = HALDE[b.t]; if (!H) return null; const an = P => P && haltepunkt(w, u, P.map(([x, z, a]) => [...w.toWorld(b, x, z), a + b.rot * HP]), null, 5, belegt); return an(H.halt) || (belegt && an(H.zweit)); }
// Vor der Halde, sonst wie bisher vor dem Tor
export function zurHalde(w, u, b, n, P = haldenplatz(w, u, b)) { return [...(P ? dorthin(u, P) : [['go', ...w.door(b)]]), ['pile', b.id, n, takte(null, n), takte(null, n)]]; }
export const abladen = () => ['put', 0, 0, takte(null, 8), takte(null, 8)]; // wie lange, entscheidet sich, wenn er hält
// Am Rand des Lagers, eine Bahn neben den Stapeln
// An einer Seite des Lagers haben drei Stapel Platz. Liegt schon mehr da, geht es an die Seite gegenüber, dann an die beiden übrigen
export const seite = (w, pl, g) => Math.floor((w.pl[pl].goods[g] || 0) / 120 / max(1, w.stores(pl, 'stock').length)) % 4;
export function zumLager(w, u, s, von, g, belegt = null) { // belegt(x, z, a): dort steht schon ein anderer Karren
  const L = []; for (const [x, z, a] of [[s.cx, s.z - 0.5, HP], [s.cx, s.z + s.d + 0.5, HP], [s.x - 0.5, s.cz, 0], [s.x + s.w + 0.5, s.cz, 0]]) L.push([x, z, a]);
  const wer = { x: von[0], z: von[1], pl: u.pl }, k = g ? seite(w, u.pl, g) : 0; let P = haltepunkt(w, wer, L, von, 0, belegt);
  if (P && k) { const i = L.reduce((b, q, j) => (hyp(q[0] - P.x + sin(P.a) * ACHSE, q[1] - P.z + cos(P.a) * ACHSE) < hyp(L[b][0] - P.x + sin(P.a) * ACHSE, L[b][1] - P.z + cos(P.a) * ACHSE) ? j : b), 0), q = [i ^ 1, i ^ 2, i ^ 3][k - 1]; P = haltepunkt(w, wer, [L[q]], von, 0) || P; }
  return P ? [...dorthin({ x: von[0], z: von[1] }, P), abladen()] : null;
}
export const amRand = (s, u) => hyp(max(0, s.x - u.x, u.x - s.x - s.w), max(0, s.z - u.z, u.z - s.z - s.d)) < ACHSE + 0.6;

// ---------- Anspannen und ausspannen ----------
// Stünde ein abgestellter Wagen dort, wo ein anderer an Halde oder Grube lädt? (x, z) = Ochse
const vorHalde = (w, pl, x, z, a) => w.blds.some(q => q.pl === pl && HALDE[q.t]?.mitte && hyp(q.cx - x, q.cz - z) < 9 && HALDE[q.t].halt.slice(0, 1).some(([X, Z, A]) => { const [hx, hz] = w.toWorld(q, X, Z), r = A + q.rot * HP; return [r, r + Math.PI].some(d => abstand(x, z, a, hx + sin(d) * ACHSE, hz + cos(d) * ACHSE, d) < 0.63); }));
export const wagenVon = (w, b) => (b.wagen ||= (() => { const P = HALDE.oxpost.halt.map(([x, z, a]) => [...w.toWorld(b, x, z), a + b.rot * HP]), geht = ([x, z, a]) => frei(w, { pl: b.pl }, x, z) && frei(w, { pl: b.pl }, x - sin(a) * ACHSE, z - cos(a) * ACHSE), q = P.find(p => geht(p) && !vorHalde(w, b.pl, ...p)) || P.find(geht) || P[0]; return { x: q[0], z: q[1], a: q[2] }; })());
const davor = (w, b, W) => { const [x, z] = w.toWorld(b, 0, 1); return (W.x - b.cx) * (x - b.cx) + (W.z - b.cz) * (z - b.cz) >= 1; }; // sonst steht er daneben
// Wie liegt der Karren zum Posten? s: auf dieser Seite des Ochsen liegt der Posten (1 = links von ihm), verstellt: Der Karren steht vor dem Stand, die Deichsel zeigt davon weg. Dann geht Kuno außen um den Karren herum
const zumPosten = (w, b, W) => { const [x, z] = w.toWorld(b, ...HALDE.oxpost.tor); return { s: (b.cx - W.x) * cos(W.a) - (b.cz - W.z) * sin(W.a) < 0 ? -1 : 1, verstellt: (x - W.x) * sin(W.a) + (z - W.z) * cos(W.a) < -0.2 }; };
const am = (W, seit, vor) => [W.x + seit * cos(W.a) + vor * sin(W.a), W.z - seit * sin(W.a) + vor * cos(W.a)];
// So steht der Mann neben dem Ochsen, zum Posten hin: { x, z, a: Blick, s: 1 = links vom Ochsen }
export const daneben = (w, b, W) => { const { s } = zumPosten(w, b, W), [x, z] = am(W, s * 0.46, 0); return { x, z, a: W.a - s * HP, s }; };
// Ist der Karren zwischen ihm und der Tür, geht er zwischen Karren und Posten entlang. Punkte vom Posten her
const entlang = (w, b, W) => { const { s, verstellt } = zumPosten(w, b, W); return verstellt ? [am(W, s * 0.48, -ACHSE - 0.85)] : davor(w, b, W) ? [] : [am(W, s * 0.5, 0.9)]; };
// Kunos Weg zwischen Stand und Deichsel: [x, z, Blick] vom Stand aus. Rückwärts aus dem Stand, vor den Karren, rückwärts zwischen die Stangen
export function ochsenweg(w, b, W) {
  const H = HALDE.oxpost, a = H.stall[2] + b.rot * HP, { s, verstellt } = zumPosten(w, b, W);
  return [[...w.toWorld(b, H.stall[0], H.stall[1]), a], [...w.toWorld(b, ...H.tor), a], ...(verstellt ? [am(W, -s * 0.72, -ACHSE - 0.9), am(W, -s * 0.72, 0.4)] : []), am(W, 0, 1.15), [W.x, W.z, W.a]];
}
const TRITT = 0.115, RICHT = 7; // Kacheln je Takt, die Kuno dabei geht, und Takte zum Umdrehen und Festmachen
const wegLang = P => { let l = 0; for (let i = 1; i < P.length; i++) l += hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return l; };
const dauer = (w, b, W) => ceil(wegLang(ochsenweg(w, b, W)) / TRITT) + 2 * RICHT;
export function anspannen(w, u, b) {
  const W = wagenVon(w, b), P = daneben(w, b, W), n = dauer(w, b, W) + FUHRE.auf, V = entlang(w, b, W);
  return [['go', ...w.door(b)], ...V.map(([x, z]) => ['in', x, z, null, null, 0]), ['in', P.x, P.z, P.a, null, 0], ['spann', 1, n, n]];
}
export function ausspannen(w, u, b) {
  if (u.kind !== 'oxcart' || b.t !== 'oxpost') return []; const L = HALDE.oxpost.halt.map(([x, z, a]) => [...w.toWorld(b, x, z).map((v, i) => v - [sin, cos][i](a + b.rot * HP) * ACHSE), a + b.rot * HP]), P = haltepunkt(w, u, L, null, 5, (x, z, a) => vorHalde(w, u.pl, x, z, a)) || haltepunkt(w, u, L);
  if (u.fu) { u.fu.p = min(1, u.fu.p); u.fu.h = 0; } // heim eilt es nicht
  const n = FUHRE.ab + 40; u.q = []; u.path = null; return [...(P ? dorthin(u, P) : [['go', ...w.door(b)]]), ['spann', 0, n, n]]; // wie lange Kuno geht, steht fest, sobald der Karren steht
}
// An derselben Stelle steht von einem Takt zum nächsten etwas anderes (Karren oder Mann): Das ist kein Weg, den man sieht
const hier = (w, u, x, z, a) => { u.x = u.ox = x; u.z = u.oz = z; u.y = u.oy = w.hAt(x, z); u.yaw = a; };
// Kuno tritt herum, bis der Karren längs vor dem Posten steht (oder daneben), so oder so herum. o[4]: Takte, die das schon dauert
function gerade(w, u, b, o) { const v = 2 * (u.qx - (b.rot + (davor(w, b, u) ? 1 : 0)) * HP), zu = Math.atan2(sin(v), cos(v)) / 2; if (Math.abs(zu) < 0.02 || (o[4] = (o[4] || 0) + 1) > 30) return false; u.qx = u.yaw = u.qx - max(-0.06, min(0.06, zu)); u.qz = 1; return true; }
// ---------- Alarm ----------
// Mit dem Gespann kommt er in kein Haus: Er springt ab, lässt Karren und Kuno stehen und läuft. true = er sitzt noch darauf
export function absteigen(w, u) {
  if (u.kind !== 'oxcart' || u.u !== 'civ' || w.bld(u.job)?.t !== 'oxpost') return false;
  if (u.q[0]?.[0] !== 'spann' || u.q[0][1] !== 2) { u.q = [['spann', 2, FUHRE.ab, FUHRE.ab]]; u.path = null; u.wait = 0; } return true;
}
// Der Karren steht noch, wo er abgesprungen ist: hingehen und aufsitzen
export function aufsitzen(w, b) { const P = neben(w, b, b.wagen); return [['go', P.x, P.z], ['in', P.x, P.z, P.a, null, 0], ['spann', 1, FUHRE.auf, FUHRE.auf]]; }
const neben = (w, b, W) => { const P = daneben(w, b, W); if (frei(w, { pl: b.pl }, P.x, P.z)) return P; const [x, z] = am(W, -P.s * 0.46, 0); return frei(w, { pl: b.pl }, x, z) ? { x, z, a: W.a + P.s * HP, s: -P.s } : { ...P, x: W.x, z: W.z }; }; // ist auf der Seite zum Posten eine Wand, dann auf der anderen
const stelltAb = (w, u, b) => { b.wagen = { x: u.x, z: u.z, a: u.qz ? u.qx : u.yaw, ...(u.carry ? { g: u.carry, n: u.cn } : {}) }; u.carry = null; u.cn = 0; u.fu = null; u.kind = 'carter'; u.qx = u.qz = 0; };
export function spann(w, u, o) {
  const b = w.bld(u.job); if (b?.t !== 'oxpost') return -1; b.act = w.t; const e = o[3] - o[2];
  if (o[1] === 2) {
    if (u.kind !== 'oxcart') return -1; setAnim(w, u, 'idle'); if (--o[2] > 0) return 0; stelltAb(w, u, b); b.wagen.o = 1; const P = neben(w, b, b.wagen); hier(w, u, P.x, P.z, P.a); u.q.splice(1, 0, ['do', 'idle', 12, null]); return 1; // gleich darauf läuft er (inDeckung in regung.js)
  }
  if (!o[1]) {
    if (u.kind === 'oxcart') { setAnim(w, u, 'idle'); if (!e && gerade(w, u, b, o)) return 0; if (e < FUHRE.ab) { o[2]--; return 0; } // steigt ab
      stelltAb(w, u, b); const P = daneben(w, b, b.wagen); hier(w, u, P.x, P.z, P.a); o[2] = dauer(w, b, b.wagen); o[3] = FUHRE.ab + o[2]; }
    const P = daneben(w, b, wagenVon(w, b)); setAnim(w, u, 'griff'); u.yaw = P.a; if (--o[2] > 0) return 0; const V = entlang(w, b, wagenVon(w, b)).reverse(); u.q.splice(1, 0, ...V.map(([x, z]) => ['in', x, z, null, null, 0])); return 1;
  }
  if (u.kind !== 'oxcart') {
    const W = wagenVon(w, b); if (o[2] > FUHRE.auf) { setAnim(w, u, 'griff'); u.yaw = daneben(w, b, W).a; o[2]--; return 0; }
    u.kind = 'oxcart'; hier(w, u, W.x, W.z, W.a); u.qx = W.a; u.qz = 1; if (W.g) { u.carry = W.g; u.cn = W.n; } b.wagen = null;
  }
  setAnim(w, u, 'idle'); return --o[2] > 0 ? 0 : 1; // steigt auf, erst danach zieht Kuno an
}
// Für das Bild: { an, e, n, auf: er steigt gerade auf oder ab, der Karren ist angespannt, geht: Takte, die Kuno schon unterwegs ist, lang: Takte, die er dafür hat }
export const spannt = u => { const o = u.q?.[0]; if (o?.[0] !== 'spann') return null; const an = o[1] === 1, e = o[3] - o[2], k = an ? o[3] - FUHRE.auf : FUHRE.ab; return { an, e, auf: u.kind === 'oxcart', geht: an ? e : e - k, lang: an ? k : o[3] - k, seit: an ? e - k : e }; };
// Fährt er zum Ausspannen oder ist schon dabei? Dann, wo und wie herum der Karren stehen wird: Auf der Seite zum Posten hin muss der Mann rechtzeitig gehen. m: gezeichneter Ort und Blick des Karrens
export function zumPostenHin(u, m) {
  const Q = u.q || [], i = Q.findIndex(o => o[0] !== 'go'); if (Q[i]?.[0] !== 'spann' || i > 2) return null; if (i < 1) return { x: m.x, z: m.z, a: m.yaw };
  const [, x, z] = Q[i - 1], [vx, vz] = i > 1 ? [Q[0][1], Q[0][2]] : [m.x, m.z]; return hyp(x - m.x, z - m.z) > 9 ? null : { x, z, a: hyp(x - vx, z - vz) > 0.6 ? Math.atan2(x - vx, z - vz) : m.yaw };
}
