// Kern der Kartenwerkstatt, ohne DOM: Bauanleitungen prüfen und begrenzen, als kurzer Text verschicken, Linien ausdünnen, Karte rechnen und malen.
// Läuft als Modul-Werker (siehe unten) und, wenn es keinen gibt, auf dem Hauptfaden. In Node testbar, solange nichts gemalt wird.
//
// Bauanleitung R = Optionen von generate() samt ops. Was die Landschaft selbst setzt, bleibt zunächst nur als Griff auf dem Blatt.
// Erst beim Bearbeiten hält die Werkstatt solche Handgriffe mit f: 1 fest. R.fest = 1 sagt: Mehr kommt von selbst nicht dazu.
import { generate, applyOps, checkMap, rate, TEMPLATES, MAX_TREES } from '../sim/mapgen.js';
import { TER, DEP, TREES } from '../data/terrain.js';
import { drawMap, forget } from './mapimg.js';

const { min, max, round, floor, ceil, hypot, sqrt, abs } = Math;
export const GROESSEN = [128, 160, 192, 224], MAX_OPS = 4000, MAX_BURGEN = 8, RAND = 26, WAREN = ['wood', 'stone', 'iron', 'pitch', 'wheat', 'hops', 'apple', 'cheese', 'meat', 'ale', 'wool', 'wax'];
export const LIEFERT = { wood: 12, stone: 8, iron: 2, pitch: 3, wheat: 6, hops: 4, apple: 8, cheese: 8, meat: 8, ale: 3, wool: 4, wax: 2 }; // übliche Menge je Woche
const klemm = (v, a, b) => (v < a ? a : v > b ? b : v), rund = v => round(v * 1e4) / 1e4, bits = n => ceil(Math.log2(n));

// ---------- Feldarten: putz() prüft und begrenzt (undefined = unbrauchbar), gang() schreibt oder liest, je nach Richtung des Stroms ----------
const zahl = (a, b, s = 1, vor) => ({ putz: v => (typeof v === 'number' && Number.isFinite(v) ? rund(a + round((klemm(v, a, b) - a) / s) * s) : vor), gang: (S, v) => rund(a + S.z(round(((v ?? a) - a) / s), bits((b - a) / s + 1.001)) * s) });
const eins = (L, vor) => ({ putz: v => (L.includes(v) ? v : vor), gang: (S, v) => L[S.z(max(0, L.indexOf(v)), bits(L.length) || 1)] });
const etliche = L => ({ putz: v => { const A = L.filter(q => (Array.isArray(v) ? v : [v]).includes(q)); return A.length ? A : undefined; }, gang: (S, v) => { const A = L.filter(q => S.z(v?.includes(q) ? 1 : 0, 1)); return A.length ? A : undefined; } });
const ja = { putz: v => (v ? 1 : undefined), gang: (S, v) => S.z(v ? 1 : 0, 1) || undefined, frei: 1, nackt: 1 };
const gruppe = (...T) => ({ putz: v => { if (!Array.isArray(v)) return; const A = T.map((t, i) => t.putz(v[i])); return A.includes(undefined) ? undefined : A; }, gang: (S, v) => T.map((t, i) => t.gang(S, v?.[i])) });
const liste = (t, von, bis) => ({ putz: v => { if (!Array.isArray(v)) return; const A = v.slice(0, bis).map(t.putz).filter(q => q !== undefined); return A.length >= von ? A : undefined; }, gang: (S, v) => { const n = S.z(v?.length || 0, bits(bis + 1)); return Array.from({ length: n }, (_, i) => t.gang(S, v?.[i])); } });
const wort = n => ({
  putz: v => (typeof v === 'string' ? Array.from(v.slice(0, 400).normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}<>]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join('').trim() || undefined : undefined),
  gang: (S, v) => { const B = S.liest ? [] : new TextEncoder().encode(v || ''), k = S.z(B.length, 8), A = Array.from({ length: k }, (_, i) => S.z(B[i] || 0, 8)); return S.liest ? new TextDecoder().decode(new Uint8Array(A)) || undefined : v; },
});
const kann = t => ({ ...t, frei: 1 }), SP = { spaet: ja }; // spaet: liegt auf Wasser und kommt darum erst nach Flüssen und Seen dran

