// Verbände: ein Fähnlein ist ein Körper mit Anker, Blick, Breite und Tiefe, Führer und Banner. Jeder Mann hat darin seinen Platz.
// Vertrag für S1 bis S3: docs/SCHLACHT.md, Abschnitt „Schnittstelle“. Rein rechnerisch, reines JSON, kein Zufall außer w.rng.
//   w.vb = [Verband …]            alle Verbände, wird gespeichert. Alte Stände haben keine: leere Liste, alles läuft wie früher
//   am Mann (js/sim/unit.js)      u.vb Verband (0 = keiner), u.vs Platz (Glied × We + Rotte), u.vt Takt der letzten Tat, u.vf von der Leine bis Takt
// Der Kampf im Glied steht unten: kampf (wer schlägt, wer tritt vor), schuetze, antreten, flucht. Das Ringen der Verbände (Druck, Ablösung) in ringen, die Wirkung in treffer und wucht.
import { fitOffset, frontLayout } from './formation.js';
import { queueBanners, sendBanners } from './bannerfolge.js';
import { UNITS } from '../data/units.js';
import { TER } from '../data/terrain.js';
import { SCHLACHT as T, BRAUCH, ZEIT, WORT, GATTUNGEN } from '../data/schlacht.js';
import { traits, trained } from '../data/drill.js';
import { hyp } from './unit.js';
import { setAnim, nodeOf, pathTo, step, bleibt, istMoorFlott } from './move.js';
import { steckt } from './weg.js';
import { goNode, armorOf, reachOf, rangeOf, strike, fight, acquire, verdeckt, getrennt, aimDelay, hurt, hangTempo } from './army.js';
import { hangGrad, istAufEis } from '../data/field-maps.js';
import { RITT } from '../data/reiterstoss.js';
import { dichtgenug, still } from './fluss.js';
import { MARSCH } from '../data/marsch.js';
import * as MO from './moral.js';
import { anritt, imStoss, aufprall, nachreiten } from './reiterstoss.js';
import { anDenOrt, vortritt, dazu, stelltSich, tritt, kehrt, frisch, schwarm, abgewandt, rueckUeber, andereSeite, stumm, amWerk, zumOrt, fassen, imTritt, ablassen, locker, voraus as vorausgelaufen, nachziehen, vonOben, mauerDavor, inDenHof } from './befolgen.js';
import * as AN from './ankunft.js';
import * as GL from './glied.js';
import './enge.js'; // trägt sich über anschluss ein

const { PI, sin, cos, atan2, abs, min, max, round, sqrt, ceil, floor } = Math, GRAD = PI / 180, fin = Number.isFinite;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wink = d => atan2(sin(d), cos(d));
const sag = (w, V, was, o) => w.emit('verband', { id: V.id, pl: V.pl, was, x: V.x, z: V.z, ...o });

// ---------- Anschlüsse für S3 ----------
// js/sim/enge.js trägt beim Laden seine Funktionen ein, zum Beispiel anschluss('breite', fn). Ohne Eintrag gilt freies Feld.
//   breite(w, V) → Zahl      so viele Rotten haben am Anker nebeneinander Platz. Der Verband stellt sich darauf um (V.We) und fächert danach wieder auf
//   rueckhalt(w, V, wozu) → [x, z] Sammelpunkt weiter innen (nächstes eigenes Tor, Bergfried) oder null: dann geht es geradeaus zurück. wozu: 'zurueck' (Befehl), 'weicht', 'flieht'
//   krone(w, V)              jeden Takt für Verbände, die auf der Mauer stehen oder deren Leute meist einzeln unterwegs sind
//   oben(w, V, u, d) → bool  Mann auf Wehrgang, Treppe, Leiter oder am Seil. true = enge.js hat ihn in diesem Takt geführt
//   vormauer(w, V, x, z) → [x, z] Warteplatz außer Schuss vor einer verschlossenen, besetzten Burg, in der (x, z) liegt, sonst null. beschossen(w, V, x, z) → bool
//   stau(w, u) → bool        muss ein Mann mit eigenem Weg in diesem Takt anstehen (Leiter, Treppe, Tor)? ruecken(w, u): wer auf der Mauer zu dicht steht, rückt weg
//   posten(w, u, t) → bool  darf der Mann u, der ohne Befehl auf der Mauer steht, den Nahkampf mit t suchen? Auch für Leute ohne Verband. Ohne Eintrag: ja
// Als Funktion angelegt, weil Funktionen schon bestehen, bevor eine Datei läuft: Der Eintrag gelingt auch mitten im Importkreis.
export function anschluss(k, fn) { anschluss[k] = fn; }

// ---------- Nachschlagen ----------
export function verband(w, id) { if (!id) return null; let M = w._vbm; if (!M) { M = w._vbm = new Map(); for (const V of w.vb) M.set(V.id, V); } return M.get(id) || null; }
export const verbandVon = (w, u) => (u && u.vb ? verband(w, u.vb) : null);
// lebende Leute eines Verbands, in der Reihenfolge von V.ids
export function leute(w, V) { const L = []; for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && u.vb === V.id) L.push(u); } return L; }
// A projectile can land after the last rank update. Plan with survivors without reordering them mid-tick.
const isField = w => w.mission?.id === 'field' || !!w.mission?.feldSchlacht;
export const deploymentSize = (w, v) => v.neu && isField(w) ? leute(w, v).length : v.n;
export const gattung = u => { const d = UNITS[u.u]; return d.mount ? 'reiter' : d.rng ? 'schuetzen' : 'fuss'; };
const werte = u => (u.sc ? trained(u.u, u.sc, u.gr) : UNITS[u.u]); // mit Kampfschule
// Wer darf ins Glied? Kein Gerät, keine Bedienung, kein Burgherr, keine Helfer
export const tauglich = u => { const d = u && UNITS[u.u]; return !!d && !!u.mil && u.hp > 0 && !u.rm && !u.crew && !u.under && !u.dock && !d.engine && !d.hero && !d.beast && !T.OHNE.includes(u.u); };
// Flieht dieser Mann mit seinem Verband? Für Prüfungen und Zielwahl
export const flieht = (w, u) => !!u.vb && verband(w, u.vb)?.ph === 'flieht';
// Ist der Verband noch stark genug, um von sich aus anzugreifen?
export const stark = V => V.n >= V.n0 * T.ZERSCHLAGEN;
// Schauplatz: Gilt dieser Kriegsbrauch (BRAUCH in js/data/schlacht.js) für den Spieler im Jahr der Partie? → Eintrag oder null
export const jahr = w => w.opt?.jahr || w.mission?.jahr || (w.flags?.kal && w.time().year) || ZEIT.vorgabe; // flags.kal: Kalender der Preußen-Kampagne
export function brauch(w, pl, id) { const b = BRAUCH[id], j = jahr(w), p = w.pl[pl]?.partei; if (!b || j < b.ab || j > b.bis) return null; if (b.partei && !(Array.isArray(b.partei) ? b.partei.includes(p) : b.partei === p)) return null; return b; }

// ---------- Gestalt: Plätze ----------
// Vorn ist (sin yaw, cos yaw), rechts ist (−cos yaw, sin yaw). Rotte 0 steht am linken Flügel, Glied 0 vorn. Der Anker ist die Mitte des ersten Glieds.
export const breite = (n, g = 'fuss') => (T.TIEFE[g] ? max(1, ceil(n / T.TIEFE[g])) : clamp(round(sqrt(n * (T.FORM[g] || T.FORM.fuss))), min(n, T.BREIT[0]), min(n, T.BREIT[1])));
// Platz k in der Welt. V braucht nur x, z, yaw, We, ab, gl: Dieselbe Rechnung dient der Simulation und der Vorschau
export function platz(V, k, aus = [0, 0], yaw = V.yaw) { const W = V.We, lat = (k % W - (W - 1) / 2) * V.ab + (V.ql || 0), back = floor(k / W) * V.gl, s = sin(yaw), c = cos(yaw); aus[0] = V.x - c * lat - s * back; aus[1] = V.z + s * lat - c * back; return aus; }
// Platznummern für n Mann bei Breite W: volle Glieder, das letzte steht mittig
export function sitze(n, W) { const L = [], voll = floor(n / W) * W, a = (W - (n - voll)) >> 1; for (let k = 0; k < voll; k++) L.push(k); for (let k = voll; k < n; k++) L.push(k + a); return L; }
export const glieder = (n, W) => ceil(n / max(1, W));
// Von welcher Seite kommt (x, z)? 0 vorn, 1 Flanke, 2 Rücken. Gemessen am Blick des Verbands, nicht des Mannes
export function seite(V, x, z) { const a = abs(wink(atan2(x - V.mx, z - V.mz) - V.yaw)); return a <= T.WINKEL.front * GRAD ? 0 : a >= T.WINKEL.ruecken * GRAD ? 2 : 1; }
// Steht der Mann im Glied, oder ist er abkommandiert, auf der Mauer, am Gerät?
const dabei = u => !u.o && !u.up && !u.lk && !u.crew;
const begehbar = (w, x, z, pl) => w.inside(x, z, 1) && (w.nav.solid[w.idx(x, z)] === 0 || w.nav.pass(w.idx(x, z), pl));

// Aufstellung mehrerer Verbände an einer gezogenen Front von (x, z) nach (x2, z2). Ändert nichts.
// Länge unter STELL.kurz (oder ohne zweiten Punkt): Breiten bleiben, (x, z) ist die Mitte. Blick: yaw, sonst weg vom jetzigen Standort.
// Nahkämpfer und Reiter teilen sich die Front nach Kopfzahl, in ihrer jetzigen Ordnung von links nach rechts. Schützen stehen als zweites Treffen dahinter.
// → [{ id, x, z, yaw, W, glieder, p: [[x, z, frei] …] }]
export function vorschau(w, vb, x, z, x2, z2, yaw, layout) { return aufstellung(w, (Array.isArray(vb) ? vb : [vb]).map(v => (typeof v === 'object' ? v : verband(w, v))).filter(Boolean), x, z, x2, z2, yaw, layout, layout === 'narrow'); }
function aufstellung(w, Vs, x, z, x2, z2, yaw, layout, exact = false) {
  if (!Vs.length || !fin(x) || !fin(z)) return [];
  const player = mensch(w, Vs[0].pl);
  if (player) {
    if (isField(w) && Vs.some(v => v.neu)) {
      Vs = Vs.map(v => v.neu ? { ...v, n: deploymentSize(w, v) } : v).filter(v => v.n);
      if (!Vs.length) return [];
    }
    x = clamp(x, 1, w.N - 2); z = clamp(z, 1, w.N - 2);
    if (fin(x2) && fin(z2)) { x2 = clamp(x2, 1, w.N - 2); z2 = clamp(z2, 1, w.N - 2); }
  }
  const len = fin(x2) && fin(z2) ? hyp(x2 - x, z2 - z) : 0, kurz = len < T.STELL.kurz; let sx = 0, sz = 0; for (const V of Vs) { sx += V.mx; sz += V.mz; } sx /= Vs.length; sz /= Vs.length;
  let mx = x, mz = z, blick;
  if (kurz) blick = fin(yaw) ? yaw : hyp(x - sx, z - sz) > 0.5 ? atan2(x - sx, z - sz) : Vs[0].yaw;
  else {
    mx = (x + x2) / 2; mz = (z + z2) / 2;
    const a = atan2((z2 - z) / len, -(x2 - x) / len), b = a + PI;
    const forward = fin(yaw) ? abs(wink(a - yaw)) <= abs(wink(b - yaw)) : sin(a) * (mx - sx) + cos(a) * (mz - sz) >= 0;
    // Reusing the preview's facing in a queued order must preserve its exact angle.
    blick = forward ? a : player || !fin(yaw) ? wink(b) : b;
  }
  const rx = -cos(blick), rz = sin(blick), fx = sin(blick), fz = cos(blick), out = []; let vorn = Vs.filter(V => V.g !== 'schuetzen'), hinten = Vs.filter(V => V.g === 'schuetzen'); if (!vorn.length) { vorn = hinten; hinten = []; }
  if (player) {
    const plans = frontLayout(vorn, hinten, len, mx, mz, blick, w.N, layout);
    // A fallback must fit as drawn, without snapping anchors across an obstacle.
    if (exact) {
      const center = w.idx(mx, mz);
      if (w.nav.solid[center] || plans.some(a => a.cx !== mx || a.cz !== mz ||
          w.nav.solid[w.idx(a.x, a.z)] || !w.nav.clear(center, w.idx(a.x, a.z), a.group.pl, Infinity))) return [];
    }
    return plans.map(({ group, ...plan }) => {
      let anchor = ortFuer(w, group, plan.x, plan.z);
      if (exact && anchor && (anchor[0] !== plan.x || anchor[1] !== plan.z)) anchor = null;
      if (anchor) [plan.x, plan.z] = anchor;
      const shape = { ...plan, We: plan.W, ab: group.ab, gl: group.gl };
      const p = sitze(group.n, plan.W).map(slot => {
        const [x, z] = platz(shape, slot);
        return [x, z, anchor && begehbar(w, x, z, group.pl) ? 1 : 0];
      });
      return { id: group.id, ...plan, p };
    });
  }
  const lege = (L, back) => {
    if (!L.length) return 0; L = L.slice().sort((a, b) => a.mx * rx + a.mz * rz - b.mx * rx - b.mz * rz || a.id - b.id); const k = L.length, luecke = T.STELL.luecke * (k - 1), sum = L.reduce((a, V) => a + V.n, 0) || 1; let tief = 0;
    const B = L.map(V => (kurz ? V.W : clamp(round((len - luecke) * V.n / sum / V.ab), min(V.n, T.BREIT[0]), max(1, V.n)))), lang = L.map((V, i) => (kurz ? B[i] * V.ab : (len - luecke) * V.n / sum)); let s = -(lang.reduce((a, b) => a + b, 0) + luecke) / 2;
    L.forEach((V, i) => { const m = s + lang[i] / 2; s += lang[i] + T.STELL.luecke; const W = min(B[i], max(1, V.n)), [ox, oz] = ortFuer(w, V, mx + rx * m - fx * back, mz + rz * m - fz * back) || [mx + rx * m - fx * back, mz + rz * m - fz * back], A = { x: ox, z: oz, yaw: blick, We: W, ab: V.ab, gl: V.gl }, q = [0, 0]; tief = max(tief, (glieder(V.n, W) - 1) * V.gl); out.push({ id: V.id, x: A.x, z: A.z, yaw: blick, W, glieder: glieder(V.n, W), p: sitze(V.n, W).map(j => { platz(A, j, q); return [q[0], q[1], begehbar(w, q[0], q[1], V.pl) ? 1 : 0]; }) }); }); return tief;
  };
  const tief = lege(vorn, 0); lege(hinten, tief + T.STELL.treffen); return out;
}

// ---------- Bilden, Auflösen, Teilen, Vereinen ----------
// Gestalt eines Verbands: Jedes Feld ist von Anfang an da. Ein neues Feld bekommt hier seine Vorgabe, dann laden auch ältere Stände damit. Erklärung der Felder: docs/SCHLACHT.md
export const leer = () => ({
  id: 0, pl: 0, g: 'fuss', nr: 0, ids: [], // Kennung, Spieler, Gattung, Nummer für die Karte, Leute
  W: 1, We: 1, ab: T.ABSTAND.dicht, gl: T.GLIED, dicht: 1, x: 0, z: 0, yaw: 0, // Gestalt und Lage
  bef: 'halten', zx: 0, zz: 0, zyaw: 0, ziel: 0, fest: 0, mit: 0, bei: 0, q: [], feuer: 1, verf: 0, zg: 0, oben: 0, // Auftrag. fest = gezogene Front, bleibt stehen, wie sie gezogen wurde. mit = gemeinsames Marschtempo mit den anderen, die denselben Befehl bekamen (0 = eigenes). bei = Fußvolk, auf das Reiter mit dem Anritt warten
  ph: 'steht', pt: 0, mo: 70, mo0: 70, mue: 0, zh: 1, n0: 0, n: 0, hp0: 0, fu: 0, ba: 0, baT: 0, // Zustand und Leute
  line: 0, // Retain deployment lines on short turns and follow-up orders.
  disengage: false, // A move ordered during contact takes priority over pursuing the current opponent.
  kt: -9999, fl: 0, rk: 0, shT: -9999, wT: -9999, wk: 0, vz: 0, vzT: -9999, paT: -9999, // Merker
  fd: 99, fx: 0, fz: 0, nf: 0, geg: 0, err: 1, mx: 0, mz: 0, sx: 0, sz: 0, // Feindbild, Schwerpunkt, Sammelpunkt
  ort: null, // [x, z]: Ort des letzten Befehls. Nur von hier aus gehen Schützen weiter vor, sonst kröchen sie Feind um Feind bis unter die Mauer
  heim: null, // [x, z]: wohin ein Marschbefehl ging, bevor der Verband brach
  hin: null, // [x, z, vor | sturm, Gebäude]: Ziel eines Angriffs, dem noch Mauer oder Tor im Weg sind. Gebäude: Kennung = wird eingerissen, sobald man dort ist, 0 = nur das Tor war gemeint, danach bleibt man davor stehen
  wart: 0, // 1 = wartet außer Schussweite, bis ein Weg zu hin offen ist, 2 = tritt dabei gerade einem Ausfall entgegen
  weg: null, wi: 0, wg: -1, neu: 0, ql: 0, // der eine Weg, Lücken schließen steht aus, Versatz nach rechts in der Enge (enge.js)
  nah: 99, sch: 0, dr: 0, zu: 0, st: 0, bl: 0, abT: 0, an: [], apT: -9999, hiT: -999, finteT: 0, finteX: 0, finteZ: 0, wendeT: 0, bs: -9999, sa: -9999, sN: 0, // Gedränge: nächster Feind überhaupt, laufender Schub, Druckkonto, dreht gerade, wartet hinter eigenen Leuten, Schützen sehen vor lauter Mauer kein Ziel, Sperre der Ablösung, wer noch seinen Hieb aus der Bewegung hat, Anritt abgeprallt, Hinterhalt-Meldung, Scheinflucht, Beschuss, Salve frei bis, Treffer der Salve
  last: 1, masse: 1, spiess: 0, tempo: 2, rw: 0, // Festwerte beim Bilden
  // Merker, die meist fehlen. Sie stehen hier mit undefined und werden mit = undefined gelöscht, nie mit delete: Ein delete verwandelt das ganze Fähnlein in eine Nachschlagetabelle, und danach ist jeder Zugriff darauf um ein Vielfaches langsamer (tests/figurform.mjs).
  // Im Spielstand fehlen sie wie bisher. Auch ein delete auf das zuletzt angefügte Feld macht das Fähnlein für immer langsam. Wo eines noch steht, gilt der Gewinn danach nicht mehr: V.stb und V.stw in bresche.js (Rückruf nach dem Ausfall)
  ws: undefined, ersatz: undefined, fw: undefined, hier: undefined, wille: undefined, kehr: undefined, zt: undefined, stumm: undefined, zug: undefined, zugT: undefined, waitForMarch: undefined, durch: undefined, letzt: undefined, linePoint: undefined, meleeFocus: undefined, los: undefined, loesVon: undefined, stT: undefined, reserveTurn: undefined, hinein: undefined, danach: undefined, eil: undefined, fass: undefined, opening: undefined, stb: undefined, stw: undefined, ers: undefined, ank: undefined,
});
export const ruestung = u => { const d = UNITS[u.u]; return d.rng ? 3 : d.armor === 'plate' ? 0 : d.armor === 'mail' ? 1 : 2; }; // Rüstung nach vorn
const nummer = (w, pl) => { let n = 1; while (w.vb.some(V => V.pl === pl && V.nr === n)) n++; return n; };
// Leute einer Gattung in Haufen um je Mann schneiden, von links nach rechts. Rein, die Vorschau rechnet damit. o: { yaw, je } → { yaw, L: [[Leute] …] }
export function haufen(A, g, o = {}) {
  A = A.slice();
  const size = min(T.HOECHST, o.je || T.SOLL[g]);
  // Pair newly formed wings. Existing companies keep their membership.
  const paired = o.wings && g === 'reiter' && A.length >= 2 * T.MIN;
  const k = paired ? 2 * max(1, round(A.length / (2 * size))) : max(ceil(A.length / T.HOECHST), round(A.length / size), 1);
  const je = ceil(A.length / k); let sy = 0, cy = 0; for (const u of A) { sy += sin(u.yaw); cy += cos(u.yaw); } const yaw = fin(o.yaw) ? o.yaw : atan2(sy, cy), rx = -cos(yaw), rz = sin(yaw);
  // Subtract two complete projections. With aligned ranks the ungrouped
  // expression can put A before B and B before A on the next sort.
  if (k > 1) A.sort((a, b) => (a.x * rx + a.z * rz) - (b.x * rx + b.z * rz) || a.id - b.id);
  const boundary = i => paired ? round(i * A.length / k) : i * je;
  // Idle riders may face across the battlefield. If the two wings are
  // separated along that axis, keep the lateral order within each wing.
  if (paired && !A.some(u => u.vb)) {
    const depth = u => u.x * rz - u.z * rx;
    const values = A.map(depth).sort((a, b) => a - b);
    const mid = boundary(k / 2), left = values[mid - 1], right = values[mid];
    if (right - left > max(left - values[0], values.at(-1) - right)) {
      const first = A.length % 2 === 1 || depth(A[0]) <= left;
      const secondWing = u => (depth(u) <= left) !== first;
      A.sort((a, b) => Number(secondWing(a)) - Number(secondWing(b)));
    }
  }
  return { yaw, L: Array.from({ length: k }, (_, i) => A.slice(boundary(i), boundary(i + 1))) };
}
// Aus tauglichen Leuten eines Spielers Fähnlein bilden: je Gattung getrennt, große Haufen in Stärken um SOLL. o: { W, yaw, je }. → [Verband …], leer = zu wenige
export function bilden(w, pl, ids, o = {}) {
  const G = {}, out = [], alt = new Set(); for (const id of new Set(ids)) { const u = w.unit(id); const A = verbandVon(w, u); if (u && u.pl === pl && tauglich(u) && !(A && geschlagen(A))) (G[gattung(u)] ||= []).push(u); }
  for (const g of GATTUNGEN) { const A = G[g]; if (!A || A.length < T.MIN) continue; for (const u of A) if (u.vb) alt.add(u.vb); const H = haufen(A, g, o); for (const teil of H.L) out.push(einer(w, pl, g, teil, { ...o, yaw: H.yaw })); }
  for (const id of alt) {
    const A = verband(w, id);
    if (!A) continue;
    // A player's new front only redirects selected soldiers. Save the march
    // of a dissolving remnant before ordnen reassigns its original slots.
    if (o.keepRemainder && A.g !== 'schuetzen' && A.fd > T.SICHT) {
      const remaining = leute(w, A);
      if (remaining.length < T.REST) for (const u of remaining) keepMarch(w, u);
    }
    ordnen(w, A);
    if (A.n < T.REST) aufloesen(w, A);
  }
  return out;
}
const geschlagen = V => V.ph === 'flieht' || MO.wankt(V); // läuft davon: lässt sich weder auflösen noch neu bilden, sonst wäre das ein Heilmittel gegen die Flucht
// A new selection can mix soldiers from different routes. Finish each march
// at the soldier's former slots before assembling on the new front.
function keepMarch(w, u) {
  const source = verbandVon(w, u);
  if (source?.hin || source?.oben || u.up || u.crew) return false;
  const individual = u.o?.k === 'move' && u.oq.every(o => o.k === 'move');
  if (!source || (u.o && !source.waitForMarch)) return individual;
  if (u.o && !individual) return false;
  const marching = source.ph === 'marsch' && source.bef === 'halten' && source.ziel;
  if (!marching && !source.waitForMarch) return false;
  if (source.q.some(o => o.bef !== 'halten' || !fin(o.x) || !fin(o.z))) return individual;

  const route = [], from = nodeOf(w, u);
  let width = source.We;
  const add = (x, z, yaw, speed) => {
    const [sx, sz] = platz({ x, z, yaw, We: width, ab: source.ab, gl: source.gl }, u.vs);
    const n = w.nav.nearest(sx, sz, u.pl, from, 4, true);
    if (n >= 0) route.push({ k: 'move', n, spd: speed || source.tempo });
  };
  if (marching) add(source.zx, source.zz, source.zyaw, source.mit);
  for (const o of source.q) {
    width = o.W || width;
    add(o.x, o.z, o.yaw ?? source.zyaw, o.mit);
  }
  if (individual) {
    // Match the individual queue limit in army.js on repeated splits.
    for (const step of route) if (u.oq.length < 12) u.oq.push(step);
    return true;
  }
  if (!route.length) return false;
  frei(u);
  u.o = route.shift();
  u.oq = route;
  return true;
}
function einer(w, pl, g, L, o) {
  const n = L.length; let x = 0, z = 0, last = 0, masse = 0, spiess = 0, hp = 0, tempo = 9, rw = 99, mm = 0, mue = 0, hoch = 0; const grund = MO.grundmoral(w, L); for (const u of L) { const d = UNITS[u.u], a = armorOf(u); rw = min(rw, werte(u).rng || 0); x += u.x; z += u.z; last += T.MUEDE.last[a] ?? 1; masse += d.mount ? T.MASSE.ross : T.MASSE[d.kind] ?? T.MASSE[a] ?? 1; if (d.vsMount) spiess++; hp += u.mhp; tempo = min(tempo, werte(u).spd); const A = verbandVon(w, u); if (A) { A.neu ||= 1; A.n0--; A.hp0 -= u.mhp; mm += min(grund, A.mo); mue += A.mue; } else mm += grund; if (u.up) hoch++; }
  x /= n; z /= n; L.sort((a, b) => ruestung(a) - ruestung(b) || b.gr - a.gr || a.id - b.id); const W = clamp(o.W | 0 || breite(n, g), 1, n), ab = T.ABSTAND.dicht * (g === 'reiter' ? T.ROSS : 1), gl = T.GLIED * (g === 'reiter' ? T.ROSS : 1), yaw = o.yaw, v = (glieder(n, W) - 1) * gl / 2;
  const V = Object.assign(leer(), { id: w.nid++, pl, g, nr: nummer(w, pl), ids: L.map(u => u.id), W, We: W, ab, gl, x: x + sin(yaw) * v, z: z + cos(yaw) * v, yaw, zyaw: yaw, pt: w.t, mo: mm / n, mo0: grund, mue: mue / n, oben: hoch * 2 > n ? 1 : 0, n0: n, n, hp0: hp, fx: x, fz: z, mx: x, mz: z, sx: x, sz: z, last: last / n, masse: masse / n, spiess: spiess / n, tempo, rw });
  V.zx = V.x; V.zz = V.z; const S = sitze(n, W); L.forEach((u, i) => {
    if (o.q && g !== 'schuetzen' && keepMarch(w, u)) V.waitForMarch = true;
    else frei(u);
    if (u.holdShots) delete u.holdShots;
    u.vb = V.id; u.vs = S[i]; u.vt = w.t; u.vf = 0;
  });
  V.fu = L[min(n - 1, W >> 1)].id; V.ba = (L.find(u => u.u === 'banner') || L[min(n - 1, W + (W >> 1))]).id; w.vb.push(V); w._vbm = null; sag(w, V, 'gebildet'); return V;
}
// Eigenen Befehl eines Mannes streichen. Wer gerade auf Treppe, Leiter oder am Seil ist, bringt das zu Ende
function frei(u) { u.o = null; u.oq = []; u.tg = 0; u.fill = -1; u.slot = -1; u.stk = 0; u.pw = 0; if (!(u.path && u.lk && u.lift)) u.path = null; if (!u.cl?.s) u.cl = null; }
// Alle zurück ins Glied. herab = auch von der Mauer herunter
function rufen(w, V, herab) { for (const u of leute(w, V)) { if (u.o && !u.crew) frei(u); if (herab) u.hu = 0; } if (herab) V.oben = 0; }
export function aufloesen(w, V) { for (const u of leute(w, V)) { u.vb = 0; u.vs = -1; u.vf = 0; u.hx = u.x; u.hz = u.z; u.hu = u.up; u.path = null; } const i = w.vb.indexOf(V); if (i >= 0) w.vb.splice(i, 1); w._vbm = null; sag(w, V, 'aufgeloest'); const h = V.ph === 'flieht' && V.heim, L = h ? V.ids.filter(i => w.unit(i)?.hp > 0) : []; if (L.length) w.cmd({ t: 'order', pl: V.pl, ids: L, o: 'move', x: h[0], z: h[1] }); } // versprengte Reste gehen dorthin, wohin sie sollten
// Der rechte Flügel wird ein eigenes Fähnlein mit gleicher Moral und Müdigkeit. → neuer Verband oder null (zu wenige)
export function teilen(w, V) {
  const L = leute(w, V).sort((a, b) => a.vs % V.We - b.vs % V.We || a.vs - b.vs), h = L.length >> 1; if (h < T.MIN || geschlagen(V)) return null; const n0 = V.n0, hp0 = V.hp0, R = L.slice(L.length - h), f = h / L.length, alt = V.We, B = einer(w, V.pl, V.g, R, { yaw: V.yaw, W: max(1, alt >> 1) });
  B.mo = V.mo; B.mo0 = V.mo0; B.mue = V.mue; B.n0 = max(h, round(n0 * f)); B.hp0 = hp0 * f; V.n0 = n0 - B.n0; V.hp0 = hp0 - B.hp0; B.feuer = V.feuer; B.verf = V.verf; B.dicht = V.dicht; B.ab = V.ab; V.W = max(1, alt - (alt >> 1)); ordnen(w, V, true);
  const k = (alt - V.We) / 2 * V.ab; V.x += cos(V.yaw) * k; V.z -= sin(V.yaw) * k; V.zx = V.x; V.zz = V.z; return B; // der Rest rückt an den linken Flügel der alten Front
}
// Alle in den ersten Verband. → '' oder Grund
export function vereinen(w, Vs) {
  const A = Vs[0], sum = Vs.reduce((a, V) => a + V.n, 0); if (Vs.length < 2) return WORT.nein.keiner; if (Vs.some(V => V.g !== A.g || V.pl !== A.pl)) return WORT.nein.mischung; if (sum > T.HOECHST) return WORT.nein.zuviele; if (Vs.some(V => V.ph === 'flieht')) return WORT.nein.flieht;
  A.mo = Vs.reduce((a, V) => a + V.mo * V.n, 0) / sum; A.mue = Vs.reduce((a, V) => a + V.mue * V.n, 0) / sum; A.mo0 = max(...Vs.map(V => V.mo0));
  for (const B of Vs.slice(1)) { for (const u of leute(w, B)) { u.vb = A.id; u.vs = 9999 + u.vs; A.ids.push(u.id); } A.n0 += B.n0; A.hp0 += B.hp0; w.vb.splice(w.vb.indexOf(B), 1); sag(w, B, 'aufgeloest'); } w._vbm = null; A.W = breite(sum, A.g); ordnen(w, A, true); return '';
}
// Lücken schließen. In jeder Rotte rückt der Hintermann auf, flache Rotten füllen sich aus den tiefsten. Reichen die Leute nicht mehr für die Breite, wird die Front schmaler.
// alles = ganz neu einteilen (neue Breite, Enge, Sammeln). → lebende Leute. Ist der Führer oder Bannerträger in einen anderen Verband gewechselt (nicht gefallen), rückt einer nach
function ordnen(w, V, alles) {
  if (V.ank) V.ank = undefined; // js/sim/ankunft.js
  if (alles && schwenkt(w, V)) V.zu = 0; // Die neuen Rotten haben andere Flügelmänner.
  const L = leute(w, V), n = L.length; V.ids = L.map(u => u.id); V.n = n; if (!n) return L; for (const k of ['fu', 'ba']) if (V[k] && !L.some(u => u.id === V[k])) V[k] = (L.find(u => u.vs < V.We && u.id !== V.fu && u.id !== V.ba) || L[0]).id; const eng = anschluss.breite ? clamp(anschluss.breite(w, V) | 0, 1, V.W) : V.W, W = min(eng, n);
  if (alles || W !== V.We) { L.sort((a, b) => a.vs - b.vs || a.id - b.id); V.We = W; const S = sitze(n, W); L.forEach((u, i) => { u.vs = S[i]; }); return L; }
  const R = Array.from({ length: W }, () => []); for (const u of L) R[u.vs % W].push(u); for (const r of R) r.sort((a, b) => a.vs - b.vs);
  for (let k = 0; k < n; k++) { let lo = 0; for (let c = 1; c < W; c++) if (R[c].length < R[lo].length) lo = c; let hi = -1; for (let c = 0; c < W; c++) if (R[c].length > R[lo].length + 1 && (hi < 0 || R[c].length > R[hi].length || (R[c].length === R[hi].length && abs(c - lo) < abs(hi - lo)))) hi = c; if (hi < 0) break; R[lo].push(R[hi].pop()); }
  R.forEach((r, c) => r.forEach((u, g) => { u.vs = g * W + c; })); return L;
}