const K = zahl(-32, 288, 0.25), ORT = { x: K, z: K }, ANTEIL = liste(zahl(0, 1, 0.01), 0, 12), LINIE = liste(gruppe(K, K), 2, 48), KREISE = liste(gruppe(K, K, zahl(1, 64, 0.1)), 1, 32);
// Nur Zierstücke. Keine Bäume, Lagerstätten oder anderen Spielobjekte.
export const ZIER = { boulder: 'Findling', hedge: 'Hecke', log: 'Liegender Stamm', stump: 'Baumstumpf', fern: 'Farn', reed: 'Schilf' };
export const WINKEL = Math.PI / 12;
export const FELDER = {
  hill: { ...ORT, r: zahl(4, 40, 0.5, 14), h: zahl(0.5, 12, 0.25, 5), ...SP }, pit: { ...ORT, r: zahl(3, 32, 0.5, 10), h: zahl(0.5, 8, 0.25, 3) }, flat: { ...ORT, r: zahl(3, 40, 0.5, 10) },
  plateau: { pts: KREISE, h: zahl(1, 12, 0.25, 4.5), ramps: kann(liste(zahl(-4, 7, 0.05), 0, 6)), ...SP }, ridge: { pts: LINIE, w: zahl(5, 32, 0.5, 14), h: zahl(2, 18, 0.25, 9), pass: kann(ANTEIL), wob: kann(zahl(0, 12, 0.5)), ...SP },
  river: { pts: LINIE, w: zahl(1, 8, 0.1, 3), fords: kann(ANTEIL), bluff: kann(zahl(0, 5, 0.25)), wob: kann(zahl(0, 12, 0.5)), fq: kann(zahl(0.005, 0.1, 0.001)), spring: ja }, lake: { pts: KREISE, deep: kann(zahl(0.5, 3, 0.1)), isle: kann(KREISE) }, road: { pts: LINIE, wob: kann(zahl(0, 12, 0.5)) },
  ter: { ...ORT, r: zahl(1, 40, 0.5, 5), k: eins(Object.keys(TER)) }, dep: { ...ORT, r: zahl(2, 14, 0.25, 5), k: eins(['STONE', 'IRON', 'PITCH']) }, forest: { ...ORT, r: zahl(2, 40, 0.5, 9), d: zahl(0.1, 1, 0.05, 0.75), k: kann(etliche(TREES)) }, clear: { ...ORT, r: zahl(2, 40, 0.5, 8) },
  start: ORT, site: { ...ORT, good: eins(WAREN, 'wood'), n: zahl(1, 40, 1, 8), name: kann(wort(24)) }, camp: ORT, gate: ORT, herd: { ...ORT, n: zahl(1, 20, 1, 6) }, pack: { ...ORT, n: zahl(1, 12, 1, 3) },
  // Neue Handgriffe hinten anfügen, damit die fünf Bit aller alten Kartentexte gleich bleiben.
  prop: { ...ORT, k: eins(Object.keys(ZIER)), s: zahl(0.5, 2, 0.1, 1), r: zahl(0, 23 * WINKEL, WINKEL, 0) },
};
const ARTEN = Object.keys(FELDER), KOPF = {
  name: kann(wort(40)), template: eins(Object.keys(TEMPLATES), 'tal'), size: eins([64, 96, 128, 160, 192, 224, 256], 160), seed: zahl(0, 999999, 1, 1), players: zahl(1, MAX_BURGEN, 1, 2), season: zahl(0, 3, 1, 0), rich: zahl(0, 1, 0.05, 0.5), woods: zahl(0, 1, 0.05, 0.5), wild: zahl(0, 1, 0.05, 0.5),
  sites: zahl(0, 15, 1, 3), camps: zahl(0, 15, 1, 1), only: ja, fest: ja, turn: kann(zahl(0, 7)), phase: kann(zahl(0, 1, 0.01)), mound: kann(zahl(0, 8, 0.1)), drop: kann(etliche(['rivers', 'ridges', 'hills', 'lakes', 'isles', 'plats', 'brooks', 'coast'])),
};
const felder = (F, q) => { const o = {}; for (const k in F) { const v = F[k].putz(q[k]); if (v !== undefined) o[k] = v; else if (!F[k].frei) return null; } return o; };
export const PUNKTE = new Set(['start', 'site', 'camp', 'gate', 'herd', 'pack', 'prop']);
// Einen Handgriff prüfen: unbekannte Arten und kaputte Angaben fallen weg, der Rest wird begrenzt
export function putzeOp(q, N = 256) {
  if (!q || typeof q !== 'object' || !Object.hasOwn(FELDER, q.op)) return null; if ((q.op === 'lake' || q.op === 'plateau') && !q.pts) q = { ...q, pts: [[q.x, q.z, q.r ?? 12]] }; const o = felder(FELDER[q.op], q); if (!o) return null;
  const e = q.op === 'start' ? RAND : q.op === 'prop' ? 0.25 : PUNKTE.has(q.op) ? 5 : -20, eng = v => klemm(v, e, N - e); if (o.pts) for (const p of o.pts) { p[0] = eng(p[0]); p[1] = eng(p[1]); } else { o.x = eng(o.x); o.z = eng(o.z); } if (q.op === 'start') { o.x = round(o.x); o.z = round(o.z); } return { op: q.op, ...o, ...(q.f && q.op !== 'prop' ? { f: 1 } : {}) };
}
// Ganze Bauanleitung prüfen (Speicher, eingefügter Text, fertige Karten als Vorlage). null, wenn gar nichts Brauchbares darin steht
export function putzen(roh) {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const R = felder(KOPF, roh);
  if (roh.wegnetz === 2) R.wegnetz = 2;
  R.ops = []; let burgen = 0; for (const q of Array.isArray(roh.ops) ? roh.ops : []) { if (R.ops.length >= MAX_OPS) break; const o = putzeOp(q, R.size); if (!o || (o.op === 'start' && burgen >= MAX_BURGEN)) continue; if (o.op === 'start') burgen++; if (o.f) R.fest = 1; R.ops.push(o); } return nummern(R);
}
// Burgplätze durchzählen; ihre Zahl ist die Zahl der Burgen
export function nummern(R) { let i = 0; const ops = R.ops.map(q => (q.op === 'start' ? { ...q, i: i++ } : q)); return { ...R, ops, players: i || R.players }; }
// Was generate() und das Spiel bekommen: ohne Werkstattvermerke. Ist die Landschaft festgehalten, setzt sie selbst nichts mehr dazu.
// Kniff: generate() lässt die Flüsse und Seen der Landschaft weg, sobald ein eigener dabei ist, und legt Hügel stets unter das Wasser. Steht die Art als
// Liste da (['river']), findet generate() weiterhin die passende Form, hält sich aber an die Reihenfolge der Handgriffe und lässt der Landschaft ihr Wasser.
const KNIFF = new Set(['river', 'lake']);
export function spielbar({ fest, ...R }) {
  // Der Waldpinsel rodet auch natürliches Unterholz. Die von Hand gesetzten Stücke bleiben daneben einzeln greifbar.
  const ops = [], zier = [];
  for (const q of R.ops) {
    const o = { ...q }; delete o.f; delete o.spaet;
    if (q.spaet || KNIFF.has(q.op)) o.op = [q.op];
    if (q.op === 'prop') zier.push(o); else ops.push(o);
  }
  return { ...R, only: !!(R.only || fest), ops: ops.concat(zier) };
}
// Fertige Karte als Vorlage: dort ersetzen eigene Flüsse und Seen die der Landschaft
export function vorlage(gen, name) { const R = putzen({ ...gen, name: name || gen.name }); if (!R) return null; const weg = [...(R.drop || []), ...(R.ops.some(q => q.op === 'river') ? ['rivers'] : []), ...(R.ops.some(q => q.op === 'lake') ? ['lakes'] : [])]; return weg.length ? putzen({ ...R, drop: weg }) : R; }
// Boden, der ganz unter späterem Boden verschwindet, braucht niemand mehr
export function verdichten(ops) { const T = []; return ops.filter((q, i) => { if (q.op !== 'ter') return true; T.length || ops.forEach((o, k) => o.op === 'ter' && T.push([k, o])); return !T.some(([k, o]) => k > i && hypot(o.x - q.x, o.z - q.z) + q.r * 1.35 < o.r); }); }
// Tupfer desselben Strichs wie Handgriff i: [erster, letzter]
export function strich(ops, i) { const q = ops[i], wie = (a, b) => a && b && a.op === b.op && !a.f && !b.f && 'x' in a && a.r === b.r && a.k + '' === b.k + '' && a.d === b.d && hypot(a.x - b.x, a.z - b.z) <= a.r * 1.3 + 0.5; let a = i, b = i; if (!q || PUNKTE.has(q.op) || q.op === 'dep') return [i, i]; while (wie(ops[a - 1], ops[a])) a--; while (wie(ops[b + 1], ops[b])) b++; return [a, b]; }