// ---------- Befehle ----------
// Abschnitt wechseln. Ohne zwang hält jeder Abschnitt mindestens PHASE_MIN, damit Ton und Karten nicht flackern. Meldet den Wechsel als Ereignis
export function phase(w, V, ph, zwang) {
  if (V.ph === ph || (!zwang && w.t - V.pt < T.PHASE_MIN)) return false;
  if (V.los && ph !== 'marsch' && ph !== 'weicht') V.los = undefined; // angekommen: Er schlägt wieder zu
  if (ph !== 'marsch') { V.disengage = false; if (V.reserveTurn) V.reserveTurn = undefined; if (V.opening) V.opening = undefined; }
  // Ein Nachdrehen im Stand ist kein Schwenkbefehl im Gedränge und umgekehrt.
  const von = V.ph;
  if (V.zu && V.fest && V.g === 'fuss' && (von === 'gedraenge' || (ph === 'gedraenge' && V.ziel)) && mensch(w, V.pl)) V.zu = 0;
  V.ph = ph; V.pt = w.t; if (ph !== 'marsch' && ph !== 'anlauf') V.mit = 0;
  sag(w, V, ph, { von, geg: V.geg }); return true;
}
// Ein Befehl an einen Verband. c: { bef: 'halten' | 'vor' | 'sturm' | 'zurueck', x, z, yaw, W, q }. Mit q hängt er an die Kette. → '' oder Grund der Ablehnung
// tg (Einheit oder Verband) nennt den Gegner, dem vor und sturm gelten. Ein Ort, den niemand erreicht, wird zum nächsten erreichbaren.
// Ohne q ruft der Befehl alle zurück, die einzeln abkommandiert sind
const hoert = (V, greift) => (V.ph === 'flieht' ? WORT.nein.flieht : greift && MO.wankt(V) ? WORT.nein.wankt : '');
// Kachel, von der aus der Verband seinen Weg sucht: der Anker, und liegt der in Haus oder Mauer, der nächste Fleck, den die Leute erreichen. −1 = keiner
function boden(w, V) { if (begehbar(w, V.x, V.z, V.pl)) return w.idx(V.x, V.z); const u = leute(w, V)[0]; return w.nav.nearest(V.x, V.z, V.pl, u ? nodeOf(w, u) : -1, 14); }
// Ein Ort, den der Verband erreicht: am Kartenrand geklemmt, sonst die nächste erreichbare Kachel. → [x, z] oder null. Befehl und Vorschau rechnen damit
function ortFuer(w, V, x, z) { x = clamp(x, 1, w.N - 2); z = clamp(z, 1, w.N - 2); const a = boden(w, V); if (begehbar(w, x, z, V.pl) && (a < 0 || w.nav.reach(a, w.idx(x, z), V.pl))) return [x, z]; const i = w.nav.nearest(x, z, V.pl, a, 40); return i < 0 ? null : [i % w.N + 0.5, floor(i / w.N) + 0.5]; }
// A player's attack on a field soldier names that soldier, even in a formation.
const orderedSoldier = (w, V, id) => V.g === 'schuetzen' ? fieldSoldier(w, V, id) : null;
function fieldSoldier(w, V, id) {
  if (!id || V.oben || !mensch(w, V.pl)) return null;
  const u = w.unit(id);
  return tauglich(u) && !u.up && !u.inside && w.foe(V.pl, u.pl) && (V.verf || !flieht(w, u)) ? u : null;
}
// Wohin soll es gegen den Gegner tg (Einheit oder Verband) gehen? → Verband, Einheit oder null
function gegner(w, V, tg) {
  const focus = orderedSoldier(w, V, tg);
  if (focus) return focus;
  const u = tg && w.unit(tg), G = verband(w, u && u.vb ? u.vb : tg);
  if (G) return w.foe(V.pl, G.pl) ? G : null;
  return u && u.hp > 0 && !u.rm && !u.under && !u.inside && w.foe(V.pl, u.pl) ? u : null;
}
// A stationary company can still be demolishing a building on individual orders.
// MAUER_HACKEN. Die Fähnlein, die dasselbe Mauerstück einreißen sollen
const bresche = (w, V) => w.vb.filter(Q => Q.pl === V.pl && Q.danach && Q.danach !== 1 && Q.danach[2] === V.danach[2] && Q.danach[3] === V.danach[3]);
// Das Mauerstück ist gefallen und keiner schlägt mehr: Alle Fähnlein dieses Angriffs rücken auf die Hofseite vor, nebeneinander, damit sie sich dort nicht gegenseitig den Weg versperren.
// Die Plätze werden erst jetzt gesucht. Vorher war der Hof verschlossen, und jeder erreichbare Platz hätte draußen gelegen
// Das befohlene Mauerstück ist gefallen, und in Richtung Hof steht gleich dahinter noch eine Reihe: deren Stück [x, z], sonst null
function hinterreihe(w, V) {
  const d = V.danach, N = w.N, feind = (x, z) => w.inside(x, z) && w.wk[z * N + x] && !w.friend(w.wown[z * N + x], V.pl); if (feind(d[2] | 0, d[3] | 0)) return null;
  const quer = abs(d[0] - d[2]) >= abs(d[1] - d[3]), sx = quer ? Math.sign(d[0] - d[2]) : 0, sz = quer ? 0 : Math.sign(d[1] - d[3]);
  for (let k = 1; k <= 3; k++) if (feind((d[2] | 0) + sx * k, (d[3] | 0) + sz * k)) return [(d[2] | 0) + sx * k, (d[3] | 0) + sz * k];
  return null;
}
// Das befohlene Mauerstück ist seit MAUER_HACKEN.warten Sekunden gefallen: Länger wartet das Fähnlein nicht auf die Kameraden, die noch Nachbarstücke einreißen
function gefallen(w, V) {
  const d = V.danach; if (w.wk[(d[3] | 0) * w.N + (d[2] | 0)] && !w.friend(w.wown[(d[3] | 0) * w.N + (d[2] | 0)], V.pl)) return false;
  d[4] ??= w.t; return w.t - d[4] >= T.MAUER_HACKEN.warten * 10;
}
function durchbruch(w, V) {
  const d = V.danach, G = bresche(w, V).filter(Q => Q.bef === 'vor' && !Q.ziel && !Q.zg && !Q.hin && !Q.q.length);
  // Mehrreihige Mauer: Hinter dem gefallenen Stück steht noch eines. Dann schlagen alle dort weiter, auch wer gerade ein Nachbarstück der äußeren Reihe bearbeitet
  const r = G.length && hinterreihe(w, V); if (r) { for (const Q of G) Q.danach = undefined; if (w.cmd({ t: 'order', pl: V.pl, ids: G.flatMap(Q => Q.ids), o: 'att', w: r, x: d[0], z: d[1], quiet: true }).ok) return; }
  const P = aufstellung(w, G, d[0], d[1], undefined, undefined, atan2(d[0] - d[2], d[1] - d[3]));
  for (const Q of G) { const q = P.find(p => p.id === Q.id); Q.danach = undefined; if (!befehl(w, Q, { bef: 'vor', x: q ? q.x : d[0], z: q ? q.z : d[1] }) && T.MAUER_HACKEN.nah) Q.durch = 1; }
  if (V.danach) V.danach = undefined;
}
// WARTEN.kolonne: einfacher Marsch des Spielers, kein Feind in der Nähe, und die Front ist für eine Engstelle schmaler als befohlen. In der Kolonne erreicht der Zusammenhalt die Schwelle kaum, und der Anker kröche den ganzen Weg mit halbem Tempo
const kolonne = (w, V) => { const K = T.WARTEN.kolonne; return !!K && V.bef === 'halten' && V.We < min(V.W, V.n) && V.fd > K.fern && mensch(w, V.pl) && !gefuehrt(w, V) && (K.feld || !feldschlacht(w)); };
// Schlägt noch einer aus dem Fähnlein auf ein Mauerstück ein?
const hackt = (w, V) => V.ids.some(id => { const u = w.unit(id); return u?.vb === V.id && u.hp > 0 && !u.rm && u.o?.k === 'wall'; });
function attackingBuilding(w, V) {
  return mensch(w, V.pl) && V.ids.some(id => {
    const u = w.unit(id);
    return u?.vb === V.id && u.hp > 0 && !u.rm && u.o?.k === 'bld';
  });
}
// A firing line has stopped moving, but its offensive order is still active.
function firingInAdvance(w, V) {
  if ((V.bef !== 'vor' && V.bef !== 'sturm') || !(V.rw > 0 && V.feuer > 0)) return false;
  const focus = orderedSoldier(w, V, V.zg);
  const distance = focus ? hyp(focus.x - V.x, focus.z - V.z) : V.fd;
  // Der angeklickte Mann steht weiter hinten: Kommt vorher ein anderer nahe heran, den sie frei treffen, halten sie dafür. Sonst liefen sie an der vorderen Reihe vorbei ins Handgemenge
  if (focus && distance >= V.rw - 1 && T.FEUER.davor && V.nah < V.rw - T.FEUER.davor && mensch(w, V.pl) && naeher(w, V, V.rw - T.FEUER.davor)) { V.ersatz = w.t; return true; }
  return distance < V.rw - 1 && holdFireLine(w, V);
}
// The destination of an attack-move survives a pause to shoot. A targeted enemy's position does not.
function pendingAdvance(w, V) {
  return V.ziel && (V.bef === 'vor' || zumOrt(w, V)) && !V.zg && !V.hin && mensch(w, V.pl) && hyp(V.zx - V.x, V.zz - V.z) > 2;
}
function busy(w, V) {
  if (V.waitForMarch || V.q.length || (V.ph !== 'steht' && V.ph !== 'sammelt')) return true;
  if (V.ph === 'steht' && mensch(w, V.pl) && (pendingAdvance(w, V) || firingInAdvance(w, V))) return true;
  return attackingBuilding(w, V);
}
// WIEDER_VOR.merk: Ein Fähnlein des Spielers, das wankt oder flieht, lehnt den Angriffsbefehl ab. Bisher war er damit verloren, und es blieb nach dem Sammeln stehen, während die anderen kämpften.
// Jetzt merkt es sich den abgelehnten Befehl und nimmt ihn auf, sobald es steht und die Moral reicht (wiederVor)
function merkAngriff(w, V, bef, x, z) { if (T.WIEDER_VOR?.merk && mensch(w, V.pl)) V.letzt = [bef, clamp(x, 1, w.N - 2), clamp(z, 1, w.N - 2), 1]; }
export function befehl(w, V, c) {
  const nein = hoert(V, c.bef === 'vor' || c.bef === 'sturm'); if (nein) { if ((c.bef === 'vor' || c.bef === 'sturm') && fin(c.x) && fin(c.z)) merkAngriff(w, V, c.bef, c.x, c.z); else if (!c.q && !w._in) V.letzt = undefined; return nein; } // auch ein überhörter Rückruf zählt: Er löscht den gemerkten Angriff
  const o = { bef: c.bef }; if (fin(c.x) && fin(c.z)) { o.x = clamp(c.x, 1, w.N - 2); o.z = clamp(c.z, 1, w.N - 2); } if (fin(c.yaw)) o.yaw = c.yaw; if (c.W > 0) o.W = c.W | 0; if (c.fest) o.fest = 1; if (c.line > 0) o.line = c.line; if (c.mit > 0) o.mit = c.mit; if (c.bei) o.bei = c.bei;
  const G = (c.bef === 'vor' || c.bef === 'sturm') && gegner(w, V, c.tg); if (G) { o.tg = G.id; o.x ??= G.mx ?? G.x; o.z ??= G.mz ?? G.z; }
  // Keep the formation as the march objective, but remember the individual for close combat.
  if (G && G.id !== c.tg && V.g === 'fuss' && fieldSoldier(w, V, c.tg)) o.meleeFocus = c.tg;
  if (o.x !== undefined) { const p = (c.q && mensch(w, V.pl) && anschluss.vormauer?.(w, V, o.x, o.z)) || ortFuer(w, V, o.x, o.z); if (!p) return WORT.nein.weg; o.x = p[0]; o.z = p[1]; }
  // A bank can displace an intermediate waypoint. Keep the intended line
  // for subsequent translations, but always march to the reachable point.
  if (o.fest && o.mit && w.inside(c.x, c.z, 1) && !begehbar(w, c.x, c.z, V.pl)) o.linePoint = { x: c.x, z: c.z };
  if (c.q && (c.assembly || busy(w, V))) {
    if (c.assembly && !c.through) o.assembly = c.assembly;
    if (c.gather) o.gather = c.gather;
    if (V.q.length < T.KETTE) V.q.push(o);
    else if (mensch(w, V.pl)) return `Fähnlein ${V.nr} hat bereits ${T.KETTE} Folgeaufträge.`;
    return '';
  }
  V.q = []; rufen(w, V, 0); setz(w, V, o, c.gezogen); return '';
}
function withdrawalPoint(w, V) {
  const refuge = anschluss.rueckhalt?.(w, V, 'zurueck');
  if (refuge) return refuge;
  const dx = -sin(V.yaw), dz = -cos(V.yaw);
  const x = clamp(V.x + dx * T.WEICHEN.weit, 1, w.N - 2), z = clamp(V.z + dz * T.WEICHEN.weit, 1, w.N - 2);
  if (V.oben || !mensch(w, V.pl)) return [x, z];

  // Leave room behind friendly ranks. If the destination itself is blocked,
  // use the same diagonal or shorter steps as a fallback under pressure.
  const from = boden(w, V);
  if (from < 0 || !w.nav.reach(from, w.idx(x, z), V.pl, true)) return zurueck(w, V);
  const point = sammelplatz(w, V, x, z, dx, dz);
  return w.nav.clear(w.idx(x, z), w.idx(...point), V.pl) ? point : [x, z];
}
function setz(w, V, o, gezogen) {
  if (schwenkt(w, V)) V.zu = 0;
  if (V.eil) { if (o.bef === 'halten' && o.x === undefined && o.yaw === undefined) AN.haltHier(w, V); V.eil = undefined; }
  if (V.danach) V.danach = undefined;
  if (V.durch) V.durch = undefined;
  if (!w._in) { if (V.stw) V.stw = undefined; if (V.stb) V.stb = undefined; } // ein neuer Befehl des Spielers beendet das Weiterstürmen, die eigenen Folgebefehle im Takt nicht
  if (V.hinein) V.hinein = undefined;
  if (T.WIEDER_VOR && (o.bef === 'vor' || o.bef === 'sturm') && o.x !== undefined && mensch(w, V.pl)) V.letzt = [o.bef, o.x, o.z, 0]; else if (V.letzt) V.letzt = undefined; // der letzte Angriffsbefehl des Spielers, siehe wiederVor
  if (V.reserveTurn) V.reserveTurn = undefined;
  if (V.opening) V.opening = undefined;
  if (V.waitForMarch) V.waitForMarch = undefined;
  if (o.linePoint) V.linePoint = o.linePoint;
  else if (V.linePoint) V.linePoint = undefined;
  if (o.meleeFocus) V.meleeFocus = o.meleeFocus;
  else if (V.meleeFocus) V.meleeFocus = undefined;
  // Drop the cancelled aim before the next automatic search, even during reload.
  if (V.zg && V.zg !== o.tg && orderedSoldier(w, V, V.zg)) {
    for (const u of leute(w, V)) if (dabei(u) && u.tg === V.zg) u.tg = 0;
  }
  V.bef = o.bef; V.fest = o.fest || 0; V.line = o.line || 0; V.mit = o.mit || 0; V.bei = o.bei || 0; V.weg = null; V.hin = null; V.wart = 0; V.heim = null; V.ziel = o.x !== undefined ? 1 : 0; V.zg = o.tg || 0; if (V.ziel || o.bef !== 'halten') rufen(w, V, 1); if (o.W) { V.W = clamp(o.W, 1, T.HOECHST); ordnen(w, V, true); }
  if (V.ziel) { V.zx = o.x; V.zz = o.z; V.zyaw = o.yaw ?? (o.bef !== 'zurueck' && hyp(o.x - V.x, o.z - V.z) > T.SCHWENK.nah ? atan2(o.x - V.x, o.z - V.z) : V.yaw); } else { V.zx = V.x; V.zz = V.z; V.zyaw = o.yaw ?? V.yaw; }
  if (o.bef === 'zurueck' && !V.ziel) [V.zx, V.zz] = withdrawalPoint(w, V);
  if (V.fd >= 99 && (o.bef === 'vor' || o.bef === 'sturm')) lage(w, V); // gerade erst gebildet: hinsehen, bevor es losgeht
  if (o.banners) sendBanners(w, V, o.banners);
  V.ort = V.ziel ? [V.zx, V.zz] : [V.x, V.z]; frisch(w, V);
  // A distant drawn front relocates the company. A local turn keeps it engaged.
  // hinten: wie weit das Ziel vom Feind aus gesehen hinter der eigenen Reihe liegt
  const hinten = V.fd < 99 && w.t - V.kt <= T.LOESEN && mensch(w, V.pl) ? ((V.zx - V.mx) * (V.mx - V.fx) + (V.zz - V.mz) * (V.mz - V.fz)) / (hyp(V.mx - V.fx, V.mz - V.fz) || 1) : 0;
  const relocate = !V.fest || hyp(V.zx - V.x, V.zz - V.z) > T.SCHWENK.nah || hinten > T.FRONT_ZURUECK;
  V.disengage = V.bef === 'halten' && !!V.ziel && relocate && w.t - V.kt <= T.LOESEN && mensch(w, V.pl) && clearToLeave(V);
  if (!V.disengage && V.g === 'reiter' && mensch(w, V.pl) && w.t - V.kt <= T.LOESEN && V.ziel && (V.bef === 'vor' || V.bef === 'sturm') && ((V.zg && V.geg && V.zg !== V.geg) || (hyp(V.zx - V.fx, V.zz - V.fz) > 8 && clearToLeave(V)))) {
    V.disengage = true; V.loesVon = V.geg || -1; V.los = w.t; V.an = []; for (const u of leute(w, V)) u.tg = 0;
  } else {
    if (!V.disengage && V.loesVon !== undefined) V.loesVon = undefined;
    if (absatz(w, V) && w.t - V.kt <= T.LOESEN && (V.disengage || o.bef === 'zurueck')) V.los = w.t; else if (V.los) V.los = undefined;
  }
  if (istLeichtReiter(w, V)) {
    if ((o.bef === 'zurueck' || V.disengage) && w.t - V.kt <= T.LOESEN) { V.finteT = w.t; V.finteX = V.mx; V.finteZ = V.mz; }
    else if ((o.bef === 'vor' || o.bef === 'sturm') && V.finteT && w.t - V.finteT <= 90 && hyp(V.mx - V.finteX, V.mz - V.finteZ) >= 3.5) { V.wendeT = w.t + 65; V.finteT = 0; sag(w, V, 'scheinflucht'); }
  }
  sag(w, V, 'befehl', { bef: o.bef, zx: V.zx, zz: V.zz });
  if (T.LOESEN_RUF && V.bef === 'halten' && V.ziel && relocate && w.t - V.kt <= T.LOESEN && mensch(w, V.pl)) sag(w, V, V.disengage ? 'loest' : 'gebunden'); // Marschbefehl mitten im Handgemenge: Der Spieler sieht auf der Karte, ob das Fähnlein sich löst (es weicht mit der Front zum Feind) oder gebunden bleibt, statt sich zu fragen, warum es nicht losläuft
  // Nur eine jetzt im Gedränge gezogene Front schwenkt am Ort. Die Bindung
  // bleibt bestehen, auch die Frist für die Wucht des ersten Anlaufs.
  if (gezogen && V.fest && V.ziel && kannSchwenken(w, V, V.zx, V.zz, V.zyaw)) {
    V.zu = 1;
    return;
  }
  if (o.bef === 'zurueck') phase(w, V, 'weicht', 1); else if (V.ziel || o.bef !== 'halten' || o.yaw !== undefined) phase(w, V, V.ph === 'gedraenge' && !V.ziel ? 'gedraenge' : 'marsch', 1); else if (V.ph !== 'gedraenge') phase(w, V, 'steht', 1);
}
// Führt ein Mensch diese Leute? KI, Wellen, Räuber und der Sturmlauf (heer) stürmen Mauern nach eigenem Plan
const mensch = (w, pl) => !!w.pl[pl] && !w.pl[pl].ai;
// Führt gerade der Hauptmann des Heeres dieses Fähnlein (js/sim/sturmlauf.js)? Wer einen eigenen Befehl bekam, steht in frei und zählt nicht
const gefuehrt = (w, V) => { const H = w.flags.heer; return !!H && H.von === V.pl && H.st !== 'frei' && V.ids.some(id => !H.frei.includes(id)); };
// Anker an der Vorhut (ca. 72. Perzentil entlang Marschrichtung yaw), auf begehbarem Feld gesichert
export function vorhut(w, V, yaw = V.yaw, nurBoden = true) {
  const L = leute(w, V).filter(u => !nurBoden || (!u.up && !u.lk && !u.cl && !u.trb));
  if (!L.length) return [V.mx, V.mz];
  const s = sin(yaw), c = cos(yaw);
  const P = L.map(u => ({ u, p: u.x * s + u.z * c })).sort((a, b) => a.p - b.p || a.u.id - b.u.id);
  const lead = P[min(P.length - 1, max(0, floor((P.length - 1) * 0.72)))].u;
  if (begehbar(w, lead.x, lead.z, V.pl)) return [lead.x, lead.z];
  const n = w.nav.nearest(lead.x, lead.z, V.pl, -1, 6);
  return n >= 0 ? [n % w.N + 0.5, floor(n / w.N) + 0.5] : [V.mx, V.mz];
}
// Vorderste Kontaktlinie des Feindverbands G in Richtung von V aus gesehen (statt Formationsbauch G.mx, G.mz)
function frontlinie(V, G) {
  const dx = V.mx - G.mx, dz = V.mz - G.mz, l = hyp(dx, dz);
  if (l < 0.1) return [G.mx, G.mz];
  const sx = dx / l, sz = dz / l, gs = sin(G.yaw), gc = cos(G.yaw);
  const tiefe = (glieder(G.n, G.We) - 1) * G.gl / 2, breite = (G.We - 1) * G.ab / 2;
  const vor = abs(sx * gs + sz * gc) * tiefe + abs(sx * -gc + sz * gs) * breite;
  const schub = min(max(0, l - 0.5), vor);
  return [G.mx + sx * schub, G.mz + sz * schub];
}
// Das Ziel liegt in einer verschlossenen, besetzten Burg: Niemand rennt einzeln unter die Mauer. Die Fähnlein stellen sich außer Schussweite auf, das Fußvolk vorn, und merken sich ihr Ziel. Hinein geht es in takt. → true = so geregelt
function belagern(w, Vs, x, z, b) {
  const A = Vs.filter(V => V.ph !== 'flieht'); if (!A.length) return false; if (T.STURM_WEITER?.ran && A.every(V => V.stw)) return false; /* wer stürmt, stellt sich nicht erst außer Schussweite auf */
  const S = anschluss.beschossen;
  // Frischer Befehl, wenn ein Fähnlein schon unter Beschuss an der Mauer oder im fremden Burghof steht: nicht 15–30 Felder rückwärts schicken (eigener Hof zählt nicht; VORMAUER.weicht in warten() gilt weiter für V.wart === 1)
  if (A.some(V => V.wart !== 1 && (S?.(w, V, V.x, V.z) || (w.inside(V.x, V.z, 1) && w.nav.inner(w.idx(V.x, V.z)) && !inDenHof(w, V.pl, V.x, V.z) && hyp(V.x - x, V.z - z) < 35)))) return false;
  const K = A.find(V => V.g !== 'schuetzen') || A[0], p = anschluss.vormauer?.(w, K, x, z); if (!p) return false; const l = hyp(x - p[0], z - p[1]) || 1, dx = (x - p[0]) / l, dz = (z - p[1]) / l;
  let P = null; for (let k = 0; k <= T.ENGE.VORMAUER.zurueck; k += 2) { P = aufstellung(w, A, p[0] - dx * k, p[1] - dz * k, undefined, undefined, atan2(dx, dz)); if (!P.some(q => S(w, K, ...q.p[0]) || S(w, K, ...q.p[q.W - 1]))) break; } // beide Flügel außer Schuss
  for (const q of P) { const V = verband(w, q.id); if (befehl(w, V, { bef: 'halten', x: q.x, z: q.z, yaw: q.yaw })) continue; V.hin = b ? [x, z, 'vor', b] : [x, z, 'vor']; V.wart = 1; sag(w, V, 'torzu'); } return true;
}
// Vor der verschlossenen Burg warten, alle zwei Sekunden geprüft: Fällt der Feind aus und kommt näher, geht das Fußvolk ihm entgegen und danach auf seinen Platz zurück (wart 2). Steht eine Leiter, geht es hinüber. Schweigt die Mauer, geht es heran. → true = die Leute sind unterwegs
// Was öffnet diese Burg? Genannt wird nur, was der Spieler gerade hat
const rat = (w, pl) => { const da = t => w.units.some(u => u.pl === pl && u.hp > 0 && !u.rm && u.u === t), M = []; if (da('trebuchet') || da('catapult')) M.push('Schießt mit den Bliden auf ein Mauerstück.'.replace('Bliden', da('trebuchet') ? 'Bliden' : 'Mangen')); if (da('ladder')) M.push('Schickt die Leitern an die Mauer.'); if (da('ram')) M.push('Schickt den Widder ans Tor.'); return 'Wir warten vor der verschlossenen Burg. ' + (M.length ? M.slice(0, 2).join(' ') : 'Es fehlen Leitern, ein Widder oder Bliden.'); };
function warten(w, V) {
  const E = T.ENGE.VORMAUER, draussen = V.g !== 'schuetzen' && V.err && V.fd < E.ausfall && stark(V) && !MO.wankt(V) && !w.nav.inner(w.idx(V.fx, V.fz)), [x, z, , b] = V.hin; if (draussen) { if (V.wart === 1) { V.wart = 2; V.bef = 'vor'; } return false; }
  if (V.wart === 2) { [V.zx, V.zz] = V.ort || [V.x, V.z]; V.zyaw = atan2(x - V.zx, z - V.zz); V.bef = 'halten'; V.ziel = 1; V.weg = null; V.wart = 1; phase(w, V, 'marsch', 1); return false; } // wer gerade am Tor hämmert, wird dafür nicht zurückgerufen
  // Die Schützen oben sind weitergelaufen, und der Warteplatz liegt jetzt im Schuss: noch ein Stück zurück, die losen Helfer dahinter mit. Vor geht es dabei nie
  if (E.weicht && V.wart === 1 && mensch(w, V.pl) && V.ids.some(id => { const u = w.unit(id); return u && w.t - (u.ht ?? -999) < E.weicht; }) && anschluss.beschossen?.(w, V, V.x, V.z)) {
    const p = anschluss.vormauer?.(w, V, x, z), X = V.x, Z = V.z, hin = V.hin; if (p && hyp(p[0] - X, p[1] - Z) > 1.5) {
      const l = hyp(p[0] - x, p[1] - z) || 1, H = w.near(X, Z, 16, V.pl).filter(u => u.pl === V.pl && u.mil && u.hp > 0 && !u.vb && !u.o && !u.crew && !u.up && u.u !== 'lord' && T.OHNE.concat('banner').includes(u.u));
      if (!befehl(w, V, { bef: 'halten', x: p[0], z: p[1], yaw: atan2(x - p[0], z - p[1]) })) { V.hin = hin; V.wart = 1; if (H.length) w.cmd({ t: 'order', o: 'move', pl: V.pl, ids: H.map(u => u.id), x: clamp(p[0] + (p[0] - x) / l * E.helfer, 1, w.N - 2), z: clamp(p[1] + (p[1] - z) / l * E.helfer, 1, w.N - 2), quiet: true }); return false; }
    }
  }
  if (E.rat && mensch(w, V.pl) && w.t - V.pt > E.rat && w.t - (w.flags.torrat ?? -9999) > E.wieder) { w.flags.torrat = w.t; w.emit('msg', { pl: V.pl, id: 'torrat', lvl: 1, x: V.mx, z: V.mz, txt: rat(w, V.pl) }); }
  const los = o => { V.wart = 0; sag(w, V, 'toroffen'); w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), ...o }); return true; };
  if (V.g === 'fuss' && leiterFrei(w, V) && ueberMauer(w, V, x, z)) return los({ o: 'amove', x, z });
  return V.g !== 'schuetzen' && !anschluss.vormauer?.(w, V, x, z) ? los(b && w.bld(b) ? { o: 'att', b } : { o: 'amove', x, z }) : false;
}
// Steht eine Leiter, und ist an ihrem Fuß noch Platz? Dann darf das nächste Fähnlein hinüber
const leiterFrei = (w, V) => w.ladders.some(l => l.up >= 1 && w.friend(l.pl, V.pl) && w.near(l.x + 0.5, l.z + 0.5, 4).filter(u => u.mil && !u.up && u.u !== 'ladder' && w.friend(u.pl, V.pl)).length < T.ENGE.VORMAUER.leiter);
// Only unfinished, positive headcount goals accept an unrestricted group.
function rallyGoal(goals, pl, x, z) {
  for (const goal of goals) {
    if (goal.done || goal.below) continue;
    if (goal.k === 'all' || goal.k === 'any') {
      const match = rallyGoal(goal.of, pl, x, z);
      if (match) return match;
    }
    if (goal.k !== 'near' || (goal.pl ?? 0) !== pl || !(goal.n > 1) || goal.b || goal.u || goal.up) continue;
    if (hyp(goal.x - x, goal.z - z) <= (goal.r || 6)) return goal;
  }
}

function rallyTargets(w, groups, x, z, sx, sz) {
  if (groups.length < 2 || w.mission?.state !== 'run') return;
  const pl = groups[0].pl, goal = rallyGoal(w.mission.goals, pl, x, z);
  if (!goal) return;
  const radius = goal.r || 6;
  if (groups.every(v => hyp(v.x - sx, v.z - sz) <= radius)) return;

  // A click beside a house can leave no room for intact ranks. Try the
  // objective itself before reverting to the ordinary march.
  const targets = rallyLayout(w, groups, x, z, sx, sz, radius);
  if (targets || (x === goal.x && z === goal.z)) return targets;
  return rallyLayout(w, groups, goal.x, goal.z, sx, sz, radius);
}

function rallyLayout(w, groups, x, z, sx, sz, radius) {
  const pl = groups[0].pl;
  // Balance whole companies by frontage. A zero-length layout keeps their file counts.
  const yaw = atan2(x - sx, z - sz), fx = sin(yaw), fz = cos(yaw);
  const front = [], rear = [];
  const span = v => min(v.W, v.n) * v.ab + T.STELL.luecke;
  const total = groups.reduce((sum, v) => sum + span(v), 0);
  const rows = ceil(total / (2 * radius + T.STELL.luecke));
  let used = 0;
  for (const v of groups.slice().sort((a, b) => a.id - b.id)) {
    const line = floor((used + span(v) / 2) * rows / total);
    (v.g === 'schuetzen' ? rear : front).push({ ...v, line });
    used += span(v);
  }
  const plan = frontLayout(front, rear, 0, x, z, yaw, w.N);
  const center = max(...plan.map(a => a.back)) / 2;
  // Slide the whole layout together around buildings. Never snap individual
  // anchors onto the same free tile or send them across a closed barrier.
  for (let step = 0; step <= radius; step++) {
    const offset = ceil(step / 2) * (step % 2 ? 1 : -1);
    const targets = new Map();
    for (const a of plan) {
      const v = a.group, tx = a.x + fx * center - fz * offset, tz = a.z + fz * center + fx * offset;
      const shape = { x: tx, z: tz, yaw, We: a.W, ab: v.ab, gl: v.gl };
      if (!sitze(v.n, a.W).every(k => begehbar(w, ...platz(shape, k), pl))) break;
      const from = boden(w, v);
      if (from < 0 || !w.nav.reach(from, w.idx(tx, tz), pl, true)) break;
      targets.set(v.id, { x: tx, z: tz, yaw });
    }
    if (targets.size === groups.length) return targets;
  }
}

// Shift a translated line as a whole before the map edge clips individual
// companies. Leave blocked terrain to the usual bank and waypoint handling.
function fitMarch(w, groups, points, dx, dz) {
  const yaw = hyp(dx, dz) > T.SCHWENK.nah ? atan2(dx, dz) : undefined;
  const slots = [];
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const [i, v] of groups.entries()) {
    const p = points[i], We = min(v.n, v.q.findLast(o => o.W)?.W || v.W);
    const shape = { x: p.x + dx, z: p.z + dz, yaw: yaw ?? p.yaw ?? v.zyaw, We, ab: v.ab, gl: v.gl };
    slots.push([shape.x, shape.z]);
    for (const k of sitze(v.n, We)) {
      const slot = platz(shape, k);
      slots.push(slot);
      minX = min(minX, slot[0]); maxX = max(maxX, slot[0]);
      minZ = min(minZ, slot[1]); maxZ = max(maxZ, slot[1]);
    }
  }
  const x = fitOffset(minX, maxX, w.N), z = fitOffset(minZ, maxZ, w.N);
  if (!x && !z) return;
  if (slots.every(([a, b]) => begehbar(w, a + x, b + z, groups[0].pl)))
    return { dx: dx + x, dz: dz + z, yaw };
}

// Mehrere Verbände, ein Zielpunkt: Jeder behält seine Lage zum gemeinsamen Schwerpunkt. alt = kommt von den alten Befehlen: Reiter reiten dann an und Speerwerfer laufen auf Wurfweite heran, statt im Schritt in den Feind zu gehen
function jeder(w, Vs, c, bef, alt) {
  const mit = Vs.length > 1 && (bef === 'vor' || (alt && bef === 'sturm')) ? min(...Vs.filter(V => V.ph !== 'flieht').map(V => V.tempo)) : 0; // zusammen vor: Der Langsamste gibt das Marschtempo an, sonst ringen die Reiter allein. Den Anlauf nimmt jeder in seinem
  let sx = 0, sz = 0, n = 0, why = ''; for (const V of Vs) { sx += V.x; sz += V.z; } sx /= Vs.length; sz /= Vs.length; const hat = fin(c.x) && fin(c.z);
  const einZiel = T.ZIEL_TEILEN && c.tg && !c.heer && (bef === 'vor' || bef === 'sturm') && Vs.length >= T.ZIEL_TEILEN.ab && mensch(w, Vs[0].pl) && !gefuehrt(w, Vs[0]) ? w.unit(c.tg) : null, ran = einZiel ? Vs.filter(V => V.g !== 'schuetzen') : [], haupt = ran.length ? ran.reduce((a, V) => (hyp(V.x - einZiel.x, V.z - einZiel.z) < hyp(a.x - einZiel.x, a.z - einZiel.z) ? V : a)) : null; // ZIEL_TEILEN
  if (hat && !c.q && !c.heer && bef !== 'zurueck' && mensch(w, Vs[0].pl) && !(bef !== 'halten' && Vs.every(V => hoert(V, 1))) && belagern(w, Vs, c.x, c.z, c.b)) return { ok: true, n: Vs.length, why };
  const fuss = mit ? Vs.filter(V => V.g === 'fuss' && V.ph !== 'flieht') : [], bei = fuss.length ? fuss.reduce((a, V) => (V.tempo < a.tempo ? V : a)).id : 0;
  const march = hat && alt && c.rally && Vs.length > 1;
  let targets = march ? rallyTargets(w, Vs, c.x, c.z, sx, sz) : null;
  let assembly, pace, through, gather;
  // Translate the last ordered line, even if a faster company has already arrived.
  // Leave objective clicks to the rally planner, including its compact fallback.
  if (march && !targets &&
      !(w.mission?.state === 'run' && rallyGoal(w.mission.goals, Vs[0].pl, c.x, c.z))) {
    const queued = c.q && Vs.some(v => v.ziel || v.q.length);
    const route = Vs.map(v => {
      if (!queued && (!v.fest || v.ziel || v.ph !== 'steht' || v.q.length)) return;
      if (v.hin || v.oben || (v.ph !== 'marsch' && v.ph !== 'steht')) return;
      const last = v.q.at(-1);
      if (last) return last.bef === 'halten' && !last.b && fin(last.x) && fin(last.z) ? last : null;
      if (v.bef !== 'halten') return;
      if (v.ziel) return { x: v.zx, z: v.zz, line: v.line, fest: v.fest, linePoint: v.linePoint };
      if (v.ph === 'steht' && v.ort) return v;
    });
    if (route.every(Boolean)) {
      if (route.every(p => p.fest) && Vs.every(v => !geschlagen(v) && w.t - v.kt > T.LOESEN)) {
        // The first company identifies this waypoint even when orders share a tick.
        if (queued) assembly = w.t + '/' + Vs[0].id + '/' + Vs[0].q.length;
        pace = min(...Vs.map(v => v.tempo));
        // Clear a constriction without waiting for a line that cannot fit there.
        through = route.some(p => p.linePoint);
      }
      const points = through ? route.map(p => p.linePoint || p) : route;
      const offsetX = c.x - points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const offsetZ = c.z - points.reduce((sum, p) => sum + p.z, 0) / points.length;
      const fit = pace && !through && isField(w) && Vs[0].pl === 0 && fitMarch(w, Vs, points, offsetX, offsetZ);
      const dx = fit?.dx ?? offsetX, dz = fit?.dz ?? offsetZ;
      // Only the first forward translation after deploying a line can wait for its ranks.
      if (assembly && !through && isField(w) &&
          Vs.every(v => !v.q.length && !v.mit && dx * sin(v.zyaw) + dz * cos(v.zyaw) > 0)) gather = Vs.length;
      const yaw = through && hyp(dx, dz) > T.SCHWENK.nah ? atan2(dx, dz) : fit?.yaw;
      targets = new Map(points.map((p, i) => [Vs[i].id, { x: p.x + dx, z: p.z + dz, line: route[i].line, yaw, fest: !!pace }]));
    }
  }
  // Mehrere Fähnlein ziehen um denselben Weg, so behält der Haufen seine Ordnung. Beim Marschbefehl eines Menschen gilt das nicht für ein Fähnlein, das dadurch vom angeklickten Ort weglaufen müsste
  // (es steht schon näher am Ziel, als sein Platz in der Ordnung läge): Es rückt nur so weit hinaus, wie es jetzt vom Ziel entfernt ist. Sonst liefe, wer schon da ist, erst einmal davon
  const nah = hat && alt && !targets && Vs.length > 1 && !c.q && !c.heer && bef !== 'zurueck' && c.yaw === undefined && mensch(w, Vs[0].pl);
  const stelle = V => { if (nah) { const dx = V.x - sx, dz = V.z - sz, l = hyp(dx, dz), d = hyp(V.x - c.x, V.z - c.z); if (d < l) return [c.x + dx * d / l, c.z + dz * d / l]; } return [c.x + V.x - sx, c.z + V.z - sz]; }; // der alte Ausdruck bleibt Bit für Bit: Die Schlachtprüfungen kippen schon bei einer anderen Rundung
  for (const V of Vs) {
    const p = hat ? stelle(V) : [], point = targets?.get(V.id) ?? { x: p[0], z: p[1], yaw: c.yaw };
    const r = befehl(w, V, { bef: alt && bef === 'vor' && (V.g === 'reiter' || (V.rw > 0 && V.rw < T.ANLAUF.werfer)) ? 'sturm' : bef,
      ...point, W: Vs.length === 1 ? c.W : 0, tg: haupt && V !== haupt && V.g !== 'schuetzen' ? undefined : c.tg, q: c.q, assembly, through, gather, mit: pace || (fin(mit) ? mit : 0), bei: V.g === 'reiter' ? bei : 0 });
    if (!r && !n && c.q && c.ids?.length && !c.heer && (bef === 'zurueck' || bef === 'sturm') && mensch(w, V.pl)) {
      const notice = queueBanners(w, V, c.ids);
      why ||= notice;
    }
    if (r) why ||= r; else n++;
  }
  return n ? { ok: true, n, why } : { ok: false, why };
}
// When mounted wings fold behind advancing archers, round their outside shoulder first.
function reserveApproach(w, V, plan, groups) {
  if (V.g !== 'reiter' || V.ort || V.ph !== 'steht' || V.nah <= T.SICHT || V.oben) return;
  const s = sin(plan.yaw), c = cos(plan.yaw);
  const side = (x, z) => (z - plan.z) * s - (x - plan.x) * c;
  const depth = (x, z) => (plan.x - x) * s + (plan.z - z) * c;
  const flank = side(V.mx, V.mz), sign = Math.sign(flank), start = depth(V.mx, V.mz);
  // Only fold inward on the same flank, when the new reserve is behind the riders.
  if (abs(flank) < T.SCHWENK.nah || sign * plan.side < 0 || start > 0 || -start > abs(flank)) return;
  // A company straddling both wings cannot share a single outside turn.
  if (leute(w, V).some(u => sign * side(u.x, u.z) <= 0)) return;
  if (w.someNear(V.mx, V.mz, T.SICHT, u => u.mil && w.foe(V.pl, u.pl), V.pl)) return;
  const margin = hyp(plan.span, plan.glieder * V.gl) / 2;
  let rear = 0, edge = abs(flank);
  for (const v of groups) {
    if (v.g !== 'schuetzen') continue;
    const offset = sign * side(v.mx, v.mz);
    if (offset <= 0 || offset >= abs(flank)) continue;
    for (const u of leute(w, v)) {
      rear = max(rear, depth(u.x, u.z));
      edge = max(edge, sign * side(u.x, u.z) + margin);
    }
  }
  if (rear <= max(0, start) || rear - start > abs(flank)) return;
  const x = plan.x - sign * c * edge - s * (rear + margin);
  const z = plan.z + sign * s * edge - c * (rear + margin);
  if (!begehbar(w, x, z, V.pl)) return;
  const turn = w.idx(x, z);
  if (w.nav.clear(w.idx(V.x, V.z), turn, V.pl) && w.nav.clear(turn, w.idx(plan.x, plan.z), V.pl)) return { x, z, margin };
}

// world.cmd({ t: 'verband', pl, o, … }), dieselbe Tür für Spieler und KI. vb = Kennung oder Liste von Verbänden, ids = Einheiten (bilden, cancelLast, lose Banner bei Umschalt+I/O)
//   bilden { ids, W?, yaw? } → { ok, vb: [Kennungen] }      aufloesen { vb }      teilen { vb } → { ok, vb: [neue] }      vereinen { vb: [a, b …] }
//   stell { vb, x, z, x2, z2, yaw?, q? }                     Front von Flügel zu Flügel, siehe vorschau()
//   halten | vor | sturm | zurueck { vb, x?, z?, yaw?, W?, tg?, q? }    tg = Gegner (Einheit oder Verband), nur bei vor und sturm
//   heer: 1 bei vor und sturm: Der Befehl gehört zu einem Sturmplan, das Fähnlein wartet nicht vor der verschlossenen Burg
//   breite { vb, v: Rotten }                                 nur die Front, Auftrag und Kette bleiben
//   feuer { vb, v: 0 halten | 1 frei | 2 Salve }      reihe { vb, v: 1 dicht | 0 locker }      verfolgen { vb, v: 1 nachsetzen | 0 stehen bleiben }
// Antwort wie überall { ok, why }. Bei mehreren Verbänden ist ok wahr, sobald einer gehorcht, n zählt sie, why nennt den ersten Grund einer Weigerung
// Cancel only pending orders. A partial selection must not change the
// route of the rest of a company, even when recalled via a saved squad.
function cancelLast(w, pl, ids) {
  const selected = new Set(ids);
  const groups = new Set();
  let n = 0, partial = false;
  for (const id of selected) {
    const u = w.unit(id);
    if (!u || u.pl !== pl || !u.mil || u.hp <= 0 || u.rm || u.crew || u.dock) continue;
    const group = verbandVon(w, u);
    if (group?.q.length) groups.add(group);
    else if (['move', 'amove', 'patrol', 'att', 'bld', 'wall', 'banner'].includes(u.oq.at(-1)?.k)) {
      u.oq.pop();
      n++;
    }
  }
  for (const group of groups) {
    const members = leute(w, group);
    if (!members.every(u => selected.has(u.id))) {
      partial = true;
      continue;
    }
    group.q.pop();
    n += members.length;
  }
  if (partial) return { ok: n > 0, n, why: n ? 'Nur vollständig gewählte Fähnlein geändert.' : 'Wähle das ganze Fähnlein.' };
  return n ? { ok: true, n } : { ok: false, why: 'Kein Folgeauftrag vorhanden.' };
}

// Wer kann abgelöst werden, und wer von diesen Fähnlein löst ab? Auch die Bedienung fragt so (js/ui/controls.js)
export const abloesbar = V => !!T.WECHSEL && V.g === 'fuss' && V.ph === 'gedraenge' && V.fd < 99 && !V.oben;
export function abloeser(F, Vs) {
  let best = null, n = T.WECHSEL.nah;
  for (const V of Vs) { if (V === F || V.g !== 'fuss' || V.oben || V.wart || MO.wankt(V) || ['gedraenge', 'weicht', 'flieht', 'sammelt'].includes(V.ph)) continue; const d = hyp(V.mx - F.mx, V.mz - F.mz); if (d < n) { n = d; best = V; } }
  return best;
}
export function verbandCmd(w, p, c) {
  const no = why => ({ ok: false, why }), pl = c.pl; for (const k of ['x2', 'z2', 'yaw', 'W']) if (c[k] !== undefined && c[k] !== null && !fin(c[k])) return no('Unbrauchbarer Befehl');
  if (c.o === 'cancelLast') return cancelLast(w, pl, c.ids || []);
  if (c.o === 'bilden') {
    const player = mensch(w, pl);
    for (const id of c.ids || []) { const u = w.unit(id); if (u?.los) delete u.los; }
    const L = bilden(w, pl, c.ids || [], { W: c.W, yaw: c.yaw ?? undefined, q: c.q && player, wings: c.wings && player, keepRemainder: player });
    return L.length ? { ok: true, n: L.length, vb: L.map(V => V.id) } : no((c.ids || []).some(id => { const V = verbandVon(w, w.unit(id)); return V && V.pl === pl && geschlagen(V); }) ? WORT.nein.flieht : WORT.nein.wenige);
  }
  const Vs = [...new Set(Array.isArray(c.vb) ? c.vb : [c.vb])].map(id => (fin(id) ? verband(w, id) : null)).filter(V => V && V.pl === pl); if (!Vs.length) return no(WORT.nein.keiner);
  switch (c.o) {
    case 'aufloesen': { const L = Vs.filter(V => !geschlagen(V)); for (const V of L) { if (mensch(w, pl)) for (const u of leute(w, V)) u.los = 1; /* vom Spieler aufgelöst: Diese Leute bleiben lose, bis er selbst wieder ein Fähnlein bildet */ aufloesen(w, V); } return L.length ? { ok: true, n: L.length } : no(WORT.nein.flieht); }
    case 'teilen': { const N = Vs.map(V => teilen(w, V)).filter(Boolean); return N.length ? { ok: true, n: N.length, vb: N.map(V => V.id) } : no(Vs.every(geschlagen) ? WORT.nein.flieht : WORT.nein.wenige); }
    case 'vereinen': { const why = vereinen(w, Vs); return why ? no(why) : { ok: true, vb: [Vs[0].id] }; }
    case 'stell': {
      if (!fin(c.x) || !fin(c.z)) return no(WORT.nein.wohin);
      const plan = aufstellung(w, Vs, c.x, c.z, c.x2, c.z2, c.yaw, c.layout);
      // Share the pace only when translating a formed front. A wheel or a
      // change of width still lets the outer wing cover its longer route.
      let dx, dz;
      const together = plan.length > 1 && mensch(w, pl) && plan.every(a => {
        const group = verband(w, a.id);
        const prior = c.q ? group.q.at(-1) : null;
        if (!(prior || group).fest || geschlagen(group) || w.t - group.kt <= T.LOESEN) return false;
        const x = a.x - (prior?.x ?? (c.q ? group.zx : group.x));
        const z = a.z - (prior?.z ?? (c.q ? group.zz : group.z));
        dx ??= x;
        dz ??= z;
        return hyp(x - dx, z - dz) <= T.ORDNUNG.weit;
      });
      const pace = together ? min(...Vs.map(v => v.tempo)) : 0;
      const gezogen = fin(c.x2) && fin(c.z2) && (c.x2 !== c.x || c.z2 !== c.z);
      const reserve = c.layout === 'reserve' && !c.q && mensch(w, pl) && w.mission?.id === 'field' &&
        w.mission.battlefield === 'plain' && fin(c.x2) && fin(c.z2) && hyp(c.x2 - c.x, c.z2 - c.z) >= T.STELL.kurz;
      let n = 0, why = '';
      for (const a of plan) {
        const group = verband(w, a.id);
        const turn = reserve && reserveApproach(w, group, a, Vs);
        const r = befehl(w, group, { bef: 'halten', x: a.x, z: a.z, yaw: a.yaw, W: a.W, line: a.line, q: c.q, fest: 1, mit: pace, gezogen });
        if (!r && turn) group.reserveTurn = turn;
        if (r) why ||= r; else n++;
      }
      return n ? { ok: true, n, why } : no(why);
    }
    case 'abloesen': { // Vs: die Frischen, c.fuer: das Fähnlein im Gedränge
      const F = fin(c.fuer) && verband(w, c.fuer); if (!F || F.pl !== pl || !abloesbar(F)) return no(WORT.nein.ringt);
      const N = abloeser(F, Vs); if (!N) return no(WORT.nein.frisch);
      const l = hyp(F.mx - F.fx, F.mz - F.fz) || 1, x = F.mx + (F.mx - F.fx) / l * T.WECHSEL.tief, z = F.mz + (F.mz - F.fz) / l * T.WECHSEL.tief, [fx, fz] = [F.fx, F.fz];
      const r = verbandCmd(w, p, { t: 'verband', o: 'vor', pl, vb: N.id, x: fx, z: fz }); if (!r.ok) return r; // erst wenn die Frischen gehen, gehen die anderen
      verbandCmd(w, p, { t: 'verband', o: 'zurueck', pl, vb: F.id, ...(begehbar(w, x, z, pl) && w.nav.reach(w.idx(F.mx, F.mz), w.idx(x, z), pl) ? { x, z } : {}) });
      return { ok: true, n: 1, vb: [N.id] };
    }
    case 'halten': case 'vor': case 'sturm': case 'zurueck': { const r = jeder(w, Vs, c, c.o); if (c.o === 'sturm' && r.ok) sturmBefohlen(w, Vs, c); return r; }
    case 'breite': if (!(c.v >= 1)) return no('Unbrauchbarer Befehl'); for (const V of Vs) { V.W = clamp(c.v | 0, 1, T.HOECHST); ordnen(w, V, true); sag(w, V, 'art'); } return { ok: true, n: Vs.length };
    case 'feuer': for (const V of Vs) { V.feuer = clamp(c.v | 0, 0, 2); sag(w, V, 'art'); } return { ok: true, n: Vs.length };
    case 'verfolgen': for (const V of Vs) { V.verf = c.v ? 1 : 0; sag(w, V, 'art'); } return { ok: true, n: Vs.length };
    case 'reihe': for (const V of Vs) { V.dicht = c.v ? 1 : 0; const k = V.g === 'reiter' ? T.ROSS : 1; V.ab = (c.v ? T.ABSTAND.dicht : T.ABSTAND.locker) * k; sag(w, V, 'art'); } return { ok: true, n: Vs.length };
    default: return no('Unbekannter Befehl');
  }
}
// Haken in orderUnits (army.js): Die alten Befehle der Bedienung, der KI und der Wellen führen ganze Verbände. → die Leute, die weiter einzeln befohlen werden
// Ist ein Verband ganz dabei, wird aus move ein Halten am Ziel, aus amove ein Vorrücken, aus att auf einen Feind ein Sturm, aus stop ein Halten. Wer nur einzelne Leute eines Verbands befiehlt, kommandiert sie ab: Sie kehren danach auf ihren Platz zurück.
// Mit SCHLACHT.AUTO bilden lose Leute dabei von selbst Fähnlein, Heere des Rechners nur mit SCHLACHT.KI. Mauern, Gebäude, Graben, Streife, der Weg auf die Mauer und ein Angriff, dem Mauer oder Tor im Weg stehen, bleiben beim alten Code.
// Weigert sich der Verband, steht die Antwort { ok, why } an der leeren Liste (r)
// Führt jetzt ein Weg am Boden zum gemerkten Ziel?
const offen = (w, V, x, z) => { const a = boden(w, V), b = a < 0 ? -1 : w.nav.nearest(x, z, V.pl, a, 4); if (b < 0 || hyp(b % w.N + 0.5 - x, floor(b / w.N) + 0.5 - z) > T.VERSPERRT) return false; return a === b || w.nav.clear(a, b, V.pl) || !(w.nav.find(a, b, V.pl) || [w.nav.S]).some(n => n >= w.nav.S); };
// Ist ein Mitglied auf Treppe/Leiter/Wehrgang oder greift ein erhöhtes Ziel an?
const besetztOben = (w, u) => !!(u.up || u.cl || u.lk || u.trb || u.o?.up || (u.o?.k === 'att' && w.unit(u.o.id)?.up));
// HIN_LEUTE: Der Weg zum gemerkten Ziel hinter der Mauer gilt für Fähnlein des Spielers erst als offen, wenn ihn auch die Mehrheit der Leute hat. Der Anker allein täuscht:
// Er kann schon jenseits der Palisade liegen, vor der die Leute noch stehen und einschlagen. Dann rief das Fähnlein sie ins Glied zurück, und sie standen ohne Weg davor
const hinOffen = (w, V, x, z) => { if (V.oben || V.hin?.[4] || leute(w, V).some(u => besetztOben(w, u))) return false; if (!offen(w, V, x, z)) return false; if (!T.HIN_LEUTE || !mensch(w, V.pl) || gefuehrt(w, V) || w.flags.lauf?.von === V.pl) return true; const b = w.nav.nearest(x, z, V.pl, boden(w, V), 4); let ja = 0, n = 0; for (const u of leute(w, V)) { if (u.up) continue; n++; if (w.nav.reach(nodeOf(w, u), b, V.pl)) ja++; } return !n || ja * 2 >= n; };
const hin0 = (w, V, x, z) => { const a = boden(w, V), i = a < 0 ? -1 : w.nav.nearest(x, z, V.pl, a, 4); return i < 0 || hyp(i % w.N + 0.5 - x, floor(i / w.N) + 0.5 - z) > T.VERSPERRT; }; // kommt man dort nicht hin?
const ueberMauer = (w, V, x, z) => { const a = boden(w, V), b = w.nav.nearest(x, z, V.pl, a, 4); return a >= 0 && b >= 0 && a !== b && !w.nav.clear(a, b, V.pl) && !!w.nav.find(a, b, V.pl, { force: 1 })?.some(n => n >= w.nav.S); };
// Ein Stück hinter Tor oder Mauerstück, vom Verband aus gesehen: Dorthin geht es weiter, wenn die Lücke offen ist
const dahinter = (w, V, x, z) => { const l = hyp(x - V.mx, z - V.mz) || 1, k = T.ENGE.RUECKHALT.hinter; return [clamp(x + (x - V.mx) / l * k, 1, w.N - 2), clamp(z + (z - V.mz) / l * k, 1, w.N - 2)]; };
const ALT = { move: 'halten', amove: 'vor', att: 'sturm', stop: 'halten' };
// Schickt ein Mensch nur einen Teil eines Fähnleins irgendwohin, will er ihn dort behalten: Ab MIN Leuten einer Gattung werden sie ein eigenes Fähnlein, weniger stehen wieder für sich. Sonst liefen sie nach zwei Sekunden an ihren alten Platz zurück,
// und wer in Kapitel 9 auf den Rückruf hört, liefe wieder hinaus zu denen, die ihn überhört haben. Gegner kommandieren weiter nur ab. Ein Fähnlein, das wankt oder flieht, bleibt beisammen
function abspalten(w, c, us, Vs) {
  const L = us.filter(u => {
    const V = verbandVon(w, u);
    return V && !Vs.includes(V) && !geschlagen(V) && tauglich(u) && (!c.q || V.g !== 'schuetzen');
  });
  if (!L.length) return;
  const fresh = bilden(w, c.pl, L.map(u => u.id), { q: c.q });
  Vs.push(...fresh);
  const changed = new Set();
  for (const u of L) {
    const V = verbandVon(w, u);
    if (!V || fresh.includes(V)) continue;
    if (c.q) keepMarch(w, u);
    V.n0--; V.hp0 -= u.mhp; V.neu ||= 1;
    u.vb = 0; u.vs = -1; u.vf = 0;
    if (c.q || c.o === 'stop' || c.o === 'escort') changed.add(V);
  }
  // Another drag in the same pause must see the remaining members immediately.
  for (const V of changed) ordnen(w, V);
}

function blocksEscort(V, remaining) {
  return remaining < T.REST && (V.fd <= T.SICHT || V.bef !== 'halten' ||
    V.hin || V.q.some(o => o.bef !== 'halten' || !fin(o.x) || !fin(o.z)));
}

// Preview the same split limit without detaching anyone. Banners stay with their company.
export function escortCount(w, ready) {
  if (!w.vb.length) return ready.length;
  const counts = new Map();
  for (const u of ready) if (u.vb) counts.set(u.vb, (counts.get(u.vb) || 0) + 1);
  let count = ready.length;
  for (const [id, n] of counts) {
    const group = verband(w, id);
    if (!group || group.oben || group.hin || !mensch(w, group.pl)) continue;
    const members = leute(w, group);
    if (n < members.filter(u => u.u !== 'banner').length && blocksEscort(group, members.length - n)) count -= n;
  }
  return count;
}

// Bei gemischter Auswahl zählt jede befehligte Kette einmal, der erste Ablehnungsgrund bleibt sichtbar.
export function queueResult(groups, singles) {
  return { ok: groups.ok || singles.ok, n: (groups.n || 0) + (singles.n || 0), why: groups.why || singles.why || '' };
}