// ---------- Kurzer Text zum Verschicken ----------
// Größter Handgriff: See samt Inseln, zweimal 32 Kreise zu je 32 Bit plus 26 Bit.
// Der Kartenkopf mit 40 UTF-8-Zeichen bleibt unter 256 Bytes. Dazu Platz für Zeilenumbrüche im Brief.
const platz = k => 256 + k * 260, MAX_BYTES = platz(MAX_OPS), MAX_BRIEF = 2 * MAX_BYTES;
class Strom { // Beim Schreiben bleiben vorne sechs Bytes für Länge und Prüfsumme frei
  constructor(b, k) { this.liest = !!b; this.b = b || new Uint8Array(6 + platz(k)); this.p = b ? 0 : 48; }
  z(v, n) {
    if (this.p + n > this.b.length * 8) throw new RangeError('Ende des Kartentextes');
    if (this.liest) {
      v = 0;
      for (let i = 0; i < n; i++, this.p++) v = v * 2 + (this.b[this.p >> 3] >> (7 - (this.p & 7)) & 1);
    } else {
      if (!Number.isInteger(v) || v < 0 || v >= (1 << n)) throw new RangeError('Ungültiges Kartenfeld');
      for (let i = n - 1; i >= 0; i--, this.p++) if (v >> i & 1) this.b[this.p >> 3] |= 128 >> (this.p & 7);
    }
    return v;
  }
}
function durchgang(S, F, q) {
  const o = {};
  for (const k in F) {
    const t = F[k];
    if (t.frei && !t.nackt && !S.z(q?.[k] !== undefined ? 1 : 0, 1)) continue;
    const v = t.gang(S, q?.[k]);
    if (v !== undefined) o[k] = v;
    else if (!t.frei) throw new Error('Unbekannter Feldwert');
  }
  return o;
}
const summe = B => { let h = 2166136261; for (const b of B) h = Math.imul(h ^ b, 16777619) >>> 0; return (h ^ (h >>> 15)) >>> 0; };
const sonst = q => JSON.stringify({ ...q, x: 0, z: 0, i: 0 }), NAH = 31.75; // Tupfer eines Strichs gleichen sich bis auf den Ort: dann genügt der Schritt vom vorigen
export function alsText(R) {
  if (R.ops.length > MAX_OPS) throw new RangeError('Zu viele Handgriffe für eine Karte');
  const S = new Strom(null, R.ops.length); durchgang(S, KOPF, R); S.z(R.ops.length, 12); let v = null;
  for (const q of R.ops) { const nah = v && 'x' in q && abs(q.x - v.x) <= NAH && abs(q.z - v.z) <= NAH && sonst(v) === sonst(q); S.z(nah ? 1 : 0, 1); if (nah) { S.z((q.x - v.x) * 4 + 127, 8); S.z((q.z - v.z) * 4 + 127, 8); } else { S.z(ARTEN.indexOf(q.op), 5); S.z(q.f ? 1 : 0, 1); durchgang(S, FELDER[q.op], q); } v = q; }
  // MK1 und MK2 behalten ihre ursprüngliche Länge und das alte Wegenetz. MK3
  // trägt die neue Anschlussregel auch im freien obersten Bit des Längenfelds.
  const B = S.b.subarray(0, ceil(S.p / 8)), n = B.length - 6, p = summe(B.subarray(6));
  B.set([n >>> 16, n >>> 8, n, p >>> 16, p >>> 8, p]);
  const version = R.wegnetz === 2 ? 3 : n > 65535 ? 2 : 1;
  if (version === 3) B[0] |= 0x80;
  const teile = ['MK' + version + ':'], block = 3 * 4096;
  for (let i = version === 1 ? 1 : 0; i < B.length; i += block) teile.push(btoa(String.fromCharCode(...B.subarray(i, i + block))));
  return teile.join('').replace(/=+$/, '');
}
const kurz = 'Der Text hört mitten im Satz auf. Bitte den ganzen kopieren.', gross = 'Dieser Kartentext ist zu lang. Bitte nur die Karte einfügen.';
function liesKarte(Z, version, ueberlauf = false) {
  if (Z.length < 8) return { fehler: kurz };
  const B = atob(Z.slice(0, 8)), h = version === 1 ? 5 : 6, byte = i => B.charCodeAt(i);
  let n = 0;
  for (let i = 0; i < h - 3; i++) n = n * 256 + byte(i);
  if (version === 3) {
    if (!(n & 0x800000)) return { fehler: 'Die Kennung passt nicht zum Kartentext.' };
    n &= 0x7fffff;
  }
  // Bei übergroßen alten Exporten stand „undefined“ anstelle der obersten sechs Längenbits.
  // Die unteren zehn, die Prüfsumme und die genaue Länge aller Handgriffe müssen weiterhin stimmen.
  if (ueberlauf) n += 1024 * floor((floor(Z.length * 3 / 4) - h - n) / 1024);
  if (n > MAX_BYTES) return { fehler: gross };
  const l = ceil((h + n) * 4 / 3);
  if (!n || Z.length < l) return { fehler: kurz };
  if ((version === 2 || ueberlauf) && n <= 65535) return { fehler: 'Die Länge passt nicht zu diesem Kartentext.' };
  const roh = atob(Z.slice(0, l)), D = new Uint8Array(n);
  for (let i = 0; i < n; i++) D[i] = roh.charCodeAt(h + i);
  if ((summe(D) & 0xffffff) !== (byte(h - 3) << 16 | byte(h - 2) << 8 | byte(h - 1))) return { fehler: 'Unterwegs hat sich ein Buchstabe verirrt. Bitte noch einmal schicken lassen.' };

  const S = new Strom(D), R = durchgang(S, KOPF), k = S.z(0, 12);
  if (version === 3) R.wegnetz = 2;
  if (k > MAX_OPS) return { fehler: `Diese Karte hat mehr als ${MAX_OPS} Handgriffe.` };
  R.ops = [];
  for (let i = 0; i < k; i++) {
    if (S.z(0, 1)) {
      const v = R.ops[i - 1];
      if (!v || !('x' in v)) throw new Error('Schritt');
      R.ops.push({ ...v, x: v.x + (S.z(0, 8) - 127) / 4, z: v.z + (S.z(0, 8) - 127) / 4 });
    } else {
      const op = ARTEN[S.z(0, 5)], f = S.z(0, 1);
      if (!op) throw new Error('Art');
      R.ops.push({ op, ...durchgang(S, FELDER[op]), ...(f ? { f } : {}) });
    }
  }
  if (ceil(S.p / 8) !== n || S.z(0, n * 8 - S.p)) throw new Error('Rest');
  // putzen darf bei Vorlagen einzelne Handgriffe oder Stützpunkte entfernen. Bei der Post gilt alles oder nichts.
  const r = putzen(R);
  const gekuerzt = (q, i) => Object.keys(q).some(f => Array.isArray(q[f]) && r.ops[i][f]?.length !== q[f].length);
  if (!r || r.ops.length !== k || R.ops.some(gekuerzt)) return { fehler: 'Nicht alle Handgriffe sind lesbar. Die Karte wurde nicht übernommen.' };
  return { R: r };
}
// → { R } oder { fehler: Satz für den Spieler }. Umbrüche, Anführungszeichen und Grüße ringsum stören nicht
export function ausText(t) {
  if (typeof t !== 'string' || !t.length) return { fehler: '' };
  if (t.length > MAX_BRIEF) return { fehler: gross };
  const a = t.match(/MK(\d+)\s*:([A-Za-z0-9+/\s]*)/);
  if (!a) return { fehler: t.trim() ? 'Darin steckt keine Karte. Ein Kartentext beginnt mit „MK1:“, „MK2:“ oder „MK3:“.' : '' };
  if (!['1', '2', '3'].includes(a[1])) return { fehler: 'Diese Karte stammt aus einer neueren Werkstatt. Hier kennt man die Schrift noch nicht.' };
  const Z = a[2].replace(/\s+/g, '');
  try {
    const r = liesKarte(Z, Number(a[1]));
    if (r.fehler && a[1] === '1' && Z.startsWith('undefined')) return liesKarte('A' + Z.slice(9), 1, true);
    return r;
  } catch { return { fehler: 'Dieser Kartentext ist beschädigt. Daraus wird keine Landschaft.' }; }
}