// Kapitel, in denen Einzelne schleichen oder bauen, bilden nichts von selbst
// Von selbst bildet nur ein Fähnlein, wer mit mindestens MIN Leuten seiner Gattung beieinander steht (Ketten von höchstens AUTO_NAH Kacheln von Mann zu Mann). Versprengte (fünf auf der Mauer,
// zwei am anderen Ufer) bleiben lose, statt ein gemeinsames Fähnlein zu bilden, das sich mitten zwischen allen sammeln müsste. → dieselbe Liste ohne die Versprengten, sonst unverändert
function beieinander(L) {
  const d = T.AUTO_NAH; if (!d) return L; const raus = new Set(), frei = new Set(L);
  for (const u of L) { if (!frei.has(u)) continue; frei.delete(u); const g = [u], art = gattung(u); for (let i = 0; i < g.length; i++) for (const v of frei) if (gattung(v) === art && hyp(v.x - g[i].x, v.z - g[i].z) <= d) { frei.delete(v); g.push(v); } if (g.length < T.MIN) for (const v of g) raus.add(v); }
  return raus.size ? L.filter(u => !raus.has(u)) : L;
}
// Dieselben Ketten einzeln, nach Gattung geordnet: Jeder Haufen, der für sich steht, wird sein eigenes Fähnlein (AUTO_FRONT.haufen)
function ketten(L, d = T.AUTO_NAH) {
  if (!d) return [L]; const out = [], frei = new Set(L);
  for (const u of L) { if (!frei.has(u)) continue; frei.delete(u); const g = [u], art = gattung(u); for (let i = 0; i < g.length; i++) for (const v of frei) if (gattung(v) === art && hyp(v.x - g[i].x, v.z - g[i].z) <= d) { frei.delete(v); g.push(v); } if (g.length >= T.MIN) out.push(g); }
  return out.sort((a, b) => GATTUNGEN.indexOf(gattung(a[0])) - GATTUNGEN.indexOf(gattung(b[0])));
}
// Zusammen gewählt, zusammen geschickt: Ein paar lose Leute treten in das nächste mitgewählte Fähnlein ihrer Gattung ein (EINTRETEN). c.mit = Fähnlein derselben Auswahl, die ihren Befehl schon einzeln bekamen. → wer danach noch selbst einen Befehl braucht
function eintreten(w, c, us, Vs) {
  if (!T.EINTRETEN || c.q || c.up || c.heer || c.leib || !mensch(w, c.pl)) return us;
  const Z = [...new Set([...Vs, ...(Array.isArray(c.mit) ? c.mit.map(id => verband(w, id)) : [])])].filter(V => V && V.pl === c.pl && !geschlagen(V) && V.ph !== 'gedraenge' && !V.oben && !V.wart); if (!Z.length) return us;
  const neu = us.filter(u => !u.vb && !u.los && tauglich(u) && u.u !== 'banner' && !u.up && !u.lk && !u.cl), je = {}, dazu = new Map(); for (const u of neu) (je[gattung(u)] ||= []).push(u);
  for (const g in je) if (je[g].length < T.MIN) for (const u of je[g]) {
    let best = null, d = T.EINTRETEN; for (const V of Z) { if (V.g !== g || V.n + (dazu.get(V)?.length || 0) >= T.HOECHST) continue; const q = hyp(V.mx - u.x, V.mz - u.z); if (q < d) { d = q; best = V; } }
    if (best) { if (!dazu.has(best)) dazu.set(best, []); dazu.get(best).push(u); }
  }
  for (const [V, L] of dazu) {
    for (const u of L) { frei(u); if (u.holdShots) delete u.holdShots; u.vb = V.id; u.vs = 9999 + u.id; u.vt = w.t; u.vf = 0; V.ids.push(u.id); V.n0++; V.hp0 += u.mhp; }
    w._vbm = null; if (V.W >= min(breite(V.n, V.g), V.n)) V.W = max(V.W, min(breite(V.n + L.length, V.g), T.BREIT[1])); /* wer sein Fähnlein tiefer gestellt hat, behält das */ ordnen(w, V, true); sag(w, V, 'verstaerkt', { n: L.length });
  }
  return us.filter(u => !u.vb || Vs.some(V => V.id === u.vb) || !Z.some(V => dazu.has(V) && V.id === u.vb));
}
const auto = (w, c) => T.AUTO && !c.leib && !T.EINZELN?.includes(w.mission?.id) && (T.KI || !(c.heer || w.pl[c.pl]?.ai));
export function verbandOrder(w, c, us, feedback = {}) {
  if (c.heer === 2) { for (const u of us) if (u.vb) { u.vb = 0; u.vs = -1; u.vf = 0; } return us; } // Belagerungsdienst (js/sim/ai-belagerung.js): Vor der Mauer führt der Haufen mit Leitern, Geleit oder Rückhalt, nicht das Fähnlein. Wer dort eingeteilt wird, tritt aus dem Glied, sonst zögen zwei an ihm
  const AUTO = auto(w, c); if (!w.vb.length && !AUTO) return us; const greift = c.o === 'amove' || c.o === 'att', nichts = r => Object.assign([], { r }); let why = '';
  if (c.o !== 'leave') {
    us = us.filter(u => {
      const V = verbandVon(w, u);
      if (!V) return true;
      const reason = hoert(V, greift);
      if (!reason) return true;
      if (c.o === 'move' && V.ph === 'flieht' && fin(c.x) && fin(c.z)) V.heim = [c.x, c.z];
      why ||= reason;
      if (greift && !c.q && !c.up && fin(c.x) && fin(c.z)) merkAngriff(w, V, 'vor', c.x, c.z); else if (!greift && !c.q && !w._in) V.letzt = undefined;
      feedback.why ||= V.ph === 'flieht' ? `Fähnlein ${V.nr} flieht.` : `Fähnlein ${V.nr} wankt und greift nicht an.`;
      return false;
    });
    if (!us.length) return nichts({ ok: false, why });
  }
  const Z = new Map(); for (const u of us) if (u.vb) Z.set(u.vb, (Z.get(u.vb) || 0) + 1); const Vs = []; for (const [id, n] of Z) { const V = verband(w, id); if (V && n >= leute(w, V).filter(u => u.u !== 'banner' || us.includes(u)).length) Vs.push(V); }
  if (AUTO) { const vorher = us.length; us = eintreten(w, c, us, Vs); if (!us.length && vorher) return nichts({ ok: true }); }
  if (us.some(u => u.vb && u.u === 'banner')) { us = us.filter(u => !(u.vb && u.u === 'banner') || Vs.some(V => V.id === u.vb)); if (!us.length) return nichts({ ok: true }); } // die Bedienung schickt Banner und Helfer für sich: Der Bannerträger bleibt trotzdem bei seinem Fähnlein, und sein Fehlen teilt es nicht
  const detach = c.q ? c.o === 'move' && fin(c.dir) : c.o === 'move' || c.o === 'amove';
  if (c.q) for (const V of Vs) if (V.eil) befehl(w, V, { bef: 'halten', x: V.eil[0], z: V.eil[1] }); // Folgeauftrag mitten im Eilmarsch: Das Fähnlein marschiert im Glied weiter an seinen Platz, damit die Kette etwas hat, woran sie anschließt
  // Halt each wing separately. A redirected firing line must also keep its
  // own fire order instead of merging with another company's archers.
  const halt = c.o === 'stop', redirect = c.o === 'move' && !c.up;
  if ((halt || redirect || c.o === 'escort') && !c.q && !c.heer && Z.size > Vs.length && mensch(w, c.pl)) {
    const selected = new Set(us);
    for (const id of Z.keys()) {
      const V = verband(w, id);
      if (!V || Vs.includes(V) || geschlagen(V) || V.oben || V.hin) continue;
      const archers = V.g === 'schuetzen';
      if (redirect && (!archers || V.feuer === 1)) continue;
      if (halt && !V.waitForMarch && !V.ziel && !V.q.length && V.ph !== 'weicht' &&
          !us.some(u => u.vb === id && u.o?.k === 'escort')) continue;
      const members = leute(w, V), picked = members.filter(u => selected.has(u) && tauglich(u));
      const remaining = members.length - picked.length;
      // A tiny remainder can keep a march, but cannot carry a company attack by itself.
      if (c.o === 'escort' && blocksEscort(V, remaining)) {
        feedback.why ||= `Wähle das ganze Fähnlein oder lass mindestens ${T.REST} Mann zurück.`;
        us = us.filter(u => u.vb !== id);
        if (!us.length) return nichts({ ok: false, why: feedback.why });
        continue;
      }
      if (archers) {
        if (V.wart || V.q.some(o => o.b) || members.some(u => u.up || u.lk || u.cl || u.crew ||
          (u.o && (u.o.k !== 'move' || u.o.n >= w.nav.S)))) continue;
        if (V.feuer !== 1 && (picked.length < T.MIN || remaining < T.REST)) {
          if (halt && V.bef === 'halten' && V.ph === 'marsch' &&
              V.q.every(o => o.bef === 'halten' && fin(o.x) && fin(o.z))) {
            // Keep the existing firing line on the side that can still carry it.
            const keepLine = remaining < T.REST;
            const loose = keepLine ? members.filter(u => !selected.has(u)) : picked;
            if (keepLine) for (const u of loose) keepMarch(w, u);
            if (keepLine && picked.length < T.REST) aufloesen(w, V);
            else {
              abspalten(w, c, loose, Vs);
              if (keepLine) Vs.push(V);
            }
            // No company means no volley. Never turn a halt into fire at will.
            for (const u of members) if (!u.vb) u.holdShots = true;
            feedback.why ||= 'Einzelne Schützen halten das Feuer. Zum Schießen Angriff befehlen oder Fähnlein bilden.';
            continue;
          }
          feedback.why ||= `Für „${WORT.feuer[V.feuer]}“ mindestens ${T.MIN} Schützen auswählen und ${T.REST} im Fähnlein lassen.`;
          us = us.filter(u => u.vb !== id);
          if (!us.length) return nichts({ ok: false, why: feedback.why });
          continue;
        }
      }
      // A remnant too small to keep marching in formation still owns its route.
      if (remaining < T.REST && V.fd > T.SICHT) {
        for (const u of members) if (!selected.has(u)) keepMarch(w, u);
      }
      const first = Vs.length;
      abspalten(w, c, picked, Vs);
      if (archers) for (const group of Vs.slice(first)) {
        group.feuer = V.feuer;
        group.sa = V.sa;
        group.verf = V.verf;
        group.dicht = V.dicht;
        group.ab = V.ab;
      }
    }
  }
  if (detach && !c.up && !c.heer && !w.pl[c.pl]?.ai) abspalten(w, c, us, Vs);
  const bef = ALT[c.o], t = c.o === 'att' ? w.unit(c.tg) : null, B = c.o === 'att' && !t && c.b ? w.bld(c.b) : null, [x, z] = t ? [t.x, t.z] : B ? (B.gate ? [B.cx, B.cz] : w.door(B)) : c.o === 'att' && c.w ? [c.w[0] + 0.5, c.w[1] + 0.5] : [c.x, c.z], selbst = mensch(w, c.pl) && !c.heer;
  // Alles, was der Verband nicht als Ganzes kann, machen die Leute einzeln nach altem Muster. Der Anker geht mit ihnen (mitgehen). Danach hält der Verband dort. Ein Angriff merkt sich sein Ziel (hin): Sobald Bresche oder Tor offen sind, geht es im Glied weiter
  // A reachable door is already the final approach. Regrouping there cancels the individual attacks.
  const door = selbst && B && !B.gate && !B.att && B.t !== 'hamlet' && !(B.t === 'keep' && w.opt.softKeep) && w.foe(c.pl, B.pl) ? w.idx(x, z) : -1;
  const direct = V => {
    if (door < 0) return false;
    const from = boden(w, V);
    return from >= 0 && w.nav.reach(from, door, V.pl, true);
  };
  // MAUER_HACKEN: Mauerstück mit einem Punkt auf der Hofseite. Ist es gefallen, rücken die Fähnlein dort hindurch (siehe durchbruch)
  const durch = T.MAUER_HACKEN && selbst && !c.q && c.o === 'att' && c.w && fin(c.x) && fin(c.z) ? [c.x, c.z, c.w[0] + 0.5, c.w[1] + 0.5] : null;
  const einzeln = () => { const istOben = !!(c.up || t?.up === 1 || t?.trb > 0); if (!c.q) for (const V of Vs) { if (!w._in) { V.letzt = undefined; V.stb = undefined; V.stw = undefined; } /* ein neuer Befehl des Spielers beendet den gemerkten Angriff und das Weiterstürmen, wie in setz() */ if (V.eil) V.eil = undefined; if (V.hier) V.hier = undefined; if (V.danach) V.danach = undefined; if (V.durch) V.durch = undefined; if (V.hinein) V.hinein = undefined; if (T.HINEIN && selbst && !c.up && (c.o === 'move' || (T.HINEIN > 1 && c.o === 'amove')) && fin(x) && fin(z) && ueberMauer(w, V, x, z)) V.hinein = 1; if (T.HAUS_HALT && selbst && B && !B.gate && B.t !== 'camp') V.danach = 1; else if (durch) V.danach = durch.slice(); V.bef = greift && !c.up && !(selbst && B?.gate && V.g !== 'schuetzen') ? 'vor' : 'halten'; V.ziel = 0; V.zg = 0; V.q = []; V.weg = null; V.wart = 0; V.hin = greift && !c.w && fin(x) && fin(z) && (istOben ? true : !c.up && !direct(V) && !(B?.gate && V.g === 'schuetzen')) ? (B?.gate ? [...dahinter(w, V, x, z), 'vor', ...(selbst ? [0] : [])] : istOben ? [x, z, bef === 'halten' || !t ? 'vor' : bef, 0, 1] : [x, z, bef === 'halten' || !t ? 'vor' : bef]) : null; V.oben = istOben ? 1 : 0; if (V.ph === 'marsch' || V.ph === 'anlauf') phase(w, V, 'steht', 1); } return us; };
  const lose = q => { const los = beieinander(us.filter(u => !u.vb && !u.los && tauglich(u))); if (los.length < T.MIN) return; const F = T.AUTO_FRONT && selbst && fin(x) && fin(z) ? T.AUTO_FRONT : 0; if (!F && T.AUTO_FLUEGEL && selbst) { const R = los.filter(u => gattung(u) === 'reiter'), K = ketten(R); if (K.length > 1 && K.every(k => k.length >= T.MIN)) { const rest = los.filter(u => !R.includes(u)); if (rest.length >= T.MIN) Vs.push(...bilden(w, c.pl, rest.map(u => u.id), { q })); for (const k of K) Vs.push(...bilden(w, c.pl, k.map(u => u.id), { q })); return; } } if (!F) { Vs.push(...bilden(w, c.pl, los.map(u => u.id), { q })); return; }
    // Der Spieler schickt lose Leute los: Ihre Fähnlein entstehen mit Blick zum Ziel und je Haufen dort, wo die Leute stehen. Sonst stünde die neue Front, wie die Leute zufällig schauen, und machte erst kehrt, und zwei Reiterflügel ritten quer über das Feld zu einem gemeinsamen Fähnlein in der Mitte
    let mx = 0, mz = 0; for (const u of los) { mx += u.x; mz += u.z; } mx /= los.length; mz /= los.length; const yaw = hyp(x - mx, z - mz) > F.ab ? atan2(x - mx, z - mz) : undefined;
    const nurReiter = c.o === 'move' && los.every(u => gattung(u) === 'reiter');
    const R = F.haufen === 2 || nurReiter ? los.filter(u => gattung(u) === 'reiter') : [], K0 = R.length ? los.filter(u => !R.includes(u)) : los;
    for (const K of F.haufen ? [...ketten(K0, 14), ...(R.length >= T.MIN ? [R] : [])] : [los]) Vs.push(...bilden(w, c.pl, K.map(u => u.id), { q, yaw })); };
  // Helfer, Leiterträger und Gerät, die ein Mensch in eine verschlossene Burg schickt, warten ebenfalls außer Schuss, hinter dem Fußvolk
  // Beim Vorrücken gilt es, wenn Kämpfer dabei sind: Die Fähnlein warten außer Schuss, und die Helfer gingen sonst allein unter die Mauer. Wer nur Helfer vorschickt, meint es so
  if (selbst && (c.o === 'move' || (c.o === 'amove' && T.ENGE.VORMAUER.vor)) && !c.up && !c.q && fin(x) && fin(z)) { const H = us.filter(u => !u.vb && !u.crew && T.OHNE.concat('mantlet', 'belfry', 'banner').includes(u.u) && (c.o === 'move' || u.u !== 'lord')), h = c.o === 'move' || Vs.length || c.mit?.length || us.some(u => !H.includes(u) && u.u !== 'lord' && !u.crew && !UNITS[u.u].engine) ? H[0] : null, p = h && anschluss.vormauer?.(w, h, x, z); if (p) { const l = hyp(p[0] - x, p[1] - z) || 1, k = T.ENGE.VORMAUER.helfer; w.cmd({ ...c, o: 'move', ids: H.map(u => u.id), x: clamp(p[0] + (p[0] - x) / l * k, 1, w.N - 2), z: clamp(p[1] + (p[1] - z) / l * k, 1, w.N - 2) }); us = us.filter(u => !H.includes(u)); if (!us.length) return nichts({ ok: true }); } }
  if (AUTO && c.up && (c.o === 'move' || c.o === 'amove')) { lose(); return einzeln(); } // auch der Weg auf die Mauer macht aus losen Leuten ein Fähnlein
  // Angriff eines Menschen auf Bauwerke: Lose Leute bilden Fähnlein. Mauer und Tor greift an, wer es kann, nach altem Muster. Jedes andere Haus: hin im Glied, dann erst mit der Axt daran
  if (c.o === 'att' && selbst && !c.up && fin(x) && fin(z) && (B ? w.foe(c.pl, B.pl) : c.w)) {
    if (AUTO) lose(); if (!Vs.length) return us; if (!B || B.gate) { // Gerät oder Leitern dabei: Die Fähnlein warten, bis sie durch sind. Sonst schlägt zu, wer es kann, die Schützen decken ihn, und nur der Rest wartet
      const geraet = us.some(u => !u.crew && (u.u === 'ladder' || (UNITS[u.u].engine && u.u !== 'mantlet'))), axt = V => leute(w, V).some(u => !UNITS[u.u].rng && UNITS[u.u].bdmg > 1), decken = !geraet && Vs.some(axt), W = Vs.filter(V => geraet || (!axt(V) && !(decken && V.g === 'schuetzen'))); if (!c.q && W.length && belagern(w, W, ...dahinter(w, W[0], x, z))) { const S = new Set(W.map(V => V.id)); us = us.filter(u => !S.has(u.vb)); Vs.splice(0, Vs.length, ...Vs.filter(V => !S.has(V.id))); if (!us.length) return nichts({ ok: true }); }
      // The remaining archers get individual cover positions at the gate.
      // Their old rally point must not recall them once they arrive.
      if (!c.q && B?.gate) for (const V of Vs) if (V.g === 'schuetzen') V.ort = null;
      return einzeln();
    }
    if (!c.q) { const S = new Set(Vs.map(V => V.id)), rest = us.filter(u => !S.has(u.vb)); if (belagern(w, Vs, x, z, B.id)) { feedback.erledigt = 1; return rest.length ? rest : nichts({ ok: true }); } } // erledigt: Fähnlein haben den Auftrag schon. Kann ein einzelner Mitgewählter ihn nicht, etwa der Burgherr ein Lager nicht einreißen, ist das keine Absage
    const assigned = new Set();
    // Ohne Kette rennt jeder selbst zum Haus und schlägt zu (HAUS_IM_GLIED 0). Im Glied bis vor die Tür geht es nur noch als Folgeauftrag und zum Räuberlager, das weit draußen liegt und sich wehrt
    for (const V of c.q || T.HAUS_IM_GLIED || B.t === 'camp' ? Vs : []) {
      // Defer the approach until the company has finished its current orders.
      if (!(c.q && busy(w, V) && direct(V))) {
        if (hyp(V.x - x, V.z - z) <= T.ENGE.VORMAUER.haus || ueberMauer(w, V, x, z) || hin0(w, V, x, z)) continue;
        if (befehl(w, V, { bef: 'vor', x, z, q: c.q })) continue;
      }
      if (V.q.length < T.KETTE) V.q.push({ bef: 'vor', b: B.id });
      assigned.add(V.id);
    }
    if (assigned.size) {
      feedback.erledigt = 1;
      us = us.filter(u => !assigned.has(u.vb));
      if (!us.length) return nichts({ ok: true });
      Vs.splice(0, Vs.length, ...Vs.filter(V => !assigned.has(V.id)));
    }
    // A close camp attack skips the approach that normally sets the rally
    // point. Replace any previous march so it cannot resume after demolition.
    if (!c.q && B.t === 'camp' && B.pl === -2) {
      for (const V of Vs) if (V.g === 'schuetzen' && direct(V)) V.ort = [x, z];
    }
    return einzeln();
  }
  if (!bef || c.up || (c.o === 'att' && (!t || t.up || !w.foe(c.pl, t.pl))) || (c.o !== 'stop' && (!fin(x) || !fin(z)))) return einzeln();
  if (greift) { const zu = a => { const i = a < 0 ? -1 : w.nav.nearest(x, z, c.pl, a, 4); return i < 0 || hyp(i % w.N + 0.5 - x, floor(i / w.N) + 0.5 - z) > T.VERSPERRT; }; if (Vs.length ? Vs.some(V => hin0(w, V, x, z) || (c.dicht && getrennt(w, V.pl, boden(w, V), x, z))) : zu(nodeOf(w, us[0]))) { if (AUTO) lose(); const warten = Vs.filter(V => !(c.o === 'att' && t && V.g === 'schuetzen' && hyp(t.x - V.mx, t.z - V.mz) <= V.rw + T.SCHUETZEN_MAUER)); if (selbst && !c.q && warten.length && belagern(w, warten, x, z)) { feedback.erledigt = 1; const S = new Set(warten.map(V => V.id)), rest = us.filter(u => !S.has(u.vb)); return rest.length ? rest : nichts({ ok: true }); } return einzeln(); } } // Mauer oder Tor im Weg: Sturm nach altem Muster
  // Mauer im Weg: Die Leute gehen einzeln über Leiter, Treppe und Tor. Bei einem einfachen Marschbefehl des Spielers gilt das nur für die Fähnlein, die sie wirklich im Weg haben (mauer):
  // Auch sie bekommen unten ihren eigenen Platz am Ziel, die anderen marschieren oder eilen geordnet. Sonst liefe das ganze Heer als ein Knäuel auf einen Punkt, nur weil ein Fähnlein schon im Hof steht
  const mauer = c.o === 'stop' ? [] : Vs.filter(V => ueberMauer(w, V, x, z));
  // Wer von einem Menschen einzeln über die Mauer geschickt wird, merkt es sich (hinein, gesetzt in einzeln): Bis die Hälfte drüben ist, warten die Angekommenen dort, und dann rückt der Anker zu ihnen (takt). Sonst zöge der Anker, der in der Mitte aller Leute vor der Mauer liegt, die Ersten gleich wieder über die Leitern hinaus
  if (mauer.length && !(T.MAUER_TEILEN && selbst && c.o === 'move' && !fin(c.dir) && !c.q && mauer.length < Vs.length)) return einzeln();
  const rally = selbst && c.o === 'move' && !fin(c.dir);
  if (AUTO && c.o !== 'stop') lose(rally && c.q);
  if (!Vs.length) return us;
  // Eilmarsch: Ein Mensch schickt seine Fähnlein mit einem einfachen Marschbefehl weiter als EILMARSCH.ab Kacheln. Dann läuft jeder für sich im Lauf zum Platz seines Fähnleins am Ziel, der Anker geht mit (mitgehen),
  // und dort tritt das Fähnlein wieder an, die Front in Marschrichtung. Im Glied schwenken, auf Nachzügler warten und hintereinander anstehen kostet sonst zehn Sekunden, bevor sich sichtbar etwas tut.
  // Im Glied bleibt, wer im Gedränge steht, wer eine gezogene Aufstellung hält, der kurze Stellungswechsel, der Angriffsmarsch, der Marsch auf ein Missionsziel und die ganze Feldschlacht, in der die Schlachtreihe der Sinn der Sache ist
  const eilen = (rally || schwarm(w, c, Vs)) && T.EILMARSCH && (T.EILMARSCH.feld || !feldschlacht(w)) && !c.q && Vs.every(V => mauer.includes(V) || (!V.fest && !V.line && !V.oben && V.ph !== 'gedraenge')) && Vs.some(V => hyp(V.x - x, V.z - z) > T.EILMARSCH.ab) && !(w.mission?.state === 'run' && rallyGoal(w.mission.goals, c.pl, x, z));
  if (eilen || mauer.length) {
    // Nur ohne Engstelle: Liegt zwischen einem Fähnlein, seinem Platz am Ziel und dem angeklickten Ort eine Mauer, ein Tor oder tiefes Wasser, oder führt die Linie durch eine Lücke von höchstens vier Kacheln (Bresche, offenes Tor, schmale Furt),
    // bleibt es beim Marsch im Glied, der Engstellen in Kolonne nimmt. Häuser zählen nicht: Um die läuft jeder für sich herum
    const eng = i => !!w.wk[i] || w.map.ter[i] === TER.DEEP || !!(w.nav.solid[i] === 2 && w.bld(w.occ[i])?.gate);
    const quer = (ax, az, bx, bz) => { const l = hyp(bx - ax, bz - az), n = max(1, ceil(l * 2)), qx = -(bz - az) / (l || 1), qz = (bx - ax) / (l || 1); const bei = (k, o) => { const px = ax + (bx - ax) * k / n + qx * o, pz = az + (bz - az) * k / n + qz * o; return w.inside(px, pz, 1) && eng(w.idx(px, pz)); }; for (let k = 0; k <= n; k++) if (bei(k, 0) || ((bei(k, -1) || bei(k, -2)) && (bei(k, 1) || bei(k, 2)))) return true; return false; };
    const frei = (V, px, pz) => begehbar(w, px, pz, V.pl) && !quer(V.x, V.z, px, pz) && !quer(px, pz, x, z);
    const yaw = atan2(x - Vs.reduce((a, V) => a + V.x, 0) / Vs.length, z - Vs.reduce((a, V) => a + V.z, 0) / Vs.length), P = aufstellung(w, Vs, x, z, undefined, undefined, yaw), G = [], glied = [];
    for (const V of P.length === Vs.length ? Vs : []) { let q = P.find(q => q.id === V.id); if (!q) { G.length = 0; break; } if (mauer.length && (!begehbar(w, q.x, q.z, V.pl) || quer(q.x, q.z, x, z))) q = { id: q.id, yaw: q.yaw, x, z }; /* der Platz läge auf der anderen Seite der Mauer: dann der angeklickte Ort selbst */ if (!mauer.includes(V) && (!eilen || (c.o === 'amove' && imTritt(w, V, x, z)) || !frei(V, q.x, q.z))) { glied.push([V, q]); continue; } const tief = (ceil(V.n / max(1, V.We)) - 1) * V.gl / 2; G.push({ V, id: V.id, yaw: q.yaw, ax: q.x, az: q.z, x: q.x - sin(q.yaw) * tief, z: q.z - cos(q.yaw) * tief }); }
    if (G.length) { // wer eine Engstelle vor sich hat, marschiert im Glied an denselben Platz, die anderen eilen
      const S = new Set(); for (const [V, q] of glied) if (!befehl(w, V, { bef: c.o === 'amove' ? 'vor' : 'halten', x: q.x, z: q.z, yaw: q.yaw })) S.add(V.id);
      Vs.splice(0, Vs.length, ...G.map(g => g.V)); const us2 = einzeln().filter(u => !S.has(u.vb)); for (const g of G) { g.V.eil = [g.ax, g.az, g.yaw]; if (c.o === 'amove') { g.V.hin = null; g.V.hier = [g.ax, g.az]; g.o = 'move'; } delete g.V; } if (selbst && c.o === 'move' && us2.some(u => !u.vb)) feedback.bannerMarch = new Set([...G.map(g => g.id), ...S]); /* Herr und Banner folgen auch dem Eilmarsch ihrer Fähnlein */ return us2.length ? Object.assign(us2, { gruppen: G }) : nichts({ ok: true });
    }
    if (mauer.length) return einzeln();
  }
  const r = jeder(w, Vs, { x: c.o === 'stop' ? undefined : x, z, yaw: c.dir, tg: c.tg, q: c.q, rally }, bef, 1), S = new Set(Vs.map(V => V.id)), rest = us.filter(u => !S.has(u.vb));
  // Die Plätze eines gemeinsamen Marschs können auf verschiedenen Kacheln liegen.
  if (rest.length && selbst && r.ok && c.o === 'move') feedback.bannerMarch = S;
  if (rest.length && c.q && selbst && (c.o === 'move' || c.o === 'amove')) feedback.queued = r;
  if (r?.ok) feedback.erledigt = 1; return rest.length ? rest : nichts(r);
}

// ---------- Takt je Verband ----------
// Einmal je Takt, vor den einzelnen Leuten (Haken am Anfang von tickArmy). Reihenfolge je Verband: Tote aussortieren und Lücken schließen, alle 5 Takte Feindbild,
// einmal je Sekunde Zusammenhalt und Moral mit Urteil, dann Anker nach Abschnitt bewegen, dann Müdigkeit. Wer unter REST fällt, flieht und löst sich am Sammelpunkt auf.
export function tickVerbaende(w) { const L = w.vb; for (let i = L.length - 1; i >= 0; i--) if (!takt(w, L[i])) aufloesen(w, L[i]); for (const V of L) for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && u.vb === V.id && !u.crew && (u.o || u.up)) einzelner(w, u); } }
// Wer mit eigenem Befehl unterwegs ist, stellt sich hinten an, statt durch den Vordermann zu gehen: Sein Befehl ruht für diesen einen Takt (vo), imGlied gibt ihn zurück
function einzelner(w, u) {
  const gate = u.o?.k === 'bld' && w.bld(u.o.id)?.gate;
  if (gate?.wr?.length) return; // A ram has its own approach lanes.
  if (u.up && !(u.path && u.lk)) { if (!dichtgenug(w, u)) anschluss.ruecken?.(w, u); }
  else if (!u.cl && !u.lk && (w.t + u.id) % 2 && !u.o?.ank) {
    // At a gate the last steps of several paths meet the same attackers.
    // Separate approaching infantry as well as those already at the doors.
    const d = UNITS[u.u];
    if (!u.path || (gate && !d.mount && !d.rng)) luft(w, u, d);
  }
  if (!u.o || !u.path || (u.lk && u.lift) || u.cl) return;
  // Auf dem Weg zur Bresche weichen sie einander selbst aus (flickwerk.js). In der Schlange warteten sie zu dritt im Kreis aufeinander, bis zu sieben Sekunden lang. Nur an Treppe und Leiter stehen auch sie an
  if (u.o.k === 'flick' && !u.up && !u.path.some(n => n >= w.nav.S)) return void (u.vt = w.t);
  if (u.flT !== w.t && anschluss.stau?.(w, u)) { steckt(w, u); u.vo = u.o; u.o = null; }
  else if (hyp(u.x - (u.lx ?? 0), u.z - (u.lz ?? 0)) > 0.05) u.vt = w.t;
}
function drehen(V, ziel, rate) { const d = wink(ziel - V.yaw); V.yaw = wink(V.yaw + clamp(d, -rate, rate)); return d; }
const istSchwer = d => !!d && (d.armor === 'plate' || (!!d.mount && !d.lightMount));
// Die Front im Stand nachdrehen: erst ab einer spürbaren Abweichung, dann in einem Zug. Sonst trippelt das ganze Fähnlein ständig nach
function zuwenden(w, V, ziel, rate) {
  const d = abs(wink(ziel - V.yaw)); if (!V.zu && d < T.RUHE.front * GRAD) return;
  if (!V.fest && !V.opening && !V.oben && !V.ank && V.ph !== 'gedraenge' && w.t - V.kt > T.LOESEN && d >= 0.42 && kehrt(w, V, ziel)) { V.zu = 0; return; }
  const fu = V.fu ? w.unit(V.fu) : null;
  const r = !V.oben && fu && istSchwer(UNITS[fu.u]) && istAufEis(w, V.x, V.z) ? rate * 0.85 : rate;
  V.zu = d > r ? 1 : 0; drehen(V, ziel, r);
}
// A target within range of the anchor may be out of range of the archers,
// behind cover or surrounded by allies. Reuse their staggered target scans.
function blockedVolley(w, V, L) {
  if (!V.rw || V.fd >= 99 || L.some(u => u.tg && dabei(u))) return false;
  if (w.vb.some(N => N.pl === V.pl && !N.rw && N.hin && N.ph === 'steht')) return false;
  if (V.fd < V.rw - 1 && V.err && V.ort && !V.hin && mensch(w, V.pl)) return true;
  return verdeckt(w, { pl: V.pl, x: V.mx, z: V.mz, y: w.hAt(V.mx, V.mz) }, { x: V.fx, z: V.fz, y: w.hAt(V.fx, V.fz) });
}

// Keep a supporting line behind the melee. Check the moving anchor between
// target scans so that even a charge stops at the limit of the advance.
function holdFireLine(w, V) {
  if (!V.bl) return true;
  if (!V.err || !V.ort || V.hin || !mensch(w, V.pl)) return false;
  const distance = hyp(V.fx - V.ort[0], V.fz - V.ort[1]);
  const weit = hyp(V.fx - V.x, V.fz - V.z);
  if (V.st === 1 || weit <= max(T.STELL.treffen, distance - T.FEUER.vor)) return true;
  // FEUER.halt: Der befohlene Ort liegt dichter am Feind als nötig. Wer frei schießen kann, bleibt auf Schussweite stehen und läuft nicht ins Handgemenge.
  return !!T.FEUER.halt && !gefuehrt(w, V) && weit <= V.rw - T.FEUER.halt - V.We * V.ab / 2 && freiesZiel(w, V);
}
// Halten die Schützen gerade für einen Näheren, weil der Angeklickte noch zu weit weg ist? (V.ersatz = letzter solcher Takt)
const ersatz = (w, V) => V.ersatz !== undefined && w.t - V.ersatz <= 2;
// Kommt ein Nahkämpfer des Feindes auf uns zu, ist näher als r und frei zu treffen? An einem, der nur dasteht, gehen sie vorbei, bis der Befohlene in Reichweite ist
const greiftAn = (w, V, q) => { const G = verbandVon(w, q); if (G) return G.ph === 'anlauf' || G.ph === 'gedraenge' || (G.ph === 'marsch' && G.bef !== 'zurueck' && sin(G.yaw) * (V.mx - q.x) + cos(G.yaw) * (V.mz - q.z) > 0); const t = q.tg && w.unit(q.tg); return !!t && t.vb === V.id; };
function naeher(w, V, r) {
  const u = V.ids.map(id => w.unit(id)).find(q => q && q.hp > 0); if (!u) return false; const von = { pl: V.pl, x: V.mx, z: V.mz, y: w.hAt(V.mx, V.mz) };
  if (w.someNear(V.mx, V.mz, r, q => q.mil && q.hp > 0 && !q.up && !q.under && !q.inside && !UNITS[q.u].rng && !UNITS[q.u].engine && w.foe(V.pl, q.pl) && greiftAn(w, V, q) && zielfrei(w, u, q) && !verdeckt(w, von, { x: q.x, z: q.z, y: w.hAt(q.x, q.z) }))) return true;
  return false;
}
// Steht dort, wohin das Fähnlein will, ein Feind, auf den es von hier frei schießen darf: keine eigenen Leute an ihm, keine Deckung dazwischen?
function freiesZiel(w, V) {
  const u = V.ids.map(id => w.unit(id)).find(q => q && q.hp > 0); if (!u) return false; const von = { pl: V.pl, x: V.mx, z: V.mz, y: w.hAt(V.mx, V.mz) };
  if (w.someNear(V.fx, V.fz, 3, q => q.mil && q.hp > 0 && !q.under && !q.inside && w.foe(V.pl, q.pl) && zielfrei(w, u, q) && !verdeckt(w, von, { x: q.x, z: q.z, y: w.hAt(q.x, q.z) }))) return true;
  return false;
}

// March away from an existing melee without turning our backs on it.
// A new opponent in the forward sector can still block the route.
// ABSETZEN: 0 = nein, 1 = noch rückwärts mit dem Gesicht zum Feind, 2 = kehrtgemacht und im Lauf. V.los = Takt des Befehls
function istLeichtReiter(w, V) {
  if (V.g !== 'reiter') return false;
  if (brauch(w, V.pl, 'scheinflucht')) return true;
  let leicht = 0, total = 0;
  for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm) { total++; if (u.u === 'lightcav') leicht++; } }
  return total > 0 && leicht * 2 > total;
}
const absatz = (w, V) => (V.g === 'reiter' ? (istLeichtReiter(w, V) ? T.ABSETZEN?.leicht : T.ABSETZEN?.ross) : T.ABSETZEN) || null; // Reiter wenden früher
function absetzen(w, V) {
  if (!V.los) return 0; const A = absatz(w, V), t = w.t - V.los;
  if (!A || (V.ph !== 'weicht' && !V.disengage) || t > A.hoechst || (t > A.schritt && V.nah > A.frei)) { V.los = undefined; return 0; }
  return t < A.schritt ? 1 : 2;
}
function clearToLeave(V) {
  const route = atan2(V.zx - V.x, V.zz - V.z);
  const foe = atan2(V.fx - V.mx, V.fz - V.mz);
  return V.fd >= 99 || abs(wink(foe - route)) > T.WINKEL.front * GRAD;
}

function takt(w, V) {
  let n = 0, ab = 0; for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && u.vb === V.id) { n++; if (u.o || u.crew) ab++; } } const k5 = (w.t + V.id) % 5 === 0, k10 = (w.t + V.id) % 10 === 0;
  if (GL.haelt(w, V, n) || AN.haelt(w, V, n)) V.neu = 0; else if (n !== V.ids.length || V.neu || (k10 && anschluss.breite)) { ordnen(w, V, V.neu === 2); V.neu = 0; } V.n = n; if (!n) return false;
  if (n < T.REST && V.ph !== 'flieht') { if (V.ph === 'sammelt' || V.fd > T.SICHT) return false; urteil(w, V, 'flieht'); } // die letzten zwei kämpfen nicht weiter, sie laufen zum Sammelpunkt
  if (k5) {
    const vorher = V.geg;
    lage(w, V);
    if (vorher !== V.geg && schwenkt(w, V)) V.zu = 0;
    if (fassen(w, V)) { const p = V.eil, [vx, vz] = vorhut(w, V, hyp(p[0] - V.mx, p[1] - V.mz) > 0.5 ? atan2(p[0] - V.mx, p[1] - V.mz) : V.yaw); V.x = vx; V.z = vz; if (!befehl(w, V, { bef: 'vor', x: p[0], z: p[1] })) { V.hier = [p[0], p[1]]; V.fass = 1; ab = 0; } } else if (V.fass && locker(w, V)) return true;
  }
  let L = null; if (k10) { L = leute(w, V); let rw = 99, sp = 9; for (const u of L) { const d = werte(u); rw = min(rw, d.rng || 0); sp = min(sp, d.spd); } V.rw = rw; V.tempo = sp; V.bl = blockedVolley(w, V, L) ? 1 : 0; zusammenhalt(w, V, L); const m = MO.tickMoral(w, V, L); if ((m !== 'weicht' && m !== 'flieht') || ab * 2 <= n || !(V.hin || L.some(u => u.up || u.lk || u.cl))) urteil(w, V, m); } // beim Sturm über die Mauer sind die meisten einzeln unterwegs: Dann wird erst geurteilt, wenn sie wieder im Glied stehen
  if (V.hin && V.ph === 'steht' && V.nah > T.WEICHEN.nah && (w.t + V.id) % 20 === 0 && !amWerk(w, V) && hinOffen(w, V, V.hin[0], V.hin[1])) { const [x0, z0, bef, b] = V.hin, h = V.wart, [x, z] = b === 0 ? [x0, z0] : eigenerPlatz(w, V, x0, z0); if (!h) { const [vx, vz] = vorhut(w, V, hyp(x0 - V.mx, z0 - V.mz) > 0.5 ? atan2(x0 - V.mx, z0 - V.mz) : V.yaw); V.x = vx; V.z = vz; } V.hin = null; ab = 0; befehl(w, V, b === 0 ? { bef: 'halten' } : { bef, x, z }); if (b) V.q.push({ bef, b }); if (h) sag(w, V, 'toroffen'); }
  else if (V.wart && V.hin && V.ph === 'steht' && (w.t + V.id) % 20 === 0 && ab * 2 <= n && warten(w, V)) return true;
  else if (V.hin && !V.wart && !V.oben && !V.hin[4] && !ab && V.ph === 'steht' && (w.t + V.id) % 20 === 0 && mensch(w, V.pl)) belagern(w, [V], V.hin[0], V.hin[1], V.hin[3]); // am Tor war kein Platz mehr oder sie sind zurück: wieder außer Schuss warten
  if (k10 && V.letzt?.[3] && wiederVor(w, V)) return true;
  if (T.STURM_WEITER && (w.t + V.id) % 20 === 0 && (V.bef === 'sturm' || V.stw || V.stb) && sturmWeiter(w, V)) return true;
  if (V.feuer === 2) salve(w, V, ab);
  // Ein langer Anritt (z. B. in der Furt) kann älter als die Frist sein,
  // obwohl der erste Hieb erst jetzt unterwegs ist. Der Aufprall folgt noch.
  if (V.an.length && w.t - V.pt > T.ANLAUF.frisch + 10) {
    V.an = V.g === 'reiter' && V.ph === 'anlauf' ? V.an.filter(id => {
      const u = w.unit(id);
      return u && u.bt >= w.t && imStoss(w, u);
    }) : [];
  }
  const kontakt = w.t - V.kt < T.KONTAKT, an = V.bef === 'vor' || V.bef === 'sturm', schuss = !stumm(w, V) && firingInAdvance(w, V), jagd = an && !schuss && (V.err || (V.rw > 0 && hyp(V.fx - (V.ort ? V.ort[0] : V.x), V.fz - (V.ort ? V.ort[1] : V.z)) < V.rw + T.FEUER.vor)) && V.fd < T.SICHT && (stark(V) || V.wille) && !((V.durch || (V.danach && V.danach !== 1)) && V.fd > T.MAUER_HACKEN.nah) && (V.ph === 'gedraenge' || stelltSich(w, V)), rate = V.tempo * T.SCHWENK.faktor / 10 / max(1, V.We * V.ab / 2);
  if (V.waitForMarch && (!ab || !V.ids.some(id => w.unit(id)?.o?.k === 'move'))) V.waitForMarch = undefined;
  if (V.ph !== 'flieht' && (V.oben || ab * 2 > n || V.waitForMarch || AN.wartet(w, V, kontakt))) { anschluss.krone?.(w, V); mitgehen(w, V, kontakt); MO.muede(V); return true; }
  if (V.hinein && V.eil && V.ank) V.hinein = undefined; // jeder hat drüben schon seinen Platz
  if (V.hinein) { // über die Mauer geschickt, und die Hälfte ist angekommen: Der Anker rückt an die Vorhut der Angekommenen
    const A = []; for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && !u.rm && u.vb === V.id && !u.o && !u.crew && !u.up && !u.lk && !u.cl && !u.trb) A.push(u); }
    if (A.length) { const s = sin(V.yaw), c = cos(V.yaw); A.sort((a, b) => (a.x * s + a.z * c) - (b.x * s + b.z * c) || a.id - b.id); const b = A[min(A.length - 1, max(0, floor((A.length - 1) * 0.72)))]; V.x = V.zx = b.x; V.z = V.zz = b.z; }
    V.hinein = undefined; if (V.eil) V.eil = undefined;
  }
  if (k10 || V.ers) { if (k10) diesseits(w, V); else if (V.ph !== 'steht') V.ers = undefined; }
  if (V.durch && !V.ziel) V.durch = undefined;
  if (V.danach) { if (V.bef === 'vor' && !V.ziel && !V.zg && !V.hin && !V.q.length && !kontakt && !attackingBuilding(w, V) && !(V.danach !== 1 && !hinterreihe(w, V) && !gefallen(w, V) && bresche(w, V).some(Q => hackt(w, Q)))) { if (V.danach !== 1) durchbruch(w, V); else { V.bef = 'halten'; V.zx = V.x; V.zz = V.z; V.ort = [V.x, V.z]; V.danach = undefined; } } else if (V.bef !== 'vor' || V.ziel || V.zg || V.hin || V.q.length) V.danach = undefined; } // das befohlene Haus ist gefallen: stehen bleiben, statt von selbst auf den nächsten Feind in Sicht vorzurücken
  if (V.eil) { if (!AN.angekommen(w, V, kontakt)) { if (!V.ziel && !kontakt && (hyp(V.mx - V.eil[0], V.mz - V.eil[1]) < T.EILMARSCH.nah || nachziehen(w, V))) { V.x = V.zx = V.eil[0]; V.z = V.zz = V.eil[1]; V.yaw = V.zyaw = V.eil[2]; } else if (hyp(V.x - V.eil[0], V.z - V.eil[1]) > T.EILMARSCH.nah) { const [vx, vz] = vorhut(w, V, V.eil[2] ?? V.yaw); V.x = vx; V.z = vz; } } V.eil = undefined; } // Eilmarsch: Die Hälfte ist da. Anker auf zugeteilten Platz oder an die Vorhut, nie auf nachgezogenen Gesamtmittelpunkt
  if (V.stumm && V.ph === 'steht' && !kontakt) phase(w, V, 'marsch', 1);
  switch (V.ph) {
    case 'steht': if (kontakt) phase(w, V, 'gedraenge', 1); else if (jagd) phase(w, V, 'marsch'); else if (V.q.length && !schuss) weiter(w, V); else if (an && V.rw > 0 && V.fd >= 99 && !V.hin && !V.zg && V.ort && (w.t + V.id) % 20 === 0 && !w.pl[V.pl]?.ai && hyp(V.ort[0] - V.x, V.ort[1] - V.z) > 2 && offen(w, V, V.ort[0], V.ort[1])) { V.zx = V.ort[0]; V.zz = V.ort[1]; V.ziel = 1; phase(w, V, 'marsch', 1); /* zum Schießen stehen geblieben, jetzt ist niemand mehr da: weiter zum befohlenen Ort. Gegner führen ihre Schützen selbst */ } else if (an && anDenOrt(w, V) && offen(w, V, V.hier[0], V.hier[1])) { V.zx = V.hier[0]; V.zz = V.hier[1]; V.ziel = 1; phase(w, V, 'marsch', 1); } else if (V.fest) { const a = atan2(V.fx - V.x, V.fz - V.z); zuwenden(w, V, V.fd < T.FEST.nah && abs(wink(a - V.zyaw)) > T.FEST.winkel * GRAD ? a : V.zyaw, rate); } else if (V.fd < T.DREHEN && !abgewandt(w, V)) zuwenden(w, V, atan2(V.fx - V.x, V.fz - V.z), rate); break; // eine gezogene Front dreht sich nur, wenn ihr sonst jemand in die Flanke fiele
    case 'marsch': case 'anlauf': {
      if (V.st > 0) V.stT ||= w.t; else if (V.stT !== undefined) V.stT = undefined;
      if (V.disengage) {
        const auf = V.loesVon !== undefined ? ((V.zg && V.geg === V.zg && V.fd < 8) || (!V.zg && hyp(V.mx - V.zx, V.mz - V.zz) < 8) || (w.t - V.kt > T.LOESEN && V.nah > T.WEICHEN.nah)) && (!V.los || w.t - V.los >= 25)
          : (V.wart || !clearToLeave(V) || (w.t - V.kt > T.LOESEN && V.nah > T.WEICHEN.nah));
        if (auf) { V.disengage = false; V.loesVon = undefined; }
      }
      if (V.disengage) V.sch = V.dr = 0;
      if (kontakt && !V.disengage) { phase(w, V, 'gedraenge', 1); break; }
      if (schuss) {
        if (!pendingAdvance(w, V)) { V.zx = V.x; V.zz = V.z; V.ziel = 0; }
        phase(w, V, 'steht', 1);
        break;
      }
      if (an && !jagd && !V.ziel) { V.zx = V.x; V.zz = V.z; phase(w, V, 'steht', 1); break; } // kein Feind mehr und kein Ort befohlen: stehen, wo man ist
      if (k5 && (V.opening || V.st === 1) && V.g === 'reiter') {
        const eligible = jagd && V.ph === 'marsch' && V.bef === 'vor' && V.ziel && !V.zg &&
          !V.hin && !V.bei && V.st !== 2 && mensch(w, V.pl) && !schmal(V);
        const point = eligible && cavalryOpening(w, V);
        if (point) V.opening = point;
        else if (V.opening) V.opening = undefined;
      }
      if ((V.st === 2 && (jagd || !GL.folgt(w, V))) || (jagd && V.st && !V.opening && !dazu(w, V))) break; // eigene Leute ringen schon vor uns oder gehen voran: dahinter bleiben, nicht hindurchlaufen
      const weite = max(V.g === 'reiter' ? T.ANLAUF.weiteRitt : T.ANLAUF.weite, V.rw > 0 ? V.rw + 8 : 0);
      if (V.g === 'reiter' && mensch(w, V.pl) && !V.zg && V.ph === 'marsch' && V.fd < weite) {
        const G0 = V.geg ? verband(w, V.geg) : null;
        const speerWand = G0 && spitzen(G0) && !seite(G0, V.mx, V.mz) && G0.ph !== 'gedraenge';
        if (V.bei && V.bef === 'sturm') {
          const B = verband(w, V.bei);
          if (B && (B.ph === 'marsch' || B.ph === 'anlauf') && B.fd > T.ANLAUF.bei && w.t - V.pt < T.ANLAUF.geduld) break;
          if (!speerWand || !B || B.ph === 'flieht' || B.ph === 'weicht') V.bei = 0;
          else if (B.fd > T.ANLAUF.bei && w.t - V.pt < T.ANLAUF.geduld) break;
        }
        const skirmish = V.bef === 'vor' && istLeichtReiter(w, V) && speerWand && UNITS.lightcav.wurf?.rng > 0 &&
          V.ids.some(id => { const u = w.unit(id); return u && u.hp > 0 && !u.rm && UNITS[u.u]?.wurf; });
        if (skirmish) {
          if (V.fd <= UNITS.lightcav.wurf.rng - 1.8) { V.opening = undefined; zuwenden(w, V, atan2(V.fx - V.x, V.fz - V.z), rate); break; }
          V.opening = undefined;
        } else if (speerWand && !V.opening && V.fd < T.ANLAUF.bei + 4) {
          const flanke = cavalryOpening(w, V);
          if (flanke) V.opening = flanke;
          else if (w.t - V.pt < T.ANLAUF.geduld) break;
        }
      } else if (V.bei && V.bef === 'sturm' && V.ph === 'marsch' && V.fd < weite) { const B = verband(w, V.bei); if (B && (B.ph === 'marsch' || B.ph === 'anlauf') && B.fd > T.ANLAUF.bei && w.t - V.pt < T.ANLAUF.geduld) break; V.bei = 0; } /* Reiter reiten erst an, wenn ihr Fußvolk heran ist */
      if (V.bef === 'sturm' && V.fd < weite) phase(w, V, 'anlauf'); else if (V.ph === 'anlauf' && V.fd > weite + 4) phase(w, V, 'marsch');
      const G = jagd && V.rw === 0 && V.geg ? verband(w, V.geg) : null;
      const [gx, gz] = !jagd ? [V.zx, V.zz] : V.opening || (G && G.ph !== 'flieht' && (!V.zg || G.id === V.zg) ? frontlinie(V, G) : (V.rw > 0 && !begehbar(w, V.fx, V.fz, V.pl) && ortFuer(w, V, V.fx, V.fz)) || [V.fx, V.fz]); // Nahkampf-Jagd auf vorderste Kontaktlinie; Schützen gehen auch auf einen Feind zu, der auf der Mauer steht
      ziehen(w, V, gx, gz, (V.mit && V.ph === 'marsch' ? min(V.tempo, V.mit) : V.tempo) * (V.ph === 'anlauf' ? T.ANLAUF.tempo : T.MARSCH) * MO.atem(V) * bremse(w, V.x, V.z, V.fu ? w.unit(V.fu) : null) * (V.zh < T.WARTEN.ab && V.ph === 'marsch' && !V.los ? (kolonne(w, V) ? T.WARTEN.kolonne.tempo : T.WARTEN.tempo) : 1) / 10, jagd, rate); break; }
    case 'gedraenge':
      if (w.t - V.kt > T.LOESEN) {
        V.sch = V.dr = 0;
        if (V.bef === 'halten' && hyp(V.zx - V.x, V.zz - V.z) > T.DRUCK.halten) V.ziel = 1;
        phase(w, V, V.bef === 'halten' && !V.ziel ? 'steht' : 'marsch'); break;
      }
      if (schwenkt(w, V)) schwenken(w, V, rate);
      if (L) ringen(w, V, L, rate);
      schieben(w, V); break;
    case 'weicht': { // rückwärts, das Gesicht zum Feind. Liegt etwas im Weg, führt derselbe Knotenpfad wie im Marsch durch Tor und Gasse
      const p = hyp(V.zx - V.x, V.zz - V.z) < 0.1 ? null : schritt(w, V, V.zx, V.zz); if (p === undefined || (p === 0 && rueckUeber(w, V))) break; if (!p) { V.zx = V.x; V.zz = V.z; V.ziel = 0; phase(w, V, 'sammelt', 1); if (V.bef === 'zurueck' && V.mo >= T.MORAL.weichen) weiter(w, V); break; }
      const dx = p[0] - V.x, dz = p[1] - V.z, l = hyp(dx, dz) || 1, s = min(l, V.tempo * (absetzen(w, V) === 2 ? absatz(w, V).tempo : V.nah > T.WEICHEN.nah ? T.WEICHEN.fern : T.WEICHEN.tempo) * MO.atem(V) * bremse(w, V.x, V.z, V.fu ? w.unit(V.fu) : null) / 10); V.x += dx / l * s; V.z += dz / l * s; if (V.weg) drehen(V, V.fd < 99 ? atan2(V.fx - V.x, V.fz - V.z) : atan2(-dx, -dz), rate); break; }
    case 'sammelt': if (kontakt) phase(w, V, 'gedraenge', 1); else if (V.fd < T.DREHEN) zuwenden(w, V, atan2(V.fx - V.x, V.fz - V.z), rate); break;
    case 'flieht': break; // der Anker liegt schon am Sammelpunkt, die Leute rennen auf ihre Plätze dort
  }
  MO.muede(V); return true;
}
// Die meisten sind einzeln unterwegs (Sturm auf Mauer oder Tor) oder der Verband steht auf der Mauer: Der Anker bleibt bei ihnen, sonst liefen sie danach zum alten Platz zurück
// Gewichen oder geflohen, gesammelt, und dann? Bisher blieb das Fähnlein des Spielers hinten stehen, bis er es bemerkte, während die Fähnlein des Gegners von ihrem Feldherrn wieder vorgeschickt werden.
// Jetzt nimmt es den Angriffsbefehl wieder auf, mit dem es losgezogen war: sobald es steht, kein anderer Befehl kam, es nicht zerschlagen ist und die Moral reicht
function wiederVor(w, V) {
  if (V.ph !== 'steht' || V.ziel || V.q.length || V.hin || V.oben || V.mo < T.WIEDER_VOR.mo || !stark(V)) return false;
  const [bef, x, z] = V.letzt; V.letzt = undefined; if (befehl(w, V, { bef, x, z })) { V.letzt = [bef, x, z, 1]; return false; } // sie hören noch nicht: im nächsten Takt wieder
  sag(w, V, 'wieder'); return true;
}
// STURM_WEITER: „Stürmen“ des Spielers endet nicht, wenn in Sicht niemand mehr zu erreichen ist. Das Fähnlein nimmt sich den nächsten Feind vor, auch hinter Mauer und Tor,
// und geht ihn als Angriffsmarsch an (dort gelten belagern, versperrt und der Weg über Leitern). V.stw merkt Ziel und Standort des letzten Versuchs: Hat sich nichts bewegt, fragt es nicht wieder
// STURM_WEITER.merk: Der Knopf „Stürmen“ des Spielers bleibt am Fähnlein hängen (V.stb), bis der Spieler etwas anderes befiehlt oder kein Feind mehr da ist. Ohne das vergaß das Fähnlein den Sturm,
// sobald die Belagerung ihn in „Vorrücken“ mit Ziel hinter der Mauer umschrieb: Nach dem ersten Anlauf blieb es vor der Mauer stehen. Ein angeschlagenes Fähnlein (nicht mehr stark) folgt dem
// ausdrücklichen Befehl ebenfalls, solange seine Moral hält
function sturmBefohlen(w, Vs, c) {
  const R = T.STURM_WEITER; if (!R?.merk || w._in || c.heer || c.q || (!R.feld && feldschlacht(w))) return;
  for (const V of Vs) if (mensch(w, V.pl) && !gefuehrt(w, V) && w.flags.lauf?.von !== V.pl && V.ph !== 'flieht' && !MO.wankt(V)) V.stb = 1;
}
function sturmWeiter(w, V) {
  const R = T.STURM_WEITER; if (V.ph !== 'steht' || V.ziel || V.q.length || V.wart || V.oben || V.zg || (V.err && stelltSich(w, V)) || w.t - V.kt < T.KONTAKT || !(stark(V) || V.wille || V.stb) || MO.wankt(V) || (V.hin && leute(w, V).some(u => u.o))) return false; // solange Leute einzeln an Mauer und Tor sind, läuft der Sturm noch
  if (!mensch(w, V.pl) || gefuehrt(w, V) || w.flags.lauf?.von === V.pl || (!R.feld && feldschlacht(w))) return false;
  let cx = 0, cz = 0, cn = 0; for (const Q of w.vb) if (Q.pl === V.pl && (Q.bef === 'sturm' || Q.stw) && Q.ph !== 'flieht' && hyp(Q.x - V.x, Q.z - V.z) < R.schar) { cx += Q.x * Q.n; cz += Q.z * Q.n; cn += Q.n; } if (cn) { cx /= cn; cz /= cn; } else { cx = V.x; cz = V.z; } // alle, die hier mitstürmen, nehmen denselben Feind: den nächsten zu ihrer gemeinsamen Mitte
  let b = null, d0 = Infinity; for (const u of w.units) { if (!u.mil || u.hp <= 0 || u.rm || u.pl < 0 || !w.foe(V.pl, u.pl) || hyp(u.x - V.x, u.z - V.z) > R.weit) continue; const d = hyp(u.x - cx, u.z - cz) + (u.up ? R.oben : 0); if (d < d0) { d0 = d; b = u; } }
  if (!b) { if (V.stw) V.stw = undefined; if (V.stb) V.stb = undefined; return false; }
  const obenZiel = b.up === 1;
  let x = b.x, z = b.z; if (!obenZiel) { const i = w.nav.nearest(x, z, V.pl, boden(w, V), 40); if (i >= 0) { const px = i % w.N + 0.5, pz = floor(i / w.N) + 0.5; if (hyp(px - x, pz - z) > T.VERSPERRT && hyp(px - V.x, pz - V.z) > R.ordnung) { x = px; z = pz; } } } // der Feind sitzt hinter der Mauer und sie ist noch weit: erst geschlossen bis davor, dann hinein
  const s = V.stw; let dicht = 0; if (!obenZiel && s && hyp(s[0] - x, s[1] - z) < 2 && hyp(s[2] - V.x, s[3] - V.z) < 1) { if (!R.dicht || s[5] || !(w.t - s[4] >= R.dicht * 10) || !getrennt(w, V.pl, boden(w, V), b.x, b.z)) return false; dicht = 1; x = b.x; z = b.z; } // dicht: derselbe Feind, derselbe Fleck, und er steht hinter der Mauer: Nach dicht Sekunden stürmt das Fähnlein sie, statt ihn weiter anzusehen
  const ids = V.ids.filter(id => { const u = w.unit(id); return u && u.hp > 0 && !u.rm && u.vb === V.id && !besetztOben(w, u); }); if (!ids.length) return false; // niemals Mitglieder überschreiben, die bereits klettern oder auf dem Weg nach oben sind
  const M = dicht || obenZiel ? null : mauerDavor(w, V, x, z), m = [x, z, V.x, V.z, w.t, dicht]; V.stw = m;
  const bef = obenZiel ? { o: 'att', tg: b.id, x: b.x, z: b.z } : M ? { o: 'att', w: M.w, x: M.x, z: M.z, quiet: true } : dicht ? { o: 'amove', x, z, dicht: 1 } : { o: 'amove', x, z };
  const r = w.cmd({ t: 'order', pl: V.pl, ids, ...bef }); // steht er gleich hinter der Mauer, geht es an die Mauer; steht er oben, direkter Angriff
  if (obenZiel && r?.ok) V.oben = 1;
  for (const N of w.vb) if (N.pl === V.pl && N.ids.some(id => ids.includes(id))) { N.stw = m; if (obenZiel && r?.ok) N.oben = 1; } return !!r?.ok;
}
// Feldschlacht: die Missionen auf freiem Feld und jede Welt, in der niemand einen Bergfried hat. Dort zählt die Schlachtordnung, dort wird im Glied marschiert
export const feldschlacht = w => isField(w) || w.mission?.id === 'm15' || !w.pl.some(p => p.keep);
// Der Weg ist frei, und das Fähnlein rückt im Glied auf den befohlenen Ort. Wollen dort schon andere eigene Fähnlein hin, nimmt es einen freien Platz daneben, auf derselben Seite der Mauer.
// Sonst stünden nach dem Sturm alle Fähnlein eines Spielers auf dem einen angeklickten Punkt ineinander
function eigenerPlatz(w, V, x, z) {
  const R = T.EIGENER_PLATZ; if (!R || !mensch(w, V.pl) || !w.inside(x, z, 1)) return [x, z];
  const A = w.vb.filter(Q => Q !== V && Q.pl === V.pl && !Q.oben), N = w.N, q = [w.idx(x, z)], vis = new Set(q); // der nächste freie Platz zu Fuß: Die Suche geht nur über offenen Boden, also nie durch eine Mauer
  for (let a = 0; a < q.length && a < 900; a++) { const i = q[a], px = a ? i % N + 0.5 : x, pz = a ? floor(i / N) + 0.5 : z; if (!A.some(Q => hyp((Q.ziel ? Q.zx : Q.x) - px, (Q.ziel ? Q.zz : Q.z) - pz) < R) && !andereSeite(w, q[0], i)) return [px, pz]; for (const j of [i + 1, i - 1, i + N, i - N]) if (!vis.has(j) && w.nav.solid[j] === 0) { vis.add(j); q.push(j); } }
  return [x, z];
}
// Plätze jenseits der Mauer: Steht das Fähnlein dicht hinter einer Mauer, lägen die hinteren Glieder sonst draußen vor ihr, und die Leute dort stünden „auf ihrem Platz“ auf der falschen Seite.
// Einmal je Sekunde: Liegt zwischen Anker und Platz ein Mauerstück oder ein Tor, gilt stattdessen die letzte begehbare Stelle davor (V.ers, je Platz). Ohne Mauer im Glied gibt es V.ers nicht
function diesseits(w, V) {
  let E = null; const Q = [0, 0], zu = i => !!w.wk[i] || (w.nav.solid[i] === 2 && !!w.bld(w.occ[i])?.gate);
  if (T.DIESSEITS && mensch(w, V.pl) && !gefuehrt(w, V) && V.ph === 'steht' && !V.oben && begehbar(w, V.x, V.z, V.pl)) for (const id of V.ids) { // nur Fähnlein, die der Spieler selbst führt: Gegner und Hauptmann rechnen mit den alten Plätzen (tests/heer-zwiesel.mjs)
    const u = w.unit(id); if (!u || u.vb !== V.id || u.vs < 0 || E?.[u.vs]) continue; platz(V, u.vs, Q); const dx = Q[0] - V.x, dz = Q[1] - V.z, n = ceil(hyp(dx, dz) * 2); let gx = V.x, gz = V.z, ab = 0;
    for (let i = 1; i <= n; i++) { const px = V.x + dx * i / n, pz = V.z + dz * i / n; if (!w.inside(px, pz, 1) || zu(w.idx(px, pz))) { ab = 1; break; } if (begehbar(w, px, pz, V.pl)) { gx = px; gz = pz; } }
    if (ab) (E ||= {})[u.vs] = [gx, gz];
  }
  if (E) V.ers = E; else if (V.ers) V.ers = undefined;
}
function mitgehen(w, V, kontakt) { V.x = V.zx = V.mx; V.z = V.zz = V.mz; if (kontakt) phase(w, V, 'gedraenge', 1); else if (V.ph !== 'sammelt' && w.t - V.kt > T.LOESEN) phase(w, V, 'steht'); }
// Was steht uns gegenüber? Nächster Feind zum Anker, sein Verband, Zahl der Feinde in der Nähe, eigener Schwerpunkt
// V.err = 1, wenn man zu ihm hinkommt: Nahkämpfer nehmen den nächsten erreichbaren und laufen nicht gegen eine Mauer an
// Fliehende zählen nur für einen Verband, der nachsetzt. V.nah ist der nächste Feind überhaupt
function lage(w, V) {
  let mx = 0, mz = 0, k = 0, gx = 0, gz = 0, g = 0; for (const id of V.ids) { const u = w.unit(id); if (u && u.hp > 0 && u.vb === V.id) { gx += u.x; gz += u.z; g++; if (dabei(u)) { mx += u.x; mz += u.z; k++; } } } if (k * 2 < g) { mx = gx; mz = gz; k = g; } if (k) { V.mx = mx / k; V.mz = mz / k; }
  const ax = V.ph === 'flieht' ? V.mx : V.x, az = V.ph === 'flieht' ? V.mz : V.z, von = V.oben ? -1 : boden(w, V), hin = (x, z) => von >= 0 && begehbar(w, x, z, V.pl) && w.nav.reach(von, w.idx(x, z), V.pl); // wer flieht, schaut von dort, wo die Leute sind: Der Anker liegt schon am Sammelpunkt
  let best = null, bd = 1e9, nah = null, nd = 1e9, nf = 0, alle = 99; w.forNear(ax, az, T.SICHT, q => { if (!q.mil || !w.foe(V.pl, q.pl) || q.under || q.inside || UNITS[q.u]?.engine) return; const d = hyp(q.x - ax, q.z - az); if (d < alle) alle = d; if (!V.verf && q.vb && flieht(w, q)) return; if (d < T.MORAL.unterWeit) nf++; if (d < nd) { nd = d; nah = q; } if (d < bd && !q.up && hin(q.x, q.z)) { bd = d; best = q; } }, V.pl);
  V.nf = nf; V.nah = alle; const Z = V.zg ? gegner(w, V, V.zg) : null;
  // Vor einem Folgeauftrag und bei Schützen ohne Nachsetzen entfällt der
  // Marsch zum gefallenen Gegner. Andere sichtbare Gegner bleiben im Kampf.
  if (V.zg && !Z && targetGone(w, V.zg) &&
      (V.q.length || (V.g === 'schuetzen' && !V.verf && mensch(w, V.pl)))) {
    V.ziel = 0;
    V.ort = null;
    V.weg = null;
  }
  if (V.zg && (!Z || (Z.ph === 'flieht' && !V.verf))) V.zg = 0;
  if (V.zg && !Z.ids && UNITS[Z.u]?.engine) { const d = hyp(Z.x - ax, Z.z - az); V.nah = min(V.nah, d); if (d < nd) { nd = d; nah = Z; } if (d < bd && hin(Z.x, Z.z)) { bd = d; best = Z; } } // befohlenes Gerät
  if (V.zg) { const x = Z.mx ?? Z.x, z = Z.mz ?? Z.z; if (hin(x, z)) { V.err = 1; if (V.ziel) { V.zx = x; V.zz = z; } } else V.err = best ? 1 : 0; } else V.err = best ? 1 : 0; // der befohlene Gegner geht vor, das Ziel wandert mit ihm
  // Reiter gegen Reiter (REITER_VOR): Reiter des Spielers mit Angriffsbefehl und ohne befohlenes Ziel nehmen zuerst feindliche Reiter in Sicht an, dann Schützen, und meiden ungebundene frontale Spießwälle.
  if (T.REITER_VOR && nah && V.g === 'reiter' && !V.zg && !V.q.length && (V.bef === 'vor' || V.bef === 'sturm') && V.ph !== 'flieht' && V.ph !== 'gedraenge' && mensch(w, V.pl)) {
    let b = null, bs = 1e9, bd0 = 1e9; const weit = T.REITER_VOR.weit;
    w.forNear(ax, az, weit, q => {
      if (!q.mil || q.hp <= 0 || !w.foe(V.pl, q.pl) || q.up || q.under || q.inside || UNITS[q.u]?.engine || (q.vb && flieht(w, q))) return;
      const d = hyp(q.x - ax, q.z - az); if (d >= weit || !hin(q.x, q.z)) return;
      const Q = verbandVon(w, q), du = UNITS[q.u];
      const malus = du?.mount ? 0 : (Q?.g === 'schuetzen' || du?.rng) ? 6 : (Q && spitzen(Q) && !seite(Q, V.mx, V.mz) && Q.ph !== 'gedraenge') ? 60 : 14;
      const sc = d + malus;
      if (sc < bs) { bs = sc; b = q; bd0 = d; }
    }, V.pl);
    if (b) { best = b; bd = bd0; }
  }
  if (!nah) { V.fd = 99; V.geg = 0; V.st = V.ph === 'marsch' ? davor(w, V, V.zx, V.zz) : 0; return; } if (!best || V.rw > 0) { best = nah; bd = nd; } let G = verbandVon(w, best); V.fd = bd;
  if (V.ph === 'gedraenge' && V.geg && (!G || G.id !== V.geg)) { const B = verband(w, V.geg); if (B && B.ph !== 'flieht' && hyp(B.mx - V.mx, B.mz - V.mz) < T.RUHE.gegner) G = B; } // wer ringt, bleibt bei seinem Gegner, auch wenn von der Seite ein anderer näher kommt
  V.geg = G ? G.id : 0; const nahSturm = V.rw === 0 && (V.bef === 'vor' || V.bef === 'sturm');
  if (G && G.ph !== 'flieht' && (!V.err || hin(G.mx, G.mz))) { const [fx, fz] = nahSturm ? frontlinie(V, G) : [G.mx, G.mz]; V.fx = fx; V.fz = fz; } else { V.fx = best.x; V.fz = best.z; }
  if (V.zg && V.ph !== 'gedraenge') { const [fx, fz] = nahSturm && Z.ids ? frontlinie(V, Z) : [Z.mx ?? Z.x, Z.mz ?? Z.z]; V.fx = fx; V.fz = fz; V.geg = Z.ids ? Z.id : Z.vb || 0; }
  V.st = davor(w, V, V.fx, V.fz) || (V.ph === 'marsch' && davor(w, V, V.zx, V.zz, true) === 2 ? 2 : 0);
}
// Probe both legs of a short detour around fighting allies. Measure
// the whole mounted front against actual soldiers on either side.
function cavalryOpening(w, V) {
  const dx = V.zx - V.x, dz = V.zz - V.z, distance = hyp(dx, dz);
  if (distance < T.RUHE.dahinter) return;
  const sx = dx / distance, sz = dz / distance;
  const half = (V.We - 1) * V.ab / 2 + T.KOERPER.reiter;
  const depth = min(distance, 2 * T.RUHE.dahinter), reach = T.SICHT / 2;
  const troops = w.near(V.x, V.z, reach + depth + half).filter(u => u.mil && !u.up && !u.under && !u.inside && u.vb !== V.id);
  function open(x, z, ax, az, length) {
    for (const u of troops) {
      const a = u.x - x, b = u.z - z, ahead = a * ax + b * az;
      if (ahead > 0 && ahead < length && abs(a * az - b * ax) < half) return false;
    }
    for (const offset of [0, half, -half]) {
      const X = x + offset * az, Z = z - offset * ax;
      const endX = X + length * ax, endZ = Z + length * az;
      if (!begehbar(w, X, Z, V.pl) || !begehbar(w, endX, endZ, V.pl) ||
          !w.nav.clear(w.idx(X, Z), w.idx(endX, endZ), V.pl)) return false;
    }
    return true;
  }
  // Finish the turn before looking back at the melee. Recheck the lane
  // on every formation scan in case another group has entered it.
  if (V.opening) {
    const x = V.opening[0] - V.x, z = V.opening[1] - V.z, length = hyp(x, z);
    if (length > T.KOERPER.reiter && open(V.x, V.z, x / length, z / length, length)) return V.opening;
  }
  if (V.st !== 1 || V.zh < T.WARTEN.ab) return;
  if (open(V.x, V.z, sx, sz, depth)) return [V.x + sx * depth, V.z + sz * depth];
  // A small oblique approach can avoid clipping the end of a rank.
  for (let k = half; k <= reach; k += 0.5) for (const side of [-1, 1]) {
    const x = V.x + k * sz * side, z = V.z - k * sx * side;
    if (!open(x, z, sx, sz, depth)) continue;
    for (const shift of [0, -0.5, 0.5, -1, 1, -1.5, 1.5]) {
      const length = hyp(k, shift), ax = (k * sz * side + shift * sx) / length, az = (-k * sx * side + shift * sz) / length;
      if (open(V.x, V.z, ax, az, length + half)) return [x + shift * sx, z + shift * sz];
    }
  }
}