// ---------- Linien ----------
const weg = (p, q) => hypot(p[0] - q[0], p[1] - q[1]);
export const laenge = P => P.reduce((s, p, i) => s + (i ? weg(p, P[i - 1]) : 0), 0);
// gleichmäßige Punkte auf einem Linienzug
export function gleich(P, a) { const L = laenge(P), n = max(1, round(L / a)), s = L / n, R = [P[0]]; let d = 0; for (let i = 1; i < P.length; i++) { const l = weg(P[i], P[i - 1]); while (R.length < n && R.length * s <= d + l) { const t = (R.length * s - d) / (l || 1); R.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]); } d += l; } R.push(P[P.length - 1]); return R; }
// Freihandstrich ausdünnen: Zittern glätten, Stützpunkte etwa alle 7 Kacheln, auf geraden Stücken seltener
export function duenn(P, a = 7, viele = 40) {
  if (P.length < 2) return P.map(p => [...p]); let G = gleich(P, 1.5); for (let k = 0; k < 2; k++) G = G.map((p, i) => (i && i < G.length - 1 ? [0, 1].map(c => (G[i - 1][c] + 2 * p[c] + G[i + 1][c]) / 4) : p)); let L = gleich(G, max(a, laenge(G) / (viele - 1)));
  for (let i = 1; i < L.length - 1;) { const p = L[i - 1], q = L[i], r = L[i + 1], l = weg(p, r), ab = abs((r[0] - p[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (r[1] - p[1])) / (l || 1); if (ab < 0.35 && l < a * 3.2) L.splice(i, 1); else i++; } return L.map(p => p.map(v => round(v * 4) / 4));
}
// Verlauf, den der Generator aus Stützpunkten macht (ohne sein Zittern), Punktabstand rund 1
export function verlauf(P) {
  const R = []; for (let i = 0; i + 1 < P.length; i++) { const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)], n = max(1, round(weg(b, c))), f = (k, t) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); for (let j = 0; j < n; j++) R.push([f(0, j / n), f(1, j / n)]); } R.push([...P[P.length - 1].slice(0, 2)]); return gleich(R, 1);
}
// nächste Stelle eines Linienzugs: { d Abstand, t Anteil 0..1, i nächster Punkt }
export function naechste(L, x, z) { let b = { d: 1e9, t: 0, i: 0 }; L.forEach((p, i) => { const d = hypot(p[0] - x, p[1] - z); if (d < b.d) b = { d, t: i / max(1, L.length - 1), i }; }); return b; }
// Furten im Fluss und Pässe im Fels, die ein neuer Strich von sich aus bekommt: einer je w Kacheln, nur auf der Karte und nicht am Ende
export function furten(P, N, w = 46) { const L = verlauf(P), da = L.map(p => p[0] > 9 && p[1] > 9 && p[0] < N - 9 && p[1] < N - 9), a = da.indexOf(true), e = da.lastIndexOf(true); if (a < 0 || e - a < 14) return []; const n = klemm(round((e - a) / w), 1, 8); return Array.from({ length: n }, (_, i) => rund(round((a + (e - a) * (i + 0.5) / n) / (L.length - 1) * 100) / 100)); }
// Fluss bis über den Kartenrand führen; ein Ende mitten im Land wird zur Quelle
export function muendung(P, N) {
  const L = P.map(p => [...p]), rand = p => min(p[0], p[1], N - p[0], N - p[1]), am = p => rand(p) < 8, raus = p => { const D = [p[0], N - p[0], p[1], N - p[1]], k = D.indexOf(min(...D)), l = max(0, D[k]) + 6; return [p[0] + (k === 0 ? -l : k === 1 ? l : 0), p[1] + (k === 2 ? -l : k === 3 ? l : 0)]; };
  const a = am(L[0]), e = am(L[L.length - 1]); if (a) L.unshift(raus(L[0])); if (e) L.push(raus(L[L.length - 1])); if (a && !e) L.reverse(); return { pts: L, ...(a && e ? {} : { spring: 1 }) };
}