function blocksPath(group, other, sx, sz, length, moving) {
  const dx = other.mx - group.x, dz = other.mz - group.z, ahead = dx * sx + dz * sz;
  return ahead > 0.5 && ahead < length &&
    ahead < (moving ? T.RUHE.folgen : T.RUHE.dahinter) + glieder(other.n, other.We) * other.gl / 2 &&
    abs(dx * sz - dz * sx) < (other.We * other.ab + group.We * group.ab) * 0.3;
}
function onRoute(group, other, x, z) {
  const dx = x - group.x, dz = z - group.z, length = hyp(dx, dz) || 1;
  return blocksPath(group, other, dx / length, dz / length, length, true);
}
// Vorrücken ohne Gegner ist für das eigene Fußvolk noch ein Marsch zum Ort.
function freeMarch(w, V) {
  return (!w.mission || V.pl === 0) && V.g === 'fuss' && (V.bef === 'vor' || V.bef === 'halten') &&
    V.nah > T.SICHT && !V.zg && !V.oben && !V.q[0]?.b && w.t - max(V.kt, V.bs) > T.LOESEN;
}
// Vor dem anderen Fähnlein ausschwenken. Die halbe Diagonale lässt auch dem
// letzten Glied Platz zum Drehen. Halt oder Feindsicht brechen den Schwenk ab.
function passInFront(w, V, N, free) {
  if (V.reserveTurn || N.reserveTurn || V.nah <= T.SICHT || N.nah <= T.SICHT) return;
  const margin = hyp(V.We * V.ab, glieder(V.n, V.We) * V.gl) / 2;
  // Das letzte Glied der zweiten Fußkolonne schwenkt beim Angehen mit aus.
  const radius = free ? max(margin, hyp(N.We * N.ab, glieder(N.n, N.We) * N.gl) / 2) : margin;
  const space = radius + (N.We * N.ab + N.gl) / 2;
  // Schulter an Schulter erst gerade vor. Sind beide Bögen versperrt,
  // vor der eigenen Front ein Glied früher drehen, falls der Radius reicht.
  const close = hyp(V.x - N.x, V.z - N.z) < (V.We * V.ab + N.We * N.ab) / 2;
  const turns = free ? [[close ? V : N, space], [close ? N : V, space], [V, space - N.gl]] : [[N, space]];
  for (const [from, distance] of turns) {
    if (distance < radius) continue;
    const x = from.x + sin(N.yaw) * distance, z = from.z + cos(N.yaw) * distance;
    if (!begehbar(w, x, z, V.pl)) continue;
    const turn = w.idx(x, z);
    if (w.nav.clear(w.idx(V.x, V.z), turn, V.pl) && w.nav.clear(turn, w.idx(V.zx, V.zz), V.pl)) {
      V.reserveTurn = { x, z, margin };
      return;
    }
  }
}
// Ist auf dem Weg nach (gx, gz) ein eigenes Fähnlein dicht voraus? 1 = es ringt schon, 2 = es marschiert in dieselbe Richtung, 0 = nein. Dann bleibt der Verband dahinter, statt hindurchzulaufen
function davor(w, V, gx, gz, sector = false) {
  // Bei Feindsicht sofort abbrechen, auch wenn der Verband vor ziehen() warten muss.
  if (V.reserveTurn && V.nah <= T.SICHT) V.reserveTurn = undefined;
  if (!V.fest && V.reserveTurn && !V.reserveTurn.inward) {
    gx = V.reserveTurn.x; gz = V.reserveTurn.z;
  }
  if (V.ph !== 'marsch' && V.ph !== 'steht') return 0; const l = hyp(gx - V.x, gz - V.z) || 1, sx = (gx - V.x) / l, sz = (gz - V.z) / l;
  for (const N of w.vb) {
    const moving = N.ph === 'marsch' && sin(N.yaw) * sin(V.yaw) + cos(N.yaw) * cos(V.yaw) > 0.5;
    if (N === V || (N.ph !== 'gedraenge' && N.ph !== 'anlauf' && !moving) || N.oben || !w.friend(N.pl, V.pl)) continue;
    if (V.disengage && N.disengage) continue; // zwei, die sich zugleich lösen, warten nicht aufeinander
    if (!blocksPath(V, N, sx, sz, l, moving) || (moving && vortritt(w, V, N))) continue;
    if (moving && V.ph === 'marsch') {
      // Only yield on the route to a firing sector. The closer company
      // still needs a clear approach to the visible enemy.
      const support = sector && N.st === 2 && V.pl === 1 && N.pl === V.pl && w.mission?.battlefield === 'plain' &&
        V.g === 'schuetzen' && N.g === V.g && V.bef === 'vor' && N.bef === V.bef &&
        V.ziel && N.ziel && !V.zg && !N.zg && V.err && N.err && V.geg === N.geg &&
        N.fd < T.SICHT && (V.fd < N.fd || V.fd === N.fd && V.id < N.id) && stark(V);
      const fixed = V.fest && N.fest && V.id < N.id && mensch(w, V.pl);
      if ((fixed || support) && onRoute(N, V, N.zx, N.zz)) continue;
      if (support && onRoute(N, V, N.fx, N.fz)) continue;
      // Warten beide vor dem Schwenk, hat die kleinere Nummer Vorrang.
      // Nur den Marschweg prüfen. Der Blick zum Feind begründet keinen Platztausch.
      if (V.st === 2 && N.st === 2 && V.id < N.id && V.pl === N.pl && (sector || V.fd > T.SICHT) &&
          V.ziel && N.ziel && !V.fest && !N.fest &&
          mensch(w, V.pl) && (V.pl === 0 || !isField(w)) && !V.hin && !N.hin &&
          !V.disengage && !N.disengage && min(V.nah, N.nah) > T.WEICHEN.nah &&
          !schmal(V) && !schmal(N) && onRoute(N, V, N.zx, N.zz)) {
        const march = V.bef === 'halten' && N.bef === 'halten';
        const free = freeMarch(w, V) && freeMarch(w, N);
        if (march || free) {
          passInFront(w, V, N, free);
          if (march || V.reserveTurn) continue; // Vorrücken nur mit freiem Schwenk.
        }
      }
      if (V.st > 0 && V.stT && w.t - V.stT > 40) continue;
      if (moving && N.st === 2 && V.id < N.id && onRoute(N, V, N.zx, N.zz)) continue;
    }
    return moving ? 2 : 1;
  }
  return 0;
}
// Zusammenhalt 0 bis 1: gemessen am 65%-Kerntrupp (ohne kletternde/blockierte Ausreißer), damit 1–3 Nachzügler das Fähnlein nicht abbremsen
function zusammenhalt(w, V, L) {
  if (V.ph === 'flieht') { V.zh = 0; return; }
  const P = [0, 0], D = [];
  for (const u of L) if (dabei(u) && !u.cl && !u.lk && !u.trb) { GL.platzAuf(V, u, P) || platz(V, u.vs, P); D.push(hyp(u.x - P[0], u.z - P[1])); }
  if (V.oben) return;
  const k = D.length, O = T.ORDNUNG; let z = 0;
  if (k && k * 2 >= L.length) { D.sort((a, b) => a - b); const kern = max(1, ceil(k * 0.65)); let e = 0; for (let i = 0; i < kern; i++) e += D[i]; z = clamp(1 - (e / kern - O.frei) / O.weit, 0, 1) * (V.fu ? 1 : O.fuehrerlos); }
  V.zh += (z - V.zh) * O.traege;
}
// Sammelplatz, auf dem nicht schon ein anderes eigenes Fähnlein steht: vom gewünschten Ort so weit in Richtung (rx, rz) weiter, bis Platz ist
function sammelplatz(w, V, x, z, rx, rz) {
  const s = sin(V.yaw), c = cos(V.yaw), b = V.We * V.ab, t = glieder(V.n, V.We) * V.gl, voll = (x, z) => { const mx = x - s * t / 2, mz = z - c * t / 2; for (const N of w.vb) { if (N === V || N.oben || !w.friend(N.pl, V.pl)) continue; const q = N.ph === 'weicht' || (N.ph === 'marsch' && N.ziel) ? [N.zx, N.zz] : [N.x, N.z], tN = glieder(N.n, N.We) * N.gl, dx = q[0] - sin(N.yaw) * tN / 2 - mx, dz = q[1] - cos(N.yaw) * tN / 2 - mz; if (abs(dx * c - dz * s) < (b + N.We * N.ab) / 2 && abs(dx * s + dz * c) < (t + tN) / 2 + 0.4) return true; } return false; };
  for (let k = 0; k <= T.WEICHEN.suche; k++) { const X = x + rx * k * 1.5, Z = z + rz * k * 1.5; if (!begehbar(w, X, Z, V.pl)) break; if (!voll(X, Z)) return [X, Z]; } return [x, z];
}
// Ein Platz hinter der Linie, den der Verband rückwärts erreicht: geradeaus, sonst schräg, sonst näher. Geht nichts, der eigene
function zurueck(w, V) {
  const a = boden(w, V); if (a >= 0) for (const k of [1, 0.6, 0.35]) for (const b of [0, 0.5, -0.5, 1, -1]) { const s = -sin(V.yaw + b), c = -cos(V.yaw + b), x = clamp(V.x + s * T.WEICHEN.weit * k, 1, w.N - 2), z = clamp(V.z + c * T.WEICHEN.weit * k, 1, w.N - 2); if (begehbar(w, x, z, V.pl) && w.nav.clear(a, w.idx(x, z), V.pl)) return sammelplatz(w, V, x, z, s, c); } return [V.x, V.z];
}
// Fleeing straight away from one company can send riders through another.
// Check for a clear exit to either side, trying the home side first.
function flightTarget(w, group, distance) {
  const { mx, mz, pl } = group;
  const dx = group.fd >= 99 ? -sin(group.yaw) : mx - group.fx;
  const dz = group.fd >= 99 ? -cos(group.yaw) : mz - group.fz;
  const len = hyp(dx, dz) || 1;
  const direct = [clamp(mx + dx / len * distance, 2, w.N - 3), clamp(mz + dz / len * distance, 2, w.N - 3)];
  if (group.g !== 'reiter' || !isField(w) || group.fd >= T.FLUCHT.sicher) return direct;
  const enemies = w.near(mx, mz, T.FLUCHT.sicher, pl).filter(u => u.mil && w.foe(pl, u.pl) &&
    !u.up && !u.under && !u.inside && !flieht(w, u) && !UNITS[u.u]?.engine);
  // Ignore contact inside the company. Look for a rank across the exit.
  const clearance = 2 * group.ab;
  function blockers(s, c) {
    let count = 0;
    for (const u of enemies) {
      const x = u.x - mx, z = u.z - mz;
      if (x * s + z * c > clearance && abs(x * c - z * s) < clearance) count++;
    }
    return count;
  }
  if (blockers(dx / len, dz / len) < 4) return direct;
  const home = w.pl[pl], yaw = atan2(dx, dz), start = w.idx(mx, mz);
  const side = (home.sx - mx) * dz - (home.sz - mz) * dx > 0 ? 1 : -1;
  for (const turn of [side, -side, 2 * side, -2 * side]) {
    const s = sin(yaw + turn * PI / 4), c = cos(yaw + turn * PI / 4);
    const x = mx + s * distance, z = mz + c * distance;
    if (blockers(s, c) === 0 && w.inside(x, z, 2) && w.nav.clear(start, w.idx(x, z), pl)) return [x, z];
  }
  return direct;
}
// Das Urteil der Moral in einen Abschnitt übersetzen
function urteil(w, V, was) {
  if (!was) return; V.sch = V.dr = 0; if (V.letzt && (was === 'weicht' || was === 'flieht')) V.letzt[3] = 1; if (was === 'steht') V.heim = null; else if ((was === 'weicht' || was === 'flieht') && V.bef === 'halten' && V.ziel) V.heim = [V.zx, V.zz];
  if (was === 'weicht') { const r = anschluss.rueckhalt?.(w, V, 'weicht') || zurueck(w, V); if (hyp(r[0] - V.x, r[1] - V.z) < 0.5) return; /* kein Platz mehr dahinter: Sie stellen sich */ rufen(w, V, 1); V.zx = r[0]; V.zz = r[1]; V.ziel = 0; V.zg = 0; V.weg = null; if (V.bef === 'zurueck') V.bef = 'halten'; phase(w, V, 'weicht', 1); }
  else if (was === 'flieht' || was === 'weiter') {
    let p = anschluss.rueckhalt?.(w, V, was) || flightTarget(w, V, was === 'flieht' ? T.FLUCHT.weit : T.FLUCHT.weiter + hyp(V.sx - V.mx, V.sz - V.mz)); const i = w.nav.nearest(p[0], p[1], V.pl, w.idx(V.mx, V.mz), 14); if (i >= 0) p = [i % w.N + 0.5, floor(i / w.N) + 0.5]; else if (was === 'weiter') return; { const dx = p[0] - V.mx, dz = p[1] - V.mz, l = hyp(dx, dz) || 1; p = sammelplatz(w, V, p[0], p[1], dx / l, dz / l); }
    V.sx = V.x = V.zx = p[0]; V.sz = V.z = V.zz = p[1]; if (V.fd < 99) V.yaw = atan2(V.fx - p[0], V.fz - p[1]); V.weg = null; if (was === 'flieht') { rufen(w, V, 1); V.zg = 0; V.bef = 'halten'; V.ziel = 0; V.q = []; V.neu = 2; phase(w, V, 'flieht', 1); MO.panik(w, V); }
  } else if (was === 'sammelt') { V.neu = 2; phase(w, V, 'sammelt', 1); } else if (was === 'steht') phase(w, V, 'steht', 1);
}
// A unit temporarily inside a building still exists. Orders may also target a whole group.
function targetGone(w, id) {
  const u = w.unit(id);
  return u ? u.hp <= 0 || u.rm : !verband(w, id);
}

function formingLine(w, V, order) {
  order.arrived ??= w.t;
  if (w.t - order.arrived >= T.ANLAUF.geduld || w.t - V.kt <= T.LOESEN) return false;
  if (order.checked === w.t) return true;
  if (w.vb.some(other => other !== V && other.pl === V.pl &&
    other.ph === 'marsch' && other.ziel && w.t - other.kt > T.LOESEN &&
    other.q.some(o => o.assembly === order.assembly))) return true;
  if (!order.gather) return false;

  // Anchors have arrived. Give moving stragglers at most one traffic timeout
  // on open ground, and release the entire line on contact or a changed order.
  const line = w.vb.filter(v => v.pl === V.pl && v.q[0]?.assembly === order.assembly);
  if (line.length !== order.gather || w.t - max(...line.map(v => v.pt)) >= T.STAU) return false;
  const slot = [];
  let closing = false;
  for (const v of line) {
    if (v.ph !== 'steht' || v.ziel || v.q.length !== 1 || v.q[0].linePoint || schmal(v) ||
        v.nah <= T.SICHT || w.t - max(v.kt, v.bs) <= T.LOESEN) return false;
    for (const id of v.ids) {
      const u = w.unit(id);
      if (!u || u.hp <= 0 || u.rm || u.vb !== v.id || !dabei(u) || u.tg) return false;
      const [x, z] = platz(v, u.vs, slot);
      if (!begehbar(w, x, z, v.pl)) return false;
      if (hyp(x - u.x, z - u.z) <= 1) continue;
      if (w.t - u.vt > T.VORLASSEN || !w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), v.pl)) return false;
      if (w.t - u.vt <= 2) closing = true;
    }
  }
  // Every company sees the same soldier positions during this tick.
  if (closing) for (const v of line) v.q[0].checked = w.t;
  return closing;
}

function weiter(w, V) {
  if (V.q.length && attackingBuilding(w, V)) return;
  if (V.q.length && pendingAdvance(w, V) && offen(w, V, V.zx, V.zz)) {
    phase(w, V, 'marsch', 1);
    return;
  }
  while (V.q[0]?.tg && targetGone(w, V.q[0].tg)) V.q.shift();
  if (V.q[0]?.assembly && formingLine(w, V, V.q[0])) return;
  const o = V.q.shift();
  if (!o) return;
  if (!o.b) return setz(w, V, o);
  const b = w.bld(o.b);
  if (b && w.foe(V.pl, b.pl)) {
    // The handoff to individual attackers replaces the company queue.
    const tail = V.q;
    w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), o: 'att', b: o.b });
    if (V.q !== tail && mensch(w, V.pl)) V.q.push(...tail);
  }
}
// Nächster Punkt des Ankers auf dem Weg nach (gx, gz) → [x, z, 1 = nur ein Knoten unterwegs], undefined = die Wegsuche ist noch nicht dran, null = kein Weg, 0 = nur über Leiter und Mauer, das kann kein ganzer Verband
function schritt(w, V, gx, gz) {
  const N = w.N, a = boden(w, V), b = w.idx(gx, gz); if (a < 0) return null; if (a !== w.idx(V.x, V.z)) { V.x = a % N + 0.5; V.z = floor(a / N) + 0.5; V.weg = null; } // der Anker lag in Haus oder Mauer
  // A shallow change of terrain at a wood's edge should not send each
  // rank round a different side. The same corner and obstacle tests apply.
  const together = V.mit && V.fest && V.bef === 'halten';
  if (a === b || w.nav.clear(a, b, V.pl, together ? 0.2 : undefined)) { V.weg = null; return [gx, gz]; }
  if (!V.weg || V.wg !== b) { const p = w.nav.find(a, b, V.pl); if (p === undefined) return undefined; if (!p || p.some(n => n >= w.nav.S)) { V.weg = null; return p ? 0 : null; } V.weg = p; V.wi = 0; V.wg = b; }
  while (V.wi < V.weg.length - 1 && hyp(V.weg[V.wi] % N + 0.5 - V.x, floor(V.weg[V.wi] / N) + 0.5 - V.z) < 0.6) V.wi++; const m = V.weg[V.wi]; return m !== undefined && V.wi < V.weg.length - 1 ? [m % N + 0.5, floor(m / N) + 0.5, 1] : [gx, gz];
}
// Kein Weg mehr, etwa weil ein Tor zuging: Ein Angriff mit Ort geht nach altem Muster gegen Mauer und Tor weiter (einzeln), alles andere bleibt stehen
function versperrt(w, V) {
  const { bef, ziel, zx, zz } = V, z = ziel && w.nav.nearest(zx, zz, V.pl, boden(w, V), 4); V.ziel = 0; V.zx = V.x; V.zz = V.z; phase(w, V, 'steht', 1);
  if (ziel && mensch(w, V.pl) && belagern(w, [V], zx, zz)) return;
  if (ziel && (bef === 'vor' || bef === 'sturm') && (z < 0 || hyp(z % w.N + 0.5 - zx, floor(z / w.N) + 0.5 - zz) > T.VERSPERRT)) w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), o: 'amove', x: zx, z: zz });
}
// Der Weg führt über Leitern oder den Wehrgang: Die Leute steigen einzeln hinüber und sammeln sich drüben wieder im Glied
function hinueber(w, V, x, z) { const o = V.bef === 'halten' ? 'move' : 'amove'; if (V.ph === 'marsch' || V.ph === 'anlauf') { V.ziel = 0; V.zx = V.x; V.zz = V.z; phase(w, V, 'steht', 1); } w.cmd({ t: 'order', pl: V.pl, ids: V.ids.slice(), o, x, z }); }
// Der Verband hat einen Weg, nicht jeder Mann: Anker geradeaus, sonst entlang eines Knotenpfads. Die Front schwenkt höchstens so schnell, wie der Flügelmann laufen kann
function ziehen(w, V, gx, gz, sp, jagd, rate) {
  if (!jagd && GL.zieht(w, V, sp)) { if (V.ph === 'steht') weiter(w, V); return; } // js/sim/glied.js
  if (V.reserveTurn && (schmal(V) || (V.bef !== 'halten' && !freeMarch(w, V)))) V.reserveTurn = undefined;
  const turn = V.reserveTurn;
  if (turn && !turn.inward && hyp(turn.x - V.x, turn.z - V.z) < 0.6) turn.inward = true;
  const outside = turn && !turn.inward;
  const p = outside ? schritt(w, V, turn.x, turn.z) : schritt(w, V, gx, gz);
  if (p === undefined) return; if (!p) return jagd && ablassen(w, V) ? undefined : p === 0 ? hinueber(w, V, gx, gz) : versperrt(w, V); const [tx, tz, unterwegs = outside] = p;
  const dx = tx - V.x, dz = tz - V.z, l = hyp(dx, dz), halt = unterwegs ? 0 : jagd ? 0.6 : 0.05; if (!unterwegs && l <= halt + 1e-6) { if (!jagd && abs(drehen(V, V.zyaw, rate)) < 0.05) { V.x = V.zx; V.z = V.zz; V.yaw = V.zyaw; V.ziel = 0; phase(w, V, 'steht', 1); weiter(w, V); } return; }
  // Keep the front facing the enemy while breaking contact. A turn in place
  // would expose the rear ranks before the formation has taken a step.
  const back = V.disengage && V.nah <= T.WEICHEN.nah;
  // Let the rear ranks finish their wheel before the anchor reaches the line.
  const wheel = turn?.inward ? 2 * turn.margin : 0;
  const fern = jagd || hyp(gx - V.x, gz - V.z) > T.SCHWENK.nah + wheel;
  if (fern && !back && !(jagd && V.g === 'reiter')) kehrt(w, V, atan2(dx, dz)); // Reiter am Feind reiten den Bogen, sonst verlören sie den Anritt
  const dw = back ? 0 : drehen(V, fern ? atan2(dx, dz) : V.zyaw, rate);
  const pace = back ? (absetzen(w, V) === 2 ? absatz(w, V).tempo : T.WEICHEN.tempo) / T.MARSCH : fern && abs(dw) > T.SCHWENK.schief * GRAD ? T.SCHWENK.langsam : 1;
  const fu = V.fu ? w.unit(V.fu) : null;
  const hang = !V.oben ? hangTempo(w, V.x, V.z, gx - V.x, gz - V.z, fu ? UNITS[fu.u] : null) : 1;
  const mv = min(l - halt, sp * pace * hang);
  const x = V.x + dx / (l || 1) * mv, z = V.z + dz / (l || 1) * mv;
  // A turn within 0.6 tiles can clip a blocked corner. Finish that short leg first.
  if (V.weg && V.wi > 0 && !begehbar(w, x, z, V.pl)) {
    // A gate may have closed since the path was computed. Replan from here.
    if (!w.nav.pass(V.weg[V.wi], V.pl)) { V.weg = null; return; }
    const prev = V.weg[V.wi - 1], ax = prev % w.N + 0.5 - V.x, az = floor(prev / w.N) + 0.5 - V.z;
    const distance = hyp(ax, az);
    if (distance > 0 && distance < 1 && w.nav.pass(prev, V.pl)) {
      const step = min(1, mv / distance);
      V.x += ax * step; V.z += az * step; return;
    }
  }
  V.x = x; V.z = z;
}

// ---------- Das Ringen der Verbände ----------
const schwenkt = (w, V) => V.zu && V.ph === 'gedraenge' && V.g === 'fuss' && V.fest && V.ziel && V.bef === 'halten' && mensch(w, V.pl);
// Vorschau und Befehl prüfen denselben Beginn, ohne das laufende Ziel zu ändern.
export function kannSchwenken(w, V, x, z, yaw) {
  if (V.ph !== 'gedraenge' || V.g !== 'fuss' || !mensch(w, V.pl) || !schwenkFrei(w, V, x, z, yaw)) return false;
  const winkel = abs(wink(yaw - V.yaw));
  return winkel <= T.FEST.winkel * GRAD && winkel * (V.We - 1) * V.ab / 2 > T.RUHE.stand;
}
function schwenkFrei(w, V, x = V.zx, z = V.zz, yaw = V.zyaw) {
  const G = verband(w, V.geg);
  return G?.g === 'fuss' && G.ph === 'gedraenge' && !G.oben && !V.oben && !schmal(V) && V.We > 1 &&
    w.t - V.kt < T.KONTAKT && hyp(x - V.x, z - V.z) <= T.DRUCK.halten &&
    abs(wink(atan2(G.mx - V.mx, G.mz - V.mz) - yaw)) <= T.FEST.winkel * GRAD;
}
// Der Schutz folgt der wirklichen Vorderreihe. Die äußeren Rotten haben den
// längeren Weg und zählen für die Richtung entsprechend stärker.
function schwenken(w, V, rate) {
  if (!schwenkFrei(w, V)) { V.zu = 0; return; }
  let x = 0, z = 0, schritt = false;
  for (const id of V.ids) {
    const u = w.unit(id);
    if (!u || u.vs >= V.We) continue;
    if (!dabei(u)) return;
    if (u.run > 0) schritt = true;
    const k = u.vs - (V.We - 1) / 2;
    x += k * (u.x - V.x);
    z += k * (u.z - V.z);
  }
  if (!schritt || (!x && !z)) return;
  const ist = wink(atan2(z, -x) - V.yaw), soll = wink(V.zyaw - V.yaw);
  if (ist * soll > 0) drehen(V, V.zyaw, min(rate, abs(ist)));
}
// Kraft im Schieben: Tiefe, Ordnung, Atem, Masse, Dichte
const kraft = V => (1 + T.DRUCK.jeGlied * (min(T.DRUCK.glieder, V.n / max(1, V.We)) - 1)) * (0.5 + 0.5 * V.zh) * MO.atem(V) * V.masse * (V.dicht ? T.DRUCK.dicht : T.DRUCK.locker);
// Einmal je Sekunde im Gedränge: Ablösung, die Reihe rückt der Front nach, der Stärkere sammelt Druck. Reicht er, geht es mit einem Schub nach vorn, die anderen weichen einen Schritt. So bewegt sich die Linie in Stößen und nicht in Trippelschritten
function ringen(w, V, L, rate) {
  abloesen(w, V, L);
  const G = verband(w, V.geg), s = sin(V.yaw), c = cos(V.yaw);
  if (!schwenkt(w, V) && G && G.ph !== 'flieht') {
    const d = atan2(G.mx - V.mx, G.mz - V.mz);
    if (abs(wink(d - V.yaw)) > T.RUHE.ringen * GRAD) drehen(V, d, rate * 2.5);
  }
  if (!V.sch) { let e = 0, k = 0; for (const u of L) if (u.vs < V.We && u.tg && u.cd > 0 && dabei(u)) { platz(V, u.vs, P); e += (u.x - P[0]) * s + (u.z - P[1]) * c; k++; } if (k > 1 && k * 3 >= V.We && abs(e / k) > T.DRUCK.nach) V.sch = clamp(e / k, -T.DRUCK.schub, T.DRUCK.schub); }
  if (!V.sch && G && !G.oben && V.nah > T.DRUCK.loch && w.t - V.kt > T.KONTAKT / 2) { V.sch = min(T.DRUCK.schub, V.nah - 1); return; } // zwischen den ersten Gliedern klafft ein Loch, und niemand schlägt: aufschließen
  if (!G || G.ph !== 'gedraenge' || G.oben || (G.geg === V.id && G.id < V.id) || s * sin(G.yaw) + c * cos(G.yaw) > -0.3) return; // Paare rechnen einmal, und nur Front gegen Front
  const H = T.HOEHE, dy = w.hAt(V.x, V.z) - w.hAt(G.x, G.z);
  let aF, bF;
  if (!V.oben && !G.oben) {
    aF = dy > H.druckAb ? min(H.druckMax, 1.08 + (dy - H.druckAb) * H.druckJeMeter) : 1;
    bF = -dy > H.druckAb ? min(H.druckMax, 1.08 + (-dy - H.druckAb) * H.druckJeMeter) : 1;
    if (dy < -0.7) V.mue = min(100, V.mue + 0.18);
    else if (dy > 0.7) G.mue = min(100, G.mue + 0.18);
  } else {
    aF = dy > H.ab ? H.oben : 1;
    bF = dy < -H.ab ? H.oben : 1;
  }
  const a = kraft(V) * aF, b = kraft(G) * bF; V.dr += clamp((a - b) / (a + b), -0.5, 0.5) * 2 * T.DRUCK.tempo; if (abs(V.dr) < T.DRUCK.schub) return;
  const [A, B] = V.dr > 0 ? [V, G] : [G, V]; A.sch = T.DRUCK.schub; if (A.bef === 'halten' && (A.x - A.zx) * sin(A.yaw) + (A.z - A.zz) * cos(A.yaw) > T.DRUCK.halten) A.sch = 0; B.sch = -T.DRUCK.schub; V.dr = 0; MO.drueckt(B, T.DRUCK.moral * T.DRUCK.schub); if (A.sch > 0) sag(w, A, 'schub', { geg: B.id, x: (A.x + B.x) / 2, z: (A.z + B.z) / 2 });
}
function schieben(w, V) { if (!V.sch) return; if (V.sch > 0 && V.bef === 'halten' && (V.x - V.zx) * sin(V.yaw) + (V.z - V.zz) * cos(V.yaw) > T.DRUCK.halten) { V.sch = 0; return; } const m = T.DRUCK.gang / 10, k = clamp(V.sch, -m, m), x = V.x + sin(V.yaw) * k, z = V.z + cos(V.yaw) * k; V.sch = abs(V.sch) <= m ? 0 : V.sch - k; if (begehbar(w, x, z, V.pl)) { V.x = x; V.z = z; } else V.sch = 0; }
// Wer vorn schwer getroffen ist, tauscht mit dem Frischesten seiner Rotte: Tiefe ist Ausdauer. In Tor und Gasse kommt keiner am anderen vorbei: Dort steht der Vorderste, bis er fällt
function abloesen(w, V, L) {
  if (w.t < V.abT || (schmal(V) && !T.ABLOESEN.eng)) return; const W = V.We, A = T.ABLOESEN; let a = null, b = null;
  for (const u of L) if (u.vs < W && u.hp < u.mhp * A.wund && !u.bt && dabei(u) && (!a || u.hp / u.mhp < a.hp / a.mhp)) { let r = null; for (const q of L) if (q.vs >= W && q.vs % W === u.vs % W && q.id !== V.ba && dabei(q) && q.hp > q.mhp * A.frisch && (!r || q.hp / q.mhp > r.hp / r.mhp)) r = q; if (r) { a = u; b = r; } }
  if (!a) return; const s = b.vs; b.vs = a.vs; a.vs = s; a.tg = 0; a.vf = b.vf = 0; V.abT = w.t + A.alle;
}
// A partial selection keeps its own attack target and the company's fire mode.
function detachedTarget(w, V, u) {
  if (u.o?.k !== 'att' || u.o.id !== u.tg || u.up || u.lk || u.crew || u.cl) return null;
  return orderedSoldier(w, V, u.tg);
}
// Salve: Haben von denen, die ein Ziel sehen, genug geladen, schießen alle zugleich. Danach wird geladen, bis es wieder reicht
function salve(w, V, detached) {
  if (w.t <= V.sa + T.FEUER.salvePause) return;
  const distant = V.nah > V.rw + T.FEUER.salveWeit;
  if (distant && !detached) return;
  const focus = ersatz(w, V) ? null : orderedSoldier(w, V, V.zg);
  let n = 0, k = 0;
  for (const id of V.ids) {
    const u = w.unit(id);
    if (!u || u.hp <= 0 || !UNITS[u.u].rng || !u.tg) continue;
    const direct = u.o && detachedTarget(w, V, u);
    if (!direct && (u.o || distant || w.t - u.vt > 2)) continue;
    // A field target may have moved behind cover since the last aiming tick.
    const target = direct || focus || orderedSoldier(w, V, u.tg);
    const d = target && werte(u);
    if (target) {
      if (u.tg !== target.id || (!direct && !dabei(u))) continue;
      const distance = hyp(u.x - target.x, u.z - target.z);
      if (distance <= reachOf(d) || distance > rangeOf(w, u, d, target) || !zielfrei(w, u, target) || verdeckt(w, u, target)) continue;
    }
    n++;
    if (u.cd <= 0 && (!target || !aimDelay(w, u, d))) k++;
  }
  if (k > 1 && k >= n * T.FEUER.salve) { V.sa = w.t + T.FEUER.salveTakte; V.sN = 0; w.emit('verband', { id: V.id, pl: V.pl, was: 'salve', x: V.mx, z: V.mz, n: k, geg: V.geg }); }
}

// ---------- Der Mann im Glied (Haken in tickUnit, nur ohne eigenen Befehl) ----------
// true = der Verband hat den Mann in diesem Takt geführt. false = der alte Code übernimmt (guard)
const P = [0, 0], LAUF = new Set(['walk', 'run', 'ride', 'charge']), F = { best: null, nah: null, neben: 0 };
export function imGlied(w, u, d) {
  if (u.vo) { u.o = u.vo; u.vo = null; bleibt(u); if (anschluss.notwehr?.(w, u, d)) return true; if (u.anim !== 'idle' && (LAUF.has(u.anim) || w.t - u.at > 9)) setAnim(w, u, 'idle'); return true; }
  const V = verband(w, u.vb); if (!V) { u.vb = 0; u.vs = -1; return false; } const hoch = u.up || u.lk || u.cl; if (hoch && anschluss.oben?.(w, V, u, d)) return true; if (hoch && (u.hu || V.oben)) return false; // Wehrgang, Treppe, Leiter: Sache von js/sim/enge.js. Wer oben seinen Posten hat, bleibt oben
  const dreht = schwenkt(w, V);
  platz(V, u.vs, P, dreht ? V.zyaw : V.yaw); if (V.hinein && !hoch) { P[0] = u.x; P[1] = u.z; } else if (V.eil && !V.ank && !hoch && vorausgelaufen(w, V, u, P)) { /* wartet am Ziel */ } else if (V.ers?.[u.vs]) { P[0] = V.ers[u.vs][0]; P[1] = V.ers[u.vs][1]; } // über die Mauer geschickt und angekommen: hier warten, bis der Anker nachkommt. Platz jenseits der Mauer: die Stelle davor
  if (V.ank && !hoch) AN.ziel(V, u, P);
  if (V.zug && !hoch) GL.platzAuf(V, u, P);
  const x = clamp(P[0], 1, w.N - 2), z = clamp(P[1], 1, w.N - 2); u.hx = x; u.hz = z; u.hu = 0; // der Platz im Glied ist die Heimat für den alten Code
  if (hoch) { goNode(w, u, d, w.idx(x, z), true); return true; } // der Verband ist unten: herunter und zum Platz
  if (V.ph === 'flieht') { flucht(w, V, u, d, x, z); return true; }
  if ((d.rng && schuetze(w, V, u, d, x, z)) || kampf(w, V, u, d, x, z, dreht)) return true;
  if (dreht) {
    // Erst trifft die Waffe. Dann ein kurzer Schritt ohne Umweg durch
    // Nachbarreihen oder eine Mauer, auch wenn der Sollplatz dahinter liegt.
    if (u.bt) return true;
    u.path = null;
    if (hyp(x - u.x, z - u.z) <= T.RUHE.stand ||
        geh(w, V, u, d, x, z, T.DRUCK.gang * MO.atem(V), 0, 0, true) <= 0) halt(w, V, u, d);
    return true;
  }
  if (V.zug && GL.geht(w, V, u, d)) return true;
  if (V.ank && AN.steht(w, V, u, d, x, z)) return true;
  antreten(w, V, u, d, x, z); return true;
}
export const bremse = (w, x, z, u) => { const i = w.idx(x, z), t = w.map.ter[i], s = w._sn ? w.schutt[i] : 0; return (t === TER.SHALLOW ? 0.55 : t === TER.MARSH ? (u && istMoorFlott(w, u) ? 0.82 : 0.62) : 1) * (s > 15 ? max(0.5, 1 - s / 230) : 1); }; // wie step() in move.js
// Wer steht im Weg, wenn der Mann nach (x, z) tritt? 2 ein Feind (niemand läuft durch einen Gegner), 1 ein eigener, 0 niemand. Es zählt nur, wem der Schritt noch näher käme
let IM = null; // wer von den Eigenen zuletzt im Weg stand
export function imWeg(w, u, d, x, z) {
  IM = null;  const K = d.mount ? T.KOERPER.reiter : T.KOERPER.fuss, E = K * T.KOERPER.eigene, g = w.gs, W = w.gw, a = max(0, (x - K) / g | 0), b = min(W - 1, (x + K) / g | 0), c = max(0, (z - K) / g | 0), e = min(W - 1, (z + K) / g | 0); let r = 0;
  for (let j = c; j <= e; j++) for (let i = a; i <= b; i++) for (const q of w.grid[j * W + i]) { const dx = q.x - x, dz = q.z - z, m = dx * dx + dz * dz; if (m >= K * K || !q.mil || q === u || q.hp <= 0 || q.up !== u.up || q.under || m >= (q.x - u.x) ** 2 + (q.z - u.z) ** 2) continue; if (w.foe(u.pl, q.pl)) return 2; if (m < E * E) { r = 1; IM = q; } } return r;
}
const wende = (u, yaw, k) => { u.yaw = wink(u.yaw + clamp(wink(yaw - u.yaw), -k, k)); };
// Gangart mit Spiel zwischen den Schwellen, sonst flackern Gehen und Laufen
const gang = (w, V, u, d, v) => setAnim(w, u, d.mount ? (V.ph === 'anlauf' || V.ph === 'flieht' ? 'charge' : 'ride') : v > (u.anim === 'run' ? T.RUHE.gehen : T.RUHE.laufen) ? 'run' : 'walk');
// Beim Weichen und Lösen endet der Anritt. Auch ein kurzer Marsch kann
// rückwärts gehen, ohne dass der Verband seine Front dreht.
function laufstrecke(V, u, d, dx, dz, weg = hyp(dx, dz), w = null) {
  if (d.mount && w && !d.lightMount) { const ter = w.map.ter[w.idx(u.x, u.z)]; if (ter === TER.SHALLOW || ter === TER.MARSH) { u.run = 0; return; } }
  if (d.mount && (V.ph === 'weicht' || V.disengage ||
      V.ph === 'marsch' && V.bef === 'halten' && dx * sin(V.yaw) + dz * cos(V.yaw) < 0)) u.run = 0;
  else {
    let mult = 1;
    if (d.mount && w && !u.up) {
      const H = T.HOEHE, grad = hangGrad(w, u.x, u.z, dx, dz);
      if (!d.lightMount && grad > H.anrittBergaufAb) mult = 0.65;
      else if (grad < -0.10 && u.run > RITT.galopp) mult = 1.22;
    }
    u.run += weg * mult;
  }
}
// Wer sich im Marsch erst umdreht, geht dabei langsam an, statt mit vollem Tempo rückwärts oder seitwärts zu gleiten. Es zählt nur, wer in Marschrichtung seines Fähnleins geht: Seitschritte im Glied und das Weichen mit dem Gesicht zum Feind bleiben, wie sie sind
function antritt(V, u, dx, dz, l) {
  if (!T.ANTRITT || V.bef !== 'halten' || V.g === 'reiter' || V.ph !== 'marsch' || (dx * sin(V.yaw) + dz * cos(V.yaw)) / l < 0.5) return 1; const c = (dx * sin(u.yaw) + dz * cos(u.yaw)) / l; return c > T.ANTRITT.ab ? 1 : max(T.ANTRITT.mind, c);
}
// Ein Schritt auf (x, z) zu. zum = Ziel ist ein Feind, dann blickt er ihn an. aus = darf einem Feind seitlich ausweichen. → 1 gegangen, 0 ein Feind steht im Weg, −1 Mauer, Haus, Graben
function geh(w, V, u, d, x, z, sp, zum, aus, schwenk = false) {
  const dx = x - u.x, dz = z - u.z, l = hyp(dx, dz) || 1, hang = !u.up ? hangTempo(w, u.x, u.z, dx, dz, d) : 1, mv = min(l, sp * bremse(w, u.x, u.z, u) * hang * (zum || schwenk ? 1 : antritt(V, u, dx, dz, l)) / 10); let nx = u.x + dx / l * mv, nz = u.z + dz / l * mv;
  if (schwenk && !w.nav.clear(w.idx(u.x, u.z), w.idx(nx, nz), u.pl, Infinity)) return -1;
  const b = imWeg(w, u, d, nx, nz); if (b) { // ausweichen: eigenen Leuten immer rechts, so kommen zwei aneinander vorbei
    if (schwenk || (b === 2 && !aus)) return 0;
    const ahead = IM, s = b === 1 || u.id & 1 ? 0.85 : -0.85;
    const X = u.x + (dx * 0.5 - dz * s) / l * mv, Z = u.z + (dz * 0.5 + dx * s) / l * mv;
    const c = imWeg(w, u, d, X, Z);
    if (c === 2 || (c && (zum || (V.ph === 'gedraenge' && schmal(V))))) return 0;
    if (!c || b === 2) { nx = X; nz = Z; }
    else if (IM && IM.vb !== u.vb && V.ph !== 'flieht' && w.t - u.vt < T.VORLASSEN) return 0;
    // Both steps are blocked. Give the rank ahead time to clear the way
    // while falling back or narrowing a marching front with several files.
    else if (ahead?.vb === u.vb && !d.mount && !d.rng && (V.ph === 'weicht' || (V.ph === 'marsch' && schmal(V) && V.We > 1)) &&
        w.t - u.vt < T.VORLASSEN && hinter(w, u, ahead, dx, dz, l)) return 0;
    else if (IM && schmal(V) && (IM.path || IM.run > 0) && hinter(w, u, IM, dx, dz, l)) {
      nx = u.x + dx / l * mv * T.RUHE.hinten; nz = u.z + dz / l * mv * T.RUHE.hinten;
    }
  }
  if (!begehbar(w, nx, nz, u.pl)) return -1; const i = w.idx(nx, nz); if (i !== w.idx(u.x, u.z) && w.trail[i] < 200) w.trail[i]++;
  laufstrecke(V, u, d, nx - u.x, nz - u.z, mv, w);
  u.path = null; u.x = nx; u.z = nz; u.y = w.hAt(nx, nz); const weg = V.ph === 'flieht', rueck = !weg && dx * sin(V.yaw) + dz * cos(V.yaw) < 0; const lauf = !!V.los && rueck && absetzen(w, V) === 2; // kehrtgemacht und im Lauf davon
  const eisWende = !u.up && istSchwer(d) && istAufEis(w, u.x, u.z) ? 0.85 : 1;
  wende(u, !weg && !zum && !lauf && (schwenk || l < T.RUHE.blick || (rueck && l < 3)) ? V.yaw : atan2(dx, dz), (weg ? 1 : T.RUHE.wende) * eisWende); if (lauf && !d.mount) setAnim(w, u, 'run'); else gang(w, V, u, d, mv * 10); return 1;
}
// Schlange vor Tor und Treppe: Geht einer der Eigenen dicht vor ihm auf demselben Weg, wartet er einen Schritt. Stehen zwei einander gegenseitig im Weg, geht der mit der kleineren Nummer, und wer zu lange wartet, geht auch
const voraus = (w, u, q) => { if (!u.path) { const a = u.hx - u.x, b = u.hz - u.z, l = hyp(a, b); return l < 0.05 ? 0 : ((q.x - u.x) * a + (q.z - u.z) * b) / l; } const m = u.path[u.pi]; if (m === undefined) return 0; const i = m % w.nav.S, dx = i % w.N + 0.5 - u.x, dz = floor(i / w.N) + 0.5 - u.z, l = hyp(dx, dz); return l < 0.05 ? 0 : ((q.x - u.x) * dx + (q.z - u.z) * dz) / l; };
// Geht u hinter q her? (dx, dz) ist seine Richtung, l ihre Länge. Kommen zwei einander in die Quere, hat die kleinere Nummer Vorrang
const hinter = (w, u, q, dx, dz, l) => { const a = ((q.x - u.x) * dx + (q.z - u.z) * dz) / l; return a > 0.05 ? q.id < u.id || voraus(w, q, u) <= 0.05 : a > -0.05 && q.id < u.id; };
// V nur vom eigenen Weg zum Platz (pfad): Steht oder marschiert das Fähnlein des Spielers ohne Angriffsbefehl und ohne Feind in Sicht (nicht in der Feldschlacht), gilt SCHLANGE.fluss und durch wie beim Einzelmarsch. Sonst ging einer hinter Kameraden anderer Fähnlein, die selbst anstehen, alle drei Sekunden einen Schritt und trat dazwischen auf der Stelle
function anstehen(w, u, V) { const E = T.ENGE.SCHLANGE, frei = !!V && !!E.fluss && V.bef === 'halten' && !u.up && V.fd > T.SICHT && mensch(w, u.pl) && !gefuehrt(w, V) && !feldschlacht(w); if (frei && u.dv) { if (u.dv > w.t) return false; u.dv = 0; } if (w.t - u.vt > T.STAU + u.id % 10) { if (frei && E.durch) u.dv = w.t + E.durch; return false; } const m = u.path[u.pi]; if (m === undefined) return false; const i = m % w.nav.S, dx = i % w.N + 0.5 - u.x, dz = floor(i / w.N) + 0.5 - u.z, l = hyp(dx, dz); if (l < 0.05) return false; return w.someNear(u.x, u.z, 0.5, q => q !== u && q.mil && q.hp > 0 && (q.path || q.run > 0) && !!q.up === !!u.up && w.friend(q.pl, u.pl) && !(frei && hyp(q.x - u.x, q.z - u.z) >= E.fluss) && hinter(w, u, q, dx, dz, l)); }
// Eigener Weg um ein Hindernis oder über eine lange Strecke. Das Ziel wird erst neu gesucht, wenn der Platz weit weggewandert ist
export function pfad(w, V, u, d, x, z, sp) {
  const N = w.N, i = w.idx(x, z); if (u.path && hyp(u.goal % N + 0.5 - x, floor(u.goal / N) + 0.5 - z) > T.RUHE.weg) u.path = null;
  if (!u.path) { if (u.pw > w.t) return halt(w, V, u, d); let r = begehbar(w, x, z, u.pl) ? pathTo(w, u, i) : false; if (r === false) { const m = w.nav.nearest(x, z, u.pl, nodeOf(w, u), 8); r = m < 0 || m === nodeOf(w, u) ? false : pathTo(w, u, m); } if (!r || !u.path) { if (r === false) u.pw = w.t + 12; return halt(w, V, u, d); } }
  if (u.flT !== w.t && anstehen(w, u, V)) { steckt(w, u); ENG = d.mount ? T.RUHE.engRoss : 1; try { halt(w, V, u, d, 1); } finally { ENG = 1; } return; } const a = u.x, b = u.z, r = step(w, u, sp, d.mount ? 'ride' : sp > 2.3 ? 'run' : 'walk');
  laufstrecke(V, u, d, u.x - a, u.z - b, undefined, w);
  if (r === 'blocked') { u.path = null; u.pw = w.t + 3; } else if (r === 'arrived') u.path = null; if (r === 'moving') u.vt = w.t;
}
// Steht einer im anderen, rücken beide sacht auseinander. apart in army.js sieht nur Leute derselben Gitterzelle und keine Grenze zur nächsten
let ENG = 1; // Anteil des Abstands, den luft beim Anstehen verlangt. Ein Pferd ist breiter als der Abstand, in dem man ansteht: Rückte es dabei auf vollen Abstand ab, ritte es im nächsten Takt wieder vor, und so fort
function luft(w, u, d) {
  const E = (d.mount ? T.KOERPER.reiter : T.KOERPER.fuss) * T.KOERPER.eigene * ENG, g = w.gs, W = w.gw, i0 = max(0, (u.x - E) / g | 0), i1 = min(W - 1, (u.x + E) / g | 0), j0 = max(0, (u.z - E) / g | 0), j1 = min(W - 1, (u.z + E) / g | 0); let px = 0, pz = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) for (const q of w.grid[j * W + i]) { const dx = u.x - q.x, dz = u.z - q.z, m = dx * dx + dz * dz; if (m >= E * E || !q.mil || q === u || q.hp <= 0 || q.up !== u.up || q.under || q.crew) continue; const l = sqrt(m); if (l < 0.01) px += u.id < q.id ? 1 : -1; else { px += dx / l; pz += dz / l; } }
  const l = hyp(px, pz); if (l < 0.1) return; const x = u.x + px / l * 0.1, z = u.z + pz / l * 0.1; if (!begehbar(w, x, z, u.pl)) return; u.x = x; u.z = z; u.y = w.hAt(x, z);
}
// Stehen: Blick wie der Verband, in Feindesnähe die Waffe vorn
export function halt(w, V, u, d, zieht) { if (!zieht) u.run = 0; if ((w.t + u.id) % 2 && (V.ph === 'gedraenge' || (hyp(u.hx - u.x, u.hz - u.z) > 0.25 && !(V.ph === 'steht' && (w.t + u.id) % MARSCH.FLUSS.luft && still(w, u))))) luft(w, u, d); /* wer auf seinem Platz steht, lässt sich nicht verschieben */ wende(u, V.yaw, T.RUHE.wende); if (zieht && !(LAUF.has(u.anim) && tritt(w, V, u)) ? w.t - u.at > 9 && !LAUF.has(u.anim) : LAUF.has(u.anim) || w.t - u.at > 9) setAnim(w, u, V.ph !== 'flieht' && (V.ph === 'gedraenge' || V.nah < T.DREHEN) ? 'guard' : 'idle'); }
// Ab auf den Platz. Wer steht, bleibt stehen, bis die Abweichung eine Mühe wert ist (RUHE), dann geht er ganz hin
function antreten(w, V, u, d, x, z) {
  // When a slot falls inside a wall, try its near edge first. A nearest-tile
  // tie across the wall would send the rear rank back through a distant gate.
  if (V.bef === 'halten' && (V.ph === 'marsch' || V.ph === 'steht') && !begehbar(w, x, z, u.pl) && begehbar(w, V.x, V.z, u.pl)) {
    const anchor = w.idx(V.x, V.z), r = (d.mount ? T.KOERPER.reiter : T.KOERPER.fuss) / 2;
    const nx = floor(x) + (V.x < x ? -r : 1 + r), nz = floor(z) + (V.z < z ? -r : 1 + r);
    if (floor(V.z) !== floor(z) && begehbar(w, x, nz, u.pl) && w.nav.clear(anchor, w.idx(x, nz), u.pl)) z = nz;
    else if (floor(V.x) !== floor(x) && begehbar(w, nx, z, u.pl) && w.nav.clear(anchor, w.idx(nx, z), u.pl)) x = nx;
  }
  const q = hyp(x - u.x, z - u.z), zug = V.ph === 'marsch' || V.ph === 'anlauf' || V.ph === 'weicht'; if (q < (zug || u.run > 0 ? 0.05 : V.ph === 'gedraenge' ? T.RUHE.kampf : T.RUHE.stand)) { u.path = null; return halt(w, V, u, d, zug); }
  const atem = MO.atem(V), sp = d.spd * atem * (V.ph === 'anlauf' ? T.ANLAUF.tempo * (0.92 + 0.16 * u.sd) : V.ph === 'gedraenge' && q < 2 ? T.RUHE.gang : T.AUFHOLEN);
  if (u.path ? (w.t + u.id) % 8 : q > T.ABGEHAENGT) return pfad(w, V, u, d, x, z, sp); if (q > 1.5 && (u.path || (w.t + u.id) % 4 === 0) && !w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), u.pl)) return pfad(w, V, u, d, x, z, sp);
  if (V.ph === 'gedraenge' && T.RUHE.nach && q < T.RUHE.pendel && w.t - (u.vz || 0) < T.RUHE.nach && !V.los) return halt(w, V, u, d); // eben noch zum Gegner vorgetreten: stehen bleiben, statt zwischen ihm und dem Platz zu pendeln
  if (V.los && T.ABSETZEN.warte && q < T.ABSETZEN.warte && (x - u.x) * (V.zx - V.x) + (z - u.z) * (V.zz - V.z) < 0) return halt(w, V, u, d); // sein Platz liegt noch näher am Feind als er selbst: abwarten, bis er herankommt, statt erst einen Schritt nach vorn zu machen
  const r = geh(w, V, u, d, x, z, sp, 0, V.ph === 'weicht'); if (r > 0) { if (V.ph !== 'gedraenge') u.vt = w.t; } else if (r < 0 && q > 0.7) pfad(w, V, u, d, x, z, sp); else halt(w, V, u, d);
}
// Flucht: auf den Platz am Sammelpunkt, im Lauf, vom Feind weg. Unterwegs wehrt sich keiner
function flucht(w, V, u, d, x, z) {
  u.tg = 0; const q = hyp(x - u.x, z - u.z); if (q < (u.run > 0 ? 0.1 : 0.6)) { u.path = null; return halt(w, V, u, d); } const sp = d.spd * T.FLUCHT.tempo * (0.94 + 0.12 * u.sd) * max(0.85, MO.atem(V));
  if (u.path ? (w.t + u.id) % 10 : q > 1.5 && (w.t + u.id) % 5 === 0 && !w.nav.clear(w.idx(u.x, u.z), w.idx(x, z), u.pl)) return pfad(w, V, u, d, x, z, sp); if (geh(w, V, u, d, x, z, sp, 0, 1) < 0) pfad(w, V, u, d, x, z, sp);
}
// Feinde um den Mann: F.best in Reichweite (R), F.nah der nächste, der höchstens L + R vom Platz (x, z) steht, lieber geradeaus vor der eigenen Rotte, F.neben: einer steht dicht daneben
function spaehen(w, V, u, R, L, x, z) {
  F.best = F.nah = null; F.neben = 0; let bs = 1e9, nd = 1e9; const s = sin(V.yaw), c = cos(V.yaw), r = max(1.8, L + R + 0.5), g = w.gs, W = w.gw, i0 = max(0, (u.x - r) / g | 0), i1 = min(W - 1, (u.x + r) / g | 0), j0 = max(0, (u.z - r) / g | 0), j1 = min(W - 1, (u.z + r) / g | 0);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (w._eins[j * W + i] !== u.pl) for (const q of w.grid[j * W + i]) {
    if (q.pl === u.pl || !q.mil || q.hp <= 0) continue;
    const dx = q.x - u.x, dz = q.z - u.z, m = dx * dx + dz * dz; if (m > r * r || !w.foe(u.pl, q.pl) || q.up || q.under || q.inside || abs(q.y - u.y) >= 1.25) continue; const e = sqrt(m), eng = UNITS[q.u]?.engine ? 1 : 0; if (e < T.RUHE.neben && !eng) F.neben = 1;
    if (e <= R + (eng ? 0.55 : 0)) { const k = e - (dx * s + dz * c) * 0.3 - (q.id === u.tg ? 0.5 : 0) + (eng && q.id !== V.zg ? 3 : 0); if (k < bs) { bs = k; F.best = q; } } else if (!F.best) { const k = e + abs((q.x - x) * c - (q.z - z) * s) * T.RUHE.gerade + (eng && q.id !== V.zg ? 3 : 0); if (k < nd && hyp(q.x - x, q.z - z) <= L + R) { nd = k; F.nah = q; } }
  }
}
// Ist neben dem Vordersten oder gleich dahinter Platz, wie im Hof hinter einer Bresche? Im Tor und in der Gasse nicht
const daneben = (w, V) => { const b = V.We * V.ab / 2 + 1.2, s = sin(V.yaw), c = cos(V.yaw); for (const v of [0.5, 1.5]) for (const q of [b, -b]) if (begehbar(w, V.x - c * q + s * v, V.z + s * q + c * v, V.pl)) return true; return false; };
const weicht = (w, id) => { const G = verband(w, id); return !!G && (G.ph === 'weicht' || G.ph === 'flieht'); };
// Ein einzelner Nachzügler weit hinter dem marschierenden Fähnlein bindet nicht die ganze Reihe ins Handgemenge
const nachzuegler = (V, u) => V.n >= 4 && V.ziel && !V.oben && hyp(u.x - V.x, u.z - V.z) > max(8, V.We * V.ab + 4, glieder(V.n, V.We) * V.gl + 4);
// Der Nahkampf eines Mannes: Wer einen Feind in Reichweite hat, schlägt. Wer vorn steht, tritt so weit vor, wie die Leine reicht. Alle anderen halten ihr Glied. → true = beschäftigt
function kampf(w, V, u, d, x, z, dreht) {
  if (V.disengage || V.los) { u.tg = 0; return false; } // wer sich absetzt, schlägt nicht mehr zu und reitet nicht nach
  // Nach dem letzten Schritt sofort die Waffe gegen den nächsten Mann
  // richten, sonst zieht ein gefallenes Ziel den Reiter an den Platz zurück.
  const stoss = d.mount && V.an.length && imStoss(w, u) ? V.an.indexOf(u.id) : -1;
  if (stoss >= 0 && nachreiten(w, V, u, stoss, d.spd * MO.atem(V) * bremse(w, u.x, u.z, u), weichtAus)) return true;
  const W = V.We, g = floor(u.vs / W), c = u.vs % W, G = V.verf && V.geg ? verband(w, V.geg) : null, hetzt = !!G && G.ph === 'flieht', frei = u.vf > w.t; if (V.nah > W * V.ab / 2 + V.n / W * V.gl + (hetzt ? T.VERFOLGEN.leine : 6)) { if (!d.rng) u.tg = 0; return false; }
  const rand = c === 0 || c === W - 1, k = w.t + u.id;
  const nahScan = V.ph === 'anlauf' || V.nah < 4.5;
  const scan = stoss >= 0 || nahScan || k % (g === 0 || frei || hetzt || rand ? 3 : 5) === 0;
  const canFocus = V.zg && V.g === 'fuss' && !d.rng && u.cd <= 0;
  // Between scans, only an existing target or a directed blow needs a reach check.
  if (u.tg === 0 && !scan && !canFocus) return false;
  // Against an isolated opponent, close in as for a direct attack. Only
  // the distance from the assigned position changes, never weapon reach.
  const isolated = V.ph === 'gedraenge' && V.g === 'fuss' && !V.geg && V.nf === 1 && V.err && (V.bef === 'vor' || V.bef === 'sturm') && mensch(w, V.pl);
  const reach = reachOf(d), R0 = reach + (g === 1 && reach >= T.LANG.ab ? T.LANG.weiter : 0), R = frei ? max(R0, T.RUHE.neben) : R0, E = T.LEINE, L = hetzt ? T.VERFOLGEN.leine : V.ph === 'weicht' || V.sch < 0 ? 0 : frei ? E.frei : d.rng ? 0 : isolated || (V.zg && !verband(w, V.zg)) ? E.frei : g === 0 ? (rand ? E.rand : E.vorn) + (V.bef === 'halten' ? 0 : (1 - V.zh) * E.locker) : g === 1 ? E.zweite : rand ? E.aussen : 0;
  let t = u.tg ? w.unit(u.tg) : null; if (t && (t.hp <= 0 || t.rm || t.under || t.inside || t.up || !w.foe(u.pl, t.pl))) t = null;
  // Auch ohne Anritt ist ein zurückweichendes Pferd noch in Bewegung.
  const bewegt = u.run || (d.mount && V.ph === 'weicht' && u.anim === 'ride');
  let da = !!t && hyp(t.x - u.x, t.z - u.z) <= R + (UNITS[t.u]?.engine ? 0.55 : 0) + (bewegt ? 0 : 0.2) && abs(t.y - u.y) < 1.25;
  if (stoss >= 0 || (da ? (nahScan && hyp(t.x - u.x, t.z - u.z) > R0 * 0.85) || (k % 30 === 0 && u.cd < 2) : scan)) {
    spaehen(w, V, u, R, L, x, z); t = F.best || F.nah; da = !!F.best;
    if (!da && w.t - u.vt > T.WACHE && (F.neben || (!d.rng && V.ph === 'gedraenge' && (g === 0 || (V.bef !== 'halten' && schmal(V) && daneben(w, V)))))) u.vf = w.t + T.WACHE_FREI; // steht neben einem Feind und tut nichts, oder steht vorn und hat niemanden vor sich: von der Leine. So legt sich die breitere Front um die schmalere, und beim Sturm durch die Bresche quellen die Hinteren neben den Vorderen in den Hof
  } else if (t && !da && hyp(t.x - x, t.z - z) > L + R + 0.4) t = null;
  // Only redirect a fresh blow within weapon reach. A passing rider must not draw the line away.
  if (canFocus && (V.meleeFocus || V.zg) !== t?.id) {
    const focus = fieldSoldier(w, V, V.meleeFocus || V.zg);
    if (focus && (!V.meleeFocus || focus.vb === V.zg) && abs(focus.y - u.y) < 1.25 &&
        hyp(focus.x - u.x, focus.z - u.z) <= R0 && w.nav.clear(nodeOf(w, u), nodeOf(w, focus), u.pl)) {
      t = focus;
      da = true;
    }
  }
  u.tg = t ? t.id : 0; if (!t) return false; const weg = hyp(x - u.x, z - u.z); if ((V.ph === 'weicht' || V.sch < 0) && weg > (u.cd > 0 ? 0.3 : 1) && !(da && u.path && anstehen(w, u))) return false; // geordnet zurück: erst der Platz, dann der Hieb. Wer vor dem Tor ansteht, deckt die anderen
  // Im Schwenk weiter zuschlagen, zwischen den Hieben zum Platz statt dem Feind nach.
  if (dreht && (!da || (!u.bt && u.cd > 0 && weg > T.RUHE.stand))) return false;
  if (da) { u.path = null; const los = u.cd <= 0; strike(w, u, d, t); if (los) u.cd += floor(w.rng.next() * (2 * T.TAKT + 1)) - T.TAKT; else if ((w.t + u.id) % 2) luft(w, u, d); u.vt = w.t; if (!nachzuegler(V, u)) V.kt = w.t; if (frei) u.vf = max(u.vf, w.t + 25); return true; }
  if (!L || (!hetzt && !frei && V.bef === 'halten' && t.vb && weicht(w, t.vb))) return false; // wer hält, läuft einem weichenden Feind nicht nach
  const r = geh(w, V, u, d, t.x, t.z, d.spd * MO.atem(V) * (V.ph === 'anlauf' ? T.ANLAUF.tempo : hetzt ? T.VERFOLGEN.tempo : 1), 1, 0); if (r > 0) u.vt = u.vz = w.t; else { halt(w, V, u, d); if (r < 0) return false; } return true;
}
// Der Schütze: schießt von seinem Platz aus, geht dem Feind nicht nach. Feuer halten, Salve und Vorsicht mit eigenen Leuten: feuerfrei, zielfrei
function schuetze(w, V, u, d, x, z) {
  let t = u.tg ? w.unit(u.tg) : null; if (t && (t.hp <= 0 || t.rm || t.under || t.inside || !w.foe(u.pl, t.pl))) t = null; if (!V.feuer || V.nah > d.rng + 14 || V.ph === 'weicht' || (V.ph === 'marsch' && V.bef === 'halten') || hyp(x - u.x, z - u.z) > 1.5) { if (t && hyp(t.x - u.x, t.z - u.z) > 3) u.tg = 0; return false; }
  const k = w.t + u.id; let focus = orderedSoldier(w, V, V.zg); if (focus && ersatz(w, V) && hyp(focus.x - u.x, focus.z - u.z) > rangeOf(w, u, d, focus)) focus = null; // der Angeklickte ist noch zu weit: bis dahin der Nächste
  if (focus && t !== focus) t = null;
  if (t && (k % 8 === 4 || u.cd <= 0) && hyp(t.x - u.x, t.z - u.z) > reachOf(d) && (!zielfrei(w, u, t) || verdeckt(w, u, t))) t = null;
  if (k % (t ? 30 : 10) === 0) t = acquire(w, u, d, d.rng + 4.5, !!focus, focus) || null;
  if (t && hyp(t.x - u.x, t.z - u.z) > rangeOf(w, u, d, t)) t = null;
  u.tg = t ? t.id : 0;
  if (!t || !fight(w, u, d, t, false)) { u.tg = 0; return false; } u.vt = w.t; return true;
}