// ---------- Mängel in Worten ----------
const MANGEL = [ // Satz des Generators → [Satz für den Spieler, Rat, Werkzeug, Liste, in der die Stelle steht]
  [/^Start (\d+): liegt zu nah/, n => [`Burg ${n} sitzt zu nah am Kartenrand.`, 'Ein Stück zur Mitte rücken.', 'start', 'starts']], [/^Start (\d+): Die Baufläche.*\((\d+) Kacheln/, (n, k) => [`Auf Bauplatz ${n} liegt etwas im Weg.`, `Moor, Wasser, Fels oder Steilhang auf ${k} ${k === '1' ? 'Kachel' : 'Kacheln'}.`, 'start', 'starts']], [/^Start (\d+): Die Baufläche/, n => [`Der Bauplatz von Burg ${n} ist nicht eben.`, 'Einebnen hilft, Umziehen auch.', 'flat', 'starts']],
  [/^Von Start 1 führt kein Fußweg zu Start (\d+)/, n => [`Von Burg 1 kommt niemand zu Fuß zu Burg ${n}.`, 'Es fehlt eine Furt, ein Pass oder ein sanfter Hang.', 'river', 'starts']],
  [/^Start (\d+): .*fehlt Stein/, n => [`Burg ${n} hat weit und breit keinen Stein.`, 'Ohne Stein keine Mauer.', 'STONE', 'starts']], [/^Start (\d+): .*fehlt Eisen/, n => [`Burg ${n} hat weit und breit kein Eisen.`, 'Der Schmied dreht Däumchen.', 'IRON', 'starts']], [/^Start (\d+): .*fehlt Pech/, n => [`Burg ${n} hat weit und breit kein Pech.`, 'Klingt gut, ist es aber nicht.', 'PITCH', 'starts']],
  [/^Start (\d+): zu wenig fruchtbare Au \(Platz für (\d+)/, (n, k) => [`Bei Burg ${n} fehlt fruchtbare Au.`, `Platz ist für ${k === '0' ? 'kein' : k} ${k === '0' || k === '1' ? 'Feld' : 'Felder'}, drei sollten es sein.`, 'MEADOW', 'starts']], [/^Start (\d+): zu wenig Wald \((\d+)/, (n, k) => [`Bei Burg ${n} stehen zu wenig Bäume.`, `Gezählt: ${k}. Sechzig sollten es sein.`, 'forest', 'starts']],
  [/^Start (\d+): weder Wasser noch Wild/, n => [`Burg ${n} hat weder Wasser noch Wild.`, 'Ein Teich oder ein Rudel in der Nähe genügt.', 'lake', 'starts']], [/^Tor (\d+) ist zu Fuß/, () => ['Zu einem Tor führt kein Fußweg.', 'Die Händler stehen draußen und schimpfen.', 'gate', 'gates']], [/^Räuberlager (\d+)/, () => ['Ein Räuberlager steht im Wasser.', 'Selbst Räuber wollen trocken schlafen.', 'camp', 'camps']],
  [/^Der Weiler (.+) steht im Wasser/, n => [`Der Weiler ${n} steht schlecht.`, 'Zu nass oder zu steil. Einebnen hilft, Umziehen auch.', 'site', 'sites', n]], [/^Der Weiler (.+) ist zu Fuß/, n => [`Nach ${n} führt kein Fußweg.`, 'Die Waren des Weilers bleiben, wo sie sind.', 'site', 'sites', n]],
  [/^Zu viele Bäume \((\d+)/, n => [`Der Wald ist zu dicht: ${n} Bäume.`, `Mehr als ${MAX_TREES} machen das Spiel müde. Roden hilft.`, 'clear']], [/im tiefen Wasser/, () => ['Einige Bäume stehen im tiefen Wasser.', 'Roden hilft.', 'clear']], [/^Es fehlt ein Startplatz/, () => ['Es fehlt ein Burgplatz.', 'Ohne Burg ist es nur Gegend.', 'start']], [/^Es fehlt ein Tor/, () => ['Es fehlt ein Tor am Kartenrand.', 'Durch das Tor kommen die Händler. Und die anderen.', 'gate']],
];
// → [{ txt, rat, wz, x, z }]; r: Antwort von Werk.karte, R: Bauanleitung. Dazu, was von Hand gesetzt wurde und auf der Karte doch keinen Platz fand
export function maengel(r, R) {
  const L = r.maengel.map(t => { for (const [m, f] of MANGEL) { const a = t.match(m); if (!a) continue; const [txt, rat, wz, wo, name] = f(...a.slice(1)), o = wo && (name ? r[wo].find(q => q.name === name) : r[wo][a[1] - 1]); return { txt, rat, wz, ...(o ? { x: o.x, z: o.z } : {}) }; } return { txt: t.replace(/Start (\d)/g, 'Burg $1'), rat: '' }; });
  for (const [op, wo, was] of [['site', 'sites', q => `Weiler ${q.name || ''} fand keinen Platz.`], ['camp', 'camps', () => 'Ein Räuberlager fand keinen Platz.']]) for (const q of R.ops) if (q.op === op && !q.f && !r[wo].some(o => hypot(o.x - q.x, o.z - q.z) < 2)) L.push({ txt: was(q).replace('  ', ' '), rat: 'Zu nass oder zu steil. Einebnen hilft, Umziehen auch.', wz: op, x: q.x, z: q.z }); return L;
}

// ---------- Festhalten, was die Landschaft selbst gesetzt hat ----------
export function festes(M, R) {
  const L = [], da = (op, x, z, r = 1.6) => R.ops.some(q => q.op === op && hypot(q.x - x, q.z - z) < r), dazu = q => { const o = putzeOp({ ...q, f: 1 }, M.N); if (o) L.push(o); };
  if (!R.ops.some(q => q.op === 'start')) for (const s of M.starts) dazu({ op: 'start', ...s }); for (const [op, A] of [['gate', M.gates], ['site', M.sites], ['camp', M.camps], ['herd', M.herds], ['pack', M.packs]]) for (const q of A) if (!da(op, q.x, q.z)) dazu({ op, ...q });
  // Vorkommen stehen nur als Kacheln in der Karte: zusammenhängende Flecken suchen, Mitte und Halbmesser schätzen
  const { N, dep } = M, S = new Uint8Array(N * N), Q = []; for (let i = 0; i < N * N; i++) {
    const k = dep[i]; if (!k || S[i]) continue; let n = 0, sx = 0, sz = 0; Q.push(i); S[i] = 1; while (Q.length) { const c = Q.pop(), x = c % N, z = (c / N) | 0; n++; sx += x + 0.5; sz += z + 0.5; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const X = x + a, Z = z + b, j = Z * N + X; if (X >= 0 && Z >= 0 && X < N && Z < N && !S[j] && dep[j] === k) { S[j] = 1; Q.push(j); } } }
    const x = sx / n, z = sz / n, art = Object.keys(DEP).find(q => DEP[q] === k); if (n > 8 && !R.ops.some(q => q.op === 'dep' && q.k === art && hypot(q.x - x, q.z - z) < q.r * 1.5 + 2)) dazu({ op: 'dep', k: art, x, z, r: sqrt(n / 3.747) });
  } return nummern({ ops: L.slice(0, max(0, MAX_OPS - R.ops.length)) }).ops;
}

// Weiler und Lager zählen: festgehalten steht genau das da, was aufgeschrieben ist
export const zaehl = Q => { const n = k => Q.ops.filter(q => q.op === k).length, f = Q.only || Q.fest; return { ...Q, sites: min(15, f ? n('site') : max(Q.sites, n('site'))), camps: min(15, f ? n('camp') : max(Q.camps, n('camp'))) }; };
// Die Burgplätze kommen vollständig aus R oder vollständig aus L. Ihre Nummern stehen schon fest.
// Die Griffe selbst erhalten, damit auch der erste Zug an einem automatisch gesetzten Burgplatz ihn wiederfindet.
export const halte = (R, L) => zaehl({ ...R, fest: 1, ops: [...R.ops, ...L] });

// ---------- Rechnen und Malen ----------
const UM = { hill: q => q.r * 1.4 + 2, pit: q => q.r * 1.4 + 2, flat: q => q.r + 12, plateau: () => 26, ridge: q => q.w * 1.4 + 6, river: q => 20 + q.w * 2.6, lake: () => 18, road: () => 8, ter: q => q.r * 1.3 + 2, dep: q => q.r * 1.4 + 9, forest: q => q.r * 1.25 + 2, clear: q => q.r + 2, start: () => 38 };
// Bereich, den ein Handgriff sichtbar verändert: [x0, z0, x1, z1]
export function bereich(L) { let b = null; for (const q of L) { const u = (UM[q.op] || (() => 14))(q); for (const p of q.pts || [[q.x, q.z]]) { const e = u + (p[2] || 0), r = [p[0] - e, p[1] - e, p[0] + e, p[1] + e]; b = b ? [min(b[0], r[0]), min(b[1], r[1]), max(b[2], r[2]), max(b[3], r[3])] : r; } } return b; }
const um = (a, b) => (a && b ? [min(a[0], b[0]), min(a[1], b[1]), max(a[2], b[2]), max(a[3], b[3])] : a || b);
const flaeche = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const jetzt = () => (typeof performance === 'undefined' ? 0 : performance.now()), LISTEN = ['starts', 'sites', 'camps', 'gates', 'herds', 'packs'];

export class Werk { // hält genau eine Karte und ihr Bild
  // Dieselbe Bauanleitung wie im Spiel genau einmal ausführen. n: Bildgröße in Punkten, 0 = nicht malen.
  // Auch geschätzte Vorkommen sind nur Griffe. Als Vorgaben würden sie schon beim Öffnen die Suche nach Auen und Wegen verändern.
  karte({ rezept, n = 0 }) {
    const t = jetzt(), M = generate(spielbar(rezept)); this.M = M; this.n = n; this.vor = this.war = null;
    const r = { N: M.N, fest: festes(M, rezept), maengel: checkMap(M), wege: rate(M), baeume: M.trees.length, ter: M.ter.slice(), dep: M.dep.slice(), h: M.h.slice() }; for (const k of LISTEN) r[k] = M[k].map(q => ({ ...q }));
    r.ms = round(jetzt() - t); return n ? { ...r, ...this.bild() } : r;
  }
  // Handgriffe sofort anwenden. neu: ein Strich beginnt; ganz: erst zurück zum Stand vor dem Strich, dann alles auf einmal
  strich({ ops, neu, ganz }) {
    const { M } = this; if (!M) return {};
    if (neu || !this.vor) { const V = this.vor = { h: M.h.slice(), ter: M.ter.slice(), dep: M.dep.slice() }; for (const k of [...LISTEN, 'trees', 'props']) V[k] = [...M[k]]; this.war = null; } else if (ganz) { const V = this.vor; for (const k of ['h', 'ter', 'dep']) M[k].set(V[k]); for (const k of [...LISTEN, 'trees', 'props']) M[k] = [...V[k]]; }
    if (ops.length) applyOps(M, ops.map(q => ({ ...q }))); const b = bereich(ops), alles = um(b, this.war), a = ganz ? alles : b; this.war = ganz ? b : alles; if (!a || !this.n) return {}; forget(M, a); return this.bild(a);
  }
  blatt({ n }) { if (!this.M) return {}; if (n !== this.n) forget(this.M); this.n = n; return this.bild(); } // dasselbe Bild feiner oder gröber
  bild(a) { // ganzes Blatt oder Ausschnitt a in Kacheln; bx, by: Lage des Ausschnitts in Bildpunkten
    const { M, n } = this, s = n / M.N, [x, y, X, Y] = a ? [floor((a[0] - 3) * s), floor((a[1] - 3) * s), ceil((a[2] + 3) * s), ceil((a[3] + 3) * s)].map(v => klemm(v, 0, n)) : [0, 0, n, n]; if (X <= x || Y <= y) return {};
    const c = flaeche(X - x, Y - y), g = c.getContext('2d'); g.translate(-x, -y); drawMap(g, M, { size: n, base: true }); return { bild: c.transferToImageBitmap ? c.transferToImageBitmap() : c, bx: x, by: y, n };
  }
}
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) { // als Werker: { id, was: 'karte' | 'strich' | 'blatt', … } → { id, … } oder { id, fehler }
  const W = new Werk(); onmessage = ({ data }) => { try { const r = W[data.was](data), T = [r.bild, r.ter?.buffer, r.dep?.buffer, r.h?.buffer].filter(Boolean); postMessage({ id: data.id, ...r }, T); } catch (e) { postMessage({ id: data.id, fehler: String(e?.stack || e) }); } };
}