// ---------- Wirkung im Kampf (Haken in hurt, kill, strike, volley, acquire) ----------
// Von welcher Seite trifft es den Mann u? Gemessen an seinem Ort und am Blick des Verbands: Auch am Flügel einer breiten Front ist vorn vorn. Auf der Mauer gibt es keine Flanke
function woher(V, u, a) { if (u.up) return 0;
  const b = abs(wink(atan2(a.x - u.x, a.z - u.z) - V.yaw)); return b <= T.WINKEL.front * GRAD ? 0 : b >= T.WINKEL.ruecken * GRAD ? 2 : 1; }
// Macht eine Engstelle die Front schmaler, als sie sein soll?
const schmal = V => V.We < min(V.W, V.n);
// Hält die Reihe? 0 (Haufen) bis 1 (geordnet)
const ordnung = V => clamp(V.zh / T.FRONT.ab, 0, 1) * min(1, V.n / T.FRONT.voll);
function weichtAus(w, a, t) {
  const V = verbandVon(w, t);
  // Nach dem ersten Kontakt zählt, ob sich die Front gegen die
  // Anrittrichtung dreht. Beim Ausweichen ändert sich der Winkel zum Pferd.
  return V && V.g !== 'reiter' && !UNITS[t.u]?.engine && t.pl !== w.opt.god && w.foe(a.pl, t.pl) &&
    (V.g === 'schuetzen' || cos(V.yaw - a.yaw) > -cos(T.WINKEL.front * GRAD));
}
const spitzen = V => V.spiess >= T.SPIESS.anteil && V.dicht === 1 && V.zh >= T.FRONT.ab && (V.ph === 'steht' || V.ph === 'gedraenge' || V.ph === 'sammelt');
// Auf der Mauer steht keine Reihe Schulter an Schulter: Dort zählt der Mann, auf beiden Seiten gleich, ob 6 oder 24 im Fähnlein sind. Wer auf der Leiter hängt oder eben über die Brüstung steigt, kann sich kaum wehren
const steigt = (w, u) => u.lk === 2 || (!!u.up && w.ladders.some(l => l.up >= 1 && l.pl === u.pl && hyp(l.tx + 0.5 - u.x, l.tz + 0.5 - u.z) < T.ENGE.KRONE.brust));
// Jeder Treffer mit Urheber läuft hier durch, sobald es Verbände gibt. → Schaden. Merkt Berührung, Seite und Flankenstoß und meldet die Wunde an die Moral.
// Schutz und Abwehr der Kampfschulen sind schon eingerechnet, wenn der Treffer hier ankommt (meet in drill.js). Der Schutz einer Schule zählt in der Reihe nur zum Teil dazu (SCHULE)
export function treffer(w, u, dmg, by, src) {
  const a = w.unit(src); if (!a || !w.foe(u.pl, a.pl)) return dmg; const A = verbandVon(w, a), V = verbandVon(w, u), fern = hyp(a.x - u.x, a.z - u.z) > T.NAHKAMPF;
  if (A && !fern) {
    if (!nachzuegler(A, a)) A.kt = w.t;
    const i = A.an.indexOf(a.id);
    if (i >= 0) {
      if (UNITS[a.u].mount && imStoss(w, a)) {
        // Ein Rundhieb einer Kampfschule darf keinen zweiten Stoß auslösen.
        if (a.bi === u.id && (u.pl === w.opt.god || !aufprall(w, A, a, V, u, V && woher(V, u, a), spitzen))) {
          A.an.splice(i, 1); a.vf = 0;
        }
      } else {
        A.an.splice(i, 1);
        if (!u.up && !UNITS[u.u]?.engine) {
          const isCav = !!UNITS[a.u].mount;
          const isSoftOrFlank = V && (V.g === 'schuetzen' || woher(V, u, a) > 0);
          const downBoost = isCav && !a.up && (a.y - u.y > T.HOEHE.anrittBergabAb || hangGrad(w, a.x, a.z, u.x - a.x, u.z - a.z) < -0.10) ? 1.22 : 1;
          stossen(w, u, u.x - a.x, u.z - a.z, isCav ? T.ANLAUF.stossRitt * (isSoftOrFlank ? 1.3 : 1) * downBoost : T.ANLAUF.stoss);
        }
      }
    }
  }
  if (!V) return dmg;
  if (A && A.wendeT > w.t && !fern && (V.ph === 'marsch' || V.ph === 'anlauf' || V.bef === 'vor' || V.bef === 'sturm')) MO.drueckt(V, 1.6);
  if (fern && A && A.feuer === 2 && w.t - A.sa < T.FEUER.salveFlug && V.ph !== 'flieht' && ++A.sN % T.FEUER.salveTreffer === 0) MO.drueckt(V, T.FEUER.salveMoral); // viele Treffer auf einen Schlag erschrecken
  const s = woher(V, u, a), B = T.FRONT, ross = !!UNITS[a.u]?.mount; if (!fern) { if (!vonOben(w, V, u, a) && !nachzuegler(V, u)) V.kt = w.t; if (s && A && (A.ph === 'anlauf' || (A.ph === 'gedraenge' && w.t - A.pt < T.ANLAUF.frisch))) MO.stoss(w, V, A, s); }
  const K = T.ENGE.KRONE, hoch = !fern && (!!u.up || u.lk === 2), eng0 = !fern && (schmal(V) || (A && schmal(A)));
  let f = 1; if (V.ph === 'flieht') f = T.FLIEHEND; else if (hoch && steigt(w, u)) f = K.steigt; else if (s) f = s === 1 ? T.FLANKE : T.RUECKEN; else {
    const o = V.g === 'reiter' && A && spitzen(A) && UNITS[a.u].vsMount ? 0 /* gegen gesenkte Spieße hilft dem Reiter keine Ordnung */ : hoch ? clamp(V.zh / B.ab, 0, 1) : ordnung(V), h = 1 - T.SCHULE, Z = u.sc ? traits(u.u, u.sc, u.gr) : null, eng = V.g === 'reiter' ? T.REITER : V.dicht && !(ross && !spitzen(V)) ? B : T.LOCKER, schutz = 1 - (1 - (fern ? (V.ph === 'anlauf' ? (V.g === 'reiter' ? T.REITER.lauf : B.lauf) : B.fern) : V.g === 'schuetzen' ? 1 : hoch ? K.schutz : eng0 ? max(B.eng, eng.nah) : eng.nah)) * o;
    if (fern) f = V.dicht && !u.up ? /* oben deckt die Brustwehr, nicht der Nebenmann */ min(1, schutz / (Z?.arrow && Z.arrow < 1 ? Z.arrow ** h : 1)) : 1; else { const S = Z ? (Z.taken && Z.taken < 1 ? Z.taken : 1) * (1 - 3 * (Z.wall || 0)) : 1, pa = (!u.bt && Z?.parry) || 0 /* wer selbst ausholt, pariert nach seiner Schule nicht */, c0 = V.g === 'schuetzen' ? 0 : (hoch ? K.abwehr : eng0 ? min(B.engAbwehr, eng.abwehr) : eng.abwehr) * o, ch = c0 + (1 - c0) * (Z?.parry || 0) * T.SCHULE; f = min(1, schutz / S ** h);
      if (ch > pa && w.rng.next() < (ch - pa) / (1 - pa)) { f *= B.pariert; if (!u.bt && u.cd > 2 && u.anim !== 'parry') { bleibt(u); setAnim(w, u, 'parry'); } w.sfx('clash', u.x, u.z, 0.5); } }
    if (!fern && ross && spitzen(V)) { f *= T.SPIESS.bricht; if (A) MO.drueckt(A, T.SPIESS.scheu); }
  }
  if (fern) {
    if (!V.dicht) f *= T.LOCKER.geschoss;
    if (!u.up && UNITS[u.u]?.schildlos && !(u.cv > w.t)) f *= UNITS[u.u].schildlos;
    if (UNITS[u.u]?.setzschild && !u.path && !u.run && !u.cl && !u.lk && (V.ph === 'steht' || V.ph === 'sammelt')) {
      const dx = a.x - u.x, dz = a.z - u.z, dist = hyp(dx, dz) || 1;
      if (dx * sin(u.yaw) + dz * cos(u.yaw) > 0.25 * dist) f *= 0.6;
    }
  }
  if (s > 0 && !u.up && istSchwer(UNITS[u.u]) && istAufEis(w, u.x, u.z)) f *= 1.12;
  dmg *= f; if (u.pl !== w.opt.god) MO.getroffen(w, V, u, dmg, s, fern); return dmg;
}
// Ein Stoß versetzt den Getroffenen nach hinten, soweit der Boden frei ist. Wer oben steht, bleibt stehen
function stossen(w, t, dx, dz, s) { if (istAufEis(w, t.x, t.z)) s *= 1.3; const l = hyp(dx, dz) || 1, x = t.x + dx / l * s, z = t.z + dz / l * s; if (t.up || t.lk || !begehbar(w, x, z, t.pl)) return; t.x = x; t.z = z; t.y = w.hAt(x, z); }
// Ein Mann des Verbands ist gefallen (Haken in kill): Moral, Führer, Banner. Die Lücke schließt der nächste Takt
export function verlust(w, u, by) {
  const V = verband(w, u.vb); if (!V) return; const a = u.hb ? w.unit(u.hb) : null, fern = !!a && hyp(a.x - u.x, a.z - u.z) > T.NAHKAMPF, A = a && verbandVon(w, a); V.neu ||= 1; MO.tod(w, V, u, a, fern); if (!A || !w.foe(A.pl, V.pl)) return; MO.sieg(A);
}
// Faktor auf den Hieb von u gegen t (Haken in strike): Müdigkeit, Stich über den Vordermann hinweg, Höhe, Spieß gegen Reiter, Wucht des Anlaufs. Der Rückstoß folgt, wenn der Hieb ankommt (treffer)
export function wucht(w, u, d, t) {
  const V = verband(w, u.vb); if (!V) return 1; let f = MO.schlagkraft(V) * (u.vs >= V.We && reachOf(d) >= T.LANG.ab && hyp(t.x - u.x, t.z - u.z) > reachOf(d) + 0.3 ? min(1, (reachOf(d) - 1) * T.LANG.stich) : 1);
  if (V.wendeT > w.t) f *= 1.4;
  const dy0 = u.y - t.y, Gv = !u.up && !t.up && t.vb ? verband(w, t.vb) : null;
  const dyV = Gv ? (w.hAt(V.mx, V.mz) - w.hAt(Gv.mx, Gv.mz)) * 0.65 : 0;
  const dy = abs(dyV) > abs(dy0) && dy0 * dyV >= 0 ? dyV : dy0;
  const T2 = UNITS[t.u], H = T.HOEHE;
  if (u.up || t.up) { if (dy0 > H.ab) f *= H.oben; else if (dy0 < -H.ab) f *= H.unten; }
  else if (dy > H.feldAb) f *= min(H.feldObenMax, 1.06 + (dy - H.feldAb) * 0.12);
  else if (dy < -H.feldAb) f *= max(H.feldUntenMin, 0.94 - (-dy - H.feldAb) * 0.10);
  if (T2?.mount && d.vsMount && spitzen(V) && !woher(V, u, t)) f *= T.SPIESS.stich;
  if (d.mount && u.run > 3 && !u.up && t.vb && gesenkt(w, t, u)) { speerAbprall(w, u, t); return f; }
  if (u.run > T.ANLAUF.min && (V.ph === 'anlauf' || (V.ph === 'gedraenge' && w.t - V.pt < T.ANLAUF.frisch)) && !T2?.engine && !(d.mount && gesenkt(w, t, u))) {
    if (d.mount && !anritt(w, V, u, t)) return f;
    if (!d.mount) f *= T.ANLAUF.wucht;
    else if (!u.up && !t.up && (dy > H.anrittBergabAb || (u.run > RITT.galopp && hangGrad(w, u.x, u.z, t.x - u.x, t.z - u.z) < -0.10))) f *= 1 + H.anrittBergabPlus;
    if (!V.an.includes(u.id)) V.an.push(u.id);
  }
  return f;
}
// Echter Spieß-Abprall: Reiter wird physisch zurückgeworfen, verliert Anlauf, nimmt Stichschaden und Moralverlust
export function speerAbprall(w, u, t) {
  if (w._inAbprall) return;
  w._inAbprall = 1;
  try {
    const dx = u.x - t.x, dz = u.z - t.z, l = hyp(dx, dz) || 1;
    const nx = u.x + dx / l * 0.62, nz = u.z + dz / l * 0.62;
    if (begehbar(w, nx, nz, u.pl)) { u.x = nx; u.z = nz; u.y = w.hAt(nx, nz); }
    u.run = 0; u.vf = 0;
    const A = verbandVon(w, u);
    if (A) { const i = A.an.indexOf(u.id); if (i >= 0) A.an.splice(i, 1); }
    u.cd = max(u.cd, 16);
    setAnim(w, u, 'flinch');
    hurt(w, u, 7 * (UNITS[t.u]?.vsMount || 1.5), t.pl, t.id);
    if (A) MO.drueckt(A, 1.4);
  } finally {
    w._inAbprall = 0;
  }
}
// Waldhinterhalt: Unberittene aus TER.FOREST (unentdeckt: w.t - sT >= 45) erhalten 1.32x Schaden und leichten Moralschock
export function hinterhalt(w, u, d, t) {
  if (d.mount || d.engine || u.up || w.map.ter[w.idx(u.x, u.z)] !== TER.FOREST || w.t - (u.sT || -99) < 45) return 1;
  const V = t?.vb ? verbandVon(w, t) : null;
  if (V) MO.drueckt(V, 1.8);
  const A = verbandVon(w, u);
  if (A && w.t - (A.hiT ?? -999) >= 80) { A.hiT = w.t; sag(w, A, 'hinterhalt', { x: u.x, z: u.z }); }
  return 1.32;
}
// Steht t in einem Verband mit gesenkten Spießen, der den Anritt von vorn bricht (Haken in strike)?
export function gesenkt(w, t, u) { const V = t.vb && verband(w, t.vb); if (!V || !spitzen(V) || woher(V, t, u)) return false; const A = verbandVon(w, u); if (A && w.t - A.apT > T.SPIESS.sperre) { A.apT = w.t; w.emit('verband', { id: A.id, pl: A.pl, was: 'abgeprallt', x: t.x, z: t.z, geg: V.id }); } return true; }
// Darf der Schütze u jetzt schießen (Haken in volley)? Feuer halten, Feuer frei, Salve. Laden darf er immer
export function feuerfrei(w, u, d, t) {
  const V = verband(w, u.vb);
  if (!V) return true;
  if (!V.feuer) return false;
  // Direct attacks bypass the formation's normal target and cover checks.
  if (u.o && detachedTarget(w, V, u) === t && (!zielfrei(w, u, t) || verdeckt(w, u, t))) return false;
  if (V.feuer === 1 || u.cd > 0 || w.t <= V.sa) return true;
  if (w.t - u.at > 9) setAnim(w, u, 'aim');
  return false;
}
// Darf der Schütze u auf t zielen (Haken in acquire)? Nicht ins Gedränge mit eigenen Leuten, außer er steht deutlich höher. Das Ergebnis gilt je Ziel und Seite einen Takt lang
export function zielfrei(w, u, t, fresh = false) {
  if (u.y - t.y > T.FEUER.oben) return true; let M = w._zf; if (!M || M.t !== w.t) M = w._zf = { t: w.t, m: new Map() }; const k = t.id * 64 + u.pl + 2, h = M.m.get(k); if (!fresh && h !== undefined) return h;
  const r = T.FEUER.eigene, g = w.gs, W = w.gw, a = max(0, (t.x - r) / g | 0), b = min(W - 1, (t.x + r) / g | 0), c = max(0, (t.z - r) / g | 0), e = min(W - 1, (t.z + r) / g | 0); let ok = true;
  for (let j = c; ok && j <= e; j++) for (let i = a; ok && i <= b; i++) for (const q of w.grid[j * W + i]) if (q.mil && q.hp > 0 && !q.up === !t.up && (q.x - t.x) ** 2 + (q.z - t.z) ** 2 < r * r && w.friend(q.pl, u.pl)) { ok = false; break; } M.m.set(k, ok); return ok;
}

// Darf der Mann u, der ohne eigenen Befehl auf der Mauer steht, den Nahkampf mit t suchen (Haken in acquire und guard)? Gilt auch für Leute ohne Verband. Ohne Eintrag von S3 wie bisher: ja
export const posten = (w, u, t) => !anschluss.posten || anschluss.posten(w, u, t);

// ---------- Zustand der Welt ----------
export function neu(w) { w.vb = []; w._vbm = null; }
export const sichern = w => w.vb;
export function laden(w, d) { w.vb = (d || []).map(V => Object.assign(leer(), V)); w._vbm = null; }
